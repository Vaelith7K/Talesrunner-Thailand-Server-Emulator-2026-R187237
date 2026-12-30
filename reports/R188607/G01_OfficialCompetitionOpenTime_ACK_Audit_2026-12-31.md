# G01 — Official Competition Open-Time ACK Audit

- Date: 2026-12-31
- Target Client: R188607
- Server branch: `work/r187237-room-inner-opcode-compat`
- Scope: trace the current handler and serializer associated with the Lobby channel time display (`--:--` versus the expected Atelier schedule `04:00–04:59`).
- Verification: GitHub source inspection only. No source, DB, runtime config, build, or live Client was changed/tested.

## 1. Confirmed active server path

Source: `AgentServer/AgentServer.Packet/LobbyHandle.cs`, method `Handle_GetOfficialCompetitionOpenTime`.

The handler:
1. Reads and discards one LE Int32 from the request body.
2. Sends `new GetOfficialCompetitionOpenTime_ACK(last)`.

Source: `AgentServer/AgentServer.Packet.Send/GetOfficialCompetitionOpenTime.cs`, serializer `GetOfficialCompetitionOpenTime_ACK`.

The serializer writes:
- logical opcode `eServer_CHANNEL_INFO_ACK`;
- four Int32 values, in order: `1, 0, 0, 0`.

The serializer does not consult `tblServerSettingInfo`, `CompetitionEventPeriod_StartDateTime`, `CompetitionEventPeriod_EndDateTime`, `essensmartchannelschedule`, or another schedule holder. Therefore the current ACK body is a fixed constant, independent of the configured event period.

## 2. R188607 routing collision

The existing R188607 protocol collision report records:
- R188607 raw request `1463` is mapped to legacy logical `1811` (`CHANNEL_INFO_REQ`).
- That logical value dispatches to `LobbyHandle.Handle_GetOfficialCompetitionOpenTime`.
- This is an identity/collision compatibility route, not proof that the legacy handler's request/response body matches the R188607 Client's intended EventChannelRenewal protocol.
- The related collision report explicitly distinguishes the EventChannelRenewal request family from this legacy channel-info route.

The previously recorded R188607 TX mapping associates logical ACK `2055` with raw wire `350`; however, this audit did not recover the Client-side parser for that ACK and does not establish the semantics of the four Int32 fields.

## 3. What this proves — and does not prove

**Confirmed**
- The server sends a fixed four-Int32 body `1,0,0,0` for this handler.
- The handler ignores the request's one Int32 value.
- No event start/end schedule is read by this serializer.
- The R188607 raw1463 collision reaches this legacy handler through logical1811.

**Not proven**
- Which ACK field represents enabled/valid state, start hour, end hour, day mask, count, or another value.
- Whether the Client's visible `04:00–04:59` text is populated from this ACK or from a separate EventChannelRenewal request/response.
- Whether the before-open `--:--` display is a deliberate local Client gate or a missing/invalid server response.
- Whether changing the four values would make the Atelier page display the desired schedule.

## 4. Decision

Do **not** replace any zero with `4` or `5` yet. That would be an unsupported body-layout guess and could corrupt a legacy channel-info response.

The next decisive evidence is the R188607 receive-side parser for logical `CHANNEL_INFO_ACK` / raw `350`, including the four field reads and the UI state that consumes them. Separately, trace whether the Atelier UI's `04:00–04:59` text reads this state or a different EventChannelRenewal state. Only then introduce a profile-isolated/configurable schedule source if the proven parser contract requires one.

## 5. Relevant source paths

- `AgentServer/AgentServer.Packet/LobbyHandle.cs` — `Handle_GetOfficialCompetitionOpenTime`
- `AgentServer/AgentServer.Packet.Send/GetOfficialCompetitionOpenTime.cs` — fixed ACK serializer
- `reports/R188607/R188607_Lobby_Event_Protocol_Collision_Addendum.md` — raw/logical collision distinctions
- `reports/R188607/R188607_EventChannelRenewal_Bootstrap_Trace.md` — separate EventChannelRenewal UI loader; does not prove this ACK supplies its schedule

## 6. Test boundary

No implementation change made. No SQL applied. No services restarted. No Release build or live Client test performed.
