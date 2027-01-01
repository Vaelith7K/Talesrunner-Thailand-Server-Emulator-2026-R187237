# Task 14.8-S — MyRoom Costume character-switch contract audit

**Date:** 2026-12-12  
**Branch:** `work/r187237-room-inner-opcode-compat`  
**Target:** R187237  
**Status:** Source audit and acceptance contract added; no runtime, DB, build, or Client execution.

## Scope

Audited only the MyRoom Costume persistence and selected-character reload path after the Game Accessory / EF round-trip work. No GuildMatch, Shop, opcode, or MyRoom Stats behavior was changed.

## Findings

1. The supplied live schema has a single `UserCostumeCharacterSetting` row per user (primary key `fdUserNum`). The migration preserves that model; it does not convert Costume settings into one row per character.
2. `usp_myRoomSetCostumeCharacterSetting` updates that one row by `fdUserNum` and sets `fdCharacter=transCharacter`. If the row does not exist, it inserts one row for that user.
3. The direct C# Costume loader filters by both `fdUserNum` and `fdCharacter`.
4. `usp_myRoomSetDefaultCharacter` left-joins Costume by both user and character. On a character switch, Costume values are returned only if the single stored Costume row is tagged with the selected Real character. A row tagged for another character does not get applied to the newly selected character.
5. The default-character handler loads both Real and Costume result halves and calls `setAvatarInfoAndSendTCP(... replaceAvatarState: true)`, so stale in-memory values from the previous character are not merged into the newly loaded state.
6. The Character-mode SaveCharSetting path does not force a Costume write when neither Costume mode nor the Costume change flag requests one. This protects the existing Costume row from an unrelated Character-only save.

## Compatibility interpretation

The current behavior is internally consistent with the owner's supplied one-row-per-user schema and the existing character-scoped read paths. It means the Costume row represents one character's Costume state at a time; it is **not** a per-character Costume history. Changing that to retain independent Costume outfits for every character would require a schema/key and stored-procedure design change, not a safe incidental patch to this migration. No such behavior change was made without evidence that the client/database contract expects multi-character Costume persistence.

## Acceptance coverage added

- `tools/tests/r187237_myroom_costume_character_switch_acceptance.js`
  - Checks user-scoped Costume update/insert semantics.
  - Checks the Costume row's character key follows the saved Costume half.
  - Checks both Costume read paths require a matching character.
  - Checks default-character reload replaces both avatar halves.
  - Checks Character-mode saves do not force a Costume write.
- Added the test to `tools/run_r187237_myroom_acceptance.sh`.

These are source-level contract checks only. The Node script has not been executed in this environment.

## Verification still outstanding

- Run the combined MyRoom acceptance runner.
- Perform one Release build after the MyRoom source audit set is complete, as requested.
- Back up the intended MariaDB schema, then execute the migration once and verify the six recreated procedures and added columns.
- Live Client verification must cover Costume save, Character-only save, switching to another owned character, switching back, Costume Mode, presets, logout/login, and MyRoom Stats.
- AgentServer and RoomServer must be deployed from the same build because their internal avatar payload layout was extended together in Task 14.8-R.
