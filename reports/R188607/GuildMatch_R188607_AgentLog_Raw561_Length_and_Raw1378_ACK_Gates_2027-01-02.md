# R188607 GuildMatch AgentServer trace — raw561 length gate and raw1378 ACK gate (2027-01-02)

## Source capture and scope

- User-provided file: `diagnostics-20270102(5).log`.
- Capture has an AgentServer start record only: `profile=R188607`, baseDirectory `C:\\Users\\PC\\Desktop\\sa\\Talesrunner-R187237-MAIN\\bin\\`.
- Connection `2c3f9c0a-000001`, session `632422862`, userNum 1. It closes at 19:56:11.095 with `ErrorClosed('An existing connection was forcibly closed by the remote host')`, while `login=True inGame=False room=0`.
- This file contains no RoomServer process/log records, no `PRF1` parse result, no raw824 packed-room request, and no ENTER_ROOM_ACK/new-room-user ACK evidence. It cannot validate the earlier Agent→Room marker or 16-byte room-ACK changes.
- No process commit/build SHA is recorded by the startup line; the baseDirectory alone does not identify which Git revision produced the running binaries.

## Observed packets

- 19:55:58.795 RX raw1378, logical1378, map=False, payloadBytes=3.
- 19:55:58.802 RX raw561, logical561, map=False, payloadBytes=11.
- 19:55:59.586 RX raw869, logical798, map=True, payloadBytes=7.
- 19:56:02.085 RX raw1590, logical1204, map=True, payloadBytes=9, followed by Agent TX raw1590/logical1204 at 19:56:02.091.
- Repeated raw1886/logical1122 Farm requests are mapped; TX raw1105/logical1958 is submitted in response paths around 19:56:02–19:56:10. This proves Agent-level Farm request/response traffic only; it does not prove a Farm room join or RoomServer entry.
- raw2372 is also received unmapped at 19:55:57.043; its R188607 native name is `eServer_SHOWLESS_POPUP_WINDOW_SET_TIME_REQ`, unrelated to room entry.

## Correct interpretation of raw561 and raw1378

Do not treat `map=False` as proof that either packet was dropped. On the verified active branch, `AgentServer/AgentServer.Network.Connection/ClientConnection.cs` explicitly intercepts raw561 and raw1378 for R188607 before the shared logical-opcode switch:

- raw561 → `GuildMatchR188607Handle.HandleProtocol(...)`.
- raw1378 → `GuildMatchR188607Handle.Handle_GetGuildInfoRequest(...)`.

The resolver's `map=False` only says there is no ordinary table translation for those special raw-dispatch routes.

### raw561 — a likely body-length/parser gate mismatch

- The capture records `payloadBytes=11` for raw561. The receive buffer includes the 2-byte opcode and final sequence byte.
- `GuildMatchR188607Handle.GetBodyLength(packet)` returns `packet.Length - 3`, therefore this captured frame implies an 8-byte body.
- Current `TryHandle` immediately returns false when `bodyBytes < 10`, before it examines headerTag, headerAux or subCommand. `HandleProtocol` then logs `R188607 GuildMatch protocol packet not recognized ... legacy_fallback=blocked`.
- This is a source/log correlation indicating the captured raw561 frame cannot enter the current parser branch if the logged payloadBytes corresponds to the exact decrypted buffer passed to it. The file does not contain the normal Serilog warning, so the runtime warning itself remains unobserved.
- Do not change the parser minimum or infer a 2-byte/4-byte subcommand from this one frame. First compare the exact Client-side raw561 writer/body contract and the AgentServer application log around 19:55:58.802.

### raw1378 — handler is reached, but no ACK submission is visible

- A 3-byte frame implies an empty body under the current framing rule, matching `Handle_GetGuildInfoRequestCore`'s expected request body.
- The shared core submits the R188607 raw ACK 1447 only when the account has a guild, `GuildMatchType` is 4 or 9, and the cached/reloaded GuildInfo has a matching guild number and non-empty guild name.
- No TX raw1447 appears in the connection's captured recent-packet list. The likely gate is therefore one of the account/mode/guild-info conditions, but this diagnostics file does not identify which one.
- Need the AgentServer Serilog line emitted by the handler around 19:55:58.795 (e.g. no guild, mode missing, guild data missing/mismatched) before changing code or DB.

## What this capture does not establish

- It does not prove whether the user was testing Farm, GuildWar, or both in this particular run.
- It does not prove that AgentServer→RoomServer carried a room-create/join message, that RoomServer accepted `PRF1`, or that the 16-byte extension was sent in ENTER_ROOM_ACK.
- It does not prove a successful GuildMatch path: raw869 is mapped but connection remains outside a room; no raw824 or room ACK appears.
- No DB, Client, resource, protocol mapping, or source code changes were made from this capture.

## Next decisive evidence

1. AgentServer application/console log for the same connection and times 19:55:58.7–19:56:00.0, to confirm the raw561 parser warning and exact raw1378 rejection gate.
2. RoomServer log for 19:55:45–19:56:15 from the same test. Correlate by session/user and look for Agent→Room profile marker parsing, room create/join, `ENTER_ROOM_ACK`, and raw664 if it recurs.
3. For the raw561 parser mismatch, re-open the R188607 Client writer/callsite for `eServer_GUILDMATCH_PROTOCOL` and compare the exact 8-byte body captured against the current 10-byte minimum. Do not relax validation speculatively.

G01 Atelier remains the active implementation queue; this is a separately recorded GuildMatch side investigation, not a priority change.


## Client executable re-check — raw561 and raw1378 packet writers

Re-opened the attached `/mnt/data/files/trgame_unpacked(1).exe` used in the previous Client analysis. SHA-256 remains `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`; ImageBase `0x140000000`.

### raw1378 is confirmed opcode-only

- Client writer at VA `0x140707E50` writes raw opcode `0x562` (decimal 1378) at the current packet offset, advances the buffer by exactly two bytes, and immediately submits the packet.
- There is no body field written by this routine. With the normal trailing sequence byte this yields the observed 3-byte decrypted frame.
- This matches the Agent log at 19:55:58.795 (`raw=1378 payloadBytes=3`) and the server handler's empty-body expectation. The no-ACK question is therefore narrowed to the AgentServer's account/mode/GuildInfo preconditions or a runtime dispatch/deployment discrepancy, not a missing Client request body.

### raw561 is a multiplexed protocol; the current R188607 parser has an apparent +2-byte contract error for its tag-6 family

The disassembly contains several distinct writer paths using raw opcode `0x231` (decimal 561):

- VA `0x140709940`: writes a 2-byte opcode, then an 8-byte value `6`, then a 4-byte zero. For the tag-6 family, the next command DWORD begins at packet offset 10 (after the 2-byte opcode plus 8-byte tag/header).
- VA `0x140709B20`: writes the same 8-byte value `6`, then DWORD `1`, a DWORD argument, and DWORD `10`. This is the rank-range-shaped writer.
- VA `0x140709DC0`: writes the same 8-byte value `6`, then DWORD `2`, a variable string field, and DWORD `10`. This is the search-shaped writer.
- In contrast, VA `0x1410FF61F` writes raw561 followed by an 8-byte value `4`, and VA `0x1411790C3` writes raw561 followed by an 8-byte value `2`. These are distinct 8-byte-body variants. Either shape is consistent with a total 11-byte frame (2-byte opcode + 8-byte body + 1-byte sequence); the metadata-only runtime capture does not preserve the body, so it cannot distinguish which value was sent at 19:55:58.802.

The active AgentServer `GuildMatchR188607Handle.TryHandle` currently:
- checks `packet[2] == 6`, `packet[3] == 0`, and DWORD at packet offset 4 == 0;
- reads the command at packet offset 8;
- validates command 0 with `bodyBytes == 10`, command 1 with `bodyBytes == 18`, and command 2 using name-length bytes at packet offsets 12–13.

For the Client tag-6 writers above, the 8-byte tag/header occupies packet offsets 2–9; the command DWORD therefore starts at packet offset 10, not offset 8. The Client writer shapes also carry two more body bytes than the server's exact command 0/1 body-length checks imply (12 vs 10; 20 vs 18). The command-2 string-length and payload offsets are likewise shifted by two bytes relative to the writer's 8-byte header. This is strong static evidence of a two-byte offset/length mismatch in the current tag-6 parser, independent of the 11-byte runtime variant.

Do not patch by merely lowering the minimum length or blindly changing offsets. First map all tag-6 subcommands and their actual writer shapes, then implement explicit bounded parsing for those variants. The captured 11-byte frame is a separate raw561 variant until its body value can be observed or its callsite traced.

## Updated proof boundary / practical next step

- A new server run is not required to make this static finding; the user has shut the servers down.
- The previous Agent-only capture still does not prove any Agent→Room handoff or RoomServer PRF1 result.
- Next source-only action: map callers/meaning of raw561 QWORD2 and QWORD4 writers, and verify the tag-6 parser against the Client writer lengths/offsets. For raw1378, inspect existing AgentServer logs persisted on disk only if available; otherwise collect the specific rejection log on the next ordinary test cycle.
- No code, DB, Client or resource changes were made in this follow-up. G01 Atelier remains the active implementation queue.

## Client caller cross-reference — raw561 QWORD families and Occupation Rank (2027-01-02)

This pass followed the previously identified Client writer addresses into their containing functions and callers. It remains a static Client/source comparison; the server is shut down and no runtime body bytes were collected.

### 1. Tag-6 is the Occupation Rank request family

The tag-6 writers are used by the Client method identified by its embedded symbol string as `GUILD_MATCH_UI::CTRGuildMatchLobbyUI::_bindBtnOpenOccupationRankUI` (containing/caller VA `0x141100A50`).

When the Occupation Rank UI is opened, the caller sends the range query first and the my-guild query second:

| Client writer VA | Packet body after raw561 | Body bytes | Meaning established by caller |
|---|---|---:|---|
| `0x140709B20` | QWORD 6, DWORD command 1, DWORD startRank 1, DWORD count 10 | 20 | Fetch Occupation Rank positions 1–10 |
| `0x140709940` | QWORD 6, DWORD command 0 | 12 | Fetch current guild's Occupation Rank |

The callback/symbol and call order establish these as Occupation Rank operations, not generic GuildMatch initialization. Existing Server methods `Handle_OccupationRankRange` and `Handle_OccupationRankMyGuild` already provide the corresponding rank queries, using rankKind 10.

#### Exact parser mismatch

The QWORD tag occupies packet offsets 2–9 (after the two-byte opcode). Therefore the command DWORD begins at packet offset 10, not offset 8.

- Current R188607 adapter reads command from offset 8. For QWORD 6 this reads the high DWORD of the tag itself (zero), not the command.
- Current command-0 condition expects bodyBytes 10; Client sends 12.
- Current command-1 condition expects bodyBytes 18; Client sends 20.
- For command 1, current start/count reads at offsets 12/16 are two bytes early; Client fields are at offsets 14/18.
- The command-2 branch's string-length read at offsets 12–13 is also two bytes early; the DWORD command occupies offsets 10–13, with the string field following it.

This is not a reason to reduce the minimum length. The adapter needs to parse the full eight-byte tag first, then read the command and any subcommand fields with explicit remaining-length checks.

The tag-6 command-2 writer at `0x140709DC0` writes command 2, a length-prefixed search string and trailing DWORD 10. No direct caller was found in this pass. This is an unresolved caller/feature boundary, not proof that the writer is unused. The Server currently withholds this search path because it has no proven GuildMatch search DB contract; retain that safe behavior until the request's live consumer and response contract are established.

### 2. QWORD 4 — lobby initialization path

The QWORD-4 raw561 writer at `0x1410FF61F` is inside the Client function whose string table identifies `CTRGuildMatchLobbyUI::showDialog requestGuildMatchGetGuildInfo` (function range `0x1410FEE10–0x1410FF7E6`).

Within this function:
1. The Client calls the raw1378 writer at `0x140707E50`, which submits only the two-byte opcode (empty request body).
2. It then writes raw561 followed by QWORD 4 and submits that separate packet.

The ordering matches the supplied diagnostic capture: raw1378 with payloadBytes 3 at 19:55:58.795, followed by raw561 with payloadBytes 11 at 19:55:58.802. The pairing makes QWORD 4 the leading explanation for the captured 11-byte raw561 frame. However, the logger did not preserve the body bytes, so the specific captured value is not directly proven.

QWORD 4's server-side semantic and expected response remain unproven. Do not map it to GetLatestMatch: Client GetLatestMatch is a separate raw1521 writer that emits raw1521 plus an Int16 matchType. The Client opcode table identifies raw420 as its GetLatestMatch ACK.

### 3. QWORD 2 — Party Channel UI path, semantics still open

The QWORD-2-only raw561 writer at `0x1411790C3` sits inside a function range `0x1411788C0–0x141179240` containing Party Channel UI symbols/resources, including:
- `map_lobby\\mapdata_event_groupmatch_party.trv`
- `gui2\\2021_EmotionIsland\\gameroom\\gameroom_Group_2021_EmotionIsland.gui`
- `GUILD_MATCH_UI::CTRGameRoomUIChannelParty::...`

The containing routine builds/updates party-room UI elements such as PlayerName, LevelIcon, Kick, Close, ReadyImg, Girl and RoomHostMark, then sends raw561 + QWORD 2 on a path guarded by a value comparison (`EBX != 0x15d`). It subsequently calls `0x14117C980`.

This firmly places the writer in the Party Channel room-UI path, but the request's exact semantic and expected response are not yet proven. The nearby Client string `CTRGameRoomUIChannelParty::onRecvGuildMatchSearchingPartyStartACK` is only a callback name; co-location does not establish that QWORD 2 is that callback's request. Do not route it to SearchingPartyStart on this evidence alone.

There is another, distinct raw561 writer at `0x1415149DF` that writes QWORD 2 followed by a length-prefixed 8-byte payload. It is not the QWORD-2-only packet above. Its containing function and direct callers differ; keep the two packet shapes separate.

### 4. Consolidated raw561 writer inventory / evidence boundary

| Writer | Shape after raw561 | Callsite/context | Status |
|---|---|---|---|
| `0x140709940` | QWORD 6 + DWORD 0 | Occupation Rank UI open | Confirmed my-guild rank request |
| `0x140709B20` | QWORD 6 + DWORD 1 + start 1 + count 10 | Occupation Rank UI open | Confirmed rank range 1–10 |
| `0x140709DC0` | QWORD 6 + DWORD 2 + length-prefixed string + DWORD 10 | No direct caller located | Writer contract known; caller/response unresolved |
| `0x1410FF61F` | QWORD 4 | GuildMatch lobby `showDialog`, after raw1378 | Context confirmed; QWORD-4 semantics unresolved |
| `0x1411790C3` | QWORD 2 | Party Channel room UI update | Context confirmed; semantics unresolved |
| `0x1415149DF` | QWORD 2 + length-prefixed 8-byte payload | Separate function/callers | Distinct packet variant; semantics unresolved |

The 11-byte raw561 frame in the user capture is compatible with either the QWORD-2-only or QWORD-4-only form. The temporal adjacency to raw1378 and the matching `showDialog` writer make QWORD 4 more likely, but the exact raw body was not captured. This pass does not identify it conclusively.

### 5. Server disposition / next safe implementation boundary

- Correct the R188607 tag-6 adapter only after implementing explicit checks for the full 8-byte tag, DWORD command at offset 10, body lengths 12/20 for the two confirmed commands, and their field positions. Preserve bounded parsing and the existing rankKind 10 core calls.
- Keep command 2 fail-closed/withheld until its caller and DB-backed search response are proven; do not fabricate a rank-search ACK.
- Keep QWORD 2 and QWORD 4 unhandled for now. Their callsites are now localized, but no matching Server request/ACK contract has been proven.
- Do not treat raw1378 + raw561 as evidence of a GetLatestMatch request; raw1521 is separate.
- No Server code, DB, Client binary, resource, opcode map, or configuration was changed in this pass. No build, automated test execution, deployment or live Client acceptance is claimed.
- G01 Atelier remains the active implementation queue; this GuildMatch protocol work remains a separate side investigation.

## R188607 tag-6 parser correction applied (2027-01-02)

Based on the Client caller proof above, the R188607-only `GuildMatchR188607Handle.TryHandle` adapter was corrected for the two confirmed Occupation Rank commands:

- Validates the full QWORD tag at packet offset 2 with `ReadUInt64LE(packet, 2) == 6`; it no longer treats the two-byte opcode plus partial tag bytes as separate header fields.
- Reads the command DWORD at packet offset 10.
- Command 0 now requires bodyBytes 12 and dispatches to the existing my-guild Occupation Rank core.
- Command 1 now requires bodyBytes 20 and reads startRank/count at packet offsets 14/18 before dispatching to the existing range core.
- Command 2 now reads its UInt16 string length at offsets 14/15, requires bodyBytes `18 + searchNameBytes`, and reads the trailing count at `16 + searchNameBytes`. It remains withheld because no GuildMatch search DB/response contract is established.
- Non-tag-6 raw561 variants (including the QWORD2/QWORD4 forms) remain unrecognized and fail-closed. No response semantics were invented for them.

Source commit: `57d33ac2d01f81f97d5dc74f659bf9d6099740e0`.

Added `tools/tests/r188607_guildmatch_occupation_rank_raw561_contract_acceptance.js` for static source-contract assertions over the tag, offsets, exact lengths, search-string bounds, and withheld search behavior. Test-file commit: `0d1a5859a830d90881ae7b105c98c78acae384ba`.

GitHub readback confirmed the updated source contains the full QWORD check, command offset 10, 12/20-byte body gates, and bounded command-2 parsing; the test file contains the corresponding assertions. This is source readback only: the JavaScript test was not executed, no C# build was run, and no live Client acceptance was performed. The running binaries have not been rebuilt or deployed.

No DB, Client executable, resource, opcode table, profile registration or G01 Atelier code was changed. G01 Atelier remains the active implementation queue; QWORD2/QWORD4 GuildMatch semantics remain open.

## 2027-01-02 — Corrected raw561 WORD2 layouts, QWORD4 mode selector, and raw1378 ordering

### 1. Correction to the earlier QWORD2 description

A full instruction-window recheck of the two non-tag-6 raw561 writers showed that neither is an eight-byte QWORD2-only body:

| Writer VA | Exact bytes after raw561 opcode | Body size | Context |
|---|---|---:|---|
| `0x1411790C3` | WORD(2) followed by QWORD(2) | 10 | Party Channel room UI routine `0x1411788C0–0x141179240` |
| `0x1415149DF` | WORD(2) followed by a 9-byte tail produced by a helper from an 8-byte source | 11 | Separate routine `0x141513A10–0x1415155DC`; exact meaning unresolved |

This supersedes the earlier shorthand calling the first one “QWORD2-only” and the second one “QWORD2 + length-prefixed 8-byte payload”. The proven wire fact is the byte widths above; semantic names for the WORD and tail are not assigned.

The first routine checks RoomKind values 143 and 185, constructs Party Channel player-row controls (including PlayerName/LevelIcon/Kick/Ready/RoomHostMark), and conditionally submits the WORD2/QWORD2 packet when its room-kind comparison is not 349. It is a Party Channel room-UI path, but the server-side consumer and expected response are still not proven.

### 2. QWORD4 is the exact 11-byte raw561 packet from the diagnostic capture

The R188607 Client writer at VA `0x1410FF61F`, inside `CTRGuildMatchLobbyUI::showDialog requestGuildMatchGetGuildInfo` (function range `0x1410FEE10–0x1410FF7E6`), writes:

- two-byte raw opcode `0x231` (561);
- an eight-byte little-endian value `4`;
- then submits the packet.

This is an 8-byte body and therefore an 11-byte decrypted frame including the two-byte opcode and trailing sequence byte.

The same Client function first calls the opcode-only raw1378 sender at VA `0x140707E50` from callsite `0x1410FF5CC`, then writes the raw561/QWORD(4) request at `0x1410FF61F`. This is the same order and size as the supplied diagnostics:
- 19:55:58.795 — raw1378, payloadBytes=3;
- 19:55:58.802 — raw561, payloadBytes=11.

Among the raw561 writer shapes identified in this R188607 executable, the observed 11-byte total frame is therefore the QWORD4 writer, not either WORD2 variant. The diagnostic did not retain body hex, but the complete Client writer inventory and exact frame size now disambiguate the writer.

### 3. Why raw1378 did not reach raw1447 ACK submission

Client raw1378 is confirmed opcode-only (empty body). The existing shared AgentServer GetGuildInfo core checks, in this order:

1. Account exists and `GuildNum > 0`; otherwise reject as `account_has_no_guild`.
2. Cached `GuildMatchType` is 4 or 9; otherwise reject as `mode_missing`.
3. Cached `GuildInfo.guildNum` matches the account GuildNum and `guildName` is non-empty; otherwise attempt `GuildHandle.GetGuildInfo(account.NickName)` and revalidate.
4. Submit raw ACK 1447 through `SendAsyncRaw`; only a successful queue submission sets `GuildMatchLobbyHandshakeReady`.

The R188607 Account selector starts at the default integer value 0. Before this change the R188607 raw561 adapter only understood tag-6 Occupation Rank requests, so it did not cache the Client's QWORD4 selector. More importantly, the Client `showDialog` callsite sends raw1378 **before** raw561/QWORD(4). Thus, for a guild account with no prior cached mode, the first raw1378 reaches the core with mode 0 and is rejected before guild-data validation or ACK submission. The following QWORD4 packet was previously unhandled, so no later mode transition/retry occurred.

This is the strongest source-backed explanation for the missing raw1447 in the supplied trace. It is conditional on the account having a guild; the no-guild and guild-data-missing gates remain independent possible rejection reasons.

### 4. R188607 server correction applied

The R188607 raw561 adapter now handles the exact 8-byte body LE64(4) as the lobby mode selector:

- Cache `Account.GuildMatchType = 4`.
- Increment `GuildMatchProtocolRevision`.
- Record `R188607_GUILDMATCH_MODE_CACHED`.
- Drain deferred raw1378 request sequence bytes and replay the empty-body GetGuildInfo core using ACK wire 1447 and each original request sequence.

To preserve the Client's raw1378-before-selector order, the shared GetGuildInfo core now defers only R188607 requests that have a valid guild account but no cached mode. The pending sequence queue is bounded to four entries. The no-guild check remains before deferral, and the existing GuildInfo validation/load plus SendAsyncRaw result gate remain unchanged.

Race handling: both mode publication/queue drain and the missing-mode recheck/enqueue use the same `GuildMatchWaitingRoomLock`. If mode 4 becomes ready before a request acquires the lock, the core immediately retries instead of enqueueing behind a completed drain. `LeaveRoomReset` clears pending sequence bytes. R187237 still follows its original immediate mode-missing rejection path.

The two WORD2 variants are recognized only for bounded diagnostics and remain fail-closed/withheld. No response semantic or ACK was invented for them.

### 5. Files and validation

Source changes:
- `AgentServer/AgentServer.Structuring/Account.cs` — per-account pending request sequence queue and reset.
- `AgentServer/AgentServer.Packet/GuildMatchR187237Handle.cs` — R188607-only bounded deferral and same-lock mode recheck; R187237 behavior unchanged.
- `AgentServer/AgentServer.Packet/GuildMatchR188607Handle.cs` — QWORD4 mode cache, deferred-request drain/replay, explicit WORD2-shape withholding, and generic unknown-packet trace.

Static source acceptance:
- `tools/tests/r188607_guildmatch_getguildinfo_mode_order_acceptance.js` added and then extended for the same-lock race condition.
- `tools/tests/r188607_guildmatch_occupation_rank_raw561_contract_acceptance.js` retained for tag-6 Occupation Rank contracts; its scope comment now distinguishes the handled QWORD4 selector from unresolved WORD2 variants.
- GitHub readback checks passed for: Account queue declaration/reset; core mode recheck and four-item bound; exact body8/LE64(4) mode cache; atomic mode publication/drain; deferred replay using the original raw1378 sequence; WORD2 body10/body11 withheld paths; and the prior tag-6 command offsets. Brace counts matched in all three modified C# files.

Relevant source commits (in branch order):
- Account queue: `f10f0c45ac96cd90670172fc4b7c1b12aba9ba02`
- R188607 GetGuildInfo bounded deferral: `87900f287e44c3ac2191905050fef2eab2d09455`
- R188607 mode selector + replay: `1df962e2e39395caf6c6f7bacf2347813bb056fb`
- Namespace correction: `0a2e3b1c9186e4c1b585802b3093b93af76ec3f9`
- Same-lock core recheck: `d4628326e45815720fd4fa7b2a71cfdefa832fa4`
- Same-lock selector cache/drain: `bae99bb384e827c55127fffb136b5e048e0d0b5e`
- Generic unknown raw561 trace: `4d213664ae8b24b8155fc55abe7b823a244d9ef5`
- GetGuildInfo mode-order test: `6fa324462ad3ba9d3bee7c628f2b354f69926bb6`, race assertion update: `07c00e46502712c2f528cbbcda02b1315b17fea7`
- Occupation Rank test scope comment: `ee6bf577a2b82eb706700fce8db23a5d48290c39`

Validation boundary: GitHub source readback and structural assertions were performed. The JavaScript acceptance scripts have not been executed; no C# build, running AgentServer deployment, live Client test, ACK client-acceptance test, or database test is claimed. Rebuild AgentServer before the next runtime test. RoomServer is not part of this specific correction.

G01 Atelier remains the active implementation priority. The GuildMatch changes are a separately saved compatibility side task.
