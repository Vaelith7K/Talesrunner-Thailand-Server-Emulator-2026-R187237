# G01 — R188607 CompetitionEvent NextGameInfo Schedule Bounds

- Date: 2026-12-31
- Target Client: R188607
- Server repository: Vaelith7K/Talesrunner-Thailand-Server-Emulator-2026-R187237
- Working branch: work/r187237-room-inner-opcode-compat

> **Authoritative follow-up correction (2026-12-31):** Atelier opens every hour. 04:00 ~ 04:59 was only the 04:00-hour example, not a daily-only window. The schedule must display HH:00 ~ HH:59 for each hour, then --:-- after the inclusive HH:59:00.000 endpoint until the next hour begins.

## 1. Exact Client receive route

R188607 opcode table:
- Raw wire 381: eServer_COMPETITION_EVENT_NEXT_GAMEINFO_ACK.
- AgentServer logical opcode: 546.

Client executable:
- trgame_unpacked(1).exe
- SHA-256: 9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4
- ImageBase: 0x140000000

Receive path:
1. Main dispatcher raw381 case at VA 0x1406E3E6B.
2. Wrapper at VA 0x14079D9D0.
3. Direct parser at VA 0x140762200, writing to the schedule object at singleton +0x9700.
4. The wrapper then calls the event-listener callback through vtable offset +0x2150.

There is no result/status preamble on this raw381 route.

### Direct body structure

The parser reads, in order:
1. Int32 header field at destination +0x00.
2. Int32 header field at +0x04.
3. Int32 top-level record count.
4. For each optional record: Int32 + Int32 + byte + byte + byte (11 bytes).
5. Int64 start timestamp at destination +0x08.
6. Int64 end timestamp at destination +0x10.
7. UInt16-length-prefixed string at +0x18.
8. Int32 at +0x38.
9. Another UInt16-length-prefixed string at +0x40.
10. Byte flag and nested list count.

Server's R188607 overload uses three leading Int32 zeros, two Int64 bounds, two empty length-prefixed strings, one Int32, one byte and a zero nested count. Internal packet payload is 43 bytes including the 2-byte opcode, excluding outer framing.

## 2. Native ScheduleInfo UI consumer

- Updater VA 0x140170140.
- It looks up control name ScheduleInfo.
- Placeholder is --:--; formatter is {0:02}:{1:02} ~ {2:02}:{3:02}.
- It reads start/end QWORDs from manager offsets +0x9708 and +0x9710.
- Start is inclusive: formatted text is selected when now >= start.
- End is inclusive: formatted text remains while now <= end; only now > end returns to --:--.
- During the formatted path the two timestamps are converted to hours/minutes and passed to the control text setter at vtable +0x30.

This proves raw381 bounds directly control the displayed ScheduleInfo label.

## 3. Current Server implementation

### Login sender

File: AgentServer/AgentServer.Holders/LoginTrafficManager.cs, method SendR188607ScheduleInfo.

- Only Client profile R188607 is served.
- Current-hour start is the local date at the current hour, HH:00:00.000.
- Current-hour end is HH:59:00.000.
- If current time is strictly later than the inclusive end, both bounds are advanced one hour and segment=NextHour is logged.
- At exactly HH:59:00.000, the Client still displays HH:00 ~ HH:59. Immediately afterwards, it sees the next-hour bounds and displays --:-- until the next start.
- Login sends the shared helper after the existing Party/Event login state.

### Hourly placeholder refresh actor

File: AgentServer/AgentServer.Holders/LoginTrafficActor.cs, class R188607ScheduleInfoActor.

- Quartz job R188607ScheduleInfoClosedWindowRefresh runs every second, independent of optional LoginTrafficManager queue feature.
- During minute 59 of every hour, it waits for now > that hour's HH:59:00.000 endpoint.
- The actor stores the current hour start as a sentinel and broadcasts once per hour to logged-in R188607 accounts.
- The shared sender then provides next-hour bounds. This restores --:-- for the remaining closed seconds before the next hour begins.
- It is not a once-per-day refresh.

## 4. Hourly timing examples

| Local time | Raw381 bounds | Expected ScheduleInfo |
|---|---|---|
| 04:17:00.000 | 04:00–04:59 | 04:00 ~ 04:59 |
| 11:47:00.000 | 11:00–11:59 | 11:00 ~ 11:59 |
| 11:59:00.000 | 11:00–11:59 | 11:00 ~ 11:59 (inclusive end) |
| 11:59:00.001 | 12:00–12:59 | --:-- |
| 11:59:59.999 | 12:00–12:59 | --:-- |
| 12:00:00.000 | 12:00–12:59 | 12:00 ~ 12:59 |
| 23:59:00.001 | 00:00 tomorrow–00:59 tomorrow | --:-- |
| 00:00:00.000 | 00:00 today–00:59 today | 00:00 ~ 00:59 |

For a new login during the closed remainder, the sender must immediately supply next-hour bounds. For an already-connected Client, the actor must push those bounds once just after every HH:59:00.000 boundary.

## 5. Separate protocol paths — do not modify as substitutes

- raw1463 → logical1811: legacy CHANNEL_INFO_REQ collision to Handle_GetOfficialCompetitionOpenTime; fixed logical2055 ACK body remains 1,0,0,0. Field meanings are not established; do not change them to 4/5.
- raw2117: Season Channel Schedule list; parser reads three strings and an Int32 ID per row. Separate from raw381 ScheduleInfo timestamps.
- raw317: SmartChannel Schedule. Separate from raw381.
- CollectionType175/187 resource Schedule_Start/Schedule_End fields are per-panel Collection gates, not raw381 display bounds.

ScheduleInfo is display-only. Supplying the bounds does not itself authorize event entry, PartyJoin, room start, point submission or reward claims.

## 6. Verification boundary

Source changes are committed on work/r187237-room-inner-opcode-compat. The raw381 serializer layout, legacy constructor and logical/raw mapping were not changed in the hourly correction.

Still pending:
- Execute the updated acceptance JS against the exact branch sources.
- AgentServer Release build.
- AgentServer restart and deployed Windows timezone check.
- Outgoing raw381 capture and comparison of encoded Int64 values to the sender log.
- Live Client checks during an active hour, immediately after HH:59:00.000, at next-hour start and across midnight.

Do not claim build or live UI success until the corresponding output is observed.
