-- R188607 / 2025 Atelier / EventType34 personal CompetitionEvent membership seed
-- Target: tr_game_db / MariaDB 10.4.x
-- This is a narrowly scoped compatibility seed, not a team/faction setup.
--
-- Evidence/contract:
--   * Client Type47 uses EventType 34 and the itempoint resources use PartyType 148.
--   * Four PartyType148 ItemPoints are 132388/100, 132394/1000,
--     132400/10000 and 132406/50000.
--   * usp_competitionEvent_partyJoin chooses a PartyType from
--     GameDataCompetitionEventInfo, then AfterProcess reads
--     EssenCompetitionEventInfo and creates UserCompetitionEventPartyInfo.
--   * fdGroup=0 selects the personal fdAccPoint branch in pointReward.
--   * fdRewardGroupID=0 deliberately grants no main-party Join reward.
--   * AfterProcess also reads EssenCompetitionEvent_JoinRatioReward independently;
--     the EventType34/PartyTypes148/149 query below must return no rows before COMMIT.
--   * fdMemberCountLimitExp=0 disables the legacy EXP gate for member-count updates.
--
-- IMPORTANT:
--   1. Run on the active tr_game_db connection.
--   2. Review the SELECT result sets below.
--   3. Execute COMMIT only if exactly one EventType34/PartyType148 definition
--      and one GameData candidate exist with fdGroup=0 and reward group 0,
--      no prior UserCompetitionEventPartyInfo PartyType148 membership exists,
--      no 148/149 SubParty rows exist in either SubParty table, and JoinRatioReward returns zero rows for both PartyTypes.
--      Otherwise execute ROLLBACK.
--   4. This file intentionally does NOT COMMIT automatically.
--   5. It does not create PartyType149, any SubParty, reward rows, or room caps.

START TRANSACTION;

-- Preflight snapshot: should return no EventType34 rows and no PartyType148/149 rows.
SELECT fdEventType, fdPartyType, fdName, fdRewardGroupID, fdPoint,
       fdMemberCount, fdMemberCountLimitExp, fdGroup
FROM EssenCompetitionEventInfo
WHERE fdEventType = 34 OR fdPartyType IN (148,149)
ORDER BY fdEventType, fdPartyType;

SELECT fdEventType, fdPartyType, fdPoint, fdMemberCount, fdHighLevelMemberCount
FROM GameDataCompetitionEventInfo
WHERE fdEventType = 34 OR fdPartyType IN (148,149)
ORDER BY fdEventType, fdPartyType;

-- AfterProcess has a separate JoinRatioReward cursor even when the main
-- fdRewardGroupID is zero. Expected: ZERO rows for this personal bucket.
-- Any returned row can grant an item/point reward at PartyJoin; ROLLBACK.
SELECT fdCompetitionType, fdPartyType, fdDiffPercent, fdRewardGroupID
FROM EssenCompetitionEvent_JoinRatioReward
WHERE fdCompetitionType = 34 AND fdPartyType IN (148,149)
ORDER BY fdPartyType, fdDiffPercent, fdRewardGroupID;

-- No SubParty rows are part of this personal Atelier contract. Both tables
-- must be empty for main PartyTypes148/149 before and after the seed.
SELECT *
FROM EssenCompetitionEventSubParty
WHERE fdMainPartyType IN (148,149)
ORDER BY fdMainPartyType, fdSubPartyType;

SELECT *
FROM GameDataCompetitionEventSubParty
WHERE fdSubPartyType IN (
    SELECT fdSubPartyType
    FROM EssenCompetitionEventSubParty
    WHERE fdMainPartyType IN (148,149)
)
ORDER BY fdSubPartyType;

-- The user membership table has no EventType column. If any PartyType148 rows
-- predate this Essen definition, adding 34/148 would reclassify them as Atelier.
-- Expected before seed: ZERO rows. Any existing row requires manual review/rollback.
SELECT COUNT(*) AS existingParty148MembershipRowsBeforeSeed
FROM UserCompetitionEventPartyInfo
WHERE fdPartyType = 148;

-- Minimum single personal-bucket definition. No Join reward is configured.
INSERT INTO EssenCompetitionEventInfo
    (fdEventType, fdPartyType, fdName, fdRewardGroupID,
     fdPoint, fdMemberCount, fdMemberCountLimitExp, fdGroup)
SELECT
    34, 148, '2025 Atelier', 0,
    0, 0, 0, 0
FROM DUAL
WHERE NOT EXISTS (
    SELECT 1
    FROM EssenCompetitionEventInfo
    WHERE fdEventType = 34 OR fdPartyType IN (148,149)
);

-- One and only one server-side PartyJoin candidate; point aggregate remains zero.
INSERT INTO GameDataCompetitionEventInfo
    (fdEventType, fdPartyType, fdPoint, fdMemberCount)
SELECT
    34, 148, 0, 0
FROM DUAL
WHERE NOT EXISTS (
    SELECT 1
    FROM GameDataCompetitionEventInfo
    WHERE fdEventType = 34 OR fdPartyType IN (148,149)
);

-- Postflight. Expected: exactly one row in each query, PartyType=148,
-- fdGroup=0, fdRewardGroupID=0, and no PartyType149 or SubParty row.
SELECT fdEventType, fdPartyType, fdName, fdRewardGroupID, fdPoint,
       fdMemberCount, fdMemberCountLimitExp, fdGroup
FROM EssenCompetitionEventInfo
WHERE fdEventType = 34 OR fdPartyType IN (148,149)
ORDER BY fdEventType, fdPartyType;

SELECT fdEventType, fdPartyType, fdPoint, fdMemberCount, fdHighLevelMemberCount
FROM GameDataCompetitionEventInfo
WHERE fdEventType = 34 OR fdPartyType IN (148,149)
ORDER BY fdEventType, fdPartyType;

SELECT fdMainPartyType, fdSubPartyType, fdName, fdRewardGroupID
FROM EssenCompetitionEventSubParty
WHERE fdMainPartyType IN (148,149)
ORDER BY fdMainPartyType, fdSubPartyType;

SELECT *
FROM GameDataCompetitionEventSubParty
WHERE fdSubPartyType IN (
    SELECT fdSubPartyType
    FROM EssenCompetitionEventSubParty
    WHERE fdMainPartyType IN (148,149)
)
ORDER BY fdSubPartyType;

SELECT COUNT(*) AS existingParty148MembershipRows
FROM UserCompetitionEventPartyInfo
WHERE fdPartyType = 148;

-- Final no-surprise check: expected ZERO EventType34 / PartyTypes148/149 ratio rewards.
SELECT fdCompetitionType, fdPartyType, fdDiffPercent, fdRewardGroupID
FROM EssenCompetitionEvent_JoinRatioReward
WHERE fdCompetitionType = 34 AND fdPartyType IN (148,149)
ORDER BY fdPartyType, fdDiffPercent, fdRewardGroupID;

-- After inspecting the postflight rows:
-- COMMIT;
-- If any unexpected row/value appears:
-- ROLLBACK;
