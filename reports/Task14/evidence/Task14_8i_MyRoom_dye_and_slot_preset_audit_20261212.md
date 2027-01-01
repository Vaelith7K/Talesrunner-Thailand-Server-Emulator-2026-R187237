# Task 14.8i — R187237 MyRoom dye-layer and preset audit

Date: 2026-12-12  
Branch: `work/r187237-room-inner-opcode-compat`  
Scope: inspect dye refresh and MyRoom preset save/load after the 8h audit. One narrow Account-memory correction and a source-level acceptance file were committed. No DB procedure, schema, packet opcode, Stats, Shop, GuildMatch, or Room behavior was changed. No build or live Client test.

## 1. Dye lookup defect found

The dye dictionary contract is explicitly type-keyed:

- `DyeingHandle.GetUserItemDyeingInfo` loads rows into `DyedItemList[fdType][fdItemDescNum]`.
- `Handle_ItemDyeing` receives the dye type byte from the Client and looks up `DyedItemList[type][itemDescNum]`.
- `Account.FillAvatarDyeingFromWear` resolves the item description number separately for Real and Costume, but previously derived one type key from the Real character and reused it for both layers.

That is incorrect when the Real and Costume halves use character IDs from different gender/type groups: Costume items are then looked up under the Real character's dye type, so an existing Costume dye row can be missed or the wrong type's row can be selected.

## 2. Source correction committed

Commit `b5539924ffd983bf7b5ba3ce9930304947007bd3`:

- Added `GetAvatarDyeType(ushort character)`.
- Resolve Real dye type from `m_realAvatarInfo.m_character`.
- Resolve Costume dye type independently from `m_costumeAvatarInfo.m_character`.
- Real slots use only `realDyeType`; Costume slots use only `costumeDyeType`.
- Preserved the existing mapping: male = 1, female = 2, unknown = 0.
- Preserved the existing item-description-number resolution and slot indexing.

The correction is confined to dye lookup during Account memory refresh. It does not change the database dye rows or Client packet layout.

## 3. Acceptance source added

Commit `b98d6df228752abdbbfe191f3fe53a2accb41d6a` adds:

`tools/tests/r187237_myroom_dye_layer_type_acceptance.js`

The test asserts that:
- Real and Costume character IDs are resolved independently;
- each half looks up dye data using its own type;
- the old shared key is not used;
- the gender/type mapping remains unchanged;
- DB loading and Client dye operations continue using the same `fdType` dictionary contract.

A separate read-only check against the current GitHub source evaluated these eight source invariants plus the test-file presence: **9/9 passed**. This is not execution of the Node test runner.

## 4. MyRoom preset/slot path reviewed

Current source path:

- `Handle_SetSlotItemSetting` reads the Real half, optionally the Costume half, optional Costume Mode, slot number and slot name.
- The dual-half threshold is based on two 176-byte avatar halves plus the trailing control/name minimum.
- `ReadAvatarHalf` reads 15 wear words, 7 accessory words, 1 EF word, then skips the configured dye pad.
- Existing slot values are merged only for `65535` keep markers; explicit zero values remain available to clear slots.
- `MyRoomSetSlotItemSetting` calls the existing Real slot procedure, then updates the Costume columns and mode in `UserMyRoomSlotSettingInfo`.
- `MyRoomGetUserSlotInfo` reads Real aliases, Costume aliases and `costumeMode`; both SetSlot ACK and GetSlotInfo ACK serialize the two 0xB0 halves plus mode.

No preset packet edit was made because the current branch source alone does not prove a mismatch with the R187237 Client. The slot write is also multi-step (Real stored procedure followed by a separate Costume/mode UPDATE), so a later failure can leave a partial preset row. That is a confirmed architectural risk, not a reproduced live defect.

The preset serializer pads each avatar half with the configured dye-pad bytes; the slot persistence code writes avatar item IDs and Costume Mode, not dye color records. Whether dye colors are intentionally excluded from preset slots remains a Client-behavior question and is not changed here.

## 5. Remaining MyRoom gates

1. The SaveCharSetting three-procedure write remains non-atomic because each `MySqlCommandHelper` opens its own connection. A transaction repair needs a reviewed shared-connection contract for the live Real, Costume and Mode procedures.
2. The preset Real/Costume/mode writes are also separate operations; transaction handling needs review before changing the DB boundary.
3. Validate whether the Client expects dye color state to be part of preset save/apply, rather than inferring that from the zero-filled dye pad.
4. No Release build, Node test runner execution, or live Client acceptance is claimed. Continue to defer the build until the MyRoom repair set is complete, as instructed.


## Preset transaction status superseded by Task14.8m

The multi-step preset partial-write risk recorded in section 4 was subsequently addressed in source: title lookup, row ensure, Real stored-procedure update, and Costume/mode update now share one transaction, guarded by a runtime InnoDB check. See [Task14.8m](Task14_8m_MyRoom_atomic_save_and_preset_transactions_20261212.md). The DB was not contacted and no build/live test was run.