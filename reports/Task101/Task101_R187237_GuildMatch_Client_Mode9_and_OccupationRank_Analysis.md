# Task101 — R187237 GuildMatch Client Mode 9 and Occupation Rank Analysis

Branch: `work/r187237-room-inner-opcode-compat`

Client evidence source: uploaded `trgame_unpacked.exe` (R187237 unpacked client). Analysis is read-only disassembly; no Client binary changes.

## 1. Mode 9 protocol and AgentServer cache

Client function at `0x141421D24` writes outer opcode `1306` (`eServer_GUILDMATCH_PROTOCOL`) and an 8-byte little-endian value `9`.

Current AgentServer path:

- `GuildMatchR187237Handle.Handle_Protocol` reads the complete LE64 protocol value.
- Values `4` and `9` are cached in `Account.GuildMatchType`.
- `Handle_GetGuildInfoRequest` returns the cached value in `GuildMatchGetGuildInfoAck`.

This is the lobby/occupation protocol selector. It is not the room registration party-size field.

## 2. Client room registration is a separate protocol

Client sender at `0x14068E910` constructs the room-inner request:

- Outer wrapper: `eServer_ROOM_PROTOCOL` wire `1885` (`0x75D`).
- Inner opcode: `eRoom_GUILDMATCH_REGIST_MATCH_REQ` wire `1348` (`0x544`).
- First body field: 16-bit value `3`.
- Next body field: 64-bit room reference copied from the Client object at `+0x9450`.
- When the first field is `3`, the Client appends a 32-bit zero.

Both normal GuildMatch UI and Occupation GuildMatch UI call this same sender with `edx=3` (call sites include `0x141099040` and `0x1410A3532`). They do not send `9` in this room-registration request.

Client ACK parser for `eRoom_GUILDMATCH_REGIST_MATCH_ACK` wire `300` at `0x140723950` reads:

- 16-bit value.
- 1-byte success flag.

Client handler `CTRNetEventHandler::onRecvGuildMatchRegistMatchOK` stores the returned 16-bit value and uses it in the next request.

## 3. Search-start flow to RoomServer

Client sends `eServer_GUILDMATCH_SEARCHING_PARTY_START_REQ` wire `1459` (`0x5B3`) with a 16-bit body value copied from the `REGIST_MATCH_ACK`.

Current source path:

1. AgentServer `GuildMatchHandle.Handle_LookingForGuildMatch` reads that 16-bit value.
2. AgentServer forwards it through `RM_LookingForGuildMatch` to the selected RoomServer.
3. RoomServer `GuildMatchHandle.Handle_LookingForGuildMatch` receives the value and broadcasts the corresponding `LookingForGuildMatch` packet.

RoomServer `RoomServerHandle.Handle_StartGuildMatching` uses the registration value and `ServerSettingHolder.ServerSettings.GuildMatchPartyMemberCount` to decide whether all required party members are ready. It returns the same registration value in `GameRoom_StartGuildMatching`.

Therefore the value `3` is the room-side registration/search value (party-size/readiness flow). It is not the cached GuildMatch type `9`.

## 4. RoomKind behavior

The R187237 AgentServer `Handle_GetPartyIdRequest` accepts cached GuildMatch types `4` and `9`, then uses `GameRoomHandle.Handle_JoinGuildMatch` to create the GuildMatch room.

The current path creates RoomKind `79`. The Client's GuildMatch registration ACK handler accepts the corresponding GuildMatch room kinds `79/80`. Both normal and Occupation GuildMatch UI use the same registration sender.

**Conclusion:** no evidence supports injecting `GuildMatchType=9` into the RoomServer registration value or changing RoomKind for mode 9. Doing so would overwrite the distinct Client field `3` used by the readiness protocol. Keep mode 9 on the AgentServer lobby/occupation path unless a separate RoomServer feature is proven to require it.

## 5. Newly identified unhandled Occupation Rank protocol

Client function `CTRGuildMatchLobbyUI::_bindBtnOpenOccupationRankUI` at `0x14102BA80` sends two raw `eServer_GUILDMATCH_PROTOCOL` packets:

| Client subrequest | Body after the LE64 protocol value | Total body bytes |
|---|---|---:|
| Occupation rank / my guild | LE64 `8`, then LE32 `0` | 12 |
| Occupation rank range | LE64 `8`, then LE32 `1`, LE32 start rank, LE32 count `10` | 20 |

The second sender is `0x14068FF00`; the first is `0x14068FD10`. The UI method logs `requestGuildMatchOccupation_SearchRanak`.

Current `GuildMatchR187237Handle.Handle_Protocol` only treats an exact 8-byte body with value `4` or `9` as a mode-cache request. Consequently the 12-byte and 20-byte value-`8` occupation-rank requests are currently ignored.

The Client contains `CTRGuildMatchLobbyUI::onRecvGuildMatchMyGuildRankInfo` and `CTRNetEventHandler::onRecvGuildMatchMyGuildRankInfoFailed`. The server already has rank ACK serializers and existing DB calls:

- `GuildMatch_GetRankMyGuild` / `eServer_GUILDMATCH_RANK_MY_GUILD_ACK`
- `GuildMatch_GetRankRange` / `eServer_GUILDMATCH_RANK_ACK`
- `usp_guildMatchGetRankMyGuild`
- `usp_guildMatchGetRankRange`

However, the correct `rankKind` for the Occupation Rank requests is not proven. A separate Client sender at `0x14102B900` sends the direct `eServer_GUILDMATCH_RANK_MY_GUILD_REQ` opcode with rankKind `2`. The Occupation Rank button uses the raw value-`8` protocol instead, and the shared UI response path has a distinct branch for rankKind `10`. This makes `10` a candidate for the Occupation Rank response, but the binary alone does not prove that mapping or the matching stored-procedure semantics. The stored procedure definitions/results available in the current project context also do not establish that mapping.

**Do not hardcode a rankKind yet.** Before implementing value-`8` responses, verify the rankKind semantics against the live `usp_guildMatchGetRankMyGuild` and `usp_guildMatchGetRankRange` definitions or an authoritative Client capture.

## 6. Source changes

No GuildMatch source change was made in this analysis. Mode 9 already reaches the correct AgentServer lobby flow; the RoomServer registration value `3` is a separate field. Occupation Rank value-`8` handling remains an identified feature gap pending rankKind verification.

Build was intentionally not run; Release-only build remains deferred until the planned source audit is complete.
