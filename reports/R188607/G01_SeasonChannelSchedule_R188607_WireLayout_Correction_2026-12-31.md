# G01 — R188607 Season Channel Schedule ACK Wire-Order Correction

- Date: 2026-12-31
- Target Client: R188607
- Client executable: `trgame_unpacked(1).exe`, 50,590,720 bytes
- SHA-256: `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`
- Server repository: `Vaelith7K/Talesrunner-Thailand-Server-Emulator-2026-R187237`
- Branch: `work/r187237-room-inner-opcode-compat`
- Scope: correct the season-channel schedule row serializer to match the R188607 receive parser while preserving the historical wire layout for other Client profiles.

## 1. Client-side receive contract — confirmed from binary

The R188607 main `CNetClientManager::dispatchPacket` jump table is based at VA `0x1406E5B88` and indexes the 16-bit raw opcode minus 2.

- Raw ACK `2117` resolves to case VA `0x1406E51D3`.
- That case calls parser VA `0x1407B3180`.
- Opcode manifest cross-check: raw request `2116` = `eServer_SEASON_CHANNEL_SCHEDULE_REQ` (logical 2124); raw ACK `2117` = `eServer_SEASON_CHANNEL_SCHEDULE_ACK` (logical 2125).

Parser `0x1407B3180` reads:
1. Int32 row count.
2. For each row, three strings in order:
   - first string, stored in the Client row at offset `+0x00`;
   - second string, stored at `+0x20`;
   - third string, stored at `+0x40`.
3. Int32 row ID, stored at `+0x60`.

The parser constructs a `0x68`-byte row and advances by that stride. The three strings are read by helper `0x1406BC330`.

Helper `0x1406BC330`:
- reads a two-byte length using the generic packet reader with `r8d=2`;
- uses the decoded UInt16 length as the byte count;
- reads exactly that many payload bytes into the string and terminates the in-memory string.

Therefore the R188607 wire row contract is:

```
Int32 rowCount
repeat rowCount:
    UInt16 startByteLength
    byte[startByteLength] start
    UInt16 endByteLength
    byte[endByteLength] end
    UInt16 roomKindByteLength
    byte[roomKindByteLength] roomKinds
    Int32 rowId
```

The row ID is not the leading field.

## 2. Server-side writer cross-check — confirmed from source

`LocalCommons/LocalCommons.Network/PacketWriter.cs` implements `WriteAnsiFixed_intSize` by:
- calculating `TRAnsi.Encoding.GetBytes(value).Length`;
- converting that byte count to `short`;
- writing the short length;
- writing the encoded `TRAnsi` payload.

`NetPacket` creates its default PacketWriter with little-endian enabled. This matches the Client's two-byte length-prefix reader; the string length-prefix width/encoding was not the defect.

## 3. Confirmed pre-change mismatch

Before this correction, `AgentServer/AgentServer.Packet.Send/SEASON_CHANNEL_SCHEDULE_ACK.cs` serialized each row as:

```
Int32 rowId
start string
end string
roomKinds string
```

The R188607 parser instead expects the three strings and then the Int32 row ID. With the old row order, the Client interprets the low two bytes of the row ID as the first string length, then consumes following bytes at the wrong offsets. The row is therefore misaligned before its date/time and RoomKind strings can be parsed correctly.

This is a concrete server/client wire-format incompatibility. It is a stronger candidate for malformed/missing Season Channel schedule state than the unrelated `CHANNEL_INFO_ACK` raw350 body.

## 4. Implementation committed

### Serializer
`AgentServer/AgentServer.Packet.Send/SEASON_CHANNEL_SCHEDULE_ACK.cs` now has:
- the existing one-argument constructor delegating to the legacy layout;
- a second constructor with `useR188607WireLayout`;
- R188607 layout: Start, End, RoomKinds, Int32 Id;
- legacy layout unchanged: Int32 Id, Start, End, RoomKinds.

The existing date formatting, RoomKind list source, override-file behavior, row count, and ACK opcode were not changed.

### Profile-isolated send selection
`AgentServer/AgentServer.Packet/CompetitionEventHandle.cs` adds `SendSeasonChannelSchedule`, which selects the wire layout using:
`Client.Profile.ProfileId == "R188607"` (case-insensitive).

All six known schedule-send sites in that file now use the profile-aware helper:
- PartyJoin already-member path;
- successful PartyJoin path;
- active-event PartyUserInfo path;
- legacy PartyUserInfo path;
- login replay path;
- explicit Season Channel Schedule request handler.

This keeps R187237/other legacy profile serialization on its original layout. No opcode mapping or shared packet dispatch behavior was changed.

### Regression guard
Added:
`tools/tests/r188607_season_channel_schedule_wire_layout_acceptance.js`

The test checks:
- distinct R188607 and legacy serializer branches;
- exact field order for both branches;
- legacy one-argument constructor default;
- UInt16/TRAnsi string writer implementation;
- R188607-only profile guard;
- all six known schedule-send sites route through the helper;
- request raw2116 / ACK raw2117 mapping remains unchanged.

## 5. Relationship to Atelier's visible ScheduleInfo — evidence boundary

The Research resource `gui3/2025_atelier/lobby/2025_atelier_lobby.gui` (blob `5282d6ebec169a4de6b76452642d3c81837b2216`) contains a `StaticText` control named `ScheduleInfo`, with default text `00:00 ~ 00:00`.

The R188607 schedule ACK parser consumes exactly the three string fields that the Server schedule serializer supplies, and dispatches the parsed row collection through the Client's event-listener callback. This makes the malformed schedule ACK a strong candidate for the Atelier schedule display problem. The final native callback-to-`ScheduleInfo` control setter has not yet been independently followed end-to-end, so the direct UI binding is not marked fully proven.

## 6. Configuration and runtime boundaries

The correction changes field order only. It does not change:
- `CompetitionEventPeriod_StartDateTime` or `CompetitionEventPeriod_EndDateTime`;
- `competitionEventUsingRoomKind`;
- any event activation flag or database row;
- `Logs/Agent/season_schedule.txt` override precedence;
- any Client-local before-open/after-close display condition.

The user previously supplied a broad event period (2026-01-01 through 2099-12-31) and an older RoomKind allowlist without Atelier 392–400/402. This change does not append those RoomKinds. If the DB allowlist is still unchanged, Atelier RoomKind membership remains a separate configuration gap even after the packet row layout is fixed.

## 7. Verification

- GitHub commit readback: serializer, handler and acceptance script were fetched again from the working branch after the changes.
- In-memory source assertions against the read-back files: **16/16 passed**.
- The committed Node acceptance script has been added but was not executed as a local Node process in this session.
- No C# Release build was run.
- No DB update was performed.
- No AgentServer/RoomServer restart was performed.
- No live R188607 Client test or packet capture was performed.

## 8. Next proof/test step

After a consolidated Release build, restart AgentServer and open the Atelier/Event Channel with R188607. Capture raw ACK `2117` and verify each row decodes as:

`start | end | roomKinds | rowId`

Then confirm whether the Atelier `ScheduleInfo` control changes from its static `00:00 ~ 00:00` default to the expected `04:00 ~ 04:59` text. If the ACK now parses but the control remains unchanged, continue the final callback-to-control trace rather than changing the Channel Info raw350 serializer.

Do not mark live Client verification complete until the Client test and actual ACK body have been observed.


## 9. Follow-up: native ScheduleInfo renderer identified (Client binary)

A separate native UI updater was traced to VA `0x140170140`:
- It resolves the Atelier GUI control named `ScheduleInfo` using key string VA `0x141CD9C98`.
- It has a no-schedule text value `--:--` at VA `0x141CD9C90`.
- It also has the exact format template `{0:02}:{1:02} ~ {2:02}:{3:02}` at VA `0x141CD9C70`.
- The function builds the formatted four-field string and invokes the text-control setter through the control vtable at offset `+0x30`; it also contains a conditional path that sets the no-schedule placeholder.
- This is direct evidence for the renderer behind the user's observed `ScheduleInfo` formats, not merely a GUI default string.

Before formatting, this updater reads two 64-bit values from the object returned by singleton helper `0x14003B050`, at object offsets `+0x9708` and `+0x9710`. It uses those values with the Client clock state to form the time values passed to the formatter.

**Still unknown:** which parser/callback/configuration populates the manager's `+0x9708/+0x9710` values, and whether the row vector parsed by raw2117 ultimately writes those values. Thus the raw2117 wire-order correction remains a confirmed protocol fix, but its direct effect on the Atelier `ScheduleInfo` state is not yet proven. Do not invent a mapping from the ACK's three strings/row ID to the two manager fields.

### Next trace target
Trace writers/initialization for the singleton object's fields `+0x9708` and `+0x9710`, and continue the callback reached by raw2117 parser `0x1407B3180` (event-listener vtable offset `+0x2F18`, current slot target wrapper `0x141636910`). Correlate the callback with those two values before changing schedule time configuration or the raw350 ACK.


## 10. Follow-up: Atelier stage list / RoomKind allowlist gap (2026-12-31)

The hourly ScheduleInfo label is now visibly correct in the user's Client test. The remaining symptom is that the Atelier stages/maps are still not displayed. Keep this separate from the raw381 time display.

### Why raw2117 is the next stage-list candidate

- The Client's raw2117 parser at VA 0x1407B3180 reads each schedule row as three strings (Start, End, RoomKinds), then an Int32 row ID.
- The Server's `SEASON_CHANNEL_SCHEDULE_ACK` serializer obtains the third string from `ServerSettingHolder.ServerSettings.competitionEventUsingRoomKind`, unless the local override `Logs/Agent/season_schedule.txt` is present.
- The older allowlist supplied from the user's DB snapshot did not include Atelier RoomKinds 392–400/402. The code fallback also omitted those ten IDs.
- The R188607 Client's `atelier_roominfo.txt` defines the ten stage buttons with exactly these RoomKinds: 392,393,394,395,396,397,398,399,400,402.
- Thus the raw2117 RoomKinds string is a concrete stage-visibility candidate. This is not the same packet as raw381 ScheduleInfo, and no raw350 change is implicated.

### R188607-only compatibility change committed

File: `AgentServer/AgentServer.Packet.Send/SEASON_CHANNEL_SCHEDULE_ACK.cs`.

- Only when the packet is using the R188607 wire layout **and** active EventType is 34, the ServerSetting-backed RoomKind list is extended with the ten Client-resource RoomKinds.
- Existing comma-separated values and ordering are preserved; missing Atelier IDs are appended; duplicates are removed.
- Other Client profiles and other active EventTypes are unchanged.
- If `Logs/Agent/season_schedule.txt` provides rows, it retains precedence. We do not rewrite or silently append to those operator-owned rows because the meaning of their per-row IDs and row semantics is not proven.
- Added diagnostics log the source (ServerSetting vs override) and each actual outgoing row's Start, End, RoomKinds string, and whether it contains all ten Atelier RoomKinds.

### Acceptance coverage

- Updated `tools/tests/r188607_season_channel_schedule_wire_layout_acceptance.js` for exact ten-ID crosswalk, R188607 + EventType34 gate, append/deduplicate behavior, override precedence and outgoing row diagnostics.
- Added the test to the manual workflow `.github/workflows/r187237-room-compat-build.yml`.
- Renamed the raw381 workflow step to describe its now-recurring hourly behavior.
- No GitHub Actions run has been dispatched. The workflow is configured for manual `workflow_dispatch`; no execution result is claimed here.

### Important separate blocker: stage visibility vs stage playability

The list extension only addresses the Client's advertised RoomKind list. It does **not** create Server room metadata.

The previous user-returned Navicat snapshot still has:
- no `essenroomkindid` rows for 392–400/402 (AgentServer loads RoomKindInfo only through `usp_getRoomKindID`);
- no enabled `EssenCompetitionEvent_PlayerCount` rows for 392–400/402;
- no `tblMapInfo` rows for Atelier maps 5314, 5315, 80301, 80302, 5316, 5317, 5318.

Therefore a visible stage button may still fail when clicked or when the Server attempts to create an empty room. Do not infer or seed GameMode, Channel, PlayMode, Min/Max/Use or MapInfo rule values from Client fdRoomMode, MapOption or Summer control rows.

### Next live verification

After AgentServer Release rebuild and restart:
1. Open the Atelier/Event Channel to trigger raw2116 → raw2117.
2. Inspect logs:
   - `SeasonChannelSchedule profileLayout=R188607 activeEventType=34 source=ServerSetting ... autoAddedAtelierKinds=true`
   - row log `roomKinds=...` and `containsAtelierRoomKinds=True`.
3. If source is `Logs/Agent/season_schedule.txt`, inspect that exact deployed override file and its row strings; do not delete/edit it blindly.
4. Verify whether the ten Atelier stage buttons now display. If they do, keep the separate room-creation DB blocker open and test a stage click only after a guarded RoomKind/PlayerCount data plan is proven.
5. If there is no raw2117 receive/send log, determine whether the Client sent raw2116 at all before changing more server data.

No DB, event settings, local override file, RoomKindInfo, PlayerCount or MapInfo rows were changed by this patch.


## 11. User runtime capture: full RoomKinds already present; response order corrected (2026-12-31)

### Captured runtime output supplied by user

At 12:09:29 the Server recorded:

```
SeasonChannelSchedule profileLayout=R188607 activeEventType=34 source=ServerSetting entries=1 first=1 autoAddedAtelierKinds=false
SeasonChannelSchedule row id=1 start=2026-01-01 00:00:00 end=2099-12-31 23:59:59 roomKinds=392,393,394,395,396,397,398,399,400,402 containsAtelierRoomKinds=true
```

This changes the earlier working hypothesis:

- The active runtime `competitionEventUsingRoomKind` setting already contained all ten Atelier RoomKinds before the fallback append ran; that is why `autoAddedAtelierKinds=false`.
- The serializer used its `ServerSetting` source, made one row (ID 1), and logged the exact full RoomKinds string.
- Therefore, the tested runtime's missing-stage symptom is **not explained by an absent RoomKind allowlist**. Keep the ten-ID fallback as a compatibility safeguard for an unset/incomplete ServerSetting, but do not claim it was the fix for this particular test.

The request excerpt shows raw957 / logical65 `COMPETITION_EVENT_PARTY_USER_INFO_REQ`, followed by the schedule-constructor log. It does not show an incoming raw2116 request. In this code path, raw2117 is proactively sent by `Handle_PartyUserInfo` after the membership lookup, rather than being caused by an observed raw2116 in this excerpt.

### Response-order issue found in the exact active code

Before this correction, R188607 `Handle_PartyUserInfo` queued:
1. `CompetitionEvent_RoomKindPlayerNum`;
2. `SEASON_CHANNEL_SCHEDULE_ACK`;
3. `CompetitionEvent_PartyUserInfo`.

The other proven success/already-member PartyJoin branches send `CompetitionEvent_PartyUserInfo` first, then PlayerCount, then SeasonChannelSchedule. This is a concrete sequencing inconsistency and a plausible Client initialization/order issue, though not yet a proven native Client requirement.

Committed correction in `AgentServer/AgentServer.Packet/CompetitionEventHandle.cs`:

1. Trace the authoritative active-event PartyType/SubPartyType;
2. Queue `CompetitionEvent_PartyUserInfo` first;
3. If the player belongs to the event, queue `CompetitionEvent_RoomKindPlayerNum`;
4. Then queue `SEASON_CHANNEL_SCHEDULE_ACK`.

The change is R188607-only. PartyType=0 still receives only PartyUserInfo; no empty JoinOK is introduced. Non-R188607 behavior is unchanged.

### Targeted TX submission trace

Committed a narrow diagnostic in `ClientConnection.SendAsync(NetPacket)`. When an R188607 connection queues logical `eServer_SEASON_CHANNEL_SCHEDULE_ACK`, the code logs after `Tcp.Write` submission:

```
R188607 SeasonChannelSchedule TX submitted connection=... userNum=... logical=2125 raw=2117 map=... payloadBytes=... frameBytes=...
```

This confirms that the packet reaches the outer SendAsync/Tcp.Write submission path and shows the resolved raw wire opcode. It does not claim the remote socket or Client accepted/parsed it; that still requires a Client capture/visual test.

### Regression acceptance

Updated `tools/tests/r188607_season_channel_schedule_wire_layout_acceptance.js` to require:
- PartyUserInfo ACK before PlayerCount and SeasonChannelSchedule in the R188607 handler;
- targeted TX submission trace limited to the R188607 SeasonChannelSchedule ACK;
- the profile TX mapping resolution and log occurring after `_connection.Tell(Tcp.Write...)`.

The manual workflow already includes this test. Readback/source acceptance still needs to be executed against the latest commit; no Release build or post-order-change Client test has occurred yet.

### Other line in the same capture

At logout, after raw1012 / LOG_OUT_REQ, the Server logged:
`Incorrect number of arguments for PROCEDURE tr_game_db.usp_HuMongPickBoard_GiveItem; expected 4, got 1`.
This occurs after the stage-list exchange and is a separate logout-time stored-procedure contract defect, not an explanation for stage visibility. It is noted but remains outside the active G01 stage-list fix.

### Next proof step

Rebuild AgentServer Release and repeat the Event Channel open. Confirm the new `R188607 SeasonChannelSchedule TX submitted ... logical=2125 raw=2117` line. Then verify whether the stages display. If they remain absent despite the queued raw2117 and full RoomKinds row, stop changing the allowlist and continue with the Client's raw2117 receive/callback/UI consumer and the schedule row ID semantics, using captured packets/evidence rather than changing ID 1 by guess.


## 12. 2026-12-31 12:23 runtime excerpt — EventChannel trigger not present

The user supplied an AgentServer log excerpt beginning at 12:23:22 and ending at 12:23:35. Within this excerpt:

- No RX raw957 / logical65 `eServer_COMPETITION_EVENT_PARTY_USER_INFO_REQ` appears.
- No RX raw2116 / logical2124 `eServer_SEASON_CHANNEL_SCHEDULE_REQ` appears.
- No `R188607 Type47 gate writer queued` line appears.
- No `R188607 SeasonChannelSchedule TX submitted` line appears.
- The visible packet burst consists of general lobby/bootstrap and unrelated feature requests (storage, item collection, farm, puzzle, attendance, stat, shop, missions, etc.); it does not establish an EventChannel stage-list exchange.

This is negative evidence limited to the supplied excerpt only. It does not prove that the full session never sent these packets, nor that the Client rejected raw2117. There is no raw2117 TX evidence in this excerpt, so the Client receive/parser/UI path is not yet the next justified target.

### Current handler gate readback

The active R188607 branch of `CompetitionEventHandle.Handle_PartyUserInfo` currently:
1. Re-resolves membership against active `useCompetitionEvent` and clears PartyType/SubPartyType to zero if no matching persisted membership exists.
2. Builds the active-event PartyUserInfo rows and logs `R188607 Type47 gate writer queued ... partyType=... subPartyType=...`.
3. Queues PartyUserInfo first.
4. Queues RoomKindPlayerNum and SeasonChannelSchedule only inside `if (partyType > 0)`.

Therefore, the next live discriminator is the same-session sequence:
- Does RX raw957 occur when entering/opening the EventChannel?
- Does `R188607 Type47 gate writer queued` occur, and what are `partyType` and `subPartyType`?
- Does `R188607 SeasonChannelSchedule TX submitted` follow?

Interpretation:
- No raw957: the PartyUserInfo/Schedule path was not triggered in the captured interval; capture the actual EventChannel open/click interval before changing Server ACKs.
- raw957 + partyType=0: current code intentionally sends only PartyUserInfo; the positive-membership gate is the immediate blocker to PlayerCount/Schedule. Investigate the active EventType-34 membership source/configuration, not the RoomKinds allowlist.
- raw957 + partyType>0 but no TX trace: inspect SendAsync execution/disconnect/exception and verify the rebuilt AgentServer binary is the one running.
- TX trace present (expected logical=2125/raw=2117/map=true): only then proceed to capture the wire payload/Client receive and trace the Client parser/UI consumer. The trace proves Tcp.Write submission, not remote receipt.

No source, DB, opcode, RoomKind allowlist, schedule row ID, or Client resource was changed in response to this excerpt. Existing complete runtime RoomKinds row (392,393,394,395,396,397,398,399,400,402; row id=1) remains unchanged. Do not guess a replacement row ID or further modify the allowlist.


## 13. 2026-12-31 12:27:35 live EventChannel request and Schedule TX confirmation

User supplied a second runtime excerpt, now covering the actual EventChannel initialization moment. It gives a positive same-connection sequence:

```
12:27:35 RX raw=1015 logical=1513 ... eServer_ROOM_LIST_REQ
12:27:35 RX raw=957 logical=65 ... eServer_COMPETITION_EVENT_PARTY_USER_INFO_REQ
12:27:35 R188607 Type47 gate writer queued connectionId=3d951507-000001 session=-1735589613 user=1 ... partyType=148 subPartyType=0
12:27:35 SeasonChannelSchedule profileLayout=R188607 activeEventType=34 source=ServerSetting entries=1 first=1 autoAddedAtelierKinds=false
12:27:35 SeasonChannelSchedule row id=1 start=2026-01-01 00:00:00 end=2099-12-31 23:59:59 roomKinds=392,393,394,395,396,397,398,399,400,402 containsAtelierRoomKinds=true
12:27:35 R188607 SeasonChannelSchedule TX submitted connection=3d951507-000001 userNum=1 logical=2125 raw=2117 map=true payloadBytes=93 frameBytes=103
12:27:35 RX raw=1280 logical=598 ... eServer_COMPETITION_EVENT_PARTY_INFO_REQ
12:27:35 RX raw=1682 logical=301 ... eServer_COMPETITION_EVENT_TODAY_GAME_REQ
```

### What this proves

- The actual initialization interval does include raw957, so the prior 12:23 excerpt simply began too late for this request.
- The active R188607 Handler resolved the effective membership as PartyType 148 / SubPartyType 0. The positive PartyType gate therefore passed.
- The active ServerSetting schedule row is complete for Atelier, including all ten RoomKinds and row id=1.
- The Server reached ClientConnection.SendAsync's Tcp.Write submission for logical ACK 2125, resolved raw wire 2117 with mapping enabled, on the same connection id as raw957. This is stronger than merely constructing the serializer or logging its row.
- The TX log proves Actor/Tcp.Write submission. It still does not independently prove the remote Client socket received, decrypted or parsed raw2117.
- There is no incoming raw2116 in this excerpt. The raw2117 ACK remains proactively sent by the raw957 PartyUserInfo handler; this is not evidence of a client-originated Schedule request.

### Follow-on Event data requests — separate dispatch paths

Immediately after the Schedule TX line, the Client sent:
- raw1280 / logical598 eServer_COMPETITION_EVENT_PARTY_INFO_REQ. Active dispatch in ClientConnection.cs calls CompetitionEventHandle.Handle_GetPartyPointInfo; it executes stored procedure usp_competitionEvent_partyInfo, builds CompetitionEvent_PartyInfo rows with PartyType, point and userDiffPercent, and calls SendAsync for its ACK.
- raw1682 / logical301 eServer_COMPETITION_EVENT_TODAY_GAME_REQ. Active dispatch calls CompetitionEventHandle.Handle_TodayGameInfo, which sends CompetitionEvent_TodayGameInfo. That serializer currently writes a fixed/static payload (including DateTime.Today and DateTime.Today+24h); it does not load a live event row.

These follow-on requests show that the Client continues issuing Competition Event data requests after the Schedule TX submission, but do not by themselves prove the Client parsed raw2117 or prove these two ACKs are responsible for hidden Atelier stage controls. The PartyInfo/TodayGame send paths have no matching targeted TX-submitted trace in this capture; only their receive/dispatch and source send call are established.

### Updated decision boundary

The earlier hypotheses raw957 never triggered, PartyType=0 suppressed Schedule, and Schedule never reached Tcp.Write are disproven for this 12:27:35 connection. Do not spend more time on those gates or alter the complete RoomKinds list.

Next investigation should move beyond Server PartyType/allowlist:
1. Verify visually whether the ten Atelier stage buttons appeared after this run.
2. If still absent, investigate the R188607 Client raw2117 receive/parser and downstream consumer, correlating the active row id=1 and RoomKinds string with the selector/control rendering path. Existing native EventChannelListInfo research proves the 2025Atelier TypeID47 catalog/GUI builder chain but leaves the selected-name writer and visible row callback open; do not conflate that resource parser with the raw2117 network parser.
3. Only investigate PartyInfo and TodayGame ACK payload semantics if the Client evidence shows those panes/requests are prerequisites for the stage list. TodayGame's static serializer is a known limitation, but no dependency to stage visibility is yet proven.

No source code, DB rows, opcode maps, ServerSetting, schedule row ID or Client resources were modified for this capture. No Release build or native Client acceptance test is claimed.


## 14. 2026-12-31 — Authoritative raw2117 byte-order correction and Client callback bridge

This section **supersedes the wire-order assertion in §1 and the previous serializer correction described earlier in this report**. The exact R188607 executable was re-opened and disassembled directly; the previous interpretation had overlooked a four-byte read that occurs before the three string reads.

### Exact Client parser sequence

Binary provenance:
- File: `trgame_unpacked(1).exe`
- Size: 50,590,720 bytes
- SHA-256: `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`

At parser VA `0x1407B3180`:
- Count Int32 is read at `0x1407B31BB–0x1407B31C8` using the generic packet-reader helper `0x1402DF230` with size 4.
- At the start of each row, **row ID Int32 is read first** at `0x1407B3258–0x1407B3265`, again through `0x1402DF230` with size 4.
- Three subsequent string reads occur at `0x1407B326A`, `0x1407B3276`, and `0x1407B3282`, each through `0x1406BC330`.
- Those strings are copied into the in-memory record at `+0x00`, `+0x20`, and `+0x40` respectively.
- The already-read Int32 is then stored into record `+0x60` at `0x1407B32C4–0x1407B32C7`.
- The next record begins after `0x68` bytes.

Important distinction: the **in-memory record layout** (three strings at +0/+0x20/+0x40 and ID at +0x60) is not the same as the **wire read order**. The parser buffers the leading ID in a local variable, reads the three strings, and only then places the ID at +0x60 in the in-memory record.

The helper `0x1402DF230` receives the packet-reader object in RCX, destination buffer in RDX and byte count in R8. It checks remaining input, copies exactly the requested bytes to the destination and advances the reader cursor. The four-byte call before the string helpers is therefore a real wire read, not a local initialization.

**Correct R188607 wire row contract:**
```
Int32 rowCount
repeat rowCount:
    Int32 rowId
    UInt16 startByteLength
    byte[startByteLength] start
    UInt16 endByteLength
    byte[endByteLength] end
    UInt16 roomKindByteLength
    byte[roomKindByteLength] roomKinds
```

### Exact callback path after raw2117 parsing

After constructing the row vector, parser `0x1407B3180`:
- loads the Client event-listener object from `CNetClientManager+0x6618`;
- calls its vtable slot `+0x2F18` at `0x1407B3315`, passing the parsed vector.

The registered callback wrapper is `0x141636910`. It:
1. Calls `0x14123C030` to obtain the `CTRLobbyUI` singleton (global object `0x142B3DDD0`);
2. reads the EventChannel list/parser pointer at `CTRLobbyUI+0x2D00` (global storage address `0x142B40AD0`);
3. reads that parser object's attached listener pointer at `+0x30`;
4. when non-null, invokes the attached listener's vtable slot `+0xC0`, passing the parsed schedule row vector and one byte argument.

The `CTRLobbyUI` initializer calls parser constructor `0x141058AB0` at `0x14123BB47` and stores its result at `0x142B40AD0`. The constructor initializes the listener field `+0x30` to null; the later writer/registration that attaches the receiver is still unresolved. This closes the raw2117 parser → EventChannel-owned listener-wrapper edge, but **does not yet identify the final listener method target or prove that it creates/updates the visible 2025Atelier buttons**.

Keep this raw2117 network parser/callback distinct from the separate `EventChannelListInfo.txt` resource parser's catalogue construction and the TypeID47 GUI factory. They are now shown to be connected through an EventChannel-owned listener bridge, but the listener's concrete consumer remains the next proof boundary.

### Why the 12:27:35 payload length agrees

The live trace reported `payloadBytes=93`. With the current row:
- opcode: 2 bytes;
- row count: 4 bytes;
- row ID: 4 bytes;
- Start string: 2-byte length + 19 payload bytes;
- End string: 2-byte length + 19 payload bytes;
- RoomKinds: 2-byte length + 39 payload bytes.

Total: `2 + 4 + 4 + 21 + 21 + 41 = 93` bytes. This independently agrees with the TX trace's payload length and the Client's ID-first row grammar. It is a size cross-check; the parser disassembly is the evidence for field order.

### Server correction committed

The previous R188607-specific serializer branch incorrectly emitted Start, End, RoomKinds, then ID. It is now corrected to write the row ID first, followed by the three UInt16-length-prefixed strings. All profiles share this same row wire order; the R188607/EventType34-only RoomKind append and profile diagnostics remain unchanged. Legacy behavior remains ID-first as before.

Updated:
- `AgentServer/AgentServer.Packet.Send/SEASON_CHANNEL_SCHEDULE_ACK.cs`
- `tools/tests/r188607_season_channel_schedule_wire_layout_acceptance.js`

GitHub readback assertions passed 9/9 for ID-first order, shared row layout, Atelier-only allowlist extension, override precedence, response order and targeted TX trace. This is source/readback validation only: the Node acceptance script has not been run as a process, no Release build or GitHub Actions run has been performed, and no post-correction live Client test has occurred.

### Remaining proof boundary

1. Run AgentServer Release build and repeat the live EventChannel load with this corrected serializer.
2. Verify the Client receives/parses the 93-byte Schedule ACK and whether the Atelier stage buttons appear.
3. If still absent, trace the writer that attaches the `+0x30` listener pointer and identify the concrete vtable `+0xC0` method reached by wrapper `0x141636910`; then follow its state update to the selector controls.
4. Do not change the complete RoomKinds list, PartyType gate, or row ID based on current evidence. No DB changes are implicated by this correction.


## 15. Bounded search for the EventChannel-list listener attachment writer

A further static pass was made against the same R188607 binary after identifying wrapper `0x141636910` and its parser-object `+0x30` listener check.

### Confirmed object lifecycle

- CTRLobbyUI constructor/init callsite `0x14123BB47` creates the parser/list object through `0x141058AB0` and stores it at CTRLobbyUI+0x2D00 / global `0x142B40AD0`.
- Parser/list constructor instruction `0x141058B64` explicitly stores zero to object `+0x30`.
- CTRLobbyUI teardown path `0x14123BCFF` also explicitly clears the parser/list object's `+0x30` field before destroying the object.
- Raw2117 callback wrapper `0x141636910` checks this field for null and only invokes the listener virtual method at `+0xC0` when non-null.

### Bounded negative search

- Enumerated 212 direct callsites of root getter `0x14123C030` in the complete disassembly and inspected nearby candidate pointer stores to `+0x30`.
- One superficially similar store at `0x1415DEDF3` was rejected: its base is the object loaded from CTRLobbyUI+`0x2D38`, not the parser/list object at CTRLobbyUI+`0x2D00`. The function reads/writes that separate +2D38 object; it is not evidence of the raw2117 listener attachment.
- In the directly identified parser/list-object lifecycle, the explicit +0x30 stores found so far are its constructor-null and teardown-null writes. No confirmed non-null writer/registration has been identified.

This is a bounded static-search result, **not proof that the pointer is always null**. An indirect/helper/alias-based assignment or an attachment in a path outside the searched call windows has not been excluded. Do not implement a guessed listener hookup and do not claim that the listener is permanently absent.

### Next exact target

Resolve the code that supplies the non-null receiver to parser/list object +0x30, if any; then identify the concrete implementation reached by wrapper `0x141636910` at listener vtable slot `+0xC0`. Correlate its state update with the EventChannel selector and TypeID47 builder. Keep the network raw2117 parser separate from EventChannelListInfo resource parsing.

No Client binary patch, Server code, DB, RoomKinds, PartyType, schedule row ID or resource was changed for this search. A Release build and post-ID-first live test are still required.
