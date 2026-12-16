# Task 14.8l — R187237 MyRoom preset round-trip audit

Date: 2026-12-12  
Branch: `work/r187237-room-inner-opcode-compat`  
Scope: trace SetSlot request -> slot persistence -> slot read -> SetSlot/GetSlot ACK. No DB schema or stored procedure was changed. No build, Node runner execution, or live Client test.

## 1. Round-trip contract traced

The current source path is internally aligned on the dual-avatar representation:

- `MyRoomSlotInfo` stores Real AvatarInfo, Costume AvatarInfo and Costume Mode independently.
- `Handle_SetSlotItemSetting` reads one or two 176-byte halves (15 wear words, 7 accessory words, EF word, configured dye pad) and the optional mode byte.
- `MergeKeepMaxValue` resolves `65535` from the previous saved slot while preserving explicit zero as a clear value.
- `MyRoomSetSlotItemSetting` writes the Real half through `usp_myRoomSetSlotItemSetting`, then writes Costume columns and mode to `UserMyRoomSlotSettingInfo`.
- `MyRoomGetUserSlotInfo` maps the Real aliases, Costume aliases and `costumeMode` into the same three-field model.
- Both `Myroom_SetSlotItemSettingOK` and `Myroom_GetSlotInfoOK` serialize Real half -> Costume half -> mode. Each half writes 15 wear words, 7 accessory words, EF and the configured dye pad. `65535` is normalized to zero in preset ACKs, as expected for persisted slot state.

No field-order or serializer mismatch was established by this source trace, so packet or serializer code was not changed.

## 2. Narrow diagnostics correction

The slot-row pre-insert uses `INSERT IGNORE` to ensure the slot row exists before calling the stored procedure. Its previous catch swallowed every exception without recording why the pre-insert failed.

Commit `8df391057f43c1823a8c436926e134b00ef4404e` preserves the existing fallback behavior but logs the user number, slot number and exception message. This does not change the SQL write or error return behavior; it makes schema mismatch, permissions, connectivity and other failures visible rather than silently hiding them.

## 3. Acceptance coverage

Commit `a4a4958db30da9cdd1ec41b4ee0186adb3816aa9` adds:

`tools/tests/r187237_myroom_preset_roundtrip_acceptance.js`

Commit `b71b058d4cabaa6706e53d0ad316963c5229caed` adds a check for the pre-insert diagnostic, and `04df273981a25b226c5669f70a97e30a870b50a3` corrects the displayed check count.

A separate read-only check against current GitHub source evaluated the 10 acceptance invariants plus test-file summary: **11/11 passed**. The Node test itself has not been executed.

## 4. Confirmed remaining persistence risks

### SaveCharSetting

The handler still calls Real, Costume and Mode procedures through independent `MySqlCommandHelper` instances. Each helper opens its own connection. The writes therefore do not share one transaction. A later procedure failure can leave earlier data committed.

### Preset save

The slot path also spans multiple connections/statements:
1. optional title read;
2. slot-row `INSERT IGNORE`;
3. Real stored-procedure update;
4. Costume + mode UPDATE.

If the Real stored procedure succeeds but the final Costume UPDATE fails, the database can retain a Real-only update. The C# method returns false, but it does not compensate the Real write. The new warning covers only the pre-insert failure; it does not solve atomicity.

Do not add a C# transaction wrapper until the exact live definitions of `usp_myRoomSetSlotItemSetting` and `usp_myRoomGetUserSlotInfo`, the live `UserMyRoomSlotSettingInfo` DDL, and all transitive routines have been reviewed for internal transaction statements, implicit commits, result/error signaling and storage engines. The current evidence set contains query traffic and selected SELECT shapes, but not the complete live CREATE definitions for these preset procedures/table.

## 5. Costume row model remains an explicit behavior gate

The live Costume table definition supplied earlier has one row per user, while the default-character load joins by both user and character. The capture also shows the selected-character query returning the Costume character as the Real character when the Costume row is absent/mismatched, while Costume item fields remain zero. This makes the effective behavior a single Costume outfit associated with one character at a time.

Changing this to a shared Costume outfit or to multiple rows per character would alter data semantics and needs an explicit Client behavior decision. No schema migration or join change is made.

## 6. Verification boundary

- Source round-trip invariants: 11/11 checked read-only.
- Node acceptance runner: not executed.
- Release build: deferred until the MyRoom repair set is complete.
- Live MariaDB procedure/table verification for preset path: incomplete.
- Live R187237 Client acceptance: not performed.


## Transaction status superseded by Task14.8m

Section 4's partial-write risk is now addressed in source by a shared transaction covering the preset row ensure, Real stored-procedure write, and Costume/mode update, with a runtime InnoDB guard. The SaveCharSetting Real/Costume/Mode writes were also consolidated into one transaction. See [Task14.8m](Task14_8m_MyRoom_atomic_save_and_preset_transactions_20261212.md). No DB procedure/table was changed, and no build or live Client test was run.

## Later correction — preset slot entitlement guard

The earlier description of an unconditional slot-row pre-insert is historical and superseded. That pre-insert could manufacture missing nonzero slots before the live procedure checked for their existence. It was removed in commit `2740405bc4a07cc9671789c033a53ca91b0a21e7`; the live procedure now retains its original missing-nonzero-slot `ret=1` rejection. The transaction and Costume/Mode update remain. See Task14.8o.
