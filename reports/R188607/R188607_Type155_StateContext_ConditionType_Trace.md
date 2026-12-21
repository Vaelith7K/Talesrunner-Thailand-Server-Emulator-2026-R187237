# R188607 Type155 — State Context and Condition-Type Dispatch Trace

> **Correction notice:** The earlier interpretation of `0x141602530` / `0x141287BB0` as a Type155 progress writer is superseded by Section 41. The verified path is `GET_AVATAR_ITEMS_ACK` -> per-character Avatar Item cache; record +0x1A is `NetItemInfo.m_count`. Read Section 41 before relying on Sections 34–36.

- Target Client: R188607
- Client binary: `trgame_unpacked(1).exe`
- SHA-256: `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`
- Server branch: `work/r187237-room-inner-opcode-compat`
- Scope: read-only Client disassembly follow-up to the recursive Type155 predicate trace.
- Production source, opcode mappings, SQL, migrations, runtime configuration and DB were not changed.

## 1. Condition-state context initialization

### Confirmed

- `0x1412887B0` obtains a thread-local initialization guard through `GS:[0x58]` plus TLS offset `0x2C`. When initialization is needed, it calls `0x141288440` and returns the global context at VA `0x142B43090`.
- `0x141288440` initializes a first array of 55 slots at `0x142B43090`, each with stride `0x30`; it initializes a second array of 22 slots at `0x142B43AE0`, also with stride `0x30`.
- The same initializer creates two separate keyed-tree containers at `0x142B43F08` and `0x142B43F18`. These are exactly context offsets `+0xE78` and `+0xE88` relative to `0x142B43090`; the flag at context `+0xE70` controls their fallback use.
- Static destructor/cleanup routine `0x141C54100` clears the `+0xE88` and `+0xE78` containers and destroys both slot arrays.

### Qualification

This is a process-global Client condition-state context with thread-local initialization protection. Its lifetime/ownership does **not** prove that every stored value is account-independent or account-owned. The code that populates the per-type maps and the lifecycle boundary when the active user changes remain to be traced. Do not call these maps an authoritative user inventory yet.

## 2. Condition Type → state slot mapping

### Confirmed from `0x141288B00`

The function receives:
- RCX: condition-state context
- DX: condition-type WORD
- R8D: condition-key DWORD

It selects a slot using the condition type:

- Types below 55 (except the special high range) use slot index equal to the type.
- Types 201–222 are normalized to slot indices 55–76 by subtracting 146.
- Each slot has a `0x30` byte stride.
- Therefore condition type 1 selects context offset `+0x30`.

The function then reads the keyed map at selected slot offset `+0x20` and looks up the supplied condition key. The lookup helper `0x141287860` indexes a vector of fixed `0x24)-byte records. A found record passes the direct positive-count branch only when DWORD at record offset `+0x1A` is greater than zero.

The condition descriptor resolved from the ItemEX tree is also checked:
- If its record type at `+0x20` is 3, the descriptor is unwrapped through its non-null pointer at `+0xB0`.
- The direct-count branch is gated by descriptor DWORD `+0x4C > 0`, or by the special case where WORD `+0x2 == 0xC8`.
- If no direct record is accepted, the context flag at `+0xE70` must be clear before the function checks the two fallback keyed trees at `+0xE78` and `+0xE88`.

The helper functions `0x141288A80` and `0x141288AC0` perform membership lookups in those two fallback trees using the supplied condition key.

## 3. Child condition field crosswalk

- `0x1412889F0` resolves a child condition descriptor from the ItemEX-keyed tree, unwraps type-3 `+0xB0) when required, reads WORD `[descriptor+0]` and DWORD `[descriptor+0x1C]`, then forwards those values to `0x141288B00`.
- The Client resource `essencollectiverequiredcondition.txt` exposes `fdConditionType` and `fdConditionValue`; its 11 rows all use type 1 and values 1–11.
- Thus the resource pair is now a **strongly supported candidate** for the descriptor WORD/DWORD pair: if that resource populates this descriptor, Type 1 queries the state map at context `+0x30) using one of keys 1–11.

### Still not proven

- No loader/constructor link yet proves that `EssenCollectiveRequiredCondition.fdConditionType/fdConditionValue` populate descriptor offsets `+0` and `+0x1C).
- No evidence yet ties those 11 condition keys to the Type155 candidate ItemEX records or proves they are the actual children counted by the Type155 enumerator.
- The semantic meaning of the positive-count record at `+0x1A), descriptor gate fields `+0x4C/+0x2), and the two fallback maps remains unknown.
- No proof yet establishes whether the state maps represent inventory counts, item-use eligibility, equipped state, collective attributes, or another Client cache.

## 4. Separate state mutation path

- `0x141288820` is a state mutation/decrement helper, not the Type155 Boolean evaluator.
- Callers include `0x1413ADD00` and `0x1415DC400)-region code. They pass the descriptor's WORD `+0` and DWORD `+0x1C` through the same state context, then update the resolved record's DWORD `+0x1A` according to descriptor flags/fields including `+0x55`, `+0x56`, and `+0x8A`.
- This shows that the state records can be mutated by Client-side condition/item workflows. It does not identify the server-side persistence owner or prove that this state is the authoritative Emblem/title acquisition ledger.

## 5. Evidence classification and next steps

- **CONFIRMED:** condition-state context address, TLS initialization guard, slot-array sizes/stride, fallback map offsets, condition-type slot-selection arithmetic, ItemEX key lookup path, descriptor unwrap behavior, and positive-count gate.
- **STRONGLY SUPPORTED:** the Client resource's `fdConditionType/fdConditionValue` pair corresponds to descriptor offsets `+0/+0x1C`.
- **UNKNOWN:** resource-to-descriptor constructor link, actual Type155 child keys, account ownership/lifecycle of state maps, and the server-side durable source of the Type155 objective.

Next:
1. Trace the loader/constructor that attaches the type-3 `+0xB0) descriptor to ItemEX objects.
2. Trace the population and reset paths for the context's per-type maps and fallback trees; determine whether user/session changes clear or replace them.
3. Crosswalk actual Type155 ItemEX rows to the child descriptor records and their condition keys.
4. Only after the Client state owner is established, inspect active Emblem SQL definitions and the server's successful acquisition write path before designing any Type155 persistence or recomputation.

## 6. Verification boundary

- Client binary SHA-256 revalidated against the previously recorded value.
- Static disassembly with GNU `objdump`; no runtime instrumentation.
- No production C#, opcode, SQL/schema/migration, runtime configuration or DB changes.
- No Build, DB runtime, Client runtime, packet capture or Live Client test.


## 7. Follow-up on the type-3 `+0xB0` pointer — candidate rejected as direct proof

Additional read-only disassembly found:
- `0x140CBED00` lazily allocates a `0x188)-byte object when its input object's `+0xB0` pointer is null, initializes it through `0x140CB6540`, stores it at parent `+0xB0), and fills string fields at child offsets `+0x28) and `+0x68) using resource string IDs `0x13E5) and `0x13E4).
- The only direct callsites found in this binary are `0x1410B3FF8` and `0x1417EE0D0`. Both obtain the parent through a string-keyed resource lookup for `guiEx\\itemimage\\etc\\Random_Item.png`, then store the returned child pointer in a UI/render object at `+0x3F8).

This establishes that a `+0xB0) lazy-child pattern exists in a GUI resource path, but it does **not** prove that this is the same parent class or child descriptor used by the Type155 predicate. Treat it as a class-layout lead only; do not label it as the Type155 descriptor constructor. The actual constructor/attachment path remains open.



## 8. Actual Type-3 descriptor consumer and state mutation callsites

A second pass over the direct consumers establishes the following more precise boundary.

### 8.1 Type-3 descriptor consumption in the condition graph

- `0x140CB7B10` is a recursive condition-node evaluator. When node DWORD `+0x20 == 4`, it traverses the node's child-pointer vector at `+0xD0..+0xD8`; child nodes are recursively evaluated and their `+0x56` state is consulted. This is a composite/group-node path, distinct from the leaf descriptor path.
- On the non-group path, the evaluator resolves a keyed record through the condition/resource tree. For the selected record it follows `record+0x28` to a descriptor; when descriptor DWORD `+0x20 == 3`, it dereferences descriptor `+0xB0` and rejects null. It then consumes fields from the unwrapped descriptor, including the descriptor's type/key pair in the leaf predicate and its `+0x4C)/`+0x2) branch controls.
- The same type-3 unwrap sequence is independently visible in `0x141288820`, `0x1412889F0`, `0x141288A? ` sibling helper region, and callers at `0x140CB85B0), `0x1413ADCA0)-region and `0x1415DC3D0)-region. This is stronger evidence that the +0xB0 child is a real shared condition-descriptor representation used by the condition engine, not merely the unrelated GUI object previously inspected.
- Important distinction: this identifies the **consumer contract** for the Type-3 child pointer. It still does not identify the allocation/constructor/loader that populates that pointer for the relevant ItemEX records.

### 8.2 Mutation path and caller context

- `0x141288820` resolves the ItemEX-keyed record using the supplied condition type/key, unwraps a Type-3 descriptor when required, and resolves the corresponding condition-state record.
- It reads and changes the DWORD at state-record offset `+0x1A`. Depending on descriptor flags:
  - descriptor byte `+0x55) can clear state-record byte `+0x22) and return;
  - descriptor byte `+0x56) gates the decrement path;
  - descriptor byte `+0x8A) selects the early clear/return behavior when `+0x55) is set;
  - otherwise the positive count at `+0x1A) is decremented and clamped at zero; another branch invokes `0x1412879D0` when the decremented value reaches zero.
- Static callsite scan found exactly two direct CALL instructions to `0x141288820` in this image:
  - `0x1413ADD43`: after selecting a condition descriptor from a keyed tree, it passes descriptor WORD `[+0]` and DWORD `[+0x1C]`; surrounding logic checks descriptor DWORD `+0x158) and then iterates an associated list, evaluating child conditions.
  - `0x1415DC494`: same type/key arguments after resolving and unwrapping a Type-3 descriptor, followed by additional object/state checks and a call into `0x1412940B0`.
- These are Client-side condition-use/mutation paths. They show where the in-memory condition counter is decremented; they do not show a server packet, durable database write, or user-account ownership.

### 8.3 Condition evaluator callsite cross-check

- `0x140CB85B0` is a small leaf-check wrapper: it obtains the condition-state context, calls `0x1412889F0` with the node's DWORD `+0x1C), then on success resolves the descriptor type/key and looks up the corresponding state record through `0x141287860`; it returns a byte from that record at `+0x23).
- This confirms another distinct consumer of the same condition evaluator/state-record machinery. It should not be called a Type155-only function without a resource-to-caller proof.

### 8.4 Revised evidence boundary

- **CONFIRMED:** the Type-3 `+0xB0) child is consumed by multiple condition-engine paths; group nodes of kind 4 have a separate recursive child-vector path; condition-state decrement has two direct Client callsites and mutates the `+0x1A) count under descriptor flags.
- **UNKNOWN:** exact Type-3 child allocation/loader; which of the multiple condition consumers are invoked by the Type155 Emblem flow; state-map population and reset on user/session change; server-side persistence/authority.
- The earlier GUI +0xB0 initializer remains unrelated evidence and is explicitly not used as the Type155 constructor claim.



## 9. Per-type state-map reset and rebuild path

A further full-image xref pass found a concrete writer/rebuilder for the per-condition-type state maps.

### 9.1 Reset helper

- `0x141288DA0(context, conditionType)` validates the supported condition-type range, normalizes types 201–222 to slot indices 55–76, and selects the corresponding 0x30-byte slot.
- For the ordinary type range it clears the slot's ordered map at slot `+0x20) and sets the slot's active/present byte at slot base to false.
- For normalized high-range types it clears the corresponding high-range map and resets its present byte.
- This is a concrete per-type map reset operation, not the global context destructor.

### 9.2 Rebuild helper

- `0x141287BB0(slot, sourceRecords)` clears/reinitializes the slot's ordered map, then iterates source records with a 0x24-byte stride.
- It reads a DWORD key from source record offset `+0x06), allocates a 0x30-byte map node, and stores that key at node `+0x20). The node is inserted into the slot's ordered map.
- It reconciles the incoming records against existing entries: existing positive-count records are copied/retained, while entries absent from the new source list are removed through `0x1412879D0); new keys are inserted through `0x1412878E0).
- This proves a Client data-fed map rebuild path and the 0x24-byte source-record stride. It does not yet prove the semantics or server origin of the source records.

### 9.3 Observed wrapper and caller boundary

- `0x141602530` is a function-pointer target present in a read-only data/vtable region at VA `0x141F52A00). Its arguments include a WORD condition type in DX and a source-record pointer in R8.
- It obtains the global condition context, calls `0x141288DA0) to reset the selected slot, then—when the type's map is eligible for rebuild—selects the correct slot address and calls `0x141287BB0) with the source-record pointer. It sets the slot present byte after the rebuild.
- Full-image direct CALL scan found no direct CALL instruction to `0x141602530`; it is reached through an indirect/function-pointer dispatch. The upstream registration and concrete source-record provider are therefore still unknown.
- The wrapper's index arithmetic agrees with the earlier slot mapping: types 0–54 use their direct index; types 201–222 normalize by subtracting 146. Other types use their direct slot index when within the 77-slot layout.

### 9.4 Revised state ownership conclusion

- **CONFIRMED:** per-type slots can be reset individually and rebuilt from externally supplied 0x24-byte records; a vtable-dispatched wrapper performs this reset/rebuild and marks the slot present.
- **UNKNOWN:** what component invokes the vtable slot, where its source-record vector originates, whether it is refreshed on login/account switch, and whether the source records are authoritative server data or a derived Client cache.
- This narrows the next task from generic "find any state writer" to tracing the upstream virtual dispatch and the provider of the 0x24-byte records. Do not equate the map with owned Emblems until that provider is identified.



## 10. Expanded caller context for the condition-state decrement path

A focused disassembly of the second direct caller region (`0x1415DBF10` onward) narrows the operations immediately preceding `0x141288820`:

- The routine constructs a three-WORD lookup key from its saved input values (`SI`, `DI`, and `R14W`) and passes that key to `0x140CE57E0`.
- On a successful lookup, it obtains a record-associated descriptor at `record+0x28`. If descriptor DWORD `+0x20` is 3, it unwraps the child pointer at `descriptor+0xB0` and rejects a null child.
- It then reads the descriptor WORD at `+0` and DWORD at `+0x1C`, obtains the shared condition-state context, and calls `0x141288820` to mutate the matching state record.
- The caller subsequently performs additional state/object checks and invokes `0x1412940B0`; these follow-up effects do not establish durable Server persistence.

This confirms that the decrement path is reached after a three-WORD keyed resource lookup and a Type-3 descriptor unwrap. It does **not** identify the semantic meaning of the three input words, prove that this caller belongs to Type155/Emblem, or identify the Server packet/database source. The descriptor constructor/loader and resource-to-Type155 caller edge remain open.


## 11. Correction: separate the caller's initial three-WORD lookup from the decrement descriptor lookup

A line-by-line recheck of `0x1415DBF10` shows that the earlier section 10 wording could be read as if the initial three-WORD key directly selected the descriptor passed to `0x141288820`. That is not what the disassembly proves; the two lookups are separate:

- At function entry, the routine saves the incoming `DX`, `R8W`, and `R9W` as a 6-byte tuple and first queries a resource tree through `0x140CE57E0`. On a miss it falls back to `0x140CC5200`; on a hit it copies the returned record's first three WORDs and performs another lookup through `0x140CC5200`. This is a preliminary resource-resolution path.
- Later, at `0x1415DC319`, the routine loads a DWORD from `[rbp+0x40]` (the fifth stack-passed argument under the observed Windows x64 frame) and searches a separate ordered tree. The resulting node's `+0x28` descriptor is the object checked for kind 3 at `0x1415DC46A..0x1415DC483`.
- Only that second descriptor is unwrapped and passed to `0x141288820` at `0x1415DC494`, using its WORD `+0` and DWORD `+0x1C`.

Therefore, the initial three-WORD tuple is **not proven to be the lookup key for the descriptor consumed by the decrement helper**. The semantic identity of the fifth argument and the second tree remain unknown. This callsite still does not prove Type155/Emblem ownership or Server persistence. Section 10 should be read with this correction.


## 12. Qualification: `0x141602530` is a pointer-table target; vtable ownership is not established

A fresh inspection of `.rdata` around VA `0x141F52960` confirms a contiguous sequence of 8-byte code pointers, with `0x141602530` stored at VA `0x141F52A00` (table offset `+0xA0`). However:

- The preceding QWORD at `0x141F52958` resolves to executable code address `0x1415EEE80`, not an MSVC Complete Object Locator pointer. Therefore this table cannot currently be labelled a conventional MSVC vftable on the available evidence.
- No direct CALL instruction to `0x141602530` exists in the full-image scan, and no direct code reference to the candidate table start `0x141F52960` was found in the disassembly pass.
- Neighboring entries point to several routines in the `0x1415EEE..0x1415EF..` region and then routines around `0x141602530`/`0x141602D40`/`0x141602EC0`. Their presence in one pointer array does not by itself prove a shared C++ class, object owner, or vtable slot contract.
- `0x141602530` itself uses the condition type in `DX` and source-record pointer in `R8`, performs per-type reset/rebuild, and then calls notification/update routines. Its first argument is not materially consumed in the inspected body.

Revised conclusion: `0x141602530` is a **confirmed function-pointer-table target** and a confirmed state-map reset/rebuild routine. Its dispatch mechanism, table owner, and relationship to a C++ virtual method remain **unknown**. Do not use the term “vtable method” as a proven fact until a constructor/RTTI/indirect-call chain identifies it.


## 13. Required-condition resource xref: registration and diagnostic paths are not the loader

A focused string-xref pass on the SHA-verified Client binary found only these direct code references for the exact resource/error strings:

- Resource path string `script\\ClientItemInfo\\EssenCollectiveRequiredCondition.txt` is at VA `0x141D87610`, with one direct RIP-relative reference at `0x141908003`.
- At that site, the code passes a stack-local string object at `[rsp+0x408]`, the resource-path pointer, and length `0x3A` to `0x140029AF0`. Disassembly of `0x140029AF0` shows a string assignment/copy helper (small-string/heap allocation and byte copy), not a file parser or descriptor constructor.
- The reference occurs inside a large static initialization routine that registers/initializes many unrelated script-resource path strings through the same helper. It establishes that this resource path is part of the Client's resource-path registration set; it does not show file opening, row parsing, or population of Type-3 descriptors.
- Diagnostic string `PropertyCollectiveRequiredConditionLoadFailed - %s` is at VA `0x141E80E60`, referenced at `0x141C15842`. The surrounding code selects a stored/default path string and passes it with the diagnostic format to `0x14002AEC0`; it then updates an object member's vtable/cleanup state. This is an error/diagnostic path, not evidence of the successful load pipeline.
- RTTI-like name strings for `CPropertyCollectiveRequiredConditionTable`, `CCollectiveAttrBuilder`, `IntCollectiveRequiredConditionCheck`, and `CCollectiveAttrConditionCheck` are present in the image's data section. This pass found no direct disassembly xref to those name addresses and no constructor/indirect-dispatch chain linking them to the Type-3 child descriptor at `+0xB0`.

### Revised boundary

**Confirmed:** the required-condition resource path is registered as a Client script resource; the named load-failure diagnostic exists and is used in an error-reporting path.

**Not confirmed:** the loader/parser, parsed row layout, allocation/constructor for the Type-3 descriptor, source-record vector provider, association with Type155/Emblem, or Server persistence. Do not treat resource registration or an error string as proof of successful load semantics.

Next investigation should move from string-only xrefs to the resource-table object lifecycle: identify the owner/constructor of the registered path entry, the generic resource-load dispatcher that consumes it, and the type-specific parse callback. Keep the Type155/Emblem ownership claim open until that chain reaches the condition descriptor and state-map provider.


## 14. Generic resource registry lookup path identified; type-specific parser still unresolved

Further disassembly narrowed the generic path after resource-path registration:

- `0x1419C7E60` is a generic path/registry validation routine. It receives a resource-manager-like object in `RCX`, a path string in `RDX`, and a flag in `R8B`; it calls `0x140608F30` to obtain a registry/context object and then `0x14060B450` to look up the path in a tree rooted at the context object's `+0x1B8` member.
- `0x14060B450` compares the requested path against keys in that tree and, on a hit, returns the associated node's `+0x40` field through the output pointer. The routine copies/returns a fixed-size record on a separate path, but the inspected path lookup does not parse the target text file or construct the Type-3 descriptor.
- After that lookup, `0x1419C7E60` performs path-shape/extension checks and a final host callback through an indirect call slot at `0x141C66318`. This is consistent with registry/availability validation, not enough to identify a type-specific parser.
- The diagnostic helper at `0x141C15820` (the PropertyCollectiveRequiredConditionLoadFailed path) selects a stored path from object field `+0x1D8` or a default path, emits the diagnostic, then resets/cleans the field. This confirms an error-reporting/cleanup helper only; it is not a successful parse routine.
- The giant initializer containing the resource string constructs many local path strings and associated local structures. The exact required-condition path's appearance in that initializer still does not identify its parser or descriptor factory.

### Revised conclusion

The investigation has progressed from a string xref to a generic resource-registry lookup/validation path, but **the type-specific load callback and successful parser are still unknown**. The returned registry node field at `+0x40`, indirect callback slot `0x141C66318`, and the object lifecycle around the required-condition table are now concrete follow-up targets. Do not equate generic path lookup with successful resource parsing, and do not claim a Type155/Emblem association or Server persistence from these Client-only routines.


## 15. Correction: the indirect slot is the Windows file-attributes API, not a resource callback

A recheck of the indirect call at `0x141C66318` resolves the ambiguity left in section 14:

- At `0x1419C8081`, the caller passes the normalized path pointer in `RCX` to the function pointer stored at `0x141C66318`. It compares the returned `EAX` against `0xFFFFFFFF`; a non-`0xFFFFFFFF` result is treated as success, while `0xFFFFFFFF` is treated as failure.
- The pointer slot lies in the executable's Import Address Table range (`.rdata`, IAT RVA `0x1C66000`). Its on-disk thunk resolves to the import-by-name record for `GetFileAttributesA` (hint `0x025C`), matching the one-argument path signature and `INVALID_FILE_ATTRIBUTES` failure sentinel.
- The same IAT slot is called at multiple independent sites (including `0x1402E4B48`, `0x14041BE8C`, `0x14060D30F`, `0x14083B9D3`, `0x140855BB4`, `0x14085609F`, and `0x140FCA74C`), consistent with a shared imported OS API rather than a Type155-specific callback.
- Therefore `0x1419C7E60`'s final branch is a filesystem-attribute/existence check. It is not the successful text-file parser, a Type-3 descriptor factory, or a resource-specific host callback.
- The earlier registry lookup through `0x14060B450` remains separately confirmed: it searches the tree at context `+0x1B8` and writes the matched node's `+0x40` value to the output pointer. In the inspected `0x1419C7E60` caller, that output value is not dereferenced; a registry hit takes the early-success branch. The meaning and population of the node payload remain unresolved.

### Updated conclusion

The generic path is now narrowed to (1) an in-memory path-key registry lookup and (2) a fallback `GetFileAttributesA` check. This closes the identity of the indirect slot but does **not** identify the type-specific parser, successful table loader, Type-3 descriptor constructor, or source-record provider. Continue by tracing the registry tree's insertion/population path and the required-condition table object's successful load lifecycle; do not treat filesystem existence as proof that the text file was parsed.


## 16. Registry node `+0x40` is consumed as a table-record index in two generic resource paths

The opaque value returned by `0x14060B450` can now be characterized more precisely for two independent consumers. It is not dereferenced as a pointer in either path; each consumer uses it as an index into a context-owned fixed-record array:

- Caller `0x140608C1B..0x140608C57` obtains the registry result through `0x14060B450`, loads the returned node `+0x40` value, and passes it as the second argument to `0x14060B5D0`. That helper forwards it to `0x14060B350`.
- `0x14060B350(context, index, output)` reads the record-array begin/end pointers from context `+0x1A0` / `+0x1A8`. It computes the number of records using stride `0xE5`, rejects an index outside that count, then copies exactly `0xE5` bytes from `begin + index*0xE5` to the output buffer.
- A separate caller at `0x14002AC30` obtains the same registry-node field and passes it to `0x141A605F0`. That routine calls `0x141A60500`, which reads the same context array-bound fields `+0x1A0` / `+0x1A8` but validates and copies records with a different stride, `0x11D`. The selected record is copied from `begin + index*0x11D`.
- The two consumers then construct different-sized generic resource/cache objects (allocation sizes `0x2B8` and `0x2F0` respectively) from their selected record buffers. The `0x14002AC30` path's failure text includes `CTextFileToPackage - "%s"`, confirming that this is a generic text-to-package conversion path, not evidence of the required-condition table parser.

### Revised interpretation

For these consumers, registry node `+0x40` is a **numeric record index**, and the associated context determines which fixed-record array and stride apply. This explains why the field must not be described as a universal object pointer. The two observed formats (`0xE5` and `0x11D`) are generic resource records; neither has yet been tied to `EssenCollectiveRequiredCondition.txt`, the `CPropertyCollectiveRequiredConditionTable` lifecycle, or Type-3 condition descriptors. The registry tree's insertion logic and the actual required-condition successful parser remain open.


## 17. Generic resource-path registration/insertion routine identified; required-condition entry link remains open

A disassembly pass over the large static resource-path initializer (`0x141906630..0x1419098B2`) identified a concrete generic registration routine at `0x1419C7800`. The evidence clarifies how resource-path entries are created and indexed, but does not yet prove that the exact required-condition path is submitted through this routine.

- `0x1419C7800(parent, path)` first scans the parent's existing resource-entry pointer vector (`parent+0xD8..+0xE0`) and compares the incoming path against each entry's string member at `entry+0x20`. A matching path is treated as already registered.
- For a new path, it allocates and zero-initializes a `0x1C8`-byte resource-entry object. It initializes that object's internal tree sentinel at `entry+0x1B8`, initializes its other owned members, and calls `0x141A5F920(entry, path, metadata)` to populate the entry's path/metadata members and resource-specific data fields. The exact semantic type of every metadata field is not fully established.
- It appends the new entry pointer to the parent's vector. It then constructs a separate red-black-tree node containing a copy of the path key and the new entry pointer at node `+0x40`, and inserts it into the parent's path-keyed tree using `0x14002A880`. The comparison/search path uses `0x140036910`. This distinguishes the parent's path registry from the newly created entry object's own internal tree at `+0x1B8`.
- The path-keyed insertion and vector append are visible in the same routine; its destructor counterpart begins at `0x1419C7DD0` and tears down the internal tree and owned members of the `0x1C8` entry.
- The required-condition path string xref at `0x141908003` remains a string-object initialization inside the same broad static initializer. This pass did not show that the corresponding local string is passed as the `path` argument to `0x1419C7800`. The observed direct calls to `0x1419C7800` in this initializer use other nearby path literals, so do not claim that the required-condition table is registered through this exact callsite yet.

### Revised conclusion

The generic resource manager's path-entry creation and outer path-key registry insertion are now identified. The per-entry `+0x1B8` tree is a distinct nested structure and should not be conflated with the parent's path-keyed registry. This does **not** identify the required-condition file's successful parser, prove that its local path string becomes a registered entry, or connect its parsed rows to Type-3 condition descriptors. Next, trace the initializer's local resource descriptors through the later setup/loader calls and identify which `0x1419C7800` registration (if any) owns `EssenCollectiveRequiredCondition.txt`; then trace that entry's successful load dispatch.


## 18. Exact RequiredCondition path reaches a concrete CSV/resource loader; semantic table mapping still open

A follow-up traced the stack descriptor created for the exact path script\\ClientItemInfo\\EssenCollectiveRequiredCondition.txt through the multi-resource initializer. This closes the previously missing path-to-loader edge, while preserving a distinction between identifying the loader and understanding the table's semantic output.

- At 0x141908003, the initializer constructs the exact path string (length 0x3A) into a local string object at [rsp+0x408].
- Later, at 0x1419085D2..0x1419085DA, it stores the address of that same local object into the stack-argument vector at [rsp+0xB0].
- The initializer calls 0x140CE5200 at 0x1419086D2. Inside that dispatcher, the argument at [rbp+0xC0] is loaded at 0x140CE537F..0x140CE5386 and passed as RDX to 0x140CCFF80. Under the x64 stack layout, [rbp+0xC0] maps to the caller's [rsp+0xB0]; therefore this is the exact EssenCollectiveRequiredCondition.txt string object, not one of the neighboring path descriptors.
- 0x140CCFF80 treats RDX as a string object: it checks the length/capacity members, obtains the inline/heap string data, and feeds it into a line-processing loop. Its parser setup references the regular-expression pattern (.+?),(.+?),(.+?) at 0x141CD19D9, and its diagnostic/header literal [columnNum Max Over] at 0x141CD19E0. The function builds a record/tree processing context and calls helpers including 0x14008F9B0 and 0x1400D7BB0; it returns a Boolean result to 0x140CE5200, which treats false as failure and aborts the remaining multi-resource initialization path.
- Important qualification: 0x140CCFF80 also contains the fallback path literal CTRCollectionHelperMissionInfo.txt at 0x141CD19A0. The supplied RequiredCondition path is nonempty and is the explicit argument, so the fallback literal does not replace the path proven at the callsite. However, it cautions against assigning a unique semantic class name to this loader from the fallback string alone. The code establishes a concrete generic three-column/CSV-style loader path for the RequiredCondition resource, but not the meaning of the columns or the final C++ table type.
- The adjacent 0x140CCE960 call is a different stack argument and is not the RequiredCondition path. It references a separate attendance-related fallback resource and must not be cited as the target loader.

### Revised conclusion

The exact RequiredCondition path is now proven to be supplied to 0x140CCFF80 as one of the resources processed by 0x140CE5200. This is the first concrete path-to-parser/loader edge, rather than a same-initializer coincidence. The loader's line/column processing is visible, but the semantic schema, output owner, successful table commit, CPropertyCollectiveRequiredConditionTable lifecycle, Type-3 descriptor construction, and 0x24-byte State Map record provider remain unresolved. Continue by tracing the output/context created by 0x140CCFF80 into the owner that consumes the parsed records, then connect that owner to the Type-3 descriptor and State Map writer. Do not infer Emblem ownership or Server persistence yet.

Binary evidence: /mnt/data/files/trgame_unpacked(1).exe, SHA-256 9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4. No production source, opcode mapping, SQL/schema/migration, runtime configuration or DB changed. No Build/runtime/Live Client test.


## 19. RequiredCondition loader output narrowed to an integer-keyed ordered tree; column semantics remain unresolved

A deeper pass through the body of `0x140CCFF80` and its two immediately invoked helpers identifies the shape of the parser's temporary output. This is a structural result only; it does not yet identify the RequiredCondition table's semantic columns or its final owning class.

- In the row-processing path, the loader extracts a token through `0x14008ECB0`, passes the resulting string to the imported conversion routine at IAT slot `0x141C67320`, and retains the returned 32-bit value as an ordered-tree comparison key. The exact imported symbol at that IAT slot has not yet been resolved, so this is described only as an integer-conversion result.
- The same insertion path allocates a `0x30`-byte node. It writes the converted 32-bit key at node `+0x1C`, copies a 64-bit floating-point value from the row's parsed temporary at `+0x20`, initializes the DWORD at `+0x28` to zero, initializes the three tree-link fields at `+0x00/+0x08/+0x10`, and inserts the node into the local ordered tree through `0x14002A880`. The tree walk compares the key at node `+0x1C`.
- The parser setup still uses the three-capture pattern `(.+?),(.+?),(.+?)`; this proves a three-field split pattern but does not prove that all three fields map one-to-one to the key, floating-point value, and auxiliary state, nor does it establish their names or domain meanings.
- The two helpers called immediately before the row-tree processing, `0x14008F9B0` and `0x1400D7BB0`, initialize/configure generic temporary resource-processing state. Their inspected bodies manipulate generic flags, counters, allocator-backed storage and reference-counted objects; neither body by itself names or constructs `CPropertyCollectiveRequiredConditionTable` or a Type-3 condition descriptor.
- The dispatcher `0x140CE5200` calls `0x140CCFF80` with the exact RequiredCondition path object as previously established. A false return branches to its common resource-initialization failure path; a true return allows the dispatcher to continue with subsequent resource loaders and setup steps. This confirms loader success is a gate in the larger initializer, but the inspected callsite does not expose a named semantic owner or a direct handoff to the Type-3 descriptor.

### Revised conclusion

The exact RequiredCondition file reaches a generic three-capture resource parser whose temporary output includes an integer-keyed ordered tree with a floating-point payload field. This is a stronger structural description than the prior generic CSV finding, but it is **not** a recovered RequiredCondition schema: column-to-field mapping, numeric conversion API identity, final table object, Type-3 descriptor construction, State Map source-record provider, Emblem ownership and Server persistence all remain unproven. Continue tracing the tree after the parser returns and identify the object/member that adopts or transforms it; do not implement server behavior from this generic row shape.

Binary evidence remains `/mnt/data/files/trgame_unpacked(1).exe`, SHA-256 `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`. No production source, opcode mapping, SQL/schema/migration, runtime configuration or DB changed. No Build/runtime/Live Client test.


## 20. Correction: the parser's integer conversion target is the CRT `atoi` import

The previously unresolved IAT target used by the row parser has now been resolved from the PE import tables of the same SHA-verified Client binary:

- IAT slot VA `0x141C67320` maps to import `atoi` from `api-ms-win-crt-convert-l1-1-0.dll` (hint 80). This is not an inferred symbol name; the slot was matched against the import descriptor's FirstThunk entries.
- The parser calls this slot at multiple token-processing sites, including `0x140CD13B1`. At that callsite, the returned EAX is copied to EBX and then written to the ordered-tree node's DWORD key at `+0x1C`.
- This resolves the conversion API for that key path: it is an `atoi`-style C-string-to-int conversion, not an unresolved generic numeric conversion. It does not resolve which source column the token represents in the RequiredCondition schema, nor whether the other fields are converted or interpreted the same way.
- Section 19's statement that the exact imported symbol remained unresolved is superseded by this section. The three-capture pattern, the integer-keyed tree, and the floating-point-sized node payload remain as previously described; their semantic column mapping is still unknown.

### Updated conclusion

The RequiredCondition parser's ordered-tree key is now proven to come from the Client CRT `atoi` import at IAT `0x141C67320`. This narrows the low-level conversion behavior but still does not identify the key's domain meaning, the other capture semantics, the final table owner, Type-3 descriptor creation, State Map record provider, Emblem ownership or Server persistence. No server implementation should be based on the `atoi` finding alone.


## 21. Type-3 condition caller reaches a TLS ordered-map predicate; do not conflate its map with RequiredCondition loader output

A caller-side trace now connects the previously observed Type-3 descriptor layout to an ordered-map-backed condition predicate:

- At `0x1411EFD0B`, the caller loads a DWORD from `[r12+0x1C]` and passes it to `0x140CB5A50`; RCX is the object at `[rsi+0x140]`. Immediately after, it calls `0x140CB5B50` with the same object and a pointer to a separate local descriptor/vector at `[rbp+0xB0]`.
- `0x140CB5A50` obtains the per-thread context through `0x1419708C0`, performs an ordered-tree lookup through `0x141970950` using the DWORD at `[object+0x1C]` as the tree key, and then scans an 8-byte-stride pair array returned by the lookup. For each pair it compares the first DWORD with the incoming candidate DWORD; on a match it derives the Boolean result from bit 31 of the pair's second DWORD. This is a concrete Client-side membership/flag predicate, not yet a semantic name for the pair fields.
- `0x140CB5B50` performs the same tree lookup using `[object+0x1C]`, iterates the descriptor's DWORD values, and calls `0x140CB5A50` for each candidate. Its caller at `0x1411EFD25` supplies a pointer to the local descriptor data. This establishes a nested check path around the same ordered-map-backed predicate.
- In the same caller, a later lookup follows an ordered-tree node's value pointer; when its descriptor kind at `+0x20` equals 3, it unwraps the child pointer at `+0xB0`. This is consistent with the already observed Type-3 descriptor convention, but it does not prove the semantic class name by itself.

### Critical offset distinction

The RequiredCondition path parser `0x140CCFF80` transfers its local ordered tree into the thread-local context subobject at `TLS+0xD0` (computed as returned context pointer +`0x98`+`0x38`). The Type-3 predicate `0x140CB5A50` instead calls the generic tree lookup with the context base itself; that lookup reads the tree root at `context+0x08`. These are distinct offsets and therefore cannot currently be claimed to be the same map. A neighboring resource parser `0x140CCFBF9` transfers another tree to `context+0xB8`; another parser near `0x140CC8F6D` writes to a separate context region near `context+0x88`. The Type-3 predicate's `context+0x08` tree producer remains to be identified.

### Revised conclusion

We now have a direct Client-side link from a Type-3 caller to an ordered-map-backed predicate and a detailed description of the predicate's pair scan. However, the tree used by that predicate is at `TLS+0x08`, not the `TLS+0xD0` tree populated by the exact RequiredCondition path loader. Do not merge these paths or label the map's pair fields until the producer of `TLS+0x08` and its resource path are proven. Emblem ownership, Type-3 class identity, server authority and persistence remain unproven.


## 22. Type-3 predicate context root initialized separately; nearby TLS map updater targets other members

A follow-up pass examined the context getter/initializer and the other direct callers of the ordered-tree lookup. This narrows the context+0x08 producer search but does not identify the data source.

- 0x1419708C0 obtains the context object through the TLS slot indexed at gs:[0x58] + 0x2C. On the initialization path it calls 0x1419705A0, then returns the context base at static address 0x142B665B0. Treat this as a TLS-mediated context accessor; the disassembly alone does not justify calling every embedded member independently thread-local.
- 0x1419705A0 allocates and initializes multiple independent red-black-tree sentinel roots, storing their pointers into consecutive context fields. In particular, the root pointer at context+0x08 is initialized as one of these tree roots. This proves the field's container initialization, not who populates its entries or which resource owns them.
- The Type-3 predicate lookup path (0x140CB5A50 / 0x141970950) reads that context+0x08 root. Other direct 0x141970950 callers include 0x140114A6C, 0x1401165AF, 0x14011AB3C, 0x1405C5261, 0x1411E6FDA, and 0x1412C0E8A; these are additional consumers/lookup sites, not yet a proven producer.
- A candidate nearby state-update path at 0x14195B18F calls 0x141972BD0 with the context base and two local map/vector descriptors. Inspection of 0x141972BD0 shows it rebuilds/merges the context members at +0x28 and +0x38; it does not write the +0x08 root used by the Type-3 predicate. Its associated helpers 0x141970A30 and 0x141970AC0 likewise inspect/update the +0x08 and +0x28/+0x38 members respectively, so their structures must remain distinct.
- The generic parser paths already identified still target +0x88, +0xB8, and +0xD0. No observed callsite in this pass transfers any of those local trees into context+0x08.

### Revised conclusion

The context+0x08 tree is a real, separately initialized ordered-map member used by the Type-3 predicate, not an alias of the RequiredCondition parser's +0xD0 tree or the nearby +0x28/+0x38 state maps. Its entry producer, resource path, row schema, and semantic owner remain unknown. Continue by classifying the other lookup callers and tracing the +0x08 member's insertion/write sites before making any RequiredCondition/Emblem connection. No Server implementation or SQL work is justified by this evidence alone.

Binary evidence: /mnt/data/files/trgame_unpacked(1).exe, SHA-256 9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4. No production source, opcode mapping, SQL/schema/migration, runtime configuration or DB changed. No Build/runtime/Live Client test.


## 23. The +0x08 map has a richer node payload and is cross-read by a context-map reconciliation routine

A further pass followed the helper that reads the Type-3 predicate's map and one of its higher-level callers.

- `0x141970A30` is a second lookup helper over the same `context+0x08` red-black tree. It searches by the supplied DWORD key, then copies three DWORD payload members from the matched node offsets `+0x28`, `+0x2C`, and `+0x30`; it also copies the node's vector range at `+0x38` into a caller-provided vector. This confirms the tree node contains more than the pair vector used by `0x140CB5A50`.
- `0x141971600` iterates entries in a separate context tree at `+0x28`, obtains each entry key, and calls `0x141970A30` against the `+0x08` tree. It then compares/uses the returned vector against another local vector and performs additional collection/merge work. This is a concrete cross-read from the `+0x28` map into the `+0x08` map, not evidence that the `+0x28` map populates `+0x08`.
- Caller `0x140CB5F28..0x140CB5FBA` first invokes `0x141972BD0` to rebuild the `+0x28`/`+0x38` context members, then calls `0x141971600`, and subsequently invokes `0x141972660` using a key at an object field `+0x1C`. This makes the ordering explicit: the observed updater handles the other maps before the cross-read routine consults `+0x08`; no write into the `+0x08` root is visible in this path.
- The payload structure now observed for a `+0x08` tree node is: ordered key at `+0x20`; three DWORD fields at `+0x28/+0x2C/+0x30`; a vector-like range at `+0x38` (begin/end stored in the usual adjacent pointer members). The Type-3 predicate's 8-byte pair scan is consistent with consuming elements from this vector, but the pair members' domain meanings remain unknown.
- Terminology correction: `0x1419708C0` is TLS-mediated and its initialization path returns a static context base at `0x142B665B0`. The current disassembly proves TLS-slot-mediated initialization/access, not that the returned context storage is a distinct per-thread allocation. Earlier references to the map as definitively per-thread should be read as “TLS-accessed context map” unless a separate per-thread allocation path is proven.

### Revised conclusion

The `context+0x08` map's node layout and one cross-map consumer are now better characterized. Its entries still have no proven resource producer, row schema, semantic table owner, or Emblem association. The `+0x28` map is demonstrably consulted by a routine that reads `+0x08`, but it is not demonstrated to be the producer of `+0x08`. Continue by tracing the actual insertion sites for the `+0x08` root and classifying callers of the shared lookup helpers. Do not implement Server or SQL behavior from these structures alone.

Binary evidence: `/mnt/data/files/trgame_unpacked(1).exe`, SHA-256 `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`. No production source, opcode mapping, SQL/schema/migration, runtime configuration or DB changed. No Build/runtime/Live Client test.


## 24. The Type-3 descriptor and TLS +0x08 predicate meet in the CharacterSlot item-info UI path

This pass classified a previously open direct lookup caller and followed the descriptor branch in the same routine.

- Function `0x1411E6EC0` obtains the TLS-accessed context through `0x1419708C0`, takes a pointer to an object member at `+0x1C`, and calls `0x141970950`. This is another direct consumer of the `context+0x08` tree used by `0x140CB5A50`; it is not a producer.
- Later in the same function, for each candidate DWORD, it searches a separate global ordered tree rooted at `0x14298A300`. The matched node's value pointer is at `+0x28`; if the descriptor kind at `+0x20` is 3, the code unwraps the child pointer at `+0xB0`. It then passes the unwrapped descriptor (or fallback pointer) into `0x1411E72F0` to construct a formatted item-info string. This is a concrete same-caller association between the TLS +0x08 membership lookup and a Type-3 descriptor lookup, while preserving that they are two different trees.
- The enclosing routine's GUI item-info construction includes the literal field name `EmblemRank` at `0x141EF5338` (also referenced from `0x1411E7EC9` and `0x1411EA7E4`) and the surrounding CharacterSlot item-info resource strings. This places the combined predicate/Type-3-descriptor path inside an item-info UI flow that includes an EmblemRank field. It is useful Emblem-adjacent evidence, but it does not prove that the `context+0x08` tree itself stores Emblem ranks or that every Type-3 descriptor is an Emblem condition.
- Another lookup consumer, `0x1401149D0`, also uses `context+0x08` with an object member at `+0x1C`; after a match it resolves an item/config record through `0x140CC5800` and a callback. This reinforces that the tree is a shared condition/membership lookup used by more than one UI/client path, but the node vector pair semantics remain unknown.
- The static cleanup routine at `0x141C5D55E` reads the global root pointer at `0x142B665B8`, obtains its right-child/root member, calls `0x141973DC0` to clear the tree, then frees the 0x50-byte sentinel allocation. This independently confirms the +0x08 tree is a 0x50-byte-rooted tree member. It is teardown evidence, not a population path.
- `0x14298A300` is read by many additional functions across the Client; this pass did not establish its owning loader or prove that it is the State Map writer's output. Do not conflate it with the TLS-accessed `context+0x08` tree.

### Revised conclusion

We now have a direct same-function data-flow from the `context+0x08` membership lookup to a separate Type-3 descriptor lookup and formatter in the CharacterSlot item-info UI routine, whose GUI construction also contains the `EmblemRank` field. This narrows the investigation toward Emblem-adjacent item-info/condition presentation. It remains Client-only correlation: no exact Emblem table row-to-map producer, semantic pair names, Server authority, or persistence path is proven. Continue tracing the insertion path for `context+0x08`, the owner/loader of `0x14298A300`, and the call chain that supplies the item-info object. No Server or SQL implementation is justified yet.

Binary evidence: `/mnt/data/files/trgame_unpacked(1).exe`, SHA-256 `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`. No production source, opcode mapping, SQL/schema/migration, runtime configuration or DB changed. No Build/runtime/Live Client test.


## 25. A second global-registry consumer adopts Type-3 child descriptors into a Client object

The global tree at `0x14298A300` was followed into another consumer to characterize what its `+0x28` value is used for.

- In caller `0x1400C635A`, a DWORD is selected from a client-side record/vector and used to search the global tree rooted at `0x14298A300`. If a node matches, its value pointer at `+0x28` is passed with a target Client object to `0x1416FA9F0`.
- `0x1416FA9F0` stores that supplied value pointer at target object `+0x400`, then obtains a secondary object via `0x140031CD0`. It searches the secondary object's ordered tree at `+0x20`, keyed by `[suppliedValue+0x1C]`. The matched node's value pointer at `+0x28` is checked for descriptor kind `+0x20 == 3`; on that case the child pointer at `+0xB0` is unwrapped. The resulting descriptor pointer is stored on the target object at `+0x3F8`, and the routine calls `0x1416FB630` to continue applying/updating the object state.
- This is a second concrete consumer-side Type-3 descriptor adoption path associated with the global registry at `0x14298A300`. It shows the Type-3 descriptor is not only formatted in the CharacterSlot item-info UI path; another Client object update path stores it into object state. It still does not identify the table loader, prove that this global tree is the `0x141602530` State Map, or establish the source of the TLS `context+0x08` membership vector.
- The `0x1416FA9F0` path does not call `0x140CB5A50` and does not populate `context+0x08`; keep the descriptor adoption chain distinct from the membership predicate chain. The common Type-3 descriptor convention is evidence of shared representation, not proof of a shared source table.

### Revised conclusion

The Type-3 descriptor representation now has two separate consumer traces: CharacterSlot item-info formatting (`0x1411E6EC0` -> `0x1411E72F0`) and Client object-state adoption (`0x1400C635A` -> `0x1416FA9F0` -> `0x1416FB630`). Both consult the global tree rooted at `0x14298A300` and recognize kind 3 / child `+0xB0`. This materially narrows the Type-3 consumer side. The producer of the global registry, its resource/table schema, its relation to the Type155 `0x24`-byte state records, and the separate TLS `context+0x08` map producer remain unproven. No production Server or SQL work is justified yet.

Binary evidence: `/mnt/data/files/trgame_unpacked(1).exe`, SHA-256 `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`. No production source, opcode mapping, SQL/schema/migration, runtime configuration or DB changed. No Build/runtime/Live Client test.


## 26. Global Type-3 registry consumer reaches the recursive condition evaluator

A further consumer establishes a direct edge from the global ordered tree at `0x14298A300` to the recursive condition evaluator already studied for Type155:

- Caller `0x14115D798` invokes `0x140589830` with the object stored at manager field `+0xAD78`. The caller lazily creates that object through `0x140585CB0` when the field is null; immediately beforehand it also invokes `0x140589530` with `-1`.
- In `0x140589830`, a local ordered tree is traversed. For each local node, the DWORD at node `+0x1C` is used as the key in the global tree rooted at `0x14298A300`. The matched global node's value pointer is read at `+0x28`; kind `+0x20 == 3` unwraps its child at `+0xB0`.
- The resulting descriptor is passed to `0x140CB7B10`, the recursive condition-node evaluator. If the evaluator returns true, the routine takes the success path; otherwise it continues traversing and eventually emits a failure diagnostic.
- This is a stronger bridge between the global Type-3 descriptor registry and condition evaluation than the previously traced UI/adoption consumers. It proves that at least one global-registry Type-3 descriptor is used as an evaluator input. It does **not** prove that the global tree is populated from Type155's 0x24-byte source records, that it is the State Map written by `0x141602530`, or that its descriptor semantics are Emblem-specific.
- A full static xref scan found numerous direct readers of `0x14298A300`; the direct global-address references observed in those consumers are loads/comparisons, not an identified store/insertion site. The global tree's population/loader remains unresolved.

## 27. Collective-attribute resource paths are initialized together

Re-examining the static resource initializer around `0x141908003` shows three separate Client resource-path string objects initialized in the same routine:

- `script\\ClientItemInfo\\EssenCollectiveRequiredCondition.txt` (length `0x3A`)
- `script\\ClientItemInfo\\EssenCollectiveAttr.txt` (length `0x2D`)
- `script\\ClientItemInfo\\ScriptCollectiveAttrConditionDesc.txt` (length `0x3B`)

Each is constructed through `0x140029AF0`; the initializer then proceeds through the resource-dispatch path previously traced for RequiredCondition. This establishes that the three named Client resources participate in one initialization sequence, but it does not establish that they share one parser, one output tree, or that any of them directly populates `0x14298A300` or TLS context `+0x08`. Keep the RequiredCondition parser's TLS outputs at `+0x88`, `+0xB8`, and `+0xD0` distinct until a concrete data-flow edge proves otherwise.

### Updated conclusion

There is now a proven consumer-side path from a global Type-3 descriptor (`0x14298A300`) into `0x140CB7B10`, plus a confirmed initialization cluster for the three CollectiveAttr/RequiredCondition Client resources. This narrows the next task to identifying which parser/resource populates the global registry and whether that loader has any concrete connection to the Type155 State Map writer or the separate TLS context `+0x08) membership map. No Server authority, persistence, or SQL schema can yet be inferred.

Binary evidence: `/mnt/data/files/trgame_unpacked(1).exe`, SHA-256 `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`. No production source, opcode mapping, SQL/schema/migration, runtime configuration or DB changed. No Build/runtime/Live Client test.


## 28. The three Collective resources dispatch to distinct parser entrypoints

The initialization frame at `0x141908003` was followed through the dispatcher call `0x140CE5200` to resolve which parser receives each path. The local string objects are passed as pointers in the dispatch descriptor; the dispatcher invokes separate functions for each field:

| Client resource path | Caller local object | Dispatcher field | Parser entrypoint | Parser signature evidence |
|---|---:|---:|---:|---|
| `ScriptCollectiveAttrConditionDesc.txt` | `[rsp+0x3C8]` | `[rbp+0xA0]` | `0x140CCD270` | 3-column regex at `0x141CD19C8`; diagnostic/header `[columnNum Max Over]` at `0x141CD19E0` |
| `EssenCollectiveAttr.txt` | `[rsp+0x3E8]` | `[rbp+0xA8]` | `0x140CCDFB0` | 2-column regex at `0x141CD18F8` |
| `EssenCollectiveRequiredCondition.txt` | `[rsp+0x408]` | `[rbp+0xC0]` | `0x140CCFF80` | 3-column regex at `0x141CD19C8`; diagnostic/header `[columnNum Max Over]` at `0x141CD19E0` |

This corrects an important possible over-grouping: although the paths are initialized together, they do **not** all enter the same parser. `EssenCollectiveAttr.txt` is handled by a distinct parser using a two-column pattern; the description and required-condition resources enter separate parser functions using the three-column pattern. The three-column pattern and header are shared by the latter two, but that alone does not prove identical record schema or output destination.

The dispatcher call order also shows these are separate stages within one bulk resource-init routine, not a single combined parse. Static inspection of the parser bodies so far has not established a direct write to global tree `0x14298A300` or the TLS-accessed context `+0x08` root. Their temporary trees and TLS parser outputs must remain distinct until a concrete transfer/insertion edge is found.

### Updated conclusion

The likely loader investigation can now be split accurately: trace `0x140CCD270` for ScriptCollectiveAttrConditionDesc, `0x140CCDFB0` for EssenCollectiveAttr, and `0x140CCFF80` for EssenCollectiveRequiredCondition independently. The common initialization wrapper is `0x140CE5200`; it is a dispatcher, not evidence that these resource tables share one output registry. No proven connection yet to Type155's 0x24-byte State Map source records, global registry population, or TLS context `+0x08).

Binary evidence: `/mnt/data/files/trgame_unpacked(1).exe`, SHA-256 `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`. No production source, opcode mapping, SQL/schema/migration, runtime configuration or DB changed. No Build/runtime/Live Client test.


## 29. Collective parser outputs: EssenCollectiveAttr builds an object-owned keyed three-slot table

The parser bodies were followed beyond their regex setup to identify concrete output writes. This establishes resource-local data structures, but still does not identify the producer of the global Type-3 registry at `0x14298A300`.

### EssenCollectiveAttr.txt — parser `0x140CCDFB0`

- The bulk dispatcher `0x140CE5200` invokes this parser with the shared resource-loader object in RCX and the path/string descriptor in RDX. The parser preserves that object in R13.
- After splitting each row with the two-column regex at `0x141CD18F8`, it converts both fields through the CRT `atoi` IAT at `0x141C67320`.
- The first integer is decomposed: for a positive value, integer division by 10 becomes the ordered-tree key; the remainder modulo 10 selects a one-based slot. For a non-positive value, the code uses the fallback key held in R14D.
- It calls `0x1403CA410` with the address of loader-object member `R13+0x80` and the computed key. The helper searches/inserts an ordered-tree node (40h-byte allocation; key at node +0x20; payload begins at +0x28) and returns the payload address.
- It calls `0x140220060` to ensure the payload vector has three 8-byte elements, then writes the second parsed integer into the selected slot at `vector_begin + (abs(first_integer) % 10 - 1) * 8`. The selected index is bounds-checked against the vector length before the write.
- Therefore, the proven output shape is an object-owned ordered map from a derived integer key to a three-element integer vector, populated by the two-column resource parser. This is structural evidence only; do not assign domain names to the key/slots or infer that this is the Type155/Emblem registry.

### ScriptCollectiveAttrConditionDesc.txt — parser `0x140CCD270`

- The same dispatcher passes the same loader object as RCX. This parser uses its own three-column regex and its own local parsing/temporary structures.
- In the later row-processing path, it looks up the integer key R14D in an ordered tree reached indirectly through loader-object member `[R13+0x20]`. A matched node's payload pointer at +0x28 is advanced by `0x118`; the parsed integer in EBX is then passed by address to helper `0x140048940` for insertion/update.
- This is a separate object member and update path from EssenCollectiveAttr's `R13+0x80` map. It does not establish a direct write to `0x14298A300`, TLS context +0x08, or the Type155 0x24-byte State Map records. The exact payload type and three source-column semantics remain unresolved.

### Boundary of the finding

The two parsers are now distinguished not only by their regex widths but by their output destinations and write patterns: EssenCollectiveAttr populates the loader object's +0x80 keyed three-slot table; ScriptCollectiveAttrConditionDesc consults the loader object's +0x20 tree and updates a nested payload field. No direct handoff from either member to the global tree `0x14298A300` was observed in these function bodies. Continue tracing consumers of loader-object +0x20/+0x80 and the separate RequiredCondition parser outputs before connecting any of them to Type155.

Binary evidence: `/mnt/data/files/trgame_unpacked(1).exe`, SHA-256 `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`. No production Server source, opcode mapping, SQL/schema/migration, runtime configuration or DB changed. No Build/runtime/packet/Live Client test.


## 30. A separate Emblem-specific mission resource has its own two manager indexes

The Client has a distinct Emblem resource path, separate from the CollectiveAttr/RequiredCondition group:

- Resource: `script/mission/EssenEmblemMissionInfo.txt` (string at `0x141ECCB60`).
- Loader: `0x141045E60`, invoked from the Emblem-manager initialization routine at `0x141043D0E`.
- The enclosing initializer `0x141043B80` creates ordered-tree sentinels in object fields +0xD0 and +0xE0 before calling the loader. Nearby diagnostics include `CTREmblemManager::loadEmblemMissionInfoFile...`, identifying the owner family.

### Parser data flow

- The loader tokenizes each row and checks that the token vector contains exactly seven elements (the byte-range length is divided by the 0x18-byte token stride and compared with 7). Its regex object is initialized from the pattern at `0x141E80FD8`; the pattern itself has four capture groups, so do not mistake the regex capture count for the later row-token count.
- Several fields are converted through the CRT `atoi` IAT at `0x141C67320`.
- The parsed DWORD in EBX is used as the key in the ordered tree at manager +0xD0. New nodes are 0x40 bytes; key is stored at +0x20 and the parsed payload copied into +0x28 (16 bytes) and +0x38 (8 bytes), giving a 24-byte payload adjacent to the key.
- A second index is built in manager +0xE0: helper `0x1403CA410` receives the address of +0xE0 and the DWORD at local +0x54 as its key; the returned payload is passed to `0x140048940` with the DWORD at local +0x50. The helper is the same generic find/insert ordered-tree routine previously identified in the EssenCollectiveAttr parser, but the owning object and destination tree are different.

### Boundary of the finding

This proves that the Client's Emblem mission-info loader maintains two manager-owned ordered indexes. It does not yet identify the semantic names of the seven fields or either key, and it does not prove a path from these indexes to the Type155 State Map writer `0x141602530`, global Type-3 registry `0x14298A300`, TLS context +0x08, or recursive evaluator `0x140CB7B10`. The Emblem mission resource should therefore be investigated as a separate candidate source, not merged with the CollectiveAttr parsers merely because both use integer-keyed trees.

Binary evidence: `/mnt/data/files/trgame_unpacked(1).exe`, SHA-256 `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`. No production Server source, opcode mapping, SQL/schema/migration, runtime configuration or DB changed. No Build/runtime/packet/Live Client test.


## 31. Emblem manager +0xE0 and +0xD0 indexes feed a recursive condition-evaluation path

This section records a concrete consumer-side chain from the Emblem mission resource indexes to the Client's recursive condition evaluator. It is stronger than the earlier resource-only evidence, but still does not identify every field's domain meaning.

### Index-to-index flow

- `0x141048740` receives the Emblem manager object in RCX and an identifier in EDX. It searches the manager's +0xE0 ordered tree using that identifier. The matched node's payload at +0x28 is copied as a DWORD vector through `0x1400F6410`.
- It iterates the vector and calls `0x1410477D0(manager, id)` for each DWORD. That helper searches the manager's +0xD0 ordered tree and returns the matched payload at node +0x28. Therefore the +0xE0 index values are used as lookup keys into the +0xD0 index populated by `0x141045E60`.
- In the branch where the +0xD0 payload has DWORD `0xFFFFFFFF` at +0x0C, the consumer follows payload +0x10 to an object and reads its +0x98 vector of DWORD IDs. Each nested ID is resolved through a further Client-side index. The matched record is checked for kind `0x0C`; its DWORD at +0x10 is then passed to `0x141047460` with the Emblem manager.

### Descriptor resolution and evaluator

- `0x141047460(manager, candidate)` searches the manager's +0x10 ordered tree by the candidate DWORD. If found, it reads the tree payload at +0x28 and extracts a secondary key at payload +0x3C.
- It obtains a secondary object through `0x140031CD0`, searches that object's ordered tree at +0x20 with the secondary key, and reads the matched node's value pointer at +0x28.
- When that value has descriptor kind DWORD +0x20 equal to 3, the helper unwraps the child pointer at +0xB0 and tail-jumps to `0x140CB7B10`, the previously identified recursive condition-node evaluator. If lookup/descriptor resolution fails, the helper returns false.
- Caller `0x141041A50` obtains the manager via singleton accessor `0x141043A30`, invokes `0x141047460` using an ID at caller object +0xA0, and later invokes `0x141048740` with that same ID. This confirms these helpers are used in the Emblem-manager operation path.

### What is and is not established

Established: the Client Emblem manager's +0xE0 vector index can drive +0xD0 mission-record lookups, which can lead through a nested ID/index chain to a Type-3 descriptor and the recursive condition evaluator. This is a concrete source-to-consumer chain within the Emblem manager family.

Not established: semantic names for the IDs, vector elements, sentinel record, or nested fields; whether every Emblem mission row follows this branch; any direct connection to global Type-3 registry `0x14298A300`; any direct connection to TLS context +0x08; or any connection to the 0x24-byte Type155 State Map source records / writer `0x141602530`. The descriptor in this path is retrieved from the secondary object's +0x20 tree, which must remain distinct from the global registry unless a further dataflow edge is proven.

Binary evidence: `/mnt/data/files/trgame_unpacked(1).exe`, SHA-256 `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`. No production Server source, opcode mapping, SQL/schema/migration, runtime configuration or DB changed. No Build/runtime/packet/Live Client test.

## 32. Emblem mission rows: the +0xE0 index is keyed by one parsed field and stores +0xD0 record IDs

A second pass through the complete loader 0x141045E60 and the Emblem consumers resolves the relationship between the two indexes more precisely.

### Parsed fields and index construction

- The loader requires exactly seven row tokens. It converts four token positions through CRT atoi: token index 3 is stored in local [rsp+0x50]; token index 4 in [rsp+0x58]; token index 5 in [rsp+0x54]; and token index 6 in [rsp+0x5C].
- The +0xD0 tree is keyed by token index 3 ([rsp+0x50]). Its 24-byte payload begins at node +0x28 and receives the four parsed DWORDs in this in-memory order: token 3 at payload +0x00, token 5 at +0x04, token 4 at +0x08, and token 6 at +0x0C. The following QWORD at payload +0x10 is initialized from a separate local value; its later runtime population is described below. The domain names of these columns remain unknown.
- The +0xE0 tree is keyed by token index 5 ([rsp+0x54]). 0x1403CA410 finds/inserts that key, and 0x140048940 appends token index 3 ([rsp+0x50]) to the associated DWORD vector.
- Therefore the proven relation is token-5 value -> vector of token-3 IDs, and each vector ID is a key into the same manager's +0xD0 tree. This is the concrete meaning of the +0xE0-to-+0xD0 index edge at the structural level; it is not yet a semantic label such as category, mission group, or emblem ID.

### Special payload state and runtime pointer

- 0x1410477D0 returns the +0xD0 payload. If payload +0x10 is null while payload +0x00 is nonzero, it resolves a pointer through 0x141722140 and 0x141726D80, then stores that pointer at payload +0x10. Thus payload +0x10 is a runtime-resolved pointer field, not another directly parsed integer column.
- Consumer 0x141048740 iterates the +0xE0 vector and resolves each token-3 ID through +0xD0. It branches on payload +0x0C (the parsed token-6 DWORD):
  - 0xFFFFFFFF: follows the runtime pointer at payload +0x10, reads the pointed object's +0x98 DWORD vector, and resolves those nested IDs through another Client manager/index chain. A nested record is accepted only when its kind DWORD at +0x08 is 0x0C; its DWORD at +0x10 is then passed to 0x141047460, which can reach the Type-3 descriptor and recursive evaluator.
  - 1: adjusts the local vector-count threshold before the routine continues.
  - Other values: the routine performs an additional lookup in a separate Client manager tree and counts successful matches before deciding its Boolean result.
- A related predicate at 0x1410481F0 also uses the +0xD0 payload: payload +0x0C equal to zero returns true immediately; otherwise it uses payload +0x04 (the parsed token-5 value) to find the corresponding +0xE0 vector and checks its referenced +0xD0 records against a separate manager tree, including a record-state comparison at node +0x30 == 2. This is further evidence that the four parsed values control distinct branches, but their domain labels are still not proven.

### Updated boundary

The loader and consumers now establish the following structural schema: token 3 is the +0xD0 record key; token 5 groups token-3 IDs in +0xE0; token 4 and token 6 are additional per-record values; and payload +0x10 is lazily resolved runtime state. Token indices 0–2 have not been assigned semantics by this pass. The special token-6 value 0xFFFFFFFF selects a nested-object/vector path that eventually reaches the Type-3 evaluator.

This still does not prove the text-column names, the exact business meaning of the IDs or flags, a connection to global Type-3 registry 0x14298A300, TLS context +0x08, or Type155's 0x24-byte State Map records / writer 0x141602530. No Server or SQL changes are justified yet.

Binary evidence: /mnt/data/files/trgame_unpacked(1).exe, SHA-256 9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4. Static disassembly only; no Build/runtime/packet/Live Client test.
## 33. Type-3 is a descriptor wrapper; the recursive evaluator dispatches on the unwrapped node's own kind

To avoid conflating descriptor kind 3 with a condition-node type, the entry of recursive evaluator 0x140CB7B10 was re-disassembled after tracing the Emblem call chain.

- The Emblem helper 0x141047460 checks the secondary-tree value's DWORD at +0x20. When it equals 3, it replaces the value pointer with its child pointer at +0xB0 and tail-jumps to 0x140CB7B10. Thus the value 3 identifies a wrapper/descriptor representation at this boundary; it is not, by itself, proof that the evaluator is processing a condition node whose type code is 3.
- At evaluator entry, the actual node kind is read from [node+0x20]. One explicit branch is kind 4: it treats [node+0xD0, node+0xD8) as an array of child pointers and recursively evaluates each non-null child.
- In the kind-4 branch, a recursively successful child is additionally checked at child +0x56. A zero byte there causes the parent evaluator to return true immediately; otherwise iteration continues. If no child satisfies that combined test, the branch returns false. This is the exact observed short-circuit behavior; do not rename it AND/OR or assign the byte a negation meaning without more evidence.
- For non-kind-4 nodes, the function follows other paths involving node +0x138, a 0x438 discriminator, secondary ordered-tree lookups, and shared state helpers. The complete semantic mapping of those node kinds remains unresolved; this pass does not assign names to them.

### Updated interpretation

The proven Emblem route resolves a kind-3 descriptor wrapper, unwraps +0xB0, then enters a recursive evaluator that dispatches on the unwrapped node's +0x20 value. Kind 4 is a recursive child-container form with a per-child +0x56 gate. This distinction is important for future Type155 work: descriptor kind 3, evaluator node kind 4, and Type155's external condition-type identifiers must remain separate namespaces unless a concrete mapping is found.

Binary evidence: /mnt/data/files/trgame_unpacked(1).exe, SHA-256 9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4. Static disassembly only; no Build/runtime/packet/Live Client test.
## 34. State Map writer input is a separate 0x24-byte record collection grouped by DWORD +0x06

A focused re-disassembly of 0x141602530 and its builder 0x141287BB0 clarifies the exact record transformation used by the per-condition-type state map.

### Writer dispatch and per-type slot selection

- 0x141602530 receives the condition-type value in DX and a source-vector pointer in R8. It obtains the shared state context through 0x1412887B0, resets the selected type map through 0x141288DA0, and then calls 0x141287BB0 to rebuild the selected slot from the supplied source vector.
- For condition types 55–200, the slot address is computed as shared-context base + type * 0x30. For types 201–222, the storage region at base +0xA78 is indexed by (type - 201) * 0x30, while the rebuild destination is normalized to slot (type - 146), i.e. slots 55–76. This confirms Type155 is within the direct 55–200 range; it is not in the 201–222 normalization branch.
- The function pointer for 0x141602530 is present at entry 20 (byte offset +0xA0) in the contiguous pointer array beginning at 0x141F52960. No direct CALL xref to this target was found in the code scan; the exact dispatcher/owner and the producer of R8 remain unresolved. Do not label the array a vtable or assign a class name without RTTI/constructor evidence.

### Builder 0x141287BB0: source-record grouping

- The builder copies the supplied source vector into the selected slot's record vector. The loop advances source records by exactly 0x24 bytes, so the input element stride is 36 bytes.
- For each record, it reads an unaligned DWORD key at record +0x06. It allocates a 0x30-byte ordered-tree node, stores that key at node +0x20, and stores the record's index in the copied vector at node +0x28. The slot therefore contains both the original 0x24-byte record vector and an ordered index from key (+0x06) to record index.
- Duplicate-key handling is delegated to 0x141287D80/0x1412878E0. The helper also reads a DWORD at record +0x1A and uses its positive/non-positive state to select the record-copy/update path. This is a structural field observation only; do not call it a count/threshold until the record schema is identified.
- The map builder does not unwrap Type-3 descriptors or directly invoke the recursive condition evaluator in the examined path. It is a per-type index over opaque 0x24-byte records.

### Relationship to the Emblem mission resource

The Emblem mission loader 0x141045E60 constructs a separate manager-owned +0xD0 index from a 24-byte parsed payload and a +0xE0 token-5-to-token-3-ID vector. The State Map builder instead consumes 36-byte records and indexes them by DWORD +0x06. No conversion, shared owner, shared vector, or call edge connecting those two structures has been identified. Their similar use of ordered trees is not sufficient to merge them.

### Updated boundary

We now know the State Map's input record stride, key offset, index-node value, per-type slot arithmetic, and the separation from the Emblem mission loader's 24-byte payload. The missing edge is upstream: identify the owner/dispatcher that selects pointer-array entry 20 and supplies the R8 record vector for Type155, then compare the resulting records with the Emblem/Type-3 descriptor source. Until that is established, no Server or SQL implementation should be inferred.

Binary evidence: /mnt/data/files/trgame_unpacked(1).exe, SHA-256 9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4. Static disassembly only; no Build/runtime/packet/Live Client test.
## 35. Recursive condition evaluation reads and mutates the same per-type State Map built by 0x141602530

The remaining evaluator-to-State-Map edge is now confirmed by following the helper calls rather than relying only on their shared TLS/context access.

### Descriptor fields become State Map type and key

- In the qualifying non-kind-4 leaf path of 0x140CB7B10 (node +0x138 is null, node +0x4C is not positive, and WORD[node+0x02] is not 0xC8), the evaluator calls 0x1412889F0 with the shared state context and DWORD[node+0x1C].
- 0x1412889F0 obtains the secondary object through 0x140031CD0, searches its +0x20 ordered tree using that DWORD, and reads the matched value. If its kind at +0x20 is 3, it unwraps child +0xB0. It then forwards WORD[descriptor+0x00] and DWORD[descriptor+0x1C] to 0x141288820.
- 0x141288820 treats WORD[descriptor+0x00] as the condition-type selector and DWORD[descriptor+0x1C] as the record key. It resolves the corresponding Type-3 descriptor from the same secondary-object +0x20 tree, selects the per-type State Map slot, and calls 0x141287860 to find the record by key.
- 0x141287860 resolves the ordered-tree node's +0x28 value as an index into the slot's 0x24-byte record vector and returns the matching record pointer. This ties the builder's map key at record +0x06 to the evaluator's descriptor-derived key.

### State Map record mutation and read paths

- 0x141288820 updates the matched 0x24-byte record. Depending on descriptor bytes +0x55, +0x56, and +0x8A, it may clear record byte +0x22, decrement DWORD[record+0x1A] with a floor at zero, or take the fallback update path through 0x1412879D0. These are observed field operations; the business meanings of the flags/counter remain unnamed.
- 0x141288B00 uses the same condition-type/key slot calculation and the same +0x20 secondary descriptor tree. It looks up the State Map record and, on one branch, returns whether DWORD[record+0x1A] is positive; alternate branches consult the shared-context indexes at +0xE70/+0xE78 and +0xE88.
- Evaluator call sites at 0x140CB7DB8, 0x140CB7E6E, 0x140CB7F39, and related paths pass descriptor WORD[0] and DWORD[+0x1C] into these helpers. Thus the evaluator both reads and mutates the per-type State Map through Type-3 descriptors.

### Exact relationship to Emblem and Type155

The Emblem path 0x141047460 resolves a Type-3 descriptor from the secondary object's +0x20 tree and enters 0x140CB7B10. The evaluator's qualifying leaf/child paths then resolve descriptor-derived condition type and record key through 0x1412889F0/0x141288B00 and mutate/read the per-type State Map through 0x141288820. This establishes an Emblem-to-evaluator-to-State-Map dataflow, not merely a shared helper coincidence.

For Type155 specifically, the State Map writer maps type 155 to the direct slot base + 155*0x30 (not the 201–222 normalized range). If a descriptor reached by the Emblem evaluator has WORD[0] == 155, its DWORD[+0x1C] selects the corresponding record by record DWORD[+0x06]. The static trace establishes this conditional routing, but it does not yet prove that a particular Emblem row or live Emblem action actually supplies type 155.

### Remaining gap

The upstream producer that supplies R8 to 0x141602530 is still unresolved; the function is present at pointer-array entry 20/+0xA0 at 0x141F52960, with no direct CALL xref identified. We have proven the consumer-side Emblem → evaluator → State Map relationship and the State Map record key/mutation fields, but not yet which resource/network input populates Type155 records or whether the Emblem resource contributes those exact records.

Binary evidence: /mnt/data/files/trgame_unpacked(1).exe, SHA-256 9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4. Static disassembly only; no Build/runtime/packet/Live Client test.
## 36. A sibling dispatch entry processes individual 0x24 State Map records through the same Type-3 descriptor tree

Further inspection of the same pointer array shows entry 22 (byte offset +0xB0 from 0x141F52960) targets 0x141602EC0. This routine provides a second path into the per-type State Map and clarifies the record-to-descriptor relationship.

- 0x141602EC0 receives a record pointer in RDX and retains it in RSI. It requires DWORD[record+0x06] to be positive, obtains the secondary object via 0x140031CD0, and searches that object's +0x20 ordered tree using the same DWORD[record+0x06] key.
- The matched tree value is checked for descriptor kind DWORD +0x20 == 3; if so, the routine unwraps child +0xB0. It then reads a string-like field at descriptor +0x28 and passes it with DWORD[record+0x1A] to 0x1418D90D0. The string's semantic meaning is not yet identified.
- The routine obtains the shared State Map context via 0x1412887B0, reads WORD[record+0x00] as the condition type, computes the same per-type slot rule (201–222 normalized to 55–76; other types direct), and calls 0x141287D80 with the slot and original record. That helper indexes by DWORD[record+0x06] and inserts/copies the full 0x24-byte record into the slot's record vector/index.
- Later branches inspect record DWORD +0x1A, byte +0x22, and WORD +0x02, and may resolve an associated item/config record through 0x140CC5800. These fields are observed but their business semantics remain unnamed.
- This routine is at pointer-array entry 22, while batch rebuild routine 0x141602530 is entry 20. Both are in the same contiguous function-pointer array and use the same shared State Map context, record key offset +0x06, and 0x24-byte record format. This strongly supports a common record schema, but the exact dispatcher/owner and the source of the batch vector passed in R8 to 0x141602530 remain unlocated.

### Emblem relationship strengthened

0x141602EC0 and Emblem helper 0x141047460 both obtain the secondary object through 0x140031CD0 and query its +0x20 ordered tree, with the same kind-3 / child +0xB0 descriptor convention. The State Map record's DWORD +0x06 is therefore a key into the same descriptor registry family that Emblem uses to resolve conditions. Combined with Section 35, the proven chain is: Type155-capable 0x24 record (WORD +0 type selector, DWORD +6 descriptor key) -> secondary Type-3 descriptor -> per-type State Map; Emblem mission path -> secondary Type-3 descriptor -> recursive evaluator -> per-type State Map.

This does not prove that a specific Emblem mission row creates or supplies a Type155 record, nor does it identify the upstream resource/network producer. No Server or SQL changes are justified.

Binary evidence: /mnt/data/files/trgame_unpacked(1).exe, SHA-256 9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4. Static disassembly only; no Build/runtime/packet/Live Client test.
## 37. The shared Type-3 tree is CClientItemList member +0x20; earlier separation from the global registry is corrected

The accessor 0x140031CD0 and initializer 0x140CBDAA0 were followed through their object initialization and RTTI metadata. This resolves the owner of the tree used by both Emblem and State Map paths.

- 0x140031CD0 is a TLS-mediated lazy accessor. It returns object base 0x14298A2E0; when its initialization guard is not ready, it invokes 0x140CBDAA0 and then returns that same static object address. This does not establish a separate per-thread object allocation.
- Initializer 0x140CBDAA0 writes vftable pointer 0x141E80C70 at object +0x00 and initializes multiple ordered-tree sentinels. The first tree root is stored at object +0x20, i.e. global root pointer 0x14298A300. It allocates a 0x30-byte sentinel and initializes its left/right/parent links and sentinel flag. Sibling roots are initialized at +0x30, +0x40, +0x50, and further object offsets.
- The vftable's preceding Complete Object Locator resolves its TypeDescriptor name to `CClientItemList`. Therefore 0x14298A300 is specifically the +0x20 ordered-tree member of the `CClientItemList` singleton, not an unrelated tree owned by an unnamed secondary object.
- CClientItemList vtable methods corroborate the member layout: 0x140CC5180 searches member +0x20 and, for kind-3 values, unwraps +0xB0 before reading a bit at descriptor +0x98. Another method path at 0x140CBCE0E obtains the singleton through 0x140031CD0, resolves a record through 0x140CC5800, invokes 0x140CB7B10, and evaluates the result against a stored threshold. These are consumer methods; they do not identify the +0x20 tree's population routine.

### Correction to earlier boundaries

Sections 31–36 correctly identified the Emblem and State Map lookups as using the secondary object's +0x20 tree, but left open whether that tree was the global registry at 0x14298A300. This section resolves that question: **they are the same tree**. Emblem helper 0x141047460, State Map helpers 0x141288820/0x1412889F0/0x141288B00, and individual record processor 0x141602EC0 all use 0x140031CD0 and therefore query the CClientItemList +0x20 / 0x14298A300 tree.

The separate TLS context returned by 0x1419708C0 (context base 0x142B665B0, member +0x08) remains a different data structure. It must not be conflated with CClientItemList +0x20.

The CClientItemList +0x20 tree's sentinel initialization is now proven, but its actual data population/loader is still unresolved. The RequiredCondition parser's TLS outputs at +0x88/+0xB8/+0xD0 are not proven to populate this tree. Do not assign CPropertyCollectiveRequiredConditionTable as the owner: RTTI for the initialized object identifies CClientItemList.

Binary evidence: /mnt/data/files/trgame_unpacked(1).exe, SHA-256 9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4. Static disassembly and RTTI inspection only; no Build/runtime/packet/Live Client test.


## 38. The named CClientItemList _loadItemDesc path is not proven to populate the global Type-3 registry

The global registry owner is known from Section 37, but its writer remains the key upstream gap. This pass followed a plausible candidate: the function containing the diagnostic string `CClientItemList::_loadItemDesc duplication!!! itemNum=[%d]`.

### Function identification and local data structures

- The diagnostic string is referenced at `0x140CC338A` inside function `0x140CC1520`; the PE exception-function table gives the extent `0x140CC1520..0x140CC342E`.
- At entry, RCX is saved as R13 and RDX as RBX. The routine parses the supplied input and uses nested ordered trees associated with its own object at `R13+0x30`, together with temporary stack-local trees.
- The inspected body allocates and links local tree nodes and calls `0x14002A880` with a local tree pointer. Other record/tree helper calls include `0x140CE75B0`, `0x140CE76E0`, and `0x140CE9030`.
- No call to the CClientItemList singleton accessor `0x140031CD0` and no direct reference to global root `0x14298A300` appears in this function body.

### Boundary and consequence

This is a useful exclusion: the existence of an `_loadItemDesc` diagnostic and ordered-tree insertions does not establish that this routine populates the CClientItemList +0x20 Type-3 registry. The inspected insertions belong to its local/nested data structures. Do not use this function as the missing Type-3 registry writer without an additional cross-object dataflow edge.

This does not prove that no other CClientItemList method or resource-loader path populates +0x20. The global tree's actual writer remains unresolved. Separately, the batch State Map writer `0x141602530` still receives its 0x24-byte source-record vector in R8, but the producer and the owner/dispatcher for pointer-array entry 20 (+0xA0 at `0x141F52960`) remain unknown.

Binary evidence: `/mnt/data/files/trgame_unpacked(1).exe`, SHA-256 `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`. Static disassembly only; no Server source, opcode, SQL, schema, runtime configuration or DB changes; no Build/runtime/packet/Live Client test.


## 39. Dispatch-table slots byte-verified; neighboring method is another registry consumer

The pointer-table slot assignments were rechecked against the raw PE bytes rather than relying only on earlier disassembly notes:

- Table base used by the existing analysis: `0x141F52960`.
- Qword at `0x141F52A00` (base + `0xA0`) is `0x141602530`, the State Map batch writer.
- Qword at `0x141F52A10` (base + `0xB0`) is `0x141602EC0`, the individual State Map record processor.

This confirms the slot-to-function mapping at the byte level. It does **not** establish the RTTI owner of the table, the object whose dispatch reaches these slots, or the caller that supplies R8 to the batch writer. Do not label the table's class or owner without a matching Complete Object Locator/constructor and callsite evidence.

A neighboring method at `0x1415EEED0` was also inspected. It obtains the CClientItemList singleton through `0x140031CD0`, searches its +0x20 tree using the supplied ID, unwraps kind-3 descriptors through +0xB0, checks descriptor WORD[+0x02] (including a branch for `0xB1`), and calls follow-up subsystem methods. This is another confirmed **reader** of the shared Type-3 registry, not an insertion/population path.

The additional consumer strengthens the conclusion that CClientItemList +0x20 is a shared descriptor registry used across multiple client subsystems. It does not narrow the writer to a particular resource or Emblem row. The two unresolved upstream edges remain (1) the actual insertion/loader that populates +0x20 and (2) the caller/dispatch source that provides the R8 vector to `0x141602530`.

Binary evidence: `/mnt/data/files/trgame_unpacked(1).exe`, SHA-256 `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`. Static disassembly only; no Server/SQL/build/runtime/packet changes or tests.

## 40. A matching +0xA0 protocol callsite is not the State Map batch-writer caller

A new scan of indirect calls through `[vptr+0xA0]` found a superficially matching call at `0x1407A1303`, which passes a DWORD in EDX and a qword in R8. Further tracing rejects it as evidence for the Type155 State Map batch writer:

- The surrounding code references the diagnostic string at `0x141D80908`, `CNetClientManager::Server_SHU_PROTOCOL`, and is part of a server-protocol deserialization/dispatch path.
- The R8 value is loaded from local `[rbp-0x80]` after an eight-byte stream read. It is not proven to be a pointer to the 0x24-byte State Map source-record vector.
- The dispatch object is obtained from `[r14+0x98B0]`; its vptr is loaded from the object and called at +0xA0. No constructor, RTTI, or object-layout evidence ties this vptr to the function-pointer array at `0x141F52960`.
- Consequently, a matching virtual-slot offset is not enough to identify a call to `0x141602530`. This candidate is excluded pending a direct vptr/table identity edge.

A broader scan found many other +0xA0 indirect calls, but this pass did not identify a caller that simultaneously (1) uses the verified `0x141F52960` table, and (2) supplies a verified R8 pointer to the batch source vector. The actual State Map batch-vector producer and dispatch owner remain unresolved.

Binary SHA-256: `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`. Static disassembly only; no Server/SQL/build/runtime/packet changes or tests.

## 41. CClientItemList::_loadFarmItem is not proven to populate the shared Type-3 registry

A second named CClientItemList loader candidate was followed using the diagnostic string `CClientItemList::_loadFarmItem FarmItemInfo Wrong!!! ItemNum=[%d]`.

- The string reference identifies function `0x140CC6670..0x140CC7748` from its PE pdata extent.
- The routine parses farm-item fields into records reached through its input object's +0x138 member. Observed parsed DWORD fields are written at record offsets +0x0C, +0x10, +0x14, +0x18, and +0x1C, followed by local virtual/helper handling.
- No call to singleton accessor `0x140031CD0` or direct reference to global root `0x14298A300` appears in the inspected function body. The +0x138 farm-item record path is not evidence of insertion into CClientItemList +0x20.

This candidate is excluded as a **proven** Type-3 registry writer. Other CClientItemList loading paths remain possible; the actual +0x20 insertion/population path is still open.

Binary SHA-256: `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`. Static disassembly only; no Server/SQL/build/runtime/packet changes or tests.


## 42. CClientItemList::_loadItemDescEx is not proven to populate the shared Type-3 registry

The diagnostic `CClientItemList::_loadItemDescEx itemType != 1 ItemNum=[%d]` was followed to its code reference at Client VA `0x140CC0E83` (string VA `0x141E81318`). The traced loader path around `0x140CBFFBC..0x140CC0E9B` reads an ordered-tree base from `[r13+0x20]`, performs an item-key lookup, and follows payload pointers in that per-item/per-descriptor structure.

A bounded scan of the traced path found neither a call to the CClientItemList singleton accessor `0x140031CD0` nor a direct reference to global Type-3 root `0x14298A300`. This candidate therefore is **not demonstrated** to populate CClientItemList member +0x20. The local `[r13+0x20]` tree is not evidence of the shared registry; the candidate is excluded as a proven writer, not as proof that no other loader exists.

The actual shared Type-3 registry insertion/loader and the State Map batch writer's R8 source-vector producer remain unresolved. Binary SHA-256: `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`. Static disassembly only; no Server/SQL/build/runtime/packet changes or tests.


## 43. Direct CClientItemList accessor-callsite triage does not yet reveal the Type-3 registry writer

A fresh full disassembly of the verified Client binary identified 1,863 direct calls to singleton accessor `0x140031CD0`. To prioritize potential writers, this pass triaged accessor-call clusters located near the generic ordered-tree insertion helper `0x14002A880`.

The inspected candidates all target structures other than the shared Type-3 registry at CClientItemList +0x20:

- `0x14012FEF0` reads singleton +0x20 for lookup, then inserts into a temporary tree owned by its input object.
- `0x1405C95A0` reads singleton +0x20 and unwraps a Type-3 payload, but its later insertion targets a distinct tree reached through caller-object +0xB0.
- `0x1405C9760` reads singleton +0x20 but constructs local temporary ordered-tree state; no insertion into the global +0x20 root is demonstrated.
- `0x1405D02F5` calls `0x140CE6E00`, which searches CClientItemList +0xA0 and performs an associated-vector membership/copy path. This is a different singleton member.
- `0x1417DA617` calls `0x140CC5380`; the helper searches an object-owned +0x30 tree and builds a temporary vector, not the shared +0x20 registry.
- `0x1418DAED0` accesses CClientItemList +0x148 and inserts into its nested +0x18 tree, not member +0x20.

No inspected candidate is accepted as the Type-3 registry writer. This is a bounded callsite triage: direct accessor calls are numerous, and other insertion routes (including paths that do not call the accessor in the same function) remain possible. The actual +0x20 population path and the upstream R8 vector producer for State Map batch writer `0x141602530` remain unresolved.

Binary SHA-256: `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`. Static disassembly only; no Server/SQL/build/runtime/packet changes or tests.


## 2026-12-17 — CClientItemList virtual lookup methods separate the +0x20 registry from the +0x30 index

The RTTI-identified CClientItemList vftable at 0x141E80C70 was inspected directly from the PE .rdata bytes and its executable entries were followed. This adds a class-owned method-level boundary for the shared Type-3 registry:

- Vftable entry 0x140CC50F0 searches the tree at this+0x20 using the DWORD supplied at the input record, validates the match, checks descriptor kind DWORD +0x20 == 3, unwraps child pointer +0xB0, then copies three WORD values from descriptor offsets +0x00, +0x02, and +0x04 to caller-provided output locations. This is a direct descriptor-registry reader and exposes a three-WORD descriptor header consumed by this API; it does not establish the semantic names of those fields.
- Vftable entry 0x140CC5180 independently searches the same this+0x20 tree, performs the same kind-3 / +0xB0 unwrap, and returns bit 6 of DWORD descriptor +0x98. This corroborates the shared registry's consumer contract.
- Vftable entry 0x140CC5020 builds/resolves a three-WORD lookup key through 0x140CE57E0, then calls 0x140CC5200. The latter explicitly begins from this+0x30, not this+0x20, and performs a WORD-keyed lookup in that separate tree. This is a concrete example of why similarly shaped CClientItemList trees must not be conflated.
- The initializer path 0x140CBDAA0 still establishes the object/vftable and tree sentinels, while these methods establish reads only. None of the inspected virtual methods provides the missing insertion/population edge into CClientItemList+0x20.

This strengthens the classification of CClientItemList+0x20 as a shared Type-3 descriptor registry and distinguishes it from member +0x30. It does not identify the writer, the State Map batch dispatch owner, or the R8 vector producer. Do not infer a Type155 resource source from these methods alone.

Binary SHA-256: 9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4. Static disassembly and raw .rdata inspection only; no Server/opcode/SQL/schema/config/DB changes; no Build/runtime/packet/Live Client test.


## 2026-12-17 — Correction: 0x14002A880 is a reference-count increment, not an RB-tree insertion helper

A fresh instruction-level recheck of the executable disassembly found that the earlier investigation repeatedly described `0x14002A880` as a generic ordered-tree insertion helper. That label was incorrect and is superseded here.

- The entire body at `0x14002A880` is `inc qword ptr [rcx+0x8]` followed by `ret`. Its only established behavior is incrementing the 64-bit value at object offset +0x08; it does not compare keys, link tree nodes, or insert into an RB tree.
- Consequently, the earlier six accessor-callsite clusters selected because they were near calls to `0x14002A880` cannot be treated as a triage of global-tree insertion sites. Their other observations (which object/tree is read or separately modified) remain bounded observations, but the supposed insertion-helper evidence and the negative conclusion drawn from it are withdrawn.
- A pdata-guided scan of the PE exception-function table grouped direct calls by actual containing function. It found 18 functions containing both a call to singleton accessor `0x140031CD0` and a call to `0x14002A880`; this is now understood as accessor + reference-count activity, not accessor + insertion. The scan covered direct calls in pdata-described functions and does not cover all indirect/helper paths.
- The actual RB-tree insertion routine and the CClientItemList +0x20 writer remain unresolved. The prior claim that six selected clusters had excluded the writer is withdrawn; restart writer identification from verified tree mutation primitives and the destination tree pointer's dataflow, not from proximity to `0x14002A880`.

This correction does not change the established reader-side evidence: RTTI identifies CClientItemList; its +0x20 member is the shared Type-3 descriptor registry; Emblem and State Map consumers query it and unwrap kind-3 descriptors through +0xB0. The State Map batch writer `0x141602530` and its R8 source-vector producer also remain unresolved.

Binary SHA-256: 9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4. Static disassembly and pdata-guided call grouping only; no Server/opcode/SQL/schema/config/DB changes; no Build/runtime/packet/Live Client test.


## 2026-12-17 — Reclassification of string comparison and RB-tree replacement helpers; writer search remains open

A further pass tested the suspected helper at 0x140036910 and the generic tree operation at 0x1400E8BC0 against their complete instruction bodies. This narrows the helper search but does not yet identify the shared Type-3 registry writer.

- 0x140036910 is a lexicographic string comparator. It reads MSVC-style string length/capacity fields at +0x18 and +0x10, obtains the character buffer using the small-string/heap distinction, compares the common prefix through 0x141BD2FE8, then resolves equal-prefix results by length. It does not traverse or mutate a tree and is rejected as an RB-tree insertion candidate.
- 0x1400E8BC0 is not an insertion routine. It accepts destination/source tree wrappers in RCX/RDX; if distinct, it recursively destroys the destination's existing nodes through 0x140031E10, resets its sentinel, clears the destination count, and calls 0x140031F80 to transfer the source tree's root/extrema state. Its established role is tree replacement/move-assignment, not insertion.
- A pdata-guided direct-call scan found 11 functions that call both CClientItemList accessor 0x140031CD0 and 0x1400E8BC0. These are accessor + tree-replacement candidates, not evidence of insertion. In inspected examples, the destination is a stack-local tree (for example, 0x1412891E0) or a distinct owner member (for example, 0x14100D0B0 uses [RDI+0x990]); neither call demonstrates a write to CClientItemList+0x20.
- The previous 18-function accessor + 0x14002A880 set remains reclassified as accessor + reference-count increment. It is not an insertion-site list. The 11-function accessor + 0x1400E8BC0 set is a separate candidate list and must not be conflated with it.
- The _loadItemDesc code around 0x140CC2Fxx also provides a verified example of manual RB-tree mutation in a different owner: it allocates a node, initializes its left/right/parent/sentinel fields, then updates root/extrema links in the input object's +0x30 tree. This is a useful structural signature for future searches, but it is not the CClientItemList +0x20 destination.

Next search should follow actual node-link/root/extrema writes and prove that the destination tree pointer originates from CClientItemList+0x20. No Type-3 writer, State Map batch-vector producer, or dispatch owner is identified by this pass. No Server/opcode/SQL/schema/config/DB changes; no Build/runtime/packet/Live Client test.

Binary SHA-256: 9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4. Static disassembly and pdata-guided callsite analysis only.


## 2026-12-17 — Generic tree helper family at 0x140031ED0–0x140032080 is clone/clear, not insertion

The low-level helper family called by tree replacement at 0x1400E8BC0 was inspected instruction-by-instruction to avoid mistaking copy operations for insertion primitives.

- 0x140031ED0 recursively clones a node/subtree. It allocates a 0x28-byte node, copies the source node's key/value payload fields (including +0x1C and +0x18), assigns parent/child links, and recursively clones left and right descendants. It returns the newly cloned subtree root; it does not search for a key or rebalance an insertion.
- 0x140031F80 copies a whole tree wrapper: it invokes 0x140031ED0 on the source root, installs the cloned root, copies the element count, then walks the cloned structure to recompute the leftmost and rightmost sentinel links. It is a tree-copy operation.
- 0x140032080 / 0x140031E10 form recursive destruction/clear paths. They walk child links and release 0x28-byte nodes; they do not insert.
- These helpers explain the semantics of 0x1400E8BC0 more completely: destination cleanup + source tree deep-copy, not move-assignment by pointer stealing. Earlier shorthand calling it a tree move/transfer should be read as replacement/copy semantics; the root is cloned into the destination.
- This helper family operates on a 0x28-byte node layout and has not been connected to the 0x30-byte sentinel/descriptor nodes of CClientItemList+0x20. It is therefore not evidence for the missing Type-3 registry insertion path.
- Candidate functions calling CClientItemList accessor plus the generic allocator/tree-copy helpers remain bounded consumer/temporary-tree candidates unless destination pointer provenance proves a write to CClientItemList+0x20. The shared Type-3 writer and State Map batch-vector producer remain unresolved.

No Server/opcode/SQL/schema/config/DB changes; no Build/runtime/packet/Live Client test. Binary SHA-256: 9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4. Static disassembly only.


## 2026-12-17 — Pdata-bounded whole-text scan of CClientItemList accessor callsites

The unpacked R188607 executable was rematerialized and its SHA-256 rechecked as 9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4. A complete objdump disassembly of .text was generated for this pass. Parsing the PE exception directory (.pdata) mapped direct calls to 0x140031CD0 into containing function ranges.

- The full disassembly contains 1,863 direct call instructions to 0x140031CD0. This count is a static callsite count, not a count of unique callers or runtime executions.
- A conservative same-function filter found 34 functions that both call the accessor and contain a 0x30-byte allocation through 0x141BCE054. This is only a triage set: a 0x30 allocation may be unrelated to a tree node, and presence of an accessor does not prove the allocation is inserted into CClientItemList+0x20.
- Candidate function ranges for subsequent instruction-level triage (start..end):
  0x1402045E0..0x140204D27; 0x1402295E0..0x14022A580; 0x140299690..0x14029A23C; 0x14036B990..0x14036C4D6; 0x140436450..0x1404375C0; 0x1405AC7B0..0x1405AD3E1; 0x1405C5570..0x1405C583C; 0x1405C95A0..0x1405C9760; 0x1405CFEC0..0x1405D06DB; 0x140A7BBB0..0x140A7C42B; 0x140D87630..0x140D87D5C; 0x140D918F0..0x140D92142; 0x140DED8E0..0x140DEDEF8; 0x140E077F0..0x140E084A1; 0x140E5DD50..0x140E5E3E7; 0x140F3F040..0x140F3F9FF; 0x140F70250..0x140F70B84; 0x140FD1F30..0x140FD27B7; 0x140FDFC10..0x140FE040A; 0x140FE9D80..0x140FEA3C6; 0x1410AE060..0x1410AE6C5; 0x1411F9F80..0x1411FA97F; 0x141204EF0..0x141205779; 0x141213F90..0x1412141BA; 0x14125FAE0..0x14126007B; 0x1412AFAB0..0x1412AFED2; 0x1412AFFF0..0x1412B05BE; 0x14131DBF0..0x14131DEE1; 0x14131E3B0..0x14131EB75; 0x1413A6060..0x1413A6890; 0x1413F8050..0x1413F8440; 0x14162E630..0x14162EC32; 0x1418A0710..0x1418A0BB3; 0x1418DAE80..0x1418DB059.
- Inspected examples including 0x1405C5390..0x1405C5567 and 0x14162E630..0x14162EC32 perform Type-3 registry lookup/unwrap/evaluation rather than showing insertion into the registry. 0x1418DAE80..0x1418DB059 uses a separate tree reached through CClientItemList+0x148 and is not the +0x20 registry destination.
- No member of the 34-function triage set is promoted to a Type-3 writer based on this filter alone. The true +0x20 writer remains unresolved. The list is retained to guide future bounded inspection and avoid repeating the whole scan.

No Server/opcode/SQL/schema/config/DB changes; no Build/runtime/packet/Live Client test. Static binary analysis only.


## 2026-12-17 — Verified generic RB-tree insertion/rebalance primitive

A direct inspection of the previously unclassified call target 0x14002D220 established that it is a generic ordered red-black-tree node insertion and rebalance routine (not the earlier mistaken 0x14002A880 refcount helper).

Instruction evidence in 0x14002D220:
- Treats the tree header as RCX and insertion position/sentinel context as RDX; the candidate node is reached through RDX+0x10.
- Writes parent/child links at node offsets +0x00, +0x08, +0x10; updates tree header root/extrema; uses byte +0x18 as red/black color and byte +0x19 as sentinel marker.
- Increments tree size at header +0x08 and performs balancing rotations through 0x14002D600 and 0x14002D660.
- Therefore this is a verified generic tree insertion primitive with a node/header layout distinct from any assumption that every 0x30-byte allocation is its node.

Important exclusions from initial caller triage:
- 0x1402045E0 calls 0x14002D160, which recursively destroys/frees a subtree; it is not an insertion caller.
- 0x140C2F5B0 calls 0x14002D220 to insert into a tree header at caller object +0x40. The adjacent 0x140C2F620 routine separately queries CClientItemList+0x20 and unwraps kind-3 descriptors; adjacency does not prove that the +0x40 tree is the global Type-3 registry.
- 0x140C2D300-range code contains insertion calls and a later CClientItemList accessor call, but the inspected callsite dataflow does not yet establish that the inserted tree header is the CClientItemList+0x20 root. Keep it as a candidate, not a proven writer.

A callsite intersection scan found 2 functions where a call to 0x14002D220 occurs near a direct call to 0x140031CD0; neither is promoted to a Type-3 Registry writer without proof that the RCX tree header at the insertion call resolves to 0x14298A300 (CClientItemList+0x20). The generic insertion primitive is now identified, so subsequent work should trace its RCX argument and caller's object/root ownership, rather than search blindly for tree-link writes.

No Server/opcode/SQL/schema/config/DB changes; no Build/runtime/packet/Live Client test. Static binary analysis only.


## Pdata-bounded RB-tree insertion caller audit (2026-12-17)

The previous proximity-based candidate window around 0x140C2D300 was resolved against the PE exception directory (.pdata), so each insertion/accessor callsite is now assigned to its actual runtime-function range:

- 0x140C2D505 belongs to 0x140C2D2FC..0x140C2D580. At the insertion call, RCX is RSI and RDX is RDI. This is not the adjacent function that calls the CClientItemList accessor.
- 0x140C2D716 belongs to 0x140C2D5B3..0x140C2D732. At the insertion call, RCX is R14 and RDX is RBX.
- 0x140C2D7A9 belongs to 0x140C2D740..0x140C2D7F5. This function calls 0x140031CD0, then passes the returned object to 0x140CE5680 for a lookup (key fields include 0x17D4 and 0x47); it contains no call to 0x14002D220.
- 0x140C2F5FC belongs to 0x140C2F5B0..0x140C2F617. It explicitly sets R9 = this+0x40, loads the tree header from [R9], and calls 0x14002D220 with RCX=R9, RDX=the insertion position, R8=the key. This is an insertion into the caller object's +0x40 tree, not demonstrated to be CClientItemList+0x20.

A full pdata-bounded audit of all direct calls to 0x14002D220 found 160 callsites in 157 functions. None of those functions contains a direct call to 0x140031CD0, and none contains a direct RIP-relative reference to 0x14298A300. Therefore the prior apparent two-function proximity intersection is withdrawn. This does not rule out an indirect writer that receives a tree header from a caller or a different accessor path; it only rules out the direct same-function patterns audited here.

No Type-3 Registry writer has been proven. Continue by tracing callers/arguments into insertion wrappers and constructor/loader ownership; do not infer that any candidate tree is CClientItemList+0x20 from nearby readers. No Server/opcode/SQL/schema/config/DB changes; no Build/runtime/packet/Live Client test. Static binary analysis only.


## Additional insertion candidate: separate 0xB0 multi-tree object (2026-12-17)

A targeted scan of the 160 insertion callsites found one function whose insertion RCX is explicitly `this+0x20`: 0x14187AD70 (pdata-bounded body 0x14187AD70..0x14187B126). At 0x14187B0F0 it sets RDX to the located node and RCX to R14+0x20, then calls 0x14002D220. The function also operates on trees at this+0x10 and this+0x30, reads flags at +0x40/+0x41, and queries other per-object trees.

Its helper 0x14187AC80 lazily allocates 0xB0 bytes and initializes the object through 0x14188A710. That initializer creates multiple independent tree sentinels at offsets including +0x00, +0x10, +0x38, +0x48, +0x58, +0x68, +0x78, +0x88, and +0x98; this is structurally a separate multi-tree object allocated on demand, not evidence of the global CClientItemList singleton at 0x14298A2E0 / member root 0x14298A300. No RTTI/class identity tying this object to CClientItemList was found in this pass. Treat 0x14187AD70 as a confirmed writer for its own +0x20 tree only, not as the Type-3 Registry writer.

This narrows one apparent +0x20 insertion candidate but leaves the Type-3 Registry population path unresolved. Continue tracing candidate insertion methods' receiver ownership and callers; do not equate a generic object's +0x20 tree with CClientItemList+0x20 based on offset alone.


## Specialized RB-tree insertion helpers and resource-loader tree separation (2026-12-17)

The earlier 160-callsite audit covered only generic helper 0x14002D220. Additional targeted tracing identified specialized inline RB-tree insertion helpers; this prevents treating that callsite count as an exhaustive census of all tree writers.

- 0x140CE7320 is a specialized RB-tree insertion routine for a DWORD key. It searches a tree header reached through [RCX], allocates a 0x38-byte node, writes the key at node +0x20 and payload pointers at +0x28/+0x30, then links/rebalances the node. It is not the generic 0x14002D220 helper.
- Its four direct callers were traced:
  - 0x140CC3ADB passes a stack-local tree at [rsp+0x98], not CClientItemList+0x20.
  - 0x141973488 and 0x1419735F0 pass an object field at RBX+0x48, a separate per-object tree.
  - 0x1411FDFDE is called from 0x141213600/0x1412139A0 with object-derived arguments; its RCX at the insertion call is RDI (derived from the caller's [RSI+0x40]), not a demonstrated CClientItemList root.
- 0x140CE75B0 is a separate WORD-keyed RB-tree insertion routine. In 0x140CC1520, its caller inserts into the resource-loader object's +0x30 tree after clearing that tree through 0x140CE7570. This does not target CClientItemList+0x20.
- The resource-dispatch pipeline at 0x140CE5200 is invoked by 0x1419086D2 with RCX=RBX, the TLS resource-registry object returned by 0x1419D2E20 (base 0x142B66750), distinct from CClientItemList singleton base 0x14298A2E0.
- Within that pipeline:
  - 0x140CC1520 resets/inserts its +0x30 secondary tree using 0x140CE7570 / 0x140CE75B0.
  - 0x140CC02E0 reads/searches its +0x20 tree and updates associated payloads; no insertion into that tree was found in the function body.
  - 0x140CC3430 calls 0x140CE7320 with a stack-local tree, not the singleton root.
  - 0x140CC4110 searches its +0x20 tree and constructs a separate local tree; no write/insertion into its +0x20 tree was established.
- These resource-loader trees must not be conflated with the global CClientItemList+0x20 root at 0x14298A300. The specialized helpers add confirmed examples of other tree writers, but none of their audited callsites proves population of the Type-3 Registry.

A separate accessor/helper intersection scan (CClientItemList accessor 0x140031CD0 plus known insertion/refcount helpers) found no confirmed Type-3 writer. The strongest direct-root consumers remain readers/evaluators, including 0x141264B70 and the Emblem path; they resolve descriptors and mutate consumer-side state, not the registry tree.

Next: broaden the writer search beyond known helper names by tracing all resource-load dispatches and candidate functions that initialize/replace the CClientItemList+0x20 header or link nodes into its sentinel/root. Do not promote any resource-loader object's +0x20/+0x30 tree without receiver identity proving it is the singleton.

No Server/opcode/SQL/schema/config/DB changes; no Build/runtime/packet/Live Client test. Static binary analysis only.


## 2026-12-18 — Correction: exact Collective resource argument-to-parser mapping

The parser mapping in sections 28–29 was based on an incorrect stack-argument offset calculation. Those sections' association of `0x140CCD270` with `ScriptCollectiveAttrConditionDesc.txt` and `0x140CCDFB0` with `EssenCollectiveAttr.txt` is withdrawn. The parser-body observations about those functions may still describe their own data paths, but they do not belong to the three named Collective resources.

The exact mapping was re-derived from the path-string construction sites, the caller's argument vector at `0x1419086D2`, and the dispatcher's actual Windows x64 stack loads:

| Resource path VA | Caller local / stack argument | Dispatcher load and parser call | Proven destination |
|---|---|---|---|
| `0x141D873B0` — `ScriptCollectiveAttrConditionDesc.txt` | local `[rsp+0x3C8]`, passed at caller `[rsp+0xA0]` | `0x140CE5354` loads `[rbp+0xB0]` and calls `0x140CCE960` | resource-registry `+0x90` nested keyed description structure (`0x142B667E0`) |
| `0x141D875E0` — `EssenCollectiveAttr.txt` | local `[rsp+0x3E8]`, passed at caller `[rsp+0xA8]` | `0x140CE536B` loads `[rbp+0xB8]` and calls `0x140CCF1F0` | global `CCollectiveAttrBuilder` subobject `+0x20` tree |
| `0x141D87610` — `EssenCollectiveRequiredCondition.txt` | local `[rsp+0x408]`, passed at caller `[rsp+0xB0]` | `0x140CE537F` loads `[rbp+0xC0]` and calls `0x140CCFF80` | global `CCollectiveAttrBuilder` subobject `+0x38` tree |

The stack mapping follows the dispatcher's frame: after `push rbp; mov rbp,rsp`, dispatcher `[rbp+0xB0]`, `[rbp+0xB8]`, and `[rbp+0xC0]` correspond to the caller's outgoing stack argument slots `[rsp+0xA0]`, `[rsp+0xA8]`, and `[rsp+0xB0]`, respectively. These are arguments 21–23 under the Windows x64 calling convention.

### Parser output ownership

- `0x140CCE960` preserves the resource-registry receiver returned by `0x1419D2E20` (`0x142B66750`) and uses `r15+0x90` as its ordered-tree header. It looks up an outer key and, on a missing key, allocates a `0x38`-byte node with the key at node `+0x20` and a nested tree object referenced from node `+0x28`. It then calls `0x1400A2AB0` to obtain/create a nested keyed value and copies the parsed string into that value. The call to `0x14002A880` at `0x140CCEFD4` is the generic red-black-tree insertion/rebalance helper. It receives the resource-registry `+0x90` tree header in RCX, the search result (parent and insertion side) in RDX, and the new outer node in R8; it links/rebalances the node and updates the tree header/count. `0x1400A2AB0` uses the same helper for the nested key-to-string tree. This is the `ScriptCollectiveAttrConditionDesc` parser's nested keyed structure at resource-registry `+0x90` (`0x142B667E0`), not the Type-3 registry at `+0x20`. The separate parser path `0x140CC91C0` that installs a `CCollectiveAttrConditionCheck` object at builder `+0x08` is dispatcher argument 14, not one of these three resource paths; its own input/resource role remains separate and must not be conflated with the three mappings above.
- `0x140CCF1F0` calls `0x1419708C0`, forms the global `CCollectiveAttrBuilder` subobject at composite base `+0x98`, and resets/populates its tree at subobject `+0x20` (0x142B66668`). This is the actual `EssenCollectiveAttr` parser.
- `0x140CCFF80` calls the same accessor and resets/populates the builder tree at subobject `+0x38` (0x142B66680`). This is the actual `EssenCollectiveRequiredCondition` parser.

### Consequence and evidence boundary

The earlier sections 28–29 must not be used to claim that `0x140CCD270` / `0x140CCDFB0` parse these three resources. Their output structures at loader-object members `+0x20` / `+0x80` remain observations about different dispatcher arguments and require their own resource identities.

This correction proves that the three named resources are distributed across two owners: resource-registry `+0x90` and the separate CCollectiveAttrBuilder subobject's `+0x20` / `+0x38` trees. It does **not** prove that any of those records are attached to a Type-3 ItemEX node or its `+0xB0` child. The CClientItemList `+0x20` registry writer and ItemEX `+0xB0` constructor remain unresolved.

Detailed function/receiver evidence: `reports/R188607/R188607_Type155_Collective_Builder_Ownership_Trace.md`. Binary SHA-256: `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`. Static disassembly only; no Build/runtime/packet/Live Client test.


## 2026-12-18 — Separate ItemDescEx registry tree from CClientItemList runtime tree

A second receiver distinction is now established. The ItemDescEx resource parser and the runtime Type-3 lookup do **not** use the same tree owner:

| Path | Receiver / tree | Evidence |
|---|---|---|
| ItemDescEx resource path `script\\ClientItemInfo\\tblAvatarItemDescEx.txt` (string VA `0x141D87220`) | Resource-registry object `0x142B66750`, member `+0x20` at `0x142B66770` | Caller `0x1419086D2` passes the path in dispatcher stack argument 5; `0x140CE5200` forwards that argument to parser `0x140CC1520`. Parser receiver is the registry object and it builds its `+0x20` tree using `0x14002A880` at `0x140CC2D64` / `0x140CC30AB`. |
| Runtime Type-3 lookup | CClientItemList singleton `0x14298A2E0`, member `+0x20` at `0x14298A300` | `0x1411E8600`, only in its `r9d==6` branch, obtains CClientItemList, looks up the DWORD at input `+0x1C` in the `+0x20` tree, reads the descriptor pointer at node `+0x28`, checks descriptor type `+0x20 == 3`, then reads its condition pointer at `+0xB0`. |

The ItemDescEx parser's descriptor payload supports type values 3 and 4 and accesses the condition pointer field in its type-specific branches. This establishes a resource-registry-side ItemDescEx map containing descriptor objects; it does **not** establish that those nodes or objects are copied/aliased into the CClientItemList tree.

The two trees are distinct addresses, have distinct receiver identities, and must remain separate in all analysis. The currently missing proof is the transfer/population path for CClientItemList `+0x20`: identify the writer or copy/alias operation that makes the Type-3 descriptor available to `0x1411E8600`. Do not assume the ItemDescEx registry tree is the writer merely because its payloads share the `+0x20` type and `+0xB0` condition-pointer layout.

### RB-tree helper correction

Earlier notes describing `0x14002A880` as only `inc [rcx+8]; ret` were incorrect and are superseded. Its body is a generic red-black-tree insertion/rebalance routine. The call at `0x140CCEFD4` in the ScriptCollectiveAttr parser uses it to link the outer node into resource-registry `+0x90`; `0x1400A2AB0` uses the same helper for nested key/value insertion. The helper's shared use by other trees does not identify their owner; the receiver/header argument must be traced at each callsite.

Static disassembly only; no Build/runtime/packet/Live Client test.


## 2026-12-18 — CClientItemList Type-3 registry writer and ItemDescEx link confirmed (supersedes prior owner attribution)

### Correct loader receiver and argument mapping

The caller at `0x1419086D2` passes the object returned by `0x140031CD0` as RCX to dispatcher `0x140CE5200`. The accessor returns `0x14298A2E0`; its constructor `0x140CBDAA0` installs vftable `0x141E80C70`. RTTI for that vftable resolves to `.?AVCClientItemList@@` (TypeDescriptor `0x1429552F8`, COL `0x142649878`). Therefore the dispatcher receiver is the CClientItemList singleton, not TLS resource-registry `0x142B66750`.

At the same callsite:
- RDX / dispatcher argument 1 is `script\\ClientItemInfo\\tblAvatarItemDesc.txt` and is forwarded to parser `0x140CC1520`.
- Stack argument 5 is `script\\ClientItemInfo\\tblAvatarItemDescEx.txt` and is forwarded to parser `0x140CC02E0`.
- Collective arguments 21–23 are respectively `ScriptCollectiveAttrConditionDesc.txt`, `EssenCollectiveAttr.txt`, and `EssenCollectiveRequiredCondition.txt`, forwarded to `0x140CCE960`, `0x140CCF1F0`, and `0x140CCFF80`.

### Confirmed writer for CClientItemList +0x20

Parser `0x140CC1520` sets R13=RCX (CClientItemList). It parses the base `tblAvatarItemDesc.txt` records and then:
- `0x140CC2C85`: LEA RSI,[R13+0x20], selecting the actual CClientItemList +0x20 tree header.
- `0x140CC2D26–0x140CC2D29`: writes the new node key at Node+0x20 and the descriptor pointer at Node+0x28.
- `0x140CC2D64`: calls generic RB-tree insertion helper `0x14002A880` with RCX=RSI, i.e. CClientItemList+0x20.
- The descriptor record carries Item ID at descriptor+0x1C and type at descriptor+0x20. The type is read from the parsed row; `0x140CC2D69` tests type == 3. Type-3 records branch to `0x140CC31BD`, skipping the secondary +0x30 map path used by other records.

This proves the writer and its input source. The earlier statement that the +0x20 tree's writer/copy/alias was unknown is superseded. It also explains why searching only for stores to absolute global `0x14298A300` missed the writer: insertion mutates the member tree through the receiver-relative pointer.

### Confirmed ItemDescEx attachment into the same tree

Parser `0x140CC02E0` receives `tblAvatarItemDescEx.txt` and also sets R13=RCX (the same CClientItemList receiver). It performs two lookups in `[R13+0x20]`:
- First parsed key: obtains descriptor pointer from node+0x28 into RSI.
- Second parsed key: obtains another descriptor pointer from node+0x28 into RBX.
- At `0x140CC0F00–0x140CC0F0A`, it checks `[RSI+0xB0] == 0` and stores RBX into `[RSI+0xB0]`.

Thus ItemDescEx attaches a pointer to a second descriptor in the same CClientItemList +0x20 registry at the first descriptor's +0xB0. The pointer attachment itself is now proven; the exact semantic meaning of the two keys and which type-3 records consume this link remain to be proven. Do not yet label +0xB0 as a specific Emblem or player-owned payload.

### Collective receiver correction

`ScriptCollectiveAttrConditionDesc.txt` is passed to `0x140CCE960`, whose receiver is also CClientItemList; the parser uses `R15+0x90`, so its destination is CClientItemList+0x90, not TLS resource-registry+0x90 at `0x142B667E0`. The other two Collective parsers remain separate: `0x140CCF1F0` and `0x140CCFF80` call accessor `0x1419708C0` and populate the separate CCollectiveAttrBuilder composite. Keep these owners distinct.

The TLS resource-registry object `0x142B66750` returned by `0x1419D2E20` is real but is not the receiver passed to this `0x140CE5200` dispatch call. Prior statements assigning that receiver to `0x142B66750`, and assigning the ItemDescEx path to `0x140CC1520`, are superseded by the register/stack mapping above.

### Next proof obligations

1. Decode the two ItemDescEx keys and determine the semantic role of the descriptor link at +0xB0.
2. Trace Type-3 consumers (`0x1411E8600`, `0x1411EA6C0`, and `0x1416FA9F0`) from the linked descriptor into the State Map producer path, especially `0x141602530`.
3. Prove whether Helper condition Type155, Collective builder predicates, and Emblem identifier 155 are related; do not infer from matching numbers.
4. Only after the client data path is semantically proven, inspect authoritative Server/DB acquisition paths. No production C#, SQL, opcode or mapping changes yet.

Static disassembly only; no build, runtime, packet capture, DB integration, or live-client test was performed.


## 41. Critical correction — `0x141602530` is the Avatar Items ACK handler, not a Type155 progress-map writer

Re-opening the exact R188607 Client binary and following the indirect call at `0x1406D5F5D` resolves the earlier ambiguity. The previous Sections 34–36 incorrectly classified `0x141602530` / `0x141287BB0` as the producer of the Type155 per-condition progress State Map. That attribution is superseded.

### Packet identity and dispatch
- The Client's large packet switch begins at `0x1406C7380`. It reads the 16-bit wire opcode and dispatches `0x0733` (decimal 1843) to case label `0x1406D5DDD`.
- `R188607OpcodeTable.cs` identifies RawWire 1843 / Logical 1435 as `eServer_GET_AVATAR_ITEMS_ACK` (source blob `45e3ddf9190643dbafbbf5c4470da8b28145bb34`).
- The case parses a header containing a WORD Character ID, DWORD Position, BYTE remain-page, WORD start index, WORD item count, then a sequence of 0x24-byte item records. The parsed records are appended to the object's vector at `R13+0x5560` by `0x1406C2A20`.
- The parser branches on the Position sign. For negative Position it loads the callback from `[vptr+0xAF8]` and calls it at `0x1406D5F5D`, passing Character ID in DX and the parsed item vector in R8. The vtable entry is `0x141602530`.
- RTTI identifies the vtable at VA `0x141F51F08` as `CTRNetEventHandler`, derived from `IntNetListener`. The callback is slot 351 (byte offset `+0xAF8`). The adjacent `0x141602950` callback is selected for the non-negative Position branch. The vtable pointer is initialized in the static/global initialization routine around `0x141646864`.

### 0x24-byte record semantics corroborated by Server source
- `GET_AVATAR_ITEMS_ACK.cs` (blob `e9aa78169921d03ba407f4547115c4e3c6e609cb`) serializes each item in this order: Character WORD, Position WORD, Kind WORD, ItemDescNum DWORD, expireTime Int64, tGot Int64, count Int32, exp Int32, hasExpireTime BYTE, using BYTE.
- `NetItemInfo.cs` (blob `f154b3d81168a5a46a0335c1b4f4fff8bac8f9bc`) and `ItemKeyInfo.cs` (blob `52f21f33b9e9c90dfba5bacaf1fbd6aba6b1c01f`) confirm the same fields. This yields exactly 0x24 bytes: ItemDescNum at +0x06 and `m_count` at +0x1A.
- `0x141287BB0` copies these 0x24-byte `NetItemInfo` records and builds an RB index keyed by DWORD +0x06 (ItemDescNum), with the record ordinal at node +0x28. It is an Avatar Item index builder, not a Type155 progress-record builder.
- `0x141288B00` takes the Character ID in DX and ItemDescNum in R8D, selects that character's indexed Avatar Item list, resolves the ItemDesc/Type-3 descriptor, and checks DWORD +0x1A (item count) > 0. The +0x1A positive check is an item-ownership/count check, not mission progress.
- `0x141288820` is part of the same per-character item-state mutation family; its count-field operations must be interpreted as item quantity operations, not mission progress, unless another independent caller proves otherwise.

### Consequence for Type155
The Type-3 predicate itself is an item-ownership/availability query against the per-character Avatar Item cache. The WORD at Type-3 descriptor +0 is passed as Character ID and DWORD +0x1C as ItemDescNum in this branch. This is not itself a mission progress map; however, Section 42 proves that the Type155 `getAchievedPoint` case directly invokes the Emblem metadata walker, which calls this predicate for each Emblem metadata entry.

Therefore the following prior claims are withdrawn: `0x141602530` is the Type155 progress writer; record +0x1A is a progress counter; and its R8 vector is the Type155 progress source. Section 42 resolves the Client evaluator: Type155 counts Emblem metadata entries whose Type-3 predicate succeeds. The remaining gap is Server-side authoritative calculation and the exact database/resource mirror. Keep Emblem identifier 155, Helper Mission Condition Type 155, and Avatar Character ID as separate namespaces.

Verification: static PE disassembly plus GitHub source inspection of the R188607 opcode table, ACK serializer, `NetItemInfo`, and `ItemKeyInfo`. No Client runtime, packet capture, Server build, DB runtime, or live-client test.


## 42. Type155 evaluator resolved — Emblem metadata count through Type-3 inventory predicates

The correction in Section 41 identifies the Avatar Item cache correctly. A further pass through `CTRGameMissionConditionManager::getAchievedPoint` now establishes that this cache is a direct input to the Type155 evaluator, not an unrelated path.

### Type dispatch and Type155 case
- `0x14172DC30` is the Client `getAchievedPoint` routine. It resolves the condition definition by conditionNum through `0x1417218C0`, then dispatches on the definition's DWORD type field at `+0x08`. The descriptor layout used here is consistent with Server `MissionConditionData` (`type`, `operatorType`, `goalPoint` at the corresponding fields).
- The dispatch covers types 2 through 157 (`0x9D`). Type 155 (`0x9B`) uses table index 153, dispatch selector 77, and target `0x1417321CA`.
- Type155 case `0x1417321CA` calls `0x141043A30` to obtain the `CTREmblemManager` singleton at `0x142B2F4F0` (RTTI vtable `0x141ECCFA8`), calls `0x14104B110` to fill a temporary vector with matching Emblem metadata records, then calls `0x14034FCD0` to return the vector length (`(end-begin)/8`). The manager initializer at `0x141043B80` loads `script/mission/tblEmblemInfo.txt` through parser `0x141043D80`. Therefore Type155 achievedPoint is the count of Emblem metadata entries whose linked condition predicate succeeds.

### Emblem metadata → Type-3 predicate → Avatar Item cache
- `0x14104B110` iterates the Emblem metadata manager's ordered records. For each record it reads EmblemInfo `fdHiddenRank` at metadata `+0x3C` and uses it as the lookup key, looks up that ID in global `CClientItemList+0x20`, requires descriptor Type 3 and a non-null linked descriptor at `+0xB0`, then calls recursive predicate `0x140CB7B10`.
- When the predicate succeeds, `0x14104B110` appends the Emblem metadata record pointer to the output vector. `0x14034FCD0` counts those appended records. This directly connects Helper Mission condition type 155 to Emblem metadata and the Type-3 predicate.
- The Type-3 predicate's item-ownership leaf queries the per-character Avatar Item cache via `0x1412889F0` -> `0x141288B00`. That cache is populated from `GET_AVATAR_ITEMS_ACK` (RawWire 1843 / Logical 1435) through `CTRNetEventHandler` slot 351 / `0x141602530`; `NetItemInfo` ItemDescNum is +0x06 and `m_count` is +0x1A. Thus the Avatar Item ACK path is an upstream inventory source for Type155, but `0x141602530` itself is not a Type155 progress writer.

### Mission update round-trip and Server authority gap
- Client `MISSION_USER_MISSION_UPDATE_ACK` is RawWire 1749 / Logical 1903. Its parser case `0x1406CF1CA` reads two 8-byte values and dispatches through `CTRNetEventHandler` vtable slot 234 (`+0x750`) to `0x1415EB460`, which calls `0x141725F10` to update the mission condition state. `0x141725F10` resolves mission/condition definitions and applies the configured operator/goal comparison; the Type field range check permits 155.
- Server `UpdateMission_ACK.cs` serializes the same 16-byte tuple as four Int32 fields: kind, missionNum, conditionNum, achievedPoint. `Mission.Handle_UpdateMission` accepts conditionNum/achievedPoint pairs and delegates to `MissionHolder.UpdateByCondition`.
- In inspected `MissionHolder.UpdateByCondition`, kind 15 has an authoritative override only for definition type 154 (Individual Game Record distance / 100). Type155 is not specially recalculated; it follows the generic path using the client-supplied achievedPoint. `ConditionDBCheck` also has no Type155 case in the inspected switch.
- Server `ItemHandle.Handle_GetAvatarItems` loads per-character item rows through `usp_getCharacterAvatarItem`, but the procedure definition is not present in tracked migrations. No server-side `tblEmblemInfo.txt` loader or equivalent Emblem metadata calculation was found in the inspected source. This is the remaining authority gap: the Client calculation is now understood, but Server-side equivalent data/procedure and validation are not yet established.

### Corrected proof boundary
Confirmed: Type155 = count of Emblem metadata rows whose Type-3 linked predicate succeeds; that predicate uses the per-character Avatar Item inventory cache. Not confirmed: the exact business label of every Type-3 subcondition, the full authoritative SQL result shape behind `usp_getCharacterAvatarItem`, or any Server-side Emblem metadata mirror. No production code/SQL changes, build, DB runtime or live-client test.


## 43. Type-3 recursive predicate branch map — inventory and auxiliary-map paths

Additional disassembly of the cold fragments reached from `0x140CB7B10` shows that the Type-3 predicate is not a single inventory lookup. The Type155 evaluator counts EmblemInfo rows whose full predicate succeeds, so every branch below can affect the result.

- **Type-4 group branch:** recursively evaluates child descriptors from the vector at descriptor `+0xD0` (begin/end at `+0xD0/+0xD8`). A successful child is gated by a byte flag at child `+0x56`; exact flag meaning and AND/OR business semantics are not yet named.
- **Normal per-character item branch:** obtains the shared item context via `0x1412887B0`, then `0x1412889F0` resolves the descriptor key in `CClientItemList+0x20`, follows a Type-3 descriptor's linked `+0xB0` child and calls `0x141288B00`. The leaf selects a per-character Avatar Item index by Character ID and looks up ItemDescNum; record `NetItemInfo.m_count` at `+0x1A` must be positive.
- **Context fallback sets:** `0x141288A80` and `0x141288AC0` test DWORD keys against the two ordered maps at shared-context offsets `+0xE78` and `+0xE88`. These are membership checks, not progress counters; exact source/meaning of the two sets remains unresolved.
- **Auxiliary global map branch:** when descriptor `+0x4C` is nonzero or WORD `+0x02` equals `0xC8`, the predicate uses accessor `0x14128B280` (global map header at `0x142B43F40`) and membership helper `0x14128B630` (64-bit key lookup). A separate data-loading path calls this map builder with the resource label `EndGameBonus` (`0x1415D0E89` -> `0x1415D0EC0` -> `0x14128B280`/`0x14128B320`), so this map is associated with EndGameBonus data, not proven CollectiveAttr data. A related accessor `0x14128B8D0` initializes a separate map bundle at `0x142B43F60` with additional headers at `+0x18`, `+0x30`, and `+0x48`; the special `+0x138`/`0x438` branch reaches this bundle. The semantic owner of this second map bundle is not yet proven.
- **Nested child vectors:** non-Type-4 descriptors can recurse through child vectors beginning at `+0xB0` and `+0xB8`; child entries reuse the item/fallback selection rules. Exact vector schema and child flag semantics remain open.

Server implication: a faithful Type155 server implementation cannot be reduced to counting inventory rows alone. It must reproduce the EmblemInfo `fdHiddenRank` lookup, Type-3 linked descriptor, recursive group/child logic, and the relevant fallback/auxiliary maps from authoritative sources. No implementation is authorized until those map sources and semantics are grounded.

## 44. Correction: Type155 uses EmblemInfo fdItemNum at +0x3C and a conditional Base ItemDesc dispatch

A fresh disassembly/resource crosswalk supersedes the Type155 field and outer-dispatch interpretation in §42.

### Correct EmblemInfo field

For the R188607 Client resource `script/mission/tblEmblemInfo.txt`, the DWORD at Emblem record +0x3C is `fdItemNum`, not `fdHiddenRank`. Emblem 155 has `fdHiddenRank=true` (boolean display/visibility flag), `fdItemNum=41013`, and `fdFarmItemNum=41014`. The parser stores the boolean `fdHiddenRank` at +0x38 and the DWORD `fdItemNum` at +0x3C. In the active SQL mirror, `fdHiddenRank=1` is the boolean and `fdItemNum=41013` is the corresponding lookup key.

### Correct enumerator root and dispatch

`0x14104B1A2` reads `fdItemNum=41013`; `0x14104B1A6` searches global root `0x14298A300`. The root is CClientItemList/Base ItemDesc manager member +0x20, obtained from accessor `0x140031CD0` returning manager `0x14298A2E0`. The matched node payload is a Base ItemDesc descriptor.

The Type comparison at `0x14104B1FA` is on that Base ItemDesc parent at descriptor +0x20:
- Parent Type 3: follow parent +0xB0 and require a non-null linked descriptor before recursion.
- Parent non-Type-3: pass the original parent descriptor directly to recursive predicate `0x140CB7B10`.
- Missing Base ItemDesc tree entry: no recursive call for that Emblem.

ItemDescEx does not supply the initial tree lookup. Its loader attaches relations between Base ItemDesc records: `fdNum` selects the current parent; `fdVirtualItemDescNum` selects the related Base ItemDesc pointer; Type-3/non-Type-4 parents receive the +0xB0 relation, while Type-4 parents collect related child pointers at +0xD0. `fdSupplyItemDescNum` is a separate scalar and is not the relation pointer.

### Correct count interpretation

Type155 achievedPoint counts Emblem records whose Base ItemDesc lookup and conditional recursive predicate return success. It is not yet proven to be a Type-3-only count. The old 305 ItemDescEx matches are a relation-row census, not the full initial candidate gate; the 1,115 rows without ItemDescEx cannot all be declared skipped. Of those, 969 had a Base ItemDesc row and require parent-type classification; only the 146 with no Base ItemDesc row are excluded before recursion by the initial tree lookup.

This supersedes §42's claims that +0x3C is `fdHiddenRank`, that the initial tree entry is ItemDescEx, and that every Emblem must first pass an ItemDescEx Type-3/+0xB0 gate. The inventory leaf and generic kind-15 Server authority gap in §42 remain relevant, but the metadata gate must be restated as above.

Evidence: uploaded Client SHA-256 `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`; Emblem enumerator `0x14104B110–0x14104B34F`; Base ItemDesc manager accessor `0x140031CD0`; resource row Emblem 155 in blob `a4a0a507f4f5c273006143832a92ee942dcaed91`; loader mapping in recursive trace §§123–124. Static analysis plus prior user-supplied SQL counts; no active DB execution, C#/SQL change, build, or live-client test was performed.


## 54. Auxiliary Client map packet dispatch cross-check (2026-12-22)

A fresh pass over the exact Client packet dispatch switch 0x1406C7380 confirms that the two auxiliary-state sources must be investigated as separate packet families. This is a dispatch/parser observation only; it does not yet prove the callback's backing database or the complete map population lifecycle.

### Raw 6 — eServer_GET_PCROOMITEM_INFO

- The R188607 opcode table maps raw/logical 6 to eServer_GET_PCROOMITEM_INFO.
- The packet switch's jump-table entry for opcode 6 reaches parser block 0x1406C7D47.
- The block reads a 16-byte fixed header, a BYTE value, then a variable-length collection of records. Each collection record is parsed as two DWORD values. The parser compares the first DWORD with the header's DWORD selector and, for matching records, appends the record data to a temporary collection.
- The completed collection is passed through the client object's virtual callback at vtable offset +0x338.

This gives a concrete Client response parser and callback for the PCROOM item-info family. The callback's internal map target still needs to be traced from the receiver vtable and its population method before treating this packet as the definitive writer for the predicate's +0xE78 fallback map.

### Raw 430 — eServer_GET_MEMBERSHIPITEM_INFO

- The R188607 opcode table maps raw 430 to logical 712, eServer_GET_MEMBERSHIPITEM_INFO.
- The packet switch entry reaches 0x1406DEDE6, which delegates to 0x1407AA0E0.
- 0x1407AA0E0 reads exactly one BYTE from the packet and dispatches it through the client object's virtual callback at vtable offset +0x1AB8.

The parser proves a one-byte membership-item-info response path. It does not, by itself, prove that this byte populates the predicate's +0xE88 KeepItemList map; that callback must be followed before binding the names.

### Server-side consequence

The current Server branch's opcode table contains these symbolic opcode definitions, but the inspected AgentServer ClientConnection dispatch has no dedicated data-producing handler for either eServer_GET_PCROOMITEM_INFO or eServer_GET_MEMBERSHIPITEM_INFO. Existing MachineKeepItem/storage save-item handling is a different path and is not evidence for either Client auxiliary map.

Do not substitute the storage save-item list for MembershipItemInfo. Do not add speculative packet serializers or DB reads. Next, resolve the two Client virtual callbacks (+0x338, +0x1AB8) to their receiver methods, determine the exact item-key source and lifecycle, then compare with the current R188607 Server request/ACK route and database contract.

Evidence: uploaded Client SHA-256 9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4; dispatch switch 0x1406C7380; raw-6 parser 0x1406C7D47–0x1406C7E42; raw-430 parser 0x1406DEDE6 / helper 0x1407AA0E0; branch file AgentServer/AgentServer.Structuring.Opcode/R188607OpcodeTable.cs; AgentServer/AgentServer.Network.Connection/ClientConnection.cs; AgentServer/AgentServer.Packet.Send/MachineKeepItem.cs. Static disassembly and source inspection only; no production code, SQL, build, runtime or live-client test.


## 55. PC Room and Membership ACK receiver boundary — Client callback ABI confirmed

A focused second pass over the exact R188607 executable resolves the callback call sites more precisely. It also corrects the earlier shorthand that treated both callbacks as if they belonged to one receiver object.

### RawWire 6 — `eServer_GET_PCROOMITEM_INFO`

- Client dispatch case target: `0x1406C7D47`.
- The parser constructs a temporary collection at `[rsp+0x3918]`. It reads the fixed header and variable record collection before the dispatch tail.
- At `0x1406C7E18..0x1406C7E38`, it loads the receiver from `[client+0x6610]`, reads that object's vtable pointer, loads vtable slot `+0x338`, and calls it with the parsed collection pointer in RDX.
- This is a one-argument collection callback on the object stored at Client offset `+0x6610`. It is not the same receiver used by the Membership parser.
- The callback target's concrete method body and the downstream write to predicate context tree `+0xE78` are still not resolved. Do not label the callback as the PC Room fallback-map writer yet.

### RawWire 430 → Logical 712 — `eServer_GET_MEMBERSHIPITEM_INFO`

- Client dispatch case target: `0x1406DEDE6`, which calls `0x1407AA0E0`.
- `0x1407AA0E0` reads exactly one BYTE into a local at `[rsp+0x30]`.
- At `0x1407AA0FF..0x1407AA113`, it loads a different receiver from `[client+0x6618]`, reads that object's vtable pointer, and tail-dispatches through slot `+0x1AB8`, passing the byte in EDX.
- This is a one-byte callback on the object stored at Client offset `+0x6618`; it is not a collection callback and not the `+0x6610` object used by RawWire 6.
- The callback target's concrete method body and any write to predicate context tree `+0xE88` remain unresolved. The opcode name alone is not sufficient proof that the destination is the KeepItemList fallback tree.

### Server integration consequence

- The branch's R188607 opcode table declares RawWire 6 → Logical 6 and RawWire 430 → Logical 712.
- `ClientConnection` has a request handler for Logical 80 (`GET_AVATAR_ITEMS_REQ`), which feeds the Avatar Item cache used by Type155, but no corresponding inbound request dispatch for Logical 6 or Logical 712 was found in the inspected dispatch switch.
- The inspected tracked Server source contains no dedicated outbound packet serializer for either `GET_PCROOMITEM_INFO` or `GET_MEMBERSHIPITEM_INFO`. The opcode enum/table entries alone do not send either packet and do not populate the two predicate fallback sets.
- Therefore the current Server cannot claim complete parity for the Type155 fallback branches. Implementing a guessed response from `MachineKeepItem`, set-item metadata, or generic inventory rows would be incorrect: those are not yet proven to be the Client's two callback inputs.
- Required next proof is the vtable owner/initializer for objects at Client offsets `+0x6610` and `+0x6618`, followed by the concrete methods in slots `+0x338` and `+0x1AB8`. Only after those methods reveal the key/value schema and lifetime can the matching R188607 Server serializers and authoritative data providers be designed.

### Reproducible static evidence

- Raw 6 callback: `0x1406C7E18..0x1406C7E38`.
- Raw 430 dispatch: `0x1406DEDE6..0x1406DEDF9`.
- Raw 430 parser and virtual tail-call: `0x1407AA0E0..0x1407AA113`.
- Binary: uploaded `trgame_unpacked(1).exe`, SHA-256 `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`.
- Static disassembly and tracked-source inspection only. No runtime packet capture or live Client test was performed.
