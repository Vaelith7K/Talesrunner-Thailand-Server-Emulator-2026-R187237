-- R188607 / G01 / 2025 Atelier first successful PartyJoin reward
-- Target: tr_game_db / MariaDB 10.4.x
--
-- Proven by deployed routine definitions:
--   usp_competitionEvent_partyJoin rejects existing membership before AfterProcess.
--   AfterProcess reads EssenCompetitionEventInfo.fdRewardGroupID, calls
--   usp_giveReward for nonzero IDs, and returns rewardType/rewardItem/rewardCount.
--   usp_giveReward grants rewardType=100 through usp_giveItemByDescNum.
--
-- User-verified reward details under GroupID 11961:
--   31560 -> type100 / ItemNum132340 / count1 / giveRate100
--   31561 -> type100 / ItemNum132338 / count1 / giveRate100
--   31562 -> type100 / ItemNum132379 / count1 / giveRate100
--
-- Header 11961 was absent. User supplied a valid giveMethod=0 header example
-- (GroupID11587) with fdLuckyDependency=0, fdGiveMethod=0,
-- fdMaxGiveCount=0, fdMinGiveCount=0. This migration uses those exact
-- control values. Description is an ASCII label only.
--
-- IMPORTANT:
--   * Run as one script on the active tr_game_db connection.
--   * Review every preflight/postflight result set.
--   * This script does not COMMIT automatically.
--   * COMMIT only if exactly one header 11961 exists after insert, the three
--     detail rows remain exact, and EventType34/PartyType148 points to 11961.
--     Otherwise ROLLBACK.
--   * The temporary backup table captures the original 34/148 row for this
--     connection. If committed, retain the displayed backup values separately.
--   * Existing PartyType148 members will NOT receive this reward retroactively:
--     the deployed PartyJoin procedure rejects repeat joins before reward code.
--     Test first-join behavior with a user who has never joined PartyType148.
--   * Do not delete/reset existing membership rows to force a reward.

START TRANSACTION;

-- PRE-FLIGHT 1: exact Atelier target row. Expected exactly one row with
-- EventType34, PartyType148, fdRewardGroupID=0.
SELECT fdEventType, fdPartyType, fdName, fdRewardGroupID, fdGroup
FROM EssenCompetitionEventInfo
WHERE fdEventType=34 AND fdPartyType=148;

-- PRE-FLIGHT 2: GroupID11961 header should be absent.
SELECT *
FROM EssenRewardGroup
WHERE fdRewardGroupID=11961;

-- PRE-FLIGHT 3: exact reward detail rows; expected exactly the three rows below.
SELECT fdNum, fdRewardGroupID, fdRewardType, fdRewardItem,
       fdRewardCount, fdGiveRate, fdRelationRewardType,
       fdLimitedRewardCount, fdCurrentGivedCount, fdCheckHaving, fdIsNotConsume
FROM EssenRewardGroupDetail
WHERE fdRewardGroupID=11961
ORDER BY fdNum;

-- PRE-FLIGHT 4: ensure no other event configuration references this group.
SELECT 'EssenCompetitionEventInfo' AS source_table, fdEventType, fdPartyType,
       fdRewardGroupID AS reward_group_id
FROM EssenCompetitionEventInfo WHERE fdRewardGroupID=11961
UNION ALL
SELECT 'EssenCompetitionEventSubParty', NULL, fdSubPartyType, fdRewardGroupID
FROM EssenCompetitionEventSubParty WHERE fdRewardGroupID=11961
UNION ALL
SELECT 'EssenCompetitionEvent_JoinRatioReward', fdCompetitionType, fdPartyType, fdRewardGroupID
FROM EssenCompetitionEvent_JoinRatioReward WHERE fdRewardGroupID=11961
UNION ALL
SELECT 'EssenCompetitionPointReward', fdCompetitionType, fdPartyType, fdRewardGroupID
FROM EssenCompetitionPointReward WHERE fdRewardGroupID=11961;

-- PRE-FLIGHT 5: snapshot the exact row to be updated for this connection.
DROP TEMPORARY TABLE IF EXISTS tmp_G01_Atelier_Reward11961_Backup;
CREATE TEMPORARY TABLE tmp_G01_Atelier_Reward11961_Backup AS
SELECT *
FROM EssenCompetitionEventInfo
WHERE fdEventType=34 AND fdPartyType=148;

SELECT * FROM tmp_G01_Atelier_Reward11961_Backup;

-- INSERT missing parent only when the target row and all three detail rows
-- exactly match the observed contract, and the group is not referenced elsewhere.
INSERT INTO EssenRewardGroup
    (fdRewardGroupID, fdLuckyDependency, fdGiveMethod,
     fdMaxGiveCount, fdMinGiveCount, fdDesc)
SELECT
    11961, 0, 0, 0, 0, '2025 Atelier First PartyJoin Reward'
FROM DUAL
WHERE
    (SELECT COUNT(*) FROM EssenRewardGroup WHERE fdRewardGroupID=11961)=0
    AND (SELECT COUNT(*) FROM EssenCompetitionEventInfo
         WHERE fdEventType=34 AND fdPartyType=148 AND fdRewardGroupID=0)=1
    AND (SELECT COUNT(*) FROM EssenRewardGroupDetail
         WHERE fdRewardGroupID=11961
           AND ((fdNum=31560 AND fdRewardType=100 AND fdRewardItem=132340 AND fdRewardCount=1 AND fdGiveRate=100)
             OR (fdNum=31561 AND fdRewardType=100 AND fdRewardItem=132338 AND fdRewardCount=1 AND fdGiveRate=100)
             OR (fdNum=31562 AND fdRewardType=100 AND fdRewardItem=132379 AND fdRewardCount=1 AND fdGiveRate=100)))=3
    AND (SELECT COUNT(*) FROM EssenCompetitionEventInfo WHERE fdRewardGroupID=11961)=0
    AND (SELECT COUNT(*) FROM EssenCompetitionEventSubParty WHERE fdRewardGroupID=11961)=0
    AND (SELECT COUNT(*) FROM EssenCompetitionEvent_JoinRatioReward WHERE fdRewardGroupID=11961)=0
    AND (SELECT COUNT(*) FROM EssenCompetitionPointReward WHERE fdRewardGroupID=11961)=0;

SELECT ROW_COUNT() AS insertedRewardGroupHeaderRows;

-- Update only the exact Atelier personal bucket, and only from rewardGroup=0.
UPDATE EssenCompetitionEventInfo
SET fdRewardGroupID=11961
WHERE fdEventType=34
  AND fdPartyType=148
  AND fdRewardGroupID=0
  AND EXISTS (SELECT 1 FROM EssenRewardGroup
              WHERE fdRewardGroupID=11961
                AND fdLuckyDependency=0 AND fdGiveMethod=0
                AND fdMaxGiveCount=0 AND fdMinGiveCount=0)
  AND (SELECT COUNT(*) FROM EssenRewardGroupDetail
       WHERE fdRewardGroupID=11961
         AND ((fdNum=31560 AND fdRewardType=100 AND fdRewardItem=132340 AND fdRewardCount=1 AND fdGiveRate=100)
           OR (fdNum=31561 AND fdRewardType=100 AND fdRewardItem=132338 AND fdRewardCount=1 AND fdGiveRate=100)
           OR (fdNum=31562 AND fdRewardType=100 AND fdRewardItem=132379 AND fdRewardCount=1 AND fdGiveRate=100)))=3;

SELECT ROW_COUNT() AS updatedAtelierRows;

-- POST-FLIGHT: expected one header, three exact detail rows, one 34/148 row
-- with fdRewardGroupID=11961, and no unrelated references.
SELECT * FROM EssenRewardGroup WHERE fdRewardGroupID=11961;

SELECT fdNum, fdRewardGroupID, fdRewardType, fdRewardItem,
       fdRewardCount, fdGiveRate
FROM EssenRewardGroupDetail
WHERE fdRewardGroupID=11961
ORDER BY fdNum;

SELECT fdEventType, fdPartyType, fdName, fdRewardGroupID, fdGroup
FROM EssenCompetitionEventInfo
WHERE fdEventType=34 AND fdPartyType=148;

SELECT 'EssenCompetitionEventInfo' AS source_table, fdEventType, fdPartyType,
       fdRewardGroupID AS reward_group_id
FROM EssenCompetitionEventInfo WHERE fdRewardGroupID=11961
UNION ALL
SELECT 'EssenCompetitionEventSubParty', NULL, fdSubPartyType, fdRewardGroupID
FROM EssenCompetitionEventSubParty WHERE fdRewardGroupID=11961
UNION ALL
SELECT 'EssenCompetitionEvent_JoinRatioReward', fdCompetitionType, fdPartyType, fdRewardGroupID
FROM EssenCompetitionEvent_JoinRatioReward WHERE fdRewardGroupID=11961
UNION ALL
SELECT 'EssenCompetitionPointReward', fdCompetitionType, fdPartyType, fdRewardGroupID
FROM EssenCompetitionPointReward WHERE fdRewardGroupID=11961;

-- After reviewing all postflight outputs:
-- COMMIT;
-- If any count/value is unexpected:
-- ROLLBACK;
