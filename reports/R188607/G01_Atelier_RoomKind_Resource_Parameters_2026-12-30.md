# G01 — 2025 Atelier RoomKind resource parameters (2026-12-30)

## Scope and provenance

Target Client: **R188607**. These are static Client resource values, not database rows and not proof that the server currently loads them. Research repository: `Vaelith7K/TalesRunner-R188607-Server-Research`, branch `main`, revision `b3d8e191e06aadc5932c1b74cd3066180571bceb`.

| Resource | Blob SHA | Purpose |
|---|---|---|
| `script/eventchannel/winter2025/atelier_roominfo.txt` | `e4de55a02815115cf80631a8c03d3fd855dd3290` | Lobby Join button → Map/RoomKind/mode tuple |
| `script/eventchannel/eventchannelgameroomui.data` | `59292289933525e04f2045dc4351014e89d68094` | Atelier game-room GUI, TeamIndex1 and SingleTeamCountRoomKind |
| `script/eventchannel/winter2025/atelier_roomentryinfo.txt` | `d39c934612dd45ac2c8918f40706b5a4f50ffdfa` | Client-side Join_2 entry condition |
| `gui3/2025_atelier/lobby/2025_atelier_teamjoinbase.gui` | `491789b8ebf60f50457639aa53eb5fa67c0d9d5c` | Binary GUI descriptor; has ImageButton named JoinTeam |

This report keeps raw resource values separate from interpretation. It does not authorize database or code changes by itself.

## Atelier Join button → RoomKind/Map crosswalk

The file header defines the ten fields as: fdType, button name, MapNum, RoomKind, SubFrameNum, QuickJoinItemMode, ItemMode, RoomMode, TeamMode, Stepping. Its comments define TeamMode 0 as Single and ItemMode 3 as NotCheck. QuickJoinItemMode value 0 is not documented in this file's comment and remains an unknown/sentinel value.

| Button | MapNum | RoomKind | SubFrameNum | QuickJoinItemMode | ItemMode | RoomMode | TeamMode | Stepping |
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

The source contains RoomKind 402 as Join_10. It does not contain RoomKind 401 in this Atelier room list. This only establishes this resource's configured buttons; it does not establish global absence of 401 from other Client resources.

## GameRoomUI entry-8 parameters

Entry `"8"` in `eventchannelgameroomui.data` sets:

- `GuiFileName` and `GuiFileNameTeam`: `gui3/2025_Atelier/gameroom/gameroom_2025_Atelier.gui`
- `RoomTitle`: `เทลส์อาเตลิเยร์`
- `TeamIndex1`: `148`
- `SingleTeamCountRoomKind`: `392,393,394,395,396,397,398,399,400`

**Important discrepancy:** RoomKind 402 is present in the Join_10 row above but is omitted from `SingleTeamCountRoomKind`. Do not silently add 402 to the count-list or drop Join_10. Treat lobby join availability and the count-widget subset as distinct resource contracts until the relevant Client consumer proves otherwise.

The Client resource confirms TeamIndex1=148. Existing Type47 Client gate evidence accepts PartyType 148/149, but this file does not assign both values to database teams or prove that both are needed for this personal-score Atelier event.

## Client-side entry condition

`atelier_roomentryinfo.txt` contains the single row:

```
Join_2,1,0,0
```

Its Korean header comment defines condition type 1 as running-distance limit and condition mode 0 as allowing entry at/above the configured threshold. The stored threshold is 0. This is a Client-side button check only; the source itself says cross-check with the Server if necessary. Do not infer a server-side enforcement rule from this file.

## Binary GUI descriptor evidence

`2025_atelier_teamjoinbase.gui` is a binary `TRGUIDescFile`, not UTF-8 text. A base64 read and string extraction exposed a named `ImageButton` control `JoinTeam`. This proves the resource contains that control name; it does **not** prove which action callback it registers or that it sends raw220. The other inspected `2025_atelier_teamjoinstart.gui` contains navigation controls and page text, not a demonstrated PartyJoin packet builder.

## Server ownership and current DB dependency

Active emulator source (branch `work/r187237-room-inner-opcode-compat`):

- `AgentServer/AgentServer.Holders/RoomHolder.cs`, blob `e4bfd19c6875dfbee096a67801cfe3415982de3d`: `LoadRoomKindInfo()` fills `RoomKindInfos` from `usp_getRoomKindID` (RoomKindID, GameMode, Channel, PlayMode). It separately loads `RoomKindPlayerNum` from enabled rows in `EssenCompetitionEvent_PlayerCount` (fdRoomKindID, fdMin, fdMax, fdUse).
- `AgentServer/AgentServer.Packet/GameRoomHandle.cs`, blob `8009e17cf46a08e5e6747ef91cdc8a4a34085035`: QuickJoin uses these lookups. It only applies Red/Blue parity balancing for Channel 46/47. Empty-room auto-create requires a loaded RoomKindInfo and then either Channel 61 or RoomKindID >= 310 with a PlayerCount entry. Map fallback is 1 except hard-coded RoomKind381→5308; otherwise it queries `EssenMapNumByRoomKind`.
- `AgentServer/AgentServer.Network.Connection/ClientConnection.cs`, blob `c8eeb900b4e4a663d8b8d68f35564376fa188f60`: logical QuickJoin routes to `Handle_RandomEnterRoom`; logical Competition PartyJoin routes separately to `CompetitionEventHandle.Handle_PartyJoin`.
- `AgentServer/AgentServer.Packet.Send/CompetitionEvent_RoomKindPlaye.cs`, blob `5246dad8de787e4a3c0809056fc118e37ef9045f`: the PlayerCount ACK serializes the enabled `RoomKindPlayerNum` dictionary as RoomKindID/Min/Max rows.

User-supplied live DB output found no `essenroomkindid` or `essencompetitionevent_playercount` rows for 392–402. Therefore the current server cannot resolve those RoomKinds through its existing DB-backed loader, and its empty-room auto-create/PlayerCount response path has no configured data for them. The missing rows are a demonstrated DB integration gap, but their GameMode/Channel/PlayMode/min/max values are **not** known. Do not insert guessed values.

## Raw207 versus raw220 — separate routes

- R188607 opcode table blob `72baf3793eeb60ab2081f0cf73f8970483d88a76`: raw207 → logical `eServer_QUICK_JOIN_REQ` (63); raw220 → logical `eServer_COMPETITION_EVENT_PARTY_JOIN_REQ` (1706).
- Current ClientConnection dispatch sends QuickJoin to `GameRoomHandle.Handle_RandomEnterRoom`, but sends Competition PartyJoin to `CompetitionEventHandle.Handle_PartyJoin`.
- The Type47 GUI `RandomJoin` callsite is already traced to raw207. `SelectJoin` is only traced to generic action registration; no raw220 Client builder/body has been proven. Keep this boundary open.

## Implementation status and required proof

**Confirmed:** ten configured RoomKind/Map rows; TeamMode value and ItemMode value as commented; TeamIndex1=148; SingleTeamCountRoomKind list 392–400; RoomKind402 discrepancy; DB-backed Server loader; QuickJoin channel/capacity gating and dispatch separation.

**Not confirmed:** DB GameMode/Channel/PlayMode values; PlayerCount Min/Max/Use; map-table DB rows; precise semantics of QuickJoinItemMode=0 and RoomMode values; whether Join_10 participates in the count widget; raw220 request bytes and the SelectJoin final callback; whether Atelier should use Channel61 or another channel.

No production code, database rows, stored procedures, player-cap values, PartyType or reward rows were changed. No build or live Client test was run.

## Next steps

1. Execute `database/diagnostics/G01_Atelier_RoomKind_Data_Contract_ReadOnly.sql` and return all result sets. In particular, inspect 381–402 as a reference range but do not copy older Channel or cap values into Atelier.
2. Confirm `EssenMapNumByRoomKind` values for 392–402 against the Client MapNum crosswalk.
3. Continue only the R188607 Type47 `SelectJoin` callback trace to the actual wire builder. Do not treat JoinTeam control-name discovery as packet evidence.
4. Keep EventType34 score personal. Do not introduce parity/team scoring, PartyType149 seeds, Team A/B SubParty rows, rewards, or raw1150 mutation until the actual Client and DB contract are proven.


## SelectModeDlg resource cross-check

The binary descriptor `gui3/2025_atelier/lobby/2025_atelier_selectmodedlg.gui` (Research main blob `c6bdd72e24dea33d10919ac6c2435a5c26891358`, 19,644 bytes) is a `TRGUIDescFile` titled `2025_Atelier_SelectModeDlg`. Printable control-name extraction shows ten distinct ImageButton names: `Join_1`, `Join_2`, `Join_3`, `Join_4`, `Join_5`, `Join_6`, `Join_7`, `Join_8`, `Join_9`, and `Join_10`, plus corresponding `DisJoin_*` and `InfoBtn*` controls, a global `JoinBtn`, and `RandomInfoBtn` controls. This independently cross-checks that Join_10 is present in the current Atelier selection-dialog descriptor, not only in the text crosswalk.

This is control-name evidence only. The binary descriptor does not expose a proven callback name or outgoing opcode through the string extraction used here. Do not infer that this `JoinBtn` sends raw207, raw220, or that it is the Type47 TeamJoin `SelectJoin` action. Keep map-room selection, random room entry, and team registration as separate pending call paths.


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


## MapInfo procedure and feature-switch follow-up — 2026-12-31

User returned the body of usp_getMapInfo: it selects the Server map contract directly from tblMapInfo (MapNum, CanTimeAttack, RuleType, RewardLengthRate, GoalInLimitLapTime, PlayMode, Overhead, LimitLapTime and MapRuleType). User also returned the body of usp_getRoomKindAttr, which selects RoomKindID, AttrKey and AttrValue from EssenRoomKindAttr.

The active useMapNumByRoomKindIDCheck value is false. This confirms the absent EssenMapNumByRoomKind entries do not block room creation through the current RoomServer map/kind check. competitionEventOn remains true and useCompetitionEvent remains34.

Research main resource script/eventchannelrenewal/roominfo/essencompetitionevent_mapoption.txt has two rows matching the Atelier MapNums: MapNum5314 (fdNum394, fdGameMode1, fdSteppingMode1, fdItemMode0, min8/max8) and MapNum5315 (fdNum395, fdGameMode0, fdSteppingMode1, fdItemMode1, min12/max12). There are no matching resource rows for MapNums80301, 80302, 5316, 5317 or5318. These are map-option fields, not proven RoomKind GameMode or EssenCompetitionEvent_PlayerCount records. Do not copy them into RoomKind tables.

Research script/content/gamemode/gamemoderule.data associates MapNum80301 and80302 with RuleNum117, and MapNum5317 with RuleNum118. This remains Client rule metadata and is not Server DB fdGameMode evidence.

Next: query live tblMapInfo rows for all seven distinct Atelier MapNums, EssenCompetitionEvent_MapOption for those map numbers, EssenRoomKindAttr for RoomKinds381–402, and EssenMapEvent for the same IDs. A read-only diagnostic was added for this purpose. Do not insert RoomKind or PlayerCount rows yet.