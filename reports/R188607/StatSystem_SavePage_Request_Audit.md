# R188607 StatSystem request serializer audit

- Client: `trgame_unpacked(1).exe`
- SHA-256: `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`
- ImageBase: `0x140000000`
- Branch: `work/r187237-room-inner-opcode-compat`

## SavePage — confirmed mismatch and parser correction

Client serializer: VA `0x14070A130`. Caller: VA `0x140384730`. Outer opcode: `1470 (0x5BE)`.

The serializer writes:
1. Page number: `u32`.
2. Node count: `u32`.
3. Each node: `nodeType:u32 + selected:u32` (8 bytes).
4. Claimed remaining points: `u32`.
5. Repeated page number: `u32`.
6. Packet finalizer appends the sequence byte.

The caller proves the final field is the same page argument: it stores `r12d` at object offset `0x1C`, and passes `r12d` as the leading page argument. It stores the Client remaining-point value at object offset `0x18`; the serializer writes offsets `0x18` and `0x1C` after the node list.

The previous AgentServer parser expected only `count * 8 + 5` bytes after the node count (node pairs + claimed remain + sequence). R188607 actually requires `count * 8 + 9` (node pairs + claimed remain + repeated page + sequence). This made a valid SavePage packet fail the exact-length check or leave four bytes unconsumed.

**Correction committed:** `StatSystemHandle.HandleSavePage` now expects `count * 8 + 9`, reads `repeatedPage:u32`, and rejects it if it differs from the leading page. It still validates the Client-claimed remaining points against the server-side calculation and does not change the SQL contract.

## Related request serializers checked

- **SetPageNum**, VA `0x14070A4C0`, outer opcode 661: page `u32`, then packet finalization/sequence. This matches the current five-byte handler body.
- **SaveTitle**, VA `0x14037F4F4`, outer opcode 1130: page `u32`, title length `u16`, then title bytes. Helper VA `0x1406BC430` writes the `u16` length followed by the exact byte span. This matches the current length-prefixed title parser.

## Verification boundary

- Request field order and widths: confirmed from Client disassembly.
- SavePage repeated-page mismatch: corrected in source.
- Static acceptance assertion: updated to require the repeated-page read and equality check.
- Release build and live Client SavePage test: not yet run.
- SavePage ACK receive-side body: not re-audited in this task; the existing server ACK layout remains unchanged.
