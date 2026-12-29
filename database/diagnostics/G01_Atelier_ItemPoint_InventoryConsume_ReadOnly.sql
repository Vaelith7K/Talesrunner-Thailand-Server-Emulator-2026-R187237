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
