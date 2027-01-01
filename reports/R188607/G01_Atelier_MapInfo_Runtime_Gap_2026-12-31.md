# G01 Atelier MapInfo Runtime Gap — 2026-12-31

## Scope and evidence level

This checkpoint closes the read-only DB diagnostic requested in the preceding RoomKind/MapInfo pass and follows the result through the current R188607 Server source. It is limited to G01 Lobby Event / 2025 Atelier.

Evidence consists of:
- Navicat/MariaDB query results supplied by the user on 2026-12-31.
- Static inspection of the active GitHub branch `work/r187237-room-inner-opcode-compat`.
- Cross-check against the Research repository's R188607 Client resources.

No DB writes, production C# edits, Release build, Server startup, or live Client test were performed in this checkpoint.

## User-returned DB results

The user ran `database/diagnostics/G01_Atelier_MapInfo_MapOption_RoomKindAttr_ReadOnly.sql` and returned:

| Result set | User result |
|---|---|
| 1 — `tblMapInfo` for Atelier MapNums | No rows for 5314, 5315, 80301, 80302, 5316, 5317, 5318 |
| 2 — `EssenCompetitionEvent_MapOption` | `394,5314,1,1,0,8,8`; `395,5315,0,1,1,12,12` |
| 3 — `EssenRoomKindAttr` for RoomKinds 381–402 | No rows |
| 4 — `EssenMapEvent` for target RoomKinds/MapNums | No rows |
| 5 — `EssenMapNumByRoomKind` | 381→5308; 382→5309; 383→80201; 384→80202; 385→5310; 386→5311. No Atelier RoomKind 392–400/402 rows. |
| 6 — server settings | `competitionEventOn=true`; `useCompetitionEvent=34`; `useMapNumByRoomKindIDCheck=false` |

The map-option rows are transcribed in the returned order. They do not establish that `fdNum=394/395` is the Server RoomKindID or that the map-level `fdGameMode`/Min/Max values should be copied into `essenroomkindid` or `EssenCompetitionEvent_PlayerCount`.

## Source trace — the actual empty-room creation gate

### AgentServer RoomKind metadata

`AgentServer/AgentServer.Holders/RoomHolder.cs`:
- `LoadRoomKindInfo()` calls the deployed `usp_getRoomKindID`.
- It builds `RoomKindInfos` from `RoomKindID`, `GameMode`, `Channel`, and `PlayMode`.
- It separately loads only rows with `EssenCompetitionEvent_PlayerCount.fdUse=1` into `RoomKindPlayerNum` with MinUser/MaxUser.

The user's earlier DB results for `essenroomkindid` and `essencompetitionevent_playercount` show no rows for Atelier RoomKinds 392–400 or 402. Since `usp_getRoomKindID` is a direct projection of `essenroomkindid`, those target RoomKinds are not loaded into AgentServer's dictionary.

### QuickJoin empty-room auto-create

`AgentServer/AgentServer.Packet/GameRoomHandle.cs`:
- `Handle_RandomEnterRoom` first searches for an existing room matching the requested RoomKindID (and, for R188607 Atelier, the resource MapNum).
- When none exists, it calls `TryCreateRoomForQuickJoin()`.
- That method returns false immediately unless the requested RoomKindID exists in `RoomHolder.RoomKindInfos`.
- It then classifies a request as an Event when `RoomKindInfo.Channel == 61`, or when `RoomKindID >= 310` and an enabled PlayerCount entry exists.

Therefore, with the currently reported database state, empty-room QuickJoin is blocked at the RoomKindInfo lookup before the RoomServer can receive a room-create request. Even after RoomKindInfo exists, the Event eligibility test still needs either a proven Channel=61 or an enabled PlayerCount row. These conditions are source facts; the missing target row values remain unknown.

The ordinary AgentServer `Handle_CreateGameRoom` path also rejects a RoomKindID absent from `RoomKindInfos`. The RoomKindInfo gap is therefore not only a QuickJoin special case.

### What PlayerCount controls after a RoomKind is loaded

`RoomServer/RoomServer.Structuring/NormalRoom.cs` `setGameMode()`:
- GameMode chooses the default slot/capacity behavior.
- If a matching enabled `RoomKindPlayerNum` entry exists, `MaxUser` overrides the default slot count.
- The PlayerCount `MinUser` value is used by the room start validation path.
- `PlayMode == 2` marks the entrant ready automatically.

A PlayerCount row is therefore not just a switch for QuickJoin classification. Its exact Min/Max/Use values alter room behavior and must not be invented.

## Source trace — what missing MapInfo does and does not block

### MapNum-to-RoomKind check is currently disabled

`RoomServer/RoomServer.Packet/GameRoomHandle.cs` checks the `EssenMapNumByRoomKind` crosswalk only inside a condition guarded by `useMapNumByRoomKindIDCheck`. The user confirmed that setting is false. The missing Atelier mapping rows therefore do not trigger this check in the current deployment. The source logs a mismatch and continues creation when the check is enabled and no valid mapping exists; with the current false setting, this branch is bypassed.

### Missing tblMapInfo does not reject the initial NormalRoom constructor

`RoomServer/RoomServer.Holders/MapHolder.cs` loads `MapHolder.MapInfos` from `usp_getMapInfo`; the user supplied the procedure body showing that it selects from `tblMapInfo`.

`RoomServer/RoomServer.Structuring/NormalRoom.cs`:
- `setMapNum(mapid)` always stores the requested MapNum and change timestamp.
- It copies `RuleType` and `RuleType_New` only when `MapHolder.MapInfos.TryGetValue(mapid, out value)` succeeds.
- There is no throw/reject in this setter when the MapInfo row is absent.

So the absence of the seven Atelier rows is not, by itself, the initial RoomServer room-construction gate. The missing RoomKindInfo rows are the immediate blocker.

However, missing MapInfo is still a gameplay risk. In the goal-time processing path in `NormalRoom.cs`, the code calls `MapHolder.MapInfos.TryGetValue(PlayingMapNum, out value)` and then reads `value.GoalInLimitTime` without checking whether lookup succeeded. If the Atelier map reaches that path without a MapInfo record, the current code can dereference a null value. This is a concrete failure risk, not a claim that every map action or room entry fails.

## Resource boundary and ruled-out assumptions

- Research `script/eventchannel/winter2025/atelier_roominfo.txt` provides the Join_1..Join_10 RoomKindID/MapNum crosswalk. Its source blob at the time of inspection: `e4de55a02815115cf80631a8c03d3fd855dd3290`.
- Research `script/eventchannelrenewal/roominfo/essencompetitionevent_mapoption.txt` has the two returned MapOption rows for MapNums 5314 and 5315. Its source blob: `a21bcd5dc3ba424eda1fa9fac06cc0441c7214dc`.
- Client `fdRoomMode`, MapOption `fdGameMode`, and the `fdNum` MapOption key are not established as the Server `essenroomkindid.fdGameMode`, `fdChannel`, `fdPlayMode`, or `fdRoomKindID`. No value is copied across these schemas.
- `EssenRoomKindAttr` and `EssenMapEvent` returned no target rows. They currently provide no data from which to derive the missing RoomKind or map contract.
- The existing 381–386 MapNum mappings are the Summer Event Channel comparison set only. They are not transplanted to Atelier.

## New read-only diagnostic committed

Added `database/diagnostics/G01_Atelier_MapInfo_Control_Map_Compare_ReadOnly.sql`.

It queries `tblMapInfo` for:
- Existing Summer control maps: 5308, 5309, 80201, 80202, 5310, 5311.
- Atelier maps: 5314, 5315, 80301, 80302, 5316, 5317, 5318.

Purpose: determine whether the live `tblMapInfo` has Server metadata for the known Summer control maps while Atelier's map records are absent, or whether the metadata gap is broader. It is SELECT-only and does not mutate data.

## Current proof boundary and next action

1. **Immediate empty-room blocker proven:** missing `essenroomkindid` rows for RoomKinds 392–400/402 mean AgentServer cannot load those RoomKindInfo entries. QuickJoin auto-create and normal room creation fail closed at that lookup.
2. **PlayerCount semantics proven; target values unresolved:** no enabled target PlayerCount rows were returned. Obtain authoritative Min/Max/Use data before relying on capacity or minimum-player behavior.
3. **MapInfo absence confirmed; initial constructor is not blocked by it:** run the new control-map comparison diagnostic. If control maps exist, keep the conclusion scoped to Atelier's missing rows; if they also do not exist, treat map metadata as a broader DB import gap.
4. **No safe RoomKind migration yet:** neither the Client resource nor MapOption rows prove Server GameMode/Channel/PlayMode or PlayerCount Min/Max/Use for Atelier.
5. After authoritative metadata is found, prepare a guarded DB migration and test QuickJoin room creation, room entry, and a full race path. Keep a MapInfo-null safety correction as a separate source task if the DB is expected to omit map rows, and base any change on the exact game path/test.

No production source or live DB was changed in this checkpoint. No Release build or live Client test is claimed.


## Supplementary control-map comparison returned by user — 2026-12-31

The user executed `database/diagnostics/G01_Atelier_MapInfo_Control_Map_Compare_ReadOnly.sql`. It returned the six existing Summer control maps and no Atelier MapInfo rows:

| MapNum | fdRuleType | fdRewardType | fdGoalInLimitLapTime | fdPlayMode | fdLimitLapTime | fdMapRuleType |
|---:|---:|---:|---:|---:|---:|---|
| 5308 | 1 | 1 | 20 | 3 | 20000 | `/normal` |
| 5309 | 1 | 1 | 20 | 3 | 20000 | `/normal` |
| 5310 | 45568 | 4 | 20 | 2 | 20000 | `/crowd_team_goal_more/assault_default_attr/royal_rumble/hit_and_death` |
| 5311 | 1 | 1 | 20 | 3 | 20000 | `/normal` |
| 80201 | 64 | 1 | 20 | 1 | 105000 | `/boss_hunt` |
| 80202 | 64 | 1 | 20 | 1 | 105000 | `/boss_hunt` |

Other returned columns were identical across these control rows as follows: fdCanTimeAttack=1, fdStartType=1, fdRewardLengthRate=10, fdFullRewardLengthRate=10, fdLimitRewardMultipleRate=1, fdOverhead=1. The fdKind field was blank in the Navicat output; the map name columns were mojibake and are not interpreted.

No result rows were returned for Atelier MapNums 5314, 5315, 80301, 80302, 5316, 5317 or 5318. Thus the current evidence confirms an Atelier map-metadata gap while six Summer control MapInfo rows exist; it does not indicate a total absence of Event Channel MapInfo data.

## Client-resource cross-check — parameter ownership

Fetched exact Research main resources:
- `script/eventchannel/summer2025/summer2025_roominfo.txt`, blob `a85cc7650c3b919fa222040544680dd09d0ddc05`: Summer control RoomKinds381–386 have Client fdRoomMode318–323. The user's live DB rows for these same Server RoomKinds have fdGameMode54, fdChannel61, fdPlayMode3. This directly disproves using Client fdRoomMode as Server fdGameMode.
- `script/eventchannel/winter2025/atelier_roominfo.txt`, blob `e4de55a02815115cf80631a8c03d3fd855dd3290`: Atelier fdRoomMode equals 392–402 RoomKind IDs, but the Summer comparison proves that equality is not a Server GameMode contract.
- `script/eventchannelrenewal/roominfo/essencompetitionevent_mapoption.txt`, blob `a21bcd5dc3ba424eda1fa9fac06cc0441c7214dc`: Summer control maps use MapOption fdNum375–380, while Atelier maps 5314/5315 use fdNum394/395. In the same file, fdNum392 is MapNum5313 and fdNum393 is MapNum98035, while Client Atelier RoomKind392 maps to MapNum5314 and RoomKind393 maps to MapNum5315. Thus fdNum is not a direct RoomKind foreign key.
- The same MapOption file gives Summer MapOption Min/Max 8/8 for Map5308, but the user's Server PlayerCount row for RoomKind381/Map5308 is Min4/Max8. Therefore MapOption Min/Max cannot be blindly copied into `EssenCompetitionEvent_PlayerCount`.
- `script/content/gamemode/gamemoderule.data`, blob `cb38cb09aa3a1a34ef2353a5c8ff0e15694f27e6`, lists Client MapNum rules 80301→117, 80302→117 and 5317→118. These are Client RuleNum values; no direct mapping to Server tblMapInfo fdRuleType/fdMapRuleType is established.

Created separate parameter record `reports/R188607/G01_Atelier_MapInfo_MapOption_Parameters_2026-12-31.md` with exact Client/DB values, ownership, comparators and rejected shortcuts.

## Next source-provenance step

Added read-only `database/diagnostics/G01_Atelier_MapOption_RoomKind_Routine_FK_ReadOnly.sql`. It lists stored routines whose definitions mention MapOption/RoomKind/PlayerCount, foreign-key links in either direction, triggers on the relevant tables, and full CREATE TABLE definitions. Use it to establish whether the MapOption rows have an explicit DB relationship to RoomKindInfo or PlayerCount before making any DB migration.

The routine metadata result may be incomplete when the Navicat user lacks routine-definition privileges; the SQL comment explicitly warns about this. No source data or migration values have been inferred from numeric coincidences.


## 2026-12-31 — User returned routine / FK / trigger / DDL diagnostic

The user executed `G01_Atelier_MapOption_RoomKind_Routine_FK_ReadOnly.sql` in `tr_game_db`.

- Routine-reference query returned only `usp_getRoomKindID` (PROCEDURE; metadata `SQL_DATA_ACCESS=NO SQL`, `IS_DETERMINISTIC=NO`). The deployed body separately supplied earlier by the user selects RoomKindID, GameMode, Channel and PlayMode from `essenroomkindid`.
- No foreign-key rows were returned among MapOption, `essenroomkindid`, PlayerCount and `EssenMapNumByRoomKind`.
- No triggers were found attached to those four tables.
- DDL: MapOption primary key is `fdNum`; its nullable `fdMapNum` has no declared key. `essenroomkindid` and PlayerCount each have their own `fdRoomKindID` primary key. `EssenMapNumByRoomKind` has no declared primary key or FK. All four tables are InnoDB.
- The schema therefore supplies no direct declared MapOption-to-RoomKind/PlayerCount relation. This matches the separate static Server loader: RoomKindInfo is read from `usp_getRoomKindID`, while PlayerCount is queried independently from `EssenCompetitionEvent_PlayerCount WHERE fdUse=1`.
- Scope the trigger result correctly: it excludes triggers attached to those four tables, but not a trigger on some other table whose body writes them. The next catalog diagnostic explicitly searches trigger action bodies across the DB.

No value for Atelier RoomKind GameMode/Channel/PlayMode or PlayerCount Min/Max/Use is established. The Atelier RoomKind rows 392–400/402, PlayerCount rows and all seven Atelier `tblMapInfo` records remain missing in the user-returned live snapshot. No migration is safe.

Next: run `database/diagnostics/G01_Atelier_RoomKind_Authoritative_Source_Catalog_ReadOnly.sql` and return all six result sets. No DB write, production source change, Release build or live Client test was performed.


## 2026-12-31 — Secondary DB source catalog returned

The user returned the six-result-set catalog scan from MariaDB 10.4.28 / `tr_game_db` (including the two attached full outputs containing the column catalog and stored-routine definitions).

### What the catalog establishes

- The table/column inventory confirms additional RoomKind/MapNum-shaped candidates beyond the four tables previously examined:
  - `EssenMapEvent`: `fdRoomkindID`, `fdMapNum`, `fdUseRoomKind`.
  - `EssenMapBoardInfo`: `fdRoomKindID`, `fdMapNum`.
  - `GameDataCompetitionEventRoomKindInfo`: `fdScheduleNum`, `fdPartyType`, `fdRoomKind`, `fdAccPoint`.
  - `EssenCompetitionEventPoint2_Logic_RoomKind_GameMode`: `fdRoomKind`, `fdGameMode`.
  - Other RoomKind-scoped tables include competition play limits, RoomKind play limits, entry/level restrictions, guild bonus points, and point-logic tables.
- The routine inventory includes `usp_getRoomKindID`, `usp_getRoomKindAttr`, `usp_getMapInfo`, and the CompetitionEvent routines. The supplied full routine-definition output shows `usp_getRoomKindID` selects only from `essenroomkindid`; it does not synthesize or join a secondary RoomKind source. No supplied routine definition references `EssenMapEvent` or `EssenMapBoardInfo`.
- The catalog's trigger result set returned **no rows**. The view result set also returned **no rows**.
- The routine-definition result is not a reliable source of an alternate RoomKind loader: no additional routine was identified that populates `essenroomkindid` or the AgentServer RoomKindInfo contract.
- These candidates have not yet been queried for actual Atelier rows. Their column names alone do not prove that they drive room creation.

### Interpretation boundary

`EssenMapEvent` and `EssenMapBoardInfo` are the next useful read-only data checks because they explicitly pair RoomKind and MapNum. `GameDataCompetitionEventRoomKindInfo` and the `Point2_Logic` tables are event/scoring data keyed by RoomKind; even if they contain Atelier IDs, they do not replace the Server's `essenroomkindid` projection (GameMode/Channel/PlayMode) or the independently loaded PlayerCount Min/Max/Use values.

No target RoomKind values or PlayerCount values are established by this catalog. The immediate missing-`RoomKindInfo` blocker remains. Missing Atelier `tblMapInfo` rows remain a separate gameplay risk. Do not copy values from similarly named fields or scoring tables.

### Next read-only query

Added `database/diagnostics/G01_Atelier_Secondary_RoomKind_Map_Sources_ReadOnly.sql` to query:
1. `EssenMapEvent` for target RoomKinds and MapNums.
2. `EssenMapBoardInfo` for target RoomKinds and MapNums.
3. Existing `EssenMapNumByRoomKind` controls and target IDs.
4. `EssenCompetitionEventPoint2_Logic_RoomKind_GameMode` target rows.
5. Other RoomKind point-logic rows (explicitly scoring-only).
6. `GameDataCompetitionEventRoomKindInfo` target rows.
7. Additional RoomKind-scoped limit/bonus tables.
8. DDL for the primary candidate tables.

All statements are SELECT/SHOW only. No DB writes, production C# changes, Release build, Server startup or live Client test were performed in this checkpoint.


## 2026-12-31 — Secondary RoomKind/Map source rows returned

The user executed G01_Atelier_Secondary_RoomKind_Map_Sources_ReadOnly.sql in Navicat Premium and returned the candidate row checks and DDL.

### Exact row results

- EssenMapEvent target query: no rows.
- EssenMapBoardInfo target query: no rows.
- EssenMapNumByRoomKind: only Summer control rows 381→5308, 382→5309, 383→80201, 384→80202, 385→5310 and 386→5311. No Atelier RoomKind392–400/402 rows.
- EssenCompetitionEventPoint2_Logic_RoomKind_GameMode: no target rows.
- Other Point2 logic tables: no target rows.
- GameDataCompetitionEventRoomKindInfo: no target rows.
- Additional RoomKind limit/bonus tables: no target rows.

### DDL returned by the user

- EssenMapEvent: fdEventKey varchar(50) NOT NULL, fdRoomkindID int NOT NULL, fdMapNum int NOT NULL, fdUseRoomKind tinyint(1) NOT NULL; InnoDB.
- EssenMapBoardInfo: fdRoomKindID int NOT NULL, fdMapNum int NOT NULL, fdBoardIndex int NOT NULL, nullable fdBoardType smallint, fdValue int, fdValueEx int; InnoDB.
- GameDataCompetitionEventRoomKindInfo: fdScheduleNum, fdPartyType, fdRoomKind, nullable fdAccPoint bigint; composite PK(schedule, party, roomkind).
- EssenCompetitionEventPoint2_Logic_RoomKind_GameMode: fdRoomKind smallint, nullable fdGameMode varchar(50); PK(fdRoomKind).

### Updated Server-source cross-check

Fetched active branch files directly:
- AgentServer/AgentServer.Holders/RoomHolder.cs: LoadRoomKindInfo() populates RoomKindInfos only from usp_getRoomKindID, then separately loads enabled EssenCompetitionEvent_PlayerCount rows. The supplied deployed procedure body selects from essenroomkindid.
- AgentServer/AgentServer.Packet/GameRoomHandle.cs: the R188607 Atelier RoomKind→MapNum switch is already present and statically crosswalked from Client atelier_roominfo.txt. Handle_RandomEnterRoom can filter existing rooms by that MapNum. But TryCreateRoomForQuickJoin() still returns false immediately when RoomHolder.RoomKindInfos.TryGetValue(roomkindid,...) fails. It classifies non-Park requests as Event only with Server Channel61 or RoomKindID>=310 plus an enabled PlayerCount row. Therefore the Client-side map switch does not bypass the missing RoomKindInfo requirement.
- RoomServer/RoomServer.Holders/MapHolder.cs: MapInfos is loaded from usp_getMapInfo; MapRoomKinds is loaded from EssenMapNumByRoomKind. Neither of the two secondary candidate tables is used in these inspected loaders.
- RoomServer/RoomServer.Structuring/NormalRoom.cs: room initialization consumes RoomKindInfo.GameMode/Channel/PlayMode; PlayerCount overrides capacity and informs minimum-player validation. MapInfo absence does not reject setMapNum(), but the existing goal-time path dereferences the lookup result without a null check, so missing Atelier MapInfo remains a separate gameplay risk.

The fetched files' blob SHAs at this inspection:
- RoomHolder.cs: e4bfd19c6875dfbee096a67801cfe3415982de3d
- AgentServer GameRoomHandle.cs: 240fe586a3b9ed3185d6a7a6ccfcb8c1770ad5c54
- MapHolder.cs: f2745d5b237760ae1ae1fde45b464d946de02955
- NormalRoom.cs: a3e46e629477affc297413d4b7042ef5e3fdfeda

### Conclusion / next proof frontier

The secondary candidate tables do not supply target data in this live DB snapshot. No target RoomKind↔MapNum crosswalk was found in EssenMapEvent, EssenMapBoardInfo or EssenMapNumByRoomKind, and no target rows were found in the inspected scoring/limit/bonus candidates. This does not establish that the tables are globally unused; it establishes that the returned target queries are empty and the inspected Server loaders do not consume the first two as RoomKindInfo sources.

The immediate blocker remains the absent essenroomkindid rows for RoomKinds392–400/402. PlayerCount rows and Atelier tblMapInfo rows also remain absent. No target RoomKind GameMode/Channel/PlayMode, PlayerCount Min/Max/Use, or map metadata value can safely be synthesized from these results. Keep empty-room QuickJoin and normal MAKE_ROOM fail-closed; do not create a migration from these candidate tables.
