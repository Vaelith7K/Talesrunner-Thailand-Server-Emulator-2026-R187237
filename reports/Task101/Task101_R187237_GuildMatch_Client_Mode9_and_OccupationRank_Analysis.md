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

However, the correct `rankKind` for the Occupation Rank requests is not proven. The server enum `eRequestRankKind` names values `2=GUILDMATCH_FRIENDSHIP`, `3=GUILDMATCH_OFFICIAL`, and `10=GUILDMATCH_OCCUPATION`. A separate Client sender at `0x14102B900` sends the direct `eServer_GUILDMATCH_RANK_MY_GUILD_REQ` opcode with rankKind `2`. The Occupation Rank button uses the raw value-`8` protocol instead, and the shared UI response path has a distinct branch for rankKind `10`. This makes `10` a strong candidate for the Occupation Rank response, but the binary alone does not prove that the raw value-`8` subrequests must return rankKind `10` or establish the matching stored-procedure semantics. The stored procedure definitions/results available in the current project context also do not establish that mapping.

**Do not hardcode a rankKind yet.** Before implementing value-`8` responses, verify the rankKind semantics against the live `usp_guildMatchGetRankMyGuild` and `usp_guildMatchGetRankRange` definitions or an authoritative Client capture.

## 6. Get Latest Match request/ACK layout

Client sender at `0x14068E330` writes `eServer_GUILDMATCH_GET_LATEST_MATCH_REQ` wire `2051` followed by a 16-bit `matchType`. Observed call sites pass matchType values `0`, `1`, and `3`.

Client ACK parser at `0x140722E30` expects wire `1797` with:

- 16-bit matchType.
- 32-bit row count.
- Per row: length-prefixed opponent name, result byte, 64-bit timestamp.
- If matchType is `3`, two additional 32-bit values per row.

The old AgentServer dispatch incorrectly routed request wire `2051` (logical `377`) to `Handle_GuildMatch_GetRankMyGuild`. The existing `guildMatchGetLatestMatch` helper and `usp_guildMatchGetLatestMatch` already provide the first three row fields. The new ACK serializer uses raw wire `1797` and writes two zero placeholders for the conditional matchType-`3` fields because the current server result model does not expose their source values.

## 7. Other Client rank endpoints

- `RANK_BY_NUM_REQ` wire `381`, Client sender at `0x14068E4B0`: byte rankKind, 32-bit start rank, 32-bit count (`10` in the observed callers). This matches the existing `GuildMatchHandle.Handle_GuildMatch_GetRankRange` reader.
- `RANK_MY_GUILD_REQ` wire `1537`, Client sender at `0x14102B900`: one-byte rankKind (`2` in the observed direct-rank caller). Added the missing logical enum/dispatch to `Handle_GuildMatch_GetRankMyGuild`.
- Client ACK wires are `632` for My Guild Rank and `1597` for Rank Range. Existing serializers use logical opcodes `1668` and `1002`, respectively. The exact TX pairs `(632,1668)` and `(1597,1002)` were added to `ApprovedTxEntries`. The code default for `Conf.EnableTxTranslation` is true, but `Form1.ReadSettings` can override it from `settings.ini [Server] EnableTxTranslation`; verify the runtime setting is true before expecting these translations.
- `RANK_BY_SEARCH_REQ` wire `791`, Client sender at `0x14068E700`: byte rankKind, length-prefixed search string, 32-bit count (`10`). There is no current RX mapping for wire `791` and no GuildMatch-specific search DB handler. The generic `RankHandle.Handle_SearchRank` currently maps GuildMatch rank kinds `2/3/10` to the normal-rank DB path, so routing wire `791` there would be incorrect. Keep this request withheld until the correct GuildMatch search DB contract is established.

## 8. Source changes

The Mode 9 flow required no change: the Client and source agree that the RoomServer registration value `3` is separate from GuildMatch type `9`.

A separate confirmed Get Latest Match dispatch bug was corrected:

- Added `GuildMatchHandle.Handle_GuildMatch_GetLatestMatch`, which reads the Client's 16-bit `matchType` and calls the existing `usp_guildMatchGetLatestMatch` helper.
- Changed `ClientConnection` so `eServer_GUILDMATCH_GET_LATEST_MATCH_REQ` no longer routes to the My Guild Rank handler.
- Added `GuildMatch_GetLatestMatchAck`, sending the Client-confirmed raw wire ACK `1797` through `SendAsyncRaw` because this ACK is not present in the current logical opcode table.
- ACK layout follows the Client parser: 16-bit matchType, 32-bit count, then length-prefixed opponent name, result byte, and 64-bit timestamp per row. For matchType `3`, two additional 32-bit zero placeholders preserve the Client's conditional record layout. The current server DB model exposes only the first three record fields; the meaning/data source of those two optional values remains open.

Commits:
- Handler: `d96807b555030dd70891c705bd9c77a09fe50751`
- Dispatch: `d75d64913f73f11e19f15a9c558cf4a6e50193ad`
- Serializer: `ed5705f590a2dfb1155f59d3a4c36ab1a1a4eb5c`

The direct My Guild Rank request path was also completed:

- Added logical enum `eServer_GUILDMATCH_RANK_MY_GUILD_REQ = 1537` and dispatch to the existing `Handle_GuildMatch_GetRankMyGuild`.
- Added the two Client-confirmed TX approvals: raw wire `632` ← logical `1668` (My Guild Rank ACK), and raw wire `1597` ← logical `1002` (Rank Range ACK). These were already name-matched in the manifest; they are now runtime-approved and active because `Conf.EnableTxTranslation=true`.
- Regenerated the name-matched manifest so the identity request row `1537 → 1537` is represented.

Commits:
- Latest-match handler: `d96807b555030dd70891c705bd9c77a09fe50751`
- Latest-match dispatch: `d75d64913f73f11e19f15a9c558cf4a6e50193ad`
- Latest-match ACK serializer: `ed5705f590a2dfb1155f59d3a4c36ab1a1a4eb5c`
- My-rank enum: `1cfe265f272b3f4fd9688dd3cd63d025c160b05f`
- My-rank dispatch: `594898e8b09c3f1407c05966431af031e07c7cc4`
- TX approvals: `32cbcc37f2a21bfea6e231173098fbfb5d5cdb70`
- Regenerated opcode manifest: `b4c8c9c736da3b43588eff5d7702c4530d280328`

Occupation Rank value-`8` handling and GuildMatch rank-by-search wire `791` remain identified feature gaps pending rankKind and stored-procedure verification.

## 9. GuildMatch party-info inner requests

Client disassembly confirms two bodyless room-inner requests:

- `MY_PARTYINFO_REQ`: sender at `0x14068EFF0` writes outer room wrapper `1885` and inner wire `1501`, with no body.
- `OTHER_PARTYINFO_REQ`: sender at `0x14068EEBB` writes outer room wrapper `1885` and inner wire `1466`, with no body.

Client response parsers:

- `MY_PARTYINFO_ACK` wire `669` enters parser `0x140723F50`.
- `OTHER_PARTYINFO_ACK` wire `74` enters parser `0x1407239D0`.
- Both read a boolean; when true they parse a large `GuildMatchPartyInfo` object (parser `0x14074D1B0`) and associated member data. The structure includes multiple strings, a 64-bit field, and several integer fields; its full semantic mapping is not yet complete.

Server-side mismatch found:

- RoomServer previously translated `1466 → 1322` and dispatched `eRoom_GUILDMATCH_OTHER_PARTYINFO_REQ` to `Handle_ChangeGuildMatchRoomName`. That handler reads a length-prefixed room-name string and mutates the room name, while the Client request is bodyless and expects party-info response data. This dispatch was unsafe.
- RoomServer had no `MY_PARTYINFO_REQ` enum/dispatch for raw `1501`.
- The current source does not yet have a verified party-info response serializer/model for these two ACK layouts.

Safe mitigation applied: added the identity Room opcode `1501 → 1501`, added a diagnostic handler for both party-info requests, and removed the incorrect route from `OTHER_PARTYINFO_REQ` to the room-name mutation handler. This prevents the wrong handler from consuming the trailing sequence byte as a string length or changing the room name. It does **not** implement the actual party-info ACK; the Client party-info UI remains incomplete until the full struct and RoomServer data contract are mapped.

Commits:
- Room opcode enum: `4700f2f3d1d78687499e34a716fdc2ef2c59f9d4`
- Diagnostic handler: `2e00c5e14efe5151130504680145ed57237f9c4c`
- Safe dispatch: `3e4f7889ef7e2c6dcb0119b2b5a32ebe6005baf2`
- Room translator identity entry: `830297fde7b7bd8bd6525800d5dc68aaa9ada70b`

Build was intentionally not run; Release-only build remains deferred until the planned source audit is complete.
