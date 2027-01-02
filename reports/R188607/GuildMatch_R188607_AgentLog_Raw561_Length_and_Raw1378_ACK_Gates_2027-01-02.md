# R188607 GuildMatch AgentServer trace — raw561 length gate and raw1378 ACK gate (2027-01-02)

## Source capture and scope

- User-provided file: `diagnostics-20270102(5).log`.
- Capture has an AgentServer start record only: `profile=R188607`, baseDirectory `C:\\Users\\PC\\Desktop\\sa\\Talesrunner-R187237-MAIN\\bin\\`.
- Connection `2c3f9c0a-000001`, session `632422862`, userNum 1. It closes at 19:56:11.095 with `ErrorClosed('An existing connection was forcibly closed by the remote host')`, while `login=True inGame=False room=0`.
- This file contains no RoomServer process/log records, no `PRF1` parse result, no raw824 packed-room request, and no ENTER_ROOM_ACK/new-room-user ACK evidence. It cannot validate the earlier Agent→Room marker or 16-byte room-ACK changes.
- No process commit/build SHA is recorded by the startup line; the baseDirectory alone does not identify which Git revision produced the running binaries.

## Observed packets

- 19:55:58.795 RX raw1378, logical1378, map=False, payloadBytes=3.
- 19:55:58.802 RX raw561, logical561, map=False, payloadBytes=11.
- 19:55:59.586 RX raw869, logical798, map=True, payloadBytes=7.
- 19:56:02.085 RX raw1590, logical1204, map=True, payloadBytes=9, followed by Agent TX raw1590/logical1204 at 19:56:02.091.
- Repeated raw1886/logical1122 Farm requests are mapped; TX raw1105/logical1958 is submitted in response paths around 19:56:02–19:56:10. This proves Agent-level Farm request/response traffic only; it does not prove a Farm room join or RoomServer entry.
- raw2372 is also received unmapped at 19:55:57.043; its R188607 native name is `eServer_SHOWLESS_POPUP_WINDOW_SET_TIME_REQ`, unrelated to room entry.

## Correct interpretation of raw561 and raw1378

Do not treat `map=False` as proof that either packet was dropped. On the verified active branch, `AgentServer/AgentServer.Network.Connection/ClientConnection.cs` explicitly intercepts raw561 and raw1378 for R188607 before the shared logical-opcode switch:

- raw561 → `GuildMatchR188607Handle.HandleProtocol(...)`.
- raw1378 → `GuildMatchR188607Handle.Handle_GetGuildInfoRequest(...)`.

The resolver's `map=False` only says there is no ordinary table translation for those special raw-dispatch routes.

### raw561 — a likely body-length/parser gate mismatch

- The capture records `payloadBytes=11` for raw561. The receive buffer includes the 2-byte opcode and final sequence byte.
- `GuildMatchR188607Handle.GetBodyLength(packet)` returns `packet.Length - 3`, therefore this captured frame implies an 8-byte body.
- Current `TryHandle` immediately returns false when `bodyBytes < 10`, before it examines headerTag, headerAux or subCommand. `HandleProtocol` then logs `R188607 GuildMatch protocol packet not recognized ... legacy_fallback=blocked`.
- This is a source/log correlation indicating the captured raw561 frame cannot enter the current parser branch if the logged payloadBytes corresponds to the exact decrypted buffer passed to it. The file does not contain the normal Serilog warning, so the runtime warning itself remains unobserved.
- Do not change the parser minimum or infer a 2-byte/4-byte subcommand from this one frame. First compare the exact Client-side raw561 writer/body contract and the AgentServer application log around 19:55:58.802.

### raw1378 — handler is reached, but no ACK submission is visible

- A 3-byte frame implies an empty body under the current framing rule, matching `Handle_GetGuildInfoRequestCore`'s expected request body.
- The shared core submits the R188607 raw ACK 1447 only when the account has a guild, `GuildMatchType` is 4 or 9, and the cached/reloaded GuildInfo has a matching guild number and non-empty guild name.
- No TX raw1447 appears in the connection's captured recent-packet list. The likely gate is therefore one of the account/mode/guild-info conditions, but this diagnostics file does not identify which one.
- Need the AgentServer Serilog line emitted by the handler around 19:55:58.795 (e.g. no guild, mode missing, guild data missing/mismatched) before changing code or DB.

## What this capture does not establish

- It does not prove whether the user was testing Farm, GuildWar, or both in this particular run.
- It does not prove that AgentServer→RoomServer carried a room-create/join message, that RoomServer accepted `PRF1`, or that the 16-byte extension was sent in ENTER_ROOM_ACK.
- It does not prove a successful GuildMatch path: raw869 is mapped but connection remains outside a room; no raw824 or room ACK appears.
- No DB, Client, resource, protocol mapping, or source code changes were made from this capture.

## Next decisive evidence

1. AgentServer application/console log for the same connection and times 19:55:58.7–19:56:00.0, to confirm the raw561 parser warning and exact raw1378 rejection gate.
2. RoomServer log for 19:55:45–19:56:15 from the same test. Correlate by session/user and look for Agent→Room profile marker parsing, room create/join, `ENTER_ROOM_ACK`, and raw664 if it recurs.
3. For the raw561 parser mismatch, re-open the R188607 Client writer/callsite for `eServer_GUILDMATCH_PROTOCOL` and compare the exact 8-byte body captured against the current 10-byte minimum. Do not relax validation speculatively.

G01 Atelier remains the active implementation queue; this is a separately recorded GuildMatch side investigation, not a priority change.
