# Task 19 — Guild Match preparation-room request tracing

## Goal
Trace the R187237 client requests that drive the legacy Guild Match preparation-room flow without enabling unverified opcode translations or recording a room password.

## Confirmed active-server dispatch path
The existing AgentServer logical dispatch already routes these legacy opcodes:
- `eServer_GUILDMATCH_SEARCHING_PARTY_START_REQ = 1216` to `GuildMatchHandle.Handle_PickGuildForMatch`.
- `eServer_GUILDMATCH_MATCH_ACTION_REQ = 541` to `GuildMatchHandle.Handle_ChooseGuildForMatch`.
- `eServer_ENTER_ROOM_GUILDMATCH_REQ = 1492` to `GameRoomHandle.Handle_EnterRoomForGuild`.

The R187237 name-matched manifest identifies the corresponding client wires:
- raw `1459` -> logical `1216`.
- raw `1469` -> logical `541`.
- raw `295` -> logical `1492`.

These are NAME_MATCHED candidates only. They are not present in `ApprovedRxEntries`, so the resolver does not currently activate them. This change deliberately does not approve them.

## Legacy body expectations found in code
- Logical 1216: `Handle_PickGuildForMatch` reads one LE16 mode value (2 bytes).
- Logical 541: `Handle_ChooseGuildForMatch` reads LE16 status followed by LE32 guild-match room ID (6 bytes).
- Logical 1492: `Handle_EnterRoomForGuild` reads LE32 guildMatchRoomId, LE32 room session, LE32 additional value, LE16 password byte length, then that many password bytes.

The enter-room handler forwards the guild-match room ID into `RM_PlayerEnterRoom`; that packet writes the room ID into the RoomServer request. The AgentServer therefore has a complete legacy route once the correct R187237 request reaches it. The actual R187237 body compatibility remains to be checked from a client capture.

## Changes in this increment
- Extended `GuildMatchProtocolTrace.Rx` to capture raw request wires 1459, 1469 and 295 alongside the existing 1642 and 1306.
- For 1459 and 1469, the trace records the decrypted frame/body bytes, subject to the shared sensitive-opcode guard and ProtocolDebug gate.
- For 295, the trace records only metadata (frame length, body length, sequence, direction and opcode). Both frame_hex and body_hex are replaced by `REDACTED_GUILDMATCH_ENTER_ROOM_BODY`, because the legacy parser confirms that this request contains the room password.
- Extended `guildmatch_r187237_raw_dispatch_acceptance.js` to enforce the new allowlist and password-body redaction.

## Commits
- `46aabd37f80484fcfad32cdc86ee927b2c4bb548` — safe Guild Match prep-room request tracing.
- `3068c2ab4a2bb0189b0578273f72c92b70828627` — acceptance checks for trace scope and password redaction.

Branch: `work/r187237-room-inner-opcode-compat`.

## Verification status
The workflow was triggered for the latest commit (run ID `47683348382`) and ended in failure. The jobs endpoint reports the build job failed in approximately three seconds with no steps listed, so this does not establish whether the JavaScript acceptance test or MSBuild failed. No successful CI/build is claimed.

## Next runtime check
Build and run this branch with `ProtocolDebug=true`, open Guild Match, and perform the action through the point where the client attempts to enter the preparation room. Then provide:

`Logs/Agent/guildmatch_r187237_trace.tsv`

The trace will reveal whether the client sends 1459, 1469 and 295, and their body lengths. It will not expose the 295 password bytes. Once the observed bodies match the legacy readers, the minimum required RX translations can be activated and the request can be followed into RoomServer. If the body lengths differ, adjust the parser based on the captured 1459/1469 bytes and a password-redacted structural capture of 295 before enabling the mapping.
