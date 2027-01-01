# Task 34 — Guild Match automatic waiting-room creation

## Target
- Repository: `Vaelith7K/Talesrunner-Thailand-Server-Emulator-2026-R187237`
- Branch: `work/r187237-room-inner-opcode-compat`
- Base state before Task 34: `24eeb2aceeb641710e19af9f5c498eee5c0261ce`
- Task 34 head: `b77bf576832514e93b164c12fe11f3d39e69ef3e`

## Evidence used
The supplied 2026-12-07 trace establishes this order:
1. Client sends raw 1306 with mode 9 (Friendly War).
2. Client sends raw 1642 GET_GUILD_INFO_REQ.
3. Server emits raw 646 ACK with body `09-00-00-00-00-00-00-00`.
4. Client sends raw 1306 with mode 4 (Zone War) after that ACK.
5. No raw 448 MAKE_ROOM_REQ appears in the supplied trace.

The existing R187237 code handled 1306 only by caching mode. The 1642 handler loaded/validated guild information and sent 646, but neither handler initiated room creation. The legacy room-creation route already exists: AgentServer's `RM_SendPlayerInfo` emits `RM_CreateRoom_REQ`, and RoomServer's existing `GameRoomHandle.Handle_CreateGameRoom` creates the room and sends the established room-entry packets. RoomKind 79 is already the Guild Match lobby kind and carries guild identity into the RoomServer room model.

## Changes
### `AgentServer/AgentServer.Packet/GuildMatchR187237Handle.cs`
- After a valid 1642 request, validated guild identity, and successful queueing of raw ACK 646, call `TryCreateWaitingRoom`.
- The helper validates:
  - selected mode is 4 or 9;
  - guild number and GuildInfo agree and guild name is non-empty;
  - account is not already in a room;
  - RoomKind 79 is registered;
  - at least one RoomServer is connected.
- Builds the existing `RoomSettings` contract:
  - RoomKindID 79;
  - guild name as room name;
  - empty password;
  - default map 1;
  - no team play, item mode 0, step-on disabled.
- Forwards through the existing `RM_SendPlayerInfo` / `RM_CreateRoom_REQ` path. No new RoomServer packet body was invented.
- Emits distinct diagnostic events for request submitted, skipped, rejected, and not submitted. The submitted event deliberately does not claim that RoomServer created the room.

### `AgentServer/AgentServer.Structuring/Account.cs`
- Adds a per-account lock and pending flag so repeated Guild Info handling cannot queue duplicate automatic room-create requests.
- Clears the pending flag during `LeaveRoomReset`, allowing a later Guild Match visit.

### Regression coverage
Extended `tools/tests/guildmatch_get_guild_info_ack_acceptance.js` to assert the automatic trigger, RoomKind 79 settings, existing RoomServer pipeline, preconditions, and duplicate guard.

## Deliberately unchanged
- Raw 646 ACK body remains two 32-bit fields: matchType and failedReason.
- 1306 mode decoding and the separate values 4 / 9 remain unchanged.
- No speculative body parsing or legacy dispatch was added for 1459, 1469, or 295.
- Existing 448 MAKE_ROOM behavior remains available and unchanged.

## Validation
- Manual source-contract assertions: 12/12 passed.
- GitHub Actions run: `47836213854` failed before any job steps started. GitHub reports an empty `steps` array, `runner_id=0`, and a three-second run. This is runner startup/infrastructure failure, not a C# compiler result.
- Therefore, this task is committed but **not yet compile-verified**. Build AgentServer and RoomServer before runtime testing.

## Runtime expectation for the supplied Friendly War sequence
After deploying this commit, the valid raw 1642 request following cached mode 9 should:
1. Queue raw 646 ACK as before.
2. Submit one RoomKind 79 creation request to RoomServer.
3. Let the existing RoomServer creation path send the established room-entry response sequence to the creator.

The later mode 4 packet updates the selected Guild Match protocol mode but must not create a second room while the first request is pending or the account is already in the room.
