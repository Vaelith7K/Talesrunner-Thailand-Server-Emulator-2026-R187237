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
9. Never store credentials, passwords, access tokens, private keys, or live player secrets in these notes.

## Current work stream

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

The earlier "Current work stream" section still contains the 2026-12-13 StatSystem state and is stale. The active investigation is now the R188607 Mission / Collection Helper Reward Step path. Read the latest chronological entries in `.ai/AI_WORKLOG.md` and these reports before continuing:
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
- Next: map descriptor +0x08/+0x0C fields, prove raw312 map value semantics, and identify the kind15 step claim/grant transaction.


### Helper condition validation coverage — 2026-12-15
- Helper resource join: 103 missions, 103 unique GroupNums, 263 condition definitions.
- Helper fdTypes span 0,1,2,16,17,22,26,34,39,44,51,54,60,63,65,71,79,84,103,119,128,129,130,139,146,148,150,151,152,153,154,155.
- Server `ConditionDBCheck` only covers 12,22,26,28,37,51,75,78,94,113; only 22,26,51 overlap.
- Existing kind15 update path checks condition membership/duplicates but persists client-supplied achievedPoint values; independent event validation for most Helper types is not established.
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


## 2026-12-15 — Latest continuation point: Collection Helper Reward Step server gap

- Latest branch HEAD at the start of this increment was `e78137c0ba950a29b5f341901c4b8146754bd1a8`; see the newest GitHub commits for the current exact HEAD.
- Revalidated Client EXE SHA-256 `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4` and opcode CSV SHA-256 `0e79f33d391291d48376bb6585e6e6ed52a30c317ec1ab5ccc363ba32cc0397b`.
- Reward Step CSV: request raw1651 `b8 b4`; success raw836 `b8 b4`; failure raw1851 `b8 b2`. Helper user-list raw615 has no fixed request body; ACK raw312 is `b4`.
- Static callback revalidation: success wrapper `0x1415EC0D0` receives an 8-byte header and a vector with 20-byte record stride; its consumer reads the first three DWORDs. Failure wrapper is `0x1415EC170`; user-list success wrapper `0x1415ECB20`. These are callbacks, not the raw packet parser. Header semantics, count framing, and trailing reward fields remain unresolved.
- Manifest candidates: raw615->logical1747, raw312->logical1976, raw1449->logical1777, raw119->logical158. Approved RX/TX lists remain empty. No Reward Step raw1651/836/1851 mappings exist; raw505->logical1651 is an unrelated Dolimpan ACK mapping.
- Current `ClientConnection.cs` still lacks Helper user-list and Reward Step dispatch. Do not activate mappings based on name match alone.
- Kind15 generic mission update exists but accepts/persists client-supplied achievedPoint values after mission/condition membership checks; `Handle_UpdateMission` does not call `ConditionDBCheck`. ConditionDBCheck still covers only types 12,22,26,28,37,51,75,78,94,113. Most Helper condition types are outside that set; independent event validation is a blocker for safe Reward Step granting.
- UserPoint 2904 generic USERPOINT_VER2 is a read path through `usp_requestUserPoint`; GM-only `usp_GM_giveUserPoint` is not evidence of Client Reward Step transaction. Legacy `usp_mission_GiveRewardEx` is not proven equivalent.
- Detailed report: `reports/R188607/R188607_CollectionHelper_RewardStep_Server_Dispatch_And_Grant_Gap_Revalidation.md`.
- Immediate next work: (1) trace raw Client ACK parser for Reward Step success/failure; (2) trace raw312 user-list ACK parser and map layout; (3) map authoritative event producers for Helper condition types; (4) identify verified item/point grant transaction and atomic claim persistence; (5) implement only after these contracts are established. Then run focused checks, consolidated Release build, and staged live Client test.
- No production Server source, opcode approvals, SQL, or runtime configuration changed; no build/runtime/live Client test performed.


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


### Helper condition Client evaluator dispatch reconnaissance — 2026-12-15
- Client `CTRGameMissionConditionManager::getAchievedPoint` at `0x14172DC30` dispatches condition types 2–157 by jump table. Helper types 44, 65, 152–155 have distinct code paths; semantics remain unresolved.
- Client `_updateCondition` at `0x14172D050` locates type-specific condition data, calls `getAchievedPoint`, and updates Client-side progress structures. This is not proof of Server event parity.
- The Client type cases call different subsystem/state routines; do not infer their semantics from numeric type IDs.
- Report: `reports/R188607/R188607_Helper_Condition_Client_Evaluator_Dispatch.md`.
- Next: trace each type's state dependencies and find authoritative Server equivalents before designing Helper progress validation or Reward Step grants.


### Helper condition evaluator dependency trace — 2026-12-15
- Type44 and type65 are nested/group evaluators with child condition checks, including child types 31, 80, 1, and 147 and a 1,000,000 sentinel field; gameplay meanings remain unresolved.
- Type152 returns its condition DWORD +0x10 only after a Client manager validator succeeds; correction to the earlier short-path description.
- Type153 performs child type152 lookup plus collection/map and floating-point calculation; type154 performs manager-backed lookup and scales the returned value by 1/100; type155 uses a separate manager/container lookup. None have confirmed Server event equivalents.
- Detailed dependency notes: `reports/R188607/R188607_Helper_Condition_Client_Evaluator_Dispatch.md`.
- Next: identify data owners and actual event producers feeding each Client state store. Do not accept client-supplied progress as reward authorization.


### Helper Mission Server validation and grant boundary — 2026-12-15
- Mission.Handle_UpdateMission validates condition membership but for kind 15 persists client-supplied achieved-point values through MissionHolder.UpdateByCondition / usp_mission_ConditionUpdateAchievedPoints. It does not call ConditionDBCheck.
- Handle_CompleteMission calls ConditionDBCheck, but that method checks only types 12,22,26,28,37,51,75,78,94,113 and returns true when no listed types were collected. Only a small subset of Helper types overlap. Stored-procedure-side validation is unknown; do not infer it.
- Legacy usp_mission_GiveRewardEx is used by the old Mission reward route; its 20-byte record writer is a useful layout reference only, not proof of Helper Reward Step grant semantics.
- usp_requestUserPoint is read-only in the player-facing point request path. The GM form's usp_GM_giveUserPoint is not a player Reward Step grant API. No point-2904 player grant or Helper claim/idempotency path is established.
- Existing item reward code calls usp_giveItemByDescNum within explicit transactions in separate Attendance/Collection Renewal features. This is not proof of a combined item+point+claim transaction for Helper.
- Client manager accessors used by condition types 152–155 still lack semantic store names and proven gameplay event producers. Do not enable these condition types in Server validation or authorize rewards based on client-reported progress.
- Detailed source crosswalk and boundaries: reports/R188607/R188607_CollectionHelper_RewardStep_Server_Dispatch_And_Grant_Gap_Revalidation.md.
- No production source, opcode approvals, SQL, or config changed; no build/runtime/DB/live Client verification.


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


### Helper condition154 Alchemist counter source — 2026-12-15
- Corrected case mapping: condition153 is the nested child-type152 path at 0x141731FED; condition154 is the TLS manager/map path at 0x141732135. Accessors 0x141105000/0x1411050D0 return a map subobject at state root 0x142B3B860 +0x40. Evaluator looks up a configured key and scales mapped integer by 1/100. Initialization inserts keys 0,1,2,3,5–15; key4 was not inserted in the inspected path. Field labels unresolved.
- Proven Client event producers: `CTRNetEventHandler::onRecvAlchemistMixEndOK` calls 0x1411050F0 with item descriptor + delta1; it resolves CClientItemList metadata and increments state fields +0x28/+0x2C/+0x30 according to metadata WORD +0x2 values 0x03FC,0x0401,0x0BB8,0x0BB9,0x1388. `onRecvAlchemistEnchantGradeOK` resolves item metadata and calls 0x141105220, which reaches 0x141104B90 to update additional counters based on item/grade-like metadata. Exact semantics unresolved.
- Those Client callbacks also emit legacy mission condition IDs (Mix includes 22 plus others; Enchant includes 91,126,129); they do not prove Helper condition154 is one of those IDs.
- Server has corresponding `AlchemistHandle.Handle_AlchemistMix` / `Handle_AlchemistEnchantGrade` using `usp_alchemist_mix_new` / `usp_alchemist_enchantGrade_new` and sends ACKs. Mix calls `usp_IndividualRecordUpdateMiscellaneous` with alchemistCount=1; Enchant with enchantCount=1. No direct MissionHolder.UpdateByCondition in these handlers. SQL bodies and condition154 key mapping unknown.
- Classify type154 as Alchemist-related Client counter evaluator with proven ACK-side event producers; do not map it to a specific counter or implement progress until Helper resource rows or additional evidence resolve the key-to-counter mapping.
- Detailed report: reports/R188607/R188607_Helper_Condition_Client_Evaluator_Dispatch.md.


### Alchemist protocol mapping confirmed for Helper type154 source trace — 2026-12-15
- Client CSV + Server mapping cross-check: raw221 -> logical eServer_ALCHEMIST_MIX_REQ (48) -> AlchemistHandle.Handle_AlchemistMix; raw562 -> logical eServer_ALCHEMIST_MIX_ACK (1953) -> Client callback onRecvAlchemistMixEndOK.
- raw1450 -> logical eServer_ALCHEMIST_ENCHANT_GRADE_REQ (293) -> AlchemistHandle.Handle_AlchemistEnchantGrade; raw686 -> logical eServer_ALCHEMIST_ENCHANT_GRADE_ACK (1515) -> Client callback onRecvAlchemistEnchantGradeOK.
- Packet-level link between Client counter producers and Server success handlers is confirmed. Helper type154's configured map-key-to-counter meaning remains unknown.
- Detailed report: reports/R188607/R188607_Helper_Condition_Client_Evaluator_Dispatch.md. No mapping/code changed.


### Helper type154 exact counter-map fields — 2026-12-15
- Initializer 0x141104DE0 builds the map at state object +0x40: key0=derived time/account value; key1=field +0x08; key2=+0x04; key3=+0x0C; key5=+0x10; key6=+0x14; key7=+0x18; key8=+0x2C; key9=+0x28; key10=+0x20; key11=signed WORD +0x1C; key12=+0x30; key13=+0x24; key14=+0x34; key15=+0x38. Key4 is absent.
- Type154 reads the configured condition key, looks up the mapped value, and scales by 1/100. The actual key values used by Helper resources remain unknown.
- Writers: 0x1411050F0 updates +0x28/+0x2C/+0x30 according to CClientItemList metadata WORD +0x2 values 0x03FC/0x0401/0x0BB8/0x0BB9/0x1388; 0x141104B90 updates +0x1C/+0x20 from item/grade-like metadata via 0x141105220; 0x1411052B0 increments +0x30 for key12, +0x34 for key14, +0x38 for key15, +0x24 for key13 (observed caller 0x1410DA6D0 passes 12, business event identity unresolved).
- This establishes exact map structure and update fields but not business labels or Helper condition154 key-to-counter mapping. Do not implement until external Helper condition rows or further evidence identifies the configured key.
- Detailed report: reports/R188607/R188607_Helper_Condition_Client_Evaluator_Dispatch.md.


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
- The Helper condition join contains exactly one type154 row: MissionID 23693, GroupNum 13284, ConditionNum 62129, fdType 154, operator 2, fdGoalPoint 2,100,000,000, accumulative true. This identifies the only Helper mission using type154, but does **not** prove its map key is ConditionNum or fdGoalPoint. ConditionGroup parser layout confirms record +0x10 is fdGoalPoint; type154 evaluator's actual lookup-key argument still needs a field/callsite crosswalk.
- Server `Mission.Handle_UpdateMission` validates count, unique ConditionNums, and membership in the mission's configured ConditionGroup, then passes client-supplied achievedPoint values to `MissionHolder.UpdateByCondition`. For kind15, that method persists the supplied values after checking MissionInfo kind and condition membership; it does not independently derive them from authoritative game events. Do not use this generic update as reward eligibility proof.
- Legacy `Handle_MissionGiveReward` calls `usp_mission_GiveRewardEx` with challengeState 5 and strengthenItemNum -1, then returns rewardType/rewardID/amount rows. SQL body is unavailable; this is not proof of per-step idempotency or Helper grant semantics. Existing `MissionGiveReward_ACK` row format is five Int32s (20 bytes), but its outer packet format is different from Reward Step ACK.
- Existing class-2904 UserPoint route is a read path (`usp_requestUserPoint`); no authoritative write/grant route for class2904 or class100 has been established. No SQL schema/procedure inferred.
- Current state: Reward Step remains blocked pending type154 key crosswalk, authoritative condition/event validation, persisted step cursor, and atomic class100/class2904 grant boundary. No production source or opcode mapping changed; no build/runtime/live Client test.

- Additional Server candidate found in `AgentServer/AgentServer.Packet/LobbyHandle.cs`: `ClaimCollectionMonthReward` runs `usp_giveItemByDescNum` with `usernum`, `itemDescNum`, `pcheck=1`, `pGiveCount=1`, and output `ret` inside a MySQL transaction, then updates its one-time claim marker before commit. This proves an existing item-by-description grant primitive and a transaction pattern are used by another feature. It does not prove that Reward Step class100 rows should call this procedure, nor that its output/side effects are compatible with Helper step claims. Class2904 point mutation remains unproven; `usp_requestUserPoint` is read-only in the inspected source.


## Current Reward Step state — updated 2026-12-15

- Current investigation remains R188607 Collection Helper / Mission Reward Step. Latest verified branch HEAD before this documentation increment was `cc3bde6d9c7c5595649871844e4b3c994a56ff18`; subsequent report/worklog/context documentation commits are tracked on the same branch. Re-check HEAD before future edits.
- Raw Client receive parser contracts are now established in `reports/R188607/R188607_RewardStep_And_Helper_Raw_ACK_Parser_Contracts.md`:
  - Raw836 success = 8-byte header + Int32 count + count × 20-byte reward records.
  - Raw1851 failure = 8-byte header + signed Int16 status.
  - Raw312 user-list success = Int32 count + count × (DWORD key + DWORD value), inserted into an ordered map.
  - Do not assign semantics to Reward Step header DWORDs or trailing two reward-record DWORDs without more evidence.
- Grant-boundary audit is in `reports/R188607/R188607_CollectionHelper_RewardStep_Grant_Boundary_And_Idempotency_Source_Audit.md`.
- Class-100 item grant: existing `usp_giveItemByDescNum` call pattern is present. Attendance uses a feature-specific unique claim-ledger row and item grants in one transaction. Collection Renewal also uses a transaction, but its visible precheck is outside the transaction and marker update is unconditional; do not treat it as a proven race-safe Helper claim pattern.
- Class-2904 point grant: not found in a player-facing path. `usp_requestUserPoint` is read-only; `usp_GM_giveUserPoint` is only observed in the GM dialog and is not a proven Reward Step transaction.
- Progress trust boundary: kind-15 Mission updates accept client-provided achievedPoint values after membership checks; the kind-15 holder branch does not recompute from authoritative gameplay events or enforce monotonicity. Current ConditionDBCheck overlaps only Helper condition types 22, 26, and 51. Never authorize a Helper step reward from client-reported progress alone.
- Remaining blockers: (1) prove the type154 evaluator's exact condition-record key field; (2) trace authoritative Server event sources for Helper condition families, especially 44/65, Emblem-backed 152/155, and Alchemist-backed 154; (3) establish Server-owned per-MissionID step cursor and replay-safe combined class100/class2904 claim persistence; (4) resolve collision-free logical opcodes and add exact dispatch/serializers only after contracts are proven.
- Verification: static Client disassembly and Server source validation only. No production source/opcode/SQL/config change, Release build, runtime, DB, packet-capture, or live Client verification in this increment.


### UserPoint 2904 candidate inventory — 2026-12-15

- Additional player-facing generic reward procedures were inspected and documented in `reports/R188607/R188607_UserPoint_2904_PlayerReward_Procedure_Candidate_Audit.md`:
  - Competition Event -> `usp_competitionEvent_pointReward` returns generic rewardType/rewardItem/rewardCount rows.
  - Thank Offering -> `usp_ThankOfferingEvent_Reward` returns generic fdRewardType/fdRewardItem/fdRewardCount rows; its separate `usp_ThankOfferingEvent_GetUserPoint` is a read operation.
  - Event Pick Board -> `usp_eventPickBoardGive` returns generic reward rows; inspected C# only handles type200 TR and type500 EXP.
  - DiceBoard and TalesKnight reward procedures do not establish a visible class-2904 path in inspected callers.
- These procedures' SQL bodies are unavailable. Their generic result columns do not prove they grant class2904 or update the same balance queried by `usp_requestUserPoint`. Do not call them class-2904 grant paths without SQL or runtime evidence.
- `usp_GM_giveUserPoint` is the only explicit generic UserPoint write callsite found in the inspected source set, but it is GM-only and not a valid player Reward Step implementation.
- Next: if the SHA-verified EXE is available, trace the Helper Shop raw1127 sender's argument value 2904; otherwise continue the already documented type154 key-field and authoritative event-source investigation without guessing.


### Type 154 key-1 trace — updated 2026-12-15

- The verified EXE is available in Library; SHA-256: `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`. Opcode CSV SHA-256: `0e79f33d391291d48376bb6585e6e6ed52a30c317ec1ab5ccc363ba32cc0397b`.
- Type154 evaluator `0x14172DC30` uses constant Map Key 1 (initialized in r12d), not ConditionNum or fdGoalPoint. Map initializer `0x141104DE0` maps key 1 to DWORD state +0x08. The evaluator scales the value by /100.
- Client callback `0x1415ED490` copies 24 bytes into state +0x04..+0x1B; state +0x08 is therefore callback payload DWORD at offset +0x04. It emits a Client Mission event record (154,1).
- Alchemist Mix/Enchant updaters modify other fields (keys 8–15 / +0x1C etc.) and do not write +0x08. Do not claim Type154 is driven by Mix/Enchant.
- Exact raw receive opcode/indirect callback registration and Server payload source are unresolved. StatSystemMyInfoAck is variable page/title/node data, not proven to be this fixed 24-byte record.
- Full trace: `reports/R188607/R188607_Helper_Type154_Key1_State_Payload_Trace.md`; correction appended to `R188607_Helper_Condition_Client_Evaluator_Dispatch.md`.
- Immediate next task: trace the indirect registration invoking `0x1415ED490` to the Client receive parser/raw opcode, then match the 24-byte record to a Server ACK/notify serializer and authoritative source.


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
- Remaining separate blocker: identify the Client raw receive source for Type154's 24-byte state callback payload, and find authoritative Server event/data source. The class-2904 grant/write path remains unproven.


- Type154 callback pointer-array clue: .rdata array starts at `0x141F52760`; slot25 -> `0x1415ED490`, slot26 -> `0x1415ED570`. No direct base reference or preceding MSVC COL was found, so do not classify it as a packet dispatch table/vtable or assign a raw opcode from its slot index. See the Type154 trace report.


### Latest Type154 callback refinement — 2026-12-15 (supersedes earlier unresolved-key wording)

- The Type154 evaluator's lookup key is already resolved: constant Map Key1 -> DWORD state +0x08. Do not treat this as an outstanding key-crosswalk task; older paragraphs above that say the exact Type154 key is unresolved are historical and superseded by `R188607_Helper_Type154_Key1_State_Payload_Trace.md`.
- Callback A `0x1415ED490` copies a 24-byte RDX payload into state +0x04..+0x1B and emits Client Mission event (154,1).
- Adjacent callback B `0x1415ED570` copies another 24-byte payload into state +0x1C..+0x33 without emitting that same Type154 event. Both use the same state accessor and session/global gate. The destination ranges form a contiguous 0x30-byte region, but there is no proof that one packet invokes both callbacks.
- Key1's backing DWORD at state +0x08 is payload DWORD +0x04 of callback A. Callback B does not write it.
- Their pointers occupy slots25/26 in the .rdata function-pointer array at `0x141F52760`; array owner and receive registration are unknown. No direct base reference was found. Do not infer raw opcode from table slot.
- Current exact next target: identify the owner/registration or indirect dispatch path that calls callback A/B, then trace RDX to the raw receive parser. After that, match the 24-byte payload to the Server-side serializer and authoritative source.
- Updated report: `reports/R188607/R188607_Helper_Type154_Key1_State_Payload_Trace.md`.


### Type154 definitive receive and Server field crosswalk — 2026-12-15

This supersedes earlier statements that Type154's raw receive opcode, callback owner, or Server payload source were unknown.

- Client raw1989 = `eRoom_INDIVIDUAL_GAME_RECORD_NOTIFY`, wire descriptor `b24`. Dispatcher `0x1406C7380`, case `0x1406D07CB`, reads exactly 24 bytes through `0x140761DF0`, then calls `CTRNetEventHandler` vtable slot292 (`+0x920`) -> `0x1415ED490`.
- Correct `CTRNetEventHandler` vtable base is `0x141F51F08`, COL pointer `0x142689728`, RTTI type `.?AVCTRNetEventHandler@@`. Callback A is slot292 at `0x141F52828`; callback B is slot293 at `0x141F52830`. Earlier slot25/26 and “no COL” statements are withdrawn.
- Callback A copies 24 bytes to condition-state +0x04..+0x1B and emits Client Mission event (154,1). Type154 evaluator uses Map Key1 -> state +0x08, i.e. payload DWORD +0x04, and scales by /100.
- Server RoomServer `GameRoom_UpdateIndividualGameRecord` sends six Int32s in order playCount, distance, clearCount, firstCount, secondCount, thirdCount. The second DWORD is the stored-procedure returned `distance`. `GameModeHandle.GameMode_MiniGame_RoundThread` sends this update after its result path. Room logical1451 maps to raw1989 through `R188607RoomOpcodeTranslator`, and RoomServer Account.SendAsync applies the TX translation.
- Therefore the proven Type154 metric is Server-returned Individual Game Record distance /100. SQL body `usp_IndividualRecordUpdateGame` remains unavailable; do not infer its aggregation formula.
- Callback B raw1124 = `eServer_INDIVIDUAL_MISCELLANEOUS_NOTIFY`, descriptor `b32`; parser case `0x1406D0810` reads 32 bytes and invokes slot293 -> `0x1415ED570`. It copies 32 bytes into state +0x1C..+0x3B. Server `LoginUserIndividualRecordMiscellaneous` serializes eight miscellaneous counters. Earlier 24-byte copy interpretation is withdrawn.
- Definitive report: `reports/R188607/R188607_Helper_Type154_IndividualGameRecord_Receive_And_Server_Crosswalk.md`; existing Type154 trace report has corrections.
- Next: implement/design a Server-side progress validator from the existing Individual Game Record distance read contract and normalize /100 against Helper StepInfo thresholds. Keep persisted step cursor, replay safety, and class100/class2904 grant transaction unresolved until evidence/design is complete. Do not authorize via client-supplied kind15 achievedPoint.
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
