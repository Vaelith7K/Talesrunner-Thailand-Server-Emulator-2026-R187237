# G01 — R188607 CompetitionEvent NextGameInfo Schedule Bounds

- Date: 2026-12-31
- Target Client: R188607
- Client executable: `trgame_unpacked(1).exe`, 50,590,720 bytes
- SHA-256: `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`
- Server repository: `Vaelith7K/Talesrunner-Thailand-Server-Emulator-2026-R187237`
- Branch: `work/r187237-room-inner-opcode-compat`
- Scope: supply the Client's schedule-bound state through `COMPETITION_EVENT_NEXT_GAMEINFO_ACK` (raw381) for R188607 only.

## 1. Exact Client receive route — confirmed from binary

R188607 opcode CSV:
- raw `381`: `eServer_COMPETITION_EVENT_NEXT_GAMEINFO_ACK`.

Server profile mapping:
- `eServer_COMPETITION_EVENT_NEXT_GAMEINFO_ACK`: raw381, logical546.

Main Client dispatcher:
- raw381 dispatch case at VA `0x1406E3E6B`.
- It calls parser VA `0x14079D9D0`.

Outer parser `0x14079D9D0` reads, in order:
1. Int32 result.
2. UInt16 status/reserved field.
3. UInt8 status/reserved field.
4. UInt8 status/reserved field.

If result is nonzero, it takes the error callback path and does **not** parse the schedule structure. In particular, it does not write the two schedule timestamps.

If result is zero, it calls parser `0x140762200` with the destination at the Client singleton object +`0x9700`.

### Successful schedule structure

Parser `0x140762200` reads:
1. Int32 header field at destination +0x00.
2. Int32 header field at +0x04.
3. Int32 record count.
4. For every record: Int32, Int32, byte, byte, byte.
5. Int64 timestamp at +0x08.
6. Int64 timestamp at +0x10.
7. UInt16-length-prefixed string at +0x18.
8. Int32 at +0x38.
9. UInt16-length-prefixed string at +0x40.
10. One-byte boolean at +0x50.
11. Nested structure at +0x60.

Those two Int64 values are written to the same manager offsets read by the native Atelier `ScheduleInfo` renderer:
- manager +0x9708 = schedule start timestamp;
- manager +0x9710 = schedule end timestamp.

The nested parser `0x140761820` begins with an Int32 count. A zero count is a valid empty-list path: it returns without reading any row payload. Similarly, the top-level record count can be zero.

## 2. Native UI consumer — confirmed

Native updater VA `0x140170140`:
- looks up the GUI control named `ScheduleInfo`;
- has placeholder text `--:--`;
- has formatter `{0:02}:{1:02} ~ {2:02}:{3:02}`;
- invokes the control text setter at vtable offset +0x30;
- reads QWORD bounds from manager offsets +0x9708/+0x9710 and compares them with Client clock state.

This connects raw381's successful parser state directly to the Atelier ScheduleInfo renderer. It is not the separate raw317 SmartChannel Schedule packet and not the Season Channel row-list ACK raw2117.

## 3. Confirmed server-side gap before this change

Existing file `AgentServer/AgentServer.Packet.Send/CompetitionEvent_NextGameInfo.cs` had a one-argument serializer whose first body field was Int32 `1`. That result value makes the R188607 Client take the failure branch. Its following body also did not match the Client success parser's typed field widths/order.

The complete `LoginTrafficManager.LoginProcess` source had no call to this serializer. The relevant G01 `CompetitionEventHandle` and EventChannelRenewal handlers also had no NextGameInfo push. The class existed, but the R188607 login path was not populating the two timestamps read by ScheduleInfo.

## 4. Implementation committed — R188607-only

### Success serializer overload

Added an overload to the existing compiled source file:
`AgentServer/AgentServer.Packet.Send/CompetitionEvent_NextGameInfo.cs`

The new overload accepts explicit `scheduleStart` and `scheduleEnd` DateTime values and emits:
- Int32 result = 0;
- UInt16/byte/byte status fields = 0;
- two zero header Int32 values;
- zero top-level record count;
- start and end as Int64 values using `Utility.ConvertToTimestamp`;
- two empty UInt16-length-prefixed strings;
- zero Int32 and false byte;
- zero nested-list count.

The body order and field widths match the R188607 parser's success path. Empty lists are deliberately used because this correction's proven consumer is the two schedule-bound QWORDs; no unverified competition rows or rewards are fabricated.

The original one-argument constructor is unchanged, preserving its previous legacy layout. The new overload is called only inside the R188607 login profile guard.

### Login push

`AgentServer/AgentServer.Holders/LoginTrafficManager.cs` now sends the new overload immediately after `CompetitionEventHandle.SendAlreadyJoinedAtLogin`, and only when `Client.Profile.ProfileId` is R188607.

Daily schedule bounds:
- Start: 04:00:00.000 local server date.
- End: 04:59:59.999 local server date, so the Client's HH:mm formatter displays 04:59 while keeping the entire minute in the active interval.
- If login occurs at/after today's end, both bounds move to the next day.

The implementation uses `GameDate.NowGregorian` and `Utility.ConvertToTimestamp`. The latter converts Gregorian-local DateTime values to milliseconds relative to the local Unix epoch. The R188607 Client compares these values to its own local clock. Deployment machines must therefore use a timezone consistent with the Client's expected game time (Thailand for this deployment).

A diagnostic log records user number and exact timestamp bounds as `R188607_NEXT_GAMEINFO`.

## 5. Settings and behavior boundaries

This is currently an explicit R188607 daily schedule implementation based on the user's supplied expected active display `04:00 ~ 04:59`; it is not loaded from a DB schedule table or new config keys.

The following are **not** changed:
- `CompetitionEventPeriod_StartDateTime` / `CompetitionEventPeriod_EndDateTime`;
- `competitionEventOn`, `useCompetitionEvent`, or any other event activation flag;
- `essensmartchannelschedule` / raw317 SmartChannel Schedule;
- raw2117 Season Channel row-list serialization fix;
- raw350 `CHANNEL_INFO_ACK`.

The separate reported closed-period string `04:59 - 05:00` is **not yet verified/implemented** by this change. The recovered native ScheduleInfo updater proves the placeholder and four-part range formatter, but its additional close-state path/data source has not yet been correlated. Do not claim that closed-period display is complete.

## 6. Regression test added

Added:
`tools/tests/r188607_next_gameinfo_schedule_ack_acceptance.js`

The source-level guard checks:
- R188607 success status and field sequence;
- Int64 timestamp writer calls;
- both empty strings and zero-count branches;
- unchanged old constructor;
- local epoch timestamp helper;
- R188607-only login guard;
- 04:00–04:59:59.999 daily bounds and next-day rollover;
- ordering after the existing Party/Event login state;
- unchanged raw381/logical546 mapping.

## 7. Verification boundary

- Source files and test were committed on the working branch and re-fetched for inspection.
- GitHub readback assertions will be recorded separately in the session work log.
- The Node acceptance file was added but has not been executed as a local Node process in this session.
- No C# Release build was run.
- No DB update was performed.
- No AgentServer/RoomServer restart was performed.
- No live R188607 login, raw381 packet capture, or visible ScheduleInfo test was performed.

## 8. Required next validation

1. Run the consolidated AgentServer Release build.
2. Restart AgentServer.
3. Login with R188607 and inspect `R188607_NEXT_GAMEINFO` log.
4. Capture outgoing raw381. Decode:
   - result=0;
   - status bytes;
   - zero header/count fields;
   - start/end Int64 timestamps;
   - empty strings and zero nested count.
5. Open Atelier and verify:
   - before 04:00: `--:--`;
   - during 04:00–04:59: `04:00 ~ 04:59`.
6. Separately test and trace the reported closed-period `04:59 - 05:00` state before marking it complete.

Do not mark the fix build-verified or Client-verified until those tests are actually observed.
