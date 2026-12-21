# R188607 Atelier Type 47 — GoToPark Entry and Server Route Audit

- Date: 2026-12-21
- Repository: `Vaelith7K/Talesrunner-Thailand-Server-Emulator-2026-R187237`
- Branch: `work/r187237-room-inner-opcode-compat`
- Target Client: `trgame_unpacked(1).exe`
- Client size: 50,590,720 bytes
- Client SHA-256: `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`
- Research repository: `Vaelith7K/Talesrunner-R188607-Server-Research`
- Scope: identify the actual Lobby entry surface for 2025 Atelier Type 47 and its corresponding server-side routing gaps. This is a focused UI/resource/source audit, not a deep reverse-engineering pass.

## 1. Corrected Lobby entry surface

The active event is established by the Client resources:

- `script/eventchannellistinfo.txt`: `2025Atelier,45,47` (catalogue index 45, Event Channel type 47).
- `script/eventchannel/eventchannelppver2data.data`: `ActiveIndex=3`; entry 3 selects the `gui3/2025_Atelier/Lobby/2025_Atelier_` GUI prefix, `HarvestType=386`, `PuzzleKind=37`, `PGNum=87`.
- `script/eventchannel/eventchannelgameroomui.data`: entry 8 selects the 2025 Atelier lobby background and game-room UI, `TeamIndex1=148`, and room kinds 392–400.
- `script/eventchannel/winter2025/atelier_roominfo.txt`: Join controls map to the Atelier room kinds and maps, including `Join_1` → map 5314 / room kind 392 and later entries through room kind 402.

The Lobby resource `gui/lobby/lobby.gui` contains a control named `GoToPark_169` adjacent to the 2025 Atelier Lobby artwork path. This is the relevant visible Atelier entry control found in the serialized Lobby resource. It must not be conflated with the separate `EventChannelBtn` control.

## 2. Native UI routing boundary

- The Client dispatcher at VA `0x141242760` contains a `GoToPark` command-prefix branch. The branch parses the suffix after the underscore and resolves a callback through the UI action registry.
- This confirms the Client has a native `GoToPark` action route for controls such as `GoToPark_169`; it does not, by itself, identify the exact callback target or prove a packet was sent.
- The separate `EventChannelBtn` name-match at VA `0x141242FC5` transitions local Lobby/UI state and calls `0x14164B5B0`. That callee was traced as a local UI mode-label helper, not the Type 47 opener or a network sender.
- The generic `LobbyBtn` → `CTRNetPlayManager::openEventChannel` route remains a separate path. No verified call/data-flow edge connects the Atelier `GoToPark_169` control to that generic EventChannelRenewal opener.

**Correction:** the active 2025 Atelier entry investigation must continue from the `GoToPark_169` / Park route. Do not continue treating `EventChannelBtn`, `openEventChannel`, or the legacy EventChannelRenewal seven-request capture as the proven Type 47 entry path.

## 3. R188607 Server opcode and dispatch gap

The selected R188607 Client opcode manifest contains:

| Raw wire | Client symbol |
|---:|---|
| 296 | `eServer_PARK_ROOM_LIST_REQ` |
| 545 | `eServer_MAKE_PARK_ROOM_REQ` |
| 991 | `eServer_ROOM_LIST_ACK` |
| 1015 | `eServer_ROOM_LIST_REQ` |
| 1437 | `eServer_MAKE_ROOM_REQ` |
| 568 | `eServer_MAKE_ROOM_FAILED_ACK` |

Current Server source already routes the generic forms:

- Raw 1015 → logical 1513 → `GameRoomHandle.Handle_GetRoomList`.
- Raw 1437 → logical 775 → `GameRoomHandle.Handle_CreateGameRoom`.
- The generic room-list serializer uses the existing `ROOM_LIST_ACK` path; room-create failure uses `MAKE_ROOM_FAILED_ACK`.

However, the Park-specific raw values 296 and 545 are absent from the R188607 approved RX mappings and have no dedicated raw interception in `ClientConnection.HandleReceived`. They are not legacy enum values with a matching request case, and neither `PackedAckMap` nor `LobbyUnhandledHandle` implements those raw Park request names. If received, they currently fall through the ordinary unknown/ignored path instead of reaching the existing room handlers.

## 4. Reusable Server foundations

The generic server room code already contains relevant behavior:

- `GameRoomHandle.Handle_GetRoomList` reads a room-kind filter, an additional Int32, page number and count byte, then serializes matching room rows.
- `GameRoomHandle.Handle_CreateGameRoom` uses the shared create-room parser and forwards room settings to RoomServer.
- `GameRoomHandle` defines `ParkRoomKindId=74` and `EventChannelId=61`; the generic create/quick-join logic already recognizes Park and Event Channel room categories.
- The Client Atelier room resource lists room kinds 392–400 (and a final room-kind entry 402). The server's dynamic `RoomKindInfos` and live database availability still need to be checked for those values.

This means there is an existing server foundation to reuse rather than a need to create a parallel room system.

## 5. Implementation gate — do not guess packet contracts

The current evidence proves the Client symbols, the visible GoToPark control, the native GoToPark command-prefix branch, and the missing Server raw routes. It does **not** yet prove that raw 296 and 545 have byte-for-byte identical request bodies to generic raw 1015 and 1437, nor does it fully prove the response sequence expected by the Park callback.

Therefore this audit does not add speculative aliases or ACK serializers. In particular, do not map raw 545 to the generic room-create handler until the Park create body is confirmed; that request can create a room and must not be parsed from an assumption.

## 6. Next bounded work

1. Resolve whether the GoToPark callback emits raw 296 on Atelier entry and raw 545 on Join/create, using the least invasive Client evidence or a redacted packet capture.
2. Compare only those request fields against the already existing generic room handlers.
3. If the bodies match, add explicit R188607-only aliases to the existing handlers and retain raw 991 / 568 generic response serializers. If they differ, add a small dedicated adapter for the proven differences.
4. Verify that R188607 room-kind rows 392–400 (and 402 where used) are present in the live `RoomKindInfos` data and can be routed to a RoomServer.
5. Then build and run the live Lobby → Atelier → room-list → Join path.

## 7. Verification boundary

| Check | Result |
|---|---|
| Exact R188607 Client identity | Verified |
| 2025Atelier catalogue row / Type 47 | Verified |
| PPv2 ActiveIndex 3 selects 2025 Atelier | Verified |
| Atelier Lobby/Gameroom resource and room-kind map | Verified |
| `GoToPark_169` control and Atelier artwork association | Verified in Research Lobby GUI |
| Native GoToPark prefix dispatch branch | Verified; exact callback target unresolved |
| `EventChannelBtn` as Type 47 opener | Not established; its inspected callee is a UI label helper |
| Park raw 296 / 545 Server routes | Missing |
| Park request body / response contract | Not verified |
| Live DB room-kind availability | Not verified |
| Release build / live Client test | Not performed |
| Production Server code or SQL changed | No |

