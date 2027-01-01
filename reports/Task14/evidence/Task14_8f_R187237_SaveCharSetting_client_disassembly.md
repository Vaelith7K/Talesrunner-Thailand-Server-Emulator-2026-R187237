# Task 14.8f — R187237 SaveCharSetting Client Disassembly

Status: re-audited against the uploaded `trgame_unpacked.exe` and 13 retained raw frames. This revision corrects the earlier mistaken tail-order interpretation.

## Binary identity

- File: `trgame_unpacked.exe`
- Size: 49,935,360 bytes
- SHA-256: `caa4328d361ede1756525f198a17c5834a78d0f9ae6354213b96580fc1f95922`
- Format: PE32+ x86-64
- Main serializer: `requestSaveCharacterSetting`, VA `0x1406BD7F0`
- Diff-vector builder: VA `0x14070E420`

## Confirmed mode/change-byte and tail serialization order

The fixed avatar payload consists of the Real and Costume blocks (each `0xB0` bytes). It is followed by exactly four bytes:

1. `costumeMode:u8`
2. `realChanged:u8`
3. `costumeChanged:u8`
4. `modeChanged:u8`

There is **no reserved byte** between the mode byte and the three change flags.

The three change flags are written at:
- Real changed: `0x1406BDE96–0x1406BDEBF`
- Costume changed: `0x1406BDECC–0x1406BDEF5`
- Mode changed: `0x1406BDF02–0x1406BDF28`

Their meanings and polarity are confirmed from the instructions that produce them:
- Real changed is true when the Real half's unchanged-slot count is not 14.
- Costume changed is true when the Costume half's unchanged-slot count is not 14.
- Mode changed is true when the requested Costume Mode byte differs from the stored/current mode byte.
- The values are emitted as 0/1 booleans.

After those four bytes, the serializer writes these three sections in this exact order:

1. **Real Transform Map**
   - LE32 entry count.
   - Each entry is 4 bytes: `slot:u16, transformKind:u16`.
   - Count write: `0x1406BDF5C–0x1406BDF64`.
   - Entry writes begin at `0x1406BDF81`.

2. **Costume Transform Map**
   - LE32 entry count.
   - Each entry is 4 bytes: `slot:u16, transformKind:u16`.
   - Count write: `0x1406BE079–0x1406BE081`.
   - Entry writes begin at `0x1406BE0A0`.

3. **Avatar Diff Vector**
   - LE32 record count.
   - Each record is exactly 8 bytes: `flags:u16, character:u16, slot:u16, itemKind:u16`.
   - Count is calculated as `(end - begin) / 8` at `0x1406BE169–0x1406BE197`.
   - Records are copied as 8-byte values at `0x1406BE1B0–0x1406BE1D6`.
   - Builder `0x14070E420` constructs records with flags `0`, `1`, `0x0100`, or `0x0101`; slots iterate from 1 through 14.

The earlier revision incorrectly inferred that the Diff Vector preceded the Costume Transform Map by sorting the write-site addresses rather than following the serializer's actual buffer-pointer execution order. The disassembly shows the buffer pointer writes the Costume map at `0x1406BE079` before it writes the Diff Vector at `0x1406BE192`.

## Raw-frame cross-check

The retained `SaveCharSetting_1299_inner11_raw.tsv` contains 13 complete frames. Starting immediately after the 4-byte outer/inner opcode header, 8-byte timestamp, two `0xB0` avatar blocks, and the four mode/change bytes, all 13 frames parse exactly as:

`Real Map -> Costume Map -> Diff Vector -> 1 trailing byte`

For these 13 frames, both transform-map counts are zero; Diff Vector counts range from 0 through 26. Every record decodes as an 8-byte `flags/character/slot/itemKind` tuple and each frame leaves exactly one trailing byte. This is an independent wire-level cross-check of the order and the no-extra-reserved-byte layout.

## Parser consequence

The earlier server parser was wrong in two independent ways:
- It skipped one byte after reading Costume Mode, thereby discarding the Real-change flag and shifting the tail by one byte.
- It consumed `Real Map -> Diff Vector -> Costume Map`, while the Client writes `Real Map -> Costume Map -> Diff Vector`.

The server correction now:
- reads Costume Mode plus exactly three validated 0/1 change bytes;
- uses the three Client change flags for Real, Costume, and mode persistence;
- parses both transform maps before the Diff Vector;
- retains the one-byte trailing compatibility tolerance.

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
