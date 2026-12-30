# G01 — Atelier ScheduleInfo Daily / Closing Window Parameters

- Recorded: 2026-12-31
- Target: TalesRunner Client R188607
- Scope: UI schedule bounds used by the Atelier Lobby `ScheduleInfo` control only.
- Status: Client native semantics statically recovered; Server packet path implemented; Release build and live Client verification pending.

## 1. Source revisions and exact evidence

### Client binary

- File: `trgame_unpacked(1).exe`
- Size: 50,590,720 bytes
- SHA-256: `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`
- PE ImageBase: `0x140000000`

### Client UI and timing source

- Native ScheduleInfo updater: VA `0x140170140`.
- Control lookup string: `ScheduleInfo`, VA `0x141CD9C98`.
- Placeholder string: `--:--`, VA `0x141CD9C90`.
- Formatter: `{0:02}:{1:02} ~ {2:02}:{3:02}`, VA `0x141CD9C70`.
- Native updater gets the schedule manager through singleton helper `0x14003B050` and reads QWORDs at manager offsets `+0x9708` (start) and `+0x9710` (end).
- Start comparison uses `cmp rsi,r12; jge`: start is inclusive.
- End comparison uses `cmp rsi,r15; jg`: end is inclusive; it leaves the active range only when current time is strictly greater than the end.
- While in range, Client converts both bounds to hour/minute and formats the four placeholders. Before start and after end, the visible value is `--:--`.

### Raw381 data path

- Opcode: `eServer_COMPETITION_EVENT_NEXT_GAMEINFO_ACK`.
- R188607 wire opcode: raw `381`; Server logical opcode: `546`.
- Dispatcher case VA `0x1406E3E6B` calls wrapper `0x14079D9D0`.
- Wrapper `0x14079D9D0` calls parser `0x140762200` directly, with destination at singleton +`0x9700`. There is no result/status preamble.
- Parser reads two Int32 header values, Int32 record count, optional 11-byte records (Int32 + Int32 + byte + byte + byte), then Int64 start/end bounds at destination +`0x08` and +`0x10`. It continues with two length-prefixed strings, an Int32, a byte and a nested list parser.
- The nested parser `0x140761820` reads an Int32 count and accepts zero.

### Payload length for the empty-list R188607 response

With two zero Int32 header fields, zero Int32 record count, two Int64 timestamps, two empty UInt16-length-prefixed strings, one Int32, one byte boolean and zero nested Int32 count, the serializer's internal packet payload is **43 bytes including the two-byte opcode**:

`2 opcode + 12 header/count + 16 timestamps + 2 first empty string + 4 Int32 + 2 second empty string + 1 byte + 4 nested count = 43 bytes`.

This is the payload produced by `NetPacket` before the AgentServer outer TCP framing/checksum is applied. It is not the complete TCP frame length. Use the capture layer's framing convention when comparing packet-size logs.

Wire-width confirmation:
- `AgentServer/LocalCommons.Network/PacketWriter.cs` blob: `3ddeb84b2eeb619962fe4b906c43a7237f2a451b`.
- `AgentServer/LocalCommons.Network/NetPacket.cs` blob: `dd6a0ce7973096de1aacefd9f5de3617b7f01a0f`.
- Default `NetPacket` constructors create a little-endian PacketWriter.
- `PacketWriter.Write(short)` and `Write(ushort)` write 2 bytes; `Write(int)` writes 4; `Write(long)` writes 8.
- `WriteAnsiFixed_intSize` calculates the byte length using `TRAnsi.Encoding`, writes that length as a short (2 bytes), then writes the encoded bytes.
- After parsing, the wrapper invokes the event-listener vtable callback at offset `+0x2150`.

### Server source currently committed

- `AgentServer/AgentServer.Packet.Send/CompetitionEvent_NextGameInfo.cs` blob: `8ac1a880c0724e04dfb7d03ba0112384c2ba1caa`
- `AgentServer/AgentServer.Holders/LoginTrafficManager.cs` blob: `266f382c9a8dea768a9f42bde61407f6aa3828f9`
- `AgentServer/AgentServer.Holders/LoginTrafficActor.cs` blob: `c9ef71bdbad33436493dba96d9c9fd87f1ccad8c`
- `AgentServer/LocalCommons.Utilities/Utility.cs` blob: `1b9994d78fa1ab9889366c76169a26f1e47f11a3`
- `AgentServer/AgentServer.Structuring.Opcode/R188607OpcodeTable.cs` blob: `72baf3793eeb60ab2081f0cf73f8970483d88a76`
- `tools/tests/r188607_next_gameinfo_schedule_ack_acceptance.js` blob: `ee7bcbb01fa6927fdc499ecb7c7e3cb0eae0ab8b`.

## 2. Exact UI time parameters

| Segment | Start bound | End bound | Display while inclusive |
|---|---|---|---|
| Daily | 04:00:00.000 | 04:59:59.999 | `04:00 ~ 04:59` |
| Closing | 04:59:00.000 | 05:00:00.000 | `04:59 ~ 05:00` |

Other states:
- Before the applicable interval begins: `--:--`.
- At the exact end timestamp: still in the interval, because Client exits only when current time is greater than end.
- Immediately after the end timestamp: `--:--`.
- The Client's exact separator is ` ~ ` (tilde), not a hyphen.

The Daily and Closing intervals overlap during 04:59. The intended transition is a new raw381 bounds update when the Client enters that minute. A Client that logs in during 04:59 receives Closing bounds immediately; a Client already online is updated by the periodic Server actor.

## 3. Timestamp unit and timezone behavior

- Server uses `GameDate.NowGregorian()` to obtain the host's current local wall-clock date while normalizing Buddhist-era year values.
- Server uses `Utility.ConvertToTimestamp(DateTime)`, which calculates milliseconds relative to `1970-01-01 00:00:00 UTC` converted to the host's local timezone.
- Wire values are Int64 timestamps. This matches the Client's QWORD fields consumed by the ScheduleInfo updater.
- The packet carries no timezone identifier or offset. The implementation assumes the AgentServer host's local timezone and Client local game clock agree. The actual deployed Windows timezone has not been independently inspected in this session; confirm it is the intended Thailand timezone before interpreting a live boundary test.

### Worked timestamp example for raw381 inspection

Assuming the AgentServer host is on Thailand local time (UTC+07:00) and its clock is `2026-12-31 05:16:00`, the login helper is after the current day's Daily window and selects the next day's Daily interval:

- Start: `2027-01-01 04:00:00.000` → Int64 milliseconds `1798750800000` → hex `0x000001A2CDE70880`.
- End: `2027-01-01 04:59:59.999` → Int64 milliseconds `1798754399999` → hex `0x000001A2CE1DF6FF`.

These are conditional reference values for that exact local date/time/timezone. If the server host uses another timezone or the login occurs on another date/segment, calculate from the actual logged `start`/`end` values in `R188607_NEXT_GAMEINFO`; do not use this example as a hard-coded expected packet for every test.

## 4. Ownership and configuration source

These schedule values are currently **hard-coded in the R188607 Server helper**, not read from an event table or a new DB setting.

- Daily bounds are constructed in `LoginTrafficManager.SendR188607ScheduleInfo`.
- During the hour 04 and minute 59, the helper constructs Closing bounds.
- Otherwise it constructs Daily bounds. If current time is at/after today's Daily end, both bounds roll to the next day.
- The Server sends the packet only when `Client.Profile.ProfileId == "R188607"`.
- `R188607ScheduleInfoActor` runs on a one-second Quartz schedule and broadcasts Closing bounds once per local date to currently logged-in R188607 accounts during 04:59.
- New R188607 logins during 04:59 receive Closing bounds through the same helper.
- The actor is independent of optional `Conf.useLoginTrafficManager` (the queue throttle feature).

### DB and activation flags

No DB field or setting currently supplies these four time values. The schedule sender and closing actor do not consult:
- `CompetitionEventPeriod_StartDateTime` / `CompetitionEventPeriod_EndDateTime`;
- `competitionEventOn`;
- `useCompetitionEvent`;
- `essensmartchannelschedule` / raw317 SmartChannel Schedule.

This is intentionally recorded as a current source behavior, not a claim that these settings are irrelevant to event functionality. The Closing UI update is time-driven and may still be sent on a date when another event activation condition is false. Whether this UI should be suppressed when the Atelier event is disabled is unresolved and requires a Client-proven event-state dependency before adding a gate.

## 5. User-visible lifecycle and implementation behavior

1. Login before 04:00: send today's Daily bounds; Client sees `--:--` until the start bound.
2. From 04:00 through 04:58:59.999: the Client sees `04:00 ~ 04:59`.
3. At 04:59: a new Closing bounds packet is sent. Existing logged-in R188607 users receive it from `R188607ScheduleInfoActor`; users logging in during the minute receive it from the login path. Client then sees `04:59 ~ 05:00`.
4. At exactly 05:00:00.000 the Client's inclusive end comparison still accepts the Closing interval.
5. After 05:00:00.000: Client returns to `--:--`. A new login sends the next day's Daily interval.

The schedule display does not itself authorize entering an event, joining a Party, starting an Atelier room, claiming rewards, or writing points. It only supplies the two QWORD bounds used by the named UI renderer.

## 6. Operational risks and unknowns

- Server and Client local clocks/timezones must agree. No offset negotiation is present in this packet.
- The periodic actor polls every second. The transition for already logged-in users can therefore occur after the actual minute boundary by up to approximately one actor tick plus normal queue/network delay.
- The once-per-date sentinel is in memory only. Restarting the AgentServer during 04:59 can cause a second broadcast after restart. This is a state-refresh packet, but duplicate behavior has not been observed live.
- Event activation gating remains unresolved as described above.
- The exact row meaning of the two raw381 header Int32 values is not needed for an empty row list; they are currently sent as zero. Their nonzero semantics remain unknown.
- The empty ancillary strings/list are parser-valid by static structure (including nested count zero), but their full downstream business semantics have not been validated by a live Client.

## 7. Verification status

- Client EXE SHA verified.
- Client dispatcher/wrapper/parser and native ScheduleInfo compare logic statically disassembled.
- Server direct raw381 serializer corrected to have exactly three leading Int32 values and no result/status prefix.
- R188607-only login sender and one-second closing-minute broadcast actor are committed.
- Current-HEAD GitHub source readback assertions passed **43/43**. These include exact raw381 serializer order, writer sizes (WriteOP/short=2, byte=1, Int32=4, Int64=8), TRAnsi UInt16 prefix, little-endian NetPacket, 43-byte payload calculation, schedule sender, actor/startup order, profile isolation, project inclusion, manual workflow inclusion and resource parameter-report links.
- The committed Node acceptance script has not been run as a local Node process.
- No AgentServer Release build, service restart, DB update, time-simulation, outgoing raw381 capture, or live Client boundary test has been performed.

## 8. Required live boundary test matrix

| Local Client/Server time | Expected packet bounds | Expected ScheduleInfo |
|---|---|---|
| 03:59:59.999 | Daily 04:00–04:59:59.999 | `--:--` |
| 04:00:00.000 | Daily 04:00–04:59:59.999 | `04:00 ~ 04:59` |
| 04:58:59.999 | Daily 04:00–04:59:59.999 | `04:00 ~ 04:59` |
| 04:59:00.000 after Closing update | Closing 04:59–05:00 | `04:59 ~ 05:00` |
| 04:59:59.999 | Closing 04:59–05:00 | `04:59 ~ 05:00` |
| 05:00:00.000 | Closing 04:59–05:00 | `04:59 ~ 05:00` |
| 05:00:00.001 | Previous Closing bounds | `--:--` |

Capture raw381 and decode the first three Int32 values, both Int64 timestamps, length-prefixed fields, Boolean byte and nested count. Do not expect result/status bytes. Verify the actor sends only once for the date in a normal uninterrupted run.

---

This file is the detailed parameter record for the Atelier ScheduleInfo UI window. The general protocol/wire trace remains in `G01_NextGameInfo_R188607_ScheduleBounds_2026-12-31.md`.


## 9. Separate Atelier Collection resource date windows

The resource audit found two additional, distinct Client-side panel schedules:
- CollectionType175 in `script/eventchannel/winter2025/atelier_collection_category.data`: `2025-12-09 00:00:00` to `2027-06-11 05:00:00`.
- CollectionType187 in `script/eventchannel/winter2025/atelier_myateliercollectiondata.data`: `2023-06-01 00:00:00` to `2027-09-13 06:00:00`.

These are not the raw381 daily/closing values described in this report. Their parser, timezone and comparison semantics remain unproven, and no evidence shows they write the ScheduleInfo manager bounds at +0x9708/+0x9710. See the separate resource parameter report:
`reports/R188607/G01_Atelier_CollectionResource_ScheduleParameters_2026-12-31.md`.
