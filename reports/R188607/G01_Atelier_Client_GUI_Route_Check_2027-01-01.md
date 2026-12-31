# G01 — 2025 Atelier Client SelectMode GUI route check

Date: 2027-01-01 (Asia/Bangkok)
Target Client: R188607
Research source: `Vaelith7K/TalesRunner-R188607-Server-Research`, branch `main`, tree `b3d8e191e06aadc5932c1b74cd3066180571bceb`
Server branch: `work/r187237-room-inner-opcode-compat`

## Scope

Read the Atelier GUI/resource files directly. This is a static Client resource check. No Client binary, Server source, DB row, event setting, opcode mapping, or ACK serializer was changed.

## Confirmed Client resource values

| Resource | Blob SHA | Evidence |
|---|---|---|
| `gui3/2025_atelier/lobby/2025_atelier_lobby.gui` | `5282d6ebec169a4de6b76452642d3c81837b2216` | Parent lobby GUI's Frame `SelectMode` uses `SubDlgRouteJ`, with the route string pointing to `f:\\svn\\kr_trunk\\gui3\\2024_nightmare\\lobby\\2024_nightmare_selectmodedlg.gui`. |
| `gui3/2025_atelier/lobby/2025_atelier_selectmodedlg.gui` | `c6bdd72e24dea33d10919ac6c2435a5c26891358` | The Atelier-specific dialog exists; internal dialog name is `2025_Atelier_SelectModeDlg`; it contains `Join_1` through `Join_10`. |
| `gui3/2024_nightmare/lobby/2024_nightmare_selectmodedlg.gui` | `e753f98f9fe5a4f1c8c0e88cbe96a884b562ab99` | The route target exists, but its internal dialog name is `2021_EmotionIsland_SelectModeDlg`; it contains only `Join_1` through `Join_9`. |
| `gui3/2025_springchannel/lobby/2025_springchannel_lobby.gui` | `47b3262fab99e493b47adf88195e76e371c65f30` | Comparison: its `SelectMode` frame routes to its own `2025_springchannel_selectmodedlg.gui`, rather than another event's dialog. |
| `gui3/2025_springchannel/lobby/2025_springchannel_selectmodedlg.gui` | `828d9a7adef9ae9ecd28af5e0c4e25316983274c` | Its internal dialog name matches Spring and it contains six Join buttons. |

The Atelier parent-to-child GUI route is therefore inconsistent with the Atelier-specific dialog that exists in the same Client resource tree. This is a concrete Client resource wiring mismatch, not a guessed packet issue.

## Cross-check with Atelier room resources

`script/eventchannel/winter2025/atelier_roominfo.txt` (blob `e4de55a02815115cf80631a8c03d3fd855dd3290`) defines ten lobby entries:

| Button | MapNum | RoomKind |
|---|---:|---:|
| Join_1 | 5314 | 392 |
| Join_2 | 5315 | 393 |
| Join_3 | 80301 | 394 |
| Join_4 | 80302 | 395 |
| Join_5 | 5316 | 396 |
| Join_6 | 5317 | 397 |
| Join_7 | 5314 | 398 |
| Join_8 | 5314 | 399 |
| Join_9 | 5314 | 400 |
| Join_10 | 5318 | 402 |

The same resource marks ItemMode=3 (NotCheck), TeamMode=0 (Single), and RoomMode equal to the RoomKind for every row. It does not define the Server DB GameMode/Channel/PlayMode.

`script/eventchannel/winter2025/atelier_roomentryinfo.txt` (blob `d39c934612dd45ac2c8918f40706b5a4f50ffdfa`) adds one Client-side entry check: Join_2 requires running distance >= 0.

`script/eventchannel/winter2025/atelier_mapdroplist.data` (blob `0a6cb7ab8b2f3012e7d208210e36a46aa45de153`) defines the random-map control with `RotationMap=true` and `RotationMapRoomKind=[398,399,400]`.

`script/eventchannel/eventchannelgameroomui.data` entry `8` uses `TeamIndex1=148` and `SingleTeamCountRoomKind=392,393,394,395,396,397,398,399,400`. RoomKind 402 is intentionally not in that count-widget subset in this resource; it is still explicitly present as Join_10 in `atelier_roominfo.txt`.

## Separation from the Server RoomKind issue

Earlier user-provided Navicat results recorded in `G01_Atelier_RoomKind_DB_Gap_Results_2026-12-31.md` show no `essenroomkindid` or enabled `essencompetitionevent_playercount` rows for Atelier RoomKinds 392–400/402. The Server loads its room-kind definitions from `usp_getRoomKindID` and enabled player counts from `EssenCompetitionEvent_PlayerCount`.

That missing DB state blocks the Server's empty-room creation after a QuickJoin request reaches AgentServer. It is a separate, later-stage issue and does not explain why the Client's SelectMode dialog is routed to the wrong GUI asset.

The 2027-01-01 diagnostics ring also did not contain QuickJoin raw207. Therefore no server-side QuickJoin failure was observed in that test run.

## Conclusion and next action

1. Treat the Atelier parent GUI route as the first concrete UI defect to validate. If the live R188607 Client is using these exact resources, the `SelectMode` frame should be wired to `gui3/2025_atelier/lobby/2025_atelier_selectmodedlg.gui`, then the Client resource pack must be rebuilt/reloaded and checked.
2. Do not add more EventChannel ACKs or change the Schedule serializer for this symptom.
3. Keep the DB RoomKind rows as a distinct server-side blocker. Obtain authoritative Server GameMode/Channel/PlayMode and PlayerCount values before inserting anything; do not copy Client RoomMode or nearby IDs.
4. After the correct dialog opens, one Join click should emit the QuickJoin request. Only then continue the Server-side RoomKind and MapInfo checks.

## Verification boundary

- Confirmed by reading static Client resource bytes and extracting the embedded GUI names/routes.
- No Client UI runtime test, Client resource repack, C# build, database mutation, or Server deployment was performed in this check.
- The route mismatch is strongly implicated, but its exact visible runtime effect still requires the Client resource to be loaded and tested.


## Runtime and second child-route follow-up — 2027-01-01

### Live AgentServer state after the DB tests

Source: user-uploaded `diagnostics-20270101.log`, connection `4495418a-000001`, session `1714094386`, Profile R188607.

- `PLAYERCOUNT_REQUEST_HANDLED` at 01:30:41.243: `cacheCount=45`; Atelier rows are exactly `392:1-8,393:1-8,394:1-8,395:1-8,396:1-8,397:1-8,398:1-8,399:1-8,400:1-8,402:1-8`.
- PlayerCount ACK logical1624 / raw694 is 550 bytes. Parsing its body as UInt16 opcode, Int32 count, 45 x (Int32 RoomKind, Int32 Min, Int32 Max), trailing Int32 gives count=45 and all ten Atelier tuples as (1,8).
- Season Channel Schedule ACK logical2125 / raw2117 includes all ten Atelier RoomKinds.
- The retained connection history has 64 events and contains no RX raw207 / logical QuickJoin. Therefore this test provides no evidence that `GameRoomHandle.Handle_RandomEnterRoom` was called; no QuickJoin create/join failure can be attributed to AgentServer or RoomServer from this capture.
- The RoomKindInfo candidate tuple 54/61/3 for IDs392–400/402 was previously inserted and SELECT-readback verified by the user under the guarded test. The Jan 1 daily diagnostics do not independently expose each RoomKindInfo cache tuple.
- All seven Atelier `tblMapInfo` rows remain missing per the user's prior Navicat results. Do not Ready/start/GoalIn even if room entry is later confirmed.

This supersedes the earlier PlayerCount report status that the target list was absent. The data is now present in the AgentServer cache and included in the submitted ACK. `TX_SUBMITTED` proves Akka TCP write submission, not Client receipt or UI rendering.

### Second parent GUI route mismatch — Sylinder

The same parent resource `gui3/2025_atelier/lobby/2025_atelier_lobby.gui` also embeds:

`SubDlgRouteN Sylinder` → `gui3/2024_nightmare/lobby/2024_nightmare_lobby_sylinderdlg.gui`

But the Atelier-specific child exists at `gui3/2025_atelier/lobby/2025_atelier_lobby_sylinderdlg.gui`:
- Internal dialog name: `2025_Atelier_Lobby_SylinderDlg`
- Controls: `TierImg`, `TierName`, `MyAtelierBtn`.

The referenced Nightmare child:
- Internal dialog name: `2023_Blossom_Lobby_SylinderDlg`
- Controls include `SeasonPassBtn` and `GaugeImg`; it does not contain `MyAtelierBtn`.

This is a second static parent/child resource mismatch. It is not the map selector itself, but it confirms the Atelier parent GUI contains child routes copied from an older event.

### Practical conclusion / next discriminator

The Server-side PlayerCount list is no longer the best explanation for the missing map-selection interaction in the Jan 1 runtime. The highest-priority visible defect in the Research resource snapshot is the parent GUI routing to the wrong season's child dialogs.

Expected Atelier child paths in the parent resource are:
- SelectMode: `gui3/2025_atelier/lobby/2025_atelier_selectmodedlg.gui`
- Sylinder: `gui3/2025_atelier/lobby/2025_atelier_lobby_sylinderdlg.gui`

This report does not patch the Client resource pack and does not prove which resource bytes the installed Client currently loads. The route mismatch is static resource evidence; validate the installed package / correct and repack its GUI assets before claiming the UI route fix.

After the correct SelectMode dialog is loaded, test one button (Join_1 → RoomKind392 / Map5314) and capture raw207. Only then continue the Server QuickJoin path. Do not reinsert PlayerCount rows, change Schedule/PartyType/ACKs, or start a race while MapInfo is missing.
