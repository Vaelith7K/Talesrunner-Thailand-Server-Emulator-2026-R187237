# R188607 Lobby Event Control Separation — 2025 Atelier Type 47

- Date: 2026-12-21
- Target: R188607 Client SHA-256 `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`
- Server repository/branch: `Vaelith7K/Talesrunner-Thailand-Server-Emulator-2026-R187237:work/r187237-room-inner-opcode-compat`

## Correction: GoToPark is not the Event Channel button

The previous report `R188607_Atelier_Type47_GoToPark_Server_Route_Audit.md` incorrectly treated `GoToPark_169` as the 2025 Atelier Event Channel entry. That attribution is withdrawn and the report has been removed from the active documentation.

`GoToPark_169` is a separate Lobby control. Its position/resource adjacency to 2025 Atelier artwork is not proof that it opens the Event Channel. The Park-specific raw opcodes 296 (`PARK_ROOM_LIST_REQ`) and 545 (`MAKE_PARK_ROOM_REQ`) belong to the Park control path and must not be used as the Type 47 Event Channel bootstrap or Join contract.

## Controls and paths that must remain separate

| Control / route | What is established | What is not established |
|---|---|---|
| `EventChannelBtn` | The native dispatcher at VA `0x141242760` matches this control and enters the Event Channel selector flow; Type 47 selection creates and activates `CTRWinterChannel2025Dlg` | The first network request after the page opens is not yet identified |
| `GoToPark_169` | Separate Lobby control; has its own `GoToPark` command-prefix route | Not the Event Channel button; do not associate its Park packet path with Type 47 |
| `LobbyBtn` | Separate generic command can conditionally reach `CTRNetPlayManager::openEventChannel` | No proven edge from `EventChannelBtn` to this command |
| `Popup_PierootPartyBtn` | Legacy JSON-driven story/navigation popup route | Not evidence of the 2025 Atelier event entry |
| EventChannelRenewal seven requests | Raw request/ACK pairs exist in the R188607 opcode list and a capture-only Server route exists | Not proven to be Type 47 bootstrap or the EventChannelBtn click sequence |

## R188607 2025 Atelier facts retained

- `script/eventchannellistinfo.txt` contains `2025Atelier,45,47`: catalogue order/index 45 and Event Channel type 47.
- `script/eventchannel/eventchannelppver2data.data` has `ActiveIndex=3`; entry 3 selects the 2025 Atelier GUI prefix, `HarvestType=386`, `PuzzleKind=37`, `PGNum=87`.
- `script/eventchannel/dailymission/eventchanneldailymission.data` has the 2025 Atelier daily-mission GUI entry, `MissionType=67`, `HarvestType=386`, `PuzzleKind=33`, `PGNum=82`.
- `gui3/2025_atelier/lobby/2025_atelier_lobby.gui` contains local feature controls Mission, Collection, SeasonPass, Exchange, Auction, ArtDrawing and Lottery.
- The Lobby GUI contains separate `EventChannelBtn` and `GoToPark_169` controls. Do not collapse them into one action based on nearby serialized resource bytes.

## Native branch boundary

The `EventChannelBtn` match at `0x141242FC5` continues into selector population (`0x1410620D0`) and selection routing (`0x141059540`). The Type 47 selection case dispatches to object factory `0x14105ACA0`, constructs `CTRWinterChannel2025Dlg` (`0x14016BB50`), and stores it under key `0x80000`. The Type 47 selection branch writes Lobby state 9 and activates the selected page through its vtable slot +8 (`0x14016CCC0`). This is the proven EventChannelBtn → catalogue Type 47 → 2025 Atelier page path. It is independent of the generic `LobbyBtn` path and the Park control.

## Type 47 page activation gate and Server context field (2026-12-21)

- `CTRWinterChannel2025Dlg` constructor loads `gui3/2025_Atelier/Lobby/2025_Atelier_Lobby.gui` and stores the gate bounds `147` and `150` at object `+0x1EC`. It also stores Atelier `HarvestType=386`.
- Its activation vtable slot +8 is Client VA `0x14016CCC0`. This calls `0x140D3F510`, then the dialog's boolean gate at vtable slot +3 (`0x140D3FFF0`). The helper compares `CNetClientManager+0x9788` strictly between the two bounds, so accepted values are exactly `148` or `149`. If the gate fails, the activation path deactivates/returns without constructing the active page controls.
- The R188607 resource `script/eventchannel/eventchannelgameroomui.data` entry 8 is the 2025 Atelier room UI and has `TeamIndex1=148`. This is a direct resource value inside the Client's accepted gate range.
- In the Client `LOGIN_OK_ACK` parser at `0x1407902C0`, a 16-bit value from body bytes 169–170 is read into `CNetClientManager+0x9788`, immediately before the following 8-byte field at body offset 171. Thus the field which gates Type47 activation is populated during login.
- The Client's receive parsers for Competition Event Party User Info and Party Join also write `PartyType` into `+0x9788` (and sub-party type into `+0x978A`). Therefore a later PartyUserInfo/PartyJoin ACK can overwrite the login context. The Server's `CompetitionEvent_PartyUserInfo` serializer writes those two values as shorts.
- **Server source change made:** `LoginTrafficManager.LoginProcess` now passes TeamIndex 148 only for `ProfileId=R188607`; `LoginUserInfo` writes it into the high UInt16 of the existing 32-bit reserve, leaving the low UInt16 zero. This preserves the preceding four-byte field read as zero while supplying the Type47 activation context at bytes 169–170. A diagnostic log records the value.
- **Override diagnostic added:** when `SendAlreadyJoinedAtLogin` is about to send an existing PartyUserInfo with `PartyType != 148`, it logs a warning because that ACK will replace the Type47 context value. No suppression or falsification of stored PartyType was added; that behavior needs a live account-specific test before changing party semantics.
- The constructor and activation method perform local GUI setup and schedule gating. Their first two network operations are separate feature initialization requests: (1) Item Collection outer raw 2169, nested inner 2, theme/group 23, byte flag 0; (2) TR Auction outer raw 2170, nested command 4 (GetAuctionInfo), no arguments. Neither is the top-level Type47 navigation/bootstrap packet.
- **Collection request path is already served by Server source:** R188607 raw 2169 → logical 2177 (`ItemCollection_PROTOCOL`) → `LobbyHandle.Handle_ItemCollectionProtocol`; `inner=2/theme=23` reaches the existing theme-value ACK path and `PackedItemCollectionValueAck` serializes nested inner 5. This is the Atelier My Atelier Collection group (Group 23) already present in the R188607 resource set. No duplicate handler was added.
- **Auction collision fixed with a guarded capture route:** Client raw 2170 is TR Auction, but the legacy Server logical opcode 2170 is Thank Offering and is reached legitimately via R188607 raw 2162 → logical 2170. Do not alter the shared map or steal raw 2162. New `TRAuctionR188607Handle` intercepts only raw 2170 for ProfileId R188607 before the common logical switch, logs nested command/arguments and emits no ACK while the Auction DB/response semantics remain incomplete. Its request/ACK command pairs are documented in `R188607_EventChannelRenewal_Bootstrap_Trace.md` §§11–14. The server project explicitly includes the new file; a static acceptance test was added but not executed.
- **Mission button now has a proven Client request path:** `CTRWinterChannel2025Dlg` child-command dispatcher at `0x14016F630` recognizes `MissionBtn`, creates/reuses the dialog object at `+0x248` (`0x14020FD30`), then opens/initializes it through `0x14020FF90`. That initializer calls builder `0x140756F00`, which serializes raw outer opcode 2184 (`eServer_PointGathering_PROTOCOL`), nested command 0, one Int32 argument with observed value 0, and submits through `0x1406E8F90`.
- The Client inbound dispatcher routes outer raw 2184 to nested parser `0x1407B5F30`; response command 1 reaches parser `0x1407B6290`. That parser consumes a 32-bit status, a 32-bit control/header field, a 32-bit row count, then each row as five Int32 values, one UInt16, one nested structured record, two bytes and a trailing Int32. It builds 0x58-byte records in an ordered map rooted at Client manager `+0x9980`, keyed by the first Int32, then calls a Client event callback at vtable slot `+0x3090`. The exact semantic names for those fields are not yet assigned; do not substitute the separate `POINT_GATHERING_MY_INFO` outer request/ACK (1425/1684) or competition-event team-point request (1826/1632).
- **PointGathering capture route added:** new `PointGatheringR188607Handle` intercepts raw 2184 only for R188607 before ordinary dispatch; it records the nested command, argument-byte count, first Int32 argument, and packet hex, and sends no ACK. Statically traced Client request builders also exist for nested commands 2 (two Int32 args), 5 (two), 7 (one), and 9 (two). Their business meanings/response contracts are not assigned by numeric coincidence. The file is included in `AgentServer.csproj`; a static acceptance test was added but not executed.
- R188607 PPv2 selection points to `PGNum=87`. `script/content/pointgathering/essenpointgathering.txt` row 87 is titled “아틀리에 이벤트 뽑기판” (Atelier Event Lottery Board), but its `fdUsing` value is false and its configured period ended `2026-02-11 06:00:00`. Step reward data for PGNum 87 contains points 50–600 linked to reward groups 12345–12355. This is Client resource data, not proof that the current R188607 DB contains matching rows or that the expired event should be force-enabled.
- The server does not yet have a source-grounded response/data model for raw 2184. The capture route prevents it from falling into a guessed/default response; no PointGathering progress, reward, or database mutation is implemented.

## Next bounded investigation

1. Live-test EventChannelBtn → Type47 → `CTRWinterChannel2025Dlg`; inspect LOGIN_OK TeamIndex 148 and whether the later PartyUserInfo/PartyJoin ACK overwrites it.
2. Resolve the R188607 PointGathering raw-2184 response data source/schema and expiry behavior. Do not fabricate PGNum 87 rows/rewards or force-enable its expired Client resource.
3. Complete the TR Auction raw-2170 parser/ACK and authoritative data contract; preserve raw 2162 → logical 2170 Thank Offering.
4. Trace SeasonPass, Lottery, CollectionBtn, Exchange, ArtDrawing, AuctionResult and MyAtelier subpage actions to their exact request serializers and receive parsers. Distinguish the top-level activation's automatic Collection Group 23 and Auction GetAuctionInfo requests from later button-click actions.
5. Reuse existing Server handlers only where raw opcode, body layout, Client receive parser, response serializer and DB/state source are all matched.
6. Build and live-test Lobby → Event Channel → 2025 Atelier after the login gate and feature contracts are grounded.

## Verification boundary

- Type 47 catalogue registration and Atelier resource selectors: static Client resource evidence.
- Distinction between `GoToPark_169` and `EventChannelBtn`: corrected based on the Lobby control inventory and user's explicit correction.
- `EventChannelBtn` native name-match branch: static Client binary evidence.
- EventChannelBtn → Type 47 selection → `CTRWinterChannel2025Dlg` construction/activation: **confirmed by static Client code path**.
- Type47 activation gate: `147 < CNetClientManager+0x9788 < 150`; resource TeamIndex1=148; login parser writes the field at body 169–170.
- Source-level R188607 LOGIN_OK context update and PartyUserInfo-overwrite warning committed; no opcode table, feature ACK, SQL or DB schema changed.
- Type47 page activation automatic sends are source-traced: raw 2169 ItemCollection (inner 2, Group 23) and raw 2170 TR Auction (command 4).
- MissionBtn outbound request is source-traced: raw 2184 PointGathering protocol, command 0, argument 0. Client nested ACK command 1 parser/read shape is partially decoded; semantic row field names and Server DB source remain unresolved.
- R188607 raw 2170 TR Auction and raw 2184 PointGathering capture adapters are committed, profile-guarded, compile-included and intentionally send no ACK. Static acceptance scripts were added but not executed.
- **No Release build, DB runtime, or Live Client test is claimed.**
