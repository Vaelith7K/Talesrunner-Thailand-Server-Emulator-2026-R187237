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

## 4. Acceptance guard

Extended `tools/tests/r187237_myroom_stats_read_path_acceptance.js` to 14 source-level checks. It now also checks the Client serializer references/layout comments, both RX diagnostic paths, DB row-count diagnostics, and the conditional Confirm tail note. The combined MyRoom runner already includes this test.

The 14 acceptance conditions were independently evaluated against the fetched branch files and all 14 matched (connector-side source inspection). The Node test itself and combined runner have **not** been executed.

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
