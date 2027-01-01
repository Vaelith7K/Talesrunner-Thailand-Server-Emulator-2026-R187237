# G01 — Competition Event Map bootstrap: DB-first checkpoint

Date: 2026-12-28
Target: R188607
Server branch: `work/r187237-room-inner-opcode-compat`
Verified HEAD before this checkpoint: `f43f1049c93486dddba68da0c6211de3d0f2f8d7`

## Confirmed server path

The latest AgentServer source does not have a missing-dispatch gap for the two requests seen after Event Lobby activation:

| Client request | RX/logical from the supplied AgentServer log | Active dispatch | Current response |
|---|---:|---|---|
| Competition Event Party Info | raw 1280 / logical 598 | `ClientConnection.cs` → `CompetitionEventHandle.Handle_GetPartyPointInfo` | `CompetitionEvent_PartyInfo` |
| Competition Event Today Game | raw 1682 / logical 301 | `ClientConnection.cs` → `CompetitionEventHandle.Handle_TodayGameInfo` | `CompetitionEvent_TodayGameInfo` |

The source-level request dispatch exists at `AgentServer/AgentServer.Network.Connection/ClientConnection.cs` in the Competition Event switch block. Do not add duplicate handlers for these two logical requests.

## DB/data-source findings

### Party Info

`Handle_GetPartyPointInfo` calls `competitionEvent_partyInfo`, which executes stored procedure `usp_competitionEvent_partyInfo`. It reads the result columns `partyType`, `point`, and `userDiffPercent`, then queues the PartyInfo ACK. The current Server code also catches stored-procedure exceptions and returns an empty list, so a DB-side procedure/schema failure can present as an empty event dataset rather than a missing handler.

The Server source additionally contains a separate direct query to `GameDataCompetitionEvent_PartyPointGathering` for Team Point Gathering; that is not proven to be the same data source used by Party Info. Do not edit this table to fix the parent Event Map without inspecting the stored procedure body and Client parser contract.

The tracked main DB reference dump currently contains only database creation statements, not the `tr_game_db` table/procedure payload. Therefore the actual deployed procedure definition and rows cannot be inspected from this repository snapshot.

### Today Game

`Handle_TodayGameInfo` directly queues `CompetitionEvent_TodayGameInfo`. The current serializer is hardcoded: one entry, fixed numeric fields, start timestamp = server local `DateTime.Today`, end timestamp = next day, and fixed trailing fields. No DB query or event schedule table is consulted by this handler. A DB-only edit cannot change this response as currently implemented. Before replacing it, the R188607 Client ACK parser and authoritative event schedule/data source must be proven; the current fixed body is not evidence of a correct R188607 data contract.

## What is and is not established

- Confirmed: both raw1280/logical598 and raw1682/logical301 requests have existing dispatch and response serializers in source.
- Confirmed: Party Info depends on `usp_competitionEvent_partyInfo`; its exception path can yield an empty list.
- Confirmed: Today Game currently does not read DB-backed schedule data.
- Not confirmed: whether the AgentServer actually queued these ACKs in the user's logged session; the supplied log has no corresponding response-queue trace.
- Not confirmed: whether the Client accepted either current ACK body or whether either response populates the visible Event Map.
- Not confirmed: stored procedure body, actual schedule/config table, data rows, and runtime DB values.
- Not proven: either request is the sole parent-map bootstrap. Keep this separate from raw2170 Auction and raw2184 PointGathering child paths.

## DB-first next action

Run the read-only script:
`database/diagnostics/G01_competition_event_map_readonly.sql`

It checks the exact PartyInfo stored procedure definitions, the table/column metadata referenced by current source, current party-point/sub-party rows, and the names of candidate event/schedule tables. No data is modified.

Only after inspecting these results should a reversible DB value change be proposed. Do not change PartyType 146/148/149 again: the user already tested those values and Event Lobby root opened without the Map content appearing.

## Next protocol discriminator

Add/collect same-session response evidence for logical ACKs 599 (Party Info) and 302 (Today Game), then compare their bodies to the R188607 receive-side parsers. If requests are dispatched but ACKs are not queued, inspect the exact runtime exception/dispatch route. If ACKs are queued and the Client rejects or ignores them, trace parser field order and the real event data contract before changing serialization.

No Server code, DB row, stored procedure, PartyType, or packet serializer was changed in this checkpoint. No build, live DB test, or live Client test is claimed.
