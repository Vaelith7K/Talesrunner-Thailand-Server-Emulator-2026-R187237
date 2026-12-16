# Task 14.8-T — MyRoom Stats preservation and preset tail audit

**Date:** 2026-12-12  
**Branch:** `work/r187237-room-inner-opcode-compat`  
**Scope:** Source-only audit of MyRoom Stats reset/confirm and preset request tail parsing. No runtime, MariaDB, build, or live Client execution.

## 1. MyRoom Stats path

The current AgentServer path remains intact:

- Reset request: character (LE16) + selector (LE32).
- Reset calls `usp_UserCharacterStatReset(pUserNum, pcharacter, statType)`, reads the returned balance/stat count/attribute rows, updates the preview balance, and sends the reset preview ACK. It does not insert preview attributes into the active attribute collection.
- Confirm request accepts the Thai layout with character (LE16), a first LE32 selector/index, and a second LE32 selected stat count when present; the older one-LE32 form remains accepted.
- Confirm calls `usp_UserCharacterStatConfirm(pUserNum, pcharacter, statNum)`, applies the returned character attributes to memory, recomputes mixed attributes, and sends the existing MyRoom confirm ACK plus GET_USER_CHARACTER_ATTR ACK.
- The avatar persistence migration does not drop or recreate either Stats procedure.

No Stats code or procedure was changed in this increment. A source-level acceptance file was added to protect these contracts.

## 2. Get Character Setting remains one Real half

The current `Handle_MyRoomGetCharacterSetting` path still reads the requested character and maps the result through the Real aliases. Its ACK emits one complete Real avatar half: 15 wear words, 7 Game Accessory words, EF, and the configured dye pad. No evidence in the current source establishes that this request should return a Costume half as well; no packet change was made.

## 3. Preset request tail ambiguity — requires Client evidence

The preset parser currently:
1. Detects one or two avatar halves using `bodyLen >= halfSize * 2 + 6`.
2. Reads Real and, for dual-half requests, Costume.
3. If more than five bytes remain, it reads one byte and treats values 0 or 1 as an optional Costume Mode byte.
4. Reads the 32-bit slot number and slot name afterward.

The minimum six-byte tail can represent a 32-bit slot number plus a 16-bit name length without a mode byte. Therefore, on that minimum form, the current `Remaining > 5` condition can consume the low byte of `slotNum` as if it were Costume Mode. Longer no-mode tails may have the same ambiguity because the parser does not first validate both candidate tail layouts.

This is a concrete parser ambiguity in source, but the actual R187237 Client variant is not established by the available capture evidence. Do not patch it by simply changing the threshold to `> 6`: that would still be ambiguous for a no-mode packet with a nonempty name. The safe correction needs either the Client serializer/disassembly or captured SetSlot packets that establish whether mode is always present, which tail layout is used, and whether trailing bytes are allowed. Keep this as a specific unresolved gate rather than risk shifting slot/name parsing.

## 4. Acceptance coverage added

- `tools/tests/r187237_myroom_stats_read_path_acceptance.js` checks nine source contracts for reset, confirm, ACKs, one-half avatar read, dye pad, and migration isolation.
- Added it to `tools/run_r187237_myroom_acceptance.sh`.

The acceptance scripts are source-level checks and have not been executed with Node in this environment.

## 5. Current verification boundary

- Source audit: Stats paths and preset parser reviewed.
- Stats source changes: none.
- Preset optional-mode parser: unresolved pending Client evidence; no speculative patch.
- MariaDB migration: not executed.
- Combined Node acceptance runner: not executed.
- Release build: deferred until the MyRoom source repair set is complete.
- Live R187237 Client: not tested.

AgentServer and RoomServer must still be deployed from the same build because the internal avatar payload was extended together in Task 14.8-R.
