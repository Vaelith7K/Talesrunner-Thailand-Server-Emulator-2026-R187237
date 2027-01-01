# Task 41 — R187237 GuildMatch Room-Entry Send-Order Audit

**Repository:** `Vaelith7K/Talesrunner-Thailand-Server-Emulator-2026-R187237`  
**Branch:** `work/r187237-room-inner-opcode-compat`  
**Scope:** Read-only audit of the ACK 646 → RoomServer create request → room-entry response sequence, including the GuildMatch-specific party-info gate.

## Findings

### 1. ACK 646 is queued before the RoomServer create request

In `GuildMatchR187237Handle.Handle_GetGuildInfoRequest`, the server calls `client.SendAsyncRaw(new GuildMatchGetGuildInfoAck(...))`. Only when that call returns `true` does it call `TryCreateWaitingRoom`, which submits `RM_SendPlayerInfo` through `ServerStatus.ToRoomServer`.

`SendAsyncRaw` serializes the packet, encrypts it without the legacy outer TX translation, and tells the client socket actor to write it. It returns after the actor message is queued, not after TCP delivery or client acceptance. Therefore the code establishes submission order at the call site, not a delivery/acceptance guarantee.

### 2. RoomServer creates and sends the normal room-entry chain

The existing `RM_SendPlayerInfo` packet uses `RM_CreateRoom_REQ` and carries the requested room kind, name, password, map, and user data to RoomServer.

For RoomKind 79, `RoomServer.Packet.GameRoomHandle.Handle_CreateGameRoom` constructs the room and submits the established sequence:
1. `GameRoom_GoodsInfo`
2. `GameRoom_EnterRoomOK`
3. `GameRoom_SendRoomInfo`
4. `GameRoom_SendPlayerInfo`
5. `GameRoom_GetRoomMaster`
6. `GameRoom_UnknownResponse`
7. `GameRoom_ChangeMap_FF0906`
8. GuildMatch party-info `GameRoom_GuildMatchRoomInfo`, when its guard succeeds.

This order matches the observed room-entry response family. The supplied trace additionally records raw outer responses 1968, 91, 1936, and 1272, plus inner responses 785, 823, 395, and 669.

### 3. GuildMatch party-info guard is satisfied on the RoomServer-side account

The RoomServer `NormalRoom` constructor handles RoomKind 79 by:
- copying `User.GuildInfo` into the room;
- allocating a `GuildMatchRoomID`;
- assigning that value to the RoomServer-side `User.CurrentGuildMatchRoomId`;
- queuing `UserEnterRoomOK` to the AgentServer actor before subsequent room-inner packets.

The later room-entry guard checks that guild identity, room name, and nickname are present, and that `Rooms.GetRoomForGuild(User.CurrentGuildMatchRoomId)` resolves to the newly created room. The RoomServer-side value is assigned before this check. The runtime trace's raw 669 party-info response is consistent with this guard having succeeded.

The AgentServer's separate `Account.CurrentGuildMatchRoomId` is not populated by the `UserEnterRoomOK` message, but that fact does not invalidate this specific guard: it executes against the RoomServer-side account, where the field is assigned by the RoomServer `NormalRoom` constructor.

### 4. Actor ordering and delivery boundary

RoomServer explicitly tells the AgentServer actor `UserEnterRoomOK` before sending the room-inner party-info packet. The AgentServer `ClientConnection` actor handles `UserEnterRoomOK` by updating `CurrentRoomId` and `InGame`. The code comment documents that same-sender mailbox ordering is relied upon before forwarding the first GuildMatch room-inner packet.

All socket-send diagnostics in this path mean the write was submitted to the socket actor. They do not prove that the remote client received, parsed, or accepted the bytes. The supplied trace proves that the server generated and submitted the identified frames, but not the client callback outcome.

## Conclusion

No new server-side send-order or RoomKind 79 party-info guard defect is established by this audit. The source path is internally consistent with the observed outgoing sequence. The remaining evidence gap is client-side: recover the actual R187237 receive callback behavior for ACK 646 and the room-entry packets, including field reads and state/UI transition conditions.

No source behavior, opcode mapping, packet body, or serializer was changed in this task.

## Validation boundary

This is a source-level audit of the current branch and the previously supplied runtime trace. It is not a C# build, a Node test execution, a packet-delivery acknowledgement, or proof that the client accepted the GuildMatch state. GitHub Actions runner startup remains unavailable in the previously observed runs (`runner_id=0`, no steps started).
