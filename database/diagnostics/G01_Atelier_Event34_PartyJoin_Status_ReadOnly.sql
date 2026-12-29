-- G01 / R188607 Atelier EventType 34 status
-- READ ONLY: run against tr_game_db (MariaDB 10.4.28).
-- No persistent schema or row is changed.

SELECT DATABASE() AS current_database, VERSION() AS server_version;

-- A) The definition rows used by PartyJoin's already-joined predicate,
-- and their full settings/reward/member-count policy.
SELECT *
FROM EssenCompetitionEventInfo
WHERE fdEventType=34 OR fdPartyType IN (148,149)
ORDER BY fdEventType,fdPartyType;

-- B) The runtime rows from which PartyJoin chooses the least-populated party
-- and PartyInfo returns team points/member counts.
SELECT *
FROM GameDataCompetitionEventInfo
WHERE fdEventType=34 OR fdPartyType IN (148,149)
ORDER BY fdEventType,fdPartyType;

-- C) Optional subparty definitions and their live counters.
SELECT *
FROM EssenCompetitionEventSubParty
WHERE fdMainPartyType IN (148,149)
ORDER BY fdMainPartyType,fdSubPartyType;

SELECT *
FROM GameDataCompetitionEventSubParty
WHERE fdSubPartyType IN (
    SELECT fdSubPartyType
    FROM EssenCompetitionEventSubParty
    WHERE fdMainPartyType IN (148,149)
)
ORDER BY fdSubPartyType;

-- D) User party rows do not carry fdEventType. Scope them via Essen config.
SELECT u.*, e.fdEventType, e.fdName
FROM UserCompetitionEventPartyInfo AS u
INNER JOIN EssenCompetitionEventInfo AS e
    ON e.fdPartyType=u.fdPartyType
WHERE e.fdEventType=34 OR u.fdPartyType IN (148,149)
ORDER BY u.fdUserNum,e.fdEventType,u.fdPartyType,u.fdJoinDateTime DESC;

-- E) Current aggregate/item point sources for the two Client-accepted PartyTypes.
SELECT *
FROM GameDataCompetitionEvent_PartyPointGathering
WHERE fdPartyType IN (148,149)
ORDER BY fdPartyType;

SELECT *
FROM EssenCompetitionEvent_ItemPoint
WHERE fdPartyType IN (148,149)
ORDER BY fdPartyType,fdItemNum;

-- F) EventType 34 reward paths. Empty result sets are not an instruction to invent IDs.
SELECT *
FROM EssenCompetitionEvent_JoinRatioReward
WHERE fdCompetitionType=34 AND fdPartyType IN (148,149)
ORDER BY fdPartyType,fdDiffPercent;

SELECT *
FROM EssenCompetitionPointReward
WHERE fdCompetitionType=34 AND fdPartyType IN (0,148,149)
ORDER BY fdPartyType,fdSeasonPass,fdRewardLevel;

SELECT *
FROM EssenCompetitionEventWinnerReward
WHERE fdCompetitionEventType=34 AND fdPartyType IN (148,149)
ORDER BY fdPartyType;

-- G) Active event and percent-reset settings used by the live procedures.
SELECT fdKey,fdValue
FROM tblServerSettingInfo
WHERE fdKey IN (
 'useCompetitionEvent',
 'competitionEventOn',
 'competitionEventWinnerParty',
 'DBServerDayForCompetitionUserPercentReset',
 'DBServerDayForCompetitionUserPercentResetTerm'
)
ORDER BY fdKey;
