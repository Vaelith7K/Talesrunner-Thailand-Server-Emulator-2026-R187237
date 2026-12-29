# G01 — R188607 Party Join Client Contract and DB Seed Requirements

- Recorded: 2026-12-28 (Asia/Bangkok)
- Target Client: R188607
- Client executable: Library `trgame_unpacked(1).exe`
- SHA-256: `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`
- Research repository: `Vaelith7K/TalesRunner-R188607-Server-Research`
- Research revision used for resource provenance: `main` / `b3d8e191e06aadc5932c1b74cd3066180571bceb`
- Server repository/branch: `Vaelith7K/Talesrunner-Thailand-Server-Emulator-2026-R187237` / `work/r187237-room-inner-opcode-compat`

## 1. Why the old DB failure is a data-contract gap, not a missing handler

The R188607 Server source already dispatches Party Join and calls the stored procedure:

- `AgentServer/AgentServer.Packet/CompetitionEventHandle.cs`, `Handle_PartyJoin`.
- `competitionEvent_partyJoin` sets `CommandText = "usp_competitionEvent_partyJoin"`.
- Its `eventType` parameter is explicitly assigned from `ServerSettingHolder.ServerSettings.useCompetitionEvent` as Int16.
- The current R188607 runtime default supplies `useCompetitionEvent=34` when the Client-visible key is missing. This is a runtime setting, not proof that the DB has event 34 data.
- The supplied procedure selects `fdPartyType` from `GameDataCompetitionEventInfo` where `fdEventType = eventType`. If eventType 34 has no row, `joinPartyType` remains NULL and the later insert into NOT NULL `fdPartyType` fails.

Therefore, the current log `Column 'fdPartyType' cannot be null` is explained by missing EventType-34 configuration. The request reached the existing handler and procedure. Do not add a duplicate PartyJoin handler to address this error.

## 2. Client ACK parser — exact structural contract

The SHA-verified Client disassembly at VA `0x14079D460` (PartyJoinOK receive path) establishes this successful ACK layout:

| Order | Width | Client destination / use |
|---|---:|---|
| 1 | 4 bytes | Result/status DWORD; non-zero branches to the failed callback |
| 2 | 2 bytes | PartyType written to Client manager +0x9788 |
| 3 | 2 bytes | SubPartyType written to Client manager +0x978A |
| 4 | 4 bytes | Reward-record count |
| 5 | 20 bytes × count | Reward records copied into a vector |
| 6 | — | Callback invoked with PartyType, SubPartyType and the reward vector |

The Client calls the success event handler through the manager vtable at +0x2188, passing the two 16-bit party values and the reward vector. A non-zero status branches to the failure callback at vtable +0x2190.

Consequences:
- PartyType and SubPartyType are separate 16-bit values in the success ACK; they are not interchangeable.
- The ACK reward row is exactly 20 bytes. Do not infer its five DWORD semantics from the stride alone; trace the downstream reward consumer before implementing or populating reward rows.
- A valid Party Join success must supply both PartyType and SubPartyType, plus a correctly framed reward count/vector.
- This parser trace proves Client structure, not that the current Server serializer's body is byte-for-byte accepted. The serializer still needs a direct field-order cross-check against this parser.

## 3. R188607 resource evidence for the Atelier PartyType

Research resource `script/eventchannel/eventchannelgameroomui.data` (blob `59292289933525e04f2045dc4351014e89d68094`) has entry `"8"`:

- GUI: `gui3/2025_Atelier/gameroom/gameroom_2025_Atelier.gui`
- Team GUI: same Atelier game-room GUI
- Room title: `เทลส์อาเตลิเยร์`
- `TeamIndex1 = 148`
- Single-team room kinds: `392,393,394,395,396,397,398,399,400`

This is direct Client resource evidence that the 2025 Atelier game-room configuration uses TeamIndex1 148. Separately, the Type47 constructor/gate trace proves its accepted PartyType interval is strict 147 < PartyType < 150, so the only accepted integer values are 148 and 149.

**Proof boundary:** TeamIndex1=148 plus the gate interval does not by itself prove the exact DB rows for both main parties, which PartyType should be assigned to each user, or any SubPartyType values. Do not invent 149 or subparty mappings based only on the upper gate bound.

## 4. Client resources checked and excluded from the EventType-34 party seed

The following resources were inspected to avoid conflating similarly named IDs:

- `script/eventchannelrenewal/eventchanneldata.data` (blob `004ac561da69279b16b1d4b0989e06493ca57cea`) contains old 2022 JSCompany, 2022 Dimension and 2023 DimensionTryOut entries (CompetitionType 22/23/24 and PartyTypeMin/Max 90–105). It is not the 2025 Atelier entry.
- `script/eventchannelrenewal/roomgui/gameroomuichannelpartyjoin.data` (blob `586aeead6403c490fe78739b5d0c85e8a44f452b`) contains three older room GUI definitions (2021 EmotionIsland, 2022 JSCompany and 2022 Dimension). It does not define Atelier PartyType 148/149.
- `script/eventchannelrenewal/roominfo/essencompetitionevent_mapoption.txt` (blob `a21bcd5dc3ba424eda1fa9fac06cc0441c7214dc`) is a map-option catalogue with columns `fdNum, fdMapNum, fdGameMode, fdSteppingMode, fdItemMode, fdMinUserCount, fdMaxUserCount`. Its row `fdNum=34` is map 5157 with 8–8 users. This `fdNum` is a map-option row key, not the Server `fdEventType=34`; do not copy it into `GameDataCompetitionEventInfo` as an event definition.

The current resource crosswalk confirms that old EventChannelRenewal tables are not sufficient to seed the 2025 Atelier Party Join DB. The missing resource evidence is the actual party/team configuration source consumed by the Client/Server for the current competition event, not another generic old map-option row.

## 5. DB tables and current seed requirements

The supplied legacy procedure contract uses:
- `GameDataCompetitionEventInfo(fdEventType, fdPartyType, fdMemberCount)`
- `EssenCompetitionEventInfo(fdEventType, fdPartyType, fdMemberCount)`
- `EssenCompetitionEventSubParty(fdMainPartyType, fdSubPartyType, fdMemberCount)`
- `GameDataCompetitionEventSubParty(fdSubPartyType, fdMemberCount)`
- `UserCompetitionEventPartyInfo(fdPartyType, fdSubPartyType, ...)`

User-provided current data showed GameData EventType values 13–32 only; no EventType 34. Existing MainParty→SubParty mappings included 61→63/64/65, 62→66/67/68, 127→130, 128→132, and 140→142/141. These are historical rows and do not establish the Atelier mapping.

A safe R188607 seed must be derived in this order:
1. Establish all Client-defined main PartyType values for EventType 34 (148 is confirmed as Atelier TeamIndex1; the second team, if any, still needs a direct source).
2. Establish each PartyType's SubPartyType set and the selection/member-count rules.
3. Establish the Essen/configuration mirror rows and the runtime GameData rows expected by the procedure.
4. Establish reward rows returned by the procedure, including their exact 20-byte Client ACK semantics.
5. Only then create a transaction-wrapped, idempotent SQL migration with precondition checks, backup/export and rollback. Do not insert speculative rows now.

## 6. Server implementation review still required

The existing procedure and C# caller have two important contracts to verify before a production change:

- C# expects the procedure's first result set to contain reward columns `rewardType, rewardItem, rewardCount`, followed by a second result set containing `joinPartyType, SubPartyType`.
- C# currently treats a successful procedure call as `eCompetitionEventResult_OK`; DB exceptions become DBERROR. It does not itself validate that returned PartyType/SubPartyType are non-zero or inside the Client gate interval.
- The Client parser expects a 4-byte status, then 16-bit PartyType and SubPartyType, then a 32-bit reward count and 20-byte reward records. Verify the current `CompetitionEvent_PartyJoinOK` serializer against this exact order before relying on it.
- `Handle_PartyJoin` sends PartyJoinOK first, then PartyUserInfo, RoomKindPlayerNum and SeasonChannelSchedule after a successful join. The PartyUserInfo ACK also writes the gate's PartyType/SubPartyType fields; verify its parser/serializer separately.

## 7. Next concrete investigation

1. Trace the Client's downstream success consumer for the reward vector passed by `0x14079D460`, to assign the five 32-bit fields in each 20-byte record.
2. Trace the exact Client resource/loader that provides the second PartyType and SubPartyType mapping. Do not infer these from TeamIndex1 or PartyType gate bounds.
3. Fetch and compare the full current Server `CompetitionEvent_PartyJoinOK` and `CompetitionEvent_PartyUserInfo` serializers with the two Client parsers.
4. Once those contracts are proven, write the EventType-34 DB seed and only the necessary stored-procedure/handler changes, with migration/rollback and acceptance coverage.
5. Re-run the PartyJoin path and capture raw220/logical1706 through successful ACK and PartyUserInfo. No such success test is claimed in this checkpoint.

## 8. Verification boundary

- Client executable hash: verified against the uploaded Library file.
- Client PartyJoinOK parser field widths/order and 20-byte reward stride: statically disassembled and confirmed.
- Atelier TeamIndex1=148: confirmed from R188607 Research resource.
- Type47 PartyType accepted values 148/149: confirmed from the previously documented Client comparator.
- Missing EventType 34 in the supplied GameData rows and procedure failure: confirmed from user-supplied DB output.
- Server dispatch/handler/procedure call path: confirmed from current Server source.
- Exact second PartyType, SubPartyType rows, reward record semantics, live DB seed, serializer compatibility, C# build and live Client success: not yet confirmed.
- No production C# or DB mutation was made in this investigation.


## 9. Follow-up: Server PartyJoinOK serializer matches the Client parser

The current Server serializer `AgentServer/AgentServer.Packet.Send/CompetitionEvent_PartyJoinOK.cs` was fetched and compared against Client VA `0x14079D460`.

The Server writes:
1. result as Int32;
2. PartyType as Int16;
3. SubPartyType as Int16;
4. reward count as Int32;
5. each reward as five Int32 values: `type, id, count, int.MaxValue, 0`.

This matches the Client parser's header widths/order and 20-byte record stride. The Client downstream reward-vector consumer at VA `0x141666610` advances each record by 0x14 bytes and passes only the first three DWORDs (record +0x00, +0x04, +0x08) to `0x141666400`; the final two DWORDs are not read by this consumer. Thus the current 5-Int32 row is structurally compatible with the observed consumer. Do not rewrite PartyJoinOK serialization as a fix for the NULL fdPartyType error.

The Client PartyUserInfo parser at VA `0x14079CC00` is a separate, more complex path; its Server serializer must remain separately verified. A correct PartyJoinOK does not prove the subsequent PartyUserInfo payload is accepted.

## 10. Additional R188607 resource cross-check — PartyType 148

Three more Research resources were fetched in full:

- `script/clientiteminfo/essencompetitionevent_itempoint.txt` (blob `c09f2a1c6b14c18e4502396b421df2be046a4ef8`) has four Atelier-era item-point rows for PartyType 148: item IDs 132388, 132394, 132400 and 132406 with point values 100, 1000, 10000 and 50000. No PartyType 149 row exists in this file.
- `script/essencompetitioneventwinnerreward.txt` (blob `061dd1dbb01d9b81ac65c735f7aaa29f290677a4`) has 38 data rows and no fdEventType 34 row.
- `script/essencompetitionpointreward.txt` (blob `44eccb67288a0b9a35202cfbdfc0611cffb75a1d`) has 816 data rows and no fdCompetitionType 34 row.

These negative results show the legacy reward resources do not provide a ready-made EventType/CompetitionType-34 reward definition. They do not prove that the new EventType-34 PartyJoin must return reward rows; the procedure's actual reward result set and Client callback semantics still need tracing. The four item-point rows strengthen the evidence that PartyType 148 is a live Atelier identifier, but do not establish PartyType 149's role or any SubPartyType mapping.

### Updated implementation conclusion

- Existing PartyJoinOK serializer is structurally aligned; leave it unchanged unless a later parser trace identifies a concrete mismatch.
- The current failure remains a DB seed/procedure data problem: EventType 34 has no matching PartyType row.
- PartyType 148 is now supported by two independent Client resources: Atelier GameRoomUI `TeamIndex1=148` and four `EssenCompetitionEvent_ItemPoint` rows. PartyType 149 is only within the Type47 gate interval; no independent resource row has been found for it yet.
- Next exact work remains Client PartyUserInfo parser/serializer comparison, downstream reward callback trace, and locating the authoritative current party/subparty source. No speculative EventType-34 seed yet.


## 11. Type47 constructor cross-check closes the PartyType-number uncertainty (2026-12-29)

The same R188607 Client EXE was re-disassembled around constructor `0x14016BB50` and activation Gate `0x140D3F510`:

- Type47 activation method `0x14016CCC0` calls helper `0x140D3F510` at `0x14016CCDF`.
- Its own constructor writes `0x00960093` as DWORD at `this+0x1EC`: low WORD 147 at +0x1EC, high WORD 150 at +0x1EE. The Gate helper reads manager WORD `+0x9788` and uses strict comparisons; accepted values are exactly 148 and 149.
- Constructor string references identify 2025 Atelier lobby/team-join resources, so this is not the generic Renewal event config.
- Constructor writes `this+0x1E8=34` and `this+0x1F4=386`. A later Type47 method reads +0x1E8 and uses it as a Client manager +0x96F0 map key. The numeric 34 agrees with Server `useCompetitionEvent=34`; exact DB meanings/rows are not established by this Client field alone.
- The global EventChannelRenewal `PartyTypeMin/Max` parser belongs to a different config object and only has old 2022/2023 ranges 90–105 in the Research data. Do not use it to interpret Type47's Gate.
- This closes the need to infer the current two PartyType numbers from GameRoomUI TeamIndex1. It does **not** prove which team label corresponds to 148 versus 149, or the event's subparty/member-count/reward rows.

Implementation impact: do not seed 127/128 from the copied Atelier Scenario file. Keep the current Server PartyJoin/PartyUserInfo populated serializer unchanged until the actual EventType-34 procedures and nested Client wire semantics are established. PartyJoinOK serializer remains structurally compatible with the observed 20-byte reward row parser. No production source or DB mutation was made.


## 12. Atelier TeamJoin RandomJoin action is QUICK_JOIN_REQ, not PARTY_JOIN_REQ (2026-12-29)

This closes one tempting but incorrect shortcut in the TeamJoin UI trace.

### 12.1 RandomJoin callback → quick-join packet builder

- The Type47 TeamJoin GUI action dispatcher compares the action name against `RandomJoin` (11 bytes) at `0x140D4FCEA–0x140D4FCF1`.
- On match it enters the callback path, builds the action state and calls `0x140D50740` at `0x140D4FE97`.
- `0x140D50740` reads the callback state stored at `this+0xC8`, extracts its values and reaches packet assembly helper `0x140739F50`.
- In `0x140739F50`, at `0x14073A165`, the packet buffer receives WORD opcode `0x00CF` at buffer+`0x08`. The following fields are copied from the callback/context into the buffer: a DWORD at +0x0A, three bytes at +0x0E/+0x0F/+0x10, and two DWORDs at +0x11/+0x15. The assembled frame is passed to helper `0x1406E8F90` at `0x14073A29B`.
- R188607 opcode TSV `tools/trgame_client_opcodes_R188607.tsv` maps wire index **207** to `eServer_QUICK_JOIN_REQ`. It maps wire index **220** to `eServer_COMPETITION_EVENT_PARTY_JOIN_REQ`.

Therefore, the observed `RandomJoin` action path is a QuickJoin request path (wire 207), not proof of the Competition Event PartyJoin request (wire 220). Do not use this 207 payload as the schema for `competitionEvent_partyJoin`, and do not interpret its fields as PartyType without a separate consumer/decoder trace.

### 12.2 SelectJoin is only traced to generic action registration

- The `SelectJoin` literal is referenced at `0x140D51AA2`; the code builds a command/action descriptor and registers it through the generic GUI dispatch/map helpers (`0x140048500`, `0x1416D6C70`).
- That code does not itself show a PartyJoin request or an outgoing opcode. Its eventual consumer remains open.
- The visible `RandomJoin` and `SelectJoin` labels must not be assumed to share the same wire request.

### 12.3 Current PartyJoin request boundary

- The Server's current `competitionEvent_partyJoin` handler does not read fields from its `PacketReader`; it invokes the configured stored-procedure path with `ServerSettings.useCompetitionEvent` and uses the resulting server-side state.
- This is consistent with, but does not prove, a DB/procedure-assigned PartyType rather than a client-supplied PartyType.
- The actual Client callsite and wire body for opcode 220 remain unidentified. We have not established whether 220 is no-body or carries data in this build.
- Next: find a real 220 request builder / server-observed receive body, then trace the Type47 SelectJoin consumer and compare the final PartyType source on one login/session. Until then, preserve the 148/149 Gate fact but do not create PartyJoin seed rows or alter handler parsing.

No Client code was patched. No Server C#, SQL or DB was changed, and no build or live-client test was run.


## 13. Main DB dump availability and read-only PartyJoin discovery (2026-12-29)

The repository was checked for authoritative database bytes before planning any PartyJoin schema or seed:

- `database/reference-dumps/README.md` records that the main `tr_game_db_utf8mb4.sql` attachment is available only as a Git LFS pointer, not the SQL payload. Its declared object size is 175,143,181 bytes and LFS SHA-256 is `0777dd38e1bfa7884d05abf82eb3d3a7f5f82439f265d2390d94b5e1d0a08076`.
- The accessible `20260923_tr_game_db_log_utf8mb4.sql` is a 6,480-byte export dated 2026-09-23 02:08:33, MariaDB 10.4.28, with eight log-table definitions only. It contains no main `tr_game_db` schema or PartyJoin procedure body.
- Existing `database/diagnostics/G01_competition_event_map_readonly.sql` checks `partyInfo` / `partyUserInfo` routines and a limited set of legacy tables; it does not identify the actual PartyJoin procedure signature/body or all relevant event columns.
- Added `database/diagnostics/G01_Atelier_PartyJoin_ReadOnly_Discovery.sql`. It discovers routine definitions and parameters, candidate event/party/subparty tables and columns, and conditionally reads existing PartyType/SubPartyType and PartyPoint distributions. It only reads INFORMATION_SCHEMA and SELECTs; it does not alter persistent DB objects or rows.

Therefore no database contract, table DDL or EventType-34 seed should be inferred from the LFS pointer or old log-only export. Client Type47 evidence establishes its own constant 34 and accepts PartyType 148/149, but live DB rows, party capacity, SubPartyType rules, PartyJoin reward result sets and the nested PartyUserInfo result schema remain unverified. Run the read-only diagnostic against the active DB and save every result set before designing any migration.


## 14. Live MariaDB PartyJoin contract and EventType-scoping correction (2026-12-30)

The user supplied the deployed procedure bodies, routine signatures and table schema from `tr_game_db` on MariaDB 10.4.28. The detailed contract is in `G01_Atelier_Live_DB_Procedure_Contract_2026-12-30.md`.

- The live PartyJoin procedure performs server-side least-member allocation from `GameDataCompetitionEventInfo` for the supplied `eventType`, then chooses an eligible least-populated SubParty, calls AfterProcess, and returns reward rows followed by PartyType/SubPartyType. No duplicate handler is needed.
- The user reports the EventType-34 lookup has the columns but no target rows. Both `EssenCompetitionEventInfo` definition rows and matching `GameDataCompetitionEventInfo` runtime rows are required. No speculative seed was added.
- `UserCompetitionEventPartyInfo` has no `fdEventType`. The old Server precheck selected the latest row by UserNum only, broader than the live SP's own event-scoped AlreadyJoined test. R188607 now joins to `EssenCompetitionEventInfo` and filters current EventType; other profiles keep the old resolver. The same EventType is passed to the SP and its already-joined fallback.
- The PartyUserInfo SP returns rows for all of a user's event memberships with PartyType/EventType and no ORDER BY. R188607 now uses the active EventType+PartyType row for the ACK header SubPartyType, but retains every row for the Client collection. It also clears a stale Account.SubPartyType to zero when the active event has no subparty.
- No SubParty mapping for main PartyType 148/149 was supplied; no subparty ID is invented. The procedure supports SubPartyType zero.
- The supplied `usp_competitionEvent_addPoint` team-aggregate branch does not include EventType34. It can update user point/accPoint, but does not update the GameData team aggregate for EventType34. Trace the actual Atelier point producer before depending on team totals.
- `fdRewardGroupID_byChoiceJoining` exists in Essen config but is not read by the supplied AfterProcess. Do not map Scenario 9090/9091 reward keys to it without a proven consumer.

Source update commit: `62efa05126e3d4cced395ec6e56276ca7057214a`; SubParty zero-state follow-up: `7dd32cc8edc13f6227938500ef77e212213f9856`.

No DB rows, settings or stored procedures were changed. Populated PartyUserInfo serializer remains unchanged. No Release build or live Client test has been performed.
