# Task 14.8-U — R187237 MyRoom preset request wire-layout audit

**Date:** 2026-12-12  
**Branch:** `work/r187237-room-inner-opcode-compat`  
**Scope:** Client binary disassembly and targeted AgentServer parser repair for `SET_SLOTITEM_SETTING_REQ`. MyRoom only; no DB/SP, Stats, GuildMatch, Shop, or opcode mapping changes.

## 1. Client binary evidence

Analyzed the existing Library file `trgame_unpacked.exe` (49,935,360 bytes). The relevant client serializer is at VA `0x1406C0DB0`.

The serializer:
- Writes outer opcode `0x513` (1299) and MyRoom inner protocol `0x42` (66, `SET_SLOTITEM_SETTING_REQ`).
- Sets the request payload length to `0x161` bytes and copies that exact payload from the caller's contiguous avatar-setting object.
- The first `0x160` bytes are the two `0xB0` avatar halves: Real then Costume. The final byte at offset `0x160` is Costume Mode.
- Writes the 4-byte slot number immediately after the `0x161` payload.
- Calls string writer `0x140642AB0`; that helper writes the string byte count with a 16-bit store (`mov word ptr [...], cx`) and then copies the bytes.
- Sends the completed request through `0x1406705A0`.

Therefore the R187237 request body is:

| Offset | Size | Field |
|---:|---:|---|
| 0x000 | 0x0B0 (176) | Real Avatar half |
| 0x0B0 | 0x0B0 (176) | Costume Avatar half |
| 0x160 | 1 | Costume Mode (0 or 1) |
| 0x161 | 4 | Slot Number (LE32) |
| 0x165 | 2 | Preset name byte length (LE16) |
| 0x167 | N | Big5 preset name bytes |

Minimum request body length is `0x167` = **359 bytes**, before name bytes.

## 2. Defect confirmed in prior server parser

The old handler used `reader.Remaining > 5` to decide whether to consume a mode byte, then attempted to infer the preset name length as either 16-bit or 32-bit. This was not the Client contract:
- Costume Mode is mandatory for the R187237 dual-half request.
- A 6-byte no-name tail after the two halves is impossible for this R187237 serializer; its minimum tail is 7 bytes.
- Preset name length is exactly LE16. The 32-bit heuristic was unnecessary and could misclassify bytes.

## 3. Source repair committed

`AgentServer/AgentServer.Packet/MyRoomHandle.cs` now:
- Uses `halfSize * 2 + 7` as the minimum dual-half request threshold.
- Reads both avatar halves, then requires at least seven tail bytes.
- Reads and validates Costume Mode unconditionally for the R187237 dual-half form (only 0/1 accepted), before reading Slot Number.
- Keeps the existing single-half legacy fallback without applying the Thai dual-half mode rule.
- Reads preset name length using `ReadLEUInt16()` only; removes the ambiguous 32-bit heuristic.

No DB schema, stored procedure, avatar persistence, Stats, GuildMatch, Shop, or opcode changes were made in this increment.

## 4. Acceptance guard

Added `tools/tests/r187237_myroom_preset_wire_layout_acceptance.js` with ten source-level checks for the evidence comments, minimum length, field order, mandatory/validated mode, no mode peek/rewind, LE16 name length, and legacy single-half fallback. Added it to `tools/run_r187237_myroom_acceptance.sh`.

The Node test and combined runner have **not** been executed in this environment. This is not a C# build, DB execution, or live Client verification.

## 5. Verification boundary

- Client binary disassembly: completed for the preset request serializer and string writer.
- AgentServer source repair: committed.
- Source-level acceptance file: added, not executed.
- MariaDB migration: not run.
- Release build: deferred until the complete MyRoom repair set is ready.
- Live R187237 Client: not tested.
