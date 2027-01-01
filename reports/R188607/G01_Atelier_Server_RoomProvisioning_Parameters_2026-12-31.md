# G01 Atelier — Server Room Provisioning Parameter Evidence

Date: 2026-12-31  
Target Client: R188607  
Live DB reported by operator: `tr_game_db`, MariaDB 10.4.28  
Status: historical parameters verified; Atelier Server values partly inferred and remain uninserted.

## 1. Target Client room tuples

Source: Research repository `Vaelith7K/TalesRunner-R188607-Server-Research`, branch `main`, file `script/eventchannel/winter2025/atelier_roominfo.txt`, blob `e4de55a02815115cf80631a8c03d3fd855dd3290`.

All ten entries have `fdType=0`:

| Client Button | MapNum | RoomKind | fdSubFrameNum | fdQuickJoinItemMode | fdItemMode | fdRoomMode | fdTeamMode | fdStepping |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Join_1 | 5314 | 392 | 1 | 0 | 3 | 392 | 0 | 1 |
| Join_2 | 5315 | 393 | 1 | 0 | 3 | 393 | 0 | 1 |
| Join_3 | 80301 | 394 | 1 | 0 | 3 | 394 | 0 | 1 |
| Join_4 | 80302 | 395 | 1 | 0 | 3 | 395 | 0 | 1 |
| Join_5 | 5316 | 396 | 1 | 0 | 3 | 396 | 0 | 1 |
| Join_6 | 5317 | 397 | 1 | 0 | 3 | 397 | 0 | 1 |
| Join_7 | 5314 | 398 | 1 | 0 | 3 | 398 | 0 | 1 |
| Join_8 | 5314 | 399 | 1 | 0 | 3 | 399 | 0 | 1 |
| Join_9 | 5314 | 400 | 1 | 0 | 3 | 400 | 0 | 1 |
| Join_10 | 5318 | 402 | 1 | 0 | 3 | 402 | 0 | 1 |

Client comments define:
- `fdQuickJoinItemMode`: 3=NotCheck, 4=OFF, 5=OLD, 6=NEW. Value 0 is present in all Atelier rows but has no meaning defined by this comment.
- `fdItemMode`: 0=OFF, 1=OLD, 2=NEW, 3=NotCheck.
- `fdTeamMode`: 0=Single, 2=DefaultTeam, 3=ThreeTeam.

The Client resource does not define Server `fdGameMode`, `fdChannel`, `fdPlayMode`, PlayerCount Min/Max/Use or MapInfo rules. `fdRoomMode` is not Server `fdGameMode`: Spring2025 Client values 305–310 and Summer2025 values 318–323 coexist with Server GameMode54 in every corresponding historical RoomKind row.

## 2. Historical Server RoomKindInfo reference

Source: user's Result 1 from `G01_EventChannel_Historical_RoomKind_Map_Comparison_ReadOnly.sql`.

Observed Event Channel RoomKinds throughout 2022–2025 consistently use:
- `fdGameMode=54`
- `fdChannel=61`

Their PlayMode differs in older years (values 1, 2 and 3 occur). The newer 2024–2025 seasonal Event Channel RoomKinds341–386 use `fdPlayMode=3`. For Atelier, 54/61 is therefore a strong family-level candidate and PlayMode3 is a strong recent-season candidate, but neither is a row already present for RoomKinds392–400/402. Preserve the evidence level as historical inference, not direct target DB fact.

Runtime semantics verified from active Server sources:
- Channel61 identifies Event rooms in AgentServer QuickJoin classification once RoomKindInfo exists.
- GameMode54 follows the default eight-slot branch in RoomServer; an enabled PlayerCount row overrides the maximum.
- An enabled PlayerCount row also supplies the minimum-player check.
- PlayMode2 auto-readies an entrant; PlayMode3 does not.

## 3. Historical PlayerCount reference

Source: user's Result 2.

| Client edition | RoomKind | fdMin | fdMax | fdUse |
|---|---:|---:|---:|---:|
| Spring2025 | 369 | 1 | 8 | 1 |
| Spring2025 | 370 | 1 | 8 | 1 |
| Spring2025 | 371 | 1 | 8 | 1 |
| Spring2025 | 372 | 1 | 8 | 1 |
| Spring2025 | 373 | 1 | 8 | 1 |
| Spring2025 | 374 | 1 | 8 | 1 |
| Summer2025 | 381 | 4 | 8 | 1 |
| Summer2025 | 382 | 8 | 8 | 1 |
| Summer2025 | 383 | 8 | 8 | 1 |
| Summer2025 | 384 | 8 | 8 | 1 |
| Summer2025 | 385 | 12 | 12 | 1 |
| Summer2025 | 386 | 8 | 8 | 1 |

No PlayerCount row exists for Atelier RoomKinds392–400/402. Other old rows with `fdUse=0` are inactive and must not be treated as live limits.

## 4. Map relationship and MapInfo parameters

Source: user's Results 3–5.

- No `EssenMapNumByRoomKind` rows exist for Atelier RoomKinds392–400/402.
- Spring2025 Event Channel RoomKinds369–374 have map pools with multiple maps on some rows. Summer2025 RoomKinds381–386 have one crosswalk row each.
- No `tblMapInfo` records exist for Atelier maps5314, 5315, 80301, 80302, 5316, 5317 or 5318. MapInfo's relevant fields include rule/reward/start/play-mode/timing/rate metadata; no exact target profile has been established.
- MapOption records exist only for two target MapNums:

| MapOption fdNum | fdMapNum | fdGameMode | fdSteppingMode | fdItemMode | fdMinUserCount | fdMaxUserCount |
|---:|---:|---:|---:|---:|---:|---:|
| 394 | 5314 | 1 | 1 | 0 | 8 | 8 |
| 395 | 5315 | 0 | 1 | 1 | 12 | 12 |

Do not interpret MapOption `fdNum` as RoomKindID. For example, MapOption fdNum392 points to Map5313, which the Conan2025 Client roominfo associates with RoomKind388, whereas Atelier RoomKind392 uses Map5314. MapOption `fdGameMode` values 0/1 are not Server RoomKindInfo GameMode54. MapOption Min/Max is not PlayerCount: MapOption for Map5308 says 8/8, while PlayerCount for the matching Summer2025 RoomKind381 is 4/8. MapOption rows for 5314/5315 do not fill the absent tblMapInfo records or the five other Atelier maps.

## 5. Other target-specific tables

Source: user's Results 6–9.
- `EssenRoomKindAttr`: Spring2025 RoomKinds369–374 have Attr rows (keys 9, 12, 31, 32, 35, 38; observed values include 2, 15, 0.5, 90 and 1.2). No Atelier attributes exist; meaning/consumer must be established before use.
- `EssenMapEvent`: no rows for the queried historical range.
- `EssenMapBoardInfo`: only unrelated RoomKind287 / Map732 records; no Atelier row.
- `EssenAssaultModeLimitInfo`: no rows for the queried range.

## 6. Safe conclusion and unresolved controls

| Field/system | Atelier status |
|---|---|
| RoomKind IDs and MapNums | Client-confirmed |
| Client TeamMode / ItemMode / Stepping | Client-confirmed |
| Server GameMode54 / Channel61 | Strong historical Event Channel family candidate |
| Server PlayMode3 | Strong recent-season candidate; not target-confirmed |
| PlayerCount Min/Max/Use | Unknown; no target rows |
| EssenMapNumByRoomKind | Unknown; no target rows |
| tblMapInfo | Missing for all seven maps |
| MapOption | Partial for Map5314/5315 only; separate configuration domain |
| EssenRoomKindAttr | No Atelier rows |
| MapEvent / MapBoard / Assault limits | No relevant target rows |

**Do not insert or copy values solely from this report.** Next, obtain the exact live `SHOW CREATE TABLE essenroomkindid` output to prepare a guarded, reversible RoomKindInfo-only test. PlayerCount and MapInfo need separate evidence. Missing MapInfo remains a goal-in safety risk; do not start or complete a race until MapInfo rules/timing are supplied and verified.

No DB mutation, production source change, build, startup or live Client test occurred in this checkpoint.


## 7. Exact live essenroomkindid schema and controlled-test candidate (2026-12-31)

User supplied the exact live MariaDB DDL and column/index results:
```sql
CREATE TABLE `essenroomkindid` (
  `fdRoomKind` varchar(100) DEFAULT NULL,
  `fdRoomKindName` varchar(50) DEFAULT NULL,
  `fdRoomKindID` int(11) NOT NULL,
  `fdGameMode` smallint(6) NOT NULL,
  `fdChannel` tinyint(4) NOT NULL,
  `fdPlayMode` int(11) DEFAULT NULL,
  PRIMARY KEY (`fdRoomKindID`) USING BTREE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci ROW_FORMAT=DYNAMIC;
```
Only the primary key on `fdRoomKindID` was returned. `fdRoomKind`, `fdRoomKindName`, and `fdPlayMode` permit NULL; GameMode and Channel are NOT NULL.

The active AgentServer and RoomServer RoomHolder loaders map only RoomKindID/GameMode/Channel/PlayMode from `usp_getRoomKindID`. The two nullable string columns are not consumed by those loaders. The test leaves both NULL to avoid inventing an enum symbol or display name. PlayMode is explicitly 3 (not NULL).

**Controlled test candidate for all ten target IDs 392–400/402:** GameMode54, Channel61, PlayMode3. The 54/61 pair is supported by every populated Event Channel Server RoomKind row returned for 2022–2025. PlayMode3 is supported by the newer 2024–2025 rows341–386. These are historical-family inferences for testing, not direct Atelier target records.

Apply script: `database/diagnostics/G01_Atelier_RoomKindInfo_Apply_Test.sql`.  
Rollback script: `database/diagnostics/G01_Atelier_RoomKindInfo_Rollback_Test.sql`.

The apply script inserts all ten or zero: it refuses to insert if any target ID already exists or if a trigger is attached to `essenroomkindid`. A dedicated rollback ledger records the batch only after all ten rows insert. Rollback removes only ledger-recorded rows still matching the exact tuple and NULL names. Both AgentServer and RoomServer must restart to reload the startup caches.

**Test boundary:** validate empty-room QuickJoin creation/room entry only. With no PlayerCount rows, GameMode54 uses the eight-slot default and no PlayerCount minimum gate is loaded. PlayMode3 does not auto-ready. MapOption 12/12 for map5315 is not a PlayerCount contract. All seven Atelier MapInfo rows remain missing, so do not start, finish or GoalIn a race.


## 8. Live DB apply result — operator verified (2026-12-31)

User ran `G01_Atelier_RoomKindInfo_Apply_Test.sql` in Navicat and returned:
- Gate open: existing target rows 0, triggers 0.
- Inserted rows: 10.
- Rollback ledger rows: 10.
- Follow-up SELECT showed all ten target rows (392–400 and 402) with GameMode54 / Channel61 / PlayMode3. Nullable name columns are blank/NULL.
- Ledger SELECT contained all ten corresponding IDs and values.

**Status:** RoomKindInfo test candidate has been applied and DB-readback verified in the user's live DB. The values remain historically inferred rather than source-declared Atelier values. Do not label the feature runtime-verified until services restart and the Client successfully creates/enters an Atelier room.

Next: restart AgentServer and RoomServer, then test Join_1 / RoomKind392 / Map5314 room creation and entry only. Do not Ready/start/GoalIn: Atelier MapInfo remains absent for all seven maps, and no PlayerCount or EssenMapNumByRoomKind rows were added. Keep the rollback ledger until the controlled test is accepted or rolled back.
