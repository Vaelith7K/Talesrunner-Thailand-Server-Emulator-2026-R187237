# G01 — R188607 CompetitionEvent NextGameInfo Schedule Bounds

- Date: 2026-12-31
- Target Client: R188607
- Server repository: `Vaelith7K/Talesrunner-Thailand-Server-Emulator-2026-R187237`
- Working branch: `work/r187237-room-inner-opcode-compat`

> **Authoritative A1-9 clarification:** the daily display must be `04:00 ~ 04:59`; during the closed period `04:59–05:00`, the Client must show `--:--`. This supersedes the earlier implementation/report that sent a separate 04:59–05:00 Closing interval and displayed `04:59 ~ 05:00`.

## 1. Exact Client receive route

R188607 opcode table:
- Raw wire `381`: `eServer_COMPETITION_EVENT_NEXT_GAMEINFO_ACK`.
- AgentServer logical opcode: `546`.

Client executable:
- `trgame_unpacked(1).exe`
- SHA-256: `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`
- ImageBase: `0x140000000`

Receive path:
1. Main dispatcher raw381 case at VA `0x1406E3E6B`.
2. Wrapper at VA `0x14079D9D0`.
3. Direct parser at VA `0x140762200`, writing to the schedule object at singleton +`0x9700`.
4. The wrapper then calls the event-listener callback through vtable offset `+0x2150`.

There is **no** result/status preamble on this raw381 route. The function at `0x14079DA40` that reads Int32/UInt16/byte/byte belongs to the following dispatcher case, not raw381.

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
10. One byte Boolean at +0x70.
11. Nested structure beginning with an Int32 count; count zero is accepted.

The two timestamps are stored at the exact manager fields consumed by the ScheduleInfo UI.

## 2. Native ScheduleInfo UI consumer

Native updater: VA `0x140170140`.

- It looks up control name `ScheduleInfo`.
- Placeholder string: `--:--`.
- Formatter: `{0:02}:{1:02} ~ {2:02}:{3:02}`.
- It reads the start/end QWORDs from the manager returned by `0x14003B050`, at offsets `+0x9708` and `+0x9710`.
- Start is inclusive: the formatted path is entered when `now >= start`.
- End is inclusive: the updater leaves the formatted path only when `now > end`.
- In range, both bounds are converted to hour/minute and passed to the control's virtual text setter at vtable offset `+0x30`. Before start and after end, the text remains `--:--`.

This is the direct connection between raw381 timestamps and the named Atelier ScheduleInfo control.

## 3. Server wire defect corrected before A1-9 clarification

The original one-argument serializer emitted legacy values beginning with Int32 `1, 8, 56`. Under the R188607 direct parser, these are header1, header2 and record count—not result/status values. The count value 56 would cause the parser to consume 56 optional records before reaching the schedule timestamps, so that legacy layout is not suitable for R188607.

The working branch added a separate R188607 overload in the existing compiled file:
`AgentServer/AgentServer.Packet.Send/CompetitionEvent_NextGameInfo.cs`

Its body is:
- two zero Int32 header fields;
- zero top-level record count;
- Int64 start and end timestamps;
- empty length-prefixed strings and ancillary values;
- zero nested-list count.

The original one-argument constructor is preserved unchanged for legacy profiles. The R188607 overload's internal payload is **43 bytes including the two-byte opcode**, excluding AgentServer outer TCP framing/checksum.

## 4. Current R188607 schedule behavior

### Login sender

File: `AgentServer/AgentServer.Holders/LoginTrafficManager.cs`, method `SendR188607ScheduleInfo`.

- Sends only for Client profile `R188607`.
- Active daily bounds: 04:00:00.000 through 04:59:00.000 local time.
- Because the Client end comparison is inclusive, the Client displays `04:00 ~ 04:59` throughout that range, including the exact end instant.
- If current time is strictly greater than 04:59:00.000, both bounds roll to the next local day. The Client is then before the next start and displays `--:--`.
- The sender logs `segment=Daily` or `segment=NextDaily`.
- The login path invokes the helper after the existing Party/Event login state.

### Closed-window refresh for already logged-in clients

File: `AgentServer/AgentServer.Holders/LoginTrafficActor.cs`, class `R188607ScheduleInfoActor`.

- Quartz job: `R188607ScheduleInfoClosedWindowRefresh`, one-second interval.
- The job is independent of optional `Conf.useLoginTrafficManager`.
- The actor waits until local time is strictly greater than 04:59:00.000 and remains in minute 04:59.
- It broadcasts once per local date to logged-in R188607 accounts only.
- It calls the shared sender, which now supplies tomorrow's bounds. It does **not** send a separate `04:59–05:00` range.
- The expected result after the refresh is the Client placeholder `--:--`.

The first actor tick after the boundary may occur up to approximately one second plus normal queue/network delay later. The once-per-date sentinel is in memory; a Server restart within that minute may permit another harmless state refresh.

### Boundary semantics

- At exactly 04:59:00.000 the previous active bounds are still inclusive and the display may remain `04:00 ~ 04:59`.
- At 04:59:00.001 and later, the Client is outside that interval and should show `--:--`.
- The closed period 04:59–05:00 has no separate formatted range.

## 5. Settings and protocol boundaries

The daily bounds are currently hard-coded in the R188607 helper; they are not loaded from:
- `CompetitionEventPeriod_StartDateTime` / `CompetitionEventPeriod_EndDateTime`;
- `competitionEventOn`;
- `useCompetitionEvent`;
- `essensmartchannelschedule` / raw317 SmartChannel Schedule.

No event activation DB flag was added by this correction. The display packet is UI state only and does not authorize entering an event, joining a Party, starting a room, submitting points or claiming rewards.

Other schedule-related packet paths remain distinct:
- Raw1463 → logical1811: legacy `CHANNEL_INFO_REQ` collision to `Handle_GetOfficialCompetitionOpenTime`. Its current ACK serializer writes logical2055 with four Int32 values `1,0,0,0`; field meanings have not been recovered. Do not guess fields 4/5.
- Raw2117: Season Channel Schedule list; R188607 parser reads three UInt16-length-prefixed strings then an Int32 ID per row. This list/allowlist is not the raw381 ScheduleInfo timestamp state.
- Raw317: SmartChannel Schedule.

Do not modify those paths to fix the named ScheduleInfo text.

## 6. Regression test

File: `tools/tests/r188607_next_gameinfo_schedule_ack_acceptance.js`.

It covers:
- raw381 direct parser body field order and absence of status prefix;
- unchanged legacy constructor;
- little-endian writer widths and 43-byte internal payload calculation;
- R188607 profile-only sender;
- daily end at 04:59:00.000;
- strict greater-than comparison to roll to tomorrow;
- absence of the separate Closing interval;
- closed-window actor waiting until after the inclusive boundary and broadcasting once per date to logged-in R188607 clients;
- startup order, Quartz registration and raw381/logical546 mapping.

This is a static/source acceptance script; it must be run separately from code readback.

## 7. Verification boundary

Verified from source and Client evidence:
- Client raw381 parser route and field order.
- ScheduleInfo manager offsets, formatter, placeholder and inclusive time comparisons.
- R188607 serializer layout and opcode mapping.
- The sender and actor source now implement the A1-9 closed-period clarification.
- The corresponding acceptance script was updated.

Not verified in this session:
- Native Node-process execution in a checkout of the repository (the committed script did pass 38/38 in the V8 in-memory source harness).
- AgentServer Release compilation.
- Manual GitHub Actions workflow execution.
- AgentServer restart, deployed Windows timezone or clock synchronization.
- Live outgoing raw381 capture.
- Visible Client result at the exact transition.

## 8. Required live validation

| Local time | Raw381 bounds | Expected ScheduleInfo |
|---|---|---|
| 03:59:59.999 | 04:00 today–04:59 today | `--:--` |
| 04:00:00.000 | 04:00 today–04:59 today | `04:00 ~ 04:59` |
| 04:58:59.999 | 04:00 today–04:59 today | `04:00 ~ 04:59` |
| 04:59:00.000 | 04:00 today–04:59 today | `04:00 ~ 04:59` (inclusive end) |
| 04:59:00.001 | 04:00 tomorrow–04:59 tomorrow | `--:--` |
| 04:59:59.999 | 04:00 tomorrow–04:59 tomorrow | `--:--` |
| 05:00:00.000 | 04:00 tomorrow–04:59 tomorrow | `--:--` |

For raw381 packet decoding, expect three leading Int32 values (not status bytes), then optional row records, then the two Int64 bounds. Check the logged exact start/end timestamps against packet values. For an already connected Client, verify one actor refresh just after 04:59:00; for a new login during the closed interval, verify next-day bounds are sent immediately.

Detailed UI values and local-time assumptions are also recorded in:
`reports/R188607/G01_Atelier_ScheduleInfo_Daily_Closing_Parameters_2026-12-31.md`.
