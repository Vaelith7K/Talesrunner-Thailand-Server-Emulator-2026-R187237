# G01 Atelier — TodayGame ACK Client contract and Server mismatch (2027-01-02)

## Scope

This pass follows the user's controlling instruction: treat the R188607 Client and game resources as complete. Read the Client only for business predicates and packet/data contracts; compare them to the Server serializer. No GUI/render/viewport/resource-integrity investigation is included.

## Proven request/ACK routes

The Jan 2 diagnostics sequence identifies:
- Party Info request: raw1280 -> logical598; ACK logical60 -> raw1409.
- Today Game request: raw1682 -> logical301; ACK logical1088 -> raw1453.

The R188607 Client receive dispatcher at `0x1406C7380` uses a relative jump table at `0x1406E5B88`, indexed by `rawOpcode - 2`. For raw1453, the table resolves to parser `0x140795280`; for raw1409 it resolves to parser `0x14079D640`.

## PartyInfo ACK — record layout matches

Client parser `0x14079D640`:
- reads an Int32 row count;
- reads each record as exactly 16 bytes;
- extracts the leading WORD as the PartyType key and copies the full 16-byte record into the Client collection;
- dispatches the collection through the receiving object's vtable slot +0x2198.

Current Server serializer `AgentServer/AgentServer.Packet.Send/CompetitionEvent_PartyInfo.cs` writes:
- Int32 count;
- per row: Int32 partyType + Int64 point + Int32 userDiffPercent = 16 bytes.

Therefore the PartyInfo ACK body layout matches the Client parser's 16-byte record stride. The Jan 2 observed 22-byte packet is consistent with a 2-byte logical opcode + 4-byte count + one 16-byte row. This proves layout agreement, not semantic correctness of the returned point/percentage values or remote Client acceptance.

## TodayGame ACK — exact Client parser contract

### Outer parser

Client raw1453 parser: `0x140795280`.
- Reads Int32 outer rowCount at `0x1407952C2–0x1407952D5`.
- If rowCount <= 0, it skips the per-row loop.
- For each outer row it calls `0x140762200` to parse the row.
- After parsing it unconditionally calls the event receiver at the object's vtable slot +0x2178 (`0x14079542A–0x140795434)); this code does not check the packet-reader error flag before dispatch.

### Per-row layout

The Client helper `0x140762200` reads these fields in order:

1. Int32 field0 at record +0x00.
2. Int32 field1 at record +0x04.
3. Int32 nestedCount.
4. If nestedCount is nonzero, loop nestedCount times; each nested entry reads:
   - Int32 nestedKey;
   - Int32 nestedValue;
   - BYTE flag0;
   - BYTE flag1;
   - BYTE flag2.
   Thus each nested entry consumes exactly 11 bytes.
5. Int64 value/time field at +0x08.
6. Int64 value/time field at +0x10.
7. length-prefixed string at +0x18.
8. Int32 field at +0x38.
9. length-prefixed string at +0x40.
10. one BYTE flag at +0x70.
11. call `0x140761820` to parse a further counted child collection beginning at +0x60.

The final nested parser `0x140761820` reads an Int32 child count and, when nonzero, loops through that many child records. The current static trace has not yet assigned business names to all fields/flags; they are intentionally kept as neutral field labels until their consumer is traced.

### Client packet-reader failure behavior

The generic fixed-width reader `0x1402DF230` checks whether cursor + requested byte count exceeds packet length. On underflow it:
- calls the base packet raw-data error path;
- sets the reader error byte at reader+0x10;
- does not advance the input cursor for the failed read.

The TodayGame outer parser still reaches vtable slot +0x2178 after the per-row parse; it does not test the reader error byte before dispatching the partial parsed collection.

## Current Server serializer mismatch

Current branch source: `AgentServer/AgentServer.Packet.Send/CompetitionEvent_TodayGameInfo.cs`, blob `0727d3ddab9cdf57f4be966bbac7f8dd54efb620`.

It emits one outer row and then writes these values (omitting the two-byte opcode):
`1, 1, 8, 56, 0, 1, 0, BYTE(0), StartTimestamp, EndTimestamp, UInt16(1), Int32(48), Int64(0)`.

Consequently:
- outer rowCount = 1;
- row field0 = 1;
- row field1 = 8;
- the third DWORD, value **56**, is read by the Client as nestedCount;
- Client therefore expects 56 nested entries, consuming 56 × 11 = **616 bytes** for that nested section alone, before it can read the timestamps, strings, trailing flag and final child collection.
- The entire Server payload is only 61 bytes including the two-byte opcode (59 bytes after opcode). It cannot contain the 616-byte nested section plus the remaining fields.

This is a deterministic Client/Server contract mismatch. It is not a date-window guess or a Client resource defect. The reader-underflow path is reached before the raw1453 parser dispatches the partial result through vtable +0x2178.

## What this does and does not prove

Proven:
- Client expects a counted nested list in each TodayGame row.
- The present Server serializer places 56 in that count field.
- The following packet body is far too short to contain 56 nested entries.
- The parser's underflow path marks the reader as erroneous, while the outer parser still dispatches the partial object.
- PartyInfo ACK record stride matches the Client parser.

Not yet proven:
- Business names/semantics of the nested key/value/flag fields.
- Whether the vtable +0x2178 consumer is a required prerequisite for the ten Atelier stage cards or only updates a separate TodayGame/status panel.
- The correct nestedCount and nested row values for the active EventType34/Atelier day. Do not replace 56 with 0 or 1 without recovering the actual Client-side predicate/data source.
- Whether the Jan 2 live Client received/decrypted the TX or ran the callback; the Server's TX submission log alone does not prove this.

## Next condition-only actions

1. Trace the receiver implementation behind vtable slot +0x2178 and identify which fields/flags drive active, preparing, available, expired, or hidden TodayGame entries.
2. Recover the business meaning and source of nestedKey/nestedValue/flag0..2, plus the final child collection parsed at `0x140761820`.
3. Compare these conditions against the official/complete R188607 game data and the active EventType34 Server/DB rows. Treat the Client data as authoritative; do not diagnose its presentation or resources.
4. Determine whether the TodayGame record set gates Atelier cards. If it is a separate panel, leave it separate and locate the actual card-data request/condition.
5. Only after recovering the expected record count and conditions, replace the hardcoded Server serializer with the minimum correct R188607 data source/structure and add a payload acceptance test.

## Changes and verification

- This report is condition/packet-contract analysis only.
- No Server source, DB rows, Client executable/resources, or opcode mappings changed.
- No Release build or live Client test was performed.
