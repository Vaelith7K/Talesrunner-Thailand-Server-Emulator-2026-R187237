# MASTER PROGRESS — TalesRunner Server Emulator

Last consolidated: 2026-12-21  
Repository: `Vaelith7K/Talesrunner-Thailand-Server-Emulator-2026-R187237`  
Branch: `work/r187237-room-inner-opcode-compat`  
Active Client profile: **R188607**

## Executive state

The project is in source adaptation and protocol-compatibility work for R188607. The server has a broad legacy foundation, but a source file or packet serializer existing does not mean the feature is correctly dispatched, persisted, or verified against the live Client. Track those evidence levels separately.

**Current resume task:** R188607 Lobby Event — 2025 Atelier Event Channel Type 47. `EventChannelBtn` → Type47 → `CTRWinterChannel2025Dlg` is source-traced; `GoToPark_169` is a separate Park control. Client activation gate consumes manager +0x9788 and accepts 148/149, but the Server LOGIN_OK field source is unresolved; the proposed TeamIndex write targeted the wrong reserve offset and has been reverted. After gate pass, activation sends ItemCollection raw2169/inner2/theme23 and TR Auction raw2170/cmd4. ArtDrawing and MyAtelier Group23 read actions use existing ItemCollection theme-value handling; MyAtelier GetBtn sends raw2169/inner6 and now has a ProfileId=R188607 capture-only guard because Client expects EVENT_REWARD_ACK inner7, not generic ACK5. CollectionType187 reward source/transaction and ACK7 rows remain unresolved. Mission/Lottery raw2184 and TR Auction raw2170 are also capture-only. Next resolve the MyAtelier individual reward source/ACK, PointGathering response contract, TR Auction data/ACK contract, and LOGIN_OK gate field. Type155 remains paused.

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
| Lobby Event Type47 | Control/activation path source-traced; several feature requests mapped; MyAtelier individual reward fail-closed guard added | EventChannelBtn → Type47 → Atelier confirmed. Gate needs +0x9788=148/149 but Server field source open. Activation raw2169 ItemCollection/theme23 + raw2170 TR Auction/cmd4. ArtDrawing + MyAtelier Group23 reads use existing theme-value path. MyAtelier GetBtn raw2169/inner6 is intercepted; Client expects ACK7 status/count/reward pairs, but CollectionType187 reward transaction/data source is unknown. PointGathering/TR Auction also capture-only. No build/live-client verification |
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
