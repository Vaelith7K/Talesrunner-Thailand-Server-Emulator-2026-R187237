# Task 14.8f — R187237 SaveCharSetting Client Disassembly

Status: confirmed from the uploaded `trgame_unpacked.exe`; server parser correction committed separately.

## Binary identity

- File: `trgame_unpacked.exe`
- Size: 49,935,360 bytes
- SHA-256: `caa4328d361ede1756525f198a17c5834a78d0f9ae6354213b96580fc1f95922`
- Format: PE32+ x86-64
- Main serializer: `requestSaveCharacterSetting`, VA `0x1406BD7F0`
- Diff-vector builder: VA `0x14070E420`

## Confirmed tail serialization order

After the fixed Real/Costume avatar blocks, the serializer writes the mode/change bytes and then these three independent sections in this exact order:

1. **Real Transform Map**
   - LE32 entry count.
   - Each entry is 4 bytes: `slot:u16, transformKind:u16`.
   - The map is built from the Real avatar slots.
   - Count write: `0x1406BDF5C–0x1406BDF64`.
   - Entry writes begin at `0x1406BDF81`.

2. **Avatar Diff Vector**
   - LE32 record count.
   - Each record is exactly 8 bytes: `flags:u16, character:u16, slot:u16, itemKind:u16`.
   - Count is calculated as `(end - begin) / 8` at `0x1406BE169–0x1406BE197`.
   - Records are copied as 8-byte values at `0x1406BE1B0–0x1406BE1D6`.
   - Builder `0x14070E420` constructs records with flags `0`, `1`, `0x0100`, or `0x0101`; slots iterate from 1 through 14.
   - The vector is a separate change-diff section. It is not either transform map.

3. **Costume Transform Map**
   - LE32 entry count.
   - Each entry is 4 bytes: `slot:u16, transformKind:u16`.
   - The map is built from the Costume avatar slots.
   - Count write: `0x1406BE079–0x1406BE081`.
   - Entry writes begin at `0x1406BE0A0`.

The three change/mode flags are emitted before the sections above at:
- `0x1406BDE96–0x1406BDEBF`
- `0x1406BDECC–0x1406BDEF5`
- `0x1406BDF02–0x1406BDF28`

## Parser consequence

The previous server parser consumed:

`Real Map -> Costume Map -> Diff Vector`

That does not match the Client. The corrected parser now consumes:

`Real Map -> Diff Vector -> Costume Map`

The corrected parser still tolerates at most one optional trailing byte because historical captures showed one byte after the serialized tail; the serializer's visible instructions do not explicitly write an additional field after the Costume map. This byte remains a compatibility tolerance, not a confirmed SaveCharSetting field.

## Related avatar slot evidence

- `ITEM_POSITION_ACCNECK` is numeric slot 9.
- `AvatarInfo.m_acNeck` is at byte offset 18 in the packed 15-word wear array, matching slot 9.
- The DB load helper reads the named `acNeck` column into `m_acNeck`.
- `MyRoomSetCharacterSetting` passes `acNeck` and `transAcNeck` to the stored procedure.
- The supplied stored procedure body updates `fdACNeck` from `acNeck` / `transAcNeck`.

These layers agree on necklace slot 9; the confirmed SaveCharSetting tail-order defect could prevent the packet from reaching the persistence path.

## Symbol-item path evidence

- `eFuncItemPosition_SYMBOL_ITEM = 247`.
- Both AgentServer and RoomServer `NetCommonFunc.isUsableItemInRoom` now include position 247.
- `ShopItemTable.onRecvItemDataFromDB` adds usable-in-room items to `getOnOffItemList`.
- Room active-item serialization includes items present in that list when `m_bUsing` is true.
- `CActiveItems.getPropertyCheckSource` can include active functional items in attribute calculation when character binding matches and the item is active.

The code path is present, but the actual user's Symbol item row (position, character binding, count, expiry, attributes) is not available in this repository-only inspection. Therefore its remaining failure cannot yet be assigned to one specific condition without that row or a protocol log.

## Changes made

- Server file changed: `AgentServer/AgentServer.Packet/MyRoomHandle.cs`
- Commit: `1d4ef10046ab239e1faa8d9459ef746d7e25e28b`
- Scope: SaveCharSetting tail parser order and bounds only.
- No opcode mapping, database procedure, or GuildMatch code changed.
- No build or client test performed, per instruction to defer build until the full repair set is complete.
