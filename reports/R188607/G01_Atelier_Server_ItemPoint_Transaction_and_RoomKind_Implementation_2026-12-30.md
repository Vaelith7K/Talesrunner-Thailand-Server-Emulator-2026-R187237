# G01 — R188607 Atelier Server ItemPoint transaction + QuickJoin RoomKind implementation

- Date: 2026-12-30 (Asia/Bangkok)
- Target: R188607 / 2025 Atelier / EventType34
- Server repository: `Vaelith7K/Talesrunner-Thailand-Server-Emulator-2026-R187237`
- Branch: `work/r187237-room-inner-opcode-compat`
- Scope decision: Server/DB implementation only. No further raw220 Client reverse engineering in this task batch.

## 1. Room QuickJoin — committed Server fix

Changed `AgentServer/AgentServer.Packet/GameRoomHandle.cs`.

The R188607 Client resource crosswalk is:

| RoomKindID | MapNum |
|---:|---:|
| 392 | 5314 |
| 393 | 5315 |
| 394 | 80301 |
| 395 | 80302 |
| 396 | 5316 |
| 397 | 5317 |
| 398 | 5314 |
| 399 | 5314 |
| 400 | 5314 |
| 402 | 5318 |

The exact RoomKind mapping is applied only when `Client.Profile.ProfileId == R188607`.

Behavior now:
- Existing-room QuickJoin always starts with the normal RoomKind/player-slot/password/play-state filters.
- When DB RoomKind metadata is missing, R188607 Atelier still applies the Client-provided MapNum constraint for the ten known RoomKind IDs.
- Other profiles keep the existing metadata-dependent MapNum behavior.
- Team parity filtering remains conditional on actual RoomKindInfo Channel 46/47; no Atelier team parity or channel was invented.
- Empty-room creation still fails closed when RoomKindInfo or enabled PlayerCount metadata is absent. This is deliberate because the live DB returned no rows for RoomKinds392–402 in either loader table; GameMode/Channel/PlayMode and min/max caps remain unknown.

Source commit: `b2d664e2be774e6cadc7a9f2b46764c19926ad92`.

## 2. raw1150 ItemPoint — Server transaction implementation

Changed `AgentServer/AgentServer.Packet/CompetitionEventItemPointR188607Handle.cs`, added `AgentServer/AgentServer.Packet.Send/CompetitionEventItemPointR188607Ack.cs`, and added the ACK file to `AgentServer/AgentServer.csproj`.

Supported request:
- R188607 raw wire 1150 only.
- Body must be exactly `ItemNum:Int32, count:Int32`.
- Count must equal 1.
- Allowed ItemPoint rows only:
  - 132388 → 100
  - 132394 → 1,000
  - 132400 → 10,000
  - 132406 → 50,000
- All four descriptors are checked against the known ordinary inventory contract: `fdCharacter=0`, `fdPosition=178`, matching `fdItemKind=69/70/71/72`, `fdCanStack=1`, `fdNotDeleteWhenExpired=0`.

Transaction behavior:
1. Requires the selected Server profile and cached setting to be R188607 / EventType34 / competition event enabled.
2. Opens one direct MySqlConnection and one caller-owned MySqlTransaction.
3. Locks and rechecks `competitionEventOn` and `useCompetitionEvent` in `tblServerSettingInfo`.
4. Locks the EventType34 membership rows and requires exactly one membership, PartyType148. No PartyType149, faction or subparty row is accepted.
5. Locks the owned `tblAvatarUser` row and requires at least one item.
6. Decrements one item directly, removes an empty inventory row and its `tblAvatarUserAttr` children when the stack reaches zero.
7. Reproduces the legacy `usp_deleteUserItem` Collection side effects in the same transaction: descriptor point delta, element deletion and released-element count decrement. The live cleanup output showed no mapping/element rows for these four Atelier Potion IDs, so these operations currently have no side effect for the known data.
8. Calls the supplied transaction-neutral `usp_competitionEvent_addPoint(userNum, point)` on the same connection and same transaction.
9. Reads the personal row again and requires exact increases to both `fdPoint` and `fdAccPoint`.
10. Commits only after all checks pass.

If settings, descriptor, membership, inventory or exact score delta fail, the transaction rolls back and the handler emits no success ACK. The failure response raw1258 is not synthesized because its Client body/parser contract has not been established. raw1739 and raw1224 remain capture-only and cannot mutate score or inventory.

## 3. raw1303 success response

Added raw-wire serializer `CompetitionEventItemPointR188607Ack`:
- opcode 1303 (sent via `ClientConnection.SendAsyncRaw`, not normal logical TX mapping);
- DWORD0 = point delta;
- DWORD1 = accumulated-point delta;
- DWORD2 = consumed ItemNum for the Client's one-item inventory refresh;
- status = 4 for the active `useCompetitionEvent=34` personal pair update.

The handler queues this packet only after the transaction helper returns success after COMMIT. No fake logical opcode or broad TX map entry was added.

Source commits:
- Handler transaction: `1977378cc351c248971c76bdd61152ce92b05f74`
- Raw ACK serializer: `6cab8f95b359adcf47c06ce5b8205e1bea00150d`
- AgentServer project compile include: `3d67743eeda84902ee8df10fb99b96f20faeef08`

## 4. EventType34 DB contract — minimal one-party seed proposed, not executed

The user's MariaDB 10.4.28 output confirms:
- active settings are `competitionEventOn=true`, `useCompetitionEvent=34`;
- no EventType34/PartyType148 or PartyType149 definition exists in `EssenCompetitionEventInfo`;
- no matching EventType34 Party candidate exists in `GameDataCompetitionEventInfo`;
- `UserCompetitionEventPartyInfo` stores personal `fdPoint/fdAccPoint` by `(fdUserNum,fdPartyType)` and has no EventType column;
- the legacy PartyJoin procedure selects from `GameDataCompetitionEventInfo`, then AfterProcess requires the matching `EssenCompetitionEventInfo` row and inserts the membership.

The table-column diagnostic gives the minimum non-null Essen columns as EventType, PartyType, Name and RewardGroupID; defaults exist for point/member count/member EXP limit/group mode. The personal reward path is `fdGroup=0`; join reward ID zero suppresses speculative grants. On that basis, a narrow, insert-only proposal was committed:
- one Essen definition: EventType34, PartyType148, name `2025 Atelier`, RewardGroupID=0, fdGroup=0, member limit=0;
- one GameData candidate: EventType34, PartyType148, point=0, memberCount=0;
- no PartyType149, no SubParty, no reward rows, no team aggregate and no RoomKind rows.

Files:
- `database/migrations/R188607_Atelier_EventType34_PersonalParty148_Seed.sql`
- `database/migrations/R188607_Atelier_EventType34_PersonalParty148_Rollback.sql`

The migration intentionally leaves the transaction open for operator review; run COMMIT only when its postflight returns exactly the one 34/148 row in each table with fdGroup=0 and reward group 0. Otherwise ROLLBACK. The rollback is guarded and will not delete either config row while any user membership row for PartyType148 exists.

**No database writes were performed by this session.** The user must review and execute the migration on the target DB before the new membership path can succeed.

## 5. Remaining RoomKind DB block

The live DB currently has no `essenroomkindid` or `essencompetitionevent_playercount` rows for RoomKinds392–402. The Server can now filter existing rooms by map, but cannot create an empty Atelier room without actual GameMode/Channel/PlayMode and PlayerCount min/max/use values. A read-only query remains in:
`database/diagnostics/G01_Atelier_RoomKind_Data_Contract_ReadOnly.sql`.

No RoomKind DB values were guessed or seeded.

## 6. Static source checks and validation boundary

The first implementation baseline received an in-session source-text acceptance sweep of **27/27 assertions** for the committed Server changes. The committed local test file was subsequently extended to cover the two DB seed stop conditions added during this follow-up:
- no EventType34/PartyType148 JoinRatioReward rows;
- no pre-existing PartyType148 membership rows, because UserCompetitionEventPartyInfo has no EventType column.

After the seed/diagnostic hardening, a separate **15/15 GitHub readback checks** passed. These checks verified that the correct files were saved at their intended paths and that the transaction, ACK, RoomKind map, seed preflight/postflight, read-only diagnostic, and continuity stop conditions are present in the current branch. This was a source/readback check, not execution of the committed Node test.

The committed Node test is `tools/tests/r188607_atelier_server_adapter_acceptance.js`; it has **not** been executed. No .NET Release build, MariaDB diagnostic/DML, AgentServer startup, PartyJoin execution, packet capture, or live Client test was performed. Do not mark ItemPoint client-verified yet.

## 7. Next action

1. Run the read-only seed-contract diagnostic first. Proceed to the insert-only seed only if the pre-existing PartyType148 membership count is zero and EventType34/PartyTypes148/149 JoinRatioReward results are empty. Inspect all seed postflight rows and COMMIT only if every value is exact.
2. Restart AgentServer if the active setting snapshot changed; log in and check Type47 PartyUserInfo establishes PartyType148 and SubPartyType0.
3. Test PartyJoin once, then use the owned 132400 item in a controlled test; verify inventory decrements by exactly one and personal fdPoint/fdAccPoint each increase by 10,000, then verify the raw1303 status4 response and refreshed item count.
4. Separately provide actual RoomKind392–402 and PlayerCount values before enabling empty-room creation.

Do not resume raw220 Client reverse work as the next action. The next evidence should be DB seed results, Server logs, build output and controlled Client behavior.


## 8. JoinRatioReward safety gate added to the proposed seed

A further read of the supplied live usp_competitionEvent_partyJoin_AfterProcess body confirmed that the routine has a reward cursor independent of the main fdRewardGroupID and optional SubParty reward group. It queries EssenCompetitionEvent_JoinRatioReward by active EventType, selected PartyType and fdDiffPercent, then grants every matching nonzero reward group. Consequently, fdRewardGroupID=0 alone is not sufficient to prove that the generic PartyJoin path cannot grant a ratio reward.

The insert-only seed was hardened with a read-only preflight and postflight query for fdCompetitionType=34 AND fdPartyType=148 in EssenCompetitionEvent_JoinRatioReward. The operator must see ZERO rows in both result sets before committing. Any row blocks the seed commit until its reward meaning is reviewed. The migration still does not create or delete JoinRatioReward rows, reward groups, SubParty definitions or items.

The committed static acceptance script now checks that this independent reward cursor is surfaced by the SQL seed and that the seed remains open (no automatic COMMIT). This is source-level guard coverage only; the Node script was not executed, no SQL was run, no database write occurred, and no Release build or live Client test was performed.


## 9. Read-only seed diagnostic aligned with the reward guard

The strictly read-only diagnostic database/diagnostics/G01_Atelier_EventType34_PartyJoin_SeedContract_ReadOnly.sql now includes the JoinRatioReward table in its column/index metadata and returns any EventType34 rows for PartyTypes148/149. The expected result for the intended personal 34/148 seed is zero rows. This lets the operator inspect the same independent reward cursor before applying the write-capable seed, with no transaction or database mutation.

The static acceptance harness was extended to assert that the diagnostic reports this exact EventType34/PartyType148/149 stop condition. This remains source-level coverage; the Node test, SQL diagnostic, migration, Release build and Client path have not been executed in this session.


## 10. Historical PartyType148 membership preflight

The live schema establishes that UserCompetitionEventPartyInfo has no fdEventType column; it is keyed by user and PartyType only. Inserting an EssenCompetitionEventInfo row that binds PartyType148 to EventType34 would therefore make every pre-existing user row with PartyType148 resolve as an EventType34 membership, regardless of its original event. The earlier user snapshot returned no such rows, but this must be checked again immediately before seeding. The insert-only migration now requires the aggregate count of PartyType148 membership rows to be ZERO before any INSERT, and the read-only seed-contract diagnostic reports the same count. Any nonzero result blocks COMMIT and requires manual provenance review; the seed does not rewrite or delete membership rows.


## 11. Seed preflight/postflight completeness hardening

After the user returned the read-only diagnostic output, the write-capable seed was aligned more closely with the diagnostic's full scope:
- Preflight now queries both `EssenCompetitionEventSubParty` and `GameDataCompetitionEventSubParty` for any subparty relation under main PartyTypes148/149.
- Postflight now queries both subparty tables as well.
- Both preflight and postflight JoinRatioReward checks cover EventType34 and PartyTypes148/149, not only PartyType148.
- The static acceptance source assertion was updated to require the two SubParty table checks and the expanded JoinRatioReward predicate.

This does not change the proposed data: one personal EventType34/PartyType148 definition and one GameData candidate only; no PartyType149, SubParty, reward, or team rows. The seed still leaves the transaction open for explicit operator review. The committed Node acceptance script has not been executed; this is a source edit only. No SQL/DML/COMMIT, build, Server startup or Client test occurred.


## 12. Live raw1150 ItemPoint test — 2026-12-31

The user reported consuming ten ItemNum132400 ItemPoint items and observing a total personal-score increase of 100,000.

The uploaded AgentServer log (same runtime session, userNum=3) provides the following evidence:

- PartyUserInfo was queued with PartyType148 / SubPartyType0 before the ItemPoint actions.
- Ten raw wire 1150 RX requests were observed.
- Each request is followed by a log entry `R188607 ItemPoint transaction committed` with `itemNum=132400`, `point=10000`, `ackQueued=true`, `rawAck=1303`, `status=4`.
- Therefore the log supports ten successful transaction commits and ten queued status4 ACKs, totaling 100,000 points, consistent with the user's reported Client result.
- RX diagnostics show raw1150 `map=no`; this adapter intentionally intercepts the raw wire opcode before normal logical opcode resolution. The subsequent transaction-committed entries establish that the tested handler processed those requests.

Evidence boundary:
- The uploaded log does not include an independent SQL before/after inventory and score snapshot or a TX-side packet capture of raw1303. Do not state those were separately verified.
- User-observed score result and server-side transaction/ACK-queue records are sufficient to mark the controlled raw1150 live test passed.
- No Release build result is claimed.

Next: obtain actual `essenroomkindid` and `EssenCompetitionEvent_PlayerCount` rows for RoomKinds392–402 and the deployed `usp_getRoomKindID` definition. Keep empty-room QuickJoin creation fail-closed until the actual GameMode/Channel/PlayMode and PlayerCount min/max/use values are established.


## DB snapshot returned by user — 2026-12-31

The latest Navicat result sets establish:

- essenroomkindid has columns fdRoomKind, fdRoomKindName, fdRoomKindID (PK), fdGameMode, fdChannel, fdPlayMode.
- essencompetitionevent_playercount has fdRoomKindID (PK), fdMin, fdMax, fdUse.
- EssenMapNumByRoomKind has fdRoomKindID and fdMapNum.
- In the queried range381–402, only rows381–387 exist. Atelier RoomKinds392–400 and 402 have no rows in either essenroomkindid or PlayerCount.
- Comparison values: 381–386 are GameMode54 / Channel61 / PlayMode3; 387 is GameMode9 / Channel59 / PlayMode2.
- PlayerCount values 381..387 are respectively 4/8, 8/8, 8/8, 8/8, 12/12, 8/8, 4/8; every row has fdUse=1.
- EssenMapNumByRoomKind exists but returns no Atelier rows.
- Active settings: competitionEventOn=true, useCompetitionEvent=34.
- Deployed usp_getRoomKindID directly selects RoomKindID, GameMode, Channel, PlayMode from essenroomkindid.

These are DB gap findings, not a seed contract. The 381–386 Event Channel rows are comparison data only; do not copy GameMode54/Channel61/PlayMode3 or their caps onto Atelier without an authoritative source.

## Client Resource / Server DB distinction

Research script/eventchannel/winter2025/atelier_roominfo.txt establishes RoomKinds392–400 and402, their MapNums, TeamMode0 (Single), ItemMode3 and Client fdRoomMode values. eventchannelgameroomui.data entry8 establishes TeamIndex1=148 and SingleTeamCountRoomKind392–400, with 402 omitted. Client fdRoomMode is not Server DB GameMode: Summer2025 resource fdRoomMode318–323 while its database RoomKinds381–386 use GameMode54. Therefore no DB GameMode/Channel/PlayMode values are proven for Atelier.

## Server runtime consequences

- AgentServer and RoomServer RoomHolder loaders consume usp_getRoomKindID for GameMode/Channel/PlayMode and enabled PlayerCount rows for min/max.
- NormalRoom.setGameMode() uses GameMode to pick default slot/capacity behavior, applies PlayerCount.MaxUser override when present, and sets entrants ready automatically when PlayMode==2. PlayerCount.MinUser participates in start validation.
- AgentServer TryCreateRoomForQuickJoin() requires RoomKindInfo and classifies Event room creation when Channel==61 OR the RoomKindID is >=310 and has an enabled PlayerCount entry. Thus neither Channel nor PlayerCount can be guessed.
- RoomServer MapKind lookup uses EssenMapNumByRoomKind; when mapping is absent, existing source logs but continues room creation. This table gap is not the primary blocker; AgentServer has the direct R188607 Atelier MapNum crosswalk.

Next query is database/diagnostics/G01_Atelier_RoomKind_MapInfo_Contract_ReadOnly.sql, which inspects the map-info and room-kind-attribute procedures before any procedure call and returns relevant map-table metadata.
