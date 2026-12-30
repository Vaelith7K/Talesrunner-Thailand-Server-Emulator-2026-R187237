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
- It calls wrapper VA `0x14079D9D0`.

Wrapper `0x14079D9D0` does **not** read a result/status header. It:
1. Adds `0x9700` to the Client singleton object.
2. Calls parser VA `0x140762200` directly with the original packet reader and the destination at singleton +`0x9700`.
3. After the parser returns, passes the parsed structure at +`0x9700` to the event-listener callback through vtable offset `+0x2150`.

The apparent status parser beginning at VA `0x14079DA40` is the *next dispatcher case*, not the raw381 case. The earlier status-preamble interpretation was incorrect and has been corrected in both serializer and test.

### Direct raw381 schedule structure

Parser `0x140762200` reads directly from the raw381 body:
1. Int32 header field at destination +0x00.
2. Int32 header field at +0x04.
3. Int32 record count.
4. For each record when count is nonzero: Int32, Int32, byte, byte, byte (**11 bytes per record**).
5. Int64 start timestamp at destination +0x08.
6. Int64 end timestamp at destination +0x10.
7. UInt16-length-prefixed string at +0x18.
8. Int32 at +0x38.
9. UInt16-length-prefixed string at +0x40.
10. One-byte boolean stored at +0x70.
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

Existing file `AgentServer/AgentServer.Packet.Send/CompetitionEvent_NextGameInfo.cs` had a one-argument serializer whose first body field was Int32 `1`, followed by Int32 `8` and Int32 `56`. Under the direct raw381 parser these are header field 1, header field 2, and record count — **not** a result/status code. A record count of 56 makes the Client consume 56 records before reaching the two schedule timestamps, which does not match the short legacy body and cannot populate the intended bounds correctly.

The complete `LoginTrafficManager.LoginProcess` source originally had no R188607 NextGameInfo push. The R188607 path therefore did not populate the two timestamps consumed by ScheduleInfo.

## 4. Implementation committed — R188607-only

### Success serializer overload

Added an overload to the existing compiled source file:
`AgentServer/AgentServer.Packet.Send/CompetitionEvent_NextGameInfo.cs`

The R188607 overload accepts explicit `scheduleStart` and `scheduleEnd` DateTime values and emits the exact direct-parser body, with **no result/status preamble**:
- two zero header Int32 values;
- zero top-level record count;
- start and end as Int64 values using `Utility.ConvertToTimestamp`;
- two empty UInt16-length-prefixed strings;
- zero Int32 and false byte;
- zero nested-list count.

The body order and field widths match the R188607 direct parser. The three leading Int32 values are header1, header2 and rowCount; no result/status field exists for this opcode. Empty lists are deliberately used because this correction's proven consumer is the two schedule-bound QWORDs; no unverified competition rows or rewards are fabricated.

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

The native ScheduleInfo state machine and closing-minute transition are now traced and implemented:
- During `04:59`, the helper sends bounds `04:59:00.000–05:00:00.000`, which the Client formats as `04:59 ~ 05:00`.
- A one-second Quartz actor broadcasts that closing interval once per local date to already logged-in R188607 clients.
- Users logging in during the closing minute receive the same closing bounds from the login path.
- The behavior is time-driven and is **not** gated by a separately proven event activation DB flag. That remains an explicit configuration boundary.

## 6. Regression test added

Added:
`tools/tests/r188607_next_gameinfo_schedule_ack_acceptance.js`

The source-level guard checks:
- direct raw381 field sequence with no result/status preamble;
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
   - two header Int32 zeros;
   - row count Int32 zero;
   - start/end Int64 timestamps at offsets +0x08/+0x10 in the parsed structure;
   - empty length-prefixed strings and zero nested-list count.
5. Open Atelier and verify:
   - before 04:00: `--:--`;
   - during 04:00–04:59: `04:00 ~ 04:59`.
6. Keep a Client logged in across 04:59 and verify the Quartz actor broadcasts exactly one Closing raw381 update that day; verify the Client displays `04:59 ~ 05:00` and returns to `--:--` after 05:00.

Do not mark the fix build-verified or Client-verified until those tests are actually observed.


## 9. Follow-up: native ScheduleInfo interval state machine and closing-minute update

The complete relevant branch of Client updater VA `0x140170140` was disassembled.

1. It first sets the `ScheduleInfo` control to the placeholder `--:--`.
2. It compares the Client's adjusted current timestamp (`rsi`) to the schedule bounds read from manager +0x9708/+0x9710 (`r12` = start, `r15` = end).
3. If current time is before start, it sets state `1` at scenario object +0x250 and leaves the placeholder unchanged.
4. If current time is within the interval (start inclusive, end inclusive), it sets state `2`, converts both bounds to hour/minute parts, formats `HH:mm ~ HH:mm`, and calls the ScheduleInfo text setter.
5. If current time is after end, it sets state `0` and leaves the placeholder `--:--`.

The compare conditions are exact:
- start: `cmp rsi,r12; jge` enters the active-format path at equality;
- end: `cmp rsi,r15; jg` exits only when current time is strictly greater than end.

This proves the user's three display states can be driven by two successive raw381 bounds:
- Before daily opening: send 04:00–04:59:59.999; because now < start, display stays `--:--`.
- Daily active period: within 04:00–04:59:59.999, display `04:00 ~ 04:59`.
- Closing minute: send a new interval 04:59–05:00; during that minute, display `04:59 ~ 05:00`.
- After the close interval: current time > 05:00, so the Client returns to `--:--`.

### Closing-minute sender implementation

`LoginTrafficManager.SendR188607ScheduleInfo` now chooses:
- `Daily`: 04:00:00.000 through 04:59:59.999; if login is after the daily interval, it sends the next day's bounds (leaving the Client placeholder visible until the next interval).
- `Closing`: 04:59:00.000 through 05:00:00.000 for logins occurring during 04:59.

The login path calls this shared sender immediately after existing Party/Event state setup.

A separate `R188607ScheduleInfoActor` was added in the already-compiled `LoginTrafficActor.cs` source file. `LoginTrafficManager.Init` starts its one-second Quartz job unconditionally, independently of `Conf.useLoginTrafficManager`. During 04:59, it broadcasts the Closing bounds once per local date to currently logged-in R188607 accounts only. It records the number of selected clients in `R188607_NEXT_GAMEINFO` logs. The job has a unique Quartz name `R188607ScheduleInfoDailyClose`.

This makes the close transition work for both users already logged in before 04:59 and users who log in during the closing minute.

### Verification boundary

- After correcting the erroneous result/status preamble and updating the test to inspect only the pre-timestamp region, GitHub source readback assertions passed **43/43** across serializer order, no preamble, exactly three leading Int32 values, login helper, closing actor, project inclusion, timestamp helper and raw381 mapping.
- The committed Node acceptance script was not run as a local process.
- No Release build, server startup, time-boundary simulation, AgentServer restart, raw381 capture, or live R188607 Client test has occurred.
- The exact event activation DB flag has not been made a condition of the 04:59 broadcast; the behavior here follows the user's stated daily UI phases. If the closing minute should be suppressed on a disabled event date, that requires a proven event-state input and must be added separately.

## 10. Next validation

1. Build AgentServer Release.
2. Test login at 03:59: confirm raw381 carries the next 04:00–04:59:59.999 interval and GUI shows `--:--`.
3. Test during 04:00–04:58: confirm GUI shows `04:00 ~ 04:59`.
4. Keep a Client logged in across 04:59; confirm the actor logs exactly one daily broadcast and raw381 now carries 04:59–05:00.
5. Confirm GUI changes to `04:59 ~ 05:00`, then returns to `--:--` after 05:00.


## 11. Source-structure validation after actor integration

The broadcast actor is declared in a second `namespace AgentServer.Holders` block at the end of the already compiled `LoginTrafficActor.cs` file. This preserves the existing project compile-item list; no new source file or project-file entry is required. The closing actor therefore resolves `Account`, `ClientConnection`, `GameDate`, and `LoginTrafficManager` under the same project namespaces as the existing login-traffic code.

GitHub readback source assertions after the direct-parser correction passed **43/43** across:
- NextGameInfo success body and unchanged legacy constructor;
- R188607-only daily/closing bounds selection;
- 04:59 once-per-day actor broadcast and logged-in R188607 filtering;
- unique Quartz job name;
- existing `AgentServer.csproj` inclusion of `LoginTrafficActor.cs`;
- timestamp utility and raw381/logical546 mapping;
- acceptance-test coverage of actor namespace and broadcast conditions.

This remains source-level verification only. It is not a local Node execution or C# compilation.


## 12. Wire-width and payload-size verification

Fetched `PacketWriter.cs` and `NetPacket.cs` from the same branch:
- `PacketWriter.Write(short/ushort)` writes 2 bytes.
- `Write(int)` writes 4 bytes.
- `Write(long)` writes 8 bytes.
- `WriteAnsiFixed_intSize` writes a 2-byte TRAnsi encoded byte-length followed by the bytes.
- Default `NetPacket` writer is little-endian.

For the empty-list R188607 overload, internal payload size is **43 bytes including the two-byte opcode**, computed as 2 + 12 header/count + 16 timestamps + 2 empty-string length + 4 Int32 + 2 empty-string length + 1 byte + 4 nested count. This excludes AgentServer's outer TCP framing/checksum.

Current-HEAD GitHub readback assertions passed **43/43** across serializer field order, Writer widths/endianness, payload size, profile selection, closing actor/startup order, mapping, project inclusion, workflow step, and report/test metadata. This remains source-text verification, not local Node execution or C# compilation.

## 13. Dedicated schedule parameter record

Exact UI values, interval inclusivity, local-epoch timestamp units, profile scope, activation-gating boundary, actor cadence, deployment risks and the required live boundary matrix are recorded separately in:

`reports/R188607/G01_Atelier_ScheduleInfo_Daily_Closing_Parameters_2026-12-31.md`.


## 14. Related but distinct Atelier resource date parameters

Two separate Client resource date windows were found for CollectionType175 and CollectionType187. They must not be confused with the raw381 daily/closing ScheduleInfo QWORD bounds. Their exact resource paths, blob SHAs, raw values and unproven timezone/comparison semantics are documented in:
`reports/R188607/G01_Atelier_CollectionResource_ScheduleParameters_2026-12-31.md`.
