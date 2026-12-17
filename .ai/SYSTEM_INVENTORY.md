# SYSTEM INVENTORY — R188607 Server

Last consolidated: 2026-12-18  
Scope: domain-level inventory and audit targets, not a claim that every feature is complete.

## Service / executable topology

Repository solution includes:
- LoadBalanceServer
- AgentServer
- RoomServer
- RelayServer
- CommunityAgentServer
- LocalCommons
- TRServerSetup

The architecture inventory and README describe the service layout and Windows/.NET Framework 4.8/MariaDB baseline. Current CI coverage is partial: the recorded Windows build job builds AgentServer and RoomServer, not the complete solution. Inspect actual startup and connection ownership before changing cross-service behavior.

## Domain inventory

| Domain | Main responsibility | Existing source/foundation | Audit requirement |
|---|---|---|---|
| Protocol / Profiles | Opcode tables, translation, packet dispatch | R188607 and R187237 profile tables/translators; per-session profile work | Prove profile context survives every connection/bridge and handlers do not share mutable profile state |
| Login / Account | Authentication, account/session setup | Agent login and session paths | Trace account identity, session lifecycle, reconnect, failure paths and DB transaction |
| Lobby Core | Lobby bootstrap, user info, quest/event notifications | Multiple lobby ACK serializers and handlers | Map every Client request/response and verify GUI entry path |
| Lobby Event | Event list, daily/event mission, event status | Dynamic active Quest Event Type Notify; malformed Event Status guard | Event Status ACK field semantics; fixed lobby quest user info; manual EventChannel GUI binding |
| Collection Helper | Helper mission categories/steps/progress/reward | Separate legacy collection systems; current Helper REQ 1747 generic ACK | Find authoritative Helper schema and user-progress source; do not substitute Collection Mission |
| Type155 condition | “Acquire %d titles” Helper predicate | Client static disassembly and resource crosswalk | Find global condition registry writer and runtime +0xB0 object producer |
| Reward Step | Claim Helper step rewards | Client ACK consumer trace; legacy 20-byte row serializer reference | Prove packet parser/header/trailing fields and authoritative grant transaction |
| Account / Player Data | Character lists, settings, user state | Existing DB procedures and account handlers | Build per-request read/write matrix and transaction ownership |
| Inventory / Item Lifecycle | Item ownership, equip, consume, toggle | Existing item serializers/handlers and DB paths | Audit opcode reachability, item ownership persistence, slot mapping, profile translation |
| Currency / Economy | Point/currency balances and spending | Existing legacy foundation | Identify all balance writers, atomicity, rollback and audit log behavior |
| Character / Avatar / Stats | Character settings, equipment, costume, derived stats | MyRoom and character packet foundation | Preserve stats; validate normal/costume slot paths and R188607 item descriptors |
| Social / Community | Guild, friends, community features | CommunityAgentServer and Agent handlers | Trace service routing, persistence, permissions and profile context |
| Room / Gameplay | Room lifecycle, player state, game result | RoomServer packet handlers | Map request/ACK pairs, state transitions, gameplay result writes and room/agent bridge |
| Relay / Network | Client relay and inter-service traffic | RelayServer and network bridge source | Validate session routing, packet framing, reconnect and failure handling |
| Operations / Setup | Configuration, startup, build/deploy | Settings and TRServerSetup | Full solution build, clean install, config validation, logs and recovery |

## Key distinctions to preserve

- R188607 is the active Client profile. R187237 remains a separate compatibility profile.
- Profile-specific opcode translation/handlers must not leak across sessions.
- One selected profile/server instance is the intended operating model; do not invent separate profile ports.
- Collection Helper (logical REQ 1747), Collection Mission (logical REQ 1083), and Item Collection renewal are distinct protocols.
- Event Mission Status is not the same as Lobby Quest Event Type Notify.
- Helper Condition Type 155 is not Emblem identifier 155.
- A handler/serializer existing in source is not proof it is reachable or compatible with R188607.

## Audit coverage gaps

The architecture audit explicitly notes that filenames alone cannot prove dispatch reachability or payload correctness. Next broad inventory should be generated from actual request dispatch references and classify each request as:
1. real domain handler,
2. delegated handler,
3. generic empty ACK,
4. ignored packet,
5. unhandled/unknown.

For each entry record: profile, raw/logical opcode, request layout evidence, ACK layout evidence, DB read/write, transaction boundary, test coverage, build coverage, runtime/live-client evidence.

Detailed architecture baseline: `reports/R188607/R188607_Whole_Server_Architecture_Inventory.md`.
