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
- The constructor and activation method perform local GUI setup and schedule gating; no direct network packet writer/send is present in this activation path. The first post-open feature request remains to be identified. Do not treat EventChannelRenewal's seven requests as bootstrap evidence.

## Next bounded investigation

1. Live-test the proven EventChannelBtn → Type 47 → `CTRWinterChannel2025Dlg` route and inspect the logged LOGIN_OK TeamIndex / any later PartyUserInfo override.
2. If a retained PartyType other than 148 overwrites the field, trace the active R188607 party/event context and fix selection without falsifying party membership.
3. Trace the first network request from an Atelier sub-feature control (Mission, Collection, Season Pass, Exchange, Auction, ArtDrawing, Lottery) and its matching Client receive parser.
4. Reuse existing Server handlers/serializers only after matching the R188607 wire opcode, body layout and Client receive parser.
5. Continue each Atelier feature as a separate request/response path.

## Verification boundary

- Type 47 catalogue registration and Atelier resource selectors: static Client resource evidence.
- Distinction between `GoToPark_169` and `EventChannelBtn`: corrected based on the Lobby control inventory and user's explicit correction.
- `EventChannelBtn` native name-match branch: static Client binary evidence.
- EventChannelBtn → Type 47 selection → `CTRWinterChannel2025Dlg` construction/activation: **confirmed by static Client code path**.
- Type47 activation gate: `147 < CNetClientManager+0x9788 < 150`; resource TeamIndex1=148; login parser writes the field at body 169–170.
- Source-level R188607 LOGIN_OK context update and PartyUserInfo-overwrite warning committed; no opcode table, feature ACK, SQL or DB schema changed.
- The activated page's first network request remains unresolved; the page activation path itself has no direct packet send.
- **No Release build or Live Client test is claimed.**
