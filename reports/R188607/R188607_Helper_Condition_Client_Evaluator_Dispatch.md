# R188607 Helper Condition — Client Evaluator Dispatch Reconnaissance

Date: 2026-12-15
Client: `trgame_unpacked(1).exe`
SHA-256: `9b7526b6b2bc49864e47cada8111c84923b9246c8d8dff4382358b241713057a4`
Server branch: `work/r187237-room-inner-opcode-compat`

## 1. Client manager routines identified

The Client binary contains the following `CTRGameMissionConditionManager` method strings and corresponding code references:

- `checkCompleteCondition`: string at VA `0x141F65340`; code reference in the `0x14172D8D0` routine.
- `getAchievedPoint`: string at VA `0x141F65400`; routine beginning at `0x14172DC30`.
- `_updateCondition`: string at VA `0x141F65568`; routine beginning at `0x14172D050`.
- Other manager strings identify `init`, `addProgressConditionList`, `reset`, and `removeProgressConditionList`; their full state-transition contracts are not established in this pass.

These functions are Client-side mission-condition evaluation and state-management code. Their existence does not prove that the Server has equivalent authoritative event sources.

## 2. Per-type evaluator dispatch

The `getAchievedPoint` routine at `0x14172DC30` dispatches on the condition record's `fdType` through a type-indexed jump table. The table covers values 2 through 157. The Helper resource set includes several types that take distinct code paths:

| Helper fdType | Client case target |
|---:|---:|
| 44 | `0x14172F4C5` |
| 65 | `0x1417321F4` |
| 152 | `0x14172DD56` |
| 153 | `0x141731FED` |
| 154 | `0x141732135` |
| 155 | `0x1417321CA` |

The cases are not one generic counter:
- Type 44 and type 65 perform condition-group lookups and iterate associated condition data, with calls into additional Client manager/state routines.
- Type 152 takes a short path that returns the DWORD at offset `+0x10` from the current condition-related object. The business meaning of this value is not assigned.
- Types 153, 154, and 155 call different Client subsystem routines and perform distinct calculations or lookups. Their gameplay semantics and authoritative Server equivalents are not yet proven.

The `_updateCondition` routine at `0x14172D050` receives a condition type, locates relevant condition data, calls `getAchievedPoint` on its update path, and updates the Client-side progress structures. Its preliminary type-indexed table at `0x14172D804` sets a control flag; it is not itself a semantic enum-to-event mapping.

## 3. Server validation implication

The existing Server `ConditionDBCheck` coverage still does not cover most Helper condition types. The Client evaluator confirms that at least types 44, 65, and 152–155 have distinct calculation paths, but it does not establish which Server gameplay events can safely reproduce those values.

Do not add a generic handler that accepts client-reported achieved points, and do not map these type numbers to Server events by numeric similarity or by the Client method's existence.

## 4. Exact next work

1. Trace the data/state dependencies called by each Helper type case, starting with 44, 65, and 152–155.
2. Identify which inputs originate from actual game-mode completion, inventory/account state, event counters, or other Client-only state.
3. For each type, locate an existing authoritative Server event/state equivalent; classify it as supported, partially supported, or unavailable.
4. Only then design a Server-owned Helper progress evaluator and atomic Reward Step claim transaction.

## Verification boundary

- Static disassembly only.
- No Server source changed.
- No opcode mapping approved.
- No SQL schema or procedure inferred.
- No build, runtime, packet capture, or live Client test performed.


## 5. Deeper dependency trace — 2026-12-15

### Type 44

The type-44 case begins at `0x14172F4C5`. It resolves a per-type condition object through `0x141721900`, initializes a temporary collection, and reads the condition's child/group data through `0x14171C9E0`. For child entries whose object field at +0x10 equals `0xF4240` (1,000,000), it takes a distinct path and requests child condition type 31; otherwise it requests type 80. The type-31 path consults a Client manager through `0x14010EF50` / `0x14010EFE0` and `0x141956550`, then scans another collection comparing a 16-bit field at +0x10. This establishes nested/grouped Client condition evaluation and additional subsystem dependencies, but does not establish the gameplay event or Server equivalent.

### Type 65

The type-65 case begins at `0x1417321F4`. It resolves the condition's type-specific object through `0x141721900`, iterates a collection of pointers, and checks nested condition objects. One branch tests a field at +0x10 against `0xF4240`, requests a child type-1 condition, and uses the result of `0x141732690` to query a nested condition record. The branch also examines another condition field at +0x14 and may query child type `0x93` (147). This is another nested condition/group evaluator, not a single counter. The exact meaning of the numeric sentinel and child types remains unassigned.

### Type 152 — correction to the initial short-path description

The type-152 case target is `0x14172DD3D` through `0x14172DD56`. It first obtains a Client manager via `0x141043A30`, reads the current condition object's DWORD at +0x10, and passes it to `0x141047460` for a validity check. Only if that check succeeds does it return the DWORD at +0x10 as achieved point. Therefore the return is conditional on a Client subsystem validation; it is not an unconditional field read. The manager singleton and validator semantics are still unresolved.

### Types 153–155

- Type 153 case target `0x141731FED`: resolves the condition object using `0x141721900`, initializes a temporary 0x18-byte object, queries a child type-0x98 (152) condition through `0x14171C9E0`, then uses collection/map helpers and a floating-point calculation. A branch uses internal key/value data and special handling when a field equals 9. The source subsystem and gameplay meaning remain unresolved.
- Type 154 case target `0x141732135`: initializes a temporary 16-byte object, obtains a Client manager via `0x141105000` / `0x1411050D0`, performs a lookup through `0x140075D80` and `0x1405CB370`, then resolves a value through `0x14012BE80` / `0x140072310`; when lookup misses it falls back to a tree lookup. The returned DWORD is divided by 100 using a constant-multiply sequence. This proves manager-backed lookup and scaling, not the business meaning of the value.
- Type 155 case target `0x1417321CA`: obtains a Client manager via `0x141043A30`, calls `0x14104B110`, then queries a collection/container using `0x14034FCD0`; the returned count/value is used as the achieved point. The underlying manager and collection semantics are unresolved.

### Validation boundary

These cases show the Client computes progress from several distinct state stores and nested condition resources. They do not identify authoritative Server-side event producers. In particular, no type should be enabled in Server `ConditionDBCheck` merely because the Client has an evaluator. Keep client-supplied achieved-point updates untrusted for Reward Step authorization.


## 2026-12-15 follow-up — RTTI identifies the type-152/type-155 data owner

- Rechecked the SHA-verified Client binary and followed the singleton accessor used by condition types 152 and 155: `0x141043A30` returns the TLS-backed object rooted at `0x142B2F4F0`.
- The object's vftable at `0x141ECCFA8` has an MSVC Complete Object Locator whose TypeDescriptor resolves to `.?AVCTREmblemManager@@`. This positively identifies the owner as `CTREmblemManager`; it supersedes the prior generic label “Client manager singleton.”
- Constructor `0x1410437E0` initializes several tree/list containers and calls resource loaders using these exact paths: `script/mission/tblEmblemInfo.txt`, `script/mission/tblEmblemPositionInfo.txt`, `script/mission/EssenEmblemMissionInfo.txt`, and `script/mission/CharTitleInfo.txt`.
- Type 152's path uses `CTREmblemManager` plus `0x141047460` to validate a condition key against manager-owned tree data before returning the condition object's DWORD at +0x10.
- Type 155 calls `CTREmblemManager` method `0x14104B110`, which iterates manager-associated tree data and appends matching record pointers to a vector; the caller then passes the result to a collection/count helper. This is an EmblemManager-backed collection query, but the exact Helper condition meaning is not proven.
- The Client Emblem UI also calls `0x14104B110` while building an Emblem mission list. This corroborates the method's Emblem subsystem context, not the semantics of the Helper condition or the Server-side event that updates its state.
- Type 153 remains on a separate manager path at `0x141105000` / `0x1411050D0`; its type/class identity and gameplay meaning are not yet established.
- Decision: classify Helper types 152 and 155 as EmblemManager-backed Client evaluators. Do not label them as a specific emblem count/progress event or add Server validation until the corresponding Client state mutations and authoritative Server event source are traced.
- No Server source, mapping, SQL, or config changed. No build/runtime/live Client test.


## 2026-12-15 follow-up — Emblem ACK parser and Server stub crosswalk

- Active R188607 mapping table maps raw939 to logical eServer_EMBLEM_USER_INFO_LIST_ACK (254), raw1056 to logical eServer_EMBLEM_EVENT_LIST_ACK (567), raw48 to USER_INFO_LIST_REQ (110), and raw146 to EVENT_LIST_REQ (1615). These are mapping-table facts only; no new mapping approval is made.
- Client receive dispatcher raw939 case target is `0x1406D0338`: reads a 32-bit count, then each record through a 16-byte reader (`0x140761F60`), appends/inserts the records into a container, and calls the event-handler virtual slot at vtable offset `+0x860`.
- Client receive dispatcher raw1056 case target is `0x1406D0280`: reads a 32-bit count, then each record through a 24-byte reader (`0x140761DF0`), appends records, and calls the event-handler virtual slot at vtable offset `+0x858`.
- Server `ClientConnection` dispatches the two corresponding logical requests to `UnknownHandle.Handle_FF6802` / `Handle_FF6602`. `UnknownPacket13` sends a fixed body consisting of count=1 plus one 16-byte record; `UnknownPacket12` sends count=0. This is a direct protocol-shape crosswalk for the existing stubs, but the 16-/24-byte record field semantics are not assigned.
- The 16-byte fixed User Info row has the same stride the Client parser consumes, but its constant values cannot be interpreted as actual user Emblem progress without the callback/data-owner trace. Event List's empty count is structurally valid but may not satisfy missions that depend on those records.
- Server has a real eServer_EMBLEM_ACQUIRE_REQ handler (logical 995 / raw1366) calling `usp_emblem_AcquireEmblem`; no dynamic user-info/event-list handler was found in the inspected dispatch path. The Client `CTREmblemManager` dependency for Helper types 152/155 therefore remains unsupported by a complete Server-side data path.
- No Server source, opcode approval, SQL, or config changed. No build/runtime/live Client test.


## 2026-12-15 follow-up — Emblem ACK callback dispatch and manager-field separation

- Verified `CTRNetEventHandler` vftable entries used by the two Emblem ACK parser cases: slot `+0x858` points to `0x1415ECBF0`; slot `+0x860` points to `0x140029BC0`, which is a bare `ret 0x0` default stub.
- The raw1056 Event List ACK callback at `0x1415ECBF0` calls `CTREmblemManager` accessor `0x141043A30` and forwards the parsed 24-byte record vector to manager method `0x141049100`. That method iterates 24-byte records and inserts them into the manager's tree at object offset `+0x30` (keyed by the first DWORD; remaining payload is copied into the stored node without semantic field names).
- The raw939 User Info List ACK parser does parse count + 16-byte records, but then invokes the default no-op callback at slot `+0x860`. Therefore the current Client path does not forward that parsed vector into CTREmblemManager through this callback. Server's hardcoded one-row UnknownPacket13 payload is structurally parsed but has no effect through this callback.
- Important separation: type152's validator `0x141047460` and type155's method `0x14104B110` both traverse the CTREmblemManager tree rooted at object offset `+0x10`; the Event List ACK callback above updates the separate tree at `+0x30`. Do not claim raw1056 Event List data is the direct input to types152/155 without proving cross-map linkage.
- Current result: CTREmblemManager is confirmed as the subsystem; its +0x10 static/config tree and +0x30 event-list tree are distinct. The exact type152/155 semantics and state mutation path into the +0x10 tree remain unresolved. Server's Event List response is empty, while User Info is fixed and its Client callback is no-op.
- No Server source, opcode approval, SQL, or config changed. No build/runtime/live Client test.


## 2026-12-15 follow-up — +0x10 Emblem metadata tree provenance

- Constructor `0x1410437E0` calls loader `0x141043D80` with `script/mission/tblEmblemInfo.txt`. At loader entry, `rbx` is the CTREmblemManager object; it sets `r14 = rbx + 0x10`, clears that tree through `0x14104BAD0`, then parses the local text resource and inserts entries into the manager-owned tree.
- Both type152 validator `0x141047460` and type155 enumerator `0x14104B110` read the CTREmblemManager tree at object offset `+0x10`. Therefore their shared lookup source is the local EmblemInfo metadata tree, not the separate `+0x30` tree populated by raw1056 Event List ACK callback `0x141049100`.
- Type152's validator additionally obtains another TLS singleton through `0x140031CD0` and checks a secondary tree using a value from the EmblemInfo node. Type155 similarly filters enumerated EmblemInfo nodes using another global runtime-state object (`0x14298A300`) and predicate `0x140CB7B10`. The second manager's semantic identity and state update path remain unresolved.
- Refined interpretation: types152/155 are EmblemInfo-metadata-backed Client evaluators that also consult separate Client runtime state. Do not call them simply “Emblem event count” or equate them to Event List ACK records. Exact business semantics and Server-side authoritative state remain unproven.
- Server's only inspected Emblem mutation endpoint remains eServer_EMBLEM_ACQUIRE_REQ -> usp_emblem_AcquireEmblem. No corresponding dynamic state read/refresh handler is implemented for User Info List; its response remains fixed and its Client callback is a no-op.
- No Server source, opcode approval, SQL, or config changed. No build/runtime/live Client test.


## 2026-12-15 follow-up — Client Emblem notification mutation routes

- Extended the Client receive-dispatch trace across the Emblem notification/ACK family. Raw979 `EMBLEM_FIRST_COME_FIRST_SERVED_EVENT_END_NOTIFY` (`b4 b1`) reads a 32-bit key plus one byte and calls CTRNetEventHandler slot `+0x880` (`0x1415ECE00`). That wrapper obtains the Emblem event manager context and calls `0x1413AF690` with the key and byte.
- `0x1413AF690` looks up the key in `CTREmblemManager` tree `+0x10`. Under its guarded branch it writes DWORD 1 to the matching node's field at `+0x58`, then calls Mission manager method `0x141726E30` with the same key and invokes further Emblem/UI state handling. This is a confirmed Client-side state mutation associated with raw979, but the `+0x58` field is not directly read by the type152/type155 methods inspected so far.
- Raw998 `EMBLEM_ACQUISITION_NOTIFY` (`b4 b4 str16`) parses two DWORDs plus a 16-byte string and calls slot `+0x888` (`0x1415ECE40`), which forwards those values to `0x1413AFA40`. That routine also looks up `CTREmblemManager +0x10` and processes Emblem event metadata. Exact semantic field names and the complete mutation effects remain unassigned.
- Raw1778 `EMBLEM_ACQUISITION_USER_LIST_ACK` (`b2 b4`) parses a signed 16-bit status, a 32-bit count, then a variable-length sequence per entry: a 16-bit string byte length, that many string bytes, and a 32-bit value. The parser builds 0x28-byte in-memory vector records (a string object at +0x00 and the DWORD at +0x20) before calling slot `+0x890` (`0x1415ECE80`). This is not a fixed 24-byte wire record. The callback gates UI/list construction on status 4 and passes the parsed vector into `0x14183CDC0`; no direct write to the Type155 secondary state map at `0x14298A300` was established.
- Raw1648 `EMBLEM_ACQUIRE_ACK` (`b16`) reaches slot `+0x870` (`0x1415ECCF0`), which forwards event code `0xF1` into a generic UI/event dispatcher. It does not directly establish the type152/type155 runtime-state map update.
- Types152/155 still perform a join from CTREmblemManager `+0x10` metadata through each metadata node's DWORD at `+0x3C` into a separate TLS manager tree at `0x14298A300` (accessor `0x140031CD0`); type155 additionally applies predicate `0x140CB7B10` to the associated state record. The identity and authoritative update path for that secondary map remain open.
- Server source currently has the Emblem Acquire request path, but no confirmed dynamic send route for raw979/raw998 notifications and no dynamic acquisition-user-list response. Do not infer that the existing Acquire ACK completes the Client's broader Emblem state flow.
- No Server source, opcode approval, SQL, or config changed. No build/runtime/live Client test.


## 2026-12-15 follow-up — Corrected secondary data owner and exact type-152/type-155 join

- Corrected the prior shorthand that called `0x14298A300` the TLS object root. The accessor `0x140031CD0` is a TLS accessor using slot/index `0x2c`; it returns the `CClientItemList` object rooted at `0x14298A2E0`. The `CClientItemList` vftable is `0x141E80C70`; its MSVC RTTI TypeDescriptor resolves to `.?AVCClientItemList@@`. Its object tree at offset `+0x20` is rooted at global `0x14298A300`.
- `CClientItemList` constructor `0x140CBDAA0` installs that vftable and initializes its containers; initializer `0x140CBE670` clears/reinitializes its nested collections. The lookup helper `0x140CC5800` searches the `+0x20` tree by DWORD key and returns the associated record pointer only when the record's DWORD at `+0x20` equals 3 and its pointer at `+0xB0` is non-null.
- Exact type152 path: `CTRGameMissionConditionManager::getAchievedPoint` calls `CTREmblemManager` accessor `0x141043A30`, then validator `0x141047460` with the condition object's DWORD at `+0x10`. The validator searches Emblem metadata tree `CTREmblemManager +0x10`; from the matched metadata node it reads DWORD `+0x3C`, obtains `CClientItemList` via `0x140031CD0`, looks up that key in `CClientItemList +0x20`, checks record type 3 and non-null `+0xB0`, then invokes predicate `0x140CB7B10`. Only when this validation succeeds does type152 return the original condition DWORD `+0x10`.
- Exact type155 path: it calls `CTREmblemManager::0x14104B110`, which walks the Emblem metadata tree `+0x10`; for each metadata node it reads DWORD `+0x3C`, searches the `CClientItemList +0x20` tree at `0x14298A300`, applies the same type-3 / non-null `+0xB0` gate and predicate `0x140CB7B10`, and appends qualifying Emblem metadata record pointers to the output vector. The evaluator then returns the resulting vector count.
- Predicate `0x140CB7B10` inspects a substantial item/record object graph (including type codes, vectors and nested item records); the exact business meaning of the predicate and the EmblemInfo `+0x3C` column name remain unresolved. This supports the narrower description “Emblem metadata joined to ClientItemList records and filtered by the Client predicate,” not an asserted Emblem ownership/count/reward meaning.
- This correction supersedes earlier shorthand saying `0x14298A300` itself was the TLS root. The root is `0x14298A2E0`; `0x14298A300` is its `+0x20` tree sentinel/root. It also clarifies that types152/155 do not directly read the raw1056 Event List ACK tree at `CTREmblemManager +0x30`.
- No proof yet identifies which packet/resource update path populates the relevant `CClientItemList +0x20` records. No Server-side authoritative equivalent is established. No Server source, opcode, SQL, or config changed; no build/runtime/live Client test.


## 2026-12-15 follow-up — CClientItemList is a local item-definition catalog, not proven user inventory

- Additional RTTI/string/call-chain analysis narrows the role of `CClientItemList`: its binary contains the concrete methods/log strings `CClientItemList::_loadItemDesc`, `_loadItemDescEx`, `_loadFarmItem`, `getItemInfo`, and `getMaxExpFromPetLevel`. The loader path at `0x140CE5200` resets the object via `0x140CBE670`, then calls `_loadItemDesc` (`0x140CC1520`), `_loadItemDescEx` (`0x140CC3430`), `_loadFarmItem` (`0x140CC4110`), and further item-definition loaders. The item-description loader has duplicate-item validation and parses structured text rows.
- Client resources in the same `script\ClientItemInfo` resource family include `tblAvatarItemDesc.txt`, `tblAvatarItemDescAttr.txt`, `tblAvatarItemDescEx.txt`, and `tblAvatarItemDescLevelLimit.txt`; the farm metadata family includes `script\farm\tblFarmItem.txt` and `tblGameFarmItemAttr.txt`. The exact resource file passed to the specific loader invocation was not conclusively tied to the Emblem lookup during this pass, so do not state that a particular one is the sole source of the `+0x20` tree.
- Consequently, the `CClientItemList +0x20` tree used by condition types 152/155 is part of the Client item-definition catalog subsystem. There is no evidence in the traced join that it is a per-user ownership/inventory store. This supersedes the earlier loose phrase “runtime-state manager” for this tree.
- Refined condition description: type152 validates a configured Emblem metadata key by joining its EmblemInfo node `+0x3C` to a CClientItemList item-definition entry and running a Client-side record predicate; type155 enumerates EmblemInfo nodes and counts those whose linked item-definition entry passes that predicate. This proves a metadata/item-definition relationship, but not the exact user-visible mission semantics or an authoritative gameplay progress event.
- The missing dynamic Emblem Event List/User Info Server handlers previously documented are separate protocol gaps, but they are not established dependencies of type152/155: those evaluators use Emblem metadata tree `+0x10` and CClientItemList tree `+0x20`, not the Emblem Event List ACK tree `+0x30`. Do not implement Emblem list handlers solely to support types152/155.
- No Server source, opcode, SQL, or config changed. No build/runtime/live Client test.


## 2026-12-15 follow-up — Type154 data owner and Alchemist event producers

- Corrected condition-number attribution: the manager accessor `0x141105000` / map accessor `0x1411050D0` belongs to condition type154 at evaluator case `0x141732135`, not type153. Type153 remains the nested condition path at `0x141731FED` that queries child type152 (`0x98`).
- Type154 obtains a TLS-backed state structure at `0x142B3B860`; its map is the subobject at `+0x40`. The evaluator reads a key from the condition data, looks it up in this map, and converts the mapped integer to a value scaled by 1/100. The constructor/initializer maps keys 0,1,2,3,5–15 to fields/computed values from the state structure; key4 is not inserted in the inspected initialization. Exact labels for these fields remain unknown.
- Identified two concrete Client event producers for this state:
  - `CTRNetEventHandler::onRecvAlchemistMixEndOK` (`0x1415F15D0` path) calls `0x1411050F0` with an item descriptor key and delta 1. That updater consults `CClientItemList` item metadata and increments one of state fields `+0x28`, `+0x2C`, or `+0x30` according to the item metadata WORD at `+0x2` (observed accepted values `0x03FC`, `0x0401`, `0x0BB8`, `0x0BB9`, `0x1388`). Do not assign names to those item-type codes.
  - `CTRNetEventHandler::onRecvAlchemistEnchantGradeOK` (`0x1415F1830` path) resolves the item through `CClientItemList` and calls `0x141105220` with its item record. That path reaches `0x141104B90`, which updates additional manager counters after inspecting item metadata / grade-like values. Exact counter semantics remain unresolved.
- These callbacks also emit other legacy mission condition updates (Mix path includes type22 and other IDs; Enchant path includes types91,126,129). Those are separate condition IDs and do not prove that Helper condition154 is equivalent to any one of them.
- Server crosswalk: `AgentServer/AgentServer.Packet/AlchemistHandle.cs` has `Handle_AlchemistMix` and `Handle_AlchemistEnchantGrade`; they call `usp_alchemist_mix_new` and `usp_alchemist_enchantGrade_new` respectively, then send the corresponding ACKs. Mix also calls `usp_IndividualRecordUpdateMiscellaneous` with alchemistCount=1; Enchant calls it with enchantCount=1. These are existing authoritative success boundaries for the operations, but no direct `MissionHolder.UpdateByCondition` call is present in these handlers. SQL procedure bodies and Helper type154 key-to-counter mapping remain unknown.
- This is a stronger candidate source for type154 than the previous unidentified-manager label: classify it as an Alchemist-related Client counter evaluator with two proven ACK-side event producers, but do not yet map condition154 to a specific Alchemist operation/counter. Obtain the actual Helper condition resource rows or further Client call traces before implementing Server progress.
- No production source, opcode, SQL, or config changed. No build/runtime/live Client test.


## 2026-12-15 follow-up — Alchemist protocol and Server dispatch confirmation

- Revalidated the Client opcode CSV and active Server `R188607OpcodeTable.cs` together:
  - Client raw221 = logical `eServer_ALCHEMIST_MIX_REQ` (48); Server `ClientConnection` dispatches it to `AlchemistHandle.Handle_AlchemistMix`.
  - Client raw1450 = logical `eServer_ALCHEMIST_ENCHANT_GRADE_REQ` (293); Server dispatches it to `AlchemistHandle.Handle_AlchemistEnchantGrade`.
  - Client raw562 = logical `eServer_ALCHEMIST_MIX_ACK` (1953); this is the ACK whose Client callback is `onRecvAlchemistMixEndOK`.
  - Client raw686 = logical `eServer_ALCHEMIST_ENCHANT_GRADE_ACK` (1515); this is the ACK whose Client callback is `onRecvAlchemistEnchantGradeOK`.
- This closes the packet-level link between the Client event producers and existing Server success handlers. It does not establish the mapping from Helper condition154's configured map key to any particular Alchemist counter.
- No code or opcode mapping changed; this was a source/CSV cross-check only.


## 2026-12-15 follow-up — Type154 counter-map key/field crosswalk

- Fully decoded the initializer `0x141104DE0` for the type154 TLS state object. It constructs the map at object `+0x40` and inserts these key -> source-field pairs (all source fields are DWORD unless noted): `0 -> derived time/account value`; `1 -> +0x08`; `2 -> +0x04`; `3 -> +0x0C`; `5 -> +0x10`; `6 -> +0x14`; `7 -> +0x18`; `8 -> +0x2C`; `9 -> +0x28`; `10 -> +0x20`; `11 -> signed WORD +0x1C`; `12 -> +0x30`; `13 -> +0x24`; `14 -> +0x34`; `15 -> +0x38`. Key `4` is not inserted by this initializer.
- Type154's evaluator obtains the key from its parsed condition object, looks up the corresponding map value, and converts/scales the value by 1/100. This confirms the condition's numeric parameter selects one of the state counters/derived metrics; it does not identify which key Helper mission resources actually configure.
- Counter writers found in this pass:
  - `0x1411050F0` updates object fields `+0x28`, `+0x2C`, or `+0x30` after looking up an item descriptor in CClientItemList and comparing item metadata WORD `+0x2` to `0x03FC`, `0x0401`, `0x0BB8`, `0x0BB9`, or `0x1388`.
  - `0x141104B90` updates fields `+0x1C` / `+0x20` after inspecting a record's `+0x1C` and a derived float/integer grade value; this is reached from `0x141105220` used by the Client Alchemist callbacks.
  - `0x1411052B0` increments `+0x30` for event key12, `+0x34` for key14, `+0x38` for key15, and `+0x24` for key13. One observed caller `0x1410DA6D0` passes key12; that caller's business event identity remains unresolved.
- Thus map keys 8,9,10,11,12,13,14,15 point to fields with known update paths, some linked to Alchemist ACK callbacks. Do not infer the exact business meaning of any counter or the condition154 resource key without the external Helper condition rows.
- This narrows future Server implementation: if the Helper resource key is established, the matching Server success event may be mirrored at its authoritative operation boundary. No direct client-supplied kind15 progress should be trusted as proof of completion.


## 2026-12-15 addendum — Helper resource Type154 row crosswalk

External resource revalidation against `Vaelith7K/TalesRunner-R188607-Server-Research` (CategoryInfo blob `5f115adf89abef74c815b5898b1a74f920f99857`, ConditionGroupList blob `63760bde61c1836a1bbe0880357c5fddbc4286bb`, ConditionGroup blob `153ac214aa96134edf33c6b3d32bf4758f303804`) confirms the correct join is 103 Helper MissionIDs, 103 GroupNums, and 263 condition rows. Exactly one Helper condition is type154:

| MissionID | GroupNum | ConditionNum | fdType | fdOperatorType | fdGoalPoint | fdAccumulative |
|---:|---:|---:|---:|---:|---:|---|
| 23693 | 13284 | 62129 | 154 | 2 | 2,100,000,000 | true |

The Helper mission resource and step resource counts remain 103 missions and 320 StepInfo rows. An intermediate count of 104 missions / 321 steps was caused by counting UTF-8 BOM-prefixed header rows as data and is withdrawn.

The ConditionGroup parser layout report proves record +0x10 is `fdGoalPoint`. The type154 evaluator performs a lookup against the Alchemist-counter map, but the lookup key has not been proven to equal ConditionNum 62129 or fdGoalPoint 2,100,000,000. Keep the exact key crosswalk unresolved; do not add a Server progress rule from this single row alone.

No Server code, opcode mapping, SQL, or config changed. No build/runtime/live Client test.


## 2026-12-15 addendum — Type 154 key correction (supersedes earlier tentative note)

The verified Client EXE trace in `R188607_Helper_Type154_Key1_State_Payload_Trace.md` supersedes any earlier wording that Type 154 obtains its map key from the condition record. The Type-154 branch initializes and uses constant Map Key 1; the map initializer backs key 1 with DWORD state +0x08. Client callback `0x1415ED490` copies a 24-byte payload into state +0x04..+0x1B, so state +0x08 comes from payload DWORD +0x04, then emits a Client Mission event record (154,1). The raw receive opcode and Server-side payload source are still unknown. Do not label the callback as Alchemist Mix/Enchant or StatSystem MyInfo without tracing its indirect dispatch registration.


## 2026-12-15 definitive correction — Type154 is Individual Game Record distance, not an Alchemist counter

The earlier sections above that classify Type154 as an Alchemist-counter evaluator, describe its map key as condition-record-derived, or leave its raw receive source unknown are historical hypotheses and are superseded.

Verified final chain:
- raw1989 `eRoom_INDIVIDUAL_GAME_RECORD_NOTIFY`, Client descriptor b24 -> receive case `0x1406D07CB` -> `CTRNetEventHandler` vtable slot292 (+0x920) -> callback `0x1415ED490`.
- Callback A copies 24 bytes to the shared Individual Record condition-state object +0x04..+0x1B and emits Mission event (154,1).
- The Type154 evaluator uses constant Map Key1 -> state +0x08 -> callback A payload DWORD +0x04.
- Server RoomServer serializer `GameRoom_UpdateIndividualGameRecord` writes playCount, distance, clearCount, firstCount, secondCount, thirdCount; distance is the second DWORD.
- The evaluator divides this value by 100. Thus Type154 achievedPoint is Server-returned Individual Game Record distance /100.

The shared state object also receives raw1124 `eServer_INDIVIDUAL_MISCELLANEOUS_NOTIFY` through slot293 / callback `0x1415ED570`, which copies 32 bytes to +0x1C..+0x3B. This explains why the initializer contains miscellaneous counters including Alchemist/Enchant-related fields; it does not make Type154 itself an Alchemist counter.

The earlier Alchemist Mix/Enchant callback and counter-writer findings may describe other fields/condition types in this shared state, but they are not the source for Type154 key1. Do not use them to authorize Helper Type154 progress.

Definitive evidence: `R188607_Helper_Type154_IndividualGameRecord_Receive_And_Server_Crosswalk.md`. The Server now also overrides kind15 Type154 progress from `usp_IndividualRecordGetGame.fdDistance / 100`; see `R188607_Helper_Type154_ServerProgress_Authoritative_Read_Guard.md`.


## 2026-12-15 addendum — Resource semantics correction for Types152/153/155

The earlier generic description of Types152–155 as separate Client subsystem paths is retained, but the Helper resource join now establishes their mission-level meaning more precisely:
- Type152 and Type153 are paired in each of 13 missions (23773–23785) whose GroupDesc describes a character-stat threshold (dash gauge, bonus EXP/TR, evasion, speed, luck, landing-dash duration, boss damage, attack power).
- Type152 rows use operator0 and their GoalPoint values are attribute-key candidates: 231, 2, 1, 287, 17, 256, 9, 120, 121, 87, 185, 322, 214.
- Type153 companion rows use operator2, sentinel GoalPoint 2.1b, accumulative=true. Strongly supports Type152 as a stat selector and Type153 as the current stat evaluator, but the exact Client pointer/dataflow and formula are not yet proven.
- Type155 is only Mission23769, GroupDesc "칭호 %d개 획득" (acquire a number of titles). It is not the same condition family as the 152/153 stat missions.
- Server has a stat source foundation: Account.getAttr reads charAbilityAttr; Account.encodeUserCharAttr separately loads active StatSystem bonuses through StatSystemSp.LoadActiveBonuses and CUserItemAttrManager adds them for Client serialization. This creates an important validation detail: getAttr alone is not proven equivalent to the Client's stat evaluator. Boss damage missions 23781–23784 explicitly exclude StatSystem bonuses.
- Previous Section17 claim grouping Types152/155 as Emblem-backed is superseded by Reward Reference Analysis Section19. Type155 title ownership remains unresolved; StatSystem page fdTitle strings are page labels, not acquired title records.
- No code/protocol/SQL changes.


## 2026-12-15 definitive Type153 stat-evaluator disassembly

Client executable: `trgame_unpacked(1).exe`, SHA-256 `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`.

The Type153 case at Client VA `0x141731FED` was disassembled directly and its immediate callees inspected:

1. It retrieves the nested child condition of type `0x98` (decimal 152) from the current condition group. The selected child record's DWORD at +0x10 is passed as the stat selector.
2. It calls `0x140711F30` with the current Client account/stat context and that selector. The callee performs a selector-keyed lookup in the account attribute tree and returns a Single-precision value (the selected attribute value).
3. It tests the selector through `0x141943EA0`. The accepted selector set is exactly `{1, 2, 9, 87, 121, 185, 231, 256, 287, 322}`.
4. For selectors in that set, it adds float `0.003` (RDATA value `0x14259584C`) and multiplies by `100.0` (RDATA value `0x142595F40`), then converts with `cvttss2si` (truncate toward zero). Other selectors are converted directly from the returned float using `cvttss2si`.
5. Selector 9 has an additional branch: it adds a separate DWORD returned by `0x1409FDAE0`, which reads account-context offset +0x66F8. The business meaning and persistence source of this extra value are not yet identified.

This confirms Type153 is a stat-value evaluator keyed by the paired Type152 child GoalPoint/selector; it is not an Alchemist counter. The 13 Helper resource missions 23773–23785 use selectors `231, 2, 1, 287, 17, 256, 9, 120, 121, 87, 185, 322, 214`. The selector conversion is not uniform: only the ten-value whitelist receives the +0.003 and ×100 transform.

Server comparison at current branch source:

- `Account.getAttr(short, out float)` returns `charAbilityAttr.m_characterAttr.m_attr.m_mapAttr` directly.
- `Account.encodeUserCharAttr` separately calls `StatSystemSp.LoadActiveBonuses` and passes those bonuses to `CUserItemAttrManager.encodeUserCharAttr`, where they are merged into the serialized character attributes.
- Therefore the existing `Account.getAttr` alone is not evidence of parity with the Client Type153 lookup for attributes that may include StatSystem bonuses. The exact Client source of the Type153 account attribute tree and the special selector-9 +0x66F8 value must be reconciled before implementing a claim-time evaluator. Resource notes explicitly exclude StatSystem bonuses for missions 23781–23784; preserve that per-mission distinction.

Type155 remains unresolved. Current Server source exposes only `Mission.Handle_AcquireEmblem` calling opaque `usp_emblem_AcquireEmblem(userNum, emblemNum, rankResult=true)` and emits a fixed `AcquireEmblem_ACK`. No authoritative per-user acquired-title count/list loader or SQL definition was found in this source pass. Static `tblEmblemInfo` metadata is not proof of user ownership, and the Client's secondary runtime-state join still needs an ownership crosswalk.

Verification: direct static disassembly of the SHA-verified Client, R188607 resource crosswalk, and current Branch C# source inspection. No production C#, opcode, SQL, migration, or config changed. No DB execution, build, runtime, or Live Client test.

Next: identify the Client backing source for account attributes and selector-9 extra value; map the Server StatSystem bonus inclusion rules per Helper mission; continue Type155's secondary Emblem-state ownership crosswalk. Keep Reward Step implementation blocked on authoritative progress plus the existing class-100/class-2904 atomic claim boundary.


## 2026-12-15 definitive Type152 Emblem/item gate crosswalk

A focused re-disassembly of the Type152 jump-table target corrected the interpretation of the paired Type152/153 path:

- Type152 case begins at Client VA `0x14172DD3D`. It obtains the `CTREmblemManager` singleton (`0x141043A30`) and calls `0x141047460` with the condition record DWORD at +0x10 (the Helper resource GoalPoint).
- `0x141047460` looks up that GoalPoint in the EmblemInfo metadata tree at manager +0x10. If a metadata node exists, it reads the linked DWORD at metadata-node +0x3C, looks that key up in the secondary Client item/state tree at `0x14298A300`, resolves the associated item data, and delegates to predicate `0x140CB7B10`. Type152 returns the original GoalPoint only when this gate succeeds; otherwise it returns zero.
- The Type153 evaluator then obtains the nested Type152 child and uses that same GoalPoint as the stat selector described above. Therefore the paired stat-threshold path is not merely a stat read: it also requires the Client's EmblemInfo-linked item/state predicate to pass for the configured selector key.
- Type155's `0x14104B110` enumerates EmblemInfo nodes, follows the same +0x3C link into the secondary tree, applies `0x140CB7B10`, and collects only nodes that pass. The Type155 evaluator returns the resulting collection size. This is consistent with counting qualifying/acquired title records, but the exact semantic name and Server ownership equivalent of the nested item predicate are not yet proven.

The secondary tree/predicate should not be casually renamed “owned emblem list”: its exact C++ type and item eligibility rules remain unresolved. The current Server's opaque `usp_emblem_AcquireEmblem` success call and fixed ACK do not expose the user list/count needed to reproduce this gate. Static EmblemInfo metadata alone is insufficient. A Type152/153 claim validator must first establish the corresponding Server-side Emblem/item eligibility check; a Type155 validator must count the same qualifying records only after the item predicate and ownership data contract are understood.

Verification: direct disassembly of the SHA-verified Client executable and comparison with current R188607 Server source. No production code, opcode, SQL, migration, or config changed; no DB, build, runtime, or Live Client test.


## 2026-12-15 critical dispatch-table correction — Type152 is NOT Emblem-gated

This section supersedes the immediately preceding “Type152 Emblem/item gate crosswalk” addendum. That addendum misidentified the shared jump-table fall-through block at `0x14172DD3D` as the Type152 case. Reconstructing the two-stage dispatch table (type-2 -> byte slot -> signed relative target) gives the actual targets:

| fdType | Dispatch slot | Actual target |
|---:|---:|---:|
| 152 | 74 | `0x14172DD56` |
| 153 | 75 | `0x141731FED` |
| 155 | 77 | `0x1417321CA` |

- Actual Type152 target `0x14172DD56` simply returns the condition record DWORD at +0x10 (the GoalPoint) into the achieved-point result. It does not call CTREmblemManager, EmblemInfo, or the secondary item/state predicate.
- Type153 target `0x141731FED` obtains the nested Type152 condition (type 0x98), reads that child's +0x10 GoalPoint as the stat selector, then performs the stat lookup and selector-specific conversion documented above. This confirms the Type152/153 stat-selector relationship and removes the unsupported Emblem prerequisite from those 13 stat missions.
- Actual Type155 target `0x1417321CA` calls CTREmblemManager (`0x141043A30`) and `0x14104B110`, then returns the resulting vector size. The enumerator walks the EmblemInfo metadata tree, reads a DWORD at the record-relative +0x3C field, looks up that key in the secondary tree at `0x14298A300`, obtains a linked condition object, and calls `0x140CB7B10`. Only EmblemInfo records passing that predicate are appended to the result vector.
- `0x140CB7B10` is demonstrably a recursive generic condition evaluator: type-4 nodes recurse through child pointers in the +0xD0..+0xD8 vector; other branches inspect nested condition/data structures and fields at offsets including +0x1C, +0x20, +0x4C, +0xB0, +0xB8, +0xC0, and +0x138. Its business meaning and whether the secondary tree is user-owned inventory, static item metadata, or another current-account item-state collection remain UNKNOWN. Do not label it an ownership predicate until the tree's population/owner is proven.

The `tblEmblemInfo.txt` header is `fdNum,fdName,,fdHidden,fdLevel,fdLevelType,fdConcept,fdType,fdHiddenRank,fdItemNum,...` with an empty unnamed column after `fdName`; data rows omit that empty field. Quote-aware parsing reconciled with the copy offsets maps +0x38 to `fdType`, +0x3C to numeric `fdHiddenRank`, and +0x40 to `fdItemNum`. EmblemInfo row1 has `fdHiddenRank=7538` and `fdItemNum=7526`. The separate `essenemblemmissioninfo.txt` maps mission numbers to emblem numbers and required points; it is not by itself a per-user ownership table.

Correct implementation boundary: Type152/153 must be evaluated as the stat-selector/stat-value family with no Emblem gate. Type155 is the EmblemInfo-filtered count family; reproduce its exact secondary-tree and recursive condition semantics only after establishing the data owner and matching Server persistence/query. Current Server's opaque `usp_emblem_AcquireEmblem` call remains insufficient evidence of a queryable user-owned title count.

Verification: re-read the actual jump-table indirection and disassembled the true targets, Type155 enumerator, and recursive predicate from the SHA-verified Client (SHA-256 `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`). Cross-checked the R188607 resource headers from the research repository. No production C#, opcode, SQL, migration, or config changed; no DB, build, runtime, or Live Client test.


## 2026-12-15 Legacy Server and database-inventory crosswalk for Type155

Read-only comparison against legacy repository `arstacth/TRKR_SERVER_20261007`, commit `5c1bb783bccf27303fe19f9875db3cf779bbd14d`:

- `AgentServer/AgentServer.Network.Connection/ClientConnection.cs` dispatches `eServer_EMBLEM_USER_INFO_LIST_REQ` to `UnknownHandle.Handle_FF6802`.
- `AgentServer/AgentServer.Packet/UnknownHandle.cs` ignores the current account and sends `UnknownPacket13`.
- `AgentServer/AgentServer.Packet.Send/UnknownPacket13.cs` writes `eServer_EMBLEM_USER_INFO_LIST_ACK` followed by fixed bytes `010000002900000001000000E03700000100009F`. There is no SQL call, per-user row read, or computed list in this legacy packet path. This is a placeholder response, not an ownership implementation.
- Legacy `Mission.emblem_AcquireEmblem` has the same opaque procedure call contract as current source: `usp_emblem_AcquireEmblem(userNum, emblemNum, rankResult=1)`, with `ret=0` treated as success. It does not load or cache a user Emblem list.
- Legacy repo `database/tr_game_db_kr.sql` is a Git LFS pointer (object SHA-256 `a5ad494c9320d65627508698c796cd149b0c58c23031e1d8813353583b99aab6`, declared size 175,975,734 bytes); fetch_file returned only the pointer, so no stored-procedure or table body was inspected.

Owner-provided database object inventory text (2026-11-07) lists these relevant routine names: `usp_emblem_AcquireEmblem`, `usp_emblem_AddUserEmblemPoint`, `usp_emblem_GetEmblemInfo`, `usp_emblem_GetEmblemUserInfo`, and `usp_mission_LoadEmblemMissionInfo`. This is an object-name inventory only, not CREATE definitions or table schema. Treat `usp_emblem_GetEmblemUserInfo` as a high-value candidate for the user Emblem list and `usp_emblem_GetEmblemInfo` as a candidate for catalog data, but their actual result columns, key relationships, and semantics remain unverified. Do not implement against assumed names or shapes until the live/starter SQL definitions are inspected.

Type155 conclusion: the Client's filtered EmblemInfo count and the old Server's fixed ACK are not equivalent. Current and legacy Server sources do not expose a verified user-list/count source. The next evidence target is the actual definitions and transitive tables for the four Emblem routines plus the mission loader, and the Client-side initializer/population path for secondary tree `0x14298A300`. If those DB definitions are unavailable, the project may design new schema/procedures only after a full existing-schema census; no schema is created from routine names alone.

Verification: GitHub source inspection of the legacy Server commit, legacy SQL LFS pointer inspection, and owner-provided routine-name inventory. No production code, SQL, migration, config, or database changed; no build/runtime/Live Client test.


## 2026-12-15 Type155 +0x3C field-layout refinement

A follow-up crosswalk against the actual Client EmblemInfo copy routine at `0x1410453C0` and R188607 `tblEmblemInfo.txt` header refines the Type155 key interpretation:

- The EmblemInfo copy routine copies a byte at object +0x38 and a DWORD at object +0x3C. In the resource header these are the adjacent `fdType` and `fdHiddenRank` fields (the header's blank unnamed column after `fdName` does not represent a value column). Thus the Type155 enumerator's `[record+0x3C]` lookup key maps to `fdHiddenRank`, not `fdNum`, `fdItemNum`, or an acquired-emblem ID.
- This is a critical warning against treating the Type155 vector as a simple owned-Emblem inventory count. It enumerates EmblemInfo records, uses each record's `fdHiddenRank` value as a key into the secondary generic condition tree, and counts only entries whose recursive condition passes. The predicate may be account-state dependent, but no evidence yet shows it is a user ownership lookup.
- The prior boolean-like interpretation is withdrawn: the boolean-looking data value is `fdType`, not `fdHiddenRank`. Across all 1,420 EmblemInfo rows, `fdHiddenRank` is numeric and no row has value 1. The Type155 function does not directly read `fdItemNum` at this lookup site.
- The other nearby manager helper at `0x14104B3D0` uses resource ID `0x33E` and the same global tree, but this is not the EmblemMissionInfo loader: the EmblemManager loader explicitly loads `EssenEmblemMissionInfo.txt` with resource ID `0x29` at `0x141043CEF`. Do not conflate the two paths.

Updated interpretation: Type155 is a filtered EmblemInfo/hidden-rank condition count, not yet proven to be “owned titles count.” The resource's human-readable mission label and the evaluator's exact semantics must be reconciled before implementing a Server-side progress source. The earlier Type155 wording “qualifying/acquired title records” is descriptive only and must not be treated as an ownership contract.


## 2026-12-15 separate Client Emblem acquisition-user-list packet path

The Client binary contains a second, distinct Emblem user-state path that must not be conflated with Type155's EmblemInfo/hidden-rank count:

- Client strings include `eServer_EMBLEM_ACQUISITION_USER_LIST_REQ`, `eServer_EMBLEM_ACQUISITION_USER_LIST_ACK`, `eServer_EMBLEM_ACQUISITION_USER_LIST_FAILED_ACK`, plus separate `eServer_EMBLEM_USER_INFO_LIST_REQ/ACK` names.
- The success callback string `onRecvChaosEmblemAcquisitionUserListOK` is referenced by function `0x1415ECE80`; the failure callback string is referenced by `0x1415ECEF0`. The success callback obtains current account/emblem context and calls `0x14183CDC0` with the parsed list data.
- `0x14183CDC0` builds/updates a manager-owned object at the target context's +0x10 and iterates parsed in-memory records with a 0x28-byte stride. The raw1778 parser constructs each record from a 16-bit-length-prefixed string followed by a DWORD; the DWORD is stored at in-memory offset +0x20. The callback uses that DWORD to format a local lookup key and resolve an Emblem/item object, then adds the resolved object to a collection. The wire string's encoding/meaning and the DWORD's exact semantic field name remain unknown; the backing persistence source is also unverified.
- The separate `EMBLEM_USER_INFO_LIST_ACK` failure callback at `0x1415ECC10` routes through `CTREmblemManager` error formatting, so the two Emblem packet families are distinct and must be traced independently.

This acquisition list is a distinct current-context collection and a candidate user-state source, but it is not yet proven to be what Type155's evaluator reads. Type155's current static path calls `0x14104B110` and counts EmblemInfo records passing the hidden-rank-keyed recursive condition. The acquisition-list wire framing is now established as status(Int16) + count(Int32) + count entries of (length-prefixed string + DWORD); its database/persistence contract and any linkage to the Type155 predicate remain unresolved.

Legacy Server comparison remains: its `EMBLEM_USER_INFO_LIST_REQ` handler sends a fixed ACK; no implementation of this distinct acquisition-user-list path was found in the inspected legacy handler. No production code/SQL/config changed; no DB/build/runtime/Live Client test.


## 2026-12-15 Type155 vs acquisition-user-list separation check

- Type155 dispatch target `0x1417321CA` calls the general EmblemInfo filtered-list builder `0x14104B110` and returns the resulting vector size.
- The UI also calls `0x14104B110` from `0x140436557` and `0x1404377BF`, confirming this is a general EmblemInfo-list builder, not a packet parser dedicated to the acquired-user list.
- The acquisition-user-list success callback `0x1415ECE80` separately updates a current-context collection at offset +0x4728 via `0x14183CDC0`. That function parses a distinct 0x28-byte record vector and resolves record +0x20 through another item/object lookup.
- No direct call or explicit pointer from Type155's enumerator to that +0x4728 collection was found in this static pass. The recursive predicate may consult shared state indirectly, but that remains unproven.

Therefore Type155 remains “filtered EmblemInfo list count under hidden-rank condition,” with a separate candidate user-acquisition list. Do not equate the two counts. Next decisive evidence: exact recursive predicate state dependencies and the acquisition-list wire/DB contract.


## 2026-12-15 Type153 effective-attribute source reconciliation

Client binary: `trgame_unpacked(1).exe`, SHA-256 `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`.

### Client evaluator and attribute view

- Reconfirmed Type153 dispatch target `0x141731FED`. It finds the paired Type152 child, reads the child record's DWORD at +0x10 as the attribute selector, calls the Client account attribute lookup at `0x140711F30`, and returns the computed integer progress.
- `0x140711F30` constructs an effective attribute view through `0x14073EF00`, searches a selector-keyed tree (WORD key at node +0x1C; float value at +0x20), and returns 0 when the selector is absent.
- The view builder passes account-owned sources at +0x5500, +0x5548, +0x9940, +0x9958 and state bytes +0x9970/+0x9971 into `0x14195AEB0`. Its downstream path iterates the current avatar/item source records and builds the attribute view. Exact native member names are not established, so offsets are recorded as evidence rather than assigned speculative names.
- The scale predicate at `0x141943EA0` confirms the exact whitelist: `{1,2,9,87,121,185,231,256,287,322}`. For those selectors the Client performs float `(attr + 0.003f) * 100.0f`, then `cvttss2si` (truncate toward zero). All other selectors are directly truncated toward zero.
- Selector 9 adds the DWORD returned by `0x1409FDAE0` (account context +0x66F8) after the scaled value has already been truncated. It converts both integers to float, adds them, then truncates again. This is a separate term from the base selector-9 attribute.

### Server source reconciliation

- `Account.getAttr(short, out float)` reads `charAbilityAttr.m_characterAttr.m_attr.m_mapAttr`.
- `CharAbilityAttr.makeAttrFrom` assembles real-avatar attributes, optional costume-avatar attributes, set-item abilities and active function-item properties through `CPropertyBuildManager`; `CPropertyBuildManager.addProperty` sums values by attribute key. It then applies `ShopItemTable.getAttrLimit`.
- `Account.encodeUserCharAttr` calls `StatSystemSp.LoadActiveBonuses(this)`, resolves the current character's item descriptor, and passes the bonus map to `CUserItemAttrManager.encodeUserCharAttr`. That serializer starts from the static character attribute record, overlays the existing per-character override, adds each active bonus, and emits the merged character-attribute records.
- `StatSystemSp.SendMyInfo` sends `StatSystemMyInfoAck` and then `eServer_GET_USER_CHARACTER_ATTR_ACK`; the ACK calls `User.encodeUserCharAttr(ns)`. Therefore active-page StatSystem bonuses are in the character-attribute data delivered to the Client, rather than being only a Server-local value.
- The Client attribute-view builder consumes the account's current character/item attribute structures. Combined with the Server serialization path above, this is strong evidence that Type153 sees active StatSystem bonuses for the missions that do not explicitly exclude them. The exact Client receive-handler-to-native-member cross-reference remains a lower-level verification item, not a reason to omit the already-proven serialized bonus data.
- Resource-backed exceptions for Missions 23781–23784 remain mandatory: those four conditions exclude StatSystem bonuses. Their selectors are 121, 87, 185 and 322 respectively.
- Since the Server's attribute pipeline is additive by key and clamps after aggregation, the Server evaluator can start from the current effective base attribute, add the selected active-page bonus (except for the four exclusions), then apply the same attribute limit. This equivalence relies on the current additive `CPropertyBuildManager` path; do not silently generalize it if that pipeline changes.

### Selector-to-mission map

| Mission | Type152 selector | Client transform | StatSystem bonus |
|---|---:|---|---|
| 23773 | 231 | +0.003, ×100, truncate | Include |
| 23774 | 2 | +0.003, ×100, truncate | Include |
| 23775 | 1 | +0.003, ×100, truncate | Include |
| 23776 | 287 | +0.003, ×100, truncate | Include |
| 23777 | 17 | Direct truncate | Include |
| 23778 | 256 | +0.003, ×100, truncate | Include |
| 23779 | 9 | +0.003, ×100, truncate, then +extra DWORD | Include |
| 23780 | 120 | Direct truncate | Include |
| 23781 | 121 | +0.003, ×100, truncate | Exclude |
| 23782 | 87 | +0.003, ×100, truncate | Exclude |
| 23783 | 185 | +0.003, ×100, truncate | Exclude |
| 23784 | 322 | +0.003, ×100, truncate | Exclude |
| 23785 | 214 | Direct truncate | Include |

### Selector-9 extra DWORD

- Account-context initialization at `0x1406C61A0` writes zero to +0x66F8.
- Static disassembly references to +0x66F8 show that initialization store and multiple reads in stat-calculation paths; no other direct store/setter was found in this pass. This strongly suggests the extra term is zero in the inspected Client build unless an indirect whole-object copy or untraced write path populates it.
- Server `Account.Luck` is separately computed as `getAttr(9) * 100m`; it is not evidence that the Client's +0x66F8 extra field equals that property. Do not double-count `Account.Luck` as the extra term.
- Keep the extra term explicit in the evaluator contract, defaulting to zero only while the Client field remains unpopulated by verified evidence.

### Current Server gap and implementation guardrails

- Current `MissionHolder` kind-15 update path recomputes Type154 only; Type153 remains Client-fed today.
- `StatSystemSp.LoadActiveBonuses` currently catches SQL errors and returns an empty dictionary. A Type153 authoritative evaluator must not mistake a failed bonus query for a legitimate zero-bonus page. Add a success/failure-aware load path (or equivalent) and fail closed by retaining existing progress when the active bonus source cannot be read.
- Before production edits, audit the actual dispatcher/Profile routing and place the evaluator in the R188607-specific runtime path; do not introduce a shared cross-profile Handler.
- Required tests: all 13 selector mappings; whitelist vs direct truncation; positive/negative float truncation; missing selector => 0; selector-9 extra term; active bonus included/excluded by mission; attribute cap after bonus; bonus SQL failure; accumulative progress never decreases.
- Verification remains static Client disassembly and GitHub source inspection only. No production C#, SQL, migration, opcode, configuration or database change; no Build, Runtime or Live Client test.


## 2026-12-15 Type153 persistence-integrity and dispatch audit

### Existing progress trust boundary

- Current R188607 and legacy Mission paths both enter `MissionHolder.UpdateByCondition`; for kind 15, the method persists the supplied value for Type153 without a Server-side recomputation or an accumulative high-water check. Type154 is the only kind-15 condition recalculated there today.
- `Mission.Handle_UpdateMission` accepts client condition values and calls `MissionHolder.UpdateByCondition`. `Mission.Handle_CompleteMission` also accepts client condition values, updates them, then runs `ConditionDBCheck` and `usp_mission_CompleteMission`. Thus Type153 is client-fed on both mutation paths.
- `Mission.Handle_MissionGiveReward` calls `usp_mission_GiveRewardEx` with `Account.Luck`; the procedure body is not present in the repository/library evidence inspected here.
- Type153 is marked accumulative in the R188607 condition definitions. Blindly applying `max(previousStored, serverComputed)` is unsafe because the existing stored Type153 value may itself have been client-reported before this fix. A forged high legacy value would become permanent if treated as a trusted high-water mark.
- The body of `usp_mission_ConditionUpdateAchievedPoints` and the underlying condition table schema were not available in the inspected repository/library sources. Do not assume that the procedure implements atomic MAX semantics or infer its table layout.
- Therefore no Type153 production write was made. A safe implementation needs an explicit legacy-progress policy: (a) preserve existing values despite the possibility they were client-fed, or (b) rebaseline from server-computed values (which can reduce previously stored progress), or (c) introduce a separate authoritative high-water ledger and define how it gates legacy completion/reward procedures. No destructive/resetting migration may be applied without owner approval.

### Profile dispatch audit

- The current project uses Strategy A (one Client Profile per Server instance): `Conf.ClientProfileId` is loaded at startup, and each `ClientConnection.Profile` is constructed from that process-wide setting. The current process does not negotiate mixed profiles per connection.
- `ClientConnection.HandleReceived` resolves the selected profile's RX mapping, then dispatches most logical opcodes through one shared enum switch. Existing R188607 raw intercepts cover selected Room/GuildMatch traffic, but Mission update/complete/reward still reach the shared `Mission` handler.
- R188607 manifest pairs relevant to Type153 are UpdateMission raw 1169 -> logical 1983, CompleteMission raw 1214 -> logical 356, and GiveReward raw 370 -> logical 733. R188607's narrow ApprovedRxEntries are empty for these rows; the current broad test mapping includes them only when broad RX translation is enabled.
- A profile-specific implementation must intercept these exact raw requests only when `rxMappingApplied` is true and the resolved logical opcode matches. If mapping is disabled or mismatched, reject/log; never fall through to the shared legacy Mission handler.
- `AgentServer.csproj` is old-style .NET Framework 4.8 with explicit `Compile Include` entries, so any new R188607 source file must also be added to the project file.
- The repository's GitHub Actions build workflow is manual (`workflow_dispatch`) and explicitly states that the owner must authorize the consolidated run after source audit. No workflow was triggered and no Build result is claimed.

### Safe next implementation gate

- Keep the Type153 evaluator research and exact Client transform documented above.
- Before persistence changes, decide how to treat legacy Type153 progress; if choosing a new authoritative ledger, inspect the real DB schema/procedure contracts and prepare an additive migration plus claim-time gate.
- Implement R188607-specific UpdateMission, CompleteMission and GiveReward routes with no fallback to `Mission` only after the progress trust policy is selected. Keep the R187237 source/behavior untouched.


## 2026-12-15 raw1778 acquisition-list ACK wire-record correction

A fresh disassembly of the actual receive-dispatch case for raw1778 corrects the earlier fixed-24-byte-record description:

- Case target: `0x1406D0670` (dispatcher index `1778 - 2`).
- Reads signed status with the 2-byte reader `0x1402DDEB0`, then count with the 4-byte reader `0x1406BAD10`.
- Per entry, `0x1406BC330` reads a `UInt16` string byte length and then exactly that many bytes; `0x1406BAD10` then reads one `Int32` value.
- The temporary in-memory entry is a 0x28-byte vector element: the string object occupies the first 0x20 bytes and the DWORD is at +0x20. `0x140768AE0` copies that DWORD into the 0x28-byte destination stride.
- Callback slot `+0x890` receives the signed status and this transformed vector. `0x14183CDC0` iterates the 0x28-byte elements and uses the DWORD at +0x20 to format a lookup key and resolve a local Emblem/item object. The wire string is parsed but its semantic use/encoding is not assigned in this pass.
- Therefore, the earlier statement that raw1778 contains fixed 24-byte records is withdrawn. The fixed 0x28 size describes the Client's in-memory vector element, not the wire record.
- Type155 remains separate: its filtered EmblemInfo count has no proven direct dependency on this acquisition-user-list collection.

Verification: SHA-256 of `trgame_unpacked(1).exe` rechecked as `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`; static disassembly only. No production source, SQL, opcode, config, or database changes; no Build, Runtime, or Live Client test.


## 2026-12-15 Type155 recursive predicate and Helper resource crosswalk

A dedicated trace is recorded in `R188607_Type155_Recursive_Condition_Predicate_Trace.md`. New evidence:

- Across all 103 Helper missions, Type155 occurs exactly once: MissionID 23769, GroupNum 13360, ConditionNum 62333, OperatorType 2, raw GoalPoint 2100000000, Accumulative=true. Group description is `칭호 %d개 획득` (“Acquire %d titles”). Do not replace the raw condition GoalPoint with a guessed target; StepInfo is a separate resource.
- The EmblemInfo copy routine `0x1410453C0` copies byte +0x38, DWORD +0x3C, and following DWORD fields. Resource/header cross-check maps +0x38 to `fdType`, +0x3C to `fdHiddenRank`, and +0x40 to `fdItemNum`. Type155 reads +0x3C, not +0x40.
- Enumerator `0x14104B110` walks `CTREmblemManager +0x10` EmblemInfo records, looks up each record's `fdHiddenRank` value in secondary tree root `0x14298A300`, obtains a linked condition object (type 3 records require non-null +0xB0), calls `0x140CB7B10`, and appends the EmblemInfo pointer only when the predicate returns true. Type155 returns the output vector size.
- Predicate `0x140CB7B10` is shared (239 direct call-site references in .text), recursive, and generic. Its type-4 branch recursively checks child pointers at +0xD0..+0xD8 and short-circuits on a qualifying child; other branches inspect +0x138 and +0xB0/+0xB8/+0xC0 structures and keyed helper maps. Full semantic field/type mapping is not yet established.
- The secondary tree is the `CClientItemList +0x20` tree, whose class has item-definition loaders. It is not proven to be a per-user ownership table. Predicate account/runtime dependencies remain unresolved.
- The title-acquisition objective label is now known, but it is not proof that the Client's filtered metadata count equals an owned-title count. The separate raw1778 acquisition-user-list collection still has no proven linkage to Type155.
- Current/legacy Server Emblem acquire handlers and routine-name inventory remain insufficient to establish a queryable per-user title count. No SQL definitions or table schema were available.

No production code, opcode, SQL, migration, configuration, or database changes. No DB, Build, Runtime, packet-capture, or Live Client test.


## 2026-12-15 follow-up: Type155 secondary key and ItemEX resource

- ItemEX loader `0x140CC3430` uses the `CClientItemList +0x20` keyed tree and carries the resource label `ItemEX - %s`.
- EmblemInfo row1 uses `fdHiddenRank=7538`, not 1. ItemEX loader `0x140CC3430` uses the `CClientItemList +0x20` tree keyed by `fdNum`; research `tblavataritemdescex.txt` contains ItemEX row7538: `fdNum=7538, fdVirtualItemDescNum=10877, fdSupplyItemDescNum=10727, fdHasExpireTime=false, fdExpireMinute=0, fdCount=1`. This is the direct resource-key candidate for the Type155 lookup.
- The referenced ItemDesc rows are 10877 (`fdType=4`, category90002, “หมิงหมิงหมีเหลือง”) and 10727 (`fdType=3`, category0, “เสื้อฮู้ดกันหนาวสีเหลือง 30 วัน”). The type-3 supply descriptor is consistent with the enumerator's type-3 branch but does not prove the runtime object layout or +0xB0 pointer source.
- The base `tblavataritemdesc.txt` loader path `0x140CD0C40` populates a separate `CClientItemList +0x60` tree, so base ItemDesc row7538 (which also exists) is not evidence for the Type155 +0x20 lookup. The exact ItemEX value object and condition attachment remain to be traced; predicate account-state semantics are still unresolved.
- Detailed update: `R188607_Type155_Recursive_Condition_Predicate_Trace.md`.

## 2026-12-15 Type155 hidden-rank resource-key correction

The dedicated trace supersedes the earlier ItemEX-key interpretation.

- The `tblEmblemInfo.txt` header contains an empty unnamed column after `fdName`, while its data rows omit that empty field. A naïve header-position split shifted the labels and incorrectly made `fdType` look like `fdHiddenRank`.
- Quote-aware parsing of all 1,420 EmblemInfo rows, reconciled with the copy routine offsets, confirms `fdHiddenRank` is numeric; no record has `fdHiddenRank=1`. EmblemInfo row 1 has `fdHiddenRank=7538` and `fdItemNum=7526`.
- Research `tblavataritemdesc.txt` row 7538 exists with `fdType=1`, `fdItemCategory=5006`, name “เทลน์รันเนอร์เกมเมอร์” (“Tales Runner Gamer”). Row 7526 has the same display name but a different category (`550001`).
- ItemEX row 1 (`fdNum=1`, VirtualItemDesc248, SupplyItemDesc239) remains unrelated to EmblemInfo row 1's key. The matching candidate is ItemEX row7538, whose virtual/supply references are 10877/10727. This supersedes the earlier statement that ItemDesc7538 was the likely +0x20 key source; the base ItemDesc loader uses a separate +0x60 tree.
- The shared `CClientItemList +0x20` tree is used by both ItemDesc and ItemEX loaders, but the exact `_loadItemDesc` insertion/value layout for key 7538 still needs to be traced. The runtime object type and condition fields also remain to be mapped.
- The Client formula remains a filtered EmblemInfo metadata-condition count. Predicate account-state dependencies and equivalence to durable user-owned title count remain unresolved; Type155 stays blocked from authoritative Server progress.

No production C#, opcode, SQL, migration, configuration, or database changes. Static Client disassembly and resource crosswalk only; no DB, Build, Runtime, packet-capture, or Live Client test.


## 2026-12-15 Type155 predicate: ItemEX-keyed account-state checks

Disassembly now confirms that the recursive predicate is not a metadata-only boolean test. It consults keyed item/account-state structures, while the exact business meaning of those structures remains unproven.

- `0x140CB7B10` iterates nested condition records. Each record supplies a condition-type word (`WORD [child]`) and key (`DWORD [child+0x1C]`) to `0x141288B00`; the state context is obtained through `0x1412887B0` or, in another branch, `0x14128B280` / `0x14128B630`.
- `0x1412889F0` searches `CClientItemList +0x20` by ItemEX key, reads tree-node `+0x28`, and if the value object's type at `+0x20` is 3, unwraps its non-null `+0xB0` object before forwarding condition type/key to `0x141288B00`.
- `0x141288B00` maps the condition type to a 0x30-byte state slot, searches ItemEX by key, and when the slot's `+0x28` map exists, calls `0x141287860` to find a keyed record. The direct-count branch checks `DWORD [record+0x1A] > 0`, with descriptor gates at `+0x4C` / `+0x2`.
- If that per-type record path is unavailable, the helper checks the context flag `+0xE70`; when fallback is enabled it searches two keyed trees at `+0xE78` and `+0xE88` (`0x141288A80` / `0x141288AC0`).
- This is strong evidence of ItemEX-keyed item/account-state evaluation, including a positive-count path and two membership paths. The condition-type enum, fallback-tree meanings, count semantics, and type-3 `+0xB0` object are not yet mapped to resource column names. Do not equate this with durable title ownership yet.
- For EmblemInfo row1, `fdHiddenRank=7538` matches ItemEX row7538 (Virtual10877 / Supply10727). The current evidence does not prove that 7538 is the final key passed to `0x141288B00`; nested condition records may supply other keys/types.

Next: obtain and cross-reference `EssenCollectiveRequiredCondition.txt` / `ScriptCollectiveAttrConditionDesc.txt` or their equivalent resource data, map condition-type and key fields, and trace the type-3 `+0xB0` attachment. Keep Type155's server-side ownership semantics unresolved until then.


## 2026-12-18 — Base ItemDesc writer and ItemDescEx link provenance confirmed

The dispatcher call at `0x1419086D2` passes the CClientItemList singleton returned by `0x140031CD0` to `0x140CE5200`. Argument mapping is confirmed from the outgoing stack setup: `tblAvatarItemDesc.txt` -> parser `0x140CC1520`; `tblAvatarItemDescEx.txt` -> parser `0x140CC02E0`.

Parser `0x140CC1520` writes the global CClientItemList `+0x20` RB-tree: it sets RSI=R13+0x20 and calls `0x14002A880` with that tree header. Node+0x20 is the Item ID key and Node+0x28 is the descriptor pointer. Descriptor+0x1C holds Item ID; descriptor+0x20 holds type. Type-3 rows skip the secondary +0x30 map.

Parser `0x140CC02E0` resolves two keys from `tblAvatarItemDescEx.txt` against the same tree. For non-Type-4 records (including Type 3), it attaches the second descriptor pointer at the first descriptor's +0xB0 if null. Type-4 rows use a separate branch. The keys come from row-vector elements +0x60 and +0x78 (columns 5 and 6, 1-based); header names remain unknown without the source table.

This closes the previously open CClientItemList+0x20 writer and the source of its Type-3-linked +0xB0 descriptor pointer. It does not close the active network writer for player condition-state maps: `0x141602530` remains the only identified function that populates the indexed map used by predicate helper `0x141288B00`, but its active caller and packet field mapping remain unresolved. See the recursive predicate trace for the full Type155 -> Emblem metadata -> Type3 descriptor -> state-map lookup chain.
