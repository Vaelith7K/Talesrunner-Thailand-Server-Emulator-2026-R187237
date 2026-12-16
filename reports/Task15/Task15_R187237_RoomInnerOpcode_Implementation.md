# R187237 Room Inner and Outer Opcode Compatibility — Implementation Pass 2

**Branch:** `work/r187237-room-inner-opcode-compat`  
**Base:** `main` at `5aae05f89df7f282dc05bdb132904bc7de225a94`  
**Profile:** R187237 only; the legacy RoomServer handlers and body serializers remain in place.

## Evidence and mapping census

The source `RoomServer/RoomServer.Structuring.Opcode/RoomOpcodes.cs` contains 264 declared `eRoom_*` members. Exact symbol matching against `tools/trgame_client_opcodes.tsv` found 257 unique name/value pairs. The matched set has no duplicate legacy values and no duplicate R187237 wire values in either direction. Seven legacy members have no exact symbol in the client TSV; they are `eRoom_SURVIVAL_RANDOM_GAMEOVER_NOTIFY`, `eRoom_EnterEvent`, `eRoom_GetBox`, `eRoom_GetBox2`, `eRoom_GiveUP`, `eRoom_UserGetItemInfo`, and `eRoom_RX_1824`. No guessed aliases were added. The TSV also has 297 client-only `eRoom_*` symbols without a legacy name match; 20 of their wire numbers collide with unrelated legacy enum values. The exact 20 collisions are recorded in `reports/Task15/evidence/R187237_RoomUnknownWireLegacyCollision.tsv`. Therefore RX now drops and logs any inner opcode absent from the approved exact-name map instead of letting it fall through to a potentially wrong legacy handler.

The generated translator contains separate directions:
- RX: R187237 client wire opcode → legacy RoomOpcodes value.
- TX: legacy RoomOpcodes value → R187237 client wire opcode.

## Runtime integration

1. `RoomServer.AgentServer.Handle_RoomPacket` translates only the leading inner-room ushort before legacy handler dispatch. The packet body and all following fields remain byte-for-byte unchanged.
2. `NetPacket.WriteRoomOpcode` marks a serializer output as an inner-room packet. The RoomServer translates the leading opcode and tags the inter-process byte array with the private `RMI1` envelope.
3. Raw byte-array room broadcasts forwarded through `Account.SendAsync(byte[])` also receive TX translation and the same envelope. Unknown legacy TX values are logged and passed through unchanged rather than guessed.
4. AgentServer's `ClientConnection` recognizes `RMI1`, removes the envelope, and sends the payload through the normal encryption/framing path while bypassing the outer eServer TX resolver. This prevents an inner room opcode from being accidentally translated as an outer opcode.
5. RoomServer's project file explicitly includes the generated translator source.

All direct `RoomOpcodes.eRoom_*` writes found in the 233-file `RoomServer.Packet.Send` directory were updated to call `WriteRoomOpcode`, including room ready, room option ACKs, room state/chat, map and item actions, loading/start/game-state responses, guild-match, farm, bomb/bonus, wedding, and room-user notifications. This statement is scoped to direct room-opcode writes in that directory; it does not assert that every packet elsewhere in the full solution has been audited. Outer eServer packets such as enter-room and new-room-user packets remain on the existing outer TX path. The outer room-control opcode layer was then audited against the same R187237 opcode table. The following exact-name pairs were added to the existing gated approval manifest (RX values are raw → logical; TX values are logical → raw):
- RX: MAKE_ROOM_REQ 448 → 775; ENTER_ROOM_REQ 963 → 1869; ROOM_LIST_REQ 1113 → 1513; QUEST_REMOVE_REQ 970 → 939.
- TX: ROOM_LIST_ACK 436 → 732; ENTER_ROOM_ACK 91 → 1409; ENTER_ROOM_DATA_RECV_BEGIN_ACK 1968 → 1567; NEW_ROOM_USER_ACK 1936 → 605; LEAVE_ROOM_ACK 1870 → 1553; KICK_PLAYER_ACK 1258 → 1462; LEAVE_ROOM_TO_ME_ACK 723 → 1715; FARM_ACK 1958 → 1211 (capture-confirmed S→C).

These values were cross-checked against the named entries in `R187237OpcodeTable.cs`. The complete approval/withholding matrix is recorded in `reports/Task15/evidence/R187237_OuterRoomOpcodeMapping.tsv`. The TX resolver has a deliberate chain guard. `MAKE_ROOM_FAILED_ACK` (logical 732 → wire 694) is therefore intentionally not enabled together with `ROOM_LIST_ACK` (logical 436 → wire 732): the latter wire value is also the former logical key, which the flat resolver rejects as a possible double-translation chain. This error-response path remains unresolved pending a context-aware TX design; no chain guard was removed. The serializer `GameRoom_KickPlayer` emits `eServer_KICK_PLAYER_REQ`; its direction/body pairing remains unapproved because the captured raw 363 evidence conflicts with the presumed kick-request interpretation. The legacy `eServer_PackedRoomWrap` enum value is 970, but R187237 wire 970 is explicitly `eServer_QUEST_REMOVE_REQ`; RX 970 → 939 is now approved so that request cannot fall into the legacy PackedRoomWrap handler. The legacy `eServer_RoomControl` value is 1211, while R187237 wire 1211 is `eServer_FARM_ACK`; the available capture is S→C, so only the TX mapping 1958 → 1211 is approved. No RX alias for RoomControl is inferred. Wire 1040 is `eServer_RESETTABLE_COMPETITION_EVENT_PARTY_USER_INFO_REQ`, not a verified Room wrapper. Neither legacy wrapper has an exact matching name in the Client TSV, so their actual R187237 outer transport opcode remains unknown and must be established from a live C→S capture.

A full pass over all 233 files in `RoomServer/RoomServer.Packet.Send` found 33 additional direct `RoomOpcodes.eRoom_*` writes that the first pass had missed. All 33 were changed to `WriteRoomOpcode`, so they now use the same inner TX boundary (including farm, guild-match, bomb/bonus, wedding, team status, player-item, and room-user notifications). The dynamic `GameRoom_RoomOptionAck` overloads were fixed separately. The two farm-craft packet serializers use the legacy enum member `RoomOpcodes.eServer_FARM_CRAFT_PROTOCOL`, whose client TSV entry is an identity outer `eServer` opcode (2166); they intentionally remain on the outer TX path and are not marked as room-inner packets.

All three overloads of `GameRoom_RoomOptionAck` now mark their leading dynamic opcode with `WriteRoomOpcode`; no overload writes the inner opcode directly with `ns.WriteOP`.

**Runtime configuration:** `Form1.ReadSettings` sets RX/TX translation to false when the corresponding key is absent. The active AgentServer `settings.ini` must contain `EnableRxTranslation = true` and `EnableTxTranslation = true` under `[Server]` for these approved pairs to take effect. Do not enable `EnableBroadSystemMappings` as a workaround.


## Verification status

- Mapping census: **passed** — 257 exact unique pairs, zero directional collisions.
- Integration source review: **completed** for the RX dispatch boundary, TX send boundary, marker bypass, and project inclusion.
- Static compile review: found and fixed one obvious compile-time issue in `Account.TranslateRoomInnerTx` (it logs instance `UserNum`/`Session`, so the helper must be an instance method rather than static).
- Build: **not verified**. A Windows GitHub Actions workflow was added for the modified RoomServer and AgentServer projects. The workflow run was created and retried; the latest attempt failed before assigning a runner (`runner_id=0`, no steps executed, no job logs). This is an infrastructure/runner-start failure, not a compiler result; the source has not yet been built. The workflow now runs on pull requests to `main` or manual dispatch rather than every branch commit. No claim of build success is made.
- Runtime: **not yet tested** against the R187237 client.

## Remaining acceptance checks

Before merging to `main`, build the full solution on the Windows build host, then test a two-client session through create room, enter room, room info/player info, Ready/Unready, room option changes, map change, start-loading, and leave room. Capture both raw client wire values and translated legacy values. Capture the actual R187237 C→S outer opcode/body used to carry room-inner packets; do not guess an alias for legacy `eServer_PackedRoomWrap` or `eServer_RoomControl`. Resolve the withheld create-room failure and kick-request TX pairs only after their exact direction/body is proven. The serializer audit currently covers direct room-opcode writes in `RoomServer/RoomServer.Packet.Send`; other packet directories still need a targeted check.
