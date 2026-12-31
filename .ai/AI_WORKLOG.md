# AI Work Log — TalesRunner R188607

This is a chronological engineering log for continuity across sessions. Append new entries; do not erase earlier findings. Record evidence and exact repository paths. Clearly label assumptions and pending checks.

## 2026-12-13 — Session initialization and context recovery

### Confirmed
- User clarified that the active project target is **TalesRunner R188607**, not R187237.
- Repository: `Vaelith7K/Talesrunner-Thailand-Server-Emulator-2026-R187237`.
- GitHub branch search confirmed the branch exists: `work/r187237-room-inner-opcode-compat`.
- The branch README begins with `TR_SERVER_20261028 (Windows / R188607 default profile)` and states that R188607 is the active default Client protocol profile while R187237 is an isolated compatibility profile.
- The README also warns that the source snapshot date/name does not represent a verified binary release and that live gameplay compatibility still requires validation.
- Inspected `AgentServer/AgentServer.Packet/StatSystemHandle.cs` on the working branch. The current `HandleSavePage` expects leading page/count, node pairs, claimed remain, repeated page, and one trailing sequence byte; it validates the layout and sends `StatSystemSavePageAck` after persistence and reload.

### Not yet confirmed
- Exact current branch HEAD SHA at the time these notes were created.
- Whether the current SavePage request layout matches every R188607 client path.
- Whether SavePage ACK serialization and live client response are correct.
- Release build result and live R188607 client test result.

### Actions taken
- Added this internal context file and the companion chronological work log under `.ai/`.
- No game source code was changed in this initialization step.

### Next actions
1. Verify current branch HEAD and inspect recent commits before code edits.
2. Trace the StatSystem SavePage ACK serializer and persistence implementation.
3. Compare request and ACK structures against the R188607 client/packet evidence.
4. Update this log after each meaningful investigation or change.

### Follow-up inspection — 2026-12-13

- Confirmed the two note files were created successfully on the working branch:
  - `.ai/AI_PROJECT_CONTEXT.md`
  - `.ai/AI_WORKLOG.md`
- The note initialization made documentation-only commits; no game source was modified.
- Attempted to locate the SavePage ACK and persistence implementation using likely paths:
  - `AgentServer/AgentServer.Packet/Send/StatSystemSavePageAck.cs`
  - `AgentServer/AgentServer.Packet/StatSystemSetPageNumAck.cs`
  - `AgentServer/AgentServer.Packet/StatSystemSp.cs`
  These guessed paths returned 404. Do not keep assuming these paths; locate the actual files through repository tree/code search or project structure before further analysis.
- GitHub code search did not return indexed matches for `R188607` or `StatSystemSavePageAck`; this is an indexing/search limitation, not evidence that the symbols are absent.
- Latest known commit created during this note setup: `f771804bd999277982f4d74f1538386ded7065cb`. Verify branch HEAD before making source changes.

### Immediate next step

Locate the real ACK serializer and `StatSystemSp` implementation paths from the repository tree/project files, then inspect their full contents and compare against the R188607 client evidence. Do not modify StatSystem code until this trace is complete.

## 2026-12-13 — StatSystem ACK, TX boundary, and dispatch audit

### Confirmed mapping evidence
- R188607 manifest CSV plus generated opcode table confirm:
  - SavePage: RX 1470 -> logical 90; TX logical 1541 -> wire 1177.
  - SetPageNum: RX 661 -> logical 81; TX logical 707 -> wire 774.
  - SaveTitle: RX 1130 -> logical 479; TX logical 742 -> wire 954.
  - MyInfo: RX 67 -> logical 186; TX logical 1490 -> wire 250.
- `ClientConnection.EncryptPacket` resolves logical -> raw TX through the connection's `Profile.Tx` before framing/encryption. `SendAsync(NetPacket)` uses the translated path; `SendAsyncRaw` intentionally bypasses it.
- R188607 narrow ApprovedRx/ApprovedTx lists are empty. Broad map is generated from all non-identity R188607 manifest entries. Source defaults for ClientProfileId/RX/TX/broad mode are R188607/true/true/true, but settings.ini can override them. Actual deployed settings.ini is not available in this repo inspection, so runtime gate state is unknown.

### Critical finding: StatSystem inbound handlers are not wired
- Full `ClientConnection.cs` inspection shows `HandleReceived` dispatches through `switch ((Opcodes)num)`, but the file contains no `StatSystem` references or StatSystem switch cases.
- The handler implementation exists in `AgentServer/AgentServer.Packet/StatSystemHandle.cs`: `HandleSavePage`, `HandleSetPageNum`, and `HandleSaveTitle`.
- `StatSystemSp.SendMyInfo` exists in `AgentServer/AgentServer.Packet.Send/StatSystemMyInfoAck.cs`, but no receive-switch route calls it either.
- Therefore the request serializers and mappings can be correct while the feature still fails because no inbound handler is reached. This is a confirmed source-level routing gap, not a live-client diagnosis.
- Current ACK body in `StatSystemMyInfoAck.cs` is known from source, but SavePage ACK receive-side layout in the R188607 client remains unaudited. Do not claim the ACK is correct yet.
- Current repository tree does not contain a distinct StatSystem SavePage acceptance script; previous note wording about an updated static assertion was not confirmed.

### Next actions
1. Add the missing four inbound routes (MyInfo, SavePage, SetPageNum, SaveTitle) in the Agent receive switch, using the existing handlers and ordinary `SendAsync` TX mapping path.
2. Add a focused static acceptance check proving each route exists and the mapping direction is as expected.
3. Inspect the R188607 client receive-side ACK parsers before changing ACK body serialization.
4. Consolidate and perform Release build later, after the related StatSystem audit/change set is complete. Live-client verification remains pending.

## 2026-12-13 — Wire StatSystem requests into Agent receive dispatch

### Change made
- Added four cases to the main `switch ((Opcodes)num)` in `AgentServer/AgentServer.Network.Connection/ClientConnection.cs`:
  - `eServer_STAT_SYSTEM_MYINFO_REQ` -> `StatSystemSp.SendMyInfo(this, b)`
  - `eServer_STAT_SYSTEM_SAVE_PAGE_REQ` -> `StatSystemHandle.HandleSavePage(this, packetReader, b)`
  - `eServer_STAT_SYSTEM_SET_PAGENUM_REQ` -> `StatSystemHandle.HandleSetPageNum(this, packetReader, b)`
  - `eServer_STAT_SYSTEM_SAVE_TITLE_REQ` -> `StatSystemHandle.HandleSaveTitle(this, packetReader, b)`
- This uses the existing handlers and keeps ACK packets on ordinary `SendAsync(NetPacket)`, which passes through `Profile.Tx.Resolve` in `EncryptPacket`.
- No StatSystem ACK body serializer or database behavior was changed.

### Regression guard
- Added `tools/tests/r188607_statsystem_dispatch_acceptance.js`.
- Checks include the four dispatch cases, repeated-page SavePage parse, ACK logical opcode writers, TX resolver path, eight R188607 request/ACK raw-to-logical manifest entries, and logical failure ACK opcodes.
- In-memory source assertions against fetched branch files passed **16/16**. A separate enum collision check found no duplicate logical values for the four added request cases.
- Important verification boundary: this is not yet a local execution of the committed Node script, not a C# Release build, not a MariaDB test, and not a live R188607 client test.

### Pending
1. Audit R188607 client receive-side ACK parsers for MyInfo/SavePage/SetPageNum/SaveTitle; especially SavePage ACK body.
2. Verify the user's runtime settings.ini has R188607 and RX/TX/broad mapping gates enabled.
3. Run the committed acceptance script in the local repository, then consolidate all StatSystem-related changes before Release build.

## 2026-12-13 — Correction: default fallback already routes StatSystem

### Correction to the earlier dispatch conclusion
- The initial audit searched only for direct StatSystem cases inside `ClientConnection.cs` and incorrectly concluded that the handlers were unreachable.
- Full dispatch review showed the default branch calls `PackedAckMap.TrySendEmptyAck(this, num, packetReader, b)` first, then `LobbyUnhandledHandle.TryHandle(this, num, packetReader, b)`.
- `PackedAckMap` already intercepted MyInfo, SavePage, SetPageNum, and SaveTitle. Its SavePage inline parser shadowed the newer `LobbyUnhandledHandle -> StatSystemHandle.HandleSavePage` path, so the repeated-page parser correction committed in `32f6112` was not active at runtime.
- A temporary direct-switch route was committed, then immediately reverted after discovering the fallback path. The net change to `ClientConnection.cs` is zero; do not restore those direct cases.

### Integration fix now made
- `PackedAckMap` SavePage branch now delegates to `StatSystemHandle.HandleSavePage(client, reader, last)`.
- `StatSystemHandle.HandleSavePage` now sends the existing post-save `eServer_GET_USER_CHARACTER_ATTR_ACK` and `GET_AVATAR_ACK` after its SavePage ACK, preserving the refresh side effects that the old inline PackedAckMap branch performed.
- MyInfo, SetPageNum, and SaveTitle remain on their existing first-stage PackedAckMap implementations. Their duplicate second-stage LobbyUnhandled cases remain shadowed; no behavior change was made to them.
- The current SavePage ACK uses `snapshot.LastSlot` as the selected/last-slot field. The old inline branch echoed the request's final repeated-page value. This semantic difference must be checked against the Client ACK parser before calling the ACK body correct.

### Regression guard and verification
- Reworked `tools/tests/r188607_statsystem_dispatch_acceptance.js` to verify the actual fallback order and the SavePage delegation into the R188607-aware parser.
- In-memory assertions against the fetched current source passed **17/17** checks, including the eight R188607 raw/logical mapping pairs.
- This was not a local execution of the committed Node test, not a C# build, not a DB test, and not a live Client test.
- The R188607 binary was located in Library as `trgame_unpacked(1).exe`; its SHA-256 was computed as `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`, matching the Client SHA recorded in the existing SavePage request audit. This establishes the exact binary used for the next ACK reverse-engineering pass.

### Commits
- Temporary direct switch route (reverted): `08726795af0392084431391c3c66fa66fc7aa094`; revert `87d3fa1b5f0f1b9969e8f7d5849c5f9f2931945f`.
- Preserve SavePage refresh side effects: `54203c382e647b199c1cee26deaa3d8db8c137b7`.
- Delegate active PackedAckMap SavePage path: `2613a0c5f60353226318126dbf63d9c4fadfe530`.
- Rework static acceptance runner: `fa6ddc34597a35b4573705f938d4e8b9a389e748`; scope correction `5fea6391842d0bff0599da630c3f8fe3dbca8f3d`.

### Next
1. Reverse trace R188607 client receive-side ACK parsing for SavePage and MyInfo using the SHA-verified executable.
2. Verify whether the SavePage ACK selected/last-slot field should be the saved snapshot slot or echoed page value.
3. Run the committed Node acceptance runner in the local repository; then perform a consolidated Release build after the StatSystem change set is complete.

## 2026-12-13 — Client ACK callback reconnaissance (partial)

### Binary identity
- Located Library file `trgame_unpacked(1).exe`, size 50,590,720 bytes.
- Computed SHA-256: `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`, matching the SHA in `reports/R188607/StatSystem_SavePage_Request_Audit.md`.
- PE32+ x64, ImageBase `0x140000000`.

### Callback evidence
- `strings` and disassembly show manager callback labels and references:
  - `CTRStatSystemManager::onRecvStatSystem_MyInfo_OK`, callback body near `0x1403849B0).
  - `CTRStatSystemManager::onRecvStatSystem_SaveMyInfo_OK`, callback body near `0x140384E10).
  - `CTRStatSystemManager::onRecvStatSystem_SetPageNum_OK`, callback body near `0x140385100`.
  - Failed callback wrappers include MyInfo near `0x14161BEA0`, SaveMyInfo near `0x14161C000`, SetPageNum near `0x14161C320`, and SaveTitle OK/Failed near `0x14161C0B0` / `0x14161C1D0`.
  - `CTRNetEventHandler::onRecvStatSystem_PayPageResult_ACK` callback label is referenced near `0x14161C3D0`.
- SaveMyInfo OK callback processes the selected page's node/value collection and a remaining-point value from an already-parsed object. SetPageNum OK callback stores the page argument into manager state and refreshes UI.
- These are downstream callbacks. I have **not** yet located/traced the raw packet receive parser that reads ACK bytes into these structures. Therefore the exact SavePage ACK field order and trailing selected/last-slot semantics remain unverified.
- No ACK serializer was changed based on this partial callback inspection.

## 2026-12-13 — Resume: raw StatSystem ACK parser investigation

### Continuity check
- Re-read current branch `work/r187237-room-inner-opcode-compat`; current head at start of this pass: `928db8fbcff7c2c1cc496cc4b4c0c295718411d7`.
- Re-fetched current `PackedAckMap.cs`, `StatSystemHandle.cs`, `StatSystemMyInfoAck.cs`, `ClientConnection.cs`, acceptance test, and request audit.
- Confirmed active receive order is `ClientConnection -> PackedAckMap -> LobbyUnhandledHandle`; SavePage branch in PackedAckMap delegates to `StatSystemHandle.HandleSavePage`. No direct switch route was added.
- Confirmed SavePage parser still checks payload length `count * 8 + 9`, reads repeated page, validates equality, and on success sends SavePage ACK then Character Attribute ACK and Avatar ACK.

### Binary identity and tooling
- Materialized exact Library executable `trgame_unpacked(1).exe`, 50,590,720 bytes.
- SHA-256 rechecked: `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`.
- PE32+ x64, ImageBase `0x140000000`; `objdump` is available. Capstone, LIEF, pefile, and radare2 are not installed.

### Callback-level findings (not raw parser proof)
- MyInfo manager callback body `0x1403849A0`; event wrapper calls it from `0x14161BE07`.
- SaveMyInfo/SavePage manager callback body `0x140384E10`; event wrapper `0x14161BF50` calls it from `0x14161BF6C`.
- SetPageNum manager callback body `0x140385100`; event wrapper calls it from `0x14161C292`.
- SaveTitle event wrappers observed around `0x14161C0B0` (OK) and `0x14161C1D0` (Failed).
- SaveMyInfo manager callback receives an already-parsed structure, reads remaining SP at object offset `0x18`, and iterates an 8-byte node/value sequence bounded by object offsets `0x00` and `0x08`. It updates the selected page's manager state. It does not reveal the wire packet layout.
- Corrected an earlier false lead: `0x140383950` in the event wrappers is a manager/singleton accessor/initializer, not the raw network parser.
- An event-wrapper function pointer table is visible near file offset `0x1F52F80`; the wire-opcode-to-parser mapping has not been identified.

### Result
- No server ACK serializer changes made.
- SavePage ACK body and final selected/last-slot field remain unverified at the raw receive parser.
- No Release build, Node acceptance execution, or live Client test performed in this pass.

### Next
1. Locate the network receive dispatcher entry for SavePage ACK wire opcode `1177 (0x499)` and follow it to the parser that invokes the SaveMyInfo event wrapper.
2. Record every read operation/width and order, including result/page/count/node pairs/remain/trailing slot.
3. Audit MyInfo ACK wire `250` and SetPageNum ACK wire `774`.
4. Only after raw parser evidence is complete, change ACK serialization if required.

### Additional SavePage ACK serializer/callback comparison
- Re-fetched the active ACK serializer. Current success body is logical ACK opcode, result 0, page, node count, node/value pairs, page remaining SP, final integer parameter (`snapshot.LastSlot` from the active handler).
- Client SaveMyInfo manager callback `0x140384E10` receives the page as its second argument and a parsed object pointer as its third; it reads remaining SP at offset `0x18` and iterates the vector-like node/value range at offsets `0x00` and `0x08`.
- The callback does not visibly consume a field at object offset `0x1C`. This does not establish whether the raw parser consumes or ignores the final ACK integer.
- Legacy server code echoed the request's repeated page as the final ACK integer; current code sends `snapshot.LastSlot`. This remains unverified. No serializer change made.


## 2026-12-13 — SaveMyInfo event-wrapper disassembly (one step deeper)

### What was inspected
- Re-materialized the exact Library Client binary and verified it remains the 50,590,720-byte `trgame_unpacked(1).exe` previously SHA-verified as `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`.
- Disassembled the Client event-wrapper region around `0x14161BF50`, `0x14161C000`, `0x14161C0B0`, and `0x14161C1D0`.

### Confirmed observations
- The SaveMyInfo wrapper at `0x14161BF50` calls `0x140383950` to obtain manager/context, then calls `0x140384E10` at `0x14161BF6C`. At that call, the wrapper passes the context in RCX, result/status in EDX, and the pre-parsed data pointer in R8.
- Therefore `0x140384E10` is a downstream manager/UI callback, while `0x14161BF50` is an event wrapper that forwards already-parsed arguments. Neither function reads the raw ACK packet bytes.
- The SavePage event wrapper at `0x14161C000` is a separate wrapper; it uses the corresponding manager/event callback dispatch path. SaveTitle OK/Failed wrappers are nearby.
- A contiguous `.rdata` pointer region contains several of these event-wrapper addresses. It is consistent with an event-handler callback table/vtable, but I have not proven that it is the network opcode dispatch table. Treat it only as an event-wrapper pointer table until its owner and xrefs are established.

### What remains unresolved
- No reliable direct xref from this event-wrapper pointer region to the raw network receive dispatcher has been established.
- The parser that consumes SavePage ACK wire `1177 (0x499)` and constructs the callback's parsed data object is still not located.
- Consequently, the final SavePage ACK integer (server currently sends `snapshot.LastSlot`; legacy branch echoed the request page) remains unverified.

### Verification boundary
- No source changes or ACK serializer changes.
- No Release build, committed Node test execution, DB test, or live Client test.

### Next step
- Identify the raw receive dispatcher and its opcode-to-parser route for SavePage ACK wire `1177`. Start from the Client's generic packet receive/dispatch path and correlate the registered event callback rather than assuming the event wrapper table is the opcode table.


## 2026-12-13 — Expanded mandate: full R188607 system readiness audit

### User direction
- User explicitly instructed: inspect and complete all systems so every part works and the server is ready to open. Scope is now the whole R188607 solution, not only StatSystem.

### Repository state verified
- Confirmed the active branch `work/r187237-room-inner-opcode-compat` is identical to commit `4653e1c2f9f560f530bab810944c59743e66ed70` at the start of this pass (compare status: identical, ahead 0, behind 0).
- Read `README.md` and `TR_SERVER.sln`. The solution contains seven projects: LocalCommons, AgentServer, CommunityAgentServer, LoadBalanceServer, RelayServer, RoomServer, TRServerSetup.
- README identifies MariaDB 10.4.28, .NET Framework 4.8, Release/Any CPU build, and explicitly warns that broad opcode mapping is compatibility-test mode rather than proof of handler coverage or packet-body correctness.

### New StatSystem findings from active source
- Re-fetched `PackedAckMap.cs`, `LobbyUnhandledHandle.cs`, `StatSystemHandle.cs`, and `StatSystemMyInfoAck.cs` from the active branch.
- SavePage is routed from PackedAckMap into `StatSystemHandle.HandleSavePage`.
- SetPageNum and SaveTitle remain handled by inline PackedAckMap branches, so the dedicated SetPageNum/SaveTitle handlers in LobbyUnhandledHandle are shadowed.
- Active SetPageNum inline branch clamps invalid page values and sends Character Attribute + Avatar ACKs plus an asynchronous profile refresh. Dedicated handler has stricter payload/page validation and does not reproduce those side effects. Must reconcile deliberately, not simply replace one with the other.
- Active SaveTitle inline branch updates in-memory title and calls `usp_StatSystem_SetPageTitle`, but catches a DB exception and still sends a success ACK. Dedicated handler calls transactional `StatSystemSp.SaveTitle` and returns failure ACK on exception. The inline path also preserves legacy page 0 title behavior. This is a confirmed persistence/ACK consistency concern; exact Client page-0 behavior and failure ACK parser still need checking.
- MyInfo serializer carries a source comment labelling its format R186632. It has not yet been proven to match the R188607 Client receive parser.
- SavePage ACK's final selected/last-slot integer remains unresolved from the prior Client reverse-engineering pass.

### Scope / readiness policy
- The full audit will include login/session, profile/avatar/stats, inventory/storage/equipment, shop/cash/payment, missions/quests/attendance/events, guild/friends/mail/community, room lifecycle and game modes/rewards, GuildMatch, relay/network transport, database schema/procedures/events, configuration/setup/deployment, and logs/observability.
- For each feature, record mapping, dispatch, parser, state/persistence, ACK evidence, build status, runtime status, and live Client status separately. A mapping or handler stub is not evidence of a working feature.
- No source code was modified in this pass. No Node acceptance test was run, no C# Release build was run, no MariaDB integration test was run, and no live Client test was run.

### Next actions
1. Finish StatSystem audit and reconcile SetPageNum/SaveTitle active fallback behavior with the dedicated handlers without losing proven side effects or page-0 compatibility.
2. Build a domain coverage matrix from all seven projects and the R188607 outer/inner opcode manifests.
3. Audit startup dependencies (login/session, Agent/LB routing, account/profile/avatar/inventory) before room gameplay.
4. Audit RoomServer packed envelope/inner mapping, GuildMatch, game modes, and rewards.
5. Audit CommunityAgentServer, RelayServer, DB schema/procedures/events, TRServerSetup, and runtime configuration.
6. Add focused regression checks, then perform the consolidated Release build and staged live Client verification.


## 2026-12-13 — R188607 opcode and project inventory

### Mapping counts verified from generated source
- AgentServer outer manifest: 726 name-matched entries, 18 identity and 708 non-identity; no duplicate raw or logical keys in the manifest.
- Broad RX/TX mapping set is generated from all 708 non-identity entries. Approved RX/TX lists are empty. This broad mapping is explicitly a test mode; it does not certify handler or serializer coverage.
- RoomServer R188607 inner translator declares 259 matched eRoom names with forward and reverse maps. Exact name match does not certify body semantics.

### Architecture inventory verified from solution/project files
- Seven solution projects: LocalCommons, AgentServer, CommunityAgentServer, LoadBalanceServer, RelayServer, RoomServer, TRServerSetup.
- AgentServer includes distinct handler modules for avatar/item/shop, quests/missions/attendance/events, guild/GuildMatch, room bridge, farm/fishing, game modes, community and StatSystem.
- RoomServer includes room lifecycle, MyRoom, AvatarLock, item, farm/fishing, game modes, GuildMatch, inner opcode translation, and room-to-Agent bridge.
- CommunityAgentServer handles profile/community network paths; LoadBalanceServer handles client entry/routing; RelayServer handles UDP relay and registration.

### Interpretation
- The source has broad opcode coverage and a substantial number of domain modules, but there is no proof yet that each R188607 opcode reaches a correct handler or that every response body matches the Client.
- Do not flip broad mapping off or change profile defaults as a shortcut: first inventory explicit raw/special paths, handler dispatch, and runtime expectations. A production-safe approved map can only be derived after tests and evidence.

### Next
1. Finish StatSystem active-path and ACK review.
2. Build opcode-to-handler coverage reports for AgentServer and RoomServer, separating handled, stubbed, intentionally ignored, unmapped, and special-raw paths.
3. Continue service startup and account/login/profile dependency audit.


## 2026-12-13 — Preliminary outer request dispatch scan and stub flags

### Scan method and limitation
- Parsed the 726 entries in the R188607 outer manifest and selected 325 names ending in `_REQ` or `_PROTOCOL`.
- Searched exact enum-name references in `ClientConnection.cs`, `PackedAckMap.cs`, and `LobbyUnhandledHandle.cs`: 301 were referenced and 24 were not.
- This is a **preliminary source scan only**, not a missing-handler verdict. It does not yet include all dedicated handler files, enum aliases, numeric special cases, or service bridges. Example: `PieroOlympicHandle.TryHandle` is invoked by LobbyUnhandledHandle and contains opcode names not repeated in the top-level dispatcher.

### Confirmed behavior worth deeper review
- `LobbyUnhandledHandle.TryHandle` first calls `PieroOlympicHandle.TryHandle`.
- Current `PieroOlympicHandle` returns canned info/points/shop/level-up/join ACK packets. For shop buy and join party it reads at most one int and sends an ACK; no purchase/party persistence or transaction is visible in this handler. Treat Piero Olympic as a likely stub until another service/state path is proven.
- Lobby fallback consumes several requests without sending a response, including SUCCESS_JUDGEMENT, Quest Interrogation requests (the grouped block), and Oneday Buff load (comment explicitly says empty buffs are consumed without a response). Confirm Client behavior before changing these.
- `PackedAckMap` maps many otherwise-unhandled requests to generic PackedEmptyAck responses. For each such pair, determine if a zero/empty response is valid for the R188607 Client or whether the feature is incomplete.

### Next
1. Extend the dispatch scan to include all dedicated handler files and numeric/alias routes; produce a precise per-opcode status rather than a simple string-reference count.
2. Prioritize features with state-changing requests that currently return canned ACKs or no response.
3. Use R188607 Client serializer/parser evidence to implement only the active feature contracts; preserve intentionally unsupported/unused legacy features with explicit documented status.


## 2026-12-13 — StatSystem SaveTitle transactional live-path fix

### Source change
- Changed the active `PackedAckMap.TrySendEmptyAck` SaveTitle branch to delegate to `StatSystemHandle.HandleSaveTitle(client, reader, last)`.
- Removed the inline parser and direct `usp_StatSystem_SetPageTitle` invocation from that live branch.
- The dedicated parser validates the exact R188607 frame length and calls `StatSystemSp.SaveTitle`, which performs a DB transaction, commits before mutating the account title cache, and allows page 0 for the legacy title row.
- The dedicated handler sends the existing `StatSystemSaveTitleAck` on success and a failure ACK on parse/DB failure. Success ACK serializer body itself was not changed.

### Regression guard
- Updated `tools/tests/r188607_statsystem_dispatch_acceptance.js` to assert live delegation, strict request framing, page-0 compatibility, and transactional DB semantics.
- Manual source assertions against the fetched branch passed **7/7** focused checks.

### Verification boundary
- This was manual evaluation of assertions against remote-fetched source, not execution of the committed Node test.
- No C# Release build, MariaDB integration test, or live R188607 Client test was run.

### Deliberately not changed
- SetPageNum remains in the inline PackedAckMap branch. Its current path performs Character Attribute + Avatar ACKs and a delayed MyRoom profile refresh; the dedicated handler currently lacks those side effects. Preserve this behavior until the route is refactored with those side effects and Client semantics verified.
- SavePage ACK and MyInfo ACK raw Client receive parsers remain unlocated/unverified.


## 2026-12-13 — R188607 Room/GuildMatch dispatch audit

### GuildMatch outer and packed-room routing
- The R188607 outer GuildMatch table contains 16 mapped entries. Eight request opcodes are direct ClientConnection cases; three additional special raw requests are explicitly intercepted before the legacy switch: wire 561 protocol, wire 1378 Get Guild Info, and wire 191 My Party Info.
- R188607 packed room uses outer wire 824. GameRoomHandle.Handle_PackedRoomWrap recognizes inner registration wire 1326 and match-action wire 1909; the match-action body is validated as Int16 status + Int64 PartyID before forwarding to RoomServer.
- R188607 inner mappings verified: wire 1326 -> legacy 996 eRoom_GUILDMATCH_REGIST_MATCH_REQ; wire 1909 -> legacy 109 eRoom_GUILDMATCH_MATCH_ACTION_REQ.
- RoomServer.AgentServer.Handle_RoomPacket translates through profile-selected RoomOpcodeTranslator, rejects unmapped opcodes (fail-closed), rewrites the inner opcode, and dispatches registration/match action to the respective RoomServer handlers.
- The R188607 Get Guild Info ACK is raw 1447 with two Int32 fields (matchType, failedReason) plus sequence. Source comments explicitly mark client semantics provisional. Client receive-side proof is still missing; do not claim this handshake fully verified.

### Preliminary Room dispatch scan
- R188607 Room translator has 259 mapped entries. 127 entries have request/request-like suffixes; 99 of these names appear as direct cases in RoomServer.AgentServer.cs; 28 are not direct cases.
- The unmatched group includes server notifications and request-like names such as Siege Mode base change, in-game portal enter, select random instance team, Runlympic race end, and newer round-based game requests. Some may be intentionally unhandled or dispatched through aliases/other paths; no final missing-feature classification yet.

### Next
1. Inspect every unmatched Room request against RoomOpcodes aliases, Client use, and handler modules; classify as handled, intentionally unsupported, or missing.
2. Verify GuildMatch 1447 ACK with Client raw parser and test the entire waiting-room flow on R188607.
3. Continue room lifecycle and game-mode dispatch coverage, including game start/end/rewards and room item/portal interactions.


## 2026-12-13 — Room inner request gaps narrowed

- Refined the 28 unmatched request/request-like translator entries against RoomOpcodes.cs and RoomServer.AgentServer.Handle_RoomPacket.
- Seven mapped request names are confirmed to have no direct RoomServer dispatch case: Siege Mode base changed (wire 513), In-Game Portal enter (1322), In-Game Portal active (1628), Select Random Instance Team (1723), Runlympic race end (2198), Round start (2257), Round alive (2260).
- These names do exist in RoomOpcodes.cs, so the gap is not just missing enum aliases. GameModeHandle contains no portal, Runlympic, round-start, or round-alive handlers. AssaultModeHandle has assault-related methods but no direct Siege base-change dispatch.
- This is a high-priority candidate gap list, not yet a final defect verdict. Check Client-side callsites/actual feature availability and packet body contracts before adding dispatch or inventing ACKs.
- The remaining unmatched names include many *_NOTIFY packets; classify directionality first.


## 2026-12-13 — Startup Boot failure guards

### Defect and fix
- Found that LoadBalanceServer, CommunityAgentServer, RelayServer, and RoomServer called a bool-returning Boot() but ignored its false result.
- On malformed/missing settings or DB initialization failure, these processes could continue into ActorSystem/listener setup with empty or default endpoint values.
- Added if (!Boot()) { return; } to all four entry points. AgentServer Form1 already guarded Boot() and was not changed.

### Regression guard
- Added tools/tests/r188607_startup_boot_guard.js covering the four service entry points.
- Manual source assertions passed 9/9 (four live-source guards plus five test-script checks). This is not actual Node execution.

### Verification boundary
- No C# Release build or service startup/runtime test has been run in this pass.


## 2026-12-13 — Shop character duplicate-repair atomicity

### Finding
- ShopHandle.BuyItemCheck catches a MySQL Duplicate entry from usp_shopBuyProductItemDescNum_New and calls TryCompleteCharacterBuyAfterDuplicate.
- The repair helper creates three related records: tblAvatarUserCharacter, tblAvatarCharacterSetting, and EssenAvatarItemCPKRef. Before this change they were independent autocommit writes. If a later insert failed, earlier writes could remain, leaving a partial character grant/setting state.
- The path can return success when the helper returns true, so partial state was a correctness risk.

### Change
- Wrapped the ownership query and all three related writes in one MySQL transaction.
- Commit happens before returning true. Any exception rolls back and is rethrown to the existing outer catch, which logs and returns false.
- No shop price, currency, purchase procedure, or item-grant semantics were otherwise changed.

### Regression guard and verification
- Added tools/tests/r188607_shop_character_repair_transaction.js.
- Manual source assertions against fetched branch source passed **8/8** after correcting the COUNT(*) assertion pattern.
- The committed Node test was not executed. No C# build, MariaDB integration test, or live Client purchase test was run.
- Confirm DB engine/transaction support and deployed procedure behavior before treating this path as runtime-verified.


## 2026-12-13 — New Attendance dispatch false-positive cleared

- Initial scan saw NEW_ATTENDANCE_RECV_REWARD_REQ in PackedAckMap's generic request/ACK dictionary and raised a possible stub concern.
- Full method inspection confirmed an explicit opcode branch earlier in TrySendEmptyAck routes the request to AttendanceHandle.Handle_NewAttendanceReward and returns before generic ACK handling. The dedicated reward handler is reachable.
- No duplicate route or source change added. The remaining Attendance runtime blockers are deployment-specific schedule file contents, reward group data, usp_giveItemByDescNum compatibility/transaction behavior, and table engine/permissions.


## 2026-12-13 — Shop scope boundary and Avatar/Mission/Attendance route scan

- Re-stated the scope of the Shop transaction correction: it only makes TryCompleteCharacterBuyAfterDuplicate's three related repair writes atomic. It does not make the entire purchase stored procedure or a multi-item request atomic, and it does not prove whether the procedure partially mutates state before throwing Duplicate entry.
- BuyItemCheck opens one MySqlConnection per item and invokes usp_shopBuyProductItemDescNum_New with four Int32 parameters. R188607 procedure body, transitive procedure calls, transaction ownership, and deployed engine/schema still require exact DB evidence and staging tests. A prior R187237 Task14 report/dump is historical, not proof for the current R188607 deployment.
- ShopHandle.Handle_BuyItem's current parser reads count-driven 56-byte item records. R187237 historical 69-byte capture mismatch is not transferable to R188607; retain the body-layout blocker until an R188607 capture or Client serializer proves it.
- Verified explicit routes for avatar request/bag, Shop purchase, storage list/gift/receive, MyRoom, mission list and legacy attendance. New Attendance info routes through the alias case; New Attendance reward is explicitly routed by PackedAckMap to AttendanceHandle before the generic ACK map. No code change required.
- PieroOlympicHandle is a likely feature stub: fixed ACKs for info/points/shop/level-up/join; buy and join only consume an optional Int32, with no visible DB or party operation. Do not treat as ready if the event is expected to be exposed.
- Mission/event status and other PackedAckMap padded ACKs remain protocol/data-contract verification items; ACK emission alone is not completion.


## 2026-12-13 — StatSystemHandle compile inclusion fix

- Investigated reported CS0103 errors for `StatSystemHandle` in `PackedAckMap.cs` and `LobbyUnhandledHandle.cs`.
- Confirmed `AgentServer.Packet/StatSystemHandle.cs` exists and declares `namespace AgentServer.Packet`, matching both callers.
- Root cause: legacy explicit-item `AgentServer.csproj` omitted the source file from its `Compile` items.
- Added exactly one `Compile Include="AgentServer.Packet\\StatSystemHandle.cs"` entry next to the other packet handlers.
- Re-fetched the project file and verified the include exists exactly once.
- Verification boundary: no Release build or local `Talesrunner-R187237-MAIN` checkout inspection was possible in this pass. The user must sync this commit or add the same Compile item locally; successful compilation remains unverified.


## 2026-12-13 — R188607 Protocol Diagnostics name-table loading

- Runtime evidence showed `wireNameTable= rows=0`, which caused every Raw Opcode label to report `NAME_TABLE_ABSENT` even when the raw-to-logical translator was functioning.
- Confirmed `tools/trgame_client_opcodes_R188607.tsv` contains wire 1597 as `eServer_AUCTION_SCHEDULE` (`CSV_UNIQUE`). Its missing Logical label is a separate Agent enum/dispatch question and must not be conflated with the missing wire-name table.
- Updated `ProtocolDump.LoadWireNames` to search from `AppDomain.CurrentDomain.BaseDirectory` (including the deployed `tools` subfolder) before the existing working-directory fallbacks. If no valid table loads, `NameTableError` now records a clear missing-table diagnostic.
- Added the R188607 TSV as AgentServer project Content, linked to `tools\\trgame_client_opcodes_R188607.tsv` and copied to output with `PreserveNewest`, so Debug/Release output includes the file in the expected relative location.
- Expanded AgentServer startup logging to print the name-table load error alongside path and row count.
- Source changes committed in three commits: `7b53fed697659fb0f34898edd174fb6099e2add1` (loader), `83cb32858f722a5bca87e57e6549d4d5da3e9b76` (startup diagnostics), and `fe9650119d372cc2f11fc2abd717b4f4d9cd4d06` (project content deployment).
- Verification boundary: source and project edits are committed; no C# Release build, deployed-folder inspection, or live Client runtime test has been performed in this pass. Next validate the output contains `tools\\trgame_client_opcodes_R188607.tsv` and startup reports a nonzero row count, then inspect whether logical 1597 has a valid Agent enum/handler route.


## 2026-12-13 — R188607 Game Option GET request mapping

- Runtime trace confirmed raw 1652 is `eServer_GAME_OPTION_GET_REQ`, while Agent logical enum has the existing handler alias `eServer_GetGameOption = 653` (not a same-name enum member).
- Verified `ClientConnection.cs` dispatches logical 653 to `LobbyHandle.Handle_GetGameOption`; that handler emits `GameOptionGetAck`, whose logical 815 has the R188607 wire mapping 812→815.
- Added an explicit documented compatibility alias entry `1652→653` to `R188607OpcodeTable.All`. This feeds the existing gated broad test mapping set; it does not add an authorized manifest approval. Expected broad RX mapping count increases by one when built from this branch.
- Raw 1597 remains identified as `eServer_AUCTION_SCHEDULE`, but no corresponding Agent enum/handler has been found; it remains unimplemented and must not be mapped speculatively.
- No build or live runtime test performed after this source edit.


## 2026-12-13 — R188607 Room dispatch audit and fail-closed diagnostics

### Confirmed
- Compared `RoomServer/RoomServer.Structuring.Opcode/RoomOpcodes.cs`, `R188607RoomOpcodeTranslator.cs`, and `RoomServer/RoomServer/AgentServer.cs`.
- Seven translated R188607 Room requests have no receive-switch dispatch case:
  - wire 1723 -> logical 591 `eRoom_SELECT_RANDOM_INSTANCE_TEAM_REQ`
  - wire 513 -> logical 1171 `eRoom_SIEGE_MODE_BASE_CHANGED_REQ`
  - wire 1628 -> logical 1657 `eRoom_IN_GAME_PORTAL_ACTIVE_REQ`
  - wire 1322 -> logical 787 `eRoom_IN_GAME_PORTAL_ENTER_REQ`
  - wire 2198 -> logical 2203 `eRoom_Runlympic_RACE_END_REQ`
  - wire 2257 -> logical 2262 `eRoom_ROUND_START_REQ`
  - wire 2260 -> logical 2265 `eRoom_ROUND_ALIVE_REQ`
- The Room receive switch previously had no default branch, so translated-but-unhandled messages could disappear without a diagnostic.
- R188607 `eServer_USE_ITEM_BY_BUTTON_REQ` maps wire 2064 -> logical 1121, but there is no dedicated Agent handler in the active receive dispatch. The comparison R186937 server also has no matching receive case or ItemHandle method; do not treat this as a new R188607 regression.
- Logical 771 is `eServer_NEW_ATTENDANCE_RECV_REWARD_REQ`, not UseItemByButton. Its attendance path is consumed by `PackedAckMap.TrySendEmptyAck` before `LobbyUnhandledHandle`; the old case 771 in LobbyUnhandledHandle was stale, unreachable, and incorrectly emitted the UseItemByButton ACK.

### Changes committed
- `RoomServer/RoomServer/AgentServer.cs`: added a fail-closed default warning for translated Room opcodes without a handler. It records profile, user, room, logical opcode/name, packet length, and remaining bytes; it does not synthesize an ACK or mutate room state.
- `AgentServer/AgentServer.Packet/LobbyUnhandledHandle.cs`: removed the stale logical-771 UseItemByButton stub.
- `tools/tests/r188607_protocol_profile_acceptance.js`: added checks for the seven mapped-but-undispatched Room requests, diagnostic logging, and distinction between logical 771 and R188607 wire 2064 -> logical 1121.
- Added `reports/R188607/R188607_Room_Dispatch_Gap_Audit.md` with the evidence and verification boundary.

### Verification boundary
- Changes were committed to `work/r187237-room-inner-opcode-compat`.
- The static acceptance script has not yet been executed in the user's local checkout.
- No Release build or live R188607 test has been run. Do not describe these changes as build-verified or client-verified.
- Next: run the updated acceptance script, then continue the system-by-system receive/ACK audit. Do not implement the seven Room handlers or UseItemByButton until Client-side packet layouts and behavior are evidenced.


## 2026-12-13 — R188607 Tower of Ordeal outer-to-room dispatch correction

### Confirmed route gap
- R188607 manifest maps GETITEM wire 2098 -> logical 2106 and GET_QUIZBOX wire 2100 -> logical 2108.
- Opcodes.cs identifies 2106/2108 as those outer requests; RoomOpcodes.cs uses the same logical values as eRoom_GetBox and eRoom_GetBox2.
- RoomServer already implements both handlers. They parse box ID/type, and GetBox2 additionally parses a length-prefixed answer; validate TowerEventJoined and room box state; grant reward through usp_TowerEvent_GiveReward; and send TowerEvent_GetBox_ACK.
- AgentServer previously dispatched only GetBoxList (2111) to RoomServer UserGetItemInfo. It had no outer receive cases for 2106 or 2108. This was a real Agent-to-Room forwarding gap, not a missing RoomServer gameplay handler.

### Source correction
- Added outer switch routes in ClientConnection: logical 2106 -> TowerEvent.Handle_GetBox -> RoomServer eRoom_GetBox; logical 2108 -> TowerEvent.Handle_GetBox2 -> RoomServer eRoom_GetBox2.
- Added forwarding wrappers in AgentServer TowerEvent.cs. They preserve complete packet bytes and forward using the account session and RoomServer ID. A guard rejects forwarding unless the account is in-game and has a valid RoomServer ID.
- Refactored the existing GetBoxList forwarder to share the same guarded helper.
- RoomServer remains responsible for request parsing, box validation, reward grant, and ACK. No duplicate Agent-side parser or guessed ACK was introduced.
- Updated the R188607 static acceptance runner with assertions for both routes and the RoomServer handlers.

### Verification boundary
- Source mapping and both ends of the forwarding path were inspected.
- The committed Node acceptance runner has not been executed in a local checkout in this environment.
- No Release build or live Client test has been run.


## 2026-12-13 — R188607 Shop / Inventory / Avatar route audit

- Confirmed manifest-to-dispatch routes: Inventory bag 94->80 to ItemHandle, item list 1081->799 to ItemHandle, Avatar Lock save 487->592 and load 2000->767 to AvatarLock, Shop category 1689->1292, and purchase 1693->142 to ShopHandle.
- Confirmed corresponding response mappings in R188607OpcodeTable: bag ACK 1843->1435, item-list ACK 1425->530, category ACK 914->971, purchase ACK 963->656.
- Classified Wishlist as incomplete: request dispatches to UnknownHandle/UnknownPacket3, whose response is only the Wishlist ACK opcode plus constant 0L.
- UseItemByButton remains a confirmed mapped-but-unhandled request: wire 2064->logical 1121. No body layout was established, so no handler or ACK was guessed. Old R186937 comparison source also lacked a handler.
- Extended static acceptance checks to pin these routes and preserve the two known gaps.
- Verification boundary: source-level only; no local execution of the acceptance runner, Release build, database transaction, or live Client test.


## 2026-12-13 — R188607 Inventory bug-path regression audit

- Preserved the earlier Owner scope: only Item Cube Store and Equip/Unequip remain BUG targets; Cube Receive, Bag, Item Detail, Costume Bookmark, Experience/Level, Avatar Appearance were PASS; player-to-player Trade is NOT APPLICABLE.
- Confirmed R188607 mappings and dispatch: Cube info 525->610, open 1295->1470, accept 265->890, storage list request 962->988 / ACK wire 732->logical 993, equip/unequip 51->1956 / ACK wire 1381->logical 1408.
- Existing Cube Store guard refuses count != 1 before usp_itemcube_accept; storage-list serializer remains connected to MyRoomHandle.
- Existing ItemOnOff sends state updates only after DB success (Lobby ACK or Room update); refusal does not fabricate success. Missing ownership data and unequip persistence remain separate open issues.
- Extended R188607 static acceptance checks; no production code or DB object changed. Full local runner, Release build and live R188607 Client test remain unperformed.

- Further verified the in-room Equip/Unequip success chain: Agent wraps the update; R188607 Room mapping 1364<->1878 is present; RoomServer dispatches to MyRoomHandle, ACKs the owner and broadcasts. Added static assertions. This is source-only and does not establish a Room refusal ACK contract.

## 2026-12-13 — Refresh item 58018 ownership evidence

- Corrected a stale comment in `MyRoomHandle.ItemOnOff`: the missing-row explanation was historical (2026-11), while the Owner supplied a current row on 2026-12-10: `tblAvatarUser(fdNum=4, fdUserNum=1, fdItemDescNum=58018, fdCharacter=0, fdExp=0, fdExpireDateTime=NULL, fdCount=1, fdUsing=1, fdGotDateTime=2026-11-23 01:33:40)`.
- This confirms the row exists but does not prove the live `usp_item_On` ownership helper accepts it. Next trace `usp_item_On -> usp_hasUserItem -> EssenAvatarItemCPKRef/item-position` and the relevant C# resolution callers.
- No DB mutation, stored-procedure edit, ownership change, or fake equip ACK was made or authorized.


## 2026-12-13 — R188607 full Client system inventory baseline

- Established the active Client target from the exact supplied artifact `trgame_unpacked(1).exe`: 50,590,720 bytes, SHA-256 `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`, PE32+ x64, image base `0x140000000`.
- Kept the older R187237 `trgame_unpacked.exe` separate as a comparison artifact (49,935,360 bytes; SHA-256 `caa4328d361ede1756525f198a17c5834a78d0f9ae6354213b96580fc1f95922`). Do not mix raw opcode numbers or packet layouts across the two Clients.
- Audited the active R188607 opcode inventory: 2,457 unique entries (1,879 Agent outer, 556 Room inner, 22 Relay/UDP/other). Separately inspected Client symbol/class strings and GUI/resource roots; Community protocol is a separate namespace and is not represented as Agent/Room rows in this CSV.
- Added `reports/ClientAudit/R188607_Client_System_Inventory.md` with 91 Client system domains and explicit evidence/status boundaries, including Talesbook as a distinct feature from generic item on/off and MyRoom.
- Added `reports/ClientAudit/R188607_Client_Audit_Roadmap.md` with per-system evidence requirements, analysis batches, and a dependency-first proposed development sequence. Owner selects the actual implementation order; this increment authorizes no feature implementation.
- Existing bounded Server source audits are recorded as partial coverage only: MyRoom/StatSystem/GuildMatch Client disassembly, Shop/Inventory/Avatar routes, Cube Store and Equip/Unequip, Attendance routing, Tower of Ordeal forwarding, and Room dispatch gaps. They do not constitute complete Client-side reverse engineering of all systems.
- No production C# handler, opcode mapping, SQL procedure, or runtime setting changed. No Release build or live Client/server test was performed in this documentation increment.


## 2026-12-13 — Client system value-versus-effort assessment

- Added a provisional value/effort assessment to `reports/ClientAudit/R188607_Client_Audit_Roadmap.md` for all eight top-level Client groups.
- Highest compounding-return areas: (1) Character/Avatar/Inventory-backed equipment/MyRoom/Costume/Stat, (2) Inventory and item lifecycle, and (3) shared Room lifecycle plus one complete standard mode. Attendance/simple missions/collection claims are the strongest likely quick-win cluster after reward and inventory persistence are reliable.
- Platform/login/lobby is prerequisite infrastructure, but since the project already reaches lobby, recommendation is to audit and close proven gaps rather than rewrite working paths.
- Social/Community and broad Events/Mini-games are valuable but higher effort due to separate transports, many independent state/DB contracts and one-off rules. Client-only rendering/input/audio are not automatically Server work.
- Proposed first playable vertical slice: existing login/lobby verification → account/inventory → character/avatar state → common room lifecycle → one standard mode → result/reward → bounded attendance/simple missions.
- This is a provisional planning assessment, not a measured time estimate or implementation authorization. Exact ROI depends on the complete Client serializer/receiver, Server handler and DB contract audit.
- No production code, opcode mapping, SQL or runtime configuration changed. No Release build or Client/server test was performed.


## 2026-12-13 — Owner-selected Foundation Win → Quick Win strategy

- Owner approved replacing the earlier standalone ROI-first ranking with a dependency-first strategy: prioritize Foundation Wins by how many downstream Quick Wins they unlock.
- Active order: (1) Lobby Core + Lobby Event, (2) Account / Player Data, (3) Inventory + Item Lifecycle, (4) Currency + Economy Transactions, (5) Event / Reward Framework, (6) Character / Avatar / Stat, (7) Social / Community, (8) Room / Gameplay.
- Auction is the concrete dependency example: the new R188607 Client exposes its entry through Lobby Event UI, so Lobby navigation/Event entry and the actual Client-to-Server route must be established before Auction listing/bid/buyout work.
- Updated the Client Audit Roadmap with the foundation order, Auction dependency path, execution policy and authorization boundary. Inventory now points to the same priority order.
- This is a planning/documentation update only. No production code, opcode mapping, SQL, runtime setting, Release build or live Client test was changed/performed. Owner approval of the order is not blanket authorization to implement all systems; first execution target is Lobby Core + Lobby Event and requires explicit implementation authorization.


## 2026-12-13 — Lobby Core + Lobby Event foundation execution started

- Owner explicitly authorized work on the first Foundation Win: Lobby Core + Lobby Event.
- Located and re-verified the exact R188607 executable in the Library; SHA-256 matches the project inventory: `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`.
- Binary evidence confirms `EventChannelRenewalUI`, its `script/EventChannelRenewal/Main/EventChannelRenewalUI.data` resource, the direct Auction System UI `gui/lobby/Auction/AuctionMain.gui`, `Auction_System::AuctionMain`, and `Auction_System::CTRAuctionSystemManager`.
- Kept direct Auction System separate from the TR Auction/EventChannelRenewal nested protocol and Nickname Auction.
- Server audit confirms the R188607 name-matched RX table currently has no `eServer_EVENT_CHANNEL_*` or direct `eServer_AUCTION_*` entries and ClientConnection has no dedicated dispatch for these families.
- Confirmed a raw 2170 collision: Client names raw 2170 `eServer_TR_Auction_PROTOCOL`; no R188607 RX pair intercepts it; OpcodeRxResolver returns unknown raw values unchanged; ClientConnection then interprets logical 2170 as `eServer_THANK_OFFERING_PROTOCOL`. The Client disassembly spot-check of `CNetClientManager::request_AuctionRegist` at VA `0x140170d20` shows outer 2170 and nested subcommand 10; attendance-result request at `0x14016f6c0` uses nested subcommand 6.
- Existing `LOBBY_QUEST` / `QUEST_EVENT_INFO_NOTIFY` packets and `CompetitionEventHandle` / Season Channel routes are separate older systems, not the EventChannelRenewal UI implementation.
- Detailed report: `reports/R188607/R188607_Lobby_Event_Foundation_Audit.md`.
- No production C# source, opcode map, SQL or runtime configuration changed. No Release build or live Client test performed. Next work is to recover the exact EventChannelRenewal bootstrap request/ACK and direct Auction request/ACK body contracts before adding profile-specific routes; no guessed parser or success ACK will be added.


## 2026-12-15 — Mission Helper vs Collection Renewal configuration boundary

- Revalidated the current branch head before work: `b7922460eb7138e4975fda3ae8f44669c51bb839`. The existing Mission crosswalk and validator context-pointer addendum are present. The Context file's older "Current work stream" section still describes StatSystem; the latest Mission reports and this entry supersede that stale section.
- Rechecked the SHA-verified R188607 Client executable and found separate resource loader paths:
  - Collection Renewal ObjectInfo string VA `0x141CC4730`, loader callsite `0x14007FC1A`, containing function `0x14007FB50`, called from `0x141462401`.
  - Collection Helper CategoryInfo string VA `0x141CD1980`, loader callsite `0x1400F51C8`, containing function `0x1400F5160`.
  - Collection Helper StepInfo string VA `0x141CD1A50`, loader callsite `0x1400F45E4`, containing function `0x1400F4580`.
  - Helper setup path `0x1400F2E38` calls StepInfo loader and `0x1400F2E3E` calls CategoryInfo loader. ObjectInfo is on a separate loader/call path.
- Fetched the actual external configuration files from `Vaelith7K/TalesRunner-R188607-Server-Research` main and confirmed distinct schemas:
  - Helper CategoryInfo: `fdCategory,fdMissionNum`.
  - Helper StepInfo: `fdMissionNum,fdMissionStep,fdAchievedPoint`.
  - Collection Renewal ObjectInfo: object number/type/name/model/sound.
  - Collection Renewal SettingInfo: collection/map/object/type/point/time/duplication.
  - Collection Renewal RankReward: rank -> reward item number.
- This confirms that Collection Renewal ObjectInfo/RankReward is not an evidenced reward source for Collection Helper Mission Reward Step. Do not bridge them by naming similarity or overlapping feature theme. AchievedPoint is a progression threshold, not a reward identifier.
- No production Server source, SQL, packet mapping, handler, or runtime setting changed. No build or live-client test was run.
- Detailed report: `reports/R188607/R188607_Mission_CollectionRenewal_Config_Boundary_Addendum.md`.
- Next exact target: continue tracing the owner/constructor of the Mission validator context object and compare it with the Group/GroupList loader context. Then trace any downstream descriptor/mission reward lookup that could expose a real Helper reward source; keep reward grant implementation blocked until that source and ACK/transaction contracts are proven.


## 2026-12-15 — Mission parser context identity refinement

- Re-disassembled loader function `0x141722EB0` and confirmed Condition Group and Condition Group List parsing occur in two branches of the same function.
- The function preserves its incoming parent pointer in RDI, loads RBX = [parent+0x08] for the Group parser `0x14171DA90`, then reloads RBX = [RDI+0x08] for the GroupList parser `0x14171E8E0`. Therefore both parsers receive the same runtime context pointer for one invocation of this loader.
- This narrows the previous open question: Group and GroupList do share a parser context; what remains unproven is whether the validator caller at `0x141722BD3` supplies the same parent object to `0x1417242E0` as the object passed into loader `0x141722EB0`.
- Updated `reports/R188607/R188607_Mission_Validator_Context_Pointer_Addendum.md` with the refinement. No production source, SQL, build, or runtime behavior changed.
- Next: trace the parent-object owner/dataflow into the validator caller and compare it to the parent passed into the shared Group/GroupList loader. Do not assign semantic labels to the validator's second lookup tree until that identity is established.


## 2026-12-15 — MissionRewardInfo shared-context correction

- Reopened the earlier claim that `EssenMissionRewardInfo.txt` belongs to an unrelated Mission manager. Static disassembly disproves the "separate context" portion of that claim.
- Singleton accessor `0x141722140` returns manager object `0x142B648D0`; initialization `0x141722280` stores the shared context created by `0x14171D6A0` at manager `+0x08`.
- Common loader `0x141722EB0` parses ConditionGroup (`0x14171DA90`), GroupList (`0x14171E8E0`), MissionRewardInfo (`0x14171F790`), and MissionInfo (`0x141720480`) using the same `[manager+0x08]` context.
- MissionRewardInfo parser inserts into context `+0x40`; MissionInfo parser inserts descriptor records into `+0x50` and resolves associated GroupList data from `+0x30`. CategoryInfo loader `0x1400F5160` uses the same singleton/context and resolves its second parsed integer (schema field `fdMissionNum`) against the MissionInfo tree at `+0x50`.
- The research repo config files show all 103 CategoryInfo Helper MissionIDs also exist in MissionInfo and MissionRewardInfo. There are 640 matching MissionRewardInfo rows across all 103 IDs (320 class 100, 320 class 2904). Schema: `fdMissionNum,fdClass,fdRewardID,fdAmount,fdMissionStep`.
- Client helper `0x141727570` reads the shared context `+0x40` MissionRewardInfo tree by key and copies its node vector to an output object. The Reward Step builder `0x1400F8830` itself still does not directly call this helper or read `+0x40`; direct consumption in the Helper claim path remains unproven.
- Therefore supersede the previous statement that MissionRewardInfo is wholly disconnected/separate-context. Current classification: **strong candidate reward catalogue, not yet proven as the Helper Reward Step grant source**. Do not infer class semantics or ACK record transformation.
- Detailed report: `reports/R188607/R188607_MissionRewardInfo_SharedContext_Candidate_Addendum.md`. Collection Renewal remains separate.
- No production Server source, SQL, handler, or runtime behavior changed; no build/live test.
- Next exact step: trace caller/virtual dispatch for `0x141727570` and determine whether its 20-byte entries feed the Helper Reward Step response/ACK or only UI/preview. Then map class/selector semantics from actual dataflow.


## 2026-12-15 — Validator and parser context object identity closed

- Traced the actual Helper validation call chain: `0x1400F0EB8` calls singleton accessor `0x141722140`; `0x1400F0EED` passes the returned pointer to `0x1417224E0`; wrapper `0x1417224E0` calls `0x1417227F0` with the same RCX; `0x1417227F0` stores RCX in RBX and passes it to Validator `0x1417242E0` at `0x141722BD3`.
- The common resource loader `0x141722EB0` also uses the same `0x141722140` singleton accessor and derives parser context from `[manager+0x08]`.
- Therefore the validator and parser paths share the same runtime manager/context object for the observed Helper validation route. This supersedes the prior unresolved parent identity note.
- Updated `reports/R188607/R188607_Mission_Validator_Context_Pointer_Addendum.md`.
- Remaining: trace who populates context root `+0x00`, which the Validator's second lookup uses; then continue MissionRewardInfo consumer tracing. No server/SQL/build/runtime changes.


## 2026-12-15 — MissionRewardInfo Collection Helper UI consumer traced

- Revalidated branch ref before this increment: `work/r187237-room-inner-opcode-compat`, HEAD `cbc82caeca009ff7b5a7783d3f6362a54e04f342`.
- Traced accessor `0x141727570`: it searches shared context `+0x40` by MissionID and copies the associated 20-byte record vector to the caller.
- Found a concrete Collection Helper progression/UI consumer at `0x1400F81E4` inside routine `0x1400F7630`. It obtains MissionID from the Helper mission array, calls the accessor, iterates records at 0x14-byte stride, and filters record DWORD `+0x10` against the selected/current step index.
- Corrected an easy-to-make dataflow error: the filter value is the step index loaded from `[rsp+0x50]` (`0x1400F774D -> 0x1400F8224)), not the separate mapped AchievedPoint DWORD returned by `0x1400F30F0). The latter remains a separate StepInfo value.
- The UI consumer branches on class DWORD values 100 and 2904. In the class-100 branch, the second DWORD is used in a separate configuration lookup. This confirms Client-side Helper UI consumption of MissionRewardInfo; it does not yet prove the records are the authoritative grant instructions in the Reward Step claim-success path.
- Cross-checked the external research files: 103 Helper MissionIDs; 640 matching MissionRewardInfo rows (320 class 100, 320 class 2904); the fifth source field `fdMissionStep` contains indices matching the selected-step filter. Source blobs: RewardInfo `254e3c29f064cb6b3764d1a50cf101227a540690`, StepInfo `fabc22506918cc9015439e2a7cd5a8342c28642d`, CategoryInfo `5f115adf89abef74c815b5898b1a74f920f99857`.
- Kept the distinction between UI/preview and claim/grant semantics. No reward handler, ACK serializer, SQL schema, or transaction was inferred.
- Root `context+0x00` remains unresolved. Constructor initializes it; identified parsers populate `+0x10/+0x20/+0x30/+0x40/+0x50). The separate ConditionGroupDesc path inspected uses shared `+0x20` for lookup and an object-local destination, not proven `context+0x00` population.
- Detailed report: `reports/R188607/R188607_MissionRewardInfo_Helper_UI_Consumer_Addendum.md`.
- No production C# source, opcode table, SQL, or runtime configuration changed. No build, runtime test, or live Client verification performed.
- Next exact work: (1) find the writer/owner of shared `context+0x00` used by the validator; (2) classify the remaining `0x141727570` callers and trace whether the Helper UI-selected records are forwarded into the Reward Step success callback/ACK transformation. Keep mutating Reward Step implementation blocked until the grant and transaction path is proven.


## 2026-12-15 — Reward Step request and MissionRewardInfo record layout closed

- Revalidated branch before this increment: `work/r187237-room-inner-opcode-compat`, HEAD `9adb15faf8d272716537ef377e02f330487936e0`.
- Identified Client request routine `0x1400F8830` from its exact log string `CTRCollectionHelperMissionManager::RequestMissionGiveRewardStep (%d)(%d)`.
- Primary request raw opcode is `0x0673` / 1651. Payload after the 16-bit opcode is 12 bytes: MissionInfo descriptor DWORD `+0x0C` (semantic name unresolved), MissionID, and selected/current StepIndex.
- The same sender conditionally emits a second opcode-only packet `0x05A9` / 1449 when Client setting `EnableMissionSystem` is not the string `false`. Candidate mapping in `R188607OpcodeTable` is raw 1449 -> logical 1777 `eServer_GUILD_MISSION_GET_USER_GUILD_MISSION_REQ`; existing dispatch calls `Mission.Handle_GetGuildMissionList`. The mapping is not approved (approved RX/TX lists remain empty), so do not activate it without direction/dispatch evidence.
- Closed the MissionRewardInfo 20-byte record mapping by tracing parser `0x14171F790` called for `script/mission/EssenMissionRewardInfo.txt`: tree key = fdMissionNum; record +0x00=fdClass, +0x04=fdRewardID, +0x08=fdAmount, +0x0C=zero reserved, +0x10=fdMissionStep. The Helper UI consumer's filters and class branches now align with the parsed schema.
- Client UI usage: class 100 uses fdRewardID in item/config lookup; class 2904 uses fdAmount in a UI format with resource key `MSG_POINT_BY_ACHIEVE`. These do not prove server grant semantics.
- Client CSV contains Reward Step request 1651, success ACK 836 (`b8 b4`), failure ACK 1851 (`b8 b2`). Current Server legacy enum/dispatch lacks the Reward Step-specific names/case; old `eServer_MISSION_GIVE_REWARD_REQ` handler is not proven equivalent.
- Success ACK callback `0x1415EC0D0` uses a separate 20-byte vector. Do not equate it with MissionRewardInfo records by stride alone.
- No Server code, opcode approvals, SQL, or config changed; no build/runtime/live Client test.
- Detailed report: `reports/R188607/R188607_MissionGiveRewardStep_Request_Record_And_Sidecar_Addendum.md`.
- Next: trace shared validator context `+0x00` writer; prove raw 1449 mapping/direction; map MissionInfo descriptor `+0x0C`; trace ACK vector fields and the reward-grant transaction before implementing the new handler.


## 2026-12-15 — Reward Step success ACK record consumer traced

- Success callback `0x1415EC0D0` clears the Helper in-flight flag, logs the DWORD at header `+0x04` and returned record count, refreshes Helper state, then passes the server-supplied 20-byte vector to `0x141666610`.
- `0x141666610` reads record DWORDs `+0x00`, `+0x04`, `+0x08` and passes them to class dispatcher `0x141666400`; it does not read `+0x0C` or `+0x10`.
- Item-oriented class paths use the second DWORD as an item/config key and the third DWORD as amount/update data, then update Client-side item/state maps. Class 2904 (`0xB58`) uses a separate branch via `0x141667670`; exact server grant semantics remain unresolved.
- ACK first-three-field positions structurally match the established MissionRewardInfo config tuple `fdClass/fdRewardID/fdAmount`. The last two fields are not validated as identical because the ACK consumer ignores them and packet parser construction remains untraced.
- Failure callback `0x1415EC170` clears the same in-flight flag and passes its first payload DWORD through error-message lookup `0x141727200`. CSV failure descriptor is `b8 b2`; do not assume the callback's DWORD is the raw 16-bit field until parser widening is proven.
- No server code, opcode approval, SQL, or config changed; no build/runtime/live Client verification.
- Detailed report: `reports/R188607/R188607_MissionGiveRewardStep_ACK_Record_Consumer_Addendum.md`.
- Next: trace success/failure packet parser and exact wire framing; then continue context+0 writer and raw1449 direction checks before designing Reward Step handler.


## 2026-12-15 — MissionInfo request DWORD +0x0C traced to embedded tree header

- Revalidated branch before this increment: `work/r187237-room-inner-opcode-compat`, HEAD `4fbeee81ab6535e64e2d4f3d67d09aacf908cb8e`.
- Reward Step request `0x1400F8830` reads DWORD `+0x0C` from the payload returned by MissionInfo accessor `0x141726D80`.
- The MissionInfo parser `0x141720480` allocates a 0xC8-byte payload, initializes its first three QWORDs from the MissionInfo context RB-tree sentinel pointer, initializes the tree header size/flag, stores a parsed value at `+0x20`, and creates a nested tree at `+0x28`.
- Thus payload DWORD `+0x0C` overlaps the high half of the QWORD pointer at payload `+0x08`; it is not established as a scalar MissionType/Category field. Runtime value and any later mutation remain unverified.
- Keep request DWORD 0 semantically unnamed; do not use it as a reward key or invent a field name. Live packet capture is required to confirm its value.
- MissionInfo resource file/schema was not found in the research repo/library paths checked in this increment.
- Detailed report: `reports/R188607/R188607_MissionInfo_Request_Field_0C_Analysis.md`.
- No Server source, opcode approvals, SQL, or config changed; no build/runtime/live Client test.
- Next: trace ACK packet parser/wire framing, continue locating validator context `+0x00` writer, and verify raw1449 mapping/direction before any implementation.


## 2026-12-15 — ConditionGroup context root +0x00 writer and record layout resolved

- Corrected the earlier unresolved-root finding: ConditionGroup parser `0x14171DA90`, loaded for `script/mission/EssenMissionConditionGroup.txt` by `0x141722EB0`, directly inserts into shared `context+0x00` at `0x14171E5EE` via `0x14002A880`.
- External resource blob `153ac214aa96134edf33c6b3d32bf4758f303804`: 48,017 rows, six columns: `fdConditionNum,fdGroupNum,fdType,fdOperatorType,fdGoalPoint,fdAccumulative`.
- Parser record layout (0x18 bytes): `+0x00 fdGroupNum`, `+0x04 fdConditionNum`, `+0x08 fdType`, `+0x0C fdOperatorType`, `+0x10 fdGoalPoint`, `+0x14 fdAccumulative` (bool parsed against literal `true`).
- Primary root `context+0x00` is keyed by fdConditionNum and stores the record pointer. Helper `0x141721760` builds secondary indexes: `context+0x20` keyed by fdGroupNum and `context+0x10` keyed by fdConditionNum.
- Validator lookup `0x1417218C0` returns the record pointer; validator reads `fdType` at +8, `fdOperatorType` at +0xC, and `fdGoalPoint` at +0x10. One branch requires Type=1 and GoalPoint=1,000,000; another path checks Type=0 and operator values 4–7. Resource sample rows align.
- Prior notes that root +0 writer was unidentified are superseded. Root +0 is resolved; root +0x60 remains unclassified.
- Detailed report: `reports/R188607/R188607_ConditionGroup_Root0_Parser_And_Validator_Record_Layout.md`.
- No Server source, opcode approval, SQL, or config changed; no build/runtime/live Client verification.
- Next: trace ACK packet parser/wire framing; verify raw1449 direction; trace Reward Step grant transaction before handler implementation.


## 2026-12-15 — Helper condition resources cross-checked against Server source

- Correctly decoded all relevant research resources by BOM/encoding (ConditionGroup, RewardInfo UTF-16LE; GroupList, Helper CategoryInfo, StepInfo UTF-8 BOM).
- All 103 Helper MissionIDs from `essencollectionhelpermissioninfo.txt` exist in `essenmissionconditiongrouplist.txt`, mapping to 103 distinct GroupNums and 263 ConditionGroup records.
- Helper condition subset operator distribution: operator 0=79, 2=104, 4=80; accumulative true=103, false=160. Types include 0,1,2,44,54,71,79,152,153 and others.
- Server `MissionHolder.cs` already loads `EssenMissionConditionGroupList` into `ConditionGroupInfo` (mission->group), and `EssenMissionConditionGroup` into `ConditionInfo` (group->records) plus `ConditionInfoByConditionNum`. Column mapping exactly matches the Client resource schema.
- Existing `ConditionDBCheck` only sends types 12,22,26,28,37,51,75,78,94,113 through the DB-check path. Existing `UpdateByCondition` for kinds 1/8 processes operatorType 2 only; kinds 2/3/15 persist supplied values. Helper subset contains 79 operator0 and 80 operator4 rows, so the visible generic update path does not directly cover all Helper conditions. Actual Helper mission kind/event path remains to be traced.
- Existing `Handle_CollectionMissionInfo` is a category/type metadata ACK. Existing `Handle_MissionGiveReward` reads two Int32s and uses legacy `usp_mission_GiveRewardEx`; neither is proven equivalent to new Reward Step request 1651.
- Current MissionHolder has no MissionRewardInfo loader; ItemHolder is a metadata loader, not a generic reward transaction API. Do not reuse legacy stored procedure or infer new SQL.
- The existing server CollectionMissionInfo query uses `EssenCollectionMissionInfo(fdCollectionNum,fdMissionNum,fdType)`; Client Helper CategoryInfo uses `fdCategory,fdMissionNum`. They may be related, but no equivalence is proven.
- Detailed report: `reports/R188607/R188607_Helper_Condition_Data_Server_Source_Validation.md`.
- No Server source, opcode approval, SQL, or config changed; no build/runtime/live Client verification.
- Next: map Helper mission kind and user progress loading; trace event paths for operator0/4; verify CollectionInfo data equivalence; trace Reward Step grant/ACK transaction before implementing.


## 2026-12-15 — Helper user-list request/ACK linked to Reward Step

- Client raw615 `eServer_COLLECTION_HELPER_MISSION_GET_USER_MISSION_REQ` is sent by `0x140703B30` with no request body. It is also sent after Reward Step success to refresh Helper state.
- Client raw312 `eServer_COLLECTION_HELPER_MISSION_GET_USER_MISSION_ACK` has CSV descriptor `b4`. Wrapper `0x1415ECB20` calls Helper manager callback `0x1400F3600`, which replaces/merges manager+0x28 state tree. Raw2051 failure callback logs `onRecvUserCollectionHelperMissionListFailed`; CSV has no fixed descriptor for it.
- Helper state accessor `0x1400F2FA0` looks up MissionID in manager+0x28 and returns stored DWORD +1. Reward Step builder `0x1400F8830` passes this as StepIndex (R9D), with MissionID in R8D. Thus list ACK state value is a zero-based integer used to derive the next StepIndex; exact semantic label still needs packet parser/server proof.
- Server enums exist: raw615 candidate -> logical1747 request; raw312 candidate -> logical1976 ACK. No approved RX/TX entries, no ClientConnection dispatch case, no Mission.cs handler, no Helper ACK packet class. Failure raw2051 has no matching enum in inspected file.
- Existing Server collection progress loader calls `usp_collectionMission_GetUserMission` with `missionKind=11` and category, populating `MissionInfo.challengeState`. This is a plausible source for the map value, not yet proven. Client `fdCategory` vs Server `fdType` also remains unproven.
- Detailed report: `reports/R188607/R188607_CollectionHelperMission_UserList_Request_ACK_ServerGap.md`.
- No Server code, opcode approval, SQL, or config changed; no build/runtime/live Client verification.
- Next: trace raw312 packet parser and exact map serialization; confirm category mapping and challengeState semantics; then trace Reward Step grant transaction before implementation.


## 2026-12-15 — Raw1449 Guild Mission sidecar resolved

- Client CSV: raw1449 `eServer_GUILD_MISSION_GET_USER_GUILD_MISSION_REQ` (no fixed body); raw119 ACK `b4`; raw1974 failed ACK `b2`.
- Reward Step sender `0x140701E20` sends raw1449 as a separate Guild Mission user-list refresh sidecar, not a second Reward Step packet.
- Existing Server RX path is present: logical1777 dispatches in `ClientConnection.cs:1210-1211` to `Mission.Handle_GetGuildMissionList`; handler calls `usp_guildMission_GetUserGuildMission` and sends `GetGuildMissionList_ACK`.
- Existing Server ACK serializer uses logical158 and writes count, then per row `missionNum` (4 bytes), `isMaster` (1 byte), `Fill(3)`, then trailing DWORD zero. PacketWriter confirms bool is 1 byte; row width is 8 bytes. Client parser still needs verification.
- Candidate mappings: raw1449->logical1777 RX and logical158->raw119 TX. RX key/output are unique with no chain. TX output raw119 is also logical119 for another candidate; exact-set activation must respect chain-risk rules.
- Approved RX/TX lists remain empty; no activation or code change made.
- Detailed report: `reports/R188607/R188607_GuildMission_Refresh_Sidecar_Raw1449.md`.
- Next: trace Client raw119 parser; evaluate raw1449 RX and raw119 TX as exact proposals; continue Reward Step handler/grant transaction.


## 2026-12-15 — Reward Step ACK 20-byte record cross-check

- Success ACK raw836 has `b8 b4`; failure raw1851 has `b8 b2`.
- Success wrapper `0x1415EC0D0` receives an 8-byte header and reward vector, calculates record count using a 0x14 stride, refreshes Helper state via raw615, and passes records to `0x141666610`.
- `0x141666610` reads only the first three DWORDs per 20-byte record and passes them as class, rewardID, amount; trailing 8 bytes are not read by this consumer. Failure wrapper reads the second header DWORD and parsed failure value.
- Helper resources cross-check exactly: 103 Helper missions, 320 StepInfo pairs, 640 RewardInfo rows; every pair has exactly two rows, classes 100 and 2904. Class100 amount is 1 in all 320 rows; class2904 RewardID is 0 and carries the per-step amount.
- Existing Server `ExchangeItemInfo` + `MissionGiveReward_ACK` writes five Int32s per reward row (type,id,count,int.MaxValue,0), exactly 20 bytes with the same first three fields. Reusable row-format reference only; do not reuse legacy header or `usp_mission_GiveRewardEx` grant transaction.
- Old report corrections appended: ConditionGroup root+0 resolved; raw1449 Guild Mission sidecar resolved. New detailed report: `reports/R188607/R188607_RewardStep_ACK_20Byte_Record_And_HelperReward_Crosscheck.md`.
- No Server source, opcode approval, SQL, or config changed; no build/runtime/live Client verification.
- Next: trace exact ACK header/count framing and trailing fields; identify authoritative Server grant/persistence for class100 and class2904; implement only after transaction is proven.


### Correction — Reward Step ACK header field semantics
- Withdraw the earlier statement that ACK header DWORD +4 is StepIndex. Wrappers only read/log header+4; neither passes it to the reward consumer.
- Request order is [MissionInfo descriptor+0x0C, MissionID, StepIndex]. If the ACK echoes the first two request DWORDs, header+4 may be MissionID, but this is unproven. Both ACK header DWORD semantics remain unresolved pending parser trace.
- Failure wire descriptor remains b8 b2; wrapper DWORD read is from normalized parser output, not evidence of a 4-byte wire field.


## 2026-12-15 — Helper MissionKind 15 mapped to existing Server progress path

- Client `EssenMissionInfo.txt` SHA `adcd2afaf3971d40261bd04ce7c2b0b61eef3851`: all 103 Helper MissionIDs are present; second numeric field is 15 for every ID.
- Client descriptor +0x08 is used as a kind-like lookup value in a separate path; Reward Step request DWORD 0 reads descriptor +0x0C, so do not call request DWORD 0 MissionKind.
- Server `mission_GetMissionUserInfo` loads MissionKind/challengeState; kinds other than 3 and 9, including 15, are stored in `User.Mission.MissionInfo`.
- Server `Handle_UpdateMission` validates condition IDs against ConditionGroupInfo/ConditionInfo and calls `MissionHolder.UpdateByCondition`; kind15 is explicitly supported and persists achieved points through the existing condition update procedure.
- Withdraw the earlier hypothesis that legacy collection missionKind11 backs Helper user list. That is a separate path. `MissionInfo.challengeState` is only a candidate for the Client map value; its step semantics are unproven.
- Report: `reports/R188607/R188607_Helper_MissionKind15_Server_Progress_Path.md`. Prior Helper condition and user-list reports updated with corrections.
- No Server source, opcode approval, SQL, or config changed; no build/runtime/live Client verification.
- Next: map descriptor +0x08/+0x0C to exact MissionInfo columns; trace raw312 map value vs challengeState; determine kind15 step-claim persistence and reward transaction.


## 2026-12-15 — Helper condition type coverage gap

- Joined Helper CategoryInfo -> ConditionGroupList -> ConditionGroup: 103 missions, 103 unique GroupNums, 263 unique condition definitions.
- Helper condition types include 0,1,2,16,17,22,26,34,39,44,51,54,60,63,65,71,79,84,103,119,128,129,130,139,146,148,150,151,152,153,154,155.
- Current Server `MissionHolder.ConditionDBCheck` covers only 12,22,26,28,37,51,75,78,94,113; only 22,26,51 overlap Helper types.
- `Handle_UpdateMission` / `UpdateByCondition` validates condition membership and duplicate IDs but persists client-supplied achievedPoint values; no authoritative event validation for most Helper fdTypes was found in this path.
- Do not let a new Reward Step handler grant based only on client-reported progress. Trace Client event producers and authoritative Server event sources first.
- Detailed report: `reports/R188607/R188607_Helper_ConditionTypes_ServerValidation_Gap.md`.
- No code, opcode approval, SQL, or config changed; no build/runtime/live Client verification.


## 2026-12-15 — Generic Mission Update/Complete Check path verified

- Client raw1169 `MISSION_USER_MISSION_UPDATE_REQ`: opcode + 8-byte mission key + 4-byte count + repeated 8-byte condition records. Existing Server logical1983 dispatches to `Mission.Handle_UpdateMission`.
- Client raw1214 `MISSION_USER_MISSION_COMPLETE_CHECK_REQ`: opcode + 8-byte mission key + 2-byte field + 4-byte count + repeated 8-byte condition records. Existing Server logical356 dispatches to `Mission.Handle_CompleteMission`.
- Existing ACK serializers match Client descriptors: raw1749 b8 b8 via logical1903; raw1750 b8 b4 b2 via logical257; raw2017 b8 b2 via logical128.
- Source correction: added named enum `eServer_MISSION_USER_MISSION_UPDATE_FAILED_ACK=257`, candidate mapping raw1750->257, and replaced hardcoded opcode in `UpdateMissionFailed_ACK`. Approved RX/TX lists remain empty; no runtime mapping activated.
- Generic kind15 path exists, but direct Helper-manager callsite linkage is not yet proven; condition event validation still incomplete for most Helper fdTypes.
- Report: `reports/R188607/R188607_MissionUserUpdate_CompleteCheck_Existing_Server_Path.md`.
- No build/runtime/live Client test; no SQL change.


## 2026-12-15 — StepInfo threshold / ConditionGroup relationship

- Helper StepInfo has 320 rows; step-count distribution: 1 step=6 missions, 2=8, 3=76, 5=12, 10=1. All 103 missions have non-decreasing AchievedPoint thresholds; range 1..3,600,000.
- Helper ConditionGroup: 103 groups, 263 conditions; 23 missions have one condition, 80 have three. Every group has exactly one fdGoalPoint sentinel 2,100,000,000; this is not the StepInfo threshold.
- Client UI routine `0x1400F7630` keeps StepInfo AchievedPoint (from `0x1400F30F0`) separate from the per-MissionID progress-map step selector (from `0x1400F2FA0`). Reward rows are filtered by MissionStep; request StepIndex is not the AchievedPoint threshold.
- Server `MissionInfo` has no explicit StepIndex field; MissionHolder has no StepInfo/RewardInfo loader. challengeState remains an unproven candidate.
- Report: `reports/R188607/R188607_Helper_StepThresholds_And_ConditionGroup_Relationship.md`.
- No code, opcode approval, SQL, or config changed; no build/runtime/live Client test.


## 2026-12-15 — Helper point class 2904 linked to UserPoint infrastructure

- Helper MissionRewardInfo has 320 class-2904 rows, RewardID 0, one per Helper step.
- Client Helper Shop code queries user-point manager with type 2904 at `0x1400FA0F9` and `0x1400FC5F6`; Client string key `COLLECTION_HELPER_POINT` is present. Exact +0x04 field semantics remain unassigned.
- Client raw1127 USERPOINT_VER2_REQ / raw364 ACK b4 b4 b4 align with existing Server logical1924/1010. Server LobbyHandle reads type and calls `usp_requestUserPoint`; GetUserPoint ACK writes type,total,current (12 bytes).
- Server UserPoint read path can structurally query type2904 if DB has that rewardGroup. It does not prove the write/grant path.
- Legacy MissionGiveReward_ACK row format and new Reward Step consumer align at first three fields; no proof the legacy transaction is equivalent.
- Report: `reports/R188607/R188607_HelperPoint_2904_UserPoint_Path.md`.
- No code, SQL, or opcode approval changed; no build/runtime/live Client verification.


## 2026-12-15 — Collection Helper Reward Step Server gap revalidated

- Rechecked Library Client `trgame_unpacked(1).exe`; SHA-256 matches `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`. Rechecked `trgame_unpacked_opcode(2).csv`; SHA-256 `0e79f33d391291d48376bb6585e6e6ed52a30c317ec1ab5ccc363ba32cc0397b`.
- Reconfirmed CSV descriptors: raw615 Helper user-list request (no fixed body), raw312 ACK (`b4`), raw1651 Reward Step request (`b8 b4`), raw836 success ACK (`b8 b4`), raw1851 failure ACK (`b8 b2`), raw1127/364 UserPoint request/ACK.
- Static disassembly revalidated success wrapper `0x1415EC0D0`, failure wrapper `0x1415EC170`, and Helper user-list success wrapper `0x1415ECB20`. Success reward records use 20-byte stride; consumer reads first three DWORDs. Header+4 remains only logged by wrappers; exact raw parser/header semantics and trailing record fields remain unresolved.
- Current R188607 opcode manifest contains candidate raw615->logical1747, raw312->logical1976, raw1449->logical1777 and raw119->logical158 entries, but approved RX/TX lists remain empty. There is no raw1651/836/1851 Reward Step mapping; unrelated raw505->logical1651 is a different named packet.
- Revalidated `ClientConnection.cs`: no Helper user-list or Reward Step dispatch cases. Existing Mission paths are generic update, complete-check, legacy reward, and Guild Mission list only.
- Revalidated kind15 progress: `Handle_UpdateMission` checks mission/condition membership and persists supplied achieved-point values through existing update procedure; it does not call `ConditionDBCheck`. `ConditionDBCheck` coverage remains limited to 10 types, insufficient for the full Helper type set. Do not authorize Reward Step grants from client-reported progress alone.
- Revalidated UserPoint 2904: generic USERPOINT_VER2 handler calls `usp_requestUserPoint` and returns accumulated/current values; this is read-only. GM-only `usp_GM_giveUserPoint` is an administrative clue, not proof of Reward Step grant semantics. Legacy `usp_mission_GiveRewardEx` and its 20-byte row serializer are not proven equivalent.
- No production Server source, opcode approvals, SQL, or config changed; no build, runtime, or live Client test.
- Detailed report: `reports/R188607/R188607_CollectionHelper_RewardStep_Server_Dispatch_And_Grant_Gap_Revalidation.md`.
- Next: resolve raw success/failure packet parser; trace raw312 map parser; trace authoritative Helper condition event sources; prove item/point grant transaction and step-claim persistence before implementing Reward Step.


## 2026-12-15 — Reward Step sender and callback arguments revalidated

- Client EXE SHA rechecked: `9b7526b6b2bc49864e47cada8111c84923b9246c8d8dff4382358b241713057a4`.
- Re-disassembled Reward Step caller `0x1400F8830` and sender `0x140701E20`: raw1651 (`0x0673`) is sent first with exactly 12 payload bytes in order: MissionInfo descriptor payload DWORD +0x0C (meaning unresolved), MissionID, selected StepIndex. This matches the CSV `b8 b4` descriptor and prior request-field analysis.
- Same sender conditionally sends raw1449 (`0x05A9`) with no body when `EnableMissionSystem` is not the string `false`; both sends use `0x1406E8F90`. Raw1449 remains a separate Guild Mission refresh sidecar and mapping candidate; it is not part of the Reward Step body.
- Success callback `0x1415EC0D0`: header DWORD +4 is used for logging; reward records are a separate 20-byte-stride vector. Header DWORD semantics remain unresolved.
- Failure callback `0x1415EC170`: header DWORD +4 is logged, but the error DWORD is separately dereferenced from callback argument `r8` and passed to `0x141727200`, whose UI path uses it as an error selector. Do not conflate this parsed value with header fields.
- Helper raw312 success wrapper `0x1415ECB20` passes a tree/map-like object to `0x1400F3600`; manager copies it to state using `0x1400E8BC0`. This does not prove raw312 wire encoding.
- Detailed report: `reports/R188607/R188607_RewardStep_Request_Send_And_Callback_Argument_Revalidation.md`. Existing request and gap reports also updated with this clarification.
- No Server source, opcode approvals, SQL, or config changed; no build/runtime/live Client verification.
- Next: trace raw receive dispatcher/parser for raw836/raw1851 and raw312; establish exact header/count/map serialization; continue authoritative event and grant transaction tracing.


## 2026-12-15 — CTRNetEventHandler vftable callback slots identified

- Parsed MSVC RTTI for `CTRNetEventHandler`; vftable base VA `0x141F51F08`. Constructor `0x1416467E0` stores it at global event-handler object field `0x142ADBA28`; singleton accessor `0x14010EF50` returns object rooted at `0x142ADBA10`.
- Confirmed callback vftable entries: +0x788 / slot241 -> Reward Step success wrapper `0x1415EC0D0`; +0x790 / slot242 -> Reward Step failure wrapper `0x1415EC170`; +0x830 / slot262 -> Helper user-list success wrapper `0x1415ECB20`; +0x838 / slot263 -> Helper user-list failure wrapper `0x1415ECB40`.
- This ties wrappers to the CTRNetEventHandler vftable but does not reveal raw opcode-to-slot selection or receive parser. Do not treat slot numbers as opcodes.
- Report extended: `reports/R188607/R188607_RewardStep_Request_Send_And_Callback_Argument_Revalidation.md`.
- Next: locate generic receive dispatcher/registration path that maps raw836/raw1851/raw312 to these callback slots; then prove parser fields. No Server source/approval/SQL/config change; no build/runtime/live Client test.


## 2026-12-15 — Raw Reward Step and Collection Helper ACK parsers traced

- Located generic Client receive dispatcher at VA `0x1406C7380`; it reads a 16-bit opcode, checks the opcode-derived jump-table index, and dispatches through table base `0x1406E5B88`.
- raw836 success (case `0x1406CF461`, vftable slot241 / `+0x788`): exact read order is 8-byte header, 4-byte count, then count records of exactly 20 bytes each. The parser appends each full 20-byte record to the vector passed to `0x1415EC0D0`. The callback consumer still only assigns meaning to the first three DWORDs; trailing eight bytes remain semantically unknown. Header DWORD meanings remain unassigned.
- raw1851 failure (case `0x1406CF53B`, slot242 / `+0x790`): exact framing is 8-byte header followed by a 2-byte signed status. Parser uses `movsx` to normalize the signed 16-bit status into a 32-bit callback value passed separately from the header to `0x1415EC170`. Do not confuse it with a header DWORD.
- raw312 Helper user-list success (case `0x1406D01A5`, slot262 / `+0x830`): exact framing is 4-byte count followed by count pairs of 32-bit values. First DWORD is inserted as ordered-map key; second DWORD is written as mapped value. Completed map goes to `0x1415ECB20` and then the Helper manager.
- raw2051 Helper user-list failure (case `0x1406D026F`, slot263 / `+0x838`): case reads no body fields before invoking failure callback. CSV descriptor is empty.
- Stream reader wrappers were traced to common primitive `0x1402DF230`; wrappers request exact widths 8, 4, 2, and 20 bytes as documented in the new report.
- Detailed report: `reports/R188607/R188607_RewardStep_And_Helper_Raw_ACK_Parser_Contracts.md`.
- No Server source, opcode approvals, SQL, or runtime config changed. No build/runtime/packet-capture/live Client test.
- Next: trace authoritative Helper condition event producers; establish safe atomic item-100 + point-2904 claim persistence; then implement only after those boundaries are proven.


## 2026-12-15 — Helper condition Client evaluator dispatch reconnaissance

- Identified Client `CTRGameMissionConditionManager` routines: `getAchievedPoint` at `0x14172DC30`, `_updateCondition` at `0x14172D050`, and a `checkCompleteCondition` reference in routine `0x14172D8D0`. These are Client-side evaluators, not proof of Server event parity.
- `getAchievedPoint` dispatches condition types 2–157 through a type-indexed jump table. Helper types 44, 65, 152, 153, 154, and 155 have distinct case targets: `0x14172F4C5`, `0x1417321F4`, `0x14172DD56`, `0x141731FED`, `0x141732135`, and `0x1417321CA`, respectively.
- Type44/type65 cases perform condition-group lookups and iterate condition data; types153–155 call different Client subsystem routines; type152 takes a short path returning a DWORD at offset +0x10 from its current condition-related object. Do not assign business semantics yet.
- `_updateCondition` receives a condition type, finds matching condition data, calls `getAchievedPoint` on its update path, and updates Client progress structures. Its preliminary type table is a control-flag table, not an event-name mapping.
- Report: `reports/R188607/R188607_Helper_Condition_Client_Evaluator_Dispatch.md`.
- Next: trace the state dependencies for each Helper type and correlate only to authoritative Server event/state equivalents. No Server source, mapping approvals, SQL, or config changed; no build/runtime/live Client verification.


## 2026-12-15 — Helper condition evaluator dependency trace

- Deepened Client type44 case at `0x14172F4C5`: resolves per-type condition data, iterates nested/group entries, and requests child condition type31 or type80 depending on a field equal to 1,000,000. Type31 consults a Client manager and scans a collection comparing 16-bit fields. Event semantics remain unresolved.
- Deepened type65 case at `0x1417321F4`: resolves type-specific condition data and iterates nested condition objects; branches query child type1 and type147 (0x93), including the same 1,000,000 sentinel. Not a single generic counter.
- Corrected type152 description: case target `0x14172DD3D` calls Client manager accessor `0x141043A30` and validator `0x141047460` using condition DWORD +0x10; it returns that DWORD only after validation succeeds. Not an unconditional field read.
- Type153 (`0x141731FED`) uses child type0x98/152 lookup and collection/map plus floating-point calculations; type154 (`0x141732135`) uses manager-backed lookup and divides the resulting value by 100; type155 (`0x1417321CA`) uses another manager/container lookup. Semantics still not assigned.
- Report updated: `reports/R188607/R188607_Helper_Condition_Client_Evaluator_Dispatch.md`.
- No Server source or opcode approval changed. No SQL inferred. No build/runtime/live Client test. Next: identify the manager/state data owners and trace actual game events feeding those stores, then correlate only to Server authoritative equivalents.


## 2026-12-15 — Helper Server validation and reward grant boundary revalidation

- Re-fetched AgentServer/AgentServer.Packet/Mission.cs and AgentServer/AgentServer.Holders/MissionHolder.cs from the active branch.
- Handle_UpdateMission validates mission/condition membership, then for kind15 passes Client-supplied achieved-point values to MissionHolder.UpdateByCondition; kind15 persists those values through usp_mission_ConditionUpdateAchievedPoints. No ConditionDBCheck is called on this update route.
- Handle_CompleteMission calls UpdateByCondition, then ConditionDBCheck, then usp_mission_CompleteMission. ConditionDBCheck only checks types 12,22,26,28,37,51,75,78,94,113; if no such type is present it returns true. Only types 22,26,51 overlap the previously enumerated Helper type set. Stored procedure validation is unknown; no exploit conclusion is made.
- Legacy Handle_MissionGiveReward calls usp_mission_GiveRewardEx under missionLock. Its ACK writes five Int32s per reward row (20 bytes), but neither the procedure nor its transaction is proven equivalent to new Helper Reward Step.
- Player Handle_GetUserPoint calls usp_requestUserPoint and reads accumulated/current values. The inspected source's usp_GM_giveUserPoint call is only in the GM tool; no player-facing point-2904 grant path was found.
- Separate Attendance and Collection Renewal reward paths call usp_giveItemByDescNum inside explicit transactions. This is an existing item-grant pattern only; it does not prove a combined Helper claim + item100 + point2904 atomic transaction.
- Rechecked Client TLS singleton 0x141043A30 / constructor 0x1410437E0; it initializes multiple tree/list-like containers, but type152/155 manager calls do not yet expose semantic names or authoritative game-event producers. Type153 uses a separate manager path 0x141105000 / 0x1411050D0. Targeted Agent/Room gameplay handler scans in this pass did not find direct MissionHolder.UpdateByCondition / ConditionDBCheck calls.
- Detailed report updated: reports/R188607/R188607_CollectionHelper_RewardStep_Server_Dispatch_And_Grant_Gap_Revalidation.md.
- No production source, opcode approvals, SQL, or runtime config changed. No Release build, DB test, runtime test, or live Client test.
- Next: continue tracing Client condition-state manager methods and their event producers; trace raw312 map parser semantics; identify a server-authoritative/idempotent transaction for both reward classes before implementing Reward Step.


## 2026-12-15 — Helper condition 152/155 Client data owner identified

- Rechecked the SHA-verified Client binary's TLS singleton at object root 0x142B2F4F0 / accessor 0x141043A30. The vftable at 0x141ECCFA8 resolves through MSVC RTTI to TypeDescriptor .?AVCTREmblemManager@@; this confirms the data owner is CTREmblemManager.
- Constructor 0x1410437E0 initializes multiple tree/list containers and loads script/mission/tblEmblemInfo.txt, tblEmblemPositionInfo.txt, EssenEmblemMissionInfo.txt, and CharTitleInfo.txt.
- Type152 uses CTREmblemManager and validator 0x141047460 to validate a condition key before returning the condition object's +0x10 DWORD. Type155 calls method 0x14104B110 to enumerate manager-associated records, then a collection/count helper. Emblem UI list construction also calls 0x14104B110, corroborating the subsystem context.
- This identifies the manager subsystem, not the exact Helper condition meaning or the Client state mutation/event that changes the relevant store. No Server event equivalence is established. Type153 remains on a separate unidentified manager path 0x141105000/0x1411050D0.
- Detailed report updated: reports/R188607/R188607_Helper_Condition_Client_Evaluator_Dispatch.md.
- No Server source, mapping, SQL, or config changed; no build/runtime/live Client test.
- Next: trace CTREmblemManager state mutation methods and their event producers, then compare to Server-owned Emblem/mission state. Continue raw312 map semantics and grant-boundary proof before Reward Step implementation.


## 2026-12-15 — Emblem ACK parser and Server stub crosswalk

- Verified R188607 mapping rows: raw939 -> logical254 EMBLEM_USER_INFO_LIST_ACK; raw1056 -> logical567 EMBLEM_EVENT_LIST_ACK; raw48 -> logical110 USER_INFO_LIST_REQ; raw146 -> logical1615 EVENT_LIST_REQ. No mapping approval changed.
- Client raw939 receive case at 0x1406D0338 reads a 32-bit count and 16-byte records via 0x140761F60, inserts them into a container, then calls event-handler vtable slot +0x860.
- Client raw1056 receive case at 0x1406D0280 reads a 32-bit count and 24-byte records via 0x140761DF0, appends them, then calls event-handler vtable slot +0x858. Record fields remain unnamed.
- Server ClientConnection routes these logical requests to UnknownHandle.Handle_FF6802 / Handle_FF6602. UnknownPacket13 returns count=1 plus one constant 16-byte record; UnknownPacket12 returns count=0. The row stride matches the Client parser but its field semantics are unknown.
- Server has an Emblem Acquire handler (logical995/raw1366) that calls usp_emblem_AcquireEmblem; no dynamic Emblem User Info or Event List handler is present in the inspected dispatch route. This is a concrete Server-side data-path gap for Client condition types 152/155, not proof of the precise Helper mission semantics.
- No source, opcode approval, SQL, or config changed; no build/runtime/live Client test.
- Next: trace callback slots +0x860/+0x858 into CTREmblemManager mutation methods; establish whether any Server account load or notification path populates equivalent Emblem state; keep Reward Step implementation blocked until progress and atomic grant boundaries are proven.


## 2026-12-15 — Emblem ACK callback dispatch and CTREmblemManager tree separation

- CTRNetEventHandler vtable slot +0x858 resolves to 0x1415ECBF0; slot +0x860 resolves to 0x140029BC0 (`ret 0x0`).
- Raw1056 Event List ACK callback 0x1415ECBF0 obtains CTREmblemManager via 0x141043A30 and forwards its parsed 24-byte record vector to 0x141049100. That method inserts records into manager object tree +0x30, keyed by the first DWORD; remaining fields are copied but not semantically named.
- Raw939 User Info List ACK parser reads count + 16-byte records but calls the default no-op slot +0x860. Its fixed one-row Server response is therefore parsed but not forwarded to CTREmblemManager through this callback.
- Types152/155 query the manager tree at object +0x10 (0x141047460 / 0x14104B110), whereas raw1056 callback updates +0x30. Do not claim direct data dependency between these stores without cross-map evidence.
- Exact Helper condition semantics and state mutation path into +0x10 remain unresolved. Server Event List reply remains empty; User Info reply remains fixed and callback no-op.
- Detailed report updated: reports/R188607/R188607_Helper_Condition_Client_Evaluator_Dispatch.md. No Server source, mapping, SQL, config, build, runtime, or live Client test.


## 2026-12-15 — CTREmblemManager metadata tree provenance

- CTREmblemManager constructor 0x1410437E0 invokes loader 0x141043D80 with script/mission/tblEmblemInfo.txt. The loader clears and repopulates manager object tree +0x10 from the local metadata resource.
- Type152 validator 0x141047460 and type155 enumerator 0x14104B110 both query manager +0x10. They are EmblemInfo-metadata-backed evaluators that also consult separate runtime state, not proven consumers of raw1056 Event List ACK records that populate manager +0x30.
- Type152 consults TLS singleton 0x140031CD0; type155 filters metadata entries using global runtime-state object 0x14298A300 and predicate 0x140CB7B10. The second manager's identity and update path are unresolved.
- Do not label these condition types as a specific Emblem count/event. Server's only confirmed Emblem mutation endpoint remains Emblem Acquire -> usp_emblem_AcquireEmblem; no dynamic User Info List state handler is present.
- Detailed report updated: reports/R188607/R188607_Helper_Condition_Client_Evaluator_Dispatch.md. No source/mapping/SQL/config changes; no build/runtime/live Client test.


## 2026-12-15 — Client Emblem notification state mutation routes

- Raw979 EMBLEM_FIRST_COME_FIRST_SERVED_EVENT_END_NOTIFY (`b4 b1`) reads DWORD key + byte and calls CTRNetEventHandler slot +0x880 / wrapper 0x1415ECE00 -> 0x1413AF690. The routine looks up CTREmblemManager tree +0x10 and, under a guarded branch, sets matching node +0x58 to 1, then calls Mission manager method 0x141726E30. This is a Client-side state mutation, but +0x58 is not directly read by type152/type155 paths traced so far.
- Raw998 EMBLEM_ACQUISITION_NOTIFY (`b4 b4 str16`) parses two DWORDs + 16-byte string and calls slot +0x888 / wrapper 0x1415ECE40 -> 0x1413AFA40, which also looks up CTREmblemManager +0x10. Exact semantics remain unresolved.
- Raw1778 EMBLEM_ACQUISITION_USER_LIST_ACK parses status16 + count32 + 24-byte rows and calls slot +0x890 / wrapper 0x1415ECE80; observed callback creates/updates UI list state through 0x14183CDC0. No direct write to secondary map 0x14298A300 proven.
- Raw1648 EMBLEM_ACQUIRE_ACK calls slot +0x870 / wrapper 0x1415ECCF0 and forwards event code 0xF1 to a generic UI/event dispatcher; no direct type152/155 state update proven.
- Types152/155 join CTREmblemManager +0x10 metadata node +0x3C to a separate TLS manager tree at 0x14298A300 (accessor 0x140031CD0); type155 applies predicate 0x140CB7B10. Identity/update source for that secondary map remains unresolved.
- Server's Emblem Acquire request path is present, but no dynamic send route for raw979/raw998 notifications or dynamic acquisition-user-list reply has been established.
- Report updated: reports/R188607/R188607_Helper_Condition_Client_Evaluator_Dispatch.md. No Server source, mapping, SQL, config, build, runtime, or live Client test.


## 2026-12-15 — Corrected CClientItemList owner and Helper 152/155 join

- Corrected the prior shorthand for the secondary data owner: TLS accessor 0x140031CD0 (slot/index 0x2c) returns a `CClientItemList` object rooted at 0x14298A2E0. RTTI resolves to `.?AVCClientItemList@@`; vftable 0x141E80C70. Global 0x14298A300 is the `+0x20` tree root/sentinel inside this object, not the object root.
- CClientItemList constructor 0x140CBDAA0 initializes the object; initializer 0x140CBE670 clears/reinitializes its nested collections. Lookup helper 0x140CC5800 searches tree +0x20 by DWORD key and returns a record only if its DWORD +0x20 is 3 and pointer +0xB0 is non-null.
- Type152: CTREmblemManager validator 0x141047460 finds metadata by the condition key, reads metadata node +0x3C, resolves CClientItemList via 0x140031CD0, looks up that key in +0x20, requires type3/non-null +0xB0, then applies predicate 0x140CB7B10. The evaluator returns the original condition DWORD +0x10 only if validation succeeds.
- Type155: CTREmblemManager method 0x14104B110 walks Emblem metadata +0x10, reads each node +0x3C, looks up the key in CClientItemList tree +0x20, applies the same type3/non-null pointer and predicate checks, appends qualifying metadata nodes, and evaluator returns vector count.
- Predicate 0x140CB7B10 inspects a complex item/record graph; exact business meaning and EmblemInfo +0x3C column name remain unresolved. Narrow proven description: Emblem metadata joined to CClientItemList records and filtered by a Client predicate. Do not assert ownership/count/reward semantics.
- These paths do not directly consume raw1056 Event List ACK tree at CTREmblemManager +0x30. No packet/resource path populating CClientItemList +0x20 is yet proven, and no Server equivalent is established.
- Report updated: reports/R188607/R188607_Helper_Condition_Client_Evaluator_Dispatch.md. No Server source/opcode/SQL/config change; no build/runtime/live Client test.


## 2026-12-15 — CClientItemList is a local item-definition catalog

- Additional RTTI/string/call-chain analysis identified CClientItemList methods/log strings `_loadItemDesc`, `_loadItemDescEx`, `_loadFarmItem`, `getItemInfo`, and `getMaxExpFromPetLevel`. Loader 0x140CE5200 resets the object through 0x140CBE670, then calls item-description parser 0x140CC1520, item-description-ex parser 0x140CC3430, farm-item parser 0x140CC4110, and further item-definition loaders.
- Related local resource families include `script\\ClientItemInfo\\tblAvatarItemDesc.txt`, `tblAvatarItemDescAttr.txt`, `tblAvatarItemDescEx.txt`, `tblAvatarItemDescLevelLimit.txt`, and `script\\farm\\tblFarmItem.txt` / `tblGameFarmItemAttr.txt`. The exact single resource used to populate the Emblem-joined tree was not isolated.
- The CClientItemList +0x20 tree used by condition152/155 belongs to the Client item-definition catalog subsystem. There is no proof that this is a per-user ownership/inventory store; prior “runtime-state manager” wording is superseded.
- Refined semantics: type152 validates a configured Emblem metadata key via EmblemInfo node +0x3C -> CClientItemList item-definition entry -> Client predicate, and returns its configured DWORD only if valid. Type155 enumerates EmblemInfo nodes and counts those passing the same metadata/item-definition join and predicate. Exact user-facing Helper mission meaning remains unresolved.
- The Server Emblem Event List/User Info List stubs are separate gaps, not proven dependencies of types152/155; those evaluators use Emblem metadata +0x10 and CClientItemList +0x20, not Emblem Event List ACK tree +0x30. Do not implement these list handlers solely for 152/155.
- Report updated: reports/R188607/R188607_Helper_Condition_Client_Evaluator_Dispatch.md. No Server source/opcode/SQL/config changes; no build/runtime/live Client test.


## 2026-12-15 — Helper condition154 Alchemist counter event trace

- Corrected type dispatch: type153 at 0x141731FED is nested child-type152 evaluation; type154 at 0x141732135 uses TLS state root 0x142B3B860 and map subobject +0x40 via 0x141105000/0x1411050D0. It looks up a condition key and scales mapped integer by 1/100. Initializer maps keys 0,1,2,3,5–15; key4 is absent in the inspected path. Field labels unresolved.
- `CTRNetEventHandler::onRecvAlchemistMixEndOK` calls 0x1411050F0 with item descriptor key and delta1; updater looks up CClientItemList metadata and increments fields +0x28/+0x2C/+0x30 based on metadata WORD +0x2 values 0x03FC,0x0401,0x0BB8,0x0BB9,0x1388. These numeric item-type codes remain unnamed.
- `CTRNetEventHandler::onRecvAlchemistEnchantGradeOK` resolves item metadata and calls 0x141105220, which reaches 0x141104B90 and updates additional counters based on item/grade-like metadata. Exact semantics unresolved.
- Client callbacks also emit separate legacy mission condition IDs (Mix includes type22 and others; Enchant includes 91,126,129), not proof that Helper type154 equals one of them.
- Server `AlchemistHandle.Handle_AlchemistMix` calls usp_alchemist_mix_new and sends AlchemistMix_ACK; `Handle_AlchemistEnchantGrade` calls usp_alchemist_enchantGrade_new and sends AlchemistEnchantGrade_ACK. Mix calls usp_IndividualRecordUpdateMiscellaneous with alchemistCount=1; Enchant with enchantCount=1. Neither handler directly calls MissionHolder.UpdateByCondition. Stored procedure bodies and type154 key-to-counter mapping are unknown.
- Type154 is now classified as Alchemist-related Client counter evaluator with two proven ACK-side event producers; no exact counter mapping or Server Helper progress implementation yet.
- Report updated: reports/R188607/R188607_Helper_Condition_Client_Evaluator_Dispatch.md. No source/opcode/SQL/config change; no build/runtime/live Client test.


## 2026-12-15 — Alchemist raw opcode and Server dispatch cross-check

- Client opcode CSV and Server R188607 mapping/dispatch agree: raw221 -> logical eServer_ALCHEMIST_MIX_REQ (48) -> AlchemistHandle.Handle_AlchemistMix; raw562 -> logical eServer_ALCHEMIST_MIX_ACK (1953) -> Client onRecvAlchemistMixEndOK.
- raw1450 -> logical eServer_ALCHEMIST_ENCHANT_GRADE_REQ (293) -> AlchemistHandle.Handle_AlchemistEnchantGrade; raw686 -> logical eServer_ALCHEMIST_ENCHANT_GRADE_ACK (1515) -> Client onRecvAlchemistEnchantGradeOK.
- Confirms the Client event producers and Server success handlers are the same operation flow. Does not resolve Helper condition154's map key -> counter meaning.
- Report updated: reports/R188607/R188607_Helper_Condition_Client_Evaluator_Dispatch.md. No opcode or production source changed.


## 2026-12-15 — Helper type154 counter map exact field crosswalk

- Decoded initializer 0x141104DE0 for TLS state object map +0x40. Key0=derived time/account value; key1=field +0x08; key2=+0x04; key3=+0x0C; key5=+0x10; key6=+0x14; key7=+0x18; key8=+0x2C; key9=+0x28; key10=+0x20; key11=signed WORD +0x1C; key12=+0x30; key13=+0x24; key14=+0x34; key15=+0x38. Key4 absent.
- Evaluator type154 uses the condition's configured key to retrieve a map value and scales by 1/100. Helper resource key values are not present in the uploaded EXE and remain unknown.
- Field writers: 0x1411050F0 increments +0x28/+0x2C/+0x30 based on CClientItemList metadata WORD +0x2 codes 0x03FC/0x0401/0x0BB8/0x0BB9/0x1388; 0x141104B90 updates +0x1C/+0x20 based on item/grade-like metadata through 0x141105220; 0x1411052B0 increments +0x30 for key12, +0x34 for key14, +0x38 for key15, +0x24 for key13. Observed caller 0x1410DA6D0 passes 12, but its business event identity is unresolved.
- Map structure and update offsets are now proven; semantic labels and Helper key-to-counter mapping are not. Do not implement progress until Helper resource rows establish the key.
- Report updated: reports/R188607/R188607_Helper_Condition_Client_Evaluator_Dispatch.md. No Server code/opcode/SQL/config change; no build/runtime/live Client test.


## 2026-12-15 — Helper raw312 step cursor and Server empty ACK

- Client raw312 success parser reads count32 + count×(key32,value32). Wrapper 0x1415ECB20 calls `CTRCollectionHelperMissionManager::onRecvUserCollectionHelperMissionListOK` at 0x1400F3600, which copies the map into manager +0x28 and marks loaded flag +0x39.
- Manager accessor 0x1400F2FA0 searches by Helper MissionID; found value -> stored +1; absent -> 1. Reward Step request builder uses that as StepIndex. This proves the map is a per-MissionID zero-based step/progress cursor, while Client code does not distinguish “last claimed step” from “completed step count.”
- Server ClientConnection has no explicit logical1747 switch case. Default path calls PackedAckMap before LobbyUnhandledHandle. PackedAckMap maps logical request1747 to ACK1976 with one Int32; PackedEmptyAck writes one zero Int32 and no last byte. Client reads it as count=0, a valid empty map. LobbyUnhandledHandle's ignored case is shadowed.
- Thus current Server responds, but returns no per-MissionID cursor. Client defaults each missing mission to StepIndex1. Generic MissionInfo.challengeState is not proven equivalent; legacy completion/reward uses values2/5. Do not serialize it as the map value without proving kind15 persistence semantics.
- Report updated: reports/R188607/R188607_CollectionHelperMission_UserList_Request_ACK_ServerGap.md. No production source/opcode/SQL/config changes; no build/runtime/live Client test.


## 2026-12-15 — Reward Step raw1651 unmapped RX collision

- Client raw1651 is MISSION_GIVE_REWARD_STEP_REQ with a 12-byte body, but R188607OpcodeTable has no raw1651 entry and ApprovedRxEntries is empty. OpcodeRxResolver returns unknown wire values unchanged.
- Server logical opcode1651 is already DOLIMPAN_RECEIVE_REWARD__ACK (R188607 raw505 -> logical1651). ClientConnection has no incoming case for that ACK enum and no Helper Reward Step handler; PackedAckMap and LobbyUnhandledHandle have no matching route.
- Therefore raw1651 currently falls through as an unmapped logical1651 collision, not a Reward Step request. A distinct logical target and collision/evidence review are required before adding mapping or dispatch.
- This is separate from raw615 -> logical1747 Helper user-list request, which currently receives a zero-count raw312 ACK through PackedAckMap.
- Report updated: reports/R188607/R188607_RewardStep_And_Helper_Raw_ACK_Parser_Contracts.md. No mapping, enum, source, SQL, or config change; no build/runtime/live Client test.


## 2026-12-15 — Reward Step ACK TX mappings absent

- R188607OpcodeTable has no candidate entries for Client raw836 Reward Step success ACK or raw1851 failure ACK. Opcodes.cs has no dedicated logical enum for either; ApprovedTxEntries is empty.
- Client parser contracts are proven, but Server TX mapping, serializer, and handler are absent. ClientConnection.SendAsync uses Profile.Tx.Resolve; unrecognized logical values remain unchanged, so a serializer with guessed opcode is insufficient.
- Do not pick logical targets or activate mappings without collision/evidence review.
- Report updated: reports/R188607/R188607_RewardStep_And_Helper_Raw_ACK_Parser_Contracts.md.


## 2026-12-15 — Reward Step success refreshes authoritative raw312 cursor

- Client success callback 0x1415EC0D0 (`onRecvMissionGiveRewardStepOK`) clears Helper manager refresh byte +0x38 and calls raw615 sender 0x140703B30. It does not increment the +0x28 per-MissionID step cursor locally.
- The next raw312 ACK must repopulate the cursor from Server-persisted state. Failure callback 0x1415EC170 also clears refresh state without advancing the cursor.
- Current zero-count ACK means effective next StepIndex returns to1 after each refresh; no client-side increment can replace server persistence.
- Report updated: reports/R188607/R188607_CollectionHelperMission_UserList_Request_ACK_ServerGap.md.


## 2026-12-15 — Helper resource reconciliation and Reward Step grant trust boundary

### Resource revalidation
- Re-read the actual resource files in `Vaelith7K/TalesRunner-R188607-Server-Research`:
  - `script/mission/levelmission/essencollectionhelpermissioninfo.txt` (blob `5f115adf89abef74c815b5898b1a74f920f99857`)
  - `script/mission/levelmission/essenmissionstepinfo.txt` (blob `fabc22506918cc9015439e2a7cd5a8342c28642d`)
  - `script/mission/essenmissionconditiongroup.txt` (blob `153ac214aa96134edf33c6b3d32bf4758f303804`)
  - `script/mission/essenmissionconditiongrouplist.txt` (blob `63760bde61c1836a1bbe0880357c5fddbc4286bb`)
  - `script/mission/essenmissionrewardinfo.txt` (blob `254e3c29f064cb6b3764d1a50cf101227a540690`)
- Correct parser removes UTF-8 BOM headers on CategoryInfo/StepInfo and decodes UTF-16LE resources. Correct counts: 103 Helper MissionIDs, 103 unique GroupNums, 263 conditions, 320 StepInfo pairs, and 640 MissionRewardInfo rows. An intermediate 104 missions / 321 steps count included the BOM-prefixed header rows and is withdrawn.
- Exactly one Helper condition has fdType154: MissionID 23693, GroupNum13284, ConditionNum62129, operator2, goalPoint2100000000, accumulative=true. This narrows the Helper resource crosswalk but does not prove the evaluator's map lookup key. The ConditionGroup parser report establishes record +0x10 as fdGoalPoint; do not equate the 2.1b sentinel with the type154 map key (whose initialized keys are 0,1,2,3,5–15).
- Mission23693 has ten StepInfo thresholds: 100, 200, 500, 1000, 2000, 3500, 5000, 7000, 10000, 15000. This confirms StepInfo threshold remains separate from the ConditionGroup sentinel and per-MissionID cursor.

### Server source validation
- `AgentServer/AgentServer.Packet/Mission.cs`:
  - `Handle_UpdateMission` reads client-supplied kind/MissionID/ConditionNum/achievedPoint pairs, validates count, duplicate ConditionNums, and membership in the mission's ConditionGroup, then calls `MissionHolder.UpdateByCondition`.
  - `Handle_CompleteMission` additionally calls `MissionHolder.ConditionDBCheck` and `mission_CompleteMission`; it is a legacy whole-mission completion flow, not proof of step-level Helper claim validation.
  - `Handle_MissionGiveReward` locks `missionLock`, calls `mission_GiveRewardEx` with challengeState5, and updates in-memory challengeState to5 after a nonempty result.
  - `mission_GiveRewardEx` calls `usp_mission_GiveRewardEx` with userNum, missionKind, missionNum, lucky, challengeState, and strengthenItemNum=-1; it reads MissionNum rows and rewardType/rewardID/amount rows. The stored-procedure body is not available.
- `MissionHolder.UpdateByCondition` kind15 branch checks the loaded mission kind and condition membership, then persists the supplied achievedPoint values through `usp_mission_ConditionUpdateAchievedPoints`. It does not recompute them from authoritative event state. Therefore generic kind15 updates are not sufficient proof for Reward Step eligibility.
- `MissionGiveReward_ACK` writes 5 Int32 values per reward row (type,id,count,int.MaxValue,0), matching the observed 20-byte stride and first three fields of the new Client reward consumer. Its outer packet header/body is the legacy whole-mission ACK and must not be reused as the new Reward Step packet.
- Class2904's existing `usp_requestUserPoint` integration is read-only. No verified Server write path for class2904 points or class100 Helper item grants has been established.

### Decision
- Keep Reward Step unimplemented. Required evidence still missing: type154 lookup-key crosswalk, authoritative event validation for Helper condition types, a Server-owned per-MissionID step cursor, and an atomic/replay-safe claim + class100/class2904 grant boundary.
- No production source, opcode enum/mapping, SQL, or config changed. No Release build, runtime, or live Client test performed.

- Additional Server candidate found in `AgentServer/AgentServer.Packet/LobbyHandle.cs`: `ClaimCollectionMonthReward` runs `usp_giveItemByDescNum` with `usernum`, `itemDescNum`, `pcheck=1`, `pGiveCount=1`, and output `ret` inside a MySQL transaction, then updates its one-time claim marker before commit. This proves an existing item-by-description grant primitive and a transaction pattern are used by another feature. It does not prove that Reward Step class100 rows should call this procedure, nor that its output/side effects are compatible with Helper step claims. Class2904 point mutation remains unproven; `usp_requestUserPoint` is read-only in the inspected source.


## 2026-12-15 — Reward Step raw ACK parser completion and grant-boundary audit

- Reconciled the latest Client disassembly report `reports/R188607/R188607_RewardStep_And_Helper_Raw_ACK_Parser_Contracts.md` with older revalidation notes. Raw parser framing is now resolved:
  - Raw836 success: 8-byte header + Int32 count + count × 20-byte records.
  - Raw1851 failure: 8-byte header + signed Int16 status, sign-extended for callback use.
  - Raw312 Helper user-list success: Int32 count + count × (DWORD key, DWORD value), inserted into an ordered map.
- Still unresolved: Reward Step success-header DWORD semantics, trailing two DWORD semantics in each 20-byte reward row, and the Server logical opcode targets/approved RX/TX mappings.
- Revalidated the class-100 grant source:
  - `AttendanceHandle.TryClaimNewAttendance` inserts a feature-specific claim-ledger row with primary key (user,date,rewardType) and calls `usp_giveItemByDescNum` within the same MySQL transaction; duplicate-key and grant failures abort the claim.
  - `LobbyHandle.ClaimCollectionMonthReward` calls the same item procedure within a transaction, but its already-paid precheck occurs before the transaction and its marker UPDATE is unconditional with no affected-row check. It is not a proven concurrency-safe Helper claim template.
- Class-2904 grant remains unproven. `usp_requestUserPoint` is read-only; `usp_GM_giveUserPoint` is called only by the GM dialog inspected, not a Client Reward Step path.
- Reconfirmed the kind-15 trust boundary: `Mission.Handle_UpdateMission` accepts client-provided achievedPoint after membership checks; `MissionHolder.UpdateByCondition` persists those values without authoritative event recomputation or monotonicity enforcement in the kind-15 branch. Current ConditionDBCheck covers only 3 of the 32 Helper condition types present (22,26,51 overlap).
- New report: `reports/R188607/R188607_CollectionHelper_RewardStep_Grant_Boundary_And_Idempotency_Source_Audit.md`.
- No production Server source, opcode mapping/approval, SQL, or runtime configuration changed. No build, runtime, DB, packet capture, or live Client test.
- Exact next work: trace the type154 evaluator's actual condition-record key field; trace authoritative Server event sources for Helper condition families (especially 44/65, Emblem-backed 152/155, Alchemist-backed 154); establish a Server-owned per-MissionID step cursor and replay-safe transaction before implementing Reward Step.


## 2026-12-15 — Player-facing reward procedure candidate inventory for UserPoint 2904

- Expanded the class-2904 source audit beyond `usp_requestUserPoint` and the GM dialog. Several player-facing reward handlers call opaque stored procedures and return generic reward rows:
  - `CompetitionEventHandle.Handle_PointReward` -> `usp_competitionEvent_pointReward`, reading `rewardType/rewardItem/rewardCount`; ACK serializes four Int32s per row.
  - `ThankOfferingHandle.Handle_Reward` -> `usp_ThankOfferingEvent_Reward`, reading `fdRewardType/fdRewardItem/fdRewardCount`; its separate point query is `usp_ThankOfferingEvent_GetUserPoint`.
  - `EventPickBoardHandle.eventPickBoardGive` -> `usp_eventPickBoardGive`, reading generic RewardType/RewardID/RewardCount; visible C# handles type200 TR and type500 EXP only.
  - DiceBoard and TalesKnight reward stored procedures were also checked; inspected callers do not establish a class-2904 UserPoint grant.
- These are candidates only: stored-procedure bodies are absent, and no inspected caller proves that they grant class2904, update the same UserPoint category, share a transaction with item grants, or store Helper step claim state.
- Narrow correction: `usp_GM_giveUserPoint` remains the only explicit generic UserPoint write callsite identified in the inspected source set, but it is GM-only. Do not generalize that no opaque reward procedure can mutate points.
- New report: `reports/R188607/R188607_UserPoint_2904_PlayerReward_Procedure_Candidate_Audit.md`.
- No production source, opcode, SQL, or configuration changes; no build/runtime/DB/live Client test.
- Next: trace Client raw1127 Helper Shop sender if the verified EXE can be accessed; inspect SQL only if actually available; continue type154 key-field and authoritative event-source analysis.


## 2026-12-15 — Type 154 key-1 and payload writer resolved from verified EXE

- Located the SHA-verified Client EXE in Library and materialized it for disassembly. SHA-256 confirmed: `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`. Opcode CSV SHA-256: `0e79f33d391291d48376bb6585e6e6ed52a30c317ec1ab5ccc363ba32cc0397b`.
- Corrected the Type154 interpretation:
  - Evaluator `0x14172DC30` initializes `r12d=1`; Type154 branch `0x141732135` passes that value as the map key and reads the mapped DWORD, then scales it by /100.
  - Map initializer `0x141104DE0` backs Map Key 1 with DWORD state +0x08.
  - Client callback `0x1415ED490` copies a 24-byte payload to state +0x04..+0x1B. Therefore state +0x08 comes from the callback payload DWORD at offset +0x04. It then emits a Client Mission event record (Type154, value 1) through `0x1417224E0`.
- This supersedes the earlier tentative phrase “key from condition data” in `R188607_Helper_Condition_Client_Evaluator_Dispatch.md`. An addendum was appended to that report.
- Important negative distinction: Alchemist action updaters `0x1411050F0`, `0x141105220`, and `0x1411052B0` update other fields (keys 8–15 / +0x1C etc.) and do not write state +0x08. Do not attribute Type154 progress to Mix/Enchant without evidence.
- The callback's indirect dispatch registration, raw receive opcode, semantic name of the 24-byte record, and matching Server ACK/notify source remain unknown. Server StatSystemMyInfoAck is variable page/title/node data and is not proven to be this 24-byte payload.
- New report: `reports/R188607/R188607_Helper_Type154_Key1_State_Payload_Trace.md`.
- No production source/opcode/SQL/config changes; no build, runtime, DB, packet capture, or live Client test.
- Next: trace the indirect callback registration for `0x1415ED490` back to the receive parser/raw opcode, then identify the matching Server serializer and authoritative data source.


## 2026-12-15 — Direct Helper Shop raw1127 / UserPoint 2904 path completed

- Recovered the SHA-verified EXE from Library and traced the Client request builder:
  - RTTI identifies `CGameUserPointManagement@USER`, vtable `0x141F5A310`.
  - `0x141678750` writes raw opcode `0x0467` (1127) and one DWORD rewardGroup.
  - Internal manager request/cache path `0x141678570` calls that builder when the point record needs refresh.
  - Helper Shop callsites `0x1400FA0F9`, `0x1400FC5F6`, and `0x1400FF88C` pass `0x0B58` (2904) through the UserPoint manager.
- Server cross-validation:
  - `R188607OpcodeTable.cs`: raw1127 -> logical1924; raw364 -> logical1010.
  - `ClientConnection.cs:1292` dispatches logical1924 to `LobbyHandle.Handle_GetUserPoint`.
  - Handler reads one Int32 rewardGroup and calls `usp_requestUserPoint(userNum,rewardGroup)`; C# reads `pointAccumulated` and `pointCurrent`.
  - `GetUserPoint.cs` serializes type, accumulated/total, current as three DWORDs (raw364 ACK).
- Conclusion: existing Server UserPoint balance-query handler already supports group 2904 structurally; do not create a duplicate request path. This is read-only and does not establish Reward Step grant/write or claim idempotency.
- Reports updated: `R188607_HelperPoint_2904_UserPoint_Path.md` and `R188607_UserPoint_2904_PlayerReward_Procedure_Candidate_Audit.md`.
- Remaining uncertainty: Client ACK receive parser assignment of total/current to its internal record offsets; this does not block proving request group 2904. Reward Step class-2904 grant/write remains unproven.
- No production source/opcode/SQL/config changes; no build, runtime, DB, packet capture, or live Client test.
- Next: trace the indirect callback/raw receive source for Type154's 24-byte state payload; separately inspect any available SQL definitions for player-facing reward procedures only if they exist in source.


## 2026-12-15 — Type154 callback pointer-array position refined

- Refined the indirect callback table location: function-pointer array begins at .rdata VA `0x141F52760`; zero-based slot25 (entry VA `0x141F52828`) points to `0x1415ED490`, and slot26 points to `0x1415ED570`.
- The array has no immediately preceding MSVC Complete Object Locator and no direct code reference to its base was found in the static scan. It is not yet classified as a packet dispatch table or normal RTTI-backed vtable. Slot25 does not imply raw opcode25 or condition type154 as a network opcode.
- Added this evidence to `R188607_Helper_Type154_Key1_State_Payload_Trace.md`. Registration owner and receive parser remain the exact next target.


## 2026-12-15 — Type154 paired state callback trace refinement

- Further disassembled both callback implementations:
  - `0x1415ED490` copies 24 bytes from RDX offsets +0x00..+0x17 into shared state +0x04..+0x1B, then emits Client Mission event DWORDs (154,1) through `0x1417224E0` when the session/state gate allows the update.
  - `0x1415ED570` performs the same gate pattern and copies 24 bytes into the adjacent state range +0x1C..+0x33, but does not emit the same Type154 event.
- Both callbacks obtain the state object through `0x141105000` and consult the global/session object at +0x5430 through the same helper path. Their destinations form a contiguous 0x30-byte state region, supporting a paired state-update hypothesis. This does not prove one network packet invokes both.
- Type154 evaluator key1 maps to state +0x08, specifically DWORD +0x04 within callback A's 24-byte payload. Callback B does not supply that field.
- The function-pointer array at `0x141F52760` still has slot25 -> callback A and slot26 -> callback B, but no direct reference to the array base was found. Do not infer network opcode from either slot.
- Updated report: `reports/R188607/R188607_Helper_Type154_Key1_State_Payload_Trace.md`.
- Exact unresolved edge: identify the owner/registration that invokes these callbacks and trace the source of RDX back to Client receive parsing/raw opcode; then match to a Server serializer and authoritative data source.
- No production source/opcode/SQL/config changes; no build, runtime, DB, packet capture, or live Client test.


## 2026-12-15 — Type154 raw receive and authoritative Individual Game Record field crosswalk completed

- Recovered and disassembled the SHA-verified R188607 EXE and traced the generic receive dispatcher `0x1406C7380` (jump table `0x1406E5B88`, index rawOpcode-2).
- Raw1989:
  - Client CSV: `eRoom_INDIVIDUAL_GAME_RECORD_NOTIFY`, fixed `b24`.
  - Receive case `0x1406D07CB` calls wrapper `0x140761DF0`, which requests exactly `0x18` bytes from common stream reader `0x1402DF230`.
  - Case dispatches to `CTRNetEventHandler` vtable slot292 (`+0x920`) -> `0x1415ED490`.
  - Callback A copies 24 bytes into condition-state object +0x04..+0x1B and emits Client Mission event (154,1).
- Vtable ownership correction:
  - Correct vtable base `0x141F51F08`; COL pointer `0x142689728`; Type Descriptor is `.?AVCTRNetEventHandler@@`.
  - Callback A is slot292 at `0x141F52828`; callback B is slot293 at `0x141F52830`.
  - Earlier local slot25/26 and “no COL” notes were wrong because the inspected subrange at `0x141F52760` was mistaken for the vtable base. They are explicitly withdrawn in the updated report.
- Server crosswalk:
  - `RoomServer/RoomServer.Packet.Send/GameRoom_UpdateIndividualGameR.cs` writes six Int32s in order: playCount, distance, clearCount, firstCount, secondCount, thirdCount. The second DWORD is returned column `distance`.
  - `GameModeHandle.GameMode_MiniGame_RoundThread` sends this notification after its result path.
  - Room logical opcode1451 maps to raw1989 in `R188607RoomOpcodeTranslator`; `RoomServer.Structuring.Account.SendAsync` applies the room TX translation for `WriteRoomOpcode` packets.
  - Type154 evaluator Map Key1 -> state +0x08 -> second DWORD of raw1989 -> Server-returned Individual Game Record distance. Evaluator scales it by /100. Therefore Client Type154 achieved metric is distance/100.
- Adjacent callback B is also resolved:
  - raw1124 `eServer_INDIVIDUAL_MISCELLANEOUS_NOTIFY`, descriptor `b32`, parser case `0x1406D0810`, wrapper `0x1407616B0` reads 32 bytes and calls vtable slot293 -> `0x1415ED570`.
  - Callback B copies 32 bytes (two movups blocks) into state +0x1C..+0x3B. Earlier 24-byte interpretation is corrected.
  - Server `LoginUserIndividualRecordMiscellaneous` serializes eight counters in that 32-byte record; R188607 outer candidate map contains raw1124 -> logical874.
- New definitive report: `reports/R188607/R188607_Helper_Type154_IndividualGameRecord_Receive_And_Server_Crosswalk.md`. Existing Type154 trace report corrected and linked to the new crosswalk.
- Remaining: SQL body of `usp_IndividualRecordUpdateGame` is unavailable, so aggregation/transformation semantics are not assumed. Build/runtime/DB/packet capture/live Client verification not performed. No production source/opcode/SQL/config changed.
- Next: design a Server-side Reward Step validator that reads the existing Server-owned Individual Game Record distance contract, normalizes it by /100, and compares against the proven Helper StepInfo thresholds. Keep step cursor/idempotency and class100/class2904 grant transaction as separate blockers; do not use client-supplied kind15 achievedPoint.


## 2026-12-15 — Type154 MissionKind15 progress now uses Server-owned Individual Record distance

- Modified `AgentServer/AgentServer.Holders/MissionHolder.cs`:
  - Added `TryGetIndividualRecordDistance(userNum, out distance)`, calling existing `usp_IndividualRecordGetGame(userNum)` and reading the existing `fdDistance` result field.
  - Missing result row defaults to distance 0, matching the existing login snapshot serializer's zero-initialized record. DB exceptions fail closed and are logged.
  - In `UpdateByCondition` for `kind == 15`, when the submitted condition set includes a Type154 definition, the Server reads the authoritative distance once, calculates `distance / 100`, and substitutes it for the client-supplied achievedPoint.
  - For an accumulative Type154 definition, the persisted value cannot regress below the previous achievedPoint.
  - If the authoritative read fails, the update returns false; `Handle_UpdateMission` emits `UpdateMissionFailed_ACK`. Other types/kinds retain existing behavior.
- This is supported by the verified raw1989 -> callback -> Type154 distance field crosswalk and the existing AgentServer `LoginUserIndividualRecordGameRecord` use of `usp_IndividualRecordGetGame.fdDistance`.
- New report: `reports/R188607/R188607_Helper_Type154_ServerProgress_Authoritative_Read_Guard.md`.
- Scope: this blocks client-forged Type154 progress through the current MissionKind15 update path. It does NOT implement the Reward Step claim endpoint, StepIndex cursor, reward idempotency, or class100/class2904 grant transaction. Other Helper condition types still require authoritative sources.
- No SQL/table/schema/opcode/ACK/config changes. The stored procedure body remains unavailable; no internal SQL semantics inferred.
- Verification: static source review only. No Release build, tests, runtime, DB execution, packet capture, or live Client verification.
- Next: design a Server-owned StepInfo threshold source and replay-safe claim cursor; then identify a player-facing class2904 grant path. The inspected MissionHolder has no StepInfo loader, so do not hardcode the Client resource table into production code without a controlled resource-loading design.


## 2026-12-15 — Type154 guard boundary clarified

- Confirmed `MissionHolder.ConditionDBCheck` still omits Type154 and `Handle_CompleteMission` calls this separate legacy check before `usp_mission_CompleteMission`. The SQL procedure body is unavailable, so do not claim the Type154 progress patch proves legacy CompleteMission eligibility.
- The new guard only prevents future client-forged Type154 achievedPoint values through the MissionKind15 UpdateByCondition path. Old forged values persisted before this patch may remain.
- A Reward Step claim handler must re-read the authoritative Individual Record distance at claim time; it must not trust cached or previously persisted achievedPoint. Clarification appended to `R188607_Helper_Type154_ServerProgress_Authoritative_Read_Guard.md`.


## 2026-12-15 — Helper Condition Types 44/65 stage event analysis

- Rejoined the R188607 research resources (EssenMissionInfo + ConditionGroupList + ConditionGroup): Helper set = 103 missions, 103 groups, 263 condition rows. Type44 = 51 missions (23699–23749), descriptions are stage-play-count tasks. Type65 = 9 missions (23750–23758), descriptions are Normal-difficulty boss-clear-count tasks.
- Type65 resource/map-list crosswalk:
  - 23750 Boss Training -> 80-02
  - 23751 Hellfire -> 81-02
  - 23752 Toy Valley / Abandoned Amusement Park -> 82-02
  - 23753 Forgotten Angel Temple -> 83-01
  - 23754 Frozen Mountain -> 84-01
  - 23755 Sweet Forest -> 85-01
  - 23756 Snow Queen -> 86-01
  - 23757 Abyss Demon Temple / Haru -> 801-01
  - 23758 Re: Boss Training (Henry) -> 800-01
  - These are the basic-map entries in the respective map_list_boss resource files; numeric conversion to Server MapNum still needs validation against deployed map data.
- Client Type44 event:
  - Event id 0x2C (44) emitted from function 0x141655E80; value comes from optional-like payload via 0x140175D00; event is sent through helper 0x1417237B0 and then 0x1417224E0.
  - Type44 evaluator resolves nested child records (root type1, subtypes31/80) and uses a current map/mode selector. Exact event-value-to-Server-PlayingMapNum mapping and nested child data origin remain unresolved.
- Client Type65 event:
  - Event id 0x41 (65), value1, emitted by 0x141474D74 and 0x1414765BE after Client global game-mode gating.
  - Type65 evaluator includes nested child types1/31/80 and additional 156/157 lookups. Exact success/difficulty predicate still needs mapping.
- Server source boundary:
  - NormalRoom has integer MapNum, PlayingMapNum, GameMode, RoomKindID, RuleType and isPlaying.
  - GameRoomEvent.Execute_GameEnd is the result boundary.
  - GameRoomHandle.Handle_GameEndInfo reads Client-supplied GameEndType Int16 and RaceDistance float and assigns them directly. No independent boss-clear validation was found in that handler.
  - GameEndType 1/2/5 are ranked result states and 3/4 nonfinish/failure-like in ordinary mode, but because the values are Client-supplied they are not sufficient proof of a Type65 boss clear.
- New report: reports/R188607/R188607_Helper_Type44_Type65_StageEvent_And_Server_Result_Audit.md.
- No Type44/65 production code changes. Next: trace Type44 optional payload and exact MapNum mapping; trace Type65 clear/difficulty predicate; do not implement from client achievedPoint or client GameEndType alone.


## 2026-12-15 — Normal Room game-end Individual Record sender callsite added

- Found a second sender callsite in `RoomServer/RoomServer.Packet/GameRoomEvent.cs::Execute_GameEnd`: after rank/result processing, the Server iterates participants and sends `GameRoom_UpdateIndividualGameRecord` for each player, then sends `GameRoom_RewardResult`.
- This proves raw1989 Individual Game Record Notify is part of the normal game-end result path, not only the separate GameMode_MiniGame_RoundThread path.
- `NormalRoom` owns `PlayingMapNum`, `GameMode`, `RoomKindID`, and `RuleType`, which are candidate server-owned fields for Type44/65 stage validation.
- Added to `R188607_Helper_Type154_IndividualGameRecord_Receive_And_Server_Crosswalk.md`. SQL aggregation semantics remain unknown.


## 2026-12-15 — Consolidated correction of earlier Type154 hypotheses

- Withdraw the earlier working hypothesis that Helper Type154 was sourced from Alchemist Mix/Enchant counters. Definitive source is Client raw1989 eRoom_INDIVIDUAL_GAME_RECORD_NOTIFY; Type154 reads its second DWORD (Individual Game Record distance) and divides by 100.
- Withdraw the earlier callback table interpretation as a standalone .rdata array with local slots25/26 and no COL. Correct RTTI-backed CTRNetEventHandler vtable base is 0x141F51F08, COL 0x142689728; callback A is slot292 and callback B slot293.
- Withdraw the earlier callback-B 24-byte copy length. Callback A raw1989 reads/copies 24 bytes; callback B raw1124 reads/copies 32 bytes to state +0x1C..+0x3B.
- The raw1989 receive parser and normal Server game-end sender are now identified; see R188607_Helper_Type154_IndividualGameRecord_Receive_And_Server_Crosswalk.md.
- The kind15 Type154 progress guard is implemented in MissionHolder. It does not secure legacy CompleteMission gating or Reward Step claim; claim-time revalidation remains required.


## 2026-12-15 — Remote branch snapshot checked before documentation commit

- Branch: work/r187237-room-inner-opcode-compat
- HEAD before the context snapshot commit: 8f5c970887f8acfbb1fbee5053c2df6ee874571c
- Compared to continuation-start HEAD a75b13b2ec7eb450513b124c92cce203603b28e8: ahead 32, behind 0.
- This continuation changed MissionHolder.cs plus current-context/worklog and Type154/Type44/Type65 reports; all changes are committed through GitHub API.
- No local clone/worktree was inspected. Re-check remote HEAD before next source edit.


## 2026-12-15 — Corun boss-energy trust boundary checked for Helper Type65

- Rechecked active Branch HEAD before this increment: `788f2126d3fd4e46eabbbe1e5b3ebd9a82972cc4`.
- Cross-checked `RoomServer/RoomServer/AgentServer.cs`, `RoomServer/RoomServer.Structuring.Opcode/R188607RoomOpcodeTranslator.cs`, `RoomServer/RoomServer.Packet/GameModeHandle.cs`, `RoomServer/RoomServer.Structuring/NormalRoom.cs`, and the existing Type44/65 report.
- Confirmed R188607 Room mappings and dispatch for Corun boss-energy requests: raw1236 -> logical1928 Set Boss Energy; raw240 -> logical1908 Decrease Boss Energy; raw906 -> logical1502 Set Object Boss Energy; raw196 -> logical2065 Decrease Object Boss Energy; raw63 -> logical1634 Increase Object Boss Energy.
- `CorunMode_SetBossEnergy` assigns the room HP from a Client-supplied Int32 divided by the configured ratio; `CorunMode_DecreaseBossEnergy` subtracts a Client-supplied delta. Object-boss HP set/decrease/increase handlers likewise use Client-supplied initial HP/deltas. NormalRoom's GameMode5 goal gate checks CorunBossHP, but that value is client-fed.
- Therefore CorunBossHP==0 / object-boss HP==0 is not independent server proof of a boss clear. This is a Corun-specific negative finding only; no direct join between these Corun packets and Helper Type65's nine mission resources has been established.
- The normal game-end path still accepts Client-supplied GameEndType/RaceDistance in `GameRoomHandle.Handle_GameEndInfo`; `GameRoomEvent.Execute_GameEnd` calculates rank and sends Individual Game Record/reward packets. No Type65 clear/difficulty predicate is proven.
- Updated `reports/R188607/R188607_Helper_Type44_Type65_StageEvent_And_Server_Result_Audit.md` with this trust-boundary addendum.
- No production source, opcode approval, SQL, or config change. Static source/translator review only; no build, runtime, DB, packet capture, or live Client verification.
- Next: trace Client Type65 producer predicates at 0x141474D74 / 0x1414765BE and establish any exact Type65 resource-code -> deployed Server MapNum/GameMode join before implementing progress.


## 2026-12-15 — Type65 Client producer predicates narrowed to BossCtrl paths

- Re-materialized Library `trgame_unpacked(1).exe`; SHA-256 rechecked as `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`.
- Disassembled Client Type65 producer helpers `0x1414763E0` and `0x141474B40` plus their callers.
- Producer `0x1414763E0` emits (65,1) through `0x1417224E0`. Caller `0x1404E0E6A` is in a path containing string `BossCtrl` and queries `boss_gauge_only_`; helper validates a keyed record, queries that property via `0x141460740`, calls vtable methods +0x20/+0x30, requires return 6 and an additional DWORD <=0 before event emission. Exact field/method semantics and difficulty meaning remain unresolved.
- Producer `0x141474B40` is a second Type65 event source. It checks an eligible Client object-list node with DWORD +0x30 == 0xA0, obtains values through virtual methods, validates a keyed ConditionGroup record, and emits only on a branch where the caller-supplied EDX difference is non-positive. Multiple callsites found; caller-specific fields are not named.
- Type65 is now narrowed to Client BossCtrl/state-evaluation paths, not simply a generic GameEndType notification. No proof connects Client BossCtrl to Server NormalRoom.CorunBossHP/ObjectBoss; do not treat them as the same state. Corun boss-energy handlers are client-fed as recorded in the prior addendum.
- Updated `reports/R188607/R188607_Helper_Type44_Type65_StageEvent_And_Server_Result_Audit.md` with producer-level disassembly evidence.
- No production source, opcode mapping/approval, SQL, or config change. Static Client EXE analysis + Server source review only; no build/runtime/DB/packet capture/live Client test.
- Next: resolve BossCtrl field/method semantics and producer-A caller contexts, then establish exact Client map ID / Server MapNum / RoomKind / difficulty join before any Type65 Server progress implementation.


## 2026-12-15 correction — Type44 generic event adapter reclassified

- Re-disassembled `0x141655E80` in the SHA-verified R188607 EXE. It is a generic event adapter: copies R8D to R12D, writes R12D as event type, writes a separately derived value, then dispatches via `0x1417224E0`. It calls `0x140175D00` in several branches, not a Type44-exclusive path.
- Static callsite scan found immediate event arguments 1–8. Dynamic caller `0x140F55B13` passes `[rbp+0x80]`; its runtime value/meaning is unknown. Route through `0x141184130` has callers passing 3 and 4.
- Corrected the prior overclaim: no Type44-specific callsite passing 44 has yet been proven. Do not identify `0x141655E80` as a dedicated Type44 producer or equate its optional payload with Server PlayingMapNum until a Type44 caller is confirmed.
- Updated the Type44/65 report to record the correction. No production code/opcode/SQL/config change; static Client disassembly only.
- Next: resolve the dynamic event field at `0x140F55B13`, find any callsite passing event type44, and then trace its payload source.


## 2026-12-15 — Type44 exact emitter path reconfirmed; previous correction superseded

- Full disassembly of `0x141655E80` located the internal Type44 branch at `0x141656D5A–0x141656D75`. The routine is multi-event, but it does emit Type44 internally; the prior correction withdrawing the Type44 path was incorrect and is superseded.
- Client global GameMode at `[state+0x248]` must equal 3 or 4 for this branch. R13 is an optional-like object. `0x140175D00` returns 0 if disengaged, otherwise unwraps its Int32 payload. Optional value 5000 (`0x1388`) and unwrapped value 40000 (`0x9C40`) skip the Type44 block.
- At `0x141656D75`, EDX=44 and R8D=the unwrapped optional Int32 are passed to `0x1417237B0`. That helper builds an 8-byte record [DWORD eventType=44, DWORD value] and dispatches via `0x1417224E0`.
- The Type44 value is proven to be an optional Int32, but its semantics are not yet proven as MapNum/StageID. Do not map it to Server PlayingMapNum until the caller that constructs R13 is traced and numeric map identity is corroborated.
- Updated report with a correction-to-correction so the audit trail remains explicit. Static Client EXE analysis only; no production changes, build, runtime, DB, packet capture, or live Client test.
- Next: trace the callsites feeding R13 into `0x141655E80`, identify the optional's source field, then correlate with Client map IDs and Server MapInfo/RoomKind.


## 2026-12-15 correction — Type65 producer-B property attribution

- Rechecked caller `0x1404E0D80–0x1404E0E89` and helper `0x1414763E0`. Caller queries `ObjectBossEnergy` then `DecreaseObjectUserAttack`. If DecreaseObjectUserAttack is absent, it passes BossCtrl-associated fields (+0x24C/+0x254/+0x260) and record value into helper B, which emits Type65=1 after checks. If present, caller takes a separate branch that queries `boss_gauge_only_`.
- Helper B itself calls `0x141460740` with `UseHealImage` (string 0x141D09CA8), not `boss_gauge_only_`. It then calls vtable +0x20, `0x14150D740(…,4)`, vtable +0x90 and +0x30; return must be 6 and an additional DWORD <=0 before event emission.
- Withdraw earlier attribution that helper B queries `boss_gauge_only_`. Current interpretation: Type65 producer B is reached from an ObjectBossEnergy path gated by absence of DecreaseObjectUserAttack and checks UseHealImage. The semantics of these properties/counters and Server-side equivalent remain unknown.
- Updated Type44/65 report; no production changes. Static Client EXE analysis only.


## 2026-12-15 — Type65 producer-A caller inputs traced

- Checked callers `0x140999DE9`, `0x1409A8D4C`, `0x140A875A3`, `0x140B4F2B6`, and `0x140B59DDE` of helper `0x141474B40`.
- Observed caller pattern: virtual method +0x280 returns a value; caller subtracts a threshold/value and passes the signed difference in EDX with R8D=-1. In one caller, GameMode 2 takes alternate path `0x140726410`; other modes use Type65 producer A.
- Producer A checks an eligible Client node with DWORD +0x30 == 0xA0, validates a keyed ConditionGroup record, and emits (65,1) only when EDX difference <=0 and the checks pass. This is a generic threshold-crossing pattern; boss-death semantics are not proven.
- Producer B separately follows the ObjectBossEnergy / no-DecreaseObjectUserAttack path and checks UseHealImage; the boss_gauge_only_ check is an alternate branch, not helper B.
- Therefore Type65 has at least two distinct Client emission routes. Do not assume all nine Helper Type65 resource rows use one BossCtrl field or a single Server boss HP state.
- Updated Type44/65 report. Static Client EXE disassembly only; no production changes or runtime/build/DB verification.
- Next: resolve ConditionGroup key/record and +0x280 virtual targets; correlate Type65 resource rows to producer A vs B and identify an independently verifiable Server-side condition.


## 2026-12-15 — Type44 PlayMapNum and Server start-loading path matched

- Client `CTRNetPlayManager::startLoading` log string `Loading.%s:RoomMapNum=%d PlayMapNum=%d RoomKind=%s` identifies the optional Int32 as PlayMapNum, distinct from the manager's RoomMapNum field. Type44 emits that optional PlayMapNum as event value (type44) via `0x1417237B0`; the Type44 evaluator uses the value as an Int32 map key via `0x141721900` and then resolves nested condition records/child types 31/80.
- Type44 Client gate: GameMode `[state+0x248]` == 3 or4; skip if engaged PlayMapNum == 5000 or unwrapped value == 40000.
- Server path: `RoomServerHandle.Handle_StartLoading` reads map Int32 + loadingFlag byte + randseed Int32; sets PlayingMapNum, calls BonusStageSelect (can replace PlayingMapNum), then broadcasts GameRoom_StartLoading with final PlayingMapNum. The ACK serializes mapId first. This final server value is the strongest counterpart to Client PlayMapNum.
- Trust boundary: Handle_StartLoading accepts client-supplied map num; unknown MapInfo uses fallback and continues, RoomKind mismatch only logs and continues, no equality/allowed-override validation against room.MapNum, and no generation/deduplication guard. Thus PlayingMapNum is exact ACK value but not fully authoritative until validation/idempotency is added.
- Candidate integration: after final BonusStageSelect map resolution and before ACK broadcast, update each participating user's Type44 mission progress once per room-start generation. Type44 event is at loading start, not GameEnd. This is a design candidate only.
- AgentServer MissionHolder.UpdateByCondition(kind15) accepts absolute server-provided achieved points and persists; Type44 must map PlayMapNum membership to condition rows and increment/compute progress, not pass map ID as achievedPoint. RoomServer currently has no direct MissionHolder call; safe integration needs an internal RoomServer→AgentServer message and dedupe.
- Updated Type44/65 report. No production source/opcode/SQL/config changes; static Client EXE and Server source validation only. No build/runtime/DB/packet capture/live Client test.
- Next: validate Type44 map-list values against deployed MapInfo/MapRoomKinds, establish Client GameMode3/4 to Server GameMode/RoomKind, and design an idempotent per-user internal update message. Only then implement.


## 2026-12-15 — Helper Type44/65 condition-resource crosswalk completed

- Read research repo `Vaelith7K/TalesRunner-R188607-Server-Research` main commit `3b0f4718fc57ba9b1a8ab00085fc4f95aa56654f`, including ConditionGroup, ConditionGroupList, HelperMissionInfo, and MissionStepInfo.
- All 51 Type44 missions 23699–23749 map through ConditionGroupList to groups with Type1 GoalPoint = numeric MapNum, Type44 condition `operator=2, goal=2100000000, accumulative=true`. All 51 MapNum values were found in the fetched 18 map_list resources. Client Type44 event value is PlayMapNum and evaluator uses it as map key.
- Type44 crosswalk MissionNum→MapNum: 23699:701, 23700:5035, 23701:1606, 23702:1202, 23703:1201, 23704:801, 23705:601, 23706:502, 23707:401, 23708:302, 23709:151, 23710:1204, 23711:101, 23712:1401, 23713:1601, 23714:1605, 23715:1610, 23716:10045, 23717:5182, 23718:5148, 23719:10002, 23720:10001, 23721:5025, 23722:5018, 23723:5016, 23724:5014, 23725:10020, 23726:5159, 23727:5132, 23728:5160, 23729:1611, 23730:5181, 23731:5189, 23732:5200, 23733:4121, 23734:4111, 23735:4113, 23736:4115, 23737:753, 23738:917, 23739:4125, 23740:5191, 23741:5187, 23742:5128, 23743:5131, 23744:10033, 23745:10032, 23746:5150, 23747:5194, 23748:5145, 23749:5149.
- All 9 Type65 missions 23750–23758 have Type1 GoalPoint map IDs 8002,8102,8202,8301,8401,8501,8601,80101,80001 and Type65 condition `operator=2, goal=2100000000, accumulative=true`. These exactly match `# 기본맵` entries in boss map-list files (Normal base map; mission descriptions say Normal).
- Type65 crosswalk: 23750:8002, 23751:8102, 23752:8202, 23753:8301, 23754:8401, 23755:8501, 23756:8601, 23757:80101, 23758:80001.
- MissionStepInfo thresholds for these missions are 1,5,10. Type44 is per-map accumulated play count; Type65 is per-map accumulated boss-condition count, but no authoritative Server boss-clear signal is proven.
- Server MapHolder uses Int32 MapNum keys and MapRoomKinds by RoomKind. Resource IDs can join to the same numeric key, but deployed DB rows are not available here.
- Updated Type44/65 report with full crosswalk tables. No production code, SQL, opcode, or config change. Static Client EXE + resource + Server source analysis only.
- Next: verify Server GameMode 3/4 ↔ Client GameMode 3/4 using authoritative RoomKind/DB evidence; design safe idempotent per-user Type44 update at start-loading; continue Type65 boss-clear trust audit.


## 2026-12-15 — Server MapNum trust boundary checked

- `RoomServer/RoomServer.Holders/MapHolder.cs`: MapInfos keyed by Int32 fdMapNum from `usp_getMapInfo`; MapRoomKinds keyed by fdRoomKindID from `essenmapnumbyroomkind` rows.
- `MapHolder.ResolveChangeMap(roomKindId, requested, current)` returns any requested>0 value directly without checking MapRoomKinds. Only requested<=0 path uses the allowlist/current map.
- `RoomServerHandle.Handle_StartLoading` accepts client num; missing MapInfo falls back to default and continues; RoomKind mismatch logs warning but continues.
- `RoomKindInfo.GameMode` is copied directly into NormalRoom.GameMode; Server mode3 has explicit Relay setup; mode4 falls through default 8-player setup. Exact Client GameMode3/4 ↔ Server RoomKind/GameMode join remains unproven.
- Therefore room.MapNum and PlayingMapNum are not fully server-authoritative today. Type44 progress should require MapInfo existence + MapRoomKinds membership and a stronger check against room-selected map/known server override. Do not broadly alter map selection until RoomMapNum/PlayMapNum difference is fully understood.
- Added trust-boundary section to Type44/65 report. Static source only; no DB rows or runtime map selection test.


## 2026-12-15 — Class2904 Reward Step amount and ACK refresh path resolved

- Parsed `essenmissionrewardinfo.txt` for missions 23699–23758: 180 class2904 rows, RewardID=0. Type44 23699–23749 amounts 2/2/3 by steps1/2/3; Type65 23750–23756 amounts 2/2/3; Type65 23757–23758 amounts 7/7/15.
- Disassembled Client `0x141666400`: class2904 branch passes only class ID 2904 to `0x141667670`; it does not forward RewardID or amount. `0x141667670` performs UserPoint cache tree lookup/insert, not a balance increment. Separate raw1127 query requests group 2904 from Server.
- Thus Server must persist class2904 points during Reward Step claim before the Client refreshes balance. Do not apply ACK amount locally or interpret it as current balance.
- Server has explicit point-write-shaped GM tool `usp_GM_giveUserPoint(nickname,rewardGroup,point)`, but it is GM-only, procedure body absent, and Server repo has no SQL files. Do not reuse as player claim. `usp_requestUserPoint` remains read-only.
- Updated three reward/point reports. No production source/opcode/SQL/config change; static Client EXE + resource + Server source only.
- Next: trace the Client Reward Step success ACK's class2904 branch and the Server claim persistence contract; investigate whether any player-facing stored procedure has a verified point grant side effect. Do not infer from opaque procedure names.


## 2026-12-15 — Reward Step legacy-path equivalence rejected

- Current Server `Mission.Handle_MissionGiveReward` reads only `missionKind` + `missionNum`, hardcodes `challengeState=5`, calls `usp_mission_GiveRewardEx`, updates mission-level challengeState, and emits legacy `MissionGiveReward_ACK`.
- `usp_mission_GiveRewardEx` C# parameters: userNum, missionKind, missionNum, pLucky, challengeState, strengthenItemNum=-1. It returns MissionNum list + rewardType/rewardID/amount/playTime rows. It has no StepIndex parameter; its SQL body is unavailable.
- Legacy ACK framing differs: missionList count + (kind,missionNum) pairs + reward count + 20-byte rows. New Reward Step framing is fixed 8-byte header + count + 20-byte rows; same row stride alone does not establish equivalence.
- Server `MissionInfo` model has only mission-level challengeState and condition points; no per-step claimed state. No StepInfo/step-claim loader found.
- Therefore raw1651 must not be routed to legacy handler and `usp_mission_GiveRewardEx` must not be reused as a step claim without SQL body and transaction/idempotency proof.
- Updated Reward Step request/parser reports and context. No production source/opcode/SQL/config change; static source inspection only.
- Next: obtain verified definition/behavior of the existing Server reward and UserPoint write procedures, or design an explicit new atomic per-step claim schema; then implement RX/TX mapping and serializers together with replay tests. Keep opcode approvals empty until that contract is settled.


## 2026-12-15 — Reward Step failure status lookup traced

- Client raw1851 callback passes the sign-extended Int16 status separately to UI routine `0x141727200`.
- The UI routine has a 0–39 jump table mapping status to message resource IDs: 0→0x416, 1→0x427, 2→0x502, 3→0x41B, 4→0x419, 5→0x500, 6→0x41A, 7→0x420, 8→0x41B, 9→0x425, 10→0x504, 11→0x421, 12→0x424, 13→0x505, 14→0x41E, 15→0x41D, 16→0x413, 17→0x414, 18→0x418, 19→0x4FF, 20→0x503, 21→0x4FD, 22→0x501, 23→0x41A, 24→0xB3C, 25→0x3C6, 30→0x506, 38→0x507. Status39 uses a special clear-string path; 26–29 and31–37 fall through default/empty path.
- Localized message text for those resource IDs is not present in the research repo. Status semantics (e.g. insufficient progress vs already claimed) remain unknown. Do not select a server failure status by guess.
- Added status→message-ID crosswalk to parser contract report. No Server code/opcode/SQL change.


## 2026-12-15 — Type154 distance trust boundary narrowed

- `GameRoomHandle.Handle_GameEndInfo` reads RaceDistance and MapMaxDistance directly from the Client packet and stores them on Account/NormalRoom without visible validation.
- `GameRoom_UpdateIndividualGameRecord` calls `usp_IndividualRecordUpdateGame` with `distance=User.RaceDistance`, then sends returned cumulative distance as raw1989 DWORD #2. Type154 reads that value /100. AgentServer login also reads `fdDistance` from `usp_IndividualRecordGetGame`.
- The update procedure call has only userNum, clear, distance, first, second, third; no MapNum or MapMaxDistance parameter. Its SQL body is unavailable. Server MapInfo has no MapMaxDistance field; GameRoomEvent also uses client-fed RaceDistance for rank/finish/drop and passes it to `usp_gameresultPlayer(raceRate)`.
- Thus Type154 MissionHolder guard prevents direct achievedPoint forgery, but not inflated RaceDistance submitted at game end. “Server-owned” means DB-persisted, not server-measured. Claim-time fdDistance re-read is necessary but not anti-cheat sufficient.
- No safe max-distance clamp is proven from current Server MapInfo or stored procedure contracts. No code change made; record this as a trust boundary before Reward Step implementation.


## 2026-12-15 — Type154 mission/step resource contract completed

- Sole Type154 Helper mission: MissionNum23693, Kind15, name `วิ่งสบายๆ Lv.%d`, description `ระยะวิ่งบรรลุ %dkm`.
- Condition group13284 / condition62129 / Type154 / operator2 / GoalPoint2,100,000,000 / accumulative=true.
- MissionStepInfo contains 10 thresholds: 100,200,500,1,000,2,000,3,500,5,000,7,000,10,000,15,000. These are post-Client-scale values (Client metric = Individual Game Record distance /100); raw DB unit/aggregation formula remains unknown because usp_IndividualRecordUpdateGame body is unavailable.
- MissionHolder has no StepInfo loader. Reward Step must not treat GoalPoint2.1b as the step threshold; it must use the ten MissionStepInfo rows from a verified source.
- Added resource cross-check to Type154 crosswalk report.


## 2026-12-15 continuation checkpoint — Reward Step remains DB-contract blocked

- Verified remote branch `work/r187237-room-inner-opcode-compat`; current HEAD before this checkpoint was `e5ff2f4bf16f8e43096a38276c79f22aa86441ba` (latest report/context commit). GitHub combined commit status returned zero status entries; this is not a successful build result.
- The only repository workflow is `.github/workflows/r187237-room-compat-build.yml`, manual `workflow_dispatch`, and its comment says owner authorization is required for the consolidated run. It was not dispatched. No Build Verification, Runtime Test, or Live Client Verification occurred in this continuation.
- This continuation changed only reports, `.ai/AI_WORKLOG.md`, and `.ai/AI_PROJECT_CONTEXT.md`; no production C# source, opcode manifest, SQL, or config changed.
- Reward Step findings: raw1651 is a distinct 12-byte Client request; raw836/raw1851 are separate ACKs; class2904 ACK consumer does not apply amount locally and requires Server-persisted balance before raw1127 refresh. Legacy `Mission.Handle_MissionGiveReward`/ `usp_mission_GiveRewardEx` has no StepIndex and a different ACK framing; do not reuse it as the new step claim.
- No per-step claimed-state model or StepInfo loader exists in current Server source. `usp_GM_giveUserPoint` is GM-only; its SQL body is absent. `usp_mission_GiveRewardEx`, `usp_IndividualRecordUpdateGame`, `usp_gameresultPlayer`, and `usp_requestUserPoint` SQL bodies are not in the repo. Atomic class100/class2904 grant and replay safety remain unproven.
- Type154 resource: mission23693, ten step thresholds 100..15000; metric is raw1989 Individual Game Record distance /100. The Server reads persisted fdDistance for MissionKind15 updates, but the underlying per-game RaceDistance is client-fed through GameEndInfo and passed into `usp_IndividualRecordUpdateGame`; therefore the metric is DB-persisted, not independently measured. Do not describe it as cheat-proof.
- Next exact work: obtain verified definitions/behavior for the existing reward and distance procedures (or design a new Server-owned atomic step-claim schema), then implement the new RX/TX handler and idempotent claim transaction only after the grant and trust contracts are established. Keep raw1651/836/1851 unmapped until then.



## 2026-12-15 — Legacy mission reward and GM UserPoint SQL supplied and analyzed

- Remote branch/HEAD recovery: `work/r187237-room-inner-opcode-compat` exists. HEAD before this continuation was `a20f865efbb107db560df24c64499306d69adfaf`; report and context updates were committed through GitHub. No local worktree status was available in this session.
- User supplied the full legacy bodies of `usp_mission_GiveRewardEx` and `usp_GM_giveUserPoint`. These are user-provided legacy references, not verified deployed R188607 database definitions; neither was executed.
- `usp_mission_GiveRewardEx`:
  - Signature has userNum, missionKind, missionNum, pLucky, challengeState, strengthenItemNum; no StepIndex.
  - Initial eligibility selects mission rows with `fdChallengeState=2`; reads reward rows from `EssenMissionRewardInfo`.
  - Ordinary classes delegate to `usp_giveRewardByRewardType(userNum,pLucky,pclass,preward,amount,1,@ret)`; class9999 uses the separate random reward path; class2100/mission5046 has a Shu MP special case.
  - It updates mission-level challengeState and returns MissionNum rows plus rewardType/rewardID/amount/playTime rows. It has no per-step cursor/claim ledger and no demonstrated atomic replay-safe step claim.
  - The delegated `usp_giveRewardByRewardType` body was not supplied, so support for class100 or class2904 remains unknown.
- Current Server `Mission.Handle_MissionGiveReward` reads only missionKind+missionNum, hardcodes challengeState 5, and calls the legacy procedure wrapper. Its legacy ACK includes a mission list before reward rows. A shared 20-byte reward-record stride does not make it compatible with the new Reward Step ACK outer framing (8-byte header + count + 20-byte rows). Do not route raw1651 through this legacy path.
- `usp_GM_giveUserPoint`:
  - Resolves nickname to userNum, reads/creates a `UserInfoPoint` row by rewardGroup, increases `fdPointAccumulated` only for positive point deltas, checks current balance underflow, updates `fdPoint`, and returns scalar `ret`.
  - Current C# callsite `AgentServer/AgentServer.Dialog/GMTool_GiveUserPoint.cs` is a GM dialog. It is not a player Reward Step callsite.
  - Supplied body contains no explicit transaction or row lock and no MissionID/StepIndex claim marker; it does not combine item and point grants. Do not reuse it as a player-facing class2904 grant without a verified contract and concurrency/idempotency design.
- R188607 Client evidence remains: 320 Helper MissionStep reward pairs with one class100 and one class2904 row each; class2904 is refreshed via raw1127 group2904, while the existing Server request path is read-only. Client raw836 ACK parser reads 8-byte header + DWORD count + 20-byte records; raw1851 reads 8-byte header + signed Int16 status. Header/trailing row fields remain partly unknown.
- Detailed report created: `reports/R188607/R188607_Legacy_Mission_Reward_And_UserPoint_Procedure_Reference_Analysis.md`.
- Updated `.ai/AI_PROJECT_CONTEXT.md` and this Worklog. No production C#, opcode approval, SQL, or runtime config changed. No DB execution, Release build, runtime test, packet-capture test, or live Client test.
- Next exact work: trace/obtain the actual `usp_giveRewardByRewardType` contract if available; continue authoritative Helper condition-source validation; design a Server-owned per-MissionID step cursor and one atomic replay-safe transaction for class100 + class2904. Keep raw1651/836/1851 unmapped until logical enum collisions, ACK serialization, and reward persistence are resolved.


## 2026-12-15 — Reward grant callsite audit extended

- Verified remote branch still exists. HEAD at start of this follow-up: `dbc66cfac1532ff60b0541df89e846c3e71e2e4d`.
- Inspected current branch `AgentServer/AgentServer.Packet/Mission.cs`, `LobbyHandle.cs`, `MissionHolder.cs`, `ItemHandle.cs`, and `GMTool_GiveUserPoint.cs`.
- Legacy Mission C# wrapper calls `usp_mission_GiveRewardEx`, consumes two result sets, maps only rewardType/rewardID/amount into ExchangeItemInfo and discards playTime. Exceptions are logged and swallowed into empty lists; legacy handler returns without ACK when either list is empty.
- Found `LobbyHandle.ClaimCollectionMonthReward` uses `usp_giveItemByDescNum(usernum,itemDescNum,pcheck,pGiveCount,ret)` for a different monthly Item Collection reward. SQL body unavailable. This does not prove it is the item primitive used by `usp_giveRewardByRewardType` or that it accepts Helper class100 rewards.
- The monthly reward code wraps item grant and marker UPDATE in a MySQL transaction, but reads eligibility before transaction and marker UPDATE has no compare-and-set predicate (`fdIsRewardItem=0`) nor affected-row check. Concurrent double-claim prevention is therefore not established; do not copy this as a replay-safe template.
- `Mission.cs` has separate `usp_quest_Reward` wrapper (quest-only contract; SQL body unavailable). `LobbyHandle.requestUserPoint` uses `usp_requestUserPoint` and reads accumulated/current point values only. The only `usp_GM_giveUserPoint` C# callsite remains the GM dialog.
- Extended `reports/R188607/R188607_Legacy_Mission_Reward_And_UserPoint_Procedure_Reference_Analysis.md` with exact callsite findings and revised candidate evidence table. Updated Project Context.
- No production C#, opcode, SQL, or config changes. Static Server source validation only; no DB, build, runtime, or Live Client verification.
- Next: trace reward-type-specific persistence entry points without conflating distinct procedures. Need actual deployed SQL definitions/schema export to prove class100 and class2904 grant contracts; then design an atomic claim-key/compare-and-set transaction for per-step replay protection.


## 2026-12-15 — Reward data-flow and concurrency audit

- Verified target branch at start of work: `work/r187237-room-inner-opcode-compat`, HEAD `046fd70226ee7d5961c289bdee673f7f779f2333`.
- Inspected full relevant methods in `Mission.cs` and `LobbyHandle.cs`.
- Mission legacy wrapper maps SQL columns `rewardType/rewardID/amount` into `ExchangeItemInfo.type/id/count`; Quest wrapper maps `rewardType/rewardItem/rewardCount` similarly. These are opaque data carriers. Actual reward persistence is hidden in DB procedures, not in those C# wrappers.
- Quest reward path calls `usp_quest_Reward(userNum,questNum,choiceRewardGroupID)`, reads reward rows and missionNum, then updates in-memory quest challengeState=3, completeCount, endTime and linked mission challengeState=2. No Helper StepIndex or per-step idempotency.
- Full monthly Collection claim path confirms eligibility and alreadyPaid are read before transaction. Transaction calls `usp_giveItemByDescNum`, then updates reward marker by user+month only; it does not compare old fdIsRewardItem=0 and does not check affected-row count. Concurrent duplicate grant is possible from visible C# flow unless hidden stored-procedure logic independently blocks it (SQL body unavailable). Do not copy as a safe claim design.
- UserPoint raw request reads rewardGroup; group2904 uses generic `usp_requestUserPoint` read path. Group2100 is special-cased to UserShuInfo.fdMP. No write in this handler.
- Appended detailed source evidence and limitations to `reports/R188607/R188607_Legacy_Mission_Reward_And_UserPoint_Procedure_Reference_Analysis.md`; updated Project Context.
- No Production C#, opcode, SQL, or config changes. No DB execution, build, runtime test, or Live Client verification.
- Next: continue tracing the concrete item and point write entry points but keep stored-procedure internals unclaimed until exact deployed SQL is supplied. Helper Step requires authoritative server-side eligibility plus a unique claim key / atomic compare-and-set transaction that covers both reward classes.


## 2026-12-15 — Direct point/item write-path inventory

- Rechecked branch Context/Worklog/Report and HEAD before continuing; starting HEAD `e62d0da2c972e47b9008bc8be3c40d82add2b8d9`.
- Audited full method bodies in `LobbyHandle.cs` and procedure call sites in `Mission.cs`, `ItemHandle.cs`, `MissionHolder.cs`, and GM point dialog.
- Important correction: `RefreshCollectionProgress` does write `UserItemCollection.fdPoint` by deriving the Collection score from owned item rank points and upserting the cache. This is not generic UserPoint reward group 2904. The nearby source comment claiming no server writer is stale relative to the code.
- Found another possible concurrency issue: monthly Collection points are incremented by a delta computed from a prior cached-score read; increment and cache upsert are not in one transaction/locked operation. Two overlapping refreshes can both apply the same delta. Source-level only, not DB reproduced.
- UserPoint: `usp_requestUserPoint` is read-only; `usp_GM_giveUserPoint` C# callsite is GM dialog. No player-facing UserInfoPoint/2904 writer found in the audited files.
- Item grant inventory: `usp_giveItemByDescNum` monthly Collection reward; `usp_mission_GiveRewardEx` Mission reward; `usp_quest_Reward` Quest reward; `usp_cardPack_CardOpen` Card Pack. Hidden procedure bodies prevent claims about grant internals or R188607 Helper compatibility.
- Added Section 9 to the reward reference report and updated Project Context.
- No Production source, opcode, SQL, or config changes. No build, DB, runtime, or Live Client verification.
- Continue source inventory of reward-producing call paths and associated client refresh/ACK behavior. Keep Collection score and generic UserPoint 2904 as separate domains.


## 2026-12-15 — Reward caller locking and ACK audit

- Inspected Mission reward, Quest reward and Card Pack caller/ACK paths.
- Mission reward is serialized by `lock(currentAccount.missionLock)` within the server process. Empty MissionList or reward list suppresses ACK; otherwise it updates in-memory challengeState=5, flags TR/EXP refresh, and sends MissionGiveReward_ACK. This is not proof of DB/cross-process idempotency.
- Quest reward has no visible caller lock; on nonempty rewards it sends QuestReward_ACK and QuestUserInfo_ACK. SQL duplicate behavior unknown.
- CardPack caller invokes `usp_cardPack_CardOpen`; wrapper consumes reward descriptors from fdType=2 rows, updates in-memory TR from remainGameMoney, and ACKs only on wrapper success. Procedure body unavailable.
- These legacy patterns do not establish R188607 Helper Step packet layouts or grant semantics.
- Added Section 10 to report and updated Project Context. No production source changes or runtime/build tests.


## 2026-12-15 — Attendance and additional reward-path audit

- Recovered current branch Context/Worklog/Reward report and verified `work/r187237-room-inner-opcode-compat` remains identical to HEAD `f93ea070b10328f6870272629c65514f38cbbded` before edits.
- Inspected `AgentServer/AgentServer.Packet/AttendanceHandle.cs`, `FarmHandle.cs`, `ShopHandle.cs`, and `FishingHandle.cs`.
- New Attendance claim path explicitly accepts only reward type 100. It reads `essenrewardgroupdetail`, inserts a unique `usernewattendanceclaim` key (user/date/rewardType), and calls `usp_giveItemByDescNum` for each item in the same transaction. Duplicate-key rejection prevents a second claim for that Attendance key. This is a source-visible atomic/idempotency pattern for Attendance only; it does not prove Helper Step's claim model or class2904 support.
- Farm Exchange calls `usp_exchangeItemGiveReward`; C# maps rewardType/rewardID/amount and updates in-memory TR for class200 and EXP for class500. The procedure body is absent, so class100/class2904 DB behavior remains unknown.
- Selective Package calls `usp_openSelectivePackage` and returns reward rows plus total EXP/TR; its procedure body and class100/class2904 persistence remain unknown.
- Shop buy/gift, Shu/Farm purchase, and Fishing calls are domain-specific flows and are not established as generic Helper reward APIs.
- Updated report Section 11 and appended Project Context. No production C#, opcode, SQL, or config changes.
- Verification: GitHub source fetch/static inspection only. No DB execution, Release build, runtime test, or Live Client verification.
- Next: continue the player-facing class2904 writer and authoritative Helper Step claim/eligibility investigation. Do not activate raw1651/raw836/raw1851 or infer class2904 support from opaque procedures.


## 2026-12-15 — Exchange System and Guild point audit

- Recovered AI_PROJECT_CONTEXT.md, AI_WORKLOG.md, and reward analysis from the target branch. Verified branch work/r187237-room-inner-opcode-compat was identical to HEAD 620ecb6e7119946b04d6ae6d78f2c0c390c95c0f before edits.
- Inspected ExchangeHandle.cs: Exchange System calls usp_exchangeSystem_ExchangeEx(userNum,exchangeID,pCount), consumes resultType/type/id/count, subtracts in-memory TR for resultType0/type200 inputs, and serializes resultType1 reward rows. Procedure body unavailable; no C# class2904 mutation or direct inventory insert is visible.
- Inspected GuildHandle.cs: contribution point and guild point are Guild-specific read paths; add/reset guild skill are separate Guild economy operations; gift box calls opaque usp_guild_useGiftBox. Do not conflate these with UserInfoPoint rewardGroup2904 or Helper Step.
- Inspected ItemHandle.cs, ShopHandle.cs, GameRoomHandle.cs, and LoginHandle.cs. ItemHandle inspected SQL ranges are reads/lookups. Shop character insert is a product-specific duplicate-purchase recovery path, not a generic reward grant. No class2904 writer contract was exposed by these fetched files.
- Code search returned no usable branch-specific matches for the point identifiers; conclusions are scoped to fetched files and inspected ranges, not a repository-wide negative proof.
- Added Section 12 to reports/R188607/R188607_Legacy_Mission_Reward_And_UserPoint_Procedure_Reference_Analysis.md and updated Project Context.
- No production source, opcode mapping, SQL, or config changed. Static source inspection only; no DB execution, Release build, runtime, or Live Client verification.
- Next: inspect remaining packet/domain handlers and helper abstractions for hidden point write callsites. Keep raw1651/raw836/raw1851 unmapped and do not infer class100/2904 effects from opaque procedures.

 
## Helper Reward Step — extended opaque reward-path audit

- Recovered current GitHub state before continuing: branch `work/r187237-room-inner-opcode-compat`, HEAD `cbfe84cfff54fc6a3fdd3b5acdc32244d93fb73d`; comparison against the previously recorded HEAD was identical (0 ahead / 0 behind).
- Read the current `.ai/AI_PROJECT_CONTEXT.md`, `.ai/AI_WORKLOG.md`, and the latest legacy reward/UserPoint analysis report before source review.
- Extended the scoped source audit to `ThankOfferingHandle.cs`, `EventPickBoardHandle.cs`, `Anniversary.cs`, `Archives.cs`, `DiceBoardHandle.cs`, `DolimpanHandle.cs`, `TalesKnightHandle.cs`, and `AgentServer.Database/MySqlCommandHelper.cs`.
- Findings: Thank Offering has separate normal/HC point reads; Dolimpan has a dedicated DolimpanPoint domain; Event Pick Board, Anniversary, Archives, Dice Board, and Tales Knights expose reward/progression stored-procedure wrappers but their SQL bodies are unavailable. C# only visibly updates cached TR/EXP in the identified type-200/type-500 branches; no class-2904 UserInfoPoint writer was established in these files.
- `MySqlCommandHelper` owns its connection and exposes no transaction injection/commit/rollback surface. This limits that helper as a direct vehicle for an external claim-ledger + grant transaction, but does not rule out transactions inside stored procedures or direct-connection callers.
- Added Section 13 to `reports/R188607/R188607_Legacy_Mission_Reward_And_UserPoint_Procedure_Reference_Analysis.md` and continuity notes here.
- Verification boundary: static inspection of fetched branch source only. No SQL procedure bodies, DB execution, Release build, runtime test, or Live Client verification. No production C#, opcode, SQL, or config changes. Keep raw 1651/836/1851 unmapped.
- Next: continue scoped source tracing of remaining reward handlers and DB callsites for any direct UserInfoPoint/group-2904 writer; if none is found, report only the exact inspected scope. Do not implement Helper grant logic until authoritative reward persistence and a user+MissionID+StepIndex atomic claim boundary are proven or explicitly designed.


## 2026-12-15 — RoomServer generic reward and UserPoint candidate trace

- Recovered the branch and verified latest HEAD before this pass was `d0965ee8c15dfd303fbaee89c6417bf80644240c`.
- Inspected `RoomServer/RoomServer.Packet/GameModeHandle.cs`, `GameRoomEvent.cs`, `GameRewardHolder.cs`, `GameRewardResult.cs`, and `GameRoom_RewardResult.cs`.
- Found parameterized `UpdateUserPoint(UserNum,rewardGroup,deltaPoint)` calling `usp_updateUserPoint`; its observed callsite in GameModeHandle uses group 2400 for MiniGame Star Point. This does not prove group 2904 compatibility or that the procedure writes the same storage as `usp_requestUserPoint`.
- Found `GetGameReward` and `GetBonusStageGameReward` calling opaque `usp_gameReward_GiveReward` with parallel group/subgroup/rewardType/rewardID/amount lists and consuming returned reward records. This is a generic game-result grant candidate, but SQL semantics, class2904 support, and claim idempotency remain unknown.
- Competition `UserPointGathering`, Competition event points, and Dungeon Raid points are separate domain balances. Park Capsule V2 inner 10 is explicitly ACK-only and does not grant a reward.
- Added Section 14 to the Reward/Procedure Reference Analysis and updated Project Context. No production code/opcode/SQL/config changes.
- Verification boundary: source fetch/static inspection only; no deployed SQL definitions, DB execution, Release build, runtime, or Live Client verification. Raw 1651/836/1851 remain unmapped.
- Next: obtain authoritative deployed SQL definitions/schema for `usp_updateUserPoint`, `usp_gameReward_GiveReward`, and group-2904 storage before approving any Helper reward path; retain a user+MissionID+StepIndex atomic claim boundary.


## 2026-12-15 — Final RoomServer domain separation pass

- Inspected `RoomServer/RoomServer.Packet/LobbyHandle.cs`, `TowerEvent.cs`, `FarmHandle.cs`, and `FishingHandle.cs`.
- Confirmed RoomServer `usp_requestUserPoint` is a read path; Dungeon Raid point add/read uses dedicated procedures; FarmPoint is a Farm-specific read; Tower Event returns a GiveItem result through an opaque procedure; Farm Exchange repeats the previously audited opaque reward wrapper.
- No new group-2904 writer emerged. The two strongest candidates remain `usp_updateUserPoint` (only observed group 2400 callsite) and `usp_gameReward_GiveReward` (generic game-result reward dispatcher); neither SQL body is available.
- Added Section 15 to the reward analysis report and a brief continuity note. No production source/opcode/SQL/config changes; no DB/build/runtime/live-client verification.


## 2026-12-15 — Additional AgentServer reward and point callsite sweep

- Recovered and read the current Project Context, Worklog, and latest reward/UserPoint reference report from `work/r187237-room-inner-opcode-compat`; verified starting HEAD `3706d8b6ecbe5238c68830c115208028a1ae2910`.
- Inspected additional AgentServer packet handlers including CompetitionEventHandle.cs, HotTimeHandle.cs, TutorialChannel.cs, GuildPlantHandle.cs, AssaultModeHandle.cs, ParkHandle.cs, AlchemistHandle.cs, and other adjacent reward/event/shop handlers.
- No new direct C# writer for `UserInfoPoint` rewardGroup 2904 was established in this additional scope. Guild Plant, Dungeon Raid, UserPointGathering, and Hot Time remain separate or opaque domains.
- Found a Tutorial Channel fallback behavior: when `usp_TutorialChannel_GiveReward` returns false, the handler peeks configured reward descriptors, inserts a `UserTutorialChannelInfo` marker using `INSERT IGNORE`, and sends the reward ACK without a visible grant call in that fallback. SQL procedure internals are unavailable, so possible partial DB effects are unknown. This is not a safe reusable pattern for Helper Reward Step.
- Competition Event's point-reward wrapper maps duplicate/already-received and eligibility errors, but the stored-procedure body is unavailable; no claim-key or atomicity conclusion is made.
- The generic candidates remain `usp_updateUserPoint` (observed caller uses group 2400 only) and `usp_gameReward_GiveReward` (opaque generic reward dispatcher). Neither is approved for class2904 or Helper Step.
- Appended Section 16 to `reports/R188607/R188607_Legacy_Mission_Reward_And_UserPoint_Procedure_Reference_Analysis.md`, and updated Project Context.
- Verification: GitHub source fetch/static inspection only. No deployed SQL definitions, DB execution, production C#/opcode/SQL/migration/config edits, Release build, runtime, packet-capture, or Live Client test.
- Next: obtain authoritative SQL/schema contracts for the candidate procedures and underlying reward routines, or define an approved Server-owned atomic claim/grant schema for `(userNum,missionID,stepIndex)` covering class100 and class2904. Keep raw1651/raw836/raw1851 unmapped until all required contracts are established.


## 2026-12-15 — Helper condition event-source trust audit

- Re-read current Context, Worklog, and Reward Step evidence reports at GitHub HEAD `4b74dd35ba896b0b65c7820cf2cd1fb8e22c1bcd`.
- Revalidated `MissionHolder.UpdateByCondition`: a narrow Type154 MissionKind15 override already exists and reads `usp_IndividualRecordGetGame.fdDistance / 100`, failing closed if the read fails. The source is not cheat-proof because RoomServer currently accepts Client-supplied RaceDistance into the Individual Record update path.
- Audited Type44: 51 Helper missions have a Client/resource map-specific stage-play condition; however, `MapHolder.ResolveChangeMap` accepts positive requested maps without allowlist validation, and StartLoading may continue after missing MapInfo/allowlist warnings. Future event recording needs fail-closed MapInfo + RoomKind membership + final PlayingMapNum validation and a unique room-session idempotency key.
- Audited Type65: `GameEndType` comes from the Client packet; AssaultMode boss object HP initialization and damage values are also Client-fed. No trustworthy boss-clear predicate is established.
- Rechecked Emblem-backed Type152/155 reports: CTREmblemManager metadata joins CClientItemList records through an unresolved predicate; the Server's current Emblem stubs/acquire path do not establish the same progress data source.
- Appended Section 17 to the Reward/UserPoint reference report and updated Project Context.
- No production C#, opcode, SQL, migration, or config change. No database execution, Release build, runtime, packet capture, or Live Client verification.
- Next: complete the server/client source crosswalk for remaining Helper condition families and identify a trustworthy event source or explicitly classify unsupported types. Only then finalize the Helper progress schema and atomic class100/class2904 claim transaction.


## 2026-12-15 — Full AgentServer Packet Handler condition-update sweep

- Re-fetched current branch Context/Worklog/reward reports and verified the branch state before this pass.
- Fetched all 64 tracked C# files under `AgentServer/AgentServer.Packet/` in four batches and searched for `UpdateByCondition`, `UpdateMission`, `ConditionDBCheck`, `mission_ConditionUpdateAchievedPoints`, and direct MissionInfo condition updates. The only update callsite is `Mission.Handle_UpdateMission`; no other Packet handler provides a direct Server-derived Helper condition update bridge.
- Revalidated `Mission.Handle_UpdateMission`: it checks count bounds, duplicate ConditionNums, and ConditionGroup membership, then passes Client achievedPoint values to the kind-15 update path. Type154 alone is recomputed from `usp_IndividualRecordGetGame.fdDistance / 100`; other Helper types remain Client-fed.
- Rejoined Helper resources from the research repository. The current legacy `ConditionDBCheck` overlap is limited to Type22, Type26, and Type51 (five rows across Missions23787, 23792, and 23794). Recorded the exact ConditionNums, operators, goal values, and GroupDesc context in Reward report Section18. SQL body remains unavailable.
- Confirmed legacy `Handle_CompleteMission` invokes UpdateByCondition -> ConditionDBCheck -> `usp_mission_CompleteMission`; this is not the new Reward Step claim path and does not prove step cursor or class100/class2904 atomic grant.
- Appended Section18 to the reward reference report; updated the Helper ConditionTypes gap report, Project Context, and Worklog.
- No production C#, opcode, SQL, migration, or config change. No DB execution, Release build, runtime, packet capture, or Live Client verification.
- Next: continue mapping remaining Helper condition types to their owning Server subsystems and design a fail-closed event bridge/progress store, while keeping the Reward Step cursor and atomic class100/class2904 grant unresolved until contracts are proven.


## 2026-12-15 — Correct Helper Type152/153/155 resource semantics

- Re-fetched research repository main at commit `3b0f4718fc57ba9b1a8ab00085fc4f95aa56654f` and rejoined Helper CategoryInfo, ConditionGroupList, ConditionGroup, and ConditionGroupDesc.
- Corrected prior Section17 classification: Types152/153 are paired in 13 stat-threshold missions 23773–23785, not an Emblem family. Type152 operator0 GoalPoint values (231,2,1,287,17,256,9,120,121,87,185,322,214) are strongly supported as stat attribute selectors; Type153 operator2 rows are the companion accumulative stat evaluation. Exact Client dataflow/formula still requires disassembly.
- Type155 is Mission23769 "acquire titles". Server StatSystem fdTitle values are custom page labels, not proof of acquired title ownership; AcquireEmblem_ACK is only a serializer. No authoritative title inventory source established.
- Inspected Server stat foundation: Account.getAttr reads charAbilityAttr; Account.encodeUserCharAttr separately adds active StatSystem bonuses via StatSystemSp.LoadActiveBonuses and CUserItemAttrManager. This means the mission validator must match the Client's StatSystem inclusion and rounding rules. Boss damage missions23781–23784 explicitly exclude StatSystem.
- Appended Section19 to the Reward Reference Analysis and updated the Client evaluator report, Context, and Worklog. No production C#, opcode, SQL, migration, or config change; no DB/build/runtime/live Client verification.
- Next: disassemble the Type153 stat retrieval path and Type155 title-count source, then design a claim-time stat evaluator from verified Server attributes. Keep the Reward Step handler blocked until all reward and cursor contracts are complete.


## 2026-12-15 — Helper condition domain-source candidate matrix

- Inspected exact AgentServer paths for Farm, Fishing, Alchemy, Collection, Couple, and Mission.
- Mapped existing candidate state/event sources: Type148 collection score is recomputed from owned collection items/rank points and persisted in UserItemCollection.fdPoint; Types150/151 are available in CoupleInfo refreshed by usp_coupleUpdateCoupleInfo; Type119/146 have a server-side fishing success path; Types128/129/130 have server-side Alchemy success paths, though Type130 has no visible miscellaneous counter update.
- Recorded limitations: Type39 has no crop-harvest handler in the inspected AgentServer Farm files; Type71 has no durable cumulative login-time writer identified; Type84's DailyMission state is for kind3 and not proven as Helper Type84; Type103 Farm EXP is not proven equivalent to Farm level; Type139/63/79 require room participant/event bridges; Type155 has no authoritative title ownership count; Type152/153 need exact stat/StatSystem formula; Type65 still lacks independent boss-clear evidence.
- Created `reports/R188607/R188607_Helper_Condition_Domain_Source_Candidate_Matrix.md` and updated Context.
- No production code, opcode, SQL, migration, config, DB, build, runtime, packet capture, or Live Client changes/tests.
- Next: disassemble Type153 stat retrieval and Type155 title count; inspect RoomServer farm/game event producers for Types2/16/17/34/39/60/63/71/79/84/103/139; then design the domain event bridge and claim-time evaluator.


## 2026-12-15 — Helper Type153 stat evaluator disassembly

- Revalidated current GitHub Branch and read Context/Worklog plus Reward Step and Helper condition reports before the pass.
- Materialized the existing Library Client binary `trgame_unpacked(1).exe` and verified SHA-256 `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`; no substitute executable was used.
- Disassembled Client `getAchievedPoint` Type153 case at `0x141731FED` and its callees. Type153 looks up the paired Type152 child +0x10 as a stat selector in the Client account attribute tree. Selector whitelist {1,2,9,87,121,185,231,256,287,322} receives +0.003, ×100, then truncation toward zero; other selectors are directly truncated. Selector9 additionally adds a separate DWORD from account context +0x66F8, whose semantics remain unknown.
- Compared current Server Account source: `getAttr` returns the base charAbilityAttr map, while `encodeUserCharAttr` separately merges StatSystem bonuses. No evidence yet proves Type153's Client internal attribute lookup includes the same bonus set. Resource exceptions for missions23781–23784 remain explicit.
- Rechecked Type155 Server path: `Mission.Handle_AcquireEmblem` calls opaque `usp_emblem_AcquireEmblem` with userNum/emblemNum/rankResult=true and sends fixed AcquireEmblem_ACK. No user-owned title list/count loader or SQL definition is available in this branch source. Static EmblemInfo metadata is not ownership evidence.
- Appended the detailed findings to `R188607_Helper_Condition_Client_Evaluator_Dispatch.md` and updated this Context/Worklog entry.
- Verification: static disassembly, resource crosswalk, and GitHub source inspection only. No production C#, opcode, SQL, migration, or config changed; no DB, build, runtime, packet-capture, or Live Client test.
- Next: resolve the Client account attribute backing source and selector9 extra value; map StatSystem bonus inclusion per mission; continue Type155 ownership crosswalk. Reward Step remains blocked on authoritative progress and a safe atomic class100 + class2904 claim/grant transaction.


## 2026-12-15 — Type152/153 and Type155 Emblem/item gate correction

- Follow-up disassembly of Client Type152 target `0x14172DD3D` confirmed it calls CTREmblemManager validation (`0x141043A30` -> `0x141047460`) using the condition GoalPoint. The validator resolves EmblemInfo metadata +0x10, follows metadata +0x3C into a secondary Client item/state tree, and applies predicate `0x140CB7B10` before Type152 returns the GoalPoint.
- Type153 consumes the same nested Type152 GoalPoint as its stat selector. Thus Type152/153 stat missions require both the Emblem/item gate and the stat-threshold calculation; validating only the Account attribute is insufficient.
- Type155 enumerates EmblemInfo nodes, applies the same linked item/state predicate, and returns the qualifying count. This fits the resource “acquire titles” description but the exact item predicate semantics and authoritative Server-side ownership source remain unknown.
- Corrected the continuity report to preserve this gate and prevent implementing Type152/153 or Type155 as bare stat/metadata checks. Current Server has only the opaque AcquireEmblem procedure caller and no verified user title count/list loader.
- No production C#, opcode, SQL, migration, or config change. No DB, build, runtime, or Live Client test. Next: identify the linked item/state predicate's exact inventory ownership contract and the matching Server persistence/query; then design combined Helper progress evaluation and atomic dual reward claim.


## 2026-12-15 — Corrected Type152/153/155 jump-table targets

- Reconstructed the Client's two-stage condition dispatch table after noticing the previous Type152 address was a shared block/fall-through, not the actual table target. Verified targets: Type152 -> `0x14172DD56`, Type153 -> `0x141731FED`, Type155 -> `0x1417321CA`.
- Type152 returns only condition record +0x10 GoalPoint. It is not Emblem-gated. Type153 consumes the nested Type152 GoalPoint as the stat selector. This corrects and supersedes the immediately preceding Worklog entry that added an Emblem gate to Types152/153.
- Type155 is the EmblemInfo enumeration case: calls CTREmblemManager, walks EmblemInfo records, follows record-relative +0x3C into secondary tree `0x14298A300`, invokes recursive generic predicate `0x140CB7B10`, and returns the count of passing records. Predicate semantics and secondary-tree ownership are still unresolved; do not claim it is user inventory ownership yet.
- Research repository resources `script/mission/tblembleminfo.txt` and `script/mission/essenemblemmissioninfo.txt` were inspected. Resource schema exposes fdItemNum/fdFarmItemNum and mission-to-emblem mapping, but exact +0x3C field mapping and Server-side user ownership query remain to be proven.
- Updated the continuity report and corrected context to explicitly supersede the false Type152 Emblem-gate claim. No production C#, opcode, SQL, migration, or config changes; no DB, build, runtime, or Live Client tests.


## 2026-12-15 — Type155 legacy Server and SQL inventory crosswalk

- Compared legacy repo `arstacth/TRKR_SERVER_20261007` at `5c1bb783bccf27303fe19f9875db3cf779bbd14d`: `EMBLEM_USER_INFO_LIST_REQ` routes to `UnknownHandle.Handle_FF6802`, which ignores Account and emits static `UnknownPacket13` bytes. This is not a real user-owned Emblem list. Legacy AcquireEmblem uses only `usp_emblem_AcquireEmblem(userNum, emblemNum, rankResult=1)` and checks `ret=0`; it does not populate a user list.
- Legacy SQL dump is an LFS pointer only, so definitions cannot be read from that repository through the current fetch path.
- Owner-provided DB routine-name inventory lists `usp_emblem_AcquireEmblem`, `usp_emblem_AddUserEmblemPoint`, `usp_emblem_GetEmblemInfo`, `usp_emblem_GetEmblemUserInfo`, and `usp_mission_LoadEmblemMissionInfo`. No CREATE bodies or table schema are present in that inventory. `GetEmblemUserInfo` is a candidate only, not a verified data contract.
- Updated report with the legacy crosswalk. Next: inspect actual Emblem procedure definitions and their transitive table dependencies, then trace Client initialization/population of secondary tree `0x14298A300`. If definitions are unavailable, complete a schema census before designing new SQL. No production code/SQL/migration/config/DB changes; no build/runtime/Live Client tests.


## 2026-12-15 — Type155 field layout refinement

- EmblemInfo copy routine `0x1410453C0` copies object +0x38 as byte and +0x3C as DWORD. Crosswalk with R188607 `tblEmblemInfo.txt` header places `fdType` at +0x38 and `fdHiddenRank` at +0x3C. Type155's secondary-tree key is therefore `fdHiddenRank`, not EmblemNum, fdNum, fdItemNum, or an ownership ID.
- Type155 counts EmblemInfo entries whose hidden-rank-keyed recursive condition passes. The predicate could be account-sensitive, but current evidence does not prove inventory ownership. Do not implement as a user-owned title COUNT.
- Corrected report interpretation and preserved the unresolved mismatch with the resource's “acquire titles” mission label. Next: inspect the hidden-rank condition tree and compare Client's Emblem user-info packet/state callback to this evaluator; then inspect real Emblem stored procedure definitions if available. No production code/SQL/migration/config/DB changes; no build/runtime/Live Client tests.


## 2026-12-15 — Client Emblem acquisition-user-list discovery

- Identified separate Client packet names for `EMBLEM_USER_INFO_LIST_REQ/ACK` and `EMBLEM_ACQUISITION_USER_LIST_REQ/ACK/FAILED_ACK`.
- Success callback `onRecvChaosEmblemAcquisitionUserListOK` at `0x1415ECE80` routes parsed data to `0x14183CDC0`, which iterates 0x28-byte records, uses record +0x20 as a lookup key, resolves Emblem/item objects, and updates a manager-owned collection. Strong candidate for user-owned acquisition list; exact record field, wire layout, and SQL source remain unverified.
- This separate user acquisition list is not yet proven to be the data read by Type155, whose evaluator still enumerates EmblemInfo entries and applies a hidden-rank-keyed recursive predicate. Trace the predicate against this collection and recover the packet wire structure before designing persistence.
- No production code/SQL/migration/config/DB changes; no build/runtime/Live Client tests.


## 2026-12-15 — Type155/acquisition-list separation

- Rechecked call graph: Type155 -> `0x14104B110` filtered EmblemInfo vector; same builder is called by Emblem UI paths `0x140436557` and `0x1404377BF`.
- Separate acquisition-user-list callback updates current-context collection at +0x4728 through `0x14183CDC0`, parsing a distinct 0x28-byte record vector and resolving record +0x20.
- No direct Type155-to-acquisition-list reference found in inspected call path. Recursive predicate may consult shared state indirectly, unresolved. Keep the two data paths separate in design and do not equate the counts.


## 2026-12-15 — Helper Type153 attribute-source reconciliation

- Revalidated Branch/HEAD and reopened the exact Library Client binary; SHA-256 matched the previously used R188607 executable.
- Followed Type153 from `0x141731FED` through the paired Type152 selector, Client account attribute-view builder and selector-keyed lookup. Confirmed the exact float transform whitelist and truncation behavior; missing selector returns zero.
- Inspected the Client attribute-view construction path and current Server equivalents. Server `CharAbilityAttr` is additive by attribute key and clamps with `ShopItemTable.getAttrLimit`. Server `Account.encodeUserCharAttr` loads the active StatSystem page and adds those bonuses to the character attribute records sent by `eServer_GET_USER_CHARACTER_ATTR_ACK`. This closes the previous uncertainty enough to design Type153 bonus inclusion; preserve the resource exclusions for Missions23781–23784.
- Selector 9's additional Client DWORD at +0x66F8 is zero-initialized by the inspected account constructor; no direct setter was found. Its semantic name remains unknown, and Server `Account.Luck` is not an established substitute.
- Confirmed current MissionHolder still recomputes Type154 only; Type153 remains Client-fed. No production code was changed.
- Next: audit ClientProfileId selection, Dispatcher and Handler Registry before adding an R188607-only Type153 evaluator; make active-bonus loading success-aware so SQL errors fail closed; then implement and test the 13 mission/selector cases. Keep Type155 ownership-source trace and Reward Step atomic claim work separate and blocked on their own missing contracts.
- Verification: static disassembly and GitHub source inspection only. No SQL execution, migration, Build, Runtime, packet capture or Live Client verification.


## 2026-12-15 — Type153 trust-boundary and Profile dispatch audit

- Confirmed the existing kind-15 Type153 path is client-fed: both `Mission.Handle_UpdateMission` and `Mission.Handle_CompleteMission` pass received values into `MissionHolder.UpdateByCondition`; only Type154 is recomputed server-side today.
- Type153 is accumulative, so taking MAX with the legacy DB value can preserve a value that was itself client-reported. The existing stored procedure body `usp_mission_ConditionUpdateAchievedPoints` and underlying table schema are not available in the inspected sources. No production code or SQL migration was made.
- Confirmed Strategy A profile selection: `Conf.ClientProfileId` is process-wide and copied into each connection's Profile. The shared ClientConnection logical switch still handles most packets; Mission Update/Complete/GiveReward are not yet R188607-specific.
- R188607 manifest rows: raw 1169 -> logical 1983 (Mission Update), raw 1214 -> logical 356 (Complete Check), raw 370 -> logical 733 (Give Reward). These currently rely on broad RX translation; no narrow approved entries exist for these requests. A dedicated R188607 route must be guarded by `rxMappingApplied` and exact logical opcode, with no fallback.
- Project uses explicit .NET Framework 4.8 Compile entries. The GitHub Actions build is manual and requires owner authorization; it was not run.
- Next: continue Type155 ownership/source trace while Type153 production persistence remains gated on the legacy-progress policy (preserve, rebaseline, or separate authoritative ledger). No live DB changes or destructive migrations.


## 2026-12-15 — Correct raw1778 Emblem acquisition-list ACK wire layout

- Re-materialized Library `trgame_unpacked(1).exe` and rechecked SHA-256 `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`.
- Followed the actual receive-dispatch jump-table entry for raw1778 to case target `0x1406D0670`.
- Corrected prior fixed-24-byte record interpretation: parser reads signed Int16 status, Int32 count, then each entry as UInt16 string byte length + string bytes + Int32 value (`0x1406BC330` + `0x1406BAD10`).
- The Client constructs a 0x28-byte in-memory vector element (string object at +0x00, DWORD at +0x20); `0x140768AE0` copies the DWORD at +0x20 into the destination stride. Callback slot `+0x890` receives this vector; `0x14183CDC0` uses the DWORD to format a local lookup key and resolve an Emblem/item object. Wire string semantics/encoding and DWORD semantic name remain unknown.
- Updated `R188607_Helper_Condition_Client_Evaluator_Dispatch.md` to withdraw the fixed-24-byte claim and record the verified wire/in-memory distinction. Updated Project Context with the correction.
- Type155 remains a filtered EmblemInfo/hidden-rank condition count, with no proven direct dependency on this separate acquisition-list collection.
- No production C#, opcode, SQL, migration, config, or database changes. No Build, Runtime, packet capture, or Live Client test.
- Next: trace the remaining predicate dependencies and the raw1778 request sender/backing DB source; retain the Type155 ownership semantics as unresolved until the Client predicate's account-state dependencies are proven.


## 2026-12-15 — Type155 recursive predicate and resource crosswalk

- Rechecked R188607 Client SHA-256: `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`.
- Rejoined all 103 Helper mission IDs against ConditionGroupList/ConditionGroup/GroupDesc. Type155 occurs exactly once: Mission23769, Group13360, Condition62333, OperatorType2, raw GoalPoint2100000000, Accumulative=true; group text `칭호 %d개 획득` (“Acquire %d titles”).
- Disassembled EmblemInfo copy routine `0x1410453C0`: record +0x38 is byte `fdType`, +0x3C is DWORD `fdHiddenRank`, +0x40 is `fdItemNum`. Type155 enumerator reads +0x3C.
- Disassembled `0x14104B110`: walks EmblemInfo metadata tree, uses +0x3C as key into secondary tree root `0x14298A300`, obtains linked condition object (type3 -> require +0xB0), calls `0x140CB7B10`, and appends metadata record only on true. Type155 returns output vector size.
- Disassembled `0x140CB7B10`: generic recursive condition evaluator with type4 child traversal at +0xD0..+0xD8; other branches inspect +0x138, +0xB0, +0xB8, +0xC0 and keyed helper maps. Static call-site scan found 239 direct .text references, confirming shared use beyond Type155.
- Secondary tree is `CClientItemList +0x20` and its class has item-definition loaders; not proven to be per-user ownership state. The Type155 objective label says acquire titles, but the Client formula currently proven is a filtered EmblemInfo metadata-condition count. Keep the ownership interpretation unresolved.
- Confirmed raw1778 acquisition-user-list collection is a separate path; no direct linkage to Type155 found. SQL definitions for Emblem routines and table schema remain unavailable.
- Created `reports/R188607/R188607_Type155_Recursive_Condition_Predicate_Trace.md`; updated the main evaluator report, domain source candidate matrix, and Project Context.
- No production C#, opcode, SQL, migration, configuration, or database changes. No DB execution, Build, Runtime, packet capture, or Live Client test.
- Next: identify the source rows/loader for the secondary tree keys and map the recursive condition object fields to their real data; then inspect actual Emblem SQL definitions and prove a durable per-user title count before implementation.


## 2026-12-15 — Type155 ItemEX key resolution follow-up

- Traced ItemEX loader `0x140CC3430`; RDATA string at `0x141E81000` labels it `ItemEX - %s`. Loader uses the shared `CClientItemList +0x20` keyed tree.
- Fetched `tblavataritemdescex.txt` header and first rows. Row1: `1,248,239,true,1440,0` = fdNum1, VirtualItemDesc248, SupplyItemDesc239, expiration enabled, 1,440 minutes, fdCount0.
- Base `tblavataritemdesc.txt` begins at ItemNum2; ItemEX provides key1. This explains how Type155's `fdHiddenRank=1` key can resolve in the shared tree, but does not establish ownership semantics.
- The +0xB0 condition object's meaning, the virtual/supply item descriptor semantics, and predicate account-state dependencies remain unresolved. No inference that Type155 is a direct owned-title count.
- Updated dedicated trace, main evaluator report, domain source matrix, and Project Context.
- No production code, opcode, SQL, migration, configuration, or database changes; no DB execution, Build, Runtime, or Live Client test.
- Next: trace ItemEX row1 construction and its +0xB0 pointer, then inspect virtual/supply item descriptor records and account-state reads used by the recursive predicate.


## 2026-12-15 — Type155 hidden-rank key correction (supersedes ItemEX-key follow-up)

- Revalidated the actual branch HEAD before this correction: `0859234e47b402ef16158f3b2c4dfb9827395194` (`Log Type155 ItemEX key resolution follow-up`).
- Re-parsed all 1,420 rows in research `script/mission/tblembleminfo.txt` using quote-aware CSV handling. The header contains an empty unnamed column after `fdName`, but data rows omit that empty field. The prior positional parse shifted columns and incorrectly treated boolean `fdType` values as `fdHiddenRank`.
- Corrected mapping: EmblemInfo record +0x38 = `fdType`, +0x3C = numeric `fdHiddenRank`, +0x40 = `fdItemNum`. No EmblemInfo row has `fdHiddenRank=1`; row1 has `fdHiddenRank=7538`, `fdItemNum=7526`.
- Cross-checked research `tblavataritemdesc.txt`: ItemDesc row7538 exists (`fdType=1`, `fdItemCategory=5006`, name “เทลน์รันเนอร์เกมเมอร์” / “Tales Runner Gamer”); row7526 has the same display name but category550001. This makes ItemDesc7538 the resource-key candidate for EmblemInfo row1; `_loadItemDesc` runtime insertion/value layout still needs direct tracing.
- ItemEX loader `0x140CC3430` does use the shared `CClientItemList +0x20` tree, but ItemEX row1 (`fdNum=1`, VirtualItemDesc248, SupplyItemDesc239) does not explain Type155's key7538. Withdraw the previous Worklog/report/context claim that `fdHiddenRank=1` resolves ItemEX row1.
- Updated `R188607_Type155_Recursive_Condition_Predicate_Trace.md`, `R188607_Helper_Condition_Client_Evaluator_Dispatch.md`, `R188607_Helper_Condition_Domain_Source_Candidate_Matrix.md`, and this Project Context/Worklog correction.
- Type155 remains blocked from authoritative Server progress: the recursive predicate's account-state dependencies and equivalence to a durable user-owned title count are still unknown. No production C#, opcode, SQL, migration, configuration, or DB changes; no DB execution, Build, Runtime, packet capture, or Live Client test.
- Next: trace `_loadItemDesc` population for key7538, confirm the linked runtime object type/condition fields, then map the recursive predicate's keyed reads to account-owned state. Keep the raw1778 acquisition-user-list path separate until a direct dependency is proven.


## 2026-12-15 — Type155 ItemEX row 7538 resolution (supersedes ItemDesc-row candidate)

- Branch HEAD before this pass: `4d106a1cba37576cdef4a6cebeab26fc99d6f8ba` (`Update Type155 context with ItemEX row 7538`).
- Continued from the corrected numeric EmblemInfo mapping: row1 `fdHiddenRank=7538`, `fdItemNum=7526`; no EmblemInfo row has `fdHiddenRank=1`.
- Traced the base ItemDesc loader path `0x140CD0C40` from the `tblAvatarItemDesc.txt` load call. Its inspected insertion uses `CClientItemList +0x60`, separate from the Type155 secondary tree at `+0x20`.
- Rechecked ItemEX loader `0x140CC3430`: it uses `CClientItemList +0x20`, keyed by ItemEX `fdNum`. The exact resource row7538 is `7538,10877,10727,false,0,1` (`VirtualItemDesc=10877`, `SupplyItemDesc=10727`, no expiry, count1). This is the direct resource-key candidate for EmblemInfo row1's `fdHiddenRank=7538`.
- Cross-checked base ItemDesc references: row10877 is type4/category90002 (“หมิงหมิงหมีเหลือง”); row10727 is type3/category0 (“เสื้อฮู้ดกันหนาวสีเหลือง 30 วัน”). Supply descriptor type3 is consistent with the enumerator's type3 special branch but does not prove the runtime object type or +0xB0 pointer source.
- Base ItemDesc row7538 also exists, but its loader populates the separate +0x60 tree; it is not evidence for the Type155 +0x20 lookup. ItemEX row1 (fdNum1, Virtual248/Supply239) is unrelated. This supersedes the previous ItemDesc7538 candidate and the earlier ItemEX row1 claim.
- Updated the dedicated Type155 trace, main Helper evaluator report, domain source matrix, Project Context, and this Worklog. The exact ItemEX value object at tree-node +0x28, its relationship to virtual/supply descriptors, +0xB0 condition construction, and predicate account-state reads remain open.
- No production C#, opcode, SQL, migration, configuration, or DB changes. No DB execution, Build, Runtime, packet capture, or Live Client test.
- Next: trace ItemEX row7538 value-object construction and descriptor resolution, identify the +0xB0 condition-object constructor, then map recursive predicate lookups to account-owned state. Keep raw1778 acquisition-user-list separate until a direct dependency is proven.


## 2026-12-15 — Final Type155 key crosswalk: ItemEX row7538 (supersedes ItemDesc7538 candidate)

- The previous correction correctly fixed the EmblemInfo column alignment (`fdHiddenRank=7538`, `fdItemNum=7526`) but incorrectly treated base ItemDesc row7538 as the +0x20 tree candidate. Further disassembly separates the loader maps.
- Base `tblAvatarItemDesc.txt` loader path `0x140CD0C40` populates `CClientItemList +0x60` in the inspected insertion path. ItemEX loader `0x140CC3430` populates `CClientItemList +0x20` keyed by `fdNum`. Therefore base ItemDesc row7538 is not the evidence for the Type155 secondary-tree key.
- Research ItemEX resource `script/clientiteminfo/tblavataritemdescex.txt` contains exact row7538: `7538,10877,10727,false,0,1`. It matches EmblemInfo row1 `fdHiddenRank=7538` and maps to VirtualItemDesc10877 / SupplyItemDesc10727, no expiry, count1.
- Referenced base ItemDesc10877 is `fdType=4`, category90002, “หมิงหมิงหมีเหลือง”; ItemDesc10727 is `fdType=3`, category0, “เสื้อฮู้ดกันหนาวสีเหลือง 30 วัน”. The supply descriptor's type3 is consistent with the Type155 enumerator's type3 branch, but does not prove that the object at tree-node +0x28 takes its type from SupplyItemDesc or that +0xB0 points to the same condition object.
- ItemEX row1 (fdNum1, Virtual248/Supply239) is unrelated to this key. The matching candidate is ItemEX row7538, not row1 and not base ItemDesc7538.
- Updated the dedicated Type155 trace, main Helper evaluator report, domain source matrix, and this Worklog. Project Context already reflects ItemEX row7538 and the +0x60/+0x20 loader separation.
- Open questions: identify the exact object stored at ItemEX tree node +0x28; trace resolution from ItemEX 7538 to Virtual10877/Supply10727; identify who constructs/attaches +0xB0; map the recursive predicate's account-state reads. No production code, SQL, migration, configuration, or DB changes; no Build, Runtime, or Live Client test.
- Next: follow ItemEX value construction and the type3 supply descriptor condition attachment, then continue into account-state predicate dependencies. Keep raw1778 acquisition-user-list separate until direct dependency is proven.


## 2026-12-15 — Type155 recursive predicate reaches ItemEX-keyed account state

- Branch HEAD before this pass: `23831021298bc51014bca5381ce28f6c9cee1404` (`Record Type155 account-state predicate trace`).
- `0x140CB7B10` iterates nested condition records. Each child supplies `WORD [child+0]` as a condition-type code and `DWORD [child+0x1C]` as a key to `0x141288B00`; the evaluator obtains state contexts through `0x1412887B0` and, in another branch, `0x14128B280` / `0x14128B630`.
- `0x1412889F0` is an ItemEX resolver/check wrapper: it searches `CClientItemList +0x20` by key, reads tree-node `+0x28`, and if the value object's type at `+0x20` is 3, unwraps its non-null `+0xB0` object before forwarding the condition-type/key pair to `0x141288B00`.
- `0x141288B00` maps the condition-type code to a 0x30-byte state slot, searches the ItemEX key, and if the slot's `+0x28` map exists, calls `0x141287860` to find a keyed record. The direct-count branch checks `DWORD [record+0x1A] > 0`, gated by descriptor fields `+0x4C` / `+0x2`.
- If the per-type record path is unavailable, `0x141288B00` checks context flag `+0xE70`; when fallback is enabled it searches two keyed trees at `+0xE78` and `+0xE88` through `0x141288A80` / `0x141288AC0`.
- Confirmed at source/disassembly level: Type155's recursive predicate consults ItemEX-keyed item/account-state structures, including a positive-count path and two membership paths. Still unknown: condition-type enum meanings, `+0x1A` count semantics, the two fallback-tree meanings, and the exact class/attachment of the type-3 `+0xB0` object. Do not equate this with durable title ownership yet.
- EmblemInfo row1 `fdHiddenRank=7538` matches ItemEX row7538 (`VirtualItemDesc10877`, `SupplyItemDesc10727`, no expiry, count1). The current evidence does not prove that 7538 is the final key passed into `0x141288B00`; nested condition records may supply additional keys/types.
- The resource files named in Client strings (`EssenCollectiveRequiredCondition.txt`, `ScriptCollectiveAttrConditionDesc.txt`, `EssenMissionConditionGroupDesc.txt`) were not found in the available research repository or Library, so the condition-type/key crosswalk is blocked on obtaining those resources.
- Updated Type155 dedicated trace, main Helper evaluator report, domain source matrix, Project Context, and this Worklog. No production C#, opcode, SQL, migration, configuration, or DB changes; no DB execution, Build, Runtime, packet capture, or Live Client test.
- Next: obtain the missing condition resource data or identify an equivalent source; map condition-type/key fields; then trace where the type-3 `+0xB0` object is attached to ItemEX values and decide whether the condition means ownership, count, eligibility, or another state.


## 2026-12-16 — Lobby Event Client UI and receive-parser follow-up

- Verified current branch `work/r187237-room-inner-opcode-compat` at HEAD `be6ab6f7cf3fc434607ca1193053355947cdaa4b` before this pass. Repository identity remains R188607; branch name is historical R187237.
- Re-materialized `trgame_unpacked(1).exe`; SHA-256 matched `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`.
- Classified VA `0x1401f5ff0` as the local `EventChannelRenewalUI.data` parser, not a network handler. It reads UI keys including `Tab`, `GuiTab2`, and `SelectSubClass`; callers include `0x1401f334c` and `0x1401f3435`.
- Verified that selected Category Class values such as 20001, 20011, and 20016 are consumed as local UI/category object-tree keys. Do not treat Class values as packet opcodes. 20000/20002 remain unverified as wire IDs.
- Reconfirmed UI initialization at `0x1401f28e0`: conditional raw542 GET_AVATAR_ITEM_ONE request (one Int32 RequestItem), followed by empty raw1199 NEW_SEASON_PASS_USER_INFO request. Both Server request routes already exist; no duplicate handlers added.
- A source-pairing audit found the Nov 2026 `trgame_unpacked_opcode(1).csv` was mistakenly used in an intermediate analysis. The matching R188607 pair is `trgame_unpacked(1).exe` and `trgame_unpacked_opcode(2).csv`, both uploaded 2026-12-12. In the correct CSV, opcode 260 is PIERO_LEADER_ADVERTISE_ACK, 742 is RESETTABLE_COMPETITION_EVENT_PARTY_JOIN_REQ, and 1485 is ROOM_OPTION_MODIFY_ITEMMODE_REQ. Withdraw the tentative association of parser VA `0x1408648a0` with Season Pass. Also withdraw helper-request association of VA `0x1406f0990`; its 824/1485 fields are room commands. Correct R188607 Season Pass ACK is raw1330 (`b4 b4`), and Collection Helper ACK is raw312 (`b4`); their receive parsers remain unidentified.
- Reopened the existing Event Foundation report and confirmed the remaining implementation gates: Daily Event Status ACK raw756 is provisional; Collection Helper request raw615 is not dispatched and ACK raw312 is unresolved; standard Collection Mission is not proven equivalent; EventChannel schedule/point/period/Team Lucky Bag/reward/upgrade activation paths remain untraced.
- Updated `reports/R188607/R188607_Lobby_Event_Foundation_Audit.md`, Project Context, and this Worklog with the classification/candidate-parser boundary. No production source, opcode, SQL, migration, config, or DB changes. No DB execution, Release build, runtime, packet capture, or Live Client test.
- Next: finish the 260 parser-to-callback mapping; trace category Class 20011/20016/20009 UI handlers to actual request senders and response parsers; then close the provisional Daily Event Status and Collection Helper contracts before coding.

## 2026-12-16 — R188607 opcode-source pairing correction

- Detected and corrected an analysis error: the Nov 8 file `trgame_unpacked_opcode(1).csv` is not paired with the R188607 binary. The correct pair is `trgame_unpacked(1).exe` (Dec 12 16:05:59 UTC) and `trgame_unpacked_opcode(2).csv` (Dec 12 16:05:56 UTC).
- Correct CSV values: 260=PIERO_LEADER_ADVERTISE_ACK; 742=RESETTABLE_COMPETITION_EVENT_PARTY_JOIN_REQ; 1485=ROOM_OPTION_MODIFY_ITEMMODE_REQ. Withdraw the tentative Season Pass parser association for VA 0x1408648a0 and the Collection Helper request association for VA 0x1406f0990 (room commands only).
- Confirmed manifest pairs: Season Pass UserInfo raw1199/1330 (ACK fixed header b4 b4); Collection Helper raw615/312 (ACK fixed annotation b4), failed ACK2051; Daily Event Status 1123/756 (failed1625); Schedule Reward 799/1007 and 1579/927; User Point 1811/1277; Day Period Point 1070/450; Event Period Point 726/2036; Team Lucky Bag 1227/1237; Team Lucky Bag Material 1797/748; New Season Pass Reward 1000/1743. Names/wire annotations do not establish full payload layouts or activation points.
- Season Pass raw1330 receive parser to callback VA 0x14163e470 and Collection Helper raw312 receive parser remain unidentified. No production changes/build/live test.
- Next: use only the Dec 12 R188607 binary/CSV pair; trace raw1330, raw312, and raw615 send/receive paths without borrowing opcodes from the older CSV.
## 2026-12-16 — Client packet builders: Season Pass UserInfo and reward claim

- Correct R188607 binary/CSV pair used: `trgame_unpacked(1).exe` + `trgame_unpacked_opcode(2).csv`.
- VA `0x14075a410` builds raw1199 NEW_SEASON_PASS_USER_INFO_REQ. It initializes packet buffer, writes opcode `0x4AF` as UInt16 via `0x1402dd4e0`, then calls send path `0x1406e8f90`. Its payload buffer is zeroed and no app fields are appended: zero-byte application payload. Caller `0x1401f3813` is in the EventChannelRenewal initialization region.
- VA `0x14075a4a0` builds raw1000 NEW_SEASON_PASS_REWARD_REQ. It writes seven app bytes: Int32 caller EDX, UInt8 constant 3, UInt8 caller R9B, UInt8 constant 0. Semantic meanings are unknown. Callers include `0x1401e810c` ([RBX+0xA8C], [RBX+0xA44]), `0x14021cd3f` ([R15+0x2BC], [R15+0x2C4]), and `0x140cf4d60` ([R14+0x18], constant byte 1).
- Manifest maps raw1000 to ACK1743 (`Wire=b4`); ACK parser/value semantics remain unresolved. Raw1330 parser to callback `0x14163e470` remains unresolved.
- Inspected supplied 20-second loopback pcapng: 527 packets, but inspected application-bearing TCP segments contain only one byte `0x01`; no decodable TalesRunner Event packet data. Do not use as Event protocol evidence.
- No production source, opcode, SQL, migration, config, DB, build, or Live Client changes/tests.
- Next: trace UI callers for raw1000 to identify field semantics; locate raw1330 and raw1743 receive parsers; continue raw615/raw312 independently.

## 2026-12-16 — Season Pass GetBtn caller trace and callback-binding correction

- Disassembled the two known Event/Lobby call sites for raw1000. At 0x1401e7e85, the handler compares the GUI control name to exact string GetBtn; that branch reads Int32 [RBX+0xA8C] and UInt8 [RBX+0xA44], then calls raw1000 builder 0x14075a4a0 at 0x1401e810c. The same handler recognizes local control names GuideBtn, LevelUpBtn, PrevBtn1, NextBtn1, and UpgradeBtn.
- A second handler at 0x14021ca44 also compares the GUI control name to GetBtn; it reads Int32 [R15+0x2BC] and UInt8 [R15+0x2C4], then calls the same builder at 0x14021cd3f.
- This confirms raw1000 originates from GUI GetBtn event paths in two UI handlers. It does not yet define the semantic meaning of the two serialized fields or prove the two model layouts are equivalent.
- Corrected the earlier classification of VA 0x14163e470: it is a UI callback-binding/registration routine referencing CTRNetEventHandler::OnRecvNewSeasonPassUserInfoAck, not the raw1330 network parser. It processes 48-byte UI records. Adjacent routine 0x14163e680 references CTRNetEventHandler::OnRecvNewSeasonPassUserRewardAck and processes 0x20-byte UI records. These are binding identifiers/UI updates, not proof of raw ACK parsing.
- Consequently raw1330 receive parser/dispatcher-to-callback mapping and raw1743 receive parser/value semantics remain unresolved. The earlier wording that treated 0x14163e470 as the receive callback is superseded by this correction.
- No production C#, opcode, SQL, migration, config, or DB changes; no build, runtime, or Live Client test.
- Next: locate the concrete CTRNetEventHandler method bodies and raw receive dispatch path; trace GetBtn model offsets into Season Pass resource/model data; keep raw615/raw312 separate.


## 2026-12-16 — Second GetBtn model lookup-key cross-reference

- Followed the second raw1000 caller into VA 0x14021dc40. It scans a vector-like collection in 0x30-byte records and compares each record's first Int32 with [R15+0x2BC]. The matching record is used by later UI logic; the same path passes [R15+0x2C4] through a helper and then as the variable UInt8 argument to raw1000.
- This supports describing the raw1000 Int32 as a selected/model lookup key in this path, but not assigning a specific meaning such as reward ID or category. The UInt8 at +0x2C4 remains unknown. The first caller's +0xA8C/+0xA44 fields are not yet mapped to this model.
- No code or protocol change; ACK receive parser work remains outstanding.


## 2026-12-16 — Season Pass GetBtn model-key cross-reference

- Revalidated the R188607 Client binary SHA-256: `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`.
- Disassembled the first raw1000 caller at VA `0x1401e7d60`. Its exact `GetBtn` branch at `0x1401e80d3–0x1401e80f0` loads Int32 `[RBX+0xA8C]` and UInt8 `[RBX+0xA44]`, then calls raw1000 builder `0x14075a4a0` at `0x1401e810c`. Other local control names in this handler include GuideBtn, LevelUpBtn, PrevBtn1, NextBtn1, and UpgradeBtn.
- Rechecked the second caller in the `0x14021c9e0` region. Its six-character `GetBtn` branch at `0x14021cc14–0x14021cc5f` reads Int32 `[R15+0x2BC]` and UInt8 `[R15+0x2C4]`, then calls the same builder at `0x14021cd3f`.
- Followed the second path into VA `0x14021dc40`: it scans a vector-like range stored at object offsets `-0x28` to `-0x20` in `0x30`-byte records and compares each record's leading Int32 with `[R15+0x2BC]`. This confirms that the raw1000 Int32 is a lookup key into 48-byte records in this UI path, but does not identify the key domain. The UInt8 at `+0x2C4` remains semantically unknown and is passed through a helper before serialization.
- No mapping yet connects the first caller's `[RBX+0xA8C]/[RBX+0xA44]` pair to the second model layout. No semantic names were invented.
- Still open: identify the 48-byte record's backing resource/model; raw1330 and raw1743 network receive parsers; Collection Helper raw615/raw312 independently.
- No production code, opcode, SQL, migration, config, or DB changes; no Release build, runtime, or Live Client test.


## 2026-12-16 — Correction: raw1000 GetBtn UInt8 is direct, not helper-transformed

- Rechecked the second caller's full control-flow branches after Section 21. In the exact six-character `GetBtn` branch, `UInt8 [R15+0x2C4]` is loaded directly into `R9B` at `0x14021cd2d`; `Int32 [R15+0x2BC]` is loaded directly into `EDX` at `0x14021cd35`; the raw1000 builder is called at `0x14021cd3f`.
- Withdraw the Section 21 wording that said the UInt8 passed through a helper before serialization. No helper is executed in this GetBtn branch.
- Helper calls to `0x140216a20` belong to separate ten-character/nine-character control-name branches earlier in the same handler (`0x14021ca44` / `0x14021cb26`), not the GetBtn reward-claim branch.
- The Int32 still matches the leading DWORD of 48-byte records in the separate model routine `0x14021dc40`. Semantic names/ranges for both variable fields remain unknown. No production changes/build/live test.


## 2026-12-16 — Third raw1000 GetBtn call path (context unresolved)

- Disassembled the additional raw1000 call site at VA 0x140cf4d60 in the correct SHA-verified R188607 Client binary. The containing UI event handler compares the local control name against the exact six-byte string `GetBtn` (the comparison target is at VA 0x141cd0b44).
- On that branch, the handler loads Int32 `[R14+0x18]` into EDX, sets the variable UInt8 argument R9B to constant 1, and calls the already-identified raw1000 builder VA 0x14075a4a0.
- This establishes a third distinct UI GetBtn caller for raw1000 in addition to the two Event/Lobby UI paths. Its parent UI/resource context is not yet classified; do not assume it is a third Season Pass page or map it to the same model schema.
- Combined confirmed raw1000 call-site inputs now include: ([RBX+0xA8C], [RBX+0xA44]); ([R15+0x2BC], [R15+0x2C4]); and ([R14+0x18], constant 1). The common builder still serializes Int32, constant UInt8=3, variable UInt8, constant UInt8=0. Semantic names/ranges remain unknown.
- This pass did not identify the raw1330 or raw1743 receive parser, nor the raw615/raw312 Collection Helper paths. No production code, opcode mapping, SQL, migration, configuration, or DB changes; no Release build, runtime, or Live Client test.
- Next: classify the third GetBtn caller's owning UI/resource; trace receive dispatch/parser for raw1330 and raw1743; continue raw615/raw312 independently.


## 2026-12-16 — Third raw1000 GetBtn caller RTTI classification

- Classified the previously-unresolved third caller at VA `0x140cf4c50` by its x64 MSVC RTTI/vftable data. The vftable's Complete Object Locator at VA `0x14264a588` points to type descriptor `.?AVCNSPRewardDlg@COMBINATION_SHOP@@` (type descriptor VA `0x142955db8`). The same nearby vftable region includes `CTRSystemDlg@COMBINATION_SHOP` RTTI entries.
- Therefore the raw1000 GetBtn branch at `0x140cf4d24–0x140cf4d60` belongs to the `COMBINATION_SHOP::CNSPRewardDlg` UI class, rather than being an unclassified generic EventChannel page. This is a class-level RTTI classification; it does not prove the business meaning of the serialized Int32 or UInt8.
- Reconfirmed branch behavior: exact control-name match `GetBtn`; Int32 `[R14+0x18]`; UInt8 constant `1`; call shared raw1000 builder `0x14075a4a0`. Builder layout remains Int32, UInt8(3), variable UInt8, UInt8(0).
- Related binary resources/strings include `script/shop/CombinationShop/EssenCombinationShopConsumeList.txt`, `EssenCombinationShopItemInfo.txt`, `EssenCombinationShopDefaultItem.txt`, `EssenCombinationShopNameInfo.txt`, `EssenCombinationShopEvent.txt`, and `EssenCombinationShopSchedule.txt`. Their presence does not yet map the third caller's `[R14+0x18]` to a specific table field.
- No raw ACK1330/1743 receive parser or raw615/312 Collection Helper path was established in this pass. No production source, opcode map, SQL, migration, configuration, or DB changes; no build, runtime, or Live Client test.
- Next: trace `CNSPRewardDlg` constructor/resource binding and its model field at `+0x18`; then continue receive-dispatch/parser work for raw1330/raw1743 and raw615/raw312.


## 2026-12-16 — Confirmed third GetBtn owner: Combination Shop NSP Reward dialog

- Revalidated the third raw1000 caller using the exact R188607 binary. The local handler at VA `0x140cf4c50` compares the control name with `GetBtn` and calls the shared raw1000 builder at `0x14075a4a0` with Int32 `[R14+0x18]` and UInt8 constant `1`.
- RTTI type descriptor at VA `0x142955db8` contains the exact MSVC decorated class name `.?AVCNSPRewardDlg@COMBINATION_SHOP@@`. This confirms the handler's UI owner is `COMBINATION_SHOP::CNSPRewardDlg` (class-level identification), not an unclassified page. The class name is consistent with the New Season Pass reward dialog, but field semantics still require resource/model tracing.
- The same binary contains Combination Shop resource paths `script/shop/CombinationShop/EssenCombinationShopConsumeList.txt`, `EssenCombinationShopItemInfo.txt`, `EssenCombinationShopDefaultItem.txt`, `EssenCombinationShopNameInfo.txt`, `EssenCombinationShopEvent.txt`, and `EssenCombinationShopSchedule.txt`. No evidence yet ties `[R14+0x18]` to a specific column in these resources.
- Distinguish this UI class from the separate wire event family `eServer_COMBINATION_SHOP_*` (manifest entries include request/ACK pairs such as raw1544/1817 schedule info, raw777/1586 item detail, raw915/162 get-use-info, raw340/891 limit-count info, and raw567/818 exchange). The raw1000 request remains named `eServer_NEW_SEASON_PASS_REWARD_REQ` in the manifest; the shared UI class name alone does not justify remapping it to a Combination Shop opcode.
- Still unknown: constructor/resource binding for this dialog; semantic identity/range of `[R14+0x18]`; raw1330/1743 receive parsers; raw615/312 Collection Helper path. No production source, opcode map, SQL, migration, config, or DB changes; no build/runtime/Live Client test.
- Next: trace the `CNSPRewardDlg` object creation/resource setup and data model; then resume receive dispatch and parser identification for raw1330/raw1743 and raw615/raw312.


## R188607 — CNSPRewardDlg model field traced through Combination Shop parent construction

- Rechecked the exact R188607 Client binary and the RTTI/vtable chain for COMBINATION_SHOP::CNSPRewardDlg.
- The parent constructor at VA 0x140cf6fb0 initializes a COMBINATION_SHOP::CTRMainDlg object (its primary vftable at 0x141e82558 resolves through RTTI to .?AVCTRMainDlg@COMBINATION_SHOP@@). It constructs an embedded child at parent offset +0x808.
- At VA 0x140cf710e, that child receives vftable 0x141e82408, whose RTTI type is .?AVCNSPRewardDlg@COMBINATION_SHOP@@. The constructor writes DWORD 7 to child offset +0x18 at VA 0x140cf711c.
- The same child vftable's slot at offset +0x28 points to handler VA 0x140cf4c50. Its GetBtn branch reads [this+0x18], sets the third request argument to byte 1, and calls raw-1000 builder 0x14075a4a0. Therefore, for this verified CTRMainDlg construction path, the third GetBtn caller sends Int32 7 and UInt8 1 into the shared raw1000 body (i32, 3, u8, 0).
- This closes the identity of the Int32 value for this construction path; it does not establish the business meaning of value 7, nor prove all possible instances/creation paths use the same value. Do not rename it as reward ID/type without further resource evidence.
- This remains a Combination Shop UI caller using the manifest's NEW_SEASON_PASS_REWARD_REQ raw opcode 1000. It does not justify remapping the packet to the separate eServer_COMBINATION_SHOP_* opcode family.
- Raw ACK1330/1743 receive parsers and the Collection Helper raw615/raw312 paths remain unresolved. No production source, opcode map, SQL, migration, runtime config, or DB changed; no Release build, runtime, or Live Client test was performed.


## 2026-12-16 — Collection Helper downstream callback identified (not the wire parser)

- In the SHA-verified R188607 Client binary, VA 0x1400F3600 is the concrete CTRCollectionHelperMissionManager::onRecvUserCollectionHelperMissionListOK implementation, identified by its referenced method-name string at VA 0x141CD1B40.
- Adapter/thunk VA 0x1415ECB20 calls manager accessor VA 0x1400F2E00, then forwards its RDX data pointer to VA 0x1400F3600. This establishes a downstream success-update path into the Collection Helper manager.
- The manager callback copies/updates manager-owned data through VA 0x1400E8BC0 and then raises a UI/event update using a separately constructed callback payload. It is post-parse application handling, not evidence of the raw 312 ACK byte parser or the raw 615 request builder.
- Failure-side logging string CTRNetEventHandler::onRecvUserCollectionHelperMissionListFailed is referenced by a separate adapter path at VA 0x1415ECB40; this is not enough to identify the failed-ACK wire parser or prove the raw opcode route.
- Keep Collection Helper raw 615 request and raw 312 ACK parser unresolved. Do not equate the ordinary Collection Mission route with Helper. Next step is to trace the callback adapter registration/table back to the network receive dispatcher and independently locate raw 615 send construction.
- No production Server source, opcode map, SQL, migration, config, or DB changed; no build/runtime/Live Client test.


## 2026-12-16 — Season Pass receive-side application callbacks classified (not wire parsers)

- Exact R188607 binary xrefs identify `CTRNetEventHandler::OnRecvNewSeasonPassUserInfoAck` string VA 0x141f4e228 referenced by function VA 0x14163e470; `CTRNetEventHandler::OnRecvNewSeasonPassRewardAck` string VA 0x141f4e1f0 referenced by function VA 0x14163e680; and `CTRNetEventHandler::OnRecvNewSeasonPassFailed` string VA 0x141f4e2a8 referenced by function VA 0x14163e900.
- UserInfoAck application callback at 0x14163e470 receives an RDX pointer to a vector-like range and computes element count using a 24-byte stride (end-start divided by 0x18). It then calls UI/model update routines. This is evidence about the post-parse in-memory callback record stride, NOT proof that raw ACK 1330 carries 24-byte wire records.
- RewardAck application callback at 0x14163e680 receives an R8 vector-like range whose processing loop advances entries by 0x30 (48 bytes); it compares entry fields against a separate input record and updates/removes UI/model entries. This is post-parse application structure evidence, NOT proof that raw ACK 1743 has 48-byte wire records.
- Failed callback wrapper at 0x14163e900 forwards an integer argument to the common logging routine with the OnRecvNewSeasonPassFailed label. This identifies a failure-side application notification, not the failed-ACK wire parser.
- Therefore the three named OnRecv methods are downstream handlers/notification logic. The actual raw1330/raw1743 byte readers and dispatch registration remain unresolved. Do not implement wire structs from the 24/48-byte in-memory strides.
- Raw615 sender and raw312 parser for Collection Helper remain unresolved. No production Server code, opcode map, SQL, migration, runtime config, or DB changed; no build/runtime/Live Client test.


## 2026-12-16 — Season Pass callback pointer-group boundary

- In the exact R188607 executable, file offset 0x1F54600 contains a contiguous 8-byte pointer sequence to functions in the 0x14163Dxxx–0x14163Fxxx range. The Season Pass callback functions are adjacent entries: file offset 0x1F546B0 -> VA 0x14163E470 (`OnRecvNewSeasonPassUserInfoAck`), 0x1F546B8 -> VA 0x14163E680 (`OnRecvNewSeasonPassRewardAck`), and 0x1F546C0 -> VA 0x14163E900 (`OnRecvNewSeasonPassFailed`).
- This confirms the three functions occupy adjacent slots in a shared function-pointer group alongside other related callback functions. However, the table's owner/type, header/RTTI relationship, initialization, and runtime invocation path are not yet established. Do NOT label it a VTable or Network Dispatcher yet.
- This structural grouping helps scope the next trace: identify the table owner/registration and follow the callback invocation path upstream. It does not identify raw ACK1330/1743 byte parsers, and the 24-/48-byte sizes remain callback-side in-memory strides only.
- Collection Helper raw615 sender and raw312 parser remain unresolved. No production Server code, opcode map, SQL, migration, config, or DB changed; no build/runtime/Live Client test.


## 2026-12-16 — CTRNetEventHandler callback-group method-name cross-check

- Further disassembly of the same contiguous pointer group around file offset 0x1F54500–0x1F546C0 shows multiple functions whose code references explicit method-name strings beginning `CTRNetEventHandler::OnRecv...`, including `OnRecvGetAuctionInfo` (function 0x14163D520), `OnRecvRegist` (0x14163D580), `OnRecvUnRegist` (0x14163D660), `OnRecvGameJoinNotify` (0x14163D780), `OnRecvGameReadyNotify` (0x14163D7E0), `OnRecvGameBidReadyNotify` (0x14163D960), `OnRecvGameBidStartNotify` (0x14163DAB0), `OnRecvGameEndNotify` (0x14163DC00), `OnRecvGetAttendanceResult` (0x14163DD80), and `OnRecvGetRewarded` (0x14163DF50).
- The same pointer sequence includes Season Pass `OnRecvNewSeasonPassUserInfoAck` (0x14163E470), `OnRecvNewSeasonPassRewardAck` (0x14163E680), and `OnRecvNewSeasonPassFailed` (0x14163E900). This strongly confirms the sequence is a shared group of CTRNetEventHandler receive-callback functions, not a Season-Pass-only list.
- The exact role of the pointer group remains unclassified: no constructor/vfptr assignment, table owner, RTTI-to-table link, or actual dispatcher callsite has yet been established. Do not call it a VTable or network dispatch table yet. The callbacks themselves remain post-parse application handling; raw ACK1330/1743 parsers are still unresolved.
- Collection Helper manager success adapter 0x1415ECB20 remains a separate known downstream callback route; raw615 sender and raw312 parser remain unresolved. No production Server code, opcode map, SQL, migration, config, DB, build, runtime, or Live Client test.


## 2026-12-16 — CTRNetEventHandler RTTI and genuine vftable separated from callback pointer group

- Revisited the exact R188607 PE section mapping before classifying the callback-pointer sequence. For the .rdata range, file offset maps to VA using 0x141c66000 + (file_offset - 0x1c65400).
- Found a valid MSVC x64 Complete Object Locator at file offset 0x1F51300 / VA 0x141F51F00. Its signature is 1, object offset and constructor-displacement offset are 0, TypeDescriptor RVA is 0x296F300, ClassHierarchyDescriptor RVA is 0x2689378, and self RVA is 0x2689728. The TypeDescriptor resolves to the decorated class name `.?AVCTRNetEventHandler@@`.
- The ClassHierarchyDescriptor has two base-class entries. Their BaseClassDescriptors resolve to `CTRNetEventHandler` and `IntNetListener`, establishing that CTRNetEventHandler derives from IntNetListener in this binary.
- The COL pointer is stored immediately before a genuine vftable beginning at file offset 0x1F51308 / VA 0x141F51F08. Its first slots point to functions such as 0x1415F2800, 0x1415F2840, and subsequent 0x1415F2xxx/0x1415F3xxx wrappers. This is the RTTI-backed CTRNetEventHandler vftable; the wrappers are distinct from the 0x14163Dxxx–0x14163Exxx callback implementations.
- This is a material correction to the earlier open classification: the separate pointer sequence at file offset 0x1F54500 / VA 0x141F55100 (including OnRecv... methods) is NOT the RTTI-backed primary vftable identified above. It remains a separate callback/function-pointer group whose owner and runtime use are not yet proven. Do not conflate the two structures or label that second group a dispatcher without tracing its consumers.
- The new RTTI/vftable result gives a concrete upstream trace target: follow the 0x1415F2xxx/0x1415F3xxx virtual wrappers and determine how they reach the 0x14163Dxxx–0x14163Exxx OnRecv callbacks and the packet parsers. Raw Season Pass ACK1330/1743 parsers and Collection Helper raw615/raw312 remain unresolved. No production Server source, opcode map, SQL, migration, config, or DB changed; no build/runtime/Live Client test.


## 2026-12-16 — CTRNetEventHandler vftable slot-to-guild callback trace

- Disassembled the RTTI-backed primary vftable's first non-destructor slots at VA 0x141F51F10 onward. Slot target VA 0x1415F2800 loads the diagnostic string at VA 0x141F42D20, whose exact text is `CTRNetEventHandler::onRecvGuildMakeGuildFailed eGuildMakeFailedReason:%d`.
- The wrapper then calls common accessor/helper VA 0x1412CCDA0, checks the state flag at returned object offset +0x2A0, and conditionally forwards the integer argument to downstream routines VA 0x1412CD5C0 or VA 0x14180B2C0. The latter is a post-parse application-side handler/logging path, not a byte-stream parser.
- This is direct evidence that the RTTI-backed CTRNetEventHandler vftable contains event callback wrappers (at least Guild failure notification) which receive already-typed arguments and forward them into subsystem logic. It reinforces the boundary: the vftable itself is not the raw opcode parser. Its other slots need systematic method-string cross-reference before assigning meanings.
- The separate pointer sequence at file offset 0x1F544C0–0x1F546C0 still contains functions from the 0x14163Bxxx–0x14163Exxx region, including Season Pass and Auction/Game/Attendance callback routines. No direct call/jump xrefs from .text to those callback addresses were found in this scan, consistent with indirect invocation but not identifying the owning table or caller. Do not classify that sequence as a dispatcher or vftable yet.
- Current trace conclusion: RTTI-backed vftable -> typed Guild callback wrapper -> subsystem-side routine is demonstrated for one slot; raw receive parser -> vftable invocation and the corresponding Season Pass 1330/1743 path remain unresolved. Collection Helper 615/312 remains unresolved.
- No Server source, opcode map, SQL, migration, runtime configuration, or database changed. No Release build, runtime, or Live Client test.

### Next trace targets

1. Cross-reference more RTTI-backed vftable slots against their method-name strings and downstream targets to map the typed callback surface.
2. Determine how the separate 0x14163Bxxx–0x14163Exxx callback group is registered/invoked, then trace raw ACK 1330 and 1743 into it.
3. Continue the raw615 sender/raw312 parser investigation independently.


## 2026-12-16 — Correction to vftable slot/string association

A precise instruction-boundary recheck corrects the immediately preceding vftable note:

- Vftable slot VA 0x141F51F10 points to wrapper VA 0x1415F2800; that wrapper does not load the GuildMakeGuildFailed diagnostic string. It forwards its integer argument through the common accessor path to VA 0x1412CD5C0 or VA 0x14180B2C0 depending on the +0x2A0 state flag.
- The diagnostic string at VA 0x141F42D20 (CTRNetEventHandler::onRecvGuildMakeGuildFailed eGuildMakeFailedReason:%d) is loaded by the next wrapper VA 0x1415F2860, which is reached through vftable slot VA 0x141F51F20 (slot index 2 after the initial destructor entry). This wrapper calls the common string/log registration helper VA 0x1419D0120, then routes through accessor VA 0x140089930 and tail-jumps to VA 0x14180B7E0.
- Therefore the verified association is slot 0x141F51F20 -> wrapper 0x1415F2860 -> GuildMakeGuildFailed callback/log path 0x14180B7E0. The previous association of this string with slot target 0x1415F2800 and the downstream target 0x14180B2C0 is withdrawn.
- The broader conclusion remains: these vftable slots are typed post-parse callback wrappers, not raw packet parsers. Exact raw opcode/parser registration remains open.

No production code, protocol mapping, SQL, migration, config, DB, build, runtime, or Live Client test changed/performed.


## 2026-12-16 — Callback-group structural recheck and Season Pass post-parse behavior

- Re-read the exact R188607 PE bytes and disassembled the callback implementations. The secondary contiguous function-pointer sequence begins at file offset 0x1F54500 / VA 0x141F55100 and contains at least 64 qword entries through file offset 0x1F54700, including several non-callback/destructor-like entries and the named OnRecv methods. This is a data sequence, not proven to be a C++ vftable or raw opcode dispatch table.
- A raw-byte search found only the three expected data references to Season Pass callback targets 0x14163E470, 0x14163E680, and 0x14163E900 at offsets 0x1F546B0, 0x1F546B8, and 0x1F546C0 respectively. No absolute qword reference to the sequence start (0x141F55100) or the interior address 0x141F55200 was found. A full llvm-objdump disassembly grep likewise did not expose a direct code reference to those addresses. This does not exclude indirect access, relocation-based construction, or references computed through another base; owner/consumer remains unresolved.
- Re-disassembly of 0x14163E470 confirms it accepts a vector-like range in RDX and derives element count by dividing byte length by 24 (0x18), then updates UI/model-side state and invokes downstream virtual methods. It is the named OnRecvNewSeasonPassUserInfoAck application callback, not evidence that the raw opcode 1330 parser emits 24-byte wire records.
- Re-disassembly of 0x14163E680 confirms it accepts two vector-like ranges, compares record keys, iterates one range with 48-byte (0x30) stride, reconciles model entries, then invokes downstream UI/model methods. It is the named OnRecvNewSeasonPassRewardAck application callback, not evidence that raw opcode 1743 wire records are 48 bytes.
- The RTTI-backed CTRNetEventHandler vftable is separately verified at VA 0x141F51F08. Slot VA 0x141F51F20 points to wrapper 0x1415F2860, which loads the exact GuildMakeGuildFailed diagnostic string and forwards to 0x14180B7E0. Slot VA 0x141F51F10 points to 0x1415F2800 and does not load that string. Keep this corrected association.
- Current boundary: typed application callbacks are better characterized, but the receive-side chain from network opcode -> raw ACK parser -> callback registration/invocation is still not demonstrated for Season Pass 1330/1743. Collection Helper 615/312 remains unresolved. Do not implement packet layouts from these vector strides.
- No production Server code, opcode mapping, SQL/schema/migration, runtime config, or DB changed. No Release build, runtime test, or Live Client test.

### Next investigation

1. Find the owner/consumer of the 0x141F55100 pointer sequence through constructors, relocation metadata, and indirect registration paths without assigning it a class prematurely.
2. Trace packet dispatch and parser registration for raw 1330 and 1743 independently of the application callbacks.
3. Continue raw615 request and raw312 ACK investigation as a separate protocol family.


## 2026-12-16 — Hot Time Event callbacks mapped to CTRNetEventHandler vftable slots

- Re-read the exact R188607 binary and the RTTI-backed primary `CTRNetEventHandler` vftable at VA `0x141F51F08` (file offset `0x1F51308`). This is the same vftable whose class descriptor resolves to `.?AVCTRNetEventHandler@@` and whose inheritance metadata identifies `IntNetListener` as its base.
- Mapped six Hot Time Event callback wrappers to concrete vftable slots by reading the qword targets and disassembling each target's method-name string reference:
  - slot index 165, slot VA `0x141F52430` -> wrapper `0x1415F66F0` -> `CTRNetEventHandler::onRecvHotTimeEventInfoAck`;
  - slot index 166, slot VA `0x141F52438` -> wrapper `0x1415F6730` -> `onRecvHotTimeEventSettingAck`;
  - slot index 167, slot VA `0x141F52440` -> wrapper `0x1415F67A0` -> `onRecvHotTimeEventSettingFaildAck` (binary spelling);
  - slot index 168, slot VA `0x141F52448` -> wrapper `0x1415F67F0` -> `onRecvHotTimeEventDeleteAck`;
  - slot index 169, slot VA `0x141F52450` -> wrapper `0x1415F6930` -> `onRecveHotTimeEventApplyAck` (binary spelling);
  - slot index 170, slot VA `0x141F52458` -> wrapper `0x1415F69C0` -> `onRecveHotTimeEventApplyFaildAck` (binary spelling).
- This is a confirmed mapping of typed post-parse Hot Time Event callback wrappers in the primary `CTRNetEventHandler` vftable. It strengthens the callback-interface map for Event-related functionality, but does not identify raw request/ACK parser functions, wire field layouts, or prove that the Lobby Event UI's Season Pass path uses these slots.
- The separate pointer sequence at VA `0x141F55100` remains structurally distinct: it contains the `0x14163Bxxx–0x14163Exxx` application callback implementations, including Season Pass callbacks, and is not the RTTI-backed primary vftable beginning at `0x141F51F08`. Its owner/consumer and role remain unresolved.
- Raw Season Pass ACK 1330/1743 parser and dispatch remain open; Collection Helper raw615 sender/raw312 parser remain open. No packet layout was inferred from callback-side memory strides.
- No Server production source, opcode mapping, SQL/schema/migration, runtime configuration, or DB changed. No Release build, runtime test, or Live Client test was performed.

### Next investigation

1. Trace the primary `CTRNetEventHandler` vftable's event-related wrappers into the listener/receive pipeline, keeping the typed callback layer separate from byte-stream parsing.
2. Locate raw ACK 1330 and 1743 parser registration/dispatch independently of the callback implementations.
3. Continue raw615 request and raw312 ACK tracing independently.


## 2026-12-16 — Primary event-handler vftable global installation cross-reference

- Full-binary disassembly of the exact R188607 executable found a direct code reference to the RTTI-backed `CTRNetEventHandler` vftable at VA `0x141F51F08`: instruction at VA `0x141646864` computes its address with RIP-relative `lea`.
- The same initializer sequence at VA `0x1416467E0` stores that vftable address into global pointer slot VA `0x142ADBA28` (store at `0x14164686B`). This independently confirms that the vftable is actively installed/referenced by the Client's initialization path, rather than being an orphaned RTTI/data artifact.
- The initializer also references a separate global object region beginning at VA `0x142ADBA10`; numerous functions load that global base. Do not infer the complete C++ object layout or the network parser from this global reference alone.
- Full `llvm-objdump` disassembly still shows no direct code references to the secondary callback pointer sequence base VA `0x141F55100`, its interior VA `0x141F55200`, or direct call/jump operands targeting Season Pass callback bodies `0x14163E470`, `0x14163E680`, and `0x14163E900`. The three callback addresses are present as data entries in the separate pointer sequence, but its consumer/registration mechanism remains unresolved.
- Therefore the primary vftable's Hot Time Event callback mapping is structurally anchored to a real initialized `CTRNetEventHandler` interface; the secondary Season Pass callback group must remain a separate, unresolved structure until an indirect consumer or registration path is demonstrated.
- No production Server source, opcode mapping, SQL/schema/migration, runtime configuration, or DB changed. No Release build, runtime test, or Live Client test was performed.


## 2026-12-16 — CTRNetEventHandler singleton accessor and initialization chain

- Followed the vftable reference one step upstream. Function VA `0x14010EF50` is a lazy singleton accessor: it returns global storage base VA `0x142ADBA10`; on first initialization it requests an allocation of `0x48B0` bytes, passes that storage to initializer VA `0x1416467E0`, then returns the global base.
- Initializer VA `0x1416467E0` installs the RTTI-backed `CTRNetEventHandler` vftable address `0x141F51F08` into global pointer slot VA `0x142ADBA28` (global base + `0x18`). This confirms an active singleton/embedded-object initialization path for the typed event-handler interface. The exact enclosing object/member layout is not inferred from this alone.
- The Hot Time Event vftable slots 165–170 mapped in the preceding note therefore belong to an initialized `CTRNetEventHandler` callback interface, not an unreferenced table.
- The secondary callback pointer sequence at VA `0x141F55100` remains unconnected to this singleton by any direct code reference found in the full disassembly. Do not merge that sequence into the primary vftable or claim its owner/consumer is known.
- This still does not locate raw ACK 1330/1743 parsers or their registration/dispatch. Collection Helper raw615/raw312 remains separate and unresolved. No production Server implementation or runtime test was performed.


## 2026-12-16 — Hot Time Event boundary and multi-interface singleton clarification

- Rechecked the six Hot Time Event entries in the RTTI-backed `CTRNetEventHandler` vftable against the exact Client strings and disassembly. Their wrapper bodies use the common diagnostic-registration helper `0x1419D0120`, then route into typed application-side routines (for example `0x1411C5BC0`, `0x1411C5EA0`, `0x1411B75E0`, and `0x1411C5120`). These are post-parse callback paths; they do not read a network packet opcode or establish a wire layout.
- Important subsystem boundary: the binary also contains distinct `HotTimeEventManager`, `CTRHotTimeEventAdminDlg`, and `CTRHotTimeEventUserDlg` symbols/resources. The six Hot Time callback names must not be presented as proof of the Lobby Event Channel Renewal / Season Pass packet path. No direct relationship between these Hot Time callbacks and the Season Pass UI resource `script/EventChannelRenewal/SeasonPass/EventChannelSeasonPass.data` has been established. Keep Hot Time Event and Season Pass investigations separate.
- Clarified the singleton initializer at `0x1416467E0`: the storage base `0x142ADBA10` is initialized with several interface/vtable pointers at offsets +0x00, +0x08, +0x10, and +0x18; the RTTI-backed `CTRNetEventHandler` vftable `0x141F51F08` is installed at +0x18. Thus +0x18 is one interface pointer within a larger initialized object, not evidence that the whole object consists solely of `CTRNetEventHandler`. The lazy accessor `0x14010EF50` reserves `0x48B0` bytes and calls this initializer.
- The Season Pass application callback `0x14163E470` remains downstream UI/model logic: it receives a vector-like range, uses the Season Pass manager/UI model, and updates UI state. Its 24-byte iteration stride is not a raw ACK 1330 wire record size. The corresponding reward callback `0x14163E680` likewise remains post-parse reconciliation logic; its 48-byte stride is not a raw ACK 1743 wire record size.
- Opcode-name strings `eServer_NEW_SEASON_PASS_USER_INFO_ACK`, `eServer_NEW_SEASON_PASS_REWARD_ACK`, `eServer_NEW_SEASON_PASS_USER_INFO_REQ`, and `eServer_NEW_SEASON_PASS_REWARD_REQ` are present in the Client's opcode-name string pool. They are not direct parser xrefs by themselves; no raw ACK reader or opcode-to-parser registration was proven by their presence. Keep the packet parser and dispatch chain open.
- No production Server source, opcode map, SQL/schema/migration, runtime configuration, or DB changed. No Release build, runtime test, or Live Client test was performed.

### Next investigation

1. Keep Season Pass 1330/1743 as the primary Lobby Event Channel Renewal trace: identify the raw packet receive dispatcher and parser registration, not the downstream UI callback group.
2. Treat Hot Time Event callbacks as a separate event subsystem unless a concrete cross-reference proves a shared packet route.
3. Continue Collection Helper 615/312 independently; do not infer it from ordinary Collection Mission handlers.


## 2026-12-16 — Recovered R188607 EventChannel opcode inventory from current Client CSV

- Located and materialized the exact Library file `trgame_unpacked_opcode(2).csv` (111,373 bytes, 2,458 rows including header; 2,457 opcode entries). This is the current December 12 snapshot, not the older `(1)` or unnumbered November snapshots. Its rows explicitly include Opcode, Name, and Wire columns.
- Confirmed the EventChannel Renewal protocol families and exact logical opcode/name pairs from this CSV:
  - Season Pass: request 1199 `eServer_NEW_SEASON_PASS_USER_INFO_REQ` -> ACK 1330 `eServer_NEW_SEASON_PASS_USER_INFO_ACK` (Wire annotation `b4 b4`); request 1000 `eServer_NEW_SEASON_PASS_REWARD_REQ` -> ACK 1743 `eServer_NEW_SEASON_PASS_REWARD_ACK` (Wire annotation `b4`).
  - Schedule Reward: request 799 `eServer_EVENT_CHANNEL_SCHEDULE_REWARD_GET_USER_INFO_REQ` -> ACK 1007 `...GET_USER_INFO_ACK`; request 1579 `...RECEIVE_REWARD_REQ` -> ACK 927 `...RECEIVE_REWARD_ACK`.
  - Event points: request 1811 `...GET_USER_POINT_REQ` -> ACK 1277 `...GET_USER_POINT_ACK`; request 1070 `...USE_DAY_PERIOD_POINT_REQ` -> ACK 450 `...USE_DAY_PERIOD_POINT_ACK`; request 726 `...USE_EVENT_PERIOD_POINT_REQ` -> ACK 2036 `...USE_EVENT_PERIOD_POINT_ACK`.
  - Team Lucky Bag: request 1227 `...GET_TEAM_LUCKYBAG_REQ` -> ACK 1237 `...GET_TEAM_LUCKYBAG_ACK`; request 1797 `...GET_TEAM_LUCKYBAG_MATERIAL_REQ` -> ACK 748 `...GET_TEAM_LUCKYBAG_MATERIAL_ACK`.
  - Daily Event Mission: request 1123 `eServer_ONEDAY_MISSION_GET_EVENT_MISSION_STATUS_REQ` -> ACK 756 `...STATUS_ACK`; failed ACK 1625 `...STATUS_FAILED_ACK`.
  - Collection Helper is a separate family: request 615 `eServer_COLLECTION_HELPER_MISSION_GET_USER_MISSION_REQ` -> ACK 312 `...GET_USER_MISSION_ACK`; failed ACK 2051 `...GET_USER_MISSION_FAILED_ACK`.
- This CSV inventory confirms names and opcode IDs only; it does not establish payload field order, ACK parser implementation, runtime dispatch registration, or database semantics. The Wire column annotations such as `b4 b4` are preserved as metadata and are not interpreted as application payload layouts.
- Separately, the Hot Time family has its own opcode names (for example Delete request 57 / ACK 599, Setting request 1564 / ACK 1841, Apply request 1764 / ACK 1872, Apply Failed ACK 1760). Keep these distinct from the EventChannel Renewal Season Pass, Schedule Reward, points, and Daily Event Mission families.
- No Server production source, opcode mapping, SQL/schema/migration, runtime configuration, or DB changed. No Release build, runtime test, or Live Client test was performed.

### Next investigation

1. Use this exact EventChannel opcode inventory to trace each request sender and ACK parser independently, starting with Season Pass 1330/1743 and Daily Event Mission 1123/756/1625.
2. Then trace Schedule Reward 799/1007 and 1579/927, point operations, and Team Lucky Bag.
3. Keep Collection Helper 615/312/2051 isolated from ordinary Collection Mission and from the EventChannel families above.


## 2026-12-16 — Daily Event Mission status request body recovered

- Re-opened the exact R188607 Client executable `trgame_unpacked(1).exe` from the current conversation upload and traced the code path that emits Client opcode `0x0463` (decimal 1123), whose current opcode CSV name is `eServer_ONEDAY_MISSION_GET_EVENT_MISSION_STATUS_REQ`.
- The enclosing function is VA `0x140703250`–`0x140703624`. In the packet-building path it initializes a packet buffer, writes the 16-bit opcode `0x0463` at the packet's opcode position, advances by two bytes, then writes one 32-bit integer with constant value `6`. It advances by four bytes and sends through `0x1406E8F90`.
- Therefore the observed application body for this request path is exactly one Int32 value `6` (four bytes), following the two-byte opcode. This is stronger than the CSV name alone and is a confirmed outbound request serializer observation.
- The semantic meaning of the value `6` is **unknown**. Do not label it as a mission category, event ID, season, or mode without further evidence. The enclosing function's higher-level owner/caller semantics are also not yet proven.
- This does not identify the receive-side parser or registration for ACK 756 (`0x02F4`) or failed ACK 1625 (`0x0659`). It does not prove the Server's expected response body or the runtime Event UI flow.
- No production Server source, opcode map, SQL/schema/migration, runtime configuration, or DB changed. No Release build, runtime test, or Live Client test was performed.

### Next investigation

1. Trace the request's higher-level caller/registration to identify why the Client sends value 6, without assigning semantics prematurely.
2. Trace raw ACK 756 and failed ACK 1625 receive-side parser/dispatch independently of the outbound request.
3. Continue Season Pass ACK 1330/1743 parser registration and keep Schedule Reward, Event Point, Team Lucky Bag, and Collection Helper as separate families.


## 2026-12-16 — Daily Event Mission request call-site and receive-side boundary

- A full-image disassembly pass over the exact R188607 executable found exactly one direct code call to the request serializer at VA `0x140703250`: call site VA `0x141513D6D`, with RCX receiving the caller's object/context pointer. This narrows the known direct caller to a single path in the inspected image; it does not identify a public method name or prove the higher-level UI owner.
- The caller routine begins at VA `0x1415134E0` and is itself called from VA `0x141514298`. Its surrounding setup references the resources `script/tblEventItemExchangeInfo.txt` and `script/tblEventItemExchangeRequiredItemInfo.txt`, and it issues other requests in the same routine. This is useful call-context evidence only: it is not sufficient to classify the status request's Int32 `6` as an item-exchange category or to equate this path with EventChannelRenewal bootstrap.
- The same binary contains opcode-name strings for `eServer_ONEDAY_MISSION_GET_EVENT_MISSION_STATUS_ACK` (raw 756) and `...STATUS_FAILED_ACK` (raw 1625), and a nearby diagnostic string `CTRNetEventHandler::onRecvOneDayMissionUserMissionDeleteNotify`. The latter is explicitly a delete-notify callback, not evidence of the status ACK parser. Another nearby string, `CTRNetEventHandler::onRecvMissionUserListOK`, is likewise not enough to identify raw 756 handling.
- A full disassembly search did not find a direct immediate comparison against raw 756 in the inspected code; occurrences of `0x659` (1625) found in generic container/hash-table bounds/error paths are not packet-dispatch proof and must not be misclassified as its ACK parser.
- **Receive-side status ACK 756 and failed ACK 1625 parsers remain unresolved.** Do not infer wire layouts from the callback names, string table, or request body.
- No production Server source, opcode map, SQL/schema/migration, runtime configuration, or DB changed. No Release build, runtime test, or Live Client test was performed.


## 2026-12-16 — OneDayMission delete-notify callback anchored to primary handler vftable

- Rechecked the RTTI-backed primary `CTRNetEventHandler` vftable at VA `0x141F51F08` against the exact R188607 executable. The vftable's function-pointer array begins at raw file offset `0x1F51308`.
- The entry at zero-based slot `254` (raw file offset `0x1F51AF8`) points to wrapper VA `0x1415EC6F0`. Its disassembly loads the method-name string `CTRNetEventHandler::onRecvOneDayMissionUserMissionDeleteNotify` at VA `0x141F429C8`, then passes the callback arguments through the common diagnostic helper before forwarding to downstream application logic.
- This structurally anchors the **delete-notify callback** to the active primary `CTRNetEventHandler` interface. It does not identify the parser for Daily Event Mission status ACK 756 or failed ACK 1625. Do not treat slot 254 as either status ACK handler.
- Nearby primary-vftable entries include the Collection Helper adapter at slot 262 (wrapper `0x1415ECB20`) and its failure adapter at slot 263 (wrapper `0x1415ECB40`), consistent with keeping Collection Helper's callback path separate. These adapters are also post-parse callback paths, not raw ACK readers.
- No direct parser/dispatcher registration for raw 756, 1625, 1330, or 1743 was established in this pass. The actual receive-side opcode-to-parser path remains unresolved.
- No production Server source, opcode mapping, SQL/schema/migration, runtime configuration, or DB changed. No Release build, runtime test, or Live Client test was performed.

### Next investigation

1. Trace the primary handler's receive/dispatch mechanism beyond the vftable callbacks and identify where the raw opcode selects a parser.
2. Keep Daily Event Mission status ACK 756/1625 distinct from the confirmed delete-notify callback at slot 254.
3. Trace Season Pass ACK 1330/1743 through the same receive/dispatch mechanism; do not infer wire layout from the post-parse Season Pass callbacks.


## 2026-12-16 — Event Receive dispatcher traced to raw parsers and callback slots

- Re-generated a full disassembly of the exact R188607 executable and followed the Client's CNetClientManager::dispatchPacket switch. The dispatcher reads the 16-bit packet opcode, range-checks opcode - 2, then indexes a relative-offset jump table based at VA 0x1406E5B88. This establishes a concrete raw-opcode-to-handler dispatch layer rather than relying on callback-name proximity.
- The verified jump-table entries for the current Event investigation are:
  - raw 756 -> case VA 0x1406CFC4D;
  - raw 1625 -> case VA 0x1406CFCA1;
  - raw 1330 -> case VA 0x1406E5623;
  - raw 1743 -> case VA 0x1406E563B.
- **Daily Event Mission status ACK 756:** the dispatcher case constructs a result object via 0x140786D70, calls parser 0x140761FA0, then invokes the event-listener virtual slot at byte offset 0x7E0 (slot 252). The parser reads, in order, 4 bytes, 4 bytes, 1 byte (normalized as a boolean), 8 bytes, 8 bytes, then calls 0x1406BC330 to read a length-prefixed string: a 16-bit byte length followed by that many bytes. The parser's fields' business meanings remain unknown. The slot-252 target in the primary handler vftable is wrapper 0x1415EC610; its higher-level semantic method name has not yet been proven.
- **Daily Event Mission failed ACK 1625:** the dispatcher case calls 0x1402DDEB0, which explicitly sets the generic reader length to 2 bytes and jumps to 0x1402DF230; the result is sign-extended from Int16 to Int32 and passed through event-listener virtual slot byte offset 0x7E8 (slot 253). The corresponding primary handler vftable target is wrapper 0x1415EC6E0, which tail-jumps to 0x141736FE0. Do not infer the failure field's semantic name from its width alone.
- The already-identified OneDayMission delete-notify wrapper remains slot 254 (0x1415EC6F0). This confirms that delete-notify is a separate callback from the status ACK success/failure slots 252 and 253.
- **Season Pass User Info ACK 1330:** dispatcher case 0x1406E5623 calls parser 0x1407BDEF0. It consumes two leading Int32 values; the first is read but overwritten before it is used, while the second controls the number of repeated entries. Each repeated entry is parsed by 0x1407C7F00. That helper reads fields of widths 4, 4, 1, 1, 8, 8, and 4 bytes, then a nested count followed by repeated 3-byte entries (1+1+1). It builds an in-memory structured collection; field meanings are still unknown. The parser then calls virtual slot byte offset 0x33A8 (slot 1653), whose vftable target is 0x14163E470, the named application callback CTRNetEventHandler::OnRecvNewSeasonPassUserInfoAck.
- **Season Pass Reward ACK 1743:** dispatcher case 0x1406E563B calls parser 0x1407BE020. It first reads an Int32 result value. If nonzero, it calls virtual slot byte offset 0x33B8 (slot 1655), whose target is 0x14163E900 / CTRNetEventHandler::OnRecvNewSeasonPassFailed. On the success path it reads an Int32 count, then consumes exactly 20 bytes per repeated record, followed by one additional structured collection parsed through 0x1407C7F00; it then calls virtual slot byte offset 0x33B0 (slot 1654), target 0x14163E680 / CTRNetEventHandler::OnRecvNewSeasonPassRewardAck. This resolves an important layer distinction: the parser's repeated wire records are 20 bytes, while the downstream application callback's 48-byte model iteration stride is not a wire-record size.
- **Correction to the earlier callback-table interpretation:** the Season Pass targets at raw file offsets 0x1F546B0, 0x1F546B8, and 0x1F546C0 are slots 1653–1655 of the same long RTTI-backed primary CTRNetEventHandler vftable beginning at VA 0x141F51F08. The earlier note treating the pointer region around VA 0x141F55100 as a separate, unconnected callback sequence was incorrect; that region is within the extended primary vftable array. The direct virtual calls at offsets 0x33A8, 0x33B0, and 0x33B8, together with the exact slot target pointers and callback method strings, establish the connection.
- Evidence boundary: the raw dispatch and parser paths above are confirmed by the Client's jump-table entries, direct call targets, byte-read widths, and matching vftable slots. The semantic names of Daily Event Mission success/failure fields, Season Pass record fields, and the meaning of the leading User Info Int32 remain unknown. Do not derive Server SQL semantics or write production handlers from unlabelled fields alone.
- No production Server source, opcode mapping, SQL/schema/migration, runtime configuration, or DB changed. No Release build, runtime test, or Live Client test was performed.

### Next investigation

1. Trace the outbound request and surrounding UI flow for Daily Event Mission raw 1123, then compare it against the now-confirmed raw 756/1625 receive parsers without assigning meaning to value 6 prematurely.
2. Continue the same dispatcher-to-parser method for Schedule Reward (799/1007 and 1579/927), Event Points (1811/1277, 1070/450, 726/2036), and Team Lucky Bag (1227/1237 and 1797/748).
3. Keep Collection Helper 615/312/2051 as a separate protocol family until its own request and receive parser paths are traced.


## 2026-12-16 — Event ACK coverage matrix and raw 1123 caller context

- Enumerated the exact relevant entries in the CNetClientManager::dispatchPacket relative jump table at VA 0x1406E5B88. The shared fallback target is VA 0x1406E59D7. Its code calls the diagnostic formatter with the literal format string "[%s]Unknown. protocol=%s" (string VA 0x141D47D38), so an entry resolving to this target is an unhandled-protocol fallback in this dispatcher, not a typed parser.
- Current receive-side coverage in this dispatcher:
  - Season Pass ACK 1330 and 1743: typed parser cases, traced in the preceding note.
  - Daily Event Mission ACK 756 and failed ACK 1625: typed parser cases, traced in the preceding note.
  - Schedule Reward ACK 1007 and 927: both resolve to the Unknown.protocol fallback.
  - Event Point ACK 1277, 450, and 2036: all resolve to the Unknown.protocol fallback.
  - Team Lucky Bag ACK 1237 and 748: both resolve to the Unknown.protocol fallback.
  - Collection Helper ACK 312 and failed ACK 2051 have separate typed cases (0x1406D01A5 and 0x1406D026F respectively); this remains a separate family, not ordinary Collection Mission or EventChannel Renewal.
- This matrix is scoped to the inspected CNetClientManager::dispatchPacket route. It proves those ACK IDs do not have typed cases in this dispatcher; it does not rule out an alternate channel/dispatcher until that possibility is checked. Do not implement these as if their parsers had been found.
- Revisited the unique direct caller of the raw 1123 request serializer at VA 0x140703250. Its call site is 0x141513D6D inside routine 0x1415136E0. Immediately beforehand, the same routine writes opcode 0x03B1 (945, eServer_MISSION_USER_MISSION_LIST_REQ) and sends it through 0x1406E8F90. The routine also references and loads script/tblEventItemExchangeInfo.txt and script/tblEventItemExchangeRequiredItemInfo.txt (string VAs 0x141F7B388 and 0x141F7B3B0). It is called from 0x141649B7F.
- This surrounding evidence strongly associates the raw1123 request path with an Event Item Exchange / mission-list context, rather than proving it is the EventChannel Renewal Daily Mission page. Keep this as Strongly Supported context, not a final UI ownership claim. The request body remains one Int32 value 6 and the meaning of 6 remains unknown.
- The fact that raw1123 is itself mapped to the Unknown.protocol fallback in the receive dispatcher is expected for an outbound request; its response route is raw756, whose parser is now confirmed.
- No production Server source, opcode map, SQL/schema/migration, runtime configuration, or DB changed. No Release build, runtime test, or Live Client test was performed.

### Next investigation

1. Check whether the Schedule Reward, Event Point, and Team Lucky Bag ACKs have an alternate active receive dispatcher/channel, or whether these CSV entries are simply unsupported by the R188607 Client's main AgentServer dispatcher.
2. Trace the EventChannelRenewal DailyMission script callbacks and their active C++ bindings independently of the Event Item Exchange raw1123 request path.
3. Continue the EventChannel Renewal UI coverage matrix from resources and confirmed request/ACK pairs; do not create Server handlers for fallback ACKs until an alternate parser or authoritative protocol contract is found.


## 2026-12-16 — Daily Mission resource and native class evidence

- Re-inspected the exact R188607 executable's embedded resource/string region for EventChannel Daily Mission. The resource entry EventChannelDailyMission.data is at file offset 0x1CDBB48; it contains UI keys including MissionType, ActionDisBtn, ActionDisBtn2, ActionBtn2, EndDate, DetailBtn, Item%02d, PointLine%d, and the script callback key IEventChannelRenewalDailyMission::onRecvAnniversaryReceiveRewards. It also references GUI resource gui2/2022_Dimension/Lobby/2022_Dimension_Mission_ItemList.gui.
- The binary's RTTI/type-name area independently contains .?AVIEventChannelRenewalDailyMission@@ and .?AVCTREventChannelRenewalDailyMissionPiece@@. It also contains native callable/binder signatures for CTREventChannelRenewalDailyMissionPiece::operator()(CGUIControl*) (including the std::bind-related signature records). This supports the existence of a native Daily Mission interface and a GUI-piece click/callback object in addition to the script resource.
- This is a resource/class linkage finding, not proof that script callback onRecvAnniversaryReceiveRewards is the receiver for raw ACK 756. The only confirmed raw 756 parser remains 0x140761FA0 and its virtual dispatch slot 252; the slot target wrapper's higher-level semantic method name is still unresolved. Keep the script callback and native network callback as separate layers until a concrete registration/call chain connects them.
- The Event Item Exchange association for the raw1123 request remains Strongly Supported by its unique caller's adjacent raw945 Mission User Mission List request and references to tblEventItemExchangeInfo.txt / tblEventItemExchangeRequiredItemInfo.txt. The Daily Mission resource finding does not override that caller context; it instead demonstrates that the Client contains a separate EventChannel Daily Mission UI component whose exact network binding still needs to be traced.
- No production Server source, opcode mapping, SQL/schema/migration, runtime configuration, or DB changed. No Release build, runtime test, or Live Client test was performed.

### Next investigation

1. Trace the native IEventChannelRenewalDailyMission / CTREventChannelRenewalDailyMissionPiece construction and vtable/callback binding to identify which network callback updates the Daily Mission UI.
2. Check whether the 1007/927, 1277/450/2036, and 1237/748 ACKs are intentionally absent from the main AgentServer dispatch or handled by another transport/interface.
3. Continue from the confirmed EventChannel Renewal bootstrap and Season Pass request path; avoid implementing unlabelled ACK families until a parser or authoritative protocol contract is found.


## 2026-12-16 — Daily Mission RTTI and native vtable anchor extended

- Re-materialized the exact Library copy of `trgame_unpacked(1).exe` (50,590,720 bytes; the same R188607 binary snapshot used by the preceding audit) and regenerated its disassembly for this pass.
- Resolved the RTTI TypeDescriptor name `.?AVIEventChannelRenewalDailyMission@@` at file offset `0x2926B10` (VA `0x142927710`). Its RTTI Complete Object Locator records point to the same TypeDescriptor at three subobject offsets: 0, 0x10, and 0x18. This is consistent with a multiple-inheritance/native-interface object layout; it does not by itself identify the semantic role of each base subobject.
- The primary vftable associated with the offset-0 COL is at VA `0x141CDC8D0` (file offset `0x1CDBCD0`). Constructor-like routine `0x1401A3870` writes this vftable pointer to the object; the routine `0x1401A3890` also initializes the same vftable and allocates/initializes an object region of 0x18 bytes when requested. The substantial routine beginning `0x1401A38D0` operates on the object and associated event/mission data. Additional RTTI COL/vftable locations are VA `0x141CDC928` (subobject offset 0x10) and VA `0x141CDC990` (subobject offset 0x18).
- This strengthens the native-class anchor for `IEventChannelRenewalDailyMission` beyond the earlier TypeDescriptor and binder-signature evidence. However, the class's exact C++ method names are not recovered from this vftable, and no direct call/registration chain from its methods to raw ACK 756 parser `0x140761FA0` or callback slot 252 has been demonstrated. Do not identify the script callback `onRecvAnniversaryReceiveRewards` as the ACK 756 handler yet.
- The current analysis does not establish that Schedule Reward ACKs 1007/927, Event Point ACKs 1277/450/2036, or Team Lucky Bag ACKs 1237/748 are handled by another dispatcher. Their main `CNetClientManager::dispatchPacket` entries still resolve to `Unknown.protocol`; alternate-channel coverage remains an open question.
- No Server production source, opcode mapping, SQL/schema/migration, runtime configuration, or DB changed. No build, runtime test, or Live Client test was performed.

### Next investigation

1. Follow callers/constructors of the `IEventChannelRenewalDailyMission` vtable and its subobject vtables to recover the native registration path and identify any network callback bridge.
2. Trace candidate alternate receive dispatchers/interfaces independently for Schedule Reward, Event Point, and Team Lucky Bag; do not treat main-dispatcher fallback as proof of global absence.
3. Keep the EventChannel Daily Mission resource callback, native class, and raw 756 parser as three separate evidence nodes until a concrete edge connects them.


## 2026-12-16 — Daily Mission native object constructor and ACK756 callback boundary

- Extended the native RTTI trace from the vftable to a concrete constructor-like routine at VA `0x1401A43E0`. It installs the three related vftable address points at object offsets `+0x00`, `+0x10`, and `+0x18` (VA address points `0x141CDC9A0`, `0x141CDC938`, and `0x141CDC8E0`) and initializes a larger object region (allocation size observed as `0x1F0`). This matches the three COL subobject offsets previously found for the `IEventChannelRenewalDailyMission` TypeDescriptor. This is strong native object-layout evidence, not yet proof of the exact script binding registration.
- Method VA `0x1401A3890` references the GUI resource string at VA `0x141CDC820`, which is exactly `gui2/2022_Dimension/Lobby/2022_Dimension_Mission_ItemList.gui`, and reads adjacent mission UI keys including `Item%02d` and `PointLine%d`. A second routine at `0x1403F47B8` also references the same GUI resource. This ties the native Daily Mission implementation area to the embedded Mission Item List GUI resource more directly than the previous RTTI-only evidence.
- Rechecked the raw 756 callback-slot wrapper at VA `0x1415EC610` (primary handler slot 252). It copies the parsed result structure into an application object and branches on the first Int32 values 3, 4, 5, and 6. For value 6 it performs several global event/UI-state checks and may call VA `0x1413CC990`; other values skip that branch. These are observed branch values only: their semantic names are unknown, and the wrapper's behavior does not yet prove a connection to the `IEventChannelRenewalDailyMission` object or the script callback `onRecvAnniversaryReceiveRewards`.
- Therefore the evidence graph now has a firmer native Daily Mission object/GUI edge and a separately inspected ACK756 slot-252 application edge, but the edge between those two remains **unproven**. Do not wire ACK756 directly to the Daily Mission handler based only on these adjacent findings.
- No Server production source, opcode mapping, SQL/schema/migration, runtime configuration, or DB changed. No build, runtime test, or Live Client test was performed.

### Next investigation

1. Identify the registration/factory table that constructs the object at `0x1401A43E0` and the script binding for `IEventChannelRenewalDailyMission`.
2. Trace the downstream behavior of `0x1413CC990` and determine whether any of its manager/UI objects are shared with the Daily Mission native object; do not assume that they are.
3. Continue checking alternate receive interfaces for the Schedule Reward, Event Point, and Team Lucky Bag families.


## 2026-12-16 — Refined ACK756 slot-252 branch and Daily Mission constructor boundary

- Re-opened the exact raw756 slot-252 wrapper at VA `0x1415EC610`. It copies the parsed result's first Int32 to an application object, then tests values 3, 4, 5, and 6. Values 3–6 pass through the common record-copy path; only value 6 enters an additional guarded branch.
- The value-6 branch calls a global state accessor at `0x1413AA930`, checks a state object at offset `+0x70`, checks a state integer at `+0x7C == 3`, then checks another object pointer at `+0x5120` and a flag at `+0x18`. If all checks pass, it tail-jumps to `0x1413CC990` with `this = globalObject + 0x5038` and an integer loaded from `globalObject + 0x512C`.
- Routine `0x1413CC990` is also called from a separate routine at `0x1413CDB5B`; its body operates on a manager-like object with fields at `+0xE8`, `+0xF4`, `+0xF8`, and `+0x100`, and iterates 12-byte entries. This supports describing it as a state/list update path, but its business-level identity remains unknown. The presence of this call from ACK756 slot252 is not proof that it updates the EventChannel Daily Mission object.
- Clarified the Daily Mission object construction path: constructor-like routine `0x1401A43E0` installs vtable address points at object offsets `+0x00`, `+0x10`, and `+0x18`, initializes subobjects, and is reached by a tail jump from `0x1401A7D90` (after adjusting RCX by `-0x10`). This is a constructor/helper relationship, not yet a discovered global factory or script registration table. The primary offset-0 vtable setup routines at `0x1401A3870` / `0x1401A3890` remain separate.
- Evidence boundary remains: ACK756 slot252 -> guarded value-6 state/list update is confirmed; Daily Mission native object -> its GUI/resource relationship is supported; the connection between those two nodes remains unproven. Do not label value 6 as a mission type or anniversary event ID without further evidence.
- No production Server source, opcode mapping, SQL/schema/migration, runtime configuration, or DB changed. No build or runtime test was performed.

### Next investigation

1. Identify the global state accessor and the owner/type of the object at `globalObject + 0x5038` used by ACK756's value-6 branch; compare its RTTI/vtable and 12-byte list element semantics before linking it to Daily Mission.
2. Trace the caller of the constructor helper at `0x1401A7D90` upward to find the owner/factory and any script binding registration for the Daily Mission class.
3. Continue alternate receive-path checks for Schedule Reward, Event Point, and Team Lucky Bag ACK families.


## 2026-12-16 — ACK756 value-6 target RTTI resolves to User Book Mission UI

- Re-opened the exact R188607 Client binary and followed the value-6 branch from raw ACK 756's primary handler slot-252 wrapper. The wrapper obtains the application singleton through accessor VA `0x1413AA930`, checks its state fields, then calls VA `0x1413CC990` with `this = singleton + 0x5038` and an integer loaded from singleton offset `+0x512C`.
- The owner of the `+0x5038` subobject is now identified from its actual constructor/vftable RTTI, not inferred from nearby EventChannel strings:
  - Singleton initializer VA `0x1413A9DE0` initializes the object rooted at VA `0x142B51FB0`; accessor `0x1413AA930` uses the thread-local initialization guard and returns that singleton address.
  - The singleton construction path at VA `0x1413AA800` passes `this + 0x5038` to constructor helper VA `0x1413CB520`.
  - `0x1413CB520` installs vftable address point VA `0x141F19FD8`; its preceding Complete Object Locator is VA `0x141F19FD0`.
  - That COL references TypeDescriptor VA `0x142969ED8`, whose exact decorated name is `.?AVCTRUserBookMissionBaseDlg@@`.
- Therefore the ACK756 slot-252 value-6 branch calls into a subobject whose runtime type is `CTRUserBookMissionBaseDlg`. This is a confirmed User Book Mission UI/state path. It is **not** evidence that ACK756's parser callback is the EventChannel Renewal Daily Mission callback.
- This resolves the earlier unknown owner/type of `singleton + 0x5038` and corrects any implication that the value-6 state/list update should be linked to `IEventChannelRenewalDailyMission`. Keep these evidence nodes separate:
  - raw ACK 756 parser -> primary handler slot 252 -> value-6 branch -> `CTRUserBookMissionBaseDlg`: confirmed.
  - `IEventChannelRenewalDailyMission` native class/resource -> Mission Item List GUI: independently supported.
  - raw ACK 756 -> EventChannel Renewal Daily Mission script callback `onRecvAnniversaryReceiveRewards`: still unproven.
- The method at VA `0x1413CC990` accesses the target object's `+0xE8` member and invokes UI/control-related helpers. Its full business semantics and any 12-byte collection element interpretation are not yet established; do not assign names to those fields.
- No production Server source, opcode mapping, SQL/schema/migration, runtime configuration, or DB changed. No build, runtime test, or Live Client test was performed.

### Next investigation

1. Trace the remaining methods/vtable entries of `CTRUserBookMissionBaseDlg` and determine what exact UI state the ACK756 value-6 branch updates; do not conflate User Book Mission with EventChannel Daily Mission.
2. Continue resolving the factory/registration path for `IEventChannelRenewalDailyMission` and its script callback binding.
3. Check alternate receive interfaces for Schedule Reward ACKs 1007/927, Event Point ACKs 1277/450/2036, and Team Lucky Bag ACKs 1237/748 before classifying them as globally unsupported.


## 2026-12-16 — Alternate Client dispatcher scope checked for Event ACK families

- Enumerated the other Client-side methods whose embedded names contain `dispatchPacket`, then inspected their actual function bodies rather than treating the names as proof of an alternate Event route.
- `CCommunityClient::dispatchPacket` is the function beginning at VA `0x1406B72E0` (its function range is present in the PE exception table). It reads a 16-bit opcode and uses two relative jump-table checks: the first accepts the range 1–18; the second compares against maximum `0x4E` (78). This dispatcher therefore cannot be the receive route for Event ACK IDs 450, 748, 927, 1007, 1237, 1277, or 2036.
- `CTCPClientManager::dispatchPacket` is the function beginning at VA `0x1407DE3E0`. Its body manages a queued/buffered TCP work item (state checks and queue bookkeeping around object offsets `+0x27C0` through `+0x27D8`); it does not read a 16-bit application opcode and index an Event ACK parser table. It is not an alternate application-level Event dispatcher.
- This narrows the alternate-route question: the known Community dispatcher is excluded by its opcode range, and the TCP manager method is a lower transport/queue layer. The previously inspected primary `CNetClientManager::dispatchPacket` remains the only identified application-level dispatcher relevant to the Event ACK IDs in this audit. Its typed cases remain Season Pass 1330/1743 and Daily/Event-Mission 756/1625; Schedule Reward, Event Point, and Team Lucky Bag ACKs still resolve to its Unknown.protocol fallback.
- Scope caveat: this does not prove global absence of every possible forwarded/custom route. The embedded symbol `FORWARDTO::PacketHandler::onDispatchPacket` is a separate lead and should be checked before closing the alternate-route investigation. Do not implement the fallback ACK families as unsupported solely from this pass.
- No production Server source, opcode mapping, SQL/schema/migration, runtime configuration, or DB changed. No build, runtime test, or Live Client test was performed.

### Next investigation

1. Inspect `FORWARDTO::PacketHandler::onDispatchPacket` and its callers to determine whether it is a client receive path, server-side forwarding path, or unrelated transport handler.
2. Continue the EventChannel Daily Mission native factory/script-binding trace independently of the User Book Mission callback branch.
3. Once alternate dispatch scope is closed, trace each remaining ACK family only if an active parser or direct sender/callback chain is found; otherwise record the client-side support boundary explicitly.


## 2026-12-16 — Correction: Daily Mission GUI resource VA and owning routine

- Corrected a prior address attribution after checking the exact binary's file-offset-to-VA mapping and the disassembly of the full native routine.
- The embedded strings are:
  - `Item%02d`: file offset `0x1CDBC20`, VA `0x141CDC820`.
  - `gui2/2022_Dimension/Lobby/2022_Dimension_Mission_ItemList.gui`: file offset `0x1CDBC30`, VA `0x141CDC830`.
  - `PointLine%d`: file offset `0x1CDBC70`, VA `0x141CDC870`.
- Therefore VA `0x141CDC820` is the `Item%02d` formatting key, **not** the GUI path. The GUI path is at VA `0x141CDC830`.
- The small routine at VA `0x1401A3890` only installs the primary vftable `0x141CDC8D0` and optionally allocates a 0x18-byte object; it does not itself load or reference the GUI path. The substantial routine beginning at VA `0x1401A38D0` uses the mission UI keys and, near its tail (VA `0x1401A42FC` onward), copies the GUI path string at `0x141CDC830` into a string/object that it initializes.
- This correction does not weaken the Daily Mission native/resource relationship; it makes the address and owning routine precise. Preserve the earlier evidence boundary: no direct raw ACK756-to-EventChannel Daily Mission callback connection has been proven.
- No production Server source, opcode mapping, SQL/schema/migration, runtime configuration, or DB changed. No build or runtime test was performed.


## 2026-12-16 — FORWARDTO alternate path classified as a separate protobuf transport

- Inspected the exact R188607 binary string/resource region and the associated code references for `FORWARDTO::PacketHandler`.
- The binary contains a distinct ForwardTo protocol implementation and generated protobuf metadata:
  - `ForwardToMessageData.proto` and `ForwardToTcpSession.cpp` source-path strings.
  - `FORWARDTO::TcpSession` methods for decrypting/encrypting, parsing, packet send, heartbeat, and key exchange.
  - `FORWARDTO::PacketHandler` methods `onDispatchPacket`, `unpacking`, `processPacket`, `packing`, `isEncrypt`, and `registerHandler`.
  - Distinct command namespace and validation strings `CMD::ECMD_IsValid`, `EDISPATCH`, `DISPATCH_DIRECT`, `DISPATCH_QUEUE`, plus protobuf message names `FORWARDTO.DATA.ECHO` and `FORWARDTO.DATA.ECHO_ACK`.
- This is a separate ForwardTo/TCP/protobuf message transport. The presence of `PacketHandler::onDispatchPacket` does not make it an alternate dispatcher for the game's 16-bit `eServer_*` opcodes. No evidence found in this pass that game ACK IDs 450, 748, 927, 1007, 1237, 1277, or 2036 are registered or decoded by ForwardTo.
- Keep the conclusion bounded: this excludes FORWARDTO as a demonstrated alternate parser for those game ACKs; it does not prove that no application-level bridge can ever relay game-related state through a protobuf message. Such a bridge would require a concrete send/receive call chain or message schema field evidence.
- Additional callback-binding caution: the Daily Mission resource string `IEventChannelRenewalDailyMission::onRecvAnniversaryReceiveRewards` has a code xref from VA `0x1401A5EA3`, but that call passes the string into generic diagnostic/error helper VA `0x1419D0120`. The helper checks global diagnostic state and emits an error/report path; this xref alone is **not** a script registration or callback-binding proof. Retain the UI resource/native class evidence, but do not promote the callback string to a confirmed runtime binding without finding its registration/dispatch site.
- No production Server source, opcode mapping, SQL/schema/migration, runtime configuration, or DB changed. No build or runtime test was performed.

### Next investigation

1. Trace the `FORWARDTO::PacketHandler::registerHandler` registration table and protobuf message handlers only to close whether any game-state bridge exists; do not treat its command IDs as game opcodes.
2. Search for the actual Daily Mission script/native binding registration independently of diagnostic string references; inspect vtable methods and the factory owner of constructor helper `0x1401A7D90`.
3. Continue alternate receive-path checks only where a concrete application-level dispatcher or bridge is identified.


## 2026-12-16 — Daily Mission native object construction chain narrowed

- Re-checked the exact R188607 .text disassembly and all direct code references to the Daily Mission native vftable address points and constructor helpers.
- VA 0x1401A7D90 is a five-byte tail-jump thunk to 0x1401A43E0; it is not an independently observed factory body.
- VA 0x1401A43E0 installs three Daily Mission-related vftable address points (0x141CDC9A0, 0x141CDC938, 0x141CDC8E0) at object offsets +0, +0x10, and +0x18, sets a pointer at +0x1B0, initializes nested members, and returns the supplied object. This is constructor evidence.
- VA 0x1401A38D0 is called directly at 0x1401A4EF4 from the larger routine 0x1401A4E80. The caller iterates a collection of integer values, passes each value as the second argument to 0x1401A38D0, then performs a virtual operation on the corresponding +0x30 child slot. The loop is bounded by 0xF0 bytes with 0x18-byte stride (16 entries). This is consistent with a parent object creating/initializing a fixed set of child controls/components; the integer is an input selector/ID, but its exact meaning is not established.
- The substantial routine 0x1401A38D0 resolves several script/UI resources and invokes generic script/control initialization helpers. Its resource references include Daily Mission keys and the GUI path 0x141CDC830. Together with the constructor/vftable evidence, this supports a native Daily Mission UI component and a child-control construction path.
- The observed direct code references still do not identify a global factory registration, prove the script callback string IEventChannelRenewalDailyMission::onRecvAnniversaryReceiveRewards is bound, or connect raw ACK756/1625 to this EventChannel component. The callback-string xref previously traced into diagnostic reporting remains non-binding evidence.
- Evidence classification: native component and constructor = Confirmed; parent child-control creation path = Strongly Supported; exact factory registry, callback registration, and ACK-to-component connection = Unknown.
- No production Server source, opcode mapping, SQL/schema/migration, runtime configuration, or DB changed. No build or runtime test was performed.

### Next investigation

1. Trace the owner/creator of the parent object used by 0x1401A4E80 and determine where its 16 child selector values originate.
2. Inspect the vftable methods for address points 0x141CDC9A0, 0x141CDC938, and 0x141CDC8E0 to identify lifecycle/event methods and any real callback binder.
3. Keep ACK756/1625 separate until a direct dispatcher-to-component callback chain is established.


## 2026-12-16 — Daily Mission vtable methods and child selector source traced

- Read the exact .rdata pointer arrays at the three constructor-installed address points from the R188607 PE image, rather than relying only on code xrefs.
- Address point 0x141CDC9A0 begins with constructor 0x1401A43E0 and includes method 0x1401A5A90; the rest of its slots are mostly shared/no-op or inherited implementations. Address point 0x141CDC938 includes 0x1401A4990, 0x1401A4AD0, 0x1401A4AF0, 0x1401A4E70, plus shared methods. Address point 0x141CDC8E0 contains the corresponding secondary-interface methods including 0x1401A5D60, 0x1401A5E60, 0x1401A5F10 and related inherited entries. The constructor installs these at object offsets +0, +0x10, and +0x18 respectively.
- The parent method 0x1401A4E80 obtains an integer vector by calling 0x1401ED7B0 with parent field +0x190 as input. It then iterates the returned vector while iterating child slots at parent +0x28 with 0x18-byte stride, invoking 0x1401A38D0 on each child slot with the corresponding vector integer as EDX. The loop is capped at 0xF0 bytes (16 slots) and also respects the returned vector length. Therefore the child selector values are data-derived from the parent +0x190 configuration/state through 0x1401ED7B0, not a fixed list of 16 hardcoded selector constants in this loop.
- The parent setup routine 0x1401A44F0 stores its R9D argument at object +0x148, initializes a related object via 0x1401A6120, and creates a child/collection object. This is consistent with the same component family but does not yet identify the global GUI factory or the upstream caller that supplies its arguments. Direct code calls to 0x1401A44F0 were not found; its address is present in the component vtable, so it is likely reached virtually.
- Method 0x1401A5E60 computes a count from a vector of 24-byte elements, then passes the callback-like string at 0x141CDC7C0 into generic helper 0x1419D0120. The method then branches into state/update work. This reinforces that the callback string is used in a diagnostic/report helper at this site; it is not proof of script callback registration.
- Method 0x1401A5A90 performs control/identifier validation against a global registry and handles named cases, but the examined body does not provide a script callback binder for onRecvAnniversaryReceiveRewards. Do not label this as a callback registration routine.
- Evidence classification: exact vtable layouts and child selector source = Confirmed; association of parent setup with the Daily Mission UI component = Strongly Supported; upstream factory registration, script callback binding, and raw ACK756/1625 delivery = Unknown.
- No production Server source, opcode mapping, SQL/schema/migration, runtime configuration, or DB changed. No build or runtime test was performed.

### Next investigation

1. Trace the virtual call path into parent setup 0x1401A44F0 and identify the upstream owner/factory that supplies the parent +0x190 selector source.
2. Inspect helper 0x1401ED7B0 and its backing data to decode what the returned selector integers represent; do not assume they are mission IDs until their data source is established.
3. Continue to keep ACK756/1625 separate until a direct network dispatcher-to-component callback chain is proven.


## 2026-12-16 — Selector helper implementation characterized

- Further disassembly of helper 0x1401ED7B0 shows it is not a simple hardcoded selector-array getter. It initializes an output collection, traverses a global ordered/tree-like registry, compares a registry node field at +0x1C against the 32-bit key passed in EDX, and builds/updates a result collection from matching registry entries. It also reads associated entry fields (including +0x20 and +0x30) while filtering/constructing the output.
- In the Daily Mission parent method 0x1401A4E80, EDX is loaded from parent +0x190 before calling 0x1401ED7B0; the output collection is then used to configure up to 16 child slots. This confirms the child selectors are dynamically derived from a registry query keyed by parent +0x190, but the semantic meaning of the key and registry entries remains unknown.
- The same helper 0x1401ED7B0 has additional callers at 0x1404032F8 and 0x1404047D1, showing it is shared infrastructure rather than a Daily Mission-specific parser or callback binder.
- Evidence classification: registry traversal/filtering behavior = Confirmed; interpretation as Daily Mission child-control configuration = Strongly Supported; business meaning of key/entries and relationship to network Event ACKs = Unknown.
- No production Server source, opcode mapping, SQL/schema/migration, runtime configuration, or DB changed. No build or runtime test was performed.

### Next investigation

1. Identify the global registry accessed by 0x1401ED7B0 and its node type/registration sites, then decode the selector key and entry fields from actual data.
2. Trace the upstream virtual lifecycle path into the Daily Mission parent setup, without conflating resource construction with network callback registration.
3. Keep ACK756/1625 separate until a direct network dispatcher-to-component callback chain is proven.


## 2026-12-16 — Daily Mission selector registry owner identified as CMissionMsgDispatcher

- Continued the R188607 Client reverse-engineering from the previously characterized helper VA `0x1401ED7B0`, following its global accessor and backing object rather than stopping at the generic tree traversal.
- The helper obtains its global object from accessor VA `0x141722140`. That accessor lazily initializes a singleton rooted at VA `0x142B648D0`; the singleton's vftable address point is VA `0x141F65028`.
- Parsed the Complete Object Locator immediately preceding that vftable (`0x141F65020`). Its TypeDescriptor resolves to the exact decorated RTTI name `.?AVCMissionMsgDispatcher@@`. Therefore the global object used by `0x1401ED7B0` is a `CMissionMsgDispatcher` instance, not an anonymous Daily Mission-only registry.
- The singleton constructor path includes VA `0x141721E00`, which installs the `CMissionMsgDispatcher` vftable and accesses the same singleton. A separate initializer at VA `0x141C56FD0` passes the singleton address to that constructor path. This supports the singleton ownership chain; it does not by itself establish which application feature registered every entry.
- Revisited the helper's actual lookup sequence:
  - It uses the caller's 32-bit selector as a filter against a field at offset `+0x1C` in a record returned through the dispatcher's nested ordered-map structure.
  - Before that comparison, it resolves a record using a key stored at offset `+0x20` in an outer tree node, then reads additional record state (including `+0x30`) to decide whether to add a selector to the output vector.
  - The Daily Mission parent at VA `0x1401A4E80` supplies its own field `+0x190` as this selector and uses the returned integers to configure child controls. Thus the parent queries a shared mission-message-dispatch registry; it does not read a fixed list of mission IDs from its own resource.
- Evidence classification:
  - `0x141722140` singleton -> `CMissionMsgDispatcher` RTTI/vftable: **Confirmed**.
  - `0x1401ED7B0` querying the dispatcher's nested ordered-map records and filtering on record `+0x1C`: **Confirmed**.
  - Daily Mission parent `+0x190` being the query selector used to derive child-control configuration: **Confirmed**.
  - Business meaning of the selector, outer map key, record fields, and whether the returned values are mission type IDs, message IDs, or UI registration keys: **Unknown**. Do not assign semantic names yet.
  - This still does not connect ACK756/1625 to the EventChannel Daily Mission script callback.
- No production Server source, opcode mapping, SQL/schema/migration, runtime configuration, or database changed. No build, runtime test, or Live Client test was performed.

### Next investigation

1. Trace the registration/insertion paths that populate the `CMissionMsgDispatcher` nested maps, including the meaning of record fields `+0x1C`, `+0x20`, and `+0x30`.
2. Trace where the Daily Mission parent field `+0x190` is initialized and identify the source of its selector key.
3. Use the resulting concrete registry evidence to decide whether this native UI component consumes mission message registrations or a more generic UI category; do not equate it with the Daily Event Mission network ACK family without a direct call chain.


## 2026-12-16 — Daily Mission parent selector resolved to script property MissionType

- Continued tracing the source of the selector passed by the EventChannel Renewal Daily Mission parent into `CMissionMsgDispatcher`.
- In the native Daily Mission component initialization routine around VA `0x1401A38D0`, the parent field `+0x190` is first initialized to `-1` at VA `0x1401A429F`.
- The same routine later reads a script/UI property using the exact key string `MissionType` at VA `0x141CDC778` (key reference at VA `0x141CDC778`; associated script key/value read helper calls at `0x1401A640B` and `0x1419503B0`). The resulting integer is stored directly into parent field `+0x190` at VA `0x1401A6418`.
- The parent method `0x1401A4E80` loads that exact field into EDX and passes it to `0x1401ED7B0`. The latter queries the `CMissionMsgDispatcher` registry and filters records on the mission-type field at record offset `+0x1C`.
- This closes the selector's source: the query key is the Daily Mission resource's configured **MissionType** value, not an arbitrary guessed ID and not a fixed list compiled into the parent. The returned integers are then used to initialize the corresponding child controls. Do not rename those returned integers as mission IDs or packet IDs until their record semantics are independently established.
- Evidence classification:
  - Parent `+0x190` is assigned from the script property `MissionType`: **Confirmed**.
  - The parent passes that value to the shared `CMissionMsgDispatcher` registry query: **Confirmed**.
  - Registry record `+0x1C` is the field compared against this MissionType value: **Confirmed**.
  - Meaning of registry record `+0x20`, `+0x30`, and the integers returned for child-control setup: **Unknown**.
  - Any link from this UI selector registry to raw ACK756/1625 or the Anniversary reward callback: **Unproven**.
- No production Server source, opcode mapping, SQL/schema/migration, runtime configuration, or database changed. No build or runtime test was performed.

### Next investigation

1. Trace the registration/insertion sites that populate `CMissionMsgDispatcher` records and decode the meaning of fields `+0x20` and `+0x30`.
2. Inspect the exact EventChannel Renewal Daily Mission resource data/configuration to determine the runtime MissionType value only if the serialized resource representation can be read without guessing.
3. Keep the native Daily Mission component and network ACK756/1625 routes separate until a direct dispatch/callback chain is found.


## 2026-12-16 — CMissionMsgDispatcher's native mission-data loading path separated from EventChannel networking

- Continued the R188607 Client analysis from the confirmed `CMissionMsgDispatcher` singleton and inspected its RTTI-backed virtual methods, constructor, and nearby loader/error strings.
- The binary embeds the following explicit native loader/resource identities in the same mission subsystem:
  - `CMissionMsgDispatcher::loadInfoFile`
  - `script/mission/EssenMissionInfo.txt`
  - `script/mission/EssenMissionConditionGroup.txt`
  - `script/mission/EssenMissionConditionGroupList.txt`
  - `script/mission/EssenMissionRewardInfo.txt`
  - `CMissionConditionInfoLoader::loadMissionInfo`
  - `CMissionConditionInfoLoader::loadConditionInfo`
- Code references to the `CMissionMsgDispatcher::loadInfoFile` diagnostic label occur in the singleton's loader/error handling region. This establishes that the dispatcher is part of the Client's general Essen mission metadata subsystem, with file-backed mission/condition/reward definitions. It is not a class that can be assumed to be exclusive to EventChannel Renewal Daily Mission.
- The RTTI-backed object at VA `0x142B648D0` is initialized by accessor `0x141722140`; constructor `0x141721E00` installs the vftable address point `0x141F65028`, initializes several collections/subobjects, and invokes its subordinate initialization path. The vtable includes mission-subsystem methods, while the resource/error strings identify the data-loading role.
- The virtual method at VA `0x141729ED0` accepts a tagged data block whose leading 32-bit tag must equal `0x0B`; it then parses a vector of 24-byte records and dispatches on a per-record tag/value through helper `0x14172A370`. The latter validates/dispatches a bounded code range (1–25) into a small number of branches, including a path that checks application singleton state and calls a virtual method on a nested object. This is evidence of typed mission-data/message registration processing, but the exact meaning of the record tags and nested callback is not yet established.
- The constructor and loader evidence clarifies the scope of the earlier selector discovery:
  - Daily Mission UI resource property `MissionType` is definitely the key passed into `CMissionMsgDispatcher`'s shared registry query.
  - The queried registry belongs to the general mission dispatcher, which also loads Essen mission/condition/reward metadata.
  - This makes a shared mission-metadata/message-dispatch role more plausible than an EventChannel-exclusive registry, but does **not** prove the Daily Mission Renewal UI and the Essen mission loader share the same business records in every runtime mode.
- Evidence classification:
  - `CMissionMsgDispatcher` owns the singleton and has explicit Essen mission metadata loaders/resources: **Confirmed**.
  - Its tagged type-11 virtual path parses fixed-stride records and performs typed dispatch: **Confirmed**.
  - Interpretation of those records as registrations for a particular Daily Mission UI callback or as network ACK dispatch entries: **Unknown**.
  - A direct connection from raw ACK756/1625 to `IEventChannelRenewalDailyMission::onRecvAnniversaryReceiveRewards`: **Still unproven**.
- No Production Server source, opcode mapping, SQL/schema/migration, runtime configuration, or database changed. No build or runtime test was performed.

### Next investigation

1. Trace the caller/loader that supplies tagged type-11 blocks to `CMissionMsgDispatcher` and identify their source files/data structures.
2. Identify the exact field semantics in the 24-byte records and the typed dispatch codes without assigning business names from numeric values alone.
3. Independently trace the EventChannel Renewal Daily Mission factory/script binding and ACK756/1625 route; do not infer the network callback from the shared mission subsystem's existence.
4. After closing that separation, continue the other Event ACK families only through concrete receive interfaces and parser/callback evidence.


## 2026-12-16 — CMissionMsgDispatcher type-11 virtual slot and typed-record dispatch narrowed

- Re-generated the R188607 .text disassembly from the supplied executable and rechecked the dispatcher's RTTI-backed vftable at VA 0x141F65028.
- The vftable entry at byte offset +0x68 is VA 0x141729ED0; the preceding entry at +0x60 is VA 0x141729EC0. The constructor at 0x141721E00 installs this vftable. This pins the previously observed tagged type-11 parser to a concrete virtual interface slot, rather than an unrelated free-standing helper.
- Method 0x141729ED0 rejects input unless the first DWORD is 0x0B, reads the next DWORD as a selector passed to 0x14172A370, and iterates a vector whose element stride is 24 bytes. For each record, it examines the leading DWORD and uses additional DWORDs from the record when constructing its output list. Visible branches explicitly distinguish leading values 0x64 (100), 0x2BC (700), and 0xC8 (200); this is a structural observation only, not a semantic naming of those values.
- Helper 0x14172A370 traverses an ordered tree rooted through the dispatcher object's subobject at +0x18, compares the requested selector against a node field at +0x1C, reads a value at +0x20, and dispatches that value through a bounded 1–25 jump table. One branch consults application singleton state and, after several guarded lookups, invokes a nested object's virtual slot +0x18. The exact business meaning of the code values and nested call remains unknown.
- The vftable's nearby .rdata also contains the exact script/mission/EssenMissionInfo.txt path and CMissionMsgDispatcher::loadInfoFile diagnostic label, consistent with the already-established general Essen mission metadata scope. This still does not identify the caller that supplies a type-11 block or prove that the nested callback is the EventChannel Renewal Daily Mission reward callback.
- Evidence classification:
  - Type-11 parser is a CMissionMsgDispatcher virtual method at vftable slot +0x68: **Confirmed**.
  - Type-11 input contains a 24-byte-stride record vector and performs typed dispatch based on record fields: **Confirmed**.
  - Semantic labels for record values 100/200/700, dispatch codes 1–25, and the nested virtual callback: **Unknown**.
  - Source/loader call site supplying type-11 blocks and any network ACK756/1625 connection: **Unknown / unproven**.
- No production Server source, opcode mapping, SQL/schema/migration, runtime configuration, or database changed. No build, runtime test, or Live Client test was performed.

### Next investigation

1. Trace the call sites that invoke vtable slot +0x68 on CMissionMsgDispatcher instances and identify the tagged block producer.
2. Decode the 24-byte record fields and the 1–25 dispatch table by following each branch to its concrete state/object effect; do not infer names from numeric constants.
3. Continue independent tracing of the EventChannel Daily Mission factory/script callback and ACK756/1625 receive route.

## 2026-12-16 — Correction: CMissionMsgDispatcher type-11 vtable offset and record stride

- Revalidated the vftable directly from the executable's .rdata bytes at address point VA 0x141F65028. The entry at address point +0x58 is VA 0x141729EC0 (a short tag-check/thunk), and the entry at address point +0x60 is VA 0x141729ED0 (the full vector-processing method). The previous note that identified +0x68 as the type-11 method was an address-point indexing error; +0x68 actually points to a generic stub at VA 0x140029BC0. Treat +0x60 as the confirmed slot for 0x141729ED0.
- Corrected the source-record stride. Method 0x141729ED0 computes the input element count using the end-minus-begin byte length and the multiply/shift sequence for division by 20, and advances the source pointer by 0x14 bytes per iteration. Therefore the input records are **20 bytes**, not 24 bytes as previously documented. The 24-byte claim is superseded and must not be used in any parser design.
- Per 20-byte record, the visible code reads the leading DWORD at +0x00, a repeat/count DWORD at +0x08, and a value DWORD at +0x0C. The DWORD at +0x04 and trailing DWORD at +0x10 are not yet assigned semantics. The parser builds an intermediate vector of 8-byte pairs. Visible leading tags are transformed as follows: 100 -> 100; 700 -> 700; 200 -> 300; 500 -> 400; 400 -> 200. The count/value fields are used to repeat/populate the intermediate pairs. These are structural transformations only; do not label the tags as mission IDs or reward types.
- After building the intermediate vector, the method applies the result of the CMissionMsgDispatcher tree lookup (bounded codes 1–25) through a second switch. Observed mappings are: code 1 -> 13; 2 -> fallback 17; 3 -> 28; 4–6 -> 33; 7–9 -> 73; 10–13 -> 76; 14–16 -> 95; 17–23 -> fallback 17; 24 -> 183; 25 -> 221. It then passes the intermediate vector and mapped value to helper 0x140D67B80. These numeric values remain unnamed because their business meaning is not established.
- The helper 0x14172A370 searches the dispatcher's tree rooted at object +0x18, compares the selector against node +0x1C, reads the node's code at +0x20, and uses that code in its own small switch. Only codes 1 and 3–6 take the branch that consults the application singleton and may call a nested object's virtual +0x18; code 2 and codes 7–25 return zero in the inspected implementation. The nested callback's business role remains unknown.
- Additional cross-check: method 0x141726C30 iterates another dispatcher-owned ordered collection at object +0x70, copies two DWORD fields from each node into a 8-byte local record, and calls 0x1417256E0; after the loop it reports through diagnostic helper 0x1419D0120 and string VA 0x141F658D8. This is a separate observed dispatcher path and is not proof that it supplies the type-11 payload.
- Evidence classification:
  - Full type-11 method address and vtable slot +0x60: **Confirmed**.
  - Input record stride of 20 bytes and visible field accesses at +0x00, +0x08, +0x0C: **Confirmed**.
  - Previous 24-byte stride and +0x68 slot: **Superseded / incorrect**.
  - Numeric tag transformations and dispatch-code mapping above: **Confirmed as code behavior; business semantics Unknown**.
  - Producer/caller of type-11 blocks and direct relation to EventChannel Renewal Daily Mission or ACK756/1625: **Still Unknown / unproven**.
- No production Server source, opcode mapping, SQL/schema/migration, runtime configuration, or database changed. No build, runtime test, or Live Client test was performed.

### Next investigation

1. Trace the actual caller of CMissionMsgDispatcher vtable slot +0x60 and the producer of the tagged type-11 block; avoid treating the separate 0x141726C30 diagnostic/collection path as that caller.
2. Trace the origin and semantics of the tree node fields +0x1C and +0x20, then follow the nested virtual call only as far as its concrete implementation permits.
3. Continue the independent EventChannel Renewal Daily Mission factory/script-binding and ACK756/1625 route investigation.

## 2026-12-16 — Clarification to the type-11 selector-code branch map

- A final branch-table cross-check clarifies the helper 0x14172A370 behavior recorded immediately above. Selector code 1 and codes 3–6 take the short branch at 0x14172A3EA (application accessor 0x140089930 followed by 0x141813360). Code 2 takes the zero-return branch at 0x14172A44F. Codes 7–25 take the guarded branch at 0x14172A3FF; that branch checks application state and nested pointers and may invoke the nested object's virtual slot +0x18. If its guards fail, it returns zero; if the call path succeeds, it returns the original selector code.
- This corrects the preceding sentence that had attributed the guarded nested-object branch to codes 1 and 3–6. The accurate distinction is: 1 and 3–6 -> short accessor/helper path; 2 -> zero; 7–25 -> guarded nested-object path. No business meaning is assigned to any code.

## 2026-12-16 — Type-11 record field-use correction from fresh R188607 disassembly

- Re-materialized the exact Library Client artifact `trgame_unpacked(1).exe` (50,590,720 bytes) and regenerated the complete `.text` disassembly with `llvm-objdump`. The binary SHA-256 matches the previously audited artifact: `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`.
- Re-read the full body of `CMissionMsgDispatcher` method VA `0x141729ED0`, including every branch over the 20-byte-stride source vector. The earlier summary that called source DWORD `+0x0C` the visible value field is not supported by this method's actual loads and is superseded below.
- Per iteration, the method loads a 16-byte window from the current record base and advances the record pointer by `0x14` (20) bytes. The visible code reads the tag at `+0x00`; it does **not** visibly load the DWORD at `+0x0C` or the trailing DWORD at `+0x10` in this parser path. Do not assign semantics to either field from this method.
- The value/count use is tag-dependent:
  - For leading tag `100`, DWORD `+0x08` is tested as a positive repeat count; DWORD `+0x04` is paired with the normalized tag `100`, and that pair is appended once per repeat.
  - For leading tag `700`, the pair uses normalized tag `700` and DWORD `+0x08` as its paired value.
  - For leading tags `200`, `500`, and `400`, the normalized tags are respectively `300`, `400`, and `200`; the paired value is read from DWORD `+0x08` for the first two, and from DWORD `+0x04` for tag `400`.
  - The intermediate vector therefore contains 8-byte pairs, but the second DWORD is not a single uniform source offset across all tag variants. Preserve this conditional distinction; do not flatten it into a generic `count/value` record model.
- The 20-byte stride remains confirmed. The source DWORDs at `+0x0C` and `+0x10` remain unassigned/unused in the inspected method. This does not prove that other consumers never use them.
- The selector lookup and downstream mapped values remain as previously documented; no business semantics are assigned to the numeric tags or outputs.
- Investigation boundary: this pass did not identify a proven external caller of vtable slot `+0x60`, nor the producer of its type-11 block. It also did not connect the type-11 path to EventChannel Renewal Daily Mission or ACK756/1625.
- No Production Server source, opcode mapping, SQL/schema/migration, runtime configuration, or DB changed. No build, runtime test, or Live Client test was performed.

### Next investigation

1. Continue tracing the producer/caller of the tagged type-11 block, keeping the distinct per-tag field use above intact.
2. Continue the independent EventChannel Renewal Daily Mission UI/factory and ACK756/1625 receiver investigation.
3. Only after a direct receive-to-component chain is established, proceed to the remaining EventChannel ACK families.


## 2026-12-16 — Type-11 virtual-dispatch caller candidate

- A focused scan of the fresh full .text disassembly found an indirect-call site at VA 0x141B98C4F: the caller loads the object vptr from [RBX], prepares two local 16-byte records as RDX and R8, then invokes virtual slot +0x60 via call [RAX+0x60].
- This call is inside helper VA 0x141B982A0, reached from multiple typed-value conversion helpers. The same helper contains adjacent dispatch paths for virtual slots +0x68 and +0x70, supporting the interpretation that it is a generic typed-record conversion/dispatch layer.
- The call-site argument shape is compatible with the already identified CMissionMsgDispatcher slot +0x60 method (RDX points to a 16-byte tag/selector descriptor; R8 points to a 16-byte record window). This is a Strongly Supported candidate call path, not yet a confirmed call to CMissionMsgDispatcher: the dynamic vtable value of RBX at this site has not been proven to be dispatcher vtable 0x141F65028, and the originating caller/context remains to be traced.
- The call site narrows the search to the generic typed-value conversion path. It does not yet identify the source file/loader instance producing the mission Type-11 vector, nor prove that the Type-11 payload originates from EssenMissionInfo.txt or is used by EventChannel Renewal Daily Mission.
- No change to the previously corrected 20-byte record stride or tag-dependent field use. No business semantics assigned.
- No Production Server source, opcode mapping, SQL/schema/migration, runtime configuration, or DB changed. No build, runtime test, or Live Client test was performed.

### Next investigation

1. Trace the object passed as RBX to helper 0x141B982A0 and establish whether its runtime vtable can be CMissionMsgDispatcher at the +0x60 call.
2. Trace the upstream caller/context and the producer of the tagged 20-byte vector.
3. Keep this generic metadata path separate from the EventChannel Renewal Daily Mission/ACK756 investigation until a direct chain is found.


## 2026-12-16 — Re-trace of the 0x141B98C4F virtual +0x60 candidate

- Regenerated the complete .text disassembly from the exact supplied Client binary (SHA-256 unchanged: 9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4).
- Re-opened the complete routine containing VA 0x141B98C4F. The indirect call is real: it loads a vptr from the object passed in R8/RBX and invokes slot +0x60; RDX and R8 at that call are pointers to two local 16-byte descriptors.
- The call is inside routine VA 0x141B989F0, which first reads a type discriminator at descriptor offset +0x08 and branches through a type-dispatch table. The +0x60 call is one branch of this generic typed-object conversion routine; adjacent branches invoke slots +0x68 and +0x70. This establishes a generic interface conversion/dispatch context, not a mission-specific call by itself.
- Traced the direct caller to VA 0x141B39D2B in routine VA 0x141B39CE0. That caller prepares a descriptor from fields of its own object, passes its subobject at +0x38 as the conversion destination, and passes the incoming source object through R8. The source object's dynamic vptr at the +0x60 call remains unresolved.
- The static CMissionMsgDispatcher vtable address point 0x141F65028 still has 0x141729ED0 at slot +0x60, but no evidence yet proves that the source object at 0x141B98C4F has this vtable or derives from that dispatcher. The call site therefore remains a candidate interface match only.
- Important boundary: this trace does not prove that the call processes the 20-byte Type-11 vector. It narrows the candidate to a generic typed-object conversion path and identifies the immediate caller, but does not establish the runtime type, the tagged-block producer, the EssenMissionInfo loader, or any EventChannel/network ACK relationship.
- Evidence classification: indirect slot +0x60 call and its generic typed-conversion context **Confirmed**; immediate caller 0x141B39D2B **Confirmed**; runtime source vtable == CMissionMsgDispatcher **Unknown**; Type-11 producer/20-byte block connection **Unknown**; EventChannel Renewal Daily Mission or ACK756/1625 connection **Unproven**.
- No Production Server source, opcode mapping, SQL/schema/migration, runtime configuration, or DB changed. No build, runtime test, or Live Client test was performed.

### Next investigation

1. Trace the incoming source object to routine 0x141B39CE0 and identify its concrete constructor/vtable lineage.
2. Determine which descriptor discriminator selects the +0x60 branch and whether that branch can receive the CMissionMsgDispatcher object type.
3. Continue independently tracing the EventChannel Renewal Daily Mission factory/script callback and ACK756/1625 receiver; do not merge the two paths without a direct chain.


## 2026-12-16 — RTTI classification of the +0x60 conversion candidate

- Continued the previous re-trace by mapping the RTTI Complete Object Locator pointers adjacent to the relevant function-pointer region in .rdata. The referenced TypeDescriptors decode to exact decorated names:
  - .?AVDataPiece@converter@util@protobuf@google@@
  - .?AVDefaultValueObjectWriter@converter@util@protobuf@google@@
  - .?AVNode@DefaultValueObjectWriter@converter@util@protobuf@google@@
- The immediate caller routine VA 0x141B39CE0 and neighboring methods lie in this Google Protobuf util::converter RTTI/vtable region. This is strong evidence that the observed +0x60 indirect call is part of a generic Protobuf object-writer/data conversion path, not a mission-specific registration call by itself.
- The prior candidate at 0x141B98C4F must therefore be downgraded as evidence for the Type-11 CMissionMsgDispatcher path. The call itself and the generic conversion context are Confirmed; the source object's exact dynamic vtable at runtime remains unobserved. There is no proven connection to CMissionMsgDispatcher, its 20-byte Type-11 vector, EssenMissionInfo.txt, EventChannel Renewal Daily Mission, or ACK756/1625.
- This does not disprove that Protobuf may be used somewhere in a mission metadata loading pipeline; it only means this call site is not sufficient to establish that relationship. Keep the Type-11 producer/caller search open and do not use this call site as its confirmed caller.
- Evidence classification: nearby RTTI identifies Google Protobuf converter types Confirmed; the +0x60 call belongs to a generic conversion/interface dispatch region Strongly Supported; this is the CMissionMsgDispatcher Type-11 caller Not established / likely unrelated; EventChannel networking relationship Unproven.
- No Production Server source, opcode mapping, SQL/schema/migration, runtime configuration, or DB changed. No build, runtime test, or Live Client test was performed.

### Next investigation

1. Resume the Type-11 producer search from the CMissionMsgDispatcher constructor/loader and typed metadata input, excluding the Google Protobuf converter call site unless a direct object/type chain later proves it relevant.
2. Independently trace the EventChannel Renewal Daily Mission factory/script binding and ACK756/1625 receive route.
3. Once a direct EventChannel component/receiver chain is established or the path is demonstrably exhausted, continue Schedule Reward, Event Point, and Team Lucky Bag receive-side audits.


## 2026-12-16 — Anniversary Receive Reward ACK771 receive path

- Correctly indexed the main CNetClientManager::dispatchPacket relative jump table: the switch subtracts 2 from the 16-bit opcode before indexing table base image RVA 0x6E5B88. Therefore ACK771 uses table index 769 and enters case label VA 0x1406DAFA1. This corrects the earlier exploratory table lookup that used the raw opcode as the index.
- ACK771 is a typed case in this main receive dispatcher. Its case calls parser VA 0x14078BB10 with the input packet reader and listener context; it does not go to the Unknown.protocol fallback.
- Parser 0x14078BB10 reads a leading byte. If it is zero, it additionally reads two 32-bit values, another byte, a 32-bit repeat count, and that many 32-bit values. For each repeated value it constructs a 20-byte record with observed fields: DWORD +0x00 = 100; DWORD +0x04 = repeated value; DWORD +0x08 = 1; QWORD +0x0C = 0x7FFFFFFF. It later reads another 32-bit value and conditionally copies a block of fields from the listener/context object before dispatch. If the leading byte is nonzero, the parser takes a shorter path. Do not assign business semantics to these fields yet.
- At the end of this parser, it invokes the listener object's virtual slot at byte offset 0x1118 (slot index 547), passing the leading byte as EDX and the resulting vector-like range as R8. In the RTTI-backed primary CTRNetEventHandler vftable at VA 0x141F51F08, slot 547 resolves to wrapper VA 0x1415DE500. Thus ACK771 -> parser 0x14078BB10 -> CTRNetEventHandler slot547/wrapper 0x1415DE500 is Confirmed.
- Wrapper 0x1415DE500 receives the same status/vector-shaped arguments and iterates the records at 20-byte stride while notifying several global observer/manager interfaces. The exact subscriber registration and the final component invoked from those observer lists remain unresolved.
- Separately, native Daily Mission interface IEventChannelRenewalDailyMission has an RTTI-backed secondary vtable address point at VA 0x141CDC8E0. Its slot +0x18 points to method VA 0x1401A5E60 (the method identified by callback string IEventChannelRenewalDailyMission::onRecvAnniversaryReceiveRewards). That method also receives a status value in EDX and a vector-like range in R8, calculates its element count using 20-byte stride, and calls a generic reporting/helper path. The method signature/stride is structurally compatible with the ACK771 wrapper arguments.
- Evidence boundary: ACK771 receive/parser/wrapper route **Confirmed**; Daily Mission callback's 20-byte vector/status signature **Confirmed**; ACK771 wrapper -> this exact IEventChannelRenewalDailyMission method **Strongly Supported by signature/stride and event naming, but direct subscriber call/registration is not yet proven**. Do not yet state that ACK771 definitively drives this UI callback.
- The opcode CSV lists ANNIVERSARY_RECEIVE_REWARD_REQ=1033 and ANNIVERSARY_RECEIVE_REWARD_ACK=771; 1033 is an outbound request and should not be expected as an incoming typed case. CSV Wire=b1 is not the complete parser schema; the disassembly shows additional reads on the zero-status path.
- The parser-generated 20-byte records resemble the 20-byte tag/value records previously observed in the Type-11 method (tag 100, value at +4, count at +8), but that structural resemblance alone does not connect ACK771 to CMissionMsgDispatcher or its Type-11 loader.
- No Production Server source, opcode mapping, SQL/schema/migration, runtime configuration, or DB changed. No build, runtime test, or Live Client test was performed.

### Next investigation

1. Trace the observer-list registrations used by wrapper 0x1415DE500 and prove or disprove whether an IEventChannelRenewalDailyMission subobject is registered as a subscriber.
2. Trace the outbound ANNIVERSARY_RECEIVE_REWARD_REQ=1033 sender and its caller/UI context, then compare the request fields with ACK771 parser behavior.
3. Keep Type-11 CMissionMsgDispatcher metadata and ACK771's structurally similar 20-byte records separate unless a direct caller/data path is demonstrated.


## 2026-12-16 — ACK771 fan-out wrapper and Daily Mission callback separation

- Re-inspected the full ACK771 wrapper VA 0x1415DE500. It walks the input vector using 20-byte records and fans each record/status pair into multiple independently stored observer/interface slots:
  - global interface pointer slot VA 0x142AE03C8, virtual slot +0x38;
  - global interface pointer slot VA 0x142AE03D0, virtual slot +0x10;
  - TLS-backed/singleton accessor VA 0x1403113F0, returned object's virtual slot +0x28;
  - after the record loop, another global manager obtained via VA 0x14018DF50, with a nested object at +0x08 and virtual slot +0x40, plus another nested object at +0x10 and virtual slot +0x18;
  - the wrapper also calls the +0x30 virtual slot on a global interface at VA 0x142AE03E0.
- The wrapper's final path performs a keyed lookup through manager VA 0x14018DF50 and helper VA 0x1405D21D0 using the ACK status and a thread-local value, then consults another global object from VA 0x14003B050. This is a generic observer/registry routing path; the exact runtime subscriber objects and their class identities are not statically established by this trace.
- The three global interface slots at 0x142AE03C8/0x142AE03D0/0x142AE03E0 are initialized/cleared by common manager setup and contain dynamically assigned pointers. Their initializers do not statically install the Daily Mission interface address point. No static relocation/reference to the Daily Mission callback method was found outside its own interface vtable entry at VA 0x141CDC8F8.
- Re-inspected Daily Mission callback VA 0x1401A5E60: it receives a status DWORD and vector range, computes the record count using 20-byte stride, calls generic helper 0x1419D0120 with strings at 0x141CDC6F8 and 0x141CDC7C0, and on status==0 executes additional state/UI update calls using its parent object fields +0x148, +0x14C and +0x17C. This confirms the callback is a real Daily Mission component method, but does not prove it is registered in the ACK771 wrapper's observer registry.
- The Daily Mission constructor VA 0x1401A43E0 installs the three interface vtable address points 0x141CDC9A0, 0x141CDC938 and 0x141CDC8E0 at object offsets +0, +0x10 and +0x18. Its only direct code xref remains the adjustment thunk at 0x1401A7D90 (which subtracts 0x10 from RCX then tail-jumps to the constructor); the upstream factory/registration that invokes this thunk is still unresolved.
- Evidence classification: ACK771 wrapper's 20-byte record fan-out into multiple observer interfaces **Confirmed**; Daily Mission callback implementation and 20-byte stride **Confirmed**; existence of a generic keyed observer/registry path **Confirmed**; identity of any ACK771 observer as IEventChannelRenewalDailyMission **Unknown**; direct ACK771 -> Daily Mission callback chain **Not yet proven**.
- Important caution: matching 20-byte stride and status argument are not sufficient to merge two interfaces. Do not implement a direct ACK771-to-DailyMission call or server behavior on this basis.
- No Production Server source, opcode mapping, SQL/schema/migration, runtime configuration, or DB changed. No build, runtime test, or Live Client test was performed.

### Next investigation

1. Identify concrete classes and registration sites that populate global observer slots 0x142AE03C8/0x142AE03D0/0x142AE03E0 and the keyed registry owned by 0x14018DF50; compare their vtables against the Daily Mission interface only after class identity is established.
2. Trace the Daily Mission constructor thunk 0x1401A7D90 into its runtime factory/registration path.
3. Trace outbound ANNIVERSARY_RECEIVE_REWARD_REQ=1033 sender/caller independently; do not infer it is the request corresponding to this Renewal UI callback solely from the shared Anniversary label.


## 2026-12-16 — Daily Mission GetBtn outbound request 1033 identified

- Re-traced the only serializer body that writes opcode 0x0409 (decimal 1033) in the R188607 Client. Builder VA 0x14070BB30 writes the 16-bit opcode 1033, then two 32-bit caller-supplied values (EDX and R9D), then one caller-supplied byte (R8B), and submits the packet through the normal send path at 0x1406E8F90. This is a confirmed application-body layout for this builder; the business meaning of the three values remains unknown.
- Found a direct call to this builder inside the native EventChannel Renewal Daily Mission code region: VA 0x1401A5C09, within routine VA 0x1401A5A90. The caller first compares the UI action string against the exact resource string "GetBtn" (VA 0x141CD0B44), and only on that matching action invokes builder 0x14070BB30. It supplies EDX from the component object's +0x160 field, R9D from +0x164, and R8B=0xFF. The action key is also present in the Renewal Daily Mission UI resource. This establishes that the Renewal Daily Mission GetBtn UI action sends ANNIVERSARY_RECEIVE_REWARD_REQ opcode 1033; it is no longer merely an inference from the shared Anniversary name.
- The request builder is shared by other callers in unrelated code regions, so the opcode alone does not identify a single UI. The callsite at 0x1401A5C09 is the concrete Daily Mission ownership evidence. The two integer fields and byte flag are still semantically unnamed; do not label them as mission ID, reward ID, or selection without additional evidence.
- Revisited the ACK771 wrapper/registry question. Daily Mission constructor 0x1401A43E0 calls TLS-backed manager accessor 0x14018DF50 at 0x1401A4631, then stores the address this+0x08 into the returned manager's +0x10 field. ACK771 wrapper 0x1415DE500 later obtains the same manager through 0x14018DF50 and invokes virtual slot +0x18 on the object stored at manager+0x10. This is a concrete constructor-to-registry-slot correspondence and strengthens the hypothesis that the Daily Mission object participates in this ACK771 fan-out path. However, the exact dynamic vptr/interface represented by this+0x08 at runtime has not been established, so the final virtual target is not yet proven to be Daily Mission callback 0x1401A5E60. Keep the direct ACK771 -> Daily Mission callback classification **Strongly Supported, not Confirmed** until that interface identity is resolved.
- This does not connect the unrelated CMissionMsgDispatcher Type-11 metadata parser to ACK771. Keep those investigations separate.
- Evidence classification: 1033 builder opcode/body widths and send path **Confirmed**; Daily Mission GetBtn -> request 1033 callsite **Confirmed**; meanings of the two Int32 fields and trailing byte **Unknown**; Daily Mission constructor registration into manager+0x10 **Confirmed**; ACK771 wrapper virtual dispatch through that same manager+0x10 slot **Confirmed**; runtime identity of the stored this+0x08 interface and exact call to 0x1401A5E60 **Strongly Supported / not yet proven**.
- No Production Server source, opcode mapping, SQL/schema/migration, runtime configuration, or DB changed. No build, runtime test, or Live Client test was performed.

### Next investigation

1. Resolve the interface/vptr at Daily Mission object offset +0x08 and determine whether manager+0x10's ACK771 virtual slot +0x18 lands on the Daily Mission reward callback or another subobject method.
2. Trace request 1033's two integer fields and byte flag back to their UI/model initialization without assigning semantics prematurely.
3. Continue the remaining Event ACK receive families (Schedule Reward, Event Points, Team Lucky Bag) after closing or bounding this direct Renewal Daily Mission ACK path.


## 2026-12-16 — Request 1033 payload values tied to Daily Mission UI properties

- Followed the Daily Mission component's property initialization routine VA 0x1401A6380. It reads the exact UI/script properties "ObjectNum" (key VA 0x141CDBDD8) and "ActionNum" (key VA 0x141CDBDE8), then stores the returned Int32 values into component fields +0x160 and +0x164 respectively (stores at 0x1401A643D and 0x1401A6462).
- The GetBtn request call at 0x1401A5C09 reads those same component fields into EDX and R9D, and passes byte 0xFF in R8B to builder 0x14070BB30. Therefore the confirmed request 1033 application body is: Int32 ObjectNum, Int32 ActionNum, UInt8 0xFF for this Daily Mission GetBtn path. The first two field semantics are grounded in the actual resource property names; the trailing byte remains an unnamed constant/flag.
- Nearby property initialization also loads "ActionItem" into a separate component field +0x168, but the observed GetBtn request call does not pass that field. Do not substitute ActionItem for either request integer.
- Evidence classification: ObjectNum -> field +0x160 and ActionNum -> field +0x164 **Confirmed**; GetBtn sends those fields in request 1033 **Confirmed**; meaning of trailing 0xFF **Unknown**; ActionItem field +0x168 is separate from the observed request args **Confirmed**.


## 2026-12-16 — Correction: ACK771 manager slot stores address of Daily Mission +0x08 field, not a proven interface subobject

- Re-examined the Daily Mission constructor chain and ACK771 wrapper at instruction level. Constructor VA 0x1401A41B0 calls common base initializer VA 0x1419D1C50 with RCX=this. That initializer writes a base vptr at object+0x00 and explicitly zeroes the DWORD at object+0x08. The derived initialization then installs additional vptr address points at object+0x10 and object+0x18.
- Constructor VA 0x1401A43E0 later calls manager accessor 0x14018DF50 and stores the ADDRESS this+0x08 into manager+0x10. It does not store the object's +0x18 interface pointer. Therefore the earlier shorthand that this registration was itself a proven Daily Mission interface-subobject registration was too strong.
- ACK771 wrapper VA 0x1415DE500 obtains manager+0x10, treats the stored address as an object/interface pointer, loads a qword from that address as a vptr, and dispatches virtual slot +0x18. Since the base initializer sets object+0x08 to zero, this field must be populated/overlaid by another initialization or runtime step before this wrapper path is safely invoked. That population path has not yet been identified.
- Updated evidence boundary: same manager accessor and same manager field are **Confirmed**; Daily Mission constructor stores address of its +0x08 field there **Confirmed**; ACK771 wrapper dereferences that stored address and calls virtual +0x18 **Confirmed**; field's runtime contents/vptr and final method identity **Unknown**; ACK771 -> Daily Mission method 0x1401A5E60 **Not proven**. The prior Strongly Supported label should be withdrawn until the field population and runtime vptr are traced.
- This correction does not affect the independently confirmed Daily Mission GetBtn -> request 1033 path and its ObjectNum/ActionNum/0xFF application body.
- No Production Server source, opcode mapping, SQL/schema/migration, runtime configuration, or DB changed. No build, runtime test, or Live Client test was performed.

### Next investigation

1. Find all writes/initializers that populate the qword at Daily Mission object+0x08 after the base constructor zeroes it; determine whether this is a callback interface pointer or another registration token.
2. Trace the actual dynamic vptr reached by ACK771 manager+0x10 slot +0x18; only then classify the callback recipient.
3. Continue independent receive-side investigation of Schedule Reward, Event Point and Team Lucky Bag ACK families.


## 2026-12-16 — Further correction: base initializer writes a 32-bit registry key at object+0x08

- A direct re-read of initializer 0x1419D1C50 shows the earlier wording "explicitly zeroes the DWORD at object+0x08" described only its first initialization instruction, not its final state. The initializer first writes zero at +0x08, then obtains a 32-bit value from a thread/global registry path and stores that value back to +0x08 at 0x1419D1CD0. Therefore object+0x08 is not left zero after this initializer; it holds a 32-bit value.
- The initializer then calls 0x1419D2370 with the global manager/registry, the address of the 32-bit value, and the object pointer. That helper uses the value (masked to 15 bits) as an index and stores the object pointer into a registry array. This establishes object+0x08 as a registry/index key in this base-initializer path, not a proven interface vptr.
- Separately, constructor path 0x1401A43E0 calls manager accessor 0x14018DF50 and stores address this+0x08 into manager+0x10. ACK771 wrapper 0x1415DE500 later loads the pointer from manager+0x10, reads a qword at that address as though it were a vptr, and calls slot +0x18. The static traces now show a mismatch between the base initializer's 32-bit key interpretation and the ACK771 wrapper's apparent interface-pointer use. Do not resolve this mismatch by assuming the field is zero or assuming it is a valid vptr.
- Important unresolved possibilities include distinct construction/initialization paths, an overlay/subobject interpretation, or a later overwrite of the key field. No writer that transforms this field into a valid interface pointer has yet been proven. The runtime identity of the ACK771 recipient remains **Unknown / not proven**.
- This correction supersedes the previous note's claim that the base initializer leaves +0x08 zero. The direct ACK771 -> Daily Mission callback chain remains unproven.
- No production source, opcode mapping, SQL/schema/migration, runtime configuration, or DB changed. No build/runtime test performed.

### 2026-12-16 — Larger Event receive-path pass: constructor paths and point-family separation

- Corrected ACK771 object reasoning: common initializer 0x1419D1C50 writes a registry key at +0x08, but it is called by constructor path 0x1401A41B0. A direct caller is 0x14015302E. Manager registration of address this+0x08 is in separate constructor-like path 0x1401A43E0, which installs matching Daily Mission vtables but does not directly call the common initializer. A thunk at 0x1401A7D90 adjusts RCX by -0x10 and jumps to 0x1401A43E0. Same object/initialization identity is not proven; previous key-vs-vptr contradiction must remain unresolved rather than asserting same field lifecycle.
- ACK771 wrapper 0x1415DE500 still reads manager+0x10 and dispatches virtual slot +0x18; target runtime value and final recipient identity remain unknown. Daily Mission callback 0x1401A5E60 remains not proven as recipient.
- Found a separate point-related callback path: routine 0x141639D40 references diagnostic string OnRecv_POINT_GATHERING_ADD_POINT_BY_POTION_ACK(%d) (VA 0x141CE3530). This is Point Gathering/potion context and is not proof of EventChannel Renewal user-point ACK1277/450/2036 handling. Keep these families distinct.
- Existing main-dispatcher finding remains: ACK1330/1743, 756/1625 and 771 have typed cases; Schedule Reward ACK1007/927, EventChannel User Point ACK1277/450/2036, and Team Lucky Bag ACK1237/748 hit Unknown.protocol fallback in the inspected CNetClientManager dispatcher. This is scoped to that dispatcher only; no global unsupported conclusion.
- No Production handler, opcode mapping, SQL/schema/migration, runtime configuration, or DB changes. No build or live-client verification performed.

### Clarification — Daily Mission vtable slot 0 method and ACK771 target

- Raw vtable data confirms 0x141CDC9A0[0] = 0x1401A43E0; this is a virtual slot-0 method, not a proven constructor. The secondary address point 0x141CDC938[0] is thunk 0x1401A7D8C, which adjusts RCX by -0x10 then jumps to 0x1401A43E0. The other interface address point 0x141CDC8E0 has 0x1401A5E60 at slot +0x18.
- Slot-0 method 0x1401A43E0 installs/reinstalls the vptrs and stores address this+0x08 into manager 0x14018DF50 +0x10; it does not call common initializer 0x1419D1C50.
- Constructor 0x1401A41B0 calls common initializer 0x1419D1C50, which writes a 32-bit registry/index key at +0x08. Exact runtime object lifecycle / overwrite / overlay remains unresolved. ACK771 wrapper calls slot +0x18 on the dereferenced manager target; matching the method offset to Daily Mission's 0x1401A5E60 is not enough to prove target identity. Keep ACK771 -> Daily Mission callback Not Proven.

### 2026-12-16 — Larger request-side and native ownership scan

- Rechecked exact R188607 binary and opcode CSV for Schedule Reward, EventChannel User Point, and Team Lucky Bag.
- CSV confirms IDs/names only: Schedule 799/1007 and 1579/927; EventChannel point 1811/1277, 1070/450, 726/2036; Team Lucky Bag 1227/1237 and 1797/748.
- Native RTTI/resource/string inventory includes EventChannel Renewal Daily Mission and Season Pass components but no dedicated Schedule Reward, EventChannel Team Lucky Bag, or EventChannel User Point class/resource/callback symbol. Generic CTRLuckyBagDialog RTTI is not evidence for EventChannel Team Lucky Bag.
- Scanned .text immediate uses of relevant request IDs. No unambiguous serializer/send builder was identified for requests 799, 1579, 1811, 1227 or 1797. Occurrences of 1227/1797/726 are generic map/hash lookups or internal event comparisons; 1070/726 literal uses are not enough to call them packet builders.
- Additional receive-side search did not identify an alternate typed parser/registration for ACK1007/927, 1277/450/2036, or 1237/748. Main dispatcher fallback remains the only proven receive classification.
- Current status: no proven native ownership path for these three families. Keep all exact payload layouts, callback targets, DB semantics and server-side behavior Unknown. Do not borrow generic Lucky Bag, Point Gathering, Stock Exchange or Daily Mission handlers.
- No production handler, opcode mapping, SQL/schema/migration, runtime configuration or DB change. No build or live-client test.


### 2026-12-16 — Larger pass: alternate FORWARDTO transport and EventChannel boundary

- Inspected the exact R188607 embedded ForwardToMessageData.proto and ForwardToMessageCmd.proto descriptors, plus native FORWARDTO registration symbols.
- FORWARDTO has a separate command namespace (NONE, key exchange, heartbeat, echo, registration, broadcast and broadcast-chat commands), not the eServer application opcode namespace used by EventChannel.
- REGIST schema fields are servernum, roomkind, roomhandle, gameindex and userhandle. Broadcast variants carry generic opaque data; chat variants add game-index/team-chat fields. Native symbols ClientForwardToManager::Start(..., eRoomKind, ..., gameindex, ...) and FORWARDTO::ClientTcpSession support the room/session-forwarding interpretation.
- FORWARDTO::TcpSession::onRegisterHandlers and ClientTcpSession::onRegisterHandlers_SocketThread / _MainThread register handlers by FORWARDTO::CMD::ECMD and EDISPATCH; the PacketHandler registration path is distinct from the main CNetClientManager application-opcode dispatcher.
- Result: FORWARDTO is not a typed alternate dispatcher for Schedule Reward ACK1007/927, EventChannel User Point ACK1277/450/2036 or Team Lucky Bag ACK1237/748. The opaque broadcast byte field means arbitrary payload transit cannot be globally excluded, but there is no direct EventChannel opcode/schema/handler mapping in this channel.
- The main dispatcher’s Unknown.protocol classifications remain scoped to that dispatcher. Do not interpret this pass as proof that the event systems are globally unsupported.
- No production code, opcode mappings, SQL/schema, runtime configuration or DB changed. No build or live-client test was run.
- Repository branch verification: work/r187237-room-inner-opcode-compat compared identical to the previously verified commit a646ba66f2b7d63b377c72f74aa44507ad97a377 before this documentation update (0 ahead / 0 behind).

Next:
1. Continue from the Lobby Event resource/manager boundary and inspect any concrete UI/script-to-network bridge for Schedule Reward, Event User Point and Team Lucky Bag.
2. Search for a server-side legacy implementation only after identifying a matching packet contract; keep legacy sources read-only and adapt into new files only when the schema is supported.
3. Preserve the distinction between typed event dispatch and opaque FORWARDTO broadcast payloads.


### 2026-12-16 — Daily Mission 1033 / legacy Anniversary route incompatibility

- Confirmed Client Daily Mission GetBtn sends raw request1033 with a 9-byte application body: Int32 ObjectNum, Int32 ActionNum, UInt8 0xFF (builder 0x14070BB30; direct GetBtn callsite 0x1401A5C09; property initialization 0x1401A6380).
- Current R188607 RX manifest maps raw1033 -> logical1462. ClientConnection dispatches logical1462 to Anniversary.Handle_ReceiveReward, whose current parser reads only Int32 + UInt8 and passes them to usp_anniversaryReceiveReward. For the observed Client body this misreads ActionNum's low byte as grade and leaves four bytes unconsumed.
- Existing success serializer writes logical1027 eServer_ANNIVERSARY_GET_REWARD_GRADE_LIST_ACK, mapped to raw399. The Client's named receive ACK for this request family is raw771 eServer_ANNIVERSARY_RECEIVE_REWARD_ACK; no matching Server enum/serializer exists in the inspected Opcodes.cs/source route.
- ACK771 is typed in the Client main dispatcher and parser 0x14078BB10 reads repeated 20-byte records on its zero branch. Daily Mission callback 0x1401A5E60 has the same record stride and the callback name IEventChannelRenewalDailyMission::onRecvAnniversaryReceiveRewards, but the runtime observer recipient of wrapper 0x1415DE500 is not yet proven to be that method.
- This is a confirmed Server/Client request-body mismatch and wrong success-ACK family in the existing legacy Anniversary path. Do not patch the legacy handler in place or guess ACK771 body semantics. Resolve the dynamic callback recipient, full ACK schema and DB/idempotency contract first.
- Keep USERPOINT_VER2 raw1127/ACK364, Stock Exchange 2168 nested20/21, and SEASON_CHANNEL_SCHEDULE raw2116/ACK2125 distinct from EventChannel UserPoint 1811/1277 and Schedule Reward 799/1579. Raw799/1811/1227 also have legacy identity collisions documented in the collision addendum.
- Full focused audit: reports/R188607/R188607_AnniversaryReceiveReward_1033_Server_Collision_Audit.md. No production code, mapping, SQL, schema, runtime configuration, or DB changed; no build/live-client test.


### 2026-12-16 — ACK771 observer slot follow-up

- Traced ACK771 wrapper 0x1415DE500: manager accessor 0x14018DF50 -> manager+0x10 -> virtual slot +0x18.
- Daily Mission construction path stores this+0x08 in that same manager slot at 0x1401A4631; cleanup at 0x1401A49A7 clears it. Daily Mission interface address point 0x141CDC8E0 has slot+0x18 -> 0x1401A5E60.
- Found a separate CProcessBottomInterface-backed registration path around 0x14018F038 that stores rdi+0x20 into the same manager+0x10. Its RTTI-backed vtable address point 0x141CDBF10 has slot+0x18 -> 0x14018F4F0.
- This confirms a dynamic shared interface slot with competing runtime targets. It does not prove which target is active when ACK771 arrives; the Daily Mission link remains Unknown/not proven. Next evidence must establish object lifetime/order at receive time or use a runtime trace. Do not hardwire ACK771 to 0x1401A5E60.

## 2026-12-16 — Legacy Anniversary handler and metadata contract separation

### Source files inspected
- AgentServer/AgentServer.Packet/Anniversary.cs
- AgentServer/AgentServer.Holders/AnniversaryHolder.cs
- AgentServer/AgentServer.Structuring.Park/AnniversaryAction.cs
- AgentServer/AgentServer.Structuring.Park/AnniversaryEvent.cs
- AgentServer/AgentServer.Packet.Send/Anniversary_ReceiveReward_ACK.cs
- AgentServer/AgentServer.Packet.Send/Anniversary_ObjectAction_ACK.cs
- AgentServer/AgentServer.Packet.Send/Anniversary_AddObjectValue_ACK.cs
- AgentServer/AgentServer.Packet.Send/Anniversary_InegratedRewardGiv.cs
- AgentServer/AgentServer.Network.Connection/ClientConnection.cs

### Confirmed findings
- Legacy Handle_ObjectAction reads 3 Int32 values (12 bytes): object number, action number, count. It verifies EventInfo membership and invokes usp_anniversaryAction with user number, luck, anniversary number, object number, action number and count. Positive result fans out AddObjectValue ACK, IntegratedReward ACK, and optionally ObjectAction ACK.
- Legacy metadata loader queries EssenAnniversaryAction columns fdActionNum/fdActionType/fdActionValue and EssenAnniversaryEvent columns fdAnniversaryNum/fdObjectNum/fdActionNum/fdConditionNum/fdReactionNum.
- Legacy Handle_ReceiveReward is a separate path: Int32 + UInt8, calls usp_anniversaryReceiveReward, then its ACK serializer writes logical 1027 (eServer_ANNIVERSARY_GET_REWARD_GRADE_LIST_ACK).
- ClientConnection.HandleReceived has separate switch cases for logical ObjectAction and logical ReceiveReward; R188607 raw1033 maps to logical1462 ReceiveReward and therefore reaches the latter, not ObjectAction.
- The SQL procedure definitions and DDL were not present in the recursively inspected repository tree. Transaction, locking, duplicate-claim protection and inventory persistence remain unknown.

### Decision
Do not route R188607 raw1033 into legacy ObjectAction as a quick fix. Its 12-byte three-Int32 contract and multi-ACK behavior do not match the Client GetBtn 9-byte body (ObjectNum, ActionNum, 0xFF). Keep both legacy paths intact pending verified R188607 contract and DB evidence.

No source, opcode mapping, SQL, database or runtime configuration was changed. No build or live-client test was performed.

## 2026-12-16 — Confirmed Anniversary ACK egress mapping mismatch

### Exact profile table cross-check
- Client opcode inventory names raw771 as eServer_ANNIVERSARY_RECEIVE_REWARD_ACK.
- Existing Server serializer Anniversary_ReceiveReward_ACK writes logical1027 (eServer_ANNIVERSARY_GET_REWARD_GRADE_LIST_ACK).
- R188607OpcodeTable has generated entry raw399 -> logical1027; there is no raw771 -> Anniversary logical1027 pair.
- R188607OpcodeTable.ApprovedTxEntries is empty. Broad mapping mode derives TX inverse from the generated table and therefore maps logical1027 to raw399. Conservative mode leaves logical1027 unchanged.
- ClientConnection.SendAsync(NetPacket) calls EncryptPacket, which applies Profile.Tx.Resolve once before framing. So neither currently configured mapping mode emits raw771 from this legacy serializer.
- This proves a separate TX identity mismatch in addition to the raw1033 RX/body mismatch.

### Guardrail
Do not add logical1027 -> raw771 or rewrite the ACK body until the exact ACK771 parser and Daily Mission observer payload expectations are compared field-by-field. The ACK771 parser has a variable/repeated structure and listener fan-out; the old Server serializer emits status byte + Int32 object number + UInt8 grade + Int32 rewardItemNum. Structural compatibility is not established.

No production code, mapping, SQL, DB or runtime configuration changed. No build/live-client test.



## 2026-12-16 — ACK771 zero-status payload width mismatch confirmed

- Re-disassembled Client parser 0x14078BB10 and confirmed its zero-status branch reads: leading UInt8 status; DWORD; DWORD; UInt8; DWORD repeat count; N repeated DWORD values; then one additional DWORD. Repeated values are normalized into 20-byte in-memory records [DWORD 100, value DWORD, DWORD 1, QWORD 0x7FFFFFFF].
- If N=0, the parser still consumes at least 18 bytes including status (1+4+4+1+4+4). If the final DWORD equals 4, it copies extended fields from the parser/listener context through helper 0x1406B1BE0; no additional variable-length packet read occurs in that branch.
- A nonzero leading status bypasses those zero-status reads and dispatches an empty record range with the status.
- Existing legacy Server Anniversary_ReceiveReward_ACK emits only 10 bytes total: status + Int32 + UInt8 + Int32. It cannot satisfy ACK771's minimum zero-status read sequence. This proves a body-width/structure mismatch in addition to the already-confirmed TX opcode mismatch.
- Field semantics and the runtime target of ACK771 wrapper 0x1415DE500 remain unknown. Do not assign meanings or patch the serializer/mapping based on widths alone.
- No production code, mapping, SQL/schema/migration, runtime config or DB changed. No build or live-client test.

## 2026-12-16 — Season Pass UserInfo shape cross-check and reward-claim gap

- Confirmed R188607 raw1199 -> logical1805 and active ClientConnection dispatch to CompetitionEventHandle.Handle_NewSeasonPassUserInfo. It sends NewSeasonPass_UserInfoAck logical1723 -> raw1330.
- Re-disassembled raw ACK1330 parser 0x1407BDEF0 and helper 0x1407C7F00. Parser reads leading DWORD, count DWORD, then per row DWORD + DWORD + byte + byte + QWORD + QWORD + nested-count DWORD + nested 3-byte records. Server NewSeasonPass_UserInfoAck writes exactly these widths/order, including nested-count=0; body is structurally aligned. Helper normalizes the two bytes to booleans by testing ==1; DB value domain not verified. No runtime/live-client proof.
- Found raw Season Pass reward request 1000 builder 0x14075A4A0 writes 7-byte body (Int32, UInt8 constant3, UInt8 caller value, UInt8 constant0). Current profile has no raw1000 Season Pass mapping; raw1000 falls through as logical1000, which is legacy eServer_ARCHIVE_ARTIFACT_EXCHANGE_ACK. No matching Season Pass request enum/dispatch case exists.
- Client ACK1743 parser 0x1407BE020 reads DWORD result; on zero reads count, count 20-byte records, then a structured block via 0x1407C7F00 and calls success slot +0x33B0; nonzero calls failure slot +0x33B8. Current Server has no Season Pass reward ACK enum/serializer/TX mapping.
- Keep raw1000 Season Pass reward distinct from raw1898 -> logical1804 CompetitionEvent PointReward; the latter's Handler_PointReward and ACK logical1253/raw377 are a different family.
- No production code, mapping, SQL/schema, runtime config or DB changed. No build/live test.

## 2026-12-16 — Daily Event Mission 1123 / ACK756 server-to-client shape cross-check

- R188607 raw1123 maps to logical205 and dispatches to UnknownHandle.Handle_FF5602. Client builder 0x140703250 sends one Int32 constant6; the Server reads one Int32 group and echoes it.
- Server OnedayMission_EventStatusAck writes logical1395 -> raw756, with echoed group DWORD + 23 zero bytes (27 bytes total).
- Client ACK756 parser 0x140761FA0 reads DWORD, DWORD, byte, QWORD, QWORD, then length-prefixed string. The Server's 27-byte body exactly fits these widths when the string is empty.
- ACK756 wrapper 0x1415EC610 has a guarded value6 branch that reaches RTTI-backed CTRUserBookMissionBaseDlg / helper 0x1413CC990. This is a User Book Mission status route, distinct from EventChannel Renewal Daily Mission callback 0x1401A5E60 and raw1033/ACK771.
- Current Server response is only a zero-filled/empty status body; actual event mission state/content is not proven. ACK1625 remains a separate Int16 failure callback path with no established business semantics or matching Server failure serializer.
- No production changes, mapping, SQL/schema, runtime config or DB changes. No build/live test.

## 2026-12-16 — Historical Anniversary SQL procedure audit (read-only reference)

- Located TRTH_SERVER_2021/main/database/tr_game_db.sql (Navicat dump, MySQL 10.4.24, dated 2022-03-07). This is a historical reference, not the active R188607 DB schema.
- Extracted legacy Anniversary DDL: EssenAnniversaryAction PK actionNum; EssenAnniversaryEvent PK eventNum; EssenAnniversaryReaction PK reactionNum; EssenAnniversaryReward PK (anniversaryNum,grade); GameDataAnniversary PK anniversaryNum; UserAnniversaryInfo PK (userNum,objectNum); UserAnniversaryReceivedReward PK (userNum,anniversaryNum,grade).
- usp_anniversaryAction has an explicit transaction and returns add/subtract/reward result sets. It is tied to the old ObjectAction flow and does not prove compatibility with raw1033's 9-byte body.
- usp_anniversaryReceiveReward checks threshold and existing claim, inserts the claim row, calls usp_giveItemByDescNum, then selects rewardItemNum. It has no explicit transaction around claim+grant and does not inspect @ret. The helper's ordinary item path delegates to usp_giveItemByUserNum with its own transaction; other item types follow different paths. Old C# treats returned rewardItemNum as success, so a non-throwing grant failure may still be acknowledged as success. Do not copy this legacy procedure as-is.
- Old C# ReceiveReward reads Int32 + UInt8 (5 bytes); R188607 raw1033 sends Int32 + Int32 + UInt8 (9 bytes). Old ObjectAction reads 3×Int32 (12 bytes). Neither is byte-compatible with raw1033.
- The 2022 dump contains only older Competition Event season-pass support (fdReceivedSeasonPassRewardLevel and usp_competitionEvent_pointReward with useSeasonPass flag); it has no modern EssenNewSeasonPass/UserNewSeasonPassPoint/UserNewSeasonPassReward schema. Current NewSeasonPass schema still requires an actual R188607 DB export.
- No source/SQL was copied or modified; no active branch code, mapping, DB or runtime config changed.


## 2026-12-16 — Type155 Collective Condition resource crosswalk (read-only)

- Continued the active Type155 investigation using the R188607 Research repository's current `main` resources. Found `essencollectiverequiredcondition.txt` (blob `407a0841022ae179299f462f29ec24412e8b0020`), `scriptcollectiveattrconditiondesc.txt` (blob `d475b1d9dc57bb6c1f3d0c010202bbc7c034c8db`), and `essencollectiveattr.txt` (blob `4cd95e9f085e90083fbba4481868b5f579bd7d11`). Required-condition rows define `fdRequiredConditionNum,fdConditionType,fdConditionValue`; all 11 use type 1 and values 1–11. The description resource has matching type/value descriptions; the 33 collective-attribute rows reference required-condition IDs 1–11 and all have `fdAttrType=2`.
- Rechecked EmblemInfo `fdHiddenRank` against UTF-16LE ItemEX `fdNum`: 305 matching ItemEX rows across 1,419 distinct EmblemInfo keys. Example: EmblemInfo row 1 has `fdHiddenRank=7538`, and ItemEX row 7538 is `7538,10877,10727,false,0,1`. This reinforces the already-proven metadata → ItemEX lookup, not ownership.
- The Client predicate reads child WORD at +0 and DWORD at +0x1C as type/key arguments. The resource pair `fdConditionType/fdConditionValue` is a strong crosswalk candidate, but no loader/constructor link yet proves that these exact resource fields populate the child object or ItemEX +0xB0 pointer.
- Keep Type155 blocked from production implementation. Do not count the 305 resource-key intersections as user-owned Emblems. Next: trace ItemEX linked-object construction, +0xB0 population, collective resource loaders, and the +0xE78/+0xE88 fallback map population/ownership. SQL work remains gated on proving the authoritative data owner and obtaining actual schema/procedure definitions.
- Detailed evidence: `reports/R188607/R188607_Type155_Collective_Condition_Resource_Crosswalk.md`. No production source, opcode, SQL, migration, runtime configuration or DB changed. No build/runtime/live-client test.


### 2026-12-16 — Type155 Server Emblem / mission persistence boundary

- Inspected current R188607 Server Emblem routes. Raw48/logical110 user-info list request and raw146/logical1615 event-list request both route to UnknownHandle placeholders: fixed UnknownPacket13 and zero-valued UnknownPacket12 respectively. No per-user Emblem query occurs in these handlers. Raw1366/logical995 acquisition request reaches Mission.Handle_AcquireEmblem, reads one Int32, calls `usp_emblem_AcquireEmblem(userNum, emblemNum, rankResult=true)`, and emits logical1021/raw1648 ACK with emblemNum plus three hard-coded Int32 ones when ret=0.
- Inspected generic Mission.Handle_UpdateMission and MissionHolder.UpdateByCondition. Kind15 persists client-supplied achieved points through the existing mission procedure except Type154, which is recomputed from authoritative Individual Game Record distance. There is no Type155-specific recomputation in the current source. This is conditional only: active DB registration of Helper Mission 23769 / condition 62333 as kind15 and loading into User.Mission.MissionInfo are not proven.
- No active SQL definitions or DB schema for the Emblem acquisition/list routines were found in this repository. No source, opcode, SQL, migration, runtime config or DB changed; no build or live-client test.
- Full evidence: `reports/R188607/R188607_Type155_Server_Emblem_Progress_Boundary.md`.


## 2026-12-16 — Type155 state-context and condition-type dispatch trace

- Revalidated Library Client binary `trgame_unpacked(1).exe` SHA-256: `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`.
- Traced `0x1412887B0` / initializer `0x141288440`: thread-local initialization guard returns a process-global condition-state context at `0x142B43090`. It initializes 55 slots at stride `0x30), then 22 more slots at stride `0x30), plus keyed fallback trees at context offsets `+0xE78) and `+0xE88); flag `+0xE70) gates fallback use. This is a global Client cache/context; its user/account ownership and reset lifecycle are not proven.
- Disassembled `0x141288B00`: condition type selects a 0x30-byte slot (type 1 -> context `+0x30); types 201–222 are normalized to indices 55–76. It looks up the condition key in the selected slot map and tests the returned 0x24-byte record's DWORD `+0x1A) for a positive value. Type-3 descriptors are unwrapped through non-null `+0xB0); descriptor fields `+0x4C) and WORD `+0x2) gate the direct-count branch.
- `0x1412889F0` resolves a descriptor through the ItemEX-keyed tree, reads WORD `[descriptor+0]` and DWORD `[descriptor+0x1C]`, and forwards them to the condition-state evaluator. Research resource `essencollectiverequiredcondition.txt` has 11 rows with `fdConditionType=1` and values 1–11. This makes the resource pair a strongly supported candidate crosswalk, but the resource-loader-to-descriptor constructor link and Type155 child-key linkage remain unproven.
- `0x141288820` is a separate state mutation/decrement path used by other Client workflows; it updates the same record count under descriptor flag conditions. It is not the Type155 Boolean evaluator and does not identify the Server persistence owner.
- Detailed evidence and disassembly boundaries: `reports/R188607/R188607_Type155_StateContext_ConditionType_Trace.md`.
- No production C#, opcode mapping, SQL/schema/migration, runtime configuration or DB changed. No Build, DB runtime, Client runtime, packet capture or Live Client test.
- Next: trace the type-3 `+0xB0) descriptor constructor/attachment; trace population/reset/lifetime of per-type state maps across account changes; link Type155 ItemEX records to actual child condition keys; then inspect active Emblem SQL definitions and the Server acquisition write boundary before any Type155 implementation.



## 2026-12-16 — Type155 +0xB0 constructor lead qualification

- Follow-up disassembly found `0x140CBED00`, which lazily allocates a 0x188-byte child object and stores it at parent `+0xB0); child initialization is `0x140CB6540`, with two string fields populated from resource IDs `0x13E5` and `0x13E4`.
- Its only direct callsites are `0x1410B3FF8` and `0x1417EE0D0`; both resolve the parent through a string-keyed lookup for `guiEx\\itemimage\\etc\\Random_Item.png` and store the returned child into a UI/render object at `+0x3F8`.
- This is not proof of the Type155 condition descriptor constructor. It demonstrates a similar +0xB0 lazy-child pattern in GUI resource metadata; treat it only as a layout lead and keep the real Type155 parent/child constructor unknown.
- Appended qualification to `reports/R188607/R188607_Type155_StateContext_ConditionType_Trace.md`. No production code, SQL, mappings or runtime files changed; no Build or runtime tests.



## 2026-12-16 — Type155 condition graph and mutation callsite cross-check

- Rechecked the Client binary with GNU objdump; SHA-256 remains `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`.
- Identified `0x140CB7B10` as a recursive condition-node evaluator. Kind 4 traverses child pointers at `+0xD0..+0xD8); the non-group path resolves a resource/condition record, follows `record+0x28), and unwraps descriptor kind 3 through descriptor `+0xB0). This confirms the Type-3 child-pointer consumer contract, but not its allocation/loader.
- Independently confirmed the same Type-3 unwrap in `0x141288820), `0x1412889F0), and the callers at `0x140CB85B0), `0x1413ADCA0)-region and `0x1415DC3D0)-region.
- Static full-image CALL scan found two direct callers of `0x141288820`: `0x1413ADD43` and `0x1415DC494`. Both resolve descriptor WORD `+0` and DWORD `+0x1C` then mutate the state record DWORD `+0x1A). Descriptor flags `+0x55), `+0x56), and `+0x8A` control clear/decrement behavior; zero transition can invoke `0x1412879D0`. These are Client memory mutation callsites, not evidence of server persistence.
- `0x140CB85B0` is another generic condition leaf wrapper: it calls `0x1412889F0`, then reads state-record byte `+0x23). Do not claim it is Type155-only until the resource-to-caller edge is proven.
- Detailed disassembly and confidence boundaries appended to `reports/R188607/R188607_Type155_StateContext_ConditionType_Trace.md`.
- No production source, protocol mapping, SQL, schema, migration, runtime configuration or live DB changed. No Build, runtime instrumentation or Live Client test.
- Next batch: trace constructor/loader for the actual type-3 condition descriptor; trace who populates and resets the process-global state context; resolve the Type155 resource-to-condition consumer edge; then follow server-side Emblem acquisition persistence.



## 2026-12-16 — Type155 per-type state-map reset/rebuild writer found

- Full-image xref scan identified `0x141288DA0(context, conditionType)`: validates supported types, maps 201–222 to slot indices 55–76, clears the selected slot's ordered map and resets its present/active byte.
- Identified `0x141287BB0(slot, sourceRecords)`: rebuilds a per-type ordered map from source records at 0x24-byte stride, reads each DWORD key at source offset `+0x06), creates 0x30-byte map nodes, retains/reconciles positive-count entries, removes stale keys through `0x1412879D0), and inserts new keys through `0x1412878E0`.
- Identified wrapper `0x141602530` as a function-pointer/vtable target at VA `0x141F52A00`. It accepts condition type in DX and source-record pointer in R8, resets the slot through `0x141288DA0), rebuilds via `0x141287BB0), and sets the slot present flag. No direct CALL instruction to this target was found; upstream indirect dispatch and source-record provider remain unknown.
- This is now a confirmed Client-side per-type state-map writer/rebuilder, but it does not establish that the records are Emblem ownership data, nor that they originate from a particular server packet or durable DB table.
- Detailed findings appended to `reports/R188607/R188607_Type155_StateContext_ConditionType_Trace.md`.
- No production code, opcode mapping, SQL/schema/migration, runtime configuration or DB changed. No Build or Client runtime tests.
- Next: trace the vtable object/registration containing `0x141602530`, identify the source vector passed in R8, map the source record fields to the server response that fills them, and test whether the context is cleared/rebuilt across login/account transitions.



## 2026-12-16 — Type155 condition decrement caller context expanded

- Disassembled the second direct caller region beginning at `0x1415DBF10`. It builds a three-WORD lookup key from saved input values, resolves a resource record through `0x140CE57E0`, follows `record+0x28` to a descriptor, and unwraps `descriptor+0xB0` when descriptor kind is 3.
- It then forwards descriptor WORD `+0` and DWORD `+0x1C` to `0x141288820`, mutating the shared Client condition-state count. Follow-up object/state checks and `0x1412940B0` are visible after the mutation.
- This improves the callsite context but does not establish the meaning of the three-WORD key, Type155/Emblem ownership, packet origin, or durable Server persistence. No production code/SQL/mapping/config changed; no Build or runtime tests.
- Detailed evidence: `reports/R188607/R188607_Type155_StateContext_ConditionType_Trace.md` section 10.


## 2026-12-16 — Correction to Type155 caller lookup interpretation

- Rechecked `0x1415DBF10` line by line. Its initial `DX/R8W/R9W` three-WORD tuple is used for preliminary resource-tree lookups through `0x140CE57E0` and fallback `0x140CC5200`.
- The descriptor actually passed to `0x141288820` is obtained later from a separate ordered-tree lookup keyed by DWORD `[rbp+0x40]` (fifth stack-passed argument), then from node `+0x28`; it is not proven to be selected by the initial three-WORD tuple. Section 11 in the trace records this correction.
- Fifth-argument semantics, second-tree ownership and Type155/Emblem linkage remain unknown. No production source, opcode, SQL, migration, configuration or DB changed; no Build/runtime test.


## 2026-12-16 — Type155 state writer pointer-table ownership qualified

- Inspected `.rdata` around `0x141F52960`: `0x141602530` is present at `0x141F52A00` (`+0xA0`) in a contiguous array of 8-byte code pointers. The preceding QWORD resolves to code `0x1415EEE80`, not an MSVC Complete Object Locator; no direct code reference to the candidate array start and no direct CALL to `0x141602530` were found.
- Therefore retain `0x141602530` as a confirmed function-pointer-table target/state-map reset-rebuild routine, but do not claim a conventional C++ vtable, virtual method, class owner or dispatch contract. Section 12 of the report records this qualification.
- No production source, opcode, SQL, migration, runtime configuration or DB changed. No Build/runtime tests.


## 2026-12-16 — Type155 required-condition resource xref narrowed

- Exact path `script\\ClientItemInfo\\EssenCollectiveRequiredCondition.txt` has one direct code xref at `0x141908003`; it passes the path and length `0x3A` to `0x140029AF0` for string construction/copy. The xref sits in a broad static resource-path initialization routine alongside many unrelated resource paths.
- The failure diagnostic `PropertyCollectiveRequiredConditionLoadFailed - %s` is referenced at `0x141C15842` from a path-selection/error-reporting sequence. Neither xref exposes successful file parsing or Type-3 descriptor construction.
- RTTI-like names for `CPropertyCollectiveRequiredConditionTable`, `CCollectiveAttrBuilder`, `IntCollectiveRequiredConditionCheck`, and `CCollectiveAttrConditionCheck` are present, but this pass did not establish direct xrefs or an ownership/constructor chain to the Type-3 child descriptor.
- Report section 13 records the evidence boundary. No production source, opcode, SQL, migration, runtime configuration or DB changed. No Build/runtime/Live Client test.


## 2026-12-16 — Type155 generic resource registry path traced

- Disassembled `0x1419C7E60`: it obtains a registry/context via `0x140608F30`, calls `0x14060B450` for path-key lookup in a tree at context `+0x1B8`, then performs path-shape checks and an indirect callback via slot `0x141C66318`. Evidence supports generic registry/path validation, not a proven text parser.
- `0x14060B450` returns an associated node field `+0x40` on a path-key hit; the meaning/type of that field and the indirect callback target remain unresolved.
- `0x141C15820` is the required-condition load-failure diagnostic/cleanup helper: it chooses an object-stored path at `+0x1D8` or a default, logs, and clears the stored field. It is not evidence of successful parsing.
- Report section 14 records the narrowed call path and remaining targets. No production source, opcode, SQL, migration, runtime configuration or DB changed. No Build/runtime/Live Client test.


## 2026-12-16 — Type155 resource path API identity resolved

- Revisited the indirect call slot `0x141C66318` in `0x1419C7E60`. The call passes one normalized path pointer in RCX and checks the return against `0xFFFFFFFF`.
- Confirmed the slot is an Import Address Table entry whose on-disk import-by-name thunk identifies `GetFileAttributesA` (hint `0x025C`). Multiple unrelated callsites use the same slot with the same failure-sentinel pattern, confirming this is a shared OS file-attributes API, not a Type155 resource callback.
- Corrected the section 14 interpretation: the generic routine performs a path-key registry lookup, then a fallback filesystem-attribute/existence check. It does not parse the required-condition text file. On registry hit, the opaque node `+0x40` payload is copied to the output pointer but is not consumed by this inspected caller; payload semantics and registry population remain open.
- Detailed correction recorded in report section 15. No production source, opcode, SQL/schema/migration, runtime configuration or DB changed. No Build, runtime, packet-capture or Live Client test.
- Next: trace registry tree insertion/population and the successful `CPropertyCollectiveRequiredConditionTable` load path, then connect parsed data to the Type-3 descriptor and the 0x24-byte state-record provider. Keep Type155 server ownership/persistence blocked until the Client data edge and Server persistence path are proven.


## 2026-12-16 — Type155 generic registry payload index consumers traced

- Followed the `+0x40` value returned by `0x14060B450` into two independent consumers. In both, the value is used as a numeric index into a context-owned record array, not dereferenced as a pointer.
- Path A: caller `0x140608C1B..0x140608C57` passes the value through `0x14060B5D0` to `0x14060B350`. The latter uses context begin/end pointers at `+0x1A0/+0x1A8`, validates the index against array count at stride `0xE5`, and copies the selected `0xE5`-byte record.
- Path B: caller `0x14002AC30` passes the value to `0x141A605F0` / `0x141A60500`. This path indexes a different context record format at stride `0x11D` and copies the selected record before building a `0x2F0` generic object. The first path builds a `0x2B8` generic object. The nearby failure literal `CTextFileToPackage - "%s"` identifies that caller as a generic text-to-package conversion path, not the required-condition table parser.
- Section 16 records the findings. This narrows the registry payload semantics but does not link either record format to `EssenCollectiveRequiredCondition.txt` or Type-3 condition descriptors. No production source, opcode, SQL/schema/migration, runtime configuration or DB changed. No Build/runtime/Live Client test.
- Next: trace registry insertion/population and the exact required-condition table's successful load path; correlate its parser output with the Type-3 descriptor and the 0x24-byte state-map source records.


## 2026-12-16 — Type155 generic resource-path insertion routine identified

- Disassembled `0x1419C7800`, called from the large static resource-path initializer. It scans a parent's resource-entry vector (`+0xD8..+0xE0`) for an existing path match at entry `+0x20`; otherwise it allocates a `0x1C8` entry, initializes its internal tree sentinel at `+0x1B8`, and calls `0x141A5F920` to populate path/metadata members.
- The new entry pointer is appended to the parent's vector and inserted into a separate parent path-keyed red-black tree. The map node stores the entry pointer at `+0x40`; insertion is performed by `0x14002A880` and key comparison/search uses `0x140036910`. The entry's own nested tree at `+0x1B8` is distinct from the parent's outer path registry.
- Destructor counterpart `0x1419C7DD0` tears down the entry's nested tree and owned members.
- Important boundary: although `0x141908003` initializes the exact `EssenCollectiveRequiredCondition.txt` string in the same large initializer, this pass did not prove that this local string is passed to `0x1419C7800`. The visible direct calls in that initializer use other nearby path literals. Do not yet claim a required-condition registry-entry owner or parser.
- Report section 17 records the routine and confidence boundary. No production source, opcode, SQL/schema/migration, runtime configuration or DB changed. No Build/runtime/Live Client test.
- Next: follow the required-condition local descriptor into the later initializer/setup calls, establish whether it is submitted to `0x1419C7800`, and trace its successful load dispatch to a parser and Type-3 descriptor construction.


## 2026-12-16 — RequiredCondition path reaches concrete CSV/resource loader

- Corrected the stack-argument mapping in the broad resource initializer and followed the exact local string created at 0x141908003 (EssenCollectiveRequiredCondition.txt, length 0x3A) at [rsp+0x408].
- The initializer stores that object's address at [rsp+0xB0]; 0x140CE5200 later loads it from [rbp+0xC0] and passes it to 0x140CCFF80. This proves the exact RequiredCondition path is explicitly supplied to that loader, not merely initialized nearby.
- 0x140CCFF80 consumes the path string and runs a line/column parser. Its setup references regex (.+?),(.+?),(.+?) and diagnostic/header [columnNum Max Over]; it returns a Boolean consumed by the multi-resource dispatcher. The function also contains fallback path CTRCollectionHelperMissionInfo.txt, so the loader's precise semantic owner/schema must not be inferred from the fallback string alone.
- Corrected a false lead: 0x140CCE960 receives a different stack descriptor and is not the RequiredCondition loader.
- Report section 18 records the call chain and confidence boundary. Exact parsed column semantics, output owner, successful table commit, Type-3 descriptor link and State Map source records remain open. No production source, opcode, SQL/schema/migration, runtime configuration or DB changed. No Build/runtime/Live Client test.


## 2026-12-16 — Type155 / RequiredCondition parser output structure (Client-only)

- Re-fetched the current branch context, worklog and Type155 trace report before continuing. Verified branch HEAD was `b7d94662ff7de82a26fde8b7f0619411d0a8708b` via the branch commit listing; branch remains `work/r187237-room-inner-opcode-compat`.
- Re-materialized Library Client binary `trgame_unpacked(1).exe`; SHA-256 verified as `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`.
- Disassembled the full relevant portion of `0x140CCFF80`, its callsites in `0x140CE5200`, and helper bodies `0x14008F9B0` / `0x1400D7BB0`.
- New structural finding: the parser extracts a text token, passes it through IAT slot `0x141C67320` (exact import symbol still unresolved), and uses the returned DWORD as the key in an ordered tree. The inserted node is 0x30 bytes; key at +0x1C, an eight-byte floating-point payload at +0x20, zero-initialized DWORD at +0x28, and tree links at +0/+8/+0x10. Insertion is through `0x14002A880`.
- The three-capture regex `(.+?),(.+?),(.+?)` is confirmed, but no one-to-one mapping between its three captures and the node fields is established. Helpers `0x14008F9B0` and `0x1400D7BB0` are generic temporary processing-state initializers, not proven Type155 or RequiredCondition class constructors.
- Dispatcher `0x140CE5200` treats a false result from `0x140CCFF80` as a resource initialization failure; a true result proceeds to subsequent loaders. No direct named owner or Type-3 descriptor handoff is proven.
- Updated the Type155 trace report, this worklog and project context only. No production source, opcode map, SQL/schema/migration, runtime configuration or DB changed. No Release build, runtime launch, packet capture or live Client test.
- Next: trace the ordered tree's post-parse consumer/adoption path, resolve the IAT conversion target, and connect any resulting records to the RequiredCondition table lifecycle and Type-3 descriptor. Keep Emblem ownership and Server persistence open.


## 2026-12-16 — Type155 follow-up: resolve RequiredCondition parser conversion import

- Parsed the PE import descriptors and FirstThunk entries for the SHA-verified Client binary. Resolved IAT VA `0x141C67320` to CRT `atoi` from `api-ms-win-crt-convert-l1-1-0.dll` (hint 80).
- Confirmed the relevant row-tree callsite `0x140CD13B1` receives the conversion result in EAX, moves it to EBX, and writes EBX into the inserted node's DWORD key at `+0x1C`. The same IAT is called at several token-processing sites in the parser.
- This resolves the import identity and the key's conversion primitive, but not the source-column/domain meaning or the other field mappings. Updated report section 20 and continuity notes only. No production source/SQL changes; no build, runtime or live-client test.


## 2026-12-16 — Type155 caller-side condition predicate and TLS offset separation

- Traced caller `0x1411EFD0B`: it loads `[r12+0x1C]` and calls `0x140CB5A50` with object `[rsi+0x140]`; then calls `0x140CB5B50` with the same object and a local descriptor/vector pointer. A later branch in the same routine checks descriptor kind `+0x20 == 3` and unwraps child `+0xB0`.
- `0x140CB5A50` uses `0x1419708C0` and `0x141970950` to look up a per-thread ordered tree keyed by object `+0x1C`. It scans returned 8-byte pairs: first DWORD equals the candidate; bit 31 of the second DWORD determines the Boolean result.
- `0x140CB5B50` iterates candidate DWORDs from its descriptor/vector and calls the same predicate.
- Important offset correction: this predicate reads the tree root at TLS context `+0x08`; exact RequiredCondition parser `0x140CCFF80` adopts its local tree at TLS `+0xD0`. Nearby parser `0x140CCFBF9` writes to TLS `+0xB8`, and parser near `0x140CC8F6D` writes another region near `+0x88`. These are distinct structures; the producer for TLS+`0x08` is not identified. Do not claim RequiredCondition parser directly supplies the predicate tree.
- Updated report section 21 and continuity docs. No production source, opcode mapping, SQL/schema/migration, runtime configuration or DB changed. No build/runtime/live-client test.


## 2026-12-16 — Type155 context-root initialization and adjacent map updater separated

- Re-fetched current branch docs and verified the active branch head before continuing; branch is work/r187237-room-inner-opcode-compat, HEAD dfe126951bd551985ecca23e62c36afb599b9321.
- Inspected 0x1419708C0 / 0x1419705A0: the accessor uses a TLS slot and returns the context base at 0x142B665B0; its initializer allocates multiple independent ordered-tree sentinel roots, including the root pointer at context+0x08. This proves initialization only, not entry population or semantic ownership.
- Rechecked direct 0x141970950 callsites. The Type-3 predicate uses the +0x08 root; other callers include 0x140114A6C, 0x1401165AF, 0x14011AB3C, 0x1405C5261, 0x1411E6FDA, and 0x1412C0E8A. No producer was proven.
- Investigated candidate updater 0x14195B18F -> 0x141972BD0. It rebuilds/merges context maps at +0x28 and +0x38, not +0x08; do not conflate these structures. Parser outputs at +0x88, +0xB8, and +0xD0 remain separate as well.
- Added report section 22 and updated continuity notes only. No production source, opcode map, SQL/schema/migration, runtime configuration or DB changed. No Release build, runtime launch, packet capture or live Client test.
- Next: classify the other lookup callers and identify actual insertion/write sites for the context+0x08 root, then trace its source resource and semantic owner. Keep RequiredCondition-to-Type3 and Emblem claims blocked until an explicit data-flow edge is found.


## 2026-12-16 — Type155 +0x08 map payload and cross-map reader traced

- Inspected helper `0x141970A30`: it looks up the same context+0x08 ordered tree used by the Type-3 predicate, copies matched-node DWORD fields at +0x28/+0x2C/+0x30, and copies a vector range at +0x38 to the caller. The tree node therefore carries scalar payload plus a vector, not only the pair array.
- Traced `0x141971600`: it iterates a separate context+0x28 tree and calls `0x141970A30` to read corresponding keys from context+0x08, then compares/uses the returned vector. This is a cross-read, not proof that +0x28 populates +0x08.
- Caller `0x140CB5F28..0x140CB5FBA` first calls `0x141972BD0` (which updates +0x28/+0x38), then `0x141971600`, then `0x141972660`. No +0x08 insertion is visible in this path.
- Corrected terminology: `0x1419708C0` is TLS-mediated and returns a static context base at `0x142B665B0`; the disassembly proves TLS-mediated access/initialization, not a distinct per-thread allocation. Treat prior “per-thread map” wording as “TLS-accessed context map” unless separate allocation is proven.
- Added report section 23 and continuity notes only. No production source, opcode map, SQL/schema/migration, runtime configuration or DB changed. No Release build, runtime launch, packet capture or live Client test.
- Next: trace actual insertion sites into the context+0x08 root and classify callers of `0x141970A30` / `0x141970950`; keep resource owner, schema, Emblem semantics, and Server persistence unresolved.


## 2026-12-16 — Type155 predicate and Type-3 descriptor correlated in CharacterSlot item-info UI

- Rechecked `0x1411E6EC0`: it calls TLS accessor `0x1419708C0`, passes an object member at +0x1C into `0x141970950` (lookup on context+0x08), then later searches a separate global ordered tree rooted at `0x14298A300` using candidate DWORDs. The matched value pointer is node +0x28; kind +0x20 == 3 unwraps child +0xB0, then the descriptor/fallback is passed to `0x1411E72F0` for formatted item-info text.
- The same enclosing CharacterSlot item-info routine also constructs the GUI field `EmblemRank` using literal at `0x141EF5338` (references at `0x1411E7EC9` and `0x1411EA7E4`). This is Emblem-adjacent UI correlation, not proof that context+0x08 stores Emblem ranks or that all Type-3 descriptors are Emblem conditions.
- Another context+0x08 lookup caller `0x1401149D0` resolves a record via `0x140CC5800` and a callback after a match. It is a consumer, not the map producer.
- Static teardown at `0x141C5D55E` reads root pointer `0x142B665B8`, clears through `0x141973DC0`, and frees the 0x50-byte sentinel. This confirms teardown/layout only.
- `0x14298A300` has many Client readers; its loader/owner and any relationship to the State Map writer remain unproven. Added report section 24 and continuity notes only. No production source, opcode mapping, SQL/schema/migration, runtime configuration or DB changed. No Build/runtime/packet/live-client test.
- Next: find insertion/write sites for context+0x08, identify the owner/loader of `0x14298A300`, and trace the caller's item-info object source. Keep Emblem semantics and Server persistence blocked until the exact row-to-map and authority paths are proven.


## 2026-12-16 — Type-3 descriptor adoption traced into Client object state

- Followed caller `0x1400C635A`: it derives a DWORD from a Client record/vector, searches global tree `0x14298A300`, and passes the matched node value pointer at +0x28 to `0x1416FA9F0` with the target Client object.
- `0x1416FA9F0` stores that pointer at target +0x400, obtains a secondary object through `0x140031CD0`, searches its tree at +0x20 using `[suppliedValue+0x1C]`, reads matched node value +0x28, unwraps child +0xB0 when descriptor kind +0x20 == 3, stores the resulting descriptor at target +0x3F8, then calls `0x1416FB630`.
- This is a second consumer-side Type-3 descriptor adoption path associated with global tree `0x14298A300`, alongside CharacterSlot item-info formatting. It does not call `0x140CB5A50` or populate TLS context+0x08; keep descriptor adoption separate from membership predicate data flow.
- The global tree's producer/loader/schema, its relation to the State Map writer, and the TLS +0x08 map producer remain unknown. Added report section 25 and continuity notes only. No production source, opcode map, SQL/schema/migration, runtime configuration or DB changed. No Build/runtime/packet/live-client test.
- Next: trace the global tree `0x14298A300` insertion/initialization path, identify the secondary object's tree owner, and separately find writes to the TLS-accessed context+0x08 map. Do not infer Server authority or persistence from Client consumers.


## 2026-12-16 — Global Type-3 descriptor connected to condition evaluator; resource initialization cluster identified

- Traced caller `0x14115D798` into `0x140589830`. The callee traverses a local ordered tree, looks up each node's DWORD key at `+0x1C` in global tree `0x14298A300`, unwraps a kind-3 descriptor's child at `+0xB0`, and calls recursive evaluator `0x140CB7B10`. This is a direct consumer-side edge from the global Type-3 registry to condition evaluation.
- The caller lazily creates the object at manager field `+0xAD78` through `0x140585CB0`; it also calls `0x140589530` before the evaluator routine. The owning class and exact semantic role remain unnamed.
- A full static scan found numerous readers of `0x14298A300`, but no direct global-address store/insertion site. Its loader/population and relation to Type155's 0x24-byte State Map records remain unresolved.
- Revisited `0x141908003`: it initializes the three Client resource paths `EssenCollectiveRequiredCondition.txt`, `EssenCollectiveAttr.txt`, and `ScriptCollectiveAttrConditionDesc.txt` in one sequence. This does not prove shared parser or output tree, nor a link to the global tree or TLS context `+0x08`.
- Updated report sections 26–27 and continuity docs only. No production source, opcode mapping, SQL/schema/migration, runtime configuration or DB changed. No Build/runtime/packet/live-client test.
- Next: trace parser/loader consumers for `ScriptCollectiveAttrConditionDesc.txt` and `EssenCollectiveAttr.txt`, identify actual insertions into `0x14298A300`, and keep TLS context `+0x08` population as a separate workstream until an explicit data-flow edge is found.


## 2026-12-16 — Collective resource dispatch split into three parser entrypoints

- Followed initialization function `0x141908003` through bulk dispatcher `0x140CE5200` and resolved path-to-parser mapping:
  - `ScriptCollectiveAttrConditionDesc.txt` local object `[rsp+0x3C8]` -> dispatcher field `[rbp+0xA0]` -> parser `0x140CCD270`, 3-column regex `0x141CD19C8`, header `[columnNum Max Over]`.
  - `EssenCollectiveAttr.txt` local object `[rsp+0x3E8]` -> `[rbp+0xA8]` -> parser `0x140CCDFB0`, 2-column regex `0x141CD18F8`.
  - `EssenCollectiveRequiredCondition.txt` local object `[rsp+0x408]` -> `[rbp+0xC0]` -> parser `0x140CCFF80`, 3-column regex `0x141CD19C8`, header `[columnNum Max Over]`.
- This corrects the earlier broad grouping: shared initialization does not mean one parser. The two 3-column parsers are distinct entrypoints; shared regex/header does not establish same output structure. The EssenCollectiveAttr parser is separately 2-column.
- Static parser-body review did not yet prove direct insertion into global tree `0x14298A300` or TLS context `+0x08`. Continue parser-specific tracing and look for an explicit handoff/insertion edge.
- Updated report section 28 and continuity docs only. No production source, opcode mapping, SQL/schema/migration, runtime configuration or DB changed. No Build/runtime/packet/live-client test.


## 2026-12-16 — Collective parser output structures traced beyond regex dispatch

- Followed `0x140CCDFB0` through its actual row writes. It converts the two CSV fields with CRT atoi; for positive first-column values, divides by 10 for an ordered-map key and uses abs(value)%10 as a one-based vector slot. It finds/inserts through `0x1403CA410` in the loader object's +0x80 tree, ensures a three-element vector through `0x140220060`, and stores the second integer in the selected slot. This is a loader-object-owned keyed three-slot table, not a proven Type155 registry.
- Followed `0x140CCD270`'s separate update path: it searches a tree reached via loader-object +0x20, then updates a matched payload field at +0x118 via `0x140048940`. This is distinct from the +0x80 EssenCollectiveAttr table.
- These are output-structure proofs, not semantic labels. Neither body establishes a direct write to global tree `0x14298A300`, TLS context +0x08, or Type155's 0x24-byte State Map source records. Keep source-column meanings and downstream consumers open.
- Updated report section 29 and continuity notes only. No production Server source, opcode mapping, SQL/schema/migration, runtime configuration or DB changed. No Build/runtime/packet/Live Client test.
- Next: trace readers of the loader object's +0x20 and +0x80 members; separately trace the RequiredCondition parser's resource outputs and identify the global Type-3 registry insertion/owner. Do not merge these resource tables based on common dispatcher ownership alone.


## 2026-12-16 — Emblem mission-info resource loader identified as a separate path

- Located the exact Client resource `script/mission/EssenEmblemMissionInfo.txt` and its loader `0x141045E60`, called by the Emblem-manager initialization path `0x141043B80`. That initializer sets up ordered-tree sentinels at manager offsets +0xD0 and +0xE0; surrounding diagnostic strings identify the class family as `CTREmblemManager`.
- The loader checks for exactly seven row tokens, parses multiple integers through CRT atoi, inserts the primary parsed key (EBX) into manager tree +0xD0 with a 24-byte payload, and builds a second keyed index in manager tree +0xE0 using the value at local +0x54 as key and +0x50 as the update value.
- This gives a concrete Emblem-specific resource/index chain, separate from `EssenCollectiveAttr.txt`, `ScriptCollectiveAttrConditionDesc.txt`, and `EssenCollectiveRequiredCondition.txt`. The two Emblem indexes are not proven to be global Type-3 registry `0x14298A300`, TLS context +0x08, or Type155's 0x24-byte State Map records. Keep their schemas and consumer paths unresolved.
- Added report section 30 and continuity notes only. No production Server source, opcode mapping, SQL/schema/migration, runtime configuration or DB changed. No Build/runtime/packet/Live Client test.
- Next: identify readers of CTREmblemManager fields +0xD0/+0xE0 and determine whether any descriptor or condition pointer flows from those records into `0x140CB7B10` or the global Type-3 registry. Maintain the separation until an explicit data-flow edge is found.


## 2026-12-16 — Emblem +0xE0/+0xD0 indexes linked to recursive condition evaluator

- Identified consumer `0x141048740` for Emblem-manager +0xE0. It finds a keyed entry, iterates its DWORD vector, and resolves each value through helper `0x1410477D0`, which looks up the same manager's +0xD0 tree. This links the two indexes created by `EssenEmblemMissionInfo.txt` loader `0x141045E60`.
- In the +0xD0 record path where payload +0x0C is `0xFFFFFFFF`, the consumer follows payload +0x10 to an object whose +0x98 member is a DWORD vector. Nested IDs are resolved through a further Client-side index; a matched record of kind 0x0C yields a DWORD at +0x10 which is passed to `0x141047460`.
- `0x141047460` searches Emblem-manager +0x10 by that DWORD; its payload +0x28 supplies a secondary key at +0x3C. It obtains a secondary object via `0x140031CD0`, looks up that key in the object's +0x20 tree, unwraps Type-3 descriptor child +0xB0 when kind +0x20 equals 3, and invokes `0x140CB7B10` (recursive condition evaluator).
- Caller `0x141041A50` uses Emblem manager singleton `0x141043A30`, calls `0x141047460` with an ID stored at caller object +0xA0, and calls `0x141048740` with that same ID. This ties the helper chain to the Emblem manager's operational path.
- This is the first direct Client dataflow connecting Emblem-manager indexes to the recursive condition evaluator. It still does not prove all entries are Emblem conditions, the semantic labels of fields/keys, or a connection to global Type-3 registry `0x14298A300`, TLS context +0x08, or Type155 State Map writer `0x141602530`. Keep the separate secondary-object +0x20 descriptor tree distinct from the global registry and State Map.
- Report section 31 and continuity notes updated only. No production Server source, opcode mapping, SQL/schema/migration, runtime configuration or DB changed. No Build/runtime/packet/Live Client test.

## 2026-12-16 — Emblem mission row/index schema refinement

- Re-traced the full 0x141045E60 loader and Emblem consumer routines. Seven tokens are required; token indexes 3, 4, 5, and 6 are converted via atoi into local values.
- Confirmed +0xD0 is keyed by token 3. Its payload DWORD order is token 3, token 5, token 4, token 6 at +0x00/+0x04/+0x08/+0x0C. +0x10 is a separate runtime pointer field.
- Confirmed +0xE0 is keyed by token 5 and its vector appends token-3 IDs. This is now a concrete structural relation: token 5 -> token-3 ID vector -> +0xD0 records.
- 0x1410477D0 lazily resolves payload +0x10 when null and payload +0x00 is nonzero. 0x141048740 uses payload +0x0C: 0xFFFFFFFF follows +0x10 to an object +0x98 DWORD vector, resolves nested IDs, requires nested record kind 0x0C, then passes its DWORD +0x10 to 0x141047460 / Type-3 evaluator. Value 1 changes a count threshold; other values enter a separate manager lookup path.
- 0x1410481F0 is a related predicate: payload +0x0C == 0 returns true; otherwise payload +0x04 is used to search +0xE0 and referenced records are checked against another manager tree (including node +0x30 == 2).
- Token indexes 0–2 and semantic field names remain unknown. No production Server source, opcode mapping, SQL/schema/migration, runtime configuration or DB changed. Static binary analysis only; no Build/runtime/packet/Live Client test.
## 2026-12-16 — Type-3 wrapper and evaluator node-kind distinction

- Re-disassembled 0x140CB7B10. The Emblem helper's kind-3 value is unwrapped through +0xB0 before entering the evaluator; it is a descriptor wrapper discriminator at this boundary, not the evaluator node kind itself.
- The evaluator dispatches on unwrapped node DWORD +0x20. Kind 4 is a recursive child-pointer container over [node+0xD0,node+0xD8). It returns true when a child recursively succeeds and child byte +0x56 is zero; otherwise continues and returns false if no child passes. Avoid assigning AND/OR or semantic meaning to +0x56.
- Non-kind-4 branches use node +0x138, discriminator 0x438, other trees and shared state helpers; full kind mapping remains open. Keep descriptor kind 3, evaluator kind 4, and external Type155 condition IDs distinct.
- No production source, opcode mapping, SQL/schema/migration, runtime config or DB changed. Static binary analysis only; no Build/runtime/packet/Live Client test.
## 2026-12-16 — Type155 State Map input record layout

- Re-disassembled 0x141602530 and 0x141287BB0. Writer takes condition type in DX and source vector in R8, resets the type slot, then rebuilds it from source records.
- Types 55–200 map directly to shared-context base + type*0x30; 201–222 use the separate +0xA78 area and normalized slots 55–76. Type155 is in the direct range.
- Builder copies 0x24-byte records, indexes them by DWORD at +0x06, and stores each record's copied-vector index in ordered-tree node +0x28 (key at node +0x20). Duplicate-key handling also reads record +0x1A, semantic meaning unresolved.
- Function pointer 0x141602530 is at entry 20/+0xA0 in array 0x141F52960. No direct CALL xref; array owner/dispatcher and R8 producer remain unknown.
- Confirmed no proven dataflow edge from Emblem loader's 24-byte +0xD0 payload / +0xE0 index into this separate 36-byte State Map record vector. No production Server, opcode mapping, SQL/schema/migration, runtime config or DB changed. Static disassembly only; no Build/runtime/packet/Live Client test.
## 2026-12-16 — Emblem evaluator to per-type State Map bridge

- Followed 0x140CB7B10's helper calls and confirmed the qualifying non-kind-4 leaf path calls 0x1412889F0 with shared state context and node DWORD +0x1C.
- 0x1412889F0 searches secondary object +0x20 by that key, unwraps a kind-3 descriptor via +0xB0, and forwards descriptor WORD[0] plus DWORD[+0x1C] to 0x141288820.
- 0x141288820 selects the State Map slot from descriptor WORD[0], finds the record by descriptor DWORD[+0x1C] using 0x141287860, then mutates record +0x1A and sometimes byte +0x22 based on descriptor +0x55/+0x56/+0x8A. 0x141288B00 reads the same map record and can test +0x1A > 0.
- 0x141287860 returns the actual 0x24-byte record from the slot vector using the map node's +0x28 index; the record key is DWORD +0x06. This closes the descriptor -> condition type/key -> State Map record consumer chain.
- Emblem helper 0x141047460 obtains a Type-3 descriptor from the same secondary object +0x20 tree and enters evaluator 0x140CB7B10. This establishes Emblem -> evaluator -> State Map consumer-side dataflow. If descriptor WORD[0] is 155, it routes to direct slot base +155*0x30; no specific Emblem row/action is proven to supply 155 yet.
- Upstream source-vector producer for writer 0x141602530 is still unknown. No production Server source, opcode mapping, SQL/schema/migration, runtime config or DB changed. Static binary analysis only; no Build/runtime/packet/Live Client test.
## 2026-12-16 — Individual State Map record processor

- Identified pointer-array entry 22 (+0xB0 from 0x141F52960) as 0x141602EC0. It consumes one 0x24-byte record, resolves its DWORD +0x06 key in secondary object +0x20 tree via 0x140031CD0, unwraps kind-3 descriptor +0xB0, and reads descriptor string-like +0x28 with record DWORD +0x1A passed to 0x1418D90D0.
- It reads condition type WORD[record], selects per-type slot using same 201–222 normalization, and calls 0x141287D80 to insert/copy the 0x24-byte record into State Map. Later branches inspect +0x1A, +0x22 and WORD +0x02; meanings remain unresolved.
- Batch rebuild 0x141602530 is pointer-array entry 20 (+0xA0). Both paths share the 0x24-byte record layout, key +0x06 and shared State Map context. Exact dispatch owner and batch R8 source vector remain unknown.
- 0x141602EC0 and Emblem helper 0x141047460 both access secondary object +0x20 via 0x140031CD0 and use the same kind-3/+0xB0 descriptor convention. This strengthens the shared Type-3 registry link, but does not prove a specific Emblem row/action supplies Type155.
- No production source, opcode mapping, SQL/schema/migration, runtime config or DB changed. Static binary analysis only; no Build/runtime/packet/Live Client test.
## 2026-12-16 — CClientItemList owns the shared Type-3 registry

- Followed 0x140031CD0: TLS-mediated lazy accessor returns static object base 0x14298A2E0 and initializes it via 0x140CBDAA0 when required.
- Initializer writes vftable 0x141E80C70 and creates multiple RB-tree sentinels. Object +0x20 root is 0x14298A300. RTTI Complete Object Locator for that vftable resolves TypeDescriptor `CClientItemList`.
- Corrected earlier uncertainty: the secondary object's +0x20 tree used by Emblem helper 0x141047460, State Map helpers 0x141288820/0x1412889F0/0x141288B00, and individual record processor 0x141602EC0 is exactly global tree 0x14298A300 (CClientItemList +0x20).
- CClientItemList method 0x140CC5180 searches +0x20 and unwraps kind-3 descriptor +0xB0 before reading descriptor +0x98 bit 6. 0x140CBCE0E is another consumer path through 0x140CC5800 and evaluator 0x140CB7B10.
- This supersedes Section 31's former 'not proven same as global tree' boundary. The separate TLS context from 0x1419708C0 / 0x142B665B0 +0x08 remains distinct. Population routine for CClientItemList +0x20 still unknown; RequiredCondition parser outputs are not yet connected.
- No production source, opcode mapping, SQL/schema/migration, runtime config or DB changed. Static disassembly/RTTI only; no Build/runtime/packet/Live Client test.


## 2026-12-17 — Excluded the named _loadItemDesc path as proven global Type-3 registry writer

- Re-materialized `trgame_unpacked(1).exe` from Library and rechecked SHA-256: `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`.
- Verified working branch `work/r187237-room-inner-opcode-compat` is identical to recorded HEAD `ce8e582145165a7cc0084737c3e0ab4a03b82317`; comparison against base `897a2139ac7ae02c20bffc37b9fe5fba35598d77` remains ahead 78 / behind 0. A recent commit returned by default-branch commit search belonged to `main`, not this work branch.
- Followed diagnostic string `CClientItemList::_loadItemDesc duplication!!! itemNum=[%d]` to function `0x140CC1520`, whose pdata extent is `0x140CC1520..0x140CC342E`.
- Function saves RCX as R13 and RDX as RBX, parses its input, and builds/updates nested ordered trees under its own `R13+0x30` structure and temporary local objects. It calls local tree insertion helper `0x14002A880`; the path also uses `0x140CE75B0`, `0x140CE76E0`, and `0x140CE9030`.
- No `0x140031CD0` call or direct reference to `0x14298A300` occurs in the inspected function body. The path therefore cannot currently be identified as the writer of CClientItemList singleton member +0x20. Its local trees are distinct from the global Type-3 registry.
- This is a negative finding only: other CClientItemList loading paths may still populate the global registry. The actual writer remains open.
- Type155 State Map batch writer `0x141602530` still receives its source vector in R8; its upstream producer and the dispatch owner for pointer-array entry 20/+0xA0 remain unresolved.
- No production Server, opcode, SQL/schema/migration, runtime configuration or DB edits. No build, runtime, packet or Live Client test.


## 2026-12-17 — Confirmed dispatch table slots and another Type-3 consumer

- Verified raw qwords in the PE image: table base `0x141F52960`, slot +0xA0 at `0x141F52A00` is exactly `0x141602530`, and slot +0xB0 at `0x141F52A10` is exactly `0x141602EC0`. This confirms the previously documented slot arithmetic at the byte level; it does not identify the table owner or any indirect caller.
- Inspected neighboring method `0x1415EEED0`: it calls `0x140031CD0`, searches `CClientItemList+0x20` using the supplied ID, unwraps kind-3 descriptor payload through +0xB0, checks descriptor WORD[+0x02] (including value 0xB1), and invokes follow-up subsystem methods. It is a registry consumer, not evidence of population.
- The search therefore adds another confirmed reader but leaves the registry writer and State Map R8 vector producer open. Focus remains on dataflow into global-tree insertion and the indirect dispatch callsite.
- Static disassembly only; no Server/SQL/build/runtime/packet changes or tests.


## 2026-12-17 — Rejected a superficially matching +0xA0 callsite as Type155 batch-writer evidence

- A broad scan of indirect calls through `[vptr+0xA0]` found a superficially promising call at Client VA `0x1407A1303`: it passes a DWORD in EDX and a qword loaded into R8, superficially resembling the signature of State Map batch writer `0x141602530`.
- Tracing the surrounding control flow exposed a diagnostic string at `0x141D80908`: `CNetClientManager::Server_SHU_PROTOCOL`. The enclosing code is part of a Server_SHU protocol deserialization/dispatch path. The qword passed in R8 is read from the stream into local `[rbp-0x80]`; this does not establish that it is a pointer to a vector of 0x24-byte State Map records.
- The call obtains its dispatch object through `[r14+0x98B0]`, then reads that object's first qword as a vptr. No evidence ties that vptr to the pointer array at `0x141F52960`; matching the virtual slot offset alone is insufficient. Therefore `0x1407A1303` is **not accepted** as a caller of `0x141602530`.
- A scan of other `call [rax+0xA0]` sites found many unrelated calls with scalar arguments or R8 zero. None in this pass provided a verified object-vptr link to `0x141F52960` plus an R8 source-vector pointer.
- The actual producer of the State Map batch vector and the dispatch owner remain unresolved. Do not reuse this false lead. Continue by establishing the caller object's vptr/table identity first, then trace the producer of its R8 argument.
- Binary SHA-256 remains `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`. Static disassembly only; no Server source, opcode, SQL/schema/migration, runtime configuration or DB changes; no Build/runtime/packet/Live Client test.


## 2026-12-17 — Excluded CClientItemList::_loadFarmItem as the Type-3 registry population path

- Followed the diagnostic string `CClientItemList::_loadFarmItem FarmItemInfo Wrong!!! ItemNum=[%d]` to function `0x140CC6670..0x140CC7748` (PE pdata extent).
- The routine parses farm-item fields into records reached through its input object's member at +0x138 (for example, parsed DWORD fields are written at record offsets +0x0C, +0x10, +0x14, +0x18, and +0x1C). It then invokes local virtual/helper paths for follow-up handling.
- The inspected function body contains no call to CClientItemList singleton accessor `0x140031CD0` and no direct reference to global Type-3 tree root `0x14298A300`. It therefore does not establish population of CClientItemList member +0x20. The +0x138 farm-item record path is a distinct data structure in this routine.
- This is a bounded exclusion, not proof that no other CClientItemList loader populates +0x20. Continue looking for a loader that demonstrably inserts into the +0x20 ordered tree or passes that root to a tree insertion helper.
- Binary SHA-256: `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`. Static disassembly only; no Server source, opcode, SQL/schema/migration, runtime configuration or DB changes; no Build/runtime/packet/Live Client test.


## 2026-12-17 — Excluded _loadItemDescEx as a proven shared Type-3 registry writer

- Followed CClientItemList diagnostic `_loadItemDescEx itemType != 1 ItemNum=[%d]` at VA `0x141E81318` to reference at `0x140CC0E83`.
- The traced loader path accesses a per-item/per-descriptor ordered tree via `[r13+0x20]`, performs key lookup, and follows its payload. It does not use the CClientItemList singleton accessor `0x140031CD0` in the inspected path.
- Bounded scan of the traced path found no direct reference to global Type-3 root `0x14298A300` and no call to `0x140031CD0`; consequently this candidate is not demonstrated to populate CClientItemList+0x20. This is a negative boundary only; other loaders may still be the writer.
- Shared Type-3 registry population and the Type155 State Map batch writer's R8 source-vector producer remain open. No production Server/opcode/SQL/schema/migration/config/DB changes and no build/runtime/packet/Live Client tests.


## 2026-12-17 — Triage of CClientItemList accessor callers and nearby tree insertions

- Regenerated a full executable disassembly from the verified binary and counted 1,863 direct callsites to singleton accessor `0x140031CD0`.
- Reviewed the six accessor-call clusters found near generic ordered-tree insertion helper `0x14002A880`. The candidates were bounded as follows:
  - `0x14012FEF0`: reads singleton +0x20, then inserts into a temporary tree owned by its input object; not the global registry.
  - `0x1405C95A0`: reads singleton +0x20 and resolves a Type-3 descriptor, then inserts into a separate tree at caller-object +0xB0.
  - `0x1405C9760`: reads singleton +0x20 but builds local temporary ordered-tree state; no insertion into the global root is shown.
  - `0x1405D02F5`: calls `0x140CE6E00`, a lookup/check path for CClientItemList +0xA0, not +0x20.
  - `0x1417DA617`: calls `0x140CC5380`, which searches an object-owned +0x30 tree and builds a temporary vector.
  - `0x1418DAED0`: accesses CClientItemList +0x148 and its nested +0x18 tree, a separate member from +0x20.
- No candidate in this triage is accepted as the Type-3 registry writer. These results are bounded exclusions for the inspected call paths, not proof that no other insertion route exists.
- The actual +0x20 writer and the Type155 State Map batch writer's R8 vector producer remain unresolved. No production code/SQL/config/DB edits or runtime tests.


## 2026-12-17 — CClientItemList virtual lookup methods separate the +0x20 registry from the +0x30 index

The RTTI-identified CClientItemList vftable at 0x141E80C70 was inspected directly from the PE .rdata bytes and its executable entries were followed. This adds a class-owned method-level boundary for the shared Type-3 registry:

- Vftable entry 0x140CC50F0 searches the tree at this+0x20 using the DWORD supplied at the input record, validates the match, checks descriptor kind DWORD +0x20 == 3, unwraps child pointer +0xB0, then copies three WORD values from descriptor offsets +0x00, +0x02, and +0x04 to caller-provided output locations. This is a direct descriptor-registry reader and exposes a three-WORD descriptor header consumed by this API; it does not establish the semantic names of those fields.
- Vftable entry 0x140CC5180 independently searches the same this+0x20 tree, performs the same kind-3 / +0xB0 unwrap, and returns bit 6 of DWORD descriptor +0x98. This corroborates the shared registry's consumer contract.
- Vftable entry 0x140CC5020 builds/resolves a three-WORD lookup key through 0x140CE57E0, then calls 0x140CC5200. The latter explicitly begins from this+0x30, not this+0x20, and performs a WORD-keyed lookup in that separate tree. This is a concrete example of why similarly shaped CClientItemList trees must not be conflated.
- The initializer path 0x140CBDAA0 still establishes the object/vftable and tree sentinels, while these methods establish reads only. None of the inspected virtual methods provides the missing insertion/population edge into CClientItemList+0x20.

This strengthens the classification of CClientItemList+0x20 as a shared Type-3 descriptor registry and distinguishes it from member +0x30. It does not identify the writer, the State Map batch dispatch owner, or the R8 vector producer. Do not infer a Type155 resource source from these methods alone.

Binary SHA-256: 9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4. Static disassembly and raw .rdata inspection only; no Server/opcode/SQL/schema/config/DB changes; no Build/runtime/packet/Live Client test.


## 2026-12-17 — Correction: 0x14002A880 is a reference-count increment, not an RB-tree insertion helper

A fresh instruction-level recheck of the executable disassembly found that the earlier investigation repeatedly described `0x14002A880` as a generic ordered-tree insertion helper. That label was incorrect and is superseded here.

- The entire body at `0x14002A880` is `inc qword ptr [rcx+0x8]` followed by `ret`. Its only established behavior is incrementing the 64-bit value at object offset +0x08; it does not compare keys, link tree nodes, or insert into an RB tree.
- Consequently, the earlier six accessor-callsite clusters selected because they were near calls to `0x14002A880` cannot be treated as a triage of global-tree insertion sites. Their other observations (which object/tree is read or separately modified) remain bounded observations, but the supposed insertion-helper evidence and the negative conclusion drawn from it are withdrawn.
- A pdata-guided scan of the PE exception-function table grouped direct calls by actual containing function. It found 18 functions containing both a call to singleton accessor `0x140031CD0` and a call to `0x14002A880`; this is now understood as accessor + reference-count activity, not accessor + insertion. The scan covered direct calls in pdata-described functions and does not cover all indirect/helper paths.
- The actual RB-tree insertion routine and the CClientItemList +0x20 writer remain unresolved. The prior claim that six selected clusters had excluded the writer is withdrawn; restart writer identification from verified tree mutation primitives and the destination tree pointer's dataflow, not from proximity to `0x14002A880`.

This correction does not change the established reader-side evidence: RTTI identifies CClientItemList; its +0x20 member is the shared Type-3 descriptor registry; Emblem and State Map consumers query it and unwrap kind-3 descriptors through +0xB0. The State Map batch writer `0x141602530` and its R8 source-vector producer also remain unresolved.

Binary SHA-256: 9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4. Static disassembly and pdata-guided call grouping only; no Server/opcode/SQL/schema/config/DB changes; no Build/runtime/packet/Live Client test.


## 2026-12-17 — Reclassification of string comparison and RB-tree replacement helpers; writer search remains open

A further pass tested the suspected helper at 0x140036910 and the generic tree operation at 0x1400E8BC0 against their complete instruction bodies. This narrows the helper search but does not yet identify the shared Type-3 registry writer.

- 0x140036910 is a lexicographic string comparator. It reads MSVC-style string length/capacity fields at +0x18 and +0x10, obtains the character buffer using the small-string/heap distinction, compares the common prefix through 0x141BD2FE8, then resolves equal-prefix results by length. It does not traverse or mutate a tree and is rejected as an RB-tree insertion candidate.
- 0x1400E8BC0 is not an insertion routine. It accepts destination/source tree wrappers in RCX/RDX; if distinct, it recursively destroys the destination's existing nodes through 0x140031E10, resets its sentinel, clears the destination count, and calls 0x140031F80 to transfer the source tree's root/extrema state. Its established role is tree replacement/move-assignment, not insertion.
- A pdata-guided direct-call scan found 11 functions that call both CClientItemList accessor 0x140031CD0 and 0x1400E8BC0. These are accessor + tree-replacement candidates, not evidence of insertion. In inspected examples, the destination is a stack-local tree (for example, 0x1412891E0) or a distinct owner member (for example, 0x14100D0B0 uses [RDI+0x990]); neither call demonstrates a write to CClientItemList+0x20.
- The previous 18-function accessor + 0x14002A880 set remains reclassified as accessor + reference-count increment. It is not an insertion-site list. The 11-function accessor + 0x1400E8BC0 set is a separate candidate list and must not be conflated with it.
- The _loadItemDesc code around 0x140CC2Fxx also provides a verified example of manual RB-tree mutation in a different owner: it allocates a node, initializes its left/right/parent/sentinel fields, then updates root/extrema links in the input object's +0x30 tree. This is a useful structural signature for future searches, but it is not the CClientItemList +0x20 destination.

Next search should follow actual node-link/root/extrema writes and prove that the destination tree pointer originates from CClientItemList+0x20. No Type-3 writer, State Map batch-vector producer, or dispatch owner is identified by this pass. No Server/opcode/SQL/schema/config/DB changes; no Build/runtime/packet/Live Client test.

Binary SHA-256: 9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4. Static disassembly and pdata-guided callsite analysis only.


## 2026-12-17 — Generic tree helper family at 0x140031ED0–0x140032080 is clone/clear, not insertion

The low-level helper family called by tree replacement at 0x1400E8BC0 was inspected instruction-by-instruction to avoid mistaking copy operations for insertion primitives.

- 0x140031ED0 recursively clones a node/subtree. It allocates a 0x28-byte node, copies the source node's key/value payload fields (including +0x1C and +0x18), assigns parent/child links, and recursively clones left and right descendants. It returns the newly cloned subtree root; it does not search for a key or rebalance an insertion.
- 0x140031F80 copies a whole tree wrapper: it invokes 0x140031ED0 on the source root, installs the cloned root, copies the element count, then walks the cloned structure to recompute the leftmost and rightmost sentinel links. It is a tree-copy operation.
- 0x140032080 / 0x140031E10 form recursive destruction/clear paths. They walk child links and release 0x28-byte nodes; they do not insert.
- These helpers explain the semantics of 0x1400E8BC0 more completely: destination cleanup + source tree deep-copy, not move-assignment by pointer stealing. Earlier shorthand calling it a tree move/transfer should be read as replacement/copy semantics; the root is cloned into the destination.
- This helper family operates on a 0x28-byte node layout and has not been connected to the 0x30-byte sentinel/descriptor nodes of CClientItemList+0x20. It is therefore not evidence for the missing Type-3 registry insertion path.
- Candidate functions calling CClientItemList accessor plus the generic allocator/tree-copy helpers remain bounded consumer/temporary-tree candidates unless destination pointer provenance proves a write to CClientItemList+0x20. The shared Type-3 writer and State Map batch-vector producer remain unresolved.

No Server/opcode/SQL/schema/config/DB changes; no Build/runtime/packet/Live Client test. Binary SHA-256: 9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4. Static disassembly only.


## 2026-12-17 — Pdata-bounded whole-text scan of CClientItemList accessor callsites

The unpacked R188607 executable was rematerialized and its SHA-256 rechecked as 9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4. A complete objdump disassembly of .text was generated for this pass. Parsing the PE exception directory (.pdata) mapped direct calls to 0x140031CD0 into containing function ranges.

- The full disassembly contains 1,863 direct call instructions to 0x140031CD0. This count is a static callsite count, not a count of unique callers or runtime executions.
- A conservative same-function filter found 34 functions that both call the accessor and contain a 0x30-byte allocation through 0x141BCE054. This is only a triage set: a 0x30 allocation may be unrelated to a tree node, and presence of an accessor does not prove the allocation is inserted into CClientItemList+0x20.
- Candidate function ranges for subsequent instruction-level triage (start..end):
  0x1402045E0..0x140204D27; 0x1402295E0..0x14022A580; 0x140299690..0x14029A23C; 0x14036B990..0x14036C4D6; 0x140436450..0x1404375C0; 0x1405AC7B0..0x1405AD3E1; 0x1405C5570..0x1405C583C; 0x1405C95A0..0x1405C9760; 0x1405CFEC0..0x1405D06DB; 0x140A7BBB0..0x140A7C42B; 0x140D87630..0x140D87D5C; 0x140D918F0..0x140D92142; 0x140DED8E0..0x140DEDEF8; 0x140E077F0..0x140E084A1; 0x140E5DD50..0x140E5E3E7; 0x140F3F040..0x140F3F9FF; 0x140F70250..0x140F70B84; 0x140FD1F30..0x140FD27B7; 0x140FDFC10..0x140FE040A; 0x140FE9D80..0x140FEA3C6; 0x1410AE060..0x1410AE6C5; 0x1411F9F80..0x1411FA97F; 0x141204EF0..0x141205779; 0x141213F90..0x1412141BA; 0x14125FAE0..0x14126007B; 0x1412AFAB0..0x1412AFED2; 0x1412AFFF0..0x1412B05BE; 0x14131DBF0..0x14131DEE1; 0x14131E3B0..0x14131EB75; 0x1413A6060..0x1413A6890; 0x1413F8050..0x1413F8440; 0x14162E630..0x14162EC32; 0x1418A0710..0x1418A0BB3; 0x1418DAE80..0x1418DB059.
- Inspected examples including 0x1405C5390..0x1405C5567 and 0x14162E630..0x14162EC32 perform Type-3 registry lookup/unwrap/evaluation rather than showing insertion into the registry. 0x1418DAE80..0x1418DB059 uses a separate tree reached through CClientItemList+0x148 and is not the +0x20 registry destination.
- No member of the 34-function triage set is promoted to a Type-3 writer based on this filter alone. The true +0x20 writer remains unresolved. The list is retained to guide future bounded inspection and avoid repeating the whole scan.

No Server/opcode/SQL/schema/config/DB changes; no Build/runtime/packet/Live Client test. Static binary analysis only.


## 2026-12-17 — Verified generic RB-tree insertion/rebalance primitive

A direct inspection of the previously unclassified call target 0x14002D220 established that it is a generic ordered red-black-tree node insertion and rebalance routine (not the earlier mistaken 0x14002A880 refcount helper).

Instruction evidence in 0x14002D220:
- Treats the tree header as RCX and insertion position/sentinel context as RDX; the candidate node is reached through RDX+0x10.
- Writes parent/child links at node offsets +0x00, +0x08, +0x10; updates tree header root/extrema; uses byte +0x18 as red/black color and byte +0x19 as sentinel marker.
- Increments tree size at header +0x08 and performs balancing rotations through 0x14002D600 and 0x14002D660.
- Therefore this is a verified generic tree insertion primitive with a node/header layout distinct from any assumption that every 0x30-byte allocation is its node.

Important exclusions from initial caller triage:
- 0x1402045E0 calls 0x14002D160, which recursively destroys/frees a subtree; it is not an insertion caller.
- 0x140C2F5B0 calls 0x14002D220 to insert into a tree header at caller object +0x40. The adjacent 0x140C2F620 routine separately queries CClientItemList+0x20 and unwraps kind-3 descriptors; adjacency does not prove that the +0x40 tree is the global Type-3 registry.
- 0x140C2D300-range code contains insertion calls and a later CClientItemList accessor call, but the inspected callsite dataflow does not yet establish that the inserted tree header is the CClientItemList+0x20 root. Keep it as a candidate, not a proven writer.

A callsite intersection scan found 2 functions where a call to 0x14002D220 occurs near a direct call to 0x140031CD0; neither is promoted to a Type-3 Registry writer without proof that the RCX tree header at the insertion call resolves to 0x14298A300 (CClientItemList+0x20). The generic insertion primitive is now identified, so subsequent work should trace its RCX argument and caller's object/root ownership, rather than search blindly for tree-link writes.

No Server/opcode/SQL/schema/config/DB changes; no Build/runtime/packet/Live Client test. Static binary analysis only.


## Pdata-bounded RB-tree insertion caller audit (2026-12-17)

The previous proximity-based candidate window around 0x140C2D300 was resolved against the PE exception directory (.pdata), so each insertion/accessor callsite is now assigned to its actual runtime-function range:

- 0x140C2D505 belongs to 0x140C2D2FC..0x140C2D580. At the insertion call, RCX is RSI and RDX is RDI. This is not the adjacent function that calls the CClientItemList accessor.
- 0x140C2D716 belongs to 0x140C2D5B3..0x140C2D732. At the insertion call, RCX is R14 and RDX is RBX.
- 0x140C2D7A9 belongs to 0x140C2D740..0x140C2D7F5. This function calls 0x140031CD0, then passes the returned object to 0x140CE5680 for a lookup (key fields include 0x17D4 and 0x47); it contains no call to 0x14002D220.
- 0x140C2F5FC belongs to 0x140C2F5B0..0x140C2F617. It explicitly sets R9 = this+0x40, loads the tree header from [R9], and calls 0x14002D220 with RCX=R9, RDX=the insertion position, R8=the key. This is an insertion into the caller object's +0x40 tree, not demonstrated to be CClientItemList+0x20.

A full pdata-bounded audit of all direct calls to 0x14002D220 found 160 callsites in 157 functions. None of those functions contains a direct call to 0x140031CD0, and none contains a direct RIP-relative reference to 0x14298A300. Therefore the prior apparent two-function proximity intersection is withdrawn. This does not rule out an indirect writer that receives a tree header from a caller or a different accessor path; it only rules out the direct same-function patterns audited here.

No Type-3 Registry writer has been proven. Continue by tracing callers/arguments into insertion wrappers and constructor/loader ownership; do not infer that any candidate tree is CClientItemList+0x20 from nearby readers. No Server/opcode/SQL/schema/config/DB changes; no Build/runtime/packet/Live Client test. Static binary analysis only.


## Additional insertion candidate: separate 0xB0 multi-tree object (2026-12-17)

A targeted scan of the 160 insertion callsites found one function whose insertion RCX is explicitly `this+0x20`: 0x14187AD70 (pdata-bounded body 0x14187AD70..0x14187B126). At 0x14187B0F0 it sets RDX to the located node and RCX to R14+0x20, then calls 0x14002D220. The function also operates on trees at this+0x10 and this+0x30, reads flags at +0x40/+0x41, and queries other per-object trees.

Its helper 0x14187AC80 lazily allocates 0xB0 bytes and initializes the object through 0x14188A710. That initializer creates multiple independent tree sentinels at offsets including +0x00, +0x10, +0x38, +0x48, +0x58, +0x68, +0x78, +0x88, and +0x98; this is structurally a separate multi-tree object allocated on demand, not evidence of the global CClientItemList singleton at 0x14298A2E0 / member root 0x14298A300. No RTTI/class identity tying this object to CClientItemList was found in this pass. Treat 0x14187AD70 as a confirmed writer for its own +0x20 tree only, not as the Type-3 Registry writer.

This narrows one apparent +0x20 insertion candidate but leaves the Type-3 Registry population path unresolved. Continue tracing candidate insertion methods' receiver ownership and callers; do not equate a generic object's +0x20 tree with CClientItemList+0x20 based on offset alone.


## Specialized RB-tree insertion helpers and resource-loader tree separation (2026-12-17)

The earlier 160-callsite audit covered only generic helper 0x14002D220. Additional targeted tracing identified specialized inline RB-tree insertion helpers; this prevents treating that callsite count as an exhaustive census of all tree writers.

- 0x140CE7320 is a specialized RB-tree insertion routine for a DWORD key. It searches a tree header reached through [RCX], allocates a 0x38-byte node, writes the key at node +0x20 and payload pointers at +0x28/+0x30, then links/rebalances the node. It is not the generic 0x14002D220 helper.
- Its four direct callers were traced:
  - 0x140CC3ADB passes a stack-local tree at [rsp+0x98], not CClientItemList+0x20.
  - 0x141973488 and 0x1419735F0 pass an object field at RBX+0x48, a separate per-object tree.
  - 0x1411FDFDE is called from 0x141213600/0x1412139A0 with object-derived arguments; its RCX at the insertion call is RDI (derived from the caller's [RSI+0x40]), not a demonstrated CClientItemList root.
- 0x140CE75B0 is a separate WORD-keyed RB-tree insertion routine. In 0x140CC1520, its caller inserts into the resource-loader object's +0x30 tree after clearing that tree through 0x140CE7570. This does not target CClientItemList+0x20.
- The resource-dispatch pipeline at 0x140CE5200 is invoked by 0x1419086D2 with RCX=RBX, the TLS resource-registry object returned by 0x1419D2E20 (base 0x142B66750), distinct from CClientItemList singleton base 0x14298A2E0.
- Within that pipeline:
  - 0x140CC1520 resets/inserts its +0x30 secondary tree using 0x140CE7570 / 0x140CE75B0.
  - 0x140CC02E0 reads/searches its +0x20 tree and updates associated payloads; no insertion into that tree was found in the function body.
  - 0x140CC3430 calls 0x140CE7320 with a stack-local tree, not the singleton root.
  - 0x140CC4110 searches its +0x20 tree and constructs a separate local tree; no write/insertion into its +0x20 tree was established.
- These resource-loader trees must not be conflated with the global CClientItemList+0x20 root at 0x14298A300. The specialized helpers add confirmed examples of other tree writers, but none of their audited callsites proves population of the Type-3 Registry.

A separate accessor/helper intersection scan (CClientItemList accessor 0x140031CD0 plus known insertion/refcount helpers) found no confirmed Type-3 writer. The strongest direct-root consumers remain readers/evaluators, including 0x141264B70 and the Emblem path; they resolve descriptors and mutate consumer-side state, not the registry tree.

Next: broaden the writer search beyond known helper names by tracing all resource-load dispatches and candidate functions that initialize/replace the CClientItemList+0x20 header or link nodes into its sentinel/root. Do not promote any resource-loader object's +0x20/+0x30 tree without receiver identity proving it is the singleton.

No Server/opcode/SQL/schema/config/DB changes; no Build/runtime/packet/Live Client test. Static binary analysis only.


## 2026-12-17 — Lobby Event continuation: raw 691 callback audit

- Re-verified current branch HEAD before research: `e9ab389e7fba741439d052b71f6f2c355987a59a`.
- Rechecked the R188607 Client SHA-256: `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`.
- Refined `GET_AVATAR_ITEM_ONE_ACK` raw-691 callback consumption: Client callback VA `0x141602EC0` reads item record fields at offsets +0x00, +0x02, +0x06, +0x1A and +0x22; +0x06 is used as a Client item-descriptor-registry lookup key. The Server serializer emits a 36-byte record with matching field widths/order for the known NetItemInfo fields.
- Important unresolved point: raw-691 dispatch reaches a callback-forwarding block, but this pass did not prove the exact byte-parser-to-callback data-flow or whether a count/header precedes the record. Do not claim the complete wire contract or change the serializer until that link is closed.
- Updated `reports/R188607/R188607_Lobby_Event_Foundation_Audit.md` with the evidence and boundary. No Production Server code, opcode map, SQL/schema/migration, runtime configuration, or DB changed. No build or live Client test was performed.
- Active foundation remains **Rank 1 — Lobby Core + Lobby Event**. Rank 2 has not started.


## 2026-12-17 — Lobby Event current-branch dispatch revalidation

- Re-fetched current EventChannel-related source on `work/r187237-room-inner-opcode-compat`; source blob identities and findings are recorded in `reports/R188607/R188607_Lobby_Event_Foundation_Audit.md`.
- Confirmed the effective raw615 Collection Helper list path: RX candidate raw615 -> logical1747; `ClientConnection` default dispatch calls `PackedAckMap` before `LobbyUnhandledHandle`; the first-stage map sends logical1976 with one zero DWORD. The Client raw312 parser interprets this as count=0, so the Server currently returns an empty Helper progress map. The later ignored case is shadowed.
- Confirmed the raw1651 Reward Step request has no R188607 RX mapping and falls through identity to logical1651, which is the unrelated legacy `eServer_DOLIMPAN_RECEIVE_REWARD__ACK` enum. There is no Reward Step dispatch case. Keep it separate from both Dolimpan REQ and generic MissionGiveReward.
- Revalidated Daily Mission raw1033's 9-byte Client body vs the legacy Anniversary Int32+UInt8 parser and raw399 response mismatch. Revalidated Season Pass raw1199 UserInfo structural pairing and the separate raw1000 reward-claim gap.
- No production code, opcode approval/mapping, SQL/schema, runtime configuration, or DB changed. No Release build, runtime, packet capture, or live Client test was performed. Rank 1 remains active; Rank 2 has not started.
- Audit update commit: `a587885b230233238368c3ce7e347b36550217e3`.


## 2026-12-17 — Event mission protocol family separation

- Revalidated ordinary Collection Mission raw1647 -> logical1083 -> `Mission.Handle_CollectionMissionInfo`: one Int32 type input; sends `CollectionMissionInfo_ACK` for both known and unknown type values. This is not Collection Helper raw615 -> logical1747, whose current PackedAckMap path returns an empty count-zero map.
- Revalidated ordinary OneDay Mission raw1186 -> logical1848 -> `Handle_GetUserDailyMissionInfo` (count + Int32 list -> `GetUserDailyMission_ACK`) and finish-count raw1431 -> logical1484 -> `Handle_GetDailyMissionFinishedInfo`. These are distinct from EventChannel Renewal GetBtn raw1033 and Daily Event Mission status raw1123.
- Updated the Lobby Event audit with the separation and implementation guard. No production code, opcode table, SQL/schema, runtime configuration, DB, build, or live Client test changed/performed.
- Audit update commit: `abe32fad04b2ed52a3fca1e7200ca13959b9d243`.


## 2026-12-17 — New Season Pass UserInfo data-path audit

- Re-read active branch `CompetitionEventHandle.Handle_NewSeasonPassUserInfo`, `LoadNewSeasonPassRows`, and `NewSeasonPass_UserInfoAck` together.
- Confirmed raw1199 -> logical1805 handler ignores request body, loads rows by authenticated UserNum, then sends the raw1330-compatible serializer (logical1723). The SQL projection includes Point, UsePeriod and AccEnable, but the wire record intentionally omits them; wire row remains Kind/Group/FreeLvl/PlusLvl/StartMs/EndMs/nestedCount=0.
- Confirmed the query joins reward state only for group 1 (matching the selected Client resource's NewSeasonPassGroup=1, but actual DB validity remains unknown) and selects rows by active period, existing point row, or hardcoded kinds 12/13/14.
- Confirmed SQL exceptions are caught and converted into an empty row list; handler still emits a success-shaped count-zero ACK. This can mask DB/schema errors from the Client, although no current DB failure is asserted.
- Confirmed invalid/zero/reversed event times are replaced with a broad 2025–2037 window and Free/Plus levels are directly cast to byte; actual DB types/values and authoritative event windows remain unverified.
- No production source, opcode mapping, SQL/schema, runtime configuration or DB changed. No build/live Client test performed.
- Audit commit: `ac9d9d03e5d20daededa5f92eb78f466c65c4c75`.


## 2026-12-17 — GET_AVATAR_ITEM_ONE TX/RX mapping activation cross-check

- Verified the active branch ref through GitHub Git Data: `work/r187237-room-inner-opcode-compat` points to commit `091a22c8fef92187bcde11bb09ec616966bacff4` before this documentation update.
- Re-read `R188607OpcodeTable.cs`, `R188607BroadTestMappingSet.cs`, `ProtocolProfile.cs`, `OpcodeTxResolver.cs`, `ClientConnection.cs`, and `GET_AVATAR_ITEM_ONE_ACK.cs` at that branch.
- Confirmed raw542 -> logical1324 and raw691 -> logical587 are table candidates. Conservative approved RX/TX lists are empty. Broad mapping mode derives inverse TX pairs from all non-identity table rows, and the ClientConnection outer send path applies `Profile.Tx.Resolve`; therefore the configured broad-mapping mode activates logical587 -> raw691 and raw542 -> logical1324. Conservative manifest mode leaves them untranslated.
- The existing ACK serializer writes a 36-byte item record after logical opcode587. The previous Client callback trace matches several field offsets, but exact raw691 parser framing/count-prefix and parser-to-callback ownership remain unresolved.
- No production source, opcode approval, SQL/schema/migration, runtime config, or DB changed. No build/runtime/live Client test performed. Rank 1 remains active; Rank 2 has not started.
- Audit update commit created in this pass: `f5bfbbad284a6ed2fe22b4cdd8866d5a385f5054`.


## 2026-12-17 — EventChannelRenewal viability gate revalidation

- Revalidated the Client bootstrap and main receive-dispatch findings against the current Lobby Event audit. EventChannelRenewal UI resource loading is confirmed, but its seven named generic ACK candidates (450, 748, 927, 1007, 1237, 1277, 2036) all route to the main dispatcher's Unknown fallback. The inspected outbound immediate-operand pass did not establish network-submitted builders for the seven named generic requests (726, 799, 1070, 1227, 1579, 1797, 1811).
- Positive controls: raw2170 TR Auction, raw1330 Season Pass UserInfo, and raw1743 Season Pass Reward have dedicated receive parsers. Keep Auction (2170), Stock Exchange (2168), generic EventChannel candidates, and legacy Mission/Collection routes distinct.
- Decision: do not implement generic EventChannel request/ACK handlers or approve mappings from enum names alone. Continue with concrete Lobby navigation and Client-proven nested Auction / Season Pass paths; first establish a real UI action -> request serialization -> network send for any generic candidate before implementation.
- Static revalidation only. No production source, opcode mapping/approval, SQL/schema/migration, runtime config, or DB changed. No Release build or Live Client test. Rank 1 remains active; Rank 2 not started.
- Audit update commit: `f977ab592f5f6e336db08cbe3d1b655df2ff1ec0`.


## 2026-12-17 — EventChannelRenewal TR Auction / Server collision gate

- Confirmed R188607 EventChannelRenewal Auction UI reaches named TR Auction request builders; outer raw 2170 carries nested request commands 4/6/8/10/12/14, with receive ACK commands 5/7/9/11/13/15.
- Parser read-shapes: ACK 9/11/13/15 have a DWORD status; ACK 5 has conditional 8-byte data for status 1 or 6 plus trailing 4+8 bytes; ACK 7 has a DWORD count, 21-byte entries, and trailing 4+8 bytes. Do not fabricate empty ACKs for the variable/structured responses.
- Re-fetched active branch source confirms raw 2170 currently identity-resolves to logical 2170, which is the legacy Thank Offering protocol switch. Existing raw2162→logical2170 mapping must remain unchanged.
- Safe future boundary: dedicated R188607 raw2170 interception before legacy dispatch, separate TR Auction nested parser/ACK serializers; never route raw2170 through Thank Offering and never steal raw2162.
- Server data/persistence/business semantics and complete Auction ACK schemas remain incomplete. No production code, mapping, SQL/schema, config or DB changed; no Release build or Live Client test.
- Rank 1 remains open; structure remains 3/6. Rank 2 not started.


## 2026-12-17 — TR Auction RX/TX collision-safe transport proof

- Confirmed ClientConnection resolves raw RX through Profile.Rx before the ordinary logical switch. R188607 raw2162→logical2170 is Thank Offering; raw2170 currently identity-falls to the same legacy switch. A future R188607-only raw2170 intercept must run before Rx.Resolve, preserving raw2162 unchanged.
- Confirmed broad mapping derives TX inverse pairs from all non-identity table rows, so logical2170→raw2162. A TR Auction ACK sent through ordinary SendAsync would therefore be rewritten to Thank Offering raw2162.
- Existing SendAsyncRaw calls EncryptPacket(payload,false), bypassing outer TX remap while retaining transport framing/encryption; this is the correct future seam for raw2170 Auction ACKs after schemas/semantics are proven.
- Documented architecture/test contract in Lobby Event Foundation Audit. No production code, mapping, SQL/schema, config or DB changed; no Release/live test. Rank 1 open, structure 3/6.


## 2026-12-17 — Lobby Event UI resource-reference re-audit

- Rematerialized and revalidated the R188607 executable (50,590,720 bytes; SHA-256 `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`); generated a fresh .text disassembly.
- Confirmed exact UI resource path `script/EventChannelRenewal/Main/EventChannelRenewalUI.data` at VA `0x141CE40D8`, with control/class string `EventChannelRenewalUI` at `0x141CE40C0`.
- The path literal is referenced by three pdata-bounded code regions: `0x1401F28E0..0x1401F3933`, `0x1401F5FF0..0x1401F68D4`, and `0x1401FAB60..0x1401FB0EA`. Each copies the 0x3A-byte path into a local string/object. Also confirmed Lobby visual identifiers `EventMainImg`, `LobbyEvent`, and `gui\\lobby\\event.png`.
- These references corroborate compiled UI-resource paths but do not prove Lobby click callback → EventChannelRenewal UI transition or complete bootstrap. Do not mark Lobby Navigation complete; structural inventory remains 3/6 and Rank 1 remains open.
- Static audit only; no production code, opcode mapping, SQL/schema, config or DB changed. No Release build or Live Client test.
- Audit commit: `ff0c6f402325a0873f6de6e6c47e864265018f6a`.


## 2026-12-17 — LobbyEvent control and EventChannelRenewal class trace (with VA correction)

- Revalidated the R188607 executable artifact (50,590,720 bytes; SHA-256 `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`).
- Corrected the previous note's address attribution: the literal `script/EventChannelRenewal/Main/EventChannelRenewalUI.data` begins at VA `0x141CE34D8`, not `0x141CE40D8`. The latter is pointer/vtable-like read-only data; ranges 0x1401F28E0, 0x1401F5FF0, 0x1401FAB60 are not path-string xrefs and must not be cited as such.
- Confirmed Lobby strings `gui\\lobby\\event.png` (0x141ED5E60), `EventMainImg` (0x141ED5E78), and `LobbyEvent` (0x141ED5E88). Function 0x141069550..0x141069B84 constructs these controls in switch cases 26/27; the actual LobbyEvent control-name reference is at 0x14106975F and event.png asset copy at 0x14106979B. Higher-level dispatcher 0x141626490..0x1416266E1 calls the constructor at 0x141626518 with the Lobby-owned subobject [rdi+0x3EA8].
- Confirmed EventChannelRenewal class registration routine 0x1401EB7A0..0x1401EBA9E references `CTREventChannelRenewalUI::community_onRecvJoinMe` at 0x141CE3398 and passes class ID 0xE1 to helper 0x1419D01C0; it also checks entries 0xFA2 and 0xFA3. 0xE1 is a class-registration ID, not a network opcode.
- Confirmed the real resource path reference at 0x1401EBF00 inside routine 0x1401EBB50..0x1401EC55C, referencing path literal 0x141CE34D8. This separately establishes the EventChannelRenewal UI resource-loading path.
- The LobbyEvent control and EventChannelRenewal class/resource paths are independently proven, but the click/command binding connecting them remains missing. Do not mark Lobby Navigation complete; structure remains 3/6 and Rank 1 remains open.
- Static binary analysis only; no production source, opcode mapping, SQL/schema, config or DB changed. No Release build or Live Client test.
- Audit update commit: `1d9ec535bd6ae09fd42c136e9cc59067a94721d8`.


## 2026-12-17 — EventChannelRenewal active manifest / Auction menu boundary

- Inspected the extracted R188607 resource manifests: EventChannelData selects channel entry 3 (2023_DimensionTryOut) and declares `StartEventChannel=false`; Main UI and Lobby manifests also select entry 3.
- The selected EventChannelCategory set 3 contains Lobby, Daily Mission, Season Pass, and Collection entries only; it has no Auction category entry.
- Auction resource manifests exist separately, but `eventchannelauction.data` and `eventchannelauctionresult.data` select presentation config 2 pointing to 2025 Atelier GUI assets. This does not establish that Auction is reachable through the currently selected LobbyEvent/EventChannel category path.
- Treat the false start flag's precise behavior and the channel/Auction config mismatch as unresolved until actual executable callsites/runtime state are traced. Do not patch either config or infer a navigation path.
- This is static resource-manifest inspection only. No production source, opcode mapping, SQL/schema, runtime config, or DB changed; no Release build or Live Client test. Lobby Navigation remains incomplete, structure remains 3/6, Rank 2 not started.


## 2026-12-17 — LobbyEvent / EventChannelRenewal VA re-audit

- Recomputed R188607 PE section mapping. The .rdata raw-file-to-VA delta is +0xC00; earlier raw-offset-as-VA references in the Lobby/Event audit were wrong and have been superseded in `reports/R188607/R188607_Lobby_Event_Foundation_Audit.md`.
- Correct LobbyEvent construction: `gui\\lobby\\event.png`, `EventMainImg`, `LobbyEvent`, and `EventTextImg` map to VAs 0x141ED6A60/0x141ED6A78/0x141ED6A88/0x141ED6A98. Helper 0x1410761F0 is called from CTRLobbyUI setup method 0x14123C0A0. The previously cited 0x141069550 helper is unrelated SnowQueen Join UI and is withdrawn as LobbyEvent evidence.
- CTRLobbyUI command handling confirms a generic `Popup_` prefix route; suffix `PierootPartyBtn` loads `script\\jsonEventPageInfo.txt` and legacy GUI path `gui2\\PierootParty\\Lobby\\PierootParty_Lobby.gui`. This is a candidate legacy event-popup path, but the missing `gui\\lobby\\lobby.gui` resource prevents proving that the LobbyEvent control is bound to `Popup_PierootPartyBtn`.
- `EventChannelBtn` is a separate Lobby control from `LobbyEvent`. Its inspected handler does not directly call the CTREventChannelRenewalUI factory.
- CTREventChannelRenewalUI RTTI, primary vtable, constructor, and resource path are confirmed independently. Resource path VA is 0x141CE40D8 and is referenced by functions 0x1401F28E0, 0x1401F5FF0, and 0x1401FAB60. Factory/state paths instantiate the class, but no LobbyEvent-to-factory edge is proven.
- Withdraw prior attribution of class ID 0xE1 to CTREventChannelRenewalUI; the earlier claim depended on the bad VA mapping and is unverified.
- No production code/opcode/SQL/database changes, Release build, runtime test, or live Client test.


## 2026-12-17 — LobbyEvent period-gate trace

- Re-read the exact R188607 LobbyEvent control constructor and helper. Constructor 0x1410761F0 calls name-specific helper 0x1410765C0 with `LobbyEvent`; the matching branch builds period bounds from raw tokens `20060929000000` through `20061014000000`, compares the current time value, and returns a Boolean used before visual update calls.
- This is a compiled period/visibility gate, not a click binding. Do not infer Gregorian/timezone semantics or current visibility without confirming parser and clock source.
- The generic CTRLobbyUI command handler supports `Popup_` and `PierootPartyBtn` routes, but the research tree lacks generic `gui\\lobby\\lobby.gui` action-binding data. Global repository search did not locate it. Thus no proof that LobbyEvent dispatches `Popup_PierootPartyBtn`, opens CLobbyEventPopupDlg, or opens CTREventChannelRenewalUI.
- Audit updated with the new period gate and explicit evidence boundary. No production code, opcode, SQL/schema, config, DB, build, runtime, or live Client changes/tests.
- Rank 1 remains open; structural inventory remains 3/6.


## 2026-12-17 — LobbyEvent date parser and clock-source confirmation

- Disassembled date parser 0x141939F00 called by the exact LobbyEvent branch. It validates a 14-digit YYYYMMDDHHMMSS token, decodes date/time fields, validates month 1–12 and time fields 0–59, and converts through a Windows time-conversion API. Full month-specific day validation and timezone policy are not established.
- Traced current-time acquisition: helper 0x140ECD820 returns a lazy-initialized clock object. When active, its base/offset/rate/clamp fields produce the current internal time; when inactive, the LobbyEvent helper uses fallback 0x1400374D0, which obtains Windows system FILETIME and converts it to the internal scale. The live active/inactive branch and timezone are not known.
- The LobbyEvent period comparison is inclusive: lower-bound > now or upper-bound < now returns false. Constructor 0x1410761F0 calls visual-update routines 0x141076510 and 0x141076560 only when the helper returns true. This proves a date gate on follow-up UI updates, not actual rendered visibility or click binding.
- Updated the Lobby/Event audit with parser, clock, and comparison semantics. Still no generic Lobby GUI action-binding resource, so the LobbyEvent-to-command/UI transition remains unresolved.
- Static executable analysis only. No production C#, opcode mapping, SQL/schema/migration, config, database, Release build, runtime, or Live Client changes/tests. Rank 1 remains open; structural inventory remains 3/6.


## 2026-12-17 — Generic Lobby GUI resource-path load found in R188607 executable

- A byte-string scan found gui\\lobby\\lobby.gui at raw offset 0x1EF9618, VA 0x141EFA218 after applying the verified +0xC00 PE mapping delta.
- Xref at 0x14123C4B3 in Lobby UI setup copies the path into a string object and calls resource loader/helper 0x1413E1CA0 at 0x14123C4F0. Its returned object is stored at [rsi+0xF90]. This confirms the Lobby initialization flow requests/loads the generic Lobby GUI resource.
- The same Lobby UI class initialization sequence calls the LobbyEvent control constructor at 0x14123D5B3. This correlates Lobby GUI loading and LobbyEvent construction in the same setup flow, but it does not disclose the GUI action binding.
- Correction: the executable contains a referenced path string/load call; what remains missing is the extracted gui\\lobby\\lobby.gui serialized contents/action-binding data. The research repo still has no matching extracted resource. Do not infer LobbyEvent -> Popup_PierootPartyBtn, CLobbyEventPopupDlg, or CTREventChannelRenewalUI.
- Audit/worklog updated. No production source, opcode mapping, SQL/schema/migration, runtime config, or database changed. No Release build/runtime/Live Client test. Rank 1 remains open; structure remains 3/6.


## 2026-12-17 — StartEventChannel automatic UI-routing semantics resolved

- Traced the EventChannelRenewal manager singleton at global 0x142B045F0 (vtable 0x141CE3650), initialized by 0x1401E9840. It loads script/EventChannelRenewal/EventChannelData.data and reads boolean key StartEventChannel (key VA 0x141CE3200; path VA 0x141CE3218).
- The parsed flag is stored at manager offset +0x39 (global 0x142B04629). Transition routine 0x141653447 reads that byte: true calls CTRNetPlayManager::openEventChannel at 0x14164CF00; false calls CTRNetPlayManager::openLobby at 0x14164CE90.
- openEventChannel constructs CTREventChannelRenewalUI via 0x1401F2550 and installs it as current UI. Thus StartEventChannel is an automatic initial UI-routing switch, not an established manual-entry lock.
- The selected R188607 EventChannelData manifest sets StartEventChannel=false, so the automatic transition chooses ordinary Lobby rather than auto-opening EventChannelRenewal UI. This resolves the earlier uncertainty about the flag's automatic-start semantics.
- Do not flip the flag as a workaround. Manual EventChannelBtn/LobbyEvent action paths remain separately unresolved. No production code, manifest/config, opcode, SQL/schema, or DB changed; no Release/runtime/Live Client test. Rank 1 remains open; structural inventory remains 3/6.


## 2026-12-17 — Corrected Lobby command-handler branch attribution

- Corrected prior nearby-address attribution: `0x141242F3C` compares `RunChannelBtn` (VA `0x141EFA660`); `EventChannelBtn` is compared at `0x141242FC5` (VA `0x141EFA650`).
- `EventChannelBtn` match enters `0x141242FD9`, performs Lobby/UI cleanup and state resets (including state `+0xF40`, controls/subobjects `+0x2C70`, `+0x2C80`, popup/UI object `+0xF98`), then calls generic state/UI routines `0x14010EF50` and `0x14164B5B0`.
- This branch does not directly call `CTRNetPlayManager::openEventChannel` (`0x14164CF00`) or construct `CTREventChannelRenewalUI` (`0x1401F2550`). Do not claim manual EventChannel entry is proven from this branch.
- The separate `Popup_` prefix branch at `0x141243251` still routes to `0x141246A20`; its `PierootPartyBtn` case loads `script\\jsonEventPageInfo.txt`, which is legacy data-driven routing and is not linked to LobbyEvent absent the GUI action-binding resource.
- No production code/config/opcode/SQL/DB changes and no build/runtime/live test. Rank 1 remains open; structural count remains 3/6.


## 2026-12-17 — Manual EventChannel callback path found

- Disassembly of `0x14102B520`: obtains manager `0x1401E9D00`, sets manager byte `+0x38 = 1`, obtains current NetPlay manager `0x14010EF50`, then tail-calls `CTRNetPlayManager::openEventChannel` at `0x14164CF00`.
- Adjacent `0x14102B500` sets the same manager byte `+0x38 = 0` and tail-calls `openLobby` at `0x14164CE90`.
- This manual/current-mode byte `+0x38` is distinct from the manifest `StartEventChannel` byte `+0x39` used by automatic transition routine `0x141653447`.
- Additional `CTREventChannelRenewalUI` constructor callsites at `0x1416094FD` and `0x141652CE3` check manager byte `+0x38` before constructing/installing the UI, supporting the manual/current-mode interpretation.
- The callback pair occurs as adjacent entries in 55 repeated vtable-like `.rdata` tables, but the concrete control binding is not yet identified. `CTRLobbyUI::EventChannelBtn` at `0x141242FC5` still does not directly call this callback, `openEventChannel`, or the UI constructor; `LobbyEvent` binding is also unproven.
- No production source, opcode, SQL/schema, manifest/config, or DB changes; no Release/runtime/Live Client test. Rank 1 remains open; structural inventory remains 3/6.


## 2026-12-17 — EventChannelBtn state reset traced

- In `CTRLobbyUI` handler `0x141242760..0x1412440AA`, `r13d` is initialized to zero at `0x1412427A1` and is not assigned another value before the `EventChannelBtn` branch.
- After the exact `EventChannelBtn` comparison at `0x141242FC5`, branch calls `0x141061A80(this+0x2D10)`, checks `this+0xF40`, returns early if state equals 9, otherwise stores exactly zero to `this+0xF40` at `0x141242FF8`.
- Then it refreshes Lobby UI/control state (`0x141244960`, `+0x2C70`, optional `+0x2C80`), clears popup holder `+0xF98` and associated controls, invokes `0x141244ED0(this,true)`, optionally updates `+0xEC8`, and calls generic dispatcher `0x14164B5B0`.
- This proves a guarded local Lobby state reset to 0, not direct EventChannel opening. It does not set manager `+0x38`, call `0x14102B520`, `openEventChannel`, or construct `CTREventChannelRenewalUI` in this branch. Meaning of state 0 and indirect dispatcher outcome remain unknown.
- No production source/config/opcode/SQL/DB changes and no runtime/Live Client test. Rank 1 remains open; structural count 3/6.


## 2026-12-17 — CTRLobbyUI EventChannel callback inheritance confirmed

- Parsed MSVC RTTI and vtable references for `CTRLobbyUI` and `CTRCommonUIBase`. CTRLobbyUI's hierarchy includes CTRCommonUIBase; its primary vtable is at VA `0x141EFB498`. CTRCommonUIBase's primary vtable is at VA `0x141EC8D40`.
- Both primary vtables contain `0x14102B500` / `0x14102B520` at virtual slots 128/129. Constructor `0x14123B720` calls CTRCommonUIBase constructor `0x141025540`, then installs the CTRLobbyUI primary vtable. This proves the manual open-Lobby/open-EventChannel callbacks are inherited and available on CTRLobbyUI.
- Callback bodies retain the known semantics: manager byte +0x38=0 then openLobby; +0x38=1 then openEventChannel. This is distinct from StartEventChannel +0x39.
- Critical boundary: no proof yet that LobbyEvent or EventChannelBtn invokes slot 129; the EventChannelBtn command branch still performs its own state reset. Need extracted lobby.gui action binding or a live Client callback trace.
- Static executable/RTTI analysis only. No production C#, opcode, SQL/schema, config, DB, Release build, runtime, or Live Client changes/tests. Rank 1 remains open; structural count remains 3/6.


## 2026-12-17 — EventChannelBtn control path and background dispatcher traced

- Lobby setup builds `SubLobbyFrame/EventChannelBtn` (VA `0x141EFA3C0`) at `0x14123CCB1`, looks it up through `0x1416D72A0`, and stores the control pointer at `CTRLobbyUI+0xEC8`. It is distinct from the separately constructed `LobbyEvent` control.
- The `EventChannelBtn` command branch at `0x141242FC5` resets/refreshes Lobby state and calls `0x14164B5B0` at `0x141243094`.
- Traced `0x14164B5B0`: it dispatches current theme/mode values `0x34..0x55` to themed Lobby background GUI resources. Confirmed resource families include 2019 Frontier, Developer Festival, 2020 Chaser/HC Festival/Underworld, 2021 TR Dream/Emotion Island/Eclipse, 2023 BowNavi/Blossom/Desert Kingdom, 2024 Nightmare/Last Chaos, and 2025 Animal Village/Atelier. The same helper is called during Lobby setup at `0x14123E051` and another Lobby path at `0x14123F1ED`.
- This closes the earlier uncertainty: the helper is a Lobby background/theme refresh dispatcher, not evidence that EventChannelBtn opens EventChannelRenewal. The branch does not call callback `0x14102B520`, `openEventChannel`, or the EventChannelRenewal UI constructor.
- CTRLobbyUI still inherits manual open-Lobby/open-EventChannel callbacks at vtable slots 128/129, but no binding from EventChannelBtn or LobbyEvent to slot 129 is proven. Need extracted `gui\\lobby\\lobby.gui` action bindings or live Client callback trace.
- Static executable analysis only. No production code, opcode, SQL/schema, config, DB, Release build, runtime, or Live Client changes/tests. Rank 1 remains open; structural count remains 3/6.


## 2026-12-17 — CTRLobbyUI LobbyBtn command-to-EventChannel route found

- Traced CTRLobbyUI command-handler fallback callsite `0x141243B62` into generic helper `0x1410269C0`, passing the Lobby UI object and command name.
- Helper recognizes exact command `LobbyBtn` (string VA `0x141EC8538`). When object field `+0xD4 == 1` and preceding guards pass, it invokes virtual slot offset `+0x408` (vtable index 129).
- CTRLobbyUI primary vtable `0x141EFB498` resolves slot 129 to `0x14102B520`; that callback sets EventChannel manager `+0x38=1` and calls `openEventChannel` `0x14164CF00`. Thus a conditional, concrete code-level route exists: CTRLobbyUI command `LobbyBtn` -> slot 129 -> EventChannelRenewal open.
- Same helper recognizes `RenewalChannelBtn` and builds a separate `yesno.gui` confirmation route; do not conflate it with `LobbyBtn`.
- Binding boundary remains: no proof that LobbyEvent or SubLobbyFrame/EventChannelBtn emits `LobbyBtn`. Research repository recursive tree (5,557 paths) contains no root `gui/lobby/lobby.gui`; code search found no extracted LobbyBtn/RenewalChannelBtn binding. Need the resource action-binding data or live Client command trace.
- Static binary/RTTI analysis only. No production code, opcode, SQL/schema, config, DB, Release build, runtime, or Live Client changes/tests. Rank 1 remains open; structural count remains 3/6.


## 2026-12-17 — Emblem loader row-width and record-layout trace

### Confirmed from the R188607 Client binary
- Revalidated `trgame_unpacked(1).exe` SHA-256: `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`.
- Initialization `0x141043C70` calls the Emblem loaders in this order:
  1. `0x141043D80` — `script/mission/tblEmblemInfo.txt`
  2. `0x1410454B0` — `script/mission/tblEmblemPositionInfo.txt`
  3. `0x141045E60` — `script/mission/EssenEmblemMissionInfo.txt`
  4. `0x14104A1A0` — CharTitleInfo loader.
- `tblEmblemInfo.txt` loader `0x141043D80` computes the number of parsed field descriptors (24-byte stride), requires at least two, and then enforces exact equality with 20. Other widths take the failure/cleanup path.
- `EssenEmblemMissionInfo.txt` loader `0x141045E60` likewise computes field count using 24-byte descriptors and enforces exactly 7 fields. Indices 3–6 are individually retrieved and passed through the same indirect scalar-conversion slot at `0x141C67320`, whose 32-bit results are stored in the temporary row.
- Copy routine `0x1410453C0`, used on the EmblemInfo manager insertion path, copies a record with fields at offsets `+0x00`, `+0x08`, `+0x28..`, `+0x50`, `+0x70`, and `+0x90/+0x94`; the copied object extent is at least `0x98` bytes. The exact input-column-to-member crosswalk remains pending.
- The EmblemInfo insertion path is visible around `0x141045181..0x1410451A8`, where the manager collection helper is called and the record copy routine follows.

### Durable research artifact
- Added `reports/R188607/R188607_Emblem_Loader_Schema_Trace.md` to the active branch. It records the fixed row widths, record layout evidence, and unresolved schema/protocol questions.

### Not done / verification boundary
- No production C#, opcode mapping, SQL/schema, DB, or runtime configuration was changed.
- No Release build or live Client test was run.
- `tblEmblemPositionInfo.txt` internal key/duplicate behavior, semantic column names, exact EmblemInfo column crosswalk, Essen mission persistence, and server-side protocol ownership remain open.
- Rank 1 remains open; structural inventory remains 3/6. This loader discovery is additional evidence within the existing Rank 1 work, not a reason to advance to Rank 2.


### Follow-up — Emblem position row parser recovered
- Continued through loader `0x1410454B0` for `tblEmblemPositionInfo.txt`.
- The row is split on comma delimiters. The loader counts 32-byte token descriptors and requires at least five tokens; this is a minimum-width check, not an exact-five-column check.
- It retrieves token positions 0, 1, 2, 3, and 4 at offsets `+0x00`, `+0x20`, `+0x40`, `+0x60`, and `+0x80`, passing each through indirect scalar-conversion slot `0x141C67320`.
- The five 32-bit results form a 20-byte record. The first DWORD is used as the key in a key-ordered tree; the remaining four DWORDs are stored as the row payload. Extra tokens beyond the first five are not shown being consumed by this row-record path.
- Updated `reports/R188607/R188607_Emblem_Loader_Schema_Trace.md` with this evidence. Semantic labels and duplicate-key behavior remain unresolved.


### Second-pass Emblem loader extraction — indexed field evidence

- Re-opened the exact binary and disassembled full loader ranges rather than relying on the prior summary.
- EmblemInfo loader `0x141043D80` uses 24-byte token descriptors and exact 20-token validation. Confirmed token indices routed through indirect converter `0x141C67320` and destination temporaries:
  - 3 -> DWORD `[rsp+0xC0]`
  - 6 -> WORD `[rsp+0x10C]`
  - 7 -> DWORD `[rsp+0xEC]`
  - 8 -> DWORD `[rsp+0xF4]`
  - 9 -> DWORD `[rsp+0xF0]`
  - 11 -> DWORD `[rsp+0xFC]`
  - 12 -> DWORD `[rsp+0x100]`
  - 13 -> DWORD `[rsp+0x104]`
  - 14 -> DWORD `[rsp+0x108]`
  - 18 -> DWORD `[rsp+0x150]`
  - 19 -> DWORD `[rsp+0x154]`
- Other EmblemInfo token positions follow separate string-copy or byte-processing paths. Their semantics remain unknown; do not label fields based on guessed offsets.
- PositionInfo loader `0x1410454B0` splits by comma byte `0x2C`, uses 0x20-byte token descriptors, and rejects fewer than five tokens. It converts indices 0–4 through `0x141C67320` into five DWORDs (20-byte row). First DWORD is used as key in a balanced tree (node key at `+0x20`; node allocation `0x40` bytes) and rows are also stored in a manager-owned contiguous collection.
- Equal-key replacement semantics in the PositionInfo tree are not yet claimed; continue inspecting the equal-key branch before deciding.
- Essen mission loader `0x141045E60` again confirms exactly seven tokens (24-byte descriptors). Indices 3,4,5,6 are converted through `0x141C67320` and stored into four DWORD temporaries at stack offsets `+0x50,+0x58,+0x54,+0x5C`, respectively.
- Expanded `reports/R188607/R188607_Emblem_Loader_Schema_Trace.md` with the indexed field evidence and explicit unresolved boundaries.
- No production code, opcode mapping, SQL/schema, config, or DB changes. No Release build or live Client test. Rank 1 remains open; structural inventory remains 3/6.

## 2026-12-17 — Emblem loader third-pass: duplicate policies and Essen row storage

### Confirmed from R188607 disassembly
- PositionInfo (0x1410454B0) appends each five-DWORD/20-byte row to its manager collection before the tree lower-bound lookup. An equal-key candidate follows the existing-node path and does not allocate a new tree node or overwrite the existing payload. This supports first-wins behavior in the tree index; the separate row collection is not the same store.
- EssenEmblemMissionInfo (0x141045E60) uses token index 3 as its ordered-tree key: the value at [rsp+0x50] is loaded into EBX at 0x14104666F and passed to the duplicate diagnostic string loadEmblemMissionInfoFile_Duplication_MissionNum[%d].
- Essen converted-field mapping is index 3 -> [rsp+0x50], index 4 -> [rsp+0x58], index 5 -> [rsp+0x54], index 6 -> [rsp+0x5C]. For a unique key, a 0x40-byte node is allocated; key at +0x20, 24-byte payload at +0x28..+0x3F (four converted DWORDs plus zero-initialized eight-byte tail).
- On duplicate Essen mission key, the diagnostic branch jumps over both tree insertion and the later manager +0xE0 collection update. Thus duplicate mission rows are rejected from both observed stores. This differs from PositionInfo's separate row-collection append.
- Semantic names for columns 0–2 and 4–6 remain unknown. No packet-handler, opcode, SQL, reward persistence, or full mission-state-machine proof yet.

### Actions / boundary
- Updated reports/R188607/R188607_Emblem_Loader_Schema_Trace.md with the PositionInfo tree duplicate policy and Essen mission record layout/duplicate behavior.
- Static Client analysis only. No production C#, opcode mapping, SQL/schema, DB, config, Release build, runtime, or Live Client changes/tests.
- Rank 1 remains open; structural inventory remains 3/6. This adds evidence within Rank 1 and does not advance to Rank 2.
## 2026-12-17 — EmblemInfo stored-column crosswalk and duplicate update semantics

### Confirmed from R188607 disassembly
- Correlated the EmblemInfo parser's source temporary base ([rsp+0xC0]) with copy routine 0x1410453C0 and recovered the stored input-column crosswalk:
  - index 3 -> record +0x00 DWORD/tree key
  - index 4 -> +0x08 string-like
  - index 5 -> +0x28 BYTE (string-comparison-derived)
  - index 6 -> +0x4C WORD
  - index 7 -> +0x2C DWORD
  - index 8 -> +0x34 DWORD
  - index 9 -> +0x30 DWORD
  - index 10 -> +0x38 BYTE (string-comparison-derived)
  - index 11/12/13/14 -> +0x3C/+0x40/+0x44/+0x48 DWORDs
  - index 15 -> +0x50 string-like; index 16 -> +0x70 string-like
  - index 17 -> +0x4E BYTE
  - index 18/19 -> +0x90/+0x94 DWORDs. Index 18 is normalized to 2 when key +0x00 <= 0x174.
- Input indices 0–2 are not copied by 0x1410453C0; their role is not yet established. These offsets are structural mappings, not semantic field labels.
- Manager helper 0x14104BC30 indexes EmblemInfo by source DWORD +0x00 (input token 3). On equal key it returns the existing node. The caller then unconditionally copies the new parsed payload to node +0x28 using 0x1410453C0. Thus duplicate EmblemInfo keys are updated in place and the last parsed row wins.
- New EmblemInfo tree nodes are 0xC0 bytes with key at +0x20 and record payload at +0x28 (copy extent at least 0x98 bytes).
- Duplicate policy contrast is now explicit: EmblemInfo = existing payload overwritten; PositionInfo = existing tree payload retained while row collection append is separate; Essen mission = duplicate row rejected from both observed stores.

### Actions / boundary
- Updated reports/R188607/R188607_Emblem_Loader_Schema_Trace.md with the full stored-column crosswalk and EmblemInfo duplicate semantics.
- No semantic column names, server handlers/opcodes, SQL/database persistence, rewards, or full state machine are claimed. No production source or runtime settings changed; no build or live Client test.
- Rank 1 remains open; structural inventory remains 3/6.
## 2026-12-17 — Essen mission runtime consumer and challenge-dialog lookup

### Confirmed from R188607 disassembly
- `0x141048510` consumes the Essen manager `+0xE0` ordered tree: lookup by DWORD key, copy the associated DWORD vector from node payload `+0x28`, then iterate identifiers.
- Each identifier is queried through Emblem manager helper `0x1410477D0` against the `+0xD0` tree. The returned payload's DWORD `+0x08` is compared to 1. A matching path also queries a global manager from `0x141722140`, searches its `+0x20` tree by the payload's first DWORD, and checks node DWORD `+0x30 == 2`. The helper returns a Boolean. Exact business semantics of these IDs/flags remain unknown.
- Caller `0x141055410` loops over mission-like records with an upper bound of 11 iterations. For records with byte `+0x50` clear, it passes record DWORD `+0x28` to `0x141048510`; on true it calls `0x1410519B0`, otherwise a separate path uses record DWORD `+0x6C`.
- `0x14104C3F0` contains the exact `CTREmblemMissionChallenge::showDialog No Info EmblemMissionNum=[%d]` diagnostic. It reads the challenge mission number from `[this+0x7C]`, performs a keyed-tree lookup and helper checks, and emits the diagnostic when the required info path is unavailable.

### Actions / boundary
- Updated `reports/R188607/R188607_Emblem_Loader_Schema_Trace.md` with the first direct Essen loader-to-runtime-consumer chain and challenge-dialog lookup evidence.
- No semantic labels assigned to condition IDs/status values. `0x1410519B0` side effects, user progress input, protocol dispatch, server handlers, DB persistence, and reward grant remain pending.
- No production C#, opcode mapping, SQL/schema, DB, config, build, or runtime/Live Client changes/tests. Rank 1 remains open; structural inventory remains 3/6.

## 2026-12-17 — Agent-to-Room per-session profile context implementation

### Source implementation
- Added private `PRF1` marker + `ClientConnection.Profile.ProfileId` to all three Agent-to-Room user-entry envelopes: normal room enter, room create, and farm/public-farm entry.
- The shared RoomServer `EnterRoomGetUserInfo` parser validates the marker, length and supported profile ID, then stores it on that RoomServer Account.
- RoomServer inner RX now resolves the session Account before selecting the profile translator.
- RoomServer inner TX uses the same session profile and drops output when the profile is missing/unsupported; it no longer silently uses the process-global default.
- Room opcode translator now requires an explicit profile ID and no longer reads `RoomServer.Conf.ClientProfileId`.
- Corrected Room GuildMatch TX logging to report the session profile.
- Added `tools/tests/room_profile_session_context_acceptance.js` and wired it into the existing manual compatibility workflow.

### Verification
- Executed source-level acceptance assertions against the current GitHub file contents: 9/9 passed.
- The workflow remains manually triggered. No full Release build, process startup, DB test, or live client test is claimed.

### Remaining architecture boundary
- AgentServer still creates each ClientConnection profile from process-global `Conf.ClientProfileId`; simultaneous mixed-profile admission is not implemented yet.
- The inspected Agent startup exposes one client listener on `Conf.AgentPort`; `AgentPort2` is not a second profile-specific client listener in that path.
- LoadBalanceServer's client-facing socket performs the hash-check handshake and does not currently classify/route client profile.
- Next: prove a safe profile-selection mechanism before outer Agent parsing. Do not sniff arbitrary opcodes; evaluate a reliable handshake discriminator or explicit profile-specific listener routing. Then make outer RX/TX, dispatch, parsers, ACK serializers and validation profile-scoped.


## 2026-12-17 — Explicit Agent listener profile binding

- Added `AgentServer(EndPoint, profileId)`; the listener validates the profile and passes it into every accepted ClientConnection.
- Added `ClientConnection(..., profileId)`; the existing constructor remains as a compatibility delegate to the single-profile settings value.
- Profile-specific outer special cases in ClientConnection and packed-room special dispatch now read the immutable connection Profile snapshot, not process-global `Conf.ClientProfileId`.
- The current Form1 still starts only one configured listener. This is a constructor/dispatch foundation, not yet simultaneous mixed-profile admission.
- Confirmed R187237 and R188607 outer opcode manifests both use raw/logical 15/15 for LOGIN_AUTH_REQ and 1/1 for LOGIN_REQ. LoadBalance hash-check handler reads two integers and a hash string but no profile identifier. Do not sniff a profile from these shared opcodes; LOGIN_REQ protocol version has not been proven unique.
- Extended `tools/tests/room_profile_session_context_acceptance.js` and kept it in the manual CI workflow. Source-level assertions against the current committed source passed 14/14 before the additional login-discriminator checks; those new checks are included in the script but no CI execution has yet been observed.
- Next: determine whether LOGIN_REQ's protocol-version field is actually distinct using comparable R187237/R188607 packet evidence. If not, implement explicit profile-bound listener routing and wire each listener into deployment/configuration; then audit remaining profile-dependent Agent handlers/serializers before enabling concurrent profiles.


### Follow-up verification — 2026-12-17
- Re-ran the full cross-service source checks after the explicit Agent listener constructor changes: 18/18 passed.
- These are manual checks against fetched GitHub source. The Node test is committed and wired into the manual workflow, but no Actions run, Release build, or live client test is claimed.


## 2026-12-17 — Agent listener fan-out and Lobby Event bootstrap audit

- Confirmed the current Agent startup still creates one client listener in `ServerStatus.ServerActor` on `Conf.AgentPort`.
- Confirmed `ClientConnection.CurrentAccounts` is a process-static session-keyed registry; online counts and logout updates are sent through the single global `ServerStatus.LBServerActor`.
- Confirmed `ServerStatus.ServerActor` is a single global actor reference. A second profile listener would require listener/profile-aware fan-out and account lifecycle handling, not only another constructor call.
- Classified `MissionHolder`, `EventPickBoardHolder` and `AnniversaryHolder` as process-static definition/cache holders. They may be shareable only after verifying their source data is profile-neutral; do not assume user progress or reward state is safe to share.
- Confirmed `ShowPage` only returns configured web URLs; it is not the Lobby Event data bootstrap. Event UI requests are separate opcode flows.
- Confirmed `OnedayMission_EventStatusAck` still uses a guessed/padded 23-byte body and its own comment marks the layout as unmeasured. Do not treat this as a correct production serializer until packet evidence/disassembly establishes the real layout.
- Confirmed DailyMissionInfo (zero 64-bit body) and GetUserDailyMission_ACK (mission definitions + finish counts) are distinct response paths.
- Updated `reports/R188607/R188607_Multi_Profile_Isolation_Audit.md` with the findings and safe implementation order.
- No production source was changed in this pass; no C# build, CI run or live client test is claimed.


## 2026-12-17 — Fail-closed Agent session registry reservation

### Source trace
- `AgentServer/AgentServer.Packet/LoginHandle.cs` authenticated login path previously ignored the Boolean result of `ClientConnection.CurrentAccounts.TryAdd(Client.session, ...)`.
- If the process-wide session key was already occupied, the new Account was not registered but the handler could still send a successful login-auth ACK.
- `AgentServer/AgentServer.Network.Connection/ClientConnection.cs` allocates the session via `Session.Generate(ServerStatus.MyAgentID)`; `Form1.cs` still starts one listener on `Conf.AgentPort` and stores it in the single static `ServerStatus.ServerActor`.
- `ServerStatus.ServerActor` and `LBServerActor` remain process-static actor references. The global Account registry is also used by admin enumeration, duplicate-login checks, online counts and disconnect cleanup.

### Implementation
- Updated `AgentServer/AgentServer.Packet/LoginHandle.cs`: build the authenticated Account as a candidate, insert it first, and assign it to `Client.CurrentAccount` only after successful `TryAdd`.
- On failed reservation, the handler now flips the auth result to false, marks the connection placeholder Account blocked, logs session/profile/IP context, and sends the existing failed auth ACK path.
- Updated `tools/tests/room_profile_session_context_acceptance.js` with a source assertion for the fail-closed reservation behavior.

### Verification boundary
- GitHub fetch confirmed the new source block and updated acceptance script are present.
- The acceptance script was not executed in this pass. No C# build, CI run, or live client test is claimed.
- This guards against silent registry reservation failure; it does not prove Session.Generate uniqueness and does not implement or enable a second listener.

### Next
- Trace `Session.Generate` and all actor fan-out/reload/logout routes.
- Design the profile-bound listener group and broadcast contract before changing startup.
- Keep profile-specific dispatcher/handler/serializer boundaries independent; do not use the global registry as a substitute for profile isolation.


## 2026-12-17 — Agent session generator and LoadBalance listener routing

### Confirmed findings
- `AgentServer/AgentServer.Function/Session.cs` previously constructed a new time-seeded `Random` for every session. This can repeat sequences when connections are accepted in the same clock tick on older .NET Framework runtimes.
- `AgentServer/AgentServer/Form1.cs` reads `Conf.AgentPort2` from INI but creates only one client-facing listener on `Conf.AgentPort` in the inspected startup path.
- `AgentServer/AgentServer/AgentServer.cs` already has an explicit-profile listener constructor, but Form1 does not start a second listener.
- `LoadBalanceServer/LoadBalanceServer/AgentServer.cs` keeps registered Agent actor references and broadcasts account-check requests/responses and multiple control messages to every registered Agent actor. Online counts are summed across Agent actors.
- `AccountCheckRequest` carries Session, UID and ServerID but no profile/listener identity. A second profile listener cannot safely consume account-check responses without a routing contract.
- The process-wide Account registry and online-count updates are currently keyed/aggregated by integer Session, and disconnect broadcasts logout across Agent servers.

### Implementation
- Changed `Session.Generate` to reuse one static `Random` guarded by a lock. Existing integer composition and ServerID placement remain unchanged.
- This removes per-connection time-based reseeding and serializes concurrent RNG access. It does **not** guarantee uniqueness; collisions remain possible and the fail-closed `CurrentAccounts.TryAdd` guard remains required.
- Extended `tools/tests/room_profile_session_context_acceptance.js` to assert the synchronized shared RNG invariant.

### Verification boundary
- GitHub fetch confirmed the updated Session source and acceptance test are present.
- Static acceptance script was not run; no C# build, CI run, or live client test is claimed.

### Next
- Define listener identity/profile routing for LoadBalance account-check request/response.
- Establish session uniqueness scope and exactly-once logout/account-registry cleanup.
- Audit every message type received by AgentServer and every global broadcast before enabling AgentPort2 or another profile listener.


## 2026-12-17 — LoadBalance request routing and listener ownership audit

### Source re-check
- Re-fetched the active branch versions of `LoadBalanceServer/LoadBalanceServer/AgentServer.cs`, `AgentServer/AgentServer.Network.Connection/ClientConnection.cs`, `AgentServer/AgentServer.Structuring/ServerStatus.cs`, `AgentServer/AgentServer/AgentServer.cs`, and `AgentServer/AgentServer.Packet/LoginHandle.cs`.
- Confirmed LoadBalance registers Agent actors by actor reference and responds to registration with the Agent port only.
- Confirmed `AccountCheckRequest` and `AccountCheckResponse` are both broadcast to every registered Agent actor. The inspected routing path has no ProfileId or listener-owner target selection.
- Confirmed global broadcasts also include reload/notification/guild messages and `DisconnectUser`; these require per-message classification rather than blanket profile filtering.
- Confirmed `OnlineUserUpdate` stores per-Agent counts and distributes the aggregate `TotalLoginUser` count globally.
- Confirmed ClientConnection uses a process-static session-keyed Account dictionary and one static LB actor reference; disconnect performs all-Agent logout, removes the session and republishes aggregate counts.
- Confirmed explicit-profile AgentServer construction passes its immutable profile to child ClientConnections but does not yet provide listener identity to LoadBalance or partition account ownership.

### Decision / next implementation prerequisite
- Define ListenerId separately from ProfileId; multiple listeners may share one profile, so ProfileId alone is insufficient as an account-check response target.
- Trace all NetMsg LBS definitions/producers/consumers and LoginTrafficManager logout call sites before changing message schemas.
- Preserve global online totals and true global configuration broadcasts, while routing account-check responses and session-targeted actions to the originating listener/owner.
- Decide whether session IDs are globally unique or whether the internal registry needs a composite owner/session key; preserve legacy wire session semantics until RoomServer/LBS contracts are fully traced.

### Change and verification
- Updated `reports/R188607/R188607_Multi_Profile_Isolation_Audit.md` with this evidence and the required architecture decision.
- No production source or LBS message schema was changed. No C# build, acceptance test execution, CI run or live client test was performed.


## 2026-12-17 — Architecture correction: one selected profile per runtime

### User clarification
The user clarified that server startup selects only one Client Profile. There is no requirement to serve multiple profiles concurrently from one runtime, so creating separate ports/listeners per profile is unnecessary and incorrect for the current target.

### Decision (supersedes earlier listener-routing proposals)
- One AgentServer runtime selects one `ClientProfileId` at startup and starts one client-facing listener on the configured Agent port.
- Every accepted connection inherits the same immutable profile snapshot from that runtime.
- A different client version is served by a separately started server deployment/runtime with its own startup-selected profile; mixed-profile admission in one runtime is out of scope.
- Maintain strict profile-specific RX/TX mapping, dispatcher, parser, ACK builder/serializer, validation and protocol-dependent session handling. Never use another profile's handler as fallback.
- Shared Account registry, actor references, online counts and global broadcast paths are acceptable inside one single-profile runtime when otherwise correct.
- LoadBalance broadcasts across registered Agent actors are cluster-wide Agent behavior, not profile/listener routing. Do not add ListenerId or per-profile routing to those messages for this requirement.
- Session collision handling remains a separate correctness concern; it does not justify multi-listener or profile-keyed routing.

### Rechecked source evidence
- `AgentServer/AgentServer/AgentServer.cs`: explicit-profile constructor validates the selected profile and passes that same profile ID to all accepted ClientConnection children.
- `AgentServer/AgentServer/Form1.cs`: startup creates one client-facing listener.
- `AgentServer/AgentServer/Conf.cs`: one runtime-level `ClientProfileId` setting.
- `AgentServer/AgentServer.Structuring.Opcode/ProtocolProfile.cs`: immutable profile snapshot and Strategy A one-client-version-per-server-instance documentation already match the intended model.
- `LoadBalanceServer/LoadBalanceServer/AgentServer.cs`: cluster broadcasts and aggregate online counts are existing global Agent behavior; no listener identity is needed for profile selection.
- `AgentServer/AgentServer.Function/Session.cs`: synchronized shared Random generator is present; it reduces time-seeded repetition but does not guarantee uniqueness. Keep fail-closed account reservation as a separate safeguard.

### Explicitly removed from actionable backlog
- ListenerId / listener group abstractions.
- One port or listener per profile, AgentPort2 profile fan-out, or multiple listeners in one runtime.
- Per-profile LoadBalance account-check routing and profile-aware global registry partitioning.
- Composite ListenerId + Session identity introduced solely for multiple listeners.

Earlier work-log entries documenting those proposals remain as historical context only and are superseded by this decision. Do not implement them.

### Next engineering actions
1. Finish a bounded audit of startup ProfileId validation and ensure the exact selected profile is snapshotted into every connection before packet handling.
2. Verify RX/TX, dispatcher, parser and serializer boundaries are selected-profile-specific and do not fall back across profiles or reread mutable global profile settings in packet paths.
3. Keep shared runtime services global unless a concrete correctness defect is found.
4. Resume Foundation priority at Lobby Core + Lobby Event; do not let the architecture audit displace Event bootstrap work.

### Verification boundary
This pass re-fetched the relevant source files and updated the architecture documentation only. It did not change production C# source, run a build, execute acceptance tests, run CI, or perform a live client test.


## Startup profile snapshot implementation — 2026-12-17

### Source change
- `AgentServer/AgentServer/AgentServer.cs`: the listener now creates one immutable `ProtocolProfile` from the selected startup profile and the RX/TX/broad-mapping settings before sending `Tcp.Bind`. The same `ProtocolProfile` object is passed to every accepted `ClientConnection` child.
- `AgentServer/AgentServer.Network.Connection/ClientConnection.cs`: added a constructor accepting the immutable `ProtocolProfile` object, rejects null, and stores that exact object. The existing two-argument and string-profile constructors remain as compatibility entry points and create their own snapshots for any non-listener callers.
- This removes per-connection rereads of mutable global RX/TX/broad-mapping configuration on the normal Agent listener path. The selected profile and mapping gates are now frozen for the lifetime of that listener/runtime.

### Startup ordering confirmed
- `Form1.BeginBoot()` calls `Boot()` and returns on failure before creating the ActorSystem and client listener.
- `Boot()` reads `settings.ini`, validates `ClientProfileId` against the supported R187237/R188607 IDs, and reads the RX/TX/broad-mapping gates.
- `Form1` creates one `AgentServer` actor on `Conf.AgentPort`; no second profile listener is created. `AgentPort2` is read from settings but is not used to start another profile listener in this startup path.
- The listener constructor independently validates the selected profile through `ProtocolProfile.Create` before binding.

### Regression assertion
- Updated `tools/tests/room_profile_session_context_acceptance.js` to assert that the listener creates one profile snapshot before binding, passes that exact object to every accepted child, and that ClientConnection stores it rather than rebuilding it from global config.
- Re-fetched all three changed files from the branch after commit. Equivalent in-memory source assertions passed **6/6**.

### Verification boundary
- Commits: `73aa5a82d44d56e36e23798771242d6cc385676d` (listener snapshot), `3f60f5987e2f56faf35613886d8535b3b3fc92ee` (connection accepts shared snapshot), `6b9b35cf05687ef9e92c59185044ed01c0d5ee59` (acceptance assertion).
- GitHub fetch confirmed the committed source and test changes. The committed Node acceptance script was **not executed** in this environment; only equivalent in-memory source assertions were evaluated. No C# build, CI run or live-client test is claimed.

### Next
- Continue the bounded audit for profile-dependent handler/serializer fallbacks and any packet-path reads of global `Conf.ClientProfileId`.
- Then resume Foundation work at Lobby Core + Lobby Event; do not expand into multi-listener routing.


## GuildMatch profile-source isolation correction — 2026-12-17

### Confirmed issue
- `AgentServer/AgentServer.Packet/GuildMatchR187237Handle.cs` contained nine reads of process-global `Conf.ClientProfileId` to choose request/ACK wire IDs, protocol branches and diagnostics.
- The file currently contains both R187237 and R188607 raw-wire paths despite its R187237-specific class/file name. This is a remaining profile-handler organization issue; it must not be mistaken for fully separated profile adapters.

### Implemented correction
- Added a local `GetProfileId(ClientConnection client)` accessor and replaced all nine global profile reads with the owning connection's immutable `client.Profile.ProfileId` snapshot.
- Null/missing connection profile returns an empty ID; existing profile-specific comparisons then fail closed rather than silently selecting R187237 through global defaults.
- Updated `tools/tests/room_profile_session_context_acceptance.js` to assert that this adapter reads the connection snapshot and contains no `Conf.ClientProfileId` dependency.

### Remaining separation work
- This patch removes mutable global profile reads but does **not** complete the requested per-profile handler-file split. The shared `GuildMatchR187237Handle` still contains R188607-specific branches and is misleadingly named. Before claiming strict handler separation, split profile-specific wire parsing/dispatch/ACK serialization into distinct R187237 and R188607 adapters while sharing only proven profile-neutral guild business operations.
- Do not blindly clone the entire handler: first classify which packet layouts/ACKs are proven identical and which are version-specific. Preserve the existing provisional/unverified ACK warnings.

### Verification boundary
- Commit: `ebf27b66fd79070a3f1a4ef4c6dbd572d2ad7f72` (connection snapshot source), followed by `808b554d783e91a83f3e3873d38157d25b15ea48` (acceptance assertion).
- GitHub fetch confirmed the source and acceptance-script edits. No execution of the committed Node script, C# build, CI run or live-client test is claimed.

### Next
- Continue auditing for other packet handlers/serializers that read `Conf.ClientProfileId` or combine profile-specific parsing in one file.
- Then complete the profile adapter boundary in a bounded batch and return to Lobby Event Foundation work.


## Runtime Profile snapshot documentation + handler-boundary audit — 2026-12-17

### Documentation corrected
- `AgentServer/AgentServer.Structuring.Opcode/ProtocolProfile.cs` XML documentation now describes one immutable **runtime-level** snapshot created by the single Agent listener and shared by accepted ClientConnection instances. It no longer describes a new snapshot being created at each connection construction.
- Commit: `e5fc8b36bb1a96e27bd677082d2001a505f71a78`.

### Handler-boundary finding
- Rechecked `GuildMatchR187237Handle.cs`: it has no remaining `Conf.ClientProfileId` reads after the earlier correction, but still contains an R188607-specific parser (`TryHandleR188607Protocol`) alongside R187237 parsing. Thus mutable global profile coupling is fixed in this adapter, but strict per-profile parser-file isolation is not complete.
- `GuildMatchHandle.cs` contains profile-neutral guild-rank/business operations and does not inspect `Conf.ClientProfileId` or branch on ProfileId in the reviewed file. These operations are candidates for shared domain logic, while wire parsing and ACK wire serialization remain in profile-specific adapters.
- The R188607 occupation-rank parser was not moved in this pass because its exact dependency boundary and trace/helper visibility need to be established before extracting it; a blind copy risks duplicating business logic or changing provisional packet behavior.

### Current status
- Runtime startup Profile snapshot: implemented and source-checked.
- GuildMatch reads of mutable global ClientProfileId: removed and regression assertion added.
- GuildMatch parser isolation: outstanding; R188607 raw parser still nested in the R187237-named adapter.
- No C# build, acceptance script execution, CI run or live-client test is claimed.

### Next
1. Extract the R188607 raw-wire parser into a dedicated R188607 adapter, preserving its existing body-length checks, wire IDs, traces and withheld-search behavior. Keep proven guild rank retrieval in the shared `GuildMatchHandle` service layer.
2. Add an acceptance assertion that the R187237 adapter has no R188607 parser implementation and that the dispatcher routes by the immutable connection Profile.
3. Recheck all profile-specific dispatch/serializer paths, then resume Lobby Core + Lobby Event Foundation work.


## GuildMatch R188607 parser isolation — 2026-12-17

### Implemented
- Moved the R188607 occupation-rank wire parser and its byte-reading/user-diagnostic helpers into `AgentServer/AgentServer.Packet/GuildMatchR188607Handle.cs`.
- `GuildMatchR187237Handle.Handle_Protocol` delegates R188607 packets to the dedicated handler. If the R188607 parser does not recognize a packet, the adapter now logs and returns; it cannot fall through to the R187237 8-byte-header parser or legacy mode parser.
- Shared rank retrieval/ACK business operations remain in `GuildMatchHandle.cs`; the extracted handler retains the existing 6-byte header validation, body lengths, rank range checks, wire IDs in trace metadata, and deliberate search-ACK withholding.
- Added the new source file to the explicit legacy `AgentServer.csproj` Compile list. This is required because the project does not use SDK-style implicit source inclusion.
- Updated the static acceptance script to assert the dedicated parser and the blocked cross-profile fallback.

### Verification boundary
- Commits: `5dbe1cb7d3245a3742e3dd5b95ccefe635326b9a` (new adapter), `53188f399fa10e226c51102d07c15e9504f4f0fc` (route parser), `0e08c42f6a8d540c5afeb08e28299e418c009c6d` (initial assertion), `8ef04d4896b241bb4668071f54c15fea69d4790e` (fail-closed profile dispatch), `2a29329ec8df0a11851c6f66bff21e2e6f09b208` (project compile inclusion), `32937218c2f3f73be7b56cac7fedd8e11b3a23b7` (fallback assertion).
- GitHub source fetch confirms the R187237 file no longer contains the R188607 parser method, the new class exposes `TryHandle`, and the project explicitly compiles the new file.
- The Node acceptance script, C# build, CI and live-client tests have **not** been run. Do not report runtime success until those checks are executed.

### Next
- Continue the bounded audit of other profile-dependent dispatch and ACK serializers, including global trace-path selection. Then resume Lobby Core + Lobby Event Foundation work; do not expand runtime topology or add per-profile listeners.


## GuildMatch profile adapter completion increment — 2026-12-17

### Additional mixed-profile paths separated
- The ClientConnection receive dispatcher now sends R188607 raw 561 (GuildMatch protocol), 1378 (Get Guild Info), and 191 (My Party Info) to public entry points on `GuildMatchR188607Handle`. The R187237 raw 1306/1642/920 paths remain on `GuildMatchR187237Handle`.
- R188607 adapter now owns the fail-closed protocol entry point and its Get Guild Info / My Party Info wire entry points. The R187237 adapter no longer embeds an R188607 parser or chooses R188607 request IDs.
- The common Get Guild Info and My Party Info operation bodies were factored into internal methods that accept explicit request/ACK wire IDs. Shared guild lookup, validation, state transition, RoomServer forwarding and diagnostic behavior remain common; profile-specific raw wire values are supplied by each adapter.
- R187237 public entry points now check the connection's immutable Profile and return if called for another profile. R188607 entry points perform the equivalent check.
- Found and removed a second mutable-global Profile dependency: `GuildMatchGetGuildInfoAck` previously chose raw ACK 646/1447 using `Conf.ClientProfileId`. Its constructor now requires an explicit `ushort ackOpcode`, supplied by the profile adapter's shared core. The serializer no longer reads global profile configuration.
- Acceptance script now asserts both adapter boundaries, explicit ACK opcode injection, and absence of the global profile lookup in the ACK serializer.

### Verification boundary
- Commits: `f0ebe08dd0fd9118be59483b1ff5d0458f3fc64c` (shared operation core + R187237 parser split), `ef805708b1bd6d434d4c833c9890471a90a38eca` (R188607 adapter entry points), `188a33567e4f21a589c566ba035e66ae0fe9b89d` (ClientConnection dispatch), `484ad6d93e1d585b890b6f7c503b5a128404eb5e` (explicit ACK opcode), `cd5ba9102d02743521eabd3df3211e3977e15684` (serializer), `939f9c84a6d8ac5243233d383862cc077b921c46` (initial assertions), `6ba92197c9e9d2729ace77325ad6119e33b64740` and `9d7e2cf462154a92a84b5a5c2c1e403f2486ad14` (acceptance assertion ordering and cross-profile guards), `cb04287135b7e012882fc4d243519fa6e6b0da9b` (R187237 fail-closed guards), `0b6e42b52334c4a932b007680e7939753da4fe95` (adapter guard assertions).
- GitHub source re-fetch confirms R187237 and R188607 entry points are routed to their respective classes; the R187237 adapter has no R188607 parser call; the ACK serializer has no `Conf.ClientProfileId` reference and requires an explicit raw opcode.
- Static source checks only. The committed Node acceptance script, C# build, CI and live-client tests have not been executed.

### Remaining audit
- `GameRoomHandle.Handle_PackedRoomWrap` and `Handle_EnterRoomForGuild` contain profile-dependent wire IDs but share a packet body layout that the source comments identify as verified for both clients. Keep their business/layout logic shared unless new evidence shows a wire-layout difference; consider moving the wire-ID selection into explicit profile descriptors rather than cloning the shared handler.
- `GuildMatchProtocolTrace` selects diagnostic filenames from startup `Conf.ClientProfileId`. This is consistent with the enforced one-profile-per-runtime startup model and does not influence packet dispatch or ACK serialization; it is diagnostic-only.
- Continue checking the remaining raw GuildMatch ACK constructors and other version-specific serializers for process-global profile reads before declaring the profile boundary audit complete.


### Final source-level verification — 2026-12-17
- Re-fetched the current R187237/R188607 adapters, ClientConnection dispatch, ACK serializer, project file and acceptance script from the branch.
- Ten targeted source assertions passed: R187237 adapter guard; no R188607 parser in R187237 adapter; R188607 adapter owns its protocol/GetGuildInfo/MyPartyInfo entry points; ClientConnection routes R188607 raw wires to the dedicated adapter; ACK serializer accepts explicit wire opcode; shared core injects the opcode; project Compile inclusion; acceptance declaration uniqueness; and test coverage references.
- A lexical brace-balance check returned zero imbalance for both GuildMatch adapters, the ACK serializer, ClientConnection and the acceptance script.
- GitHub Actions reported no push workflow runs for the checked HEAD. The committed Node acceptance script has not been executed, and no C# build, CI pass or live-client test is claimed.
- The GuildMatch_GetRankMyGuild, GuildMatch_GetRankRange, and GameRoom_JoinGuildMatch serializers emit logical opcodes through the profile-selected TX resolver; they do not select raw Profile opcodes internally. The GuildMatch Get Guild Info ACK was the serializer found to be doing a global Profile lookup and is now explicit-opcode driven.


### 2026-12-17 — RoomServer runtime Profile consistency guard
- Continued the Profile-boundary audit across AgentServer -> RoomServer session creation and RoomServer inner-opcode RX/TX.
- Confirmed AgentServer writes the immutable connection Profile into the private versioned Agent->Room envelope; RoomServer stores it on the per-session Account and uses that session value for inner-opcode RX and TX.
- Found a deployment-consistency gap: RoomServer validated that the incoming session Profile was supported, but did not require it to match RoomServer's own startup `Conf.ClientProfileId`. A mismatched AgentServer/RoomServer configuration could therefore admit a foreign-profile session into a runtime intended to serve one Profile.
- Added a fail-closed equality check (case-insensitive) against RoomServer startup configuration before assigning `User.ProtocolProfileId`. This does not alter the private envelope layout, listener topology, port configuration, opcode tables, or shared business handlers.
- Extended `tools/tests/room_profile_session_context_acceptance.js` with a static assertion for the mismatch guard. Static source validation only; Node acceptance execution, C# build, CI and live-client validation remain outstanding.
- Audit observation retained: RoomServer's inner TX translator intentionally preserves legacy enum values that have no exact profile CSV symbol (the R187237 generated table documents seven such entries); do not globally convert these to drops without a per-opcode compatibility review.


### 2026-12-17 — Fail-closed Room TX mapping
- Continued the RoomServer serializer/TX audit and confirmed that RX already drops unmapped wire opcodes, but TX previously returned the original legacy logical packet unchanged when a Profile-specific mapping was absent.
- This fallback could put a server-internal legacy opcode on the client wire, violating Profile translation. Changed the unmapped TX path to log and return null, so both NetPacket and byte-array room-inner sends are dropped rather than emitted untranslated.
- Corrected the R187237 generated translator header count: 267 legacy enum members versus 259 exact mapped symbols leaves 8 unmapped members (the prior comment said 7).
- Added static acceptance coverage for fail-closed TX behavior. No Node execution, C# build, CI, or live-client test is claimed.


### 2026-12-17 — Classification of eight unmapped Room enum symbols
- Re-fetched the current branch sources and classified the eight unmatched legacy enum members against the R188607 TSV and directly related handlers/serializers.
- Confirmed `eRoom_SURVIVAL_RANDOM_GAMEOVER_NOTIFY` is an active Room-inner TX emitted by `RandomGameOver_Die2` via `WriteRoomOpcode`, through `NormalRoom.RandomGameOverNotify`. R188607 TSV contains no same-name notify symbol; only checkpoint and race-length variants are present. No semantically equivalent wire opcode is proven, so this packet remains unmapped and is dropped by the fail-closed TX path. Do not alias by numeric value: legacy 1297 also belongs to the distinct checkpoint ACK enum member.
- Confirmed `eServer_FARM_CRAFT_PROTOCOL` is written with `ns.WriteOP` by Farm Craft serializers, not `WriteRoomOpcode`; the R188607 TSV has the outer opcode symbol at 2158. It is outside the Room-inner translator.
- Confirmed current Tower Event responses use `eServer_TOWER_OF_ORDEAL_EVENT_*` outer opcodes via `ns.WriteOP`; the legacy `eRoom_EnterEvent`, `eRoom_GetBox`, `eRoom_GetBox2`, `eRoom_GiveUP`, and `eRoom_UserGetItemInfo` enum names are not reasons to add Room-inner mappings.
- `eRoom_RX_1824` had no active use in the targeted paths inspected; it remains unresolved and unmapped.
- Updated the Profile isolation audit with the classification and explicitly superseded older blanket statements about all eight entries. No translator rows were added.
- Scope remains targeted, not a complete repository-wide scan of all `WriteRoomOpcode` call sites. No Node test, C# build, CI or live-client test was run in this pass.


### 2026-12-18 — Fix duplicate Room logical opcode 1297
- Full scan of the 234 `RoomServer.Packet.Send` C# files plus RoomServer handler/internal packet paths found one numeric alias in `RoomOpcodes.cs`: both `eRoom_SURVIVAL_RANDOM_GAMEOVER_CHECK_POINT_ACK` and `eRoom_SURVIVAL_RANDOM_GAMEOVER_NOTIFY` equal 1297. No other duplicate enum values were found among 268 parsed enum members.
- Critical correction to the earlier audit: TX translation is keyed by ushort, and both profile dictionaries already map 1297 as the checkpoint ACK (R187237 wire 1494; R188607 wire 988). Thus `RandomGameOver_Die2` was not dropped as previously assumed; it could be mis-translated as the checkpoint ACK. The earlier claim that this packet was safely dropped was wrong.
- Added semantic opcode identity metadata to `NetPacket` via `RoomOpcodeSymbol` and a symbol-aware `WriteRoomOpcode(ushort, string)` overload.
- Updated `RandomGameOver` to explicitly identify the checkpoint ACK and `RandomGameOver_Die2` to explicitly identify the Notify symbol.
- Updated `Account.TranslateRoomInnerTx` to fail closed for logical 1297 unless the semantic identity is exactly the checkpoint ACK. The Notify serializer and raw byte-array sends without symbol metadata are dropped. The existing proven checkpoint mapping is retained; no wire alias was guessed.
- Extended static acceptance assertions to cover the metadata, explicit identities, and ambiguous-value drop behavior.
- Re-fetched changed sources and both profile translators. Confirmed R187237 1297->1494 and R188607 1297->988 mappings are for Checkpoint ACK only.
- No Node execution, C# build, CI, or live-client validation was run. Next required evidence is a genuine R188607 Notify opcode from the client table or a packet capture.


### 2026-12-18 — Discover R188607 Farm Craft outer TX collision
- Traced Farm Craft responses end-to-end: RoomServer serializers write outer `eServer_FARM_CRAFT_PROTOCOL` (not `WriteRoomOpcode`); RoomServer Account forwards the outer bytes to AgentServer; AgentServer ClientConnection.SendAsync(byte[]) applies the connection Profile's outer TX resolver before socket output.
- Confirmed RoomServer's duplicated `RoomOpcodes.eServer_FARM_CRAFT_PROTOCOL` currently has logical value 2166. R188607 outer manifest has `eServer_TRIPLE_BBOB_PROTOCOL` raw 2166 -> logical 2174; its broad TX map inverts this to logical 2166 -> wire 2174. R188607 TSV has Farm Craft at wire 2158, but the symbol is absent from AgentServer's outer Opcodes enum and outer table. This means R188607 Farm Craft responses can be translated as Triple Bbob (2174), not Farm Craft (2158).
- R187237 differs: its Triple Bbob entry is identity 2174, and 2166 is not in the currently approved TX set, so Farm Craft 2166 passes through unchanged to its R187237 wire value.
- Tower Event outer request routing was separately confirmed in ClientConnection and both Profile manifests; it is not a Room-inner translator concern.
- Do not add a second mapping for logical 2166: OpcodeTxResolver rejects conflicting duplicate logical keys, and the numeric value belongs to another R188607 symbol. A proper fix needs a unique shared internal Farm Craft logical ID (or explicit semantic envelope), mapped to R187237 wire 2166 and R188607 wire 2158, while preserving the existing owner-approved R187237 TX activation boundary. No code mapping was added pending a safe activation design.
- Source-level investigation only. No Node execution, C# build, CI or live-client test was performed.


## 2026-12-18 — Farm Craft outer-TX evidence correction

- Confirmed `eServer_FARM_CRAFT_PROTOCOL` is present in the R188607 TSV at wire opcode `2158`.
- Confirmed the generated `R188607OpcodeTable` intersects native client symbols with the Server `Opcodes` enum. Farm Craft is absent from that table because no matching Server enum symbol exists; R188607 `ApprovedTxEntries` is empty and broad TX entries are derived only from the generated table.
- Confirmed `Opcodes.cs` has no `FARM_CRAFT` symbol. The R187237 generated table also has no Farm Craft symbol.
- Therefore a server logical TX mapping cannot be safely inferred from wire opcode 2158. No source mapping was added. Earlier wording that called this a confirmed Farm Craft TX defect is narrowed: the wire symbol is known, but the server packet serializer and forwarding path remain unlocated.
- Next: locate the actual Farm Craft handler/serializer, trace RoomServer-to-AgentServer forwarding and the final SendAsync boundary, then choose a typed profile-aware wire representation only if evidence requires it.
- Verification: source inspection only; no Node test execution, C# build, CI, or live-client test.


## 2026-12-18 — Farm Craft namespace correction

- Corrected the previous outer-TX classification: `eServer_FARM_CRAFT_PROTOCOL` is declared in `RoomServer.Structuring.Opcode.RoomOpcodes` as legacy Room logical opcode `2166`. Its `eServer_` prefix does not make it an AgentServer outer packet.
- R188607 TSV confirms wire opcode `2158` for the symbol, but `R188607RoomOpcodeTranslator` has no logical-2166 mapping. `R187237RoomOpcodeTranslator` also has no mapping for logical 2166. Thus current Room-inner TX fails closed for this opcode.
- R187237 wire value is not established. Do not assume logical 2166 is also the R187237 wire value; require its client TSV or packet evidence.
- The earlier check of AgentServer `Opcodes.cs` was the wrong namespace and did not resolve the Room-inner mapping. The serializer/call site emitting this opcode remains unlocated.
- No code mapping change was made. Next trace exact uses of `eServer_FARM_CRAFT_PROTOCOL` / `WriteRoomOpcode(2166)`, identify direction and packet boundary, then verify R187237 wire value before any profile-specific mapping.
- Source inspection only; no Node test execution, C# build, CI, or live-client test.


## 2026-12-18 — Farm Craft dual-boundary Profile mapping implemented

- Confirmed the native symbol from both CSVs: R187237 wire 2166, R188607 wire 2158; shared Room logical ID 2166.
- Traced inbound: profile-specific packed Room outer envelope (R187237 1885 / R188607 824) -> `GameRoomHandle.Handle_PackedRoomWrap` -> `RM_Packet` -> session-profile `RoomOpcodeTranslator.TryTranslateRx` -> RoomServer FarmCraft subcommand dispatch. Added Room RX/TX mappings for both Profiles (R187237 identity 2166; R188607 2158 <-> 2166).
- Traced outbound separately: FarmCraft serializers use `ns.WriteOP`, not `WriteRoomOpcode`; RoomServer Account therefore forwards these as non-RMI raw bytes. AgentServer's non-RMI receive branch calls `ClientConnection.SendAsync(byte[])`, which applies the Profile outer TX resolver. Added shared AgentServer logical enum `eServer_FARM_CRAFT_PROTOCOL=2166`, R187237 identity manifest row, and R188607 approved RX/TX pair (2158 -> 2166; 2166 -> 2158), gated by existing translation flags.
- Corrected R187237 table generator input from `csv/trgame_unpacked_opcode.csv` (R188607) to `csv/archive/R187237/trgame_unpacked_opcode.csv`. Exact table comparison also found and restored omitted R187237 row `eServer_MISSION_USER_MISSION_UPDATE_FAILED_ACK` (wire 1841, logical 257).
- R187237 Agent manifest: 738 entries / 104 identity / 634 reshuffled. R188607 Agent manifest: 729 entries / 18 identity / 711 reshuffled. Preserved existing R188607 Game Option cross-name alias in its generator. Room translators: 260 mappings per Profile / 520 RX+TX dictionary pairs.
- Updated R187237 carryover and mutation-control fixtures, R188607 profile acceptance assertions, and the Multi Profile Isolation Audit.
- Static source/table consistency checks passed. No Node acceptance execution, generator execution, C# build, CI, or live-client validation was performed.


### 2026-12-18 — Room opcode collision and serializer boundary audit
- Parsed the complete `RoomOpcodes.cs` enum (268 declarations): 266 `eRoom_*` symbols, the packed protocol wrapper, and the FarmCraft alias. Only one duplicate numeric value exists: logical 1297 is shared by `eRoom_SURVIVAL_RANDOM_GAMEOVER_CHECK_POINT_ACK` and `eRoom_SURVIVAL_RANDOM_GAMEOVER_NOTIFY`.
- Verified both 1297 serializers carry explicit semantic symbols through `NetPacket.WriteRoomOpcode(logicalOpcode, logicalSymbol)`. `Account.TranslateRoomInnerTx` permits only the checkpoint ACK mapping and drops the notify/unlabelled case. No additional numeric collision was found.
- Cross-checked R187237 translator comments against enum names: 259 exact `eRoom_*` symbols plus FarmCraft are mapped; seven remain intentionally unmapped (the ambiguous 1297 notify plus `eRoom_EnterEvent`, `eRoom_GetBox`, `eRoom_GetBox2`, `eRoom_GiveUP`, `eRoom_UserGetItemInfo`, and `eRoom_RX_1824`). No speculative aliases added.
- Reconfirmed the three FarmCraft RoomServer serializers use ordinary `ns.WriteOP(RoomOpcodes.eServer_FARM_CRAFT_PROTOCOL)`, while Room-inner serializers use `WriteRoomOpcode`; this preserves the distinct outer-TX versus packed-inner-RX boundary.
- Source inspection only. No Node execution, C# build, CI, or live-client validation was run.


### 2026-12-18 — Complete RoomServer packet serializer inventory
- Scanned all 234 C# files in `RoomServer/RoomServer.Packet.Send` for `WriteRoomOpcode` and direct `WriteOP` calls.
- Room-inner serializers use the explicit `WriteRoomOpcode` marker. The only direct `WriteOP(RoomOpcodes.eServer_FARM_CRAFT_PROTOCOL)` cross-namespace case is the three known FarmCraft response serializers; this is the already-documented outer-TX path, not a missing Room-inner marker.
- Checked all 69 distinct outer `Opcodes.eServer_*` symbols found in the serializer inventory against AgentServer `Opcodes.cs`, `R187237OpcodeTable.cs`, and `R188607OpcodeTable.cs`: all 69 exist in the shared enum and both Profile tables. No missing outer opcode symbol found in this serializer set.
- Audited all four dynamic `GameRoom_RoomOptionAck` call sites in `RoomServerHandle.cs`; each passes an explicit logical `RoomOpcodes.eRoom_*` ACK symbol (title, password, item mode, stepping mode), so they flow through the same Profile-aware Room-inner TX mapping.
- Combined with the prior enum collision audit, no new mapping defect was established in the 234-file send-serializer inventory. Remaining seven Room enum symbols are unused/unmatched by current mapping and remain intentionally fail-closed pending packet/client evidence.
- Source inspection only. No Node acceptance execution, C# build, CI, or live-client validation was performed.


### 2026-12-18 — Room dispatch cases versus Profile RX mappings
- Parsed all 118 `case RoomOpcodes.*` labels in `RoomServer.AgentServer.Handle_RoomPacket` and compared them with both Profile Room RX translators. 112 dispatch symbols have mappings in both Profiles; six are absent from both.
- The six unmapped cases are not missing Room mappings: five Tower Event aliases (`eRoom_EnterEvent=2104`, `eRoom_GetBox=2106`, `eRoom_GetBox2=2108`, `eRoom_GiveUP=2109`, `eRoom_UserGetItemInfo=2111`) numerically alias AgentServer outer `eServer_TOWER_OF_ORDEAL_EVENT_*` request symbols; the remaining `eRoom_RX_1824=2213` aliases outer `eServer_SUBJECTKING_QUESTION_REQ`.
- Confirmed `ClientConnection` has dedicated outer dispatch cases for all six semantic requests (Tower Event five operations and Subject King request). The outer Profile RX table maps R188607 native IDs to the shared outer logical IDs; R187237 identities remain unchanged. The RoomServer cases are legacy duplicate aliases and are unreachable through the current fail-closed Room RX translator. Do not add these as Room mappings or double-dispatch them.
- Result: all 118 Room dispatch cases are now classified; 112 are actual Room-inner mapped cases and six are outer-protocol aliases intentionally excluded from Room translators.
- Source inspection only; no Node acceptance execution, C# build, CI, or live-client validation.


### 2026-12-18 — Fix unmarked Game Result inner payload
- Found two raw Room-inner builders in `GameModeHandle.GenResult_ForMiniGameMode` and `GameRoomEvent.GenResult`. Both produce a payload beginning with logical `eRoom_GAME_RESULT_RANK=96`, then pass it to `GameRoom_GameResult2`.
- `GameRoom_GameResult2` previously copied the complete byte array into an unmarked `NetPacket`. `Account.SendAsync(NetPacket)` therefore treated it as an outer packet and skipped session Room TX translation / RMI wrapping. This bypassed the profile-specific Room mapping (R187237 logical 96 -> wire 1006; R188607 logical 96 -> wire 924), and could emit opcode 96 at the wrong protocol boundary.
- Fixed `GameRoom_GameResult2` to call `WriteRoomOpcode(eRoom_GAME_RESULT_RANK, semantic symbol)`, then append the original payload body from offset 2. This preserves the body bytes and routes the packet through the existing session-profile Room TX translator and private RMI envelope.
- Added static acceptance assertions proving the serializer marks the inner opcode, copies only the body, and both normal and mini-game result paths use this serializer.
- No protocol mapping values changed. Source-level reasoning only; Node acceptance, C# build, CI, and live-client tests have not been run.


### 2026-12-18 — Lobby Event bootstrap and mission foundation audit
- Confirmed `MissionHolder.LoadMissionDataInfo()` runs in the DB initialization task before `AutoEnableServerWhenDatabaseReady()` sets the server ready gate. It loads daily mission schedules, collection mission definitions, quest-to-mission links, and active `EssenQuestEventInfo` quest IDs.
- Confirmed login bootstrap sends four quest/event packets after nickname and farm bootstrap: `QuestUserInfo_ACK` (account quest rows), `QuestEventNotify_ACK` (active quest IDs from `MissionHolder.QuestEventInfo`), `GetLobbyQuestUserInfo` (currently a fixed 9-byte body), and `GetLobbyQuestEventNotify` (currently a hardcoded four-ID body). They are sent only after the account has a nickname.
- Confirmed both quest event notification serializers and the two Lobby Quest serializers have Profile opcode-table entries for R187237 and R188607; native wire values differ by Profile and existing outer TX resolver handles them.
- Daily mission requests are routed to the real `Mission` handlers for list and finish-count data. Event daily mission status request is routed to `UnknownHandle.Handle_FF5602`, which echoes the group ID and sends a provisional 23-byte zero-filled body; the ACK source explicitly says field layout is not measured. Do not replace with guessed DB fields until packet/client evidence establishes the structure.
- Collection Helper request (logical 1747) is captured by `PackedAckMap` before `LobbyUnhandledHandle` and currently receives a generic one-int empty ACK. It is not a functional Collection Helper data implementation.
- `MissionHolder.QuestEventInfo` is loaded from `EssenQuestEventInfo where fdIsUse=1` and consumed by `QuestEventNotify_ACK`; no separate caller was found for this loader data outside that login push.
- Next Foundation work: obtain/inspect client-side event status and collection-helper response layouts, then replace the provisional status ACK and empty Collection Helper ACK with data-backed handlers. Do not invent field layouts or change login burst ordering without capture evidence.
- Source inspection only; no Node acceptance execution, C# build, CI, database runtime, or live-client validation was performed.

- Clarification: `eServer_COLLECTION_MISSION_GET_USER_MISSION_REQ` (logical 1083) is a different, already data-backed protocol. It routes to `Mission.Handle_CollectionMissionInfo` and serializes the `EssenCollectionMissionInfo`-derived list via `CollectionMissionInfo_ACK`. Do not confuse it with Collection Helper (logical 1747), which is still the generic empty-ACK stub.


### 2026-12-18 — Initialize per-account Daily Mission data on demand
- Source trace found that `Account.DailyMission.MissionInfo` starts empty. The normal login path did not call `mission_AddUserOneDayMissionList`; the only prior caller was the midnight `MissionManager` loop, which repopulates accounts already online at the reload boundary. New logins after that boundary could reach `GetUserDailyMission_ACK` with an empty in-memory list.
- Added `Mission.EnsureUserDailyMissionLoaded`: under the account's existing `missionLock`, it calls the existing DB-backed `usp_mission_AddUserOneDayMissionList` initializer only when the account list is empty, then hydrates the same accumulative condition rows previously built by `MissionManager`. Uses `TryAdd` to keep repeated requests safe.
- `Handle_GetUserDailyMissionInfo` now ensures the per-account snapshot exists before serializing the ACK. Midnight `MissionManager` now calls the same helper with `reload:true`, preserving its clear/reload/finished-count reset behavior and eliminating duplicate initialization logic.
- Extended static acceptance assertions for first-request initialization, account locking, DB initializer reuse, condition hydration, and shared midnight reload path.
- No SQL definition was found in the accessible Library; the implementation reuses the existing stored procedure and existing midnight caller rather than inventing a new schema or procedure. Node acceptance execution, C# build, CI, database runtime, and live-client validation have not been performed.


### 2026-12-18 — Event Mission Status malformed-request guard and remaining schema blockers
- Re-traced logical request `eServer_ONEDAY_MISSION_GET_EVENT_MISSION_STATUS_REQ=205` through ClientConnection to `UnknownHandle.Handle_FF5602`. It previously fabricated group=0 whenever fewer than four request-body bytes remained, then sent the padded ACK. It now requires an authenticated/current account and at least one 32-bit group field; malformed/truncated requests are logged and dropped rather than answered with invented group 0. Valid requests retain the existing response while ACK layout is unmeasured.
- Re-confirmed Event Status ACK evidence: the 27-byte body (group + 23 padding bytes) makes a 29-byte packet and matches the currently observed 29-byte consumption; shorter six-byte reply overpopped and 70-byte padded reply left 41 bytes. This constrains packet length but does not identify the 23 bytes' field semantics. Do not claim Event Mission Status is complete.
- Re-confirmed Collection Helper logical REQ 1747 -> ACK 1976 is caught by `PackedAckMap` before `LobbyUnhandledHandle`, and currently emits `PackedEmptyAck` with one integer. It is not a real user-mission data handler. Existing `CollectionMissionInfo_ACK` belongs to the separate Collection Mission protocol (logical REQ 1083) and reads `EssenCollectionMissionInfo`; it is not evidence for Collection Helper's schema. Existing Item Collection renewal handlers/tables are another distinct protocol and must not be conflated with Collection Helper.
- Re-confirmed login quest bootstrap sends separate messages: `QuestEventNotify_ACK` from active `EssenQuestEventInfo` quest IDs; `GetLobbyQuestEventNotify` with fixed four-ID payload; `GetLobbyQuestUserInfo` with nine zero bytes; and `QuestUserInfo_ACK` from account quest rows. The latter two/fixed list remain unverified against current R188607 client layout. No safe schema unification is justified yet.
- Added acceptance assertions for the malformed-request guard and to preserve an explicit marker that Event Status ACK and Collection Helper remain unmeasured/generic stubs. Source-level checks only; no Node execution, C# build, CI, database runtime, or client validation.


### 2026-12-18 — Data-drive Lobby Quest Event Notify
- Compared the target R188607 source with the R186937 reference repository. The reference implements `MissionHolder.LobbyQuestEventTypes`, loads active types from `essenlobbyquesttypeinfo`, and builds `GetLobbyQuestEventNotify` from those rows instead of hardcoding IDs 1-4.
- Ported the proven data flow into R188607: load `fdQuestType` where `fdActive=1`, current DB time is between `fdStartTime` and `fdEndTime`, and `fdQuestType>=1 AND fdQuestType<4`; order ascending and de-duplicate. Type 4 is excluded because the client enum treats it as the Max sentinel, not a valid event type.
- `LoadMissionDataInfo` now loads this list during DB initialization. `GetLobbyQuestEventNotify` now serializes flag=1, the active count, and each active type, preserving the existing packet opcode and last-byte behavior (this serializer did not write last before the change either).
- Added static acceptance assertions for DB filters, loader invocation, dynamic serialization, and exclusion of the fixed four-ID payload.
- This closes only the Lobby Quest Event Type Notify bootstrap subcomponent. It does not resolve the separate Event Mission Status ACK field layout, Collection Helper user-data schema, or the fixed Lobby Quest User Info payload. Source-level only; no Node execution, C# build, DB runtime, CI, or live-client validation.


### 2026-12-18 — Type155 numeric namespace collision ruled out
- Rechecked Research resource `script/mission/essenemblemmissioninfo.txt` (SHA `c4c8143192a587845e238896a1708f449f85f877`): row `4973,0,155,0` maps Emblem mission 4973 to Emblem identifier 155; this resource has no Helper mission 23769 row.
- Cross-joined EmblemInfo `fdNum=155` (“รักผู้ส่งสาร”) to its corrected `fdHiddenRank=41013`, `fdItemNum=41014`, then confirmed ItemEX rows 41013 and 41014 exist (SHA `fc51cef7123a7fdd398a7faf2b7c05a3e6ae8b92`). This is an Emblem metadata-to-ItemEX resource join only.
- Disambiguation: EmblemMissionInfo `fdEmblemNum=155` is not the Helper mission condition code `Type=155` for mission 23769 / group 13360 / condition 62333. No linkage between Emblem mission 4973 and Helper mission 23769 is established; no user ownership or progress semantics are inferred.
- Updated `reports/R188607/R188607_Type155_Collective_Condition_Resource_Crosswalk.md` with the bounded result. No Production C#, opcode, SQL/schema, migration, config or DB changes; no Build/runtime/packet/Live Client test.


### 2026-12-19 — Type155 non-Type-4 auxiliary ownership branch narrowed
- Re-disassembled Client predicate 0x140CB7B10 from the uploaded R188607 binary. Confirmed the non-Type4 +0x138 branch is distinct from the +0xE78 PC Room and +0xE88 KeepItemList fallbacks and is evaluated before normal +0xB0 linked recursion.
- The +0x138 pointer's record DWORD +0x04 selects between a 0x438 branch (descriptor ItemNum lookup, Type3 +B0 resolution, then a second lookup in auxiliary bundle sub-tree +0x30) and an alternate primary-tree lookup. The bundle initializer creates four tree headers at offsets +0x00/+0x18/+0x30/+0x40. Null +0x138 instead selects between an unnamed +0x4C / WORD +0x02==0x00C8 gate and ordinary Avatar-cache helper path.
- Added detailed evidence and boundaries to RecursivePredicate report §59 and .ai/NEXT_TASKS.md. No resource/DB/Server producer has yet been tied to these auxiliary maps; no production code or SQL changed. Static disassembly only; no DB runtime, build, or live Client verification.


### 2026-12-19 — Type155 auxiliary bundle cross-callers traced
- Full binary xref scan found additional consumers of 0x14128B8D0. Helper 0x14128C360 counts primary-list entries by record DWORD +0x30 == supplied key (callers include 0x1405AD6F8). Helper 0x14128C690 scans the primary list, resolves record +0x30 through separate global tree 0x14298A300, and tests a linked Type3 descriptor's nested +0x138 record DWORD +0x04 == 0x3F2 (callers include 0x14040E894 and four other sites).
- These are distinct from the Type155 predicate's 0x438 sub-branch. The auxiliary bundle is shared by multiple Client code paths; its primary-list population/resource owner and the semantics of record +0x30 remain unresolved. No Server producer/SQL bridge established.
- Added RecursivePredicate report §60 and NEXT_TASKS entry. Static binary analysis only; no production code/SQL changes, DB execution, build, or live Client test.


### 2026-12-19 — Shared Avatar inventory reader extracted for Type155
- Added AgentServer.Database.CharacterAvatarItemRepository.LoadCharacterAvatarItems(userNum, character, position) and moved the existing usp_getCharacterAvatarItem stored-procedure mapping into this read-only service.
- Updated ItemHandle.getCharacterAvatarItem to call the shared service. Kept the existing packet handler's first-full-inventory request behavior, owned-character filtering, empty ACK, paging, and packet serialization in place. Added the new source file to AgentServer.csproj.
- Added a source acceptance script at tools/tests/type155_avatar_inventory_repository_acceptance.js to assert the procedure parameters/result fields, expiry mapping, handler delegation, and preservation of packet responsibilities.
- This is only a code-structure extraction; no ownership semantics, SQL, mission progress, or opcode behavior changed. Acceptance script has not been executed and no C# build, DB runtime, or live Client test has been performed.


### 2026-12-19 — Corrected R188607 resource repository source
- User clarified that exact tblAvatarItemDesc data is in Vaelith7K/TalesRunner-R188607-Server-Research. Confirmed repository access and exact resource paths/blob IDs. The earlier statement that the file was unavailable was wrong because only ChatGPT Library had been searched.
- Added report §62 and NEXT_TASKS correction. Full ItemDesc UTF-16 resource is 60.5 MB and cannot be returned in one connector response; bounded retrieval still needed to recover full header and sample rows. Do not guess the name for positional token index 20.
- No Server code or SQL changed.


### 2026-12-20 — Lobby Event shell vs EventChannelRenewal Main UI initialization gate
- Re-read the R188607 Lobby/Event audit and the active Research repository's exact selected resource files. The R188607 selected UI config is index 3 (2023_DimensionTryOut); its Main UI resource selects the 2023_DimensionTryOut_Main.gui family and RequestItem=103528. The selected Lobby EventChannel resource and selected Main UI resource are distinct local configuration inputs.
- The Client Main UI initialization routine at VA 0x1401F28E0 performs local resource/category setup, then conditionally sends raw 542 GET_AVATAR_ITEM_ONE_REQ (one Int32 from the selected RequestItem, gated by EventChannel manager byte +0x78 and positive RequestItem), followed by raw 1199 NEW_SEASON_PASS_USER_INFO_REQ with an empty application body. Raw 1199 is unconditional within this observed Main UI initialization path.
- The active Server already maps/routes raw 542 to ItemHandle.Handle_GetAvatarItemOne and raw 1199 to CompetitionEventHandle.Handle_NewSeasonPassUserInfo, with their existing ACK serializers/translations. Do not add duplicate bootstrap handlers or guessed ACKs.
- Reinterpret the supplied 22:16:52–22:17:22 log carefully: neither raw 542 nor raw 1199 appears. Absence of conditional raw 542 alone is weak evidence. Absence of raw 1199 is a useful marker that the Main UI initialization send block was not reached during the captured interval (or that the capture/log window did not include that moment / was filtered). This still does not identify why the LobbyEvent control did not transition into that UI, and does not prove that raw 1199 is the click-time request.
- Keep the user's R187237 comparison bounded: it renders the Lobby Event shell but its activity functions do not work; this does not prove that R187237's shell click binding and R188607's EventChannelRenewal Main UI are the same route. R188607 binary evidence separately shows a LobbyEvent control constructor, a legacy Popup_ command route, and independent EventChannelRenewal UI factory/open paths. The missing edge remains the actual gui\\lobby\\lobby.gui action binding or an observed runtime callback from LobbyEvent to the relevant open path.
- No production C#, opcode mapping, SQL, schema, or runtime config changed. No build or live-client test performed. Next: resolve the LobbyEvent click/action binding and verify whether it invokes the legacy popup path or EventChannelRenewal open callback; use raw 1199 only as a Main UI initialization marker, not as an assumed click-time packet.


### 2026-12-20 — Corrected Lobby Event route and resource boundary
- Re-read the complete audit in chronological order and found a later, stronger section that supersedes the preceding Main UI marker interpretation. Explicitly withdraw the claim that raw 1199 absence proves EventChannelRenewal Main UI initialization was not reached; raw 542/1199 are not established as the first-open requests for the visible Lobby Event shell. The previous appended statement treating raw 1199 as an unconditional marker for this particular Lobby Event navigation is not valid evidence for the observed blank central panel.
- Confirmed the conditional executable route already documented: CTRLobbyUI generic command `LobbyBtn` → helper `0x1410269C0` → vtable slot `+0x408` / slot 129, gated by UI object DWORD `+0xD4 == 1` and earlier helper guards → callback `0x14102B520` → manager byte `+0x38=1` → `CTRNetPlayManager::openEventChannel` at `0x14164CF00` → `CTREventChannelRenewalUI`. This is a code-level route for the literal command `LobbyBtn`, but it still does not prove `LobbyEvent` emits that command. Do not conflate it with `SubLobbyFrame/EventChannelBtn`, `RunChannelBtn`, or legacy `Popup_PierootPartyBtn`.
- Re-read exact active R188607 resource manifests from the Research repo: EventChannelData selects index 3 / 2023_DimensionTryOut and has `StartEventChannel=false`; EventChannelRenewalLobby selects `gui2/2023_DimensionTryOut/Lobby/2023_DimensionTryOut_Lobby.gui`; EventChannelRenewalUI selects `gui2/2023_DimensionTryOut/Lobby/2023_DimensionTryOut_Main.gui`, tab resources, DefaultCategoryIndex=1, CollectionCategoryIndex=3, RequestItem=103528. Category index 3 has only the configured Lobby, Daily Mission, Season Pass, and Collection entries. These manifests identify the intended R188607 UI assets/categories, not the click binding or central-content server data source.
- Inspected `script/jsoneventpageinfo.txt`: its only listed page is `gui2/PierootParty/Lobby/PierootParty_Lobby.gui` with Story/navigation buttons. This supports a separate legacy Popup_ page path; it is not evidence that LobbyEvent opens EventChannelRenewal Main UI.
- The Research repository tree has 5,557 paths and contains the EventChannelRenewal manifests and legacy event JSON, but no extracted root `gui/lobby/lobby.gui` action-binding content and no 2023_DimensionTryOut GUI resources. The executable proves it loads `gui\\lobby\\lobby.gui`; without that serialized resource or a runtime command trace, the `LobbyEvent` → command binding remains unknown.
- The supplied log's raw 2372 `SHOWLESS_POPUP_WINDOW_SET_TIME_REQ` remains a separate lead; no causal link to the blank Event central content is established. Do not implement a guessed handler/ACK.
- No production C#, SQL/schema, opcode mapping, or runtime configuration changed. No build or live Client test performed. Next research must resolve the LobbyEvent binding (resource bundle or runtime command trace), then trace openEventChannel's state/network receive path and the data source/parser that fills the selected Main UI's central content. Keep all findings R188607-client-derived.


### 2026-12-20 — User correction: active R188607 Event target is 2025_Atelier
- The user had already stated that the active Event content is **2025_atelier**. The prior investigation incorrectly treated EventChannelRenewal manifest SelectIndex=3 / 2023_DimensionTryOut as the active R188607 target. Withdraw that active-target conclusion; do not use 2023_DimensionTryOut as the implementation target.
- Rechecked Research repo tree commit `3b0f4718fc57ba9b1a8ab00085fc4f95aa56654f`: it contains the `gui3/2025_atelier/` Lobby resource family (Lobby, Mission, Season Pass, Collection, Trading Post, Auction, My Atelier and background GUI assets).
- Confirmed separate 2025 resource selectors: `script/eventchannel/dailymission/eventchanneldailymission.data` has ActiveIndex=6 and GUI prefix `gui3/2025_Atelier/Lobby/2025_Atelier_`; `script/eventchannelrenewal/auction/eventchannelauction.data` has SelectIndex=2 and 2025_Atelier auction GUI paths.
- The EventChannelRenewal Main/Lobby manifests still contain 2023_DimensionTryOut. They are a legacy/configuration branch in this snapshot, not sufficient evidence to override the user's explicit active-target statement. Prior audit wording calling them the selected active R188607 Event resources is superseded.
- Next: trace the actual Lobby entry and 2025_Atelier page loaders, then disassemble exact R188607 request serializers/receive parsers for the 2025_Atelier features. Do not use 2021 DB logic as implementation basis. No production C#/SQL/opcode/runtime changes; no build or live test claimed.


### 2026-12-20 — 2025 Atelier Event-channel selectors and first confirmed Server response defect
- R188607 Research confirms `script/eventchannel/eventchannelppver2data.data` ActiveIndex=3 selects `gui3/2025_Atelier/Lobby/2025_Atelier_`, HarvestType=386, PuzzleKind=37, PGNum=87. `eventchannelgameroomui.data` entry 8 selects the 2025 Atelier room/background GUI, TeamIndex1=148, room kinds 392–400. This is independent confirmation of the user's 2025 Atelier target; EventChannelRenewal/2023 is not the implementation target.
- Other resource values: Daily Mission ActiveIndex=6 / MissionType=67 / HarvestType=386 / PuzzleKind=33 / PGNum=82; Atelier Collection Category Group=21 / CollectionType=175; Bundle group=22; My Atelier Group=23 / CollectionType=187; ArtDrawing CombinationShop COLLECTION_TYPE=1; TradingPost HarvestType=386.
- The supplied 22:16:52–22:17:22 Client capture contains ItemCollection_PROTOCOL inner=2 requests for themes 13,21,22,23,24 and 33 CollectionMission requests.
- Confirmed defect: `LobbyHandle.Handle_ItemCollectionProtocol` previously routed every nonzero inner=2 theme to aggregate USER_INFO because its condition was `theme <= 0 || inner == 2 || inner == 3`. Changed it to `theme <= 0 || inner == 3`, so nonzero theme requests reach the existing theme-value ACK path; added inner/theme/value logging.
- Added request-level type/found/count logging to `Mission.Handle_CollectionMissionInfo`; added startup row/type and `fdType=175` availability logging in `MissionHolder.Mission_LoadCollectionMissionInfo`. No SQL/schema/DB rows were invented or changed.
- Commits: LobbyHandle `6910d7a9dcda0eb9504cf2109ce5c135d92ef2f9`; Mission `39d49f20644a0a5c77a736aabfa8f6a6841820f1`; MissionHolder `2953d6cfcf460ce8873c536bf153372770ae5201`. Readback verified at HEAD `2953d6cfcf460ce8873c536bf153372770ae5201`.
- Still unresolved: top-level Lobby control-to-command binding. Research lacks `gui/lobby/lobby.gui` and `script/EventChannelListInfo.txt`. Binary proves generic `LobbyBtn` can call `CTRNetPlayManager::openEventChannel`, but does not prove visible `LobbyEvent` emits that command. Do not conflate this with the 2023 EventChannelRenewal UI.
- No build or live Client test after these commits. Runtime logs must confirm per-theme values and actual DB availability for type 175 before declaring the full Event page functional.


### 2026-12-21 — R188607 2025 Atelier Event catalogue + Lobby GUI follow-up
- Research branch `Vaelith7K/TalesRunner-R188607-Server-Research:main` read at commit `9be91d63932e102f3f6e887f44d81dd665279d94`. Correct Event list resource path is lowercase `script/eventchannellistinfo.txt` (blob `dc0c791fc8dc394cb2e49cf7dbb3dd3521e8e3c6`); the row `2025Atelier,45,47` registers the Atelier Event Channel at order/index 45, type 47. Previous uppercase path 404 was case mismatch, not missing file.
- Research `gui/lobby/lobby.gui` uploaded by user and read back (blob `e953f3c82345410055149b2c73b13e2387805e8d`); binary strings contain two `EventChannelBtn` controls and `NewImg2025_Atelier`. The serialized action binding is still not established; do not claim this control sends `LobbyBtn`.
- Research `gui3/2025_atelier/lobby/2025_atelier_lobby.gui` (blob `5282d6ebec169a4de6b76452642d3c81837b2216`) confirms local buttons Mission, Collection, SeasonPass, Exchange, Auction, ArtDrawing, Lottery. This is local page composition only, not a network protocol contract.
- Correct actual script resource casing: `script/eventchannel/winter2025/atelier_leaflet.txt`, `atelier_seasonpassdata.data`, `atelier_roominfo.txt`. Keep literal case in data values while tracing resource loading.
- Do not equate the 7 raw EventChannelRenewal request capture routes with top-level Atelier entry/bootstrap; no proven link. Correct native guard interpretation: helper condition `[object+0xD4] == 1` branches away from the generic `LobbyBtn` callback. The visible EventChannelBtn -> LobbyBtn edge remains unproven.
- Audit report updated in commit `d4d0b1b2ed81b92ea73376f2fc5415e190175a27`. No production C#/opcode/SQL/config changes, build, or live Client test performed.
- Next: resolve EventChannelBtn serialized action binding or runtime callback; tie type 47 to the exact native open path; trace the 2025 Atelier initialization/data loaders independently; implement only proven R188607 request/ACK contracts.


### 2026-12-21 — Native EventChannelBtn dispatch branch
- Exact R188607 Client executable SHA-256: `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`.
- Native Lobby/UI dispatcher at VA `0x141242FC5` compares the runtime control name against `EventChannelBtn` (string VA `0x141EFA650`). This confirms a dedicated Client name-match branch, not merely an unused GUI string.
- The matching branch proceeds through UI transition/cleanup code and calls `0x14164B5B0`; it does not directly call `CTRNetPlayManager::openEventChannel` at `0x14164CF00`. The latter remains a separate generic `LobbyBtn` route via `0x14102B520`, with its own guards.
- `0x14164B5B0` dispatches on a Client mode/type value in range 0x34–0x55 via a jump table. Semantics and relationship to Atelier still unresolved; do not infer a network packet from this routine.
- No production code/opcode/SQL/config changes, build, or live Client test. Audit report updated at commit `61702177b5af34a57ea8826b0eb7d12674415686`.
- Next: identify dispatcher caller/class and state semantics; reverse relevant `0x14164B5B0` switch cases; trace type 47/index 45 into Atelier GUI loader and first network action; do not merge with `LobbyBtn` route absent a proven edge.


### 2026-12-21 — EventChannelBtn callee disambiguation
- Followed `0x14164B5B0` called by the native `EventChannelBtn` branch. It dispatches Client mode values 52–85 through jump table VA `0x14164C698` and writes localized strings into a UI control via `[rbx+0xA8]`; inspected cases show a UI text/label update routine, not packet construction/transmission.
- Atelier's Event Channel Type is 47, outside that switch range. Do not interpret this callee as the Atelier loader or as a Server packet path.
- The EventChannelBtn name-match branch is confirmed, but the actual Atelier page transition/data-loader and its first network action remain unresolved. No Server source/opcode/SQL/config change; no build/live test.
- Audit updated at commit `43129fa17c05fa4fba37436f9b14e03b2b930ed1`.

- Followed the EventChannelBtn dispatcher registration: function entry VA `0x141242760`, static code-pointer reference at VA `0x141EFA8C0` (file offset `0x1EFA8C0`). This proves a static registration/reference but not the owner class, serialized control binding, or click-to-Type-47 path. EventChannelBtn still has no proven packet send edge. Next trace is registration owner and catalogue Type 47 selection; no production Server changes/build/live test.

- R188607 EXE string inventory confirms non-Renewal Event Channel protocol symbols (GET_USER_POINT, GET_TEAM_LUCKYBAG, USE_DAY_PERIOD_POINT, SCHEDULE_REWARD_GET_USER_INFO / RECEIVE_REWARD request/ack families) alongside separate EventChannelRenewal symbols and Atelier Winter2025 resource paths. This proves Client vocabulary exists, not that these requests bootstrap the Atelier page. Do not add handlers/ACKs until call sites, payloads, and opcode mapping are proven. Audit updated with this distinction; no production change/build/live test.

- Important correction from Client binary: the small integers stored beside Event Channel protocol-name pointers are exact ASCII string lengths (40, 43, 46, 55, 56, 48), not opcode IDs. Do not use them as packet IDs. Registry entries establish symbol-name metadata only; call sites, actual opcode and payload remain unproven. Audit updated; no production changes/build/live test.

- Parsed the R188607 protocol-name registry: 16-byte records (pointer, 32-bit string length, padding). Event Channel names are interspersed among unrelated protocols; examples and offsets are in the Audit. Direct RIP-relative references to those specific records were not found in the static scan, but indirect/base-index access remains possible. Neither record ordinal nor length is a wire opcode. Next target is actual dispatch/serialization tables and send/handler call paths. No production changes/build/live test.


### 2026-12-21 — R188607 Event Channel opcode map resolved and version-disambiguated
- Re-materialized the supplied `trgame_unpacked(1).exe` from Library and verified SHA-256 `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`, matching the established R188607 executable identity.
- Compared all three uploaded opcode CSVs. `trgame_unpacked_opcode(2).csv` has 2,457 rows (SHA-256 `0e79f33d391291d48376bb6585e6e6ed52a30c317ec1ab5ccc363ba32cc0397b`), matching the R188607 configured wireNameTable row count 2,457. The unnumbered and `(1)` files are byte-identical 2,450-row tables (SHA-256 `bcc1fdfa3c40485a216cc2f54d398556bca64ffa90e3359b3df0b34a7e1198f0`) with different Event Channel mappings.
- Selected the 2,457-row table for R188607. Confirmed: GET_USER_POINT 1811/1277; GET_TEAM_LUCKYBAG 1227/1237; USE_DAY_PERIOD_POINT 1070/450; USE_EVENT_PERIOD_POINT 726/2036; SCHEDULE_REWARD_GET_USER_INFO 799/1007; SCHEDULE_REWARD_RECEIVE_REWARD 1579/927; GET_TEAM_LUCKYBAG_MATERIAL 1797/748 (REQ/ACK).
- The six request opcodes 726, 799, 1070, 1227, 1579, 1811 align with the R188607 raw opcode values previously observed in the user's capture as not present during that Event-opening interval. This validates mapping consistency, but not whether these requests are sent during initial Atelier page opening.
- The CSV Wire column is blank for these symbols; payload layout, ACK serialization, timing, and DB effects remain unproven. No production C#/opcode mapping/SQL/config change, no build, and no live Client test. Audit updated with the version comparison, complete opcode pairs, caveats, and next proof targets.


### 2026-12-21 — Corrected native Event Channel numeric-reference interpretation
- Re-opened and disassembled the exact R188607 EXE around the previously identified numeric constants. At VA 0x141041FA2, 726 is passed to helper 0x1419D3A10; that helper performs a hash-table numeric-key lookup and returns a string, after which the caller measures/copies the string. This is not packet send evidence.
- At VA 0x141240F97, 1070 is compared with a table size/capacity field and used in hash-slot calculation, not passed to a network sender.
- At VA 0x14167C677, 1797 is used in the same hash lookup pattern; a resolved string is subsequently passed through an indirect call. This does not prove a wire send.
- At VA 0x1417281A6, 1277 is passed to the same numeric-key-to-string helper and the returned string is copied. This is also lookup behavior.
- Helper 0x1419D3A10 checks table bounds, calculates a masked slot, loads an occupied entry, and returns the stored string or fallback. The preceding interpretation of these sites as native packet send/serialize call sites is withdrawn. They show a numeric-key string lookup only.
- Audit updated with this correction and revised proof targets. R188607 opcode CSV mapping remains established by profile-matched table evidence, but payload layout, ACK deserialization, and network send path remain unproven. No production Server code/opcode map/SQL/config change, build, or live Client test.


### 2026-12-21 — Corrected EventChannelBtn dispatcher registration xref coordinate
- Rechecked the exact R188607 PE section mapping: `.rdata` VA base 0x141C66000 maps to file offset 0x1C65400. VA 0x141EFA8C0 maps to file offset 0x1EFA8C0.
- Bytes at that location are ASCII `GoBuff` plus padding, not a qword pointer to dispatcher function 0x141242760. The earlier raw-byte search hit file offset 0x1EFA8C0 and mistakenly treated it as a VA pointer xref. Withdraw the claimed static registration reference and any inference about owner/class from it.
- The function at VA 0x141242760 and its EventChannelBtn name-match branch remain observed independently. Registration owner and serialized action binding remain unresolved. Future xref scans must convert VA/file offsets explicitly and validate candidate bytes before interpreting them as pointers.
- Audit correction committed as 07408fa2488b319bb707c86034118000e9545a7c. No production C#/opcode/SQL/config changes, build, or live Client test.


### 2026-12-21 — Correction: GoToPark_169 is not the Event Channel button
- User explicitly corrected that `GoToPark_169` is another Lobby button, not the Event Channel button. Withdraw the previous report's association of `GoToPark_169` with the Type 47 Event Channel.
- Park raw requests 296 (`PARK_ROOM_LIST_REQ`) and 545 (`MAKE_PARK_ROOM_REQ`) are unrelated to the top-level 2025 Atelier Event Channel entry. Do not use them as its bootstrap or room-join contract.
- Keep `EventChannelBtn` distinct from `GoToPark_169`, generic `LobbyBtn`, `Popup_PierootPartyBtn`, and EventChannelRenewal's seven request/ACK pairs. The exact EventChannelBtn callback/action binding to catalogue type 47 remains unresolved.
- Removed the incorrect `R188607_Atelier_Type47_GoToPark_Server_Route_Audit.md` report and replaced it with `reports/R188607/R188607_Lobby_Event_Control_Separation_Type47.md`. Updated Continuity and Master Progress to remove GoToPark/Park opcode assumptions from the Type 47 workstream.
- No Production Server handler, opcode mapping, SQL/schema, DB, build, or live Client state was changed by this correction.


### 2026-12-21 — EventChannelBtn → 2025 Atelier Type47 activation path resolved; LOGIN_OK context updated
- Parsed the R188607 `gui/lobby/lobby.gui` control records: `EventChannelBtn` and `GoToPark_169` are distinct ImageButton records; `NewImg2025_Atelier` is an Image element, not a button alias.
- Closed the native selection path: EventChannelBtn name match in `0x141242760` → selector population `0x1410620D0` → selection dispatcher `0x141059540` → Type47 object factory `0x14105ACA0` → `CTRWinterChannel2025Dlg` constructor `0x14016BB50` → selected object activation vtable slot +8 `0x14016CCC0`. This supersedes the earlier report statement that the EventChannelBtn-to-Type47 edge was unresolved.
- The Atelier dialog loads `gui3/2025_Atelier/Lobby/2025_Atelier_Lobby.gui`; it stores gate bounds 147 and 150. Activation `0x14016CCC0` calls `0x140D3F510`, which checks `CNetClientManager+0x9788` strictly inside the bounds; only 148 or 149 pass. R188607 `script/eventchannel/eventchannelgameroomui.data` entry 8 has `TeamIndex1=148`.
- Client LOGIN_OK parser `0x1407902C0` reads a UInt16 from body bytes 169–170 into `+0x9788`, followed by an 8-byte field beginning at body 171. Competition PartyUserInfo and PartyJoin ACK parsers also write PartyType to `+0x9788`; server `CompetitionEvent_PartyUserInfo` / `CompetitionEvent_PartyJoinOK` serialize the corresponding values as shorts.
- Server commits: `LoginUserInfo` now accepts a TeamIndex context and encodes it in the high UInt16 of the existing 32-bit reserve; `LoginTrafficManager` passes 148 only for ProfileId R188607. The low UInt16 remains zero, preserving the adjacent Client four-byte read. `SendAlreadyJoinedAtLogin` now warns when a retained PartyType other than 148 will override the Atelier context. No stale party data is suppressed or rewritten.
- Static source/resource/binary analysis only. No build, DB runtime or live Client test was performed. Page activation itself does not directly submit a packet; continue tracing first network request from Atelier feature controls. See `reports/R188607/R188607_Lobby_Event_Control_Separation_Type47.md`.


### 2026-12-21 — R188607 Atelier Type47 feature controls separated and first child requests traced
- Corrected the prior Type47 report's attribution: the `CTRWinterChannel2025Dlg` top-level activation path performs local GUI transition/schedule gating; it does not itself establish an automatic raw2169/raw2170 request burst. The earlier claim that those two protocol sends were activation-time bootstrap requests is withdrawn.
- Confirmed MissionBtn → `0x14020FF90` initializer → PointGathering builder `0x140756F00` → raw outer 2184 / nested command0 / Int32 argument0 / common send `0x1406E8F90`.
- Confirmed LotteryBtn creates/reuses its own lottery dialog and initializer callsite `0x14022523E` invokes the same builder with command0/argument0. It is a second distinct UI control using the same PointGathering request, not a different opcode.
- Confirmed AuctionResultBtn control branch at `0x14016FFAA` builds outer raw2170, nested command6, no args, and submits to `0x1406E8F90`. Client nested command6 is AttendanceResult; expected ACK command7. This is independent of AuctionAdmitBtn and root AuctionBtn.
- AuctionAdmitBtn is a separate control; it opens/uses the 2025 Atelier AuctionReadyPopup GUI through UI helpers `0x140181510` / `0x140181800`. No direct packet builder/send was found in this immediate dispatcher branch.
- Root AuctionBtn is a separate child UI control; native UI setup site `0x14016DF18` resolves the child by name and binds/updates its UI callback. The click callback and first protocol operation remain unresolved.
- ArtDrawingBtn creates its own controller and calls `0x140166860`. That controller conditionally calls ItemCollection builder `0x1407592B0` only when internal field +0x260 == 1; exact packet is raw2169, nested command2, theme23, flag0. Do not call this unconditional without knowing the runtime state.
- SeasonPassBtn controller uses virtual callback dispatch and its vtable has ItemLottery-related methods, but no outbound request serializer is yet proven from its button route. ExchangeBtn resolves generic controller key 0x4E2A and invokes an indirect method; no direct packet sender identified. CollectionBtn and MyAtelierBtn open separate controller objects with outbound edges still unresolved.
- Added `reports/R188607/R188607_Atelier_Type47_Feature_Request_Matrix.md` with exact button separation, request contracts, existing Server route status and next proof targets. Updated Control Separation report to remove incorrect bootstrap send claims; updated AI Continuity, Next Tasks and Master Progress.
- Server behavior changes already present: profile-guarded raw2170 TR Auction and raw2184 PointGathering capture-only adapters intercept before legacy logical dispatch, preserve Thank Offering raw2162→logical2170 and ItemCollection raw2169→logical2177, and deliberately send no ACK while data/response semantics are not proven. Both files are explicitly included in AgentServer.csproj; static acceptance scripts were added but not run.
- R188607 Client resource PGNum87 is marked fdUsing=false and ends 2026-02-11 06:00:00; no permission to force-enable it or populate rewards from static resource alone. No DB/schema writes were made.
- Static Client binary/resource and Server source inspection only. No Release build, DB runtime or live Client test was performed.


### 2026-12-21 — Type47 activation-time request burst confirmed; prior no-send statement withdrawn
- Revalidated the `CTRWinterChannel2025Dlg` activation method `0x14016CCC0` as the selected vtable slot +8 and checked its complete control flow.
- After the TeamIndex gate succeeds, callsite `0x14016D06F` invokes `0x1407592B0` with `edx=0x17` and `r8d=0`: raw outer2169 ItemCollection, nested command2, theme23, flag0. Callsite `0x14016D07C` then invokes `0x140759B70`: raw outer2170 TR Auction, nested command4 GetAuctionInfo, no arguments.
- The optional child lookup branch at `0x14016D03C..0x14016D05C` has a null path that jumps directly to `0x14016D05F`, the ItemCollection builder callsite. Thus both requests are emitted by Type47 activation after the gate; the ItemCollection request is not dependent on an optional child being present.
- The prior statement in this worklog and intermediate report version claiming activation has no direct packet sends is withdrawn. The activation burst is not inferred from EventChannelRenewal; it is directly visible in the Type47 activation function body.
- Corrected R188607_Lobby_Event_Control_Separation_Type47.md, R188607_Atelier_Type47_Feature_Request_Matrix.md, AI_CONTINUITY.md, NEXT_TASKS.md and MASTER_PROGRESS.md so all resume references reflect this route.
- Static binary evidence only. No Release build, DB runtime or live Client test.


### 2026-12-21 — AuctionBtn and Auction dialog child callbacks traced
- Correct command identity: root AuctionBtn string VA `0x141EC2D98`; branch comparison at `0x140FC41DC` inside `0x140FC3BF0..0x140FC5EDD`. It enters setting lookup `AuctionIsUse` with default string `false` via `0x140C8A500`; enabled path creates/reuses a 0x288-byte local Auction controller and initializes it using `0x140C89460`. No direct TR Auction builder or common network sender appears in this branch.
- Corrected false xref: VA `0x141CD9D28` is `AuctionBtnDis` (disabled state), copied at setup site `0x14016DF18`; it is not the AuctionBtn command string.
- Auction dialog setup `0x140184190..0x140184CEE` binds `CloseBtn` to handler `0x140185D10`, `BiddingBtn` to `0x140185E70`. CloseBtn opens/uses the AuctionReadyPopup resource through local helpers and resolves child `buyBtn`. BiddingBtn checks a manager map/points/state and creates/opens local dialog UI. Neither callback contains a direct TR Auction request builder or common sender in the traced path.
- Type47 activation already emitted GetAuctionInfo raw2170/cmd4 at `0x14016D07C`; AuctionResultBtn remains a separate raw2170/cmd6 AttendanceResult action. Do not add duplicate GetAuctionInfo to AuctionBtn or infer join/register actions from BiddingBtn naming.
- Updated Control Separation report, feature matrix, continuity, next tasks and Master Progress. Remaining work is the `buyBtn` callback and further independent SeasonPass/Exchange/Collection/MyAtelier/ArtDrawing child callbacks.
- Static Client binary/resource inspection only; no Release build, DB runtime or Live Client validation.


### 2026-12-21 — AuctionReadyPopup buyBtn sends TR Auction AuctionRegist
- The Type47 child-command dispatcher at `0x14016F6C0` recognizes `AuctionAdmitBtn` at `0x14016FDDD`, opens/initializes the Atelier AuctionReadyPopup, and builds a callback descriptor whose function pointer is `0x140170D20`.
- That callback descriptor is registered under child control name `buyBtn` through helper `0x140181800` on dialog owner +0x290.
- Callback `0x140170D20` obtains the Client network manager, initializes outer opcode `0x087A` (raw2170 TR Auction), writes nested command10, and submits to common send routine `0x1406E8F90`; it serializes no arguments. This is nested command10 AuctionRegist; expected nested ACK is command11 from the already traced Client TR Auction parser.
- Correct separation: clicking AuctionAdmitBtn opens ReadyPopup locally; clicking its buyBtn sends AuctionRegist. Root AuctionBtn (AuctionIsUse gate, local controller open) does not send a packet; Type47 activation separately sends GetAuctionInfo cmd4; AuctionResultBtn separately sends AttendanceResult cmd6; BiddingBtn callback remains a local state/UI flow in the inspected body.
- R188607 raw2170 capture adapter already captures command10 and logs expected ACK11; it does not send ACK while authoritative Auction data/response semantics remain unimplemented. No opcode map or DB schema change.
- Updated Control Separation report, Feature Request Matrix and Continuity. Static Client binary analysis only; no Release build, DB runtime or Live Client test.


### 2026-12-21 — TR Auction Register ACK command11 read-shape confirmed
- The Client nested TR Auction receive parser `0x1407bcf20` dispatches ACK command11 to branch `0x1407bd014`, which reads exactly one Int32 result/status after the nested command.
- Nonzero status reaches generic Auction error callback slot `+0x3338`; zero reaches success callback slot `+0x3348`. Do not assign named error enum values without Client enum/string evidence.
- This makes the command11 wire body read-shape known: 4-byte result/status only after inner command11. It does not supply the authoritative meaning of each result, nor prove the Server registration transaction or DB owner.
- Client resource config `script/eventchannelrenewal/auction/eventchannelauction.data` selects index2 and Atelier Auction GUI resources; `BiddingTime=10`, `JoinWaitTime=5`, `BreakTime=5`. Client `script/essenauctioncommission.txt` has RegisterFailed/RegisterSuccess commission/deposit text and rates, but these static Client tables are not a substitute for the current R188607 Server DB schema or transaction logic.
- Server raw2170 adapter continues to capture cmd10 and withhold ACK; no DB model or success/failure status has been fabricated. Static inspection only; no Release build, DB runtime or Live Client test.


### 2026-12-21 — Bidding subdialog buyBtn → TR Auction Join cmd12 traced
- Full callback `0x140189D10` was disassembled to its exception-function boundary `0x14018A2CE`. It conditionally updates context state and then calls `CNetClientManager::request_AuctionJoin` builder `0x140759C90` at callsite `0x14018A24E`.
- Builder arguments are passed as `edx=[context+0xE0]` and `r8d=[context+0xEC]`; both are Int32. The already verified builder serializes outer raw2170, nested command12 and those two Int32 values (12 bytes total including opcode+command). The business meaning of either argument is still unknown; do not assign names or database keys from offsets alone.
- `BiddingBtn` handler `0x140185E70` registers its own distinct child named `buyBtn` to callback `0x140189D10` on owner+0x2B0 at `0x1401863B9`. This differs from the AuctionAdmitBtn ReadyPopup buyBtn callback `0x140170D20`, which sends AuctionRegist command10/no args.
- Client TR Auction ACK parser command13 (`0x1407BD33C`) reads one Int32 result/status; nonzero routes to generic error callback+0x3338, zero routes to Join success callback+0x33A0. The semantic result enum and transaction state are unresolved.
- Updated Type47 Control Separation report, Feature Request Matrix and Continuity. Server capture adapter already handles raw2170 cmd12, records expected ACK13 and 8 argument bytes; no Server DB schema or ACK response was fabricated.
- Static Client binary/source inspection only; no Release build, DB runtime or live Client test.


### 2026-12-21 — Correction: ArtDrawing uses TalesMarble raw2161, not ItemCollection; LOGIN_OK patch reverted
- `script/eventchannel/winter2025/atelier_combinationshop.data` confirms `APPLY_GUI_TYPE=1`, `GUI_TYPE=1`, `COLLECTION_TYPE=1`; the config comment identifies this as the ArtDrawing Collection Type. Thus the ArtDrawing controller's `+0x260==1` send gate is enabled by the shipped R188607 resource.
- `ArtDrawingBtn` creates `CTRWinter2025CombinationShop` and calls `0x140166860`. After the config gate, the call at `0x140166968` invokes `0x1407592B0` with `edx=23`, `r8d=0`. The builder initializes outer logical opcode `0x0879` (=2169), writes nested command2, one Int32 arg23 and one byte flag0, then submits via `0x1406E8F90`.
- Critical raw/logical correction: `R188607OpcodeTable` maps raw2161 → logical2169 `eServer_TALES_MARBLE_PROTOCOL`; raw2169 → logical2177 is the distinct `ItemCollection_PROTOCOL`. Therefore the previous Feature Matrix/Continuity statements calling ArtDrawing's command2/theme23 request `ItemCollection raw2169` were wrong and are withdrawn. The Type47 activation-time ItemCollection raw2169 / inner2 / theme23 / flag0 request remains separate and correct.
- Current Server logical2169 dispatch reads nested `FILL_GAUGE_REQ=2` and routes to `DiceBoardHandle.Handle_DiceBoard_FillGauge`. That legacy method reads one ignored Int32 followed by two more Int32 values, while the ArtDrawing sender writes only one Int32 plus one byte flag after the nested command. The existing `DiceBoard_FillGauge_ACK` emits status + three Int32 values, but the Client response parser branch `0x1407B14CE` reads status + four Int32 values before callback vtable slot `+0x2ED0`. Request and response structures do not match; do not route the ArtDrawing request through the legacy DiceBoard DB procedure or reuse its ACK.
- LOGIN_OK TeamIndex correction: Client Type47 gate field is `CNetClientManager+0x9788`, read by Client LOGIN_OK parser from its 16-bit field. The prior Server edit wrote TeamIndex 148 into a later 32-bit reserve after the couple block, not the location consumed by +0x9788. Fully reverted `LoginUserInfo` overload/write, `LoginTrafficManager` profile-specific argument, and `CompetitionEventHandle` warning. Exact server-side LOGIN_OK field source/offset remains unresolved. No Party membership data was changed.
- GitHub rollback commits: LoginUserInfo `236332c1945f75dfa3afdf56dd9df6bc18e1d180`; LoginTrafficManager `14d6daf9fea3f5688a511cc6379fd38e5899cb3d`; CompetitionEventHandle restored to prior blob SHA `19d3715b121ceed46f9c33cb1b95841b8a7780ce` in commit `8064603f8fe1688dbab51163c626bd509a7f46b3`.
- Updated reports: `reports/R188607/R188607_Lobby_Event_Control_Separation_Type47.md` and `reports/R188607/R188607_Atelier_Type47_Feature_Request_Matrix.md`; refreshed `.ai/AI_CONTINUITY.md`, `.ai/NEXT_TASKS.md`, `.ai/MASTER_PROGRESS.md`. No new Server handler, ACK serializer, opcode map, SQL or DB schema change was made. No Release build, DB runtime or Live Client test performed.


### 2026-12-21 — ArtDrawing TalesMarble ACK field dataflow narrowed
- Rechecked the R188607 Client jump table at `0x1407B1958`; nested command index 2 targets parser branch `0x1407B14CE`.
- After the nested command/status header, this branch reads four Int32 response values. It calls the `CTRNetEventHandler` vtable slot `+0x2ED0` with field1 in `edx`, field2 in `r8d`, field3 in `r9d`, and field4 as stack arg5.
- Callback `0x1416360B0` tests field1 and only enters its success path when it is zero. It passes field3 to `0x140CC5800`; that helper searches the Client ItemDesc tree by key and returns the `+0xB0` linked descriptor only when the matching descriptor is Type3. The callback then inspects the linked descriptor and updates its local controller state. Field2 and field4 are not observed as consumed by this callback; do not assign names to them.
- The existing Server `DiceBoard_FillGauge_ACK` puts `DiceBoardNum` in field1 (23 for this ArtDrawing call), which causes the Client callback to take its nonzero/error path, and serializes only three result DWORDs instead of the four the parser consumes. Along with the request body mismatch, this rules out the legacy response as a compatible R188607 ArtDrawing ACK.
- This narrows the response contract only. It does not identify the authoritative current DB table/procedure, does not define the complete ACK fields and does not justify a guessed reward/descriptor transaction. No Server code/ACK/SQL change made. Static Client disassembly + source/resource inspection only; no build/runtime/live test.


### 2026-12-21 — Correction: ArtDrawing sends ItemCollection raw2169; previous TalesMarble interpretation withdrawn
- Re-opened Client sender flow for builder `0x1407592B0`. It calls header/buffer writer `0x1406BB240` with `dx=2169`; that function writes the UInt16 directly into packet-buffer payload at `[buffer + offset + 8]`. Common submit function `0x1406E8F90` passes the buffer into queue helper `0x1407DD820`, which copies the bytes into the outbound queue; no opcode rewrite from 2169 to 2161 was observed in this path.
- The R188607 Server RX table independently maps raw2169 → logical2177 `eServer_ItemCollection_PROTOCOL` and raw2161 → logical2169 `eServer_TALES_MARBLE_PROTOCOL`. Do not treat the Server logical ID 2169 as proof that Client raw opcode 2169 becomes raw2161. The previous claim that ArtDrawing was raw2161/TalesMarble was based on crossing the raw/logical namespaces and is withdrawn.
- Both Type47 activation callsite `0x14016D06F` and ArtDrawing callsite `0x140166968` invoke the same builder with `edx=23`, `r8d=0`. Their separate UI call paths therefore submit the same ItemCollection raw2169 / nested inner2 / theme23 / flag0 contract.
- Server `ClientConnection` resolves raw2169 to logical2177 `ItemCollection_PROTOCOL`; `LobbyHandle.Handle_ItemCollectionProtocol` reads inner2 and theme23, leaves the final one-byte flag unused, and chooses the existing nonzero-theme branch `CountOwnedCollectionTheme(userNum,23)` → `PackedItemCollectionValueAck`. No extra ArtDrawing handler/ACK is required for this packet path.
- The earlier ArtDrawing-vs-DiceBoard FillGauge request/ACK mismatch was unrelated and must not be applied to ArtDrawing. The Client TalesMarble parser at `0x1407B14CE` is for the separate raw2161/logical2169 protocol; keep that parser/callback analysis separate unless a proven raw2161 ArtDrawing caller or capture is found.
- Corrected `reports/R188607/R188607_Lobby_Event_Control_Separation_Type47.md`, `reports/R188607/R188607_Atelier_Type47_Feature_Request_Matrix.md`, `.ai/AI_CONTINUITY.md`, `.ai/NEXT_TASKS.md` and `.ai/MASTER_PROGRESS.md`. No Server source, handler, ACK, opcode mapping or SQL/DB change was needed. No Release build, DB runtime or Live Client verification performed.


### 2026-12-21 — Final ArtDrawing classification correction: ItemCollection raw2169, existing Server handler
- The sender helper `0x1407592B0` is shared by Type47 activation and ArtDrawing. It initializes a packet buffer with opcode2169 through `0x1406BB240`, which writes the passed UInt16 directly into the buffer. The common submit path `0x1406E8F90` and queue helper `0x1407DD820` preserve/copy this packet in the inspected path; no rewrite of 2169 to 2161 was found.
- Correct wire/logical pairing for this request is R188607 raw2169 → logical2177 `ItemCollection_PROTOCOL`. Raw2161→logical2169 `TalesMarble_PROTOCOL` is a distinct namespace mapping; treating the helper's literal 2169 as a logical TalesMarble enum was a raw/logical namespace error. Withdraw the earlier ArtDrawing raw2161/TalesMarble classification and all DiceBoard FillGauge mismatch analysis attached to ArtDrawing.
- Both Type47 activation `0x14016D06F` and ArtDrawing `0x140166968` invoke the same builder with theme23/flag0. The body is nested inner2 (Int32), theme23 (Int32), flag0 (byte). Existing `LobbyHandle.Handle_ItemCollectionProtocol` reads inner2/theme23, leaves the one-byte flag unused, and reaches `CountOwnedCollectionTheme(userNum,23)` followed by the existing `PackedItemCollectionValueAck`. ArtDrawing is already served; no separate handler, ACK, SQL or DB mutation required.
- Corrected Control Separation report, Feature Request Matrix, Continuity, Next Tasks and Master Progress. This worklog entry supersedes the immediately preceding ArtDrawing TalesMarble request/ACK entries above. No Server code changes, build, DB/runtime or Live Client test performed.

### 2026-12-22 — R188607 Type47 gate final-writer trace and diagnostic
- Traced the Server login ordering: LoginTrafficManager.LoginProcess calls CompetitionEventHandle.LoadPartyOntoAccount before LoginUserInfo, then calls SendAlreadyJoinedAtLogin immediately after LOGIN_OK.
- LoadPartyOntoAccount resolves persisted fdPartyType/fdSubPartyType from UserCompetitionEventPartyInfo. SendAlreadyJoinedAtLogin serializes account.PartyType as the first Int16 in CompetitionEvent_PartyUserInfo.
- Existing Client binary evidence establishes that the PartyUserInfo receive parser writes PartyType to CNetClientManager+0x9788, the same field used by Type47's 148/149 gate. Therefore LOGIN_OK is not necessarily the final writer; the subsequent PartyUserInfo can overwrite it.
- Added an R188607-only diagnostic immediately before the login-time PartyUserInfo send, recording user, PartyType, SubPartyType and source label. No packet bytes, DB rows or gameplay behavior changed.
- Updated G01-001 queue and Type47 control-separation report. Static Server source + previously established Client disassembly evidence only. Runtime PartyType value/order, Release build and live Client gate result remain unverified.

### 2026-12-22 — PointGathering Client resource cross-check
- Inspected the checked-in R188607 Client PointGathering resource family in the Research repo: main board catalogue, default reward, level/level-up reward/source, point-add probability logic, step/special-step reward and charge resources, descriptions and Team PointGathering definitions.
- Confirmed the main board catalogue's schema and Atelier row 82's enabled/time-window values (ends 2026-12-22 07:00 in the resource); rows 83–88 are distinct board entries, not interchangeable schedule rows. These are Client resource facts only, not proof of Server-side data or availability.
- Compared the raw2184 capture adapter with the older Competition Event PointGatheringMyInfo route. The latter reads UserPointGathering counters and emits PointGathering_MyInfoAck; no Client parser equivalence supports reusing it for raw2184. Keep raw2184 fail-closed.
- Added `reports/R188607/R188607_PointGathering_Client_Resource_Crosscheck.md` and updated NEXT_TASKS/AI_CONTINUITY. No production handler, ACK, SQL or DB change.
- Static Client resource + Server source inspection only. No build, DB runtime, packet capture or live Client verification.


### 2026-12-22 — G01 acceptance checks integrated into compatibility workflow
- Extended the existing manual GitHub Actions workflow with four focused R188607 tests: EventChannelRenewal capture, PointGathering raw dispatch, TR Auction raw dispatch, and My Atelier individual reward capture.
- The tests protect the known raw/logical split and ensure incomplete response contracts remain fail-closed rather than emitting guessed ACKs or DB mutations.
- No production packet behavior changed in this batch. Workflow remains manual and was not dispatched; CI execution, Release build and live Client verification remain pending.


### 2026-12-22 — G01 protocol batch: PointGathering, TR Auction and My Atelier Client response layouts
- Used the SHA-256-identified R188607 executable `trgame_unpacked(1).exe` (`9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`) for additional Client disassembly. The user's clarification that PGNum87 was the item they had checked was accepted; no schedule substitution or Client configuration edit was made.
- **PointGathering raw2184:** traced Type47 Mission/Lottery command0 request to the Client receive parser command1. Documented parser `0x1407B6290`, status/header/count, variable records with a Client lookup-key list, internal 0x58-byte record object and callback `+0x3090`. The R188607 capture handler logs expected response selector 1 only for command0; commands2/5/7/9 remain unpaired. Added the deep-dive report and updated the cross-check / NEXT_TASKS.
- **TR Auction raw2170:** corrected/expanded ACK5 and ACK7 contracts in the bootstrap report. ACK5 is status + conditional Int64 (status1/6) + state Int32 + time Int64. ACK7 is status + count + 25-byte rows (`type:Int32`, `take:Byte`, `bid/item/bidCost/minCost/maxCost:Int32`), then Client callback. Corrected the old ACK7 row in §14 by adding a superseding §29 rather than silently altering prior history.
- **TR Auction Join command12:** verified that the second Int32 is parsed from the Atelier `BiddingPrice` Edit control and passed to request builder `0x140759C90`; first Int32 comes from dialog context `+0xE0` and remains opaque. Client GUI resource sets `MaxNumChars=20`; context `+0xE4` is a local upper-bound candidate but its origin/meaning is not proven. Added capture diagnostics for both argument values and acceptance assertions. Added detailed parameter values to `R188607_PointGathering_Configurable_Parameters.md` and protocol evidence in bootstrap trace §30.
- **My Atelier raw2169/inner6 → inner7:** traced ACK7 parser `0x1407BCAE0`: status Int32; on success count Int32; repeated `(Int32,Int32)` pairs. One-pair and zero/multiple-pair results use separate callbacks `+0x3310` / `+0x3318`; callbacks forward pairs into Client keyed state. Pair semantics and reward DB source remain unknown, so the Server remains capture-only. Strengthened static assertions for argument offsets and packet-frame accounting, and updated Type47 report / NEXT_TASKS.
- Commits in this batch include: `c4932581222dfbea1bb4e96b5c487eb3c08c5749`, `5d9aad6ae5e4e3ad254c82f974a254d0124e4c3a`, `724f9af1a883adb00ad1fd61517c03ee04e3399e`, `406b3823efc8f18fa5fed952242a283bbbce36b4`, `42ef476ebeaf797f7bec64b7d49db03ae37ab109`, `7e75893351563212dd720c82a3476b30e5ebfbf9`, `87806256d847da39a2a9cad975f356d4ef20dcac`, `e543716f4bec930aaa4388f21c68ecab1b5e4e21`, `84bdffe09012d830bd80c5ce2188ad6895d8334e`, `f6a88347e6689793d87269cf0f32687bf25b751c`, `5ecc54e134a146177beb421b3431af6d74e5894e`, `8fe38ef2c0abeebd22ddc4cfb52a512360879094`, `5df324b50b50ee0cf92b7ed4ef5c45b805a106cf`, `a9997e035b6ab6ced0c259a869c366a517b45268`, `5320efd3990362fdb9d96d8baae4b5fd5330a74d`, and `99fc1c576f8a799b287191151f73dfb70feeeb95`.
- Updated focus remains G01. Client request/ACK layouts are better defined, but authoritative R188607 data sources, DB transactions, reward semantics and live UI completion remain open. Static disassembly/source assertions only; no local acceptance run, GitHub Actions dispatch, Release build, DB runtime inspection or live R188607 Client test was performed in this batch.


### 2026-12-22 — G01 Season Pass GetBtn raw-1000 and Reward ACK raw-1743 capture milestone
- Re-opened the SHA-256-verified R188607 executable (`9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`) and followed the Season Pass GUI `GetBtn` branch in callback `0x1401E7D50` to the packet builder `0x14075A4A0` at `0x1401E810C`.
- Confirmed the builder emits raw outer opcode 1000 and a 7-byte body: `PassKind:Int32`, literal byte 3, `GroupIndex:Byte`, literal byte 0. The `PassKind` and `GroupIndex` names are taken from the Client property lookups in the adjacent setup function (`0x1401E8C20`); the numeric runtime values are not yet crosswalked to the Atelier resource's `NewSeasonPassKind=19` / `NewSeasonPassGroup=1`. The full decrypted frame including the sequence byte is 10 bytes.
- Traced raw outer 1743 response parser `0x1407BE020`: status Int32; on success count Int32, `count` × 20-byte records, then one separate metadata record parsed by `0x1407C7F00` (two Int32, two bool-normalized bytes, two Int64, subCount Int32 and 3-byte subrecords). Success callback vtable slot `+0x33B0` reaches `OnRecvNewSeasonPassUserRewardAck` at `0x14163E680`; failure slot is `+0x33B8`. The callback uses row field1 as local lookup key and field2 as a local state value; remaining fields are not semantically named by this pass.
- Verified the Season Pass Client resource chain: Atelier GUI Kind19/Group1, 50 Free levels and 50 Plus levels; 100 reward-map entries 11962–12061; all 100 match `essenrewardgroupdetail.fdNum`, resolving into 71 distinct detail `fdRewardGroupID` values. The 100 detail rows include 96 `fdRewardType=100` item rows (70 distinct item IDs, all count 1) and four type-200/500 rows with item 0 and count1000. The latter are kept as numeric reward-type codes; no currency semantics inferred.
- Verified ticket table Kind19/Group1: free ticket 132379, plus ticket132380, CompetitionEventType34. Client points threshold range for both tracks is 200 through 100000 with the full 50-level sequence documented in `R188607_NewSeasonPass_Client_DataAndProtocol.md`.
- Added `SeasonPassR188607Handle.cs` (raw1000, capture-only), intercepted raw1000 for R188607 before the generic logical switch, included the file in AgentServer.csproj, added static acceptance script and wired it into the manual compatibility workflow. Existing opcode table rows were left unchanged: logical1000 remains legacy Archive Artifact Exchange ACK mapped to raw1151; logical1743 remains mapped to raw1653 for Standby Purchase Decision. Future Season Pass raw1743 responses must use raw-send transport rather than normal mapped SendAsync.
- Added `reports/R188607/R188607_NewSeasonPass_Client_DataAndProtocol.md` and updated `.ai/NEXT_TASKS.md` with the new milestone and unresolved data/transaction requirements.
- Commits in this increment: `66c414f1ba9b7eeab38bf242fff9b779bd39d895`, `31d61291cb94d9a33061c030ba0738020ec1997c`, `b156f47cf58d518911fa2d7f8ce4fc192e829e7b`, `ca23390dc9bb7fcafa3a03dbdae5d1b2766d9142`, `de6642609a3b25554e8b0f5fce5100e8d180cd57`, `7e86487f6aef52182a7caa23d632f46e8bc19b37`, `09733898908f63c44f9e55eb28b6bda0344042eb`, `e2d001b647c22e1289890f1cccbf49e35989ef1b`, `33b43b536999e33a2488fd636239b68cfe3ace41`, `ccd7fc493917ea2199decde1eb5b0bf13df6f0df`, and `a33d8c7576a3dbcd11e577bcd70e27ff2568e92b`.
- Verification boundary: GitHub source readbacks and static Client/resource inspection only. The new acceptance script was wired into the manual workflow but not executed; no Release build, DB runtime inspection, packet capture or live R188607 Client test was performed. No claim/reward transaction or ACK is enabled.


### 2026-12-22 — Season Pass UpgradeBtn routed through existing Shop bootstrap; Reward ACK callback correction
- Continued G01 by tracing the exact Season Pass `UpgradeBtn` branch in the R188607 executable. Dispatcher `0x1401E7D50` matches child `UpgradeBtn` at `0x1401E7FBF`, resolves the selected descriptor from controller `+0xAF8` through ItemDesc lookup, builds a descriptor vector, and calls generic Shop service `0x140ED19C0` with initialization flag true.
- The generic Shop service emits four zero-application-body requests when its local sent-state flags are unset: raw1689 `SHOP_CATEGORY_REQ`, raw806 `SHOP_DISPLAY_LIST_REQ`, raw677 `SHOP_USER_BUY_COUNT_LIST_REQ`, raw1389 `SHOP_USER_WISH_LIST_REQ`. All four use the common Client packet submit path; trailing sequence byte is framing, not app data.
- Verified these requests against the R188607 Server profile table and dispatcher. Existing routes: 1689→logical1292 `ShopHandle.Handle_GetShopCategoryList`; 806→logical1560 `ShopHandle.Handle_GetShopDisplayList` (six display/catalogue support ACKs); 677→logical75 `ShopHandle.Handle_GetUserBuyList`; 1389→logical1767 `UnknownHandle.Handle_FFCF01`, which sends `UnknownPacket3` (`SHOP_USER_WISH_LIST_ACK` plus Int64 zero). The wishlist path is a placeholder empty response, not a live wishlist model. No new Shop production handler or mapping was needed/changed.
- Crucially, this proves `UpgradeBtn` triggers generic Shop catalogue/bootstrap and prepares selected offer context. It does **not** itself purchase or grant the Plus pass. The specific ShopDisplayNum/ItemDesc mapping, later buy/confirm click path, exact purchase request (possibly `SHOP_BUY_PRODUCTS_TOGETHER_REQ`, not yet proven), server-side price/currency/item transaction and database rows remain open.
- Corrected Season Pass Reward ACK callback interpretation after disassembling `OnRecvNewSeasonPassUserRewardAck` at `0x14163E680`: callback's metadata pointer is in `rdx`, 20-byte row vector is in `r8`; row count is computed from vector size/20. Local keyed-state lookup uses **metadata Int32 at offset0** and updates from **metadata Int32 at offset4**. The vector is forwarded separately with metadata through vtable slots `+0x468` and `+0x508`; it is not proven that first two fields of each 20-byte row are the local key/value pair. Updated report §5 wording and added explicit §10 correction.
- Added UpgradeBtn Shop linkage and unproven follow-up purchase item/serializer work to `R188607_NewSeasonPass_Client_DataAndProtocol.md` §9, updated `.ai/NEXT_TASKS.md`, and added regression assertions for the four existing raw Shop mappings/routes and the empty wishlist stub to `tools/tests/r188607_season_pass_reward_capture_acceptance.js` (already wired into the manual workflow). Updated `.ai/AI_CONTINUITY.md` with current continuation facts.
- Files updated in this batch: `reports/R188607/R188607_NewSeasonPass_Client_DataAndProtocol.md`, `.ai/NEXT_TASKS.md`, `.ai/AI_CONTINUITY.md`, `.ai/AI_WORKLOG.md`, `tools/tests/r188607_season_pass_reward_capture_acceptance.js`. Existing Shop production source and shared opcode table remain unchanged.
- Commit sequence in this increment: `bc69053ce557bbbcc01334a3483e722220ea2973`, `93d3ecbd3a92fc1e4d8ef8ff8b6abe334603d2de`, `a876df9849dd13de78727d9c3bb3428e0fa27be9`, `9cebfa30dda80ddb9a37c9a09ae2f248bae2910a`.
- Verification boundary: Client disassembly and GitHub source readbacks only. The manual acceptance workflow was not dispatched; no local Node test, Release build, live DB check or live R188607 Client test was performed. No Shop purchase or Season Pass reward ACK was enabled.


### 2026-12-22 — G01 SeasonPassBtn UserInfo request and ACK cross-check
- Traced the exact Type47 `SeasonPassBtn` child branch in the SHA-verified R188607 executable. Dispatcher `0x14016F630` matches the button at `0x14016F8FD`, invokes V2 dialog method `0x1401E4A40`, and that dialog initialization calls raw UserInfo sender `0x14075A410` at `0x1401E55CE`.
- Confirmed sender `0x14075A410` writes raw1199 (`0x04AF`) with no app arguments and submits through `0x1406E8F90`. This is the normal Season Pass UserInfo bootstrap and is separate from raw1000 GetBtn/ACK1743 and UpgradeBtn Shop initialization.
- Confirmed main receive jump-table raw1330 entry at `0x1406E5623` calls parser `0x1407BDEF0`. Parser reads status/count then each row via `0x1407C7F00`: Kind i32, Group i32, two bytes normalized to bool when exactly 1, StartMs i64, EndMs i64, subCount i32, then subCount×3 byte records. Wire row base is 30 bytes; the Client's internal 0x30 memory stride is not wire size. Callback slot +0x33A8 resolves to `OnRecvNewSeasonPassUserInfoAck` at `0x14163E470`.
- Compared against current Server: raw1199→logical1805 maps to existing `CompetitionEventHandle.Handle_NewSeasonPassUserInfo`; handler loads rows and sends `NewSeasonPass_UserInfoAck`. Logical1723→raw1330 TX mapping is already present and `SendAsync` is correct. Serializer's field order exactly matches the Client base layout for subCount=0. No production handler or opcode map change was needed.
- Corrected stale XML summary in `NewSeasonPass_UserInfoAck.cs` from “Wire 1323” to R188607 logical1723/raw1330. Added `tools/tests/r188607_new_season_pass_userinfo_acceptance.js`, which covers Type47 button linkage, UserInfo mappings, Server dispatch, row write order, zero subCount, and mapped SendAsync. Wired it into `.github/workflows/r187237-room-compat-build.yml` as a new manual static-validation step.
- Important data-risk recorded rather than patched: Server query columns `fdFreeSPRewardLvl` and `fdPlusSPRewardLvl` are serialized unchanged as two bytes, but Client converts only byte value 1 to true. The live DB schema/representative values were not available, so no coercion was made. The UserInfo Server currently emits subCount zero; Client supports 3-byte subrecords but their semantics/data source are not established. Also don't append queried Point/UsePeriod/AccEnable fields because the traced Client row has no such fields.
- Updated `R188607_NewSeasonPass_Client_DataAndProtocol.md` §11, Type47 control matrix, `.ai/NEXT_TASKS.md`, `.ai/AI_CONTINUITY.md`, and this worklog. Commits: `d0db3671b681c851ea38582fec4db067de45059d`, `040488475bc47cfbee75c223af920ce77ba3b696`, `e61062dba4bb78a199397e657b79f2e5c6d795c7`, `9370a021e1ebc09abf5732c32307c7848319e913`, `0b91b7528be5a3117c1602f78fbeb21e4a871042`, `243ff3eefabd7c5e8b25c366c831e85f3b729f07`, `94a8e13e4d6dbd785ec874acc671d244b7aad965`, and continuity commit `b8995b7de9e9da877138466a2419edd1fcd9eaaa`.
- Verification boundary: exact GitHub readbacks and static Client disassembly only. The new acceptance script is wired but not executed; workflow remains manual. No Release build, live DB inspection, packet capture or live R188607 Client test was performed.


### 2026-12-22 — G01 Type47 root-control follow-through and Event Mission Status opcode correction
- Re-opened the hash-verified R188607 Client and traced additional Type47 root-control branches against packed GUI resources. MissionBtn opens the 2025 Atelier Mission page (ctor `0x14020FD30`, initializer `0x14020FF90`) and its initializer emits raw2184/nested command0/Int32 0 at `0x14021085D`. The Mission resource contains ten mission panes, four reward panes, GetBtn and AllGetBtn; their independent child senders remain untraced, so the initializer request is not treated as the complete feature.
- Verified the root GUI resource labels MissionBtn, CollectionBtn, PawnShopBtn, SeasonPassBtn, ExchangeBtn, AuctionAdmitBtn, AuctionResultBtn and ArtDrawingBtn. The Lottery label is literally `//LotteryBtn`; a Client dispatcher branch and lottery initializer exist, but the current packed resource does not prove this root control is active. Updated the feature matrix to carry that caveat.
- Expanded CollectionBtn trace: root branch `0x14016F991` calls opener `0x140202880` with global context `0x142A92BD8`, and Collection GUI resource contains BundleBtn/CategoryBtn. The root-to-Group23 ItemCollection vtable call remains unproven.
- Expanded ExchangeBtn trace: root branch `0x1401700A4` looks up generic UI key `0x4E2A` and invokes vtable +8 with global context `0x142A92BD8`; no packet sender exists at the root click edge. Exchange GUI has SellBtn/SalesTableBtn/SearchBtn/RefreshBtn, but object binding/child packets remain open. PawnShopBtn uses a distinct generic manager key22 with mode2, so it is not the ExchangeBtn path.
- **Corrected a stale Server source comment:** OnedayMission_EventStatusAck uses logical ACK1395, which the R188607 profile maps to raw756. Request raw1123 maps to logical205; failed ACK logical1400 maps to raw1625. Raw1985 belongs to Shop Display Date List ACK (logical1969), not Event Mission Status. UnknownHandle.Handle_FF5602 reads one Int32 group and sends the status serializer. Its present body remains group + 23 zero bytes; only the profile wire mapping and request route are confirmed. No payload-field names/layout have been invented or changed.
- Added tools/tests/r188607_event_mission_status_wire_mapping_acceptance.js, wired it into the manual GitHub Actions workflow, and updated both Type47 reports, NEXT_TASKS.md and AI_CONTINUITY.md.
- Verification boundary: Client binary/resource inspection plus GitHub Server source and opcode-table readback. Static test script was added but not executed in this session; manual workflow was not dispatched, and no Release build, DB runtime inspection, packet capture or live R188607 Client verification was performed. No production packet payload/transaction behavior was changed.


### 2026-12-22 — G01 PointGathering config lineage and legacy-data boundary
- Disassembled the Type47 parent/child constructors and traced two independent config loaders. Parent constructor callsite `0x14016C2ED` calls `0x1402289A0` for `EventChannelPPVer2Data.data` (Research blob `554b99e1cdf11ab114a4cb92739d4beb857b9578`; ActiveIndex3/PGNum87/PuzzleKind37/HarvestType386). Child Mission constructor `0x14020FD30` calls `0x140213AD0` at `0x14020FE8B` for `EventChannelDailyMission.data` (blob `a888ce1f0d510fb910494b4290567e756b5f76c9`; ActiveIndex6/PGNum82/MissionType67/PuzzleKind33/HarvestType386). The Mission loader reads GuiPrefix/MissionType/HarvestType/PGNum/PuzzleKind and stores them in its own object fields. These PGNum values belong to different owning objects/configs and must not be substituted.
- Verified the Mission page initializer still sends raw2184/nested cmd0/Int32 arg0=0. The request argument does not identify the configured PGNum. Client PGNum82 step-reward rows map thresholds 10–130 to groups11948–11960; this remains static Client resource content only.
- Checked the Server source tree and found `CompetitionEventHandle.Handle_PointGatheringMyInfo` reads the separate `UserPointGathering.fdPoint/fdAccPoint` counters and sends `PointGathering_MyInfoAck(pgNum,point,accPoint)`. That compact legacy packet is not the raw2184 command1 response (status/header/count/variable records/nested lookup keys). Record the legacy table as a possible data cross-check only; do not route it into raw2184 without a field/source proof. No live DB schema inspection was performed.
- Added the full loader/resource/hash crosswalk in `R188607_Type47_Mission_vs_PPVer2_PointGathering_Config_Lineage.md`; linked it from the raw2184 protocol report, PointGathering resource cross-check, Type47 feature matrix and G01-002/G01-003 task list. Raw2184 adapter remains capture-only; no production ACK/data/DB behavior was changed.
- Verification boundary: uploaded Client static disassembly and Research Client resource readback, plus static Server source/opcode readback. No static acceptance script execution, GitHub Actions run, Release build, live DB test, packet capture or live R188607 Client test.


### R188607 raw2184 PGNum regression guard (2026-12-22)
- Extended `tools/tests/r188607_pointgathering_raw_dispatch_acceptance.js` to fail if the profile-specific capture adapter starts hardcoding either PGNum82 (child Mission config) or PGNum87 (parent PPVer2 config). This protects the config-lineage separation while the actual request-argument-to-server-context mapping remains unresolved.
- Test is wired through the existing manual workflow via the existing PointGathering validation step. It has not been executed; no CI/test pass is claimed.


### 2026-12-22 — G01 Mission RewardBtn request path and raw2184 command-5 capture
- Traced Mission page secondary interface vtable `0x141CE54D8` slot +0x28 to GUI-action dispatcher `0x140211CD0`. Its RewardBtn branch uses Client property key `rewardPoint` (VA `0x141CE51A8`) via property lookup/conversion helpers, and builder callsite `0x14021204A` passes two Int32 values.
- Resolved arg0 to the Mission page's configured PGNum: the dispatcher is invoked on the page's secondary subobject at original object +0x10; its `[r14+0x190]` field therefore maps to original page object +0x1A0, where the Mission loader stores PGNum. Arg1 is the integer value read from the named `rewardPoint` property. The numeric runtime value and semantic meaning beyond that property key remain unknown.
- Builder `0x140757410` writes raw outer 2184, nested command5, then arg0 PGNum and arg1 rewardPoint. The 2025 Atelier Mission GUI references `2024_nightmare_missionrewarddlg.gui`; its Research blob `2a7e2fc3579b0d2ff659b6c5b21ed50c2fa4bf2` contains the RewardBtn control name.
- Incoming selector5 parser is inline at `0x1407B5FCA`: status Int32, key Int32, value Int32, keyed record offset +0x0C update, callback slot +0x30B0. This is not yet proven to be the ACK for outbound command5. No pairing inferred; expectedResponseCommand remains -1.
- Updated `PointGatheringR188607Handle` to capture both Int32 arguments for confirmed 8-byte request payloads. Updated static acceptance to check the second-argument capture and prohibit guessed command5 ACK pairing. Updated raw2184 deep-dive report, Type47 feature matrix and NEXT_TASKS.
- No ACK, SQL, reward grant or transaction behavior was implemented. Acceptance and workflow remain unexecuted; no build, DB or live-client verification is claimed.


### 2026-12-22 — G01 Type47 Mission row GetBtn / AllGetBtn raw370 route
- Further static disassembly of the R188607 Client established a separate Mission-row claim request. The row callback at `0x14020FC10` reads `[row+0x08]`, builds two Int32s `9,rowKey`, and sends through generic sender `0x1407015D0`; Mission-page setup stores that callback next to the GetBtn control-name string.
- AllGetBtn branch at `0x14021205C` sets page flag +0x19C, loops ten row subobjects from +0x40 to +0xD0 (stride 0x10), and calls `0x14020FAB0`. The helper searches the Client manager tree by row key and sends an individual `[9,rowKey]` request only when the found node state at +0x30 equals 2.
- Generic sender `0x1407015D0` writes outer UInt16 `0x0172` (raw370) at `0x140701898`, then writes the caller's 8-byte body. This request is not a nested raw2184 command. Type47 Mission now has three separately documented requests: bootstrap raw2184/cmd0; RewardBtn raw2184/cmd5; row GetBtn/AllGetBtn outer raw370.
- Research opcode inventory lists raw66 failed, raw370 request, raw629 success. Server R188607 table candidate rows map raw370→logical733 and logical840→raw629, with logical733 dispatched to `Mission.Handle_MissionGiveReward`. Neither mapping is in explicit ApprovedRx/ApprovedTx; the broad test mapping set does include all table rows. No production approval was added. The separate raw1651/836/1851 MissionGiveRewardStep family is kept distinct.
- Existing logical733 handler consumes kind and rowKey, calls `usp_mission_GiveRewardEx` with Luck/challengeState5/strengthenItemNum -1, expects MissionList + reward resultsets, then updates regular `User.Mission.MissionInfo` for non-daily kind. The ordinary mission info loader excludes MissionKind9; separate AddChallenging path can populate the dictionary for a supplied kind, but a Type47 page caller to that path is not proven. The optional-mission info ACK reports missionNum/completeCount only and does not establish row hydration. Missing row dictionary state could cause a post-procedure indexer issue if kind9 result rows are returned; DB transaction ordering is unverified.
- Current Server reward serializer writes two Int32s per mission record and five Int32s (20 bytes) per reward entry. The matching raw629 Client parser and raw66 failure path were not traced in this increment. Stored procedure implementation and live DB definition remain uninspected.
- Added `R188607_Type47_Mission_GetBtn_Raw370_Contract_Gap.md`, expanded the Type47 feature matrix and G01 task queue, and added `tools/tests/r188607_type47_mission_claim_raw370_acceptance.js` to the manual validation workflow. The test guards the unresolved explicit approval, missing failure enum, kind9 hydration gap and request/handler assumptions; it has not been executed.
- No production opcode allowlist, handler, ACK, database procedure or schema was modified. No Release build, CI run, live database inspection, packet capture or live R188607 test was performed.


### 2026-12-22 — G01 Mission reward callback consumer endpoints
- Followed the callback layer reached by the Client's Mission reward dispatch wrappers. Success consumer 0x141726890 logs CMissionMsgDispatcher::onRecvMissionGiveRewardOK, iterates 8-byte vector entries, extracts the upper DWORD as a key, and searches/updates an ordered tree on the dispatcher object at +0x28 before forwarding the vector to callback method 0x141736190 when object +0x20 is present.
- Failure consumer 0x1417269F0 logs CMissionMsgDispatcher::onRecvMissionGiveRewardFailed[%d][%d], uses the second DWORD as a lookup key in the same +0x28 tree, constructs a failure notification and forwards to optional callback method 0x141734C20.
- Adapter wrappers 0x1415EB790 and 0x1415EBFF0 call the success and failure consumers. This closes downstream consumer locations but not the network parser: raw629→success and raw66→failure edges, parser field widths/counts and status semantics remain unproven. No ACK shape was inferred from the in-memory callback structures.
- Appended §8 to R188607_Type47_Mission_GetBtn_Raw370_Contract_Gap.md and linked callback addresses from the G01 task queue. No production Server change. No test/build/CI/DB/live-client execution performed.


### 2026-12-22 — G01-001 Type47 gate source-order regression guard
- Verified current Branch source at HEAD 85bf33cb33188fba8619aa9236299b0f9ab0d73b: LoginProcess loads persisted party state before LOGIN_OK and queues PartyUserInfo after LOGIN_OK.
- Verified LoadPartyOntoAccount uses TryLoadExistingParty and copies the stored PartyType; SendAlreadyJoinedAtLogin logs the exact R188607 value and sends CompetitionEvent_PartyUserInfo(account.PartyType, sub, ...).
- Verified serializer order is status Int32, PartyType Int16, SubPartyType Int16. Client evidence in the Type47 control report says PartyUserInfo parser writes PartyType into CNetClientManager+0x9788, which the Type47 activation gate accepts only for 148/149.
- Added tools/tests/r188607_type47_gate_source_order_acceptance.js and wired it into the manual workflow. Static assertions were checked against current GitHub source readback; no Actions run or build is claimed.
- No production implementation, DB, shared opcode map or ACK changed. Runtime PartyType and timing still require an actual R188607 login trace.


### 2026-12-22 — G01-001 Type47 gate parameter provenance
- Inspected the exact Server TryLoadExistingParty query: UserCompetitionEventPartyInfo.fdPartyType and fdSubPartyType, filtered by fdUserNum and ordered by fdJoinDateTime DESC LIMIT 1. A non-positive sub-party value enters a separate EssenCompetitionEventSubParty fallback lookup; its result semantics remain unproven.
- Rechecked R188607 Research resource eventchannelgameroomui.data entry 8: TeamIndex1=148 and SingleTeamCountRoomKind=392,393,394,395,396,397,398,399,400. Catalogue row 2025Atelier,45,47 is separately recorded.
- Created reports/R188607/R188607_Type47_Gate_Configurable_Parameters.md with exact source paths, Research/Server revisions, blob SHAs, raw values, units/types, known meaning, unknowns, and links to status/task/test reports.
- Expanded the static source-order test to guard the latest-join SQL field provenance. No SQL/DB schema or PartyType values were changed; no live DB or Client evidence is claimed.


### 2026-12-22 — G01-001 database evidence boundary
- Read database/reference-dumps/README.md and confirmed the supplied main tr_game_db SQL dump is only an LFS pointer, not available SQL bytes. The declared LFS object is 175,143,181 bytes with SHA-256 0777dd38e1bfa7884d05abf82eb3d3a7f5f82439f265d2390d94b5e1d0a08076.
- The separate 2026-09-23 tr_game_db_log dump contains eight log-table definitions and no row data; it cannot prove UserCompetitionEventPartyInfo/EssenCompetitionEventSubParty schema or rows. The make_db file only creates database names.
- Recorded this evidence boundary in the Type47 configurable-parameter report and active task. No 2021 schema was substituted; no DB or party data was modified.


## 2026-12-22 — G01-002 root Lobby GUI binary property re-audit

### Evidence inspected
- Re-verified active Server branch at `b003fa426a025a7da9ffbb435ace73d1c27a865d` on `work/r187237-room-inner-opcode-compat`.
- Re-verified Research repository main at `9be91d63932e102f3f6e887f44d81dd665279d94`.
- Fetched exact binary `gui/lobby/lobby.gui`, blob `e953f3c82345410055149b2c73b13e2387805e8d`, using base64 and decoded/scanned its byte stream.
- Found three `EventChannelBtn` occurrences (offsets 2363, 51103, 61477). Two are ImageButton control records with ImageDown/ImageNormal/ImageOver visual properties; the third is an image filename reference.
- Found one `NewImg2025_Atelier` occurrence (offset 97754) under an Image control.
- Scanned likely action-binding tokens: OnClick, OnMouse, MouseClick, Click, Command, Action, Script, Callback, Function, Message, Notify. None were present as ASCII tokens in this GUI file.

### Decision / boundary
- This confirms control identity and visual composition only. It does not prove the button is inert or identify its native click callback; event bindings may be stored outside this GUI file.
- No production code, opcode map, SQL, or shared infrastructure changed. No build or live Client test was performed.
- Updated `reports/R188607/R188607_Lobby_Event_Foundation_Audit.md` and the G01-002 active task note with exact artifact/revision/offset evidence.
- Continue G01-002 by resolving GUI event-binding registry/companion metadata or native control registration, then connect the exact click action to the traced Type47 selector/gate. Do not infer a LobbyBtn edge or conflate it with GoToPark_169.


## 2026-12-22 — G01-002 Event Channel opcode/resource-family crosswalk

- Re-read the seven raw IDs in `R188607OpcodeTable.cs` and resolved every request/ACK name and logical ID. All seven are `eServer_EVENT_CHANNEL_*` entries (requests logical 3000–3006); the handler's `EventChannelRenewal` class name is not the Client protocol namespace.
- Verified raw 1463 `CHANNEL_INFO_REQ` → logical 1811 separately from raw 1811 `EVENT_CHANNEL_GET_USER_POINT_REQ` → logical 3006. Existing ClientConnection raw-wire interception is above the shared logical switch and correctly protects this collision.
- Compared the old `script/eventchannelrenewal/*.data` configuration family (SelectIndex 3 → 2023_DimensionTryOut GUI) with R188607 winter2025 Atelier room data and `gui3/2025_atelier/lobby/2025_atelier_lobby.gui`. Confirmed they are separate resource families; the old SelectIndex 3 is not a valid Atelier bootstrap setting.
- Extracted Atelier lobby control inventory: ShopBtn, MissionBtn, CollectionBtn, PawnShopBtn, SeasonPassBtn, ExchangeBtn, AuctionAdmitBtn, AuctionResultBtn, LotteryBtn, AuctionBtn. This is destination UI inventory, not proof of the root EventChannelBtn callback.
- No production behavior changed. Next: source all seven payload/ACK contracts from Client parser/disassembly or actual capture; separately resolve root Lobby EventChannelBtn callback. No guessed ACKs.


## 2026-12-22 — G01 Client executable and packet-capture cross-check

- Materialized and inspected Library `trgame_unpacked(1).exe`: 50,590,720 bytes, SHA-256 `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`.
- Confirmed all seven Event Channel request names and all seven paired ACK names occur as exact strings in the executable; recorded selected file offsets in Foundation Audit.
- Confirmed Client strings for `SubLobbyFrame/EventChannelBtn`, `EventChannelBtn`, `CTRNetPlayManager::openEventChannel`, `CTREventChannelLoader::loadFile`, Winter2025 Atelier GUI/resource paths, and `CTREventChannelScenarioWinter2025`. These are symbol/resource presence only; no direct click-call edge claimed.
- Materialized and parsed `trgame-loopback-20s.pcapng`: 527 packets, 523 IPv4/TCP; 262 nonzero-payload segments, 237 of those only one byte; total TCP payload 443 bytes. No complete game frame or relevant Event Channel body could be established, so this capture is excluded as protocol evidence.
- No production code changed. Next: derive the request/ACK serializers by following Client parser/serializer call sites in the supplied executable, and resolve the root button callback independently.


## 2026-12-22 — Corrected Client class-family attribution boundary

- Extracted Client RTTI/binder strings and distinguished the legacy `CTREventChannelRenewal*` class family from `CCTREventChannelScenarioWinter2025`.
- The seven Event Channel opcode-name strings are present in the executable, but there is no evidence yet that a specific Atelier UI control emits them. The current server raw capture handler is profile-wide and cannot identify UI origin.
- Revised the report/task wording: opcode identity remains confirmed; association with the 2025 Atelier page bootstrap or individual Atelier controls remains unproven.
- Do not infer the 2025 Atelier page bootstrap from the old EventChannelRenewal data selection or opcode string presence. Next evidence must correlate a deliberate UI action to a raw packet/body or trace the Client callback/parser chain.


## 2026-12-22 — R188607 opcode CSV provenance verification

- Compared all 743 entries in active `R188607OpcodeTable.cs` against the tracked repository CSV `csv/trgame_unpacked_opcode.csv`, blob `2173d22a6af13dbc1022c03f434129183b844a8d`, 2,457 rows.
- 742 rows matched exact name and raw value; zero raw mismatches. The sole non-exact name is the explicitly documented `eServer_GAME_OPTION_GET_REQ (alias eServer_GetGameOption)` raw 1652 → legacy logical 653.
- Resolved duplicate Library CSV ambiguity: base and `(1)` are 2,450-row variants; `(2)` is 2,457 rows and agrees with the tracked repository artifact. The tracked repository file is the provenance anchor, not a similarly named local upload.
- Corrected the header comment in `AgentServer/AgentServer.Structuring.Opcode/R188607OpcodeTable.cs` with exact source blob, row count, match count and raw-vs-logical meaning.
- No opcode values, handler logic, ACK, SQL, or runtime behavior changed.


## 2026-12-22 — Corrected R188607 Event Channel capture-route evidence claim

- Re-read the exact ClientConnection branch. Its predicates are R188607 profile + logged-in account + raw opcode in the seven-value allowlist; it invokes the capture handler and returns before the shared logical switch.
- The capture handler logs the frame and intentionally sends no ACK. It has no UI-origin argument or telemetry.
- Corrected the inline ClientConnection comment: this route proves which raw requests reach the R188607 connection, not which Event UI page/control emitted them.
- Recorded the conditional consequence only: if one of these requests occurs during page bootstrap, the no-ACK route may explain a waiting/blank UI, but the causal link requires an action-correlated capture and Client ACK parser contract.
- No dispatch predicate, opcode mapping, packet behavior, serializer, or DB code changed.


## 2026-12-22 — G01-001 exact login PartyType serialization re-audit

Re-read current branch source for `LoginTrafficManager.cs`, `LoginUserInfo.cs`, `CompetitionEvent_PartyUserInfo.cs`, and `CompetitionEventHandle.cs`.

### Confirmed source details
- Login order is `LoadPartyOntoAccount` → send `LoginUserInfo` (LOGIN_OK) → `SendAlreadyJoinedAtLogin`.
- `LoginUserInfo` does not directly serialize `User.PartyType`; it has no `ns.Write(User.PartyType)`. Do not characterize the persisted PartyType as a LOGIN_OK payload field.
- `CompetitionEvent_PartyUserInfo` explicitly serializes status Int32, PartyType Int16, SubPartyType Int16, then count and row data. The login replay passes the loaded account PartyType into this serializer.
- If PartyType is non-positive, `SendAlreadyJoinedAtLogin` logs `partyUserInfoSent=false reason=no-persisted-party` for R188607 and returns without the PartyUserInfo replay or the two following party/map packets.
- If PartyType is positive, the current diagnostic logs the exact queued PartyType/SubPartyType immediately before sending PartyUserInfo.

### Effect on G01-001
This confirms that the persisted PartyType is supplied through the post-LOGIN_OK PartyUserInfo replay, not a direct PartyType field in LoginUserInfo. The no-party path does not send that replay. The actual Client manager +0x9788 value at EventChannelBtn click remains unverified until the runtime diagnostic and Client receive/click order are correlated.

No production source, packet ordering, DB row, opcode map or runtime setting was changed. No build or live-client result is claimed. Detailed parameter evidence appended to `reports/R188607/R188607_Type47_Gate_Configurable_Parameters.md` §8.


## 2026-12-22 — G01-001 login TCP enqueue order and Type47 activation discriminator

- Followed the login flow from LoginHandle.Handle_LoginSuccess into LoginTrafficManager.LoginProcess and then into ClientConnection.SendAsync.
- Confirmed ClientConnection is an Akka ReceiveActor; successful login invokes LoginProcess from that receive path. LoginProcess calls SendAsync(LOGIN_OK) and then SendAlreadyJoinedAtLogin; SendAsync submits the encrypted packet as Tcp.Write to the same _connection actor.
- Therefore, for the positive-party branch, LOGIN_OK and PartyUserInfo are enqueued to the same TCP connection actor by the same sender in call order. This confirms Server write submission order, not Client processing/click timing.
- Re-traced the Type47 activation method: after its local gate passes it sends raw2169 ItemCollection inner2/theme23/flag0 followed by raw2170 TR Auction command4. Raw2170 command4 capture is a concrete post-gate activation-stage discriminator. No capture alone remains ambiguous between failed gate, missed native selection/click, session condition or transport.
- Separated parent Type47 activation (2169/2170) from MissionBtn child bootstrap (2184 command0) and the seven generic EVENT_CHANNEL manifest values (no proven Atelier outbound builder).
- Extended tools/tests/r188607_type47_gate_source_order_acceptance.js with static assertions for the ClientConnection receive actor, successful LoginProcess call path and TCP write submission. Test not executed; no build/live test claimed.
- Updated Type47 gate parameter and control-separation reports with exact evidence and remaining boundaries. No production code, DB, opcode, packet, runtime setting or PartyType value changed.


## 2026-12-22 — G01-002 Atelier GUI resource dependency closure

- Retrieved the packed GUI resources from Research main revision 9be91d63932e102f3f6e887f44d81dd665279d94 and extracted printable resource paths from nine Type47 GUI surfaces: root lobby, Mission, Auction main/Bidding/Ready, My Atelier, Season Pass, Collection and Exchange.
- Normalized relative and embedded Windows paths and compared every extracted GUI/image dependency against the Research repository tree.
- Confirmed all extracted 2025 Atelier-specific root-lobby local assets and both root 2024 Nightmare child-GUI dependencies are present in the Research tree. The root GUI's only unresolved path in this snapshot is common gui/Total/1024_BaseFrame02.png.
- Mission's 2025 local assets and both 2024 Nightmare child dialogs are present; remaining unresolved paths are shared common GUI assets. Auction/Season Pass retain legacy gui2/2022_Dimension, gui2/2021_emotionisland and gui3/2020underworld dependencies not tracked in this Research snapshot.
- Explicitly classified these as repository-snapshot absences, not proof of missing files in the installed Client. No evidence yet ties them to the blank Event page.
- Appended the dependency matrix and evidence boundary to R188607_Atelier_Type47_Feature_Request_Matrix.md. No GUI path, resource, Server code, DB or mapping changed.
- Next discriminator remains same-session PartyType diagnostic plus raw2170 command4 capture; only if activation passes should installed-client resource resolution for BaseFrame02 be investigated.


## 2026-12-22 — G01-001 PartyType provenance correction and R188607-only instrumentation

- Re-read the whole login source chain and corrected an over-simplified provenance assumption: RequestLogin assigns Account.PartyType from usp_login.partyType before LoadPartyOntoAccount.
- LoadPartyOntoAccount only overrides that value when the latest UserCompetitionEventPartyInfo row is found and fdPartyType > 0; no row, lookup error, or non-positive persisted value leaves the usp_login PartyType intact.
- SendAlreadyJoinedAtLogin tests the effective Account.PartyType > 0, not whether a persisted row was found. Therefore a positive usp_login.partyType fallback can still trigger PartyUserInfo replay.
- Added an optional trace parameter to LoadPartyOntoAccount; only LoginProcess for ProfileId R188607 enables it. The trace logs initial loginPartyType, persisted lookup success, persisted row-found, persisted value, applied flag, final effective PartyType and source.
- Corrected the no-send diagnostic to effective-partyType-not-positive; corrected the positive send diagnostic to describe the effective account value rather than claim it always came from the persisted party row.
- Preserved the original PartyType selection/override logic, positive-value send condition, PartyUserInfo serializer, opcode map and packet order. No DB row, PartyType or Client field was forced.
- Extended r188607_type47_gate_source_order_acceptance.js to guard the usp_login fallback and persisted positive-override behavior. Static source test is not executed; no build/CI/live test claimed.
- Updated Type47 gate/control reports and G01 task notes to use the corrected provenance model.

## 2026-12-22 — G01-001 actual Client gate comparison and confirmed field writers

- Re-disassembled the SHA-256-verified R188607 executable around the Type47 gate and parser destinations. The actual comparator is `0x140D3F510`, not `0x140D3FFF0`.
- `0x140D3F510` resolves CNetClientManager, reads UInt16 at +0x9788, and rejects values <= dialog lower bound or >= upper bound. Atelier constructor `0x14016BDB6` stores DWORD `0x00960093` at +0x1EC, i.e. lower147/upper150. Only values148/149 pass.
- Activation caller `0x14016CCC0` then calls virtual vtable +0x18 at `0x14016CCEA`. Its inspected target `0x140D3FFF0` checks a different flag from object +0x30 / bit1 at +0x18. Corrected earlier documentation that mislabeled it as the PartyType comparator.
- Confirmed direct Client writes: Manager constructor `0x1406C61A0` zeros +0x9788 at `0x1406C6513`; LOGIN_OK parser `0x1407902C0` reads UInt16 to +0x9788 at `0x140790660`; PartyUserInfo parser `0x14079CC00` writes +0x9788/+0x978A at `0x14079CC4D/0x14079CC62` on status0; PartyJoin ACK parser `0x14079D460` writes the same fields at `0x14079D4C2/0x14079D4E1` on success.
- Reconciled Server LoginUserInfo: the current gate UInt16 slot is zero after the variable-length CoupleInfo.MateName field; Client helper `0x1406BC330` reads UInt16 byte length then that many encoded bytes, matching Server `WriteAnsiFixed_intSize`. LOGIN_OK does not send Account.PartyType at this offset. The following eight-byte guard remains two Int32 zeros.
- Added ProfileId=R188607-only send-site trace helper at each confirmed Server writer: login PartyUserInfo, successful PartyJoin ACK, post-join PartyUserInfo, already-joined PartyUserInfo, and explicit PartyUserInfo response. It logs packet source, PartyType and SubPartyType before SendAsync; production packet bytes and order remain unchanged.
- Updated static acceptance assertions for LOGIN_OK's zero gate slot, the following zero HackAlarm guard, and the successful PartyJoin / PartyUserInfo writer trace categories. Tests remain unexecuted; no Release build, Actions run, live DB or Client test is claimed.
- Corrected Type47 gate parameter/control reports and `.ai` continuity/task notes. No PartyType was forced, no database row changed, and the shared opcode map was untouched.


## 2026-12-22 — G01 Type47 selector key, second gate and connection-correlated capture

- Re-disassembled EventChannelBtn selector setup and R188607 Type47 dispatch tables. Corrected the field distinction: Research 2025Atelier,45,47 is catalogue order 45, Event Channel type 47. Selector record type is loaded into EDX and passed to 0x141059540; Type47 resolves to branch 0x141059CD0 and Lobby state is set to 9. The type-keyed factory table maps type47 to 0x14105941E → 0x14105ACA0 → CTRWinterChannel2025Dlg constructor 0x14016BB50.
- Found a second activation guard in 0x14016CCC0: after PartyType comparator 0x140D3F510, virtual +0x18 target 0x140D3FFF0 requires [dialog+0x30] non-null and flag bit1 in [UIRoot+0x18]. If false, caller deactivates via virtual +0x10 and returns before the raw2169/2170 request pair.
- Confirmed two Client UI-tree/layout routines set bit1 on child nodes (0x14081BB70, 0x14081BE2F) after processing geometry. This supports a layout/child-processing marker interpretation, but direct pointer identity to [dialog+0x30] is not fully closed; business name remains unknown.
- Reclassified raw2170 command4 capture: it proves both PartyType and UI-root flag checks passed and activation reached the request stage. Absence alone cannot distinguish selector/native click failure, either guard, login state or transport.
- Added ConnectionId and Session to R188607 PartyType resolution/writer logs and raw2170/raw2184 capture logs, enabling PartyUserInfo/PartyJoin writer sequence to be correlated with the same connection's Type47 activation and Mission child requests.
- Extended r188607_type47_gate_source_order_acceptance.js to check connection/session correlation fields and capture handler formats. Static source guard; not run locally or through Actions.
- Updated Type47 gate/configurable-parameter report, control-separation report and G01 task queue. No PartyType, packet bytes, ACKs, SQL/DB row, shared opcode map or gameplay behavior changed. No Release build or live Client test claimed.


## 2026-12-22 — G01 Type47 root-GUI loader and activation false-branch refinement

- Rechecked Type47 constructor 0x14016BB50: it writes the full path gui3/2025_Atelier/Lobby/2025_Atelier_Lobby.gui (constant 0x141CD99D8, length 0x2E) into dialog +0x1C8.
- Traced 0x140D3F510 after its PartyType comparison. On pass it invokes 0x1413E1CA0, identified as CTRUserInterface::loadGUI by embedded diagnostic CTRUserInterface::loadGUI failed! %s. The returned pointer is stored at dialog +0x30; null goes to early return 0x140D3FC5F. This distinguishes PartyType failure (loadGUI never called) from loadGUI failure.
- On a non-null root the Client copies dialog state to root +0x208, applies the root rectangle via 0x1400E90F0 -> 0x1416D82D0, then queries controls TeamGauge, Sylinder, SelectMode, EventMatchTime and TeamName using guarded child lookup paths.
- 0x1416D82D0 updates/propagates rectangle geometry and calls the root vtable +0x110; its inspected body does not itself set root bit1. The stores at 0x14081BB70/0x14081BE2F set bit1 on other UI nodes after rectangle comparisons, but object identity with [dialog+0x30] is unproven. The root-state bit remains semantically unnamed.
- Cross-checked Research root GUI blob 5282d6ebec169a4de6b76452642d3c81837b2216 and child blobs 78d0867e7c3b1492b8a81325bb0159a7675cb177 / e753f98f9fe5a4f1c8c0e88cbe96a884b562ab99. Root and referenced child GUI files are present; TeamGauge/EventMatchTime/TeamName were not printable ASCII strings in those blobs, but child lookup blocks are optional and this does not prove resource failure.
- Corrected the 0x140D3FFF0 false-branch explanation: activation checks [dialog+0x58], [fallback+0x10] and nested bit1; depending on fallback state it either calls virtual +0x10 deactivate or exits through epilogue. Both false branches skip continuation 0x14016CD22 and therefore suppress raw2169/raw2170.
- A same-connection raw2170 command4 proves PartyType comparison passed, root load returned non-null and second root-state predicate passed. Absence is ambiguous and still requires Client log evidence to identify the failing stage.
- Added §13 to Type47 gate parameter report, corrected control-separation report and G01 task queue. No Client EXE/resource, Server production packet, PartyType value, SQL/DB row, opcode map or ACK behavior changed. No build, Actions or live Client test claimed.


## 2026-12-22 — G01 Type47 root-state bit provenance scan

- Scanned the full R188607 executable .text for direct OR-immediate setters of mask 0x2 at object displacement +0x18. Exactly two sites matched: 0x14081BB70 in function range 0x14081B91A–0x14081BBCE and 0x14081BE2F in 0x14081BCAC–0x14081BE70.
- Both enclosing routines iterate UI-node collections and compare rectangle coordinates; the second clears bit0 and sets bit1 after its geometry-condition branch. This is evidence about UI-node processing but does not prove the target object equals Type47 [dialog+0x30].
- Confirmed the root rectangle helper 0x1416D82D0 tests mask 0x100 at object +0x18, not mask 0x2; its body updates geometry/propagates child rectangles and calls virtual +0x110, but contains no direct OR setting mask 0x2.
- Confirmed Type47 initializer 0x140D3F510 calls the rectangle helper after loadGUI and does not directly write root +0x18 bit 0x2 in the inspected body.
- Broader full-.text scan found many tests of mask 0x2 on UI objects; do not assign a semantic label such as layout-ready/visible to this flag. The exact dynamic root setter remains unclosed.
- Appended §14 to the Type47 parameter report and cross-linked it from the control report and G01 task. No production Server code, PartyType, DB rows, resources, opcode map or ACK behavior changed. No build, CI or live Client test claimed.


## 2026-12-22 — G01 Type47 UI-manager setter caller and activation-order hypothesis

- Rematerialized the exact uploaded executable from Library and verified SHA-256 9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4 (50,590,720 bytes).
- Disassembled 0x14081B91A through 0x14081BBCE: it walks UI child nodes, calls virtual +0x1A8, checks object state and compares rectangle edges; setter 0x14081BB70 clears bit0 and sets bit1 at object +0x18.
- Disassembled 0x14081BBD0 through 0x14081BE70: it traverses UI child lists and a manager object's +0xE0 collection, invokes virtual callbacks, compares child/parent rectangles and sets bit1 at +0x18 at 0x14081BE2F.
- Identified caller 0x140ADE1A0 -> 0x14081BBD0 at 0x140ADE227. The caller performs a broader UI-manager update pass, including virtual update calls and other UI processing before the setter routine.
- Type47 root helper 0x1400E90F0 -> 0x1416D82D0 tests mask 0x100 and invokes root virtual +0x110; it does not set mask0x2. Root initializer does not directly set mask0x2 either.
- Hypothesis only: Type47's second predicate could run before the manager update has processed this exact root. Not proven because root identity, manager registration and ordering remain open.
- Added §15 and cross-links. No Server behavior/DB/packet/PartyType/opcode or Client resources changed; no build, CI or live-client test claimed.


## 2026-12-22 — G01 Type47 root descriptor and factory-reuse path closed

- Rechecked full uploaded R188607 executable SHA-256 9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4.
- Root GUI blob 5282d6ebec169a4de6b76452642d3c81837b2216 contains root parent index -1 at file offset 0x62, class Dialog, d8=0 and d9=1.
- Parser 0x1416EC020 allocates a 0x158 descriptor and zeroes the complete block before initializer 0x1416DC2D0. Negative parent index takes no-parent branch and assigns root pointer at document +0x50; no parent descriptor is stored at +0x118.
- Descriptor decode vtable +8 -> 0x1416E6E70 reads d8/d9 into +0xD8/+0xD9. Its inspected implementation does not write +0x110. Initializer also does not write +0x110. Child key helper 0x1416E7EA0 only reads parent descriptor +0x110 when a parent pointer exists; root has none.
- Generic factory 0x1416DC600 tests descriptor +0x110 at entry; root remains zero and enters new-object branch. It only writes the newly created object's key back to descriptor +0x110 after creation at 0x1416DC8F3. Thus root cannot be reused from a serialized existing key.
- Type2 branch 0x1416DC70B calls Dialog factory 0x140194C60, which allocates 0x2C0, calls common constructor 0x1416D6820 type2/2 and installs vtable 0x141F613F0. Base ctor zeros +0x18 then writes 0x2 at 0x1416D6949; factory calls vtable +8 with d9=1 and preserves bit2; d8=0 only clears bit0.
- Dialog vtable +0x110 -> 0x140029BC0 (ret0); +0x40 -> 0x1416EC650, subcontrol initializer. Registration 0x141703A10 calls +0x40 after constructor; this does not clear +0x18 bit0x2.
- Therefore the §15 frame/update-order explanation was false and is formally withdrawn. Fresh root sets the second-gate bit before registration. Continue with effective PartyType 148/149 and loadGUI failure diagnostics; no Server hack is justified.
- Added gate report §§16–17, control-separation correction, G01 queue, continuity and static assertion updates. No Server gameplay behavior, PartyType/DB value, Client resource or opcode map changed. No build, CI or live Client test claimed.

## 2026-12-22 — G01 raw370 row-claim fail-closed guard

- Re-read the R188607 Client trace and current Server source. Type47 Mission GetBtn/AllGetBtn sends `[9,rowKey]`; logical733 dispatch can call `mission_GiveRewardEx` and then index the ordinary Mission dictionary, but kind-9 hydration and DB transaction behavior remain unproven.
- Added `Type47MissionRowClaimR188607Handle.cs` and a logged-in R188607 raw-wire interception before logical dispatch. It matches only raw370 whose first Int32 is 9, logs rowKey/body length/candidate raw629 and raw66 plus ConnectionId/Session, then returns without ACK or DB/reward mutation.
- Registered the new source file in `AgentServer.csproj`; did not change opcode tables, explicit allowlists, enum values, existing ACK serializers or SQL.
- Extended the existing raw370 static acceptance test and updated the detailed contract-gap report, active G01 task board and continuity record.
- Verification boundary: source changes written to GitHub; no local test execution, GitHub Actions run, Windows Release build, live DB check or live R188607 Client test is claimed.

## 2026-12-22 — G01 per-connection capture correlation follow-through

- Rechecked the raw capture adapters and extended structured diagnostics for EventChannelRenewal, My Atelier inner6, Season Pass GetBtn raw1000 and Stock Exchange raw2168 with the same `ConnectionId`/`Session` identifiers already used by PointGathering raw2184 and TR Auction raw2170.
- Updated the four focused static acceptance scripts to guard the correlation fields and argument ordering.
- Preserved all capture-only/no-ACK behavior, protocol routing and DB boundaries. No EventChannelRenewal ↔ Atelier UI attribution is asserted.
- No opcode table, Client packet bytes, database objects, ACK serializers or gameplay state changed. No GitHub Actions run, C# Release build or live test is claimed.

## 2026-12-22 — G01 My Atelier Group23 → CollectionType187

- Compared My Atelier config, group catalogue and itemlist at Research main revision `9be91d63932e102f3f6e887f44d81dd665279d94`: CollectionGroup23 maps to CollectionType/fdType187; 80 ArtDrawing items use fdType187; fdType23 contains three unrelated Inferno rows.
- Added a profile-specific handler matching only raw2169 / inner2 / group23 / flag0 with a 12-byte decrypted frame. It counts owned fdType187 items and reuses the existing ItemCollection inner5 value ACK serializer.
- Inserted the handler before the separate My Atelier inner6 capture and generic dispatch, added its C# compile entry, static acceptance test and manual workflow step.
- Updated the configurable parameter report with exact fields, date strings, timezone unknown, source paths/blob SHAs and cross-links; updated G01 status/matrix/task/continuity records.
- No generic query, opcode map, shared ACK serializer, other Client profile, Group21/CollectionType175, PGNum or DB schema was altered. No build, Actions run, live database query or live Client test is claimed.

## 2026-12-22 — G01 TR Auction resource audit

- Re-read the two Auction JSON resources at Research main `9be91d63932e102f3f6e887f44d81dd665279d94`: Entry2/SelectIndex2 selects Atelier UI and has raw integer JoinWaitTime5/BiddingTime10/BreakTime5; Entry1 remains the legacy Dimension UI with BiddingTime30. The unit is not present, so corrected the previous report wording to `unit unverified`.
- `eventchannelauctionresult.data` contains GUI paths only, not result state. Neither file provides dynamic `state`, `time`, epoch, attendance rows or settlement data.
- Kept raw2170 capture-only. ACK5 state/time field roles and ACK7 25-byte row parser are Client-confirmed, but no authoritative data source/enum/transaction contract supports truthful Server responses yet.
- Added a dedicated configurable-parameter section and linked updates to the G01 status report, feature matrix, NEXT_TASKS and continuity. No handler, opcode map, ACK serializer or database was changed.

## 2026-12-23 — G01 My Atelier Group23 Client parser and query-safety follow-through

- Disassembled the Library Client executable (`trgame_unpacked(1).exe`, SHA-256 `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`). Client ItemCollection inner5 ACK branch `0x1407BC551` reads status:Int32 + value:Int32, then sends the value through callback vtable `+0x3308` to `0x14163CC80`, which forwards into `0x1401209F0`. The final UI control binding remains unnamed.
- Confirmed Server serializer `PackedItemCollectionValueAck` emits logical2177, inner5, status0, value; its field order matches the parser.
- Cross-checked Server `GetOwnedRenewalCollectionIds`: it selects `DISTINCT i.fdID`, and the source comment identifies fdID as MapAddItemNotify CollectionNum. The Group23 resource has 80 unique fdID values. Updated the dedicated Group23 count to `COUNT(DISTINCT i.fdID)` so duplicate inventory copies cannot inflate CollectionNum count.
- Changed DB error/invalid user handling to withhold ACK5 with correlated `ackSent=false`; successful zero remains a valid status0/value0 response.
- Added regression assertions for distinct-ID count and failure-return-before-send order; updated configurable parameter report §12, G01 status/matrix, task board and continuity. No shared query, ACK serializer, opcode map or DB schema changed.
- Evidence remains static source/binary inspection and GitHub write/readback; tests have not been executed in Node/GitHub Actions, no Windows Release build, DB runtime query or live Client test is claimed.

## 2026-12-23 — G01 TR Auction server-clock and ACK5 state trace

- Traced Client `CTRNetEventHandler::onRecvServerTime` at `0x1415CE570`, vtable `+0x2F0`, into Clock manager `0x140ECD820` / synchronization routine `0x140ECD890`. The synchronized clock takes an Int64 Server timestamp and compares it with local high-resolution time in milliseconds.
- Verified active Server GET_SERVER_TIME path: raw762→logical716 dispatches to `LobbyHandle.HandlePingTime`; handler uses `DateTimeOffset.UtcNow.ToUnixTimeMilliseconds()` and sends `PingTime`; the serializer writes logical ACK1287 then Int64; profile TX map outputs raw1926. This, not the separate `eServer_GET_SERVER_TIME_ACK` serializer, is the active handler path.
- Traced Auction ACK5 consumer: callback stores optional Int64 at manager +0x18 and state/time pair at +0x20/+0x28. State 1/2/3/4/5 display behavior mapped; state2 and optional +0x18 are consumed as deadline-like values against synchronized time. The timer displays MM:SS from millisecond deltas.
- Updated Auction protocol trace §31, separate configurable parameter report §13, G01 status/matrix, NEXT_TASKS, continuity and worklog. Added a focused manual-workflow source-acceptance test for the Server-time path and raw mapping; no Auction ACK/handler was implemented because authoritative state/deadline data is still missing.

## 2026-12-23 — G01 Atelier Category Group21 → CollectionType175

- Cross-checked `atelier_collection_category.data`, collection group catalog, itemlist and itemrank at Research main revision `9be91d63932e102f3f6e887f44d81dd665279d94`. CollectionGroup21 maps to CollectionType/fdType175; 33 active item rows contain 33 unique fdID values. fdType21 holds three unrelated legacy rows. ItemRank134/135/136/137 maps to 1/3/5/10 points, matching the Client guide text.
- Client callbacks `OnRecvContentsMileageReceiveReward` and `onRecvMissionGiveRewardOK` send raw2169/inner2/theme21/flag0 refresh requests through builder `0x1407592B0`; these are post-notification Group21 refreshes, not the My Atelier Group23 initial read.
- Added R188607-only `AtelierCategoryGroup21R188607Handle`, mapping Group21→CollectionType175, counting distinct owned fdID values and reusing the existing inner5 ACK. Invalid user number/DB errors withhold ACK. Generic handler, Group23 adapter, opcode map and other profiles remain unchanged.
- Added project compile entry, source acceptance test, manual workflow step, §14 configurable parameters and links in G01 status/matrix/task/continuity/worklog.
- Verification remains GitHub source write/readback and static assertions only; no Node run, Windows build, deployed DB query, GitHub Actions run or live R188607 test is claimed.

## 2026-12-23 — G01 OneDayMission Event Status parser closure and selector-6 guard

- Revalidated the supplied R188607 executable SHA and disassembled request builder, raw756 parser, string reader and callback. raw1123 request sends Int32 selector6; raw756 body schema is type:Int32/value:Int32/flag:Byte/valueA:Int64/valueB:Int64/UInt16 length/string. The 27-byte body is the fixed minimum, not a size mismatch.
- Callback slot252 accepts type3 or 4–6 and type6 can trigger an additional UI update under Client state guards. The old Server's echoed selector6+zero-filled body therefore enters a meaningful type6 route without any supported response values.
- Added an R188607-only raw1123/selector6 capture guard before logical205 so that no speculative type6 ACK or DB read is emitted. Generic legacy fallback remains for other profiles/selector variants.
- Failure raw1625 parser width (signed Int16) recorded; error semantics remain unresolved. Client OneDayMission catalogue field inventory/distribution is documented separately; do not assume fdKind is the ACK type or infer Server state from static catalogue rows.
- Added protocol and configurable-parameter reports; updated G01 status, NEXT_TASKS, continuity and worklog. Verification is GitHub source/readback only; no local Node test, Actions, build, DB or live Client run.


## 2026-12-23 — G01 Type47 PointGathering resource selectors and master-row availability flags

- Re-read Research main `9be91d63932e102f3f6e887f44d81dd665279d94` resources and exact blob SHAs: PPVer2 `554b99e1cdf11ab114a4cb92739d4beb857b9578` (ActiveIndex `"3"`, Parent PGNum87/PuzzleKind37/HarvestType386); DailyMission `a888ce1f0d510fb910494b4290567e756b5f76c9` (ActiveIndex `"6"`, child PGNum82/MissionType67/PuzzleKind33/HarvestType386); master PointGathering `f62921377038b36405ef7127f72ade33885e6770` (82 fdUsing=true/end 2026-12-22 07:00; 87 fdUsing=false/end 2026-02-11 06:00).
- The distinction is source-level only: different Client loaders select the Parent and child contexts; raw2184 command0 still carries Int32 zero and has no proven PGNum mapping. The parent raw2169/group23 and raw2170/command4 startup pair are also independent.
- Added selector parameter table and complete provenance/unknowns/impact guardrails to configurable report §16; linked from the binary lineage and G01 status reports and recorded in NEXT_TASKS/continuity.
- No Server implementation, DB contract, SQL, ACK, opcode map or configuration was changed. Static evidence/document write-readback only; no Node run, Actions run, Windows build, live DB or live Client validation is claimed.


## 2026-12-23 — G01 correction: EventChannelBtn visible binding and Channel Info boundary

- Re-read Research `9be91d63932e102f3f6e887f44d81dd665279d94` `gui/lobby/lobby.gui` blob `e953f3c82345410055149b2c73b13e2387805e8d`; two ImageButton records named `EventChannelBtn` exist, while `NewImg2025_Atelier` is only an Image element. No readable serialized click/action/callback binding was found.
- The native dispatcher literal match at `0x141242FC5` is confirmed but is a Lobby-state/mode-label branch, not a proven entry to `openEventChannel`. The independent Type47 catalogue/factory/activation path is proven; visible click → selector remains open. Do not claim G01-001 entry path complete or associate the button with GoToPark.
- raw1463 Channel Info → logical1811 remains separate from raw1811 EventChannel UserPoint → logical3006. The existing raw350 Server serializer body is `[1,0,0,0]`, but its Client parser is not verified.
- G01 next step: resolve the actual visible-control callback/binding using a live Client action trace or a proven resource/native registration path, then correlate PartyType/PartyUserInfo/loadGUI/raw2170-command4 in one session. No LOGIN_OK patch or guessed ACK is justified.
- No production change or tests/build/live validation in this documentation-only increment.


## 2026-12-23 — G01 root Lobby GUI complete-tree revalidation

- Verified branch head before the audit: 95433da7dc493feb25961ecad46d7bf1bc8f18ed; target branch work/r187237-room-inner-opcode-compat.
- Re-read Research main 9be91d63932e102f3f6e887f44d81dd665279d94 recursive tree (5,560 entries, not truncated). gui/lobby/ contains only lobby.gui; no callback or companion GUI sidecar is checked in under that directory.
- Decoded the full gui/lobby/lobby.gui blob e953f3c82345410055149b2c73b13e2387805e8d again: two EventChannelBtn ImageButton records at offsets 2363 and 51103; a resource-name occurrence at 61477; NewImg2025_Atelier is an Image record at 97754. No readable action/callback token (OnClick, Click, Command, Action, Callback, Script, Message, Notify) occurs in the blob.
- Revalidated script/eventchannellistinfo.txt blob dc0c791fc8dc394cb2e49cf7dbb3dd3521e8e3c6: exact row 2025Atelier,45,47 (catalogue order 45; Event Channel type 47).
- Updated the G01 Foundation Audit, Control Separation report, NEXT_TASKS and continuity record with the exact provenance and evidence boundary. No production implementation, packet, opcode, DB, or configuration changed; no build/Actions/live Client claim is made.
- Next: trace the native Lobby control-registration/callback dataflow in the Client binary or correlate a live EventChannelBtn click with same-session PartyType writer, loadGUI diagnostics and raw2170 command4. Do not guess a binding or route it to GoToPark.


## 2026-12-23 — G01 EventChannelBtn native lookup/name-dispatch follow-through

- Re-materialized the Library executable `trgame_unpacked(1).exe` and rechecked SHA-256: `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`.
- Traced the exact native Lobby UI resource path `SubLobbyFrame/EventChannelBtn`: code reference at `0x14123CCB4`, within `0x14123C0A0–0x14123E3C4`; the code calls GUI lookup helper `0x1416D72A0` and stores the returned control pointer at object offset `+0xEC8`.
- Traced the exact `EventChannelBtn` string reference at `0x141242FC8` inside the native name-dispatch routine `0x141242760–0x1412440AA`. The matching branch performs Lobby UI cleanup/state refresh. No direct call to `CTRNetPlayManager::openEventChannel` or `CTREventChannelLoader::loadFile` appears in that branch's direct call sequence.
- This is additional static native evidence beyond the GUI resource scan: the control path is looked up and retained, and a native name-dispatch branch exists. It still does not establish the event-system registration edge from the resolved control pointer to the handler, nor selector opening. Do not route to GoToPark or invent a callback.
- Added `reports/R188607/R188607_EventChannelBtn_Native_NameDispatch_Trace.md` and linked it from `.ai/NEXT_TASKS.md`.
- No production code, opcode map, SQL, runtime config, or ACK behavior changed. No build, GitHub Actions run, or live Client test was performed.
- Next G01 trace: resolve the GUI event-registration bridge for `CTRLobbyUI+0xEC8` and prove whether the callback dispatch reaches selector construction/population. If static registration remains opaque, correlate a live click with callback entry, PartyType writer, `loadGUI` outcome, and raw2170 command4 on one connection/session.


## 2026-12-23 — G01 EventChannelBtn → Lobby Channel dialog and selector configuration trace

### Client artifact and scope
- Re-materialized Library `trgame_unpacked(1).exe`, size 50,590,720 bytes; SHA-256 reverified as `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`.
- Continued only G01. No Group 02–09 implementation, Server packet handler, SQL, opcode map, or runtime configuration was changed.

### New native call-chain proof
- Lobby initialization resolves `SubLobbyFrame/EventChannelBtn` at VA `0x14123CCB4` through GUI lookup helper `0x1416D72A0` and stores the resolved control pointer at `CTRLobbyUI+0xEC8`.
- RTTI lambda type `.?AV<lambda_1>@?LO@??onButtonClick@CTRLobbyUI@@MEAA_NVCGUIControlID@@VCCommandID@@@Z@` identifies the matching native callback family as `CTRLobbyUI::onButtonClick`. Its exact `EventChannelBtn` name comparison is at `0x141242FC8`.
- The matching branch at `0x141242FD9` carries out Lobby cleanup/state handling and calls the child-dialog manager at `CTRLobbyUI+0x2C70` with mode 2 (`0x14124301A–0x141243026`).
- The child manager constructor at `0x14122E690` creates child `+0x10` and loads it through `0x141061BC0` from exact embedded path `gui\\lobby\\LobbyChannelDlgEvent.gui` (path constant VA `0x141ED5480`). The manager's mode-2 method `0x14122EA70` selects the loaded root and calls its vtable slot `+0x8` with true.
- This proves **native EventChannelBtn name-dispatch branch → LobbyChannelDlgEvent child root activation**. It is more than a state-label or icon refresh finding.

### Separate controls and resource parameters
- Lobby initialization separately resolves the named control `NpcMatchModeChannelBtn` (literal VA `0x141EFA300`) via helper `0x1416D6D40`, storing it at `CTRLobbyUI+0xEF8`. `CTRLobbyUI::onButtonClick` has a separate control-ID branch for this pointer (`0x1412429FB–0x141242A12`) which calls `0x141245C70` and local UI state/visibility updates. This is a separate native control branch, not the `EventChannelBtn` mode-2 branch. Its precise UX semantics and any protocol effect remain unassigned.
- Research `script/content/lobbychanneldlg_init.data` at main revision `9be91d63932e102f3f6e887f44d81dd665279d94`, blob `c4468e7333557ed5f56ec0f571aa36c2a8710f5b`, contains `NpcMatchMode="0"`. Client reads the key through `0x14124AAD0` and copies the result to caller object field `+0x28` (`0x14123FD13–0x14123FD57`). Meaning remains unknown; do not assume zero hides/disables/filter an entry.
- Client loads `script/EventChannelListInfo.txt` at `0x141058AB0`, from Lobby initialization callsite `0x14123BB47`, retaining the parser object in global `0x142B40AD0`. Later parser virtual slots `+0x168` and `+0xD8` are invoked at `0x141622198` and `0x141636AD7`, but their semantic names / exact mapping to visible selector rows remain unresolved.
- Research catalogue blob `dc0c791fc8dc394cb2e49cf7dbb3dd3521e8e3c6` has exact row `2025Atelier,45,47`; catalogue comment defines control identifier, display order, Event Channel type. Keep 45 as order and 47 as type, not opcode, PartyType or TeamIndex.

### Corrected openEventChannel caller context
- Client method `CTRNetPlayManager::openEventChannel` body is `0x14164CF00–0x14164D23D`.
- The direct call chain identified at `0x1412547CB` reaches `0x141653140`, which calls `0x14164CF00` at `0x141653455`; caller function `0x1412546A0` references `CTRLogoIntroUI::onEndIntro` at `0x141EFCC68`. This is a Logo Intro transition chain, **not** proof of a Lobby Channel selector-row click.
- Wrapper thunks `0x14102B520` and `0x141297200` also jump to `0x14164CF00`, but no proven source call from the Event Channel selector to either wrapper was recovered.
- Preserve the distinction: EventChannelBtn → LobbyChannelDlgEvent visibility is proven statically; row population/selection → selected Event Channel type → Type47 factory/manager handoff is still not proven.

### GitHub artifacts and continuity
- Added `reports/R188607/R188607_Lobby_Channel_Selector_Configurable_Parameters.md` with source paths, blob SHAs, field values/types, callsites, UI/protocol/DB/gameplay impact and unresolved semantics.
- Expanded `reports/R188607/R188607_EventChannelBtn_Native_NameDispatch_Trace.md` to include the child GUI activation chain, catalogue parser, LogoIntro caller correction and remaining row callback gap.
- Updated `reports/R188607/R188607_Lobby_Event_Control_Separation_Type47.md` and `reports/R188607/R188607_Lobby_Event_Foundation_Audit.md` with the proven root-dialog activation and explicit limits.
- Corrected `.ai/WORK_REGISTRY.md` so it no longer overstates the complete visible-click→selector→Type47 edge.
- Updated `.ai/NEXT_TASKS.md` with current proof and next gates. Continuity update is appended after this log section.

### Verification boundary
- Client static disassembly and Research resource provenance: verified.
- Native visible ImageButton → event registration callback: unresolved.
- LobbyChannelDlgEvent GUI row materialization/selected-row callback: unresolved.
- Selected type → Type47 factory/manager: not yet proven as a connected chain.
- No Server production code/opcode/SQL/config changed.
- No Node acceptance script, GitHub Actions workflow, Windows Release build, DB/runtime query or live R188607 Client click test was performed.


## 2026-12-23 — G01 TypeID47 child-context transition and control-name exclusion

### Client binary revalidation
- Reused Library executable `trgame_unpacked(1).exe` (50,590,720 bytes) and independently recomputed SHA-256: `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`.
- Disassembly was checked with GNU `objdump -d -Mintel`; PE exception-function table ranges were used to distinguish function boundaries.

### EventChannelBtn branch → descriptor loader
- Event Channel child manager is `CTRLobbyUI+0x2C80`; constructor/loader uses exact Client path `gui\\lobby\\LobbyChannelDlgEvent.gui`.
- In `CTRLobbyUI::onButtonClick`, after mode-2 root visibility call, callsite `0x141243039` invokes `0x1410620D0` with RCX=`[CTRLobbyUI+0x2C80]` and EDX=1.
- Loader `0x1410620D0–0x1410629BF` uses context `[this+0x18]`, descriptor vector `+0x40/+0x48`, record stride `0x28`. It resolves each child control name from descriptor bytes starting +0x08 through `0x1416D6E10`, reads the record's first DWORD as TypeID, invokes `0x141059330`, then inserts TypeID/control association to child context map at `this+0x20` using `0x141063960`.
- This establishes a real descriptor-driven custom control loader for the opened child. It does not reveal the actual descriptor rows because the Research snapshot lacks `gui/lobby/LobbyChannelDlgEvent.gui`.

### TypeID factory table and Type47 concrete class
- Factory `0x141059330` uses byte map at VA `0x14105950C` and relative jump table `0x1410594F8`.
- IDs3,4,5,6,7 map to selectors 0,1,2,1,1; TypeID47 maps to selector3. IDs8–46 map selector4 to the default/failure jump target `0x1410594DC`.
- TypeID47 branch `0x14105941E` calls allocator `0x14105ACA0`, then concrete constructor `0x14016BB50`. RTTI confirms `CTRWinterChannel2025Dlg` direct base `CTREventChannelDlg`.
- Type47 primary vtable is `0x141CDA0D0`; slot +0x08 points to `0x14016CCC0`, which forwards callback `CGUIControlID/CCommandID` to base gate `0x140D3F510`. Constructor stores Atelier GUI path at +0x1C8 and strict PartyType bounds at +0x1EC/+0x1EE (147,150; accepts 148/149).
- Activation method `0x14016CCC0`, when local guards pass, sends raw2169 ItemCollection inner2/theme23/flag0 at `0x14016D06F` and raw2170 TR Auction command4 at `0x14016D07C`.

### Type47 virtual transition and active child context
- Type47 vtable slot +0x90 = `0x14016E8F0`.
- Method `0x14016E8F0–0x14016E933` invokes optional child object's vtable +0xA0 when [this+0x58] is non-null; it then obtains active Lobby UI via `0x14123C030`, reads current child `[CTRLobbyUI+0x2C80]`, then child context +0x18, and dispatches TypeID47 (EDX=0x2F) to `0x141059540`.
- Dispatcher `0x141059540–0x141059F14` uses the context's secondary tree to look up ID47. Case block `0x141059CD0` checks UI manager +0x6678, calls helpers with constants 0x55/0x147 (semantic labels unknown), resolves associated control/object, updates `CTRLobbyUI+0xF40` to state 9, and stores TypeID/object at context +0x20/+0x28. State9's user-facing label remains unknown.
- A separate generic event-bearing method `0x140D483F0–0x140D486A4` obtains the same active child custom context and dispatches runtime DWORD `[callbackObject+0x124]` through `0x141059540`. The callback object's class and UI control identity remain unresolved; do not attribute it to the Atelier selector row without a direct binding edge.
- Consequently, static native code proves the conditional architecture: EventChannelBtn branch → child descriptor processing → TypeID factory support → Type47 class → Type47-owned virtual route into active child TypeID47 context/handler. It still does **not** prove the child descriptor file actually declares ID47 or which row/control invokes the Type47 virtual method.

### Explicitly excluded EventBtn1–EventBtn5 lookalike
- The literals EventBtn1–EventBtn5 are at file offsets `0x1eddc68` through `0x1eddca8` (Client VAs `0x141ede868` through `0x141ede8a8`). Their name checks are in `0x1410E2F30–0x1410E31A8`.
- Function pointer `0x1410E2F30` appears in the vftable beginning `0x141EDE8C0` at slot +0x28. The vftable's CompleteObjectLocator at `0x14266A0F8` resolves TypeDescriptor `0x142962398`, whose exact RTTI name is `.?AVCTRFarmUIEventDlg@@`.
- Therefore EventBtn1–EventBtn5 belong to `CTRFarmUIEventDlg` (Farm UI), not `LobbyChannelDlgEvent.gui`. They are expressly excluded as selector row evidence.
- Separate `NpcMatchModeChannelBtn` branch remains at `CTRLobbyUI+0xEF8`; its route to `0x1410629C0` is not the EventChannelBtn child descriptor path.

### Artifacts updated
- `reports/R188607/R188607_EventChannelBtn_Native_NameDispatch_Trace.md` §§11–13.
- `reports/R188607/R188607_Lobby_Channel_Selector_Configurable_Parameters.md` §8.
- `reports/R188607/R188607_Lobby_Event_Control_Separation_Type47.md` new addendum.
- `reports/R188607/R188607_Lobby_Event_Foundation_Audit.md` new addendum.
- `.ai/NEXT_TASKS.md` refreshed with current custom TypeID47 proof and remaining click edge.
- Prior `.ai/WORK_REGISTRY.md` entry already records the native descriptor/factory/Type47 context architecture and remaining proof boundaries.

### Verification boundary and next G01 work
- Static Client disassembly, RTTI and exact resource/callsite evidence: inspected.
- Visible root ImageButton → runtime callback registration: unresolved.
- `LobbyChannelDlgEvent.gui` actual descriptor list and TypeID47 presence: unresolved because the file is absent from Research snapshot.
- Exact child control/row that triggers TypeID47 vtable +0x90 or generic callback `[object+0x124]`: unresolved.
- Selected TypeID47 UI action → actual visible Atelier page: not live-verified.
- No Server production code, opcode map, SQL or runtime config changed.
- No Node acceptance test, GitHub Actions run, Windows Release build, DB runtime query or live Client click test was performed.


## 2026-12-23 — G01-001 selector evidence boundary correction and regression guard

**Repository:** `Vaelith7K/Talesrunner-Thailand-Server-Emulator-2026-R187237`
**Branch:** `work/r187237-room-inner-opcode-compat`
**Base HEAD:** `0bceb1de534b0f3b94d9d0ca5148f901d44eaa75`

A readback comparison found that the opening summary and Verification boundary in `R188607_Lobby_Event_Control_Separation_Type47.md` retained an earlier conclusion that treated EventChannelBtn → catalogue Type47 → Atelier page as one confirmed path. That wording was no longer consistent with the newer `R188607_EventChannelBtn_Native_NameDispatch_Trace.md` §§9–12.

Updated the current report summary and next-step order to separate:
1. Native `CTRLobbyUI::onButtonClick` exact-name branch → mode-2 activation/show of `gui\\lobby\\LobbyChannelDlgEvent.gui` (static proof).
2. Child custom-control descriptor loader → TypeID factory; TypeID47 → `CTRWinterChannel2025Dlg`; Type47 vtable `+0x90` → active child TypeID47 dispatcher (static architecture/capability proof).
3. Actual child descriptor list and whether TypeID47 is declared, visible ImageButton registration, selector row population, selected-row callback, and a connected row → TypeID47 invocation (not proven; the Research snapshot lacks `gui/lobby/LobbyChannelDlgEvent.gui`).

The Research `main` recursive tree was checked in full (5,560 entries, not truncated). It contains `gui/lobby/lobby.gui`, `script/eventchannellistinfo.txt` and the selector parameter resource, but not the loaded child `gui/lobby/LobbyChannelDlgEvent.gui`. The catalogue row `2025Atelier,45,47` is not substituted for the missing descriptor record.

Added `tools/tests/r188607_eventchannelbtn_selector_evidence_acceptance.js` and a manual compatibility-workflow step to reject regression to the stale complete-click claim. This is a static report/evidence-boundary check, not a Client behavior test. Production handlers, generic opcode translation, LOGIN_OK, PartyUserInfo serialization, SQL and database behavior were not changed.

Verification boundary: GitHub source readback and static consistency assertions only. No test was executed by Node against a local checkout, no GitHub Actions run was dispatched (workflow is manual), no Windows Release build/deployed DB run/live Client click test is claimed.


## 2026-12-23 — G01 Feature Matrix / Type47 gate provenance reconciliation

**Base branch HEAD:** `ec4d47c6932048c70d0cd3b5e130dfae62123825`

A cross-report consistency pass found that `R188607_Atelier_Type47_Feature_Request_Matrix.md` still described the combined EventChannelBtn → catalogue TypeID47 path as having a “TeamIndex gate”. That statement joined the unresolved visible selector-row click path with downstream Type47 activation and used a parameter name that is not the Client comparator input.

Corrected the matrix to state:
- The native `CTRLobbyUI::onButtonClick` EventChannelBtn branch statically activates/shows `LobbyChannelDlgEvent.gui`.
- Separately, the custom descriptor loader, TypeID47 factory, `CTRWinterChannel2025Dlg` class and Type47 vtable +0x90 context route are statically present.
- The missing child GUI descriptor list, TypeID47 record presence, visible ImageButton registration, selector row population/binding and selected-row invocation remain unproven. Therefore the complete user-visible EventChannelBtn → Type47 page path is not claimed.
- Once Type47 activation method `0x14016CCC0` is reached, its Client gate is `147 < CNetClientManager+0x9788 < 150` (148/149 pass), followed by loaded-root pointer/state predicates. `TeamIndex1=148` belongs to a separate `eventchannelgameroomui.data` resource entry and is not the PartyType comparator operand. The two activation-time request builders remain method-level evidence only.

Refreshed the separate configurable-parameter report source provenance to the exact current Server source revision `ec4d47c…`, with blobs for LoginTrafficManager, CompetitionEventHandle, CompetitionEvent_PartyUserInfo and LoginUserInfo. This preserves the exact `usp_login.partyType` source, conditional positive persisted override, serializer ordering and unchanged LOGIN_OK zero bytes. No DB payload/schema or live values were inferred.

Extended `tools/tests/r188607_eventchannelbtn_selector_evidence_acceptance.js` with matrix and parameter-report assertions. The test remains a static Node script wired to the manual GitHub workflow; this pass did not execute it in a local checkout or dispatch Actions.

No production handler, ACK, opcode map, packet serializer, LOGIN_OK byte, PartyUserInfo field, SQL schema, DB row or runtime config changed. Verification is GitHub readback plus source/document assertion construction only; no Release build, deployed DB validation or live Client test is claimed.


## 2026-12-23 — G01 active task queue selector-claim cleanup

**Base HEAD:** `cddb968cd61480341cb354e91490de1cbc3c6fc7`

The current `.ai/NEXT_TASKS.md` G01-001 bullet still included an obsolete statement that the EventChannelBtn native branch performed cleanup only, plus a claim that catalogue selection `2025Atelier,45,47` → TypeID47 construction/activation was proven. That conflicted with later native disassembly and the current corrected Feature Matrix/Control Separation reports.

Rewrote only that superseded sentence: native `CTRLobbyUI::onButtonClick` → mode-2 `LobbyChannelDlgEvent.gui` activation and child descriptor-loader invocation are statically proven; visible ImageButton registration, actual child descriptor/TypeID47 presence, row population and selected-row callback remain unresolved. Catalogue row metadata and executable TypeID47 factory/context architecture are recorded as independent evidence, not a completed click edge.

Extended `r188607_eventchannelbtn_selector_evidence_acceptance.js` to assert the active NEXT_TASKS queue retains this boundary and rejects the old end-to-end claim. This is a source test edit only; it was not executed. No production handler, opcode, ACK, DB schema/data or runtime configuration changed.


## 2026-12-23 — G01-001 raw350 Channel Info receive-dispatch follow-through

**Base branch HEAD:** `a42d7c5b6ec7a06e6ecc1cd0a4d40fae0f5fb75f`

Inspected the supplied R188607 executable (`trgame_unpacked(1).exe`, SHA-256 `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`) and followed the raw350 entry in the main Client receive dispatcher:

- Opcode table: raw350 is `eServer_CHANNEL_INFO_ACK` → logical2055.
- Main receive table: raw350 dispatch branch `0x1406E4273` calls `0x140793E00` with packet cursor in RDX.
- The direct routine does not use packet-reader `0x1402DF230` on that cursor. It manages the pending callback/container at manager `+0x97E8` through `0x140031E10` / `0x140150430`, then calls interface at `+0x6618` vtable `+0x21E0`.
- Adjacent raw364 receive branch calls `0x140793F60`, which does use `0x1402DF230` for three 4-byte reads; this confirms the packet-reader signature/control comparison in the same receive area.

The current Server raw350 serializer (`GetOfficialCompetitionOpenTime.cs`, blob SHA `6860a7c4d354285d8bf5a6262f44c0057103deca`) writes four Int32 values `[1,0,0,0]`. The Client handler's lack of direct packet-field reads does not prove those values are accepted, semantically empty, or irrelevant to a callback downstream; payload meaning and UI effect remain unresolved. Left the ACK serializer untouched.

Clarified `.ai/NEXT_TASKS.md` and the G01 Control Separation report. Added a static regression script and manual workflow step to guard the exact dispatch/body evidence boundary and preserve the two distinct request routes: raw1463 Channel Info request→logical1811; raw1811 Event Channel Get User Point request→logical3006/ACK raw1277.

No production code, packet serializer, opcode table, DB schema/data, config or runtime behavior changed. GitHub readback is the only repository verification; no test execution, GitHub Actions run, Windows Release build, deployed DB test or live Client test is claimed.


## 2026-12-23 — G01 USERPOINT_VER2 crosswalk and Client ACK parser correction

Base branch HEAD: 4c714521e498673dcc434f7b242cc57398ca514e

A focused reread found stale claims in StockExchange GUI trace §§78–80. R188607OpcodeTable.cs declares request raw1127→logical1924 and ACK raw364→logical1010; Opcodes.cs declares legacy logical values1924 and1010. Server ClientConnection dispatches logical1924 to LobbyHandle.Handle_GetUserPoint; GetUserPoint writes logical ACK1010, which the profile TX mapping resolves to raw364.

Static disassembly of raw364 receive handler 0x140793F60 shows three four-byte reads through 0x1402DF230; the first u32 is the key in the current user's CGameUserPointManagement tree at current-user+0x98a8, and the next two u32 values are written as the entry's 8-byte payload. The handler invokes callback interface manager+0x6618 vtable slot+0x21e8. This matches the Server ACK serializer order (type,totlapoint,currentpoint).

The separate Client builder 0x14070AE80 writes internal identifier1924 and three u32 values; observed caller 0x141404CBF is event0x193 and is not proven to be StockExchange. Existing Server Handle_GetUserPoint reads only one Int32 before querying usp_requestUserPoint; two trailing Client request values remain unresolved. The deployed procedure definition is not contained in the tracked SQL payload.

StockExchange MyPoint reads keys 0x4b1 and 0x4b2, but no StockExchange open/refresh caller to USERPOINT_VER2 requesting those keys has been proven. StockExchange outer2168 / command20 / ACK21 is distinct and must not receive a generic raw364 ACK.

Updated §§78–80 and added §78A with corrected crosswalk, parser read shape, map update and limits. Added a static regression script and manual workflow step. No production Server source, DB, mapping, serializer, migration or runtime config changed. No Node test, Actions run, C# build, deployed DB test or live Client test is claimed.


## 2026-12-23 — G01 raw1463 sender attribution and request-body shape traced

**Base HEAD:** `fa5a4eb196077a24aaa475b31856b29b846c9c96`

Inspected Client direct callsites for builder `0x1407296B0` and followed its caller `0x140D0890F` into helper `0x140D08260–0x140D08A32`. Three wrapper callers (`0x140D07CE2`, `0x140D07E1F`, `0x140D07F5F`) provide the context. Their resource descriptors contain `CoopDlgBack`, `gui/lobby/RoyalRumble/Lobby_RoyalRumble_Main.gui`, `Lobby_RoyalRumbleGuide.gui`, and `Lobby_RoyalRumbleGuideDlg.gui`, plus the `MSG_KEY_SETTING_VALUE_DUPLICATE` string cluster. This attributes the known direct raw1463 sender path to RoyalRumble UI code. It does not identify an EventChannelBtn or Atelier selector caller.

Builder `0x1407296B0` serializes a 32-bit vector count and then each u32 element. In the caller helper, `0x14012AD70` is a std::vector-like 32-bit append; the temporary vector is initialized then receives one `u32(0)`. The resulting request payload after outer raw1463 is therefore `count=1`, `value[0]=0`.

Server `Handle_GetOfficialCompetitionOpenTime` consumes one Int32, which matches only the count field and leaves the sole array element unread before it queues existing raw350 ACK body `[1,0,0,0]`. The Client raw350 direct receive handler still does not read its packet cursor; it updates a pending callback/container and invokes interface slot `+0x21E0`. The actual callback consumer and effect of the array element remain unresolved. No Server parser/ACK change is justified by these observations.

Updated the G01 Control Separation report and NEXT_TASKS caller-attribution note, and expanded the static raw350 acceptance guard. No production code, opcode map, ACK serializer, SQL, migration, database data, or runtime config changed. The test source was not executed; no Actions run, Release build, deployed DB test, or live Client test was performed.


## 2026-12-24 — G01 EventChannelBtn callback-binding research checkpoint

Base branch HEAD: `79208442f2856e27358eade07ec1ebcf9b148942`  
Client SHA-256: `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`  
Research revision: `9be91d63932e102f3f6e887f44d81dd665279d94`

Re-materialized the exact Library executable and verified its SHA. Generated PE disassembly and resolved script API string references:

- `allocCommandID`: file offset `0x1F88DF8`, VA `0x141F899F8`, registration callsite `0x1418ABDEC` in `initGameScript`, preceded by wrapper `0x1418AE1F0`.
- `setCommandID`: file offset `0x1F8AFD0`, VA `0x141F8BBD0`, registration callsite `0x1418B6731` in `initGameVRScript`, preceded by wrapper `0x141BD2FE8`.
- `setCommandID`: file offset `0x1F8B3F0`, VA `0x141F8BFF0`, registration callsite `0x1418B85D3` in `initGUIScript`, preceded by wrapper `0x1418B94F0`.

All three reach the same indirect registration slot `0x141C67950`. This proves Script API registration, not that `lobby.gui` or EventChannelBtn uses either API or that they assign `CGUIButton+0x208`.

Reconfirmed Research tree 5,560 entries lacks `gui/lobby/LobbyChannelDlgEvent.gui`; `EventChannelBtn` starts at blob offset `0x962` in an ImageButton record with numeric record bytes left uninterpreted. No meaning was assigned to the catalogue row as a callback descriptor.

Recorded exclusions to prevent repeated loops: `0x141025E20` inserts New Alchemist at `CTRLobbyUI+0xC90`; `CTRLobbyUI+0xDD0` / `0x141240210` is PC Room; `0x140132050` belongs to `CTRTradingItemRateDlg`; `0x140031440` is a generic listener broadcaster without the required Lobby instance edge; `0x140031B80` → `0x1409FC570` is not listener insertion; `0x1412DBEC0` is layout notification. `CGUIButton` constructor at `0x1416D44B0` initializes owner `+0x208` to null.

Created `reports/R188607/R188607_EventChannelBtn_Callback_Binding_Research_Frontier.md`, updated G01-001 in `.ai/NEXT_TASKS.md`, appended the same frontier to `.ai/AI_CONTINUITY.md`, and added the durable GitHub checkpoint rule to `.ai/AI_PROJECT_CONTEXT.md`. No production code, protocol, SQL, DB or config changed. No tests, Actions, build, DB integration or live Client click test was performed.

Next exact work: resolve wrappers `0x1418AE1F0`, `0x141BD2FE8`, `0x1418B94F0` and indirect registration slot `0x141C67950`; follow actual script API calls/control assignment. Do not re-scan the false candidates without new direct evidence.


## 2026-12-24 — G01 command-ID API semantics and GUI button dispatch follow-through

**Base branch HEAD:** `e36090d7024f3b03d6ae4d8535dec4194b87e1ba`  
**Client SHA-256:** `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`

A second disassembly pass corrected the initial script registration table and followed the registered implementations:

- `allocCommandID`: registered from `initGameScript` callsite `0x1418ABDEC` with implementation `0x1418A9CF0` and Boost.Python callable adapter `0x1418AE1F0`.
- `setCommandID`: sole observed registration from `initGUIScript` callsite `0x1418B85D3`, implementation `0x1418B66F0`, adapter `0x1418B94F0`.
- The common import slot `0x141C67950` resolves to Boost.Python `scope_setattr_doc`. `0x1418B6731` is an error path in `setCommandID`, referencing error text `setCommandID(%d, ) : cannot find gui control.`; it is not another registration. `0x141BD2FE8` is a VCRUNTIME `memcmp` thunk.

Function `0x1418A9CF0` searches a command-name tree from manager `0x14022EB10`, returns existing node+0x40 ID, or allocates and inserts a new name/ID using manager counter+0x88 and helper `0x14191F940`. Function `0x1418B66F0` accepts control ID + command-name string, obtains the `CGUIManager` singleton via `0x141702710` (RTTI confirmed from vtable/COL; initializer `0x141702060`), resolves control by ID using tables +0x50/+0x78, checks flag `0x100` at control+0x18, resolves command name in the command-name manager and writes the resolved ID to control+0x54.

The GUI control class identified by the vtable at `0x141F61800` is `CGUIFrameButton`; virtual slot +0x78 is `0x1416D9780`. That method has a command-dispatch fallback at `0x1416D97DD` into `CCommandManager::fireOnCommand` at `0x1419D20B0`. The latter resolves a command ID via its tree at manager+0x58, iterates the associated target-ID vector at node+0x28, resolves targets through `0x14022EB10`, and invokes target vtable slot+0x08. This is a real script-name → GUI-control command assignment → GUI button command-dispatch architecture.

It is not yet proof of EventChannelBtn binding: the exact Lobby ImageButton control ID, call to `setCommandID`, target object identity and link to `CTRLobbyUI::onButtonClick` are still unresolved. `CCommandTarget` and `CTRCommandTarget` are distinct RTTI types; no identity is assumed. No Server production code, opcodes, ACKs, SQL, DB or runtime configuration changed. No Node test, Actions, build, DB test or live Client test was performed.

The corrected frontier report and G01 task/continuity files now carry the correction and exact next addresses. Resume at `0x140132B40` (GUI control creation/ID mapping), `0x1416D9780` (CGUIFrameButton command path), `0x1419D20B0` (target dispatch) and the target-registration writers; do not redo the prior false listener/PC Room/Alchemist candidates.


## 2026-12-24 — G01 CCommandTarget registry and click-listener separation follow-through

**Base branch HEAD:** `ec06e243bc453522f72591d53b27de88692b2597`  
**Client SHA-256:** `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`

Validated constructor/helper disassembly rather than relying on earlier shorthand. `IntTRUserInterface` constructor `0x1413E09B0` calls `CCommandTarget` constructor `0x1419D1C50`. The base assigns a target ID in `this+0x08` and calls `0x1419D2370` with the manager from `0x14022EB10`, pointer to the ID, and `this`. The helper maintains a dynamic pointer vector at manager `+0x40/+0x48/+0x50`, grows it as needed, and writes the target object at `begin + ((id & 0x7fff) * 8)`. Destructor `0x1419D1D00` clears the matching slot and releases ID/refcount state. This establishes CCommandTarget registration for primary `CTRLobbyUI` through the inherited base.

Crucially, that registry dispatches through `CCommandManager::fireOnCommand` to target virtual slot `+0x08`; it does not dispatch to `CTRLobbyUI::onButtonClick` at slot `+0x28`. The primary Lobby vtable `0x141EFB498` has slot+0x08 `0x141028F40` (EXIT command ID0x385) and slot+0x28 `0x141242760` (exact EventChannelBtn name branch). Default `IntTRUserInterface` slot+0x28 `0x14002F620` forwards the click descriptor's first DWORD to target slot+0x08; root overrides +0x28 to implement control-name dispatch. The two mechanisms must not be conflated.

Classified the discovered `0x140031440` direct callsites: `0x1400308AD/E9` are inside `0x1400305D0` called from `0x140030140`; the caller's vtable at `0x141CB5840` has COL `0x14259DAA0` and TypeDescriptor `0x1429209A0` (`Capture::RenderJobCharacterExt`), so this is capture/render notification. `0x14100DD1A–DD89` notify child objects +0x60/+0x68/+0x70/+0x78 after transformed geometry/rect updates; `0x1412DBEC0` is CTRObjectView layout. These discovered callsites do not prove EventChannelBtn click routing.

The primary root constructor chain is `CTRLobbyUI 0x14123B720` → `CTRCommonUIBase 0x141025540` → `IntTRUserInterface 0x1413E09B0` → `CCommandTarget 0x1419D1C50`. `CTRCommonUIBase` initializes the nested object at `this+0x100` via `0x140FC0F20`; its exact class and relationship to user-interface listener registration remain open. No explicit primary-root insertion into the generic listener vector was observed in the inspected IntTRUserInterface constructor.

Updated report §§8–10, G01 NEXT_TASKS, CONTINUITY and this worklog. No Server production code, opcode, ACK, SQL, database data or runtime configuration changed. No tests, Actions, Release build, deployed DB test or live Client click test were run.

Next exact addresses: inspect `0x140FC0F20` and its vtable/RTTI, then identify the writer that inserts the primary `CTRLobbyUI*` (or a forwarding adapter) into the actual slot-+0x28 listener registry. Do not re-open the Capture, geometry, CTRObjectView, PC Room, New Alchemist or Trading Item Rate paths without new direct evidence.


## 2026-12-24 — G01 BottomBar and secondary-interface callback boundary resolved

Base HEAD: `add0df8264564a03f611fc051c3ff935dbe0f535`  
Client SHA-256: `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`

RTTI/CompleteObjectLocator follow-through of `CTRCommonUIBase` constructor's nested `this+0x100` helper confirms `0x140FC0F20` is a `CTRBottomBarDlg` constructor. It installs vtables `0x141EC2F38` (COL `0x142660910`, TypeDescriptor `0x14295ED68`) and `0x141EC2F28` (secondary offset +0x10); its hierarchy is `CTRBottomBarDlg` → `CTRCommandTarget` → `CCommandTarget`, plus `CTRDialogHandler@COMBINATION_SHOP` at nested +0x10. Thus the nested +0x100 object is another target child, not the Lobby root click-listener manager.

Parsed the primary RTTI class-hierarchy descriptor for `CTRLobbyUI`: `CTRLobbyUI`/`CTRCommonUIBase`/`IntTRUserInterface`/`CTRCommandTarget`/`CCommandTarget` at offset0; `IUserInterfaceListener` at +0x10; `IntTRMessengerListener` +0xE8; `CProcessBottomInterface` +0xF0; `IntTRRhaonUserReportListener` +0xF8; `IntTask` +0xD78; `CTRLevelUpInterface` +0xD80; `CGUIButtonEventNotify` +0xDD0; `CTRDialogHandler@COMBINATION_SHOP` +0xDD8. The secondary `CTRCommonUIBase+0x10` vtable `0x141EC9180` (COL offset16) and `IntTRUserInterface+0x10` table `0x141D04018` both have slot+0x28 pointing to no-op `0x140029BC0`; the root's primary slot+0x28 remains `0x141242760` (`onButtonClick`). A valid click route must therefore preserve primary root offset0 or use a proven forwarding adapter.

Updated report §11, G01 NEXT_TASKS and CONTINUITY. No Server production/protocol/SQL/DB/config changes, tests, Actions, builds or live Client tests. Next exact boundary: primary-root/adapter insertion or the post-constructor `CGUIButton+0x208` owner store in root GUI setup `0x14123C0A0–0x14123E3C4`, anchored by lookup helper `0x1416D72A0` and retained pointer `CTRLobbyUI+0xEC8`.


## 2026-12-24 — G01 path resolver, generic control factory and PC Room-only owner stores

Base HEAD: `2bdc0a790f22c1d8a69afa076766a0acd33160c4`  
Client SHA-256: `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`  
Research revision: `9be91d63932e102f3f6e887f44d81dd665279d94`

Inspected the complete `0x1416D72A0–0x1416D724C` path resolver and child lookup helpers, anchored at Lobby root callsite `0x14123CCB1–0x14123CCD4`. The path is `SubLobbyFrame/EventChannelBtn` (literal VA `0x141EFA3C0`); the resolver returns a control pointer and root stores it at `CTRLobbyUI+0xEC8`. Helper `0x1416D6C70` compares child name strings; `0x1416D6D40` and `0x1416D6E10` search alternate integer fields. The helpers inspect tree vectors/flags but do not set `button+0x208`, command ID `+0x54` or register callbacks.

Followed generic control factory `0x140132B40`: it resolves the control ID through CGUIManager (`0x141702710`), calls `CGUIButton` constructor `0x1416D44B0`, installs `CGUIFrameButton` vtable `0x141F61800`, clears auxiliary members `+0x270/+0x278/+0x280/+0x288`, then calls parent-attach helper `0x141703A10`. That helper inserts the child at parent+0x78, writes parent pointer to child+0x80, links the child and invokes child slot+0x40. `CGUIFrameButton` slot+0x40 (`0x1416F32F0`) resolves the actual GUI control by ID from button+0x50, stores auxiliary refs +0x278/+0x280/+0x288, and applies a property via the resolved object vtable+0x180. It does not assign +0x208. Base `CGUIButton` ctor leaves +0x208 null.

Rechecked root-init stores: `0x14123DCE5` assigns `button+0x208 = CTRLobbyUI+0xDD0` for `PcRoomOnBtn` (literal VA `0x141CE41B0`); `0x14123DD5C` makes the same owner assignment for `PcRoomOffBtn` (literal VA `0x141CE41A0`). These are the only explicit +0x208 owner stores observed in the inspected root initializer range and both are PC Room. EventChannelBtn lookup only retains the pointer in `CTRLobbyUI+0xEC8`.

Created report sections §§12–15, added this frontier to NEXT_TASKS/CONTINUITY/WORKLOG. No Server production code, opcode, request/ACK parser, SQL, DB data or runtime config changed; no tests, Actions, build, database integration or live Client click test were performed.

Next exact action: trace click/input event bubbling from a `CGUIFrameButton` through parent pointer +0x80 and parent tree `SubLobbyFrame` to a primary `CTRLobbyUI` callback slot +0x28. Start from child attach `0x141703A10`, generic factory `0x140132B40`, and frame-button auxiliary initializer `0x1416F32F0`; identify the actual parent vtable and event forwarding path. Do not re-open the closed PC Room, New Alchemist, BottomBar, Trading Item Rate, capture/render or layout candidates without a new direct xref.


## 2026-12-24 — G01 click-vs-keyboard boundary correction and next input methods

**Base branch HEAD:** `412b95bf0d98e1c10d58833d4ed3ce2ad98ddc55`  
**Client SHA-256:** `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`  
**Research revision:** `9be91d63932e102f3f6e887f44d81dd665279d94`

A focused follow-through of the proposed parent-bubbling route found that the previously suggested `CGUIButton+0x80` → parent slot `+0x78` path is keyboard input, not the EventChannel click route:

- `CTRLobbyUI` primary vtable slot +0x68 → thunk `0x1401F4690` → `0x1413E0C30`; the implementation compares RDX against `0x1B` (Escape) before its key handling branch.
- `CTRLobbyUI` primary slot +0x78 → `0x141028F70`; it compares RDX with `0x7A` and logs the exact `CTRCommonUIBase::onKeyUp` context string at `0x141EC8760` (line 111).
- `CGUIButton` slot +0x68 (`0x1416D9700`) and +0x78 (`0x1416D9780`) pass their event arguments to the parent at `button+0x80` through the corresponding parent vtable slots when flag `0x20` is set. This does not invoke primary `CTRLobbyUI::onButtonClick` at slot +0x28.
- `CGUIFrameButton` slot +0x28 (`0x1416F3290`) delegates to optional helper `button+0x270` vtable +0x28; without helper it clears the output descriptor. Slot +0x30 (`0x1416F32C0`) similarly delegates to helper +0x30. Base button slot +0x28 `0x1414A81A0` also clears an output string; it is not the click handler.

Additional candidates ruled out by RTTI/caller evidence:

- `0x14036E600` has an actual owner store `[resolvedControl+0x208]=this+0x10` at `0x14036E993–0x14036E997`, but its caller `0x140375A87` belongs to `CTRSelectShopMainPopupDialog` (vtable `0x141CFAC28`, RTTI `.?AVCTRSelectShopMainPopupDialog@@`), not Lobby.
- `0x1400EAD90` installs the `CTRCapsuleMachineV2ItemInfoDlg` primary vtable `0x141CD1240` and nested `CYesNoDialogEx<CSendToItemStorageProcess>` / `CTRCapsuleMachineV2GiftDialog` vtables. Its call to `0x1400EA070` at `0x1400EAD13` is inside that CapsuleMachine item-info dialog construction path; it is not EventChannelBtn binding evidence.

Corrected the frontier's previous next-step instruction so continuation no longer searches keyboard event bubbling as a click route. Next exact addresses: `CGUIFrameButton+0x98` → `0x1416D4EC0` and `CGUIFrameButton+0xE8` → `0x1416F3700`; enumerate their callers and trace the actual mouse/button activation path to primary `CTRLobbyUI::onButtonClick` slot +0x28 or a proven adapter. Do not reuse `setCommandID`/`fireOnCommand` slot+0x08 or root key slots as click proof.

Updated the frontier report §§16–18, active NEXT_TASKS and AI_CONTINUITY. No Server production handler, opcode, ACK, SQL, DB data or runtime config changed. The acceptance script was not executed; no GitHub Actions run, C# Release build, deployed DB check or live Client click test is claimed.


## 2026-12-24 — G01 mouse click dispatch traced; per-button callback list separated from command route

**Base branch HEAD:** `cdc38400863fdf46cc4cc0db8ef4bc2572601ef7`  
**Client SHA-256:** `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`  
**Research revision:** `9be91d63932e102f3f6e887f44d81dd665279d94`  
**Resource:** `gui/lobby/lobby.gui`, blob `e953f3c82345410055149b2c73b13e2387805e8d`.

Static mouse-message disassembly of `0x141702C30` maps `WM_LBUTTONDOWN 0x201→2`, `WM_LBUTTONUP 0x202→3`, `WM_LBUTTONDBLCLK 0x203→4`. This corrects the temporary earlier mapping that assigned left-up to event4. Dispatcher `0x141703280` hit-tests and invokes `CGUIButton` virtual slot+0x48 (`0x1416D4740`). The event3 branch at `0x1416D4B14` validates pressed/hit-test state, invokes the callback list (`0x1416DA030`), sends command ID/control ID to associated `CGUIControl+0x78`, and then invokes optional button owner `+0x208` with code3 if present.

The callback list is separate from the command/owner paths. Its vector is at control/button +0x1E0 with 0x40-byte entries; `0x1416D9F80` appends a binder, and `0x1416DA030` iterates and invokes callback objects at virtual slot+0x10. Name helper `0x1412480A0` resolves a control through `0x1416D6C70` then calls `0x1416D9F80`. In root Lobby methods, confirmed named registrations are only GoBuff/GoEveryDay/GoItemLottery/Close (under `this+0x2E28`) and Yes/SkipBtn/TutorialBtn_01 (under `this+0x2E78`). These do not bind EventChannelBtn.

`CGUIButton+0x80` is the associated `CGUIControl` object from the control manager, not `CTRLobbyUI` or the visual parent. `CGUIControl` RTTI/vtable is `.?AVCGUIControl@@` / `0x141F60B78`; its slot+0x78 method `0x1416D9780` forwards `(commandID,controlID)` to its own parent when flag0x20 is set, otherwise dispatches a non-fallback command to `CCommandManager::fireOnCommand` (`0x1419D20B0`) and target slot+0x08. This does not call root `CTRLobbyUI::onButtonClick` slot+0x28. Special owner `+0x208` is a third independent route; no EventChannelBtn owner assignment has been found.

The concrete EventChannelBtn callback vector contents, command ID, owner, runtime GUI control ID, and route to primary root slot+0x28 remain unresolved. Next: decode numeric control ID in the ImageButton descriptor and trace that exact ID through `CGUIManager` tables +0x50/+0x78; check its runtime +0x1E0 callback vector, +0x54 command value, associated CGUIControl parent chain, and +0x208 owner. Do not use unrelated root child callbacks or `setCommandID`/CCommandManager as proof of `onButtonClick`.

Updated frontier report §§19–21, NEXT_TASKS and AI_CONTINUITY. No Server production code, opcode, ACK, SQL, database, runtime config or Client state changed. The acceptance script was edited but not executed; no Actions, Release build, deployed DB test or live Client click test is claimed.


## 2026-12-24 — Post-commit static guard wording alignment

Readback of `eb41a04` confirmed the report and five-file checkpoint were present. Two newly added guard assertions used prose that did not exactly match the report's proof-boundary table. Updated the guard to check the literal rows `EventChannelBtn registered in that callback vector | Not found / not proven` and `EventChannelBtn visible click → primary CTRLobbyUI::onButtonClick slot +0x28 | Still unproven`. This is a static assertion text fix only; the test was not executed and no production behavior changed.


## 2026-12-24 — G01 EventChannelBtn ControlID allocation and setCommandID follow-through

**Base branch HEAD:** 4ef5a163cc1d0f99776d402c965619eed9c0cbee  
**Client SHA-256:** 9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4  
**Research revision:** 9be91d63932e102f3f6e887f44d81dd665279d94  
**Lobby GUI blob:** e953f3c82345410055149b2c73b13e2387805e8d.

Decoded the EventChannelBtn ImageButton descriptor's first DWORD as 0. Client parser 0x1413E206E hands that DWORD to resolver/factory 0x1416DC600; factory 0x140132B40 branches on zero and allocates a runtime GUI ControlID through the manager generation/free-slot path (generation counter at manager +0x58, helper 0x140132FA0), then creates the CGUIFrameButton and attaches/registers it via 0x141703A10. The numeric runtime ID cannot be obtained from the static resource. The previously suspected 0x14440 is a geometry value, not the ID.

Traced the separate GUI Script command setter: setCommandID implementation 0x1418B66F0, registered from initGUIScript at 0x1418B85D3, resolves a numeric ControlID and writes the command ID to control +0x54 at 0x1418B688D. allocCommandID implementation 0x1418A9CF0 is separately registered from initGameScript at 0x1418ABDEC. No EventChannelBtn-specific call/binding was found in the checked Research tree; this does not exclude omitted installed scripts.

The command route through associated CGUIControl+0x78 → CCommandManager::fireOnCommand invokes CCommandTarget slot +0x08, not primary Lobby onButtonClick slot +0x28. The three event-3 mechanisms remain distinct: per-button vector +0x1E0, associated-control command ID +0x54, and optional owner +0x208. None is identified for the exact EventChannelBtn runtime instance yet.

Files prepared for this checkpoint: Frontier §22, Control Separation cross-reference, active NEXT_TASKS update, AI_CONTINUITY and this worklog entry, plus new evidence-boundary assertions. No production Server/protocol/DB/config change. Acceptance test source is updated but was not executed; no Actions, Windows Release build, deployed DB test or live Client click test is claimed.

**Resume frontier:** obtain the actual runtime EventChannelBtn object/ControlID and inspect its callback-vector count/target, final command ID, parent chain and owner pointer. Static resource inspection cannot resolve the dynamically generated ID. Full evidence: reports/R188607/R188607_EventChannelBtn_Callback_Binding_Research_Frontier.md §22.


## 2026-12-24 — G01 Type47 local Trading Post data and asynchronous request boundary

**Base branch HEAD:** ae77c1eccfd8a3e40707289ed0494000ee8553e6  
**Client SHA-256:** 9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4  
**Research revision:** 9be91d63932e102f3f6e887f44d81dd665279d94  
**Trading Post JSON blob:** 97ddbc43cd8d4e17364da50ae22e2b26a53d8f38  
**Root GUI blob:** 5282d6ebec169a4de6b76452642d3c81837b2216  
**Trading Post GUI blob:** 7e58e632b5cc14783a77c48459552890fa797ebd.

Followed Type47 activation through the local UI initializers: `0x1401708B0` is called before raw2169 Group23 and raw2170 command4 request builders; `0x140170690` is called later in the same activation method. This is not an ACK-triggered page-open flow. The first helper parses the Trading Post TabInfo array from the object stored at Type47 +0x268; three 0x38-byte records are converted to Count1/Count2/Count3 display attempts. Native code skips a missing root control rather than failing the initializer.

The JSON source has three rows: Type101 / ConsumeItem132291 / ConsumeCondition100; Type102 / ConsumeItem0 / ConsumeCondition1700; Type103 / ConsumeItem132307 / ConsumeCondition100. Native record offsets strongly support +0x30=ConsumeCondition and +0x2C=ConsumeItem. The helper's 100 branch reads Client inventory count for the supplied item ID. Its 1700 branch replaces the JSON zero with constant lookup key2 and reads Client NetClientManager +0x96F0. The semantic label/unit and Server source for that manager value remain unknown. Type values 101/102/103 are not semantically assigned by the inspected count caller.

Cross-checked root, Sylinder and TradingPost GUI blobs: Count1–Count3 are not present as printable names, while the root contains MissonCount, ItemCount1 and ItemCount2; Sylinder includes Point; TradingPost has ItemCount and Tab1–Tab3. This is a resource/code mismatch in the checked Research snapshot, but the native caller tolerates missing controls; no claim that it causes the whole Event page to be blank. A separate Mission counter reads Client Mission records where field +0x30 is 2 or 5 and updates MissonCount; status labels remain unknown.

Created the separate configurable-parameter report `R188607_Atelier_TradingPost_Configurable_Parameters.md` and cross-linked Frontier §23, Control Separation, Feature Matrix, NEXT_TASKS and continuity. Acceptance guard extended with source/value/branch/UI boundary assertions. No Server production code, ACK, opcode, SQL, DB or runtime config changed. Test source was updated but not executed; no Actions, Release build, deployed DB or live Client test is claimed.


## 2026-12-24 — G01-001 PC Room owner-route exclusion and selector resource-tree closure

### Client evidence
- Target EXE: trgame_unpacked(1).exe, 50,590,720 bytes, SHA-256 9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4.
- Global CTRLobbyUI initialization is 0x14123B720, for global object 0x142B3DDD0; it calls CTRCommonUIBase at 0x141025540, then installs primary vtable 0x141EFB498 and IUserInterfaceListener secondary vtable 0x141EFAFE8 at +0x10. Primary slot +0x28 is CTRLobbyUI::onButtonClick (0x141242760); the secondary listener slot +0x28 is no-op 0x140029BC0.
- Corrected address label: 0x14123BC10 is the destructor; constructor/initialization is 0x14123B720; deleting destructor wrapper is 0x14123BBD0.
- The root initializer's explicit +0x208 owner assignments in 0x14123C0A0–0x14123E3C4 are limited in the inspected range to PcRoomOnBtn at 0x14123DCE5 and PcRoomOffBtn at 0x14123DD5C, both receiving owner CTRLobbyUI+0xDD0.
- RTTI identifies +0xDD0 as CGUIButtonEventNotify. Its slot-0 implementation 0x141240210 compares the control name at +0x60 against PcRoomOnBtn and PcRoomOffBtn in its event-code 0/1 branches and runs PC Room guide/state logic. It does not dispatch primary CTRLobbyUI::onButtonClick +0x28 and contains no EventChannelBtn name route. Thus this special-owner candidate is excluded for EventChannelBtn; it does not prove EventChannelBtn has no alternate callback/command/owner binding.
- The EventChannelBtn runtime generated ControlID, callback vector +0x1E0, command ID +0x54 and owner +0x208 remain unknown for the actual instance. Do not copy the PC Room owner assignment.

### Research resource audit
- Research main revision 9be91d63932e102f3f6e887f44d81dd665279d94; tree SHA 1fd5cfd9d7b65802fa1bd1f4524e26007809ddb1; complete recursive tree contains 5,560 entries.
- gui/lobby/lobby.gui is the only tracked file beneath gui/lobby/; gui/lobby/LobbyChannelDlgEvent.gui is absent from the checked tree.
- script/content/lobbychanneldlg_init.data blob c4468e7333557ed5f56ec0f571aa36c2a8710f5b contains only NpcMatchMode=0; it is not a selector descriptor list.
- script/eventchannellistinfo.txt blob dc0c791fc8dc394cb2e49cf7dbb3dd3521e8e3c6 contains 2025Atelier,45,47; this is catalogue metadata, not proof of a TypeID47 child descriptor or selected-row callback.
- The separate script/eventchannelrenewal resources identify/select 2023_DimensionTryOut; they must not be used as a substitute for Winter2025 Atelier selector/page resources. Active Atelier assets remain under gui3/2025_atelier and script/eventchannel/winter2025.
- Research snapshot absence does not prove the installed Client package lacks LobbyChannelDlgEvent.gui.

### Current proof boundary and next action
- Static native exact-name branch → dedicated dialog activation remains proven.
- TypeID47 class/factory/dispatcher capability remains proven independently.
- Visible EventChannelBtn ImageButton → primary root callback, actual selector descriptors/TypeID47 row, and row-click → TypeID47 context dispatch remain unproven.
- Obtain the installed Client's actual selector GUI file or runtime descriptor vector. Correlate click/mouse-up with its generated ControlID and the instance's +0x1E0/+0x54/+0x208 state. Do not infer from the PC Room owner route or TypeID47 factory capability.
- Full address/blob/tree proof: reports/R188607/R188607_EventChannelBtn_Callback_Binding_Research_Frontier.md §§24–25; status cross-link: reports/R188607/R188607_Lobby_Event_Control_Separation_Type47.md.

### Change / verification boundary
- Documentation and static-evidence acceptance guard only; no production Server source, opcode map, request/ACK parser, SQL, DB content or runtime configuration changed.
- No Node test execution, GitHub Actions run, Windows Release build, deployed DB check or live Client click test was performed.


## 2026-12-24 — G01-001/002 conditional child selector-root load failure

### Verified Client control flow
- Target EXE remains SHA-256 `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`.
- Child context setup calls root loader `0x141061BC0` from `0x14122E8C2`.
- Root loader calls resolver `0x1413E1CA0` at `0x141061C67`, then writes RAX to child context `+0x10` at `0x141061C6C`. Test at `0x141061CC1–0x141061CC4`: non-null branches to successful setup at `0x141061E4A`; null enters error-construction path beginning `0x141061CCA`.
- Error key literal `ERR_INIT_USER_INTERFACE` is at VA `0x141CE4118`; constructed text is passed to `0x14136D6B0` at `0x141061DE4`.
- Generic message routine `0x14136D6B0` independently resolves `gui\\message.gui` at `0x14136D7A7`; its non-null path locates control `Message` (VA `0x141CB55B0`), constructs `CGUIAnimatorScaleUpFadeIn` (vtable `0x141E7B860`) and passes supplied text to virtual slot +0x30. Treat as a generic animated message UI attempt, not guaranteed modal/visible error.
- Descriptor loader `0x1410620D0`: null child context root `+0x10) is tested at `0x141062115`; branch `0x141062119) goes to common cleanup/return `0x141062987–0x1410629B8), before descriptor iteration at `0x141062170) and factory call `0x1410622D1 → 0x141059330).
- Parent click handler `CTRLobbyUI::onButtonClick` calls child manager mode 2 at `0x14124301A–0x141243026), loads child context at `0x14124302B), checks the context object (not its root) at `0x141243032–0x141243035`, and calls descriptor loader at `0x141243039`. It resumes at `0x14124303E) without checking child root `+0x10), a return status, or a Type47 object.
- Conditional consequence: if the installed Client resolver returns null, the selector descriptor loader returns before TypeID factory, so no TypeID47 dialog is built from that context. The Type47-specific activation requests raw2169 Group23 and raw2170 command4 are therefore not sent by this route. Parent Lobby UI work can continue regardless.
- The null result must not be called file-not-found without runtime/resource evidence; it can represent resolution/load/registration/construction failure. Research tree absence is not proof the installed package lacks the asset.

### Live discriminator and implementation boundary
- Inspect the installed `gui/lobby/LobbyChannelDlgEvent.gui` or capture, on the same click/session, the resolver result, child-context +0x10, `ERR_INIT_USER_INTERFACE`, and whether raw2170 nested command4 is ever emitted.
- No ACK/handler/DB patch is justified for this path while it can fail before a Type47 object is created and before raw requests are sent.
- Full trace: `reports/R188607/R188607_EventChannelBtn_Callback_Binding_Research_Frontier.md` §26; summary: `reports/R188607/R188607_Lobby_Event_Control_Separation_Type47.md`.

### Change / verification boundary
- Static Client disassembly/report/test-source update only. No Server production code, opcode, ACK, SQL, DB or runtime configuration changed.
- Acceptance test source was extended but not executed; no Actions, Windows Release build, DB integration or live Client click test was run.


## 2026-12-24 — G01 selector-resource provenance closure across repositories and mounted files

### GitHub audit
- GET /repos/Vaelith7K/TalesRunner-R188607-Server-Research/commits?path=gui/lobby/LobbyChannelDlgEvent.gui returned 0 commits.
- The same exact-path history query in Vaelith7K/Talesrunner-Thailand-Server-Emulator-2026-R187237 returned 0 commits.
- Research gui/lobby/lobby.gui has one path-history commit: 9be91d63932e102f3f6e887f44d81dd665279d94, 2026-12-20, “Add R188607 root lobby GUI”.
- Accessible owner repositories are active Emulator, Research, and legacy TRTH_SERVER_2021. Global file search for LobbyChannelDlgEvent returned 0 hits. In the legacy repository, searches for LobbyChannelDlgEvent, EventChannelBtn, and LobbyChannelDlg returned 0 hits; its recursive main tree has 3,119 entries and no path containing LobbyChannel/EventChannel.
- Do not use the legacy 2021 repository as evidence that the installed R188607 GUI asset is present or as a resource substitution.

### Mounted workspace audit
- /mnt/data/r188607 contains the unpacked Client executable and GameLauncher.zip; no LobbyChannelDlgEvent.gui, Client resource archive, or installed Client data package was mounted.
- GameLauncher.zip has 78 entries, 52,727,389 uncompressed bytes, including Launcher source/build output and qqq.mp4; no .gui, .trz, .pak, or game Game.exe asset.
- GameLauncher/server/checkv/version.json only has a placeholder Game.exe record with REPLACE_WITH_REAL_MD5 and size 0. It cannot supply the real game or resource package.

### Frontier / next requirement
- These checks prove the asset is unavailable in the accessible repositories and mounted inputs, not that the user's installed Client lacks it or that an external patch/CDN package does not supply it.
- The remaining concrete discriminator is the installed R188607 resource package containing gui/lobby/LobbyChannelDlgEvent.gui, or same-click runtime capture of resolver 0x1413E1CA0, child root +0x10, and ERR_INIT_USER_INTERFACE.
- Do not make a synthetic replacement or reuse 2021 GUI resources without target-Client evidence; do not patch Server ACKs for a branch that can terminate before Type47 construction/request submission.
- Full record: reports/R188607/R188607_EventChannelBtn_Callback_Binding_Research_Frontier.md §27.

### Change / verification boundary
- Documentation and acceptance-guard source only. No production Server code, mapping, ACK, SQL, DB or runtime configuration changed.
- No automated test, Actions run, Windows build, deployed DB test, or live Client test was performed.


## 2026-12-24 — G01 selector child preload timing and resource-resolver failure taxonomy

### Corrected native chronology
- Main Lobby constructor/root initializer: CTRLobbyUI 0x14123C0A0.
- Main Lobby root control ChannelModeDlgBase is looked up through 0x1416D7810 at 0x14123CA1F. Null result branches around 0x14123CA33 and skips the child manager. Non-null result uses frame geometry and invokes 0x14122E690 at 0x14123CA60 for CTRLobbyUI+0x2C70.
- Child manager creates child context at manager +0x10, then calls root loader 0x141061BC0 at 0x14122E8C2. That loader resolves gui\\lobby\\LobbyChannelDlgEvent.gui through 0x1413E1CA0 at 0x141061C67 and stores RAX into child +0x10 at 0x141061C6C.
- EventChannelBtn branch later calls 0x14122EA70 with mode 2; this shows the cached child root via virtual slot +0x8 and does not call the initial root loader again. It then invokes 0x1410620D0 for descriptors; if cached child +0x10 is null, the loader returns before descriptor iteration/factory.
- Research main 9be91d63932e102f3f6e887f44d81dd665279d94, lobby.gui blob e953f3c82345410055149b2c73b13e2387805e8d, contains ChannelModeDlgBase (byte offset 0xACA) and separately ChannelBonusBase (offset 0xB7A). The latter is not the child-manager preload gate; selector-internal ChannelBonusBase setup is post-root/optional.
### Resolver failure categories
- Resolver 0x1413E1CA0 calls 0x1416EBC10 at 0x1413E1D27; provider initialization uses 0x1416EBB30 and generic file-provider 0x140068C50; descriptor validation uses 0x1416EBE70.
- The inspected TRGUIDescFile RTTI check (type descriptor 0x141F612A0) can produce "Unknown file type." (0x141D8C238). Version DWORD at descriptor +0x15C greater than 6 produces "File version is Newer than loader." (0x141F61310).
- Other resolver null branches include null expected descriptor pointer ("CTRUserInterface::loadGUI failed! %s", 0x141F1B0A8) and non-Dialog resolved object ("not a dialog.", 0x141F1B0E0). Provider/open-read false is broader than path-not-found. No exact "file missing" conclusion is supported without runtime provider/index evidence.
### Change and verification boundary
- Updated Frontier §28, Native Trace §14, Control Separation, NEXT_TASKS, Continuity and its static acceptance guard.
- No Server production code, opcode/ACK, SQL/DB, runtime configuration, Client binary/resource or test data changed. No Node execution, Actions, Release build, deployed DB or live Client test was performed.


## 2026-12-24 — G01 TypeID47 descriptor preflight and useCompetitionEvent predicate

### Descriptor loader 0x1410620D0
- Child root +0x10 and custom context +0x18 must both be non-null before descriptor iteration.
- Descriptor vector is custom context +0x40/+0x48; record stride 0x28.
- Control name at record +0x08 is resolved through 0x1416D6E10 against the child GUI root. A null control skips only that record (0x1410621CD → 0x1410623B1).
- Child context +0x28 is compared against 4; >=4 skips the record factory path.
- Record first DWORD (TypeID) is passed in EDX at 0x1410621E3 to pre-factory validator 0x141058C50. AL=0 skips record. AL=1 continues layout work, then factory 0x141059330; association is inserted through 0x141063960 at 0x14106235F.
### TypeID47-specific key
- TypeID47 (0x2F) takes validator branch 0x141059022 and constructs exact key useCompetitionEvent from VA 0x141CD8B38.
- Object returned from 0x14003B050 has a searched tree at +0x93C8. The associated value path invokes an indirect routine through slot 0x141C67320; EAX is copied to EBX.
- TypeID47's final branch compares EBX == 0x22 at 0x141059287, sets AL and returns at 0x1410592DA. Do not confuse it with the literal TRUE comparison used on another TypeID path. The raw stored value, configuration provider, indirect accessor semantics and 0x22 meaning remain unknown.
- If AL=0, the TypeID47 descriptor is skipped before factory even when the GUI root is non-null. A true validator still does not bypass factory 0x141059330 checks: TypeID range, registry +0x08 count <4, registry +0x68 non-null, duplicate-TypeID state, and constructor object pointer. TypeID47 maps to 0x14105ACA0 → 0x14016BB50.
### Provenance / source search / boundary
- Code searches for useCompetitionEvent: 0 hits in Research, active Emulator and legacy TRTH_SERVER_2021 repos. This is not evidence that the installed Client has no external/runtime configuration provider.
- Detailed separate parameter record: reports/R188607/R188607_Lobby_Channel_Selector_Configurable_Parameters.md §9.
- Updated Frontier §29, Native Trace §15, Control Separation, NEXT_TASKS, Continuity and static acceptance guard.
- No runtime setting value, installed resource package, Server/SQL change, Node execution, Actions, Windows build, DB validation or live Client result was obtained/performed.


## 2026-12-24 — G01 TypeID47 setting predicate: import/TLS ownership resolved

- PE import parsing resolves the call at 0x1410591A5 / IAT VA 0x141C67320 to CRT atoi from api-ms-win-crt-convert-l1-1-0.dll (FirstThunk RVA 0x1C672D0, symbol index 10).
- The matching useCompetitionEvent value is a string pointer passed in RCX; atoi returns EAX, copied to EBX. TypeID47 preflight requires atoi(value_string) == 0x22 (34 decimal) at 0x141059287. It is not a raw TRUE comparison or raw text comparison to "0x22".
- The object accessor 0x14003B050 uses GS:0x58 TLS vector index 0x2C and returns a per-thread object. First-use path allocates 0xADA0 bytes, calls constructor 0x1406C4AC0 and registers thread-local destruction. The settings tree is at this per-thread object +0x93C8, not a process-global singleton.
- Unknown: exact string bytes, source/provider populating the TLS tree, class identity and business meaning of accepted integer 34. Do not prescribe a setting edit or change Server code based on the comparator.
- Exact capture: record EDX=0x2F at 0x1410621E3; tree entry/value; RCX string and EAX at 0x1410591A5; AL at 0x1410592DA; then factory registry and constructor result.
- Updated Selector Configurable Parameters §9, Frontier §29, Native Trace §§15–16, Control Separation, NEXT_TASKS, Continuity and acceptance guard.
- Verification: static PE import/TLS/disassembly plus GitHub readback. No Node execution, Actions, Windows build, installed Client package, DB or live Client test.


## 2026-12-24 — Superseding correction: useCompetitionEvent map is CNetClientManager static storage

The preceding import/TLS ownership entry incorrectly described the returned object as per-thread. Re-checking the actual getter and RTTI corrects that:
- 0x14003B050 returns function-local static storage 0x142A9C6E0; 0x142A9C6D0 is the MSVC static-local guard.
- The returned object's vtable is 0x141D78038; its CompleteObjectLocator is 0x1425D3D60; TypeDescriptor 0x14293CE20 resolves to exact RTTI .?AVCNetClientManager@@.
- Getter instructions read GS:0x58 and TLS +0x2C only to compare/update the calling thread's static-initialization epoch via guard helpers 0x141BCDFD8 / 0x141BCDF6C. They do not allocate a per-thread object.
- On first initialization, static storage 0x142A9C6E0 is zeroed for 0xADA0 bytes, constructor 0x1406C4AC0 runs, static destructor callback is registered, and the guard is completed.
- The settings tree at CNetClientManager+0x93C8 is initialized/handled by the manager constructor path. It is the shared map searched by TypeID47.
- The value still passes through imported CRT atoi (IAT 0x141C67320, callsite 0x1410591A5) and must parse to 34 decimal (0x22). That part of the previous finding remains correct.
- Independent readers: another useCompetitionEvent read at 0x140160F43 and ATTENDANCE_TEST_MODE read at 0x1400C35A0 use the same manager member +0x93C8; both call the same atoi import.
- Unknown remains the code/resource/packet path that populates the manager map and the live raw string. No config edit or Server change is justified.

Updated authoritative docs: Selector Configurable Parameters §9, Frontier §29, Native Trace §§15–16, Control Separation, NEXT_TASKS and Continuity. No Node execution, Actions, build, DB or live Client test was performed.


## 2026-12-24 — G01 ServerSetting raw193 producer→TypeID47 preflight consumer closure

- R188607 raw193/logical1200 is eServer_GET_SERVERSETTING_INFO_ACK; raw1201/logical2021 is eServer_GET_SERVERSETTING_INFO_CHANGED_ACK.
- Client raw193 handler 0x1406CBC90 resets CNetClientManager+0x93C0 via 0x140180FA0, reads a 4-byte count with 0x1406BC2C0, reads two strings per row through 0x1406BC330 (2-byte length via r8d=2 / movzwl), inserts through 0x1403D7E30 / 0x140180610, sets +0x93D0=1 and calls callback vtable +0x2B0. This is the map whose internal tree +0x93C8 is read by TypeID47 preflight.
- ServerSettingHolder reads fdKey/fdValue/fdOnlyServerSetting; BuildClientSettingPacket filters OnlyServerSetting=false and writes logical1200 + Int32 count + two UInt16-length/TRAnsi strings per row. LoginTrafficManager sends this before LoginUserInfo and SendAlreadyJoinedAtLogin.
- LoadServerSettingInfo does not seed useCompetitionEvent. It seeds separate competitionEventOn with OnlyServerSetting=true; that key is excluded from the Client list. LoadDBInfo has a useCompetitionEvent case for ServerSettings but does not make the row wire-visible.
- Conditional consequence: absent DB row or fdOnlyServerSetting=true omits the key; raw193 clears the Client map; lookup defaults "0"; atoi !=34; TypeID47 record is rejected before factory. Actual DB row/value is unobserved.
- Client raw1201 parser 0x1406CC02E reads Int32 count, Int32 operation, then strings with the same UInt16-length helper. Operation 1 uses 0x140518070 and 0x14002B0D0 to resolve/create key and assign value. Operations 2/3 share the alternate branch; business labels/effect distinction remain unassigned.
- Server ServerSettingChange writes count=1, operation=1, and WriteAnsiFixed_intSize strings. That method name is misleading: implementation uses a short byte count and TRAnsi encoding, same as WriteBIG5Fixed_shortSize. Fields match Client widths; no serializer correction made.
- Source blobs: ServerSettingHolder 8eac19a16e38e6f8958f842eaa03ddb4886b4706; ServerSettingChange 918cfea2e29b5fd3f31d06d517d9791aef0863c7; PacketWriter 3d574030f8d9cd2caa92736ff3ee5127fc0e561c; LoginTrafficManager 807b1cb65238e99c5518e4150ed73f77210539fb; R188607 mapping 72baf3793eeb60ab2081f0cf73f8970483d88a76.
- Updated Selector Parameters §10, Frontier §30, Native Trace §17, Control Separation, NEXT_TASKS, Continuity and static acceptance guard.
- No Server source, serializer, opcode mapping, SQL/DB, config row, Client binary/resource changed. No deployed DB query, Node test, Actions, Release build or live Client validation was performed.


## 2026-12-25 — G01: cached setting lifecycle + R188607 per-login diagnostic

### Proven source lifecycle
- AgentServer Form1.Init calls ServerSettingHolder.LoadServerSettingInfo() at source line 507 before LoginTrafficManager.Init() at line 513.
- LoadServerSettingInfo() reads DB rows, applies explicit runtime upserts, builds the Client-visible list and stores its serialized bytes in DBInit.GameServerSetting.
- LoginTrafficManager.LoginProcess sends that cached byte array at line 133; it does not query DB for each login.
- ServerSettingManager.EditSetting() executes an UPDATE and refreshes only the WinForms grid. It does not call ServerSettingHolder.LoadServerSettingInfo(), rebuild the packet or send a changed ACK from this button path. Its local result variable remains zero and is not assigned from the affected-row outcome, so its Success alert is not proof of DB/runtime visibility.
- Operational consequence: DB edits after AgentServer startup do not update the current process's cached raw193 payload; restart AgentServer after changing/creating the row or changing fdOnlyServerSetting.

### Read-only R188607 diagnostic added
In LoginTrafficManager.LoginProcess, inside the existing R188607-only traceR188607Type47 guard and immediately before sending the settings packet, emit TraceR188607Type47ServerSetting with:
- profile, connection ID and session;
- row state Missing / ServerOnly / ClientVisible;
- exact loaded useCompetitionEvent string and fdOnlyServerSetting;
- count of settings marked Client-visible;
- logical opcode 1200 / expected R188607 raw wire 193;
- cached DBInit.GameServerSetting byte length.

The log reports the in-memory snapshot that built the cached packet. It is not a live DB query and not proof of Client frame receipt. No guessed setting value is inserted.

### DB evidence boundary
- Repository database/reference-dumps/README.md explicitly records the supplied main DB as LFS pointer only: SHA 0777dd38e1bfa7884d05abf82eb3d3a7f5f82439f265d2390d94b5e1d0a08076, declared size 175,143,181 bytes.
- database/reference-dumps/20260923_tr_game_db_log_utf8mb4.sql contains only eight log schema tables with no rows, not the tr_game_db.tblserversettinginfo data.
- The user Library tr_game_db_utf8mb4.sql is also only the 134-byte LFS pointer (same OID/size); no main DB SQL payload or live DB connector was available.
- Therefore the actual useCompetitionEvent row/value remains unknown.

### Verification / change boundary
- Static source comparison and GitHub readback only. No SQL query, DDL/DML, schema/migration, Client wire layout, opcode map, config row or setting value changed.
- Only production-code change is a read-only log under R188607 guard. No Node acceptance execution, Actions run, Windows build, DB test or live Client login was performed.


## 2026-12-25 — G01-001 raw193 producer/consumer regression guard

### Revalidation and source provenance
- Active branch at the start of this milestone: `work/r187237-room-inner-opcode-compat`, HEAD `2fee0cec5c4ec982d0a4c2a2c5f4d2d6f519c18d`.
- `Form1.cs` blob `3a3b99bdb2556d8a6bec578b6071d1ae4f9d1566`: `ServerSettingHolder.LoadServerSettingInfo()` runs at line 507 before `LoginTrafficManager.Init()` at line 513.
- `ServerSettingHolder.cs` blob `8eac19a16e38e6f8958f842eaa03ddb4886b4706`: reads `fdKey`, `fdValue`, `fdOnlyServerSetting`; raw193 includes only rows where `OnlyServerSetting=false`; the packet carries Int32 count and two UInt16-length TRAnsi strings per row. It seeds the separate `competitionEventOn` key as Server-only, but does not seed `useCompetitionEvent`. `LoadDBInfo` mapping `ServerSettings.useCompetitionEvent` is a distinct Server-side read and does not override the raw193 visibility filter.
- `LoginTrafficManager.cs` current blob `40a604d97c117baee5d691c09f748c30207ebbc5`: the R188607-only `TraceR188607Type47ServerSetting` logs key state/value/visibility, session identity, visible-setting count, logical1200/raw193 and cached packet bytes immediately before sending the startup snapshot.

### Changes made
- Extended `tools/tests/r188607_type47_gate_source_order_acceptance.js` to protect the startup load order, DB source fields, raw193 filter/serialization, distinct config-key ownership, no-guess default rule, and profile/session-correlated diagnostic ordering.
- Added source-revision/test-boundary note to `reports/R188607/R188607_Lobby_Channel_Selector_Configurable_Parameters.md` §10.9.
- Updated `.ai/NEXT_TASKS.md` and `.ai/AI_CONTINUITY.md` with the guard and the remaining runtime correlation frontier.
- No production code, SQL/DB row, config value, wire layout, ACK, opcode map or other profile behavior changed.

### Verification
- GitHub reads and Blob SHA provenance were checked. The Node test was **not executed**. The manual GitHub Actions workflow was not dispatched and no workflow run/status check was found for the inspected HEAD. No Windows build, database query, Client frame capture or live Client test was run.

### Next frontier
- G01-001 still requires a same-session Server snapshot → raw193 transmitted pair → Client settings map +0x93D0/+0x93C8 → TypeID47 atoi/predicate → factory correlation, alongside effective PartyType writer and raw2170 command4.
- The checked Research tree still lacks `gui/lobby/LobbyChannelDlgEvent.gui`; acquire the installed R188607 asset or capture resolver `0x1413E1CA0` / child context `+0x10` during Lobby initialization and correlate an actual EventChannelBtn click. Do not infer a missing-file cause from a null result alone.

## 2026-12-25 — G01 Type47 root/feature ACK boundary and regression execution

### Source readback provenance
- Starting branch HEAD: 5d169a195ee221611e19c0165fc4b1263da32cbf; branch work/r187237-room-inner-opcode-compat.
- ClientConnection.cs blob e348371a0fa3e1b5304a5346394a99497834685f: R188607 dispatch order is Group23 read → Group21 refresh → inner6 individual-reward capture → generic logical switch; raw2170 and raw2184 are separately intercepted before logical dispatch.
- MyAtelierGroup23R188607Handle.cs blob 282b2617bc79d95c17c0c84ad93e56c379be02ad: exact raw2169/inner2/Group23/flag0 12-byte signature, R188607 profile guard, Group23→CollectionType187, COUNT(DISTINCT fdID), ownership join and ACK inner5/status0/value; invalid user/DB failure withholds ACK.
- AtelierCategoryGroup21R188607Handle.cs blob af425191ab522c1ac5748d5b38faff974915ecb6: Group21→CollectionType175 is an isolated route.
- TRAuctionR188607Handle.cs blob be721b3826792e2068a91d598cd6401013cbe009, PointGatheringR188607Handle.cs blob 4b12dab6105e045f424ddf63e0dd7177ea066843 and EventChannelRenewalR188607Handle.cs blob cb33a24b109ba225f143930a8bbcf0c91ffefb0f retain capture-only response boundaries.
- Feature Matrix pre-correction blob 8617124361dd160e1f918806520398e460d55c88 described the old generic LobbyHandle route and was stale; it was corrected.

### Interpretation
- Type47 activation method 0x14016CCC0 performs local Type47/Trading Post/Mission setup and submits raw2169 Group23 and raw2170 command4 after its local gates. No inspected callsite waits for either response before continuing root-owned setup. ACK5 for Group23 is only a scalar CollectionType187 count; TR Auction ACK5 supplies Auction state/time. raw2184 command0 belongs to child Mission/Lottery. None is evidenced as the parent Event page's render-triggering ACK.
- Type47 activation and ArtDrawing share identical raw2169 Group23 bytes and cannot be distinguished by the Server from this request alone; both correctly use the same R188607 Group23 handler.
- The missing visible selector/control/resource/runtime handoff remains the unresolved parent-entry boundary; do not fabricate a feature ACK to compensate.

### Changes in this milestone
- Corrected Feature Matrix Group23 receive-route description and added parent-vs-feature ACK boundary.
- Added the same boundary to Lobby Event Control Separation report.
- Strengthened r188607_itemcollection_group23_type187_acceptance.js to assert exact Group23/Group21/inner6 dispatch isolation and reject stale generic-route wording.
- Updated NEXT_TASKS and AI_CONTINUITY.
- No production C#, opcode map, generic ACK, SQL/DB row or runtime config changed.

### Verification
- Exact static test bodies executed in V8 with an in-memory fs/path shim backed by GitHub-read source files: Type47 gate/ServerSetting, Group23→187, TR Auction raw2170, PointGathering raw2184 and EventChannelRenewal capture tests all PASS.
- This is not a Node CLI run or GitHub Actions workflow run. No Windows build, SQL query, live database or live R188607 Client test was performed.
## 2026-12-25 — G01 final acceptance pass at branch snapshot 4549815dabc9d6d9b956a5aa4106a6edabe9c70c

### Static acceptance scripts executed
1. `tools/tests/r188607_type47_gate_source_order_acceptance.js` — **PASS**.
2. `tools/tests/r188607_itemcollection_group23_type187_acceptance.js` — **PASS**.
3. `tools/tests/r188607_tr_auction_raw_dispatch_acceptance.js` — **PASS**.
4. `tools/tests/r188607_pointgathering_raw_dispatch_acceptance.js` — **PASS**.
5. `tools/tests/r188607_event_channel_capture_acceptance.js` — **PASS**.
6. `tools/tests/r188607_myatelier_itemcollection_reward_capture_acceptance.js` — **PASS**.
7. `tools/tests/r188607_tr_auction_server_clock_domain_acceptance.js` — **PASS**.
8. `tools/tests/r188607_eventchannelbtn_selector_evidence_acceptance.js` — **PASS**.

Every exact JavaScript test body was executed in the functions V8 runtime with an in-memory `fs/path` shim supplied only from files fetched from the GitHub branch at the same HEAD. This is an actual execution of the source assertions, but not a Node CLI process or GitHub Actions run. The script set checks:
- Type47 PartyType/ServerSetting producer-to-consumer source order and the R188607-only pre-raw193 snapshot diagnostic.
- raw2169 Group23→CollectionType187, Group21→CollectionType175 and inner6 reward capture as distinct receive paths.
- raw2170 TR Auction command dispatch, response capture-only boundary and server UTC Unix-millisecond time basis.
- raw2184 PointGathering capture-only routing and all seven legacy EventChannelRenewal request captures.
- EventChannelBtn native child dialog/selector resource proof boundary, TypeID47 map ownership, PartyType/TeamIndex distinction and unresolved visible click/row callback.

### Verification limitations
- No Node CLI run; no GitHub Actions workflow dispatch/run or combined status checks; no Windows Release/Debug C# build.
- No deployed DB query or packet row/value capture; no live R188607 Client login, Lobby click, Event page render or feature action was performed.
- Research Repository main was rechecked at `9be91d63932e102f3f6e887f44d81dd665279d94` (2026-12-20). Its complete recursive tree has 5,560 entries; the `2025_atelier/lobby` asset family exists, but `LobbyChannelDlgEvent.gui` is not present in this Research snapshot. This does not prove the asset is absent from the installed Client.

### Current blocker and next discriminator
- The static native path proves EventChannelBtn name-dispatch shows the preloaded child dialog; it does not prove visible ImageButton registration or selector-row callback → TypeID47. The child root preload/resolver must be observed during Lobby initialization (ChannelModeDlgBase → resolver `0x1413E1CA0`, child context +0x10), not first assumed to occur at the later click.
- Correlate the same session's Server raw193 snapshot, Client receive/map-complete +0x93D0, useCompetitionEvent lookup/atoi 34 result, effective PartyType 148/149, TypeID47 factory registration, and subsequent raw2169/raw2170 requests. The deployed DB row/value is unknown; do not seed/guess it.
- No production C#, opcode map, generic ACK, DB row, runtime configuration, or non-G01 group was changed in this milestone. Group23 documentation was corrected to match the already-present dedicated handler; Group23/Group21/inner6 tests now assert route separation.

## 2026-12-25 — Lobby root GUI resource/path identity cross-check

### Resource readback
- Research repo: `Vaelith7K/TalesRunner-R188607-Server-Research`.
- Research main: `9be91d63932e102f3f6e887f44d81dd665279d94`.
- `gui/lobby/lobby.gui` blob: `e953f3c82345410055149b2c73b13e2387805e8d`; Git tree size and decoded byte length: 97,865.
- Base64 response was whitespace-stripped before decoding; full decoded bytes were scanned for both ASCII and UTF-16LE names.
- `EventChannelBtn`: two ImageButton records at offsets 2363 and 51103; both use standard `1024_lobby_tab.png` visual-state files. Offset 61477 is the substring inside filename `1024_EventChannelBtn02.png`, not a third control.
- `ChannelModeDlgBase` and `ChannelBonusBase` are separate Frame records at name-string offsets 2717 and 2890 respectively.
- `GoToPark_169`: two other ImageButton records at 49733 and 97217, with their own Park artwork `..\\park\\2025_prewinter\\2025_prewinter_btn01.png`. They are not EventChannelBtn.
- `NewImg2025_Atelier` at 97754 is an Image record, not an action/command record. Separate Atelier base artwork path fields are visual properties only.
- No `SubLobbyFrame`, `SubLobby`, or full `SubLobbyFrame/EventChannelBtn` literal was present in ASCII or UTF-16LE anywhere in the checked blob.

### Interpretation and boundary
Native initialization still builds `SubLobbyFrame/EventChannelBtn` and calls tree/path resolver `0x1416D72A0` at `0x14123CCB1`, storing the returned pointer at `CTRLobbyUI+0xEC8`. The documented resolver splits the path and walks the existing GUI child tree. The checked resource therefore does not by itself explain the first component. This does not prove null: the RCX root may be a different/dynamically assembled tree, or installed resources may differ from the Research snapshot. Do not declare the button unbound or patch Server behavior from this discrepancy.

The next discriminator is the actual RCX/root identity, RTTI and owner at the callsite, followed by the lookup result for `SubLobbyFrame`, the subsequent `EventChannelBtn` lookup, final RAX and the +0xEC8 store. Separately observe ChannelModeDlgBase and the `0x1413E1CA0` resolver for `LobbyChannelDlgEvent.gui`. No production C#, opcode, ACK, DB, config or non-G01 behavior changed.

## 2026-12-25 — G01 SubLobbyFrame root-identity frontier / complete static acceptance

### New Research resource evidence
- Source: Research repository `Vaelith7K/TalesRunner-R188607-Server-Research`, main `9be91d63932e102f3f6e887f44d81dd665279d94`.
- File: `gui/lobby/lobby.gui`, blob `e953f3c82345410055149b2c73b13e2387805e8d`; complete recursive tree file size 97,865 bytes; whitespace-stripped base64 decode independently produced 97,865 bytes.
- Full decoded byte scan (ASCII + UTF-16LE): `EventChannelBtn` ImageButton records at offsets 2363 and 51103; filename substring `1024_EventChannelBtn02.png` at 61477; `ChannelModeDlgBase` Frame at 2717; `ChannelBonusBase` Frame at 2890; `GoToPark_169` ImageButton records at 49733 and 97217; `NewImg2025_Atelier` Image record at 97754. No `SubLobbyFrame` / `SubLobby` or full path literal found.
- Native root init still invokes `0x1416D72A0` with `SubLobbyFrame/EventChannelBtn` at `0x14123CCB1` and stores the result at `CTRLobbyUI+0xEC8`. Since this helper walks the existing GUI child tree, the missing first component from the checked resource requires the actual RCX root identity and child-walk results. It does not prove null, asset absence, or a missing visible button. Keep it separate from child resource resolver `0x1413E1CA0`.
- Added Frontier §32, Native Trace §19 and Control Separation root-path addendum; updated NEXT_TASKS / Continuity. Corrected the Frontier §28.1 byte count to 97,865 and fixed minor punctuation in the new addenda.

### Regression acceptance
1. `tools/tests/r188607_type47_gate_source_order_acceptance.js` — **PASS**.
2. `tools/tests/r188607_itemcollection_group23_type187_acceptance.js` — **PASS**.
3. `tools/tests/r188607_tr_auction_raw_dispatch_acceptance.js` — **PASS**.
4. `tools/tests/r188607_pointgathering_raw_dispatch_acceptance.js` — **PASS**.
5. `tools/tests/r188607_event_channel_capture_acceptance.js` — **PASS**.
6. `tools/tests/r188607_myatelier_itemcollection_reward_capture_acceptance.js` — **PASS**.
7. `tools/tests/r188607_tr_auction_server_clock_domain_acceptance.js` — **PASS**.
8. `tools/tests/r188607_eventchannelbtn_selector_evidence_acceptance.js` — **PASS**.

All eight exact JS bodies were run in functions V8 with an in-memory fs/path shim populated from source files fetched from the same GitHub branch HEAD `f039f2a189817f5f2de44c7229f41972a8f998dd`. This is not a Node CLI process, not Actions, not a C# build and not a DB or live Client test. The selector acceptance guard now checks actual report table rows/byte offsets and the distinction between tree/path resolver and child resource loader.

### Change boundary / next step
No production C#, opcode, ACK body, SQL/DB row, config or non-G01 group changed. Next evidence point: actual RCX object/RTTI passed into `0x1416D72A0`, result of the `SubLobbyFrame` lookup, then the nested `EventChannelBtn` lookup, final RAX and write to `CTRLobbyUI+0xEC8`. Capture separately the ChannelModeDlgBase preload and child-dialog resolver `0x1413E1CA0`. Do not infer null or patch Server ACKs from a missing static name.
## 2026-12-26 — R188607 Main_Frame root identity closure and resource provenance

### Exact executable disassembly
- Re-materialized Library file trgame_unpacked(1).exe to /mnt/data/r188607/trgame_unpacked(1).exe; size 50,590,720 bytes; SHA-256 9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4.
- CTRLobbyUI constructor at 0x14123C0A0 copies incoming RCX/this into RSI at 0x14123C0D7.
- Main_Frame root load: literal VA 0x141CE4130 decodes to gui\FrameBase\Main_Frame.gui; resolver call 0x1413E1CA0 at 0x14123C23F; result store [RSI+0x18] at 0x14123C244.
- Lobby GUI root load: literal VA 0x141EFA218 decodes to gui\lobby\lobby.gui; resolver call at 0x14123C4F0; result store [RSI+0xF90] at 0x14123C4F8.
- LobbyDlgBase and ChannelModeDlgBase are looked up through the Lobby GUI root; ChannelModeDlgBase feeds the child-manager setup/preload path.
- EventChannelBtn lookup reloads RBX=[RSI+0x18] at 0x14123CC8F, passes Main_Frame root to 0x1416D72A0 at 0x14123CCCF with path SubLobbyFrame/EventChannelBtn, then stores RAX at [RSI+0xEC8] at 0x14123CCD4. CooperationRoomBtn/GuildChannelBtn use the same Main_Frame root.
- This supersedes the prior §32 open root-identity question: no SubLobbyFrame string in lobby.gui is expected because it is not the root supplied to the path resolver.

### Missing resource/package cross-check
- Research main 9be91d63932e102f3f6e887f44d81dd665279d94, 5,560 entries: no gui/FrameBase/Main_Frame.gui.
- Exact path history for that file: zero commits in Research and zero in active Emulator.
- Library inventory: 376 entries across two pages; no Main_Frame.gui / GUI resource files.
- Mounted workspace: only trgame_unpacked(1).exe and GameLauncher.zip.
- GameLauncher.zip has 78 entries; it is a WPF launcher source/build bundle, not the Client resource archive; no Main_Frame.gui or Game.exe is present.

### Current boundary
Root identity is closed by static disassembly. The serialized SubLobbyFrame tree and first-component result remain unavailable without Main_Frame.gui or installed-client runtime capture. No production Server C#, mapping, ACK, SQL, DB, PartyType or config changed. Next: obtain Main_Frame.gui or capture its runtime child lookup; then inspect EventChannelBtn instance/callback edge. This remains G01.
## 2026-12-26 — Main_Frame root provenance / eight-test G01 regression pass

### Source and resource boundary
- Executable inspected: Library `trgame_unpacked(1).exe`, 50,590,720 bytes, SHA-256 `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`.
- `CTRLobbyUI` constructor `0x14123C0A0`: Main_Frame path literal `0x141CE4130`, resolver call `0x14123C23F`, root stored `[RSI+0x18]` at `0x14123C244`; separate Lobby path literal `0x141EFA218`, resolver call `0x14123C4F0`, root stored `[RSI+0xF90]` at `0x14123C4F8`.
- EventChannelBtn path lookup uses `[RSI+0x18]` at `0x14123CCCF`, storing returned pointer at `CTRLobbyUI+0xEC8` at `0x14123CCD4`. ChannelModeDlgBase uses Lobby root `[RSI+0xF90]` and preloads LobbyChannelDlgEvent.gui.
- Research main `9be91d63932e102f3f6e887f44d81dd665279d94` lacks `gui/FrameBase/Main_Frame.gui`; exact path history is empty in Research and Emulator. Accessible Library inventory has 376 entries without GUI resources. Mounted `/mnt/data/r188607` has only the EXE and GameLauncher.zip; the zip has 78 launcher-project entries and no game resource package. This does not prove installed Client asset absence.
- Full report: `R188607_EventChannelBtn_Callback_Binding_Research_Frontier.md` §33; Native NameDispatch Trace §20. §32 and Native Trace §19 are historical resource scans, superseded by the root provenance closure.

### Eight-test acceptance at branch source snapshot `e2c112c4db0c4cb80b78c07c39fe54fccda38fa7`
1. `tools/tests/r188607_type47_gate_source_order_acceptance.js` — **PASS**.
2. `tools/tests/r188607_itemcollection_group23_type187_acceptance.js` — **PASS**.
3. `tools/tests/r188607_tr_auction_raw_dispatch_acceptance.js` — **PASS**.
4. `tools/tests/r188607_pointgathering_raw_dispatch_acceptance.js` — **PASS**.
5. `tools/tests/r188607_event_channel_capture_acceptance.js` — **PASS**.
6. `tools/tests/r188607_myatelier_itemcollection_reward_capture_acceptance.js` — **PASS**.
7. `tools/tests/r188607_tr_auction_server_clock_domain_acceptance.js` — **PASS**.
8. `tools/tests/r188607_eventchannelbtn_selector_evidence_acceptance.js` — **PASS**.

Exact JS test bodies were run using functions V8 with a custom in-memory fs/path shim backed by GitHub-read files at the same HEAD. This proves only static assertions and report/source invariants. It is not Node CLI or Actions, and no Windows build, AgentServer runtime, SQL/DB execution or live R188607 Client run was performed.

### Code boundary / next step
No production C#, mapping, ACK, SQL, DB row, PartyType, LOGIN_OK or configuration changed. Selector test assertion updates merely guard the corrected root proof. Next G01 evidence is actual Main_Frame.gui from the installed resource package or a runtime capture of Main_Frame root / SubLobbyFrame child / EventChannelBtn nested lookup. Visible click registration and row→TypeID47 still remain open.
## 2026-12-26 — Main_Frame path traversal, nine child controls and EventChannelBtn consumers

### Resolver static behavior
- Source executable SHA-256: `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`.
- Path resolver: `0x1416D72A0`; delimiter string from RDATA `0x141D22C68` is slash (`2F 00`); component scanner: `0x1416DBE20`.
- Existing-child name resolver: `0x1416D6C70`. It tests parent DWORD `[+0x18] & 0x100`, then scans child-record container `+0x88/+0x98`, compares requested component against child string `+0x60` / length `+0x78`, and uses `0x141BD2FE8` for byte comparison. A blocked parent or no matching child returns null.
- Related keyed resolver `0x1416D6D40` adds a DWORD compare at child `+0x48`. The tree/path resolver selects between these according to parsed component metadata.
- This lookup traverses existing children; it does not construct a missing `SubLobbyFrame` node. The runtime test must observe first segment resolution before second segment resolution.

### Full Main_Frame child lookup table
All nine paths are resolved against `[RSI+0x18]` (Main_Frame root):
1. `SubLobbyFrame/CooperationRoomBtn` — VA `0x141EFA1B8`, call `0x14123CB6F`, result stored `+0xEA8` at `0x14123CB74`.
2. `SubLobbyFrame/GuildChannelBtn` — VA `0x141EFA198`, call `0x14123CBC7`, result `+0xEB0` at `0x14123CBCC`.
3. `SubLobbyFrame/LadderMatchBtn` — VA `0x141EFA400`, call `0x14123CC1F`, result `+0xEB8` at `0x14123CC24`.
4. `SubLobbyFrame/RunChannelBtn` — VA `0x141EFA3E0`, call `0x14123CC77`, result `+0xEC0` at `0x14123CC7C`.
5. `SubLobbyFrame/EventChannelBtn` — VA `0x141EFA3C0`, call `0x14123CCCF`, result `+0xEC8` at `0x14123CCD4`.
6. `SubLobbyFrame/TutorialRoomBtn` — VA `0x141EFA3A0`, call `0x14123CD27`, result `+0xED0` at `0x14123CD2C`.
7. `SubLobbyFrame/CompetitionMatchBtn` — VA `0x141EFA378`, call `0x14123CD7F`, result `+0xED8` at `0x14123CD84`.
8. `SubLobbyFrame/MiniGameChannelBtn` — VA `0x141EFA350`, call `0x14123CDD7`, result `+0xEE0` at `0x14123CDDC`.
9. `SubLobbyFrame/NormalTRKPopupBtn` — VA `0x141EFA330`, call `0x14123CE2F`, result `+0xEE8` at `0x14123CE34`.

This corrects the earlier CooperationRoomBtn callsite in Frontier §33.2: the correct path lookup is `0x14123CB6F`, not `0x14123C8B5`.

### EventChannelBtn pointer consumers
- Lobby constructor null-checks `+0xEC8` at `0x14123D339`. When present, it resolves `CHANNEL_INFO_DESC_EVENT` (RDATA VA `0x141EFA2E8`) and assigns the resulting text at control `+0x20`. It separately assigns `BALLOON_LOBBY_2` at control `+0x210`.
- After EventChannelBtn mode-2 shows the selector and calls the descriptor loader, the handler reads `+0xEC8` at `0x14124307C`; when non-null it calls `0x1416D4610` with `DL=1` at `0x141243088`. That function writes the Boolean at control `+0x1FF` and enters its state-notification path.
- These are tooltip/description and button-state consumers, not a callback owner or command binding. Visible ImageButton → `CTRLobbyUI::onButtonClick` remains unproven.

### Current proof boundary
Root identity and static lookup behavior are closed; Main_Frame.gui bytes/runtime child records remain unavailable. The next exact observation is the existing child lookup result for `SubLobbyFrame`, then `EventChannelBtn`, final pointer at `+0xEC8`, and correlation with the hit-tested control. No Server C#, opcode/ACK, SQL/DB, PartyType, LOGIN_OK or config was changed.
## 2026-12-26 — EventChannelBtn state reset/set xrefs and Lobby-root control separation

### Two Lobby-root controls (not SubLobbyFrame)
- `NpcMatchModeChannelBtn`: literal VA `0x141EFA318`, Lobby root `[RSI+0xF90]`, keyed lookup `0x14123CE8F` via `0x1416D6D40`, stored at `CTRLobbyUI+0xEF0`.
- `RainbowLeagueBtn`: literal VA `0x141EFA300`, same Lobby root, keyed lookup `0x14123CEEF`, stored at `CTRLobbyUI+0xEF8`.
- These are distinct from the nine Main_Frame `SubLobbyFrame/*` controls; do not include them in that table.

### EventChannelBtn state transition on the name-dispatch branch
- `CTRLobbyUI::onButtonClick` EventChannelBtn branch calls common reset helper `0x141244960` at `0x141243015`, before mode-2 child show.
- `0x141244960` calls `0x1416D4610(false)` on `+0xEC8` at `0x1412449E0`; the setter writes byte `[control+0x1FF]=0` at `0x1416D4620`.
- After mode-2 child show and conditional descriptor loader `0x1410620D0`, handler checks `+0xEC8` at `0x14124307C` and calls `0x1416D4610(true)` at `0x141243088`, writing the same byte true.
- This is selected-control state behavior after the name-dispatch branch is reached; it is not visible ImageButton callback registration. See Frontier §35.

### Constructor state pass
- Constructor calls `0x14123F0E0` at `0x14123D5CC` (also called from `0x14123F480` at `0x14123F4EE`). It invokes selected control vtable `+0x08` methods with Boolean true, including the EventChannelBtn pointer; CooperationRoomBtn follows a separate conditional branch. The exact semantics of that virtual method/predicate remain unknown.
- No production C#, ACK, opcode, SQL/DB, PartyType, LOGIN_OK or configuration changed.
## 2026-12-26 — State setter conditional-notification boundary

- `0x1416D4610` writes `DL` to `[control+0x1FF]` at `0x1416D4620` before testing DWORD `[control+0x1F8] == 2` at `0x1416D4616`.
- If the type check fails, it skips parent/child notification. If type is 2, notification still requires relationship/parent checks including parent `+0x48 == 4`, parent `+0x1F8 == 2`, and related state byte. Only then does it call virtual slot `+0x168` at `0x1416D46A4–0x1416D46AB`.
- The EventChannelBtn false/true branch calls therefore prove writes to its own `+0x1FF` byte only. Do not claim a notification fires on each call; runtime control type and parent state are unknown. See Frontier §36 / Native Trace §23.
## 2026-12-26 — Complete eight-test G01 regression at EventChannelBtn state frontier

### Exact source snapshot
- Branch: `work/r187237-room-inner-opcode-compat`.
- Source HEAD used for every test: `ebe45a711577f7ba1e556cb3c864bce7260164c5`.

### Test outcomes
1. `tools/tests/r188607_type47_gate_source_order_acceptance.js` — **PASS**.
2. `tools/tests/r188607_itemcollection_group23_type187_acceptance.js` — **PASS**.
3. `tools/tests/r188607_tr_auction_raw_dispatch_acceptance.js` — **PASS**.
4. `tools/tests/r188607_pointgathering_raw_dispatch_acceptance.js` — **PASS**.
5. `tools/tests/r188607_event_channel_capture_acceptance.js` — **PASS**.
6. `tools/tests/r188607_myatelier_itemcollection_reward_capture_acceptance.js` — **PASS**.
7. `tools/tests/r188607_tr_auction_server_clock_domain_acceptance.js` — **PASS**.
8. `tools/tests/r188607_eventchannelbtn_selector_evidence_acceptance.js` — **PASS**.

Execution method: each exact JavaScript test body was run in the functions V8 runtime with an in-memory `fs/path` shim populated by GitHub-read source/report files from this same branch HEAD. This is static source assertion execution only—not Node CLI, GitHub Actions, C# compile/build, deployed DB, runtime Server, or live R188607 Client testing.

### Evidence boundary preserved
- The selector evidence test covers Main_Frame/Lobby root split, slash-path child resolution, nine Main_Frame SubLobbyFrame path slots, distinct Lobby-root controls `NpcMatchModeChannelBtn`/`RainbowLeagueBtn`, EventChannelBtn pointer consumers and false→true state-byte writes.
- The state setter writes byte `+0x1FF` unconditionally; vtable `+0x168` parent notification is conditional on type/relationship checks. No claim of unconditional notification or mouse callback registration.
- All raw Auction, PointGathering, EventChannelRenewal and inner6 reward capture-only guards still pass; no speculative ACK was added.
- Visible ImageButton→`CTRLobbyUI::onButtonClick`, actual Main_Frame resource child lookup result, selector row→TypeID47, deployed DB and live parent Event-page rendering remain unverified.

No production C#, opcode mapping, ACK serializer, SQL/DB, PartyType, LOGIN_OK or runtime config changed. Next G01 evidence: the installed R188607 `gui/FrameBase/Main_Frame.gui` and `gui/lobby/LobbyChannelDlgEvent.gui` resource files, or a same-session Client trace of the path lookup, hit-tested control identity, callback owner/command/vector, selector descriptors and TypeID47 row handoff.

## 2026-12-26 — G01 selector descriptor recovered from latest Research revision

### Source/revision readback
- Server branch HEAD before this commit: `61748e0826d25fe5275c229f75116526dcf1097a`; branch: `work/r187237-room-inner-opcode-compat`.
- Research `main`: `b3d8e191e06aadc5932c1b74cd3066180571bceb`.
- `gui/lobby/lobbychanneldlgevent.gui`: Blob `c6f99c6b7d252cec8d447a76006545c7e796928c`, 33,946 bytes; root `LobbyChannelDlgEvent` / `Dialog`, 92 ImageButton records.
- Two active `2025Atelier` records start at offsets 19,194 and 33,638; their name strings begin at 19,207 and 33,651. Both use `1024_channelbtn06.png`.
- `script/eventchannellistinfo.txt`: Blob `dc0c791fc8dc394cb2e49cf7dbb3dd3521e8e3c6`; exact row `2025Atelier,45,47`; header identifies control name, order and EVENT_CHANNEL_TYPE.
- `gui/framebase/main_frame.gui`: Blob `671a7fe8f122eaa86a3746d3dcf5c4f2e6effac0`, 10,391 bytes. It exists in this revision, but decoded bytes do not contain `SubLobbyFrame`, `SubLobby` or `EventChannelBtn` in ASCII/UTF-16LE; native Main_Frame path tree still needs runtime/resource-revision reconciliation.

### Findings / corrections
- This supersedes old absence statements tied to Research revision `9be91d63932e102f3f6e887f44d81dd665279d94`. The selector descriptor and TypeID47 catalogue row are now proven in the latest Research tree.
- The static descriptor count does not identify which duplicated `2025Atelier` record is active/hit-tested. EventChannelBtn visible input registration and selected-row callback → TypeID47 factory/slot +0x90 remain unproven.
- The Research path is lowercase while the Client literal uses mixed capitalization; installed provider behavior has not been observed.
- `GoToPark_169` remains a separate Park button.
- No Server source, handler, opcode map, ACK serializer, SQL/DB, PartyType, LOGIN_OK or runtime configuration changed. No Windows build, DB runtime test or live Client test was run.

### Reports and regression
- Added `R188607_Lobby_Channel_Selector_Descriptor_Crosscheck.md`; linked it from Selector Configurable Parameters §11, Native Trace §24, Frontier §37 and the Feature Matrix.
- Updated the active task frontier to stop searching for a selector GUI file in the older snapshot and focus on runtime path resolution, actual hit-tested control/callback ownership and selected-row TypeID47 handoff.
- Updated `r188607_eventchannelbtn_selector_evidence_acceptance.js` to require the new source revision/blob evidence while retaining the unresolved callback/runtime proof boundary.
- PointGathering parameter report was reviewed: PGNum87 end remains raw `2026-02-11 06:00:00` (not 12-02-2026), PGNum82 is separate and fdUsing=true, timezone/date boundary parsing remain unresolved. No values or handler behavior were changed.

## 2026-12-26 — G01 native catalogue parser trace

### Client source evidence
- EXE SHA-256: `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`.
- Research: `script/eventchannellistinfo.txt`, revision `b3d8e191e06aadc5932c1b74cd3066180571bceb`, Blob `dc0c791fc8dc394cb2e49cf7dbb3dd3521e8e3c6`.
- Lobby init call `0x14123BB47` → loader `0x141058AB0` → parser `0x141057C20`; global object `0x142B40AD0`.
- Pattern at VA `0x141CD19C8`: `(.+?),(.+?),(.+?)`. Parser reads lines at `0x141057DB0` and skips `//` lines at `0x141057DF2`.
- Match-result index 3 is selected at `0x141058314` (base + `0x48`, records are 0x18 bytes). It is copied to a string, converted via CRT `atoi` at `0x14105858C` / IAT `0x141C67320`, then inserted as an integer key at node `+0x20` in the second tree via `0x14002A880`.

### Result and limits
- Research header identifies columns as control identifier, display order and EVENT_CHANNEL_TYPE. Therefore `2025Atelier,45,47` makes numeric 47 the native Client tree key for its Event Channel type.
- `45` is captured as the second field and called display order by the source header; the precise sort consumer is not yet proven.
- Parser virtual consumers `+0x168` / `+0xD8`, first-field string-to-control binding, live duplicate selection and row-click → Type47 `+0x90` remain unresolved.
- No Server source, opcode, ACK, DB, PartyType, LOGIN_OK or configuration change. No build, DB runtime or live Client test performed.
- Created `R188607_EventChannelListInfo_Native_Parser_Trace.md`; linked into Native Trace §25, Selector Parameter §11.4 and Crosscheck §8. Updated Frontier §38, Continuity, NEXT_TASKS and static evidence test.

## 2026-12-26 — Separate CompetitionEvent callback roots from raw2184

### Client disassembly
- EXE SHA-256: `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`.
- RankAck-named method at `0x141622080` logs strings at `0x141F4C518` and `0x141F4C4D0`, then calls global `0x142B40AD0 + 0x30` vtable slot `+0x168` at `0x1416221B3`.
- Neighboring TeamPointAck method at `0x141622030` calls a distinct receiver root `0x14123C030` result + `0x2D00` + `0x30`, slot `+0x160` at `0x14162206E`.
- Slot +0xD8 method `0x1416369F0` iterates 16-byte records; reads u16 key and dword value, updates target tree node +0x20, then calls global object +0x30 slot +0xD8 at `0x141636B26`. Semantic producer remains unidentified.

### Server mapping cross-check
- `Opcodes.cs`: TeamPointGathering request/ACK logical values 1826/1632.
- `R188607OpcodeTable.cs`: request raw1132→logical1826; ACK raw426→logical1632.
- `CompetitionEventHandle.cs` lines 276–279: `Handle_TeamPointGathering` sends `CompetitionEvent_TeamPointAck(LoadTeamPoints(), last)`.
- No named RankAck mapping was found in the inspected enum/table. Do not assign it a raw ID by name similarity.
- The raw2184 inbound nested-selector dispatcher is a separate connection-owned callback root (`[r13+0x6618]`, slots +0x3040..+0x3088); RankAck/+0x168 and tree-update/+0xD8 use the global object, while TeamPointAck uses another receiver. Do not collapse these paths.

### Reports / next
- Added §14 to Raw2184 Deep Dive, §26 to Native NameDispatch, Frontier §39 and updates to NEXT_TASKS / Continuity.
- Exact next frontier: trace +0xD8 producer, display-order 45 consumer, first string→active selector binding and selected-row→TypeID47 +0x90. Raw2184 selectors 2/5/7/9 still unpaired.
- No Server source, opcode map, ACK serializer, DB procedure, PartyType, LOGIN_OK or runtime config changed. No build, DB runtime test or live Client/Server test performed.

## 2026-12-26 — Material correction: EventChannelListInfo parser record interpretation

### Correction to prior entry in this worklog
- The previous statement that result record index 3 was converted by `atoi` and made `EVENT_CHANNEL_TYPE=47` a numeric native tree key is **withdrawn**.
- Reinspection of `0x141058050–0x1410588e0` shows result record 3 (`+0x48`) follows a text extraction/append path (`0x14008ECB0` / `0x14002AFF0`); it is not the `atoi` source.
- Result record 4 (`+0x60`) is converted by `atoi` at `0x141058248` and supplies the first tree key; result record 5 (`+0x78`) is converted at `0x14105858C` and supplies the second tree key.
- The producer/meaning of records 4/5 has not been mapped to CSV fields. Their values must not be labelled as order 45 or EVENT_CHANNEL_TYPE 47 without a direct data-flow proof.
- Updated parser trace §§3–5, Native Trace §25, Selector Configurable Parameters §11.4, Descriptor Crosscheck §8, Frontier §38/§40, NEXT_TASKS and Continuity. Regression assertions are being aligned to this corrected evidence.
- No Server protocol, opcode, ACK, DB, PartyType, LOGIN_OK or runtime configuration was changed. No build or live Client test was run.


## 2026-12-26 — G01 EventChannelListInfo downstream-record disassembly correction

- Re-opened the exact R188607 executable from the Library; SHA-256 matches `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`.
- Re-disassembled parser `0x141057C20` and helper call sequence. Input regex at `0x141CD19C8` is `(.+?),(.+?),(.+?)`; after matcher processing the parser invokes `0x14008F9B0`, `0x1400D7BB0`, and `0x14008F300`, then computes a separate downstream 0x18-byte record-vector count at `0x141058039`.
- Correct boundary: downstream record 3 (`+0x48`) is conditionally string-copied/appended through `0x14008ECB0` and `0x14002AFF0`; it is not converted by `atoi`.
- Downstream record 4 (`+0x60`) is selected only when count > 4 and passed through CRT `atoi` at instruction `0x141058248`, feeding the first native tree key. Record 5 (`+0x78`) is selected only when count > 5 and passed through `atoi` at `0x14105858C`, feeding a second tree key. When the thresholds are not met, the code uses a fallback value.
- The record producers/semantics are not identified, and no direct mapping to `2025Atelier,45,47` columns is established. The old claim that capture 3 / TypeID47 is a numeric native key is withdrawn.
- Updated the native parser report, NameDispatch §25, selector parameter §11.4, selector descriptor cross-check §8, Control Separation, Feature Matrix, Frontier §40, NEXT_TASKS and continuity record. No production Server/DB/protocol change.
- The selector resource discovery itself is unchanged: Research main revision `b3d8e191e06aadc5932c1b74cd3066180571bceb` still contains two active `2025Atelier` ImageButton descriptors and the catalogue row.


## 2026-12-26 — G01 EventChannelListInfo match-result offset disassembly correction

- Re-opened the exact R188607 EXE (SHA-256 `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`) and traced the result accessor plus matcher caller.
- Helper `0x14008EBB0` adds 2 to logical match-result index and returns the corresponding 0x18-byte record. Matcher `0x1400D7BB0` requests logical result0 and checks its begin/end equal the entire input line; absolute slot2 is the full match.
- With regex `(.+?),(.+?),(.+?)`, absolute slots3/4/5 are captures1/2/3. Capture1 is copied as the control-name string; capture2 is passed through `atoi` at `0x141058248` and inserted as first tree key; capture3 is passed through `atoi` at `0x14105858C` and inserted as second tree key.
- Research row `2025Atelier,45,47`: name=`2025Atelier`; order/key1=`45`; `EVENT_CHANNEL_TYPE`/key2=`47`. Key47 is a Client resource-tree key, not raw wire opcode47, PartyType148/149 or TeamIndex1=148.
- This supersedes the immediately preceding provisional same-day conclusion that CSV mapping was unproven. Updated dedicated parser trace, selector parameter ledger §11.4, descriptor cross-check §8, Native NameDispatch §25, Frontier §41, Matrix, Control Separation, NEXT_TASKS and Continuity.
- Next: trace both tree lookup consumers and the `2025Atelier` name-to-GUI descriptor binding; then selected-row callback → TypeID47 factory slot `+0x90`. Keep visible EventChannelBtn registration and installed resource path/overlay independent.
- No Server opcode/ACK/DB handler was modified. No C# build, DB runtime, deployed Server start or live Client click test was performed.


## 2026-12-26 — G01 dual-index parser and child selection-state consumer trace

### Client/source identity
- Exact R188607 executable SHA-256: 9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4.
- Research main revision: b3d8e191e06aadc5932c1b74cd3066180571bceb; EventChannelListInfo row 2025Atelier,45,47.

### Parser data layout/lifetime
- Lobby load: 0x14123BB47 → 0x141058AB0 → parser 0x141057C20; outer catalogue global 0x142B40AD0, parser state at outer +0x40.
- Parser-state +0/+8/+0x10 is vector begin/end/capacity; +0x18 (outer +0x58) is persistent TypeID-keyed RB-tree sentinel.
- Temporary stack RB tree [rsp+0xE0] uses 0x50-byte nodes keyed by CSV order (capture2). Payload contains TypeID and control name. The parser walks it ascending and flattens 0x28-byte vector records {DWORD TypeID at +0, std::string control name at +8}; then frees the temporary tree.
- Persistent type tree is separately built with 0x48-byte nodes keyed TypeID at +0x20. For the source row, order/key1=45; Event Channel TypeID/key2=47.

### Builder and activation
- EventChannelBtn branch calls builder 0x1410620D0 at 0x141243039, RCX=[CTRLobbyUI+0x2C80], EDX=1, after showing the preloaded child.
- Builder guards child root +0x10, takes catalogue from child context +0x18, iterates vector at catalogue +0x40/+0x48 using 0x28-byte records, resolves name via 0x1416D6E10, runs preflight 0x141058C50, then factory 0x141059330.
- It inserts name→TypeID/control association into child context map +0x20 through 0x141063960 / call 0x14106235F. Map nodes are 0x70 bytes, key name +0x20, TypeID +0x40, GUI pointer +0x48 and copied name +0x50. Existing equal names are reused; this is not callback registration.
- Because caller passes EDX=1, second phase uses selected-name state child context +0x40. Matching map entry is copied by 0x141062ED0 into context +0x30; TypeID dispatcher 0x141059540 is called at 0x141062651; AL=1 triggers control setter 0x1416D4610(true) and stores active TypeID/control pointer at +0x30/+0x38.
- A separate old selection may be cleared through 0x1416D4610(false) at 0x14106246F before matching.

### Next frontier and non-claims
- **Next:** xref reads/writes of child-context selected-name string +0x40; trace the writer to a concrete GUI event/command and loaded control identity/2025Atelier descriptor.
- Still open: active/hit-tested choice of duplicate 2025Atelier descriptors, visible parent EventChannelBtn input/callback registration, installed-resource resolver output/overlay, and a live click correlation.
- Do not conflate temporary order tree, persistent TypeID parser tree, child name map, TypeID dispatcher lookup tree, callback map or control-state setter. No direct identity link is proven between the dispatcher tree and parser tree.
- No Server/DB source, opcode, ACK, PartyType, LOGIN_OK or runtime config changed. No build, database runtime, deployed-server or live-client test performed.


## 2026-12-27 — G01 Event_ selector name route and CTREventModeChannelUI callback trace

### Exact Client identity
- Re-materialized Library file `trgame_unpacked(1).exe` to the working container.
- SHA-256: `9b7526b6b2bc49864e47cada8111c84923b9246c8d8dff4382358b241713057a4` (matches the established R188607 binary).
- Disassembler used: LLVM objdump against PE32+ x86-64; ImageBase `0x140000000`.

### Root Event_ branch
- In `CTRLobbyUI::onButtonClick`, exact EventChannelBtn branch remains `0x141242FC8` name comparison → `0x141243039` builder call with EDX=1.
- A separate dynamic route constructs six-byte `Event_` from literal VA `0x141CDF044` at `0x1412430D4`.
- Prefix helper `0x141920F10` is called at `0x141243102`; disassembly compares the input's first N bytes to the six-byte prefix, so this is a prefix test rather than whole-string equality.
- On match, code strips six bytes from the incoming name and calls `0x1410629C0` at `0x14124322C` with the suffix and child context `[CTRLobbyUI+0x2C80]`.
- The two branches must remain distinct: EventChannelBtn opens/builds the child; `Event_<suffix>` dispatches a selector name.

### Shared selection helper and child UI callback
- `0x1410629C0` clears prior active selection, resets context `+0x30/+0x38), clears the string at context `+0x40`, searches the name-keyed tree at context `+0x20`, reads TypeID at node `+0x40` and GUI control at node `+0x48), then calls `0x141059540`.
- On AL=1 it calls `0x1416D4610(true)` and stores selected TypeID/control at context `+0x30/+0x38`.
- The incoming name is the function argument; the inspected helper does not store it into context `+0x40`. This corrects the assumption that the helper itself writes the selected-name state.
- Vtable `0x141ED54B0` has COL `0x142666370`; TypeDescriptor resolves to `.?AVCTREventModeChannelUI@@`. Slot `+0x28` points to `0x141062F10`.
- `0x141062F10` calls `0x1416D6750`, takes the resolved object's name string at `+0x60`, and tail-calls `0x1410629C0` with its child context. This proves a class-identified virtual method converges on the same name-selection helper; registration on the concrete `2025Atelier` descriptor is still not established.

### Proof boundary / next action
- Confirmed: root Event_ prefix→suffix route; name-map→TypeID/control→dispatcher→control-state update; RTTI and vtable slot for CTREventModeChannelUI's second route.
- Not confirmed: GUI descriptor `2025Atelier` → callback identifier `Event_2025Atelier`; actual registration/invocation of slot+0x28 on the active row; which duplicate descriptor is active; parent EventChannelBtn callback registration; installed resource resolution; live click.
- Next: trace where the `Event_` command/control identifier is produced or where CTREventModeChannelUI slot+0x28 is registered to selector rows. Correlate with both duplicate descriptor records and installed resource output. Keep parent button registration independent.
- No production Server/DB/opcode/ACK/PartyType/LOGIN_OK/configuration changes. No tests, build, deployed runtime or live Client test.


## 2026-12-27 — G01 static selector binary regression test

Added `tools/tests/r188607_event_selector_name_dispatch_acceptance.js`. The Node test parses PE32+, checks the exact Client SHA-256 and 29 byte/address/RTTI assertions for the Event_ name dispatch and CTREventModeChannelUI callback convergence. It passed locally against the Library binary. It is not a live Client or Server acceptance test.

**SHA correction:** the verified SHA-256 is `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`. A duplicated nibble in the just-added documentation string was corrected in this update; use this value.


## 2026-12-27 — G01 CTREventModeChannelUI construction/resource-loader xrefs

Additional proof: parent allocation/initialization at `0x14122E845` installs CTREventModeChannelUI vtable `0x141ED54B0`; parent calls `0x141061BC0` at `0x14122E8C2`; loader uses path `gui\\lobby\\LobbyChannelDlgEvent.gui` at VA `0x141ED5480`. Static regression test expanded to 34 assertions and passed against the verified Library EXE. This is not an installed-resource runtime test.

## 2026-12-27 — Selector configurable-parameter report synchronized

Updated `R188607_Lobby_Channel_Selector_Configurable_Parameters.md` §11.3/§11.6 to reflect the proven native `Event_` suffix dispatch and CTREventModeChannelUI resource-load path. No tunable setting was found or changed. Duplicate descriptor choice, callback registration and installed resolver result remain unproven.


## 2026-12-27 — G01 root/child GUI resource crosswalk

Read Research main revision `b3d8e191e06aadc5932c1b74cd3066180571bceb` and fetched both binary GUI resources by exact Blob SHA.

- `gui/lobby/lobby.gui`, Blob `e953f3c82345410055149b2c73b13e2387805e8d`, 97,865 bytes: two `ImageButton / EventChannelBtn` records at name offsets 2,363 and 51,103. The third literal at 61,477 is `1024_EventChannelBtn02.png`, a sprite filename.
- `gui/lobby/lobbychanneldlgevent.gui`, Blob `c6f99c6b7d252cec8d447a76006545c7e796928c`, 33,946 bytes: two `ImageButton / 2025Atelier` records at offsets 19,207 and 33,651; both use `1024_channelbtn06.png`.

This corrects the old root-resource availability gap. It does not prove which duplicate is instantiated/visible/hit-tested, whether Research main matches the installed Client package, or how the GUI event system registers root/row controls. No explicit command/callback property token was found in inspected serialized strings; that absence is not proof no runtime registration exists.

A resource acceptance test is being added to validate exact Git blob IDs and ImageButton/name byte sequences. No Server implementation, opcode, ACK, SQL, DB or runtime config changed. No Windows build or live Client click test.


## 2026-12-27 — G01 EventChannelBtn native lookup and selector activation

Verified Client EXE SHA-256 `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`.

Research resources:
- `gui/lobby/lobby.gui`, Blob `e953f3c82345410055149b2c73b13e2387805e8d`: two serialized `ImageButton / EventChannelBtn` records at name offsets 2,363 and 51,103.
- `script/eventchannellistinfo.txt`, Blob `dc0c791fc8dc394cb2e49cf7dbb3dd3521e8e3c6`: header decodes as Control name, order, EVENT_CHANNEL_TYPE; row `2025Atelier,45,47`.
- `script/eventchannel/eventchannelppver2data.data`, Blob `554b99e1cdf11ab114a4cb92739d4beb857b9578`: `ActiveIndex="3"`; record 3 has GuiPrefix `gui3/2025_Atelier/Lobby/2025_Atelier_`, HarvestType 386, PuzzleKind 37, PGNum 87.
- `gui3/2025_atelier/lobby/2025_atelier_lobby.gui`, Blob `5282d6ebec169a4de6b76452642d3c81837b2216`, 16,238 bytes; includes UI control-name strings such as ShopBtn, MissionBtn, CollectionBtn, SeasonPassBtn and ExchangeBtn.

Native proof:
- CTRLobbyUI primary vtable address point `0x141EFB498`; RTTI COL at `0x141EFB490`, TypeDescriptor `.?AVCTRLobbyUI@@`.
- CTRLobbyUI vtable slot `+0x28` is onButtonClick `0x141242760`; slot `+0x80` is control lookup `0x14123C0A0`.
- Lookup resolves `SubLobbyFrame/EventChannelBtn` at `0x141EFA3C0` via `0x1416D72A0`, storing the returned pointer at `CTRLobbyUI+0xEC8`.
- Generic broadcaster `0x140031440` iterates listener-vector offsets `+0x170/+0x178` and calls listener vtable slot `+0x28` at `0x14003147C`. Both CTRLobbyUI and CTREventModeChannelUI callbacks use slot `+0x28`.
- EventChannelBtn handler compares the exact name, gates on `[CTRLobbyUI+0xF40] == 9` (meaning unknown), otherwise clears competing Lobby overlays, activates wrapper mode 2 and invokes child selector builder `0x1410620D0` mode 1.

Expanded `tools/tests/r188607_event_selector_name_dispatch_acceptance.js` and ran against the exact mounted Client EXE: **59 assertions passed**. Existing GUI resource byte/offset cross-check remains static; the Node resource script has not been run against local resource files.

Proof boundary: native root control lookup, callback implementation and generic listener ABI are confirmed. The specific listener-vector insertion writer for EventChannelBtn/2025Atelier, PPVer2 ActiveIndex parser consumption, duplicate runtime record selection, installed package resolution and live click remain open. No Server handler, opcode map, ACK, SQL/DB, shared profile code or runtime config changed; no Windows build or live Client test.


## 2026-12-27 — G01 PPVer2 ActiveIndex and Atelier Lottery resource chain

- Research main b3d8e191e06aadc5932c1b74cd3066180571bceb: verified PPVer2 data blob 554b99e1cdf11ab114a4cb92739d4beb857b9578 and StepReward blob 983e19c83c04045d595c5dd2d9f76e038ca545b7.
- Native executable SHA-256 9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4. Confirmed RTTI CTREventChannel_PPVer2MainDlg, parser 0x1402289A0, ActiveIndex string lookup -> top-level key "3", field offsets +0xB8/+0xD8/+0xDC/+0xE0.
- Proved PGNum87 is a StepReward fdPGNum selector at 0x1402284AA; exact 11 rows documented (points 50,100,150,200,250,300,350,400,450,500,600; reward groups 12345–12355).
- Proved LotteryBtn name branch 0x14016F8DB -> PPVer2 method 0x1402248C0 -> dynamic ItemLotteryLvBtnDlg.gui / ItemLotteryBase.gui resource paths via 0x1400C46F0.
- Added reports/R188607/R188607_EventChannelPPVer2_Configurable_Parameters.md. Static Node acceptance run against the mounted executable and exact UTF-16LE PPVer2 data: PASS 44 checks. The optional StepReward/GUI-file argument checks are available but were not run in this local invocation.
- Corrected stale registry wording: LobbyChannelDlgEvent GUI exists in Research; descriptor/callback mapping remains open. No Server/DB/opcode/ACK/config code changed; no build/live test.


## GitHub commit verification — 2026-12-27

- PPVer2 reports, G01 continuity and registry correction: 5564745d7bbb2602362257f7a069fa9b918c2216.
- PPVer2 native/config acceptance script: 78ddef5b485b54b334ab47bd0aec5541c60e6980.
- Branch head read back after the acceptance-test commit: 78ddef5b485b54b334ab47bd0aec5541c60e6980.


## 2026-12-27 — G01 callback container separation and bounded named-control binding batch

- Verified input callsites 0x14100DD1A, 0x14100DD3F, 0x14100DD64 and 0x14100DD89 pass child control +0x460 to 0x140031440 after checking +0x338.
- Verified 0x140031440 traverses +0x170/+0x178 and calls listener virtual slot +0x28; 0x140031B04 traverses the same vector and calls slot +0x10. Neither is the insertion writer.
- Verified separate named-control callback mechanism: lookup/bind helper 0x1412480A0; 0x40-byte append into CGUIControl +0x1E0 list via 0x1416D9F80; dispatcher 0x1416DA030 loops and invokes callable slot +0x10.
- In the inspected CTRLobbyUI named binding code, found GoBuff, GoEveryDay, GoItemLottery, Close, SkipBtn and TutorialBtn_01; EventChannelBtn was not included in that bounded batch.
- RTTI type-name literal for CGUIButtonEventNotify is present, but its concrete constructor/vtable identity and connection to the +0x460 source remain unproven.
- Added Frontier §46; updated NEXT_TASKS, AI_CONTINUITY and WORK_REGISTRY. No Server/DB/opcode/ACK/config changes. Static disassembly only; no Windows build or live Client test.


## 2026-12-28 — G01 CommandTarget dispatch and EventChannelBtn path

- Verified exact Client SHA-256 `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`.
- Traced CTRLobbyUI constructor chain into CCommandTarget: `0x14123B762 → 0x141025540 → 0x1413E09B0 → 0x1419D1C50`.
- Traced CTarget generation/slot ID creation, object+8 store and target-pointer registration via `0x1419D2370`.
- Traced CGUIButton proxy `0x1416ECA40`: reads button+0x208, validates generation-tagged ID, resolves target pointer, copies GUIControlID/CCommandID separately and invokes target vtable+0x28.
- Traced generic GUI factory `0x14002E520`: intermediate descriptor+8 → button+0x208; +0x10 → separate GUIControlID registration.
- Traced CTRLobbyUI virtual callback name lookup and exact EventChannelBtn comparison at `0x141242FCC`; matching branch invokes child builder `0x1410620D0` at `0x141243039` subject to state9 gate.
- Traced `allocCommandID`/`setCommandID`: name tree Manager+0x78, node value+0x40, separate Manager+0x88 counter initialized 100000. Whether this value equals the CTarget generation ID remains unproven; no equivalence assumed.
- Added Frontier §47 and G01 continuity/queue notes. New Node static binary test `tools/tests/r188607_commandtarget_button_dispatch_acceptance.js` passed 67 checks.
- No live Client click, Windows build, Server source, opcode, ACK, DB or configuration changes.


## 2026-12-28 — G01 CCommandID subscription bridge and fallback path

- Confirmed GUIButton proxy direct route at 0x1416ECA40: full button+0x208 CTarget ID validated, target pointer resolved, virtual slot+0x28 called; if invalid it falls back at 0x1416ECADA.
- Fallback 0x1416D9780 (callsite 0x1416D97DD) reads non-sentinel CCommandID and dispatches via 0x1419D20B0.
- Subscription writer 0x1419D1D70: Manager+0x58 tree is keyed by CCommandID; node+0x28 stores a DWORD vector of generation-tagged CTarget IDs from target+8.
- Dispatcher 0x1419D20B0: finds CCommandID key, iterates CTarget IDs, validates generations with Manager+0x18, resolves pointers through Manager+0x40 and invokes recipient slot+0x08.
- Example callers are routine 0x1410E7F8F (key 0x385; owner identity unresolved) and CTRGameApplication constructor 0x141918900 (several IDs; unrelated to Lobby). Do not reuse these constants for EventChannelBtn.
- CCommandID is not equal to CTarget ID; the +0x58 tree bridges command key to recipient target IDs. General mechanism is proven; EventChannelBtn's actual descriptor values/route remain unproven.
- Updated Frontier §48, NEXT_TASKS and AI_CONTINUITY. Static Node acceptance expanded to PASS 92 checks. No Server/protocol/DB/build/live Client changes.


## 2026-12-28 — G01 GUI factory context+0x08 / generated ControlID+0x50

- Disassembled generic GUI control creation callback 0x14002E520. It invokes this->vtable+0x90 at 0x14002E57F and calls UI-load helper 0x1413E1CA0 at 0x14002E87B.
- Confirmed created control pointer in RBX: reads control+0x50 at 0x14002E927 and writes factory context+0x10 at 0x14002E92A. The resulting value is passed to GUI Control Manager registration (0x14002E965/0x14002E96A/0x14002E988).
- Confirmed separately that the pre-existing context+0x08 is read at 0x14002E95C and copied to button+0x208 at 0x14002E95F.
- This means the old descriptor+0x10 source interpretation is superseded. context+0x10 is a generated/current GUIControlID output; context+0x08 is an inherited dispatch value.
- Candidate: if factory this is the owning CTRLobbyUI instance, context+0x08 is its CTarget ID from CTarget ctor and button+0x208 uses direct target dispatch. The owner identity for the actual Lobby resource callback is still unproven; preserve this as a hypothesis rather than confirmed runtime binding.
- Static Node acceptance against exact R188607 Client SHA: PASS 107 checks. No live click, Windows build, Server, DB, opcode, ACK or config changes.


## 2026-12-28 — G01 Lobby resolver argument and factory owner separation

- Re-opened the exact SHA-verified R188607 executable from Library and confirmed SHA-256 9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4.
- Disassembled CTRLobbyUI constructor 0x14123C0A0. Main_Frame resolver call 0x14123C23F passes RCX=&local ControlID holder, RDX=GUI resource path and R8=output; returned root is stored at this+0x18. Lobby resolver call 0x14123C4F0 first derives the holder from Main_Frame root+0x50; returned Lobby root is stored at this+0xF90.
- Disassembled resolver 0x1413E1CA0: it preserves the first arg as a local ControlID context and forwards parser context/path/output into 0x1416EBC10 at 0x1413E1D27.
- Corrected proof boundary: resolver RCX is not the CTRLobbyUI object and does not prove the generic ImageButton factory RCX owner. Factory 0x14002E520 preserves its own RCX as RSI and calls vtable+0x90; its context+0x08 → button+0x208 and created control+0x50 → context+0x10 writes remain verified.
- Added Frontier §50 and a separate 21-check acceptance test for the Lobby resolver callsites and factory-owner boundary. Updated labels in the existing 107-check dispatch test to stop calling context fields serialized descriptor fields.
- New test result: PASS 21 checks on the exact Client binary. No Server/handler/opcode/ACK/DB/config/profile changes. No Windows build or live click.
- Next: trace the factory callback registration/dispatch that supplies RCX to 0x14002E520; identify its runtime class and +0x08 provenance before mapping the two EventChannelBtn records.


## 2026-12-28 — G01 Type47 raw193 setting gate: root-cause candidate and scoped fallback

**Investigation direction correction:** The active question is why Lobby Event / Event Page does not open, not generic GUI Factory reverse engineering. Reordered work to establish the earliest Type47 activation gates and only continue into request/ACK paths once those pass.

### Evidence read from current branch
- ServerSettingHolder.cs (pre-change blob 8eac19a16e38e6f8958f842eaa03ddb4886b4706): loads tblserversettinginfo; adds competitionEventOn=true as Server-only; has no default for useCompetitionEvent; BuildClientSettingPacket excludes OnlyServerSetting rows; LoadDBInfo parses useCompetitionEvent only if the key exists.
- LoginTrafficManager.cs blob 40a604d97c117baee5d691c09f748c30207ebbc5: logs Missing/ServerOnly/ClientVisible/value/visibility and cached raw193 bytes immediately before sending GameServerSetting; sends raw193 before LOGIN_OK; sends PartyUserInfo after LOGIN_OK if effective PartyType is positive.
- CompetitionEventHandle.cs blob b86830822ffa69fa0b026a6ad04ca3d5b6b12d67: effective PartyType starts from usp_login.partyType and is overridden only by a positive latest UserCompetitionEventPartyInfo.fdPartyType.
- Client static evidence (R188607 binary SHA-256 9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4): useCompetitionEvent Client setting value is parsed by atoi and Type47 requires 34; map root CNetClientManager+0x93C8. PartyType gate is separate at +0x9788 and accepts 148/149.
- ServerSettingManager edits persistent DB rows but does not rebuild the in-memory holder/packet. Runtime setting edits require AgentServer restart.

### Implementation
- ServerSettingHolder now adds useCompetitionEvent="34" only when selected Conf.ClientProfileId is R188607 and no case-insensitive matching setting row was loaded.
- The synthetic entry is Client-visible (OnlyServerSetting=false) and memory-only. This preserves all existing operator DB values/visibility and avoids a persistent R188607 default leaking into a later R187237 server using the same database.
- competitionEventOn remains a distinct Server-only Boolean. No PartyType or LOGIN_OK field changed; no shared opcode map or generic ACK changed.
- Updated the Type47 source acceptance script to validate these guarantees and preserve existing PartyType/login ordering constraints.

### Test execution
- Executed the exact updated test body through the Functions V8 runtime with in-memory fs/path shims populated by files fetched from the selected GitHub Branch.
- Result: PASS — source-level JavaScript assertions.
- Not performed: Node CLI; GitHub Actions; Windows/C# build; deployed DB or stored procedure query; AgentServer runtime; Client receive/parser memory trace; live R188607 Client test.

### Remaining proof boundary
The missing-key Server code defect is addressed. The actual DB row/value/visibility in the user's running environment has not been inspected. The existing diagnostic and one correlated R188607 login/activation capture are required to determine whether the deployed process was using Missing, ServerOnly, ClientVisible wrong value, or ClientVisible 34, and to verify the independent PartyType gate. If both gates pass and raw2169/raw2170 are emitted, continue directly into the activation-time response/parser chain. Do not resume unrelated GUI factory exploration.


## 2026-12-28 — G01 raw193 diagnostic source provenance + Atelier GUI reference audit

### Diagnostic improvement
- Added ServerSettingHolder.R188607UseCompetitionEventRuntimeDefaultApplied; reset at settings-load start, set only when the R188607 missing-key-only memory fallback is inserted.
- TraceR188607Type47ServerSetting now emits source=R188607RuntimeDefault or source=DatabaseRow in addition to state/value/fdOnlyServerSetting/count/bytes.
- Purpose: the login log is emitted after fallback application, so without source it could not distinguish a missing-row runtime fallback from a persistent DB row with value 34.
- No Client packet layout, DB setting, PartyType, LOGIN_OK, shared opcode table, or generic ACK changed.

### Acceptance
- Updated tools/tests/r188607_type47_gate_source_order_acceptance.js for source-provenance flag lifecycle and per-login source field.
- Executed exact test body in Functions V8 using GitHub-read files at a coherent source snapshot. Result PASS — source-level JavaScript assertions.
- Not executed: Node CLI, Windows C# build, GitHub Actions, live DB query, AgentServer process, or live Client.

### Client root-resource audit
- Research main revision b3d8e191e06aadc5932c1b74cd3066180571bceb has a complete tree (14,745 entries, not truncated).
- The exact Type47 root GUI gui3/2025_atelier/lobby/2025_atelier_lobby.gui (Blob 5282d6ebec169a4de6b76452642d3c81837b2216) exists.
- Binary reference scan: 31 file-reference occurrences; all tracked referenced files exist, including the six Atelier PNG assets, common gui/total/1024_baseframe02.png, and two nested 2024 Nightmare GUI resources for Sylinder and SelectMode.
- Root control names present include MissionBtn, CollectionBtn, SeasonPassBtn, ExchangeBtn, AuctionAdmitBtn, AuctionResultBtn and LotteryBtn.
- This supersedes the prior dated note in gate report §13 that BaseFrame was absent from that Research snapshot. Current installed Client CPK contents remain unverified.

### Root cause status
- No basis to alter generic Dialog Factory / root flag: for the ordinary Type47 root descriptor path, the new Dialog base constructor sets bit 0x2 before registry insertion.
- No evidence that raw2169 Group23 ACK5, raw2170 Auction ACK5 or raw2184 PointGathering ACK is required to render the parent Type47 page. Keep ACK behavior unchanged.
- Main remaining unknowns: actual PartyType value, whether persisted row overrides usp_login, actual installed Client loadGUI result, and same-session Type47 raw2170 command4 emission.
- Current priority is to identify whether PartyType is 148/149 before any Type47 root load attempt and collect Client loadGUI failure only if emitted. A command4 packet capture confirms both local gates have passed.


## 2026-12-28 — G01 8/8 source-acceptance matrix at branch snapshot e167cfa

Executed the eight current G01 acceptance scripts using exact files read from GitHub branch HEAD `e167cfa664cd24e219a1f41e9d4b5a6d82c269e1`:

| Test | Result |
|---|---|
| `r188607_type47_gate_source_order_acceptance.js` | PASS |
| `r188607_itemcollection_group23_type187_acceptance.js` | PASS |
| `r188607_tr_auction_raw_dispatch_acceptance.js` | PASS |
| `r188607_event_channel_capture_acceptance.js` | PASS |
| `r188607_eventchannelbtn_selector_evidence_acceptance.js` | PASS |
| `r188607_pointgathering_raw_dispatch_acceptance.js` | PASS |
| `r188607_myatelier_itemcollection_reward_capture_acceptance.js` | PASS |
| `r188607_tr_auction_server_clock_domain_acceptance.js` | PASS |

**Execution:** Functions V8 runtime; each exact test body was evaluated with in-memory filesystem/path shims populated from GitHub files fetched at the same branch snapshot. This is source-level JavaScript assertion execution only. It is not Node CLI, GitHub Actions, Windows/C# compile/build, database runtime, AgentServer startup, or live Client validation.

### Selector test maintenance
- Updated stale selector acceptance expectations that referenced older wording in the parameter report and Frontier.
- The test now checks the actual current evidence: section 42 selected-name phase, section 43 randomized storage slots (not a time bucket), section 44 prefix/suffix route through `0x1410629C0`, and current root-cause priorities in Next Tasks / Continuity / Worklog.
- Updated assertion for `TraceR188607Type47ServerSetting` to include `source=R188607RuntimeDefault|DatabaseRow` and new structured placeholder positions.
- Final selector evidence acceptance: PASS.

### Proof boundary
No new production behavior was added in this acceptance-maintenance pass. Previous source changes remain: R188607-only memory fallback for missing useCompetitionEvent, and source provenance in the raw193 login diagnostic. The effective account PartyType, deployed DB row/visibility, actual Client root GUI result, installed CPK parity, raw2170 command4 presence and visible Event Page remain runtime-unverified. No C# build or live Client test was performed.


## 2026-12-28 — Direction-separated Client mapping runtime is wired

- AgentServer RX/TX resolvers now read the selected Client directory through ClientOpcodeMappingCatalog; hard-coded R187237/R188607 branches have been removed from both resolver factories. The no-profile overloads remain only as obsolete fail-fast methods, so no implicit R187237 default is possible.
- AgentServer boot validates the selected Client's four Agent map files, loads/snapshots them, and reports approved RX/TX and broad RX/TX counts from that selected data. R188607 still forces RX=true, TX=true and Broad=true after settings load.
- RoomServer now uses the same profile directory model for independent room_rx.tsv and room_tx.tsv files. Its boot check loads and validates both directions; missing or corrupt selected-profile maps cannot silently fall back to another Client.
- Both project files use wildcard Content entries to copy their own direction-specific TSV assets into protocol-maps/<ClientId>/ in the output directory.
- Exact source parity was executed against both Agent source tables and both Room translator source tables: R187237 Agent RX/TX 635/636, approved RX/TX 10/14, Room RX/TX 260/260; R188607 Agent RX/TX 725/725, approved RX/TX 1/1, Room RX/TX 260/260.
- The R188607 old 711 reshuffled-count assertion is corrected to 725; the R187237 headless acceptance has updated table census and explicit profile IDs. The isolation test now checks both Room TSV files against the exact profile source dictionaries.
- TR_CLIENT_MAPS_ROOT enables offline test/replay against an explicit root; production defaults to protocol-maps beside each executable. Map snapshots are cached for process lifetime; restart AgentServer and RoomServer after changing data.
- Verification is source/map-data parity only. No MSBuild/Release build, deployed output-folder inspection, server startup or live Client test has been run here. G01 Lobby Event remains the active feature work after this protocol infrastructure dependency.


## Additional verification — profile boundaries and pre-patch generator

- Agent ingress and egress consume the connection snapshot selected for the Client: ClientConnection RX uses Profile.Rx.Resolve; normal Agent TX uses Profile.Tx.Resolve. The resolver factories load separate files for the explicit ClientProfileId and no-profile overloads throw.
- Room ingress uses the session ProtocolProfileId in RoomServer/RoomServer/AgentServer.cs before dispatch. Room egress uses RoomOpcodeTranslator.TryTranslateTx in RoomServer/RoomServer.Structuring/Account.cs before WrapRoomInnerPacket/AgentConnect.Tell. The data files therefore cover both active Room directions, not just map storage.
- The pre-patch exporter tools/gen_client_opcode_maps.js was executed in an isolated V8 test harness against the exact fetched profile source files. It generated all 12 expected output files in an in-memory filesystem, with counts matching the committed manifests for R187237 and R188607. This is generator execution, not a local Node CLI run or disk write.
- Exact source-to-file parity for all 12 committed mapping files passed. Both new JS acceptance files and the generator pass JavaScript syntax compilation; the R188607 protocol acceptance test also passes syntax compilation after fixing a pre-existing duplicate const declaration.
- GitHub Actions returned no workflow runs or status checks for the latest commit. MSBuild, deployed startup, output-directory copy verification and Live Client validation remain pending.


## 2026-12-28 — G01 Party Info / Today Game DB-first checkpoint

- Verified branch HEAD at batch start: `f43f1049c93486dddba68da0c6211de3d0f2f8d7`.
- Re-read active G01 task list and registry. Scope remains G01 only.
- Inspected current `ClientConnection.cs` switch: Party Info request routes to `Handle_GetPartyPointInfo`; Today Game request routes to `Handle_TodayGameInfo`. These are existing dispatch paths, not missing handlers.
- Party Info calls stored procedure `usp_competitionEvent_partyInfo`; current code reads partyType, point and userDiffPercent and sends the ACK. Exception path logs an error and returns an empty list.
- Today Game serializer currently hardcodes a single record, local-day start/end timestamps and fixed fields; it does not query DB. No DB mutation can fix that response while this serializer remains unchanged.
- Main DB reference dump contains only CREATE DATABASE statements, not actual game schema/procedure definitions. Added read-only SQL diagnostics to inspect procedure bodies, relevant table metadata/rows and event/schedule table names. No mutation statements included.
- Created `database/diagnostics/G01_competition_event_map_readonly.sql` and `reports/R188607/G01_Competition_Event_Map_DB_First_Checkpoint.md`; updated NEXT_TASKS and AI_CONTINUITY. No production source/serializer/DB changes. No build, live DB, or live Client test.
- Next: inspect user's read-only SQL result sets, then correlate same-session outgoing ACK logical599/302 with R188607 Client parsers. Do not infer ACK absence from the current request-only log and do not change PartyType again.


## 2026-12-28 — G01 PartyJoin Client parser and DB seed evidence

### Client artifact and parser
- Materialized Library file `trgame_unpacked(1).exe` to the working container. SHA-256 was `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`, matching the previously documented R188607 Client.
- Disassembled VA `0x14079D460`. The PartyJoinOK success parser reads a 4-byte status and branches to the failure callback if non-zero. On success it reads two 16-bit values into Client manager +0x9788 and +0x978A, then a 32-bit record count and count records of 0x14 (20) bytes. It invokes the event manager vtable +0x2188 with the PartyType, SubPartyType and vector. Failure callback is vtable +0x2190.
- This establishes ACK field widths/order and record stride only. Reward record field semantics remain unresolved.

### R188607 resources
- Fetched Research main resource `script/eventchannel/eventchannelgameroomui.data`, blob `59292289933525e04f2045dc4351014e89d68094`. Entry 8 is the 2025 Atelier game room, with `TeamIndex1=148` and room kinds 392–400.
- Fetched `script/eventchannelrenewal/eventchanneldata.data`, blob `004ac561da69279b16b1d4b0989e06493ca57cea`; it contains only older 2022/2023 entries, so it is not the 2025 Atelier configuration.
- Fetched `script/eventchannelrenewal/roomgui/gameroomuichannelpartyjoin.data`, blob `586aeead6403c490fe78739b5d0c85e8a44f452b`; it contains older 2021/2022 GUI rows, not Atelier's PartyType/SubPartyType mapping.
- Fetched `script/eventchannelrenewal/roominfo/essencompetitionevent_mapoption.txt`, blob `a21bcd5dc3ba424eda1fa9fac06cc0441c7214dc`; fdNum=34 is a map-option record for map 5157, 8–8 users. This key is not the Server `fdEventType=34`.

### Server and DB interpretation
- Current Server `CompetitionEventHandle.cs` already handles PartyJoin and passes `ServerSettings.useCompetitionEvent` (34) to `usp_competitionEvent_partyJoin`. The observed raw220/logical1706 request reached this procedure. This is not a missing-handler or opcode mapping failure.
- The supplied procedure selects PartyType by fdEventType. Missing EventType 34 means no row, leaving joinPartyType NULL and causing the NOT NULL insert failure.
- Existing resource proves Atelier TeamIndex1=148, and the separate Type47 comparator permits only PartyType 148/149. It does not prove that 149 is a required second party or identify any SubPartyType. No speculative DB rows were inserted.
- Existing C# caller expects result set 1: rewardType/rewardItem/rewardCount; result set 2: joinPartyType/SubPartyType. This must be compared to the actual Client serializer before any handler rewrite.

### Actions and proof boundary
- Created `reports/R188607/G01_R188607_PartyJoin_Client_Contract_and_DB_Seed_Requirements.md` and appended the G01 frontier to NEXT_TASKS and AI_CONTINUITY.
- No production C# or DB mutation; no Release build, live DB query or Client success test.
- Next exact Client callsite: consumer invoked via event manager vtable +0x2188 from `0x14079D565`; then identify the second PartyType/SubPartyType resource loader and compare PartyJoinOK/PartyUserInfo serializer bodies with the Client parsers.


### PartyJoin serializer and reward resource follow-up — 2026-12-28
- Fetched `CompetitionEvent_PartyJoinOK.cs` from the active Server branch. Its header/record widths exactly match the Client parser at `0x14079D460`; five Int32 reward fields give the required 20-byte stride.
- Disassembled Client consumer `0x141666610`: computes vector length using 20-byte stride, advances by 0x14 and passes only the first three DWORDs to `0x141666400`. The last two DWORDs are not consumed by this callback. No PartyJoinOK serializer change is warranted for the current DB error.
- Fetched full Research resources: `essencompetitionevent_itempoint.txt` includes four PartyType-148 rows for items 132388/132394/132400/132406 at 100/1000/10000/50000 points; no 149 row. `essencompetitioneventwinnerreward.txt` has no fdEventType 34; `essencompetitionpointreward.txt` has no fdCompetitionType 34.
- Interpretation: TeamIndex1=148 plus item-point rows support PartyType 148 as Atelier's current party identifier. The gate upper bound 150 does not prove PartyType149 is configured. Missing legacy reward rows do not establish whether PartyJoin returns zero rewards.
- Updated focused report §§9–10 and the G01 continuity/task frontier. PartyUserInfo parser VA `0x14079CC00` and reward callback VA `0x141666400` are the next exact Client callsites. No production code or DB mutation, build or live test.


## 2026-12-28 — G01 PartyUserInfo Client parser vs Server serializer

- Re-verified active branch files and fetched `CompetitionEvent_PartyUserInfo.cs` (blob `e4ed264dbcd25aa5d69afa9f70f2a19069bd8cde`) plus `CompetitionEventHandle.cs` (blob `b86830822ffa69fa0b026a6ad04ca3d5b6b12d67`). Existing handler paths cover PartyJoin, already-joined replay, login replay and standalone PartyUserInfo requests.
- Re-materialized/used the SHA-verified R188607 Client artifact (SHA-256 `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`) and disassembled parser VA `0x14079CC00`.
- Confirmed common header reads: status DWORD; PartyType WORD into manager +0x9788; SubPartyType WORD into +0x978A; first top-level count DWORD.
- Traced parser loop widths: first collection entries read eventType byte, two DWORD values, nested count DWORD, nested entries of two bytes each, then one trailing byte. After first collection, parser reads two DWORD footer values and a second top-level count, then a second nested collection (byte key + DWORD child count + byte-pair children). The constructed collections/footer are passed to an event-manager callback via vtable +0x2158.
- Compared current Server serializer: empty case writes count=0 plus three zero DWORDs, structurally matching the parser's two footer DWORDs and second collection count=0. Populated case writes a flat eventType byte + five DWORDs + zero DWORD per row; Client expects a nested count after the first two DWORD values, so current rewardLevel is consumed as nested count and later bytes are misinterpreted. Do not call populated serialization compatible.
- Created `reports/R188607/G01_R188607_PartyUserInfo_Client_Parser_vs_Server_Serializer.md`; updated NEXT_TASKS and AI_CONTINUITY with exact callsites, proof boundary and next action.
- No C# or DB changes, no DB query/mutation, no build, no Server startup and no live Client test. Next: identify callback semantics at `0x14079D1FA–0x14079D247`, trace nested collection builders, and inspect the actual stored procedure result sets before writing a corrected serializer. EventType-34 DB seed work remains distinct; do not invent PartyType 149 or SubPartyType rows.


## 2026-12-29 — G01 PartyUserInfo nested byte grammar and DB consumer

- Re-disassembled parser VA `0x14079CC00` from `/mnt/data/files/trgame_unpacked(1).exe` (SHA-256 remains `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`) using `llvm-objdump`.
- First collection: DWORD top-level count; each outer record reads one byte key, two DWORD scalar values, a DWORD nested count, then pairs of one-byte child key/value. Client inserts this into manager state at offset `+0x96F0` before callback.
- After first collection, parser reads two DWORD footer values and a DWORD second-collection count. Second collection outer entries read byte key + DWORD child count + pairs of bytes; pair is packed into WORD at `0x14079D1C4–0x14079D1CE`.
- Callback at `0x14079D1FA–0x14079D247` uses vtable slot `+0x2158`; arguments include PartyType, pointers to two scalar locals, two footer DWORDs and second collection object. Corrected earlier over-broad phrasing: first collection is already stored in Client manager and is not obviously passed as a separate callback argument.
- Fetched full active `CompetitionEventHandle.cs`. The stored-procedure consumer calls `usp_competitionEvent_partyUserInfo` with `userNum`; expected result columns are `point`, `accPoint`, `rewardLevel`, `eventType`, `ReceivedSeasonPassRewardLevel`, `SubPartyType`. `SubPartyType` is assigned on every row, so the last row's value wins. This is the Server code contract, not evidence of live procedure output.
- Reconfirmed serializer mismatch for populated rows. `rewardLevel` is widened to DWORD and read as Client child count; following data only has one ReceivedSeasonPassRewardLevel byte and a zero DWORD, not the child byte-pairs plus trailing byte and proper global footer/second-list framing. No field repositioning is safe without actual procedure rows and callback semantics.
- Fetched current Atelier resource files from Research main (lowercase repo paths). SeasonPass resource: NewSeasonPassKind=19, NewSeasonPassGroup=1, seven RewardList item IDs. MyAtelierCollection: CollectionGroup=23, CollectionType=187. ItemPoint file contains four PartyType148 rows for item IDs 132388/132394/132400/132406 at 100/1000/10000/50000, AddSeasonPassPoint=false. These UI resources do not prove PartyUserInfo nested maps.
- Updated focused report §§7–10. No production C#, DB, or resource mutation; no live DB procedure query, Release build, Server startup or Client test. Next: resolve callback implementation and obtain live procedure body/results; build serializer fixtures from proven wire data.

## 2026-12-29 — G01 PartyUserInfo callback interface xref follow-up

- Re-inspected parser callback at 0x14079D1FA–0x14079D247: Client loads the interface pointer from parent this+0x6618, then indirect-calls its vtable slot +0x2158.
- Failure/cleanup path 0x14079D2B4–0x14079D2C4 uses the same interface object's vtable slot +0x2160; this is a paired callback/cleanup interface, not a direct call target.
- Setter 0x1406C3AD0 stores RDX into parent [RCX+0x6618]; its function pointer is present in .rdata at VA 0x141D78268. This confirms a setter for the interface field, but the runtime assigned object and concrete callback target remain unresolved.
- Broad displacement xrefs were filtered because many unrelated classes use the same numeric offsets; no class identity or callback semantics were inferred from matching offsets.
- No production C#, DB or resource change; no Release build or live Client test. Next: trace construction/initialization and setter invocation for the parent object, resolve the assigned interface vtable slot +0x2158 and paired +0x2160, and obtain the deployed usp_competitionEvent_partyUserInfo body/result rows before serializer changes.


## 2026-12-29 — G01 PartyUserInfo concrete callback wrapper and global second-map consumer

- Client executable SHA-256: `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`; Research revision: `b3d8e191e06aadc5931c2b74cd3066180571bceb`.
- RTTI-identified `CTRNetEventHandler` vtable `0x141F51F08`: slot +0x2158 -> wrapper `0x141625C40`; paired slot +0x2160 -> failure wrapper `0x141622EC0`. This resolves the first virtual dispatch layer from parser `0x14079D1FA–0x14079D247`; it supersedes the former “concrete slot target unresolved” boundary.
- Success wrapper `0x141625C40` gets CTRLobbyUI singleton via `0x14123C030`, then conditionally dispatches through nested pointer `CTRLobbyUI+0x2D00+0x30`, virtual slot +0x40. Constructor `0x14123BCFB–0x14123BCFF` initializes the field null. The direct references inspected did not reveal a non-null writer; generic registration path/live value still unknown. Do not treat it as always null.
- Independently after the optional listener call, wrapper passes the parsed second map and two footer DWORDs to global-state consumer `0x1401E9FF0` via `0x1401E9D00`. The global is at `0x142B045F0`; second map merges into +0x40. Consumer looks up numeric record key 20001 and writes footer values to payload +0x48/+0x4C.
- It cross-references first-list data stored at `CNetClientManager+0x96F0`, finds a record using a key from the global state +0x18, reads its first DWORD and updates property key `MyPoint` (string literal at `0x141CD90D0`) using a formatted decimal value. Exact business semantics of that source value/footer remain open.
- Other Client consumers query numeric record keys 20000/20001/20003/20016/20024 with distinct virtual methods. No business names assigned.
- Research Atelier Auction Popup GUI (blob `d9ca496c3f9a4bc808e9bb8894331e972749371f`) contains controls `MyPoint1`, `MyPoint2`, `MinPoint`; this supports Auction UI correlation but does not prove record/field semantics. Trading Post resource (blob `97ddbc43cd8d4e17364da50ae22e2b26a53d8f38`) separately defines Contribution Point Type102 with ConsumeCondition 1700 and event-map-play tooltip; do not conflate that with `MyPoint`.
- No C#, DB or Client resource mutation. No build, DB runtime or live Client test. Next: resolve listener pointer writer and keyed-record virtual implementations, then inspect live stored-procedure body/result rows before designing the populated serializer fixture.


## 2026-12-29 — G01 PartyUserInfo MyPoint reuse and 20-byte vector consumer correction

- Followed string literal `MyPoint` across independent xrefs. At `0x1401AFF2B–0x1401AFFD5`, another Client path looks up the same property, obtains item records `0x4B1` and `0x4B2`, sums their count DWORDs at +4, formats the sum and calls the property setter +0x30. Additional xrefs include `0x14016AA5A` and `0x1401C22F5`. `MyPoint` is therefore generic/reused, not Auction- or PartyUserInfo-specific. Auction GUI controls MyPoint1/2/MinPoint are name-level correlation only.
- Corrected the interpretation of `0x1401EA3E4`: it looks up keyed record 20001 and separately accepts a vector via incoming R8 (saved to RBX). On the non-empty vector path it calls `0x141666230` then `0x141666610`. No evidence yet ties that R8 vector to the key-20001 record.
- `0x141666610` computes vector count from begin/end divided by 20, reads packed DWORD1/DWORD2 at +0, DWORD3 at +8, calls `0x141666400`, and advances 0x14. This loop does not read the trailing eight bytes.
- `0x141666400` dispatches on DWORD1; for a subset of values resolves DWORD2 via descriptor manager `0x140031CD0` / `0x140CC5800`, inspects descriptor type at +0x20, traverses Type-4 child descriptor pointers +0xD0/+0xD8, and forwards descriptor field +0x1C plus DWORD3 to `0x141667790`. This is an item-descriptor path, not sufficient proof that every record is a reward.
- No C#, DB or Client resource mutation; no build, DB runtime or live Client test. Next: identify caller/producer of `0x1401EA3E4` R8 vector, inspect any trailing-eight-byte consumer, trace CTRLobbyUI listener writer, and obtain live stored procedure definition/results before serializer edits.


## 2026-12-29 — G01 PartyUserInfo CMissionMsgDispatcher side-effect trace

- RTTI at getter 0x141722140 proves TLS singleton 0x142B648D0 is CMissionMsgDispatcher (vtable 0x141F65028, TypeDescriptor 0x142971C40). Separate getter 0x14003AD40 returns CGameManager at 0x142A9B050.
- PartyUserInfo success wrapper 0x141625C40 inserts four pair records into the dispatcher through type 1: (48,1), (27,1), (28,1), (93,1). Type1 branch 0x141722833 -> 0x14172D9D0 increments the corresponding ID-indexed DWORD state slot for each nonzero value=1 and then calls 0x14172D050 for state notification/gating. Exact business meanings of IDs are unknown.
- Wrapper calls 0x14172D8D0 to enumerate dispatcher map state; replay helper 0x1417236B0 sends type 16 through 0x1417224E0. Type16 case calls 0x14171ABD0, which searches nested state maps for supplied DWORD IDs, sets matched indexed state slots to 1, and emits type17 with changed IDs when applicable. This is a code-level state update path, not proof of a named mission or Event Map UI effect.
- Optional CTRLobbyUI listener at +0x2D00+0x30, vtable +0x40 remains unresolved. Another lifecycle method 0x14123F350 reads same nested listener and calls +0x88. Destructor 0x14123BC10 clears member pointer at 0x14123BD70; inspected constructor 0x14123B720 does not set it. Full direct-displacement xref pass found no non-destructor direct writer, but helper/alias registration paths are not ruled out. Do not call it always-null.
- No Server C#, DB or resource change; no Release build or Client/runtime test. Next: crosswalk IDs 48/27/28/93 against R188607 data definitions; follow helper-based listener registrations; obtain live usp_competitionEvent_partyUserInfo definition and sample result rows before serializer fixture/edit.


## 2026-12-29 — G01 PartyUserInfo literals crosswalked to Client GroupList fdNum

- Client loader wrapper creates resource descriptors for ConditionGroup at `0x141722EFF`, GroupList at `0x141722FF8`, and MissionInfo at `0x1417231D6`, then calls row loaders `0x14171DA90`, `0x14171E8E0`, and `0x141720480` respectively.
- GroupList loader parses each row and calls keyed insertion helper `0x141721AF0` from `0x14171F1ED–0x14171F206`; helper indexes by the first DWORD (fdNum). Thus the four PartyUserInfo values are GroupList index keys, not fdMissionNum/fdGroupNum.
- Research GroupList blob `63760bde61c1836a1bbe0880357c5fddbc4286bb`: 27->(mission52,group52), 28->(53,53), 48->(86,86), 93->(135,135). Mission names in blob `adcd2afaf3971d40261bd04ce7c2b0b61eef3851`: TR item gift, Lucky Item gift, Power of the TalesRunner residents, Four Easy Map completion. Condition rows in blob `153ac214aa96134edf33c6b3d32bf4758f303804`: group52 condition73/type18/goal10; group53 condition74/type8/goal5; group86 conditions 203/347/348; group135 302/303/304.
- All four MissionInfo records have fdUsePeriod true and explicit 2021-01-01 00:00:00–23:59:59 period. Therefore these are old generic Mission records still carried in Client resource; they do not establish current Atelier Map IDs or requirements.
- Important numeric-collision correction: GroupDesc has separate fdGroupNum 48/93 rows with unrelated descriptions; PartyUserInfo value 48/93 are GroupList fdNum keys that map to group 86/135 respectively. Never conflate the columns.
- Type16 handler `0x14171ABD0` consumes DWORD IDs through keyed state maps and sets matching nested state slots. The lookup shape is consistent with GroupList index but same runtime map allocation is not yet conclusively bound to the loader context.
- No Server C#, DB or Client resource change; no build/live DB/live Client test. Next: trace resource loader output into type16 runtime map, continue CTRLobbyUI listener writer trace, obtain deployed PartyUserInfo SP definition/sample rows before serializer work.


## 2026-12-29 — G01 PartyUserInfo resource-index to replay-map bridge traced

- Corrected the previous direct-loader-to-type16 wording. The 0x70 resource context under `CMissionMsgDispatcher+0x08`, D60 config child at +0x10, D60 replay map at +0xD50, and type16 state context at dispatcher +0x18 are distinct objects.
- Resource-context layout:
  - ConditionGroup loader 0x14171DA90 builds primary +0x00 keyed by fdGroupNum. Helper 0x141721760 adds secondary +0x10 keyed by fdGroupNum and +0x20 keyed by fdConditionNum; aggregate helper 0x14171C890 retains the first DWORD and appends group rows.
  - GroupList loader 0x14171E8E0 adds full map +0x30 and membership set +0x60 using the same parsed EDI key. EDI is the key used for the +0x30 map, which is indexed by GroupList fdNum.
  - MissionInfo loader 0x14171F790 uses +0x40.
- D050 0x14172D050 is the conditional bridge: incoming outer ID r15d is looked up in D60+0; nested child key at record+0x1C is looked up in resource +0x10 (ConditionGroup fdGroupNum aggregate); aggregate first DWORD is checked against resource +0x60 (GroupList fdNum membership). Additional D60/mode/flag/0x14172DC30 gates apply. D050 separately looks up the primary group record in resource +0x00, walks its rows and builds temporary vectors.
- If applicable, D050 emits type15 and/or type12 side effects, then creates/merges D60+0xD50 keyed by original outer ID. New node key +0x20, vector storage +0x28/+0x30/+0x38.
- Type1 handler -> 0x14172D9D0 updates D60+0x18+id*4 and then calls D050 at 0x14172DBA4–0x14172DBB4 with RCX=D60, EDX=id, R8B=1, R9B=0. This is the route invoked for PartyUserInfo pairs (48,1),(27,1),(28,1),(93,1), but D050 only proceeds if D60+0 has an outer rule entry and all further lookups/gates succeed.
- D60+0xD50 is replayed later by 0x14172D8D0 -> 0x1417236B0 as type16 into distinct dispatcher +0x18 state handler. This corrects earlier phrasing that GroupList loader directly populates the type16 state map.
- Resource crosswalk: GroupList IDs 27->group52->condition73; 28->group53->condition74; 48->group86->203/347/348; 93->group135->302/303/304. GroupList fdNum set also contains 73/74/203 but not the listed remaining IDs. This is static table matching, not proof that all four IDs pass at runtime or that all conditions are scanned.
- Next: identify producer for D60+0 outer rules, trace each branch/vector/type12/type15 separately, optional CTRLobbyUI listener, and obtain live PartyUserInfo SP body/sample rows before serializer edits. No C#/DB/resource change, build or live Client proof.


## 2026-12-29 — G01 correction: PartyUserInfo hard-coded IDs resolve through ConditionGroup fdConditionNum

- Re-traced wrapper `0x141625C40`: the four records are (48,1), (27,1), (28,1), (93,1). Each is sent to `0x1417224E0` with outer code 0 and R9D=1; outer route 0 -> `0x1417227F0`, inner operation 1 -> case at `0x141722833` -> `0x14172D9D0`. Do not loosely describe this as outer message type 1.
- `0x14172D9D0` updates ID-indexed counters in the dispatcher +0x10 subobject and calls `0x14172D050`; replay `0x14172D8D0` walks dispatcher+0x10+0xD50 and sends type16 IDs.
- Type16 dispatch goes to `0x14171ABD0` with dispatcher+0x18 state context. Type10 dispatch goes to `0x14171B280` with the same subobject. Type10 follows stateContext+0x20 backpointer to parent dispatcher, parent+0x08 resource context, then searches resourceContext+0x20 by incoming ID.
- ConditionGroup loader helper `0x141721760` builds resourceContext+0x20 indexed by the first ConditionGroup column `fdConditionNum`; GroupList loader is separate at resourceContext+0x30 keyed by `fdNum`. Type10 clones a 0x50 ConditionGroup record into stateContext+0x10 and calls `0x14171B4B0` to build/update stateContext+0x00, both of which type16 reads.
- Exact ConditionGroup rows (Research blob `153ac214aa96134edf33c6b3d32bf4758f303804`): 27->group34/type0/operator4/goal0/nonaccum; 28->group34/type2/operator2/goal2/accum; 48->group40/type16/operator3/goal0/nonaccum; 93->group41/type2/operator2/goal1/nonaccum.
- Correction: these are ConditionNum keys in the PartyUserInfo→type16 route. GroupList blob `63760bde61c1836a1bbe0880357c5fddbc4286bb` happens to have same numbers as fdNum and maps them to Mission 52/53/86/135, but that is a separate +0x30 resource table and not this path. The old 2021 MissionInfo validity period applies to those separate GroupList-correlated MissionInfo records, not to PartyUserInfo ConditionNums. Earlier §15 GroupList interpretation is superseded; §16 records the correction.
- No production C#, DB or Client resource changed; no build/DB/live Client test. Next: trace cloned ConditionGroup record through B4B0 and type16 state/UI consumer; continue optional CTRLobbyUI listener writer; obtain live PartyUserInfo SP definition/sample rows before serializer edit.


## 2026-12-29 — G01 correction: PartyUserInfo Type-1 IDs use D60 root-key space, not ConditionNum

- Corrected the previous §16 interpretation. PartyUserInfo wrapper 0x141625C40 dispatches each (48,1),(27,1),(28,1),(93,1) via 0x1417224E0 outer code 0 / operation 1 -> 0x141722833 -> 0x14172D9D0 -> 0x14172D050. It does not dispatch Type 10.
- D050 searches D60+0 using the incoming PartyUserInfo first DWORD. The Type-9 case at 0x141722A0B–0x141722A27 calls C8A0 with GroupNum. C8A0 looks up the ConditionGroup primary row keyed by fdGroupNum, takes row+0x08 (fdType) as the D60 root key, and inserts/checks child GroupNum under that root. The primary map retains the first row per fdGroupNum because duplicate GroupNum rows are skipped at 0x14171E58C–0x14171E5F3.
- Type 10 (0x141722A31–0x141722A4D -> 0x14171B280) is a distinct path that searches resourceContext+0x20 by fdConditionNum, clones the 0x50-byte record and invokes 0x14171B4B0 to emit Type-9 group messages. Its existence does not make PartyUserInfo operation 1 a ConditionNum request.
- Full current ConditionGroup scan, grouped by fdGroupNum and keeping the first source row: fdType27 -> 9 groups (all first ConditionNums absent from GroupList fdNum); fdType28 -> 0 primary groups (28 only appears in secondary rows); fdType48 -> 16 groups (13/16 first ConditionNums present in GroupList fdNum); fdType93 -> 19 groups (0/19 present). These are candidate table-derived roots only; not proof of active D60 population or runtime success.
- Corrected D050 nuance: its GroupList +0x60 membership lookup is conditional, and absence goes to the separate primary group lookup at 0x14172D2F0 rather than an unconditional whole-function reject. Do not infer overall allow/deny from this lookup alone.
- The matching ConditionGroup rows with fdConditionNum 27/28/48/93 (groups 34/34/40/41, fdType 0/2/16/2) are numeric collisions in a different Type-10 lookup domain. Withdraw prior report §16 claim that PartyUserInfo IDs are ConditionNum. New focused report §17 is authoritative for this correction.
- No production C#, DB or resources changed; no build, deployed DB, Server startup or live Client test. Next: active Type9/Type10 producer correlation, D050 vector/type12/type15 trace, optional CTRLobbyUI listener and live SP output before serializer work.


## 2026-12-29 — G01 ConditionGroup dependency graph and CTRLobbyUI listener lifecycle

- Re-read helper 0x141721760: it consumes a two-DWORD key tuple, inserts/associates first key into resource-context +0x20 and second key into +0x10, and calls 0x14171C890 for nested associations. The ConditionGroup tuple corresponds to fdConditionNum/fdGroupNum; primary GroupNum map +0x00, ConditionNum aggregate +0x20, GroupNum aggregate +0x10. GroupList full map +0x30 / membership +0x60 remains separate.
- Type10 0x14171B280 clones a 0x50 record from resource +0x20 into stateContext +0x10 then calls 0x14171B4B0. 0x14171CC30 extracts DWORDs at pointer entry +0x04 from clone+0x08 pointer-vector.
- B4B0 walks those linked DWORDs, builds reciprocal relations in stateContext +0x00/+0x10, adds the current condition ID to each relation structure, and sends operation9 for each linked ID.
- Operation9 -> 0x14172C8A0 maintains D60 relation/configuration maps. D050 0x14172D050 filters related record pointers via 0x14171C9E0 (selector 0x51 in inspected branch), calls evaluator 0x14172DC30, and may populate replay map +0xD50 or dispatch additional op15/op12 according to state/mode flags. No business meaning assigned to pointer-vector DWORDs or selector 0x51.
- PartyUserInfo's direct op1 route remains as §17: its four ID/value pairs call D9D0/D050; this is not Type10. These B4B0 facts document the distinct dependency-graph population path, not a direct replacement interpretation.
- Optional listener: CTRLobbyUI+0x2D00 nested +0x30 has many callback slots (+0x40, +0x88, +0xA0, +0xD0, +0x160/+168/+170/+178/+180, +0x1D8/+1E0) across lifecycle/control paths. Method 0x14123CA65 copies CTRLobbyUI+0xF90+0x50 and selected descriptor+0x50 into listener+0x38/+0x3C when non-null and stores listener in owner +0x2C80+0x18. Destructor clears listener container; direct non-null writer/registration still not found. No proof it owns Atelier Event Map.
- No Server C#, DB/resource changes; no build, DB runtime or live Client test. Next: resolve D60 outer rule population for four PartyUserInfo ids; trace owner/container insertion for CTRLobbyUI+0x2D00; obtain live PartyUserInfo SP body/sample rows before serializer.


## 2026-12-29 — G01 root-28 ConditionGroup primary-row gap

- D60 state-context constructor 0x14172C210 initializes D60+0 root-map sentinel and stores CMissionMsgDispatcher singleton 0x142B648D0 in D60+0x10. D60+0x10 is a backpointer, not an index; ResourceContext is obtained through dispatcher+0x08.
- PartyUserInfo Type1 route D9D0 passes the same ID to D050. D050 searches root map at [D60+0] by R15D; root miss branches to 0x14172D4DB and skips the per-root child/dependency loop at 0x14172D190.
- Type9 case 0x141722A0B calls C8A0 with D60 context + GroupNum. C8A0 follows D60+0x10 -> dispatcher -> dispatcher+0x08 ResourceContext; searches primary ConditionGroup GroupNum map at ResourceContext+0; reads retained row fdType at row+0x08; uses this fdType as key to create/use D60+0 root entry.
- ConditionGroup loader 0x14171E53A–0x14171E5F9 retains the first primary row per fdGroupNum; duplicate group rows skip the primary-map insertion at 0x14171E58C but still pass through helper 0x141721760 for secondary indexes.
- Resource blob 153ac214aa96134edf33c6b3d32bf4758f303804: fdType27 9 rows / all primary groups3691–3699; fdType28 9 rows / zero primary, all secondary in those same groups after primary fdType27; fdType48 37 rows /16 primary; fdType93 35 rows /19 primary. Total rows 48,017 across 10,137 groups.
- Static consequence: through current Type9->C8A0 creator, root28 cannot be created from any retained primary GroupNum row; PartyUserInfo operation1 can increment counter28, but D050 has no root28 to traverse and skips the root-specific dependency loop. This is a strong config/code-path discrepancy candidate, not yet proof of live UI failure; alternate root writers, installed resource revision and actual runtime D60 roots remain open.
- No Server C#, DB, Client resource changes; no build, DB runtime or Client test. Next: audit every alternate write/copy into D60+0; trace root-miss final effects; confirm installed resource identity and collect live SP body/results before serialization work.


## 2026-12-29 — G01 PartyUserInfo D60+0 alternate-writer audit

- Re-materialized Library `trgame_unpacked(1).exe` and revalidated SHA-256 `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4` against the binary used by the focused report.
- D60 lifecycle: Mission dispatcher singleton `0x142B648D0` allocates a 0xD60 context at `0x1417222D1` and calls constructor `0x14172C210` at `0x1417222F6`. Constructor creates D60+0x00 root-map sentinel and stores the dispatcher pointer at D60+0x10.
- Type9 switch route `0x141722A0B–0x141722A27` calls C8A0 with D60+GroupNum. C8A0 reads the retained primary ConditionGroup row's fdType and creates/inserts the root keyed by fdType into D60+0x00 at `0x14172CAE0`. Full .text direct E8 xref scan found only that direct C8A0 caller (`0x141722A27`).
- Disambiguated other direct generic-tree insertions: `0x14172D025` inserts into D60+0xD20; `0x14172D6C0` inserts into D60+0xD50 replay map; `0x141733058` is a stack-local tree; `0x1417334D1` updates a caller-supplied temporary map after root lookup. No other direct D60+0x00 root insertion was identified in the inspected code.
- D050 root miss: branch `0x14172D4DB` skips the per-root loop at `0x14172D190`, but may still emit outer operation 15 via `0x1417224E0` and populate replay map D60+0xD50; later replay path emits type 16. Do not describe root miss as a total no-op.
- Current Research ConditionGroup blob `153ac214aa96134edf33c6b3d32bf4758f303804` has nine fdType28 rows, all secondary; zero retained primary rows. Thus Type9/C8A0 cannot create root28 from this table. This strengthens the static candidate but is not a live blank-Atelier diagnosis.
- Next: trace Type10/B4B0 -> operation9 GroupNum production for groups 3691–3699; verify installed Mission resource identity; separately finish PartyUserInfo nested row/footer semantics before any serializer or new DB schema work. No production C#, SQL/DB, Client resources, build or live Client test changed/performed.


## 2026-12-29 — G01 root-28 candidate reclassified; Type10 context separated

- Decoded Research GroupList UTF-8 and MissionInfo UTF-16LE; GroupList maps missions 70–78 to GroupNums 3691–3699. GroupDesc labels the groups as contribution-point acquisition for Chaos War maps. MissionInfo describes Chaos War participation and retains the 2021-01-01 window.
- The nine ConditionGroup 3691–3699 rows are primary Type27, Type0, then secondary Type28 with contribution thresholds. Absence of primary Type28 is consistent with this layout and is not evidence Atelier requires a root28. Do not use this legacy mission family to explain the 2025_atelier blank Event page.
- Corrected Type10 understanding: dispatcher case at 0x141722A31 calls B280 using dispatcher+0x18 context; B280 clones the condition aggregate and B4B0 builds GroupNum↔condition-key relations using stored row pointers. It is separate from D60 dispatcher+0x10 / Type9 C8A0. B8F0 is later invoked by a separate dispatcher branch and emits outer op0x15 (21); it is not Type9.
- C8A0 direct root creation still has one direct caller at 0x141722A27. This remains static analysis only.
- Next work must stop tracing groups 3691–3699 and return to PartyUserInfo nested row/footer contract plus Atelier-specific calls/resources. No C#, SQL/DB, Client resources, build or live Client test changed/performed.

## 2026-12-29 — G01 Atelier TeamIndex / PartyType crosswalk

- New report: reports/R188607/G01_Atelier_2025_PartyType_TeamIndex_Crosswalk.md.
- Research eventchannelgameroomui.data entry 8 is Atelier with TeamIndex1=148. Client parser 0x1401D5389–0x1401D53A9 stores the WORD at object+0x3BFC; room-count consumers 0x1401D66BA–0x1401D66EA and 0x1401D8748–0x1401D877C use base and base+1. This supports current pair 148/149 in room-index context.
- Historical cross-check: Last Chaos GameRoomUI uses base127 and Winter2024 Scenario says Devil127/Angel128. Atelier Scenario retains 127/128, so treat as copied/legacy until a direct TeamJoin callback proves consumption.
- Type47 PartyType comparator independently accepts 148/149; ItemPoint file has four PartyType148 rows only. Do not treat absence of 149 in that one file as invalid.
- Server stale-data risk confirmed: TryLoadExistingParty reads most recent UserCompetitionEventPartyInfo by UserNum only (no event filter); LoadPartyOntoAccount applies positive row as override. EnsureDefaultSubParty returns first configured mapping or 0. A logged 149/0 can be a persisted old row or login value; do not seed EventType34 from it until source resolution is known.
- Closed false lead: CTRLobbyUI callback uses [CTRLobbyUI+0x2D00] then child+0x30; previous +0x2D30 stores are unrelated direct members. 0x14123BD70 writes null during cleanup, not registration. Listener writer remains unresolved.
- No C#, SQL/DB, Client asset, build or live test changed/performed.


## 2026-12-29 — Type47 Atelier constructor bounds and separate Renewal parser verified

- Re-disassembled EXE at constructor 0x14016BB50 and gate helper 0x140D3F510. Type47 factory 0x14105AD25–0x14105AD49 allocates 0x308 and calls this constructor; strings identify 2025 Atelier Lobby and TeamJoin GUI paths plus Atelier_Leaflet resource.
- Constructor writes +0x1E8=34 (0x22), +0x1EC DWORD=0x00960093 (low WORD 147, high WORD 150), and +0x1F4=386 (0x182).
- Activation 0x14016CCC0 calls Gate helper 0x140D3F510 at 0x14016CCDF. Gate reads NetClientManager+0x9788, rejects <=147 and >=150 from this+0x1EC/+0x1EE; only PartyType 148/149 passes.
- Type47 method 0x14016E940 reads [this+0x1E8] at 0x14016E98A and inserts the DWORD as a key into manager +0x96F0 through helper 0x14015FB90. Value 34 agrees with Server useCompetitionEvent=34; do not equate this to a DB row without schema/SP evidence.
- Generic Renewal parser 0x1401E9A0D–0x1401E9AE6 and global PartyTypeMin/Max fields +0x0C/+0x0E are separate. Research Renewal data only has old ranges 90–105 for 2022/23; Type47 helper does not read that global.
- This upgrades the 148/149 conclusion from a room-index/gate-range crosswalk to direct Type47 constructor+Gate evidence. TeamIndex1 direct transfer into PartyType remains unproven. Scenario's 127/128 cannot be the active Type47 PartyType pair.
- No C#, SQL, DB or Client resource change; no build, server runtime, DB runtime or live Client test.



## 2026-12-29 — G01 TeamJoin RandomJoin opcode separated from PartyJoin

- Followed the `RandomJoin` action literal at 0x140D4FCEA through callback 0x140D50740 to packet builder 0x140739F50. Builder writes WORD 0x00CF at 0x14073A165 and passes the frame to 0x1406E8F90.
- R188607 TSV confirms 207=QUICK_JOIN_REQ; 220=COMPETITION_EVENT_PARTY_JOIN_REQ. The RandomJoin path is therefore not evidence for the PartyJoin request body or PartyType.
- `SelectJoin` at 0x140D51AA2 is only traced to generic GUI action descriptor registration through 0x140048500/0x1416D6C70; outgoing request unknown.
- Current Server PartyJoin handler does not read PacketReader fields and uses stored-procedure state. This is compatible with server-selected PartyType but is not enough to claim the Client 220 request is empty.
- Next: find real opcode-220 Client callsite/body and SelectJoin consumer, then correlate PartyType login/persisted-row source. Do not mutate DB or copy QUICK_JOIN fields into PartyJoin. No code/DB/build/live test.


## 2026-12-29 — G01 main DB reference availability and read-only PartyJoin discovery

- Inspected database/reference-dumps/README.md. The main tr_game_db SQL payload is unavailable in the repository; only an LFS pointer is present (declared size 175,143,181 bytes; object SHA-256 0777dd38e1bfa7884d05abf82eb3d3a7f5f82439f265d2390d94b5e1d0a08076).
- The accessible 2026-09-23 SQL export is tr_game_db_log only: 6,480 bytes, eight log-table definitions, no PartyJoin or PartyUserInfo procedure body.
- Existing G01 readonly SQL only inspects PartyInfo/PartyUserInfo and selected legacy tables. Added database/diagnostics/G01_Atelier_PartyJoin_ReadOnly_Discovery.sql to list routine definitions/signatures, event/party/subparty tables/columns, and conditionally read existing PartyType/SubPartyType and PartyPoint rows.
- Diagnostic uses INFORMATION_SCHEMA, SELECT, and session-scoped PREPARE only; no persistent DB rows/objects are changed. No 148/149 seed or schema migration is justified yet.
- Next: execute diagnostic on active DB; export SHOW CREATE for actual PartyJoin/PartyUserInfo routines and all result sets; reconcile event discriminator and stale-row scope; only then derive current R188607 DB/handler contracts. No production C#, live DB, build or Client runtime change.


## 2026-12-30 — Live Atelier DB contract integrated; R188607 membership lookup scoped

- User supplied live MariaDB 10.4.28 procedure bodies/signatures and Competition Event table schema/data. Full report: `reports/R188607/G01_Atelier_Live_DB_Procedure_Contract_2026-12-30.md`.
- PartyJoin is server-assigned: it selects the least-populated GameDataCompetitionEventInfo row for the active EventType, then optional least-populated SubParty, invokes AfterProcess and returns rewards then PartyType/SubPartyType. The reported EventType-34 target lookup has columns but no rows.
- `UserCompetitionEventPartyInfo` has no fdEventType; previous R188607 C# precheck queried latest user row without event scope, unlike the SP's own membership predicate. Updated `CompetitionEventHandle.cs` to use an EventType-filtered JOIN to EssenCompetitionEventInfo for R188607 PartyJoin/login lookup and the SP-error fallback. Other profiles retain the legacy resolver.
- Live PartyUserInfo SP returns all event rows with PartyType/EventType and no ORDER BY. R188607 now chooses header SubPartyType from active EventType+PartyType while preserving all rows for the Client collection; it clears the account SubPartyType to zero when the active result has no subparty. Other profiles retain the old overload.
- DB mapping output has no SubParty mapping for main PartyType 148/149. No SubParty IDs or EventType-34 seed rows were invented.
- Supplied `usp_competitionEvent_addPoint` team-aggregate branch lists EventTypes 1,3–15, not 34. For 34 it increments only the user's point/accPoint; another verified Atelier team-point producer is required.
- Added live DB contract report, read-only EventType34 status SQL and source acceptance test. No DB rows/settings/procedures changed; no Release build or live Client test.


## 2026-12-30 — PartyJoin fallback profile-isolation correction

- Follow-up source inspection found the shared PartyJoin exception catch path also needed the same profile gate as the main pre-check.
- It now receives `eventScopedLookup`; R188607 uses TryLoadExistingPartyForEvent, while other profiles use TryLoadExistingParty.
- Commit: `5ae32d32af8f2c15dae30e470d1a9ee388b4f65b`.
- Updated source-level acceptance test for both branches. Test not run; no build/runtime result claimed.

### 2026-12-30 — EventType 34 is a new-Client contract; strict Type47 state provenance

- User's explicit requirement: EventType 34 is defined by the new R188607 Client; its absence in the older Server/DB is expected and is the compatibility gap to implement, not a reason to reject or renumber 34.
- Client proof: Type47 constructor `0x14016BB50` writes `this+0x1E8=34`; Gate `0x140D3F510` accepts only PartyType 148/149. Research resource `essencompetitionevent_itempoint.txt` (blob `c09f2a1c6b14c18e4502396b421df2be046a4ef8`) maps PartyType 148 items 132388/132394/132400/132406 to 100/1000/10000/50000 points; all have `fdAddSeasonPassPoint=false`.
- Legacy generic reward resource audit: JoinRatioReward only EventType10; WinnerReward EventTypes0–19; PointReward EventTypes1–25 (34 in later column is a reward level, not EventType); no Type47 proof that these reward procedures are used by Atelier. Do not seed reward IDs or `fdGroup` from unrelated events.
- Supplied live `usp_competitionEvent_addPoint` updates user point for 34 but its team aggregate whitelist excludes 34. Read-only SQL now searches INFORMATION_SCHEMA routines, triggers and events for actual callers; next export the exact deployed procedure and trace the real item-point producer before writing a reversible migration.
- Source commit `1d96d0bcad9321cede618716e58b25d85bbf11c7`: R188607 login hydration, PartyUserInfo request, and login replay now revalidate active-event membership; no current-event row clears stale PartyType/SubPartyType; scoped SubParty zero no longer falls through to global legacy mapping. Other profiles retain prior behavior.
- Acceptance test extended but not executed. No Release build, DB mutation, server startup or live Client test.
- Next: trace Type47 PartyJoin/UI consumers and DB routine producer references for the four item IDs; derive exact EventType34 Essen/GameData rows and point aggregate semantics; identify whether the generic reward SPs actually back this Client's UI. Keep reward seed and SQL procedure rewrite blocked until grounded.

### 2026-12-30 — ItemPoint file is loaded at Client startup; consumer still unproven

- Client executable SHA-256 `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`: ItemPoint path string is passed from startup resource setup at `0x141907842` to dispatcher `0x140CE5200`, which calls dedicated parser `0x140CE2E40` at `0x140CE5622`.
- Parser reads lines, performs three integer conversions and inserts 12-byte records. Research file blob `c09f2a1c6b14c18e4502396b421df2be046a4ef8` confirms item IDs 132388/132394/132400/132406 → 100/1000/10000/50000 for PartyType 148; fourth flag false on all rows.
- Proven: startup loading and record insertion. Not proven: exact getter/read-side callsite, field-to-column mapping, fourth flag semantics, outgoing packet/DB award path. Packet enum strings `POINT_ADD_USE_ITEM_REQ`, `CONTRIBUTE_ITEM_LIST_REQ`, `ACC_TEAMPOINT_REQ` are not enough to assign Type47 ownership.
- Next: xref the resource manager's read path and trace use of PartyType148/item IDs to outgoing packet. Only then patch Server handler/DB aggregate.

### 2026-12-30 — Correction: Atelier EventType34 score is personal, not team-based

- User clarified that Atelier has no team/faction split; ItemPoint scores are individual player points. Earlier references to a missing EventType34 team aggregate, team-point producer, two teams, or PartyType148/149 as two teams are withdrawn.
- `usp_competitionEvent_addPoint`'s user-level `UserCompetitionEventPartyInfo.fdPoint/fdAccPoint` update is the relevant legacy path to investigate. Its missing team aggregate update for EventType34 is not a defect for Atelier and must not be patched as a team score.
- Do not seed GameDataCompetitionEventInfo/GameDataCompetitionEventSubParty aggregate point totals for Atelier absent contradictory Client evidence. Do not infer that PartyType149 is a second team; its precise role remains unproven.
- Next: trace ItemPoint consumer to personal-score request and confirm whether the four ItemPoint rows feed `usp_competitionEvent_addPoint` or a different personal-score handler; then derive personal point/reward thresholds from Type47 UI/Client resources.

### 2026-12-30 — ItemPoint map first runtime presence consumer located

- Confirmed loader ownership: 0x140CE5200 calls 0x140CE2E40 at 0x140CE5622 with the same resource object in RCX. Parser stores its map at this+0x160 (R14 is the incoming RCX plus offset 0x160 for the map container).
- In accepted row processing, parser executes three integer conversions (first and second DWORDs, third WORD widened into the 12-byte record at offset +8). It stores the first two converted values together in bytes +0..+7 and the third at +8..+11. The Research CSV header orders those first three numeric columns as fdItemNum,fdPoint,fdPartyType; the final fdAddSeasonPassPoint boolean is not converted/stored by this parser path. This maps the record layout to ItemNum/Point/PartyType by source-column order; the boolean's consumption elsewhere is still unresolved.
- First runtime consumer/presence gate: helper 0x140CE6B60 checks candidate object's [object+0x160] != 0 at 0x140CE6C1D. It then checks the candidate's WORD at +2 against one caller-provided DWORD list and its DWORD at +0x9C against another list; only candidates satisfying both list predicates are appended to the caller's output pointer vector. It does not dereference the ItemPoint map records or read the numeric point field.
- Caller found at 0x14011C646: calls 0x140031CD0 to obtain the object passed in RCX, supplies a separate array at [r14+0x14B0] and two temporary value ranges, then invokes 0x140CE6B60. The caller function builds/filters a pointer list; its domain labels and the semantics of the +2/+0x9C fields are not assigned yet.
- Proof boundary: startup parse + map population + one runtime non-null/presence filter are now proven. No evidence yet that the four ItemNum entries are looked up to obtain their point values, no proven fourth-flag use, no outgoing packet builder from this path, and no Server dispatch linkage. Packet enum-name strings remain insufficient. Do not modify the award handler or usp_competitionEvent_addPoint until the actual point read and packet callsite are found.
- Next: resolve caller 0x14011C050 and the object collection at +0xF8/+0x100 in 0x140CE6B60; search for an actual lookup/dereference of the table records (not merely +0x160 non-null), then follow any item award call to the Client packet builder and R188607 dispatch.

### 2026-12-30 — Qualification of the first runtime filter lead

- Correction to the prior wording: the fact that `0x140CE6B60` tests `[candidate+0x160] != 0` does **not** prove that this member is the ItemPoint map. The parser `0x140CE2E40` separately uses its own `this+0x160` as the ItemPoint hash-map object, but equivalence of the parser object class and the candidates scanned by the filter is not proven.
- `0x140031CD0` returns a function-local/thread-safe singleton rooted at `0x14298A2E0`; first-time initialization calls `0x140CBDAA0`, which initializes a broad global registry/root (vtable pointer installed at `0x141E80C70`). `0x140CE6B60` scans the pointer range `[root+0xF8, root+0x100)`; candidates with a non-null member at +0x160 must also match two supplied filter arrays: WORD `[candidate+2]` and DWORD `[candidate+0x9C]`. `0xFFFFFFFF` is a wildcard in either array. The helper only appends candidate pointers; it does not inspect any 12-byte row or `fdPoint`.
- The only caller found for `0x140CE6B60` is `0x14011C646` inside `0x14011C050`. That caller's owning UI/control parser includes names such as `Position_All`, `RareGrade_All`, `NextPosition`, `PrevPosition`, `AllOffBtn`, `UserInfo DlgBtn`, `CharSelect DlgBtn`, and `ItemInfo Btn`; `0x14011C050` processes integer filter vectors stored at object offsets +0x1568/+0x1570 and +0x1580/+0x1588. This is consistent with generic item/resource-list filtering, not evidence of a Type47/Atelier score-award path.
- Current safe label for this branch: **generic resource-object presence/filter lead only**. Withdraw any interpretation that it has already proven an ItemPoint consumer. The startup parser/map population remains proven independently.
- Next: resume at actual read access to the 12-byte map records (keyed by ItemNum) and/or direct code xrefs to packet-name constants. Do not use `0x140CE6B60` as the score getter or attach it to Atelier unless another callsite proves the connection.

### 2026-12-30 — ItemPoint raw Client request route added (capture-only)

- Native Client raw names/IDs: 1150 POINT_ADD_USE_ITEM_REQ; 1303 POINT_ADD_USE_ITEM_ACK; 1258 POINT_ADD_USE_ITEM_FAILEDACK; 1739 CONTRIBUTE_ITEM_LIST_REQ; 472 CONTRIBUTE_ITEM_LIST_ACK; 1224 ACC_TEAMPOINT_REQ.
- Important opcode basis: Client TSV values are raw Client wire IDs. `R188607OpcodeTable` translates supported raw IDs to legacy internal logical handler IDs. These ItemPoint/Contribution/ACC TeamPoint IDs have no active legacy map entry. Do not add them to old logical enums by guessing.
- Added `CompetitionEventItemPointR188607Handle` plus raw-before-logical dispatch for 1150/1739/1224. It captures opaque decrypted frame bytes for R188607 and emits no ACK or DB mutation.
- ACC_TEAMPOINT_REQ remains unclassified and is not treated as an Atelier team score. No team model or score aggregate is introduced.
- Added static acceptance script `tools/tests/r188607_competition_event_itempoint_raw_capture_acceptance.js`; not executed. No build/client test occurred.
- Next: obtain actual client capture for raw 1150 and 1739; decode exact body/ACK record layouts; then design personal `fdPoint/fdAccPoint` update and ACK only from that evidence. Do not use raw 1224 to create Atelier team persistence.
### 2026-12-30 — Raw 1150 request body statically decoded

- Client builder `0x14070DA90` initializes raw 1150 via `0x1406BB240`, serializes incoming EDX as DWORD 0 and literal DWORD `1` as DWORD 1, then sends via `0x1406E8F90`.
- Wrapper `0x140F23050` requires the EDX argument to be positive, gets send context via `0x14003B050`, and calls builder with the same value. Raw 1150 body is therefore exactly 8 bytes: Int32 arg0 (meaning not yet identified) + Int32 1.
- Registration call near `0x14074BF4F` supplies constants 0x47E (1150), 0x4EA (1258), and 0x517 (1303), supporting request/failure/success packet ID relationship. Do not infer parameter semantics beyond IDs.
- Capture adapter decodes/logs arg0 and arg1 at packet offsets 2 and 6 only for raw 1150 and flags an eight-byte body with arg1==1. Raw1739/raw1224 remain opaque. No ACK/DB mutation.
- Next: resolve callback data source for wrapper `0x140F23050` and prove whether arg0 is ItemNum from the ItemPoint config. No build or live Client capture yet.
### 2026-12-30 — Raw1150 ItemNum semantics and Competition Point Potion gate confirmed

- UI action/type 0x00B2 at 0x140F1D62F obtains current PartyType WORD from NetClientManager+0x9788 and selected ItemNum DWORD from [RDI+0x1C]. It calls `0x140CBF290(manager, itemNum, partyType)`.
- `0x140CBF290` performs a 12-byte map row lookup: DWORD row+0 compared to ItemNum; WORD row+8 compared to PartyType. It does not read DWORD row+4 (the point amount).
- Match => `MSG_USE_COMPETITION_POINT_POTION_CHECK` / message ID 0xE12; no match => `MSG_USE_COMPETITION_POINT_POTION_NOT_EXIST` / 0xE13. Confirms Competition Point Potion gate.
- Selected ItemNum is passed into callback wrapper 0x140F23050, which passes the same positive Int32 into builder 0x14070DA90. Builder emits raw 1150 body [Int32 ItemNum, Int32 literal 1]. Capture handler now logs `itemNum` and `arg1`, while leaving ACK/persistence pending.
- Caveat: parser loader dispatcher caller at 0x1419086D2 passes a different singleton (0x142AEF400 via 0x1415CD200) than lookup helper's manager singleton 0x14298A2E0 via 0x140031CD0. Row layout/key contract matches, but direct map-instance identity is not proven; report records the discrepancy.
- Server action must validate active EventType34, allowed PartyType/config, ItemNum, event window, count semantics, replay/duplicate behavior; then apply personal fdPoint/fdAccPoint. No team aggregate logic.
- Next: trace raw 1150 ACK body and Server-side item-use reward semantics; resolve which resource registry is populated for lookup helper. Raw1739 and raw1224 still opaque/unclassified for Atelier.
### 2026-12-30 — Correction: ItemPoint parser and Potion lookup share one singleton

- The parser and Potion lookup use the same singleton `0x14298A2E0`. Startup owner `0x141906630` calls `0x140031CD0` at `0x1419077B9`, saves the result to RBX at `0x1419077BE`, then passes `RCX=RBX` to dispatcher `0x140CE5200` at `0x1419086D2`. Parser `0x140CE2E40` populates map at `this+0x160`.
- UI lookup at `0x140F1D648` obtains the same `0x140031CD0` singleton and calls `0x140CBF290`, which searches that ItemPoint table by `(ItemNum, PartyType)`. The previous note naming singleton `0x142AEF400` for the parser was a mistaken caller attribution and is withdrawn.

### 2026-12-30 — Raw 1303 success-ACK parser decoded

- Client receive dispatcher `0x1406C7380` sends raw1303 to parser `0x14079E780` through jump table `0x1406E5B88`. Parser reads 13 bytes: three Int32 values then one status byte. Raw1258 has no dedicated entry in this receive table and reaches generic default `0x1406E59D7` (only this dispatcher table is covered).
- status4 branch `0x14079E818`: uses opaque key EBX from string helper, adds DWORD0 and DWORD1 to two slots (+0/+4) of keyed pair store at response object+0x96F0; then calls `0x140721370` with DWORD2 and vtable +0x21B8 with DWORD0.
- status0 branch `0x14079EADA`: uses opaque key derived from string lookup and helper `0x1407DAEA0` to add DWORD0 to both pair slots (+0/+4) in +0x96F0; sends raw1280 PARTY_INFO_REQ (no body), calls `0x140721370` with DWORD2, then vtable +0x21B0 with DWORD0.
- `0x140721370` sends raw542 GET_AVATAR_ITEM_ONE_REQ with Int32 DWORD2. Keep it labelled AvatarItemOneArg until sample/dataflow proves it is the original ItemNum.
- Other status invokes virtual slot +0x21C0. No runtime ACK sample. Do not assume DWORD0/DWORD1 are fdPoint/fdAccPoint or infer status0/status4 business names; pair key and semantics are still open.
- Next: trace readers of the +0x96F0 pair store and virtual slots +0x21B0/+0x21B8/+0x21C0 to map fields and key. Then identify raw1258 behavior. Only afterward design personal-score SQL/ACK path; never use team aggregates.
### 2026-12-30 — Raw327 proves the EventType-keyed personal point pair (supersedes prior unknown-field wording)

- Client raw327 `eServer_COMPETITION_EVENT_PARTY_USER_INFO_ACK` is mapped raw327→logical358. Server serializer writes row order: `eventType` byte, `point` Int32, `accPoint` Int32, rewardLevel Int32, season reward level Int32, reserved Int32.
- Client raw327 parser `0x14079CC00` reads PartyType/SubPartyType separately into `[+0x9788]/[+0x978A]`, then uses each row's eventType byte as key into pair store `+0x96F0` and copies `point` / `accPoint` into pair slots +0/+4. `useCompetitionEvent` (`0x141CD8B38`, helper IAT `0x141C67320`) is the active EventType key. It is not PartyType/SubPartyType.
- Type47 UI `0x14016E940` reads EventType 34 from `this+0x1E8`, looks up the same keyed pair, and uses the first DWORD as its displayed point count.
- Consequently raw1303 status4 adds DWORD0→personal fdPoint and DWORD1→personal fdAccPoint; status0 adds DWORD0 to both. The business status meanings remain unresolved. Raw1303 DWORD2 is passed to GET_AVATAR_ITEM_ONE_REQ and is only labelled InventoryRefreshItemArg pending proof that it equals request ItemNum.
- `usp_competitionEvent_addPoint(userNum,point)` matches status0 arithmetic (personal fdPoint/fdAccPoint both +point); it is a candidate path only, not yet confirmed as raw1150 producer. No DB/SP changes made.
- Next: trace which Client confirmation outcome/status produces raw1303 status0 or 4, identify whether status4 sets a distinct accumulator rule, and find Server inventory consume/delete routine for ItemNum before implementation. Do not use team aggregate tables.

### 2026-12-30 — Raw1150 inventory consumption audit (no persistence primitive proven)

- `ItemHandle.Handle_GetAvatarItemOne` → `getAvatarItemOne` → `usp_getAvatarItem` is read-only inventory refresh; it reads rows from `tblAvatarUser`/`tblAvatarUserCharacter`. `m_count<=0` only triggers in-memory stale-cache removal before ACK.
- `CActiveItems.useItem()` decrements only `NetItemInfo.m_count` in an in-memory dictionary; `deleteItem()` / `updateItemCount()` are cache-only. Do not use these as DB consumption.
- `usp_getActiveFuncItem` calls `usp_deleteUserItemList` in its expired-item cleanup branch using a temporary table of expired items. That is not proof of a normal Potion-consume contract.
- Domain-specific procedures `usp_useShoutItem`, `usp_useExtraAbilityItem`, and `usp_shu_useItem` are not validated for Atelier and must not be copied without matching Client/DB proof.
- R188607 raw2064 `USE_ITEM_BY_BUTTON_REQ` maps to logical1121 but has no direct ClientConnection switch case, no PackedAckMap entry, and no LobbyUnhandled case; it falls to unhandled. This generic request is not the Type47 raw1150 Potion request.
- Added read-only diagnostic `database/diagnostics/G01_Atelier_ItemPoint_InventoryConsume_ReadOnly.sql` to discover live inventory deletion routines/triggers and relevant definitions. No DB access or mutation occurred in this session.
- Keep raw1150 capture-only. Next: obtain live MariaDB routine output for `usp_deleteUserItemList` and procedures that modify `tblAvatarUser`/`tblAvatarUserCharacter`; trace status0/status4 producer and confirm raw1303 DWORD2 identity; then design one atomic personal-score+inventory transaction. No team aggregate logic.
### 2026-12-30 — Read-only inventory diagnostic expanded to exact ItemPoint IDs

- The SQL diagnostic now queries `tblAvatarItemDesc` for four Potion ItemNums and scans both `tblAvatarUser` and `tblAvatarUserCharacter` for their `fdCount`, `fdUserNum`, and item key. This identifies descriptor class and actual inventory backing without changing data.
- The `tblavataritemdesc.txt` Research asset is 60MB and encoded fetch exceeded the file-tool message limit; UTF-8 fetch is unavailable for its encoding. Do not claim item classification from it. The live DB metadata query is the next authoritative practical check.
- Run `database/diagnostics/G01_Atelier_ItemPoint_InventoryConsume_ReadOnly.sql` against active `tr_game_db` and capture the result sets plus `SHOW CREATE PROCEDURE` for any routine found to modify these tables. Keep all queries read-only.
### 2026-12-30 — Raw1303 DWORD2 is confirmed as inventory-refresh ItemNum

- `0x140721370` sends raw542 `eServer_GET_AVATAR_ITEM_ONE_REQ` with DWORD2 as its only Int32 body.
- Server raw542→logical1324 mapping is present in `R188607OpcodeTable.cs`; ClientConnection dispatches logical1324 to `ItemHandle.Handle_GetAvatarItemOne`.
- `Handle_GetAvatarItemOne` reads one Int32 ItemNum and invokes `getAvatarItemOne` → `usp_getAvatarItem`; procedure reads both `tblAvatarUser` and `tblAvatarUserCharacter` inventory state. So raw1303 DWORD2 is an inventory-refresh ItemNum selector.
- Exact equality with raw1150 request ItemNum remains unproven; do not yet use field2 as a deletion key without validation.
- raw1258 still lands on the examined receive dispatch default/log path `0x1406E59D7`; no dedicated parser body discovered.
- Next: keep status0/status4 reason unresolved; get live read-only DB routine/trigger output and prove raw1150 consumption path before implementing atomic item consume + personal-score update.
 
### 2026-12-30 — EventType34 personal AddPoint procedure crosswalk

- Read the full user-supplied MariaDB routine export `ข้อความที่วาง (1)(8).txt` (Library search/read ref `turn22file0`; created 2026-12-29) and traced the complete `usp_competitionEvent_addPoint(userNum,point)` control flow.
- With active EventType 34 and an existing user membership row whose PartyType matches `EssenCompetitionEventInfo.fdEventType=34`, the procedure bypasses the daily-cap branch (which enumerates 4,6–15) and executes the ELSE update of personal `fdPoint += point` and `fdAccPoint += point`. Its subsequent aggregate block enumerates 1,3–12,15 and therefore does not execute for 34.
- This confirms that the old aggregate whitelist omission is intentional/compatible with a personal score and must not be patched to add EventType34. No team aggregate update is needed.
- Also inspected supplied `usp_competitionEvent_pointReward`: `fdGroup=1` selects aggregate GameData point; non-group selects personal UserCompetitionEventPartyInfo.fdAccPoint. Whether the Atelier reward Client path uses this procedure is not proven; reward rows/fdGroup must not be seeded from this alone.
- `usp_competitionEvent_addPoint` does not consume inventory and contains no explicit transaction. It is not a complete raw1150 solution. Raw1303 status0 arithmetic matches its personal update, but status0's business condition and the raw1150 status choice remain unproven.
- Added focused report `reports/R188607/G01_Atelier_EventType34_Personal_AddPoint_DB_Crosswalk_2026-12-30.md`. No production code/SQL changed; no DB mutation, build, runtime, packet capture or live Client test.
- Next: trace Client status0/status4 selection at the raw1150 confirmation callback and virtual slots +0x21B0/+0x21B8/+0x21C0; retrieve live read-only inventory mutation definitions and prove the atomic consume + personal score boundary. Raw1150 remains capture-only.


### 2026-12-30 — ItemPoint acceptance harness parse failure corrected

- Continuation source review found `tools/tests/r188607_competition_event_itempoint_raw_capture_acceptance.js` declared the same top-level `const connection` twice, which makes Node throw a SyntaxError before any assertions execute.
- Removed the redundant declaration and added a guard for the documented EventType34 personal AddPoint DB crosswalk: it must remain personal-only and must not be mistaken for an inventory-consuming raw1150 implementation.
- GitHub source updated directly on the active branch. A local clone/test attempt could not resolve github.com from the execution environment; the GitHub Actions workflow is manual-only and was not dispatched. Therefore no test pass, build, DB mutation, or live Client verification is claimed.
- Next: pursue the raw1303 status 0/4 selector/callback dataflow and wait for read-only live DB diagnostics of Potion inventory backing and persistent delete/consume routines. Keep raw1150 capture-only; no team aggregate.


### 2026-12-30 — Complete raw1150 Client sender chain and raw1303 status dataflow

- Re-materialized the SHA-verified Client executable (SHA-256 9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4) and statically disassembled the relevant callers/callbacks.
- Found action 0x00B2's exact pair check: 0x140CBF290 compares the clicked ItemNum and current PartyType against the loaded ItemPoint map. A matching pair constructs the confirmation action callback at 0x140F23050; that callback reaches the actual raw1150 serializer 0x14070DA90, which writes opcode 0x047E and body [ItemNum:Int32, 1:Int32].
- Confirmed the current four Atelier Potion resource rows use PartyType148 only. The Client gate accepts 148/149, but the four rows do not establish a PartyType149 Potion path.
- Disassembled raw1303: status4 increments the personal point-pair's two values independently, raw542 refreshes the DWORD2 ItemNum, then vslot +0x21B8; status0 adds DWORD0 to both counters under map key 0, refreshes raw1280 plus raw542, then vslot +0x21B0; other nonzero/non4 statuses reach +0x21C0.
- Corrected the earlier over-assigned UI message names: callback lookup constants do not match the indices of MSG_ADD_COMPETITION_EVENT_POINT / MSG_CONTRIBUTE_SUCCESS in the checked stringtable. They remain unassigned until the lookup contract is proven.
- Updated the focused Client report and static acceptance coverage. No server handler or DB SQL changed. No local test/build/CI/live DB/live Client run is claimed. Inventory debit/transaction and which raw1303 status to send remain open.


### 2026-12-30 — Corrected raw1303 Client status-to-message map

- Rechecked the Client's string-table ordinals and found that the first `LANGUAGECODE\tTHAI` header must be excluded. The callback constants therefore match the entries exactly: status0 / 0xB01 = MSG_CONTRIBUTE_SUCCESS; status4 / 0x9F8 = MSG_ADD_COMPETITION_EVENT_POINT (%d); status1 / 0x777 = HS_ERR_UNKNOWN; status2 / 0x3C7 = FAILED_CANNOT_CONTRIBUTE_MORE_TODAY; status3 / 0xB1D = MSG_DRHELL_BATTLE_CANNOT_INPUT.
- Status4 is strongly supported as the ItemPoint Potion success presentation but not yet proven as the required Server status for raw1150. No packet response or production ACK code was changed.
- Expanded the read-only diagnostic with a broader inventory routine name/body sweep, schema-wide triggers and scheduled-event definitions. No candidate routine is called.
- Next: owner-run diagnostics + SHOW CREATE for persistent mutators; then atomicity design for personal AddPoint + Potion debit. Do not add team aggregate.


### 2026-12-30 — raw1150 request-to-response registration traced

- Disassembly of initializer 0x14074BF4F and helper 0x140767300 shows request 0x047E, count=2, and response IDs 0x0517 and 0x04EA. The helper iterates and registers both 16-bit response IDs. The Client opcode-name table identifies raw1303 as success ACK and raw1258 as failure ACK.
- Updated the focused report to replace the obsolete claim that status callback messages were unknown with the exact header-adjusted string-table mappings, and to mark status4 as the strongest raw1150 success candidate (not a confirmed Server contract).
- The expanded diagnostic is read-only and no candidate routine is called. No persistent DB mutation, production handler, local build, acceptance run, or live Client/DB test was performed.
- Next: identify the four Potion descriptors' live inventory location, all persistent mutator procedures/triggers/events, and the atomic transaction owner; then implement/test the personal-score operation. No team aggregates.


### 2026-12-30 — Status4 is the EventType34 pair-update branch

- Re-read parser 0x14079E780: status4 reads `useCompetitionEvent` and uses its integer value as pair-map key; Type47 uses EventType 34. Status0 constructs literal `"0"`, updates pair key 0 only, and requests raw1280 PartyInfo refresh.
- Status0 is not an equivalent success ACK for the Atelier page: only status4 updates the Type47 key-34 personal point pair. This is Client-side behavior; the server raw1150 result implementation remains unverified.
- Updated report, continuity and acceptance guard to enforce the map-key distinction. No production handler or DB mutation was added. No tests/build/live client run claimed.
- Next: user-run read-only inventory diagnostics + exact deployed persistent mutator definitions, then atomic one-item debit + personal score. Do not add team aggregate.


### 2026-12-30 — Additional ItemPoint UI caller and Client parser field-count proof

- Cross-referenced `0x140CBF290`: callers are `0x140F1D648`, `0x1412BFBEE`, and `0x14134909C`, all action `0x00B2` paths. The two additional sites pass ItemNum and PartyType, present the same Potion check dialog and reuse callback `0x140F23050` / raw1150 serializer.
- Parsed `0x140CE2E40`: three numeric conversions feed a 12-byte runtime row; fourth `fdAddSeasonPassPoint` boolean is not parsed/stored in this Client map. Server-side use remains unproven.
- Added acceptance assertions and updated task/continuity/worklog. No Server handler, SQL or DB rows changed; no build/test/live client test performed.
- Next: await read-only DB mutator outputs; resolve DWORD2 identity and server persistence/atomicity. No team aggregate.


### 2026-12-30 — raw1258 receive fallback disassembly

- Revisited the exact raw1258 receive-dispatch table target `0x1406E59D7` in the SHA-verified R188607 Client executable.
- The default branch calls `0x1407608A0` and logs `[%s]Unknown. protocol=%s` (`0x141D48938`) under context `CCommunityClient::dispatchPacket` (`0x141D48960`), then releases the temporary diagnostic buffer through `0x140029E90`. No typed payload field reads or raw1258-specific callback were observed on this dispatch slot.
- This sharpens, but does not overstate, the earlier result: raw1258 is indeed registered/named as raw1150's failure response, yet this examined Client dispatcher treats its slot as generic unknown protocol. It does not prove the response body is empty or that no other subsystem can handle it.
- Updated the focused report, active next-task queue, continuity notes, and acceptance assertion. No production code, ACK serializer, SQL, DB data, or configuration changed. The static acceptance script was updated but not executed; no build, DB mutation, startup, packet capture, or live Client test is claimed.
- Next: keep raw1150 capture-only and obtain the active DB diagnostic output plus exact deployed persistent inventory-mutator definitions before designing the atomic personal score + one-item debit path. No team aggregate.


### 2026-12-30 — raw1258 generic response registry pre-dispatch hook

- Continued the dispatcher trace to `0x1406C7423`: before selecting the raw parser, `0x1406C7380` calls `0x140767240` with `client+0x188` and the incoming raw opcode.
- `0x140767240` checks the response-registration array for that opcode, then clears the matching node's state byte at `node+2` recursively through child nodes. Registration helper `0x140767300` had created the raw1150 request node and raw1303/raw1258 response nodes.
- This qualifies the earlier raw1258 conclusion: generic response-state bookkeeping happens pre-dispatch for a registered response, but it does not read payload fields or select a packet-specific parser/callback. Raw1258 then still hits the `0x1406E59D7` Unknown-protocol fallback.
- Updated focused report, NEXT_TASKS, continuity and static regression assertion. No production code, ACK serializer, SQL, DB data, or config changed. Test/build/live validation not performed.
- Next: obtain the user's expanded READ-ONLY inventory query output and exact `SHOW CREATE` definitions of persistent inventory mutators; retain capture-only raw1150 until an atomic personal score + Potion debit contract is proven.


### 2026-12-30 — User-provided live ItemPoint DB diagnostic analyzed

- Read the uploaded `ผลsql.txt` SQL output using Files retrieval. The descriptor query returned 132388/132394/132400/132406 with `fdCharacter=0`, `fdPosition=178`, and `fdItemKind=69/70/71/72`; the existing delete procedure's exact character predicate therefore routes these to `tblAvatarUser`.
- The ownership union over `tblAvatarUser` and `tblAvatarUserCharacter` returned no rows for these four ItemNums. Current test blocker: no recorded owner/count row for the ItemPoint consumables in either inventory store. Do not fake ownership or run a DML test against absent rows.
- The output confirms InnoDB for both inventory stores, `UserCompetitionEventPartyInfo`, and `EssenCompetitionEventInfo`. Direct table triggers, schema-wide matching triggers and matching scheduled-event result sets returned no rows.
- Reviewed the returned live routine bodies:
  - `usp_deleteUserItem` starts a transaction/savepoint, decrements ordinary inventory in `tblAvatarUser`, deletes a zero-count row and commits.
  - `usp_deleteUserItemList` independently starts a transaction/savepoint and commits its batch decrement.
  - `usp_subtractByType` subtract types 100/400 call `usp_deleteUserItem`.
  - `usp_competitionEvent_addPoint` has no explicit transaction start/commit or nested calls; its EventType34 ELSE branch adds the same supplied delta to personal `fdPoint` and `fdAccPoint`, while its team-aggregate whitelist excludes EventType34. It silently leaves if active setting/membership resolution fails.
- MariaDB's official START TRANSACTION reference confirms that START TRANSACTION implicitly commits any active transaction. Thus the old delete/subtract wrappers cannot participate as nested helpers in the intended atomic item-debit + personal-score transaction.
- Updated both G01 focused reports, NEXT_TASKS, continuity and ItemPoint acceptance assertions. This was documentation/test-guard work only: no production source, SQL migration, DB row, handler, or ACK changed. The static Node acceptance test was not run; no build, AgentServer startup, packet capture, or live Client validation is claimed.
- Next: design a dedicated raw1150 transaction using direct `tblAvatarUser` DML and personal EventType34 score mutation with membership/expiry checks and explicit post-delta verification. A dedicated test account needs one Potion from the normal reversible grant path before consumption can be tested. Maintain raw1150 capture-only and no team/PartyType149 assumptions.


### 2026-12-30 — ItemPoint delete-helper Collection side effects identified

- Followed the complete live `usp_deleteUserItem` body beyond its Inventory UPDATE. It reads `EssenItemCollectionDesc.fdPoint`, adjusts `UserItemCollection.fdPoint`, deletes matching `UserItemCollectionElements`, and decrements `UserItemCollection.fdReleasedItemCount` if an element was removed.
- The first read-only result file did not query these tables for the four Potion ItemNums. A narrow follow-up file was added: `database/diagnostics/G01_Atelier_ItemPoint_AtomicDebit_Cleanup_ReadOnly.sql`. It also captures descriptor `fdType/fdCanStack/fdNotDeleteWhenExpired` and Inventory expiry/count after a normal test grant.
- Added report/task/continuity links and an acceptance guard. No DB writes or production code changes. Do not implement direct inventory debit until the Collection side effects are shown to be irrelevant or are carried into the same outer transaction.


### 2026-12-30 — R188607 raw1303 TX delivery path crosswalk

- Traced `ClientConnection.SendAsync(NetPacket)` → `EncryptPacket(..., true)` → `Profile.Tx.Resolve`. This path would require a selected-profile TX mapping for an ACK that is not currently a logical enum/alias.
- Traced `SendAsyncRaw(NetPacket)` → `EncryptPacket(payload, false)`: it skips the outer TX resolver while retaining normal framing/encryption. This is the correct future raw-wire seam for the verified Client opcode 1303; do not create a fake legacy `Opcodes` member or broad TX mapping.
- The raw send path does not call the normal `ProtocolDump.Tx` hook, so any ItemPoint ACK sender must emit its own explicit outcome log. No current R188607 custom handler used `SendAsyncRaw` in the twelve profile handler files checked.
- Confirmed the request interception currently stays before shared logical dispatch, and the handler itself remains capture-only. The new 13-byte raw1303 serializer and production ACK are intentionally not added until DB atomicity and status values are closed.
- Extended the cleanup read-only SQL with Collection table engines/keys, membership/score row keys, active event flags, EventType34 148/149 definitions and event-scoped user memberships. Updated focused reports, task board, continuity and static guard.
- No local acceptance run, build, AgentServer startup, raw packet capture, live DB write or live Client test was performed. Next: obtain the follow-up SQL output; then implement the single outer DB transaction using only transaction-neutral calls/direct DML, preserving applicable Collection cleanup, and wire a raw1303 status4 ACK only after commit.


### 2026-12-30 — C# DB helper transaction ownership audited

- Read the full `AgentServer.Database.MySqlCommandHelper`: its constructor creates and opens a private `MySqlConnection(Conf.Connstr)`; it has no transaction-injection constructor/property and no `MySqlTransaction` usage. It cannot share one outer transaction across inventory and score commands.
- Existing `CompetitionEventHandle` event-scoped DB queries already use direct `MySqlConnection`/`MySqlCommand`, which is the right foundation for a future raw1150 transaction owner.
- Planned safe shape: one direct connection + one transaction; row-lock and validate membership/Inventory; direct Inventory decrement plus exact legacy Collection cleanup if present; call the transaction-neutral AddPoint stored procedure on the same connection/transaction; verify the expected fdPoint/fdAccPoint deltas; commit; then send raw1303 status4 through the raw-wire sender. Roll back and send no success response if any check fails.
- Added the helper constraint to the reports and a source-level acceptance assertion. No production handler, serializer, SQL migration or DB data was changed. No build or test execution is claimed.


### 2026-12-30 — Normal test Potion grant primitive traced, not called

- From the user-supplied live SQL output, `usp_giveItemByUserNum` reads the descriptor using `fdCharacter,fdPosition,fdItemKind`, then inserts/increments `tblAvatarUser` for the ordinary inventory branch. The known exact tuples are 132388→(0,178,69), 132394→(0,178,70), 132400→(0,178,71), 132406→(0,178,72).
- The grant helper itself starts/commits a transaction. It is acceptable only as a separate pre-test grant, never as part of raw1150's debit+score transaction.
- Added the routine-signature metadata query to the follow-up READ-ONLY SQL and an acceptance assertion. No grant was performed; the exact parameter signature, `fdCanStack` and test user must be confirmed first.


### 2026-12-30 — Live ItemPoint cleanup results and EventType-34 PartyJoin blocker

- User supplied the results from `G01_Atelier_ItemPoint_AtomicDebit_Cleanup_ReadOnly.sql`: descriptors 132388/132394/132400/132406 are ordinary stackable items (`fdCharacter=0, fdPosition=178, fdCanStack=1, fdNotDeleteWhenExpired=0`). One existing `tblAvatarUser` row owns ItemNum 132400 with count 1. No Potion grant is required or performed.
- No matching `EssenItemCollectionDesc` or `UserItemCollectionElements` rows were returned for the four ItemNums, so there is no current Collection point/element side effect to reproduce for these Potion debits. Relevant Collection/event/inventory tables are InnoDB; index metadata supports user+item inventory lookup and user+PartyType membership lookup.
- The active settings are `competitionEventOn=true` and `useCompetitionEvent=34`, but the EventType34 `EssenCompetitionEventInfo` query (PartyTypes148/149) and its membership join returned no rows. The AddPoint routine looks up membership through this join and silently leaves if it cannot find one. A no-error stored-procedure call cannot be used as success evidence.
- Read the exact live `usp_competitionEvent_partyJoin` and `usp_competitionEvent_partyJoin_AfterProcess` bodies from the user SQL upload. The old path chooses `joinPartyType` from `GameDataCompetitionEventInfo` for the requested EventType, optionally resolves a subparty, then reads `EssenCompetitionEventInfo` again before inserting the user membership. Full EventType34 GameData and subparty seed state remains unqueried.
- Routine signatures confirmed from information_schema: `usp_giveItemByUserNum(usernum,pcharacter,position,itemkind,pGiveCount,OUT ret)`; `usp_deleteUserItem(usernum,itemdescnum,Count,deleteAll,OUT retval)`; `usp_competitionEvent_addPoint(userNum INT, point BIGINT)`. No database writes, grants, procedure calls, PartyJoin execution, handler/ACK code changes, build or test run.
- Added a new READ-ONLY follow-up to inspect the full schema/index contracts and 34/148/149 rows across Essen/GameData main/subparty tables and the existing Potion owner's membership. Next: use that result to design the minimum R188607-only membership path; do not seed guessed team/reward data. Atelier points remain personal, not team totals.


### 2026-12-30 — EventType34 result set complete; corrected PartyType/room semantics

- User supplied full seed-contract SQL output. The schema confirms EssenCompetitionEventInfo PK=fdPartyType, GameDataCompetitionEventInfo PK=(fdEventType,fdPartyType), UserCompetitionEventPartyInfo PK=(fdUserNum,fdPartyType) with no EventType column; SubParty definition and counter table keys were also returned.
- No EventType34 or PartyType148/149 records exist in either Essen or GameData event-definition tables. No 148/149 SubParty mapping and no membership row for the current Potion owner. The EventType catalogue is populated through 32 (with gaps), no 34; several entries have a single PartyType; EventType32→PartyType140 is the highest listed EventType and closest listed PartyType to 148/149, making it a useful comparison candidate.
- Active settings remain competitionEventOn=true, useCompetitionEvent=34. Routine signatures for AddPoint, PartyJoin, AfterProcess and PartyUserInfo are confirmed.
- Corrected the earlier PartyType interpretation using the user's explicit instruction: Atelier points are personal; there are no competing EventType34 score teams. Only PartyType148 has ItemPoint resource mappings. Type47 gate acceptance of 148/149 is not a mandate to create both GameData candidates; the legacy PartyJoin least-member selector would split assignments if both were seeded.
- Cross-route source check: Type47 TeamJoin GUI's RandomJoin sends raw207 QUICK_JOIN_REQ, which ClientConnection dispatches to GameRoomHandle.Handle_RandomEnterRoom. Competition Event PartyJoin is raw220 and dispatches to CompetitionEventHandle.Handle_PartyJoin; their Client payloads must not be conflated. The generic room handler uses PartyType & 1 only when RoomKindInfo.Channel is 46/47 to choose Red/Blue room-capacity filters. That's room placement, not score aggregation. Server Channel values for Atelier room kinds392–402 remain unverified because RoomHolder reads them from usp_getRoomKindID; max-player limits are from enabled EssenCompetitionEvent_PlayerCount rows.
- Added next comparison scope: full single-PartyType legacy rows (especially EventType31/PartyType136 and EventType32/PartyType140; Essen + GameData + subparty + Join/PointReward) and read-only usp_getRoomKindID / PlayerCount check for Atelier room kinds392–402. No EventType34 seed, PartyJoin call, raw1150 handler/ACK, database write, build or test run.

### 2026-12-30 — EventType32 reference rows and RoomKind follow-up

- User supplied the next SQL output. EventType32/Main PartyType140 exists; EssenCompetitionEventSubParty has 141 Team A and 142 Team B, with legacy GameData mappings. This confirms the old schema can represent a main party plus subparties, but does not change the explicit Atelier personal-score requirement.
- Returned point/reward data covers EventTypes7 and19–22 only; it is not evidence for EventType34 rewards. No reward seed was added.
- `usp_getRoomKindID` reads RoomKindID/GameMode/Channel/PlayMode from `essenroomkindid`. PlayerCount table uses PK fdRoomKindID plus fdMin/fdMax/fdUse; actual 392–402 row values are still missing.
- Added read-only diagnostic `database/diagnostics/G01_Atelier_RoomKind_PlayerCount_PartyJoin_ReadOnly.sql` and focused report `reports/R188607/G01_Atelier_EventType34_PartyJoin_RoomKind_Followup.md`.
- No database changes, production handler/ACK changes, PartyType seeds, rewards, builds or live tests. Next is exact 392–402 room/player-cap data and live PartyJoin/AfterProcess definitions, then raw220 payload crosswalk.

### 2026-12-30 — Live PartyJoin procedure and empty Atelier RoomKind rows

- User returned schema/index metadata and live PartyJoin/AfterProcess bodies. Confirmed Essen PK PartyType; GameData PK (EventType,PartyType); UserCompetitionEventPartyInfo PK (UserNum,PartyType), storing personal fdPoint/fdAccPoint and no EventType.
- No RoomKind392–402 or playercount rows were returned. Do not invent Channel/PlayMode/caps.
- Active setting is competitionEventOn=true/useCompetitionEvent=34. Generic PartyJoin requires GameData rows for active EventType to select a PartyType; AfterProcess requires matching Essen EventType+PartyType configuration and inserts the membership row. With no EventType34 Party definitions, the generic path cannot currently create a valid membership. It also performs optional rewards, so speculative seeds could cause unintended grants.
- User's personal Atelier score requirement remains authoritative. PartyType148 is a resource-derived candidate only; no evidence here authorizes PartyType149 or Team A/B.
- Updated report `reports/R188607/G01_Atelier_EventType34_PartyJoin_RoomKind_Followup.md`, commit `7f59b8ea1a2718f7ebf7e9bd280c766985efa56d`. No DB or production code changed.
- Next: inspect raw220 Client callsite and R188607 handler, then independently trace room IDs392–402 through client resources/server RoomKind loader. Keep raw1150 capture-only until membership and atomic personal score/debit are proven.


### 2026-12-30 — R188607 Atelier RoomKind resource crosswalk and QuickJoin server dependency

- Inspected Research main `b3d8e191e06aadc5932c1b74cd3066180571bceb`. Atelier room resource maps Join_1..Join_10 to RoomKind 392–400 and 402 with exact MapNum values. All TeamMode=0 (Single); ItemMode=3 (NotCheck); QuickJoinItemMode=0 is undocumented. GameRoomUI entry 8 sets TeamIndex1=148 and SingleTeamCountRoomKind=392–400 only, omitting RoomKind402 even though Join_10 uses it. Exact table/source blobs are saved in the separate parameter report.
- Checked atelier_roomentryinfo: Join_2 has Client-side running-distance check type1/mode0/value0; the source says Client-only. Binary TeamJoinBase GUI contains ImageButton JoinTeam, but no outgoing PartyJoin callback is proved from this descriptor.
- Traced Server RoomHolder: RoomKindInfo comes from usp_getRoomKindID; enabled PlayerCount rows supply Min/Max. Traced GameRoomHandle: raw207 QuickJoin searches existing rooms by RoomKindID; it applies the MapNum filter only when RoomKindInfo exists, and empty-room auto-create first requires that metadata. The auto-create event gate is Channel61 OR RoomKindID>=310 plus an enabled PlayerCount row. With user-reported empty DB rows 392–402, RoomKind metadata cannot load; no auto-create can pass. If an existing room is present, the initial room search still runs without metadata but lacks the map filter. No actual GameMode/Channel/PlayMode/capacity values have been inferred.
- Verified ClientConnection distinguishes QuickJoin logical63 from Competition PartyJoin logical1706 (wire raw207 vs raw220). RandomJoin is not PartyJoin; SelectJoin Client wire body remains unknown. No C# or DB mutation, PartyType/subparty/reward seed, build or live test was made.
- Added `reports/R188607/G01_Atelier_RoomKind_Resource_Parameters_2026-12-30.md` and strictly read-only diagnostic `database/diagnostics/G01_Atelier_RoomKind_Data_Contract_ReadOnly.sql`; updated the focused G01 follow-up, NEXT_TASKS and continuity. Next action: execute the diagnostic and continue the SelectJoin callback trace only after the database crosswalk results are available.


### 2026-12-30 — Atelier SelectModeDlg descriptor cross-check

- Decoded binary Research GUI descriptor `gui3/2025_atelier/lobby/2025_atelier_selectmodedlg.gui` (blob `c6bdd72e24dea33d10919ac6c2435a5c26891358`). It is a TRGUIDescFile titled 2025_Atelier_SelectModeDlg and contains ImageButton controls Join_1 through Join_10, DisJoin controls, InfoBtn controls, a global JoinBtn and RandomInfoBtn. This independently confirms RoomKind402/Join_10 is present in the visible map-selection dialog.
- The descriptor extraction provides control names and image resources, not callback binding or outgoing opcode. It does not prove JoinBtn is raw207, raw220 or the Type47 SelectJoin action. Kept these paths separate; no packet schema inferred. Updated parameter report, G01 follow-up and continuity. No code/DB changes, build or live test.


### 2026-12-30 — Hash-verified Atelier numbered Join packet trace and SelectJoin correction

- Verified R188607 executable SHA-256 `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`. Exact dispatcher at `0x140D4F630`: prefix `Join_` at `0x140D4F76F` resolves selected row through `0x140D51ED0`, then calls common raw207 builder `0x140739F50` at `0x140D4FB31`.
- Builder writes opcode 207 and packet body RoomKindID LE32, byte 2, resource row+0x3C byte, mapped type byte from row+0x30 (0=>4, 1=>5, 2=>6, 3=>3; default4), MapNum LE32, final LE32 return from helper `0x140D530A0` (meaning unknown). Server Handle_RandomEnterRoom reads RoomKindID, skips three bytes, then reads MapNum and trailing int32: parser positions align.
- RandomJoin_ at `0x140D4FCEA` calls `0x140D50740` then same builder. TeamJoin_ at `0x140D4FB59` and GroupJoin_ at `0x140D4FEBB` build action/state callbacks; no direct raw207 builder call found inside either branch.
- Correction: VA `0x140D51AA2` loads literal `RandomJoin_{}`; previous claim that it was SelectJoin is withdrawn. A bounded string scan found no literal `SelectJoin`. Generic mapper `0x1405CE050` returns 220 for internal kind12, but two direct callers are not proven G01 Atelier actions; treat as lead only.
- Captures protocol_dump.tsv (7,506 rows) and protocol_dump(1).tsv (322 rows) cover login/prelogin only and contain no raw207/220; loopback pcap is ACK-only. No claim of absence from all sessions.
- Added `reports/R188607/G01_Atelier_Client_Join_Action_QuickJoin207_Trace_2026-12-30.md`, corrected the Feature Request Matrix stale address claim, and updated the crosswalk/continuity/active queue. No production C# or DB changes, no build/live Client test.


### 2026-12-30 — Generic 0xDC kind-code mapping resolved as non-raw220 field

- Traced both direct callsites of `0x1405CE050`. It returns 0xDC for kind12, but callers feed this as a field/code into separate protocol builders: `0x14070BB30` writes outer 0x0409; caller `0x1405CECDC` routes to builders writing outer 0x0536, 0x00E7 and 0x01AB. This does not identify a top-level raw220 PartyJoin request.
- Updated exact Client trace §6, Feature Request Matrix, G01 follow-up, NEXT_TASKS and AI continuity. Raw220 request sender/body remains unproven; no code/DB change, build or client test.


### 2026-12-30 — raw220 serializer and caller ownership classification

- Confirmed top-level raw220 helper at `0x14070D860`: outer 0xDC and a single WORD body field. Enumerated direct callers `0x140171260`, `0x1401DD1A0`, `0x1401F28E0`, `0x140D49170`, `0x14106B560` family, and `0x1412E15E0`.
- `0x1401F28E0` uses current PartyType range and record+0x0C+1, but resources prove this is legacy EventChannelRenewalUI selecting 2023 Dimension TryOut. Not Atelier.
- `0x1412E15E0` checks exact JoinBtn name and PartyType gate; on one branch sends WORD [object+0x28]. Atelier TeamJoinBase instead exposes JoinTeam, so the two have not been linked.
- Two methods send WORD0 once behind object flag; another action branch sends WORD [r14+0x18]. Owners remain unresolved.
- Added dedicated report `G01_Atelier_Raw220_PartyJoin_Sender_Caller_Classification_2026-12-30.md`; updated Matrix, follow-up, continuity and NEXT_TASKS to reflect correct boundary. General raw220 body known; Atelier callback mapping remains open. No production C# or database writes, build or live test.


### 2026-12-30 — R188607 PartyJoin raw220/RX/TX/ACK contract cross-check

- RX mapping: wire raw220 -> internal1706 PartyJoin_REQ. TX mapping: internal401 PartyJoin_ACK -> wire raw1661. Current logical opcodes confirmed in Opcodes.cs.
- Client sender body is a single WORD. Current active Server Handle_PartyJoin(ClientConnection, PacketReader reader, byte last) never reads reader; it invokes generic PartyJoin SP. Recorded as an established request-body/handler gap, not an excuse to guess WORD meaning.
- Server raw1661 ACK serializer logical401 body is result:int32; on OK, PartyType:int16, SubPartyType:int16, rewardCount:int32 and 5xint32 per reward tuple. PartyUserInfo ACK is separate.
- Updated raw220 sender report §8, follow-up, continuity and task queue. No C# / DB changes, build or live test.


### 2026-12-30 — JoinBtn callback vtable and UI resource owner check

- Vtable at 0x141F068E0 begins with JoinBtn handler 0x1412E15E0; object constructor 0x1412E7440 has two direct callsites 0x14181A2ED (word 0x0F) and 0x14181B36E (word 0x1A). Their surrounding UI paths reference PierootParty Popup_Preview_Main, Park_AssaultRaid Event_GoLobby_AssaultRaid and WinterFestival2016 Popup_WinterFestival.
- Atelier TeamJoinBase binary has ImageButton JoinTeam at offset 1004 and visual state properties, but no embedded callback/action name. No direct vtable binding to 0x141F068E0 is proven.
- Updated raw220 caller report §9, Feature Matrix, continuity and NEXT_TASKS. No production code, DB writes, build or live tests.


### 2026-12-30 — Non-consuming R188607 PartyJoin request capture committed

- Changed CompetitionEventHandle.cs only for ProfileId R188607. Captures reader Offset, Remaining, up to 16 Buffer bytes as hex and first LE WORD; no reader advancement and no DB/account/party state mutation. The raw WORD remains unnamed.
- Commit e70059f38a3273624931dd922da4494a5ffdd649.
- Static source inspection only. No dotnet on PATH, GitHub DNS failed during clone attempt, and commit status / push workflow responses were empty; build and live tests unverified.


### 2026-12-30 — Resolved Atelier TeamJoinStart Close -> raw220 WORD0 trigger

- Confirmed CCTREventChannelScenarioWinter2025::_endText (VA 0x14016B830) registers lambda_1 at 0x140171260 in callable wrapper controller+0x58. Its erased target is controller+0x90. Closure checks scenario+0x1E0 and sends raw220 with WORD 0 once.
- Confirmed nested controller GUI vtable slot +0x28 -> 0x14030E5D0. The Close control branch invokes [controller+0x90] via vtable+0x10 then cleanup. PrevBtn/NextBtn only call 0x14030CF30 to paginate. This resolves the previous ambiguity: +0x90 is not a separate Close callback; it is the target of the callable installed at +0x58.
- Added focused report G01_Atelier_TeamJoinStart_Close_Raw220_Trigger_2026-12-30.md and updated raw220 report §11, PartyJoin follow-up, Feature Matrix, continuity and NEXT_TASKS. WORD0 semantics remain unknown; next trace TypeSelectDlg/TeamSelectDlg nonzero party-selection callbacks. No production/DB changes, build or live test.


### 2026-12-30 — G01 server-first implementation: RoomKind QuickJoin + raw1150 atomic ItemPoint

- User explicitly redirected scope away from raw220/TypeSelect Client reverse work. This queue is paused. Work in this checkpoint was Server/DB implementation only.
- Committed `GameRoomHandle.cs` update (commit `b2d664e2be774e6cadc7a9f2b46764c19926ad92`): for R188607 Atelier RoomKinds392–400 and402, map filtering for existing QuickJoin rooms no longer depends on the presence of RoomKindInfo. Added the exact ten resource MapNum pairs; all other profiles preserve existing behavior. Empty-room creation remains fail-closed without RoomKindInfo/PlayerCount values.
- Committed `CompetitionEventItemPointR188607Handle.cs` transaction path (commit `1977378cc351c248971c76bdd61152ce92b05f74`): exact raw1150 body validation; four approved ItemNum→point mappings; active EventType34 cached/database guards; locks exactly one active membership (PartyType148) and inventory row; direct one-item debit; last-stack/attribute and legacy Collection cleanup; same-connection/same-transaction call to transaction-neutral personal AddPoint; exact fdPoint/fdAccPoint delta check; rollback on mismatch. Handler queues no success ACK if current membership/config is absent.
- Added raw-wire status4 ACK serializer (commit `6cab8f95b359adcf47c06ce5b8205e1bea00150d`) and project include (commit `3d67743eeda84902ee8df10fb99b96f20faeef08`). No fake logical opcode or broad mapping added.
- Added acceptance script `tools/tests/r188607_atelier_server_adapter_acceptance.js` (commits `04c9ccae0fd711116b160dd234ffb33a2ae5dfae`, correction `502f1627d7d3229e62938bfc48a421238941edd8`). In-session source-text sweep against latest GitHub files passed 27/27 checks. The Node script itself was not executed.
- Created a minimal, insert-only EventType34/PartyType148 personal configuration proposal and guarded rollback (seed commits `e6a76dab2aab3283fc41907ce6e8b6366043b3c3`, `2c625ed830042b76b9d6585bbb60b02d7f34c015`, guard correction `e24be94c92ed2562932640f5fcc78ee2bbe42de7`). The seed uses fdGroup=0, fdRewardGroupID=0, and no subparty/149/rewards. It is not run; transaction remains open until operator inspects postflight.
- Focused report: `reports/R188607/G01_Atelier_Server_ItemPoint_Transaction_and_RoomKind_Implementation_2026-12-30.md` (commit `a0c926757627c38c40690eff3f7e4839b5048cb2`).
- Current blocker: live DB has no EventType34/148 Essen definition, GameData candidate or user membership. The ItemPoint handler correctly refuses to consume/score until one active PartyType148 membership exists. RoomKind392–402 and player-count rows also remain absent; existing-room map filter is improved, but empty-room creation is still blocked.
- No database write, Release build, AgentServer startup, raw capture or live Client test was performed. Next: operator reviews/applies seed; test PartyJoin→PartyUserInfo; test raw1150 against existing owned ItemNum132400; then supply actual RoomKind/PlayerCount data and run consolidated Release build/Client validation.


### 2026-12-30 — G01 seed hardened for the independent JoinRatioReward cursor

- Re-read the user-supplied live usp_competitionEvent_partyJoin_AfterProcess body. In addition to the main fdRewardGroupID and optional SubParty reward group, it executes a separate cursor over EssenCompetitionEvent_JoinRatioReward for the active EventType/PartyType and eligible fdDiffPercent, granting every returned nonzero reward group.
- Therefore, a seed with main fdRewardGroupID=0 is not independently safe to commit unless the EventType34/PartyType148 JoinRatioReward query is also empty.
- Updated database/migrations/R188607_Atelier_EventType34_PersonalParty148_Seed.sql with read-only preflight and postflight result sets for fdCompetitionType=34 AND fdPartyType=148; both must return zero rows. The script still creates no JoinRatioReward or reward-group data, and still intentionally leaves the transaction open.
- Updated tools/tests/r188607_atelier_server_adapter_acceptance.js to guard this preflight/postflight and the no-auto-COMMIT condition. Updated the focused G01 implementation report, .ai/NEXT_TASKS.md, and .ai/AI_CONTINUITY.md with the new operator stop condition.
- Static review only. No SQL was run, no DB row was changed, no PartyJoin was executed, no Node test or Release build was run, and no live Client test was performed. Client reverse work remains paused.


### 2026-12-30 — PartyJoin seed diagnostic aligned with JoinRatioReward guard

- Extended database/diagnostics/G01_Atelier_EventType34_PartyJoin_SeedContract_ReadOnly.sql to include EssenCompetitionEvent_JoinRatioReward in schema/index metadata and to query EventType34 / PartyTypes148 and149. The expected result is zero rows for the proposed personal bucket.
- Extended the committed ItemPoint/RoomKind acceptance harness to assert both the insert-only seed and the read-only seed diagnostic expose the independent JoinRatioReward stop condition.
- Updated the G01 implementation report, active task queue and continuity pointer. No DB query, SQL seed, PartyJoin, Node script, build or Client test was executed.


### 2026-12-30 — EventType34 seed guarded against historical PartyType148 memberships

- The confirmed UserCompetitionEventPartyInfo schema has no fdEventType column. Once EssenCompetitionEventInfo PartyType148 is bound to EventType34, every existing user row with PartyType148 would resolve as an EventType34 membership regardless of its historical origin.
- Hardened the insert-only seed with a pre-INSERT aggregate count of all PartyType148 membership rows; expected zero. A nonzero count is a hard operator stop requiring provenance review. Added the same aggregate-only check to the read-only seed-contract diagnostic.
- Extended the acceptance harness, focused report, active task queue and continuity pointer. No user rows were rewritten or deleted. No SQL was run, no DML/COMMIT occurred, no PartyJoin/ItemPoint test, Node test, Release build or live Client test was performed.


### 2026-12-30 — Final GitHub readback and validation boundary reconciliation

- Re-fetched all production adapter, ACK, seed, read-only diagnostic, test, focused report and continuity files from the active branch. Corrected a path/content mix-up in documentation updates: the implementation report, NEXT_TASKS, AI_CONTINUITY, AI_WORKLOG and acceptance script are now restored to their intended distinct paths and each file's header/content was verified.
- Current readback checks passed 15/15 for transaction guards/order, ACK fields/status4, ten RoomKind/Map pairs, empty-room fail-closed behavior, both SQL seed stop conditions, diagnostic coverage and correct documentation paths.
- The earlier 27/27 source-text sweep is retained as the implementation baseline. The committed Node acceptance script was updated but still was not executed. No Release build, SQL diagnostic/DML, Server startup, PartyJoin, raw capture or live Client test was performed.


### 2026-12-30 — Historical PartyType148 membership guard recorded

- Because UserCompetitionEventPartyInfo has no fdEventType column, inserting EssenCompetitionEventInfo(34,148) would cause every existing PartyType148 membership row to resolve as EventType34, regardless of its historical origin.
- Added a pre-INSERT count to the write-capable seed and an aggregate-only count to the read-only seed-contract diagnostic. Both require the existing PartyType148 membership count to be zero; any nonzero result is a hard stop and must be reviewed before COMMIT.
- The acceptance harness now asserts both safeguards. No membership rows were rewritten/deleted, no SQL was executed, and no database transaction was committed.


### 2026-12-30 — User returned G01 EventType34 PartyJoin seed-contract diagnostics

- Received full output from `database/diagnostics/G01_Atelier_EventType34_PartyJoin_SeedContract_ReadOnly.sql` on MariaDB 10.4.28 / tr_game_db.
- Confirmed indexes: EssenCompetitionEventInfo PRIMARY(fdPartyType) only; GameDataCompetitionEventInfo PRIMARY(fdEventType,fdPartyType); EssenCompetitionEventSubParty PRIMARY(fdMainPartyType,fdSubPartyType); GameDataCompetitionEventSubParty PRIMARY(fdSubPartyType); UserCompetitionEventPartyInfo PRIMARY(fdUserNum,fdPartyType). UserCompetitionEventPartyInfo has no fdEventType.
- Supplied rows show no EventType34 or PartyType148/149 definitions in Essen/GameData; no 148/149 subparty mappings; existing PartyType148 membership count=0; EventType34 JoinRatioReward rows for PartyTypes148/149=0.
- Existing EventType inventory covers 0–32 with gaps and does not contain 34/148/149. Active settings remain competitionEventOn=true and useCompetitionEvent=34.
- Exact routine signatures reconfirmed: addPoint(userNum INT,point BIGINT); partyJoin(userNum INT,eventType SMALLINT); partyJoin_AfterProcess(userNum INT,joinPartyType SMALLINT,subPartyType SMALLINT,diffPercent INT); partyUserInfo(userNum INT).
- Added focused result report `reports/R188607/G01_Atelier_EventType34_SeedContract_ReadOnly_Results_2026-12-30.md` (commit 67fa77fec0a3a6c3d5df9963832e3fd8f1630845) and updated active queue/continuity.
- Interpretation: all observed preflight conditions for the single personal 34/148 seed are satisfied in this snapshot. This is not authorization to skip the write-capable seed's own preflight/postflight or auto-COMMIT. Essen's PartyType-only PK is a global uniqueness constraint; stop if any 148 row appears.
- Next: operator reviews/runs the existing insert-only seed under a controlled transaction and returns postflight results. Only after a correct committed seed should PartyJoin -> PartyUserInfo be tested, followed by raw1150 ItemNum132400. Keep RoomKind392–402/PlayerCount separate.
- No database DML/COMMIT, PartyJoin runtime, raw1150 test, build, Server startup or live Client test occurred in this session.


### 2026-12-30 — EventType34 seed preflight/postflight completeness hardening

- Updated `database/migrations/R188607_Atelier_EventType34_PersonalParty148_Seed.sql` to check both EssenCompetitionEventSubParty and GameDataCompetitionEventSubParty in preflight and postflight for the 148/149 personal-bucket exclusion.
- Expanded preflight and postflight EssenCompetitionEvent_JoinRatioReward checks to cover EventType34 PartyTypes148 and149, matching the read-only diagnostic.
- Updated `tools/tests/r188607_atelier_server_adapter_acceptance.js` static assertions to require both SubParty table checks and the expanded ratio-reward predicate.
- No proposed data changed: one EventType34/PartyType148 personal definition and one GameData candidate; no PartyType149, SubParty, reward, or team rows. Seed remains open for operator review.
- No SQL/DML/COMMIT, Node test execution, Release build, Server startup or Client test was performed.


### 2026-12-30 — User supplied 12 Atelier seed postflight results

- Recorded all 12 returned result sets in `reports/R188607/G01_Atelier_EventType34_Seed_Postflight_Results_2026-12-30.md`.
- All returned data matches the seed contract: empty preflight, one Essen 34/148 row with 2025 Atelier/rewardGroup0/fdGroup0, one GameData 34/148 row, no subparties, no PartyType148 memberships, and no EventType34 JoinRatioReward rows for 148/149.
- Transaction status is unknown because the user did not state whether COMMIT or ROLLBACK was executed. Do not treat postflight visibility as proof of durable commit.
- Next: confirm transaction action; if committed, verify from a fresh connection. Then proceed to PartyJoin runtime and raw1150 ItemNum132400 point transaction.
- No SQL execution, PartyJoin runtime, ItemPoint runtime, build, Server startup or Client test was performed by this assistant.

### 2026-12-30 — User confirmed Atelier seed commit in Navicat Premium

- User returned post-commit query results: `@@autocommit=1`, `@@in_transaction=0`, EssenCompetitionEventInfo contains EventType34 / PartyType148 / `2025 Atelier`, and GameDataCompetitionEventInfo contains EventType34 / PartyType148.
- Combined with the 12 prior seed preflight/postflight result sets, the single personal 34/148 seed has passed the intended data contract and the transaction is no longer active. The user did not explicitly say this was checked through a second independent connection; do not overstate that detail.
- Supersedes the previous entry that transaction status was unknown. Do not rerun the seed.
- Created `reports/R188607/G01_Atelier_EventType34_Seed_Commit_Verification_2026-12-30.md` (commit `10ae4843b65074359b415e3ad6a4858df6c87fd5`).
- Next runtime sequence: controlled test account PartyJoin(EventType34), inspect UserCompetitionEventPartyInfo for PartyType148/SubPartyType0 and baseline personal counters, then test raw1150 with owned ItemNum132400 and verify inventory -1, fdPoint/fdAccPoint +10,000, and raw1303 status4.
- Assistant did not connect to MariaDB or execute SQL, PartyJoin, ItemPoint, Node tests, Release build, Server startup, or live Client test. This checkpoint is based on user-returned Navicat results plus GitHub source inspection.

### 2026-12-30 — Added post-PartyJoin membership diagnostic

- Created `database/diagnostics/G01_Atelier_EventType34_PartyJoin_PostJoin_ReadOnly.sql` (commit `c8e7a92cf7025650787094bf9906777de7d68c61`). It is read-only and uses `@userNum` as an operator-supplied test account identifier.
- The diagnostic returns (1) all memberships resolved through EssenCompetitionEventInfo, (2) the focused EventType34 membership count with PartyType148/SubPartyType0 counts, and (3) the personal fdPoint/fdAccPoint baseline before ItemPoint.
- Updated `tools/tests/r188607_atelier_server_adapter_acceptance.js` to statically assert the new diagnostic contract (commit `45c4e6f8f6928dc73edc505a26307f908a2cd9f1`). No Node execution was available/performed.
- Next: controlled R188607 Client PartyJoin once, then user runs the new read-only diagnostic for that test UserNum and returns all three result sets. Only continue to raw1150 after exactly one PartyType148/SubPartyType0 membership is confirmed.
- No direct DB access, PartyJoin runtime, ItemPoint runtime, Server startup, Release build, or live Client test was performed by the assistant.

### 2026-12-30 — Atelier first PartyJoin reward item contract traced

- User clarified that ItemNums **132340, 132338 and 132379** must be granted immediately when pressing PartyJoin for the first time, not after a match or point threshold.
- Inspected active-branch `AgentServer/AgentServer.Packet/CompetitionEventHandle.cs`. First successful PartyJoin calls `usp_competitionEvent_partyJoin(userNum,eventType)`, consumes its first result set as `rewardType`, `rewardItem`, `rewardCount`, converts each row to `ExchangeItemInfo`, and sends it in `CompetitionEvent_PartyJoinOK`.
- The already-joined path intentionally bypasses PartyJoinOK and sends PartyUserInfo/RoomKind/schedule ACKs only. The source comment explains that even an empty JoinOK can reopen the Client first-join reward UI. Preserve this idempotency/UI behavior.
- The current EventType34/PartyType148 seed sets `fdRewardGroupID=0`, which suppresses the main PartyJoin reward list. This is the immediate configuration reason the join can succeed without the requested reward list; it does not identify the correct reward group.
- Added strictly read-only `database/diagnostics/G01_Atelier_FirstPartyJoin_RewardItem_Crosswalk_ReadOnly.sql` (commit 0019bdb6d34028d17cc56248dce9942efdb0ea0d). It discovers reward schema/columns/indexes, deployed PartyJoin/AfterProcess procedure bodies, routine references to the three ItemNums, item descriptor metadata and current EventType34 configuration.
- Added focused report `reports/R188607/G01_Atelier_First_PartyJoin_Reward_132340_132338_132379_2026-12-30.md` (commit 67936ecaad3ee83293bd8636a1f9d0aef818be9a).
- No C# or DB reward config was changed. No SQL was executed, no DB connection was made, no build or live-client reward test was performed.
- Next: user runs the read-only crosswalk diagnostic and returns all result sets, especially both deployed PartyJoin procedure definitions and reward-table metadata. Map all three ItemNums to exact rewardType/rewardItem/rewardCount rows and prove DB-side grant/idempotency before changing the seed's RewardGroupID. Do not add a direct C# inventory grant or guess a group ID.

## 2026-12-31 — Atelier first PartyJoin reward group crosswalk

- User returned three exact `EssenRewardGroupDetail` rows under RewardGroupID 11961: ItemNums 132340, 132338, 132379; each `fdRewardType=100`, `fdRewardCount=1`; detail IDs 31560, 31561, 31562.
- User reports the matching `EssenRewardGroup` header query returned no row. `useCompetitionEvent=34`; EventType34/PartyType148 currently has `fdRewardGroupID=0`; JoinRatioReward query returned no rows.
- This is an orphan-detail/header inconsistency until proven otherwise. Do not assign 11961 to Atelier or synthesize a header with guessed settings.
- Added read-only diagnostic `database/diagnostics/G01_Atelier_RewardGroup11961_Header_And_GiveReward_ReadOnly.sql` (commit `99693344d3f91867c22c2ce6007beab54c1d08db`) to inspect the exact group rows, cross-references, and deployed `usp_giveReward` definition.
- Updated detailed report `reports/R188607/G01_Atelier_First_PartyJoin_Reward_132340_132338_132379_2026-12-30.md` (commit `8c094482e6c87f9417ea561ee8ef73e1b5ae0cce`).
- No DB data, C# source, or runtime behavior was changed. No build or live-client test was run.
- Next: inspect `SHOW CREATE PROCEDURE usp_giveReward` and confirm header semantics; only then choose a safe EventType34-only reward configuration.


### 2026-12-31 — Atelier PartyJoin reward execution path confirmed

- User supplied deployed `SHOW CREATE PROCEDURE usp_competitionEvent_partyJoin`: first-join path checks `UserCompetitionEventPartyInfo` against the active event's Essen party types, raises `already join party` for existing membership (except legacy PartyType7), starts a transaction, selects the least-populated PartyType/SubPartyType, calls `usp_competitionEvent_partyJoin_AfterProcess`, commits, then returns joinPartyType/SubPartyType.
- User supplied deployed `SHOW CREATE PROCEDURE usp_competitionEvent_partyJoin_AfterProcess`: it reads the active `useCompetitionEvent`, loads `EssenCompetitionEventInfo.fdRewardGroupID` for the selected event/party, inserts the first membership (or updates JoinDateTime for an existing row), calls `usp_giveReward` for a nonzero main reward group, copies the resulting `reward` temporary table into `resultReward`, and returns rewardType/rewardItem/rewardCount. It separately handles SubPartyJoinRewardGroupID and JoinRatioReward; neither should be used for the requested main first-join reward.
- This proves the DB-side first-join path grants inventory via `usp_giveReward` while also returning the reward list consumed by the existing C# PartyJoin ACK. No C# grant or procedure rewrite is required for the normal first-join route.
- User supplied the deployed `usp_giveReward` body: rewardType100 calls `usp_giveItemByDescNum`; giveMethod0 selects every eligible detail row according to fdGiveRate. The three GroupID11961 detail rows are each rewardType100, count1, fdGiveRate100. User also showed existing giveMethod0 header examples with fdLuckyDependency=0, fdGiveMethod=0, fdMaxGiveCount=0, fdMinGiveCount=0.
- Blocking defect remains: RewardGroupID11961 has the three correct detail rows but no matching EssenRewardGroup header. The exact header fields of the comparison rows support a likely header configuration of 0/0/0/0, but do not insert it until the group-reference check and exact comparison header metadata are confirmed. Current Atelier Essen row still has fdRewardGroupID=0.
- Idempotency: the outer PartyJoin procedure rejects an already-joined user before AfterProcess; C# existing-member path does not send PartyJoinOK. Preserve both protections.
- No DB write, SQL execution by assistant, build, Server startup, or live-client test was performed. User has only supplied Navicat query results and deployed routine definitions.
- Next: inspect all references to RewardGroupID11961 in Essen event configuration (including JoinRatioReward and PointReward) and compare the full header schema/values for representative giveMethod0 groups. Then prepare a guarded, reversible DB-only insert of the missing header and update of EventType34/PartyType148 fdRewardGroupID to11961, with preflight/backup/postflight and rollback. Test one first join and one repeat join for exactly-once delivery.


### 2026-12-31 — Added guarded Atelier first-join reward migration

- User returned the Group11961 cross-reference UNION query with no matching rows; it is one result set by SQL UNION design. User returned full valid Group11587 header values: fdLuckyDependency=0, fdGiveMethod=0, fdMaxGiveCount=0, fdMinGiveCount=0.
- Added `database/migrations/R188607_Atelier_FirstPartyJoin_RewardGroup11961.sql` (commits `1ee68ba03695df387ab336eacbfbf758496b678b`, guard hardening `a99cfeae8ea0c4b3a3fa34fd1a23530441a92d51`). It inserts the missing 11961 header only when the exact three detail rows and expected 34/148 state are present, then updates only EventType34/PartyType148 from rewardGroup0 to11961. It snapshots the original Atelier row in a temporary table, reports affected-row counts, includes pre/postflight checks, and deliberately does not COMMIT.
- Update is additionally guarded by exact parent-header settings (0/0/0/0), exact detail rows, and existing header. No other event/party mapping is modified.
- Important: existing PartyType148 members will not receive a retroactive reward because the deployed PartyJoin procedure rejects repeat joins before AfterProcess. Do not delete/reset membership to force a grant. Test first-join with a user who has never joined PartyType148.
- Script was committed and read back from GitHub. It has NOT been executed against MariaDB. No DB write, build, startup or Client test is claimed.
- Next: user reviews/runs the migration in Navicat, checks inserted header=1, updated Atelier rows=1, exact postflight outputs, and explicitly COMMITs only if all values match; otherwise ROLLBACK. Then test first join on a fresh membership and repeat join for no duplicate.


## 2026-12-31 — Atelier first PartyJoin reward live test passed

- User confirmed the guarded migration was committed in Navicat Premium.
- User then registered a fresh account and reported the Atelier first-join reward test as **passed**.
- This closes the G01 first PartyJoin reward configuration/test item for EventType34 / PartyType148 and RewardGroup11961.
- The configured detail rows are ItemNums 132340, 132338 and 132379, one each (rewardType100, count1, giveRate100). The deployed procedure path grants rewardType100 through `usp_giveItemByDescNum` and returns the reward list through the existing PartyJoin ACK.
- No C# handler, stored procedure, or opcode mapping change was required for this reward fix. No build result is claimed as part of this DB/runtime test.
- Evidence boundary: the user reported the test passed; no raw client log, inventory screenshot, UserNum, or independent DB query output for the fresh account was supplied in this message. Do not invent those details.


### 2026-12-31 — G01 Atelier first PartyJoin reward passed; next raw1150 ItemPoint

- User confirmed COMMIT of `R188607_Atelier_FirstPartyJoin_RewardGroup11961.sql` and reported that a newly registered account passed the first Atelier PartyJoin reward test.
- Closed the first-join reward configuration/test item: EventType34/PartyType148 -> RewardGroup11961; ItemNums132340,132338,132379, one each. No C# handler, stored procedure or opcode mapping change was needed.
- Updated the active task frontier: do not revisit the reward migration. Next is the already-committed R188607 raw1150 ItemPoint transaction.
- Controlled raw1150 acceptance requires a member with exactly one EventType34/PartyType148 membership and an owned ItemPoint Potion. Prefer ItemNum132400: inventory count must decrease by one, personal fdPoint and fdAccPoint must each increase by 10,000, and raw1303 status4 must be queued after commit.
- The newly registered reward-test account is not assumed to own an ItemPoint Potion; do not infer that from the three first-join reward items. Use a verified owner or inspect/grant via a separately reviewed normal path.
- RoomKind392–402 empty-room creation remains blocked until actual RoomKindInfo and PlayerCount rows are supplied. Consolidated Release build and complete Event Channel validation remain pending.
- No raw1150 runtime test or Release build was performed in this checkpoint.


### 2026-12-31 — G01 Atelier ItemPoint raw1150 live test passed

- User reported consuming ten ItemNum132400 items and reaching +100,000 Atelier personal points.
- Inspected the uploaded AgentServer log for the same session/userNum=3. PartyUserInfo was queued with PartyType148/SubPartyType0.
- The log contains ten raw1150 RX requests, each followed by `R188607 ItemPoint transaction committed` for ItemNum132400 and point=10000. All ten report `ackQueued=true rawAck=1303 status=4`.
- The raw1150 RX line reports `map=no` because the R188607 raw-wire adapter handles opcode1150 before normal logical mapping. The subsequent transaction-committed records confirm the adapter consumed the requests.
- This proves ten transaction commits and ten status4 ACK-queue operations in the supplied log, aligned with the user's observed +100,000 total. No independent SQL before/after snapshot or TX-side packet capture was supplied; do not invent those.
- Closed the controlled raw1150 ItemPoint live-test gate. No Release build is claimed.
- Next: fetch/inspect latest `essenroomkindid` + `EssenCompetitionEvent_PlayerCount` rows for 392–402 and `SHOW CREATE PROCEDURE usp_getRoomKindID`; only then finish the minimal R188607 empty-room QuickJoin compatibility. Keep fail-closed behavior until values are known. Consolidated Release build and the remaining Lobby Event/Type47/Event Channel paths remain pending.


### 2026-12-31 — User returned Atelier RoomKind DB data contract results

- User's Navicat output confirms schemas:
  - essenroomkindid: fdRoomKindID PK, fdGameMode, fdChannel, fdPlayMode, plus room-kind name fields.
  - essencompetitionevent_playercount: fdRoomKindID PK, fdMin, fdMax, fdUse.
  - EssenMapNumByRoomKind: fdRoomKindID and fdMapNum.
- Current data in range381–402 includes only RoomKinds381–387. No target IDs392–400/402 are present in RoomKindInfo or PlayerCount; EssenMapNumByRoomKind has no Atelier rows.
- Comparison rows only: 381–386 => GameMode54 / Channel61 / PlayMode3. RoomKind387 => GameMode9 / Channel59 / PlayMode2. PlayerCount rows are 381 4/8, 382 8/8, 383 8/8, 384 8/8, 385 12/12, 386 8/8, 387 4/8, all fdUse=1.
- Active settings confirmed competitionEventOn=true and useCompetitionEvent=34. Deployed usp_getRoomKindID simply selects RoomKindID, GameMode, Channel, PlayMode from essenroomkindid.
- Cross-checked Research atelier_roominfo.txt: Join_1..Join_10 target RoomKinds392–400 and 402 and map numbers 5314,5315,80301,80302,5316,5317,5314,5314,5314,5318; TeamMode0=Single. Entry8 in eventchannelgameroomui.data has TeamIndex1=148 and SingleTeamCountRoomKind392–400 (not 402).
- Important disambiguation: Client fdRoomMode is not Server fdGameMode. Summer2025 resource fdRoomMode318–323 while its DB RoomKinds381–386 use GameMode54/Channel61/PlayMode3. Do not copy fdRoomMode values into DB.
- Server code inspection confirms RoomKindInfo values load via usp_getRoomKindID; PlayerCount rows load only when fdUse=1. NormalRoom uses GameMode to set default max/slot behavior, PlayerCount.MaxUser to override max, PlayerCount.MinUser for start validation, and PlayMode2 to auto-ready the entrant.
- AgentServer QuickJoin empty-room creation requires a RoomKindInfo row; it treats a RoomKind as Event when Channel==61 OR (RoomKindID>=310 and an enabled PlayerCount entry exists). No Atelier values can be filled safely from current outputs.
- RoomServer map crosswalk absence is not the primary blocker: source logs missing map-to-kind mapping but still creates; AgentServer has the exact Atelier MapNum resource fallback. Actual map-info procedure output remains to inspect.
- Created database/diagnostics/G01_Atelier_RoomKind_MapInfo_Contract_ReadOnly.sql; it only reads metadata/settings and SHOW CREATE procedure definitions, no CALL/DDL/DML. It will help identify the exact map-info table and room-kind attribute source.
- Next: user returns the new read-only diagnostic output. Only after inspecting usp_getMapInfo body should we query map metadata for the seven Atelier MapNums. Do not create RoomKind rows with guessed GameMode/Channel/PlayMode or caps.


### 2026-12-31 — MapInfo/MapOption investigation advanced

- User returned usp_getMapInfo: reads map metadata from tblMapInfo. User returned usp_getRoomKindAttr: reads RoomKind attribute rows from EssenRoomKindAttr.
- User confirmed useMapNumByRoomKindIDCheck=false; therefore missing EssenMapNumByRoomKind relations are not the current RoomServer creation blocker. competitionEventOn=true and useCompetitionEvent=34.
- Research MapOption resource matching Atelier crosswalk yielded only MapNum5314 (fdNum394, fdGameMode1, stepping1, item0, min8/max8) and MapNum5315 (fdNum395, fdGameMode0, stepping1, item1, min12/max12). No resource rows for MapNums80301,80302,5316,5317,5318.
- Kept MapOption separate from RoomKindInfo and per-RoomKind PlayerCount: no verified schema/data join connects those map-level values to RoomKind392–400/402. No values were copied into DB.
- Research gamemoderule.data associates MapNums80301/80302 with RuleNum117 and MapNum5317 with RuleNum118; this is Client rule metadata only.
- Added database/diagnostics/G01_Atelier_MapInfo_MapOption_RoomKindAttr_ReadOnly.sql to retrieve exact live tblMapInfo, MapOption, RoomKindAttr and EssenMapEvent rows. It is SELECT-only.
- Next: user returns diagnostic outputs; then assess only values directly supported by those DB/resource sources. RoomKind inserts, PlayerCount inserts, build and empty-room Client test remain pending.

### 2026-12-31 — Atelier MapInfo runtime risk and QuickJoin blockers confirmed

- User returned all six result sets from `G01_Atelier_MapInfo_MapOption_RoomKindAttr_ReadOnly.sql`:
  - No `tblMapInfo` rows for Atelier maps 5314, 5315, 80301, 80302, 5316, 5317, 5318.
  - `EssenCompetitionEvent_MapOption` returned only 394/5314/1/1/0/8/8 and 395/5315/0/1/1/12/12.
  - No `EssenRoomKindAttr` rows for RoomKinds381–402 and no matching `EssenMapEvent` rows.
  - `EssenMapNumByRoomKind` returned only 381→5308, 382→5309, 383→80201, 384→80202, 385→5310, 386→5311; no Atelier mappings.
  - Settings confirmed `competitionEventOn=true`, `useCompetitionEvent=34`, `useMapNumByRoomKindIDCheck=false`.
- Read the canonical `.ai/WORK_REGISTRY.md` and confirmed G01 remains the sole active implementation group.
- Static source inspection on `work/r187237-room-inner-opcode-compat`:
  - `AgentServer/AgentServer.Holders/RoomHolder.cs`: `LoadRoomKindInfo()` reads RoomKindID/GameMode/Channel/PlayMode via `usp_getRoomKindID`; loads only `EssenCompetitionEvent_PlayerCount.fdUse=1` into RoomKindPlayerNum.
  - `AgentServer/AgentServer.Packet/GameRoomHandle.cs`: `TryCreateRoomForQuickJoin()` requires RoomKindInfo; Event classification is Channel61 OR (RoomKindID>=310 and an enabled PlayerCount row exists). AgentServer normal MAKE_ROOM also rejects an absent RoomKindInfo row.
  - `RoomServer/RoomServer.Packet/GameRoomHandle.cs`: missing map-to-kind rows only enter the mismatch branch when `useMapNumByRoomKindIDCheck` is true; current false setting bypasses it.
  - `RoomServer/RoomServer.Holders/MapHolder.cs`: MapInfos loads from `usp_getMapInfo`.
  - `RoomServer/RoomServer.Structuring/NormalRoom.cs`: `setMapNum()` does not reject a missing MapInfo row; it only copies RuleType fields when lookup succeeds. Goal-time handling later calls TryGetValue and reads `value.GoalInLimitTime` without checking success, creating a null-dereference risk when a map record is absent.
  - `NormalRoom.setGameMode()` selects default capacity from GameMode, overrides max from PlayerCount.MaxUser, and applies PlayMode2 auto-ready; MinUser is used during start validation.
- Conclusion: missing target RoomKindInfo is the immediate blocker for both empty-room QuickJoin creation and normal MAKE_ROOM. Missing PlayerCount may also block Event classification where Channel is not 61 and changes real room capacity/minimum-start behavior. Missing MapInfo is not the initial constructor blocker but remains a gameplay risk. The map-to-kind crosswalk is not currently the active blocker with the server setting false.
- No transfer of MapOption fdNum/GameMode/Min/Max into Server RoomKind fields is justified. No Summer RoomKind381–386 values were copied.
- Added SELECT-only `database/diagnostics/G01_Atelier_MapInfo_Control_Map_Compare_ReadOnly.sql` to compare tblMapInfo rows for Summer control maps 5308/5309/80201/80202/5310/5311 against all seven Atelier map numbers.
- Added focused report `reports/R188607/G01_Atelier_MapInfo_Runtime_Gap_2026-12-31.md` documenting exact user results, code callsites, confirmed blockers, and evidence boundaries.
- Next: user runs the control-map comparison diagnostic. Then continue the proof search for authoritative target RoomKind GameMode/Channel/PlayMode and PlayerCount Min/Max/Use before any guarded migration. Keep empty-room creation fail-closed. No DB writes, production C# edits, Release build, or live Client test were performed.


### 2026-12-31 — Atelier MapInfo control comparison and parameter provenance

- User executed `G01_Atelier_MapInfo_Control_Map_Compare_ReadOnly.sql`. Six Summer control MapInfo rows exist: 5308, 5309, 5310, 5311, 80201, 80202. No rows exist for Atelier MapNums 5314, 5315, 80301, 80302, 5316, 5317, 5318.
- Returned control MapInfo values:
  - 5308/5309/5311: fdRuleType1, fdRewardType1, Goal20, PlayMode3, LimitLapTime20000, MapRuleType=/normal.
  - 5310: fdRuleType45568, fdRewardType4, Goal20, PlayMode2, LimitLapTime20000, MapRuleType=/crowd_team_goal_more/assault_default_attr/royal_rumble/hit_and_death.
  - 80201/80202: fdRuleType64, fdRewardType1, Goal20, PlayMode1, LimitLapTime105000, MapRuleType=/boss_hunt.
  - All six: CanTimeAttack1, StartType1, rates10/10/1, Overhead1. fdKind blank; map name columns mojibake.
- Research resource cross-check:
  - Summer2025 roominfo blob a85cc7650c3b919fa222040544680dd09d0ddc05 shows Client fdRoomMode318–323 for RoomKinds381–386. User's live DB shows Server GameMode54 for those same rows; fdRoomMode is not Server GameMode.
  - Atelier roominfo blob e4de55a02815115cf80631a8c03d3fd855dd3290 provides fdRoomMode392–402 but cannot be copied to Server GameMode.
  - MapOption blob a21bcd5dc3ba424eda1fa9fac06cc0441c7214dc has fdNum392→Map5313 and fdNum393→Map98035; Atelier RoomKind392/393 instead map to5314/5315. fdNum is not a RoomKind FK.
  - Summer MapOption Map5308 Min/Max=8/8 differs from Server PlayerCount RoomKind381 Min/Max=4/8. MapOption values are not blindly portable to PlayerCount.
  - Client gamemoderule blob cb38cb09aa3a1a34ef2353a5c8ff0e15694f27e6: Map80301/80302→RuleNum117 and Map5317→RuleNum118. This has no proven equivalence to Server tblMapInfo fdRuleType/fdMapRuleType.
- No Atelier MapInfo row is available, and control rows show multiple distinct Server map profiles. No safe copy candidate exists.
- Created separate parameter report `reports/R188607/G01_Atelier_MapInfo_MapOption_Parameters_2026-12-31.md`.
- Updated runtime report `reports/R188607/G01_Atelier_MapInfo_Runtime_Gap_2026-12-31.md` with exact controls and provenance.
- Added read-only `database/diagnostics/G01_Atelier_MapOption_RoomKind_Routine_FK_ReadOnly.sql` to inspect routines, foreign keys, triggers and table DDL for any explicit MapOption↔RoomKind/PlayerCount relation. Routine metadata access caveat is documented.
- Updated active queue and continuity frontier. Next: user returns this new diagnostic's result sets; then determine whether MapOption has any explicit Server-side mapping. No DB writes, production source edits, Release build or live Client test occurred.


### 2026-12-31 — Atelier MapOption / RoomKind FK and DDL diagnostic returned

- User executed `database/diagnostics/G01_Atelier_MapOption_RoomKind_Routine_FK_ReadOnly.sql` against MariaDB 10.4.28 / `tr_game_db`.
- The routine filter returned only `usp_getRoomKindID` (PROCEDURE; SQL_DATA_ACCESS=`NO SQL`; IS_DETERMINISTIC=`NO`). The previously supplied deployed body selects RoomKindID/GameMode/Channel/PlayMode from `essenroomkindid`.
- No declared foreign-key rows were returned among MapOption, RoomKindInfo, PlayerCount and EssenMapNumByRoomKind. No triggers were attached to those four tables.
- Full DDL confirms MapOption's PK is `fdNum`, not `fdMapNum` or RoomKindID; `essenroomkindid` and PlayerCount each use their own `fdRoomKindID` PK; EssenMapNumByRoomKind has no declared PK/FK. All four are InnoDB.
- This closes the explicit schema FK / attached-trigger path. It does not rule out a mapping through another table, view, routine, or a trigger attached to another table.
- Added SELECT-only `database/diagnostics/G01_Atelier_RoomKind_Authoritative_Source_Catalog_ReadOnly.sql` to scan candidate DB objects and cross-object trigger action bodies. Added focused report `reports/R188607/G01_Atelier_DB_Source_Catalog_2026-12-31.md`.
- Updated the MapInfo runtime report and separate parameter report with the exact DDL/relationship evidence. Updated active next task and continuity.
- Next: user runs catalog diagnostic and returns every result set; no RoomKind/PlayerCount/MapInfo migration until direct source evidence is identified.
- No DB writes, production C# changes, Release build, or live Client test were performed.


### 2026-12-31 — User returned secondary Atelier RoomKind source catalog

- Reviewed the user's six result sets and both attached full text outputs (schema/column inventory and stored-routine definitions).
- Table inventory surfaced `EssenMapEvent` with `fdRoomkindID/fdMapNum/fdUseRoomKind` and `EssenMapBoardInfo` with `fdRoomKindID/fdMapNum`; these are the next direct candidate row sources.
- Also surfaced `GameDataCompetitionEventRoomKindInfo` (`fdScheduleNum/fdPartyType/fdRoomKind/fdAccPoint`) and `EssenCompetitionEventPoint2_Logic_RoomKind_GameMode` (`fdRoomKind/fdGameMode`). Treat these as competition/scoring evidence only unless a Server callsite proves otherwise.
- Full supplied procedure output confirms `usp_getRoomKindID` selects only `fdRoomKindID,fdGameMode,fdChannel,fdPlayMode` from `essenroomkindid`. No supplied routine body references EssenMapEvent or EssenMapBoardInfo as an alternate RoomKind loader.
- Trigger result set: no rows. View result set: no rows.
- Added read-only diagnostic `database/diagnostics/G01_Atelier_Secondary_RoomKind_Map_Sources_ReadOnly.sql` with eight result sets for candidate rows, target/control crosswalks, scoring data, and DDL.
- Next: user runs the diagnostic and returns every result set. Even if map-crosswalk rows exist, they do not by themselves unblock AgentServer QuickJoin/MAKE_ROOM; still need authoritative `essenroomkindid` GameMode/Channel/PlayMode and PlayerCount Min/Max/Use.
- No DB writes, C# changes, Release build, Server startup or live Client test were performed.


### 2026-12-31 — Secondary Atelier RoomKind/Map candidate data returned

- User returned all candidate query results from G01_Atelier_Secondary_RoomKind_Map_Sources_ReadOnly.sql.
- EssenMapEvent and EssenMapBoardInfo returned no target rows. EssenMapNumByRoomKind returned only 381→5308, 382→5309, 383→80201, 384→80202, 385→5310, 386→5311. No target Atelier rows.
- EssenCompetitionEventPoint2_Logic_RoomKind_GameMode, other Point2 logic, GameDataCompetitionEventRoomKindInfo, and additional RoomKind limit/guild-bonus tables returned no target rows.
- User supplied DDL for EssenMapEvent, EssenMapBoardInfo, GameDataCompetitionEventRoomKindInfo and EssenCompetitionEventPoint2_Logic_RoomKind_GameMode. The columns identify potential map/scoring roles but do not establish the Server RoomKindInfo contract.
- Re-fetched active branch runtime source. RoomHolder.LoadRoomKindInfo uses usp_getRoomKindID for RoomKindInfo and separately reads enabled PlayerCount. AgentServer GameRoomHandle contains the R188607 Atelier map crosswalk and existing-room map filter, but TryCreateRoomForQuickJoin returns false when RoomKindInfo is absent. MapHolder loads tblMapInfo through usp_getMapInfo and EssenMapNumByRoomKind separately; the inspected loaders do not use EssenMapEvent/EssenMapBoardInfo. NormalRoom uses RoomKindInfo and PlayerCount for mode/capacity/start behavior; missing MapInfo remains a goal-time null-dereference risk.
- Immediate empty-room blocker remains missing essenroomkindid rows for RoomKinds392–400/402. PlayerCount and Atelier tblMapInfo rows remain absent. No safe GameMode/Channel/PlayMode, Min/Max/Use or map-rule values are established.
- Updated focused report, continuity and next-task checklist. No DB writes, C# edits, build, Server startup or live Client test were performed.
- Next: identify an authoritative source for target RoomKind metadata and PlayerCount; do not infer from Client fdRoomMode, MapOption fdNum/GameMode/Min/Max, or scoring tables. Keep create paths fail-closed.


### 2026-12-31 — Atelier entry guards and map-support source review

- Re-inspected the active Server callsites for RoomKind creation and entry. NormalRoom.EnterRoomCheck covers session/password, running-game state, competition team capacity, room capacity, kick cooldown, GM/admin presence, Assault AttackPoint, duplicate accounts and GuildMatch conditions. It does not read running-distance or EXP conditions from EssenRoomKindEntryCondition / EssenRoomKindLevelLimit / EssenRoomKindNotUseCharacter.
- Reconfirmed RoomKindInfo is loaded only from usp_getRoomKindID, while enabled PlayerCount is queried separately. MapInfo is loaded from usp_getMapInfo; RoomServer also loads EssenMapNumByRoomKind and EssenRunlympicMap. Missing Atelier MapInfo still risks a null dereference at NormalRoom.GoalIn.
- Inspected additional Client Research main files. The not-use-character lists, start-item list, Team League room-kind reward list, guild room-kind data, and Collection Renewal map settings contain no target Atelier RoomKinds/MapNums. The assist-item eligibility list includes 392–400, 401 and 402, but this is not a Server RoomKindInfo source; do not add 401 to Atelier.
- The Atelier roomentryinfo resource contains only Join_2,1,0,0. Its comments identify condition kind1 as running distance, mode0 as accepting a value at/above threshold and the script as Client-side only. Unit and zero sentinel semantics remain unknown. Created the separate parameter report reports/R188607/G01_Atelier_RoomEntryCondition_Parameters_2026-12-31.md.
- Added database/diagnostics/G01_Atelier_Entry_Guards_And_Map_Support_ReadOnly.sql with 18 SELECT-only result sets covering additional guard and map-support tables. Created reports/R188607/G01_Atelier_Entry_Guards_And_Map_Support_Source_2026-12-31.md.
- Next: user runs all 18 result sets in Navicat. Returned auxiliary data must be checked against actual active Server consumer callsites; it cannot replace the required Server RoomKindInfo, PlayerCount or tblMapInfo fields.
- No DB write, production C# change, build, startup or live Client test occurred.


### 2026-12-31 — Diagnostic amendment: query the live Assault limit

- Rechecked RoomServer MapHolder.LoadAssaultModeLimitInfo: it loads EssenAssaultModeLimitInfo (fdRoomKindID/fdAttackLimit), and NormalRoom.EnterRoomCheck enforces its value as an AttackPoint threshold.
- Added Result 19 for Atelier RoomKinds392–400/402 to the new SELECT-only diagnostic. This is a real Server-consumed entry restriction, unlike merely schema-shaped candidates.
- Current diagnostic has 19 result sets. Commit: 29610c12daf5ebe43046d3ef867a78e665fc2f5e.
- Next operator action: run the current 19-result diagnostic, return every result. Do not mistake Assault AttackPoint data for GameMode/Channel/PlayMode or PlayerCount values.


### 2026-12-31 — All 19 Atelier auxiliary guard/map-support result sets returned empty

- User reported all 19 results in G01_Atelier_Entry_Guards_And_Map_Support_ReadOnly.sql had no rows.
- Closed that candidate table set as having no target data for the Atelier RoomKind/MapNum ranges. This includes the verified Server-consumed EssenAssaultModeLimitInfo table; no Atelier AttackPoint restriction rows exist there either.
- Compared historical R188607 Client Event Channel roominfo resources: Spring2025 369–374, Summer2025 381–386, Conan2025 388–390, Atelier 392–400/402, and earlier seasonal sets. Client RoomKind-to-MapNum resource tuples are now summarized with exact blob SHAs in reports/R188607/G01_Atelier_Historical_EventChannel_RoomKind_Map_Comparison_2026-12-31.md.
- Summer2025 381–386 Server values (GameMode54/Channel61/PlayMode3) are useful controls but not an approved Atelier mapping. PlayerCount varies by RoomKind; do not infer one common Min/Max.
- Added database/diagnostics/G01_EventChannel_Historical_RoomKind_Map_Comparison_ReadOnly.sql with nine SELECT-only results for Server RoomKind rows, PlayerCount, map crosswalk, historical+Atelier tblMapInfo, map options, RoomKind attributes, MapEvent, MapBoard and Assault limits.
- Next: user runs all nine results. Compare live Server-provisioned historical Event Channel rows against the matching Client resource tuples and classify exact analogues. Do not write Atelier values until the match is sufficiently authoritative and reviewed.
- No DB mutation, production C# change, build, startup or live Client test occurred.


### 2026-12-31 — Historical Event Channel field semantics

- Inspected AgentServer TryCreateRoomForQuickJoin: RoomKindInfo is mandatory; Channel61 alone qualifies Event, otherwise RoomKindID>=310 requires an enabled PlayerCount entry.
- Inspected RoomServer NormalRoom.setGameMode and CheckReadyPlayerNum: GameMode54 defaults to 8 slots/is8Player; enabled PlayerCount overrides maximum and supplies the MinUser start check.
- Inspected PlayMode behavior: PlayMode2 auto-readies entrants; PlayMode3 does not.
- Inspected map startup/goal path: setMapNum tolerates absent MapInfo, but GoalIn dereferences MapInfo.GoalInLimitTime without validating TryGetValue.
- Added the source-verified runtime semantics to G01_Atelier_Historical_EventChannel_RoomKind_Map_Comparison_2026-12-31.md. This explains why the historical diagnostic must query RoomKindInfo, PlayerCount and tblMapInfo independently; it does not authorize copying Summer values to Atelier.


### 2026-12-31 — All nine historical Event Channel comparison results returned

- Processed the user's nine Navicat result sets for Server RoomKindInfo, PlayerCount, EssenMapNumByRoomKind, tblMapInfo, MapOption, RoomKindAttr, MapEvent, MapBoard and Assault limits.
- Every historical Event Channel Server RoomKind in the returned range used GameMode54/Channel61. PlayMode varied in older seasons, while recent 2024–2025 Event Channel rows341–386 consistently used PlayMode3. Treat 54/61 and recent PlayMode3 as strong historical-family candidates for Atelier, not direct target rows.
- Confirmed Client fdRoomMode is a separate domain: Spring2025 values305–310 and Summer2025 values318–323 map to Server GameMode54.
- No Atelier PlayerCount rows exist. Historical Min/Max varies by RoomKind; Spring2025 369–374 use1/8/1, while Summer2025 381–386 vary across 4/8, 8/8 and 12/12.
- No Atelier EssenMapNumByRoomKind rows exist. Spring2025 map pools are sometimes one-to-many, so no artificial one-map crosswalk should be assumed.
- No tblMapInfo rows exist for Atelier maps5314,5315,80301,80302,5316,5317,5318. This remains a goal-time risk in NormalRoom.GoalIn.
- MapOption has only two target map rows (5314 and5315). fdNum is not RoomKindID; its GameMode is not Server RoomKindInfo GameMode; its Min/Max is not PlayerCount. A concrete mismatch exists for Summer Map5308: MapOption8/8 versus RoomKind381 PlayerCount4/8.
- EssenRoomKindAttr has Spring2025 control rows only; no Atelier attributes. No EssenMapEvent, no relevant MapBoard rows and no Assault limits.
- Updated historical comparison report and created separate Room Provisioning Parameters report. Added a SELECT-only schema preflight for essenroomkindid as the next operator action.
- No DB mutation, production C# change, build, startup or live Client test performed.


### 2026-12-31 — Exact RoomKindInfo schema returned; reversible test prepared

- User supplied SHOW CREATE TABLE for essenroomkindid: fdRoomKind varchar(100) NULL, fdRoomKindName varchar(50) NULL, fdRoomKindID int PK NOT NULL, fdGameMode smallint NOT NULL, fdChannel tinyint NOT NULL, fdPlayMode int NULL; sole index is PRIMARY(fdRoomKindID), InnoDB utf8mb4_general_ci.
- Re-inspected the active AgentServer and RoomServer RoomHolder loaders: they consume only RoomKindID, GameMode, Channel and PlayMode; nullable text columns are not used by these loaders. Test uses NULL names rather than inventing enum strings.
- Prepared a controlled RoomKindInfo-only test for IDs392–400/402 using historical-family candidates GameMode54/Channel61/PlayMode3. GameMode/Channel are supported by the full returned Event Channel history; PlayMode3 is supported by recent 2024–2025 seasonal records, but all remain test candidates, not direct Atelier DB facts.
- Added all-or-none guarded Apply SQL and exact-value ledger-based Rollback SQL. Apply refuses if a target ID already exists or a trigger is attached; records rollback markers only after all ten rows insert. Rollback deletes only unchanged rows recorded by the test batch.
- No PlayerCount, MapOption, map crosswalk, MapInfo or RoomKindAttr changes are included. Both AgentServer and RoomServer require restart to reload RoomKindInfo caches.
- Test boundary is empty-room QuickJoin creation/entry only. Missing Atelier MapInfo still makes race GoalIn unsafe; PlayerCount remains unknown; MapOption12/12 for map5315 is not a substitute.
- No DB write, service restart, build or live Client test was performed by this work session.


### 2026-12-31 — Atelier RoomKindInfo Apply succeeded; all ten rows read back

- User executed the guarded Apply SQL in Navicat. Gate result: 0 existing target rows, 0 triggers, INSERT GATE OPEN.
- Apply result: 10 inserted rows and 10 rollback ledger rows.
- Verification result showed RoomKinds392–400 and402 each as GameMode54 / Channel61 / PlayMode3, with nullable fdRoomKind/fdRoomKindName blank/NULL. Ledger result contained all ten.
- Status is now operator-applied and DB-readback verified; not yet service/runtime or live Client verified.
- Next test is restart of AgentServer and RoomServer, then Atelier Join_1 (RoomKind392 / Map5314) room creation/entry only. Collect AgentServer + RoomServer log lines and Client outcome.
- Do not Ready/start/GoalIn: all seven Atelier tblMapInfo rows remain absent, and no PlayerCount or EssenMapNumByRoomKind rows were added. Keep rollback ledger until the controlled test is accepted or rolled back.


### 2026-12-31 — Atelier map-card disablement and partial Event GUI diagnosis

- Reviewed the user's screenshot: Atelier page loads, while all ten Join cards appear grey/Preparing.
- Confirmed Research Client roominfo lists Join_1..Join_10 → RoomKinds392–400/402 and MapNums; binary SelectModeDlg GUI contains Join_1..Join_10 and DisJoin_* controls. Layout resources exist.
- Inspected user Library packet capture `intercept.txt`, line624: Client sends PlayerCount List Request raw1122/logical455; Server replies ACK raw481/logical1624 with 430-byte body and count35. Decoded records include historical Event Channel RoomKinds369–374 and381–387, but none of Atelier392–400/402.
- Inspected active AgentServer RoomHolder: `RoomKindPlayerNum` is loaded only from `EssenCompetitionEvent_PlayerCount WHERE fdUse=1`. Active serializer `CompetitionEvent_RoomKindPlayerNum` sends exactly that dictionary; source comment explicitly warns that filtering the list leaves event tabs with no enterable modes.
- User's live DB has no PlayerCount rows for Atelier. The recent RoomKindInfo Apply test changed only `essenroomkindid`. Concluded missing enabled PlayerCount allowlist is the high-confidence map-card disablement cause. Exact Client per-control Join/DisJoin branch is not yet disassembled.
- Separated three dependencies: RoomKindInfo (applied, restart needed), PlayerCount (missing, controls allowlist and Min/Max behavior), MapInfo (all seven absent, later gameplay/GoalIn risk). MapOption is not a PlayerCount substitute.
- Partial GUI feature gap is separate: EventChannelRenewalR188607Handle consumes seven raw requests without ACK until payload contracts are proven (726,799,1070,1227,1579,1797,1811). No attribution to a specific screenshot panel without new capture logs. Kept raw1811 Event User Point distinct from raw1463 Channel Info Request.
- Added focused PlayerCount UI eligibility report and read-only PlayerCount schema preflight.
- No PlayerCount DML, handler/ACK change, service restart, build or current-session live Client test occurred.


### 2026-12-31 — PlayerCount schema returned and reversible controlled test prepared

- User supplied all five Navicat preflight results. PlayerCount schema: fdRoomKindID int NOT NULL PK; fdMin int NOT NULL; fdMax int NOT NULL; fdUse tinyint NOT NULL; no additional indexes; no trigger rows.
- User's range 285–402 shows no Atelier PlayerCount rows392–400/402. Active historical rows: Spring2025 369–374 all 1/8/1; Summer2025 381–386 vary (4/8, 8/8, 12/12).
- Rechecked Research resources: all ten Atelier Join entries use TeamMode0 (Single); event is personal score. Historical evidence does not prove a deterministic MinUser rule. Prepared fdMin=1/fdMax=8/fdUse=1 only as a reversible test candidate; do not call it recovered Atelier production configuration.
- Reconfirmed AgentServer and RoomServer RoomHolder both load only fdUse=1 rows. NormalRoom applies fdMax to room capacity and fdMin to the generic RoomKindPlayerNum start gate. The PlayerCount ACK sends the full enabled dictionary.
- Added guarded Apply and conservative Rollback SQL. Apply inserts all ten or zero, requires no existing target rows, no triggers and exact RoomKindInfo 54/61/3 for all ten, and creates a dedicated rollback ledger. Rollback deletes only unchanged rows from that ledger and preserves it for manual verification.
- Updated PlayerCount parameter report, historical comparison report, NEXT_TASKS, AI_CONTINUITY and AI_WORKLOG.
- No DB write, service restart, build or live Client retest performed. Next: operator backup + Apply in Navicat, return all result sets, then restart both services and verify ACK membership/card state/Join_1 entry only. Do not Ready/start/GoalIn while Atelier MapInfo is absent.


### 2026-12-31 — Atelier PlayerCount controlled test applied; DB readback passed

- User executed the guarded PlayerCount Apply SQL in Navicat.
- Gate: 0 existing target rows and 0 triggers; inserted_rows=10; rollback_ledger_rows=10.
- Both result sets show RoomKinds392–400/402 with fdMin=1, fdMax=8, fdUse=1.
- Marked operator-applied / DB-readback verified only. Values remain reversible UI-eligibility test candidates, not recovered Atelier production values.
- Together with the prior RoomKindInfo 54/61/3 batch, the two required startup-cache datasets are now present in DB.
- Next runtime step: restart AgentServer and RoomServer; verify PlayerCount ACK includes all ten IDs, card enabled state, then Join_1 room creation/entry only.
- Keep both rollback ledgers. Do not start/finish a race because all seven Atelier tblMapInfo rows remain missing and GoalIn is unsafe.
- No service restart, build, or live Client verification has been reported.


## 2026-12-31 — G01 OfficialCompetitionOpenTime ACK source audit

### Confirmed from working-branch source
- `LobbyHandle.Handle_GetOfficialCompetitionOpenTime` reads one LE Int32 and discards it, then sends `GetOfficialCompetitionOpenTime_ACK`.
- `AgentServer/AgentServer.Packet.Send/GetOfficialCompetitionOpenTime.cs` writes logical `eServer_CHANNEL_INFO_ACK` followed by four Int32 values `1,0,0,0`.
- The serializer does not consult the event period settings, schedule tables, or a schedule holder.
- R188607 raw1463 -> logical1811 reaches this legacy handler through the documented opcode collision. The known ACK TX mapping is logical2055 -> raw350, but Client parser semantics are not established.

### Decision / proof boundary
- No field was changed to 4 or 5: four-field meanings are unknown.
- Still required: Client receive-side parser for logical2055/raw350; trace each field into Client state; prove whether the Atelier 04:00–04:59 display consumes this ACK or a separate EventChannelRenewal state.
- Full report: `reports/R188607/G01_OfficialCompetitionOpenTime_ACK_Audit_2026-12-31.md`.

### Verification
- GitHub source read only. No production source, DB, runtime configuration, build, service restart, or live Client test was changed/performed.


## 2026-12-31 — G01 R188607 Season Channel Schedule ACK wire-order correction

### Client parser evidence
- Recovered the exact supplied R188607 Client executable from Library: 50,590,720 bytes, SHA-256 `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`.
- Main dispatcher raw2117 case at VA `0x1406E51D3` calls parser `0x1407B3180`.
- Parser reads Int32 count; for each row, three strings in order then Int32 ID. It constructs 0x68-byte rows with string fields at offsets 0x00/0x20/0x40 and ID at 0x60.
- Each Client string is read by `0x1406BC330`: UInt16 byte length followed by exactly that many bytes.
- Server `PacketWriter.WriteAnsiFixed_intSize` writes a 2-byte length plus TRAnsi bytes, so no string-prefix width change was required.

### Defect and fix
- Before correction the server serializer emitted ID first, then Start/End/RoomKinds. This does not match the R188607 parser and shifts parsing from the first field onward.
- Added profile-specific serializer overload. R188607 now sends Start, End, RoomKinds, ID. Existing one-argument constructor defaults to the pre-existing legacy field order.
- Added `SendSeasonChannelSchedule` profile helper in `CompetitionEventHandle.cs` and routed all six known send sites through it. Non-R188607 profiles retain their prior layout.
- No opcode, DB data, activation value, schedule formatting, or RoomKind list was changed.

### Test / status
- Added `tools/tests/r188607_season_channel_schedule_wire_layout_acceptance.js`.
- Re-fetched the changed serializer, handler, PacketWriter, opcode map and test from GitHub. In-memory source assertions: 16/16 passed.
- Committed Node test was not run locally. No Release build, DB write, restart, live capture, or R188607 Client test occurred.
- Atelier GUI contains `ScheduleInfo` with default `00:00 ~ 00:00`; the raw2117 parser's row vector is handed to an event-listener callback. Direct final setter-to-control correlation remains pending, so classify the schedule ACK as a strong cause candidate, not yet a live display fix.

Detailed report: `reports/R188607/G01_SeasonChannelSchedule_R188607_WireLayout_Correction_2026-12-31.md`.

### Next action
Perform Release build and controlled R188607 test; capture raw2117 and decode Start|End|RoomKinds|Id. Verify the visible ScheduleInfo control. If the packet parses but the control is still static, trace the callback-to-control setter. Independently verify the current `competitionEventUsingRoomKind` DB list includes RoomKinds392–400/402; this patch does not modify DB configuration.


## 2026-12-31 — Follow-up: trace Atelier ScheduleInfo formatter

- Inspected native Client function VA `0x140170140`, called from the nearby Atelier scenario UI update path.
- It performs a named control lookup for `ScheduleInfo` using the embedded string at VA `0x141CD9C98`.
- It contains the no-schedule placeholder `--:--` (VA `0x141CD9C90`) and the formatter `{0:02}:{1:02} ~ {2:02}:{3:02}` (VA `0x141CD9C70`).
- It sends text through the control's virtual setter at vtable offset +0x30.
- Before formatting, the function reads two values from the singleton returned by `0x14003B050`, at offsets +0x9708 and +0x9710, and combines these with Client clock state.
- The exact writer of those two state fields has not been found. It is not yet established that the parsed raw2117 schedule-row vector writes them; retain this as the next proof boundary.
- Updated detailed report: `reports/R188607/G01_SeasonChannelSchedule_R188607_WireLayout_Correction_2026-12-31.md`.
- Next: trace initialization/writes of singleton offsets +0x9708/+0x9710 and follow parser callback wrapper 0x141636910. Do not guess time values or change raw350.



## 2026-12-31 — G01 R188607 NextGameInfo schedule-bounds push

### Client parser
- raw381 / logical546 dispatches to parser 0x14079D9D0. It reads Int32 result, UInt16, byte, byte. Only result=0 enters the success parser; nonzero result does not update ScheduleInfo bounds.
- Success parser 0x140762200 reads two header Int32 values, record count and 9-byte rows, then two Int64 timestamps into manager +0x9708/+0x9710. These are the same fields read by native ScheduleInfo renderer 0x140170140.
- Following fields are a UInt16-length string, Int32, another UInt16-length string, byte, and nested list. Nested parser 0x140761820 supports count=0 without row payload.
- `Utility.ConvertToTimestamp` uses local-epoch milliseconds after GameDate Gregorian normalization.

### Source implementation
- Added R188607 success-layout overload to `AgentServer/AgentServer.Packet.Send/CompetitionEvent_NextGameInfo.cs`, using status 0, parser-aligned field sizes/order, supplied timestamps and empty ancillary lists.
- Original single-argument constructor retained exactly for legacy behavior.
- `LoginTrafficManager.LoginProcess` pushes the success overload only for ClientProfileId R188607, after `CompetitionEventHandle.SendAlreadyJoinedAtLogin`.
- Daily bounds: 04:00:00.000 to 04:59:59.999. If login is at/after today's end, next day's window is sent.
- Diagnostic: `R188607_NEXT_GAMEINFO` with user number and exact bounds.
- Added `tools/tests/r188607_next_gameinfo_schedule_ack_acceptance.js`.

### Verification / outstanding
- Read back all modified server/test files and ran in-memory source assertions: 25/25 passed.
- Acceptance script has not been launched as a local Node process. No C# build, DB write, server restart, live login, packet capture or Client GUI verification.
- The separate user-reported closed state `04:59 - 05:00` is not yet explained or implemented. The current fix only provides the active time bounds and before-open next-window behavior.

Detailed report: `reports/R188607/G01_NextGameInfo_R188607_ScheduleBounds_2026-12-31.md`.

### Next actions
1. Run consolidated AgentServer Release build.
2. Restart AgentServer and log in with R188607. Confirm `R188607_NEXT_GAMEINFO` log and capture raw381; confirm result=0 and the two timestamps are decoded correctly.
3. Confirm before-open `--:--` and active-window `04:00 ~ 04:59`.
4. Continue the native close-state path for `04:59 - 05:00`; do not mark it complete based only on the current renderer trace.


## 2026-12-31 — G01 ScheduleInfo closing-minute state transition

### Native Client state-machine evidence
- Disassembled full updater VA 0x140170140.
- It sets ScheduleInfo to `--:--` first, then compares current adjusted time against raw381-populated manager bounds.
- Before start: state1, placeholder stays.
- During [start,end] inclusive: state2, string formatter renders both bounds as `HH:mm ~ HH:mm`.
- After end: state0, placeholder stays.
- This explains the exact need for a second bound update at 04:59 to display the user's close-state `04:59 ~ 05:00`.

### Source change
- Refactored LoginProcess to call shared `LoginTrafficManager.SendR188607ScheduleInfo`.
- Helper sends Daily 04:00:00.000–04:59:59.999 outside the closing minute; during 04:59 it sends Closing 04:59:00.000–05:00:00.000. After normal interval it selects the next day.
- Added `R188607ScheduleInfoActor` to existing compiled `LoginTrafficActor.cs`; the actor broadcasts at most once per local date during 04:59 to logged-in R188607 connections only.
- `LoginTrafficManager.Init` starts this actor with unique Quartz job name `R188607ScheduleInfoDailyClose` independently of optional `useLoginTrafficManager`.
- Acceptance test `tools/tests/r188607_next_gameinfo_schedule_ack_acceptance.js` now covers this state transition and actor behavior.

### Verification
- GitHub readback assertions passed **31/31** for serializer, login helper, actor, project compile inclusion, timestamp helper and raw381 map.
- No local Node run, C# build, DB mutation, restart, clock simulation, raw381 capture, or live Client test. Do not mark build/client verified.
- The closing broadcast follows the user's stated daily phase and is not yet gated by a proven event activation DB flag.

Detailed report: `reports/R188607/G01_NextGameInfo_R188607_ScheduleBounds_2026-12-31.md`.

### Next
Run Release build, then test the four boundaries: before 04:00, 04:00–04:58, 04:59, and after 05:00. Confirm raw381 timestamps, actor log count and ScheduleInfo text at each phase.


### Namespace compile-boundary correction
- During the source review, caught that the new actor had initially been appended after the original namespace-closing brace.
- Fixed it by wrapping `R188607ScheduleInfoActor` in a second `namespace AgentServer.Holders` block inside the existing file.
- Verified the existing AgentServer.csproj explicitly compiles `AgentServer.Holders\LoginTrafficActor.cs`; no project item is needed.
- Expanded the acceptance test to assert the actor's namespace. After correction, GitHub readback assertions passed 31/31.
- The C# project has still not been compiled; this is source-level structural validation only.


## AUTHORITATIVE CORRECTION — R188607 raw381 has NO result/status preamble (verified against supplied Client EXE)

- Re-materialized the exact R188607 executable `trgame_unpacked(1).exe` from Library and rechecked SHA-256: `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`.
- Dispatcher raw381 case VA `0x1406E3E6B` calls wrapper `0x14079D9D0`. The wrapper does `lea rcx,[singleton+0x9700]`, calls parser `0x140762200` directly with the packet reader, then invokes listener vtable offset `+0x2150` with the parsed structure. There is **no** result/status header on this path.
- The parser at `0x140762200` consumes: Int32 header1, Int32 header2, Int32 recordCount; if count>0 each record is Int32 + Int32 + byte + byte + byte (= **11 bytes**); then Int64 start at destination +0x08, Int64 end at +0x10, length-prefixed string +0x18, Int32 +0x38, length-prefixed string +0x40, byte written to +0x70, nested parser destination +0x60. Nested parser `0x140761820` reads an Int32 count and accepts zero.
- The function `0x14079DA40` that starts by reading Int32/UInt16/byte/byte belongs to the **next dispatcher case**, not raw381. Prior notes describing it as raw381's result/status parser were incorrect and are superseded by this correction.
- Corrected `CompetitionEvent_NextGameInfo.cs`: removed the erroneous 8-byte result/status preamble. The R188607 body now begins exactly with three Int32 values (header1=0, header2=0, count=0), followed by the two timestamps and remaining fields. The legacy one-argument constructor is unchanged.
- Updated `tools/tests/r188607_next_gameinfo_schedule_ack_acceptance.js` to require the direct-parser field order, exactly three Int32 values before the timestamps, and no short/byte status preamble.
- Native ScheduleInfo updater `0x140170140` reads the same singleton +0x9708/+0x9710 bounds. It accepts equality at start and end; it returns to placeholder only when current time is strictly greater than end. Therefore the already-implemented Daily (04:00:00.000–04:59:59.999) and Closing (04:59:00.000–05:00:00.000) intervals remain aligned with the recovered Client comparisons.
- Current R188607 closing-minute implementation remains in scope: login helper selects Daily or Closing, and one-second Quartz actor broadcasts Closing once per local date to already logged-in R188607 clients. This broadcast is not yet gated by a proven DB event activation flag.

**Verification limits:** source-level readback only. Do not claim Node execution, C# Release build, server restart, actual raw381 capture or live Client verification. Exact correction is recorded in `reports/R188607/G01_NextGameInfo_R188607_ScheduleBounds_2026-12-31.md`.

**Next action:** verify current branch readback, then do the Release build and controlled boundary tests at 03:59, 04:00, 04:58, 04:59, exactly 05:00, and just after 05:00. For packet validation, decode three leading Int32 values (not status bytes), then both Int64 timestamp bounds.


### Atelier ScheduleInfo parameter report — 2026-12-31

Separate parameter record created:
`reports/R188607/G01_Atelier_ScheduleInfo_Daily_Closing_Parameters_2026-12-31.md`.

It records proven Daily bounds 04:00:00.000–04:59:59.999 and Closing bounds 04:59:00.000–05:00:00.000; inclusive start/end comparisons; Client's actual tilde separator; local-epoch millisecond timestamp semantics; Server/Client timezone assumptions; R188607 profile scope; one-second closing actor; DB activation gating not yet applied; risks and exact live boundary test matrix. It explicitly states that the schedule is currently hard-coded in Server code, not loaded from DB, and does not itself authorize event entry/reward claims.


### Latest G01 schedule-source verification — 2026-12-31

- Re-fetched eight authoritative source/test files from the current working branch after the raw381 preamble correction and the Quartz startup guard update.
- GitHub readback source assertions passed **43/43**. Checks include direct raw381 body order/no preamble/three leading Int32 values; unchanged legacy constructor; daily/closing windows; R188607 profile filter; actor once-per-date filtering; QuartzActor initialized before the sole LoginTrafficManager.Init call; existing project compile item; timestamp utility; and raw381/logical546 mapping.
- This is not execution of the committed Node acceptance script. No C# Release build, DB change, AgentServer restart, clock simulation or live Client test has occurred.
- Parameter record: `reports/R188607/G01_Atelier_ScheduleInfo_Daily_Closing_Parameters_2026-12-31.md`. It includes exact daily/closing bounds, inclusive comparison semantics, timezone assumptions, event activation gating boundary and a worked 2027-01-01 UTC+07:00 raw381 timestamp example.
- Next: consolidated AgentServer Release build, then live boundary checks at 03:59:59.999, 04:00, 04:58, 04:59, 05:00 exactly and just after 05:00; verify raw381 first three Int32s and the two Int64 bounds. Confirm server timezone before comparing against the worked sample.


### Current-HEAD raw381 wire-width / payload validation — 2026-12-31

- Extended `tools/tests/r188607_next_gameinfo_schedule_ack_acceptance.js` to inspect `PacketWriter.cs` and `NetPacket.cs`: short/UInt16=2 bytes, Int32=4, Int64=8, ANSI string prefix=UInt16 TRAnsi byte length, default NetPacket writer little-endian.
- Empty-list raw381 internal payload is **43 bytes including the two-byte opcode** (2 opcode + 3×4-byte Int32 + 2×8-byte timestamps + 2-byte empty string prefix + 4-byte Int32 + 2-byte empty string prefix + 1-byte boolean + 4-byte nested count). Does not include outer TCP framing/checksum.
- Current-HEAD GitHub source readback assertions passed **43/43** across serializer layout, exact direct parser header, writer widths, LE encoding, payload size, profile-guarded time segments, Quartz actor/startup order, R188607 filtering, opcode mapping, project inclusion and workflow/test/report links.
- This is readback/source assertion work only. The committed Node acceptance test was not run as a process; no Release build, DB write, AgentServer restart, raw381 capture or live Client boundary test occurred.
- Test blob at this checkpoint: `4ebeed236aa5e50deb6ce76fd9cf919e90e8af92`.
- Updated parameter report: `reports/R188607/G01_Atelier_ScheduleInfo_Daily_Closing_Parameters_2026-12-31.md`. It contains the 43-byte payload math and timezone-qualified timestamp example.
- Consolidated workflow remains manual-only; a G01 ScheduleInfo Node guard is now included. It has not been triggered.



### Additional Atelier resource schedules isolated — 2026-12-31

- Research repo `Vaelith7K/TalesRunner-R188607-Server-Research`, main HEAD `b3d8e191e06aadc5932c1b74cd3066180571bceb`.
- Resource `script/eventchannel/winter2025/atelier_collection_category.data`, blob `b4175e65528d38bb091671dc4defe2776e642a3e`: CollectionType175, Schedule_Start `2025-12-09 00:00:00`, Schedule_End `2027-06-11 05:00:00`.
- Resource `script/eventchannel/winter2025/atelier_myateliercollectiondata.data`, blob `38c3aac03da4566b097f218723e800dfdb4e3031`: CollectionType187, Schedule_Start `2023-06-01 00:00:00`, Schedule_End `2027-09-13 06:00:00`.
- These are per-panel Client resource date windows, not raw381 daily/closing values. Their parser, timezone, comparison semantics and effect on Server request gating are unresolved. Do not transfer these values to raw381 or DB settings.
- Ruled out: `atelier_leaflet.txt` has no literal 04:00/04:59/05:00 or Schedule_Start/End fields; `atelier_scenariodata.data` contains party configuration/localized NPC text, not these time windows. Spring Channel step-reward config is not Atelier schedule data.
- Dedicated parameter report: `reports/R188607/G01_Atelier_CollectionResource_ScheduleParameters_2026-12-31.md`.
- Next proof: trace Client parsers/callsites that consume Schedule_Start/End for CollectionType175 and 187; determine timezone, comparison operators, disable/hide behavior and any request suppression. Keep this separate from ScheduleInfo manager offsets +0x9708/+0x9710.



### G01 Atelier schedule source separation — 2026-12-31

- Additional Research repo review (main HEAD `b3d8e191e06aadc5932c1b74cd3066180571bceb`) isolated two panel-specific Client resource schedules:
  - CollectionType175, `atelier_collection_category.data` blob `b4175e65528d38bb091671dc4defe2776e642a3e`: 2025-12-09 00:00:00 to 2027-06-11 05:00:00.
  - CollectionType187, `atelier_myateliercollectiondata.data` blob `38c3aac03da4566b097f218723e800dfdb4e3031`: 2023-06-01 00:00:00 to 2027-09-13 06:00:00.
- These resource dates are not the raw381 daily/closing ScheduleInfo bounds. Parser, timezone and comparison semantics remain unresolved. Separate report: `reports/R188607/G01_Atelier_CollectionResource_ScheduleParameters_2026-12-31.md`.
- Native binary contains adjacent resource/type metadata strings: `ClientScheduleOpen_Test` VA 0x141CE3DC8, `CTREventChannelCollection` 0x141CE3E28, `CTREventChannelCollection_MultiUI` 0x141CE3E70, `Schedule_End` 0x141CE3EE8, `Schedule_Start` 0x141CE3EF8, `DisableImg` 0x141CE3F08, `TabBtnName` 0x141CE3F18. No function/callsite is yet proven for ClientScheduleOpen_Test; keep it classified as a native metadata candidate.
- Current-HEAD GitHub source readback assertions for raw381 work now pass **43/43**, including opcode/byte writer widths, Int32/Int64 widths, TRAnsi UInt16 prefix, little-endian PacketWriter and 43-byte internal payload calculation. This is not local Node execution, build, or live Client verification.
- Next: trace native loader / method dispatch for CTREventChannelCollection and how TabData Schedule_Start/End controls DisableImg or panel behavior. Keep separate from raw381 QWORD manager state.



## LATEST AUTHORITATIVE G01 UPDATE — Atelier Collection tab date gate traced (2026-12-31)

### Scope and resources
- Still G01 only. Client binary trgame_unpacked(1).exe, 50,590,720 bytes, SHA256 9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4, ImageBase 0x140000000.
- Research repo main HEAD b3d8e191e06aadc5932c1b74cd3066180571bceb.
- CollectionType175: script/eventchannel/winter2025/atelier_collection_category.data, blob b4175e65528d38bb091671dc4defe2776e642a3e, Start 2025-12-09 00:00:00, End 2027-06-11 05:00:00, CollectionGroup21.
- CollectionType187: script/eventchannel/winter2025/atelier_myateliercollectiondata.data, blob 38c3aac03da4566b097f218723e800dfdb4e3031, Start 2023-06-01 00:00:00, End 2027-09-13 06:00:00, CollectionGroup23, GetRewardIndividual=true.
- These are per-panel Client resource dates, not raw381 Daily/Closing values and not manager +0x9708/+0x9710.

### Native parser and TabData row layout
- Correct string VAs (earlier §8 addresses were file offsets treated as RVAs, and were low by 0xC00): ClientScheduleOpen_Test 0x141CE49C8; CTREventChannelCollection 0x141CE4A28; CTREventChannelCollection_MultiUI 0x141CE4A70; DisMent 0x141CE4A98; Schedule_End 0x141CE4AE8; Schedule_Start 0x141CE4AF8; DisableImg 0x141CE4B08; TabBtnName 0x141CE4B18.
- Main row parser 0x140201050; collection vtable 0x141CD9F70 slot +0xF8. MultiUI parser 0x1402019A0 at slot +0x100.
- TabData fields: Index +0x28, TabBtnName +0x30, DisableImg +0x50, Start QWORD +0x70, End QWORD +0x78, CollectionType +0x80, DisMent +0x88.
- Schedule_Start parser lookup 0x140201560 -> date helper 0x14012BC20 at 0x14020158B -> store +0x70. Schedule_End lookup 0x1402015D5 -> helper at 0x140201600 -> store +0x78.

### Date conversion and clock domain
- 0x14012BC20 calls 0x141939F00 with Client global timezone offset 0x1428E36B4.
- 0x141939F00 uses SystemTimeToFileTime, subtracts FILETIME epoch global 0x1428E36D8, converts ticks to milliseconds and subtracts timezone offset.
- Initial Client binary value at 0x1428E36B4 is 25,200,000 ms = UTC+07:00. A runtime override was not observed; do not assume deployed configuration cannot change it.
- Current Client timestamp comes from 0x140ECD820. Parsed resource timestamps and current time are compared in this adjusted millisecond domain.

### Strict date gate and override
- Tab selection/date gate 0x1401FF210 (collection vtable +0xC0) finds the row by Index in object map +0x2720, reads Client time, then reads ClientScheduleOpen_Test through setting helper 0x14007F050 with fallback argument zero.
- Ordinary allowed condition is strict: now > Start AND now < End. Equality at either endpoint is outside range.
- When in range or override nonzero, invokes refresh vtable +0xD8 (0x1401FFB30), updates selected Index +0x2740, state +0x2744 and CollectionType +0x2748.
- When out of range and override zero, passes DisMent to message helper 0x1400CA740 and returns without selecting tab. No Event Channel packet send was identified on this blocked selection path; this is not proof of universal Server-side authorization.
- ClientScheduleOpen_Test is an actual setting key; nonzero bypasses the date restriction. Its deployed runtime value remains unknown.

### Independent UI consumers
- TabBtnName: resolve by name through 0x1416D6C70; compare row Index to current selection; helper 0x1416D4610 sets selected byte flag +0x1FF and may call related-control transition slot +0x168.
- DisableImg: refresh method 0x1401FFB30 calculates Boolean true when out of date range and override zero; resolves row +0x50 name through 0x1416D6C70; invokes the resolved control's virtual slot +0x08.
- RTTI/vtable cross-check: CGUIControl 0x141F60B78, CGUIImageCtrl 0x141F62230, CGUIButton 0x141F60410, and CGUIImageButton 0x141F61F88 share slot +0x08 target 0x140E6B520.
- 0x140E6B520 toggles GUI control flags bit 0x02 at object +0x18 according to the Boolean, unless flag bit 0x100 is set; on update it also clears bit 0x04. Exact visual meaning of bit 0x02 is not identified; do not label it as hide/disable without renderer proof.
- DisMent is passed only by out-of-range selection path to 0x1400CA740 -> message manager 0x14136D640 -> formatter 0x140029EA0 -> forwarder 0x14136D6B0. Final presentation surface is not traced; supplied DisMent values are empty.

### Separation from raw381
- Collection date parser writes TabData row +0x70/+0x78. raw381 writes Client singleton ScheduleInfo manager +0x9708/+0x9710. Do not merge these schedule sources or reuse their DB settings.

### Remaining proof boundary and next actions
1. Identify visual meaning of GUI flag bit0x02 from a concrete renderer/paint/interaction path.
2. Trace DisMent through 0x14136D6B0 to final UI only if needed for G01.
3. Determine deployed ClientScheduleOpen_Test value from actual Client configuration; the Research XML assets do not show it.
4. Inspect Server-side date enforcement/claims separately; native UI gate is not security authorization.
5. Live test CollectionType175 and 187 immediately before Start, exactly at Start, inside, exactly at End and immediately after End. No live test has occurred.

Detailed report: reports/R188607/G01_Atelier_CollectionResource_ScheduleParameters_2026-12-31.md.


## G01 AUTHORITATIVE FRONTIER — Atelier Collection tab date gate and Server request cross-check (2026-12-31)

- Client binary SHA256: 9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4, ImageBase 0x140000000.
- Research resource values: CollectionType175 / Group21 Start 2025-12-09 00:00:00, End 2027-06-11 05:00:00 (blob b4175e65528d38bb091671dc4defe2776e642a3e); CollectionType187 / Group23 Start 2023-06-01 00:00:00, End 2027-09-13 06:00:00 (blob 38c3aac03da4566b097f218723e800dfdb4e3031).
- Client native parser 0x140201050 writes TabData fields: Index +0x28; TabBtnName +0x30; DisableImg +0x50; Schedule_Start QWORD +0x70; Schedule_End QWORD +0x78; CollectionType +0x80; DisMent +0x88. The collection object vtable slot +0xF8 points to this parser; MultiUI slot +0x100 points to 0x1402019A0.
- Correct VAs for resource keys (older §8 values were off by 0xC00): ClientScheduleOpen_Test 0x141CE49C8; CTREventChannelCollection 0x141CE4A28; CTREventChannelCollection_MultiUI 0x141CE4A70; DisMent 0x141CE4A98; Schedule_End 0x141CE4AE8; Schedule_Start 0x141CE4AF8; DisableImg 0x141CE4B08; TabBtnName 0x141CE4B18.
- Date parser helper 0x14012BC20 -> conversion helper 0x141939F00. It converts SYSTEMTIME to FILETIME, subtracts FILETIME epoch 0x1428E36D8, scales to ms, then subtracts Client global timezone offset 0x1428E36B4. Initial binary offset=25,200,000 ms (UTC+07:00); runtime override is unknown. Client current adjusted time from 0x140ECD820.
- Tab gate 0x1401FF210 (collection vtable +0xC0) looks up row by Index then enforces strict condition now>Start && now<End. Exact equality at Start or End is closed. Setting ClientScheduleOpen_Test read through 0x14007F050 bypasses this gate when nonzero; deployed value unknown.
- Successful gate selects CollectionType and calls refresh method 0x1401FFB30 (vtable +0xD8). Out-of-range path routes DisMent through helper 0x1400CA740 then returns without selecting tab.
- TabBtnName is resolved by generic control resolver 0x1416D6C70 and updated as selected state through 0x1416D4610 (byte flag +0x1FF; related control transition +0x168).
- DisableImg is separately resolved through the same resolver and receives date-derived Boolean via common control vtable slot +0x08. CGUIControl/CGUIImageCtrl/UIButton/UIImageButton vtables all map slot+0x08 to 0x140E6B520. That method toggles control flags bit0x02 at object +0x18 (guarded by bit0x100) and clears bit0x04 when it updates. Visual meaning of bit0x02 is not proven; do not call it hide/disable yet.
- DisMent goes through message manager 0x14136D640 / formatter 0x140029EA0 / forwarder 0x14136D6B0. Final display surface not traced; supplied resource values are empty.

### Server cross-check (proven source, no DB execution)
- ClientConnection.cs intercepts raw2169/inner2/Group21 and calls AtelierCategoryGroup21R188607Handle. This handler maps Group21 -> CollectionType175, counts distinct owned fdID from essenitem_collectionrenewal_itemlist joined to tblavataruser, filtered by fdType=175 and fdUse=1; it sends inner5 status0/count. It has no schedule/date/activation check.
- ClientConnection.cs also intercepts raw2169/inner2/Group23 and calls MyAtelierGroup23R188607Handle. It maps Group23 -> CollectionType187, uses the same count query with fdType=187 and fdUse=1; it has no schedule/date/activation check.
- Raw2169/inner6 My Atelier reward calls ItemCollectionR188607Handle, which is capture-only: logs request, returns handled, no DB write and no ACK because inner7 EVENT_REWARD_ACK transaction/data source is unproven. Therefore no claim authorization/date-gate conclusion is possible for rewards.
- Precise conclusion: Client UI tab selection enforces strict date bounds; two implemented Server read handlers do not duplicate that gate. This does not prove other server detail/reward paths or security behavior. Individual reward claim path remains unimplemented/capture-only.
- Source blobs at inspection: ClientConnection.cs c8eeb900b4e4a663d8b8d68f35564376fa188f60; AtelierCategoryGroup21R188607Handle.cs af425191ab522c1ac5748d5b38faff974915ecb6; MyAtelierGroup23R188607Handle.cs 282b2617bc79d95c17c0c84ad93e56c379be02ad; ItemCollectionR188607Handle.cs ce76aa441880b0cc595cb191f2918334fe5384ee.

Detailed parameter report: reports/R188607/G01_Atelier_CollectionResource_ScheduleParameters_2026-12-31.md. Its §§9–10 contain exact VAs, field offsets, strict boundary semantics, consumer wiring and Server handler findings.

### Remaining G01 proof boundary / next work
1. Determine runtime ClientScheduleOpen_Test value from actual deployed Client config; Research clientsettinggame/network/ui XML files do not define it.
2. Identify visual meaning of GUI control flag bit0x02 at 0x140E6B520 via a specific renderer/interaction path before calling DisableImg visibly hidden/disabled.
3. Trace DisMent to its final visible UI surface only if needed.
4. Establish whether server has another authoritative date gate for Collection detail or reward operations. Current Group21/Group23 handlers only answer counts; My Atelier claim is capture-only.
5. Boundary-test both CollectionTypes immediately before start, exactly at start, inside, exactly at end, immediately after end. No DB, build, runtime or live Client test occurred in this investigation.


## G01 UPDATE — Collection Client setting search and Server boundary acceptance test (2026-12-31)

- Enumerated Research repo script/*.xml: 28 XML files inspected at Research main HEAD b3d8e191e06aadc5932c1b74cd3066180571bceb. No ClientScheduleOpen_Test literal in any inspected XML, including clientsettinggame/network/ui/channel/filegroup and configuration.xml. Deployed runtime key remains unknown; another source/default path may populate it.
- Server source confirms raw2169/inner2 Group21 and Group23 are intercepted in ClientConnection before legacy fallback and only for logged-in R188607 profiles.
- Group21 handler maps to CollectionType175 and counts distinct user-owned fdID from essenitem_collectionrenewal_itemlist joined to tblavataruser, filtering fdType=175, fdUse=1; it returns inner5 status0/value. No Schedule_Start/End, ClientScheduleOpen_Test, DateTime/GameDate or event activation gate in this handler.
- Group23 handler maps to CollectionType187 and applies the same count query with fdType=187, fdUse=1; no date gate in the read handler.
- My Atelier reward inner6 handler remains capture-only. It expects the distinct inner7 EVENT_REWARD_ACK body but performs no DB write and sends no ACK. Do not infer reward authorization/date gating from this not-yet-implemented path.
- Added tools/tests/r188607_atelier_collection_schedule_server_boundary_acceptance.js and a manual static-validation step in .github/workflows/r187237-room-compat-build.yml. The guard checks group/type mapping, raw request shapes, SQL count filters, current lack of schedule gate in the two count handlers, dispatch/profile ordering, and the capture-only claim boundary.
- The committed test and workflow step have not been run. No C# Release build, DB mutation, service restart or live Client boundary test.
- Parameter report updated: reports/R188607/G01_Atelier_CollectionResource_ScheduleParameters_2026-12-31.md §§10–12. It documents Client vs Server authority boundary and the 28-file XML search.

### Next exact G01 actions
1. Establish the deployed ClientScheduleOpen_Test runtime value from actual Client configuration; do not infer from the absent Research XML key.
2. Trace GUI flag bit0x02 at control object +0x18 through the renderer/interaction code to identify what the DisableImg control actually does.
3. Trace DisMent helper 0x14136D6B0 to final visible message surface only if necessary.
4. Decide with Client evidence whether Server needs an authoritative CollectionType175/187 date gate; the read handlers currently do not enforce Client dates, and the reward claim path is still capture-only.
5. Live boundary-test both CollectionTypes immediately before start, exactly at start, inside, exactly at end, and immediately after end. No live test has occurred.


## G01 ADDENDUM — DisableImg control flag vs actual visibility query (2026-12-31)

- Re-opened SHA-verified Client executable (50,590,720 bytes, SHA256 9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4) and disassembled visibility/traversal helpers.
- `0x1416D9170` is a recursive parent visibility query: follow parent pointer at control +0x80; a visible parent returns true; otherwise the local byte at control +0x5C is returned.
- `0x140E6B520`, called by the `DisableImg` control's vtable slot +0x08, changes flags DWORD bit0x02 at control +0x18 (unless bit0x100 blocks updates) and clears bit0x04 after update. It does not write the visibility byte +0x5C.
- `0x1416D8720` separately iterates child controls and invokes child vtable slot +0xD8 only when child flags at +0x18 include bit0x40 and bit0x02 and do not include bit0x01. This proves bit0x02 participates in a generic child update/traversal path, not its exact visual meaning.
- Correct conclusion: the schedule gate writes a common control flags bit via DisableImg. The explicit visibility query uses +0x5C, therefore do not call bit0x02 hide/visible. Need to trace child +0xD8 consumer/render path to identify bit semantics.
- Detailed report §9.5 and new §14 updated: `reports/R188607/G01_Atelier_CollectionResource_ScheduleParameters_2026-12-31.md`.
- GitHub source/documentation readback assertions for Server boundary/test/workflow had passed 15/15 before this addendum. This is not Node script execution. No C# Release build, DB write, service restart, raw packet capture or live Client test.
- An attempt to clone via local Git failed because the runtime has no DNS/network access to github.com; use the GitHub connector for repository reads/writes. Do not claim local Node/Release execution.

### Next exact step
Trace child vtable slot +0xD8 reached from `0x1416D8720` (base CGUIControl target `0x1416D90F0`) and identify where flags bit0x02 affects rendering/input. Keep `DisMent` final presentation and runtime ClientScheduleOpen_Test value as separate unknowns; do not modify Server/DB date gates until a Client-owned or Server-owned schedule source is proven.


## G01 ADDENDUM — DisableImg child layout/update path (2026-12-31)

- Client binary SHA256 remains 9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4.
- `0x1416D8720` is a generic child traversal helper. It checks child flags DWORD at +0x18: bit0x40 set, bit0x02 set, bit0x01 clear; only then invokes child vtable slot +0xD8.
- Base CGUIControl implementation of +0xD8 is `0x1416D90F0`. It checks child layout descriptor at object +0xF0, reads parent pointer +0x80 and parent bounds +0xD0..+0xDC, calls geometry helper `0x1416E6D50`, and writes the child rectangle at +0xF4.
- Therefore bit0x02 is proven as a prerequisite for this child layout/update traversal. It is not the direct visible byte: `0x1416D9170` recursively checks parent +0x80 and returns local visibility byte +0x5C when no parent is visible. The setter `0x140E6B520` changes bit0x02 at +0x18, not +0x5C.
- Remaining unknown: whether the date-gated `DisableImg` control is hidden, displayed, enabled, disabled, or otherwise affected by separate render/input logic. Do not name a visual meaning solely from its resource field name.
- Detailed report sections 9.5, 13–15 updated: `reports/R188607/G01_Atelier_CollectionResource_ScheduleParameters_2026-12-31.md`.
- No production code or DB change; no local Node test, Release build or live Client test. The committed source-level Server-boundary guard remains included in the manual workflow and is not yet executed.

### Next exact Client target
Trace the actual renderer/input path that consumes the `CGUIControl` flags bit0x02 or the `DisableImg` control's own type (TabBtn1DisImg in both supplied resources). Determine whether the control is visually drawn, receives hit testing, or merely gets layout refreshed. Do not change resource dates or add Server date enforcement until that Client behavior and Server authority requirement are proven.


### Latest native schedule override xref audit — 2026-12-31

- Re-opened the SHA-verified R188607 Client binary and searched all direct code references to `ClientScheduleOpen_Test` at VA `0x141CE49C8`. There are **five** references:
  1. `0x1401FF334` — Collection Tab selection gate `0x1401FF210`.
  2. `0x1401FFC60` — Collection refresh `0x1401FFB30`.
  3. `0x1402088EE` — Atelier Collection panel Date/GuideBtn/GradeTabBtn/GetBtn updater `0x140208660`.
  4. `0x14030E340` — additional setting/time helper `0x14030E290`, called from `0x14030D229` in surrounding method `0x14030D180`; downstream owner/return contract not fully assigned.
  5. `0x14038AED6` — generic custom-text UI loader `0x14038AD00`.

- The first three are Collection-specific and all access the same Client singleton map at +0x93C8. Their normal Collection TabData gate is strict: allowed only while `now > Start && now < End`; exact equality at either endpoint is outside the range. `0x140208660` uses `0x140ECD820` + `0x140ECDB50` for the current Client millisecond timestamp and applies that state to Date/GuideBtn/GradeTabBtn/GetBtn controls.

- The generic loader `0x14038AD00` reads resource keys `Check_Time`, `StartTime` and `EndTime`. When Check_Time is true and ClientScheduleOpen_Test is zero, it allows equality at both ends (`StartTime <= now <= EndTime`). It is called from eight observed callsites: `0x1403418DF`, `0x14038C6CA`, `0x140390109`, `0x1403903D8`, `0x1405F6A16`, `0x140FC0160`, `0x14103BF02`, `0x141243E9C`. Not all caller feature owners are classified yet.

- **Risk correction:** `ClientScheduleOpen_Test` is a shared singleton setting, not a Collection-only switch. A nonzero override can bypass date checks outside the two Collection tabs, including the generic custom-text UI loader. Do not turn it on as an unproven Collection fix. The key-map population source and actual deployed runtime value are still unknown; the observed getter falls back to 0 only when the key is absent.

- Followed blocked row `DisMent` through the Message Manager: gate `0x1401FF210` → wrapper `0x1400CA740` → manager singleton `0x14136D640` / method `0x14136D6B0` → child control named `Message` → text setter at vtable +0x30. Research `gui/message.gui` has Dialog/StaticText Message (blob `01a303939fe4142068de0b720ce84a470e3b8f37`). This proves generic Dialog text routing, not a toast type. Both Atelier resource rows have empty DisMent.

- Clock correction: `0x140ECD820` returns the Client clock manager; `0x140ECDB50` computes the current clamped millisecond timestamp. Do not treat it as day ordinal.
- Dedicated parameter report updated: `reports/R188607/G01_Atelier_CollectionResource_ScheduleParameters_2026-12-31.md`, now §§16–18 contain the five xrefs, generic loader, Message dialog route and clock clarification.
- No resource value, runtime Client setting, Server code, DB value or event activation flag was modified. No live Client config inspection, Node execution, Release build, AgentServer restart or Client boundary test was performed.

**Next exact targets:** identify the setting-map population path for singleton +0x93C8; determine which configuration source can assign ClientScheduleOpen_Test; classify the owner of helper 0x14030D180/0x14030E290; map the eight 0x14038AD00 callers before considering any global override. Keep this within G01 and do not use the override speculatively.


### G01 — ClientScheduleOpen_Test Server-setting source completed — 2026-12-31

**Client receive path now confirmed**
- R188607 raw193 = `eServer_GET_SERVERSETTING_INFO_ACK`, logical1200. Dispatcher case VA `0x1406CBC90` clears and rebuilds the shared map.
- RTTI identifies the dispatcher method's secondary `CNetClientManager` base with offset +8. Parser access at secondary `this+0x93C0` is exactly complete-object `CNetClientManager+0x93C8`, the map previously identified by Collection schedule consumers.
- raw193 body is Int32 row count, then key and value length-prefixed strings per row. Pair builder `0x1403D7E30` copies first string as key and second as value; insert helper `0x140180610` adds to the map. Post-load byte at complete object +0x93D8 is set and callback vtable slot +0x2B0 runs.
- R188607 raw1201 = `eServer_GET_SERVERSETTING_INFO_CHANGED_ACK`, logical2021. It uses the same map: type1/type2 upsert key/value; type3 finds and deletes key. Client handler VA `0x1406CC02E`; map helpers `0x140518070`, `0x14002B0D0`, `0x140180F80`, `0x140787110`.

**AgentServer delivery path**
- `ServerSettingHolder.LoadServerSettingInfo` reads `fdKey, fdValue, fdOnlyServerSetting` from `tblserversettinginfo`.
- `BuildClientSettingPacket` filters out `OnlyServerSetting=true`, writes logical1200 + count + key/value string pairs, and caches `DBInit.GameServerSetting`.
- Login sends this cache with `NP_Byte`; ordinary `ClientConnection.SendAsync` applies profile TX translation, turning logical1200 into R188607 raw193.
- A DB row for `ClientScheduleOpen_Test` must have `fdOnlyServerSetting=0` to reach the Client. Missing or ServerOnly means Client map has no key; native getter fallback is 0.
- The only R188607 memory-only default currently added by the holder is `useCompetitionEvent=34`; it is unrelated. No automatic default for `ClientScheduleOpen_Test`.
- Server setting manager edits SQL directly; it does not refresh local `ServerSettingHolder`, rebuild `DBInit.GameServerSetting`, or send `ServerSettingChange`. The main `Reload tblServerSettingInfo` button sends reload messages to LB and RoomServer, not the AgentServer local cache. Restart/reinitialize AgentServer to reload a Navicat edit before the next raw193 login packet.
- Added R188607-only startup log `R188607_CLIENT_SCHEDULE_OVERRIDE` with Missing/ServerOnly/ClientVisible, exact value, OnlyServer flag and raw193 inclusion. No key is seeded or changed.
- Existing `ServerSettingChange` serializer emits one type1 row for raw1201; its use by the setting manager has not been observed.

**Files / test**
- New acceptance test: `tools/tests/r188607_atelier_schedule_setting_raw193_delivery_acceptance.js`.
- Added to manual workflow `.github/workflows/r187237-room-compat-build.yml`.
- Detailed source trace and read-only SQL query: `reports/R188607/G01_Atelier_CollectionResource_ScheduleParameters_2026-12-31.md` §19–20.
- Read-only Navicat query:
```sql
SELECT fdKey, fdValue, fdOnlyServerSetting, fdDesc
FROM tblserversettinginfo
WHERE LOWER(REPLACE(fdKey, ' ', '')) = 'clientscheduleopen_test';
```

**Verification:** current source readback assertions passed **22/22** across holder, serializer, login sender, NP_Byte, TX resolver, mapping, admin edit/cache boundary, acceptance test and manual workflow. This is not running the Node file or workflow. No current DB row/value was queried, no DB write, no AgentServer Release build/restart, no raw193/raw1201 capture, and no live Client test.

**Next exact action:** obtain the read-only Navicat row result above; compare it to the new startup log after AgentServer restart. Do not set the value nonzero before deliberately testing its impact on all five shared ClientScheduleOpen_Test consumers.
