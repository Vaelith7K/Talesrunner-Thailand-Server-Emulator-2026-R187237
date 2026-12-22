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
- EmblemInfo `fdHiddenRank` at record +0x3C is the key searched in `CClientItemList+0x20`; Type-3 descriptor with linked +0xB0 child is evaluated by the Type155 branch.
- 305 ItemEX keys intersect EmblemInfo hidden-rank keys among 1,419 unique keys. This does not establish ownership or progress.
- Candidate resource schemas expose `fdConditionType` / `fdConditionValue`, strongly resembling the predicate child's WORD +0 / DWORD +0x1C pair; mapping is not yet proven.
- Type155 `getAchievedPoint` case 155 at `0x1417321CA` calls Emblem metadata walker `0x14104B110` and counts rows whose linked Type-3 predicate `0x140CB7B10` succeeds. Type155 achievedPoint is therefore an EmblemInfo predicate-match count.
- The Type-3 predicate's normal leaf queries per-character Avatar Item cache; `GET_AVATAR_ITEMS_ACK` RawWire 1843 / Logical 1435 populates it via `0x141602530`/`0x141287BB0`. `NetItemInfo` ItemDescNum is +0x06 and `m_count` is +0x1A. Special descriptors also query context maps +0xE78/+0xE88 and auxiliary global maps at `0x142B43F40`/`0x142B43F60`; Type-4 and nested child vectors recurse. The +0xE88 map is the Client KeepItemList membership-item set, maintained by GET/REMOVE_MEMBERSHIPITEM_INFO; its key domain is not yet proven to equal ItemDescEx `fdNum` or EmblemInfo `fdHiddenRank`. The +0xE78 tree and auxiliary maps remain separate unresolved inputs. The Avatar cache is an input, not the Type155 progress store.
- Client mission return path: `MISSION_USER_MISSION_UPDATE_ACK` RawWire 1749 / Logical 1903 -> parser `0x1406CF1CA` -> `CTRNetEventHandler` slot 234 / `0x1415EB460` -> `0x141725F10` mission condition update. Server `UpdateMission_ACK.cs` returns kind, missionNum, conditionNum, achievedPoint as four Int32 values.
- Server gap: `MissionHolder.UpdateByCondition` has kind-15 / Type154 authoritative override only; Type155 currently follows generic client-supplied achievedPoint. Server `ItemHandle` loads inventory via `usp_getCharacterAvatarItem`, but proc definition and server EmblemInfo mirror are not found in tracked migrations/source.
- Several candidate helpers were disqualified: refcount helper is not insertion; tree replacement/deep-copy is not insertion; specialized resource-loader trees are distinct from the global singleton root.

### Reward Step
- Client success consumer iterates 20-byte records and reads first three DWORDs; trailing eight bytes are not consumed by that inspected consumer.
- Existing legacy serializer writes five Int32 values and is a row-format reference only.
- New ACK header/parser semantics and authoritative reward grant/persistence transaction remain unproven. Do not reuse old grant SQL blindly.

## Important negative findings / anti-regression rules
- Do not count the 305 key intersections as Type155 progress by themselves; only EmblemInfo rows whose Type-3 predicate passes contribute to the Client Type155 result.
- Do not associate the +0xE88 KeepItemList membership-item set with MyRoom Favor Slot records; GET/REMOVE_MEMBERSHIPITEM_INFO is the direct Client packet path. Do not equate KeepItemNum with ItemDescEx `fdNum` or EmblemInfo `fdHiddenRank` until authoritative source data proves it.
- Server candidate data path, not yet linked: `ItemHolder.LoadItemSetInfo` loads `tblavataritemsetdesc.txt` / `tblavataritemsetattr.txt` into `SetItemDescTableEx`; `SetMemberItemDesc.m_memberItemDescNum` is compared with Avatar ItemDescNum by `makeSetItemAbilities`. Do not assume these values populate KeepItemList until a packet/data ownership path is proven. RoomServer storage `STORAGE_ITEM_UPDATE` is a separate packet path.
- Do not equate Emblem ID 155 with Helper Condition Type 155.
- Do not treat Event Type Notify as Event Mission Status.
- Do not treat Collection Mission as Collection Helper.
- Do not infer packet field semantics from body length alone.
- Do not claim helper existence proves global registry insertion; prove root receiver and node linkage.
- Do not claim source assertions were executed unless output is recorded.
- Do not claim C# build, DB runtime or live-client compatibility without observed evidence.

## Evidence locations
- Type155: `reports/R188607/R188607_Type155_StateContext_ConditionType_Trace.md`, `reports/R188607/R188607_Type155_Collective_Condition_Resource_Crosswalk.md`, `reports/R188607/R188607_Type155_RecursivePredicate_ResourceMap_Trace.md`
- Event: `reports/R188607/R188607_Lobby_Event_Foundation_Audit.md`
- Multi-profile: `reports/R188607/R188607_Multi_Profile_Isolation_Audit.md`
- Architecture: `reports/R188607/R188607_Whole_Server_Architecture_Inventory.md`
- Full chronology: `.ai/AI_WORKLOG.md`

- Type-3 predicate auxiliary state: global map `0x142B43F40` is associated with an `EndGameBonus` data path (`0x1415D0E89` -> `0x1415D0EC0` -> `0x14128B280`/`0x14128B320`) and is queried by special Type-3 descriptors through `0x14128B630`. A second bundle at `0x142B43F60` is queried by the `+0x138`/`0x438` branch; owner remains unknown. Do not label either map CollectiveAttr without evidence.
