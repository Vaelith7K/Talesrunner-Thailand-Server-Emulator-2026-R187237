# Task 33 — GuildMatch Zone-Time Response and Waiting-Room Entry Trace

**Repository:** `Vaelith7K/Talesrunner-Thailand-Server-Emulator-2026-R187237`  
**Branch:** `work/r187237-room-inner-opcode-compat`  
**Target server/client profile:** R187237  
**Date:** 2026-12-07

## 1. Corrected finding: server-time handling already exists

The R187237 client sends raw opcode 217, which resolves to logical `eServer_GET_SERVER_TIME_REQ = 716`.

The existing `ClientConnection.HandleReceived` dispatches logical 716 to:

```csharp
LobbyHandle.HandlePingTime(this, 1, b);
```

For a normal logged-in account, `HandlePingTime` submits one `PingTime` response for that request. `PingTime` writes logical ACK opcode 1287 and one 64-bit timestamp. The R187237 manifest maps this response to raw wire opcode 190, whose descriptor is `b8`.

Therefore, repeated raw 217 entries in the supplied log are not evidence of retries or missing time responses. Each row must be treated as an independent zone-selection request, as specified by the user. The supplied RX-only log does not contain enough information to establish whether the corresponding S->C raw 190 was prepared for each click.

## 2. Trace changes

No opcode values, request bodies, ACK bodies, mode values, or room-creation behavior were changed.

| File | Diagnostic change |
|---|---|
| `AgentServer/AgentServer.Network/GuildMatchProtocolTrace.cs` | Capture C->S raw 217; capture S->C raw 190; calculate ACK 190 body as 8 bytes with no trailing sequence byte; capture raw 448 metadata only and redact its body because MAKE_ROOM can contain a password |
| `AgentServer/AgentServer.Network.Connection/ClientConnection.cs` | Record `217_SERVER_TIME_HANDLER_REACHED` before the existing `HandlePingTime` call |
| `AgentServer/AgentServer.Packet/GameRoomHandle.cs` | Record GuildMatch MAKE_ROOM handler entry, explicit rejection reasons for guild identity / unregistered room kind / unavailable RoomServer, and return from the RoomServer-forward call |
| `tools/tests/guildmatch_entry_response_trace_acceptance.js` | Add static acceptance assertions for the zone-time and room-entry trace chain |
| `.github/workflows/r187237-room-compat-build.yml` | Run the new acceptance script |

The raw 448 packet bytes are intentionally redacted. The existing `MAKE_ROOM parsed` log and new fixed-label milestones retain the room kind, map/options metadata and processing outcome without recording room name or password.

## 3. Runtime interpretation

For each zone click, correlate rows by `connection_id` and timestamp:

1. C->S raw 217 — that zone selection requested server time.
2. Event `217_SERVER_TIME_HANDLER_REACHED` — the logical time handler was reached.
3. S->C raw 190 — the server prepared the 8-byte timestamp ACK. This trace is captured before encryption and is not proof of socket delivery or client receipt.
4. C->S raw 448 — the client requested room creation. Its body is redacted in the trace.
5. Event `448_GUILDMATCH_MAKE_ROOM_REACHED` — the MAKE_ROOM parser succeeded and identified RoomKindID 79.
6. Event `448_GUILDMATCH_CREATE_REJECTED` — the detail identifies the server-side rejection gate.
7. Event `448_GUILDMATCH_ROOMSERVER_FORWARD_CALL_RETURNED` — the AgentServer RoomServer-forward call returned; this does not by itself prove that RoomServer accepted or created the room.

Interpretation:
- If a 217 request has no corresponding 190 trace, inspect the handler/send path for that specific request.
- If 190 is present but no 448 follows, the next boundary is the client's time-ACK callback/state transition, not a presumed retry.
- If 448 appears and the handler rejects it, use the event reason.
- If the RoomServer-forward call returns but the room is not created, inspect the RoomServer response path next.

## 4. Source validation and CI

Ten source-consistency assertions passed against the current branch, covering:
- 217 -> 716 dispatch to `HandlePingTime`;
- one normal `PingTime` ACK construction per handler call;
- the 64-bit timestamp body;
- raw 217 / 190 mapping and the `b8` descriptor;
- correct trace boundaries for the ACK's no-sequence body;
- redaction of raw 448;
- MAKE_ROOM handler milestones and raw 448 -> logical 775 mapping;
- acceptance test inclusion in CI.

These are source assertions, not execution of the Node acceptance test or a C# build.

GitHub Actions runs for the latest commit failed before any job step ran; the Jobs API returned an empty `steps` array. This is not evidence of a source compile failure, but it also does not establish a successful build.

## 5. Runtime version note

The supplied runtime line says `GET_GUILD_INFO_ACK sent`. The current branch handler's diagnostic wording is `GET_GUILD_INFO_ACK write submitted to connection actor`. The supplied log therefore does not demonstrate that the currently updated branch build was running. Use the latest branch build before collecting the new trace.

## 6. Next gate

Build and deploy the latest branch, enable protocol diagnostics, click Friendly War and then several Zone War zones as usual, and inspect:

- `Logs/Agent/guildmatch_r187237_trace.tsv`
- `Logs/Agent/guildmatch_r187237_events.tsv`
- AgentServer log around the same timestamps

Do not interpret multiple 217 rows as retries. Compare each individual click's 217 request with its 190 response and check whether the client then emits raw 448.
