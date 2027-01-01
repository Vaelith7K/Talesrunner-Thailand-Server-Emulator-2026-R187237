-- R188607 / 2025 Atelier / first PartyJoin reward crosswalk
-- Target: tr_game_db / MariaDB 10.4.x
-- STRICTLY READ ONLY. No DDL, DML, stored procedure calls or transaction changes.
--
-- Required first-join reward items:
--   132340, 132338, 132379
--
-- Proven Server path:
--   CompetitionEventHandle.Handle_PartyJoin
--     -> usp_competitionEvent_partyJoin(userNum,eventType)
--     -> first result set rewardType/rewardItem/rewardCount
--     -> CompetitionEvent_PartyJoinOK(exinfo)
--   The already-joined branch intentionally skips PartyJoinOK because even an
--   empty JoinOK reopens the Client first-join reward UI. Therefore the items
--   must be returned by the first-call procedure result set and committed by
--   the DB routine, not sent on PartyUserInfo or pointReward.
--
-- This diagnostic discovers the actual deployed reward schema instead of
-- guessing a reward table name or reward group ID.

-- 1. Every deployed column whose name indicates reward-group, reward-item,
--    reward-count, reward-type, event, competition, or item-descriptor linkage.
SELECT
    TABLE_NAME,
    ORDINAL_POSITION,
    COLUMN_NAME,
    COLUMN_TYPE,
    IS_NULLABLE,
    COLUMN_DEFAULT,
    COLUMN_KEY
FROM information_schema.COLUMNS
WHERE TABLE_SCHEMA = DATABASE()
  AND (
      COLUMN_NAME LIKE '%Reward%'
      OR COLUMN_NAME LIKE '%ItemNum%'
      OR COLUMN_NAME LIKE '%ItemDescNum%'
      OR COLUMN_NAME LIKE '%CompetitionType%'
      OR COLUMN_NAME LIKE '%EventType%'
  )
  AND (
      TABLE_NAME LIKE '%Reward%'
      OR TABLE_NAME LIKE '%Competition%'
      OR TABLE_NAME LIKE '%Event%'
      OR COLUMN_NAME LIKE '%Reward%'
  )
ORDER BY TABLE_NAME, ORDINAL_POSITION;

-- 2. Full deployed definitions of PartyJoin and its immediate reward-related
--    routines. This is the decisive source for first-join reward semantics.
SELECT
    ROUTINE_NAME,
    ROUTINE_TYPE,
    SQL_MODE,
    ROUTINE_DEFINITION
FROM information_schema.ROUTINES
WHERE ROUTINE_SCHEMA = DATABASE()
  AND (
      ROUTINE_NAME IN (
          'usp_competitionEvent_partyJoin',
          'usp_competitionEvent_partyJoin_AfterProcess'
      )
      OR (
          ROUTINE_DEFINITION IS NOT NULL
          AND ROUTINE_DEFINITION LIKE '%RewardGroupID%'
          AND ROUTINE_DEFINITION LIKE '%competitionEvent%'
      )
  )
ORDER BY ROUTINE_NAME;

-- 3. Search all deployed routine bodies for the three exact item numbers.
--    A zero-row result does not prove the IDs are unused; dynamic data-driven
--    reward tables will be exposed by result set 1 instead.
SELECT ROUTINE_NAME, ROUTINE_TYPE, ROUTINE_DEFINITION
FROM information_schema.ROUTINES
WHERE ROUTINE_SCHEMA = DATABASE()
  AND ROUTINE_DEFINITION IS NOT NULL
  AND (
      ROUTINE_DEFINITION LIKE '%132340%'
      OR ROUTINE_DEFINITION LIKE '%132338%'
      OR ROUTINE_DEFINITION LIKE '%132379%'
  )
ORDER BY ROUTINE_NAME;

-- 4. Candidate table indexes for all reward-group/item-link tables.
SELECT
    s.TABLE_NAME,
    s.INDEX_NAME,
    s.NON_UNIQUE,
    s.SEQ_IN_INDEX,
    s.COLUMN_NAME
FROM information_schema.STATISTICS AS s
WHERE s.TABLE_SCHEMA = DATABASE()
  AND s.TABLE_NAME IN (
      SELECT c.TABLE_NAME
      FROM information_schema.COLUMNS AS c
      WHERE c.TABLE_SCHEMA = DATABASE()
        AND (
            c.COLUMN_NAME LIKE '%RewardGroupID%'
            OR c.COLUMN_NAME LIKE '%RewardItem%'
            OR c.COLUMN_NAME LIKE '%RewardCount%'
        )
  )
ORDER BY s.TABLE_NAME, s.INDEX_NAME, s.SEQ_IN_INDEX;

-- 5. Confirm the target item descriptors exist and expose their exact item
--    table column names. This metadata query avoids assuming EssenItem layout.
SELECT TABLE_NAME, ORDINAL_POSITION, COLUMN_NAME, COLUMN_TYPE, IS_NULLABLE, COLUMN_KEY
FROM information_schema.COLUMNS
WHERE TABLE_SCHEMA = DATABASE()
  AND TABLE_NAME IN ('EssenItem', 'EssenItemInfo', 'EssenItemDesc', 'EssenItemDescInfo')
ORDER BY TABLE_NAME, ORDINAL_POSITION;

-- 6. Existing Atelier event row as currently configured. RewardGroupID=0 is
--    known to suppress the main PartyJoin reward list; do not alter it yet.
SELECT *
FROM EssenCompetitionEventInfo
WHERE fdEventType = 34 AND fdPartyType = 148;

-- 7. Verify whether any EventType34 / PartyType148 join-ratio reward exists.
--    This is a separate AfterProcess path and must not be confused with the
--    three first-join reward items.
SELECT *
FROM EssenCompetitionEvent_JoinRatioReward
WHERE fdCompetitionType = 34 AND fdPartyType = 148;
