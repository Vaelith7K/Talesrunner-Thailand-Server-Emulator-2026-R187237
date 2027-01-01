-- G01 Atelier RoomKind / MapInfo contract follow-up
-- Target: active tr_game_db / MariaDB 10.4.
-- STRICTLY READ ONLY: INFORMATION_SCHEMA, SHOW CREATE and SELECT only.
-- No CALL, DDL, DML, settings update, temporary object, or transaction change.
--
-- Existing R188607 resource MapNum crosswalk:
-- 5314, 5315, 80301, 80302, 5316, 5317, 5314, 5314, 5314, 5318.
-- This diagnostic intentionally inspects procedure bodies first.
-- Do not CALL a routine until its returned body has been reviewed.

-- 1. Exact map metadata source used by RoomServer.MapHolder.LoadMapInfo().
SHOW CREATE PROCEDURE usp_getMapInfo;

-- 2. Room-kind attribute source used by AgentServer.RoomHolder.LoadRoomKindInfo().
SHOW CREATE PROCEDURE usp_getRoomKindAttr;

-- 3. Discover map-related tables/columns that can supply the MapInfo procedure fields.
SELECT TABLE_NAME, ORDINAL_POSITION, COLUMN_NAME, COLUMN_TYPE,
       IS_NULLABLE, COLUMN_DEFAULT, COLUMN_KEY
FROM information_schema.COLUMNS
WHERE TABLE_SCHEMA = DATABASE()
  AND (
       LOWER(TABLE_NAME) LIKE '%map%'
       OR LOWER(COLUMN_NAME) IN ('mapnum', 'fdmapnum')
  )
ORDER BY TABLE_NAME, ORDINAL_POSITION;

-- 4. Confirm the existing Atelier MapNum-to-RoomKind mapping is still empty.
SELECT *
FROM EssenMapNumByRoomKind
WHERE fdRoomKindID IN (392,393,394,395,396,397,398,399,400,402)
ORDER BY fdRoomKindID, fdMapNum;

-- 5. Inspect the active Server policy that controls the RoomServer map/kind cross-check.
SELECT fdKey, fdValue
FROM tblServerSettingInfo
WHERE fdKey = 'useMapNumByRoomKindIDCheck';

-- 6. Confirm the Atelier event setting has not changed during this diagnostic.
SELECT fdKey, fdValue
FROM tblServerSettingInfo
WHERE fdKey IN ('competitionEventOn', 'useCompetitionEvent')
ORDER BY fdKey;
