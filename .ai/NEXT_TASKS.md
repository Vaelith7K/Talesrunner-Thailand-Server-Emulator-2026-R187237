# NEXT TASKS — R188607

Last consolidated: 2026-12-18  
Work branch: `work/r187237-room-inner-opcode-compat`

## P0 — Resume immediately: Type155 data provenance

Source of truth:
- `reports/R188607/R188607_Type155_StateContext_ConditionType_Trace.md`
- `reports/R188607/R188607_Type155_Collective_Condition_Resource_Crosswalk.md`
- `reports/R188607/R188607_Type155_Server_Mission_Emblem_Crosswalk.md`

Tasks:
1. Continue from the confirmed `0x141602530` input contract: it receives an R8 vector of 0x24-byte records and passes it to `0x141287BB0` for copying/indexing. Resolve the indirect callback/table owner for `0x141602530` (sole pointer at read-only-data VA `0x141F52A00`, file offset `0x1F51E00`), find the upstream R8 producer, and prove which packet field supplies condition type and whether Type155 (0x9B) reaches it.
2. Keep the Avatar Item cache separate: the Type-3 predicate path checks per-character item ownership using Character ID and ItemDescNum. Trace Helper Condition Type155 semantics separately; do not map Avatar Item count to mission progress.
3. Finish the recursive predicate `0x140CB7B10` branch map, including Type-4 child recursion, fallback trees and thresholds; preserve the distinction between Helper condition Type155 and Emblem metadata IDs.
4. Trace the Emblem metadata loader for `tblEmblemInfo.txt` and verify the +0x3C Item ID field and its authoritative data source.
5. Trace CClientItemList `+0x90` ConditionDesc data and separate CCollectiveAttrBuilder trees only where a consumer proves a link to Type155.
6. Server source crosswalk: `Mission.Handle_UpdateMission` has kind-15 / Type-154 Individual Record handling; `Handle_AcquireEmblem` calls `usp_emblem_AcquireEmblem` separately. `EMBLEM_EVENT_LIST_REQ` and `EMBLEM_USER_INFO_LIST_REQ` currently route to static placeholder ACKs (`UnknownPacket12/13`). Decode the Client ACK consumers before deciding whether these are the Emblem user-state source. Do not assume any of these paths is the Type155 State Map source. Inspect procedure definitions and trace the Type155 state-record producer before selecting a Server path.
7. Only then inspect authoritative Server/DB progress and Emblem acquisition writes. No Type155 implementation until source semantics and active packet path are proven.

## P1 — Lobby Event Foundation

Source: `reports/R188607/R188607_Lobby_Event_Foundation_Audit.md`

1. Prove GUI action binding / live callback path for Lobby Event / EventChannel entry. Keep `LobbyEvent`, `LobbyBtn`, `EventChannelBtn`, and `RenewalChannelBtn` distinct.
2. Resolve Event Mission Status ACK's 23-byte field semantics; 27-byte body length alone is not completion.
3. Trace fixed Lobby Quest User Info payload and verify current R188607 Client expectations.
4. Build actual request-to-handler-to-ACK and DB matrix for Lobby Event.
5. Then continue Collection Helper Foundation; logical REQ 1747 generic empty ACK needs authoritative user-data schema and progress source.

## P2 — Whole-server foundation audit

Source: `reports/R188607/R188607_Whole_Server_Architecture_Inventory.md`

1. Trace startup/session ownership across LoadBalanceServer, AgentServer, RoomServer, CommunityAgentServer and RelayServer.
2. Verify immutable profile propagation through all connection and packet bridges; locate static mutable profile state and fallback paths.
3. Generate opcode dispatch matrix from actual source references, classified real/delegated/generic-empty/ignored/unhandled.
4. For each domain, record DB reads/writes, transaction boundaries and tests.
5. Expand CI to full solution build and full applicable acceptance suite after establishing safe baseline.

## P3 — Feature completeness and verification

- Account/player data, inventory/item lifecycle, currency/economy, character/avatar/stats, social/community, room/gameplay and relay all require source-path and DB transaction audits.
- Reward Step must not be implemented by blindly reusing legacy grant SQL; prove packet parser, reward row fields and persistence owner first.
- MyRoom: consult prior investigation and retain stats support; do not make unrelated edits while resolving Type155/Event tasks.
- Finish with full Release build, acceptance tests, clean server startup, DB integration and live R188607 Client test.

## Stop conditions

- Do not ask user to repeat context already in continuity/docs.
- Do not change opcode mappings, SQL schema or production behavior based only on numeric coincidence or resource-key intersection.
- Do not introduce separate profile ports; current operating model selects one profile/server instance at a time.
- Do not report completion percentages without defining denominator and evidence threshold.
