# TalesRunner Client baseline — R188607

## Supplied artifacts and integrity

| Artifact | Value |
|---|---|
| Client filename as supplied | `trgame_unpacked(1).exe` |
| Client size | 50,590,720 bytes |
| Client SHA-256 | `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4` |
| PE format | PE32+ / x86-64 |
| Image base | `0x140000000` |
| PE timestamp | 2026-12-08 00:15:38 UTC |
| Opcode CSV filename as supplied | `trgame_unpacked_opcode(2).csv` |
| Opcode CSV size | 111,373 bytes |
| Opcode CSV SHA-256 | `0e79f33d391291d48376bb6585e6e6ed52a30c317ec1ab5ccc363ba32cc0397b` |
| Active repository CSV | `csv/trgame_unpacked_opcode.csv` |

The executable is retained as the original uploaded Library artifact. This repository records its exact identity but does not duplicate the 50.6 MB binary. Do not substitute another EXE unless its SHA-256 matches.

## CSV validation and comparison

- 2,457 data rows; Opcode values range from 0 through 2,505.
- 2,457 unique names and 2,457 unique Opcode values; no duplicates detected.
- The name set matches the complete user-supplied R187237 CSV archived at `csv/archive/R187237/trgame_opcode_uploaded.csv`.
- 2,007 Opcode values differ from that old CSV.
- R188607 has 878 populated Wire signature cells; the uploaded old CSV had zero. These are payload signatures, not proof of body semantics.
- 2,129 rows differ in Opcode or Wire metadata; 328 rows are unchanged in both.
- The older repository CSV with 2,450 rows and 863 populated Wire cells is retained separately at `csv/archive/R187237/trgame_unpacked_opcode.csv`.

## Key R188607 outer and inner opcodes

| Packet | Namespace | R188607 raw value |
|---|---|---:|
| `eServer_MYROOM_REQ` | Agent outer | 441 |
| `eServer_MYROOM_ACK` | Agent outer | 1044 |
| `eServer_GUILDMATCH_PROTOCOL` | Agent outer | 561 |
| `eServer_STAT_SYSTEM_MYINFO_REQ` | Agent outer | 67 |
| `eServer_STAT_SYSTEM_MYINFO_ACK` | Agent outer | 250 |
| `eServer_STAT_SYSTEM_SAVE_PAGE_REQ` | Agent outer | 1470 |
| `eServer_STAT_SYSTEM_SAVE_PAGE_ACK` | Agent outer | 1177 |
| `eServer_GET_AVATAR_REQ` | Agent outer | 1992 |
| `eServer_GET_AVATAR_ACK` | Agent outer | 88 |
| `eRoom_GUILDMATCH_REGIST_MATCH_REQ` | Room inner | 1326 |
| `eRoom_GUILDMATCH_MATCH_ACTION_REQ` | Room inner | 1909 |
| Packed Room envelope | Agent outer | 824 |

These values belong to distinct protocol namespaces. In particular, Room inner values must not be treated as Agent outer opcodes.

## Client-side MyRoom serializer observations

All addresses below are virtual addresses in this R188607 executable. Do not reuse R187237 virtual addresses.

### Save Character Setting

Serializer body at VA `0x140735915` writes:

1. Agent outer opcode 441 (`0x1B9`).
2. MyRoom inner protocol 11.
3. An 8-byte field (the server skips it; its meaning is not established here).
4. A contiguous `0x161`-byte block: 352 bytes of avatar data plus one mode byte.
5. Three one-byte change flags.
6. Real and Costume transform sections, each beginning with a 32-bit count and containing 4-byte records.
7. A 32-bit diff-vector count followed by 8-byte records.

The current server reader's 352-byte avatar read followed by four bytes (mode + three flags) is byte-aligned with the Client stream. The Client assembly establishes the section widths and order, but not every field's business meaning. In particular, the two 16-bit values in each transform record and the eight bytes in each diff record still need captured-packet correlation before their semantic names and validation rules are treated as proven. Retained frames showed one final byte; the serializer body does not explicitly write a separate byte after the diff vector before its finalization call. Do not assign that byte a business meaning until the packet framing path is verified.

### Status Reset

Serializer body at VA `0x1407366D0` writes outer opcode 441, inner protocol 14, Character `u16`, and Reset Type `u32`.

### Status Confirm

Serializer body at VA `0x140736900` writes outer opcode 441, inner protocol 17, Character `u16`, first value `u32`, and second value `u32`. When the first value equals 2, it appends a count `u32` and that many 6-byte records (`u16` attribute type + `f32` attribute value).

The current AgentServer parser consumes this optional tail and passes the selected Stat number to the existing three-parameter stored procedure. The supplied Client disassembly does not establish that the appended values should be persisted; SQL was not changed on that assumption.

The server's Status ACK serializers currently write:
- Reset: Stat number, item description number, attribute count, then repeated `u16` attribute type + `f32` value.
- Confirm: item description number, attribute count, then repeated `u16` attribute type + `f32` value.

The R188607 receive dispatcher at VA `0x14071B2C0` independently confirms these layouts. Inner protocol 15 reads Reset ACK fields as `statNum:u32`, `itemDescNum:u32`, `count:u32`, then repeated `AttrType:u16 + AttrValue:f32`; protocol 18 reads `itemDescNum:u32`, `count:u32`, then the same repeated attributes. Failure protocols 16 and 19 each read one byte. These match the current server ACK packet classes. This is static Client disassembly evidence; live packet capture remains useful for end-to-end confirmation.

## StatSystem Client request serializers

The following request layouts were inspected directly in the R188607 executable:

- **SavePage**, serializer VA `0x14070A130`, caller VA `0x140384730`: outer opcode 1470, page `u32`, node count `u32`, repeated node records (`nodeType:u32 + selected:u32`), claimed remaining points `u32`, and the same page number again as `u32`; the packet finalizer appends the sequence byte. The caller stores the page argument into the repeated-page field and the Client's remaining-point value into the preceding field.
- **SetPageNum**, serializer VA `0x14070A4C0`: outer opcode 661 followed by page `u32`, then packet finalization/sequence.
- **SaveTitle**, serializer VA `0x14037F4F4`: outer opcode 1130, page `u32`, title length `u16`, then the title bytes, followed by packet finalization/sequence. The string helper writes the length prefix before the bytes.

The prior AgentServer SavePage parser expected only one trailing `u32` before the sequence byte. It now consumes and validates the repeated page field, requiring it to equal the leading page number. This is a Client-assembly-backed correction; the remaining-point calculation and SQL persistence contract are unchanged.

## Runtime profile implementation in the active branch

The branch `work/r187237-room-inner-opcode-compat` already contains separate profile-specific routing:

- AgentServer R188607 table: 726 exact-name entries (708 non-identity, 18 identity).
- RoomServer R188607 inner translator: 259 exact-name pairs.
- AgentServer and RoomServer select the matching profile through `[Server] ClientProfileId=R188607`; R187237 remains separately selectable.
- The R188607 narrow approval lists intentionally start empty. `EnableBroadSystemMappings=true` activates the broad name-matched Agent routes for compatibility testing only. It does not prove every handler or packet body is supported.
- R187237 mapping tables, generators, and archived CSV references remain separate.

For the current compatibility-test mode, use the same settings for AgentServer and RoomServer:

```ini
[Server]
ClientProfileId=R188607
EnableRxTranslation=true
EnableTxTranslation=true
EnableBroadSystemMappings=true
```

## Verification boundary

- Client EXE identity, PE architecture, timestamp, and SHA-256: verified.
- CSV row count, unique names/opcodes, and comparison counts: verified.
- MyRoom Reset, Confirm, and Save Character Setting serializer layouts: inspected in the R188607 executable.
- R188607 Agent/Room source routing and profile-specific mapping artifacts: present in the active branch.
- Transform/diff field semantics and the final captured byte: not fully established.
- Client receive-side parsing of MyRoom Status ACKs: not yet independently established.
- Release build and live R188607 Client/server gameplay: not yet run.

The active source baseline is R188607, not a claim of a fully verified gameplay release.
