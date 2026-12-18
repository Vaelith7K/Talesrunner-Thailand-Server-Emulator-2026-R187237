# NEXT TASKS — R188607

Last consolidated: 2026-12-18  
Work branch: `work/r187237-room-inner-opcode-compat`

## P0 — Resume immediately: Type155 data provenance

Source of truth:
- `reports/R188607/R188607_Type155_StateContext_ConditionType_Trace.md`
- `reports/R188607/R188607_Type155_Collective_Condition_Resource_Crosswalk.md`
- `reports/R188607/R188607_Type155_Server_Mission_Emblem_Crosswalk.md`
- `reports/R188607/R188607_Type155_RecursivePredicate_ResourceMap_Trace.md`

### Proven Client contract
1. Type155 evaluator is resolved: `getAchievedPoint` type 155 (`0x9B`) at `0x1417321CA` counts Emblem metadata rows whose Type-3 predicate succeeds. `0x141602530` populates the upstream per-character Avatar Item cache from `GET_AVATAR_ITEMS_ACK`; it is not the membership-list writer.
2. The Type-3 fallback predicate uses the linked ItemDesc descriptor DWORD `+0x1C`. Client `CClientItemList::_loadItemDescEx` and `_loadItemDesc` diagnostics explicitly name that field **ItemNum**. The predicate checks the ordinary Avatar Item cache first, then (when allowed by manager `+0xE70`) checks `+0xE78` then `+0xE88` as OR fallbacks.
3. `+0xE88` is the KeepItemList membership ItemNum set. RawWire 430 GET reads count + two-DWORD records, filters DWORD 1 against `CNetClientManager+0x6944`, and stores DWORD 2 unchanged. RawWire 1601 REMOVE applies the same filter and erases DWORD 2. The observed global dispatcher's `+0x6944` baseline is zero and no nonzero direct store was found; the field's semantic label remains unknown.
4. The +0xE88 set is consumed by MyRoom UI: predicate `0x140CB82D0` checks ItemNum against +0xE88; MyRoom UI `0x1412B302A` displays `MYROOM_MEMBERSHIP_ITEM_MSG` when true. This is a consumer link, not a producer link.
5. MyRoom GET_USERSLOT_INFO_ACK callback `0x141611AD0` refreshes both Avatar halves and forwards complete `0x190)-byte slot records to Favor Slot UI. It does not project a DWORD vector or call +0xE88 writer `0x1415D0530`. The proposed slot-ACK -> membership-list producer chain is rejected for this Client path. MyRoom Favorites, storage-keeping, and Avatar equipment-set bonuses remain separate.
6. `+0xE78` is the PC Room item-info tree populated by Client RawWire 6 `eServer_GET_PCROOMITEM_INFO`: body selector BYTE + count DWORD + two-DWORD records; record DWORD 1 is compared with shared Client manager byte `+0x1F8`, DWORD 2 is stored as the tree key. RawWire 7 `eServer_GET_PCROOMUSER_LUCKY_BONUS` also writes `+0x1F8`. Both are Server->Client by same-dispatcher cross-check against login ACK RawWire 2; LoginPathRegister's Rx classification for 6/7 is unverified/likely wrong.
7. Server ItemNum bridge is a strong candidate, not yet a final proof: Client resource descriptor ItemNum -> DB `tblAvatarItemDesc.fdItemNum` -> inventory `fdItemDescNum`. Current Server `ItemHolder` populates `EssenAvatarItemCPKRef` from `tblAvatarItemDesc.fdItemNum`; MyRoom/Item handlers join it to `fdItemDescNum`. Supplied SQL for `usp_myRoomGetCharacterSetting` compares those values directly. However `ItemDataFromDatabase` exposes `m_iItemDescNum` and `m_iSupplyItemDescNum`, not a separate `m_iItemNum`; do not assume equality or inequality until the DDL/procedure/resource row is checked.

### Current Server lifecycle gap
8. Current R188607 retains `LoginUnknownResponse1/2/3` zero-list serializers but their constructors discard `last`; current `LoginTrafficManager.LoginProcess` omits all three. The old public `TR_SERVER_20210601` comparison sent them after LoginUserInfo + HackTools and before GameServerSetting (PC Room Fill(5), PC Room bonus Int32 0, Membership count 0, each followed by `last`). The later `TalesLand_Server` comparison also omits them. Historical order is comparison only; do not restore empty packets without current protocol/data proof.
9. `LoginTrafficManager.RequestLogin` calls `usp_login(... regpcroom=-1 ...)`; meaning and result/table dependencies are unknown. No current active PC Room/Membership sender or authoritative query was found. RawWire 430 -> Logical 712 exists in the R188607 opcode manifest; RawWire 1601 has no logical enum/manifest entry. Do not add mappings from numeric coincidence.
10. ZombieMode's +0x350 call remains withdrawn as a +0xE88 producer: its argument is a composite 0x40-byte state element and dynamic vtable is unproven. See recursive report §§17–18.

### Immediate research tasks
1. Recover the actual 175,143,181-byte `tr_game_db_utf8mb4.sql` LFS object. Current accessible artifact is only a 134-byte pointer; `make_db.sql` creates schemas and `tr_game_db_log_utf8mb4.sql` contains eight log tables only. Do not repeat searches over the pointer.
2. If LFS recovery is impossible, request only the missing live definitions: `SHOW CREATE TABLE tblAvatarItemDesc`, `SHOW CREATE PROCEDURE usp_getItemDescNum`, `SHOW CREATE PROCEDURE usp_login`, and the authoritative table/procedure that produces membership ItemNum rows and PC Room ItemNum rows. Existing five Emblem procedures and the supplied MyRoom CPK SQL have already been reviewed; do not ask the user to repeat them.
3. Prove or reject the candidate bridge with one matched Client `tblAvatarItemDesc.txt` row, DB `tblAvatarItemDesc.fdItemNum`, and user inventory `fdItemDescNum`. Determine which ItemDescEx linked field (`fdVirtualItemDescNum` vs `fdSupplyItemDescNum`) becomes the Type-3 descriptor at `+0xB0); keep Emblem metadata `fdHiddenRank`, ItemDescEx `fdNum`, and runtime ItemNum separate.
4. Find the authoritative KeepItemList membership table/query and acquisition/removal transaction. The Client +0xE88 consumer is MyRoom membership-item handling, but MyRoom slot ACK and Favorites procedures are not its direct producer. Identify what the first DWORD filter means (baseline zero; semantics unresolved).
5. Find the authoritative PC Room ItemNum source and the meaning of selector/status byte `+0x1F8); inspect `usp_login.regpcroom` only after obtaining its definition. Current Server's zero-list stubs are not active in LoginProcess.
6. Continue Type155 server authority: `MissionHolder.UpdateByCondition` kind 15 only overrides Type154; Type155 accepts client achievedPoint. Establish the server equivalent of EmblemInfo `fdHiddenRank` enumeration + full recursive Type-3 predicate (Avatar Item cache, ItemNum fallback sets and auxiliary maps) before implementation.
7. Verify exact `tblEmblemInfo.txt` fields and quantify which Emblem rows contribute to Type155. Continue ConditionDesc/CollectiveAttrBuilder tracing only where a consumer proves a link.
8. No production code, SQL, opcode map, or runtime config changes until the source/query ownership, key conversion, lifecycle, and tests are grounded.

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
