-- G01 / R188607 TypeID47 selector preflight: useCompetitionEvent visibility
-- READ ONLY. Run in Navicat against the same tr_game_db used by AgentServer.
--
-- Client binary SHA256:
-- 9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4
-- Client predicate: 0x141058C50 looks up "useCompetitionEvent" in
-- CNetClientManager+0x93C8, calls CRT atoi, and requires value == 34
-- for TypeID47 before factory 0x141059330.
--
-- Important Server behavior:
-- On R188607 startup, ServerSettingHolder adds a MEMORY-ONLY, Client-visible
-- value useCompetitionEvent=34 only when the key is completely absent.
-- If any explicit DB row exists, that fallback is NOT added. Therefore an
-- explicit row marked ServerOnly or carrying a value whose atoi prefix is
-- not 34 can suppress the Client's TypeID47 object even while Server-side
-- activeEventType is 34.
--
-- Do not UPDATE/INSERT anything based only on this query. Restart AgentServer
-- after any approved DB change because raw193 is cached at startup.

SELECT DATABASE() AS current_database,
       'useCompetitionEvent' AS inspected_key,
       COUNT(*) AS matching_rows,
       CASE
         WHEN COUNT(*) = 0
           THEN 'NO_DB_ROW: R188607 source should add memory-only Client-visible value 34'
         WHEN SUM(CASE WHEN COALESCE(fdOnlyServerSetting, 0) = 0
                        AND CAST(TRIM(COALESCE(fdValue, '')) AS SIGNED) = 34
                       THEN 1 ELSE 0 END) > 0
           THEN 'CLIENT_VISIBLE_34_ROW: DB row should satisfy the TypeID47 preflight'
         WHEN SUM(CASE WHEN COALESCE(fdOnlyServerSetting, 0) = 1
                       THEN 1 ELSE 0 END) > 0
           THEN 'SERVER_ONLY_ROW: raw193 omits this key; the R188607 missing-key fallback is suppressed'
         ELSE 'CLIENT_VISIBLE_WRONG_VALUE: raw193 sends a value that does not satisfy atoi(value)=34'
       END AS likely_raw193_gate_state
FROM tblserversettinginfo
WHERE LOWER(REPLACE(fdKey, ' ', '')) = 'usecompetitionevent';

SELECT fdKey,
       fdValue,
       fdOnlyServerSetting,
       CASE WHEN COALESCE(fdOnlyServerSetting, 0) = 0
            THEN 'ClientVisible' ELSE 'ServerOnly' END AS server_visibility,
       CAST(TRIM(COALESCE(fdValue, '')) AS SIGNED) AS mysql_numeric_prefix_check,
       CASE WHEN COALESCE(fdOnlyServerSetting, 0) = 0
                  AND CAST(TRIM(COALESCE(fdValue, '')) AS SIGNED) = 34
            THEN 'PASS_CANDIDATE'
            ELSE 'DOES_NOT_PASS_OR_IS_NOT_SENT'
       END AS type47_preflight_candidate
FROM tblserversettinginfo
WHERE LOWER(REPLACE(fdKey, ' ', '')) = 'usecompetitionevent';

-- Interpretation:
-- 1) No row: only if the deployed binary includes the R188607 runtime-default
--    code will the in-memory packet contain Client-visible useCompetitionEvent=34.
-- 2) ServerOnly: existing row prevents fallback, and BuildClientSettingPacket
--    filters it out.
-- 3) ClientVisible + value prefix 34: the Server-side source should include it
--    in raw193. Confirm the per-login TraceR188607Type47ServerSetting log and
--    Client raw193 parser/gate before moving to GUI resource gates.
-- 4) This SELECT does not inspect the running AgentServer's in-memory cache or
--    prove packet delivery. The log fields source/state/value/fdOnlyServerSetting
--    are authoritative for the startup-loaded snapshot used by that process.
