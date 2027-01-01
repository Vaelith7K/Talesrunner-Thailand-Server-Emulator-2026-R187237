-- G01 / R188607 / Atelier
-- READ ONLY: determine whether MapOption is explicitly linked to Server
-- RoomKindInfo / PlayerCount through stored routines, foreign keys or triggers.
-- No DDL, DML, CALL, transaction changes, or data mutation.
--
-- ROUTINE_DEFINITION may be NULL/truncated for a DB user without routine
-- metadata privileges. If result set 1 is empty, confirm the Navicat account
-- can view routine definitions before treating the absence as conclusive.

-- 1) Stored routines whose definitions mention any relevant table.
SELECT
    ROUTINE_SCHEMA,
    ROUTINE_NAME,
    ROUTINE_TYPE,
    SQL_DATA_ACCESS,
    IS_DETERMINISTIC
FROM INFORMATION_SCHEMA.ROUTINES
WHERE ROUTINE_SCHEMA = DATABASE()
  AND (
      LOWER(COALESCE(ROUTINE_DEFINITION, '')) LIKE '%essencompetitionevent_mapoption%'
      OR LOWER(COALESCE(ROUTINE_DEFINITION, '')) LIKE '%essenroomkindid%'
      OR LOWER(COALESCE(ROUTINE_DEFINITION, '')) LIKE '%essencompetitionevent_playercount%'
  )
ORDER BY ROUTINE_TYPE, ROUTINE_NAME;

-- 2) Declared foreign keys in either direction among the relevant tables.
SELECT
    TABLE_NAME,
    COLUMN_NAME,
    CONSTRAINT_NAME,
    REFERENCED_TABLE_NAME,
    REFERENCED_COLUMN_NAME
FROM INFORMATION_SCHEMA.KEY_COLUMN_USAGE
WHERE TABLE_SCHEMA = DATABASE()
  AND REFERENCED_TABLE_NAME IS NOT NULL
  AND (
      TABLE_NAME IN (
          'EssenCompetitionEvent_MapOption',
          'essenroomkindid',
          'EssenCompetitionEvent_PlayerCount',
          'EssenMapNumByRoomKind'
      )
      OR REFERENCED_TABLE_NAME IN (
          'EssenCompetitionEvent_MapOption',
          'essenroomkindid',
          'EssenCompetitionEvent_PlayerCount',
          'EssenMapNumByRoomKind'
      )
  )
ORDER BY TABLE_NAME, CONSTRAINT_NAME, COLUMN_NAME;

-- 3) Triggers attached to the relevant tables.
SELECT
    TRIGGER_NAME,
    EVENT_MANIPULATION,
    EVENT_OBJECT_TABLE,
    ACTION_TIMING,
    ACTION_STATEMENT
FROM INFORMATION_SCHEMA.TRIGGERS
WHERE TRIGGER_SCHEMA = DATABASE()
  AND EVENT_OBJECT_TABLE IN (
      'EssenCompetitionEvent_MapOption',
      'essenroomkindid',
      'EssenCompetitionEvent_PlayerCount',
      'EssenMapNumByRoomKind'
  )
ORDER BY EVENT_OBJECT_TABLE, TRIGGER_NAME;

-- 4) Full table DDL (columns, keys, indexes, engine, constraints).
SHOW CREATE TABLE EssenCompetitionEvent_MapOption;
SHOW CREATE TABLE essenroomkindid;
SHOW CREATE TABLE EssenCompetitionEvent_PlayerCount;
SHOW CREATE TABLE EssenMapNumByRoomKind;
