# R188607 Type155 — Recursive Predicate and Resource-Map Trace

Date: 2026-12-18  
Target client: R188607  
Repository work branch: `work/r187237-room-inner-opcode-compat`  
Scope: static reverse-engineering only; no server production code changes.

## 1. Exact artifacts inspected

- User-supplied `trgame_unpacked(1).exe`
  - SHA-256: `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`
  - Size: 49 MiB.
- Research repository resource `script/clientiteminfo/tblavataritemdescex.txt`
  - Git blob SHA: `fc51cef7123a7fdd398a7faf2b7c05a3e6ae8b92`
  - UTF-16LE text.
- Research repository resource `script/mission/tblembleminfo.txt`
  - Git blob SHA: `a4a0a507f4f5c273006143832a92ee942dcaed91`
  - UTF-8 text.
- Research repository resource `script/clientiteminfo/tblavataritemdesc.txt`
  - Git blob SHA: `cf0cca0a8ff569c4d12c6db1e54141f198caa9d3`
  - UTF-16LE text; target descriptor rows have not yet been recovered.

## 2. Resource-level crosswalk (not a completion count)

The ItemDescEx header is:

`fdNum,fdVirtualItemDescNum,fdSupplyItemDescNum,fdHasExpireTime,fdExpireMinute,fdCount`

Counts from the complete ItemDescEx and EmblemInfo resources:
- ItemDescEx rows: **76,539**.
- EmblemInfo rows: **1,420**.
- Distinct numeric `fdHiddenRank` keys: **1,419**.
- Distinct `fdHiddenRank` values also present as ItemDescEx `fdNum`: **305**.
- Example matching ItemDescEx row: `7538,10877,10727,false,0,1`.

The 305 intersections prove a resource-key relationship only. They do **not** prove that 305 Emblems pass Type155, nor do they prove which ItemDescEx columns are consumed as the two descriptor-tree lookup keys. Do not turn this intersection into achievedPoint or an implementation rule.

## 3. ItemDescEx loader structure

Static disassembly of the Client ItemDescEx loader around `0x140CC02E0` shows:
1. It parses row text into numeric lookup values and performs two lookups in the ItemDesc registry tree.
2. The first resolved descriptor is tested for `fdType == 4`. That path traverses its child vector fields at `+0xD0/+0xD8`.
3. The non-Type-4 path resolves a second descriptor and attaches its pointer to the first descriptor at `+0xB0`; the linked object's child vector fields are then consulted/copied by later predicate logic.

This is the structural origin of the `+0xB0` relationship consumed by the Type155 predicate. The exact correspondence between the parsed numeric values and the named CSV columns (`fdNum`, `fdVirtualItemDescNum`, `fdSupplyItemDescNum`) remains unproven from the current disassembly slice. The exact target descriptor rows in `tblAvatarItemDesc.txt` also remain outstanding. Do not label 7538 -> 10877 or 10727 as the proven link until both are established.

## 4. Type155 recursive predicate branch map

Existing Type155 enumerator evidence remains:
- Evaluator: `0x14172DC30`; Type155 dispatch: `0x1417321CA`.
- It enumerates Emblem metadata, reads `fdHiddenRank` at metadata `+0x3C`, resolves the ItemDesc registry entry, requires Type 3 and a non-null linked descriptor at `+0xB0`, then calls `0x140CB7B10`.
- The resulting achievedPoint is the number of Emblem metadata rows whose predicate returns true, not the number of matching ItemDescEx keys.

Newly rechecked predicate details:
- `0x140CB7B10` is recursive. Type 4 uses the child vector at `+0xD0/+0xD8`; non-Type-4 conditions can inspect `+0x138`, `+0xB0/+0xB8`, and the normal Avatar Item path.
- Special gates include descriptor `+0x4C`, WORD `+0x02`, and child `+0x56`. These are branch selectors/limits, not generic ownership flags; their complete semantics are still being traced.
- The ordinary leaf path obtains the Avatar Item state manager through `0x1412887B0`, then uses `0x1412889F0` -> `0x141288B00`.
- `0x141288B00` resolves the descriptor in the ItemDesc registry, computes a character-indexed record, checks the per-character Avatar Item tree at record `+0x28`, and uses the ItemInfo count at `+0x1A`. For a Type-3 descriptor it follows the linked descriptor at `+0xB0`. Descriptor bytes `+0x55/+0x56` affect the count/result handling.
- If the normal cache path is unavailable and manager byte `+0xE70` is clear, `0x141288B00` tests two fallback sets at manager `+0xE78` and `+0xE88`, via `0x141288A80` and `0x141288AC0`. Both helpers are ordered-tree membership tests using the key stored at tree node `+0x1C`.

## 5. Fallback map ownership and initialization

The singleton accessor `0x1412887B0` uses TLS index `0x2C` and returns the singleton rooted at `0x142B43090`. Its constructor is `0x141288440`.

Constructor evidence:
- It initializes ordered-tree headers at absolute addresses `0x142B43F08`, `0x142B43F18`, and `0x142B43F28`.
- Relative to singleton base `0x142B43090`, these are offsets `+0xE78`, `+0xE88`, and `+0xE98`.
- The Type155 leaf helpers explicitly query only `+0xE78` and `+0xE88`; `+0xE98` is initialized but is not part of those two helper calls.

This proves the fallback sets belong to the Client's shared Avatar Item/state manager singleton, not to the Emblem DB tables and not to `CCollectiveAttrBuilder`. Their population writers are now identified: `0x1415D04C0` replaces `+0xE78` from a source tree; `0x1415D0530` rebuilds `+0xE88` from a DWORD vector; and `0x1415D06D0` removes keys from `+0xE88`. Correction (2026-12-18; see §19): the `+0xE88` erase method references `CKeepItemList::deleteMembershipItem` strings, not FAVOR_SLOT strings. The `+0xE88` state is a KeepItemList membership-item set; MyRoom Favor Slot methods are a separate path. Exact payload meaning and upstream packet/callback ownership remain unresolved; see §10.

## 6. Separate global and auxiliary condition maps

- Global ordered set at `0x142B43F40`: accessor/initializer `0x14128B280`; generic vector-to-tree population routine `0x14128B320`; membership routine `0x14128B630`. The population routine is reached from loader callback `0x1415D0EC0` and inserts DWORD keys from its supplied vector. The exact resource-name-to-callback association still needs a direct cross-reference before treating the EndGameBonus label as fully proven.
- Auxiliary bundle rooted at `0x142B43F60`: initializer `0x14128B8D0` creates separate tree headers at `0x142B43F60`, `0x142B43F78`, `0x142B43F90`, and `0x142B43FA0`.
- In `0x140CB7B10`, a descriptor with non-null `+0x138` enters this auxiliary branch. The special descriptor field `+0x04 == 0x438` selects a lookup in the bundle's `+0x30` tree; the alternate branch tests the primary tree at bundle base. This is a distinct map family from the singleton fallback trees at `+0xE78/+0xE88`.

No map should be renamed Collective/EndGameBonus or merged with another map solely from address proximity. Continue tracing each loader and consumer independently.

## 7. Server-side implications and blockers

Already established server facts remain in `R188607_Type155_Server_Mission_Emblem_Crosswalk.md`:
- Server kind 15 has an authoritative Type154 override; Type155 still accepts client-supplied achievedPoint.
- Avatar Item ACK populates the per-character cache, but that alone does not provide all special fallback maps or recursive condition semantics.
- Emblem acquisition, Emblem rank points, Emblem catalog/user-info and Type155 progress are separate paths.

Before implementation, resolve:
1. Exact ItemDescEx parsed-token -> CSV-column mapping.
2. Target ItemDesc rows and types for the 305 intersections, especially Type155 candidates.
3. Writers/loaders and semantic meaning of singleton fallback maps `+0xE78/+0xE88`.
4. Exact source-resource binding for the global `0x142B43F40` set.
5. Each auxiliary bundle tree's population source and consumer coverage.
6. Main `tr_game_db_utf8mb4.sql` payload; the supplied attachment remains only an LFS pointer in the archived evidence.

## 8. Evidence grade

| Evidence | Status |
|---|---|
| Client executable hash and static disassembly | Inspected |
| ItemDescEx / EmblemInfo resource schema and key intersection | Inspected |
| ItemDescEx target descriptor column mapping | Not proven |
| Fallback map owner/initialization | Static ownership/initialization proven |
| Fallback map population and semantics | Not proven |
| EndGameBonus resource-name binding | Not proven in this pass |
| Server implementation | Not changed |
| Build / unit test / DB runtime / live Client | Not run |

## 9. Next task

Continue P0 Type155 by tracing the authoritative Server data source and key semantics for the KeepItemList membership-item `+0xE88` set, and the separate `+0xE78` tree-copy writer. Then identify writers for the four auxiliary bundle trees. In parallel, resolve ItemDescEx's two parsed lookup columns against target descriptor rows. Keep all work static and evidence-led until the full predicate inputs can be reproduced server-side.


## 10. Newly identified fallback-map writers and MyRoom Favor Slot association

The fallback maps are not read-only placeholders; Client code has explicit update callbacks:

- `0x1415D04C0` obtains the singleton via `0x1412887B0`, sets destination to singleton `+0xE78`, and tail-calls `0x14012C060` with the supplied source tree. `0x14012C060` clears the destination tree and copies the source nodes. This proves a full map-replacement writer for `+0xE78`; the producer and key/value meaning of the source tree are not yet identified.
- `0x1415D0530` obtains a DWORD vector from its input using `0x1400D8AA0`, clears singleton `+0xE88` via `0x1400E9430`, then inserts the vector's DWORD values into the ordered tree. Tree keys are stored at node `+0x1C`.
- `0x1415D06D0` copies an incoming DWORD vector, searches each key in singleton `+0xE88`, and erases matching nodes via `0x14015B390`. Its logging references `CKeepItemList::deleteMembershipItem` strings (`Not Keep ItemNum`, `Remain Count`), confirming KeepItemList membership-item semantics.

RTTI identifies vtable `0x141F51F08` as `CTRNetEventHandler`; its relevant entries are `+0x338 -> 0x1415D04C0` (`+0xE78` replacement), `+0x350 -> 0x1415D0530` (`+0xE88` rebuild), and `+0x358 -> 0x1415D06D0` (`+0xE88` erase). The FAVOR_SLOT strings belong to separate MyRoom manager methods around `0x141299...` and the SET ACK callback path; they do not establish the owner of `+0xE88`. The GET/REMOVE membership-item packet source is documented in §19.

Type155's ordinary Type-3 predicate checks both `+0xE78` and `+0xE88` using the linked descriptor's key at `+0x1C`. Therefore special Type155 conditions can depend on the Client's KeepItemList membership-item state, in addition to the normal per-character Avatar Item cache. The Server equivalent must account for this path if the target descriptor uses it; the mere existence of the path does not mean every Type155 Emblem does.

This materially narrows the next task: trace the upstream source/callback and payload schema for the two methods, then crosswalk the MyRoom Favor Slot data path to the server's existing MyRoom slot procedures and packet handlers. No source-code or SQL behavior changes are authorized until that relationship is proven.


## 11. Server MyRoom slot wire/data crosswalk — candidate upstream source

The Server branch has a concrete MyRoom slot data path that is relevant to the Client callback association, but it is not yet proven to be the exact vector consumed by `0x1415D0530`:

- `AgentServer/AgentServer.Packet/MyRoomHandle.cs` (blob `92b716f042dfb41bed334b274f2d95ac39e82d19`) implements `Handle_GetUserSlotInfo`; it calls `MyRoomGetUserSlotInfo` and sends `Myroom_GetSlotInfoOK`.
- The same file implements `Handle_SetSlotItemSetting`; the wire row contains a Real Avatar half, optional Costume Avatar half, optional costume-mode byte, slot number, and slot name. It persists the Real half through `usp_myRoomSetSlotItemSetting` and the Costume half/mode in `UserMyRoomSlotSettingInfo` in the same transaction.
- Its `MyRoomGetUserSlotInfo` helper calls `usp_myRoomGetUserSlotInfo` and reads `fdSlotNum`, `fdSlotName`, Real Avatar fields, Costume Avatar fields, and `costumeMode`.
- `AgentServer/AgentServer.Packet.Send/Myroom_GetSlotInfoOK.cs` (blob `1a5365a87fadb6546e884aa5366ce2540e559c8b`) serializes a count followed by each slot number, slot name, 15 wear fields + 7 accessory fields + EF + dye padding for the Real half, the same fields for the Costume half, and costume mode.
- `AgentServer/AgentServer.Packet.Send/Myroom_SetSlotItemSettingOK.cs` (blob `0e8ec0ac1dff0e4e0afe042b8a47d51ece70018a`) serializes the same two Avatar halves and mode for a single slot.
- `AgentServer/AgentServer.Structuring.Opcode/eMyRoomProtocol.cs` (blob `cb35f5c06ee25b3986e522fdc2d734522963c9c8`) assigns GET_USERSLOT_INFO_REQ/ACK/FAILED to 69/70/71 and PAY_MYROOMSLOT_RESULT_ACK to 73.

This MyRoom slot response is a separate Client record/UI path, not the source of the `+0xE88` membership-item vector. The GET/SET ACK parsers process full slot records and do not project the DWORD vector passed to the `+0xE88` writer; §19 identifies the separate GET/REMOVE_MEMBERSHIPITEM_INFO packet path. Keep this crosswalk for MyRoom implementation work, but do not use it to infer Type155 membership-item keys.

Next, identify the Client's GET_USERSLOT_INFO_ACK / SET_SLOTITEM_SETTING_ACK parser and prove the exact values it places into `+0xE88`. Only then decide whether the Server Type155 predicate must query slot entitlement rows, avatar item values from saved presets, or both.


### 11.1 Additional Client-side slot-cache evidence

The R188607 executable's string table contains the central `CNetClientManager::_onRecvMyRoomProtocol` name and the MyRoom subprotocol names `GET_USERSLOT_INFO_ACK`, `SET_SLOTITEM_SETTING_ACK`, and `MYROOM_PAY_MYROOMSLOT_RESULT_ACK`, as well as the `CTRMyRoomFavorSlotInfoManager` method-name family.

A separate Client function at `0x1411558D0` indexes a per-slot array rooted at object `+0x1380`, using a `0x368`-byte stride and reading a field at per-entry `+0x358`. This is consistent with a cached MyRoom slot-record array, but it is not yet the ACK parser and does not prove the contents of the DWORD vector passed to `0x1415D0530`.

Superseded by §19: the `+0xE88` vector is populated through the GET_MEMBERSHIPITEM_INFO packet path, not by flattening MyRoom Real/Costume Avatar records. The exact semantic domain of the raw KeepItemNum keys (including whether they equal ItemDescEx `fdNum` / EmblemInfo `fdHiddenRank`) remains to be proven against authoritative Server/resource data.


## 12. R188607 Client MyRoom slot ACK parser — wire-to-record boundary (2026-12-18)

The exact Client executable was rematerialized from the user's Library and re-hashed before analysis:

- `trgame_unpacked(1).exe` SHA-256: `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4` (matches §§1 and 19).
- Static disassembly: GNU `objdump -d -Mintel`; no Client execution or runtime instrumentation.

### 12.1 MyRoom protocol dispatcher

- Dispatcher function: `0x14071B2C0`; it reads the 16-bit MyRoom subprotocol and dispatches through a relative jump table at RVA `0x71CB58`.
- The table resolves subprotocol 67 (`SET_SLOTITEM_SETTING_ACK`) to `0x14071C745`.
- It resolves subprotocol 70 (`GET_USERSLOT_INFO_ACK`) to `0x14071C829`.
- These values agree with the Server enum in `AgentServer/AgentServer.Structuring.Opcode/eMyRoomProtocol.cs` (blob `cb35f5c06ee25b3986e522fdc2d734522963c9c8`).

### 12.2 GET_USERSLOT_INFO_ACK (subprotocol 70)

The parser at `0x14071C829` establishes this record sequence:

1. Read a 32-bit slot-record count.
2. For each record, read a 32-bit slot number.
3. Decode the slot-name string through helper `0x1406BC330`.
4. Read a fixed `0x161`-byte payload.
5. Store the decoded record in a Client-side vector using a `0x190`-byte record stride.
6. Pass the completed vector to the event-handler virtual callback at vtable offset `+0x1900` (call through `[vtable+0x1900]`).

The fixed payload size is `0x161 = 2 * 0xB0 + 1`: two 0xB0-byte Avatar halves followed by one byte. This is structurally consistent with the Server's Real Avatar + Costume Avatar + costume-mode serializer. The Server serializer also writes the dye-padding bytes inside each 0xB0 half.

### 12.3 SET_SLOTITEM_SETTING_ACK (subprotocol 67)

The parser at `0x14071C745` reads a 32-bit slot number, decodes the slot name, reads the same `0x161)-byte dual-Avatar-plus-mode payload, and dispatches it through the event-handler virtual callback at vtable offset `+0x18F8`. This independently confirms that the SET ACK echoes the same dual-half slot representation.

### 12.4 What this proves — and what it does not

**CONFIRMED by static Client disassembly:**
- The Client's GET slot-info ACK is not a bare list of slot IDs. Each record carries slot number, slot name, Real Avatar half, Costume Avatar half, and costume-mode byte.
- The Client constructs a vector of these complete records and hands it to a distinct event-handler callback.
- The Server's `Myroom_GetSlotInfoOK` serializer writes the corresponding slot number/name, both Avatar halves, and mode. Server source blob SHA: `1a5365a87fadb6546e884aa5366ce2540e559c8b`.
- The Server `MyRoomHandle.Handle_GetUserSlotInfo` path calls `usp_myRoomGetUserSlotInfo`, reads `fdSlotNum`, `fdSlotName`, Real/Costume Avatar fields and `costumeMode`, then sends that serializer. Source blob SHA: `92b716f042dfb41bed334b274f2d95ac39e82d19`.

**STILL UNKNOWN:**
- The concrete function behind event-handler vtable offset `+0x1900), and whether it derives a DWORD vector from the Real/Costume Avatar fields.
- Whether that callback invokes `0x1415D0530` (the +0xE88 set rebuild writer), and exactly which field values become keys.
- Whether slot number, flattened Avatar Item IDs, or a filtered subset is used. Do not infer the key type from the payload shape alone.
- The source tree supplied to `0x1415D04C0) (+0xE78 replacement) remains unresolved.

### 12.5 Next step

Resolve the event-handler implementation for vtable slot `+0x1900` and trace its downstream calls/data transformations. Specifically prove or reject the chain:

`GET_USERSLOT_INFO_ACK parser -> event-handler +0x1900 -> DWORD-vector construction -> 0x1415D0530 -> singleton +0xE88`.

Then trace the +0xE78 source tree separately. Only after both Client keys and payload semantics are proven should the corresponding Server MyRoom preset rows be considered for Type155 parity.

No production code, SQL, opcode mapping, or runtime configuration was changed. No build, DB runtime, packet capture, or Live Client test was performed.


## 13. MyRoom SET ACK callback and slot-record merge helper (2026-12-18)

Follow-up static disassembly of the same R188607 executable establishes a concrete neighboring callback path:

- The Client SET_SLOTITEM_SETTING_ACK parser at `0x14071C745` calls the event object's vtable slot `+0x18F8` with arguments: slot number in EDX, the decoded `0x161)-byte dual-Avatar+mode payload in R8, and slot-name string in R9.
- Function `0x141298280` consumes exactly that signature (`this, slot number, payload, slot name`). Its logging references resolve to the string `CTRMyRoomFavorSlotInfoManager::onRecvMyRoomSetSlotItemSetting` at VA `0x141F020E8`. This is strong signature/name corroboration for the +0x18F8 implementation.
- It calls helper `0x141299C70` to locate the slot record by slot number in a vector whose records have `0x190)-byte stride. The helper at `0x141297AD0` iterates the vector, compares the first DWORD of each record against the requested slot number, and returns the matching record address.
- On a match, `0x141298280` copies the dual-Avatar payload into the matched record beginning at record offset `+0x28); on a miss, it creates a new record, copies the payload, and inserts the record in slot-number order. It also preserves/copies the slot-name string and logs the slot update result.

### Implications

This proves that the SET ACK callback is maintaining the Client-side MyRoom slot-record vector keyed by **slot number**. It does **not** prove that slot number is the key inserted into singleton `+0xE88`: the +0xE88 rebuild writer `0x1415D0530` accepts a separate DWORD vector and its producer is still unknown.

The GET_USERSLOT_INFO_ACK callback at vtable `+0x1900` remains unresolved. The SET callback's merge helper does not itself call `0x1415D0530` and therefore cannot be used as evidence for the +0xE88 vector contents. Continue resolving the +0x1900 implementation and trace all callers/registration paths for `0x1415D0530` and `0x1415D04C0`.

No production code, SQL, opcode mapping, or runtime configuration was changed. Static disassembly only; no build, DB runtime, packet capture, or Live Client test was performed.


## 14. +0xE88 DWORD-vector key insertion semantics (2026-12-18)

A further pass over the complete rebuild routine at `0x1415D0530` and its companion erase routine at `0x1415D06D0` narrows the remaining question:

- The rebuild routine computes the input vector length in DWORD units (`(end - begin) / 4`) and reads each element as an unmodified 32-bit value.
- For each value, it searches the ordered tree rooted at singleton `+0xE88` by comparing the DWORD against the tree node key at offset `+0x1C`.
- When absent, it allocates a node and writes the same DWORD into the node key fields at offsets `+0x1C` and `+0x20`, then inserts the node into the tree. No slot-number extraction, Avatar-field decoding, ItemDescNum translation, or other key conversion occurs inside this writer.
- The companion erase routine likewise reads each input DWORD and searches the `+0xE88` tree using that value.

### Narrow conclusion

The vector supplied to `0x1415D0530` already contains the final tree keys. This establishes the insertion semantics, but not the domain meaning of those keys. The vector producer is therefore the decisive unresolved point: trace its caller/callback and identify the exact source field(s) before assigning the keys to MyRoom slot numbers, Avatar Item IDs, or another identifier domain.

This is static disassembly of the user-supplied executable only. It does not establish a live packet flow or runtime population. No Server production code, SQL, opcode mapping, or runtime configuration was changed; no build, DB runtime, or Live Client test was performed.


## 15. GET_USERSLOT_INFO_ACK vector handoff is a record clone, not a key projection (2026-12-18)

A closer read of the GET ACK tail and helper `0x140767C50` establishes what happens immediately before the unresolved vtable callback:

- After parsing all records, the ACK handler loads the event object from `[CNetClientManager + 0x6618]` and reads its vtable entry at `+0x1900`.
- Before invoking that entry, it calls `0x140767C50(destination, parsedRecords)`.
- `0x140767C50` computes the source record count as byte length divided by `0x190`, allocates a destination buffer of `count * 0x190`, and copies each complete `0x190)-byte record using `0x14077C600`. It does not read/extract the slot number, either Avatar half, or costume-mode byte into a DWORD vector.
- The virtual callback is then invoked with `this = event object` and `rdx = pointer to the cloned full-record vector`.

### Consequence for the Type155 trace

The parser-to-callback path is now bounded more precisely:

`GET_USERSLOT_INFO_ACK parser -> parsed vector of 0x190-byte slot records -> full-record deep-copy helper 0x140767C50 -> event callback vtable +0x1900`.

There is no DWORD-key projection in the parser or clone helper. If the callback ultimately supplies the vector to `0x1415D0530`, that conversion must occur inside the callback or a downstream routine. The concrete +0x1900 implementation and exact producer of the +0xE88 DWORD vector remain unresolved. The separate +0xE78 tree source is also unresolved.

Static disassembly only; no production code, SQL, opcode mapping, runtime configuration, build, DB runtime, or Live Client test was changed/performed.


## 16. Resolve CTRNetEventHandler MyRoom ACK vtable targets (2026-12-18)

The vtable containing the previously identified ACK callbacks is now identified by RTTI, rather than inferred only from call signatures:

- Vtable address: `0x141F51F08`.
- Its MSVC Complete Object Locator points to TypeDescriptor name `.?AVCTRNetEventHandler@@` (class `CTRNetEventHandler`).
- Relevant vtable entries:
  - `+0x338 -> 0x1415D04C0`: replaces singleton tree `+0xE78` from a supplied tree.
  - `+0x350 -> 0x1415D0530`: rebuilds singleton set/tree `+0xE88` from a supplied DWORD vector.
  - `+0x358 -> 0x1415D06D0`: erases +0xE88 keys from a supplied DWORD vector.
  - `+0x18F8 -> 0x1416118A0`: SET_SLOTITEM_SETTING_ACK adapter.
  - `+0x1900 -> 0x141611AD0`: GET_USERSLOT_INFO_ACK adapter.
  - `+0x1908 -> 0x141611D20`: MYROOM_PAY_MYROOMSLOT_RESULT_ACK adapter.

### GET_USERSLOT_INFO_ACK callback body

Function `0x141611AD0` is the concrete target called by the parser's vtable `+0x1900` entry. It:

1. Receives the cloned vector of `0x190)-byte MyRoom slot records.
2. Iterates the records and calls `0x140EBE960` for each of the two Avatar halves at record offsets `+0x28` and `+0xD8`, enriching/refreshing their Avatar item data.
3. Deep-copies the complete record vector using `0x140767C50` and forwards it to `0x140FEA7A0` for the Favor Slot UI/state manager's record-vector replacement. That path copies full records (helper `0x14129A230`) and refreshes slot UI state (including `0x140FE9400`).

The neighboring SET ACK adapter `0x1416118A0` forwards slot number, dual-Avatar+mode payload and slot name to `0x141298280`, which merges the local record by slot number. The PAY result adapter `0x141611D20` forwards its result to `0x141299180`.

### What this resolves / does not resolve

**Confirmed:** the GET ACK callback implementation and the identity of the vtable class are now established. The MyRoom GET ACK path retains and forwards complete slot records; its parser/clone/callback path does not itself project a DWORD vector or directly call the +0xE88 rebuild writer `0x1415D0530`. The SET and PAY ACK adapters likewise have distinct slot-record/result handling paths.

**Still unresolved:** which caller supplies the DWORD vector to `CTRNetEventHandler::[vtable+0x350]` (`0x1415D0530`), what semantic domain those DWORDs represent, and which caller supplies the tree to `[vtable+0x338]` (`0x1415D04C0`). The fact that the same class owns both the MyRoom ACK callbacks and the +0xE78/+0xE88 writer methods does not prove the ACK record fields are the source of those trees. Do not equate the vector keys with slot numbers or Avatar ItemDescNums without a caller/dataflow proof.

Static disassembly only of executable SHA-256 `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`. No production code, SQL, opcode mapping, runtime configuration, build, DB runtime, packet capture, or Live Client test was changed/performed.


## 17. First upstream +0xE88 vector source: ZombieMode processor (2026-12-18)

A call-site search for the `CTRNetEventHandler` vtable +0x350 writer found a concrete vector source in the in-game ZombieMode processor:

- Constructor `0x14058B100` references the class label `CTRInGameModeProcessorImpl_ZombieMode` (data VA `0x141D3A460`) and initializes four adjacent `0x40`-byte bucket elements beginning at processor offset `+0x258` (array stride `0x40`, count 4).
- The element constructor `0x141A344A0` initializes a composite bucket: a vector at element offset `+0x00`, a linked-list sentinel at `+0x08`, and a second vector at `+0x18`. The matching destructor `0x141A344D0` destroys these members. The vector at offset `+0x00` is the one consumed by the +0xE88 writer as DWORD elements.
- Method `0x14058E470` refreshes the selected in-game object (including `0x14058E5D0`), checks the helper at `0x14058EAC0` (the `_checkRaceLength`-labelled path), and, when the state gate allows an update, loads the current thread context via `0x14002F710` and dispatches through handler vtable slot `+0x350`.
- The second argument is selected directly from the ZombieMode processor's bucket array:

  `processor_this + 0x258 + (DWORD[selectedObject + 0xBC] * 0x40)`

  The selected object's `+0xBC` value therefore chooses one of the four bucket vectors. Its enum/domain meaning is not yet established.
- This call-site slot matches the RTTI-identified `CTRNetEventHandler` vtable `0x141F51F08`, where `+0x350 -> 0x1415D0530`. That writer deep-copies the supplied DWORD vector via `0x1400D8AA0` and inserts each DWORD unchanged as a key in singleton `+0xE88`.

### Consequence and remaining boundary

This is the first identified upstream source for the vector consumed by the +0xE88 writer: a per-category vector owned by `CTRInGameModeProcessorImpl_ZombieMode`. It is a separate path from MyRoom GET_USERSLOT_INFO_ACK. The MyRoom ACK callback remains proven to process and forward full slot records, but does not itself build this DWORD vector or directly call `0x1415D0530`.

**Still unknown:** where/how the four ZombieMode bucket vectors are populated; what the selector at the source object's `+0xBC` means; and the semantic domain of the DWORD keys (do not label them as player IDs, slot numbers, Avatar ItemDescNums, or any other identifier without tracing their insertion into the bucket). The +0xE78 source tree and its actual caller also remain unresolved.

Static disassembly only of executable SHA-256 `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`. No production code, SQL, opcode mapping, runtime configuration, build, DB runtime, packet capture, or Live Client test was changed/performed.

## 18. Revalidate ZombieMode +0x350 dispatch: bucket is composite state, not yet a proven DWORD vector (2026-12-18)

A deeper constructor/helper pass exposes an unresolved type mismatch in the proposed Section 17 chain. Section 17's claim that the four ZombieMode bucket elements are DWORD vectors and that the observed virtual call is the confirmed +0xE88 writer must be treated as **unverified** until the dynamic target and argument layout are reconciled.

### Confirmed structure evidence

- ZombieMode constructor 0x14058B100 initializes four elements at this +0x258, each 0x40 bytes, through array initializer 0x141BCE594, passing element constructor 0x141A344A0 and destructor 0x141A344D0.
- Element constructor 0x141A344A0 calls 0x1403C7B80 and 0x141A35010. The first helper initializes a scalar at element +0x00 (initial value 1.0f), a linked-list sentinel at +0x08, a three-pointer container/hash-table header at +0x18, and metadata at +0x30/+0x38. The second helper reads the scalar and element +0x10/+0x38 to calculate/check a ratio. This is a composite state element, not evidence of a plain std::vector<DWORD> at element offset +0x00.
- In 0x14058E200, the selected element pointer is computed as processor_this + 0x258 + (selectedObject[+0xBC] * 0x40). The routine obtains a source object through the selected object's state chain and calls 0x1419E2670(source, selectedElement).
- 0x1419E2670 reads and clears four source members at +0x3F8, +0x400, +0x408, and +0x410, then invokes 0x141A34AE0 for each member. The latter helper hashes a string-like key and searches the destination element's container at +0x18, returning the mapped value through the supplied output/member pointer. This is a key-lookup/enrichment path; it does not establish construction of a DWORD vector.
- 0x14058E470 later performs an indirect call through the object loaded from the thread-context +0xA0 field, with the selected +0x258 + index*0x40 element pointer as the second argument.

### Required correction to Section 17

The callsite's virtual slot offset +0x350 alone does not prove that its dynamic target is CTRNetEventHandler vtable 0x141F51F08 / function 0x1415D0530. That target, if used, expects a DWORD-vector argument (it reads begin/end pointers and iterates 32-bit elements); the observed ZombieMode argument points to the composite 0x40-byte element described above. The dynamic vtable identity at this exact callsite and the exact argument contract therefore need to be resolved before connecting this call to singleton +0xE88.

Accordingly, Section 17's 'first upstream +0xE88 vector source' conclusion is downgraded: the ZombieMode path is a relevant four-way category/state lookup path, but is **not yet a proven source** of the +0xE88 DWORD vector. Do not use it to assign semantic meaning to +0xE88 keys or change Server behavior.

### Next trace

1. Resolve the runtime/static object identity returned by the thread-context lookup and loaded from context +0xA0 at 0x14058E470; prove its vtable pointer at this callsite rather than matching only slot offset.
2. Reconcile the 0x40-byte ZombieMode element layout with the second-argument contract of the actual dynamic target.
3. Continue tracing the four source members and their upstream population only after the dispatch contract is known.
4. Keep the +0xE78 tree source as a separate unresolved path.

Static disassembly only of executable SHA-256 9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4. No Server production code, SQL, opcode mapping, or runtime configuration was changed; no build, DB runtime, packet capture, or Live Client test was performed.

### 18.1. Virtual slot +0x350 is reused; slot-offset matching is insufficient

A second independent callsite confirms that +0x350 is not a globally unique function signature:

- At 0x140501148, the Client calls vtable slot +0x350 on the object in RDI after setting RCX=this and carrying a DWORD player index in EDX. The call returns a Boolean used as a gate. No DWORD-vector pointer is passed.
- This is a distinct callsite/object path from ZombieMode 0x14058E591, where the second argument is the selected 0x40-byte bucket element.
- Therefore, the fact that the CTRNetEventHandler vtable has 0x1415D0530 at +0x350 cannot identify the target of another object's +0x350 call. The callsite's actual object vtable must be resolved.

This strengthens the Section 18 correction: the ZombieMode dispatch must not be counted as an upstream +0xE88 vector producer until its exact vtable is established.


## 19. GET/REMOVE_MEMBERSHIPITEM_INFO directly maintain the +0xE88 KeepItemList set (2026-12-18)

### 19.1 Client packet IDs and parser branches

The R188607 opcode table `tools/trgame_client_opcodes_R188607.tsv` (blob SHA `32dad2c7b2b50c2722244571ded5dd295989d280`) names the relevant server-to-client packets:

- Raw opcode `430` (`0x1AE`): `eServer_GET_MEMBERSHIPITEM_INFO`.
- Raw opcode `1601` (`0x641`): `eServer_REMOVE_MEMBERSHIPITEM_INFO`.

Both branches are in the statically identified `CNetClientManager::dispatchPacket` function at `0x1406C7380`. Its jump table at `0x1406E5B88` maps subprotocol `0x1AE` to GET branch `0x1406C7EB9` and `0x641` to REMOVE branch `0x1406C7F94`.

Both branches implement the same record projection:

1. Initialize a 24-byte `std::vector<DWORD>` on the stack (`0x140048810` initializes it; `0x140048940` appends a DWORD).
2. Read a 32-bit record count via `0x1406BC2C0`.
3. For each record, read two DWORDs via `0x1406BAD10`.
4. Compare the first DWORD against the `CNetClientManager` field at `+0x6944`; only matching records contribute.
5. Append the second DWORD unchanged to the vector.
6. GET dispatches that vector through the interface pointer at `CNetClientManager+0x6610`, vtable slot `+0x350`. REMOVE dispatches the vector through the same interface's slot `+0x358` (and clears the `+0x6944` field after processing).

The relevant RTTI-identified `CTRNetEventHandler` vtable at `0x141F51F08` maps `+0x350 -> 0x1415D0530` (rebuild singleton `+0xE88` from the supplied DWORD vector) and `+0x358 -> 0x1415D06D0` (erase matching keys from `+0xE88`). The exact dynamic vtable pointer stored at `CNetClientManager+0x6610` is not independently resolved at this dispatch site, so the class identity is a strong static correspondence rather than runtime proof; the paired GET/REMOVE signatures and writer behavior align.

### 19.2 +0xE88 ownership and key semantics

The erase routine `0x1415D06D0` references the Client log strings `CKeepItemList::deleteMembershipItem Not Keep ItemNum=[%d]` and `Remain Count=[%d]`. This identifies singleton `+0xE88` as the Client KeepItemList membership-item set. The earlier association of this set with MyRoom FAVOR_SLOT result strings was incorrect: those FAVOR_SLOT strings are referenced by separate MyRoom manager functions around `0x141299...`; the MyRoom SET ACK callback `0x141298280` is a separate record-merge path.

The packet's first DWORD is compared with manager field `+0x6944`, but that field's semantic name is not resolved. The second DWORD is passed raw into the KeepItemList key set. Its exact domain (for example, whether it is ItemDescEx `fdNum`, a Keep ItemNum alias, or another descriptor key) must still be proven against authoritative Server/resource data. Do not infer the domain solely from numeric intersections with EmblemInfo `fdHiddenRank`.

### 19.3 Current Server gap

- `AgentServer/AgentServer.Packet.Send/LoginUnknownResponse3.cs` (blob SHA `8808310ee5e044efe5d98f0e9ebadf031c67a621`) writes `eServer_GET_MEMBERSHIPITEM_INFO` followed by `ns.Write(0)`: an empty count placeholder.
- The inspected `LoginHandle` -> `LoginTrafficManager.LoginProcess` path does not send `LoginUnknownResponse3`; no active send site was found in that login flow. No `REMOVE_MEMBERSHIPITEM_INFO` sender class/path was found in the current AgentServer/RoomServer source tree.
- The Server loads `iteminfo/tblavataritemsetdesc.txt` and `iteminfo/tblavataritemsetattr.txt` through `ItemHolder.LoadItemSetInfo` (AgentServer blob SHA `672927467194adac3992a1f4d83627efb2769574`; RoomServer blob SHA `51cb6c22d78ef2eb2a7c37be71dd3bf80f56cfdb`), populating `SetItemDescTableEx`. `SetMemberItemDesc.m_memberItemDescNum` is used by `SetItemDescTableEx.makeSetItemAbilities` as a member item descriptor number matched against Avatar ItemDescNum. The Client binary also contains the matching `tblAvatarItemSetDesc.txt` / `tblAvatarItemSetAttr.txt` resource names. This is a candidate source to investigate for membership key semantics, but no call or serialization link to GET/REMOVE_MEMBERSHIPITEM_INFO has been proven; do not equate it with KeepItemList yet.
- RoomServer `GameRoom_DeleteKeepItem.cs` and `GameRoom_LockKeepItem.cs` send `eServer_STORAGE_ITEM_UPDATE` (Raw 1343). The Client branch `0x1406E4453` routes to `0x1407A3630` and parses storage records; it does not establish a link to the `+0xE88` KeepItemList set. Treat storage-item updates as separate until proven.
- The available Library copy of `tr_game_db_utf8mb4.sql` is a 134-byte Git LFS pointer for a 175,143,181-byte payload; the actual main schema is unavailable in this session. The small `make_db.sql` and `tr_game_db_log_utf8mb4.sql` files do not establish a KeepItemList table or procedure. No membership table/procedure name is asserted.

### 19.4 Next steps

1. Find the authoritative Server data owner and SQL/resource source for KeepItemList membership items, including the meaning of the pair's first DWORD and the raw second DWORD key.
2. Trace login/acquisition/removal flows and implement GET/REMOVE packet senders only after the table/procedure and transaction ownership are proven.
3. Verify whether KeepItemList keys match ItemDescEx `fdNum` / EmblemInfo `fdHiddenRank`; only then integrate this fallback into the Server Type155 predicate.
4. Keep the `+0xE78` tree source and four auxiliary bundle maps as separate unresolved Type155 inputs.

Static Client disassembly and Server source inspection only. No production code, SQL, opcode mapping, or runtime configuration changed; no build, DB runtime, packet capture, or Live Client test was performed.

## 20. Server-side membership packet capability and ItemSetDesc candidate audit (2026-12-18)

### R188607 TX opcode mapping boundary

- `AgentServer/AgentServer.Structuring.Opcode/Opcodes.cs` blob SHA `4b9d6f3cc60e6a556f192017f983e60075578292` declares `eServer_GET_MEMBERSHIPITEM_INFO = 712`; it does not declare `eServer_REMOVE_MEMBERSHIPITEM_INFO`.
- `R188607OpcodeTable.cs` blob SHA `45e3ddf9190643dbafbbf5c4470da8b28145bb34` contains exactly the membership mapping `eServer_GET_MEMBERSHIPITEM_INFO`, RawWire 430 -> Logical 712. No REMOVE membership entry exists in that logical manifest.
- `R188607BroadTestMappingSet.cs` blob SHA `77fff48476b8aaf90d25d97b514a4e0d1148d273` derives TX mappings solely from `R188607OpcodeTable.All`. Thus the broad TX resolver can translate logical 712 to raw 430 when enabled, but has no mapping for raw 1601 / REMOVE because the logical opcode is absent. This is a protocol-manifest gap, not evidence that the Client does not support REMOVE.
- `LoginUnknownResponse3.cs` blob SHA `8808310ee5e044efe5d98f0e9ebadf031c67a621` serializes GET membership opcode followed by a zero count. `LoginHandle.cs` SHA `25fd58bb34f01cf58d77a09e42347ac6f79fadff` and `LoginTrafficManager.cs` SHA `31bfe041b50a6889586c8a4d418dcb4b5ba4267d` contain no reference to this sender or membership opcode. The previously inspected login path therefore does not send even this empty placeholder; do not claim GET membership is active at login.

### ItemSetDesc candidate: proven separate equipment-set subsystem

- `ItemHolder.LoadItemSetInfo` (AgentServer blob SHA `672927467194adac3992a1f4d83627efb2769574`) reads `iteminfo/tblavataritemsetdesc.txt` and `tblavataritemsetattr.txt`, constructs group/member/active/composite-count and attribute-application dictionaries, then passes them to `SetItemDescTableEx` and `SetItemAttrTable`.
- `SetItemDescTableEx.cs` blob SHA `4b56f58f0fa00c91026fad91ed0fa5098a5a8826` builds `m_memberToGroupTable` from member ItemDescNum and uses currently worn Avatar slots (`AvatarInfo.getItemPart` / `ShopItemTable.getItemDescNumFromCPK`) to calculate set-bonus abilities. It is an equipment set-bonus calculator. No KeepItemList membership packet, KeepItemNum collection, or membership persistence appears in this class.
- `SetMemberItemDesc.cs` SHA `ad0b7991ade01810d8e345f3a2426d7199e9b4d2` contains only `m_memberItemDescNum` and `m_active`, consistent with the equipment set-bonus path.
- `Myroom_GetStorageKeepingList.cs` (SHA `6230206a75dd889bcfd07330b0a9083c9c96bb73`) serializes `eServer_STORAGE_ITEM_LIST_ACK` with uniqueNum/itemNum/dateTime. RoomServer `GameRoom_DeleteKeepItem.cs` and `GameRoom_LockKeepItem.cs` use `eServer_STORAGE_ITEM_UPDATE` (blobs `09995c83b1c9e9eb7bff04e9643c1cd872f5bfcf` and `13dd0356d492a63829beb3f237d39787f1955352`). These are the storage-keeping feature and remain distinct from the Client `GET/REMOVE_MEMBERSHIPITEM_INFO` packet family.

### Conclusion / next trace

The existing ItemSetDesc resource loader is **not** authoritative evidence for KeepItemList membership. Keep it as a separate Avatar equipment-set feature. The R188607 server has a logical/TX mapping for GET membership only; REMOVE has no logical enum or profile manifest entry. The empty GET serializer is currently unreferenced in the inspected login flow. No database owner, membership table/procedure, or acquisition/removal transaction has been established. Do not add guessed SQL, senders, enum values, or opcode mappings.

Next: inspect the full R188607 Client opcode/resource context for both membership packets, identify the source of the two DWORD fields and the lifecycle events that populate/remove them; then search authoritative main-game DB payload/live schema for the corresponding persistence owner. Only after field/domain and transaction ownership are proven should GET/REMOVE senders and profile-specific TX mappings be implemented.

Static Client disassembly and GitHub Server source inspection only. No production code, SQL, opcode mapping, runtime configuration, build, DB runtime, packet capture, or Live Client test was changed/performed.

## 21. KeepItemList key label and per-character filtering: tighter Client-side boundary (2026-12-18)

Further disassembly of the two +0xE88 writers and their related strings tightens the field contract without resolving the database source:

- `0x1415D0530` rebuilds the `+0xE88` ordered set from the supplied DWORD vector. Each DWORD is read unchanged and inserted as the tree key at node offset `+0x1C`.
- `0x1415D06D0` reads each supplied DWORD unchanged, searches the same `+0xE88` tree by that value, and erases a matching node. On a miss it logs `CKeepItemList::deleteMembershipItem Not Keep ItemNum=[%d]`; after the loop it logs `Remain Count=[%d]`. This is direct naming evidence that the key domain is called **Keep ItemNum** by the Client implementation. It still does not prove whether Keep ItemNum is numerically identical to ItemDescEx `fdNum`, inventory `fdItemNum`, or another server-side identifier.
- The R188607 executable also contains RTTI name `SHU_SYSTEM::CClientKeepItemList` and log string `CKeepItemList::setThisCharOnceRecvItemList_AlreadyRecv[%d]`. The latter string is referenced by the Avatar-item event callback at `0x141602530`, which receives a WORD character ID in DX. This corroborates that Client KeepItemList has per-character receive-state behavior, but does not prove that the first DWORD in GET/REMOVE membership records is that character ID.
- In both membership parser branches, the first DWORD is compared against `CNetClientManager+0x6944`; only the second DWORD enters the KeepItemList key vector. The first field's semantic identity remains unresolved. REMOVE clears `+0x6944` after filtering; no other direct write to this field was found in the inspected disassembly references.

### Updated proof boundary

Confirmed: packet record layout is two DWORDs; first DWORD is a filter key matched against manager field `+0x6944`; second DWORD is the raw Keep ItemNum key inserted/erased unchanged in the Client KeepItemList set. Unresolved: semantic name/source of `+0x6944`, server table/procedure owning Keep ItemNum, mapping from Keep ItemNum to inventory/descriptor identifiers, and the acquisition/removal transaction paths. Do not substitute the per-character Avatar inventory query or equipment-set resource loader without a source-to-packet proof.

Static disassembly only of the supplied executable SHA-256 9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4. No Server production code, SQL, opcode mapping, runtime configuration, build, DB runtime, packet capture, or Live Client test was changed/performed.

## 22. CNetClientManager +0x6944 direct-access audit (2026-12-18)

A full-image disassembly pass over the supplied R188607 executable (SHA-256 `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`) searched for direct memory operands using displacement `0x6944`:

- GET membership parser branch at `0x1406C7F24–0x1406C7F2F` reads the DWORD at `CNetClientManager+0x6944` and compares it with the first DWORD of each 8-byte record before appending the second DWORD to the GET key vector.
- REMOVE membership parser branch at `0x1406C8004–0x1406C8012` performs the same comparison against the first DWORD of each record.
- After REMOVE filtering, `0x1406C803C–0x1406C8044` explicitly writes zero to `CNetClientManager+0x6944`, then dispatches the second-DWORD vector to the membership erase callback.
- These are the only direct `0x6944` displacement references found in the full disassembly text. This narrows the observed behavior to a parser-side filter value that is consumed by both packet branches and reset after REMOVE. It does **not** identify the field's semantic name or prove how a nonzero value could be established; initialization, bulk-copy, aliasing, or indirect setter paths are not excluded by this direct-reference search.
- Therefore the first DWORD in the membership pair remains unnamed. Do not label it Character ID, User ID, server number, or any other semantic key without a producer-side dataflow proof.

The Library SQL artifacts were also rechecked against this task: `make_db.sql` only creates the two schemas; `tr_game_db_log_utf8mb4.sql` contains eight log tables; and `tr_game_db_utf8mb4.sql` is still a 134-byte Git LFS pointer declaring a 175,143,181-byte object. These files do not expose the authoritative main-game membership schema. The tracked `Task14_1_inventory_stored_procedures.sql` is an inventory-procedure evidence extract, not a complete main database dump; its references to `UserMyRoomFavorite` occur in expired-item cleanup and do not establish KeepItemList membership ownership.

### Next trace

1. Find the producer/initializer or bulk-copy path for `CNetClientManager+0x6944` and identify the first DWORD's semantic source.
2. Trace the packet sender/Server owner for GET/REMOVE membership and the raw Keep ItemNum key.
3. Keep Emblem acquisition, Avatar inventory, MyRoom favorites, storage-keeping and Avatar equipment-set bonuses separate unless a concrete source-to-packet link is found.
4. Do not implement a sender, SQL routine, or RawWire 1601 TX mapping until the key domain, first-field filter and persistence transaction are established.

Static disassembly and artifact inspection only. No production code, SQL, opcode mapping, runtime configuration, build, DB runtime, packet capture, or Live Client change/test was performed.

## 23. MyRoom Favorites are a separate packet and persistence path (2026-12-18)

A source-level cross-check ruled out the checked-in MyRoom Favorites implementation as the currently proven owner of Client KeepItemList membership packets:

- `MyRoomHandle.Handle_GetFavoriteList` calls `usp_myRoom_GetFavorite` and sends `Myroom_FavoriteList`.
- `Handle_AddFavorite` / `Handle_RemoveFavorite` require `activeItem.HasItem(num)`, call `usp_myRoom_ModifyFavorite(userNum, itemNum, type)`, then send their corresponding ACK serializers.
- The serializers use the separate `eServer_MYROOM_ACK` outer opcode and MyRoom subprotocols: LIST_FAVORITES_ACK = 75, ADD_FAVORITES_ACK = 77, REMOVE_FAVORITES_ACK = 79. The MyRoom protocol enum defines their requests as 74, 76 and 78.
- This differs from the Client membership packet pair RawWire 430 / 1601, which is parsed by the general `CNetClientManager::dispatchPacket` path and invokes the `CTRNetEventHandler` KeepItemList rebuild/erase callbacks. No call edge from the MyRoom Favorites handlers or their SQL routines to those membership packet serializers was found in the inspected source.
- The existence of `UserMyRoomFavorite` (also referenced by the inventory expiration-cleanup procedure extract) is therefore not evidence that it owns `CKeepItemList` membership records. Keep the Favorites list, storage-keeping, and membership-item set as separate systems.

This is a negative crosswalk for the current checked-in source, not proof that no other DB-side relation exists. The authoritative KeepItemList table/procedure and transaction path remain unknown.

Static source inspection only. No production code, SQL, opcode mapping, runtime configuration, build, DB runtime, packet capture, or Live Client change/test was performed.

## 24. +0xE78 source resolved to the PC Room item-info packet (2026-12-18)

- R188607OpcodeTable identifies RawWire 6 / Logical 6 as `eServer_GET_PCROOMITEM_INFO`; `Opcodes.cs` declares the same logical opcode. Client switch table `0x1406C74F6–0x1406C7509` dispatches packet ID 6 to parser branch `0x1406C7D47`.
- The parser reads a one-byte selector and stores its zero-extended value in `CNetClientManager+0x1F8` (`0x1406C7D79–0x1406C7D86`). It then reads a count and two-DWORD records. For each record it compares DWORD 1 against that selector and appends DWORD 2 unchanged to a vector only when equal (`0x1406C7DB0–0x1406C7E16`).
- The parser dispatches the filtered vector through `CTRNetEventHandler` vtable slot `+0x338` (`0x1406C7E18–0x1406C7E36`). RTTI/vtable resolution maps this slot to `0x1415D04C0`, which obtains the shared Client manager and passes the vector to the tree-replacement helper for manager offset `+0xE78` (`0x1415D04C0–0x1415D04DD`).
- The replacement helper receives the DWORD vector and replaces the `+0xE78` ordered tree. The human-readable semantic name of the one-byte selector and second-DWORD key remains unresolved; do not rename them to a character ID or ItemDescNum without a source/resource join.
- The executable also contains `MYROOM_PCROOM_ITEM_MSG`, `PremiumPCRoomBonusKeepNet`, `PcRoomCount`, `PcroomBuff`, and PC Room UI/resource strings. These corroborate the PC Room feature context, but do not define the two packet fields.
- This is distinct from membership RawWire 430/1601: those branches use manager offset `+0x6944`, build/erase the `+0xE88` KeepItemList tree, and label its key Keep ItemNum. The PC Room packet uses `+0x1F8`, vtable slot `+0x338`, and the separate `+0xE78` tree.

### Server boundary

- The R188607 opcode manifest includes RawWire 6 -> Logical 6, and `LoginPathRegister.cs` records `eServer_GET_PCROOMITEM_INFO` with `no capture` and `BodyStatus.Partial`.
- No PC Room handler/sender or authoritative SQL owner was found in the inspected AgentServer packet/source paths. The opcode enum and manifest row do not prove that the current Server responds with the required record body.
- Next: trace the producer of RawWire 6, identify the selector and second-DWORD key from Client resource/caller context, then locate the Server-side PC Room entitlement/item source. Keep this path separate from KeepItemList membership.

Static Client disassembly and checked-in Server source inspection only. No production code, SQL, opcode mapping, runtime configuration, build, DB runtime, packet capture, or Live Client change/test was performed.

## 25. Type155 fallback key contract and PC Room direction boundary (2026-12-18)

Further tracing of the consumer at `0x1412889F0 -> 0x141288B00` establishes the exact Client-side lookup contract:

- `0x1412889F0` receives an initial ItemDesc lookup key, resolves its descriptor in the Client ItemDesc tree, and follows the linked descriptor at `+0xB0` when the resolved descriptor is Type 3.
- It then passes the linked descriptor's DWORD at `+0x1C` (as the third argument, R8D) to `0x141288B00`. This is the exact numeric key tested against both fallback trees. The source column/resource name represented by descriptor `+0x1C` is still not mapped to ItemDescEx CSV columns.
- `0x141288B00` first attempts the ordinary per-character Avatar Item cache. Only when that path does not produce a matching item record, and manager byte `+0xE70` is clear, does it test the fallback trees. It checks `+0xE78` first; a hit returns true immediately. If `+0xE78` misses, it checks `+0xE88`; a hit also returns true. Thus these are alternative fallback membership sources (logical OR), not two independent required conditions.
- Combined with §24, the `+0xE78` PC Room packet's second DWORD must be in the same numeric domain as the linked ItemDesc descriptor's `+0x1C` value for this predicate path to match. This is a proven equality/use contract, but not yet a proven database-column or item-number name. The `+0xE88` KeepItemList keys are checked against that same descriptor field, even though their Client diagnostic names them Keep ItemNum.

Direction caveat for RawWire 6:
- Client disassembly proves that the Client packet dispatcher has a parser for packet ID 6 and that its body populates `+0xE78`.
- The checked-in AgentServer `LoginPathRegister.cs` labels descriptor (6,6) as `Rx`, `NameMatched`, `BodyStatus.Partial`, with no capture. This is only the current static register classification; it does not establish the actual wire direction or prove an implemented Server response. The register itself contains documented direction conflicts for other opcodes when captures disagree.
- Therefore RawWire 6's producer, actual direction, selector name, and persistence source remain unresolved. Do not infer a Server TX sender from the Client parser or infer an AgentServer RX request from the register row alone.

No production code, SQL, opcode mapping, runtime configuration, build, DB runtime, packet capture, or Live Client test was changed/performed.

## 26. RawWire 6 direction cross-check against the Client login-ACK receive path (2026-12-18)

The direction ambiguity in §25 is narrowed by a same-dispatcher control case:

- Client dispatcher switch entry RawWire 2 reaches `0x1406D1A4F`, which calls Client login-ACK parser `0x1407902C0`. That parser consumes login response fields and initializes Client session state.
- The Server source/manifest identifies RawWire 2 `eServer_LOGIN_OK_ACK` as a TX packet, and `LoginTrafficManager.Login` sends its login response. This establishes that the Client `CNetClientManager::dispatchPacket` switch being traced is processing Server-to-Client traffic.
- RawWire 6 reaches another case in that same dispatcher and populates the PC Room fallback map. Therefore the best-supported direction for the RawWire 6 body observed in the Client parser is **Server -> Client**.
- This conflicts with the static `LoginPathRegister.cs` row `Rx(6,6,...)`. That row has only `NameMatched`, `BodyStatus.Partial`, and no capture; it is not sufficient to override the executable's receive-path evidence. Treat the register direction for raw 6 as a classification defect/unverified entry, not as proof of a Client-to-Server request.
- No matching AgentServer TX sender or authoritative PC Room data source has been located. The missing work is now specifically the Server-side TX producer/body and the selector/key persistence domain, not merely direction discovery.

This cross-check does not name the one-byte selector or the second-DWORD item key. Static disassembly and source cross-check only; no runtime/build/DB changes or tests.

## 27. Existing zero-record serializers for PC Room and Membership (2026-12-18)

The checked-in Server already contains two small placeholder serializers matching the Client's two fallback-map packet headers:

### PC Room / Client +0xE78

- `AgentServer.Packet.Send.LoginUnknownResponse1` writes `Opcodes.eServer_GET_PCROOMITEM_INFO` (logical 6), then calls `PacketWriter.Fill(5)`.
- `PacketWriter.Fill(int)` extends the stream with a new zero-initialized byte array. Thus the five body bytes are exactly `00 00 00 00 00`.
- The Client RawWire 6 parser reads a one-byte selector followed by a four-byte record count before processing any two-DWORD entries (§24). The placeholder therefore encodes selector=0, count=0, and no PC Room keys; it is a zero-record response, not a populated entitlement list.
- The R188607 opcode manifest maps RawWire 6 -> Logical 6.

### Membership / Client +0xE88

- `AgentServer.Packet.Send.LoginUnknownResponse3` writes `Opcodes.eServer_GET_MEMBERSHIPITEM_INFO` (logical 712), then writes Int32 count=0.
- The R188607 opcode manifest maps RawWire 430 -> Logical 712. The Client GET membership parser reads a count followed by two-DWORD records; this serializer therefore carries no membership keys and would rebuild an empty +0xE88 set if delivered.
- REMOVE membership RawWire 1601 still has no logical enum or R188607 manifest mapping; do not add one based on the existence of this GET placeholder.

### Call-path boundary

The inspected `LoginHandle`, `LoginTrafficManager`, `FirstLoginHandle`, `ClientConnection`, `LobbyHandle`, `LobbyUnhandledHandle`, and `UnknownHandle` sources contain no references to either `LoginUnknownResponse1` or `LoginUnknownResponse3`. This is a scoped negative result, not proof that no other source file can instantiate them. Their actual dispatch/send callsites and trigger conditions remain unlocated.

This narrows both data-provenance investigations: the current source has serializers for empty PC Room and Membership lists, but no demonstrated active send path and no authoritative data query. Next, find their callsites (if any), then locate the real PC Room and KeepItemList membership owners. Do not turn these zero-list placeholders into the final implementation.

Static source inspection and Client disassembly only. No production code, SQL, opcode mapping, runtime configuration, build, DB runtime, packet capture, or Live Client change/test was performed.

## 28. Membership record DWORD-1 filter baseline resolves to zero (2026-12-18)

A full-image RTTI/vtable cross-check identifies the dispatcher object and narrows the first membership-record DWORD filter:

- RTTI for `CNetClientManager` resolves four MSVC subobject vtables at object offsets 0, 8, 0x10 and 0x18. The vtable at `0x141D78028` (the +8 subobject) has `0x1406C7380` as its first entry; this is the Client `CNetClientManager::dispatchPacket` routine containing the RawWire 430/1601 parser branches.
- The corresponding global manager storage is initialized from `0x142A9C6E0` by the static initializer at `0x1406C4AC0`; it writes the four class vptrs at offsets 0, 8, 0x10 and 0x18. The dispatch subobject therefore uses the +8 base adjustment when interpreting its `this` pointer.
- For that observed global instance, the memory corresponding to dispatch `this + 0x6944` (global base + 0x694C = `0x142AA302C`) is zero in the executable's initial data image.
- A full disassembly search for displacement `0x6944` finds only the three parser references already identified: GET compares DWORD 1 to this field; REMOVE compares DWORD 1 to this field; REMOVE then writes zero. No nonzero direct store to this field exists in the executable's disassembly.
- Consequently, the observed global dispatcher's membership parser baseline accepts only records whose first DWORD is **0**. This narrows the wire filter behavior, but does not identify the first DWORD's semantic label. Indirect alias writes or whole-object copy paths are not excluded by the direct-reference audit, so do not yet call the field a reserved value or a specific user/character/category ID.

Next: search for indirect/bulk initialization of the manager subobject and obtain a real GET/REMOVE packet capture to determine whether the first DWORD is always zero on the wire or varies with another runtime instance. The second DWORD remains the Keep ItemNum key; its exact database/resource column is still unresolved.

Static PE/RTTI/disassembly analysis only. No production code, SQL, opcode mapping, runtime configuration, build, DB runtime, packet capture, or Live Client change/test was performed.

## 29. Active login burst omits both map placeholders; usp_login receives regpcroom=-1 (2026-12-18)

A full pass over `LoginTrafficManager.LoginProcess` narrows the PC Room and Membership send lifecycle:

- The active login burst sends LoginUserInfo, farm info, Quest user/event info, SHU item/status data, user points and guild user info, among other packets. It does not instantiate or send `LoginUnknownResponse1` (PC Room RawWire 6), `LoginUnknownResponse2` (PC Room lucky bonus), or `LoginUnknownResponse3` (Membership RawWire 430).
- The `RequestLogin` path invokes `usp_login` with parameters `servernum`, `userid`, `authnum=-1`, `loginkey=123456`, `regpcroom=-1`, and `ip`. This is the only concrete PC Room-related login input found in the inspected Server source, but the stored-procedure body/result contract is not present in the accessible SQL artifacts.
- Do not infer that `regpcroom=-1` means "not a PC Room", a selector value, or a membership state solely from its name/value. The five-byte PC Room placeholder body still encodes selector=0/count=0 and is not connected to this DB parameter.
- This confirms that the two zero-list serializers are not part of the current `LoginProcess` send burst. Their callsites, any later trigger, and the actual PC Room/KeepItemList data producers remain unresolved.

Next: obtain the authoritative `usp_login` definition and its result/table dependencies; trace any PC Room post-login request/response path separately from the initial login burst; then identify the real membership list query/transaction. No placeholder should be treated as active support.

Static Server source inspection only. No SQL, production code, opcode mapping, runtime configuration, build, DB runtime, packet capture, or Live Client change/test was performed.

## 30. PC Room RawWire 7 shares the selector byte and inbound dispatcher (2026-12-18)

A second PC Room packet branch clarifies the shared Client state byte:

- R188607 declares `eServer_GET_PCROOMUSER_LUCKY_BONUS = 7`; the manifest maps RawWire 7 -> Logical 7. `LoginPathRegister.cs` labels both raw 6 and raw 7 as Rx/NameMatched/BodyStatus.Partial/no capture.
- In the same `CNetClientManager::dispatchPacket` switch used for inbound Login ACK RawWire 2 and PC Room item-info RawWire 6, RawWire 7 enters parser branch `0x1406C7E67`. That branch reads one byte, stores it into the same `CNetClientManager+0x1F8` field used by RawWire 6, then invokes event-handler vtable slot `+0x340`.
- The RTTI-identified `CTRNetEventHandler` vtable `0x141F51F08` maps slot `+0x340` to `0x1415D04F0`; that method sets a separate byte at its owning object offset `+0x8E8` and conditionally invokes another callback. The dynamic vtable pointer at this dispatch site is not independently resolved, so retain this as a strong static correspondence, not runtime proof.
- Since RawWire 7 is another case in the same Client inbound dispatcher as RawWire 2 login ACK and RawWire 6, the best-supported direction for both PC Room packets is Server -> Client. The LoginPathRegister Rx classifications for 6 and 7 are unverified/likely direction defects, not proof of Client -> Server requests.
- Server placeholder `LoginUnknownResponse2` writes logical opcode 7 followed by Int32 zero. The Client branch is observed consuming one byte into +0x1F8; trailing-byte handling is not established here. This placeholder is not sent by the inspected `LoginProcess` burst (§29).
- The shared +0x1F8 field is therefore a PC Room-associated selector/status byte used by both response branches, but its semantic name and relationship to `usp_login.regpcroom` remain unproven. Do not equate it to the DB parameter or to the PC Room item-set keys.

No production code, SQL, opcode mapping, runtime configuration, build, DB runtime, packet capture, or Live Client change/test was performed.

## 31. Type155 fallback key domain explicitly named ItemNum (2026-12-18)

The previously unresolved meaning of the linked ItemDesc field at `+0x1C` is now named by the Client itself:

- The executable contains the resource path `script\\ClientItemInfo\\tblAvatarItemDescEx.txt` at VA `0x141D87220`, loaded by the CClientItemList resource-path setup around `0x141908387`.
- The row parser `0x140CC02E0` contains the diagnostic string `CClientItemList::_loadItemDescEx itemType != 1 ItemNum=[%d]` at VA `0x141E81318`.
- In the diagnostic branch `0x140CC0E80–0x140CC0E8A`, the parser checks the descriptor's DWORD at `+0x20` (itemType) and, for the non-1 branch, reads the DWORD at `+0x1C` and passes it as the `ItemNum` formatting argument. This directly names descriptor `+0x1C` as **ItemNum**.
- The Type155 caller `0x1412889F0` passes the linked Type-3 descriptor's `+0x1C` DWORD to the fallback predicate `0x141288B00`. The predicate compares that value against both the `+0xE78` PC Room tree and the `+0xE88` KeepItemList tree.
- Therefore both fallback sets store keys in the Client **ItemNum** domain. The PC Room packet's second DWORD and the Membership KeepItemNum key must match ItemNum; they are not slot numbers in this predicate contract. This proves the Client field label/domain is ItemNum; it does not yet prove whether a Server database column or inventory ItemDescNum uses the same numeric values.

Still unresolved:
- Which exact CSV token/column in `tblAvatarItemDescEx.txt` populates descriptor `+0x1C`; the current disassembly proves the runtime field's name but not its source token index.
- Which SQL column/table supplies the PC Room and KeepItemList ItemNum collections.
- Whether MyRoom FAVOR_SLOT is the authoritative producer of +0xE88 values. The FAVOR_SLOT string cross-reference remains a feature association, not a proven packet-to-slot data path. Server slot records and Client fallback ItemNum keys must not be equated without the missing conversion/join.

This supersedes the earlier report statements that the fallback key might be an ItemDescNum, slot number, or unnamed descriptor key. The confirmed runtime key domain is ItemNum; only the exact resource-column and DB provenance remain open.

Static Client disassembly only. No production code, SQL, opcode mapping, runtime configuration, build, DB runtime, packet capture, or Live Client change/test was performed.


## 32. Server ItemNum / ItemDescNum bridge remains a separate proof obligation (2026-12-18)

The Client-side name resolution in §31 must not be overread as proof that the Server's ItemDescNum is numerically different. A user-supplied Navicat SQL capture and the current Server item model expose a partial DB-side bridge:

- In `ข้อความที่วาง (1)(20261212-064400).txt`, the `usp_myRoomGetCharacterSetting` body selects `EssenAvatarItemCPKRef.fdItemNum` into `charItemNum`, then checks whether `tblAvatarUserCharacter.fdItemDescNum = charItemNum`. This proves that this particular DB CPK/character lookup compares an `fdItemNum` value directly with an inventory `fdItemDescNum` value. It does not prove a universal mapping for every ItemDesc row or that the Client descriptor `+0x1C` is exactly that column.
- `ItemHolder.LoadItemInfo` calls `usp_getItemDescNum` and populates `ItemDataFromDatabase.m_iItemDescNum`, `m_iType`, and `m_iSupplyItemDescNum` from result columns `itemdescnum`, `type`, and `supplyItemDescNum`. The `ItemDataFromDatabase` class has no explicit `m_iItemNum` field.
- `ShopItemTable.getItemDescNumFromCPK` maps character/position/kind to an ItemDescNum; `getItemDataFromItemDescNum` and `getRealItemDataFromItemDescNum` remain keyed by ItemDescNum and resolve the supply descriptor for type 3.
- Separately, `ItemHolder` fills `EssenAvatarItemCPKRef` from `tblAvatarItemDesc.fdItemNum`, `fdCharacter`, `fdPosition`, and `fdItemKind`. This makes `tblAvatarItemDesc.fdItemNum` a concrete Server-side item/CPK key source, but the actual table definition and the mapping to Client ItemDesc `+0x1C` are not available in the accessible main SQL dump.

Implementation consequence:
- The Client fallback-set key is named ItemNum. The current Server inventory model is descriptor-number-centric and does not expose a separate ItemNum property. A Server Type155 evaluator must not blindly compare a fallback ItemNum with `m_iItemDescNum`; it needs an explicit, schema-backed ItemNum join/map or a query returning the correct key.
- Do not claim ItemNum and ItemDescNum are different numeric domains either: the cited character CPK procedure demonstrates at least one DB path where `fdItemNum` is compared directly to `fdItemDescNum`. The exact resource/DB relationship must be proven against `tblAvatarItemDesc` and the target ItemDesc rows.

Static source plus supplied SQL text inspection only; no live DB query, SQL change, production code change, build, or Client test.

## 33. Historical login burst proves the three placeholders once had an active send position (2026-12-18)

A read-only comparison against public historical source `arstacth/TR_SERVER_20210601` (main, file revision `bb8a465571e327031d3238d4fba43f7c1721152f`) establishes an earlier login sequence:

- Its `LoginTrafficManager.LoginProcess` sends `LoginUnknownResponse1`, `LoginUnknownResponse2`, and `LoginUnknownResponse3` immediately after `LoginUserInfo` and the HackTools byte packet, before GameServerSetting.
- Historical serializer bodies:
  - PC Room item info: logical opcode 6, `Fill(5)`, then trailing `last` byte.
  - PC Room lucky bonus: logical opcode 7, Int32 zero, then trailing `last` byte.
  - Membership info: logical opcode 712, Int32 zero count, then trailing `last` byte.
- In the current R188607 branch, the same three serializer classes remain but their constructors discard `last` (`_ = last`), and current `LoginTrafficManager.LoginProcess` omits all three sends. The later public `arstacth/TalesLand_Server` source also retains the stub classes but its LoginProcess omits them, matching the current branch.
- This is evidence of a historical active send position and zero-list placeholder bodies, not proof that the R188607 Client still requires the old sequence or that empty lists are correct for current data. The old source is a comparative reference only; do not copy its login burst or trailing-byte behavior into R188607 without current packet capture and protocol validation.

Implication for the next trace:
- There are now two distinct facts: the current R188607 Client still has inbound parsers for RawWire 6/7/430; the current Server login burst does not send the corresponding placeholder serializers, although an older Server version did.
- The correct fix depends on the current Client's login-session expectations and the authoritative PC Room/Membership data source. Do not re-add the old empty placeholders merely to mirror historical behavior.

No target branch source was changed by this comparison; no SQL, opcode map, runtime configuration, build, DB runtime, packet capture, or Live Client test was performed.

## 34. Strong candidate bridge: Client ItemNum -> DB fdItemNum -> inventory fdItemDescNum

The current Server and the user's named comparison repository `TRKR_SERVER_20261007` provide a stronger, but still schema-unverified, bridge:

- Client resource path `script\\ClientItemInfo\\tblAvatarItemDesc.txt` is present in the R188607 executable at VA `0x141D87280`. The `CClientItemList::_loadItemDesc` duplicate diagnostic at `0x140CC338A` reads descriptor DWORD `+0x1C` and labels it `itemnum`; the separate `_loadItemDescEx` diagnostic names the same offset ItemNum (§31).
- Current R188607 `ItemHolder` populates `EssenAvatarItemCPKRef(fdItemNum, fdChar, fdPos, fdKind)` from `tblAvatarItemDesc(fdItemNum, fdCharacter, fdPosition, fdItemKind)`.
- Current R188607 `MyRoom_GetCharacterList` joins `tblAvatarUserCharacter.fdItemDescNum` to both `EssenAvatarItemCPKRef.fdItemNum` and `tblAvatarItemDesc.fdItemNum`. Current `ItemHandle` uses the same join for character item selection. The named comparison repository `TRKR_SERVER_20261007` has the same join pattern.
- The comparison repository also joins `tblUserFarmItemInfo.fdItemDescNum` to `tblAvatarItemDescAttr.fdItemNum`, further showing that the Server's `fdItemDescNum` inventory value is used as a lookup key in the `fdItemNum` namespace.
- The supplied SQL capture `ข้อความที่วาง (1)(20261212-064400).txt` independently shows `usp_myRoomGetCharacterSetting` comparing `EssenAvatarItemCPKRef.fdItemNum` directly to `tblAvatarUserCharacter.fdItemDescNum` (§32).

This makes the following mapping a strong candidate, not yet a final schema proof:

`Client ItemDesc +0x1C (ItemNum)` -> `tblAvatarItemDesc.fdItemNum` -> `tblAvatarUserCharacter.fdItemDescNum`.

If confirmed, the Server's existing `m_iItemDescNum` inventory key may already carry the same numeric value needed by the Type155 ItemNum predicate, despite the differing field names. Do not add a duplicate ItemNum field or compare values until the missing DDL and stored-procedure mapping are checked.

Remaining proof:
1. Obtain `SHOW CREATE TABLE tblAvatarItemDesc` and confirm the primary/unique key and field semantics for `fdItemNum`.
2. Obtain `SHOW CREATE PROCEDURE usp_getItemDescNum` and confirm whether returned `itemdescnum` is `tblAvatarItemDesc.fdItemNum`.
3. Compare one known Client `tblAvatarItemDesc.txt` row's ItemNum with the matching DB `fdItemNum` and an inventory `fdItemDescNum`.
4. Only then mark the Client ItemNum and Server ItemDescNum numeric domains as equivalent for Type155.

Static Client disassembly, current Server source, comparison Server source and supplied SQL text only; no live DB runtime or code change.

## 35. +0xE88 membership set is directly consumed by MyRoom UI

A second Client consumer establishes a concrete MyRoom use for the KeepItemList set, separate from the previously rejected FAVOR_SLOT ownership hypothesis:

- Recursive predicate `0x140CB82D0` checks a descriptor. For non-Type-4 descriptors it obtains the shared manager via `0x1412887B0`, reads manager tree `+0xE88`, and searches it using descriptor DWORD `+0x1C` (ItemNum). For Type-4 descriptors it recursively checks child descriptors at `+0xD0/+0xD8); other branches can follow the linked descriptor at `+0xB0`.
- MyRoom UI path `0x1412B302A` calls `0x140CB82D0` on the selected item's descriptor. If the predicate returns true, the path loads the Client string `MYROOM_MEMBERSHIP_ITEM_MSG` and invokes the UI message callback. Thus the +0xE88 membership set controls a MyRoom membership-item message/guard.
- The full disassembly has two additional external callsites to this predicate at `0x1411EDD93` and `0x1412B4939`, in addition to the recursive self-call at `0x140CB8319`. These provide additional MyRoom/item-action consumer paths; their exact UI action labels are not yet resolved.
- This is a direct **consumer** link from the +0xE88 KeepItemList membership set into MyRoom UI. It does not establish that MyRoom FAVOR_SLOT tables or `usp_myRoomGetUserSlotInfo` populate the set. The FAVOR_SLOT methods remain separate until a producer-side dataflow join is found.
- Together with the historical login sequence in §33, this explains why the older Server sent GET_MEMBERSHIPITEM_INFO during login: the Client uses the resulting list to gate/display MyRoom membership-item behavior. It still does not prove the correct server table/query or whether R188607 should restore that old send timing.

Next: identify the authoritative membership item source and the exact Server-side ItemNum query. Keep this MyRoom consumer path separate from MyRoom Favorites/slot persistence.

Static Client disassembly only. No production code, SQL, opcode mapping, runtime configuration, build, DB runtime, packet capture, or Live Client change/test was performed.

## 36. MyRoom GET slot ACK is not the +0xE88 membership-list producer

The previously open question from §§12, 15 and 16 is resolved for the checked Client path:

- GET_USERSLOT_INFO_ACK parser clones the complete `0x190)-byte slot records, then calls `CTRNetEventHandler` vtable `+0x1900 -> 0x141611AD0`.
- `0x141611AD0` iterates each record and refreshes Avatar data for both halves at record offsets `+0x28` and `+0xD8` through `0x140EBE960`. It then deep-copies the full slot-record vector and forwards it to `0x140FEA7A0`, the Favor Slot UI/state manager path.
- The callback/record-clone path does not extract DWORD keys, does not construct a DWORD vector, and does not call the +0xE88 rebuild writer `0x1415D0530`. The SET ACK adapter `0x1416118A0` likewise merges a full slot record by slot number; it does not call the +0xE88 writer.
- Therefore `usp_myRoomGetUserSlotInfo` -> GET_USERSLOT_INFO_ACK is **not the direct producer** of the +0xE88 membership ItemNum list through the inspected callback path. Slot number and Avatar half data must not be used as the membership key source.
- This does not mean MyRoom slots are unrelated to membership UI: MyRoom UI consumes the +0xE88 set as a membership-item guard (§35). The producer and consumer are distinct paths.

This closes the specific proposed chain from §12.5:

`GET_USERSLOT_INFO_ACK parser -> +0x1900 callback -> +0xE88 DWORD vector -> 0x1415D0530`

The chain is rejected for the inspected R188607 Client callback implementation. Continue with the actual RawWire 430 GET membership packet producer and authoritative Server/DB source.

Static Client disassembly only. No production code, SQL, opcode mapping, runtime configuration, build, DB runtime, packet capture, or Live Client change/test was performed.

## 37. Client Type-3 +0xB0 link has a strong Server supply-descriptor analogue

A source-structure comparison narrows the likely Type-3 link used by the Type155 predicate:

- In Client `CClientItemList::_loadItemDescEx` parser `0x140CC02E0`, the non-Type-4 branch resolves a second ItemDesc object. When found, `0x140CC0F0A` stores that object pointer at the first descriptor's `+0xB0`. The Type155 caller follows this `+0xB0` pointer when the first descriptor has Type 3, then reads the linked descriptor's ItemNum at `+0x1C`.
- Server `ItemDataFromDatabase` contains `m_iItemDescNum`, `m_iType`, and `m_iSupplyItemDescNum`. Its `getSupplyItemNum()` and `getRealItemNum()` methods both select `m_iSupplyItemDescNum` when `m_iType == 3`; otherwise they return `m_iItemDescNum` (with `getSupplyItemNum()` returning 0 for Type 1).
- `ItemHolder.LoadItemInfo` populates these fields from `usp_getItemDescNum` result columns `itemdescnum`, `type`, and `supplyItemDescNum`. This gives the Server an existing Type-3 supply-descriptor resolver structurally consistent with the Client's +0xB0 link.
- Strong candidate mapping: Client first descriptor = virtual/primary ItemDesc; Client +0xB0 linked descriptor = supply ItemDesc; Server equivalent = `m_iSupplyItemDescNum` for Type 3. The exact mapping of the Client row's parsed second key to `fdSupplyItemDescNum` is not yet proven from the CSV header/row, so do not treat this as final.

Implementation implication:
- The Server should not invent a new Type-3 traversal if `getRealItemNum()` already models the linked supply descriptor. First prove that the Client +0xB0 target is the same value as `m_iSupplyItemDescNum`, then prove how that supply descriptor's ItemNum maps to the membership/PC Room key. The DB `usp_getItemDescNum` body and `tblAvatarItemDesc` DDL are still required.

Static Client disassembly and Server source only; no SQL, production code, opcode map, build, DB runtime, or Live Client test was changed/performed.

## 38. Emblem SQL and Server model corroborate the Type-3 supply-link candidate

The +0xB0 candidate from §37 now has an independent Server SQL cross-check:

- The supplied `usp_emblem_AcquireEmblem` definition resolves an optional supply descriptor through `tblAvatarItemDescEx.fdVirtualItemDescNum -> fdSupplyItemDescNum`; duplicate detection checks both the Emblem item and its supply item.
- The current Server `ItemDataFromDatabase` exposes `m_iSupplyItemDescNum`; `getRealItemNum()` and `getSupplyItemNum()` return this field for Type 3. `ItemHolder.LoadItemInfo` fills it from the `supplyItemDescNum` result of `usp_getItemDescNum`.
- The Client resource crosswalk has Emblem row `fdNum=155`, `fdHiddenRank=41013`, `fdItemNum=41014`; live SQL row has `fdHiddenRank=1`, `fdItemNum=41013`. The cross-source key correspondence is SQL `fdItemNum` -> Client resource `fdHiddenRank` / ItemEX `fdNum` for this emblem; Client resource `fdItemNum=41014` remains the separate reward item.
- Client `_loadItemDescEx` resolves two ItemDesc descriptors and stores the second at the first descriptor's `+0xB0` (`0x140CC0F0A`). Type155 follows +0xB0 for Type 3 before reading the linked descriptor's ItemNum. The SQL virtual->supply chain and Server Type-3 supply resolver make the strongest current candidate that the linked descriptor is the supply descriptor (candidate key 76177), not the virtual descriptor (76183).
- This remains a candidate because the exact Client CSV token mapping and the matching base `tblAvatarItemDesc` row for 76177 are not available. Do not yet claim that 76177 is the final ItemNum; it is the candidate linked descriptor's ItemDescNum/key. Its ItemNum must be read from the base ItemDesc row at descriptor `+0x1C`.

Keep these identifiers separate:
- Emblem metadata ID: 155.
- Emblem hidden-rank lookup key: 41013.
- Emblem reward ItemNum: 41014.
- ItemDescEx virtual descriptor candidate: 76183.
- ItemDescEx supply descriptor candidate: 76177.
- Type155 fallback key: ItemNum at the linked runtime descriptor `+0x1C`.

Next: obtain `SHOW CREATE TABLE tblAvatarItemDesc`, `SHOW CREATE PROCEDURE usp_getItemDescNum`, and the exact resource row for ItemDescNum/key 76177; then verify whether the Client +0xB0 pointer equals Server `m_iSupplyItemDescNum`.

Static Client disassembly, supplied SQL definition, and current Server source only; no DB runtime or code change.

## 39. Exact Type155 lookup chain: fdHiddenRank -> ItemEX fdNum -> supply descriptor -> ItemNum

The Type155 lookup key and the final membership key are now separated precisely:

- In Client Type155 helper `0x14104B110`, EmblemInfo record DWORD `+0x3C` (`fdHiddenRank`) is loaded into EDX and used to search the `CClientItemList +0x20` ordered tree at global `0x14298A300`. The tree value is the ItemEX/descriptor record. The code checks the resolved record's type at `+0x20`; for Type 3 it follows the non-null pointer at `+0xB0`, then calls recursive predicate `0x140CB7B10`.
- The Client resource crosswalk identifies the `tblAvatarItemDescEx.txt` first field as `fdNum`; 305 of 1,419 distinct EmblemInfo `fdHiddenRank` values intersect ItemEX `fdNum`. Concrete example: Emblem row 155 has `fdHiddenRank=41013`; ItemEX row `fdNum=41013` is `41013,76183,76177,false,0,100`. Thus the Type155 lookup key is **ItemEX fdNum**, not the Emblem ID 155, Emblem reward ItemNum 41014, or final fallback ItemNum.
- The ItemEX row's `fdVirtualItemDescNum=76183` and `fdSupplyItemDescNum=76177` are the two base descriptor keys. Client `_loadItemDescEx` resolves two descriptors and attaches the second pointer at the first descriptor's `+0xB0` (`0x140CC0F0A)). The strongest current mapping is virtual descriptor 76183 -> supply descriptor 76177; Type155 follows this link when the resolved virtual record is Type 3.
- The recursive Type-3 predicate then reads the **linked descriptor's** DWORD `+0x1C`, which Client `_loadItemDesc` / `_loadItemDescEx` diagnostics explicitly name ItemNum (§31). That linked descriptor ItemNum is the final key tested against `+0xE78` PC Room and `+0xE88` KeepItemList sets. It is not 41013, 76177, or 41014 by definition; the base descriptor row must supply its ItemNum.
- Server-side historical cross-check: public `arstacth/TR_SERVER_20210601` `usp_getItemDescNum` selects `tblAvatarItemDesc.fdItemNum AS itemdescnum`, `fdType AS type`, and `tblAvatarItemDescEx.fdSupplyItemDescNum AS supplyItemDescNum`, joining ItemDescEx on `fdItemNum = fdVirtualItemDescNum`. The current Server `ItemDataFromDatabase` fields/methods mirror these result columns and Type-3 supply selection. The public `arstacth/TalesLand_Server` DDL defines `tblAvatarItemDesc.fdItemNum` as its primary key and ItemDescEx with `fdVirtualItemDescNum` / `fdSupplyItemDescNum` as the composite primary key.
- The historical TalesLand SQL data has 2,227 ItemDescEx rows and all 2,227 `fdNum` values are distinct, despite no unique constraint on `fdNum` in that older DDL. This supports the Client's fdNum-keyed tree but is not proof of R188607 database uniqueness.

### Consequence for the Server Type155 evaluator

Required lookup chain:

`tblEmblemInfo.fdHiddenRank` -> `tblAvatarItemDescEx.fdNum` -> `fdVirtualItemDescNum` -> (Type-3 supply link) `fdSupplyItemDescNum` -> base `tblAvatarItemDesc.fdItemNum` / Server `m_iSupplyItemDescNum` -> Client/DB ItemNum key at descriptor `+0x1C`.

The current Server's `usp_getItemDescNum`-backed `ItemDataFromDatabase` model already provides virtual ItemDescNum -> supply ItemDescNum, but it does not expose the ItemEX `fdNum` -> virtual descriptor lookup as a separate index. A Type155 implementation therefore needs a proven `fdHiddenRank` -> ItemEX fdNum lookup before it can reuse the supply resolver. For Client resource semantics, keep reward `fdItemNum=41014` separate from lookup `fdHiddenRank=41013`. In the live SQL mirror row, the field carrying that lookup key is named `fdItemNum=41013`; do not map SQL `fdHiddenRank=1` to ItemEX.

R188607 DDL/data still required to verify ItemEX fdNum uniqueness, the base ItemDesc row for 76177, and exact current `usp_getItemDescNum` behavior. Historical public DB dumps are comparison evidence only.

Static Client disassembly, resource crosswalk, historical public SQL and current Server source only; no live DB or code change.

## 40. Public historical database comparison does not expose a Membership/PC Room owner

Read-only schema search of public comparison dumps:

- `arstacth/TR_SERVER_20210601/database/tr_game_db.sql` contains a `userstoragekeepingitem` table, but no obvious table or procedure named for MembershipItem, KeepItemList, PC Room, or Noblesse membership was found in the inspected schema/procedure ranges.
- `arstacth/TalesLand_Server/database/talesland_db.sql` exposes the base ItemDesc and ItemDescEx tables and related Emblem/Avatar schema, but the inspected dump contains no obvious Membership/PC Room/KeepItemList table or procedure name.
- The historical Server login burst's Membership serializer sends only an empty count (zero); it does not reveal a data source. The current branch's `Myroom_GetStorageKeepingList` and RoomServer storage-keeping handlers use a distinct storage-keeping packet/transaction path.

This is negative evidence from older public comparison databases only. It does not prove the R188607 database lacks a differently named Membership/PC Room source. It does reinforce that `userstoragekeepingitem` and storage-keeping transactions must not be repurposed as the +0xE88 membership catalog without a direct dataflow join.

No target source, SQL, opcode map, or runtime config changed.

## 41. Historical PC Room lucky-bonus placeholder has a body-width mismatch

The historical RawWire 7 serializer must not be copied into R188607 without correction/validation:

- Client RawWire 7 parser at `0x1406C7E67–0x1406C7E86` calls byte-read helper `0x1406BC2F0`, zero-extends the single byte, and stores it at `CNetClientManager+0x1F8`.
- Both current and historical Server `PacketWriter.Write(int)` implementations write exactly four bytes. Historical `LoginUnknownResponse2` calls `ns.Write(0)`, so its payload is Int32 zero (four bytes), then appends the trailing `last` sequence byte.
- The Client dispatch common epilogue at `0x1406E5A11` checks the packet reader's remaining byte count via `0x14076ABD0` and has a `Remain Packet. protocol=%s RemainSize=%d, PacketSize=%d type=%s` diagnostic. The RawWire 7 handler itself consumes only one payload byte; absent another consumer, the historical Int32 body leaves three payload bytes before the sequence byte.
- By contrast, historical PC Room item-info RawWire 6 `Fill(5)` matches the Client's one-byte selector + four-byte count parser, and Membership RawWire 430 Int32 count zero matches the Client's four-byte count parser.
- Therefore historical LoginUnknownResponse2 is not a proven correct RawWire 7 body. Its four-byte zero may have caused a remaining-packet diagnostic or relied on a different wrapper behavior; no packet capture/runtime test establishes which. Current stub also writes Int32 zero and discards `last`, and is not called by LoginProcess.

Do not send this stub or infer its body width from the historical implementation. Obtain a current RawWire 7 capture or authoritative serializer contract; if a zero-byte status is intended, the byte width and sequence handling must match the Client parser exactly.

Static disassembly and Server PacketWriter source comparison only; no code, SQL, packet map, build, DB runtime or Live Client test.


## 42. Independent R188607 binary scan: PC Room UI/resource context (2026-12-19)

The exact user-supplied executable was rematerialized and rechecked before this pass:

- File: `trgame_unpacked(1).exe`
- SHA-256: `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`
- Size: 50,590,720 bytes
- The hash matches the binary already recorded in the earlier Type155 milestones; this is a reinspection of the same R188607 artifact, not a new Client build.

A full printable-string scan confirms several distinct PC Room feature surfaces in this Client:

- Lobby guide/toggle UI: `PCRoomOnGuideDlg`, `gui/lobby/PCRoom_GuideDlg.gui`, `PcRoomOffBtn`, `PcRoomOnBtn`, and `gui/lobby/PcRoomBtnDlg.gui`.
- Shop classes in RTTI: `CTRShopDialogCategoryPCRoom`, `CTRShopDialogGoodsListPCRoom`, and `CTRShopDialogGoodsListPiecePCRoom`.
- Mission/bonus UI: `PcRoomCount`, `PcroomBuff`, `PcRoomBtn`, `NewMark_Pcroom`, and `MSG_MISSION_PCROOM_RESET_MENT` occur with the UserBook mission UI strings.
- Separate PC Room consumers/features: `MYROOM_PCROOM_ITEM_MSG`, `RENEWAL_SHOP_CATEGORY_NAME_PC_ROOM`, `PremiumPCRoomBonusKeepNet`, `MSG_PCROOM_TIME_ALM`, and `MSG_PCROOM_EXPIRATION`.

Interpretation boundary:

1. These strings establish that PC Room state is consumed by lobby toggle/guide UI, a dedicated shop category/list, mission counters/buffs, and MyRoom item messaging. They do **not** identify the two-DWORD RawWire 6 record's first field, the selector byte's exact business meaning, or the SQL table/procedure that owns the ItemNum list.
2. The nearby `PremiumPCRoomBonusKeepNet` string is in the fishing keep-net feature string region; do not treat it as the Type155 fallback-list source.
3. The existence of PC Room shop classes does not prove that the RawWire 6 list is the shop catalog. The packet's proven contract remains selector BYTE + count DWORD + (filter DWORD, ItemNum DWORD) records, with matching selector values filtered into Client +0xE78.
4. No matching authoritative Server query/sender has been found. Current `LoginUnknownResponse1` remains a five-zero-byte placeholder and current `LoginTrafficManager.LoginProcess` does not send it.

This narrows the Client feature-context search but does not close the PC Room data-provenance blocker. Next trace the lobby toggle/guide callback and the PC Room shop class initialization/request paths, then join any discovered Client state to the existing Server `usp_login(regpcroom)` result only after its live/starter definition is available.

Static binary string/RTTI inspection only. No production source, SQL, opcode mapping, runtime configuration, build, DB runtime, packet capture, or Live Client behavior was changed or tested.


## 43. PC Room lobby toggle control xrefs narrow the UI callback path (2026-12-19)

The R188607 executable SHA-256 remains `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`. A second disassembly pass resolved code references to the exact lobby toggle resource strings:

- `PcRoomOnBtn` at Client VA `0x141CE41B0` is referenced from `0x1401F3545`, `0x1401F4736`, `0x1401F4801`, `0x14123DC8D`, `0x141240296`, and `0x141240361`.
- `PcRoomOffBtn` at Client VA `0x141CE41A0` is referenced from `0x1401F35B6`, `0x1401F475F`, `0x1401F482A`, `0x14123DD04`, `0x1412402BF`, and `0x14124038A`.
- `PCRoomOnGuideDlg` at Client VA `0x141CE3FD0` is referenced from `0x1401F4965`, `0x141240300`, and `0x1412404C5` (plus nearby vectorized references at `0x1401F47A0` and `0x1412404C5`).

A method at `0x141240210` reads a supplied UI/control record, branches on its action argument, compares the supplied control name against the exact 11-character `PcRoomOnBtn` and 12-character `PcRoomOffBtn` strings, and then performs a lookup against an object reached through `this-0xDB8`. Its function address is installed as the first entry of a vtable pointer stored at object offset `+0xDD0` by constructor-like routine `0x14123BC10`. This establishes a concrete virtual UI-control handler path for the On/Off control names. Separate code at `0x14123DC8D` / `0x14123DD04` also constructs UI lookups using those names and passes them through UI state helpers.

Evidence boundary:
1. The code references and virtual slot establish UI-side control dispatch/state handling, not a Server request sender.
2. No packet writer, network event dispatch, RawWire opcode, or call to the PC Room fallback-tree writer `0x1415D04C0` was established from these sites.
3. The guide dialog references likewise do not yet prove which click/action opens the dialog or whether it triggers a server exchange.
4. The remaining next step is to identify the owner/type and caller contract for the `+0xDD0` virtual slot, then trace any outbound network action from the On/Off path. Keep the authoritative PC Room ItemNum query and selector-byte semantics open until that call path or live DB definition is found.

Static disassembly of the user-supplied R188607 executable only. No production source, SQL, opcode mapping, runtime configuration, build, DB runtime, packet capture, or Live Client behavior was changed or tested.


## 44. RTTI identifies the PC Room toggle virtual-handler owner as CTRLobbyUI (2026-12-19)

The previous section's vtable ownership uncertainty is narrowed by parsing the Microsoft RTTI Complete Object Locator immediately preceding the vftable at `0x141EFB478` (address normalized below):

- The vftable pointer installed at object offset `+0xDD0` by constructor-like routine `0x14123BC10` is `0x141EFB478`.
- Its preceding RTTI locator is at `0x141EFB470`; the locator's TypeDescriptor RVA resolves to Client VA `0x142965AA0`.
- The TypeDescriptor name is exactly `.?AVCTRLobbyUI@@`.
- The locator's offset field is `0xDD0`, matching the subobject offset where the constructor installs this vftable.
- Therefore the virtual method at `0x141240210` is the first virtual entry of a `CTRLobbyUI` subobject, and the On/Off name handling belongs to the Lobby UI class rather than an unidentified generic class.

The inspected body of `0x141240210` performs UI-control-name comparisons and UI-object lookup/state work; no packet writer or network send call appears in that method body. This strengthens the conclusion that the currently resolved On/Off path is Lobby UI control handling, but does not establish what a subsequent user click sends or whether another callback is registered elsewhere.

Next: trace the actual click/event binding for the `CTRLobbyUI` On/Off controls and inspect all outbound calls from that event path. Do not treat the UI handler itself as the PC Room ItemNum-list producer, and do not infer a RawWire opcode from its UI strings.

Static PE/RTTI and disassembly analysis only; no production code, SQL, opcode mapping, runtime configuration, build, DB runtime, packet capture, or Live Client behavior was changed or tested.


## 45. Keep-item storage ownership is a DB procedure result, not an Account KeepItemList cache (2026-12-19)

The AgentServer source path for the lobby/MyRoom storage-keeping list is now resolved:

1. `MyRoomHandle.Handle_GetStorageItemList` reads the list selector; selector `0` calls `ShopHandle.storage_getKeepingItemList(currentAccount.UserNum, out KeepList)`, then serializes the result with `Myroom_GetStorageKeepingList`.
2. `ShopHandle.storage_getKeepingItemList` executes stored procedure `usp_storage_getKeepingItemList(userNum)`.
3. The procedure returns two result sets. Result set 1 is mapped to `UserStorageItemAttr(uniqueNum, type, value)`. Result set 2 is mapped to `UserStorageItemInfo(uniqueNum, itemNum, dateTime)`.
4. The method excludes any storage row whose matching attributes contain `type == 2 && value == 1f`; remaining rows are appended to the outbound KeepList.
5. `Myroom_GetStorageKeepingList` serializes count followed by each row's `uniqueNum`, `itemNum`, `dateTime`, and a trailing zero field.

This proves the server's KeepList for this request is materialized from the database procedure on demand; the current `Account` class does not hold a corresponding persistent `KeepItemList` property. It does **not** prove that Type155's recursive predicate reads this storage list: no call edge from this MyRoom storage query to Mission/Emblem progress was found. Keep storage as a separately sourced ownership domain until an actual predicate/DB join is demonstrated.

## 46. Item descriptor to supplied ItemNum mapping is explicit in the server item catalog

The server loads `usp_getItemDescNum` into `ItemHolder.LoadItemInfo`. Each returned `itemdescnum` becomes `ItemDataFromDatabase.m_iItemDescNum`; the same row supplies `type` and `supplyItemDescNum`, with the latter stored as `m_iSupplyItemDescNum`.

The current `ItemDataFromDatabase` conversion contract is explicit:
- `getSupplyItemNum()`: type 1 returns 0; type 3 returns `m_iSupplyItemDescNum`; other types return `m_iItemDescNum`.
- `getRealItemNum()`: types 1, 2, and 4 return `m_iItemDescNum`; type 3 returns `m_iSupplyItemDescNum`; default returns `m_iItemDescNum`.

This confirms that type-3 virtual descriptors use their DB-provided supply descriptor as their real/supplied item number. It does not establish the separate Emblem `fdHiddenRank → ItemEX.fdNum → virtual descriptor` relation, nor prove which of these conversion helpers the Type155 client recursive predicate uses. Do not substitute a generic type-3 conversion for the missing Emblem metadata crosswalk.

## 47. Type155 server update path currently trusts client progress except the Type154 special case

Source trace of `Mission.Handle_UpdateMission` and `MissionHolder.UpdateByCondition` shows:
- `Handle_UpdateMission` validates that the mission and each condition ID exist, then passes the client-provided condition values to `UpdateByCondition`.
- For mission kind 15, `UpdateByCondition` only replaces the client value with a server query when the condition definition type is exactly 154. That special case reads `usp_IndividualRecordGetGame.fdDistance`, scales it by `/ 100`, and fails closed if the query fails.
- Other kind-15 condition types, including Type155, flow through using the client-provided `condition.Value` and are persisted by `mission_ConditionUpdateAchievedPoints`.
- `ConditionDBCheck` currently sends only condition types 12, 22, 26, 28, 37, 51, 75, 78, 94, and 113 to `usp_mission_ConditionDBCheck`; it does not include type 155.

This is a concrete server-side trust boundary/gap: Type155 has no corresponding server-authoritative override in the current kind-15 update path. It is not yet safe to implement the override because the Emblem/ownership resource crosswalk and recursive predicate semantics remain incomplete. Keep the client-supplied Type155 value untrusted; the next implementation should compute it from verified server-owned sources rather than adding a DB-check type by guesswork.

## 48. Existing PC Room item-info response is an empty fixed-length stub

`AgentServer.Packet.Send.LoginUnknownResponse1` writes `eServer_GET_PCROOMITEM_INFO` and then fills five bytes; it has no item list, ItemNum, or database lookup. The sibling `LoginUnknownResponse2` similarly returns a zero byte for `eServer_GET_PCROOMUSER_LUCKY_BONUS`.

No call site for `LoginUnknownResponse1` was established in the inspected `LoginHandle`, `LobbyHandle`, or `LoginTrafficManager` sources, and no matching PC Room request handler was found in the inspected AgentServer packet handlers. Thus the repo contains a named PC Room response stub, but not a proven implementation of the PC Room ItemNum source or the lobby On/Off request path. The client-side `CTRLobbyUI` handler established in sections 43–44 remains UI-only evidence.

Static source inspection only. No SQL procedure body was available in the checked-out repository payload, and no live DB/runtime/build/packet-capture/Live Client test was performed. No production source, packet layout, opcode mapping, or runtime configuration was changed.


## 49. ShopItemTable already exposes a real-descriptor resolver matching the Type-3 supply-link stage

A further source check found `ShopItemTable.getRealItemDataFromItemDescNum(int, out ItemDataFromDatabase)`:
- It first looks up the supplied descriptor key in `m_itemDescNumToItemData`.
- If the row has no `m_iSupplyItemDescNum`, or is type 4, it returns that row.
- Otherwise, it looks up `m_iSupplyItemDescNum` in the same item catalog and returns the resolved row.
- The resolved row's own `m_iItemDescNum` is therefore the supply descriptor key for a virtual row with a valid supply mapping.

This gives the Server an existing descriptor-level equivalent to the Client's Type-3 second-link traversal at +0xB0. It narrows the implementation gap: Type155 does not need a new generic Type-3 resolver if the verified Emblem fdNum -> virtual descriptor lookup can be added and the final base descriptor's numeric ItemNum/Server inventory key equivalence is proven. Do not assume this resolver alone implements the whole recursive predicate: it does not query EmblemInfo, does not enumerate ownership sources, and does not traverse membership/PC Room trees.

Source: `AgentServer/TRCommon/ShopItemTable.cs`, method `getRealItemDataFromItemDescNum` (current branch blob SHA `a06e21b3012af8865e7721390ca128feffb883ff`). Static source inspection only.


## 50. Important identifier-domain correction: Server resolver returns an ItemDescNum record, not proven Client ItemNum

A strict field-name and packet-layout audit narrows the claim in §§46 and 49:

1. `ItemHolder.LoadItemInfo` executes `usp_getItemDescNum`, reads its `itemdescnum` result column into local `num`, uses `num` as the dictionary key, and assigns it to `ItemDataFromDatabase.m_iItemDescNum`. The same row's `supplyItemDescNum` is stored in `m_iSupplyItemDescNum`.
2. `ShopItemTable.getRealItemDataFromItemDescNum` follows `m_iSupplyItemDescNum` as another key in the same `m_itemDescNumToItemData` dictionary and returns the resulting `ItemDataFromDatabase` row. It is a descriptor-catalog resolver; its return object exposes `m_iItemDescNum`, not a separate verified `ItemNum` field.
3. `GET_AVATAR_ITEMS_ACK` serializes `NetItemInfo.m_iItemDescNum` as the DWORD in each Avatar Item record. Client's Type155 fallback predicate, however, compares the linked ItemDescEx record's `+0x1C` value, explicitly named by the Client resource parser diagnostic as `ItemNum`, against the +0xE78/+0xE88 fallback trees.
4. The Server source therefore proves the Avatar inventory packet key is ItemDescNum and the catalog supply link is another ItemDescNum dictionary key. It does **not** by itself prove that either key is numerically equal to the Client ItemNum used by the fallback trees. Historical SQL cross-checks are comparative only and cannot close the current R188607 database mapping.

This supersedes any reading of §49 that treats the existing resolver as already proven to return the exact Client ItemNum domain. Reuse is still a candidate only after the current R188607 `usp_getItemDescNum` definition and its source columns are verified, and the relevant `tblAvatarItemDescEx`/base `tblAvatarItemDesc` rows establish the exact numeric equality. In particular, do not implement Type155 by comparing Client ItemNum directly to `NetItemInfo.m_iItemDescNum` or `m_iSupplyItemDescNum` solely because the values share an integer representation.

### Updated minimum crosswalk required before production implementation

`EmblemInfo.fdHiddenRank` -> `ItemEX.fdNum` -> `ItemEX.fdVirtualItemDescNum` -> `ItemEX.fdSupplyItemDescNum` -> base descriptor row -> Client ItemNum (+0x1C) -> Server Avatar inventory key (`NetItemInfo.m_iItemDescNum`).

Every edge must be demonstrated against the active R188607 resource/schema/data, not inferred from matching names or integer values. The current checked-in repository still lacks the main-game SQL payload (the 175,143,181-byte LFS object is not present as SQL text), so this is a schema/data blocker. No production source, SQL, opcode, packet layout, runtime config, build, DB runtime, packet capture, or Live Client behavior was changed/tested.


## 51. Exact Server producer for the Client Type155 Avatar-item cache identified

The R188607 Server's inbound Client request path that produces the Avatar-item records consumed by the Client Type155 predicate is now traced:

1. `ItemHandle.Handle_GetAvatarItems` reads the requested Character WORD and Position DWORD, performs expired-item refresh, then calls `getCharacterAvatarItem(User, charid, position, last)`.
2. On the first receive (`User.isRecvAllofCharItem == false`), the method deliberately widens the query to `charid=-1, position=-1`, so the initial response loads the full character-item set rather than only the requested subset.
3. It executes `usp_getCharacterAvatarItem(usernum, pcharacter, position)`. Each result row is mapped to `NetItemInfo`: `itemdescnum`, `character`, `position`, `kind`, `count`, `exp`, `using`, `gotDateTime`, and optional `expireTime`.
4. Rows are grouped by character. The method separately calls `GetOwnedCharacterIds(userNum)`, whose visible SQL derives character IDs from `tblAvatarUserCharacter` joined to `EssenAvatarItemCPKRef` and `tblAvatarItemDesc`; rows are filtered against that owned-character set before `GET_AVATAR_ITEMS_ACK` is sent.
5. `GET_AVATAR_ITEMS_ACK` serializes the `NetItemInfo.m_iItemDescNum` field as the DWORD in the Client's 0x24-byte record. This is the exact Server path feeding the Client Avatar-item cache used by the Type155 Type-3 ownership leaf.

This narrows the authoritative inventory-source boundary to `usp_getCharacterAvatarItem` and the associated item rows, rather than the separate `usp_getActiveFuncItem` functional-item refresh or MyRoom storage list. The C# call contract and result-column mapping are confirmed; the SQL body, underlying tables/joins, duplicate behavior, and whether `itemdescnum` equals the Client ItemNum (+0x1C) remain unverified. A prior DB traffic text artifact contains a `SHOW CREATE PROCEDURE usp_getCharacterAvatarItem` request and a CALL with `(1,-1,-1)`, but not the returned CREATE body, so it cannot close that gap.

Next: obtain the actual active R188607 `SHOW CREATE PROCEDURE usp_getCharacterAvatarItem` and relevant table definitions, then compare a controlled known Emblem 155 row through `fdHiddenRank=41013 -> ItemEX fdNum -> virtual/supply descriptor -> base ItemNum` against the `itemdescnum` emitted by this procedure. Only this comparison can settle whether the current Avatar inventory path already uses the Client Type155 ItemNum domain or needs an explicit conversion.

Static Server source inspection plus prior SQL traffic-text inspection only. No SQL procedure body was recovered or executed; no production source, SQL, opcode, packet layout, runtime config, build, DB runtime, packet capture, or Live Client behavior was changed/tested.


## 52. Corrected ItemNum-to-Avatar-inventory bridge: existing DB evidence was already available

The uncertainty stated in §§50–51 was too broad because it did not incorporate the user's previously supplied live SQL artifacts and the current `ItemHolder` CPK fill path. The following evidence narrows that gate:

1. Current `ItemHolder.EnsurePackedItemCpkRef()` runs `INSERT IGNORE INTO EssenAvatarItemCPKRef (fdItemNum, fdChar, fdPos, fdKind) SELECT fdItemNum, IFNULL(fdCharacter,0), IFNULL(fdPosition,0), IFNULL(fdItemKind,0) FROM tblAvatarItemDesc`. This directly seeds the CPK reference key from `tblAvatarItemDesc.fdItemNum`.
2. Current `ItemHolder.LoadItemInfo()` reads `usp_getItemDescNum.itemdescnum` into `num`, uses it as the item-data dictionary key and assigns it to `ItemDataFromDatabase.m_iItemDescNum`. The same row supplies type and supply descriptor key.
3. User-supplied `usp_myRoomGetCharacterSetting` directly compares `tblAvatarUserCharacter.fdItemDescNum = EssenAvatarItemCPKRef.fdItemNum` for the character's base item. This is a concrete equality between inventory `fdItemDescNum` and the CPK `fdItemNum` key, not a hypothetical mapping.
4. User-supplied `usp_getCharacterAvatarItem` reads the union of `tblAvatarUser` and `tblAvatarUserCharacter`, joins `EssenAvatarItemCPKRef` by the inventory ItemDescNum, and returns the inventory ItemDescNum together with CPK character/position/kind. The current C# maps that result to `NetItemInfo.m_iItemDescNum` and serializes it into `GET_AVATAR_ITEMS_ACK`.
5. Client resource parsing explicitly labels base descriptor DWORD `+0x1C` as `ItemNum`. Current Server's CPK reference uses the base `tblAvatarItemDesc.fdItemNum` value. Combined with the direct inventory equality above and the historical `usp_getItemDescNum` projection (`tblAvatarItemDesc.fdItemNum AS itemdescnum`), the strongest supported mapping is that the Avatar cache key already occupies the Client ItemNum numeric domain. No duplicate ItemNum field or second inventory key should be introduced.

**Corrected conclusion:** the generic Client ItemNum vs Server Avatar inventory key is no longer the main blocker. Treat `NetItemInfo.m_iItemDescNum` as the existing candidate/bridge key for the ordinary Avatar-inventory leaf, with the above live SQL/C# evidence. Keep the narrower remaining checks: verify the exact current R188607 `usp_getItemDescNum` projection if it differs from the historical projection, read the base `tblAvatarItemDesc` row for descriptor key 76177 to settle the Emblem 155 linked ItemNum, and validate type-3/count/expiry behavior. The exact active ItemDescEx row/uniqueness and auxiliary KeepItemList/PC Room producers remain separate tasks.

**Important correction to §51:** the user's Dec 18 SQL artifact did include the complete `usp_getCharacterAvatarItem` definition. Its body is summarized in the crosswalk report §§16–17: `tblAvatarUser UNION tblAvatarUserCharacter`, joined to `EssenAvatarItemCPKRef` by ItemDescNum. Therefore the older sentence in §51 claiming that only a SHOW CREATE request/call trace existed is superseded. The stored-procedure body was supplied as text, not executed against the database in this investigation.

Evidence sources: current branch `ItemHolder.cs` blob `672927467194adac3992a1f4d83627efb2769574`; current `ItemHandle.cs` blob `5a2af748a7bcc32b1a73d6c0bfb2eaf5c04ed286`; current `GET_AVATAR_ITEMS_ACK.cs` blob `e9aa78169921d03ba407f4547115c4e3c6e609cb`; user-supplied SQL artifacts `ข้อความที่วาง (1)(20261212-064400).txt` (`usp_myRoomGetCharacterSetting`) and Dec 18 Emblem/Avatar procedure output (`usp_getCharacterAvatarItem`). Static source and supplied-SQL review only; no SQL execution, build, or live-client test was performed.


## 53. Client ItemDescEx link keys resolve directly in the base ItemDesc ItemNum tree (2026-12-19)

A fresh disassembly pass of the same R188607 executable closes the remaining generic descriptor-key vs ItemNum uncertainty for the Emblem 155 Type-3 link:

1. `tblAvatarItemDescEx.txt` parser is at `0x140CC02E0`. During row parsing it converts the linked descriptor key into `EDI` (`0x140CC0C57–0x140CC0C8D`), searches the base ItemDesc tree owned at manager `+0x20` using node key `[node+0x20]` (`0x140CC0CE2–0x140CC0D2D`), and, when found, attaches that base descriptor object at the current ItemDescEx record's `+0xB0` (`0x140CC0EF7–0x140CC0F11`). The linked pointer is therefore not an arbitrary SQL value: it is a key resolved in the Client's base `tblAvatarItemDesc` tree.
2. The base resource path is exactly `script\\ClientItemInfo\\tblAvatarItemDesc.txt` (VA `0x141D86680`). Its loader/parser around `0x140CC3430` parses the base row and converts the key token to a DWORD (`0x140CC388E–0x140CC3905`); that DWORD is the ordered-tree key compared against `[node+0x20]` (`0x140CC3905–0x140CC3943`). The corresponding Client diagnostic string is `CClientItemList::_loadItemDesc duplication!!! itemNum=[%d]` (VA `0x141E80388`), identifying the base ItemDesc tree key as ItemNum. Separately, the ItemDescEx parser diagnostic explicitly names descriptor `+0x1C` as ItemNum (`0x140CC0E80–0x140CC0E8A`, string at VA `0x141E81318` is the format diagnostic; the prior report §31 retains the field-label evidence).
3. Therefore the ItemDescEx `fdVirtualItemDescNum` / `fdSupplyItemDescNum` values are keys into the base ItemDesc tree whose key domain is Client ItemNum. For Emblem row 155 (`fdHiddenRank=41013`), ItemEX row `fdNum=41013` has virtual key `76183` and supply key `76177`; the Type-3 `+0xB0` linked descriptor is resolved by the supply key, so **76177 is the linked base ItemDesc ItemNum used by the Client predicate**, not a further opaque descriptor number that needs another unrelated conversion.
4. Server-side alignment is already present: `ItemHolder.LoadItemInfo` stores the `usp_getItemDescNum.supplyItemDescNum` value as `m_iSupplyItemDescNum`, and `ShopItemTable.getRealItemDataFromItemDescNum` resolves that key in the same item catalog. The supplied SQL direct equality and `usp_getCharacterAvatarItem` join from §52 tie inventory `fdItemDescNum` to `EssenAvatarItemCPKRef.fdItemNum`, which is seeded from base `tblAvatarItemDesc.fdItemNum`. The Server's supply descriptor key therefore aligns with the Client ItemNum key for this chain; no extra ItemNum translation property/table should be invented.

**Corrected conclusion:** close the generic ItemNum-vs-ItemDescNum gate for the Emblem 155 Type-3 supply path at source level. The concrete Client key is `76177`; Server `m_iSupplyItemDescNum` is the existing corresponding catalog key and the Avatar inventory key is already tied to the base `fdItemNum` namespace. Remaining Type155 work is the exact recursive ownership/count semantics and the two fallback-set producers/data sources (+0xE88 KeepItemList and +0xE78 PC Room), not another global ItemNum mapping exercise.

Evidence: exact R188607 binary SHA-256 `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`; static disassembly ranges above; resource crosswalk §39; current Server source `ItemHolder.cs` / `ShopItemTable.cs`; user-supplied SQL crosswalk in §52. No DB query was executed, no production source/SQL/opcode/config was changed, and no build/runtime/live-client test was performed.


## 54. Exact Type155 ownership leaf and fallback order (2026-12-19)

A fresh disassembly of `0x140CB7B10` and its leaf helpers now narrows the remaining implementation work:

- `0x140CB7B10` first branches on descriptor type at `+0x20`. Type 4 traverses the child pointer vector `[+0xD0,+0xD8)` recursively; a child that returns true contributes success only when that child descriptor's byte `+0x56` is zero (`0x140CB7B50–0x140CB7B76`). Do not discard the `+0x56` filter when implementing package/group recursion.
- For the non-Type-4 path, the routine checks the descriptor's special `+0x138` path, and for Type 3 it follows the linked descriptor pointer at `+0xB0`; a missing link fails the predicate (`0x140CB7C1E–0x140CB7C2E`). The `+0x138` branch is a separate auxiliary tree family and must not be conflated with the two ItemNum fallback maps.
- The normal Avatar ownership leaf calls through `0x1412889F0` / `0x141288B00`. `0x141288B00` resolves the descriptor key in the base ItemDesc tree, follows another Type-3 `+0xB0` link when present, and looks up the item in the per-character Avatar Item cache. It checks the returned ItemInfo count at `+0x1A` (`0x141288BB9–0x141288C06`). The character selector and linked descriptor ItemNum are passed separately; do not reduce this to an account-wide `COUNT(DISTINCT ItemNum)` without preserving character matching and count rules.
- Only when the ordinary Avatar cache path does not find an owned item, and manager byte `+0xE70` is clear, the Client checks fallback tree `+0xE78` first (`0x141288A80`) and then `+0xE88` (`0x141288AC0`). Either hit succeeds; the two are OR fallbacks, not two required conditions (`0x141288C0C–0x141288C2D`). Both are keyed by the linked descriptor ItemNum. The `+0xE88` set is the KeepItemList membership-item set (the `CKeepItemList::deleteMembershipItem` diagnostic); `+0xE78` is the PC Room item set from the RawWire 6 population path.
- Current R188607 Server source audit still has no active sender/producer for either fallback list. Therefore, for the current Server implementation, the effective path is the ordinary `usp_getCharacterAvatarItem` Avatar cache; the two fallback sets are not server-populated. This is a source-level conclusion, not a live Client observation. If membership/PC Room support is later enabled, their producers must be added and the same ItemNum membership checks included.

**Implementation consequence:** the server-side Type155 calculation should consume the same per-character Avatar item records that `ItemHandle.getCharacterAvatarItem` currently reads from `usp_getCharacterAvatarItem`, preserve descriptor character and count/expiry semantics, and evaluate the Emblem/ItemDescEx links. Extract the inventory read/mapping into a reusable read-only service instead of copying a second, potentially divergent SQL mapping. Preserve type-4 child recursion and `+0x56` filtering wherever the active Emblem rows reach that branch. Do not add new SQL tables or a second ItemNum mapping.

Evidence: R188607 executable SHA-256 `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`; disassembly ranges above; current `ItemHandle.cs` lines 819–944; existing reports §§5, 10, 19, 25–28, 53. Static analysis only; no production source/SQL/opcode/config change, no build, no DB execution and no live-client verification.


## 55. Emblem metadata source is a Client mission resource; Server mirror is currently absent

The same R188607 binary contains the exact Client resource paths:

- `script/mission/tblEmblemInfo.txt`
- `script/mission/tblEmblemPositionInfo.txt`
- `script/mission/EssenEmblemMissionInfo.txt`

It also contains `CTREmblemManager::loadEmblemInfoFile`. The Type155 helper `0x14104B110` iterates the EmblemInfo record vector, reads each record's hidden-rank/ItemDescEx key at `+0x3C`, resolves that key in the ItemDescEx tree, requires the ItemDescEx record to be Type 3 with a non-null `+0xB0` supply descriptor, then calls the recursive ownership predicate with that linked base ItemDesc pointer. The helper appends each EmblemInfo record whose predicate succeeds; the caller consumes the resulting vector/count. This confirms the Type155 total is a count of EmblemInfo records whose linked supply descriptor is owned, not the number of raw inventory rows.

Current Server-side evidence:

- The current branch has no tracked copies of the three Client mission resource files and no `EmblemInfo`/`EmblemPositionInfo` loader in `MissionHolder`.
- The DB procedure-name artifact lists `usp_emblem_GetEmblemInfo`, `usp_emblem_GetEmblemUserInfo`, and `usp_mission_LoadEmblemMissionInfo`, but the current Server C# does not call these procedures. `UnknownHandle.Handle_FF6602` / `Handle_FF6802` still return fixed Emblem Event/User Info ACK payloads.
- Do not assume `usp_mission_LoadEmblemMissionInfo` is the `tblEmblemInfo` mirror: the Client loads `EssenEmblemMissionInfo.txt` separately from `tblEmblemInfo.txt`. Their purposes and output columns must be confirmed from the live definitions.

**Narrow DB blocker:** to implement the authoritative EmblemInfo enumerator without inventing columns or importing stale data, inspect the current R188607 definitions of `usp_emblem_GetEmblemInfo` and `usp_mission_LoadEmblemMissionInfo` (and, if those procedures do not expose the static rows, `SHOW CREATE TABLE tblEmblemInfo` plus `tblAvatarItemDescEx`). The existing Type155 ownership leaf and ItemNum key are now source-traced; the remaining unknown is the authoritative Server-side source/shape of the EmblemInfo row vector. The full 175 MB DB dump remains a Git LFS pointer in the repository, not a readable SQL payload.

Evidence: R188607 executable SHA-256 `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`; strings `script/mission/tblEmblemInfo.txt`, `script/mission/tblEmblemPositionInfo.txt`, `script/mission/EssenEmblemMissionInfo.txt`, `CTREmblemManager::loadEmblemInfoFile`; Client helper `0x14104B110`; current branch tree and `MissionHolder.cs`; stored-procedure name list from the user's prior DB export. No DB execution/build/live-client test.


## 56. R188607 live Emblem SQL schema correction (2026-12-19)

The user supplied the live R188607 definitions of `usp_emblem_GetEmblemInfo`, `tblEmblemInfo`, and `tblAvatarItemDescEx`. These definitions materially correct the earlier field-name attribution in §§4/55:

- `tblEmblemInfo.fdHiddenRank` is `tinyint(1)`, while `fdItemNum` is `int(11)`. A value such as 41013 cannot be stored in signed MySQL `TINYINT` (range -128..127). This is a schema mismatch, but it does not by itself disprove the Client resource field label: the Client loads `script/mission/tblEmblemInfo.txt`, not this SQL table. The Client record copy routine `0x1410453C0` copies a DWORD at +0x3C, and evaluator `0x14104B1A2` reads that same DWORD. The resource/parser column mapping must be proven independently; do not relabel it `fdItemNum` from SQL DDL alone.
- The Client code at `0x14104B1A2` reads a DWORD from the Emblem record's data pointer at +0x3C and uses it as the key into the ItemDescEx registry. `tblEmblemInfo.fdItemNum` is a separate 32-bit DB field returned as `itemNum`; the The live DB row supplied later confirms Emblem 155 `fdItemNum=41013`, matching Client lookup key 41013 and ItemDescEx `fdNum=41013` (see §57). The old 41014 crosswalk value is superseded.
- `usp_emblem_GetEmblemInfo` returns `fdItemNum AS itemNum`, but does not return `fdHiddenRank`. It supplies the DB `fdItemNum` field only; it does not supply the Client resource's 41013 lookup value based on current evidence.
- `tblAvatarItemDescEx` has composite primary key `(fdVirtualItemDescNum, fdSupplyItemDescNum)`. `fdNum` is neither a primary key nor declared unique, and it has no dedicated index in the supplied DDL. A server loader must not assume one row per `fdNum`; it must detect zero/multiple matches and fail closed or preserve the Client's actual selection semantics once proven.
- The ItemDescEx schema confirms `fdHasExpireTime`, `fdExpireMinute`, and `fdCount` are catalog metadata, not proof of runtime inventory expiry/count semantics by themselves.

Immediate verification query for the concrete Emblem 155 row (one result row if unambiguous; multiple rows expose duplicate ItemEX keys):

```sql
SELECT e.fdNum AS emblemNum, e.fdHiddenRank AS dbHiddenRank,
       e.fdItemNum AS dbItemNum, x.fdNum AS itemExNum,
       x.fdVirtualItemDescNum, x.fdSupplyItemDescNum,
       x.fdHasExpireTime, x.fdExpireMinute, x.fdCount
FROM tblEmblemInfo e
LEFT JOIN tblAvatarItemDescEx x ON x.fdNum IN (41013, e.fdItemNum)
WHERE e.fdNum = 155;
```

Keep SQL `fdHiddenRank=1` separate from the 32-bit lookup key: the live Emblem 155 row confirms SQL `fdItemNum=41013 -> ItemDescEx.fdNum=41013` (see §57). The previous 41014 note is superseded. No production code/build/runtime test was performed in this milestone. No production code/build/runtime test was performed in this milestone.


## 57. Live Emblem 155 row confirms SQL fdItemNum bridge (2026-12-19)

The user executed the §56 query against the active R188607 database and returned exactly one row:

| emblemNum | dbHiddenRank | dbItemNum | itemExNum | virtual | supply | hasExpire | expireMinute | count |
|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 155 | 1 | 41013 | 41013 | 76183 | 76177 | 0 | 0 | 100 |

This resolves the earlier apparent mismatch for Emblem 155:
- SQL `tblEmblemInfo.fdHiddenRank=1` is a small flag, not the ItemDescEx lookup key.
- SQL `tblEmblemInfo.fdItemNum=41013` matches `tblAvatarItemDescEx.fdNum=41013` and the Client evaluator's 32-bit lookup key 41013. Therefore for Emblem 155 the SQL bridge is `fdItemNum -> ItemDescEx.fdNum`; the prior report note that SQL `fdItemNum` was not 41013 (and the stale resource crosswalk value 41014) is superseded and must not be used.
- ItemEX resolves virtual key 76183 and supply key 76177; Client Type-3 link resolves the supply descriptor as the base ItemNum.
- The query returned one matching row for key 41013. This establishes no duplicate in this particular result, but does not establish global uniqueness of ItemDescEx.fdNum because the DDL still has no unique index on it.
- Catalog metadata is `fdHasExpireTime=0`, `fdExpireMinute=0`, `fdCount=100`; runtime inventory count/expiry semantics still come from the Client ownership leaf and Server Avatar inventory result, not these catalog values alone.

The live Emblem 155 SQL-to-Client key bridge is now confirmed for this row. Next obtain the full result set from `CALL usp_emblem_GetEmblemInfo();` (or equivalent SELECT from `tblEmblemInfo`) and validate that each returned `itemNum` has exactly one ItemDescEx `fdNum` row before implementing the Emblem enumerator. Do not request the three DDL definitions or repeat the single-row query.


## 58. Emblem 155 SQL-to-Client key mapping confirmed (2026-12-19)

The user executed the §56 focused query and returned:

| emblemNum | dbHiddenRank | dbItemNum | itemExNum | virtual | supply | hasExpire | expireMinute | count |
|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 155 | 1 | 41013 | 41013 | 76183 | 76177 | 0 | 0 | 100 |

Interpretation, reconciling the live SQL schema with the Client resource:
- SQL tblEmblemInfo.fdHiddenRank=1 is a TINYINT flag; it is not the lookup key.
- SQL tblEmblemInfo.fdItemNum=41013 is the 32-bit field that matches both ItemDescEx fdNum=41013 and the DWORD read by the Client Type155 enumerator at EmblemInfo record data +0x3C.
- The Client resource script/mission/tblEmblemInfo.txt labels its corresponding DWORD at +0x3C as fdHiddenRank; this is a separate resource schema/column mapping, not SQL tblEmblemInfo.fdHiddenRank.
- Client resource reward fdItemNum=41014 is a distinct field and must not be substituted for the ItemDescEx key.
- ItemDescEx resolves fdVirtualItemDescNum=76183 and fdSupplyItemDescNum=76177; the Type-3 linked descriptor resolves through supply key 76177 to the base ItemDesc ItemNum used by the recursive predicate.

Therefore the Emblem 155 cross-source bridge is now confirmed: SQL fdItemNum=41013 -> Client resource DWORD key 41013 -> ItemDescEx fdNum=41013 -> linked supply ItemNum 76177. This corrects the prior §56/§57 wording that treated the SQL fdItemNum and Client resource key as unrelated. The SQL fdHiddenRank=1 and Client resource fdHiddenRank=41013 are not the same schema field despite sharing a label.

The returned result proves one matching ItemDescEx row for Emblem 155 only. It does not prove global uniqueness of fdNum, nor validate every Emblem catalog row. fdCount=100 and no-expiry metadata are ItemDescEx catalog properties; they do not replace runtime Avatar inventory count/expiry semantics.

Next: validate all itemNum values returned by CALL usp_emblem_GetEmblemInfo() against ItemDescEx with duplicate/missing detection; then proceed to shared Avatar inventory service and authoritative recursive evaluator. No production C# changes, build, DB write, or live-client test occurred in this evidence update.

## 59. Non-Type-4 +0x138 auxiliary predicate branch narrowed by fresh disassembly (2026-12-19)

A fresh direct disassembly of the uploaded R188607 executable SHA-256 `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4` rechecked `0x140CB7B10` and its auxiliary-map initializer. This adds control-flow detail but does not identify the gameplay/resource owner of the auxiliary maps.

- The Type-4 branch is evaluated first and returns success when any recursive child succeeds and that child's base ItemDesc byte `+0x56` is zero (`0x140CB7B22–0x140CB7B93`, success epilogue `0x140CB7FD3`).
- For non-Type-4 descriptors, a non-null pointer at descriptor `+0x138` takes a separate auxiliary-map branch before the normal `+0xB0` linked-descriptor recursion (`0x140CB7BA4–0x140CB7D43`). This is not the PC Room `+0xE78` or KeepItemList `+0xE88` fallback.
- Within that branch, the pointed record's DWORD at `+0x04` is compared with constant `0x438`. On equality, the code initializes/accesses the bundle rooted at `0x142B43F60`, searches a descriptor-keyed tree using the current descriptor DWORD `+0x1C`, requires the found value to be Type 3 with non-null `+0xB0`, and then performs a second lookup in the bundle's sub-tree at offset `+0x30`, keyed by a byte from that linked descriptor (`0x140CB7BBA–0x140CB7C6F`).
- When the pointed record's DWORD `+0x04` is not `0x438`, the code instead checks the primary tree exposed by the same bundle, using the current descriptor DWORD `+0x1C`; it also checks the bundle's initialized/enabled byte before searching (`0x140CB7C7C–0x140CB7D07`). The exact record semantics and gameplay meaning of this map remain unknown.
- If the auxiliary branch does not succeed, control continues into the descriptor's `+0xB0` linked/vector path (`0x140CB7D3B` onward). Thus the auxiliary result is an additional success path, not a replacement for the normal ownership path.
- If `+0x138` is null, the routine has another special gate using descriptor DWORD `+0x4C` and WORD `+0x02` (constant `0x00C8`) before selecting the ordinary Avatar-cache lookup helpers (`0x140CB7D09–0x140CB7D38`). These flags are still unnamed and must not be translated into Server rules by guesswork.

The auxiliary bundle initializer `0x14128B8D0` allocates four separate tree headers at bundle offsets `+0x00`, `+0x18`, `+0x30`, and `+0x40` (global addresses `0x142B43F60`, `0x142B43F78`, `0x142B43F90`, and `0x142B43FA0`). This confirms a four-tree bundle; it does not establish that all four trees are populated or used by Type155. The `0x438` branch directly consults the `+0x30` tree; the alternate branch consults the primary tree.

Boundary / next proof:
- Keep this branch separate from `+0xE78` and `+0xE88`; no SQL table, Server producer, or resource name has yet been tied to the auxiliary bundle.
- Trace all xrefs/population paths for the four bundle trees and identify the resource/manager that writes their entries. Map the `0x438` record field and the descriptor `+0x4C` / WORD `+0x02` gate before deciding whether these branches can be active for the Type-102 Emblem candidates.
- Do not add an inventory-only Type155 implementation while this path's applicability to active Emblem descriptors remains unknown.

Verification: direct `llvm-objdump` disassembly of the uploaded binary at `0x140CB7B10–0x140CB7FE2` and `0x14128B8D0–0x14128B9F8`. Static binary analysis only; no production code/SQL changes, no DB execution, no build, and no live Client test.


## 60. Cross-callers of the +0x138 auxiliary bundle expose additional lookup semantics (2026-12-19)

The full disassembly xref scan found additional consumers of the same bundle accessor `0x14128B8D0`. These callers do not identify the underlying gameplay owner, but they show that the bundle is shared by more than the Type155 recursive predicate.

- Helper `0x14128C360` checks the bundle's enabled byte at `+0x10`, iterates the primary linked list, and counts records whose DWORD at record `+0x30` equals the supplied key. The count is returned as an integer. It is called by several independent sites, including `0x1405AD6F8`; the caller passes the current descriptor ItemNum from `+0x1C`. This is not a boolean inventory lookup and must not be replaced with one.
- Helper `0x14128C690` is another consumer of the bundle's primary list. For each entry it looks up the entry's DWORD `+0x30` in a separate global tree rooted at `0x14298A300`; when the result resolves to a Type-3 descriptor with non-null `+0xB0`, it follows that link and checks whether its `+0x138` record exists and has DWORD `+0x04 == 0x3F2`. It returns true on the first matching entry. Observed callers include `0x14040E894`, `0x140E0EEAA`, `0x140F0B412`, `0x14133717F`, and `0x14169C6ED`.
- The Type155 predicate's `0x438` branch is therefore one consumer of a broader auxiliary descriptor/map family. The `0x3F2` comparison is observed in a separate helper and is not evidence that Type155 should also test `0x3F2`.
- The cross-reference scan found numerous calls to the bundle initializer/accessor, but no direct resource path or authoritative Server DB producer was established. The separate tree at `0x14298A300` also remains unnamed.

Next:
- Inspect the call-site callers and the population path that inserts primary-list records; specifically determine what the record DWORD `+0x30` represents and whether the values are Emblem-related, character-related, or a broader item metadata catalog.
- Keep the known `0x438` and `0x3F2` checks separate until their source structures and call-site purposes are proven.
- No Type155 production implementation should consume this auxiliary bundle until its membership/eligibility semantics and active Emblem applicability are resolved.

Verification: direct `llvm-objdump` xref scan and disassembly of `0x14128C360`, `0x14128C690`, plus caller sites. Static binary analysis only; no production code/SQL changes, DB execution, build, or live Client test.


## 61. Shared Server Avatar inventory reader extracted without changing packet policy (2026-12-19)

A narrow Server refactor now makes the existing per-character Avatar inventory read reusable by a future authoritative Type155 evaluator.

Added `AgentServer.Database.CharacterAvatarItemRepository.LoadCharacterAvatarItems(userNum, character, position)`:
- Calls the existing `usp_getCharacterAvatarItem` procedure with the same three parameters: `usernum`, `pcharacter`, and `position`.
- Preserves the exact existing `NetItemInfo` projection: ItemDescNum, character, position, kind, count, exp, using flag, got timestamp, nullable expire timestamp, and `m_bHasExpireTime`.
- Groups returned rows by `m_character`, matching the previous `ItemHandle.getCharacterAvatarItem` dictionary shape.

The existing `ItemHandle.getCharacterAvatarItem` now delegates only the DB read/mapping to this repository. It still owns:
- first-request full inventory behavior (`isRecvAllofCharItem`);
- `GetOwnedCharacterIds` filtering and requested-character inclusion;
- empty ACK behavior;
- 1,630-item page splitting and start-index calculation;
- `GET_AVATAR_ITEMS_ACK` serialization.

The new source file is included in `AgentServer.csproj`. A source acceptance script was added at `tools/tests/type155_avatar_inventory_repository_acceptance.js`. Equivalent in-tool source assertions passed for procedure/parameter/field preservation, expiry handling, handler delegation, packet-policy retention, and project inclusion. The committed Node script itself has not been executed.

Boundary: this is a behavior-preserving data-access extraction only. It does not implement Type155, alter SQL, infer expiry/count ownership semantics, or add any new packet path. No C# build, DB runtime, or live Client test has been performed. Before the Type155 evaluator consumes this repository, validate the stored-procedure output against a live account with representative items across multiple characters and expiry/count states.


## 62. Corrected authoritative R188607 resource location (2026-12-19)

The exact Client resource source for this investigation is the user's research repository:
`https://github.com/Vaelith7K/TalesRunner-R188607-Server-Research`

The repository tree confirms these exact R188607 resources:
- `script/clientiteminfo/tblavataritemdesc.txt` — 60,536,284 bytes; Git blob `cf0cca0a8ff569c4d12c6db1e54141f198caa9d3`.
- `script/clientiteminfo/tblavataritemdescex.txt` — 4,668,280 bytes; Git blob `fc51cef7123a7fdd398a7faf2b7c05a3e6ae8b92`.
- `script/mission/tblembleminfo.txt` — 645,430 bytes; Git blob `a4a0a507f4f5c273006143832a92ee942dcaed91`.
- `script/mission/essenemblemmissioninfo.txt` — 10,188 bytes; Git blob `c4c8143192a587845e238896a1708f449f85f877`.

This corrects the prior statement that the resource could not be found in the user's materials: the previous search only checked ChatGPT Library and did not consult the known R188607 Research repository. That negative conclusion is withdrawn. The repository is now the authoritative source for subsequent exact-resource work.

The large ItemDesc resource is UTF-16 encoded and its full content exceeds the connector's single-response size limit. A short line-range/base64 probe exposed the beginning of the header but was insufficient to recover positional column 20 in full. Therefore the human-readable name of base ItemDesc token index 20 remains unverified; do not guess it. Next use the known repository blob and a bounded retrieval/extraction method to recover the full header and representative base rows, then map Type4 child eligibility byte +0x56 against exact R188607 rows.

No Server code or SQL changed in this correction. This is a source-of-truth and research-continuity correction.


## 63. Shared Avatar inventory repository source review (2026-12-19)

A read-back audit of the current branch reviewed `CharacterAvatarItemRepository.cs`, the extracted caller in `ItemHandle.cs`, `MySqlCommandHelper.cs`, the project compile item, and the source acceptance script.

- The repository owns the same `usp_getCharacterAvatarItem` command and parameters `usernum`, `pcharacter`, and `position`; it maps `itemdescnum`, `character`, `position`, `kind`, `count`, `exp`, `using`, `gotDateTime`, and nullable `expireTime` to `NetItemInfo`.
- `ItemHandle.getCharacterAvatarItem` now delegates to the repository while retaining request normalization, owned-character filtering, the initial empty ACK, page splitting, and packet serialization in the handler.
- `AgentServer/AgentServer.csproj` explicitly compiles `AgentServer.Database\\CharacterAvatarItemRepository.cs`; the source acceptance test's expected project include path matches the actual project entry.
- The repository uses the existing `MySqlCommandHelper` implementation; its `GetDateTime` and `IsDBNull` paths resolve result columns by name. No new SQL projection or transaction was introduced by the extraction.
- This is a source review only. The Node acceptance script was not executed, the C# solution was not built, and no DB or Client test was run. Do not mark the repository refactor runtime-verified.

No Type155 evaluator is present yet. The exact R188607 base ItemDesc header/column-20 name and complete Type4 child graph remain blocked on obtaining the full UTF-16LE blob bytes; connector line probes are truncated. No production behavior changed in this review.


## 64. Withdrawn resource-download pipeline (2026-12-19)

The initial attempt to overcome the connector's bounded-text limitation introduced:
- `tools/research/type155_itemdesc_crosswalk.js`
- `.github/workflows/r188607-type155-resource-crosswalk.yml`

The workflow explicitly downloaded the Client resource files from the separate R188607 Research repository into a runner workspace, then attempted to publish derived artifacts. This approach is withdrawn. The Client resource repository is an inspection/reference source only; its game files are not to be copied, downloaded into the Server repository, staged as CI artifacts, or made build/runtime dependencies.

The workflow never produced a usable artifact: the observed recent runs failed before any runner step (`runner_id: 0`, empty step lists, no usable logs). No claim is made that the extractor ran against the authoritative resources. The extractor was only preparatory tooling and is not evidence of a completed crosswalk.

## 65. Research handling boundary and next Type155 work (2026-12-19)

User clarification: files in `Vaelith7K/TalesRunner-R188607-Server-Research` are retained for viewing/reference because they are game files. Do not download or copy those resources for processing, and do not create CI workflows that fetch them. Read metadata, repository text views, bounded excerpts, headers, and other already-visible evidence in place. If a required field or row cannot be inspected through those views, mark it unresolved rather than building a file-export pipeline.

The previous §64 workflow approach and the extractor's dependency on local resource copies are withdrawn. The following files were removed from the Server working branch:
- `.github/workflows/r188607-type155-resource-crosswalk.yml`
- `tools/research/type155_itemdesc_crosswalk.js`

The static reverse-engineering findings remain valid only to their stated evidence grade. In particular:
- Base ItemDesc and ItemDescEx are UTF-16LE; EmblemInfo is UTF-8 with BOM.
- Base ItemDesc positional column 20 remains unnamed from the currently visible evidence.
- The 44 Type102 Type4 child graph remains unreconstructed.
- Do not infer missing row values or child links from SQL schema, another Client revision, or the candidate CSV join alone.

Next work is binary-first and Server-source-first: continue tracing the Client's 16-byte child-reference builder, the auxiliary ownership maps, and the exact Type155 predicate gates; inspect the Research repository in place only where bounded views expose relevant metadata. Continue auditing the Server's authoritative DB projections and inventory state without changing production behavior until the full predicate inputs are established.

No resource files were downloaded or copied by this corrective pass. No production C# or SQL changed. No build, DB execution, or live Client test was performed.


## 66. Type155 auxiliary manager: concrete 0x438 lookup and counter path (2026-12-19)

This pass used the already-uploaded `trgame_unpacked(1).exe` binary (50,590,720 bytes; SHA-256 `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`). No Research-repository resource files were downloaded or copied.

### Manager object and map roles

The accessor at `0x14128B8D0` returns the process-wide auxiliary manager rooted at `0x142B43F60`. Its initializer constructs four ordered-tree containers at offsets `+0x00`, `+0x18`, `+0x30`, and `+0x40` (the first two eagerly allocate sentinel nodes; the latter two are zero-initialized/lazily populated). Destructor/clear paths and lookup loops use the red-black-tree sentinel convention (node flag at `+0x19`, links at `+0x00/+0x08/+0x10`).

The Type155-relevant lookups establish these specific roles:
- Manager tree `+0x00`: lookup key is ItemNum / descriptor ItemNum. In the Type155 path, the matched node's `+0x28` contains a descriptor pointer; the node key is at `+0x20`.
- Manager tree `+0x30`: lookup key is a byte taken from a linked Type3 descriptor at `+0x04`. Its matching node carries a counter at `+0x28`.
- The other trees (`+0x18`, `+0x40`) are present in the same manager, but their complete key/value semantics are not yet established. Do not assume they are part of the Type155 predicate merely because they share the manager.

### Exact 0x438 branch

At `0x140CB7BBA–0x140CB7C72`, the recursive ownership predicate handles a non-Type4 descriptor whose `+0x138` auxiliary pointer is non-null and whose auxiliary record has DWORD `+0x04 == 0x438`:

1. Call `0x14128B8D0` to obtain the manager.
2. Search manager tree `+0x00` using the current descriptor's ItemNum at `+0x1C`.
3. Require a matching node and a non-null descriptor pointer at node `+0x28`.
4. If that descriptor is Type3, follow its linked descriptor pointer at `+0xB0`; require the link.
5. Read the linked descriptor's byte at `+0x04`.
6. Search manager tree `+0x30` by that byte. The branch returns true only when the matching tree node exists.

This is a distinct auxiliary-state gate. It is not the ordinary Avatar inventory count check, and it is not justified to implement it as “owns the item” alone. The meaning and authoritative Server source of the manager's two maps remain unresolved.

### Helper that resolves 0x438-tagged descriptors

`0x14128D0D0` builds a temporary list of descriptors filtered by auxiliary record type `0x438` (via `0x140CC5380`), then checks each candidate's `+0x138` pointer, follows Type3 `+0xB0` where applicable, and compares the linked descriptor's byte `+0x04` with the caller-supplied byte. On a match it returns the linked descriptor's ItemNum at `+0x1C`; otherwise it returns `-1`.

This proves that the 0x438 family is enumerated by a descriptor-backed filter and keyed using a byte on the linked Type3 descriptor. It does not identify the human-readable meaning of that byte or the 0x438 auxiliary record.

### Counter update path

`0x14128D2C0` searches manager tree `+0x30` by the supplied byte and, when found, adds the supplied increment to the matching node's DWORD counter at `+0x28`. The two direct call sites found in this binary are:
- `0x1408A4BDA`: increments by 1 using the byte at caller object `+0x7A`.
- `0x140C326B3`: increments by 1 using the byte at caller object `+0x97`.

Both surrounding paths first inspect the same tree's entry data and compare a stored 64-bit threshold/value against a caller-side count before updating. This is evidence of a runtime counter/threshold map, not proof of an Emblem-specific or Type155-specific gameplay label. The Type155 predicate only checks whether the matching category node exists; it does not itself read the counter value.

### Remaining uncertainty and implementation boundary

Still unknown:
- who creates/inserts the manager `+0x00` ItemNum-to-descriptor entries;
- who creates the manager `+0x30` category nodes and initializes their threshold/counter values;
- what the linked descriptor byte `+0x04` represents;
- whether a particular Emblem155 chain reaches the 0x438 branch or another `+0x138` auxiliary branch;
- how this process-wide state is represented or reconstructed on the Server.

Therefore no Type155 production evaluator or SQL change is justified yet. Continue tracing the two map producers and the descriptor auxiliary-record construction path, then reconcile the exact state lifecycle with Server inventory/character state. Preserve the normal Avatar ownership fallback separately from this manager gate.

No production C# or SQL changed. No build, database execution, or live Client test was performed.


## 67. Auxiliary manager map producer and +0x40 snapshot (2026-12-19)

Further binary tracing establishes how two manager maps are maintained.

### Manager tree +0x00 producer

`0x14128C830` consumes an array/vector of 32-byte records and inserts them into the manager's `+0x00` red-black tree:
- record first QWORD is used as the tree key;
- the record's 32-byte payload is copied into the tree node beginning at `+0x28`;
- newly allocated tree nodes are 0x48 bytes and are inserted through the RB-tree insertion helper `0x14002A880`;
- the `r8b` argument selects the existing-key update/handling path.

Two methods in a vtable at `0x141F53220` call this producer with `r8=0`:
- `0x1415E3B80`
- `0x1415E3C00`

The same vtable contains `0x1415E3B50`, which clears the `+0x00` tree and clears manager state byte `+0x10`, and `0x1415E3BC0`, which sets that byte when the incoming root matches the manager's current root. These methods show that the ItemNum-to-record map is populated from an external 32-byte record collection and has an explicit clear/ready lifecycle. The origin and semantic schema of that collection are not yet identified; no direct C++ call sites were found, consistent with virtual dispatch.

### Manager tree +0x40 is a snapshot of +0x30

`0x140EBCCF0` clears its destination tree and clones the source tree into it. Relevant callers pass:
- destination `manager + 0x40`, source `manager + 0x30` to snapshot the category/counter map;
- destination `manager + 0x30`, source `manager + 0x40` in a restore path.

The reverse-copy caller `0x140C2CB24` also clears manager state byte `+0x90` after restoring. Other snapshot call sites include `0x1408A47E0`, `0x140C2C9C7`, `0x140C2CDAB`, and `0x1415E4359`.

This corrects the earlier open question about the role of the fourth tree: `+0x40` is used as a cloned snapshot of the `+0x30` map, not as an independently established Type155 lookup source. The Type155 predicate still queries the live `+0x30` tree.

### Consequence for Server design

The two Type155-relevant structures are now better bounded:
- `+0x00`: externally supplied 32-byte records indexed by ItemNum, with a clear/ready lifecycle.
- `+0x30`: byte-keyed category/counter map; `+0x40` is its snapshot/restore copy.

The producer and lifecycle of `+0x30` entries, plus the external source and schema of `+0x00` records, remain unresolved. This is not yet enough to build equivalent Server state. Continue tracing the virtual interface caller and the source of both record collections before implementation.

No production C# or SQL changed. No resource files downloaded/copied. No build, DB execution, or live Client test was performed.


## 68. Constructor revalidation: all four manager trees eagerly receive sentinels (2026-12-19)

A direct re-disassembly of the accessor/initializer `0x14128B8D0` corrects one statement in §66. The initializer does **not** leave the `+0x30` and `+0x40` tree roots zero/lazy. It allocates and installs sentinel nodes for all four ordered-tree containers:

| Manager offset | Root global | Sentinel allocation | Observed container size | Current interpretation |
|---|---|---:|---:|---|
| `+0x00` | `0x142B43F60` | `0x48` bytes | `0x48` | ItemNum-keyed descriptor-record map (producer traced in §67) |
| `+0x18` | `0x142B43F78` | `0x38` bytes | `0x38` | Semantics still unresolved |
| `+0x30` | `0x142B43F90` | `0x30` bytes | `0x30` | Byte-keyed counter/category map used by Type155 0x438 predicate |
| `+0x40` | `0x142B43FA0` | `0x30` bytes | `0x30` | Snapshot/restore clone of `+0x30` (see §67) |

The constructor sequence at `0x14128B914–0x14128B9C9` calls the allocator with those sizes, self-links each sentinel's `+0x00/+0x08/+0x10` pointers, writes the red-black sentinel marker at `+0x18`, and stores each sentinel pointer in the corresponding manager field. It separately zeroes manager state bytes at `+0x10` and `+0x28`. The process-wide manager is lazily constructed as a whole through the TLS initialization guard, but once constructed each of its four tree containers already has a valid empty sentinel.

Therefore the precise distinction is: the `+0x30` tree is **empty except for its sentinel until populated**, not an uninitialized/null tree. The same applies to `+0x40`; its later use as a snapshot copy remains as described in §67. This does not identify who inserts ordinary category nodes into `+0x30`, nor the semantics of `+0x18`.

Evidence: disassembly of the uploaded binary at `0x14128B8D0–0x14128B9F8` and destructor/cleanup routine `0x141C541A0`. No Research resource was downloaded or copied. No production code, SQL, build, DB, or live Client test was changed/performed.


## 69. Type155 +0x30 map update/reset paths and exclusion of adjacent singleton trees (2026-12-19)

This pass re-opened the uploaded unpacked Client binary (same SHA-256 recorded in §66) and traced the concrete call sites and nearby manager helpers. This is static disassembly only.

### Confirmed update semantics for the Type155 manager +0x30 tree

The manager returned by `0x14128B8D0` is rooted at global slot `0x142B43F60`; its `+0x30` tree root is the slot at `0x142B43F90`. The Type155-related operations found against this exact manager are:

- `0x14128D2C0`: search `manager+0x30` by byte key at node `+0x1C`; if present, add the caller-supplied increment to DWORD `node+0x28`.
  - Direct call sites: `0x1408A4BDA` and `0x140C326B3`; both pass increment 1 and caller-object bytes `+0x7A` and `+0x97`, respectively.
- `0x14128D080`: search the same tree by byte key `node+0x1C`; if present, write the caller's two DWORD values to `node+0x34` and `node+0x38`. Its direct call site is `0x1410DADF9`, passing the byte key in DL and two caller-derived DWORD values in R8D/R9D.
- `0x1410DEAD0`: after calling `0x140C6A600`, obtains the same manager, walks every ordinary node in `manager+0x30`, and clears DWORD `node+0x28` to zero. It then returns through the common state-update tail. This is a bulk counter reset over an already-populated tree; it does not create nodes.

Together these paths establish at least three distinct payload fields on the +0x30 nodes: the incremented/reset counter at +0x28 and two separately updated DWORD fields at +0x34/+0x38. The predicate at `0x140CB7BBA–0x140CB7C72` still only checks node existence for its byte key; it does not inspect these payload values.

### Important exclusion: adjacent singleton at 0x142B43F40

A nearby accessor `0x14128B280` returns a different singleton rooted at global slot `0x142B43F40`, not the Type155 manager at `0x142B43F60`. Its helper `0x14128B6D0` operates on that separate singleton's own qword-keyed tree:
- node key is a QWORD at `+0x20`;
- payload/counter is a DWORD at `+0x2C`;
- insertion allocates 0x30-byte nodes;
- existing and new counts are capped at 99.

The `0x14128B6D0` insertion/update path is reached by callers including `0x1410DA904`, `0x140FCD944`, and `0x141264F18`. It is not an insertion routine for Type155 manager tree `+0x30`: it uses a different singleton address, a QWORD key, a different node layout, and a different counter offset. Keep it out of the Type155 state model unless independent evidence later links the two systems.

### Current implementation boundary

We now know how the Type155 manager +0x30 nodes are updated and how their +0x28 counter is reset, but the insertion/initialization producer for ordinary nodes in this exact tree remains unlocated. The +0x34/+0x38 values' meaning also remains unknown. Do not infer category labels from the call-site object offsets or from the adjacent qword-keyed singleton. Continue tracing the manager's +0x30 node producer and the source of its initial key/value set; then map the linked descriptor byte +0x04 to the exact Type3 resource field before implementing Server logic.

No Research resource was downloaded or copied. No production C# or SQL changed. No build, database execution, or live Client test was performed.


## 70. Corrected D080 attribution and located the Type155 +0x30 population path (2026-12-19)

This section supersedes the D080-to-+0x30 attribution in §69. Re-reading the actual function prologue and its tree base shows that `0x14128D080` starts from `[rcx]`, searches the manager's **+0x00** tree by the QWORD key at node `+0x20`, and writes payload DWORDs at node `+0x34` and `+0x38`. Its caller `0x1410DADF9` passes the manager base directly. It does **not** search manager tree `+0x30`, and its two payload writes must not be attributed to the byte-keyed Type155 +0x30 map. The +0x30 counter operations remain `0x14128D2C0` (+0x28 increment) and `0x1410DEAD0` (+0x28 reset).

### Exact +0x30 tree population interface

A vtable located at `0x141F55078` contains methods `0x141632380` and `0x141632410` (among adjacent methods in the same table). These two virtual methods operate on the Type155 manager returned by `0x14128B8D0`:

- `0x141632380` receives an external tree/container pointer in RDX, saves it as the source, and bulk-copies it into manager tree `+0x30` via `0x140EBCCF0`. If the manager's `+0x38` size field is zero, it first copies the incoming source into `+0x40`; if `+0x38` is nonzero, it clears the current `+0x30` tree before copying the new source. This establishes an actual population/replacement path for the live byte-keyed map and a conditional initial snapshot path. The caller that supplies this source container remains to be located.
- `0x141632410` receives a record pointer in RDX and upserts that record into both manager trees `+0x30` and `+0x40`. Each lookup uses the record's first byte as key. If the key already exists, it writes the record DWORD at `+0x04` into node DWORD `+0x24`; if missing, it calls `0x14128DDE0` to create the node. The same update/insert logic is then applied to the snapshot tree `+0x40`.

### New-node layout in 0x14128DDE0

The insertion helper is passed a tree container pointer, an output pair, and the source record pointer. For a missing byte key it allocates a 0x30-byte node and writes:
- source record byte `+0x00` -> node byte `+0x1C` (tree key);
- source record QWORD `+0x04` -> node QWORD `+0x20`;
- source record DWORD `+0x0C` -> node DWORD `+0x28`;
- initializes RB-tree links/sentinel metadata and inserts through `0x14002A880`.

This provides the first concrete producer and raw record-to-node mapping for the Type155 manager's +0x30 byte-keyed tree. The external source collection's semantic field names, producer/caller, and the meaning of linked descriptor byte `+0x04` remain unresolved. Do not infer names or gameplay labels from offsets alone.

### Corrected current state

- Manager `+0x00`: ItemNum/QWORD-keyed record map. `0x14128D080` updates its payload fields `+0x34/+0x38`; §67's external 32-byte record loader remains its bulk producer.
- Manager `+0x30`: byte-keyed map. `0x141632380` bulk-copies a source tree; `0x141632410` upserts individual records through `0x14128DDE0`; `0x14128D2C0` increments node `+0x28`; `0x1410DEAD0` resets node `+0x28`.
- Manager `+0x40`: snapshot/restore tree for `+0x30`, also updated by the record upsert method.

No Research resource was downloaded or copied. No production C# or SQL changed. No build, DB execution, or live Client test was performed.


## 71. Exact dispatch-table pointer locations for the +0x30 map methods (2026-12-19)

A byte-level check of the uploaded executable (SHA-256 remains `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`) corrected the address used to describe the function-pointer table in §70.

- The 8-byte pointer to method `0x141632380` is stored at VA `0x141F54C78` (file offset `0x1F54078`).
- The 8-byte pointer to method `0x141632410` is stored at VA `0x141F54C88` (file offset `0x1F54088`).
- The intervening pointer at `0x141F54C80` targets `0x1416323F0`, a logging/diagnostic wrapper visible between the two methods.
- The earlier phrase “vtable at `0x141F55078`” was an incorrect location. Do not use that address as the table location. The current evidence establishes the exact pointer slots above; it does not yet establish the owning C++ class/type name or the callsite that supplies the source container to `0x141632380`.

This is an address correction only. The method bodies still establish bulk-copy of an incoming tree into manager `+0x30`, and per-record upsert into `+0x30` and snapshot `+0x40`. No semantic field names are inferred from the raw record offsets.

### Next trace targets

1. Identify the owner/initializer and indirect-call sites associated with the dispatch entries at `0x141F54C78` and `0x141F54C88`; locate the caller that supplies the source tree to `0x141632380`.
2. Trace the producer of the 16-byte record consumed by `0x141632410`, including where its byte key and DWORD at `+0x04` are assigned.
3. Keep the descriptor linked-byte `+0x04` unresolved until its base ItemDesc structure field can be named from direct parser/consumer evidence.

No Research resources were downloaded or copied. No production C# or SQL changed. No build, database execution, or live Client test was performed.


## 72. Adjacent dispatch callbacks separated from the +0x30 map mutators (2026-12-19)

The pointer slots immediately following the two map methods were inspected to avoid attributing unrelated lifecycle state to the Type155 map:

- Slot `0x141F54C98` points to `0x141632560`.
- Slot `0x141F54CA0` points to `0x141632600`.
- `0x141632560` obtains the singleton returned by `0x1410CBBC0` (actual function address `0x1410CBBC0`, global object pointer `0x142B37470`), calls `0x140C6A600` on the separate global object at `0x14298BC48`, then writes zero to byte offset `+0x2279` of the first object.
- `0x141632600` performs the corresponding write of one to byte `+0x2279`, but only when its integer argument equals `0x0E`; it also calls `0x140C6A600` on `0x14298BC48`.
- `0x140C6A600` itself consults an object at offset `+0x1F0` of its argument, checks a state DWORD at `+0x248`, and dispatches three virtual methods at vtable offsets `+0x20`, `+0x50`, and `+0x80`. This is a separate stateful object interaction.

These callbacks share the dispatch table region with the +0x30 bulk-copy/upsert entries, but their observed writes target byte `+0x2279` on the `0x142B37470` object, not manager tree nodes. There is no evidence in these bodies that they insert, remove, or mutate the Type155 manager's `+0x30` entries. Keep them as a separate lifecycle/state lead; do not interpret argument `0x0E` as a Type155 category or map key.

### Follow-up

Trace the object at `0x142B37470` and the separate `0x14298BC48` state object only if an indirect-call/caller relationship ties them to the producer of the source tree or 16-byte records. Priority remains locating the source-tree caller and the record producer for `0x141632380` / `0x141632410`.

No Research resources were downloaded or copied. No production C# or SQL changed. No build, database execution, or live Client test was performed.


## 73. +0x30 map dispatch methods are named FarmCraft network callbacks (2026-12-19)

A targeted reinspection of the logging arguments inside the two map-mutator methods at `0x141632380` and `0x141632410` resolves their qualified callback names from the exact R188607 executable:

- `0x141632380` passes the string at `0x141F4BDB0` to the common logger. The string is exactly `CTRNetEventHandler::OnRecvFarmCraft_GetUserItemInfo`.
- `0x141632410` passes the string at `0x141F4BDE8`. The string is exactly `CTRNetEventHandler::OnRecvFarmCraft_UpdateUserItemInfo`.
- The method bodies match the previously traced behavior: the GET callback bulk-copies the supplied source tree into manager `+0x30` (and conditionally snapshots it to `+0x40`); the UPDATE callback upserts a 16-byte record into both `+0x30` and `+0x40`.
- The names are direct diagnostic strings embedded at the exact callsites, not inferred from neighboring feature strings. They establish that these map population methods are FarmCraft network-event callbacks owned by `CTRNetEventHandler`.

### Consequence and boundary

The Type155 `+0x30` byte-keyed map is populated/updated by the Client's FarmCraft GetUserItemInfo / UpdateUserItemInfo event path. This is a much narrower feature provenance than the earlier generic “external category map” description. It also suggests the byte key and associated DWORD/QWORD payload are part of FarmCraft user-item state, but their semantic field names and relation to the linked Type3 descriptor byte `+0x04` are **not yet proven**. Do not rename the byte to a FarmCraft category, item type, or ownership flag without tracing the FarmCraft ACK parser and its source record layout.

Next:
1. Resolve the FarmCraft subprotocol/packet dispatch path that invokes `CTRNetEventHandler::OnRecvFarmCraft_GetUserItemInfo` and `CTRNetEventHandler::OnRecvFarmCraft_UpdateUserItemInfo`.
2. Trace the Client ACK parser's construction of the source tree and 16-byte update record, recording each field's exact wire offset/width and the tree key comparator.
3. Cross-check the Server's FarmCraft request/response handlers and stored procedures for the corresponding authoritative state. Do not use unrelated MyRoom/PC Room membership data as the producer of this map.
4. Only after the wire key is known, compare it against the linked Type3 descriptor byte at `+0x04` and establish whether the Type155 `0x438` branch is intentionally checking FarmCraft state.

Verification: direct disassembly of `0x141632380–0x141632532` and byte inspection of strings at `0x141F4BDB0` / `0x141F4BDE8` in the user-supplied executable (SHA-256 `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`). No Research resources were downloaded/copied. No production C# or SQL changed. No build, DB execution, or live Client test was performed.

## 74. Critical correction: §73 FarmCraft callback attribution was false (2026-12-19)

A byte-level verification of the exact string targets in the instructions at 0x141632380 and 0x141632410 found that §73 used incorrect VA-to-string attribution. **Withdraw §73's claim that these two map-mutator methods are FarmCraft callbacks.**

The actual RIP-relative targets are:
- 0x141632392 computes 0x141F4BDB0, whose bytes decode to the literal _ENOUGH_ITEM_COUNT.
- 0x14163241D computes 0x141F4BE28, whose bytes decode to the literal _PROCEEDING_QUEST.

Neither string is a FarmCraft callback name. The strings CTRNetEventHandler::OnRecvFarmCraft_GetUserItemInfo and CTRNetEventHandler::OnRecvFarmCraft_UpdateUserItemInfo are at different file offsets / VAs (0x141F4B1B0 and 0x141F4B228 respectively). A full disassembly string-reference search found:
- 0x1416310AE references GetUserItemInfo_Failed at 0x141F4B170;
- 0x14162BD74 references UpdateUserItemInfo_Failed at 0x141F4B1E8;
- no direct references from 0x141632380 / 0x141632410 to the successful FarmCraft callback-name strings were established.

The earlier method-body facts remain valid: 0x141632380 bulk-copies an incoming tree into manager +0x30 and conditionally snapshots it into +0x40; 0x141632410 upserts a record into both trees. But the diagnostic strings do not identify these methods as FarmCraft callbacks, and no semantic source/protocol can be assigned from that evidence. The report's §73 is retained as history but is superseded in full by this correction.

### Corrected next steps

1. Find the actual owning vtable/class and indirect callers for slots 0x141F54C78 / 0x141F54C88; do not infer ownership from adjacent diagnostic strings.
2. Trace the source-tree argument passed to 0x141632380 and the record pointer passed to 0x141632410 from their real callsites.
3. Keep the update record layout as raw observed bytes: key byte at source +0x00; QWORD at +0x04; DWORD at +0x0C. The insertion helper copies these into node +0x1C, +0x20, and +0x28; the existing-key path writes source DWORD +0x04 to node +0x24. These are structural facts, not named FarmCraft fields.
4. Separately trace the true FarmCraft success callbacks from their own string references and determine whether they populate a different structure. Do not connect them to Type155 unless a concrete dataflow/call path proves it.

Verification: llvm-objdump of 0x141632380–0x141632532, byte inspection at file offsets 0x1F4BDB0, 0x1F4BE28, 0x1F4B1B0, 0x1F4B228, and full disassembly search for RIP-relative references to the FarmCraft success/failure name strings. Uploaded binary SHA-256 remains 9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4. No Research resources copied. No production C#/SQL, build, DB, or live Client test performed.


## 75. Restore FarmCraft callback attribution; §74 VA/file-offset correction (2026-12-19)

A fresh PE-section-aware byte check of the exact uploaded executable (SHA-256 `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`) proves that §74 incorrectly treated file offsets as virtual addresses when identifying the FarmCraft strings. **Withdraw §74's claim that the two map-mutator methods are not FarmCraft callbacks. The original §73 attribution is restored and confirmed.**

The relevant PE mapping is the `.rdata` section: VA base `0x141C66000`, raw file offset `0x1C65400`. Therefore:
- The RIP-relative LEA at `0x141632392` targets VA `0x141F4BDB0`, which maps to raw file offset `0x1F4B1B0`. The bytes at that raw offset decode to `CTRNetEventHandler::OnRecvFarmCraft_GetUserItemInfo`.
- The RIP-relative LEA at `0x14163241D` targets VA `0x141F4BE28`, which maps to raw file offset `0x1F4B228`. The bytes at that raw offset decode to `CTRNetEventHandler::OnRecvFarmCraft_UpdateUserItemInfo`.

The earlier §74 strings `_ENOUGH_ITEM_COUNT` and `_PROCEEDING_QUEST` were obtained by reading raw offsets `0x1F4BDB0` and `0x1F4BE28` as though those numbers were VAs. That omitted the `.rdata` VA-to-raw translation and read unrelated locations. The actual FarmCraft strings are not at VAs `0x141F4B1B0` / `0x141F4B228`; those were also raw-offset/VA conflations.

### Restored conclusion

- `0x141632380` is the `CTRNetEventHandler::OnRecvFarmCraft_GetUserItemInfo` callback. It receives the source tree in RDX and bulk-copies it into manager `+0x30`, with the conditional `+0x40` snapshot behavior already described in §70.
- `0x141632410` is the `CTRNetEventHandler::OnRecvFarmCraft_UpdateUserItemInfo` callback. It receives the update record in RDX and upserts it into manager `+0x30` and snapshot `+0x40` using the raw layout already recorded in §70.
- This directly establishes FarmCraft event-handler ownership of the Type155 manager `+0x30` map population/update path. It does not yet name the record fields or prove the gameplay meaning of the linked Type3 descriptor byte `+0x04`; those remain raw structural values until the FarmCraft ACK parser and Server payload are traced.

### Corrected next steps

1. Trace the FarmCraft GET_USER_ITEM_INFO ACK parser and its source-tree construction into `0x141632380`, including the tree key comparator and value layout.
2. Trace the FarmCraft UPDATE_USER_ITEM_INFO ACK parser and exact 16-byte record construction into `0x141632410`; preserve source offsets `+0x00`, `+0x04`, and `+0x0C` until named by direct parser evidence.
3. Cross-check the corresponding Server FarmCraft handlers/procedures and identify the authoritative source/query and session lifecycle for these records.
4. Compare the proven FarmCraft record key with the linked Type3 descriptor byte at `+0x04`; only then name the Type155 `0x438` branch's category/key semantics.

Verification: PE-aware VA-to-file mapping and byte inspection of the two actual RIP-relative targets, plus disassembly of `0x141632380–0x141632532`. No Research resources downloaded/copied. No production C#/SQL changes, build, DB execution, or live Client test.


## 76. Initial Server FarmCraft surface cross-check (2026-12-19)

After restoring the Client callback attribution in §75, the current Server branch was checked for an explicitly corresponding FarmCraft user-item-info request/response path. This is a source-surface audit, not proof that no generic/delegated path exists anywhere.

Observed current Server structures:
- Outer Room opcode `eServer_FARM_CRAFT_PROTOCOL` is 2166 in both AgentServer and RoomServer `RoomOpcodes.cs`.
- RoomServer `eFarmCraftProtocol.cs` explicitly names only inner values 2 (`ModifyFarmMapInfo_REQ`), 5 (`ReloadMapInfo_REQ`), 6 (`SaveUserFarmSlotInfo_REQ`), 7 (`ChangeFarmMapTypeBySlot_REQ`), and 8 (`ChangeFarmTypeByItem_REQ`). It has no named GET_USER_ITEM_INFO or UPDATE_USER_ITEM_INFO operation.
- RoomServer `FarmProtocol.cs` covers the separate ordinary Farm subprotocol (map-object, slot, farm item and related requests); its explicit enum does not name the two Client callback methods.
- Current AgentServer `FarmHandle.cs` and RoomServer `FarmHandle.cs` expose ordinary Farm and FarmCraft map/slot handling. The inspected FarmCraft-related senders include map-data response, current-map item counts, and modify-map ACK; no explicit method named for the two Client user-item-info callbacks was found in these files.
- AgentServer `FarmHolder.LoadFarmItemInfo()` loads `tblfarmitem(fdAvatarItemDescNum, fdFarmItemPosition)`; this is a distinct farm-item catalog lookup and is not evidence for the Client +0x30 category/counter map or its 16-byte update record.
- The R188607 Client opcode TSV maps RawWire 2158 to logical `eServer_FARM_CRAFT_PROTOCOL`; the Server-side outer enum value is 2166. This is the outer FarmCraft protocol mapping only and does not identify the inner IDs or payload schemas of the two user-item-info callbacks.

### Current conclusion and boundary

The Client-side FarmCraft provenance of manager +0x30 is proven by §75. The current Server's visible FarmCraft protocol surface does not yet expose a corresponding named GET/UPDATE user-item-info path. The exact transport/domain for the Client callbacks, their incoming wire schemas, and the authoritative Server producer remain unresolved. Do not route them through ordinary `tblfarmitem`, Farm map objects, or Farm slot procedures by name similarity.

### Next trace

1. Resolve the Client event dispatch/ACK parser that calls these two `CTRNetEventHandler` methods and record its actual protocol ID and payload layout.
2. Check the current Server's generic/delegated dispatch paths for that proven ID, then trace the corresponding data source or document the missing implementation.
3. Only after the source payload is identified, compare its byte key to linked Type3 descriptor byte +0x04 and define the Server-side source/lifecycle for Type155's 0x438 gate.

Evidence: current branch source files `RoomServer/RoomServer.Structuring.Opcode/eFarmCraftProtocol.cs`, `RoomServer/RoomServer.Structuring.Opcode/FarmProtocol.cs`, AgentServer/RoomServer `RoomOpcodes.cs`, AgentServer/RoomServer `FarmHandle.cs`, `AgentServer/AgentServer.Holders/FarmHolder.cs`, and `tools/trgame_client_opcodes_R188607.tsv`. No Research resources copied. No production source/SQL changed; no build, DB execution, or live Client test.


## 77. Scope correction: FarmCraft callback strings are not Type155/Farm provenance (2026-12-19)

**Withdraw the Type155 ownership attribution introduced in §75 and the Server gap framing in §76.** Those sections overreached from callback-name strings. The two methods may indeed be named `CTRNetEventHandler::OnRecvFarmCraft_GetUserItemInfo` and `CTRNetEventHandler::OnRecvFarmCraft_UpdateUserItemInfo`, but that naming alone does not prove that their +0x30 manager map is the map used by Type155 in the Farm subsystem under investigation. The prior analysis conflated FarmCraft with Farm and is not valid evidence for Type155's Farm data source.

Keep only the narrow binary facts as unassigned observations: the methods at `0x141632380` and `0x141632410` manipulate manager offsets `+0x30` and `+0x40` using a source tree and a raw update record. Their relationship to Type155's Farm path is **unproven**. The string targets identify FarmCraft-named callbacks, not the ownership/domain of the Type155 path being researched. §§75–76 must not be used to assert that Type155 is driven by FarmCraft, that FarmCraft supplies its 0x438 gate, or that the current Server lacks a Type155 Farm handler.

### Corrected scope and next steps

1. Resume from the actual Farm subsystem paths and Type155 evaluator/callers. Identify the Farm-owned manager/container and the exact dataflow into the Type155 predicate; do not start from the FarmCraft callback methods.
2. Trace the Farm-specific protocol dispatch, parser, and data producers independently. Confirm exact opcode and object ownership from direct references/callers, not nearby strings or shared manager layouts.
3. Only reconnect the FarmCraft methods if a direct caller/dataflow proves they supply the same Farm-owned records consumed by Type155. Until then, treat them as a separate subsystem and exclude them from Type155 conclusions.
4. Revisit the 0x438 auxiliary gate and linked descriptor byte +0x04 from the Farm-specific producer path.

This section supersedes the Type155/FarmCraft attribution in §§75–76. The PE string-address correction itself remains a valid correction to the string lookup, but it does not establish subsystem ownership for Type155. No Research resources copied; no production C#/SQL changes, build, DB execution, or live Client test.


## 78. Type155 role correction: direct status-calculation callsite (2026-12-19)

The prior conversational description of Type155 as an Emblem unlock/eligibility or display-only mechanism is withdrawn. Static cross-reference analysis of the supplied R188607 Client executable establishes that Type155 evaluator `0x14172DC30` is called directly from `0x1400F440C`, inside a routine that iterates status-related records and compares the evaluator result against a per-record target value (the surrounding code reads a record field at `+0x04` and branches on the calculated result). This is direct evidence that Type155 participates in the **status-calculation path**.

Relevant evidence:
- Direct callsite: `0x1400F440C -> 0x14172DC30`.
- Before the call, caller obtains a descriptor/record context and passes its associated key as EDX; RCX is the evaluator context object. The return value is retained as an integer and compared with the current record's DWORD at `+0x04`.
- Emblem enumerator `0x14104B110` has two direct callers observed at `0x140436557` and `0x1404377BF`. Both call it with a vector/output argument and then transfer the resulting collection into another object. This is a separate collection path; do not label it display-only or stat-only until its owning object and downstream consumers are identified.
- The evaluator also has another direct caller at `0x14020F31B`; its enclosing routine remains to be characterized.

### Corrected working model

Emblem has the two user-established functional sides: (1) presentation/display and (2) Status calculation. The Type155 evaluator is now directly tied to side (2). The EmblemInfo enumeration helper is proven to filter EmblemInfo rows using descriptor and ownership rules, but the exact relationship of its two callers to the display side versus status-side data preparation is not yet proven. Do not describe Type155 as an unlock/claim mechanic.

### Next trace

1. Fully characterize the enclosing routines at `0x1400F440C` and `0x14020F31B`, including the input record schema, how Type155 output contributes to the final Status value, and where that final value is consumed.
2. Trace the two callers of `0x14104B110` at `0x140436557` and `0x1404377BF` to identify the owning Emblem collection(s) and distinguish display preparation from status calculation without guessing.
3. Map the resulting Client Status inputs to the Server's existing EmblemInfo and status pipeline; determine the precise missing implementation only after the Client dataflow is established.

Evidence: direct-call xref scan and PE disassembly of the uploaded executable SHA-256 `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`. Static analysis only. No Research resources copied; no production C#/SQL changed, build, DB execution, or live Client test.


## 79. Type155 status-path callsites and EmblemInfo collection consumers (2026-12-19)

A fresh disassembly pass on the exact uploaded R188607 executable (SHA-256 9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4) expanded the direct-call evidence from §78. This confirms that Type155 is used as a calculation inside status-related record processing; it is not a standalone Emblem unlock/display test.

### Status calculation callsite A — 0x1400F4230

- Enclosing routine begins at 0x1400F4230 and calls Type155 evaluator at 0x1400F440C.
- It iterates DWORD keys from a vector returned by 0x141726FE0, resolves each key through a descriptor tree, and checks descriptor state before entering the calculation loop.
- For a selected per-status record, the caller loads the record's DWORD at +0x08 into EDX and passes the record-associated context object (loaded from an object field at +0x10) in RCX to 0x14172DC30.
- The integer return is retained and compared against the current record's DWORD at +0x04. The comparison controls whether this record satisfies the current calculation branch. The routine also has a special record-type branch for value 0x47, where it obtains a float-derived value through 0x1417292B0 and converts it to an integer before the same comparison.
- If the vector is empty, or no qualifying record is processed, the routine falls back to 0x1400F3200 and compares that result with the same per-record threshold. This establishes that Type155 is one calculation path within a larger status-condition evaluation routine, not the whole Emblem subsystem.

### Status calculation callsite B — 0x14020F31B

- Enclosing routine starts at 0x14020F0BC; it iterates DWORD keys from a vector stored at object offset +0x98 and resolves them through a descriptor tree.
- In the record-dispatch portion, it obtains the associated context pointer from record +0x10, checks it for null, loads record DWORD +0x04 into EDX, and calls 0x14172DC30 at 0x14020F31B.
- The following instructions load record DWORD +0x10 into the local result register, and the enclosing routine continues its record processing. The complete downstream interpretation of this second call's result still needs tracing; do not assume it is an Emblem display path.

### EmblemInfo enumeration helper consumers

- Caller 0x140436557 builds an EmblemInfo-derived collection using 0x14104B110, then passes the returned collection to 0x1400E7AC0 with destination object field +0x20. A second collection is built by 0x14104B3D0 and passed to the same destination object's field +0x38. This routine owns at least two adjacent collections, but their user-facing labels/semantics are not identified by the callsite alone.
- Caller 0x1404377BF likewise builds a collection using 0x14104B110 and assigns it to destination field +0x20; it then builds a second collection via 0x14104B3D0 and assigns that to field +0x38. The two callers therefore share the same paired collection-building pattern. This is not enough to label one as display and the other as Status; that distinction must come from the owning objects' readers/consumers.

### Updated conclusion and next trace

The user-defined two-part Emblem model remains the correct framing: (1) display/presentation and (2) Status calculation. Type155 evaluator is directly present in the Status-calculation path. The EmblemInfo enumeration helper produces a collection consumed by two owners, each of which also builds a parallel collection; the exact relationship of those collections to the display side versus Status side remains unproven. Do not describe Type155 as unlocking/claiming Emblems.

Next:
1. Trace the reads/consumers of the two owner fields +0x20 and +0x38 populated by the EmblemInfo enumerator callers at 0x140436557 and 0x1404377BF; identify which is presentation and which feeds Status, if either.
2. Finish the downstream dataflow from the second evaluator caller 0x14020F31B, including the meaning of the selected record's +0x04 and +0x10 fields.
3. Finish the first caller's record schema and trace how the Type155 integer result contributes to the final Status output.
4. Only then map the exact inputs/outputs onto the Server's existing Emblem and Status pipeline. Do not change production C#/SQL before that mapping is supported.

Verification: llvm-objdump disassembly of 0x1400F3200–0x1400F4557, 0x14020F0BC–0x14020F381, 0x1404364C0–0x14043659E, and 0x140437790–0x140437849. Static analysis only. No Research resources downloaded/copied; no production C#/SQL changes, build, DB execution, or live Client test.


## 80. Clarify Type155's domain: mission-condition evaluator, not a third Emblem subsystem (2026-12-19)

The phrase “Status-calculation path” in §78–79 needs a strict boundary. It describes the caller's record/progress evaluation path and must not be read as evidence that Type155 is a third component of the Emblem feature or that it calculates the Character's Emblem-derived combat stats.

The established Client mission crosswalk in R188607_Type155_Server_Emblem_Progress_Boundary.md records mission 23769 / group 13360 / condition 62333 as condition type 155, operator 2, with objective text “칭호 %d개 획득” (“Acquire %d titles”). Combined with the direct Type155 evaluator callsites and the EmblemInfo-backed enumeration helper, the working interpretation is that Type155 is a mission-condition evaluator associated with counting acquired titles/Emblems, while Emblem itself retains the two user-defined sides: display/presentation and Emblem-derived Character Status. The Type155 evaluator's exact return semantics and the precise relation between its enumerated rows and the mission's progress value still require direct confirmation; do not overstate the result as a complete count until the return path is traced.

Corrections to interpretation:
- Do not call Type155 a third Emblem subsystem.
- Do not describe the evaluator as calculating Emblem combat stats solely because one caller is in a status/progress-record routine.
- “Status” in the caller description is currently only a record-processing/progress context label; it is not proof of the Emblem-derived Character Status calculation.
- Keep the proven mechanics: EmblemInfo enumeration filters descriptor-backed rows using Type3/Type4 ownership logic; Type155 evaluator is called by two record-processing routines and its result participates in a threshold/record calculation.
- Keep separate the Emblem feature's two sides (display and Character Status) from the mission condition Type155 that may consume Emblem/title acquisition state.

Next:
1. Trace Type155 evaluator return construction at 0x14172DC30 and prove whether it returns the number of qualifying EmblemInfo rows, a boolean, or another aggregate.
2. Trace the caller's record schema and final progress write/update path to confirm how the result becomes Type155 condition progress for mission 23769 / condition 62333.
3. Identify which EmblemInfo enumeration consumer supplies the title count and whether it is the same list used by display or a separate filtered collection.
4. Compare the proven Client calculation with Server MissionHolder.UpdateByCondition and determine the exact authoritative Type155 implementation gap. Do not modify production code/SQL until the result semantics and persistence path are proven.

This section narrows and supersedes any reading of §§78–79 that Type155 is itself the Emblem Status/stat-calculation subsystem. The direct-call evidence remains valid; the subsystem interpretation is corrected. Static analysis only; no Research resources copied, no production changes/build/DB/live test.


## 81. Type155 return semantics proven: count of qualifying EmblemInfo rows (2026-12-19)

The Type155 dispatch target was re-disassembled directly, resolving the main open question from §80.

### Exact dispatch and return path

- The evaluator at 0x14172DC30 reads the condition type from the condition record at [record +0x08], subtracts 2, and dispatches through the indexed jump table at 0x1417324A8 / 0x1417325E8.
- For condition type 155, the table resolves to branch 0x1417321CA. This is the exact Type155 case, not a nearby case inferred from function order.
- Branch 0x1417321CA obtains the Emblem manager through 0x141043A30, calls the EmblemInfo enumerator 0x14104B110 with an output vector, then calls 0x14034FCD0 on that vector.
- 0x14034FCD0 is directly verified as a vector-size helper: it returns (end pointer - begin pointer) / 8.
- The Type155 branch moves that vector size into the evaluator's result register, destroys the temporary vector, and returns through the evaluator's common epilogue at 0x14173093F / 0x141730942.

### Proven Type155 meaning

**Type155 returns the number of EmblemInfo records that pass the Client's descriptor-backed enumeration/ownership filter.** The filter is not a simple count of rows in EmblemInfo: 0x14104B110 iterates EmblemInfo records, resolves their ItemDescEx-linked descriptor, requires the descriptor type check and linked descriptor, and only appends records when recursive ownership predicate 0x140CB7B10 succeeds. That predicate preserves both normal Type3 and special recursive Type4 behavior, plus the additional auxiliary branches already documented.

This matches the R188607 mission crosswalk for mission 23769 / group 13360 / condition 62333: condition type 155, operator 2, objective “칭호 %d개 획득” (“Acquire %d titles”). The Type155 condition's measured value is therefore the count of currently qualifying/acquired titles according to the Client EmblemInfo + ItemDesc/ItemDescEx ownership rules. The mission's operator/target then determines whether that count satisfies the condition.

### Consequence for the Emblem model and Server work

- Emblem remains the two-part feature described by the user: display/presentation and Emblem-derived Character Status.
- Type155 is not a third Emblem subsystem and does not itself calculate Emblem-derived Character Status. It is a mission-condition evaluator that counts qualifying EmblemInfo/title entries.
- Type3 is the normal descriptor path; Type4 is the special recursive descriptor path. Both contribute to the Type155 count when the recursive predicate succeeds.
- Server implementation must compute the same count from the authoritative per-character/account Emblem/title ownership state and matching descriptor relationships. Merely loading EmblemInfo rows or trusting a client-submitted progress value is insufficient to reproduce the Client calculation.

### Remaining Server mapping

1. Identify the authoritative Server-side Emblem/title ownership state corresponding to the Client predicate, including any non-inventory auxiliary ownership sources.
2. Map the exact ItemDescEx -> base ItemDesc relationships for all counted EmblemInfo rows, preserving Type3 and Type4 semantics.
3. Trace the mission 23769 / condition 62333 update path and replace/augment client-supplied Type155 progress only after the Server can recompute this count authoritatively.
4. Keep the Emblem display and Emblem-derived Character Status paths separate from the Type155 mission-condition count.

Verification: disassembly of 0x14172DC30 and exact type-155 dispatch branch 0x1417321CA–0x1417321EF; direct helper disassembly of 0x14034FCD0 confirms vector-size semantics. Uploaded executable SHA-256 9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4. Static analysis only; no Research resources copied, no production C#/SQL changes, build, DB execution, or live Client test.


## 82. Server mission update trust boundary and Emblem acquisition are separate paths (2026-12-19)

A fresh read of the current branch's Mission.cs, MissionHolder.cs, UpdateMission_ACK.cs, AcquireEmblem_ACK.cs, and CharacterAvatarItemRepository.cs establishes a concrete Server gap and keeps Emblem acquisition separate from Type155's Client count evaluator.

### 82.1. Client-reported mission progress path

Mission.Handle_UpdateMission parses:
- kind (LE Int32)
- missionNum (LE Int32)
- condition count (LE Int32)
- repeated conditionNum / value Int32 pairs

It validates the mission's loaded condition group and rejects duplicate/unknown condition IDs, then delegates to MissionHolder.UpdateByCondition.

In MissionHolder.UpdateByCondition, the kind == 15 path accepts supplied condition values for the mission's conditions and persists them through mission_ConditionUpdateAchievedPoints. The one explicit authoritative recomputation exception in this branch is condition type 154: it reads usp_IndividualRecordGetGame.fdDistance, converts distance / 100, and fails closed if that read fails. No Type155-specific recomputation exists in this inspected branch.

**Confirmed gap:** if mission 23769 / condition 62333 is actually loaded and updated through kind == 15, the current inspected code persists the client-supplied Type155 value rather than recomputing the Type155 EmblemInfo count. The mission-kind registration and live DB row are not yet proven, so this is a conditional finding, not a claim that all Type155 updates necessarily pass through kind 15.

### 82.2. Existing Emblem acquisition path is distinct

Mission.Handle_AcquireEmblem reads an Emblem number and calls usp_emblem_AcquireEmblem(userNum, emblemNum, rankResult=true). It sends AcquireEmblem_ACK only when the returned ret equals zero. The ACK writes the requested Emblem number and three literal Int32 values of 1.

The inspected C# does not use this method to calculate Type155 progress. The procedure body and its durable table writes are not present in the current checked-in migration files, so its data ownership, transaction and relationship to the Client's ItemDescEx ownership predicate remain unknown. Do not equate an Emblem acquisition row with a Type155-qualified row without proving the SQL and Client data flow.

### 82.3. Existing inventory data source

CharacterAvatarItemRepository.LoadCharacterAvatarItems calls usp_getCharacterAvatarItem(userNum, character, position) and materializes NetItemInfo records keyed by character. It preserves m_iItemDescNum, character, position, kind, count, expiry and using state. Prior Client analysis identifies the per-character Avatar Item cache as one normal leaf source used by the recursive ownership predicate, but the Client also has auxiliary/fallback branches. Therefore this repository is a useful normal-inventory source, not yet a complete Type155 ownership implementation.

### 82.4. Server Emblem lobby response boundary

The existing EMBLEM_USER_INFO_LIST_REQ and EMBLEM_EVENT_LIST_REQ handlers are static placeholder ACKs (fixed 20-byte body and a zero Int32 respectively), not per-user Emblem-state reads. This remains a separate Emblem display/event data-path gap; do not confuse those fixed ACK bodies with Type155's computed count or the Client's internal 0x24-byte condition-state records.

### 82.5. Next proof obligations

1. Establish the actual Server mission kind and DB definition rows for mission 23769 / group 13360 / condition 62333. Do not assume kind 15 from the existing Type154 special case.
2. Obtain the authoritative SQL body/schema for usp_emblem_AcquireEmblem and the per-user Emblem list read path; determine whether they store manually acquired Emblems or merely gate/record acquisition.
3. Map the Client predicate's normal Avatar Item cache and auxiliary branches to Server-owned tables/collections. Keep CharacterAvatarItemRepository as only the normal inventory candidate until the auxiliary paths are resolved.
4. Trace all callers of Handle_UpdateMission/UpdateByCondition and establish whether Type155 can arrive through another mission kind or service.
5. Implement a server recomputation only after mission kind, data ownership, and all Type3/Type4/auxiliary semantics are established.

Verification: GitHub source inspection on branch work/r187237-room-inner-opcode-compat; no live SQL procedure body execution, no DB access, no C# or SQL production edit, no build or live Client test.


## 83. Available DB evidence classified: SQL activity trace is not routine definition (2026-12-19)

A Library search for `usp_emblem_AcquireEmblem`, `CREATE PROCEDURE usp_emblem_AcquireEmblem`, and `usp_emblem_GetEmblemInfo` surfaced the user's 2026-11-25 file `ข้อความที่วาง (1)(20261125-112241).txt`. Reading the file shows it is a captured MySQL client/session activity trace, not a schema dump or stored-procedure-definition export. Its visible records include procedure-discovery/SHOW CREATE requests for many unrelated routines and selected executed SELECT statements, but no request or returned body for `usp_emblem_AcquireEmblem` or `usp_emblem_GetEmblemInfo`.

The trace does contain ordinary character-avatar reads, including a call request for `usp_getCharacterAvatarItem(1, -1, -1)`, and SELECTs against `tblAvatarUserCharacter` / `EssenAvatarItemCPKRef`. This is consistent with the already identified normal Avatar inventory path, but does not establish the complete Type155 ownership predicate or any Emblem acquisition persistence. The file also includes user/account query material and is treated only as a private diagnostic artifact; no account values are reproduced here.

### Evidence boundary

- The activity trace does **not** prove that the Emblem routines are absent from the live database; it only shows that this captured session artifact does not contain their definitions or requests.
- It does **not** expose the actual body, parameters, return contract, transaction behavior, or target tables of `usp_emblem_AcquireEmblem`.
- It does **not** expose the actual per-user Emblem-list procedure or establish which DB table is the authoritative source for Type155-qualified title ownership.
- The presence of `usp_getCharacterAvatarItem` and avatar-table SELECTs is not proof that ordinary inventory alone reproduces Client Type155, because the Client predicate has separately proven auxiliary manager branches.
- No mission definition/kind rows for mission 23769 / group 13360 / condition 62333 are present in this trace.

### Next targeted evidence request (read-only)

To close the DB-side gaps without guessing, obtain from the actual R188607 database: (1) the mission/group/condition rows including the mission's kind/type and the condition's type/operator/target; (2) `SHOW CREATE PROCEDURE usp_emblem_AcquireEmblem`; (3) `SHOW CREATE PROCEDURE usp_emblem_GetEmblemInfo` if that routine exists, plus the actual procedure called by the Server's Emblem user-info request; and (4) `SHOW CREATE TABLE` for every table referenced by those procedure bodies. Capture definitions only; do not CALL potentially stateful procedures as part of this investigation. If the live names differ, use the exact names discovered from the C# caller and DB metadata.

Verification: Library activity-trace inspection and current-branch report review only. No live DB connection, no SQL execution, no production C#/SQL edit, no build, and no Client test. This section narrows the earlier §82 unknowns; it does not resolve them.


## 84. R188607 mission resources prove Type155 mission kind and exact condition tuple (2026-12-19)

The Research repository's exact R188607 mission resources were inspected directly from branch `main`:

- `script/mission/essenmissioninfo.txt` (UTF-16LE): row `23769,15,...` proves Mission 23769 is configured with `fdKind=15`.
- `script/mission/essenmissionconditiongrouplist.txt`: row `27539,23769,13360` maps Mission 23769 to Group 13360.
- `script/mission/essenmissionconditiongroup.txt` (UTF-16LE): row `62333,13360,155,2,2100000000,true` proves Condition 62333 belongs to Group 13360, has condition `fdType=155`, operator type 2, goal point 2,100,000,000, and `fdAccumulative=true`.

This closes the previous resource-level uncertainty in §82/§83: Mission 23769 is not merely a possible kind-15 mission; its R188607 client configuration explicitly sets kind 15. The condition is also explicitly accumulative. This does not, by itself, prove that a particular live account has mission 23769 loaded in `User.Mission.MissionInfo`; the Server's `UpdateByCondition` requires that per-user entry and requires its runtime `MissionKind` to equal the supplied kind.

### Consequence for the inspected Server path

The exact C# path was re-read:

1. `Mission.Handle_UpdateMission` parses kind, mission number, and condition/value pairs, validates condition membership against loaded `ConditionGroupInfo` / `ConditionInfo`, then calls `MissionHolder.UpdateByCondition`.
2. The kind-15 branch requires the user's mission entry and matching `MissionKind=15`.
3. The only special authoritative recomputation in that branch is condition type 154. Condition 62333 is type 155, so it does not enter the Type154 exception.
4. For condition 62333, the incoming client value is passed into `mission_ConditionUpdateAchievedPoints`; no Type155 predicate recomputation is present in the inspected branch. The code's accumulative definition is loaded, but this branch does not apply a general Type155 monotonic/max rule before submitting the value.

Therefore the Server source-level gap is now directly tied to the R188607 resource definition: if Mission 23769 is loaded for the account and the Client submits its normal kind-15 update, the inspected Server path does not derive the Type155 count from authoritative EmblemInfo + ItemDescEx + ownership state. It accepts the supplied achievedPoint as the candidate persistence value (subject to the stored procedure's still-unverified behavior). Do not claim that the DB ultimately persists arbitrary decreases until `usp_mission_ConditionUpdateAchievedPoints` is inspected.

### Verification / remaining boundary

Research file blob SHAs: `essenmissioninfo.txt` `adcd2afaf3971d40261bd04ce7c2b0b61eef3851`; `essenmissionconditiongrouplist.txt` `63760bde61c1836a1bbe0880357c5fddbc4286bb`; `essenmissionconditiongroup.txt` `153ac214aa96134edf33c6b3d32bf4758f303804`. UTF-16LE decoding was used for the two mission/condition data files; row values above were read from the exact matching records. Server source files were re-read at the current branch head. No live DB query, stored-procedure execution, production C#/SQL edit, build, or Client test was performed. Next proof is the active DB mission registration/progress procedure body and then the authoritative Type155 ownership sources; implementation remains blocked until those data sources and all predicate branches are covered.



## 85. Follow-up repository and Library search: progress/acquisition routine bodies remain unverified (2026-12-19)

A targeted follow-up searched the current Server repository for the exact routine names `usp_mission_ConditionUpdateAchievedPoints` and `usp_emblem_AcquireEmblem`, and searched the user's Library for SQL definitions / CREATE PROCEDURE bodies for those routines. No matching routine body was returned by the repository code search or the relevant Library search results.

The most relevant older Library SQL artifact surfaced by semantic search, `ข้อความที่วาง (2)(6).txt`, is a Shu database recovery proposal/diagnostic artifact. Exact text searches within that file returned no occurrence of either Type155 routine. It is therefore not a source for the missing mission-progress or Emblem-acquisition procedure contracts. Other surfaced Library artifacts are project instructions and investigation notes, not SQL routine definitions.

### What this does and does not establish

- The available checked-in/retrieved evidence still does not expose the body, parameter contract, transaction behavior, or target tables of `usp_mission_ConditionUpdateAchievedPoints`.
- The available checked-in/retrieved evidence still does not expose the body or durable ownership tables of `usp_emblem_AcquireEmblem`.
- A repository code-search miss and Library search miss do **not** prove that either routine is absent from the live R188607 database. The active database may contain routines not represented in the tracked SQL files or currently indexed Library artifacts.
- Consequently, it remains unproven whether the mission progress procedure enforces accumulative/max semantics, rejects decreases, clamps values, or writes any durable progress table. The C# caller's submitted value must not be described as the final persisted value until the routine body is inspected.
- No SQL/C# changes should be made on the basis of these search misses.

### Next exact read-only evidence

Request the following from the active R188607 database (definition metadata only; do not CALL either routine):

```sql
SHOW CREATE PROCEDURE usp_mission_ConditionUpdateAchievedPoints;
SHOW CREATE PROCEDURE usp_emblem_AcquireEmblem;
```

Then capture `SHOW CREATE TABLE` for every table referenced by the returned procedure bodies. Separately inspect the exact Server Emblem user-info caller and obtain the definition of the routine it actually invokes; do not assume `usp_emblem_GetEmblemInfo` is the live per-user read path merely because a similarly named routine exists.

Verification: GitHub code-search and Library semantic/exact-text search only. No live DB connection, SQL execution, C#/SQL production edit, build, or live Client test. This section records a bounded evidence search; it does not claim the routines are absent from the active database.


## 86. Live R188607 Stored Procedure bodies supplied by user: overwrite semantics and Emblem acquisition path (2026-12-19)

The user supplied the complete `SHOW CREATE PROCEDURE` output for both `usp_mission_ConditionUpdateAchievedPoints` and `usp_emblem_AcquireEmblem`. These are live-DB definition evidence supplied directly in the conversation; they supersede §85's earlier statement that the bodies were not yet available.

### 86.1 Mission progress persistence: exact behavior

Procedure signature:

`usp_mission_ConditionUpdateAchievedPoints(userNum, strMissionNumList, strConditionNumList, strValueList)`

For each parsed mission/condition/value tuple, it reads `EssenMissionInfo.fdKind`. The write branch is:

- Kinds 3, 4, 5, 6: `UserMissionConditionOneDayInfo`
- Any other `missionKind > 0`: `UserMissionConditionInfo`
- Kind 0 or missing/non-positive kind: no persistent row update/insert, although the tuple is still inserted into the temporary `tresult` result set.

The UPDATE in both branches is an unconditional replacement:

`SET fdAchievedPoint = achievedPoint`

If `ROW_COUNT() = 0`, the procedure INSERTs a new row with the supplied value. There is no `fdAccumulative` lookup, no addition to the existing point value, no `GREATEST(old,new)`, no explicit maximum clamp, and no Type155-specific branch in the supplied body.

Cross-reference with §84:
- Mission 23769 has `fdKind=15`.
- Condition 62333 in its group is Type155, goal 2,100,000,000, and `fdAccumulative=true`.
- Therefore, when Mission 23769 is processed by this procedure, its progress is routed to `UserMissionConditionInfo` and the supplied candidate value replaces the stored `fdAchievedPoint`. The resource's accumulative flag is not enforced by this stored procedure.
- Combined with §82, the current Server's kind-15 path passes the Client-supplied Type155 value to this procedure without a Type155 authoritative recomputation. This is now a confirmed trust-boundary gap at the Server caller + SQL persistence layer, not merely an unknown persistence behavior.

Important parsing detail: the procedure's WHILE condition is `INSTR(strConditionNumList, ',') > 0`; it extracts only tokens terminated by commas. It therefore expects comma-terminated lists (including a trailing comma for the final tuple) or a final unterminated token will not be processed. Verify the Server serializer's exact string construction before deciding whether this causes a live omission.

Important UPDATE/INSERT caveat: `ROW_COUNT()` immediately follows UPDATE. Under MySQL changed-row semantics, an UPDATE that matches an existing row but sets the same value can report zero changed rows; the procedure would then attempt INSERT. Whether that can cause duplicate-key errors or is masked by connection flags depends on the actual table keys and client connection behavior. Do not call this a confirmed defect until the table DDL and connection flags are checked.

### 86.2 Emblem acquisition procedure: what it owns

The supplied `usp_emblem_AcquireEmblem(userNum, emblemNum, rankResult)` body establishes:

1. It reads Emblem metadata (`fdType`, `fdItemNum`, `fdFarmItemNum`, notice rank limit) from `tblEmblemInfo`.
2. It checks duplicate ownership in `tblAvatarUser`. If `tblAvatarItemDescEx` has a supply descriptor for the Emblem's virtual item, the duplicate check uses that supply descriptor and requires a non-expired/null-expiry inventory row; otherwise it checks the Emblem item number directly.
3. It maintains global issue count/rank in `GameDataEmblemIssue`, with Emblem-type-specific issuance limits.
4. Inside a transaction it updates an existing `tblEmblemUserInfo` row (rank/count/expired/acquired date fields depending on expiry status), then grants the Emblem item through `usp_giveItemByDescNum`; it may also grant `fdFarmItemNum`. A grant failure rolls back the transaction.
5. After commit it deletes matching rows from `UserMissionInfo` joined through `EssenEmblemMissionInfo`, then may append a row to `UserEmblemAcquisitionList` for the acquisition notice.
6. The supplied body does not directly write `UserMissionConditionInfo` or `UserMissionConditionOneDayInfo`. It does not itself calculate the Type155 count or write Type155 achieved points.
7. The `rankResult` input parameter is declared but is not referenced in the supplied procedure body.
8. The `tblEmblemUserInfo` operation shown is UPDATE-only; no INSERT into that table appears in this body. Whether another path pre-creates the row must be established separately.

### 86.3 Critical distinctions / boundaries

- Emblem `fdType` from `tblEmblemInfo` is distinct from the ItemDescEx descriptor type 3 requirement in the Client Type155 evaluator. Do not conflate them.
- The acquisition routine's duplicate-ownership check and item grant path are not the same thing as the Client Type155 recursive ownership evaluator. In particular, the procedure's use of the ItemDescEx supply descriptor is a useful mapping point, but it does not prove equivalence for PC Room / KeepItemList auxiliary ownership or Type4 child recursion.
- Deleting `UserMissionInfo` after Emblem acquisition is an explicit side effect, but it does not establish that achieved-condition rows are deleted or reset; the supplied body contains no such deletion.
- The procedure body does not prove the exact read path used by the Server's Emblem user-info request.

### 86.4 Required next evidence

Obtain read-only `SHOW CREATE TABLE` output for:
- `UserMissionConditionInfo`
- `UserMissionConditionOneDayInfo`
- `EssenMissionInfo`
- `tblAvatarUser`
- `tblEmblemUserInfo`
- `GameDataEmblemIssue`
- `UserMissionInfo`
- `EssenEmblemMissionInfo`
- `UserEmblemAcquisitionList`
- `tblAvatarItemDescEx`
- `tblEmblemInfo`

Also inspect the Server-side serializer that constructs the four procedure arguments and the exact Emblem user-info request caller. Confirm whether the comma-delimited lists include trailing commas, whether the connection uses FOUND_ROWS semantics, and whether the Emblem user-info path reads `tblEmblemUserInfo` or another routine/table.

No production C#/SQL changes, live procedure calls, build, or live Client test were performed for this section. The only new live-DB evidence here is the procedure-definition text supplied by the user.


## §88 — Mission update serialization and legacy Emblem routine provenance boundary (2026-12-19)

### 88.1 Current Server serializer rechecked from the active branch

Inspected the current branch source directly:
- `AgentServer/AgentServer.Packet/Mission.cs` (blob `2c00b4952e74e4e192347c8e242284b87ae79ac3`).
- `AgentServer/AgentServer.Holders/MissionHolder.cs` (blob `3c37e93ddfa1c2ca76d1bab5ddc68a55bbbae9d2`).

The kind-15 `MissionHolder.UpdateByCondition` path serializes all three comma-delimited lists with a trailing comma for every tuple:
- `missionNums += $"{missionNum},"
- `conditionNums += $"{condition.Key},"
- `points += $"{achievedPoint},"

Therefore the supplied `usp_mission_ConditionUpdateAchievedPoints` parser loop that consumes comma-terminated tokens is compatible with the current C# caller's list format. The previously open trailing-comma/truncation concern is closed for this caller; do not report it as a bug.

The current code also skips persistence when the incoming achieved point equals the already loaded value and returns that existing value in `mcinfo`. This avoids the no-change UPDATE / `ROW_COUNT()=0` duplicate-insert edge for unchanged values on this call path. It does not resolve the broader DDL/connection semantics for other callers.

### 88.2 Type155 authority gap remains confirmed in current Server source

For `kind == 15`, current code only replaces the incoming value with an authoritative value when the condition definition is Type154 and the Individual Record distance read succeeds. All other condition types, including Type155, still use the client-supplied value before calling `Mission.mission_ConditionUpdateAchievedPoints`. The active source path is therefore still not server-authoritative for Type155.

This is a source-level finding. Do not add a Type155 override until the Client ownership inputs can be reproduced from R188607-owned data and the current Server's exact DB source has been established.

### 88.3 Legacy Emblem procedure must not be treated as R188607 schema evidence

The user explicitly corrected that `UserEmblemAcquisitionList` belongs to the 2021 database and is not part of R188607. Consequently, the supplied `usp_emblem_AcquireEmblem` body that references that table has **unverified/legacy provenance** and is excluded from the R188607 implementation contract. Its statements about grants, rank, deletion, notices, or table dependencies must not be used to design R188607 handlers or SQL.

Do not create `UserEmblemAcquisitionList`, restore a 2021 table, or transplant that procedure. Obtain the actual R188607 Emblem request/response contract and current R188607-owned persistence source from Client R188607 behavior, current Server callsites, and current DB evidence. If no corresponding current table/procedure exists, design the required R188607 data model from the proven Client contract rather than reviving the legacy one.

### 88.4 Current implementation gate

Still not safe to implement Type155 persistence/recomputation because the full Client predicate inputs are not yet all mapped to authoritative R188607 Server data. In particular, the ordinary Avatar inventory path is only one branch; Type4 recursion and auxiliary manager maps need exact current producers and row/key semantics. Keep the production C# and SQL unchanged until those inputs and their lifecycle are established.

No production C#/SQL/opcode/config change, build, DB runtime, or live Client test was performed in this pass.


## §89 — Current Server Emblem entry point versus unproven legacy SQL routine (2026-12-19)

### 89.1 Current branch callsites

Rechecked the current branch tree and source:
- `AgentServer/AgentServer.Packet/Mission.cs` (blob `2c00b4952e74e4e192347c8e242284b87ae79ac3`): `Handle_AcquireEmblem` reads one LE Int32 Emblem number, calls private `emblem_AcquireEmblem`, and sends `AcquireEmblem_ACK` only when that method returns true.
- The private method executes stored procedure name `usp_emblem_AcquireEmblem` with `userNum`, `emblemNum`, and `rankResult=true`; it expects a result row with `ret == 0`.
- `AgentServer/AgentServer.Holders/ItemHolder.cs` loads the Server item catalog through its configured item-info procedure and materializes `m_iItemDescNum`, `m_iType`, and `m_iSupplyItemDescNum`. Type 3 real-item resolution returns `m_iSupplyItemDescNum`; Type 4 currently adds its one `m_iSupplyItemDescNum` to `m_packageItemNums`. This is not yet equivalent to the Client's complete recursive Type4 child graph.
- `AgentServer/AgentServer.Database/CharacterAvatarItemRepository.cs` calls `usp_getCharacterAvatarItem` and maps `itemdescnum`, character, position, kind, count, expiry and using-state into `NetItemInfo`.

### 89.2 Integration conclusion

The current Server source contains an Emblem acquisition entry point, but that fact alone does not validate its database contract. The only routine body previously supplied for `usp_emblem_AcquireEmblem` references `UserEmblemAcquisitionList`, which the user has explicitly identified as a 2021-only table absent from R188607. That routine body therefore cannot be accepted as the R188607 implementation of the current callsite. Its provenance must be proven independently before any behavior is attributed to the current DB.

The safe conclusion is an **unverified Server-to-DB dependency at the current Emblem acquisition callsite**, not permission to recreate the legacy table or transplant the routine. Do not change the current handler's grant/transaction/ACK behavior until the R188607 Client request/ACK semantics and current R188607 data ownership are fully mapped.

### 89.3 Type155 reuse boundary

The existing Avatar inventory repository is a plausible reusable read-only source for the ordinary per-character ownership leaf. It does not provide the EmblemInfo enumeration, ItemDescEx `fdNum -> virtual -> supply` index, Type4 recursive child graph, or Client auxiliary manager maps by itself. Do not implement Type155 as a simple `COUNT(*)` over Avatar inventory or as a count of Emblem DB rows.

### 89.4 Next implementation gate

1. Trace the exact R188607 Client Emblem acquire request and ACK parser, including whether it grants inventory items or only updates Emblem state.
2. Trace Client EmblemInfo resource loading and the actual user-owned Emblem presentation data path separately from Type155's descriptor-backed ownership filter.
3. Establish which R188607 Server tables/procedures currently own those data and whether the current acquisition routine is present and compatible; do not use the 2021 routine body as evidence.
4. Build the R188607 DB model and handler/ACK implementation from those proven contracts, then add Type155's authoritative evaluator using the same verified ownership services.

No production C#/SQL/opcode/config change, build, DB runtime, or live Client test was performed in this pass.


## §90 — R188607 Emblem wire-path and implementation boundary (2026-12-19)

### 90.1 Three distinct Client wire paths

| Client raw | Logical opcode | Request | Active Server route | Existing response |
|---:|---:|---|---|---|
| 48 | 110 | `EMBLEM_USER_INFO_LIST_REQ` | `UnknownHandle.Handle_FF6802` | `EMBLEM_USER_INFO_LIST_ACK`, fixed 20-byte body |
| 146 | 1615 | `EMBLEM_EVENT_LIST_REQ` | `UnknownHandle.Handle_FF6602` | `EMBLEM_EVENT_LIST_ACK`, one zero Int32 |
| 1366 | 995 | `EMBLEM_ACQUIRE_REQ` | `Mission.Handle_AcquireEmblem` | `EMBLEM_ACQUIRE_ACK` only if DB call returns `ret=0`; serializer writes requested Emblem number followed by three constant Int32 values of 1 |

TX mappings: logical 254 -> raw 939 (User Info ACK), 567 -> raw 1056 (Event List ACK), 1021 -> raw 1648 (Acquire ACK). These are separate protocol operations. Do not merge their payloads or assume acquisition ACK is the User Info List response.

### 90.2 Client-side data ownership

The R188607 Client static loader trace confirms separate loaders:
- `script/mission/tblEmblemInfo.txt` via `0x141043D80`;
- `script/mission/tblEmblemPositionInfo.txt` via `0x1410454B0`;
- `script/mission/EssenEmblemMissionInfo.txt` via `0x141045E60`;
- followed by a separate CharTitleInfo loader.

EmblemInfo requires exactly 20 fields and stores a structured metadata record. EssenEmblemMissionInfo requires exactly seven fields and is keyed by the mission-number field at input token index 3. Runtime code consumes these mission-number keyed records in a separate mission-condition path. Emblem metadata, Emblem position metadata, Emblem mission challenge metadata and per-user state are separate data domains.

Type155 remains the distinct metadata-filter count: enumerate EmblemInfo records and count those whose ItemDescEx-backed Type-3 recursive ownership predicate succeeds. It is not the User Info List response, Event List response, or acquisition ACK payload.

### 90.3 Current repository DB evidence is insufficient for safe Emblem SQL

The active Server branch contains no tracked Emblem SQL migration or stored-procedure definition. The repository `database/reference-dumps/README.md` says the large `tr_game_db_utf8mb4.sql` payload is only an LFS pointer (175,143,181 bytes); the included 2026-09-23 dump is the separate `tr_game_db_log` schema, not game Emblem schema evidence. This is a repository evidence limitation, not proof that the live R188607 DB lacks those objects.

User-supplied R188607 schema evidence establishes current objects including `tblEmblemInfo`, `tblEmblemUserInfo`, `GameDataEmblemIssue`, and `EssenEmblemMissionInfo`; complete DDL and current Emblem procedure bodies must be revalidated from the actual R188607 DB before replacement SQL is written. The 2021-only `UserEmblemAcquisitionList` and unproven legacy `usp_emblem_AcquireEmblem` body remain excluded.

### 90.4 Implementation order (Client contract first)

1. Decode successful Client consumers for User Info List ACK and Event List ACK, including exact count/record framing and field offsets. Static strings/failure logs do not prove these layouts.
2. Crosswalk Client resource fields to actual R188607 DB `tblEmblemInfo` and `EssenEmblemMissionInfo` definitions, keeping resource metadata distinct from per-user state.
3. Decode successful acquisition ACK consumer and Client-side preconditions. Do not infer grant/rank side effects from three constant ACK integers.
4. Implement dedicated R188607 read handlers and serializers only after ACK layouts are proven.
5. Implement authoritative Type155 count using exact Client EmblemInfo filter and recursive ItemDescEx/Avatar ownership rules, then feed it into existing mission update response/persistence. Preserve accumulative semantics server-side.
6. Only after contracts are proven, add additive R188607 SQL or use verified existing objects. Never restore 2021 schema objects.

### 90.5 Verification boundary

This pass used checked-in R188607 Server source/opcode table, R188607 Research resources, and prior exact-EXE static-disassembly findings preserved in earlier sections. The original EXE is not mounted in the current working container, so no new disassembly is claimed. No production C#/SQL/opcode/config change, build, DB runtime, or live Client test was performed.

## §91 — R188607 Emblem ACK consumers decoded from the recovered Client (2026-12-19)

The previously uploaded trgame_unpacked(1).exe was recovered from the user's Library and revalidated before this pass:
- File size: 50,590,720 bytes.
- SHA-256: 9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4.
- This is the same executable hash used by the earlier Type155 disassembly sections. The following are fresh traces against that exact binary.

### 91.1 ACK dispatch targets

The Client CNetClientManager::dispatchPacket switch at 0x1406C7380 uses the relative jump table at 0x1406E5B88, indexed by raw opcode minus 2. Re-reading the exact table entries gives:

| Raw ACK | Logical ACK | Dispatch target |
|---:|---:|---:|
| 939 | 254 — EMBLEM_USER_INFO_LIST_ACK | 0x1406D0338 |
| 1056 | 567 — EMBLEM_EVENT_LIST_ACK | 0x1406D0280 |
| 1648 | 1021 — EMBLEM_ACQUIRE_ACK | 0x1406D0465 |

This independently confirms the three ACK routes are separate Client parsers.

### 91.2 User Info List ACK — count plus 16-byte records

At 0x1406D0338:
1. Initializes a record vector.
2. Reads a 32-bit record count through 0x1406BC2C0.
3. For each entry, 0x140761F60 sets the generic packet reader length to 0x10; exactly 16 bytes are consumed.
4. The 16-byte record is copied into a vector by 0x1407685C0.
5. The record's first DWORD is used as the ordered key in the Client manager tree at manager offset +0x93D8. The parser first builds a 20-byte temporary value (key DWORD followed by the complete 16-byte wire record) through 0x140762030; 0x140762040 stores that full 16-byte wire record, including DWORD0, at node+0x20..+0x2F. For an already-present key this helper returns the existing node without replacing its payload.
6. After processing the list, dispatch calls interface vtable slot +0x860.

The RTTI-identified CTRNetEventHandler vtable at 0x141F51F08 has a ret-only implementation (0x140029BC0) at slot +0x860. The exact dynamic vtable pointer at this dispatch site is not independently proven, so classify the no-op callback correspondence as strong static evidence; the count and 16-byte record parser are directly established.

Confirmed wire framing: DWORD count + count × 16-byte records. The first DWORD is a record key; the other three DWORDs are stored but their semantic labels remain unknown. The existing Server fixed 20-byte ACK body is not compatible with this framing unless its five DWORDs are intentionally a count plus one record; no such interpretation is established. The handler must not be changed until the current Server serializer is compared field-by-field with this parser.

### 91.3 Event List ACK — count plus 24-byte records, applied to Emblem manager

At 0x1406D0280:
1. Reads a 32-bit record count.
2. For each entry, 0x140761DF0 sets the generic packet reader length to 0x18; exactly 24 bytes are consumed.
3. 0x140083040 appends the complete 24-byte record to a vector (copy of 16 bytes plus 8 bytes; vector stride advances by 0x18).
4. Dispatch invokes interface vtable slot +0x858.

The matching CTRNetEventHandler vtable entry at 0x141F51F08 + 0x858 resolves to 0x1415ECBF0. That method obtains the Emblem manager through 0x141043A30 and forwards the vector to 0x141049100.

The consumer 0x141049100:
- Iterates 24-byte records (stride 0x18).
- Uses the first DWORD as a key in the Emblem manager's tree at manager offset +0x30.
- Creates or updates a per-Emblem node; the key is stored at node +0x20, and the remaining 20 bytes are copied to node +0x28 through +0x3F.

Confirmed wire framing: DWORD count + count × 24-byte records. The first DWORD is an Emblem-manager key; the remaining five DWORDs are persisted into that Emblem entry. Their exact semantic labels and the UI consumers of those five values are still unknown. This is a distinct data path from the User Info List ACK and from Type155's EmblemInfo ownership enumeration.

### 91.4 Acquire ACK — one 16-byte record and UI notification

At 0x1406D0465:
1. Reads a 16-byte record through 0x140761F60.
2. Uses the record's first DWORD as a key to update the Client manager tree at offset +0x93D8, through the same record-copy and keyed-node update helpers used by the User Info List path.
3. Calls interface vtable slot +0x870, passing the first DWORD.

The matching CTRNetEventHandler vtable entry at 0x141F51F08 + 0x870 resolves to 0x1415ECCF0. That callback forwards notification code 0xF1 and the first DWORD to the Client notification dispatcher at 0x1407211A0.

Confirmed wire framing: exactly one 16-byte record (four DWORDs), not a count-prefixed array. The first DWORD identifies the Emblem entry and is also used for the acquisition notification. The remaining three DWORDs are stored in the per-Emblem manager map; this trace does not establish their meanings.

This validates the current Server ACK's total 16-byte width (requested Emblem number plus three Int32 values) against the Client parser, but it does not validate the semantics or correctness of the three constant values. Do not infer grant/rank/expiry meanings from their current value of 1.

### 91.5 Corrected Server compatibility conclusions

- EMBLEM_USER_INFO_LIST_ACK: Client expects a count and 16-byte records. The current Server's fixed 20-byte body must be treated as an unverified placeholder, not a valid decoded response.
- EMBLEM_EVENT_LIST_ACK: Client expects a count and 24-byte records. The current one-zero-Int32 Server response is structurally valid only as an empty list; it does not supply any Event records.
- EMBLEM_ACQUIRE_ACK: Client expects one 16-byte record. Current Server width matches, but the three trailing fields remain semantically unknown.
- User Info and Acquire update the Client manager map at +0x93D8; Event List updates a separate Emblem-manager tree at +0x30. Do not combine these into one SQL result or one serializer.
- The User Info and Event list callback implementations above are tied to the RTTI-identified CTRNetEventHandler vtable; because the dispatch object's live vtable pointer is not independently read at the callsite, callback identity remains strong static correspondence. Packet lengths, record strides, keyed update operations, and the Acquire notification code are directly visible in the dispatch/parser code.

### 91.6 Next evidence gates

1. Trace the readers of the User Info map at CNetClientManager +0x93D8 and the Event Emblem-manager node fields +0x28..+0x3F to assign exact names to all record DWORDs.
2. Trace the Client UI/data consumers of notification 0xF1 and prove the acquisition ACK preconditions and state transition. Do not infer DB grant side effects from the notification.
3. Compare the current Server User Info placeholder serializer and the supplied live R188607 Emblem schema with the now-proven 16-byte record layout. Obtain the actual current data source/column semantics before implementing records.
4. For Event List, identify the authoritative R188607 event/emblem-state source and populate the 24-byte records only after the five trailing fields are mapped.
5. Keep Type155 ownership counting separate. The Event list's 24-byte records do not replace Type155's EmblemInfo -> ItemDescEx -> recursive ownership filter.

Verification: fresh llvm-objdump disassembly and direct relative jump-table decoding from the recovered executable SHA-256 above. No production C#/SQL/opcode/config change, DB runtime, build, or live Client test was performed.


## §92 — Event ACK state consumers and Acquire notification boundary (2026-12-19)

This pass continues from the exact Client executable hash recorded in §91. It traces the Event manager's keyed node lookup and the Acquire callback's downstream notification wrapper.

### 92.1 Event List records are retained as a keyed 24-byte state node

The Event ACK parser calls the interface slot +0x858, whose RTTI-correlated callback at 0x1415ECBF0 forwards the vector to 0x141049100.

At 0x141049100:
- Iteration stride is 0x18 bytes (24 bytes).
- Input DWORD [record+0] is used as the ordered-tree key.
- A new 0x40-byte tree node is allocated; key is written at node+0x20.
- The full 20-byte tail [record+4..record+0x17] is copied to node+0x28..node+0x3F.
- The tree is the Emblem manager's member at +0x30.

The getter at 0x141047780 searches that +0x30 tree by DWORD key and returns node+0x28 when found, otherwise null. This proves the 20-byte tail is stored intact as the Event-state payload; it does not assign names to its five DWORDs.

### 92.2 Current direct consumers use Event-node presence, not decoded tail fields

Only three direct callsites of 0x141047780 were found in the full executable disassembly:
- 0x141041B16
- 0x1413B1AE7
- 0x1413B25E8

Each saves the returned pointer and later tests it for null/non-null. In these callsites, no DWORD at node+0x28, +0x2C, +0x30, +0x34, or +0x38 is read. Thus the observed use is an Emblem-keyed Event-state existence gate. The five stored DWORDs may be consumed elsewhere through another access path, but no such direct field reader was established in this pass.

Do not mistake the manager's separate +0xE0 tree for this Event-state tree: helper 0x141048740 searches +0xE0, iterates a separate DWORD vector, and validates its keys through Emblem metadata at +0xD0. That path is distinct from the +0x30 Event ACK state tree.

### 92.3 Acquire ACK notification does not carry the Emblem key into the notification payload

The Acquire ACK parser at 0x1406D0465 reads one 16-byte record and updates the Client manager's keyed record map at +0x93D8. It then invokes interface slot +0x870 with the record's first DWORD.

The RTTI-correlated callback at 0x1415ECCF0 sets R8D to 0xF1 and tail-calls 0x1407211A0, while forwarding the original key in EDX. The wrapper 0x1407211A0 uses RCX as its manager/context and R8D as the notification code; it does not read EDX. It constructs and sends an internal notification packet containing:
- 16-bit code 0x005E;
- 16-bit zero field;
- DWORD notification code 0x000000F1.

Therefore, the Emblem key is used for the keyed map update, but it is not included in the notification packet produced by this wrapper. The notification is a generic code-0xF1 signal, not proof of a per-Emblem UI event or a grant/rank transition.

### 92.4 User Info record layout: byte width is 16, with a duplicated key in the stored node

The User Info parser at 0x1406D0338:
- Reads a DWORD count.
- Calls 0x140761F60, which sets the generic packet reader length to 0x10.
- Copies each 16-byte input record into a vector.
- Builds a temporary keyed value with the first DWORD as the tree key and copies the original 16-byte record as the value payload.
- Inserts/updates the keyed tree through 0x140762040 at the Client manager field +0x93D8.

The keyed node therefore retains the original four DWORD record (the first DWORD is also repeated as the tree key). The exact labels/meaning of all four record DWORDs remain unknown. No authoritative SQL mapping can be inferred from their storage representation.

### 92.5 Implementation boundary

- Event ACK's first DWORD is an Emblem key; the remaining five DWORDs are opaque retained state. Current direct consumers establish presence checks only.
- User Info ACK's record is 16 bytes/four DWORDs; the first DWORD is the map key and the complete record is retained as the value.
- Acquire ACK's 16-byte record updates that same User Info keyed map; its callback emits generic internal notification 0xF1 and does not include the key in the wrapper-generated notification packet.
- These Client storage shapes still do not identify current R188607 DB columns or procedure contracts. Do not add guessed C# models, SQL projections, or field names.

Verification: full executable disassembly scan plus focused disassembly of 0x1406D0338–0x1406D0465, 0x140761F60, 0x140762030, 0x140762040, 0x141047780, 0x141048740, 0x141049100, 0x1415ECCF0, and 0x1407211A0. No production C#/SQL/opcode/config change, build, DB runtime, or Live Client test.


## §93 — Event-state UI gates and User Info map reader audit (2026-12-19)

This pass follows the three direct Event getter callsites in their surrounding Client UI-building routines and rechecks every direct executable reference to the User Info keyed-map member.

### 93.1 Event state is consulted while building Emblem presentation entries

The Event getter at 0x141047780 is called from three Emblem/UI processing routines:
- 0x141041A50, using the DWORD at the current Emblem record +0xA0 as lookup key;
- 0x1413B19xx (callsite 0x1413B1AE7), using the DWORD at the current record +0xC18;
- 0x1413B24xx (callsite 0x1413B25E8), also using the current record +0xBF8.

In each caller, the returned Event-state payload pointer is retained as a local value and subsequent control flow uses its presence/absence as one input to presentation/eligibility decisions. The same routines also consult other independent state helpers (including 0x141047460, 0x141048F20, 0x141048740, and 0x141055C90); therefore the Event lookup is one gate among several, not a complete Emblem ownership or availability verdict.

No caller reads the five DWORDs in the Event payload. The record's first DWORD is demonstrably the lookup key; the tail remains opaque. The three caller-side offsets differ because the routines operate on different Client-side Emblem/UI record shapes; do not normalize them into a guessed DB column or one universal field offset.

### 93.2 User Info keyed map: confirmed write path, no direct read xref found

The User Info parser at 0x1406D0338 constructs a four-DWORD/16-byte wire record, then builds a 20-byte tree input containing DWORD0 as the separate ordered key plus the complete 16-byte wire record as payload. Helper 0x140762040 stores that full payload at node+0x20..+0x2F; DWORD0 is therefore duplicated as the tree key and as the first DWORD of the stored payload.

A fresh full-disassembly search for direct references to the +0x93D8 member finds the parser's address-taking use plus unrelated byte-field accesses in different object contexts. No second direct address-taking/read callsite for this map member was established in the executable. This does not prove the map is never consumed: generic tree traversal, an indirect method, or a different manager/context path may access it without embedding the same member offset. It does mean that no concrete User Info field consumer or semantic interpretation can currently be claimed.

The Acquire ACK parser writes its single 16-byte record into this same keyed map and invokes the generic 0xF1 notification path described in §92. The notification wrapper still ignores the forwarded Emblem key. Thus the current evidence establishes map population and generic notification, but not a named UI reaction to any of the four User Info DWORDs.

### 93.3 Consequences for Server implementation

- Event ACK can be modeled structurally as count + 24-byte records, but its five tail DWORDs must remain opaque until their R188607 data owner is identified. Current UI evidence justifies preserving the keyed presence state, not inventing field meanings.
- User Info ACK can be modeled structurally as count + 16-byte records, with the original four-DWORD record retained. No field names, status semantics, or SQL source columns are proven.
- Acquire ACK's 16-byte shape is confirmed, but the trailing three DWORDs and the server-side transition that should populate them remain unresolved.
- Do not implement guessed serializers or SQL joins. Continue by tracing Client manager lifecycle/indirect tree consumers and correlating the exact Client resource records with live R188607 DB DDL and routine bodies supplied from that DB.

Verification: fresh full llvm-objdump disassembly of the recovered executable SHA-256 recorded in §91; focused ranges around 0x141041A50, 0x1413B19xx, 0x1413B24xx, 0x140762030, and 0x140762040; full-text direct-reference search for 0x93D8. Static analysis only. No production C#/SQL/opcode/config change, build, DB runtime, or Live Client test.


## §94 — Event manager singleton lifecycle and Event-tree teardown (2026-12-19)

This pass follows the Event ACK callback through its manager accessor and the manager's static initialization/termination paths.

### 94.1 Event callback resolves a process-global Emblem manager

The Event callback at 0x1415ECBF0 calls 0x141043A30 to obtain its manager/context, then calls 0x141049100 with that object and the decoded 24-byte record vector. The accessor at 0x141043A30 uses a thread-local initialization guard and returns the static object rooted at 0x142B2F4F0. The Event tree used by 0x141049100 is at manager +0x30, i.e. global address 0x142B2F520.

The static initializer at 0x1410437E0 initializes this object and several adjacent manager-owned containers. In particular, it creates the +0x30 tree sentinel at 0x142B2F520 (40-byte tree header/node allocation pattern) before publishing the initialized object through the accessor guard. This establishes the Event-state tree as part of a process-global Client Emblem manager, not a per-character object or a transient parser-local container.

### 94.2 Event tree has process-shutdown cleanup, but no runtime clear path is proven

The static termination routine at 0x141C52600 restores the object's vtable pointers and destroys its owned containers. It explicitly calls 0x1400CD2B0 with RCX = 0x142B2F520, the Event tree root at manager +0x30. This is consistent with destruction of the Event tree during static-object teardown.

This is process-lifetime cleanup evidence only. It does not show when or whether the Client clears Event entries during account changes, reconnects, lobby transitions, or refreshes. No runtime clear/reset callsite for the +0x30 tree was identified in this pass. Likewise, no per-user keying or persistence semantics can be inferred merely from the manager's global lifetime.

### 94.3 User Info map remains a separate, unresolved object path

The User Info map updated by the ACK parser at packet-handler/context offset +0x93D8 is not the Event manager's +0x30 tree. Do not conflate their lifetimes or ownership. The Event callback's accessor resolves the global Emblem manager described above; the User Info parser's +0x93D8 insertion occurs on its packet context and has not yet been traced to an equivalent named singleton or a concrete semantic reader.

### 94.4 Implementation consequences

- The Event ACK tree is a process-global Client-side Emblem manager structure keyed by Emblem number. Server-side implementation should preserve the Client's keyed state semantics, but must still source the records from verified R188607 data.
- The tree is destroyed at Client process shutdown. Runtime refresh/reset behavior remains unknown; do not assume records are session-only, account-only, or permanent.
- User Info +0x93D8 is a separate state path. Its owner and lifecycle remain open.
- No guessed DB table, column, account key, or expiry rule is authorized by these lifecycle facts.

Verification: fresh disassembly of 0x1410437E0, 0x141043A30, 0x1415ECBF0, 0x141049100, and 0x141C52600–0x141C527A8 from the recovered executable SHA-256 recorded in §91; global-reference scan for 0x142B2F4F0 and 0x142B2F520. Static analysis only. No production C#/SQL/opcode/config change, build, DB runtime, or Live Client test.


## §95 — Event ACK refresh/update semantics and conditional prelude (2026-12-19)

This pass re-disassembled the Event ACK updater 0x141049100 and the helper it conditionally invokes before processing a non-empty Event tree.

### 95.1 Event ACK updater performs keyed insert-or-overwrite, not a snapshot replacement

At 0x141049100:
- RCX is the global Emblem manager returned by 0x141043A30; RDX is the vector of 24-byte Event records.
- It checks qword [manager+0x38] before iterating. This is the Event tree's non-empty/count field adjacent to the tree header at manager+0x30.
- For each 24-byte record, it searches the tree at manager+0x30 using DWORD0 as the key.
- If the key is absent, it allocates a 0x40-byte node, stores the key at node+0x20, initializes the tree links, and inserts it.
- Whether newly inserted or already present, it copies the record's 20-byte tail to node+0x28..+0x3F. Existing keys are therefore overwritten in place; new keys are added.
- The routine's loop is driven by the incoming vector count. It does not walk the pre-existing tree to remove keys omitted from the incoming vector, and it does not explicitly reset the +0x30 tree before this loop.

Consequently, 0x141049100 by itself implements incremental keyed merge/update, not a complete replacement of the Event map from a snapshot. If the protocol sends a full snapshot, some separate clear/reset step would be required to remove stale keys; this pass did not establish such a step.

### 95.2 The conditional helper is not proven to clear the Event tree

When [manager+0x38] is nonzero, 0x141049100 calls 0x1419D2AA0 with the manager pointer before entering the record loop.

The helper's body obtains thread-local/global intrusive-list sentinels through 0x14002F9B0 and calls generic list-link manipulation helpers. It does not reference the Event tree member at manager+0x30, nor does its body traverse the Event tree nodes or reset its root/count fields. Its behavior is consistent with unlinking the supplied manager/context from an auxiliary linked structure, but the semantic identity of that auxiliary registration list is not proven here.

Therefore, do not interpret this conditional call as Event-tree clearing. It is a distinct prelude whose exact purpose remains open. The fact that it runs only when the Event tree is non-empty is a control-flow correlation, not proof that it removes old Event keys.

### 95.3 Refresh/lifecycle conclusion

- Event ACK duplicate keys overwrite their existing 20-byte payload; new keys are inserted.
- Keys absent from a later ACK are not deleted by 0x141049100 itself.
- No separate runtime reset/erase path for manager+0x30 has yet been identified.
- This leaves one important protocol question unresolved: whether Event ACK is an additive delta, whether a different Client path clears the tree before a snapshot, or whether the server must preserve/clear state according to a session lifecycle event not yet traced.
- Do not implement server-side stale-key retention or snapshot clearing based on assumption. The Server response contract needs this behavior resolved from Client call paths and actual R188607 data semantics.

Verification: fresh llvm-objdump of the recovered executable SHA-256 in §91; focused disassembly of 0x141049100–0x1410492B5, 0x141047780, 0x1419D2AA0, 0x14002F9B0, and generic list helper 0x141BB4350. Full disassembly has 7,720,498 lines. Static analysis only; no production C#/SQL/opcode/config change, build, DB runtime, or Live Client test.


## §96 — Event updater prelude is auxiliary Thread-Local registration, not Event-tree mutation (2026-12-19)

This pass traced the conditional call from §95 into 0x1419D2AA0 and compared its use across the Client executable.

### 96.1 The helper operates on two Thread-Local pointer collections

- 0x1419D2AA0 obtains the current thread's registry through 0x14002F9B0, then searches two pointer ranges in that registry for the supplied object pointer.
- If the pointer is not already present in either range, it appends the pointer to the second range. It does not receive an Event key or record vector, and it does not access the Emblem manager's +0x30 tree.
- The companion 0x1419D2B30 searches the same two ranges and nulls a matching pointer slot; it does not traverse an Event tree.
- The TLS accessor uses the Windows thread environment block and slot index 0x2C, and returns the initialized registry object. Its thread-exit callback at 0x141C4C1B0 destroys the registry's two container objects. This supports describing the structure as a Thread-Local pointer-registration/cleanup registry; the exact higher-level meaning of each registered object remains unknown.

### 96.2 The helper is generic, not Emblem-specific

- The full disassembly contains many callsites to 0x1419D2AA0 and 0x1419D2B30 across unrelated code regions, including paired registration/unregistration patterns. The helper is therefore a general Client lifetime/Thread-Local bookkeeping utility, not an Event-specific clear routine.
- Event updater 0x141049100 invokes 0x1419D2AA0(manager) only when the Event tree is already non-empty and the incoming record vector is non-empty. In this context, the manager pointer is being registered in the current thread's auxiliary registry before keyed record processing.
- Neither 0x1419D2AA0 nor 0x1419D2B30 reads/writes manager+0x30, Event keys, or the 20-byte Event payloads. No evidence that either helper erases or resets Event nodes was found.

### 96.3 Updated interpretation and remaining unknowns

- The §95 conditional prelude is now identified as Thread-Local pointer registration, not an Event-tree reset. Its conditional placement may be associated with the manager's use/lifetime on the current thread, but the precise reason for checking non-empty Event state remains unproven.
- Event updater semantics remain unchanged: insert missing keys and overwrite existing payloads; no removal of omitted keys in this routine.
- The protocol-level delta-versus-snapshot question remains open. Continue searching for other callers of generic tree erase/clear routines, manager replacement/reinitialization, and packet ordering around repeated Event ACKs.
- Do not infer per-account/session lifecycle or implement stale-key deletion from this registration behavior.

Verification: exact recovered executable SHA-256 as recorded in §91; disassembly of 0x14002F9B0, 0x1419D2AA0–0x1419D2B30, TLS callback 0x141C4C1B0, Event updater 0x141049100, and full-disassembly xref counts for both helpers. Static analysis only. No production C#/SQL/opcode/config change, build, DB runtime, or Live Client test.


## §97 — User Info keyed map: exact insertion shape and limited presence consumer (2026-12-19)

This pass revisited the +0x93D8 member from §91–§93 and traced its insertion helper and all exact-offset references in the recovered executable.

### 97.1 ACK parser inserts the complete 16-byte wire record into a keyed tree

- The User Info ACK parser path around 0x1406D0338 iterates the decoded record vector and passes each record through 0x140762040 with RCX = object +0x93D8.
- Helper 0x140762040 performs a red-black-tree search using DWORD0 as the key. For a missing key it allocates a 0x30-byte node, stores the key at node+0x1C, and copies the complete 16-byte wire record into node+0x20..+0x2F. If the key already exists, it returns the existing node with an existing/not-inserted indicator and does not overwrite the stored payload.
- The tree therefore retains the full four-DWORD/16-byte User Info record as its value, with DWORD0 also duplicated as the tree key. This agrees with the wire parser's count + 16-byte record framing from §91. The meanings of the four DWORDs remain unknown.

### 97.2 Owner/reset boundary and one limited consumer

- The member is stored at object offset +0x93D8. Initialization/reset routine 0x1406C61A0 writes zero to its first byte while initializing a much larger Client state object. It is called both from the object's static initialization path and from 0x14070F930. This establishes an initialization/reset touchpoint, but does not prove that existing tree nodes are individually freed at that point or identify the account/session transition that triggers it.
- A separate routine at 0x140710800 tests byte [object+0x93D8] for nonzero before proceeding into a different tree at +0x93C8. This is a presence/initialization gate only: that routine does not search the +0x93D8 tree, read its four-DWORD values, or establish their semantics.
- A full exact-offset scan found no other direct readers of +0x93D8 values beyond the parser insertion and this presence check. Generic/indirect consumers remain possible, so the conclusion is limited to direct xrefs.
- The +0x93D8 tree belongs to the large Client state object used by the ACK parser; it is not the process-global Event tree at Emblem manager +0x30. Keep the two ownership/lifecycle paths separate.

### 97.3 Updated User Info conclusions

- User Info records are keyed by DWORD0 and retained as complete 16-byte values in a Client-object-owned tree.
- A reset/initialization routine touches the member, but exact reset timing and per-user lifetime remain unresolved.
- The only additional direct consumer identified so far checks member presence; no field-level consumer for DWORD1–DWORD3 has been proven.
- Do not map the four DWORDs to DB columns, account keys, rank, expiry, or acquisition state without further R188607 evidence.

Verification: exact recovered executable SHA-256 as recorded in §91; disassembly of 0x1406D0338–0x1406D0526, helper 0x140762040, initialization/reset 0x1406C61A0, routine 0x14070F930, presence check 0x1407108B8, and full exact-offset xref scan. Static analysis only. No production C#/SQL/opcode/config change, build, DB runtime, or Live Client test.


## §98 — User Info map container layout recheck and Event-tree mutation boundary (2026-12-19)

This pass rechecked the exact object offsets behind the User Info ACK insertion helper and searched all direct references to the global Event tree root.

### 98.1 User Info +0x93D8 is a tree-container object, not a four-DWORD flag

- The ACK parser at 0x1406D03DB passes RCX = packet-context object +0x93D8 to 0x140762040. The helper immediately reads qword [RCX] as its tree header/sentinel pointer, then searches the RB tree using DWORD0 of the incoming record.
- For a missing key, it allocates a 0x30-byte node, stores DWORD0 at node+0x1C, copies the complete 16-byte wire record at node+0x20, and links the node into the tree. The node therefore holds a separate 4-byte ordered key plus a 16-byte value that itself begins with the same key DWORD. Existing keys return the existing node without overwriting its stored value.
- This makes +0x93D8 the address of a tree-container object, not a scalar field holding one of the four wire DWORDs. The actual root/header is reached through the first qword of that container.
- The earlier §97 description of 0x1407108B8 as a generic presence/initialization check should be read narrowly: it compares the low byte at +0x93D8 before later traversing a different tree at +0x93C8. It does not inspect any User Info record field or prove account/session reset semantics. No reset timing is established by that comparison.
- The 0x1406C61A0 call from 0x14070F930 remains an object initialization/reset call at a broad state-object level; this pass did not prove that it specifically clears the +0x93D8 tree nodes. Do not claim that it is an account-change or reconnect reset.

### 98.2 Event manager +0x30 direct mutation search

- A full-disassembly scan for the global Event tree address 0x142B2F520 finds its direct initialization in 0x1410437E0 and its process-shutdown destruction in 0x141C52783. No other instruction directly materializes that global address.
- The Event manager accessor 0x141043A30 has many callers across Client code, but the only proven record-level getter and updater remain 0x141047780 and 0x141049100. The updater is still insert-or-overwrite; the getter performs keyed lookup.
- Generic tree-destruction helper 0x1400CD2B0 has many unrelated callsites throughout the executable. A call to this generic helper is not evidence that the Event tree is being cleared unless the caller's RCX is proven to be manager+0x30. No runtime callsite with that proven argument was found beyond static teardown.
- This narrows, but does not eliminate, the possibility of an indirect/virtual clear path: a manager method could pass the member address through a register or wrapper. No such runtime clear path is proven in this pass.

### 98.3 Current boundary

- User Info remains a separate Client-object-owned RB tree of 16-byte records keyed by DWORD0. The remaining three DWORDs have no proven field-level meaning.
- Event remains a process-global Emblem-manager RB tree, updated by keyed insert/overwrite. Runtime deletion/reset and delta-versus-snapshot semantics remain unresolved.
- Keep all production implementation blocked on the exact R188607 record data owner and lifecycle contract. Do not introduce guessed DB fields or stale-key deletion behavior.

Verification: exact recovered executable SHA-256 as recorded in §91; focused disassembly of 0x1406D03DB–0x1406D0521 and 0x140762040–0x140762140; full-disassembly exact-address scan for 0x142B2F520 and callsite audit for 0x1400CD2B0. Static analysis only. No production C#/SQL/opcode/config change, build, DB runtime, or Live Client test.


### 2026-12-19 User Info owner initialization/reset call-chain recheck (§99)

Fresh exact-EXE trace (SHA-256 verified against §91):

- The broad state initializer at `0x1406C61A0` is called from the large static initialization routine at `0x1406C5B48` and from `0x14070F945` (inside routine `0x14070F930`). This confirms two call contexts: process/static initialization and a later reinitialization path. It does **not** establish that the latter is login, logout, account switch, reconnect, or a per-user boundary.
- The initializer touches many distant state-object members and resets a byte at object+`0x93D8` to zero at `0x1406C66B8`. In this pass, no destructor/erase call with a proven argument of object+`0x93D8` was found in that initializer. The byte write alone does not prove that RB-tree nodes are freed or that the User Info map is cleared; do not equate it with a container teardown.
- The parser still passes object+`0x93D8` to the keyed-tree insertion helper at `0x1406D03DB`. The apparent tension between a byte reset in the broad initializer and the helper's tree-header access remains unresolved at the exact object-layout level. Treat +`0x93D8` as the parser's tree-container address per §98, but do not assign lifecycle semantics to the byte reset.
- `0x14070F930` invokes the initializer and then evaluates other state/argument-dependent branches, including a call through `0x1407DD4D0` and cleanup/notification helper `0x140029DD0`. Its callsite context is not independently identified as an account/session transition. A direct-call/reference scan found no additional static direct callsite for `0x14070F930`; a callback/vtable/indirect invocation remains possible but unproven.
- Consequently, this pass narrows the initialization call graph but does not resolve the User Info map's account/session lifetime, nor prove that existing User Info nodes are erased during reinitialization. No field semantics for the remaining three record DWORDs are established.

Verification: exact executable SHA-256 `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`; focused disassembly `0x1406C5A80–0x1406C6743` and `0x14070F930–0x14070F9BA`; full-disassembly xref scan for `0x14070F930` and object offset `+0x93D8`. Static only; no production changes/build/DB runtime/live Client test.


## §100 — User Info container reset-byte and adjacent tree teardown recheck (2026-12-19)

### 100.1 The +0x93D8 write is a byte write, not a demonstrated tree reset
- In broad state routine \`0x1406C61A0\`, instruction \`0x1406C66B8\` writes one zero byte to [object+0x93D8] (using the object base retained in RSI).
- The ACK parser later passes the address \`object+0x93D8\` to \`0x140762040\`, whose first operation reads a qword from that address as the RB-tree header/sentinel pointer (§98).
- Therefore the initializer's one-byte store must not be described as clearing the qword tree header or freeing its nodes. It changes only the least-significant byte of the qword. Given the alignment of ordinary RB-tree node/header allocations, that byte may already be zero; static evidence here does not establish the actual runtime value before the store.
- This refines §99: the byte write is not evidence of a User Info map reset, and it does not establish a session/account boundary.

### 100.2 The same broad routine tears down the adjacent +0x93C8 structure, not +0x93D8
- In the tail of \`0x1406C61A0\`, code at \`0x1406C6E4F–0x1406C6E79\` passes \`object+0x93C8\` to generic tree cleanup \`0x1400A4A60\` and then frees a \`0x60\`-byte allocation associated with that member.
- The adjacent \`object+0x93E0\` is separately passed to \`0x14002D080\`. No equivalent cleanup call with a proven argument of \`object+0x93D8\` appears in this routine's teardown sequence.
- This is a useful negative boundary: the routine explicitly handles +0x93C8 and +0x93E0, while the User Info ACK tree at +0x93D8 is not shown being torn down here. It does not prove that +0x93D8 has no cleanup elsewhere, or that it leaks; other ownership/destructor paths remain possible.

### 100.3 Shared User Info / Acquire map behavior remains distinct from lifecycle
- User Info ACK parser uses \`0x140762040\` to insert records into the tree at \`object+0x93D8\` (§98).
- Acquire ACK parser also derives the same \`object+0x93D8\` address before its keyed lookup/update path (§91). This supports the established shared keyed-map relationship between User Info and Acquire ACK records; it does not establish that the map is per-account or process-global.
- Generic helper \`0x1405CB370\` is a keyed RB-tree lower-bound/search helper; it compares the incoming DWORD key against node key at \`node+0x1C\` and returns the candidate/sentinel position. It does not itself define record-field semantics or lifecycle.

### 100.4 Result and remaining boundary
- The earlier claim that the initializer resets a byte at +0x93D8 is retained as a literal instruction observation, but its interpretation is narrowed: it is not a tree clear.
- The state object's ownership, caller context for \`0x14070F930\`, actual destructor/erase path for +0x93D8, and the three non-key User Info DWORD meanings remain unresolved.
- No production implementation should be based on an assumed reset or per-user lifetime.

Verification: executable SHA-256 \`9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4\`; full-disassembly inspection around \`0x1406C66B8\` and \`0x1406C6E4F–0x1406C6E85\`; focused disassembly \`0x1405CB370–0x1405CB3B6\` and \`0x14012BE80–0x14012BF89\`. Static only; no production changes/build/DB runtime/live Client test.



## §101 — User Info insertion versus Acquire replacement semantics (2026-12-19)

### 101.1 Corrected tree value width: 16-byte wire value plus separate 4-byte tree key
- Both ACK paths use generic record builder 0x140762030 followed by tree helper 0x140762040.
- 0x140762030 writes the first DWORD from its RDX input to the start of a temporary structure, then copies 16 bytes from its R8 input to temporary offset +4. At both User Info and Acquire callsites, RDX and R8 point to the same parsed 16-byte wire record. The temporary is therefore 20 bytes: DWORD0 as the separate tree key, followed by the complete original 16-byte wire record.
- 0x140762040 reads the separate key at temporary+0, stores it at RB-tree node+0x1C, and copies the full 16-byte payload at temporary+4 into node+0x20..+0x2F. Thus the node contains a 4-byte ordered key plus a complete 16-byte wire value; the wire value includes its own DWORD0. Earlier descriptions that said only the remaining 12 bytes were copied are corrected here.
- The four DWORD meanings remain unknown. This is a storage-layout clarification, not a semantic decode.

### 101.2 User Info ACK is insert-if-absent, not an overwrite
- User Info loop parses each 16-byte record, constructs the 20-byte key+value temporary through 0x140762030, and calls 0x140762040 with the map at object+0x93D8.
- In 0x140762040, when lower-bound search finds an existing exact key, the helper takes the existing-node branch at 0x1407620A3–0x1407620B2, returns the existing node and an inserted=false indicator, and does not copy the new payload into that node.
- For a missing key, it allocates a 0x30-byte node, stores key at +0x1C and all 16 wire bytes at +0x20, then links the node.
- Therefore repeated User Info ACK records with an already-present key do not refresh that record through this path. This does not prove whether the packet is intended as a one-time list, whether a separate reset occurs before a new list, or whether another indirect mutation exists.

### 101.3 Acquire ACK explicitly erases an existing key before reinserting
- Acquire ACK parses one 16-byte record into the local record buffer. The first DWORD is passed as the search key to 0x1405CB370 at 0x1406D04B5, which returns the lower-bound candidate node/sentinel.
- The parser obtains the map's header/sentinel pointer via 0x14012BE80 at 0x1406D04C5, then 0x140072310 compares the candidate pointer with that sentinel pointer.
- If the candidate is not the sentinel (an existing key was found), the parser calls 0x1403F25F0 at 0x1406D04F1 with that candidate. The helper unlinks/rebalances the RB-tree node through 0x14002D220 and frees the 0x30-byte node. The path then constructs the 20-byte key+full-wire-value input and calls 0x140762040 to insert the new record.
- This establishes replace-by-key behavior for Acquire ACK, in contrast to User Info ACK's insert-if-absent behavior. It does not identify the three trailing DWORD semantics or prove why the two ACK paths intentionally differ.

### 101.4 Consequences for lifecycle and Server contract
- User Info's insert-if-absent behavior makes the unresolved +0x93D8 reset/clear lifecycle materially important: a subsequent packet with the same key will not refresh the old value unless another path first removes it.
- No such +0x93D8 reset has yet been proven. The single-byte initialization store and the cleanup of adjacent +0x93C8/+0x93E0 remain insufficient to claim a User Info map clear (§100).
- Event ACK remains a separate manager tree whose updater overwrites an existing key's 20-byte tail. Do not conflate Event upsert, User Info insert-if-absent, and Acquire erase-then-insert.
- Server handler/DB work remains blocked on authoritative R188607 data ownership, lifecycle, and field meanings. No guessed table or 2021 procedure should be introduced.

Verification: exact executable SHA-256 9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4; focused disassembly 0x1406D03CB–0x1406D03E7, 0x1406D04A2–0x1406D0526, 0x140762030–0x140762125, 0x1403F25F0–0x1403F2674, and 0x14002D220–0x14002D357. Static only; no production changes/build/DB runtime/live Client test.


### 2026-12-19 User Info state initializer indirect-reference audit (§102)

Fresh PE-layout verification and exact-EXE full-disassembly cross-check for the unresolved function pointer `0x14070F930`:

- Re-parsed the PE section table rather than treating the raw file offset as a virtual address. The sole raw occurrence of the little-endian pointer `0x14070F930` is at file offset `0x1D77678`, which maps into `.rdata` at VA `0x141D78278` (RVA `0x1D78278`). This corrects the earlier unverified address interpretation.
- The surrounding `.rdata` region is a dense sequence of function pointers from `0x1406EAA40` through several `0x1406EE...` routines; the target is followed by data pointer `0x1425D3CE8`, then more function pointers. This is consistent with an indirect-dispatch/function table region, but its owning type/table boundary is not yet proven.
- Full-disassembly text contains no direct call or address-taking reference to `0x14070F930`; its only raw pointer occurrence is the `.rdata` entry above. Therefore the caller is likely indirect if this entry is active, but the exact callsite and dispatch index are not established.
- Nearby constructor `0x1406C4AC0` stores distinct table addresses `0x141D782A8` and `0x141D78288` into static object `0x142A9C6E0` fields. Those are not the target entry address `0x141D78278`; adjacency alone does not prove that the constructor owns or dispatches the `0x14070F930` entry. A second initializer `0x1406C6800` likewise stores `0x141D782A8` / `0x141D78288` into an object, not `0x141D78278`.
- The function body at `0x14070F930` still calls broad initializer `0x1406C61A0`, tests object+ `0x6638`, then invokes `0x1407DD4D0`; on success it writes bytes at +`0x28` and +`0x9369`. No account/login/reconnect label is justified by these facts. The +`0x93D8` tree reset/clear semantics remain unproven.

**Conclusion:** this pass corrects the PE address and confirms a single indirect-table-like pointer occurrence, but it does not identify the table owner, virtual slot, caller, or lifecycle meaning. Do not treat the nearby constructor tables as the owner without a matching object/vtable proof. No production code, SQL, opcode, or config was changed; no build, DB runtime, or live Client test was performed.

Next:
1. Identify the exact table boundary/RTTI or registration metadata surrounding `0x141D78278`; prove whether it is a vftable, callback table, or another dispatch structure.
2. Trace indirect reads/calls that can select the entry, then establish the concrete owner and call context of `0x14070F930`.
3. Determine whether `0x1406C61A0` actually destroys/resets the RB tree at object+`0x93D8`, or merely initializes adjacent state; do not infer from the one-byte write.
4. Continue Event manager +`0x30` reset/delete and ACK ordering analysis separately; User Info +`0x93D8` is a different object/member.
5. Decode User Info/Event trailing DWORDs and crosswalk only exact R188607 resource data with current R188607 DB DDL/routines. Exclude 2021-only `UserEmblemAcquisitionList` and legacy procedure behavior.
6. No production C#/SQL/opcode/config changes until ownership, lifecycle, field semantics, and current DB data owners are proven. No build/DB runtime/live Client test in §102.


### 2026-12-19 User Info reset-member write and state cleanup boundary (§103)

Fresh inspection of the exact recovered R188607 executable and the complete `0x1406C61A0` body refines the +`0x93D8` lifecycle claim:

- The only write to object+`0x93D8` inside `0x1406C61A0` is a **single-byte** zero store at `0x1406C66B8` (`mov byte ptr [rsi+0x93D8],0`). It is not a qword tree-header reset and does not itself unlink/free RB-tree nodes.
- The same routine does perform explicit cleanup of other independently addressed members: for example object+`0x98E8` is conditionally traversed/destroyed and its pointer nulled; object+`0x98F0` and object+`0x98F8` have separate cleanup paths; object+`0x94D0` is passed to `0x140071FE0`. These are different offsets and cannot be treated as cleanup of +`0x93D8`.
- The routine also initializes numerous flags/scalars and invokes other member initializers. Its broad reset/initialization role is clear from its body, but the single-byte +`0x93D8` store does not establish the full RB-tree lifecycle.
- Full-disassembly direct-call scan finds only two direct callsites for `0x1406C61A0`: `0x1406C5B48` and `0x14070F945`. This narrows the direct-call graph but does not exclude indirect calls or prove when the containing state object is associated with a user/account.
- The earlier §102 PE mapping remains correct: the lone raw pointer to `0x14070F930` is at `.rdata` VA `0x141D78278`. However, the constructor `0x1406C4AC0` and `0x1406C6800` store `0x141D782A8` and `0x141D78288`, not `0x141D78278`; adjacency is not ownership evidence. The dispatch-table-like region still needs a proven table boundary and indirect callsite.

**Conclusion:** object+`0x93D8` is explicitly touched by the broad state initializer only as a byte write in the inspected body. No tree clear, node destruction, or map replacement is proven. Keep User Info insertion-if-absent semantics and the unresolved reset/lifecycle question separate. No production code/SQL/opcode/config changes; no build, DB runtime, or live Client test.

Next:
1. Identify the type/table boundary containing `0x141D78278` and find code that loads/calls this entry indirectly.
2. Trace the two direct callers of `0x1406C61A0` and their object construction/ownership context; distinguish static initialization from runtime transition without assigning login/account meaning prematurely.
3. Search all generic tree destruction/clear helpers for an exact object+`0x93D8` argument or a proven containing-object destructor; byte store at +`0x93D8` is not cleanup evidence.
4. Continue Event manager +`0x30` clear/delete and ACK ordering independently.
5. Decode User Info/Event trailing DWORDs and crosswalk exact R188607 resources to current R188607 DB DDL/routines only. Exclude 2021-only `UserEmblemAcquisitionList` and legacy procedure behavior.
6. No speculative production C#/SQL/opcode/config changes, build, DB runtime, or live Client test before evidence closes these contracts.


## §104 — Recheck of the +0x93D8 field against the containing-object cleanup path (2026-12-19)

Static disassembly follow-up using the supplied R188607 Client executable (SHA-256 `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`):

- The broad cleanup routine around `0x1406C6E4F–0x1406C6E79` loads the qword pointer stored at `object+0x93C8`, obtains the target allocation's `+0x8` pointer for the tree cleanup helper, and calls `0x1400A4A60` with RCX and RDX both set to the **address of the parent object's `+0x93C8` pointer field**. It then frees the allocation referenced by that field with size `0x60`.
- Correction established in §105: `object+0x93D8` is a separate field address in the parent object, 0x10 bytes after the `+0x93C8` pointer field. It is **not** 0x10 bytes inside the heap allocation referenced by `object+0x93C8`. The two fields must not be conflated. The `+0x93C8` cleanup therefore does not prove that the User Info map at `+0x93D8` is destroyed.
- In the same cleanup body, `object+0x93E0` is separately passed to `0x14002D080`. Keep this distinct from the `+0x93C8` allocation and from the byte write at `+0x93D8`.
- The other observed cleanup calls remain distinct: `+0x98E8` uses `0x1406C6790`; `+0x98F0` uses `0x140CFA6E0` before freeing 0x128 bytes; `+0x98F8` uses `0x140D29C60` before freeing 0x270 bytes; and `+0x94D0` is passed to `0x140071FE0`.
- The call at `0x1406C5B48` is inside a large initialization routine that also initializes many global/static containers and calls `0x1406C61A0` with RCX=R14. This is evidence of a broad initialization path, not sufficient evidence by itself to label it as login/account/session setup.
- The second direct caller at `0x14070F945` remains a separate runtime-capable method: it calls `0x1406C61A0`, checks `object+0x6638`, then conditionally proceeds through `0x1407DD4D0`. Its semantic ownership and dispatch route remain unresolved.
- No direct call to `0x1400A4A60` with an explicitly computed `object+0x93D8` was established in this pass. Do not upgrade the previous conclusion into “User Info map is cleared”; the newly observed `+0x93C8` cleanup may be relevant to its containing allocation, but the internal field mapping still needs proof.

**Updated conclusion (superseded by §105):** the allocation referenced by the independent `+0x93C8` pointer field is explicitly cleaned up. This does not establish cleanup of the separate User Info map field at `+0x93D8`. The one-byte write at `+0x93D8` is still not itself proof of a complete map reset. No production code/SQL/opcode/config changes; no build, DB runtime, or live Client test.

Next:
1. Resolve the allocation and internal member layout for `object+0x93C8`, including whether the parser's map header at `+0x93D8` is part of it.
2. Identify the type/table boundary and indirect callsite for `0x14070F930`; trace the runtime caller's object ownership.
3. Continue Event manager `+0x30` reset/delete and ACK ordering independently.
4. Decode User Info/Event trailing DWORDs and crosswalk exact R188607 resources to the current R188607 DB DDL/routines.
5. Apply the compatibility-first schema rule: retain verified working schema/contracts; alter only gaps demonstrated by Client R188607 evidence. Historical 2021 material remains reference-only, never an assumed target contract.


## §105 — Corrected distinction between the +0x93C8 allocation and User Info map field (2026-12-20)

Static disassembly recheck against the supplied R188607 Client executable (SHA-256 `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`) establishes that the two offsets are independent parent-object fields; §104's suggestion that +0x93D8 might be embedded inside the allocation referenced by +0x93C8 was incorrect and is superseded here.

- User Info ACK parser path at `0x1406D03DB–0x1406D03E2` computes `RCX = object + 0x93D8` and passes it to `0x140762040`. The helper at `0x140762040` loads `[RCX]` as the RB-tree root/header pointer, then reads its `+0x8` sentinel link and traverses nodes. This confirms that `object+0x93D8` is the address of the User Info map's root/header pointer field, not an interior offset into the separate allocation referenced by `object+0x93C8`.
- The Acquire ACK path at `0x1406D049B–0x1406D04B5` independently computes `object+0x93D8` and passes that same map field to the lookup/replacement path. This corroborates the User Info/Acquire shared map ownership already established in §101.
- The initializer at `0x1406C66B8` still performs only a byte write to `object+0x93D8` (zero in this caller). It does not show a qword root-pointer reset, sentinel reinitialization, or node destruction. A byte-level null/presence check also appears at `0x1407108B8`; it does not establish lifecycle cleanup.
- Separately, the cleanup routine at `0x1406C6E4F–0x1406C6E79` dereferences the pointer stored at `object+0x93C8`, passes the address of that pointer field and the allocation's internal tree pointer to `0x1400A4A60`, then frees the referenced 0x60-byte allocation. The cleanup helper walks/frees its own 0x60-byte nodes. This cleanup is about the allocation referenced by +0x93C8; it is not cleanup of the distinct User Info map pointer field at +0x93D8.
- Therefore the prior proposed +0x93C8-to-+0x93D8 embedded-member relationship is withdrawn. User Info map clear/reset remains unresolved; no evidence in this pass proves a qword reset or destructor for the map field.

**Corrected conclusion:** User Info and Acquire use the map pointer field at `object+0x93D8`; the separately cleaned allocation is referenced by `object+0x93C8`. Keep their lifecycles separate. Do not claim the User Info map is cleared by the +0x93C8 cleanup. No production code/SQL/opcode/config changes; no build, DB runtime, or live Client test.

Next:
1. Trace initialization and destruction of the actual map root pointer at +0x93D8, including indirect cleanup or containing-object destructor paths; require exact argument/member evidence.
2. Resolve the owner and indirect dispatch path for `0x14070F930`; the method body and its caller context remain insufficient to assign account/session semantics.
3. Continue Event manager +0x30 clear/delete and ACK ordering independently.
4. Decode User Info/Event trailing DWORD semantics and crosswalk exact R188607 resources to current schema/procedure contracts.
5. Apply compatibility-first schema policy: preserve verified working schema and behavior; extend or alter only proven R188607 incompatibilities. 2021 material remains reference-only.


## §106 — Object-identity qualification for the +0x93D8 field (2026-12-20)

A further disassembly cross-check requires narrowing §105. The numeric member offset alone does not prove that every function using `+0x93D8` receives the same C++ object type or the same object instance.

- In the User Info ACK parser path (`0x1406D03DB–0x1406D03E2`), the parser obtains a pointer in `RBX`, computes `RBX+0x93D8`, and passes that address to `0x140762040`. The helper dereferences `[RCX]` as an RB-tree header/root pointer, traverses nodes, and may insert a new node. In this call context, the field at `RBX+0x93D8` is therefore used as an RB-tree root/header pointer slot.
- The Acquire ACK path (`0x1406D049B–0x1406D0526`) computes the same offset from its own object pointer and uses it for lookup, removal, and insertion. This proves shared field usage within those two ACK paths; it does not, by offset alone, prove the complete lifetime relationship to other functions.
- Separately, function `0x140710800` uses `R14+0x93D8` as a **byte flag** at `0x1407108B8` (`cmp byte ptr [r14+0x93D8],0`). Function `0x1406C61A0` also performs a byte write at its own `RCX+0x93D8` at `0x1406C66B8`. These operations cannot be reconciled with the ACK helper's qword RB-tree use unless the relevant object identities/layouts and call relationships are proven. Do not assume they are the same member merely because the displacement matches.
- The cleanup routine at `0x1406C6E4F–0x1406C6E79` cleans the allocation referenced by its own `R14+0x93C8` field. It does not pass `R14+0x93D8` to the cleanup helper. This remains a separate fact and does not establish destruction of the ACK map.

**Correction to §105:** withdraw the broad statement that the User Info/Acquire map pointer at `object+0x93D8` has been proven to be the same field initialized/checked by `0x1406C61A0` and `0x140710800`. The ACK parser's RB-tree use is established in its own context; the byte-flag use is established in its own context; their object-type identity is unresolved. The previous claim that the map root lifecycle is definitively the lifecycle of the +0x93D8 field across all these methods is too strong.

**Current safe conclusion:** User Info and Acquire ACK handlers share a keyed RB-tree slot at offset +0x93D8 within their ACK-side object context. The initializer/byte-check and destructor contexts need RTTI/vtable/call-graph proof before being connected to that map. No map reset/destruction claim is made. No production C#/SQL/opcode/config changes; no build, DB runtime, or live Client test.

Next:
1. Identify and compare the concrete object types/constructors/vtables for ACK parser's `RBX`, initializer's `RCX`, byte-check function's `R14`, and cleanup function's `R14`.
2. Trace the actual destructor or clear path for the ACK-side RB-tree, if one exists; do not substitute the +0x93C8 cleanup.
3. Continue Event manager +0x30 clear/delete and ACK ordering independently.
4. Decode User Info/Event trailing DWORDs and map only verified Client fields to current DB contracts.
5. Preserve compatible schema/handlers; alter or extend only when R188607 evidence demonstrates a gap.


## §107 — Complete static cross-reference of displacement +0x93D8 (2026-12-20)

The full disassembly was searched for every instruction encoding that references displacement `+0x93D8` in the supplied executable. Four occurrences are present, comprising three code sites (the User Info and Acquire sites are separate instructions):

1. `0x1406C66B8`: `mov byte ptr [rsi+0x93D8], bpl` in the initializer/cleanup-related routine `0x1406C61A0`. This is a one-byte write in that routine's object context.
2. `0x1406D03DB`: `lea rcx,[rbx+0x93D8]` in the User Info ACK parser, immediately before the RB-tree insertion helper `0x140762040`.
3. `0x1406D049B`: `add rbx,0x93D8` in the Acquire ACK parser, then the address is passed to map lookup/replacement helpers.
4. `0x1407108B8`: `cmp byte ptr [r14+0x93D8],dil` in `0x140710800`, a byte-flag check.

The ACK paths therefore have two references to +0x93D8 used as an RB-tree field address; the other two sites use a byte at that displacement. This is a direct representation-width conflict (qword pointer slot versus byte flag) across separate code contexts. It is not valid to merge these into one lifecycle or declare the byte writer/checker to initialize the ACK map without proving the concrete object identity. The full-disassembly occurrence count also shows no additional direct +0x93D8 references beyond these sites in this image; this does not exclude indirect member access or different offsets through adjusted base pointers.

A further useful distinction inside `0x140710800`: after checking the byte flag on its incoming `R14` object, it calls `0x14003B050` and receives a separate pointer in `RBX`; only that returned object is then accessed at `RBX+0x93C8` as a tree header/root. The tree walk compares a string-like node payload and reads a node-associated qword, but field semantics remain unidentified. Thus the +0x93C8 tree used in this function is on the returned object, not the incoming object whose +0x93D8 byte flag was checked.

The cleanup routine `0x1406C6E4F–0x1406C6E79` operates on its own incoming `R14+0x93C8` pointer field and frees the referenced 0x60-byte allocation after invoking its cleanup helper. The matching displacement alone is insufficient to equate this with the tree at the separate object returned by `0x14003B050`; the object types and identities are not yet linked.

**Updated conclusion:** the ACK-side map at +0x93D8 remains proven only within the ACK parser's object context. The initializer and byte-checker treat +0x93D8 as a byte flag in their respective contexts. The +0x93C8 cleanup belongs to another pointer-field context and cannot be used to infer ACK-map destruction. This resolves the representation conflict by keeping the object contexts separate, not by assuming a shared C++ class layout.

Next:
1. Identify the return object and class/manager returned by `0x14003B050`, and trace construction/initialization of its +0x93C8 tree.
2. Identify the ACK parser's owning object via its acquisition path and RTTI/vtable; locate its actual +0x93D8 RB-tree constructor/destructor/clear operations.
3. Resolve whether `0x1406C61A0` and `0x140710800` share a byte-flag object type; do not equate it to the ACK parser object.
4. Continue Event manager +0x30 clear/delete and ACK ordering independently.
5. Decode User Info/Event record fields and map only verified R188607 semantics to current DB contracts; preserve schema already compatible with Client.

No production code/SQL/opcode/config changes; no build, DB runtime, or live Client test.


## §108 — TLS ownership and destructor of the separate +0x93C8 tree (2026-12-20)

The object identity chain for the tree used by `0x140710800` is now substantially resolved:

- `0x14003B050` is a TLS accessor. It reads the thread-local storage index from `[0x142A9C6D0]`, obtains the current thread's TLS vector via `gs:[0x58]`, and returns the pointer stored at TLS slot `0x2C` when already initialized.
- On first access, it allocates `0xADA0` bytes, invokes constructor `0x1406C4AC0` on that allocation, registers TLS destructor callback `0x141C4C420`, stores the constructed pointer in TLS slot `0x2C`, and returns it.
- Callback `0x141C4C420` loads the TLS object address `0x142A9C6E0` and tail-jumps to `0x1406C6800`. The latter contains the cleanup sequence at `0x1406C6E4F–0x1406C6E79`, which walks/cleans the tree header referenced by TLS-object `+0x93C8` and frees its 0x60-byte allocation. This establishes that the +0x93C8 cleanup belongs to the TLS object constructed by `0x1406C4AC0`, and is run through its registered TLS destructor callback.
- In `0x140710800`, the incoming `R14` object's `+0x93D8` is checked as a byte flag. The function then calls `0x14003B050`; the returned TLS object is held in `RBX`, and its `+0x93C8` tree is traversed. Therefore the tree is not on the incoming R14 object. The TLS ownership and destructor path are now linked.
- The ACK parser's `+0x93D8` RB-tree slot remains a separate context: no evidence ties its parser object to this TLS object, and no constructor/destructor for that ACK map has yet been found.

**Updated conclusion:** the +0x93C8 tree is a per-thread TLS-owned structure with a registered destructor path; it is not the ACK-side User Info/Acquire map. The byte flag at incoming-object +0x93D8 gates the operation that later consults the TLS tree. The ACK-side +0x93D8 map lifecycle remains unresolved independently.

Next:
1. Inspect constructor `0x1406C4AC0` and destructor `0x1406C6800` around the +0x93C8 member to identify tree construction semantics and the owning TLS class, without assigning user/account semantics absent evidence.
2. Identify the ACK parser's owning object and its actual +0x93D8 map construction/destruction; trace the parser's object acquisition chain and RTTI/vtable.
3. Trace Event manager +0x30 clear/delete and ACK ordering independently.
4. Decode User Info/Event record fields and map only verified R188607 semantics to current DB contracts. Preserve working schema; change only proven gaps.

No production code/SQL/opcode/config changes; no build, DB runtime, or live Client test.


## §109 — TLS +0x93C8 tree construction and node layout (2026-12-20)

The TLS constructor's initialization of its +0x93C8 member is now directly traced:

- TLS object base is the global allocation at `0x142A9C6E0`; member address `0x142AA5AA8` is exactly base + `0x93C8`.
- Constructor `0x1406C4AC0` passes `0x142AA5AA8` to helper `0x14008EE60` at `0x1406C56D3–0x1406C56DA`.
- `0x14008EE60` initializes the member's first two qwords to zero, allocates a 0x60-byte sentinel/header, initializes its three link qwords to self-references, writes the marker word `0x0101` at +0x18, and stores the allocated sentinel pointer in member[0]. This establishes an explicitly initialized empty tree/container-like structure at the TLS member.
- TLS destructor `0x1406C6800` walks the sentinel-rooted nodes. For each node it frees a non-null payload pointer at node+0x28 (size 0x10), then frees the 0x30-byte node; after traversal it resets sentinel links to self and size/count to zero, invokes `0x14002D080` on the sentinel header, and frees the 0x60-byte sentinel. This is a concrete per-thread cleanup path for this TLS container.
- Two additional callers of `0x14008EE60` exist (`0x1400A1931`, `0x1406C5A3B`, plus the constructor call already noted); their object fields are not yet identified. The helper is therefore a generic empty-tree/container initializer, not by itself a semantic label for the TLS tree.
- The destructor's node payload free and 0x30-byte node free are structural observations only. No user/account/session meaning for the stored keys or payloads is established by this routine alone.

**Updated conclusion:** the TLS object's +0x93C8 member is a dynamically allocated, sentinel-based tree initialized by `0x14008EE60` and explicitly destroyed by the registered TLS destructor path. It is distinct from the ACK parser's +0x93D8 keyed map. The semantic purpose of the TLS tree and the ACK map lifecycle remain separate unresolved questions.

Next:
1. Trace all callers of the TLS tree's lookup/insert helpers and the key/payload types to identify what this per-thread registry stores; avoid inferring session/account identity from TLS alone.
2. Trace ACK parser object acquisition, map constructor and destructor independently; identify RTTI/vtable owner of its +0x93D8 field.
3. Continue Event manager +0x30 clear/delete and ACK ordering independently.
4. Decode User Info/Event wire fields and verify R188607 database contracts before proposing any changes.

No production code/SQL/opcode/config changes; no build, DB runtime, or live Client test.


## §110 — Correction: TLS destructor does not prove cleanup of the +0x93C8 member (2026-12-20)

A direct re-check of the complete disassembly around constructor `0x1406C4AC0`, destructor `0x1406C6800`, and their exact member references narrows the §108–§109 conclusion. The earlier statement that destructor `0x1406C6800` walks and frees the tree initialized at TLS-object `+0x93C8` was not supported by the actual instructions and is withdrawn.

Verified facts:

- TLS accessor `0x14003B050` allocates `0xADA0` bytes at `0x142A9C6E0`, invokes constructor `0x1406C4AC0`, registers callback `0x141C4C420`, and stores the object in TLS slot `0x2C`.
- Constructor `0x1406C4AC0` initializes a container member at `0x142AA5AA8`, exactly TLS-object base + `0x93C8`, by calling generic initializer `0x14008EE60` at `0x1406C56DA`. The helper initializes a sentinel-based tree header.
- Callback `0x141C4C420` transfers to `0x1406C6800`. That destructor definitely destroys other members, including a tree rooted through TLS-object +`0x98A8` (node/payload cleanup and 0x60-byte sentinel free in `0x1406C6874–0x1406C6965`), plus numerous separately addressed members.
- The inspected body of `0x1406C6800` does not contain a corresponding access to TLS-object +`0x93C8`. Therefore its TLS callback registration does **not** establish that the +0x93C8 tree is destroyed by this destructor. The +0x93C8 member may be handled elsewhere, may have a distinct lifecycle, or may be left unhandled; current static evidence does not decide among these.
- Generic initializer `0x14008EE60` has additional callers at `0x1400A1931` and `0x1406C5A3B`; the latter initializes a separate global member at `0x142AA5FE0`, not the TLS +`0x93C8` member. These callsites must not be conflated.

**Corrected conclusion:** the TLS object contains a sentinel-based container at +`0x93C8`, initialized by `0x14008EE60`. The registered TLS destructor `0x1406C6800` is proven to clean other object members, including +`0x98A8`, but cleanup of +`0x93C8` remains unproven. §109's assertion that the +`0x93C8` tree was freed by this destructor is withdrawn. The ACK-side +`0x93D8` map remains a separate unresolved object context.

Next:
1. Search every access to TLS object +`0x93C8` through the object returned by `0x14003B050`, not merely displacement matches across unrelated objects; identify its lookup/insert/erase helpers and any destructor/clear caller.
2. Trace the two other generic initializer callsites and identify their actual member owners, keeping the global +`0x142AA5FE0` container separate.
3. Continue ACK map owner/lifecycle and Event manager clear/ordering independently.
4. Decode wire record semantics and R188607 DB contracts only after object and call paths are proven.

No production code/SQL/opcode/config changes; no build, DB runtime, or live Client test.


## §111 — Reconciliation of TLS +0x93C8 ownership, destructor, and first identified key (2026-12-20)

A fresh instruction-level reread of the complete function bodies corrects §110. The claim in §110 that destructor `0x1406C6800` does not access TLS-object +`0x93C8` is **incorrect and withdrawn**. The earlier §108–§109 cleanup conclusion was right; §110's attempted reversal came from stopping the destructor inspection before its later member cleanup block.

### Constructor and destructor are matched

- TLS accessor `0x14003B050` creates the object at `0x142A9C6E0`, calls constructor `0x1406C4AC0`, registers callback `0x141C4C420`, and stores the returned object in TLS slot `0x2C`.
- Constructor `0x1406C4AC0` sets RCX to `0x142AA5AA8` (object +`0x93C8`) at `0x1406C56D3`, then calls `0x14008EE60` at `0x1406C56DA`. This initializes the sentinel-based container.
- Callback `0x141C4C420` transfers to destructor `0x1406C6800` with the TLS object as RCX/R14.
- Destructor `0x1406C6800` explicitly reads the sentinel pointer from `[R14+0x93C8]` at `0x1406C6E4F`, passes the member address to `0x1400A4A60` at `0x1406C6E68` for tree/node cleanup, then passes the sentinel pointer to the allocator free routine with size `0x60` at `0x1406C6E79`. This **does** prove destruction of the +`0x93C8` tree by the TLS destructor.
- The destructor separately cleans +`0x98A8` earlier in the function. The +`0x98A8` and +`0x93C8` trees are two distinct members, both cleaned in this destructor. §110's claim that only +`0x98A8` is cleaned is withdrawn.

### First identified key and consumer

- Function `0x140710800` checks a byte flag at incoming object +`0x93D8` (`0x1407108B8`). If set, it calls TLS accessor `0x14003B050` at `0x1407108C5` and obtains the TLS object.
- It then searches the TLS object's +`0x93C8` tree at `0x140710949`. The search compares the node's string-like key at node+`0x20` using string comparison helper `0x141BD2FE8`.
- The search key is initialized from the R188607 executable's .rdata VA `0x141D4F428`; direct PE file extraction resolves the literal to `RelayAbuseCheckType` (NUL-terminated). This is the first concrete semantic label for a key stored in the TLS tree.
- If the matching path succeeds, the function proceeds through further relay/session-related checks and a per-record loop. This supports describing the path as a RelayAbuseCheckType lookup in a per-thread string-keyed registry. It does **not** yet establish the complete value schema, all writers, or user/account ownership. Do not infer those.
- The incoming object's +`0x93D8` byte flag is a gate for this lookup; it is not the TLS tree pointer. The TLS tree is on the object returned by `0x14003B050`.

**Corrected conclusion:** the TLS +`0x93C8` container is initialized by the TLS constructor and destroyed by the registered TLS destructor. At least one key is definitively `RelayAbuseCheckType`, accessed by a routine gated by a separate object's +`0x93D8` byte. This TLS registry is not the ACK parser's +`0x93D8` map. The exact map value representation and full writer set remain under investigation.

Next:
1. Trace every direct/indirect writer and reader of the TLS +`0x93C8` registry, beginning with `RelayAbuseCheckType`; identify value layout and whether other string keys exist.
2. Identify the incoming object type in `0x140710800` and what controls its +`0x93D8` byte flag; do not conflate it with TLS object.
3. Continue ACK parser object ownership and +`0x93D8` map lifecycle independently.
4. Continue Event manager +`0x30` clear/delete and ACK ordering independently.
5. Keep User Info, Event, Acquire notification, Emblem presentation, and Type155 ownership count distinct; verify R188607 DB contracts before changes.

No production code/SQL/opcode/config changes; no build, DB runtime, or live Client test.


## §112 — TLS RelayAbuse registry: two independently confirmed keys and shared lookup structure (2026-12-20)

The full executable disassembly and exact PE .rdata bytes reveal that the TLS registry at TLS-object +`0x93C8` is queried by at least two separate code paths with two distinct string keys. Both paths call TLS accessor `0x14003B050`, then perform an ordered-tree lookup using the same node layout and string comparator `0x141BD2FE8`.

### Key A: RelayAbuseCheckType

- Consumer function `0x140710800` checks the incoming object's byte flag at +`0x93D8` and, if enabled, obtains the TLS object through `0x14003B050`.
- It constructs a string from .rdata VA `0x141D4F428`; the exact NUL-terminated bytes at the corresponding PE file offset `0x1D4E828` are `RelayAbuseCheckType`.
- It searches the TLS object's +`0x93C8` tree. Each node's key is a string-like object at node+`0x20`; its length/capacity fields are read and compared using `0x141BD2FE8`.
- On a matching node, it reads the node's associated qword at node+`0x30` into RDI and then performs a second comparison against the literal at `0x141D4F1D0` (`not found ServerSettingKey : %s(default:%s)`) through helper `0x14002AEC0`; it subsequently calls an indirect function at `0x141C67320`. The precise value type and meaning of this second-stage comparison remain unresolved.

### Key B: RelayAbuseCheckCount

- A second consumer path in the `0x1407DBFxx–0x1407DCxxx` region independently obtains the same TLS object through `0x14003B050` and searches its +`0x93C8` tree.
- It constructs the key from .rdata VA `0x141D4CD70`; exact PE bytes at file offset `0x1D4C170` are `RelayAbuseCheckCount`.
- This lookup uses the same node+`0x20` string-like key, node+`0x30` associated qword, and comparator `0x141BD2FE8`.
- The same function region also performs a separate lookup for `RelayAbuseCheckType` (same literal VA `0x141D4F428`), showing that both named keys are consumed within the same broader code path, not merely found as unrelated strings.
- No writer for either key has yet been proven. The existence of two lookup keys does not establish that the registry contains only these two keys.

### Registry structure and lifecycle reconciliation

- TLS accessor `0x14003B050` allocates the `0xADA0`-byte per-thread object, invokes constructor `0x1406C4AC0`, registers callback `0x141C4C420`, and returns the TLS object.
- Constructor initializes member +`0x93C8` through generic sentinel-tree initializer `0x14008EE60`.
- Registered destructor `0x1406C6800` reads the sentinel from `[R14+0x93C8]` at `0x1406C6E4F`, calls `0x1400A4A60` with the member address at `0x1406C6E68`, then frees the 0x60-byte sentinel at `0x1406C6E79`. The destructor also cleans a separate +`0x98A8` tree. Both are distinct TLS members.
- The TLS registry is distinct from the ACK parser's +`0x93D8` RB-tree slot. The incoming-object +`0x93D8` byte flag in `0x140710800` is also a separate object context.

**Current defensible interpretation:** the TLS object owns a per-thread ordered registry keyed by strings. At least two keys, `RelayAbuseCheckType` and `RelayAbuseCheckCount`, are queried by Client code. Nodes contain a string-like key at +`0x20` and an associated qword at +`0x30`; value semantics and insertion/update producers remain unproven. The key names strongly indicate relay-abuse checking/counting configuration, but the report does not assign exact policy or server behavior without writer/value evidence.

Next investigation batch:
1. Trace construction and mutation of TLS registry nodes: locate callsites passing TLS-object +`0x93C8` to generic RB-tree insertion/erase helpers, and recover the associated qword's type and ownership.
2. Follow the two key consumers through their indirect calls and downstream data paths to establish how the values affect relay-abuse checks and counters.
3. Identify the object type owning the +`0x93D8` enable byte and trace who sets it; keep it distinct from the TLS registry.
4. In parallel, continue the independent ACK-side map lifecycle and Event manager +`0x30` clear/delete/ACK ordering. No conclusions should be transferred between these systems by offset similarity.
5. Only after these Client contracts are established, compare with current R188607 Server source/DB and identify proven gaps. Do not use 2021 schema as specification.

No production code/SQL/opcode/config changes; no build, DB runtime, or live Client test.


## §113 — Correction to TLS registry node layout: +0x30 is string length, not value (2026-12-20)

A closer field-offset audit of the lookup loops in §112 identifies an important structural misinterpretation. The §112 description of node+`0x30` as an “associated qword” is withdrawn. Both lookup implementations treat node+`0x20` as a 0x20-byte string object, and node+`0x30` is the string's size/length member, not a separate value pointer.

Evidence in `0x140710800`:
- `lea rcx,[rbx+0x20]` selects the string object.
- `cmp qword ptr [rcx+0x18],0xF` tests its capacity to decide inline versus heap-backed storage.
- If capacity is greater than 15, `mov rcx,[rcx]` loads the heap string pointer.
- `mov rdi,[rbx+0x30]` reads the string length (string object offset +0x10).
- That pointer/length pair is passed to comparator `0x141BD2FE8`.

The `0x1407DBFxx–0x1407DCxxx` lookup uses the same layout: it takes node+`0x20` as the string object, reads node+`0x30` as length, checks capacity at node+`0x38`, and compares against the requested key. This is standard small-string-optimized string handling, not evidence of an associated qword value at +0x30.

**Corrected interpretation:** the proven node payload begins with a string key object at node+`0x20`; its length is node+`0x30` and capacity is node+`0x38`. The location and type of any mapped value, if the tree stores key/value pairs, remain unknown and must be recovered from the insertion/update code. §112's statement that an associated qword is stored at node+`0x30` is withdrawn. The two named keys and their lookup consumers remain valid findings.

Next:
1. Recover full node allocation size and field layout from insertion helper(s), including any mapped value beyond the string key.
2. Trace actual insertion/update callsites using TLS object +`0x93C8` and prove who creates the two keys.
3. Follow consumer branches and indirect calls only after key/value boundaries are established.
4. Continue ACK map and Event manager lifecycle independently.

No production code/SQL/opcode/config changes; no build, DB runtime, or live Client test.


## §114 — RelayAbuseCheckCount consumer semantics: configured value scales a time window (2026-12-20)

A deeper trace of the second RelayAbuse consumer establishes one concrete use of the value returned for `RelayAbuseCheckCount`. This narrows the meaning of the setting without claiming that its name describes a literal event counter.

### Confirmed consumer path

- Function `0x1407DC570` is called from `0x140710D1E`. It obtains the TLS object through `0x14003B050`, searches the TLS-object +`0x93C8` registry for `RelayAbuseCheckCount`, and then resolves the associated setting through the indirect getter at `0x141C67320` (call at `0x1407DC701`). The getter's EAX result is retained as a signed integer in EDI.
- Later in the same function, it reads a prior DWORD timestamp/value from the object supplied by its caller at `[object+0x34]` (loaded at `0x1407DC7CE`), calls the clock provider at `0x141C671F8` (`0x1407DC7D5`), and computes current clock value minus that stored value.
- It multiplies the setting result by `0x2710` (10,000 decimal) at `0x1407DC7DD`, compares the elapsed value against that product at `0x1407DC7E3`, and returns the unsigned-less-than result at `0x1407DC7E5`.

**Defensible semantic statement:** in this consumer, the integer returned for `RelayAbuseCheckCount` is a multiplier for a 10,000-unit elapsed-time threshold. The function returns true when the measured elapsed value is below `setting × 10,000`. This is evidence of a time-window / interval parameter in this code path, not proof of a literal count threshold. The clock unit, configuration source, valid range, default, and relationship to the other RelayAbuse checks remain unverified.

### Additional key-use boundary

- The other direct `RelayAbuseCheckCount` literal references at `0x1406BE97E` and `0x1407DC21A` also occur in lookup/setting-resolution code. The first path stores the resolved signed integer into an owning object at +`0x110`; its caller `0x1406C0700` iterates per-entry records and invokes the initializer for those records. This is a separate consumer of the same setting, not a proven writer to the TLS registry.
- The examined direct references to `RelayAbuseCheckType` and `RelayAbuseCheckCount` are consumers. No code that inserts either key into TLS-object +`0x93C8` has yet been identified. Do not claim the tree's writer set or mapped-value layout from these readers.
- The TLS tree's +`0x93C8` destructor path remains proven; the incoming-object +`0x93D8` byte gate in `0x140710800` remains a distinct object field. Neither is evidence about the ACK-side +`0x93D8` map.

Next:
1. Identify the generic tree insertion helper and callers using the TLS object's actual +`0x93C8` member address; distinguish unrelated objects that happen to use the same displacement.
2. Trace the setting getter at `0x141C67320` and its initialization/source to determine whether it parses a string, returns a typed setting, or resolves a server-setting entry.
3. Continue the RelayAbuseCheckType downstream path and identify the owner/setter of the incoming object's +`0x93D8` gate.
4. Keep ACK-side map ownership and Event manager clear/ACK ordering as independent investigations.

No production code/SQL/opcode/config changes; no build, DB runtime, or live Client test.


## §115 — RelayAbuseCheckType is consumed as a boolean gate; Count is a separate interval value (2026-12-20)

The full body of consumer function `0x1407DBEC0` confirms that the two TLS registry keys have different typed uses within one RelayAbuse-related routine. This resolves the earlier ambiguity about whether both values were numeric counters.

### Type setting

- The routine obtains the TLS object via `0x14003B050` and looks up `RelayAbuseCheckType` in its +`0x93C8` tree.
- It resolves the setting through the indirect getter at `0x141C67320` (call at `0x1407DC0F9`). Immediately afterward it executes `and ebx, 1` at `0x1407DC101` and branches on the resulting bit at `0x1407DC1B7`.
- Thus this consumer uses the low bit of the resolved value as an enable/disable boolean gate. The source representation and accepted textual values are not yet established; do not assert it is stored as a native bool.

### Count setting

- In the same routine, a separate lookup obtains `RelayAbuseCheckCount` and resolves it through the same getter (call at `0x1407DC359`). The result is sign-extended from EAX into RBX at `0x1407DC35F`.
- A later path resolves the same setting into EDI and computes `elapsed = currentClock - callerObject[+0x34]`; it compares elapsed against `setting × 10,000` and returns whether elapsed is below that threshold (`0x1407DC7CE–0x1407DC7E5`).
- Therefore the key named Count is an integer setting used as a time-window multiplier in this consumer. It is not evidence of a count of abuse events. Its other uses may include additional policy or bookkeeping; those remain to be traced.

### Scope and limitations

- Both settings are read from the same per-thread TLS registry, but their consumers do not establish how values are inserted or updated there.
- The setting getter at `0x141C67320` remains an indirect target whose implementation and backing configuration source have not been resolved.
- The incoming-object +`0x93D8` byte checked by `0x140710800` remains separate from the TLS registry member +`0x93C8` and from the unrelated ACK-side map offset.

**Updated interpretation:** `RelayAbuseCheckType` is used as a low-bit boolean enable gate; `RelayAbuseCheckCount` is read as a signed integer and, in at least one path, scales a 10,000-unit elapsed-time threshold. This is the first verified typed distinction between the two settings, not a complete specification of the Relay Abuse system.

Next:
1. Identify the actual TLS registry insertion/update path and the value representation stored beside each SSO key.
2. Resolve the indirect setting getter and its source/config initialization.
3. Trace the caller-owned timestamp field +`0x34` and the RelayAbuseCheckType gate owner/setter.
4. Continue ACK-side map and Event manager lifecycle independently.

No production code/SQL/opcode/config changes; no build, DB runtime, or live Client test.


## §116 — TLS RelayAbuse registry node stores two SSO strings (2026-12-20)

A renewed pass over the R188607 executable identifies the actual value field used by the RelayAbuse consumers and independently confirms the complete node allocation shape.

### Confirmed node layout

- The consumer at `0x140710800` searches the TLS object's +`0x93C8` tree for `RelayAbuseCheckType`. After a key match, it addresses node+`0x40` and passes that string object to the indirect setting getter at `0x141C67320` (`0x140710A42–0x140710A4C`). The node's key remains the SSO string object at node+`0x20`.
- The combined consumer `0x1407DBEC0` repeats the same pattern for both `RelayAbuseCheckType` and `RelayAbuseCheckCount`: key comparison uses node+`0x20`; after a match, it uses node+`0x40` as the setting-key string passed to the same getter (`0x1407DC0B2–0x1407DC0F9` and `0x1407DC312–0x1407DC359`).
- The recursive tree cleanup helper `0x1400A4A60` independently confirms the allocation shape: for each non-sentinel node it invokes the string destructor `0x140029DD0` on node+`0x40` and node+`0x20`, then frees exactly `0x60` bytes (`0x1400A4AA5–0x1400A4ABF`).
- Therefore this tree node is a 0x60-byte allocation containing two 0x20-byte SSO string objects: key at +`0x20`, mapped setting-key string at +`0x40`. The earlier uncertainty about the mapped value being an opaque qword is resolved: for these consumers, the mapped value is a string object, not an integer/bool stored directly in the node.

### Semantic boundary

- `RelayAbuseCheckType` and `RelayAbuseCheckCount` are registry keys whose mapped strings are subsequently resolved by the indirect ServerSetting getter. The resolved return values are still consumed differently: Type through its low bit; Count as a signed integer/time-window multiplier in the already documented path.
- This does not establish the accepted textual format of the mapped setting strings, the getter implementation, the source file/config loader, or the code that inserts/updates registry nodes.
- The generic lookup helper `0x1400677E0` is a lower-bound tree lookup and does not itself prove insertion. The actual TLS +`0x93C8` writer and any update/erase path remain open.

Next:
1. Trace the two-string node insertion/initialization helper and locate callsites that populate the TLS object's +`0x93C8` tree.
2. Resolve indirect getter `0x141C67320` and its ServerSetting source/config path.
3. Identify the incoming-object +`0x93D8` byte-gate owner/setter.
4. Continue ACK-side map lifecycle and Event manager clear/ACK ordering independently.

No production code/SQL/opcode/config changes; no build, DB runtime, or live Client test.

## 117. Type155 Emblem enumerator routes Type-4 records directly; +0x138 remains a separate auxiliary predicate (2026-12-21)

A fresh direct disassembly of the uploaded R188607 Client (trgame_unpacked(1).exe, SHA-256 9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4) corrects the earlier outer-gate interpretation in §§38–40 and §55.

### 117.1 The Type-3 link check is conditional, not a universal Emblem gate

In the Type155 Emblem enumerator around 0x14104B1FA–0x14104B210:

- It reads the resolved ItemDescEx record pointer from the tree payload at +0x28.
- It compares that record's type DWORD at +0x20 to 3.
- Only when the type equals 3 does it replace the pointer with the linked descriptor at +0xB0; if that link is null, this candidate is skipped.
- When the type is not 3, execution jumps directly to the recursive predicate with the original resolved record pointer.

Consequently, the 44 Type-102 Emblems whose resolved virtual descriptor is Type 4 are **not excluded by the Type-3 link check**. They are passed to the recursive predicate as Type-4 records. For the previously supplied Type-102 aggregate, the routing population is therefore 261 Type-3 candidates (subject to the non-null +0xB0 requirement) and 44 Type-4 candidates (subject to the recursive Type-4 child predicate), after the 305 exact ItemDescEx matches. The 305 count is not the number of Emblems that finally pass ownership.

### 117.2 Type-4 recursion and the ItemDescEx parser are a real Client path

Recursive predicate 0x140CB7B10 branches first on descriptor type:

- Type 4 iterates the pointer vector [+0xD0,+0xD8).
- Each child is recursively evaluated.
- A successful child only makes the Type-4 parent succeed when that child's base ItemDesc byte +0x56 is zero.
- This Type-4 branch returns its own result; it does not fall through into the non-Type-4 auxiliary/inventory logic.

The ItemDescEx parser around 0x140CC0CEA–0x140CC0EB6 has a distinct Type-4 branch. It resolves a base ItemDesc record from the ItemDesc tree, checks the resolved record's child/count field at +0x4C, handles the nested +0x138 case when that field is absent, and appends/copies descriptor-vector data into the current record's +0xD0 and +0xE8 members. This supports the conclusion that the Type-4 recursive vector is constructed during the Client ItemDescEx load path. It does **not** yet provide a safe mapping from every source column/DB row to every final child pointer, nor does it prove that Server m_packageItemNums is equivalent.

The child exclusion flag remains the separate base-resource field established in §44: positional column index 20 of script/ClientItemInfo/tblAvatarItemDesc.txt is compared to the literal TRUE and stored at descriptor byte +0x56. Its human-readable column name remains unresolved.

### 117.3 The non-Type-4 +0x138 auxiliary path is separate from PC Room/KeepItemList

For non-Type-4 descriptors, the recursive predicate examines descriptor pointer +0x138 before its ordinary ownership path. The nested record's DWORD at +0x04 is compared to 0x438:

- The 0x438 branch resolves the descriptor key from the current descriptor's +0x1C through the Client ItemDesc manager and uses a per-thread auxiliary registry obtained from 0x14128B8D0.
- The alternate branch also consults that registry family but follows a different member/lookup path.
- The initializer for 0x14128B8D0 creates several separate tree roots under the per-thread object. Their semantic names, population sources, and relationship to Emblem acquisition are not established here.

This is not the Type-4 child vector and is not either ItemNum fallback tree +0xE78 (PC Room) or +0xE88 (KeepItemList). Do not count a hit in the auxiliary registry as Avatar inventory ownership, and do not merge these structures into the two fallback sets.

### 117.4 Server implementation boundary

The Server still lacks a proven equivalent of the Client's complete Type-4 descriptor graph and the non-Type-4 +0x138 auxiliary registry. The currently available Type-4 m_packageItemNums population (one m_iSupplyItemDescNum value) is not evidence of parity with the Client vector at +0xD0. The Type155 recomputation must remain blocked until the relevant Type-4 row/child mapping and any applicable auxiliary branch are established against the active R188607 data.

No production C# or SQL was changed in this analysis increment. This section records direct static Client disassembly only; it is not a DB runtime, Server build, packet, or live-Client test.

## 118. Non-Type-4 ownership traversal checks linked and local candidate vectors (2026-12-21)

The full re-read of recursive predicate 0x140CB7B10 shows additional candidate traversal after the Type-4 and +0x138 branches. The previous §54 describes the ownership leaf and fallback order but does not spell out both descriptor-vector layers.

### 118.1 Linked descriptor's vector is evaluated first

For a non-Type-4 descriptor, after the +0x138 auxiliary attempt has not returned success:

- The predicate reads the linked descriptor pointer at current descriptor +0xB0.
- If present, it traverses that linked descriptor's vector [+0xB8,+0xC0) (loop beginning 0x140CB7D72).
- Each non-null candidate is checked through one of the inventory/auxiliary leaf paths. The choice is gated by candidate DWORD +0x4C and candidate word +0x02 == 0x00C8; the code does not treat every candidate as an unconditional raw ItemNum.
- If the linked descriptor's vector does not produce success, the linked descriptor itself is checked through a corresponding gated leaf path (0x140CB7E47–0x140CB7ECE).

The code returns immediately when a candidate leaf returns true. This is an OR-style search over the traversed alternatives, not a requirement that every descriptor in the vector be owned.

### 118.2 The current descriptor's own vector is then evaluated

If the linked-descriptor route does not return true, the predicate traverses the current descriptor's own vector [+0xB8,+0xC0) (loop beginning 0x140CB7EF8). Each non-null candidate is likewise routed according to +0x4C and the word at +0x02, then checked using the character-aware inventory/cache path or its separate auxiliary lookup. A successful leaf returns true; exhaustion returns false.

### 118.3 Leaf helpers preserve character and descriptor metadata

The disassembly confirms that the common inventory helpers are not account-wide item-count queries:

- 0x1412889F0 resolves a candidate key in the Client ItemDesc tree, follows a Type-3 +0xB0 link when applicable, and forwards the resolved descriptor's character selector (word +0x00) and ItemNum (+0x1C) to 0x141288820.
- 0x141288B00 also resolves the descriptor key and Type-3 link, then queries the character-indexed Avatar Item cache via 0x141287860. It tests descriptor gates including +0x4C / word +0x02 and the cached ItemInfo count at +0x1A. When the normal cache lookup misses, its fallback remains the +0xE70 gate followed by +0xE78 and +0xE88 membership checks already recorded in §54.
- The path using 0x14128B280 is a distinct auxiliary map lookup. Its data owner/population source is not yet established; it must not be treated as an Avatar Item cache hit.

### 118.4 Server parity implications

The Server's reusable CharacterAvatarItemRepository supplies the normal per-character inventory rows, but it does not provide the Client descriptor graph, the +0xB8 candidate vectors, or the +0x138 / 0x14128B280 auxiliary registries. ItemHolder's one-value Type-4 m_packageItemNums representation remains insufficient. A Type155 implementation must preserve:
1. Type-4 child recursion and +0x56 exclusion.
2. Non-Type-4 linked-descriptor traversal.
3. Both linked and current descriptor candidate vectors.
4. The descriptor's character selector and item-count gates.
5. Separate auxiliary lookups and the two explicit membership fallbacks.

No claim is made here that all candidate vectors represent a particular business concept (for example, crafting ingredients or package contents); only their memory layout and control flow are established. No production C# or SQL was changed, and no DB/runtime or live-Client test was performed.

## 119. Type-4 child-vector construction uses a separate Base ItemDesc +0x4C gate (2026-12-21)

A fresh direct disassembly pass over the same uploaded R188607 executable separates two independent Base ItemDesc fields used by the Type-4 recursive path. This is important because the existing +0x56 child exclusion is not the gate that creates the child vector.

### 119.1 The +0x4C field is populated from Base ItemDesc token index 16

The Base ItemDesc parser slice at 0x140CC213E–0x140CC2171:
- Selects the positional token with parser index 0x10 (16 decimal) when present.
- Converts that token through the Client scalar converter at 0x141C67320.
- Stores the DWORD into the Base ItemDesc record at +0x4C.

The neighboring parser assignments confirm the record layout is not an arbitrary inferred offset: token index 0x11 is stored at +0x50; index 0x12 is compared with the literal TRUE and stored at +0x54; index 0x13 is compared with TRUE and stored at +0x55; index 0x14 is compared with TRUE and stored at +0x56. The human-readable field name for index 16 is still not established from the bounded resource view and is intentionally left unnamed.

### 119.2 Type-4 branch tests the resolved descriptor's +0x4C before constructing +0xD0

In the ItemDescEx/descriptor-link parser at 0x140CC0CEA–0x140CC0EA0:
- The parser resolves the current/related Base ItemDesc records through the manager's ordered descriptor tree.
- It branches on the current parent descriptor type at parent +0x20. When that type is 4, it inspects the separately resolved descriptor pointer's DWORD at +0x4C.
- Only when that DWORD is greater than zero does the parser copy the parsed record sequence held in stack vector [rsp+0xB0, rsp+0xB8) into the Type-4 parent's child vector at +0xD0 (and only when that destination vector is currently empty).
- The same branch has a distinct +0x138 auxiliary-data path when the resolved descriptor +0x4C value is zero; if that auxiliary record exists, type 1 is handled by its string/scalar path, while non-type-1 records produce the diagnostic CClientItemList::_loadItemDescEx itemType != 1 ItemNum=[%d].

This establishes a separate child-vector build gate and shows that Type-4 graph construction is not simply 'all rows with type 4 use the single supply ItemNum'. It does not yet identify the human-readable name of Base ItemDesc token index 16 or the exact source-column semantics of every element in [rsp+0xB0, rsp+0xB8). The vector is a parser-owned sequence of 12-byte entries; its input/record semantics must not be invented from the memory layout alone.

### 119.3 Keep the two Type-4 predicates separate

| Client field | Resource origin | Observed use |
|---|---|---|
| Base descriptor +0x4C | Base ItemDesc parser token index 16 | Build gate: when positive, the parsed child-record sequence can populate the parent Type-4 +0xD0 vector |
| Base descriptor +0x56 | Base ItemDesc parser token index 20, exact string comparison to TRUE | Recursive child eligibility: a successful child is accepted only when this byte is zero |

Therefore +0x4C and +0x56 are independent inputs: +0x4C controls whether the child list is assembled; +0x56 controls whether a recursively successful child is eligible to make its Type-4 parent succeed. Do not collapse them into one boolean, reuse the +0x56 TRUE flag as a child-count gate, or mistake ItemDescEx's six SQL/resource columns for Base ItemDesc positional fields.

### 119.4 Server implementation boundary

The current Server ItemHolder still exposes only one m_iSupplyItemDescNum in m_packageItemNums for Type 4. It does not currently expose the Client Base ItemDesc token-16 value, the parser-owned Type-4 child-record sequence, or the resulting pointer vector at +0xD0. A production Type155 evaluator must not infer those structures from m_packageItemNums. The normal Avatar-inventory leaf remains reusable through CharacterAvatarItemRepository, but Type-4 parity is still blocked on mapping the parsed child sequence and its referenced Base ItemDesc rows to verified R188607 Server data.

Evidence: uploaded Client SHA-256 9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4; Base ItemDesc parser 0x140CC213E–0x140CC2171 and 0x140CC22B5–0x140CC23BF; descriptor parser 0x140CC0CEA–0x140CC0EA0; recursive Type-4 evaluator 0x140CB7B50–0x140CB7B76. Static disassembly only. No production C#/SQL, build, DB runtime, packet capture, or live Client behavior was changed/tested.

## 120. Exact Type-3 Avatar-cache leaf: character scope, +0x4C/+0x02 gates, and count (2026-12-21)

A fresh re-disassembly of the Type155 recursive predicate's common Avatar leaf and its caller closes a detail that §54 left at a broader level. This section records control flow only; the meanings of the descriptor gates remain unnamed.

### 120.1 Descriptor resolution and character-specific cache selection

At 0x141288B00:
- The function resolves the supplied ItemNum in the Client base ItemDesc tree.
- If the resolved descriptor type DWORD at +0x20 is 3, it follows the linked descriptor pointer at +0xB0 and fails when that pointer is null.
- It then selects a per-character Avatar cache slot from the caller-supplied character/position context. It requires the selected slot's cache pointer at slot +0x28 to be non-null before calling 0x141287860 to locate the requested ItemNum.
- A cache hit returns an ItemInfo pointer; the ordinary predicate then applies the descriptor gates below.

This is not an account-wide aggregate. Character and position context are part of selecting the cache partition; the linked descriptor ItemNum is the lookup key.

### 120.2 Exact result logic after a cache hit

After 0x141287860 returns an ItemInfo pointer, the leaf examines the resolved linked/base descriptor:

| Descriptor condition | Client action after ItemInfo cache hit |
|---|---|
| DWORD +0x4C > 0 | Require ItemInfo DWORD +0x1A > 0 |
| DWORD +0x4C == 0 and WORD +0x02 == 0x00C8 | Require ItemInfo DWORD +0x1A > 0 |
| DWORD +0x4C == 0 and WORD +0x02 != 0x00C8 | Return success on the cache hit without the +0x1A positive-count check |

The ItemInfo quantity is read at +0x1A. The Client tests it as a signed DWORD (`cmp ... ,0` followed by `setg`), so the two positive-count branches require strictly greater than zero, not merely a present row. The descriptor fields at +0x4C and word +0x02 are proven gates; their business meanings remain unnamed.

### 120.3 Fallback occurs only after the ordinary cache lookup misses

When the character-specific Avatar cache slot is absent or 0x141287860 returns no ItemInfo, the leaf checks the manager byte at +0xE70. If this byte is set, it returns false without consulting the two fallback sets. If clear, it checks ItemNum membership in +0xE78 first and then +0xE88; either hit returns true.

This confirms the fallback order and the OR relation: they are not additional requirements after an Avatar hit, and they are not both required. Their producer/schema remains separate and unresolved as recorded in §54.

### 120.4 Server repository mapping and safe parity boundary

The existing Server `CharacterAvatarItemRepository` maps `usp_getCharacterAvatarItem.count` to `NetItemInfo.m_count`, and `GET_AVATAR_ITEMS_ACK` serializes that as the Client cache quantity field. This is the correct existing data-access source for building the normal per-character Avatar-cache mirror. The evaluator must still preserve the Client's character/position partition and the descriptor gates above; an account-wide `COUNT(DISTINCT ItemNum)` is not equivalent.

Do not invent expiry filtering from this leaf: the inspected successful-cache branch shown here reads the ItemInfo count at +0x1A and applies the descriptor gates, but does not test a timestamp/expiry field in this function. Do not invent semantics for +0x4C or +0x02; preserve them as explicit descriptor fields until their resource meanings are independently mapped.

Evidence: uploaded R188607 Client SHA-256 9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4; leaf 0x141288B00–0x141288C4D, cache lookup helper call 0x141287860, fallback calls 0x141288A80 and 0x141288AC0; current branch `CharacterAvatarItemRepository.cs`, `ItemHandle.cs`, and `GET_AVATAR_ITEMS_ACK.cs`. Static source/disassembly review only; no DB execution, C# build, or live Client test was performed.


## 119. `_loadItemDescEx` constructs Type-3 link and Type-4 child edges from fdVirtualItemDescNum

Direct caller tracing now names the exact resource consumed by the descriptor-relation parser.

- The large item-manager initializer at `0x141906630–0x1419098B2` constructs the resource path `script\\ClientItemInfo\\tblAvatarItemDescEx.txt` at `0x141908387` (string at `0x141D87220`) and passes its parsed string object as the fifth argument to `0x140CE5200`.
- `0x140CE5200` calls `0x140CC02E0` with that fifth argument. The parser's error string at `0x141E81318` names `CClientItemList::_loadItemDescEx`, confirming that `0x140CC02E0` processes `tblAvatarItemDescEx.txt`.
- For each parsed row, the parser resolves the first numeric key to the current base ItemDesc record (`rsi`) and the second numeric key to a referenced ItemDesc record (`rbx`). It branches on the current record's type DWORD at `+0x20`.

### Resource-field mapping

The six resource columns in the R188607 schema are `fdNum`, `fdVirtualItemDescNum`, `fdSupplyItemDescNum`, `fdHasExpireTime`, `fdExpireMinute`, and `fdCount`.

- The first token (`fdNum`) selects the current descriptor record.
- The second token (`fdVirtualItemDescNum`) selects the referenced descriptor pointer. For current Type 4 records, the parser appends this target pointer to the current record's vector `+0xD0`, and appends the current parent pointer to the target's reverse-reference vector `+0xE8` (`0x140CC0E8F–0x140CC0EB6`). For non-Type-4 records, it fills current `+0xB0` if empty and appends the current record to the target's reverse vector `+0xB8` (`0x140CC0EF7–0x140CC0F39`); it also copies the target's character/position/kind words into the current record.
- The third token (`fdSupplyItemDescNum`) is parsed separately and stored as the scalar descriptor field at `+0x90` under the parser's type/count gates. It is not the pointer appended to the Type-4 `+0xD0` vector.
- The fourth token is compared with the literal `TRUE` and stored as the boolean at `+0x8A` (`0x140CC0F8D–0x140CC0FC2`).

### Consequence for the Server model

`ItemHolder.LoadItemInfo()` currently assigns `m_iSupplyItemDescNum` from the stored-procedure column `supplyItemDescNum` and, for Type 4, adds that value to `m_packageItemNums`. This is the third `fdSupplyItemDescNum` field. It does **not** reproduce the Client's Type-4 child edge, which is built from the second field `fdVirtualItemDescNum` and stored as a descriptor pointer in `+0xD0`.

For Emblem 155, the resource row `41013,76183,76177,false,0,100` therefore represents: ItemDescEx key `41013`; virtual descriptor link `76183`; supply descriptor scalar `76177`; HasExpireTime `false`; expire minute `0`; count `100`. The Type155 recursive graph must use `76183` for the virtual relation, not substitute `76177` just because the Server has `m_packageItemNums`.

This closes the source-field identity for the two relation families. It does not yet prove the live Type155 candidate's final inventory result: the resolved target's `fdType`, child +0x56 flag, deeper descriptor edges, per-character inventory count consumption, auxiliary paths, and fallback membership still need to be implemented and tested.

Evidence: uploaded Client SHA-256 `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`; direct disassembly `0x141908387`, `0x140CE5200`, `0x140CC02E0`, `0x140CC0CEA–0x140CC0FC2`; resource schema snapshot for `tblAvatarItemDescEx`; Server `AgentServer.Holders/ItemHolder.cs` lines 58–93.

## 121. Two +0x138 branches consume distinct Farm and FarmCraft maps (2026-12-21)

A fresh full disassembly pass corrected the object boundary in §66. The Type155 predicate's +0x138 path does **not** use one interchangeable auxiliary map. It branches on the nested DWORD at +0x04 and reads two different trees in the same auxiliary-manager object, while the 0x438 branch also uses a separate Base ItemDesc manager for its descriptor lookup.

### 121.1 Exact object identities

| Object | Accessor / address | Relevant member | Purpose in Type155 |
|---|---|---|---|
| Auxiliary Farm/FarmCraft state | 0x14128B8D0 returns object rooted at 0x142B43F60 | +0x00 tree, +0x10 ready byte, +0x30 tree, +0x40 snapshot | Owns the two state maps used by the +0x138 branches |
| Base ItemDesc manager | 0x140031CD0 returns object rooted at 0x14298A2E0 | +0x20 tree at 0x14298A300 | Resolves the current descriptor ItemNum and its Type-3 +0xB0 link for the 0x438 branch |

The distinction is material: the 0x438 branch does **not** look up the current ItemNum in the auxiliary object's +0x00 tree. It resolves that ItemNum through the separate Base ItemDesc manager's +0x20 tree, then queries auxiliary manager +0x30 by a byte from the resolved descriptor.

### 121.2 Non-0x438 branch: auxiliary +0x00 is the Farm GetFarmItemList map

When descriptor +0x138 is non-null and its nested DWORD +0x04 is not 0x438, the recursive predicate:
1. Calls 0x14128B8D0 to obtain the auxiliary object.
2. Requires the auxiliary object's byte +0x10 to be set; otherwise this branch returns false.
3. Traverses the RB tree rooted at auxiliary object +0x00.
4. Compares each node's DWORD at node +0x30 with the current Base ItemDesc ItemNum at descriptor +0x1C. A match returns true; no match returns false for this auxiliary attempt.

The exact Client producer lifecycle is present in the same binary:
- 0x1415E3B50 is labelled by its diagnostic string as onRecvFarmGetFarmItemListBegin. It calls 0x14128B8D0, clears the tree rooted at auxiliary +0x00 through 0x1407D8540, and sets auxiliary byte +0x10 to zero.
- 0x1415E3B80 is labelled onRecvFarmGetFarmItemListOK. It calls 0x14128B8D0 and 0x14128C830 with r8b=0; 0x14128C830 consumes 32-byte source records and inserts/updates the auxiliary +0x00 tree. The callback then continues its Farm-list processing path.
- 0x1415E3BC0 is labelled onRecvFarmGetFarmItemListAll. It compares the supplied source/root pointer with auxiliary object +0x08 and sets auxiliary byte +0x10 to one on a match.

The producer record is 32 bytes. In 0x14128C830, source QWORD +0x00 is used as the RB-tree key and the full 32-byte record is copied into the node payload beginning at node +0x28. The Type155 predicate checks the DWORD at node +0x30, which is the low DWORD of source QWORD +0x08. It compares this value to the current descriptor ItemNum. This is the Farm item descriptor-number membership field, not the FarmItemID tree key.

### 121.3 The 32-byte record matches the current Server FarmItemList serializer

The current R188607 Server source exposes the matching wire record:
- AgentServer FarmHandle.Handle_GetFarmItemList calls usp_Farm_GetFarmItemList and maps each row into FarmItem.FarmItemID, ItemDescNum, Exp, View, and ExpireDateTime.
- AgentServer.Packet.Send.FarmItemList writes, per row: Int64 FarmItemID, Int32 ItemDescNum, Int32 Exp, Int32 View, Int32 constant 559370416, and Int64 ExpireDateTime. Total: 32 bytes.
- The Client Type155 branch's source+0x08 low DWORD therefore corresponds exactly to the Server-emitted ItemDescNum field. This is the row field compared with Base ItemDesc ItemNum at runtime.

This closes the earlier uncertainty about the non-0x438 +0x138 branch's data source: it is driven by the Farm GetFarmItemList state, whose Server read path is already present in the current branch. The +0x10 ready gate is significant; the Client only uses the tree after the Farm item-list begin/OK/all sequence has completed.

### 121.4 0x438 branch: auxiliary +0x30 is a FarmCraft ItemKind map

When the nested DWORD at descriptor +0x138/+0x04 equals 0x438, the predicate follows a separate path:
1. Call 0x14128B8D0 and preserve the auxiliary object.
2. Call 0x140031CD0 to obtain the separate Base ItemDesc manager; search its tree at +0x20 by current descriptor ItemNum (+0x1C).
3. Require a matching descriptor pointer in the tree payload at node +0x28. If its type at +0x20 is 3, follow the linked descriptor +0xB0 and require a non-null link.
4. Read the resolved descriptor byte at +0x04.
5. Search the auxiliary object's +0x30 RB tree using that byte as the key. A matching node makes the 0x438 auxiliary predicate succeed; the Type155 path only checks key membership here, not the node's stored counts.

The direct writer/callback cross-reference for this exact auxiliary +0x30 member is now resolved:
- 0x141632380's diagnostic target resolves to `CTRNetEventHandler::OnRecvFarmCraft_GetUserItemInfo`. It calls the same 0x14128B8D0 accessor and populates auxiliary +0x30 from the received keyed tree; it also maintains +0x40 as the snapshot/restore copy.
- 0x141632410's diagnostic target resolves to `CTRNetEventHandler::OnRecvFarmCraft_UpdateUserItemInfo`. It calls the same 0x14128B8D0 accessor and updates the same +0x30 keyed tree; the update record's first byte is the key written at node +0x1C.
- The Type155 predicate reads linked Base ItemDesc byte +0x04 and searches this same byte-keyed node field. This ties the callback-fed FarmCraft ItemKind map directly to the Type155 0x438 gate by shared object identity, shared tree offset, and matching key width—not merely by callback names.

The Client-side FarmCraft snapshot/update payload family is represented in the current Server branch by RoomServer's GetCurrentMapFarmCraftItem packet (outer FARM_CRAFT_PROTOCOL, sub-op 0), which writes a count followed by ItemKind byte, TotalCount Int32, UsedCount Int32 rows. RoomServer FarmRoomHandle.GetCurrentMapFarmCraftItemInfo obtains these values from usp_FarmCraft_GetCurrentFarmItemInfo. The separate AgentServer packet GetCurrentMapFarmCraftItem_ShopBuy writes sub-op 1 plus one ItemKind/TotalCount/UsedCount update. This matches the semantic payload fields of the Client FarmCraft map; full direct caller wiring for the sub-op-1 sender must still be audited before treating incremental-update parity as complete.

### 121.5 Corrected interpretation and implementation consequence

Supersede the incorrect +0x00 wording in §66 and the earlier generic auxiliary-map descriptions in §§117.3/118.4 as follows:
- Non-0x438 +0x138 uses auxiliary +0x00 Farm item-list membership, keyed by FarmItemID but matched by the row's ItemDescNum field at node +0x30.
- 0x438 +0x138 uses the separate Base ItemDesc manager to resolve the current ItemNum, then auxiliary +0x30 FarmCraft ItemKind membership keyed by the linked descriptor's byte +0x04.
- Do not combine the two maps, and do not treat either as Avatar inventory or as PC Room/KeepItemList fallback.

The Client map producers are identified, and the existing Server exposes the initial Farm item list and FarmCraft item-info snapshot queries/serializers. This means the Type155 Server evaluator can be designed around existing Farm and FarmCraft data sources rather than inventing a new ownership table for these two +0x138 cases. Remaining checks include the exact lifecycle/coverage of the FarmCraft sub-op-1 update sender, whether every candidate Emblem's descriptor reaches one of these branches, and full Type-4/+0xB8 vector parity.

Evidence: uploaded Client SHA-256 9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4; Type155 predicate 0x140CB7BA4–0x140CB7D3B; Base ItemDesc manager accessor 0x140031CD0; auxiliary accessor 0x14128B8D0; Farm callbacks 0x1415E3B50/0x1415E3B80/0x1415E3BC0; FarmCraft callbacks 0x141632380/0x141632410; tree insertion helpers 0x14128C830/0x14128DDE0; current Server files `AgentServer/AgentServer.Packet/FarmHandle.cs`, `AgentServer/AgentServer.Packet.Send/FarmItemList.cs`, `RoomServer/RoomServer.Packet/FarmRoomHandle.cs`, and the FarmCraft packet serializers. Static disassembly and repository source review only; no DB execution, production C#/SQL edit, build, or live Client test.

## 122. FarmCraft ItemKind snapshot lifecycle corrected in RoomServer (2026-12-21)

Section 121 proved that Type155's 0x438 auxiliary branch reads FarmCraft ItemKind membership from auxiliary-manager tree +0x30, populated by the Client's FarmCraft GetUserItemInfo / UpdateUserItemInfo callback family. The current Server source audit then found that the full snapshot sender existed but the normal Farm-entry path supplied an empty list.

### Before the correction

- RoomServer FarmHandle had four private/public Farm create/join callsites that sent GetCurrentMapFarmCraftItem with an empty List<FarmCraftMapItem>. That packet is FarmCraft protocol sub-op 0 and serializes count=0, so the Client had no FarmCraft ItemKind rows to install from those Farm-entry responses.
- RoomServer FarmRoomHandle.Handle_ChangeFarmMapTypeBySlot_New already called usp_FarmCraft_GetCurrentFarmItemInfo(FarmIndex,-1) and sent a populated GetCurrentMapFarmCraftItem snapshot. This explains why the +0x30 map could appear after changing map type even though it was empty on normal entry.
- Handle_FarmCraft_ModifyFarmMapInfo persisted updated FarmCraft map data and broadcast the compressed map, but did not refresh the per-ItemKind snapshot consumed by the Type155 auxiliary map.

### Server correction committed

1. All four private/public Farm entry paths now call FarmRoomHandle.GetCurrentMapFarmCraftItemInfo(FarmUniqueNum,-1) and send the returned records instead of a canned empty list. The existing procedure and serializer are reused; no new schema/procedure/wire format was introduced.
2. After FarmCraft_ModifyFarmMapInfo succeeds and the updated map data is broadcast, RoomServer reloads GetCurrentMapFarmCraftItemInfo(room.FarmIndex,-1) and sends the full sub-op-0 snapshot to every player currently in the Farm room. This lets the Client refresh its keyed ItemKind map after map changes, including an empty snapshot when the FarmCraft map is cleared.
3. The existing ChangeFarmMapTypeBySlot_New full snapshot path remains intact.

### Client-state alignment

The exact Client callback target label for the bulk path is OnRecvFarmCraft_GetUserItemInfo at 0x141632380; it consumes a keyed tree-like state and replaces/refreshes auxiliary +0x30 from the supplied snapshot (with auxiliary +0x40 preserved as the previous snapshot). The single-item update callback OnRecvFarmCraft_UpdateUserItemInfo at 0x141632410 updates the same +0x30 map by a byte ItemKind key. The Server's full serializer writes FarmCraft protocol sub-op 0, result 0, count, and repeated ItemKind byte / TotalCount DWORD / UsedCount DWORD records. The existing AgentServer single-row sub-op-1 serializer remains present, but a concrete live caller for it is still not proven; the new refresh uses the proven full-snapshot sender instead.

### Verification and boundary

- Source-level acceptance against the latest GitHub branch passed 7/7 checks: four populated Farm-entry paths, no empty entry snapshot remaining, map-type switch snapshot retained, successful map modification reloads the snapshot after SQL persistence, snapshot is broadcast to all room players, and the unchanged sub-op-0 body retains ItemKind/TotalCount/UsedCount fields.
- Added tools/tests/type155_farmcraft_snapshot_lifecycle_acceptance.js and wired it into the manual workflow .github/workflows/r187237-room-compat-build.yml.
- The workflow is workflow_dispatch-only; it was not dispatched in this pass. A full Windows MSBuild build, SQL procedure runtime, packet capture, and live Client test remain unperformed. Source-level checks are not a substitute for those validations.

Relevant source commits: FarmHandle snapshot-on-entry 8c6eafd69095b8a70e8bc450523f6c1b804d2cb6; FarmRoomHandle snapshot-after-save 16b3080e55bdb40985e2c4cbf776ae2969e7497a; acceptance test db2751492eba2b012e5dbbd019eb5d69f8a29721; workflow hook fc266c10471ebe2c6ce5e3646ac010c1ca2a039b. No SQL schema/procedure body was changed.

## 123. Correction: Type155 enumerator starts from the Base ItemDesc tree, then follows the ItemDescEx-built relation (2026-12-21)

A fresh disassembly of the uploaded R188607 executable corrects the initial tree identity recorded in §§37–40, §117, and §119. The Type155 Emblem enumerator does **not** start by searching an ItemDescEx tree. It searches the Client's Base ItemDesc tree directly.

### 123.1 Root identity is the Base ItemDesc manager

At 0x14104B1A2 the enumerator reads the EmblemInfo record DWORD at +0x3C. At 0x14104B1A6 it obtains the RB-tree root pointer 0x14298A300 and searches it using that DWORD as the key; the tree node key is at node +0x20 and the record payload pointer is at node +0x28.

The object identity is independently established by Base ItemDesc manager accessor 0x140031CD0: the accessor returns manager object 0x14298A2E0, whose ordered tree is at manager +0x20 = 0x14298A300. Its lazy initializer constructs this manager at the same address. Therefore the root used by the Type155 enumerator is the Base ItemDesc tree, not a separate ItemDescEx tree.

### 123.2 Exact enumerator branch

After a successful Base ItemDesc tree lookup, the enumerator loads the descriptor payload and checks its DWORD type at descriptor +0x20:

- If the Base ItemDesc type equals 3, it follows that descriptor's +0xB0 linked descriptor pointer. A null pointer skips the Emblem. A non-null pointer is passed to recursive predicate 0x140CB7B10.
- If the Base ItemDesc type is not 3, it passes the original Base ItemDesc descriptor pointer directly to 0x140CB7B10. This is not an ItemDescEx type test.
- If the initial Base ItemDesc tree lookup misses, the Emblem is skipped before recursion.

The recursive predicate still applies its own descriptor-type branches, including the Type-4 child vector at +0xD0 and the non-Type-4 ownership/auxiliary paths already documented in §§54, 117–122.

### 123.3 Where ItemDescEx actually participates

`tblAvatarItemDescEx.txt` is used by `_loadItemDescEx` to build relationships between Base ItemDesc records. For a row keyed by fdNum, the parser resolves the current Base ItemDesc descriptor; fdVirtualItemDescNum resolves the related Base ItemDesc descriptor. Depending on the current descriptor type, the parser populates the current record's +0xB0 link (non-Type-4 relation path) or appends the target descriptor pointer to the Type-4 +0xD0 child vector. fdSupplyItemDescNum is a separate scalar field at +0x90; it is not the pointer used for those graph edges.

Thus the Emblem's +0x3C fdItemNum is the initial **Base ItemDesc key**. A matching ItemDescEx row may construct the relation needed by a Type-3 or Type-4 descriptor, but existence of that ItemDescEx row is not the enumerator's initial lookup condition.

### 123.4 Reinterpret the historical DB aggregates

The live DB result of 1,420 Emblems / 305 exact ItemDescEx fdNum matches / 1,115 without an ItemDescEx match is still valid as an ItemDescEx relationship census. It is **not** a Client Type155 candidate gate by itself.

- The 969 Emblem rows without ItemDescEx but with a Base ItemDesc row cannot be declared skipped solely from the missing ItemDescEx row. Their route depends on the Base ItemDesc parent type: a Type-3 parent needs a non-null +0xB0 relation; a non-Type-3 parent is sent directly to the recursive predicate. Type-4 success still depends on its populated child vector.
- The 146 rows previously reported as having neither a Base ItemDesc row nor any of the five checked auxiliary descriptor rows remain excluded from this Client enumerator: they cannot be found in the initial Base ItemDesc tree. This conclusion is specific to those 146 missing Base ItemDesc keys and does not validate other Emblem UI/acquisition paths.
- The 305 matched ItemDescEx rows can still provide important relation data. The 261/44 breakdown previously measured the type of the Base ItemDesc reached by fdVirtualItemDescNum, not the type compared at the enumerator's initial lookup. Do not label those counts as the parent-type distribution until a separate query measures Base ItemDesc type at Emblem fdItemNum.

### 123.5 Required live DB split before server implementation

Use a read-only aggregate over the active R188607 database to classify the **parent** descriptor at Emblem fdItemNum separately from the ItemDescEx linked target. The query must detect ambiguous ItemDescEx fdNum values rather than hide duplicates with an unconditional MAX. Then report parent Base ItemDesc type, relation-match cardinality, and linked target type as separate dimensions. Until that result exists, do not assert a total number of Emblems that enter the recursive predicate or hard-code 305 as the complete candidate count.

Evidence: uploaded Client SHA-256 9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4; enumerator 0x14104B110–0x14104B34F (initial key read 0x14104B1A2; Base ItemDesc tree root 0x14298A300 at 0x14104B1A6; descriptor type test 0x14104B1FA; +0xB0 follow 0x14104B200–0x14104B20A; recursive call 0x14104B210); Base ItemDesc manager accessor 0x140031CD0 returns manager 0x14298A2E0 and its +0x20 tree is 0x14298A300; `_loadItemDescEx` parser relation construction at 0x140CC0CEA–0x140CC0F39. Static disassembly only. No production C#/SQL, build, DB runtime, packet capture, or live Client behavior was changed/tested.

## 124. EmblemInfo +0x3C field-name correction: fdItemNum, not fdHiddenRank (2026-12-21)

The exact R188607 resource row and the parser/copy crosswalk resolve the Client EmblemInfo member name used by the Type155 initial Base ItemDesc lookup. The DWORD at Emblem record +0x3C is `fdItemNum`. It is not the resource's `fdHiddenRank` flag.

For Client resource row Emblem 155:
- `fdHiddenRank=true` is the boolean at Emblem record +0x38.
- `fdItemNum=41013` is the DWORD at Emblem record +0x3C and is the Type155 initial Base ItemDesc tree key.
- `fdFarmItemNum=41014` is a separate field/reward descriptor and is not the key read at +0x3C.

This agrees with the active SQL row previously supplied by the user: SQL `tblEmblemInfo.fdHiddenRank=1` is the boolean flag; SQL `fdItemNum=41013` carries the key corresponding to Client-resource `fdItemNum=41013`. The Research resource uses its own 18-column header, including a blank third header column, and its row's `fdHiddenRank` and `fdItemNum` must not be swapped.

Together with §123, the complete starting chain for Emblem 155 is: Emblem record `fdItemNum=41013` -> Base ItemDesc tree lookup key 41013 -> inspect that parent Base ItemDesc's type; if Type 3, follow its `+0xB0` link built by ItemDescEx, otherwise pass the parent directly to the recursive predicate. The ItemDescEx row `41013,76183,76177,false,0,100` supplies relation data for this Base ItemDesc; it is not the initial search tree.

This supersedes the older references in §§1, 10, 39, 45, 47, and related notes that called the Client resource +0x3C lookup field `fdHiddenRank`. The SQL column named `fdHiddenRank` remains a tiny boolean and must not be mapped to 41013.

Evidence: Research blob `tblEmblemInfo.txt` `a4a0a507f4f5c273006143832a92ee942dcaed91`; Emblem loader token-to-record crosswalk §8 and this report §10; uploaded Client SHA-256 `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`; disassembly 0x14104B1A2 plus enumerator branch documented in §123; user-supplied active SQL Emblem 155 row in crosswalk §§33–34. No DB query, production source/SQL, build, or live Client test was performed in this correction.

## 125. Type-3 +0xB0 relation feeds reverse-parent +0xB8 ownership candidates (2026-12-21)

A fresh instruction-level trace of recursive predicate `0x140CB7B10`, Type-3 leaf `0x1412889F0`, and Avatar-cache leaf `0x141288B00` clarifies how the ItemDescEx relation participates in the ownership lookup.

### 125.1 Loader creates both directions of the relation

For a non-Type-4 current Base ItemDesc descriptor, the ItemDescEx loader resolves the referenced Base ItemDesc pointer and, when current `+0xB0` is null, stores that target pointer at current `+0xB0` (`0x140CC0F00–0x140CC0F11`). It then appends the current parent descriptor pointer to the target descriptor's reverse-parent vector at `+0xB8` (`0x140CC0F11–0x140CC0F1D`).

For the Emblem 155 ItemDescEx row, the first key is 41013 and the referenced virtual descriptor key is 76183. The resulting relation is therefore between the Base ItemDesc parent 41013 and the Base ItemDesc target 76183. The target's `+0xB8` reverse-parent vector is where the parent candidate is exposed to the Type-3 evaluator.

### 125.2 Recursive Type-3 branch evaluates reverse-parent candidates

When recursive predicate `0x140CB7B10` reaches a non-Type-4 descriptor, after its separate `+0x138` auxiliary branch it follows the descriptor's `+0xB0` pointer. For a non-null linked descriptor, it iterates that linked descriptor's `[+0xB8,+0xC0)` reverse-parent vector (loop `0x140CB7D72–0x140CB7E41`). Each candidate is an alternative: one successful candidate returns true; it does not require every candidate to be owned.

For each normal inventory candidate, the predicate passes:
- candidate character selector: WORD at candidate `+0x00`;
- candidate ItemNum: DWORD at candidate `+0x1C`;
- account/per-character Avatar cache context from helper `0x1412887B0`;
to helper `0x141288B00` (`0x140CB7DAE–0x140CB7DB8`).

If the candidate descriptor has `+0x4C > 0` or its WORD at `+0x02` is nonzero, the code instead takes the distinct auxiliary lookup path through `0x14128B280` / ordered-map membership. That path must not be silently merged with the ordinary Avatar cache.

### 125.3 Avatar-cache leaf preserves the candidate ItemNum and count

`0x141288B00` receives the candidate ItemNum in `r8d`, copies it to `ebx`, resolves that ItemNum in the Base ItemDesc tree, and follows a Type-3 `+0xB0` pointer for descriptor gating when present (`0x141288B66–0x141288BC7`). The inventory cache lookup at `0x141288BD3–0x141288BDD` receives the original candidate key in `ebx` together with the character-specific cache selector. A hit is accepted only when the cache ItemInfo count at `+0x1A` is positive (`0x141288BF5–0x141288BFC`), subject to the preceding descriptor gates.

If the ordinary Avatar cache lookup misses, the Client checks manager byte `+0xE70`; only when clear does it try ItemNum fallback map `+0xE78`, then `+0xE88` (`0x141288C0C–0x141288C2D`). Both are OR fallbacks and use the same candidate ItemNum. These maps remain separate from the per-character Avatar cache and from the Type-4 child vector.

### 125.4 Consequence for Emblem 155 and fdSupplyItemDescNum

For Emblem 155, the first-stage Emblem key is Base ItemDesc ItemNum 41013. Its ItemDescEx relation exposes Base ItemDesc target 76183 through the `+0xB0` / `+0xB8` graph. The Type-3 evaluator can therefore reach a reverse-parent inventory candidate whose ItemNum is 41013, preserving the Emblem's own key and character selector.

The ItemDescEx resource's third value `fdSupplyItemDescNum=76177` is **not** the ItemNum argument visibly passed from the reverse-parent candidate into `0x141288B00`; that argument is read from candidate Base ItemDesc `+0x1C`. Do not substitute 76177 for the candidate key in the Type155 ownership query merely because Server `ItemDataFromDatabase.getRealItemNum()` maps Type 3 to `m_iSupplyItemDescNum`. That Server helper is used by existing shop/item logic; its semantics are not proof of the Client Type155 predicate's cache key.

This does not mean the Client never consumes `fdSupplyItemDescNum` elsewhere. Its complete use outside the inspected Type155 relation/ownership path remains a separate question. The Type155 implementation should mirror the actual Base ItemDesc graph and preserve the candidate's own `+0x1C` ItemNum, rather than flattening every relation to the SQL supply number.

Evidence: uploaded R188607 Client SHA-256 `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`; ItemDescEx loader `0x140CC0EF7–0x140CC0F1D`; recursive predicate `0x140CB7D43–0x140CB7ED6`; cache leaf `0x1412889F0–0x141288A7C` and `0x141288B00–0x141288C52`; user Research ItemDescEx row 41013 -> 76183 / 76177. Static disassembly/source inspection only; no active DB query, build, SQL execution or live Client test.

## 126. Base ItemDesc flags now named; Type-3 inventory and auxiliary routes separated (2026-12-21)

The R188607 Base ItemDesc resource header has now been recovered from `script/clientiteminfo/tblavataritemdesc.txt`. The positional fields that drive the recursive predicate are no longer unnamed:

| Resource token index (zero-based) | Base descriptor offset | R188607 field | Observed predicate use |
|---:|---:|---|---|
| 4 | `+0x02` (WORD) | `fdPosition` | Candidate routing: value `200` selects the per-character Avatar-cache branch; it is also one of the positive-count gates after a cache hit. |
| 16 | `+0x4C` (DWORD) | `fdNotDeleteWhenExpired` | Candidate routing: nonzero selects the per-character Avatar-cache branch; a cache hit on this branch also requires cached count `+0x1A > 0`. |
| 20 | `+0x56` (byte) | `fdShowShop` | Type-4 child acceptance filter: a recursively successful child contributes only when this byte is zero, i.e. the resource token is not exactly `TRUE`. |

The parser writes token index 16 to `+0x4C` at `0x140CC213E–0x140CC2171`; it writes token index 20 to `+0x56` using an exact comparison against the literal `TRUE` at `0x140CC2367–0x140CC23BF`. These are independent descriptor fields. In particular, Type-4's `+0x56 == 0` rule is a **not-shown-in-shop filter** (`fdShowShop=false`), not a generic inventory-ownership flag.

### 126.1 Exact reverse-parent candidate branch

Within the non-Type-4 recursive path, after reaching the linked descriptor's reverse-parent vector `[+0xB8,+0xC0)`, each candidate is selected independently:

- Candidate `fdNotDeleteWhenExpired` (`+0x4C`) nonzero **or** candidate `fdPosition` (`+0x02`) equal to `0xC8` (200): use the normal character-scoped Avatar Item cache leaf `0x141288B00` with candidate character WORD `+0x00` and candidate ItemNum DWORD `+0x1C`.
- Otherwise: take the distinct auxiliary-map branch through accessor `0x14128B280` / membership helper `0x14128B630`. Do not turn this into an Avatar-cache query or interpret it as an unconditional inventory requirement.

The normal cache leaf resolves the candidate's ItemNum through the Base ItemDesc manager and selects the per-character cache partition. When a cache entry exists, the positive-count test is conditional:

- `fdNotDeleteWhenExpired != 0`: require cache `m_count` at `+0x1A` to be strictly greater than zero.
- `fdNotDeleteWhenExpired == 0` and `fdPosition == 200`: also require cache `m_count > 0`.
- `fdNotDeleteWhenExpired == 0` and `fdPosition != 200`: a cache entry is sufficient; this branch does not require a positive count.

On a normal cache miss/absent cache slot, the leaf checks shared-context byte `+0xE70`; when clear, ItemNum membership in `+0xE78` and then `+0xE88` are OR fallbacks. The two fallback sets are separate from the per-character Avatar cache and from the Type-4 child vector.

### 126.2 Client callback writers for the two fallback sets

Static callback tracing identifies separate Client-side mutation points:

- `0x1415D04C0` inserts a single supplied ItemNum into shared-context tree `+0xE78`.
- `0x1415D04F0` sets byte `+0x8E8 = 1`, then conditionally calls `0x141658650` depending on owner-state byte/field `+0x240`.
- `0x1415D0530` rebuilds shared-context tree `+0xE88` from a supplied `std::vector<int>`: it clears the tree and inserts each ItemNum.
- `0x1415D06D0` removes supplied ItemNums from `+0xE88`. Its diagnostics explicitly include `CKeepItemList::deleteMembershipItem` and `Remain Count`, tying this set to KeepItemList/Membership-item state.

The pointer targets are found in Client callback/function-pointer data, but the exact incoming network request/ACK opcode, serialized body, account identity and authoritative R188607 database producer have not yet been proven. The current Server has opcode symbols for `GET_PCROOMITEM_INFO` (logical 6) and `GET_MEMBERSHIPITEM_INFO` (logical 712; raw 430 in the generated profile mapping), but `ClientConnection` has no dedicated dispatch handlers for those two families in the inspected branch. Do not add a guessed ACK or populate either set from a guessed table.

### 126.3 Current Server data parity

The normal Avatar-cache input is already available through `CharacterAvatarItemRepository.LoadCharacterAvatarItems` and `usp_getCharacterAvatarItem`; the Server maps its `count` field to `NetItemInfo.m_count`. `ItemHolder.LoadItemInfo` also already hydrates Base ItemDesc `fdPosition`, `fdNotDeleteWhenExpired`, and `fdShowShop` (`m_bShowInShop`) from its existing `usp_getItemDescNum` result.

This turn added a read-only raw ItemDescEx relation loader to `ItemHolder` (commit `e77378f0d81fff71270c67fc912f70de0e33e607`). It selects all six R188607 ItemDescEx columns, groups by `fdNum`, preserves every relation row in a list, and retains `fdVirtualItemDescNum` separately from `fdSupplyItemDescNum`. It reports an explicit loaded flag and clears partial data on read failure. It does **not** choose a Type-3 first-link target, evaluate Type-4 children, construct a Type155 ownership result, or change mission progress.

### 126.4 Stop conditions before implementing the evaluator

1. Obtain the active R188607 parent Base ItemDesc type distribution and the per-Emblem relation counts using crosswalk §51; then inspect Emblem155's parent and all its actual relation rows.
2. Trace the exact Client caller/registration and body for PC Room list replacement (`+0xE78`) and Membership/KeepItemList snapshot/update (`+0xE88`), including the `+0xE70` readiness/enable state and the `+0x8E8` mutation callback.
3. Identify the authoritative R188607 server-side producer/table/procedure for both sets. Keep them separate; do not substitute `tblAvatarUser`, Farm item list, FarmCraft ItemKind counts, or the old 2021 membership schema.
4. Only then wire a fail-closed Type155 evaluator into the existing kind-15 update path before persistence. Until both fallback sets and the Type-4 child graph are covered, a partial count would not be Client-equivalent and must not overwrite persisted condition progress.

Evidence: uploaded Client SHA-256 `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`; Base ItemDesc parser `0x140CC213E–0x140CC2171`, `0x140CC2367–0x140CC23BF`; recursive predicate `0x140CB7B50–0x140CB7B76` and reverse-parent route `0x140CB7D72–0x140CB7E41`; cache leaf `0x141288B00–0x141288C52`; callback targets `0x1415D04C0`, `0x1415D04F0`, `0x1415D0530`, `0x1415D06D0`; current Server `ItemHolder.cs` and `CharacterAvatarItemRepository.cs`. Static disassembly/source inspection only; no active DB query, C# build, workflow run, DB runtime, packet capture or live Client test.
