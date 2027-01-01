# Task53 — R187237 GuildMatch RegistMatch Trace Instrumentation

## Scope

Add metadata-only diagnostics for the previously unobservable client-to-server packed room registration request and the RoomServer readiness decision. This is instrumentation only: no packet route, opcode resolver approval, serializer, or gameplay condition was changed.

## Changes committed

1. AgentServer/AgentServer.Network/GuildMatchProtocolTrace.cs
   - Added inner room wire 1348 to the metadata event allowlist.
   - The Event sink still applies CaptureRedactionPolicy and writes event metadata only.
   - No body bytes, account identifiers, guild identifiers, or password-bearing content are added.

2. AgentServer/AgentServer.Packet/GameRoomHandle.cs
   - In Handle_PackedRoomWrap, identify inner wire opcode 1348.
   - Emit event ROOM_INNER_REGIST_MATCH_REQ_REACHED with body length (frame length minus 2-byte inner opcode and 1-byte sequence trailer) and fixed detail outerWire=1885;dispatch=RoomServer.
   - Removed UserID from the generic packed-room debug line. The original request body remains forwarded unchanged to RoomServer.

3. RoomServer/RoomServer.Packet/RoomServerHandle.cs
   - Handle_StartGuildMatching now names the computed readyNonMasterCount and requiredPartyMembers values.
   - Logs mode, room ID, room kind, both counts, and canStart before broadcasting the existing GameRoom_StartGuildMatching response.
   - The readiness formula and response behavior are unchanged.

4. tools/tests/guildmatch_r187237_raw_dispatch_acceptance.js
   - Added static assertions that inner 1348 is traced as metadata only.
   - Added assertions that the RoomServer readiness decision is logged.
   - Updated the event allowlist assertion to include 1348.

## Expected next-run interpretation

- No ROOM_INNER_REGIST_MATCH_REQ_REACHED event: client did not send inner 1348 to AgentServer, or the packed-room envelope did not reach this handler.
- Event exists but no RoomServer readiness log: AgentServer forwarded the request, but RoomServer dispatch/translation did not reach Handle_StartGuildMatching.
- RoomServer log shows canStart=false: the database GuildMatchPartyMemberCount setting or ready-player count prevented the client from entering the subsequent start-search request path.
- RoomServer log shows canStart=true and ClientConnection logs inner opcode 300: the client should execute onRecvGuildMatchRegistMatchOK; if raw 1459 then appears, the existing AgentServer raw-stage gate is the next blocker.
- Raw 1459 reaches AgentServer: current code still withholds it in Handle_UnmappedStageRequest pending explicit route/mapping approval.

The expected event file is Logs/Agent/guildmatch_r187237_events.tsv. The RoomServer readiness line is in the RoomServer log.

## Safety boundary

- No new packet body capture.
- No raw 1459 dispatch change.
- No RX mapping 1459 → 1216 activation.
- No TX mapping 620 → 1150 activation.
- No ACK646, raw80, or ACK1991 changes.
- No claim of successful build or live client acceptance.

## Related findings

See [Task52](../Task52/Task52_R187237_GuildMatch_RegistMatch_to_SearchingParty_Start_Chain.md) for the complete client/server sequence and the two pending runtime gates.
