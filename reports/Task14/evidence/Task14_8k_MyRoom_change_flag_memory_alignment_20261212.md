# Task 14.8k — R187237 SaveCharSetting DB/memory change-flag alignment

Date: 2026-12-12  
Branch: `work/r187237-room-inner-opcode-compat`  
Scope: align Account-memory updates with the Client's per-layer flags already used for DB writes. No packet layout, opcode, DB procedure/schema, Stats, Shop, GuildMatch, or unrelated MyRoom behavior changed. No build or live Client test.

## 1. Defect found

After a successful `SaveCharSetting`, the handler called `MergeWireKeepMaxIntoAccount` with the entire two-half Client payload. That helper overlaid every non-`65535` Real and Costume field into Account memory, regardless of `realChanged` and `costumeChanged`.

The stored-procedure path already gated writes independently:
- `bChangeRealAvatar` gates `usp_myRoomSetCharacterSetting`;
- `bChangeCostumeAvatar` gates `usp_myRoomSetCostumeCharacterSetting`;
- `bChangeAvatarMode` gates `usp_myRoomSetCostumeModeSetting`.

Therefore an unchanged wire half could still overwrite Account memory even though its matching DB row was deliberately not written. If that unchanged half carried stale values, the next room update could display a state that the database would not return on reload.

## 2. Narrow correction committed

Commit `1593209c598afc1896d777e931e1352c06b7daf7`:

- The handler now passes `bChangeRealAvatar` and `bChangeCostumeAvatar` into `MergeWireKeepMaxIntoAccount`.
- Real wear/accessory/EF overlay executes only when `applyReal` is true.
- Costume wear/accessory/EF overlay executes only when `applyCostume` is true.
- The effective Costume Mode value is still copied after the existing defensive mode persistence fallback. If that fallback fails, the handler has already restored the previous mode before calling the merge.

This makes Account-memory updates use the same per-layer decision as DB persistence. It does not alter the meaning of `65535` or zero within a changed half.

## 3. Acceptance coverage

Commit `76d79c85dbf9f4fe2317fe0e4b5c93de41b8ba59` extends:

`tools/tests/r187237_myroom_savecharsetting_parser_acceptance.js`

New checks assert:
- the handler passes both Client change flags to the memory merge;
- the merge helper accepts both flags;
- Real and Costume overlays are independently conditional;
- mode is applied after the existing fallback path.

A separate read-only inspection of current GitHub source evaluated eight relevant invariants: **8/8 passed**. The Node runner has not been executed; no C# build or Client test is claimed.

## 4. MyRoom status after this increment

- SaveCharSetting packet byte alignment and tail order: corrected from R187237 Client disassembly and retained-frame checks in 8f/8g.
- Real/Costume DB write gating: uses Client change flags.
- Real/Costume Account-memory write gating: now uses the same flags.
- Dye lookup: Real and Costume resolve their own character type (8i).
- Default-character selection: now uses a full-state replacement mode so zero body slots from the selected character do not retain the previous character's body items (8j).
- Stats reset/confirm handlers remain unchanged.
- Remaining gates: single-row Costume character-key semantics; atomicity of SaveCharSetting and Preset writes; actual Node runner, Release build, and live Client acceptance.

## 5. Transaction boundary remains intentionally unchanged

The Real, Costume and Costume Mode stored procedures are invoked through separate `MySqlCommandHelper` instances, each opening its own connection. A later failure can leave an earlier write committed. Do not claim transaction atomicity or introduce a transaction wrapper until the exact live definitions and all called routines are inspected for transaction control, implicit commits, and error signaling. This requires the live procedure definitions, not the starter SQL dump alone.


## Transaction status superseded by Task14.8m

The partial-write risk in section 5 is now addressed in source: changed Real, Costume and Mode procedures are invoked on one connection/transaction, with runtime InnoDB checks and one commit/rollback boundary. The defensive mode mismatch is folded into that same transaction. See [Task14.8m](Task14_8m_MyRoom_atomic_save_and_preset_transactions_20261212.md). No live DB mutation, Release build, or Client test was performed.
