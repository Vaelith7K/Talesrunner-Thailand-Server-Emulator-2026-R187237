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
