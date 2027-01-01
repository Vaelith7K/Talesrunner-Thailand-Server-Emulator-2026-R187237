-- G01 / R188607 Atelier PartyJoin DB contract discovery
-- READ ONLY: INFORMATION_SCHEMA and SELECT statements only.
-- No INSERT, UPDATE, DELETE, REPLACE, CREATE, ALTER or DROP.
-- Run against the active tr_game_db connection and export every result set.
-- Client/server source facts to cross-check: Type47 +0x1E8 = 34;
-- Type47 PartyType gate accepts 148/149. This script verifies actual DB objects.

SELECT DATABASE() AS current_database, VERSION() AS server_version;

-- 1) Discover current Competition Event / Party stored routines and definitions.
SELECT ROUTINE_SCHEMA, ROUTINE_NAME, ROUTINE_TYPE, DATA_TYPE,
       SQL_DATA_ACCESS, SECURITY_TYPE, DEFINER, ROUTINE_DEFINITION
FROM information_schema.ROUTINES
WHERE ROUTINE_SCHEMA = DATABASE()
  AND (
       ROUTINE_NAME LIKE 'usp_competitionEvent%'
    OR ROUTINE_NAME LIKE 'usp_CompetitionEvent%'
    OR ROUTINE_NAME LIKE '%PartyJoin%'
    OR ROUTINE_NAME LIKE '%PartyInfo%'
  )
ORDER BY ROUTINE_NAME;

-- 2) Discover routine parameter names, order and types.
SELECT SPECIFIC_SCHEMA, SPECIFIC_NAME, PARAMETER_MODE, PARAMETER_NAME,
       ORDINAL_POSITION, DATA_TYPE, DTD_IDENTIFIER
FROM information_schema.PARAMETERS
WHERE SPECIFIC_SCHEMA = DATABASE()
  AND (
       SPECIFIC_NAME LIKE 'usp_competitionEvent%'
    OR SPECIFIC_NAME LIKE 'usp_CompetitionEvent%'
    OR SPECIFIC_NAME LIKE '%PartyJoin%'
    OR SPECIFIC_NAME LIKE '%PartyInfo%'
  )
ORDER BY SPECIFIC_NAME, ORDINAL_POSITION;

-- After reviewing the actual routine names above, run SHOW CREATE PROCEDURE
-- for relevant routines (especially usp_competitionEvent_partyJoin,
-- usp_competitionEvent_partyInfo and usp_competitionEvent_partyUserInfo).
-- Do not assume that an old procedure body matches the R188607 contract.

-- 3) Discover candidate CompetitionEvent / Party / SubParty tables.
SELECT TABLE_NAME, TABLE_TYPE, ENGINE, TABLE_COLLATION
FROM information_schema.TABLES
WHERE TABLE_SCHEMA = DATABASE()
  AND (
       TABLE_NAME LIKE '%CompetitionEvent%'
    OR TABLE_NAME LIKE '%competitionevent%'
    OR TABLE_NAME LIKE '%EssenCompetition%'
    OR TABLE_NAME LIKE '%UserCompetitionEvent%'
    OR TABLE_NAME LIKE '%PartyInfo%'
    OR TABLE_NAME LIKE '%SubParty%'
  )
ORDER BY TABLE_NAME;

-- 4) Inspect the exact columns, types, nullability and defaults.
-- In particular, check whether UserCompetitionEventPartyInfo has an event
-- discriminator; current Server lookup is only filtered by fdUserNum.
SELECT TABLE_NAME, COLUMN_NAME, ORDINAL_POSITION, COLUMN_TYPE,
       IS_NULLABLE, COLUMN_DEFAULT, EXTRA
FROM information_schema.COLUMNS
WHERE TABLE_SCHEMA = DATABASE()
  AND (
       TABLE_NAME LIKE '%CompetitionEvent%'
    OR TABLE_NAME LIKE '%competitionevent%'
    OR TABLE_NAME LIKE '%EssenCompetition%'
    OR TABLE_NAME LIKE '%UserCompetitionEvent%'
    OR TABLE_NAME LIKE '%PartyInfo%'
    OR TABLE_NAME LIKE '%SubParty%'
  )
ORDER BY TABLE_NAME, ORDINAL_POSITION;

-- 5) Existing persisted user PartyType/SubPartyType distribution.
-- Conditional dynamic SELECT avoids querying columns that may not exist.
SET @has_user_party_cols := (
  SELECT COUNT(*) = 2
  FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'UserCompetitionEventPartyInfo'
    AND COLUMN_NAME IN ('fdPartyType', 'fdSubPartyType')
);
SET @party_sql := IF(
  @has_user_party_cols,
  'SELECT fdPartyType, IFNULL(fdSubPartyType,0) AS fdSubPartyType, COUNT(*) AS row_count FROM UserCompetitionEventPartyInfo GROUP BY fdPartyType, IFNULL(fdSubPartyType,0) ORDER BY fdPartyType, fdSubPartyType',
  'SELECT ''UserCompetitionEventPartyInfo with required PartyType columns not found'' AS diagnostic_note'
);
PREPARE g01_party_stmt FROM @party_sql;
EXECUTE g01_party_stmt;
DEALLOCATE PREPARE g01_party_stmt;

-- 6) Existing main-party -> sub-party definitions.
SET @has_subparty_cols := (
  SELECT COUNT(*) = 2
  FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'EssenCompetitionEventSubParty'
    AND COLUMN_NAME IN ('fdMainPartyType', 'fdSubPartyType')
);
SET @subparty_sql := IF(
  @has_subparty_cols,
  'SELECT fdMainPartyType, fdSubPartyType FROM EssenCompetitionEventSubParty ORDER BY fdMainPartyType, fdSubPartyType',
  'SELECT ''EssenCompetitionEventSubParty with expected columns not found'' AS diagnostic_note'
);
PREPARE g01_subparty_stmt FROM @subparty_sql;
EXECUTE g01_subparty_stmt;
DEALLOCATE PREPARE g01_subparty_stmt;

-- 7) Existing aggregate PartyPoint definitions, where the expected schema exists.
SET @has_party_points_cols := (
  SELECT COUNT(*) = 2
  FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'GameDataCompetitionEvent_PartyPointGathering'
    AND COLUMN_NAME IN ('fdPartyType', 'fdPoint')
);
SET @points_sql := IF(
  @has_party_points_cols,
  'SELECT fdPartyType, fdPoint FROM GameDataCompetitionEvent_PartyPointGathering ORDER BY fdPartyType, fdPoint',
  'SELECT ''GameDataCompetitionEvent_PartyPointGathering with expected columns not found'' AS diagnostic_note'
);
PREPARE g01_points_stmt FROM @points_sql;
EXECUTE g01_points_stmt;
DEALLOCATE PREPARE g01_points_stmt;

-- No persistent DB object or row is changed by this diagnostic.
-- Do not insert PartyType 148/149 or assume a new fdEventType column until
-- routine signatures, actual table columns and PartyType source are confirmed.
