-- G01 / R188607 — Atelier RoomKindInfo-only controlled test
-- Database: tr_game_db (operator reported MariaDB 10.4.28)
-- TEST ONLY. This is not a production migration.
--
-- Candidate values (historical inference, not direct Atelier DB facts):
--   fdGameMode=54, fdChannel=61: every populated historical Event Channel
--   RoomKind in the returned 2022–2025 DB range used this pair.
--   fdPlayMode=3: all observed 2024–2025 seasonal Event Channel RoomKinds
--   used 3. Older seasons vary, so 3 remains a recent-season candidate.
--
-- Scope: insert only essenroomkindid rows 392–400 and 402.
-- Deliberately does NOT touch PlayerCount, MapOption, MapInfo, map crosswalk,
-- RoomKindAttr, reward tables, or any other data.
--
-- fdRoomKind and fdRoomKindName are NULL because their values are not proven
-- and both columns are nullable. Active AgentServer/RoomServer loaders read
-- only RoomKindID, GameMode, Channel and PlayMode from usp_getRoomKindID.
--
-- SAFETY:
-- 1) Back up the database/table before running.
-- 2) Run this whole script in one Navicat connection/session.
-- 3) This creates a small persistent rollback ledger. Keep it until the
--    rollback script has been run successfully.
-- 4) Insert is gated: it inserts all 10 rows only when NONE of the target IDs
--    exists and there are NO triggers on essenroomkindid. Otherwise inserts 0.
-- 5) Do not treat this as permission to start a race: Atelier tblMapInfo is
--    still absent and NormalRoom.GoalIn has a missing-MapInfo null risk.

-- A. Create the test-only rollback ledger. Intentionally fails if a prior
--    ledger remains; inspect/run rollback before attempting another batch.
CREATE TABLE `g01_atelier_roomkindinfo_test_rollback_20261231` (
  `fdRoomKindID` int(11) NOT NULL,
  `fdGameMode` smallint(6) NOT NULL,
  `fdChannel` tinyint(4) NOT NULL,
  `fdPlayMode` int(11) NOT NULL,
  PRIMARY KEY (`fdRoomKindID`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

START TRANSACTION;

-- B. Capture guards inside the transaction.
SET @g01_atelier_existing_target_rows := (
  SELECT COUNT(*)
  FROM essenroomkindid
  WHERE fdRoomKindID IN (392,393,394,395,396,397,398,399,400,402)
);

SET @g01_atelier_trigger_count := (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.TRIGGERS
  WHERE TRIGGER_SCHEMA = DATABASE()
    AND EVENT_OBJECT_TABLE = 'essenroomkindid'
);

SELECT
  @g01_atelier_existing_target_rows AS existing_target_rows_expected_0,
  @g01_atelier_trigger_count AS triggers_expected_0,
  CASE
    WHEN @g01_atelier_existing_target_rows = 0
     AND @g01_atelier_trigger_count = 0
    THEN 'INSERT GATE OPEN — all 10 candidates may be inserted'
    ELSE 'INSERT GATE CLOSED — no target row will be inserted'
  END AS gate_status;

-- C. Atomic all-or-none insert. If any target ID already exists, or a trigger
--    is present, this SELECT returns zero rows. No existing row is overwritten.
INSERT INTO essenroomkindid
  (fdRoomKind, fdRoomKindName, fdRoomKindID, fdGameMode, fdChannel, fdPlayMode)
SELECT
  candidate.fdRoomKind,
  candidate.fdRoomKindName,
  candidate.fdRoomKindID,
  candidate.fdGameMode,
  candidate.fdChannel,
  candidate.fdPlayMode
FROM (
  SELECT CAST(NULL AS CHAR(100)) AS fdRoomKind,
         CAST(NULL AS CHAR(50)) AS fdRoomKindName,
         392 AS fdRoomKindID, 54 AS fdGameMode, 61 AS fdChannel, 3 AS fdPlayMode
  UNION ALL SELECT NULL, NULL, 393, 54, 61, 3
  UNION ALL SELECT NULL, NULL, 394, 54, 61, 3
  UNION ALL SELECT NULL, NULL, 395, 54, 61, 3
  UNION ALL SELECT NULL, NULL, 396, 54, 61, 3
  UNION ALL SELECT NULL, NULL, 397, 54, 61, 3
  UNION ALL SELECT NULL, NULL, 398, 54, 61, 3
  UNION ALL SELECT NULL, NULL, 399, 54, 61, 3
  UNION ALL SELECT NULL, NULL, 400, 54, 61, 3
  UNION ALL SELECT NULL, NULL, 402, 54, 61, 3
) AS candidate
WHERE @g01_atelier_existing_target_rows = 0
  AND @g01_atelier_trigger_count = 0;

SET @g01_atelier_inserted_rows := ROW_COUNT();

-- D. Record only a complete 10-row insert in the rollback ledger.
INSERT INTO `g01_atelier_roomkindinfo_test_rollback_20261231`
  (fdRoomKindID, fdGameMode, fdChannel, fdPlayMode)
SELECT candidate.fdRoomKindID, 54, 61, 3
FROM (
  SELECT 392 AS fdRoomKindID
  UNION ALL SELECT 393
  UNION ALL SELECT 394
  UNION ALL SELECT 395
  UNION ALL SELECT 396
  UNION ALL SELECT 397
  UNION ALL SELECT 398
  UNION ALL SELECT 399
  UNION ALL SELECT 400
  UNION ALL SELECT 402
) AS candidate
WHERE @g01_atelier_inserted_rows = 10;

COMMIT;

-- E. Verification result sets.
SELECT
  @g01_atelier_inserted_rows AS inserted_rows_expected_10_or_0,
  (SELECT COUNT(*) FROM `g01_atelier_roomkindinfo_test_rollback_20261231`)
    AS rollback_ledger_rows_expected_10_or_0;

SELECT fdRoomKind, fdRoomKindName, fdRoomKindID, fdGameMode, fdChannel, fdPlayMode
FROM essenroomkindid
WHERE fdRoomKindID IN (392,393,394,395,396,397,398,399,400,402)
ORDER BY fdRoomKindID;

SELECT *
FROM `g01_atelier_roomkindinfo_test_rollback_20261231`
ORDER BY fdRoomKindID;

-- Expected successful test preparation:
--   inserted_rows = 10; rollback_ledger_rows = 10; Result 2 shows all ten rows.
-- If inserted_rows=0, stop and return the gate result; do not manually insert.
-- If an SQL error occurs before COMMIT, run ROLLBACK in the same session.
