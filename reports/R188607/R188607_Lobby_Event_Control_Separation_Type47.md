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
| `EventChannelBtn` | The Lobby GUI contains controls with this name; native Client dispatcher at VA `0x141242FC5` has an explicit name-match branch | Its exact action binding to the 2025 Atelier Type 47 open path is not yet proved |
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

The `EventChannelBtn` name-match branch proceeds through Lobby/UI transition cleanup and calls `0x14164B5B0`. The inspected callee dispatches Client mode/type values 52–85 and writes localized label text to a UI control; this is not proven to construct the Atelier UI or send a packet. The generic `LobbyBtn` path to `openEventChannel` is a distinct conditional path. The manual Event Channel click-to-Type-47 transition remains unresolved.

## Next bounded investigation

1. Continue from the actual Lobby `EventChannelBtn` action and the two GUI control instances; resolve the callback/action binding or observe its runtime command.
2. Trace the callback until it selects Event Channel catalogue index 45 / type 47 and loads the 2025 Atelier Lobby resource.
3. Identify the first actual network request (if any) emitted by that route and its corresponding Server dispatcher. Do not infer it from the EventChannelRenewal request list or Park requests.
4. Reuse existing handlers/serializers only after matching the R188607 wire opcode, body layout and Client receive parser.
5. Continue the Atelier feature pages and data handlers after the top-level Event Channel opens.

## Verification boundary

- Type 47 catalogue registration and Atelier resource selectors: static Client resource evidence.
- Distinction between `GoToPark_169` and `EventChannelBtn`: corrected based on the Lobby control inventory and user's explicit correction.
- `EventChannelBtn` native name-match branch: static Client binary evidence.
- Exact callback from `EventChannelBtn` to Type 47 / Atelier: unresolved.
- Server bootstrap packet/ACK contract: unresolved.
- No Production Server handler, opcode map, SQL or DB data was changed by this correction.
- No Release build or Live Client test is claimed.
