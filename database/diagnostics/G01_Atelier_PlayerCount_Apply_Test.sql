-- G01 R188607 Atelier PlayerCount controlled UI-eligibility test.
-- TEST ONLY: candidate values are not recovered Atelier production values.
-- Evidence: every Atelier Client RoomKind 392-400/402 uses TeamMode 0 (Single).
-- Spring2025 EventChannel RoomKinds 369-374 all used enabled fdMin=1/fdMax=8/fdUse=1.
-- Summer2025 values vary; no universal MinUser rule is inferred.
-- Candidate for controlled UI test only: fdMin=1, fdMax=8, fdUse=1.
--
-- Back up database/table before running.
-- Run whole script in one Navicat session.
-- This does NOT alter RoomKindInfo, MapOption, tblMapInfo, rewards or other data.
-- Do not Ready/start/GoalIn: all seven Atelier tblMapInfo rows remain absent.
-- Inserts all ten or zero. Gate requires:
--   no existing target PlayerCount rows;
--   no trigger attached to EssenCompetitionEvent_PlayerCount;
--   all ten RoomKindInfo rows still exactly 54/61/3.
--
-- Ledger CREATE will fail if an earlier ledger exists: stop and inspect it.

CREATE TABLE `g01_atelier_playercount_test_rollback_20261231` (
  `fdRoomKindID` int(11) NOT NULL,
  `fdMin` int(11) NOT NULL,
  `fdMax` int(11) NOT NULL,
  `fdUse` tinyint(1) NOT NULL,
  PRIMARY KEY (`fdRoomKindID`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

START TRANSACTION;

SET @g01_pc_existing_target_rows := (
  SELECT COUNT(*) FROM EssenCompetitionEvent_PlayerCount
  WHERE fdRoomKindID IN (392,393,394,395,396,397,398,399,400,402)
);
SET @g01_pc_trigger_count := (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.TRIGGERS
  WHERE TRIGGER_SCHEMA = DATABASE()
    AND LOWER(EVENT_OBJECT_TABLE) = LOWER('EssenCompetitionEvent_PlayerCount')
);
SET @g01_pc_roomkindinfo_exact_rows := (
  SELECT COUNT(*) FROM essenroomkindid
  WHERE fdRoomKindID IN (392,393,394,395,396,397,398,399,400,402)
    AND fdGameMode = 54 AND fdChannel = 61 AND fdPlayMode = 3
);

SELECT
  @g01_pc_existing_target_rows AS existing_playercount_rows_expected_0,
  @g01_pc_trigger_count AS trigger_count_expected_0,
  @g01_pc_roomkindinfo_exact_rows AS exact_roomkindinfo_rows_expected_10,
  CASE
    WHEN @g01_pc_existing_target_rows = 0
     AND @g01_pc_trigger_count = 0
     AND @g01_pc_roomkindinfo_exact_rows = 10
    THEN 'INSERT GATE OPEN'
    ELSE 'INSERT GATE CLOSED — no PlayerCount row will be inserted'
  END AS gate_status;

INSERT INTO EssenCompetitionEvent_PlayerCount (fdRoomKindID, fdMin, fdMax, fdUse)
SELECT candidate.fdRoomKindID, 1, 8, 1
FROM (
  SELECT 392 AS fdRoomKindID
  UNION ALL SELECT 393 UNION ALL SELECT 394 UNION ALL SELECT 395
  UNION ALL SELECT 396 UNION ALL SELECT 397 UNION ALL SELECT 398
  UNION ALL SELECT 399 UNION ALL SELECT 400 UNION ALL SELECT 402
) AS candidate
WHERE @g01_pc_existing_target_rows = 0
  AND @g01_pc_trigger_count = 0
  AND @g01_pc_roomkindinfo_exact_rows = 10;

SET @g01_pc_inserted_rows := ROW_COUNT();

INSERT INTO `g01_atelier_playercount_test_rollback_20261231`
  (fdRoomKindID, fdMin, fdMax, fdUse)
SELECT candidate.fdRoomKindID, 1, 8, 1
FROM (
  SELECT 392 AS fdRoomKindID
  UNION ALL SELECT 393 UNION ALL SELECT 394 UNION ALL SELECT 395
  UNION ALL SELECT 396 UNION ALL SELECT 397 UNION ALL SELECT 398
  UNION ALL SELECT 399 UNION ALL SELECT 400 UNION ALL SELECT 402
) AS candidate
WHERE @g01_pc_inserted_rows = 10;

COMMIT;

SELECT
  @g01_pc_inserted_rows AS inserted_rows_expected_10_or_0,
  (SELECT COUNT(*) FROM `g01_atelier_playercount_test_rollback_20261231`)
    AS rollback_ledger_rows_expected_10_or_0;

SELECT fdRoomKindID, fdMin, fdMax, fdUse
FROM EssenCompetitionEvent_PlayerCount
WHERE fdRoomKindID IN (392,393,394,395,396,397,398,399,400,402)
ORDER BY fdRoomKindID;

SELECT * FROM `g01_atelier_playercount_test_rollback_20261231`
ORDER BY fdRoomKindID;

-- Success gate: inserted_rows=10, ledger_rows=10, target rows all 1/8/1.
-- If inserted_rows=0, stop and report the gate result; do not hand-insert.
-- If SQL fails before COMMIT, issue ROLLBACK in this same session.
