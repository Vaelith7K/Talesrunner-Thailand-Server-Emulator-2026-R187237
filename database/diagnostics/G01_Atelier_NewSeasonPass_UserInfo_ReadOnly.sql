-- G01 / R188607 / 2025 Atelier New Season Pass UserInfo
-- READ ONLY: prove whether Kind 19 / Group 1 is eligible for the current
-- Server's raw1199 -> logical1805 -> raw1330 UserInfo response.
-- Run every result set in Navicat Premium against the active game database.
-- No DDL, DML, CALL, transaction changes, or data mutation.
--
-- The current Server loader includes an EssenNewSeasonPass row only when:
--   e.fdUsePeriod = 1
--   OR this UserNum has UserNewSeasonPassPoint.fdPoint for that Kind
--   OR e.fdKind is one of legacy fallback kinds 12,13,14.
-- Kind 19 therefore does NOT automatically appear just because the Client
-- resources declare NewSeasonPassKind=19 / NewSeasonPassGroup=1.
--
-- Replace 1 if testing a different account. The most recent supplied
-- diagnostics packet history showed userNum=1.
SET @UserNum := 1;

-- Result 1: verify the exact table columns consumed by the Server query.
SELECT TABLE_NAME, COLUMN_NAME, ORDINAL_POSITION, DATA_TYPE, COLUMN_TYPE,
       IS_NULLABLE, COLUMN_KEY
FROM INFORMATION_SCHEMA.COLUMNS
WHERE TABLE_SCHEMA = DATABASE()
  AND TABLE_NAME IN (
      'EssenNewSeasonPass',
      'UserNewSeasonPassPoint',
      'UserNewSeasonPassReward'
  )
ORDER BY TABLE_NAME, ORDINAL_POSITION;

-- Result 2: event configuration for legacy fallback kinds and Atelier Kind 19.
SELECT fdKind, fdUsePeriod, fdStartTime, fdEndTime
FROM EssenNewSeasonPass
WHERE fdKind IN (12,13,14,19)
ORDER BY fdKind;

-- Result 3: exact per-user join values the Server loader reads.
-- Keep raw integer FreeSPRewardLvl / PlusSPRewardLvl visible; Client parser
-- converts the two wire bytes to TRUE only when byte == 1.
SELECT e.fdKind AS SeasonPassKind,
       e.fdUsePeriod,
       e.fdStartTime,
       e.fdEndTime,
       p.fdPoint,
       p.fdAccEnable,
       r.fdGroupNum,
       r.fdFreeSPRewardLvl,
       r.fdPlusSPRewardLvl,
       CASE
         WHEN e.fdUsePeriod = 1
           OR p.fdPoint IS NOT NULL
           OR e.fdKind IN (12,13,14)
         THEN 1 ELSE 0
       END AS IncludedByCurrentServerWhere
FROM EssenNewSeasonPass e
LEFT JOIN UserNewSeasonPassPoint p
  ON p.fdUserNum = @UserNum
 AND p.fdSeasonPassKind = e.fdKind
LEFT JOIN UserNewSeasonPassReward r
  ON r.fdUserNum = @UserNum
 AND r.fdSeasonPassKind = e.fdKind
 AND r.fdGroupNum = 1
WHERE e.fdKind IN (12,13,14,19)
ORDER BY e.fdKind;

-- Result 4: exact active row set produced by the current Server WHERE clause.
-- Compare the number of rows with the logged ACK rowCount and note whether
-- SeasonPassKind 19 is present.
SELECT e.fdKind AS SeasonPassKind,
       IFNULL(r.fdGroupNum, 0) AS `Group`,
       IFNULL(r.fdFreeSPRewardLvl, 0) AS FreeSPRewardLvl,
       IFNULL(r.fdPlusSPRewardLvl, 0) AS PlusSPRewardLvl,
       IFNULL(p.fdPoint, 0) AS Point,
       IFNULL(e.fdUsePeriod, 0) AS usePeriod,
       IFNULL(UNIX_TIMESTAMP(e.fdStartTime), 0) * 1000 AS startMs,
       IFNULL(UNIX_TIMESTAMP(e.fdEndTime), 0) * 1000 AS endMs,
       IFNULL(p.fdAccEnable, 1) AS AccEnable
FROM EssenNewSeasonPass e
LEFT JOIN UserNewSeasonPassPoint p
  ON p.fdUserNum = @UserNum
 AND p.fdSeasonPassKind = e.fdKind
LEFT JOIN UserNewSeasonPassReward r
  ON r.fdUserNum = @UserNum
 AND r.fdSeasonPassKind = e.fdKind
 AND r.fdGroupNum = 1
WHERE (
       e.fdUsePeriod = 1
       OR p.fdPoint IS NOT NULL
       OR e.fdKind IN (12,13,14)
)
ORDER BY e.fdKind;

-- Result 5: explicit Kind 19 user progress and reward-level row, regardless
-- of fdUsePeriod, so we can distinguish missing activation from missing user rows.
SELECT p.fdUserNum, p.fdSeasonPassKind, p.fdPoint, p.fdAccEnable,
       r.fdGroupNum, r.fdFreeSPRewardLvl, r.fdPlusSPRewardLvl
FROM UserNewSeasonPassPoint p
LEFT JOIN UserNewSeasonPassReward r
  ON r.fdUserNum = p.fdUserNum
 AND r.fdSeasonPassKind = p.fdSeasonPassKind
 AND r.fdGroupNum = 1
WHERE p.fdUserNum = @UserNum
  AND p.fdSeasonPassKind = 19;

-- Result 6: Kind 19 reward-state rows even when a point row is absent.
SELECT fdUserNum, fdSeasonPassKind, fdGroupNum,
       fdFreeSPRewardLvl, fdPlusSPRewardLvl
FROM UserNewSeasonPassReward
WHERE fdUserNum = @UserNum
  AND fdSeasonPassKind = 19
ORDER BY fdGroupNum;
