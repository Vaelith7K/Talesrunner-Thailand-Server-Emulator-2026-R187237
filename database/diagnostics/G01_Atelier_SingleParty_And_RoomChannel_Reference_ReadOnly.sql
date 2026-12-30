-- G01 Atelier single-party reference + room-channel contract (STRICTLY READ ONLY)
-- Target: MariaDB 10.4 / active tr_game_db. Run connected to the target schema.
-- No INSERT/UPDATE/DELETE/DDL/CALL is performed.
--
-- Purpose:
-- EventType34 currently has no Essen/GameData/member rows. EventType32 is the
-- only EventType in the supplied inventory with one PartyType (140), so inspect
-- it as a structural comparison only. Also inspect how the AgentServer loads
-- RoomKindInfo.Channel and PlayerCount limits before inferring whether Atelier
-- room kinds 392-402 enter the generic Channel46/47 QuickJoin side-capacity path.

-- 1. Full definition for the single-candidate comparison (EventType32/PartyType140).
SELECT *
FROM EssenCompetitionEventInfo
WHERE fdEventType = 32 OR fdPartyType = 140
ORDER BY fdEventType, fdPartyType;

SELECT *
FROM GameDataCompetitionEventInfo
WHERE fdEventType = 32 OR fdPartyType = 140
ORDER BY fdEventType, fdPartyType;

-- 2. Optional SubParty relations for the reference PartyType140.
SELECT *
FROM EssenCompetitionEventSubParty
WHERE fdMainPartyType = 140
ORDER BY fdMainPartyType, fdSubPartyType;

SELECT *
FROM GameDataCompetitionEventSubParty
WHERE fdSubPartyType IN (
    SELECT fdSubPartyType
    FROM EssenCompetitionEventSubParty
    WHERE fdMainPartyType = 140
)
ORDER BY fdSubPartyType;

-- 3. Legacy PartyJoin reward references for the single-candidate comparison.
SELECT *
FROM EssenCompetitionEvent_JoinRatioReward
WHERE fdCompetitionType = 32 AND fdPartyType = 140
ORDER BY fdDiffPercent;

-- 4. Personal/group point-reward setup for the same reference EventType.
SELECT *
FROM EssenCompetitionPointReward
WHERE fdCompetitionType = 32
ORDER BY fdPartyType, fdRewardLevel, fdSeasonPass;

-- 5. Read the Server procedure definition that supplies RoomKindInfo.Channel.
-- Inspect this result before running any CALL; this diagnostic deliberately
-- does not execute usp_getRoomKindID.
SELECT ROUTINE_NAME, ROUTINE_TYPE, SQL_DATA_ACCESS, ROUTINE_DEFINITION
FROM information_schema.ROUTINES
WHERE ROUTINE_SCHEMA = DATABASE()
  AND ROUTINE_NAME = 'usp_getRoomKindID';

-- 6. The Server only loads active PlayerCount rows for these Atelier room kinds.
SELECT fdRoomKindID, fdUse, fdMin, fdMax
FROM EssenCompetitionEvent_PlayerCount
WHERE fdRoomKindID BETWEEN 392 AND 402
ORDER BY fdRoomKindID;

-- 7. Confirm the PlayerCount descriptor schema/index contract.
SELECT TABLE_NAME, ORDINAL_POSITION, COLUMN_NAME, COLUMN_TYPE,
       IS_NULLABLE, COLUMN_DEFAULT, COLUMN_KEY
FROM information_schema.COLUMNS
WHERE TABLE_SCHEMA = DATABASE()
  AND TABLE_NAME = 'EssenCompetitionEvent_PlayerCount'
ORDER BY ORDINAL_POSITION;

SELECT TABLE_NAME, INDEX_NAME, NON_UNIQUE, SEQ_IN_INDEX, COLUMN_NAME
FROM information_schema.STATISTICS
WHERE TABLE_SCHEMA = DATABASE()
  AND TABLE_NAME = 'EssenCompetitionEvent_PlayerCount'
ORDER BY INDEX_NAME, SEQ_IN_INDEX;
