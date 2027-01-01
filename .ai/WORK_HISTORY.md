# WORK HISTORY — R188607 Server Emulator

Last consolidated: 2026-12-18  
This is a concise milestone index. Full evidence and chronology remain in `.ai/AI_WORKLOG.md` and focused reports.

## 2026-12-18

### Daily Mission initialization
- Added on-demand per-account Daily Mission snapshot initialization for first request.
- Uses the existing stored procedure and shared initialization helper; midnight reload reuses the same path.
- Added static acceptance assertions for initialization, account locking, DB initializer reuse, condition hydration and midnight reload.
- Verification boundary: Node acceptance execution, C# build, CI, DB runtime and live-client validation not performed.

### Event Mission Status guard
- Traced logical request `eServer_ONEDAY_MISSION_GET_EVENT_MISSION_STATUS_REQ=205` through ClientConnection to `UnknownHandle.Handle_FF5602`.
- Replaced fabricated group=0 behavior for truncated bodies with authenticated/current-account and minimum 32-bit group validation; malformed requests are logged/dropped.
- Observed ACK body constraint: 27 bytes (group plus 23 padding bytes) matches current 29-byte consumption; semantics of the 23 bytes remain unknown.
- Added static assertions. No execution/build/DB/live-client verification.

### Lobby Quest Event Type Notify
- Compared R188607 with R186937 reference source.
- Replaced fixed event type IDs with active distinct `fdQuestType` rows from `essenlobbyquesttypeinfo`, filtered by active flag, DB time window and valid types 1–3; type 4 is Max sentinel.
- Loader runs during mission data initialization; serializer sends active count and values.
- This closes only the Event Type Notify bootstrap subcomponent, not Event Mission Status ACK, Collection Helper user data or fixed Lobby Quest User Info.
- Static source assertions only; no runtime DB/build/live-client verification.

### Type155 namespace disambiguation
- Cross-checked EmblemMissionInfo EmblemNum 155 against Helper mission 23769 Type 155.
- Confirmed these are distinct numeric namespaces; no linkage or user ownership semantics inferred.
- Updated Type155 resource crosswalk. No production code/SQL/opcode change.

### Type155 / condition registry investigation
- Continued static disassembly and resource analysis.
- Confirmed EmblemInfo hidden-rank lookup into `CClientItemList+0x20`; type-3 values may expose a condition object through +0xB0.
- Crosswalked 305 ItemEX keys against EmblemInfo hidden-rank keys; this is key intersection, not a progress count.
- Linked resource schemas expose condition type/value candidates, but attachment to Type155 runtime object remains unproven.
- Ruled out several misleading helpers and per-object/resource-loader trees as proof of the global registry writer.
- Current blocker: actual writer/constructor populating global `CClientItemList+0x20` and producer of +0xB0 condition pointer.

## Earlier milestones retained in focused reports

- Multi-profile session-context implementation and isolation audit: `reports/R188607/R188607_Multi_Profile_Isolation_Audit.md`.
- Whole-server service/domain architecture inventory: `reports/R188607/R188607_Whole_Server_Architecture_Inventory.md`.
- Lobby Event investigation, including EventChannel command/callback distinctions and unresolved GUI action binding: `reports/R188607/R188607_Lobby_Event_Foundation_Audit.md`.
- Reward Step request/ACK research and Helper reward cross-check are documented in the corresponding R188607 reports; implementation/grant transaction remains unverified.
- MyRoom investigations and prior user constraints are preserved in historical context/worklog and related reports; consult them before modifying MyRoom. Preserve stats support and avoid reverting the old behavior wholesale.

## Change discipline

For every future milestone, record:
- date and exact repository branch,
- files changed and commit,
- what evidence was established,
- what remains unknown,
- whether changes are docs, source, tests, SQL, config or data,
- exact verification performed and not performed.

Do not promote static inspection to runtime verification.


## 2026-12-18 — Type155 ItemDesc registry writer confirmed

- Branch: `work/r187237-room-inner-opcode-compat`.
- Updated focused Type155 state trace, Collective crosswalk, builder ownership trace, AI continuity and NEXT_TASKS.
- Evidence: `tblAvatarItemDesc.txt` parser `0x140CC1520` inserts descriptors into CClientItemList+0x20 using `0x14002A880`; ItemDescEx parser `0x140CC02E0` links a second descriptor at descriptor+0xB0. Corrected dispatcher receiver and Collective parser ownership attribution.
- Remaining: decode ItemDescEx keys/link semantics; trace Type-3 consumer to State Map producer `0x141602530`; prove or reject relation to Helper condition Type155 and Emblem identifier 155.
- Verification: static disassembly only. No source/SQL/config edits, build, DB runtime, packet test or live-client test.
- GitHub documentation commits: 7500be9570d12931a2832b646cecdd69119e76f3, b04177d93ca4c5f79de90615edc5284af23eb981, 67430d106f1338825070128885cda7bb3baa0412, bf5205e75edea9f1e8828165a240ab1f68177d7c, 1e83a93737265166ec995111ec63900df2be63ae.


## 2026-12-18 — Type155 predicate data path connected to ItemDesc registry and state map

- Added the Type-3 registry writer and ItemDescEx link provenance to the focused Type155 reports.
- Confirmed Type155 evaluator `0x14104B110` joins Emblem metadata Item ID (+0x3C) to CClientItemList+0x20, requires Type-3/+0xB0, then invokes recursive predicate `0x140CB7B10`.
- Predicate queries the per-type player condition-state map through `0x141288B00`; record lookup is through `0x141287860`, with the positive-progress gate at record+0x1A.
- `0x141602530` remains the only identified indexed-map population path via `0x141287BB0`; active caller and packet field mapping for Type155 remain unresolved.
- Updated AI_CONTINUITY and NEXT_TASKS. Static disassembly only; no production C#/SQL/config changes, build, DB runtime, packet capture or live-client verification.
- GitHub documentation commits: 059421275ae10aa38f5e90cb900f16b201bd22eb, 9bd492f07262c82db4d909ac2922da6b1a14c0a3, 27a5a2ea1dccfe2d42854ffbc92be416629535da, f70e36cd6a193ad9d0ddb952e3d81d185ee38333.


## 2026-12-18 — Type155 Server mission / Emblem path crosswalk

- Added `reports/R188607/R188607_Type155_Server_Mission_Emblem_Crosswalk.md`.
- Source audit: `Mission.Handle_UpdateMission` validates mission condition/value pairs against loaded definitions and delegates persistence to `MissionHolder.UpdateByCondition`.
- `MissionHolder.UpdateByCondition` contains a specific kind-15 / condition type 154 Individual Game Record path; the inspected methods do not establish an equivalent Type155 path.
- `Mission.Handle_AcquireEmblem` calls `usp_emblem_AcquireEmblem` with user number, Emblem number and rankResult=true; this C# path does not populate Client 0x24-byte condition-state records.
- The procedure definition is not present in tracked migrations; its DB side effects remain unknown.
- Updated AI_CONTINUITY and NEXT_TASKS. Documentation only; no production source, SQL, opcode or config changes. No build, DB runtime, packet capture or live-client verification.
- GitHub documentation commit: 781c0a24e247587f029b0a7a7868d69531523369.


### Type155 — Server Emblem request dispatch crosswalk
- Traced `ClientConnection.cs`: `EMBLEM_ACQUIRE_REQ` routes to `Mission.Handle_AcquireEmblem`; `EMBLEM_EVENT_LIST_REQ` and `EMBLEM_USER_INFO_LIST_REQ` route to `UnknownHandle.Handle_FF6602/FF6802`.
- The two Emblem list handlers currently send static `UnknownPacket12/13` ACK bodies (one Int32 zero; one fixed 20-byte payload) and do not load per-account Emblem state in the inspected C# path.
- Added these findings and the next Client ACK-consumer proof obligation to `R188607_Type155_Server_Mission_Emblem_Crosswalk.md` and NEXT_TASKS.
- Documentation only. No production source, SQL, opcode or config changes; no build, DB runtime, packet capture or live-client verification.
- GitHub documentation commit: 2155fcf12ed963443bd5a0c85852cbb9213d4e70.


### Type155 — separate Collection Mission source audit
- Traced `COLLECTION_MISSION_GET_USER_MISSION_REQ` → `Mission.Handle_CollectionMissionInfo` → `CollectionMissionInfo_ACK`.
- Static definitions load from `EssenCollectionMissionInfo`; per-user mission rows are fetched via `usp_collectionMission_GetUserMission` with missionKind 11.
- The inspected ACK emits configured collection mission numbers and a zero field; it does not serialize the loaded per-user rows in this serializer.
- No proven link to Emblem User Info ACK, `usp_emblem_AcquireEmblem`, Client Condition Type155 or the 0x24-byte state records. Added explicit boundary to the focused crosswalk.
- Documentation only; no production source/SQL/opcode changes, build, DB runtime or live-client verification.
- GitHub documentation commit: 4d624815a22c676f4a33db021a0088b98797b737.

## 2026-12-18 — Client Type155 indexed State Map input contract confirmed

- Reopened the exact uploaded `trgame_unpacked(1).exe`; PE32+ x64, 50,590,720 bytes, SHA-256 `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`, matching the previously analyzed client.
- Confirmed `0x141602530` preserves incoming R8 and passes it as RDX to `0x141287BB0`, with the per-condition destination slot as RCX.
- Confirmed `0x141287BB0` copies a vector-like source (begin/end pointers) into the destination state-map vector, iterating records at 0x24-byte stride and building an RB index from each record DWORD at +0x06; the tree stores the record ordinal at node+0x28.
- This narrows the unknown: `0x141602530` is an indexed-map consumer/copy path, not the source-vector producer. The R8 provider, active dispatch/table owner, and Type155 packet field remain unresolved.
- Found protocol-name strings for Emblem Event List/User Info List ACK and failure callback logging references; these references alone do not prove a successful ACK consumer or relation to R8.
- Updated the focused crosswalk, NEXT_TASKS and AI continuity. Documentation only; no production C#/SQL/opcode/config edits, no build, no runtime, no packet capture, and no live-client verification.

## 2026-12-18 — Type155 indirect callback and adjacent consumer cross-check

- Re-scanned the exact uploaded EXE (same SHA-256 as the previous pass).
- The absolute pointer to `0x141602530` occurs once at read-only-data VA `0x141F52A00` / file offset `0x1F51E00`; no direct call/jmp xref to that target was found in whole-image disassembly. This supports an indirect callback/table path but does not prove a C++ vtable or identify the owner.
- Adjacent target `0x141602950` is a companion per-type State Map mutation path; `0x141602EC0` consumes a 0x24-byte record, reads key +0x06 and progress +0x1A, and performs Type-3 descriptor lookup. The upstream R8 vector provider and active dispatch remain unresolved.
- Emblem ACK protocol strings/failure logs still do not prove a successful ACK parser or relation to R8.
- Updated the Type155 crosswalk, NEXT_TASKS and AI_CONTINUITY. Documentation only; no production C#/SQL/opcode/config changes, no build, no packet capture, no Client runtime or live-server verification.


## 2026-12-18 — Critical Type155 attribution correction: Avatar Items ACK identified

- Re-opened the exact R188607 Client EXE and followed the indirect call at `0x1406D5F5D` into `CTRNetEventHandler` vtable slot 351 (`+0xAF8`) / target `0x141602530`.
- The Client packet switch `0x1406C7380` dispatches wire opcode `0x0733` (1843) to parser case `0x1406D5DDD`; R188607OpcodeTable maps RawWire 1843 / Logical 1435 to `eServer_GET_AVATAR_ITEMS_ACK`.
- Server serializer `GET_AVATAR_ITEMS_ACK.cs`, `NetItemInfo.cs`, and `ItemKeyInfo.cs` confirm the 0x24-byte record layout: ItemDescNum at +0x06 and item count (`m_count`) at +0x1A. `0x141287BB0` builds a per-character Avatar Item index; `0x141288B00` checks per-character item ownership/count.
- Therefore previous attribution of `0x141602530` / `0x141287BB0` as Type155 progress State Map writer, and +0x1A as progress, is withdrawn. The Emblem Type-3 predicate branch is an inventory ownership/availability check, not proof of Helper Mission Condition Type155 progress.
- Updated Type155 StateContext trace, Recursive Predicate trace, Server/Emblem crosswalk, AI_CONTINUITY and NEXT_TASKS. Documentation only; no production C#/SQL/opcode/config changes, no build, no packet capture, no Client runtime or live-server verification.


## 2026-12-18 — Type155 Emblem-count evaluator and mission ACK round-trip resolved

- Identified `0x14172DC30` as Client `getAchievedPoint`; it resolves condition definition by conditionNum and dispatches on the type field at +0x08. Type155 (`0x9B`) dispatches to `0x1417321CA` (jump-table index 153, selector 77).
- Type155 case obtains `CTREmblemManager` singleton through `0x141043A30` (global `0x142B2F4F0`; RTTI vtable `0x141ECCFA8`), calls `0x14104B110` to enumerate `tblEmblemInfo` records, and returns the number appended by the Type-3 predicate via `0x14034FCD0`.
- `0x14104B110` reads EmblemInfo `fdHiddenRank` at +0x3C as a key into CClientItemList+0x20, requires Type-3 descriptor and linked +0xB0 descriptor, calls recursive predicate `0x140CB7B10`, and appends qualifying EmblemInfo records. The manager initializer `0x141043B80` loads `script/mission/tblEmblemInfo.txt` through parser `0x141043D80`.
- The Type-3 predicate's per-character inventory leaf uses the Avatar Item cache populated by `GET_AVATAR_ITEMS_ACK` (RawWire 1843 / Logical 1435) via `CTRNetEventHandler` slot 351 / `0x141602530`. `NetItemInfo` ItemDescNum +0x06 and m_count +0x1A are confirmed; this is an upstream inventory cache, not the Type155 progress store.
- Client progress return path: `MISSION_USER_MISSION_UPDATE_ACK` RawWire 1749 / Logical 1903 parses two 8-byte values and dispatches slot 234 / `0x1415EB460` to `0x141725F10`, which updates mission condition state. Server `MissionHolder.UpdateByCondition` kind 15 only recalculates Type154; Type155 uses client-supplied achievedPoint. Server `ItemHandle` uses `usp_getCharacterAvatarItem`, but the procedure definition and server-side EmblemInfo mirror are absent from tracked source/migrations.
- Updated Type155 StateContext, Server/Emblem crosswalk, recursive predicate, collective resource/ownership reports, AI continuity, NEXT_TASKS, TECHNICAL_FINDINGS and MASTER_PROGRESS. Documentation only; no production C#/SQL/opcode/config changes, no build, no DB runtime, no packet capture and no live-client test.


## 2026-12-18 — Type155 Type-3 recursive branch map and Emblem manager identity

- Confirmed `0x141043A30` returns the `CTREmblemManager` singleton at `0x142B2F4F0`; RTTI vtable `0x141ECCFA8` names `CTREmblemManager`. Its initializer `0x141043B80` loads `script/mission/tblEmblemInfo.txt` through parser `0x141043D80`.
- Corrected the EmblemInfo field: the Type155 walker uses `fdHiddenRank` at metadata `+0x3C` as the lookup key into CClientItemList+0x20; it is not `fdItemNum` or a generic Item ID field.
- Mapped the Type-3 predicate branches: normal per-character Avatar Item leaf via `0x1412889F0` -> `0x141288B00`; fallback membership maps at shared context +0xE78/+0xE88 via `0x141288A80`/`0x141288AC0`; auxiliary global maps at `0x142B43F40` and `0x142B43F60` via `0x14128B280`/`0x14128B8D0`; Type-4 and nested child vectors at +0xD0/+0xB0/+0xB8; flags +0x4C, WORD+0x02, child+0x56. Exact map ownership/flag semantics remain open; do not label auxiliary maps CollectiveAttr without proof.
- Updated StateContext Section 43, Server/Emblem crosswalk Section 12, Recursive Predicate report, AI continuity, NEXT_TASKS and TECHNICAL_FINDINGS. No production code/SQL changes, no build, no DB runtime, no packet capture or live-client test.


## 2026-12-18 — User DB Library artifacts identify Emblem procedure candidates

- Searched the user's Library for the actual `usp_getCharacterAvatarItem` and Emblem stored-procedure definitions. Found a Nov 7 `tr_game_db` procedure-name inventory listing `usp_emblem_AcquireEmblem`, `usp_emblem_AddUserEmblemPoint`, `usp_emblem_GetEmblemInfo`, `usp_emblem_GetEmblemUserInfo`, and `usp_getCharacterAvatarItem`.
- Found a Nov 25 Navicat protocol trace showing `SHOW CREATE PROCEDURE usp_getCharacterAvatarItem`, a call with `(-1,-1)` selectors, and a read-only owned-character query joining `tblAvatarUserCharacter`, `EssenAvatarItemCPKRef`, and `tblAvatarItemDesc`. The trace does not include the returned CREATE body.
- C# currently calls `usp_emblem_AcquireEmblem` only; Emblem Event/User Info request handlers remain static ACKs and do not call the listed GetEmblem procedures. The DB procedure names are leads only; no semantics or writes are inferred.
- Updated Server/Emblem crosswalk, AI continuity and NEXT_TASKS. No live DB query or mutation was executed.


## 2026-12-18 — Emblem Event/User Info ACK consumers separated from Type155

- Client `EMBLEM_EVENT_LIST_ACK` (RawWire 1056 / Logical 1648) parses a record vector and dispatches CTRNetEventHandler slot 267 to `0x1415ECBF0` -> `CTREmblemManager` handler `0x141049100`, which accesses the manager event tree at `+0xD0`.
- Client `EMBLEM_USER_INFO_LIST_ACK` (RawWire 939 / Logical 1571) parses user-info records into a separate object buffer at `+0x93D8`; its final callback slot 268 targets `0x140029BC0` (`ret 0`).
- Type155 evaluator enumerates the static `tblEmblemInfo` tree at `CTREmblemManager+0x10`, not the Emblem event tree at `+0xD0` or the separate user-info buffer. The Server placeholder ACKs remain a separate Emblem UI gap and are not proven inputs to Type155 achievedPoint.
- Added Section 15 to Server/Emblem crosswalk. No production code/SQL changes or runtime tests.


## 2026-12-18 — Identified Type-3 predicate's EndGameBonus auxiliary map

- The Type-3 predicate special branch at descriptor `+0x4C` / WORD `+0x02 == 0xC8` queries global map `0x142B43F40` through `0x14128B280` / `0x14128B630`.
- Traced a population path labeled `EndGameBonus`: caller `0x1415D0E89` passes the `EndGameBonus` resource label into `0x1415D0EC0`, which uses `0x14128B280` and map builder `0x14128B320`. Therefore this auxiliary map is associated with EndGameBonus data; it is not proven to be CollectiveAttr.
- A separate map bundle at `0x142B43F60` is accessed through `0x14128B8D0` by the special `+0x138` / `0x438` predicate branch; its owner remains unresolved.
- Updated StateContext Section 43, Server crosswalk Section 12, AI continuity, NEXT_TASKS and work history. No production changes or runtime tests.
