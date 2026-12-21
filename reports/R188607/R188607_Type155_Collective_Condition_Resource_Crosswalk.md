# R188607 Type155 — Collective Condition Resource Crosswalk

> **Current state:** Type155 Client evaluation is proven to count EmblemInfo rows whose `fdHiddenRank` key resolves through CClientItemList+0x20 to a Type-3 descriptor and successful linked predicate. The per-character Avatar Item cache is an input; it is not the progress store. This report now focuses on whether the separate Collective builder/checker contributes to the linked Type-3 child schema and on Server-side authoritative data.

- Target Client: R188607
- Server branch: `work/r187237-room-inner-opcode-compat`
- Research resource repository: `Vaelith7K/TalesRunner-R188607-Server-Research`, branch `main`
- Scope: read-only resource crosswalk for Type155 / Helper Mission Emblem enumeration.
- Production source, opcode mappings, SQL, migrations, runtime configuration and database were not changed.

## 1. New resource evidence

The Research repository contains these exact resources:

| Resource | Blob SHA | Observed schema / content |
|---|---|---|
| `script/clientiteminfo/essencollectiverequiredcondition.txt` | `407a0841022ae179299f462f29ec24412e8b0020` | `fdRequiredConditionNum,fdConditionType,fdConditionValue`; 11 rows, all Type 1, Values 1–11 |
| `script/clientiteminfo/scriptcollectiveattrconditiondesc.txt` | `d475b1d9dc57bb6c1f3d0c010202bbc7c034c8db` | `fdConditionType,fdConditionValue,fdDesc`; descriptions for Type 1 / Values 1–11 |
| `script/clientiteminfo/essencollectiveattr.txt` | `4cd95e9f085e90083fbba4481868b5f579bd7d11` | `fdNum,fdRequiredConditionID,fdAttrType,fdAttrValue`; 33 rows referencing required-condition IDs 1–11 |

The required-condition resource contains these value labels (original Korean text preserved here as the resource's own descriptions):

1. 서바이벌 암산왕
2. 잊혀진 천사신전
3. 보스 트레이닝
4. 알리바바
5. 넷이서 한마음
6. 지옥의 불길
7. 빙하시대
8. 피리부는 사나이
9. 달콤한 과자 숲
10. 피터팬
11. 개구리 왕자

The collective-attribute resource associates the 11 required-condition IDs with 33 attribute rows. All 33 rows have `fdAttrType=2`; values repeat in 0.3 / 0.5 / 1.2 groups. This establishes a real Client resource model for Collective Attribute conditions, but does not by itself prove that Type155's ItemEX-linked predicate uses this model.

## 2. EmblemInfo → ItemEX join rechecked

The R188607 Research resource `script/mission/tblembleminfo.txt` (blob SHA `a4a0a507f4f5c273006143832a92ee942dcaed91`) supplies the EmblemInfo `fdHiddenRank` values. The UTF-16LE ItemEX resource `script/clientiteminfo/tblavataritemdescex.txt` (blob SHA `fc51cef7123a7fdd398a7faf2b7c05a3e6ae8b92`) uses `fdNum` as its first field.

A crosswalk of the resource keys found 305 ItemEX rows whose `fdNum` matched an EmblemInfo `fdHiddenRank` key among 1,419 distinct EmblemInfo keys. This is resource-key intersection evidence, not proof that all 305 entries pass the Client predicate or are user-owned.

Concrete first record:

- EmblemInfo row 1: `fdHiddenRank=7538`, `fdItemNum=7526`.
- ItemEX row 7538: `7538,10877,10727,false,0,1`.
- Thus the exact key match is `fdHiddenRank 7538 → ItemEX fdNum 7538`.
- The earlier report crosswalk identifies ItemDesc 10877 as `fdType=4` and ItemDesc 10727 as `fdType=3`. The ItemEX row references those as VirtualItemDesc and SupplyItemDesc respectively.

The existing disassembly trace establishes that Type155's enumerator reads EmblemInfo record +0x3C (`fdHiddenRank`), searches the `CClientItemList +0x20` tree by that key, reads the linked value at tree-node +0x28, and for runtime record type 3 follows a non-null +0xB0 pointer as a condition object.

The +0xB0 attachment itself is now proven: `0x140CC02E0` parses `tblAvatarItemDescEx.txt`, resolves two ItemDesc keys in the same CClientItemList+0x20 tree, and attaches the second descriptor pointer at the first descriptor+0xB0. The exact field-to-key mapping (including whether the second key is always `SupplyItemDesc`) remains to be fully decoded.

## 3. Condition field crosswalk — evidence classification

The predicate trace previously established that a child condition record is read as:

- WORD at child +0: passed as the condition-type argument.
- DWORD at child +0x1C: passed as the condition-key/value argument.

The newly found Client resource schemas expose the corresponding conceptual pair `fdConditionType` and `fdConditionValue`. Their exact names and widths make them a strong candidate crosswalk for the predicate's type/key pair.

Classification:

- **CONFIRMED:** the three named Client resources exist at the listed Research-repository blob SHAs; required-condition IDs 1–11 all use condition type 1; the description resource has matching type/value entries; the 33 collective-attribute rows reference required-condition IDs 1–11.
- **CONFIRMED:** EmblemInfo `fdHiddenRank` keys intersect ItemEX `fdNum`; row 7538 is an exact verified example.
- **STRONGLY SUPPORTED, not yet proven:** predicate child WORD/DWORD fields correspond to `fdConditionType` / `fdConditionValue`.
- **UNKNOWN:** whether the +0xB0 condition object is populated from `EssenCollectiveRequiredCondition`, `EssenCollectiveAttr`, another ItemEX-linked resource, or a separate runtime structure.
- **CONFIRMED:** Type155 `getAchievedPoint` counts EmblemInfo rows whose `fdHiddenRank` key resolves to a Type-3 descriptor and whose linked predicate succeeds.
- **CONFIRMED:** the per-character Avatar Item leaf checks ItemDescNum and `NetItemInfo.m_count` (+0x1A); this is the inventory input to the predicate, not a mission progress counter.
- **UNKNOWN:** exact nested Type-3 child-condition field semantics and whether any `CCollectiveAttrBuilder` tree contributes to the child predicate.
- **UNKNOWN:** semantic owner and field meaning of the predicate's +0xE78 / +0xE88 fallback trees.

Do not convert the 305-key intersection into a progress count. Do not implement Type155 as an owned-emblem count based on these resources alone.

## 4. Next decisive reverse-engineering batch

1. Re-open the exact R188607 Client binary and trace all writes/constructors that populate the ItemEX linked object at tree-node +0x28, especially the +0x20 record-type field and +0xB0 condition pointer.
2. Trace the resource loaders for `EssenCollectiveRequiredCondition`, `EssenCollectiveAttr`, and `ScriptCollectiveAttrConditionDesc`; establish whether their records are attached to the ItemEX object or a separate manager.
3. Identify the source of each child condition's WORD type and DWORD key at +0x1C; verify whether these are the resource's `fdConditionType` and `fdConditionValue`.
4. Trace the +0xE78 and +0xE88 maps to their population routines and determine whether they represent inventory, equipped items, account attributes, or another cache.
5. Only after the data owner is established, inspect the actual Emblem SQL definitions/schema and trace the Server's successful acquisition write path to decide whether a durable progress read model is possible.

## 5. Verification boundary

- Research resource retrieval: completed from GitHub `main`; blob SHAs recorded above.
- Resource key crosswalk: static data analysis only.
- Client binary constructor/data-flow proof: not completed in this increment.
- Server implementation / SQL / DB: unchanged.
- Build, runtime and live-client verification: not performed.


## 6. Namespace disambiguation: ConditionType 155 vs EmblemNum 155

A separate Emblem mission resource was cross-checked to prevent a numeric collision from being treated as a Type155 linkage:

- Research resource `script/mission/essenemblemmissioninfo.txt` (blob SHA `c4c8143192a587845e238896a1708f449f85f877`) has columns `fdMissionNum,fdType,fdEmblemNum,fdRequiredPoint`. Its row `4973,0,155,0` maps Emblem mission 4973 to Emblem identifier 155. The resource contains no row for Helper mission 23769.
- In `script/mission/tblembleminfo.txt` (blob SHA `a4a0a507f4f5c273006143832a92ee942dcaed91`), Emblem `fdNum=155` is the title `รักผู้ส่งสาร`; the corrected header/data alignment gives `fdHiddenRank=41013` and `fdItemNum=41014`.
- UTF-16LE ItemEX resource `script/clientiteminfo/tblavataritemdescex.txt` (blob SHA `fc51cef7123a7fdd398a7faf2b7c05a3e6ae8b92`) contains `fdNum=41013` row `41013,76183,76177,false,0,100` and `fdNum=41014` row `41014,76185,76184,false,0,1`. This verifies the Emblem 155 metadata-to-ItemEX key join for this one Emblem record.
- The Helper mission resource independently identifies mission 23769 / group 13360 / condition 62333 / `Type=155` as the “Acquire %d titles” condition. The integer 155 in `EssenEmblemMissionInfo.fdEmblemNum` is an Emblem identifier, while 155 in `EssenMissionConditionGroup.Type` is a condition-type code. Their equal numeric value is not a dataflow edge.

**Conclusion:** the Emblem 155 row provides a concrete `fdHiddenRank` → ItemDescEx key join, but this alone does not prove that this specific row passes the Type-3 predicate and contributes to Helper mission 23769's Type155 count. Keep Emblem mission identifier 155 and Helper condition Type155 separate. No durable Server persistence semantics are inferred from this individual row.


## 7. 2026-12-18 Client parser ownership correction

The exact Client resource argument-to-parser mapping and destination owners are verified from the R188607 binary. Type155's direct Emblem-count evaluator is now proven in `R188607_Type155_StateContext_ConditionType_Trace.md` Section 42; this resource report remains focused on whether the separate Collective builder feeds the Type-3 child predicate.

| Resource | Actual parser | Destination owner |
|---|---:|---|
| `ScriptCollectiveAttrConditionDesc.txt` | `0x140CCE960` | resource-registry `+0x90` nested keyed description structure (`0x142B667E0`) |
| `EssenCollectiveAttr.txt` | `0x140CCF1F0` | `CCollectiveAttrBuilder+0x20` tree in separate global composite |
| `EssenCollectiveRequiredCondition.txt` | `0x140CCFF80` | `CCollectiveAttrBuilder+0x38` tree in separate global composite |

The previous crosswalk's resource-schema and EmblemInfo/ItemEX key-intersection facts remain unchanged. However, the earlier statement that it was unknown whether the Collective resources were parsed into a separate manager can now be narrowed: two resources populate the separate Collective builder; the description resource targets resource-registry +0x90 (`0x142B667E0`), not CClientItemList. None of these parser destinations is CClientItemList +0x20.

**Still unknown:** whether the ItemDescEx +0xB0 linked descriptor references any Collective builder/checker map; whether Type155's Type-3 predicate consumes the Collective builder's condition checker; and the durable Server-side source for reproducing the Emblem-count result. The 305-key intersection is a candidate key set, not itself the progress count; only rows passing the Type-3 predicate contribute.


## 8. 2026-12-18 Type-3 runtime tree owner separation

Do not conflate the ItemDescEx resource tree with the runtime Type-3 tree:

- ItemDescEx path `tblAvatarItemDescEx.txt` is passed to parser `0x140CC1520`, which receives the resource-registry object `0x142B66750` and builds its `+0x20` map at `0x142B66770`.
- Runtime Type-3 lookup in `0x1411E8600` reads the separate CClientItemList `+0x20` tree at `0x14298A300`, using input `+0x1C` as the lookup key and descriptor `+0x28` / type `+0x20 == 3` / condition pointer `+0xB0`.

Historical note from the earlier pass: at that point the CClientItemList writer was unresolved. The later receiver-identity correction in this report proves `0x140CC1520` writes CClientItemList+0x20 and `0x140CC02E0` attaches the ItemDescEx second-descriptor pointer at +0xB0. The separate resource-registry owner remains distinct.


## 2026-12-18 — Superseding correction: ItemDesc and ItemDescEx receiver mapping

The previous Section 8 attribution of `tblAvatarItemDescEx.txt` to parser `0x140CC1520` and TLS resource-registry receiver `0x142B66750` is incorrect. The caller at `0x1419086D2` passes CClientItemList singleton `0x14298A2E0` to dispatcher `0x140CE5200`:

- `tblAvatarItemDesc.txt` (dispatcher arg1) -> `0x140CC1520` -> inserts descriptor nodes into CClientItemList `+0x20` via `0x14002A880`.
- `tblAvatarItemDescEx.txt` (dispatcher arg5) -> `0x140CC02E0` -> searches the same CClientItemList `+0x20` tree twice and attaches the second descriptor pointer at the first descriptor's `+0xB0`.

This proves the writer and ItemDescEx link; it is not a copy/alias from the TLS resource-registry tree. The TypeDescriptor/RTTI for vftable `0x141E80C70` confirms the receiver class as `CClientItemList`.

The Collective mapping is refined as follows:
- `ScriptCollectiveAttrConditionDesc.txt` -> `0x140CCE960` -> CClientItemList `+0x90` (receiver-relative; not TLS resource-registry `+0x90`).
- `EssenCollectiveAttr.txt` -> `0x140CCF1F0` -> separate CCollectiveAttrBuilder composite via `0x1419708C0`.
- `EssenCollectiveRequiredCondition.txt` -> `0x140CCFF80` -> separate CCollectiveAttrBuilder composite via `0x1419708C0`.

The TLS resource-registry at `0x142B66750` remains a separate object but is not the receiver of the `0x140CE5200` call at `0x1419086D2`. The ItemDescEx +0xB0 link is part of the proven Type155 Type-3 evaluator path; whether its child references the separate Collective builder/checker remains open. The per-character Avatar Item cache is the inventory leaf, not a mission State Map.

## 9. Correction: EmblemInfo fdItemNum and Base ItemDesc first lookup

The earlier §2 label of the Emblem resource key as `fdHiddenRank` is withdrawn. The exact R188607 Emblem loader token-to-record crosswalk establishes that Emblem record +0x3C is `fdItemNum`; the resource `fdHiddenRank` flag is a separate boolean stored at +0x38.

Emblem 155 in `script/mission/tblEmblemInfo.txt` has `fdHiddenRank=true`, `fdItemNum=41013`, and `fdFarmItemNum=41014`. The Type155 enumerator reads +0x3C, so its initial key is `fdItemNum=41013`, not the hidden-rank flag and not the reward/farm item 41014. The live SQL mirror row likewise has `fdHiddenRank=1` (boolean) and `fdItemNum=41013`.

The enumerator's first lookup is not an ItemDescEx tree lookup: 0x14104B1A6 searches CClientItemList/Base ItemDesc manager tree root 0x14298A300. The matched parent descriptor's type at +0x20 controls the next step: Type 3 follows a non-null +0xB0 relation, while non-Type-3 descriptors are passed directly to recursive predicate 0x140CB7B10. ItemDescEx rows build those +0xB0 / Type-4 +0xD0 relations using fdVirtualItemDescNum; fdSupplyItemDescNum is separate scalar data.

This supersedes §2's description of the lookup as `fdHiddenRank -> ItemEX fdNum` and the old assumption that the enumerator initially searched an ItemDescEx-owned tree. The numeric bridge 41013 remains correct; only the source field name and first-tree identity are corrected.

Evidence: Research `tblEmblemInfo.txt` blob `a4a0a507f4f5c273006143832a92ee942dcaed91`; loader token-to-record crosswalk report §10; Type155 enumerator 0x14104B1A2–0x14104B210; Base ItemDesc manager accessor 0x140031CD0; uploaded Client SHA-256 `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`. Static analysis only; no active DB query, code change, build or live Client test.
