-- R188607 / 2025 Atelier / post-PartyJoin membership verification
-- Target: tr_game_db / MariaDB 10.4.x
-- READ ONLY. Run only AFTER the controlled test account has triggered the
-- Atelier PartyJoin action in the R188607 Client.
--
-- Replace 0 with the test account's UserNum before running.
-- This diagnostic does not create, update, or delete any rows.

SET @userNum := 0;

-- 1) All memberships for the test account that resolve through Essen config.
-- Expected for a successful personal Atelier join: exactly one EventType34
-- membership, PartyType148, SubPartyType0.
SELECT
    u.fdUserNum,
    e.fdEventType,
    e.fdName,
    u.fdPartyType,
    u.fdSubPartyType,
    u.fdPoint,
    u.fdAccPoint,
    u.fdJoinDateTime,
    u.fdReceivedRewardLevel,
    u.fdReceivedSeasonPassRewardLevel
FROM UserCompetitionEventPartyInfo AS u
INNER JOIN EssenCompetitionEventInfo AS e
    ON e.fdPartyType = u.fdPartyType
WHERE u.fdUserNum = @userNum
ORDER BY e.fdEventType, u.fdPartyType;

-- 2) Focused count for the expected personal Atelier bucket.
-- Expected: one row, with fdSubPartyType=0. Zero means PartyJoin did not
-- create the intended membership; more than one means stop and inspect.
SELECT
    COUNT(*) AS atelierMembershipCount,
    SUM(CASE WHEN u.fdPartyType = 148 THEN 1 ELSE 0 END) AS party148Count,
    SUM(CASE WHEN u.fdSubPartyType = 0 THEN 1 ELSE 0 END) AS noSubPartyCount
FROM UserCompetitionEventPartyInfo AS u
INNER JOIN EssenCompetitionEventInfo AS e
    ON e.fdPartyType = u.fdPartyType
WHERE u.fdUserNum = @userNum
  AND e.fdEventType = 34;

-- 3) Raw personal counter baseline immediately before ItemPoint testing.
-- Record both values; the subsequent raw1150 test with ItemNum132400 must
-- increase each by exactly 10000 and consume exactly one inventory item.
SELECT
    fdUserNum,
    fdPartyType,
    fdSubPartyType,
    fdPoint,
    fdAccPoint
FROM UserCompetitionEventPartyInfo
WHERE fdUserNum = @userNum
  AND fdPartyType = 148;
