# Task71 — R187237 PartyID source candidate and legacy Party field separation

## Scope

Continue Task70 using the uploaded R187237 client binary evidence and current branch source. This task narrows the server-side identity question and corrects a stale diagnostic statement. It does **not** implement ACK1991 or change GuildMatch packet behavior.

## Findings

### 1. `Account.CurrentPartyID` is the legacy ordinary-party identifier, not the newly observed GuildMatch qword

Source inspected:

- `AgentServer/AgentServer.Structuring/Account.cs`
- `AgentServer/AgentServer.Structuring/Party.cs`
- `AgentServer/AgentServer.Packet/PartyHandle.cs`
- `RoomServer/RoomServer.Structuring/Account.cs`

The AgentServer `CurrentPartyID` is an `int` consumed by the ordinary `PartyHandle` / `Partys` subsystem. The ordinary `Party` object stores an `int ID`; new IDs are assembled from four random bytes in `Handle_AcceptPartyInvite` and `Handle_PartyRecruit`. `Party.JoinParty` assigns that integer to each member's `CurrentPartyID`, and `LeaveParty` clears it. This is a separate legacy party feature and must not be widened or repurposed as the R187237 GuildMatch PartyID without evidence.

RoomServer's `Account.CurrentPartyID` is also declared as `int`, but the inspected GuildMatch room path uses `CurrentGuildMatchRoomId` instead. The RoomServer field should be treated as legacy/unrelated unless a separate call-site audit proves otherwise.

### 2. The existing MyPartyInfo serializer does provide a concrete 64-bit candidate

Source inspected:

- `RoomServer/RoomServer.Packet.Send/GameRoom_GuildMatchRoomInfo.cs`
- `RoomServer/RoomServer.Packet.Send/GameRoom_UpdateGuildMatchRoomI.cs`

Both raw 669 (room-inner) and raw 1233 (outer) serialize the same conditional MyPartyInfo body. The shared body serializer writes, in order:

1. Int32 value 2
2. master nickname
3. Int32 `room.GuildMatchRoomID`
4. Int32 value 1
5. room name
6. guild number
7. guild name
8. trailing fields including `room.ID`

Combined with Task70 client disassembly, the two adjacent Int32 values at the PartyInfo qword location are read as one LE64 value and written to Client Network Manager `+0x9450`. The current candidate is therefore:

```text
PartyID_candidate = (1UL << 32) | (uint)room.GuildMatchRoomID
```

This is materially stronger than the prior claim that the server had no candidate source. It is still a **candidate**, not yet a fully verified ACK1991 response contract.

### 3. GuildMatchRoomID is a process-local room lookup key, so global uniqueness is not established

Source inspected:

- `RoomServer/RoomServer.Structuring/Rooms.cs`
- `RoomServer/RoomServer.Structuring/NormalRoom.cs`

`Rooms.GuildMatchRoomID` is a static Int32 initialized to 1. A RoomServer process allocates values with `Interlocked.Increment`, and `Rooms.GetRoomForGuild` searches that process's local `RoomList.Values`. This provides atomic uniqueness within one process lifetime, but does not establish uniqueness across multiple RoomServer processes/instances or across process restarts. The branch also has per-account `RoomServerID`, so multi-instance scope cannot be assumed away.

Consequently, do not yet treat `(1 << 32) | GuildMatchRoomID` as a durable/global PartyID without verifying the client-visible sharing scope and server deployment topology. If ACK1991 is only scoped to the connected RoomServer/session, a process-local value may be sufficient; that scope has not been proven.

### 4. Raw80 request-to-ACK1991 binding remains the blocker

Task62's three direct raw80 sender paths still have differing body shapes and contexts. None is yet confirmed as the GuildMatch-specific request path. The server's Raw80 handler currently sees an opaque request body and withholds ACK1991.

Task70 proves both MyPartyInfo and ACK1991 parsers write an 8-byte value to the same Client Network Manager `+0x9450` slot. That proves shared state storage, not that every Raw80 request must receive the exact MyPartyInfo qword. The request sender/context, request body contract, and value scope still need to be tied together before enabling the ACK.

### 5. Raw1469 remains separate

Raw1469 carries Int16 status plus a caller-supplied Int64 PartyID. The client helper also reads the manager-held qword separately. Do not substitute the legacy `CurrentPartyID`, `CurrentGuildMatchRoomId`, or the MyPartyInfo candidate into Raw1469 until the caller's PartyID source and state lifecycle are traced.

## Code change in this task

Updated only comments and diagnostic labels in `AgentServer/AgentServer.Packet/GuildMatchR187237Handle.cs`:

- Removed the now-stale assertion that no server-side candidate value source exists.
- Documented the MyPartyInfo-derived candidate composition.
- Changed the withheld reason from `...partyid_source_unverified` to `...binding_unverified`.
- Diagnostic metadata now says `server_value_source=my_partyinfo_candidate;request_binding=unverified`.

No packet dispatch, serialization, ACK behavior, or PartyID assignment was changed.

## Verification status

- Source files listed above were fetched and inspected on branch `work/r187237-room-inner-opcode-compat`.
- No C# build was run.
- No acceptance tests or CI run were executed in this task.
- No live client test was performed.
- ACK1991 remains withheld.

## Next implementation gate

Before implementing ACK1991:

1. Identify which of the three raw80 client sender paths is reached from GuildMatch and determine its exact body.
2. Prove whether ACK1991 must return the current MyPartyInfo qword, and whether that value is scoped to a RoomServer process, a guild waiting room, a client session, or another entity.
3. Trace all lifecycle points that create, replace, and clear the MyPartyInfo qword.
4. Only then add a typed 64-bit GuildMatch PartyID state field distinct from legacy `Account.CurrentPartyID` and from the Int32 `CurrentGuildMatchRoomId`, if the evidence requires it.
5. Implement ACK1991 with strict room/context validation and tests for cross-RoomServer collision behavior.

