# G01 — Atelier Season Channel Schedule RoomKind Allowlist

- Date: 2026-12-31 (Asia/Bangkok)
- Target Client: R188607
- Event: 2025 Atelier / EventType34 / PartyType148
- Working branch: `work/r187237-room-inner-opcode-compat`
- Source branch HEAD inspected: `d0f3103ef3108b546f1b4042ff48b659c409c237`

## Finding

The Server serializer `AgentServer/AgentServer.Packet.Send/SEASON_CHANNEL_SCHEDULE_ACK.cs` constructs the Season Channel Schedule ACK's `Kinds` field directly from:

`ServerSettingHolder.ServerSettings.competitionEventUsingRoomKind`

If the setting is empty, the serializer falls back to the legacy list:

`381,382,383,384,385,386,310,311,312,313,314,369,370,371,372,373,374`

It then writes one schedule entry containing:
- integer entry ID;
- formatted start date;
- formatted end date;
- the RoomKind list string.

The serializer also checks a local override file at:

`Logs/Agent/season_schedule.txt`

If this file exists and contains valid entries, it replaces the DB-setting-derived default entry list. Therefore the deployed file, if present, takes precedence over `competitionEventUsingRoomKind`.

## User-returned live DB values

The previously supplied `tblServerSettingInfo` values include:
- `competitionEventUsingRoomKind=381,382,383,384,385,386,310,311,312,313,314,369,370,371,372,373,374`
- `CompetitionEventPeriod_StartDateTime=2026-01-01 00:00:00`
- `CompetitionEventPeriod_EndDateTime=2099-12-31 23:59:59`
- `competitionEventOn=true`
- `useCompetitionEvent=34`

The allowlist currently excludes all Atelier Client RoomKinds:
`392,393,394,395,396,397,398,399,400,402`.

## Relation to the latest DB evidence

- `EssenCompetitionEvent_MapOption` rows returned for fdNum392–395 are:
  - 392 → Map5313
  - 393 → Map98035
  - 394 → Map5314
  - 395 → Map5315
- These fdNum values do not match the Client's RoomKind-to-MapNum crosswalk and must not be treated as RoomKind IDs.
- No `GameDataCompetitionEventRoomKindInfo` rows were returned for PartyType148.
- `EssenSmartChannelSchedule` contains one broad date interval (2020-01-01 through 2099-12-31). The inspected Season Channel Schedule ACK serializer does not query this table.
- `EssenSmartChannelInfo` DDL was supplied, but its row data is not needed to explain the serializer's current `Kinds` source. No claim is made that this table is globally unused by other paths.

## Interpretation and proof boundary

**Confirmed source-level fact:** the current Season Channel Schedule ACK path serializes the configured `competitionEventUsingRoomKind` list (unless the local override file replaces it).

**Confirmed DB fact from the user's earlier returned settings:** the configured list does not include any of the ten Atelier RoomKinds.

**High-confidence hypothesis, not yet live-Client-proven:** the missing Atelier RoomKinds in this schedule payload may explain why Atelier map cards/choices are hidden or unavailable, independently of RoomKindInfo and PlayerCount rows.

The exact R188607 Client consumer branch that gates the map controls on this schedule list has not yet been proven in this report. Do not label the UI cause fully verified until the outgoing ACK payload and the Client's response are observed.

## Next controlled check

1. On the deployed AgentServer working directory, check whether `Logs/Agent/season_schedule.txt` exists. If it exists, inspect its active lines before changing DB settings; it overrides the setting.
2. If no override file exists, preserve the current `competitionEventUsingRoomKind` value and test a reversible update that appends exactly:
   `392,393,394,395,396,397,398,399,400,402`
   Do not replace the existing legacy IDs.
3. Restart AgentServer so the setting is reloaded.
4. Capture the outbound `SEASON_CHANNEL_SCHEDULE_ACK` for R188607 and verify that the serialized `Kinds` string contains all ten Atelier RoomKinds.
5. Reopen the Event Channel page and record whether the Atelier cards become visible/selectable.
6. If no UI change occurs, restore the original setting and continue tracing the Client schedule consumer. Do not change MapOption rows to compensate.

## No changes or tests claimed

This checkpoint is source/DB evidence only. No DB update, AgentServer restart, packet capture, build, or live Client test was performed in this investigation.
