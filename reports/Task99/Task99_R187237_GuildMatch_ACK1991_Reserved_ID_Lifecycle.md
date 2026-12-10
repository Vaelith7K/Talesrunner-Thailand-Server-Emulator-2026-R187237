# Task99 — R187237 GuildMatch ACK1991 reserved-ID lifecycle

**Branch:** `work/r187237-room-inner-opcode-compat`  
**Scope:** Implement a pre-room GuildMatch PartyID reservation that is reused by the later RoomKind79 waiting room.  
**Client evidence:** Tasks70, 77, 79, 82, 83, 85, and 86.  
**Validation:** Source-contract review only; no successful C# build, Node acceptance execution, or live Client test is claimed.

## Why this change was needed

The Client's ACK1991 parser and MyPartyInfo parser both write an Int64 to Network Manager `+0x9450` (Task70). The MyPartyInfo serializer later publishes:

```
(1UL << 32) | (uint)room.GuildMatchRoomID
```

However, Task82 proves that ACK1991 success precedes the Client's raw448 MAKE_ROOM_REQ, and Task83 establishes that the new RoomKind79 room does not yet exist when ACK1991 is needed. Returning the AgentServer's old static `Rooms.GuildMatchRoomID = 1` was therefore not a valid lifecycle: it was neither a per-request reservation nor guaranteed to equal the room ID allocated later by RoomServer.

The request boundary is now sufficiently identified: Task79 binds JoinBtn1 to Raw80, Task77/74 establish its Int32 body, and Task85 traces request value 79 into the serialized RoomKind79 field of MAKE_ROOM_REQ.

## Implemented lifecycle

1. AgentServer allocates the low DWORD from a namespace partitioned by the RoomServer-assigned AgentID, plus a process-local atomic 20-bit sequence. Room-list mirrors are still observed for diagnostics and consistency checks.
2. A valid Raw80 JoinBtn1 request (body Int32=79) reserves one positive Int32 in `Account.PendingGuildMatchRoomID`.
3. The existing logical opcode 706 serializer emits ACK1991 with two Int32 values: the reserved low DWORD and high DWORD 1. The existing TX table maps logical 706 to raw 1991.
4. Duplicate Raw80 requests reuse the account's existing reservation instead of allocating a second ID.
   - Reservation and handshake consumption are now protected by `GuildMatchWaitingRoomLock`, so concurrent Raw80 callbacks for one account cannot allocate competing IDs.
5. The Client's subsequent MAKE_ROOM_REQ is accepted for RoomKind79 only if the account has a positive reservation.
6. AgentServer appends the reserved Int32 to its internal RM_CreateRoom_REQ message, immediately before the sequence byte. This is an AgentServer-to-RoomServer protocol extension; it does not alter the Client's MAKE_ROOM_REQ body.
7. RoomServer reads the reservation, stores it in RoomSettings, and assigns it directly to `NormalRoom.GuildMatchRoomID`. RoomServer rejects a RoomKind79 create message with no positive reservation rather than silently allocating an unrelated ID.
8. The existing MyPartyInfo serializer then writes that same room GuildMatchRoomID followed by Int32 1. Therefore its Int64 value is numerically identical to the earlier ACK1991 PartyID.
9. AgentServer clears the pending reservation after UserEnterRoomOK, on room-create failure, on leave, or on synchronous forward failure.

## Raw80 room-state correction

Raw80 is a Lobby JoinBtn1 callback. The request may race the asynchronous room-state transition, so `InGame`, CurrentRoomId, RoomServerID, room mirror, and GuildMatchWaitingRoomCreatePending are now diagnostic context only. They no longer reject the valid JoinBtn1 request. Guild identity, cached protocol mode, exact request value, and the completed 1642 lobby handshake remain validation gates.

The separate MAKE_ROOM handler retains its own in-flight duplicate guard. That guard belongs at the actual RoomKind79 create boundary, not at Raw80.

## Scope and uniqueness

The low DWORD is now `(RoomServerAssignedAgentID << 20) | localSequence`, with an 11-bit positive AgentID namespace and a 20-bit per-AgentID sequence. RoomServer assigns a distinct AgentID to each connected AgentServer process, so two AgentServers connected to the same RoomServer no longer begin from the same low DWORD. A new AgentServer process receives a new AgentID while the RoomServer remains alive; if the RoomServer itself restarts, its active rooms are also lost and its AgentID sequence restarts with them. The high DWORD remains 1 to match the existing MyPartyInfo wire composition and Client parser. The scheme supports AgentIDs 1–2047 and up to 1,048,575 reservations per AgentID; exhaustion fails closed.

This does not claim durable uniqueness across an AgentServer restart while RoomServers remain alive without replaying their active room mirrors. The current RoomServer identity configuration is single-instance by default; multi-process deployment/restart durability remains a separate operational concern.

## Files changed

- `AgentServer/AgentServer.Structuring/Rooms.cs`
- `AgentServer/AgentServer.Structuring/Account.cs`
- `AgentServer/AgentServer.Packet/GuildMatchR187237Handle.cs`
- `AgentServer/AgentServer.Packet/GameRoomHandle.cs`
- `AgentServer/AgentServer.Packet.Send/GameRoom_JoinGuildMatch.cs`
- `AgentServer/AgentServer.Packet.RoomServer/RM_SendPlayerInfo.cs`
- `AgentServer/AgentServer.Packet.RoomServer/RoomServerHandle.cs`
- `AgentServer/AgentServer.Network.Connection/ClientConnection.cs`
- `RoomServer/RoomServer.Structuring.Room/RoomSettings.cs`
- `RoomServer/RoomServer.Structuring/Rooms.cs`
- `RoomServer/RoomServer.Structuring/NormalRoom.cs`
- `RoomServer/RoomServer.Packet/GameRoomHandle.cs`
- `tools/tests/guildmatch_party_id_raw_dispatch_acceptance.js`

## Verification status

- Reviewed the Raw80 body and JoinBtn1 binding against Tasks74, 77, 79, and 85.
- Reviewed the ACK1991 → MAKE_ROOM ordering against Task82.
- Reviewed the shared Client PartyID slot and MyPartyInfo wire composition against Task70.
- Checked the source-level reservation handoff from AgentServer ACK1991 through RM_CreateRoom_REQ to RoomServer NormalRoom.
- Updated static acceptance assertions for the reservation path and all pending-state cleanup routes.
- The GitHub Actions runner has repeatedly failed to provision (runner_id=0, no steps); no build or test result is inferred from those runs.
- No live Client test is claimed.


## 10. Internal packet framing hardening

A follow-up source review tightened the AgentServer→RoomServer reservation transfer:

- `RM_SendPlayerInfo` now accepts the captured `reservedGuildMatchRoomID` as an explicit constructor argument. It no longer rereads the mutable Account field while serializing.
- The normal MAKE_ROOM path snapshots the pending ID under `GuildMatchWaitingRoomLock`, then rechecks that the same reservation is still present while atomically setting `GuildMatchWaitingRoomCreatePending`.
- The quick-join path passes zero explicitly; its supported room kinds are Park/Event kinds and do not use RoomKind79.
- RoomServer requires exactly five bytes after the RoomKind79 map field: the four-byte reserved ID plus the one-byte sequence. Old/misaligned internal RoomKind79 packets are rejected before the ID is read.
- An attempted RoomKind79 MAKE_ROOM while the account is already in a room now returns the normal create-failure ACK when a pending reservation exists, allowing AgentServer's existing failure callback to clear the reservation.

This makes the internal packet's extra field explicit at the constructor and parser boundaries. It does not change the Client-facing MAKE_ROOM body.


## 11. AgentServer namespace partition

A final allocator review found that a process-local counter starting at 1 could collide if multiple AgentServer processes connected to the same RoomServer. The allocator now partitions the low DWORD by the AgentID assigned by RoomServer:

`GuildMatchRoomID = (AgentID << 20) | sequence`

- 11 bits are reserved for positive RoomServer-assigned AgentID (1–2047).
- 20 bits are reserved for the per-AgentID atomic sequence (1–1,048,575).
- The resulting ID remains a positive Int32 and is still serialized into the Client PartyID as high DWORD 1 + low DWORD GuildMatchRoomID.
- A new AgentServer process connected to the same live RoomServer receives a new AgentID namespace, preventing collisions with rooms created by the previous AgentServer process.
- Exhaustion or missing/invalid AgentID fails closed rather than issuing a potentially colliding value.

This is an in-memory allocation namespace, not a durable database sequence. It assumes RoomServer's AgentID assignment remains unique for the lifetime of its active room set, which is how the current RoomServer actor increments AgentID on each AgentConnectRequest.
