-- G01 Atelier map and room-kind evidence follow-up
-- Target: active tr_game_db / MariaDB 10.4.
-- STRICTLY READ ONLY: SELECT only. No CALL, DDL, DML, temp objects,
-- settings changes, or transaction control.
-- MapNum crosswalk from R188607 Client resource:
-- 5314, 5315, 80301, 80302, 5316, 5317, 5314, 5314, 5314, 5318.

-- 1. Exact server map records used by usp_getMapInfo().
SELECT * FROM tblMapInfo
WHERE fdMapNum IN (5314,5315,80301,80302,5316,5317,5318)
ORDER BY fdMapNum;

-- 2. Map-level Competition Event options. These are map rows, not
-- RoomKind PlayerCount rows; inspect exact IDs and meanings before
-- considering any mapping between the two contracts.
SELECT * FROM EssenCompetitionEvent_MapOption
WHERE fdMapNum IN (5314,5315,80301,80302,5316,5317,5318)
ORDER BY fdMapNum, fdNum;

-- 3. RoomKind attribute rows, including legacy comparison context.
SELECT * FROM EssenRoomKindAttr
WHERE fdRoomKindID BETWEEN 381 AND 402
ORDER BY fdRoomKindID, fdAttrKey;

-- 4. Event map-to-room-kind usage records for either the target kinds
-- or the Atelier map numbers.
SELECT * FROM EssenMapEvent
WHERE fdRoomkindID BETWEEN 381 AND 402
   OR fdMapNum IN (5314,5315,80301,80302,5316,5317,5318)
ORDER BY fdRoomkindID, fdMapNum, fdEventKey;

-- 5. Optional RoomKind-to-Map relation. Current map check is disabled.
SELECT * FROM EssenMapNumByRoomKind
WHERE fdRoomKindID BETWEEN 381 AND 402
ORDER BY fdRoomKindID, fdMapNum;

-- 6. Confirm active feature switches.
SELECT fdKey, fdValue FROM tblServerSettingInfo
WHERE fdKey IN ('competitionEventOn', 'useCompetitionEvent',
                'useMapNumByRoomKindIDCheck')
ORDER BY fdKey;