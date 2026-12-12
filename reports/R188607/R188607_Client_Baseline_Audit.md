# R188607 Client baseline — initial protocol audit

- Repository: `Vaelith7K/Talesrunner-Thailand-Server-Emulator-2026-R187237`
- Branch: `work/r187237-room-inner-opcode-compat`
- Parent source revision: `bc943f9f3838b7ceda51cf7089c3c68998431b36`
- Client: `trgame_unpacked(1).exe` (50,590,720 bytes)
- Client SHA-256: `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`
- Opcode CSV SHA-256: `0e79f33d391291d48376bb6585e6e6ed52a30c317ec1ab5ccc363ba32cc0397b`

## 1. Version and file integrity

The executable is a PE32+ x86-64 image with ImageBase `0x140000000`, SizeOfImage `0x03040000`, and PE timestamp 2026-12-08 00:15:38 UTC. The Client version resource identifies R188607. SHA-256 values are recorded above to prevent accidentally analyzing a different binary.

The CSV has 2,457 unique names and 2,457 unique opcode values. Its name set is identical to the complete user-supplied R187237 CSV (`csv/archive/R187237/trgame_opcode_uploaded.csv`). Compared with that uploaded baseline, 2,007 opcode numbers changed; 878 rows now have populated Wire definitions (the uploaded old CSV had zero); 2,129 rows changed in either opcode or Wire metadata; 328 rows are unchanged in both. The separate pre-existing repository CSV had 2,450 rows and 863 populated Wire definitions and remains archived at `csv/archive/R187237/trgame_unpacked_opcode.csv`.

## 2. Key raw opcode changes

| Packet name | Previous CSV | R188607 |
|---|---:|---:|
| `eServer_MYROOM_REQ` | 304 | 441 |
| `eServer_MYROOM_ACK` | 1951 | 1044 |
| `eServer_GUILDMATCH_PROTOCOL` | 1527 | 561 |
| `eRoom_GUILDMATCH_REGIST_MATCH_REQ` | 601 | 1326 |
| `eRoom_GUILDMATCH_REGIST_MATCH_ACK` | 581 | 1469 |
| `eServer_GUILDMATCH_GET_GUILD_INFO_REQ` | 374 | 1378 |
| `eServer_GUILDMATCH_GET_GUILD_INFO_ACK` | 1635 | 1447 |
| `eServer_GUILDMATCH_MY_PARTYINFO_REQ` | 2019 | 191 |
| `eServer_GUILDMATCH_MY_PARTYINFO_ACK` | 1917 | 1771 |
| `eServer_STAT_SYSTEM_MYINFO_REQ` | 407 | 67 |
| `eServer_STAT_SYSTEM_MYINFO_ACK` | 48 | 250 |
| `eServer_STAT_SYSTEM_SAVE_PAGE_REQ` | 1985 | 1470 |
| `eServer_STAT_SYSTEM_SAVE_PAGE_ACK` | 2013 | 1177 |
| `eServer_GET_AVATAR_REQ` | 311 | 1992 |
| `eServer_GET_AVATAR_ACK` | 71 | 88 |
| `eServer_ENTER_ROOM_REQ` | 495 | 1973 |
| `eServer_ENTER_ROOM_ACK` | 626 | 888 |

These are raw CSV opcodes, not handler enum values, inner MyRoom protocol IDs, or log values after translation. Do not compare them as if they belonged to the same namespace.

## 3. MyRoom Save Character Setting

The R188607 serializer writes outer opcode `441 (0x1B9)` and inner protocol `11`. Assembly writes an 8-byte field, then `0x161` contiguous bytes, then three change bytes and the variable transform/diff sections.

The `0x161` region is 352 avatar bytes plus one mode byte. The existing server's read of 352 avatar bytes followed by four contiguous bytes therefore still sees mode + three change flags in the correct byte order. No parser change is justified merely by calling the 353-byte region a single block. The serializer also emits two transform-map count/entry sequences and a diff-vector count/entry sequence; this matches the broad section order expected by the existing parser, subject to further validation of entry semantics and tail bounds.

## 4. MyRoom Status Reset and Confirm

R188607 uses the same inner protocol values found in the previous Client analysis:

- Reset: outer 441, inner 14, Character `u16`, Reset Type `u32` (serializer body VA `0x1407366D0`).
- Confirm: outer 441, inner 17, Character `u16`, first value `u32`, second value `u32` (serializer body VA `0x140736900`).

For Confirm, when the first value is `2`, the Client appends a count `u32` and count records of `u16 attribute type + f32 attribute value` (6 bytes each). The current AgentServer method reads the first two 32-bit values and passes the second to `usp_UserCharacterStatConfirm`, but leaves this tail unread. The existing report and SQL contract show that the procedure accepts only three parameters; the tail's semantic purpose is not yet proven. Do not add SQL parameters or persist these values by guesswork. The next source-level action should consume and validate the optional tail, while retaining the DB procedure contract unless further evidence changes that decision.

The existing Confirm ACK packet shape is itemDescNum, attribute count, then repeated `u16 AttrType + f32 AttrValue`; this aligns with the observed Client attribute record widths. A fresh Client receive-side callback audit is still required before changing ACK serialization.

## 5. Server architecture impact

The active branch currently has:

- `AgentServer.Structuring.Opcode.R187237OpcodeTable`, explicitly generated from the R187237 CSV and intersected with the legacy server enum.
- `ProtocolProfile` that obtains its RX/TX resolver entries from the R187237 table.
- `RoomServer.Structuring.Opcode.R187237RoomOpcodeTranslator`, with 259 name-matched entries.

Replacing the CSV alone does not change runtime dispatch. A safe migration requires separate R188607 AgentServer and RoomServer mapping artifacts, namespace-specific tests, and explicit profile selection. Preserve the old manifest and old room translator as historical references; do not rewrite logical enum values to match raw Client numbers.

## 6. Scope and verification boundary

Completed:

- R188607 EXE identity, PE architecture, timestamp, and SHA-256 checked.
- New CSV structure, uniqueness, and old/new comparison checked.
- MyRoom Save, Status Reset, and Status Confirm serializer instructions inspected in the R188607 executable.

Not yet completed:

- Full R188607 AgentServer outer mapping and RoomServer inner mapping generation.
- GuildMatch callback/body audit against R188607, including the changed Wire metadata.
- Avatar, Room, and remaining subsystem callback/serializer audit.
- Runtime profile activation, source code changes, Release build, and live Client tests.

No SQL procedure was changed as part of this baseline import. No R188607 runtime compatibility is claimed until the separate mappings and tests are complete.


## 7. R188607 profile source implementation

Added a separate Agent outer mapping table with 726 exact eServer name matches (708 non-identity, 18 identity) and a Room inner translator with 259 exact eRoom name matches (all non-identity). The Agent RX/TX resolver factories now select mappings by `ClientProfileId`; RoomServer selects the matching translator for both RX and TX. Both server projects default to R188607 but continue to support R187237 when explicitly selected in settings.ini.

R188607 narrow approval lists intentionally start empty. With `EnableBroadSystemMappings=true`, the profile uses the 708 name-matched Agent pairs for compatibility testing. This is route-enablement for discovery, not proof that every handler or packet body is implemented. Room inner translation is selected independently from the same profile key.

ProtocolDump now uses a separate R188607 wire-name TSV, so R187237 sessions retain the old name table. R187237-specific generators and room audits now read the archived repository CSV instead of the active R188607 CSV. The complete user-uploaded old CSV (2,457 rows, no Wire definitions) is separately archived at `csv/archive/R187237/trgame_opcode_uploaded.csv`; the pre-existing repository CSV (2,450 rows) remains at `csv/archive/R187237/trgame_unpacked_opcode.csv`.

**Verification boundary:** exact mapping counts and key uniqueness were checked during generation. The .NET Release build and live R188607 Client test have not yet been run. No SQL procedure was changed.
