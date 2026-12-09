# Task55 — R187237 GuildMatch MyPartyInfo Conditional Body Reconstruction

**Repository:** Vaelith7K/Talesrunner-Thailand-Server-Emulator-2026-R187237  
**Branch:** work/r187237-room-inner-opcode-compat  
**Client:** trgame_unpacked.exe  
**SHA-256:** caa4328d361ede1756525f198a17c5834a78d0f9ae6354213b96580fc1f95922  
**Image base:** 0x140000000

## Executive finding

The R187237 client does not treat the b1 CSV descriptor as the complete successful GuildMatch party-info response.

The client dispatcher routes both raw inner opcode 669 (eRoom_GUILDMATCH_MY_PARTYINFO_ACK) and raw outer opcode 1233 (eServer_GUILDMATCH_MY_PARTYINFO_ACK) to the same parser. That parser reads a one-byte success flag. When the flag is 1, it immediately reads a multi-field party-info structure. The current GameRoom_GuildMatchRoomInfo implementation emitted only the success byte, so its successful response was incomplete.

This corrects the earlier Task40 interpretation. The CSV row 669,...,b1 identifies the leading flag but under-describes the conditional success payload. The client machine code is the controlling evidence for the body contract.

## 1. Input verification

The file used in this analysis is the existing conversation attachment, materialized for direct inspection:

- Size: 49,935,360 bytes
- SHA-256: caa4328d361ede1756525f198a17c5834a78d0f9ae6354213b96580fc1f95922
- PE: AMD64 / PE32+
- ImageBase: 0x140000000

The hash matches the binary identity recorded in Tasks 42–54.

## 2. Opcode dispatch proof

The relevant client dispatch routine begins at VA 0x14064D2D0 (PE .pdata range 0x14064D2D0–0x14066FA70).

The routine reads a two-byte opcode through 0x140271D70, subtracts 2 from the value, indexes a relative jump table based at 0x14066D164, and jumps to the selected case.

The two jump-table entries were read directly from the unpacked PE:

| Client raw opcode | Dispatch index (opcode - 2) | Jump-table file offset | Relative target | Case VA |
|---:|---:|---:|---:|---:|
| 669 | 667 | 0x66CFD0 | 0x66794C | 0x14066794C |
| 1233 | 1231 | 0x66D8A0 | 0x66794C | 0x14066794C |

Both entries resolve to the same case at 0x14066794C. That case calls the parser at 0x140723F50.

This is a direct dispatch-table result, not an inference from matching opcode names.

## 3. Conditional parser proof

Parser VA 0x140723F50 has PE .pdata range 0x140723F50–0x14072408C.

Its relevant control flow:

1. Calls 0x140272F50 with read size 1 to read the leading success byte.
2. Compares that byte with 1.
3. If the byte is not 1, skips the party-info structure read and calls the consumer with a failure boolean.
4. If the byte is 1, calls 0x14074D1B0 to read the complete party-info structure.
5. Calls the consumer through the object's vtable at byte offset +0x1CA8, passing the success boolean and parsed structure.

Therefore a successful response cannot stop after the first byte.

## 4. Exact body reader

Reader helper VA 0x14074D1B0 reads these fields in order:

| Order | Destination offset | Wire read | Meaning supported by matching server serializer |
|---:|---:|---|---|
| 1 | +0x08 | Int32 | Constant 2 |
| 2 | +0x10 | UInt16 length + bytes | Room-master nickname |
| 3 | +0x30 | 8 bytes | GuildMatchRoomID Int32 + constant Int32 1 |
| 4 | +0x38 | UInt16 length + bytes | Room name |
| 5 | +0x58 | Int32 | Guild number |
| 6 | +0x60 | UInt16 length + bytes | Guild name |
| 7 | +0x80 | Int32 | Constant 0 |
| 8 | +0x84 | Int32 | Room ID |
| 9 | +0x88 | Int32 | Constant 1 |
| 10 | +0x8C | Int32 | Constant 0 |
| 11 | +0x90 | Int16 | Constant -1 |
| 12 | +0x94 | Int16 | Constant 0 |
| 13 | +0x98 | Int16 | Guild level |
| 14 | +0x9C | Int32 | Constant 0 |
| 15 | +0xA0 | Int32 | Constant -1 |

The string helper at 0x1406429D0 reads a two-byte length prefix before consuming string bytes. This matches PacketWriter.WriteAnsiFixed_intSize, which writes a two-byte length prefix.

The leading success byte is outside this helper and is read by 0x140723F50.

Total fixed bytes, including the success flag and the three two-byte string-length prefixes, are 53 bytes, plus the encoded byte lengths of the three strings.

## 5. Consumer cross-check

The consumer reached through the shared parser is VA 0x141562410. It references the diagnostic string:

CTRNetPlayManager::onRecvGuildMatchMyPartyInfoOK

The function consumes the parsed object and reads fields at offsets including +0x10, +0x30, +0x80, +0x84, and +0x88. These accesses align with the structure populated by 0x14074D1B0 and with the existing outer serializer's field positions.

This connects the conditional reader to the MyPartyInfo success callback rather than an unrelated generic structure.

## 6. Server source comparison

Before this correction:

- GameRoom_GuildMatchRoomInfo wrote inner logical opcode 323 (translated to raw 669), then only one byte 1.
- GameRoom_UpdateGuildMatchRoomInfo wrote outer logical opcode 952 (raw 1233 in broad-manifest mode), then the full field sequence described above.

The two server serializers therefore disagreed even though the client routes both raw opcodes to the same conditional parser.

## 7. Implementation applied

The server now has one shared R187237GuildMatchPartyInfoBodySerializer.WriteBody(PacketWriter, NormalRoom) implementation.

- GameRoom_GuildMatchRoomInfo retains WriteRoomOpcode(eRoom_GUILDMATCH_MY_PARTYINFO_ACK), writes success byte 1, then writes the shared body.
- GameRoom_UpdateGuildMatchRoomInfo retains outer WriteOP(eServer_GUILDMATCH_MY_PARTYINFO_ACK), writes the leading success byte 1, then writes the same shared body.
- Initial RoomKind 79 entry passes the newly created NormalRoom.
- Successful match acceptance passes the caller's NormalRoom.
- No opcode mapping, packet framing, unrelated GuildMatch handler, or room-state transition was changed.

The body is shared rather than copied, preventing the two namespace variants from drifting again.

## 8. Regression coverage

Updated:

- tools/tests/guildmatch_room_packet_safety_acceptance.js
- tools/tests/guildmatch_party_id_raw_dispatch_acceptance.js
- tools/tests/guildmatch_entry_response_trace_acceptance.js

Added:

- tools/tests/guildmatch_my_partyinfo_dual_opcode_acceptance.js

The new test verifies the namespace-specific opcode writers, shared body serializer, field order, inner 669 -> 323 mapping, outer 1233 -> 952 manifest entry, and both corrected room call sites. The CI workflow now runs this test.

## 9. Explicitly unchanged / residual

1. Outer TX approval: the full manifest contains raw 1233 -> logical 952, but ApprovedTxEntries does not contain logical 952 -> raw 1233. The shipped compatibility-test default has broad system mappings enabled; a settings override can select narrow approved mode. This task does not add a new owner-approved TX pair. If the deployment is intended to run in narrow mode, the outer party-info packet needs a separate explicit authorization for 952 -> 1233.
2. Raw 80 / ACK 1991 remains fail-closed; this task does not infer its body.
3. No other opcode mapping is activated.
4. No live client acceptance is claimed.

## 10. Validation boundary

The PE dispatch and parser were inspected directly with bounded disassembly and .pdata function boundaries. The source changes and static acceptance checks were prepared for the working branch.

GitHub Actions had previously returned runner_id=0 and steps=[], meaning the runner never started; that is an infrastructure/startup failure, not a C# compile result. A successful Windows MSBuild and live client test remain outstanding.
