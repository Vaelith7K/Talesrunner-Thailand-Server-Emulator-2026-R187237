# Task 14.8j — R187237 default-character state replacement

Date: 2026-12-12  
Branch: `work/r187237-room-inner-opcode-compat`  
Scope: targeted correction to default-character in-memory state application. No DB procedure/schema, packet layout, opcode, Stats, Shop, GuildMatch, or general partial-update semantics changed. No build or live Client test.

## 1. Confirmed cause

`Account.setAvatarInfoAndSendTCP` previously always applied `CopyItemPartsUnlessUnset` to both Real and Costume halves. That helper intentionally skips zero values in wear slots 1–4, preserving the destination's prior body items.

That merge rule is appropriate for partial avatar refreshes, but default-character selection is a full load of a different character's stored state. If the selected character's DB row has zero in one of those body slots, applying it as a partial update leaves the previous character's body item in Account memory. The loaded DB state and the in-memory avatar can therefore diverge.

The helper `AdvancedAvatarInfo.EnsureVisibleStarterClothes` does not refill body slots: its implementation only calls `SanitizeCostumeOrShowReal`, which disables Costume Mode when the Real character is invalid. It does not justify retaining the previous character's worn items.

## 2. Narrow source correction

Commit `7456725de912d0b759de4aeeba091897d24aae8b` adds optional `replaceAvatarState=false` to `Account.setAvatarInfoAndSendTCP`.

- Default false preserves the exact existing partial-update behavior and both `CopyItemPartsUnlessUnset` calls.
- When true, the method assigns the complete Real `AvatarInfo`, complete Costume `AvatarInfo`, and Costume Mode from the loaded object.
- The existing `mixUserItemAttr()` and `_sendAvatarInfoOK(...)` calls still execute after either path.

Commit `daafc6ecebf8d4d016e344d2290258343ebd67fc` changes only `myRoomSetDefaultCharacter` to pass `replaceAvatarState: true`. Thus the full replacement is limited to default-character selection; other callers keep the old merge semantics.

## 3. Acceptance coverage

Commit `7fa7ed653b59c2bbc2f88ca26c6b4a7360c806d0` adds:

`tools/tests/r187237_myroom_default_character_replace_acceptance.js`

It checks:
1. backward-compatible optional argument;
2. full Real replacement;
3. full Costume replacement;
4. Costume Mode replacement;
5. legacy merge remains available;
6. zero-as-keep remains scoped to the legacy helper;
7. default-character reload opts into replacement;
8. attribute recalculation and normal avatar refresh remain present.

A separate read-only inspection of the current GitHub source checked those eight invariants plus test-file presence: **9/9 passed**. The Node test runner has not been executed, and this is not a C# compile.

## 4. Remaining MyRoom gates

- Costume row character-key semantics remain unresolved: the single account-level row is filtered by character ID during load. Do not auto-copy/re-key it until Client behavior on character switching is confirmed.
- SaveCharSetting's Real/Costume/Mode writes remain separate stored-procedure executions and are not atomic.
- Preset Real/Costume/Mode persistence also has multiple write steps and needs a separate transaction review.
- No Release build or live Client acceptance is claimed. Build remains deferred until the MyRoom source repair set is complete.
