# Task 36 — Align GuildMatch handshake acceptance test with active branch

**Repository:** `Vaelith7K/Talesrunner-Thailand-Server-Emulator-2026-R187237`  
**Branch:** `work/r187237-room-inner-opcode-compat`  
**Commit:** `1a3c477f011524e248ffe6ff64fbabe636606977`

## Finding

The existing `tools/tests/guildmatch_get_guild_info_ack_acceptance.js` was stale relative to the active `GuildMatchR187237Handle.cs` implementation.

It asserted:
- the protocol selector used an older ternary assignment that no longer exists;
- `TryCreateWaitingRoom` must not exist;
- the GET_GUILD_INFO handler must not submit `RM_SendPlayerInfo`.

The current handler instead:
- caches only values 4 and 9 through an explicit guarded branch;
- submits raw ACK 646;
- calls `TryCreateWaitingRoom` after ACK submission;
- creates RoomKind 79 through the existing `RM_SendPlayerInfo` / RoomServer pipeline;
- uses a per-account pending lock/flag to avoid duplicate requests.

These old assertions would reject the checked-in implementation even when its source matched the current Task34 behavior.

## Change

Updated only `tools/tests/guildmatch_get_guild_info_ack_acceptance.js`:
- normalized CRLF/LF line endings for stable source assertions;
- replaced the stale selector assertion with the current guarded 4/9 decode;
- replaced the obsolete “no automatic room creation” assertions with checks for the current RoomKind 79 settings, existing RoomServer forwarding path, and duplicate-creation guard;
- retained checks for raw ACK 646 serialization, raw-send tracing, guild data validation, and CSV descriptors.

No runtime C# source, opcode mapping, serializer, packet body, or room behavior was changed.

## Validation

- The update triggered GitHub Actions run **48141399832** (run #366).
- The run failed again after a manual rerun. GitHub returned a failed build job with no step list (`steps: null` / empty job steps) and no downloadable job log URL. Therefore the failure occurred before a test or compiler step could be inspected.
- The updated JavaScript test has **not** been executed locally in this environment. Do not treat this change as a passing test or successful build.
- A local checkout/build or a GitHub Actions runner that reaches its first step is still needed for executable validation.

## Runtime impact

None. This is test maintenance only.
