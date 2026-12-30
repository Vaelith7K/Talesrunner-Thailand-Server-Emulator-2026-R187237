# G01 — Atelier Collection Resource Schedule Parameters

- Recorded: 2026-12-31
- Active Client target: R188607
- Research repository: `Vaelith7K/TalesRunner-R188607-Server-Research`
- Research branch: `main`
- Research HEAD at inspection: `b3d8e191e06aadc5932c1b74cd3066180571bceb`
- Scope: exact schedule date values embedded in two Atelier Collection resource files. These values are recorded independently from the raw381 daily/closing UI window.

## 1. Category Collection — CollectionType175

Source:
- Path: `script/eventchannel/winter2025/atelier_collection_category.data`
- Blob SHA: `b4175e65528d38bb091671dc4defe2776e642a3e`
- Resource row:
  ```json
  {"Index":1,"TabBtnName":"TabBtn1","DisableImg":"TabBtn1DisImg","CollectionType":175,"Schedule_Start":"2025-12-09 00:00:00","Schedule_End":"2027-06-11 05:00:00","DisMent":""}
  ```

Observed parameter values:
- Index: `1`
- Tab button: `TabBtn1`
- Disabled image: `TabBtn1DisImg`
- CollectionType: `175`
- Schedule_Start: `2025-12-09 00:00:00`
- Schedule_End: `2027-06-11 05:00:00`
- DisMent: empty string

## 2. My Atelier Collection — CollectionType187

Source:
- Path: `script/eventchannel/winter2025/atelier_myateliercollectiondata.data`
- Blob SHA: `38c3aac03da4566b097f218723e800dfdb4e3031`
- Resource row:
  ```json
  {"Index":1,"TabBtnName":"TabBtn1","DisableImg":"TabBtn1DisImg","CollectionType":187,"Schedule_Start":"2023-06-01 00:00:00","Schedule_End":"2027-09-13 06:00:00","DisMent":""}
  ```

Observed parameter values:
- Index: `1`
- Tab button: `TabBtn1`
- Disabled image: `TabBtn1DisImg`
- CollectionType: `187`
- Schedule_Start: `2023-06-01 00:00:00`
- Schedule_End: `2027-09-13 06:00:00`
- DisMent: empty string

## 3. Date/time format and semantic boundary

What is directly established:
- Both resources carry strings in the visible format `yyyy-MM-dd HH:mm:ss`.
- The two windows have different start and end values and belong to different CollectionType IDs.
- The resources are Client-side EventChannel/Winter2025 Atelier data, not values read from the Server DB in the inspected source.

What remains unknown:
- The timezone/clock domain used when these strings are parsed and compared.
- Whether the end comparison is inclusive, exclusive or normalized to a day boundary.
- Whether `Schedule_Start/End` directly disables the named tab or feeds a broader feature-state object.
- Whether an out-of-range state affects only UI visibility, also suppresses Client requests, or is rechecked by the Server.
- Whether the empty `DisMent` field is a sentinel or simply an empty disabled-message value.

Do not silently interpret the time values as Thailand local time, UTC, or inclusive/exclusive bounds until the relevant Client parser/comparison is traced.

## 4. Relationship to the Atelier ScheduleInfo raw381 window

These resource date windows are **not** the daily/closing values displayed by the separate Lobby `ScheduleInfo` control.

The native ScheduleInfo updater at VA `0x140170140` reads the two QWORD bounds from the Client singleton at offsets `+0x9708/+0x9710`. Those are supplied by the raw381 `COMPETITION_EVENT_NEXT_GAMEINFO_ACK` parser. Its Server daily/closing values are currently:
- Daily: 04:00:00.000–04:59:59.999.
- Closing: 04:59:00.000–05:00:00.000.

The CollectionType175 and CollectionType187 resource dates are separate per-panel date parameters. No evidence currently shows these resource strings are copied into singleton +0x9708/+0x9710 or control the Lobby ScheduleInfo text.

At the current inspection date 2026-12-31, both resource ranges include the current calendar date as written. This statement compares the literal displayed dates only; timezone conversion and Client boundary semantics remain unresolved.

## 5. Other candidates inspected / ruled out

- `script/eventchannel/winter2025/atelier_leaflet.txt` blob `3f4d61d154f53d85d0807b5a377ea65c35fe9998` has a CSV header (`fdDate,fdSequence,fdCTRLName,fdType,fdContent`) but no explicit 04:00/04:59/05:00 schedule literals or Schedule_Start/End values in the inspected content.
- `script/eventchannel/winter2025/atelier_scenariodata.data` blob `38f0f611fa3fccecdea4be8867599bba21f9a0cb` contains Party types/reward IDs and localized NPC text; no schedule time/date keys were found.
- `script/content/esseneventchannelschedulereward.txt` blob `1c3c9d96c016e39dbaae1b5407381deb262aed22` has only an EventType1, playcount5, rewardGroup8920 row; it is not evidence for Atelier Collection windows.
- `script/eventchannel/eventchannelschedulesteprewarddata.data` blob `db0c94d112a7999a5bec3f84faaff98f872da7ab` describes the 2025 Spring Channel Step Reward PGNum63/HarvestType362 and is not an Atelier 2025 resource.

## 6. Server/DB impact

- No Server or DB changes were made for these resource windows.
- No corresponding DB table/procedure was identified in this pass.
- These Client resource values must not be copied into `CompetitionEventPeriod_StartDateTime`, `CompetitionEventPeriod_EndDateTime`, `essensmartchannelschedule`, or the raw381 daily/closing sender without further evidence.
- No event activation flags or feature handlers were changed.

## 7. Required next Client proof

Trace the Client resource parser that consumes `Schedule_Start` and `Schedule_End` in:
- `atelier_collection_category.data` / CollectionType175.
- `atelier_myateliercollectiondata.data` / CollectionType187.

Identify:
1. Parser and callsites that load these resource rows.
2. Date/time parser and clock domain.
3. Start/end compare operators and out-of-range UI action.
4. Whether Server requests are suppressed or merely hidden.
5. Whether either schedule shares state with raw381 manager offsets +0x9708/+0x9710.

Do not change the literal values until these semantics and the user's desired test behavior are established.

---

This is a Client-resource parameter report. The separate ScheduleInfo daily/closing parameter report is `reports/R188607/G01_Atelier_ScheduleInfo_Daily_Closing_Parameters_2026-12-31.md`.
