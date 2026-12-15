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
