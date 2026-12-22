# R188607 Type155 — Server Mission / Emblem Persistence Crosswalk

> **Superseding correction:** The Client State Map interpretation in the earlier sections is obsolete. `0x141602530` is the `GET_AVATAR_ITEMS_ACK` Avatar Item cache updater, while Type155 itself is the Emblem metadata count evaluator described in Sections 10–11. Server source findings in Sections 1–7 remain valid unless explicitly superseded.

- Date: 2026-12-18
- Branch: `work/r187237-room-inner-opcode-compat`
- Scope: read-only source audit of the current AgentServer mission and Emblem paths against the Client-side Type-3 / condition-state evidence.
- Verification: GitHub source inspection only. No C# / SQL / opcode / config edits, no build, DB runtime, packet capture, or live Client test.

## Source files inspected

| File | Blob SHA | Relevant source |
|---|---|---|
| `AgentServer/AgentServer.Packet/Mission.cs` | `2c00b4952e74e4e192347c8e242284b87ae79ac3` | `Handle_UpdateMission`, `Handle_CompleteMission`, `Handle_AcquireEmblem`, `emblem_AcquireEmblem`, `mission_ConditionDBCheck` |
| `AgentServer/AgentServer.Holders/MissionHolder.cs` | `3c37e93ddfa1c2ca76d1bab5ddc68a55bbbae9d2` | `ConditionDBCheck`, `UpdateByCondition`, mission condition metadata loading |
| `AgentServer/AgentServer.Packet.Send/AcquireEmblem_ACK.cs` | `5b888ca985c66b22206b0bbeaccf6dc31c0f7949` | Emblem acquisition ACK framing |

## 1. Mission progress request path

`Mission.Handle_UpdateMission` reads:
1. `kind` (LE Int32)
2. `missionNum` (LE Int32)
3. `count` (LE Int32)
4. `count` pairs of `conditionNum` / `value` (two LE Int32 values per entry)

It rejects non-positive counts and counts exceeding the remaining packet bytes. It then resolves the mission's condition group through `MissionHolder.ConditionGroupInfo`, validates every supplied condition number against the loaded definitions, rejects duplicate condition numbers, and passes the accepted dictionary to `MissionHolder.UpdateByCondition`. Per-condition ACKs are sent only when the corresponding persisted result is returned.

This is a concrete Client-reported mission-progress path with server-side definition validation and persistence delegation. The Client Type155 evaluator is now identified separately: it computes an Emblem metadata predicate-match count; this ACK/request pair carries mission kind, mission number, condition number and achievedPoint.

## 2. Existing server special handling is for Condition Type 154, not proven Type 155

In `MissionHolder.UpdateByCondition`, the `kind == 15` branch checks whether any supplied condition definition has `definition.type == 154`. If so, it obtains the authoritative Individual Game Record distance through `TryGetIndividualRecordDistance`, fails closed when that read fails, and uses `distance / 100` as the achieved value. The persisted value is kept monotonic for accumulative definitions.

The inspected `ConditionDBCheck` separately enumerates a fixed set of condition types (12, 22, 26, 28, 37, 51, 75, 78, 94, 113); neither 154 nor 155 appears in that list.

Bounded conclusion: the current inspected mission persistence code contains a specific Type-154 / kind-15 rule. It does not contain a corresponding explicit Type-155 rule in these methods. This is not proof that no Type155 handling exists elsewhere in the repository, database, or other service; do not infer absence beyond the inspected paths.

## 3. Emblem acquisition is a separate stored-procedure path

`Mission.Handle_AcquireEmblem` reads one LE Int32 `emblemNum`, calls `emblem_AcquireEmblem`, and sends `AcquireEmblem_ACK(emblemNum)` only when the procedure reports `ret == 0`.

`emblem_AcquireEmblem` invokes `usp_emblem_AcquireEmblem` with:
- `userNum = User.UserNum`
- `emblemNum = emblemNum`
- `rankResult = true`

The inspected C# method does not calculate the Type155 Emblem metadata predicate-match count. The stored-procedure definition is not present in the tracked `database/migrations` directory (which currently contains only the two MyRoom migrations); therefore the procedure's internal tables, side effects and transaction semantics remain unknown from this repository inspection.

The ACK serializer writes the Emblem acquire ACK opcode and the Emblem number. This is an acquisition confirmation, not evidence of the Type155 progress payload.

## 4. Mission condition metadata source

`MissionHolder.Mission_LoadConditionInfo` reads `EssenMissionConditionGroup` columns:
- `fdGroupNum`
- `fdConditionNum`
- `fdType`
- `fdOperatorType`
- `fdGoalPoint`
- `fdAccumulative`

The loaded `fdType` becomes `MissionConditionData.type`; condition definitions are indexed both by group and condition number. `Mission_LoadConditionGroupInfo` maps `EssenMissionConditionGroupList.fdMissionNum` to `fdGroupNum`.

This is a Server-side mission-definition schema. The Client Type-3 descriptor evaluator separately reads a WORD at descriptor +0 as its State Map condition-type selector and a DWORD at descriptor +0x1C as the record key. A mapping from the DB `fdType` to that Client descriptor WORD has not been demonstrated. Do not assume the two fields are interchangeable because both are called “type”.

## 5. Crosswalk and next proof obligations

| Domain | Confirmed | Still unknown |
|---|---|---|
| Client Emblem evaluator | Emblem manager resolves a Type-3 descriptor and reaches recursive condition evaluation / per-type State Map | Which Emblem rows/actions supply condition type 155 and the exact condition keys |
| Client Avatar Item cache | `GET_AVATAR_ITEMS_ACK` populates per-character 0x24-byte `NetItemInfo` records; ItemDescNum +0x06; `m_count` +0x1A. Type155 uses this cache as an inventory input to its Type-3 predicate. | Exact fallback tree semantics and Server-side Emblem metadata mirror |
| Server mission progress | `Handle_UpdateMission` validates condition IDs and delegates persistence; kind 15 has explicit Type-154 Individual Record handling | Whether Type155 should arrive through this request, another packet, or a non-mission service |
| Server Emblem acquisition | `Handle_AcquireEmblem` calls `usp_emblem_AcquireEmblem` and conditionally ACKs | Procedure definition, DB ownership, relation to Emblem mission evaluation and Type155 State Map |
| DB definitions | Mission definition tables and columns are read in C# | Actual stored-procedure definitions and authoritative source for the Client's 0x24-byte records |

### Next work

1. Resume the Client binary analysis at the actual dispatcher for function-pointer-table entry 20 / target `0x141602530`; prove the table owner and the provider of R8.
2. Determine whether the source-record vector is populated from network data, a Client-side resource, or a server response; map each source field to its byte offset.
3. Crosswalk condition-type WORD +0 and key DWORD +6 to the Server mission definition / request path only after that producer is identified.
4. Inspect the actual database definition of `usp_emblem_AcquireEmblem` and relevant mission progress procedures when the authoritative SQL source is available.
5. Do not implement Type155 C#, SQL, or opcode behavior until the Client writer dispatch and Server authoritative source are proven.

## Explicit non-conclusions

- Emblem ID 155 is not the same namespace as Helper condition Type 155.
- The existence of `usp_emblem_AcquireEmblem` does not prove that it populates Client condition-state records.
- The kind-15 Type-154 special case does not prove that Type155 uses the same request or persistence path.
- No Type155 production implementation is justified by this source audit alone.


## 6. Emblem lobby request dispatch currently terminates in static placeholder ACKs

The R188607 server dispatch switch in `AgentServer/AgentServer.Network.Connection/ClientConnection.cs` (blob SHA `385c1f7e1fe028c47331530b4db5550fad0b5a1f`) routes:
- `eServer_EMBLEM_ACQUIRE_REQ` to `Mission.Handle_AcquireEmblem`.
- `eServer_EMBLEM_EVENT_LIST_REQ` to `UnknownHandle.Handle_FF6602`.
- `eServer_EMBLEM_USER_INFO_LIST_REQ` to `UnknownHandle.Handle_FF6802`.

The latter two handlers currently send fixed serializers:
- `UnknownPacket12` writes `eServer_EMBLEM_EVENT_LIST_ACK` followed by a single Int32 zero; it ignores the `last` argument.
- `UnknownPacket13` writes `eServer_EMBLEM_USER_INFO_LIST_ACK` followed by the fixed 20-byte hex payload `010000002900000001000000E03700000100009F`; it also ignores `last`.

This is a concrete server-side limitation in the Emblem lobby data path: the Event List and User Info List requests are not currently backed by per-account Emblem data in these handlers. It is a strong next area to inspect against the Client's Emblem manager loader and consumer paths, but the fixed ACK byte layout and its semantic fields are not decoded here. Do not repurpose these payloads as the Type155 0x24-byte State Map records without Client ACK-consumer evidence.

Source blobs:
- `ClientConnection.cs`: `385c1f7e1fe028c47331530b4db5550fad0b5a1f`
- `UnknownHandle.cs`: `98d06cb954faba4699dbb99dbaa8aab2b102a0f6`
- `UnknownPacket12.cs`: `b7b3666b61e0c93dc02080d9cc2579b8e35a6e7c`
- `UnknownPacket13.cs`: `555a20b0d0ffad800fc1d616d49ccf1064df5c40`

### Revised next proof

1. Decode the Client consumers of `EMBLEM_EVENT_LIST_ACK` and `EMBLEM_USER_INFO_LIST_ACK`; determine whether either response initializes Emblem mission manager indexes or user-owned Emblem state. Do not assume either ACK feeds the Type155 EmblemInfo predicate count.
2. Separately continue tracing the active Client dispatch for `0x141602530` and its R8 record-vector provider.
3. Inspect `usp_emblem_AcquireEmblem` and the relevant DB progress definitions when their authoritative SQL source is available.


## 7. Separate Server Collection Mission path — not proven Emblem / Type155 state

A further source pass traced the existing `COLLECTION_MISSION_GET_USER_MISSION_REQ` path to prevent conflating the Server's legacy Collection Mission feature with the Client's Emblem Type-3 evaluator or the `CCollectiveAttrBuilder` resource structures.

### Request and ACK

- `ClientConnection` routes `eServer_COLLECTION_MISSION_GET_USER_MISSION_REQ` to `Mission.Handle_CollectionMissionInfo`.
- The handler reads one LE Int32 `collectionType`, then sends `CollectionMissionInfo_ACK(collectionType)`.
- The ACK writes: opcode, `collectionType`, entry count, then for each configured mission writes three Int32 values: `collectionType`, `missionNum`, and literal zero.
- Unknown collection types receive the same ACK class with count zero.

### Server definition and user-state source

- `MissionHolder.Mission_LoadCollectionMissionInfo` loads `fdCollectionNum`, `fdMissionNum`, and `fdType` from `EssenCollectionMissionInfo`; it groups mission numbers by `fdType`.
- `MissionHolder.optional_collectionMission_Load(Account)` iterates those configured types and calls `usp_collectionMission_GetUserMission` with `userNum`, fixed `missionKind=11`, and `collectionType`.
- Returned rows are added to `User.Mission.MissionInfo` using `missionNum`, `missionKind`, and `challengeState`; the method sets a fixed `challengeExpireTime` value. The inspected method returns false even after a successful read, so its boolean result is not a reliable success indicator.
- The ACK serializer shown above enumerates the static configured `MissionHolder.CollectionMissionInfo` definitions; it does not serialize the loaded per-user mission rows in the inspected constructor.

### Boundary

This is a distinct legacy Collection Mission request and configuration path. The inspected source does not link it to `EMBLEM_USER_INFO_LIST_ACK`, `usp_emblem_AcquireEmblem`, Client Condition Type 155, or the 0x24-byte Client State Map records. It must not be used as a substitute Emblem state source without a Client-side consumer and data-key proof.

Source blobs:
- `Mission.cs`: `2c00b4952e74e4e192347c8e242284b87ae79ac3`
- `MissionHolder.cs`: `3c37e93ddfa1c2ca76d1bab5ddc68a55bbbae9d2`
- `CollectionMissionInfo_ACK.cs`: `b5b0a010520433f39348ef11a71652cbadd5b040`
- `CollectionMission.cs`: `3e8589618ba04829213894f94b19bf9aba44f12c`

### Next

Keep P0 focused on the proven Type155 EmblemInfo/Type-3 evaluator and the missing Server-authoritative equivalent. Do not implement against the legacy Collection Mission path without a proven data-flow edge.

## 8. [SUPERSEDED] Earlier indexed State Map writer hypothesis

The exact uploaded `trgame_unpacked(1).exe` was reopened for this pass. It is PE32+ x64, 50,590,720 bytes, SHA-256:
`9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`.
This matches the previously analyzed R188607 client binary identity.

### Confirmed input-to-map copy

Static disassembly confirms the following call chain and data contract:

- `0x141602530` preserves incoming R8 in RSI, computes the per-condition state-map slot from the WORD condition type in DX, and calls `0x141287BB0` with RCX = destination slot and RDX = the original R8 value.
- `0x141287BB0` treats RDX as a vector-like source object (begin/end pointers at +0/+8), copies its contents into the destination slot's vector at destination+8, and rebuilds the destination RB tree at destination+0x20.
- The copy/iteration arithmetic is based on a `0x24`-byte record stride. For each copied record, the builder reads a DWORD key at record+`0x06`, allocates a 0x30-byte RB node, stores that key at node+0x20, and stores the record ordinal at node+0x28.
- This confirms that `0x141602530` is not the producer of the record vector: it receives the vector through R8 and indexes/copies it into the per-type map. The upstream owner/populator of R8 is still unresolved.
- The function pointer value `0x141602530` occurs in a contiguous pointer table in the Client read-only data at file offset `0x1F51E00` (VA `0x141F52A00`). The active code path that selects this table entry, the table owner, and the packet field that selects Type155 remain unproven.

### ACK-consumer boundary

The binary contains the protocol-name strings `eServer_EMBLEM_EVENT_LIST_ACK` and `eServer_EMBLEM_USER_INFO_LIST_ACK`, plus related request/failure names. It also contains failure-log call sites for Emblem user-info/acquisition-related callbacks. The string references found in this pass identify logging/error paths only; they do not yet establish the successful ACK consumer or prove that either ACK supplies the R8 vector.

### Revised next proof

1. Find the active dispatch/table owner and the upstream function that supplies R8 to `0x141602530`.
2. Trace the source vector back to its producer and classify whether it comes from an ACK, a resource loader, or a Client-side state builder.
3. Decode the record fields beyond the proven +0x06 key and +0x1A progress gate; only then map the producer to Server mission/Emblem persistence.
4. Keep production implementation blocked until the producer and Type155 dispatch are proven.

Verification for this section: static PE inspection/disassembly only. No Client execution, packet capture, Server code changes, SQL changes, build, or live-client test.

## 9. [SUPERSEDED] Earlier callback-table State Map hypothesis

A second focused disassembly pass checked direct references to `0x141602530` and compared adjacent callback targets.

- The exact 8-byte absolute address of `0x141602530` occurs once in the image, at file offset `0x1F51E00`, corresponding to read-only-data VA `0x141F52A00`. A whole-image disassembly grep found no direct `call` or `jmp` targeting `0x141602530`; this is consistent with an indirect callback/table dispatch, but does not identify the table owner or prove a C++ vtable.
- Adjacent pointer slots include `0x141602950` immediately before the target and `0x141602D40`, `0x141602EC0`, `0x141603C70`, and later functions after it. Do not assign semantic names to this table until its owning object and registration/dispatch code are found.
- `0x141602950` is a companion state-map mutation path: it takes the condition-type WORD in DX, an input value in R8D and an R9 pointer; it resolves the same per-type slot from the global state-map manager, calls `0x141288160` when the slot's tree is present, then calls `0x141287E30` and related map-maintenance paths before setting the slot state flag. Its exact semantic name remains unknown.
- `0x141602EC0` independently consumes a pointer to a 0x24-byte record: it reads the DWORD key at +0x06, uses the same per-type state-map slot and Type-3 descriptor lookup (`0x140CC5800`), and reads the progress-related DWORD at +0x1A. This is a record consumer/evaluator path, not evidence of the R8 vector producer.
- Protocol-name strings for the two Emblem ACKs remain unlinked to successful parser call sites. String presence and failure-log paths are not enough to claim ACK-to-vector provenance.

### Updated proof boundary

The new evidence narrows the dispatch question: `0x141602530` is stored as a single function pointer in read-only data and is not reached by an ordinary direct call in the disassembly. The adjacent methods support a shared State Map callback-family hypothesis, but class/table ownership and the actual caller remain unresolved. No claim is made that this is a confirmed vtable or that the Emblem ACKs provide R8.


## 10. Critical correction — the 0x24-byte vector is Avatar Item inventory, not Type155 progress

The Client opcode switch at `0x1406C7380` dispatches wire opcode `0x0733` (1843) to `0x1406D5DDD`. The R188607 opcode table identifies RawWire 1843 / Logical 1435 as `eServer_GET_AVATAR_ITEMS_ACK` (`R188607OpcodeTable.cs`, blob `45e3ddf9190643dbafbbf5c4470da8b28145bb34`).

That packet case reads Character ID (WORD), Position (DWORD), remain-page (BYTE), start-index (WORD), item-count (WORD), then appends 0x24-byte item records into `R13+0x5560` via `0x1406C2A20`. For negative Position it calls `CTRNetEventHandler` vtable slot 351 (`+0xAF8`) at `0x1406D5F5D`, targeting `0x141602530`, with Character ID in DX and the vector in R8. RTTI identifies the vtable as `CTRNetEventHandler : IntNetListener`; vtable VA `0x141F51F08`.

`GET_AVATAR_ITEMS_ACK.cs` (blob `e9aa78169921d03ba407f4547115c4e3c6e609cb`) serializes each `NetItemInfo` as Character WORD, Position WORD, Kind WORD, ItemDescNum DWORD, expireTime Int64, tGot Int64, count Int32, exp Int32, hasExpireTime BYTE, using BYTE. `NetItemInfo.cs` (blob `f154b3d81168a5a46a0335c1b4f4fff8bac8f9bc`) and `ItemKeyInfo.cs` (blob `52f21f33b9e9c90dfba5bacaf1fbd6aba6b1c01f`) corroborate the fields. Therefore record +0x06 is ItemDescNum and +0x1A is item count (`m_count`). `0x141287BB0` builds an index over these Avatar Item records, not mission progress.

`0x1412889F0` resolves the ItemDesc key and linked Type-3 descriptor, then calls `0x141288B00`; the latter selects the per-character list using Character ID and looks up ItemDescNum. Its positive test on record +0x1A is an item-ownership/count check. The Type-3 predicate itself is an inventory ownership/availability check; Section 11 proves Type155 directly invokes it while counting qualifying EmblemInfo rows. The descriptor WORD is strongly supported as Character ID in this path; do not equate it with Helper Mission `fdType`.

Withdrawn conclusions: `0x141602530` is not the Type155 progress writer; the R8 vector is not the Type155 progress value; and +0x1A is not a mission progress counter. Section 11 resolves the Type155 Client evaluator; only the Server-authoritative equivalent and DB/resource inputs remain unresolved. Emblem identifier 155, Helper Mission Condition Type 155, and Avatar Character ID remain separate namespaces.

Verification: static PE disassembly and GitHub source inspection only; no Client runtime, packet capture, Server build, DB runtime or live-client test.


## 11. Type155 Client evaluator and Server authority gap

Client `getAchievedPoint` at `0x14172DC30` resolves the mission condition definition by conditionNum and dispatches on the definition type at `+0x08`. Type 155 (`0x9B`) dispatches to `0x1417321CA`. That case obtains the `CTREmblemManager` singleton (`0x141043A30` -> global `0x142B2F4F0`, RTTI vtable `0x141ECCFA8`), initialized by `0x141043B80` which loads `script/mission/tblEmblemInfo.txt` via `0x141043D80`, calls `0x14104B110` to append each Emblem metadata record whose EmblemInfo `fdHiddenRank` (`+0x3C`) resolves to a Type-3 ItemDesc with a non-null `+0xB0` linked descriptor and whose recursive predicate `0x140CB7B10` succeeds, then `0x14034FCD0` returns the vector length. Thus Type155 achievedPoint is the count of Emblem metadata entries satisfying their Type-3 predicate.

The predicate checks item ownership through the per-character Avatar Item cache. Its network population path is `GET_AVATAR_ITEMS_ACK` RawWire 1843 / Logical 1435 -> Client parser case `0x1406D5DDD` -> `CTRNetEventHandler` slot 351 / `0x141602530` -> `0x141287BB0`; record +0x06 is ItemDescNum and +0x1A is `NetItemInfo.m_count`. `0x141602530` is therefore an Avatar Item cache writer/updater, not a Type155 progress-map writer; it is nevertheless an upstream input to the Type155 evaluator.

The mission progress return path is `MISSION_USER_MISSION_UPDATE_ACK` RawWire 1749 / Logical 1903 -> Client parser case `0x1406CF1CA` -> `CTRNetEventHandler` slot 234 / `0x1415EB460` -> `0x141725F10`, which updates mission condition state. Server `UpdateMission_ACK.cs` serializes kind, missionNum, conditionNum and achievedPoint as four Int32 values (16 bytes). `Mission.Handle_UpdateMission` accepts conditionNum/value pairs. In inspected `MissionHolder.UpdateByCondition`, kind 15 has an authoritative calculation only for Type154; Type155 is not recalculated and currently follows the generic client-supplied achievedPoint path. `ConditionDBCheck` likewise has no Type155 case in the inspected switch.

Server `ItemHandle.Handle_GetAvatarItems` loads Avatar Item rows via `usp_getCharacterAvatarItem`, but its stored-procedure definition is absent from tracked migrations. No server-side `tblEmblemInfo.txt` loader or equivalent Type155 Emblem-count calculation was found in the inspected source. The next task is to establish the authoritative Server-side Emblem metadata + inventory calculation; do not implement by trusting the Client value or by reusing `usp_emblem_AcquireEmblem` without proving its schema/semantics.

Static binary/source analysis only; no Client runtime, packet capture, DB runtime, build or live test.


## 12. Type-3 predicate has multiple state branches — server implementation must not be inventory-only

The recursive predicate reached by Type155 (`0x140CB7B10` plus its cold fragments) has multiple branches. The normal leaf checks per-character Avatar Item ownership through `0x1412889F0` -> `0x141288B00`, but special descriptors can query auxiliary maps: `0x141288A80` / `0x141288AC0` test shared-context maps at `+0xE78` / `+0xE88`; `0x14128B280` exposes a global map at `0x142B43F40` with membership helper `0x14128B630`; this map is populated through a path labeled `EndGameBonus` (`0x1415D0E89` -> `0x1415D0EC0` -> `0x14128B280`/`0x14128B320`). `0x14128B8D0` initializes a separate global map bundle at `0x142B43F60` (+0x18/+0x30/+0x48 subheaders), reached by the special descriptor `+0x138` / `0x438` branch; its resource owner remains unknown. Type-4 descriptors recurse over children at `+0xD0`; other descriptors can recurse through vectors at `+0xB0` and `+0xB8`, with a child flag at +0x56 gating acceptance.

The exact semantic owner of the auxiliary global maps, the +0x4C / WORD+0x02 special flags, and the +0x56 child flag are not yet established. Do not assume these are `CCollectiveAttrBuilder` maps based only on naming or shared resource vocabulary. A faithful Server Type155 implementation must reproduce all branches from authoritative sources, not merely count avatar inventory records.


## 13. Concrete resource row example — Emblem ID 155 is not Helper Condition Type 155

The Research resource `script/mission/tblembleminfo.txt` (blob `a4a0a507f4f5c273006143832a92ee942dcaed91`) has row `fdNum=155` with `fdHiddenRank=41013` and `fdItemNum=41014`. Its description identifies a separate Emblem reward associated with helping Lua and receiving at least ten Cupid arrows. The Type155 evaluator reads metadata `+0x3C` (`fdHiddenRank`), so this row's lookup key is `41013`, not its `fdNum` 155 and not its `fdItemNum` 41014.

The resource crosswalk records an ItemDescEx row keyed `41013` with linked descriptor candidates `VirtualItemDesc=76183` and `SupplyItemDesc=76177`; this is a useful join candidate for the runtime `+0xB0` attachment, but exact field-to-runtime-key mapping and whether this particular row passes the full Type-3 predicate still require confirmation. Therefore Emblem record 155 is one candidate row in the Type155 enumeration, not proof that Helper Mission Type155 means Emblem ID 155 or that this row always contributes to achievedPoint.


## 14. User database artifacts reveal Emblem procedures, but not their definitions

Library DB artifacts add a concrete lead that was not visible in the tracked repository:
- A stored-procedure name inventory for `tr_game_db` lists `usp_emblem_AcquireEmblem`, `usp_emblem_AddUserEmblemPoint`, `usp_emblem_GetEmblemInfo`, `usp_emblem_GetEmblemUserInfo`, and `usp_getCharacterAvatarItem`.
- A separate Nov 25 Navicat protocol trace shows `SHOW CREATE PROCEDURE usp_getCharacterAvatarItem` and a call using the all-character/all-item selector values `(-1, -1)`, plus a read-only query that derives owned character IDs from `tblAvatarUserCharacter`, `EssenAvatarItemCPKRef`, and `tblAvatarItemDesc`.
- These artifacts contain procedure names and execution traces, not the returned `SHOW CREATE` bodies. They do not establish the procedures' table writes, result columns, transaction behavior, or whether the Emblem procedures expose the same data counted by Client Type155.
- In the inspected C# source, `Mission.Handle_AcquireEmblem` calls only `usp_emblem_AcquireEmblem`; `EMBLEM_EVENT_LIST_REQ` and `EMBLEM_USER_INFO_LIST_REQ` still route to static placeholder ACK serializers and do not call `usp_emblem_GetEmblemInfo` / `usp_emblem_GetEmblemUserInfo`.

Next database proof: obtain the live `SHOW CREATE PROCEDURE` bodies for the five routines above, then trace every table/result shape. Do not infer that `usp_emblem_GetEmblemInfo` or `usp_emblem_GetEmblemUserInfo` is the Type155 count source solely from its name. No live DB query or mutation was executed in this session.


## 15. Emblem ACK consumers are separate from the Type155 metadata enumerator

Client ACK consumers were also mapped to avoid treating the placeholder Emblem packets as the Type155 input:
- `EMBLEM_EVENT_LIST_ACK` is RawWire 1056 / Logical 1648. Client parser case `0x1406D0280` builds an event-record vector and dispatches `CTRNetEventHandler` slot 267 (`+0x858`) to `0x1415ECBF0`, which calls `CTREmblemManager` and forwards the vector to `0x141049100`. The manager helper `0x1410477D0` searches the event tree at manager `+0xD0`. This is the Emblem event-list map, distinct from the static `tblEmblemInfo` metadata tree at manager `+0x10` enumerated by Type155.
- `EMBLEM_USER_INFO_LIST_ACK` is RawWire 939 / Logical 1571. Client parser case `0x1406D0338` parses user-info records and writes them into a separate client object buffer at `+0x93D8`; its final callback slot 268 (`+0x860`) resolves to `0x140029BC0` (`ret 0`). It does not call the Type155 `CTREmblemManager` metadata enumerator in the observed path.
- Therefore the Server's current static placeholder ACKs for Emblem Event List and User Info List remain an Emblem UI/data gap, but they are not the proven input to Type155 achievedPoint. Type155's proven inputs are `tblEmblemInfo` metadata and the linked Type-3 predicate data/cache.

No claim is made that the database procedures `usp_emblem_GetEmblemInfo` or `usp_emblem_GetEmblemUserInfo` correspond one-to-one to these packets; their SQL bodies are still required.


## 16. Live SQL definitions supplied — Emblem routines and Avatar Item query (2026-12-18)

The user supplied complete live `SHOW CREATE PROCEDURE` output for all five requested routines. This supersedes Section 14's statement that only procedure names/traces were available. SQL text was reviewed as supplied; no procedure was executed and no database was modified.

### `usp_getCharacterAvatarItem(usernum, pcharacter, position)`

- Reads the union of `tblAvatarUser` and `tblAvatarUserCharacter` for the requested user, selecting ItemDescNum, count, expiry, acquisition time, exp and using state.
- Inner-joins `EssenAvatarItemCPKRef` by ItemDescNum and returns its `fdChar`, `fdPos`, and `fdKind` as character/position/kind.
- `pcharacter=-1` returns all mapped character/position rows; otherwise `position<0` filters by character; otherwise filters by both character and position.
- This establishes a concrete SQL source for the Server's Avatar Item response and shows that both account-level and character-level inventory rows can contribute to the Client's per-character cache after CPK mapping. It does **not** establish that every ItemDescEx virtual/supply relationship is represented by the same key, nor does it supply the Type155 auxiliary maps.

### `usp_emblem_AcquireEmblem(userNum, emblemNum, rankResult)`

- Resolves `fdType`, `fdItemNum`, `fdFarmItemNum`, and acquisition notice rank from `tblEmblemInfo`; resolves an optional supply descriptor through `tblAvatarItemDescEx.fdVirtualItemDescNum -> fdSupplyItemDescNum`.
- Duplicate detection checks `tblAvatarUser` for either the Emblem item or its supply item (with expiry condition for supply). It does not query `tblAvatarUserCharacter` in this check.
- Enforces/updates the global `GameDataEmblemIssue` count, then updates an existing `tblEmblemUserInfo` row (rank for non-expirable items; acquired count/expiry/date for expirable items) and grants `itemNum` plus optional `farmItemNum` via `usp_giveItemByDescNum`.
- On grant failure it rolls back and returns error code 4 or 5; after commit it deletes matching user mission rows and may append an acquisition notice. It returns `ret, irank`.
- The input `rankResult` is declared but never referenced in the supplied body. The `tblEmblemUserInfo` operation is UPDATE-only in this routine; no INSERT is shown. This does not prove the row is never created elsewhere.
- The procedure does not itself calculate Helper mission Condition Type155. It is a title/item acquisition mutation path and a candidate event boundary for durable item ownership, but its Emblem ID, `fdItemNum`, `fdFarmItemNum`, `fdHiddenRank`, and Client Type-3 descriptor keys remain distinct fields until joined by authoritative resource/schema evidence.

### `usp_emblem_AddUserEmblemPoint(userNum, emblemNum, rank, OUT ret)`

- Reads the rank-point formula from `tblEmblemPointInfo`: first-rank points, delta, and base floor.
- Computes `max(basePoint, firstRankPoint - deltaPoint * (rank - 1))`; inserts or increments `tblEmblemPointUserInfo` and its count.
- This is a separate Emblem point aggregate, not the Type155 predicate count or the per-Emblem user-info row.

### Emblem read procedures

- `usp_emblem_GetEmblemInfo()` returns Emblem catalog fields from `tblEmblemInfo` joined to `GameDataEmblemIssue`: num, name, hidden, level/type/concept, item/farm item, display metadata, remaining issue count, issued count and acquisition notice rank. It does **not** return `fdHiddenRank` in its current result projection.
- `usp_emblem_GetEmblemUserInfo(userNum)` returns per-user rows from `tblEmblemUserInfo`: emblemNum, missionPoint, rank, acquiredCount, expired.
- Neither routine directly returns the Type155 filtered count. The catalog procedure's omission of `fdHiddenRank` from its result means it cannot be reused unchanged as the complete Client Type155 enumeration input; the underlying table may still contain the column.

### Consequence and remaining proof

The Avatar Item SQL path is now established, and Emblem acquisition demonstrably grants item descriptors that can enter the inventory path. However, a faithful Type155 calculation still requires the exact `tblEmblemInfo.fdHiddenRank` -> ItemDescEx/type-3 descriptor -> recursive predicate mapping, including character/item keys, expiry/count behavior, fallback sets, and auxiliary maps. The supplied SQL does not identify the persistent source of the two fallback sets or the global auxiliary maps. No C# or SQL change is justified yet.

Next read-only schema/source evidence:
- `SHOW CREATE TABLE tblEmblemInfo;`
- `SHOW CREATE TABLE tblAvatarItemDescEx;`
- `SHOW CREATE TABLE EssenAvatarItemCPKRef;`
- `SHOW CREATE TABLE tblEmblemUserInfo;`
- `SHOW CREATE TABLE GameDataEmblemIssue;`
- `SHOW CREATE PROCEDURE usp_giveItemByDescNum;`

Capture the live definitions before proposing any implementation. In particular, verify the real key/unique constraints and whether other routines create `tblEmblemUserInfo` rows. No DB runtime test, Build, or Live Client verification has been performed.


## 17. Server Avatar Item response path cross-check (source SHA verified)

The supplied `usp_getCharacterAvatarItem` body matches the current AgentServer reader contract:

- `ItemHandle.Handle_GetAvatarItems` reads Character ID (UInt16) and Position (Int32), performs the existing expired active-item check, then calls `getCharacterAvatarItem`.
- `getCharacterAvatarItem` calls the stored procedure with `usernum`, `pcharacter`, and `position`; maps the returned `itemdescnum`, `character`, `position`, `kind`, `count`, `exp`, `using`, `gotDateTime`, and nullable `expireTime` into `NetItemInfo`; groups records by character; and emits `GET_AVATAR_ITEMS_ACK` pages (up to 1,630 records per page).
- `GET_AVATAR_ITEMS_ACK` serializes each record in this order: Character, Position, Kind (three WORDs), ItemDescNum (DWORD), ExpireTime, GotTime, Count, Exp (DWORDs), HasExpireTime, Using (booleans). This matches the Client cache record contract already traced: ItemDescNum at +0x06 and count at +0x1A in the 0x24-byte record.
- `GetOwnedCharacterIds` is a separate filter built from `tblAvatarUserCharacter` and character-position-zero mappings. It is not the per-item ownership lookup itself and should not be confused with the SQL procedure's union of account and character inventory.

Source blobs at the inspected branch revision:
- `AgentServer/AgentServer.Packet/ItemHandle.cs`: `5a2af748a7bcc32b1a73d6c0bfb2eaf5c04ed286`
- `AgentServer/AgentServer.Packet.Send/GET_AVATAR_ITEMS_ACK.cs`: `e9aa78169921d03ba407f4547115c4e3c6e609cb`
- `AgentServer/TRCommon/NetItemInfo.cs`: `f154b3d81168a5a46a0335c1b4f4fff8bac8f9bc`

This establishes the Server DB -> C# object -> ACK record path for the normal Avatar Item cache. It still does not establish the exact ItemDescEx linked-descriptor key semantics or the Client's auxiliary Type-3 state maps, so it is necessary but not sufficient for authoritative Type155 parity. Static source review only; no build, DB runtime, packet capture, or Live Client verification.


## 18. User-supplied database exports archived in GitHub (2026-12-18)

The user supplied three database artifacts for repository-backed future investigation. The accessible SQL was inspected and committed as source evidence under `database/reference-dumps/`:

| Archived file | SHA-256 | Result |
|---|---|---|
| `20260923_make_db.sql` | `8c438cca5648e00e8c951b353762be6f458fcd0491d79d7a10b1885e5136b513` | Creates `tr_game_db` and `tr_game_db_log`, both utf8mb4 / utf8mb4_general_ci. |
| `20260923_tr_game_db_log_utf8mb4.sql` | `ced6d1670697a365a337c4c01179a7da715714137a3dc5f14b7c80b377b0fae1` | Navicat export of `tr_game_db_log`, dated 2026-09-23 02:08:33, server version 10.4.28; defines eight log tables and contains no row inserts/data. |

The eight tables are `log_buyitem`, `log_capsulemachineresult`, `log_gameroomresult`, `log_giftitem`, `log_shoutitem`, `log_useluckybag`, `log_usergameresult`, and `log_userloginandlogout`. This log schema is not evidence for the main `tr_game_db` schema and cannot establish presence/absence of Emblem tables or procedures.

The supplied `tr_game_db_utf8mb4.sql` attachment was available in the execution workspace only as a 134-byte Git LFS pointer, not as the declared 175,143,181-byte SQL payload. Pointer metadata: OID/SHA-256 `0777dd38e1bfa7884d05abf82eb3d3a7f5f82439f265d2390d94b5e1d0a08076`, declared size 175,143,181 bytes. Its SQL was therefore **not** inspected or copied to GitHub in this commit. Do not mistake the LFS pointer for the database dump or claim that its tables/procedures are absent. The README in `database/reference-dumps/` records this limitation and the integrity hashes.

Future workflow: inspect `database/reference-dumps/README.md` first, search the actual main-database dump when its SQL payload is available, and only then request any remaining live DB definitions. These are static export artifacts, not live DB runtime verification; no database was connected to or modified.


## 19. Recursive predicate and resource-map trace (2026-12-18)

See the focused report `reports/R188607/R188607_Type155_RecursivePredicate_ResourceMap_Trace.md` for the R188607 executable SHA-256, full ItemDescEx/EmblemInfo resource counts, 305-key intersection, ItemDescEx loader structure, Type-3 recursive branch map, singleton fallback-map ownership, and the separate global/auxiliary condition-map initialization. The report deliberately leaves the parsed CSV-column mapping, target descriptor rows, fallback-map population sources, and exact resource-name binding unresolved. No production code was changed and no build, DB runtime, or live Client test was performed.


## 20. Type155 fallback maps: writer path and MyRoom Favor Slot association (2026-12-18)

The focused recursive-predicate report §10 now identifies writers for singleton maps +0xE78/+0xE88. +0xE78 is replaced from a supplied tree by 0x1415D04C0; +0xE88 is rebuilt from DWORD vectors by 0x1415D0530 and has a key-removal path at 0x1415D06D0. The removal path references CTRMyRoomFavorSlotInfoManager FAVOR_SLOT result-reason strings, associating +0xE88 with MyRoom Favor Slot handling. The DWORD key meaning and upstream packet/callback source remain unresolved. Since Type155 checks these maps by linked descriptor key +0x1C, special Type155 conditions may depend on MyRoom Favor Slot state. Static analysis only; no implementation/build/runtime/live-client verification.


## 21. Candidate server source for MyRoom Favor Slot fallback state (2026-12-18)

The focused Type155 report §11 crosswalks the Client FAVOR_SLOT-associated +0xE88 updater with Server MyRoom slot data: GET_USERSLOT_INFO returns slot number/name plus Real and Costume Avatar fields and mode; SET_SLOTITEM_SETTING persists those preset rows. This is a candidate upstream source only. The Client ACK parser has not yet been connected to 0x1415D0530, so it remains unknown whether the DWORD map stores slot numbers, flattened ItemDescNums, or another key. Do not implement a Type155 database query until this wire-to-map key is proven.

## 22. Corrected fallback-map key domain: ItemNum (2026-12-18)

The focused Client trace now resolves the key ambiguity left open in §§20–21:

- `CClientItemList::_loadItemDescEx` parser `0x140CC02E0` logs descriptor DWORD `+0x1C` as `ItemNum` in the branch at `0x140CC0E80–0x140CC0E8A`; DWORD `+0x20` is checked as `itemType`.
- Type155 caller `0x1412889F0` passes the linked Type-3 descriptor's `+0x1C` value to predicate `0x141288B00`, which checks both fallback maps `+0xE78` and `+0xE88`.
- Thus the Client fallback maps are keyed by **ItemNum**, not slot numbers. The relationship between this Client ItemNum value and any Server/DB ItemDescNum column remains unproven; do not assume either equality or inequality. This corrects the unresolved-key language in §20 and the candidate possibilities in §21.
- The earlier MyRoom FAVOR_SLOT association for +0xE88 remains a candidate feature association only. Server GET_USERSLOT_INFO / SET_SLOTITEM_SETTING data has not been joined to the Client ItemNum key, and the ACK/parser call path is still unproven. Do not assume those SQL rows directly populate the map.

Exact CSV token index for ItemNum and the authoritative PC Room/Membership SQL owner remain unresolved. See recursive predicate report §31.


## 23. Server ItemNum / ItemDescNum mapping boundary

The Client key name is now proven as ItemNum (§22), but the Server-side numeric mapping is not fully resolved:

- The user-supplied SQL text `ข้อความที่วาง (1)(20261212-064400).txt` shows `usp_myRoomGetCharacterSetting` selecting `EssenAvatarItemCPKRef.fdItemNum` and comparing it directly with `tblAvatarUserCharacter.fdItemDescNum`. This proves equality in that specific character CPK lookup only; it does not by itself establish that every Client ItemNum is identical to the Server inventory ItemDescNum.
- `ItemHolder.LoadItemInfo` consumes `usp_getItemDescNum` outputs into `ItemDataFromDatabase.m_iItemDescNum`, `m_iType`, and `m_iSupplyItemDescNum`. `ItemDataFromDatabase` has no explicit ItemNum property. `ShopItemTable` maps CPK to ItemDescNum and resolves type-3 supply descriptors using ItemDescNum keys.
- `ItemHolder` also populates `EssenAvatarItemCPKRef` from `tblAvatarItemDesc.fdItemNum` plus character/position/kind fields. This is a candidate Server-side bridge, but the accessible SQL does not include the complete `tblAvatarItemDesc` schema or the target resource-row join.
- Therefore the implementation requirement is an explicit, authoritative ItemNum-to-Server-inventory mapping. Do not blindly compare Client ItemNum keys with `NetItemInfo.m_iItemDescNum`; also do not assume they differ numerically. The full `tblAvatarItemDesc` definition and ItemDescEx linked-descriptor row mapping are still required.

This qualifies §22: ItemNum is the proven Client semantic label; its numeric equivalence to Server ItemDescNum is a separate DB/resource proof obligation.

## 24. Candidate numeric bridge from Client ItemNum to Server inventory

Current R188607 source and the user's `TRKR_SERVER_20261007` comparison source converge on a strong candidate mapping:

- Client resource `tblAvatarItemDesc.txt` is loaded by CClientItemList; its descriptor `+0x1C` is explicitly logged as `itemnum` by `CClientItemList::_loadItemDesc`.
- Server `ItemHolder` populates `EssenAvatarItemCPKRef.fdItemNum` from `tblAvatarItemDesc.fdItemNum`.
- Server `MyRoom_GetCharacterList` and `ItemHandle` join `tblAvatarUserCharacter.fdItemDescNum` to `EssenAvatarItemCPKRef.fdItemNum` and `tblAvatarItemDesc.fdItemNum`. The TRKR comparison source contains the same join.
- The TRKR comparison source additionally joins `tblUserFarmItemInfo.fdItemDescNum` to `tblAvatarItemDescAttr.fdItemNum`.
- The user-supplied SQL capture for `usp_myRoomGetCharacterSetting` compares `EssenAvatarItemCPKRef.fdItemNum` directly with `tblAvatarUserCharacter.fdItemDescNum`.

Strong candidate only: `Client ItemNum -> tblAvatarItemDesc.fdItemNum -> inventory fdItemDescNum`. This could mean the Server's current `m_iItemDescNum` already holds the numeric ItemNum required by Type155. The full `tblAvatarItemDesc` DDL, `usp_getItemDescNum` definition and one matched Client resource/DB row are still required before treating this equality as proven. Do not add a duplicate field or compare these values until that validation is complete.

## 25. Confirmed MyRoom consumer for KeepItemList membership

The Client has a direct MyRoom UI consumer of the +0xE88 membership set, distinct from MyRoom Favorites/slot persistence:

- Recursive predicate `0x140CB82D0` looks up descriptor ItemNum (`+0x1C`) in singleton `+0xE88`, recursing through Type-4 child descriptors and linked descriptors as needed.
- MyRoom UI callsite `0x1412B302A` invokes this predicate for the selected item; on a true result it loads `MYROOM_MEMBERSHIP_ITEM_MSG` and calls the UI message callback. Additional external predicate callsites exist at `0x1411EDD93` and `0x1412B4939`.
- Therefore +0xE88 is consumed by MyRoom membership-item handling. This does **not** prove that `UserMyRoomFavorite`, FAVOR_SLOT, `usp_myRoomGetUserSlotInfo`, or other slot/favorite procedures are its data source. Keep the consumer and producer questions separate.
- Historical TR_SERVER_20210601 login code sent the GET_MEMBERSHIPITEM_INFO zero-list packet during login (§33), consistent with this Client consumer; current R188607 login burst omits it. Actual current trigger/data source still unresolved.

See recursive predicate report §35.

## 26. Reject MyRoom slot ACK as the direct +0xE88 producer

The Client GET_USERSLOT_INFO_ACK callback at vtable `+0x1900 -> 0x141611AD0` processes complete `0x190)-byte slot records, refreshes both Avatar halves at offsets `+0x28` and `+0xD8`, and forwards a deep copy to the Favor Slot UI/state manager `0x140FEA7A0`. It does not project a DWORD vector or call the +0xE88 writer `0x1415D0530`. The SET ACK adapter `0x1416118A0` likewise merges records by slot number only.

Therefore `usp_myRoomGetUserSlotInfo` / GET_USERSLOT_INFO_ACK is not the direct producer of the membership ItemNum set through this callback path. MyRoom UI still consumes +0xE88 to guard membership items (§25), but the producer is separate. This rejects the proposed slot-ACK -> +0xE88 vector chain from the earlier open question. See recursive report §36.

## 27. Candidate Type-3 supply-descriptor equivalence

Client `CClientItemList::_loadItemDescEx` stores a second resolved ItemDesc pointer at the first descriptor's `+0xB0` (`0x140CC0F0A)); the Type155 Type-3 path follows this link before reading ItemNum. Server `ItemDataFromDatabase` already models `m_iType` and `m_iSupplyItemDescNum`, and `getRealItemNum()` / `getSupplyItemNum()` choose the supply descriptor when type is 3. `ItemHolder.LoadItemInfo` fills those fields from `usp_getItemDescNum` result columns.

This is a strong candidate for Client +0xB0 == Server `m_iSupplyItemDescNum`, but the exact Client CSV token/column mapping is not proven. Verify against `tblAvatarItemDescEx` resource row and `SHOW CREATE PROCEDURE usp_getItemDescNum` before using it in Type155. The linked supply descriptor's ItemNum-to-inventory key mapping remains a separate proof obligation. See recursive report §37.

## 28. Stronger Type-3 supply-link candidate from Emblem SQL

The Client +0xB0 second-descriptor link (§27) is strongly consistent with the Server's Emblem and inventory supply paths:

- Supplied `usp_emblem_AcquireEmblem` resolves an optional supply descriptor through `tblAvatarItemDescEx.fdVirtualItemDescNum -> fdSupplyItemDescNum`.
- Server `ItemDataFromDatabase.getRealItemNum()` and `getSupplyItemNum()` choose `m_iSupplyItemDescNum` when `m_iType == 3`; `ItemHolder.LoadItemInfo` populates this from `usp_getItemDescNum.supplyItemDescNum`.
- For the Type155 candidate Emblem row, `fdHiddenRank=41013` resolves to an ItemDescEx row with candidate Virtual descriptor 76183 and Supply descriptor 76177. The best current hypothesis is that the Client Type-3 `+0xB0` pointer is the supply descriptor 76177, matching Server `m_iSupplyItemDescNum`.
- This is not final proof: 76177 is a descriptor key, not yet the final ItemNum. The linked descriptor's ItemNum must be read from its `tblAvatarItemDesc` row/Client descriptor `+0x1C`. The exact Client CSV token mapping and DB procedure output mapping remain to be verified.

Keep Emblem ID 155, hidden-rank key 41013, Emblem reward ItemNum 41014, virtual descriptor 76183, supply descriptor 76177, and runtime fallback ItemNum separate. See recursive report §38.

## 29. Type155 key chain is a two-stage lookup, not a direct ItemNum lookup

The Client Type155 evaluator uses EmblemInfo `fdHiddenRank` as an ItemEX key first:

1. `0x14104B110` reads EmblemInfo `+0x3C` and searches the Client `CClientItemList +0x20` tree by that value. Resource crosswalk identifies this tree key as ItemEX `fdNum`; 305 EmblemInfo hidden-rank keys intersect ItemEX fdNum values.
2. Example Emblem 155: `fdHiddenRank=41013` -> ItemEX row `fdNum=41013`, with `fdVirtualItemDescNum=76183` and `fdSupplyItemDescNum=76177`.
3. Client ItemEX loader attaches the second resolved descriptor at the first descriptor's `+0xB0`; Type155 follows this for Type 3. The linked descriptor's `+0x1C` is the final ItemNum tested against +0xE78/+0xE88.
4. Therefore Emblem `fdHiddenRank` 41013 is not itself the final fallback ItemNum, and neither ItemEX supply descriptor key 76177 nor Emblem reward ItemNum 41014 should be substituted without reading the linked base descriptor's ItemNum.

Historical Server cross-check: public `TR_SERVER_20210601` `usp_getItemDescNum` selects `tblAvatarItemDesc.fdItemNum AS itemdescnum` and `tblAvatarItemDescEx.fdSupplyItemDescNum AS supplyItemDescNum`, joining ItemDescEx on `fdItemNum = fdVirtualItemDescNum`. Current `ItemDataFromDatabase` mirrors this virtual->supply mapping. Public `TalesLand_Server` DDL has base `fdItemNum` as PK and ItemDescEx virtual/supply pair as composite PK; historical data had 2,227 distinct fdNum values although fdNum was not constrained unique.

Required Server lookup: `tblEmblemInfo.fdHiddenRank -> tblAvatarItemDescEx.fdNum -> fdVirtualItemDescNum -> fdSupplyItemDescNum -> linked base ItemDesc ItemNum`. Current Server's ItemDataFromDatabase provides the virtual->supply mapping but not the fdNum->virtual index. Current R188607 DDL/data and base row for 76177 remain required; public older SQL is comparative only.


## 30. Corrected ItemNum / Avatar-cache crosswalk (2026-12-19)

Sections 16–17 already contain the user's complete `usp_getCharacterAvatarItem` body and its `tblAvatarUser UNION tblAvatarUserCharacter` plus `EssenAvatarItemCPKRef` join. Sections 23–24 also contain the direct SQL equality `tblAvatarUserCharacter.fdItemDescNum = EssenAvatarItemCPKRef.fdItemNum` and the current C# CPK seed from `tblAvatarItemDesc.fdItemNum`. Those findings mean the later generic identifier-domain gate was overstated.

The practical bridge is now:

`Client ItemDesc +0x1C ItemNum` -> `tblAvatarItemDesc.fdItemNum` / `EssenAvatarItemCPKRef.fdItemNum` -> inventory `fdItemDescNum` -> `usp_getCharacterAvatarItem.itemdescnum` -> `NetItemInfo.m_iItemDescNum` -> `GET_AVATAR_ITEMS_ACK`.

The first link is supported by the Client resource parser's explicit `ItemNum` label and Server CPK fill from base `fdItemNum`; the inventory equality and procedure join are directly shown in the supplied SQL; the final C# mapping and packet serialization are source-verified. The historical `usp_getItemDescNum` projection also aliases base `fdItemNum` as `itemdescnum`. Thus the ordinary Avatar-inventory key does not need a newly invented conversion field.

Remaining narrow validation: obtain/verify the exact current R188607 `usp_getItemDescNum` projection if different from the historical projection; inspect the base `tblAvatarItemDesc` row for descriptor key 76177 to get the exact final ItemNum for Emblem 155; confirm current ItemDescEx `fdNum` uniqueness. Do not reopen the whole ItemNum-vs-ItemDescNum investigation. This does not identify the persistent source of the Client +0xE88 KeepItemList or +0xE78 PC Room trees.

The Dec 18 SQL body for `usp_getCharacterAvatarItem` was already supplied by the user and is summarized in §§16–17; the older statement in recursive report §51 that its body was unavailable is superseded. SQL was inspected as text, not executed.


## 31. Client base ItemDesc tree key closes the Emblem 155 ItemNum conversion (2026-12-19)

The R188607 binary shows that ItemDescEx link values are resolved directly against the Client base ItemDesc tree:

- ItemDescEx parser `0x140CC02E0` converts the linked descriptor key to `EDI`, searches the base ItemDesc tree at manager `+0x20` by `[node+0x20]`, and attaches the matched base descriptor pointer at ItemDescEx `+0xB0` (`0x140CC0CE2–0x140CC0F11`).
- Base resource is `script\\ClientItemInfo\\tblAvatarItemDesc.txt` (VA `0x141D86680`). Its parser converts the base row key to a DWORD and uses it as the base ItemDesc tree key (`0x140CC388E–0x140CC3943`). The matching Client duplicate diagnostic names this key `itemNum` (`CClientItemList::_loadItemDesc duplication!!! itemNum=[%d]`, VA `0x141E80388`). Client ItemDescEx parser also labels its linked descriptor DWORD `+0x1C` as ItemNum (§31 of the recursive trace).
- Consequently the ItemDescEx virtual/supply descriptor keys are the keys of the base ItemDesc ItemNum tree. For Emblem 155, ItemEX `fdNum=41013` maps virtual key 76183 and supply key 76177; the Type-3 `+0xB0` pointer resolves through the supply key. **The final linked Client ItemNum is 76177.**
- Server `m_iSupplyItemDescNum` already holds the same `fdSupplyItemDescNum` key, and the supplied SQL/current C# CPK path ties Avatar inventory keys to base `fdItemNum`. No additional `ItemNum` property or conversion table is needed for this link.

This supersedes the remaining-row requirement in §30 that asked to read base descriptor row 76177 merely to discover its ItemNum. The exact key is established by the Client tree lookup and diagnostic. Still obtain active R188607 DDL/data when available for runtime schema validation, but do not block source-level implementation on a second generic ID mapping.

The two separate fallback domains remain open: Client +0xE88 KeepItemList and +0xE78 PC Room. Their producers and authoritative Server/DB sources must be traced independently; the ordinary Avatar inventory key bridge does not identify those lists.


## 32. Live Emblem DDL supplied — field and key correction (2026-12-19)

The user supplied the live R188607 procedure/table definitions. `usp_emblem_GetEmblemInfo` projects DB `fdItemNum AS itemNum` but omits DB `fdHiddenRank`. In the SQL table, `fdHiddenRank` is `tinyint(1)` and `fdItemNum` is `int(11)`. This cannot directly represent the Client resource lookup value 41013 in SQL `fdHiddenRank`. However, the Client loads a separate `script/mission/tblEmblemInfo.txt`; the resource label `fdHiddenRank=41013` remains a Client-resource observation, not a claim about the SQL column. Binary copy routine `0x1410453C0` copies a DWORD at Emblem record +0x3C and evaluator `0x14104B1A2` reads that DWORD. Prior resource crosswalk lists Emblem 155 `fdItemNum=41014`, so procedure output `itemNum` is not a safe substitute for Client lookup key 41013. The relationship between the Client resource and SQL table is unresolved; keep the two sources separate until a parser/data bridge is proven.

The supplied ItemDescEx DDL has composite PK `(fdVirtualItemDescNum,fdSupplyItemDescNum)`; `fdNum` is not unique and is not indexed in this schema. Any server lookup by `fdNum` must detect duplicates rather than assume one row. The concrete join query for Emblem 155 is recorded in recursive report §56. No production code, build, DB execution, or live Client test was performed.


## 33. Live Emblem 155 SQL row confirms ItemEX key (2026-12-19)

The user's executed query returned: Emblem 155, SQL `fdHiddenRank=1`, SQL `fdItemNum=41013`, ItemDescEx `fdNum=41013`, virtual descriptor 76183, supply descriptor 76177, `fdHasExpireTime=0`, `fdExpireMinute=0`, `fdCount=100`. Client resource data for the same Emblem row separately has `fdHiddenRank=41013` and reward `fdItemNum=41014`. Therefore the cross-source mapping for Emblem 155 is SQL `fdItemNum` -> Client resource `fdHiddenRank` -> ItemDescEx `fdNum`; SQL `fdHiddenRank=1` is not the lookup key, and Client resource `fdItemNum=41014` remains the separate reward ItemNum. This confirms the SQL lookup key bridge for this row.

The query returned one row for ItemEX key 41013; global uniqueness is still not guaranteed by DDL because `fdNum` is not unique. Validate every Emblem row from `CALL usp_emblem_GetEmblemInfo();` against ItemDescEx and reject ambiguous/missing links. Catalog count/expiry columns do not replace runtime inventory semantics. No production code/build/live-client test was performed in this evidence update.


## 34. Live Emblem 155 bridge: distinguish SQL and Client resource field names (2026-12-19)

The user's live SQL query returned Emblem 155: SQL fdHiddenRank=1, SQL fdItemNum=41013, ItemDescEx fdNum=41013, virtual 76183, supply 76177, fdHasExpireTime=0, fdExpireMinute=0, fdCount=100.

This reconciles the apparent conflict:
- SQL tblEmblemInfo.fdHiddenRank is TINYINT and stores the flag value 1.
- SQL tblEmblemInfo.fdItemNum is INT and stores 41013. This is the value that matches ItemDescEx fdNum and the Client evaluator's DWORD lookup key.
- The separate Client resource script/mission/tblEmblemInfo.txt labels its record DWORD at +0x3C fdHiddenRank; for Emblem 155 that Client-resource value is 41013. The matching field label does not mean the SQL and Client resource schemas use the same column definition.
- Client resource fdItemNum=41014 is the Emblem reward item, not the ItemDescEx lookup key.
- ItemDescEx key 41013 resolves virtual descriptor 76183 and supply descriptor 76177; the Type-3 link then resolves the base ItemDesc ItemNum used by the recursive ownership predicate.

Thus the Emblem 155 bridge is confirmed as SQL fdItemNum=41013 -> Client resource lookup DWORD 41013 -> ItemDescEx fdNum=41013 -> linked supply/base ItemNum 76177. Supersede §32's caution that the relation is unresolved and §33's incorrect interpretation that the Client resource fdHiddenRank and SQL fdItemNum were unrelated. Keep SQL fdHiddenRank=1 distinct from the Client resource key.

This is one-row evidence only. The ItemDescEx DDL still does not enforce fdNum uniqueness; validate all Emblem catalog keys for exactly one match before implementing a dictionary lookup. No production code/build/runtime/live-client test occurred in this update.

## 35. Server Avatar inventory source audit for Type155 evaluator (2026-12-19)

R188607 source audit confirms that the current Avatar cache feed can be reused without inventing a new inventory query:

- `AgentServer/AgentServer.Packet/ItemHandle.cs`, private `getCharacterAvatarItem(Account,int,int,byte)`, calls `usp_getCharacterAvatarItem` with `usernum`, `pcharacter`, and `position`. On initial all-character load it changes the query filters to `-1,-1`.
- It maps each returned row into `NetItemInfo`: `itemdescnum` -> `m_iItemDescNum`; `character` -> `m_character`; `position` -> `m_position`; `kind` -> `m_kind`; `count` -> `m_count`; `exp` -> `m_exp`; `using` -> `m_bUsing`; `gotDateTime` -> `m_tGot`; nullable `expireTime` -> `m_bHasExpireTime` / `m_expireTime`.
- It groups rows by character before serializing `GET_AVATAR_ITEMS_ACK`. That ACK sends the same ItemDescNum, character, count, exp, use flag, got timestamp and expiry timestamp fields to the Client Avatar-item cache.
- `GetOwnedCharacterIds` is a separate query used to filter which character groups are sent. It should not be mistaken for the inventory ownership predicate itself.
- `ItemHolder.LoadItemInfo` independently loads static descriptor metadata through `usp_getItemDescNum`; `EnsurePackedItemCpkRef` seeds CPK rows from `tblAvatarItemDesc.fdItemNum`. This is catalog metadata/lookup, not a replacement for per-user inventory rows.
- `MySqlCommandHelper` owns a DB connection/reader and exposes the typed getters used above. A reusable service can be extracted at the DB/repository boundary, but must not change the existing initial-load filters, character grouping, owned-character filter, paging, or ACK serialization.

Implementation guardrails: preserve the complete per-character row identity and count. Do not aggregate duplicate rows across characters or reduce to account-wide ownership. Keep expiry fields available; the existing ACK path forwards them but does not filter expired rows here, and the Client recursive leaf's exact count/expiry decision must govern the evaluator. Fail closed on DB errors rather than interpreting an empty result as no owned Emblems. No production source was changed and no build/runtime test was performed.

## 36. Type101 146-row descriptor absence extended to auxiliary tables (2026-12-19)

The user supplied the live INFORMATION_SCHEMA.COLUMNS inventory for the Emblem and Avatar Item descriptor tables, then executed a cross-check for tblEmblemInfo.fdType = 101 rows with no matching tblAvatarItemDescEx.fdNum and no matching base tblAvatarItemDesc.fdItemNum. The query also checked these five auxiliary tables by fdItemNum:

- tblAvatarItemDescTemp
- tblAvatarItemDescAttr
- tblAvatarItemDescComment
- tblAvatarItemDesc_RealTimeInfo
- tblAvatarItemDescLevelLimit

The result was totalMissing=146, with all five found* counts equal to zero. This confirms that none of those 146 candidate item keys appears in any of the five auxiliary tables checked. It does not prove that the Client has no alternate Emblem ownership path: resource files, another DB table/service, or a different key domain remain possible. The query's joins may multiply source Emblem rows if an auxiliary table has multiple rows per fdItemNum; the zero match counts are still meaningful, but future per-type totals should use pre-aggregated/EXISTS checks to avoid join multiplication.

### Updated evidence boundary

- Confirmed: 146 Type101 Emblem rows are absent from ItemDescEx and Base ItemDesc (prior live aggregate); the user's new query additionally found no rows in Temp, Attr, Comment, RealTimeInfo, or LevelLimit.
- Not confirmed: whether Type101 uses a separate Client resource tree, an alternate ownership predicate, an alternate key, or a different server-side source.
- Next: trace the Type101 Client resource/manager and all Emblem Type-specific branches around 0x14104B110; do not manufacture Avatar inventory rows or map Type101 to Type155's ItemDescEx chain without binary proof.

Verification: user-provided SQL metadata and query output; no SQL was executed by the assistant, no production source changed, no build or live-client test performed.


## 37. Type101 146-row absence is a hard exclusion from the current Client Type155 count (2026-12-19)

The exact R188607 executable was rematerialized from the user's Library and re-hashed: SHA-256 9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4. A fresh disassembly of Type155 helper 0x14104B110 confirms its loop and filter:

1. It iterates every EmblemInfo record in the Emblem metadata RB tree (the iterator obtains each record pointer; the record key used for the ItemDescEx lookup is the DWORD at record-data +0x3C).
2. It searches the ItemDescEx registry tree using that +0x3C DWORD.
3. A missing ItemDescEx node is skipped.
4. A found node must have descriptor type 3; the helper then follows its non-null +0xB0 linked descriptor and calls recursive predicate 0x140CB7B10.
5. Only when that predicate succeeds does the helper append the EmblemInfo record to the result vector.

Critically, this helper does not read or branch on the EmblemInfo fdType field. The `type == 3` comparison is the resolved ItemDescEx descriptor type, not `tblEmblemInfo.fdType` (and not mission condition Type 155). The helper therefore applies one descriptor-backed ownership rule across the EmblemInfo collection; it is not a Type101-specific alternate evaluator.

Combined with the user's live SQL results, the 146 rows where tblEmblemInfo.fdType=101 have no ItemDescEx match, no Base ItemDesc match, and no match in Temp, Attr, Comment, RealTimeInfo, or LevelLimit. On the currently proven Client Type155 path, these 146 records are skipped before the recursive ownership predicate and cannot contribute to Type155 achievedPoint.

### Boundary / implication

- Confirmed for this Client Type155 calculation: the 146 Type101 records do not enter the qualifying Emblem vector because their lookup key has no ItemDescEx row.
- Not established: whether those Type101 Emblems are displayed/acquired through a separate Client path, another resource tree, or another server data source. This finding must not be generalized to every Emblem UI or acquisition behavior.
- Implementation consequence: a Server Type155 mirror must reproduce the Client's ItemDescEx lookup + Type-3 + linked-descriptor gate. It must not add the 146 Type101 rows by looking only at tblEmblemUserInfo ownership, Emblem acquisition records, or auxiliary item tables.

Disassembly slice: 0x14104B110–0x14104B34F; key read at 0x14104B1A2; ItemDescEx descriptor type check at 0x14104B1FA; linked +0xB0 check at 0x14104B200–0x14104B20A; recursive predicate call at 0x14104B210; append occurs only after predicate success at 0x14104B21D onward. Verification: static disassembly plus user-supplied SQL metadata/results. No production source, SQL, build, DB runtime, or live Client behavior changed/tested.


## 38. Full Emblem catalog gate: only the 305 ItemDescEx matches can reach the Type-3 check (2026-12-19)

The user's live SQL aggregate over all 1,420 tblEmblemInfo rows returned:

- total Emblem rows: 1,420
- exactly one matching tblAvatarItemDescEx row by Emblem fdItemNum -> ItemDescEx fdNum: 305
- no ItemDescEx match: 1,115
- duplicate ItemDescEx matches: 0

Of the 1,115 rows without ItemDescEx, 969 have a row in base tblAvatarItemDesc and 146 have no base row either. The later Type101-specific query confirmed that those 146 Type101 rows also have no match in Temp, Attr, Comment, RealTimeInfo, or LevelLimit.

Combining this DB result with the Client helper disassembly (§37) gives a stricter conclusion than the Type101-only observation: **all 1,115 Emblem rows without ItemDescEx are skipped by the current Client Type155 enumerator**, even when a same-number Base ItemDesc exists. The helper does not fall back to the base ItemDesc tree when its ItemDescEx lookup misses. The 969 Base ItemDesc matches therefore do not make those Emblems Type155 candidates.

The 305 exact ItemDescEx matches are only the upper-bound candidate set. They still must pass the Client's next checks: the resolved virtual ItemDesc record must be Type 3, its +0xB0 linked descriptor must be non-null, and the recursive predicate must return true. No count of successful candidates or achievedPoint can be derived from 305 alone.

### Next exact DB validation

Use the following read-only query to measure the ItemDescEx Type-3 and linked-descriptor gates for the 305 matches. It deliberately pre-aggregates ItemDescEx by fdNum so duplicate keys cannot multiply Emblem rows:

```sql
SELECT
    e.fdType AS emblemType,
    COUNT(*) AS matchedEmblemRows,
    SUM(CASE WHEN x.matchCount = 1 THEN 1 ELSE 0 END) AS uniqueItemExRows,
    SUM(CASE WHEN v.fdItemNum IS NOT NULL AND v.fdType = 3 THEN 1 ELSE 0 END) AS virtualType3Rows,
    SUM(CASE WHEN s.fdItemNum IS NOT NULL THEN 1 ELSE 0 END) AS supplyDescriptorRows
FROM tblEmblemInfo e
JOIN (
    SELECT fdNum, COUNT(*) AS matchCount,
           MAX(fdVirtualItemDescNum) AS virtualNum,
           MAX(fdSupplyItemDescNum) AS supplyNum
    FROM tblAvatarItemDescEx
    GROUP BY fdNum
) x ON x.fdNum = e.fdItemNum AND x.matchCount = 1
LEFT JOIN tblAvatarItemDesc v ON v.fdItemNum = x.virtualNum
LEFT JOIN tblAvatarItemDesc s ON s.fdItemNum = x.supplyNum
GROUP BY e.fdType
ORDER BY e.fdType;
```

Note: `MAX` is safe here only after `matchCount=1`; the query is diagnostic and does not yet validate the Client's exact runtime tree collision behavior or recursive ownership result. It checks virtual descriptor type and supply-row existence, not the full recursive predicate.

Verification: user-supplied live aggregate results plus fresh static disassembly of the exact R188607 Client. No production source, SQL, build, DB runtime, or live Client behavior changed/tested.


## 39. Live DB result — Emblem Type 102 descriptor gate (2026-12-19)

The user executed the §38 grouped aggregate for Emblem Type 102. Result columns were:

| emblemType | matchedEmblemRows | uniqueItemExRows | virtualType3Rows | supplyDescriptorRows |
|---:|---:|---:|---:|---:|
| 102 | 305 | 305 | 261 | 305 |

Interpretation:
- All 305 Type 102 Emblem rows in this result have exactly one `tblAvatarItemDescEx.fdNum` match.
- 261 of those rows resolve to an existing virtual base descriptor whose `fdType = 3`.
- All 305 have an existing supply descriptor row according to the query's `s.fdItemNum IS NOT NULL` test.
- The remaining 44 are **not yet classified**: the aggregate's `virtualType3Rows` combines missing virtual rows and existing virtual rows with a non-3 `fdType`. Do not label all 44 as malformed or as definitely skipped until that split is queried.
- Even the 261 Type-3 rows are only candidates: Client helper `0x14104B110` also requires a non-null ItemDescEx `+0xB0` link and a positive recursive ownership result.

Next diagnostic query groups Type 102 by `MISSING_VIRTUAL`, `TYPE_3`, or `OTHER_TYPE_n`; it is recorded in the continuation chat. No Server code or SQL was changed based on this aggregate.

Verification: user-supplied live DB query result; no Server build or live Client verification.

## 40. Live DB result — Type 102 Type-4 virtual descriptors (2026-12-19)

The user classified all 305 Type-102 Emblem rows after the §39 aggregate. Result:

| Virtual descriptor status | Rows |
|---|---:|
| `fdType = 3` | 261 |
| `fdType = 4` | 44 |
| Missing virtual descriptor | 0 |
| **Total** | **305** |

Interpretation:
- The 44 rows are not missing virtual descriptors; they resolve to base descriptors with `fdType = 4`.
- They must not be discarded merely because they are not Type 3. The Client recursive predicate `0x140CB7B10` has a Type-4 branch that traverses child descriptors in the `[+0xD0, +0xD8)` range and only treats a recursive child result as successful when child byte `+0x56 == 0`.
- The existing aggregate only establishes the virtual descriptor type. It does not establish child count, child descriptor links, recursive success, or the final Emblem ownership result for these 44 rows.
- The Client Emblem enumerator's outer ItemDescEx gate still requires its resolved ItemDescEx descriptor type check and non-null `+0xB0` link. Confirm the exact object/descriptor layer for the Type-4 rows before translating the child traversal into SQL; do not assume the base virtual row's `fdType=4` alone proves the outer gate.

Next proof: inspect the 44 exact Emblem keys, ItemDescEx virtual/supply descriptor numbers, and the Type-4 descriptor child representation in the active R188607 schema/resource. Then map each child through the same recursive evaluator and child `+0x56 == 0` rule. No Server code or SQL was changed from this aggregate.

Verification: user-supplied live DB query result; no build or live Client test.

## 41. Server Type-4 catalog representation is not yet the Client recursive child graph (2026-12-19)

Current branch source `AgentServer/AgentServer.Holders/ItemHolder.cs` (blob `672927467194adac3992a1f4d83627efb2769574`) was inspected.

Confirmed in `ItemHolder.LoadItemInfo()`:
- `usp_getItemDescNum` rows populate `ItemDataFromDatabase`, including `m_iType` and `m_iSupplyItemDescNum`.
- For `m_iType == 4`, the loader appends the single `m_iSupplyItemDescNum` value to `m_packageItemNums`.
- Type 4 is also included in `ItemPCKDict` population alongside types 1 and 2.
- This is a Server catalog/package representation. The inspected method does not construct a recursive child collection corresponding to Client descriptor object range `[+0xD0,+0xD8)` or expose the Client child flag byte `+0x56`.

Boundary:
- Do not equate `m_packageItemNums` with the Client Type-4 recursive child vector without proving the SQL/resource producer, child ordering, and the `+0x56 == 0` filter semantics.
- Do not assume the one `m_iSupplyItemDescNum` entry is the complete child list.
- The 44 Type-102 `fdType=4` rows remain unresolved candidates. The Client recursive branch is confirmed, but the Server-side child graph source and exact mapping are not.

Next source/DB proof: inspect the exact `usp_getItemDescNum` projection and its joins for Type-4 rows, plus any authoritative package/child relation used by the R188607 Client resource. Then compare those child descriptors to the Client recursive branch on representative Type-102 rows. No production behavior was changed.

Verification: GitHub source inspection only; no SQL runtime, build, or live Client test.

## 42. Client Type-4 child graph is assembled from the ItemDescEx resource path (2026-12-19)

Fresh static analysis of the exact uploaded R188607 Client binary (SHA-256 `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`) narrows the missing Type-4 source:

- The binary contains the resource path `script\\ClientItemInfo\\tblAvatarItemDescEx.txt`; its address is `0x141D87220`, referenced by the resource-path construction code at `0x141908387`.
- The ItemDescEx parsing/processing path around `0x140CC0C E6–0x140CC0F88` branches on descriptor type at object `+0x20). The Type-4 branch checks a child-count/value at descriptor `+0x4C`, processes the corresponding parsed child-key sequence, and appends it to the descriptor's vector at `+0xD0`; a second vector at `+0xE8` is also initialized/processed. The parent Type-4 path also examines auxiliary data at `+0x138`; if its nested descriptor is not type 1 it emits `CClientItemList::_loadItemDescEx itemType != 1 ItemNum=[%d]`.
- Helper `0x140CBF000`, called from `0x1415D2AB7`, walks 16-byte child-reference records. It uses the first DWORD as a key into the ItemDescEx descriptor tree, and carries the record's bytes at offsets `+4` and `+5` plus DWORD `+8` into the constructed child/index record (observed stores include descriptor offsets `+0x57`, `+0x58`, and `+0x98`). This is a concrete Client-side child-reference/index construction path, not evidence that the Server's single `supplyItemDescNum` is equivalent.
- The recursive ownership predicate's child filter remains byte `+0x56 == 0`. The builder code above writes adjacent bytes `+0x57` and `+0x58`, not `+0x56`; therefore the origin/meaning of the filter byte is still unresolved and must not be inferred from those two copied bytes.

Implication: the Client Type-4 graph is backed by the `tblAvatarItemDescEx.txt` resource processing path and a multi-record child-reference/index builder. The current Server catalog loader does not expose that graph. This materially strengthens the case that `m_packageItemNums` is not a safe substitute, but does not yet provide a complete text-column-to-runtime-field mapping or prove the relationship between every Type-102 virtual descriptor and its resource row.

Next: recover the exact `tblAvatarItemDescEx.txt` token-to-field crosswalk for the child-reference list and the origin of child byte `+0x56`; then compare a representative subset of the 44 Type-102 Type-4 Emblems against the Client resource records. Keep production implementation blocked until those mappings and the Server-side data source are proven.

Verification: static disassembly of the uploaded binary only. No SQL runtime, Server build, production code change, or live Client test.


## 43. Recursive child filter byte +0x56 is a resource boolean parsed from column index 20 (2026-12-19)

The previously unresolved origin of the Client recursive predicate's child byte `+0x56` is now identified in the R188607 binary.

- In the descriptor resource parser around `0x140CC2200–0x140CC245F`, the parser processes positional field index `0x14` (20) and writes the result of a string comparison to descriptor byte `[r14 + 0x56]` at `0x140CC23BF`.
- The compared literal is at VA `0x141CEABB0`; PE section mapping resolves it to the ASCII string `TRUE`.
- The generated byte is therefore a boolean: token value exactly equal to `TRUE` sets `+0x56 = 1`; other values set it to 0 (subject to the parser's normal token/string handling).
- The recursive ownership predicate's Type-4 child loop tests this same descriptor byte and only evaluates the child as eligible when `+0x56 == 0`. Thus the Client explicitly excludes children whose resource field at positional column index 20 is `TRUE` from that recursive success path.
- This field is distinct from the child-reference metadata copied by helper `0x140CBF000` into descriptor offsets `+0x57`, `+0x58`, and `+0x98`. Those adjacent fields do not define the filter.

What is still unknown: the human-readable column name for positional index 20 in `script/ClientItemInfo/tblAvatarItemDescEx.txt`. The binary proves the position and boolean token semantics, but the header/field-name mapping is not embedded at the comparison site. Do not invent a column name. The Server SQL schema currently exposed in this repo does not provide the full text-resource positional header or the complete child-reference rows.

Next: obtain the exact R188607 `tblAvatarItemDescEx.txt` resource/header (or a matching authoritative schema) and map positional column 20 by name; then reconstruct the child rows for representative Type-102 Emblems and compare them to the 44 Type-4 candidates. No production code or SQL changed.

Verification: static disassembly of uploaded binary SHA-256 `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`; literal bytes verified through PE section mapping. No SQL runtime, build, or live Client test.


## 44. Correction: +0x56 TRUE flag belongs to base tblAvatarItemDesc, not ItemDescEx (2026-12-19)

A direct re-disassembly of the uploaded R188607 executable corrected the attribution made in §43.

- The parser at `0x140CC2200–0x140CC2463` is part of the base ItemDesc row parser, not the ItemDescEx parser. Its surrounding field sequence writes DWORDs into base descriptor offsets `+0x14,+0x18,+0x48,+0x4C,+0x50` and boolean bytes `+0x54,+0x55,+0x56,+0x60`.
- At `0x140CC2367` it selects positional token index `0x14` (20); at `0x140CC23BF` it writes the result of comparing that token to the literal at `0x141CEABB0` into descriptor byte `+0x56`. The literal resolves to ASCII `TRUE`; the `sete` means exact string equality produces byte 1.
- The base resource is `script/ClientItemInfo/tblAvatarItemDesc.txt` (resource-path evidence around VA `0x141D86680`; parser/loader path around `0x140CC3430`). It is **not** `tblAvatarItemDescEx.txt`.
- The ItemDescEx resource has a separate six-column header: `fdNum,fdVirtualItemDescNum,fdSupplyItemDescNum,fdHasExpireTime,fdExpireMinute,fdCount`. Therefore §43's statement that column index 20 belongs to ItemDescEx is withdrawn. Do not use that attribution.
- The recursive Type-4 child evaluator still tests the resolved base descriptor's byte `+0x56 == 0`; the boolean is therefore sourced from the base ItemDesc resource row attached to that child, not from the 6-column ItemDescEx row.

What remains open: the human-readable field name at positional index 20 in the exact R188607 `tblAvatarItemDesc.txt` header. The resource path and positional index are proven, but the target Client resource/header has not been recovered in this work session. Do not infer the field name from SQL column names or from a different Client revision.

Next: recover the exact R188607 base ItemDesc resource/header; map index 20 by name; then use the already-proven ItemDescEx virtual/supply keys to retrieve the corresponding base rows for representative Type-102 Type-4 children. No production code or SQL changed.

Verification: direct `llvm-objdump` disassembly of uploaded binary SHA-256 `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`; ASCII literal verified from PE image. Static analysis only; no DB runtime, build, or live Client test.

## 45. Corrected Type155 Emblem dispatch: Type 4 is routed into recursive evaluation (2026-12-21)

The previous §§38–41 correctly established the Type-102 data split (305 exact ItemDescEx matches; 261 virtual Type-3 descriptors; 44 virtual Type-4 descriptors), but their interpretation of the Client's outer Type-3 gate was incomplete. Fresh direct disassembly of the exact R188607 executable corrects that boundary.

### Client control flow

At 0x14104B1FA–0x14104B210, the Type155 Emblem enumerator reads the resolved ItemDescEx descriptor from the tree payload (+0x28), then compares its type at +0x20:

- Type 3: follow +0xB0; skip only if that linked descriptor pointer is null; otherwise call the recursive predicate with the linked descriptor.
- Not Type 3: call the recursive predicate with the original resolved descriptor pointer. This includes Type 4.

The recursive predicate 0x140CB7B10 handles Type 4 directly by traversing the descriptor child vector [+0xD0,+0xD8). A recursive child success is accepted by the Type-4 parent only when the child's base descriptor byte +0x56 is zero. The Type-4 branch is an independent path and returns its own result.

### Reinterpreting the supplied Type-102 aggregate

| Virtual descriptor type | Rows | Client route |
|---|---:|---|
| Type 3 | 261 | Requires a non-null +0xB0 link before recursive evaluation |
| Type 4 | 44 | Passed directly to the Type-4 recursive child evaluator |
| **Total matched ItemDescEx candidates** | **305** | Upper-bound candidate population, not final owned-Emblem count |

Therefore the 44 Type-4 rows must **not** be classified as skipped solely because they are not Type 3. Conversely, the 305 rows still do not establish how many Emblems pass: Type-3 links, Type-4 child vectors, child +0x56 filtering, any applicable non-Type-4 +0x138 branch, and per-character inventory/count rules remain relevant.

### Implementation boundary retained

The current Server's ItemHolder still models Type 4 by adding one supply descriptor to m_packageItemNums. That is not proven equivalent to the Client's recursive child vector at +0xD0. The non-Type-4 +0x138 auxiliary registry is also separate from the PC Room (+0xE78) and KeepItemList (+0xE88) fallback sets, and its Server producer has not been identified. No Type155 production evaluator should use the current one-item Type-4 package list as a substitute for the Client graph.

This section supersedes only the prior implication that Type-4 Emblems are excluded by the Type-3 +0xB0 gate. It does not change the supplied SQL counts or close the remaining recursive-resource mapping.

Evidence: uploaded R188607 Client SHA-256 9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4; direct disassembly of 0x14104B1FA–0x14104B210 and 0x140CB7B10; user-supplied live Type-102 aggregate in §§39–40. No production C#, SQL, build, DB runtime, or live Client test was performed in this correction.

## 46. Existing Server mission-kind-15 load and Type155 update trust boundary (2026-12-21)

The current Server already has a general user-mission load path that includes mission kind 15; a separate Type155-specific mission loader is not required on the evidence currently available.

### Existing load path

- Client request handler Mission.Handle_GetUserMissionInfo calls mission_GetMissionUserInfo and then serializes GetUserMissionInfo_ACK.
- mission_GetMissionUserInfo executes usp_mission_GetMissionUserInfo and places returned missions into User.Mission.MissionInfo for every mission kind other than 3 (daily) and 9 (optional). Thus kind 15 is included when returned by the live procedure.
- It then calls mission_GetMissionUserConditionInfo, which executes usp_mission_GetMissionUserConditionInfo and hydrates persisted condition rows into User.Mission.MissionInfo when the corresponding mission number is present.
- mission_AddUserMissionList, used by Handle_AddChallengingMission, also initializes zero-valued state for each accumulative condition when a challenge is successfully added.
- The one-argument MissionHolder.optional_collectionMission_Load(Account) overload added in commit 0ce9e792 is a separate kind-11 collection mission loader. It must not be mistaken for the kind-15 mission loader.

### Existing update path

Mission.Handle_UpdateMission reads kind, mission number, condition count and condition/value pairs. It validates the submitted condition IDs against the loaded static ConditionInfo catalogue, then calls MissionHolder.UpdateByCondition. The current kind-15 branch has a server-derived recalculation for Type 154 only; Type 155 still follows the generic submitted-value path. The current SQL update procedure persists values returned by that handler.

This yields two concrete implementation guardrails:

1. Do not add a second mission-kind-15 loading path unless live DB evidence shows the existing procedure omits the relevant mission.
2. When the Type155 evaluator is complete, integrate it in the existing kind-15 update branch before persistence, using mission/condition definition type 155 to select the server calculation. Do not change the generic condition wire schema or use Emblem acquisition ACKs as the Type155 count.

### Initialization edge that remains to verify

mission_GetMissionUserConditionInfo loads persisted rows for User.Mission missions but does not create missing zero-valued accumulative condition entries for all kinds in the same way the DailyMission loop does. mission_AddUserMissionList initializes accumulative state when a challenge is added. Whether mission 23769 / condition 62333 is already persisted/initialized for existing accounts depends on the active R188607 procedure/data path and must be checked before treating a missing in-memory state as a Client packet error. The Type155 computation itself should return a deterministic value independent of whether a zero row existed before loading.

### Separate Emblem acquisition path

Mission.Handle_AcquireEmblem calls usp_emblem_AcquireEmblem and sends AcquireEmblem_ACK. This is an acquisition mutation/ACK path, not evidence that Type155's descriptor-backed owned-Emblem count should read tblEmblemUserInfo or use the acquisition procedure's return value.

Evidence: current branch AgentServer/AgentServer.Packet/Mission.cs (mission load/update/acquisition handlers), MissionHolder.cs (kind-15 Type154-only server recomputation), and the existing Type155 Client disassembly. Source inspection only; no live procedure execution, DB mutation, build, or live Client test in this evidence update.

## 47. Emblem 155 confirms fdItemNum-to-ItemDescEx key bridge (2026-12-21)

A direct read of the R188607 Client resources resolves the Emblem record member used by Type155.

### Resource values

`script/mission/tblEmblemInfo.txt` row `fdNum=155` has:
- `fdItemNum=41013`
- `fdFarmItemNum=41014`

The Client EmblemInfo record layout maps parser token index 11 to byte offset `+0x3C`; the Type155 enumerator reads this member at `0x14104B1A2` and uses it as the lookup key into the ItemDescEx descriptor tree at `0x14298A300`.

`script/clientiteminfo/tblavataritemdescex.txt` contains these exact rows:

| fdNum | fdVirtualItemDescNum | fdSupplyItemDescNum | fdHasExpireTime | fdExpireMinute | fdCount |
|---:|---:|---:|---|---:|---:|
| 41013 | 76183 | 76177 | false | 0 | 100 |
| 41014 | 76185 | 76184 | false | 0 | 1 |

Therefore, for Type155 Emblem enumeration, the key is **Emblem `fdItemNum` (41013)**. The `fdFarmItemNum` (41014) resolves to a separate ItemDescEx row and is not the key read at Emblem record `+0x3C`. This confirms the existing live SQL bridge `tblEmblemInfo.fdItemNum -> tblAvatarItemDescEx.fdNum`; it also prevents accidentally counting the farm reward descriptor as the Emblem's Type155 descriptor.

### What this establishes and what it does not

- Established: the Type155 Emblem record's `+0x3C` member is `fdItemNum`; Emblem 155 resolves to ItemDescEx `fdNum=41013`, virtual descriptor 76183, supply descriptor 76177.
- Not established: whether virtual descriptor 76183 is Type 3 or Type 4 in the exact Client resource snapshot, its complete Type-4 child vector if applicable, or whether its recursive ownership predicate returns true.
- The Research repository's Emblem resource reports 372 rows with `fdType=102`, while the user's active DB aggregate recorded 305 Type-102 rows. Do not merge these counts: they come from different sources/snapshots. The per-row Emblem 155 key bridge above matches, but this does not reconcile catalog-wide dataset differences.

Evidence: `tblEmblemInfo.txt` Research blob `a4a0a507f4f5c273006143832a92ee942dcaed91`; `tblAvatarItemDescEx.txt` Research blob `fc51cef7123a7fdd398a7faf2b7c05a3e6ae8b92`; uploaded Client SHA-256 `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`; user-supplied live SQL result recorded in §33. No production code, SQL, build, DB runtime, or live Client test was changed/performed by this documentation update.


## 48. fdVirtualItemDescNum is the recursive edge; fdSupplyItemDescNum is a distinct scalar

Direct Client loader tracing resolves a critical ambiguity in the Type155 server mapping.

`CClientItemList::_loadItemDescEx` consumes `script\\ClientItemInfo\\tblAvatarItemDescEx.txt`. For each row, `fdNum` selects the current descriptor and `fdVirtualItemDescNum` selects the related descriptor:

| Current descriptor type | Client relation created from `fdVirtualItemDescNum` |
|---|---|
| Type 4 | Target pointer appended to parent `+0xD0`; parent appended to target reverse vector `+0xE8` |
| Non-Type-4 | First target pointer stored in parent `+0xB0`; parent appended to target reverse vector `+0xB8` |

The third column `fdSupplyItemDescNum` is parsed as a scalar at descriptor `+0x90`; it is not the `+0xD0` pointer target. The fourth column `fdHasExpireTime` is parsed into byte `+0x8A`.

For Emblem 155, `fdItemNum=41013` resolves the ItemDescEx row `41013,76183,76177,false,0,100`. The Client's virtual descriptor relationship is therefore `41013 -> 76183`; `76177` is the separate supply descriptor. The Server's `ItemHolder.LoadItemInfo()` reads `supplyItemDescNum` into `m_iSupplyItemDescNum` and adds it to `m_packageItemNums` for Type 4, so this list alone cannot reproduce the Client Type-4 child graph.

Implementation consequence: the next Server change should model the ItemDescEx virtual edges separately from supply/package items, preserving multiple rows/edges per current `fdNum`. Do not route Type155 recursion through `m_packageItemNums` as a substitute. The live DB's exact `fdNum` multiplicity and the target Type/character/position/kind gates must be validated before a production evaluator is added.

Evidence: uploaded Client SHA-256 `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`; disassembly `0x141908387`, `0x140CE5200`, `0x140CC02E0`, `0x140CC0E8F–0x140CC0FC2`; R188607 table schema snapshot; Server `ItemHolder.cs` lines 58–93.

## 48. Current Server Farm and FarmCraft sources map to distinct Type155 +0x138 branches (2026-12-21)

The corrected Client disassembly in recursive trace §121 identifies two independently keyed auxiliary-state paths. Both have current Server-side source code, but they are not interchangeable.

### Non-0x438 branch — Farm item list

The Client's auxiliary +0x00 tree is cleared by its Farm GetFarmItemList Begin callback, populated by its OK callback from 32-byte records, and marked ready by its All callback. Type155 scans those tree records and compares node +0x30 (source record +0x08 low DWORD) with the current descriptor ItemNum.

The current AgentServer implementation already provides the matching data and wire row:
- `FarmHandle.Handle_GetFarmItemList` calls `usp_Farm_GetFarmItemList` and maps the result fields to `FarmItem` (FarmItemID, ItemDescNum, Exp, View, ExpireDateTime).
- `FarmItemList` serializes each row as Int64 FarmItemID, Int32 ItemDescNum, Int32 Exp, Int32 View, Int32 constant, Int64 ExpireDateTime — 32 bytes.
- The Client field it tests at source offset +0x08 is therefore the serialized `ItemDescNum` value, compared directly with descriptor ItemNum.

Thus the non-0x438 Type155 +0x138 path does not require a new SQL table or an Emblem-specific ownership record. It needs the Farm item list's descriptor-number membership semantics and the Client's readiness/response lifecycle preserved. The current Server read and packet serializer exist; their live stored-procedure body/runtime values were not executed during this pass.

### 0x438 branch — FarmCraft ItemKind map

The Client's auxiliary +0x30 tree is written by `OnRecvFarmCraft_GetUserItemInfo` and `OnRecvFarmCraft_UpdateUserItemInfo`; these callbacks invoke the same `0x14128B8D0` accessor as Type155 and update the same +0x30 member. Type155 checks membership of the linked Base ItemDesc byte +0x04 in this byte-keyed map.

The current RoomServer code already reads and sends the FarmCraft snapshot through `usp_FarmCraft_GetCurrentFarmItemInfo` and `GetCurrentMapFarmCraftItem` (FarmCraft protocol sub-op 0), with each row containing ItemKind, TotalCount, and UsedCount. An AgentServer serializer `GetCurrentMapFarmCraftItem_ShopBuy` also exists for sub-op 1 and writes the same fields for one updated ItemKind. The exact caller wiring of that incremental sender was not established in this source pass, so do not mark incremental refresh parity as verified yet.

### Implication

The two Type155 auxiliary lookups can use current Server Farm/FarmCraft data contracts as their input sources. The next implementation audit should confirm whether the initial FarmCraft snapshot is sent before any Type155 update that may need it, and whether sub-op 1 updates the map after FarmCraft item changes. Do not create new tables, copy 2021 schema, or substitute FarmCraft ItemKind count values for Avatar inventory.

Evidence: current branch `AgentServer/AgentServer.Packet/FarmHandle.cs`, `AgentServer/AgentServer.Packet.Send/FarmItemList.cs`, `AgentServer/AgentServer.Packet/FarmRoomHandle.cs`, `AgentServer/AgentServer.Packet.Send/GetCurrentMapFarmCraftItem_ShopBuy.cs`, `RoomServer/RoomServer.Packet/FarmRoomHandle.cs`, `RoomServer/RoomServer.Packet.Send/GetCurrentMapFarmCraftItem.cs`, and recursive Client trace §121. Source review only; no SQL procedure execution, build, or live Client test was performed.

## 49. Server FarmCraft snapshot lifecycle correction (2026-12-21)

The Type155 +0x138 branch tagged 0x438 consults the Client FarmCraft ItemKind map at auxiliary manager +0x30. Section 48 identified its current data contract but found that RoomServer sent an empty FarmCraft item list on Farm entry and did not refresh the list after a map save.

### Source changes on the current branch

- RoomServer/RoomServer.Packet/FarmHandle.cs: four private/public Farm create/join paths that previously sent new List<FarmCraftMapItem>() now call FarmRoomHandle.GetCurrentMapFarmCraftItemInfo(FarmUniqueNum,-1) and serialize the DB-backed result through the existing GetCurrentMapFarmCraftItem sub-op-0 packet.
- RoomServer/RoomServer.Packet/FarmRoomHandle.cs: after usp_FarmCraft_ModifyFarmMapInfo succeeds and updated compressed map data has been broadcast, the handler reloads the current FarmCraft ItemKind rows and broadcasts a complete GetCurrentMapFarmCraftItem snapshot to all players in the Farm room.
- Handle_ChangeFarmMapTypeBySlot_New already used the same query/snapshot path and was left intact.

No new SQL, table, column, opcode, or packet format was added. The implementation reuses usp_FarmCraft_GetCurrentFarmItemInfo and the existing snapshot serializer.

### Acceptance

Added tools/tests/type155_farmcraft_snapshot_lifecycle_acceptance.js and inserted it into the manual R187237 Room compatibility workflow. A source-level verification against the latest branch passed all 7 assertions covering the four entry callsites, removal of empty snapshots, the existing map-type-switch path, post-save snapshot refresh ordering, room-wide broadcast, and the existing wire fields.

Build/runtime status: the workflow is manual (workflow_dispatch) and was not run in this increment. No Windows MSBuild result, live procedure execution, SQL migration, packet capture, or live Client result is claimed. The single-row sub-op-1 AgentServer serializer still has no confirmed caller in the source paths audited; this increment relies on the full snapshot path and does not wire speculative incremental updates.

Source commits: 8c6eafd69095b8a70e8bc450523f6c1b804d2cb6 (Farm entry), cf9e7eb342592430718b2bc2d7b2d12201a49085 (formatting), 16b3080e55bdb40985e2c4cbf776ae2969e7497a (map-save refresh), db2751492eba2b012e5dbbd019eb5d69f8a29721 (acceptance test), fc266c10471ebe2c6ce5e3646ac010c1ca2a039b (manual workflow integration).

## 50. Correction: ItemDescEx is not the Type155 enumerator's initial lookup tree (2026-12-21)

A fresh direct disassembly of the exact R188607 executable changes the interpretation of the live Emblem/ItemDescEx aggregates in §§37–40 and the outer-gate description in §45.

### Client's actual initial lookup

Type155 enumerator 0x14104B110 reads EmblemInfo record +0x3C (the Client resource field fdItemNum) at 0x14104B1A2. At 0x14104B1A6 it searches RB-tree root 0x14298A300. This root is the Base ItemDesc manager's +0x20 tree: accessor 0x140031CD0 returns manager object 0x14298A2E0, and the manager's tree member resolves to 0x14298A300. The lookup key is therefore the Emblem fdItemNum in the Base ItemDesc tree.

After finding the Base ItemDesc payload, the enumerator checks that descriptor's type at +0x20:
- Type 3: follow the Base ItemDesc descriptor's +0xB0 linked pointer; skip the Emblem only if that link is null; otherwise pass the linked descriptor to recursive predicate 0x140CB7B10.
- Any type other than 3: pass the original Base ItemDesc descriptor directly to recursive predicate 0x140CB7B10.
- Missing initial Base ItemDesc tree key: skip before recursion.

This is not a Type-3 test on an ItemDescEx tree payload. ItemDescEx participates earlier during Client resource loading by constructing the Base ItemDesc relation graph: fdVirtualItemDescNum is the related descriptor pointer used for the non-Type-4 +0xB0 relation and Type-4 +0xD0 child vector; fdSupplyItemDescNum is the separate scalar at +0x90.

### Reinterpretation of the live DB counts

The user's active DB aggregate (1,420 Emblems; 305 unique ItemDescEx fdNum matches; 1,115 without an ItemDescEx match; zero duplicate matches in that result) remains valid as a census of ItemDescEx relation rows. It does **not** establish that only 305 Emblems enter Type155.

- Of the 1,115 rows without ItemDescEx, 969 have a Base ItemDesc row. These cannot be classified as automatically skipped: a non-Type-3 Base ItemDesc is sent directly into the recursive predicate, while a Type-3 parent needs its +0xB0 relation and will fail that gate if the link is null. A Type-4 parent also requires its Client child vector to be built for its recursive branch to succeed.
- The 146 Emblem rows previously checked as absent from both Base ItemDesc and ItemDescEx (and the five named auxiliary descriptor tables) remain excluded from this enumerator because their initial Base ItemDesc lookup misses. This specific 146-row result is not generalized to all Type101 Emblem behavior.
- The 261 Type-3 / 44 Type-4 result from the prior ItemDescEx join classifies the Base ItemDesc reached through fdVirtualItemDescNum for those matched rows. It does not give the parent Base ItemDesc type at Emblem fdItemNum, which is the first type comparison in the Type155 enumerator.

### Required query boundary

Before implementing the authoritative Emblem catalog list, measure the active DB's Base ItemDesc parent type for every `tblEmblemInfo.fdItemNum`, then separately measure ItemDescEx relation cardinality and the linked target type. The ItemDescEx table's current DDL does not make fdNum unique, so the diagnostic must count matches and label ambiguous keys instead of picking one row. Do not use the 305 ItemDescEx match count as the total Type155 candidate count.

This correction supersedes the lookup-tree and missing-ItemDescEx skip interpretations in §§37–38 and the object-layer wording in §45. It does not invalidate the Emblem155 field identity or row bridge in §47: Emblem 155 still reads fdItemNum=41013 as its initial Base ItemDesc key, and its ItemDescEx row 41013 -> virtual 76183 / supply 76177 remains the loader relation for that descriptor.

Evidence: uploaded R188607 Client SHA-256 9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4; Type155 enumerator 0x14104B110–0x14104B34F; Base ItemDesc manager accessor 0x140031CD0 and manager tree root 0x14298A300; `_loadItemDescEx` relation parser 0x140CC0CEA–0x140CC0F39; user-supplied active DB counts recorded in §§38–40 and resource/SQL bridge in §§33–34, 47. Static disassembly and prior user-supplied DB results only; no active DB query, production source/SQL change, build, or live Client test was performed in this correction.

## 51. Read-only diagnostic to classify the parent Base ItemDesc route separately from ItemDescEx relations

After §50, the missing DB dimension is the type of the **parent** Base ItemDesc at Emblem `fdItemNum`. The prior 261 Type-3 / 44 Type-4 result measured the virtual target descriptor type from ItemDescEx; it did not measure the parent descriptor type compared by the Type155 enumerator.

Run this read-only aggregate in the active R188607 game database. It uses only the known columns `tblEmblemInfo.fdNum/fdType/fdItemNum`, `tblAvatarItemDesc.fdItemNum/fdType`, and `tblAvatarItemDescEx.fdNum`. It counts ItemDescEx relation rows without collapsing multiple `fdNum` rows into one: multiple rows may be intentional child edges for a Type-4 parent and must not be called duplicates automatically.

```sql
SELECT
    q.emblemType,
    q.parentType,
    q.clientParentRoute,
    q.itemExRelationRows,
    COUNT(*) AS emblemRows
FROM (
    SELECT
        e.fdNum AS emblemNum,
        e.fdType AS emblemType,
        b.fdType AS parentType,
        COALESCE(x.relationRows, 0) AS itemExRelationRows,
        CASE
            WHEN b.fdItemNum IS NULL THEN 'MISSING_BASE_ITEMDESC'
            WHEN b.fdType = 3 AND COALESCE(x.relationRows, 0) = 0 THEN 'TYPE3_NO_B0_RELATION'
            WHEN b.fdType = 3 AND x.relationRows = 1 THEN 'TYPE3_SINGLE_B0_RELATION'
            WHEN b.fdType = 3 AND x.relationRows > 1 THEN 'TYPE3_MULTIPLE_RELATIONS_REVIEW_ORDER'
            WHEN b.fdType = 4 AND COALESCE(x.relationRows, 0) = 0 THEN 'TYPE4_EMPTY_CHILD_VECTOR'
            WHEN b.fdType = 4 THEN 'TYPE4_CHILD_VECTOR_ROWS'
            ELSE CONCAT('DIRECT_BASE_TYPE_', b.fdType)
        END AS clientParentRoute
    FROM tblEmblemInfo AS e
    LEFT JOIN tblAvatarItemDesc AS b
        ON b.fdItemNum = e.fdItemNum
    LEFT JOIN (
        SELECT fdNum, COUNT(*) AS relationRows
        FROM tblAvatarItemDescEx
        GROUP BY fdNum
    ) AS x
        ON x.fdNum = e.fdItemNum
) AS q
GROUP BY q.emblemType, q.parentType, q.clientParentRoute, q.itemExRelationRows
ORDER BY q.emblemType, q.parentType, q.clientParentRoute, q.itemExRelationRows;
```

This query does not calculate ownership or the final Type155 count. It only separates: (1) initial Base ItemDesc lookup missing, (2) Type-3 parent with/without an ItemDescEx relation capable of setting +0xB0, (3) Type-4 parent with/without child-edge rows, and (4) non-Type-3/non-Type-4 parents routed directly to the recursive predicate. For Type-3 rows with more than one relation row, the exact first-link/order behavior must be compared with Client resource order before selecting a linked target. For Type-4 rows, the relationship rows represent child candidates; preserve every target and its Base ItemDesc +0x56 flag.

Once this aggregate is available, run a second narrow detail query for Emblem 155 only to report parent `fdType`, relation count, each `fdVirtualItemDescNum` target and its `fdType`, and the corresponding `fdSupplyItemDescNum`. No Emblem count should be hard-coded to 305 until the parent-route population and recursive graph are reconstructed.

Status: diagnostic prepared but not executed; all live DB counts mentioned in §§33–40 remain user-supplied prior results. No schema or production code changed.

## 52. Type-3 reverse-parent +0xB8 determines the Avatar-cache candidate key (2026-12-21)

The Type155 ownership chain is more specific than a simple `virtual -> supply` lookup. Direct disassembly establishes a bidirectional ItemDesc relation and a character-aware reverse-parent evaluation.

### Resource loader relation

For a non-Type-4 current Base ItemDesc, the ItemDescEx loader resolves the second descriptor key and attaches that target Base ItemDesc pointer at current `+0xB0` if the slot is empty. It appends the current parent descriptor pointer into the target's `+0xB8` reverse-parent vector. For Emblem 155, the relation is parent ItemNum 41013 -> referenced target descriptor 76183; the target keeps the reverse-parent entry for parent 41013.

### Client Type-3 recursive ownership path

Recursive predicate `0x140CB7B10` follows the current descriptor's non-null `+0xB0` pointer and iterates the linked target's `[+0xB8,+0xC0)` reverse-parent candidates (`0x140CB7D72–0x140CB7E41`). The normal inventory path passes each candidate's character WORD at `+0x00` and ItemNum DWORD at `+0x1C` to `0x141288B00`. The loop is OR-style: a single successful candidate returns true.

`0x141288B00` retains the passed candidate ItemNum in `ebx`, resolves it in the Base ItemDesc tree, follows Type-3 `+0xB0` for descriptor gating, and calls the per-character Avatar-cache lookup with the original `ebx` key. It accepts a cache hit only when ItemInfo count at `+0x1A` is greater than zero. A separate auxiliary path is selected when candidate `+0x4C > 0` or candidate WORD `+0x02` is nonzero; this uses `0x14128B280` rather than the normal Avatar cache.

Therefore the SQL supply key must not be substituted for the reverse-parent candidate ItemNum. Emblem 155's candidate key can be the parent descriptor's own ItemNum 41013. The ItemDescEx resource's separate scalar `fdSupplyItemDescNum=76177` is not the value read from candidate `+0x1C` in this ownership call path.

On a normal-cache miss, `0x141288B00` checks the `+0xE70` enable byte and then ORs membership in fallback maps `+0xE78` (PC Room) and `+0xE88` (KeepItemList). These maps are independent of the per-character Avatar cache, and the exact server population sources remain a separate requirement.

Implementation guardrail: a Type155 Server evaluator must retain relation direction, reverse-parent candidate identity, character selector, positive count gate, the alternate auxiliary map, and the two conditional fallback sets. It must not replace this with a scalar `fdSupplyItemDescNum` ownership check or account-wide distinct ItemNum count.

Evidence: R188607 Client SHA-256 `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`; loader `0x140CC0F00–0x140CC0F1D`; predicate `0x140CB7D72–0x140CB7E41`; leaves `0x1412889F0–0x141288A7C`, `0x141288B00–0x141288C52`; current Server `ItemDataFromDatabase.getRealItemNum()` and `ItemHolder.LoadItemInfo()`. Source/disassembly only; no production changes or runtime tests.

## 53. ItemDescEx relation loader added; remaining Client ownership sources are still explicit blockers

The current branch now loads the raw R188607 ItemDescEx relation rows at startup through `ItemHolder.LoadItemDescExRelations()` after the existing Base ItemDesc loader. The query reads exactly:

```sql
SELECT fdNum, fdVirtualItemDescNum, fdSupplyItemDescNum, fdHasExpireTime, fdExpireMinute, fdCount
FROM tblAvatarItemDescEx
ORDER BY fdNum, fdVirtualItemDescNum, fdSupplyItemDescNum;
```

Rows are grouped by `fdNum` into `List<ItemDescExRelationData>`; no key is overwritten and no Type-3 link is chosen at load time. Virtual descriptor IDs and supply descriptor IDs remain separate scalar fields. `ItemDescExRelationsLoaded` indicates whether the read completed; the loader clears partial data and sets the flag false on failure.

Source commits:
- `e77378f0d81fff71270c67fc912f70de0e33e607` — ItemHolder raw relation model/loader.
- `551313027ff2c3e0b6077fa3d9df2b2c3f8f0de5` — source-level acceptance script `tools/tests/type155_itemdesc_ex_relation_loader_acceptance.js`.
- `e92c958bb9228b94cc39ee4794db174822f49b65` — manual workflow hook for the acceptance script.

Post-update source-text checks against the GitHub readback passed 7/7: six relation fields represented, exact SQL projection present, duplicate `fdNum` rows preserved, loader invoked from `LoadItemInfo`, failure path clears/marks unavailable, existing Base ItemDesc fields `showshop`/`notDeleteWhenExpired` are loaded, and the manual workflow includes the new script. This is not execution of the Node script, not a C# build, and not a DB/runtime test; the Windows workflow remains workflow_dispatch-only and was not dispatched.

New Client field mapping from the exact R188607 Base ItemDesc resource:
- token 20 -> `fdShowShop` -> descriptor byte `+0x56`; Type-4 accepts a recursively successful child only when `fdShowShop` is false.
- token 16 -> `fdNotDeleteWhenExpired` -> descriptor DWORD `+0x4C`.
- token 4 -> `fdPosition` -> descriptor WORD `+0x02`; value 200 (`0xC8`) is a separate route/count gate.

The normal Type-3 reverse-parent path now has a sharper server parity target: when candidate `fdNotDeleteWhenExpired` is nonzero or `fdPosition=200`, Client uses character-scoped Avatar cache with ItemNum at candidate `+0x1C`; cache `m_count>0` is required only when `fdNotDeleteWhenExpired` is nonzero or position is 200. Other reverse-parent candidates use the separate auxiliary map at `0x14128B280`. Cache misses then reach the distinct shared fallback sets +0xE78/+0xE88 only when `+0xE70` is clear.

Still blocked: Client callback targets for PC Room and Membership/KeepItemList maps are found, but their exact request registration, wire body, server-side authoritative tables/procedures and lifecycle are not yet proved. Current Server opcodes name `GET_PCROOMITEM_INFO` and `GET_MEMBERSHIPITEM_INFO`, but the active ClientConnection dispatch does not yet route them to dedicated data handlers. No ACK/data provider has been guessed or added. Type155 evaluator is not yet wired to kind15; generic client-supplied progress remains the existing Server behavior.

Next proof sequence: classify Base ItemDesc parent types and relation rows (use §51 SQL), inspect Emblem 155 exact parent/children, then trace PC Room/Membership request/ACK and the authoritative R188607 DB producer for +0xE78/+0xE88. Only after all Client branches and Type-4 child graph are represented should the evaluator be integrated before the existing kind-15 persistence call.
