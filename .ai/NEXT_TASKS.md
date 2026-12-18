# NEXT TASKS — R188607

Last consolidated: 2026-12-18  
Work branch: `work/r187237-room-inner-opcode-compat`

## P0 — Resume immediately: Type155 data provenance

Source of truth:
- `reports/R188607/R188607_Type155_StateContext_ConditionType_Trace.md`
- `reports/R188607/R188607_Type155_Collective_Condition_Resource_Crosswalk.md`
- `reports/R188607/R188607_Type155_Server_Mission_Emblem_Crosswalk.md`
- `reports/R188607/R188607_Type155_RecursivePredicate_ResourceMap_Trace.md`

Tasks:
1. Client Type155 evaluator is resolved: `getAchievedPoint` type 155 (`0x9B`) at `0x1417321CA` counts Emblem metadata rows whose Type-3 predicate succeeds. `0x141602530` only populates the upstream per-character Avatar Item cache from `GET_AVATAR_ITEMS_ACK`. Focus now on Server authority: `MissionHolder.UpdateByCondition` kind 15 only overrides Type154; Type155 accepts client achievedPoint. Find the authoritative Emblem metadata + item inventory source and design a server-side equivalent.
2. Live `SHOW CREATE PROCEDURE` bodies for all five routines are supplied and reviewed (see `R188607_Type155_Server_Mission_Emblem_Crosswalk.md` §§16–17). The user has now supplied database export artifacts, archived under `database/reference-dumps/`; always inspect that directory before asking for SQL again. The database-creation script and `tr_game_db_log` schema dump are available (8 log tables, no row data). The 175,143,181-byte `tr_game_db_utf8mb4.sql` attachment was mounted only as an LFS pointer, so the main game schema/procedure payload remains uninspected; recover its actual bytes before requesting overlapping definitions. Once accessible, search it for `tblEmblemInfo`, `tblAvatarItemDescEx`, `EssenAvatarItemCPKRef`, `tblEmblemUserInfo`, `GameDataEmblemIssue`, and `usp_giveItemByDescNum`. If those definitions are genuinely absent from the dump, then request only the missing live definitions. The existing Avatar Item reader/ACK crosswalk and Emblem procedure conclusions remain as documented in §§16–17.
3. Continue the Type-3 predicate branch map from `R188607_Type155_RecursivePredicate_ResourceMap_Trace.md`. The +0xE88 fallback is now traced to the Client KeepItemList membership-item set: RawWire 430 `eServer_GET_MEMBERSHIPITEM_INFO` builds a DWORD vector and dispatches through CNetClientManager interface +0x6610 slot +0x350; RawWire 1601 `eServer_REMOVE_MEMBERSHIPITEM_INFO` builds the same filtered vector and dispatches slot +0x358. These correspond to CTRNetEventHandler vtable methods `0x1415D0530` (rebuild +0xE88) and `0x1415D06D0` (erase +0xE88); the erase method logs `CKeepItemList::deleteMembershipItem`. The first DWORD is compared with manager field +0x6944 (semantic name unresolved); the second DWORD is inserted/erased unchanged (exact key domain still unresolved). The ZombieMode +0x350 call is withdrawn as a producer: its 0x40-byte bucket is a list/map structure and its dynamic target is not proven; see report §18. MyRoom GET/SET ACKs are separate full-slot-record paths, not the +0xE88 source. Server gap: `LoginUnknownResponse3.cs` is an empty GET placeholder (`count=0`), no send site was found in the inspected login flow, and no REMOVE sender or authoritative KeepItemList DB source is present in inspected code. `ItemHolder.LoadItemSetInfo` does load `tblavataritemsetdesc` / `tblavataritemsetattr` into `SetItemDescTableEx`; `SetMemberItemDesc.m_memberItemDescNum` is matched against Avatar ItemDescNum, but no link to the KeepItemList packet is proven. RoomServer `GameRoom_DeleteKeepItem` / `GameRoom_LockKeepItem` use separate `STORAGE_ITEM_UPDATE` packets. Find the authoritative KeepItemList data owner/table/procedure and acquisition/removal flows before implementing senders; the main SQL dump is currently only an LFS pointer. Separately resolve the +0xE78 tree caller/source for `0x1415D04C0`, then the four auxiliary bundle tree writers and global set at `0x142B43F40`. Do not assume the KeepItemList key equals ItemDescEx `fdNum` or EmblemInfo `fdHiddenRank` without proof. Preserve separate Emblem metadata ID 155, Helper condition Type155 and Avatar Character ID.
4. Verify the exact `tblEmblemInfo.txt` fields and Type-3 linked descriptor semantics against actual resource rows; quantify which Emblem records contribute to Type155.
5. Trace CClientItemList `+0x90` ConditionDesc data and separate CCollectiveAttrBuilder trees only where a consumer proves a link to Type155.
6. Server source crosswalk: `Mission.Handle_UpdateMission` accepts conditionNum/achievedPoint pairs; kind 15 currently has a Type154 authoritative Individual Record override only. Type155 follows generic client-supplied progress. `Handle_AcquireEmblem` calls `usp_emblem_AcquireEmblem` separately; Emblem Event List/User Info requests still route to static placeholder ACKs. Do not reuse these paths without proving schema and ownership.
7. Implement no Type155 logic until the server-side equivalent of the Client EmblemInfo `fdHiddenRank` enumeration + full recursive Type-3 predicate (Avatar Item cache, fallback sets and auxiliary maps) is grounded in authoritative SQL/resource sources and tests.

## P1 — Lobby Event Foundation

Source: `reports/R188607/R188607_Lobby_Event_Foundation_Audit.md`

1. Prove GUI action binding / live callback path for Lobby Event / EventChannel entry. Keep `LobbyEvent`, `LobbyBtn`, `EventChannelBtn`, and `RenewalChannelBtn` distinct.
2. Resolve Event Mission Status ACK's 23-byte field semantics; 27-byte body length alone is not completion.
3. Trace fixed Lobby Quest User Info payload and verify current R188607 Client expectations.
4. Build actual request-to-handler-to-ACK and DB matrix for Lobby Event.
5. Then continue Collection Helper Foundation; logical REQ 1747 generic empty ACK needs authoritative user-data schema and progress source.

## P2 — Whole-server foundation audit

Source: `reports/R188607/R188607_Whole_Server_Architecture_Inventory.md`

1. Trace startup/session ownership across LoadBalanceServer, AgentServer, RoomServer, CommunityAgentServer and RelayServer.
2. Verify immutable profile propagation through all connection and packet bridges; locate static mutable profile state and fallback paths.
3. Generate opcode dispatch matrix from actual source references, classified real/delegated/generic-empty/ignored/unhandled.
4. For each domain, record DB reads/writes, transaction boundaries and tests.
5. Expand CI to full solution build and full applicable acceptance suite after establishing safe baseline.

## P3 — Feature completeness and verification

- Account/player data, inventory/item lifecycle, currency/economy, character/avatar/stats, social/community, room/gameplay and relay all require source-path and DB transaction audits.
- Reward Step must not be implemented by blindly reusing legacy grant SQL; prove packet parser, reward row fields and persistence owner first.
- MyRoom: consult prior investigation and retain stats support; do not make unrelated edits while resolving Type155/Event tasks.
- Finish with full Release build, acceptance tests, clean server startup, DB integration and live R188607 Client test.

## Stop conditions

- Do not ask user to repeat context already in continuity/docs.
- Do not change opcode mappings, SQL schema or production behavior based only on numeric coincidence or resource-key intersection.
- Do not introduce separate profile ports; current operating model selects one profile/server instance at a time.
- Do not report completion percentages without defining denominator and evidence threshold.
