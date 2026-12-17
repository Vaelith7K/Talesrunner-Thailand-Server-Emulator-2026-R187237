# AI Continuity — R188607 Server Emulator

> **Read this file first when continuing work in a new chat.** It is the compact handoff. Do not load the full historical context/worklog unless a specific detail is needed. The detailed reports remain the evidence archive.

## Canonical project target

- Repository: `Vaelith7K/Talesrunner-Thailand-Server-Emulator-2026-R187237`
- Working branch: `work/r187237-room-inner-opcode-compat`
- Active Client/Profile: **R188607**. The R187237 repository/branch naming is historical; do not switch repository or branch.
- Work GitHub-first. Do not ask the user to clone, use a local-only workflow, Cline, or Qoder.
- Verify the branch and relevant files before edits. Never rely on remembered HEAD SHAs.
- Do not invent protocol layouts, SQL/schema, ownership semantics, runtime results, builds, or tests.
- Keep per-profile handlers/mappings isolated. The server must support multiple profiles, but only one profile/server instance is expected to be selected at a time; do not introduce per-profile ports without evidence/need.
- User prefers large, continuous work batches and only important milestone reports. Avoid repetitive progress chatter and unnecessary clarification requests.
- Preserve unrelated systems. Record durable findings here or in focused reports; historical detail belongs in reports/worklog, not repeated chat summaries.

## Resume point — Type155 (highest-priority active investigation)

**Do not restart the investigation from scratch.** Read these focused reports only when needed:
1. `reports/R188607/R188607_Type155_StateContext_ConditionType_Trace.md` — primary reverse-engineering trace and latest writer-search corrections.
2. `reports/R188607/R188607_Type155_Collective_Condition_Resource_Crosswalk.md` — exact resource joins and evidence classification.
3. `.ai/AI_WORKLOG.md` — search only for the latest dated entries when additional chronology is required.

### Established facts
- Target binary SHA-256: `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`, ImageBase `0x140000000`.
- Helper mission example: MissionID `23769`, GroupNum `13360`, ConditionNum `62333`, condition Type `155`; the condition is described as “Acquire %d titles”.
- Numeric namespace collision is ruled out: `EssenEmblemMissionInfo.fdEmblemNum=155` is an Emblem identifier, not Helper condition Type 155. No link between Emblem mission 4973 and Helper mission 23769 is established.
- Emblem enumerator reads EmblemInfo `fdHiddenRank` at record +0x3C, looks up that key in `CClientItemList+0x20`, reads the linked value at tree-node +0x28, and for runtime record type 3 follows a non-null +0xB0 pointer as a condition object.
- Resource crosswalk: 305 ItemEX `fdNum` keys intersect EmblemInfo `fdHiddenRank` keys among 1,419 distinct keys. This is key intersection only, **not** an ownership/progress count.
- Resource `EssenCollectiveRequiredCondition` has 11 rows (Type 1, Values 1–11); `ScriptCollectiveAttrConditionDesc` describes those pairs; `EssenCollectiveAttr` has 33 rows referencing required-condition IDs 1–11. These are real Client resources, but their attachment to Type155's +0xB0 condition object is unproven.
- Predicate child record reads WORD at +0 as condition type and DWORD at +0x1C as condition key/value. Mapping these to resource `fdConditionType` / `fdConditionValue` is strongly supported, not proven.
- `CClientItemList+0x20` is established as a shared Type-3 descriptor registry from reader-side traces. Emblem and State Map consumers resolve descriptors and unwrap kind-3 values through +0xB0.
- The actual writer/population path for the global Type-3 registry remains **unresolved**. Do not confuse it with unrelated per-object/resource-loader trees.
- State Map batch writer `0x141602530` and its R8 source-vector producer remain unresolved. Predicate fallback trees +0xE78/+0xE88 and +0x1A count semantics are also unresolved.
- Critical correction: `0x14002A880` is only a 64-bit refcount increment, not a tree insertion helper. `0x1400E8BC0` is tree replacement/deep-copy, not insertion. `0x14002D220` is a generic RB-tree insert/rebalance helper, but audited direct callers do not prove insertion into the global Type-3 registry. Specialized helpers `0x140CE7320` and `0x140CE75B0` were traced to stack-local/per-object/resource-loader trees, not the global registry.

### Next investigation batch
1. Continue tracing the **actual population/constructor path** for global `CClientItemList+0x20` using proven destination pointer provenance and resource-load dispatch ownership. Do not repeat helper-name/proximity scans already documented.
2. Trace construction/population of the ItemEX-linked runtime object at tree-node +0x28, especially its +0x20 record-type field and +0xB0 condition pointer.
3. Trace loaders for `EssenCollectiveRequiredCondition`, `EssenCollectiveAttr`, and `ScriptCollectiveAttrConditionDesc`; prove whether/how their records attach to the ItemEX object or another manager.
4. Identify the producer of the predicate child WORD type and DWORD +0x1C value.
5. Resolve +0xE78/+0xE88 fallback maps and +0x1A count ownership.
6. Only after the Client data owner is proven, inspect actual Emblem SQL definitions and Server acquisition writes to determine whether a durable server-side progress read model exists.
7. Do not implement Type155 as “owned Emblem count” or change production C#/SQL/opcodes until the data source and semantics are proven.

## Broader server work already recorded (do not duplicate)
- 2026-12-18 worklog records: on-demand per-account Daily Mission initialization; malformed Event Mission Status request guard; dynamic Lobby Quest Event Type Notify loaded from active `essenlobbyquesttypeinfo` rows; and the Type155 numeric namespace collision correction.
- Event Status ACK field semantics remain unmeasured; only a 27-byte body length is constrained by observed Client consumption.
- Collection Helper logical request 1747 remains a generic empty-ACK stub and is distinct from Collection Mission request 1083, which has a data-backed handler.
- Reward Step ACK/grant transaction remains unimplemented/unverified; do not reuse legacy grant SQL without proof.
- Multi-profile isolation and per-session profile context have dedicated reports; preserve those boundaries.

## Compact project documents (use these instead of loading history)

- `.ai/MASTER_PROGRESS.md` — current status and evidence boundary by workstream.
- `.ai/SYSTEM_INVENTORY.md` — service/domain inventory and audit coverage.
- `.ai/WORK_HISTORY.md` — concise milestone chronology; full detail remains in AI_WORKLOG.
- `.ai/NEXT_TASKS.md` — prioritized execution queue and stop conditions.
- `.ai/TECHNICAL_FINDINGS.md` — confirmed findings, unresolved points and anti-regression rules.

These five documents were added on 2026-12-18. Treat them as a navigational index, not a replacement for focused technical evidence reports.

## Chat/context minimization protocol
For every new chat:
1. Read this file first.
2. Continue from the **Resume point** and latest focused report; do not reread the full `AI_PROJECT_CONTEXT.md` or `AI_WORKLOG.md` by default (both are large historical archives).
3. Search the worklog only for a targeted phrase/date if the current report does not answer a question.
4. Make a coherent batch of progress, update the relevant focused report, and update this continuity file only when the resume point or next steps materially change.
5. Keep chat responses to milestone summaries: what was proven, what changed in GitHub, what remains blocked, and verification boundary.
6. Never claim build/runtime/live-client validation unless actual output was observed. Static analysis, source assertions, build, DB runtime, and live-client testing are separate evidence levels.

## Historical archives (not default reading)
- `.ai/AI_PROJECT_CONTEXT.md` — extensive historical project context.
- `.ai/AI_WORKLOG.md` — chronological detailed work log.
- Focused reports under `reports/R188607/` — load only the report relevant to the active task.
