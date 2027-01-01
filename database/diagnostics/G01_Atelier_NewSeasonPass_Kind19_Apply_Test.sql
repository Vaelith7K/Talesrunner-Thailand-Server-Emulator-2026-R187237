-- G01 / R188607 / 2025 Atelier Kind 19 — controlled UserInfo visibility test.
-- TEST ONLY. This is not a production migration and does not implement points,
-- reward claims, Harvest Item conversion, ticket upgrades, or the Season Pass
-- reward transaction.
--
-- BACK UP tr_game_db / EssenNewSeasonPass before running.
-- Run the entire script in one Navicat session and retain every result set.
--
-- Confirmed from Client resources:
--   Atelier SeasonPassKind = 19, Group = 1.
--   essennewseasonpassticket.txt row 19/1 -> FreeTicket=132379,
--   PlusTicket=132380, CompetitionEventType=34.
--   HARVEST_ITEM_TYPE=386 is a Client resource value; it is NOT assigned to
--   fdSourceItemNum here because that DB-column semantic is not proven.
--
-- Confirmed from the user's DB query:
--   EssenNewSeasonPass currently contains active Kind 12,13,14 only.
--   All three have fdUsePeriod=1, fdStartTime='2025-01-01 00:00:00',
--   fdEndTime='2037-12-31 23:59:59'. Kind 19 is absent.
--   The deployed schema marks fdResettable, fdSourceItemNum, fdPoint and
--   fdRewardCondition nullable. Their values are intentionally left NULL
--   because no authoritative Kind-19 value has been established.
--
-- Minimal test row:
--   fdKind=19, fdCompetitionEventType=34, fdUsePeriod=1,
--   same tested active window as Kind 12/13/14.
--   The current Server UserInfo loader reads Kind, UsePeriod, StartTime,
--   EndTime from this table. It LEFT JOINs per-user progress/reward rows.
--   With no progress/reward rows, the existing Server code supplies
--   Point=0, AccEnable=1, Group=1, FreeLvl=0, PlusLvl=0.
--
-- No UserNewSeasonPassPoint or UserNewSeasonPassReward row is inserted.
-- This test only checks whether the Client receives Kind19/Group1 as one
-- additional UserInfo row. It must not be treated as a working reward pass.

-- Result 1: snapshot the existing template rows, including nullable fields.
SELECT *
FROM EssenNewSeasonPass
WHERE fdKind IN (12,13,14)
ORDER BY fdKind;

-- A ledger CREATE failure means a previous test ledger exists. Stop and
-- inspect/rollback it; do not overwrite it.
CREATE TABLE `g01_atelier_seasonpass_kind19_test_rollback_20270101` (
  `fdKind` smallint(6) NOT NULL,
  `fdCompetitionEventType` smallint(6) NULL,
  `fdResettable` tinyint(1) NULL,
  `fdSourceItemNum` int(11) NULL,
  `fdPoint` int(11) NULL,
  `fdRewardCondition` smallint(6) NULL,
  `fdUsePeriod` tinyint(1) NOT NULL,
  `fdStartTime` datetime NULL,
  `fdEndTime` datetime NULL,
  PRIMARY KEY (`fdKind`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

START TRANSACTION;

SET @g01_sp_kind19_exists := (
  SELECT COUNT(*) FROM EssenNewSeasonPass WHERE fdKind=19
);
SET @g01_sp_template_rows := (
  SELECT COUNT(*)
  FROM EssenNewSeasonPass
  WHERE fdKind IN (12,13,14)
    AND fdUsePeriod=1
    AND fdStartTime='2025-01-01 00:00:00'
    AND fdEndTime='2037-12-31 23:59:59'
);
SET @g01_sp_trigger_count := (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.TRIGGERS
  WHERE TRIGGER_SCHEMA=DATABASE()
    AND LOWER(EVENT_OBJECT_TABLE)=LOWER('EssenNewSeasonPass')
);

-- Result 2: insertion gate. Expected: existing=0, template=3, triggers=0.
SELECT
  @g01_sp_kind19_exists AS kind19_rows_expected_0,
  @g01_sp_template_rows AS matching_active_template_rows_expected_3,
  @g01_sp_trigger_count AS table_triggers_expected_0,
  CASE
    WHEN @g01_sp_kind19_exists=0
     AND @g01_sp_template_rows=3
     AND @g01_sp_trigger_count=0
    THEN 'INSERT GATE OPEN'
    ELSE 'INSERT GATE CLOSED — no row will be inserted'
  END AS gate_status;

-- Result 3: all-or-none single-row insert. No existing Kind is overwritten.
INSERT INTO EssenNewSeasonPass
  (fdKind, fdCompetitionEventType, fdResettable, fdSourceItemNum,
   fdPoint, fdRewardCondition, fdUsePeriod, fdStartTime, fdEndTime)
SELECT
  19, 34, NULL, NULL, NULL, NULL, 1,
  '2025-01-01 00:00:00', '2037-12-31 23:59:59'
WHERE @g01_sp_kind19_exists=0
  AND @g01_sp_template_rows=3
  AND @g01_sp_trigger_count=0;

SET @g01_sp_inserted_rows := ROW_COUNT();

-- Record only the exact row inserted by this script.
INSERT INTO `g01_atelier_seasonpass_kind19_test_rollback_20270101`
  (fdKind, fdCompetitionEventType, fdResettable, fdSourceItemNum,
   fdPoint, fdRewardCondition, fdUsePeriod, fdStartTime, fdEndTime)
SELECT
  19, 34, NULL, NULL, NULL, NULL, 1,
  '2025-01-01 00:00:00', '2037-12-31 23:59:59'
WHERE @g01_sp_inserted_rows=1;

COMMIT;

-- Results 4–6: retain these outputs.
SELECT
  @g01_sp_inserted_rows AS inserted_rows_expected_1_or_0,
  (SELECT COUNT(*) FROM `g01_atelier_seasonpass_kind19_test_rollback_20270101`)
    AS rollback_ledger_rows_expected_1_or_0;

SELECT *
FROM EssenNewSeasonPass
WHERE fdKind IN (12,13,14,19)
ORDER BY fdKind;

SELECT *
FROM `g01_atelier_seasonpass_kind19_test_rollback_20270101`;

-- Success gate:
--   inserted_rows=1, ledger_rows=1, Kind19 row has CompetitionEventType34,
--   UsePeriod1 and the tested 2025–2037 window.
-- If inserted_rows=0, stop and report gate values. Do not hand-insert.
-- If any SQL error occurs before COMMIT, issue ROLLBACK in the same session.
--
-- After a successful Client test, run the paired Rollback_Test.sql unless
-- you explicitly decide to retain Kind19 as a real configured event.
