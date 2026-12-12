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

For Confirm, when the first value is `2`, the Client appends a count `u32` and count records of `u16 attribute type + f32 attribute value` (6 bytes each). The AgentServer handler now reads the optional count and consumes the declared 6-byte records, rejecting a missing count or an overlong tail. It passes the selected Stat Number to `usp_UserCharacterStatConfirm` and does not persist the Client-supplied node values because their semantic role is not yet proven. The three-parameter SQL procedure remains authoritative; no SQL change was made.

The existing Confirm ACK packet shape is itemDescNum, attribute count, then repeated `u16 AttrType + f32 AttrValue`; this aligns with the observed Client attribute record widths. The R188607 StatSystem SavePage request serializer at VA `0x14070A130` was also inspected. It sends page, count, node pairs, claimed remaining points, then repeats the page number before the packet sequence byte. The AgentServer parser now reads and validates this repeated page field. SetPageNum (VA `0x14070A4C0`) and SaveTitle (VA `0x14037F4F4`) request layouts also match their current parser contracts. The R188607 receive dispatcher at VA `0x14071B2C0` has now been inspected: inner 15 reads `statNum:u32`, `itemDescNum:u32`, count, then repeated `u16 + f32` attributes; inner 18 reads `itemDescNum:u32`, count, then the same attribute records. Failure inner protocols 16 and 19 read one byte. These layouts match the current server ACK packet classes.

## 5. Server architecture impact

The active branch currently has:

- `AgentServer.Structuring.Opcode.R187237OpcodeTable`, explicitly generated from the R187237 CSV and intersected with the legacy server enum.
- `ProtocolProfile` that obtains its RX/TX resolver entries from the R187237 table.
- `RoomServer.Structuring.Opcode.R187237RoomOpcodeTranslator`, with 259 name-matched entries.

Replacing the CSV alone does not change runtime dispatch. A safe migration requires separate R188607 AgentServer and RoomServer mapping artifacts, namespace-specific tests, and explicit profile selection. Preserve the old manifest and old room translator as historical references; do not rewrite logical enum values to match raw Client numbers.

## 6. Implementation and validation status

Completed in the active branch:

- R188607 EXE/CSV identity recorded; the active Opcode CSV and generated name table now point to R188607.
- Separate Agent outer and Room inner opcode profiles are generated and selected through `ClientProfileId=R188607`.
- The MyRoom Status Confirm parser consumes the Client's optional node-vector tail rather than leaving unread bytes.
- GuildMatch direct routes and the new R188607 protocol header are implemented for the existing rank, guild-info, and MyPartyInfo handlers.
- Room packed-envelope routing is profile-specific: R187237 uses outer 1885; R188607 uses outer 824. The R188607 GuildMatch registration/action inner opcodes are translated separately.
- GuildMatch raw ACK IDs that bypass the logical TX resolver are profile-selected.
- StatSystem SavePage, SaveTitle, and SetPageNum requests are now parsed and persisted; the previous generic empty-success ACK stubs are replaced by their specific response packet classes.

Not yet completed:

- Release build and live R188607 Client/server tests have not been run.
- The remaining R188607 packet names without a legacy logical enum/handler still need system-by-system reverse engineering.
- The full R188607 Room namespace is not covered: only 259 exact-name inner mappings are generated; 297 other `eRoom_` names have no legacy enum match.
- The Agent CSV contains 1,879 `eServer_` names; 726 match legacy enum names, while 1,153 have no exact legacy enum match and are not automatically routed.
- Avatar, shop, GuildMatch schedule/party-search, and other unimplemented Client flows still need receive/send serializer audits and explicit handler coverage.
- SQL migrations and live database behavior are intentionally unchanged until the Client contract demonstrates a requirement.

Do not treat the source changes as a verified R188607 gameplay release until the Release build and Client tests pass.
## 7. R188607 profile source implementation

Added a separate Agent outer mapping table with 726 exact eServer name matches (708 non-identity, 18 identity) and a Room inner translator with 259 exact eRoom name matches (all non-identity). The Agent RX/TX resolver factories now select mappings by `ClientProfileId`; RoomServer selects the matching translator for both RX and TX. Both server projects default to R188607 but continue to support R187237 when explicitly selected in settings.ini.

R188607 narrow approval lists intentionally start empty. With `EnableBroadSystemMappings=true`, the profile uses the 708 name-matched Agent pairs for compatibility testing. This is route-enablement for discovery, not proof that every handler or packet body is implemented. Room inner translation is selected independently from the same profile key.

ProtocolDump now uses a separate R188607 wire-name TSV, so R187237 sessions retain the old name table. R187237-specific generators and room audits now read the archived repository CSV instead of the active R188607 CSV. The complete user-uploaded old CSV (2,457 rows, no Wire definitions) is separately archived at `csv/archive/R187237/trgame_opcode_uploaded.csv`; the pre-existing repository CSV (2,450 rows) remains at `csv/archive/R187237/trgame_unpacked_opcode.csv`.

**Verification boundary:** exact mapping counts and key uniqueness were checked during generation. The .NET Release build and live R188607 Client test have not yet been run. No SQL procedure was changed.


## 8. R188607 GuildMatch and Room wire findings

### GuildMatch outer packets

- `eServer_GUILDMATCH_PROTOCOL` is raw **561** in R188607 and has no exact-name legacy enum match. It is routed directly to `GuildMatchR187237Handle.Handle_Protocol`; it is deliberately not aliased to logical 1306 because raw 454 is now `eServer_TALESKNIGHT_ENTER_ADVENTURE_REQ` and maps to that legacy logical value.
- The R188607 Client serializers at VA `0x140709940`, `0x140709B20`, and `0x140709DC0` show a 6-byte header (`u16 tag=6`, `u32 auxiliary=0`) followed by subcommands:
  - subcommand 0: My Guild occupation rank request;
  - subcommand 1: start rank 1, count 10;
  - subcommand 2: length-prefixed guild-name search and count 10.
- The server now parses the R188607 header separately while retaining the R187237 8-byte-header parser and the existing body-8 mode values 4/9. Subcommands 0 and 1 dispatch to existing rank handlers. Subcommand 2 is parsed and explicitly withheld because no supported GuildMatch name-search DB contract exists; the server does not fabricate a result.
- `eServer_GUILDMATCH_GET_GUILD_INFO_REQ` raw **1378** and `eServer_GUILDMATCH_MY_PARTYINFO_REQ` raw **191** have no exact-name legacy enum match and are routed directly to their existing handlers.
- Guild info ACK uses raw **1447** for R188607 (raw 646 for R187237). Latest-match list ACK uses raw **420** for R188607 (raw 1797 for R187237). Rank ACKs continue through the profile TX table: My Guild raw 280 and Rank raw 1781.
- R188607 names `eServer_GUILDMATCH_RANK_BY_SEARCH_REQ` (1655), `eServer_GUILDMATCH_SEARCH_GUILD_PARTY_REQ` (448), and `eServer_GUILDMATCH_NEXT_OFFICIAL_GAMEINFO_ACK` (1603) do not yet have complete handlers. The name-search command is fail-closed; the other flows remain deferred.

### Room packed envelope and inner packets

- The R188607 Client serializer at VA `0x1407084F0` writes packed Room outer **824** with inner `eRoom_GUILDMATCH_REGIST_MATCH_REQ` raw **1326**, which translates to existing logical 996.
- The Client serializer at VA `0x140708F02` writes inner `eRoom_GUILDMATCH_MATCH_ACTION_REQ` raw **1909**, which translates to existing logical 109. Its body is the existing 10-byte form: `u16 status + u64 partyId`; AgentServer validates the party-room binding before forwarding.
- R188607 Room outer 824 is intercepted separately; R187237 outer 1885 remains gated to the R187237 profile. The selected Room translator handles the inner opcode.
- `eServer_ENTER_ROOM_GUILDMATCH_REQ` raw **1253** is an exact-name mapped request. Its serializer at VA `0x14073AD02` retains the existing three-Int32, length-prefixed string, and 8-byte PartyID body layout, so the existing enter-room parser is reused with profile-correct diagnostics.
- R187237 raw special intercepts (1885, 80, 1642, 1306, 295, 1469, 920) are now profile-gated and cannot steal R188607 opcodes. GuildMatch traces are written to profile-separated files (`guildmatch_r187237_*.tsv` or `guildmatch_r188607_*.tsv`); room envelopes, guild-name searches, enter-room strings, and party/rank payloads are metadata-only.

### Mapping coverage boundary

The generated R188607 Agent table contains 726 exact-name entries (708 non-identity pairs, 18 identity pairs). The R188607 Room translator contains 259 exact-name pairs. New Client names without legacy enum/handler matches remain unmapped unless explicitly routed above. This is intentional: no arbitrary logical aliases are introduced where they could collide with another Client subsystem.


## 9. R188607 StatSystem write-path findings

This Client's `CTRStatSystemManager` protocol is separate from MyRoom Character Status Reset/Confirm.

### Client packet layouts recovered

- `eServer_STAT_SYSTEM_MYINFO_REQ` raw **67**: opcode only, no request body. Existing `StatSystemSp.SendMyInfo` remains the response path.
- `eServer_STAT_SYSTEM_SAVE_PAGE_REQ` raw **1470**, serializer VA `0x14070A130`: page `u32`, node count `u32`, repeated node pairs (`u32 nodeType`, `u32 selectedLevel`), then claimed remaining SP `u32`.
- `eServer_STAT_SYSTEM_SET_PAGENUM_REQ` raw **661**, serializer VA `0x14070A50F`: page `u32`.
- `eServer_STAT_SYSTEM_SAVE_TITLE_REQ` raw **1130**, serializer VA `0x14037F516`: page `u32`, then a `u16)-length-prefixed string.
- Corresponding R188607 ACK wires: MyInfo **250**, SavePage **1177**, SetPageNum **774**, SaveTitle **954**.

### Server changes

- The old `LobbyUnhandledHandle` cases replied to SavePage, SaveTitle, and SetPageNum with a generic one-int ACK. That did not persist the Client's submitted page/title state and did not match the dedicated ACK packet layouts already present in the source.
- Added `StatSystemHandle` to validate and parse each request, call the existing `StatSystemSp.SavePage` / `SetActivePage` logic, and send `StatSystemSavePageAck`, `StatSystemSetPageNumAck`, and `StatSystemSaveTitleAck`.
- Added `StatSystemSp.SaveTitle`: it transactionally replaces the page title row in `userstatsystemdetailinfo` (`fdNodeType=-1`) and updates the in-memory title cache.
- Invalid payloads or DB/validation failures now return a non-zero result instead of a false success ACK.
- SavePage ACK includes the refreshed page nodes and remaining SP; its final selected-page field is populated from the refreshed snapshot's `LastSlot`.

These are source-level changes only. Release build and live R188607 tests are still pending.
