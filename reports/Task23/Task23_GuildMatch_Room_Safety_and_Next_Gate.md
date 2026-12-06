# Task23 — GuildMatch room safety and next protocol gate

## Scope

This task continues the R187237 GuildMatch preparation-room work on branch `work/r187237-room-inner-opcode-compat`. It does not enable unverified outer-opcode mappings or invent ACK payloads.

## Changes made

### 1. Validate both rooms before GuildMatch match-state mutation

Updated `RoomServer/RoomServer.Packet/GuildMatchHandle.cs`.

Before the `Handle_ChooseGuildForMatch` path marks either room's members as `IsGuildMatching`, it now verifies:

- The caller's `CurrentGuildMatchRoomId` resolves back to the actual current room.
- Both the caller room and rival room have a non-null `GuildInfo`.
- Both rooms have a non-empty room name and guild name.
- Both rooms have a current room-master account at `RoomMasterIndex`, with a non-empty nickname.

This validation runs before the branch that mutates member flags, room kind, rival room ID, or search state. If the room metadata is incomplete or stale, the handler logs a warning and exits before partial state mutation.

Reason: the existing `GameRoom_GuildMatchRoomInfo`, `GameRoom_UpdateGuildMatchRoomInfo`, `GetRivalGuildInfo`, and `InvitingForGuildMatch` serializers dereference `GuildInfo` and the room-master account without null checks.

### 2. Guard initial preparation-room party-info serialization

Updated `RoomServer/RoomServer.Structuring/NormalRoom.cs`.

When creating a `RoomKindID == 79` GuildMatch preparation room, the server now checks that:

- `GuildInfo` and its guild name are present.
- The room name and joining user's nickname are present.
- `Rooms.GetRoomForGuild(User.CurrentGuildMatchRoomId)` resolves to the room being created.

Only then is `GameRoom_GuildMatchRoomInfo` constructed and sent. Otherwise, the room is left alive and a warning is logged instead of allowing the serializer to throw during room creation.

The serializer's wire layout was not changed.

### 3. Regression coverage

Added `tools/tests/guildmatch_room_packet_safety_acceptance.js` and wired it into `.github/workflows/r187237-room-compat-build.yml`.

The test checks the validation ordering, both-room coverage, room-ID lookup, and initial party-info send guard.

A static source-level validation was also run against the branch files in this task: 16 assertions passed, including the raw dispatch ordering and room safety guard checks.

## Protocol boundary unchanged

The following remains intentionally blocked:

- Raw 1642: Get Guild Info request.
- Raw 646: Get Guild Info success ACK, descriptor `b4 b4`.
- Raw 1518: Get Guild Info failed ACK, descriptor `b2 b2`.
- Raw 1459: Searching Party Start request.
- Raw 1469: Match Action request.
- Raw 295: Enter GuildMatch Room request.

The client binary contains the named success and failure callbacks and a success log with two integer placeholders. That still does not establish the two field meanings, signedness, accepted values, or the failure conditions. No ACK serializer or RX mapping was added.

The R187237 trace previously supplied by the user contains raw 1306 and 1642, but no 1459, 1469, or 295. Therefore the captured session did not demonstrate that the Client reached the search or room-entry request stage.

## CI status

GitHub Actions runs for the source commits in this task were observed as failed. The available job summaries contain no executed steps, and the job-log download endpoint returned `BlobNotFound`. This does not establish a source compilation or test failure, but it also does not establish a successful build. The new test has been added to the workflow; it still needs a run with accessible job-step results.

## Next implementation gate

The next protocol task remains to recover the client-side receive contract for raw 646 and 1518 from callback machine code or a controlled client/server capture. Once those field semantics are proven, implement a dedicated AgentServer response for raw 1642. Do not reuse the legacy Guild Operation ACK: its envelope and payload are a different protocol.

After the Lobby callback proceeds, capture raw 1459 and 1469 request bodies, then verify raw 295 against the legacy room-entry parser before enabling any RX mapping.
