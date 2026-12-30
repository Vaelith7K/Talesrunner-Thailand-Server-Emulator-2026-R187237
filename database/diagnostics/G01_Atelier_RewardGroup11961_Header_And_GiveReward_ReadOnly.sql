-- G01 / R188607 Atelier: verify RewardGroup 11961 header and usp_giveReward semantics.
-- READ ONLY. Run against tr_game_db; this script does not modify data.

-- 1. Exact header row. Current user result indicates this may be missing.
SELECT *
FROM EssenRewardGroup
WHERE fdRewardGroupID = 11961;

-- 2. Exact three detail rows, including all reward controls.
SELECT *
FROM EssenRewardGroupDetail
WHERE fdRewardGroupID = 11961
ORDER BY fdNum;

-- 3. Check whether any other header rows exist for reward groups containing these items.
SELECT h.*
FROM EssenRewardGroup h
WHERE h.fdRewardGroupID IN (
    SELECT DISTINCT d.fdRewardGroupID
    FROM EssenRewardGroupDetail d
    WHERE d.fdRewardItem IN (132340, 132338, 132379)
);

-- 4. Full deployed implementation of the routine actually called by AfterProcess.
SELECT ROUTINE_NAME, ROUTINE_TYPE, SQL_MODE, ROUTINE_DEFINITION
FROM information_schema.ROUTINES
WHERE ROUTINE_SCHEMA = DATABASE()
  AND ROUTINE_NAME = 'usp_giveReward';

-- 5. Confirm routine metadata and exact group/detail column definitions.
SHOW CREATE PROCEDURE usp_giveReward;
SHOW CREATE TABLE EssenRewardGroup;
SHOW CREATE TABLE EssenRewardGroupDetail;

-- 6. Check for references to group 11961 in other competition-event configuration.
SELECT 'EssenCompetitionEventInfo' AS source_table, fdEventType, fdPartyType,
       fdRewardGroupID AS reward_group_id
FROM EssenCompetitionEventInfo
WHERE fdRewardGroupID = 11961
UNION ALL
SELECT 'EssenCompetitionEventSubParty', NULL, fdSubPartyType, fdRewardGroupID
FROM EssenCompetitionEventSubParty
WHERE fdRewardGroupID = 11961
UNION ALL
SELECT 'EssenCompetitionEvent_JoinRatioReward', fdCompetitionType, fdPartyType, fdRewardGroupID
FROM EssenCompetitionEvent_JoinRatioReward
WHERE fdRewardGroupID = 11961
UNION ALL
SELECT 'EssenCompetitionPointReward', fdCompetitionType, fdPartyType, fdRewardGroupID
FROM EssenCompetitionPointReward
WHERE fdRewardGroupID = 11961;

-- No INSERT/UPDATE/DELETE/DDL is performed.
