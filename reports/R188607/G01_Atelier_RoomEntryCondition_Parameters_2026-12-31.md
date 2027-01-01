# R188607 Atelier Room Entry Condition Parameters — 2026-12-31

## Scope and evidence

This is a separate configurable-parameter record for the Client-side Atelier room-entry guard resource. It does not define Server RoomKindInfo and does not authorize a database migration.

Primary source:
- Research repository: `Vaelith7K/TalesRunner-R188607-Server-Research`
- Branch: `main`
- Path: `script/eventchannel/winter2025/atelier_roomentryinfo.txt`
- Blob SHA: `d39c934612dd45ac2c8918f40706b5a4f50ffdfa`

Related Client resource:
- Path: `script/eventchannel/winter2025/atelier_roominfo.txt`
- Blob SHA: `e4de55a02815115cf80631a8c03d3fd855dd3290`

Server source inspected on:
- Repository: `Vaelith7K/Talesrunner-Thailand-Server-Emulator-2026-R187237`
- Branch: `work/r187237-room-inner-opcode-compat`
- `RoomServer/RoomServer.Structuring/NormalRoom.cs`, blob `a3e46e629477affc297413d4b7042ef5e3fdfeda`
- `AgentServer/AgentServer.Packet/GameRoomHandle.cs`, blob `240fe586a3b9ed3185d6a7a6ccfcb8c1770ad5c54`
- `AgentServer/AgentServer.Holders/RoomHolder.cs`, blob `e4bfd19c6875dfbee096a67801cfe3415982de3d`

## Exact Client parameter schema and row

The Client resource comments define the row fields as:

1. Button name.
2. Entry-condition kind: `0 = level restriction`, `1 = running-distance restriction`.
3. Condition comparison mode: `0 = entry is accepted at or above the condition value`, `1 = entry is accepted at or below the condition value`.
4. Condition value.

The only active row in this resource is:

| Button | Condition kind | Comparison mode | Raw condition value |
|---|---:|---:|---:|
| `Join_2` | 1 | 0 | 0 |

Source row, verbatim: `Join_2,1,0,0`.

The file comment explicitly says that this script checks the room-entry condition on the Client side only, and that the Server should be consulted if a cross-check is required.

## Semantics and ownership

- **Condition kind 1** is identified by the Client comment as a running-distance restriction.
- **Comparison mode 0** is identified by the Client comment as accepting a value at or above the configured condition.
- **Raw threshold is 0.** No unit, storage type, scaling, conversion or sentinel interpretation is provided in this resource. Do not silently reinterpret 0 as unlimited, disabled or a particular distance unit.
- The rule is Client-side in the observed resource. Server-side enforcement is not established by the resource.
- The row applies to the `Join_2` button, which the adjacent `atelier_roominfo.txt` maps to RoomKind393 / MapNum5315. This is a button-to-room cross-reference, not a database FK.

## Server cross-check

The active Server source was inspected at the room entry and room creation path:

- `NormalRoom.EnterRoomCheck` enforces session state, password, game-running state, competition-team capacity, room capacity, kick cooldown, duplicate-account handling, and the existing Assault AttackPoint limit. The inspected method does not read a running-distance value or query `EssenRoomKindEntryCondition` / `EssenRoomKindLevelLimit`.
- AgentServer `Handle_RandomEnterRoom` selects matching existing rooms by RoomKind and (for R188607 Atelier) Client-derived MapNum. Its empty-room creation helper still requires a loaded Server `RoomKindInfo`.
- `RoomHolder.LoadRoomKindInfo()` obtains GameMode/Channel/PlayMode from `usp_getRoomKindID` and separately loads enabled `EssenCompetitionEvent_PlayerCount` rows.

Therefore, this Client parameter does not solve the missing Server RoomKindInfo/PlayerCount records and does not prove that the Server should enforce the same condition. The DB schema catalog identifies these possible restriction tables:
- `EssenRoomKindEntryCondition(fdChannel, fdRoomKindID, fdMinExp, fdMinDamage, fdMaxDamage, fdAnimalMinDamage)`
- `EssenRoomKindLevelLimit(fdChannel, fdRoomKindID, fdMinExp)`

Their target rows have not yet been returned by the live DB query. The next read-only diagnostic is `database/diagnostics/G01_Atelier_Entry_Guards_And_Map_Support_ReadOnly.sql`.

## Risks and unresolved points

- The Client's unit and threshold semantics beyond the field comments are unknown.
- The Server source reviewed so far has no corresponding runtime check in `NormalRoom.EnterRoomCheck`; no new check should be implemented until the Client contract and live DB values are established.
- RoomKind393 / MapNum5315 still lacks the Server `essenroomkindid` row, enabled PlayerCount row and `tblMapInfo` row in the user's reported live DB snapshot.
- Do not copy a different event's level/distance thresholds, or synthesize a zero-valued Server restriction from this Client row.

## Status

- Client resource and exact raw value: **static Client evidence confirmed**.
- Button-to-RoomKind/MapNum association: **static Client evidence confirmed**.
- Matching Server-side entry enforcement: **not established**.
- Live DB rows for restriction tables: **pending diagnostic**.
- DB migration or Server code change: **none**.
- Build, startup and live Client test: **not performed in this checkpoint**.
