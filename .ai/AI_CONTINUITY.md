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

Do not restart prior scans. The CClientItemList singleton is `0x14298A2E0`; its target `+0x20` tree root is `0x14298A300`. Writer is proven: parser `0x140CC1520` receives `tblAvatarItemDesc.txt`, uses receiver-relative `+0x20`, and inserts node key/value at node `+0x20/+0x28` through `0x14002A880`. Descriptor `+0x1C` is Item ID and descriptor `+0x20` is type; Type 3 skips the secondary `+0x30` path. ItemDescEx parser `0x140CC02E0` receives `tblAvatarItemDescEx.txt`, searches the same tree for two keys and attaches the second descriptor pointer to the first descriptor's `+0xB0` when null. Thus writer and pointer attachment are proven; the semantic meaning of the two keys and +0xB0 link remains open. Runtime Type-3 consumer `0x1411E8600` (r9d==6) reads the same tree and uses descriptor type `+0x20 == 3` and link `+0xB0`. Collective split: `ScriptCollectiveAttrConditionDesc` parser `0x140CCE960` builds CClientItemList `+0x90`; `EssenCollectiveAttr` and `EssenCollectiveRequiredCondition` parsers `0x140CCF1F0`/`0x140CCFF80` populate separate CCollectiveAttrBuilder trees via `0x1419708C0`. The TLS resource-registry `0x142B66750` is distinct and is not the receiver of dispatcher `0x140CE5200` at `0x1419086D2`. Next trace the ItemDescEx link through Type-3 consumers into State Map producer `0x141602530`; prove relation to Helper condition Type155 and Emblem identifier 155 before any Server/DB work. No production Type155 C#/SQL/opcode changes until semantics are proven.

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
2. Resume Type155 from the three focused reports above; load only relevant sections.
3. Search worklog only for a specific missing historical detail.
4. Update focused evidence/report and indexes only when a milestone changes the resume point.
5. Keep chat output to concise milestones. Distinguish static analysis, source assertions, build, DB runtime and live-client evidence.
