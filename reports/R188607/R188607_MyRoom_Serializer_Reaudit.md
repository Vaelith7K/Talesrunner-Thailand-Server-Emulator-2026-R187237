# R188607 MyRoom serializer re-audit

- Repository: `Vaelith7K/Talesrunner-Thailand-Server-Emulator-2026-R187237`
- Branch: `work/r187237-room-inner-opcode-compat`
- Client: `trgame_unpacked(1).exe`
- Client SHA-256: `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`
- Analysis target: R188607 Client VA space, ImageBase `0x140000000`
- Scope: MyRoom Save Character Setting, Status Reset, Status Confirm. No SQL or runtime parser changes in this audit.

## 1. Save Character Setting serializer — VA 0x140735915

Direct disassembly confirms this wire sequence:

1. Outer Agent opcode `0x1B9` (441).
2. MyRoom inner protocol `0x000B` (11).
3. An 8-byte field.
4. A contiguous `0x161`-byte copy.
5. Three individual change bytes.
6. Real transform map: `u32 count`, followed by count records of 4 bytes each.
7. Costume transform map: `u32 count`, followed by count records of 4 bytes each.
8. Diff vector: `u32 count`, followed by count records of 8 bytes each.

The 0x161-byte block is exactly 352 bytes plus one byte. The existing server reads the two 176-byte avatar halves (46 bytes of wear/acc/EF values plus 130 bytes of dye data per half), then reads four contiguous bytes as mode + three change flags. This is size-aligned with the Client stream; the leading 8-byte value is skipped, not interpreted.

### Semantic limits

The disassembly proves section order and record widths. It does **not** by itself prove:
- which 16-bit member of a transform record is the slot and which is the transform/item identifier;
- that transform identifiers must fall within the server's current 20000–29999 guard;
- that a transform identifier must equal the corresponding wear slot value;
- the business meaning of each 16-bit portion of the 8-byte diff record;
- that diff flags are limited to 0, 1, 0x100, and 0x101;
- that the diff record character/slot fields must satisfy the current parser's character and 1–14 checks.

The current parser applies those checks. They are implementation assumptions, not conclusions established by the Client instruction sequence alone. Do not relax or strengthen them without a captured R188607 packet correlated with the same outfit state.

The serializer writes the diff-vector count and its 8-byte records, then passes the completed buffer to its finalization/send helper. No separate trailing business byte is written in the visible serializer body after the final record. Existing captured frames showed one byte remaining at the handler boundary; its relationship to the packet sequence/framing layer remains to be verified. Keep it explicitly classified as an unassigned trailer until the framing path or a fresh R188607 capture resolves it.

## 2. Status Reset — VA 0x1407366D0

Disassembly confirms:
- outer opcode 441 (`0x1B9`);
- inner protocol 14;
- Character: `u16`;
- Reset Type: `u32`.

The current AgentServer parser consumes the same fields in the same order. No request-body width mismatch is indicated by this serializer.

## 3. Status Confirm — VA 0x140736900

Disassembly confirms:
- outer opcode 441 (`0x1B9`);
- inner protocol 17;
- Character: `u16`;
- first value: `u32`;
- second value: `u32`;
- if first value equals 2: count `u32`, then count records of `u16` attribute type + `f32` attribute value.

The current AgentServer parser reads the two fixed 32-bit values and consumes the conditional 6-byte records. It forwards the selected Stat number to `usp_UserCharacterStatConfirm`; it does not write the Client-supplied node values to SQL. That is deliberate because the Client serializer alone does not establish whether those values are authoritative, preview-only, or a consistency snapshot.

## 4. Status ACK boundary still open

The current server ACK classes serialize:
- Reset ACK: Stat number, item description number, attribute count, then repeated `u16` + `f32` attributes.
- Confirm ACK: item description number, attribute count, then repeated `u16` + `f32` attributes.
- Failure ACKs: one zero byte after the respective inner failure protocol.

This audit has not yet identified the R188607 Client receive-side callback that consumes these response bodies. The ACK body must therefore remain a separate verification task; request serializer evidence cannot be used as proof of ACK layout.

## 5. Work decision

No MyRoom parser or SQL changes are made by this audit. The fixed request widths and section ordering align with the current reader. The remaining risks are semantic validation of transform/diff entries, the unassigned final byte, and the Client receive-side Status ACK parser.

Next evidence needed:
1. A fresh R188607 Save Character Setting capture with known Real/Costume values and at least one transformed item.
2. A fresh R188607 Status Reset and Confirm capture with ProtocolDebug logs.
3. Client receive-side disassembly for MyRoom inner ACK protocols 15, 18, and their failure variants.
4. Packet framing/send-wrapper trace to classify the one byte observed after the diff vector.

Release build and live Client gameplay remain deferred until the full source work set is reviewed.
