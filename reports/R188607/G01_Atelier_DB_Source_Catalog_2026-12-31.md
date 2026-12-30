# G01 — Atelier deployed DB source-catalog checkpoint

- Date: 2026-12-31 (Asia/Bangkok)
- Client: R188607
- Event: Winter 2025 Atelier / EventType34 / PartyType148
- Active emulator branch: `work/r187237-room-inner-opcode-compat`
- Baseline branch HEAD inspected: `b658e38387216f6c1d6a7a6ccfcb8c1770ad5c54`

## Latest user-returned metadata diagnostic

The user executed `database/diagnostics/G01_Atelier_MapOption_RoomKind_Routine_FK_ReadOnly.sql` in Navicat Premium against MariaDB 10.4.28 / `tr_game_db`.

### Routine match

Only one row was returned by the routine-reference filter:

- Schema: `tr_game_db`
- Routine: `usp_getRoomKindID`
- Type: `PROCEDURE`
- `SQL_DATA_ACCESS`: `NO SQL`
- `IS_DETERMINISTIC`: `NO`

This is the only routine row returned by a filter whose definition text searched for `EssenCompetitionEvent_MapOption`, `essenroomkindid`, and `EssenCompetitionEvent_PlayerCount`. The routine body previously supplied by the user independently shows a direct projection of `fdRoomKindID`, `fdGameMode`, `fdChannel`, and `fdPlayMode` from `essenroomkindid`. Preserve both pieces of evidence: the metadata characteristic says `NO SQL`; the separately supplied deployed body is the evidence for its SELECT behavior. Do not derive a MapOption join from the routine metadata.

### Foreign keys and triggers

- No rows were returned for declared foreign keys in either direction among `EssenCompetitionEvent_MapOption`, `essenroomkindid`, `EssenCompetitionEvent_PlayerCount`, and `EssenMapNumByRoomKind`.
- No triggers were returned attached to those four tables.

These results close the explicit FK/attached-trigger path among those four objects. They do not yet exclude an indirect mapping in a different table, view, routine, or a trigger attached to another table. That is the purpose of the follow-up catalog scan added in this checkpoint.

## Exact deployed DDL returned by the user

| Table | Primary key | Relevant column definitions | Engine |
|---|---|---|---|
| `EssenCompetitionEvent_MapOption` | `fdNum` | `fdMapNum int(11) NULL`; `fdGameMode tinyint(4) NULL`; `fdSteppingMode tinyint(4) NULL`; `fdItemMode tinyint(4) NULL`; `fdMinUserCount tinyint(4) NULL`; `fdMaxUserCount tinyint(4) NULL` | InnoDB |
| `essenroomkindid` | `fdRoomKindID` | `fdRoomKind varchar(100) NULL`; `fdRoomKindName varchar(50) NULL`; `fdGameMode smallint(6) NOT NULL`; `fdChannel tinyint(4) NOT NULL`; `fdPlayMode int(11) NULL` | InnoDB |
| `EssenCompetitionEvent_PlayerCount` | `fdRoomKindID` | `fdMin int(11) NOT NULL`; `fdMax int(11) NOT NULL`; `fdUse tinyint(1) NOT NULL` | InnoDB |
| `EssenMapNumByRoomKind` | No primary key declared | `fdRoomKindID int(11) NOT NULL`; `fdMapNum int(11) NOT NULL` | InnoDB |

The DDL reinforces that `fdNum` is only the MapOption primary key. `fdMapNum` is nullable and has no declared key in this DDL; there is no declared schema-level FK from MapOption to RoomKindInfo or PlayerCount. `EssenMapNumByRoomKind` likewise has no declared PK/FK in the returned DDL. The actual uniqueness/data rules of that table remain outside this DDL result.

## Combined conclusion with the established Server loader

Static source inspection of `AgentServer/AgentServer.Holders/RoomHolder.cs` shows three separate load paths:

1. `usp_getRoomKindID` populates `RoomKindInfos` with RoomKindID / GameMode / Channel / PlayMode.
2. `usp_getRoomKindAttr` populates RoomKind attributes from its own query.
3. `EssenCompetitionEvent_PlayerCount WHERE fdUse=1` populates MinUser / MaxUser.

The loader does not derive these fields from `EssenCompetitionEvent_MapOption`. The target Atelier RoomKind rows 392–400 and 402 and corresponding enabled PlayerCount rows are still absent in the user's live DB. No GameMode/Channel/PlayMode/Min/Max/Use values are proven for those IDs.

The separate `tblMapInfo` gap also remains: no rows exist for MapNums 5314, 5315, 80301, 80302, 5316, 5317, or 5318. Existing control MapInfo rows are heterogeneous and are not a safe copy source.

## Follow-up read-only catalog scan

Added `database/diagnostics/G01_Atelier_RoomKind_Authoritative_Source_Catalog_ReadOnly.sql` to discover:
- candidate tables and views by room-kind, game-mode, play-mode, map, player-count and event naming;
- candidate columns, including relevant field names in otherwise generically named tables;
- candidate routine names and definitions;
- view definitions that may reveal an indirect map/RoomKind crosswalk;
- triggers anywhere in the database whose target table or action body references the known RoomKind/MapInfo/PlayerCount tables.

This SQL is SELECT-only and reads `INFORMATION_SCHEMA`. It does not CALL any routine, alter schema/data, start transactions, or change settings. Definitions may be NULL if the Navicat account lacks metadata privileges; a NULL definition is an access/metadata boundary, not proof of absence.

## Current implementation boundary

- Do not seed or mutate `essenroomkindid`, `EssenCompetitionEvent_PlayerCount`, `EssenMapNumByRoomKind`, or `tblMapInfo` from MapOption or Summer control values.
- Keep empty-room QuickJoin fail-closed until the real RoomKindInfo contract is sourced.
- No production C# change, DB write, Release build, or new live Client test was performed in this checkpoint.

## Next action

Run the new catalog diagnostic and return every result set (1–6). Use any candidate table/view/routine/trigger results to trace only explicit DB relationships. If the catalog finds no additional mapping and metadata definitions are visible, record the unresolved values as a missing DB seed/source issue rather than inventing the contract.
