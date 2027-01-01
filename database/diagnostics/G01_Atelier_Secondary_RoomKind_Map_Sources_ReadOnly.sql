-- G01 Atelier: inspect secondary DB tables that may carry RoomKind/MapNum
-- provenance. SELECT/SHOW only; safe to run in Navicat against tr_game_db.
-- Target Client RoomKinds: 392-400, 402. Target maps: 5314,5315,80301,80302,5316,5317,5318.
-- IMPORTANT: rows in scoring/competition tables do not automatically define
-- AgentServer RoomKindInfo or RoomServer MapInfo. This diagnostic only gathers evidence.

-- Result 1: explicit RoomKind/MapNum event mapping candidates.
SELECT *
FROM EssenMapEvent
WHERE fdRoomKindID IN (392,393,394,395,396,397,398,399,400,402)
   OR fdMapNum IN (5314,5315,80301,80302,5316,5317,5318)
ORDER BY fdRoomKindID, fdMapNum;

-- Result 2: RoomKind-to-Map board data.
SELECT *
FROM EssenMapBoardInfo
WHERE fdRoomKindID IN (392,393,394,395,396,397,398,399,400,402)
   OR fdMapNum IN (5314,5315,80301,80302,5316,5317,5318)
ORDER BY fdRoomKindID, fdMapNum;

-- Result 3: existing RoomKind-to-Map crosswalk, including controls.
SELECT *
FROM EssenMapNumByRoomKind
WHERE fdRoomKindID IN (381,382,383,384,385,386,392,393,394,395,396,397,398,399,400,402)
   OR fdMapNum IN (5308,5309,80201,80202,5310,5311,5314,5315,80301,80302,5316,5317,5318)
ORDER BY fdRoomKindID, fdMapNum;

-- Result 4: competition point logic keyed by RoomKind. This may be scoring-only.
SELECT * FROM EssenCompetitionEventPoint2_Logic_RoomKind_GameMode
WHERE fdRoomKind IN (392,393,394,395,396,397,398,399,400,402)
ORDER BY fdRoomKind;

-- Result 5: other point-logic rows keyed by RoomKind; scoring evidence only.
SELECT 'boss' AS SourceTable, fdRoomKind, fdSuccessPoint AS Value1, fdFailPoint AS Value2
FROM EssenCompetitionEventPoint2_Logic_Boss
WHERE fdRoomKind IN (392,393,394,395,396,397,398,399,400,402)
UNION ALL
SELECT 'teamplay', fdRoomKind, fdVictoryPoint, fdLosePoint
FROM EssenCompetitionEventPoint2_Logic_TeamPlay
WHERE fdRoomKind IN (392,393,394,395,396,397,398,399,400,402)
UNION ALL
SELECT 'underdogbonus', fdRoomKind, fdMaxStreakLose, fdRatio
FROM EssenCompetitionEventPoint2_Logic_UnderdogBonus
WHERE fdRoomKind IN (392,393,394,395,396,397,398,399,400,402)
ORDER BY SourceTable, fdRoomKind;

-- Result 6: competition event runtime/config data keyed by RoomKind.
SELECT * FROM GameDataCompetitionEventRoomKindInfo
WHERE fdRoomKind IN (392,393,394,395,396,397,398,399,400,402)
ORDER BY fdScheduleNum, fdPartyType, fdRoomKind;

-- Result 7: other RoomKind-scoped restrictions/configuration. These do not
-- replace essenroomkindid, but can reveal whether Atelier IDs were provisioned.
SELECT 'playlimit' AS SourceTable, fdRoomKind AS RoomKindID, fdCount AS Value1, NULL AS Value2
FROM EssenCompetitionEvent_PlayLimit
WHERE fdRoomKind IN (392,393,394,395,396,397,398,399,400,402)
UNION ALL
SELECT 'roomkind_playlimit', fdRoomKind, fdCount, NULL
FROM EssenRoomKind_PlayLimit
WHERE fdRoomKind IN (392,393,394,395,396,397,398,399,400,402)
UNION ALL
SELECT 'guildbonuspoint', fdRoomKind, fdGuildBonusPoint, fdMapNum
FROM EssenRoomKindGuildBonusPoint
WHERE fdRoomKind IN (392,393,394,395,396,397,398,399,400,402)
ORDER BY SourceTable, RoomKindID;

-- Result 8: table definitions to verify available columns and keys.
SHOW CREATE TABLE EssenMapEvent;
SHOW CREATE TABLE EssenMapBoardInfo;
SHOW CREATE TABLE GameDataCompetitionEventRoomKindInfo;
SHOW CREATE TABLE EssenCompetitionEventPoint2_Logic_RoomKind_GameMode;
