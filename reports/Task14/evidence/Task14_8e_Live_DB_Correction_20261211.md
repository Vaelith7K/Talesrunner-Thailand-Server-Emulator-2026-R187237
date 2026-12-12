# Task 14.8-E — Live MyRoom procedure correction (2026-12-11)

## Authority and scope

This note records the Owner-provided live MariaDB/Navicat `SHOW CREATE PROCEDURE` evidence from 2026-12-11. It supersedes the costume-clear diagnosis in the older Task14.8-E starter-schema report and the proposed SQL replacement file. The live procedure text is authoritative for the Owner's database; the repository's starter SQL is not.

No database connection was opened and no stored procedure was changed by this commit.

## Corrected findings

### 1. The wrist predicate typo is in the REAL Avatar procedure

The Owner-provided live `usp_myRoomSetCharacterSetting` body contains:

```sql
WHEN transAcWrist > 20000
 AND transExpansion < 30000
 AND transAcWrist <> 65535
THEN transAcWrist
```

The upper-bound comparison incorrectly references `transExpansion`. The predicate must compare the wrist parameter with its own upper bound:

```sql
WHEN transAcWrist > 20000
 AND transAcWrist < 30000
 AND transAcWrist <> 65535
THEN transAcWrist
```

The C# call site already binds the values separately and correctly:
- `transExpansion` receives `m_realAvatarInfo.m_expansion`.
- `transAcWrist` receives `m_realAvatarInfo.m_acWrist`.
- The Costume call site likewise binds the two Costume fields separately.

This is a database routine typo, not an opcode mapping or C# parameter-order defect.

### 2. The live Costume procedure already accepts zero as an unequip

The Owner-provided live `usp_myRoomSetCostumeCharacterSetting` uses per-field predicates of this form:

```sql
IF transAcWrist > 20000
   AND transAcWrist < 30000
   AND transAcWrist <> 65535
THEN SET costumeAcWrist = transAcWrist;
ELSEIF acWrist <> 65535
THEN SET costumeAcWrist = acWrist;
END IF;
```

The same live-procedure pattern uses the ordinary input value whenever it is not `65535`. Therefore `0` is assigned and clears the Costume slot; `65535` preserves the existing value through the procedure's NULL/IFNULL update behavior.

The live procedure updates `UserCostumeCharacterSetting` by `fdUserNum` and sets `fdCharacter = transCharacter`. The Owner confirmed this is the deployed procedure. The live procedure list does not contain `usp_myRoomGetCostumeCharacterSetting`; do not create or call one.

### 3. Older starter-schema repair proposal is not applicable to the live DB

The older `Task14_8e_costume_clear_repair.sql` was generated from `tr_game_db_starter_20261012.sql` and proposed removing 14 `AND <bare> <> 0` predicates from the Costume procedure. That premise conflicts with the Owner-provided live Costume definition, whose fallback accepts zero and whose transform predicates exclude only the `65535` keep marker.

Consequently:
- Do NOT apply `Task14_8e_costume_clear_repair.sql` to the Owner's live database.
- Do NOT alter the Costume procedure based on the starter-schema `<> 0` diagnosis.
- Treat the historical report's claims that the live Costume procedure rejects zero as superseded.
- The remaining confirmed database defect is the single `transAcWrist` upper-bound typo in the REAL Avatar procedure.

## Safe next action

The Owner supplied the complete live `SHOW CREATE PROCEDURE usp_myRoomSetCharacterSetting` output on 2026-12-12, including DEFINER, parameter signature, `NO SQL`, and the full body. A lossless replacement script has now been committed at `reports/Task14/evidence/Task14_8f_fix_real_avatar_wrist_predicate.sql`.

The replacement preserves the supplied parameter order, DEFINER, `NO SQL` characteristic, body logic, and reported creation `sql_mode` / client character metadata; it changes only the incorrect upper-bound identifier from `transExpansion` to `transAcWrist`. The target database must have the reported `utf8mb4_general_ci` default collation. Review the exact script before applying it. The script drops and recreates the procedure; therefore execute it only during an approved maintenance window and only after confirming the target database. After execution, capture a fresh `SHOW CREATE PROCEDURE` and perform a controlled Wrist-transform save/reload test.

## Source-side review

The R187237 C# save call sites pass the Real and Costume `transExpansion` and `transAcWrist` parameters to their matching procedure parameter names. No C# source change is justified by this SQL typo. The earlier SaveCharSetting parser correction remains separate and does not modify stored procedures.

## Status

- Real Avatar wrist predicate: CONFIRMED live SQL typo; exact replacement committed; awaiting Owner approval to apply to live DB.
- Costume zero-clear: already supported by the Owner-provided live procedure; no repair required.
- Starter-schema costume repair SQL: SUPERSEDED for the live DB; do not execute.
- Exact migration committed: `Task14_8f_fix_real_avatar_wrist_predicate.sql` (latest commit `5e4776b9e85d7116c339f77bc645bb0969dd5447`).
- Owner reports manually correcting the live procedure directly in Navicat on 2026-12-12; no migration script should be run again unless the live definition proves the edit was not applied.
- Post-edit `SHOW CREATE PROCEDURE` has not yet been supplied, so the live correction is owner-reported but not independently verified from the resulting DB definition.
- Database mutation by this workflow: NOT PERFORMED; no DB connection is available here.
- Release build / live Client test: NOT PERFORMED.


### 4. Costume Mode persistence procedure — no-op UPDATE can trigger duplicate INSERT

The Owner supplied the live definition of `usp_myRoomSetCostumeModeSetting` on 2026-12-12:

```sql
UPDATE UserCostumeModeSetting
SET fdCostumeMode = costumeMode
WHERE fdUserNum = usernum;

IF ROW_COUNT() <= 0 THEN
    INSERT UserCostumeModeSetting VALUES (usernum, costumeMode);
END IF;
```

MariaDB/MySQL reports zero changed rows when the matching row already contains the requested value. In that case the procedure attempts INSERT even though the user's row exists. If the table has a unique key for the user row, this raises a duplicate-key error. The mode value is already persisted in the no-op case, but the current C# caller previously treated the exception as a failed mode save and could revert the in-memory mode.

A narrow C# compatibility fix is committed:
- `MyRoomHandle.MyRoomSetCharacterSetting` treats a duplicate-key exception from this specific mode procedure as success, matching the already-persisted no-op case.
- Acceptance test now checks this handling.
- Commits: `6697fb7b129ab2a8279ef1fb8edc66296e62ece2` and `af7ac0537712da0cb73a0acc750c08a43bd98b18`.

This is a defensive caller-side workaround, not a replacement for a database-level upsert. The exact table key definition has not yet been supplied, so the live procedure should not be rewritten blindly. Obtain `SHOW CREATE TABLE UserCostumeModeSetting;` before preparing a lossless DB correction. Preferred DB design, if the table has a unique key on `fdUserNum`, is a single `INSERT ... ON DUPLICATE KEY UPDATE fdCostumeMode = VALUES(fdCostumeMode)` operation.

No database mutation or Release build was performed by this workflow.


### 5. Costume Mode table key confirmed

The Owner supplied the live `SHOW CREATE TABLE UserCostumeModeSetting` output on 2026-12-12:
- `fdUserNum INT NOT NULL` is the PRIMARY KEY.
- `fdCostumeMode TINYINT(1) NOT NULL DEFAULT 0`.
- InnoDB, utf8mb4 / utf8mb4_general_ci.

This confirms the duplicate-key path described above: the row is unique per user. The database-level correction can safely use the primary key:
```sql
INSERT INTO UserCostumeModeSetting (fdUserNum, fdCostumeMode)
VALUES (usernum, costumeMode)
ON DUPLICATE KEY UPDATE fdCostumeMode = VALUES(fdCostumeMode);
```
This atomically inserts a missing user row or updates the existing row, including no-op same-value requests, without using `ROW_COUNT()` to infer row existence. It preserves the one-row-per-user schema and does not touch Costume Avatar equipment data.

No DB change has been made by the repository workflow. The previously committed C# duplicate-key handling remains defensive until the procedure is updated in the live database.

### 6. Costume Mode upsert applied by Owner (2026-12-12)

The Owner reports that the replacement procedure using the confirmed `fdUserNum` primary key and `INSERT ... ON DUPLICATE KEY UPDATE` was executed successfully in Navicat on 2026-12-12.

Operational interpretation:
- The live procedure is now reported as using the atomic upsert path; repeated saves of the same mode no longer depend on `ROW_COUNT()` to distinguish a missing row from an unchanged existing row.
- No second SQL migration should be run unless a fresh `SHOW CREATE PROCEDURE usp_myRoomSetCostumeModeSetting` shows that the replacement did not persist.
- The narrow C# duplicate-key catch remains as a defensive compatibility fallback for an older or not-yet-updated database. It is no longer the primary correction.
- This report records Owner-reported execution; the resulting live procedure definition has not been independently queried by this workflow.
- No Release build or live Client acceptance test has been performed.

### 7. SaveCharSetting change-flag audit — resolved 2026-12-12

The earlier source-only note correctly observed that the handler read but discarded the three Client change bytes. The subsequent binary re-audit of the uploaded R187237 `trgame_unpacked.exe` and 13 retained raw request frames established the actual layout and meanings:

- `costumeMode`, `realChanged`, `costumeChanged`, `modeChanged` are four consecutive bytes after the two avatar blocks.
- There is no reserved byte between mode and the three change flags.
- The old handler's extra `reader.Offset++` skipped the Real-change flag and shifted the entire tail by one byte.
- The actual tail order is Real Transform Map -> Costume Transform Map -> Diff Vector.

Corrected in commits:
- `7c206ff8ebd753949ce8b1a30fc5c9fbad8d06b7` — byte alignment, Client change-flag routing, and tail order.
- `d84b11bf46ff4d1d1cfb81e3723d71df65629e0b` — corrected source documentation.
- `245c75c98c93273a7cf0418050826beaf102ca8f` and `2b633b56760a3707f454b090ab286fa65e158c2b` — corrected evidence reports.

The dormant `SanitizeSuitApply` heuristic remains disconnected. The corrected implementation uses the three Client-provided change flags directly; it does not re-enable the old Real-to-Costume routing heuristic.

No Release build or live Client acceptance has yet been performed.
