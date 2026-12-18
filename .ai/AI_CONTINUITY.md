# AI Continuity — R188607

> Compact resume pointer. Read this file first; load only the active workstream's report. GitHub is the project memory/archive.

## Project identity
- Repo: `Vaelith7K/Talesrunner-Thailand-Server-Emulator-2026-R187237`
- Branch: `work/r187237-room-inner-opcode-compat`
- Active target/profile: **R188607**. Repo/branch R187237 naming is historical; do not switch.
- GitHub-first. Do not ask user to clone or use Cline/Qoder.
- One selected profile/server instance at a time; support multiple profiles in server architecture with isolated per-profile handlers/mappings. Do not add profile-specific ports without evidence.
- Work in large coherent batches; report only milestones/blockers. Never claim tests/build/runtime/live-client validation unless observed.

## Resume now: Type155 (P0)
Continue from the exact evidence state in:
1. `reports/R188607/R188607_Type155_StateContext_ConditionType_Trace.md`
2. `reports/R188607/R188607_Type155_Collective_Condition_Resource_Crosswalk.md`
3. `reports/R188607/R188607_Type155_Collective_Builder_Ownership_Trace.md`
4. `reports/R188607/R188607_Type155_Server_Mission_Emblem_Crosswalk.md`

Do not restart prior scans. Type155 client evaluation chain is now grounded: `0x14104B110` walks Emblem metadata, reads Item ID at metadata+0x3C, resolves CClientItemList+0x20, requires descriptor Type 3 and +0xB0 link, then calls recursive predicate `0x140CB7B10`. The +0x20 registry writer is proven: `tblAvatarItemDesc.txt` -> `0x140CC1520` -> CClientItemList+0x20 via `0x14002A880`; node key/value are +0x20/+0x28, descriptor Item ID/type are +0x1C/+0x20. `tblAvatarItemDescEx.txt` -> `0x140CC02E0` resolves two keys (row elements +0x60/+0x78; columns 5/6) and, for non-Type-4 records including Type 3, attaches the second descriptor pointer at first descriptor+0xB0. The +0xB0 field is a linked descriptor pointer, not the final payload itself. Predicate `0x140CB7B10` queries player condition-state maps through `0x141288B00`/ `0x1412889F0`; record lookup `0x141287860` returns a 0x24-stride `NetItemInfo` record; DWORD +0x1A is `m_count`, so this is an Avatar Item ownership/count check, not mission progress. `0x141602530` is NOT a Type155 progress-map writer. Its caller is proven: Client switch `0x1406C7380` dispatches raw opcode `0x0733` (R188607 RawWire 1843 / Logical 1435 = `eServer_GET_AVATAR_ITEMS_ACK`) to parser case `0x1406D5DDD`; that case parses Character ID, Position, paging fields and 0x24-byte `NetItemInfo` records, then for negative Position calls `CTRNetEventHandler` vtable slot 351 (`+0xAF8`) at `0x141602530`, passing Character ID in DX and the vector in R8. RTTI identifies `CTRNetEventHandler : IntNetListener`; vtable VA `0x141F51F08`. Server `GET_AVATAR_ITEMS_ACK.cs`, `NetItemInfo.cs`, and `ItemKeyInfo.cs` corroborate the record layout: ItemDescNum DWORD +0x06 and `m_count` DWORD +0x1A. `0x141287BB0` builds a per-character Avatar Item index keyed by ItemDescNum; `0x141288B00` checks item ownership/count. This is an inventory cache, not Type155 mission progress. The actual Helper Mission Condition Type155 Client path and authoritative progress source remain unresolved. Re-opened-binary cross-check: the absolute pointer to `0x141602530` occurs once at read-only-data VA `0x141F52A00` (file offset `0x1F51E00`), with no direct call/jmp xref; this is consistent with indirect callback dispatch but is not yet proof of a C++ vtable. Adjacent targets include `0x141602950` (companion per-type State Map mutation), `0x141602D40`, and `0x141602EC0` (record consumer reading +0x06 key and +0x1A progress). Do not infer the table owner or Emblem ACK source from adjacency. Do not equate Helper condition Type155 with Emblem metadata ID 155. The separate UI consumer `0x1411E8600`/`0x1411EA6C0` reads Emblem-related display properties but is not yet proven to be the Type155 evaluator. Collective ownership remains split: `ScriptCollectiveAttrConditionDesc` -> CClientItemList+0x90; `EssenCollectiveAttr`/`EssenCollectiveRequiredCondition` -> separate CCollectiveAttrBuilder via `0x1419708C0`. Server crosswalk: `COLLECTION_MISSION_GET_USER_MISSION_REQ` is a separate legacy Collection Mission path backed by `EssenCollectionMissionInfo` and `usp_collectionMission_GetUserMission` (missionKind 11); its inspected ACK serializes configured mission definitions, not loaded user rows. No proven link to Emblem Type155. See the expanded `R188607_Type155_Server_Mission_Emblem_Crosswalk.md`. `Mission.Handle_UpdateMission` accepts validated mission condition/value pairs; `MissionHolder.UpdateByCondition` has an explicit kind-15 / Condition Type 154 Individual Game Record rule, but no explicit Type155 rule in the inspected methods. `Mission.Handle_AcquireEmblem` separately calls `usp_emblem_AcquireEmblem`; its C# path does not build the Client 0x24-byte State Map records. Procedure internals are unavailable in tracked migrations. See `R188607_Type155_Server_Mission_Emblem_Crosswalk.md`. No production Type155 C#/SQL/opcode changes until the active state-map update dispatch and authoritative record source are proven.

Important guardrails: Emblem identifier 155 is not Helper condition Type 155; matching keys/resource names are not ownership/progress; do not conflate `CClientItemList+0x20` with `CCollectiveAttrBuilder+0x20`. The ItemDescEx +0xB0 pointer attachment is proven, but its semantic meaning and player-owned Emblem relation remain unproven. The earlier parser/receiver attribution to TLS resource-registry is superseded in the focused reports. Previously rejected helper paths and evidence are documented—do not repeat them.

## Next workstreams
- P1 Lobby Event: `reports/R188607/R188607_Lobby_Event_Foundation_Audit.md`. Prove GUI action/live callback, 23-byte Event Status ACK semantics, fixed User Info payload, request-handler-ACK/DB matrix; then Collection Helper Foundation.
- P2 architecture: `reports/R188607/R188607_Whole_Server_Architecture_Inventory.md`. Trace service/session ownership, profile propagation, dispatch matrix, DB transactions, then broaden CI.
- MyRoom is not the current active task. If resumed, preserve stats and prior SaveCharSetting constraints; avoid unrelated edits.

## Compact indexes
- `.ai/NEXT_TASKS.md`: prioritized queue and stop conditions.
- `.ai/MASTER_PROGRESS.md`: workstream status/evidence boundaries.
- `.ai/SYSTEM_INVENTORY.md`: service/domain inventory.
- `.ai/WORK_HISTORY.md`: milestone chronology.
- `.ai/TECHNICAL_FINDINGS.md`: confirmed findings and anti-regression rules.
- `.ai/AI_WORKLOG.md` and `.ai/AI_PROJECT_CONTEXT.md`: historical archives; do not load by default.

## New-chat protocol
1. Read only this file.
2. Resume Type155 from the four focused reports above; load only relevant sections.
3. Search worklog only for a specific missing historical detail.
4. Update focused evidence/report and indexes only when a milestone changes the resume point.
5. Keep chat output to concise milestones. Distinguish static analysis, source assertions, build, DB runtime and live-client evidence.
