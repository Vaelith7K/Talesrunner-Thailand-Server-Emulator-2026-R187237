# Task 39 — R187237 GuildMatch Signed Room-ID Lookup Correction

**Repository:** `Vaelith7K/Talesrunner-Thailand-Server-Emulator-2026-R187237`  
**Branch:** `work/r187237-room-inner-opcode-compat`  
**Scope:** Correct the raw-80 GuildMatch request's current-room lookup without changing any unverified packet semantics.

## Finding

The AgentServer handler previously used:

```csharp
NormalRoom room = roomId > 0 ? Rooms.GetRoom(roomId) : null;
```

This incorrectly treated every negative room ID as “not in a room”. The supplied Friendly War runtime trace contains a real RoomKind 79 room ID of `-931162258`. RoomServer stores room IDs as signed `int` values and assigns the created ID to `User.CurrentRoomId`; there is no positive-only invariant. AgentServer's `Rooms.GetRoom(int)` performs a dictionary lookup using the exact signed integer key.

## Change

- Changed the lookup guard to `roomId != 0`, preserving 0 as the no-room sentinel while allowing negative room IDs.
- Added an explanatory source comment.
- Added a static acceptance assertion to `guildmatch_party_id_raw_dispatch_acceptance.js` to prevent reintroducing the positive-only check.

## Safety boundary

- This is a room-lookup correctness fix only.
- Raw 80 remains fail-closed.
- ACK 1991 remains withheld because its `b8` descriptor does not prove field semantics.
- No opcode mapping, ACK serializer, body layout, or room-entry behavior was changed.
- This issue is not established as the cause of the current “กำลังเตรียม” stall: the supplied capture contains no raw-80 request.

## Validation

- Source and static acceptance assertion are committed.
- Runtime build/test is not claimed. GitHub Actions previously failed before runner steps were exposed; local build validation remains outstanding.
