-- G01 / R188607 / Atelier (2025)
-- READ ONLY: compare the known 2025 Summer EventChannel control maps
-- (RoomKinds 381-386) with the seven Atelier map numbers.
-- Purpose: determine whether tblMapInfo contains Server metadata for the
-- already-populated Summer map set while the Atelier map set is absent.
-- No DDL, DML, CALL, transaction changes, or data mutation.

SELECT
    fdMapNum,
    fdMapName,
    fdMapNameEng,
    fdCanTimeAttack,
    fdStartType,
    fdRuleType,
    fdRewardType,
    fdKind,
    fdRewardLengthRate,
    fdFullRewardLengthRate,
    fdLimitRewardMultipleRate,
    fdGoalInLimitLapTime,
    fdPlayMode,
    fdOverhead,
    fdLimitLapTime,
    fdMapRuleType
FROM tblMapInfo
WHERE fdMapNum IN (
    5308, 5309, 80201, 80202, 5310, 5311,
    5314, 5315, 80301, 80302, 5316, 5317, 5318
)
ORDER BY fdMapNum;
