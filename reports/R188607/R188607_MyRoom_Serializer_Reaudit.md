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

### Transform-map semantics verified; diff-vector semantics still open

Further disassembly of the Client's map-building loop at VA `0x140735580`–`0x140735775` establishes the transform record meanings:
- It scans slots 1 through 14 independently for the Real and Costume wear arrays.
- It selects changed values in the inclusive item-ID range 20000–29999.
- The insertion helper at VA `0x140765830` stores the slot index as the first `u16` and the item ID as the second `u16`.
- The serializer later writes those map entries in that same two-`u16` order.

Therefore, the current server's transform-map checks (slot 1–14, item ID 20000–29999, at most 14 entries, and item ID equal to the incoming wear value for that slot) are supported by this Client construction. The two transform maps are not the current unresolved area.

The 8-byte diff-vector records remain unresolved. The serializer copies each record as a raw 8-byte value; this instruction sequence does not establish the business meaning of its four `u16` fields. The current parser interprets them as flags, character, slot, and an unused final value, and limits flags to 0, 1, 0x100, or 0x0101. Those semantic labels and constraints still need a captured R188607 packet correlated with the exact outfit change. Do not change them from disassembly of the copy loop alone.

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
