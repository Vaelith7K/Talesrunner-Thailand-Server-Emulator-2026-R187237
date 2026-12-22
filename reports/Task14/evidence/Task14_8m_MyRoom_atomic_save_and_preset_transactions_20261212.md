# Task 14.8m — R187237 MyRoom atomic SaveCharSetting and Preset writes

Date: 2026-12-12  
Branch: `work/r187237-room-inner-opcode-compat`  
Scope: consolidate the existing MyRoom Real/Costume/Mode writes into shared MariaDB transactions. No packet layout, opcode, table schema, stored-procedure definition, Stats, Shop, GuildMatch, or unrelated Room behavior changed. No build or live Client test.

## 1. Evidence used

The Owner previously supplied the live definitions for:

- `usp_myRoomSetCharacterSetting`: direct DML against `tblAvatarCharacterSetting`; no START TRANSACTION, COMMIT, ROLLBACK, LEAVE, nested CALL, or explicit handler. It can SIGNAL when the target character setting row is missing / no rows were changed.
- `usp_myRoomSetCostumeCharacterSetting`: direct DML against `UserCostumeCharacterSetting`; no transaction-control statements or nested CALL. Its legacy UPDATE-then-INSERT flow can hit duplicate key when an existing row already contains the requested values; the live table is keyed by `fdUserNum`.
- `usp_myRoomSetCostumeModeSetting`: the Owner replaced the ROW_COUNT-based routine with an `INSERT ... ON DUPLICATE KEY UPDATE` upsert in Navicat. The table has `fdUserNum` as its primary key and the Owner confirmed the upsert was run successfully.
- `usp_myRoomSetSlotItemSetting`: direct INSERT/UPDATE on `UserMyRoomSlotSettingInfo`, returns `ret` (0 success, 1 missing slot); no START TRANSACTION, COMMIT, ROLLBACK, LEAVE or nested CALL.
- `usp_myRoomGetUserSlotInfo`: read-only SELECT from `UserMyRoomSlotSettingInfo`.

The live table DDL for `tblAvatarCharacterSetting`, `UserCostumeCharacterSetting`, and the full `UserMyRoomSlotSettingInfo` storage definition was not available in the retrieved evidence. The C# changes therefore check the affected tables' actual engine at runtime and refuse the save unless each directly modified table reports InnoDB. No assumption about an unknown engine is made.

## 2. SaveCharSetting — one transaction across all changed layers

Commits:
- `6321a8e9295a775495fd3e1f401972ab78074dd7` — shared connection and transaction for Real, Costume and Mode.
- `b8c6f6f9ad79827bce5871d4cdcc4a9954d011c0` — exact procedure parameter binding helper.
- `1f96030d7e03c062e3ac90a6f899df8425fb31ff` — exact mixed-case transformed parameter names.
- `0af199a2e2826f5dec9798bb56436b70e5b049a3` — keep connection open through explicit rollback.
- `d06d97a868fed305de144998937c5601ca9f34fc` — fold defensive mode mismatch into the same transaction.

Implementation:
- A single open `MySqlConnection` and `MySqlTransaction(IsolationLevel.ReadCommitted)` now cover every layer whose Client change flag requires a write.
- Runtime engine checks are performed for each affected table before transaction start; any missing/non-InnoDB table fails closed before writes.
- Real and Costume stored procedures are invoked using `MySqlCommand` attached to the shared connection and transaction, with all original and transformed parameter names retained.
- The Real procedure's known no-op SIGNAL is accepted only if the target `(fdUserNum, fdCharacter)` row exists, queried on the same transaction connection.
- The Costume procedure's known duplicate-key no-op is accepted only for MariaDB/MySQL error 1062, consistent with the confirmed single `fdUserNum` primary key. Other errors propagate and roll back.
- Costume Mode uses the Owner-applied upsert procedure on the same transaction.
- The defensive mode mismatch case is computed before the persistence call and folded into its effective mode flag. It no longer performs a second independent mode write after Real/Costume commits.
- Success commits once. Any other exception rolls back the entire transaction; the connection remains open until rollback and transaction disposal complete.

The per-layer Client flags still decide which procedure is called. The in-memory merge remains gated by the original Real and Costume Client flags after the transaction succeeds.

## 3. Preset Save — Real, Costume and mode now atomic

Commits:
- `806aeb2eb93ee55acb94a18f3976c8ffa08a5f79` — shared transaction for slot title lookup, row ensure, Real procedure and Costume/mode update.
- `6c200c4e3f32e2ef42581063a0dab99c4e935417` — dispose result reader before rollback.
- `0af199a2e2826f5dec9798bb56436b70e5b049a3` — keep connection open through explicit rollback.

Implementation:
- The table engine is checked at runtime; preset save refuses unless `UserMyRoomSlotSettingInfo` is InnoDB.
- Previous title lookup, `INSERT IGNORE` row ensure, `usp_myRoomSetSlotItemSetting` Real update, and direct Costume + Mode update now share one connection and transaction.
- The procedure's `ret` is read before the Costume update. A missing result or nonzero `ret` rolls back.
- The result reader is disposed before rollback.
- Any Costume update or commit exception rolls back the preceding Real update and row ensure.
- Pre-insert failures now emit a warning with user, slot and exception details; the existing fallback remains, and the procedure result still decides whether the slot update can proceed.

## 4. Acceptance coverage

Added:
- `tools/tests/r187237_myroom_savecharsetting_transaction_acceptance.js` — 10 source-level assertions for shared connection, runtime engine guards, all three procedures, parameter binding, no-op compatibility and commit/rollback.
- `tools/tests/r187237_myroom_preset_transaction_acceptance.js` — 9 source-level assertions for transaction boundaries and the InnoDB guard.
- `tools/tests/r187237_myroom_preset_roundtrip_acceptance.js` — 10 source-level assertions for the two-half request/save/read/ACK round trip and pre-insert diagnostics.
- `tools/tests/r187237_myroom_savecharsetting_parser_acceptance.js` updated to assert transaction-backed persistence and the effective mode flag.

A separate read-only check against the current GitHub source evaluated **12/12 cross-file invariants** for these changes. The Node test runners have not been executed. This is not a C# compile or DB acceptance.

## 5. Limits / follow-up

- Runtime engine checks prove the directly modified tables are InnoDB at save time. They do not independently prove there are no triggers that write to nontransactional tables; no such trigger evidence was supplied. Before claiming database-wide atomicity beyond these directly written rows, inspect triggers on the affected tables.
- The Costume table's single-row-per-user / character-key semantics remain unchanged and still require a Client behavior decision.
- No stored procedure or table was altered by this work. The Owner's live Navicat changes to the wrist predicate and Costume Mode upsert are assumed to remain applied; this workflow did not connect to the DB.
- No Release build, Node test execution, or live R187237 Client acceptance has been performed. Build remains deferred until the MyRoom source repair set is complete.


## 6. Follow-up hardening after the initial 8m record

Additional commits:
- `83c988177cc5fb07ca993d9048c294bf06eb3c2a` — update the SaveCharSetting parser acceptance test for the shared transaction and effective mode flag.
- `f4e937af6e42877236329be8a87ad0c5324b314b` — add the dedicated SaveCharSetting transaction acceptance file.
- `7fac33ebbe38b253198094dc084dd70dd58a6218` — remove the obsolete nontransactional character-existence helper; the active no-op check now uses the same transaction connection.
- `f235b74af78b45884f7330c061c6dbd88460c757`, `88b767d825a3aaca654f9e8c434e5627a86adcb9`, `b5ffe9d3f0bc67cea1cdab1ed67e2dc7c1bb2d4a` — mark earlier 8h/8i/8l transaction-risk notes as superseded by this report.

The dedicated source-level acceptance checks now cover the effective mode mismatch being folded into the same transaction rather than written in a second call. The old separate-connection existence helper is no longer present in the active source.


## 7. Preset slot creation correction — supersedes the row-ensure description above

The initial 8m preset implementation described an unconditional slot-row ensure. That was later found to bypass the live stored procedure's missing-nonzero-slot rejection: the procedure returns `ret=1` when a nonzero slot row does not already exist, while the C# pre-insert manufactured that row first. Commit `2740405bc4a07cc9671789c033a53ca91b0a21e7` removes the pre-insert. The transaction now preserves the existing title when present, calls the live procedure, and rolls back on nonzero `ret`; Slot 0 creation remains inside the stored procedure. See Task14.8o for the evidence and correction. The shared transaction and InnoDB guard remain active.
