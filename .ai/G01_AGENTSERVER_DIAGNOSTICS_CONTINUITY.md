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

After the new AgentServer is built/restarted, inspect the daily diagnostics file and correlate the same ConnectionId across startup/login, ServerSetting, PlayerCount and TX events. No Client rebuild or DB mutation is part of this diagnostic test.

Latest live capture (2026-12-31 20:48–20:49 local): `useCompetitionEvent=34` was ClientVisible from DatabaseRow; schedule ACK logical2125/raw2117 was queued; PlayerCount request reached its handler with cacheCount=45 and Atelier RoomKinds392–400/402 all cached as 1–8. The capture also exposed two `TX_EXCEPTION` events from resolving `Self` outside ActorContext; fixed in the follow-up source commit.

Next: build/deploy the follow-up AgentServer commit and capture a new log to verify that `TX_EXCEPTION` no longer occurs and TCP `CommandFailed` events remain observable.

Detailed report: `reports/R188607/G01_AgentServer_Diagnostics_Resilience_2026-12-31.md`.
Acceptance: `tools/tests/r188607_agentserver_durable_diagnostics_acceptance.js`.
