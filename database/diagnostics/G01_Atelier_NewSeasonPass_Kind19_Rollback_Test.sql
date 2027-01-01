-- G01 / R188607 / 2025 Atelier Kind 19 — controlled-test rollback.
-- Run only if Apply_Test.sql created
-- g01_atelier_seasonpass_kind19_test_rollback_20270101.
--
-- This deletes only the exact Kind19 row recorded by the test ledger.
-- If any field changed after the test, the row is deliberately retained for
-- manual review. The ledger is intentionally preserved after this script;
-- drop it manually only after checking the results below.

SELECT * FROM `g01_atelier_seasonpass_kind19_test_rollback_20270101`;

START TRANSACTION;

DELETE target
FROM EssenNewSeasonPass AS target
INNER JOIN `g01_atelier_seasonpass_kind19_test_rollback_20270101` AS marker
  ON marker.fdKind=target.fdKind
WHERE target.fdCompetitionEventType <=> marker.fdCompetitionEventType
  AND target.fdResettable <=> marker.fdResettable
  AND target.fdSourceItemNum <=> marker.fdSourceItemNum
  AND target.fdPoint <=> marker.fdPoint
  AND target.fdRewardCondition <=> marker.fdRewardCondition
  AND target.fdUsePeriod=marker.fdUsePeriod
  AND target.fdStartTime <=> marker.fdStartTime
  AND target.fdEndTime <=> marker.fdEndTime;

SET @g01_sp_deleted_rows := ROW_COUNT();

COMMIT;

SELECT
  @g01_sp_deleted_rows AS deleted_rows_expected_1_if_test_row_unchanged,
  (SELECT COUNT(*) FROM EssenNewSeasonPass WHERE fdKind=19)
    AS remaining_kind19_rows,
  (SELECT COUNT(*) FROM `g01_atelier_seasonpass_kind19_test_rollback_20270101`)
    AS preserved_rollback_markers;

SELECT *
FROM EssenNewSeasonPass
WHERE fdKind IN (12,13,14,19)
ORDER BY fdKind;

-- Expected clean rollback:
--   deleted_rows=1, remaining_kind19_rows=0, preserved_rollback_markers=1.
-- If deleted_rows=0 and remaining_kind19_rows=1, inspect the row against the
-- preserved marker. Do not force-delete a row whose fields were edited.
--
-- Once rollback is verified, optional cleanup:
-- DROP TABLE `g01_atelier_seasonpass_kind19_test_rollback_20270101`;
