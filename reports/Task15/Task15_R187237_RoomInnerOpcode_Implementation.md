# R187237 Room Inner Opcode Compatibility — Implementation Pass 1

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

The primary room-control response serializers and a reviewed subset of room/game-mode serializers were updated to call `WriteRoomOpcode`, including room ready, room option ACKs, room state/chat, map and item actions, loading/start/game-state responses, guild-match responses, and several game-mode notifications. This is not yet a claim that every serializer in the full RoomServer project has been converted. Outer eServer packets such as enter-room and new-room-user packets remain on the existing outer TX path. The separate outer eServer room-entry opcode/body compatibility questions are not solved by this inner-opcode change.

## Verification status

- Mapping census: **passed** — 257 exact unique pairs, zero directional collisions.
- Integration source review: **completed** for the RX dispatch boundary, TX send boundary, marker bypass, and project inclusion.
- Build: **not verified**. A Windows GitHub Actions workflow was added for the modified RoomServer and AgentServer projects. The workflow run was created and retried, but GitHub marked the job failed before assigning a runner (`runner_id=0`, no steps executed, no job logs). This is an infrastructure/runner-start failure, not a compiler result; the source has not yet been built. No claim of build success is made.
- Runtime: **not yet tested** against the R187237 client.

## Remaining acceptance checks

Before merging to `main`, build the full solution on the Windows build host, then test a two-client session through create room, enter room, room info/player info, Ready/Unready, room option changes, map change, start-loading, and leave room. Capture both raw client wire values and translated legacy values. If any room serializer outside the currently updated paths is found still emitting a legacy inner opcode, convert that serializer to `WriteRoomOpcode` before merge.
