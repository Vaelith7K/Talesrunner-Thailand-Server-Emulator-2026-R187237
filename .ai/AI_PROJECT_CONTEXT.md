# AI Project Context — TalesRunner R188607

> Internal working notes for the coding assistant. Read this file and `AI_WORKLOG.md` before making repository changes. These notes are operational context, not a substitute for source code, packet captures, or client-side evidence.

## Project identity

- **Active client/protocol target:** TalesRunner **R188607**.
- **Repository:** `Vaelith7K/Talesrunner-Thailand-Server-Emulator-2026-R187237`.
- **Active working branch verified on 2026-12-13:** `work/r187237-room-inner-opcode-compat`.
- The repository name contains R187237 for historical reasons. Do **not** infer that R187237 is the active target. The README on the working branch explicitly identifies R188607 as the active default Client protocol profile and R187237 as an isolated compatibility profile.
- Treat the user's supplied R188607 Client/Opcode CSV and `trgame_unpacked.exe` as important protocol evidence. Do not invent their local paths, hashes, or contents; retrieve the actual file/evidence when needed.

## Working rules

1. Before editing, inspect the current branch and relevant files. Do not assume a remembered commit SHA is still the branch head.
2. Keep R188607 as the active target unless the user explicitly changes it.
3. Analyze the Client as well as the server when protocol behavior is unclear. Separate observed facts, inferred behavior, and unverified hypotheses.
4. Do not use Qoder or Cline. Do not propose those workflows.
5. Make a coherent set of related changes before reporting build results. The user prefers a consolidated **Release** build review rather than repeated per-file build reports.
6. Do not claim a build or live-client test passed unless its output/evidence was actually observed.
7. Preserve unrelated systems and custom helper files. Avoid broad reverts or branch switches without explicit need.
8. Record significant investigation, edits, decisions, test outcomes, blockers, and next steps in `AI_WORKLOG.md` as work proceeds.
- **GitHub checkpoint rule:** every substantive G01 research batch must append its evidence/frontier report and update `.ai/NEXT_TASKS.md` plus `.ai/AI_CONTINUITY.md` on this working branch before the session ends. Each checkpoint must include exact Client/research revisions, confirmed findings, ruled-out candidates, remaining proof boundary, and the next concrete address/callsite to inspect. Do not leave a completed research batch only in chat; commit and read the files back from GitHub.
9. Never store credentials, passwords, access tokens, private keys, or live player secrets in these notes.

## Active execution override — 2026-12-22

Only G01 Lobby Event is the active implementation queue. `.ai/WORK_REGISTRY.md` defines the nine groups and `.ai/NEXT_TASKS.md` is the only active task list. The older StatSystem SavePage work stream and planned P1/P2 order below are historical context, not the current priority. Continue from `.ai/AI_CONTINUITY.md` and the R188607 Type47 reports; do not start Type155 or other groups while G01 is active.

### Current Type47 gate correction
- Actual PartyType comparator: `0x140D3F510`; it reads manager `+0x9788` and checks strict bounds 147/150 from packed DWORD `0x00960093` at `0x14016BDB6`.
- `0x140D3FFF0` is the separate follow-on vtable `+0x18` flag check, not the PartyType comparator.
- Current LOGIN_OK writes UInt16 zero at the Client gate read; it does not send Account.PartyType there. `usp_login.partyType` initializes Account.PartyType; positive persisted fdPartyType may override; successful PartyUserInfo and PartyJoin ACKs can write the Client field.
- R188607-only Server diagnostics tag PartyUserInfo/PartyJoin packet source, PartyType and SubPartyType. The next decisive runtime evidence is these logs correlated with raw2170 command4 from the same session.

---
## Historical prior work stream — StatSystem SavePage (not active)

### StatSystem — SavePage

- The working-branch version of `AgentServer/AgentServer.Packet/StatSystemHandle.cs` was inspected on 2026-12-13.
- Current handler reads leading `page` and `count`, then `count` node pairs, `claimedRemain`, a repeated page value, and expects one trailing sequence byte.
- It validates count (0–64), exact payload length, duplicate/negative node values, repeated-page equality, and trailing-byte count; then calls `StatSystemSp.SavePage`, reloads a snapshot, and sends `StatSystemSavePageAck`.
- This confirms the current server implementation shape only. It does **not** prove the R188607 client accepts the ACK or that SavePage works end-to-end.
- Next: verify the R188607 ACK receive-side layout (still pending), inspect persistence/state semantics, and verify runtime RX/TX/broad mapping settings. The SavePage request repeated-page parser is now wired into the actual first-stage fallback.

### Planned investigation order

1. Complete StatSystem SavePage request/ACK validation.
2. Investigate Avatar behavior and protocol.
3. Investigate GuildMatch behavior and protocol.
4. Investigate Room behavior and protocol.
5. Consolidate changes, then perform the requested Release build review.
6. Test against the actual R188607 client and record exact outcomes.

## Important distinction

A source file containing R188607 comments or a README naming R188607 is not sufficient proof of live compatibility. Mark a feature as **implemented**, **build-verified**, and **client-verified** separately.

## Continuity metadata

- Initial notes were committed on 2026-12-13:
  - `AI_PROJECT_CONTEXT.md` commit: `31a62ca2b32cce99b2ac912106e979cfa4c4445e`
  - `AI_WORKLOG.md` commit: `f771804bd999277982f4d74f1538386ded7065cb`
- The work-log commit above is the latest commit created by this note-initialization sequence. Re-check the branch head before subsequent edits; do not assume it remains current.

## StatSystem routing and mapping findings — 2026-12-13

- R188607 CSV and `R188607OpcodeTable` confirm these outer mappings:
  - SavePage RX 1470 -> logical 90; ACK TX logical 1541 -> wire 1177.
  - SetPageNum RX 661 -> logical 81; ACK TX logical 707 -> wire 774.
  - SaveTitle RX 1130 -> logical 479; ACK TX logical 742 -> wire 954.
  - MyInfo RX 67 -> logical 186; ACK TX logical 1490 -> wire 250.
- `ClientConnection.EncryptPacket(..., applyOuterOpcodeTranslation=true)` calls `Profile.Tx.Resolve` before framing/encryption. `SendAsync(NetPacket)` uses this translation path. `SendAsyncRaw` explicitly bypasses it. StatSystem ACK serializers use ordinary `SendAsync`, so TX translation applies when the profile gate is active.
- `R188607OpcodeTable.ApprovedRxEntries` and `ApprovedTxEntries` are currently empty. `R188607BroadTestMappingSet` derives a broad inverse map from every non-identity manifest row. `ProtocolProfile.Create` selects this broad set only when `EnableBroadSystemMappings=true`; RX/TX gate flags must also be enabled.
- `AgentServer/AgentServer/Conf.cs` source defaults: profile R188607, RX and TX translation true, broad mappings true. `Form1` reads optional settings.ini overrides; explicit false can disable either direction or broad mappings. The actual runtime settings.ini was not inspected, so deployed gate state remains unverified.
- Dispatch clarification: no direct StatSystem switch cases exist in `ClientConnection.HandleReceived`, but this does not mean the handlers are unreachable. The default path calls `PackedAckMap.TrySendEmptyAck` first; its StatSystem branches handle MyInfo, SetPageNum, SaveTitle, and delegate SavePage to `StatSystemHandle`. `LobbyUnhandledHandle` is only reached if the first-stage fallback does not consume the opcode.
- Existing ACK serializer is in `AgentServer/AgentServer.Packet.Send/StatSystemMyInfoAck.cs`. SavePage ACK currently emits logical opcode, result=0, page, node count, node pairs, per-page remaining points, selected/last-slot value. This body has not been verified against R188607 client receive-side parsing.
- Current repository tree contains no separately named StatSystem SavePage acceptance test; do not rely on earlier wording that a static acceptance assertion had been updated.

## Current live SavePage route — 2026-12-13 correction

- Correct receive flow: `ClientConnection.HandleReceived` default branch -> `PackedAckMap.TrySendEmptyAck` -> (if not consumed) `LobbyUnhandledHandle.TryHandle`.
- `PackedAckMap` intercepted StatSystem requests before the second-stage `LobbyUnhandledHandle`; the latter already had cases calling `StatSystemHandle`, but those were shadowed.
- The active `PackedAckMap` SavePage branch now delegates to `StatSystemHandle.HandleSavePage`, so the R188607 repeated-page validation is on the live source path.
- `StatSystemHandle.HandleSavePage` now also sends the established post-save `eServer_GET_USER_CHARACTER_ATTR_ACK` and `GET_AVATAR_ACK` after the SavePage ACK, preserving the former PackedAckMap side effects.
- The old direct switch-case experiment in `ClientConnection.cs` was reverted. No direct StatSystem cases remain there.
- MyInfo, SetPageNum, and SaveTitle are still handled by their existing first-stage PackedAckMap branches; the duplicate second-stage LobbyUnhandled cases remain shadowed. Do not change those paths casually.
- SavePage ACK's final selected/last-slot value is still awaiting Client receive-side verification. The current dedicated handler uses `snapshot.LastSlot`; the former inline parser echoed the trailing repeated-page value. Do not assume either is correct until the Client parser is traced.
- Static in-memory checks against current fetched source passed 17/17. This was not execution of the committed Node runner, not a Release build, and not a live-client test.

## Client ACK callback reconnaissance — 2026-12-13

- SHA-verified Client binary: Library `trgame_unpacked(1).exe`, SHA-256 `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`, ImageBase `0x140000000`.
- The binary contains callback labels for:
  - `CTRStatSystemManager::onRecvStatSystem_MyInfo_OK`
  - `CTRStatSystemManager::onRecvStatSystem_SaveMyInfo_OK`
  - `CTRStatSystemManager::onRecvStatSystem_SetPageNum_OK`
  - corresponding failure callbacks for MyInfo, SaveMyInfo, SetPageNum, SaveTitle; and SaveTitle OK.
- Disassembly xrefs locate the MyInfo OK callback body near `0x1403849B0`, SaveMyInfo OK near `0x140384E10`, and SetPageNum OK near `0x140385100`. These are manager/UI callbacks operating on already-parsed data, not the raw network ACK parser.
- The SaveMyInfo callback iterates page node/value entries and consumes a per-page remaining-point value from its parsed data structure. This is consistent with the broad fields emitted by the current SavePage ACK, but it does not prove the wire order, result handling, or final selected-slot field.
- Do not change ACK body serializers based only on these callback observations. The raw receive-side ACK parser and exact field consumption remain pending.

## Raw ACK receive-path reverse engineering — 2026-12-13

- Re-materialized Library `trgame_unpacked(1).exe` (50,590,720 bytes) and confirmed its SHA-256 remains `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`.
- PE32+ x64, ImageBase `0x140000000`; GNU `objdump` can disassemble it in this environment. No Capstone/radare2/Ghidra tooling is installed here.
- Confirmed manager/UI callback bodies and event-forwarding wrappers:
  - MyInfo manager callback: `0x1403849A0`; event wrapper calls it at `0x14161BE07`.
  - SaveMyInfo/SavePage manager callback: `0x140384E10`; event wrapper at `0x14161BF50` calls it at `0x14161BF6C`.
  - SetPageNum manager callback: `0x140385100`; event wrapper calls it at `0x14161C292`.
  - SaveTitle event wrappers are around `0x14161C0B0` (OK) and `0x14161C1D0` (Failed).
- SaveMyInfo callback consumes an already-parsed object: page-indexed manager entry is selected using the second argument; a vector-like node list is read from object offsets 0x00/0x08 (begin/end), and remaining points from offset 0x18. It merges node selections into the selected page's in-memory state. This is downstream callback behavior, not raw ACK parsing.
- The function at `0x140383950` seen in event wrappers is manager/singleton initialization/access, not the network parser; do not mislabel it as the ACK parser.
- The event wrapper table near file offset `0x1F52F80` contains pointers to StatSystem event wrappers, but the mapping from wire ACK opcode to parser and the raw field reads have not yet been resolved.
- No ACK serializer changes made. The SavePage ACK field order, result byte, page value, node count/pairs, remaining SP, and any final slot field remain unverified from raw client receive parsing.
- Current branch head when this note was written: `928db8fbcff7c2c1cc496cc4b4c0c295718411d7`.

## Immediate next steps

1. Identify the Client receive dispatcher/parser table entry that routes wire ACK 1177 (SavePage) to the SaveMyInfo event wrapper.
2. Trace its reads in order and widths, including whether it consumes result byte, page, count, node pairs, remain SP, and any trailing selected slot.
3. Repeat for MyInfo ACK wire 250 and SetPageNum ACK wire 774; inspect SaveTitle ACK wire 954 if practical.
4. Only then adjust server ACK serializers. Run static acceptance checks, then a consolidated Release build and Client test.

## SavePage ACK serializer vs callback evidence — 2026-12-13

- Current server SavePage ACK serializer writes logical ACK opcode, result=0, page, node count, node/value pairs, page remaining SP, then an integer parameter currently passed as `snapshot.LastSlot`.
- The SaveMyInfo manager callback at Client VA `0x140384E10` receives a page key as its second argument and an already-parsed object pointer as its third argument. It reads remaining SP from object offset `0x18` and iterates node/value pairs from the vector-like range at offsets `0x00` and `0x08`.
- That callback does not visibly read object offset `0x1C`; this is not proof that the wire parser ignores the final ACK field, because the parser may consume it separately or place it in a field unused by this callback.
- The old server inline branch treated the request's repeated page field as the ACK's final integer. The current handler validates repeatedPage == page, then sends snapshot.LastSlot. The correct ACK final integer is still an open question; do not choose between these values without tracing the raw Client ACK parser.


## SaveMyInfo event-wrapper disassembly — 2026-12-13

- Re-opened the SHA-verified Client executable and disassembled the event-wrapper region around `0x14161BF50` and `0x14161C000`.
- The SaveMyInfo wrapper at `0x14161BF50` calls the manager callback at `0x140384E10` with the manager/context pointer, result code, and an already-prepared data pointer. The callback call is explicit at `0x14161BF6C`.
- The SavePage event wrapper at `0x14161C000` is a separate wrapper and dispatches via an event-handler virtual function slot after manager/singleton access. It is not itself the raw byte-stream parser.
- A contiguous function-pointer region in `.rdata` contains pointers to these event wrappers (including SaveMyInfo, SaveTitle, and SetPageNum wrappers). This is evidence of an event callback table/vtable region, not yet proof of the network opcode dispatch table. Do not label it as the raw packet parser.
- This pass did not locate a reliable direct xref from the event wrapper table to the raw network receive dispatcher. The wire-opcode-to-parser registration/mapping remains open.
- No ACK serializer change, C# source change, build, or live-client test was performed.


## Full R188607 readiness mandate — 2026-12-13

- User explicitly expanded the scope: audit and complete **all systems** so the server can be opened for R188607, not only StatSystem. Proceed systematically without asking the user to restate context.
- Treat "ready to open" as a gated outcome, not a promise: source implementation, protocol evidence, database compatibility, service-to-service routing, Release build, runtime configuration/startup, and live Client verification must be tracked separately.
- Solution projects verified from `TR_SERVER.sln`: `LocalCommons`, `AgentServer`, `CommunityAgentServer`, `LoadBalanceServer`, `RelayServer`, `RoomServer`, and `TRServerSetup`.
- Readiness audit must cover cross-cutting infrastructure plus gameplay domains: login/session and account lifecycle; lobby/profile/avatar/stats; inventory/storage/equipment; shop/cash/payment; missions/quests/attendance/events; guild/friends/mail/community; room creation/join/ready/start/end/rewards; game modes/maps/items; GuildMatch; relay/networking; database procedures/schema/events; config/setup/deployment/logging.
- Do not equate a name in an opcode table, a broad RX/TX translation mapping, or a handler stub with a working feature. For every feature distinguish: mapped, dispatched, body parsed, state/persistence correct, ACK serializer verified against Client, build-verified, runtime-verified, and live-client-verified.
- Keep the requested consolidated Release build review after a coherent set of source corrections. Current environment has GitHub repository access but no demonstrated local Windows/MSBuild runtime in this turn; do not claim a build from source inspection alone.

## StatSystem first-pass routing gap discovered — 2026-12-13

- Rechecked branch head: `work/r187237-room-inner-opcode-compat` is identical to commit `4653e1c2f9f560f530bab810944c59743e66ed70` at this pass.
- Actual dispatch remains `ClientConnection -> PackedAckMap.TrySendEmptyAck -> LobbyUnhandledHandle`.
- SavePage is delegated from PackedAckMap to `StatSystemHandle.HandleSavePage`, so its repeated-page parser is on the live source path.
- **Important unresolved inconsistency:** SetPageNum and SaveTitle are still consumed by inline branches in `PackedAckMap.TrySendEmptyAck`; their corresponding `LobbyUnhandledHandle -> StatSystemHandle` branches are shadowed. Thus the stricter dedicated parsers are not currently the live path for those two operations.
- The active inline SetPageNum branch defaults/clamps an invalid page into the range before calling `StatSystemSp.SetActivePage`, then sends SetPageNum ACK, Character Attribute ACK, Avatar ACK, and an asynchronous profile refresh. The dedicated handler instead rejects invalid page/payload lengths and only sends the SetPageNum ACK. Any consolidation must preserve verified refresh side effects while deciding correct invalid-page semantics from Client evidence.
- The active inline SaveTitle branch parses page + u16 Big5 title, updates the in-memory title, invokes `usp_StatSystem_SetPageTitle`, catches/logs SQL exceptions, and still sends a success ACK. It permits legacy page 0 title rows. The dedicated handler calls transactional `StatSystemSp.SaveTitle` and emits a failure ACK on exceptions. This is a concrete persistence/ACK consistency risk, but do not switch paths until page-0 compatibility and ACK body semantics are checked.
- The StatSystem ACK classes currently include a MyInfo body labelled R186632, and SavePage ACK's final integer is still unverified against the R188607 raw Client receive parser. Do not call StatSystem client-ready yet.
- No source code was changed during this first expanded-scope audit pass.

## Current audit priority

1. Finish StatSystem end-to-end (all four request paths, ACK receive parser evidence, SQL invariants, active bonuses applied to character stats, and side effects).
2. Build a domain-by-domain coverage matrix from all seven solution projects and opcode manifests; identify active handlers vs stubs/ignored packets.
3. Audit login/session and lobby/account/avatar/inventory/shop systems before deeper room modes, because these are startup and shared-state dependencies.
4. Audit RoomServer inner protocol and Agent<->Room packed-envelope routing, then GuildMatch and individual game modes/rewards.
5. Audit CommunityAgentServer, LoadBalanceServer, RelayServer, database routines/events, and TRServerSetup/runtime bundle.
6. Add focused automated checks and fix high-confidence defects; only then run one consolidated Release build and staged live Client tests.


## R188607 mapping inventory — 2026-12-13

- AgentServer generated outer manifest `AgentServer/AgentServer.Structuring.Opcode/R188607OpcodeTable.cs`: 726 exact-name entries; 18 identity pairs; 708 non-identity pairs; no duplicate raw keys and no duplicate logical keys in the generated manifest.
- `R188607BroadTestMappingSet` builds RX and TX dictionaries from every non-identity row in that manifest. `ApprovedRxEntries` and `ApprovedTxEntries` remain empty. Therefore broad mode enables 708 generated translations per direction; this is a compatibility test map, not evidence that 708 packet bodies/handlers are ready.
- RoomServer generated inner translator `RoomServer/RoomServer.Structuring.Opcode/R188607RoomOpcodeTranslator.cs` declares 259 matched eRoom names and contains forward + reverse dictionaries. Name matching is still only mapping evidence; each inner packet's dispatch and body contract requires separate audit.
- Major outer opcode families present include GET, SHOP, TALESKNIGHT, FISHING, COUPLE, PIERO, MESSAGE, QUEST, GUILDMATCH, COMPETITION, ITEM, MISSION, STORAGE, TOWER, COMBINATION, STAT, GUILD, FARM and many event/game-mode families. The 726 rows are not 726 complete features.
- AgentServer `ProtocolProfile.Create` selects either the empty approved manifest or the broad test manifest, and RX/TX enable flags gate translation independently. The immutable profile is snapshotted per connection.
- The solution project files confirm extensive domain handlers in AgentServer and RoomServer, plus separate CommunityAgentServer, LoadBalanceServer, RelayServer, LocalCommons, and TRServerSetup projects. This defines the initial full-system audit surface; no complete feature coverage claim is made yet.


## Early handler-coverage red flags — 2026-12-13

- A preliminary name-based scan of the 325 outer manifest entries ending in `_REQ` or `_PROTOCOL` found 301 referenced somewhere in the three main Agent dispatch/fallback files (`ClientConnection.cs`, `PackedAckMap.cs`, `LobbyUnhandledHandle.cs`), while 24 names were not referenced there. This is **not** a final missing-handler count: aliases, numeric raw/special dispatch, and dedicated handler wrappers (e.g. `PieroOlympicHandle.TryHandle`) must be included before classifying.
- `LobbyUnhandledHandle.TryHandle` invokes `PieroOlympicHandle.TryHandle` before its switch. The current PieroOlympic handler returns canned ACK classes for its info/points/shop/level-up/join requests; the shop-buy and join requests consume at most one int and do not visibly perform a purchase/party transaction in this handler. Mark this domain as stubbed pending proof that another service performs the state changes.
- Lobby fallback has explicit consume-without-response paths, including success judgement, a Quest Interrogation request group, and Oneday Buff load (comment says empty buffs: consume, send nothing). These may be intentional for particular client flows but are not evidence of full feature implementation; check Client expectations and UI effects.
- `PackedAckMap` has a request→ACK catalogue that uses generic `PackedEmptyAck` for many features unless an earlier special branch handles them. This must be classified as a protocol stub vs a legitimate empty response per opcode; do not count table presence as implementation.
- These are audit flags, not a blanket instruction to implement every legacy feature. Determine whether each R188607 Client actually exposes/uses the feature and what its ACK/data contract is before implementing it.


## StatSystem SaveTitle live-route correction — 2026-12-13

- Updated `PackedAckMap.TrySendEmptyAck` so SaveTitle delegates to `StatSystemHandle.HandleSaveTitle` rather than the permissive inline stored-procedure branch.
- The active route now uses the R188607 request length check (page u32 + title length u16 + Big5 bytes + sequence byte), and transactional `StatSystemSp.SaveTitle` persistence. Database failure is handled by the dedicated failure path instead of being logged and followed by a false success ACK.
- Verified the transactional persistence method still accepts legacy page 0, writes the title row in a transaction, and updates the in-memory title only after commit. This preserves the explicit legacy page-0 compatibility while improving persistence correctness.
- Updated `tools/tests/r188607_statsystem_dispatch_acceptance.js` with checks for live delegation, exact framing, page-0 compatibility, and transaction semantics.
- Manual assertions against the freshly fetched branch source passed 7/7 for this focused correction. This is not execution of the committed Node test, not a C# build, not a DB test, and not a live Client test.
- SetPageNum remains on the existing inline PackedAckMap path for now because it has profile/avatar refresh side effects that the dedicated handler does not yet preserve. It requires a deliberate consolidation before being rerouted.


## R188607 GuildMatch and Room dispatch findings — 2026-12-13

- R188607 outer GuildMatch manifest has 16 mapped entries. Eight mapped request names are directly handled in ClientConnection switch; special raw outer routes are separately handled before the switch: 561 (GuildMatch protocol), 1378 (Get Guild Info), and 191 (My Party Info). Packed Room outer 824 carries inner Room opcodes.
- R188607 Room inner special routing in GameRoomHandle.Handle_PackedRoomWrap: outer 824, registration inner wire 1326, match-action inner wire 1909. The packed match-action body is checked as Int16 status + Int64 PartyID before forwarding into RoomServer control flow. Do not confuse it with R187237 outer raw 1469 MatchAction path.
- R188607 inner translator explicitly maps 1326 -> legacy 996 (eRoom_GUILDMATCH_REGIST_MATCH_REQ) and 1909 -> legacy 109 (eRoom_GUILDMATCH_MATCH_ACTION_REQ). RoomServer AgentServer.Handle_RoomPacket is fail-closed on unmapped inner opcodes, rewrites the inner opcode, then dispatches to RoomServerHandle.Handle_StartGuildMatching / Handle_ProcessInviteForGuildMatch.
- The R188607 raw Get Guild Info response is 1447 with two Int32 fields (matchType, failedReason) and sequence. The code explicitly labels the client-side semantics provisional/unverified; no raw Client receive parser proof yet. Keep this as a GuildMatch readiness blocker.
- Preliminary RoomServer inner dispatch scan: translator contains 259 mappings; 127 names match request/request-like suffixes. 99 of those names are directly present as cases in RoomServer.AgentServer.cs; 28 are not direct cases, including notifications and several request names. This is not a missing-feature count until aliases, non-case paths, and client usage are checked.


## Room request candidates with no dispatch case — 2026-12-13

- Exact enum/name comparison confirms seven R188607 mapped Room request names have no direct switch case in RoomServer.AgentServer.Handle_RoomPacket: eRoom_SIEGE_MODE_BASE_CHANGED_REQ (wire 513), eRoom_IN_GAME_PORTAL_ENTER_REQ (1322), eRoom_IN_GAME_PORTAL_ACTIVE_REQ (1628), eRoom_SELECT_RANDOM_INSTANCE_TEAM_REQ (1723), eRoom_Runlympic_RACE_END_REQ (2198), eRoom_ROUND_START_REQ (2257), eRoom_ROUND_ALIVE_REQ (2260).
- These names exist in RoomOpcodes.cs with matching legacy logical values, so they are not merely missing enum aliases. Current GameModeHandle has no portal, Runlympic, round-start, or round-alive handlers. This is a strong candidate gap for those modes, but Client use and whether the packets are intentionally unsupported still need confirmation.
- AssaultModeHandle has some assault-mode handlers, but the specific Siege Mode base-change request has no dispatch case. Verify whether Siege is active in R188607 client before implementing.
- The remaining unmatched Room request-like names are largely *_NOTIFY messages and need directionality analysis; do not classify notifications as missing handlers without confirming client-to-server direction.


## Service startup failure guard correction — 2026-12-13

- Fixed four startup entry points that called a bool-returning Boot() but ignored false: LoadBalanceServer Program, CommunityAgentServer Program, RelayServer Program, and RoomServer Form1.
- Each now returns immediately if Boot() fails, preventing actors/listeners from starting with partially initialized/default endpoints or after RoomServer DB initialization fails.
- AgentServer Form1 already had an if (!Boot()) return guard and was left unchanged.
- Added tools/tests/r188607_startup_boot_guard.js to check all four guards.
- Manual assertions against freshly fetched remote source passed 9/9 (four code guards + five test-script content checks). The Node test file itself has not been executed; no build/runtime test was run.


## Shop character purchase repair atomicity — 2026-12-13

- Audited ShopHandle's duplicate-character recovery path. After the shop stored procedure throws a Duplicate entry error, TryCompleteCharacterBuyAfterDuplicate inserts the owned-character row, character-setting row, and CPK reference row. Previously these three writes ran as separate autocommit statements; a failure midway could leave partially repaired character state while the purchase path continued to report success.
- Wrapped the ownership check and all three writes in one MySQL transaction. The repair now commits before returning true and rolls back/rethrows on any failed step; the outer catch logs and returns false.
- Added tools/tests/r188607_shop_character_repair_transaction.js to guard transaction creation, transaction-bound query/inserts, commit-before-success, and rollback.
- Manual source assertions against the fetched branch passed 8/8. The Node acceptance file itself has not been executed, and this is not a MariaDB test. Table storage engines/unique constraints and stored-procedure behavior remain to be checked against the deployed DB schema.
- No other shop purchase semantics, prices, currency deductions, or stored procedures were changed.


## New Attendance dispatch verification correction — 2026-12-13

- A follow-up audit initially suspected NEW_ATTENDANCE_RECV_REWARD_REQ was falling through to the generic empty-ACK table because its opcode appears in ReqOpcodeToAckOpcode.
- Full inspection of PackedAckMap.TrySendEmptyAck shows an explicit special branch for this opcode **before** the generic dictionary lookup. It calls AttendanceHandle.Handle_NewAttendanceReward(client, reader, last) and returns true. Thus the reward claim handler is reachable on the live first-stage fallback; do not add a duplicate ClientConnection/Lobby route and do not remove the mapping without a separate cleanup rationale.
- AttendanceHandle implements schedule lookup, reward-group detail lookup, unique claim row insertion, usp_giveItemByDescNum grants, and a transaction around the claim+item grants. Runtime readiness still depends on the deployed schedule file, reward group rows, stored procedure signature/transaction behavior, and InnoDB table availability.
- No Attendance source change was made during this check. This corrects the preliminary false-positive dispatch concern.


## Shop purchase atomicity boundary and adjacent subsystem audit — 2026-12-13

- The new transaction in TryCompleteCharacterBuyAfterDuplicate is narrowly scoped to the three-row character repair helper. It does **not** make the entire usp_shopBuyProductItemDescNum_New purchase atomic, and it does not establish whether the stored procedure partially debits currency/grants items before raising Duplicate entry. Do not describe Shop as purchase-ready based on this helper.
- The C# BuyItemCheck opens one MySqlConnection per item and calls usp_shopBuyProductItemDescNum_New with four Int32 inputs. A full multi-item atomicity claim requires the exact R188607 deployed procedure body and its transitive callees/transaction ownership, plus a staging DB test. No current R188607 SQL dump/live DB evidence was available in the repository during this pass. The earlier R187237 Task14 report is historical evidence only and must not be promoted to R188607 proof.
- ShopHandle.Handle_BuyItem reads a client-supplied item count and fixed 56-byte item records under the current parser. R187237 Task14 evidence previously marked the captured 69-byte R187237 body inconsistent with this parser; that capture is not R188607 evidence. Keep request framing open until an R188607 purchase capture/Client serializer is available.
- Adjacent route verification: GET_AVATAR_REQ, GET_AVATAR_ITEMS_REQ, shop purchase, storage list/gift/receive, MYROOM_REQ, missions and legacy attendance have explicit ClientConnection cases. New Attendance info has an explicit enum alias case; New Attendance reward is explicitly delegated from PackedAckMap to AttendanceHandle before generic ACK handling. No new Attendance routing change was needed.
- Piero Olympic remains a likely stub domain: PieroOlympicHandle returns fixed ACK objects for info/points/shop/level-up/join; shop-buy and join consume at most one Int32 and do not visibly perform purchase/party state changes. Treat as not ready if R188607 deployment is expected to expose that event; verify Client feature exposure and DB contracts before implementation.
- Mission/event status and multiple PackedAckMap entries also use padded/empty response bodies whose full Client-side data contract is not proven. Table presence or ACK emission is not feature completion.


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


## R188607 Room dispatch gap audit — 2026-12-13

- RoomServer source comparison found seven exact-name translated request opcodes with no receive-switch case:
  - wire 1723 -> logical 591: `eRoom_SELECT_RANDOM_INSTANCE_TEAM_REQ`
  - wire 513 -> logical 1171: `eRoom_SIEGE_MODE_BASE_CHANGED_REQ`
  - wire 1628 -> logical 1657: `eRoom_IN_GAME_PORTAL_ACTIVE_REQ`
  - wire 1322 -> logical 787: `eRoom_IN_GAME_PORTAL_ENTER_REQ`
  - wire 2198 -> logical 2203: `eRoom_Runlympic_RACE_END_REQ`
  - wire 2257 -> logical 2262: `eRoom_ROUND_START_REQ`
  - wire 2260 -> logical 2265: `eRoom_ROUND_ALIVE_REQ`
- Added a default warning in `RoomServer/RoomServer/AgentServer.cs` for translated Room opcodes without a handler. It logs metadata only and deliberately does not guess ACKs or mutate state.
- Removed the stale `LobbyUnhandledHandle` logical-771 branch that emitted `USE_ITEM_BY_BUTTON_ACK`. Logical 771 is `NEW_ATTENDANCE_RECV_REWARD_REQ`, and its correct `PackedAckMap` path runs first. R188607 UseItemByButton is wire 2064 -> logical 1121 and remains without a validated handler. The comparison R186937 server also lacks that handler.
- Detailed evidence: `reports/R188607/R188607_Room_Dispatch_Gap_Audit.md`.
- Static acceptance checks were extended. They are not yet executed in the user's local checkout; no Release build or live Client test has been run.


## Tower of Ordeal routing update — 2026-12-13

- Confirmed R188607 outer mappings: wire 2098 -> logical 2106 (GETITEM_REQ), wire 2100 -> logical 2108 (GET_QUIZBOX_REQ), wire 2103 -> logical 2111 (GetBoxList_REQ).
- RoomServer already implements 2106 (eRoom_GetBox) and 2108 (eRoom_GetBox2) with box parsing, quiz-answer parsing, room-state validation, reward grant, and ACK serialization.
- AgentServer previously forwarded only logical 2111 to RoomServer. It did not dispatch logical 2106/2108.
- Added AgentServer forwarding cases and guarded wrappers; RoomServer retains responsibility for parsing and rewards. Static acceptance assertions were added. Release build and live-client validation remain pending.


## R188607 Core Shop / Inventory / Avatar audit — 2026-12-13

- Confirmed dispatch routes: bag 94->80, item list 1081->799, Avatar Lock save 487->592/load 2000->767, Shop category 1689->1292, purchase 1693->142. Their matching ACK rows are present in the R188607 manifest.
- Wishlist is not complete: it routes through UnknownHandle.Handle_FFCF01 to UnknownPacket3, which sends the Wishlist ACK with constant 0L.
- UseItemByButton is mapped wire 2064->logical 1121 but has no dedicated ClientConnection receive case / validated handler. Do not guess its body parser or ACK. The old R186937 comparison server also lacked it.
- Detailed audit: reports/R188607/R188607_Core_Shop_Inventory_Avatar_Dispatch_Audit.md.
- Static acceptance assertions added; not run in a local checkout. No Release build, DB operation, or live Client test performed.


## R188607 Inventory owner-bug audit — 2026-12-13

- Carry forward only two owner-reported Inventory bugs: Item Cube Store and Equip/Unequip. Preserve prior PASS behavior for Cube Receive, Bag, Item Detail, Costume Bookmark, Experience/Level and Avatar Appearance. Player-to-player Trade is NOT APPLICABLE.
- R188607 mappings: Cube info 525->610, open 1295->1470, accept 265->890, storage list request 962->988 / ACK wire 732->logical 993, equip/unequip 51->1956 / ACK wire 1381->logical 1408. Do not import R187237 storage-list wire 2040 into R188607.
- CubeHandle already refuses stacked Store before usp_itemcube_accept; MyRoomHandle already routes confirmed equip state to Lobby ACK or Room update and does not fabricate success on DB refusal. Missing ownership data / unequip persistence remain unresolved.
- Detailed source audit: reports/R188607/R188607_Inventory_Cube_Equip_Dispatch_Audit.md. Acceptance assertions added; no local full runner, Release build or live Client test yet.

- In-room Equip/Unequip success chain also exists: Agent wrapper -> R188607 Room wire 1364/logical 1878 -> RoomServer MyRoomHandle -> owner ACK + room broadcast. Refusal ACK behavior inside Room remains unproven; do not invent one.

## Item 58018 ownership status update — 2026-12-13

- Owner supplied row on 2026-12-10: `tblAvatarUser` `fdNum=4, fdUserNum=1, fdItemDescNum=58018, fdCharacter=0, fdExp=0, fdExpireDateTime=NULL, fdCount=1, fdUsing=1, fdGotDateTime=2026-11-23 01:33:40`.
- Therefore do not describe 58018 as currently missing from `tblAvatarUser`. Historical 2026-11 refusal logs predate this row.
- Still unproven: whether live `usp_item_On` -> `usp_hasUserItem` accepts this row through the item's `EssenAvatarItemCPKRef` / position mapping, and whether a C# resolver fall-through changes the item number. Do not mutate DB/procedures or fake a success ACK. Corrected the stale MyRoomHandle comment only; runtime behavior unchanged.


## 2026-12-13 — Client-first system inventory and audit scope

- Active Client target is R188607, exact artifact `trgame_unpacked(1).exe`, SHA-256 `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`. R187237 `trgame_unpacked.exe` (SHA-256 `caa4328d361ede1756525f198a17c5834a78d0f9ae6354213b96580fc1f95922`) remains a separate comparison Client; never mix opcode numbers/layouts.
- Client inventory and dependency roadmap are recorded in `reports/ClientAudit/R188607_Client_System_Inventory.md` and `reports/ClientAudit/R188607_Client_Audit_Roadmap.md`. Inventory currently enumerates 91 system domains from opcode families, Client symbols/classes and GUI/resource paths.
- Analysis phase only: do not begin implementing a feature until the owner chooses it. A packet name or GUI resource is inventory evidence, not proof of Server support or runtime correctness.
- Keep Talesbook separate from generic item on/off and MyRoom; 58018/58019 are not MyRoom test evidence. Keep Agent outer, Room inner, Community, Relay and UDP namespaces separate.


## 2026-12-13 — Provisional Client group ROI

- Roadmap now includes a qualitative value-versus-effort assessment for all eight Client groups. Strongest compounding ROI: Character/Avatar/Inventory-backed equipment/MyRoom/Costume/Stat, Inventory/item lifecycle, and shared Room lifecycle plus one standard playable mode.
- Likely quick wins after inventory/reward foundations: attendance, simple daily missions and collection claims. Since login/lobby already works, audit/fix gaps rather than rewrite that foundation.
- Community and broad Events are high-effort expansions; client-only rendering/audio/input should not be treated as Server feature work without a proven dependency.
- Recommended vertical slice: login/lobby check → account/inventory → character state → common room → one standard mode → results/rewards → simple progression.
- Ranking is provisional and is not permission to start implementation. User will choose the first system.


## R188607 Foundation Win → Quick Win strategy (owner-approved, 2026-12-13)

- Use dependency-first prioritization: choose Foundation Wins by the number and importance of downstream Quick Wins they unlock, then implement reachable Quick Wins.
- Current order: Lobby Core + Lobby Event → Account / Player Data → Inventory + Item Lifecycle → Currency + Economy Transactions → Event / Reward Framework → Character / Avatar / Stat → Social / Community → Room / Gameplay.
- Auction is a downstream Quick Win because the R188607 Client entry is through Lobby Event UI. Establish the Lobby Event UI entry and its real Client-to-Server route before implementing Auction operations; then ensure account, inventory and currency transaction foundations are ready.
- The owner approved this priority order. First planned foundation is Lobby Core + Lobby Event. Do not begin code implementation until the owner explicitly authorizes that work.
- Keep Talesbook, generic item on/off and MyRoom separate; items 58018/58019 are not MyRoom test evidence.


## Lobby Core + Lobby Event execution state (2026-12-13)

- Owner explicitly authorized starting the first Foundation Win: Lobby Core + Lobby Event.
- Initial audit: `reports/R188607/R188607_Lobby_Event_Foundation_Audit.md`.
- Exact R188607 binary identity reverified; Client includes `EventChannelRenewalUI` and direct Auction System Lobby UI resources/classes.
- Current Server gap: no R188607 RX mapping or dedicated dispatch for EventChannelRenewal request families or direct Auction System request families. Existing Lobby Quest, Quest Event, Competition Event and Season Channel routes are distinct.
- Raw 2170 `eServer_TR_Auction_PROTOCOL` remains untranslated and collides with logical 2170 Thank Offering dispatch. Do not merge these protocol families or alter legacy Thank Offering behavior to mask the collision.
- Continue reverse-engineering exact Client bootstrap serializers/ACK parsers, then implement only evidence-backed R188607 routes. No production code/SQL change, Release build or live Client test has yet been performed in this audit.
- The authorization is for this first foundation and necessary dependencies; it is not blanket authorization to begin unrelated systems.


## Active work stream correction — R188607 Mission / Collection Helper (2026-12-15)

The historical StatSystem section and the older Mission / Collection Helper notes below are not the active task queue. G01 Lobby Event / Type47 is the only active implementation scope. Read `.ai/AI_CONTINUITY.md`, `.ai/WORK_REGISTRY.md`, `.ai/NEXT_TASKS.md` and the latest chronological entries in `.ai/AI_WORKLOG.md` before continuing:
- `reports/R188607/R188607_Collection_Helper_Server_Dispatch_Gap_Audit.md`
- `reports/R188607/R188607_Mission_Condition_Parser_Crosswalk.md`
- `reports/R188607/R188607_Mission_Validator_Context_Pointer_Addendum.md`
- `reports/R188607/R188607_Mission_CollectionRenewal_Config_Boundary_Addendum.md`

### Confirmed configuration separation
- Helper CategoryInfo schema: `fdCategory,fdMissionNum`.
- Helper StepInfo schema: `fdMissionNum,fdMissionStep,fdAchievedPoint`; AchievedPoint is a progression threshold.
- Collection Renewal ObjectInfo / SettingInfo / RankReward are a separate map-object collection and rank-reward pipeline. No MissionID/StepIndex/Category -> ObjectNum/CollectionNum/Rank bridge has been established.
- Client loader paths are separate: Helper StepInfo loader `0x1400F4580`, CategoryInfo loader `0x1400F5160`; Collection Renewal ObjectInfo loader `0x14007FB50`.
- Do not use Collection Renewal RankReward, ObjectInfo, SettingInfo, StepInfo mapped values, or legacy `EssenMissionRewardInfo.txt` as Helper reward mapping without direct Client dataflow evidence.

### Current blockers / next step
- Reward grant remains blocked: authoritative Helper reward source, exact success ACK header, 20-byte record metadata, and durable/idempotent transaction boundary are not fully proven.
- Continue the constructor/owner trace for the Mission validator context and prove or disprove identity with the Group/GroupList parser context.
- Then continue downstream Mission descriptor/Reward Step lookup tracing. Do not implement mutating Reward Step handlers or invent Client SQL.
- No production Server source, SQL, handler, or runtime configuration has been changed in this Mission research increment; no build or live Client test has been performed.


### Mission parser context refinement — 2026-12-15
- Condition Group and GroupList parser calls are branches within the same loader function `0x141722EB0`. It preserves the same incoming parent pointer and passes the same `[parent+0x08]` context to both parsers (`0x14171DA90` and `0x14171E8E0`).
- Still unresolved: whether the Mission validator caller at `0x141722BD3` uses that same parent object. Continue tracing caller/owner dataflow; do not infer tree identity from matching offsets alone.
- Updated pointer trace: `reports/R188607/R188607_Mission_Validator_Context_Pointer_Addendum.md`.


### MissionRewardInfo shared-context correction — 2026-12-15
- Supersedes the earlier assumption that `EssenMissionRewardInfo.txt` is in a separate context. The common loader `0x141722EB0` loads ConditionGroup, GroupList, MissionRewardInfo and MissionInfo through the same manager singleton `0x141722140` and shared `[manager+0x08]` context.
- Context index roles established: `+0x30` GroupList, `+0x40` MissionRewardInfo, `+0x50` MissionInfo descriptor. CategoryInfo loader resolves MissionNum against `+0x50`.
- All 103 Helper MissionIDs also appear in MissionInfo and MissionRewardInfo (640 matching reward rows). MissionRewardInfo is a strong reward-source candidate, not yet proven as the actual Reward Step grant source.
- Reward Step builder `0x1400F8830` does not directly access `+0x40`; trace caller/virtual dispatch of accessor `0x141727570` and the 20-byte ACK transformation before implementing rewards.
- Report: `reports/R188607/R188607_MissionRewardInfo_SharedContext_Candidate_Addendum.md`.


### Validator singleton/context identity — resolved 2026-12-15
- The observed Helper validation caller at `0x1400F0EB8` obtains the singleton from `0x141722140`, passes it as `this` to `0x1417224E0`, which forwards the same `RCX` to `0x1417227F0`; that function saves it in RBX and passes it to Validator `0x1417242E0`.
- The resource loader `0x141722EB0` uses the same singleton accessor and derives the parser context from `[manager+0x08]`. Thus Validator and Group/GroupList/MissionInfo/MissionRewardInfo loader paths share the same runtime manager/context object for this path.
- Remaining semantic gap: Validator second lookup tree at context `+0x00` still has no proven population source. Do not label it based on offset similarity.
- Pointer report updated with exact call chain.


### MissionRewardInfo Collection Helper UI consumer — 2026-12-15
- Accessor `0x141727570` reads the shared MissionRewardInfo tree at context `+0x40`, keyed by MissionID, and copies 20-byte records.
- A concrete Collection Helper progression/UI routine at `0x1400F7630` calls it at `0x1400F81E4`, then filters records by the selected/current step index at record `+0x10`. The filter is the step index from `[rsp+0x50]`, not the separate StepInfo mapped AchievedPoint value.
- Matching records branch on class values 100 and 2904; the class-100 branch uses the second DWORD in an item/config lookup. This confirms Client-side Helper UI consumption of MissionRewardInfo but does not yet prove actual grant semantics or connection to the Reward Step success ACK.
- Research data cross-check: all 103 Helper MissionIDs have 640 matching MissionRewardInfo rows (320 class 100, 320 class 2904); source schema is `fdMissionNum,fdClass,fdRewardID,fdAmount,fdMissionStep`. RewardInfo/StepInfo/CategoryInfo source blob SHAs are recorded in `reports/R188607/R188607_MissionRewardInfo_Helper_UI_Consumer_Addendum.md`.
- Validator tree at context `+0x00` remains without an identified population owner. Known parser destinations: Group `+0x10/+0x20`, GroupList `+0x30`, MissionRewardInfo `+0x40`, MissionInfo `+0x50`.
- Active report: `reports/R188607/R188607_MissionRewardInfo_Helper_UI_Consumer_Addendum.md`.
- No Server source, SQL, opcode, build, or live Client behavior changed.
- Next: identify the writer/owner of context `+0x00`, then trace whether the Helper UI-selected MissionRewardInfo rows reach the Reward Step success callback/ACK. Do not implement grant behavior until that path and transaction semantics are established.


### Reward Step request and MissionRewardInfo record layout — 2026-12-15
- Client Reward Step request routine: `0x1400F8830`, identified by log string `CTRCollectionHelperMissionManager::RequestMissionGiveRewardStep (%d)(%d)`.
- Primary native opcode `0x0673` (1651); 12-byte payload after opcode: MissionInfo descriptor DWORD `+0x0C` (semantic unresolved), MissionID, selected/current StepIndex.
- Same sender conditionally emits opcode `0x05A9` (1449), no extra payload, when `EnableMissionSystem` is not `false`. Candidate mapping raw1449 -> logical1777 `eServer_GUILD_MISSION_GET_USER_GUILD_MISSION_REQ` exists in R188607OpcodeTable and routes to legacy `Mission.Handle_GetGuildMissionList`, but RX/TX approval lists remain empty. Treat as candidate, not approved.
- MissionRewardInfo parser mapping is now established: `fdMissionNum` is the shared context `+0x40` tree key; 20-byte record fields are `+0x00 fdClass`, `+0x04 fdRewardID`, `+0x08 fdAmount`, `+0x0C zero reserved`, `+0x10 fdMissionStep`.
- Client UI consumes class 100 through an item/config lookup and class 2904 by formatting `fdAmount` with `MSG_POINT_BY_ACHIEVE`; this is not proof of server grant semantics.
- Client CSV has Reward Step request 1651, success ACK 836, failure ACK 1851. Current Server source has no Reward Step-specific enum/dispatch handler; legacy MissionGiveReward is not proven equivalent.
- Success ACK 20-byte records are a separate source from config records despite equal stride.
- Report: `reports/R188607/R188607_MissionGiveRewardStep_Request_Record_And_Sidecar_Addendum.md`.
- No production code, opcode approvals, SQL, or config changed; no build/runtime/live Client verification.
- Next: identify validator context `+0x00` writer; verify raw1449 mapping/direction; map MissionInfo `+0x0C`; trace ACK records and grant transaction before handler implementation.


### Reward Step ACK record consumer — 2026-12-15
- Success callback `0x1415EC0D0` clears Helper in-flight state, logs header DWORD `+0x04` and record count, refreshes Helper state, and passes a server-supplied 20-byte vector to `0x141666610`.
- ACK consumer reads record DWORDs `+0x00`, `+0x04`, `+0x08` as class/type, second identifier, and third value; the latter two DWORDs are not consumed by this Client path.
- Item classes use the second DWORD for item/config lookup and the third for amount/update; class 2904 (`0xB58`) has a separate path. These first three positions match MissionRewardInfo `fdClass/fdRewardID/fdAmount`, but the complete ACK record is not proven identical to the config record.
- Failure callback `0x1415EC170` routes its first payload DWORD through `0x141727200` for localized error lookup. The wire descriptor is `b8 b2`; callback widening remains to be verified.
- Report: `reports/R188607/R188607_MissionGiveRewardStep_ACK_Record_Consumer_Addendum.md`.
- No server code, opcode approvals, SQL, or config changed; no build/runtime/live Client verification.
- Next: trace ACK packet parser/wire framing; continue validator context `+0x00` writer and raw1449 direction checks before implementing Reward Step handler.


### MissionInfo request DWORD +0x0C — 2026-12-15
- Reward Step request `0x1400F8830` reads payload DWORD `+0x0C` from the MissionInfo accessor result `0x141726D80`.
- MissionInfo parser `0x141720480` initializes the payload's first three QWORDs from the context RB-tree sentinel pointer. Therefore `+0x0C` overlaps the high DWORD of the pointer at payload `+0x08`; it is not proven to be a MissionType/Category scalar.
- Keep request DWORD 0 semantically unnamed until runtime capture or more Client code proves its value. Do not use it for reward mapping.
- Report: `reports/R188607/R188607_MissionInfo_Request_Field_0C_Analysis.md`.
- No Server source, opcode approvals, SQL, or config changed; no build/runtime/live Client verification.
- Next: trace ACK parser/wire framing; continue validator context `+0x00` writer and raw1449 direction checks.


### ConditionGroup context root +0x00 resolved — 2026-12-15
- Root +0x00 writer is ConditionGroup parser `0x14171DA90`, loaded for `EssenMissionConditionGroup.txt`; it inserts by `fdConditionNum` via `0x14002A880`.
- Parsed 0x18-byte record: `+0x00 fdGroupNum`, `+0x04 fdConditionNum`, `+0x08 fdType`, `+0x0C fdOperatorType`, `+0x10 fdGoalPoint`, `+0x14 fdAccumulative`.
- Secondary indexes: `context+0x20` keyed by GroupNum; `context+0x10` keyed by ConditionNum. Validator reads Type/Operator/GoalPoint from the primary record at +8/+0xC/+0x10.
- The prior unresolved +0x00 note is superseded. `context+0x60` remains unclassified.
- Report: `reports/R188607/R188607_ConditionGroup_Root0_Parser_And_Validator_Record_Layout.md`.
- No Server source, opcode approval, SQL, or config changed; no build/runtime/live Client verification.
- Next: trace Reward Step ACK packet parser/wire framing; verify raw1449 direction; trace grant transaction before handler implementation.


### Helper condition resources vs Server mission source — 2026-12-15
- All 103 Helper MissionIDs exist in Client `EssenMissionConditionGroupList`, map to 103 distinct GroupNums, and resolve to 263 ConditionGroup records.
- Helper condition operators: 0=79, 2=104, 4=80; accumulative true=103, false=160.
- Existing Server `MissionHolder` loads `EssenMissionConditionGroupList` into mission->group and `EssenMissionConditionGroup` into group->records plus conditionNum index, matching the Client resource schema.
- Existing Server condition update coverage is not proven complete for Helper subset: visible kind1/8 path updates operatorType 2; Helper includes operator0 and 4. Need trace actual Helper mission kind and event path.
- Legacy `Handle_MissionGiveReward` / `usp_mission_GiveRewardEx` is not proven equivalent to Reward Step 1651. `Handle_CollectionMissionInfo` is metadata only. No RewardInfo loader or generic ItemHolder grant API was found.
- Client Helper CategoryInfo (`fdCategory,fdMissionNum`) vs Server `EssenCollectionMissionInfo` (`fdCollectionNum,fdMissionNum,fdType`) remains unproven as the same dataset.
- Report: `reports/R188607/R188607_Helper_Condition_Data_Server_Source_Validation.md`.
- No Server code, opcode approval, SQL, or config changed; no build/runtime/live Client verification.
- Next: trace Helper mission kind/progress loading, operator0/4 event update paths, category data equivalence, and Reward Step grant/ACK transaction.


### Helper user-list request/ACK linked to Reward Step — 2026-12-15
- Client raw615 request sends no body; success raw312 ACK has `b4` descriptor and populates Helper manager `+0x28` state tree; raw2051 failure wrapper logs failure.
- Client accessor `0x1400F2FA0` returns stored state DWORD +1; Reward Step request uses this as StepIndex. The ACK state value is therefore a zero-based integer used to derive the next step; exact semantic label remains unproven.
- Server enum/candidate mapping exists (615->1747, 312->1976), but no approved mapping, request dispatch, handler, or ACK packet class exists. Failure 2051 also lacks an enum in the inspected Server opcode file.
- Existing Server collection mission loader uses `missionKind=11` and populates `MissionInfo.challengeState`; plausible source for the Client map value, not yet confirmed. Client category vs Server type mapping remains unproven.
- Report: `reports/R188607/R188607_CollectionHelperMission_UserList_Request_ACK_ServerGap.md`.
- No Server code, opcode approval, SQL, or config changed; no build/runtime/live Client verification.
- Next: trace raw312 packet parser and map wire framing; confirm challengeState/category mapping; trace Reward Step grant transaction before implementing.


### Guild Mission sidecar raw1449 resolved — 2026-12-15
- Reward Step sender sends raw1449 `eServer_GUILD_MISSION_GET_USER_GUILD_MISSION_REQ` as a separate no-body sidecar.
- Existing Server logical1777 dispatches to `Mission.Handle_GetGuildMissionList`, which calls `usp_guildMission_GetUserGuildMission` and sends logical158 `GetGuildMissionList_ACK`.
- Server ACK serializer emits count + 8-byte rows (missionNum, bool isMaster, 3 reserved bytes) + trailing DWORD zero. Client raw119 ACK descriptor is `b4`; Client parser still needs byte-level verification.
- Candidate raw1449->1777 RX is unique/no chain. Candidate logical158->raw119 TX has a candidate chain risk because logical119 is used by another entry; exact proposal required.
- Approved mapping lists remain empty; no code or activation change.
- Report: `reports/R188607/R188607_GuildMission_Refresh_Sidecar_Raw1449.md`.
- Next: trace Client raw119 ACK parser; evaluate exact RX/TX proposals; continue Reward Step handler and grant transaction.


### Reward Step ACK 20-byte record and Helper reward cross-check — 2026-12-15
- Success raw836 uses 8-byte header + 4-byte count; failure raw1851 uses 8-byte header + 2-byte status. Success callback derives record count using 20-byte stride and sends records to `0x141666610`.
- ACK consumer reads first three DWORDs (class, rewardID, amount) and ignores trailing 8 bytes. The second ACK header DWORD is consumed as StepIndex; first header DWORD remains likely MissionID, pending parser proof.
- All 320 Helper StepInfo pairs have exactly two RewardInfo rows (640 total), one class100 and one class2904. Class100 amount=1; class2904 RewardID=0 with per-step amount.
- Existing Server `ExchangeItemInfo` + `MissionGiveReward_ACK` writes five Int32s per reward row, same 20-byte stride and first three fields. Reuse as row-format reference only; no proof to reuse old grant procedure/header.
- Reports: `reports/R188607/R188607_RewardStep_ACK_20Byte_Record_And_HelperReward_Crosscheck.md`; prior report corrections appended for root+0 and raw1449.
- No Server source, opcode approval, SQL, or config changed; no build/runtime/live Client verification.
- Next: prove ACK header/count framing and trailing fields; identify authoritative grant/persistence for class100/2904; only then implement Reward Step handler.


### Correction — Reward Step ACK header semantics
- ACK header DWORD +4 is read/logged by success/failure wrappers, but it is not proven to be StepIndex. If the header echoes the first two request DWORDs, it may be MissionID; this remains unverified. Do not label either ACK header DWORD until the packet parser is traced.


### Helper MissionKind 15 Server progress path — 2026-12-15
- All 103 Helper MissionIDs match Client `EssenMissionInfo.txt` and have second numeric field 15.
- Client descriptor +0x08 is used as a kind-like lookup value; Reward Step request DWORD 0 reads descriptor +0x0C, a separate unresolved field.
- Server generic `mission_GetMissionUserInfo` loads kind-15 mission records into `User.Mission.MissionInfo`; `Handle_UpdateMission` and `MissionHolder.UpdateByCondition` explicitly support kind15 and persist condition progress.
- Withdraw kind-11 legacy collection loader as proposed Helper backend. `MissionInfo.challengeState` is only a candidate for the Client Helper map value, not proven to be StepIndex-1.
- Report: `reports/R188607/R188607_Helper_MissionKind15_Server_Progress_Path.md`; prior Helper condition and user-list reports updated with corrections.
- Descriptor +0x08/+0x0C field crosswalk and StepIndex request semantics remain separate questions. Raw312 is proven as a per-MissionID zero-based cursor map; Client accessor returns stored value +1 (missing key -> StepIndex1), but whether the stored value means last-claimed index or completed-step count is not distinguished. Next: resolve cursor persistence and claim/grant transaction.


### Helper condition validation coverage — 2026-12-15
- Helper resource join: 103 missions, 103 unique GroupNums, 263 condition definitions.
- Helper fdTypes span 0,1,2,16,17,22,26,34,39,44,51,54,60,63,65,71,79,84,103,119,128,129,130,139,146,148,150,151,152,153,154,155.
- Server `ConditionDBCheck` only covers 12,22,26,28,37,51,75,78,94,113; only 22,26,51 overlap.
- Kind15 update path checks condition membership/duplicates. Type154 now uses Server-owned Individual Game Record distance /100; all other Helper condition types still persist client-supplied achievedPoint absent a separate validator. Independent event validation for most Helper types is not established.
- Do not grant Reward Step rewards based solely on client-reported progress. Trace event producers and authoritative Server event sources.
- Report: `reports/R188607/R188607_Helper_ConditionTypes_ServerValidation_Gap.md`.


### Generic Mission Update/Complete Check path — 2026-12-15
- Client raw1169 and raw1214 request body layouts match existing Server handlers logical1983 and356. Kind15 is accepted by the generic update path.
- ACK mappings/layouts: raw1749->1903 (16 bytes), raw1750->257 (14 bytes), raw2017->128 (10 bytes).
- Added named enum for logical257, candidate raw1750->257, and changed UpdateMissionFailed_ACK to use the enum. Approved RX/TX lists remain empty.
- Direct Helper-manager callsite linkage remains unproven; Helper condition event validation remains incomplete.
- Report: `reports/R188607/R188607_MissionUserUpdate_CompleteCheck_Existing_Server_Path.md`.
- Next: trace Helper callsites, condition event sources, raw312 map semantics, and Reward Step handler.


### Helper StepInfo thresholds and per-step state — 2026-12-15
- 320 StepInfo rows across 103 Helper missions; step counts 1=6, 2=8, 3=76, 5=12, 10=1. Thresholds are monotonic per mission, range 1..3,600,000.
- ConditionGroup has 263 rows: 23 one-condition missions, 80 three-condition missions; every group has one 2,100,000,000 fdGoalPoint sentinel. This sentinel is not StepInfo AchievedPoint.
- Client UI keeps StepInfo threshold separate from per-MissionID progress-map step selector; RewardInfo is filtered by MissionStep.
- Server MissionInfo has no explicit step field and MissionHolder has no StepInfo/RewardInfo loader. challengeState is not proven to be the step counter.
- Report: `reports/R188607/R188607_Helper_StepThresholds_And_ConditionGroup_Relationship.md`.


### Collection Helper point class 2904 — 2026-12-15
- Helper Shop Client code queries local user-point manager with type 2904; UI string key `COLLECTION_HELPER_POINT` is present. Helper MissionRewardInfo has 320 class-2904 rows (RewardID 0).
- Server generic USERPOINT_VER2 path reads a supplied rewardGroup and calls `usp_requestUserPoint`; ACK type,total,current matches Client raw364 b4 b4 b4. Type2904 can be served if the DB rewardGroup exists.
- This proves a read path/integration candidate, not the point grant write path. Direct Helper Shop raw1127 sender and new Reward Step grant transaction remain unproven.
- Report: `reports/R188607/R188607_HelperPoint_2904_UserPoint_Path.md`.


## Current continuation point — Collection Helper Reward Step (updated 2026-12-15)

- Current branch: work/r187237-room-inner-opcode-compat. Always re-check exact HEAD before future edits; current HEAD is recorded in the newest GitHub commit.
- Verified Client EXE SHA-256: 9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4. Opcode CSV SHA-256: 0e79f33d391291d48376bb6585e6e6ed52a30c317ec1ab5ccc363ba32cc0397b.
- Reward Step Client parser contracts are resolved: raw836 success = 8-byte header + Int32 count + count x 20-byte rows; raw1851 failure = 8-byte header + signed Int16 status; raw312 success = Int32 count + count x (DWORD key + DWORD value). Header/trailing reward DWORD semantics remain unknown.
- Server has no Reward Step raw1651 dispatch/handler, no dedicated success/failure ACK serializers, and raw1651 collides with an existing logical ACK enum. Raw615 -> logical1747 currently receives a zero-count raw312 ACK from PackedAckMap; no cursor persistence is returned.
- Type154 source is resolved: raw1989 Individual Game Record Notify second DWORD (distance) /100. MissionHolder kind15 UpdateByCondition now overrides client-supplied Type154 achievedPoint using usp_IndividualRecordGetGame.fdDistance. Claim handler must re-read distance because pre-patch forged values may remain and legacy ConditionDBCheck omits Type154.
- Type44 (51 missions) = stage play-count; Type65 (9 missions) = Normal boss-clear-count. Client events are traced, but Type44 value-to-Server MapNum join and Type65 server-verifiable clear/difficulty predicate remain unresolved. GameEndType is client-supplied and cannot alone authorize Type65.
- Type152/153/155 authoritative Server sources remain incomplete.
- Class100 item grant primitive exists; class2904 Helper Shop query path is proven (raw1127 rewardGroup2904) but player-facing class2904 write path remains unproven. No atomic combined grant/claim transaction exists yet.
- StepInfo resource has 320 rows / 103 Helper missions, but MissionHolder has no StepInfo loader. Design a controlled Server resource-loading approach rather than hardcoding thresholds.
- Immediate next work: resolve Type44 map/event value, Type65 trusted clear criteria, Type152/153/155 sources, then design server-owned StepIndex persistence and a replay-safe class100/class2904 transaction. Implement the Reward Step request/ACK only after those contracts are established.
- Verification to date: static Client EXE disassembly and Server source review. No Release build, runtime, DB execution, packet capture, or live Client verification.

### 2026-12-15 — Reward Step sender/callback argument revalidation

- Client sender `0x140701E20`, called by Helper request routine `0x1400F8830`, sends raw1651 (`0x0673`) with exactly 12 payload bytes: MissionInfo descriptor payload DWORD +0x0C (still unnamed), MissionID, selected StepIndex. The caller constructs the first two DWORDs and passes StepIndex separately.
- The same sender conditionally sends raw1449 (`0x05A9`) with no body when `EnableMissionSystem` is not `false`; both packets use `0x1406E8F90`. This is a separate Guild Mission refresh sidecar, not Reward Step payload.
- Success callback `0x1415EC0D0` logs header DWORD +4 and separately processes 20-byte reward rows; neither ACK header DWORD has proven semantics.
- Failure callback `0x1415EC170` logs header DWORD +4 but forwards a separately parsed DWORD from callback argument `r8` to `0x141727200` for error UI. Do not label this as header DWORD +0.
- Helper raw312 success callback forwards a tree/map-like object to `0x1400F3600`; manager copies it into state using `0x1400E8BC0`. Exact raw312 parser and wire encoding remain unknown.
- Report: `reports/R188607/R188607_RewardStep_Request_Send_And_Callback_Argument_Revalidation.md`; request and dispatch-gap reports updated.
- Immediate next: locate raw receive dispatcher/parser for raw836/raw1851 and raw312; prove wire header/count/map layout before Server ACK implementation. Continue authoritative Helper condition event and grant-transaction analysis. No Server source/approval/SQL/config changes; no build/runtime/live Client test.


### 2026-12-15 — CTRNetEventHandler callback vftable mapping

- RTTI identifies `CTRNetEventHandler` vftable base `0x141F51F08`; constructor `0x1416467E0` stores it at `0x142ADBA28` in the singleton object rooted at `0x142ADBA10`, exposed by accessor `0x14010EF50`.
- Vftable callback entries: slot241/+0x788 = Reward Step success `0x1415EC0D0`; slot242/+0x790 = Reward Step failure `0x1415EC170`; slot262/+0x830 = Helper user-list success `0x1415ECB20`; slot263/+0x838 = Helper user-list failure `0x1415ECB40`.
- This is callback dispatch metadata only. It does not identify raw opcode mapping or parser. Next: trace generic receive dispatcher/registration path for raw836, raw1851, raw312. Never treat vftable slot as an opcode.
- Detailed report: `reports/R188607/R188607_RewardStep_Request_Send_And_Callback_Argument_Revalidation.md`.


### Reward Step / Collection Helper raw ACK parser contracts — 2026-12-15
- Generic Client receive dispatcher located at `0x1406C7380`; reads 16-bit opcode and dispatches through jump table base `0x1406E5B88`.
- raw836 success: 8-byte header + 4-byte count + count × 20-byte records. Parser reads every byte of each 20-byte row; consumer still only assigns semantics to first three DWORDs. Header fields and trailing row DWORDs remain unnamed.
- raw1851 failure: 8-byte header + signed 16-bit status. Parser sign-extends the wire status to a 32-bit callback value passed separately from header.
- raw312 Helper user-list success: 4-byte count + count pairs of 32-bit values; first DWORD is ordered-map key, second is mapped value.
- raw2051 Helper user-list failure: no packet-body fields are read before invoking its failure callback; CSV descriptor is empty.
- Report: `reports/R188607/R188607_RewardStep_And_Helper_Raw_ACK_Parser_Contracts.md`.
- Do not infer header/record semantics beyond proven reads. No Server source or opcode approvals changed. Next: authoritative Helper event producers and atomic reward grant/claim boundary.


### Helper condition Client evaluator dispatch and Server validation status — 2026-12-15

- Client CTRGameMissionConditionManager::getAchievedPoint at 0x14172DC30 dispatches condition types2–157 by jump table. The Helper-specific Type44/65/152–155 cases have distinct nested/state paths; do not infer semantics from numeric IDs alone.
- Type44: 51 Helper missions describe playing a named stage N times. Client emits event44 from 0x141655E80 with an optional-like value through 0x1417237B0; evaluator uses nested child types1/31/80 and map/mode matching. Exact payload-to-Server PlayingMapNum join remains unresolved.
- Type65: 9 Helper missions describe Normal-difficulty boss clears N times. Client emits event65 value1 from 0x141474D74 and 0x1414765BE; evaluator uses nested child types1/31/80 and156/157. Server GameEndType is client-supplied, so it is not proof of clear. Exact server-verifiable success/difficulty predicate remains unresolved.
- Type152/155: CTREmblemManager metadata joined to CClientItemList records and filtered by a Client predicate. Exact ownership/count semantics and authoritative Server mutation source remain unresolved.
- Type153: child Type152 lookup plus collection/map and floating-point calculation; authoritative Server source remains unresolved.
- Type154: now resolved as Individual Game Record distance /100 from raw1989. MissionHolder kind15 UpdateByCondition now recomputes it from existing usp_IndividualRecordGetGame.fdDistance instead of trusting the Client. Full source chain and guard are documented in the Type154 crosswalk and progress-guard reports.
- Report: reports/R188607/R188607_Helper_Condition_Client_Evaluator_Dispatch.md (historical hypotheses are explicitly corrected by its final Type154 addendum).
- Next: finish Type44 payload-to-map mapping, Type65 clear/difficulty validation, and Type152/153/155 Server source traces. Do not authorize rewards from client-supplied achievedPoint.

### Helper Mission Server validation and grant boundary — current status

- Mission.Handle_UpdateMission validates condition membership. MissionHolder.UpdateByCondition now has a narrow kind15 Type154 override using Server-owned Individual Game Record distance /100; all other condition types still use client-supplied achievedPoint unless separately validated.
- Handle_CompleteMission calls ConditionDBCheck, but that method checks only types12,22,26,28,37,51,75,78,94,113 and omits Type154. The usp_mission_CompleteMission body is unavailable; do not claim the new progress guard validates legacy completion.
- Legacy usp_mission_GiveRewardEx is used by the old Mission reward route; its 20-byte record writer is a layout reference only, not proof of Helper Reward Step grant semantics.
- usp_requestUserPoint is read-only in the player-facing point request path. The Helper Shop raw1127 group2904 request is mapped to the existing Handle_GetUserPoint; a player-facing class2904 grant path remains unproven.
- Existing item reward code calls usp_giveItemByDescNum within explicit transactions in separate Attendance/Collection Renewal features. This is not proof of a combined item+point+claim transaction for Helper.
- Do not authorize Type44/65/152/153/155 or other unvalidated Helper conditions from client-reported progress. Type154 is only guarded in the MissionKind15 UpdateByCondition path; Reward Step claim handler must re-read it at claim time.
- Detailed source crosswalk and boundaries: reports/R188607/R188607_CollectionHelper_RewardStep_Server_Dispatch_And_Grant_Gap_Revalidation.md.
- No Type44/65/152/153/155 production validation code or Reward Step claim handler has been added; no build/runtime/DB/live Client verification.

### Helper condition 152/155 owner identified — 2026-12-15
- Client RTTI now positively identifies the TLS singleton used by condition types 152 and 155 as CTREmblemManager (vftable 0x141ECCFA8; TypeDescriptor .?AVCTREmblemManager@@; object root 0x142B2F4F0; accessor 0x141043A30).
- CTREmblemManager constructor 0x1410437E0 loads tblEmblemInfo.txt, tblEmblemPositionInfo.txt, EssenEmblemMissionInfo.txt, and CharTitleInfo.txt. Type152 validates a condition key through 0x141047460; type155 enumerates manager-associated records through 0x14104B110 then a collection/count helper. Exact Helper condition semantics and Server event sources remain unproven.
- Type153 still uses a separate manager path 0x141105000/0x1411050D0 without a confirmed class identity.
- Detailed report: reports/R188607/R188607_Helper_Condition_Client_Evaluator_Dispatch.md. Do not map 152/155 to an assumed Emblem event or add Server validation until state mutations and authoritative event sources are traced.


### Helper Emblem ACK contract and Server stub gap — 2026-12-15
- R188607 mapping table: raw939 = eServer_EMBLEM_USER_INFO_LIST_ACK (logical254), raw1056 = eServer_EMBLEM_EVENT_LIST_ACK (logical567), raw48 = USER_INFO_LIST_REQ (logical110), raw146 = EVENT_LIST_REQ (logical1615). No mapping approval changed.
- Client raw939 parser reads a 32-bit count and 16-byte records, then calls event-handler slot +0x860. Raw1056 parser reads a 32-bit count and 24-byte records, then calls slot +0x858. Record field meanings remain unknown.
- Server routes both list requests to UnknownHandle: UnknownPacket13 sends count=1 plus one fixed 16-byte record; UnknownPacket12 sends count=0. Existing Emblem Acquire request (logical995/raw1366) calls usp_emblem_AcquireEmblem, but the two list paths are static stubs.
- These stubs are not a complete dynamic CTREmblemManager data path for Helper condition types 152/155. Do not assign meanings to fixed row fields or infer mission progress from them.
- Report: reports/R188607/R188607_Helper_Condition_Client_Evaluator_Dispatch.md.


### Emblem ACK callback and CTREmblemManager tree separation — 2026-12-15
- CTRNetEventHandler slot +0x858 points to 0x1415ECBF0, which forwards raw1056's parsed 24-byte record vector to CTREmblemManager method 0x141049100; that method inserts records into manager object tree +0x30. Slot +0x860 points to default ret stub 0x140029BC0, so raw939's parsed 16-byte User Info vector is not forwarded to CTREmblemManager by this callback.
- Types152 and155 query the CTREmblemManager tree at object +0x10 (validator 0x141047460 / method 0x14104B110), not the +0x30 tree updated by raw1056. Do not equate Event List ACK records with the type152/155 data source absent proof of cross-map linkage.
- Current Server Event List reply is empty; User Info reply is a fixed row whose parsed callback is no-op. Exact Helper condition meaning and the mutation path for manager +0x10 remain unknown.


### CTREmblemManager +0x10 metadata tree provenance — 2026-12-15
- CTREmblemManager constructor 0x1410437E0 invokes loader 0x141043D80 with script/mission/tblEmblemInfo.txt. The loader clears and repopulates manager object tree +0x10 from this local resource.
- Type152 validator 0x141047460 and type155 enumerator 0x14104B110 both query manager +0x10. These are EmblemInfo-metadata-backed evaluators that additionally consult separate runtime state; they are not proven to consume raw1056 Event List ACK records, which update manager +0x30.
- Type152 additionally consults TLS singleton 0x140031CD0; type155 filters entries using global runtime-state object 0x14298A300 / predicate 0x140CB7B10. Identity/update semantics remain unknown.
- Do not label types152/155 as a specific Emblem count or event. Server-side authoritative state is still unproven; only Emblem Acquire -> usp_emblem_AcquireEmblem is confirmed as an existing mutation endpoint.
- Report: reports/R188607/R188607_Helper_Condition_Client_Evaluator_Dispatch.md.


### Client Emblem notification mutation routes — 2026-12-15
- Raw979 EMBLEM_FIRST_COME_FIRST_SERVED_EVENT_END_NOTIFY (`b4 b1`) parses a DWORD key + byte and calls CTRNetEventHandler slot +0x880 / wrapper 0x1415ECE00 -> 0x1413AF690. This looks up CTREmblemManager +0x10 and, under a guarded branch, sets matching node +0x58 to 1, then invokes Mission manager 0x141726E30. The field is not directly read by type152/155 code examined.
- Raw998 EMBLEM_ACQUISITION_NOTIFY (`b4 b4 str16`) parses two DWORDs + 16-byte string and calls slot +0x888 / wrapper 0x1415ECE40 -> 0x1413AFA40, which also consults CTREmblemManager +0x10. Exact field semantics remain unknown.
- Raw1778 EMBLEM_ACQUISITION_USER_LIST_ACK parses status16 + count32 + 24-byte rows and calls slot +0x890 / wrapper 0x1415ECE80; observed callback builds UI/list state through 0x14183CDC0. No direct write to secondary map 0x14298A300 proven.
- Raw1648 EMBLEM_ACQUIRE_ACK calls slot +0x870 / wrapper 0x1415ECCF0 and forwards event code 0xF1 to generic UI dispatcher; no direct type152/155 state update proven.
- Type152/155 join CTREmblemManager +0x10 metadata node +0x3C to a separate TLS manager tree at 0x14298A300 (accessor 0x140031CD0); type155 applies predicate 0x140CB7B10. Secondary map identity/update source remains unresolved.
- Server has Emblem Acquire request path only among the inspected dynamic routes; raw979/raw998 notification senders and dynamic acquisition-user-list reply are not established.


### Corrected Helper condition 152/155 data join — 2026-12-15
- `0x140031CD0` is a TLS accessor (slot/index 0x2c) returning `CClientItemList` root object `0x14298A2E0`; RTTI TypeDescriptor `.?AVCClientItemList@@`, vftable `0x141E80C70`. `0x14298A300` is the object's `+0x20` tree root/sentinel, not the object root.
- Type152: `CTREmblemManager` validator `0x141047460` finds Emblem metadata by condition key, reads metadata node `+0x3C`, looks up that key in `CClientItemList +0x20` via `0x140CC5800`, requires associated record type 3 and non-null `+0xB0`, then applies predicate `0x140CB7B10`. If valid, type152 returns the condition object's original `+0x10` DWORD.
- Type155: `CTREmblemManager::0x14104B110` enumerates Emblem metadata, performs the same metadata `+0x3C` -> `CClientItemList +0x20` join and predicate filter, appends qualifying metadata nodes, and the evaluator returns vector count.
- This is proven as Emblem metadata joined to ClientItemList records and filtered by a Client predicate. Do not assert exact ownership/count/reward semantics: EmblemInfo `+0x3C` column name and predicate business meaning remain unresolved. The item-list population source is also unresolved.
- These paths do not directly consume the raw1056 Event List ACK tree at `CTREmblemManager +0x30`. This supersedes previous shorthand that called `0x14298A300` the TLS root; root is `0x14298A2E0`, tree is `+0x20` at `0x14298A300`.
- Detailed report: reports/R188607/R188607_Helper_Condition_Client_Evaluator_Dispatch.md.


### CClientItemList classification refined — 2026-12-15
- CClientItemList contains `_loadItemDesc`, `_loadItemDescEx`, `_loadFarmItem`, `getItemInfo`, and `getMaxExpFromPetLevel`; loader 0x140CE5200 resets it then calls item-description/farm-item text loaders. Client resource family includes `script\\ClientItemInfo\\tblAvatarItemDesc.txt`, `tblAvatarItemDescAttr.txt`, `tblAvatarItemDescEx.txt`, `tblAvatarItemDescLevelLimit.txt`, plus `script\\farm\\tblFarmItem.txt` / `tblGameFarmItemAttr.txt`.
- The `CClientItemList +0x20` tree queried by Helper types152/155 belongs to the Client item-definition catalog subsystem. No evidence in the traced join establishes it as per-user ownership/inventory state. The exact single resource source for the specific tree population remains unproven.
- Refined types152/155: EmblemInfo metadata node `+0x3C` joins to a CClientItemList item-definition entry; a Client predicate filters it. Type152 returns its configured condition DWORD only if the join/predicate succeeds; type155 counts EmblemInfo records passing the same join/predicate. Exact user-facing mission semantics remain unknown.
- The Server Emblem Event List/User Info List stubs are separate protocol gaps, not proven dependencies of types152/155 (which use Emblem metadata `+0x10` and CClientItemList tree `+0x20`, not Emblem Event List ACK tree `+0x30`). Do not implement those handlers solely for 152/155.
- Detailed report: reports/R188607/R188607_Helper_Condition_Client_Evaluator_Dispatch.md.


### Type154 definitive source — 2026-12-15 (supersedes the earlier Alchemist hypothesis)

- Client raw1989 = eRoom_INDIVIDUAL_GAME_RECORD_NOTIFY, fixed b24. Dispatcher 0x1406C7380 case 0x1406D07CB reads 24 bytes and invokes CTRNetEventHandler vtable slot292 (+0x920) -> callback 0x1415ED490.
- Correct CTRNetEventHandler vtable base 0x141F51F08, COL 0x142689728, RTTI .?AVCTRNetEventHandler@@. Callback A copies 24 bytes into condition-state +0x04..+0x1B and emits Mission event (154,1).
- Type154 evaluator uses constant Map Key1 -> state DWORD +0x08, which is payload DWORD +0x04 (the second DWORD) of raw1989. It divides the value by 100.
- Server GameRoom_UpdateIndividualGameRecord writes six Int32s in order playCount, distance, clearCount, firstCount, secondCount, thirdCount. The second DWORD is returned distance. GameRoomEvent.Execute_GameEnd sends this update to each participant after normal result/rank processing; Room logical1451 translates to raw1989.
- Therefore the proven Type154 metric is Server-returned Individual Game Record distance /100. Existing AgentServer LoginUserIndividualRecordGameRecord reads fdDistance from usp_IndividualRecordGetGame and serializes it as the same second DWORD.
- Adjacent callback B 0x1415ED570 is raw1124 eServer_INDIVIDUAL_MISCELLANEOUS_NOTIFY, b32, vtable slot293 (+0x928). It copies 32 bytes to state +0x1C..+0x3B and corresponds to eight miscellaneous counters. It does not supply Type154 key1.
- Alchemist Mix/Enchant callbacks update other state fields and do not write +0x08. Their packet handlers are not the Type154 source; withdraw the earlier Alchemist classification.
- MissionHolder.UpdateByCondition now overrides client-supplied achievedPoint for Type154 in kind15 using usp_IndividualRecordGetGame.fdDistance /100; accumulative progress is monotonic. DB read errors fail closed. This does not implement Reward Step claim validation or legacy CompleteMission gating.
- Full evidence: reports/R188607/R188607_Helper_Type154_IndividualGameRecord_Receive_And_Server_Crosswalk.md and reports/R188607/R188607_Helper_Type154_ServerProgress_Authoritative_Read_Guard.md.

### Helper raw312 step cursor and Server zero-count ACK — 2026-12-15
- Client raw312 success parser reads count32 + count×(key32,value32), then `CTRCollectionHelperMissionManager::onRecvUserCollectionHelperMissionListOK` copies the map to manager +0x28 and marks loaded flag +0x39.
- Manager accessor 0x1400F2FA0 looks up by Helper MissionID; found -> stored value +1, absent -> 1. Reward Step builder uses this as the next StepIndex. Neutral semantic label: per-MissionID zero-based step cursor; whether it means last-claimed index or completed-step count is not distinguished by Client code.
- Server has no explicit ClientConnection case for logical 1747. Default path catches it in PackedAckMap: request1747 -> ACK1976, one Int32. PackedEmptyAck writes one zero Int32, which Client parses as count=0. Thus Server sends a valid empty raw312 map, not progress. LobbyUnhandledHandle's ignored case is shadowed by PackedAckMap.
- Client defaults missing MissionID keys to StepIndex1. Existing Server `MissionInfo.challengeState` is not proven equivalent; legacy paths use 2/5 states. Do not serialize challengeState directly without proving kind15 persistence semantics.
- Detailed report: reports/R188607/R188607_CollectionHelperMission_UserList_Request_ACK_ServerGap.md. No source/opcode/SQL/config changes; no build/runtime/live Client test.


### Reward Step raw1651 RX mapping collision — 2026-12-15
- Client raw1651 is `eServer_MISSION_GIVE_REWARD_STEP_REQ` with 12-byte body, but R188607OpcodeTable has no raw1651 entry and `ApprovedRxEntries` is empty. OpcodeRxResolver leaves unknown raw values unchanged.
- Server logical opcode1651 is already `eServer_DOLIMPAN_RECEIVE_REWARD__ACK` (R188607 raw505 -> logical1651). ClientConnection has no incoming handler for that ACK enum and no Helper Reward Step request case; PackedAckMap and LobbyUnhandledHandle do not handle logical1651.
- Therefore raw1651 is currently not routed to a Reward Step handler and collides with an existing logical ACK value when left untranslated. Do not add mapping until a distinct logical target, collision analysis, body validation, and activation approval are established.
- Separate from user-list raw615 -> logical1747, which is candidate-mapped and currently gets a zero-count raw312 ACK.
- Detailed report: reports/R188607/R188607_RewardStep_And_Helper_Raw_ACK_Parser_Contracts.md. No mapping/source/config changes; no build/runtime/live Client test.


### Reward Step ACK TX mappings absent — 2026-12-15
- No R188607OpcodeTable candidate entries for raw836 success ACK or raw1851 failure ACK; no dedicated logical enums in Opcodes.cs; `ApprovedTxEntries` is empty.
- Client raw parser contracts are known, but Server TX mapping/serializer/handler are absent. SendAsync resolves through Profile.Tx and unknown logical values remain unchanged; a serializer alone with guessed opcode cannot produce the required raw packets.
- Do not select logical targets or activate TX mappings without collision/evidence review.
- Report: reports/R188607/R188607_RewardStep_And_Helper_Raw_ACK_Parser_Contracts.md.


### Reward Step success requires Server cursor refresh — 2026-12-15
- Client callback 0x1415EC0D0 (`onRecvMissionGiveRewardStepOK`) clears Helper manager refresh state byte +0x38 and calls raw615 request sender 0x140703B30. It does not increment the manager +0x28 per-MissionID step cursor locally.
- Client therefore relies on the next raw312 response to repopulate the cursor from Server-persisted state. Failure callback 0x1415EC170 also clears refresh state but does not advance it.
- Current zero-count raw312 ACK resets effective next StepIndex to 1 after each refresh; a Client-side increment cannot substitute for Server persistence.
- Report: reports/R188607/R188607_CollectionHelperMission_UserList_Request_ACK_ServerGap.md.


## R188607 Helper Mission — resource row reconciliation and grant trust boundary (2026-12-15)

- Revalidated external resources in private research repository `Vaelith7K/TalesRunner-R188607-Server-Research` using encoding-aware header removal (CategoryInfo/StepInfo UTF-8 BOM; ConditionGroup/RewardInfo UTF-16LE). Correct counts remain **103** Helper MissionIDs, **103** GroupNums, **263** condition definitions, **320** StepInfo rows, and **640** reward rows. An intermediate 104/321 count was a parser artifact: BOM-prefixed header rows were counted as data; disregard it.
- The Helper condition join contains exactly one Type154 row: MissionID 23693, GroupNum 13284, ConditionNum 62129, operator 2, fdGoalPoint 2,100,000,000, accumulative true. Its Client evaluator key is now proven as constant Map Key1 -> raw1989 second DWORD (Individual Game Record distance), not ConditionNum or fdGoalPoint; the metric is distance /100.
- Server `Mission.Handle_UpdateMission` validates count, unique ConditionNums, and membership in the mission's configured ConditionGroup. `MissionHolder.UpdateByCondition` now special-cases Type154 for kind15 and recomputes distance /100 from `usp_IndividualRecordGetGame.fdDistance`; other condition types still use client-supplied achievedPoint. The Type154 override is not a Reward Step claim validator.
- Legacy `Handle_MissionGiveReward` calls `usp_mission_GiveRewardEx` with challengeState 5 and strengthenItemNum -1, then returns rewardType/rewardID/amount rows. SQL body is unavailable; this is not proof of per-step idempotency or Helper grant semantics. Existing `MissionGiveReward_ACK` row format is five Int32s (20 bytes), but its outer packet format is different from Reward Step ACK.
- Existing class-2904 UserPoint route is a read path (`usp_requestUserPoint`); no authoritative write/grant route for class2904 or class100 has been established. No SQL schema/procedure inferred.
- Current state: Type154 receive/source crosswalk and kind15 progress guard are complete at static/source level. Reward Step remains blocked pending authoritative validation for other Helper condition types, Server-owned per-MissionID step cursor, and atomic class100/class2904 grant boundary. No Reward Step handler/opcode/SQL has been added; no build/runtime/live Client test.

- Additional Server candidate found in `AgentServer/AgentServer.Packet/LobbyHandle.cs`: `ClaimCollectionMonthReward` runs `usp_giveItemByDescNum` with `usernum`, `itemDescNum`, `pcheck=1`, `pGiveCount=1`, and output `ret` inside a MySQL transaction, then updates its one-time claim marker before commit. This proves an existing item-by-description grant primitive and a transaction pattern are used by another feature. It does not prove that Reward Step class100 rows should call this procedure, nor that its output/side effects are compatible with Helper step claims. Class2904 point mutation remains unproven; `usp_requestUserPoint` is read-only in the inspected source.


## Current Reward Step state — updated 2026-12-15

- Client raw836 success, raw1851 failure, and raw312 user-list parser contracts are resolved in reports/R188607/R188607_RewardStep_And_Helper_Raw_ACK_Parser_Contracts.md. Server Reward Step request/ACK dispatch and serializers remain absent; raw1651 collides with an existing logical ACK enum and must not be mapped without a distinct target.
- Type154 is no longer a blocker for source identification: raw1989 Individual Game Record Notify -> callback slot292 -> Type154 event; the metric is returned distance /100. MissionKind15 progress updates now recompute Type154 from existing usp_IndividualRecordGetGame.fdDistance instead of trusting the Client. Legacy ConditionDBCheck still omits Type154, and the CompleteMission SQL body is unavailable.
- Type44: 51 Helper missions are stage-play-count tasks; Client event44 uses an optional-like payload and nested map/mode matching. Exact payload-to-Server-PlayingMapNum join remains unresolved.
- Type65: 9 Helper missions are Normal-difficulty boss-clear tasks; Client event65 emits value1, but Server GameEndType is client-supplied and is not sufficient proof of clear.
- Class100 item grant primitive exists through usp_giveItemByDescNum; Attendance has a feature-specific unique claim-ledger + grant transaction. This is not yet a Helper schema.
- Class2904 UserPoint read/query path is proven (raw1127 group2904 -> existing Handle_GetUserPoint); a player-facing class2904 grant/write path remains unproven.
- Remaining blockers: authoritative validation for other Helper condition types, controlled Server StepInfo threshold loading (MissionHolder has no StepInfo loader), per-MissionID step cursor persistence/replay protection, and atomic class100/class2904 grant transaction.
- Verification: static Client EXE disassembly and Server source review only. No Release build, tests, runtime, DB execution, packet capture, or live Client verification.

### UserPoint 2904 candidate inventory — 2026-12-15

- Additional player-facing generic reward procedures were inspected and documented in `reports/R188607/R188607_UserPoint_2904_PlayerReward_Procedure_Candidate_Audit.md`:
  - Competition Event -> `usp_competitionEvent_pointReward` returns generic rewardType/rewardItem/rewardCount rows.
  - Thank Offering -> `usp_ThankOfferingEvent_Reward` returns generic fdRewardType/fdRewardItem/fdRewardCount rows; its separate `usp_ThankOfferingEvent_GetUserPoint` is a read operation.
  - Event Pick Board -> `usp_eventPickBoardGive` returns generic reward rows; inspected C# only handles type200 TR and type500 EXP.
  - DiceBoard and TalesKnight reward procedures do not establish a visible class-2904 path in inspected callers.
- These procedures' SQL bodies are unavailable. Their generic result columns do not prove they grant class2904 or update the same balance queried by `usp_requestUserPoint`. Do not call them class-2904 grant paths without SQL or runtime evidence.
- `usp_GM_giveUserPoint` is the only explicit generic UserPoint write callsite found in the inspected source set, but it is GM-only and not a valid player Reward Step implementation.
- The Helper Shop raw1127 sender is already traced: it sends rewardGroup 2904 and the existing Server handler is a read/query path. Remaining point-side task is a proven player-facing grant/write primitive, not another request handler.


### Type154 receive/source crosswalk — definitive 2026-12-15

- Client EXE SHA-256: 9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4; opcode CSV SHA-256: 0e79f33d391291d48376bb6585e6e6ed52a30c317ec1ab5ccc363ba32cc0397b.
- raw1989 eRoom_INDIVIDUAL_GAME_RECORD_NOTIFY (b24) -> parser 0x1406D07CB -> CTRNetEventHandler slot292 -> 0x1415ED490. Type154 key1 reads the second DWORD (distance) and scales /100.
- Correct RTTI vtable base 0x141F51F08 / COL 0x142689728; callback A slot292, callback B slot293. Callback B belongs to raw1124 b32 miscellaneous notify and copies 32 bytes; previous slot25/26 and 24-byte callback-B notes are withdrawn.
- Server RoomServer serializer writes playCount,distance,clearCount,firstCount,secondCount,thirdCount; GameRoomEvent.Execute_GameEnd sends it after normal game results. Existing AgentServer read procedure usp_IndividualRecordGetGame returns fdDistance for the same second record field.
- Server kind15 Type154 progress guard is implemented in MissionHolder; Reward Step claim validation must still re-read this metric at claim time.
- Definitive reports: R188607_Helper_Type154_IndividualGameRecord_Receive_And_Server_Crosswalk.md and R188607_Helper_Type154_ServerProgress_Authoritative_Read_Guard.md.

### UserPoint 2904 direct Client/Server path — updated 2026-12-15

- Direct Client raw1127 sender is now traced from the SHA-verified EXE:
  - RTTI identifies `CGameUserPointManagement@USER`; vtable `0x141F5A310`.
  - `0x141678750` writes raw1127 and a single DWORD rewardGroup.
  - Helper Shop callsites `0x1400FA0F9`, `0x1400FC5F6`, and `0x1400FF88C` pass `0x0B58` (2904).
- Existing Server path is confirmed:
  - raw1127 -> logical1924 -> `ClientConnection.cs:1292` -> `LobbyHandle.Handle_GetUserPoint`.
  - Handler reads one Int32 group and calls `usp_requestUserPoint(userNum,rewardGroup)`; result fields are pointAccumulated/current.
  - raw364 -> logical1010 ACK serializes type, total/accumulated, current as three DWORDs.
- This is a proven read/query path for Helper Shop UserPoint group 2904. Do not add a duplicate Request handler. It does not prove Reward Step class-2904 grant/write or idempotency.
- Updated reports: `R188607_HelperPoint_2904_UserPoint_Path.md` and `R188607_UserPoint_2904_PlayerReward_Procedure_Candidate_Audit.md`.
- Type154 raw receive and Server field source are resolved (raw1989 distance /100). Remaining UserPoint blocker is a player-facing class-2904 grant/write path; Reward Step still needs cursor/idempotency and atomic grant persistence.


- Vtable correction: callbacks are entries in RTTI-backed CTRNetEventHandler vtable base `0x141F51F08`; slot292 -> `0x1415ED490` and slot293 -> `0x1415ED570`. The earlier subrange/slot25/26/no-COL interpretation is withdrawn; raw IDs are established by receive parser cases, not vtable slots.


### Type154 definitive receive and Server field crosswalk — 2026-12-15

This supersedes earlier statements that Type154's raw receive opcode, callback owner, or Server payload source were unknown.

- Client raw1989 = `eRoom_INDIVIDUAL_GAME_RECORD_NOTIFY`, wire descriptor `b24`. Dispatcher `0x1406C7380`, case `0x1406D07CB`, reads exactly 24 bytes through `0x140761DF0`, then calls `CTRNetEventHandler` vtable slot292 (`+0x920`) -> `0x1415ED490`.
- Correct `CTRNetEventHandler` vtable base is `0x141F51F08`, COL pointer `0x142689728`, RTTI type `.?AVCTRNetEventHandler@@`. Callback A is slot292 at `0x141F52828`; callback B is slot293 at `0x141F52830`. Earlier slot25/26 and “no COL” statements are withdrawn.
- Callback A copies 24 bytes to condition-state +0x04..+0x1B and emits Client Mission event (154,1). Type154 evaluator uses Map Key1 -> state +0x08, i.e. payload DWORD +0x04, and scales by /100.
- Server RoomServer `GameRoom_UpdateIndividualGameRecord` sends six Int32s in order playCount, distance, clearCount, firstCount, secondCount, thirdCount. The second DWORD is the stored-procedure returned `distance`. `GameModeHandle.GameMode_MiniGame_RoundThread` sends this update after its result path. Room logical1451 maps to raw1989 through `R188607RoomOpcodeTranslator`, and RoomServer Account.SendAsync applies the TX translation.
- Therefore the proven Type154 metric is Server-returned Individual Game Record distance /100. SQL body `usp_IndividualRecordUpdateGame` remains unavailable; do not infer its aggregation formula.
- Callback B raw1124 = `eServer_INDIVIDUAL_MISCELLANEOUS_NOTIFY`, descriptor `b32`; parser case `0x1406D0810` reads 32 bytes and invokes slot293 -> `0x1415ED570`. It copies 32 bytes into state +0x1C..+0x3B. Server `LoginUserIndividualRecordMiscellaneous` serializes eight miscellaneous counters. Earlier 24-byte copy interpretation is withdrawn.
- Definitive report: `reports/R188607/R188607_Helper_Type154_IndividualGameRecord_Receive_And_Server_Crosswalk.md`; existing Type154 trace report has corrections.
- The kind15 Type154 progress guard is now implemented in `MissionHolder.UpdateByCondition` using `usp_IndividualRecordGetGame.fdDistance / 100`. Next: use the same server-owned metric again at Reward Step claim time, then resolve StepInfo loading, per-MissionID cursor/idempotency, and class100/class2904 atomic grant. Do not trust cached or pre-patch achievedPoint.
- Verification is static Client EXE disassembly + Server source/translator validation only. No build/runtime/DB/packet capture/live Client test; no production source/opcode/SQL/config changed.


### Type154 Server-side progress guard — updated 2026-12-15

- `AgentServer/AgentServer.Holders/MissionHolder.cs` now reads Type154 progress from existing Server-owned `usp_IndividualRecordGetGame(userNum)` result `fdDistance` rather than trusting client achievedPoint in the MissionKind15 `UpdateByCondition` path.
- It computes `fdDistance / 100`, matching the proven Client Type154 evaluator. For the current accumulative Type154 condition it keeps max(previous, server value). Missing record row defaults to zero (same as the existing login snapshot serializer); DB errors fail closed and cause the existing UpdateMissionFailed ACK path.
- Only Type154 within kind15 is changed; other conditions and kinds retain prior behavior.
- Report: `reports/R188607/R188607_Helper_Type154_ServerProgress_Authoritative_Read_Guard.md`.
- This does not implement Reward Step claim validation or reward grant. It does not protect against old forged achievedPoint rows already persisted before this change; claim handler must re-read authoritative distance at claim time.
- MissionHolder loads `EssenMissionConditionGroup` and group relationships but has no Helper StepInfo loader. Do not hardcode StepInfo thresholds; design controlled resource loading before claim implementation.
- Still unresolved: per-MissionID step cursor persistence/replay protection, class100 + class2904 grant transaction, and class2904 player-facing write primitive.
- Verification static source review only; no build/test/runtime/DB/live Client verification.


- Type154 guard boundary: `MissionHolder.ConditionDBCheck` still excludes Type154; `Handle_CompleteMission` calls that separate legacy check and then `usp_mission_CompleteMission`, whose body is unavailable. Do not claim the new UpdateByCondition guard validates legacy mission completion. Old forged Type154 achievedPoint values may remain persisted; any Reward Step claim handler must re-read the authoritative Individual Record distance at claim time.


### Helper Condition Types 44/65 — stage event and Server result audit

- Helper resource set rejoined from the research repo: 103 missions/groups, 263 condition rows. Type44 has 51 missions (23699–23749), descriptions are stage-play-count tasks. Type65 has 9 missions (23750–23758), descriptions are Normal-difficulty boss-clear-count tasks.
- Type65 basic/Normal map-list codes: 23750->80-02, 23751->81-02, 23752->82-02, 23753->83-01, 23754->84-01, 23755->85-01, 23756->86-01, 23757->801-01, 23758->800-01. These are source map-list codes; do not hardcode numeric Server MapNum conversion until checked against deployed MapInfo.
- Client Type44 event44 is emitted by 0x141655E80 with an optional-like payload value from 0x140175D00, dispatched through 0x1417237B0. Evaluator uses nested child records (root type1, child types31/80) and current map/mode selector. Exact payload-to-Server-PlayingMapNum mapping remains unresolved.
- Client Type65 event65 value1 is emitted by 0x141474D74 and 0x1414765BE after game-mode gating. Evaluator includes nested types1/31/80 and156/157. Exact clear/difficulty predicate remains unresolved.
- Server NormalRoom exposes MapNum, PlayingMapNum, GameMode, RoomKindID, RuleType, isPlaying. GameRoomEvent.Execute_GameEnd is the result boundary. However GameRoomHandle.Handle_GameEndInfo accepts Client-supplied GameEndType and RaceDistance directly; 1/2/5 vs3/4 ranking semantics do not make those client values trusted. Do not authorize Type65 clear rewards from GameEndType alone.
- Full report: reports/R188607/R188607_Helper_Type44_Type65_StageEvent_And_Server_Result_Audit.md.
- Next: trace Type44 optional payload and map ID join; trace Type65 server-verifiable clear/difficulty predicate; only then implement authoritative progress. Other condition types and Reward Step cursor/grant remain unresolved.


- Additional Type154/raw1989 sender callsite: `RoomServer.Packet.GameRoomEvent.Execute_GameEnd` sends `GameRoom_UpdateIndividualGameRecord` to each participant after normal room result/rank processing, then sends `GameRoom_RewardResult`. This proves the Individual Record notification is part of normal game-end flow, not only the separate mini-game round path. `NormalRoom` exposes PlayingMapNum/GameMode/RoomKindID/RuleType for further Type44/65 validation. Full detail appended to the Type154 crosswalk report.


### Remote GitHub snapshot for this continuation — 2026-12-15 09:28 UTC

- Repository: Vaelith7K/Talesrunner-Thailand-Server-Emulator-2026-R187237
- Branch: `work/r187237-room-inner-opcode-compat`
- Verified HEAD immediately before this snapshot note: `8f5c970887f8acfbb1fbee5053c2df6ee874571c`.
- Compared against the branch HEAD at the beginning of this continuation (`a75b13b2ec7eb450513b124c92cce203603b28e8`): remote branch is ahead 32 commits, behind 0.
- Changed paths in this continuation: MissionHolder.cs; AI_PROJECT_CONTEXT.md; AI_WORKLOG.md; and the Type154/Type44/Type65 research reports listed in the latest Worklog.
- All edits made through GitHub API are committed to the remote branch. No local clone/worktree was inspected, so no claim is made about local uncommitted files. Re-check branch HEAD before the next edit because this note itself creates a new commit.


## Current Reward Step continuation update — 2026-12-15

- Remote branch HEAD verified at start of this continuation: `788f2126d3fd4e46eabbbe1e5b3ebd9a82972cc4` on `work/r187237-room-inner-opcode-compat`. This supersedes the older 2026-12-13 snapshot SHA above; always resolve the branch ref again before edits.
- Active task remains Collection Helper / Mission Reward Step. Do not restart the investigation or switch to unrelated systems.
- Client raw ACK parser evidence is complete in `reports/R188607/R188607_RewardStep_And_Helper_Raw_ACK_Parser_Contracts.md`: raw836 = 8-byte header + Int32 count + count×20-byte records; raw1851 = 8-byte header + signed Int16 status; raw312 = Int32 count + count×(DWORD key,DWORD value); raw2051 reads no body fields. Reward Step header DWORD meanings and the trailing 8 bytes of success records remain unassigned.
- Reward Step request raw1651 has a 12-byte body, but has no R188607 RX mapping and collides with existing logical enum 1651; raw836/raw1851 have no dedicated Server TX enum/mapping/serializer. Do not map or dispatch until a collision-free logical target and grant design are established.
- Helper raw312 is a per-MissionID zero-based step cursor; the Client refreshes it after Reward Step success and does not increment it locally. Current Server returns a structurally valid zero-count map, so Helper always derives StepIndex 1. Existing kind15 MissionInfo.challengeState is not proven equivalent to this cursor.
- Type154 is resolved to raw1989 Individual Game Record distance /100. The kind15 update path now overrides Type154 using `usp_IndividualRecordGetGame.fdDistance`, but this does not validate legacy CompleteMission or the Reward Step claim itself.
- Class100 has an existing item-by-description grant pattern and Attendance demonstrates a feature-specific claim ledger + grant transaction. Class2904's existing UserPoint request path is read-only; no player-facing class2904 write primitive or combined atomic Helper grant is proven. Do not infer the Client SQL schema/procedure.
- Type44/65 and Type152/155 remain authoritative-progress gaps. Latest Type44/65 refinement: Corun boss-energy request handlers are mapped/dispatched but set/decrease HP from Client-supplied values, so CorunBossHP==0 is not independent Type65 clear evidence. No join from Helper Type65 resources to Corun mode is established. See `R188607_Helper_Type44_Type65_StageEvent_And_Server_Result_Audit.md`.
- Verification boundary: current findings are static Client disassembly/resource analysis and Server source/translator validation. No new build, runtime, DB, packet-capture, or live Client verification was performed.
- Immediate next work: trace Client Type65 success/difficulty predicates and map-resource-to-Server MapNum/GameMode joins; then continue remaining authoritative Helper condition sources and server-owned cursor + atomic item100/point2904 grant design. Do not implement Reward Step until these are proven.


## Type65 producer analysis update — 2026-12-15

- Library Client `trgame_unpacked(1).exe` SHA-256 revalidated: `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`.
- Type65 event producers `0x1414763E0` and `0x141474B40` have been disassembled. Both emit Mission event (65,1). Producer `0x1414763E0` has a verified BossCtrl caller path and a `boss_gauge_only_` property query; it requires a keyed record check, virtual method return 6, and an additional DWORD <=0 before emission. Producer `0x141474B40` checks an eligible object-list node with DWORD +0x30 == 0xA0, validates a ConditionGroup record, and emits on a non-positive caller-supplied difference. Exact semantics/difficulty remain unresolved.
- This narrows Type65 to Client BossCtrl/state-evaluation paths. Do not equate Client BossCtrl with Server CorunBossHP/ObjectBoss: no bridge is proven, and Server Corun HP is set/decreased from Client-provided values.
- Detailed evidence is in `reports/R188607/R188607_Helper_Type44_Type65_StageEvent_And_Server_Result_Audit.md`.
- Immediate next work: resolve BossCtrl object fields/method semantics and trace producer-A callers; then join the Type65 map-list codes to actual numeric Client Map IDs and deployed Server MapInfo/RoomKind/difficulty before implementing progress.


## Type44 evidence correction — 2026-12-15

- `0x141655E80` is a generic Client event adapter, not a dedicated Type44 producer. It copies R8D into R12D as the event type, writes a derived value as payload, and dispatches through `0x1417224E0`; `0x140175D00` is called by multiple event paths.
- Static caller scan observed immediate event types 1–8. One dynamic caller at `0x140F55B13` supplies `[rbp+0x80]`, whose runtime value is unproven. Another dynamic wrapper route has only callers passing 3/4.
- No Type44-specific caller passing 44 is currently proven. The previous claim linking the optional payload to Type44/Server PlayingMapNum is withdrawn pending caller identification. See the Type44/65 report correction.
- Immediate next: resolve the dynamic field at `0x140F55B13` and prove an actual Type44 caller before continuing payload/map mapping.


## Type44 exact emitter correction — 2026-12-15 (supersedes prior withdrawal)

- Type44 is definitively emitted internally by multi-event routine `0x141655E80` at `0x141656D5A–0x141656D75`. The prior statement that no Type44 caller was proven is withdrawn.
- Client GameMode `[state+0x248]` must be 3 or 4. R13 is an optional-like object; helper `0x140175D00` unwraps its Int32 (returns 0 when absent). Optional value 5000 and unwrapped value 40000 skip the event block.
- EDX=44 and R8D=the optional Int32 are passed to `0x1417237B0`, which builds [DWORD 44, DWORD value] and dispatches via `0x1417224E0`.
- The value's semantic identity is still unknown; it is not yet proven to be MapNum/StageID/PlayingMapNum. Next: trace all R13 construction/callers into `0x141655E80`, then correlate the optional value to Client map IDs and Server MapInfo/RoomKind.
- Detailed audit is in `R188607_Helper_Type44_Type65_StageEvent_And_Server_Result_Audit.md`.


## Type65 producer-B property correction — 2026-12-15

- Helper `0x1414763E0` queries `UseHealImage` via `0x141460740`, not `boss_gauge_only_`. Caller `0x1404E0D80–0x1404E0E89` first checks `ObjectBossEnergy`, then `DecreaseObjectUserAttack`; only when DecreaseObjectUserAttack is absent does it call helper B with BossCtrl-associated fields. The alternate branch checks `boss_gauge_only_` and is not helper B's Type65 path.
- Helper B then uses vtable +0x20, helper `0x14150D740(…,4)`, vtable +0x90/+0x30, requires return 6 and additional DWORD <=0, then emits (65,1). Exact property/method meanings and Server equivalent remain unproven.
- This correction supersedes the earlier helper-B `boss_gauge_only_` attribution. See the Type44/65 report.


## Type65 producer-A caller update — 2026-12-15

- Producer A `0x141474B40` has callers `0x140999DE9`, `0x1409A8D4C`, `0x140A875A3`, `0x140B4F2B6`, `0x140B59DDE`. They generally compute virtual +0x280 value minus a caller threshold and pass the difference in EDX, R8D=-1. One path with GameMode=2 uses alternate helper `0x140726410`.
- Producer A validates object-list node DWORD +0x30==0xA0 and a keyed ConditionGroup record; it emits (65,1) only when the supplied difference <=0. This is a threshold-crossing condition, not proven boss death.
- Producer B is separate: ObjectBossEnergy branch, DecreaseObjectUserAttack absent, UseHealImage check, then Type65=1. Thus Type65 has at least two Client producer routes; do not assume one universal boss-HP predicate for all nine Helper Type65 resource rows.
- Next: resolve ConditionGroup key/record and virtual +0x280 targets; map resource rows to producer A/B and verify a Server-authoritative equivalent.


## Type44 PlayMapNum → Server start-loading alignment — 2026-12-15

- Client Type44 comes from `CTRNetPlayManager::startLoading`. Its log format `Loading.%s:RoomMapNum=%d PlayMapNum=%d RoomKind=%s` identifies the optional Int32 as PlayMapNum, distinct from RoomMapNum. Type44 emits [DWORD 44, DWORD PlayMapNum]; the evaluator uses that value as an Int32 key in a map lookup and resolves nested child condition types 31/80.
- Client gate: GameMode 3 or4; skip when engaged PlayMapNum=5000 or unwrapped value=40000.
- Server `RoomServerHandle.Handle_StartLoading` reads map Int32 + flag byte + seed Int32, assigns `room.PlayingMapNum`, calls `BonusStageSelect(randseed)` (may override map), then broadcasts `GameRoom_StartLoading(room.PlayingMapNum,...)`. The ACK sends mapId first. Final PlayingMapNum after bonus selection is the best current counterpart to Client PlayMapNum.
- Trust gap: incoming map number is client-supplied; unknown map and RoomKind mismatch paths log and continue, no check against `room.MapNum`/allowed override, and no per-start idempotency generation. Do not treat PlayingMapNum as authoritative mission input until these are validated.
- Candidate event point is after BonusStageSelect and before StartLoading ACK broadcast, updating each participating user once per start generation. Type44 occurs at loading, not GameEnd.
- MissionHolder kind15 update takes absolute achieved points; Type44 must resolve map-list membership and compute the new count, not pass mapId as achievedPoint. RoomServer has no direct MissionHolder call; integration should use a deliberate internal message to AgentServer.
- Detailed evidence and blockers: `R188607_Helper_Type44_Type65_StageEvent_And_Server_Result_Audit.md`.
- Immediate next: join all Type44 resource map-list values to deployed MapInfo/MapRoomKinds; establish Client GameMode3/4 ↔ Server GameMode/RoomKind; then design safe idempotent RoomServer→AgentServer progress update. No production implementation yet.


## Helper Type44/65 resource MapNum crosswalk — 2026-12-15

- Research repo snapshot: `Vaelith7K/TalesRunner-R188607-Server-Research` main `3b0f4718fc57ba9b1a8ab00085fc4f95aa56654f`. ConditionGroup blob `153ac214aa96134edf33c6b3d32bf4758f303804`, ConditionGroupList `63760bde61c1836a1bbe0880357c5fddbc4286bb`, MissionStepInfo `fabc22506918cc9015439e2a7cd5a8342c28642d`, HelperMissionInfo `5f115adf89abef74c815b5898b1a74f920f99857`.
- Type44 missions 23699–23749 each have Type1 GoalPoint=MapNum and Type44 condition `operator=2, goal=2100000000, accumulative=true`. All 51 MapNums match at least one fetched `map_list_*` resource. Crosswalk is in the Type44/65 report; key examples: 23699→701, 23700→5035, 23701→1606, 23749→5149.
- Type65 missions 23750–23758 have Type1 MapNum 8002,8102,8202,8301,8401,8501,8601,80101,80001 and Type65 `operator=2, goal=2100000000, accumulative=true`. Each MapNum matches a `# 기본맵` base-map entry in the respective boss map-list resource; mission descriptions specify Normal difficulty. Exact mapping is in the report.
- MissionStepInfo thresholds are 1,5,10. Type44 is a per-map accumulated play count; Type65 is a per-map accumulated boss-condition count, but server-authoritative boss clear remains unresolved.
- Server MapHolder uses numeric Int32 MapNum and RoomKind→MapNum allowlist; deployed DB contents are unavailable, so presence of every map row is not yet verified.
- Immediate next: validate Client GameMode 3/4 to Server RoomKind/GameMode, design idempotent Type44 progress update at start-loading, and continue Type65 boss-clear trust audit.


## Server MapNum validation blocker — 2026-12-15

- RoomServer MapInfos uses Int32 fdMapNum loaded by `usp_getMapInfo`; MapRoomKinds uses fdRoomKindID→fdMapNum from `essenmapnumbyroomkind`.
- `MapHolder.ResolveChangeMap` returns requested>0 unchanged without allowlist validation. `Handle_StartLoading` accepts client-supplied num; missing MapInfo falls back and RoomKind mismatch only logs/continues.
- `NormalRoom.GameMode` is copied from RoomKindInfo.GameMode; Server mode3 is Relay, mode4 falls through default. Client GameMode3/4 mapping to RoomKind/GameMode is still unproven.
- Do not use PlayingMapNum for mission progress until MapInfo exists, MapRoomKinds membership is validated, and actual PlayMapNum is checked against the room-selected map or a proven server override. Preserve the RoomMapNum/PlayMapNum distinction; no broad map selection changes yet.


## Class2904 Reward Step grant status — 2026-12-15

- Helper reward resource class2904 amounts for Type44 missions 23699–23749 are 2/2/3 per steps1/2/3; Type65 23750–23756 are 2/2/3; Type65 23757–23758 are 7/7/15. RewardID is 0.
- Client success ACK consumer class2904 branch calls local UserPoint cache lookup/insert with group 2904 only; it does not apply the ACK amount. Client separately refreshes group 2904 through raw1127.
- Server must persist point balance before Client refresh. The only explicit UserPoint write source found is GM-only `usp_GM_giveUserPoint(nickname,rewardGroup,point)`; SQL body absent and no SQL files in repo. Do not use it for player Reward Step without proof.
- Existing `usp_requestUserPoint` is read-only. Reward Step raw1651 still lacks Server dispatch/claim transaction. No production implementation yet.
- Details in `R188607_HelperPoint_2904_UserPoint_Path.md` and `R188607_UserPoint_2904_PlayerReward_Procedure_Candidate_Audit.md`.


## Reward Step claim boundary — legacy path is not reusable

- Existing Server legacy `Mission.Handle_MissionGiveReward` accepts only missionKind + missionNum, hardcodes challengeState=5, and calls `usp_mission_GiveRewardEx` (no StepIndex parameter).
- Legacy ACK framing (mission list count + kind/mission pairs + reward count + 20-byte rows) differs from new Client Reward Step ACK framing (8-byte header + count + 20-byte rows). Same row width is not semantic equivalence.
- Server MissionInfo model stores mission-level challengeState and condition progress only; no per-step claimed state or StepInfo loader.
- Do not route raw1651 to legacy handler or reuse `usp_mission_GiveRewardEx` for per-step claim. SQL body is absent; class2904 point balance must be persisted before Client raw1127 refresh. Only explicit point writer found is GM-only `usp_GM_giveUserPoint`, not approved for player claims.
- Reward Step remains unimplemented/unmapped; exact Client parser contracts are documented in `R188607_RewardStep_And_Helper_Raw_ACK_Parser_Contracts.md`.


## Reward Step failure status note

- Client raw1851 failure status is signed Int16 and is passed to UI routine 0x141727200. Status 0–39 map to Client message resource IDs (full table in `R188607_RewardStep_And_Helper_Raw_ACK_Parser_Contracts.md`). Localized text is not in the research repo, so semantic error names remain unknown. Status39 is a special clear-string branch; 26–29 and31–37 use default/empty path.
- Do not choose server failure status codes until the message resource text or live Client behavior establishes their meaning.


## Type154 distance trust-boundary caveat — 2026-12-15

- The persisted Type154 source is raw1989 Individual Game Record distance /100, but the input is client-fed: `GameRoomHandle.Handle_GameEndInfo` reads RaceDistance and MapMaxDistance from Client packet and assigns them directly.
- `GameRoom_UpdateIndividualGameRecord` passes `User.RaceDistance` to `usp_IndividualRecordUpdateGame` as distance and sends the returned cumulative distance as raw1989 DWORD #2. The procedure body is unavailable and its C# parameters contain no MapNum/MapMaxDistance.
- Server MapInfo has no MapMaxDistance field. GameRoomEvent uses the client-fed RaceDistance for ranking/finish/drop and passes it to `usp_gameresultPlayer` as raceRate.
- Therefore MissionHolder's Type154 guard blocks direct forged achievedPoint, but not forged RaceDistance at game end. Treat fdDistance as Server-persisted, not independently measured. Reward Step must re-read it, but anti-cheat still requires a proven Server-side distance validation/source. No safe clamp inferred.


## Type154 step thresholds for Reward Step validation

- Mission 23693 (Kind15), `วิ่งสบายๆ Lv.%d`, description `ระยะวิ่งบรรลุ %dkm`.
- Condition group13284 / condition62129 / Type154 / operator2 / GoalPoint2,100,000,000 / accumulative=true.
- Ten Client MissionStepInfo thresholds: 100,200,500,1,000,2,000,3,500,5,000,7,000,10,000,15,000. Compare against Client-scaled Individual Game Record distance /100, not the 2.1b condition sentinel.
- Server MissionHolder has no StepInfo loader; claim-time step validation still needs a verified threshold source.


## Current continuation checkpoint — 2026-12-15

- Remote branch: `work/r187237-room-inner-opcode-compat`. Latest verified HEAD at checkpoint: `e5ff2f4bf16f8e43096a38276c79f22aa86441ba`. GitHub combined status had no entries; no build pass is implied.
- The only build workflow is manual `workflow_dispatch` and explicitly requires owner authorization. Not run. No build/runtime/live-client verification in this continuation.
- Latest continuation changes are documentation only (reports, Worklog, Project Context); no production source/opcode/SQL/config edits.
- Reward Step remains blocked: raw1651 request and raw836/raw1851 ACK are not mapped/handled. New class2904 success path refreshes UserPoint group 2904 but does not locally apply the ACK amount; Server must persist it before raw1127 refresh. Legacy `Mission.Handle_MissionGiveReward` and `usp_mission_GiveRewardEx` are not equivalent (no StepIndex, different ACK framing). Server has no per-step claim state or StepInfo loader. GM-only `usp_GM_giveUserPoint` is not approved for player claims; SQL bodies are absent.
- Type154 is Mission23693 running-distance progress with ten thresholds (100,200,500,1000,2000,3500,5000,7000,10000,15000). Client metric is raw1989 Individual Game Record distance /100. Server MissionHolder re-reads fdDistance for kind15 updates, but fdDistance is built from client-fed RaceDistance at game end; it is persisted, not independently measured.
- Next: establish stored-procedure contracts and a server-authoritative distance/grant boundary, then design the idempotent per-step claim transaction. Do not route raw1651 to legacy MissionGiveReward or approve RX/TX mappings before that.



## 2026-12-15 — User-supplied legacy Mission Reward / UserPoint SQL analyzed

- Verified remote branch HEAD before this continuation at `a20f865efbb107db560df24c64499306d69adfaf`; after adding the dedicated reference report, current HEAD advanced to the report commit. Remote branch is `work/r187237-room-inner-opcode-compat`. This is remote GitHub state only; no local working-tree status was available.
- User supplied full legacy definitions for `usp_mission_GiveRewardEx` and `usp_GM_giveUserPoint`. This supersedes the earlier blanket note that their SQL bodies were unavailable: the bodies are now available as user-provided legacy references, but are not verified as deployed R188607 DB definitions and were not executed.
- `usp_mission_GiveRewardEx` is mission-level: takes missionKind/missionNum and no StepIndex; initially selects rows with challengeState=2; reads `EssenMissionRewardInfo`; delegates non-9999 reward classes to `usp_giveRewardByRewardType`; updates mission challengeState; returns mission list and generic reward rows. The delegated reward helper body is still unknown, so class100/class2904 support is not proven. It has no demonstrated per-step ledger or replay-safe claim transaction.
- Current `Mission.Handle_MissionGiveReward` still accepts only missionKind + missionNum, supplies challengeState 5, and emits the legacy outer ACK. Its 20-byte reward row shares only partial record-level compatibility with the new Client ACK; the new ACK outer framing and StepIndex claim semantics are distinct. Do not route raw1651 through this handler.
- `usp_GM_giveUserPoint` supplied body explicitly mutates legacy `UserInfoPoint.fdPoint` and `fdPointAccumulated` for the supplied rewardGroup; the current C# callsite is the GM dialog `GMTool_GiveUserPoint.cs`. It has no Helper MissionID/StepIndex ledger or combined item+point transaction, and the supplied body shows no explicit transaction/row lock. Do not reuse as a player Reward Step writer without a verified safe contract.
- Client R188607 independently proves Helper Step rewards include class100 and class2904 rows, the class2904 balance is refreshed by raw1127 group 2904, and the existing Server raw1127 path is read-only. This does not prove old SQL schema compatibility or a point-grant API.
- Detailed analysis: `reports/R188607/R188607_Legacy_Mission_Reward_And_UserPoint_Procedure_Reference_Analysis.md`.
- No production C#, opcode mapping/approval, SQL, or runtime config changed. No database execution, build, runtime, or live Client test.
- Next: continue proving the delegated reward helper contract and authoritative Helper eligibility; then design a Server-owned per-MissionID step ledger and atomic class100+class2904 claim boundary. Keep raw1651/836/1851 unmapped until collision-free enums, serializers, and grant semantics are proven.


## 2026-12-15 — Follow-up Server reward callsite audit

- Recovered branch HEAD at `dbc66cfac1532ff60b0541df89e846c3e71e2e4d` before this follow-up; branch remains `work/r187237-room-inner-opcode-compat`.
- Re-inspected current `Mission.cs`: the legacy wrapper reads two result sets from `usp_mission_GiveRewardEx`, maps rewardType/rewardID/amount to `ExchangeItemInfo`, discards playTime, and swallows exceptions into empty output lists. Legacy handler emits no ACK when MissionList or reward rows are empty.
- Found separate item grant callsite `LobbyHandle.ClaimCollectionMonthReward` invoking `usp_giveItemByDescNum(usernum,itemDescNum,pcheck,pGiveCount,ret)`. This is a different monthly Item Collection reward path; SQL body absent. It does not prove this procedure is the implementation behind `usp_giveRewardByRewardType` or supports Helper class100.
- Monthly reward C# wraps the item procedure and reward-marker UPDATE in a transaction, but eligibility (alreadyPaid/points/month) is read before transaction; marker UPDATE lacks `AND fdIsRewardItem=0` and affected-row validation. Therefore it is not a demonstrated concurrency-safe idempotency pattern and must not be copied as-is.
- `Mission.cs` also has a separate `usp_quest_Reward` wrapper returning ExchangeItemInfo rows; its SQL body and relevance to Helper Step remain unknown.
- `LobbyHandle.requestUserPoint` calls `usp_requestUserPoint(userNum,rewardGroup)` and reads pointAccumulated/pointCurrent only; it is a read path. `usp_GM_giveUserPoint` still has only the GM dialog callsite.
- Updated `reports/R188607/R188607_Legacy_Mission_Reward_And_UserPoint_Procedure_Reference_Analysis.md` with callsite comparison and revised evidence table.
- No production C#, opcode mapping, SQL, or config changed. Static Server source validation only; no DB execution, build, runtime, or live Client verification.
- Next: trace reward-type-specific persistence callsites and keep all opaque SQL contracts separate. Require deployed SQL definitions/schema export before treating any procedure as class100/class2904 grant implementation; design claim concurrency using a true atomic compare-and-set/unique claim key inside one transaction.


## 2026-12-15 — Reward data-flow and monthly claim race follow-up

- Branch `work/r187237-room-inner-opcode-compat` recovered from GitHub; HEAD at start of this follow-up was `046fd70226ee7d5961c289bdee673f7f779f2333`.
- Confirmed `Mission.cs` maps legacy SQL reward output fields directly to `ExchangeItemInfo.type/id/count`. The Quest wrapper likewise maps `rewardType/rewardItem/rewardCount`; neither C# wrapper implements class-specific persistence. The SQL procedures own the actual grant behavior, and their relevant bodies remain unavailable except the user-supplied legacy references.
- `quest_Reward` invokes `usp_quest_Reward(userNum,questNum,choiceRewardGroupID)`, consumes reward rows and missionNum, then updates in-memory quest challengeState=3, completeCount++, endTime and optionally linked mission challengeState=2. No Helper StepIndex or step-claim semantics are present.
- Full `ClaimCollectionMonthReward` inspected: reads reward config, month row, points and alreadyPaid before transaction; inside transaction calls `usp_giveItemByDescNum`, then updates marker with predicate only userNum+monthDate, without requiring old fdIsRewardItem=0 or checking affected rows. Two concurrent callers can both pass pre-check and grant before either marker is observed. This is a concrete source-level duplicate-grant race unless the unavailable item procedure has its own hidden idempotency guard; not a safe template to copy.
- `Handle_GetUserPoint` reads request rewardGroup and sends accumulated/current values from `usp_requestUserPoint`; group2904 follows generic read path. Group2100 is a separate Shu MP special case. No point write in this handler.
- Detailed findings appended to `reports/R188607/R188607_Legacy_Mission_Reward_And_UserPoint_Procedure_Reference_Analysis.md`.
- No Production C#, opcode map, SQL, or runtime config changed. Source validation only; no DB, build, runtime, or live Client verification.
- Next: keep grant implementations opaque until exact deployed SQL is available. Continue source-level inventory of actual item grant and UserPoint write entry points; any future Helper Step handler needs server-derived eligibility and an atomic unique claim/compare-and-set boundary before item+point grants.


## 2026-12-15 — Direct point/item write-path follow-up

- Recovered latest Context/Worklog/Report from branch; branch HEAD at start was `e62d0da2c972e47b9008bc8be3c40d82add2b8d9`.
- Corrected a source-comment mismatch: `LobbyHandle.RefreshCollectionProgress` DOES write `UserItemCollection.fdPoint` (upsert), computing it from owned collection items/rank points and updating released item count. This is the Collection score cache, not generic `UserInfoPoint` reward-group balance; it does not prove a Reward Group 2904 writer.
- `RefreshCollectionProgress` reads old cached score, computes positive delta, adds it to `gamedataitem_collectionrenewal_monthinfo.fdCurMonthPoint`, then upserts the new cache. These operations are not in a transaction or row-locked. Concurrent overlapping refreshes can both calculate the same delta and increment monthly points twice. Source-level race only; not runtime reproduced.
- In audited files, confirmed C# `usp_GM_giveUserPoint` caller remains GM dialog only. `usp_requestUserPoint` remains read-only. No player-facing C# writer for UserInfoPoint reward group 2904 found in audited files.
- Item grant candidate inventory: Collection month calls `usp_giveItemByDescNum`; Mission/Quest delegate to `usp_mission_GiveRewardEx` / `usp_quest_Reward`; Card Pack delegates to `usp_cardPack_CardOpen`. DB bodies are unavailable except the supplied legacy Mission procedure; none proves Helper class100 on R188607.
- Appended Section 9 to `reports/R188607/R188607_Legacy_Mission_Reward_And_UserPoint_Procedure_Reference_Analysis.md`.
- No Production C#, opcode, SQL, or config changes. No build, DB, runtime, or Live Client test.
- Next: continue inventory of source-level reward-producing entry points and their caller/ACK refresh paths; do not infer hidden stored-procedure behavior. Keep Collection score cache and UserPoint group 2904 separate.


## 2026-12-15 — Reward caller synchronization and ACK audit

- `Handle_MissionGiveReward` uses `lock(currentAccount.missionLock)` around the legacy Mission reward procedure. It sends `MissionGiveReward_ACK` only when both returned MissionList and reward list are non-empty; then updates in-memory challengeState=5 and marks TR/EXP refresh. This is only an in-process per-account lock, not DB/cross-process idempotency and not a Helper MissionID+StepIndex claim ledger.
- `Handle_QuestReward` has no visible lock around `usp_quest_Reward`; when rewards are returned it sends `QuestReward_ACK` plus `QuestUserInfo_ACK(isUpdate=true)`. Any duplicate guard is hidden in the unavailable procedure body.
- CardPack path: `Handle_CardPackOpen` calls `usp_cardPack_CardOpen` through `OpenCardPack`; ACK is sent only on wrapper success. C# extracts `fdRewardType/fdRewardItem/fdRewardCount` from `fdType==2` rows and updates in-memory TR from `remainGameMoney`. Stored procedure body and grant/idempotency behavior remain unknown.
- None of these legacy ACK or locking patterns establishes R188607 Helper raw1651/836/1851 semantics; do not reuse them without client/source proof.
- Added Section 10 to the reward reference report.


## Reward grant path inventory extension — 2026-12-15

- Audited current branch `AttendanceHandle.cs`, `FarmHandle.cs`, `ShopHandle.cs`, and `FishingHandle.cs` in addition to the previously inspected Mission/Lobby/Item paths.
- New Attendance explicitly gates reward rows to class100 and grants through `usp_giveItemByDescNum` inside the same transaction as inserting an Attendance claim row. Its primary key is `(fdUserNum, fdClaimDate, fdRewardType)`; duplicate-key failure blocks a second claim for that Attendance key. This is a useful idempotency pattern only, not a Helper implementation or proof of class2904 support.
- Farm Exchange calls opaque `usp_exchangeItemGiveReward`; C# maps reward rows and handles class200 as TR and class500 as EXP. Class100/class2904 persistence remains unknown.
- Selective Package calls opaque `usp_openSelectivePackage`, returns rewardType/ID/amount rows, and refreshes total EXP/TR. Its class100/class2904 behavior and replay protection remain unknown.
- Shop purchase/gift, Shu/Farm purchase, and Fishing procedures are separate domain flows, not evidence of a generic Helper grant API.
- Updated `reports/R188607/R188607_Legacy_Mission_Reward_And_UserPoint_Procedure_Reference_Analysis.md` Section 11 with the candidate matrix and limitations.
- No production source, opcode, SQL, or config changes. Static source inspection only; no DB, Release build, runtime, or Live Client test.
- Next: continue searching for a verified player-facing class2904 writer and an authoritative Helper Step eligibility/claim store. If none exists in Server source, keep the feature DB-contract blocked and design the new atomic claim boundary only after the required deployed DB contract is established.


## Exchange/Guild point audit extension — 2026-12-15

- Audited current branch ExchangeHandle.cs, GuildHandle.cs, ItemHandle.cs, ShopHandle.cs, GameRoomHandle.cs, and LoginHandle.cs for additional point/item writers.
- Exchange System calls opaque usp_exchangeSystem_ExchangeEx and returns resultType/type/id/count rows. C# debits TR for resultType0/type200 inputs and serializes resultType1 outputs. It does not locally write UserInfoPoint or directly insert inventory; stored procedure effects remain unknown.
- Guild contribution point and Guild point are read through Guild-specific procedures; Guild skill operations mutate a separate Guild economy. They are not UserInfoPoint rewardGroup2904. Guild gift box is another opaque domain flow.
- Direct Shop character insert path is product-specific duplicate-purchase recovery, not a generic reward API. ItemHandle inspected SQL ranges were reads/lookups. No class2904 writer contract was exposed by these fetched files.
- No fetched player-facing C# callsite in this audit proves a class2904 writer. This is a scoped finding, not repository-wide proof; code search did not return usable branch-specific matches.
- Updated reward analysis report Section 12. No production source/opcode/SQL/config changes. No DB, build, runtime, or live Client verification.
- Next: continue checking remaining packet/domain handlers and helper abstractions for hidden C# point writes; keep DB procedure internals opaque. If no player-facing writer emerges, the blocker remains deployed SQL contract or an explicitly approved new atomic Server-owned claim/grant schema.

 
## Helper Reward Step — extended opaque reward-path audit

- Recovered current GitHub state before continuing: branch `work/r187237-room-inner-opcode-compat`, HEAD `cbfe84cfff54fc6a3fdd3b5acdc32244d93fb73d`; comparison against the previously recorded HEAD was identical (0 ahead / 0 behind).
- Read the current `.ai/AI_PROJECT_CONTEXT.md`, `.ai/AI_WORKLOG.md`, and the latest legacy reward/UserPoint analysis report before source review.
- Extended the scoped source audit to `ThankOfferingHandle.cs`, `EventPickBoardHandle.cs`, `Anniversary.cs`, `Archives.cs`, `DiceBoardHandle.cs`, `DolimpanHandle.cs`, `TalesKnightHandle.cs`, and `AgentServer.Database/MySqlCommandHelper.cs`.
- Findings: Thank Offering has separate normal/HC point reads; Dolimpan has a dedicated DolimpanPoint domain; Event Pick Board, Anniversary, Archives, Dice Board, and Tales Knights expose reward/progression stored-procedure wrappers but their SQL bodies are unavailable. C# only visibly updates cached TR/EXP in the identified type-200/type-500 branches; no class-2904 UserInfoPoint writer was established in these files.
- `MySqlCommandHelper` owns its connection and exposes no transaction injection/commit/rollback surface. This limits that helper as a direct vehicle for an external claim-ledger + grant transaction, but does not rule out transactions inside stored procedures or direct-connection callers.
- Added Section 13 to `reports/R188607/R188607_Legacy_Mission_Reward_And_UserPoint_Procedure_Reference_Analysis.md` and continuity notes here.
- Verification boundary: static inspection of fetched branch source only. No SQL procedure bodies, DB execution, Release build, runtime test, or Live Client verification. No production C#, opcode, SQL, or config changes. Keep raw 1651/836/1851 unmapped.
- Next: continue scoped source tracing of remaining reward handlers and DB callsites for any direct UserInfoPoint/group-2904 writer; if none is found, report only the exact inspected scope. Do not implement Helper grant logic until authoritative reward persistence and a user+MissionID+StepIndex atomic claim boundary are proven or explicitly designed.

 
## Reward Step audit continuation — 2026-12-15

- Latest verified branch HEAD: `cbfe84cfff54fc6a3fdd3b5acdc32244d93fb73d`; branch compare against prior recorded HEAD was identical.
- Additional scoped source audit covered Thank Offering, Event Pick Board, Anniversary, Archives, Dice Board, Dolimpan, Tales Knights, and AgentServer MySqlCommandHelper. These reveal several opaque reward procedures and separate point domains, but no visible C# writer to UserInfoPoint group 2904 in those files.
- Thank Offering normal/HC points and DolimpanPoint are separate event currencies. Do not conflate them with Helper class 2904.
- MySqlCommandHelper does not expose transaction injection or explicit transaction lifecycle methods; direct-connection callers and stored-procedure internals remain possible.
- See Section 13 of `reports/R188607/R188607_Legacy_Mission_Reward_And_UserPoint_Procedure_Reference_Analysis.md` for exact scoped findings and caveats.
- No production code, opcode, SQL, or config changed; no DB/build/runtime/live-client verification.


## RoomServer reward-path candidates — 2026-12-15

- Identified `RoomServer/RoomServer.Packet/GameModeHandle.cs::UpdateUserPoint` as a parameterized `usp_updateUserPoint(userNum,rewardGroup,deltaPoint,isTodayMaxPoint,resultpoint)` caller. Only observed callsite in that fetched file uses rewardGroup 2400 for MiniGame Star Point; group 2904 support and target table are unproven.
- Identified `RoomServer/RoomServer.Packet/GameRoomEvent.cs::GetGameReward/GetBonusStageGameReward` calling opaque `usp_gameReward_GiveReward` with group/subgroup/type/id/amount lists. This is a game-result reward candidate; SQL internals and class2904 support are unknown.
- Competition PointGathering reads the separate `UserPointGathering` table; Competition point reward/add-point and Dungeon Raid points are separate domains. Park Capsule V2 inner action 10 currently sends ACK only without a grant.
- See Section 14 of the reward analysis report. No production source/opcode/SQL/config changes; no DB/build/runtime/live-client verification.
- Next: establish the actual deployed SQL definitions and schema for `usp_updateUserPoint`, `usp_gameReward_GiveReward`, and the group-2904 read path before selecting a Helper reward writer. Preserve the separate Helper claim ledger requirement.


## RoomServer follow-up scope — 2026-12-15

- Checked RoomServer LobbyHandle, TowerEvent, FarmHandle, and FishingHandle after identifying the generic reward candidates.
- RoomServer `usp_requestUserPoint` remains read-only (pointAccumulated/pointCurrent). Dungeon Raid uses its own `usp_DungeonRaidAddPoint/GetUserPoint`; Farm reads its own FarmPoint; Tower Event's reward proc returns GiveItem only; Farm exchange reuses opaque `usp_exchangeItemGiveReward`.
- No new UserInfoPoint group-2904 writer was identified. See Section 15 of the reward analysis report. SQL bodies remain unavailable.


## Additional reward callsite sweep — 2026-12-15

- Continued the R188607 Collection Helper Reward Step investigation by inspecting additional AgentServer reward/point handlers, including Competition Event, Hot Time, Tutorial Channel, Guild Plant, Dungeon Raid, Capsule Machine V2, Alchemist, and other packet domains.
- No new direct C# UserInfoPoint/rewardGroup-2904 writer was established in this additional scope. Guild Plant, Dungeon Raid, UserPointGathering, and Hot Time are distinct or opaque domains.
- Important separate legacy behavior found in TutorialChannel: if `usp_TutorialChannel_GiveReward` returns false, the fallback peeks configured reward descriptors, inserts a UserTutorialChannelInfo marker, and sends the reward ACK without a visible grant call in that fallback. The stored procedure body is unavailable, so partial hidden effects cannot be ruled out. Do not reuse this as a Reward Step claim/grant pattern.
- `usp_competitionEvent_pointReward` exposes duplicate/eligibility error strings, but its SQL claim key, reward persistence, and transaction semantics remain unknown.
- The only generic UserPoint candidates remain `usp_updateUserPoint` (observed group 2400 caller only) and `usp_gameReward_GiveReward` (opaque generic game-result reward routine). Neither is approved for Helper class2904.
- Tracked repository SQL inventory is five files; none contains the needed candidate procedure definitions.
- No production C#, opcode, SQL, migration, or config changes; no DB/build/runtime/live-client verification.
- Next: obtain authoritative deployed procedure/schema contracts or define a new Server-owned atomic per-step claim and combined class100/class2904 grant contract. Keep raw1651/raw836/raw1851 unmapped.


## Reward Step event-source trust audit — 2026-12-15

- Revalidated the Type44/65 room-result boundary and the current RoomServer map-selection path.
- Type44 has a strong resource/client crosswalk: 51 Helper missions pair a Type1 MapNum child with a Type44 stage-play condition. However, current `ResolveChangeMap` accepts any positive requested map, and StartLoading may continue after missing MapInfo or allowlist warnings. A future Type44 event writer must validate MapInfo + RoomKind membership + final PlayingMapNum locally and have a unique room-session event key; do not trust `PlayingMapNum` without those checks.
- Type65's current candidate signals are not authoritative: GameEndType is Client-fed, and AssaultMode object HP initialization/damage are Client-fed. Do not use GameEndType=1 or client-fed HP<=0 as boss-clear authorization.
- Types152/155 are Emblem metadata + ClientItemList predicate paths, but their predicate semantics and relevant Server-side data population remain unresolved.
- Type154 has an existing narrow MissionKind15 update guard using `usp_IndividualRecordGetGame.fdDistance / 100`, but the persisted distance originates from Client-supplied RaceDistance. It blocks direct achievedPoint forgery, not distance spoofing.
- SQL architecture candidate: condition/event progress store + unique Helper claim ledger `(fdUserNum,fdMissionNum,fdMissionStep)`; no DDL is approved until event idempotency, class100 grant enlistment, class2904 mutation, transaction ownership, and rollback are specified.
- No production C#, opcode, SQL, migration, or config change; no DB/build/runtime/live-client verification.


## Helper Reward Step validation gap — full AgentServer Packet sweep (2026-12-15)

- All 64 tracked `AgentServer/AgentServer.Packet/*.cs` files were fetched and searched. Only `Mission.Handle_UpdateMission` calls `MissionHolder.UpdateByCondition`; no other Packet handler directly routes gameplay events into the kind-15 condition updater.
- Kind15 UpdateMission validates count, duplicate condition IDs, and ConditionGroup membership, then persists Client-supplied achievedPoint. Type154 alone is recomputed from `usp_IndividualRecordGetGame.fdDistance / 100`; other Helper conditions remain Client-fed on this path.
- Existing `ConditionDBCheck` covers only Helper types22/26/51. Their resource rows are documented in Section18 of the reward reference report. The SQL body is unavailable. Legacy CompleteMission calls this DB check, but the new Reward Step request/claim path does not yet exist and cannot inherit that guarantee by assumption.
- No production changes. Next: map the remaining Helper types to their domain-owning Server event/state and define a safe internal event bridge; retain Type44 start-loading validation, Type65 boss-clear, Type152/155 Emblem, cursor persistence, and atomic item100+point2904 grant as blockers.


## Correction: Helper Types152/153/155 semantics — 2026-12-15

- Supersedes the earlier classification that grouped Types152/155 as Emblem-backed. Research-repo resource join proves Types152+153 are paired in 13 stat-threshold missions 23773–23785; Type152 operator0 GoalPoint values are attribute-key candidates (231,2,1,287,17,256,9,120,121,87,185,322,214), and Type153 is the operator2 accumulative stat-evaluation row. Exact Client dataflow/formula is still pending.
- Type155 is Mission23769 "acquire configured number of titles". Its authoritative Server title ownership source is not yet established. StatSystem page `fdTitle` values are user-selected page labels, not acquired titles. The old Emblem classification is withdrawn for Types152/153; do not assume Type155 is Emblem without proof.
- Server stat foundation: Account.getAttr reads charAbilityAttr; Account.encodeUserCharAttr adds active StatSystem bonuses loaded from userstatsysteminfo/userstatsystemdetailinfo/essenstatsystemnodeinfo via CUserItemAttrManager. Since getAttr alone excludes the separately added StatSystem bonus path, Type153 must match Client inclusion/rounding rules. Missions23781–23784 explicitly exclude StatSystem bonuses.
- Detailed correction and 13-row mapping: Section19 in `R188607_Legacy_Mission_Reward_And_UserPoint_Procedure_Reference_Analysis.md`.


## Helper condition domain source matrix — 2026-12-15

- Added `reports/R188607/R188607_Helper_Condition_Domain_Source_Candidate_Matrix.md` with a per-type Server domain-source candidate matrix for the R188607 Helper condition families.
- New useful candidates: Type148 can read/recompute `UserItemCollection.fdPoint` through `LobbyHandle.RefreshCollectionProgress`; Types150/151 have Server-refreshed CoupleLevel/CouplePoint from `usp_coupleUpdateCoupleInfo`; Types119/128–130/146 have Server success-event candidates in Fishing/Alchemy handlers but opaque SQL and no Helper event bridge.
- These are candidates, not approved progress writers. Type39 crop harvest, Type71 login time, Type155 title ownership, Type65 boss clear, and RoomServer-origin event bridging remain unresolved.
- No production code, opcode, SQL, migration, config, DB, build, or runtime changes.


## Helper Type153 stat evaluator — 2026-12-15

- Direct disassembly of SHA-verified R188607 Client `trgame_unpacked(1).exe` (SHA-256 `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`) resolved Type153 at `0x141731FED`: it reads the paired Type152 child record's +0x10 DWORD as a stat selector and looks up that attribute in the Client account attribute tree.
- Type153 applies +0.003 then ×100 and truncation toward zero only for selectors {1,2,9,87,121,185,231,256,287,322}; all other selectors are directly truncated. Selector 9 additionally adds a DWORD from account-context offset +0x66F8; semantic meaning remains unknown.
- R188607 Server `Account.getAttr` reads the base `charAbilityAttr` map. `encodeUserCharAttr` separately merges active StatSystem bonuses for Client serialization. This is not yet proof that Type153's internal Client attribute source includes those bonuses. Mission-specific exclusion rules for 23781–23784 must be preserved.
- Type155 remains blocked: current Server only has the AcquireEmblem stored-procedure call and a fixed ACK; no authoritative per-user acquired-title count/list source or procedure definition was established.
- Evidence and disassembly details: `reports/R188607/R188607_Helper_Condition_Client_Evaluator_Dispatch.md`.
- No production code, opcode, SQL, migration, config, DB, build, runtime, or Live Client changes/tests. Next: reconcile Type153 attribute/bonus source and selector-9 extra field; continue Type155 ownership-source trace; keep Reward Step claim blocked pending authoritative progress and atomic dual-reward persistence.


## Helper Types152/153 and Type155 — Emblem/item gate refinement — 2026-12-15

- Re-disassembly corrected the paired stat-threshold interpretation: Type152 first validates its GoalPoint through the Client CTREmblemManager EmblemInfo tree and a linked secondary item/state predicate (`0x140CB7B10`); only a passing key is returned to Type153.
- Type153 then uses that same GoalPoint as the stat selector and applies its previously documented selector-specific scaling. A Server validator must reproduce both the Emblem/item eligibility gate and the stat calculation, not just read Account.getAttr.
- Type155 enumerates EmblemInfo records, follows the same linked item/state predicate, and returns the count of qualifying records. This aligns with the resource description “acquire titles,” but exact predicate semantics and authoritative Server ownership/count source remain unproven.
- Current Server's `usp_emblem_AcquireEmblem` call remains opaque and no per-user title/emblem list/count loader is established. Do not infer ownership from EmblemInfo metadata or the fixed AcquireEmblem ACK.
- Detailed addresses and evidence are appended to `reports/R188607/R188607_Helper_Condition_Client_Evaluator_Dispatch.md`. No production code/opcode/SQL/config changes; no DB/build/runtime/live Client tests.


## Critical Helper dispatch-table correction — 2026-12-15

- Supersedes the immediately preceding claim that Type152 is Emblem-gated. Reconstructed the two-stage Client condition jump table (type-2 -> byte slot -> relative target): Type152 slot74 -> `0x14172DD56`; Type153 slot75 -> `0x141731FED`; Type155 slot77 -> `0x1417321CA`.
- Actual Type152 only returns condition +0x10 GoalPoint. It does not call CTREmblemManager. Type153 reads the nested Type152 GoalPoint as stat selector and performs the stat evaluation. Remove any Emblem prerequisite from Types152/153.
- Actual Type155 calls CTREmblemManager and enumerates EmblemInfo nodes; for each it resolves record-relative +0x3C through secondary tree `0x14298A300`, invokes recursive predicate `0x140CB7B10`, and counts only records passing the predicate. The predicate is a recursive generic condition evaluator; whether the secondary tree is user inventory, static item metadata, or another account-state collection remains unknown.
- R188607 resource header confirms tblembleminfo columns including fdItemNum/fdFarmItemNum and essenemblemmissioninfo mission->emblem mapping. +0x3C-to-column mapping is still unproven. Do not assume the predicate is ownership until the secondary tree's population/data owner is traced.
- Detailed corrected evidence in `R188607_Helper_Condition_Client_Evaluator_Dispatch.md`. No production code/opcode/SQL/config changes; no DB/build/runtime/Live Client test.


## Type155 Legacy Server comparison — 2026-12-15

- Legacy repo `arstacth/TRKR_SERVER_20261007` at commit `5c1bb783bccf27303fe19f9875db3cf779bbd14d` dispatches `eServer_EMBLEM_USER_INFO_LIST_REQ` to `UnknownHandle.Handle_FF6802`, which ignores Account and returns `UnknownPacket13` with fixed bytes `010000002900000001000000E03700000100009F`. No per-user SQL read/list computation exists in that packet path.
- Legacy `emblem_AcquireEmblem` calls only `usp_emblem_AcquireEmblem(userNum, emblemNum, rankResult=1)` and treats `ret=0` as success. No ownership list is loaded into Account.
- Legacy SQL file is Git LFS only; its body could not be inspected. Owner's 2026-11-07 routine inventory lists `usp_emblem_AcquireEmblem`, `usp_emblem_AddUserEmblemPoint`, `usp_emblem_GetEmblemInfo`, `usp_emblem_GetEmblemUserInfo`, `usp_mission_LoadEmblemMissionInfo` by name only. These are candidates, not verified contracts.
- Type155 remains blocked pending the real definitions/result columns/relationships for those procedures and the Client secondary tree initializer for `0x14298A300`. No SQL should be invented from routine names; if unavailable, perform full schema census before designing new components.


## Type155 hidden-rank key refinement — 2026-12-15

- Follow-up layout crosswalk: EmblemInfo copy routine `0x1410453C0` copies a byte at +0x38 and DWORD at +0x3C; R188607 `tblEmblemInfo.txt` places `fdType` and `fdHiddenRank` in those adjacent positions. Type155's secondary-tree key at record +0x3C therefore maps to `fdHiddenRank`, not fdNum/fdItemNum or a user-owned emblem ID.
- Type155 counts EmblemInfo records whose hidden-rank-keyed recursive generic condition passes. This may depend on account state, but it is not proven to be an ownership query. Do not implement it as COUNT of owned items until the condition tree and data owner are identified.
- `EssenEmblemMissionInfo.txt` is loaded with resource ID 0x29; nearby helper using 0x33E is a different path and must not be conflated.
- The report now marks Type155 semantics as filtered EmblemInfo/hidden-rank condition count; reconcile the mission label with actual predicate before Server implementation.


## Client Emblem acquisition-user-list packet discovery — 2026-12-15

- The Client has distinct packet families: `EMBLEM_USER_INFO_LIST_REQ/ACK` and `EMBLEM_ACQUISITION_USER_LIST_REQ/ACK/FAILED_ACK`.
- `onRecvChaosEmblemAcquisitionUserListOK` callback at `0x1415ECE80` calls `0x14183CDC0`; the latter processes 0x28-byte records, uses record +0x20 as a lookup key, and builds a manager-owned per-user Emblem collection. Exact field name and backing DB source remain unknown.
- This is a candidate true user-owned Emblem list, separate from Type155's EmblemInfo/hidden-rank recursive-condition count. It is not yet proven Type155 reads it. Trace predicate dependencies and request/ACK wire structure before implementation.
- Legacy Server's inspected Emblem user-info path is static ACK; no verified acquisition-user-list handler/data source found.


## Type155 vs acquisition-user-list separation — 2026-12-15

- Type155 calls general EmblemInfo filtered-list builder `0x14104B110`, also used by Emblem UI. It returns that filtered vector size.
- Distinct acquisition-user-list success callback updates a separate current-context collection at +0x4728 through `0x14183CDC0` (0x28-byte records, lookup key at +0x20).
- No direct connection between Type155's filtered vector and the +0x4728 acquisition list was found; predicate may access shared state indirectly, still unknown. Do not treat Type155 count as the acquisition-list count.


## Helper Type153 attribute-source reconciliation — 2026-12-15

- Re-opened and SHA-verified the existing Library Client binary `trgame_unpacked(1).exe` (`9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`).
- Confirmed Type153 uses the paired Type152 +0x10 selector and queries a computed Client account attribute view: `0x140711F30` -> `0x14073EF00` -> `0x14195AEB0`. The lookup is a selector-keyed tree (WORD +0x1C, float +0x20), missing key returns 0.
- Verified exact float transform whitelist `{1,2,9,87,121,185,231,256,287,322}`: add 0.003f, multiply by 100.0f, truncate toward zero. Other selectors truncate the raw float. Selector 9 adds a separate account DWORD +0x66F8 after the first truncation.
- Reconciled the Server source: `CharAbilityAttr.makeAttrFrom` builds additive item/set/function attributes and applies `ShopItemTable.getAttrLimit`; `Account.getAttr` reads that effective map. `Account.encodeUserCharAttr` loads the active StatSystem page via `StatSystemSp.LoadActiveBonuses` and serializes the merged bonuses through `eServer_GET_USER_CHARACTER_ATTR_ACK`. This strongly supports including active bonuses in Type153 except Missions 23781–23784, which explicitly exclude them.
- Selector-9 +0x66F8 is zero-initialized at Client account construction; no direct setter was found in this static pass. Server `Account.Luck` is not proven equivalent. Keep the extra term separate and do not double-count Luck.
- Current MissionHolder recomputes Type154 only; Type153 remains Client-fed. Before implementation, inspect Profile-aware dispatcher routing and add a success/failure-aware active-bonus load so SQL failure cannot masquerade as zero bonuses.
- Detailed evidence, mission-selector table and test requirements appended to `reports/R188607/R188607_Helper_Condition_Client_Evaluator_Dispatch.md`. No production C#, SQL, migration, opcode, config, DB, Build, Runtime or Live Client changes/tests.


## Type153 persistence integrity / Profile dispatch audit — 2026-12-15

- Found an important security/data-integrity issue: current kind-15 Type153 progress is persisted from Client values by `MissionHolder.UpdateByCondition`. `Handle_UpdateMission` and `Handle_CompleteMission` both pass client-reported condition values into this path. Type154 is recomputed; Type153 is not.
- Because Type153 is accumulative, simply applying `max(previous, currentServerValue)` is unsafe: the existing DB progress may already contain client-fed/inflated values. Do not treat the legacy value as a trusted high-water mark without a migration/rebaseline policy.
- The existing `usp_mission_ConditionUpdateAchievedPoints` body and underlying condition table schema are not available in the inspected sources. Do not assume atomic MAX behavior or invent a table layout. No Type153 production write or SQL migration was made.
- Profile selection is currently Strategy A: `Conf.ClientProfileId` is process-wide and copied into each connection's `Profile`; mixed Client Profiles are not negotiated within one process. However, `ClientConnection.HandleReceived` still routes most logical opcodes through a shared switch. Mission Update/Complete/GiveReward are still shared.
- Confirmed R188607 raw/logical pairs: Update 1169 -> 1983, Complete 1214 -> 356, GiveReward 370 -> 733. These are available through the broad test RX map; the narrow R188607 RX approval list is empty for these entries. Any R188607-specific route must require successful profile RX mapping and exact logical identity, then return without shared-handler fallback.
- The build workflow is manual and explicitly requires owner authorization for the consolidated run. No build or workflow run was performed.
- Required decision before implementing Type153 persistence: preserve potentially client-fed legacy progress, rebaseline from server-computed current attributes (may reduce old progress), or create a separate authoritative high-water ledger and gate completion/reward against it. Do not reset or migrate live data without approval.


## Helper Type155 / Emblem acquisition-list ACK correction — 2026-12-15

- Rechecked the SHA-verified R188607 Client receive-dispatch case for raw1778 (`EMBLEM_ACQUISITION_USER_LIST_ACK`) at target `0x1406D0670`.
- Correct wire framing: signed Int16 status, Int32 count, then `count` entries each consisting of a UInt16 string byte length, that many string bytes, and one Int32 value. The parser transforms each entry into a 0x28-byte in-memory record with a string object at +0x00 and the DWORD at +0x20.
- The callback at vtable slot `+0x890` receives the parsed vector. `0x14183CDC0` iterates the 0x28-byte records and uses the DWORD at +0x20 to format a local lookup key and resolve an Emblem/item object. The string encoding/meaning and DWORD semantic name remain unassigned.
- This supersedes the earlier report wording that described fixed 24-byte wire records. The 0x28 stride belongs to the Client's in-memory vector element, not the wire record.
- This acquisition-list path remains distinct from Type155's EmblemInfo/hidden-rank filtered count; no direct Type155 dependency on the collection was established.
- Client binary SHA-256 verified again: `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`. Static disassembly only; no production code, SQL, opcode, config, DB, Build, Runtime, or Live Client changes/tests.


## Helper Type155 recursive predicate trace — 2026-12-15

- R188607 Helper resources contain exactly one Type155 condition: Mission23769 / Group13360 / Condition62333 / OperatorType2 / raw GoalPoint2100000000 / Accumulative=true. Group description is `칭호 %d개 획득` (“Acquire %d titles”). Do not infer the step target from this raw condition GoalPoint.
- EmblemInfo copy routine `0x1410453C0` plus resource-header cross-check maps record +0x38 to `fdType`, +0x3C to `fdHiddenRank`, and +0x40 to `fdItemNum`. Type155 reads +0x3C, not the item-number field.
- Type155 evaluator `0x1417321CA` calls `CTREmblemManager::0x14104B110` and returns its vector size. Enumerator walks `CTREmblemManager +0x10` EmblemInfo metadata, looks up `fdHiddenRank` in secondary tree `0x14298A300`, selects a linked condition object (type3 records require non-null +0xB0), evaluates `0x140CB7B10`, and appends qualifying EmblemInfo records.
- Predicate `0x140CB7B10` is shared (239 direct .text call references), recursive, and generic. Type4 traverses child pointers at +0xD0..+0xD8 and short-circuits on a qualifying child; other branches inspect +0x138 and +0xB0/+0xB8/+0xC0 structures and keyed helper maps. Full condition semantics and user-state dependencies remain unknown.
- Secondary tree root `0x14298A300` belongs to `CClientItemList +0x20`; that class has item-definition loaders. It is not proven to be a per-user ownership table. The Helper description says acquire titles, but the proven Client formula is a filtered EmblemInfo metadata-condition count, not a confirmed owned-title inventory count.
- Separate raw1778 acquisition-user-list collection remains unlinked to Type155. Server Emblem acquire procedure calls are opaque; actual SQL definitions/table schema remain unavailable.
- Detailed evidence: `reports/R188607/R188607_Type155_Recursive_Condition_Predicate_Trace.md`. No production C#, opcode, SQL, migration, configuration, DB, Build, Runtime, or Live Client changes/tests.


## Type155 hidden-rank key crosswalk — 2026-12-15

- The earlier `fdHiddenRank=1` interpretation is withdrawn. `tblEmblemInfo.txt` has an empty unnamed header column after `fdName`, but data rows omit that field; naïve header-position parsing shifted labels and mistook boolean `fdType` values for `fdHiddenRank`.
- Quote-aware parsing of all 1,420 EmblemInfo rows, reconciled with copy offsets, confirms numeric `fdHiddenRank`; no row has value 1. EmblemInfo row1 has `fdHiddenRank=7538` and `fdItemNum=7526`.
- ItemEX loader `0x140CC3430` populates the secondary `CClientItemList +0x20` tree keyed by `fdNum`. Research `tblavataritemdescex.txt` blob `fc51cef7123a7fdd398a7faf2b7c05a3e6ae8b92` contains ItemEX row7538: `fdNum=7538, fdVirtualItemDescNum=10877, fdSupplyItemDescNum=10727, fdHasExpireTime=false, fdExpireMinute=0, fdCount=1`. This is the direct resource-key candidate for EmblemInfo row1.
- The referenced base ItemDesc rows are 10877 (`fdType=4`, category90002, “หมิงหมิงหมีเหลือง”) and 10727 (`fdType=3`, category0, “เสื้อฮู้ดกันหนาวสีเหลือง 30 วัน”). The supply descriptor's type3 is consistent with the enumerator's type3 special case, but the exact runtime object type and +0xB0 condition pointer source remain unproven.
- Base `tblavataritemdesc.txt` loader path `0x140CD0C40` populates a separate `CClientItemList +0x60` tree; ItemEX uses `+0x20`. Base ItemDesc row7538 also exists but is not evidence for the Type155 +0x20 lookup. ItemEX row1 (key1, VirtualItemDesc248/SupplyItemDesc239) is unrelated to Type155 row1's key7538.
- The ItemEX value object's +0xB0 condition construction, recursive predicate account-state dependencies, and equivalence to a durable user-owned title count remain unresolved. Keep Type155 blocked from authoritative Server progress.
- Detailed trace: `reports/R188607/R188607_Type155_Recursive_Condition_Predicate_Trace.md`.


## Type155 predicate account-state lookup — 2026-12-15

- `0x140CB7B10` evaluates nested condition records. Each record supplies a condition-type word (`WORD [child]`) and key (`DWORD [child+0x1C]`) to `0x141288B00`; contexts are obtained via `0x1412887B0` or `0x14128B280` / `0x14128B630`.
- `0x1412889F0` searches the `CClientItemList +0x20` ItemEX tree by key, reads node `+0x28`, and when the value object's type at `+0x20` is 3, unwraps its non-null `+0xB0` object before forwarding condition type/key to `0x141288B00`.
- `0x141288B00` maps condition type to a 0x30-byte state slot, looks up the ItemEX key, and when the slot's `+0x28` map exists, calls `0x141287860` to find a keyed record. Direct-count branch checks `DWORD [record+0x1A] > 0` subject to descriptor gates at `+0x4C` / `+0x2`.
- If that per-type record path is unavailable, it checks context flag `+0xE70`; when fallback is enabled it searches two keyed trees at `+0xE78` and `+0xE88` (`0x141288A80` / `0x141288AC0`).
- Confirmed: the recursive predicate consults ItemEX-keyed item/account-state structures, not only static EmblemInfo metadata. Unknown: condition-type enum semantics, count meaning, fallback-tree meanings, and the type-3 `+0xB0` object's exact class/attachment. Do not equate it to durable title ownership yet.
- For EmblemInfo row1, `fdHiddenRank=7538` matches ItemEX row7538 (VirtualItemDesc10877 / SupplyItemDesc10727). The current evidence does not prove 7538 is the final key passed to `0x141288B00`; nested condition records may supply other keys/types.
- Next: obtain `EssenCollectiveRequiredCondition.txt` / `ScriptCollectiveAttrConditionDesc.txt` or equivalent resource data, map condition-type/key fields, then trace the type-3 `+0xB0` attachment.


## Lobby Event follow-up checkpoint — 2026-12-16

- Active target remains Client R188607 on branch `work/r187237-room-inner-opcode-compat`; branch name is historical. Starting HEAD for this Event pass: `be6ab6f7cf3fc434607ca1193053355947cdaa4b`.
- Client artifact `trgame_unpacked(1).exe` SHA-256: `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`.
- VA `0x1401f5ff0` is the local EventChannelRenewal Main UI resource parser (`EventChannelRenewalUI.data`), not a network handler. It reads UI keys such as `Tab`, `GuiTab2`, and `SelectSubClass`; callers include `0x1401f334c` and `0x1401f3435`.
- Category Class values 20001, 20011, and 20016 are used in local UI/category object-tree dispatch. They are not packet opcodes. Do not route 20000/20002 as wire opcodes without independent evidence.
- EventChannelRenewal UI initialization VA `0x1401f28e0` sends conditional raw542 GET_AVATAR_ITEM_ONE (one Int32 RequestItem), then empty raw1199 NEW_SEASON_PASS_USER_INFO. Both requests already have Server mapping/dispatch/ACK implementations.
- Correction: the matching R188607 opcode CSV is `trgame_unpacked_opcode(2).csv` (Dec 12), not the older Nov 8 `trgame_unpacked_opcode(1).csv`. In the correct CSV, opcode 260=PIERO_LEADER_ADVERTISE_ACK, 742=RESETTABLE_COMPETITION_EVENT_PARTY_JOIN_REQ, and 1485=ROOM_OPTION_MODIFY_ITEMMODE_REQ. Do not associate parser VA `0x1408648a0` with Season Pass, or sender helper VA `0x1406f0990` with Collection Helper; both associations were based on the wrong CSV.
- Event Foundation blockers: Avatar Item One receive-side parser still not fully decoded; Season Pass candidate parser/callback field mapping open; Daily Event Mission Status raw1123/ACK756 serializer remains provisional; Collection Helper raw615 is not dispatched and ACK312 schema unresolved; standard Collection Mission not proven equivalent; EventChannel schedule/point/period/Team Lucky Bag/reward/upgrade request activation paths remain untraced. No Release build, runtime, packet capture, or Live Client verification.
- Next: map opcode260 parser to callback; trace selected category UI classes 20011/20016/20009 to senders and receive parsers; validate Daily Event Status and Collection Helper response schemas before implementation.

## R188607 opcode-source correction — 2026-12-16

- Correct paired artifacts: `trgame_unpacked(1).exe` and `trgame_unpacked_opcode(2).csv`, both uploaded Dec 12. Exclude the older Nov 8 `trgame_unpacked_opcode(1).csv` from R188607 conclusions.
- Correct Event raw opcodes: Season Pass UserInfo 1199/1330 (ACK b4 b4); Collection Helper 615/312 (ACK b4), failed ACK2051; Daily Event Status1123/756, failed1625; Schedule Reward 799/1007 and 1579/927; User Point1811/1277; Day Period Point1070/450; Event Period Point726/2036; Team Lucky Bag1227/1237; Team Lucky Bag Material1797/748; New Season Pass Reward1000/1743. Full payload layouts remain open.
- Withdraw previous false links: parser VA `0x1408648a0` checks 260=PIERO_LEADER_ADVERTISE_ACK, not Season Pass; sender VA `0x1406f0990` writes room commands 824/1485, not Collection Helper. Season Pass raw1330 and Collection Helper raw312 receive parsers remain unidentified.
## Season Pass outbound packet evidence — 2026-12-16

- Client R188607 VA `0x14075a410` constructs raw1199 NEW_SEASON_PASS_USER_INFO_REQ: UInt16 opcode 1199, zero application payload; packet send path `0x1406e8f90`. EventChannelRenewal init caller `0x1401f3813`.
- Client R188607 VA `0x14075a4a0` constructs raw1000 NEW_SEASON_PASS_REWARD_REQ: UInt16 opcode 1000 plus 7-byte app body: Int32 caller EDX, UInt8 constant 3, UInt8 caller R9B, UInt8 constant 0. Field semantics are not yet known. UI callers include `0x1401e810c` and `0x14021cd3f`.
- Raw1000 ACK is raw1743 with manifest fixed annotation `b4`; its receive parser and returned Int32 semantics remain unknown. Raw1330 Season Pass UserInfo ACK receive parser/callback mapping remains unknown.
- Supplied 20-second loopback pcapng contains no decodable Event protocol payload and cannot be used to validate these packet shapes.
- No production changes, build, or Live Client test. Next: trace raw1000 caller UI state and raw1330/raw1743 receive parsers.

## Season Pass UI caller and ACK binding correction — 2026-12-16

- Raw1000 New Season Pass Reward is emitted from GUI control name GetBtn in at least two UI handlers: 0x1401e810c reads Int32 [RBX+0xA8C] + UInt8 [RBX+0xA44]; 0x14021cd3f reads Int32 [R15+0x2BC] + UInt8 [R15+0x2C4]. Both call builder 0x14075a4a0. Field semantics remain unknown.
- Correction: VA 0x14163e470 is a UI callback-binding/registration routine referencing CTRNetEventHandler::OnRecvNewSeasonPassUserInfoAck and processing 48-byte UI records; it is not the raw1330 receive parser. Adjacent 0x14163e680 references CTRNetEventHandler::OnRecvNewSeasonPassUserRewardAck and processes 0x20-byte UI records. Neither proves the raw receive parser or dispatch path.
- Raw1330 receive parser and wire-to-UI-callback mapping remain unknown. Raw1743 receive parser and returned Int32 semantics remain unknown. Do not rely on the earlier tentative callback classification.
- No production changes/build/live test. Next: locate concrete CTRNetEventHandler bodies and receive dispatcher; resolve GetBtn model field meanings; continue raw615/raw312 independently.


## Second Season Pass GetBtn model cross-reference — 2026-12-16

- In the second raw1000 caller's UI path, VA 0x14021dc40 scans 0x30-byte records and compares each record's leading Int32 with [R15+0x2BC]. This confirms that field acts as a lookup key in that model path, but its domain is unknown. [R15+0x2C4] is passed through a helper and serialized as the variable UInt8; semantics remain unknown.
- Do not label the raw1000 fields as reward ID/category until the resource/model mapping is proven. First caller offsets [RBX+0xA8C]/[RBX+0xA44] remain unmapped.


## Lobby Event continuity checkpoint — 2026-12-16 (GetBtn model-key trace)

- Correct R188607 Client/CSV pair remains `trgame_unpacked(1).exe` + `trgame_unpacked_opcode(2).csv`; binary SHA-256 `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`.
- Raw1000 New Season Pass Reward request is emitted from two local GUI `GetBtn` branches. First caller VA `0x1401e7d60`: Int32 `[RBX+0xA8C]`, UInt8 `[RBX+0xA44]`, call `0x1401e810c`. Second caller in VA `0x14021c9e0` region: Int32 `[R15+0x2BC]`, UInt8 `[R15+0x2C4]`, call `0x14021cd3f`.
- Second caller's Int32 is cross-referenced to a 48-byte record vector: VA `0x14021dc40` scans object range `[R15-0x28, R15-0x20)` by `0x30`-byte stride and compares record DWORD[0] to `[R15+0x2BC]`. This confirms lookup-key use only; key domain and UInt8 semantics remain unknown.
- Do not label local GUI control names or category Class IDs as wire opcodes. Do not treat callback-binding routines as network ACK parsers.
- Next: identify the 48-byte model/resource, then trace raw ACK1330 and ACK1743 receive dispatch/parsers; continue raw615/raw312 separately. No production implementation or DB changes from this pass.


## Lobby Event correction — raw1000 GetBtn field source (2026-12-16)

- Correction to the preceding GetBtn checkpoint: in the second caller's exact six-character GetBtn branch, `UInt8 [R15+0x2C4]` is loaded directly into `R9B` at `0x14021cd2d` and `Int32 [R15+0x2BC]` directly into `EDX` at `0x14021cd35`, followed by raw1000 builder call at `0x14021cd3f`. Neither variable is helper-transformed in this branch.
- Calls to helper `0x140216a20` belong to distinct preceding ten-character/nine-character UI-control branches, not GetBtn. Do not conflate those branches.
- Both field semantics remain unknown. No production implementation or DB change follows from this correction.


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


## Active Event reverse-engineering update — 2026-12-16

The R188607 Client receive dispatcher is now traced beyond callback names: CNetClientManager::dispatchPacket uses a 16-bit opcode relative jump table at VA 0x1406E5B88. Verified cases: raw 756 -> 0x1406CFC4D, 1625 -> 0x1406CFCA1, 1330 -> 0x1406E5623, 1743 -> 0x1406E563B.

- Raw 756 parser 0x140761FA0: reads 4, 4, 1, 8, 8 bytes, then a u16-length-prefixed string; dispatches through handler vtable slot 252 (0x7E0, target 0x1415EC610). Field meanings are not yet known.
- Raw 1625 parser case reads a 2-byte value through 0x1402DDEB0, sign-extends it, and dispatches through slot 253 (0x7E8, target 0x1415EC6E0). The delete-notify callback remains separate at slot 254.
- Raw 1330 parser 0x1407BDEF0: consumes two leading Int32s (the second controls a repeated structured collection), then invokes slot 1653 (0x33A8) -> CTRNetEventHandler::OnRecvNewSeasonPassUserInfoAck.
- Raw 1743 parser 0x1407BE020: reads Int32 result; nonzero routes to slot 1655 (0x33B8) -> OnRecvNewSeasonPassFailed; success reads Int32 count, 20 bytes per record, then an additional structured collection, and routes to slot 1654 (0x33B0) -> OnRecvNewSeasonPassRewardAck.
- Correction: Season Pass callback slots 1653–1655 are in the same long primary RTTI-backed CTRNetEventHandler vftable at 0x141F51F08. The previous interpretation of the region around 0x141F55100 as a separate unconnected sequence is superseded.

Treat these as Client parser evidence only. Keep field semantics unknown until supported by additional call-site/model evidence. No Server production changes, SQL changes, build, or runtime test have been made. Next: finish raw 1123 request context, then trace Schedule Reward, Event Points, and Team Lucky Bag through the same dispatch/parser path.


## Event dispatcher coverage correction — 2026-12-16

The main CNetClientManager::dispatchPacket table has a shared Unknown.protocol fallback at VA 0x1406E59D7 (format string "[%s]Unknown. protocol=%s"). In this dispatcher, typed ACK paths are confirmed for Season Pass 1330/1743 and Daily Event Mission 756/1625. Schedule Reward ACKs 1007/927, Event Point ACKs 1277/450/2036, and Team Lucky Bag ACKs 1237/748 currently resolve to the Unknown.protocol fallback. This is scoped to this dispatcher; alternate channels must be ruled out before declaring global client absence or implementing server responses.

The raw1123 request serializer has one direct caller at 0x141513D6D inside routine 0x1415136E0. That routine sends raw945 eServer_MISSION_USER_MISSION_LIST_REQ immediately before raw1123 and loads script/tblEventItemExchangeInfo.txt plus script/tblEventItemExchangeRequiredItemInfo.txt. This strongly suggests an Event Item Exchange / mission-list context, not proven ownership by the EventChannel Renewal DailyMission page. Keep semantic value 6 unknown. Collection Helper ACK 312/2051 has separate typed dispatcher cases and remains isolated.


## Daily Mission native/resource linkage — 2026-12-16

The exact R188607 Client contains EventChannelDailyMission.data (file offset 0x1CDBB48), with callback key IEventChannelRenewalDailyMission::onRecvAnniversaryReceiveRewards, UI keys such as MissionType/ActionBtn/EndDate/DetailBtn, and GUI path gui2/2022_Dimension/Lobby/2022_Dimension_Mission_ItemList.gui. RTTI/type-name records include .?AVIEventChannelRenewalDailyMission@@ and .?AVCTREventChannelRenewalDailyMissionPiece@@, plus a native CTREventChannelRenewalDailyMissionPiece::operator()(CGUIControl*) binder signature. This confirms the native Daily Mission component exists, but does not yet connect the script callback to raw ACK 756's parser/callback slot. Keep those layers distinct. The raw1123 caller still strongly suggests Event Item Exchange / mission-list context based on its adjacent raw945 send and tblEventItemExchange resources; do not collapse it into the EventChannel Daily Mission UI without a call chain.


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

## Latest Event investigation correction — 2026-12-16

- Revalidated the exact R188607 executable SHA-256 and regenerated the full .text disassembly.
- Corrected CMissionMsgDispatcher type-11 record field interpretation: stride 20 bytes; per-record tag at +0x00; tag 100 uses +0x08 as repeat count and +0x04 as paired value; tag 700 uses +0x08 as paired value; tags 200/500 use +0x08 as paired value; tag 400 uses +0x04 as paired value. The inspected parser does not visibly consume +0x0C or +0x10. Do not use the earlier generic +0x0C value claim.
- The external producer/caller for the type-11 virtual method remains unidentified. No direct EventChannel Daily Mission ↔ ACK756/1625 chain has been proven. No production server or SQL changes, build, or runtime test.


## Type-11 caller candidate — 2026-12-16

- Found indirect call site VA 0x141B98C4F in generic typed-value conversion helper 0x141B982A0. It calls virtual slot +0x60 on an object loaded through RBX, with two local 16-byte records in RDX/R8. Adjacent +0x68/+0x70 dispatch branches suggest a generic typed-record conversion layer.
- The argument shape is compatible with CMissionMsgDispatcher slot +0x60, but the dynamic vtable at this call site is not yet proven to be 0x141F65028. Treat as Strongly Supported candidate only; source vector producer, upstream context, and EventChannel relation remain Unknown.
- No production server/SQL changes, build, or runtime test.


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


## 2026-12-16 — Daily Mission request 1033 ownership correction

- The Renewal Daily Mission component's GetBtn action is now confirmed to call the shared request builder 0x14070BB30, which emits opcode 1033 followed by Int32(EDX), Int32(R9D), and UInt8(R8B). The direct callsite is 0x1401A5C09 in routine 0x1401A5A90, gated by the exact UI action string "GetBtn". Caller values originate from component offsets +0x160 and +0x164; byte is 0xFF. Their business meanings remain unknown.
- ACK771 path remains a separate evidence question. Constructor 0x1401A43E0 registers this+0x08 into manager 0x14018DF50 at +0x10, and ACK771 wrapper 0x1415DE500 dispatches through that same manager slot +0x10 at virtual +0x18. This is a strong structural match, but the dynamic interface/vptr at this+0x08 is not yet identified; do not claim the final target is 0x1401A5E60 until proven.


## 2026-12-16 — Request 1033 field-name confirmation

- Daily Mission property loader VA 0x1401A6380 maps UI/script key "ObjectNum" to component +0x160 and "ActionNum" to +0x164. Its GetBtn handler VA 0x1401A5A90 sends those values as the two Int32 fields of request 1033 via builder 0x14070BB30, followed by constant byte 0xFF. A nearby separate property "ActionItem" populates +0x168 and is not passed by this GetBtn call.
- Thus request 1033 payload for this path is confirmed as Int32 ObjectNum, Int32 ActionNum, UInt8 0xFF; the trailing byte's business meaning remains unknown.


## 2026-12-16 — ACK771 registration evidence corrected

- The Daily Mission constructor stores the ADDRESS this+0x08 in manager 0x14018DF50 field +0x10. Common base initializer 0x1419D1C50 explicitly initializes DWORD object+0x08 to zero; the derived constructor installs vptrs at +0, +0x10 and +0x18, not +0x08. ACK771 wrapper 0x1415DE500 later treats the stored address as an interface pointer (loads a qword at that address as vptr and calls slot +0x18).
- Thus the shared manager/field relationship is confirmed, but the runtime qword/vptr at object+0x08 must be populated elsewhere and remains unidentified. Withdraw the previous Strongly Supported ACK771 -> Daily Mission callback assessment: direct recipient identity is **Unknown / not proven** until that field write and vptr are traced. Do not infer that manager+0x10 stores the +0x18 interface subobject; it stores the address of the +0x08 field.
- This does not change the independently confirmed Daily Mission GetBtn -> request 1033 path: Int32 ObjectNum, Int32 ActionNum, UInt8 0xFF.


## 2026-12-16 — Base initializer +0x08 field interpretation refined

- Initializer 0x1419D1C50 does not leave object+0x08 at zero: after an initial zero store, it computes/loads a 32-bit registry value and writes it back at 0x1419D1CD0. It then calls 0x1419D2370 with the key address and object pointer; that helper indexes a registry array by the value masked to 15 bits and stores the object pointer in that array.
- Therefore +0x08 is a 32-bit registry/index key in this initializer path, not a proven vptr. Daily Mission constructor 0x1401A43E0 stores address this+0x08 in manager 0x14018DF50 field +0x10, while ACK771 wrapper later appears to treat that address as an interface object/vptr. These observations are not reconciled; a distinct construction path, overlay/subobject, or later overwrite remains possible. ACK771 recipient identity stays Unknown / not proven.
- This supersedes the earlier statement that +0x08 remains zero after base initialization.

## 2026-12-16 — ACK771 field trace: constructor-path separation and Point Gathering distinction

- Refined the +0x08 investigation: the write at 0x1419D1CD0 belongs to common initializer 0x1419D1C50, which is directly called by Daily Mission constructor path 0x1401A41B0. That constructor path is itself directly called at 0x14015302E.
- The manager registration store (manager 0x14018DF50 +0x10 = address this+0x08) occurs in a separate constructor-like routine 0x1401A43E0. This routine installs the same three Daily Mission vtable address points but does not directly call 0x1419D1C50. Its only known code reference is adjustment thunk 0x1401A7D90 (subtracts 0x10 then jumps to 0x1401A43E0).
- Therefore the previous comparison treated the +0x08 field written by 0x1419D1C50 as though it were necessarily the same instance/initialization path used by 0x1401A43E0. That identity is not proven. The apparent key-vs-vptr mismatch is unresolved, but the direct evidence does not justify saying the manager field is necessarily the initialized 32-bit key. Preserve separate constructor paths until the object lifecycle/owner relationship is established.
- ACK771 wrapper still demonstrably loads manager+0x10, dereferences the pointed-to address as an interface-like object, and calls virtual slot +0x18. The runtime value at the target and final recipient class remain Unknown / not proven. Do not claim ACK771 reaches Daily Mission method 0x1401A5E60 yet.
- Additional Event-point distinction: native routine 0x141639D40 contains a diagnostic call using the string OnRecv_POINT_GATHERING_ADD_POINT_BY_POTION_ACK(%d) at VA 0x141CE3530. This is Point Gathering / potion-related naming, not the EventChannel Renewal eServer_EVENT_CHANNEL_GET_USER_POINT_ACK (1277) or other EventChannel point opcodes. It is evidence that another point-related callback family exists and must not be conflated with EventChannel user points. No direct ACK1277 linkage was established by this routine.

## 2026-12-16 — Clarification: 0x1401A43E0 is a vtable method, not a proven constructor

- The data at vftable address point 0x141CDC9A0 begins with function pointer 0x1401A43E0. Thus 0x1401A43E0 is the primary-interface vtable slot-0 method for this Daily Mission component, not safely described as a constructor. Secondary address point 0x141CDC938 begins with adjustment thunk 0x1401A7D8C (subtracts 0x10 and jumps to 0x1401A43E0); 0x141CDC8E0 contains callback methods including 0x1401A5E60 at slot +0x18.
- This method installs/reinstalls the component's vptr address points and stores address this+0x08 in manager 0x14018DF50 +0x10. It does not directly call common initializer 0x1419D1C50.
- Common initializer 0x1419D1C50 is called by constructor 0x1401A41B0 and writes a 32-bit registry/index key at object+0x08. Both routines are part of the same RTTI/vtable-backed Daily Mission component, but the exact object lifecycle and any later overwrite/overlay of +0x08 are still unresolved. Do not label the manager target as either the key or the Daily Mission interface without proving the runtime qword.
- ACK771 wrapper 0x1415DE500 dereferences manager+0x10 and calls virtual slot +0x18 on the resulting target. The Daily Mission interface vtable has 0x1401A5E60 at slot +0x18, but static evidence does not yet prove that the runtime target is this interface address point. ACK771 -> 0x1401A5E60 remains Unknown / not proven.

## 2026-12-16 — Wider request-side and native-ownership scan for Schedule Reward / Event Points / Team Lucky Bag

- Re-opened exact R188607 client binary and opcode CSV. Relevant CSV entries confirm names/IDs only:
  * Schedule Reward: GET_USER_INFO_REQ 799 / ACK 1007; RECEIVE_REWARD_REQ 1579 / ACK 927.
  * EventChannel points: GET_USER_POINT_REQ 1811 / ACK 1277; USE_DAY_PERIOD_POINT_REQ 1070 / ACK 450; USE_EVENT_PERIOD_POINT_REQ 726 / ACK 2036.
  * Team Lucky Bag: GET_TEAM_LUCKYBAG_REQ 1227 / ACK 1237; GET_TEAM_LUCKYBAG_MATERIAL_REQ 1797 / ACK 748.
- Native string/RTTI scan around EventChannel Renewal resources finds the Daily Mission resource/callback and Season Pass resource/callbacks, but no dedicated EventChannel Schedule Reward, EventChannel Team Lucky Bag, or EventChannel User Point class/resource/callback symbol. Generic Lucky Bag UI RTTI (CTRLuckyBagDialog etc.) belongs to another generic UI family; do not assign it to EventChannel Team Lucky Bag.
- Main EventChannel Renewal UI resource has EventPointImg/EventPointTooltip-style keys elsewhere in client resource data, but the exact resource ownership is not established as EventChannel User Point opcode ownership. No direct request-builder or ACK callback chain for ACK1277/450/2036 was established from those labels.
- Literal-immediate scan of .text for request IDs did not identify an unambiguous packet serializer for 799, 1579, 1811, 1227 or 1797. Some occurrences of 1227/1797/726 are arguments or keys to generic hash/map lookup helpers (e.g. 0x1419D3A10 is a generic unordered-map lookup helper), not proof of packet send. Some 1070/726 occurrences are internal protocol/event comparisons and must not be labeled as outbound packet builders without a send-path chain.
- ACK1007/927, ACK1277/450/2036 and ACK1237/748 remain Unknown.protocol fallback in the inspected main CNetClientManager dispatcher. The additional scan did not find a direct alternate receive parser/handler registration for these IDs. This remains a scoped negative result, not proof of global absence; any separate bridge/observer channel still needs concrete evidence.
- Practical conclusion: these three families currently have no proven native ownership path in R188607. They must not be implemented by borrowing generic Lucky Bag, Point Gathering, Stock Exchange, or Daily Mission callbacks. Next useful evidence would be captured live traffic plus a traced alternate dispatch/registration chain, or a source-side protocol declaration that maps these IDs to a concrete manager.


## 2026-12-16 — Alternate transport boundary: FORWARDTO is a separate room-forwarding protocol

- Re-opened the exact R188607 executable and inspected the embedded protobuf schema descriptors around file offsets 0x1CB2BD2 (ForwardToMessageData.proto) and 0x1CB3502 (ForwardToMessageCmd.proto).
- The FORWARDTO command enum is its own small command namespace: NONE, EXCHANGE_KEY_1/2/3, HEARTBEAT_1/2/3, ECHO, ECHO_ACK, REGIST, REGIST_ACK, BROADCAST, BROADCAST_NOTIFY, BROADCAST_OTHER, BROADCAST_CHAT, BROADCAST_CHAT_NOTIFY and BROADCAST_CHAT_OTHER. These are not the eServer application opcode IDs (e.g. 799/927/1007/1227/1237/1277/2036).
- The embedded FORWARDTO data schema exposes connection/session messages. REGIST carries servernum, roomkind, roomhandle, gameindex and userhandle. BROADCAST/BROADCAST_NOTIFY/BROADCAST_OTHER carry a generic data field; chat variants carry game-index/team-chat/data fields. This aligns with the separately named ClientForwardToManager and FORWARDTO::ClientTcpSession components, including ClientForwardToManager::Start(..., eRoomKind, ..., gameindex, ...).
- The native registration path is separate from CNetClientManager::dispatchPacket: FORWARDTO::TcpSession::onRegisterHandlers and ClientTcpSession::onRegisterHandlers_SocketThread / _MainThread register handlers against FORWARDTO::CMD::ECMD and EDISPATCH, not against the eServer opcode table. The PacketHandler registration switch is bounded to the FORWARDTO command enum range (0..0x12).
- Conclusion: this is a room/session forwarding transport and is not an alternate typed dispatcher for EventChannel ACKs 1007/927, 1277/450/2036 or 1237/748. No FORWARDTO command or schema field names any of those EventChannel operations.
- Important limit: BROADCAST's payload is opaque generic bytes. Static evidence does not prove that no arbitrary game-specific bytes could ever traverse it; it only establishes that FORWARDTO itself does not provide a typed EventChannel opcode route. Do not claim global impossibility based on this scan.
- No new EventChannel packet serializer, ACK parser, callback registration or DB route was found through this transport. The previously scoped Unknown.protocol findings for the main CNetClientManager dispatcher remain unchanged.
- No production handler, opcode mapping, SQL/schema/migration, runtime configuration or DB was changed. No build, runtime test or live-client test was performed.


## 2026-12-16 — Confirmed Daily Mission GetBtn request 1033 vs legacy Anniversary server mismatch

- Traced the R188607 EventChannel Renewal Daily Mission GetBtn call at VA 0x1401A5C09 to builder 0x14070BB30. It sends Int32 ObjectNum, Int32 ActionNum, UInt8 0xFF (9-byte application body); ObjectNum and ActionNum are loaded from those exact UI property names into component fields +0x160/+0x164. ActionItem is a separate field and is not sent by this call.
- Current R188607 RX mapping entry is raw1033 -> logical1462 (eServer_ANNIVERSARY_RECEIVE_REWARD_REQ). ClientConnection routes logical1462 to Anniversary.Handle_ReceiveReward.
- The current legacy handler reads only Int32 + UInt8, then calls usp_anniversaryReceiveReward(userNum,num,grade). For the observed R188607 body, it reads ObjectNum and the low byte of ActionNum as grade, leaving the remaining three ActionNum bytes and trailing 0xFF unparsed. This is a confirmed parser mismatch.
- On success the existing Anniversary_ReceiveReward_ACK writes logical eServer_ANNIVERSARY_GET_REWARD_GRADE_LIST_ACK=1027, whose R188607 TX mapping is raw399. The Client manifest separately names raw771 eServer_ANNIVERSARY_RECEIVE_REWARD_ACK. AgentServer Opcodes.cs has no matching RECEIVE_REWARD_ACK enum/serializer; the existing success response is not ACK771.
- Client ACK771 has a typed main dispatcher case and parser 0x14078BB10 with a zero branch containing repeated 20-byte records, then wrapper 0x1415DE500. Daily Mission callback 0x1401A5E60 also consumes 20-byte records and has the name IEventChannelRenewalDailyMission::onRecvAnniversaryReceiveRewards, but the runtime observer recipient for wrapper 0x1415DE500 remains unresolved. Do not call ACK771 -> Daily Mission callback Confirmed yet.
- Keep generic UserPoint raw1127/ACK364, Stock Exchange outer2168 nested20/21, and Season Channel schedule raw2116/ACK2125 separate from EventChannel UserPoint 1811/1277 and Schedule Reward 799/1579.
- Existing collisions: raw799 identity reaches legacy GET_AVATAR_ITEM_LIST_REQ; raw1811 identity reaches legacy CHANNEL_INFO_REQ; raw1227 collides with TALESKNIGHT_ADVENTURE_RESULT_ACK. Preserve old logical mappings and do not implement from opcode names alone.
- No production code, mapping, SQL, schema, runtime config or DB changed. No build/live-client test. Full evidence and next gates are in reports/R188607/R188607_AnniversaryReceiveReward_1033_Server_Collision_Audit.md.


## 2026-12-16 — ACK771 dynamic observer registry narrowed, not resolved

- ACK771 wrapper 0x1415DE500 calls manager accessor 0x14018DF50, reads manager+0x10 and invokes virtual slot +0x18.
- Daily Mission construction path 0x1401A4631 stores this+0x08 into the same manager+0x10 slot; cleanup 0x1401A49A7 clears it. Its interface address point 0x141CDC8E0 slot+0x18 is callback 0x1401A5E60.
- A separate CProcessBottomInterface-backed path around 0x14018F038 stores rdi+0x20 into the same manager+0x10 slot. RTTI/vtable address point 0x141CDBF10 has slot+0x18 -> 0x14018F4F0.
- Therefore the wrapper target is a dynamic interface pointer; static registration proves Daily Mission is a candidate but does not prove it is active when ACK771 arrives. Preserve Unknown status for the final ACK771 -> Daily Mission link pending runtime/lifetime proof.

## 2026-12-16 — Legacy Anniversary Server contract separation follow-up

A source-level inspection of the current AgentServer branch clarifies the two distinct legacy Anniversary request paths:

- AgentServer/AgentServer.Packet/Anniversary.cs::Handle_ObjectAction reads three Int32 values: objectNum, actionNum, and count. It checks AnniversaryHolder.EventInfo for an AnniversaryNum entry containing the requested ActionNum, then calls usp_anniversaryAction(userNum, lucky, anniversaryNum, objectNum, actionNum, count). On positive result it sends ANNIVERSARY_ADD_OBJECT_VALUE_ACK, INTEGRATED_REWARD_GIVE_REWARD_ACK, and optionally ANNIVERSARY_OBJECT_ACTION_ACK.
- AnniversaryHolder.LoadAnniversaryInfo loads action metadata from EssenAnniversaryAction(fdActionNum, fdActionType, fdActionValue) and event relationships from EssenAnniversaryEvent(fdAnniversaryNum, fdObjectNum, fdActionNum, fdConditionNum, fdReactionNum).
- The distinct Handle_ReceiveReward path reads Int32 + UInt8 and calls usp_anniversaryReceiveReward(userNum, anniversaryNum, grade). It emits Anniversary_ReceiveReward_ACK, whose serializer actually writes logical eServer_ANNIVERSARY_GET_REWARD_GRADE_LIST_ACK (1027), not the R188607 raw ACK771 name.
- ClientConnection.HandleReceived dispatches logical eServer_ANNIVERSARY_OBJECT_ACTION_REQ to Handle_ObjectAction, while logical eServer_ANNIVERSARY_RECEIVE_REWARD_REQ (1462, reached by raw1033 mapping) dispatches to Handle_ReceiveReward. Thus the existing 12-byte ObjectAction parser is not the handler currently reached by R188607 raw1033.

Evidence boundary:
- Confirmed from checked-in C# source: old ObjectAction request width, metadata tables/columns, stored-procedure parameter names, and ACK fan-out.
- Confirmed from checked-in C# source: ReceiveReward is a separate Int32+UInt8 route and separate stored procedure.
- Unknown: actual SQL procedure definitions, transaction/locking/idempotency, table DDL/foreign keys, and reward inventory side effects. The repository tree scan did not find SQL source files or schema scripts for these Anniversary procedures/tables.
- Do not repurpose Handle_ObjectAction for raw1033 solely because its request uses ObjectNum/ActionNum-like fields. Its third Int32 count and its distinct event/action metadata + multi-ACK contract differ from the R188607 Client's observed 9-byte GetBtn request.

No production code, mapping, SQL, runtime config, or DB was changed. No build or live-client test was run.

## 2026-12-16 — R188607 Anniversary TX ACK collision confirmed from generated profile table

A further cross-check of the exact generated R188607 mapping table establishes a concrete egress mismatch, not merely a source enum-name discrepancy:

- Client manifest CSV identifies raw wire 771 as eServer_ANNIVERSARY_RECEIVE_REWARD_ACK.
- Server legacy ReceiveReward ACK serializer writes logical opcode 1027, eServer_ANNIVERSARY_GET_REWARD_GRADE_LIST_ACK.
- R188607OpcodeTable currently contains the broad name-matched pair raw399 -> logical1027 (entry eServer_ANNIVERSARY_GET_REWARD_GRADE_LIST_ACK, raw399, logical1027). It contains no Anniversary ACK entry mapping logical1027 to raw771.
- R188607OpcodeTable.ApprovedTxEntries is empty. The generated broad table is separate and its matching entry resolves logical1027 to raw399. The normal SendAsync(NetPacket) path applies the selected TX resolver exactly once before framing/encryption.
- Therefore, when broad mappings are enabled, the existing ReceiveReward serializer's logical1027 is translated to raw399, not the R188607 Client's named raw771 ACK. With conservative approved mappings, no TX mapping is applied and the logical opcode remains 1027. Neither current path produces raw771 for this ACK.
- This is consistent with the previously established RX mismatch: raw1033 is mapped to logical1462 and reaches the legacy ReceiveReward handler, but its response path does not match the R188607 client ACK identity.

Do not simply add logical1027 -> raw771 to the shared manifest yet. ACK771 is a typed client receive case with a parser and observer fan-out already studied, but its exact payload/field semantics and dynamic subscriber are not fully established; the legacy ACK payload (status byte, object number, grade byte, reward item number) must be compared against the parser's actual expected wire structure before any mapping or serializer is approved.

The R188607 opcode table's broad name-intersection is not authoritative protocol equivalence: same/related names do not prove same payload contract. No mapping or production code was changed.



## 2026-12-16 — ACK771 zero-status payload width mismatch

- Client parser 0x14078BB10 zero-status branch reads UInt8 status, DWORD, DWORD, UInt8, DWORD count, count repeated DWORD values, and one trailing DWORD. Each repeated DWORD is normalized into a 20-byte in-memory record. For count=0, minimum consumed body is 18 bytes including status.
- Nonzero status bypasses the success payload reads and dispatches an empty record range with status.
- Legacy Server Anniversary_ReceiveReward_ACK emits 10 bytes total (status + Int32 + UInt8 + Int32), so it cannot satisfy ACK771's zero-status parse structure. This is a confirmed payload mismatch in addition to logical1027 -> raw399 vs required Client raw771.
- Parser field semantics and ACK771 wrapper runtime observer remain unknown. No production changes/build/live test.

## 2026-12-16 — Season Pass UserInfo aligned; reward claim not routed

- R188607 raw1199 -> logical1805 reaches CompetitionEventHandle.Handle_NewSeasonPassUserInfo; its ACK logical1723 -> raw1330. Server UserInfo serializer row layout (DWORD,DWORD,byte,byte,QWORD,QWORD,nested-count DWORD) matches Client parser 0x1407BDEF0 / helper 0x1407C7F00 read widths and order, with nested-count=0. The helper treats both bytes as booleans (==1); DB value domain and live acceptance remain unverified.
- Season Pass reward request raw1000 Client body is 7 bytes (Int32, byte3, caller byte, byte0). No matching Server request enum/handler/mapping exists; raw1000 remains logical1000, the legacy ARCHIVE_ARTIFACT_EXCHANGE_ACK ID, with no inbound switch case. Client ACK1743 expects DWORD result; success then count + 20-byte repeated records + structured block; Server has no matching ACK enum/serializer/TX route.
- Keep this separate from CompetitionEvent PointReward raw1898/logical1804 and ACK logical1253/raw377. No production changes/build/live test.

## 2026-12-16 — Daily Event Mission Status 1123 is distinct from EventChannel Renewal Daily Mission

- R188607 raw1123 -> logical205 -> UnknownHandle.Handle_FF5602. Client request body is Int32 constant6; Server echoes group and sends logical ACK1395 -> raw756 with 27-byte body: group DWORD + 23 zero bytes.
- Client ACK756 parser reads DWORD, DWORD, byte, QWORD, QWORD, length-prefixed string; the 27-byte Server body fits with an empty string. ACK756 wrapper's value6 branch reaches RTTI-backed CTRUserBookMissionBaseDlg / helper 0x1413CC990.
- This is a User Book Mission status path, not EventChannel Renewal Daily Mission raw1033/ACK771 callback 0x1401A5E60. Server body shape is aligned but actual status content remains zero/empty. ACK1625 failure semantics and Server failure serializer remain unverified. No production changes/build/live test.

## 2026-12-16 — Legacy SQL reference findings and limits

- Read-only source: Vaelith7K/TRTH_SERVER_2021/main/database/tr_game_db.sql, Navicat dump MySQL 10.4.24 dated 2022-03-07. Historical reference only, not the current R188607 DB schema.
- Legacy Anniversary DDL includes EssenAnniversaryAction/Event/Reaction/Reward, GameDataAnniversary, UserAnniversaryInfo and UserAnniversaryReceivedReward. UserAnniversaryReceivedReward has composite PK (fdUserNum,fdAnniversaryNum,fdGrade).
- Legacy usp_anniversaryReceiveReward checks threshold and existing claim, inserts the claim, calls usp_giveItemByDescNum, then returns rewardItemNum. It has no explicit transaction around claim+grant and does not check @ret; old C# treats a returned rewardItemNum as success. Do not copy it unchanged. Old ReceiveReward parser is Int32+UInt8 (5 bytes), while R188607 raw1033 sends Int32+Int32+UInt8 (9 bytes); old ObjectAction reads 12 bytes.
- Legacy SQL has only older Competition Event Season Pass support (fdReceivedSeasonPassRewardLevel / usp_competitionEvent_pointReward); no modern EssenNewSeasonPass, UserNewSeasonPassPoint, or UserNewSeasonPassReward definitions. The current NewSeasonPass query requires an actual R188607 DB schema export.
- No legacy source/SQL copied or changed; no active production changes/build/live test.


## Current investigation focus — Type155 (2026-12-16)

- The active continuing workstream is Helper Mission Type155 / Emblem condition evaluation. Keep the Type155 trace in `reports/R188607/R188607_Type155_Recursive_Condition_Predicate_Trace.md` and the resource crosswalk in `reports/R188607/R188607_Type155_Collective_Condition_Resource_Crosswalk.md`.
- New read-only resource evidence: `EssenCollectiveRequiredCondition` has 11 entries, all condition type 1 / values 1–11; `ScriptCollectiveAttrConditionDesc` supplies matching labels; `EssenCollectiveAttr` has 33 rows referencing required-condition IDs 1–11. This is a strong candidate crosswalk for predicate child WORD type + DWORD key, but the ItemEX +0xB0 constructor/loader linkage remains unproven.
- A key intersection scan found 305 ItemEX `fdNum` values matching EmblemInfo `fdHiddenRank` keys (1,419 distinct EmblemInfo keys). This is metadata linkage only, not user ownership or a progress count.
- Next decisive gate: trace ItemEX linked-object construction and +0xB0 condition pointer; trace collective-resource loader ownership; trace +0xE78/+0xE88 fallback map population. Do not implement Type155 as an owned-Emblem count until the account-state owner and durable Server/DB write path are proven.
- Preserve the earlier finding that the current repository's Emblem SQL definitions are unavailable; do not invent schema/procedure behavior from names alone.


## Type155 Server integration boundary — 2026-12-16

- Current R188607 Emblem list/event requests are still placeholder routes: raw 48 → logical 110 reaches `UnknownHandle.Handle_FF6802` / fixed `UnknownPacket13`; raw 146 → logical 1615 reaches `Handle_FF6602` / zero `UnknownPacket12`. Neither handler queries per-user Emblem ownership. Emblem acquisition raw1366 → logical995 reaches `Mission.Handle_AcquireEmblem`, which calls `usp_emblem_AcquireEmblem(userNum, emblemNum, rankResult=true)`; the SQL body is not present.
- Generic `Mission.Handle_UpdateMission` accepts kind, mission number, condition/value pairs and validates condition membership. For kind 15, `MissionHolder.UpdateByCondition` persists supplied achieved points except for the existing Type154 authoritative Individual Game Record recomputation. No Type155-specific recomputation exists in the inspected source. This is conditional: mission 23769 / condition 62333 has not yet been proven to be loaded as kind 15 into the user's active mission collection.
- Do not treat the legacy Emblem acquisition procedure or fixed Emblem list ACK as proof of Type155 ownership/progress. Obtain the active R188607 SQL definitions/schema and prove mission-kind registration plus Client account-state ownership before designing a Type155 server-side progress source.
- Detailed evidence: `reports/R188607/R188607_Type155_Server_Emblem_Progress_Boundary.md`.


## Type155 continuation checkpoint — 2026-12-16

- Latest focused evidence: `reports/R188607/R188607_Type155_StateContext_ConditionType_Trace.md`.
- Client condition evaluator uses a process-global condition-state context at VA `0x142B43090`, initialized through a thread-local guard. Context contains per-type 0x30-byte slots and fallback keyed trees at `+0xE78)/`+0xE88); this does not establish per-user ownership or persistence.
- Condition type 1 selects slot `+0x30`; condition key is looked up in its map. The positive-count branch tests record DWORD `+0x1A), with type-3 descriptor unwrap through `+0xB0). Resource `EssenCollectiveRequiredCondition` type/value fields are a strongly supported but not yet proven source for descriptor offsets `+0)/`+0x1C).
- Keep Type155 blocked from production implementation. Do not infer that the global cache represents owned Emblems/titles. Do not add a Server SQL read model until the Client state owner and successful Server acquisition persistence boundary are proven.
- Immediate next research batch: identify the type-3 `+0xB0` descriptor constructor and ItemEX attachment path; trace population and reset of the global per-type maps across account/session transitions; crosswalk actual Type155 candidate ItemEX rows to child condition keys; then inspect active Emblem SQL definitions and C# write integration.
- No production code, opcode mapping, SQL/schema/migration, runtime configuration or DB was changed in this investigation. No Build, DB runtime, Client runtime or Live Client test was performed.



### Type155 descriptor lead qualification — 2026-12-16

- `0x140CBED00` is a confirmed lazy initializer for a parent `+0xB0) child object of size 0x188, but its two direct callers resolve the parent through the GUI resource key `guiEx\\itemimage\\etc\\Random_Item.png` and consume the child as UI/render metadata.
- Do **not** treat this as the Type155 condition descriptor constructor. It is only a structural lead; the actual Type155 descriptor constructor/attachment remains unknown.
- Updated evidence: `reports/R188607/R188607_Type155_StateContext_ConditionType_Trace.md`.



### Type155 condition graph cross-check — 2026-12-16

- New detailed evidence is in `reports/R188607/R188607_Type155_StateContext_ConditionType_Trace.md` (sections 8+).
- `0x140CB7B10` confirms the condition engine has a recursive kind-4 group-node path (`+0xD0..+0xD8) child vector) and a non-group path that resolves a resource record, follows `record+0x28), and unwraps descriptor kind 3 through `descriptor+0xB0). This confirms the Type-3 child-pointer consumer, not its constructor/loader.
- `0x141288820` has exactly two direct CALL sites found in the image (`0x1413ADD43`, `0x1415DC494`). Both consume descriptor type/key fields and mutate the Client condition-state record count at `+0x1A) under descriptor flags. This is Client in-memory mutation evidence only, not server persistence evidence.
- `0x140CB85B0` is a generic condition leaf wrapper around `0x1412889F0` and reads state-record byte `+0x23); Type155-only usage is not proven.
- Do not implement Type155 based on these caches alone. The actual descriptor loader, map population/reset, Type155 resource-to-caller path and Server acquisition write boundary remain unresolved.



### Type155 condition-state map writer checkpoint — 2026-12-16

- Detailed evidence: `reports/R188607/R188607_Type155_StateContext_ConditionType_Trace.md` (section 9).
- `0x141288DA0` resets an individual condition-type slot map and its present flag; types 201–222 normalize to indices 55–76.
- `0x141287BB0` rebuilds a slot map from externally supplied 0x24-byte records, using a DWORD key at record `+0x06), and reconciles existing positive-count entries against new keys.
- `0x141602530` is a function-pointer target at VA `0x141F52A00`; it accepts condition type in DX and a source-record pointer in R8, resets and rebuilds the selected slot, then marks it present. It has no direct CALL xref; upstream indirect dispatch and source-vector provider are unknown.
- This proves a Client-side state-map writer/rebuilder, not that the map represents owned Emblems or is authoritative server state. Do not implement Type155 persistence from it alone.
- Next: trace the vtable owner/registration and source vector provider; map its 0x24-byte records to the server response; trace reset/rebuild timing across login and account transitions.



### Type155 decrement caller context refinement — 2026-12-16

- Section 10 of `reports/R188607/R188607_Type155_StateContext_ConditionType_Trace.md` expands the second direct caller of `0x141288820`: routine `0x1415DBF10` builds a three-WORD lookup key, resolves a resource record via `0x140CE57E0`, follows `record+0x28`, unwraps Type-3 descriptor `+0xB0`, then passes descriptor WORD `+0` and DWORD `+0x1C` to the shared Client state mutation helper.
- This is still generic Client condition-state mutation evidence. It does not prove Type155/Emblem caller identity, the key's semantic fields, packet origin, or Server persistence. Keep implementation blocked until those links and the active SQL write boundary are proven.
- No production code, opcode mapping, SQL/schema/migration, runtime configuration or DB changed. No Build or runtime test.


### Type155 caller lookup interpretation correction — 2026-12-16

- Section 11 of `reports/R188607/R188607_Type155_StateContext_ConditionType_Trace.md` corrects a potential conflation in section 10: the initial `DX/R8W/R9W` tuple at `0x1415DBF10` is only used for preliminary resource lookups. The descriptor passed to `0x141288820` is obtained later from a separate ordered-tree lookup keyed by DWORD `[rbp+0x40]` (fifth stack argument), then node `+0x28`.
- Do not attribute the decrement descriptor to the initial three-WORD tuple. The fifth argument, second tree owner and Type155/Emblem relationship are unresolved. No production code/SQL/mapping/config changed; no Build/runtime test.


### Type155 state writer pointer-table ownership qualification — 2026-12-16

- Section 12 of `reports/R188607/R188607_Type155_StateContext_ConditionType_Trace.md` qualifies the earlier vtable hypothesis: `0x141602530` is confirmed as an entry in a contiguous `.rdata` code-pointer array at `0x141F52960` (+`0xA0`), but the preceding QWORD is executable code rather than an MSVC Complete Object Locator, and no direct array-base code reference or direct CALL was found.
- Treat it as a function-pointer-table target only. Its table owner, dispatch mechanism and C++ virtual-method status remain unknown. No production code/SQL/mapping/config changed; no Build/runtime test.


### Type155 required-condition resource registration xref — 2026-12-16

- The exact Client path `script\\ClientItemInfo\\EssenCollectiveRequiredCondition.txt` is referenced at `0x141908003` and copied into a string object through `0x140029AF0`. This is one entry in a broad static script-resource path initialization routine, not a demonstrated parser/loader.
- `PropertyCollectiveRequiredConditionLoadFailed - %s` is referenced at `0x141C15842` from an error/diagnostic path that selects a stored/default resource path. This does not prove successful parsing or descriptor construction.
- RTTI-like names for the required-condition table, collective builder and condition-check classes are present, but their constructor/dispatch ownership and link to Type-3 descriptor `+0xB0` remain unproven. Continue tracing the generic resource dispatcher and type-specific parse callback before making Type155/Emblem or Server-persistence claims. No production code/SQL/mapping/config changed; no Build/runtime test.


### Type155 generic resource registry path — 2026-12-16

- `0x1419C7E60` uses `0x140608F30` and `0x14060B450` to perform a generic path registry lookup against a tree at context `+0x1B8`, followed by path-shape checks and an indirect callback via `0x141C66318`. This is not yet a proven file parser.
- The registry lookup returns a node-associated `+0x40` field; its type and callback semantics are unresolved. The required-condition failure helper `0x141C15820` logs a selected path and cleans up object field `+0x1D8`, so it remains diagnostic/cleanup evidence only.
- Continue by resolving the registry node `+0x40` payload and indirect callback slot, then connect the successful parser to the Type-3 descriptor and State Map writer. Type155/Emblem ownership and Server persistence remain unproven. No production code/SQL/mapping/config changed; no Build/runtime test.


## Type155 resource path investigation — 2026-12-16 update

- The indirect call at Client VA `0x141C66318` is not a Type155 callback. It is an Import Address Table entry resolving to `GetFileAttributesA`; `0x1419C7E60` passes a path pointer and treats `0xFFFFFFFF` (`INVALID_FILE_ATTRIBUTES`) as failure.
- The generic path routine therefore does an in-memory path-key registry lookup followed, on the fallback branch, by an OS filesystem-attribute/existence check. Neither operation is the text parser or Type-3 descriptor constructor.
- `0x14060B450` returns the matched registry node's `+0x40` field through an output pointer; the inspected `0x1419C7E60` caller does not consume that payload on the success path. Its type and insertion/population path remain unknown.
- Continue Type155 research by tracing registry insertion and the successful `CPropertyCollectiveRequiredConditionTable` lifecycle, then connect parsed resource data to the Type-3 descriptor and 0x24-byte state-record provider. Do not infer Emblem ownership or Server persistence from path registration/existence checks.
- Evidence report: `reports/R188607/R188607_Type155_StateContext_ConditionType_Trace.md` section 15. No production source or SQL changes; no Build/runtime/Live Client test.


## Type155 registry payload follow-up — 2026-12-16

- The value at registry node `+0x40` is consumed as a numeric record index in at least two generic resource paths, not as a universal pointer.
- One consumer (`0x14060B350`) indexes a context array bounded by `+0x1A0/+0x1A8` with `0xE5`-byte records. Another (`0x141A60500`) indexes a different array in the same offset range with `0x11D`-byte records. Both validate index bounds before copying a fixed-size record into a generic resource object builder.
- The `0x14002AC30` caller's failure literal is `CTextFileToPackage - "%s"`; this is a generic text-to-package path and is not proven to be the required-condition loader.
- Do not associate either record format with `EssenCollectiveRequiredCondition.txt` or Type155 until the table owner/parser and Type-3 descriptor link are proven. Continue tracing registry insertion and the required-condition table's successful load lifecycle.
- Evidence: `reports/R188607/R188607_Type155_StateContext_ConditionType_Trace.md` section 16.


## Type155 generic resource-path insertion — 2026-12-16 update

- Identified `0x1419C7800` as a generic resource-entry registration routine called by the large static resource-path initializer. It scans the parent's entry vector (`+0xD8..+0xE0`) for a duplicate path, otherwise allocates a `0x1C8` entry, initializes the entry's nested tree sentinel at `+0x1B8`, populates its path/metadata through `0x141A5F920`, appends the entry pointer to the parent vector, and inserts the path key into a separate parent red-black tree via `0x14002A880` (comparison/search helper `0x140036910`).
- The path-keyed outer tree stores the new entry pointer at node `+0x40`. It is distinct from the per-entry nested tree at `+0x1B8`. Destructor counterpart: `0x1419C7DD0`.
- The exact `EssenCollectiveRequiredCondition.txt` string is initialized at `0x141908003` within the same broad initializer, but the observed direct `0x1419C7800` calls do not establish that this exact local string is registered by that routine. Required-condition entry ownership and successful parser remain unproven.
- Continue tracing the required-condition local descriptor into later setup/loader calls, then identify its successful parser and Type-3 descriptor construction. No production code or SQL changed; no Build/runtime/Live Client test.
- Evidence: `reports/R188607/R188607_Type155_StateContext_ConditionType_Trace.md` section 17.


### Type155 RequiredCondition path-to-loader edge — 2026-12-16

- Section 18 of reports/R188607/R188607_Type155_StateContext_ConditionType_Trace.md proves that the exact script\\ClientItemInfo\\EssenCollectiveRequiredCondition.txt string initialized at 0x141908003 is stored as the resource argument at caller [rsp+0xB0], then passed by 0x140CE5200 to 0x140CCFF80.
- 0x140CCFF80 consumes the string and runs a line/column parser with regex (.+?),(.+?),(.+?) and diagnostic/header [columnNum Max Over]; it returns a Boolean to the multi-resource dispatcher. It also contains fallback path CTRCollectionHelperMissionInfo.txt, so do not assign a unique semantic owner/schema from that fallback alone.
- 0x140CCE960 is a neighboring loader receiving a different descriptor; it is not the RequiredCondition path.
- Exact column meanings, parsed-output owner, successful table commit, CPropertyCollectiveRequiredConditionTable lifecycle, Type-3 descriptor construction and 0x24-byte State Map record provider remain unresolved. Continue by tracing 0x140CCFF80's parsed output to its owning table/context. Do not infer Emblem ownership or Server persistence. No production source or SQL changes; no Build/runtime/Live Client test.


## Type155 RequiredCondition parser output update — 2026-12-16

- Current investigation report: `reports/R188607/R188607_Type155_StateContext_ConditionType_Trace.md`, section 19.
- The exact RequiredCondition path already reaches `0x140CCFF80`. Deeper inspection now shows its row path extracts a token, converts it through unresolved IAT slot `0x141C67320`, and inserts a 0x30-byte node into a local ordered tree: DWORD key +0x1C, 64-bit floating payload +0x20, zero DWORD +0x28, links +0/+8/+0x10. The tree insertion helper is `0x14002A880`.
- Three regex captures are confirmed, but their semantic mapping to node fields is unknown. `0x14008F9B0` and `0x1400D7BB0` are generic temporary-state initializers, not proven Type155 constructors. `0x140CE5200` treats loader false as a resource-initialization failure.
- Do not claim RequiredCondition schema, CPropertyCollectiveRequiredConditionTable ownership, Type-3 descriptor creation, Emblem ownership, State Map source-record provider or Server persistence. No production source or SQL changes; no build/runtime/live-client verification.
- Next: trace the ordered tree's post-parse consumer/adoption path and resolve the IAT conversion target before attempting the Type-3/State Map linkage.


## Type155 RequiredCondition parser import resolution — 2026-12-16

- PE import-table parsing resolved IAT VA `0x141C67320` to CRT `atoi` from `api-ms-win-crt-convert-l1-1-0.dll` (hint 80). The row-tree insertion callsite `0x140CD13B1` uses its EAX result as the DWORD key stored at node `+0x1C`.
- The exact source-column meaning and other capture mappings remain unknown; do not equate this integer key with an Emblem ID or condition type without a consumer-side proof. See Type155 trace report section 20.
- No production source, opcode mapping, SQL/schema/migration, runtime configuration or DB changed. No build/runtime/live-client verification.


## Type155 caller predicate update — 2026-12-16

- Type-3 caller `0x1411EFD0B` invokes `0x140CB5A50` using object field `+0x1C` and a candidate DWORD; `0x140CB5B50` iterates candidate DWORDs and reuses that predicate. The predicate performs a TLS ordered-tree lookup and scans 8-byte pairs, returning the sign bit of the second DWORD when the first DWORD matches.
- Keep the tree sources separate: predicate lookup uses TLS context `+0x08`; exact RequiredCondition loader `0x140CCFF80` adopts to TLS `+0xD0`; another parser writes `+0xB8`, and another writes near `+0x88`. The producer of TLS+`0x08` remains unknown, so no direct RequiredCondition-to-Type3 predicate claim is allowed yet.
- See report section 21. No production or SQL changes; no build/runtime/live-client verification.


### Type155 context-root follow-up — 2026-12-16

- Report section 22 records that accessor 0x1419708C0 uses a TLS slot and returns the context base at 0x142B665B0; initializer 0x1419705A0 allocates multiple independent tree sentinels, including the root pointer at context+0x08. This confirms initialization, not entry population or semantic owner.
- Type-3 predicate lookup uses context+0x08. The adjacent updater 0x14195B18F -> 0x141972BD0 operates on context+0x28 and context+0x38 instead. Keep these separate from parser outputs at +0x88, +0xB8 and +0xD0.
- Other direct lookup callsites were enumerated, but no context+0x08 entry producer was proven. Continue tracing insertion/write sites and classify lookup callers before assigning resource/schema meaning. No production or SQL changes; no build/runtime/live-client verification.


### Type155 +0x08 map payload follow-up — 2026-12-16

- Report section 23: helper 0x141970A30 reads context+0x08 tree nodes, returning DWORD payload at +0x28/+0x2C/+0x30 and copying the vector at +0x38. Type-3 predicate scans pair elements from the same lookup family, but pair semantics remain unnamed.
- 0x141971600 iterates a separate context+0x28 tree and cross-reads matching keys from context+0x08 through 0x141970A30. Caller 0x140CB5F28..0x140CB5FBA updates +0x28/+0x38 first, then runs this cross-read; no +0x08 insertion is proven.
- Terminology: 0x1419708C0 is TLS-mediated and returns a static context base; current evidence does not prove a distinct per-thread allocation. Use “TLS-accessed context map,” not definitively “per-thread map.”
- Continue tracing actual +0x08 insertion sites and lookup-helper callers. No production/SQL changes or build/runtime/live-client verification.


### Type155 CharacterSlot / EmblemRank correlation — 2026-12-16

- Report section 24 records same-function flow in 0x1411E6EC0: TLS context+0x08 membership lookup via 0x1419708C0/0x141970950, then a separate tree lookup rooted at 0x14298A300; descriptor kind +0x20 == 3 unwraps +0xB0 and is passed to 0x1411E72F0 for item-info formatting.
- The enclosing CharacterSlot item-info UI construction also references literal EmblemRank at 0x141EF5338. This is Emblem-adjacent UI evidence only; it does not prove that the +0x08 map stores Emblem ranks or that all Type-3 descriptors are Emblem conditions.
- Another +0x08 lookup consumer is 0x1401149D0; teardown at 0x141C5D55E confirms the 0x50-byte sentinel root is cleared/freed. Neither establishes population.
- The owner/loader of 0x14298A300, +0x08 insertion sites, exact pair semantics and Server persistence remain open. No production/SQL changes or Build/runtime/live-client verification.


### Type155 Type-3 descriptor adoption follow-up — 2026-12-16

- Report section 25: caller 0x1400C635A searches global tree 0x14298A300 and passes matched node value +0x28 to 0x1416FA9F0. That routine stores the value at target object +0x400, searches a secondary object's tree at +0x20 using suppliedValue+0x1C, unwraps kind-3 descriptor child +0xB0 from matched node value +0x28, stores the descriptor at target +0x3F8, and continues through 0x1416FB630.
- This is a second Type-3 consumer/adoption path alongside CharacterSlot item-info formatting. It does not populate or query the TLS context+0x08 membership map through 0x140CB5A50. Keep both chains separate.
- The global registry producer/schema, secondary object tree owner, relationship to State Map writer, and TLS +0x08 insertion source remain unresolved. No production/SQL changes or Build/runtime/live-client verification.


### Type155 follow-up — global Type-3 descriptor reaches evaluator (2026-12-16)

- Report section 26: `0x14115D798` calls `0x140589830` on manager object field `+0xAD78`. That routine walks a local ordered tree, looks up each key (`+0x1C`) in global tree `0x14298A300`, unwraps kind-3 descriptor child `+0xB0`, and passes it to recursive evaluator `0x140CB7B10`.
- This proves a global-registry Type-3 descriptor can be an evaluator input. It does not prove source-table identity with Type155's 0x24-byte records, State Map writer `0x141602530`, Emblem-specific semantics, or Server persistence.
- Static direct xrefs to `0x14298A300` show many consumers but no identified direct store/insertion site; loader/population remains open.
- Report section 27: `0x141908003` initializes three resource paths in one sequence: `EssenCollectiveRequiredCondition.txt`, `EssenCollectiveAttr.txt`, and `ScriptCollectiveAttrConditionDesc.txt`. Shared initialization sequence does not prove shared parser/output tree or a link to `0x14298A300` / TLS context `+0x08`.
- No production/SQL/opcode changes; no build/runtime/Live Client verification.


### Type155 follow-up — Collective resource parser dispatch resolved (2026-12-16)

- Report section 28 maps the bulk dispatcher `0x140CE5200` to distinct parser functions: ScriptCollectiveAttrConditionDesc -> `0x140CCD270` (3-column regex); EssenCollectiveAttr -> `0x140CCDFB0` (2-column regex); EssenCollectiveRequiredCondition -> `0x140CCFF80` (3-column regex).
- The latter two 3-column parsers share the regex at `0x141CD19C8` and diagnostic/header `[columnNum Max Over]` at `0x141CD19E0`; shared parser signature does not prove identical output schema. The 2-column EssenCollectiveAttr parser is distinct.
- No direct insertion/write to global tree `0x14298A300` or TLS context `+0x08` has been established. Trace each parser independently; no production/SQL changes or build/runtime/live-client verification.


### Type155 follow-up — Collective parser output structures traced (2026-12-16)

- Report section 29 follows parser output writes, not just regexes. `0x140CCDFB0` (EssenCollectiveAttr) parses two integers; the first is split into a derived tree key (positive value / 10) and a one-based slot (absolute value % 10), the second is stored in a three-element vector payload under the loader object's +0x80 ordered map. Helpers: `0x1403CA410` (find/insert keyed node) and `0x140220060` (ensure vector size 3).
- `0x140CCD270` (ScriptCollectiveAttrConditionDesc) uses a separate loader-object +0x20 tree; its matched payload at +0x28 is advanced by +0x118 and updated through `0x140048940`. Keep this distinct from EssenCollectiveAttr's +0x80 table.
- Neither parser body proves a write to global Type-3 tree `0x14298A300`, TLS context +0x08, or the Type155 0x24-byte State Map records. Key/slot and three-column field semantics remain unnamed. No production/SQL/opcode changes; no build/runtime/packet/Live Client validation.


### Type155 follow-up — Emblem mission resource loader isolated (2026-12-16)

- Found the distinct Client resource `script/mission/EssenEmblemMissionInfo.txt` loaded by Emblem-manager routine `0x141045E60`, called from the initializer at `0x141043D0E`. The enclosing code initializes ordered-tree sentinels in manager fields +0xD0 and +0xE0 before invoking the loader; diagnostics nearby identify the owner family as `CTREmblemManager`.
- The parser validates a seven-element row-token vector (the code divides the token-range byte length by 0x18 and requires exactly 7). It converts several fields with the CRT atoi IAT. The primary key in EBX is inserted into the manager's +0xD0 tree; a 0x40-byte node stores the key at +0x20 and copies a 24-byte parsed payload at +0x28/+0x38. A second index uses the DWORD at local +0x54 as key in manager +0xE0 via `0x1403CA410`, then passes the DWORD at local +0x50 to `0x140048940` for its payload update.
- This is a separate Emblem mission-info resource path, distinct from the three `ClientItemInfo\*Collective*` parsers. It establishes two Emblem-manager-owned indexes for mission data, but not their business field names or a connection to Type155's 0x24-byte State Map records, global Type-3 tree `0x14298A300`, or TLS context +0x08. No production/SQL/opcode changes; no build/runtime/packet/Live Client validation.


### Type155 follow-up — Emblem manager indexes now connected to a condition-evaluation path (2026-12-16)

- A consumer of manager +0xE0 is identified at `0x141048740`: it searches that ordered tree by the supplied key, copies the stored DWORD vector, and iterates its IDs. For each ID it calls `0x1410477D0`, which searches the same manager's +0xD0 tree. This is a direct consumer-side link between the two indexes created by `EssenEmblemMissionInfo.txt` loader `0x141045E60`.
- The +0xD0 lookup result is inspected for the sentinel DWORD `0xFFFFFFFF` at payload +0x0C. For that record path, the consumer follows payload +0x10 to an object at +0x98 containing a DWORD vector; each nested ID is resolved through another Client manager/index path. The nested lookup chain reaches a record kind check (kind 0x0C), extracts its DWORD at +0x10, and calls `0x141047460` with the Emblem manager and that value.
- `0x141047460` searches the manager's +0x10 tree by the supplied DWORD. The matched payload at +0x28 supplies a secondary key at +0x3C; the helper obtains a secondary object through `0x140031CD0`, searches its +0x20 tree with that key, and if the matched value is a Type-3 descriptor (kind DWORD +0x20 == 3), unwraps child +0xB0 and tail-jumps to recursive evaluator `0x140CB7B10`.
- Thus there is now a concrete Client-side path from the Emblem manager's +0xE0 index through its +0xD0 mission records and a secondary lookup chain to the recursive condition evaluator. This does **not** yet prove that every +0xE0/+0xD0 row is an Emblem condition, identify the business meaning of each key, or connect these records to global Type-3 registry `0x14298A300`, TLS context +0x08, or Type155 State Map writer `0x141602530`. The descriptor comes from the separate secondary-object +0x20 tree in this path.
- Related caller `0x141041A50` obtains the Emblem manager via `0x141043A30`, tests a condition identifier at object +0xA0 with `0x141047460`, and also invokes `0x141048740` with the same identifier. This corroborates that the helpers participate in an Emblem-manager operation, not merely unrelated generic tree code.

## Emblem mission row schema refinement — 2026-12-16

- Loader 0x141045E60 requires seven row tokens and converts token indexes 3, 4, 5, and 6 through atoi. The +0xD0 record key is token 3; its payload stores token 3, token 5, token 4, token 6 at offsets +0x00, +0x04, +0x08, +0x0C respectively.
- The +0xE0 index is keyed by token 5 and appends token-3 IDs to its DWORD vector. Thus the structural relation is token-5 -> vector of token-3 IDs -> +0xD0 records.
- +0xD0 payload +0x10 is a lazily resolved runtime pointer, populated by 0x1410477D0 through 0x141722140 / 0x141726D80 when null and payload +0x00 is nonzero.
- 0x141048740 branches on payload +0x0C (token 6). 0xFFFFFFFF follows payload +0x10 to an object +0x98 DWORD vector; nested IDs resolve through a further manager/index chain, kind 0x0C records yield DWORD +0x10 which is passed to 0x141047460 and the Type-3 recursive evaluator. Value 1 adjusts a vector-count threshold; other values use a separate manager tree. 0x1410481F0 independently checks payload +0x0C and uses payload +0x04 (token 5) to query the +0xE0 index.
- Token positions 0–2 and the semantic names of all columns remain unknown. Do not invent labels or connect this table to global Type-3 registry 0x14298A300, TLS context +0x08, or Type155 State Map writer 0x141602530 without a direct edge.
## Type-3 wrapper vs recursive evaluator node kind — 2026-12-16

- Emblem helper 0x141047460 unwraps a value whose DWORD +0x20 equals 3 by following child pointer +0xB0, then tail-jumps to 0x140CB7B10. Kind 3 is therefore a wrapper/descriptor discriminator at this boundary, not proof of the unwrapped evaluator node's own type.
- 0x140CB7B10 dispatches on the unwrapped node's DWORD +0x20. Its explicit kind-4 branch iterates child pointers in [node+0xD0,node+0xD8), recursively evaluates them, and returns true when a child returns true and that child's byte +0x56 is zero; otherwise it continues and returns false if no child passes. Do not label this AND/OR or infer the byte's meaning yet.
- Other evaluator paths involve node +0x138, discriminator 0x438, secondary trees, and shared state helpers; their semantics remain unresolved. Keep descriptor kind 3, evaluator node kind 4, and external Type155 condition identifiers separate.
## State Map source record layout and Emblem boundary — 2026-12-16

- 0x141602530 receives condition type in DX and source-vector pointer in R8; it obtains shared state via 0x1412887B0, resets the selected type map via 0x141288DA0, and rebuilds through 0x141287BB0.
- Types 55–200 use shared-context base + type * 0x30. Types 201–222 use the separate base +0xA78 indexed by (type-201)*0x30 and normalize rebuild slots to type-146 (55–76). Type155 is in the direct 55–200 range.
- 0x141287BB0 copies 0x24-byte (36-byte) records, reads DWORD key at record +0x06, creates 0x30-byte RB-tree nodes with key +0x20 and copied-record index +0x28. Duplicate-key handling uses 0x141287D80/0x1412878E0 and reads record DWORD +0x1A; semantic meaning of that field remains unknown.
- 0x141602530 is pointer-array entry 20 (+0xA0) in the array at 0x141F52960. No direct CALL xref was found; exact dispatcher/owner and R8 producer remain unknown. Do not label this array a vtable without RTTI/constructor evidence.
- This is structurally separate from Emblem loader 0x141045E60: Emblem manager +0xD0 uses a 24-byte parsed payload and +0xE0 token-5 -> token-3 IDs. No conversion/owner/vector/call edge between the Emblem data and the 36-byte Type155 State Map input has been proven.
## Recursive evaluator ↔ State Map dataflow — 2026-12-16

- In the qualifying non-kind-4 leaf path of 0x140CB7B10 (node +0x138 null, node +0x4C not positive, WORD[node+0x02] != 0xC8), evaluator calls 0x1412889F0 with shared context and DWORD[node+0x1C].
- 0x1412889F0 searches secondary object +0x20 tree (via 0x140031CD0) by that key, unwraps kind-3 descriptor child +0xB0, then forwards WORD[descriptor+0x00] and DWORD[descriptor+0x1C] to 0x141288820.
- 0x141288820 uses descriptor WORD[0] as condition type and DWORD[+0x1C] as State Map record key; it selects the per-type slot and resolves the record through 0x141287860. The latter maps ordered-tree node +0x28 index back into the slot's 0x24-byte record vector, whose key is DWORD at record +0x06.
- 0x141288820 mutates record DWORD +0x1A (decrement with floor zero) and in some branches clears byte +0x22, controlled by descriptor bytes +0x55/+0x56/+0x8A. Semantics of these fields remain unnamed. 0x141288B00 reads the same record and on one branch tests whether DWORD +0x1A is positive; alternate paths consult context +0xE70/+0xE78/+0xE88.
- Emblem helper 0x141047460 resolves a Type-3 descriptor from the secondary object's +0x20 tree and enters evaluator 0x140CB7B10. Qualifying evaluator paths therefore read/mutate the same per-type State Map. For descriptor WORD[0] == 155, slot is direct base + 155*0x30 and DWORD[+0x1C] selects the record keyed by record +0x06. This is conditional routing; no specific Emblem row/action is yet proven to supply type 155.
- Upstream producer of R8 to 0x141602530 remains unresolved. It is pointer-array entry 20/+0xA0 in array 0x141F52960; no direct CALL xref found. No proof yet which resource/network input populates Type155 records or whether Emblem contributes those exact source records.
## Individual State Map record processor and shared Type-3 registry — 2026-12-16

- Pointer-array entry 22 (+0xB0 from 0x141F52960) targets 0x141602EC0. It receives a record pointer in RDX, requires DWORD[record+0x06] > 0, and searches the secondary object +0x20 tree (via 0x140031CD0) using that key. A kind-3 descriptor value is unwrapped through +0xB0.
- It reads a string-like descriptor field at +0x28 and passes it with DWORD[record+0x1A] to 0x1418D90D0 (meaning unresolved). It then reads WORD[record] as condition type, computes the same per-type slot rule, and calls 0x141287D80 to insert/copy the full 0x24-byte record into the State Map slot.
- Later paths inspect record +0x1A, byte +0x22, WORD +0x02, and may resolve a related config record via 0x140CC5800; do not assign domain names yet.
- Batch rebuild 0x141602530 is pointer-array entry 20 (+0xA0). Both it and 0x141602EC0 use shared State Map context and the same 0x24-byte record format/key +0x06. This supports a common record schema, but dispatcher/owner and R8 batch-vector producer remain unknown.
- 0x141602EC0 and Emblem helper 0x141047460 both use 0x140031CD0 and secondary object +0x20 tree with the kind-3 / child +0xB0 descriptor convention. Thus Type155-capable State Map records and Emblem conditions use the same descriptor-registry family. Still no proof a specific Emblem row/action supplies a Type155 record.
## Global Type-3 registry owner resolved — 2026-12-16

- Accessor 0x140031CD0 is a TLS-mediated lazy getter returning object base 0x14298A2E0; when needed it invokes initializer 0x140CBDAA0. This does not prove a distinct per-thread allocation.
- Initializer 0x140CBDAA0 writes vftable 0x141E80C70 at object +0 and initializes multiple RB-tree sentinels. The first root at object +0x20 is global root pointer 0x14298A300; its sentinel allocation is 0x30 bytes. Further sibling roots exist at +0x30/+0x40/+0x50 and additional offsets.
- RTTI Complete Object Locator for vftable 0x141E80C70 resolves to TypeDescriptor `CClientItemList`. Thus 0x14298A300 is CClientItemList member +0x20. It is exactly the tree queried by Emblem helper 0x141047460 and State Map helpers via 0x140031CD0; earlier notes that treated the secondary-object tree as potentially separate from global 0x14298A300 are superseded.
- CClientItemList method 0x140CC5180 searches member +0x20 and unwraps kind-3 descriptor +0xB0 before reading descriptor +0x98 bit 6. Another method path 0x140CBCE0E uses 0x140031CD0, 0x140CC5800 and evaluator 0x140CB7B10. These are consumers; the +0x20 tree's population routine remains unknown.
- The TLS context from 0x1419708C0 (base 0x142B665B0, member +0x08) is separate. RequiredCondition parser outputs +0x88/+0xB8/+0xD0 remain unconnected to CClientItemList +0x20. Do not assign CPropertyCollectiveRequiredConditionTable as owner; RTTI identifies CClientItemList.


## CClientItemList loader exclusion and Type155 follow-up — 2026-12-17

- Re-materialized Library binary `trgame_unpacked(1).exe` and re-verified SHA-256 `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`.
- Revalidated branch against prior recorded HEAD `ce8e582145165a7cc0084737c3e0ab4a03b82317`: branch is identical, 78 commits ahead of base `897a2139ac7ae02c20bffc37b9fe5fba35598d77`, 0 behind. The unrelated default-branch commit `6a3e911...` is on `main`; do not treat it as the working branch head.
- Identified the function containing diagnostic string `CClientItemList::_loadItemDesc duplication!!! itemNum=[%d]` as `0x140CC1520` (pdata range `0x140CC1520..0x140CC342E`). It receives its primary object in RCX (saved as R13) and input record/string object in RDX (saved as RBX).
- The inspected loader path builds/updates nested ordered trees rooted in its own object at R13+0x30 and temporary local tree objects. It calls local tree helpers such as `0x14002A880`, and uses descriptor/record-specific helper paths (`0x140CE75B0`, `0x140CE76E0`, `0x140CE9030`). The examined function body contains no call to `0x140031CD0` and no direct reference to global root `0x14298A300`.
- Therefore this named `_loadItemDesc` path is **not demonstrated to populate** the CClientItemList +0x20 Type-3 registry used by Emblem/State Map. Its local ordered-tree activity must not be conflated with the global +0x20 registry. This is a negative boundary for the current trace, not proof that no other CClientItemList loader populates the registry.
- The CClientItemList vftable at `0x141E80C70` and its methods were rechecked: `0x140CC5180` is a +0x20 registry consumer; this pass did not identify a writer. The separate State Map batch writer's R8 source vector and its dispatch owner also remain unresolved.
- Next investigation: trace other CClientItemList initialization/load entry points and the resource-loader dispatch paths that can reach registry insertion; independently identify the caller/dispatch path for pointer-array entry 20 (`0x141602530`) and the R8 producer. Do not infer a Type155 source from Emblem rows alone.
- No Server source, opcode mapping, SQL/schema/migration, runtime config or DB changed. Static disassembly only; no Build/runtime/packet/Live Client test.


## Additional registry consumer / dispatch boundary — 2026-12-17

- Rechecked the function-pointer table containing `0x141602530` and `0x141602EC0`: the qword entries at `0x141F52A00` and `0x141F52A10` contain those exact function VAs. Thus the earlier entry20/+0xA0 and entry22/+0xB0 identification relative to table base `0x141F52960` is byte-verified. Do not confuse nearby data at `0x141F52960` with the table's owner/RTTI; the owner and callsites remain unresolved.
- Inspected neighboring executable method `0x1415EEED0` (one of the table's early function entries). It gets the CClientItemList singleton through `0x140031CD0`, searches member +0x20 using its input ID, unwraps kind-3 value through +0xB0, and branches on descriptor WORD[+0x02] (including 0xB1). It then calls other subsystem methods. This is another Type-3 registry consumer, not a writer.
- This confirms the global registry is consumed by more than the Emblem/State Map path, but does not reveal who inserts descriptors. Continue searching for a producer/loader that passes the global +0x20 tree to an insertion helper, not merely another lookup consumer.
- No production changes or runtime tests.


## Type155 follow-up boundary — 2026-12-17

The indirect-call scan produced a false lead at Client VA `0x1407A1303`. Its surrounding diagnostic identifies a `CNetClientManager::Server_SHU_PROTOCOL` deserialization path; its R8 qword is read from a stream field, and the dispatch object's vptr is not tied to `0x141F52960`. Do not treat the matching `+0xA0` offset as proof that this calls `0x141602530`. The State Map batch-vector producer and dispatch owner remain unresolved. See the Type155 trace report's latest section for the exclusion evidence.


## Type155 loader boundary — 2026-12-17

The named `CClientItemList::_loadFarmItem` candidate at Client VA `0x140CC6670..0x140CC7748` was inspected and excluded as a proven writer of global Type-3 registry `CClientItemList+0x20` / `0x14298A300`. It parses farm-item fields into an input-object +0x138 record path and contains no observed call to `0x140031CD0` or direct reference to the global root. This is only a bounded exclusion; the actual +0x20 population path remains unresolved.


## Type155 loader candidate boundary — CClientItemList::_loadItemDescEx — 2026-12-17

- Followed the diagnostic string `CClientItemList::_loadItemDescEx itemType != 1 ItemNum=[%d]` (string VA `0x141E81318`) to its reference at `0x140CC0E83`.
- The surrounding loader path around `0x140CBFFBC..0x140CC0E9B` resolves resource strings and accesses an ordered tree through the current item/descriptor object (not through the CClientItemList singleton accessor). The inspected path's tree base is loaded from `[r13+0x20]`; it performs an item-key lookup and follows payload pointers within that per-object structure.
- A bounded scan of this loader path found no call to `0x140031CD0` and no direct reference to global Type-3 root `0x14298A300`. It therefore is not established as the writer of CClientItemList singleton member +0x20. Its local item/descriptor tree must not be conflated with the shared Type-3 registry.
- This is another bounded candidate exclusion, not proof that no other loader populates the global registry. The writer and State Map R8 source-vector producer remain unresolved.
- No Server source, opcode mapping, SQL/schema/migration, runtime config or DB changed. Static disassembly only; no Build/runtime/packet/Live Client test.


## Type155 shared-registry writer search — accessor callsite triage — 2026-12-17

- Generated a fresh full executable disassembly from the verified Library binary and enumerated direct calls to CClientItemList singleton accessor `0x140031CD0`: 1,863 direct callsites in the disassembly. This is a callsite inventory, not a proof that every indirect access is represented.
- Triage of accessor callsites adjacent to generic ordered-tree insertion helper `0x14002A880` produced six clusters. The inspected paths do not establish insertion into CClientItemList member +0x20:
  - `0x14012FEF0` obtains singleton member +0x20 for a key lookup, then allocates/builds a temporary local tree rooted in its input object's own fields and inserts into that local tree.
  - `0x1405C95A0` likewise reads singleton member +0x20 and unwraps a Type-3 payload, but its later ordered-tree insertion targets a separate tree reached through the caller object's +0xB0 field.
  - `0x1405C9760` is a second routine in the same region: it reads singleton member +0x20 and builds local temporary ordered-tree state; its subsequent tree operations are on local/manager-owned objects, not the global +0x20 root.
  - `0x1405D02F5` is a reader of other CClientItemList member +0xA0: it calls `0x140CE6E00`, which searches `[CClientItemList+0xA0]` and checks/copies associated vector data. It does not insert into member +0x20.
  - `0x1417DA617` passes the singleton to `0x140CC5380`; that helper searches an object-owned +0x30 tree and builds a temporary result vector. It does not target the shared +0x20 registry.
  - `0x1418DAED0` reads a different CClientItemList member at +0x148 and inserts a node into that member's nested +0x18 tree; this is not +0x20.
- Therefore this pass adds no confirmed global +0x20 writer. It strengthens the need to distinguish the singleton's +0x20, +0xA0, and +0x148 trees from similarly shaped local ordered trees. The actual Type-3 registry population path remains unresolved.
- Binary SHA-256: `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`. Static disassembly only; no Server source, opcode mapping, SQL/schema/migration, runtime config or DB changes; no Build/runtime/packet/Live Client test.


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


## Current Event focus — R188607 / 2025 Atelier (2026-12-20)
- Active target is 2025 Atelier, not 2023_DimensionTryOut. EventChannelPPVer2Data ActiveIndex=3 / HarvestType386 / PuzzleKind37 / PGNum87; EventChannelGameRoomUI index8 / TeamIndex148 / room kinds392–400; Daily Mission type67 / HarvestType386 / PuzzleKind33 / PGNum82.
- Atelier collection groups: Category group21/type175, Bundle group22, My Atelier group23/type187. Supplied capture showed ItemCollection_PROTOCOL inner2 themes13,21,22,23,24 and 33 CollectionMission requests.
- Fixed ItemCollection nonzero inner2 theme routing to theme-value ACK; added CollectionMission request and startup type175 availability logs. Commits at current branch HEAD 2953d6cfcf460ce8873c536bf153372770ae5201.
- Full Event page not yet runtime-verified. Root Lobby GUI action binding remains unknown because Research lacks gui/lobby/lobby.gui and script/EventChannelListInfo.txt. Do not treat LobbyBtn/openEventChannel as proof that LobbyEvent invokes it; do not switch to EventChannelRenewal/2023.
- No build/live Client test claimed. Next: run updated Client/Server and inspect theme-value/type175 logs; obtain root Lobby GUI to prove entry binding.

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

## G01 server-first implementation direction — 2026-12-30

- User has explicitly paused further Client reverse work on raw220 TypeSelect/TeamSelect callbacks. Do not resume vtable/disassembly searches as the next task.
- Active implementation is Server/DB: R188607 Atelier QuickJoin map fallback for known existing rooms and raw1150 personal ItemPoint transaction. Details and commits are in `reports/R188607/G01_Atelier_Server_ItemPoint_Transaction_and_RoomKind_Implementation_2026-12-30.md`.
- raw1150 transaction is R188607-only and requires one EventType34 PartyType148 membership; it locks inventory/membership, decrements exactly one ItemPoint Potion, calls transaction-neutral personal AddPoint on the same transaction, verifies both counter deltas, commits, then sends raw1303 status4. Missing DB membership means no item debit and no success ACK.
- The proposed EventType34 seed inserts only PartyType148 in Essen + GameData, fdGroup=0 personal mode and rewardGroupID=0. It is a reviewed/manual SQL migration, not yet executed. No PartyType149, SubParty, fabricated reward or team aggregate.
- RoomKinds392–400 and402 have resource-backed MapNum filters for existing-room QuickJoin. Empty-room creation remains blocked pending actual DB RoomKind/PlayerCount metadata; do not guess Channel/GameMode/PlayMode/caps.
- The next tasks are DB seed review/application, PartyJoin/PartyUserInfo validation, raw1150 controlled test, then RoomKind data and consolidated Release build. Static source checks passed 27/27; build/live-client validation remains pending.


## 2027-01-02 — Correction: Atelier Type47 children are nested Dialogs, not independent roots

- Corrected the prior interpretation of the SelectMode/Sylinder GUI registration path. Type47 passes the Atelier Parent root ControlID to the child loader; the generic materializer resolves that ID to the Parent object.
- Dialog factory 0x140194C60 allocates a new Dialog and passes the resolved Parent pointer to Manager registration 0x141703A10. The Manager writes child+0x80=Parent and inserts the Dialog into Parent+0x88; a null Parent would instead use Manager+0x90.
- Dialog vtable 0x141F613F0 uses the same render traversal 0x1416D9580 at slot+0xF8. Nested Dialogs are drawn through the Parent's child traversal, subject to each control's (flags+0x18 & 0x6)==0x6 eligibility.
- Corrected flags initialization: base constructor 0x1416D6820 initializes flags+0x18 to zero, not 2. Dialog factory sets 0x40/0x20; descriptor materializer calls Visible setter to set bit0x2; a visibility transition clears bit0x4.
- Recursive state synchronizer 0x1416D9470 sets bit0x4 throughout a Dialog subtree. The Dialog materializer calls Manager layout/update 0x1417038F0 at 0x1416DD16F; Dialog factory sets +0x48/+0x4C to 2, which permits the state-sync tail when the layout update reaches it. But 0x1417038F0 can return early when cached and current viewport dimensions match.
- Manager display-size path 0x14170441D and guarded UI transition path 0x1418FC966 can invoke recursive state synchronization on the Manager root; exact Type47 trigger and Manager+0x354 flag ownership remain unproven.
- New detailed report: reports/R188607/G01_Atelier_ParentChild_Dialog_Nesting_and_Render_Path_2027-01-02.md.
- This supersedes the prior .ai statements suggesting Type47 child Dialogs are independently rooted. Historical reports remain as a record but this correction is authoritative.
- No Server, DB, opcode, Client, or GUI resource changes; no build, repack, or live Client test.


## 2027-01-02 — Manager-wide state-sync gates are initialized enabled

- Followed the Manager constructor 0x141702060 to its final field initialization. It writes WORD 0x0101 to absolute address 0x142B645F4, which is Manager+0x354. Therefore Manager byte +0x354=1 and byte +0x355=1 from initialization; this is not an uninitialized false flag.
- The state-context getter 0x140B77B50 lazily initializes global context at 0x142AEBEA0. Its initializer writes WORD 0x0101 at context+0x80 (absolute 0x142AEBF20), so context byte +0x80 is also initialized to 1.
- Update caller 0x14191C3C0 calls 0x140B77B50, passes the returned context to 0x1418FBA60, then branches on that update's Boolean return.
- In 0x1418FBA60, a later gate at 0x1418FC93A checks context+0x80. If nonzero, it retrieves the GUI Manager; Manager+0x354 is then checked at 0x1418FC94D. Since the Manager constructor initializes that byte to 1, this path can call 0x1416D9470 on Manager root container at 0x1418FC966.
- 0x1416D9470 recursively synchronizes bit0x4 through nested controls. Therefore the global root-subtree refresh path is enabled by default at the Manager/context initialization level.
- Important proof boundary: 0x1418FBA60 has earlier conditional exits before 0x1418FC93A; no static proof yet shows every Type47 navigation reaches that late branch. Also the actual timing/call frequency of the update caller must be correlated with Type47 channel navigation.
- Updated interpretation: bit0x4 remains a conditional render-eligibility hypothesis, but the Manager-wide sync is not disabled by default. If Type47 route reaches 0x1418FC966 after child Dialog creation, it should refresh the nested SelectMode/Sylinder subtree and this hypothesis becomes weak.
- Next: trace the Type47 event-channel transition into 0x14191C3C0 / 0x1418FBA60 and prove whether the update reaches 0x1418FC966. If it does, stop prioritizing bit0x4 and return to the SelectMode RoomInfo Boolean/resource-resolution gate.


## Active G01 Atelier child render-state gate — 2027-01-02

- Static Client SHA-256: `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`.
- Type47 SelectMode child creation path: `0x140D4DEFA -> 0x1413E1CA0 -> 0x1416DC600`; new Dialog materializer invokes Manager update `0x1417038F0` at `0x1416DD16F`.
- GUI Manager viewport context constructor `0x1419FFC90` initializes base width/height 1280×960 at context+0x0C/+0x10 and current pair +0x24/+0x28 equal. Manager update `0x1417038F0` returns early at `0x141703924` when those pairs match; it reaches recursive sync `0x1416D9470` only on the changed-dimension path.
- Base control constructor ends with flags+0x18 = 0x2. Visibility setters `0x140E6B520` / `0x1416FCD12` set/clear bit0x2 and clear bit0x4 on visibility transitions. GUI core scan found the bit0x4 setter at `0x1416D9503` inside recursive sync `0x1416D9470`; renderer requires mask0x6.
- SelectMode post-load rectangle adjustment calls `0x1416D82D0`; Dialog vtable slot+0x110 resolves to no-op `0x140029BC0`, not the viewport updater. It does not independently restore bit0x4.
- GUI Manager constructor `0x141702060` installs vtable `0x141F62C88` at global `0x142B642A0`; slot+0x30 is `0x141704200`, the viewport/dimension-change method. On a real size change it updates scale ratios and invokes recursive root sync at `0x14170441D`. The platform/window message dispatching this slot and whether Type47 navigation can trigger it remain unknown.
- `0x14191C3C0 -> 0x1418FBA60` is screenshot capture, not Type47 navigation. Do not treat it as page-open refresh evidence.
- Leading hypothesis only: a nested Atelier Dialog can remain at flags 0x2 after creation if viewport dimensions are unchanged and no other root sync follows. Actual runtime flags/dimensions are unknown. Keep independent RoomInfo VFS open gate (`0x140D4A440 -> 0x14020A920 -> 0x141A093C0/0x141A09570 -> 0x1419C90E0`) in view.
- Do not change Server/DB/ACK/opcodes/GUI resources from this static hypothesis alone. No Release build or live Client test has been performed.
- Detailed report: `reports/R188607/G01_Atelier_NewDialog_StateRefresh_ShortCircuit_2027-01-02.md`.


## User scope correction — Atelier conditions only (2027-01-02)

The user explicitly clarified that the R188607 Client and game files/resources are complete and correct. Read the Client executable only to extract business eligibility conditions, parsers and filters that determine which Atelier activity/cards are active or populated; compare those required fields/values to Server ACKs and DB/configuration. Do not diagnose the Client GUI/render/viewport/resource pipeline or suggest repacking/patching Client assets unless the user explicitly changes this instruction. The prior GUI render-bit/viewport hypothesis is an out-of-scope, unverified historical note, not an active root-cause claim. See `reports/R188607/G01_Atelier_Eligibility_Condition_Only_Direction_2027-01-02.md` and replace NEXT_TASKS with the condition-only investigation.
## G01 R188607 Schedule status contract — 2027-01-02 update

- Client raw381 first DWORD is the Schedule row selector stored at Manager+0x9700; SelectMode compares it to raw2117 parsed Schedule row+0x60 before invoking per-room status update. Keep those IDs identical.
- Client per-room updater splits Schedule row string #2 by comma and checks the plain numeric RoomKindID token. R188607 raw2117 row layout on Server must therefore be `rowId, Start, numeric RoomKind CSV, End`; other profiles keep the established legacy order.
- `MapImg1`…`MapImg10` are local Join-index control names, not `MapImg{RoomKindID}` values. Do not synthesize MapImg392 etc. The proven membership gate uses plain numeric RoomKind tokens.
- Server source now uses `SEASON_CHANNEL_SCHEDULE_ACK.GetR188607PrimaryRowId()` for raw381, resolving the first override row ID or the same default ID1. R188607 Schedule writer retains numeric RoomKind tokens in string #2 and End in string #3.
- Focused source readback: 14/14 assertions passed. No C# build, JS test execution, deployed restart or live Client proof is claimed. See `reports/R188607/G01_Atelier_SeasonSchedule_Client_JoinState_Contract_2027-01-02.md` and active `.ai/NEXT_TASKS.md`.
## G01 runtime map correlation frontier — 2027-01-02

- Latest user `diagnostics-20270102(1).log`: corrected raw2117 payload confirmed in runtime with rowId1, string #2 numeric CSV `392,393,394,395,396,397,398,399,400,402`, string #3 EndDate; PlayerCount Min1/Max8 for all ten.
- User's deliberate Join click produced raw207/logical63, server entered `inGame=True` and emitted room packets, followed by remote Client close; user says this was intentional. The log does not include raw207 body or chosen MapNum.
- Official RoomInfo map pairs are 392→5314,393→5315,394→80301,395→80302,396→5316,397→5317,398→5314,399→5314,400→5314,402→5318. Server crosswalk matches all ten. Repeated thumbnails for Join7–9 map5314 can be expected.
- No raw381 row-key TX event appears in that diagnostics file. New code emits `NEXT_GAMEINFO_ACK_TX` with first DWORD rowId and payload hex. New R188607-only QuickJoin trace emits request RoomKind/MapNum and selected/created room MapNum.
- Next step: Release build/restart current branch, then one click on the stage whose map appears mismatched and compare `NEXT_GAMEINFO_ACK_TX`, `ATELIER_QUICKJOIN_REQUEST` and selected/created room MapNum. No DB mutation/MapInfo seed based on screenshot alone.
- Detailed report: `reports/R188607/G01_Atelier_Runtime_Map_Assignment_and_QuickJoin_Trace_2027-01-02.md`.