-- G01 / R188607 / 2025 Atelier TR Auction
-- READ ONLY: discover the deployed DB model behind TR_Auction GetAuctionInfo.
-- Run against the active game database in Navicat and return EVERY result set.
-- MariaDB 10.4 compatible. SELECT-only: no DDL, DML, CALL, or transaction changes.
--
-- Important distinction:
--   Client raw outer opcode 2170 is the TR_Auction nested protocol.
--   The profile's legacy Thank Offering logical opcode 2170 is mapped from raw 2162.
--   Do NOT map raw 2170 into the shared logical opcode table.
--
-- This discovery script does not assume table/procedure names. It inventories
-- objects and visible definitions containing auction/tender/bid/attendance terms.
-- ROUTINE_DEFINITION / VIEW_DEFINITION / ACTION_STATEMENT may be NULL or truncated
-- when the Navicat account lacks metadata privileges.

-- Result 1: candidate tables and views.
SELECT TABLE_NAME, TABLE_TYPE, ENGINE
FROM INFORMATION_SCHEMA.TABLES
WHERE TABLE_SCHEMA = DATABASE()
  AND (
      LOWER(TABLE_NAME) LIKE '%auction%'
      OR LOWER(TABLE_NAME) LIKE '%tender%'
      OR LOWER(TABLE_NAME) LIKE '%bid%'
      OR LOWER(TABLE_NAME) LIKE '%attendance%'
      OR LOWER(TABLE_NAME) LIKE '%eventchannel%'
      OR LOWER(TABLE_NAME) LIKE '%event_channel%'
  )
ORDER BY TABLE_TYPE, TABLE_NAME;

-- Result 2: all columns from candidate objects, including generic column names.
SELECT TABLE_NAME, COLUMN_NAME, ORDINAL_POSITION, DATA_TYPE, COLUMN_TYPE,
       IS_NULLABLE, COLUMN_KEY, COLUMN_DEFAULT
FROM INFORMATION_SCHEMA.COLUMNS
WHERE TABLE_SCHEMA = DATABASE()
  AND (
      LOWER(TABLE_NAME) LIKE '%auction%'
      OR LOWER(TABLE_NAME) LIKE '%tender%'
      OR LOWER(TABLE_NAME) LIKE '%bid%'
      OR LOWER(TABLE_NAME) LIKE '%attendance%'
      OR LOWER(TABLE_NAME) LIKE '%eventchannel%'
      OR LOWER(TABLE_NAME) LIKE '%event_channel%'
  )
ORDER BY TABLE_NAME, ORDINAL_POSITION;

-- Result 3: routines whose names or visible definitions suggest Auction support.
SELECT ROUTINE_SCHEMA, ROUTINE_NAME, ROUTINE_TYPE, SQL_DATA_ACCESS,
       IS_DETERMINISTIC, LENGTH(ROUTINE_DEFINITION) AS DefinitionLength,
       CASE WHEN ROUTINE_DEFINITION IS NULL
            THEN 'NULL / NOT VISIBLE' ELSE 'VISIBLE' END AS DefinitionVisibility
FROM INFORMATION_SCHEMA.ROUTINES
WHERE ROUTINE_SCHEMA = DATABASE()
  AND (
      LOWER(ROUTINE_NAME) LIKE '%auction%'
      OR LOWER(ROUTINE_NAME) LIKE '%tender%'
      OR LOWER(ROUTINE_NAME) LIKE '%bid%'
      OR LOWER(ROUTINE_NAME) LIKE '%attendance%'
      OR LOWER(COALESCE(ROUTINE_DEFINITION, '')) LIKE '%auction%'
      OR LOWER(COALESCE(ROUTINE_DEFINITION, '')) LIKE '%tender%'
      OR LOWER(COALESCE(ROUTINE_DEFINITION, '')) LIKE '%bid%'
      OR LOWER(COALESCE(ROUTINE_DEFINITION, '')) LIKE '%attendance%'
  )
ORDER BY ROUTINE_TYPE, ROUTINE_NAME;

-- Result 4: full visible routine definitions for the matching routines.
SELECT ROUTINE_NAME, ROUTINE_TYPE, ROUTINE_DEFINITION
FROM INFORMATION_SCHEMA.ROUTINES
WHERE ROUTINE_SCHEMA = DATABASE()
  AND (
      LOWER(ROUTINE_NAME) LIKE '%auction%'
      OR LOWER(ROUTINE_NAME) LIKE '%tender%'
      OR LOWER(ROUTINE_NAME) LIKE '%bid%'
      OR LOWER(ROUTINE_NAME) LIKE '%attendance%'
      OR LOWER(COALESCE(ROUTINE_DEFINITION, '')) LIKE '%auction%'
      OR LOWER(COALESCE(ROUTINE_DEFINITION, '')) LIKE '%tender%'
      OR LOWER(COALESCE(ROUTINE_DEFINITION, '')) LIKE '%bid%'
      OR LOWER(COALESCE(ROUTINE_DEFINITION, '')) LIKE '%attendance%'
  )
ORDER BY ROUTINE_TYPE, ROUTINE_NAME;

-- Result 5: views whose name or visible definition references Auction terms.
SELECT TABLE_NAME AS VIEW_NAME, VIEW_DEFINITION
FROM INFORMATION_SCHEMA.VIEWS
WHERE TABLE_SCHEMA = DATABASE()
  AND (
      LOWER(TABLE_NAME) LIKE '%auction%'
      OR LOWER(TABLE_NAME) LIKE '%tender%'
      OR LOWER(TABLE_NAME) LIKE '%bid%'
      OR LOWER(TABLE_NAME) LIKE '%attendance%'
      OR LOWER(COALESCE(VIEW_DEFINITION, '')) LIKE '%auction%'
      OR LOWER(COALESCE(VIEW_DEFINITION, '')) LIKE '%tender%'
      OR LOWER(COALESCE(VIEW_DEFINITION, '')) LIKE '%bid%'
      OR LOWER(COALESCE(VIEW_DEFINITION, '')) LIKE '%attendance%'
  )
ORDER BY TABLE_NAME;

-- Result 6: triggers on candidate tables or with matching action bodies.
SELECT TRIGGER_NAME, EVENT_OBJECT_TABLE, EVENT_MANIPULATION,
       ACTION_TIMING, ACTION_STATEMENT
FROM INFORMATION_SCHEMA.TRIGGERS
WHERE TRIGGER_SCHEMA = DATABASE()
  AND (
      LOWER(EVENT_OBJECT_TABLE) LIKE '%auction%'
      OR LOWER(EVENT_OBJECT_TABLE) LIKE '%tender%'
      OR LOWER(EVENT_OBJECT_TABLE) LIKE '%bid%'
      OR LOWER(EVENT_OBJECT_TABLE) LIKE '%attendance%'
      OR LOWER(COALESCE(ACTION_STATEMENT, '')) LIKE '%auction%'
      OR LOWER(COALESCE(ACTION_STATEMENT, '')) LIKE '%tender%'
      OR LOWER(COALESCE(ACTION_STATEMENT, '')) LIKE '%bid%'
      OR LOWER(COALESCE(ACTION_STATEMENT, '')) LIKE '%attendance%'
  )
ORDER BY EVENT_OBJECT_TABLE, TRIGGER_NAME;

-- Result 7: scheduled DB events whose names or visible definitions mention Auction.
SELECT EVENT_NAME, STATUS, EVENT_TYPE, EXECUTE_AT, INTERVAL_VALUE,
       INTERVAL_FIELD, STARTS, ENDS, EVENT_DEFINITION
FROM INFORMATION_SCHEMA.EVENTS
WHERE EVENT_SCHEMA = DATABASE()
  AND (
      LOWER(EVENT_NAME) LIKE '%auction%'
      OR LOWER(EVENT_NAME) LIKE '%tender%'
      OR LOWER(EVENT_NAME) LIKE '%bid%'
      OR LOWER(COALESCE(EVENT_DEFINITION, '')) LIKE '%auction%'
      OR LOWER(COALESCE(EVENT_DEFINITION, '')) LIKE '%tender%'
      OR LOWER(COALESCE(EVENT_DEFINITION, '')) LIKE '%bid%'
  )
ORDER BY EVENT_NAME;
