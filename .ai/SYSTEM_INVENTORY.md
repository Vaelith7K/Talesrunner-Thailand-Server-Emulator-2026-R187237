# SYSTEM INVENTORY — R188607 Server

Last consolidated: 2026-12-22
Scope: domain inventory and audit targets; not a claim that every feature is complete.
Canonical work grouping and scope boundaries: `.ai/WORK_REGISTRY.md`.

## Service / executable topology

Repository solution includes:
- LoadBalanceServer
- AgentServer
- RoomServer
- RelayServer
- CommunityAgentServer
- LocalCommons
- TRServerSetup

Architecture baseline: `reports/R188607/R188607_Whole_Server_Architecture_Inventory.md`.
Current CI coverage is partial; the recorded Windows build job does not establish a full-solution build.

## Exactly nine primary domains

| Group | Domain | Main responsibility | Existing foundation / audit requirement |
|---|---|---|---|
| G01 | Lobby Event | Lobby Event entry, Event Channel, Event page, Type47 and event features | Existing Lobby handlers/ACKs and Type47 source traces; resolve Client gate, request/ACK/data contracts and live UI path. **Only active implementation group.** |
| G02 | Account / Player Data | Authentication, identity, character ownership, session and shared player state | Existing login/session paths; audit lifecycle, ownership, reconnect and DB transaction boundaries. |
| G03 | Inventory / Item Lifecycle | Item ownership, descriptors, inventory, equip, consume, expiry and storage | Existing item handlers/repositories; audit R188607 dispatch, descriptor mapping and authoritative writes. Type3/Type4 belong here. |
| G04 | Currency / Economy | Balances, currencies, point and spend/earn operations | Existing legacy foundation; identify writers, atomicity, rollback and synchronization. |
| G05 | Event / Reward Framework | Reusable mission conditions, event state and reward transactions | Existing mission/reward foundation; Type155, Type49 (after Client classification), Reward Step and reusable Emblem mission/reward data are registered here. Separate from G01 Event UI. |
| G06 | Character / Avatar / Stats | Character settings, Avatar, costume, MyRoom and derived stats | Existing character/MyRoom foundation; preserve stats and verify R188607 slot/save paths. |
| G07 | Social / Community | Friend, Guild, membership and community services | CommunityAgentServer and Agent handlers; audit routing, permissions, persistence and synchronization. |
| G08 | Room / Gameplay | Room lifecycle, game modes, gameplay state and results | RoomServer handlers; audit request/ACK, state transitions, results and reward handoff. |
| G09 | Platform / Protocol / Operations | Opcode/profile isolation, service bridges, Relay, startup, build and deployment | Existing profile/translation/network foundation; audit session isolation, transport and full build/deployment. |

## Ownership rules and distinctions

- R188607 is the active Client profile. R187237 is a separate compatibility profile and is not the target Client.
- Profile-specific translation/handlers must not leak across sessions.
- Lobby Event UI/Type47 is G01; reusable mission/reward engines are G05.
- Type155 condition evaluation is G05; item ownership/descriptor dependencies are G03.
- Type49 is G05 only provisionally until its exact R188607 Client behavior is proven; do not implement based on the number alone.
- MyRoom/SaveCharSetting and avatar/stat behavior are G06.
- PC Room entitlement/source is currently unproven; tentatively register under G02 until Client evidence identifies its real owner. Do not infer DB configuration.
- `EventChannelBtn` and `GoToPark_169` are separate controls.
- Emblem Event/User Info presentation is not automatically Type155 or Lobby Event.
- Collection Helper (logical REQ 1747), Collection Mission (logical REQ 1083), and Item Collection renewal are distinct protocols.
- A source handler/serializer does not prove R188607 reachability or payload compatibility.

## Audit evidence matrix

For each packet/data feature, record: owning group, Client control/callsite, raw/logical opcode, request layout, ACK layout/parser, dispatch path, handler, DB read/write, transaction boundary, tests, build evidence and live Client evidence.

Classify actual request dispatch as:
1. real domain handler,
2. delegated handler,
3. generic empty ACK,
4. ignored packet,
5. unhandled/unknown.

Detailed audit gaps and service architecture remain in the whole-server inventory report. The nine groups in this file are the only primary project domains; do not add a tenth group.
