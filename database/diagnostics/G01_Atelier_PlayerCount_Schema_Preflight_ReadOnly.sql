-- G01 / R188607 — Atelier PlayerCount schema preflight
-- Read-only. No DML, DDL, CALL, transaction or data mutation.
-- Purpose: establish exact constraints before preparing a guarded PlayerCount test.

-- Result 1: exact column definitions/defaults/nullability.
SELECT ORDINAL_POSITION, COLUMN_NAME, COLUMN_TYPE, IS_NULLABLE,
       COLUMN_DEFAULT, EXTRA
FROM INFORMATION_SCHEMA.COLUMNS
WHERE TABLE_SCHEMA = DATABASE()
  AND LOWER(TABLE_NAME) = LOWER('EssenCompetitionEvent_PlayerCount')
ORDER BY ORDINAL_POSITION;

-- Result 2: all indexes/primary/unique keys.
SELECT INDEX_NAME, NON_UNIQUE, SEQ_IN_INDEX, COLUMN_NAME,
       COLLATION, CARDINALITY
FROM INFORMATION_SCHEMA.STATISTICS
WHERE TABLE_SCHEMA = DATABASE()
  AND LOWER(TABLE_NAME) = LOWER('EssenCompetitionEvent_PlayerCount')
ORDER BY INDEX_NAME, SEQ_IN_INDEX;

-- Result 3: triggers attached to the PlayerCount table.
SELECT TRIGGER_NAME, ACTION_TIMING, EVENT_MANIPULATION,
       ACTION_STATEMENT
FROM INFORMATION_SCHEMA.TRIGGERS
WHERE TRIGGER_SCHEMA = DATABASE()
  AND LOWER(EVENT_OBJECT_TABLE) = LOWER('EssenCompetitionEvent_PlayerCount')
ORDER BY TRIGGER_NAME;

-- Result 4: complete DDL.
SHOW CREATE TABLE EssenCompetitionEvent_PlayerCount;

-- Result 5: current historical comparator rows and any newly inserted target rows.
SELECT fdRoomKindID, fdMin, fdMax, fdUse
FROM EssenCompetitionEvent_PlayerCount
WHERE fdRoomKindID BETWEEN 285 AND 402
ORDER BY fdRoomKindID;
