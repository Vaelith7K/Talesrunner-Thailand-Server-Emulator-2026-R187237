# Task82 — ACK1991 success → MAKE_ROOM_REQ and removal of premature 1642 room creation

## Scope

Trace the Client continuation after ACK1991 and verify whether it sends a separate room-creation request. Compare that Client sequence with the Server's current GET_GUILD_INFO handler and MAKE_ROOM handler, then align the Server room lifecycle with the observed Client request order.

## Executive findings

1. Client ACK1991 success callback 0x141523A70 validates the manager's 64-bit PartyID slot at +0x9450 (not the global -1 sentinel and greater than zero), then calls helper 0x140697620.
2. Helper 0x140697620 calls serializer 0x141866F10. That serializer writes UInt16 opcode 0x01C0 = raw 448, which the R187237 manifest names eServer_MAKE_ROOM_REQ.
3. The R187237 RX profile maps raw 448 to legacy logical 775, and ClientConnection dispatches logical eServer_MAKE_ROOM_REQ to GameRoomHandle.Handle_CreateGameRoom.
4. The Client's MakeRoom body helper is 0x141867AD0. It serializes the room settings structure after the four leading Int32 fields and three distinct length-prefixed strings; the Server parser reads the same field groups. The old comment naming 0x14189B430 as the writer was wrong and has been corrected to 0x141866F10 / 0x141867AD0.

The ACK1991 continuation separately passes the saved Raw80 request value 79 into config lookup helper 0x140ca8300 and the saved condition key 81 into 0x140ca7d60. These are not passed directly as the serialized RoomKindID field: the MakeRoom helper serializes a separate settings descriptor at manager subobject +0x5608. This task proves the post-ACK MAKE_ROOM_REQ, but does not claim the exact RoomKindID value inside that descriptor is 79 without a direct field-value trace or capture. The Server's pending guard applies when the parsed MAKE_ROOM_REQ RoomKindID is 79.
5. This makes room creation a Client-originated step after ACK1991 success. The earlier Server behavior that created RoomKind79 immediately after GET_GUILD_INFO raw1642 was premature and conflicted with the Client sequence: the later MAKE_ROOM_REQ would reach GameRoomHandle after the account was already InGame, and the handler's existing guard would return without creating the requested room.
6. Removed the TryCreateWaitingRoom side effect from Handle_GetGuildInfoRequest. Raw1642 now performs the guild-info handshake and sends ACK646 only.
7. Moved GuildMatchWaitingRoomCreatePending to the actual RoomKind79 MAKE_ROOM_REQ path, immediately before forwarding RM_SendPlayerInfo to RoomServer. Duplicate in-flight RoomKind79 MAKE_ROOM requests are suppressed.
8. Pending state is cleared on UserEnterRoomOK, UserLeaveRoomOK, synchronous RoomServer-forward exception, and the RoomServer MAKE_ROOM_FAILED_ACK.
9. ACK1991 remains withheld. This task proves the post-ACK room-create request, but it does not prove the exact 64-bit ACK1991 value. The composite (1UL << 32) | GuildMatchRoomID remains a candidate, not an approved response.

## 1. Client ACK1991 success continuation

Client success callback: 0x141523A70.

The callback:

- reads the shared Network Manager qword at +0x9450;
- rejects the global sentinel at 0x14274B328 and values <= 0;
- checks the pending GuildMatch subobject state and saved request context;
- after its success conditions, calls 0x140697620.

The qword is therefore a required positive identity/state value for this success path. In this immediate continuation, the callback uses it as a validity gate; the MakeRoom serializer is fed from a separate room-settings descriptor and saved context arguments. Do not claim the qword itself is directly copied into the MAKE_ROOM_REQ body from this call path.

## 2. The callback's next request is raw448 MAKE_ROOM_REQ

Helper 0x140697620 calls 0x1406976C0, which prepares the room-settings descriptor and calls serializer 0x141866F10.

At 0x141867046 the serializer writes:

- UInt16 0x01C0 = decimal 448.

It then delegates the room-settings body to helper 0x141867AD0.

Independent opcode-manifest cross-check:

- 448,eServer_MAKE_ROOM_REQ

Independent RX-profile cross-check:

- raw 448 → logical 775.

ClientConnection dispatch:

- case Opcodes.eServer_MAKE_ROOM_REQ
- GameRoomHandle.Handle_CreateGameRoom(this, packetReader, b)

Thus the ACK1991 success path is followed by a distinct Client MAKE_ROOM_REQ packet.

## 3. Client MakeRoom body and Server parser

Client body helper 0x141867AD0 writes the settings fields in groups:

1. Four Int32 values.
2. Three distinct length-prefixed strings.
3. Room-kind/options Int32 and byte fields, with conditional trailing data for selected room-kind ranges.

The Server's GameRoomHandle.ReadCreateRoomRequest parser:

1. Requires the four-Int32 header.
2. Skips the first three Int32 fields.
3. Reads MapNum from the fourth Int32.
4. Reads three strings separately: room name, auxiliary string, password.
5. Reads RoomKindID and the remaining options.

This matches the observed field grouping. The auxiliary string remains a separate field even when empty.

The parser comment previously cited 0x14189B430 as the current Client writer. Disassembly of that address showed unrelated object/COM code. The comment now correctly identifies 0x141866F10 as the MAKE_ROOM_REQ writer and 0x141867AD0 as its body helper.

## 4. Why GET_GUILD_INFO must not create the room

Client GuildMatch Lobby flow recovered in Task79:

- CTRGuildMatchLobbyUI::showDialog sends raw1642 GET_GUILD_INFO_REQ.
- The same dialog registers JoinBtn1 to the Raw80 sender callback.
- Raw80 success is completed by ACK1991.
- ACK1991 success then sends raw448 MAKE_ROOM_REQ.

Server GameRoomHandle.Handle_CreateGameRoom already begins by refusing to create a room if the account is already InGame or has a nonzero CurrentRoomId.

The previous Handle_GetGuildInfoRequest implementation called TryCreateWaitingRoom immediately after queuing ACK646. That caused this invalid sequence:

1. Server receives GET_GUILD_INFO.
2. Server creates RoomKind79 and marks account InGame.
3. Client later completes Raw80/ACK1991 and sends MAKE_ROOM_REQ.
4. Existing MAKE_ROOM handler sees account already InGame and returns.

This is a concrete conflict between the speculative 1642 side effect and the Client's observed post-ACK1991 MAKE_ROOM request.

## 5. Server changes

### GuildMatchR187237Handle.cs

- Removed TryCreateWaitingRoom invocation from Handle_GetGuildInfoRequest.
- Removed the TryCreateWaitingRoom helper and its independent RM_SendPlayerInfo room creation.
- Added event 1642_INFO_ACK_ONLY with reason roomCreation=deferred_to_client_make_room_req_after_ack1991.
- ACK646 remains the response to GET_GUILD_INFO.
- Raw80 still parses exactly four bytes and ACK1991 remains withheld.

### GameRoomHandle.cs

- For RoomKind79, sets GuildMatchWaitingRoomCreatePending under GuildMatchWaitingRoomLock immediately before the RoomServer forward.
- Suppresses duplicate in-flight RoomKind79 MAKE_ROOM requests.
- Forwards the actual Client-originated MAKE_ROOM_REQ through the existing RM_SendPlayerInfo pipeline.
- On synchronous forwarding exception, clears pending and sends GameRoom_CreateRoomError.
- Preserves the existing GuildInfo validation, guild-name room name, and empty password behavior.

### ClientConnection.cs

- Clears pending on UserEnterRoomOK and UserLeaveRoomOK.
- Clears pending when the RoomServer MAKE_ROOM_FAILED_ACK arrives as a byte[] actor message (RoomServer Account.SendAsync forwards packet bytes to the ClientConnection actor); a NetPacket receive fallback also clears it.
- Mirrors CurrentGuildMatchRoomId from the room mirror on UserEnterRoomOK when available.

### RoomServerHandle.cs

- Continues synchronizing CurrentGuildMatchRoomId onto matching online AgentServer accounts when the room-list mirror arrives, covering the opposite actor ordering.

## 6. PartyID boundary remains fail-closed

Task70 and Task73 still establish:

- MyPartyInfo writes its 64-bit value into Network Manager +0x9450.
- ACK1991 parser writes its 8-byte value into the same slot.
- ACK1991 success requires a positive, non-sentinel value and the pending Raw80 operation.
- MyPartyInfo's server body candidate is derived from GuildMatchRoomID and high DWORD 1.

Task81 now ensures AgentServer Account.CurrentGuildMatchRoomId can be populated regardless of whether UserEnterRoomOK or the room-list mirror is processed first.

The RoomServer allocates GuildMatchRoomID in the NormalRoom constructor only after it receives the subsequent MAKE_ROOM_REQ. The ACK1991 success callback therefore needs a positive +0x9450 value before this newly requested room has been created. Unless a separate preallocation path exists, the new room's GuildMatchRoomID cannot be the ACK1991 value. No such preallocation path was found in the current Server pipeline.

The Client success callback's use of +0x9450 as a validity gate does not by itself prove that ACK1991 must return the later MyPartyInfo room-derived value. The composite candidate is therefore MyPartyInfo-only and remains diagnostic; it is not an approved ACK1991 source. No ACK1991 serializer or response was added.

## 7. Superseded reports

- Task79 documented the prior Server-side TryCreateWaitingRoom side effect as a policy not required by the Client contract. Task82 now confirms that the Client has a distinct MAKE_ROOM_REQ after ACK1991 and removes that side effect.
- Task80 documented the asynchronous race created by that prior 1642-triggered room creation. Its actor-order analysis remains valid for the general RoomServer pipeline, but its statement that GET_GUILD_INFO currently starts room creation is historical and superseded by this task.
- Task81's AgentServer CurrentGuildMatchRoomId mirror synchronization remains current and is retained.

## 8. Verification and limits

- Re-disassembled ACK1991 callback 0x141523A70, helper 0x140697620 / 0x1406976C0, serializer 0x141866F10, and body helper 0x141867AD0.
- Cross-checked raw448 name against the R187237 opcode manifest and RX profile mapping to logical 775.
- Re-read ClientConnection dispatch and GameRoomHandle's MAKE_ROOM parser/forwarding path.
- Updated the guild-info handshake acceptance test to assert no room creation on raw1642 and actual RoomKind79 creation on raw448.
- Added pending-state guards and failure/entry/leave cleanup. The asynchronous RoomServer error path is checked before outer TX translation in ClientConnection's byte[] receive handler.
- Static source consistency checks are performed separately. No C# build, full Node acceptance suite, live Client test, or successful GitHub Actions run is claimed.
