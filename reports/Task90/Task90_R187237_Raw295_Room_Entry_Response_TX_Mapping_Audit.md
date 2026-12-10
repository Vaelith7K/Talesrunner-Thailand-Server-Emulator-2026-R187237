# Task90 — R187237 Raw295 room-entry response wire mapping audit

## Scope

Continue Task88/89 by checking whether the existing RoomServer enter-room success and error serializers reach the expected R187237 outer wire opcodes through the actual AgentServer TX boundary. This is a source-level compatibility audit; it does not claim Client-side packet acceptance.

## Findings

### Success response

- `RoomServer/RoomServer.Packet.Send/GameRoom_EnterRoomOK.cs` writes logical opcode `eServer_ENTER_ROOM_DATA_RECV_BEGIN_ACK`.
- The legacy AgentServer/RoomServer enum defines this logical value as 1968.
- The R187237 CSV declares raw wire opcode 1567 for this symbol.
- `R187237OpcodeTable.Entry` stores constructor arguments as `(RawWire, Logical)`, and `ApprovedTxEntries` contains the runtime pair logical 1968 -> raw 1567.
- `AgentServer/AgentServer.Structuring.Opcode/OpcodeTxResolver.cs` defines TX as a single logical-to-raw lookup.
- `AgentServer/AgentServer.Network.Connection/ClientConnection.cs` applies `Profile.Tx.Resolve` in `EncryptPacket` before encryption/framing for ordinary outer `SendAsync`.

Therefore the existing EnterRoomOK serializer is wired to emit R187237 raw outer opcode 1567 when TX translation is enabled on the connection profile.

### Error response

- `RoomServer/RoomServer.Packet.Send/GameRoom_EnterRoomError.cs` writes logical opcode `eServer_ENTER_ROOM_ACK`.
- The legacy AgentServer/RoomServer enum defines this logical value as 91.
- The R187237 CSV declares raw wire opcode 1409 for this symbol.
- The approved TX table contains logical 91 -> raw 1409.
- The same AgentServer TX boundary performs the single translation before encryption/framing.

Therefore the existing EnterRoomError serializer is wired to emit R187237 raw outer opcode 1409 when TX translation is enabled.

### Important boundary

The serializer's `ns.WriteOP` value is the logical opcode. The approved TX manifest stores logical-to-raw pairs; it is not a raw-to-logical table. The current source path is consistent:
- logical 1968 -> raw 1567 (success);
- logical 91 -> raw 1409 (error).

The room-entry response mapping itself is already represented in the approved TX boundary. `Conf.EnableTxTranslation` defaults to true, and each ClientConnection snapshots that setting in `ProtocolProfile.Create`. Do not add a second translation, rewrite these serializers to raw values, or route them through `SendAsyncRaw`; doing so would bypass or double-apply the existing boundary policy.

Task41's historical trace summary lists 1968 and 91 as observed outer response values. Those are the legacy logical serializer opcodes, not the R187237 CSV wire values for these two symbols. That older trace must not be treated as proof of the post-TX bytes; a fresh decrypted capture should show 1567 and 1409 if the active connection profile has TX enabled.

## Combined Raw295 request/response path

1. Client raw wire 295 is intercepted before the legacy logical switch.
2. AgentServer validates the minimum frame and password boundary, resolves the second Int32 as a room session, and forwards the request to RoomServer.
3. RoomServer executes the ordinary `NormalRoom.EnterRoom` validation and state transition.
4. Success submits `GameRoom_EnterRoomOK` (logical 1968 -> raw 1567), followed by room/player information.
5. Failure submits `GameRoom_EnterRoomError` (logical 91 -> raw 1409).

The request's trailing PartyID remains unconsumed and its semantics remain unknown. The response-chain source mapping does not prove that the Client accepts the body or that PartyID validation is unnecessary.

## Implementation decision

No production source or serializer changes are required by this audit. Keep the existing approved TX mappings and single egress translation. Keep ACK1991 and raw 1469 fail-closed, and do not infer a PartyID rule from the generic room-entry response.

## Validation limits

Static cross-file source inspection only. No C# build, acceptance-suite execution, fresh packet capture, or live R187237 Client test is claimed.
