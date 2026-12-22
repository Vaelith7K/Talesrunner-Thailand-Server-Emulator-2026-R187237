# Task 14.8p — R187237 MyRoom accessory / EF persistence audit

Date: 2026-12-12
Branch: `work/r187237-room-inner-opcode-compat`
Scope: trace the seven Game Accessory fields and the single EF field across SaveCharSetting and preset save/read/ACK. Source-only audit; no DB schema, stored procedure, packet layout, or runtime behavior was changed. No build or live Client test.

## 1. Wire/model contract

The R187237 MyRoom request parser reads each avatar half as:
- 15 wear words;
- 7 Game Accessory words (`m_nGameAccArry`);
- 1 EF word (`m_nEFItemArry[0]`);
- configured dye pad.

`AvatarInfo` has explicit in-memory fields and Get/Set methods for all 7 accessory entries and EF. Both SetSlot and GetSlot ACK serializers also emit all 15 wear + 7 accessory + EF words for each half.

Therefore, the accessory/EF fields are real packet/model fields, not parser padding.

## 2. SaveCharSetting persistence gap

The active SaveCharSetting path reads both Real and Costume accessory/EF fields and overlays them into Account memory after successful persistence. However:
- `AddMyRoomAvatarParameters` binds only the 14 named wear/equipment fields (head, body, foot, AC wear, pet, expansion, wrist, booster, tail); it binds none of the seven Game Accessory fields or EF.
- The same helper is used for both Real and Costume stored-procedure calls.
- `MySqlCommandHelper.getResultAvatarInfo` maps only character + the 14 persisted wear fields for both Real and Costume. It does not populate the 7 Game Accessory values or EF.
- `MyRoom_GetCharacterSetting_ACK` serializes Game Accessory and EF from AvatarInfo, so those values will be default/zero after a DB load unless another path hydrates them.

This proves that the current C# stored-procedure parameter/result contract does not persist or load these fields. It does not prove the live DB schema has no such columns; the live DDL and CREATE PROCEDURE definitions were not available in this audit.

## 3. Preset persistence gap

The preset path has the same shape:
- `Handle_SetSlotItemSetting` reads both halves including seven accessory values and EF.
- The Real stored-procedure call binds only wear fields.
- The direct Costume UPDATE writes only Costume character + wear fields + mode.
- `MyRoomGetUserSlotInfo` maps only the wear aliases through `getResultAvatarInfo`.
- Both preset ACK serializers emit accessory and EF values, but the DB read path does not hydrate them.

Consequently, a save → GetSlotInfo reload cannot round-trip nonzero accessory/EF values with the current source mappings.

## 4. Why no speculative schema patch was made

The repository does not contain the live `SHOW CREATE TABLE UserMyRoomSlotSettingInfo` or the exact live CREATE definitions for the relevant MyRoom procedures. It is not safe to invent column names, alter legacy stored procedures, or add columns without first seeing the live schema. It is also not yet established whether R187237 uses these fields as persistent MyRoom equipment or sends them as transient/derived state.

No C# or SQL patch was made. The next evidence needed is the live table column list + triggers and the current definitions for:
- `usp_myRoomSetSlotItemSetting`
- `usp_myRoomGetUserSlotInfo`
- `usp_myRoomSetCharacterSetting`
- `usp_myRoomSetCostumeCharacterSetting`
- `usp_myRoomGetCharacterSetting`

## 5. Trigger and engine audit still outstanding

The source currently checks the direct table engine for transaction-sensitive writes, but it does not inspect trigger side effects. The live triggers on the four affected tables have not been supplied:
- `tblAvatarCharacterSetting`
- `UserCostumeCharacterSetting`
- `UserCostumeModeSetting`
- `UserMyRoomSlotSettingInfo`

The compact Navicat query in the handoff returns all columns (including type/default), engines, and trigger definitions for these tables in one result set. Until its output is reviewed, no database-wide atomicity claim should be made beyond the directly written rows.

## 6. Verification boundary

- Source trace: completed for parser, AvatarInfo, stored-procedure parameter binding, DB result mapping, preset direct UPDATE, and ACK serializers.
- Live DB DDL / trigger output: not available.
- Captured nonzero accessory/EF request values: not available.
- Node test runners: not executed.
- Release build: deferred until the MyRoom source repair set is complete.
- Live R187237 Client acceptance: not performed.
