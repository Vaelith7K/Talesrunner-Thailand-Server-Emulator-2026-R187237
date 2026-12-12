# TalesRunner Client baseline — R188607

## Supplied artifacts

| Artifact | Value |
|---|---|
| Client filename as supplied | `trgame_unpacked(1).exe` |
| Client size | 50,590,720 bytes |
| Client SHA-256 | `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4` |
| PE format | PE32+ / x86-64 |
| Image base | `0x140000000` |
| PE timestamp | 2026-12-08 00:15:38 UTC |
| Opcode CSV as supplied | `trgame_unpacked_opcode(2).csv` |
| Opcode CSV size | 111,373 bytes |
| Opcode CSV SHA-256 | `0e79f33d391291d48376bb6585e6e6ed52a30c317ec1ab5ccc363ba32cc0397b` |
| Active repository CSV | `csv/trgame_unpacked_opcode.csv` |

The unpacked EXE is retained as the original uploaded Library artifact; this source commit records its exact identity but does not embed the 50.6 MB binary. Do not substitute another EXE with the same display name unless its SHA-256 matches.

## CSV validation

- 2,457 data rows, with Opcode values from 0 through 2,505.
- No duplicate Opcode values or duplicate names detected.
- All 2,457 names match the complete user-supplied R187237 CSV at `csv/archive/R187237/trgame_opcode_uploaded.csv`; no name additions or removals.
- 2,007 Opcode values differ from the prior CSV.
- The new CSV provides 878 non-empty Wire definitions. Compared with the complete user-supplied R187237 CSV archived at `csv/archive/R187237/trgame_opcode_uploaded.csv` (2,457 rows, zero populated Wire definitions), these are 878 newly populated definitions. The pre-existing repository CSV at `csv/archive/R187237/trgame_unpacked_opcode.csv` had 2,450 rows and 863 populated Wire fields; it is retained separately. This metadata comparison is not proof that 878 payload layouts changed.
- 2,129 rows differ by Opcode or Wire metadata; 328 rows are unchanged in both fields.

## Confirmed Client-side protocol observations

All addresses below are virtual addresses in this R188607 executable (ImageBase `0x140000000`); do not reuse old R187237 addresses.

### MyRoom Save Character Setting

The serializer writes outer opcode `441 (0x1B9)`, inner MyRoom protocol `11`, an 8-byte field, a contiguous `0x161`-byte block, three change bytes, then the transform/diff vector sections. The `0x161` block is 352 bytes of avatar data plus one mode byte. Therefore, reading the first 352 bytes and then four contiguous bytes (mode + three change flags) is byte-aligned with this stream; the differing logical block boundary alone is not a parser mismatch.

### MyRoom Status Reset

Serializer body at VA `0x1407366D0`: outer opcode `441`, inner protocol `14`, Character `u16`, Reset Type `u32`.

### MyRoom Status Confirm

Serializer body at VA `0x140736900`: outer opcode `441`, inner protocol `17`, Character `u16`, first value `u32`, second value `u32`. When the first value equals `2`, the Client appends a count `u32` followed by that many 6-byte records: attribute type `u16` and attribute value `f32`.

The AgentServer parser now reads the optional count and consumes the declared 6-byte records, rejecting a missing count or a count that exceeds the remaining packet. It does not persist the Client-supplied values: their semantic purpose is not established by disassembly alone, so the existing three-parameter SQL procedure remains authoritative for the Confirm ACK.

## Runtime profile implementation

The source branch now contains a separate R188607 Agent outer mapping table (726 name-matched entries, 708 non-identity) and Room inner translator (259 entries). Both use the shared `[Server] ClientProfileId=R188607` setting; R187237 remains selectable. R188607 narrow approval lists intentionally start empty. The compatibility-test default uses `EnableBroadSystemMappings=true` for the 708 name-matched Agent pairs. This enables routing for test discovery; it does not certify packet bodies or full gameplay.

Set the same value in the `[Server]` section of `settings.ini` for AgentServer and RoomServer:

```ini
ClientProfileId=R188607
EnableRxTranslation=true
EnableTxTranslation=true
EnableBroadSystemMappings=true
```

## Runtime migration status

This is a Client evidence baseline, not a declaration that the server already supports R188607. The branch's current `R187237OpcodeTable`, AgentServer profile selection, and `R187237RoomOpcodeTranslator` remain version-specific. Generate and validate separate R188607 AgentServer and RoomServer mappings before selecting this Client at runtime. Do not bulk-replace numeric opcodes inside handlers or mix R187237 and R188607 raw values.


## Supplied Client binary identity

- Uploaded filename: `trgame_unpacked(1).exe`
- Canonical local name: `trgame_unpacked.exe`
- Size: `50,590,720` bytes
- SHA-256: `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`
- PE: `PE32+ x64`, image base `0x140000000`
- PE timestamp: `2026-12-08 00:15:38 UTC`

The EXE remains the original user Library artifact; this repository records its identity and stores the R188607 Opcode CSV, but does not contain a duplicate 50.6 MB Client binary.
