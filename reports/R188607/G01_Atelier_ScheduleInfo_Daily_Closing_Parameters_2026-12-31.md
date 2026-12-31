# G01 — Atelier ScheduleInfo Daily Window and Closed-State Parameters

- Recorded: 2026-12-31 (Asia/Bangkok)
- Target Client: TalesRunner R188607
- Branch: `work/r187237-room-inner-opcode-compat`
- Status: Client raw381 parsing and ScheduleInfo comparison semantics are statically confirmed; Server source now follows the user's clarified closed-period behavior. Release build and live Client verification remain pending.

> **Authoritative user clarification from A1-9:** the active display should be `04:00 ~ 04:59`. The closed period `04:59–05:00` must return to `--:--`, not display a second `04:59 ~ 05:00` interval. This supersedes the earlier Closing-window implementation and any older note below that still describes it.

## 1. Client evidence and UI contract

### Client binary

- File: `trgame_unpacked(1).exe`
- Size: 50,590,720 bytes
- SHA-256: `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`
- PE ImageBase: `0x140000000`

### ScheduleInfo native consumer

- Native updater: VA `0x140170140`.
- Control name: `ScheduleInfo`, string VA `0x141CD9C98`.
- Placeholder: `--:--`, string VA `0x141CD9C90`.
- Formatter: `{0:02}:{1:02} ~ {2:02}:{3:02}`, string VA `0x141CD9C70`.
- Manager singleton helper: `0x14003B050`.
- Start/end QWORDs: manager offsets `+0x9708` and `+0x9710`.
- Start comparison is inclusive: Client enters the formatted path when `now >= start`.
- End comparison is inclusive: Client returns to placeholder only when `now > end`.
- In the active path, Client converts both timestamps to hour/minute and writes the formatted text through the ScheduleInfo control's virtual text setter at vtable offset `+0x30`. Before start and after end it keeps `--:--`.

### Raw381 receive and parse path

- R188607 raw wire: `381`; Server logical opcode: `546`; packet: `eServer_COMPETITION_EVENT_NEXT_GAMEINFO_ACK`.
- Dispatcher case: VA `0x1406E3E6B`.
- Wrapper: VA `0x14079D9D0`.
- Direct parser: VA `0x140762200`.
- There is **no** result/status preamble on this opcode.
- Parser order: Int32 header1, Int32 header2, Int32 record count; optional 11-byte records; Int64 start, Int64 end; UInt16-length-prefixed string; Int32; another UInt16-length-prefixed string; byte; nested list count.
- The two Int64 values land at manager offsets `+0x9708` and `+0x9710`, which the ScheduleInfo native updater reads.

### Empty-list payload

The R188607 overload uses two zero header Int32 values, zero record count, two Int64 timestamps, two empty length-prefixed strings, one Int32, one false byte and zero nested count. Internal payload size is **43 bytes including the two-byte opcode**, excluding outer TCP framing/checksum.

Wire widths confirmed from `PacketWriter.cs` / `NetPacket.cs`:
- opcode/short/UInt16: 2 bytes;
- byte: 1 byte;
- Int32: 4 bytes;
- Int64: 8 bytes;
- length-prefixed TRAnsi string: UInt16 byte length + encoded bytes;
- default writer: little-endian.

## 2. Authoritative time parameters

| State | Bounds supplied to Client | Expected ScheduleInfo |
|---|---|---|
| Before daily start | Today's 04:00:00.000–04:59:00.000 | `--:--` |
| Active | 04:00:00.000–04:59:00.000 | `04:00 ~ 04:59` |
| Closed interval, after 04:59:00 | Tomorrow's 04:00:00.000–04:59:00.000 | `--:--` |

Important boundary detail: because the Client end comparison is inclusive, exactly `04:59:00.000` is still the final instant of the active interval and formats `04:00 ~ 04:59`. At the first instant greater than that bound (for example `04:59:00.001`) the Client is outside the interval and must show `--:--`. The one-second Server actor can refresh an already logged-in Client on its next tick after that boundary.

There is no separate `04:59 ~ 05:00` display interval. In the closed period `04:59–05:00`, the expected text is `--:--`.

## 3. Timestamp unit and timezone

- Server obtains local wall-clock time from `GameDate.NowGregorian()`, normalizing Buddhist-era year values to Gregorian.
- Server converts a DateTime with `Utility.ConvertToTimestamp` to milliseconds relative to the local epoch (Unix epoch converted to the host's local timezone).
- The Server sends Int64 millisecond timestamps, matching the Client QWORD fields.
- The packet carries no timezone/offset negotiation. AgentServer and Client local clocks must agree; this deployment expects Thailand time (UTC+07:00). The deployed Windows timezone must still be verified during live testing.

## 4. Current R188607-only Server implementation

### Serializer

File: `AgentServer/AgentServer.Packet.Send/CompetitionEvent_NextGameInfo.cs`

- R188607 overload accepts explicit start/end DateTime values and emits the direct raw381 parser layout.
- Its first three Int32 values remain zero; no status prefix was added.
- Empty ancillary fields/lists remain empty; no unverified competition rows are fabricated.
- The original one-argument constructor remains unchanged for legacy behavior.

### Login sender

File: `AgentServer/AgentServer.Holders/LoginTrafficManager.cs`, method `SendR188607ScheduleInfo`.

- Profile guard: only `Client.Profile.ProfileId == "R188607"`.
- Daily start: local date at 04:00:00.000.
- Daily end: 04:59:00.000.
- If `scheduleNow > scheduleEnd`, both bounds move to the next day and the log segment is `NextDaily`; this leaves the Client in `--:--` for the closed interval.
- At exactly 04:59:00.000, today's interval is still sent because the Client's end comparison is inclusive.
- This helper is sent on login after the existing Party/Event login state.

### Closed-window refresh actor

File: `AgentServer/AgentServer.Holders/LoginTrafficActor.cs`, class `R188607ScheduleInfoActor`.

- Runs on the existing Quartz actor system at one-second intervals, independent of optional `Conf.useLoginTrafficManager`.
- It does not send special 04:59–05:00 bounds.
- It waits until local time is strictly greater than today's 04:59:00.000 boundary and still within minute 04:59.
- Once per local date, it selects logged-in R188607 clients and invokes the shared sender. The sender therefore sends tomorrow's daily bounds, causing the Client's end comparison to select `--:--`.
- Quartz job name: `R188607ScheduleInfoClosedWindowRefresh`.
- A log records the number of clients refreshed.

## 5. Configuration and independent protocol paths

The raw381 schedule bounds currently come from the R188607 Server helper. They are not loaded from:
- `CompetitionEventPeriod_StartDateTime` / `CompetitionEventPeriod_EndDateTime`;
- `competitionEventOn`;
- `useCompetitionEvent`;
- `essensmartchannelschedule` / raw317 SmartChannel Schedule.

The following are separate protocol paths and must not be modified as a substitute for raw381:
- raw1463 → logical1811: legacy `CHANNEL_INFO_REQ` collision to `Handle_GetOfficialCompetitionOpenTime`; its serializer still sends fixed logical2055 ACK body `1,0,0,0`. Field meanings are not established. Do not change zeroes to 4/5.
- raw2117: Season Channel Schedule list; its Client parser reads three strings then an Int32 ID per row. It is a separate list/allowlist response.
- raw317: SmartChannel Schedule.

The ScheduleInfo label is display-only. Supplying bounds does not itself authorize event entry, PartyJoin, room start, point submission or reward claims. Event activation gating remains unproven and is not changed by this schedule correction.

## 6. Verification status and next test

### Source state

- Client native dispatcher/parser and ScheduleInfo comparison logic: statically inspected from the SHA-verified Client executable.
- R188607 raw381 serializer and mapping: source inspected.
- Login sender and closed-window refresh actor: source updated on the working branch.
- The committed acceptance script was executed in a V8 in-memory harness with the exact current-branch GitHub source files exposed through a virtual `fs.readFileSync`: **38/38 assertions passed**.
- This harness execution is not a native Node process in a repository checkout and does not compile C#.

### Not yet verified

- Node acceptance script execution.
- AgentServer Release build.
- AgentServer restart and deployed timezone.
- Outgoing raw381 packet capture.
- Visible Client text at the exact boundary.

### Required live boundary matrix

| Server/Client local time | Expected raw381 bounds | Expected text |
|---|---|---|
| 03:59:59.999 | 04:00 today–04:59 today | `--:--` |
| 04:00:00.000 | 04:00 today–04:59 today | `04:00 ~ 04:59` |
| 04:58:59.999 | 04:00 today–04:59 today | `04:00 ~ 04:59` |
| 04:59:00.000 | 04:00 today–04:59 today | `04:00 ~ 04:59` (inclusive end) |
| 04:59:00.001 | 04:00 tomorrow–04:59 tomorrow | `--:--` |
| 04:59:59.999 | 04:00 tomorrow–04:59 tomorrow | `--:--` |
| 05:00:00.000 | 04:00 tomorrow–04:59 tomorrow | `--:--` |

For an already logged-in Client, verify one closed-window refresh after 04:59:00 and confirm the actor does not send repeated updates within that date. For a fresh login during the closed interval, confirm the login sender supplies tomorrow's bounds directly.

## 7. Other Atelier resource schedules

The Collection resource date windows are separate from raw381 ScheduleInfo:
- CollectionType175: `script/eventchannel/winter2025/atelier_collection_category.data`, 2025-12-09 00:00:00 to 2027-06-11 05:00:00.
- CollectionType187: `script/eventchannel/winter2025/atelier_myateliercollectiondata.data`, 2023-06-01 00:00:00 to 2027-09-13 06:00:00.

Their resource schedule semantics and Client/Server gating are documented in `G01_Atelier_CollectionResource_ScheduleParameters_2026-12-31.md`; do not conflate those values with raw381.
