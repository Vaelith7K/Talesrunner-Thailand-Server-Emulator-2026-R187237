# Task 14.8h — R187237 MyRoom load/default/Stats source audit

Date: 2026-12-12  
Branch: `work/r187237-room-inner-opcode-compat`  
Scope: read-only source audit after the SaveCharSetting parser correction. No code, DB procedure, opcode, GuildMatch, or Shop behavior changed. No build or live Client test.

## 1. MyRoom Get Character Setting

Active path in `AgentServer/AgentServer.Packet/MyRoomHandle.cs`:

1. `Handle_MyRoomGetCharacterSetting` reads one LE16 `characterKind`.
2. `myRoomGetCharacterSetting` calls `usp_myRoomGetCharacterSetting(usernum, characterKind)`.
3. The result is read through `MySqlCommandHelper.getResultAvatarInfo(ref avatarInfo)` using the Real aliases (`character`, `head`, `topBody`, etc.).
4. `MyRoom_GetCharacterSetting_ACK` writes one avatar half: 15 wear words + 7 accessory words + 1 EF word + the configured 130-byte dye pad. That is 176 bytes / `0xB0`.

The one-half ACK is internally consistent with the current handler and serializer; it is not evidence of a missing Costume half. The separate default-character reload path explicitly reads both Real and Costume aliases. No change is justified without a Client capture proving this request expects two halves.

The helper's empty-body fallback (`TrySeedEmptyCharacterSetting`) creates only a zeroed Real setting row after confirming the character is unlocked. It does not seed a starter suit and does not alter the Costume row.

## 2. Save Default Character

Active path:

1. `Handle_SaveDefaultCharacter` reads a LE16 character ID.
2. A nonzero ID is checked by `UserOwnsCharacter`; an unowned ID is refused without changing the selected character.
3. `myRoomSetDefaultCharacter` calls `usp_myRoomSetDefaultCharacter(usernum, pcharacter)`.
4. The result reader maps both Real and Costume aliases through `getResultAvatarInfo`, then reads `costumeMode`.
5. If the Costume character alias is zero while Real is nonzero, the in-memory Costume character is aligned to Real.
6. The currently active in-memory Costume Mode is retained before `setAvatarInfoAndSendTCP`; this is intentional because the preceding SaveCharSetting toggle can already have updated memory and the DB reload result may be stale relative to that just-applied transition.
7. On success, the handler sends the existing SaveDefault ACK and refreshes attributes.

The retained DB capture contains the corresponding two-layer SELECT shape: Real aliases, Costume aliases, `costumeMode`, a user-scoped join to `UserCostumeCharacterSetting`, and a user-scoped join to `UserCostumeModeSetting`. The source alias names match `getResultAvatarInfo`. No serializer or alias mismatch was found in this path.

A zero character ID currently receives the existing success ACK and returns without a DB write. This behavior is left unchanged because the protocol meaning of zero is not established by the available Client evidence.


### Costume row character-key caveat

The retained DB query capture shows the default-character load joining `UserCostumeCharacterSetting` on both `fdUserNum` and `fdCharacter`, while the live table definition previously supplied by the Owner has a primary key on `fdUserNum` alone. The Costume row is therefore a single account-level row tagged with one character ID. When its `fdCharacter` does not equal the selected Real character, the join produces NULL Costume columns and the query's `IFNULL(...,0)` expressions return an empty Costume half.

This is a confirmed data-model constraint and a possible explanation for Costume state appearing empty after changing the selected character. It is not changed here: the Client's intended semantics for the single shared Costume row are not established, and automatically copying or re-keying the row on character selection could overwrite the user's only saved Costume outfit. Keep this as a MyRoom behavior gate until a controlled Client test confirms what should happen when switching away from and back to a different character.


### Default-avatar zero-slot overlay caveat

The current `Account.setAvatarInfoAndSendTCP` path applies the default-character query result through `CopyItemPartsUnlessUnset`. That helper skips `0` for body wear slots 1–4, while applying zero for the other wear/accessory/EF slots. Consequently, when a newly selected character's DB row has zero in one of those four body slots, the in-memory slot is not cleared by this overlay and may retain the previously worn body's item.

This is confirmed source behavior, but the intended meaning of zero at this particular default-avatar handoff is not established. It may be a legacy fallback intended to preserve starter clothes. Do not change it by globally altering `CopyItemPartsUnlessUnset`; first verify a character-switch case where the destination DB row has an empty body slot and compare the expected Client appearance.

## 3. Character Stats Reset / Confirm

The current source path remains intact:

- Reset reads character (LE16) and reset selector/count (LE32).
- If the selector requests the paid reset path, the existing item purchase check runs first.
- `UserCharacterStatReset` calls `usp_UserCharacterStatReset`, reads the returned remaining balance, stat count and attributes, updates `User.TR`, and sends the reset preview ACK. It does not insert the preview attributes into the active character attributes.
- Confirm reads character (LE16), then the first LE32 and, when present, a second LE32; the second value is passed as selected stat count.
- `UserCharacterStatConfirm` calls `usp_UserCharacterStatConfirm`, replaces the character attributes in memory, recomputes mixed attributes, and sends both the confirm ACK and the existing GET_USER_CHARACTER_ATTR ACK.

No Stats dispatch, persistence call, or ACK path was changed by the SaveCharSetting repair. The paid-reset double-response behavior on purchase failure is preserved as existing behavior; it is not changed without Client evidence.

## 4. Confirmed architectural risk — multi-procedure SaveCharSetting persistence

`MyRoomSetCharacterSetting` executes up to three independent stored-procedure calls in sequence:

1. Real avatar procedure;
2. Costume avatar procedure;
3. Costume Mode procedure.

Each `MySqlCommandHelper` opens its own connection. Therefore these writes are not one atomic transaction. If Real succeeds and Costume or Mode subsequently fails, the database can retain a partial update while the handler reports failure and leaves Account memory unmerged.

This is a real architectural partial-write risk, not a demonstrated cause of the reported MyRoom defect. It is intentionally not patched in this increment: fixing it safely requires a reviewed shared-connection/transaction contract for all three live procedures (including their error/row-count behavior) and verification that none of the procedures performs transaction-control or implicit-commit operations. Do not claim atomicity today.

## 5. Findings and gate

- Get Character Setting: source/serializer shape is internally consistent at one `0xB0` Real half; no evidence for changing the ACK.
- Default Character: Real/Costume/mode result aliases and memory handoff align with the current helper.
- Stats: reset-preview and confirm-persist paths remain present and unchanged.
- Partial-write risk: confirmed; requires a separate transaction-focused repair after the live procedure definitions and transaction behavior are reviewed.
- No build, test runner execution, or live Client acceptance is claimed.

## 6. Next MyRoom work

Continue with the MyRoom preset/slot save-load path and dye state propagation, then decide whether the three-procedure SaveCharSetting write should be consolidated under a shared transaction. Keep Stats, Shop, GuildMatch and opcode mapping unchanged unless a direct dependency is proven.


## Transaction status superseded by Task14.8m

The partial-write risk recorded in section 4 was subsequently addressed in source: SaveCharSetting now uses one connection/transaction across changed Real, Costume and Mode procedures, with runtime InnoDB checks. See [Task14.8m](Task14_8m_MyRoom_atomic_save_and_preset_transactions_20261212.md). The DB was not contacted and no build/live test was run.