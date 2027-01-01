-- G01 R188607 Atelier PlayerCount controlled-test rollback.
-- Deletes only rows marked in the test ledger that still match the exact tuple.
-- Keeps the ledger for verification; it is not dropped automatically.

START TRANSACTION;

DELETE target
FROM EssenCompetitionEvent_PlayerCount AS target
INNER JOIN `g01_atelier_playercount_test_rollback_20261231` AS marker
  ON marker.fdRoomKindID = target.fdRoomKindID
WHERE target.fdMin = marker.fdMin
  AND target.fdMax = marker.fdMax
  AND target.fdUse = marker.fdUse;

SET @g01_pc_deleted_rows := ROW_COUNT();
COMMIT;

SELECT
  @g01_pc_deleted_rows AS deleted_rows_from_test_batch,
  (SELECT COUNT(*) FROM `g01_atelier_playercount_test_rollback_20261231`)
    AS preserved_ledger_rows;

SELECT fdRoomKindID, fdMin, fdMax, fdUse
FROM EssenCompetitionEvent_PlayerCount
WHERE fdRoomKindID IN (392,393,394,395,396,397,398,399,400,402)
ORDER BY fdRoomKindID;

SELECT marker.fdRoomKindID, marker.fdMin AS test_fdMin,
       marker.fdMax AS test_fdMax, marker.fdUse AS test_fdUse,
       target.fdMin AS current_fdMin, target.fdMax AS current_fdMax,
       target.fdUse AS current_fdUse
FROM `g01_atelier_playercount_test_rollback_20261231` AS marker
LEFT JOIN EssenCompetitionEvent_PlayerCount AS target
  ON target.fdRoomKindID = marker.fdRoomKindID
ORDER BY marker.fdRoomKindID;

-- Expected full rollback: deleted_rows=10, target query empty, current_* NULL.
-- After verifying this, operator may manually DROP the dedicated ledger table.
-- If any target row differs, keep the ledger; do not force-delete that row.
