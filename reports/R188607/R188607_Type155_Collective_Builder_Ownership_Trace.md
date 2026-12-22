# R188607 Type155 — Collective Builder Ownership Trace

Date: 2026-12-18
Target binary: `trgame_unpacked(1).exe`
SHA-256: `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`
Method: static PE64 disassembly, xrefs, pdata function-boundary checks, RTTI/COL/vftable crosswalk. No live-client runtime validation was performed.

## Finding

The three Collective-related resources are not loaded into the global `CClientItemList+0x20` tree at `0x14298A300`. `ScriptCollectiveAttrConditionDesc.txt` targets the separate TLS-guarded resource-registry object at `0x142B66750`, member `+0x90`; `EssenCollectiveAttr.txt` and `EssenCollectiveRequiredCondition.txt` populate the distinct `CCollectiveAttrBuilder` subobject's `+0x20` and `+0x38` trees in another global composite.

This is an ownership distinction, not proof that Type155 does or does not consume those structures. The ItemEX descriptor's `+0xB0` attachment to the builder remains unproven.

## Resource dispatch chain

The master loader `0x140CE5200` calls the following parser functions with the corresponding path arguments:

| Resource | Loader | Evidence |
|---|---:|---|
| `script\\ClientItemInfo\\ScriptCollectiveAttrConditionDesc.txt` | `0x140CCE960` | Master loader arg 21: `0x140CE5354`; path string VA `0x141D873B0`; caller stack setup `0x141908067` |
| `script\\ClientItemInfo\\EssenCollectiveAttr.txt` | `0x140CCF1F0` | Master loader arg 22: `0x140CE536B`; path string VA `0x141D875E0`; caller stack setup `0x141908035` |
| `script\\ClientItemInfo\\EssenCollectiveRequiredCondition.txt` | `0x140CCFF80` | Master loader arg 23: `0x140CE537F`; path string VA `0x141D87610`; caller stack setup `0x141908003` |

## Exact receiver and destination structures

### 1. ScriptCollectiveAttrConditionDesc

The master dispatcher `0x140CE5200` receives the TLS-guarded resource-registry object at `0x142B66750` from accessor `0x1419D2E20`; it passes that same receiver to `0x140CCE960`. At parser entry the receiver is preserved in `r15`. The parser forms `r14 = r15 + 0x90` (`0x140CCEEF0`) and performs an ordered-tree lookup against that header. On a missing outer key it allocates a `0x38` node, stores the integer key at node `+0x20`, and initializes a nested tree object referenced from node `+0x28`. The parser then calls `0x1400A2AB0` to obtain/create a nested keyed value and copies the parsed string into that value. The call to `0x14002A880` at `0x140CCEFD4` is the actual generic red-black-tree insertion/rebalance helper: RCX is the resource-registry `+0x90` tree header, RDX supplies the search result (parent and insertion side), and R8 is the new `0x38`-byte outer node. The helper links the node, updates the tree header/count, and performs the red/black balancing steps. `0x1400A2AB0` uses the same insertion helper for the nested key-to-string tree.

The proven destination is the parser's nested keyed structure rooted from **resource-registry object `0x142B66750 + 0x90` (`0x142B667E0`)**, not the `CClientItemList+0x20` ItemEX registry. Its two-key-plus-string shape is consistent with the resource schema `fdConditionType,fdConditionValue,fdDesc`, but exact field-to-offset semantics remain strongly supported rather than independently proven. This parser does not directly establish a Type155 predicate-child array.

### 2. EssenCollectiveAttr

At `0x140CCFBF9`, the parser calls `0x1419708C0`, which returns the separate global composite base `0x142B665B0`. It forms the `CCollectiveAttrBuilder` subobject at base `+0x98 = 0x142B66648`, then targets its member tree at subobject `+0x20 = 0x142B66668` (`0x140CCFC05`–`0x140CCFC30`). The parser recursively clears the existing destination tree with `0x140280320`, then deep-clones its parser-local tree into the builder tree through `0x1407D5050`. The clone routine allocates `0x40`-byte nodes, copies the DWORD key at node `+0x20`, and copies a three-qword vector payload spanning `+0x28..+0x38`. This is a tree replacement/copy path, not direct row-by-row insertion into the destination. It does not use `0x14298A300`.

### 3. EssenCollectiveRequiredCondition

At `0x140CD08B8`, the parser calls the same accessor `0x1419708C0`, forms the same builder subobject at `0x142B66648`, then targets its member tree at subobject `+0x38 = 0x142B66680` (`0x140CD08C4`–`0x140CD08EF`). The parser recursively clears the existing destination with `0x140171080`, then deep-clones its parser-local tree through `0x141975630`; that clone copies the DWORD key at node `+0x20` and the payload object beginning at `+0x28`. This is likewise distinct from `CClientItemList+0x20`.

## Collective builder class and condition checker

RTTI TypeDescriptors and COL/vftable entries identify:
- `CCollectiveAttrBuilder`
- `CPropertyCollectiveAttrTable`
- `CPropertyCollectiveRequiredConditionTable`
- `CCollectiveAttrConditionCheck`
- `IntCollectiveRequiredConditionCheck`

The builder subobject's vftable address point is `0x14252F9A8`; constructor `0x141974A80` initializes its member trees at `+0x20` and `+0x38`. Method `0x141974B30` reads both trees to build/aggregate an attribute result. A runtime caller at `0x1419733A0` passes a receiver at `rbx+0x98` to this method; the caller path is separate from the static resource-map population path.

A separate parser path at `0x140CC91C0` obtains the global composite through `0x1419708C0` and stores a `CCollectiveAttrConditionCheck` object at composite `+0xA0` (the builder subobject's `+0x08`). It creates the object with vtable `0x142530AE8` and callback `0x140CBDA90` (`0x140CCA026`–`0x140CCA040`). The callback at `0x140CBDA90` returns true only when its integer argument equals `1`.

The virtual evaluator `0x1419837F0` iterates packed 64-bit entries from a supplied vector and invokes the callback stored at checker object `+0x08`. This proves a generic condition-checking mechanism exists in the Collective builder path. It does **not** prove that Helper condition Type155 uses this checker or callback.

## Ownership separation

| Structure | Address / owner | Proven use |
|---|---|---|
| Global CClientItemList object | `0x14298A2E0` | Client item-list singleton |
| CClientItemList `+0x20` root | `0x14298A300` | Type-3 ItemDesc registry; writer is `0x140CC1520`, with ItemDescEx +0xB0 attachment by `0x140CC02E0` |
| TLS-guarded resource-registry object | `0x142B66750` | Returned by `0x1419D2E20`; passed as RCX to `0x140CE5200` |
| Resource-registry `+0x90` tree | `0x142B667E0` | ScriptCollectiveAttrConditionDesc nested keyed description structure |
| Global Collective composite | `0x142B665B0` | Returned by `0x1419708C0` |
| CCollectiveAttrBuilder subobject | `0x142B66648` | Composite `+0x98`; distinct object |
| Builder tree `+0x20` | `0x142B66668` | EssenCollectiveAttr data |
| Builder tree `+0x38` | `0x142B66680` | EssenCollectiveRequiredCondition data |
| Builder condition checker `+0x08` | `0x142B66650` | CCollectiveAttrConditionCheck pointer |

The addresses and receiver arithmetic are distinct. `0x140CE5200` receives the resource-registry object returned by `0x1419D2E20`, not the CClientItemList singleton. Do not treat a matching resource key, shared concept/name, or helper condition ID as proof that a Collective record is attached to an ItemEX node in `CClientItemList+0x20`.

## Next proof obligations

1. The `CClientItemList+0x20` writer and ItemDescEx `+0xB0` attachment are now proven (`0x140CC1520` / `0x140CC02E0`). Continue mapping the two-key ItemDescEx relation to exact `SupplyItemDesc`/descriptor fields.
2. Type155 `getAchievedPoint` case 155 at `0x1417321CA` is proven to count Emblem metadata records whose linked Type-3 predicate succeeds. Verify the exact EmblemInfo `fdHiddenRank` → ItemDesc lookup and nested Type-3 child semantics.
3. Resolve predicate fallback trees `+0xE78/+0xE88`; the Avatar Item record DWORD +0x1A is confirmed `NetItemInfo.m_count`, not mission progress.
4. Determine whether the separate Collective builder/checker structures contribute to the Type-3 child predicate; do not infer from shared condition labels.
5. Establish the Server-side authoritative mirror of EmblemInfo, ItemDescEx and per-character inventory before implementing Type155.

## Explicit non-conclusions

- Emblem identifier 155 is not established as Helper condition Type155.
- The Collective builder/checker is not yet proven to be the Type155 predicate implementation.
- The Collective resource records are not proven to attach to the ItemEX node's `+0xB0`.
- No C#, SQL, opcode, or production behavior changes are justified by this report.


## 2026-12-18 — Receiver identity correction and Type-3 registry writer found

The earlier statement that `0x140CE5200` receives TLS resource-registry `0x142B66750` from `0x1419D2E20` is superseded. At its sole direct caller `0x1419086D2`, RCX is the return from `0x140031CD0`, i.e. CClientItemList singleton `0x14298A2E0`. The constructor installs vftable `0x141E80C70`; RTTI identifies `.?AVCClientItemList@@`.

The unresolved CClientItemList +0x20 writer is now proven:
- `0x140CC1520` receives `tblAvatarItemDesc.txt`; it sets R13=RCX, takes `R13+0x20` at `0x140CC2C85`, builds node key/value at node +0x20/+0x28, and calls RB insertion helper `0x14002A880` at `0x140CC2D64` with RCX=the +0x20 tree header.
- Descriptor +0x1C is Item ID; descriptor +0x20 is the row's type. Type 3 skips the secondary +0x30 path.
- `0x140CC02E0` receives `tblAvatarItemDescEx.txt`, searches the same +0x20 tree for two keys, then stores the second descriptor pointer into the first descriptor's +0xB0 if that field is null.

The Collective ownership split is refined: `ScriptCollectiveAttrConditionDesc.txt` parser `0x140CCE960` uses CClientItemList+0x90; `EssenCollectiveAttr.txt` and `EssenCollectiveRequiredCondition.txt` parsers `0x140CCF1F0` and `0x140CCFF80` still use the separate CCollectiveAttrBuilder composite via `0x1419708C0`. Keep the two Collective builder trees separate from CClientItemList+0x20 until a consumer path proves a link.

Next: decode the ItemDescEx two-key relation and nested Type-3 child semantics used by the proven Type155 Emblem-count evaluator. The Client evaluator is established; Server-side authoritative data/procedure remains unproven. Static disassembly only.
