# Task 14.8q — Live MyRoom DB schema and trigger evidence

Date: 2026-12-12
Branch: `work/r187237-room-inner-opcode-compat`
Evidence source: Owner-provided Navicat query output uploaded on 2026-12-12 06:44 (conversation file `ข้อความที่วาง (1)(20261212-064400).txt`).
Scope: reconcile live information_schema output with the source trace in Task14.8p. No database or source mutation was performed. No build or live Client test.

## 1. Direct table engines

The supplied output reports all four directly written MyRoom tables as InnoDB:
- `tblAvatarCharacterSetting`
- `UserCostumeCharacterSetting`
- `UserCostumeModeSetting`
- `UserMyRoomSlotSettingInfo`

This supports the existing runtime InnoDB guards for direct writes.

## 2. Trigger result

The supplied UNION query output contains no `TRIGGER` rows for the four tables. Therefore, the query returned no matching triggers in the selected schema at the time it was run. This closes the trigger side-effect uncertainty for those exact tables, subject to the query being run against the same database/schema used by the server.

## 3. Confirmed schema boundary

### `tblAvatarCharacterSetting`
The supplied column list includes character, 14 wear fields, `fdPart` (the existing tail/part field), user and row ID. It does not include the seven Game Accessory fields or EF field.

### `UserCostumeCharacterSetting`
The supplied column list includes character, the legacy wear fields and `fdPart`; it does not include the seven Game Accessory fields or EF field.

### `UserMyRoomSlotSettingInfo`
The supplied column list includes Real wear fields, Costume wear fields, tail fields, slot name/number and Costume Mode. It does not include seven Game Accessory columns for either Real or Costume, nor EF columns for either half.

### `UserCostumeModeSetting`
The supplied column list is only user number and Costume Mode, as expected.

## 4. Source-level identity of the missing values

`AvatarInfo` names the seven Game Accessory values:
1. `m_ghead`
2. `m_gaccHand`
3. `m_gaccFoot`
4. `m_gTopBody`
5. `m_gaccPose`
6. `m_gaccBack`
7. `m_gaccEvent`

The EF value is `m_efHeadBack`.

The struct exposes getters/setters for the seven-element Game Accessory array and one EF element. Equality/inequality compares all 15 wear + 7 Game Accessory + 1 EF values. Request parsing and ACK serialization include those fields. The current SQL parameter/result mappings do not.

## 5. Persistence consequence

With the currently supplied live schema and current procedure contracts, the server cannot durably round-trip the seven Game Accessory values or EF through the MyRoom character-setting or preset tables. They can exist in the in-memory `AvatarInfo` and be echoed in an immediate ACK, but DB reload paths populate only wear values and therefore default the absent fields.

This is now a confirmed source + live-schema gap, not merely a suspected missing parameter binding.

## 6. Remaining prerequisite before a safe migration

Before writing a complete Navicat migration, capture the exact DDL/index definitions for:
- `tblAvatarCharacterSetting`
- `UserCostumeCharacterSetting`
- `UserMyRoomSlotSettingInfo`

Also capture `SHOW CREATE PROCEDURE usp_myRoomSetDefaultCharacter`, because that procedure reloads the default Real/Costume avatar into Account memory and must be updated consistently if the new values are made persistent.

The current evidence query did not return table indexes/primary keys. Do not assume the key shape or generate final ALTER/CREATE statements until those are known.

## 7. Verification boundary

- Live table engines and column lists: supplied by Owner and reviewed.
- Trigger query: no matching rows returned for the four target tables.
- Source field names and parser/serializer inclusion: confirmed in branch source.
- Full table DDL/indexes: outstanding.
- `usp_myRoomSetDefaultCharacter` exact definition: outstanding.
- No DB migration was run.
- No C# source patch was made.
- Node runners, Release build and live Client test: not run; build remains deferred.
