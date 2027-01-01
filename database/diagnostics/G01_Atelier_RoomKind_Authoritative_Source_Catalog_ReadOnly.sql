-- G01 / R188607 / 2025 Atelier
-- READ ONLY: discover any additional deployed DB table, column, routine, view,
-- or trigger that may be an authoritative source for RoomKind/GameMode/Channel/
-- PlayMode/PlayerCount/MapInfo or an indirect RoomKind-to-Map mapping.
-- Compatible with MariaDB 10.4.
-- No DDL, DML, CALL, transaction changes, or data mutation.
--
-- Return EVERY result set. Routine/view/trigger definitions may be NULL or
-- truncated if the Navicat account lacks metadata privileges.

-- 1) Candidate tables and views by object name.
SELECT TABLE_NAME, TABLE_TYPE, ENGINE
FROM INFORMATION_SCHEMA.TABLES
WHERE TABLE_SCHEMA = DATABASE()
  AND (
      LOWER(TABLE_NAME) LIKE '%roomkind%'
      OR LOWER(TABLE_NAME) LIKE '%room_kind%'
      OR LOWER(TABLE_NAME) LIKE '%room%mode%'
      OR LOWER(TABLE_NAME) LIKE '%game%mode%'
      OR LOWER(TABLE_NAME) LIKE '%play%mode%'
      OR LOWER(TABLE_NAME) LIKE '%map%num%'
      OR LOWER(TABLE_NAME) LIKE '%mapinfo%'
      OR LOWER(TABLE_NAME) LIKE '%playercount%'
      OR LOWER(TABLE_NAME) LIKE '%competition%event%'
      OR LOWER(TABLE_NAME) LIKE '%event%map%'
  )
ORDER BY TABLE_TYPE, TABLE_NAME;

-- 2) Candidate columns. Includes matching table names even when their columns
-- are generically named, plus relevant columns in other tables.
SELECT TABLE_NAME, COLUMN_NAME, ORDINAL_POSITION, DATA_TYPE, COLUMN_TYPE,
       IS_NULLABLE, COLUMN_KEY
FROM INFORMATION_SCHEMA.COLUMNS
WHERE TABLE_SCHEMA = DATABASE()
  AND (
      LOWER(TABLE_NAME) LIKE '%roomkind%'
      OR LOWER(TABLE_NAME) LIKE '%room_kind%'
      OR LOWER(TABLE_NAME) LIKE '%room%mode%'
      OR LOWER(TABLE_NAME) LIKE '%game%mode%'
      OR LOWER(TABLE_NAME) LIKE '%play%mode%'
      OR LOWER(TABLE_NAME) LIKE '%map%num%'
      OR LOWER(TABLE_NAME) LIKE '%mapinfo%'
      OR LOWER(TABLE_NAME) LIKE '%playercount%'
      OR LOWER(TABLE_NAME) LIKE '%competition%event%'
      OR LOWER(TABLE_NAME) LIKE '%event%map%'
      OR LOWER(COLUMN_NAME) LIKE '%roomkind%'
      OR LOWER(COLUMN_NAME) LIKE '%room_kind%'
      OR LOWER(COLUMN_NAME) LIKE '%room%mode%'
      OR LOWER(COLUMN_NAME) LIKE '%game%mode%'
      OR LOWER(COLUMN_NAME) LIKE '%play%mode%'
      OR LOWER(COLUMN_NAME) LIKE '%map%num%'
      OR LOWER(COLUMN_NAME) LIKE '%playercount%'
      OR LOWER(COLUMN_NAME) LIKE '%channel%'
      OR LOWER(COLUMN_NAME) LIKE '%event%type%'
      OR LOWER(COLUMN_NAME) LIKE '%party%type%'
      OR LOWER(COLUMN_NAME) LIKE '%team%mode%'
      OR LOWER(COLUMN_NAME) LIKE '%stepping%mode%'
  )
ORDER BY TABLE_NAME, ORDINAL_POSITION;

-- 3) Candidate routines by routine name or definition text.
SELECT ROUTINE_SCHEMA, ROUTINE_NAME, ROUTINE_TYPE, SQL_DATA_ACCESS,
       IS_DETERMINISTIC, LENGTH(ROUTINE_DEFINITION) AS DefinitionLength,
       CASE WHEN ROUTINE_DEFINITION IS NULL
            THEN 'NULL / NOT VISIBLE' ELSE 'VISIBLE' END AS DefinitionVisibility
FROM INFORMATION_SCHEMA.ROUTINES
WHERE ROUTINE_SCHEMA = DATABASE()
  AND (
      LOWER(ROUTINE_NAME) LIKE '%room%'
      OR LOWER(ROUTINE_NAME) LIKE '%map%'
      OR LOWER(ROUTINE_NAME) LIKE '%event%'
      OR LOWER(COALESCE(ROUTINE_DEFINITION, '')) LIKE '%roomkind%'
      OR LOWER(COALESCE(ROUTINE_DEFINITION, '')) LIKE '%essenroomkindid%'
      OR LOWER(COALESCE(ROUTINE_DEFINITION, '')) LIKE '%playercount%'
      OR LOWER(COALESCE(ROUTINE_DEFINITION, '')) LIKE '%mapoption%'
      OR LOWER(COALESCE(ROUTINE_DEFINITION, '')) LIKE '%tblmapinfo%'
      OR LOWER(COALESCE(ROUTINE_DEFINITION, '')) LIKE '%mapnum%'
  )
ORDER BY ROUTINE_TYPE, ROUTINE_NAME;

-- 4) Definitions for the routines identified by the same filter.
SELECT ROUTINE_NAME, ROUTINE_TYPE, ROUTINE_DEFINITION
FROM INFORMATION_SCHEMA.ROUTINES
WHERE ROUTINE_SCHEMA = DATABASE()
  AND (
      LOWER(ROUTINE_NAME) LIKE '%room%'
      OR LOWER(ROUTINE_NAME) LIKE '%map%'
      OR LOWER(ROUTINE_NAME) LIKE '%event%'
      OR LOWER(COALESCE(ROUTINE_DEFINITION, '')) LIKE '%roomkind%'
      OR LOWER(COALESCE(ROUTINE_DEFINITION, '')) LIKE '%essenroomkindid%'
      OR LOWER(COALESCE(ROUTINE_DEFINITION, '')) LIKE '%playercount%'
      OR LOWER(COALESCE(ROUTINE_DEFINITION, '')) LIKE '%mapoption%'
      OR LOWER(COALESCE(ROUTINE_DEFINITION, '')) LIKE '%tblmapinfo%'
      OR LOWER(COALESCE(ROUTINE_DEFINITION, '')) LIKE '%mapnum%'
  )
ORDER BY ROUTINE_TYPE, ROUTINE_NAME;

-- 5) Views whose name or definition may expose an indirect mapping.
SELECT TABLE_NAME AS VIEW_NAME, VIEW_DEFINITION
FROM INFORMATION_SCHEMA.VIEWS
WHERE TABLE_SCHEMA = DATABASE()
  AND (
      LOWER(TABLE_NAME) LIKE '%room%'
      OR LOWER(TABLE_NAME) LIKE '%map%'
      OR LOWER(TABLE_NAME) LIKE '%event%'
      OR LOWER(COALESCE(VIEW_DEFINITION, '')) LIKE '%roomkind%'
      OR LOWER(COALESCE(VIEW_DEFINITION, '')) LIKE '%playercount%'
      OR LOWER(COALESCE(VIEW_DEFINITION, '')) LIKE '%mapoption%'
      OR LOWER(COALESCE(VIEW_DEFINITION, '')) LIKE '%tblmapinfo%'
      OR LOWER(COALESCE(VIEW_DEFINITION, '')) LIKE '%mapnum%'
  )
ORDER BY TABLE_NAME;

-- 6) Triggers anywhere in the database that reference target tables in their
-- action body, or are attached directly to a target table.
SELECT TRIGGER_NAME, EVENT_OBJECT_TABLE, EVENT_MANIPULATION,
       ACTION_TIMING, ACTION_STATEMENT
FROM INFORMATION_SCHEMA.TRIGGERS
WHERE TRIGGER_SCHEMA = DATABASE()
  AND (
      LOWER(EVENT_OBJECT_TABLE) IN (
          'essencompetitionevent_mapoption',
          'essenroomkindid',
          'essencompetitionevent_playercount',
          'essenmapnumbyroomkind',
          'essenroomkindattr',
          'essenmapevent',
          'tblmapinfo'
      )
      OR LOWER(COALESCE(ACTION_STATEMENT, '')) LIKE '%essencompetitionevent_mapoption%'
      OR LOWER(COALESCE(ACTION_STATEMENT, '')) LIKE '%essenroomkindid%'
      OR LOWER(COALESCE(ACTION_STATEMENT, '')) LIKE '%essencompetitionevent_playercount%'
      OR LOWER(COALESCE(ACTION_STATEMENT, '')) LIKE '%essenmapnumbyroomkind%'
      OR LOWER(COALESCE(ACTION_STATEMENT, '')) LIKE '%essenroomkindattr%'
      OR LOWER(COALESCE(ACTION_STATEMENT, '')) LIKE '%essenmapevent%'
      OR LOWER(COALESCE(ACTION_STATEMENT, '')) LIKE '%tblmapinfo%'
  )
ORDER BY EVENT_OBJECT_TABLE, TRIGGER_NAME;
