# Task27 — R188181 GuildMatch opcode comparison

## Scope

Compare the user-supplied R188181 `trgame_opcode.csv` against the checked-in R187237 `csv/trgame_unpacked_opcode.csv`. This is a name-to-wire comparison only. R188181 is used as a reference client; the active server target remains R187237.

## Dataset facts

| Check | R187237 | R188181 |
|---|---:|---:|
| Total opcode rows | 2,457 | 2,457 |
| GuildMatch-named rows | 62 | 62 |
| GuildMatch names present in both | 62 | 62 |
| GuildMatch names whose numeric opcode changed | 62 | 62 |
| Non-empty `Wire` descriptors in supplied R188181 CSV | — | 0 |

The 62/62 comparison covers both `eServer_GUILDMATCH_*` and `eRoom_GUILDMATCH_*` names. Every matching GuildMatch name has a different numeric opcode in R188181. This is a full renumbering of the named GuildMatch packet set, not evidence that the packet bodies changed.

## High-priority packet changes

| Packet name | R187237 wire | R188181 wire |
|---|---:|---:|
| `eServer_GUILDMATCH_GET_GUILD_INFO_REQ` | 1642 | 374 |
| `eServer_GUILDMATCH_GET_GUILD_INFO_ACK` | 646 | 1635 |
| `eServer_GUILDMATCH_GET_GUILD_INFO_FAILED_ACK` | 1518 | 583 |
| `eServer_GUILDMATCH_PROTOCOL` | 1306 | 1527 |
| `eServer_MAKE_ROOM_REQ` | 448 | 2002 |
| `eServer_GUILDMATCH_GET_PARTY_ID_REQ` | 80 | 1242 |
| `eServer_GUILDMATCH_GET_PARTY_ID_ACK` | 1991 | 123 |
| `eServer_GUILDMATCH_GET_PARTY_ID_FAILED_ACK` | 1694 | 1606 |
| `eServer_GUILDMATCH_MY_PARTYINFO_REQ` | 920 | 2019 |
| `eServer_GUILDMATCH_MY_PARTYINFO_ACK` | 1233 | 1917 |
| `eServer_GUILDMATCH_SEARCHING_PARTY_START_REQ` | 1459 | 854 |
| `eServer_GUILDMATCH_SEARCHING_PARTY_START_ACK` | 1150 | 147 |
| `eServer_GUILDMATCH_MATCH_ACTION_REQ` | 1469 | 1737 |
| `eServer_ENTER_ROOM_GUILDMATCH_REQ` | 295 | 1188 |
| `eRoom_GUILDMATCH_MY_PARTYINFO_REQ` | 1501 | 1041 |
| `eRoom_GUILDMATCH_MY_PARTYINFO_ACK` | 669 | 425 |

Correction to the earlier comparison summary: `MY_PARTYINFO_REQ` is **920 in R187237**, not 2019. **2019 is its R188181 wire**.

## What this changes for the active R187237 implementation

1. Do not copy R188181 opcode numbers into the R187237 server. The current target's raw-wire map remains based on R187237.
2. The R187237 first blocking request remains raw 1642. Its R188181 counterpart is raw 374, but that name match does not establish the ACK body or accepted result values.
3. The current R187237 raw handler explicitly consumes 1642 and sends no ACK. It also treats raw 1306 as diagnostic-only. The user trace showed 1642 and 1306 but no later room-create request.
4. R187237 already has the raw `448 → logical 775` approved mapping for `MAKE_ROOM_REQ`. R188181's corresponding wire is 2002; this is comparison evidence only.
5. The legacy server has a `GET_PARTY_ID_REQ` route that replies with the GuildMatch room ID, plus a separate `MAKE_ROOM_REQ` path for RoomKindID 79. R187237's name-matched raw `80 → logical 798` exists in the opcode table but is not currently in `ApprovedRxEntries`. The legacy response serializer emits logical ACK 706 with an 8-byte body (two 32-bit writes); R187237 names raw 1991 as `GET_PARTY_ID_ACK` with descriptor `b8`. However, TX pair `706 → 1991` is also absent from `ApprovedTxEntries`. This is a strong width/name compatibility candidate, not a runtime-confirmed exchange. Do not activate either direction until the client flow proves when raw 80 is sent and the response is expected.

## Body/ACK evidence boundary

The supplied R188181 CSV has an empty `Wire` field for every row, including all GuildMatch rows. It therefore contributes no R188181 request/response body widths or field layout.

For R187237, the checked-in CSV still describes raw 646 as `b4 b4` and raw 1518 as `b2 b2`. Those widths do not establish field meanings, values, ordering, or branch behavior. The R187237 static client evidence in Task22 also did not recover the callback's machine-code reads. The older `GuildInFoACK` serializer is a different nested Guild operation and is not a valid substitute for standalone GuildMatch ACK 646.

No ACK serializer or opcode mapping was changed in this task. Guessing a 646/1518 payload from the R188181 name table would not be justified.

## Next implementation gate

To resolve the first lobby gate without inventing protocol data, inspect the R188181 client receive handlers for raw 1635 and 583 (the counterparts of R187237 646 and 1518), then compare the exact field reads and success/failure branches with the R187237 client. The required evidence is the client executable or equivalent disassembly/decompiler output; the CSV alone cannot provide it.

After the ACK contract is known:
- add a dedicated R187237 standalone ACK serializer;
- route raw 1642 to a database-backed GuildMatch lobby-info handler;
- add source-level packet serialization tests for both success and failure;
- only then follow the client to raw 448 and verify RoomKindID 79 waiting-room creation.

## Validation

- Parsed the supplied R188181 CSV: 2,457 rows; 62 GuildMatch rows; no non-empty `Wire` descriptors.
- Compared all 62 GuildMatch names against the checked-in R187237 CSV: 62 names match and all 62 numeric opcodes differ.
- This is static CSV comparison only. No build or live-client room-entry success is claimed.
