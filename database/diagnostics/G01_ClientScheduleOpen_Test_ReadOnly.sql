-- G01 / R188607 only: inspect the ClientScheduleOpen_Test row that is
-- eligible for the raw193 GET_SERVERSETTING_INFO_ACK client setting packet.
-- READ-ONLY. This file contains SELECT statements only; it does not mutate data.
--
-- AgentServer filters raw193 rows by fdOnlyServerSetting = 0.
-- Missing row OR fdOnlyServerSetting = 1 means the Client will not receive this
-- key in raw193 and the native getter falls back to 0.
-- A Client-visible nonzero value bypasses date checks in multiple Client UI
-- consumers, not just Atelier Collection. Do not change it speculatively.

SELECT
    fdKey,
    fdValue,
    fdOnlyServerSetting,
    fdDesc,
    CASE
        WHEN fdOnlyServerSetting = 0 THEN 'CLIENT_VISIBLE_IN_RAW193'
        WHEN fdOnlyServerSetting = 1 THEN 'SERVER_ONLY_NOT_IN_RAW193'
        ELSE 'NULL_VISIBILITY_CHECK_SCHEMA'
    END AS fdWireState
FROM tblserversettinginfo
WHERE LOWER(REPLACE(fdKey, ' ', '')) = 'clientscheduleopen_test'
ORDER BY fdKey;

-- Check for duplicate keys after applying the same space-removal and
-- case-insensitive comparison used by the AgentServer diagnostic.
SELECT
    LOWER(REPLACE(fdKey, ' ', '')) AS normalizedKey,
    COUNT(*) AS rowCount
FROM tblserversettinginfo
WHERE LOWER(REPLACE(fdKey, ' ', '')) = 'clientscheduleopen_test'
GROUP BY LOWER(REPLACE(fdKey, ' ', ''));
