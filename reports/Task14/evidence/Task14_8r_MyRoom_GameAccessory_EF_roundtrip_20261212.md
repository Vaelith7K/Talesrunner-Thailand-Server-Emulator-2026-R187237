# Task 14.8-R — MyRoom Game Accessory / EF round-trip repair

**Date:** 2026-12-12  
**Branch:** `work/r187237-room-inner-opcode-compat`  
**Target:** R187237  
**Status:** Source and migration patch committed; no build, DB migration, or live Client test performed.

## Scope

This increment closes the persistence/readback gap for the 7 Game Accessory values and the 1 EF value already present in `TRCommon.AvatarInfo`. It stays within avatar/MyRoom persistence, avatar load paths, and the shared AgentServer↔RoomServer avatar transport required to keep in-room clients synchronized. GuildMatch behavior, Shop, opcode mappings, and MyRoom Stats dispatch were not changed.

## Evidence and root cause

- `AvatarInfo` already contains `m_ghead`, `m_gaccHand`, `m_gaccFoot`, `m_gTopBody`, `m_gaccPose`, `m_gaccBack`, `m_gaccEvent`, and `m_efHeadBack`.
- SaveCharSetting parses all 7 Game Accessory words and the EF word for both Real and Costume halves, and the ACK serializers already emit those fields.
- The live table definitions supplied by the owner have no corresponding columns in `tblAvatarCharacterSetting`, `UserCostumeCharacterSetting`, or `UserMyRoomSlotSettingInfo`.
- The live `usp_myRoomSetCharacterSetting`, `usp_myRoomSetCostumeCharacterSetting`, `usp_myRoomGetCharacterSetting`, `usp_myRoomGetUserSlotInfo`, and `usp_myRoomSetSlotItemSetting` contracts likewise omit those values.
- The shared `MySqlCommandHelper.getResultAvatarInfo` only hydrated Wear fields. The direct login loader in `ItemHandle.LoadCurrentAvatarFromTables` also selected and hydrated Wear only.

## Changes committed

1. `AgentServer/AgentServer.Packet/MyRoomHandle.cs`
   - Adds all 8 fields to Real and Costume SaveCharSetting stored-procedure parameter binding.
   - Adds all 8 Real fields to preset save procedure parameters.
   - Persists all 8 Costume preset fields in the existing preset transaction.
   - Extends the direct Costume load and empty Real seed/read paths to hydrate the new columns.
   - Keeps existing preset entitlement checks and transaction boundaries.

2. `AgentServer/AgentServer.Database/MySqlCommandHelper.cs`
   - Maps all 8 values for Real and Costume result aliases, so MyRoom character, preset, and default-character reads can round-trip them.

3. `AgentServer/AgentServer.Packet/ItemHandle.cs`
   - Extends the direct `GET_AVATAR` login SELECT and `ReadAvatarRow` mapping for both Real and Costume halves.

4. `AgentServer/AgentServer.Structuring/Account.cs`
   - Adds descriptor lookups for the seven zero-based GACC positions and the EF head/back position, matching the existing Wear CPK lookup behavior. Missing descriptors are logged; this preserves the existing non-blocking lookup behavior.

5. `database/migrations/20261212_01_myroom_avatar_game_accessory_ef.sql`
   - Adds 8 columns to each Real and Costume avatar table.
   - Adds 8 Real and 8 Costume columns to preset storage.
   - Replaces the six affected MyRoom stored procedures together so save, read, preset, and default-character paths agree.
   - Uses explicit column lists for the two legacy insert paths so the additional table columns do not break positional inserts.
   - Matches both Real and Costume stored-procedure argument order to the exact C# parameter binder sequence, including the generated `transEfHeadBack` name.
   - Preserves the SQL_MODE recorded in the owner's live routine definitions when recreating the procedures.
   - Keeps `fdPart` as the legacy `acTail` field. It does not substitute Real `fdACTail` or preset `fdTail` / `fdCosTail`.

6. Acceptance source checks
   - Extends preset round-trip, SaveCharSetting parser, and default-character/login-load checks.
   - Adds serializer checks for login ACK, MyRoom character-setting ACK, and both preset ACKs.
   - Adds `tools/run_r187237_myroom_acceptance.sh` to run the seven MyRoom source-level acceptance scripts together.

7. AgentServer ↔ RoomServer avatar transport
   - Extends the AgentServer update-avatar, initial room-enter, and send-player-info internal payloads with 7 Game Accessory words + 1 EF word for both Real and Costume halves.
   - Updates RoomServer's update-avatar receiver and shared initial enter/create-room parser to consume those fields in the same order, before dye data.
   - Confirms RoomServer's room-update broadcast and new-member `GameRoom_SendPlayerInfo` serializers emit the same 15 Wear + 7 Game Accessory + 1 EF layout.
   - Adds `tools/tests/r187237_myroom_roomserver_avatar_payload_acceptance.js` and includes it in the combined runner.

## Compatibility rules retained

- SaveCharSetting `65535` remains KEEP; zero remains a valid clear.
- Real and Costume change flags still gate their own writes.
- The Costume table remains one row per user.
- Preset nonzero-slot entitlement/existence behavior remains unchanged.
- Costume Mode continues to use the separately corrected upsert routine already applied by the owner.
- MyRoom Stats reset/confirm dispatch remains present and untouched.

## Verification status

- Connector-side source/contract cross-check: **56/56** field-to-column/alias checks passed; the earlier ACK serializer cross-check is **7/7**.
- AgentServer ↔ RoomServer transport sender/receiver symmetry was checked against all five internal paths; connector-side evaluation of the eight assertions in the new test returned **8/8**. The Node test itself has not been executed.
- The migration file and all changed C# files were fetched back from the target branch after commit.
- A temporary GitHub Actions workflow was attempted, but the run failed before exposing any job steps or logs; the workflow was removed to avoid leaving a misleading failing check. The combined runner remains in the repository.
- The six Node acceptance scripts have **not** been executed in this environment.
- No Release build was run, per the owner's instruction to defer build until the MyRoom repair set is complete.
- The SQL migration was committed as a file only; it was **not** executed against the owner's MariaDB database.
- The AgentServer↔RoomServer internal avatar payload has been extended on both ends; deploy AgentServer and RoomServer from the same branch/build together. Mixed old/new server binaries are not compatible for these internal avatar frames.
- No live R187237 Client test was performed.

## Required next verification

After the remaining MyRoom audit is closed, run the combined acceptance script, then a Release build. Review and back up the intended MariaDB schema before executing the migration once. Verify all six `SHOW CREATE PROCEDURE` definitions and the 32 new columns before testing SaveCharSetting, Costume Mode, preset save/load, default-character switch, logout/login, and the MyRoom Stats panel.
