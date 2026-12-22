# Task25 — Enforce GuildMatch waiting-room state at every legacy search transition

## Scope

Continued on `work/r187237-room-inner-opcode-compat`. This task addresses a concrete room-lifecycle gap found while tracing the legacy GuildMatch handlers and the room transition in `Handle_ChooseGuildForMatch`.

## Finding

The room lifecycle uses `RoomKindID == 79` for the GuildMatch waiting/search lobby. When a room is paired, the selected rival room transitions to `RoomKindID = 81` before the paired-room notifications are sent.

Before this task, the legacy search-start, retry/pick, and cancel handlers only looked up the caller's current room (or used a null-safe broadcast). They did not verify that the room was still a GuildMatch waiting lobby. The choose handler likewise checked that both room objects existed, but not that both were still in the waiting state.

That left stale or out-of-order requests able to mutate or broadcast GuildMatch search state after a room had transitioned out of the waiting lobby.

## Changes

Updated `RoomServer/RoomServer.Packet/GuildMatchHandle.cs`:

- `Handle_LookingForGuildMatch`: now rejects a missing room or any room whose `RoomKindID` is not 79 before broadcasting the search-start notification.
- `Handle_PickGuildForMatch`: now rejects a missing/non-waiting room before incrementing `RandomSearchTime`, sending retry feedback, or cancelling the search at the retry limit.
- `Handle_CancelLookingForGuildMatch`: now rejects a missing/non-waiting room before clearing search state or broadcasting cancellation.
- `Handle_ChooseGuildForMatch`: now requires both caller and rival rooms to still be `RoomKindID == 79` before the existing identity, self-match, same-guild, and serializer-readiness checks.

Rejected transitions emit a warning with room identity and observed room kind. No packet body or secret is logged.

## Regression coverage

Updated:

- `tools/tests/guildmatch_legacy_room_safety_acceptance.js`
- `tools/tests/guildmatch_room_packet_safety_acceptance.js`

The legacy lifecycle test now checks the waiting-room gate for search-start, retry/pick, and cancel. The pairing test checks that both rooms must be waiting lobbies before pairing.

A source-level verification against the branch files passed **10/10 assertions** for the new guards and retained invariants. This is a source assertion check; it is not a Node test execution, compiled build, or live two-client integration test.

## Protocol boundary preserved

This task does not approve any R187237 raw opcode mapping and does not implement raw 646/1518 ACKs. Raw 1642 remains fail-closed; raw 1459, 1469, and 295 remain intercepted until their body contracts are established. The change is limited to protecting the existing legacy room lifecycle.

## Remaining validation

The next meaningful end-to-end gate remains a two-guild, two-client runtime test covering waiting lobby creation, search start/cancel, rival selection, the 79-to-81 transition, and subsequent room preparation. CI/build status must be checked independently; the 10/10 source assertions above must not be interpreted as a successful compile.
