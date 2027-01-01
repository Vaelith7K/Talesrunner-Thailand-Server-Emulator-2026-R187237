-- G01 / R188607 — Atelier RoomKindInfo controlled-test rollback
-- Run only after G01_Atelier_RoomKindInfo_Apply_Test.sql created its ledger.
-- Deletes only rows recorded by that ledger AND still matching the exact
-- candidate values (NULL names, GameMode54, Channel61, PlayMode3).
-- Rows edited after the test are deliberately retained for manual review.

START TRANSACTION;

DELETE target
FROM essenroomkindid AS target
INNER JOIN `g01_atelier_roomkindinfo_test_rollback_20261231` AS marker
  ON marker.fdRoomKindID = target.fdRoomKindID
WHERE target.fdRoomKind IS NULL
  AND target.fdRoomKindName IS NULL
  AND target.fdGameMode = marker.fdGameMode
  AND target.fdChannel = marker.fdChannel
  AND target.fdPlayMode = marker.fdPlayMode;

SET @g01_atelier_deleted_rows := ROW_COUNT();

DELETE FROM `g01_atelier_roomkindinfo_test_rollback_20261231`;

COMMIT;

DROP TABLE `g01_atelier_roomkindinfo_test_rollback_20261231`;

SELECT @g01_atelier_deleted_rows AS deleted_rows_from_this_test_batch;

SELECT fdRoomKind, fdRoomKindName, fdRoomKindID, fdGameMode, fdChannel, fdPlayMode
FROM essenroomkindid
WHERE fdRoomKindID IN (392,393,394,395,396,397,398,399,400,402)
ORDER BY fdRoomKindID;

-- Expected after full successful rollback:
--   deleted_rows_from_this_test_batch = 10; final SELECT returns no rows.
-- If fewer than 10 were deleted, inspect the remaining rows manually; they
-- differ from the exact test tuple and are intentionally not force-deleted.
