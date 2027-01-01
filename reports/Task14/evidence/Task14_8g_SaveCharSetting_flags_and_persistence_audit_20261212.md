# Task 14.8g — R187237 SaveCharSetting flags and persistence audit

Date: 2026-12-12  
Active target Client: R187237  
Branch: `work/r187237-room-inner-opcode-compat`  
Scope: re-audit of the uploaded Client binary plus 13 retained raw frames, followed by a narrow AgentServer correction. No build or live Client test.

## 1. Corrected Client wire layout

The fixed avatar payload is two `0xB0` blocks (Real then Costume). This matches the server layout: 15 wear words + 7 accessory words + 1 EF word = 46 bytes, plus `Conf.AvatarDyePadBytes = 130`, for 176 bytes (`0xB0`) per half. The next four bytes are:

`costumeMode:u8, realChanged:u8, costumeChanged:u8, modeChanged:u8`

There is no reserved byte between Costume Mode and the three change flags.

The flags are generated as:
- Real changed: true if the Real half's unchanged-slot count is not 14.
- Costume changed: true if the Costume half's unchanged-slot count is not 14.
- Mode changed: true if requested Costume Mode differs from the current/stored mode.

The tail then follows this exact order:

`Real Transform Map -> Costume Transform Map -> Avatar Diff Vector -> 1 trailing byte`

Each transform map is LE32 count plus 4-byte `slot:u16, transformKind:u16` entries. The Diff Vector is LE32 count plus 8-byte `flags:u16, character:u16, slot:u16, itemKind:u16` records.

See the corrected Task 14.8f disassembly report for exact instruction addresses.

## 2. Independent raw-frame verification

All 13 frames in `SaveCharSetting_1299_inner11_raw.tsv` were parsed from the exact wire offset after:
- 4-byte outer/inner opcode header;
- 8-byte timestamp;
- two `0xB0` avatar blocks;
- Costume Mode plus three change bytes.

All 13 frames satisfy the same geometry:
- Real map count parses;
- Costume map count parses;
- Diff Vector count and every 8-byte record parse;
- exactly one trailing byte remains.

The retained frames have zero entries in both transform maps and Diff Vector counts from 0 through 26. The raw captures therefore independently confirm the absence of an extra reserved byte and the placement of the Diff Vector after the Costume map.

## 3. Defects found in the previous server parser

The old handler skipped one byte after Costume Mode, then read three booleans. That consumed the first Real-change flag and one byte of the Real-map count, shifting every subsequent field by one byte.

The old parser also consumed `Real Map -> Diff Vector -> Costume Map`, contrary to the Client's actual buffer-write order.

These defects explain why a parser could report impossible counts or reject otherwise valid SaveCharSetting frames.

## 4. Source correction committed

Commit `7c206ff8ebd753949ce8b1a30fc5c9fbad8d06b7` changes only the SaveCharSetting path:

- Read Costume Mode and exactly three change bytes; reject truncated or non-boolean values.
- Route Real, Costume, and mode persistence using the corresponding Client change flags.
- Keep a defensive mode-only persistence fallback only if the mode value differs but the Client mode-change flag is false.
- Parse Real Transform Map, then Costume Transform Map, then Diff Vector.
- Preserve existing bounds checks, transform validation, Diff Vector record validation, and one-byte trailing tolerance.

No GuildMatch, Shop, opcode mapping, or DB procedure code was changed by this correction.

## 5. Remaining verification boundary

- The source correction and source-level acceptance test are committed.
- A read-only source audit rechecked 17 independent invariants across handler byte alignment, flag validation/gates, parser order/bounds, DB parameter binding, Stats dispatch, Costume slot 14, ACK block sizing, and the 130-byte dye pad: **17/17 passed**. This was an equivalent source inspection, not execution of the repository's Node runner.
- The 13 retained raw frames were independently parsed against the corrected wire geometry: **13/13 passed**, with valid mode/change bytes, map counts, Diff Vector records, character/slot fields, and exactly one trailing byte.
- No Release build has been run, per the Owner's instruction to defer build until the MyRoom repair set is complete.
- No live Client acceptance has yet been run. In particular, confirm Real-only changes, Costume-only changes, and mode-only changes each persist without overwriting the other layer.
