# R188607 Collection Helper Mission — Server Dispatch Gap Audit

Date: 2026-12-14
Branch: work/r187237-room-inner-opcode-compat

## Scope

Audit the current R188607 protocol profile and AgentServer receive/send source for Collection Helper Mission. This is a source audit only. No production source changes, build, or runtime test were performed.

## Confirmed R188607 profile mapping

`R188607OpcodeTable.cs` contains:

- Request: raw wire 615 -> logical `eServer_COLLECTION_HELPER_MISSION_GET_USER_MISSION_REQ` (1747).
- ACK: logical `eServer_COLLECTION_HELPER_MISSION_GET_USER_MISSION_ACK` (1976) -> raw wire 312.

`R188607BroadTestMappingSet` is selected by `ProtocolProfile.Create(..., broadSystemMappings: true)` when profile ID is R188607. RX and TX resolver implementations translate only when their respective Enabled gates are true. This confirms the intended table path, not the deployed server's runtime settings.

## Confirmed AgentServer receive gap

`Opcodes.cs` declares logical opcode 1747 with the Collection Helper Request name.

The receive switch in `AgentServer/AgentServer.Network.Connection/ClientConnection.cs` handles the normal Collection Mission request:

`eServer_COLLECTION_MISSION_GET_USER_MISSION_REQ` (logical 1083) -> `Mission.Handle_CollectionMissionInfo`.

The same switch has no case for:

`eServer_COLLECTION_HELPER_MISSION_GET_USER_MISSION_REQ` (logical 1747).

Therefore, if R188607 raw 615 is translated to 1747 and reaches this switch, there is currently no Collection Helper-specific request handler. Do not route it to the normal Collection Mission handler: they are distinct protocol families and have distinct client resources.

## Confirmed response gap

`Opcodes.cs` declares logical ACK 1976, but the current AgentServer source search found no Collection Helper ACK serializer or send path. The existing `CollectionMissionInfo_ACK` writes logical 365 (normal Collection Mission ACK), not 1976.

The R188607 TX table can translate logical 1976 to raw 312, but mapping alone does not create or send a response.

## Client resource evidence

The R188607 research repository contains:

- `script/mission/levelmission/essencollectionhelpermissioninfo.txt`: categories 1–4 and mission IDs 23692–23794.
- `script/content/collectionhelperstring.data`: Thai UI strings for successful exchange, available exchange, confirmation, and failure.

These resources establish the client-facing feature and its mission-ID catalogue, but they do not define the request/ACK packet layout, player progress model, claim/reward semantics, or DB schema.

## Implementation blockers

Before implementing the handler and serializer, obtain authoritative wire-layout evidence for the R188607 client:

1. A fresh R188607 capture showing raw 615 request bytes and raw 312 ACK bytes, with boot log/profile settings and executable SHA archived together.
2. Static client parser/callback evidence for ACK 1976: field reads, count/stride, nested records, and success/failure conditions.
3. Request construction evidence: exact fields and their widths, especially whether the request carries a category, a mission ID, or a list selector.
4. Progress and reward semantics from client callsites/resources and the relevant DB schema/procedures.

The earlier raw 1485/742 capture is R187237-profile evidence and must not be used as R188607 packet-layout proof.

## Decision

- Keep R188607 mapping 615 -> 1747 and 1976 -> 312 unchanged.
- Do not add an unverified receive handler, empty ACK, or guessed serializer.
- Do not reuse `Handle_CollectionMissionInfo` or `CollectionMissionInfo_ACK`.
- Next work should recover/inspect the R188607 executable and establish the actual request/ACK layouts, then implement the feature as a separate Collection Helper subsystem with persistence only after the data model is proven.

## Verification status

- Static source audit: complete for the files listed above.
- R188607 client binary disassembly: completed in the 2026-12-14 follow-up using the re-uploaded executable; the initial source-only audit above predates that inspection.
- Build: not run.
- Runtime/client test: not run.


## New R188607 client-binary evidence (2026-12-14)

The re-uploaded executable was inspected directly:

- File: `trgame_unpacked(1).exe`
- Size: 50,590,720 bytes
- SHA-256: `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`

### Raw ACK 312 is a real client dispatch entry

In `CNetClientManager::dispatchPacket`'s static jump table:

- Table base VA: `0x1406E5B88` (file offset `0x6E4F88`).
- Index: raw opcode - 2.
- Raw 312 entry is RVA `0x6D01A5`, targeting `0x1406D01A5`.
- This is a specific handler block, not the default unsupported-packet block.
- Raw 615, by contrast, points to the default handler in the inbound client dispatcher. That is consistent with 615 being a client-to-server request, not a server-to-client ACK; it does not prove the outbound request builder.

### ACK 312 body layout

The raw-312 handler block at `0x1406D01A5` performs the following reads:

1. Calls `0x1406BC2C0`, which reads exactly 4 bytes into a 32-bit value. The value is used as the loop count.
2. For each counted entry, calls the 4-byte reader `0x1406BAD10` twice, obtaining two 32-bit values.
3. Calls `0x1400E8A30` to insert the first value as a key into a tree/map-like container, then stores the second value into the associated value object.
4. After the loop, invokes a virtual method at vtable offset `+0x830` on the object at `[session+0x6610]`, passing the completed collection.

The handler block has no further packet-field reads after the counted pair loop before returning to the common dispatcher epilogue.

Therefore the currently proven R188607 ACK body shape is:

`uint32 count; repeat count times { uint32 key; uint32 value; }`

This establishes widths and cardinality, but not the semantic names/meaning of key and value. Do not label them mission ID, progress, completion, or reward state without additional evidence.

### Collection Helper manager callbacks

The binary contains:

- `CTRCollectionHelperMissionManager::onRecvUserCollectionHelperMissionListOK` at VA `0x141CD1B40`; manager method at `0x1400F3600`.
- Its wrapper at `0x1415ECB20` obtains the Collection Helper manager singleton via `0x1400F2E00` and forwards the collection argument to the manager method.
- The manager method clones/stores the supplied collection at manager offset `+0x28`.
- A failed-list callback string exists, but the located wrapper at `0x1415ECB40` only logs that failure; it does not establish a separate failed ACK's wire ID or body.

This is consistent with the ACK parser building a collection and forwarding it into the Collection Helper manager pipeline. The exact virtual-call-to-wrapper relationship still needs vtable/object confirmation.

### Remaining client-side unknowns

- The outbound raw-615 request construction site and its payload fields are not yet identified.
- The two 32-bit ACK pair fields have no proven semantic names.
- No separate failed ACK wire mapping/layout is confirmed.
- The reward-step request/callback strings refer to a separate operation and must not be conflated with the initial user-list request.

No production source changes, build, or runtime/client test were performed.


### Outbound raw-615 request construction

The same executable contains a concrete request builder:

- VA: `0x140703B30`
- Log string: `CNetClientManager::requestOptionalMissionGetUserInfo`
- It initializes a packet buffer with a 2-byte payload length, writes opcode `0x0267` (decimal 615) at the packet payload start, advances the packet cursor by exactly 2 bytes, and calls the common send routine `0x1406E8F90`.
- No additional request fields are written before the send call. This establishes that raw 615 is an empty-body request (opcode only).
- Callers found include `0x1415EADFF` and `0x1415EC128`; the latter is reached from the Collection Helper reward-step success callback path, which refreshes the optional-mission user-info list after the reward step.

This is compatible with the R188607 opcode CSV row `615,eServer_COLLECTION_HELPER_MISSION_GET_USER_MISSION_REQ,` (empty Wire field).

### Reward-step request is a separate operation

The Collection Helper manager's `RequestMissionGiveRewardStep` log string points to a separate builder path at `0x140701E20`. That builder writes opcode `0x0673` (decimal 1651, `eServer_MISSION_GIVE_REWARD_STEP_REQ`) and serializes additional fields. It is not the empty-body raw-615 list request and must be implemented/audited as a separate operation.

The current AgentServer receive switch audit did not find a case for logical `eServer_MISSION_GIVE_REWARD_STEP_REQ` either. This is a second potential implementation gap for the full Collection Helper reward flow, pending a focused handler/procedure audit.


## Reward-step wire audit (2026-12-14)

The executable exposes a second, distinct operation used by the Collection Helper reward flow. It is not the initial user-list request.

### Client request

- Manager method/log: `CTRCollectionHelperMissionManager::RequestMissionGiveRewardStep` at `0x1400F8BD4`.
- Packet builder: `0x140701E20`.
- Native client opcode written: `0x0673` (decimal 1651), identified by the CSV as `eServer_MISSION_GIVE_REWARD_STEP_REQ`.
- The caller constructs two 32-bit values in an 8-byte stack pair and passes a third 32-bit value in `r8d`.
- The builder writes the 8-byte pair and the 4-byte value after the 2-byte opcode, then sends through `0x1406E8F90`.
- Proven request body size: 12 bytes, consisting of three 32-bit values. Their semantic names are not yet proven.
- The CSV row for opcode 1651 has an empty Wire field; the executable's builder is stronger evidence for this callsite's actual body.

### Success ACK raw 836

The raw-836 jump-table handler is `0x1406CF461`. It:

1. Reads an 8-byte field.
2. Reads a 4-byte count.
3. Reads `count` records of exactly 20 bytes each.
4. Builds a vector of those records.
5. Calls the session event-handler virtual slot `+0x788` with the 8-byte field and completed vector.

The success callback wrapper at `0x1415EC0D0` logs the vector count using a 20-byte stride, then calls the raw-615 optional-mission user-info request builder to refresh the mission list. This connects raw 836 to the reward-step success path.

Proven body shape:

`uint64 field; uint32 count; repeat count times { 20-byte record }`

The 20-byte record's individual field meanings are not yet established.

### Failed ACK raw 1851

The raw-1851 jump-table handler is `0x1406CF53B`. It reads:

- one 8-byte field;
- one signed 16-bit value;

then invokes virtual slot `+0x790` with those values. This is consistent with the separate failed reward-step callback. The semantic meanings of the 8-byte and 16-bit values remain unconfirmed.

### AgentServer namespace collision and missing dispatch

The client CSV identifies native opcode 1651 as `eServer_MISSION_GIVE_REWARD_STEP_REQ`. In the current AgentServer `Opcodes.cs`, logical ID 1651 is already `eServer_DOLIMPAN_RECEIVE_REWARD__ACK` (line 574 in the checked branch). The R188607 table also uses raw 505 -> logical 1651 for that Dolimpan ACK.

There is no `MISSION_GIVE_REWARD_STEP` enum or receive-switch case in the current AgentServer source audit. The R188607 mapping table therefore has no safe, name-matched entry for this request/ACK family.

Implementation requirement:

- Allocate distinct, unused internal logical IDs for the three reward-step directions (request, success ACK, failed ACK), after checking the complete opcode namespace.
- Add explicit R188607 mappings: native request 1651, success ACK 836, and failed ACK 1851 to those distinct logical IDs.
- Add a dedicated reward-step request handler and response serializers based on the proven layouts.
- Do not reuse logical 1651 or the normal Collection Mission handler.
- Do not infer the meaning of the three request integers or 20-byte ACK records until their manager/UI/DB use is traced.

This is an additional confirmed implementation gap beyond the initial Collection Helper list request/ACK path. No production source changes, build, or runtime/client test were performed.


### Reward-step record consumer and existing normal Mission handler

The reward-step success callback's record consumer at `0x141666610` walks the 20-byte records with a stride of `0x14`. It passes the first 8 bytes (as a 64-bit value split into low/high 32-bit arguments) and the next 4-byte field to `0x141666400`. The remaining 8 bytes are copied and preserved in the record, but are not read by this callback loop. This is useful structural evidence only; the values' domain meanings remain unknown.

The current AgentServer `Mission.Handle_MissionGiveReward` is a different, older operation: it reads two Int32 values, sets challenge state to 5, calls the normal mission reward routine, and sends `MissionGiveReward_ACK`. It is not a handler for the R188607 `MISSION_GIVE_REWARD_STEP_REQ` packet (three Int32 request fields) and must not be reused as if the protocols were equivalent.


### Reward-step request argument provenance (caller-side refinement)

The manager caller at `0x1400F8830` provides stronger provenance for the 12-byte body:

- It obtains a mission identifier from the current entry in the manager's configured mission-ID array and passes that value as the second 32-bit word (stored at `[rbp-0x1d]`).
- It looks up an associated descriptor through `0x141726D80`, then copies the 32-bit field at descriptor offset `+0x0C` as the first 32-bit word (stored at `[rbp-0x21]`).
- It queries the Collection Helper manager's ordered step/count tree through `0x1400F2FA0`, keyed by the mission identifier; the returned integer is passed as the third 32-bit word.
- The packet builder `0x140701E20` writes the first two words together as a QWORD and then writes the third word as a DWORD.

Thus the request's three fields are not arbitrary UI values: they are (1) a 32-bit descriptor field at +0x0C, (2) the configured mission ID, and (3) a manager-maintained per-mission step/count lookup result. The semantic label of descriptor +0x0C is still unknown; do not name it as item, reward type, or currency without resolving the descriptor's construction/data source.

### Reward-step ACK 836 record interpretation refinement

The parser reads each record as exactly 20 bytes (`0x14`). The callback at `0x141666610` iterates with that stride and passes these fields to the downstream consumer:

- bytes +0..+7: one 64-bit value, split into low/high 32-bit arguments;
- bytes +8..+11: one 32-bit value;
- bytes +12..+19: preserved in the record but not read by this callback loop.

The downstream callback `0x141666400` uses the 64-bit value to select an entry in a client-side mission/optional-mission collection and then applies the 32-bit value to the matching object through `0x141667790`. The exact domain meaning of these two values still requires tracing `0x141667790` and the selected object's field use. Do not call the 64-bit value a timestamp or the 32-bit value a reward amount based on this evidence alone.


### Internal opcode namespace collision audit

A direct audit of the checked-in `Opcodes.cs`, `R187237OpcodeTable.cs`, and `R188607OpcodeTable.cs` confirms:

- Logical 1651 is already `eServer_DOLIMPAN_RECEIVE_REWARD__ACK`.
- R187237 maps its Dolimpan ACK wire 1693 to logical 1651.
- R188607 maps its Dolimpan ACK wire 505 to logical 1651.
- Therefore mapping R188607 native reward-step request 1651 directly to logical 1651 would collide in both profiles.
- Logical IDs 836 and 1851 are currently absent from the checked-in opcode enum and both profile tables.
- Logical IDs 3000–3002 are also currently absent from the checked-in enum and both profile tables; the resolver/table entry type is `ushort`.

A clean *candidate only*, not yet implemented, is to reserve internal logical IDs 3000–3002 for:
- 3000: Collection Helper Reward Step Request (native R188607 1651)
- 3001: Collection Helper Reward Step Success ACK (native R188607 836)
- 3002: Collection Helper Reward Step Failed ACK (native R188607 1851)

Using a dedicated contiguous internal range avoids relying on native IDs as logical IDs and makes the cross-profile separation explicit. This is not yet a final reservation: before source edits, verify all protocol constants outside `Opcodes.cs` and both generated tables, and verify no packet relay or logging component assumes a maximum logical opcode of 2572.


### Step-info resource loader and reward-result consumer refinement (2026-12-14)

The executable contains a second resource path used by the Collection Helper manager:

- Resource string: `script/mission/LevelMission/EssenMissionStepInfo.txt` (file offset `0x1cd0e50`).
- The loader callsite is in the function beginning at `0x1400F4580`; it passes this resource path into the common resource loader.
- Its parser setup references the three-capture comma pattern at string offset `0x1cd0dc8` (`(.+?),(.+?),(.+?)`).
- The parsed row is split into fields and the loader converts the 4th and 5th selected fields to 32-bit integers. Those values are then used in ordered-tree lookup/insert paths and the loader applies additional eligibility checks before retaining the row.
- The code also consults a time/state object while deciding whether a row should be retained. The exact source column labels and domain meanings are not recoverable from the executable's embedded strings alone.

This establishes that `EssenMissionStepInfo.txt` is not just another name for the Collection Helper mission catalogue: it is a separate data source consumed by a loader that builds step-related lookup structures. It does **not** yet establish the textual header, all column names, or the semantic meaning of the two parsed integers. The research repository search did not find this resource file, so its contents remain unavailable for direct inspection.

### Reward-step result application refinement

The 20-byte ACK record consumer at `0x141666610` forwards each record's first 64-bit value and following 32-bit value to `0x141666400`. The latter branches on the low 32 bits of the 64-bit value and, for several branches, uses the high 32 bits to locate client-side mission/collection objects; it then forwards selected object identifiers and the record's following 32-bit value into the manager's ordered-tree update routine at `0x141667790` / `0x1400F5FD0`.

This proves the first 12 bytes of each record are active routing/update inputs, not merely display data. The remaining 8 bytes remain unconsumed by this callback loop. The branch constants and object lookups are not sufficient to assign user-facing semantic names to the fields, so they remain described by offset and width only.

### Current limits

- The exact contents of `EssenMissionStepInfo.txt` have not been located in the research repository; no column labels are claimed.
- The descriptor field at `+0x0C` supplied as the first Reward Step request DWORD is still not semantically named.
- The server-side implementation gap remains unchanged. No production source edits, build, or runtime/client test were performed.


### Reward-step caller guard and descriptor lookup path (2026-12-14)

The full caller at `0x1400F8830` was re-read around the request send:

- It first requires the manager's configured mission-ID array (object offset `+0x20`) to be non-empty.
- It reads the current mission ID from the selected array entry and validates that entry against the client configuration object returned by `0x141702710`.
- It looks up a descriptor in the client-side mission/config object through `0x141726D80`, using that mission ID as the ordered-tree key.
- The lookup returns the associated descriptor payload at tree-node offset `+0x28`; the caller reads the DWORD at payload offset `+0x0C` for request DWORD 1.
- It obtains request DWORD 3 from the Collection Helper manager's per-mission tree lookup `0x1400F2FA0`, again keyed by the selected mission ID.
- Before sending, it checks manager byte `+0x38`; if already set, it skips the send. Otherwise it sets that byte to 1, logs the mission ID and step/count value, and calls packet builder `0x140701E20`.

This strengthens the caller provenance and shows a one-at-a-time/in-flight guard in this manager instance. It does not prove the descriptor DWORD's business meaning or whether the guard is reset by every success/failure path; those require tracing the corresponding callbacks and reset sites.


### Reward-step in-flight guard reset paths (2026-12-14)

The manager byte at offset `+0x38`, set immediately before sending a Reward Step request, is explicitly cleared by both located result wrappers:

- Success wrapper `0x1415EC0D0`: calls manager singleton `0x1400F2E00`, writes zero to manager byte `+0x38`, logs the returned record count, refreshes raw-615 user info, and forwards the success records to the consumer at `0x141666610`.
- Failed wrapper `0x1415EC170`: calls the same manager singleton and writes zero to byte `+0x38` before logging and forwarding the failed result to `0x141727200`.

This confirms the flag is an in-flight guard released on both success and failure callback paths. It is not evidence of a persistent claimed/completed state.


### Failed Reward Step ACK's 16-bit field is an error/status selector

The failed-result callback path was traced one level farther:

- Wrapper `0x1415EC170` clears the in-flight guard, logs both callback arguments, then forwards the 16-bit value to `0x141727200`.
- `0x141727200` compares that value against `0x27` and passes it into `0x1417277F0`.
- `0x1417277F0` uses the value as an index into a 40-entry jump table (`0..0x27`) to select an error-message/resource path; values above that range take a fallback path.

This supports describing the signed 16-bit field in raw-1851 as a **failure/error code selector** rather than a generic count. It does not yet provide stable public names for each code. The leading 64-bit field remains semantically unresolved; the wrapper logs its upper DWORD, but that alone does not identify the field's business meaning.


### Reopened binary follow-up: reward-state tree and descriptor callsite (2026-12-14)

The uploaded executable was reopened and verified against the previously audited artifact:

- Path: `/mnt/data/trgame_unpacked(1).exe`
- SHA-256: `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`
- Size: 50,590,720 bytes

#### Descriptor +0x0C: stronger provenance, semantic label still unknown

The caller block at `0x1400F8B77–0x1400F8BF4` independently confirms the descriptor access:

1. It obtains the current configured mission ID from the manager's array at `this+0x238`.
2. It calls `0x141726D80` with that mission ID to find the descriptor in a separate configuration tree.
3. If a descriptor is found, it reads DWORD `[descriptor+0x0C]`.
4. It stores that DWORD beside the mission ID and obtains the third request DWORD from `0x1400F2FA0`.
5. It checks and sets the manager in-flight byte at `+0x38`, then passes the pair and third DWORD to the Reward Step packet builder.

This independently corroborates the earlier request provenance. The disassembly does not expose a stable field name or source-resource column for descriptor `+0x0C`; it remains an opaque configuration DWORD. No item/reward/currency label is assigned.

#### The manager's per-mission tree stores a two-DWORD value pair

The function at `0x1400F5FD0`, called by the ACK consumer path and by other client subsystems, is an ordered-tree insertion/update helper:

- The tree key is read from the first DWORD of the input pair (`[r8]`) and compared against the node key at offset `+0x1C`.
- A new node is allocated with size `0x28`.
- The first and second input DWORDs are copied into node offsets `+0x1C` and `+0x20`, respectively.
- The tree is therefore keyed by the first DWORD and stores the second DWORD as its associated value.

The Reward Step result consumer previously traced at `0x141667790` forwards values into this helper. This establishes that the response updates a keyed client-side state tree, rather than merely displaying the returned values. It still does not identify the user-facing meaning of either DWORD.

#### Step Info loader structure: what is and is not proven

The loader function begins at `0x1400F4580`. The parser splits rows using a comma-capture pattern and obtains several selected string fields. Two selected fields are converted by the common string-to-integer routine before use in ordered-tree lookups/inserts. It also checks a time/state object before retaining entries.

The machine code supports a multi-column configuration row with at least two integer-valued lookup inputs and eligibility filtering. It does not reveal the original text header or unambiguously associate the two integers with public concepts such as reward ID, step index, threshold, or schedule. The actual `EssenMissionStepInfo.txt` contents are still not present in the research repository, so no column names or values are asserted.

#### Updated implementation boundary

The binary evidence now supports a server design requirement to maintain a per-mission keyed state pair and update it from the reward-step success response. It does not yet establish:
- the authoritative source and semantics of descriptor `+0x0C`;
- the complete row schema and eligibility rules of `EssenMissionStepInfo.txt`;
- the persistence key, DB table, or stored procedure;
- whether the server should derive the response pair from configuration, player progress, or reward transaction results.

Accordingly, no production handler, serializer, DB mutation, or guessed persistence schema has been added. Build and runtime/client tests remain unperformed.


## Follow-up: Step Info CSV column provenance and tree insertion (2026-12-14)

Binary re-check: SHA-256 `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`.

Disassembly of the Step Info loader around `0x1400F4A14–0x1400F4CC5` confirms multiple independently selected CSV fields are converted to DWORDs before the tree update:
- The field-selection helper at `0x14008ECB0` is called with selector values corresponding to zero-based positions 3, 4, and 5 (the code compares the parsed-field count and chooses offsets `+0x48`, `+0x60`, and `+0x78` respectively).
- The selected text is converted through the same conversion call at `0x141C67320`.
- The converted value from selector 3 is held in `edi`; the values from selectors 4 and 5 are held in `r15d` and `r14d`.
- The subsequent ordered-tree search uses `edi` as the comparison key against node field `+0x20`. If a matching/insertion position is found, it forms the pair `(r15d, r14d)` at stack offsets `+0x50` and `+0x54`, then calls `0x1400F5FD0` with that pair.
- Therefore the tree's search/index key is the converted value from CSV selector 3, while the inserted pair contains the converted values from selectors 4 and 5. This is a code-level relationship only; column headers and business meanings remain unknown because the referenced `EssenMissionStepInfo.txt` resource has not been located.

This narrows the loader data shape without assigning unsupported meanings to the fields. It does not yet prove that the loader's tree instance is the exact same per-mission tree queried by the Reward Step request path; that object identity and descriptor construction remain open.


## Follow-up: distinguish Step Info catalog tree from per-mission request state (2026-12-14)

A further trace of `0x1400F2E00`, `0x1400F2FA0`, and `0x141726D80` narrows an important object-identity question:

- `0x1400F2E00` returns the Collection Helper manager singleton at global `0x1428EAFD0`. Its lazy initialization creates several distinct ordered-tree sentinels, including `0x1428EAFD8`, `0x1428EAFE8`, and `0x1428EAFF8), then invokes the Step Info loader `0x1400F4580`.
- The Step Info loader's insertion at `0x1400F4CC5` operates on the tree rooted at `0x1428EAFD8` (the first tree created by that initialization).
- `0x1400F2FA0`, called by the Reward Step request path, reads the tree pointer at manager `this+0x28`. For the singleton returned by `0x1400F2E00`, this corresponds to the separate root at `0x1428EAFF8`. It searches using the mission ID against node key at `+0x1C`, returns node value at `+0x20` plus one when found, and returns 1 when not found.
- Therefore, the Step Info catalog tree and the per-mission request-state tree are distinct structures. The shared generic insertion routine alone does not establish that Step Info rows directly populate the per-mission state queried for the third request DWORD.

The descriptor lookup used by Reward Step is a separate configuration-manager lookup: `0x141726D80` follows `this+8` to a tree at `+0x50`, searches by the supplied mission ID against node key `+0x20`, and returns the matching node payload at `node+0x28`. The request path then reads DWORD `descriptor+0x0C`. This confirms the lookup mechanics and offset provenance, but not the semantic name of that descriptor field.

This distinction supersedes any loose implication that the Step Info loader's tree is necessarily the same per-mission state tree. More work is required to identify who populates `0x1428EAFF8` and how descriptor objects are constructed.


## Follow-up: category catalog loader and third manager tree (2026-12-14)

The singleton initialization calls two separate resource loaders:
- `0x1400F4580` loads `script/mission/LevelMission/EssenMissionStepInfo.txt` and inserts into root `0x1428EAFD8`.
- `0x1400F5160` loads `script/mission/LevelMission/EssenCollectionHelperMissionInfo.txt` (the path string is directly referenced at `0x141CD1980`) and inserts entries into root `0x1428EAFE8`. Its row-processing path also performs a mission descriptor lookup through `0x141726D80` and checks descriptor availability/validity before retaining or inserting an entry. The referenced research resource copy has header `fdCategory,fdMissionNum`; the loader's internal parsing details still need exact field-to-header correlation before assigning semantics to its parsed values.
- The third root, `0x1428EAFF8`, is the separate tree queried by `0x1400F2FA0` for the Reward Step request's per-mission value. The two resource loaders above do not directly insert into this third root in the inspected code.

This establishes a three-tree separation within the manager singleton: Step Info catalog (`0x1428EAFD8`), Collection Helper category/catalog (`0x1428EAFE8`), and Reward Step per-mission state (`0x1428EAFF8`). The source/population path for the third tree remains unresolved.


## Follow-up: Reward Step ACK consumer writes a callback-owned tree (2026-12-14)

Further disassembly of the success ACK record consumer establishes a concrete write path, but also prevents conflating it with the manager's request-state tree:

- The record loop at `0x141666610` advances by `0x14` bytes and passes each record's 64-bit first field, its high DWORD, and the DWORD at record offset `+8` into `0x141666400`.
- For the handled branch around `0x141666471–0x1416664CB`, the consumer calls `0x141667790` with the callback object's `this` pointer, an identifier read from a resolved object at `+0x1C`, and value `1`.
- `0x141667790` operates on a tree rooted at callback-object `this+0x10`. It searches by the supplied identifier against node key `+0x1C`; if absent it creates/inserts a node through generic helper `0x1400F5FD0`, with the supplied value as the associated DWORD. If present, the path returns without inserting a duplicate.
- This is a verified ACK-driven tree update, but the tree owner is the callback object passed into `0x141666610`, not the global manager singleton root `0x1428EAFF8` read by `0x1400F2FA0`.
- The manager request path still queries the singleton's `this+0x28` tree. Direct references to global `0x1428EAFF8` in this binary are limited to initialization and the related static initialization routine, plus the manager lookup via the singleton's `+0x28` member. The current disassembly does not prove that the ACK callback-owned tree and request-state tree are the same object or that one is copied into the other.

Accordingly, the ACK success path is now partially mapped: it updates a callback-owned identifier/value tree and subsequently the higher-level callback flow continues. The unresolved link is the identity/ownership relationship between that callback object/tree and the Collection Helper manager singleton's request-state tree.


## Follow-up: ACK dispatch boundary and callback reuse (2026-12-14)

The ACK handler's success path at `0x1406CFBD2–0x1406CFBF0` does not directly call the static function `0x141666610`. It resolves a virtual function pointer from the session/event object at vtable offset `+0x7D0` and invokes it with the decoded 20-byte-record vector. The failed path similarly dispatches through a separate virtual slot (`+0x7D8`).

The function `0x141666610` has many direct callers across the binary, so it is a reusable collection/vector consumer rather than uniquely identifiable as the Reward Step callback from its address alone. Its observed 20-byte record loop and tree updates are structurally consistent with the success vector, but the exact vtable target for the Reward Step session object must be resolved before attributing that consumer's callback-owned tree to this ACK path.

This corrects the confidence level of the previous section: the Reward Step ACK definitely decodes a vector of 20-byte records and invokes its success virtual callback; `0x141666610` independently demonstrates a consumer for that record shape and a callback-owned tree update, but the exact dispatch-target identity is not yet established.


## Follow-up: resolve the Reward Step success callback path (2026-12-14)

The exact native dispatch path is now confirmed by disassembly:

1. The raw 836 ACK handler at `0x1406CF461` reads the 64-bit header field and count, then reads each record using a 20-byte stride. It obtains the callback object from `[session+0x6610]`, reads its vtable, and invokes slot `+0x788` with the 64-bit header field and vector.
2. The concrete callback implementation at `0x1415EC0D0` clears the Collection Helper manager in-flight byte at singleton `0x1400F2E00` + `0x38`, logs the response, calls the empty-body list refresh request builder `0x140703B30`, then calls `0x141666230` to obtain a separate global collection object and tail-jumps to `0x141666610` with that object and the 20-byte-record vector.
3. `0x141666610` iterates the vector with a 20-byte stride. For each record it passes:
   - record DWORD 0 (low half of the first QWORD) as the primary selector,
   - record DWORD 1 (high half of the first QWORD) as the secondary selector,
   - record DWORD 2 (offset +8) as the third value,
   into `0x141666400`.
4. `0x141666400` branches on the primary selector. Some branches perform additional lookups; accepted branches eventually call `0x141666670` or `0x141667790`. The latter uses the collection object subobject at `this+0x10`, searches by the supplied DWORD key, and calls generic tree insertion `0x1400F5FD0` with the key/value pair (key = its `edx` argument; value = its `r8d` argument).
5. The collection object returned by `0x141666230` is a separate lazily initialized global object rooted at `0x142B5C260`; it is not the Collection Helper manager singleton at `0x1428EAFD0`. Therefore this ACK callback's tree update path must not be described as a direct write into the manager's per-mission state root `0x1428EAFF8`.

The callback relationship is now resolved at the function level: vtable slot `+0x788` reaches `0x1415EC0D0`, which processes the ACK records through the separate collection object. The meaning of the selector constants and the relationship, if any, between this global collection object and the Reward Step request's third DWORD remain unresolved. The trailing 8 bytes of each 20-byte record are still not read by this callback's iteration loop.

Correction to earlier shorthand: do not call `0x141666610` a direct manager-state updater. It is a record dispatcher that updates a distinct collection object for selected record types.


## Follow-up: exact destination tree and record selector behavior (2026-12-14)

Further inspection of `0x141666230` and `0x141667790` resolves the destination more precisely:
- `0x141666230` returns the global collection object at `0x142B5C260`; initialization creates two distinct ordered-tree sentinels at `0x142B5C260` and `0x142B5C270`.
- The generic record update helper `0x141667790` addresses `this+0x10`, so the tree modified by this path is rooted at `0x142B5C270`, not `0x142B5C260` and not any of the three Collection Helper manager roots at `0x1428EAFD8/FE8/FF8`.
- `0x141667790` searches by its `edx` key and passes `(key=edx, value=r8d)` to `0x1400F5FD0` when it needs to insert/update.
- In the 20-byte ACK record dispatcher, the first QWORD is split into primary selector (low DWORD) and secondary value (high DWORD); the DWORD at `+8` is passed as the third value. The remaining DWORDs at `+12` and `+16` are not consumed by this loop.
- One confirmed selector branch (`primary selector == 0x64` or `0xC8`) performs a lookup using the secondary DWORD, then updates a tree entry using a key read from the returned object and value 1 when the object has type field `+0x20 == 4`; otherwise it uses the object's DWORD at `+0x1C` as key and the record's third DWORD as value. Other accepted selector values route to separate handling branches, so this behavior must not be generalized to every ACK record.

No semantic labels are assigned to the numeric selectors or object fields. This confirms a separate global collection-data update path, but still does not connect it to the Collection Helper manager's per-mission state queried when building Reward Step requests.


## Follow-up: audit manager per-mission tree readers and insertion references (2026-12-14)

The manager object layout was rechecked from its singleton initialization at `0x1400F2E00`:
- `this+0x08` / global root `0x1428EAFD8`: 0x38-byte sentinel, populated by Step Info loader `0x1400F4580`.
- `this+0x18` / global root `0x1428EAFE8`: 0x40-byte sentinel, populated by Collection Helper mission-info loader `0x1400F5160`.
- `this+0x28` / global root `0x1428EAFF8`: 0x28-byte sentinel; the per-mission lookup functions use it.
- `this+0x40` / global root `0x1428EB010`: an additional 0x20-byte sentinel initialized in the same routine. Its role has not yet been resolved and should not be omitted from the object layout.

Read paths for the `this+0x28` tree:
- `0x1400F2FA0` searches by the supplied DWORD against node key `+0x1C`, returns node value `+0x20` plus one when found, otherwise returns 1.
- `0x1400F2FF0` and `0x1400F30F0` also search this tree and derive adjacent state/comparison results from the stored node value and a second tree at `this+0x08`.
- Callers include manager routines around `0x1400F3C80`, `0x1400F6C80`, `0x1400F6F00`, `0x1400F70A0`, `0x1400F73B0`, `0x1400F76E0`, `0x1400F7D80`, and the Reward Step request path around `0x1400F8B98`. These are read/decision paths in the inspected instructions.

Insertion audit:
- The direct calls to generic insert `0x1400F5FD0` inside the Collection Helper manager's nearby implementation region are the Step Info loader insertion at `0x1400F4CC5` and the generic wrapper `0x1400F5C90` itself; the Step Info loader passes the `this+0x08` root.
- No direct manager-local insertion into the `this+0x28` root was found in the inspected xrefs/call paths. The generic wrapper `0x1400F5C90` has callers in several network handlers (e.g. `0x1406CEE70`, `0x1406D12A0`, `0x1406D1390`, `0x1406E032A`, `0x1406E35A0`), but those inspected call sites pass local/container objects, not the Collection Helper manager singleton's `this+0x28` root.
- Therefore the source that populates `0x1428EAFF8` remains unresolved. The currently inspected Reward Step success callback `0x1415EC0D0` updates the distinct collection object rooted at `0x142B5C270`; it is not evidence of a write to `0x1428EAFF8`.

This audit narrows the remaining search: identify a non-local caller or alternate tree mutation path for the manager's `this+0x28` root, and identify the purpose of the additional `this+0x40` sentinel. Do not implement a guessed state-population path.


## Follow-up: expanded mutation audit and manager auxiliary tree (2026-12-14)

The uploaded R188607 executable was rechecked directly (SHA-256 `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`).

### Manager tree +0x28
- The manager singleton initializer `0x1400F2E00` creates the `+0x28` ordered-tree sentinel at `0x1428EAFF8`.
- Manager read helpers `0x1400F2FA0`, `0x1400F2FF0`, and `0x1400F30F0` use this root. Their callers include `0x1400F771E`, `0x1400F8BB8`, `0x1400F3DDD`, `0x1400F73FB`, `0x1400F76FF`, `0x1400F3E1F`, `0x1400F740C`, and `0x1400F7738`.
- `0x1400F5FD0` has many global callers across the executable. Reviewing its call sites confirms that the mere presence of a call to this generic tree insert routine cannot identify the Collection Helper manager tree: e.g. `0x1400B3D28` inserts into an object subfield at `+0x3F30`, while Reward Step ACK parsing uses temporary stack-backed containers before dispatching to the separate global collection object.
- The inspected manager-local paths that query `+0x28` remain reads/decisions; no call site has yet been shown to pass `0x1428EAFF8` (or the manager's `this+0x28`) as the destination of an insertion. Population source remains unresolved.

### Manager tree +0x40 correction / auxiliary object
- The singleton initializer also creates a fourth sentinel at `0x1428EB010` (`this+0x40`), with a 0x20-byte sentinel allocation. It is a tree-like sentinel, not an untyped scalar field.
- The manager cleanup/destructor path at `0x141C4D540` calls `0x14009E750` on `0x1428EB010`. That destructor walks and frees linked tree nodes (0x20-byte node allocations), confirming the structure is an independently owned tree/container.
- In the inspected manager method range `0x1400F3A00–0x1400F8D00`, no meaningful lookup or insertion use of `this+0x40` was identified. Direct global references outside initialization/cleanup are also absent in the disassembly reference scan. Its operational role therefore remains unknown; do not label it as mission state.

### Current conclusion
The R188607 client binary proves that the Reward Step request reads a value from manager tree `+0x28`, but the population/write path for that tree has not been located. The additional `+0x40` tree exists and is cleaned up, but its purpose is also unresolved. The ACK 836 update to `0x142B5C270` remains a separate collection-object path. No server implementation should be based on conflating these structures.


## Follow-up: trace the Reward Step descriptor registry (2026-12-14)

The Reward Step request's descriptor lookup was followed beyond `0x141726D80`. This resolves the configuration owner as a separate global registry, not the Collection Helper manager singleton.

- `0x141722140` initializes a registry rooted at global `0x142B648D0`. It allocates a configuration object at `0x142B648D8` and several nested ordered-tree sentinels/containers. One tree sentinel is stored at configuration-object offset `+0x50`, global `0x142B64920`.
- `0x141726D80` obtains the registry configuration object through `[registry+0x08]`, then searches its `+0x50` tree by the requested mission ID, comparing against node key `+0x20`. It returns the node payload at `node+0x28`, or null when absent.
- Reward Step request caller `0x1400F8B93` supplies the configured mission ID to this lookup and reads DWORD `descriptor+0x0C` from the returned payload. This confirms the descriptor is sourced from a separate mission/configuration registry and is not a node in manager tree `+0x28`.
- Registry initialization continues through `0x141722280` and tail-calls `0x1417240A0`. The latter performs cleanup/reset work over nested records and associated per-entry vectors/trees; this inspection does not yet identify the original resource/parser that populates the descriptor registry.
- The config registry's `+0x50` descriptor tree and the Collection Helper manager's `+0x28` request-state tree are therefore distinct. Do not infer that the descriptor's `+0x0C` value is the per-mission progress value.

This narrows the request's three DWORD provenance:
1. DWORD 0: descriptor payload DWORD at `+0x0C`, obtained from registry `0x142B648D0`'s config tree.
2. DWORD 1: mission ID selected from the Collection Helper manager's configured mission-ID array.
3. DWORD 2: manager `+0x28` tree lookup result (found node value + 1, or default 1).

The third DWORD's state population remains unresolved. The registry lookup and manager state lookup are separate mechanisms.


## Follow-up: descriptor registry resource provenance (2026-12-14)

The registry investigation was extended by following the static resource-path references in the same R188607 executable.

### Confirmed generic mission resources and loaders

The executable contains these exact resource paths and matching loader call sites:
- `script/mission/EssenMissionConditionGroup.txt` at VA `0x141F64C30`; loader routine `0x141722EB0` constructs the parser descriptor and calls `0x14171DA90`.
- `script/mission/EssenMissionConditionGroupList.txt` at VA `0x141F64D18`; loader routine around `0x141722FC7` calls `0x14171E8E0`.
- `script/mission/EssenMissionInfo.txt` at VA `0x141F64CB0`; loader routine around `0x1417231A5` calls `0x141720480`.
- `script/mission/EssenMissionRewardInfo.txt` at VA `0x141F64D78`; loader routine around `0x1417230??` (the path is referenced in the adjacent loader block; exact function entry should be resolved before naming it).

These are generic mission-system resources, distinct from the two Collection Helper resources `EssenCollectionHelperMissionInfo.txt` and `EssenMissionStepInfo.txt`. The presence of `EssenMissionInfo.txt` in the executable establishes a plausible source for mission descriptor data generally, but the current disassembly trace does not yet prove that its parser populates the exact descriptor tree at registry `0x142B64920`. Keep that relationship as a hypothesis until the loader's destination object and insertion path are followed end-to-end.

### Descriptor validation path

The validator `0x1417242E0` is called from the generic mission-list processing path around `0x141722BD3`. It:
- looks up the requested mission descriptor through `0x141726D80`;
- reads the descriptor's pointer at `+0x98` and requires a single DWORD in its associated vector;
- resolves that DWORD through `0x140CC57C0`, then extracts a further DWORD vector using `0x14171CC30`;
- performs another lookup through `0x1417218C0` and checks fields at offsets `+0x08` and `+0x10` against `1` and `1,000,000` respectively before returning true.

This is evidence that descriptor validity depends on additional mission/condition data, not simply the existence of a descriptor. It does not establish semantic labels for the fields or prove which resource first populates the descriptor tree.

### Correction / confidence boundary

`0x1417240A0` is a reset/cleanup routine invoked from registry initialization; it is not itself the descriptor file loader. The descriptor tree lookup remains `0x141726D80` on the registry object's `+0x50` tree. The exact writer that populates this tree, and whether `EssenMissionInfo.txt` is that writer's source, remain open.


### Loader entry-point precision correction

The adjacent loader blocks have now been separated by their actual entry offsets:
- `0x141722EB0`: Condition Group resource; calls `0x14171DA90`.
- `0x141722FC7`: Condition Group List resource; calls `0x14171E8E0`.
- `0x1417230B5`: Mission Reward Info resource; calls `0x14171F790`.
- `0x1417231A5`: Mission Info resource; calls `0x141720480`.

The Reward Info loader's path is `script/mission/EssenMissionRewardInfo.txt` (VA `0x141F64D78`); the Mission Info loader's path is `script/mission/EssenMissionInfo.txt` (VA `0x141F64CB0`). These entry points construct parser descriptors from embedded static templates, invoke their respective parsers, and report load failure through the generic mission dispatcher logging path. The exact destination tree for the Mission Info rows is still to be followed; no direct insertion into registry root `0x142B64920` is claimed yet.


## Follow-up: Mission Info parser destination and descriptor field layout (2026-12-14)

Direct disassembly of the exact R188607 binary confirms the Mission Info parser's insertion target and the descriptor payload layout.

### Mission Info parser writes to the descriptor tree at context +0x50

- Loader entry `0x1417231A5` builds a 0x30-byte parser descriptor from the embedded template at `0x141F64CB0`, whose resource path is `script/mission/EssenMissionInfo.txt`, then calls parser `0x141720480`.
- Parser `0x141720480` keeps its context object in `r15`. In the row insertion path it computes `r14 = r15 + 0x50` (`0x14172136F`), searches that tree, allocates a 0xC8-byte node/record, writes the mission ID key at node `+0x20`, constructs the payload at node `+0x28` via `0x141721C70`, then inserts the node into the `r15+0x50` tree via `0x14002A880` (`0x141721404–0x141721466`).
- The lookup `0x141726D80` searches the descriptor registry's `+0x50` tree and returns node payload `+0x28`. Thus the Mission Info parser's row insertion format matches the descriptor lookup's node/payload format. This closes the earlier gap between the Mission Info loader and the descriptor lookup structure at the data-structure level. The loader's caller/context identity should still be kept explicit rather than inferred from matching offsets alone.

### Descriptor payload fields copied from the parsed row

Helper `0x141721C70` initializes the payload at node `+0x28`:
- Payload DWORD at `+0x08` is copied from parsed-row DWORD `+0x08`.
- Payload DWORD at `+0x0C` is copied from parsed-row DWORD `+0x0C`.
- Payload bytes/structures at subsequent offsets are copied from parsed-row offsets `+0x10`, `+0x30`, `+0x38`, `+0x58`, `+0x78`, `+0x80`, `+0x88`, and `+0x98` into corresponding payload fields. The helper also writes the payload vtable pointer.
- Reward Step request's first DWORD is therefore the second DWORD in the descriptor payload's initial pair, i.e. payload `+0x0C`, and its provenance is a DWORD copied from parsed Mission Info row offset `+0x0C`. The semantic column name/value meaning is still unknown without the resource file/header and row parser's exact field mapping.

The Mission Info parser also enforces a parsed-column count of 13 in its row-processing validation path before accepting a row. Do not assume those 13 columns' labels or semantics from the count alone.

### Important boundary

This proves the Mission Info parser inserts into the tree-shaped destination passed as its context `+0x50`, and that the node/payload layout matches the lookup path. It does not prove that the separate Collection Helper manager state tree at `0x1428EAFF8` is populated by this parser. The manager tree and descriptor registry remain separate structures.


## Follow-up: absolute-reference cross-check for manager state roots (2026-12-14)

A whole-image disassembly cross-check for absolute references to `0x1428EAFF8` and `0x1428EB010` found only:
- manager initialization stores that create the two sentinels at `0x1400F2ED4`, `0x1400F2EFD`, `0x1400F2F0E`, and `0x1400F2F31`;
- manager destruction/cleanup references at `0x141C4D54B`, `0x141C4D55E`, and `0x141C4D565`.

No other direct absolute-address reference to either root appears in the disassembly. This does not rule out access through a manager pointer or a copied root pointer, but it confirms that further population tracing must follow indirect object references/callbacks rather than expecting another static global-address xref.

A complete call-instruction cross-check for the manager lookup helpers likewise shows their consumers remain within the manager region already documented. The global insert helper `0x1400F5FD0` has many unrelated callers across the executable, so its xrefs alone cannot be treated as evidence of writes to manager root `+0x28`.


## Follow-up: Mission Reward Info parser destination and record shape (2026-12-14)

The uploaded executable was rematerialized from the user's Library and rechecked; SHA-256 remains `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`.

### Reward Info loader shares the mission configuration context

The generic mission loader routine invokes the Reward Info parser at `0x14171F790` from loader block `0x1417230B5`, then invokes the Mission Info parser at `0x141720480` from adjacent loader block `0x1417231A5`. Both blocks obtain their parser context from the same parent object field `[rdi+0x08]`. The Reward Info parser saves that context as `r13` and uses `r13+0x40` as its ordered-tree root; the Mission Info parser uses the same context's `+0x50) tree. This ties the Reward Info and Mission Info data structures to the same mission-configuration context used by the descriptor lookup path, rather than to the Collection Helper manager singleton.

### Reward Info tree node and associated records

In parser `0x14171F790`:
- The destination tree is `context+0x40`.
- New tree nodes are allocated as `0x40)-byte structures.
- The parsed key is stored at node `+0x20).
- The associated vector/container begins at node `+0x28).
- For each accepted row, the parser appends a record of exactly `0x14) bytes to that node's associated vector. The fast path copies 16 bytes and writes the remaining DWORD separately; the fallback calls `0x1400D8800` with the same 20-byte source record.

This establishes a mission-configuration Reward Info index keyed by a parsed DWORD, with one or more 20-byte records associated with each key. It is structurally separate from the Mission Info descriptor tree at context `+0x50), and separate from the Collection Helper manager's own auxiliary tree at global `0x1428EB010`.

### Limits

The parser's field-token conversion and source-column labels have not yet been fully resolved. Do not assume the Reward Info key is the Collection Helper mission ID, nor that its 20-byte records are identical in meaning to Reward Step ACK records merely because both have a 20-byte stride. The next step is to trace how Mission Info descriptor fields reference this Reward Info tree and whether any Reward Step caller/validator reads its records.

No production source changes, build, or runtime/client test were performed.


## Follow-up: Mission descriptor condition-reference validation (2026-12-14)

Revalidated the executable at SHA-256 `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`.

### Descriptor +0x98 is a one-DWORD reference vector

Validator `0x1417242E0` performs the following checks:
1. It obtains the Mission descriptor using `0x141726D80` from the supplied mission ID.
2. It reads the descriptor's pointer at `descriptor+0x98`.
3. It requires that vector's byte length, rounded down to a DWORD boundary, to be exactly 4 bytes.
4. It reads the sole DWORD and looks it up through `0x140CC57C0`.

The lookup helper `0x140CC57C0` searches the ordered tree rooted at `[context+0x20]`, using the supplied DWORD as the key, and returns the associated payload at tree node `+0x28`. The validator then converts the payload's internal pointer sequence to a DWORD vector through `0x14171CC30`. That helper copies the DWORD at `source_element+0x04` for each pointer in the source sequence.

### A second keyed lookup follows

The validator passes the first DWORD from the converted vector to `0x1417218C0`. This helper searches a different tree rooted at `[context]` and returns the matching node payload at `node+0x28`. The validator then requires fields in that returned payload to satisfy:
- DWORD at payload `+0x08` equals `1`
- DWORD at payload `+0x10` equals `1,000,000` (`0xF4240`)

Only after these checks does the validator return true.

### Interpretation boundary

This proves that Mission descriptor `+0x98` contains a single DWORD reference which traverses two keyed configuration lookups before a fixed payload predicate is checked. It is strong evidence that the field participates in a condition/configuration validation chain, but the resource column names and business meaning of the two tree keys are not yet established. The helper names are intentionally kept as addresses; do not label them as reward IDs, condition IDs, or unlock counts without parser-to-field proof.

This gives a concrete bridge between the Mission descriptor and the condition/configuration trees. The next step is to map the two lookup trees to the Condition Group and Condition Group List parsers, then inspect whether the Reward Info tree at configuration `+0x40` is read by the same validator or a separate reward-validation path.

No production source changes, build, or runtime/client test were performed.


## Condition Group / Condition Group List parser-to-tree mapping (2026-12-14)

The two lookup roots used by validator `0x1417242E0` can now be tied to their configuration parsers through loader call arguments:

- Loader `0x141722F3F` calls parser `0x14171DA90` with `rcx = [rdi+0x08]`. At parser entry, `rcx` is retained as `r12`. The parser initializes/searches/inserts its ordered tree through that context pointer itself; node key is at `+0x20`, payload at `+0x28`. This matches the validator's second lookup helper `0x1417218C0`, which searches the tree rooted at `[context]`.
- Loader `0x14172302D` calls parser `0x14171E8E0` with the same context argument `rcx = [rdi+0x08]`. That parser retains the context as `r13`; it performs an ordered-tree lookup rooted at `[r13+0x20]` and another at `[r13+0x30]`. The first of these matches the validator's initial lookup helper `0x140CC57C0`, which searches the tree rooted at `[context+0x20]`.
- In the latter parser, the `+0x20` tree's selected node payload is read from node `+0x28`; the parser then uses the separate `+0x30` tree in subsequent processing. This is consistent with the validator's sequence: descriptor `+0x98` key -> context `+0x20` lookup -> pointer-vector conversion (copy DWORD at each pointed element `+0x04`) -> context-root lookup.
- The parser-to-tree linkage supports identifying the structures by their source files: the `[context]` tree is populated by `EssenMissionConditionGroup.txt` parser `0x14171DA90`; the `[context+0x20]` and `[context+0x30]` trees are handled by `EssenMissionConditionGroupList.txt` parser `0x14171E8E0`.

This establishes the source-file/tree-root mapping, but does **not** yet establish the business meaning of the individual DWORD keys or the exact names of the row columns. Keep those semantic labels unresolved until the parser's input-field extraction is traced back to authoritative column definitions or corroborating runtime data. No production source changes, build, or client test were performed.


## Parser field-position trace and Reward Info separation (2026-12-14)

Further disassembly of the parser bodies provides positional (not semantic) CSV-column evidence:

### `EssenMissionConditionGroup.txt` parser `0x14171DA90`

- The parser builds a row object and inserts it into the tree rooted at the supplied context pointer. The ordered-tree key is the DWORD at row-object offset `+0x04`; the node payload at `+0x28` points to the row object.
- The parser extracts zero-based source field indices 3 through 8:
  - field 3 -> row DWORD `+0x04` (tree key)
  - field 4 -> row DWORD `+0x00`
  - field 5 -> row DWORD `+0x08`
  - field 6 -> row DWORD `+0x0C`
  - field 7 -> row DWORD `+0x10`
  - field 8 -> row byte `+0x14`
- This is a verified positional mapping from the parser's field-index selection and stores. The actual CSV column names and meanings are not present in this binary evidence.

### `EssenMissionConditionGroupList.txt` parser `0x14171E8E0`

- The parser uses the ordered tree rooted at `context+0x20`; it selects a row key from zero-based source field index 5 (integer conversion result at `0x14171EFCE`, subsequently used as the key in the `+0x20` tree search).
- It also accesses a separate tree rooted at `context+0x30` using another parsed DWORD. The full semantic role of that second tree and the exact row-to-payload relationship remain unresolved.
- The parser also accesses an auxiliary structure at `context+0x60`; do not conflate this with the validator's second lookup tree, which is rooted at `context` and populated by the Condition Group parser.

### Reward Info is a separate configuration structure

- `EssenMissionRewardInfo.txt` parser `0x14171F790` inserts into a distinct ordered tree rooted at `context+0x40`.
- The tree node key is a 64-bit value at node `+0x20`; node payload at `+0x28` owns a vector of fixed 20-byte records (the parser's append path advances the destination by `0x14` bytes).
- The verified validator `0x1417242E0` does not access `context+0x40` in its disassembled lookup chain. Its observed lookups are `context+0x20` followed by `context`. This supports treating Reward Info as a separate structure from the condition-reference validation chain; it does not prove that no other reward-validation routine reads Reward Info.

Column names and business semantics remain deliberately unresolved. No production source changes, build, or client test were performed.


## Reward Info runtime lookup path (2026-12-14)

A separate runtime consumer of the Reward Info tree has been identified at `0x141724910`. This is distinct from the condition-reference validator `0x1417242E0`.

Observed behavior of `0x141724910`:

1. Receives the configuration context through its first argument; obtains the tree rooted at `[context+0x40]`.
2. Searches that ordered tree using the 32-bit key passed in `edx` (the tree node stores the key in its 64-bit key slot at `+0x20`).
3. Obtains the selected node's payload vector from node `+0x28`.
4. Iterates the vector as 32-bit values.
5. For each value, searches a second ordered tree rooted at `[context+0x20]`, using that value as the key.
6. For a matching node, reads its payload pointer at node `+0x28` and tests byte `payload+0x48`. It returns true when at least one vector value resolves to a node whose byte at `+0x48` is nonzero; otherwise it continues and eventually returns false.

This establishes a concrete runtime relationship: Reward Info entry -> list of DWORD references -> lookup in the Condition Group List tree -> per-entry active/valid byte at payload `+0x48`. The exact semantic name of that byte and the referenced DWORDs remains unknown.

Static call-site search found callers at `0x140134527`, `0x1410324A4`, and `0x14172B55D`. Two callers first resolve a Mission Info descriptor through `0x141726D80`, then pass descriptor payload DWORD `+0x08` as the key to `0x141724910`. On success they pass descriptor DWORDs `+0x08` and `+0x0C` to `0x1407015D0`. This is consistent with a mission/UI-side reward availability or display gate, but the exact user-visible meaning of the downstream action has not been established.

A related helper `0x141724800` follows a similar vector-to-`context+0x20` lookup pattern, but starts from the tree at `context+0x30`; it is called from multiple additional client paths. Its precise semantic role remains open.

No production source changes, build, or client test were performed.


### Parallel lookup gate using the Condition Group List auxiliary tree

The related helper `0x141724800` was inspected in more detail. It uses the same broad membership-test pattern as `0x141724910`, but begins from a different root:

- It searches the tree rooted at `[context+0x30]` using the supplied DWORD key.
- It obtains the selected node payload vector and iterates its DWORD entries.
- Each DWORD is searched in the tree rooted at `[context+0x20]`.
- For each match, it reads the node payload at `+0x28` and tests byte `payload+0x48`.
- It returns true when at least one referenced entry has a nonzero byte at payload `+0x48`; otherwise false.

This makes `context+0x30` a second reference-list source feeding the same `context+0x20` record tree used by the Reward Info check. The Reward Info path (`context+0x40`) and this auxiliary path (`context+0x30`) therefore share a downstream membership/flag test but are distinct source collections. Call-site search found `0x141724800` used in multiple client flows, including `0x141051045`, `0x1413BC466`, `0x1413BCD45`, `0x1413C7109`, `0x1413C797F`, and `0x1413CE296`.

The exact meanings of the byte at payload `+0x48`, the `context+0x30` collection, and the UI flows at those call sites are not established yet.


## Call-site behavior around the two reference gates (2026-12-14)

The disassembly of the callers adds useful constraints on how the lookup helpers are used:

### Reward Info gate `0x141724910`

- At callers `0x1401344E0` and `0x14103247C`, code first reads a DWORD at offset `+0x40` from a selected object and resolves a Mission Info descriptor through `0x141726D80`.
- It then reads descriptor DWORD `+0x08` and passes that as the key to `0x141724910`.
- When the gate returns true, the caller stages descriptor DWORDs `+0x08` and `+0x0C` into a 2-DWORD structure and passes it to `0x1407015D0`.
- This is direct evidence that the Reward Info membership test gates a downstream client action/data update. It is not sufficient to name that action as a reward claim or reward grant.

### Auxiliary reference gate `0x141724800`

- Caller `0x141050E33` obtains a mission/config context from `0x141722140`, passes a runtime DWORD (`r14d`) to `0x141724800`, and branches away if the gate returns false.
- If true, it passes the same DWORD to `0x141726FE0`, which searches another tree rooted at `[context+0x20]` and returns the matching node payload at `+0x28`; subsequent code iterates a DWORD vector from that payload.
- Caller `0x14172B552` passes DWORD `[rdi+0x04]` to `0x141724910`; if true, it forwards the full object at `rdi` to `0x1407015D0`. This is another use of the Reward Info gate outside the two Mission Descriptor callers.
- The gate therefore acts as a predicate before further lookup or client-side processing, rather than being the network Reward Step request handler.

### Semantic boundary

The call sites establish control-flow dependencies and exact key provenance, but not the user-facing names of the UI actions or the meanings of the checked flag byte. The native Reward Step network request builder remains the separate path already documented at `0x140701E20`. No production source changes, build, or client test were performed.


## Corrected downstream packet identity: legacy Mission Give Reward vs R188607 Reward Step (2026-12-14)

The downstream function previously referenced as `0x1407015D0` has now been decoded as a packet builder, and its native opcode was resolved against the repository's R188607 client opcode table.

### Reward Info gate -> legacy Mission Give Reward

- Function `0x1407015D0` writes native opcode `0x0172` (decimal 370).
- R188607 client opcode table maps raw 370 to `eServer_MISSION_GIVE_REWARD_REQ`.
- The packet body is exactly 8 bytes, copied as one 64-bit value from the caller-supplied pointer. Callers stage two DWORDs in that memory.
- The Reward Info gate callers therefore lead to the legacy `eServer_MISSION_GIVE_REWARD_REQ` path, not the R188607 Reward Step request.
- This is strong evidence that `0x141724910` is used as an eligibility/reference predicate for the legacy mission reward request. Do not infer the precise semantic names of the two DWORDs without further provenance.

### Separate R188607 Reward Step request

- Function `0x140701E20` writes native opcode `0x0673` (decimal 1651), confirmed in its packet construction block at `0x1407020E8`.
- Its body is 12 bytes: an 8-byte value dereferenced from the caller's pointer, followed by a 4-byte value from `r8d`.
- Its caller `0x1400F8830` stages the first two DWORDs from Mission Info descriptor offsets `+0x0C` and mission ID, then passes the third DWORD from the per-mission step/count lookup.
- The request builder also traverses a separate manager configuration/state structure before sending, so the packet is emitted only after its caller's preconditions and in-flight flag handling.
- This confirms that the old Mission Give Reward packet (raw 370, 8-byte body) and the R188607 Reward Step packet (raw 1651, 12-byte body) are distinct protocol operations.

### Implementation consequence

Server work must not route raw 370 to the R188607 Reward Step handler, nor reuse the legacy Mission Give Reward serializer/ACK as a substitute for raw 1651. The two operations need separate dispatch, validation, state transition, and response contracts.


### R188607 server profile mapping cross-check

The server-side `R188607OpcodeTable.cs` confirms the profile distinction:

- Legacy `eServer_MISSION_GIVE_REWARD_REQ`: raw 370 -> logical 733.
- Legacy `eServer_MISSION_GIVE_REWARD_ACK`: raw 629 -> logical 840.
- No entries currently exist for native Reward Step raw request 1651, success ACK 836, or failed ACK 1851 in this table.

Thus the legacy packet path is already represented by the R188607 profile's raw-to-logical table, while the three Reward Step packet IDs remain unmapped in the current profile table. This supports the existing server-gap finding and reinforces that Reward Step requires its own explicit profile mappings and dispatch/serialization path.


## Reward Step success record consumption and state update (2026-12-14)

The success callback's record consumer chain was disassembled through its final tree-update helper.

### Wire-record traversal: `0x141666610`

- Receives a vector whose element stride is exactly `0x14` (20 bytes), calculated by dividing byte length by 20.
- For each record, passes:
  - qword at record `+0x00` as a 64-bit value,
  - DWORD at record `+0x08`,
  - remaining 8 bytes at `+0x0C..+0x13` are not read by this loop.
- It splits the qword into low DWORD (passed as the first selector) and high DWORD (passed as the second selector), and passes the DWORD at `+0x08` as the third value to `0x141666400`.
- This only proves which bytes this callback loop consumes; it does not establish the semantic names of the fields or whether other consumers use the trailing 8 bytes.

### Record routing: `0x141666400`

- Branches on the low DWORD from the record to select a client-side object family.
- For selected object families, it resolves an object using the high DWORD and reads its type discriminator at object `+0x20`.
- When the discriminator equals 4, it iterates a pointer vector at object `+0xD0..+0xD8`, reads each pointed element's DWORD at `+0x1C`, and calls `0x141667790` with value 1.
- In the alternate branch, it reads a DWORD at the resolved object `+0x1C` and calls `0x141667790` with the record's DWORD at `+0x08` as the value.
- Other selector families are forwarded to `0x141667670` for a separate client-side path.

### State insertion: `0x141667790` -> `0x1400F5FD0`

- `0x141667790` constructs a two-DWORD pair: key = its `edx` argument; value = its `r8d` argument.
- It passes that pair to `0x1400F5FD0` with the root object at `[this+0x10]`.
- `0x1400F5FD0` searches/inserts an ordered tree under that root, using the first DWORD as the key and storing the second DWORD in a newly allocated 0x28-byte node at offsets `+0x1C` (key) and `+0x20` (value).
- The update result is returned as a node pointer plus an inserted/existing boolean in the output pair. This is a client-side keyed state map update, not direct evidence of a database write or server-side persistent claim.

### Confirmed interpretation boundary

The Reward Step success callback applies per-record values to client-side keyed state after resolving the relevant object family. The exact domain meaning of the keys, values, selector families, and the unused trailing 8 bytes is still unresolved. In particular, the callback's local state-map update must not be mistaken for the authoritative server persistence contract. No production source changes, build, or client test were performed.


## Follow-up: Reward Step success path and the shared client-side state registry

Binary reviewed: `trgame_unpacked(1).exe`, SHA-256 `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`.

### Singleton and tree ownership

- `0x141666230` is a lazy-initializing accessor for a global singleton at `0x142B5C260`. It initializes a separate ordered-tree sentinel at `0x142B5C270`, which is the tree root at singleton offset `+0x10`.
- `0x141667790` is a writer for that tree. It receives a 32-bit key in `edx` and 32-bit value in `r8d`, then calls the generic ordered-tree insertion routine `0x1400F5FD0`. The node stores key at `+0x1C` and value at `+0x20`. Important refinement: this is insert-only/first-write-wins for an existing key. The existing-key branch returns the existing node and a false insertion flag without replacing its stored value; only a missing key allocates and links a new node.
- The global is initialized/cleaned up by `0x141666230` and `0x141666380`; the cleanup path is also exposed by a wrapper near `0x141C56660`. Direct RIP-relative references to the global are concentrated in initialization/cleanup; ordinary users obtain the singleton through `0x141666230`.
- This singleton tree is distinct from the Collection Helper/Mission configuration trees rooted at `[context]`, `[context+0x20]`, `[context+0x30]`, and `[context+0x40]`. It is also distinct from the Collection Helper manager's per-mission tree at `0x1428EAFF8`. No evidence supports treating these roots as interchangeable.

### Success callback is one producer among several

- The Reward Step success wrapper `0x1415EC0D0` clears the manager's in-flight flag, refreshes Collection Helper data through raw request 615, and passes the 20-byte-record vector to `0x141666610`.
- `0x141666610` iterates the vector at 0x14-byte stride and forwards the first qword plus the DWORD at record offset `+0x08` to `0x141666400`. The remaining 8 bytes are not consumed by this loop.
- The shared consumer `0x141666400` branches on the low DWORD of the qword selector and uses its high DWORD to resolve a client-side mission/collection object. For the object discriminator `+0x20 == 4`, it walks the object's pointer vector at `+0xD0..+0xD8`, takes each element's DWORD at `+0x1C`, and inserts value 1 into the singleton tree. In the alternate branch it uses the resolved object's DWORD at `+0x1C` as key and the record DWORD at `+0x08` as value.
- The same `0x141666400` consumer is called by numerous unrelated event-processing functions (including callers around `0x1400F0FFF`, `0x14015BB7E`, `0x14016F3DB`, `0x1401A5FCF`, `0x140230446`, `0x140341D83`, and `0x140D2D923`). This establishes the tree as a shared client-side keyed state/progress registry fed by multiple event sources, not a data structure unique to Collection Helper Reward Step.
- Other producer paths synthesize the same 20-byte record format before calling `0x141666400`. For example, `0x14015BB20` writes selector `0x64`, a source DWORD, another DWORD, then a `0x7FFFFFFF` sentinel; `0x1401A5F70` copies three source DWORDs and appends the same sentinel. Therefore the record's trailing 8 bytes cannot be assumed to be meaningful fields in every producer.

### What remains unproven

- The state tree's write contract is now grounded, but its downstream readers and exact semantic labels for selector families and key/value pairs are not yet identified.
- In particular, do not label the stored value as a reward amount, timestamp, completion count, or DB-persisted state. The disassembly proves an in-memory ordered-tree update only.
- The Reward Step ACK's 20-byte record is therefore a shared event-update input. Server implementation still requires an independently verified server-side contract and persistence/claim semantics; do not reuse the normal Mission Give Reward handler or invent a serializer.


## Follow-up: downstream reader of the Reward Step state registry

### The state registry is consumed immediately after event records are applied

- `0x141666610` calls `0x1416666E0` after iterating all 20-byte records. The latter receives the same singleton/global-state handle returned by `0x141666230`.
- `0x1416666E0` walks the ordered tree at singleton offset `+0x10` (the same root written by `0x141667790`). It traverses nodes in key order; each node's key is read from `+0x1C`. The node's DWORD value at `+0x20` is also consumed in at least one typed branch.
- This closes an important gap: the tree written by the Reward Step event path is not simply an unobserved cache. The post-event callback runs a downstream pass over its entries and resolves each key against a separate global object/configuration tree rooted at `0x14298A300`.
- For each key, the reader obtains the corresponding object payload and branches on its discriminator at object `+0x20`. One observed path handles discriminator 3 and then checks a nested object at `+0xB0`; another path inspects the item's 16-bit type at object `+0x02`. When that type is `0x00C8`, it calls `0x14128B6D0` with the current state-tree key and the state-tree value at node `+0x20`.
- The reader also handles other 16-bit type cases through distinct routines (including paths for `0xC350`, `0x00C9..0x00DE`-range values, and several explicit type constants). Those are client object/type dispatches; their domain labels remain unproven.
- The routine performs a second pass over the singleton's offset `+0x18` structure after the `+0x10` state-tree pass. That auxiliary structure is distinct from the key/value state tree and should not be conflated with its entries.

### Interpretation and limits

- The verified data flow is now: Reward Step success ACK records -> shared event consumer -> first-write-wins key/value tree at singleton `+0x10` -> post-event reader `0x1416666E0` -> resolve each key in the separate `0x14298A300` object tree -> type-specific client handlers.
- The post-event reader's explicit use of node `+0x20` in the `0xC8` path confirms that the stored value is operational input, not merely a marker. It still does not establish the value's business meaning, nor does it prove server-side persistence.
- This also sharpens the implementation boundary: a server ACK must provide records that drive the client's key/value state update and subsequent type-specific processing. A guessed constant/empty ACK would not reproduce that behavior.


## Follow-up: typed state entries feed a capped keyed counter

- The `0xC8` item-type branch in `0x1416666E0` calls accessor `0x14128B280`, then calls `0x14128B6D0` with the state-tree key as `edx` and the state-tree value as `r8d`.
- `0x14128B280` lazily initializes a separate global keyed container rooted at `0x142B43F40`. This container is not the Reward Step state tree at singleton `0x142B5C260/270`.
- `0x14128B6D0` checks an enabled/initialized byte at container offset `+0x10`, then searches its own ordered tree by the supplied key. If the key already exists, it adds the supplied value to the node's DWORD accumulator at `+0x2C`, clamping the result to a maximum of `0x63` (99). If absent, it inserts a new node containing the key and initializes the accumulator to `min(value, 99)`.
- This proves that, for the `0xC8` typed-object branch, Reward Step state entries can feed a keyed, additive client-side counter with a hard cap of 99. The value at state-tree node `+0x20` is treated as an increment, not as an absolute replacement value, in this path.
- The type's business label and what the counter counts remain unresolved. Do not name it as a mission completion count, collection quantity, reward count, or DB field without corroborating config/string evidence. Other object type branches use different handlers and may interpret the same state-tree value differently.


## Follow-up: event state is batch-scoped and cleared after consumption

- Confirmed the post-processing cleanup path: `0x1416666E0` finishes its state/type dispatch and calls `0x141666380` with the singleton handle.
- `0x141666380` first clears the ordered tree at singleton offset `+0x10` via `0x1400E9430`, then walks and frees every node in the tree rooted at singleton offset `+0x00`, restores its sentinel links, and resets the associated node count at `+0x08` to zero.
- Therefore the first-write-wins behavior described above is scoped to one event-processing batch: duplicate keys within the same batch do not replace the first stored value, but the processed entries are subsequently removed. It is not evidence of a permanent first-write-wins user-progress store.
- This gives a more accurate lifecycle: collect unique keyed event entries -> run typed object handlers over the collected entries -> clear the two transient trees. The separate accumulator at `0x142B43F40` is updated by applicable typed handlers and is not the same container as the transient event batch.
- This is still client-side runtime state. It narrows the likely role of the Reward Step ACK records to event-batch inputs that trigger local typed handlers, rather than directly representing a durable server-side reward ledger.



## Follow-up: selector-specific record resolution and object-registry dispatch (2026-12-15)

The uploaded binary was re-materialized from the Library and re-verified before this pass:
- File: `trgame_unpacked(1).exe`
- SHA-256: `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`
- Disassembly was checked directly at `0x141666400`, `0x141666610`, `0x1416666E0`, `0x140CC5800`, and `0x141667790`.

### Selector 0x64 has a distinct two-stage resolver

- In `0x141666400`, the low DWORD of the record's first QWORD is the selector. Selector `0x64` takes a distinct path; it is not handled as an ordinary key/value pair.
- The path obtains a context through `0x140031CD0` and calls `0x140CC5800` with the record's second DWORD as lookup key.
- `0x140CC5800` searches the ordered tree rooted at `[context+0x20]`, compares the key against node `+0x20`, and reads the payload at node `+0x28`. It returns a nested pointer at payload `+0xB0` only when that payload's discriminator at `+0x20` equals 3; otherwise it returns null.
- The returned nested object is then checked for discriminator 4 at `+0x20`.
  - If discriminator 4, the consumer walks the pointer vector `[object+0xD0, object+0xD8)`; for each non-null element it inserts that element's DWORD at `+0x1C` into the transient State Tree with value 1.
  - Otherwise it inserts the resolved object's DWORD at `+0x1C` as the key and the ACK record's DWORD at `+0x08` as the value.
- This grounds a selector-specific interpretation: for selector `0x64`, the second DWORD is a lookup key into a configuration/object tree, while the third DWORD becomes a value only on the non-type-4 branch. It is unsafe to model all 20-byte records as three generic mission/reward fields.

### Post-event reader resolves State Tree keys through a separate global object registry

- In `0x1416666E0`, the transient State Tree is traversed from the singleton's `+0x10) root; each entry key is node `+0x1C), and its associated DWORD value is node `+0x20).
- Each key is looked up in a separate global ordered tree rooted at `0x14298A300), whose node key is `+0x20) and payload is `+0x28).
- The payload is checked for discriminator 3; when it matches, the reader follows its nested pointer at `+0xB0) before selecting the typed processing path. This independently confirms that State Tree keys identify objects in a registry, rather than directly identifying DB rows or reward IDs.
- The reader then dispatches by the resolved object's discriminator and, in one path, its 16-bit type at object `+0x02). The `0x00C8` path continues to call `0x14128B6D0`, which applies the keyed additive accumulator with cap 99 as already documented. Other type branches call separate handlers; their business labels remain unresolved.

### The post-event routine also performs key-triggered refresh side effects

Before walking the State Tree, `0x1416666E0` checks for several fixed keys and can issue separate requests:
- Presence of key `0x00C8` invokes `0x140720ED0`, whose packet builder writes raw opcode `1986 / 0x07C2`; the uploaded R188607 opcode CSV names this `eServer_SHOP_CURRENT_TR`.
- Presence of key `0x01F4` invokes `0x140712A80` with argument 1; presence of key `0x044C` invokes the same builder with argument 2. That builder writes raw opcode `50 / 0x0032` followed by a 16-bit argument; the opcode CSV names raw 50 `eServer_GET_EXP_REQ`.
- Other fixed-key checks invoke additional handlers or request builders. These are independent side effects of the shared post-event consumer and must not be mistaken for the Reward Step ACK's own wire contract.

### Implementation boundary refined

- The ACK record stream is an event-batch input consumed by a selector-specific client dispatcher. The first QWORD is a selector plus lookup identifier; the third DWORD is consumed as a value on at least one branch, while other branches synthesize value 1 from object-owned child entries.
- The client then resolves each resulting State Tree key through a separate object registry and invokes type-specific handlers; some handlers update additional local counters and some fixed keys trigger separate network refresh requests.
- The exact semantics of the selector families, the `0x00C8` type, and the authoritative server-side persistence/claim rules remain unproven. No production source changes, build, or client test were performed.


### Cross-reference refinement: the 0x00C8 accumulator is shared infrastructure

A full disassembly xref pass for `0x14128B280` and `0x14128B6D0` found callers outside the Reward Step post-event reader, including code around:
- `0x140FCD936` / `0x140FCD982`
- `0x1410DA8F2` / `0x1410DA92B`
- `0x141264F06` / `0x141264F40`
- `0x14134CAF8` / `0x14134CB34`
- `0x141654C70`

These callers also obtain the same global container through `0x14128B280` and update it through `0x14128B6D0`, sometimes using child-object fields such as `+0x1C` and `+0x90), or synthesizing an increment of 1. This confirms the capped keyed accumulator is shared client infrastructure, not a Collection Helper-only data structure. Its use by Reward Step is one producer/consumer path among several.

The binary also contains resource-path strings for:
- `script/CollectionRenewal/EssenMap_CollectionRenewal_ObjectInfo.txt`
- `script/mission/LevelMission/EssenCollectionHelperMissionInfo.txt`
- `script/mission/LevelMission/EssenMissionStepInfo.txt`
- `script/Content/CollectionHelperString.data`

These strings identify concrete configuration/resource families present in this client build. They do not, by themselves, establish the business meaning of object type `0x00C8` or the server persistence schema. Future semantic mapping should correlate the Collection Renewal ObjectInfo resource and Collection Helper mission resources with the parser/loader and object-tree construction paths before assigning domain labels.


### Object/resource lookup trace: CollectionHelperString is not yet a proven loader anchor

A deeper disassembly pass around the CollectionHelperString.data references resolved the helper routines they call:

- 0x1416D6C70 walks a small-vector/list stored on the receiver ([this+0x88] through [this+0x98]). For each entry it compares the supplied string with the string object at entry +0x60; entries are skipped/disabled when receiver flag [this+0x18] & 0x100 is set.
- 0x1416D6D40 performs the same string comparison but first filters entries by a DWORD at entry +0x48.
- 0x1416D6E10 performs the same string comparison but filters by a DWORD at entry +0x4C.

These are generic lookups over an object's entry list, not file parsers. The references from the broad routine at 0x1400EB0A0 therefore show that CollectionHelperString.data participates in a string-keyed object lookup; they do not prove that this routine loads EssenMap_CollectionRenewal_ObjectInfo.txt, nor that it parses Collection Helper mission data.

The global ordered tree at 0x14298A300 is also not Collection Helper-specific. Its key is a DWORD at node +0x20, and its payload is at +0x28; the full executable contains many references to this same root across unrelated code regions. One concrete generic consumer path is:

1. A caller resolves a DWORD key against the tree rooted at 0x14298A300.
2. It passes the resulting payload to 0x1416FA9F0.
3. 0x1416FA9F0 reads an object key from the caller's entry at +0x1C, performs another lookup in a tree obtained through 0x140031CD0, and checks the returned payload discriminator at +0x20.
4. For discriminator 3 it follows payload pointer +0xB0, stores the resolved object in the caller state, and dispatches to 0x1416FB630 with a fixed 0x40-sized setup argument.

This establishes a reusable object-registry/configuration-resolution mechanism, but still does not identify the registry's owning parser or map its entries to Collection Renewal ObjectInfo rows. The next proof point must be the producer that inserts entries into the relevant registry/tree and the caller that binds the Collection Renewal resource to that producer—not another string xref alone.

No server source was changed; no build or client test was performed.


### Follow-up: registry ownership and CollectionHelperString call-site context

The shared registry root has a lazy initializer at 0x140031CD0. It checks a thread-local generation value against the global generation counter at 0x14298A590; when stale, it initializes the global structure at 0x14298A2E0 (size 0x2B0) and returns it. The ordered tree used by the generic object lookup is the tree at structure offset +0x20, whose root/sentinel is 0x14298A300. This further supports treating the tree as shared runtime infrastructure rather than a Collection Helper-owned map.

The call-site context around 0x1400EB0A0 is also more specific than the filename alone suggested. The same nearby string cluster contains GuideMission UI keys and assets, including Category%d, Alarm%d, Mission%d, HaveItemMark%d, Reward%d, ItemImg%d, and gui/lobby/GuideMission/*.gui. In this routine, CollectionHelperString.data is passed as a string key to the generic entry-list lookup; the returned entries are then invoked through their virtual callbacks. A later lookup uses the same path with the integer filter 5. This is evidence of a UI/content lookup consumer, not evidence of a file parser for EssenCollectionHelperMissionInfo.txt or EssenMissionStepInfo.txt.

The three mission/resource paths (EssenMap_CollectionRenewal_ObjectInfo.txt, EssenCollectionHelperMissionInfo.txt, EssenMissionStepInfo.txt) still have no direct code xrefs in the full disassembly, and a raw scan found no embedded absolute-pointer table entries pointing to those strings. Dynamic registration or an indirect resource table remains possible; the static evidence currently does not identify their loaders.


### Resource-string neighborhood correction: CollectionRenewal ObjectInfo is adjacent to FindHiddenObjSpawner parser diagnostics

The string pool around script/CollectionRenewal/EssenMap_CollectionRenewal_ObjectInfo.txt is not a Collection Helper mission string cluster. Immediately following it are the class label CGameFindHiddenObjSpawner::CSpawnParser::CSpawnParser and diagnostics such as Reject, Not Found Object. ObjectNum[%d], Reject, Failed Open File[%s], and the Spawn method label. Code around 0x14007A7C0 constructs/validates delimited row text and references the adjacent Reject/Failed-Open diagnostics. This makes the ObjectInfo path a much stronger candidate for the FindHiddenObjSpawner spawn parser than for Collection Helper mission logic.

Important qualification: the exact ObjectInfo path at 0x141CC3B30 still has no direct code xref, so the path-to-parser association is based on its tightly adjacent string cluster and matching parser diagnostics/code, not a proven file-open call. It should not be used as the Collection Helper ObjectInfo source without further evidence.

The Collection Helper mission strings are a separate cluster near 0x141CD0D08–0x141CD0F40: CTRCollectionHelperMissionManager::_LoadCategoryInfo, _LoadStepInfo, EssenCollectionHelperMissionInfo.txt, EssenMissionStepInfo.txt, onRecvMissionGiveRewardStepOK/Failed, and onRecvUserCollectionHelperMissionListOK. The actual two mission file paths still have no direct code xrefs in this build. Keep the two resource families separate during future parser tracing.


### Collection Helper manager constructor layout: named category container, unproven file-loading path

The allocation/constructor chain identifies a 0x500-byte manager object: caller 0x140151C11 allocates 0x500 bytes, zero-initializes it, and calls constructor 0x1400DF220. The constructor initializes several distinct subobjects/containers:

- At manager +0x1E0 it initializes a container-like subobject and stores the diagnostic label `CTRCollectionHelperMissionManager::_LoadCategoryInfo - %s` at its first field. It then initializes the subobject's empty fields and sentinel state.
- At manager +0x228 it initializes a separate container-like subobject through 0x14140E570 and stores a different diagnostic/type string at its first field. Its teardown path is 0x14140E640.
- At manager +0x320 it initializes another object through 0x1400E9320; several further tree/list sentinels and vectors are initialized at offsets +0x3E0, +0x3F8, +0x440, and +0x450.
- Manager +0x4D0 stores the `vMissionGiveRewardStepOK` diagnostic string and associated state fields.

This gives a reliable object-layout anchor for future xref tracing: +0x1E0 is explicitly tagged with the LoadCategoryInfo diagnostic, and +0x228 is a separate owned structure. It does **not** prove that +0x1E0 or +0x228 is populated from the two named text files: there are still no direct code references to the literal file-path VAs 0x141CD0D80 or 0x141CD0E50 in the disassembly. The `_LoadStepInfo - %s` string at file offset 0x1CD0D48 likewise has no direct code xref. Treat these strings as diagnostic artifacts until the runtime file-open/parse call chain is found.

No source changes, build, or client test were performed.


### Manager vtable anchor: Reward Step request is a virtual method on the same 0x500-byte manager

The constructor's vftable pointer at 0x141CD1088 was decoded as a function-pointer table. Its slot 61 (byte offset 0x1E8) points to 0x1400F8830, the already-traced Collection Helper Reward Step request method. This independently anchors the 0x1400DF220 / 0x500-byte object as the Collection Helper mission manager rather than an unrelated object that happens to contain similarly named diagnostic strings.

The same vftable includes methods at slots 1 (0x1400FC560), 9 (0x1400FC700), 17 (0x1400FC940), 21 (0x1400FC9A0), 23 (0x1400F9760), 28 (0x1400FA6F0), 32 (0x1400FA6E0), 36 (0x1400FB0E0), and 39–42 (0x1400F9E30, 0x1400FA020, 0x1400FA6A0, 0x1400FA0A0). These are candidate manager operations for subsequent targeted tracing; several slots are shared empty/default implementations and should not be assigned semantic names from their addresses alone.

The vtable confirms the manager identity and supplies a stable method map, but does not close the file-loader gap: the literal path addresses 0x141CD0D80 and 0x141CD0E50 still have no direct code references. In particular, the `_LoadCategoryInfo` and `_LoadStepInfo` diagnostic strings are not sufficient proof that the corresponding path strings are passed to a parser. Future work should trace manager vtable operations and the generic resource-open API to find the actual runtime call chain.


### Correction: 0x1400F8830 is a direct manager method, not vtable slot 61

A raw read of the vftable installed by constructor 0x1400DF220 at VA 0x141CD1088 corrects the earlier vtable interpretation. The qword at index 61 (byte offset 0x1E8) is 0x14002F640, not 0x1400F8830. The prior statement that slot 61 points to RequestMissionGiveRewardStep was incorrect and is superseded by this correction.

Function 0x1400F8830 is nevertheless confirmed as the Collection Helper manager's Reward Step request method through its direct code and data flow:
- It receives the manager in RCX and reads the mission-ID array at manager +0x238..+0x240.
- It resolves the mission descriptor through 0x141726D80, reads descriptor DWORD +0x0C, and performs the per-mission state lookup through 0x1400F2FA0.
- It checks and sets the in-flight byte at the resolved state object's +0x38.
- It logs using the literal CTRCollectionHelperMissionManager::RequestMissionGiveRewardStep (%d)(%d) at 0x141CD1A90.
- It then calls packet builder 0x140701E20 with the two staged DWORDs and the looked-up third DWORD.

Thus the Reward Step member-function identification remains supported; only the claim that it occupies vtable slot 61 is withdrawn. The vtable itself has 0x14002F640 at that slot. Future virtual-method mapping must be based on the raw pointer table rather than the earlier inferred slot list.

No source changes, build, or client test were performed.


### Further qualification: Reward Step method pointer exists in a separate table region

A full aligned-qword scan of the executable found the address 0x1400F8830 stored at file offset 0x1CD1270, which maps to VA 0x141CD1E70. This is outside the primary vftable installed at 0x141CD1088. Therefore, the raw primary-vftable correction above is valid, but it is too strong to label 0x1400F8830 categorically non-virtual: it appears as a function pointer in a separate pointer-table region, whose table start/RTTI owner has not yet been proven. The current defensible conclusion is: 0x1400F8830 is the Reward Step request method by its internal manager-state accesses, log string, and call to packet builder 0x140701E20; it is not primary-vftable slot 61. Its exact dispatch table/interface remains open.

The function's internal path is independently confirmed: it reads the manager's mission-ID array at +0x238/+0x240, resolves the mission descriptor through 0x141726D80, takes descriptor DWORD +0x0C, looks up the per-mission state via 0x1400F2FA0, guards the state object's +0x38 in-flight flag, logs at 0x141CD1A90, and calls 0x140701E20 with the staged pair and state value.


### Critical PE address-mapping correction and direct discovery of both Collection Helper file loaders

A re-check of the PE section table found that .rdata has VirtualAddress 0x1C66000 and PointerToRawData 0x1C65400, a 0xC00 delta. Therefore `strings -t x` offsets are file offsets and must be translated through the section mapping; they cannot be treated as RVAs by simply adding the image base. Several earlier string-address assignments in this report used that invalid shortcut. The following corrections supersede earlier statements wherever they conflict:

- File offset 0x1CD0D80 (`EssenCollectionHelperMissionInfo.txt`) maps to VA 0x141CD1980.
- File offset 0x1CD0E50 (`EssenMissionStepInfo.txt`) maps to VA 0x141CD1A50.
- File offset 0x1CD1550 (`CollectionHelperString.data`) maps to VA 0x141CD2150.
- File offset 0x1CD0D08 (`CTRCollectionHelperMissionManager::_LoadCategoryInfo - %s`) maps to VA 0x141CD1908; file offset 0x1CD0D48 (`...::_LoadStepInfo - %s`) maps to VA 0x141CD1948.

This correction reveals the two direct file-open call sites that were previously missed:

1. Function 0x1400F4580 constructs a file stream and passes VA 0x141CD1A50 to 0x141A09570. It then reads rows through 0x141A097D0 and uses the three-capture comma pattern at VA 0x141CD19C8 (`(.+?),(.+?),(.+?)`). Its row-conversion path extracts three successive integer tokens from the parsed record (record offsets +0x48, +0x60, +0x78). It populates the global tree rooted at 0x1428EAFD8. The insertion path creates/updates a nested ordered map: the first converted integer selects the outer entry, and the next two form an inner key/value pair. The exact business labels for these integers remain unknown.
2. Function 0x1400F5160 passes VA 0x141CD1980 to 0x141A09570, reads rows through the same line-reader family, and uses the two-capture comma pattern at VA 0x141CD18F8 (`(.+?),(.+?)`). It converts two successive integer tokens (record offsets +0x48 and +0x60) and populates the global tree rooted at 0x1428EAFE8. The second converted integer is also used to resolve an entry through the mission/config lookup path; the returned payload is checked at byte offset +0x90 before the row is admitted to the collection structure. The semantic names of the two values and the +0x90 flag are not yet proven.

The lazy global initializer/accessor at 0x1400F2E00 initializes the manager's ordered-tree roots and invokes 0x1400F4580 followed by 0x1400F5160. The relevant roots are 0x1428EAFD8 for the StepInfo loader and 0x1428EAFE8 for the CollectionHelperMissionInfo loader; this directly connects both files to the runtime manager data structures, rather than merely associating them by nearby strings.

### Superseded statements caused by the PE mapping error

- The earlier claim that the two mission file paths had no direct code xrefs is withdrawn. Both paths have direct references and concrete loader functions as documented above.
- The earlier claim that constructor 0x1400DF220 stored `_LoadCategoryInfo` / `_LoadStepInfo` diagnostic strings at subobject offsets +0x1E0 and +0x228 is incorrect. Those constructor stores point to vtable/data addresses 0x141CD0D08 and 0x141CD0E30, not to the diagnostic strings. The actual diagnostic string VAs are 0x141CD1908 and 0x141CD1948.
- The earlier attribution of CollectionHelperString.data to the generic lookup routine around 0x1400EB0A0 is withdrawn. Its corrected VA is 0x141CD2150, with actual references at 0x1400F7E1A, 0x1400F7F77, 0x1400FAAB6, and 0x1400FF4FD. These call sites require their own semantic trace and should not be conflated with the two mission-file loaders.

This correction supersedes the earlier manager-layout/resource-xref conclusions that depended on treating file offsets as VAs. It does not invalidate the separately established Reward Step packet construction/ACK handler traces, which were derived from executable VAs and code flow rather than guessed string VAs. No server source changes, build, or client test were performed.


### Nested StepInfo map and CategoryInfo-to-mission descriptor vector confirmed

The insertion helpers clarify the actual container shapes without requiring semantic guesses about the numeric columns:

- 0x1400F5FD0 inserts a two-DWORD ordered-map entry: key at node +0x1C and value at +0x20. The StepInfo parser passes the second and third converted values to this helper.
- 0x1400F5CB0 inserts an outer ordered-map entry keyed by the first converted StepInfo value. Its node owns the nested map structure at +0x28. Combined with the parser call sites, the StepInfo file therefore builds an outer-key -> (inner-key -> integer-value) map.
- 0x1400F5DB0 inserts a CategoryInfo outer-map node keyed by the first converted value and transfers a vector's begin/end/capacity fields into the node at +0x28/+0x30/+0x38. The second converted value is used to look up a mission/config descriptor through the context returned by 0x141722140 (tree at context +0x50); the resolved descriptor payload is checked at byte +0x90 and then passes additional runtime eligibility checks before it is retained in the category vector. This supports the structural interpretation CategoryInfo key -> vector of eligible mission descriptors, while the exact numeric column labels and the meaning of descriptor byte +0x90 remain unproven.

### CollectionHelperString.data corrected path: separate text-resource dictionary, not the mission config loader

The corrected VA 0x141CD2150 is referenced by code around 0x1400F7E1A, 0x1400F7F77, and 0x1400FF4FD. These sites pass the 42-byte path to generic loader 0x1418F2790. That loader opens the supplied path through 0x141A09570, reads rows through 0x141A097D0, and forwards parsed rows to 0x1418F2AA0 for insertion into the caller-provided resource container.

After loading, the callers perform key lookups using adjacent string keys including `Ment7` (VA 0x141CD2144) and `Ment4` (VA 0x141CD0CC8), then dispatch the resolved value through UI/object callbacks. This identifies CollectionHelperString.data as a separate content-string dictionary used by the client UI/resource path. It is not the parser for EssenCollectionHelperMissionInfo.txt or EssenMissionStepInfo.txt and should not be used to infer their numeric row schemas.


### StepInfo runtime consumer chain: mission -> progress index -> configured value

The StepInfo outer/inner map is consumed by three small manager helpers, which confirms the outer key is the mission identifier used by the Collection Helper UI and Reward Step flow:

- 0x1400F2FA0 reads the per-mission progress tree at manager +0x28, keyed by the supplied mission ID. If present it returns the stored DWORD at node +0x20 plus one; if absent it returns 1.
- 0x1400F2FF0 computes that same next-progress index, resolves the mission in the StepInfo outer tree at manager +0x08, then searches its nested map for the next index. It returns a boolean boundary/presence result; the exact polarity is caller-dependent and is not assigned a user-facing label here.
- 0x1400F30F0 resolves the same mission and next-progress index in the StepInfo nested map and returns the mapped DWORD when found; if the exact key is absent it attempts the preceding index before falling back to zero.

These helpers are called together by UI/progression routines around 0x1400F3DDD, 0x1400F73FB, and 0x1400F76FF. The Reward Step request method 0x1400F8830 also calls 0x1400F2FA0 with the selected mission ID and places that returned next-progress DWORD in the third field of the 12-byte Reward Step request. This closes the chain from EssenMissionStepInfo.txt -> nested StepInfo map -> mission progress lookup -> Reward Step request field 3. The field's business label (for example, whether it represents a reward tier, quota, or other step parameter) remains unproven; do not name it by assumption.


### Clarification: Reward Step request field 3 comes from live progress state, not directly from StepInfo config

The preceding StepInfo runtime section establishes that UI/progression helpers 0x1400F2FF0 and 0x1400F30F0 consult the StepInfo nested map alongside the per-mission progress tree. However, the Reward Step request method 0x1400F8830 calls only 0x1400F2FA0 for its third DWORD. That helper reads the separate per-mission progress tree at manager +0x28 and returns the stored progress value plus one (default 1). The method does not directly read the StepInfo tree at manager +0x08 while constructing this packet. Therefore the accurate relationship is that StepInfo configuration and live progress are consulted side-by-side by the progression/UI logic; Reward Step field 3 is the next-progress index derived from live progress state. Any direct server persistence or acceptance semantics still require server-side protocol confirmation.


### End-to-end user mission list ACK -> live progress map -> Reward Step request

The previously unresolved writer for the Collection Helper manager's progress tree at manager +0x28 is now identified:

1. Raw 312 (eServer_COLLECTION_HELPER_MISSION_GET_USER_MISSION_ACK) reads a count followed by count pairs of DWORDs. For each record, the first DWORD is passed as the ordered-tree key to 0x1400E8A30 and the second DWORD is stored as that key's value. The handler builds a temporary ordered tree and dispatches it through the session object's virtual slot +0x830.
2. The callback at 0x1400F3600 is anchored by the exact log string CTRCollectionHelperMissionManager::onRecvUserCollectionHelperMissionListOK. It calls 0x1400E8BC0 with destination root manager +0x28 and the received temporary tree, then sets manager byte +0x39 to 1 after its UI/update path.
3. 0x1400E8BC0 clears the existing destination tree nodes, resets its sentinel, and calls the generic tree-copy helper 0x140031F80 to copy the received tree into manager +0x28. This is whole-map replacement, not a per-entry merge.
4. 0x1400F2FA0 looks up a mission ID in manager +0x28 and returns the stored DWORD value plus one; if the mission ID is absent it returns 1.
5. Reward Step request method 0x1400F8830 obtains the selected mission ID, calls 0x1400F2FA0, and writes that result as DWORD 3 of the 12-byte raw-1651 request (the first two DWORDs remain descriptor field +0x0C and mission ID).

This establishes the concrete client-side data contract for the Collection Helper list response: mission-key -> server-provided progress DWORD. It also explains the request's third field as the next progress/step index derived from the latest list ACK, rather than a value read directly from the StepInfo configuration file. The StepInfo file is separately consulted by UI/progression helpers 0x1400F2FF0 and 0x1400F30F0 to evaluate configured steps and retrieve their mapped value.

The success callback for raw 836 clears the in-flight flag, issues raw 615 to refresh the user mission list, and processes the returned 20-byte event records through the separate event-state path. The refreshed raw-312 response then replaces manager +0x28 with the latest progress map. This confirms the refresh loop around Reward Step without claiming the server-side database semantics of the progress DWORD.


### Server implementation comparison: legacy Collection Mission is a separate feature path

A direct source audit of AgentServer confirms the new Collection Helper opcodes are not currently wired into the server dispatcher:

- R188607 profile maps native raw 615 to logical 1747 (eServer_COLLECTION_HELPER_MISSION_GET_USER_MISSION_REQ), but ClientConnection's mission dispatch switch has no case for logical 1747 and no call to a Collection Helper list handler.
- Native raw 312 maps to logical 1976 (eServer_COLLECTION_HELPER_MISSION_GET_USER_MISSION_ACK), but no server send packet class/serializer for logical 1976 was found in the current AgentServer source. The mapping entry alone does not create a response path.
- The native Reward Step request raw 1651 and its success/failure ACKs raw 836/1851 are absent from R188607OpcodeTable and have no matching logical handler/send path. The current logical enum does not declare dedicated Reward Step request/success/failure values.

The existing server Collection Mission implementation is demonstrably different:

- MissionHolder.Mission_LoadCollectionMissionInfo reads the legacy EssenCollectionMissionInfo table (fdCollectionNum, fdMissionNum, fdType) and builds type -> mission-number-list.
- collectionMission_GetUserMission invokes stored procedure usp_collectionMission_GetUserMission with missionKind=11 and collectionType, then inserts the returned mission rows into User.Mission.MissionInfo.
- Mission.Handle_CollectionMissionInfo reads one Int32 and returns CollectionMissionInfo_ACK (logical 365), not the Collection Helper List ACK (logical 1976).
- Mission.Handle_MissionGiveReward reads exactly two Int32 values and invokes usp_mission_GiveRewardEx with missionKind, missionNum, pLucky, challengeState, and strengthenItemNum=-1. It then sends the legacy MissionGiveReward_ACK (logical 840), whose payload is a mission list plus reward records.

Consequently, the legacy Collection Mission and generic Mission Give Reward code must not be reused as the implementation of the new Collection Helper list or Reward Step protocols. They have different config sources, request layouts, state containers, stored-procedure contracts, and ACK shapes. The database SQL definitions for the existing stored procedures are not present in the AgentServer source subtree, so their internal transactional behavior cannot be asserted from this source audit.

### Reward Step field provenance: confirmed bytes, unresolved domain label

The raw-1651 packet builder at 0x140701E20 writes opcode 0x0673, then copies one QWORD from the pointer passed in RDX, then writes the DWORD passed in R8D. In the manager method 0x1400F8830, that QWORD is assembled from two DWORDs: the mission descriptor's DWORD at +0x0C followed by the selected mission ID; the final DWORD is the next-progress index from 0x1400F2FA0. This confirms the 12-byte body layout and exact source of each field, but the semantic label of descriptor DWORD +0x0C remains unresolved. The mission descriptor lookup 0x141726D80 resolves through the general Mission Info context tree at context +0x50; it is not a Collection Helper CategoryInfo or StepInfo descriptor. No domain label should be assigned to this field until its parser column and all consumers are mapped.

No AgentServer source files were changed, no build was run, and no client test was performed.


### Reward Step DWORD 1 semantic identification: MissionKind

The previously unresolved descriptor DWORD at +0x0C is now identified as MissionKind by cross-protocol consumer evidence:

- Mission Info parser 0x141720480 reads source field index 3 into the descriptor's DWORD +0x08 and source field index 4 into descriptor DWORD +0x0C. The descriptor-copy helper is 0x141721C70: it copies source DWORD +0x08 to destination +0x08 and source DWORD +0x0C to destination +0x0C. The descriptor is indexed by the first value in the Mission Info tree at context +0x50.
- Two independent runtime consumers, 0x141032488 and 0x14013450B, resolve the descriptor using its Mission Info key, read descriptor DWORD +0x08 and +0x0C, and stage the legacy Mission Give Reward packet in this order: descriptor +0x0C as the first DWORD, descriptor +0x08 as the second DWORD. They call packet builder 0x1407015D0 (native raw 370).
- Server-side legacy handler Mission.Handle_MissionGiveReward reads the first DWORD into `num` and the second into `missionNum`, then passes them to mission_GiveRewardEx as `missionKind` and `missionNum`. It explicitly branches on `num == 3` to update DailyMission state; other kinds update the ordinary Mission state.

This establishes descriptor +0x0C = MissionKind and descriptor +0x08 = MissionNum for the legacy Mission Info descriptor contract. The R188607 Reward Step request builder 0x140701E20 reuses the same MissionKind value as DWORD 1, places the selected Mission ID as DWORD 2, and places the next-progress index derived from the Collection Helper progress map as DWORD 3. Thus the 12-byte request can now be described as `MissionKind, MissionID, NextProgressIndex` at the client data-flow level. This semantic identification is strongly supported by two legacy request call sites plus the server's matching read order and DailyMission branch; it does not imply that Reward Step uses the legacy reward transaction or stored procedure.

No server source changes, build, or client test were performed.


### Reward Step request field semantics corrected and strengthened: MissionKind / MissionID / NextProgressIndex

The Mission Info descriptor field at +0x0C is identified as MissionKind, not merely an unknown config integer:

- In Mission Info parser 0x141720480, source token index 3 is converted to a DWORD at the temporary row structure +0x08, and source token index 4 is converted to a DWORD at +0x0C. The descriptor-copy helper 0x141721C70 copies these fields to the persistent descriptor at the same offsets.
- The parser inserts the descriptor into the Mission Info tree rooted at context +0x50 using the first converted value (descriptor +0x08) as the lookup key. This is the MissionID field used by callers of 0x141726D80.
- Independent legacy-reward callers at 0x141032488 and 0x14013450B read descriptor +0x0C and +0x08, stage them in that order, and call the raw-370 packet builder 0x1407015D0.
- The matching AgentServer `Mission.Handle_MissionGiveReward` reads DWORD 1 as `num`/MissionKind and DWORD 2 as `missionNum`; it passes them to `mission_GiveRewardEx` in that order and explicitly treats MissionKind 3 as DailyMission while other values use ordinary Mission state.

The R188607 Reward Step request builder 0x140701E20 therefore sends a 12-byte body whose client-side meanings are now supported as:

1. DWORD 0: MissionKind (copied from Mission Info descriptor +0x0C).
2. DWORD 1: MissionID (selected mission key).
3. DWORD 2: NextProgressIndex (the stored Collection Helper progress DWORD plus one, from 0x1400F2FA0).

This identifies the field semantics and config provenance; it does **not** authorize reuse of the legacy raw-370 reward procedure for raw-1651 Reward Step. The latter still has distinct StepInfo configuration, in-flight state, 20-byte success event records, and 16-bit failure selector.


### Server implementation direction: no new Client SQL is expected

The implementation objective is the AgentServer protocol and handler, not discovery of a new Client-side SQL package. R188607's Collection Helper is a Client feature. No new stored-procedure definition is assumed to exist in this repository, and the implementation must not block on finding one.

Current server integration points were re-opened directly on branch `work/r187237-room-inner-opcode-compat`:

- `AgentServer/AgentServer.Packet/Mission.cs` contains the legacy mission request handlers and DB-backed operations.
- `AgentServer/AgentServer.Holders/MissionHolder.cs` owns the legacy mission config/state collections, including `CollectionMissionInfo`, `ConditionGroupInfo`, and `ConditionInfo`.
- `AgentServer/AgentServer.Structuring.Missio/MissionInfo.cs` and `UserMissionInfo.cs` are the existing per-user mission state structures.
- `AgentServer/AgentServer.Packet.Send/MissionGiveReward_ACK.cs` and `CollectionMissionInfo_ACK.cs` are legacy serializers. Their layouts are not interchangeable with the R188607 Collection Helper ACKs.
- `AgentServer/AgentServer.Network.Connection/ClientConnection.cs` contains the central opcode dispatch switch. It currently dispatches legacy Collection Mission and Mission Give Reward requests, but not the R188607 Collection Helper / Reward Step logical requests.
- `AgentServer/AgentServer.Holders/ItemHolder.cs` loads item descriptor metadata from the existing database layer. Reward delivery should use the server's existing item/account grant and persistence pathways once the Client reward record semantics are identified; it must not trust client-supplied item IDs or amounts.

The legacy `Mission.Handle_MissionGiveReward` path locks `currentAccount.missionLock`, calls `usp_mission_GiveRewardEx`, updates in-memory mission states, marks TR/EXP for DB refresh, and sends `MissionGiveReward_ACK`. The procedure returns mission rows and reward rows (`rewardType`, `rewardID`, `amount`, `playTime`). This is evidence for the shape of the existing legacy service boundary only. It does not establish that Collection Helper Reward Step uses that procedure, its state values, or its response format.

The new server implementation should therefore be built in layers:

1. Add distinct logical opcode constants and dispatch cases for native raw 615 / 312 and raw 1651 / 836 / 1851, using the R188607 protocol profile. Do not reuse a logical enum value that already names a different opcode in another client profile.
2. Add a Collection Helper config model populated from the actual Client-side definitions (CategoryInfo, StepInfo, and the reward/config sources once identified). Keep it separate from legacy `MissionHolder.CollectionMissionInfo`.
3. Add a per-user progress model and a list ACK serializer matching raw 312's observed count + key/value DWORD pairs.
4. Add Reward Step validation for the exact three request DWORDs (MissionKind, MissionID, NextProgressIndex). The submitted next index is an untrusted claim: derive the expected index from server-owned progress and the server's StepInfo definition, reject gaps/replays/out-of-range values, and serialize the observed success/failure ACK layouts.
5. Resolve reward definitions from trusted server config and grant via existing AgentServer inventory/account persistence functions. The reward transaction must be idempotent and atomic with progress advancement. If the current DB abstraction cannot provide that guarantee, add a clearly isolated persistence adapter using existing tables/operations rather than pretending the legacy procedure is compatible.
6. Add protocol tracing and tests for empty list, existing progress, first step, sequential next step, skipped step, replay/double-click, invalid mission kind/ID, invalid reward definition, and database/grant failure.

No new SQL procedure is required for the protocol reverse-engineering work. Any future DB change must be justified by the verified persistence model and implemented only if the existing server schema/operations cannot safely represent the new state.

### Newly verified server-side integration facts

- The existing legacy mission reward procedure is called only by the old two-DWORD raw-370 handler. Its six parameters and two result sets are visible in AgentServer code, but the SQL body is not available and is not needed to establish the Client protocol.
- The R188607 Reward Step request has three DWORDs, so it is structurally distinct from the legacy two-DWORD request before any reward semantics are considered.
- Existing AgentServer mission config and user mission state classes do not yet model Collection Helper Category/Step progress. The new feature needs its own config/state structures or an explicitly proven mapping; adding its progress into the legacy `MissionInfo.challengeState` field would be an unsupported conflation.
- Existing legacy serializers write reward rows as five DWORDs (20 bytes) for `MissionGiveReward_ACK`. The R188607 Reward Step success ACK's 20-byte records are a separate native response contract whose fields still require semantic mapping; identical stride alone is not grounds to reuse the legacy serializer.
- Existing Collection Mission ACK writes a type, count, then three DWORDs per row. The new Collection Helper list ACK is a count followed by two DWORDs per row, so it also requires its own serializer.

This section supersedes any interpretation that progress depends on locating a Client-new SQL definition. The next work is to finish the Client reward/config provenance and map it to existing AgentServer grant/persistence APIs before writing the new handlers.


### Refined StepInfo lookup semantics from runtime callers

A closer instruction-level pass over `0x1400F2FF0`, `0x1400F30F0`, and their callers refines the earlier StepInfo notes:

- Both helpers first read the per-Mission progress tree at manager offset `+0x28`, keyed by the Mission ID argument. If found, the stored DWORD is incremented; otherwise the candidate progress index is `1`.
- `0x1400F2FF0(manager, missionID)` then checks the StepInfo tree at manager offset `+0x08` for an entry at the candidate index. Its return is a boolean existence/boundary test, not a reward result.
- `0x1400F30F0(manager, missionID)` performs a nested lookup in the same StepInfo tree: outer key = Mission ID; inner key = candidate progress index. On an exact inner-key hit it returns that node's DWORD value at node offset `+0x20`. If the candidate index is absent, it decrements the candidate and searches the preceding index; if that also misses, it returns zero.
- Callers `0x1400F3DDD`, `0x1400F73FB`, and `0x1400F76FF` use the boolean and mapped DWORD as separate outputs. In particular, `0x1400F73FB` obtains the current progress index, then the mapped StepInfo DWORD, and uses both while building per-step UI/state data. This confirms the StepInfo value is not simply the client progress count and should not be copied into the Reward Step request's third DWORD.

For server validation, the supported model is now:

```
storedProgress = serverProgress[missionID] or 0
requestedNextIndex = storedProgress + 1
stepExists = StepInfo[missionID].ContainsKey(requestedNextIndex)
stepMappedValue = StepInfo[missionID][requestedNextIndex]  // separate config value
```

The exact meaning of `stepMappedValue` is not yet assigned a business label. It is a configuration DWORD consumed by later client state/UI logic; further cross-references are required before treating it as a reward ID, requirement threshold, or item identifier. The request's third DWORD remains the candidate next progress index, not this mapped value.

This strengthens the earlier implementation guidance: validate the requested sequential index against server-owned progress and the StepInfo key set; use the mapped StepInfo value only according to its independently proven role.



### Existing AgentServer inventory grant path: verified shop-to-inventory refresh contract

The reward delivery integration point was narrowed by tracing the existing shop purchase path through `ItemHandle.cs`, `ShopHandle.cs`, `ShopBuyItem_ACK.cs`, and `GET_AVATAR_ITEM_ONE_ACK.cs`.

Verified behavior:

- `ShopHandle.Handle_BuyItem` calls the server-side `BuyItemCheck` operation before marking each row `BuySuccess`. The normal shop path uses stored procedure `usp_shopBuyProductItemDescNum_New` with the authenticated `UserNum`, requested ItemDescNum, sell-row ID, and shop kind. This is a server-owned DB transaction boundary; it is not a client-side SQL dependency.
- After a successful purchase, `ItemHandle.PrepareBoughtItems` resolves the actual inventory ItemDescNum using `ResolveInventoryItemDescNum`, including package/supply-item remapping. It does not blindly trust the requested display item as the inventory row.
- `ItemHandle.NotifyBoughtItems` then refreshes each granted inventory entry through `SendAvatarItemOne`. That method calls `usp_getAvatarItem` for the authenticated user and resolved inventory item, updates `Account.activeItem` via `replaceItemInfoByItemNum`, and sends `GET_AVATAR_ITEM_ONE_ACK`.
- The active functional-item positions are separately refreshed with `getActiveFuncItem`; this matters for rewards that are functional/usable items rather than ordinary avatar inventory.
- `GET_AVATAR_ITEM_ONE_ACK` serializes the authoritative item fields (character, position, kind, ItemDescNum, expiry, obtained time, count, experience, expiry flag, using flag). The ACK is an inventory refresh, not the operation that grants or persists the item.

Implementation consequence:

The reusable part for Collection Helper is the post-commit refresh contract (`ResolveInventoryItemDescNum` -> `SendAvatarItemOne` and, where applicable, active functional-item refresh). The actual grant must be performed by a trusted server-side persistence operation before this refresh. The current shop purchase stored procedure is coupled to shop pricing/payment/sell-row semantics and must not be repurposed as a free reward grant. Likewise, directly modifying `Account.activeItem` is not a durable grant.

This narrows the server work into two independently testable pieces:

1. A trusted Collection Helper reward-grant persistence adapter, using an existing server-supported reward/inventory operation if one can be proven to support arbitrary server-authorized rewards; otherwise a dedicated server-side DB operation/schema extension may be required.
2. A post-commit inventory refresh using the same authoritative read/serialization path as successful shop purchases.

No SQL body or Client-side SQL definition was assumed. The stored procedure names and parameter calls above are read from the existing AgentServer source. No AgentServer source file was modified, no build was run, and no client test was performed in this investigation pass.

### Existing free-item grant operation: verified through New Attendance

A further server-side path resolves the previous open question about whether AgentServer already has a free reward grant primitive. `AgentServer/AgentServer.Packet/AttendanceHandle.cs`, method `TryClaimNewAttendance`, uses the existing stored procedure `usp_giveItemByDescNum` directly for rewards without invoking the shop purchase flow.

Verified call contract from the AgentServer caller:

- Opens a MySQL connection and starts a transaction.
- Inserts a server-owned claim row into `usernewattendanceclaim` before granting, with a primary key over (UserNum, ClaimDate, RewardType) to prevent duplicate claims.
- Loads reward rows from `essenrewardgroupdetail` by a server-selected reward group ID; currently accepts only reward type 100 and positive item ID/count.
- Calls `usp_giveItemByDescNum` once per reward row, passing `usernum`, `itemDescNum`, `pcheck=1`, `pGiveCount`, and output parameter `ret`.
- Treats nonzero `ret` as failure, rolls back the claim and grants together, and commits only after every item grant succeeds.
- After commit, `Handle_NewAttendanceReward` sends the claim ACK and refreshes each awarded item through `ItemHandle.SendAvatarItemOne`; it also marks TR/EXP for refresh.

This proves the existing AgentServer codebase already uses a direct, non-shop, server-authorized inventory grant procedure and demonstrates a transaction pattern that combines a claim marker with item grants. It is the strongest current candidate for the Collection Helper grant adapter.

Important limits:

- The SQL body of `usp_giveItemByDescNum` is not present in the inspected AgentServer caller, so this audit does not claim its internal behavior beyond the caller's parameter contract and observed return-code handling.
- The Attendance caller only proves item reward type 100. It does not establish support for all Reward Step ACK event selectors, currencies, experience, mission-state updates, or other reward categories.
- The Attendance idempotency table is specific to daily attendance. Collection Helper needs its own per-user/per-mission progress and atomic claim key; reusing `usernewattendanceclaim` would be semantically incorrect.
- The Collection Helper StepInfo mapped DWORD has not yet been proven to be an `essenrewardgroupdetail.fdRewardGroupID`. Do not connect those fields until Client config cross-references or server config evidence establishes that mapping.

Implementation consequence: if Collection Helper reward definitions resolve to ordinary item rewards compatible with `usp_giveItemByDescNum`, the handler can call this existing grant primitive inside the same transaction as its own progress/claim persistence, then use the verified inventory refresh path after commit. If the existing progress storage cannot share that transaction, the implementation must not claim atomicity; introduce a dedicated persistence adapter/schema only where required. No new Client SQL definition is expected.

### Reward Step success record: stronger structural match to AgentServer reward rows

The native Client success-ACK consumer was compared against the AgentServer reward-row serializers. This narrows the record shape more than the earlier stride-only observation:

- Client handler 0x1406CF461 reads a leading QWORD, a DWORD record count, then count records at a 20-byte stride.
- Consumer 0x141666610 reads each 20-byte record as a QWORD at +0x00 and a DWORD at +0x08. The QWORD is split by 0x141666400 into low DWORD selector and high DWORD object key; the DWORD at +0x08 is passed as the event's numeric value. The final 8 bytes (+0x0C..+0x13) are not consumed by this callback.
- Existing AgentServer `ExchangeItemInfo` is a three-field reward row: `type`, `id`, `count`.
- Existing `MissionGiveReward_ACK` serializes those three values followed by two DWORD metadata fields, for exactly 20 bytes per row: `type, id, count, int.MaxValue, 0`.

Therefore, the R188607 success-ACK record is structurally compatible with the generic reward-row shape `selector/type, object-key/id, amount/count, metadata DWORD, metadata DWORD`. This is stronger than merely sharing a 20-byte stride, and it gives a concrete AgentServer model candidate for the first three fields.

However, the following remain unproven and must stay separate until verified:

1. The leading success-ACK QWORD is present before the record count in the new protocol; its meaning is not established by the legacy Mission ACK.
2. The final two DWORDs are ignored by the identified Client callback, but their required values and any other consumer remain unknown.
3. The selector/type values are dispatched through a generic Client state/event registry. The known selector branches include many values, but the Collection Helper-specific subset and their reward semantics have not yet been mapped.
4. Structural compatibility does not prove the new Reward Step handler should reuse the legacy `MissionGiveReward_ACK` serializer. The new handler still needs its own packet class to write the exact R188607 header and any verified metadata.

Implementation implication: model the first three per-reward values as a typed reward event row only after validating the selector against a server-owned allowlist. Keep the last two fields explicit in the new serializer rather than copying legacy constants by assumption. Item selector/type 100 is supported by the existing New Attendance grant caller for ordinary inventory items; other selectors need their own proven server-side effect or must be rejected as unsupported rather than silently mis-granted.

### Recovered executable follow-up: legacy mission reward config is a separate subsystem

The previously uploaded R188607 executable was recovered from the Library and re-inspected in this pass. Its SHA-256 matches the recorded target: `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`.

A potentially relevant resource was followed up rather than assumed to belong to Collection Helper:

- The string `script/mission/EssenMissionRewardInfo.txt` is referenced by the legacy `CMissionMsgDispatcher::loadInfoFile` path around VA `0x141722FCB` / `0x1417230E6`.
- That loader uses a separate parser at `0x14171E8E0`, whose row-processing path accepts a six-value record and inserts data into the legacy mission-dispatcher's own maps.
- This loader is distinct from the Collection Helper manager initialization path. The latter initializes its own StepInfo and Collection Helper Mission Info trees from `EssenMissionStepInfo.txt` and `EssenCollectionHelperMissionInfo.txt`, respectively.
- No callsite or shared root has yet been found connecting the Collection Helper StepInfo mapped DWORD to the legacy `EssenMissionRewardInfo.txt` structures.

This closes one tempting but unsupported implementation shortcut: `EssenMissionRewardInfo.txt` cannot currently be treated as the Collection Helper reward table, and the StepInfo mapped DWORD cannot be passed as a legacy reward key on the evidence available. Its six-value row parser and independent manager ownership are evidence of a separate legacy configuration path, not a semantic mapping.

The generic Client event registry was also rechecked around the Reward Step success consumer. The first QWORD in each 20-byte record is split into a selector and object key, then routed through a shared registry/state-update mechanism. The selector branches are generic event dispatch, not self-describing reward categories; this pass did not establish a safe allowlist for Collection Helper rewards. Do not map selector numbers to inventory, currency, TR, EXP, or mission state by numeric appearance alone.

Verification remains source/disassembly-only: no AgentServer production source was changed, no build was run, and no client test was performed.

### Failed Reward Step status selector: exact resource mapping

The failed-ACK status selector was traced through the actual 40-entry jump table in `0x1417277F0`, including the caller's special case in `0x141727200`. This resolves an important off-by-one ambiguity:

- The callback forwards the signed 16-bit ACK field to `0x141727200`.
- Selector **38 (0x26)** maps to resource key `0x507` and fallback string `FAILED_MISSION_REWARD_STEP`.
- Selector **39 (0x27)** is explicitly special-cased by `0x141727200` and skips the generic error-resource lookup. In the table its target clears the output string; it is not the Reward Step error.
- Therefore the Client-side resource evidence for the Reward Step failure is **38 / 0x26**, not 39 / 0x27.

Other resolved resource selectors in the shared Mission/Emblem error mapper:

| Selector | Client resource key / fallback string |
|---:|---|
| 0 | `FAILED_EMBLEM_UNKNOWN_ERROR` |
| 1 | `FAILED_EMBLEM_DBERROR` |
| 2 | `FAILED_MISSION_INVALID_MISSION_KIND` |
| 3 | `FAILED_EMBLEM_INVALID_MISSION_NUMBER` |
| 4 | `FAILED_EMBLEM_INVALID_CONDITION_NUMBER` |
| 5 | `FAILED_MISSION_INVALID_CONDITION_INFO` |
| 6 | `FAILED_EMBLEM_INVALID_EMBLEM_NUMBER` |
| 7 | `FAILED_EMBLEM_NOT_ENOUGH_MISSION_COMPLETE` |
| 8 | `FAILED_EMBLEM_NOT_ENOUGH_THIS_MISSION_COMPLETE` |
| 9 | `FAILED_EMBLEM_NOT_ENOUGH_EVENT_CONDITION` |
| 10 | `FAILED_EMBLEM_INVALID_MISSION_NUMBER` |
| 11 | `FAILED_EMBLEM_NOT_EXIST_CHALLENGE_MISSION` |
| 12 | `FAILED_MISSION_NOT_EXIST_CHALLENGE_MISSION` |
| 13 | `FAILED_EMBLEM_NOT_ENOUGH_MISSION_CHALLENGE_TIME` |
| 14 | `FAILED_EMBLEM_NOT_EQUAL_SERVER_VALUE` |
| 15 | `FAILED_MISSION_NOT_EXIST_USER_CONDITION_INFO` |
| 16 | `FAILED_EMBLEM_MISSION_LIST_IS_FULL` |
| 17 | `FAILED_EMBLEM_MISSION_LIST_IS_EMPTY` |
| 18 | `FAILED_EMBLEM_ALREADY_EXIST_CHALLENGE_MISSION` |
| 19 | `FAILED_EMBLEM_ALREADY_EXIST_EMBLEM` |
| 20 | `FAILED_EMBLEM_I_AM_NOT_IN_GAME_ROOM` |
| 21 | `FAILED_MISSION_I_AM_NOT_IN_QUIZ_MODE` |
| 22 | `FAILED_MISSION_NOT_ENOUGH_REQUIRED_POINT` |
| 23 | `FAILED_MISSION_CANNOT_CONDITION_UPDATE` |
| 24 | `MSG_EMBLEM_ALREADY_COMPLETION` |
| 25 | `FAILED_CANNOT_CHALLENGE_MISSION_BY_DIFFERENT_LEVEL` |
| 30 | `FAILED_MISSION_RESET_TIME` |
| 38 | `FAILED_MISSION_REWARD_STEP` |
| 39 | empty output string (special-cased) |

Selectors 26–29 and 31–37 fall through to the generic empty/default target in this switch. The table is a shared Mission/Emblem error mapper; only selector 38 is directly named for Reward Step. This identifies a Client-visible failure category but does not establish which server-side validation condition should emit it. The server should use 38 only after its exact rejection conditions are defined from the protocol/business rules, and should not assign the other legacy selectors to guessed causes.

Verification is static disassembly of the recorded R188607 executable. No AgentServer source, build, database, or live-client state was changed.

### Reward Step ACK leading QWORD: callback consumption narrowed

The success and failure callback wrappers were compared directly:

- Success wrapper `0x1415EC0D0` receives a pointer to the leading QWORD and the reward-record vector. It reads only the QWORD's high DWORD (`[qword+4]`) for the first argument of the log `onRecvMissionGiveRewardStepOK (%d)(%d)`; the second log argument is the 20-byte record count. It then refreshes the Collection Helper mission list by sending raw 615 and processes the reward vector.
- Failure wrapper `0x1415EC170` receives the leading QWORD and the 16-bit status. It logs the QWORD's high DWORD as the first argument and the status as the second, then forwards the status to the error-message handler.
- Neither wrapper reads the low DWORD of the leading QWORD in the inspected callback path.

The request builder `0x1400F8830` stages the first two request DWORDs in this order: MissionKind, then MissionID; the third is the next progress index. Since both ACK wrappers log the leading QWORD's high DWORD as the mission-associated identifier, a plausible encoding is an echoed pair with MissionKind in the low DWORD and MissionID in the high DWORD. This remains a **candidate**, not a proven field assignment: the callbacks do not consume the low DWORD, and no server response capture currently confirms its value.

Implementation constraint: keep the ACK header as an explicit 64-bit field in the new serializer. Do not silently write zero or pack the request pair until a response capture or additional Client-side comparison confirms the low/high DWORD values. The high DWORD is the only part currently proven to be read by these callbacks.

### R188607 opcode collision: Reward Step needs isolated logical IDs

The R188607 opcode table was checked against the newly recovered native Reward Step wires:

- The current table maps raw 505 to logical 1651, named `eServer_DOLIMPAN_RECEIVE_REWARD__ACK`.
- The R188607 Client names raw 1651 as `eServer_MISSION_GIVE_REWARD_STEP_REQ` (client-to-server).
- No current R188607 table entry routes raw 1651 to a distinct logical Collection Helper Reward Step request.
- No current table entries were found for raw 836 (Reward Step success ACK) or raw 1851 (Reward Step failed ACK).

This is a genuine logical-opcode collision risk: allowing inbound raw 1651 to fall through as identity would produce logical 1651, which the server already assigns to the Dolimpan ACK name. The Reward Step family must receive separate logical IDs before adding dispatcher cases. Candidate IDs 3000–3002 remain unreserved proposals, not existing implementation:

- 3000: Reward Step request (RX raw 1651)
- 3001: Reward Step success ACK (TX raw 836)
- 3002: Reward Step failed ACK (TX raw 1851)

Before using those IDs, check every enum bound, opcode validation, resolver, diagnostics, and test assumption that currently treats 2572 as the maximum. The current table's 505 -> 1651 mapping must remain intact for Dolimpan; do not rename or repurpose it. No mapping or enum change was made in this pass.

### Reward selector provenance in existing AgentServer handlers

A focused comparison across existing reward handlers establishes three selector meanings, but also exposes why meaning alone is not enough to implement a Collection Helper grant:

| Reward type | Existing AgentServer evidence | What is actually established |
|---:|---|---|
| 100 | `AttendanceHandle.TryClaimNewAttendance` loads `essenrewardgroupdetail`, accepts only type 100, and grants with `usp_giveItemByDescNum` inside its own transaction | ordinary inventory item grant is implemented and refreshed through `ItemHandle.SendAvatarItemOne` |
| 200 | `Anniversary.anniversaryAction` adds `rewardCount` to `Account.TR` for type 200 | TR selector meaning; this handler's stored procedure is `usp_anniversaryAction`, so it does not prove a generic direct TR grant operation |
| 500 | `Anniversary.anniversaryAction` adds `rewardCount` to `Account.Exp` for type 500 | EXP selector meaning; persistence and DB side effects are delegated to the Anniversary procedure |

The legacy Mission reward path reinforces the persistence boundary:

- `Mission.Handle_MissionGiveReward` calls `usp_mission_GiveRewardEx` and, only after it returns mission/reward rows, marks `TRNeedUpdateFromDB` and `EXPNeedUpdateFromDB`.
- The C# method reads reward type/id/amount from the procedure's second result set; it does not itself issue item, TR, or EXP grants.
- Therefore the existing source does not expose a generic, verified C#-side durable TR/EXP grant primitive suitable for Collection Helper. Copying the Anniversary in-memory increments would risk changing only the live session value without matching the DB balance. Reusing `usp_mission_GiveRewardEx` or `usp_anniversaryAction` would couple Collection Helper claims to unrelated mission/event business rules.

Safe implementation boundary at this point:

1. Type 100 can be supported only after Collection Helper has a server-owned, idempotent claim transaction that owns progress and invokes the proven item-grant primitive.
2. Types 200 and 500 have identified meanings, but remain **blocked for Collection Helper granting** until a durable, generic balance-update path or an explicit supported procedure contract is found.
3. Any other type remains unsupported until its meaning and durable grant path are both demonstrated.

### Reward record metadata: compare existing serializers, do not cargo-cult

The existing legacy `MissionGiveReward_ACK` writes each reward as five DWORDs: `type, id, count, int.MaxValue, 0` (20 bytes). The R188607 Client also advances by 20 bytes but its Collection Helper callback reads only the first QWORD and the DWORD at offset +8. The final two DWORDs are not consumed in that callback.

This makes the legacy five-DWORD record a useful structural reference for a future separate Reward Step serializer, but not proof that the metadata values must be copied. Other systems demonstrate different record shapes: the Anniversary integrated reward ACK writes six DWORDs per reward (24 bytes), and Quest reward ACK has its own six-field layout. Keep the Reward Step serializer isolated and use the legacy 20-byte metadata values only if a complete packet capture or additional Client consumer confirms them.

### Correction after tracing the live AgentServer fallback: Collection Helper list is already routed to an empty ACK stub

The earlier gap summary overstated the absence of Collection Helper list dispatch and ACK serialization. A direct read of the current branch's `ClientConnection.cs` and `PackedAckMap.cs` shows the existing behavior:

1. R188607 RX table already contains raw 615 -> logical 1747 for `COLLECTION_HELPER_MISSION_GET_USER_MISSION_REQ`.
2. `ClientConnection` resolves RX before its main switch. The unhandled logical 1747 reaches the `default` arm, which calls `PackedAckMap.TrySendEmptyAck`.
3. `PackedAckMap.ReqOpcodeToAckOpcode` already pairs logical 1747 with logical 1976, and `AckOpcodeIntCount` sets the ACK body to one DWORD.
4. `PackedEmptyAck` writes the ACK opcode followed by one zero DWORD. R188607 TX table maps logical 1976 back to raw 312.

For the native list ACK, the Client reads a DWORD record count followed by count key/value pairs. The current one-DWORD stub therefore returns a valid empty list (count=0), rather than failing to dispatch or omitting the ACK entirely.

**Corrected gap:** Collection Helper list wire routing, ACK opcode translation, and the empty-list response already exist. What is missing is a real data provider that loads the per-MissionID progress map and serializes its records. The existing stub must be replaced by a dedicated handler/serializer, not duplicated with a second dispatcher case. The prior statements that the list request had no dispatcher path or no ACK writer should be read as superseded by this correction.

### Logical opcode namespace ceiling: candidate IDs require registry maintenance

The outer protocol namespace registry currently declares `Opcodes` as 757 members with declared interval 1..2572 (`ProtocolNamespaceRegistry.cs`). This is an admission-time evidence contract, not a ushort encoding limit. Candidate logical IDs 3000–3002 are representable by the int-backed enum and are below the proven signed `WriteOP` limit 32767, but they sit **outside the registry's current declared interval**.

If the candidate IDs are eventually adopted, update the outer namespace registry's declared maximum and member count, and the corresponding evidence reference, alongside the enum additions. Do not loosen the validator or alter the declared range in advance of actually adding the named enum members. Client raw wires 1651, 836, and 1851 are below the Agent socket RX ceiling 8192 and TX signed-write ceiling 32767; the logical IDs still need real declarations and mapping evidence.

### Candidate Reward Step IDs: collision scan against the full R188607 table

A programmatic scan of all `new Entry(name, raw, logical)` rows in the current `R188607OpcodeTable.cs` found no existing row using any of these candidate raw keys or logical values:

| Direction | Client raw | Proposed server logical | Existing raw-key collision | Existing logical collision |
|---|---:|---:|---|---|
| RX request | 1651 | 3000 | none | none |
| TX success ACK | 836 | 3001 | none | none |
| TX failed ACK | 1851 | 3002 | none | none |

This is only a table-local collision check, not approval to add the mappings. It does not replace the required enum declarations, outer namespace registry update (760 members / max 3002 if all three are added), manifest evidence, tests, or body-level ACK verification. The existing unrelated row raw 505 -> logical 1651 remains untouched.

### Cross-check: Reward Step's 20-byte records use the shared Client reward-event consumer

The 20-byte vector consumer is not unique to the Collection Helper callback. Multiple unrelated Client callbacks call the same `0x141666610` loop, which advances exactly 20 bytes per entry and forwards:

- DWORD 0 of the record (low half of QWORD) as the selector,
- DWORD 1 (high half of QWORD) as the object key,
- DWORD 2 as the amount/value.

The shared `0x141666400` consumer explicitly accepts selectors including 100 (`0x64`), 200 (`0xC8`), and 500 (`0x1F4`). The existing AgentServer `ExchangeItemInfo` convention is `type, id, count`, and existing handlers independently identify type 100 as inventory item, 200 as TR, and 500 as EXP. This cross-layer agreement strengthens the interpretation of the first three DWORDs of each Reward Step record as reward type, reward object/id, and amount.

Important limit: the Client selector switch proves those values are recognized by its shared reward/event update machinery; it does not prove that every selector is a grantable Collection Helper reward in every configuration. Nor does it create a durable server grant implementation. Type 100 remains the only type with a proven generic free-item grant primitive in the current AgentServer source; 200 and 500 remain blocked pending a durable balance update contract. The final two DWORDs in each 20-byte record are still ignored by this shared loop.

### Success ordering requirement: durable claim must precede ACK-triggered list refresh

The success callback `0x1415EC0D0` clears the in-flight flag and immediately invokes the Client's raw 615 Collection Helper list request builder before it finishes processing the returned 20-byte reward vector. That means the success ACK itself triggers a fresh read of the user's progress map.

Server-side consequence: a Reward Step implementation must commit the reward grant and the new per-MissionID progress value before sending raw 836 success ACK. If it sends success first and commits afterward, the Client's immediate raw 615 refresh can race the commit and replace its local progress map with the previous value. The ACK must therefore be the post-commit notification, not a pre-commit acceptance.

This ordering is also why a progress update and a type-100 inventory grant must share one transaction or an equivalent idempotent claim boundary: a crash between grant and progress commit could otherwise allow the next request to grant twice. A separate server-owned claim/progress key is required; Attendance's claim table is unrelated and must not be reused.


### Legacy Collection Mission source audit: do not reuse it for Collection Helper

A focused read of the current AgentServer source confirms that the older Collection Mission implementation is a separate subsystem, despite the similar naming:

- `Mission.Handle_CollectionMissionInfo` handles logical `eServer_COLLECTION_MISSION_GET_USER_MISSION_REQ` (the legacy request), reads one Int32 selector, and sends `CollectionMissionInfo_ACK`.
- `CollectionMissionInfo_ACK` writes the legacy ACK opcode, the selector, a count, then three DWORDs per entry: `type, missionNum, 0`.
- `MissionHolder.Mission_LoadCollectionMissionInfo` loads `EssenCollectionMissionInfo` into `CollectionMissionInfo[type] = mission IDs`. This is a static type-to-mission catalogue, not a per-user progress map.
- `MissionHolder.optional_collectionMission_Load` iterates those legacy collection types and calls `collectionMission_GetUserMission`, which invokes the existing `usp_collectionMission_GetUserMission` with `missionKind=11` and the collection type. The returned rows are placed in the legacy `User.Mission.MissionInfo` dictionary.
- That legacy path does not populate the new Client-side Collection Helper manager map identified in the R188607 executable. The new list ACK parser expects only `uint32 count` followed by `count * (uint32 key, uint32 value)`; the legacy ACK has a selector prefix and three-DWORD records. Reusing its serializer would be wire-incompatible.

This distinction is now explicit:

| System | Server-side source/model | Wire shape | Meaning |
|---|---|---|---|
| Legacy Collection Mission | `EssenCollectionMissionInfo`, `CollectionMissionInfo`, legacy user mission proc | selector + count + 3 DWORDs/entry | legacy collection-type catalogue / mission list |
| R188607 Collection Helper | no dedicated progress provider yet; generic empty-ACK fallback exists | count + 2 DWORDs/entry | Client replaces a per-MissionID -> progress-value map |

Implementation consequence: keep the existing legacy handler, holder, SQL call, and ACK untouched. The R188607 Collection Helper handler must query/populate its own per-user progress source and use a dedicated two-DWORD pair serializer. Do not redirect raw 615 to `Handle_CollectionMissionInfo`, do not call `usp_collectionMission_GetUserMission` as if it were the new feature's progress API, and do not reinterpret the legacy three-DWORD records.

The audit also notes a pre-existing behavior in `collectionMission_GetUserMission`: it returns `false` even after successfully reading rows. This appears to be a legacy return-value defect, but it is not part of the R188607 Collection Helper implementation and is not changed here.

Verification: branch source inspection only. No production code, DB schema, build, or runtime/client state was changed.


### Login lifecycle cross-check: only the legacy collection mission preload is wired

The current branch's `ClientConnection` login-completion path calls `MissionHolder.optional_collectionMission_Load(CurrentAccount)` during `I_AM_COMPLETE_FULL_CONNECTION`. That call iterates the legacy `MissionHolder.CollectionMissionInfo` types and invokes the legacy `usp_collectionMission_GetUserMission` path described above.

The current `Account` model contains the legacy `Mission` / `DailyMission` state and a shared `missionLock`, but no dedicated Collection Helper per-mission progress dictionary or in-flight claim state. The current login-completion path also does not populate a separate Helper map.

This confirms the architecture gap is not merely a missing packet switch case:

1. The existing login preload belongs to the legacy Collection Mission model.
2. The R188607 Helper client independently requests its list using the empty-body raw 615 request.
3. The server currently answers that request through the generic empty-ACK fallback.
4. There is no dedicated Helper state field or source load in the current Account/login lifecycle.

Implementation direction: prefer a dedicated Helper service/repository that reads authoritative persisted progress when raw 615 arrives, rather than attaching Helper progress to `User.Mission.MissionInfo` or expanding the legacy collection preload. If a short-lived in-memory cache is later added, it must be hydrated from that authoritative source and protected against concurrent Reward Step requests; it must not become the only persistence layer.

No production code, database schema, build, or runtime/client state was changed.


### StepInfo mapped-value call-site recheck (Client binary)

A second pass disassembled the three relevant Collection Helper call-site families around `0x1400F3DDD`, `0x1400F73FB`, and `0x1400F76FF`, plus the shared lookup routines `0x1400F2FF0` and `0x1400F30F0`.

Confirmed behavior:

- `0x1400F2FF0` computes the candidate next progress index from the per-MissionID progress tree (stored value + 1, default 1), then checks whether the MissionID's StepInfo inner tree contains that candidate.
- `0x1400F30F0` returns the inner StepInfo node's DWORD value on an exact hit; when the candidate is absent it walks backward through earlier candidate indices and returns the first mapped DWORD it finds, or zero if none exists.
- The inspected call sites preserve the boolean result from `0x1400F2FF0` separately from the DWORD returned by `0x1400F30F0`. They then continue through mission/category descriptor arrays and other lookup trees. This is consistent with the mapped DWORD being a secondary Client-side lookup key/value, not itself the progress index.
- The Reward Step request builder at `0x1400F8830` independently assembles its three request DWORDs from the selected mission descriptor and per-user progress lookup: MissionKind, MissionID, and next progress index. The StepInfo mapped DWORD is not serialized as one of those three request fields in the inspected builder.

What remains unproven: the semantic name of the StepInfo mapped DWORD and the exact downstream object it selects in every UI/mission flow. The disassembly does not establish that it is a reward ID, item descriptor, reward group, threshold, or SQL key. Therefore server implementation must not use this value as a reward selector until a separate Client data flow or actual configuration row proves that relationship.

This narrows the implementation boundary: request validation should use MissionID, MissionKind, and the next progress index; reward resolution still requires a separately evidenced authoritative mapping. The StepInfo value can be retained in an internal model for future use, but must not be reinterpreted as a grant instruction.

Verification: static disassembly of the recovered R188607 Client executable. No production code, DB schema, build, or runtime/client state was changed.

### Collection Helper resource inventory and descriptor boundary recheck (2026-12-15)

A raw-ASCII scan of the recovered R188607 executable's embedded resource paths and a disassembly recheck of the descriptor lookup narrowed the configuration boundary:

- The Collection Helper manager's embedded resource paths are:
  - `script/mission/LevelMission/EssenCollectionHelperMissionInfo.txt` (CategoryInfo loader).
  - `script/mission/LevelMission/EssenMissionStepInfo.txt` (StepInfo loader).
- The manager log strings identify the two corresponding loader routines as `_LoadCategoryInfo` and `_LoadStepInfo`.
- No third Collection Helper reward-config path was found in the executable's embedded ASCII resource-path inventory. This is a bounded negative result for the recovered binary, not proof that no external/server-side reward source exists.
- `EssenMissionRewardInfo.txt` is referenced by a separate legacy Mission dispatcher loader/parser path. No callsite or shared manager root was found connecting that legacy reward file to the Collection Helper manager's CategoryInfo/StepInfo structures. It remains unsafe to reuse as the Helper reward table.
- The reward-step builder's mission descriptor lookup helper at `0x141726D80` searches a separate mission-descriptor tree by MissionID and returns the descriptor payload. The Reward Step caller reads descriptor DWORD `+0x0C` as request DWORD 1. A neighboring descriptor validation path at `0x141726E30` reads descriptor DWORDs `+0x0C` and `+0x08` together and passes them into a separate helper; this confirms those are descriptor data fields, but still does not give either field a safe business label.
- The Collection Helper CategoryInfo/StepInfo loaders and this mission-descriptor lookup are separate data structures in the inspected call paths. Do not assume that a value in one tree is interchangeable with a key/value in another.

Implementation consequence: the client binary gives enough evidence to validate the Reward Step request's mission ID, descriptor field, and progress index against loaded server configuration, but it still does not disclose the reward grant mapping. A real server implementation must therefore have an independently evidenced reward source before it can safely grant anything. Do not substitute the legacy `EssenMissionRewardInfo.txt`, the StepInfo mapped DWORD, or an inferred SQL procedure.

Verification: static string inventory and disassembly of the recovered executable (SHA-256 recorded above). No production source, database schema, build, or live-client state was changed.

### Server persistence and balance-refresh boundary recheck (2026-12-15)

A focused read of the current AgentServer branch confirms which parts can be built without pretending that unavailable Client SQL definitions are known:

**Account state**
- `Account` has the legacy `Mission` / `DailyMission` objects and a shared `missionLock`, but no Collection Helper progress dictionary, no Helper claim/in-flight state, and no Helper reward ledger.
- `MissionHolder` loads the legacy `EssenCollectionMissionInfo` catalogue from the database into static `CollectionMissionInfo[type] = mission IDs`. It is not a per-user Helper catalogue or progress source.
- `MissionHolder.optional_collectionMission_Load` still calls the legacy `usp_collectionMission_GetUserMission`; the returned rows populate only `Account.Mission.MissionInfo`. This cannot be repurposed as the R188607 Helper map without changing legacy semantics and packet compatibility.

**Existing item path**
- `ItemHolder.LoadItemInfo` loads item descriptor metadata through `usp_getItemDescNum` into server-owned item descriptor structures and lookup maps.
- `AttendanceHandle.TryClaimNewAttendance` is the concrete existing example of a server-owned claim transaction: it loads a reward group, validates that every row is type 100 with positive item descriptor/count, inserts a unique claim row, invokes `usp_giveItemByDescNum` inside the same transaction, rolls back on any nonzero return, and commits only after all item grants succeed.
- This proves a reusable *pattern* and an existing type-100 item-grant primitive, but not the internal procedure contract beyond the call signature used by Attendance. It also does not supply the missing Collection Helper reward mapping or Helper progress persistence.

**TR / EXP boundary**
- `ShopHandle.RefreshGameMoney` calls `usp_getCurrentGameMoney` and copies the returned `gamemoney` into `Account.TR`. That routine is a read/refresh operation; it does not grant or persist TR.
- The existing Mission reward path delegates durable reward effects to `usp_mission_GiveRewardEx` and then marks TR/EXP for refresh. The Anniversary path likewise delegates its effects to its own event procedure. No generic, independently verified TR/EXP grant API was identified in the inspected AgentServer source.
- Therefore the type-200/TR and type-500/EXP reward selectors remain blocked for Collection Helper. Updating only `Account.TR` / `Account.Exp` would not establish durable persistence; calling an unrelated mission/event procedure would invent business semantics.

**Implementation boundary**
1. A dedicated Helper progress store can be designed as server-owned persistence (with a unique per-user/MissionID key and atomic claim boundary), without claiming to know the Client's SQL schema. It must not reuse the Legacy Mission tables or Attendance claim table.
2. The Helper reward catalogue still needs a real source: a recovered Client config file/data row, a documented server-owned config, or another authoritative mapping. The current binary alone does not contain the external text rows.
3. Once a reward mapping exists, type 100 can use the evidenced item-grant path only if the Helper progress/claim record and item grant are committed atomically on the same transactional connection. If the existing stored procedure cannot participate in that transaction under the deployed DB engine, a separate idempotency design is required before enabling it.
4. Types 200 and 500 remain disabled until a durable generic balance-grant contract is demonstrated. Unknown types must fail closed.

This narrows what can be implemented safely: Account/handler separation and a dedicated progress persistence design are feasible; reward resolution and non-item balance grants are not yet evidenced. No production code, DB schema, build, or live-client state was changed.

### Follow-up: implementation-readiness gate and server-owned progress design (2026-12-15)

A final source-level pass checked the actual Account model, AttendanceHandle.TryClaimNewAttendance, ItemHolder.LoadItemInfo, and the existing Agent dispatch architecture on the target branch.

#### What is ready to implement independently

1. **List response contract:** raw 615 is an empty-body request. The current default dispatch already maps it to a valid empty raw-312 ACK (one zero DWORD = count 0). The production gap is replacing that fallback with a real progress-map provider and serializer; do not add a duplicate receive case.
2. **Progress value contract:** raw 312 carries uint32 count followed by count pairs { uint32 MissionID; uint32 storedProgress; }. The Client replaces its entire local map from this response. Missing MissionID defaults to stored progress zero for request construction because its helper returns storedProgress + 1, defaulting to 1.
3. **Request validation contract:** raw 1651 carries exactly { MissionKind, MissionID, NextProgressIndex }, all DWORDs. The expected next index is serverStoredProgress + 1; StepInfo supplies a separate configured key set used to determine whether that candidate exists. Its mapped DWORD is not the request's third field and is not a proven reward identifier.
4. **Account isolation:** Account currently owns only Legacy Mission/DailyMission state and the legacy missionLock. A future Helper implementation should have its own per-account synchronization/state boundary; it must not insert Helper rows into Account.Mission.MissionInfo. Cross-session duplicate protection must still be enforced by a database uniqueness/transaction boundary, not only an in-memory lock.
5. **Item refresh integration:** after a durable item grant commits, the existing ItemHandle.SendAvatarItemOne path can refresh the authoritative inventory record. ItemHolder supplies server-loaded item descriptor metadata; neither the Client request nor the ACK may choose an unchecked inventory grant.

#### Server-owned persistence shape (design only; no DDL committed)

The minimum progress store is conceptually keyed by (UserNum, MissionID) and contains the last committed Progress DWORD. A unique key on (UserNum, MissionID) is necessary so concurrent connections cannot create duplicate rows. A Reward Step claim must atomically validate the current stored progress, apply the authorized grant, and advance that same row. The raw-615 list handler reads only committed rows and emits the complete map.

This is a server-owned schema proposal, not a claim about the Client's SQL schema and not an instruction to invent a Client stored procedure. It remains design-only until the grant source and transaction participation are established. In particular, Attendance proves that usp_giveItemByDescNum is called with the caller's transaction object, but without its SQL body we cannot rule out internal transaction control or prove that its effects roll back with a new progress row. That must be checked against the deployed DB behavior before advertising atomicity.

#### Remaining hard blockers before Reward Step production code

- **Reward source:** the recovered executable embeds CategoryInfo and StepInfo resource paths but not their external row contents. No third Collection Helper reward file was found in the binary's embedded ASCII resource-path inventory. The legacy EssenMissionRewardInfo.txt is a different subsystem.
- **Success ACK header:** the 64-bit header is read by the Client callbacks only through its high DWORD for logging. A plausible MissionKind/MissionID packing exists, but the low/high assignment is not proven. Do not serialize a guessed header.
- **20-byte record metadata:** the shared Client consumer uses the first three DWORDs as selector/object-key/value, while ignoring the trailing 8 bytes in that callback. The required values/meaning of those two trailing DWORDs remain unproven. Do not copy int.MaxValue, 0 from the legacy Mission ACK without further evidence.
- **Reward allowlist and durable effects:** selector 100 has a proven ordinary-item grant caller. Selectors 200/TR and 500/EXP have known Client/server meanings but no generic durable AgentServer grant contract. Other selectors remain unmapped. Type 100 also cannot be enabled until the progress and grant transaction boundary is proven.

#### Decision

Proceed with protocol-independent groundwork only after the server-owned progress schema is reviewed as a new server migration. Do not add a Reward Step handler that can mutate balances/items until a trusted reward catalogue, ACK header encoding, record metadata, and rollback/idempotency behavior are evidenced. The existing list empty-ACK fallback remains safe and should be preserved until the real provider is ready.

No production source, opcode enum/table, dispatcher, SQL migration, or packet serializer was changed in this pass. No build or live-client test was run.


### Major config discovery: StepInfo third column is achieved-point threshold (2026-12-15)

The external Client data files were located in the user's private research repository `Vaelith7K/TalesRunner-R188607-Server-Research` (main). This resolves the earlier unknown meaning of the StepInfo mapped DWORD.

Verified file schemas:
- `script/mission/levelmission/essencollectionhelpermissioninfo.txt`: `fdCategory,fdMissionNum`. Category 1 contains MissionIDs 23692–23749; Category 2 contains 23750–23762; Categories 3/4 continue from 23763 onward.
- `script/mission/levelmission/essenmissionstepinfo.txt`: `fdMissionNum,fdMissionStep,fdAchievedPoint`. The third column is explicitly the achieved-point threshold. Examples: Mission 23693 thresholds are 100, 200, 500, 1000, 2000, 3500, 5000, 7000, 10000, 15000; Mission 23750 thresholds are 1, 3, 5; Mission 23763 thresholds are 57, 64, 71, 78, 85.

The nested config is therefore MissionID -> StepIndex -> AchievedPoint. The DWORD returned by the Client StepInfo lookup is the threshold for that step, not a reward ID, reward group, item descriptor, or grant instruction. This explains why Client callers keep the step-exists boolean separate from the mapped value.

**Protocol correction/clarification:** Reward Step request still contains MissionKind, MissionID, and NextProgressIndex. The threshold is server configuration associated with that step; it is not the third request DWORD. The server can now validate mission membership in CategoryInfo and step existence in StepInfo, and use AchievedPoint as a threshold in mission logic only where the actual condition/progress source supports it. It must not be used as a reward selector.

### Collection Renewal is a separate system

The same research repository contains `script/collectionrenewal/essenmap_collectionrenewal_objectinfo.txt`, `essenmap_collectionrenewal_settinginfo.txt`, and `essenitem_collectionrenewal_*.txt`. Their fields describe map/object collection records, collection type, points, time windows, duplication rules, item ranks, and rank rewards. These files are not loaded by `CTRCollectionHelperMissionManager` and must not be mixed into Collection Helper Reward Step.

For example, ObjectInfo defines object ID/type/name/model/sound; SettingInfo maps collection/map/object/type/point/time fields; RankReward maps collection rank to reward item number. This is a distinct map exploration/collection feature, not the mission Helper reward catalogue.

### Reward source remains a separate unresolved question

The two dedicated Helper files expose category, mission number, step index, and achieved-point threshold; they do not contain reward type, reward object, or reward amount columns. Legacy `essenmissionrewardinfo.txt` and `essenmissionglobalrewardinfo.txt` also exist in the research repository, but their presence does not establish a Collection Helper reward mapping. Keep them separate unless a Client call/data-flow link proves otherwise.

Relevant research-repository blob SHAs: CategoryInfo `5f115adf89abef74c815b5898b1a74f920f99857`; StepInfo `fabc22506918cc9015439e2a7cd5a8342c28642d`; Collection Renewal ObjectInfo `632bc786d1025dde9ddad12f09ce084216806d1e`; SettingInfo `d738c352ff9d608e8c78319366bf7e80ff3cfb53`; RankReward `88bccb281ddcbbf224099e1ccdd440b76cbf7f92`.

No production server source, opcode mapping, SQL migration, or handler was changed. No build or live-client test was run.


### 2026-12-15 correction — MissionRewardInfo shares the Helper mission-manager context

The earlier paragraph in this audit that described `EssenMissionRewardInfo.txt` as a separate manager/context with no shared root is superseded by `reports/R188607/R188607_MissionRewardInfo_SharedContext_Candidate_Addendum.md`.

New static evidence:
- The common loader `0x141722EB0` loads ConditionGroup, GroupList, MissionRewardInfo and MissionInfo through the same singleton's `+0x08` context pointer.
- MissionRewardInfo parser `0x14171F790` inserts into shared context `+0x40`; MissionInfo parser `0x141720480` inserts descriptors at `+0x50`.
- CategoryInfo loader `0x1400F5160` resolves its MissionNum field against that same MissionInfo descriptor tree.
- All 103 Helper MissionIDs in CategoryInfo also occur in MissionInfo and MissionRewardInfo; 640 matching reward rows exist for those IDs.

This changes the classification to **strong candidate reward catalogue**. It does not yet prove the Reward Step builder consumes the `+0x40` table: the inspected builder `0x1400F8830` does not directly call the accessor `0x141727570`. Do not implement grants until that call/consumer path and the ACK row transformation are proven.
