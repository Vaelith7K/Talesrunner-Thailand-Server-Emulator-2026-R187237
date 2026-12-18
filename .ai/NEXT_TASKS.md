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
3. Continue the Type-3 predicate branch map from `R188607_Type155_RecursivePredicate_ResourceMap_Trace.md`. Writers for singleton +0xE78/+0xE88 are identified; +0xE88's rebuild/erase path is associated with CTRMyRoomFavorSlotInfoManager FAVOR_SLOT handling. The R188607 Client ACK parser is proven: dispatcher `0x14071B2C0`, GET_USERSLOT_INFO_ACK subprotocol 70 at `0x14071C829`, and SET_SLOTITEM_SETTING_ACK subprotocol 67 at `0x14071C745`. GET ACK passes the complete 0x190-stride slot-record vector to event-handler vtable +0x1900. The SET ACK callback at +0x18F8 is strongly identified as `0x141298280` (`CTRMyRoomFavorSlotInfoManager::onRecvMyRoomSetSlotItemSetting`): it merges the dual-Avatar+mode payload into the local slot-record vector by slot number, using helper `0x141297AD0`. This proves local record identity is slot number, but does NOT prove +0xE88 DWORD keys are slot numbers. Further disassembly proves `0x1415D0530` inserts each supplied DWORD unchanged as the +0xE88 tree key (node key offsets +0x1C/+0x20); `0x1415D06D0` erases by the same raw DWORD. Thus the vector already contains final keys, but their domain meaning remains unknown. The vtable is now RTTI-identified as `CTRNetEventHandler` (`0x141F51F08`). GET ACK callback +0x1900 resolves to `0x141611AD0`: it processes both Avatar halves in each 0x190-byte record, deep-copies the full records and forwards them to the Favor Slot UI/state manager; this path does not build a DWORD vector or directly call +0xE88 writer `0x1415D0530`. SET ACK +0x18F8 resolves through `0x1416118A0` to the slot-number merge at `0x141298280`; PAY ACK +0x1908 resolves through `0x141611D20` to `0x141299180`. Next find the actual caller(s) of CTRNetEventHandler vtable +0x350 / `0x1415D0530` and prove the vector source/key domain; separately find the caller/tree source for +0x338 / `0x1415D04C0` (+0xE78). Do not assume slot numbers or flattened ItemDescNums. Then trace all four auxiliary bundle tree writers. The global set at `0x142B43F40` has a generic vector-to-tree loader path, but its exact resource-name binding still needs proof. Preserve separate Emblem metadata ID 155, Helper condition Type155 and Avatar Character ID.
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
