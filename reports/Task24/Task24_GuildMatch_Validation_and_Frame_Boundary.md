# Task24 — GuildMatch validation and frame-boundary hardening

## Scope

Continued work on `work/r187237-room-inner-opcode-compat`. This task hardens the raw lobby request boundary and the existing GuildMatch room-pairing path. It deliberately does not approve unknown RX/TX mappings or synthesize the 646/1518 ACKs.

## Changes

### 1. Reject self-match and same-guild pairing

Updated `RoomServer/RoomServer.Packet/GuildMatchHandle.cs`.

In `Handle_ChooseGuildForMatch`, the validation gate now rejects:

- A rival room reference that is the same room object as the caller room.
- Two different room objects whose `GuildInfo.guildNum` values are equal.
- The caller's `CurrentGuildMatchRoomId` resolving to a different room object.
- Either room failing the existing serializer-readiness checks for GuildInfo, room name, guild name, and room master.

All checks happen before `IsGuildMatching`, `RoomKindID`, `RivalGuildMatchRoomID`, or search state is mutated. This prevents a malformed or self-targeting selection from entering the two-sided match transition.

The comparison uses the guild identity already held by the room model; it does not introduce a new database field or infer a protocol value.

### 2. Redact malformed raw 1642 request bodies

Updated `AgentServer/AgentServer.Packet/GuildMatchR187237Handle.cs`.

The R187237 `GET_GUILD_INFO_REQ` (raw 1642) is expected to have no body according to the checked-in opcode CSV. If unexpected bytes arrive, the diagnostic now records the invalid length and redacts the body instead of dumping its contents.

The ACK remains withheld. No field values are invented for raw 646 or 1518.

### 3. Distinguish truncated frames from empty request bodies

The shared raw GuildMatch body-length helper now returns `-1` when the decrypted frame is shorter than the minimum outer layout (2-byte opcode + trailing sequence byte). A valid empty body remains `0`.

This avoids treating a truncated frame as a valid zero-body 1642 request. Hex diagnostics also render the invalid-frame marker instead of attempting an invalid byte-range read.

### 4. Regression tests

Updated:

- `tools/tests/guildmatch_room_packet_safety_acceptance.js`
- `tools/tests/guildmatch_r187237_raw_dispatch_acceptance.js`

The tests now cover self-room selection, same-guild selection, and malformed 1642 body redaction / truncated-frame distinction. The room safety test remains wired into `.github/workflows/r187237-room-compat-build.yml`.

A source-level verification against the current branch files passed 14/14 assertions in this task, covering dispatch ordering, body redaction, truncated-frame handling, room identity checks, self-match rejection, and workflow test registration. This is a static source check, not a compiled build or runtime integration test.

## Client binary analysis boundary

The supplied executable's PE entry point is in the unnamed final section at RVA `0x2d6f1d5`. The on-disk `.text` bytes do not disassemble as a coherent ordinary x64 function stream in the relevant static pass, while the entry-point area in the final section contains startup/thunk-like code. The PE exception table contains function ranges in the `.text` virtual range, but those on-disk bytes do not expose the GuildMatch callback body in a directly usable form.

Consequently, this task does not claim to have recovered the receive implementation for 646/1518. The static strings and CSV field widths recorded in Task22 remain the supported evidence. A runtime-unpacked code image, matching PDB, or controlled capture showing the server response and client callback outcome is still needed to establish the exact ACK field semantics.

## CI status

The push workflow for the latest source commit initially completed as failure with a job summary that contained no step list. The job-log endpoint again returned `BlobNotFound`, so no compiler or test failure has been established from the available data.

A rerun of the failed workflow was requested and was observed queued at the time this report was written. Its result is not claimed here.

## Current protocol boundary

- Raw 1642 remains intercepted and fails closed; no ACK is sent.
- Raw 646 and 1518 remain unimplemented until their fields are understood.
- Raw 1459, 1469, and 295 remain intercepted before the legacy switch and are not translated into legacy handlers.
- Raw 295 trace body remains redacted because the legacy room-entry body may contain a password.
- Room-side pairing and preparation serializers now reject incomplete or self-targeting room state before mutation.

## Next gate

Continue with the 646/1518 callback contract using a runtime-unpacked client image or controlled capture. Once proven, add the dedicated 1642 response. Then capture the real 1459 and 1469 request bodies and compare raw 295 against the legacy enter-room reader before approving any RX mapping.
