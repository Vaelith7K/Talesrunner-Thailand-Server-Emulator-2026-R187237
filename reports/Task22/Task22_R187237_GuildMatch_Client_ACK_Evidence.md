# Task22 — R187237 GuildMatch client ACK evidence

## Scope

Read-only examination of the supplied R187237 `trgame.exe` and the repository's `csv/trgame_unpacked_opcode.csv`. This report records only static evidence. It does not claim to have recovered the client callback implementations or the exact semantic meaning of ACK fields.

## Client binary identity

- Client: TalesRunner R187237
- File: `trgame.exe`
- SHA-256: `1f2f562c47066f1a188239d54c081f91cb7e2ebbffc027f251ba502c231d39b0`
- File size: 29,736,296 bytes

## Exact opcode table rows

The checked-in unpacked opcode CSV contains:

```csv
295,eServer_ENTER_ROOM_GUILDMATCH_REQ,
646,eServer_GUILDMATCH_GET_GUILD_INFO_ACK,b4 b4
1306,eServer_GUILDMATCH_PROTOCOL,b8
1459,eServer_GUILDMATCH_SEARCHING_PARTY_START_REQ,
1469,eServer_GUILDMATCH_MATCH_ACTION_REQ,
1518,eServer_GUILDMATCH_GET_GUILD_INFO_FAILED_ACK,b2 b2
1642,eServer_GUILDMATCH_GET_GUILD_INFO_REQ,
```

The descriptor `b4 b4` records two four-byte fields; `b2 b2` records two two-byte fields. These descriptors do not name the fields or establish their accepted values.

## Static strings found in the executable

The following are file offsets in the supplied executable (not virtual addresses):

| File offset | Exact string |
|---|---|
| `0x00C2C890` | `eServer_GUILDMATCH_GET_GUILD_INFO_REQ` |
| `0x00C36BB0` | `eServer_GUILDMATCH_GET_GUILD_INFO_ACK` |
| `0x00C2DCC0` | `eServer_GUILDMATCH_GET_GUILD_INFO_FAILED_ACK` |
| `0x00DA1160` | `CTRGuildMatchLobbyUI::showDialog requestGuildMatchGetGuildInfo` |
| `0x00DA1360` | `eServer_GUILDMATCH_GET_GUILD_INFO_ACK _showPopup_winAreaMsg (%d)(%d)` |
| `0x00E112A0` | `eServer_GUILDMATCH_GET_GUILD_INFO_ACK onRecvGuildMatchGetGuildInfo (%d)(%d)` |
| `0x00E112F0` | `CTRNetEventHandler::onRecvGuildMatchGetGuildInfoFailed` |
| `0x00E11328` | `%s(line: %d) eGuildMatchType = %d eFailedReason: %d` |

The ACK callback log format contains two decimal integer placeholders, consistent with the CSV's two four-byte fields. The static evidence does not prove the precise reads, signedness, enum values, or branch conditions in the callback.

The `eGuildMatchType / eFailedReason` format string at `0x00E11328` is a separate generic diagnostic string. It is not evidence by itself that the two fields in opcode 646 have those meanings.

The binary also contains the distinct failure callback name `CTRNetEventHandler::onRecvGuildMatchGetGuildInfoFailed`. The opcode table identifies its corresponding failed ACK candidate as raw 1518 with two two-byte fields.

## Implications for implementation

1. Raw 1642 is a lobby request initiated by `CTRGuildMatchLobbyUI::showDialog`.
2. Raw 646 is the named success ACK; raw 1518 is the named failed ACK.
3. The two-field widths are now independently corroborated by the CSV and the success ACK log format.
4. No semantic values or field names have been recovered. Do not synthesize either ACK yet.
5. The next reverse-engineering target is the client receive dispatch/callback code for raw 646 and 1518. The required proof is the actual sequence of field reads and the conditions selecting success/failure UI behavior.

## Validation boundary

- Confirmed: PE static strings, their file offsets, the exact CSV rows, and the two-placeholder success log.
- Not confirmed: callback machine-code behavior, field semantics, field values, and whether ACK 646 has any additional conditional payload outside the CSV descriptor.
- No runtime protocol behavior or successful GuildMatch entry is claimed.
