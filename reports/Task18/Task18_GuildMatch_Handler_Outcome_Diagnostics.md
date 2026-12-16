# Task 18 — GuildMatch Handler Outcome Diagnostics

**Scope:** R187237 standalone GuildMatch outer packets only. This task adds diagnostic observability; it does not implement GuildMatch gameplay or invent ACK payloads.

## Changes

- `GuildMatchProtocolTrace.Event(...)` writes handler milestones to `Logs/Agent/guildmatch_r187237_events.tsv`.
- The event trace is gated by `ProtocolDebug`, accepts only raw opcodes 1642 and 1306, and applies the shared sensitive-opcode guard.
- Event rows contain UTC timestamp, per-connection ID, fixed event name, raw opcode, body length, and a bounded/fixed diagnostic detail. No account IDs, guild IDs, names, IP addresses, or arbitrary packet body are added to this event file.
- Opcode 1642 records malformed-body rejection or handler reached with ACK suppressed because the 646/1518 response contract remains unknown.
- Opcode 1306 records handler reached, body length, and the decoded 64-bit mode value (4=Warzone, 9=FriendlyWar), marked diagnostic-only. It does not claim that a match was started.
- Existing `ProtocolDump` already records general AgentServer S->C outer packets in `Logs/Agent/protocol_dump.tsv`, including `connection_id`, subject to its existing redaction and capture policy. Use that file to see whether the same connection received any response opcode other than 646/1518. Do not enable broad full-body capture merely for this task.

## Runtime files to collect

After rebuilding and restarting AgentServer with `ProtocolDebug=true`, reproduce the menu actions once and collect:

1. `Logs/Agent/guildmatch_r187237_trace.tsv` — client request frames and any 646/1518 TX frames.
2. `Logs/Agent/guildmatch_r187237_events.tsv` — whether each request reached the handler and its disposition.
3. `Logs/Agent/protocol_dump.tsv` — all other visible AgentServer outer TX/RX rows, correlated by the same `connection_id`.

## Acceptance boundaries

- Regression test covers the new event schema, handler milestones, and redaction guard.
- No ACK serializer is added.
- No legacy GuildMatch handler, DB routine, room envelope, or opcode resolver is changed.
- Build success remains unverified until the GitHub Actions run completes successfully.
