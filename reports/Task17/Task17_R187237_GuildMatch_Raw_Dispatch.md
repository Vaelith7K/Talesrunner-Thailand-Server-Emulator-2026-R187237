# Task 17 — R187237 GuildMatch raw dispatch

## Scope

This increment isolates two R187237 GuildMatch outer wires from the legacy R186632 logical-opcode switch. It does not claim that the complete GuildMatch feature is implemented.

## Implemented

- Raw wire **1642** (eServer_GUILDMATCH_GET_GUILD_INFO_REQ) is intercepted before legacy dispatch, only for authenticated sessions.
- Raw wire **1306** (eServer_GUILDMATCH_PROTOCOL) is intercepted before legacy dispatch, only for authenticated sessions. This prevents collision with the legacy eServer_TALESKNIGHT_ENTER_ADVENTURE_REQ logical opcode.
- The standalone handler is compiled by AgentServer.csproj.
- The 1642 request is validated as a zero-body frame (two-byte opcode plus trailing sequence byte).
- The 1306 request records the eight-byte body as hex and as four unsigned little-endian 16-bit diagnostic words. The words are deliberately not assigned semantic names.
- A static regression test checks interception order, authenticated-session guards, project inclusion, and frame slicing.

## Evidence boundary

| Direction | Wire | Name | Body evidence |
|---|---:|---|---|
| Client → Server | 1642 | eServer_GUILDMATCH_GET_GUILD_INFO_REQ | No body; captured frame is opcode + sequence |
| Server → Client | 646 | eServer_GUILDMATCH_GET_GUILD_INFO_ACK | Signature b4 b4; no response capture to establish field meanings |
| Server → Client | 1518 | eServer_GUILDMATCH_GET_GUILD_INFO_FAILED_ACK | Signature b2 b2; no response capture to establish field meanings |
| Client → Server | 1306 | eServer_GUILDMATCH_PROTOCOL | Eight-byte body; observed inner values 4 and 9 are not yet semantically established |

The existing GuildInFoACK serializer is the legacy nested GUILD_OPERATION response and is not wire-compatible evidence for standalone R187237 opcode 646.

## Intentionally not implemented

- No 646 or 1518 response is emitted. Their signatures alone do not establish field order, field meanings, result codes, or required values.
- No semantic dispatch is assigned to inner values 4 and 9.
- No legacy serializer is reused as a substitute for the new standalone response.

Sending a guessed ACK would turn an unknown protocol into an apparently successful but potentially malformed response and could destabilize the client session.

## Verification

- Static regression test added at tools/tests/guildmatch_r187237_raw_dispatch_acceptance.js and wired into .github/workflows/r187237-room-compat-build.yml.
- GitHub Actions run 62 was triggered on this branch and ended in failure. The available GitHub integration returned no job steps and the job-log download returned 404, so the failing step could not be identified. **Build status is unverified; this report does not claim a successful build.**

## Exact evidence needed to complete the response serializers

Capture a server response to a client request 1642 from a working R187237 official server, including the full decrypted frame bytes and sequence byte. The capture must show either opcode 646 or 1518. That single response frame is needed to determine the actual field layout before implementing the serializer and database-backed response.
