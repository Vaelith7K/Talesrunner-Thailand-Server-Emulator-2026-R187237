# MASTER PROGRESS — TalesRunner Server Emulator

Last consolidated: 2026-12-21  
Repository: `Vaelith7K/Talesrunner-Thailand-Server-Emulator-2026-R187237`  
Branch: `work/r187237-room-inner-opcode-compat`  
Active Client profile: **R188607**

## Executive state

The project is in source adaptation and protocol-compatibility work for R188607. The server has a broad legacy foundation, but a source file or packet serializer existing does not mean the feature is correctly dispatched, persisted, or verified against the live Client. Track those evidence levels separately.

**Current resume task:** R188607 Lobby Event — 2025 Atelier Event Channel Type 47. `EventChannelBtn` → Type47 → `CTRWinterChannel2025Dlg` is source-traced; `GoToPark_169` is a separate Park control. Client activation gate consumes manager +0x9788 and accepts 148/149, but the Server LOGIN_OK field source is unresolved: the proposed TeamIndex write targeted the wrong reserve offset and has been reverted. After the gate passes, activation sends ItemCollection raw2169/inner2/theme23 and TR Auction raw2170/cmd4. ArtDrawingBtn conditionally sends the same ItemCollection raw2169/logical2177 Group23 request (inner2/theme23/flag0) when `COLLECTION_TYPE=1`; existing `LobbyHandle.Handle_ItemCollectionProtocol` already answers this theme-value path. Mission/Lottery raw2184 and TR Auction raw2170 actions remain separately source-traced with capture-only adapters where ACK/data semantics are incomplete. Next resolve the login gate field source, PointGathering response/DB contract, TR Auction data/ACK contract, then remaining Atelier controls. Type155 remains paused.

## Current foundation order

1. Cross-cutting service topology, startup/session lifecycle, profile isolation.
2. Lobby Core + Lobby Event.
3. Account / Player Data.
4. Inventory + Item Lifecycle.
5. Currency + Economy Transaction.
6. Event / Reward Framework.
7. Character / Avatar / Stat.
8. Social / Community.
9. Room / Gameplay.
10. Relay, deployment, operational hardening and full-system verification are cross-cutting gates.

Within Lobby Core + Lobby Event:
1. Event Lobby Bootstrap
2. Daily Mission / Event Status
3. Collection Helper Foundation
4. Season Pass
5. Schedule / Point / Lucky Bag
6. Consolidated changes + full build + live Client test

## Status by active workstream

| Workstream | Current state | Evidence / remaining |
|---|---|---|
| Multi-profile architecture | Per-session profile context implementation and audit exist | Continue auditing all connection/bridge paths and static mutable state; see Multi Profile Isolation Audit |
| Lobby Event Type47 | Client control route and activation request burst source-traced; login gate Server field and child protocols incomplete | EventChannelBtn → Type47 → Atelier dialog confirmed statically; gate needs +0x9788=148/149 but no valid Server field patch. Activation sends raw2169 ItemCollection and raw2170 TR Auction. ArtDrawing conditionally sends raw2169 ItemCollection Group23 and is already served by the existing theme-value path. PointGathering/TR Auction response contracts and login gate source remain open; no build/live-client verification |
| Daily Mission | First-request per-account initialization path implemented | Static acceptance assertions added; execution/build/DB/live-client verification not performed |
| Event Mission Status | Defensive malformed-request guard implemented | ACK body length constrained to 27 bytes; 23-byte field semantics unknown |
| Collection Helper | Incomplete foundation | REQ 1747 still generic empty ACK; do not conflate with Collection Mission REQ 1083 |
| Type155 | Paused / historical workstream | Client evaluator and prior Server authority gap are documented; resume only after the active Lobby Event / Type 47 task is completed or explicitly reprioritized |
| Reward Step | Not implemented | ACK framing partially traced; grant/persistence transaction and trailing record fields unresolved |
| MyRoom | Historical priority and prior investigations exist | Do not assume complete; consult project history/focused MyRoom reports before touching |
| Inventory / Item lifecycle | Existing legacy source handlers exist | Must inventory actual R188607 dispatch reachability, DB writes and client verification |
| Currency / Economy | Existing legacy source foundation | Transaction correctness and R188607 compatibility need audit |
| Character / Avatar / Stat | Existing legacy source foundation and historical MyRoom/stat work | Preserve stat support; verify item-slot and profile-specific paths |
| Social / Community | Community service exists | Full handler/data/persistence inventory still required |
| Room / Gameplay | RoomServer and packet handlers exist | Full protocol coverage and R188607 runtime verification still required |
| Build / CI / deployment | Partial workflow coverage | Existing CI does not establish full solution build; expand after baseline audit |

## Verification rules

Use explicit labels:
- **Static analysis:** source/binary/resource inspection only.
- **Source assertions:** tests/scripts added but not necessarily executed.
- **Test executed:** include command and observed result.
- **Build verified:** identify exact configuration and successful output.
- **DB/runtime verified:** actual DB/server run evidence.
- **Live Client verified:** actual R188607 interaction evidence.

Current 2026-12-18 changes are source-level implementations plus static acceptance assertions unless a later worklog entry explicitly records stronger evidence. Do not claim complete systems from partial subcomponents.

## Canonical detail reports

- Whole server inventory: `reports/R188607/R188607_Whole_Server_Architecture_Inventory.md`
- Multi-profile: `reports/R188607/R188607_Multi_Profile_Isolation_Audit.md`
- Lobby Event foundation: `reports/R188607/R188607_Lobby_Event_Foundation_Audit.md`
- Atelier Type 47 control separation: `reports/R188607/R188607_Lobby_Event_Control_Separation_Type47.md`
- Type155 primary: `reports/R188607/R188607_Type155_StateContext_ConditionType_Trace.md`
- Type155 resource crosswalk: `reports/R188607/R188607_Type155_Collective_Condition_Resource_Crosswalk.md`
- Chronology: `.ai/AI_WORKLOG.md`

## Continuation

Read `.ai/AI_CONTINUITY.md` first. Then open only the focused report for the active task. Update this dashboard only when a meaningful status/evidence boundary changes.
