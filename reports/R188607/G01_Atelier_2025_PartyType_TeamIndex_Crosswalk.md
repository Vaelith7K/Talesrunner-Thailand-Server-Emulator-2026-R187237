# G01 — R188607 Atelier 2025 PartyType / TeamIndex crosswalk

- Recorded: 2026-12-29 (Asia/Bangkok)
- Target Client: R188607
- Client executable: Library trgame_unpacked(1).exe
- SHA-256: 9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4
- Research repo: Vaelith7K/TalesRunner-R188607-Server-Research
- Research main revision: b3d8e191e06aadc5932c1b74cd3066180571bceb
- Server repo/branch: Vaelith7K/Talesrunner-Thailand-Server-Emulator-2026-R187237 / work/r187237-room-inner-opcode-compat

## 1. Result

The R188607 Atelier resource and Client code show a GameRoomUI room-index base of 148 and a separate Type47 PartyType acceptance interval of 148/149; the checked ItemPoint catalogue maps only PartyType148. These facts do not establish two competing EventType34 scoring teams. The copied 127/128 values in atelier_scenariodata.data are legacy candidates, not a proven current Atelier assignment.

This is a crosswalk, not yet a complete DB seed specification:

- Atelier's GameRoomUI resource sets TeamIndex1=148.
- The Client stores that field as a WORD and has two room-count paths that count the base index and base+1 separately. This is room-list index behavior only, not proof of two EventType34 score factions.
- An earlier GameRoomUI entry (Last Chaos) uses base 127; its paired Winter2024 scenario resource names Devil/Angel PartyTypes 127/128. This is a matching historical pattern.
- Type47's separate PartyType gate accepts only 148 or 149 (147 < PartyType < 150). This numerically agrees with the 148/149 room-index pair, but the TeamIndex field is not the operand read by the Type47 PartyType gate.
- Atelier's ItemPoint catalogue contains PartyType 148 rows but no PartyType 149 row. This confirms an Atelier item-point mapping for 148 only; the absence of a 149 row leaves that PartyType's role unresolved and does not establish it as a second scoring faction.
- The current Atelier scenario file still says Angel=128 / Devil=127, the same values as Winter2024. It should be treated as copied legacy scenario data unless a current Type47/Scenario call edge proves it is consumed for Atelier PartyJoin.

Do not combine selector TypeID 47, backend EventType 34, TeamIndex 148, PartyType 148/149, SeasonPass kind 19, Collection group/type 23/187, or harvest type 386 into one ID namespace.

## 2. Source resource facts

### 2.1 GameRoomUI: current Atelier base index

Research blob script/eventchannel/eventchannelgameroomui.data = 59292289933525e04f2045dc4351014e89d68094.

Entry "8" identifies the 2025 Atelier room UI and declares:

- GuiFileName: gui3/2025_Atelier/gameroom/gameroom_2025_Atelier.gui
- GuiFileNameTeam: same GUI
- TeamIndex1: 148
- SingleTeamCountRoomKind: 392,393,394,395,396,397,398,399,400

The Atelier room catalogue script/eventchannel/winter2025/atelier_roominfo.txt = e4de55a02815115cf80631a8c03d3fd855dd3290 defines room kinds 392–402 (maps 5314–5318 and 80301/80302). The row schema's fdTeamMode is zero (Single) for these entries. It does not provide a PartyUserInfo row structure, member-count value, or subparty mapping.

### 2.2 Client use of TeamIndex1

The executable contains the literal TeamIndex1 at file offset 0x1CDE760 / VA 0x141CDF360.

- Parser at 0x1401D5389–0x1401D53A9 resolves the key TeamIndex1, reads it through the common numeric getter, and stores the result as a 16-bit value at object+0x3BFC.
- Consumer at 0x1401D66BA–0x1401D66EA loads object+0x3BFC, walks entries with stride 0x368, and counts room entries whose 16-bit field at entry+0x8C equals the configured base index.
- A second consumer at 0x1401D8748–0x1401D877C compares each room entry's field against the configured TeamIndex and TeamIndex+1, maintaining separate counts for both values.

This demonstrates that TeamIndex1 is an active GameRoomUI base selector and that the room-list logic counts the base and base+1 buckets separately. It does not prove EventType34 has competing score sides, nor a direct assignment from this struct field into CNetClientManager+0x9788 or a PartyUserInfo header; Type47 PartyType remains a separate Client field.

### 2.3 Historical pair cross-check

The same GameRoomUI resource has entry "4" (2024 Last Chaos) with TeamIndex1=127.

Research script/eventchannel/winter2024/winter2024_scenariodata.data = 42238cf65fe1c0a72d70fa6a92d55ea5749fe9b2 defines:
- DevilPartyType=127
- AngelPartyType=128

That is consistent with the Client's base/+1 room-index pattern for the earlier event.

By contrast, Research script/eventchannel/winter2025/atelier_scenariodata.data = 38f0f611fa3fccecdea4be8867599bba21f9a0cb still defines the same DevilPartyType=127 / AngelPartyType=128, even though the Atelier GameRoomUI entry's base is now 148. This strongly suggests the Scenario numbers were carried forward from Winter2024 rather than updated for the new room-index pair. The six 2025_atelier_teamjoin_1203_*.gui resources and teamjoinstart.gui exist, but their serialized GUI contents do not declare the actual PartyType/DB mapping.

The EXE's ASCII string pool contains TeamIndex1 but no literal AngelPartyType, DevilPartyType, RandomJoinReward or SelectJoinReward. This negative string-search is supporting caution only; it is not proof that a generic or external resource loader never consumes those keys.

## 3. Independent Type47 PartyType evidence

The existing Client trace in R188607_Atelier_Type47_Feature_Request_Matrix.md §1 and R188607_Type47_Gate_Configurable_Parameters.md establishes that Type47 activation method 0x14016CCC0 tests Client manager field +0x9788 using strict bounds:

147 < PartyType < 150

So only 148 and 149 pass. This is a separate check from GameRoomUI TeamIndex1.

The Atelier item-point resource script/clientiteminfo/essencompetitionevent_itempoint.txt = c09f2a1c6b14c18e4502396b421df2be046a4ef8 contains four records with fdPartyType=148:

| ItemNum | Points | PartyType | AddSeasonPassPoint |
|---:|---:|---:|---|
| 132388 | 100 | 148 | false |
| 132394 | 1,000 | 148 | false |
| 132400 | 10,000 | 148 | false |
| 132406 | 50,000 | 148 | false |

No PartyType 149 row occurs in this file. The item catalogue therefore proves a PartyType-148 point source only. It does not justify inventing a second score faction, PartyType-149 ItemPoint mapping or team aggregate. PartyType149 remains within the Type47 gate's accepted range, but its EventType34 DB role is unresolved.

## 4. Server data provenance and stale-row risk

Current Server source AgentServer/AgentServer.Packet/CompetitionEventHandle.cs has these behaviours:

- competitionEvent_partyJoin calls usp_competitionEvent_partyJoin with eventType=ServerSettings.useCompetitionEvent; the active configuration was recorded as 34.
- TryLoadExistingParty reads fdPartyType, IFNULL(fdSubPartyType,0) from UserCompetitionEventPartyInfo, filtered only by fdUserNum, ordered by fdJoinDateTime DESC LIMIT 1. It does not add an fdEventType predicate.
- LoadPartyOntoAccount applies a positive persisted party row as an override to the PartyType already loaded by usp_login.
- EnsureDefaultSubParty queries the first EssenCompetitionEventSubParty.fdSubPartyType for the main PartyType; if none is returned (or the lookup fails), it returns 0.
- competitionEvent_partyUserInfo takes the SubPartyType from the last stored procedure row returned, then builds the current flat model fields.

Therefore a gate log of partyType=149 subPartyType=0 is not, by itself, proof that a current EventType-34 join assigned PartyType149. It can originate from the most recent row in UserCompetitionEventPartyInfo or from the login-loaded account field. It is consistent with the likely 148/149 pair, but its source must be correlated with the same login session's resolution log before it is treated as the new event's intended DB assignment.

The current unscoped UserCompetitionEventPartyInfo lookup is a compatibility risk when old event rows remain in the database. Do not patch its WHERE clause without first confirming the actual R188607 schema and the authoritative current event discriminator; the deployed legacy table may not have a usable event column.

## 5. Crosswalk summary — do not collapse the numeric domains

| Domain | Current value | Meaning / evidence | Confidence |
|---|---:|---|---|
| Event-channel selector | 47 | 2025Atelier,45,47; catalogue's EventChannel TypeID/tree key | Confirmed |
| Server Competition Event setting | 34 | Passed to usp_competitionEvent_partyJoin as eventType | Confirmed Server-side; DB row not established |
| GameRoomUI TeamIndex base | 148 | Atelier record "8", stored as WORD and consumed by room counts | Confirmed |
| Adjacent TeamIndex | 149 | Client counts base and base+1 as separate room-index values | Confirmed as room-index value |
| Type47 PartyType gate | 148 or 149 | Strict comparator 147 < manager+0x9788 < 150 | Confirmed accepted range |
| ItemPoint PartyType | 148 | Four Atelier item point records | Confirmed for these rows only |
| Scenario Angel/Devil values | 128 / 127 | Same legacy values as Winter2024 Last Chaos; not a verified Atelier PartyJoin mapping | Copied/stale candidate |
| SeasonPass kind/group | 19 / 1 | atelier_seasonpassdata.data | Separate namespace |
| Collection group/type | 23 / 187 | atelier_myateliercollectiondata.data | Separate namespace |
| TradingPost harvest type | 386 | atelier_tradingpostdata.data | Separate namespace |

## 6. What is now safe to conclude — and what remains open

Safe conclusions:

1. The current Atelier GameRoomUI base is 148, and Client room-list code counts base and base+1 room-index values separately; this is not proof of a two-team score model.
2. Type47's PartyType gate independently allows 148 and 149.
3. PartyType148 is directly referenced by Atelier item-point data.
4. The 127/128 values in Atelier Scenario data match the previous Winter2024 Last Chaos pair and must not be copied into an EventType-34 DB seed without a proven current Scenario/PartyJoin edge.
5. Existing Server lookup can reuse a prior event's latest PartyType row because it does not filter by EventType.

Still open:
- The user-confirmed scoring model has no competing sides. PartyType149's role inside the Type47 acceptance interval remains unresolved; do not infer Angel/Devil score factions from stale Scenario fields.
- Direct Client dataflow, if any, from GameRoomUI TeamIndex base into PartyJoin / manager PartyType.
- Whether EventType34 is definitively the Server backend discriminator for this active event, and which current DB rows/procedure tables define it.
- MemberCount/capacity values for GameDataCompetitionEventInfo rows.
- Whether SubPartyType should be 0 or a current subparty set; no R188607 subparty mapping has been established.
- Reward row semantics returned by PartyJoin, and complete PartyUserInfo nested row/footer semantics.

## 7. Next actions

1. Trace the same-session PartyType resolution source (login vs persisted UserCompetitionEventPartyInfo) and decide how the current schema must isolate EventType34 without importing old rows.
2. Keep the Type47 PartyType source trace separate from the GUI's TeamJoin label and room-list TeamIndex. Verify the exact PartyJoin wire220 request independently; do not treat raw207 RandomJoin as EventType membership.
3. Derive member-count, SubPartyType and PartyJoin reward result sets from current R188607 Client behavior/resources; do not copy old 2021 table values.
4. Continue PartyUserInfo nested row/footer analysis before changing the populated serializer or creating new tables/procedures.

## 8. Verification boundary

- Verified Client executable hash and static instruction addresses above.
- Verified Research resource blobs/hashes and source contents listed above.
- Verified current Server C# source paths and query shape.
- No SQL migration, database edit, build, runtime-memory capture, Server startup, or live Client test was performed.


## 9. Type47-specific constructor proves the active PartyType bounds (2026-12-29)

The earlier Gate row in §§3 and 5 is now backed by the Type47-specific constructor, not merely a detached comparator reading.

### 9.1 Constructor identity and configured fields

Client constructor: `0x14016BB50`. Factory allocation/callsite: `0x14105AD25–0x14105AD49` allocates/zeros a `0x308`-byte instance and calls the constructor at `0x14105AD49`.

Constructor string references in the EXE .rdata identify the instance as the 2025 Atelier lobby object:

- VA `0x141CD99B0`: `gui3/2025_Atelier/Lobby/2025_Atelier`
- VA `0x141CD99E0`: `gui3/2025_Atelier/Lobby/2025_Atelier_Lobby.gui`
- VA `0x141CD9A10`: `gui3/2025_Atelier/Lobby/2025_Atelier_TeamJoin_%s_%d.gui`
- VA `0x141CD9A40`: `script/EventChannel/Winter2025/Atelier_Leaflet.txt`

At constructor tail:

- `0x14016BDAC`: writes DWORD `0x182` (386) at `this+0x1F4`.
- `0x14016BDB6`: writes DWORD `0x00960093` at `this+0x1EC`. In little-endian WORD fields this is Min `0x0093=147` at +0x1EC and Max `0x0096=150` at +0x1EE.
- `0x14016BDC0`: writes DWORD `0x22=34` at `this+0x1E8`.

The +0x1F4 value agrees with the Atelier Trading Post `HarvestType=386` resource. The +0x1E8 value 34 agrees numerically with the current Server `useCompetitionEvent=34`; that numeric match is cross-layer evidence, not a claim that the decompiler-visible member is symbolically named EventType or that a DB row for 34 exists.

A separate Type47 method at `0x14016E940` reads DWORD `[this+0x1E8]` at `0x14016E98A`, copies it to a local and passes that value through helper `0x14015FB90` against Client manager state at `+0x96F0`. The helper performs an ordered-map lookup/insertion keyed by that DWORD. This proves the configured 34 participates in Type47 Client state; it does not identify the Server DB schema or prove successful SP results.

### 9.2 Native Gate uses this instance's bounds

Type47 activation method `0x14016CCC0` calls Gate helper `0x140D3F510` at `0x14016CCDF`.

At `0x140D3F574–0x140D3F592`, the helper reads Client manager `+0x9788` as a WORD and compares it against the same Type47 instance fields:

- compare with `[this+0x1EC]`; jump to reject when `PartyType <= 147`;
- compare with `[this+0x1EE]`; jump to reject when `PartyType >= 150`.

Only PartyType **148 or 149** passes these strict bounds. This is a Type47-specific instance gate; it does not read the global EventChannelRenewal `PartyTypeMin/PartyTypeMax` configuration.

### 9.3 Separate EventChannelRenewal min/max loader — not this Gate

The generic Renewal parser at `0x1401E9A0D–0x1401E9AE6` constructs a different global config object and reads keys including `PartyTypeMin` and `PartyTypeMax` into its own fields at global+0x0C/+0x0E.

Research `script/eventchannelrenewal/eventchanneldata.data` blob `004ac561da69279b16b1d4b0989e06493ca57cea` has `StartEventChannel=false` and only old entries for 2022 JSCompany (90–93), 2022 Dimension (94–97), and 2023 DimensionTryOut (102–105). This parser/global does not supply the bounds read by Type47 helper `0x140D3F510`.

### 9.4 Corrected crosswalk conclusion

- PartyType 148/149 is now directly confirmed for Type47 Atelier by its own constructor bounds and Gate helper; TeamIndex1=148 plus room-list base/base+1 is corroborating room-UI evidence, not the sole basis.
- Atelier Scenario's 127/128 values are incompatible with the Type47 constructor's accepted interval if used as PartyType values. Treat those Scenario values as stale/copied until a specific active Scenario consumer is found; do not seed them into current event DB tables.
- The direct dataflow from GameRoomUI TeamIndex1 to PartyType / manager+0x9788 remains unproven. The two independent facts happen to agree numerically at 148/149.
- Server `useCompetitionEvent=34` aligns with the Type47 instance's +0x1E8 constant. Current GameData/DB rows, member-count values, SubPartyType rules, and stored procedure result semantics remain open.
- No DB row, SQL migration or production handler change is justified solely by these constants.


## 11. Live DB cross-check for Atelier PartyType 148/149 (2026-12-30)

The user supplied current live schema/data output from MariaDB 10.4.28. The SubParty mappings returned are for main PartyTypes 61, 62, 127, 128 and 140 only; no main-party mapping for 148/149 was supplied. The supplied PartyType/counter pairs `107,108,111,115,119,123,127,128,136,140` do not include 148/149, but the exact query header was not provided, so they are recorded only as an untyped point/counter result—not as the definitive `GameDataCompetitionEventInfo` set.

The live PartyJoin procedure confirms that the active EventType obtains its main PartyType candidates from `GameDataCompetitionEventInfo` and its definition rows from `EssenCompetitionEventInfo`. The user reports the EventType-34 target query finds the expected columns but no rows. Without the 148/149 subparty mapping, the shown PartyJoin routine can return SubPartyType 0; do not invent extra subparty IDs or transplant the 127/128/140 mapping.


## 12. User correction and Client/Server room-join separation (2026-12-30)

**Authoritative user correction:** Atelier EventType 34 points are personal points. This event does not have competing score teams/factions. This supersedes the earlier §1 wording that described 148/149 as a two-team index pair and any earlier inference that PartyTypes 148/149 should be treated as opposing event-score sides.

Keep these three contracts distinct:

1. **Type47 activation gate:** the Type47 constructor accepts Client PartyType values 148 or 149 (strict range 147 < PartyType < 150). This is a gate interval only; it does not prove the two values are score teams.
2. **Atelier ItemPoint resource:** the four Potion mappings 132388/132394/132400/132406 are all PartyType 148. They update the individual user's EventType-34 point state. There is no PartyType-149 ItemPoint row in the checked resource. Do not create team aggregate behavior or invent a second ItemPoint mapping.
3. **Room QuickJoin vs Competition PartyJoin:** Client RandomJoin from the Type47 GUI emits raw207 eServer_QUICK_JOIN_REQ; Server ClientConnection routes it to GameRoomHandle.Handle_RandomEnterRoom. The Competition Event PartyJoin is a separate raw220 request routed to CompetitionEventHandle.Handle_PartyJoin, which calls usp_competitionEvent_partyJoin. The raw207 request is room entry, not the event-membership PartyJoin operation.

The Server's generic Handle_RandomEnterRoom checks RoomKindInfo.Channel and, only for Channel 46 or 47, uses currentAccount.PartyType & 1 to choose the Red/Blue room-capacity filter. That is a room-placement rule, not a point-aggregation rule. Its applicability to Atelier room kinds 392–402 is not yet established because RoomHolder.RoomKindInfos is loaded from live usp_getRoomKindID; the relevant channel values and EssenCompetitionEvent_PlayerCount rows still need read-only verification. Do not use this conditional room-placement code to justify EventType-34 team scores.

The EventType-34 DB seed decision remains open. Live results show no EventType-34 definitions or GameData candidates for 148/149 and no SubParty mapping or membership rows. Do not add both 148 and 149 to GameDataCompetitionEventInfo: the legacy PartyJoin procedure selects the least-populated candidate and would distribute users across them. The only proven point-eligible PartyType is 148; whether the minimum compatible path is a single PartyType-148 definition/candidate or an R188607-only PartyJoin adapter must be determined from the EventType-32/PartyType-140 single-candidate reference and the Client raw220 request contract. No database mutation or production code change is authorized by this evidence alone.


## 2026-12-30 correction — actual Atelier GUI action routing

The prior crosswalk's next-step note referring generally to tracing `SelectJoin` must be read with the corrected executable trace: no literal `SelectJoin` was found in the hash-verified R188607 EXE. VA `0x140D51AA2` references `RandomJoin_{}`, not SelectJoin. The numbered controls `Join_1`…`Join_10` enter the `Join_` branch and directly emit raw207 QUICK_JOIN_REQ; RandomJoin_ is a second raw207 branch. TeamJoin_ and GroupJoin_ instead construct callback/state objects; no direct raw207 serialization is visible in those branches. Full packet field order and exact offsets are saved in `G01_Atelier_Client_Join_Action_QuickJoin207_Trace_2026-12-30.md`.

Do not infer that one of these GUI actions sends raw220 PartyJoin. The outgoing raw220 caller/body remains unidentified. The Type47 PartyType gate and personal ItemPoint model do not alter that proof boundary.
