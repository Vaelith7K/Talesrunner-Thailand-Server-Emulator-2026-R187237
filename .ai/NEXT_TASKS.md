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
1. Type155 evaluator enumerates Client EmblemInfo resource rows. It reads a 32-bit key at record data `+0x3C`, searches Client `CClientItemList +0x20` by that value (ItemEX `fdNum`), then requires Type 3, non-null `+0xB0`, and recursive predicate success. The researched Client resource labels this key `fdHiddenRank`; do not equate it with SQL `tblEmblemInfo.fdHiddenRank` (`TINYINT`) until the Client-resource/DB bridge is proven.
2. The ItemEX row provides `fdVirtualItemDescNum` and `fdSupplyItemDescNum`; Client `_loadItemDescEx` resolves both and attaches the second at `+0xB0`. Concrete Client-resource candidate: key 41013 -> ItemEX `fdNum=41013`, virtual descriptor 76183, supply descriptor 76177. Keep the Client resource field label separate from the SQL `fdHiddenRank` column.
3. The final Type155 fallback key is the linked descriptor's DWORD `+0x1C), explicitly named **ItemNum** by Client `CClientItemList::_loadItemDesc` / `_loadItemDescEx` diagnostics. Do not substitute Emblem ID 155, hidden-rank/ItemEX key 41013, reward ItemNum 41014, or supply descriptor key 76177.
4. The Type-3 predicate checks ordinary per-character Avatar Item cache first, then (when allowed by manager `+0xE70`) checks `+0xE78` then `+0xE88` as OR fallbacks.
5. `+0xE88` is the KeepItemList membership ItemNum set. RawWire 430 GET reads count + two-DWORD records, filters DWORD 1 against `CNetClientManager+0x6944`, and stores DWORD 2 unchanged. RawWire 1601 REMOVE applies the same filter and erases DWORD 2. Observed `+0x6944` baseline is zero; no nonzero direct store was found, and its semantic label remains unknown.
6. +0xE88 is consumed by MyRoom UI: predicate `0x140CB82D0` checks linked ItemNum against +0xE88; MyRoom UI `0x1412B302A` displays `MYROOM_MEMBERSHIP_ITEM_MSG` when true. This is a consumer link, not a producer link. MyRoom GET_USERSLOT_INFO_ACK callback `0x141611AD0` clones full `0x190)-byte slot records and forwards them to Favor Slot UI; it does not call +0xE88 writer `0x1415D0530`. Favorites/slot persistence, storage-keeping, and Avatar equipment-set bonuses remain separate.
7. `+0xE78` is the PC Room item-info tree populated by Client RawWire 6 `eServer_GET_PCROOMITEM_INFO`: selector BYTE + count DWORD + two-DWORD records; record DWORD 1 is compared with shared Client manager byte `+0x1F8`, DWORD 2 is stored as tree key. RawWire 7 `eServer_GET_PCROOMUSER_LUCKY_BONUS` also writes `+0x1F8`. Both are Server->Client by same-dispatcher cross-check against login ACK RawWire 2; LoginPathRegister's Rx classification for 6/7 is unverified/likely wrong.
8. Strong Server ItemNum bridge: public historical `usp_getItemDescNum` selects `tblAvatarItemDesc.fdItemNum AS itemdescnum` and `fdSupplyItemDescNum AS supplyItemDescNum`; current Server `ItemDataFromDatabase` mirrors these fields. Current `ItemHolder` fills `EssenAvatarItemCPKRef` from `tblAvatarItemDesc.fdItemNum`, and MyRoom/Item handlers join it to inventory `fdItemDescNum`. Supplied SQL for `usp_myRoomGetCharacterSetting` compares those values directly. Thus `m_iItemDescNum` may already carry the Client ItemNum numeric value; do not add a duplicate field. R188607 DDL and a matched base descriptor row are still required.
9. Historical public ItemEX DDL has composite PK `(fdVirtualItemDescNum, fdSupplyItemDescNum)`, no unique constraint on `fdNum`, but historical data had 2,227 rows with 2,227 distinct `fdNum` values. Client resource crosswalk has 305 EmblemInfo lookup-key / ItemEX `fdNum` intersections (the resource header labels the key `fdHiddenRank`; SQL mirror remains unresolved). Verify current R188607 uniqueness before using `fdNum` as a DB lookup key.

### Current Server lifecycle gap
10. Current R188607 retains `LoginUnknownResponse1/2/3` zero-list serializers but constructors discard `last`; current `LoginTrafficManager.LoginProcess` omits all three. Historical `TR_SERVER_20210601` sent them after LoginUserInfo + HackTools and before GameServerSetting (PC Room Fill(5), PC Room bonus Int32 0, Membership count 0, each followed by `last`). Later `TalesLand_Server` also omits them. Historical order is comparison only; do not restore empty packets without current protocol/data proof.
11. `LoginTrafficManager.RequestLogin` calls `usp_login(... regpcroom=-1 ...)`; meaning and result/table dependencies unknown. No current active PC Room/Membership sender or authoritative query was found. RawWire 430 -> Logical 712 exists in the R188607 opcode manifest; RawWire 1601 has no logical enum/manifest entry.
12. ZombieMode's +0x350 call remains withdrawn as a +0xE88 producer: its argument is a composite 0x40-byte state element and dynamic vtable is unproven.

### Immediate research tasks
1. **Main SQL payload recovery status (checked 2026-12-19): BLOCKED from current sources.** The Library copy `tr_game_db_utf8mb4.sql` is exactly 134 bytes (LFS pointer only); the expected main-dump path is not present in the target branch tree (GitHub file lookup returns 404). The only committed reference-dump files are `20260923_make_db.sql` and `20260923_tr_game_db_log_utf8mb4.sql`. Do not repeat the same branch-path lookup or infer that game tables are absent. If the raw 175,143,181-byte SQL payload becomes available, archive it with SHA-256 and search it first. Until then, use only the narrowly scoped live definitions in item 2. Older public SQL dumps remain comparison evidence, not R188607 authority.
2. If LFS recovery is impossible, request only the missing live definitions: `SHOW CREATE TABLE tblAvatarItemDesc`, `SHOW CREATE TABLE tblAvatarItemDescEx`, `SHOW CREATE PROCEDURE usp_getItemDescNum`, `SHOW CREATE PROCEDURE usp_login`, and the authoritative table/procedure that produces membership ItemNum rows and PC Room ItemNum rows. Existing five Emblem procedures and supplied MyRoom CPK SQL have already been reviewed; do not ask the user to repeat them.
3. Prove the full Type155 chain from the Client EmblemInfo resource's 32-bit key at record +0x3C -> ItemDescEx `fdNum` -> virtual/supply descriptor -> linked base descriptor ItemNum (+0x1C) -> Server Avatar inventory key. Do not write this as SQL `tblEmblemInfo.fdHiddenRank` until the separate resource-to-DB mapping is proven. For Emblem 155, verify ItemEX row 41013 / virtual 76183 / supply 76177 and check duplicate matches because current DDL does not make `fdNum` unique.
4. Find the authoritative KeepItemList membership table/query and acquisition/removal transaction. The Client +0xE88 consumer is MyRoom membership-item handling, but MyRoom slot ACK and Favorites procedures are not its direct producer. Identify what the first DWORD filter means (baseline zero; semantics unresolved).
5. Find the authoritative PC Room ItemNum source and the meaning of selector/status byte `+0x1F8`. RawWire 7 Client parser consumes one byte, while historical/current `LoginUnknownResponse2` writes Int32 zero (four bytes) and the Client dispatch epilogue checks remaining packet bytes; do not copy this stub without capture/contract. Inspect `usp_login.regpcroom` only after obtaining its definition. Current Server's zero-list stubs are not active in LoginProcess.
6. Continue Type155 server authority: `MissionHolder.UpdateByCondition` kind 15 only overrides Type154; Type155 accepts client achievedPoint. Current Server model can resolve virtual ItemDesc -> supply ItemDesc via `m_iSupplyItemDescNum`, but it lacks an explicit ItemEX `fdNum` -> virtual descriptor index. Establish this DB-backed lookup plus the full recursive predicate (Avatar Item cache, +0xE78 PC Room and +0xE88 membership sets) before implementation.
7. Verify exact `tblEmblemInfo.txt` fields and quantify which Emblem rows contribute to Type155. Continue ConditionDesc/CollectiveAttrBuilder tracing only where a consumer proves a link.
8. No production code, SQL, opcode map, or runtime config changes until source/query ownership, key conversion, lifecycle, and tests are grounded.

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


### 2026-12-19 source-trace refinement
- Verified Keep-item storage list is loaded on demand by `usp_storage_getKeepingItemList` via MyRoomHandle/ShopHandle; it is distinct from the Client +0xE88 membership ItemNum tree unless a separate producer/join is proven. Do not reuse it as Type155 ownership.
- Verified Type155 server trust gap: kind-15 update only recomputes type 154; Type155 is still accepted from client. ConditionDBCheck's explicit type list excludes 155. Keep this as P0 and fail closed when authoritative calculation is added.
- Verified ItemHolder's DB catalog loads `itemdescnum/type/supplyItemDescNum`; type-3 conversion returns supply descriptor. This is only the virtual-to-supply half, not the missing Emblem fdNum/virtual lookup and final descriptor ItemNum crosswalk.
- Verified current PC Room item-info response class is an empty five-byte stub, with no identified active sender/request handler. Do not reintroduce legacy login stubs or guess packet width/order.
- Evidence report: `reports/R188607/R188607_Type155_RecursivePredicate_ResourceMap_Trace.md` §§43–48. No production source/opcode/SQL changes; static source inspection only.

- Reuse candidate identified: `ShopItemTable.getRealItemDataFromItemDescNum` resolves a descriptor through `m_iSupplyItemDescNum`; verify exact Emblem fdNum -> virtual descriptor and final base ItemNum/inventory key before using it in Type155. It is only the Type-3 descriptor stage, not the recursive ownership predicate. See report §49.

- **Identifier-domain gate (report §50):** before Type155 production code, prove active R188607 `usp_getItemDescNum` and ItemDescEx/base rows bridge Client fallback ItemNum (+0x1C) to `NetItemInfo.m_iItemDescNum`; existing `getRealItemDataFromItemDescNum` only resolves descriptor keys and does not prove ItemNum equality. Do not conflate ItemNum, ItemDescNum, ItemEX fdNum, virtual descriptor and supply descriptor.

- **Avatar cache source (report §51):** `ItemHandle.Handle_GetAvatarItems -> usp_getCharacterAvatarItem(usernum,pcharacter,position) -> NetItemInfo.itemdescnum -> GET_AVATAR_ITEMS_ACK`. First request expands to `(-1,-1)`; rows grouped by character and filtered by `GetOwnedCharacterIds`. Obtain active R188607 procedure/table definitions and prove `itemdescnum == Client ItemNum (+0x1C)` before implementing Type155. Do not substitute `usp_getActiveFuncItem` or MyRoom storage.


### Type155 narrowed next actions (2026-12-19 correction; supersedes generic identifier gate above)
1. Do **not** repeat the generic ItemNum vs ItemDescNum proof. The bridge is strongly supported by current `ItemHolder.EnsurePackedItemCpkRef()` copying base `tblAvatarItemDesc.fdItemNum` into `EssenAvatarItemCPKRef.fdItemNum`, the supplied direct comparison to `tblAvatarUserCharacter.fdItemDescNum`, the supplied `usp_getCharacterAvatarItem` union/join, and the current `NetItemInfo` packet mapping. See recursive report §52 and crosswalk §30.
2. Close only the Emblem 155 concrete row: read base `tblAvatarItemDesc` row for descriptor key 76177 and record its `fdItemNum` (the final Client ItemNum); verify the current `usp_getItemDescNum` projection and `tblAvatarItemDescEx.fdNum` uniqueness.
3. Implement the missing Server Emblem lookup only after confirming available current R188607 data source: `tblEmblemInfo.fdHiddenRank -> tblAvatarItemDescEx.fdNum -> virtual descriptor -> existing type-3 supply resolver`. Do not use Emblem ID 155 or reward ItemNum 41014 as the lookup key.
4. In parallel, identify the actual persistent/query source and login/session lifecycle for Client +0xE88 KeepItemList and +0xE78 PC Room ItemNum trees. Keep storage-keeping, MyRoom favorites/slots and empty legacy packet stubs separate unless a direct producer is proven.
5. Then implement authoritative Type155 recomputation in `MissionHolder.UpdateByCondition` / `ConditionDBCheck`, replacing client-trusted Type155 achievedPoint with the verified recursive ownership count. Fail closed if required source data is unavailable. Add focused tests for ordinary inventory, Type-3 supply item, character/account inventory, membership fallback, PC Room fallback, duplicates, expiry/count, and missing data before claiming completion.


### Type155 ItemNum closure (2026-12-19; supersedes item 2 in the prior narrowed list)
- Emblem 155 final Client ItemNum is **76177**: ItemDescEx resolves the supply descriptor key in the base `tblAvatarItemDesc` tree, whose key is named `itemNum` by the Client `_loadItemDesc` duplicate diagnostic. Server `m_iSupplyItemDescNum` already carries that key; Avatar inventory joins already share the base `fdItemNum` namespace. See recursive report §53 and crosswalk §31.
- Do not block on fetching the base descriptor row merely to translate 76177; no new mapping field/table is needed. Keep active R188607 DDL validation as a separate runtime check.
- Continue with (a) exact recursive ownership/count semantics including type-4 child recursion, duplicates, expiry and count; (b) source/lifecycle for +0xE88 KeepItemList and +0xE78 PC Room; (c) server-authoritative Type155 recomputation in MissionHolder after those rules are implemented and tested.


### Type155 implementation path (2026-12-19; recursive report §54)
1. Reuse the existing `usp_getCharacterAvatarItem` result path. Extract the private `ItemHandle.getCharacterAvatarItem` database read/result mapping into a reusable read-only Avatar-inventory service so MissionHolder can evaluate ownership without a duplicate SQL interpretation.
2. Implement the Emblem enumerator from the Client EmblemInfo resource's 32-bit lookup key at +0x3C -> ItemDescEx `fdNum` -> linked supply descriptor/ItemNum, using the established Client key/ItemEX crosswalk for Emblem 155. Live SQL confirms Emblem 155 `fdItemNum=41013`, matching Client key 41013; do not use SQL `fdHiddenRank=1` as the key. Preserve per-character matching and ItemInfo count/expiry behavior from the Client leaf.
3. Preserve Type-4 child recursion (`+0xD0/+0xD8`) and child `+0x56 == 0` success filter where active Emblem rows use that branch. Preserve Type-3 `+0xB0` resolution and the special `+0x138` branch only if its exact Server data equivalent is established.
4. Current Server has no active producers for Client fallback sets `+0xE78` (PC Room) / `+0xE88` (KeepItemList); these are checked only after normal Avatar ownership fails and gate `+0xE70` is clear. Keep them empty for current Server behavior unless a producer is implemented; do not fake DB tables or values. If enabling PC Room/membership later, add their real producers and ItemNum lookup.
5. Replace client-trusted Type155 achievedPoint in MissionHolder only after the shared inventory service and Emblem evaluator have focused tests for ordinary inventory, character scoping, Type-3 links, Type-4 children, duplicate metadata, count/expiry, missing descriptors and fail-closed DB errors. Then add Type155 to the authoritative DB-check path.


### Type155 remaining metadata gate (2026-12-19; recursive report §55)
- Client source is `script/mission/tblEmblemInfo.txt` via `CTREmblemManager::loadEmblemInfoFile`; `EssenEmblemMissionInfo.txt` and `tblEmblemPositionInfo.txt` are separate resources.
- Type155 enumerates Client EmblemInfo resource rows, reads a 32-bit lookup key at record `+0x3C` (resource header labels it `fdHiddenRank`), resolves ItemDescEx Type3 + `+0xB0`, and counts rows whose linked base ItemDesc passes the recursive ownership predicate. This Client resource key is not yet bridged to the SQL `tblEmblemInfo` row.
- Current Server has no EmblemInfo resource loader and its Emblem Event/User Info ACK handlers are static placeholders. Procedure-name evidence lists `usp_emblem_GetEmblemInfo`, `usp_emblem_GetEmblemUserInfo`, `usp_mission_LoadEmblemMissionInfo`, but their bodies/output columns are not available in the repo and no C# callsites exist.
- The live definitions for `usp_emblem_GetEmblemInfo`, `tblEmblemInfo`, and `tblAvatarItemDescEx` have now been supplied; do not request them again. Next compare the SQL Emblem 155 row and ItemEX rows for keys 41013 and DB `fdItemNum` using the query in recursive report §56. Then prove whether any current SQL/resource bridge exists for the Client resource key. `usp_emblem_GetEmblemInfo` omits `fdHiddenRank` and returns DB `fdItemNum AS itemNum` only.


### Type155 live Emblem SQL correction (2026-12-19)
- User supplied `usp_emblem_GetEmblemInfo`, `tblEmblemInfo`, and `tblAvatarItemDescEx` definitions. The procedure projects `fdItemNum AS itemNum` and omits `fdHiddenRank`.
- SQL `tblEmblemInfo.fdHiddenRank` is `tinyint(1)` and cannot contain 41013. This is a mismatch between the SQL table and the separate Client `script/mission/tblEmblemInfo.txt` resource, not proof that the Client resource label is wrong. The Client copy routine `0x1410453C0` copies a DWORD at +0x3C and evaluator `0x14104B1A2` reads it. Prior Client resource data lists Emblem 155 `fdItemNum=41014`, so SQL/procedure `itemNum` is not the Client key 41013. Keep sources separate until the bridge is proven.
- ItemDescEx `fdNum` is not unique; PK is `(fdVirtualItemDescNum,fdSupplyItemDescNum)`. Detect duplicate matches for any lookup by `fdNum`.
- Next: run the narrowly scoped Emblem 155 query in recursive report §56. It returns the SQL row plus ItemEX matches for both Client resource key 41013 and SQL `fdItemNum`, exposing any duplicate `fdNum` rows. Then prove the Client resource-to-SQL bridge before building the Emblem enumerator. Do not re-ask for the three CREATE definitions.


### Type155 live DB bridge confirmed for Emblem 155 (2026-12-19)
- Executed SQL row: `fdNum=155, fdHiddenRank=1, fdItemNum=41013`; matching ItemDescEx row: `fdNum=41013, fdVirtualItemDescNum=76183, fdSupplyItemDescNum=76177, fdHasExpireTime=0, fdExpireMinute=0, fdCount=100`.
- Confirmed for Emblem 155: use SQL `tblEmblemInfo.fdItemNum` as ItemDescEx `fdNum` lookup key. SQL `fdHiddenRank` is a flag and is not the 41013 key. This supersedes stale claims that SQL `fdItemNum=41014`.
- The focused query returned one ItemEX match for key 41013, but global `fdNum` uniqueness remains unproven (DDL has no unique index). Next obtain full `usp_emblem_GetEmblemInfo` result set and validate every `itemNum` against ItemDescEx for exactly one row; then implement enumerator. Do not ask for DDL again or repeat the one-row query.


### Type155 Emblem 155 bridge resolved (2026-12-19)
- Live query confirms SQL tblEmblemInfo.fdItemNum=41013 joins tblAvatarItemDescEx.fdNum=41013; Client resource record DWORD +0x3C is the corresponding key (resource field label fdHiddenRank). SQL fdHiddenRank=1 is only a TINYINT flag. Client reward fdItemNum=41014 is distinct.
- ItemDescEx resolves virtual 76183 -> supply 76177 -> Client base ItemDesc ItemNum 76177. No generic ID conversion remains for this example.
- Next: validate the complete Emblem catalog result set against ItemDescEx for zero/multiple matches, then extract the existing Avatar inventory DB/result mapping into a shared read-only service and implement/test recursive evaluator. Do not ask the user to repeat the one-row query or DDL.

### Type155 implementation prep: inventory source audited (2026-12-19)
- Existing inventory query and mapping are in `AgentServer/AgentServer.Packet/ItemHandle.cs` private `getCharacterAvatarItem`: `usp_getCharacterAvatarItem` -> per-character `NetItemInfo` rows -> `GET_AVATAR_ITEMS_ACK`.
- Fields include ItemDescNum, character, position, kind, count, exp, using, gotDateTime and optional expireTime. Initial all-item request uses char=-1/position=-1; character grouping and owned-character filtering occur before ACK send.
- Static item catalog in `ItemHolder.LoadItemInfo` is not user ownership. Next safe refactor is a shared read-only inventory repository while preserving the packet path exactly; then build Type155 predicate and tests. Do not make Type155 DB-check authoritative before this is tested.

## Type155 / Type101 continuation — 2026-12-19

- Correct the prior per-type grouping summary: the claimed Type101 Base ItemDesc count of 1,274 was mathematically impossible and is withdrawn. The authoritative user aggregate for all Emblem rows missing ItemDescEx is 1,115 total = 969 Base ItemDesc matches + 146 missing both. Do not reuse the invalid per-type figures.
- For the 146 Type101 rows missing both ItemDescEx and Base ItemDesc, the user checked Temp, Attr, Comment, RealTimeInfo, and LevelLimit tables; result was 146 total and zero matches in every auxiliary table.
- Continue with Client binary Type101-specific resource/manager/branch tracing. Do not force the Type155 ItemDescEx chain onto Type101, create synthetic inventory records, or implement until its ownership predicate/key source is established.
- The detailed evidence and caveats are in reports/R188607/R188607_Type155_Server_Mission_Emblem_Crosswalk.md §36.



### Type155 binary gate clarified — 2026-12-19

- Fresh disassembly of 0x14104B110 proves it iterates EmblemInfo records without reading EmblemInfo fdType; it looks up the record DWORD at +0x3C in ItemDescEx, skips missing keys, requires the resolved ItemDescEx descriptor type to be 3 and a non-null +0xB0 link, then appends only when recursive predicate 0x140CB7B10 succeeds.
- The 146 Type101 records with no ItemDescEx/Base ItemDesc/auxiliary-table matches are excluded from this Client Type155 count before the recursive ownership predicate. Do not synthesize ownership rows or count these 146 through a different table in the Type155 mirror.
- Separate Type101 Emblem UI/acquisition semantics remain open; do not generalize the Type155 filter to all Emblem behavior.
- Detailed proof: reports/R188607/R188607_Type155_Server_Mission_Emblem_Crosswalk.md §37.



### Full Emblem catalog gate — 2026-12-19

- The user's live aggregate confirms 1,420 Emblem rows: 305 unique ItemDescEx matches, 1,115 without ItemDescEx, and zero duplicate fdNum matches in this Emblem join. Of the 1,115 misses, 969 have a Base ItemDesc row and 146 have no Base ItemDesc row.
- Client Type155 helper requires an ItemDescEx lookup hit; it does not fall back to Base ItemDesc when that lookup misses. Therefore all 1,115 no-ItemDescEx Emblems are excluded from the Type155 candidate vector. The 305 matches are an upper bound only, not achievedPoint.
- Next user DB validation: execute the read-only virtual Type-3 / supply descriptor existence aggregate recorded in crosswalk §38. Then continue binary mapping of all recursive predicate branches before designing Server implementation.



- **Type155 live Type-102 gate (2026-12-19):** User aggregate: Type102 has 305 Emblem rows, all 305 uniquely match ItemDescEx, 261 resolve to virtual base descriptor `fdType=3`, and all 305 have a supply descriptor row. The remaining 44 are unresolved because the aggregate does not distinguish missing virtual rows from non-Type3 rows. Next classify those 44; the 261 are still only upper-bound candidates pending non-null `+0xB0` link and recursive ownership predicate. Evidence: crosswalk report §39. No production code change.

- **Type102 Type-4 split (2026-12-19):** User follow-up confirms the 44 non-Type3 virtual descriptors are all `OTHER_TYPE_4`; 261 are `TYPE_3`; zero virtual descriptors are missing. Do not discard the 44. Client recursive predicate `0x140CB7B10` has a Type4 child traversal (`+0xD0/+0xD8`) and child `+0x56==0` success filter. Still prove the exact descriptor layer and child data source before translating this into Server logic. Crosswalk report §40.

- **Type-4 Server representation gap (2026-12-19):** `ItemHolder.LoadItemInfo()` currently adds only `m_iSupplyItemDescNum` to `m_packageItemNums` for item type 4 (`ItemHolder.cs` blob `672927...`). This does not prove equivalence to Client recursive children `[+0xD0,+0xD8)` or child flag `+0x56==0`. Do not reuse package list as recursive ownership until `usp_getItemDescNum` projection and authoritative child relation are proven. Crosswalk report §41.

- **Type-4 Client child-source refinement (2026-12-19):** Static disassembly locates `script\\ClientItemInfo\\tblAvatarItemDescEx.txt` and a Type-4 parser branch that builds a child vector at descriptor `+0xD0` (with a secondary vector at `+0xE8`) from parsed child keys. Helper `0x140CBF000` processes 16-byte child-reference records keyed by their first DWORD and copies adjacent metadata bytes `+4/+5` plus DWORD `+8` into child/index records. This confirms a Client resource-backed multi-record graph, not equivalence to Server `m_packageItemNums`. Crucially, the ownership filter byte `+0x56` is not the same as the adjacent bytes `+0x57/+0x58` copied by this helper; its source remains open. Evidence: crosswalk report §42. No production code change.


- **Type-4 child eligibility flag origin identified (2026-12-19):** Client descriptor parser at `0x140CC23BF` sets descriptor byte `+0x56` from positional resource column index 20 by comparing the token to literal `TRUE` (VA `0x141CEABB0`, verified as ASCII). The recursive Type-4 predicate accepts a child only when this byte is zero; therefore rows with column-20 value `TRUE` are excluded from that recursive child success path. This is separate from helper-copied metadata at `+0x57/+0x58/+0x98`. Column's human-readable name and full resource rows remain unknown; obtain the exact R188607 text resource/header before implementing. Crosswalk report §43. No production code change.


- **Correction to prior §43:** Re-disassembly shows the `+0x56` boolean at parser `0x140CC23BF` is parsed from positional field index 20 of the **base** resource `script/ClientItemInfo/tblAvatarItemDesc.txt`, not ItemDescEx. The ItemDescEx resource has only six columns (`fdNum, fdVirtualItemDescNum, fdSupplyItemDescNum, fdHasExpireTime, fdExpireMinute, fdCount`). The token is compared to ASCII `TRUE`; exact match sets byte 1. Type-4 recursion checks this base descriptor byte and accepts child only when zero. The field name remains unknown pending the exact R188607 base resource header. See Crosswalk §44; previous ItemDescEx attribution is explicitly withdrawn. No production changes.


### Type155 auxiliary ownership branch refinement (2026-12-19; recursive report §59)
- Fresh disassembly narrowed non-Type4 descriptor `+0x138`: it enters a separate four-tree auxiliary bundle rooted at `0x142B43F60`, distinct from PC Room `+0xE78` and KeepItemList `+0xE88`. The `+0x04 == 0x438` sub-branch searches by descriptor ItemNum, resolves a Type3 linked descriptor, then performs a second lookup in bundle sub-tree `+0x30`; the alternate branch checks the primary tree. A null `+0x138` pointer instead enters a separate unnamed `+0x4C` / WORD `+0x02 == 0x00C8` gate before ordinary Avatar-cache helpers.
- The auxiliary branch can contribute success before the normal `+0xB0` recursive path; its resource/manager producer, key semantics, and applicability to Type102 Emblems remain unknown. Do not merge it with PC Room/KeepItemList or implement guessed SQL behavior.
- Next: trace writers/population xrefs for all four auxiliary trees, name the `0x438` record field and null-`+0x138` flags, then decide whether the 44 Type102 Type4 rows or 261 Type3 rows can reach these branches. See RecursivePredicate report §59. Static binary analysis only; no production changes/build/DB/live-client test.


- **Type155 auxiliary bundle cross-callers (2026-12-19; recursive report §60):** helper 0x14128C360 counts primary-list records whose DWORD +0x30 equals the supplied descriptor ItemNum; helper 0x14128C690 scans the same bundle and checks a separate tree at 0x14298A300 for a Type3 linked descriptor whose nested +0x138 record has DWORD +0x04 == 0x3F2. These are separate from Type155's 0x438 branch; do not conflate constants or convert the count helper into a boolean ownership check. Next trace primary-list population and identify what record +0x30 represents. No DB/resource producer or Server equivalent proven.


- **Shared Avatar inventory reader extracted for Type155 (2026-12-19):** Added read-only AgentServer.Database.CharacterAvatarItemRepository.LoadCharacterAvatarItems(userNum, character, position), moved the existing usp_getCharacterAvatarItem result-to-NetItemInfo mapping into it, and changed ItemHandle.getCharacterAvatarItem to call the repository. Existing handler still owns isRecvAllofCharItem behavior, GetOwnedCharacterIds filtering, empty ACK, page splitting, and packet serialization. AgentServer.csproj includes the new file. Static source acceptance added at tools/tests/type155_avatar_inventory_repository_acceptance.js. This is a behavior-preserving extraction only; no Type155 evaluator or SQL changes. Build/DB/live-client verification still pending.


- **Authoritative R188607 resource repo corrected (2026-12-19):** Use https://github.com/Vaelith7K/TalesRunner-R188607-Server-Research as the source for exact Client data. Confirmed tree contains script/clientiteminfo/tblavataritemdesc.txt (60,536,284 bytes; blob cf0cca0a8ff569c4d12c6db1e54141f198caa9d3), tblavataritemdescex.txt (4,668,280 bytes), and Emblem resources. Earlier claim that the resource was unavailable is withdrawn; it came from checking Library only. Full UTF-16 resource exceeds one connector response; recover header and rows with bounded extraction. Positional base ItemDesc token index 20 still unnamed until exact header is recovered. See RecursivePredicate report §62.


### R188607 Base ItemDesc resource retrieval refinement (2026-12-19)
- Reconfirmed authoritative research repository: `Vaelith7K/TalesRunner-R188607-Server-Research`, default branch `main`.
- Exact resource path: `script/clientiteminfo/tblavataritemdesc.txt`, blob SHA `cf0cca0a8ff569c4d12c6db1e54141f198caa9d3`; size previously recorded as 60,536,284 bytes. ItemDescEx path blob SHA `fc51cef7123a7fdd398a7faf2b7c05a3e6ae8b92`.
- Base resource is UTF-16LE with BOM and CRLF. Its first lines decode as `_talesrunner_` then header prefix `fdItemNum,fdBillingItemID,fdType,fdCharacter,fdPosition,fdItemKind,fdGameMoney,fdFarmPoint,fdCash,fdGuildPoint,fdContributionPoint,fdItemName,fdItemCategory,fd...`.
- GitHub connector's UTF-8 fetch correctly rejects this binary-encoded text. Base64 mode can retrieve bounded line requests, but returned content is truncated to a short prefix (e.g. line 2 only returns the first 45 decoded bytes); it is insufficient to recover the complete header or any full row. Direct raw.githubusercontent.com retrieval was attempted from the runtime but DNS/network access is unavailable. Do not infer column 20's name from this prefix or from another revision.
- ItemDescEx is also UTF-16LE; its exact six-column header is independently confirmed from the bounded bytes: `fdNum,fdVirtualItemDescNum,fdSupplyItemDescNum,fdHasExpireTime,fdExpireMinute,fdCount`.
- Next retrieval path: use an environment/tool that can export the exact blob bytes or retrieve a complete Git blob/raw resource; then decode UTF-16LE and parse CSV preserving quoted commas. Until then, continue only binary-level parser/callsite tracing and do not claim index 20's field name. No production behavior changed in this retrieval pass.


- **Shared Avatar inventory repository source review (2026-12-19):** Read back `CharacterAvatarItemRepository.cs`, its `ItemHandle.getCharacterAvatarItem` caller, `MySqlCommandHelper.cs`, project compile entry and acceptance script. Parameter/result mapping and existing handler responsibilities are preserved at source level; project compile path matches test expectation. Acceptance script not executed; no C# build, DB integration or live Client verification. See RecursivePredicate report §63. Keep Type155 implementation gated on full Emblem/Type4 predicate evidence.


- **R188607 mixed-encoding resource extraction pipeline (2026-12-19; RecursivePredicate report §64):** Added `tools/research/type155_itemdesc_crosswalk.js` and workflow `.github/workflows/r188607-type155-resource-crosswalk.yml`. Important correction: Base ItemDesc and ItemDescEx are UTF-16LE, but `script/mission/tblembleminfo.txt` is UTF-8 BOM; its header begins `//fdNum,...` and needs comment-prefix stripping. Extractor outputs a JSON/CSV crosswalk and tests CSV quoting, both encodings, commented headers and positional index 20. Workflow downloads authoritative research resources and uploads artifacts. GitHub Actions push runs for `2545761`, `29d6373`, `1c60ce7`, `e908e95`, and `dd2ada4` were observed; four latest runs completed failure with `runner_id: 0`, empty steps, and no retrievable logs. No artifact produced; cannot attribute failure to extractor code. Do not claim the extractor ran against real resources. Exact base column 20 and 44 Type4 graph remain unverified. No production C#/SQL changes, build, DB or live Client test.


- **Resource handling boundary correction (2026-12-19):** User clarified that files in `Vaelith7K/TalesRunner-R188607-Server-Research` are game files retained for viewing/reference only. Do not download/copy them into the Server repository, CI workspaces, or artifacts. The prior workflow and extractor were withdrawn and removed: `.github/workflows/r188607-type155-resource-crosswalk.yml`, `tools/research/type155_itemdesc_crosswalk.js`. GitHub Actions never produced an artifact and did not execute a usable runner step. Keep the resources in the Research repository and inspect only visible metadata/bounded excerpts in place; mark inaccessible values unresolved. Continue Type155 binary-first/server-source-first without guessing column 20 or Type4 child graph. No production behavior changed.


- **Type155 auxiliary manager trace (2026-12-19):** Using the already-uploaded unpacked Client binary (SHA-256 `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`), mapped the 0x438 branch in `0x140CB7B10`: manager tree `+0x00` looks up ItemNum and yields a descriptor pointer; a Type3 link at `+0xB0` supplies byte `+0x04`; manager tree `+0x30` must contain that byte. `0x14128D0D0` enumerates descriptors with auxiliary type 0x438 and resolves the linked ItemNum by that byte. `0x14128D2C0` increments the matching `+0x30` node counter; direct call sites are `0x1408A4BDA` and `0x140C326B3`, both incrementing by one. The predicate checks node existence, not counter value. Meaning and Server source of both maps remain unresolved; do not implement from inventory ownership alone. See report §66. No Client resource files downloaded/copied; no production C#/SQL/build/DB/live test.


- **Type155 manager map producers (2026-12-19):** `0x14128C830` inserts 32-byte records into manager tree `+0x00`, keyed by the record's first QWORD; vtable methods `0x1415E3B80` and `0x1415E3C00` feed it with `r8=0`. `0x1415E3B50` clears this map and readiness byte `+0x10`; `0x1415E3BC0` sets readiness when root matches. `0x140EBCCF0` clones tree `+0x30` into `+0x40`; `0x140C2CB24` restores `+0x40` back into `+0x30` and clears state byte `+0x90`. Therefore +0x40 is a snapshot, not a separate Type155 lookup map. External source of 32-byte records and producer/initializer of +0x30 nodes remain unresolved. See report §67; do not implement until lifecycle is known.


- **Type155 manager constructor lifecycle correction (2026-12-19; RecursivePredicate report §68):** Re-disassembly of `0x14128B8D0` proves all four manager trees (`+0x00`, `+0x18`, `+0x30`, `+0x40`) eagerly allocate and install valid RB-tree sentinels of sizes `0x48`, `0x38`, `0x30`, and `0x30` respectively. Correction: `+0x30`/`+0x40` are not null/lazy containers; they are empty sentinel-backed trees until ordinary nodes are inserted. `+0x40` remains the snapshot/restore copy of `+0x30`. Manager state bytes `+0x10` and `+0x28` are zeroed separately. `+0x18` semantics and the `+0x30` node producer remain unresolved. No production changes/build/DB/live-client test. 


- **Type155 auxiliary +0x30 update/reset trace (2026-12-19; RecursivePredicate report §69):** On the exact manager returned by `0x14128B8D0`, `0x14128D2C0` increments node DWORD +0x28 by a caller-supplied amount (direct callers `0x1408A4BDA`, `0x140C326B3`, each +1); `0x14128D080` writes two caller-supplied DWORDs to node +0x34/+0x38 (direct caller `0x1410DADF9`); and `0x1410DEAD0` iterates existing +0x30 nodes and resets +0x28 to zero. None inserts nodes. Also separated adjacent singleton `0x14128B280` / global `0x142B43F40` from Type155 manager `0x142B43F60`: its `0x14128B6D0` helper inserts/updates a different QWORD-keyed 0x30-byte tree with count at +0x2C capped at 99. Do not conflate it with Type155 +0x30. +0x30 producer and +0x34/+0x38 semantics remain open; no production code/build/DB/live-client test.


- **Type155 +0x30 producer located; D080 attribution corrected (2026-12-19; RecursivePredicate report §70):** Important correction to §69: `0x14128D080` uses `[rcx]` and QWORD key at node +0x20, so it updates the manager's **+0x00 ItemNum map**, not the +0x30 byte-keyed map; +0x34/+0x38 are +0x00 payload fields. The actual +0x30 population path is now found: vtable at `0x141F55078` includes `0x141632380` (bulk copies incoming source tree into +0x30; conditionally initializes +0x40 snapshot) and `0x141632410` (upserts individual byte-keyed records into +0x30 and +0x40). Missing entries are allocated by `0x14128DDE0` as 0x30-byte nodes: record byte +0 -> node key +0x1C; record QWORD +4 -> node +0x20; record DWORD +0x0C -> node +0x28; RB insertion via `0x14002A880`. Existing-key upsert writes record DWORD +4 to node +0x24. The external source/caller and semantic names remain open. No production code/build/DB/live-client test.


- **Type155 dispatch pointer address correction (2026-12-19; RecursivePredicate report §71):** Byte-level verification of the uploaded Client binary corrects §70's function-pointer table location. Pointer slot `0x141F54C78` contains `0x141632380`; slot `0x141F54C88` contains `0x141632410`; intervening slot `0x141F54C80` targets diagnostic wrapper `0x1416323F0`. The previously stated `0x141F55078` table location is wrong and must not be reused. This does not yet identify the owning class/type or the indirect-call/source-tree caller. Continue tracing the dispatch owner and the producer/field semantics of the 16-byte upsert record. No Research resources copied; no production changes/build/DB/live-client test.


- **Adjacent dispatch callbacks isolated from Type155 map mutation (2026-12-19; RecursivePredicate report §72):** Neighboring dispatch slots `0x141F54C98` / `0x141F54CA0` point to `0x141632560` / `0x141632600`. They toggle byte `+0x2279` on object `0x142B37470` (via accessor `0x1410CBBC0`); the second only sets it when argument is `0x0E`. Both call `0x140C6A600` on separate object `0x14298BC48`, whose own virtual callbacks are at vtable offsets +0x20/+0x50/+0x80. No direct write to Type155 manager `+0x30` nodes was observed. Keep this separate from the map producer; do not treat 0x0E as a Type155 key. See report §72. Next priority remains source-tree caller and 16-byte record producer. Static binary analysis only; no production changes/build/DB/live-client test.


### Type155 continuation — FarmCraft callback ownership confirmed; §74 withdrawn (2026-12-19; RecursivePredicate report §75)

- **Withdraw §74.** It misread raw file offsets as VAs and omitted the PE `.rdata` section translation. The section maps VA base 0x141C66000 to raw offset 0x1C65400.
- The LEA at 0x141632392 targets VA 0x141F4BDB0 -> raw offset 0x1F4B1B0, whose bytes are `CTRNetEventHandler::OnRecvFarmCraft_GetUserItemInfo`.
- The LEA at 0x14163241D targets VA 0x141F4BE28 -> raw offset 0x1F4B228, whose bytes are `CTRNetEventHandler::OnRecvFarmCraft_UpdateUserItemInfo`.
- Therefore §73's callback attribution is restored: 0x141632380 is the FarmCraft GET callback and bulk-copies the source tree into manager +0x30 (with conditional +0x40 snapshot); 0x141632410 is the FarmCraft UPDATE callback and upserts the raw record into +0x30/+0x40.
- Owning callback class is directly identified as `CTRNetEventHandler`. Still unresolved: exact ACK parser/source-tree producer, 16-byte record field names, authoritative Server FarmCraft query/lifecycle, and relationship between the record key and linked Type3 descriptor byte +0x04.
- Next P0: trace both FarmCraft ACK parser paths into these callbacks; preserve raw record offsets +0x00/+0x04/+0x0C until parser proves names; cross-check Server FarmCraft handlers/procedures and prove key equality with Type3 descriptor byte +0x04 before naming the Type155 0x438 semantics.
- Evidence: RecursivePredicate report §75. No Research resources copied; no production changes/build/DB/live-client test.


- **Type155 FarmCraft Server cross-check (2026-12-19; RecursivePredicate report §§75–76):** Client map mutators are confirmed `CTRNetEventHandler::OnRecvFarmCraft_GetUserItemInfo` (0x141632380) and `CTRNetEventHandler::OnRecvFarmCraft_UpdateUserItemInfo` (0x141632410). Correct PE mapping: `.rdata` VA 0x141C66000 -> raw 0x1C65400; VA 0x141F4BDB0 / 0x141F4BE28 map to raw 0x1F4B1B0 / 0x1F4B228, where the FarmCraft names are stored. §74's withdrawal was wrong and is superseded by §75. Server audit: Client RawWire 2158 maps to logical `eServer_FARM_CRAFT_PROTOCOL` (Server enum 2166); current RoomServer `eFarmCraftProtocol` names only inner 2,5,6,7,8, with no explicit GET/UPDATE user-item-info entry. Current FarmHandle files expose ordinary Farm/map/slot behavior, not these two named callbacks. AgentServer `FarmHolder.LoadFarmItemInfo` reads `tblfarmitem(fdAvatarItemDescNum,fdFarmItemPosition)`, which is not proven to be the Type155 +0x30 map source. Next: trace Client dispatch/parser for both callbacks to obtain inner protocol IDs and wire layouts; then audit Server generic/delegated dispatch for those proven IDs and trace authoritative source/lifecycle. Do not infer the map from tblfarmitem or Farm slot data. No production source/SQL changed/build/DB/live-client test.

- **Type155 scope correction (2026-12-19; RecursivePredicate report §77):** FarmCraft callbacks at 0x141632380/0x141632410 are a separate subsystem observation and are **not proven** to feed the Type155 Farm path. Withdraw the FarmCraft ownership attribution and the claim that the Server lacks a corresponding Type155 Farm handler based on that attribution. Do not use FarmCraft as the Type155 starting point. Resume by tracing the actual Farm subsystem's dispatch/parser/data producer and its direct dataflow into the Type155 evaluator/0x438 branch. Reconnect FarmCraft only if direct callers/dataflow prove shared Farm-owned records.

- **Type155 role correction — status calculation (2026-12-19; RecursivePredicate report §78):** Withdraw the earlier unlock/claim-mechanic interpretation. Direct xref proves `0x1400F440C` calls Type155 evaluator `0x14172DC30`; its integer result is compared with a per-record target DWORD at caller record +0x04 inside a status-related record iteration. This establishes Type155 as part of the Client Status-calculation path. EmblemInfo enumerator `0x14104B110` has direct callers `0x140436557` and `0x1404377BF`; their output is transferred into other objects, but display-vs-status ownership is not yet established. Another evaluator caller `0x14020F31B` remains to be characterized. Next: trace both evaluator callers and both enumerator callers to identify the two Emblem sides (display and Status), final Status accumulation/consumption, then compare against Server's existing EmblemInfo/Status pipeline. Static analysis only; no production changes/build/DB/live-client test.


- **Type155 status callsites and EmblemInfo collection consumers (2026-12-19; RecursivePredicate report §79):** Re-disassembly confirms evaluator 0x14172DC30 is called from two status-related routines: 0x1400F4230 (call at 0x1400F440C) and 0x14020F0BC (call at 0x14020F31B). First caller iterates descriptor-backed status records, passes record DWORD +0x08 to the evaluator with a context object, and compares the integer result against record DWORD +0x04; type 0x47 has a separate float-derived calculation branch. Second caller iterates keys from an object +0x98 vector, dispatches records, and calls evaluator with record +0x04 and context at +0x10; downstream meaning remains open. EmblemInfo enumerator 0x14104B110 callers 0x140436557 and 0x1404377BF both assign its resulting collection to owner field +0x20 and build a parallel collection with 0x14104B3D0 for field +0x38. Do not label these as display vs Status until field readers/consumers prove it. Next P0: trace reads of both owner fields, finish both evaluator caller result flows, then map the exact Emblem/Status inputs onto Server. Static analysis only; no production changes/build/DB/live test.


- **Type155 domain clarification (2026-12-19; RecursivePredicate report §80):** Type155 must be treated as a mission-condition evaluator, not a third Emblem subsystem and not proven to calculate Emblem combat stats. Existing mission crosswalk identifies mission 23769 / group 13360 / condition 62333 as type 155, operator 2, objective “칭호 %d개 획득” (“Acquire %d titles”). Emblem itself retains its two sides: display/presentation and Emblem-derived Character Status. Direct Type155 evaluator callsites are in record/progress-processing routines; “Status” in §§78–79 is not evidence of Emblem-derived Character Status. Working interpretation: Type155 evaluates acquired title/Emblem state for mission progress, but exact return semantics (count vs boolean/other aggregate) remain unproven. P0: disassemble evaluator return path, prove its aggregate; trace mission condition record and progress write; identify which EmblemInfo collection feeds it; compare with Server MissionHolder.UpdateByCondition. No production C#/SQL changes until proven. See report §80.


- **Type155 return semantics proven (2026-12-19; RecursivePredicate report §81):** Exact condition-type dispatch maps type 155 to branch 0x1417321CA. That branch calls EmblemInfo enumerator 0x14104B110, then vector-size helper 0x14034FCD0, and returns the resulting element count. 0x14034FCD0 is confirmed as (end-begin)/8. Therefore Type155 measures the number of EmblemInfo rows that pass the descriptor-backed recursive ownership filter, not a boolean and not Emblem combat Status. This matches mission 23769 / group 13360 / condition 62333 objective “칭호 %d개 획득” (“Acquire %d titles”). Server P0: map authoritative title ownership state and exact ItemDescEx -> base ItemDesc relationships for Type3 and recursive Type4; then trace mission condition progress update and recompute Type155 server-side. Keep Emblem display and Emblem-derived Character Status separate. No production changes/build/DB/live test. See report §81.


- **Type155 Server trust-boundary audit (2026-12-19; RecursivePredicate report §82):** Mission.Handle_UpdateMission validates mission/condition IDs but accepts client-provided achievedPoint values. MissionHolder.UpdateByCondition(kind=15) persists supplied values through mission_ConditionUpdateAchievedPoints; the only explicit recomputation exception in that branch is Type154 from Individual Game Record distance. No Type155-specific recomputation exists in the inspected branch. This is conditional on mission 23769 / condition 62333 actually being loaded as kind 15; do not assume kind 15 without DB proof. Emblem acquisition is a separate path: Handle_AcquireEmblem calls usp_emblem_AcquireEmblem(userNum, emblemNum, rankResult=true), but its SQL body/data owner is not present in tracked migrations. CharacterAvatarItemRepository is a candidate normal inventory source only; Client Type155 has additional auxiliary branches. P0: prove mission kind/DB rows, obtain actual Emblem procedure and user-info list definitions, map Client normal+aux ownership to Server tables, and trace all mission update callers before implementation. Keep placeholder Emblem user/event ACKs separate from Type155 progress. No production C#/SQL changes/build/DB/live test. See report §82.


- **Type155 DB evidence boundary (2026-12-19; RecursivePredicate report §83):** Inspected the user's 2026-11-25 Library artifact `ข้อความที่วาง (1)(20261125-112241).txt`. It is a MySQL client/session activity trace, not a schema dump or SHOW CREATE result. It contains avatar inventory query activity (including a request to call `usp_getCharacterAvatarItem`) but no request/body for `usp_emblem_AcquireEmblem` or `usp_emblem_GetEmblemInfo`, and no mission 23769 / group 13360 / condition 62333 definition rows. Therefore it cannot establish that those routines are absent in the live DB, nor reveal their contracts or durable tables. Do not treat normal Avatar reads as the complete Type155 ownership source; Client auxiliary branches remain. Next obtain read-only live mission/group/condition rows with mission kind, the exact Emblem procedure definitions and caller-backed user-info procedure, and SHOW CREATE TABLE for referenced tables. Do not CALL stateful procedures. No live DB access/execution or production changes/build/client test. See report §83.


- **Type155 mission kind is now proven from exact R188607 Client resources (2026-12-19; RecursivePredicate report §84):** `essenmissioninfo.txt` row `23769,15,...` => Mission 23769 is kind 15; `essenmissionconditiongrouplist.txt` row `27539,23769,13360` => Group 13360; `essenmissionconditiongroup.txt` row `62333,13360,155,2,2100000000,true` => Condition 62333, Type155, operator 2, goal 2,100,000,000, accumulative. Thus the Server kind-15 update branch is directly relevant whenever the mission is loaded for a user. It has only a Type154 authoritative exception; Type155 value is passed to `usp_mission_ConditionUpdateAchievedPoints` without Type155 recomputation. Still verify active per-user mission registration and the stored-procedure persistence semantics before claiming final DB behavior. Next obtain read-only `SHOW CREATE PROCEDURE usp_mission_ConditionUpdateAchievedPoints` and active mission rows, then finish Type155 EmblemInfo/ItemDescEx/normal+auxiliary ownership mapping. No production changes/build/DB runtime/client test. See report §84.


- **Type155 routine-body evidence search remains open (2026-12-19; RecursivePredicate report §85):** Targeted GitHub code search and Library semantic/exact-text search did not surface definitions for `usp_mission_ConditionUpdateAchievedPoints` or `usp_emblem_AcquireEmblem`. The surfaced older SQL artifact `ข้อความที่วาง (2)(6).txt` is a Shu recovery proposal and has no exact matches for either routine. This is an evidence boundary only; it does not prove the routines are absent from the live R188607 DB. Do not infer accumulative/max behavior, decrease rejection, transaction semantics, or target tables from the C# call. P0: obtain read-only `SHOW CREATE PROCEDURE usp_mission_ConditionUpdateAchievedPoints;` and `SHOW CREATE PROCEDURE usp_emblem_AcquireEmblem;` from the active DB, then `SHOW CREATE TABLE` for all referenced tables. Also identify the exact routine called by the Server Emblem user-info handler rather than assuming `usp_emblem_GetEmblemInfo` is the per-user source. No live DB execution, production changes, build, or client test. See report §85.


- **§86 — LIVE procedure bodies supplied and verified from user-provided SHOW CREATE output (2026-12-19):** This supersedes the outstanding procedure-body retrieval task in §85. `usp_mission_ConditionUpdateAchievedPoints` writes `fdAchievedPoint = achievedPoint` (replacement, not accumulation) to `UserMissionConditionInfo` for Mission 23769 / Kind 15; no Type155 recomputation, accumulative flag handling, max/GREATEST, or clamp exists in the supplied procedure. Combined with §82/§84, Client-supplied Type155 progress is accepted and replaces the stored value: confirmed Server trust-boundary gap. Procedure parser loops only while Condition list contains a comma, so verify trailing-comma serialization. Check UPDATE/ROW_COUNT same-value behavior against DDL + MySQL FOUND_ROWS connection setting before declaring duplicate-insert defect.
- `usp_emblem_AcquireEmblem` grants Emblem item (and optional Farm item), updates global `GameDataEmblemIssue`, updates existing `tblEmblemUserInfo` row, deletes related `UserMissionInfo`, and may write acquisition notice. It does not write mission-condition progress or calculate Type155. Its `rankResult` parameter is unused in supplied body; tblEmblemUserInfo path is UPDATE-only. Do not equate its supply-item duplicate check with the full Client recursive ownership evaluator.
- **Next P0 evidence:** obtain read-only `SHOW CREATE TABLE` for `UserMissionConditionInfo`, `UserMissionConditionOneDayInfo`, `EssenMissionInfo`, `tblAvatarUser`, `tblEmblemUserInfo`, `GameDataEmblemIssue`, `UserMissionInfo`, `EssenEmblemMissionInfo`, `UserEmblemAcquisitionList`, `tblAvatarItemDescEx`, and `tblEmblemInfo`. Inspect exact Server serialization of the four mission-procedure arguments (especially trailing commas), MySQL FOUND_ROWS behavior, and the exact Emblem user-info request caller/routine. No production changes until these are resolved. See report §86.


### 2026-12-19 provenance correction and source recheck (§88)
- **Target is R188607.** The user briefly misstated R188706 and clarified it was their own version mix-up. Do not change target version.
- Current branch source confirms the Mission kind-15 serializer appends a trailing comma to each mission/condition/value list. The comma-token parser concern for `usp_mission_ConditionUpdateAchievedPoints` is closed for this caller; do not repeat it as an open bug.
- Current `MissionHolder.UpdateByCondition` skips unchanged values and returns the loaded value, avoiding the same-value UPDATE/ROW_COUNT duplicate-insert edge for unchanged values on this caller path.
- Type155 remains client-trusted in kind 15: the only authoritative override is Type154. Continue to implement server-side Type155 only after the Client recursive ownership inputs and their R188607 data sources are proven.
- **Critical legacy boundary:** user confirmed `UserEmblemAcquisitionList` is a 2021-only table, not R188607. The supplied `usp_emblem_AcquireEmblem` body that references it has unverified/legacy provenance and must be excluded from the R188607 design. Never create/restore that table or transplant that routine. Re-establish Emblem acquisition/user-info persistence from Client R188607 contract + current Server callsites + current R188607 DB evidence.
- Do not infer R188607 procedure dependencies from any SQL body whose provenance is not proven. Separate user-supplied live output from old-database artifacts and label provenance explicitly.
- No production C#/SQL/opcode/config change was made in §88; no build/DB/live-client test.


### 2026-12-19 current Emblem handler cross-check (§89)
- Current branch `Mission.Handle_AcquireEmblem` reads an LE Int32 Emblem number and calls `usp_emblem_AcquireEmblem(userNum, emblemNum, rankResult=true)`; it sends `AcquireEmblem_ACK` only on `ret == 0`. This confirms a current C# callsite, **not** the provenance or validity of the stored procedure body.
- The only supplied `usp_emblem_AcquireEmblem` body references `UserEmblemAcquisitionList`, explicitly identified by the user as a 2021-only table. Treat that body as unverified/legacy and do not use it as R188607 behavior. Current C# -> routine dependency is an integration item to revalidate against the actual R188607 DB; never create the 2021 table.
- Existing `CharacterAvatarItemRepository.LoadCharacterAvatarItems` maps the current C# inventory result fields; this can be considered for the ordinary Type155 ownership leaf only. It does not cover Emblem enumeration, ItemDescEx key lookup, Type4 child recursion, or auxiliary Client manager maps.
- P0 next: trace R188607 Client Emblem acquire request/ACK and user-owned Emblem display data separately; identify current R188607 DB owners; only then replace/implement handler and SQL. No production changes until then.


### 2026-12-19 Emblem wire-path split and DB evidence gate (§90)
- R188607 wire paths are separate: raw 48/logical 110 User Info List; raw 146/logical 1615 Event List; raw 1366/logical 995 Acquire. TX: logical 254/raw 939 User Info ACK; 567/1056 Event ACK; 1021/1648 Acquire ACK. Do not conflate packets.
- User Info and Event ACKs are static placeholders (20-byte body and one zero Int32). Acquire ACK writes Emblem number plus three constant Int32 ones; their meanings are not decoded.
- Client loaders are separate for EmblemInfo (exact 20 fields), PositionInfo (at least 5), EssenEmblemMissionInfo (exact 7, keyed by token index 3), and CharTitleInfo. Keep metadata, position, mission challenge and per-user state separate.
- Type155 counts EmblemInfo rows passing the ItemDescEx Type-3 recursive ownership predicate; it is not any of those ACK payloads.
- Current Server repo has no tracked Emblem SQL migration/procedure. Main game DB dump is an LFS pointer; the 2026-09-23 dump is log DB only. This does not prove live DB absence. Revalidate complete R188607 DDL/procedure provenance before SQL changes.
- Continue with successful Client ACK consumer and framing analysis, then map exact R188607 resources to current R188607 DB. Never use 2021 `UserEmblemAcquisitionList` or its legacy routine body.
- No production changes/build/DB runtime/live Client test. Original EXE not mounted in active container; no new disassembly claimed.


### 2026-12-19 Emblem ACK Client parser closure (§91)

Recovered and SHA-256 revalidated Library EXE trgame_unpacked(1).exe (9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4). Fresh dispatch-table and parser trace proves:

- Raw ACK 939 / logical 254 User Info: DWORD count + count × 16-byte records. First DWORD keys the Client manager map at +0x93D8; remaining three DWORDs are stored, labels unknown. Current fixed 20-byte placeholder is not a decoded serializer.
- Raw ACK 1056 / logical 567 Event List: DWORD count + count × 24-byte records. First DWORD keys an Emblem-manager entry; remaining five DWORDs are copied to that entry. Current one-zero-Int32 response is structurally only an empty list. Exact field labels unknown.
- Raw ACK 1648 / logical 1021 Acquire: exactly one 16-byte record (four DWORDs), not count-prefixed. First DWORD keys the +0x93D8 map and is passed to Client notification code 0xF1; trailing three DWORD semantics remain unknown. Current Server's 16-byte total width matches, but its three constants are not semantically validated.
- User Info and Acquire share the Client manager map at +0x93D8; Event List updates a separate Emblem-manager tree at +0x30. Keep all three ACKs and DB owners separate.
- Fresh evidence and limitations: reports/R188607/R188607_Type155_RecursivePredicate_ResourceMap_Trace.md §91.

Next:
1. Trace readers/consumers of User Info map +0x93D8 and Event Emblem nodes +0x28..+0x3F; name every DWORD before implementing serializers.
2. Trace notification 0xF1 and acquisition preconditions; do not infer grants/rank/expiry from ACK constants.
3. Crosswalk exact record fields to current R188607 DB tables/procedures and only then implement User Info/Event read handlers.
4. Continue Type155 recursive ownership/server-authority work separately; ACK record lists are not substitutes for its EmblemInfo -> ItemDescEx -> ownership predicate.
5. No production C#/SQL/opcode/config change, build, DB runtime or live Client test in §91.


### 2026-12-19 Event state consumer / Acquire notification trace (§92)

Fresh exact-EXE follow-up, same SHA-256 9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4:

- Event ACK 24-byte records are inserted into Emblem manager tree +0x30, keyed by DWORD0. A 0x40-byte node stores the 20-byte tail at +0x28..+0x3F. Getter 0x141047780 returns the payload pointer for a matching key.
- Three direct getter callsites (0x141041B16, 0x1413B1AE7, 0x1413B25E8) only test returned pointer for null/non-null. Current proven use is Event-state existence gating; five DWORD semantics remain opaque. Do not confuse separate manager +0xE0 table with Event tree +0x30.
- User Info parser reads 16-byte/four-DWORD records. The original 16-byte record is retained as the keyed value; its first DWORD is duplicated as tree key. All four field labels remain unknown.
- Acquire ACK updates that same keyed User Info map, then callback emits generic internal notification code 0xF1 via packet code 0x005E. The wrapper ignores forwarded EDX (Emblem key), so the generated notification payload does not contain that key.
- Full details and static-only boundary: reports/R188607/R188607_Type155_RecursivePredicate_ResourceMap_Trace.md §92.

Next:
1. Trace all alternate readers/UI consumers of User Info map +0x93D8 and Event node tail; current direct consumers do not name the fields.
2. Determine authoritative R188607 DB/resource owner for each record field from current schema and Client resource, not legacy 2021 artifacts.
3. Keep Emblem display state, Event state, Acquire notification and Type155 ownership counting separate.
4. Implement only after all record fields and current R188607 data owners are proven; no guessed field names or SQL columns.
5. No production code/SQL/opcode/config changes, build, DB runtime, or Live Client test in §92.


### 2026-12-19 Event UI gate / User Info map reader audit (§93)

Fresh full-disassembly follow-up, same recovered R188607 Client executable SHA-256 recorded in §91:

- Event getter 0x141047780 is used inside three Emblem/UI processing routines. Callers look up the current Emblem using their respective record keys (offsets +0xA0, +0xC18, and +0xBF8) and retain the returned payload pointer as a presence gate in broader presentation/eligibility logic.
- Those callers also consult independent Emblem state helpers. Event-state presence is one input, not a complete ownership/unlock decision. No caller reads any of the five DWORDs in the Event tail.
- User Info map +0x93D8 has a proven parser write path and Acquire ACK update path. A fresh full-text search found no second direct address-taking/read xref for this member. This does not rule out indirect/generic tree access, but no semantic consumer for its four DWORDs is proven.
- Do not invent Event/User Info field labels or SQL mappings. Preserve only proven record widths/keying until exact R188607 DB/resource owners are established.
- Details: report §93. Static disassembly only; no production changes/build/DB runtime/live Client test.

Next:
1. Trace Emblem manager construction/destruction and indirect/generic consumers of User Info map +0x93D8; determine whether any actual reader exists.
2. Continue tracing Event-state lifecycle and all alternate paths that can populate/clear the +0x30 keyed tree.
3. Crosswalk exact Client resources to current R188607 DB DDL/procedure bodies; do not use 2021-only UserEmblemAcquisitionList or its legacy routine body.
4. Keep Emblem presentation, Event presence state, User Info keyed state, Acquire notification, and Type155 recursive ownership count separate.
5. Implement only after field semantics and current R188607 data owners are proven. No production code/SQL/opcode/config changes, build, DB runtime, or Live Client test in §93.


### 2026-12-19 Event manager singleton lifecycle (§94)

Fresh static trace from the exact recovered R188607 Client executable SHA-256 recorded in §91:

- Event callback 0x1415ECBF0 obtains its manager through 0x141043A30, then inserts the 24-byte Event records through 0x141049100.
- 0x141043A30 is a thread-safe/thread-local-guarded accessor returning the process-global Emblem manager rooted at 0x142B2F4F0. Its Event keyed tree at manager +0x30 is global address 0x142B2F520.
- Static initializer 0x1410437E0 initializes the manager and +0x30 tree. Static termination routine 0x141C52600 explicitly destroys the +0x30 tree via 0x1400CD2B0.
- This proves process-global manager ownership and process-shutdown cleanup only. It does not prove runtime clearing on account changes/reconnects or per-user persistence semantics. No runtime reset path was identified in §94.
- User Info +0x93D8 remains a separate packet-context map; do not conflate it with Event manager +0x30.
- Details: report §94. Static analysis only; no production changes/build/DB runtime/live Client test.

Next:
1. Trace runtime calls into the global Event manager's +0x30 tree clear/erase paths, especially account/session transitions and refresh handling.
2. Identify exact RTTI/type ownership of global Emblem manager and map the adjacent +0x10/+0x20/+0x40/+0x50/+0x80 structures only when their use is relevant to Event/User Info.
3. Trace User Info +0x93D8 owner/lifecycle separately; determine whether any generic tree reader consumes its values.
4. Crosswalk Client record/resource data to live R188607 DB DDL and current routine bodies. Never use 2021-only UserEmblemAcquisitionList or its legacy procedure body.
5. Keep Event presence state, User Info keyed state, Acquire notification, Emblem presentation, and Type155 ownership count separate. No guessed schema or production changes before proof.
6. No production C#/SQL/opcode/config changes, build, DB runtime, or Live Client test in §94.


### 2026-12-19 Event ACK refresh/update semantics (§95)

Fresh exact-EXE disassembly (SHA-256 in §91; full output 7,720,498 lines) of 0x141049100 and conditional helper 0x1419D2AA0:

- Event updater checks manager+0x38 (non-empty/count field for tree at +0x30), then iterates incoming 24-byte records.
- Each record uses DWORD0 as Emblem key. Existing node gets its 20-byte tail overwritten; missing key allocates/inserts a 0x40-byte node. The updater itself does not traverse/remove keys absent from the incoming vector and does not reset the Event tree before iteration.
- If tree is non-empty, updater calls 0x1419D2AA0(manager). The helper manipulates auxiliary thread-local/global intrusive-list links and does not reference/traverse/reset manager+0x30. Its exact registration-list purpose is not yet proven; do not call it an Event-tree clear.
- Thus 0x141049100 alone is incremental insert-or-overwrite, not snapshot replacement. Whether the wire ACK is a delta or another Client path clears the tree before snapshot remains unresolved.
- Details: report §95. Static only; no production changes/build/DB runtime/live Client test.

Next:
1. Trace why Event updater conditionally calls 0x1419D2AA0 when tree count is nonzero; identify the auxiliary list and any relationship to session/manager lifecycle without assuming it clears Event nodes.
2. Search indirect/virtual Event-tree clear/erase paths and Client call sequences before each Event ACK parser invocation.
3. Determine whether Event ACK is additive delta or full snapshot and what removes keys omitted from later ACKs.
4. Trace User Info +0x93D8 owner/lifecycle separately; do not conflate it with global Event manager +0x30.
5. Crosswalk Client records/resources to live R188607 DB DDL and current routine bodies; never use 2021-only UserEmblemAcquisitionList or its legacy procedure body.
6. No guessed schema or production code/SQL/opcode/config changes before the wire semantics and data owner are proven. No build/DB runtime/Live Client test in §95.


### 2026-12-19 Event updater Thread-Local registration trace (§96)

- Conditional helper 0x1419D2AA0 searches two current-thread pointer collections and registers the supplied manager pointer in the second collection when not already present. Companion 0x1419D2B30 nulls a matching slot. TLS accessor 0x14002F9B0 obtains the registry; thread-exit callback 0x141C4C1B0 destroys its container objects.
- Both helpers have many unrelated Client callsites and are generic Thread-Local pointer-registration/cleanup bookkeeping, not Event-specific routines. They do not access or mutate manager+0x30 or Event record payloads.
- In Event updater 0x141049100, the prelude registers the manager pointer when the Event tree is non-empty and incoming records exist. Exact reason for this condition is still unknown; it is not a tree clear.
- Event updater remains insert-or-overwrite; absent keys are not deleted by this routine. Delta-versus-snapshot and alternate runtime erase/reset paths remain unresolved.
- Details: report §96. Static disassembly only; no production changes/build/DB runtime/live Client test.

Next:
1. Trace generic tree erase/clear helpers and all alternate call paths capable of mutating global Emblem manager +0x30; distinguish unrelated tree instances by proven base pointer.
2. Trace repeated Event ACK dispatch ordering and any manager replacement/reinitialization before parser invocation; resolve delta vs snapshot without assuming semantics.
3. Continue User Info +0x93D8 owner/lifecycle and indirect reader audit separately.
4. Crosswalk Event/User Info records to current R188607 resources and live DB DDL/routines; do not use 2021-only UserEmblemAcquisitionList or legacy routine body.
5. Keep Event presence state, User Info keyed state, Acquire notification, Emblem presentation, and Type155 recursive ownership count separate. No guessed schema or production changes before proof.
6. No production C#/SQL/opcode/config changes, build, DB runtime, or Live Client test in §96.


### 2026-12-19 User Info keyed-map insertion and limited reader audit (§97)

- User Info ACK parser inserts 16-byte records into the Client state object's +0x93D8 keyed tree. DWORD0 is the key; a 0x30-byte node stores the full 16-byte record at +0x20. Four DWORD meanings remain unknown.
- Initialization/reset routine 0x1406C61A0 writes zero to the member and is called from static initialization and 0x14070F930. This does not yet prove per-account reset timing or that existing nodes are individually freed there.
- Routine 0x140710800 only tests +0x93D8 presence before using a separate +0x93C8 tree; it does not read the User Info record fields. No other direct field-level reader found in exact-offset scan.
- Keep this Client state-object tree separate from global Event manager +0x30. Details: report §97. Static only; no production changes/build/DB runtime/live Client test.

Next:
1. Identify the large Client state object's RTTI/type and trace callers of 0x14070F930 to establish when the +0x93D8 member is initialized/reset (login, account change, reconnect, or other lifecycle).
2. Continue searching generic/indirect consumers of the User Info tree, especially uses of its returned node/value pointer; do not infer field semantics from presence-only checks.
3. Continue Event manager +0x30 alternate erase/reset path and repeated ACK ordering analysis; helper 0x1419D2AA0 is Thread-Local registration, not Event clear.
4. Crosswalk records to current R188607 resource data and live DB DDL/routines; do not use 2021-only UserEmblemAcquisitionList or its legacy routine body.
5. Keep Event presence state, User Info keyed state, Acquire notification, Emblem presentation, and Type155 recursive ownership count separate. No guessed schema or production changes before proof.
6. No production C#/SQL/opcode/config changes, build, DB runtime, or Live Client test in §97.


### 2026-12-19 User Info container layout and Event direct-mutation boundary (§98)

- User Info ACK parser passes object+0x93D8 as a tree-container object to 0x140762040. The helper reads its first qword as tree header/sentinel, keys by DWORD0, and stores the remaining 12 bytes in a 0x30-byte RB-tree node. This is a 16-byte logical record, not a scalar field at +0x93D8.
- 0x1407108B8's byte check at +0x93D8 precedes traversal of a different +0x93C8 tree; it does not read User Info fields or prove a session/account reset. 0x1406C61A0 is called as broad state-object initialization/reset, but clearing +0x93D8 nodes specifically is not proven.
- Direct global Event tree root 0x142B2F520 references resolve to initialization and process-shutdown destruction only. Generic 0x1400CD2B0 has many unrelated callsites; no runtime Event-tree clear call with proven RCX=manager+0x30 found.
- Event getter/updater remain 0x141047780/0x141049100. Delta-versus-snapshot and indirect clear paths remain open. Details: report §98. Static only; no production changes/build/DB runtime/live Client test.

Next:
1. Identify the packet-context state object's RTTI/vtable and lifecycle for User Info tree +0x93D8; trace the broad reset method without assuming it clears that tree.
2. Trace wrappers/virtual methods that could mutate Event manager +0x30 indirectly; prove the exact tree argument at each callsite.
3. Resolve Event ACK delta-versus-snapshot through packet ordering and Client state transitions; do not infer from the insert-or-overwrite updater alone.
4. Crosswalk User Info/Event records to exact R188607 resource data and current DB DDL/routines; no 2021-only UserEmblemAcquisitionList or legacy procedure behavior.
5. Keep Event presence state, User Info keyed state, Acquire notification, Emblem presentation, and Type155 recursive ownership count separate. No guessed schema or production changes before proof.
6. No production C#/SQL/opcode/config changes, build, DB runtime, or Live Client test in §98.


### 2026-12-19 User Info insertion / Acquire replacement semantics (§101)

- Corrected node layout: helper 0x140762030 builds a 20-byte temporary (separate DWORD0 key + complete 16-byte wire record); 0x140762040 stores key at node+0x1C and all 16 wire bytes at node+0x20..+0x2F. Earlier claims that only 12 payload bytes were copied are superseded.
- User Info ACK uses insert-if-absent: existing exact key returns the existing node and does not overwrite its payload.
- Acquire ACK searches the same map by DWORD0; if a node exists, it calls 0x1403F25F0 to unlink/rebalance/free that 0x30-byte node, then inserts the new full 16-byte record. This is replace-by-key.
- Event ACK remains a distinct manager tree with keyed tail overwrite. Keep these three mutation contracts separate.
- User Info reset/clear remains unresolved and is important because duplicate keys do not refresh through User Info ACK. Details: report §101. Static only; no production changes/build/DB runtime/live Client test.

Next:
1. Resolve User Info +0x93D8 map lifecycle/clear, including any indirect destructor or transition owner; do not infer account/session semantics.
2. Identify indirect/callback/vtable references to 0x14070F930 and the concrete state-object owner/transition context.
3. Continue Event manager +0x30 reset/delete and packet-order analysis; delta-versus-snapshot remains unresolved.
4. Decode User Info/Event trailing DWORD semantics and crosswalk exact R188607 resources with current DB DDL/routines. Exclude 2021-only UserEmblemAcquisitionList and legacy procedure behavior.
5. Keep User Info, Event presence, Acquire notification, Emblem presentation, and Type155 ownership count distinct. No guessed schema or production changes before proof.
6. No production C#/SQL/opcode/config changes, build, DB runtime, or Live Client test in §101.


## Current continuation — R188607 Type155 / Emblem (2026-12-19, §102)

- Verified report §101 is present on the active branch; do not duplicate it.
- Appended report §102: corrected PE raw-offset-to-VA mapping for the sole `0x14070F930` pointer occurrence (`.rdata` VA `0x141D78278`); surrounding region is dispatch-table-like, but table owner/type/caller remain unproven. Nearby constructor vtable pointers are different addresses and are not evidence of ownership.
- Next P0: identify the exact table/RTTI and indirect callsite for `0x14070F930`; then prove whether object+`0x93D8` is reset/freed by its lifecycle owner. Continue Event manager +`0x30` reset/ACK delta-vs-snapshot analysis independently.
- Maintain strict separation: User Info map, Event presence tree, Acquire replacement/notification, Emblem presentation, and Type155 recursive ownership count.
- Client R188607 is the primary specification. Do not use 2021-only `UserEmblemAcquisitionList` or legacy SP semantics. No guessed SQL/C# changes; no build, DB runtime, or live Client test claimed.


## Current continuation — R188607 Type155 / Emblem (2026-12-19, §103)

- §103 narrows the User Info map reset claim: `0x1406C61A0` writes only one byte at object+`0x93D8`; it does not prove qword tree reset or node cleanup. Other cleanup calls target distinct members (+`0x98E8`, +`0x98F0`, +`0x98F8`, +`0x94D0`).
- Only two direct calls to `0x1406C61A0` were found (`0x1406C5B48`, `0x14070F945`); object lifecycle and indirect callers remain unresolved.
- §102 pointer mapping remains valid; constructors reference neighboring `0x141D782A8`/`0x141D78288`, not target `0x141D78278`. Do not infer table ownership from adjacency.
- Next: identify target table/indirect caller; trace the two initializer callers and exact object ownership; prove any +`0x93D8` tree destructor/reset by exact argument. Continue Event +`0x30` independently.
- R188607 Client remains primary; no 2021-only table/procedure assumptions. No production changes/build/DB runtime/live Client test.


## Continuation update — §104 (2026-12-19)

- New static evidence: cleanup routine passes `object+0x93C8` to `0x1400A4A60` and frees the allocation stored there with size 0x60. This is not a direct cleanup call on `object+0x93D8`; +0x93D8 may be an embedded member but its exact relationship to the User Info RB-tree remains unproven.
- The initializer caller at `0x1406C5B48` is part of a broad initialization routine that also initializes many global/static containers. Do not label it login/account/session setup without stronger evidence.
- The runtime-capable caller at `0x14070F945` still requires ownership/dispatch tracing.
- Next P0: resolve +0x93C8 allocation layout and +0x93D8 embedded map relationship; identify indirect dispatch/table owner for `0x14070F930`; continue Event manager +0x30 reset/ACK ordering.
- Schema policy: use current schema where compatible; preserve verified working systems; change only structures/contracts shown by R188607 Client evidence to be incompatible or incomplete. 2021 references are not authoritative R188607 requirements.
- No production changes/build/DB runtime/live Client test claimed.


## Continuation update — §105 correction (2026-12-20)

- Corrected §104: `object+0x93D8` is a separate parent-object field from the pointer stored at `object+0x93C8`; it is not an embedded member inside the heap allocation referenced by +0x93C8.
- User Info ACK parser at `0x1406D03DB` passes `object+0x93D8` to `0x140762040`; that helper loads the map root/header pointer from `[RCX]` and traverses the RB tree. Acquire ACK path independently uses the same field. This confirms +0x93D8 is the User Info/Acquire map pointer field.
- Cleanup at `0x1406C6E4F–0x1406C6E79` applies to the separate allocation referenced by +0x93C8 and does not prove User Info map destruction. The byte write at +0x93D8 remains insufficient proof of a complete root reset or node cleanup.
- Prior embedded-member hypothesis is withdrawn. Next P0 is the exact lifecycle/destructor of the +0x93D8 map root; continue Event +0x30 independently.
- Schema compatibility policy remains: retain verified working structures/contracts; extend or change only gaps proven against Client R188607. Historical 2021 material is reference-only.
- Static Client disassembly only; no production code/SQL/opcode/config changes, build, DB runtime, or live Client test.


## Continuation update — §106 object identity qualification (2026-12-20)

- Narrowed §105: ACK User Info/Acquire paths use +0x93D8 as an RB-tree root/header pointer slot in their ACK-side object context.
- Separately, `0x140710800` reads byte [R14+0x93D8], and `0x1406C61A0` writes a byte at its own +0x93D8. Matching offsets do not prove same C++ object type/member. Their relationship to the ACK-side map is unresolved pending RTTI/vtable/constructor/call-graph evidence.
- The +0x93C8 cleanup remains unrelated absent proof of object identity and exact map argument. Do not claim User Info map lifecycle is solved.
- P0: identify object types for ACK RBX, initializer RCX, byte-check R14, and cleanup R14; then trace actual ACK-map destructor/clear if present. Continue Event +0x30 independently.
- Schema compatibility-first policy retained: preserve verified working schema/contracts; extend only demonstrated Client R188607 gaps. No production changes/build/DB runtime/live Client test.


## Continuation update — §107 full +0x93D8 cross-reference (2026-12-20)

- Full-disassembly scan found four instruction sites referencing +0x93D8: initializer byte write at 0x1406C66B8; User Info ACK RB-tree field address at 0x1406D03DB; Acquire ACK RB-tree field address at 0x1406D049B; byte-flag check at 0x1407108B8.
- This is a representation-width conflict across code contexts. ACK handlers use +0x93D8 as an RB-tree pointer slot; initializer/checker use a byte. Do not assume same object type or lifecycle absent object-identity proof.
- In 0x140710800, incoming R14's +0x93D8 is a byte flag. The tree at +0x93C8 is accessed on a distinct RBX pointer returned by 0x14003B050, not on incoming R14. This corrects any suggestion that the incoming byte-flag object itself owns that +0x93C8 tree.
- Cleanup at 0x1406C6E4F–0x1406C6E79 is a separate +0x93C8 pointer-field context; no proven link to the object returned by 0x14003B050 or to the ACK map.
- Next: identify 0x14003B050 return object/manager; independently trace ACK owner and actual map construction/destruction. Continue Event lifecycle separately.
- Preserve compatible DB schema and behavior; change only R188607-proven gaps. No production changes/build/DB runtime/live Client test.


## Continuation update — §108 TLS tree ownership (2026-12-20)

- `0x14003B050` is confirmed as a TLS accessor using TLS slot 0x2C. It allocates 0xADA0 bytes on first access, constructs via `0x1406C4AC0`, registers callback `0x141C4C420`, and returns the per-thread object.
- TLS callback `0x141C4C420` tail-jumps to `0x1406C6800`; its cleanup sequence at `0x1406C6E4F–0x1406C6E79` destroys the tree referenced by TLS-object +0x93C8 and frees its 0x60-byte allocation.
- `0x140710800` checks byte flag +0x93D8 on incoming R14, then calls the TLS accessor; its RBX TLS return object owns the +0x93C8 tree. Thus this TLS tree is distinct from the ACK parser's +0x93D8 RB-tree slot.
- ACK-side map lifecycle remains unresolved. Next: inspect TLS constructor/destructor semantics and separately trace ACK object's map construction/destruction; continue Event manager independently.
- Compatibility-first schema policy retained. No production changes/build/DB runtime/live Client test.


## Continuation update — §109 TLS tree construction/destruction (2026-12-20)

- TLS object base 0x142A9C6E0; its +0x93C8 member is 0x142AA5AA8.
- Constructor 0x1406C4AC0 passes that member to generic initializer 0x14008EE60. The helper zeros the first two qwords, allocates a 0x60-byte sentinel, self-links its three tree links, writes marker 0x0101 at +0x18, and stores the sentinel pointer in member[0].
- TLS destructor 0x1406C6800 walks nodes, frees optional 0x10-byte payload allocations and 0x30-byte nodes, resets sentinel links/count, destroys the header and frees its 0x60-byte sentinel. This proves a concrete TLS container cleanup path, not its semantic purpose.
- 0x14008EE60 is generic; additional callers at 0x1400A1931 and 0x1406C5A3B exist. Do not assign meaning based on helper name/shape alone.
- ACK parser +0x93D8 map remains distinct and its lifecycle unresolved. Next: identify TLS tree users and payload types, then ACK map owner/constructor/destructor; continue Event lifecycle independently.
- No production changes/build/DB runtime/live Client test.


## Continuation update — §110 correction to TLS +0x93C8 lifecycle

- Corrected §109: TLS destructor 0x1406C6800 is registered via callback 0x141C4C420, but its inspected body does not access TLS-object +0x93C8. Its explicit tree cleanup is for +0x98A8, not +0x93C8. Do not claim the +0x93C8 tree is destroyed by this callback.
- TLS constructor 0x1406C4AC0 initializes +0x93C8 at 0x142AA5AA8 via 0x14008EE60; sentinel-based container initialization is proven, destruction is not.
- Generic initializer caller 0x1406C5A3B initializes a different global member 0x142AA5FE0; do not conflate with TLS +0x93C8. Caller 0x1400A1931 also needs owner identification.
- Next: trace accesses to +0x93C8 specifically through the TLS accessor return object and find actual clear/destructor path; continue ACK map and Event lifecycle separately. No production changes/build/DB runtime/live Client test.


## Continuation update — §111 reconciled TLS tree lifecycle and identified key

- Corrected §110: destructor 0x1406C6800 DOES access TLS-object +0x93C8 at 0x1406C6E4F, invokes 0x1400A4A60 at 0x1406C6E68, and frees the 0x60-byte sentinel at 0x1406C6E79. The earlier §110 withdrawal is itself withdrawn. Destructor cleans both +0x98A8 and +0x93C8 as distinct members.
- Constructor 0x1406C4AC0 initializes +0x93C8 at 0x142AA5AA8 through 0x14008EE60. TLS accessor 0x14003B050 registers callback 0x141C4C420 to destructor 0x1406C6800.
- Function 0x140710800 gates lookup on incoming-object byte +0x93D8, then obtains TLS object and searches its +0x93C8 tree. Search key resolves from executable .rdata VA 0x141D4F428 to literal RelayAbuseCheckType. Node key is string-like at node+0x20 and compared with 0x141BD2FE8. This is a first concrete semantic key; full value schema/writer set unknown.
- Keep incoming-object +0x93D8 byte flag distinct from TLS object's +0x93C8 tree and ACK parser +0x93D8 RB-tree slot.
- Next: trace TLS registry writers/readers/value layout; identify incoming object/flag owner; independently continue ACK map lifecycle and Event clear/ordering. No production changes/build/DB runtime/live Client test.


## Continuation update — §112 TLS RelayAbuse registry keys and shared layout

- Full R188607 executable contains exactly two `RelayAbuse` literals: `RelayAbuseCheckType` at .rdata VA 0x141D4F428 / file offset 0x1D4E828, and `RelayAbuseCheckCount` at .rdata VA 0x141D4CD70 / file offset 0x1D4C170.
- `0x140710800` uses RelayAbuseCheckType to query TLS-object +0x93C8 after checking a byte gate on its incoming object at +0x93D8.
- A second path in 0x1407DBFxx–0x1407DCxxx queries RelayAbuseCheckCount and separately RelayAbuseCheckType from the same TLS +0x93C8 registry. Both use string-like node key at +0x20, associated qword at +0x30, and comparator 0x141BD2FE8.
- RelayAbuseCheckType consumer then compares node-associated qword through helper 0x14002AEC0 against literal at 0x141D4F1D0 (`not found ServerSettingKey : %s(default:%s)`) and calls indirect target 0x141C67320. Value semantics remain unresolved.
- Lifecycle reconciled: TLS constructor 0x1406C4AC0 initializes +0x93C8 via 0x14008EE60; registered destructor 0x1406C6800 cleans +0x93C8 via 0x1400A4A60 and frees 0x60-byte sentinel. Separate +0x98A8 tree also cleaned. ACK parser +0x93D8 map remains unrelated.
- Next: locate registry node writers/erase operations and value ownership; follow both consumers' indirect/downstream calls; identify incoming +0x93D8 byte-gate owner; continue ACK map and Event tree independently. No production changes/build/DB runtime/live Client test.


## Continuation update — §113 TLS registry node-layout correction

- Corrected §112: node+0x30 is NOT an associated qword. Lookup code treats node+0x20 as a 0x20-byte SSO string object; node+0x30 is its size/length (offset +0x10), and node+0x38 is capacity (+0x18). Capacity >15 causes loading heap pointer from node+0x20.
- Both RelayAbuseCheckType and RelayAbuseCheckCount lookup paths use this same string layout and comparator 0x141BD2FE8. The two key findings remain valid; mapped value offset/type are unknown.
- Next: recover node allocation/layout and actual insertion/update callsites for TLS +0x93C8; trace writers for both keys. Continue ACK map and Event manager independently. No production changes/build/DB runtime/live Client test.


## Continuation update — §114 RelayAbuseCheckCount time-window use

- Traced consumer `0x1407DC570` (called by `0x140710D1E`): looks up `RelayAbuseCheckCount` in TLS-object +0x93C8, obtains a signed integer through the indirect setting getter at 0x141C67320, computes current clock minus a stored DWORD at caller-object +0x34, multiplies the setting by 0x2710 (10,000), and returns whether elapsed is below that product. This code path uses the setting as a time-window multiplier, not a proven literal count threshold. Clock units/default/range/source remain unresolved.
- Another consumer at 0x1406BE860 stores the resolved value at owner +0x110 while its caller iterates per-entry records; this is not a proven TLS-tree writer.
- Direct literal references examined for RelayAbuseCheckType/Count are readers/setting resolvers. The insertion producer and mapped-value layout for TLS +0x93C8 remain unknown. Same-offset fields in unrelated objects must not be conflated.
- Next: identify actual TLS +0x93C8 insertion callers; trace setting getter 0x141C67320 and its source; follow RelayAbuseCheckType and incoming-object +0x93D8 gate; continue ACK-side map and Event manager independently. No production changes/build/DB runtime/live Client test.


## Continuation update — §115 RelayAbuse settings have distinct typed uses

- In consumer 0x1407DBEC0, `RelayAbuseCheckType` is looked up in TLS +0x93C8, resolved through indirect getter 0x141C67320, then masked with `and value, 1` and used as a branch gate. It is consumed as a low-bit boolean enable flag; native storage type/text syntax remains unknown.
- The same routine separately looks up `RelayAbuseCheckCount`; its getter result is sign-extended as an integer. A later path uses it as a multiplier for a 10,000-unit elapsed-time threshold. This does not prove it is a literal event count.
- The getter implementation/backing configuration and TLS registry insertion/update writer remain unresolved. Keep incoming-object +0x93D8 gate, TLS +0x93C8 registry, and ACK-side +0x93D8 map distinct.
- Next: identify registry writer/value layout, resolve setting getter/source, trace timestamp +0x34 and gate owner/setter; continue ACK and Event independently. No production changes/build/DB runtime/live Client test.


## Continuation update — §116 TLS RelayAbuse registry node layout (2026-12-20)

- Confirmed from Client consumers that TLS +0x93C8 tree nodes use key SSO string at node+0x20 and mapped ServerSetting-key SSO string at node+0x40. Both Type and Count consumers pass node+0x40 to indirect getter 0x141C67320.
- Independent destructor evidence: 0x1400A4A60 destroys string objects at node+0x40 and node+0x20, then frees exactly 0x60 bytes. Thus node layout is a 0x60-byte node with two 0x20-byte string objects; mapped value is a string, not a qword.
- Resolved settings still have distinct consumer semantics: Type low-bit gate; Count signed integer used as a time-window multiplier. Text syntax, getter implementation/config source, and insertion/update writer remain unknown.
- Next: locate two-string node insertion and TLS +0x93C8 writer; resolve getter 0x141C67320/source; trace incoming +0x93D8 gate owner; continue ACK map and Event lifecycle independently. No production changes/build/DB runtime/live Client test.
