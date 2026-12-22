# R188607 Helper Type155 — Recursive Condition Predicate and Resource Crosswalk

> **Current correction:** Type155 is now directly resolved at `getAchievedPoint` case `0x1417321CA`: it counts EmblemInfo rows whose `fdHiddenRank` key resolves to a Type-3 descriptor with a successful recursive predicate. `0x141602530` is only the upstream Avatar Item cache updater (`GET_AVATAR_ITEMS_ACK`), not the Type155 progress writer. The exact Type-3 child schema and Server-authoritative equivalent remain open; see the final sections and StateContext report Sections 41–42.

Date: 2026-12-15
Client: `trgame_unpacked(1).exe`
Client SHA-256: `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`
Server branch: `work/r187237-room-inner-opcode-compat`
Research repository: `Vaelith7K/TalesRunner-R188607-Server-Research`
Research revision: `3b0f4718fc57ba9b1a8ab00085fc4f95aa56654f`

## 1. Helper resource crosswalk

The Helper resource join was repeated from the raw R188607 resources:

| Resource | Blob SHA | Relevant result |
|---|---|---|
| `script/mission/levelmission/essencollectionhelpermissioninfo.txt` | `5f115adf89abef74c815b5898b1a74f920f99857` | 103 Helper missions |
| `script/mission/essenmissionconditiongrouplist.txt` | `63760bde61c1836a1bbe0880357c5fddbc4286bb` | Mission-to-group mapping |
| `script/mission/essenmissionconditiongroup.txt` | `153ac214aa96134edf33c6b3d32bf4758f303804` | Condition records |
| `script/mission/essenmissionconditiongroupdesc.txt` | `d7e8c5b938f7d69339f04da4e0677497b8bd8d86` | Human-readable group descriptions |
| `script/mission/tblembleminfo.txt` | `a4a0a507f4f5c273006143832a92ee942dcaed91` | 1,420 EmblemInfo records |

Among all 103 Helper mission condition groups, Type155 occurs exactly once:

- MissionID: `23769`
- GroupNum: `13360`
- ConditionNum: `62333`
- Type: `155`
- OperatorType: `2`
- GoalPoint: `2100000000`
- Accumulative: `true`
- Group description: `칭호 %d개 획득` (“Acquire %d titles”)

The human-readable objective is therefore a title-acquisition objective. The very large condition GoalPoint above is the raw resource value; it must not be replaced with a guessed target of 2. The StepInfo/resource path remains a separate source for step targets.

## 2. EmblemInfo field used by Type155

The EmblemInfo copy routine at `0x1410453C0` copies these adjacent fields from each parsed record:

- byte at record +`0x38`
- DWORD at record +`0x3C`
- DWORD at record +`0x40`
- DWORD at record +`0x44`

Cross-checking the parsed field order with the `tblEmblemInfo.txt` header identifies +`0x38` as `fdType`, +`0x3C` as `fdHiddenRank`, and +`0x40` as `fdItemNum`. Type155's enumerator reads +`0x3C`, so its lookup key is `fdHiddenRank`; it does not directly read `fdItemNum` at this lookup site.

The CSV header has an empty unnamed column after `fdName`, but data rows omit that empty field. A positional split against the header therefore shifts labels: the boolean-looking value is `fdType`, not `fdHiddenRank`. Re-parsing the 1,420 data rows with quote-aware CSV handling and reconciling the copy offsets shows `fdHiddenRank` is a numeric item-descriptor key; no row has `fdHiddenRank=1`. Example EmblemInfo row 1 has `fdHiddenRank=7538` and `fdItemNum=7526`. This field mapping is metadata evidence only and does not establish per-user ownership.

## 3. Exact Type155 enumeration join

The actual Type155 evaluator case at `0x1417321CA` calls `CTREmblemManager::0x14104B110` and returns the resulting vector size.

The enumerator `0x14104B110` performs this sequence:

1. Walk the EmblemInfo metadata tree owned by `CTREmblemManager` at object offset +`0x10`.
2. For each metadata record, read DWORD +`0x3C` (the resource field `fdHiddenRank`).
3. Search the secondary tree rooted at `0x14298A300` using that DWORD as the key.
4. Read the linked object at tree-node +`0x28`. If its record type at +`0x20` equals 3, require a non-null pointer at +`0xB0` and use that pointer as the condition object.
5. Call recursive predicate `0x140CB7B10` on the selected condition object.
6. Append the original EmblemInfo metadata record pointer only when the predicate returns true.
7. Return the number of appended metadata records to Type155.

This is a filtered EmblemInfo metadata count. It is not a direct count of the separate raw1778 acquisition-user-list records, and the function does not directly read `fdItemNum` or an acquired-emblem identifier at the lookup site.

## 4. Recursive predicate control flow at 0x140CB7B10

The function is recursive and shared: a static call-site scan found 239 direct relative-call references in the Client .text section. It is not an Emblem-only or Type155-only routine.

Verified structural branches:

- When DWORD [object +`0x20`] equals 4, the function walks the child-pointer vector at +`0xD0` through +`0xD8`, recursively evaluates non-null children, and short-circuits true when a child returns true and that child’s byte at +`0x56` is zero. If no child meets that branch, this path returns false.
- Other branches inspect the pointer at +`0x138`, including a special branch when the pointed record’s DWORD at +`0x04` equals `0x438`. These paths consult thread-local helper/container state and keyed tree lookups using fields including +`0x1C`.
- Additional branches inspect the pointer/vector structures at +`0xB0`, +`0xB8`, and +`0xC0`, perform keyed lookups, and call shared helper routines including `0x1412887B0`, `0x14128B280`, and `0x141288B00`.
- The predicate returns a Boolean. Its full condition-type semantics, field names, and exact mapping from those structures to user-owned state are not established.

Do not label the predicate “owned by user” or translate its result into a Server inventory count without proving the secondary tree’s data owner and the meaning of the linked condition objects.

## 5. Ownership and Server boundary

Previously established RTTI identifies the secondary tree owner as the `CClientItemList` object rooted at `0x14298A2E0`, with its tree at +`0x20` / root `0x14298A300`. That class has item-definition loaders such as `_loadItemDesc`, `_loadItemDescEx`, and `_loadFarmItem`. The tree is therefore not proven to be a per-user ownership table. The predicate may still consult account/runtime state indirectly; that dependency remains open.

The separate raw1778 `EMBLEM_ACQUISITION_USER_LIST_ACK` callback updates a different current-context collection. No direct call or pointer linkage from Type155's enumerator to that collection was found. Keep these paths separate.

Server source review remains unchanged:

- Current and legacy Server have `eServer_EMBLEM_ACQUIRE_REQ -> usp_emblem_AcquireEmblem`, but that mutation call is opaque and does not provide a verified user-owned Emblem list/count query.
- The legacy Emblem User Info List response is a fixed placeholder and contains no per-user SQL read.
- Routine-name inventory mentions `usp_emblem_GetEmblemUserInfo` and `usp_emblem_GetEmblemInfo`, but no CREATE definitions, result columns, or transitive table schema were available in the inspected sources.
- No authoritative Server-side Type155 progress source is established.

## 6. Implementation decision

Type155 remains blocked for authoritative Server progress. The objective label says “Acquire %d titles”, but the Client implementation currently proven is “count EmblemInfo metadata rows whose `fdHiddenRank` key resolves to a linked condition object that passes the shared recursive predicate.” These descriptions may be related, but they are not yet proven equivalent.

Next decisive evidence:

1. Identify the exact loader and data rows that populate the secondary `CClientItemList +0x20` tree for keys used by `fdHiddenRank`.
2. Recover the semantic field mapping and recursive condition types consumed by `0x140CB7B10`.
3. Prove which parts of that predicate depend on account-owned state versus static metadata.
4. Inspect actual SQL definitions and table schema for the Emblem routines before designing a read model or additive migration.
5. Trace the Server success boundary for title acquisition and determine whether it can maintain a durable, idempotent per-user count.

No production C#, opcode, SQL, migration, configuration, or database changes were made. No DB execution, Build, Runtime, packet capture, or Live Client test was performed.


## 7. Follow-up: Type155 hidden-rank key resolves to ItemEX row 7538 (runtime object still under trace)

The prior boolean interpretation of `fdHiddenRank` and the later ItemEX-row-1 interpretation are both withdrawn. The first was a CSV header/data alignment error; the second used the wrong numeric key.

- Quote-aware parsing of all 1,420 `tblEmblemInfo.txt` records confirms `fdHiddenRank` is numeric. No EmblemInfo record has `fdHiddenRank=1`. EmblemInfo row 1 has `fdHiddenRank=7538` and `fdItemNum=7526`.
- ItemEX loader `0x140CC3430` uses the `CClientItemList +0x20` keyed tree and reads its key from the ItemEX `fdNum` column. Research `script/clientiteminfo/tblavataritemdescex.txt` (blob SHA `fc51cef7123a7fdd398a7faf2b7c05a3e6ae8b92`) contains the exact row `7538,10877,10727,false,0,1`: `fdNum=7538`, `fdVirtualItemDescNum=10877`, `fdSupplyItemDescNum=10727`, `fdHasExpireTime=false`, `fdExpireMinute=0`, `fdCount=1`. This is a direct key match between EmblemInfo row 1's `fdHiddenRank` and an ItemEX record loaded into the secondary tree.
- The referenced base ItemDesc rows are also present in `script/clientiteminfo/tblavataritemdesc.txt` (blob SHA `cf0cca0a8ff569c4d12c6db1e54141f198caa9d3`): row 10877 is `fdType=4`, category 90002, name `หมิงหมิงหมีเหลือง`; row 10727 is `fdType=3`, category 0, name `เสื้อฮู้ดกันหนาวสีเหลือง 30 วัน`. The supply descriptor's type-3 value is consistent with the enumerator's type-3 special case, but does not prove that the runtime object type at +0x20 is copied from this field.
- Base ItemDesc loader path `0x140CD0C40`, called while loading `tblAvatarItemDesc.txt`, inserts its parsed item-number values through a separate `CClientItemList +0x60` tree. The ItemEX loader uses `CClientItemList +0x20`. Therefore base ItemDesc row 7538 (which also exists and has a similar Emblem name) is not evidence for the +0x20 lookup; ItemEX row 7538 is the relevant key candidate.
- The linked +0xB0 descriptor attachment is now proven: `0x140CC02E0` parses `tblAvatarItemDescEx.txt`, performs two lookups in CClientItemList+0x20 and attaches the second descriptor pointer at the first descriptor+0xB0. The exact ItemDescEx field-to-key mapping (including the SupplyItemDesc relation) remains unresolved.
- Type155's Client result is now proven to be the count of EmblemInfo rows whose linked Type-3 predicate succeeds. The exact nested Type-3 child semantics and the Server-side authoritative equivalent remain unresolved; do not reduce it to a simple owned-title count.

Next: trace the ItemEX row 7538 value/object construction and its relationship to ItemDesc 10877/10727; identify the +0xB0 condition-object constructor and then trace the predicate's keyed account-state reads. Keep the raw1778 acquisition-user-list path separate until a direct dependency is proven.


## 8. Predicate account-state lookup path — 2026-12-15

Further disassembly narrows the recursive predicate from a generic boolean evaluator to an item-condition/account-state evaluator. This still does not prove that the condition means “owns the Emblem/title”; it proves that keyed state records are consulted.

- Type155 enumerator `0x14104B110` calls predicate `0x140CB7B10` for each EmblemInfo candidate after resolving its `fdHiddenRank` key through the secondary ItemEX tree.
- In predicate `0x140CB7B10`, the nested-condition loop reads each child record's condition type as `WORD [child+0]` and condition key as `DWORD [child+0x1C]`. It calls `0x141288B00` with those values and a state context obtained from `0x1412887B0` (other branches use `0x14128B280` / `0x14128B630`).
- Wrapper `0x1412889F0` independently confirms the lookup route: it searches `CClientItemList +0x20` by the supplied ItemEX key, reads the value at tree-node `+0x28`, and when its `+0x20` type is 3, unwraps the non-null `+0xB0` object. It then forwards the unwrapped object's `WORD [0]` and `DWORD [+0x1C]` into `0x141288B00`.
- Helper `0x141288B00` maps the condition-type word to a 0x30-byte slot in the state context, looks up the ItemEX key in `CClientItemList +0x20`, and, when the slot's `+0x28` map is present, calls `0x141287860` to find a keyed record. A returned record passes the direct-count branch only when `DWORD [record+0x1A] > 0` (subject to the descriptor condition fields at `+0x4C` / `+0x2`).
- If that per-type record path is unavailable, `0x141288B00` checks the context flag at `+0xE70`; when the fallback is enabled it searches two separate keyed trees at `+0xE78` and `+0xE88` for the same ItemEX key. The helpers `0x141288A80` and `0x141288AC0` perform these two membership checks.
- This is strong evidence that the recursive predicate evaluates ItemEX-keyed item/account state (including a positive count path and two membership paths), not only static EmblemInfo metadata. The exact meaning of the condition-type enum, the two fallback trees, the `+0x1A` count field, and the type-3 `+0xB0` object remain unlabelled. Do not equate these checks with durable title ownership without mapping the resource semantics.
- For EmblemInfo row 1, the ItemEX key is 7538, whose ItemEX row references VirtualItemDesc10877 and SupplyItemDesc10727. The predicate's actual child condition records may contain additional keys/types; the current evidence does not prove that the `fdHiddenRank` value itself is the final inventory item key passed to `0x141288B00`.

Next: map the Type-3 descriptor WORD +0 and DWORD +0x1C to the exact ItemDescEx resource columns; current call contract indicates Character ID and ItemDescNum in the Avatar Item ownership leaf. Decode the recursive child flags and fallback trees, then establish the Server-side EmblemInfo + inventory equivalent. The +0xB0 attachment itself is proven.


## 2026-12-18 — Type-3 registry writer and predicate/state-map data path update

### Type-3 registry writer and ItemDescEx source

The dispatcher `0x140CE5200` at caller `0x1419086D2` receives the CClientItemList singleton from `0x140031CD0` (`0x14298A2E0`). Its base item table path `tblAvatarItemDesc.txt` is routed to `0x140CC1520`; this parser inserts descriptor nodes into receiver `+0x20` via `0x14002A880`. Node key is descriptor Item ID (descriptor+0x1C); node value is descriptor pointer (node+0x28); descriptor type is at descriptor+0x20. Type 3 rows bypass the secondary +0x30 path.

The `tblAvatarItemDescEx.txt` path is routed to `0x140CC02E0`. It resolves two item keys against the same +0x20 tree. For non-Type-4 descriptors (including Type 3), if the first descriptor's +0xB0 is null, it stores the second descriptor pointer there. Type 4 takes a separate branch that populates other descriptor data; do not generalize the +0xB0 assignment to Type 4.

The two lookup keys are read from parsed row vector elements at offsets +0x60 and +0x78 (0-based columns 4 and 5; 1-based columns 5 and 6). Column header names are not available in the uploaded EXE, so semantic labels for the two keys remain unconfirmed. The +0xB0 field is a pointer to another descriptor in the same registry, not itself the final Type-3 property payload.

### Type155 evaluator join and recursive predicate

The already-traced Type155 evaluator `0x14104B110` walks Emblem metadata entries, reads EmblemInfo `fdHiddenRank` at metadata+0x3C, resolves that key through CClientItemList+0x20, requires a Type-3 descriptor and non-null +0xB0 link, then invokes recursive predicate `0x140CB7B10`. Qualifying Emblem metadata pointers are accumulated in the output vector. This preserves the important distinction: Helper condition Type155 is the condition/evaluator type; Emblem metadata IDs are data keys and must not be equated with the number 155.

### Predicate lookup into player condition-state maps

The recursive predicate `0x140CB7B10` calls `0x141288B00` through the wrapper `0x1412889F0` to test condition entries. `0x141288B00` selects a per-type map from the user-state manager using the condition type, resolves the referenced item through CClientItemList+0x20, follows Type-3/+0xB0 metadata, and looks up the matching record. The record lookup helper `0x141287860` returns the indexed record; the predicate tests the DWORD at record+0x1A for a positive value.

The only statically identified population path for this indexed per-type map is `0x141602530`, which receives a condition type in DX and a record-vector pointer in R8, then calls `0x141287BB0` to rebuild the per-type index. `0x141287BB0` copies/indexes records of stride `0x24`, using a DWORD key at record+0x06 and storing the record index in RB-tree node+0x28. The exact semantic label of the +0x06 key and +0x1A value is not yet proven; current evidence only establishes their use as lookup key and positive-progress gate.

Important limit: `0x141602530` is the only identified writer into `0x141287BB0`, but its active caller/dispatch and the packet field that supplies condition type 155 are not yet confirmed. Do not present the writer as runtime-verified or map the server packet from the function body alone.

### Separate UI consumer clue — do not conflate

A separate Type-3 consumer path (`0x1411E8600` / `0x1411EA6C0`) reads UI property keys including `EmblemRank`, `SetMemberItemDesc`, `Price`, `Desc`, `Exp`, `Image`, and `subDesc` through a `CGUIDialog` object. This confirms an Emblem-related display consumer for Type-3-linked metadata, but does not by itself prove player-owned Emblem persistence or that this UI path is the Type155 evaluator. Keep it separate from the `0x14104B110` Type155 evaluator path.

Static disassembly only. No server code, SQL, build, DB runtime, packet capture, or live-client verification was performed.


## Superseding correction — Type-3 predicate checks Avatar Item ownership, not Type155 progress

The earlier interpretation of `0x141602530` / `0x141287BB0` as a Type155 progress State Map writer is withdrawn. Client switch `0x1406C7380` dispatches raw opcode `0x0733` (1843) to `GET_AVATAR_ITEMS_ACK` parser case `0x1406D5DDD`; negative Position calls `CTRNetEventHandler` vtable slot 351 (`+0xAF8`) at `0x141602530` with Character ID in DX and the 0x24-byte `NetItemInfo` vector in R8. The R188607 table maps this to RawWire 1843 / Logical 1435.

Server `GET_AVATAR_ITEMS_ACK.cs`, `NetItemInfo.cs`, and `ItemKeyInfo.cs` establish the record layout: ItemDescNum at +0x06 and `m_count` at +0x1A. Consequently `0x141287BB0` builds a per-character Avatar Item index, and `0x141288B00` tests whether the requested item count is positive. The descriptor WORD passed to this branch is strongly supported as Character ID, and DWORD +0x1C as ItemDescNum. The Type-3 Emblem predicate is therefore an inventory ownership/availability query. It is not proof of Helper Mission Condition Type155 progress or a Type155 progress source. See `R188607_Type155_StateContext_ConditionType_Trace.md` Section 41 for full disassembly and source references.


## Type155 dispatch confirmation — direct Emblem count consumer

The Type-3 recursive predicate described above is not merely adjacent to Type155: `getAchievedPoint` at `0x14172DC30` dispatches condition type 155 (`0x9B`) to `0x1417321CA`. That case calls Emblem metadata manager `0x141043A30`, enumerates metadata through `0x14104B110`, and returns the count of records for which the linked Type-3 predicate `0x140CB7B10` succeeds (`0x14034FCD0` computes the output vector length). The Emblem walker reads EmblemInfo `fdHiddenRank` at metadata +0x3C as the lookup key, resolves `CClientItemList+0x20`, requires Type 3 and linked descriptor +0xB0, and evaluates the predicate. The predicate's per-character inventory lookup uses the Avatar Item cache populated by `GET_AVATAR_ITEMS_ACK` via `0x141602530`; that cache is an input to Type155, not the Type155 progress store. Full packet and Server crosswalk is in `R188607_Type155_StateContext_ConditionType_Trace.md` Section 42.


## 43. Type-3 recursive predicate branch map — inventory and auxiliary-map paths

Additional disassembly of the cold fragments reached from `0x140CB7B10` shows that the Type-3 predicate is not a single inventory lookup. The Type155 evaluator counts EmblemInfo rows whose full predicate succeeds, so every branch below can affect the result.

- **Type-4 group branch:** recursively evaluates child descriptors from the vector at descriptor `+0xD0` (begin/end at `+0xD0/+0xD8`). A successful child is gated by a byte flag at child `+0x56`; exact flag meaning and AND/OR business semantics are not yet named.
- **Normal per-character item branch:** obtains the shared item context via `0x1412887B0`, then `0x1412889F0` resolves the descriptor key in `CClientItemList+0x20`, follows a Type-3 descriptor's linked `+0xB0` child and calls `0x141288B00`. The leaf selects a per-character Avatar Item index by Character ID and looks up ItemDescNum; record `NetItemInfo.m_count` at `+0x1A` must be positive.
- **Context fallback sets:** `0x141288A80` and `0x141288AC0` test DWORD keys against the two ordered maps at shared-context offsets `+0xE78` and `+0xE88`. These are membership checks, not progress counters; exact source/meaning of the two sets remains unresolved.
- **Auxiliary global map branch:** when descriptor `+0x4C` is nonzero or WORD `+0x02` equals `0xC8`, the predicate uses accessor `0x14128B280` (global map header at `0x142B43F40`) and membership helper `0x14128B630` (64-bit key lookup). A related accessor `0x14128B8D0` initializes a separate map bundle at `0x142B43F60` with additional headers at `+0x18`, `+0x30`, and `+0x48`; the special `+0x138`/`0x438` branch reaches this bundle. The semantic owner of these global maps is not yet proven; do not label them CollectiveAttr without a caller/resource proof.
- **Nested child vectors:** non-Type-4 descriptors can recurse through child vectors beginning at `+0xB0` and `+0xB8`; child entries reuse the item/fallback selection rules. Exact vector schema and child flag semantics remain open.

Server implication: a faithful Type155 server implementation cannot be reduced to counting inventory rows alone. It must reproduce the EmblemInfo `fdHiddenRank` lookup, Type-3 linked descriptor, recursive group/child logic, and the relevant fallback/auxiliary maps from authoritative sources. No implementation is authorized until those map sources and semantics are grounded.
