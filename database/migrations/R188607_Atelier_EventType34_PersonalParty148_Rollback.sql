-- Revert only the minimal R188607 EventType34/PartyType148 compatibility seed.
-- Safe guard: if any user has joined PartyType148, this script leaves both
-- definition rows intact so accumulated user scores are never orphaned.
--
-- This rollback is intended only before player membership/score data exists,
-- or after the operator has separately backed up and migrated that data.

START TRANSACTION;

DELETE FROM GameDataCompetitionEventInfo
WHERE fdEventType = 34
  AND fdPartyType = 148
  AND NOT EXISTS (
      SELECT 1 FROM UserCompetitionEventPartyInfo
      WHERE fdPartyType = 148
  );

DELETE FROM EssenCompetitionEventInfo
WHERE fdEventType = 34
  AND fdPartyType = 148
  AND NOT EXISTS (
      SELECT 1 FROM UserCompetitionEventPartyInfo
      WHERE fdPartyType = 148
  );

SELECT fdEventType, fdPartyType, fdName, fdRewardGroupID, fdGroup
FROM EssenCompetitionEventInfo
WHERE fdEventType = 34 OR fdPartyType IN (148,149);

SELECT fdEventType, fdPartyType, fdPoint, fdMemberCount
FROM GameDataCompetitionEventInfo
WHERE fdEventType = 34 OR fdPartyType IN (148,149);

-- If both target rows are gone and no membership rows existed, COMMIT.
-- If either remains, ROLLBACK and preserve the live configuration.
-- COMMIT;
-- ROLLBACK;
