# Task69 — R187237 Server-Side PartyID Identity Boundary

**Branch:** `work/r187237-room-inner-opcode-compat`  
**Scope:** Read-only inspection of current AgentServer and RoomServer GuildMatch identity/state fields.  
**No runtime/build/client test is claimed.**

## Executive finding

The current emulator's `GuildMatchRoomID` is demonstrably a **waiting-room lookup identifier**, not a proven implementation of the Client's 64-bit PartyID.

The existing `CurrentPartyID` properties on AgentServer and RoomServer Account are both Int32 declarations. This inspection did not establish a 64-bit allocator, owner, persistence scope, or lifecycle for the ACK 1991 PartyID. Do not send either `GuildMatchRoomID` or a widened/composed form of it as ACK 1991.

## Source evidence

### 1. Room identity allocation

File: `RoomServer/RoomServer.Structuring/NormalRoom.cs`

For `RoomKindID == 79`, room initialization:

- Copies `User.GuildInfo` into the room's `GuildInfo`.
- Allocates `GuildMatchRoomID = Interlocked.Increment(ref Rooms.GuildMatchRoomID) - 1`.
- Copies that Int32 into `User.CurrentGuildMatchRoomId`.

This is allocated once per GuildMatch waiting room (RoomKind 79), not once per Client-side PartyID request.

### 2. Lookup semantics

File: `RoomServer/RoomServer.Structuring/Rooms.cs`

- `Rooms.GuildMatchRoomID` is a static Int32 counter initialized to 1.
- `GetRoomForGuild(int guildmatchroomid)` searches active `RoomList.Values` for a `NormalRoom` whose `GuildMatchRoomID` equals the supplied Int32.
- The identifier therefore resolves a live room object; it is not shown as a durable party record or 64-bit party entity.

### 3. Legacy choose flow consumes a room ID

File: `RoomServer/RoomServer.Packet/GuildMatchHandle.cs`

`Handle_ChooseGuildForMatch` reads an Int16 status and an Int32 rival GuildMatch room ID, then resolves the rival with `Rooms.GetRoomForGuild(...)`. Its state changes and serializers operate on the two resolved `NormalRoom` objects.

This is evidence for the old server's room-based matching path. It is not evidence that the R187237 raw-1469 Int64 PartyID is equivalent to that Int32 room ID.

### 4. CurrentPartyID declarations

Files:

- `AgentServer/AgentServer.Structuring/Account.cs`
- `RoomServer/RoomServer.Structuring/Account.cs`

Both declare:

`public int CurrentPartyID { get; set; }`

The declarations alone do not establish who assigns the value, whether it is populated for GuildMatch, whether it is shared between services, or whether it corresponds to the Client's 64-bit PartyID. This task does not claim those usages are absent; it only records that the inspected declaration and GuildMatch room path do not prove the required lifecycle.

## Consequences for R187237 compatibility

- ACK 1991 remains withheld.
- Raw 80 remains metadata-only until its sender-specific request body and authoritative ID source are known.
- Raw 1469 remains fail-closed. Its Client body is Int16 status + Int64 PartyID, but the server entity lookup and status transitions remain unimplemented.
- Do not derive PartyID from `GuildMatchRoomID`, `CurrentGuildMatchRoomId`, the Int32 `CurrentPartyID`, or MyPartyInfo's composed qword.
- Do not repurpose the old `Handle_ChooseGuildForMatch` as the raw-1469 handler.

## Next investigation

1. Trace all reads and writes of both Account.`CurrentPartyID` fields and identify their existing feature/packet lifecycle.
2. Trace the Client's ACK 1991 success path and downstream helper `0x140697620` to determine the exact state object and how the PartyID is consumed.
3. Classify each raw-80 sender by caller/context and determine which, if any, is the GuildMatch-specific request.
4. Only after those steps, design a server-side 64-bit party entity with explicit create/join/leave/cancel/expiry semantics and ACK 1991 response behavior.

## Validation

Source inspection only. No source code was modified. No C# build, Node test, live Client test, or successful GitHub Actions run is claimed.
