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
- `ClientConnection.cs` captures its actor reference in the constructor (`_self = Self`) and uses the captured `_self` as sender on all four TCP write paths; it also receives `Tcp.CommandFailed`. R188607 command failures and connection-close events are saved to the durable file. Synchronous TX exceptions are also saved.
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

## First live capture — 2026-12-31 20:48–20:49 (local time)

The uploaded `diagnostics-20261231.log` confirms the instrumented executable was running from `C:\\Users\\PC\\Desktop\\sa\\Talesrunner-R187237-MAIN\\bin\\`.

Observed evidence:
- `AGENTSERVER_START` identifies Profile `R188607`.
- `TYPE47_SETTING_LOGIN` reports `useCompetitionEvent` as `ClientVisible`, sourced from `DatabaseRow`, value `34`, and `fdOnlyServerSetting=False`. The packet contains 690 client-wire settings.
- `SERVERSETTING_TX_SUBMITTED` records logical1200 → raw193, map=true, payloadBytes=23787. This proves the send path reached its submission marker, not that the Client parsed the packet.
- `TX_SUBMITTED` records the Season Channel Schedule ACK logical2125 → raw2117 (93-byte payload). The encoded schedule contains the configured Atelier RoomKinds 392–400 and 402.
- `PLAYERCOUNT_REQUEST_HANDLED` proves a PlayerCount request reached the handler. At that moment RoomHolder contained 45 rows, with each Atelier RoomKind 392–400 and 402 cached as Min=1, Max=8.
- The capture also shows repeated PlayerCount ACK submissions logical1624 → raw694 (550-byte payload).
- Two `TX_EXCEPTION` events occurred at 20:49:18.493 and 20:49:18.497. Both identify `System.NotSupportedException: There is no active ActorContext`, with the stack ending at `ActorBase.get_Self()` in `ClientConnection.SendAsync(NetPacket)`, source line342.
- No `TCP_COMMAND_FAILED` or `TCP_CONNECTION_CLOSED` marker appears in this 16-event capture. Their absence is not proof of successful remote delivery.

## Follow-up correction

The first live capture exposed a bug in the diagnostic patch: passing `Self` directly to `_connection.Tell(...)` causes ActorBase to resolve the current ActorContext. `SendAsync` can be invoked from asynchronous continuations, where no active ActorContext exists. The call therefore throws before the TCP write is submitted.

Correction committed after reviewing the capture:
- Capture the actor reference once in the ReceiveActor constructor (`_self = Self`) while ActorContext is active.
- Use the captured `_self` as the sender on all four TCP write paths: NetPacket, already-resolved NetPacket, room-inner byte array, and outer byte array.
- Extend the source acceptance test to require constructor capture and all four captured-sender call sites, and to reject the previous direct `Self` send pattern.

Runtime confirmation is recorded below. The user confirmed the appended 20:54–20:55 session was captured from the latest AgentServer source fix (`1ed6e76`; followed by test-only commit `07fdd0c`). The later `c614ac8` commit series updated documentation only. The absence of `TX_EXCEPTION` in that session confirms the ActorContext exception no longer reproduces in the tested AgentServer. Do not infer successful socket delivery solely from `TX_SUBMITTED`.

## Validation boundary
- Source acceptance added to the manual GitHub Actions static-validation job.
- The user built/deployed and ran the AgentServer source correction, then supplied the appended diagnostics session. The absence of `TX_EXCEPTION` is runtime confirmation of the corrected sender path.
- No induced TCP write failure test, Client-side raw193 parse/factory observation, or native Event Channel render confirmation is included in this log.
- Client binary and database were unchanged for this diagnostic test.


Appended capture, same physical log file — 2026-12-31 20:54–20:55 (local time):
- A second `AGENTSERVER_START` appeared at 20:54:26 with Profile R188607 and the same base directory. It created a new connection/session identity.
- `TYPE47_SETTING_LOGIN` again showed `useCompetitionEvent=34`, ClientVisible, DatabaseRow, `fdOnlyServerSetting=False`, 690 client-visible settings.
- `SERVERSETTING_TX_SUBMITTED` logical1200/raw193, `TX_SUBMITTED` schedule logical2125/raw2117, and PlayerCount logical1624/raw694 were recorded again. `PLAYERCOUNT_REQUEST_HANDLED` again showed cacheCount=45 and all Atelier RoomKinds392–400/402 at Min=1, Max=8.
- No `TX_EXCEPTION` appears in the appended second session, unlike the first session's two ActorContext failures. This is consistent with the captured-`_self` correction, but the log does not include a binary build ID or commit SHA, so it cannot prove which source revision was deployed.
- At 20:55:35 the peer closed connection `554c4fd1-000001`: `TCP_CONNECTION_CLOSED ... ErrorClosed('An existing connection was forcibly closed by the remote host')`. This is a remote-side close notification, not a logged `TCP_COMMAND_FAILED`. There is no `TCP_COMMAND_FAILED` event in the appended capture.

