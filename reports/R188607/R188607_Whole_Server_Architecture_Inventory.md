# R188607 Whole-Server Architecture Inventory — 2026-12-17

## Purpose and scope

This is a repository-wide structural inventory, not a feature-completion claim. It deliberately covers all seven solution projects and the cross-service boundaries. File counts indicate source surface only; they do not indicate working features.

## Repository baseline

- Repository: `Vaelith7K/Talesrunner-Thailand-Server-Emulator-2026-R187237`
- Branch: `work/r187237-room-inner-opcode-compat`
- Inspected HEAD: `7da30275a9d1a8ce60a5543403fa5ad1521abc47`
- Recursive Git tree: 2,493 entries; not truncated.
- Solution projects: 7.
- C# source files across the seven projects: 1,682.
- Test/support files under `tools/tests`: 67.
- SQL files: 5 (2 database migrations and 3 SQL evidence files under reports).
- Report files: 307.
- These counts are structural inventory only; no percentages of functional readiness are inferred.

## Project topology and source surface

| Project | Files | C# files | Responsibility / observed surface |
|---|---:|---:|---|
| AgentServer | 1,036 | 1,031 | Client sessions, outer protocol, login/lobby, player state, inventory/shop/economy, missions/events, social/guild/farm, Agent↔Room integration |
| RoomServer | 502 | 499 | Inner room protocol, room lifecycle, player/game state, maps/modes, item interactions, rewards, Agent↔Room service |
| CommunityAgentServer | 43 | 41 | Community connection and packet surface |
| LoadBalanceServer | 39 | 37 | Client-facing entry, hash/connection admission and Agent routing |
| RelayServer | 49 | 47 | TCP/UDP relay registration, client/agent association and UDP handling |
| LocalCommons | 25 | 24 | Shared network primitives, packet reader/writer, logging, utilities |
| TRServerSetup | 5 | 3 | Windows setup UI and setup engine for runtime/database configuration |

AgentServer's largest source groups include 550 packet-send serializers, 64 packet handlers, 58 TRCommon files, 44 item-structure files, 35 holders, 33 RoomServer bridge files, and 29 opcode/profile files.

RoomServer's largest source groups include 234 packet-send serializers, 54 TRCommon files, 29 item-structure files, 19 holders, 15 packet files, and 7 opcode translator files.

## Cross-cutting architecture already present

- AgentServer has distinct R188607 and R187237 outer opcode tables and a ProtocolProfile selector.
- RoomServer has distinct R188607 and R187237 inner opcode translators.
- README states the profile is selected with `ClientProfileId`; AgentServer and RoomServer must use matching settings.
- Existing mapping infrastructure is not equivalent to complete packet support. Broad mapping is explicitly compatibility-test mode, not proof of body parsing, state mutation, persistence, or correct ACKs.
- The source has a multi-process topology: LoadBalanceServer → AgentServer, with CommunityAgentServer and RelayServer as separate services, and AgentServer↔RoomServer packet bridges.
- LocalCommons is compiled into multiple projects (the project files include its sources directly), so shared low-level code is not automatically evidence of a shared profile handler.

## Domain coverage map to drive the next audit

| Domain | Primary code surfaces to audit | Required end-to-end proof |
|---|---|---|
| Startup / admission / login | LoadBalanceServer, AgentServer connection/session, hash checks, account holders, DB init | connect → authenticate → allocate session → account/player load → disconnect/relogin cleanup |
| Profile / protocol | AgentServer ProtocolProfile + outer table; RoomServer inner translator; dispatchers and serializers | profile selection isolated per connection; profile-specific RX/dispatch/parser/ACK/TX; no cross-profile handler fallback/state |
| Lobby / navigation | AgentServer lobby packet handlers, lobby bootstrap senders, event entry | complete initial data sequence, UI entry/detail navigation and correct empty/error states |
| Account / player data | AccountHolder, user structures, DB procedures and login pipeline | consistent load/save, identity ownership, transaction boundaries and reconnect |
| Inventory / item lifecycle | ItemHolder, item structures, inventory handlers, storage/equip, DB procedures | list, add/remove, move, equip/unequip, expiry, attributes and rollback consistency |
| Currency / economy / shop | shop handlers/holders, cash/point ACKs, exchange/cube/capsule, DB procedures | atomic debit/credit, duplicate-request safety, stock/price validation and persistence |
| Event / reward | MissionHolder/Manager, event holders, attendance/daily mission, reward senders | bootstrap/status/progress/claim/notify, eligibility, idempotent reward transaction |
| Character / avatar / stats / MyRoom | avatar/stat handlers, MyRoom flows, profile/avatar DB routines | equipped state, stat recalculation, save/reload roundtrip, slot and costume invariants |
| Social / community | CommunityAgentServer plus Agent friend/message/guild/family handlers | cross-service routing, membership/privacy checks, durable state and reconnect |
| Room / gameplay | RoomServer dispatch, room holders, mode/map/item/game reward structures | create/join/ready/start/end, synchronization, authoritative result and reward settlement |
| Relay / transport | RelayServer TCP/UDP, Agent relay bridge, LoadBalanceServer | registration, endpoint exchange, heartbeat, disconnect/reconnect and packet routing |
| Operations / deployment | TRServerSetup, settings/config, build scripts, runtime bundle | clean install/upgrade, safe migration, secrets handling, startup order, health/logging |

## Important findings from current repository configuration

1. The checked-in GitHub Actions workflow `.github/workflows/r187237-room-compat-build.yml` is manually triggered (`workflow_dispatch`).
2. Its static-validation job runs a selected list of Node acceptance tests; it is not the full 67-file test inventory.
3. Its Windows build job builds RoomServer and AgentServer only. It does not build CommunityAgentServer, LoadBalanceServer, RelayServer, LocalCommons as an independent project, or TRServerSetup as a complete solution build.
4. README describes a full solution MSBuild command, but a current successful full-solution Release run was not established in this inspection.
5. The database tree contains only two migration SQL files at the database migration location. Three additional SQL files are report evidence/repair artifacts, not a comprehensive clean-install schema migration set.
6. The repository has many domain-specific serializers and handlers, but names/files alone do not establish dispatch reachability, payload correctness, persistence, or live Client behavior.
7. No distinct `Profile.*Handler` file naming convention was found in the tree-name scan. This is not proof profile separation is absent; the next audit must inspect actual dispatcher construction and handler resolution paths, including session-scoped profile ownership.

## Engineering order — whole-server view

The existing Foundation priority remains the delivery order, but the audit and architecture model cover the whole server:

1. Cross-cutting service topology, startup, session lifecycle and profile isolation.
2. Lobby Core + Lobby Event.
3. Account / Player Data.
4. Inventory + Item Lifecycle.
5. Currency + Economy Transaction.
6. Event / Reward Framework.
7. Character / Avatar / Stat.
8. Social / Community.
9. Room / Gameplay.
10. Relay, deployment, operational hardening and full-system verification are cross-cutting gates throughout, not postponed bolt-ons.

Within Lobby Core + Lobby Event, preserve the accepted order:
1. Event Lobby Bootstrap
2. Daily Mission / Event Status
3. Collection Helper Foundation
4. Season Pass
5. Schedule / Point / Lucky Bag
6. Consolidated changes + full build + live Client test

Type155/Emblem remains one bounded part of Collection Helper Foundation, not a standalone top-level workstream.

## Next implementation-oriented audit batch

The next batch must inspect source-level execution paths, not continue broad binary reverse engineering:

- Trace process startup and connection ownership across LoadBalanceServer, AgentServer, RoomServer, CommunityAgentServer and RelayServer.
- Trace profile creation and immutable profile propagation through every connection and packet bridge; identify any shared handler instance, static mutable profile state, or fallback path.
- Build a dispatcher-to-handler inventory from actual source references for all outer and inner request opcodes; distinguish real handler, delegated handler, generic empty ACK, ignored packet, and unhandled path.
- For each domain, record whether DB read/write and transaction paths exist, plus test coverage and build coverage.
- Convert confirmed, high-confidence defects into source changes and focused tests in coherent batches.
- Expand the Windows CI gate to build the complete solution and run the full applicable acceptance suite once the current source audit establishes a safe baseline.

## Verification boundary

This report was generated from the Git tree, project files, README, current work log and checked-in workflow at the inspected HEAD. It does not claim any new C# behavior, database behavior, successful build, server startup, or live R188607 Client test. Those must be separately evidenced.
