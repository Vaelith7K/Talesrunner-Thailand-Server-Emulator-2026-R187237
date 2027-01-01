-- G01 Atelier: additional room-entry and per-map support data census.
-- Target Client R188607 RoomKinds: 392-400, 402.
-- Target Client maps: 5314, 5315, 80301, 80302, 5316, 5317, 5318.
-- All statements are SELECT-only. No procedure is called and no data is changed.
--
-- Purpose:
--   (1) Check additional RoomKind guard/config tables identified by the schema catalog.
--   (2) Check map-support tables for exact Atelier MapNums.
--   (3) Keep these auxiliary settings distinct from the Server's required
--       essenroomkindid (GameMode/Channel/PlayMode), PlayerCount (Min/Max/Use),
--       and tblMapInfo (race rule/time/reward metadata).
--
-- Note: the existence of a candidate table or a returned row does not prove a
-- runtime consumer. The active Server callsites must be checked separately.

-- Result 1: experience/damage-based RoomKind entry conditions.
SELECT *
FROM EssenRoomKindEntryCondition
WHERE fdRoomKindID IN (392,393,394,395,396,397,398,399,400,402)
ORDER BY fdChannel, fdRoomKindID;

-- Result 2: RoomKind level/experience limits.
SELECT *
FROM EssenRoomKindLevelLimit
WHERE fdRoomKindID IN (392,393,394,395,396,397,398,399,400,402)
ORDER BY fdChannel, fdRoomKindID;

-- Result 3: RoomKind-specific character restrictions.
SELECT *
FROM EssenRoomKindNotUseCharacter
WHERE fdRoomKindID IN (392,393,394,395,396,397,398,399,400,402)
ORDER BY fdRoomKindID;

-- Result 4: RoomKind-specific penalty settings.
SELECT *
FROM EssenPenaltyInfo
WHERE fdRoomKindID IN (392,393,394,395,396,397,398,399,400,402)
ORDER BY fdRoomKindID;

-- Result 5: Alchemist quick-join search metadata keyed by Atelier MapNum.
SELECT *
FROM EssenAlchemistQuickJoinSearchList
WHERE fdMapNum IN (5314,5315,80301,80302,5316,5317,5318)
ORDER BY fdMapNum;

-- Result 6: RoomKind/MapNum content-mileage associations.
SELECT *
FROM EssenContentsMileage_Running
WHERE fdRoomKind IN (392,393,394,395,396,397,398,399,400,402)
   OR fdMapNum IN (5314,5315,80301,80302,5316,5317,5318)
ORDER BY fdRoomKind, fdMapNum;

-- Result 7: Tales Knight stage boost associations (auxiliary only).
SELECT *
FROM EssenTalesKnightStageBoostInfo
WHERE fdRoomKind IN ('392','393','394','395','396','397','398','399','400','402')
   OR fdMapNum IN (5314,5315,80301,80302,5316,5317,5318)
ORDER BY fdRoomKind, fdMapNum;

-- Result 8: map-generated items by Atelier MapNum.
SELECT *
FROM EssenMapGenerateItem
WHERE fdMapNum IN (5314,5315,80301,80302,5316,5317,5318)
ORDER BY fdMapNum, fdPlayerCount;

-- Result 9: map-specific character restrictions.
SELECT *
FROM EssenMapNotUseCharacter
WHERE fdMapNum IN (5314,5315,80301,80302,5316,5317,5318)
ORDER BY fdMapNum;

-- Result 10: checkpoint/lap-time map settings.
SELECT *
FROM EssenMapCheckPointLapTimeInfo
WHERE fdMapNum IN (5314,5315,80301,80302,5316,5317,5318)
ORDER BY fdMapNum;

-- Result 11: map start-item settings.
SELECT *
FROM EssenMapStartItem
WHERE fdMapNum IN (5314,5315,80301,80302,5316,5317,5318)
ORDER BY fdMapNum;

-- Result 12: map-specific competition points (scoring/reward data).
SELECT *
FROM EssenMapSpecificCompetitionPoint
WHERE fdMapNum IN (5314,5315,80301,80302,5316,5317,5318)
ORDER BY fdMapNum;

-- Result 13: collection-renewal settings attached to a MapNum.
SELECT *
FROM EssenMap_CollectionRenewal_SettingInfo
WHERE fdMapNum IN (5314,5315,80301,80302,5316,5317,5318)
ORDER BY fdMapNum;

-- Result 14: Smart Channel map settings.
SELECT *
FROM EssenSmartChannelInfo
WHERE fdMapNum IN (5314,5315,80301,80302,5316,5317,5318)
ORDER BY fdMapNum;

-- Result 15: Runlympic-specific map rules/time limits.
SELECT *
FROM EssenRunlympicMap
WHERE fdMapNum IN (5314,5315,80301,80302,5316,5317,5318)
ORDER BY fdMapNum;

-- Result 16: item-racing map configuration.
SELECT *
FROM GameDataItemRacingMapSetting
WHERE fdMapNum IN (5314,5315,80301,80302,5316,5317,5318)
ORDER BY fdMapNum;

-- Result 17: map-group membership cross-check.
SELECT *
FROM EssenMapGroupMapList
WHERE fdMapNum IN (5314,5315,80301,80302,5316,5317,5318)
ORDER BY fdMapGroupNum, fdMapNum;

-- Result 18: team-league RoomKind reward/point data. Scoring only; not RoomKindInfo.
SELECT *
FROM EssenTeamLeagueRoomKindReward
WHERE fdRoomKind IN (392,393,394,395,396,397,398,399,400,402)
ORDER BY fdRoomKind;


-- Result 19: Server-consumed Assault AttackPoint restrictions keyed by RoomKind.
-- Runtime source: RoomServer MapHolder.LoadAssaultModeLimitInfo and
-- NormalRoom.EnterRoomCheck. This is an entry restriction only; it does not
-- supply RoomKindInfo GameMode/Channel/PlayMode or PlayerCount Min/Max/Use.
SELECT *
FROM EssenAssaultModeLimitInfo
WHERE fdRoomKindID IN (392,393,394,395,396,397,398,399,400,402)
ORDER BY fdRoomKindID;
