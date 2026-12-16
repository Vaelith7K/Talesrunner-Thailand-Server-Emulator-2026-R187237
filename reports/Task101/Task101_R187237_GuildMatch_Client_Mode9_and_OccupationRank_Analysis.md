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
| Occupation rank / my guild | LE64 `6`, then LE32 `0` | 12 |
| Occupation rank range | LE64 `6`, then LE32 `1`, LE32 start rank `1`, LE32 count `10` | 20 |

The second sender is `0x14068FF00`; the first is `0x14068FD10`. The UI method logs `requestGuildMatchOccupation_SearchRanak`.

The Client's Occupation Rank senders at `0x14068FD10` and `0x14068FF00` write LE64 value `6`. The nearby immediate `8` in the disassembly is the qword field size, not the payload value. The exact request bodies are 12 and 20 bytes, respectively.

The Client contains `CTRGuildMatchLobbyUI::onRecvGuildMatchMyGuildRankInfo` and `CTRNetEventHandler::onRecvGuildMatchMyGuildRankInfoFailed`. The server already has rank ACK serializers and existing DB calls:

- `GuildMatch_GetRankMyGuild` / `eServer_GUILDMATCH_RANK_MY_GUILD_ACK`
- `GuildMatch_GetRankRange` / `eServer_GUILDMATCH_RANK_ACK`
- `usp_guildMatchGetRankMyGuild`
- `usp_guildMatchGetRankRange`

The server enum `eRequestRankKind` names values `2=GUILDMATCH_FRIENDSHIP`, `3=GUILDMATCH_OFFICIAL`, and `10=GUILDMATCH_OCCUPATION`. A separate Client sender at `0x14102B900` sends the direct `eServer_GUILDMATCH_RANK_MY_GUILD_REQ` opcode with rankKind `2`. The Occupation Rank button uses the raw value-`6` protocol instead. The shared Client rank-info renderer at `0x1410227E0` has a distinct rankKind `10` branch, and the server's `eRequestRankKind` enum explicitly names value `10` as `GUILDMATCH_OCCUPATION`. This is sufficient to use rankKind `10` for the Occupation Rank responses. The live stored-procedure implementation remains unverified; the existing GuildMatch rank procedures already accept rankKind as an input.

The Occupation Rank handler now uses the source-defined `GUILDMATCH_OCCUPATION` rankKind `10`; no stored procedure or database schema was modified.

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
- Changed the three GuildMatch DB helpers to return an execution-success flag. A stored-procedure exception now withholds the success ACK; a successful query with zero rows remains a valid empty result. No guessed failure ACK or database change was introduced.
- ACK layout follows the Client parser: 16-bit matchType, 32-bit count, then length-prefixed opponent name, result byte, and 64-bit timestamp per row. For matchType `3`, two additional 32-bit fields preserve the Client's conditional record layout using the parser's own initialized defaults (`0` and `-1`). The current server DB model exposes only the first three record fields; the meaning/data source of those two optional values remains open.

Commits:
- Handler: `d96807b555030dd70891c705bd9c77a09fe50751`
- Dispatch: `d75d64913f73f11e19f15a9c558cf4a6e50193ad`
- Serializer: `ed5705f590a2dfb1155f59d3a4c36ab1a1a4eb5c`

The direct My Guild Rank request path was also completed:

- Added logical enum `eServer_GUILDMATCH_RANK_MY_GUILD_REQ = 1537` and dispatch to the existing `Handle_GuildMatch_GetRankMyGuild`.
- Added the two Client-confirmed TX approvals: raw wire `632` ← logical `1668` (My Guild Rank ACK), and raw wire `1597` ← logical `1002` (Rank Range ACK). These were already name-matched in the manifest; they are now runtime-approved. The code default for `Conf.EnableTxTranslation` is true, but `Form1.ReadSettings` can override it from `settings.ini [Server] EnableTxTranslation`; verify the runtime setting before expecting these translations.
- Regenerated the name-matched manifest so the identity request row `1537 → 1537` is represented.

Commits:
- Latest-match handler: `d96807b555030dd70891c705bd9c77a09fe50751`
- Latest-match dispatch: `d75d64913f73f11e19f15a9c558cf4a6e50193ad`
- Latest-match ACK serializer: `ed5705f590a2dfb1155f59d3a4c36ab1a1a4eb5c`
- My-rank enum: `1cfe265f272b3f4fd9688dd3cd63d025c160b05f`
- My-rank dispatch: `594898e8b09c3f1407c05966431af031e07c7cc4`
- TX approvals: `32cbcc37f2a21bfea6e231173098fbfb5d5cdb70`
- Regenerated opcode manifest: `b4c8c9c736da3b43588eff5d7702c4530d280328`

Occupation Rank protocol value-`6` handling is implemented with rankKind `10`:

The Client's same Occupation Rank protocol also has subcommand `2`: LE64 `6`, LE32 `2`, a 16-bit byte length, legacy ANSI guild-name bytes, then LE32 count `10`. Its sender is `0x1406901C0`, called by the search UI wrapper at `0x141023C80`. The server now validates this shape and records only the string byte length/count; it deliberately withholds a rank response because there is no GuildMatch-specific search DB procedure/contract in the current source.

A separate Client sender at `0x1410A2040` also emits outer opcode `1306` with LE64 value `2` and an 8-byte body. The surrounding Client routine does not establish its semantic purpose. The server therefore continues to preserve the previous cached mode and withhold a response for value `2`; it is not treated as a new GuildMatch mode.

- The raw `1306` handler recognizes only the exact Client request bodies: 12 bytes for subcommand `0`, and 20 bytes for subcommand `1`.
- Subcommand `0` dispatches to the existing My Guild Rank query and ACK serializer with `rankKind=10`.
- Subcommand `1` reads start rank and count at the verified offsets, bounds the count to 10, then uses the existing Rank Range query and ACK serializer with `rankKind=10`.
- Database exceptions now withhold success-shaped replies; a successful empty query remains an empty result.
- Added `tools/tests/guildmatch_occupation_rank_protocol_acceptance.js` for source-contract checks. It has not yet been run against a local checkout.
- Hardened the direct Client rank readers: `RANK_BY_NUM_REQ` requires 9 body bytes plus the trailing sequence (10 remaining bytes after the opcode), My Guild Rank requires 1 body byte plus sequence (2 remaining), and Latest Match requires 2 body bytes plus sequence (3 remaining). Rank kinds are restricted to the server enum's GuildMatch values `2`, `3`, and `10`; range count is bounded to 10.

Occupation Rank implementation commits:
- Handler methods: `d09fb80b9d3631551aef1effec038fb886cc6cba`
- Raw protocol parser: `386fcb0d78f892b7c53116d9478123e214216b5c`
- Sequence-byte dispatch: `430fd45b0414699166ce9d9eb3d5e898c434336c`
- Correct Client value `6` and exact body bounds: `d761edb7eb25f4e6e96f02cb1bc96ea61cd574ed`
- Database exception guard: `ad044353b5a6ec1ebd785fafd0fc1724e1cc237a`
- Acceptance test: `359c520cc5ce5aa3e4a304d1917c6623ee438ddb`
- Direct rank request bounds and supported rank-kind validation: `1118a0958a84a1b1214005e3f5cd39426b1c9d92`
- PacketReader sequence-inclusive body bounds: `5e1336a1c90cf1a9c7e35c0a8c72c9d365c6b0b6`, `7eb3dd3fcf18ed54fb71578dfadde5e719bdb41b`
- Acceptance coverage for sequence-inclusive bounds: `3bcc7dfacb7b7e9ee2be77a6a325cc69b905f969`
- Acceptance coverage for direct rank dispatch and Client CSV ACK descriptors: `0bf6bcc43338350c12a16b22e8a7ff0b2c900c36`
- Occupation search subcommand-2 fail-closed parser: `1c7ffa798901f25526fbbe7fa2074d0747d003fb`
- Occupation search shape acceptance check: `089bb9eb12fc4f62ecd8da31805654b0982e3aad`
- Unknown protocol-value-2 preservation check: `0d9b26dcbe768067a84e419932a71eeecec7ceec`
- AgentServer project compile include for the new latest-match serializer: `9c30da177d995ae0d8791fedc504deb766d032ba`
- Latest-match conditional Client-default sentinel values: `a2922dcc13992da273af8ea86d18b36d1bfed39f`
- Acceptance checks for latest-match sentinel and project inclusion: `7208e228a645348c1758b14cf283d799ccb0c096`, `b1c2369a7a1dbdf2072197b3e751805362974c82`, `1ac351610dd75b43183caf694c50c349f5fb3fb9`

GuildMatch rank-by-search wire `791` remains unhandled because no GuildMatch-specific search DB contract is present.

## 9. GuildMatch party-info requests — implemented

### Client request/ACK evidence

Client disassembly and the R187237 opcode CSV confirm:

- Inner `MY_PARTYINFO_REQ`: sender function starts at `0x14068EFA0` and writes inner wire `1501` at `0x14068F03B`; wrapper wire `1885`, no body.
- Inner `OTHER_PARTYINFO_REQ`: sender function starts at `0x14068EE80` and writes inner wire `1466` at `0x14068EEBB`; wrapper wire `1885`, no body.
- Inner `MY_PARTYINFO_ACK`: wire `669`; Client parser `0x140723F50`.
- Inner `OTHER_PARTYINFO_ACK`: wire `74`; Client parser `0x1407239D0`.
- Both ACK parsers read a one-byte success flag. On success, both call the same party-info parser `0x14074D1B0`.
- The shared body serializer and its field order were already reverse-engineered in Task55 and existed in this branch as `R187237GuildMatchPartyInfoBodySerializer`. The earlier Task101 statement that no verified serializer existed was incorrect; this work reuses that verified body rather than inventing a new layout.

A separate outer request also exists:

- Outer `eServer_GUILDMATCH_MY_PARTYINFO_REQ`: wire `920`, no body descriptor in the opcode CSV. Client sender path at `0x141609FF0` sends the request opcode.
- Outer `eServer_GUILDMATCH_MY_PARTYINFO_ACK`: raw wire `1233`, logical enum `952`; the existing RoomServer serializer uses the same shared party-info body.

### Server fixes

1. **Inner MY request:** raw `1501` now dispatches to `Handle_MyPartyInfoRequest` and returns the existing inner ACK wire `669`.
2. **Inner OTHER request:** raw `1466` still translates to logical `1322`, but no longer enters the room-name mutation handler. It now dispatches to `Handle_OtherPartyInfoRequest` and returns a new ACK serializer on raw wire `74`. Added logical room opcode `eRoom_GUILDMATCH_OTHER_PARTYINFO_ACK = 74` and the symmetric identity entry in `R187237RoomOpcodeTranslator`; manifest count is now 259. The mirrored AgentServer `RoomOpcodes` copy was also missing `MY_PARTYINFO_REQ = 1501`; both enum copies now contain the same 266 names and values.
3. **Outer MY request:** raw `920` is intercepted before the legacy logical switch, validates an empty body and authenticated room context, then forwards only session, room ID, and sequence byte to RoomServer through the existing `AG_TO_RM_TO_User_OnlyMe` RM envelope (protocol value `38`) using reserved sentinel session `-1`; the payload carries the authenticated session and original sequence byte. This is an internal AgentServer↔RoomServer control extension, not a Client wire opcode. RoomServer verifies the session is still in the same room before sending outer ACK logical `952` / raw `1233`.
4. **Correct party selection:** RoomKind79 serves its own party as MY and the unique paired RoomKind81 party as OTHER. RoomKind81 distinguishes the host guild from `RivalGuildNum` so each side receives its own and opponent's party data correctly.
5. **Room lifetime:** paired RoomKind81 stores a `GuildMatchPartyInfoSnapshot` of the rival RoomKind79 party. This is a fallback after the source waiting room is removed. The snapshot is refreshed when the source room name or master changes. Snapshot creation is validated before pair-state mutation.
6. **Failure behavior:** missing/invalid party context returns a false success flag with no party body. Both inner requests reject unexpected body bytes; the Client request is bodyless apart from the trailing sequence byte.

### Regression coverage

Updated the GuildMatch acceptance checks for:
- raw 1501 / 1466 request dispatch;
- inner ACK wires 669 / 74 and shared body;
- snapshot storage and paired-room side selection;
- outer raw 920 bridge and outer ACK serializer;
- explicit project compile includes for the new old-style `.csproj` files.

Key commits:
- Snapshot model/storage and refresh: `34a2047fe95b41b310aa8c95018e85e9d646cdd9`, `dc7620f249bbb9024c04f47b8106afcdfbe52caf`, `265585f81059fe61ff830f1d2932fef20b4c83cd`
- Other ACK serializer: `518a45efb0e5afe5db4516d930aff806e398e671`
- Other ACK opcode and translator: `5529071af87c44ad0c73829f5675de3ce778458d`, `bebfb16947e249ea7261bf44508eff2fde45e973`
- Party-info handlers and dispatch: `184c93f89cc1c0ec7a5ab705adba834e0cf6c5ff`, `f4693e93d6341ba5ea13cb0c3753967a536d5e2c`
- Pair snapshot validation: `9771e3c78acf10aa0150fff135b08cd264f8b730`
- Outer wire-920 bridge: `17821934edc76cbac176f8bb090c557c7b97eccb`, `1a03681bcdbe12e7c72b1cddf948ae7a8b3a90b1`, `e49e59bb985e92f38655a4eef0747a15a70b2ad2`, `abd9d891f6242ab9789ee045eb2387b3842c6449`, `b583dbb0d3ec485390ce0496898198b58105ce8d`, `59974b9434ff9813e8d2438900d9e188de4377c1`, `140eb9d3478c7a7c6781386cf7264b659ee54e60` (reuses the existing OnlyMe RM envelope with sentinel `-1`; no new RMProtocol enum value)
- Outer ACK serializer: `77e6ce494a8b150a8aab20e10b3655524e92dffb`, `cdddd18855aa28b4efcf7c18555c9135c884a9ad`, `635d529ed969171079d938d1a1f5ec3ddd276dd0`, `160bec86b277298580555e5353d9db5af15b4675`, `08a8420d40a78b5b4a1ade53f49da4a605eba8c2`
- Old-style project includes: `232bd3dcacdcb7e3c53ba4d73dc831df859ac1ca`
- Mirrored RoomOpcodes alignment: `15bd4a4025b980afb23374bf06fc9ae1f1703247`, `19b7dee7b12c7e70d68f4543807d0ea0f028068c`; alignment test updated: `1131a18da5b568b226b167d80c0523d642effb1c`, `2d0588ed372c27e8293bf4dbe6b6f5fc3ec6e5bd`, `a3452eafb9761a34d5eac2155b32e4cda1fb4707`
- Regression updates: `e0ad224182a71c38da40d1c7535afdac1542e8b2`, `140eb9d3478c7a7c6781386cf7264b659ee54e60`, `fcfee60814b7811db4b42ea51e3c79a5f130bdf2`

**Runtime note:** outer logical ACK `952` → raw wire `1233` is present in the full name-matched manifest, but remains outside the narrow `ApprovedTxEntries` list. It therefore relies on the currently enabled broad system TX mapping. The inner room ACKs use the RoomServer inner translator.

Source-contract verification against the current branch fetched from GitHub: **20/20 checks passed** (Occupation Rank request shapes, search fail-closed path, direct rank dispatch and sequence-inclusive bounds, TX mappings, latest-match serializer, CSV descriptors, and project inclusion). The committed Node acceptance script is present but has not been run from a local checkout.

Build and Client runtime tests were intentionally not run; Release-only build remains deferred until the source audit is complete.
