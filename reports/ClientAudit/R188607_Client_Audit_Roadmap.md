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


## Value-for-time assessment (initial, before full per-system audit)

This ranking estimates **marginal value versus effort**, not absolute importance. It is based on the 91-domain Client inventory, the current project context, and known partial Server work. It is provisional: exact effort can change after each request/ACK/DB path is traced.

Scales:
- Value: player-visible progress and number of dependent systems unlocked (1–5).
- Effort: expected analysis + implementation + regression burden (1–5; 5 is highest).
- ROI: qualitative value/effort judgement, not a measured delivery-time promise.

| Rank | Group | Value | Effort | Initial ROI | Reason / recommendation |
|---:|---|---:|---:|---|---|
| 1 | B. Lobby & Character — focus on Avatar, inventory-backed equipment, MyRoom/Costume, StatSystem | 5 | 3–4 | Very high | Immediately visible in the lobby and shared by profile, room avatar, stats, equipment and progression. Also aligns with known MyRoom/Costume regression work. Keep the scope bounded to a complete character-state vertical slice rather than every cosmetic subfeature. |
| 2 | C. Inventory & Economy — inventory ownership, item detail, equip/use lifecycle; then minimal Shop/Storage | 5 | 3–4 | Very high | Inventory is a dependency for Avatar, MyRoom, Shop, rewards, crafting and room item state. Fixing authoritative item ownership/state unlocks many later features. Split complex auction/trading/gacha/enchant systems into later tasks. |
| 3 | G. Room & Gameplay — common room lifecycle, user/avatar sync, ready/loading/start, one standard playable mode, result/reward return | 5 | 5 | High strategic value; slower | This creates the first convincing end-to-end playable loop. High effort because Room inner protocol, mode state, result and rewards must all agree. Do the shared room foundation and one mode before implementing many modes. |
| 4 | E. Missions & Progression — start with attendance, simple daily missions, collection claim and reward delivery | 4 | 2–3 | Very high quick-win potential | Often narrower than game modes and reuses account/inventory/reward infrastructure. Can provide several visible features with moderate effort once item/reward persistence is reliable. Avoid starting the entire mission framework at once. |
| 5 | A. Platform & Connection — audit/fix only missing foundation gaps | 5 | 2–3 if mostly present; 5 if broken | High prerequisite value, lower marginal value if already stable | Login, session, channel and dispatch are prerequisites for everything. The project already reaches lobby, so do not rewrite working startup/login; verify reconnect, timeout, namespace and profile correctness, then close gaps only. |
| 6 | D. Social & Community — friends/chat first, then Guild/Families/Party/GuildMatch | 4 | 4–5 | Medium | Valuable to players, but separate Community transport and independent state/DB contracts increase cost. GuildMatch is a substantial feature and should be treated as its own bounded project, not as a prerequisite for basic playability. |
| 7 | F. Events & Mini-games — event framework and one simple event before special boards/gacha | 3 | 4–5 | Low–medium | Many one-off protocols, reward rules and time windows; low reuse unless the shared event framework is understood. Talesbook is a separate version-specific feature and should not be conflated with item on/off or MyRoom. |
| 8 | H. Client Content & Support — classify Server-backed versus client-only | 2 | 2–5 | Low for Server feature progress | Rendering, input, audio and local GUI resources are not automatically Server implementation tasks. Only work on these when a concrete Server-facing dependency or compatibility blocker is proven. |

### Recommended development strategy

**Build one end-to-end playable vertical slice first:**

1. Verify existing login/session/lobby foundations; fix only demonstrated gaps.
2. Complete account/player base data and inventory ownership.
3. Complete Avatar/equipment/Costume/MyRoom/Stat state round-trip.
4. Complete shared Room lifecycle and avatar/item synchronization.
5. Make one standard game mode playable through start → finish → result → reward.
6. Add attendance/simple missions/collections using the already-working reward and inventory foundation.
7. Expand to Shop/Storage and then broader economy, social/community, additional modes and events.

This sequence is not an instruction to implement now. It is the path with the strongest compounding return: each completed layer becomes reusable by the next one.

### Quick wins versus strategic investments

- **Best likely quick wins:** bounded Attendance, simple daily mission, collection claim, profile/stat display fixes, and isolated inventory/Avatar corrections — but only after confirming the relevant Server route and DB procedure already exist.
- **Best strategic investments:** inventory/item lifecycle and shared Room lifecycle. They cost more but unlock many systems.
- **High-risk time sinks:** implementing many game modes independently before common Room sync is stable; implementing all social features before Community protocol is mapped; building event-specific one-offs without a shared event/reward model.
- **Do not count as progress:** adding opcode names, GUI placeholders, or success ACKs without correct state changes, persistence, Client receive handling and runtime validation.

### Confidence and limits

- Confidence in dependency relationships: medium to high for the broad layers (account → inventory/avatar → room → mode/results/rewards).
- Confidence in exact effort/ROI: medium-low until the per-system Client serializer, receive dispatcher, Server handler, SQL contract and regression surface are audited.
- The project already reaches lobby, so the Platform group should be treated as a gap-audit, not automatically a full rewrite.
- Existing bounded audits of MyRoom/StatSystem/GuildMatch and Shop/Inventory/Avatar routes are partial; they do not yet establish complete feature readiness.
- No system is authorized to start based on this ranking. The owner chooses the first implementation target after reviewing the analysis.
