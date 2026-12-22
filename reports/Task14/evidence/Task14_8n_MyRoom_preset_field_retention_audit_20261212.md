# Task 14.8n — R187237 MyRoom preset field-retention boundary

Date: 2026-12-12
Branch: `work/r187237-room-inner-opcode-compat`
Scope: read-only trace of the preset request fields through in-memory model, SQL writes, DB row mapping, and Set/Get ACK serialization. No source or DB schema was changed. No build, Node runner, or live Client test was performed.

## 1. Confirmed source path

`Handle_SetSlotItemSetting` reads each avatar half as:
- 15 wear words;
- 7 game-accessory words;
- 1 EF word;
- configured dye pad.

It then carries the Real and optional Costume halves in `AvatarInfo`. The immediate Set ACK serializes both halves, including the 7 accessory words and EF word.

The persistent path is narrower:
- `MyRoomSetSlotItemSetting` passes character + wear-slot fields to `usp_myRoomSetSlotItemSetting`;
- the direct Costume UPDATE writes `fdCosCharacter`, `fdCosHead`, `fdCosTopBody`, `fdCosDownBody`, `fdCosFoot`, the AC wear fields, pet, expansion, wrist, booster and tail, plus mode;
- neither write binds the 7 `m_nGameAccArry` values nor `m_nEFItemArry[0]`;
- `MySqlCommandHelper.getResultAvatarInfo` maps only the 15 wear words for both Real and Costume; it does not hydrate game-accessory or EF fields;
- `Myroom_GetSlotInfoOK` still serializes all 7 accessory words and EF, so those fields are zero after a DB reload because the loaded `AvatarInfo` fields were not populated.

## 2. What this proves — and what it does not

This is a source-level field-retention gap **if** R187237 sends meaningful nonzero game-accessory or EF values in either preset half and expects them to survive a save → GetSlotInfo reload.

It does not prove that the Client uses those fields in MyRoom presets. The legacy table/procedure contract currently exposed in this branch contains only the wear-slot fields. Do not add guessed columns, alter the live stored procedure, or change the table schema without the actual `SHOW CREATE TABLE UserMyRoomSlotSettingInfo` and a captured SetSlot request containing nonzero accessory/EF values.

Dye colors remain a separate issue: the packet reserves a dye pad, but this preset persistence path stores no dye-color records. The existing 8i report already marks dye inclusion in presets as unverified.

## 3. No speculative patch

No source patch was made. Silently inventing DB columns or changing the established preset schema would be riskier than preserving the known legacy behavior until the live table definition and Client payload prove the requirement.

## 4. Verification boundary

- Static trace across request parser, DB parameter binding, DB result mapping, and both ACK serializers: complete.
- Actual live table DDL and stored procedure definition: not present in this audit.
- Captured nonzero accessory/EF preset payload: not present.
- Node acceptance runner, Release build, and live R187237 Client test: not run.
- Build remains deferred until the MyRoom source repair set is complete.
