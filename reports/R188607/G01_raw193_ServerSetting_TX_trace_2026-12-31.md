# G01 — raw193 ServerSetting TX submission trace

Date: 2026-12-31
Target: R188607 / TypeID47 / 2025 Atelier
Branch: `work/r187237-room-inner-opcode-compat`

## Why this trace was added

The latest user-provided AgentServer excerpt (20:21:01–20:21:09) contains ordinary Lobby requests and responses, but no login-time Type47 ServerSetting marker, no raw193 receive line, no EventChannel request, no raw2117 schedule request/ACK, and no raw207 QuickJoin request. This excerpt therefore cannot establish whether the Client received the `useCompetitionEvent=34` setting or even entered the EventChannel path.

The existing login diagnostic `TraceR188607Type47ServerSetting` reports the in-memory setting snapshot and cached packet size before the send. It does not independently prove the byte[] TX path resolved logical1200 to raw193 and submitted the expected packet.

## Change committed

In `AgentServer/AgentServer.Network.Connection/ClientConnection.cs`, the R188607-only `SendAsync(byte[])` path now emits a targeted line after `Tcp.Write` submission when the logical opcode is `eServer_GET_SERVERSETTING_INFO_ACK` (logical1200).

The line includes:
- connection and user;
- logical opcode and resolved raw opcode;
- whether TX mapping applied;
- logical payload and framed packet byte counts;
- exact logical payload hex before opcode translation/encryption.

Expected R188607 values:
- logical opcode: 1200 (`B0-04`);
- wire raw opcode: 193;
- map: true when broad TX mapping is enabled.

Because the trace prints the logical payload, the settings key/value entries can be inspected to confirm whether `useCompetitionEvent` and value `34` are actually present in the outgoing body.

## Interpretation of the supplied 20:21 excerpt

Observed:
- normal lobby initialization traffic (Storage, ItemCollection, Mission, StatSystem, Community, etc.);
- no `TraceR188607Type47ServerSetting`;
- no `R188607 ServerSetting TX submitted`;
- no raw193 / raw2117 / raw207 lines.

The absence from this excerpt is not proof the packets were never sent; it may simply begin after login or omit earlier lines. Do not infer a missing server setting from a partial log.

## Next capture and decision

After rebuilding/restarting AgentServer with this commit, capture the complete login section for one fresh R188607 connection, including:

```
TraceR188607Type47ServerSetting ... key=useCompetitionEvent ...
R188607 ServerSetting TX submitted ... logical=1200 raw=193 map=true ... logicalPayloadHex=...
```

Then:
1. If the marker says `ServerOnly`, `Missing`, or value does not parse to 34, inspect the read-only DB diagnostic and correct only the confirmed setting row/visibility.
2. If it says `ClientVisible`, value 34, and TX is logical1200 → raw193 with the key/value in payload, this proves Server submission only. Next inspect Client raw193 receive/parse and map-complete flag before the TypeID47 pre-factory gate at `0x1410620D0`.
3. If raw193 is correctly sent and Client passes the pre-factory gate, continue with the EventChannel root/descriptor loader. Do not change RoomKinds, PartyType, schedule row ID, dates or the raw2117 serializer based on this evidence alone.

## Verification boundary

This commit is instrumentation only. No C# build, GitHub Actions run, DB query, raw193 runtime capture, Client receive test or live EventChannel test is claimed.
