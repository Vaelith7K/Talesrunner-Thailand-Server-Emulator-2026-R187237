# G01 AgentServer Diagnostic Continuity — 2026-12-31

Active target: R188607. Scope remains G01 Lobby Event / 2025 Atelier.

The AgentServer source is being strengthened so diagnostic evidence does not depend on the interactive Console:
- Daily UTF-8 files under `log/R188607`, 8 MiB max per active file, four rolling archives, flush-to-disk.
- LocalAppData fallback: `%LOCALAPPDATA%/TRServer/AgentServer/log/R188607`.
- R188607 startup marker: `AGENTSERVER_START`.
- Per-login TypeID47 ServerSetting source/state/value: `TYPE47_SETTING_LOGIN`.
- PlayerCount handler/cache snapshot: `PLAYERCOUNT_REQUEST_HANDLED`, including RoomKinds392–400/402.
- Durable packet TX markers remain `SERVERSETTING_TX_SUBMITTED` and `TX_SUBMITTED`.
- TCP command failures and connection closes: `TCP_COMMAND_FAILED`, `TCP_CONNECTION_CLOSED`.
- TCP write sender is captured once as `_self = Self` in the constructor; all four send paths must use `_self`, never resolve `Self` from asynchronous send methods.
- Synchronous send exceptions: `TX_EXCEPTION`.

Important proof limit: `TX_SUBMITTED` means the write command was handed to the Akka TCP actor. It does not prove socket delivery or Client parsing. `TCP_COMMAND_FAILED` is positive evidence of an Akka write-command rejection; absence of it is not delivery proof.

After each AgentServer deployment, inspect the daily diagnostics file and correlate the same ConnectionId across startup/login, ServerSetting, PlayerCount and TX events. No Client rebuild or DB mutation is part of this diagnostic test.

Latest live capture (2026-12-31 20:48–20:49 local): `useCompetitionEvent=34` was ClientVisible from DatabaseRow; schedule ACK logical2125/raw2117 was queued; PlayerCount request reached its handler with cacheCount=45 and Atelier RoomKinds392–400/402 all cached as 1–8. The capture also exposed two `TX_EXCEPTION` events from resolving `Self` outside ActorContext; fixed in the follow-up source commit.

Runtime verification completed by the user: the appended 20:54–20:55 session is confirmed to be from the latest AgentServer source commit available at test time (`1ed6e76`, with test-only update `07fdd0c`). The later `c614ac8` commit series modified documentation only and did not change AgentServer source or the tested binary.

Detailed report: `reports/R188607/G01_AgentServer_Diagnostics_Resilience_2026-12-31.md`.
Acceptance: `tools/tests/r188607_agentserver_durable_diagnostics_acceptance.js`.

Appended capture, same physical log file — 2026-12-31 20:54–20:55 (local time):
- A second `AGENTSERVER_START` appeared at 20:54:26 with Profile R188607 and the same base directory. It created a new connection/session identity.
- `TYPE47_SETTING_LOGIN` again showed `useCompetitionEvent=34`, ClientVisible, DatabaseRow, `fdOnlyServerSetting=False`, 690 client-visible settings.
- `SERVERSETTING_TX_SUBMITTED` logical1200/raw193, `TX_SUBMITTED` schedule logical2125/raw2117, and PlayerCount logical1624/raw694 were recorded again. `PLAYERCOUNT_REQUEST_HANDLED` again showed cacheCount=45 and all Atelier RoomKinds392–400/402 at Min=1, Max=8.
- The user confirms this appended second session was produced by the latest AgentServer commit available at test time: source fix `1ed6e76` (followed by test-only commit `07fdd0c`). No `TX_EXCEPTION` appears in this session, confirming the ActorContext send exception is resolved in the tested AgentServer. Later `c614ac8` documentation commits occurred after the capture and did not change AgentServer source or the tested binary.
- At 20:55:35 the peer closed connection `554c4fd1-000001`: `TCP_CONNECTION_CLOSED ... ErrorClosed('An existing connection was forcibly closed by the remote host')`. This is a peer-side connection reset/close notification, not a logged `TCP_COMMAND_FAILED`. There is no `TCP_COMMAND_FAILED` event in the appended capture. Investigate why the Client/peer closes after these responses; do not conflate this with the resolved ActorContext exception.

