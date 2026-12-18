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
5. `reports/R188607/R188607_Type155_RecursivePredicate_ResourceMap_Trace.md`

Do not restart prior scans. Type155 Client evaluator is now directly proven: `0x14172DC30` resolves the mission condition definition by conditionNum and dispatches on `fdType` at definition+0x08; Type155 (`0x9B`) dispatches to `0x1417321CA`. That case calls Emblem manager `0x141043A30`, then `0x14104B110` to enumerate Emblem metadata records, read EmblemInfo `fdHiddenRank` at metadata+0x3C as the lookup key, resolve CClientItemList+0x20, require Type 3 and linked descriptor +0xB0, and call recursive predicate `0x140CB7B10`; it appends each qualifying Emblem record and `0x14034FCD0` returns the vector length. Therefore Type155 achievedPoint is the count of Emblem metadata entries whose Type-3 predicate succeeds. The predicate's normal leaf checks per-character Avatar Item ownership via `0x1412889F0` -> `0x141288B00`; special descriptors also query context maps +0xE78/+0xE88 and EndGameBonus-associated map at `0x142B43F40` and an unresolved auxiliary map bundle at `0x142B43F60`. Type-4 and nested child vectors +0xD0/+0xB0/+0xB8 recurse; +0x4C, WORD+0x02 and child +0x56 control special branches. Exact map ownership and flag semantics remain unresolved. The cache is populated by `GET_AVATAR_ITEMS_ACK` RawWire 1843 / Logical 1435: Client parser `0x1406D5DDD` calls `CTRNetEventHandler` vtable slot 351 (`+0xAF8`) / `0x141602530` with Character ID and 0x24-byte `NetItemInfo` records; `0x141287BB0` builds the per-character index. `NetItemInfo` ItemDescNum is +0x06 and `m_count` is +0x1A. Thus `0x141602530` is the Avatar Item cache updater, not the Type155 progress writer, but that cache is an upstream input to Type155.

Client mission progress round-trip: `MISSION_USER_MISSION_UPDATE_ACK` RawWire 1749 / Logical 1903 parses two 8-byte values at `0x1406CF1CA`, dispatches `CTRNetEventHandler` slot 234 (`+0x750`) / `0x1415EB460`, and `0x141725F10` updates the mission condition state. Server `UpdateMission_ACK.cs` serializes kind, missionNum, conditionNum, achievedPoint as four Int32 values. `Mission.Handle_UpdateMission` accepts conditionNum/value pairs. In inspected `MissionHolder.UpdateByCondition`, kind 15 has an authoritative override only for Type154 (Individual Game Record distance/100); Type155 currently follows the generic client-supplied achievedPoint path. `ConditionDBCheck` has no Type155 case in the inspected switch. Live SQL definitions for all five routines are now supplied and documented in `R188607_Type155_Server_Mission_Emblem_Crosswalk.md` §§16–17. AgentServer `ItemHandle` -> `usp_getCharacterAvatarItem` -> `NetItemInfo` -> `GET_AVATAR_ITEMS_ACK` source path is verified; serializer fields and paging are documented in §17. `usp_getCharacterAvatarItem` unions `tblAvatarUser` + `tblAvatarUserCharacter`, joins `EssenAvatarItemCPKRef`, and filters by character/position; this establishes the DB source for per-character Avatar Item cache rows. `usp_emblem_AcquireEmblem` resolves Emblem item/supply data, checks duplicate ownership in `tblAvatarUser`, updates global issue counts and an existing `tblEmblemUserInfo` row, grants `fdItemNum` plus optional farm item via `usp_giveItemByDescNum`, and returns `ret,irank`; `rankResult` is unused and the user-info UPDATE has no INSERT in this body. `usp_emblem_AddUserEmblemPoint` updates a separate rank-point aggregate. `usp_emblem_GetEmblemInfo` returns catalog/issue fields but omits `fdHiddenRank`; `usp_emblem_GetEmblemUserInfo` returns per-user emblemNum/missionPoint/rank/acquiredCount/expired. These bodies do not provide a direct Type155 count or the fallback/auxiliary map sources. Next obtain live CREATE TABLE for `tblEmblemInfo`, `tblAvatarItemDescEx`, `EssenAvatarItemCPKRef`, `tblEmblemUserInfo`, `GameDataEmblemIssue`, and CREATE PROCEDURE `usp_giveItemByDescNum`; then map keys and creation/ownership paths before implementing. Emblem Event/User Info ACKs remain static placeholders.

The +0x20 registry writer is proven through the `tblAvatarItemDesc.txt` loader path `0x140CC1520` and its receiver/tree contract; do not cite `0x14002A880` as an insertion helper (it is only `inc qword ptr [rcx+0x8]; ret`, as corrected in the focused trace). Node key/value are +0x20/+0x28, descriptor Item ID/type are +0x1C/+0x20. `tblAvatarItemDescEx.txt` -> `0x140CC02E0` resolves two keys (row elements +0x60/+0x78; columns 5/6) and, for non-Type-4 records including Type 3, attaches the second descriptor pointer at first descriptor+0xB0. The +0xB0 field is a linked descriptor pointer, not the final payload itself. Collective ownership remains split: `ScriptCollectiveAttrConditionDesc` -> CClientItemList+0x90; `EssenCollectiveAttr`/`EssenCollectiveRequiredCondition` -> separate CCollectiveAttrBuilder via `0x1419708C0`. Server crosswalk: Collection Mission is a separate legacy path (`EssenCollectionMissionInfo`, `usp_collectionMission_GetUserMission`, missionKind 11); inspected ACK serializes configured definitions, not loaded user rows. `Mission.Handle_AcquireEmblem` separately calls `usp_emblem_AcquireEmblem`; its inspected C# path does not calculate Type155 Emblem count. Static placeholder Emblem Event List/User Info ACKs remain separate. See `R188607_Type155_Server_Mission_Emblem_Crosswalk.md`. Do not equate Helper condition Type155 with Emblem metadata ID 155 or Character ID.

Important guardrails: Emblem identifier 155 is not Helper condition Type 155; matching keys/resource names are not ownership/progress; do not conflate `CClientItemList+0x20` with `CCollectiveAttrBuilder+0x20`. Type155 directly consumes the ItemDescEx +0xB0 linked Type-3 descriptor; exact nested child-field semantics and the relationship to durable Emblem acquisition remain unproven. The earlier parser/receiver attribution to TLS resource-registry is superseded in the focused reports. Previously rejected helper paths and evidence are documented—do not repeat them.

## Next workstreams
- P1 Lobby Event: `reports/R188607/R188607_Lobby_Event_Foundation_Audit.md`. Prove GUI action/live callback, 23-byte Event Status ACK semantics, fixed User Info payload, request-handler-ACK/DB matrix; then Collection Helper Foundation.
- P2 architecture: `reports/R188607/R188607_Whole_Server_Architecture_Inventory.md`. Trace service/session ownership, profile propagation, dispatch matrix, DB transactions, then broaden CI.
- MyRoom is not the current active task. If resumed, preserve stats and prior SaveCharSetting constraints; avoid unrelated edits.

## Database reference evidence
- User-supplied database artifacts are archived under `database/reference-dumps/`; read its `README.md` before requesting or searching SQL evidence. The database-creation script and `tr_game_db_log` schema dump are committed with SHA-256 provenance. The supplied 175,143,181-byte `tr_game_db` attachment arrived in this workspace only as an LFS pointer (OID `0777dd38e1bfa7884d05abf82eb3d3a7f5f82439f265d2390d94b5e1d0a08076`), so its SQL payload has not yet been inspected or archived; do not claim that the main game schema is absent based on this pointer.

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


Latest Type155 milestone (2026-12-18): the user-supplied R188607 executable was statically re-inspected (SHA-256 `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`). Full ItemDescEx and EmblemInfo resources show 76,539 ItemDescEx rows, 1,420 EmblemInfo rows, 1,419 distinct fdHiddenRank keys, and 305 distinct key intersections with ItemDescEx fdNum. This is only a resource-key crosswalk, not a Type155 achieved count. A new focused report documents ItemDescEx loader structure, Type-3 recursive branches, singleton fallback sets at +0xE78/+0xE88 (owner and initialization proven; population semantics unresolved), and separate global/auxiliary condition-map structures. Next P0 step: trace insertion/update writers for +0xE78/+0xE88 and the four auxiliary trees; resolve exact ItemDescEx parsed CSV columns and target ItemDesc rows. No production code, build, DB runtime or live-client verification.


Latest Type155 follow-on (2026-12-18): writer methods for the Avatar/state-manager fallback trees are now located. `0x1415D04C0` replaces singleton +0xE78 from a supplied tree; `0x1415D0530` rebuilds +0xE88 from a DWORD vector; `0x1415D06D0` erases keys from +0xE88. The erase method logs CTRMyRoomFavorSlotInfoManager FAVOR_SLOT result-reason strings, tying +0xE88 to MyRoom Favor Slot handling. Type155 tests both maps by the linked descriptor's +0x1C key, so some Type155 conditions may depend on MyRoom Favor Slot state. Next trace the upstream packet/callback and key semantics, then crosswalk the exact data to server MyRoom slot procedures; do not assume DWORDs are ItemDescNum without proof.


Latest Type155 MyRoom source crosswalk (2026-12-18): the Client +0xE88 map rebuild/erase methods are associated with FAVOR_SLOT error handling. Server-side MyRoomHandle already implements GET_USERSLOT_INFO and SET_SLOTITEM_SETTING; the ACK returns each slot number/name and Real+Costume Avatar fields/mode from usp_myRoomGetUserSlotInfo / UserMyRoomSlotSettingInfo. This is a plausible source for the Client vector, but the Client ACK parser has not been connected to 0x1415D0530. Exact map key meaning remains unknown (slot number vs flattened ItemDescNum vs other). Next P0: trace Client GET_USERSLOT_INFO_ACK and SET_SLOTITEM_SETTING_ACK parser to prove the DWORD values, then map them to server MyRoom rows. No production code changed.


Latest Client-side Type155/MyRoom refinement (2026-12-18): R188607 strings confirm the central CNetClientManager::_onRecvMyRoomProtocol dispatcher and MyRoom GET_USERSLOT_INFO_ACK / SET_SLOTITEM_SETTING_ACK / PAY_MYROOMSLOT_RESULT_ACK subprotocol names. Client function 0x1411558D0 indexes a per-slot array at object +0x1380 with stride 0x368, consistent with cached slot records. Working hypothesis: +0xE88 DWORD set may be flattened ItemDescNums from saved Real/Costume Avatar presets; this is not proven because the ACK parser has not been connected to 0x1415D0530. Next task remains tracing that parser and proving vector key semantics.
