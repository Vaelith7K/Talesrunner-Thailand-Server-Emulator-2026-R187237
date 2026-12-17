# TECHNICAL FINDINGS — R188607

Last consolidated: 2026-12-18  
Purpose: quick evidence index to avoid repeating reverse engineering. Focused reports contain full detail.

## Confirmed / bounded findings

### Profiles and architecture
- Active Client baseline is R188607; R187237 remains an isolated compatibility profile.
- Per-session profile context implementation and audit are recorded in `R188607_Multi_Profile_Isolation_Audit.md`.
- Whole solution includes LoadBalanceServer, AgentServer, RoomServer, RelayServer, CommunityAgentServer, LocalCommons and TRServerSetup.
- Existing CI build coverage is partial; it is not a verified full-solution build.

### Lobby Event
- Active Lobby Quest Event Type Notify now loads distinct active `fdQuestType` values from `essenlobbyquesttypeinfo`, within DB start/end time and valid range 1–3; type 4 is the Max sentinel.
- This does not prove Event Mission Status ACK semantics or Lobby GUI action binding.
- Event Mission Status request logical opcode 205 now rejects malformed/truncated requests rather than fabricating group 0.
- Observed ACK body length constraint is 27 bytes; 23 bytes remain semantically unknown.
- A code-level conditional route exists: `LobbyBtn` -> generic command helper -> CTRLobbyUI virtual slot 129 -> EventChannel open callback. The originating GUI control and `LobbyEvent` binding remain unproven.

### Daily Mission
- First-request per-account initialization reuses existing DB initializer and shared midnight reload path.
- Static acceptance assertions added; no execution/build/DB/live-client proof.

### Collection Helper / Type155
- Helper logical REQ 1747 -> ACK 1976 currently receives generic empty ACK; it is not a user-data implementation.
- Collection Mission REQ 1083 and Item Collection renewal are separate systems and cannot stand in for Collection Helper.
- Helper mission 23769 / group 13360 / condition 62333 uses Type 155 (“Acquire %d titles”).
- EmblemMissionInfo `fdEmblemNum=155` is a different namespace. Numeric equality is not a linkage.
- EmblemInfo `fdHiddenRank` is read at record +0x3C and used to search `CClientItemList+0x20`; linked value at node +0x28 is inspected, and type-3 runtime values may expose a condition object at +0xB0.
- 305 ItemEX keys intersect EmblemInfo hidden-rank keys among 1,419 unique keys. This does not establish ownership or progress.
- Candidate resource schemas expose `fdConditionType` / `fdConditionValue`, strongly resembling the predicate child's WORD +0 / DWORD +0x1C pair; mapping is not yet proven.
- Global registry writer, +0xB0 constructor/producer, fallback map semantics and +0x1A count remain unresolved.
- Several candidate helpers were disqualified: refcount helper is not insertion; tree replacement/deep-copy is not insertion; specialized resource-loader trees are distinct from the global singleton root.

### Reward Step
- Client success consumer iterates 20-byte records and reads first three DWORDs; trailing eight bytes are not consumed by that inspected consumer.
- Existing legacy serializer writes five Int32 values and is a row-format reference only.
- New ACK header/parser semantics and authoritative reward grant/persistence transaction remain unproven. Do not reuse old grant SQL blindly.

## Important negative findings / anti-regression rules
- Do not count the 305 key intersections as Type155 progress.
- Do not equate Emblem ID 155 with Helper Condition Type 155.
- Do not treat Event Type Notify as Event Mission Status.
- Do not treat Collection Mission as Collection Helper.
- Do not infer packet field semantics from body length alone.
- Do not claim helper existence proves global registry insertion; prove root receiver and node linkage.
- Do not claim source assertions were executed unless output is recorded.
- Do not claim C# build, DB runtime or live-client compatibility without observed evidence.

## Evidence locations
- Type155: `reports/R188607/R188607_Type155_StateContext_ConditionType_Trace.md`, `reports/R188607/R188607_Type155_Collective_Condition_Resource_Crosswalk.md`
- Event: `reports/R188607/R188607_Lobby_Event_Foundation_Audit.md`
- Multi-profile: `reports/R188607/R188607_Multi_Profile_Isolation_Audit.md`
- Architecture: `reports/R188607/R188607_Whole_Server_Architecture_Inventory.md`
- Full chronology: `.ai/AI_WORKLOG.md`
