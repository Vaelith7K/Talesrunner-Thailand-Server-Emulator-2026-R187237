# G01 — Atelier ScheduleInfo Recurring Hourly Window Parameters

- Recorded: 2026-12-31 (Asia/Bangkok)
- Target Client: TalesRunner R188607
- Branch: work/r187237-room-inner-opcode-compat
- Status: Client raw381 parsing and ScheduleInfo comparison semantics are statically confirmed. Server source now derives the current/next hour rather than hardcoding 04:00. Release build and live Client verification remain pending.

> **Authoritative user correction (2026-12-31):** the Atelier activity opens every hour. The displayed 04:00 ~ 04:59 was only an example of the 04:00–05:00 hour, not the only daily opening. Each hour must display its own range, HH:00 ~ HH:59. After the inclusive HH:59:00.000 endpoint, the closed remainder before the next hour must display --:--; the following hour opens at HH+1:00. This supersedes the fixed-daily 04:00 implementation and all daily-only schedule notes.

## 1. Client evidence and UI contract

### Client binary

- File: trgame_unpacked(1).exe
- Size: 50,590,720 bytes
- SHA-256: 9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4
- PE ImageBase: 0x140000000

### ScheduleInfo native consumer

- Native updater: VA 0x140170140.
- Control name: ScheduleInfo, string VA 0x141CD9C98.
- Placeholder: --:--, string VA 0x141CD9C90.
- Formatter: {0:02}:{1:02} ~ {2:02}:{3:02}, string VA 0x141CD9C70.
- Manager singleton helper: 0x14003B050.
- Start/end QWORDs: manager offsets +0x9708 and +0x9710.
- Start comparison is inclusive: Client enters the formatted path when now >= start.
- End comparison is inclusive: Client returns to placeholder only when now > end.
- In the active path, Client converts both timestamps to hour/minute and writes the formatted text through the ScheduleInfo control's virtual text setter at vtable offset +0x30. Before start and after end it keeps --:--.

### Raw381 receive and parse path

- R188607 raw wire: 381; Server logical opcode: 546; packet: eServer_COMPETITION_EVENT_NEXT_GAMEINFO_ACK.
- Dispatcher case: VA 0x1406E3E6B.
- Wrapper: VA 0x14079D9D0.
- Direct parser: VA 0x140762200.
- There is no result/status preamble on this opcode.
- Parser order: Int32 header1, Int32 header2, Int32 record count; optional 11-byte rows; Int64 start, Int64 end; UInt16-length-prefixed string; Int32; another UInt16-length-prefixed string; byte; nested list count.
- The two Int64 values land at manager offsets +0x9708/+0x9710, which the ScheduleInfo native updater reads.

### Empty-list payload

The R188607 overload uses three zero header/count Int32 fields, two Int64 timestamps, two empty length-prefixed strings, one Int32, one false byte and zero nested count. Internal payload size is 43 bytes including the two-byte opcode, excluding outer TCP framing/checksum.

Wire widths confirmed from PacketWriter.cs / NetPacket.cs:
- opcode/short/UInt16: 2 bytes;
- byte: 1 byte;
- Int32: 4 bytes;
- Int64: 8 bytes;
- length-prefixed TRAnsi string: UInt16 byte length + encoded bytes;
- default writer: little-endian.

## 2. Authoritative recurring hourly timing

For each local hour H:

| Time | Bounds supplied to Client | Expected ScheduleInfo |
|---|---|---|
| H:00:00.000 through H:59:00.000 inclusive | H:00:00.000–H:59:00.000 | HH:00 ~ HH:59 |
| Strictly after H:59:00.000 until H+1:00:00.000 | H+1:00:00.000–H+1:59:00.000 | --:-- |
| At H+1:00:00.000 | The same next-hour bounds | HH+1:00 ~ HH+1:59 |

Because both Client comparisons are inclusive, exactly H:59:00.000 still displays the current hour. At the first instant greater than that bound (for example 11:59:00.001), the Client is outside the next-hour interval and displays --:-- until 12:00:00.000.

Examples:
- At 04:17, display 04:00 ~ 04:59.
- At 11:47, display 11:00 ~ 11:59.
- At 11:59:00.001, display --:--.
- At 12:00, display 12:00 ~ 12:59.
- At 23:59:00.001, next-day 00:00–00:59 bounds are already supplied; display remains --:-- until midnight.

This schedule is recurring hourly, not a single daily 04:00 window.

## 3. Timestamp unit and timezone

- Server obtains local wall-clock time from GameDate.NowGregorian(), normalizing Buddhist-era year values to Gregorian.
- Server converts a DateTime with Utility.ConvertToTimestamp to milliseconds relative to the local epoch (Unix epoch converted to the host's local timezone).
- The Server sends Int64 millisecond timestamps, matching the Client QWORD fields.
- The packet carries no timezone/offset negotiation. AgentServer and Client local clocks must agree; this deployment expects Thailand time (UTC+07:00). The deployed Windows timezone must still be verified during live testing.

## 4. Current R188607-only Server implementation

### Serializer

File: AgentServer/AgentServer.Packet.Send/CompetitionEvent_NextGameInfo.cs

- R188607 overload accepts explicit start/end DateTime values and emits the direct raw381 parser layout.
- Its first three Int32 values remain zero; no status prefix was added.
- Empty ancillary fields/lists remain empty; no unverified competition rows are fabricated.
- The original one-argument constructor remains unchanged for legacy behavior.

### Login sender

File: AgentServer/AgentServer.Holders/LoginTrafficManager.cs, method SendR188607ScheduleInfo.

- Profile guard: only Client profile R188607.
- Current start: scheduleNow.Date.AddHours(scheduleNow.Hour), i.e. the current hour at :00:00.000.
- Current end: start plus 59 minutes, i.e. :59:00.000.
- If current time is strictly greater than that end, both bounds advance one hour and the log segment is NextHour. This puts the Client before the next start and displays --:-- for the remaining closed part of the hour.
- During the active part of the hour the sender logs segment=CurrentHour. At exactly :59:00.000, current-hour bounds are still sent because the Client's end comparison is inclusive; strictly later it logs segment=NextHour.
- The helper is sent on login after the existing Party/Event login state.

### Hourly closed-window refresh actor

File: AgentServer/AgentServer.Holders/LoginTrafficActor.cs, class R188607ScheduleInfoActor.

- Runs on the existing Quartz actor system at one-second intervals, independent of optional Conf.useLoginTrafficManager.
- During every hour's minute 59, it waits until local time is strictly greater than that hour's :59:00.000 boundary.
- It stores the hour-start timestamp as its once-per-hour sentinel; it can therefore refresh once every hour, not once per date.
- It selects logged-in R188607 clients and invokes the shared sender. The sender supplies next-hour bounds, causing the Client placeholder to display until the next hour starts.
- Quartz job name remains R188607ScheduleInfoClosedWindowRefresh.
- A log records the exact hour start and number of clients refreshed.

## 5. Configuration and independent protocol paths

The raw381 bounds are derived from the current local hour. They are not loaded from CompetitionEventPeriod_StartDateTime / CompetitionEventPeriod_EndDateTime, competitionEventOn, useCompetitionEvent, or essensmartchannelschedule / raw317 SmartChannel Schedule.

The following are separate protocol paths and must not be modified as a substitute for raw381:
- raw1463 → logical1811: legacy CHANNEL_INFO_REQ collision to Handle_GetOfficialCompetitionOpenTime; its serializer still sends fixed logical2055 ACK body 1,0,0,0. Field meanings are not established. Do not change zeroes to 4/5.
- raw2117: Season Channel Schedule list; its Client parser reads three strings then an Int32 ID per row. This is a separate list/allowlist response.
- raw317: SmartChannel Schedule.

The ScheduleInfo label is display-only. Supplying bounds does not itself authorize event entry, PartyJoin, room start, point submission or reward claims. Event activation gating remains a separate concern and is not changed by this display correction.

## 6. Verification status and next test

### Source state

- Client native dispatcher/parser and ScheduleInfo comparison logic: statically inspected from the SHA-verified Client executable.
- R188607 raw381 serializer and mapping: source inspected; serializer layout unchanged in this correction.
- Login sender and hourly closed-window refresh actor: source updated on the working branch.
- Acceptance script has been updated to assert hourly rollover and midnight rollover; execute it against current branch content before recording its final assertion count.
- This is source-level acceptance only, not a C# compile or live Client result.

### Not yet verified

- Native Node-process execution from a checkout.
- AgentServer Release build.
- AgentServer restart and deployed timezone.
- Outgoing raw381 packet capture.
- Visible Client text at hourly boundaries.

### Required live boundary matrix

| Server/Client local time | Expected raw381 bounds | Expected text |
|---|---|---|
| 10:00:00.000 | 10:00 today–10:59 today | 10:00 ~ 10:59 |
| 11:58:59.999 | 11:00 today–11:59 today | 11:00 ~ 11:59 |
| 11:59:00.000 | 11:00 today–11:59 today | 11:00 ~ 11:59 (inclusive end) |
| 11:59:00.001 | 12:00 today–12:59 today | --:-- |
| 11:59:59.999 | 12:00 today–12:59 today | --:-- |
| 12:00:00.000 | 12:00 today–12:59 today | 12:00 ~ 12:59 |
| 23:59:00.001 | 00:00 tomorrow–00:59 tomorrow | --:-- |
| 00:00:00.000 | 00:00 today–00:59 today | 00:00 ~ 00:59 |

For an already logged-in Client, verify one actor refresh just after every :59:00.000 boundary and confirm the Actor does not repeat during the same hour. For a fresh login during the closed remainder, verify the login sender supplies next-hour bounds directly.

For raw381 packet decoding, expect three leading Int32 values (not status bytes), then optional row records, then the two Int64 bounds. Check the logged exact start/end timestamps against packet values.

## 7. Other Atelier resource schedules

The Collection resource date windows are separate from raw381 ScheduleInfo:
- CollectionType175: script/eventchannel/winter2025/atelier_collection_category.data, 2025-12-09 00:00:00 to 2027-06-11 05:00:00.
- CollectionType187: script/eventchannel/winter2025/atelier_myateliercollectiondata.data, 2023-06-01 00:00:00 to 2027-09-13 06:00:00.

Their resource schedule semantics and Client/Server gating are documented in G01_Atelier_CollectionResource_ScheduleParameters_2026-12-31.md; do not conflate those values with raw381.
