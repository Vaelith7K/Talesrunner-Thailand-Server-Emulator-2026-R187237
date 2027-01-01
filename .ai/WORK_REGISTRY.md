# R188607 MASTER WORK REGISTRY — Nine Primary Work Groups

Last consolidated: 2026-12-27
Repository: `Vaelith7K/Talesrunner-Thailand-Server-Emulator-2026-R187237`
Active branch: `work/r187237-room-inner-opcode-compat`
Target Client: **R188607** (the historical R187237 repository/branch name is not the target Client version).

## Purpose and authority

This is the canonical work-scope and task-ownership register for future sessions. It replaces scattered active task lists as the source of truth for **what work exists, which group owns it, what is in/out of scope, and what may be worked on now**.

Exactly nine primary groups are maintained. Old task details, findings, packet traces, reports, and chronology are preserved in their existing files. The pre-consolidation task queue is preserved verbatim at `.ai/archive/NEXT_TASKS_pre_registry_20261222.md`. Archiving does not mean completed or deleted.

## Global execution rules

1. **Current execution priority: Group 01 — Lobby Event only.** Other groups are registered for scope ownership and future sequencing; do not start unrelated implementation or let incidental findings divert the active task.
2. Group boundaries are organizational, not permission to modify adjacent systems. A Lobby Event change must be limited to the smallest proven integration surface and must preserve already-working behavior.
3. Do not modify Group 02–09 production code, SQL, opcode maps, configuration, or shared infrastructure unless a concrete dependency is proven necessary for Group 01, the change is minimal, and its impact is documented. Prefer adapters/isolated handlers and tests.
4. R188607 Client binary/resources are the primary specification. 2021 server/database material is comparison-only and must not be used as the implementation source of truth.
5. Keep `EventChannelBtn`, `GoToPark_169`, Lobby Event page, Emblem Event List, and other event-like labels distinct. Event Channel is not GoToPark.
6. Type155, Type49, Emblem, PC Room, Membership, MyRoom, and all other named features remain owned by the group mapping below. Their old research remains available; they are not independent top-level active queues.
7. Evidence levels must be explicit: static Client analysis, source inspection, source assertion, executed test, build verified, DB/runtime verified, and live R188607 Client verified. Never promote one level to another without evidence.
8. Every task has one owning group and a stable ID. Cross-group dependencies are references, not duplicate tasks. New discoveries are recorded under the owning group; do not create a tenth primary group.
9. Preserve existing files and reports. Update this registry and the relevant group's focused report only when scope/status/evidence materially changes.
10. **Configurable-parameter evidence rule:** whenever Client/Server research reveals values that can change system behavior (event dates/times, active flags, IDs, thresholds, limits, probabilities, eligibility, costs, item/reward mappings, claim rules, schedules, counters, or equivalent settings in any system), create or update a separate detailed parameter report under reports/R188607/. Keep it separate from the general status report. Record exact source path/repository/revision or blob SHA, field names and raw values, units/date-time format/timezone certainty, scope/profile/ID, observed behavior, Client-versus-Server ownership, dependencies/cross-references, affected UI/protocol/DB behavior, changeability and risks, and unresolved meanings. Mark inference versus proven semantics. Never silently adjust configuration or infer timezone/sentinel meanings. Add cross-links from the owning system report and preserve older evidence.

## The nine primary groups

### G01 — Lobby Event (ACTIVE; highest priority)
**Goal:** Make the R188607 Lobby Event experience work end-to-end without regressing the normal Lobby.

**In scope**
- Lobby Event entry and GUI control binding.
- Event Channel activation and its Client gate/data delivery.
- Event page/bootstrap and Event Channel feature panels.
- Daily Mission / Event Mission Status and Lobby Quest Event notifications.
- 2025 Atelier / Type47: activation, ItemCollection Group21/23, PointGathering, TR Auction, My Atelier reward claim, and related UI actions.
- Event-specific data, schedule, status, reward reads/claims, and the exact DB transactions needed by proven R188607 contracts.
- Request → dispatch → handler → ACK → Client parser → DB/data source acceptance path.

**Explicit exclusions / distinctions**
- `GoToPark_169` and Park opcodes are separate from Event Channel.
- Emblem Event List/User Info is not automatically the same as Lobby Event.
- Type155 and Type49 are not part of G01 merely because they were discussed near Event work.
- Do not invent schedule rows, rewards, ACK fields, or LOGIN_OK gate values.

**Known starting evidence / open items**
- Native entry and conditional Type47 factory progress: `CTRLobbyUI` resolves `SubLobbyFrame/EventChannelBtn`; its RTTI-identified `onButtonClick` branch activates `LobbyChannelDlgEvent.gui` and invokes child custom-control loader `0x1410620D0`. The loader processes 0x28-byte descriptors, reads TypeID and calls factory `0x141059330`; TypeID47 maps to `CTRWinterChannel2025Dlg` (`CTREventChannelDlg` base) and its PartyType-aware callback. Type47 vtable +0x90 also dispatches TypeID47 into the active child custom context, whose TypeID47 branch sets Lobby state `+0xF40=9`. This statically establishes the native custom-control/factory/Type47 context architecture. Still unproven: `LobbyChannelDlgEvent.gui` resource's actual TypeID47 descriptor (Research file exists at gui/lobby/lobbychanneldlgevent.gui, blob c6f99c6b7d252cec8d447a76006545c7e796928c), visible ImageButton event registration, which selector-row click invokes Type47 slot +0x90, and the final selected-row handoff. Catalogue row `2025Atelier,45,47` is corroborating metadata, not a substitute for the missing descriptor. Full evidence: `R188607_EventChannelBtn_Native_NameDispatch_Trace.md` §§11–12 and `R188607_Lobby_Channel_Selector_Configurable_Parameters.md` §8.
- Client gate reads manager +0x9788 and accepts 148/149; actual Server LOGIN_OK field source remains unresolved. Prior incorrect reserve-field patch was reverted; do not reapply.
- Activation after gate sends raw2169 / ItemCollection inner2 theme23 flag0 and raw2170 / TR Auction command4.
- ArtDrawing uses existing ItemCollection Group23 theme-value handling.
- My Atelier GetBtn sends raw2169 inner6; Client expects inner7 EVENT_REWARD_ACK. Server capture-only guard exists; reward data/transaction/ACK semantics unresolved.
- PointGathering raw2184 and TR Auction raw2170 are capture-only where contracts remain incomplete.
- Existing source reports: `reports/R188607/R188607_Lobby_Event_Control_Separation_Type47.md`, `reports/R188607/R188607_Lobby_Event_Foundation_Audit.md`, and `.ai/AI_CONTINUITY.md`.

**Acceptance gates**
1. Prove GUI entry action and Event Channel are distinct from GoToPark.
2. Resolve LOGIN_OK gate source using R188607 evidence.
3. Resolve each required request/ACK and data source; no generic ACK masquerading as feature success.
4. Build and test the exact changed paths.
5. Verify Lobby → Event Channel → Event page/feature actions with live R188607 Client and record evidence.

### G02 — Account / Player Data
**Goal:** Correct identity, session, player profile, character ownership, and shared player-state lifecycle.

**In scope:** login/authentication, account and character identity, player bootstrap, session/reconnect, player-state repositories, user-info synchronization, account-scoped reads/writes, data ownership and transaction boundaries.

**Out of scope:** Event-specific presentation/reward logic (G01/G05), item lifecycle (G03), and cross-service transport mechanics (G09), except documented interfaces.

**Acceptance gates:** request-to-data map; identity/ownership checks; transaction and failure-path tests; reconnect/session tests; R188607 compatibility evidence.

### G03 — Inventory / Item Lifecycle
**Goal:** Make item ownership and lifecycle authoritative and consistent.

**In scope:** inventory load, add/remove/move, equip/unequip, consume, expiry/count, storage, item descriptor resolution, reward item grants, item ownership caches, Type3/Type4 item representation where applicable.

**Owned named work:** Type3/Type4 item handling; item descriptor/ItemDescEx crosswalk; inventory ownership and item lifecycle. Type155's inventory predicate dependency belongs here, while Type155 mission-condition behavior belongs to G05.

**Acceptance gates:** proven R188607 item keys/layouts; persistence and atomicity tests; count/expiry/duplicate/ownership tests; packet and live Client verification.

### G04 — Currency / Economy
**Goal:** Ensure all currencies, balances, costs, and spending are consistent and transaction-safe.

**In scope:** currency/point balances, earn/spend, shop cost validation, transaction atomicity, rollback, balance synchronization, auditability.

**Acceptance gates:** identify all writers/readers; no negative/race/double-spend paths; transaction tests; packet-to-DB-to-Client balance verification.

### G05 — Event / Reward Framework
**Goal:** Provide reusable event state, mission-condition, participation, and reward transaction foundations that are not specific to Lobby Event UI.

**In scope:** event schedule/state framework, mission condition evaluation, reward-step claims, reward duplication prevention, shared event data and reusable grant orchestration.

**Owned named work:** Type155 authoritative mission condition; Type49 after its Client role is proven; Reward Step; Emblem acquisition/user/event data when it is a mission/reward domain rather than Lobby Event UI. Keep Emblem presentation/user-info protocol distinct from Type155 predicate.

**Boundary with G01:** Lobby Event UI, Event Channel activation, Type47 feature routing, and Event-page bootstrap remain G01. Reusable mission/reward engines and generic condition persistence are G05. G05 work is paused while G01 is active unless a minimal proven G01 dependency is required.

**Acceptance gates:** Client-derived condition semantics; authoritative server calculation; atomic/idempotent claims; exact ACK parsing; DB integration and live-client evidence.

### G06 — Character / Avatar / Stats
**Goal:** Keep character state, equipment, costume, appearance, and derived stats correct.

**In scope:** character settings, MyRoom, avatar/costume slots, equip state, character stats, synchronization, character-specific item ownership view.

**Owned named work:** MyRoom SaveCharSetting and costume-mode behavior, avatar slot mapping, stat recalculation and item presentation. Preserve existing stats support; no blanket revert.

**Acceptance gates:** R188607 slot/payload evidence; normal/costume path tests; DB round-trip; stat consistency; live Client verification.

### G07 — Social / Community
**Goal:** Correct friend, guild, membership, and community-service behavior.

**In scope:** friend relationships, guild membership and permissions, community agent routing, social state and notifications.

**Owned named work:** guild/community protocols and membership. PC Room is NOT automatically a social membership feature; PC Room entitlement/runtime state is assigned to G02 unless Client evidence proves another owner.

**Acceptance gates:** service-routing proof, permission checks, DB consistency, reconnect/state sync, R188607 packet tests.

### G08 — Room / Gameplay
**Goal:** Correct room lifecycle, game modes, player synchronization, results, and gameplay outcomes.

**In scope:** room create/join/leave, room state, gameplay packet flows, game-mode logic, result calculation, gameplay rewards handoff.

**Explicit distinction:** GoToPark and Park travel are not Lobby Event Channel. Park navigation is assigned here only if it is part of the room/gameplay world-navigation flow; otherwise its actual service owner must be proven before assignment.

**Acceptance gates:** request/ACK/state-transition matrix, multi-player synchronization, result/reward integrity, live R188607 tests.

### G09 — Platform / Protocol / Operations
**Goal:** Maintain reliable cross-cutting server operation without leaking behavior between profiles or services.

**In scope:** opcode translation/dispatch infrastructure, ClientProfile isolation, LoadBalance/Agent/Room/Relay/Community service topology, transport framing, connection lifecycle, logging, startup/configuration, CI/build/deployment/operations.

**Owned named work:** multi-profile isolation, protocol capture infrastructure, relay/network routing, full solution build and deployment hardening.

**Acceptance gates:** profile isolation tests; service bridge tests; clean startup/reconnect; complete applicable build/CI; operational recovery and logging evidence.

## Canonical task board (only nine top-level rows)

| ID | Primary group | Active state | Execution rule |
|---|---|---|---|
| G01 | Lobby Event | **ACTIVE — work first** | Only production implementation currently authorized |
| G02 | Account / Player Data | REGISTERED — queued | No unrelated implementation during G01 |
| G03 | Inventory / Item Lifecycle | REGISTERED — queued | No unrelated implementation during G01 |
| G04 | Currency / Economy | REGISTERED — queued | No unrelated implementation during G01 |
| G05 | Event / Reward Framework | REGISTERED — queued | No unrelated implementation during G01 |
| G06 | Character / Avatar / Stats | REGISTERED — queued | No unrelated implementation during G01 |
| G07 | Social / Community | REGISTERED — queued | No unrelated implementation during G01 |
| G08 | Room / Gameplay | REGISTERED — queued | No unrelated implementation during G01 |
| G09 | Platform / Protocol / Operations | REGISTERED — queued | Only minimal proven G01 dependencies allowed |

## Task registration format

Every new task must be recorded under one group using:
- **Task ID:** e.g. `G01-004`
- **Title / exact behavior**
- **Client evidence:** file/resource, function/callsite, raw/logical opcode, payload/parser as applicable
- **Server surface:** dispatch, handler, serializer, DB procedure/table, service
- **Current state:** unverified / traced / capture-only / implemented / tested / build-verified / DB-runtime-verified / live-client-verified
- **Dependencies:** IDs in other groups; do not duplicate their task
- **Change boundary:** exact files/paths allowed to change
- **Acceptance evidence:** test command/output, build, DB and live Client result
- **Historical references:** report/worklog links

Do not create new top-level groups. Do not mark an entire group complete because one subtask works.

## Update protocol for every future session

1. Read this file first.
2. Read `.ai/NEXT_TASKS.md` for the current active task only.
3. Read `.ai/AI_CONTINUITY.md` and the focused report for the owning group.
4. Check current branch HEAD before writing.
5. Work only within the active group's change boundary.
6. Update task status and evidence here; preserve chronology in `.ai/AI_WORKLOG.md`.
7. If a discovery belongs to another group, register/link it there as queued and return to the active group. Do not switch scope.
8. Update `.ai/MASTER_PROGRESS.md` and `.ai/SYSTEM_INVENTORY.md` only when the group/status boundary changes.

## Preserved historical sources

- Full pre-consolidation task queue: `.ai/archive/NEXT_TASKS_pre_registry_20261222.md`
- Detailed chronological work: `.ai/AI_WORKLOG.md`
- Cross-session technical continuity: `.ai/AI_CONTINUITY.md`
- Project-wide findings: `.ai/AI_PROJECT_CONTEXT.md`, `.ai/TECHNICAL_FINDINGS.md`
- Detailed research reports: `reports/R188607/`
- Previous checklist and historical progress: Git history and archived task queue.

The registry is a scope index, not a replacement for the underlying evidence. Preserve contradictions and corrections in the original chronological reports; do not silently rewrite history.


## G01 evidence update — 2026-12-27

Research `main` revision `b3d8e191e06aadc5932c1b74cd3066180571bceb` contains:
- `gui/lobby/lobby.gui`: two `ImageButton / EventChannelBtn` records at name offsets 2,363 and 51,103 (Blob `e953f3c82345410055149b2c73b13e2387805e8d`).
- `gui/lobby/lobbychanneldlgevent.gui`: two `ImageButton / 2025Atelier` records at offsets 19,207 and 33,651 (Blob `c6f99c6b7d252cec8d447a76006545c7e796928c`).

This supersedes the earlier resource-availability gap for the root Lobby control. It does not prove installed-package identity, duplicate selection, native pointer-to-record identity or callback registration. G01 remains the only implementation-authorized group; no Server implementation change is justified by this resource crosswalk alone. See Callback-Binding Frontier §44.8.


## G01 evidence update — 2026-12-27: EventChannelBtn native path

R188607 Client SHA-256 `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4` now proves:
- Research `gui/lobby/lobby.gui` contains two `ImageButton / EventChannelBtn` records (Blob `e953f3c82345410055149b2c73b13e2387805e8d`, offsets 2,363 and 51,103).
- Native `CTRLobbyUI` vtable slot `+0x28` is `onButtonClick` at `0x141242760`; slot `+0x80` resolves `SubLobbyFrame/EventChannelBtn` at `0x14123C0A0` and stores the control pointer at `+0xEC8`.
- Generic event broadcaster `0x140031440` iterates listener vector `+0x170/+0x178` and calls listener vtable slot `+0x28`; both CTRLobbyUI and CTREventModeChannelUI use this slot.
- The EventChannelBtn branch checks `[CTRLobbyUI+0xF40] == 9`; if not equal, it clears competing overlays, activates selector wrapper mode 2 and calls child selector builder `0x1410620D0` with mode 1.

This is static native control lookup/handler/event-interface evidence, not a live click test. The specific listener-vector insertion writer, duplicate runtime record selection and installed package resolver remain open. G01 remains the only implementation-authorized group; no Server, opcode, ACK, SQL or DB change is justified yet.


## 2026-12-27 G01 evidence update

- The Research LobbyChannelDlgEvent GUI is present at gui/lobby/lobbychanneldlgevent.gui (blob c6f99c6b7d252cec8d447a76006545c7e796928c, 33,946 bytes); do not describe the file as missing. Its two 2025Atelier ImageButton records are known, but the exact selector-row click -> TypeID47 callback edge remains unproven.
- PPVer2 ActiveIndex/GuiPrefix parsing is closed: CTREventChannel_PPVer2MainDlg reads EventChannelPPVer2Data.data, selects record 3, stores GuiPrefix/HarvestType/PuzzleKind/PGNum, and uses PGNum87 to filter fdPGNum rows in the StepReward table. See reports/R188607/R188607_EventChannelPPVer2_Configurable_Parameters.md.
- G01 remains the only active implementation group. Next investigation is the visible EventChannelBtn listener registration and the selected-row callback/listener writer; do not reopen the completed PPVer2 parser trace.


Latest verified PPVer2 GitHub commits on this branch: documentation/report commit 5564745d7bbb2602362257f7a069fa9b918c2216; acceptance-test commit 78ddef5b485b54b334ab47bd0aec5541c60e6980. Branch HEAD at verification: 78ddef5b485b54b334ab47bd0aec5541c60e6980.


## 2026-12-27 G01 callback-container boundary update

- Do not treat the CGUIControl named-control callback list at +0x1E0 (0x40-byte callable records, dispatcher slot +0x10) as the event-source listener vector at CGUIControl+0x460 / source +0x170/+0x178 (pointer records, broadcaster listener slot +0x28).
- The named-control batch contains GoBuff, GoEveryDay, GoItemLottery, Close, SkipBtn and TutorialBtn_01; EventChannelBtn not present in that bounded batch is not proof of global absence.
- The true +0x460 source constructor and +0x170/+0x178 insertion writer are still unknown. G01 remains active; no Server or DB change from this result.


## G01 evidence update — 2026-12-28 command-subscription bridge

The Client command system has two distinct routes: direct GUIButton button+0x208 CTarget lookup to vtable+0x28, and fallback CCommandID dispatch through CCommandManager+0x58 (CCommandID key to vector of generation-tagged CTarget recipients to vtable+0x08). The subscription writer is 0x1419D1D70; dispatcher is 0x1419D20B0; GUIButton fallback call is 0x1416D97DD. This closes the general ID-domain bridge but not the specific EventChannelBtn descriptor values or which route that control uses. Continue G01 from Frontier §48; no Server/protocol/DB change is justified.


## G01 evidence update — 2026-12-28 GUI factory field provenance

The generic factory 0x14002E520 generates the GUIControlID from the created control's +0x50 and writes it to context+0x10 before GUI Control Manager registration. Separately, it copies the pre-existing context+0x08 value into CGUIButton+0x208. A CTRLobbyUI owner-context+8 value could therefore be the direct CTarget ID, but the dynamic owner identity for the specific Lobby resource load is still unproven. See Frontier §49. Continue G01 only; no Server/protocol/DB modification is supported yet.


## 2026-12-28 — Direction-separated Client mapping runtime is wired

- AgentServer RX/TX resolvers now read the selected Client directory through ClientOpcodeMappingCatalog; hard-coded R187237/R188607 branches have been removed from both resolver factories. The no-profile overloads remain only as obsolete fail-fast methods, so no implicit R187237 default is possible.
- AgentServer boot validates the selected Client's four Agent map files, loads/snapshots them, and reports approved RX/TX and broad RX/TX counts from that selected data. R188607 still forces RX=true, TX=true and Broad=true after settings load.
- RoomServer now uses the same profile directory model for independent room_rx.tsv and room_tx.tsv files. Its boot check loads and validates both directions; missing or corrupt selected-profile maps cannot silently fall back to another Client.
- Both project files use wildcard Content entries to copy their own direction-specific TSV assets into protocol-maps/<ClientId>/ in the output directory.
- Exact source parity was executed against both Agent source tables and both Room translator source tables: R187237 Agent RX/TX 635/636, approved RX/TX 10/14, Room RX/TX 260/260; R188607 Agent RX/TX 725/725, approved RX/TX 1/1, Room RX/TX 260/260.
- The R188607 old 711 reshuffled-count assertion is corrected to 725; the R187237 headless acceptance has updated table census and explicit profile IDs. The isolation test now checks both Room TSV files against the exact profile source dictionaries.
- TR_CLIENT_MAPS_ROOT enables offline test/replay against an explicit root; production defaults to protocol-maps beside each executable. Map snapshots are cached for process lifetime; restart AgentServer and RoomServer after changing data.
- Verification is source/map-data parity only. No MSBuild/Release build, deployed output-folder inspection, server startup or live Client test has been run here. G01 Lobby Event remains the active feature work after this protocol infrastructure dependency.


## G01 clarification — Atelier root versus generic Event chooser (2027-01-01)

The Client GUI chain has now been separated into three distinct layers:
- Normal Lobby `EventChannelBtn` → generic `LobbyChannelDlgEvent.gui`.
- Generic chooser `2025Atelier,45,47` → TypeID47 / `CTRWinterChannel2025Dlg` → Atelier root `2025_Atelier_Lobby.gui`.
- Atelier root subdialogs `SelectMode` and `Sylinder`.

Latest Research main confirms the chooser's two serialized active `2025Atelier` ImageButton records and the catalogue row. TypeID47 UI initializer `0x14016BEB0` builds the Atelier root prefix and loads `Atelier_roominfo.txt`. The Atelier parent GUI blob contains old 2024 Nightmare child paths, despite dedicated Atelier child files existing.

**Correction to evidence wording:** the chooser ImageButton descriptor and catalogue row are present in Research; the remaining gap is the runtime visible-control registration, duplicate-record selection, selector-row callback and selected-row handoff to TypeID47. Do not describe the chooser row itself as absent. The child-route mismatch is a separate downstream defect and does not prove the Atelier root is blank. EventChannelRenewal is separate from this TypeID47 route.

Detailed synthesis: `reports/R188607/G01_Atelier_Lobby_Event_Layered_Route_Clarification_2027-01-01.md`. No Server/source/DB/Client asset changes or runtime validation were performed in this checkpoint.


## G01 evidence update — TypeID47 direct GUI loaders supersede the assumed parent-route cause (2027-01-01)

The R188607 executable SHA-256 `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4` has now been inspected at the actual loader callsites:

- `0x14016BB50` stores `gui3/2025_Atelier/Lobby/2025_Atelier_Lobby.gui` at object +0x1C8.
- `0x140D3F510` applies the strict 147 < Client manager word(+0x9788) < 150 gate, passes the path to `0x1413E1CA0`, and stores the returned root GUI at +0x30; `0x14016CCC0` calls this root loader.
- SelectMode uses an explicit `gui3/2025_Atelier/Lobby/2025_Atelier_SelectModeDlg.gui` path passed to `0x140D4DA10`; controller method `0x140D4DE80` directly invokes `0x1413E1CA0`.
- Sylinder uses an explicit `gui3/2025_Atelier/Lobby/2025_Atelier_Lobby_SylinderDlg.gui` path passed to `0x1400C46F0`, which directly invokes `0x1413E1CA0`.

The Research parent resource still contains stale 2024 Nightmare SubDlgRouteJ/N values, but the direct TypeID47 controllers have their own Atelier paths. Do not treat the stale values as the active runtime paths or patch/repack the parent resource without observing the actual Client loader result.

Installed package and runtime success remain unverified. Library `GameLauncher.zip` is only a launcher source/project and demo video, not a Client GUI pack. The Client's loader diagnostic strings identify useful failure categories. See `reports/R188607/G01_Atelier_TypeID47_Root_GUI_Load_and_Direct_Child_Controllers_2027-01-01.md`.

No Server/source/DB/Client resource changes or live test resulted from this trace.


## G01 — TypeID47 root readiness gate and MyAtelier handler (2027-01-01)

Static Client evidence now distinguishes root loading from root readiness:
- TypeID47 final vtable `0x141CDA0D0` slot +0x08 calls `0x14016CCC0`, which invokes `0x140D3F510` and then `0x140D3FFF0`.
- The root loader accepts only PartyType 148/149 from manager +0x9788 and calls the dedicated Atelier root path through `0x1413E1CA0`.
- Readiness returns true only for non-null owner +0x30 and rootUI+0x18 bit 0x2. Otherwise TypeID47 takes cleanup even if resource lookup returned a pointer.
- The MyAtelierBtn control is dispatched from the TypeID47 class's own vtable/interface route (`0x14016F630` / `0x14016F6C0`) to a dedicated dialog/controller constructor.
- Existing server traces are consistent with Atelier traffic, including collectionGroup23, but raw957/raw1280 and TodayGame raw1682 have other native callers; TX_SUBMITTED is not Client parser proof.

User confirmed the full Client and GUI set came from the official server. No asset/package gap is being assumed. No Server/DB/resource edits or runtime validation were performed. Detailed evidence: `reports/R188607/G01_Atelier_TypeID47_Callback_Gating_and_Runtime_Packet_Attribution_2027-01-01.md`.


## G01 evidence update — PartyType LOGIN_OK and pre-Lobby PartyUserInfo bootstrap (2027-01-01)

The R188607 Client parser and current Server serializer establish the intended PartyType timing:
- LOGIN_OK raw2 parser `0x1407902C0` writes a UInt16 to Client manager+0x9788, while current Server `LoginUserInfo.cs` intentionally writes zero at that slot.
- Outer Client scene-entry routine `0x1415D9890` sends PartyUserInfo Request raw957 at `0x1415DA0C8`, immediately before constructing CTRLobbyUI via `0x14123B720` at `0x1415DA10E`.
- PartyUserInfo ACK raw327/logical358 parser `0x14079CC00` writes PartyType and SubPartyType after status=0, before parsing nested event rows. R188607 Server handler resolves PartyType against active EventType and logs the intended gate value.
- TypeID47 root loader `0x140D3F510` tests PartyType 148/149 before loading the Atelier root; its own raw957 at `0x140D3F737` is only a post-load refresh.
- Remaining proof boundary is Client raw327 receipt/parsing before user click in the actual session. Require a correlated fresh-login trace/breakpoint; do not alter LOGIN_OK padding, PartyType DB, PlayerCount, Schedule or ACKs from static evidence alone.
- Detailed report: `reports/R188607/G01_Atelier_TypeID47_PartyType_Login_and_Lobby_Bootstrap_2027-01-01.md`.

EventChannelListInfo dataflow is now closed statically: CTRLobbyUI singleton+0x2D00 equals parser global 0x142B40AD0; actual state9 builder call is 0x14123F886; vtable+0x88 is cleanup, not builder. See the superseding addendum in the focused dataflow report.
