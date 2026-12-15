# R188607 Helper Type155 — Recursive Condition Predicate and Resource Crosswalk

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

The 1,420-row resource contains mostly boolean-looking `fdHiddenRank` values (`true` / `false`). One row has an unquoted comma in its name and is not safe to classify with a naive comma split. This field distribution is metadata evidence only; it does not establish per-user ownership.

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


## 7. Follow-up: fdHiddenRank key resolves through ItemEX loader

A further resource/loader cross-check explains why the boolean-looking `fdHiddenRank` value can resolve in the shared `CClientItemList` tree:

- ItemEX loader function `0x140CC3430` formats its resource error/context label as `ItemEX - %s` (RDATA string at `0x141E81000`) and uses the same `CClientItemList +0x20` tree for its keyed lookup/insertion path.
- Research resource `script/clientiteminfo/tblavataritemdescex.txt` (blob SHA `fc51cef7123a7fdd398a7faf2b7c05a3e6ae8b92`) begins with columns `fdNum,fdVirtualItemDescNum,fdSupplyItemDescNum,fdHasExpireTime,fdExpireMinute,fdCount`. Its first row is `1,248,239,true,1440,0`.
- The base `tblavataritemdesc.txt` begins at ItemNum 2 (blob SHA `cf0cca0a8ff569c4d12c6db1e54141f198caa9d3`), while ItemEX supplies key 1. This is consistent with Type155's `fdHiddenRank=1` lookup resolving an ItemEX record rather than an ordinary base ItemDesc row.
- ItemEX row 1 references VirtualItemDescNum 248 and SupplyItemDescNum 239, has expiration enabled for 1,440 minutes, and fdCount 0. This is a concrete resource linkage, but it does not by itself establish that the recursive predicate means “owned”; the exact meaning of the ItemEX record's +0xB0 condition object and the account-state inputs still require proof.
- No ItemEX row 0 was observed in the initial resource sequence (the first data row is fdNum 1). Do not yet conclude how false/zero `fdHiddenRank` entries are handled without tracing the full map population and lookup failure path.

This narrows the next task: inspect ItemEX row 1's resolved virtual/supply item descriptors and the +0xB0 object construction, then determine whether the predicate checks ownership, eligibility, or another hidden-rank gate.
