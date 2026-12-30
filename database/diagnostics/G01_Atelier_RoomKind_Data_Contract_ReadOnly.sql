-- G01 Atelier RoomKind data contract
-- Target: active tr_game_db / MariaDB 10.4.
-- STRICTLY READ ONLY: INFORMATION_SCHEMA and SELECT only; no DDL, DML,
-- procedure calls, settings changes, temporary/persistent object creation.
--
-- R188607 resource crosswalk:
-- Join_1..Join_10 => RoomKind 392..400 and 402.
-- Maps: 5314,5315,80301,80302,5316,5317,5314,5314,5314,5318.
-- GameRoomUI SingleTeamCountRoomKind lists 392..400, but not 402.
-- Do not assume RoomMode or Client TeamMode values equal DB GameMode/Channel.

-- 1. Exact DB field/key metadata for the two loader sources and map lookup.
SELECT TABLE_NAME, ORDINAL_POSITION, COLUMN_NAME, COLUMN_TYPE,
       IS_NULLABLE, COLUMN_DEFAULT, COLUMN_KEY
FROM information_schema.COLUMNS
WHERE TABLE_SCHEMA = DATABASE()
  AND TABLE_NAME IN ('essenroomkindid',
                     'essencompetitionevent_playercount',
                     'EssenMapNumByRoomKind')
ORDER BY TABLE_NAME, ORDINAL_POSITION;

SELECT TABLE_NAME, INDEX_NAME, NON_UNIQUE, SEQ_IN_INDEX, COLUMN_NAME
FROM information_schema.STATISTICS
WHERE TABLE_SCHEMA = DATABASE()
  AND TABLE_NAME IN ('essenroomkindid',
                     'essencompetitionevent_playercount',
                     'EssenMapNumByRoomKind')
ORDER BY TABLE_NAME, INDEX_NAME, SEQ_IN_INDEX;

-- 2. All room kinds in the nearby reference range. Rows 381..391 are
-- comparison context only; do not transplant their values into Atelier.
SELECT *
FROM essenroomkindid
WHERE fdRoomKindID BETWEEN 381 AND 402
ORDER BY fdRoomKindID;

-- 3. Include disabled PlayerCount rows, not only fdUse=1. The Server loader
-- reads enabled rows only; disabled rows may still explain an old setting.
SELECT *
FROM essencompetitionevent_playercount
WHERE fdRoomKindID BETWEEN 381 AND 402
ORDER BY fdRoomKindID;

-- 4. Confirm the map lookup table exists, then query it only if present.
SELECT TABLE_NAME
FROM information_schema.TABLES
WHERE TABLE_SCHEMA = DATABASE()
  AND TABLE_NAME = 'EssenMapNumByRoomKind';

SET @has_essen_map_by_room_kind := (
    SELECT COUNT(*)
    FROM information_schema.TABLES
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'EssenMapNumByRoomKind'
);
SET @map_lookup_sql := IF(
    @has_essen_map_by_room_kind > 0,
    'SELECT * FROM EssenMapNumByRoomKind WHERE fdRoomKindID BETWEEN 392 AND 402 ORDER BY fdRoomKindID, fdMapNum',
    'SELECT ''EssenMapNumByRoomKind table is absent'' AS diagnostic'
);
PREPARE g01_map_lookup_stmt FROM @map_lookup_sql;
EXECUTE g01_map_lookup_stmt;
DEALLOCATE PREPARE g01_map_lookup_stmt;

-- 5. The Server's RoomKind loader depends on this procedure projection.
SHOW CREATE PROCEDURE usp_getRoomKindID;

-- 6. Active values only; this is a read-only runtime snapshot.
SELECT fdKey, fdValue
FROM tblServerSettingInfo
WHERE fdKey IN ('competitionEventOn', 'useCompetitionEvent')
ORDER BY fdKey;
