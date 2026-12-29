-- G01 Atelier ItemPoint inventory-consumption discovery (READ ONLY)
-- Target: MariaDB 10.4 / active tr_game_db. Run while connected to the target schema.
-- No procedure is created, altered, called, or executed by this script.
--
-- Goal: discover the authoritative persistent item decrement/delete contract before
-- implementing raw1150 eServer_COMPETITION_EVENT_POINT_ADD_USE_ITEM_REQ.

SELECT
    ROUTINE_NAME,
    ROUTINE_TYPE,
    DATA_TYPE,
    SQL_DATA_ACCESS,
    SECURITY_TYPE,
    DEFINER,
    ROUTINE_DEFINITION
FROM information_schema.ROUTINES
WHERE ROUTINE_SCHEMA = DATABASE()
  AND (
       ROUTINE_NAME IN (
           'usp_deleteUserItemList',
           'usp_useShoutItem',
           'usp_useExtraAbilityItem',
           'usp_getAvatarItem',
           'usp_getActiveFuncItem',
           'usp_competitionEvent_addPoint',
           'usp_competitionEvent_partyUserInfo'
       )
       OR ROUTINE_DEFINITION LIKE '%tblAvatarUser%'
       OR ROUTINE_DEFINITION LIKE '%tblAvatarUserCharacter%'
       OR ROUTINE_DEFINITION LIKE '%usp_deleteUserItemList%'
       OR ROUTINE_DEFINITION LIKE '%UserCompetitionEventPartyInfo%'
  )
ORDER BY ROUTINE_TYPE, ROUTINE_NAME;

-- Triggers can consume/decrement inventory even when the C# caller does not show DML.
SELECT
    TRIGGER_NAME,
    EVENT_OBJECT_TABLE,
    ACTION_TIMING,
    EVENT_MANIPULATION,
    ACTION_STATEMENT
FROM information_schema.TRIGGERS
WHERE TRIGGER_SCHEMA = DATABASE()
  AND EVENT_OBJECT_TABLE IN ('tblAvatarUser', 'tblAvatarUserCharacter')
ORDER BY EVENT_OBJECT_TABLE, EVENT_MANIPULATION, TRIGGER_NAME;

-- Confirm storage engines before designing an atomic procedure.
SELECT TABLE_NAME, ENGINE
FROM information_schema.TABLES
WHERE TABLE_SCHEMA = DATABASE()
  AND TABLE_NAME IN ('tblAvatarUser', 'tblAvatarUserCharacter', 'UserCompetitionEventPartyInfo', 'EssenCompetitionEventInfo')
ORDER BY TABLE_NAME;


-- Confirm how the four Client ItemPoint ItemNums are classified in the active DB.
-- tblAvatarItemDesc is the metadata source used by usp_getAvatarItem.
SELECT fdItemNum, fdCharacter, fdPosition, fdItemKind
FROM tblAvatarItemDesc
WHERE fdItemNum IN (132388, 132394, 132400, 132406)
ORDER BY fdItemNum;

-- Check whether the test user owns any of the four Potion ItemNums and which inventory table stores them.
-- This query lists rows for all users; add `AND fdUserNum = <test-user-number>` to either branch if needed.
SELECT 'tblAvatarUser' AS InventoryTable, fdUserNum, fdItemDescNum, fdCount
FROM tblAvatarUser
WHERE fdItemDescNum IN (132388, 132394, 132400, 132406)
UNION ALL
SELECT 'tblAvatarUserCharacter' AS InventoryTable, fdUserNum, fdItemDescNum, fdCount
FROM tblAvatarUserCharacter
WHERE fdItemDescNum IN (132388, 132394, 132400, 132406)
ORDER BY fdUserNum, fdItemDescNum, InventoryTable;

-- Confirm the inventory columns/keys used by the returned routines.
SELECT TABLE_NAME, COLUMN_NAME, COLUMN_TYPE, IS_NULLABLE, COLUMN_KEY, EXTRA
FROM information_schema.COLUMNS
WHERE TABLE_SCHEMA = DATABASE()
  AND TABLE_NAME IN ('tblAvatarUser', 'tblAvatarUserCharacter')
ORDER BY TABLE_NAME, ORDINAL_POSITION;

-- If a target routine is listed but ROUTINE_DEFINITION is NULL/truncated, run
-- SHOW CREATE PROCEDURE usp_deleteUserItemList;
-- SHOW CREATE PROCEDURE usp_useShoutItem;
-- SHOW CREATE PROCEDURE usp_useExtraAbilityItem;
-- and share those exact definitions. Do not execute a candidate procedure to test it.


-- J) Wider metadata-only sweep for indirect persistent inventory mutators.
-- This includes named item/use/delete/consume routines even when their body
-- delegates the actual table change to a helper procedure.
SELECT
    ROUTINE_NAME,
    ROUTINE_TYPE,
    SQL_DATA_ACCESS,
    SECURITY_TYPE,
    DEFINER,
    ROUTINE_DEFINITION
FROM information_schema.ROUTINES
WHERE ROUTINE_SCHEMA = DATABASE()
  AND (
       ROUTINE_NAME REGEXP 'item|avatar|inventory|consume|use|delete|competitionevent'
       OR ROUTINE_DEFINITION REGEXP 'tblAvatarUser|tblAvatarUserCharacter|usp_deleteUserItemList|fdItemDescNum|fdCount'
  )
ORDER BY ROUTINE_TYPE, ROUTINE_NAME;

-- K) Triggers anywhere in this schema that name either inventory table or
-- delegate by an item/count helper name. Do not restrict this to triggers
-- attached directly to tblAvatarUser/tblAvatarUserCharacter.
SELECT
    TRIGGER_NAME,
    EVENT_OBJECT_TABLE,
    ACTION_TIMING,
    EVENT_MANIPULATION,
    ACTION_STATEMENT
FROM information_schema.TRIGGERS
WHERE TRIGGER_SCHEMA = DATABASE()
  AND ACTION_STATEMENT REGEXP 'tblAvatarUser|tblAvatarUserCharacter|usp_deleteUserItemList|fdItemDescNum|fdCount'
ORDER BY EVENT_OBJECT_TABLE, TRIGGER_NAME;

-- L) Scheduled events that may mutate persistent inventory without a C# caller.
SELECT EVENT_NAME, STATUS, EVENT_DEFINITION
FROM information_schema.EVENTS
WHERE EVENT_SCHEMA = DATABASE()
  AND EVENT_DEFINITION REGEXP 'tblAvatarUser|tblAvatarUserCharacter|usp_deleteUserItemList|fdItemDescNum|fdCount'
ORDER BY EVENT_NAME;

-- Metadata is not enough when ROUTINE_DEFINITION is NULL or truncated.
-- For each candidate found above, capture its exact SHOW CREATE output,
-- including DEFINER, SQL SECURITY, SQL mode and charset/collation metadata.
