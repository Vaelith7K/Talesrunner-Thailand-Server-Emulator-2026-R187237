# G01 — Atelier MapInfo and MapOption investigation

- Date: 2026-12-31 (Asia/Bangkok)
- Client: R188607
- Event: 2025 Atelier / EventType34 / PartyType148

## User-returned procedure and setting evidence

- usp_getMapInfo selects fdMapNum, fdCanTimeAttack, fdRuleType, fdRewardLengthRate, fdGoalInLimitLapTime, fdPlayMode, fdOverhead, fdLimitLapTime and fdMapRuleType from tblMapInfo.
- usp_getRoomKindAttr selects fdRoomKindID, fdAttrKey and fdAttrValue from EssenRoomKindAttr.
- useMapNumByRoomKindIDCheck=false. Consequently absent EssenMapNumByRoomKind entries do not trigger the RoomServer map-kind rejection path in the current configuration.
- competitionEventOn=true and useCompetitionEvent=34.

## Research resource findings

- atelier_roominfo.txt maps the ten Join buttons to RoomKinds392–400 and402 and MapNums5314, 5315, 80301, 80302, 5316, 5317, 5314, 5314, 5314 and5318.
- Research essencompetitionevent_mapoption.txt has only two rows matching the Atelier MapNums: fdNum394 / MapNum5314 / fdGameMode1 / fdSteppingMode1 / fdItemMode0 / Min8 / Max8; and fdNum395 / MapNum5315 / fdGameMode0 / fdSteppingMode1 / fdItemMode1 / Min12 / Max12.
- The resource has no matching rows for 80301, 80302, 5316, 5317 or5318. These are map-level Competition Event option rows, not EssenCompetitionEvent_PlayerCount rows and not EssenRoomKindInfo rows. Do not transfer their fdGameMode or Min/Max values to RoomKind records without a proven join contract.
- Client gamemoderule.data separately associates MapNum80301 and80302 with RuleNum117, and MapNum5317 with RuleNum118. This is Client rule metadata, not proof of Server DB fdGameMode.

## Remaining database question

The exact MapInfo, MapOption, RoomKindAttr and EssenMapEvent rows for these map and room IDs have not yet been returned from the live database. The next diagnostic reads these four sources and reports the optional RoomKind-to-Map relation plus feature switches.

## Next step

Run database/diagnostics/G01_Atelier_MapInfo_MapOption_RoomKindAttr_ReadOnly.sql and return all result sets. It uses SELECT only and does not call stored procedures or mutate any DB data. Based on the results, determine which values are supported for map-level game behavior and whether any EventMap/RoomKindAttr rows establish a RoomKind contract. Keep GameMode, Channel, PlayMode and PlayerCount unresolved until supported by authoritative rows or a verified source mapping.