# G01 Atelier — SelectMode QuickJoin route and missing Server RoomKind blocker

Date: 2026-12-31  
Client: R188607 `trgame_unpacked(1).exe`  
Client SHA-256: `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`  
Server branch: `work/r187237-room-inner-opcode-compat`

## 1. Why the 15:59 → 16:00 test did not open a map

The user's test confirms that the UI time label changes from `--:--` back to the current hour when the clock reaches 16:00, but no Atelier map opens.

This is consistent with the Client's separate paths:
- raw381 / logical546 updates the lobby `ScheduleInfo` timestamp text through Client schedule object `+0x9700`. It is not the room-entry command.
- raw2117 / logical2125 parses the Season Channel Schedule rows and reaches the EventChannel receiver callback. Its consumer updates named status controls such as `Win%d`, `Lose%d`, `Alarm%d`, `Mission%d`, `RewardBtndis` and `ObjectView`; this is not the SelectMode QuickJoin builder.
- The Atelier `Join_1`…`Join_10` resource entries specify a static MapNum/RoomKind tuple. Their entry is performed through QuickJoin raw207.

Neither the raw381 time-label refresh nor changing the local clock supplies missing Server RoomKind metadata.

## 2. Exact Client SelectMode class and click/QuickJoin method

Binary RTTI and vtable cross-reference:
- Type descriptor: `.?AVCTREventChannelSelectModeDlg@@` at file offset `0x2902F48`.
- Its relevant Complete Object Locator has signature 1, type descriptor RVA `0x2903B38`, class hierarchy RVA `0x264C4C0`, and self RVA `0x264C5F0`.
- Vtable[-1] pointer is stored at file offset `0x1E89758` and points to VA `0x14264C5F0`.
- The vtable begins at VA `0x141E8A360` (file offset `0x1E89760`).
- Vtable slot `+0x28` (sixth pointer entry, zero-based slot 5) points to method `0x140D4F630`.

The method's per-entry processing path:
1. Uses the selected SelectMode entry object and its stored RoomKind/Map fields.
2. Calls `0x140D530A0` with the entry's RoomKind-related key(s) to get the configured MaxUser from the Client PlayerCount cache.
3. Passes that returned MaxUser into the Client QuickJoin packet builder `0x140739F50`.
4. The Client QuickJoin builder serializes the raw207 request and submits it through the Client network submission routine `0x1406E8F90`.

This identifies the method as the SelectMode QuickJoin path by its typed vtable placement, RoomKind/Map entry reads, PlayerCount lookup and raw207 builder call. It does not by itself prove that a particular visible GUI control instance is registered to this method; the exact Join_1…Join_10-to-listener binding remains a separate UI registration edge.

## 3. raw207 body is the Server RandomEnterRoom request

The builder `0x140739F50` writes:
- outer logical opcode word `0x00CF` (the R188607 mapping resolves it to raw207);
- RoomKind ID (Int32);
- three one-byte values;
- MapNum (Int32);
- MaxUser from the Client's PlayerCount cache (Int32).

The current Server handler `GameRoomHandle.Handle_RandomEnterRoom` reads the same body shape:
- `roomkindid = ReadLEInt32()`;
- three bytes;
- `mapnum = ReadLEInt32()`;
- one trailing Int32.

The current Server reads but does not use the trailing MaxUser DWORD in this handler. Therefore a missing PlayerCount row makes the Client getter return zero and places zero in the request tail, but it is not a Client-side gate that prevents the raw207 request from being built. It is not the proven reason for a stage button to be hidden.

raw220 / `COMPETITION_EVENT_PARTY_JOIN_REQ` is a separate Competition PartyJoin path. Do not route Atelier Join_1…Join_10 through PartyJoin merely because both are in the Competition Event family.

## 4. Confirmed Server-side empty-room creation blocker

Current Server source:
- `AgentServer/AgentServer.Holders/RoomHolder.cs` loads `RoomKindInfos` only from stored procedure `usp_getRoomKindID`, projecting RoomKindID, GameMode, Channel and PlayMode.
- The same loader fills `RoomKindPlayerNum` only from `EssenCompetitionEvent_PlayerCount WHERE fdUse=1`.
- `GameRoomHandle.Handle_RandomEnterRoom` first searches existing rooms matching the requested RoomKind and MapNum. If no suitable room exists it calls `TryCreateRoomForQuickJoin`.
- `TryCreateRoomForQuickJoin` immediately returns false when `RoomHolder.RoomKindInfos.TryGetValue(roomkindid, out value)` fails; it logs `Invalid RoomKind ID`. The handler then sends `GameRoom_RandomEnterRoomError`.
- Only after finding RoomKindInfo does the Server evaluate whether it is an Event room (Channel 61 or an applicable competition PlayerCount room), and forward creation to RoomServer.

The user's latest Navicat output, recorded in `G01_Atelier_RoomKind_Resource_Parameters_2026-12-30.md`, found no `essenroomkindid` or `essencompetitionevent_playercount` rows for Atelier RoomKinds 392–400 and 402. Existing nearby rows 381–386 are GameMode54 / Channel61 / PlayMode3, but those values do **not** prove the correct metadata for Atelier 392–402.

Therefore, on the empty-room path, the missing RoomKindInfo rows are a **confirmed Server-side blocker**. This is a room-entry/create issue, not proof of a lobby button visibility issue.

## 5. What is and is not established

**Confirmed**
- 15:59/16:00 display change is the raw381 ScheduleInfo path; it does not invoke QuickJoin.
- The SelectMode dialog class is `CTREventChannelSelectModeDlg`; vtable slot +0x28 points to `0x140D4F630`.
- The QuickJoin method queries PlayerCount MaxUser and calls raw207 builder `0x140739F50`.
- The Server's raw207 handler uses the RoomKind/Map fields and fails empty-room creation when `RoomKindInfos` has no row.
- The user's DB query found no RoomKindInfo or enabled PlayerCount rows for 392–400/402.

**Not confirmed**
- That every Join_1…Join_10 control is already bound and clickable in the running GUI.
- The official GameMode/Channel/PlayMode for each Atelier RoomKind.
- The official Min/Max/Use values for each Atelier PlayerCount row.
- Whether each raw207 attempt is reaching AgentServer in the user's current running build.
- Whether MapInfo rows are complete enough for the subsequent room/game loading stage.

## 6. Safe next diagnostic; no guessed database seed

When testing one stage button, correlate the same connection/session for:
1. Client request RX raw207 (logical QuickJoin) and its body values: RoomKind, MapNum, tail MaxUser.
2. Existing Server logs `Invalid RoomKind ID` or `Creating quick-join room kind=...`.
3. If forwarded to RoomServer, its response / map-load result.

Interpretation:
- No raw207: stay on the Client GUI control binding/visibility path; database room creation has not yet been reached.
- raw207 followed by `Invalid RoomKind ID`: the missing `essenroomkindid` row is the immediate blocker.
- RoomKind exists but Server refuses the room because event/capacity conditions are absent: inspect the exact loaded Channel and PlayerCount row, not guessed values.
- Room is created but loading fails: proceed to MapInfo 5314, 5315, 80301, 80302, 5316, 5317 and 5318.

Do not copy the 381–386 values into Atelier rows without a reversible, controlled test and explicit confirmation of the expected fields. The Client `atelier_roominfo.txt` defines MapNum/RoomKind/RoomMode/TeamMode and item-mode fields; it does not define the Server's GameMode/Channel/PlayMode or Min/Max player counts.

No Server source, Client binary/resource, DB row, RoomKind value or schedule value was changed in this investigation. No build, Actions run or live raw207 test is claimed.


## 7. Live runtime confirmation — ID-first raw2117 payload captured (2026-12-31, 16:25:54)

The user's rebuilt AgentServer log now includes the diagnostic payload hex for the exact Schedule ACK:

```text
R188607 SeasonChannelSchedule TX submitted connection=a354054c-000001 userNum=1 logical=2125 raw=2117 map=true payloadBytes=93 frameBytes=103
logicalPayloadHex=4D-08-01-00-00-00-01-00-00-00-13-00-32-30-32-36-2D-30-31-2D-30-31-20-30-30-3A-30-30-3A-30-30-13-00-32-30-39-39-2D-31-32-2D-33-31-20-32-33-3A-35-39-3A-35-39-27-00-33-39-32-2C-33-39-33-2C-33-39-34-2C-33-39-35-2C-33-39-36-2C-33-39-37-2C-33-39-38-2C-33-39-39-2C-34-30-30-2C-34-30-32
```

Decoded layout:
- Logical opcode: `0x084D` = 2125.
- Row count: Int32 = 1.
- Row ID: Int32 = 1, immediately after row count.
- Start length: UInt16 = 19; Start = `2026-01-01 00:00:00`.
- End length: UInt16 = 19; End = `2099-12-31 23:59:59`.
- RoomKinds length: UInt16 = 39; RoomKinds = `392,393,394,395,396,397,398,399,400,402`.
- The field sizes total 93 payload bytes, matching the Server diagnostic. The outer mapped wire opcode is raw2117 and `map=true`.

**Runtime conclusion:** the ID-first correction is now confirmed in the actual rebuilt AgentServer logical payload, not merely from source inspection. The serializer, row ID, Start/End and Atelier RoomKinds list should not be changed again on the basis of the prior field-order concern.

Other same-session EventChannel traffic:
- RX raw957 / logical65 `COMPETITION_EVENT_PARTY_USER_INFO_REQ`; Server queued `Handle_PartyUserInfo_REQ` with status=0, partyType=148, subPartyType=0.
- RX raw1280 / logical598 `COMPETITION_EVENT_PARTY_INFO_REQ`.
- RX raw1682 / logical301 `COMPETITION_EVENT_TODAY_GAME_REQ`.
- The log also records the one-row EventType34 SeasonChannelSchedule configuration containing all ten RoomKinds.

**Not observed in the supplied excerpt:** RX raw207 / logical QuickJoin. Thus there is still no live evidence that a Join control emitted a room-entry request. The raw207/RoomKind auto-create blocker remains conditional on such a request reaching AgentServer; do not insert guessed `essenroomkindid`, PlayerCount or MapInfo rows merely because the schedule ACK is now correct.

**Next boundary:** keep the Schedule serializer fixed. Diagnose the remaining UI/control path until an actual Join action is emitted; only then correlate raw207 RoomKind/MapNum with `Invalid RoomKind ID` or successful room creation. If raw207 does arrive in a later complete capture, preserve its complete body and same-session Server result. No Server source handler, DB data, schedule row, Client binary or resource was changed by this runtime test. This log confirms AgentServer TX payload construction and submission; it does not independently prove Client-side receive/parse or visible rendering.
