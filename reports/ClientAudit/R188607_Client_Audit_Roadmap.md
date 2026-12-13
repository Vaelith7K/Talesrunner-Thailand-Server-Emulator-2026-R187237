# R188607 Client Audit — Analysis and Development Dependency Roadmap

## Fixed scope

- Primary Client: R188607, SHA-256 `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`.
- Comparison Client: R187237, SHA-256 `caa4328d361ede1756525f198a17c5834a78d0f9ae6354213b96580fc1f95922`.
- Project/repository remains R187237. The active Client compatibility profile is R188607.
- This is an analysis plan only. No feature implementation is authorized by this document.

## Analysis workflow required for every system

For each system in `R188607_Client_System_Inventory.md`, record:

1. UI entry point and Client resource names.
2. Client request serializer: function/class, outer opcode, inner protocol/subcommand, exact field order/width/count rules.
3. Transport and namespace: Agent outer, Room inner, Community, Relay, UDP, or local-only.
4. Client receive dispatcher: exact switch/case and ACK/notify body parser.
5. Client state effects: which manager/model/UI state changes after success and failure.
6. Server counterpart: RX mapping, dispatcher, handler, TX packet class and profile-specific wire number.
7. Persistence contract: stored procedure/table/data fields, only when Client evidence and existing Server contract support it.
8. Error, timeout, reconnect, and edge cases.
9. Evidence level: binary disassembly, symbols/resources, opcode CSV, packet capture, source trace, DB evidence, or runtime test.
10. Test cases and acceptance criteria.

A system is marked **Analyzed** only when request and response paths, state changes, failures, dependencies, and Server counterpart have been accounted for. Opcode-name discovery alone is **Inventory-confirmed**, not Analyzed.

## Dependency-first development sequence (proposal, not an instruction to start)

| Order | Foundation / workstream | Depends on | Why it is foundational |
|---:|---|---|---|
| 0 | Version/profile and namespace correctness | None | Every raw opcode and serializer is profile-specific; Agent, Room, Community, Relay and UDP must not be conflated. |
| 1 | Startup, authentication, session, server discovery, network dispatch | 0 | No other Server-backed system is usable without a stable session and correct packet routing. |
| 2 | Account/player base data, inventory and item ownership | 1 | Avatar, MyRoom, shop, progression and social display depend on consistent account/item state. |
| 3 | Avatar, equipment, Costume Mode, MyRoom, StatSystem, avatar lock/dye | 2 | Character appearance and stats are shared dependencies for lobby and room presentation. |
| 4 | Lobby, channel, room lifecycle, room user sync, ready/loading/start | 1–3 | Establishes the common path into multiplayer gameplay. |
| 5 | Core item use/equip, active/assist items, room synchronization, results/rewards | 2–4 | Connects persistent item state to actual in-room behavior. |
| 6 | Shop, currency, gifts, storage, trade, auction, crafting, enhancement | 2 | Economy operations require authoritative inventory and item lifecycle. |
| 7 | Community/social: friends, chat, messages, guild, family, couple, party | 1–2 | Social features depend on account identity and the separate Community transport. |
| 8 | Missions, quests, attendance, collections, archives, emblems, level progression | 1–2 | Progression/reward systems rely on reliable account and inventory persistence. |
| 9 | Standard game modes and room-inner protocol families | 4–5 | Individual modes can be developed after shared room synchronization is stable. |
| 10 | Advanced modes: Assault, Anubis, Chaos, Dungeon, Nightmare, Tower, Guild Arena | 4–5, 9 | These reuse room lifecycle but add complex mode-specific state and object protocols. |
| 11 | Park, Farm, Fishing, Animal Racing, MapCraft and user-generated content | 1–5 | These have specialized room/object/resource flows and sometimes Community or file-transfer dependencies. |
| 12 | Events, seasonal systems, mini-games, boards, lotteries and special rewards | 2, 6, 8, 9 | They reuse account, economy, progression and sometimes room/game-mode infrastructure. |
| 13 | Cross-system hardening, load/reconnect, abuse controls and full regression | All selected systems | Verifies interactions and prevents a feature fix from regressing unrelated systems. |

The owner chooses which workstream to implement and when. The table expresses technical dependencies, not priority approval.

## Analysis batches

| Batch | Systems | Deliverable |
|---|---|---|
| A | Platform, login, network, session, lobby, channels | Connection and lobby sequence diagram plus complete packet matrix |
| B | Player data, inventory, avatar, MyRoom, Costume, StatSystem, item state | Character-state lifecycle and persistence map |
| C | Room lifecycle, room sync, core gameplay and results | Room request/notify/ACK state machine |
| D | Shop, economy, storage, trade, crafting, enhancement | Item/currency transaction map |
| E | Community, friends, chat, guild, family, couple, party | Community transport and social-state map |
| F | Missions, quests, collections, attendance, progression | Progress/reward dependency graph |
| G | Game modes, park, farm, fishing, pets, user maps | Mode-by-mode protocol catalog |
| H | Events, seasonal features, boards and mini-games | Event protocol and reward matrix |
| I | Cross-system reconciliation | Server coverage matrix, unknowns register, owner-facing development order |

## Deliverables to complete before implementation begins

- [ ] System inventory updated with all discovered Client modules and aliases.
- [ ] Packet matrix for all Agent outer opcodes.
- [ ] Packet matrix for all Room inner opcodes.
- [ ] Separate Community / Relay / UDP protocol matrices.
- [ ] Client request serializer and receive-dispatcher evidence for every system.
- [ ] Server counterpart matrix: mapped, dispatched, implemented, stubbed, missing, or conflicting.
- [ ] DB / stored-procedure dependency matrix.
- [ ] Dependency graph and test/acceptance criteria per system.
- [ ] Explicit list of unknowns that require a capture or runtime Client test.
- [ ] Final owner-facing system list and proposed development sequence.

## Non-goals and safeguards

- Do not change production C# handlers, opcode mappings, SQL procedures, or runtime settings during the inventory phase.
- Do not infer packet body semantics from opcode names or width signatures alone.
- Do not use generic item on/off, Talesbook backgrounds, Shop behavior, or items 58018/58019 as MyRoom evidence.
- Do not claim a system works because the Client has a GUI resource or packet name.
- Do not use R187237 opcode numbers as R188607 wire numbers.
- Do not mark runtime compatibility as verified without a real Client/server test.


## Foundation Win → Quick Win priority (owner-approved direction, 2026-12-13)

The owner selected a dependency-first strategy: prioritize **Foundation Wins that unlock the largest number of Quick Wins**, then implement the Quick Wins that become reachable. This replaces the earlier standalone ROI ranking as the active planning order. It is a planning decision only; it does not authorize feature implementation.

### Priority order: foundations ranked by downstream unlock value

| Rank | Foundation workstream | Main foundation delivered | Quick Wins / systems unlocked |
|---:|---|---|---|
| 1 | **Lobby Core + Lobby Event** | Reliable Lobby navigation, Event UI entry/routing, Event list/detail data path, and Client-to-Server request/response flow for Event pages | Auction entry from Lobby Event, Event Board, Event Reward entry points, and other features whose R188607 UI is reached through Lobby/Event |
| 2 | **Account / Player Data** | Stable account identity, session-bound player state, player-data loading, authorization and shared DB access contracts | Attendance, Missions, Collections, Event participation, and account-scoped Auction state |
| 3 | **Inventory + Item Lifecycle** | Authoritative item ownership, item identity/state, validation, add/remove/move/expire, and reward delivery | Auction listing/settlement, Shop, Storage, Event/Mission/Collection rewards, and item exchange flows |
| 4 | **Currency + Economy Transactions** | Authoritative balance changes, debit/credit, transaction boundaries, duplicate-request protection, and Inventory coordination | Auction bid/buyout/refund, Shop purchases, Event exchange, and paid item operations |
| 5 | **Event / Reward Framework** | Event availability/schedule, participation state, claim validation/history, and reward delivery into Inventory/Currency | Attendance events, daily/limited-time events, Event Missions, Collection campaigns, and reusable reward claims |
| 6 | **Character / Avatar / Stat Foundation** | Character state, equipment, Costume, stat calculation, avatar synchronization, and MyRoom integration | Profile/Avatar display, Costume, character collection and other character-state features |
| 7 | **Social / Community Foundation** | Community transport and player relationship state for friends, guild, invitations and membership | Friend features, Guild information/events, party and guild-dependent event features |
| 8 | **Room / Gameplay Foundation** | Common room lifecycle, player/avatar sync, mode lifecycle, results and reward return | Room features, match modes, gameplay missions and post-match rewards |

The ranking is based on how many downstream features each foundation can unlock, reuse across systems, and whether the R188607 Client has an actual entry path. It is a strategic ordering, not a measured time estimate. Work within a foundation must still be split into auditable, testable increments.

### Auction as the dependency example

Auction is a Quick Win candidate only after its actual R188607 Client entry path and Server contracts are confirmed. The owner specifically identified that the new Client exposes Auction through the **Lobby Event UI**. Therefore the sequence is:

1. Make Lobby Core navigation and Lobby Event UI entry work.
2. Trace and implement the Event-to-Auction Client request/response route.
3. Ensure Account / Player Data and authorization are available.
4. Ensure Inventory ownership and item lifecycle support listing and settlement.
5. Ensure Currency / Economy transactions support bid, buyout, debit, credit and refund safely.
6. Implement and validate Auction operations: schedule/listing, bid, buyout, history and item/currency settlement, according to the actual Client protocol.

Do not implement Auction as an isolated backend feature while the Client cannot reach it through its Lobby Event UI. Do not assume that an opcode name alone proves the UI entry flow or packet body.

### Execution policy

- Complete a foundation only to the level needed to unlock its dependent Quick Wins; avoid broad rewrites of already-working paths.
- After each foundation, select the highest-value reachable Quick Win and complete its Client UI → serializer → transport → Server dispatch/handler → persistence/state → ACK/Client state path.
- Reuse shared services and transaction boundaries rather than creating feature-specific copies.
- Verify actual R188607 Client entry points and namespace (Agent, Room, Community, Relay or UDP) before changing Server code.
- Preserve the separation between Lobby Event, generic item on/off, Talesbook and MyRoom. Items 58018/58019 and Talesbook backgrounds are not MyRoom evidence.
- Mark a feature complete only after Release build, relevant DB verification and real Client/runtime acceptance are performed and recorded. Static inspection alone is not runtime proof.

### First execution target and current authorization boundary

**First Foundation Win: Lobby Core + Lobby Event.**

The owner approved the priority order and explicitly authorized work on this first foundation on 2026-12-13. The initial source/binary audit is recorded in [R188607 Lobby Event Foundation Audit](../R188607/R188607_Lobby_Event_Foundation_Audit.md). Continue implementation as exact Client request/ACK contracts are recovered; do not guess packet layouts or add empty success ACKs. This authorization applies to Lobby Core + Lobby Event and its necessary dependencies, not unrelated systems.

### Confidence and limits

- Confidence in the broad dependency ordering: medium; it is a planning model and must be refined by exact Client entry paths and Server/DB audits.
- Confidence in exact effort and calendar time: not estimated. No measured implementation durations are available.
- The project already reaches Lobby, so Platform/login work remains a gap-audit unless a concrete blocker is found.
- Existing partial audits do not establish complete Lobby Event or Auction readiness.
- No Release build, live Client test, or production feature implementation is claimed by this planning update.


## Current Foundation Win execution status — 2026-12-13

- Owner explicitly authorized starting Lobby Core + Lobby Event work.
- First static source/binary audit is committed: `reports/R188607/R188607_Lobby_Event_Foundation_Audit.md`.
- Confirmed R188607 Client resources for `EventChannelRenewalUI` and the direct Auction System UI. The Server currently has no R188607 name-matched mappings or dedicated dispatch for `eServer_EVENT_CHANNEL_*` and direct `eServer_AUCTION_*` families.
- Confirmed raw 2170 `eServer_TR_Auction_PROTOCOL` is currently left untranslated and collides with logical 2170 `eServer_THANK_OFFERING_PROTOCOL`; keep TR Auction, direct Auction System and Nickname Auction separate.
- Existing Lobby Quest / Quest Event and Competition Event / Season Channel handlers are not proof that EventChannelRenewal works.
- No production code or SQL changed in this audit. Exact EventChannelRenewal bootstrap and direct Auction serializers/ACK parsers remain the next reverse-engineering task; no Release build or live Client test was performed.
