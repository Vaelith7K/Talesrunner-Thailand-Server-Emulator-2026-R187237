-- G01 Atelier personal score / EventType34 storage cross-check
-- Target: tr_game_db / MariaDB 10.4.x
-- STRICTLY READ ONLY: metadata, SELECT and SHOW CREATE only.
-- No CALL, DDL, DML, temporary tables or settings mutation.
--
-- The goal is to distinguish:
--   A) CompetitionEvent personal PartyType score (Client itempoint PartyType 148)
--   B) UserCompetitionEventPersonalPoint step/reward state
--   C) PointGathering PGNum 82/87 board progress (UserPointGathering)
-- These are separate sources until the live reset mapping and callers prove otherwise.

-- 1. Verify presence / storage engines of the relevant tables.
SELECT TABLE_NAME, ENGINE, TABLE_ROWS
FROM information_schema.TABLES
WHERE TABLE_SCHEMA = DATABASE()
  AND LOWER(TABLE_NAME) IN (
    'essencompetitioneventinfo',
    'essencompetitionevent_itempoint',
    'essenpointgathering_competitioneventresetinfo',
    'usercompetitioneventpartyinfo',
    'usercompetitioneventpersonalpoint',
    'userpointgathering',
    'gamedatacompetitioneventinfo'
  )
ORDER BY LOWER(TABLE_NAME);

-- 2. Exact schema and indexes. In particular determine the composite key
-- of UserCompetitionEventPersonalPoint; the earlier column inventory alone
-- did not establish its key or uniqueness constraints.
SELECT TABLE_NAME, ORDINAL_POSITION, COLUMN_NAME, COLUMN_TYPE,
       IS_NULLABLE, COLUMN_DEFAULT, COLUMN_KEY
FROM information_schema.COLUMNS
WHERE TABLE_SCHEMA = DATABASE()
  AND LOWER(TABLE_NAME) IN (
    'essenpointgathering_competitioneventresetinfo',
    'usercompetitioneventpersonalpoint',
    'userpointgathering',
    'essencompetitionevent_itempoint'
  )
ORDER BY LOWER(TABLE_NAME), ORDINAL_POSITION;

SELECT TABLE_NAME, INDEX_NAME, NON_UNIQUE, SEQ_IN_INDEX, COLUMN_NAME
FROM information_schema.STATISTICS
WHERE TABLE_SCHEMA = DATABASE()
  AND LOWER(TABLE_NAME) IN (
    'essenpointgathering_competitioneventresetinfo',
    'usercompetitioneventpersonalpoint',
    'userpointgathering',
    'essencompetitionevent_itempoint'
  )
ORDER BY LOWER(TABLE_NAME), INDEX_NAME, SEQ_IN_INDEX;

-- 3. Exact Client resource-derived itempoint mapping (no user inventory data).
SELECT *
FROM essencompetitionevent_itempoint
WHERE fdItemNum IN (132388, 132394, 132400, 132406)
ORDER BY fdItemNum, fdPartyType;

-- 4. Test whether PartyType 148 is actually defined for active EventType 34.
SELECT *
FROM essencompetitioneventinfo
WHERE fdEventType = 34 OR fdPartyType = 148
ORDER BY fdEventType, fdPartyType;

SELECT *
FROM gamedatacompetitioneventinfo
WHERE fdEventType = 34 OR fdPartyType = 148
ORDER BY fdEventType, fdPartyType;

-- 5. EventType ↔ PointGathering reset bridge.
-- A row here could bind a PGNum to a Competition EventType and indicate whether
-- the point-gathering state is personal. An absence is meaningful, but does
-- not prove that there is no other bridge.
SELECT fdPGNum, fdCompetitionEventType, fdIsPersonal
FROM essenpointgathering_competitioneventresetinfo
WHERE fdCompetitionEventType = 34 OR fdPGNum IN (82, 87)
ORDER BY fdPGNum, fdCompetitionEventType;

-- 6. Personal-step state for EventType34, grouped to avoid exposing UserNum.
SELECT fdEventType, fdStep,
       COUNT(*) AS user_step_rows,
       SUM(COALESCE(fdPoint, 0)) AS total_point,
       SUM(CASE WHEN COALESCE(fdIsReward, 0) = 1 THEN 1 ELSE 0 END) AS claimed_rows,
       SUM(CASE WHEN COALESCE(fdIsReward, 0) = 0 THEN 1 ELSE 0 END) AS unclaimed_rows
FROM usercompetitioneventpersonalpoint
WHERE fdEventType = 34
GROUP BY fdEventType, fdStep
ORDER BY fdStep;

-- 7. Legacy PointGathering per-user counter state, grouped by board only.
SELECT fdPGNum, COUNT(*) AS user_rows,
       SUM(COALESCE(fdPoint, 0)) AS total_point,
       SUM(COALESCE(fdAccPoint, 0)) AS total_acc_point,
       MIN(fdPoint) AS min_point,
       MAX(fdPoint) AS max_point
FROM userpointgathering
WHERE fdPGNum IN (82, 87)
GROUP BY fdPGNum
ORDER BY fdPGNum;

-- 8. Existing per-user Competition PartyType rows for the candidate PartyType148.
-- Aggregate only; no UserNum is returned.
SELECT fdPartyType, COUNT(*) AS user_rows,
       SUM(fdPoint) AS total_user_point,
       SUM(fdAccPoint) AS total_user_acc_point
FROM usercompetitioneventpartyinfo
WHERE fdPartyType = 148
GROUP BY fdPartyType;

-- 9. Obtain exact deployed legacy stored-procedure definitions as comparison.
-- Do not CALL these procedures as part of this diagnostic.
SHOW CREATE PROCEDURE usp_competitionEvent_addPoint;
SHOW CREATE PROCEDURE usp_competitionEvent_pointReward;
SHOW CREATE PROCEDURE usp_competitionEvent_partyUserInfo;
