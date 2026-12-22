# Task90 — R187237 Client ENTER_ROOM_ACK result parser and Server error-code compatibility

## Scope

Trace the exact Client dispatcher cases for raw 1567 (`eServer_ENTER_ROOM_DATA_RECV_BEGIN_ACK`) and raw 1409 (`eServer_ENTER_ROOM_ACK`), then compare them with the current AgentServer and RoomServer serializers. This is a read-only protocol audit; no error-code behavior is changed.

Client binary:
- `trgame_unpacked.exe`
- SHA-256: `caa4328d361ede175652f198a17c5834a78d0f9ae6354213b96580fc1f95922`
- ImageBase: `0x140000000`

## Client dispatcher proof

The Client receive dispatcher is at `0x14064D2D0`. It reads the two-byte opcode, subtracts 2, and indexes the relative jump table at `0x14066D164` (same dispatcher/table method documented in Task55).

Directly read jump-table entries from the PE:

| Raw opcode | Dispatch index | Relative entry value | Case VA |
|---:|---:|---:|---:|
| 1409 | 1407 | `0x6582F0` | `0x1406582F0` |
| 1567 | 1565 | `0x658214` | `0x140658214` |

### Raw 1567 — ENTER_ROOM_DATA_RECV_BEGIN_ACK

Case `0x140658214` performs two state/helper calls:
- `0x14003DAB0` with manager subobject `+0x65A0`;
- `0x1406E6D10` with manager subobject `+0x6548`.

It does not call the packet read helper for a body field in this case. This is consistent with the Server's opcode-only `GameRoom_EnterRoomOK` serializer and Task41's room-entry sequence.

### Raw 1409 — ENTER_ROOM_ACK

Case `0x1406582F0` calls `0x14071DAC0`, the result parser.

At `0x14071DB2B`, the parser reads exactly 4 bytes into the first result value and branches on it:

- **0:** enters the success parser. It reads the structured room-entry result fields and invokes the success-side state callbacks. The successful result is not an opcode-only packet.
- **66 (`0x42`):** enters a dedicated failure branch. It reads four additional Int32 values and calls the Client event interface through vtable slot `+0xAE0` at `0x14071E6C4`.
- **Any other nonzero value:** does not enter that failure callback branch. It logs through the string at VA `0x141C08C40`, which resolves to `eServer_ENTER_ROOM_ACK FAILED : %d`, then continues cleanup/state handling.

Therefore the 4-byte result value is a real control discriminator, and status 66 requires a 16-byte follow-up payload.

## Server comparison

Both current serializers:
- `AgentServer/AgentServer.Packet.Send/GameRoom_EnterRoomError.cs`
- `RoomServer/RoomServer.Packet.Send/GameRoom_EnterRoomError.cs`

write raw/logical `eServer_ENTER_ROOM_ACK` followed by Int32 **67**, while their `errorid`, `roomkindid`, and sequence arguments are ignored (RoomServer also ignores the optional value).

This means the Server's current 67 response takes the Client's generic nonzero logging branch, not the dedicated status-66 failure callback. It does not cause the Client to read the four extra Int32 values.

The current serializer is not silently reinterpreted as status 66. Changing 67 to 66 without adding and proving the four required fields would make the Client consume bytes that the current Server does not send.

## GuildMatch Raw295 implications

The updated Raw295 malformed-frame/password-boundary paths currently send `GameRoom_EnterRoomError(1, 155, last)`, which serializes status 67. This is consistent with the Server's current generic error convention, but it does not prove that the Client displays a dedicated failure notification. No speculative status/body change is made.

The normal RoomServer entry path still emits the opcode-only raw 1567 begin ACK before room/player initialization packets, as documented in Task41.

## Compatibility conclusion

1. Raw 1567 is a bodyless room-entry begin/state notification in this Client build.
2. Raw 1409 starts with an Int32 result.
3. Status 66 is the only explicitly identified failure-callback discriminator in this parser, and it requires four extra Int32 values.
4. Current Server status 67 follows a different generic-log path. The code's constructor arguments are not reflected in the emitted status/body.
5. Do not change the Server to status 66 until the semantic meaning and exact values of its four trailing Int32 fields are established from a known Client/Server trace or a matching legacy protocol implementation.

## Remaining work

- Identify the four status-66 fields from an actual server capture or authoritative protocol implementation.
- Trace whether generic status 67 is intentionally used by this client/server family or is an inherited compatibility defect.
- Trace the Client success parser's room-kind/room-session fields far enough to compare them with the Server's `GameRoom_SendRoomInfo` body.
- Continue the Raw295 second-Int32 provenance investigation separately.

## Verification boundary

- Client dispatcher jump-table entries and the result parser were inspected directly from the uploaded PE using `objdump` and direct relative-table reads.
- Current Server serializers and Task41 response-order report were fetched from the branch.
- No production source behavior changed.
- No C# build, full Node acceptance suite, or live Client test is claimed.
