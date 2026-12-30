-- G01: inspect the exact RoomKindInfo schema before preparing a reversible Atelier test
-- Client profile: R188607
-- Read-only schema inspection only. No DML/DDL/CALL.

-- Result 1: exact columns, types, defaults and nullability.
SELECT ORDINAL_POSITION, COLUMN_NAME, COLUMN_TYPE, IS_NULLABLE,
       COLUMN_DEFAULT, EXTRA
FROM INFORMATION_SCHEMA.COLUMNS
WHERE TABLE_SCHEMA = DATABASE()
  AND TABLE_NAME = 'essenroomkindid'
ORDER BY ORDINAL_POSITION;

-- Result 2: primary/unique/index constraints.
SELECT INDEX_NAME, NON_UNIQUE, SEQ_IN_INDEX, COLUMN_NAME,
       COLLATION, CARDINALITY
FROM INFORMATION_SCHEMA.STATISTICS
WHERE TABLE_SCHEMA = DATABASE()
  AND TABLE_NAME = 'essenroomkindid'
ORDER BY INDEX_NAME, SEQ_IN_INDEX;

-- Result 3: complete DDL, including engine, charset and constraints.
SHOW CREATE TABLE essenroomkindid;
