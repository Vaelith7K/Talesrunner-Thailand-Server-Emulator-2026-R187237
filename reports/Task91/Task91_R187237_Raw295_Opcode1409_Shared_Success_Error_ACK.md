# Task91 — R187237 Raw295 room-entry opcode 1409 is a shared success/error ACK

## Scope

Revisit Task90's classification of logical opcode 91 / R187237 raw wire 1409 using the actual RoomServer serializers, the successful room-entry send order, and the user's December 9 decrypted protocol trace. This is a source-and-capture reconciliation; it does not claim Client-side parser acceptance.

## Executive findings

1. The TX mapping itself remains correct: logical 1968 -> raw 1567 and logical 91 -> raw 1409.
2. Task90's description of logical 91 / raw 1409 as an **error-only response** was incorrect.
3. Logical opcode 91 is shared by two distinct serializers:
   - Successful room information: `GameRoom_SendRoomInfo` writes `eServer_ENTER_ROOM_ACK`, then a multi-field body beginning with Int32 0 and the room's RoomKindID.
   - Entry error: `GameRoom_EnterRoomError` writes the same opcode, then the four-byte Int32 value 67. Its constructor's error ID and room-kind arguments are currently unused.
4. The successful `NormalRoom.EnterRoom` path queues `GameRoom_EnterRoomOK` (logical 1968) and then `GameRoom_SendRoomInfo` (logical 91). Therefore a successful room entry is expected to emit raw 1567 followed by raw 1409, before later room/player state packets.
5. The user's December 9 capture records exactly that outbound pair: raw 1567/logical 1968 with a 2-byte frame and empty body, followed by raw 1409/logical 91 with a 65-byte frame and 62-byte body. The long 1409 body is consistent with `GameRoom_SendRoomInfo`, not the four-byte Int32 `GameRoom_EnterRoomError` body.
6. No production serializer or TX mapping change is required. Keep the one logical-to-raw TX boundary and distinguish the two logical-91 body variants by their packet body/context.

## 1. Source serializer comparison

### Successful room information — `GameRoom_SendRoomInfo.cs`

The serializer writes:
- logical opcode `eServer_ENTER_ROOM_ACK` (91);
- Int32 status/value 0;
- Int32 RoomKindID;
- room name and password fields;
- player capacity, room ID, room position, map and room options;
- timing/weight fields and conditional trailing count.

This is a multi-field room-state packet.

### Entry error — `GameRoom_EnterRoomError.cs`

The serializer writes:
- the same logical opcode `eServer_ENTER_ROOM_ACK` (91);
- four-byte Int32 constant 67.

The constructor's `errorid`, `roomkindid`, `last`, and optional `value` do not alter the serialized body in the current source. It is therefore not valid to classify every packet with logical 91 as an error.

## 2. Error body width proof

`GameRoom_EnterRoomError` calls `ns.Write(67)` with an integer literal. `PacketWriter` overload resolution selects `Write(int)`, whose implementation writes four bytes. The RoomServer `NetPacket` constructs its writer with `LittleEndian: true`, so the emitted status is Int32 67 (`43 00 00 00`). This matches the Client parser's four-byte result read and the generic nonzero status branch described in Task90.

## 3. Successful room-entry order

In `NormalRoom.EnterRoom`, after the room-entry checks pass, the Server:
1. sends `GameRoom_EnterRoomOK` (logical 1968);
2. sends `GameRoom_SendRoomInfo` (logical 91);
3. continues with player information and the rest of the room state.

When the room-entry checks fail, the error branch sends `GameRoom_EnterRoomError` (logical 91) instead.

Thus the same opcode is used on both paths, with different body shapes and send contexts.

## 4. Capture reconciliation

The user's December 9 `guildmatch_r187237_trace.tsv` excerpts contain successful room-entry response pairs on multiple connection IDs. One representative sequence records:

| Direction | Raw wire | Logical | Frame length | Body length |
|---|---:|---:|---:|---:|
| S->C | 1567 | 1968 | 2 | 0 |
| S->C | 1409 | 91 | 65 | 62 |

This is the exact wire mapping expected from the configured TX resolver. The 1409 packet's 62-byte body is materially different from the four-byte Int32 body emitted by `GameRoom_EnterRoomError`, and matches the successful `GameRoom_SendRoomInfo` path.

This capture proves the Server emitted the expected raw outer opcodes and the long room-info body. It does **not** prove that the Client's receive callback fully accepted every field or that the room UI reached a playable state.

## 5. Correction to Task90

Task90's TX-direction conclusion and pair direction remain valid:
- logical 1968 -> raw 1567;
- logical 91 -> raw 1409.

The following Task90 label is superseded:
- Incorrect: logical 91 / raw 1409 is the room-entry error response.
- Correct: logical 91 / raw 1409 is the shared `ENTER_ROOM_ACK` opcode. On success it carries `GameRoom_SendRoomInfo`; on failure it carries the four-byte Int32 status body from `GameRoom_EnterRoomError`.

Do not rename the enum or split the opcode mapping. The wire opcode is shared by the two body variants.

## 6. Implementation decision

- No production code change.
- Preserve the existing approved TX pair and the single `Profile.Tx.Resolve` egress translation.
- Keep ACK1991 and raw 1469 fail-closed.
- Future Client receive-side analysis must compare both logical-91 body variants and their call contexts; do not use opcode 1409 alone as an error indicator.

## Verification limits

- Read the exact RoomServer serializers `GameRoom_EnterRoomOK`, `GameRoom_SendRoomInfo`, and `GameRoom_EnterRoomError`.
- Read the successful `NormalRoom.EnterRoom` send order and the error branch.
- Re-read the user's December 9 trace excerpts showing raw 1567 and raw 1409 with their frame/body lengths.
- No C# build, full acceptance-suite execution, or new live Client test is claimed.
