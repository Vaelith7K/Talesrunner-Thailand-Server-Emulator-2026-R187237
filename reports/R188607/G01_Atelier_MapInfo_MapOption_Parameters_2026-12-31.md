# G01 Atelier MapInfo / MapOption Parameters — 2026-12-31

## Purpose and evidence discipline

This is the separate parameter/crosswalk record for the R188607 2025 Atelier map and room configuration. It records raw Client values, live DB values returned by the user, comparable Summer 2025 values, and the current proof boundary. It is not a migration recipe.

**Evidence levels**
- Client resources: exact file contents read from Research repository `Vaelith7K/TalesRunner-R188607-Server-Research`, branch `main`, with blob SHAs below.
- Live DB: exact values reported by the user from Navicat Premium on MariaDB 10.4.28, database `tr_game_db`, on 2026-12-31.
- Server code: static source inspection on active emulator branch `work/r187237-room-inner-opcode-compat`.
- No unverified value is promoted into a Server DB field. No DB writes or production C# changes were performed.

## 1. Atelier Client room parameters

Source: `script/eventchannel/winter2025/atelier_roominfo.txt`, Research main blob `e4de55a02815115cf80631a8c03d3fd855dd3290`.

Header:
`fdType,fdButtonName,fdMapNum,fdRoomKind,fdSubFrameNum,fdQuickJoinItemMode,fdItemMode,fdRoomMode,fdTeamMode,fdStepping`

The file explicitly comments:
- `fdQuickJoinItemMode[3-NotCheck,4-OFF,5-OLD,6-NEW]`
- `fdItemMode[0-OFF,1-OLD,2-NEW,3-NotCheck]`
- `fdTeamMode[0-Single,2-DefaultTeam,3-ThreeTeam]`

| Button | MapNum | RoomKind | SubFrame | QuickJoinItemMode | ItemMode | RoomMode | TeamMode | Stepping |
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

**Proven meanings:** All ten Client room entries use TeamMode0 (Single), ItemMode3 (NotCheck), QuickJoinItemMode0 (not named by the file's enum comment), and stepping1. The resource maps RoomKind392 and398–400 to Map5314, RoomKind393 to5315, then 394→80301, 395→80302, 396→5316, 397→5317, 402→5318.

**Not proven:** None of `fdRoomMode`, `fdTeamMode`, `fdItemMode`, or the SubFrame value is a direct source for Server `essenroomkindid.fdGameMode`, `fdChannel`, `fdPlayMode`, or PlayerCount Min/Max/Use.

## 2. Client map catalogue and rule parameters

### Winter 2025 Atelier map list

Source: `script/map_list_winter_channel_2025.txt`, Research main blob `ab671807ada9a242586f86ffced3ce5e98520060`.

The file is explicitly headed “2025 Tales Atelier channel” and includes:
- 5318 (commented as map 7)
- 5317 (commented as map 6)
- 5316 (Ocias outskirts city)
- 80302 (eternal arabesque)
- 80301 (unfinished arabesque)
- 5314 and 5315 as listed map entries.

This establishes Client map-list membership, not Server MapInfo field values.

### Client gamemode rules

Source: `script/content/gamemode/gamemoderule.data`, Research main blob `cb38cb09aa3a1a34ef2353a5c8ff0e15694f27e6`.

Exact MapNum entries:
- MapNum80301 → RuleNum117
- MapNum80302 → RuleNum117
- MapNum5317 → RuleNum118

No explicit MapNum entries were found in this file for 5314, 5315, 5316, or 5318.

These RuleNum values are Client gamemode-rule metadata. They are **not proven equivalents** of Server `tblMapInfo.fdRuleType` or `fdMapRuleType`; do not insert 117/118 into those Server columns on this evidence.

## 3. Live DB — Atelier MapOption

User's Navicat result for `EssenCompetitionEvent_MapOption` on 2026-12-31:

Column order:
`fdNum, fdMapNum, fdGameMode, fdSteppingMode, fdItemMode, fdMinUserCount, fdMaxUserCount`

| fdNum | fdMapNum | fdGameMode | fdSteppingMode | fdItemMode | fdMinUserCount | fdMaxUserCount |
|---:|---:|---:|---:|---:|---:|---:|
| 394 | 5314 | 1 | 1 | 0 | 8 | 8 |
| 395 | 5315 | 0 | 1 | 1 | 12 | 12 |

There are no returned MapOption rows for MapNums 80301, 80302, 5316, 5317, or 5318.

**Critical crosswalk check:** `fdNum` is not a proven RoomKind foreign key. In the same Client Atelier resource, RoomKind392/393 map to MapNums5314/5315, while RoomKinds394/395 map to MapNums80301/80302. The MapOption rows 394/395 point to MapNums5314/5315, so treating those `fdNum` values as the RoomKind IDs would contradict the Client crosswalk. Numeric equality alone is not a join contract.

Source comparator: `script/eventchannelrenewal/roominfo/essencompetitionevent_mapoption.txt`, Research main blob `a21bcd5dc3ba424eda1fa9fac06cc0441c7214dc`. The file has:
- Summer control MapNums5308/5309/80201/80202/5310/5311 at fdNum375–380.
- Atelier MapNums5314/5315 at fdNum394/395.
- Its declared header identifies fdGameMode, stepping, item mode and min/max as MapOption columns. It does not define these as Server RoomKind or PlayerCount columns.

## 4. Live DB — tblMapInfo control maps and missing Atelier maps

User ran the SELECT-only comparison on 2026-12-31. Query fields, in order:
`fdMapNum, fdMapName, fdMapNameEng, fdCanTimeAttack, fdStartType, fdRuleType, fdRewardType, fdKind, fdRewardLengthRate, fdFullRewardLengthRate, fdLimitRewardMultipleRate, fdGoalInLimitLapTime, fdPlayMode, fdOverhead, fdLimitLapTime, fdMapRuleType`.

The user returned six control rows only. The two name columns appeared mojibake in Navicat output; they are not decoded or interpreted here.

| MapNum | CanTimeAttack | StartType | RuleType | RewardType | fdKind | RewardLengthRate | FullRewardLengthRate | LimitRewardMultipleRate | GoalInLimitLapTime | PlayMode | Overhead | LimitLapTime | MapRuleType |
|---:|---:|---:|---:|---|---|---:|---:|---:|---:|---:|---:|---:|---|
| 5308 | 1 | 1 | 1 | 1 | NULL/blank | 10 | 10 | 1 | 20 | 3 | 1 | 20000 | `/normal` |
| 5309 | 1 | 1 | 1 | 1 | NULL/blank | 10 | 10 | 1 | 20 | 3 | 1 | 20000 | `/normal` |
| 5310 | 1 | 1 | 45568 | 4 | NULL/blank | 10 | 10 | 1 | 20 | 2 | 1 | 20000 | `/crowd_team_goal_more/assault_default_attr/royal_rumble/hit_and_death` |
| 5311 | 1 | 1 | 1 | 1 | NULL/blank | 10 | 10 | 1 | 20 | 3 | 1 | 20000 | `/normal` |
| 80201 | 1 | 1 | 64 | 1 | NULL/blank | 10 | 10 | 1 | 20 | 1 | 1 | 105000 | `/boss_hunt` |
| 80202 | 1 | 1 | 64 | 1 | NULL/blank | 10 | 10 | 1 | 20 | 1 | 1 | 105000 | `/boss_hunt` |

No `tblMapInfo` rows were returned for Atelier MapNums 5314, 5315, 80301, 80302, 5316, 5317, or 5318.

### What the control values prove

- Existing Summer maps do not all share one Server MapInfo PlayMode or RuleType. The returned control maps have PlayMode values 1, 2, and 3 and RuleType values 1, 64, and 45568.
- These MapInfo values are map metadata; they are not `essenroomkindid.fdGameMode` or fdRoomMode.
- The name `PlayMode` exists in two different Server objects: `MapHolder` loads `tblMapInfo.fdPlayMode` into `MapInfo.PlayMode`, while `RoomHolder` loads `essenroomkindid.fdPlayMode` into `RoomKindInfo.PlayMode`; `NormalRoom.setGameMode()` copies the latter into the room's active PlayMode. Do not conflate the two just because the column/property names match.
- The absence of the seven Atelier records is specific to the requested Atelier map set in this comparison. Six Summer control records do exist in this live DB result. This is not evidence that all Event Channel MapInfo is absent.
- No supported value exists here for the Atelier maps' Server RuleType, RewardType, GoalInLimitLapTime, PlayMode, Overhead, LimitLapTime, or MapRuleType. Do not copy one control row.

## 5. Summer 2025 resource-to-DB comparison — why fdRoomMode cannot be copied

Client source: `script/eventchannel/summer2025/summer2025_roominfo.txt`, Research main blob `a85cc7650c3b919fa222040544680dd09d0ddc05`.

The six Summer 2025 Client room entries are:
- Map5308 / RoomKind381 / Client fdRoomMode318 / TeamMode0
- Map5309 / RoomKind382 / Client fdRoomMode319 / TeamMode0
- Map80201 / RoomKind383 / Client fdRoomMode320 / TeamMode0
- Map80202 / RoomKind384 / Client fdRoomMode321 / TeamMode0
- Map5310 / RoomKind385 / Client fdRoomMode322 / TeamMode2
- Map5311 / RoomKind386 / Client fdRoomMode323 / TeamMode2

The live DB RoomKind query previously returned all six Server rows 381–386 with `fdGameMode=54`, `fdChannel=61`, `fdPlayMode=3`. Thus Client `fdRoomMode=318..323` is demonstrably not the Server `fdGameMode=54`. The Atelier resource's fdRoomMode values 392..402 must not be inserted as Server GameMode.

The DB RoomKind PlayerCount comparison rows previously returned:
- 381: Min4 / Max8 / Use1
- 382: Min8 / Max8 / Use1
- 383: Min8 / Max8 / Use1
- 384: Min8 / Max8 / Use1
- 385: Min12 / Max12 / Use1
- 386: Min8 / Max8 / Use1

The MapOption Client resource's corresponding Summer rows at fdNum375–380 are:
- Map5308: fdGameMode1, Min8/Max8
- Map5309: fdGameMode1, Min8/Max8
- Map80201: fdGameMode1, Min8/Max8
- Map80202: fdGameMode1, Min8/Max8
- Map5310: fdGameMode0, Min12/Max12
- Map5311: fdGameMode0, Min8/Max8

A concrete discrepancy exists for the 5308 control route: Client MapOption says 8/8 while Server PlayerCount for RoomKind381 is 4/8. Therefore MapOption Min/Max cannot be blindly copied into Server PlayerCount. Other equal values are not proof of a universal relation.

## 6. Other live DB gaps and settings

User's 2026-12-31 results:
- `EssenRoomKindAttr` for RoomKinds381–402: no rows.
- `EssenMapEvent` for target RoomKinds/MapNums: no rows.
- `EssenMapNumByRoomKind`: 381→5308; 382→5309; 383→80201; 384→80202; 385→5310; 386→5311. No Atelier RoomKind392–400/402 rows.
- Settings: `competitionEventOn=true`; `useCompetitionEvent=34`; `useMapNumByRoomKindIDCheck=false`.

The map-to-kind relation is not the active RoomServer creation gate with the current false setting. The missing `essenroomkindid` target rows are the immediate room-create blocker, and PlayerCount remains a further eligibility/capacity dependency.

## 7. Server behavior connected to these parameters

Static source trace on the active emulator branch:
- `AgentServer/AgentServer.Holders/RoomHolder.cs`: RoomKindInfo comes from `usp_getRoomKindID`; enabled PlayerCount rows are loaded from `EssenCompetitionEvent_PlayerCount WHERE fdUse=1`.
- `AgentServer/AgentServer.Packet/GameRoomHandle.cs`: QuickJoin room auto-create requires an existing RoomKindInfo entry. It classifies an Event room if Channel=61 OR (RoomKindID>=310 and an enabled PlayerCount row exists). Normal MAKE_ROOM also rejects a missing RoomKindInfo.
- `RoomServer/RoomServer.Holders/MapHolder.cs`: MapInfo is loaded by `usp_getMapInfo`, which the user confirmed reads `tblMapInfo`.
- `RoomServer/RoomServer.Structuring/NormalRoom.cs`: `setMapNum()` stores the MapNum and sets RuleType only when MapInfo lookup succeeds; it does not reject the initial room construction if no MapInfo row exists. Later goal-time processing dereferences the MapInfo result without checking successful lookup, so missing Atelier map metadata is a gameplay risk.
- `NormalRoom.setGameMode()`: GameMode chooses default slot count; an enabled PlayerCount row overrides MaxUser, MinUser affects start validation, and PlayMode2 auto-readies the entrant.

## 8. Parameter ownership and implementation boundary

| Parameter | Source/owner | Current Atelier value |
|---|---|---|
| RoomKindID, MapNum, fdRoomMode, Client ItemMode/TeamMode/Stepping | R188607 Client resource | Exact values in §1 |
| MapOption fdNum/fdGameMode/Min/Max | Client MapOption resource + live DB | Only MapNums5314/5315 returned |
| Client RuleNum | Client `gamemoderule.data` | 80301/80302→117; 5317→118 |
| Server MapInfo RuleType/RewardType/Goal/PlayMode/Overhead/Limit/MapRuleType | Live `tblMapInfo` | Missing for all seven Atelier maps |
| Server RoomKind GameMode/Channel/PlayMode | `essenroomkindid` via `usp_getRoomKindID` | Missing for RoomKinds392–400/402 |
| Server PlayerCount Min/Max/Use | `EssenCompetitionEvent_PlayerCount` | Missing for RoomKinds392–400/402 |
| Server RoomKind attrs | `EssenRoomKindAttr` | No target rows returned |
| Server map ↔ RoomKind crosswalk | `EssenMapNumByRoomKind` | No Atelier rows; current check disabled |

## 9. Explicitly rejected shortcuts

1. Do not set Server GameMode to 392–402 from Client fdRoomMode.
2. Do not set Server GameMode to MapOption fdGameMode.
3. Do not set PlayerCount Min/Max from MapOption Min/Max; Summer control 381/5308 contradicts a direct copy.
4. Do not set Server MapInfo fdRuleType or fdMapRuleType from Client RuleNum117/118.
5. Do not copy MapInfo values from 5308/5309/5310/5311/80201/80202 to the Atelier maps.
6. Do not treat MapOption fdNum394/395 as RoomKind394/395; its MapNum values contradict the Atelier room crosswalk.
7. Do not insert RoomKind GameMode/Channel/PlayMode, PlayerCount, MapInfo, MapEvent or RoomKindAttr values until a direct schema/data/routine or proven server-side mapping supplies them.

## 10. Next evidence required

The next read-only DB investigation should establish whether any deployed stored routine, trigger, foreign key, or Server query maps `EssenCompetitionEvent_MapOption` to RoomKind or PlayerCount. Inspect:
- routine definitions containing `EssenCompetitionEvent_MapOption`, `essenroomkindid`, or `EssenCompetitionEvent_PlayerCount`;
- foreign-key relationships involving those tables;
- triggers on the same tables.

If no explicit relationship is found, keep MapOption as map-level Client config and search a different authoritative Server resource/DB mapping for RoomKindInfo and PlayerCount. No DB migration is safe yet.


## 11. Deployed DDL / relationship evidence returned 2026-12-31

The user returned the full CREATE TABLE definitions from live MariaDB 10.4.28:

- `EssenCompetitionEvent_MapOption`: InnoDB; `fdNum` is the sole primary key. `fdMapNum`, `fdGameMode`, `fdSteppingMode`, `fdItemMode`, `fdMinUserCount`, and `fdMaxUserCount` are nullable. No declared FK is present.
- `essenroomkindid`: InnoDB; `fdRoomKindID` is the primary key; `fdGameMode` and `fdChannel` are NOT NULL; `fdPlayMode` is nullable.
- `EssenCompetitionEvent_PlayerCount`: InnoDB; `fdRoomKindID` is the primary key; `fdMin`, `fdMax`, and `fdUse` are NOT NULL.
- `EssenMapNumByRoomKind`: InnoDB; `fdRoomKindID` and `fdMapNum` are NOT NULL; no primary key or FK appears in the returned DDL.

The user also returned no FK rows among these four tables, no triggers attached to them, and only one routine-reference match: `usp_getRoomKindID`. These facts establish that MapOption `fdNum` is not a declared RoomKind key and no direct DB constraint links its rows to RoomKindInfo or PlayerCount. They do not exclude an indirect mapping through another table/view/routine or a trigger attached elsewhere; see `reports/R188607/G01_Atelier_DB_Source_Catalog_2026-12-31.md`.

Do not copy MapOption GameMode/Min/Max into Server RoomKind or PlayerCount. No production DB change or C# change is justified by this DDL.
