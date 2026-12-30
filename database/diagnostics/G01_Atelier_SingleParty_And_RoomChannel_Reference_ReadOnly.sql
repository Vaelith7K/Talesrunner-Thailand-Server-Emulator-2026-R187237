-- G01 Atelier single-party reference + room-channel contract (STRICTLY READ ONLY)
-- Target: MariaDB 10.4 / active tr_game_db. Run connected to the target schema.
-- No INSERT/UPDATE/DELETE/DDL/CALL is performed.
--
-- Purpose:
-- EventType34 currently has no Essen/GameData/member rows. The supplied event
-- catalogue has multiple legacy EventTypes with one PartyType; compare all of
-- them, especially the newest 31/136 and 32/140 rows. Also inspect how the
-- AgentServer loads RoomKindInfo.Channel and PlayerCount limits before inferring
-- whether Atelier room kinds 392-402 enter the generic Channel46/47 room path.

-- 1. All legacy EventTypes with exactly one PartyType and their Essen definitions.
SELECT e.*
FROM EssenCompetitionEventInfo e
INNER JOIN (
    SELECT fdEventType
    FROM EssenCompetitionEventInfo
    GROUP BY fdEventType
    HAVING COUNT(*) = 1
) oneParty ON oneParty.fdEventType = e.fdEventType
ORDER BY e.fdEventType, e.fdPartyType;

-- 2. Corresponding GameData candidates for the same one-PartyType event set.
SELECT g.*
FROM GameDataCompetitionEventInfo g
WHERE g.fdEventType IN (
    SELECT fdEventType
    FROM EssenCompetitionEventInfo
    GROUP BY fdEventType
    HAVING COUNT(*) = 1
)
ORDER BY g.fdEventType, g.fdPartyType;

-- 3. Optional SubParty definitions belonging to those one-party definitions.
SELECT s.*
FROM EssenCompetitionEventSubParty s
WHERE s.fdMainPartyType IN (
    SELECT e.fdPartyType
    FROM EssenCompetitionEventInfo e
    INNER JOIN (
        SELECT fdEventType
        FROM EssenCompetitionEventInfo
        GROUP BY fdEventType
        HAVING COUNT(*) = 1
    ) oneParty ON oneParty.fdEventType = e.fdEventType
)
ORDER BY s.fdMainPartyType, s.fdSubPartyType;

SELECT g.*
FROM GameDataCompetitionEventSubParty g
WHERE g.fdSubPartyType IN (
    SELECT s.fdSubPartyType
    FROM EssenCompetitionEventSubParty s
    WHERE s.fdMainPartyType IN (
        SELECT e.fdPartyType
        FROM EssenCompetitionEventInfo e
        INNER JOIN (
            SELECT fdEventType
            FROM EssenCompetitionEventInfo
            GROUP BY fdEventType
            HAVING COUNT(*) = 1
        ) oneParty ON oneParty.fdEventType = e.fdEventType
    )
)
ORDER BY g.fdSubPartyType;

-- 4. Join-ratio reward rows for the legacy single-party event set.
SELECT *
FROM EssenCompetitionEvent_JoinRatioReward
WHERE fdCompetitionType IN (
    SELECT fdEventType
    FROM EssenCompetitionEventInfo
    GROUP BY fdEventType
    HAVING COUNT(*) = 1
)
ORDER BY fdCompetitionType, fdPartyType, fdDiffPercent;

-- 5. Point reward rows for the same single-party event set.
SELECT *
FROM EssenCompetitionPointReward
WHERE fdCompetitionType IN (
    SELECT fdEventType
    FROM EssenCompetitionEventInfo
    GROUP BY fdEventType
    HAVING COUNT(*) = 1
)
ORDER BY fdCompetitionType, fdPartyType, fdRewardLevel, fdSeasonPass;

-- 6. Read the Server procedure definition that supplies RoomKindInfo.Channel.
-- Inspect this result before running any CALL; this diagnostic deliberately
-- does not execute usp_getRoomKindID.
SELECT ROUTINE_NAME, ROUTINE_TYPE, SQL_DATA_ACCESS, ROUTINE_DEFINITION
FROM information_schema.ROUTINES
WHERE ROUTINE_SCHEMA = DATABASE()
  AND ROUTINE_NAME = 'usp_getRoomKindID';

-- 7. The Server only loads active PlayerCount rows for these Atelier room kinds.
SELECT fdRoomKindID, fdUse, fdMin, fdMax
FROM EssenCompetitionEvent_PlayerCount
WHERE fdRoomKindID BETWEEN 392 AND 402
ORDER BY fdRoomKindID;

-- 8. Confirm the PlayerCount descriptor schema/index contract.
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
