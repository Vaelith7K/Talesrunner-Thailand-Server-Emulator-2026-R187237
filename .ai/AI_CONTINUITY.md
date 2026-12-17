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

Do not restart prior scans. Core unresolved task: prove the writer/copy/alias path into global `CClientItemList+0x20` (root `0x14298A300`). ItemDescEx parser `0x140CC1520` populates a separate resource-registry `+0x20` tree (`0x142B66770`); runtime Type-3 consumer `0x1411E8600` reads CClientItemList `+0x20`. Do not conflate these maps. Runtime consumer layout is already proven in `0x1411E8600` (r9d==6): input `+0x1C` lookup key, tree node payload `+0x28`, descriptor type `+0x20 == 3`, condition pointer `+0xB0`. Still prove the CClientItemList writer/copy/alias path and the condition-pointer constructor/predicate-child producer. Separately proven: `ScriptCollectiveAttrConditionDesc` populates resource-registry `+0x90` (`0x142B667E0`); `EssenCollectiveAttr` and `EssenCollectiveRequiredCondition` populate distinct `CCollectiveAttrBuilder` trees at subobject +0x20/+0x38. Their attachment to an ItemEX node remains unproven. Next resolve fallback trees +0xE78/+0xE88 and +0x1A count. Only after proving Client data ownership inspect Emblem SQL/server acquisition writes. No production Type155 C#/SQL/opcode changes until semantics are proven.

Important guardrails: Emblem identifier 155 is not Helper condition Type 155; matching keys/resource names are not ownership/progress; do not conflate `CClientItemList+0x20` with `CCollectiveAttrBuilder+0x20`; ItemEX +0xB0 attachment remains unproven. Previously rejected helper paths and evidence are documented in the focused reports—do not repeat them.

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
2. Resume Type155 from the three focused reports above; load only relevant sections.
3. Search worklog only for a specific missing historical detail.
4. Update focused evidence/report and indexes only when a milestone changes the resume point.
5. Keep chat output to concise milestones. Distinguish static analysis, source assertions, build, DB runtime and live-client evidence.
