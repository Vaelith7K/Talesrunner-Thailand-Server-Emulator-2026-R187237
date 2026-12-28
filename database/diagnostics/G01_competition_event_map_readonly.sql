-- G01 read-only diagnosis: Competition Event Party Info / Today Game
-- Run against the active tr_game_db connection. No INSERT/UPDATE/DELETE/DDL.
-- Capture the result sets and share them with the next AgentServer log.

SELECT DATABASE() AS current_database;

-- 1) Confirm whether the stored procedure used by raw1280/logical598 exists
-- and inspect its actual SQL before changing any event rows.
SELECT ROUTINE_SCHEMA, ROUTINE_NAME, ROUTINE_TYPE, SQL_DATA_ACCESS, DEFINER
FROM information_schema.ROUTINES
WHERE ROUTINE_SCHEMA = DATABASE()
  AND ROUTINE_NAME IN (
    'usp_competitionEvent_partyInfo',
    'usp_competitionEvent_partyUserInfo'
  )
ORDER BY ROUTINE_NAME;

SHOW CREATE PROCEDURE tr_game_db.usp_competitionEvent_partyInfo;
SHOW CREATE PROCEDURE tr_game_db.usp_competitionEvent_partyUserInfo;

-- 2) Inspect exact table/column definitions referenced by current Server code.
SELECT TABLE_NAME, COLUMN_NAME, COLUMN_TYPE, IS_NULLABLE, COLUMN_DEFAULT
FROM information_schema.COLUMNS
WHERE TABLE_SCHEMA = DATABASE()
  AND TABLE_NAME IN (
    'GameDataCompetitionEvent_PartyPointGathering',
    'EssenCompetitionEventSubParty',
    'UserCompetitionEventPartyInfo'
  )
ORDER BY TABLE_NAME, ORDINAL_POSITION;

-- 3) Current aggregate Party Point rows used by the legacy PartyInfo data path.
-- This query is read-only; do not invent/update PartyType rows based on the output.
SELECT fdPartyType, fdPoint
FROM tr_game_db.GameDataCompetitionEvent_PartyPointGathering
ORDER BY fdPartyType;

-- 4) Check available sub-party definitions without altering them.
SELECT fdMainPartyType, fdSubPartyType
FROM tr_game_db.EssenCompetitionEventSubParty
ORDER BY fdMainPartyType, fdSubPartyType;

-- 5) Confirm event schedule/config table names mentioning Competition/Event.
-- This is metadata discovery only; do not update any candidate table until
-- its Client/Server consumer and column semantics are proven.
SELECT TABLE_NAME
FROM information_schema.TABLES
WHERE TABLE_SCHEMA = DATABASE()
  AND (
    TABLE_NAME LIKE '%Competition%'
    OR TABLE_NAME LIKE '%Event%'
    OR TABLE_NAME LIKE '%Season%'
  )
ORDER BY TABLE_NAME;
