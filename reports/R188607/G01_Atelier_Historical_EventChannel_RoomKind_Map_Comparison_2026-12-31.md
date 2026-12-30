# G01 Atelier — Historical EventChannel RoomKind / MapInfo Comparison

## Purpose

After the user returned all 19 result sets from G01_Atelier_Entry_Guards_And_Map_Support_ReadOnly.sql as empty, the auxiliary Atelier guard and map-support candidates were closed as data sources for the target IDs. This comparison moves one level earlier in the same G01 blocker: compare Atelier against historical R188607 Event Channel Client resources, then query the live Server DB for the exact Server-side records for those same historical RoomKinds and MapNums.

This is an evidence-gathering step only. No value is copied to Atelier and no DB mutation is proposed.

## Client resource comparison

Research repository: Vaelith7K/TalesRunner-R188607-Server-Research, branch main.

| Event resource | Blob SHA | Client RoomKind IDs | Client MapNums |
|---|---|---|---|
| script/eventchannel/winter2025/atelier_roominfo.txt | e4de55a02815115cf80631a8c03d3fd855dd3290 | 392–400, 402 | 5314, 5315, 80301, 80302, 5316, 5317, 5318 |
| script/eventchannel/summer2025/summer2025_roominfo.txt | a85cc7650c3b919fa222040544680dd09d0ddc05 | 381–386 | 5308, 5309, 80201, 80202, 5310, 5311 |
| script/eventchannel/spring2025/spring2025_roominfo.txt | ebd54c2aeb1f67cae572cff323366084b78b1079 | 369–374 | 98029, 98030, 98031, 5266, 80001, 98032 |
| script/eventchannel/conan2025/conan2025_roominfo.txt | 81366f6ada0c48b11bb0fd75cec217b6ec037862 | 388–390 | 5313, 5309, 5310 |
| script/eventchannel/winter2024/winter2024_roominfo.txt | ae1387fbab2f0fccf89c606fd2548b42c5dbf20f | 352–360 | 5245, 5246, 98027, 98028, 5247, 5248, 5249, 8801, 5250 |
| script/eventchannel/prewinter2024/prewinter2024_roominfo.txt | 5cc24e575dff8817ad0f60e579437c954a47eac7 | 350–351 | 98025, 98026 |
| script/eventchannel/autumn2023/autumn2023_roominfo.txt | 48edba972a7a9a1064d888b3cc3e415cb91fb9c9 | 323–327 | 5207, 5208, 5203, 5204 |
| script/eventchannel/winter2023/winter2023_roominfo.txt | 7f74f9fa5f6eb46d383836276ac896009278d84b | 328–336 | 5210, 5211, 5212, 5214, 5213, 5215, 5216, 98015, 98016 |
| script/eventchannel/summer2024/summer2024_roominfo.txt | 5dda67282b64abfb16f2b46c5501ce1dc3db9134 | 341–348 plus 185 | 5221, 5222, 5223, 98022, 5224, 5225, 98023, 5236, 98024 |
| script/eventchannelrenewal/roominfo/spring2023_roominfo.txt | 8cacf882374c4a936f3646efff541be2602c9e39 | 310–314 | 4128, 5184, 5188, 5189, 5190 |
| script/eventchannelrenewal/roominfo/summer2022_roominfo.txt | 438b767b06d4862713b26768ec478e5b2f9c2596 | 285–292 range (non-contiguous listed rows) | 5187, 5185, 5186, 5184, 5181, 5182, 5183, 98008 |
| script/eventchannelrenewal/roominfo/winter2022_roominfo.txt | 074d5442dd1aa824daa4ba0814e0f6267de80157 | 298–309 | 5001, 5188, 5189, 5190, 5191, 5192, 5193, 5194 |

The table records Client resource associations only. Client fdRoomMode, TeamMode, ItemMode and QuickJoinItemMode must not be substituted for Server GameMode, Channel, PlayMode or PlayerCount values.

## What is already proven on the live DB

The user's previous live DB results establish:
- Server RoomKind rows 381–386 exist with GameMode54 / Channel61 / PlayMode3.
- Server RoomKind row387 exists with GameMode9 / Channel59 / PlayMode2.
- PlayerCount rows for 381–387 were returned, with distinct Min/Max pairs and fdUse=1.
- EssenMapNumByRoomKind has Summer control mappings 381→5308, 382→5309, 383→80201, 384→80202, 385→5310, 386→5311.
- Atelier target RoomKinds392–400/402 have no rows in essenroomkindid or EssenCompetitionEvent_PlayerCount; target maps have no tblMapInfo rows.
- All 19 results in G01_Atelier_Entry_Guards_And_Map_Support_ReadOnly.sql were reported empty, including the Server-consumed EssenAssaultModeLimitInfo query. No target auxiliary guard/map-support rows were found.

This establishes a live Server-side data gap for Atelier rather than a failure to identify an alternate populated auxiliary table.

## Important hypothesis — not a value assignment

The Summer 2025 controls show that Client Event Channel room kinds 381–386 were provisioned as Server GameMode54 / Channel61 / PlayMode3. Since Atelier is another 2025 Event Channel resource using RoomKinds392–400/402, these Summer rows are useful controls for testing the shape of the DB configuration.

However, no direct source establishes that all Atelier room kinds should use the same tuple, and individual RoomKinds may differ in capacity, play mode, game rule and map configuration. The prior Summer controls also show that PlayerCount Min/Max varies by RoomKind, so one shared Min/Max cannot be inferred.

No Server values are approved for insertion by this report.

## New read-only DB comparison diagnostic

Committed file:
database/diagnostics/G01_EventChannel_Historical_RoomKind_Map_Comparison_ReadOnly.sql

It queries nine result sets:
1. Server essenroomkindid records for RoomKinds285–402.
2. EssenCompetitionEvent_PlayerCount for RoomKinds285–402.
3. EssenMapNumByRoomKind for RoomKinds285–402.
4. tblMapInfo for maps referenced by the historical event resources plus all seven Atelier maps.
5. EssenCompetitionEvent_MapOption for the same map set (MapOption fdNum remains a MapOption key).
6. EssenRoomKindAttr for RoomKinds285–402.
7. EssenMapEvent historical rows for RoomKinds285–402.
8. EssenMapBoardInfo historical rows for RoomKinds285–402.
9. EssenAssaultModeLimitInfo for RoomKinds285–402.

The output will show whether server provisioning patterns are consistent across adjacent Event Channel editions and which exact MapInfo tuples exist for map types used by the same event subsystem. It cannot prove that a historical value is the correct Atelier value; it narrows the source search and identifies exact analogues for review.

## Next steps

1. Run the new nine-result diagnostic in Navicat and return all result sets.
2. Compare historical Client RoomKind↔MapNum pairs with actual Server RoomKindInfo, PlayerCount, crosswalk and MapInfo rows.
3. For each Atelier row, classify whether it has a uniquely matching historical analogue (same event mode, map family and Client room settings) or remains unknown.
4. Only create guarded DML after a direct mapping or a sufficiently specific authoritative analog is established and the user has reviewed the exact proposed values.
5. Re-evaluate the NormalRoom goal-time null risk after exact MapInfo rows have been identified.

## Status

- All 19 auxiliary Atelier guard/map-support query results: user-reported empty.
- Historical Client Event Channel resource comparison: static Client evidence collected.
- Live Server comparison for RoomKinds285–402 and historical maps: pending new Navicat diagnostic.
- Production C# / DB migration: none.
- Build / startup / live R188607 test: not performed in this checkpoint.


## Server runtime consequences of the historical tuple (source-verified)

The comparison also needs to account for what each Server field controls; the field names are not interchangeable:

- AgentServer TryCreateRoomForQuickJoin first requires RoomKindInfo. It classifies a room as Event when Channel equals EventChannelId (61), OR when RoomKindID>=310 and an enabled PlayerCount entry exists. The R188607 Atelier map switch supplies MapNum for Atelier kinds once RoomKindInfo exists. This proves that a RoomKindInfo row with Channel61 would be sufficient for the Event classification even without PlayerCount, but it does not prove Atelier's Channel value.
- RoomServer NormalRoom.setGameMode copies GameMode/Channel/PlayMode from RoomKindInfo. In the GameMode switch, value54 falls through to the default capacity branch: 8 slots and is8Player=true. A matching enabled PlayerCount row overrides the maximum slot count with fdMax and disables is8Player.
- NormalRoom.CheckReadyPlayerNum separately enforces PlayerCount.fdMin when a PlayerCount row is loaded. Thus PlayerCount absence is not the same as zero capacity: the room uses the GameMode default maximum, but the extra event-specific minimum-player check is absent.
- PlayMode2 auto-readies an entrant; other PlayMode values do not take that code path. The Summer2025 controls use PlayMode3, but Atelier PlayMode remains unproven.
- NormalRoom.setMapNum stores the requested map and loads RuleType / RuleType_New only when MapInfo exists. The missing Atelier MapInfo does not prevent construction at this method, but the GoalIn path still dereferences MapInfo.GoalInLimitTime without checking the TryGetValue result, so it must be resolved before playable goal-in testing.

Sources:
- AgentServer/AgentServer.Packet/GameRoomHandle.cs blob 240fe586a3b9ed3185d6a7a6ccfcb8c1770ad5c54.
- RoomServer/RoomServer.Structuring/NormalRoom.cs blob a3e46e629477affc297413d4b7042ef5e3fdfeda.
- AgentServer/AgentServer.Holders/RoomHolder.cs blob e4bfd19c6875dfbee096a67801cfe3415982de3d.


## 2026-12-31 — User returned all nine historical comparison result sets

**Evidence source:** User-provided Navicat result sets from live `tr_game_db` (MariaDB 10.4.28), for the nine SELECT statements in `database/diagnostics/G01_EventChannel_Historical_RoomKind_Map_Comparison_ReadOnly.sql`. These are operator-supplied DB results, not independent direct DB execution by this report author.

### Result 1 — Server RoomKindInfo

The populated Event Channel rows in RoomKinds285–386 consistently use `fdGameMode=54` and `fdChannel=61`. Their `fdPlayMode` varies historically:
- Summer2022 RoomKinds285–292: PlayMode1/2/3.
- Winter2022 RoomKinds298–309: PlayMode1/2/3.
- Spring2023 RoomKinds310–314: PlayMode3.
- Summer2023 RoomKinds315–321: PlayMode2.
- Autumn2023 RoomKinds323–327: PlayMode2/3.
- Winter2023 RoomKinds328–336: PlayMode1/2.
- Summer2024 RoomKinds341–348, Winter2024 RoomKinds352–360, Last Chaos Warzone361–368, Spring2025 RoomKinds369–374 and Summer2025 RoomKinds381–386: PlayMode3.

Other non-Event-Channel room kinds in the same ID range use different GameMode/Channel combinations (for example League, GuildMatch, MapCraft and matching-party kinds). This makes the repeated 54/61 tuple a strong historical signature for this Event Channel family, not a universal rule for all high RoomKind IDs.

**Important Client/Server distinction:** the Research Client resource has Spring2025 `fdRoomMode=305..310` and Summer2025 `fdRoomMode=318..323`, while the live Server rows for those RoomKinds all have `fdGameMode=54`. Therefore Client `fdRoomMode` is conclusively not Server `fdGameMode`; Atelier's Client values 392..402 cannot be copied into `fdGameMode`.

**Atelier conclusion:** all ten Atelier rows are `fdType=0` in `script/eventchannel/winter2025/atelier_roominfo.txt`, so GameMode54/Channel61 is a high-confidence *historical-family candidate* for RoomKinds392–400/402. PlayMode3 is the consistent pattern in the newer 2024–2025 seasonal Event Channel rows, but the older history proves PlayMode is not a timeless invariant. These are evidence-based candidates, not values already present in the target DB or a direct Client declaration. Do not claim target rows exist.

### Result 2 — PlayerCount

No rows exist for Atelier RoomKinds392–400/402. Historical active examples show why Min/Max must be evaluated per RoomKind:
- Spring2025: RoomKinds369–374 each `fdMin=1, fdMax=8, fdUse=1`.
- Summer2025: 381 = 4/8/1; 382 = 8/8/1; 383 = 8/8/1; 384 = 8/8/1; 385 = 12/12/1; 386 = 8/8/1.
- Spring2023 RoomKinds310–314 also had 1/8/1.
- Numerous older rows exist with `fdUse=0`; their stored Min/Max values are not active limits.

No historical PlayerCount tuple can be assigned to every Atelier room. MapOption Min/Max is not a safe substitute: the MapOption row for Map5308 has 8/8, while the actual PlayerCount row for its Summer2025 Client RoomKind381 is 4/8/1.

### Result 3 — EssenMapNumByRoomKind

No Atelier RoomKind392–400/402 rows were returned. Historical behavior is not always one-to-one:
- Summer2025 RoomKinds381–386 have one matching map row each.
- Spring2025 RoomKinds369–374 include map pools: e.g. 369 has 5263, 5264 and 98029; 370 has several maps including 98030; 371 has several maps including 98031; 372 has 5266; 373 has 80001; 374 has several maps including 98032.

Thus Client's `fdMapNum` is the room's displayed/default selection in the Client resource, while the Server crosswalk may represent a larger map pool. Do not fabricate the missing Atelier crosswalk.

### Result 4 — tblMapInfo

The query returned no MapInfo rows for any of the seven Atelier maps:
`5314, 5315, 80301, 80302, 5316, 5317, 5318`.

This is a separate, unresolved data gap. The existing MapInfo records for historical control maps are not exact substitutes. The active RoomServer path tolerates missing MapInfo during `setMapNum`, but `NormalRoom.GoalIn` later dereferences MapInfo without checking a failed lookup; playable goal-in testing remains unsafe until exact MapInfo metadata exists.

### Result 5 — EssenCompetitionEvent_MapOption

Only two Atelier map numbers have MapOption rows:
- `fdNum=394, fdMapNum=5314, fdGameMode=1, fdSteppingMode=1, fdItemMode=0, fdMinUserCount=8, fdMaxUserCount=8`.
- `fdNum=395, fdMapNum=5315, fdGameMode=0, fdSteppingMode=1, fdItemMode=1, fdMinUserCount=12, fdMaxUserCount=12`.

No MapOption rows were returned for Atelier maps80301/80302/5316/5317/5318.

Do **not** read `fdNum` as Server RoomKindID: the same query has `fdNum=392` for Map5313, while the Conan2025 Client associates Map5313 with RoomKind388; Atelier's RoomKind392 instead uses Map5314. Also, MapOption `fdGameMode` values 0/1 are a different field domain from Server RoomKindInfo `fdGameMode=54`. The Map5308 8/8 vs RoomKind381 PlayerCount4/8 mismatch independently shows MapOption Min/Max is not the PlayerCount contract. These two MapOption rows are partial map-option evidence only; they do not fill RoomKindInfo, PlayerCount or tblMapInfo.

### Result 6 — EssenRoomKindAttr

Rows exist for Spring2025 RoomKinds369–374, including Attr keys 9, 12, 31, 32, 35 and 38 (values include 2, 15, 0.5, 90 and 1.2). No Atelier target attributes were returned. Attribute semantics and active Server consumers are not established here; do not copy Spring2025 values.

### Results 7–9 — other sources

- Result 7: no EssenMapEvent rows for RoomKinds285–402.
- Result 8: only the unrelated RoomKind287 / Map732 board records appeared; no Atelier or later seasonal board rows.
- Result 9: no EssenAssaultModeLimitInfo rows for RoomKinds285–402.

### Revised evidence classification

| Atelier parameter | Evidence status |
|---|---|
| Client RoomKind/MapNum/Client settings | Confirmed from R188607 Client resource (see separate parameter report) |
| Server GameMode54 + Channel61 | High-confidence Event Channel family candidate, supported by all historical Event Channel RoomKind rows |
| Server PlayMode3 | High-confidence recent-season candidate (2024–2025), not directly declared by Atelier Client |
| PlayerCount Min/Max/Use | Unknown; no Atelier rows and MapOption does not substitute |
| EssenMapNumByRoomKind | Unknown; no Atelier rows; historic map pool behavior varies |
| tblMapInfo for seven Atelier maps | Missing; do not copy unrelated map profiles |
| MapOption | Partial for Map5314/5315 only; not equivalent to RoomKindInfo/PlayerCount/MapInfo |
| RoomKindAttr / MapEvent / MapBoard / Assault limit | No target rows |

The missing `essenroomkindid` rows remain the immediate empty-room QuickJoin blocker: AgentServer requires RoomKindInfo before it can create an empty room, and Channel61 is one of its Event-classification conditions. If a RoomKindInfo row eventually uses GameMode54, the Server default capacity is eight slots; an enabled PlayerCount row overrides capacity and supplies the minimum-player check. PlayMode3 does not auto-ready entrants. These runtime facts explain the consequences but do not independently prove the Atelier values.

### Next step

Before drafting any DML, inspect the exact live `essenroomkindid` table definition (columns, defaults, indexes and constraints) so a reversible RoomKindInfo-only test can be prepared without guessing required text fields or colliding with constraints. The separate PlayerCount and MapInfo gaps remain blocked; do not use MapOption as a replacement. No DB mutation, C# change, build, startup or live Client test occurred in this comparison checkpoint.


## 2026-12-31 — Exact live schema returned; controlled RoomKindInfo test prepared

**User-provided live schema evidence for `tr_game_db`:**
- `essenroomkindid` columns in order:
  - `fdRoomKind varchar(100) NULL DEFAULT NULL`
  - `fdRoomKindName varchar(50) NULL DEFAULT NULL`
  - `fdRoomKindID int(11) NOT NULL`
  - `fdGameMode smallint(6) NOT NULL`
  - `fdChannel tinyint(4) NOT NULL`
  - `fdPlayMode int(11) NULL DEFAULT NULL`
- Only index: `PRIMARY(fdRoomKindID)`; no other index was returned.
- Engine InnoDB, charset utf8mb4, collation utf8mb4_general_ci.
- Exact DDL was supplied by the user. It contains no declared foreign key or check constraint.

The active AgentServer and RoomServer `RoomHolder.LoadRoomKindInfo()` readers consume only `RoomKindID`, `GameMode`, `Channel` and `PlayMode` from `usp_getRoomKindID`; they do not consume the two nullable name columns. The tested SQL therefore leaves `fdRoomKind` and `fdRoomKindName` NULL rather than inventing enum/name strings. `fdPlayMode` is set to a concrete value rather than NULL because the loaders convert the returned value to Int32.

### Candidate test tuple (not yet DB-applied)

For each Client Atelier RoomKind392–400/402:
- GameMode54 + Channel61: high-confidence historical Event Channel family candidate; all returned populated Event Channel RoomKind rows used this pair.
- PlayMode3: recent-season candidate; all returned 2024–2025 Event Channel rows341–386 used 3, but older Event Channel rows demonstrate historical variability.
- Names: NULL (nullable, not consumed by the inspected RoomKindInfo loaders).

This is intentionally a reversible **controlled test candidate**, not a claim that direct Atelier Server data was found. It inserts only RoomKindInfo; no PlayerCount, map crosswalk, MapOption, MapInfo or attributes are changed.

### Test safety and limits

Created:
- `database/diagnostics/G01_Atelier_RoomKindInfo_Apply_Test.sql`
- `database/diagnostics/G01_Atelier_RoomKindInfo_Rollback_Test.sql`

The apply script:
- creates a dedicated persistent rollback ledger;
- atomically inserts all ten candidate rows only if none of the target IDs exists and there are no triggers on `essenroomkindid`;
- inserts zero rows if either guard is closed;
- records the ten inserted IDs/configuration in the ledger only after a complete 10-row insert;
- does not overwrite or update an existing row.

The rollback script deletes only rows recorded in that ledger that still match the exact test tuple, then removes the ledger. Edited rows are not force-deleted.

After applying, AgentServer and RoomServer must both be restarted to reload their startup RoomKindInfo caches. The first test should be QuickJoin empty-room creation/room entry only. GameMode54's default RoomServer capacity is eight in the absence of PlayerCount; no minimum-player gate will be loaded. PlayMode3 does not auto-ready entrants. Map5315 has a MapOption 12/12 record, but this does not establish PlayerCount and must not be substituted. All seven Atelier `tblMapInfo` rows remain absent, so do not start/finish a race or exercise GoalIn until MapInfo is independently populated and verified.

No DB write was executed by this work session. The apply/rollback SQL is committed for the operator to run in Navicat.


## 2026-12-31 — User confirmed Atelier RoomKindInfo Apply test inserted all ten rows

**Operator-returned Navicat output:**
- Gate: `existing_target_rows=0`, `trigger_count=0`, message `INSERT GATE OPEN — all 10 candidates may be inserted`.
- Apply: `inserted_rows=10`, `rollback_ledger_rows=10`.
- Verification SELECT returned all ten rows:
  - RoomKindIDs 392,393,394,395,396,397,398,399,400,402.
  - Every row has `fdGameMode=54`, `fdChannel=61`, `fdPlayMode=3`.
  - `fdRoomKind` and `fdRoomKindName` are blank/NULL as intended by the apply script.
- Rollback ledger query returned the same ten IDs with 54/61/3.

**Evidence classification update:** the candidate Server configuration is now applied and SELECT-verified in the user's live DB, based on the reversible controlled test. Its *source-level meaning* remains historical-family inference, not direct recovered Atelier production configuration. DB verification does not prove that both services have reloaded the rows or that Client QuickJoin works.

### Next runtime test

1. Restart AgentServer and RoomServer so their startup `RoomHolder.LoadRoomKindInfo()` caches reload from `usp_getRoomKindID`.
2. Test one low-risk Client entry: Atelier `Join_1` (Client RoomKind392 / Map5314). Confirm AgentServer log shows QuickJoin room creation for kind392/map5314 and that RoomServer creates the room and Client enters it.
3. Do not press Ready/start, begin a race, or exercise GoalIn. All seven Atelier `tblMapInfo` records are still missing; PlayerCount and EssenMapNumByRoomKind remain absent. Current test is only room creation + entry.
4. Return the restart result and relevant AgentServer/RoomServer log lines, plus whether the Client entered the room. If it fails, preserve the current test rows and diagnose the exact first failed callsite before changing more DB tables.

The rollback ledger remains intentionally in place until the controlled test is accepted or rolled back. Do not run the rollback script now.


## 2026-12-31 — Screenshot diagnosis: Atelier map buttons disabled by missing PlayerCount allowlist

### User-visible symptom
The user supplied a live R188607 screenshot of the Atelier mode-selection page. The ten map/mode cards are present in the layout but display grey/disabled artwork and the Thai status label "กำลังเตรียม" (Preparing). The page itself opens; the immediate issue is that the map entries do not appear selectable.

### Client resource: controls are present
Research main:
- `script/eventchannel/winter2025/atelier_roominfo.txt`, blob `e4de55a02815115cf80631a8c03d3fd855dd3290`: Join_1..Join_10 define RoomKinds392–400/402 and MapNums5314,5315,80301,80302,5316,5317,5314,5314,5314,5318.
- `gui3/2025_atelier/lobby/2025_atelier_selectmodedlg.gui`, blob `c6bdd72e24dea33d10919ac6c2435a5c26891358`, 19,644 bytes: binary GUI descriptor contains controls named Join_1..Join_10, DisJoin_* counterparts, InfoBtn*, JoinBtn and RandomInfoBtn. The GUI descriptor is present; this is not evidence of a missing resource file. The control-name extraction alone does not prove the final state-switching branch.
- `eventchannelgameroomui.data` entry8, blob `59292289933525e04f2045dc4351014e89d68094`: TeamIndex1=148 and SingleTeamCountRoomKind392–400; RoomKind402 is not in that count subset.

### Client capture: PlayerCount list is requested and returned
User Library file `intercept.txt`, line 624, records:
- C→S `eServer_COMPETITION_EVENT_PLAYERCOUNT_LIST_REQ`: raw1122, logical455.
- Immediately following S→C `eServer_COMPETITION_EVENT_PLAYERCOUNT_LIST_ACK`: raw481, logical1624, total packet 430 bytes, decoded count 35.
- The ACK payload is a count followed by 35 three-Int32 records (RoomKindID, MinUser, MaxUser) and a trailing zero, consistent with the active Server serializer.
- Decoding all 35 records shows historical enabled RoomKinds, including Spring2025 369–374 and Summer2025 381–387, but **none** of Atelier RoomKinds392–400/402.

This is a prior capture, not a new capture of the screenshot session. It demonstrates that the Client sends the PlayerCount-list request and receives the allowlist/capacity rows as a distinct protocol exchange. Capture line: Files Library `intercept.txt` line 624.

### Active Server source: exact reason target entries are omitted
- `AgentServer/AgentServer.Holders/RoomHolder.cs`, blob `e4bfd19c6875dfbee096a67801cfe3415982de3d`: `LoadRoomKindInfo()` independently loads `RoomKindPlayerNum` only from `EssenCompetitionEvent_PlayerCount WHERE fdUse=1`, mapping fdRoomKindID/fdMin/fdMax.
- `AgentServer/AgentServer.Packet.Send/CompetitionEvent_RoomKindPlaye.cs`, blob `5246dad8de787e4a3c0809056fc118e37ef9045f`: `CompetitionEvent_RoomKindPlayerNum` serializes exactly the current `RoomHolder.RoomKindPlayerNum` dictionary as count + (RoomKindID, MinUser, MaxUser) rows + trailing zero. Its source comment explicitly records that filtering this list reduced it from 35 to 17 and left event tabs with no enterable modes.
- `CompetitionEventHandle.cs` sends this response in PartyUserInfo/PartyJoin/login-related flows and in `Handle_GetRoomKindPlayerNum`.
- User's live DB results: `EssenCompetitionEvent_PlayerCount` has **no rows for RoomKinds392–400/402**. The successful RoomKindInfo Apply test modified only `essenroomkindid`, not PlayerCount.

### Diagnosis and evidence level
**High-confidence root cause for the grey/non-selectable Atelier map entries:** the Server's PlayerCount allowlist currently has no enabled entries for the ten Atelier RoomKinds, so the PlayerCount ACK cannot advertise those modes. This exactly matches the screenshot's disabled/Preparing state and the active Server source comment that an incomplete list removes enterable event modes. The Client's exact per-control DisJoin/Join branch has not yet been independently disassembled; the protocol/list dependency and the target-row omission are established.

This is separate from:
- **RoomKindInfo:** the ten rows were inserted and DB-readback verified, but AgentServer and RoomServer must restart to reload startup caches. RoomKindInfo enables room metadata/QuickJoin; it does not populate the PlayerCount list.
- **MapInfo:** all seven Atelier tblMapInfo rows remain missing. This is a separate map-rule/gameplay/GoalIn risk, not the current best-supported explanation for the lobby entries being disabled.
- **MapOption:** 5314/5315 have two partial MapOption rows, but MapOption Min/Max is not the PlayerCount contract (the historical Map5308 comparison already showed a mismatch). Do not copy MapOption values into PlayerCount.
- **EssenMapNumByRoomKind:** missing Atelier crosswalk is not the initial room-creation blocker while `useMapNumByRoomKindIDCheck=false`; AgentServer has the direct Atelier resource map crosswalk.

### Other partial Event GUI surfaces — independent no-ACK gap
The active `EventChannelRenewalR188607Handle`, blob `cb33a24b109ba225f143930a8bbcf0c91ffefb0f`, deliberately captures and consumes these R188607 raw requests without sending their expected ACK because payload/serializer contracts remain pending:
- raw726 → ACK2036 (Use Event Period Point)
- raw799 → ACK1007 (Schedule Reward Get User Info)
- raw1070 → ACK450 (Use Day Period Point)
- raw1227 → ACK1237 (Get Team Luckybag)
- raw1579 → ACK927 (Schedule Reward Receive Reward)
- raw1797 → ACK748 (Get Team Luckybag Material)
- raw1811 → ACK1277 (Event Channel Get User Point)

These can leave the corresponding renewal/event panels without server data. The screenshot does not identify which missing panels correspond to which request, so do not attribute an individual visual gap without observing the emitted capture log. Note opcode distinction: Client raw1463 is `eServer_CHANNEL_INFO_REQ` → logical1811, while Client raw1811 is `eServer_EVENT_CHANNEL_GET_USER_POINT_REQ` → logical3006; the active capture handler checks the raw wire value before logical dispatch. Do not conflate those requests.

### Next action — PlayerCount schema preflight, then an evidence-backed test
Created read-only diagnostic `database/diagnostics/G01_Atelier_PlayerCount_Schema_Preflight_ReadOnly.sql`. Return all result sets, especially SHOW CREATE TABLE, indexes, triggers and rows 285–402. The exact per-RoomKind fdMin/fdMax/fdUse values remain unknown and must not be guessed from MapOption or copied as one common value.

After exact PlayerCount values are proven, prepare a guarded all-or-none PlayerCount test with a rollback ledger. Keep the existing RoomKindInfo rollback ledger untouched until runtime validation. Restart AgentServer and RoomServer after both metadata tables are ready. Do not Ready/start/GoalIn; MapInfo remains absent.

No PlayerCount DML, ACK body change, EventChannelRenewal handler change, service restart, build or live-client retest occurred in this investigation.


## 2026-12-31 — PlayerCount schema returned and controlled test prepared

### Live DB schema returned by user
EssenCompetitionEvent_PlayerCount:
- fdRoomKindID int(11) NOT NULL, primary key.
- fdMin int(11) NOT NULL.
- fdMax int(11) NOT NULL.
- fdUse tinyint(1) NOT NULL.
- No additional indexes; no triggers were returned; InnoDB utf8mb4_general_ci.
- Current rows 285–402 contain no target IDs392–400/402. Recent historical enabled comparators include Spring2025 369–374 at 1/8/1 and Summer2025 381–386 at varying Min/Max.

### Candidate basis and uncertainty
Research Client seasonal resources confirm all Atelier Join_1..Join_10 use TeamMode0=Single, and the event is personal scoring rather than team scoring. Spring2025 PlayerCount has all six seasonal EventChannel RoomKinds369–374 enabled at 1/8/1; Summer2025 values vary, so no single universal MinUser rule can be derived. The Atelier 1/8/1 candidate is therefore a reversible controlled UI-eligibility test, not a recovered production contract. MapOption 8/8 and 12/12 values are expressly not copied.

### Prepared files
- database/diagnostics/G01_Atelier_PlayerCount_Apply_Test.sql: guarded all-or-none insert of ten 1/8/1 rows, requires no existing target IDs, no attached triggers, and exact RoomKindInfo 54/61/3 for all ten; creates a dedicated rollback ledger.
- database/diagnostics/G01_Atelier_PlayerCount_Rollback_Test.sql: deletes only unchanged rows matching the test ledger; preserves the ledger for operator verification before manual cleanup.

### Runtime limitations
Both AgentServer and RoomServer load PlayerCount at startup. Restart both after applying and only verify that the Client PlayerCount ACK contains all ten IDs, the cards activate, and Join_1 creates/enters a room. Do not start/finish a race or use GoalIn; all seven Atelier tblMapInfo rows remain absent. No PlayerCount write or service restart has been performed by this work session.
