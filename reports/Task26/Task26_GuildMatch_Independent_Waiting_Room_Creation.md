# Task26 — GuildMatch Independent Waiting-Room Creation

## Scope

This task follows the confirmed client behavior: any guild member may press the Guild Match button to create a new waiting room. Pressing the button from another guild member creates a separate room; it does not locate or join the first member's room. Inviting other members is a separate room-master action and is not part of this task.

## Verified existing path

- R187237 raw `MAKE_ROOM_REQ` wire opcode `448` is approved to legacy logical opcode `775`.
- The AgentServer dispatches logical `eServer_MAKE_ROOM_REQ` to `GameRoomHandle.Handle_CreateGameRoom`.
- The create handler validates guild membership/data for RoomKindID `79`; it does not require guild leader/master status.
- RoomServer creates a distinct `NormalRoom` for each create request and assigns `RoomKindID == 79`.
- GuildMatch room identity is separate from GuildNum and is stored on the room and creator account.

## Change made

The old ID allocation read `Rooms.GuildMatchRoomID` and incremented it in a separate operation. Concurrent creates could therefore observe the same value and receive duplicate GuildMatch room IDs. Replaced it with one atomic allocation:

```csharp
GuildMatchRoomID = Interlocked.Increment(ref Rooms.GuildMatchRoomID) - 1;
User.CurrentGuildMatchRoomId = GuildMatchRoomID;
```

The initial counter remains `1`, preserving the first allocated ID and existing sequential behavior while making concurrent room creation unique.

## Regression coverage added

Added `tools/tests/guildmatch_independent_room_creation_acceptance.js` to check:
- wire 448 → logical 775 is in the approved RX set;
- MAKE_ROOM dispatch reaches the existing create handler;
- RoomKindID 79 requires guild membership/data but no guild-leader role;
- GuildMatch room IDs are allocated atomically and bound to the creator;
- party-info lookup occurs after the creator is assigned their new room ID.

## Explicit remaining blocker

This does **not** yet resolve the observed first UI gate. The latest supplied trace stops after raw request `1642` (`GUILDMATCH_GET_GUILD_INFO_REQ`). The server currently suppresses both `646` success and `1518` failure responses because their payload semantics/values are not established. Therefore there is still no captured proof that the client proceeds to send raw `448` after that UI request.

No speculative `646`/`1518` payload was added. No search/matching/war logic or invite flow was changed.

## Verification status

- Source-level assertions are provided in the new Node acceptance test.
- Build and live-client room-entry success are **not claimed** by this task. They require a successful CI build and a new client trace showing `1642` response followed by `448`, then successful RoomKindID 79 creation.
