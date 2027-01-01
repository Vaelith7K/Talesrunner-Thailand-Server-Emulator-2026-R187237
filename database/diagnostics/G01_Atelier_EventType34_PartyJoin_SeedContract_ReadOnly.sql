-- G01 Atelier EventType34 PartyJoin seed-contract cross-check (STRICTLY READ ONLY)
-- Target: MariaDB 10.4 / active tr_game_db. Run while connected to the target schema.
-- This script does not create/alter/call procedures and performs no DML/DDL.
--
-- Why this follow-up exists:
-- The prior diagnostic found useCompetitionEvent=34 but no EssenCompetitionEventInfo
-- rows for PartyTypes 148/149 and no matching user membership. The legacy
-- usp_competitionEvent_partyJoin selects a PartyType from GameDataCompetitionEventInfo,
-- then AfterProcess reads EssenCompetitionEventInfo and inserts membership.
-- Inspect the complete row/schema contract before choosing an R188607-only adapter
-- or a carefully scoped database compatibility seed. Do not guess team/reward rows.

-- 1. Full column contract for event definitions, GameData party candidates and subparty tables.
SELECT TABLE_NAME, ORDINAL_POSITION, COLUMN_NAME, COLUMN_TYPE, IS_NULLABLE,
       COLUMN_DEFAULT, COLUMN_KEY, EXTRA
FROM information_schema.COLUMNS
WHERE TABLE_SCHEMA = DATABASE()
  AND TABLE_NAME IN (
      'EssenCompetitionEventInfo',
      'GameDataCompetitionEventInfo',
      'EssenCompetitionEventSubParty',
      'GameDataCompetitionEventSubParty',
      'UserCompetitionEventPartyInfo',
      'EssenCompetitionEvent_JoinRatioReward'
  )
ORDER BY TABLE_NAME, ORDINAL_POSITION;

-- 2. Index/unique-key contract for the same membership and selection tables.
SELECT TABLE_NAME, INDEX_NAME, NON_UNIQUE, SEQ_IN_INDEX, COLUMN_NAME
FROM information_schema.STATISTICS
WHERE TABLE_SCHEMA = DATABASE()
  AND TABLE_NAME IN (
      'EssenCompetitionEventInfo',
      'GameDataCompetitionEventInfo',
      'EssenCompetitionEventSubParty',
      'GameDataCompetitionEventSubParty',
      'UserCompetitionEventPartyInfo',
      'EssenCompetitionEvent_JoinRatioReward'
  )
ORDER BY TABLE_NAME, INDEX_NAME, SEQ_IN_INDEX;

-- 3. Actual event-definition rows that could describe active EventType 34
-- or Client-accepted PartyTypes 148/149.
SELECT *
FROM EssenCompetitionEventInfo
WHERE fdEventType = 34 OR fdPartyType IN (148,149)
ORDER BY fdPartyType;

-- 4. GameData candidate rows used by usp_competitionEvent_partyJoin.
SELECT *
FROM GameDataCompetitionEventInfo
WHERE fdEventType = 34 OR fdPartyType IN (148,149)
ORDER BY fdEventType, fdPartyType;

-- 5. Show the full existing event-type inventory (not just Type 34) so that
-- the new Client-only event can be compared with existing server definitions.
SELECT fdEventType, COUNT(*) AS PartyTypeCount,
       GROUP_CONCAT(fdPartyType ORDER BY fdPartyType) AS PartyTypes
FROM EssenCompetitionEventInfo
GROUP BY fdEventType
ORDER BY fdEventType;

-- 6. Subparty relations for the two Client-accepted PartyType values.
-- Empty output is valid and does not imply Atelier has two teams.
SELECT *
FROM EssenCompetitionEventSubParty
WHERE fdMainPartyType IN (148,149)
ORDER BY fdMainPartyType, fdSubPartyType;

SELECT *
FROM GameDataCompetitionEventSubParty
WHERE fdSubPartyType IN (
    SELECT fdSubPartyType
    FROM EssenCompetitionEventSubParty
    WHERE fdMainPartyType IN (148,149)
)
ORDER BY fdSubPartyType;

-- 7. UserCompetitionEventPartyInfo has no fdEventType column. Any old PartyType148
-- row would become associated with EventType34 after adding the Essen definition.
-- Expected before seed: ZERO rows; this query exposes only an aggregate count.
SELECT COUNT(*) AS existingParty148MembershipRows
FROM UserCompetitionEventPartyInfo
WHERE fdPartyType = 148;

-- 8. PartyJoin AfterProcess has an independent JoinRatioReward cursor. These rows
-- can grant rewards even when fdRewardGroupID on the main Essen row is zero.
-- For a personal EventType34/PartyType148 seed, expected output is ZERO rows.
SELECT fdCompetitionType, fdPartyType, fdDiffPercent, fdRewardGroupID
FROM EssenCompetitionEvent_JoinRatioReward
WHERE fdCompetitionType = 34 AND fdPartyType IN (148,149)
ORDER BY fdPartyType, fdDiffPercent, fdRewardGroupID;

-- 9. Inspect every competition membership belonging to the user(s) who own
-- one of the four known ItemPoint Potions. LEFT JOIN preserves any orphan row.
SELECT p.*,
       e.fdEventType AS ResolvedEventType
FROM UserCompetitionEventPartyInfo p
LEFT JOIN EssenCompetitionEventInfo e ON e.fdPartyType = p.fdPartyType
WHERE p.fdUserNum IN (
    SELECT DISTINCT fdUserNum
    FROM tblAvatarUser
    WHERE fdItemDescNum IN (132388,132394,132400,132406)
)
ORDER BY p.fdUserNum, p.fdPartyType;

-- 10. Exact signatures of the legacy Join and PartyUserInfo routines.
SELECT SPECIFIC_NAME, ORDINAL_POSITION, PARAMETER_MODE,
       PARAMETER_NAME, DATA_TYPE, DTD_IDENTIFIER
FROM information_schema.PARAMETERS
WHERE SPECIFIC_SCHEMA = DATABASE()
  AND SPECIFIC_NAME IN (
      'usp_competitionEvent_partyJoin',
      'usp_competitionEvent_partyJoin_AfterProcess',
      'usp_competitionEvent_partyUserInfo',
      'usp_competitionEvent_partyInfo',
      'usp_competitionEvent_addPoint'
  )
ORDER BY SPECIFIC_NAME, ORDINAL_POSITION;

-- 11. The active settings are included for a same-snapshot cross-check.
SELECT fdKey, fdValue
FROM tblServerSettingInfo
WHERE fdKey IN ('useCompetitionEvent','competitionEventOn')
ORDER BY fdKey;
