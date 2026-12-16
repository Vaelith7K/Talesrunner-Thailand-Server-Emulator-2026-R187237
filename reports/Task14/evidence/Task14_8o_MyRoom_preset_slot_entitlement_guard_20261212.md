# Task 14.8o — R187237 MyRoom preset slot entitlement guard

Date: 2026-12-12
Branch: `work/r187237-room-inner-opcode-compat`
Scope: correct the preset save pre-insert so it cannot manufacture unavailable nonzero slot rows. The shared transaction, Real stored procedure, Costume update, mode persistence and InnoDB guard remain in place. No DB schema or stored procedure was changed. No build, Node runner, DB connection or live Client test was performed.

## 1. Evidence and defect

The Owner-provided live `usp_myRoomSetSlotItemSetting` contract is:
- Slot 0 may be inserted by the procedure when it does not exist.
- A missing nonzero slot returns `ret=1`.
- Existing nonzero slots are updated.
- The procedure returns `ret=0` for success and `ret=1` when the requested nonzero slot row is missing.

The current C# transaction path had added an unconditional `INSERT IGNORE INTO UserMyRoomSlotSettingInfo` before calling that procedure. This created a row for any requested slot number in the accepted range, causing the procedure to see a row that had not existed before. That bypassed the original nonzero-slot existence/ownership gate.

## 2. Source correction

Commit `2740405bc4a07cc9671789c033a53ca91b0a21e7`:
- Removed the unconditional slot-row `INSERT IGNORE`.
- Kept the title-preservation SELECT inside the transaction.
- Kept the Real stored-procedure call attached to the same connection and transaction.
- Kept the nonzero `ret` / missing-result rollback path.
- Kept the Costume + Mode update in the same transaction.
- Slot 0 creation remains the responsibility of the live stored procedure, matching its original contract.
- Missing nonzero slots now remain missing and are rejected by the stored procedure rather than being manufactured by C#.

## 3. Acceptance coverage

Commit `25c2ea188ed15aa19427691e37be3c94ebba4a1d` updates the preset round-trip source test to assert that the C# save path does not create missing slot rows.

Commit `897139d4d6fb4f34abf4519f51801bd3c94ac707` updates the preset transaction test:
- transaction starts before title lookup and the stored procedure;
- C# does not pre-insert slot rows;
- the procedure's nonzero return still triggers rollback;
- Costume and Mode remain in the same transaction.

These are source-level assertions only. The Node runners have not been executed.

## 4. Verification boundary

- Current source correction: committed.
- Stored procedure contract: based on the Owner-provided live definition in the conversation; no new DB query was made.
- Actual MariaDB behavior: not tested in this turn.
- Release build: deferred until the MyRoom repair set is complete.
- Live R187237 Client test: not performed.

## 5. Related known boundary

The preset persistence field-retention audit is documented separately in `Task14_8n_MyRoom_preset_field_retention_audit_20261212.md`: the current legacy slot schema/source maps the 15 wear fields and mode, but does not persist the 7 game-accessory words or EF word from each 0xB0 wire half. Whether the Client expects those values to persist requires a captured nonzero payload and the actual live table DDL; no speculative schema change was made.
