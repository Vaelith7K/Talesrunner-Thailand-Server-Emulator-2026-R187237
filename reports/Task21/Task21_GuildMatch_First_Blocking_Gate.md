# Task21 — GuildMatch first blocking gate (R187237)

## Scope

Continue the Friendly War / Guild War (GuildMatch) investigation on `work/r187237-room-inner-opcode-compat`. This report does not change runtime behavior and does not treat Anubis as GuildMatch.

## Confirmed runtime path

In `AgentServer/AgentServer.Network.Connection/ClientConnection.cs`:

1. RX is decrypted and the raw wire opcode is preserved before normal logical dispatch.
2. Raw `1642` is intercepted before the legacy switch and sent to `GuildMatchR187237Handle.Handle_GetGuildInfoRequest`.
3. Raw `1306` is also intercepted before the legacy switch because it collides with the old TalesKnight logical opcode.
4. Both branches return immediately; neither can reach the legacy switch.
5. The legacy switch already contains handlers for the logical GuildMatch operations (search/start, cancel, choose/action, enter-room), but those handlers are reachable only after an approved RX translation or a matching logical opcode.

## Current first-gate behavior

`GuildMatchR187237Handle.Handle_GetGuildInfoRequest` accepts only an empty body for raw 1642, logs that the request was reached, then deliberately sends no response.

The R187237 opcode table names the standalone response candidates:

- raw 646: `eServer_GUILDMATCH_GET_GUILD_INFO_ACK`, descriptor `b4 b4`
- raw 1518: `eServer_GUILDMATCH_GET_GUILD_INFO_FAILED_ACK`, descriptor `b2 b2`

These descriptors establish byte widths only. They do not establish field meanings, success/failure values, or whether additional conditional data follows.

The existing `GuildInFoACK` is not a safe substitute. It emits the legacy nested guild-operation namespace (outer legacy opcode plus inner sub-opcode 50) and a long variable-length guild record. That is not the standalone raw-646 packet contract.

## Correlated user capture

The supplied trace and event rows show:

- raw 1306, body length 8, value 9 (Friendly War) reached the diagnostic handler;
- raw 1642, empty body, reached the guild-info handler;
- raw 1306, body length 8, value 4 (Warzone) reached the diagnostic handler;
- no raw 1459, 1469, or 295 was observed in that capture;
- no standalone raw 646 or 1518 response was observed.

The observed absence of later requests is consistent with the first unresolved request being 1642, but does not prove the client requires an ACK before sending another request. The missing response is a concrete server-side omission; the correct response body remains unknown.

## Decision

Do not fabricate raw 646/1518 payloads and do not reuse `GuildInFoACK`. Do not activate the unapproved 1459/1469/295 mappings yet: their request body layouts remain unverified.

The next safe implementation step is to establish the 646/1518 field contract from a genuine R187237 server capture or the R187237 client response parser. Once established, implement a dedicated standalone serializer and acceptance test, then wire it into the 1642 handler. Separately, 1306 must remain diagnostic-only until evidence establishes whether it is a mode selector, notification, or a command requiring dispatch.

## Exact evidence needed to unblock implementation

One of the following is sufficient:

1. A decrypted R187237 S->C response to raw 1642 from an official/working server, including raw opcode and body bytes (sequence byte may be retained separately); or
2. Client-side parser/decompiler output for raw 646 and raw 1518, showing the exact reads, field types, and branch conditions.

A fresh client run against the emulator is still useful: capture the complete GuildMatch trace while opening Friendly War and Warzone, then attempt the next UI action. This will confirm whether the client sends any request after the unanswered 1642, but it will not by itself define the missing ACK body.

## Validation status

- Source inspection: completed for the raw dispatch boundary, GuildMatch handler, resolver, opcode table, and legacy guild-info serializer.
- Runtime code changes: none.
- Build/CI: not run; no passing result is claimed.
