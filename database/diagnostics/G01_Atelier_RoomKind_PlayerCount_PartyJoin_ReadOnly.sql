-- G01 Atelier RoomKind / PlayerCount / single-party PartyJoin comparison
-- Target: MariaDB 10.4, active tr_game_db. STRICTLY READ ONLY.
-- No DDL, DML, procedure calls, or configuration changes are performed.
--
-- Prior user evidence:
-- * Active setting useCompetitionEvent=34.
-- * Legacy EventType32 -> Main PartyType140 exists.
-- * EssenCompetitionEventSubParty 140 -> 141/142 exists; these are legacy
--   room/faction subparties and do NOT establish Atelier team scoring.
-- * usp_getRoomKindID selects RoomKindID, GameMode, Channel, PlayMode
--   from essenroomkindid.
-- * essencompetitionevent_playercount has PK fdRoomKindID and columns
--   fdMin/fdMax/fdUse, but no row values for Atelier RoomKinds were supplied.
--
-- Purpose: establish the exact room-kind rows and player-cap rules for
-- Atelier room kinds 392..402, then inspect PartyJoin's deployed behavior
-- before choosing a single-party EventType34 membership adapter.

-- 1. Confirm room-kind and player-count columns and keys.
SELECT TABLE_NAME, ORDINAL_POSITION, COLUMN_NAME, COLUMN_TYPE,
       IS_NULLABLE, COLUMN_DEFAULT, COLUMN_KEY
FROM information_schema.COLUMNS
WHERE TABLE_SCHEMA = DATABASE()
  AND TABLE_NAME IN ('essenroomkindid',
                     'essencompetitionevent_playercount',
                     'EssenCompetitionEventInfo',
                     'GameDataCompetitionEventInfo',
                     'UserCompetitionEventPartyInfo')
ORDER BY TABLE_NAME, ORDINAL_POSITION;

SELECT TABLE_NAME, INDEX_NAME, NON_UNIQUE, SEQ_IN_INDEX, COLUMN_NAME
FROM information_schema.STATISTICS
WHERE TABLE_SCHEMA = DATABASE()
  AND TABLE_NAME IN ('essenroomkindid',
                     'essencompetitionevent_playercount',
                     'EssenCompetitionEventInfo',
                     'GameDataCompetitionEventInfo',
                     'UserCompetitionEventPartyInfo')
ORDER BY TABLE_NAME, INDEX_NAME, SEQ_IN_INDEX;

-- 2. Exact Atelier room-kind definitions.
SELECT *
FROM essenroomkindid
WHERE fdRoomKindID BETWEEN 392 AND 402
ORDER BY fdRoomKindID;

-- 3. Enabled/disabled player-cap rows for the same RoomKinds.
SELECT *
FROM essencompetitionevent_playercount
WHERE fdRoomKindID BETWEEN 392 AND 402
ORDER BY fdRoomKindID;

-- 4. Reference EventType32/MainParty140 rows, including complete settings.
SELECT *
FROM EssenCompetitionEventInfo
WHERE fdEventType = 32 OR fdPartyType = 140
ORDER BY fdPartyType;

SELECT *
FROM GameDataCompetitionEventInfo
WHERE fdEventType = 32 OR fdPartyType = 140
ORDER BY fdEventType, fdPartyType;

-- 5. Reference subparty rows for EventType32/MainParty140.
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

-- 6. Deployed PartyJoin routines. These are read-only metadata operations.
SHOW CREATE PROCEDURE usp_competitionEvent_partyJoin;
SHOW CREATE PROCEDURE usp_competitionEvent_partyJoin_AfterProcess;

-- 7. Current active setting snapshot; no updates.
SELECT fdKey, fdValue
FROM tblServerSettingInfo
WHERE fdKey IN ('competitionEventOn','useCompetitionEvent')
ORDER BY fdKey;
