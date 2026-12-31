# R188607 AgentServer Durable Diagnostics — 2026-12-31

## Why
Console output can scroll away or be filtered while the AgentServer continues running. Important protocol evidence must survive independently of the interactive console.

## Changes
- Added `AgentServer/AgentServer.Network.Connection/R188607DiagnosticLog.cs`.
- Writes selected R188607 diagnostics to `log/R188607/diagnostics-yyyyMMdd.log`, under the AgentServer executable base directory.
- Uses a process-local lock for concurrent writes and catches diagnostic I/O errors so logging cannot interrupt packet processing.
- Added the logger to `AgentServer.csproj`.
- Instrumented the `SendAsync(NetPacket)` path for:
  - logical `SEASON_CHANNEL_SCHEDULE_ACK` (2125 → mapped wire opcode)
  - logical `COMPETITION_EVENT_PLAYERCOUNT_LIST_ACK` (694 → mapped wire opcode)
  - logical `GET_SERVERSETTING_INFO_ACK` (1200 → mapped wire opcode)
- Instrumented the `SendAsync(byte[])` path for `GET_SERVERSETTING_INFO_ACK` too. This closes the previous blind spot where ServerSetting tracing existed only in the byte-array overload while packet-based senders could use the NetPacket overload.
- Records include timestamp with milliseconds, event label, connection id, user number, logical opcode, resolved raw opcode, mapping flag, payload/frame lengths, and logical payload hex.

## Evidence / interpretation
- The existing PlayerCount request dispatch is wired to `CompetitionEventHandle.Handle_GetRoomKindPlayerNum`, which sends a `CompetitionEvent_RoomKindPlayerNum` NetPacket.
- The new durable TX trace now records that ACK from the actual NetPacket send path. Its payload hex and length let us distinguish a submitted empty list from a missing ACK submission.
- The schedule ACK is also captured in the same file, giving one durable log for the relevant lobby/EventChannel responses.
- `TX_SUBMITTED` means the packet was handed to Akka TCP via `_connection.Tell(Tcp.Write...)`; it does not prove the remote Client received or parsed it.

## Runtime location
After rebuilding and restarting AgentServer, inspect:
`AgentServer executable directory/log/R188607/diagnostics-yyyyMMdd.log`

## Validation boundary
- GitHub source edits are committed.
- No C# build, local execution, AgentServer restart, DB query, socket delivery confirmation, or Client parsing test was performed in this change.
- The file logger is intentionally targeted to three high-value response opcodes, not a full packet dump, to avoid excessive disk I/O and log growth.
