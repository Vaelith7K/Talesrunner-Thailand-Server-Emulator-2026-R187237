# Task 14.8-V — MyRoom Status client wire and result audit

**Date:** 2026-12-12  
**Branch:** `work/r187237-room-inner-opcode-compat`  
**Scope:** MyRoom Status Reset / Confirm only. No Costume, Preset, Equipment, GuildMatch, Shop, AvatarLock, or opcode mapping changes.

## 1. R187237 Client request serializers

Analyzed the existing Library copy of `trgame_unpacked.exe`.

### Reset — serializer VA `0x1406BEA30`

The client writes:
- Outer opcode `0x513` (1299)
- MyRoom protocol `0x0E` (14)
- Character: 16-bit
- Reset type: 32-bit

The AgentServer Reset parser reads the same two fields in the same order. No Reset request-width mismatch is visible in this client build.

### Confirm — serializer VA `0x1406BEC70`

The client writes:
- Outer opcode `0x513` (1299)
- MyRoom protocol `0x11` (17)
- Character: 16-bit
- First value: 32-bit
- Selected Stat Number: 32-bit

When the first value equals `2`, the serializer appends an additional 32-bit field followed by stat-node entries, each containing a 16-bit attribute type and a 32-bit float value.

The current AgentServer parser reads Character, first value, and Selected Stat Number; it passes the second 32-bit value to `usp_UserCharacterStatConfirm`. It does not consume the optional stat-node tail. This is now visible in the diagnostic `trailingBytes` value. Whether the extra client-supplied data is intentionally ignored (because the stored procedure recalculates from `selectedStatNum`) or is required by this R187237 flow is **not yet proven**.

## 2. Concrete source-level false-success risk

`MySqlCommandHelper.HasResult()` returns false when the executed reader has no rows.

Both `UserCharacterStatReset` and `UserCharacterStatConfirm` currently set `flag = true` after the read loop even when the loop returned zero rows:
- Reset then sends a success ACK with default `statNum=0`, `ItemNum=0`, and an empty attribute list; it also sets `User.TR=0`.
- Confirm inserts an empty `UserItemAttrInfo` with `ItemDescNum=0`, recomputes mixed attributes, and sends a success ACK with `ItemNum=0` and an empty attribute list, followed by `eServer_GET_USER_CHARACTER_ATTR_ACK`.

This is a **conditional risk**, not yet the confirmed root cause: the live definitions of `usp_UserCharacterStatReset` and `usp_UserCharacterStatConfirm` and their actual row counts are not present in the available DB export. It is not safe to change zero-row handling until we know whether either procedure can legitimately return no rows for a valid Status action.

## 3. Diagnostics committed

`AgentServer/AgentServer.Packet/MyRoomHandle.cs` now emits ProtocolDebug-only logs:
- `MyRoomStatus RX action=reset`: character, resetType, payload size and trailing bytes.
- `MyRoomStatus RX action=confirm`: character, first value, selectedStatNum, selected parser layout, payload size and trailing bytes.
- `MyRoomStatus DB action=reset`: result row count, itemDescNum, attrCount, statNum and remaining TR.
- `MyRoomStatus DB action=confirm`: result row count, itemDescNum and attrCount.

No packet parsing, stored-procedure parameters, ACK/FAIL behavior, or SQL was changed in this diagnostic increment. Logs only appear when `Conf.ProtocolDebug` is enabled.


## 3. Follow-up source repair: reject empty Status results

After inspecting `AgentServer/AgentServer.Database/MySqlCommandHelper.cs`, confirmed `HasResult()` returns `false` when `reader.HasRows` is false. The previous Reset/Confirm methods nevertheless set `flag = true` after their loops, regardless of whether any result row had been read.

The current branch now requires all of the following before success:
- At least one result row.
- A positive `itemDescNum`.
- At least one returned attribute.

If these conditions are not met:
- Reset sends the established Reset Failed ACK and does not publish an empty preview as success.
- Confirm sends the established Confirm Failed ACK and does not insert an empty `UserItemAttrInfo`, recalculate mixed attributes, or send the success ACKs.
- A warning records the empty/unusable result shape for diagnosis.

No SQL parameters, stored procedure names, result column names, Client packet layouts, or success ACK formats were changed. This is a defensive correction to the existing result contract: a Status operation cannot be reported as successful when it returned no usable Status data. The live Stored Procedure definitions still need review to determine why a given invocation might return no rows.

The acceptance script was extended from 14 to 16 checks to require both guards. Source-level review of the two guard blocks is pending in this report update; the Node test remains unexecuted.

## 4. Acceptance guard

Extended `tools/tests/r187237_myroom_stats_read_path_acceptance.js` to 14 source-level checks. It now also checks the Client serializer references/layout comments, both RX diagnostic paths, DB row-count diagnostics, and the conditional Confirm tail note. The combined MyRoom runner already includes this test.

The initial 14 acceptance conditions were independently evaluated against the fetched branch files and all 14 matched (connector-side source inspection). The two new empty-result guards were then added and source-checked separately. The Node test itself and combined runner have **not** been executed.

## 5. Evidence still needed before a behavioral fix

1. Live `SHOW CREATE PROCEDURE usp_UserCharacterStatReset` and `SHOW CREATE PROCEDURE usp_UserCharacterStatConfirm`.
2. One Reset and one Confirm log sequence with ProtocolDebug enabled, especially `rows`, `statNum`, `firstValue`, `selectedStatNum`, and Confirm `trailingBytes`.
3. If Confirm's first value is 2, compare its trailing byte count with the client serializer's appended count and 6-byte stat-node entries.

Until those facts are known, do not change the DB procedure contract, reject zero-row results, or invent a parser for the optional stat-node data.

## 6. Verification boundary

- Client Reset/Confirm request serializer disassembly: completed.
- AgentServer Status diagnostics: committed; behavior unchanged.
- Source-level acceptance: extended, not executed by Node.
- Live MariaDB procedure definitions/results: unavailable in the retrieved files.
- Release build: deferred until the MyRoom work set is complete.
- Live Client reproduction: not run.


## 7. Live Stored Procedure and table definitions supplied on 2026-12-12

The owner supplied complete `SHOW CREATE PROCEDURE` output for both Status procedures and DDL for:
- `EssenCharacterStat`
- `EssenCharacterStatAttr`
- `tblAvatarItemDescAttr`
- `tblAvatarUserCharacter`

Confirmed contracts and behavior:
- Reset takes `(pUserNum, pcharacter, statType)`; returns `remain`, `statNum`, `itemDescNum`, `AttrType`, and `AttrValue`.
- Confirm takes exactly `(pUserNum, pcharacter, statNum)`; it returns the selected Stat attributes plus the owned character's non-Status attributes (excluding Attr 17,18,19,20).
- The optional Client Stat Node tail is not part of either stored procedure's current parameter contract. Its semantic purpose remains unproven; this patch does not parse or persist it.
- The supplied Confirm procedure updated `tblAvatarUserCharacter.fdStatReset` before returning its SELECT result. If the selected Stat had no rows in `EssenCharacterStatAttr`, the procedure could mutate the saved selection but return no Stat attributes. The C# empty-result guard would then send Failed even though the DB had already changed.
- The old Confirm procedure used `ROW_COUNT() < 1` as a character-existence check after UPDATE. This can incorrectly signal `no character` when the requested value is already stored and the UPDATE changes zero rows.
- `EssenCharacterStat.fdCharacter` provides the available compatibility field; `0` is treated as the shared Stat value because Reset's candidate selection explicitly permits `fdCharacter=0`.

## 8. Confirm consistency migration added

Added `database/migrations/20261212_02_myroom_status_confirm_consistency.sql`.

The replacement Confirm procedure:
1. Preserves the exact three-IN-parameter contract used by AgentServer.
2. Verifies the character template and that the user owns the corresponding character row.
3. Verifies the selected Stat exists and is for the requested character or shared (`fdCharacter=0`).
4. Requires at least one Stat attribute row before changing `fdStatReset`.
5. Performs the update under a transaction with rollback/resignal on SQL exceptions.
6. Does not mistake an unchanged UPDATE for a missing character.
7. Preserves the existing result aliases and UNION of selected Stat attributes with non-Status character attributes.

The migration is committed as a source artifact only. It has **not** been executed against the user's MariaDB. Back up the schema before applying it. Reset's procedure is intentionally unchanged in this increment.

## 9. Updated acceptance coverage and current verification

The Status acceptance test now includes five checks for the Confirm migration: parameter compatibility, character/Stat validation before update, non-empty Stat attributes before update, rollback handling, and preserved result-set aliases/filtering. The test source is now 21 checks total.

- GitHub source changes committed; see branch history.
- Node acceptance test: not executed.
- MariaDB migration: not executed.
- Release build: deferred.
- Live Client test: not run.

This is a targeted DB consistency repair proposal, not proof that the user's live Status symptom is fully resolved. Apply the migration and then capture one valid Confirm and one invalid Confirm to verify the live behavior.


### Validation refinement from Reset's actual candidate predicates

A follow-up comparison against the supplied Reset SQL showed that character compatibility must be conditional on `fdKind`:
- Reset `statType=0` selects `fdKind=0` without a character predicate. Confirm therefore must not reject a kind-0 Stat merely because its `fdCharacter` differs.
- Reset `statType=1` selects `fdKind=1`, allows the requested character or shared `fdCharacter=0`, restricts `fdStatNum < 181`, and excludes the current/initial reserved Stat.
- The Confirm migration was refined to mirror those two candidate paths. It validates kind-0 without a character restriction; kind-1 uses the character/shared rule, the <181 limit, and the reserved-Stat exclusion.

This avoids introducing a false rejection for a valid kind-0 Stat. The source-level acceptance check now asserts both Reset candidate paths.
