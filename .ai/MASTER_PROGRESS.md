# MASTER PROGRESS — TalesRunner Server Emulator

Last consolidated: 2026-12-22
Repository: `Vaelith7K/Talesrunner-Thailand-Server-Emulator-2026-R187237`
Branch: `work/r187237-room-inner-opcode-compat`
Active Client profile: **R188607**

## Canonical work organization

The project is organized into exactly **nine primary work groups**. The canonical scope/ownership register is `.ai/WORK_REGISTRY.md`; the only active implementation queue is `.ai/NEXT_TASKS.md`.

**Current execution priority: G01 — Lobby Event.** G02–G09 are registered scope groups, not parallel active implementation queues. Type155, Type49, MyRoom, PC Room, Emblem and other named topics remain preserved as owned sub-work under their group; they are not deleted, but they must not divert work from G01.

## Nine primary groups

1. G01 Lobby Event — ACTIVE; work first.
2. G02 Account / Player Data — queued.
3. G03 Inventory / Item Lifecycle — queued.
4. G04 Currency / Economy — queued.
5. G05 Event / Reward Framework — queued.
6. G06 Character / Avatar / Stats — queued.
7. G07 Social / Community — queued.
8. G08 Room / Gameplay — queued.
9. G09 Platform / Protocol / Operations — queued.

## G01 current technical state

- Type47 control path source-traced: `EventChannelBtn` → selector population/selection → Type47 factory → `CTRWinterChannel2025Dlg`.
- `GoToPark_169` is a separate Park control; never conflate it with Event Channel.
- Client PartyType gate is `0x140D3F510`, comparing manager +0x9788 against 147/150 from packed `0x00960093` bounds; `0x140D3FFF0` is a separate flag gate. Current Server LOGIN_OK supplies UInt16 zero at +0x9788 after the variable CoupleInfo name; it does not carry Account.PartyType. Account.PartyType comes from `usp_login.partyType` unless a positive latest persisted `fdPartyType` overrides it. Successful PartyUserInfo and PartyJoin ACK parsers can overwrite the Client field; R188607 diagnostics tag each confirmed matching Server send path. See Type47 gate parameter report §11.
- After gate pass, activation sends raw2169 / ItemCollection inner2 theme23 flag0 and raw2170 / TR Auction command4.
- ArtDrawing and Group23 read requests use the existing ItemCollection theme-value path.
- My Atelier GetBtn sends raw2169/inner6; Client expects inner7 EVENT_REWARD_ACK. Server has a ProfileId=R188607 capture-only guard; reward source/transaction/ACK semantics remain unresolved.
- PointGathering raw2184 and TR Auction raw2170 remain capture-only where contracts are incomplete.
- No full Build/live Client completion is claimed.

## Other group state (registered, not active)

| Group | Known work owned by group | Execution state |
|---|---|---|
| G02 Account / Player Data | Account/session/player state; PC Room entitlement source pending ownership proof | Queued |
| G03 Inventory / Item Lifecycle | Type3/Type4, item descriptor crosswalk, inventory ownership/lifecycle | Queued |
| G04 Currency / Economy | Currency/point balances, spend/earn transactions | Queued |
| G05 Event / Reward Framework | Type155 authoritative condition, Type49 pending Client classification, Reward Step, reusable reward/Emblem mission data | Queued |
| G06 Character / Avatar / Stats | MyRoom, SaveCharSetting, costume, avatar and stat preservation | Queued |
| G07 Social / Community | Friend, Guild, community membership and routing | Queued |
| G08 Room / Gameplay | Room lifecycle, game modes, results, Park navigation only if proven part of this domain | Queued |
| G09 Platform / Protocol / Operations | Profile isolation, opcode/transport infrastructure, Relay, startup, CI/deployment | Queued |

## Verification rules

Use explicit labels:
- Static analysis
- Source inspection / source assertions
- Test executed (include command and observed result)
- Build verified (exact configuration and output)
- DB/runtime verified
- Live R188607 Client verified

A handler or serializer existing in source is not proof of reachability or compatibility. Do not report completion percentages without a defined denominator and evidence threshold.

## Canonical detail sources

- Scope and task ownership: `.ai/WORK_REGISTRY.md`
- Active tasks: `.ai/NEXT_TASKS.md`
- Whole server inventory: `reports/R188607/R188607_Whole_Server_Architecture_Inventory.md`
- Multi-profile: `reports/R188607/R188607_Multi_Profile_Isolation_Audit.md`
- Lobby Event foundation: `reports/R188607/R188607_Lobby_Event_Foundation_Audit.md`
- Type47 control separation: `reports/R188607/R188607_Lobby_Event_Control_Separation_Type47.md`
- Detailed chronological work: `.ai/AI_WORKLOG.md`
- Cross-session technical continuity: `.ai/AI_CONTINUITY.md`
- Previous detailed task queue (preserved): `.ai/archive/NEXT_TASKS_pre_registry_20261222.md`

## Session startup

Read `.ai/WORK_REGISTRY.md` first, then `.ai/NEXT_TASKS.md`, then `.ai/AI_CONTINUITY.md` and the focused G01 report. Check branch HEAD before every write. Work only on G01 until it passes its acceptance gates or the user explicitly changes priority.
