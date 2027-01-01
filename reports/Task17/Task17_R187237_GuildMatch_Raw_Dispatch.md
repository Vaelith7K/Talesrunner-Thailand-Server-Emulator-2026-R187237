# Task 17 — R187237 GuildMatch raw dispatch

## Scope

This increment isolates two R187237 GuildMatch outer wires from the legacy R186632 logical-opcode switch. It does not claim that the complete GuildMatch feature is implemented.

## Implemented

- Raw wire **1642** (eServer_GUILDMATCH_GET_GUILD_INFO_REQ) is intercepted before legacy dispatch, only for authenticated sessions.
- Raw wire **1306** (eServer_GUILDMATCH_PROTOCOL) is intercepted before legacy dispatch, only for authenticated sessions. This prevents collision with the legacy eServer_TALESKNIGHT_ENTER_ADVENTURE_REQ logical opcode.
- The standalone handler is compiled by AgentServer.csproj.
- The 1642 request is validated as a zero-body frame (two-byte opcode plus trailing sequence byte).
- The 1306 request records the eight-byte body as hex and as four unsigned little-endian 16-bit words.
- The CSV descriptor for opcode 1306 is **b8**, so the eight-byte body is one 64-bit value, not four independent protocol fields. The observed little-endian values are user-confirmed: **9 = Friendly War (วอร์กระชับมิตร)** and **4 = Warzone (สงครามกิลด์)**. The handler now decodes the complete LE64 value and labels only these two known values.
- A static regression test checks interception order, authenticated-session guards, project inclusion, and frame slicing.

## Evidence boundary

| Direction | Wire | Name | Body evidence |
|---|---:|---|---|
| Client → Server | 1642 | eServer_GUILDMATCH_GET_GUILD_INFO_REQ | No body; captured frame is opcode + sequence |
| Server → Client | 646 | eServer_GUILDMATCH_GET_GUILD_INFO_ACK | Signature b4 b4; no response capture to establish field meanings |
| Server → Client | 1518 | eServer_GUILDMATCH_GET_GUILD_INFO_FAILED_ACK | Signature b2 b2; no response capture to establish field meanings |
| Client → Server | 1306 | eServer_GUILDMATCH_PROTOCOL | One b8 (8-byte) body value; observed LE64 values: 9 = Friendly War, 4 = Warzone (user-confirmed) |

The existing GuildInFoACK serializer is the legacy nested GUILD_OPERATION response and is not wire-compatible evidence for standalone R187237 opcode 646.

## Intentionally not implemented

- No 646 or 1518 response is emitted. Their signatures alone do not establish field order, field meanings, result codes, or required values.
- No business-logic dispatch is assigned to modes 4 and 9 yet; they are decoded for diagnostics only.
- Other 64-bit values have no confirmed meanings; no behavior is assigned to them.
- No legacy serializer is reused as a substitute for the new standalone response.

Sending a guessed ACK would turn an unknown protocol into an apparently successful but potentially malformed response and could destabilize the client session.

## Verification

- Static regression test added at tools/tests/guildmatch_r187237_raw_dispatch_acceptance.js and wired into .github/workflows/r187237-room-compat-build.yml.
- GitHub Actions run 62 was triggered on this branch and ended in failure. The available GitHub integration returned no job steps and the job-log download returned 404, so the failing step could not be identified. **Build status is unverified; this report does not claim a successful build.**

## CSV cross-check

The branch CSV `csv/trgame_unpacked_opcode.csv` (blob SHA `65fb0403bf35b642ee45479a554cf74d84c9b9dd`) confirms these exact entries:

| Wire | CSV name | CSV signature |
|---:|---|---|
| 1306 | eServer_GUILDMATCH_PROTOCOL | b8 |
| 1642 | eServer_GUILDMATCH_GET_GUILD_INFO_REQ | (empty) |
| 646 | eServer_GUILDMATCH_GET_GUILD_INFO_ACK | b4 b4 |
| 1518 | eServer_GUILDMATCH_GET_GUILD_INFO_FAILED_ACK | b2 b2 |

The CSV confirms the declared widths only: two 32-bit fields for ACK 646 and two 16-bit fields for failed ACK 1518. It does **not** identify field meanings, ordering, values, or whether either reply is required for every request.

## Exact evidence needed to complete the response serializers

Capture a server response to a client request 1642 from a working R187237 official server, including the full decrypted frame bytes and sequence byte. The capture must show either opcode 646 or 1518. That single response frame is needed to determine the actual field layout before implementing the serializer and database-backed response.
