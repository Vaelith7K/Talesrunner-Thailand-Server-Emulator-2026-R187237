# R188607 AgentServer Diagnostic Resilience — 2026-12-31

## Scope
Strengthen the AgentServer-side evidence trail for the active R188607 G01 Lobby Event / 2025 Atelier investigation. The goal is to make key events recoverable when the interactive log window scrolls, filters, or hides messages, and to preserve failures that happen after the packet was queued.

## Changes
- Reworked `AgentServer/AgentServer.Network.Connection/R188607DiagnosticLog.cs`:
  - Daily UTF-8 log files under `AgentServer executable directory/log/R188607/`.
  - Rotate each daily file at 8 MiB and keep four archives (`.001`–`.004`).
  - Flush writes to disk and permit concurrent readers.
  - If the executable directory is not writable, retry under `%LOCALAPPDATA%/TRServer/AgentServer/log/R188607/`.
  - If both paths fail, emit a rate-limited `System.Diagnostics.Trace` failure notice rather than swallowing every I/O error silently.
  - Normalize event details to one physical line so multiline exceptions cannot break event grouping.
- `ClientConnection.cs` now sends TCP write commands with `Self` as sender and receives `Tcp.CommandFailed`; R188607 command failures and connection-close events are saved to the durable file. Synchronous TX exceptions are also saved.
- `LoginTrafficManager.cs` persists the per-login TypeID47 `useCompetitionEvent` state (Missing/ServerOnly/ClientVisible), source, exact value, and raw193 packet size in the durable file, in addition to the existing Serilog line.
- `CompetitionEventHandle.Handle_GetRoomKindPlayerNum` records when the PlayerCount request reaches the handler, total cached row count, and the actual cached entries for Atelier RoomKinds 392–400 and 402 before constructing the ACK.
- `Program.cs` writes an R188607 startup marker, making it possible to verify that the rebuilt AgentServer loaded the new logger.

## Interpretation boundaries
- `TX_SUBMITTED` means the command was handed to the Akka TCP connection actor; it is not proof that the bytes reached the socket peer or that Client parsing succeeded.
- A subsequent `TCP_COMMAND_FAILED` event is positive evidence that Akka rejected a write command.
- Absence of `TCP_COMMAND_FAILED` is not proof of remote delivery; no per-write acknowledgement was added because that would alter every packet's acknowledgement behavior and add unnecessary traffic.
- `PLAYERCOUNT_REQUEST_HANDLED` proves dispatch reached the handler; its `atelierRoomKinds` field shows the cache state used to serialize the ACK.
- The TypeID47 setting trace records the server-side per-login decision; raw193 Client receive and the native Client factory gate still require runtime confirmation.

## Runtime locations
Primary:
`AgentServer executable directory/log/R188607/diagnostics-yyyyMMdd.log`

Fallback when the executable directory is not writable:
`%LOCALAPPDATA%/TRServer/AgentServer/log/R188607/diagnostics-yyyyMMdd.log`

Rotated files append `.001` through `.004`.

## Validation boundary
- Source acceptance added to the manual GitHub Actions static-validation job.
- No Windows Release build, AgentServer runtime, induced TCP write failure, database query, or live Client parse/render test has been performed by this source change.
- Rebuild and restart AgentServer only; the Client binary and database are unchanged.
