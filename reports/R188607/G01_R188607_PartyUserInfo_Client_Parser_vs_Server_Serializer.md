# G01 — R188607 PartyUserInfo Client Parser vs Server Serializer

Date: 2026-12-28  
Scope: G01 Lobby Event only  
Client artifact: Library `trgame_unpacked(1).exe`  
Client SHA-256: `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`  
ImageBase: `0x140000000`

## 1. Server files inspected

- `AgentServer/AgentServer.Packet.Send/CompetitionEvent_PartyUserInfo.cs`, blob `e4ed264dbcd25aa5d69afa9f70f2a19069bd8cde`.
- `AgentServer/AgentServer.Packet/CompetitionEventHandle.cs`, blob `b86830822ffa69fa0b026a6ad04ca3d5b6b12d67`.

The handler sends PartyUserInfo on the already-joined path, after a successful PartyJoin, in the standalone PartyUserInfo request handler, and during login replay for accounts with a positive effective PartyType. No duplicate handler is needed.

## 2. Client parser entry and common header

Disassembly at Client VA `0x14079CC00` shows the success parser reads:

| Relative body offset | Width | Meaning established by use |
|---:|---:|---|
| 0 | 4 | status/result; nonzero branches to failure callback |
| 4 | 2 | PartyType, written to manager +0x9788 |
| 6 | 2 | SubPartyType, written to manager +0x978A |
| 8 | 4 | first top-level record count |

The parser then processes a nested first collection. It is not a flat fixed-width array of five 32-bit values.

## 3. First collection shape observed in disassembly

For each first-level record, the parser reads in this order:

1. one-byte eventType/key;
2. one 32-bit value;
3. one 32-bit value;
4. one 32-bit nested-record count;
5. for each nested record, two one-byte values;
6. one additional one-byte value after the nested loop, used in the Client's map/key construction.

After the first top-level collection finishes, the parser reads two further 32-bit values, then a second top-level 32-bit count. This is followed by a second nested collection: each second-level entry starts with a one-byte key and a 32-bit child count, and its child loop consumes pairs of one-byte values. The parser passes both constructed collections, the two footer values and PartyType to an event-manager callback through vtable slot +0x2158.

This describes the read widths/order visible at `0x14079CC00`; semantic names for the nested keys/values and footer fields are not yet proven.

## 4. Current Server serializer shape

Current `CompetitionEvent_PartyUserInfo.cs` writes:

- opcode;
- status Int32 = 0;
- PartyType Int16;
- SubPartyType Int16;
- first count Int32;
- for every `CompetitionPartyUserInfo`: eventType byte, point Int32, accPoint Int32, rewardLevel Int32, ReceivedSeasonPassRewardLevel Int32, trailing Int32 zero;
- one final Int32 zero.

### Empty case

When the first count is zero, the serializer writes three zero Int32 values after the count. This aligns with the Client's subsequent reads of two Int32 footer values and a second top-level count of zero. This is structural parity for the empty branch only; it does not prove callback/UI acceptance.

### Non-empty case

The current flat row is not structurally compatible with the parser's observed first-collection grammar:

- After eventType + point + accPoint, Client expects a nested count DWORD.
- The current serializer puts rewardLevel in that position.
- Client then consumes nested entries as pairs of bytes, followed by one additional byte per first-level record.
- The current serializer instead writes ReceivedSeasonPassRewardLevel as a DWORD and then another DWORD zero.
- The Client subsequently expects two DWORD footer values and a second top-level count, with a separate nested grammar.

Therefore, for non-empty rows, the current serializer's field names/widths do not establish a valid Client wire layout. If rewardLevel is positive, the Client can interpret it as a nested count and consume subsequent bytes as nested records, shifting the remainder of the packet. Do not use the current comments or the apparent five logical fields as proof of compatibility.

## 5. What is and is not concluded

Confirmed:
- PartyUserInfo is dispatched through existing Server paths; it is not a missing-handler issue.
- Client header widths are status DWORD, PartyType WORD, SubPartyType WORD, followed by a DWORD collection count.
- Client parses nested structures and a second collection, not the current flat five-value row.
- Empty serializer branch's three trailing DWORD zeros align with the parser's two footer DWORD reads and second collection count zero.

Not yet proven:
- Semantic names for both nested collection grammars and their key/value bytes.
- Exact meaning and source of the two footer DWORDs.
- Exact database result-set schema needed to populate both Client collections.
- Whether current live users receive non-empty PartyUserInfo data, and whether the current serializer is the direct cause of the Event page/Map blank.
- Client callback/UI success, build status and live runtime behavior.

No Server source, DB row, stored procedure, or Client resource was changed in this investigation. No Release build, deployed DB test, Server startup, or live Client test was performed.

## 6. Next exact investigation

1. Trace Client callback target loaded from manager vtable +0x2158 at `0x14079D1FA–0x14079D247`; identify the expected semantics of the two constructed collections and footer values.
2. Trace the two nested collection builders around `0x14079CD20–0x14079CE21` and `0x14079D070–0x14079D1EE`, including the meaning of the one-byte keys and child pairs.
3. Inspect the deployed `usp_competitionEvent_partyUserInfo` definition and representative result sets. Do not infer the procedure's full result schema from the five C# properties alone.
4. Only after the schema is proven, update the R188607 PartyUserInfo serializer (profile-isolated if shared profile behavior requires it), add source acceptance tests for both empty and populated layouts, and run a consolidated Release build.
5. Separately continue the EventType-34 DB seed work: PartyJoin currently passes `useCompetitionEvent=34`, while the supplied `GameDataCompetitionEventInfo` rows did not contain fdEventType 34. Do not seed PartyType 149 or SubPartyType values without authoritative current Atelier evidence.

Related prior report: `reports/R188607/G01_R188607_PartyJoin_Client_Contract_and_DB_Seed_Requirements.md`.


## 7. Deeper byte-level trace addendum — 2026-12-29

The parser was re-disassembled from the SHA-verified executable with instruction addresses retained. This refines the nested grammar in §3:

### First collection

- Top-level count is a DWORD.
- Each top-level entry begins with a one-byte outer key.
- It then reads two DWORD scalar values.
- It then reads a DWORD child count.
- Each child iteration reads two one-byte values. The Client builds a nested byte-key → byte-value map under the outer one-byte key.
- After the child loop, the outer key and the two DWORD scalar values are inserted into the first collection's Client-side structure.

The two DWORD scalar values are not semantically named by this disassembly alone. Do not label them point/accPoint without tracing the callback/producer.

### Footer and second collection

After the first collection, parser reads two DWORD footer values (at `0x14079CFE6–0x14079D005`) and then a DWORD count for the second collection (`0x14079D048–0x14079D05B`).

Each second-collection entry reads a one-byte outer key, a DWORD child count, then that many pairs of one-byte values. The Client constructs a second outer-key → nested byte-key/byte-value map. The child pair is packed into a 16-bit value when inserted (`0x14079D1C4–0x14079D1CE`).

### Callback call contract

At `0x14079D1FA–0x14079D247`, the parser invokes the function pointer at event-manager vtable offset `+0x2158`. Arguments include PartyType in EDX, pointers to the two DWORD locals captured from the last first-collection entry in R8/R9, the two footer DWORDs in stack arguments at `[rsp+0x20]` and `[rsp+0x28]`, and the second collection object pointer at `[rsp+0x30]`. The first collection object is maintained in the parser's local container and is not obviously passed as a standalone callback argument in this call sequence. The precise semantic names and ownership of these values remain unproven; preserve this distinction rather than guessing from Server property names.

### Consequence for current serializer

Current Server populated-row format (`eventType byte`, `point DWORD`, `accPoint DWORD`, `rewardLevel DWORD`, `ReceivedSeasonPassRewardLevel DWORD`, `zero DWORD`) is still incompatible with the observed byte grammar: Client expects the first DWORD after the two scalar DWORDs to be a child count, then child byte pairs, then the next outer entry. It does not expect two further DWORDs per row. The serializer's final DWORD cannot substitute for the two footer DWORDs plus second-list count in the populated case.

The empty path remains structurally aligned at the byte-count level: first count zero, then two zero footer DWORDs, then second count zero. This remains static layout evidence only.

No callback semantic names, DB columns, PartyType/SubPartyType seed values, or replacement serializer fields are inferred in this addendum. No code, DB, or Client resources were changed; no build or live test was run.

## 8. Exact pending evidence

1. Resolve the concrete event-manager vtable target for slot `+0x2158` in this Client build and inspect the callback's use of the two first-collection DWORDs, two footer DWORDs, and second collection.
2. Find the authoritative Client resource/loader that populates the nested byte maps; search current Atelier resources rather than older 2021–2023 renewal tables.
3. Obtain the live `SHOW CREATE PROCEDURE tr_game_db.usp_competitionEvent_partyUserInfo` and representative result sets. The tracked diagnostic script already includes this statement; no live DB connection is available from this session.
4. Only then map stored-procedure outputs to wire fields and implement/test a corrected populated serializer.

## 9. Server stored-procedure consumer contract and current Atelier cross-check — 2026-12-29

Fetched the full current `AgentServer/AgentServer.Packet/CompetitionEventHandle.cs` from the active branch. Its `competitionEvent_partyUserInfo` method calls `usp_competitionEvent_partyUserInfo` with `userNum` and reads one result set. For each returned row, the Server requires these exact named columns:

- `point` → `CompetitionPartyUserInfo.point` via `Convert.ToInt32`;
- `accPoint` → `CompetitionPartyUserInfo.accPoint` via `Convert.ToInt32`;
- `rewardLevel` → `CompetitionPartyUserInfo.rewardLevel` via `Convert.ToByte`;
- `eventType` → `CompetitionPartyUserInfo.eventType` via `Convert.ToByte`;
- `ReceivedSeasonPassRewardLevel` → same-named byte property via `Convert.ToByte`;
- `SubPartyType` → output variable via `Convert.ToInt32` (overwritten on every returned row; final row wins).

This establishes the Server-side expected result-column names and conversions, but it does not reveal the deployed procedure body, row cardinality, values, or whether the procedure returns more than one logical group. No live DB connection or procedure definition was available in this session. The existing read-only diagnostic script already runs `SHOW CREATE PROCEDURE tr_game_db.usp_competitionEvent_partyUserInfo` and lists relevant schema candidates.

Important serializer implication: the current C# model exposes `rewardLevel` and `ReceivedSeasonPassRewardLevel` as bytes, but the Client parser's first nested collection expects a DWORD child count followed by `rewardLevel` pairs of bytes and one trailing byte per outer entry. The current serializer writes the rewardLevel byte widened to DWORD, then only one ReceivedSeasonPassRewardLevel byte and a DWORD zero. This cannot be treated as a complete nested child-pair list plus footer/second-list framing. Exact source values and intended relationship remain unresolved; do not patch by simply moving fields or inserting zero pairs.

Current Atelier resources were fetched from Research main using lowercase repository paths:

- `script/eventchannel/winter2025/atelier_seasonpassdata.data`: `NewSeasonPassKind=19`, `NewSeasonPassGroup=1`, and a seven-item RewardList. This is a UI configuration anchor, not proof of PartyUserInfo nested map field semantics.
- `script/eventchannel/winter2025/atelier_myateliercollectiondata.data`: `CollectionGroup=23`, one tab with `CollectionType=187` and schedule 2023-06-01 through 2027-09-13. This concerns My Atelier collection and is not proven to populate the PartyUserInfo parser.
- `script/clientiteminfo/essencompetitionevent_itempoint.txt`: Atelier rows remain four PartyType-148 item-point entries (132388/132394/132400/132406; 100/1000/10000/50000; AddSeasonPassPoint=false). This supports the PartyType=148 resource anchor but does not provide the nested PartyUserInfo child maps.

Do not conflate the `NewSeasonPassKind=19` UI resource setting with Server `useCompetitionEvent=34`, or infer the PartyUserInfo footer fields from these resource keys.

## 10. Revised proof boundary and next action

Confirmed at source/static level:
- Existing Server handler and stored-procedure consumer are active; no duplicate handler is needed.
- The Server expects the six columns listed in §9, with one or more rows converted into the current flat model.
- Client first collection is an outer byte-keyed structure with two DWORD scalars and a nested byte→byte map; a second outer byte-keyed nested byte→byte map follows two DWORD footer values.
- Current populated serializer does not emit that grammar. Empty path is only length/zero-field aligned, not runtime accepted.
- PartyType 148 has independent Client resource support; PartyType 149 and SubPartyType remain unproven.

Still unproven: semantic names of the first collection's two DWORDs, nested pair keys/values, two footer DWORDs, second collection meaning, callback implementation, actual deployed stored procedure output and Client UI behavior.

Next: resolve vtable target +0x2158 and callback semantics; then obtain live procedure definition/result rows; then write a serializer acceptance fixture based on a captured valid R188607 body before changing production C#. No speculative DB seed or serializer patch.

## 11. Vtable indirection and owner-field trace — 2026-12-29

Re-inspected the exact callback callsite and static references to the relevant field in the SHA-verified Client executable.

- At 0x14079D1FA–0x14079D247, the parser loads this+0x6618, dereferences that object's vtable, reads slot +0x2158, and calls the function pointer. The target is therefore not a direct statically encoded call; it is selected from the runtime interface object's vtable.
- The failure/cleanup path at 0x14079D2B4–0x14079D2C4 loads the same this+0x6618 object and calls its vtable slot +0x2160. This establishes a paired success/update and failure/cleanup interface dispatch, but does not name either method.
- The parent object's field setter is the tiny method at 0x1406C3AD0 (mov [rcx+0x6618], rdx; ret). The executable contains its function pointer at .rdata VA 0x141D78268; it is part of a larger function-pointer table with neighboring methods. This proves an explicit setter exists for the interface pointer, but the static pass did not establish the runtime object assigned to it or the concrete slot +0x2158 implementation.
- A broad xref scan found many unrelated uses of displacement 0x6618 and 0x2158 in other object layouts. They were excluded; matching offsets alone are not class identity. No callback target was assigned from those unrelated sites.

Proof boundary: callback dispatch shape and paired slot are confirmed; concrete vtable address/target, callback semantics, nested map key meanings and footer meanings remain unresolved. No production source or DB change was made. No build or live Client test was run.

Next exact work: identify the runtime object assigned through the setter at 0x1406C3AD0 by tracing its parent-object construction/initialization and setter call path; then resolve the object's vtable slot +0x2158 and paired +0x2160. In parallel, obtain the live SHOW CREATE PROCEDURE tr_game_db.usp_competitionEvent_partyUserInfo and representative rows so the wire fields can be mapped without guessing.


## 12. Resolved PartyUserInfo callback wrapper and second-collection consumer — 2026-12-29

Client artifact remains SHA-256 `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4` (ImageBase `0x140000000`). Research cross-checks below use Research `main` revision `b3d8e191e06aadc5931c2b74cd3066180571bceb`.

### 12.1 The parser's first virtual call now resolves to a concrete wrapper

RTTI identifies the `CTRNetEventHandler` vtable at VA `0x141F51F08`. Its entry at byte offset `+0x2158` is VA `0x141F54060` and contains the function pointer to `0x141625C40`. The paired `+0x2160` entry at `0x141F54068` points to `0x141622EC0`.

Therefore the PartyUserInfo parser's call at `0x14079D1FA–0x14079D247` is not unresolved at the first dispatch layer: it reaches the static wrapper `0x141625C40`. The failure/cleanup callback reaches `0x141622EC0`. This supersedes the earlier uncertainty in §11 about the concrete target of the `CTRNetEventHandler` virtual slot. It does **not** identify the second, conditional listener object called by the wrapper.

### 12.2 Success wrapper delegates conditionally through CTRLobbyUI

At `0x141625C61`, the success wrapper calls `0x14123C030`, the CTRLobbyUI singleton getter. RTTI TypeDescriptor `0x142965AA0` identifies the returned object as `CTRLobbyUI`; the object destructor's allocation/deallocation contract uses size `0x2FE0`.

The wrapper then:
1. reads `CTRLobbyUI+0x2D00`;
2. if non-null, reads the nested pointer at `[object+0x30]`;
3. if that pointer is non-null, reads its vtable and calls slot `+0x40`;
4. forwards PartyType in EDX, the two first-collection scalar pointers in R8/R9, and the two footer DWORDs as stack arguments.

This is a second dispatch layer. The exact runtime class/value stored at `CTRLobbyUI+0x2D00+0x30` is not identified. A static xref pass found the field initialized to null in the object's constructor (`0x14123BCFB–0x14123BCFF)); CTRLobbyUI initialization at `0x14123CA65` reads the holder and initializes adjacent fields, but the examined path does not show a non-null write to this +0x30 field. This negative xref result is limited to the inspected direct references; it does not prove the live pointer is always null, because a generic helper/registration path may populate it.

The failure wrapper `0x141622EC0` follows a distinct failure route: it checks state returned by `0x1401E9D00` and then dispatches status through another helper or CTRLobbyUI path. Do not merge this with the success data callback.

### 12.3 The second collection is independently merged into a Client global model

After the conditional listener call, wrapper `0x141625C40` unconditionally obtains the state manager through `0x1401E9D00` and calls `0x1401E9FF0` at `0x141625D11–0x141625D35`. The call passes:
- the parsed second-collection pointer;
- footer DWORD 1;
- footer DWORD 2.

The accessor `0x1401E9D00` returns the TLS-initialized global state object at `0x142B045F0`. `0x1401E9FF0` merges the incoming second collection into that object's subcontainer at +0x40, using the Client's tree/list merge helpers. This second-list synchronization does not depend on the optional `CTRLobbyUI+0x2D00+0x30` listener being present.

The consumer then queries a separate global keyed data model obtained through `0x140150F00` (backing object at `0x1428EB050`) for record key `0x4E21` (decimal 20001). When that record exists, the two footer DWORDs from PartyUserInfo are written into its payload at offsets +0x48 and +0x4C (`0x1401EA12B–0x1401EA13C`).

It next reads a DWORD key from the `0x142B045F0+0x18` state record, uses generic map lookup `0x14015FB90` against the first collection already stored at `CNetClientManager+0x96F0`, and obtains the first DWORD from the matching first-collection record. That value is formatted with `%d` and sent to a property setter (vtable slot +0x30) for the property named `MyPoint`. The string-key lookup helper is `0x1416D6E10`; the property descriptor is built from the string literal at `0x141CD90D0`. The exact business meaning of the source DWORD and the two footer fields is still not established by this dataflow alone.

### 12.4 Related keyed consumers and resource cross-check

Other Client routines consume the same keyed model:
- `0x1401EA3E4` examines keys 20001, 20003 and 20016; for a subordinate vector under key 20001 it calls `0x141666610`.
- `0x1401EA580` examines key 20000 (virtual slot +0x80) and keys 20003/20016 (virtual slot +0xA8).
- Additional paths around `0x1401EAEB9` and `0x1401EB060` handle keys including 20000, 20001, 20003, 20016 and 20024 through several distinct virtual slots.

These are confirmed numeric record IDs and consumer call paths. Their business names are not assigned here.

The Research binary GUI `gui3/2025_atelier/lobby/2025_atelier_auctionpopup.gui` (blob `d9ca496c3f9a4bc808e9bb8894331e972749371f`) contains controls named `MyPoint1`, `MyPoint2` and `MinPoint`. This supports an Auction-UI association for the Client's `MyPoint` property, but does not by itself prove which record key or footer is the auction balance.

By contrast, `script/eventchannel/winter2025/atelier_tradingpostdata.data` (blob `97ddbc43cd8d4e17364da50ae22e2b26a53d8f38`) explicitly defines a Trading Post tab named `기여포인트` with Type 102, `ConsumeItem=0`, and `ConsumeCondition=1700`; its `EventPointTooltip` identifies points earned by playing maps in the Tales Atelier event channel. This is a separately documented Contribution Point concept. Do **not** map it to `MyPoint` merely because both are point-like fields.

The Client's `0x140163780` path also builds property descriptors from the literal keys `NeedTR`, `MyPoint` and `NeedPoint` (resource string pool beginning at `0x141CD90D0`). This confirms these strings are used as property keys in the Client's UI/data layer, not the semantic definition or DB columns for PartyUserInfo.

### 12.5 Corrected proof boundary and next action

Confirmed:
- PartyUserInfo success and failure virtual calls resolve to concrete `CTRNetEventHandler` wrappers `0x141625C40` and `0x141622EC0`.
- Success wrapper performs an optional CTRLobbyUI listener callback at `CTRLobbyUI+0x2D00+0x30`, virtual slot +0x40.
- Independently, the second parsed collection is merged into the Client global model at `0x142B045F0+0x40`; record 20001 receives both footer DWORDs at payload +0x48/+0x4C.
- The Client then cross-looks up a first-collection record and updates a `MyPoint` property using that record's first DWORD.
- Atelier Auction Popup GUI contains MyPoint1/MyPoint2/MinPoint controls; Trading Post Contribution Point is separately declared in its own resource.

Still unproven:
- Runtime class/writer for the optional listener pointer at `CTRLobbyUI+0x2D00+0x30`.
- Semantic names of keyed records 20000/20001/20003/20016/20024, the two footer values and first-collection DWORDs.
- Whether `MyPoint` specifically corresponds to a particular auction field, or whether the visible GUI controls are backed by the same record.
- Deployed `usp_competitionEvent_partyUserInfo` body/result rows, plus whether those fields are populated for the affected user.

Next exact work:
1. Trace the constructor/registration or generic event-subscription writer that can populate `CTRLobbyUI+0x2D00+0x30`; do not infer the listener from the zero-initialized state alone.
2. Identify the object type and callback consumers behind keyed record handlers +0x80/+0xA8 and their data-source ownership; compare the Auction popup GUI's `MyPoint1/2` and `MinPoint` controls.
3. Obtain live `SHOW CREATE PROCEDURE tr_game_db.usp_competitionEvent_partyUserInfo` and representative result rows. No live DB connection is available in this session.
4. Only after the row schema and Client collection semantics are grounded, write a captured-wire acceptance fixture and then adjust the R188607 serializer. Do not patch the flat serializer, insert guessed byte pairs, or seed PartyType/SubPartyType speculatively.

No Server source, SQL/DB row or Client resource was changed. No Release build, DB runtime, Server startup or live Client test was performed in this batch.


## 13. MyPoint reuse correction and auxiliary 20-byte vector consumer — 2026-12-29

This section refines two interpretations from §12.4 and records the next level of the item-descriptor consumer trace. It is intentionally conservative about ownership and semantic naming.

### 13.1 `MyPoint` is a reused Client property key, not an Auction-specific identifier

A cross-reference of the string literal at `0x141CD90D0` found multiple independent Client callsites, including `0x1401AFF2B`, `0x14016AA5A`, `0x1401C22F5`, and `0x1401EA1A2`.

At `0x1401AFF2B–0x1401AFFD5`, the Client:
1. looks up the property named `MyPoint` through helper `0x1416D6E10`;
2. obtains the item manager through `0x14003B050`, then manager field +`0x98A8`;
3. requests item IDs `0x4B1` and `0x4B2` through the manager vtable +`0x08`;
4. reads each returned record's DWORD at +`0x04`, adds the two values;
5. formats the sum as decimal text and calls the property setter at vtable +`0x30`.

This proves `MyPoint` is a generic/reused property key whose value is set in at least one other code path from a sum of two item counts. It is not unique to PartyUserInfo or Auction. The Auction Popup GUI's `MyPoint1`, `MyPoint2` and `MinPoint` controls remain a useful name-level correlation, but they do not establish that PartyUserInfo's first-list DWORD is an Auction balance. The earlier §12.4 wording should be read only as a possible UI naming correlation, not as a field-semantic assignment.

### 13.2 Record key 20001 and the auxiliary vector input are separate observations

Function `0x1401EA3E4` performs a keyed lookup for record `0x4E21` (20001) through the Client's separate keyed model. When present, it reads the node payload pointer at +`0x28`, checks it, then consults the global state through `0x1401E9D00` and passes that object plus another value into `0x1401C6CA0`.

Separately, the function stores its incoming third argument (`R8`) in `RBX`. It tests the vector begin/end pointers at `[RBX]` and `[RBX+0x08]`; when non-empty, it calls `0x141666230` and then `0x141666610` with that vector. The disassembly does **not** prove that this R8 vector is embedded in the key-20001 payload. These are two paths within the same routine, and their ownership must not be merged without finding the caller/producer.

### 13.3 Wire record stride and the consumer's actual field reads

At `0x141666610`, vector size is computed from `end - begin` using a divide-by-20 sequence. Each iteration:
- reads the first eight bytes as a packed pair of DWORD values;
- moves the high DWORD into `R8D`;
- reads the third DWORD at record +`0x08` into `R9D`;
- calls `0x141666400` with first DWORD in `EDX`, second DWORD in `R8D`, third DWORD in `R9D`;
- advances to the next record at stride `0x14` (20 bytes).

The remaining eight bytes of each 20-byte record are not read by this loop. That is a statement about this particular consumer only; other consumers may use those bytes. Do not assign names to the trailing eight bytes from this evidence.

### 13.4 Type dispatcher establishes an item-descriptor processing path, not a reward semantic

At `0x141666400`, the first DWORD selects a switch-like set of accepted numeric cases. For a subset of cases (including 100, 200, 500 and 600), the second DWORD is passed through the item descriptor lookup path:
- `0x140031CD0` obtains the descriptor manager;
- `0x140CC5800` resolves by the second DWORD;
- the resolved descriptor is inspected at +`0x20`;
- Type-4 descriptors enumerate child descriptor pointers from +`0xD0/+0xD8`;
- descriptor data at +`0x1C` and the third DWORD are forwarded to `0x141667790`.

Other accepted first-DWORD values are sent to `0x141667670` without that descriptor-resolution path. Therefore the vector consumer demonstrably handles item-descriptor-like records, but this code alone does not prove that all vector records are rewards, identify the semantic name of DWORD1, or define DWORD3 beyond how it is forwarded. The trailing eight bytes remain unread by this particular loop.

### 13.5 Corrected proof boundary

Confirmed:
- `MyPoint` is reused by unrelated Client code and can be computed from item counts `0x4B1` + `0x4B2`; it is not an Auction-specific field name.
- Routine `0x1401EA3E4` separately inspects keyed record 20001 and an incoming R8 vector. The vector's producer/ownership is unresolved.
- The R8 vector has 20-byte records. This consumer uses only the first three DWORDs; item descriptor lookup is demonstrable for a subset of type codes; the last eight bytes are not read here.

Still unproven:
- Exact producer/caller and owner of the R8 vector.
- Whether the vector is related to keyed record 20001 at all, or comes from an independent event/update path.
- Semantic labels for the first/third DWORD and trailing eight bytes.
- Semantic meaning of MyPoint in the PartyUserInfo-specific route and actual deployed stored procedure values.

Next exact actions:
1. Find the caller or vtable registration for `0x1401EA3E4` and trace the provenance of argument R8; do not label it as the key-20001 vector until proven.
2. Resolve the type-specific producer for the first three DWORDs and any other consumer of the trailing eight bytes.
3. Trace the optional listener writer for `CTRLobbyUI+0x2D00+0x30`.
4. Obtain live `SHOW CREATE PROCEDURE tr_game_db.usp_competitionEvent_partyUserInfo` plus representative output rows. Only then construct a capture-grounded PartyUserInfo fixture and adjust the Server serializer.

No Server source, DB, or Client resource was changed. No Release build, live DB test, Server startup or live Client test was performed.


## 14. CMissionMsgDispatcher side effects and optional CTRLobbyUI listener xref boundary — 2026-12-29

Client artifact: SHA-256 9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4, ImageBase 0x140000000.

### 14.1 RTTI resolves the message dispatcher and separates CGameManager

The getter at 0x141722140 returns the TLS singleton at 0x142B648D0 and initializes its vtable to 0x141F65028. The vtable's Complete Object Locator at 0x141F65020 references TypeDescriptor 0x142971C40, whose decorated name is .?AVCMissionMsgDispatcher@@. The object at 0x142B648D0 is therefore CMissionMsgDispatcher.

This is distinct from the getter at 0x14003AD40, which returns 0x142A9B050 and whose RTTI TypeDescriptor is .?AVCGameManager@@. 0x14172D9D0 consults CGameManager state; do not misidentify the dispatcher singleton as CGameManager.

### 14.2 PartyUserInfo success inserts four explicit type-1 message records

After the PartyUserInfo lists/footer and the global second-list merge, success wrapper 0x141625C40 gets the CMissionMsgDispatcher singleton and allocates four 8-byte records. The exact DWORD pairs are:

| Pair order | DWORD 1 | DWORD 2 |
|---:|---:|---:|
| 1 | 48 (0x30) | 1 |
| 2 | 27 (0x1B) | 1 |
| 3 | 28 (0x1C) | 1 |
| 4 | 93 (0x5D) | 1 |

Each is sent through 0x1417224E0 with EDX=0, XMM2=0, R9D=1 and the pair pointer as the fifth argument. 0x1417224E0 routes that header into type-1 case at 0x1417227F0; case 1 calls 0x14172D9D0 with pair DWORD1 and DWORD2.

For these four nonzero value=1 pairs, 0x14172D9D0 takes its nonzero-value path and increments the per-ID DWORD slot at [CMissionMsgDispatcher+0x10+0x18+id*4] (the method receives the +0x10 subobject as this). It also calls 0x14172D050 to process/notify the state change. The lower-level helper consults CGameManager and event/session state for additional gating. This establishes exact message IDs and update mechanics, not the business names or intended Event/Lobby feature represented by IDs 48, 27, 28 and 93.

### 14.3 Map replay goes through type 16; condition-state handler emits type 17

After inserting the four records, 0x141625C40 calls 0x14172D8D0 when the dispatcher state map at CMissionMsgDispatcher+0x10 is present. The replay routine enumerates the current map and calls 0x1417236B0 for entries. 0x1417236B0 wraps the ID vector and sends message type 0x10 through 0x1417224E0.

The type-16 case at 0x141722B03 calls 0x14171ABD0. Its disassembly shows it:
- iterates the supplied DWORD ID vector;
- looks up those IDs through nested ordered-map structures owned by the dispatcher state;
- resolves a nested indexed state vector and writes 1 into the matched state slot;
- collects IDs whose state path passes its additional condition checks;
- if its changed-ID vector is non-empty and the outgoing state route exists, sends a type-0x11 message through 0x1417224E0.

This is consistent with a mission/message-state update-and-notify mechanism based on the RTTI name CMissionMsgDispatcher. It does not prove the user-facing meaning of any ID, which mission/event definition each ID represents, or that the four inserted IDs all become changed entries in every runtime context. Keep the exact code-level sequence separate from semantic assumptions.

### 14.4 Optional CTRLobbyUI listener registration remains unresolved

The success wrapper's optional callback at CTRLobbyUI+0x2D00+0x30, vtable slot +0x40, is still the second dispatch layer whose concrete runtime class is unknown.

Further cross-reference review:
- CTRLobbyUI singleton object address: 0x142B3DDD0; constructor entry 0x14123B720.
- PartyUserInfo success wrapper reads CTRLobbyUI+0x2D00 at 0x141625C79, then reads nested +0x30 and invokes slot +0x40.
- Another CTRLobbyUI lifecycle method at 0x14123F350 reads the same +0x2D00 and nested +0x30, then invokes virtual slot +0x88. This proves the optional object is used by more than one UI callback site, but does not name its class.
- Destructor helper 0x14123BC10 walks/clears the member structure and writes null to [CTRLobbyUI+0x2D00] at 0x14123BD70.
- In the full disassembly, direct references using the literal displacement +0x2D00 are reads across the wrapper/lifecycle sites plus that destructor clear. The constructor body inspected does not write this field. No direct non-destructor writer or explicit lea this+0x2D00 registration callsite was found in the current xref pass.

Do not conclude that this optional pointer is always null: an indirect/helper-based registration or object-copy path has not been excluded. The only safe conclusion is that its concrete writer and runtime non-null state remain unproven.

### 14.5 Updated proof boundary and next steps

Confirmed:
- RTTI identifies the PartyUserInfo post-success message singleton as CMissionMsgDispatcher at 0x142B648D0, distinct from CGameManager at 0x142A9B050.
- The success wrapper inserts exact type-1 pairs (48,1), (27,1), (28,1), (93,1); the type-1 route increments ID-indexed counter slots before state notification.
- The dispatcher replays its map through type-16 processing; type-16 handler matches incoming IDs against nested state maps, sets matching state slots to 1, and may emit type-17 change notifications.
- Optional CTRLobbyUI callback class/writer still unresolved; another lifecycle method uses the same listener's virtual slot +0x88.

Still unproven:
- Business/resource/database names for message IDs 48, 27, 28, 93 and related numeric keyed records.
- Whether the type-16 side effect populates a particular Atelier GUI, Event Map section, or another mission state.
- Concrete class and registration/writer for CTRLobbyUI+0x2D00+0x30.
- Deployed usp_competitionEvent_partyUserInfo result rows and how they correspond to the first/second collections and the four message IDs.

Next:
1. Cross-check the four IDs against the authoritative R188607 mission/event condition tables and current Atelier data, but do not assign semantic names based only on numeric coincidence.
2. Continue tracing the optional listener's construction/registration through helper-based member insertion and the callers of CTRLobbyUI lifecycle methods.
3. Obtain live SHOW CREATE PROCEDURE tr_game_db.usp_competitionEvent_partyUserInfo and representative rows before designing a populated serializer fixture.
4. No production serializer/DB patch until the database row schema and captured Client wire grammar can be aligned.

No Server C#, SQL/DB, or Client resource was changed. No Release build, live DB call, Server startup or live Client test was performed.


## 15. PartyUserInfo's four hard-coded mission IDs crosswalk to GroupList fdNum — 2026-12-29

Client artifact: `trgame_unpacked(1).exe`, SHA-256 `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`, ImageBase `0x140000000`. Research source: `Vaelith7K/TalesRunner-R188607-Server-Research`, main branch files and the blob revisions listed below.

### 15.1 Client loader path proves the relevant tables are read

The Client code constructs three distinct table descriptors and calls these loaders:

| Resource | Descriptor created in the loader wrapper | Row parser/loader |
|---|---:|---:|
| `script/mission/EssenMissionConditionGroup.txt` | `0x141722EFF` onward | `0x14171DA90` |
| `script/mission/EssenMissionConditionGroupList.txt` | `0x141722FF8` onward | `0x14171E8E0` |
| `script/mission/EssenMissionInfo.txt` | `0x1417231D6` onward | `0x141720480` |

The GroupList loader parses each row, extracts the first DWORD in its row structure, and calls the keyed insertion helper `0x141721AF0` with its map container at the loader context's `+0x30` (callsite `0x14171F1ED–0x14171F206`). The insertion helper looks up/creates a tree node using the first DWORD supplied in R8 and stores that key in the node. The source table header is `fdNum,fdMissionNum,fdGroupNum`. This establishes that GroupList rows are indexed in the Client by the first column `fdNum`; it is not the same column as mission number or group number.

Separately, the type-16 mission-state handler `0x14171ABD0` consumes incoming DWORD IDs and performs keyed lookups through mission-state maps before setting the matched nested state slot to 1. This behavior is consistent with the GroupList-index key contract. The exact runtime map instance passed to every dispatcher call is still not directly proven to be the same allocation as the loader's GroupList container, so the ID crosswalk below is a strongly supported data correspondence, not an assertion that every ID lookup succeeds at runtime.

### 15.2 Exact rows for the four PartyUserInfo-inserted IDs

Research source `script/mission/essenmissionconditiongrouplist.txt`, blob `63760bde61c1836a1bbe0880357c5fddbc4286bb`, header `fdNum,fdMissionNum,fdGroupNum`:

| ID inserted by PartyUserInfo | fdMissionNum | fdGroupNum | Mission name / description in EssenMissionInfo |
|---:|---:|---:|---|
| 27 | 52 | 52 | ส่งของขวัญ [TR ไอเทม] |
| 28 | 53 | 53 | ส่งของขวัญ [ไอเทม (โชค)] |
| 48 | 86 | 86 | พลังของชาวเมืองนิทาน |
| 93 | 135 | 135 | 1 ใจ 4 คน (Easy) |

The respective group descriptions from `script/mission/essenmissionconditiongroupdesc.txt`, blob `d7e8c5b938f7d69339f04da4e0677497b8bd8d86`, are:
- group 52: `아이템 선물` (item gift);
- group 53: `행운아이템 선물` (lucky item gift);
- group 86: `체력은 국력`;
- group 135: `넷이서 한마음 이지 완주`.

Corresponding condition rows from `script/mission/essenmissionconditiongroup.txt`, blob `153ac214aa96134edf33c6b3d32bf4758f303804`, header `fdConditionNum,fdGroupNum,fdType,fdOperatorType,fdGoalPoint,fdAccumulative`:

| Group | ConditionNum | fdType | Operator | GoalPoint | Accumulative |
|---:|---:|---:|---:|---:|---|
| 52 | 73 | 18 | 2 | 10 | true |
| 53 | 74 | 8 | 2 | 5 | true |
| 86 | 203 | 1 | 0 | 5014 | false |
| 86 | 347 | 0 | 4 | 0 | false |
| 86 | 348 | 2 | 1 | 1 | false |
| 135 | 302 | 1 | 0 | 701 | false |
| 135 | 303 | 0 | 4 | 0 | false |
| 135 | 304 | 2 | 1 | 1 | false |

The mission definitions from `script/mission/essenmissioninfo.txt`, blob `adcd2afaf3971d40261bd04ce7c2b0b61eef3851`, set `fdUsePeriod=true` and use the same explicit period for all four records: `2021-01-01 00:00:00` through `2021-01-01 23:59:59`.

### 15.3 Avoid the numeric-column collision

The same group-description table independently has rows for `fdGroupNum=48` and `fdGroupNum=93`, with different descriptions (including `서둘러라 암산왕 완주` and `세번째 혼돈의 조각을 찾기`). Those are **group numbers**, not the `fdNum` keys hard-coded into PartyUserInfo. For example, the PartyUserInfo literal 48 maps through GroupList to mission/group 86, not group 48; literal 93 maps to mission/group 135, not group 93.

Do not directly translate the four message IDs as mission numbers or group numbers. Their crosswalk uses the separate GroupList key column `fdNum`.

### 15.4 What this means for G01

The four pairs inserted by the PartyUserInfo success wrapper are now tied to four actual Client-loaded GroupList entries. However, all four definitions are legacy one-day missions with a 2021-01-01 validity window. They describe gift-giving, a Triathlon completion, and a Four Easy Map completion; they are not evidence of 2025 Atelier mission definitions or the current Event Map catalogue.

This strengthens the interpretation that PartyUserInfo success deliberately kicks generic MissionMsgDispatcher state/update paths using legacy GroupList keys. It does **not** prove these four entries are responsible for loading the 2025 Atelier map or that they contain the PartyUserInfo points/reward values. Keep the MissionMsgDispatcher side effect separate from the PartyUserInfo first/second collection wire contract and from the outstanding optional CTRLobbyUI listener callback.

### 15.5 Updated proof boundary and next action

Confirmed:
- The Client loads all three Mission resources through the three loader paths listed in §15.1.
- The GroupList loader indexes rows by their first column `fdNum`.
- The four PartyUserInfo literals match GroupList fdNum rows 27/28/48/93 and resolve to fdMissionNum/fdGroupNum 52/53/86/135.
- These four mission definitions are valid only for 2021-01-01 according to their explicit resource period.

Still unproven:
- Whether each type-16 lookup in the live dispatcher map resolves to those exact GroupList-derived objects in every context.
- Whether a separate current Atelier mapping reuses those GroupList IDs or the optional CTRLobbyUI listener bridges to the Event Map UI.
- Deployed `usp_competitionEvent_partyUserInfo` result rows and their exact correspondence to the two nested Client collections, footer values and the first collection's scalar pair.

Next:
1. Trace how the three Mission resources are transformed into the maps read by `0x14171ABD0`, including the runtime owner passed to type-16.
2. Continue the indirect writer/registration search for `CTRLobbyUI+0x2D00+0x30`.
3. Obtain deployed `SHOW CREATE PROCEDURE tr_game_db.usp_competitionEvent_partyUserInfo` and representative rows before writing a captured-wire acceptance fixture or changing production serialization.
4. Do not reuse these 2021 mission rows as speculative Atelier seeds and do not change the populated serializer yet.

No Server C#, SQL/DB, Client resource or runtime state was changed. No Release build, live DB query, Server startup or Client test was performed.


## 16. Corrected Mission resource-index → D050 → replay-map bridge — 2026-12-29

Client artifact: `trgame_unpacked(1).exe`, SHA-256 `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`, ImageBase `0x140000000`.

This section supersedes any earlier wording that implied the GroupList loader writes directly into the type-16 state context. The resource indexes, the D60 event configuration, the replay map, and the type-16 consumer are **separate containers**. The bridge is a conditional transform through `0x14172D050`.

### 16.1 Resource-context index layout

The resource context allocated under `CMissionMsgDispatcher+0x08` is a 0x70-byte object initialized by `0x14171D6A0`. The inspected loaders populate the following independently indexed trees/sets:

| Resource-context offset | Loader/helper path | Key contract supported by source |
|---:|---|---|
| +0x00 | ConditionGroup loader `0x14171DA90` | primary grouped ConditionGroup records; lookup key is the row's second DWORD, `fdGroupNum` |
| +0x10 | ConditionGroup loader -> helper `0x141721760` | secondary aggregate index by `fdGroupNum` |
| +0x20 | ConditionGroup loader -> helper `0x141721760` | secondary index by first DWORD, `fdConditionNum` |
| +0x30 | GroupList loader `0x14171E8E0` -> `0x141721AF0` | full GroupList record map keyed by first column `fdNum` |
| +0x40 | MissionInfo loader `0x14171F790` | MissionInfo record map |
| +0x60 | GroupList loader `0x14171E8E0` -> set insertion `0x1400E8A30` | membership set using the same parsed key as the +0x30 full map (`fdNum`) |

The ConditionGroup row header is `fdConditionNum,fdGroupNum,fdType,fdOperatorType,fdGoalPoint,fdAccumulative`. At loader `0x14171E53A–0x14171E5F9`, the primary +0x00 tree is indexed by the row's second DWORD. The helper `0x141721760` additionally inserts the same row into +0x10 using that second DWORD and +0x20 using the first DWORD. The per-group aggregate helper `0x14171C890` retains the first DWORD at the aggregate object's start and appends row references/associated values to its internal vectors.

For GroupList, the loader computes one parsed DWORD in EDI; it uses that exact EDI value both to populate the +0x60 set (`0x14171F082–0x14171F090`) and to search/insert the full map at +0x30 (`0x14171F092–0x14171F201`). Since the GroupList file header is `fdNum,fdMissionNum,fdGroupNum`, this is the same `fdNum` key already documented in §15. The two containers are not the same map: +0x60 is a membership index of keys also present in the +0x30 record map.

### 16.2 D050 is the conditional bridge, not a direct loader-to-type16 call

Function `0x14172D050` receives the D60/configuration object (the `CMissionMsgDispatcher+0x10` child), an outer event/message ID in EDX, and two byte flags in R8B/R9B. Its observed sequence is:

1. It searches the D60 primary tree at `D60+0x00` using the incoming ID (`r15d`). If this outer record is absent, it takes the no-match exit; later replay-map insertion is not reached.
2. For each nested child record under that outer entry, it reads the child key at child-record +`0x1C`.
3. It looks up that child key in resource-context +`0x10` (`0x14172D190–0x14172D1D3`), which the ConditionGroup loader indexed by `fdGroupNum`. The resulting node payload at +`0x28` is the per-group aggregate.
4. In the eligible branch, it reads the aggregate's first DWORD (`0x14172D27D`) and searches resource-context +`0x60` for that key (`0x14172D285–0x14172D2B2`). Because +0x60 duplicates the GroupList `fdNum` key set, this is a real ConditionGroup-to-GroupList membership check. Additional flag, mode and `0x14172DC30` gates still apply.
5. It separately looks up the same child key in resource-context +`0x00` (`0x14172D2F0–0x14172D342`) and processes the primary grouped record / its row-count collection to derive temporary DWORD vectors. The code has additional conditional branches; not every child or outer ID necessarily produces a vector.
6. If applicable, it emits a type-15 message (`0x14172D516`) and/or passes a derived vector to `0x141723430` (`0x14172D538–0x14172D540`). When the accumulated replay vector is non-empty, it inserts or merges an entry into D60+`0xD50`, keyed by the original outer ID `r15d` (`0x14172D545–0x14172D6C0`). The new node stores the key at +`0x20` and the vector storage fields at +`0x28/+0x30/+0x38`.

This gives the corrected conditional bridge:

```text
CMissionMsgDispatcher+0x08 resource context
  ConditionGroup (+0x00 / +0x10 / +0x20)
  GroupList      (+0x30 / +0x60)
             |
             | D050 checks outer event ID + child fdGroupNum,
             | then checks aggregate fdConditionNum against GroupList fdNum set
             v
CMissionMsgDispatcher+0x10 D60 event/config object
  +0xD50 replay map (keyed by original outer event ID)
             |
             | 0x14172D8D0 -> 0x1417236B0
             | sends type 16
             v
CMissionMsgDispatcher+0x18 type-16 state context
  0x14171ABD0 nested state-map/update handler
```

The type-16 state context at dispatcher +0x18 is not the resource context at +0x08, not the D60 config object at +0x10, and not the +0xD50 replay map. The replay map is an intermediary produced only when D050's lookup and eligibility branches yield data.

### 16.3 PartyUserInfo type-1 path reaches the bridge conditionally

PartyUserInfo success wrapper `0x141625C40` sends the literal type-1 pairs `(48,1)`, `(27,1)`, `(28,1)`, and `(93,1)` through the Mission message dispatcher. Type-1 handler `0x141722833` calls `0x14172D9D0`. In the nonzero-value branch, D9D0 updates the ID-indexed counter at `D60+0x18+id*4`, then calls D050 at `0x14172DBA4–0x14172DBB4` with:
- RCX = D60;
- EDX = message ID;
- R8B = 1;
- R9B = 0;
- stack byte flag = 0.

Therefore those four IDs do reach D050's conditional processing attempt. This does **not** establish that each has a matching outer entry in D60+0, passes every ConditionGroup/GroupList membership check, or produces a non-empty D50 replay entry. The D60+0 rule population and the exact runtime outcome for those four IDs remain unproven.

### 16.4 Resource cross-check of the membership keys

The GroupList IDs from §15 map through `fdMissionNum/fdGroupNum` as follows. Condition rows are taken from the matching group definitions:

| PartyUserInfo ID / GroupList fdNum | fdGroupNum | ConditionNum values for that group | ConditionNum values also present as GroupList fdNum |
|---:|---:|---|---|
| 27 | 52 | 73 | 73 |
| 28 | 53 | 74 | 74 |
| 48 | 86 | 203, 347, 348 | 203 |
| 93 | 135 | 302, 303, 304 | none of these keys found |

Relevant Research source blobs are unchanged from §15:
- GroupList `63760bde61c1836a1bbe0880357c5fddbc4286bb`;
- ConditionGroup `153ac214aa96134edf33c6b3d32bf4758f303804`.

This crosswalk is a static table relation only. It does not prove that the D050 per-group aggregate checks every ConditionNum in a group, that one matching first-row key is sufficient, or that a D60+0 outer rule exists for each PartyUserInfo ID. The table has both matching and non-matching examples, so do not use the four literals as unconditional allow-list entries or infer a production DB seed from them.

### 16.5 Corrected proof boundary and next action

Now confirmed at source/static level:
- The resource context has separate ConditionGroup and GroupList indexes with the field/key relationships above.
- D050 is the intermediary that cross-checks a per-group ConditionGroup aggregate against the GroupList `fdNum` membership set, then conditionally builds D60+`0xD50` replay entries.
- D9D0's type-1 path, used by PartyUserInfo's four literal pairs, calls D050 after updating the ID-indexed counter.
- D50 replay map entries are later sent as type 16 into the distinct dispatcher +0x18 state context.

Still unproven:
- Which code/data producer populates the D60 primary outer-rule tree at +0x00, and whether IDs 48/27/28/93 have matching entries in the active Client context.
- Whether the first ConditionNum check covers one or all rows in a group and the precise meaning of each additional eligibility flag/mode gate.
- User-visible semantics of message IDs 48/27/28/93, plus the optional `CTRLobbyUI+0x2D00+0x30` listener class/writer.
- Deployed `usp_competitionEvent_partyUserInfo` body and representative output rows; the relationship between its result fields and the PartyUserInfo wire remains unresolved.

Next:
1. Trace the source that populates D60+0x00 (the outer rule map) and establish whether the four PartyUserInfo IDs have active entries.
2. Trace the D050 child-record producer and the exact vector contents returned/created for each eligible branch; keep type-15/type-12 side effects distinct from the type-16 replay.
3. Continue the optional CTRLobbyUI listener registration trace independently.
4. Obtain live `SHOW CREATE PROCEDURE tr_game_db.usp_competitionEvent_partyUserInfo` and sample rows; then build a byte-accurate captured-wire fixture before any Server serializer edit.

No Server C#, SQL/DB or Client resource was changed. No build, DB runtime, Server startup or live Client test was performed in this batch.


## 16. Critical correction: PartyUserInfo IDs are ConditionNum in this dispatch path, not GroupList fdNum — 2026-12-29

This section supersedes the semantic implication of §15. The §15 GroupList rows are numerically real, but the PartyUserInfo callback's downstream type-16 route is tied to the separate ConditionGroup index. Matching values in two different tables must not be used to infer the wrong table ownership.

### 16.1 Exact PartyUserInfo dispatch action

In the success wrapper `0x141625C40`, four 8-byte records are allocated and populated immediately after the PartyUserInfo collection/global-state updates:

| Pair | DWORD at +0 | DWORD at +4 |
|---:|---:|---:|
| 1 | 48 | 1 |
| 2 | 27 | 1 |
| 3 | 28 | 1 |
| 4 | 93 | 1 |

For each record, the wrapper calls `0x1417224E0` with the MissionMsgDispatcher singleton, outer dispatch code EDX=0, XMM2=0, R9D=1, and the pair pointer in the fifth argument. This is a nested dispatch convention: outer code 0 enters `0x1417227F0`; the local operation selector is 1; case 1 at `0x141722833` reads the two DWORDs from the supplied pair and calls `0x14172D9D0`.

For ordinary IDs on this path, `0x14172D9D0` updates the ID-indexed counter region in the dispatcher subobject at base+0x10 (counter array starts at subobject+0x18), then calls `0x14172D050` with the same ID. The replay routine `0x14172D8D0` later walks the replay tree at base+0x10+0xD50, reads each node key from node+0x20, and forwards the ID vector through `0x1417236B0` as message type 16.

The dispatcher switch at `0x1417224E0` routes type 16 to `0x14171ABD0` with RCX=dispatcher+0x18. This handler resolves the supplied IDs against the two state-context indexes at `dispatcher+0x18+0x00` and `dispatcher+0x18+0x10`, follows each matched nested index and writes state value 1 into the selected slot. Its input is therefore interpreted against the Mission Condition state indexes, not by direct lookup in the GroupList resource tree.

### 16.2 Type-10 population path proves ConditionGroup ownership

The companion type-10 handler is `0x14171B280`; dispatcher switch case 10 calls it with RCX=dispatcher+0x18 and EDX=the supplied ID.

Its data path is:
1. It obtains the parent dispatcher pointer from state-context+0x20.
2. It obtains the Mission resource context from parent dispatcher+0x08.
3. It searches the tree rooted at resource-context+0x20 using the incoming ID.
4. The ConditionGroup loader helper `0x141721760` builds that resource-context+0x20 index directly from ConditionGroup rows, keyed by each row's first DWORD, `fdConditionNum`.
5. When a row is found, type 10 clones its 0x50-byte record, inserts it into the state-context+0x10 index under the incoming condition ID, and calls `0x14171B4B0` to build/update the companion structures in state-context+0x00.
6. Type 16 subsequently consumes those state-context indexes and updates the nested state slot.

The resource-context+0x20 key and the type-10 input are therefore both `fdConditionNum`. The GroupList loader is a different route: it inserts `EssenMissionConditionGroupList.txt` rows into resource-context+0x30 keyed by `fdNum`. That +0x30 GroupList tree is not the lookup used by type 10 in this sequence.

### 16.3 The actual ConditionGroup rows for the four PartyUserInfo IDs

Research source `script/mission/essenmissionconditiongroup.txt`, blob `153ac214aa96134edf33c6b3d32bf4758f303804`, header `fdConditionNum,fdGroupNum,fdType,fdOperatorType,fdGoalPoint,fdAccumulative`:

| PartyUserInfo ID (= fdConditionNum) | fdGroupNum | fdType | fdOperatorType | fdGoalPoint | fdAccumulative |
|---:|---:|---:|---:|---:|---|
| 27 | 34 | 0 | 4 | 0 | false |
| 28 | 34 | 2 | 2 | 2 | true |
| 48 | 40 | 16 | 3 | 0 | false |
| 93 | 41 | 2 | 2 | 1 | false |

Corresponding group labels are available in `script/mission/essenmissionconditiongroupdesc.txt`, blob `d7e8c5b938f7d69339f04da4e0677497b8bd8d86`: group 34, group 40 and group 41 have their own descriptions. These are the condition groups reached by this path; they are not the group numbers 52/53/86/135 from the coincident GroupList rows.

### 16.4 Explicit correction to the earlier GroupList crosswalk

Research GroupList blob `63760bde61c1836a1bbe0880357c5fddbc4286bb` does contain the same numeric keys in its first column:
- fdNum 27 -> fdMissionNum/fdGroupNum 52/52;
- fdNum 28 -> 53/53;
- fdNum 48 -> 86/86;
- fdNum 93 -> 135/135.

Those rows remain valid as a data observation, but the PartyUserInfo success callback does not use that GroupList +0x30 path to resolve the type-16 updates. For this PartyUserInfo-to-type16 chain, 27/28/48/93 are resolved against the ConditionGroup secondary index by `fdConditionNum`, to groups 34/40/41 as shown in §16.3.

Accordingly, the earlier statement that these PartyUserInfo literals should be interpreted as GroupList `fdNum` values is withdrawn. The older 2021 validity dates on MissionInfo records 52/53/86/135 apply to those separate GroupList-correlated MissionInfo rows; they do not establish that PartyUserInfo condition IDs 27/28/48/93 are expired or semantically those missions.

### 16.5 Corrected proof boundary and next action

Confirmed at static Client/resource level:
- PartyUserInfo success sends four ID/value records (48,1), (27,1), (28,1), (93,1) through outer dispatch 0 / operation 1.
- The IDs enter the MissionMsgDispatcher counter/replay path and are later replayed as type 16.
- Type 10 obtains ConditionGroup records from resource-context+0x20 keyed by `fdConditionNum` and builds the state-context indexes consumed by type 16.
- All four IDs exist as ConditionGroup `fdConditionNum` rows, with the exact group/type/operator/goal metadata listed above.
- GroupList `fdNum` rows with identical numbers are independent numeric collisions in the +0x30 resource tree, not the semantic source for this dispatch chain.

Still unproven:
- Exact user-visible purpose of each ConditionNum and whether these are the state flags that the visible Atelier/Event Map UI consumes.
- Full field semantics of the cloned 0x50 ConditionGroup record and nested state structures created by `0x14171B4B0`.
- Optional CTRLobbyUI listener class/writer at `CTRLobbyUI+0x2D00+0x30`.
- Live stored-procedure results and correspondence between the PartyUserInfo wire collections and these condition IDs.

Next:
1. Trace the cloned ConditionGroup 0x50 record fields through `0x14171B4B0` and the type-16 UI/state consumer without assigning semantic names from offsets alone.
2. Continue the optional CTRLobbyUI listener registration trace.
3. Obtain deployed `SHOW CREATE PROCEDURE tr_game_db.usp_competitionEvent_partyUserInfo` and representative rows before constructing the populated-wire fixture or editing the serializer.
4. Do not seed the GroupList fdNum/mission rows based on this PartyUserInfo evidence and do not patch the serializer speculatively.

No Server source, SQL/DB or Client resources were changed. No Release build, live DB query, Server startup or live Client test was performed in this batch.


## 17. Critical correction: PartyUserInfo IDs are consumed as D60 root keys, not as ConditionNum — 2026-12-29

This section supersedes the semantic conclusion in §16. The §16 Type-10 path correctly describes a separate way to load ConditionGroup state by `fdConditionNum`, but it does **not** describe the dispatch route used by the PartyUserInfo success wrapper. The fact that 27/28/48/93 also occur as ConditionGroup condition numbers is a numeric collision, not the PartyUserInfo field contract.

### 17.1 The actual PartyUserInfo route is Type-1 operation → D9D0 → D050

The success wrapper `0x141625C40` creates these four two-DWORD records:

| DWORD 1 | DWORD 2 |
|---:|---:|
| 48 | 1 |
| 27 | 1 |
| 28 | 1 |
| 93 | 1 |

For each record it calls `0x1417224E0` with outer dispatch code EDX=0, R9D=1, XMM2=0, and the pair pointer in the stack argument. The outer-code-0 path at `0x141722520–0x14172252C` calls `0x1417227F0`. That routine selects the inner operation from the local dispatch header; operation 1 reaches case `0x141722833`, reads the pair's DWORDs, and calls `0x14172D9D0`.

`0x14172D9D0` updates the ID-indexed counter in the dispatcher +0x10 subobject and calls `0x14172D050` with the same first DWORD as EDX. D050 preserves it as `r15d` and searches the D60 root tree at D60+0x00 for that key. This is the immediate key contract relevant to the PartyUserInfo pairs.

There is **no Type-10 dispatch** in this PartyUserInfo wrapper sequence. The Type-10 handler is reached through a separate dispatcher switch case at `0x141722A31–0x141722A4D`, which calls `0x14171B280`; that is not the callsite reached by operation 1 above.

### 17.2 The D60 root key is derived from ConditionGroup fdType through Type-9

The Type-9 dispatcher case at `0x141722A0B–0x141722A27` passes the incoming GroupNum to `0x14172C8A0`. C8A0 then:

1. Searches the ConditionGroup primary map in the resource context (map at resourceContext+0x00) using the incoming GroupNum.
2. Retrieves the representative row stored for that GroupNum.
3. Reads the DWORD at row+0x08.
4. Searches the D60 root tree using that DWORD; if absent, constructs a root entry with that key, and if present, adds/checks the child GroupNum under the existing root.

The ConditionGroup source header is `fdConditionNum,fdGroupNum,fdType,fdOperatorType,fdGoalPoint,fdAccumulative`. The row+0x08 DWORD is therefore `fdType`. The ConditionGroup loader inserts the primary map by row+0x04 (`fdGroupNum`) and skips replacing an existing primary entry when another row has the same GroupNum (`0x14171E58C–0x14171E5F3)); it still sends every row through the secondary aggregate helper `0x141721760`. Thus the primary map used by C8A0 retains the first row encountered for each GroupNum, and the D60 root key is the `fdType` of that first row.

The only direct callsite to C8A0 found in the full executable disassembly is the Type-9 dispatcher case above. The proven chain is therefore:

```text
ConditionGroup row(s)
  -> Type-9 supplies fdGroupNum
  -> C8A0 finds the first primary row for that fdGroupNum
  -> row+0x08 / fdType becomes D60+0 root key
  -> D050 receives PartyUserInfo DWORD1 and searches that same root-key space
```

This is the basis for interpreting PartyUserInfo DWORD1 as a candidate D60/ConditionGroup-`fdType` key in this route. It is **not** a direct lookup by `fdConditionNum`.

### 17.3 The Type-10 / ConditionNum route is distinct

The separate Type-10 dispatcher case at `0x141722A31–0x141722A4D` calls `0x14171B280` with the incoming ID. B280 follows the state-context backpointer to the parent dispatcher, obtains the resource context at parent+0x08, and searches resourceContext+0x20. That secondary index is built by ConditionGroup loader helper `0x141721760` keyed by row+0 (`fdConditionNum`). On a match, B280 clones a 0x50-byte condition record into stateContext+0x10 and calls `0x14171B4B0`, which derives GroupNum values and produces Type-9 messages.

That is a valid ConditionNum lookup contract for Type 10. It does not convert the PartyUserInfo Type-1 operation into a Type-10 message. The four numeric values also happen to be present as ConditionGroup `fdConditionNum` rows, but their values in those rows are different `fdType` values:

| Number | ConditionGroup row when used as fdConditionNum | fdType on that row |
|---:|---|---:|
| 27 | Group 34, operator 4, goal 0 | 0 |
| 28 | Group 34, operator 2, goal 2 | 2 |
| 48 | Group 40, operator 3, goal 0 | 16 |
| 93 | Group 41, operator 2, goal 1 | 2 |

This table is evidence of a coincident ConditionNum entry, not evidence that PartyUserInfo operation 1 dispatches as Type 10. The §16 statement that PartyUserInfo IDs should be semantically interpreted as ConditionNum is withdrawn.

### 17.4 Candidate D60 root keys from the current ConditionGroup primary rows

Research ConditionGroup blob remains `153ac214aa96134edf33c6b3d32bf4758f303804`; GroupList blob remains `63760bde61c1836a1bbe0880357c5fddbc4286bb`. A full row scan grouped by `fdGroupNum`, retaining the first row in source order (matching the primary-map duplicate behavior), yields:

| Candidate D60 root key / first-row fdType | GroupNum count | First-row ConditionNum values | Those ConditionNums present as GroupList fdNum |
|---:|---:|---|---:|
| 27 | 9 | 12279, 12282, 12285, 12288, 12291, 12294, 12297, 12300, 12303 | 0 of 9 |
| 28 | 0 | none | 0 |
| 48 | 16 | 357, 12274, 12497, 15116, 16519, 16857, 18988, 18991, 18994, 18997, 19000, 19003, 19006, 19010, 19013, 19016 | 13 of 16 |
| 93 | 19 | 12481, 12486, 12491, 36022, 36023, 36024, 36025, 36026, 36027, 36028, 36029, 36030, 36031, 36032, 36033, 36034, 36035, 36036, 36037 | 0 of 19 |

Interpretation limits:
- These are candidate root keys/group rows available from the current Client resource table, not proof that every group was sent through Type 9 or that the runtime D60 root is fully populated.
- `fdType=28` appears on secondary rows, but no GroupNum has 28 as its first primary row in this resource scan. Since C8A0 reads the primary representative row, this Type-9 path does not create a root 28 from those secondary rows.
- D050's GroupList +0x60 membership lookup uses the ConditionGroup aggregate's first ConditionNum. However this lookup is inside a conditional sub-branch (flags/mode and `0x14172DC30` checks); a missing GroupList key skips that sub-branch and proceeds to the separate primary ConditionGroup lookup at `0x14172D2F0`. Do **not** describe the membership result as an unconditional rejection of the entire D050 processing path.
- Accordingly, the table scan does not prove which PartyUserInfo IDs ultimately create a non-empty D60+0xD50 replay vector. D050 has additional dynamic gates, and the current session has no runtime Client capture showing the active D60 root entries.

### 17.5 Corrected proof boundary

Confirmed:
- PartyUserInfo's four pairs enter outer dispatch 0 / operation 1, then D9D0 and D050 with the same first DWORD.
- D050 searches D60+0 using that first DWORD.
- The Type-9 path that builds D60+0 derives each root key from the primary ConditionGroup row's `fdType` (row+0x08), with GroupNum supplied by Type 9.
- Type 10 is a distinct route that searches ConditionGroup by `fdConditionNum`; the same numeric values appearing in that table do not change the PartyUserInfo operation's route.
- D050's GroupList membership lookup is conditional and not a blanket rejection gate.

Still unproven:
- Which Type-9 GroupNum messages are active for the affected session and which candidate D60 root/child entries exist at runtime.
- Whether D050 creates a non-empty replay vector for each of the four PartyUserInfo values under the live flags/mode.
- User-visible meaning of the four `fdType` candidate keys and their relationship, if any, to the 2025 Atelier Event Map UI.
- The optional CTRLobbyUI listener writer and live stored-procedure result rows.

Next:
1. Trace the active producer/caller of Type-10 and Type-9 for the affected session; correlate the resulting D60 root/child population with the four PartyUserInfo IDs.
2. Trace D050's vector builder and type-12/type-15 side effects independently of type-16 replay.
3. Continue the optional `CTRLobbyUI+0x2D00+0x30` listener-registration trace.
4. Obtain live `SHOW CREATE PROCEDURE tr_game_db.usp_competitionEvent_partyUserInfo` and representative rows before designing a populated PartyUserInfo serializer fixture.

No Server C#, SQL/DB, or Client resources were changed. No build, DB runtime, Server startup, or live Client test was performed in this batch.


## 18. ConditionGroup dependency-index construction and propagation — 2026-12-29

This section adds field/data-structure evidence below the corrected dispatch boundary in §17. It keeps the Type-10 dependency builder separate from PartyUserInfo's direct operation-1 route.

### 18.1 ConditionGroup resource context contains several distinct indexes

The helper at 0x141721760 receives a two-DWORD key tuple. It:
- searches the tree at resource-context+0x20 using DWORD 1;
- when absent, creates a 0x50-byte aggregate record whose first DWORD is DWORD 1 and inserts it in that tree;
- inserts/associates the aggregate in another tree at resource-context+0x10 using DWORD 2;
- calls 0x14171C890 to append/associate the supplied row/reference in the aggregate's nested structure.

The tuple corresponds to ConditionGroup row keys fdConditionNum and fdGroupNum. The broader resource context also has the primary GroupNum lookup at +0x00. The +0x20 ConditionNum aggregate and +0x10 GroupNum aggregate are not interchangeable with it. GroupList remains a separate +0x30 full map and +0x60 fdNum membership set, as recorded in §17.

### 18.2 Type-10 clones an aggregate record and derives linked condition/group IDs

Type-10 handler 0x14171B280 receives the condition ID in EDX and the state context in RCX. It follows the state-context backpointer to the dispatcher, obtains the Mission resource context, and looks up the ConditionNum aggregate at resource-context+0x20. If found, it allocates a 0x50-byte clone of the aggregate record and inserts it into the Type-10 state context's +0x10 tree for the incoming condition ID. It then calls 0x14171B4B0.

At the start of 0x14171B4B0, the cloned record is passed to 0x14171CC30. CC30 initializes an output DWORD vector and walks the pointer-vector stored in the cloned record at +0x08. For each non-null pointer entry, it copies the DWORD at entry+0x04 into that output vector. This is a precise structural description of the linked values; the executable does not name those DWORDs with business terminology.

### 18.3 B4B0 builds reciprocal relation structures and issues Type-9 messages

For each extracted DWORD, B4B0:
1. looks up that value in the first tree of the Type-10 state context (+0x00); if present, it uses the node payload's nested map to find/create an entry keyed by the current source condition ID;
2. looks up that value in the second Type-10 state-context tree (+0x10); if missing, it allocates a 0x38-byte record keyed by the extracted DWORD, clones/initializes its nested relation data, and inserts it;
3. adds the current condition ID to the associated nested relation structure;
4. emits an inner operation-9 message through 0x1417224E0 for the extracted DWORD.

This constructs two linked indexes around condition relationships. It does not mean the PartyUserInfo wrapper directly sends operation 9: the Type-10 handler/ConditionGroup dependency path is a distinct producer. Operation 9 enters 0x14172C8A0, which updates D60 relationship/configuration structures and then calls D050 for dependent propagation.

### 18.4 D050 filters linked records before dependent evaluation/replay

Helper 0x14171C9E0 walks a supplied vector of pointers and copies only entries whose DWORD at record+0x08 equals the selector passed in EDX. D050 calls this helper with selector 0x51 for one dependent-evaluation branch; that is a raw comparison value, not a proven semantic label.

D050 then calls 0x14172DC30 with the dependent condition ID and current state context. Depending on returned state and several flags/mode checks, it can:
- append dependent IDs to the D60 replay map at +0xD50;
- dispatch additional operations (including operation 15 in the inspected route);
- call 0x141723430, which has its own operation-12 path.

D050 is a conditional propagation/evaluation routine, not a simple “all linked conditions become true” loop. No claim is made that every PartyUserInfo ID necessarily creates a replay entry; D60 outer-key presence, relation records, helper filter, current state and mode/flags all matter.

### 18.5 What is proven and what remains open

Confirmed at static Client level:
- ConditionGroup indexes are multi-container: primary GroupNum map +0x00, ConditionNum aggregate +0x20, GroupNum aggregate +0x10; GroupList +0x30 and membership set +0x60 remain distinct.
- Type 10 looks up a ConditionNum aggregate, clones a 0x50-byte record, and enters B4B0.
- CC30 extracts DWORD values at pointer-entry+0x04 from the clone's pointer-vector at +0x08.
- B4B0 builds reciprocal state-context relations and emits operation 9 for those extracted values.
- C8A0 operation 9 updates D60 relation/configuration trees; D050 applies additional filters/state/mode gates before creating replay IDs or other operation side effects.

Still unproven:
- Business meaning of the pointer-vector DWORDs and the 0x50/0x38-byte structures.
- Exact semantics of selector 0x51, D050's returned state, operation 12 and operation 15.
- Which Type-10/Type-9 producers are invoked for the affected live session, and which D60 root keys are actually present at runtime.
- Whether these Mission condition graphs feed the visible Atelier Event Map GUI.
- Live stored-procedure body/results and mapping to PartyUserInfo's two wire collections.

Next:
1. Trace actual Type-9/Type-10 producers and D60 +0 outer-map population, prioritizing the four PartyUserInfo keys and the Type-9 group/type rows identified in §17.
2. Identify the Type-16 UI/state consumer after replay without naming unknown fields by offsets.
3. Continue the optional CTRLobbyUI listener registration analysis in §19.
4. Obtain deployed SHOW CREATE PROCEDURE tr_game_db.usp_competitionEvent_partyUserInfo and representative output rows before making any populated Serializer change.

No Server C#, SQL/DB or Client resource was changed. No Release build, live DB query, Server startup or live Client test was performed.

## 19. CTRLobbyUI shared listener lifecycle and callback surface — 2026-12-29

### 19.1 The optional +0x2D00 object is a shared UI callback container

The PartyUserInfo success wrapper reads CTRLobbyUI+0x2D00, then its nested pointer at +0x30, and invokes virtual slot +0x40. It is not an isolated PartyUserInfo callback: separate CTRLobbyUI lifecycle and data-update routines access the same member and dispatch a wider slot surface, including nested-object virtual slots +0x88, +0xA0, +0xD0, +0x160, +0x168, +0x170, +0x178, +0x180, +0x1D8 and +0x1E0; some other routines invoke methods on the parent listener object itself (for example +0x1D0).

Representative callsites:
- 0x14123F350: lifecycle branch checks UI/session state, then calls nested listener slot +0x88.
- 0x14038DFB3–0x14038DFDF and 0x14038E026–0x14038E052: parse an integer from UI text/value state, then dispatch it through nested slots +0x1D8 and +0x1E0.
- 0x141622030–0x141622079, 0x141622280–0x1416222E7, 0x1416222F0–0x141622336 and 0x141622340–0x141622386: notify nested slots +0x160, +0x170, +0x178 and +0x180, then continue into separate global-state routines.
- 0x14123CA65–0x14123CA98: synchronizes state into the optional listener if present (see below).

The broad slot surface supports the conclusion that this member fronts a shared UI/event callback interface/container used by multiple Lobby control and lifecycle flows. It does not identify the concrete nested listener class or prove that any one slot corresponds to the blank Atelier Map.

### 19.2 CTRLobbyUI copies state into the listener when it exists

At 0x14123CA65, after resolving a selected UI/control descriptor, the method:
- reads the listener pointer from CTRLobbyUI+0x2D00;
- reads another owner/subobject pointer from CTRLobbyUI+0x2C80;
- if that owner pointer exists, writes the listener pointer to owner+0x18;
- if the listener exists, copies the DWORD from CTRLobbyUI+0xF90+0x50 to listener+0x38, and the DWORD from the selected descriptor+0x50 to listener+0x3C.

This proves a conditional state synchronization into the already-existing listener. It does not construct that listener, and the names/meaning of the two copied DWORDs are not established by this method alone.

### 19.3 Destructor cleans the container; constructor/non-null writer remains unresolved

The CTRLobbyUI destructor helper 0x14123BC10 treats +0x2D00 as an owned collection/container: it iterates child entries, calls their virtual cleanup/destructor functions, resets the intrusive sentinel, clears nested pointers, releases helper objects and finally writes null to [CTRLobbyUI+0x2D00] at 0x14123BD70.

The inspected constructor entry 0x14123B720 initializes class vtables/members but contains no direct non-null assignment to +0x2D00. Across the current executable-wide direct-displacement pass, the observed references are reads by callback/lifecycle routines plus the destructor clear; no direct non-destructor store or lea this+0x2D00 registration callsite was found.

Do not conclude the optional listener is always null: helper-based registration, an aliased adjusted base pointer, generic container population or an object-copy path have not been excluded. The safe boundary is that the concrete class, writer/registration path and live non-null state remain unproven.

### 19.4 G01 implications and next investigation

- The PartyUserInfo callback at slot +0x40 is only one of many optional listener dispatches. The unconditional global second-collection merge and MissionMsgDispatcher side effects still occur separately in the success wrapper.
- This optional listener surface may be relevant to Lobby/Atelier UI state, but no direct call/data edge yet proves it controls the Event Map or fixes the blank page.
- Next: follow the CTRLobbyUI owner/subobject at +0x2C80, the listener container's child insertion helpers, and the caller paths that establish +0x2D00; then correlate an actual non-null listener state with an Atelier/Event Map callback before changing Server behavior.

No Server C#, DB or Client resources were changed. No build, DB runtime, Server startup or live Client test was performed.


## 20. PartyUserInfo root-map lookup exposes a missing fdType=28 primary root in the shipped ConditionGroup resource — 2026-12-29

This is a static Client/resource compatibility finding, not yet a live-runtime diagnosis. It refines the root lookup and resource ownership in §17.

### 20.1 The D60 context and root map are distinct from its parent/resource pointers

The D60 context constructor at `0x14172C210`:
- initializes an intrusive ordered-map sentinel at `this+0x00`;
- stores the parent `CMissionMsgDispatcher` singleton pointer `0x142B648D0` at `this+0x10`;
- initializes separate vectors/trees from `this+0xD20) onward.

Therefore `D60+0x00` is the per-context root map; `D60+0x10` is a backpointer to the dispatcher, **not** another map. The Mission resource context is separately obtained from `dispatcher+0x08`. Do not conflate `D60+0x10` with `MissionResourceContext+0x10`, which is one of the ConditionGroup aggregate indexes described in §18.

### 20.2 D050 uses the PartyUserInfo ID as a root-map key

PartyUserInfo wrapper `0x141625C40` dispatches pairs `(48,1),(27,1),(28,1),(93,1)` through the outer dispatcher operation-1 route. Type-1 case calls `0x14172D9D0`; D9D0 increments the ID-indexed counter and then calls `0x14172D050` with the same ID as EDX and the D60 context as RCX.

At `0x14172D050`:
- the ID is saved in R15D;
- the function reads the ordered-map sentinel from `[D60+0x00]`;
- searches node key `[node+0x20]` against R15D;
- only after a matching root node is found does it walk that root's child/dependent entries and perform the associated ConditionGroup/evaluator checks.

When the root lookup misses, control goes to `0x14172D4DB` rather than the child-record loop at `0x14172D190`. This skips the per-root child/dependency walk for that ID. D050 has later cleanup/other temporary-list paths; this report does not claim that every possible side effect of the entire function is absent on a miss. The confirmed negative is that no root-specific child list can be processed without a root node.

### 20.3 Type-9 / C8A0 is the resource-derived root creation path

The dispatcher Type-9 case at `0x141722A0B–0x141722A27` obtains the D60 context pointer from the dispatcher record's +`0x10` slot and calls `0x14172C8A0` with the incoming GroupNum.

C8A0 then:
1. follows `D60+0x10` to the parent CMissionMsgDispatcher;
2. follows `dispatcher+0x08` to the Mission resource context;
3. searches the ConditionGroup primary GroupNum map at `MissionResourceContext+0x00` using the incoming GroupNum;
4. obtains the retained primary row pointer from the matched node payload;
5. reads the DWORD at row+`0x08`, which is the resource row's `fdType`;
6. uses that `fdType` as the key for the D60 root map at `D60+0x00`, creating the root keyed by that type when absent and adding the GroupNum association under it.

The only direct callsite to `0x14172C8A0` in the inspected Mission dispatcher disassembly is the dispatcher Type-9 case. The only explicit inner operation-9 send to `0x1417224E0` in this Mission path is in Type-10 dependency builder `0x14171B4B0` at `0x14171B637–0x14171B645`, where the extracted linked values are sent as GroupNum inputs to Type-9. Thus the resource-derived root population path is: ConditionGroup dependency -> Type 9(GroupNum) -> C8A0 -> D60 root keyed by primary row fdType.

### 20.4 Primary GroupNum map retains the first row for each group

ConditionGroup loader code around `0x14171E53A–0x14171E5F9`:
- reads fdGroupNum from the parsed row;
- searches the primary map at `MissionResourceContext+0x00` by that GroupNum;
- when an existing node for the same GroupNum is found, it skips allocating/replacing the primary node at `0x14171E58C–0x14171E5F3`;
- regardless, it calls `0x141721760` for the ConditionNum/GroupNum aggregate indexes.

For a group with multiple ConditionGroup rows, C8A0 therefore resolves the single primary map record retained for that group, not every secondary ConditionNum aggregate row. The associated ConditionNum rows still exist in the secondary indexes; they are not the row C8A0 reads to choose the D60 root key.

### 20.5 Resource census: fdType 28 is never the retained primary row type

Research resource revision: `Vaelith7K/TalesRunner-R188607-Server-Research` main; ConditionGroup blob `153ac214aa96134edf33c6b3d32bf4758f303804`; header `fdConditionNum,fdGroupNum,fdType,fdOperatorType,fdGoalPoint,fdAccumulative`.

Full census:
- 48,017 ConditionGroup rows across 10,137 distinct fdGroupNum values.
- fdType 27: 9 rows, each is the first/primary row of its group (groups 3691–3699).
- fdType 28: 9 rows, but **zero** are first/primary rows. They are secondary rows in the same groups 3691–3699. Each of those groups has a primary fdType 27 row followed by a secondary fdType 28 row.
- fdType 48: 37 rows across 23 groups; 16 are primary rows.
- fdType 93: 35 rows; 19 are primary rows.

The critical distinction is not simply that "some fdType 28 rows exist." The root creator C8A0 reads the retained primary row's +0x08 fdType. For the current resource, none of the primary GroupNum records carries fdType 28. Type-9 events for those nine groups create/use root 27, not root 28.

### 20.6 Consequence for PartyUserInfo's four operation-1 keys

The success wrapper explicitly posts counter pairs for 48, 27, 28 and 93. The Type-1 handler increments the counters for all four IDs; then D050 tries to find each matching D60 root.

For the current Research ConditionGroup resource and the traced Type-9 root-creation path:
- 27, 48 and 93 have primary GroupNum rows capable of creating roots with those fdType keys, provided their corresponding Type-9 GroupNum messages are actually generated.
- 28 has no primary GroupNum row capable of creating a root keyed 28 through C8A0. Its nine ConditionGroup rows are secondary within groups whose retained primary row is fdType 27. Therefore, absent an alternate root writer or different installed resource revision, PartyUserInfo operation-1 value 28 increments its counter but D050 cannot find a matching root-28 entry and skips that ID's root-specific child/dependency walk.

This is a concrete Client resource/code-path mismatch candidate. It is **not** proof of the live blank Atelier Map cause: Type-9 events for the relevant groups, actual D60 contents, installed resource identity, alternate root writers and UI dependency remain unverified. It also does not justify seeding Server DB GroupList rows or changing PartyType.

### 20.7 Proof boundary and next action

Confirmed statically:
- D60+0 is the root map; D60+0x10 points back to the dispatcher; dispatcher+0x08 provides Mission resource context.
- D050 root lookup is keyed by the PartyUserInfo ID and must find a node before traversing per-root child records.
- Type-9/C8A0 derives D60 root keys from fdType at +0x08 of the primary ConditionGroup row selected by fdGroupNum.
- The current ConditionGroup resource has no primary fdType=28 row; its nine fdType=28 rows are secondary to fdType=27 in groups 3691–3699.

Still open:
- Whether any alternate path populates D60+0 root 28 independently of Type-9/C8A0.
- Which linked GroupNum/Type-9 events are actually emitted for the affected Client session and whether roots 27/48/93 exist at runtime.
- Whether this missing root contributes to the blank Atelier Event Map or only affects a subset of Mission/condition progress.
- Live `usp_competitionEvent_partyUserInfo` definition/result rows and the populated first/second collection wire mapping.

Next:
1. Trace all writes/copies into D60+0 and the D60 instance lifecycle to rule in/out alternate root-28 population.
2. Trace the PartyUserInfo operation-1 D050 root-miss behavior through the final caller/notification/UI consumer; compare the four categories.
3. Confirm installed Mission resource revision against Research blob before making any runtime conclusion.
4. Continue requesting live PartyUserInfo stored-procedure body/results; do not modify serializer or database until the actual row-to-wire schema is established.

No Server source, SQL/DB or Client resource was changed. No Release build, live DB query, Server startup or live Client test was performed.


## 21. D60+0 root-map writer audit (2026-12-29)

Client artifact: Library `trgame_unpacked(1).exe`, SHA-256 `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`. The materialized binary was hashed again in this pass and matches the artifact used for the earlier disassembly. This section is static executable analysis; it is not a runtime memory capture.

### 21.1 D60 lifecycle and root-map identity

- The Mission dispatcher singleton at `0x142B648D0` initializes the D60 context at `0x141722280`; the allocation size is `0xD60`, followed by the constructor call at `0x1417222F6` to `0x14172C210`.
- In the constructor, D60+0x00 receives the ordered-map sentinel/head. D60+0x10 receives the dispatcher pointer (`0x142B648D0`); it is a backpointer, not a second index. ResourceContext is reached through dispatcher+0x08.
- A whole-.text direct E8 callsite scan found one direct constructor call to `0x14172C210` at `0x1417222F6`. This describes the statically observed singleton construction path; it does not exclude indirect construction or a different installed binary.

### 21.2 Root insertion path found

- Generic outer dispatcher operation 9 reaches `0x14172C8A0` from the switch case at `0x141722A0B–0x141722A27`; the direct callsite is `0x141722A27`.
- C8A0 receives D60 in RCX and GroupNum in EDX (`mov rsi,rcx`, `mov ebx,edx`). It follows D60+0x10 to the dispatcher, then dispatcher+0x08 to ResourceContext; looks up GroupNum in the primary ConditionGroup map at ResourceContext+0x00; reads the retained row's DWORD at +0x08 (fdType); and uses that value as the key in the D60+0x00 root map.
- If the key is absent, C8A0 allocates the root node, writes the fdType key at node+0x20, and inserts it through `0x14002A880` at `0x14172CAE0` with RCX=D60. It then attaches/updates the GroupNum-specific data under that root.
- A scan of all direct E8 relative calls across the Client .text found exactly one direct call to `0x14172C8A0`: `0x141722A27`. Within this statically traced direct-call route, Type-9/C8A0 is the only direct root-creation path found.

### 21.3 Similar tree insertions that are not D60+0 root writers

- The insertion at `0x14172D025` belongs to the adjacent handler `0x14172CEA0`. It first advances the D60 pointer to D60+0xD20 (`lea r14,[r14+0xD20]`) and passes that member as RCX to the generic tree insertion helper. It therefore updates the separate +0xD20 map, not the root map at +0x00.
- The insertion at `0x14172D6C0` is inside D050 and uses RCX=D60+0xD50. That is the replay map, not the root map. Its key is the incoming ID and its value includes the derived record/vector data.
- The additional local-tree insertions around `0x141733058` use a stack-local tree (`lea rcx,[rbp-0x29]`); they do not pass D60 as the root-map container. The `0x1417334D1` insertion is likewise into the temporary map supplied by its caller after looking up an existing root; it is not a new D60+0x00 root insertion.
- These distinctions close the previously suspicious direct helper sites; they do not prove that every indirect function-pointer or memory-copy operation in every execution path is impossible.

### 21.4 D050 root-miss behavior is not a total no-op

- D050 `0x14172D050` searches the ordered map at D60+0x00 using the incoming PartyUserInfo ID. If the root lookup fails, control branches to `0x14172D4DB`, bypassing the root-specific child/dependency loop beginning at `0x14172D190`.
- The root-miss path still handles other accumulated temporary data. When the relevant temporary vector is non-empty, it builds a message and calls the outer dispatcher `0x1417224E0` with operation 15. When a replay vector is available, it inserts an entry keyed by the incoming ID into D60+0xD50 at `0x14172D6C0`.
- The existing replay route `0x14172D8D0` later emits type 16 into the separate dispatcher+0x18 state context. Consequently the accurate statement is: **a missing root skips that ID's root-specific dependency traversal, but does not prove that the full D050 call has no side effects or that no other operation/replay is emitted.**

### 21.5 Updated conclusion and proof boundary

For the current Research ConditionGroup blob `153ac214aa96134edf33c6b3d32bf4758f303804`, fdType 28 appears in nine secondary rows and in zero retained primary GroupNum rows. Since C8A0 derives its D60 root key only from the retained primary row, the traced Type-9 path cannot create root 28 from this resource. The whole-.text direct-call scan and the candidate helper-site checks found no alternate direct D60+0 root writer.

This strengthens the static fdType-28 mismatch candidate, but it does **not** prove that the live Atelier Event Map is blank because of this condition. Still unverified: the exact installed Mission resource revision, whether the relevant Type10/B4B0 dependency messages are emitted in the affected session, actual runtime D60 roots, and whether the UI depends on this particular root. The D60 root map is Client-local memory; adding a speculative Server DB row or changing the PartyUserInfo serializer cannot by itself insert a missing Client root. Do not use old 2021 database rows as a substitute for this Client resource path.

Next:
1. Trace the Type10 → B4B0 → operation-9 producer for the ConditionGroup groups 3691–3699 and verify which GroupNum messages are actually generated for the relevant session; retain the distinction between a GroupNum input and the fdType-derived root key.
2. Verify the installed Client Mission/ConditionGroup resource identity against the Research blob before any live-runtime conclusion.
3. Continue PartyUserInfo wire/DB contract work separately: establish nested row semantics and footer/second-collection field meanings before replacing the flat populated serializer or designing new tables/procedures.
4. Keep the optional CTRLobbyUI listener and the raw599/raw302 Client ACK work as separate G01 questions; do not connect them to this root-map issue without an observed call/data-flow edge.

No production C#, SQL/DB, or Client resource was changed. No build, Server startup, live DB query, runtime memory capture, or live Client test was performed.


## 22. Reclassification of fdType-28 / ConditionGroup 3691–3699 (2026-12-29)

This section narrows the interpretation of §21. The prior static observation remains valid (the primary GroupNum lookup selects a retained primary row and reads its fdType), but the absence of primary fdType 28 in groups 3691–3699 is **not evidence that the R188607 Atelier Event Map needs a separate root 28**.

### 22.1 Resource cross-check identifies a legacy Chaos War mission family

The Research resource files were decoded using their actual encodings (ConditionGroup and GroupList UTF-8; MissionInfo UTF-16LE):

- `essenmissionconditiongrouplist.txt` (blob `63760bde61c1836a1bbe0880357c5fddbc4286bb`) contains:
  - `2992,70,3691`
  - `2993,71,3692`
  - `2994,72,3693`
  - `2995,73,3694`
  - `2996,74,3695`
  - `2997,75,3696`
  - `2998,76,3697`
  - `2999,77,3698`
  - `3000,78,3699`
  These are `fdNum,fdMissionNum,fdGroupNum`; the GroupNum 3691–3699 is not the GroupList fdNum.
- `essenmissionconditiongroupdesc.txt` (blob `d7e8c5b938f7d69339f04da4e0677497b8bd8d86`) labels 3691–3699 as contribution-point acquisition groups for nine Chaos War maps (Korean text).
- `essenmissioninfo.txt` (blob `adcd2afaf3971d40261bd04ce7c2b0b61eef3851`) defines Mission 70–78 as joining the corresponding Chaos War maps. Their start/end fields are the legacy `2021-01-01 00:00:00` to `2021-01-01 23:59:59` window. Descriptions set contribution-point thresholds matching the ConditionGroup Type28 goals (1000/5000/5000/1000/2500/1000/1000/1000/2500).
- In `essenmissionconditiongroup.txt` (blob `153ac214aa96134edf33c6b3d32bf4758f303804`), each group 3691–3699 is ordered as primary Type27, an intervening Type0 row, then secondary Type28. Type28 is therefore a child condition within these groups, not their primary row. A root keyed by the primary fdType27 is consistent with this layout; a separate primary fdType28 root is not required by these rows.

These resource links identify a legacy Chaos War mission family, not the `2025_atelier` resource or a demonstrated dependency of the blank Atelier Event Map. The root-28 observation must not be used as the cause of the G01 Event page failure without a new direct evidence edge.

### 22.2 Type10 / B4B0 is a separate relation context, not an alternate D60 root writer

Further disassembly of the same Client EXE (SHA-256 unchanged: `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`) resolves a prior overstatement in the earlier Type10 note:

- Dispatcher case at `0x141722A31–0x141722A4D` calls `0x14171B280` (B280) with the context pointer from `[dispatcher+0x18]` and the incoming DWORD from the packet. It does not pass D60 (`[dispatcher+0x10]`) and does not call C8A0.
- B280 looks up the incoming condition key in that separate context's resource map, clones its 0x50-byte aggregate, then calls B4B0 (`0x14171B4B0`).
- B4B0 calls CC30 (`0x14171CC30`) to extract each stored row pointer's DWORD at +0x04 (fdGroupNum), then constructs reciprocal associations in the +0x18 relation context: GroupNum keys are associated with the incoming condition key. It is an index/link builder; it does not directly dispatch Type9 or write D60+0x00.
- A distinct dispatcher branch at `0x141722C38` later calls B8F0 (`0x14171B8F0`) against the +0x18 relation context. B8F0 emits the stored follow-up values through outer operation `0x15` (decimal 21) at `0x14171BA17`, then removes the processed relation entry. It is not the Type9/C8A0 path.
- C8A0's sole direct E8 caller remains the Type9 switch case at `0x141722A27`; B280/B4B0 are not an alternate D60+0 root writer.

### 22.3 Corrected proof boundary and next focus

- **Ruled out as current G01 cause:** using the nine secondary Type28 rows under groups 3691–3699 to claim Atelier needs a root28; those rows map to Missions 70–78 / legacy Chaos War.
- **Still established:** Type9/C8A0 creates D60 roots from the retained primary ConditionGroup row's fdType. The only direct C8A0 callsite found in the inspected .text is `0x141722A27`.
- **Not established:** whether any installed `2025_atelier` Mission/resource record relies on a different primary Type/fdType; whether this mission path is used by the current Event page; and whether the live Event blank is caused by any D60 map condition.
- Do not continue spending the next G01 batch tracing groups 3691–3699. Resume the PartyUserInfo Client wire/DB contract and the actual Atelier-specific call/data path. No Server C#, SQL/DB or Client resource was changed; no build, live DB query, runtime memory capture or live Client test was performed.

## 23. Atelier TeamIndex / PartyType crosswalk (2026-12-29)

See the new focused report reports/R188607/G01_Atelier_2025_PartyType_TeamIndex_Crosswalk.md.

- Current eventchannelgameroomui.data entry 8 is 2025 Atelier and sets TeamIndex1=148; GameRoomUI parser 0x1401D5389–0x1401D53A9 stores it as WORD at object+0x3BFC.
- Client room-count consumer 0x1401D66BA–0x1401D66EA counts room entries matching this base; second consumer 0x1401D8748–0x1401D877C separately matches the base and base+1. Thus 148/149 is the current adjacent room-index pair.
- The older Last Chaos GameRoomUI row has TeamIndex1=127; Winter2024 Scenario names Devil=127 / Angel=128. Atelier Scenario still contains 127/128, indicating copied legacy values rather than a verified current Atelier PartyJoin mapping.
- Type47's PartyType gate separately allows 148/149. ItemPoint resource has four rows for PartyType148 only; no row149 does not invalidate the second team.
- Server TryLoadExistingParty selects the latest UserCompetitionEventPartyInfo row by UserNum without an EventType condition. LoadPartyOntoAccount applies it as an override. EnsureDefaultSubParty chooses the first mapping or returns 0. Therefore log PartyType149/SubPartyType0 may be a legacy persisted row or login state; correlate resolution-source log before using it as a new EventType34 seed.
- Do not patch DB or serializer yet. MemberCount, semantic team labels, SubPartyType and PartyUserInfo nested data remain open.

## 24. PartyUserInfo listener-offset false lead closed (2026-12-29)

- Callback wrapper 0x141625C40 dereferences [CTRLobbyUI+0x2D00], then reads the listener pointer from child-object +0x30 and calls its vtable +0x40.
- The earlier candidate stores at 0x14123EC76 and 0x141245D7C write this+0x2D30, a direct base-object member, not the nested [child+0x30] slot. The latter allocates/stores a 0x50-byte object in a separate method; no class/slot equivalence was established.
- The direct [r14+0x2D00] store at 0x14123BD70 writes zero during cleanup after the existing child pointer has been traversed/released. It is not a non-null listener registration.
- No non-null writer to CTRLobbyUI+0x2D00 or child+0x30 was identified. This remains unresolved and should not be pursued by treating +0x2D30 as the listener slot. Generic registration helpers or indirect assignment remain possible.


## 26. Live PartyUserInfo SP multi-event rows and R188607 header selection (2026-12-30)

The deployed `usp_competitionEvent_partyUserInfo` body supplied by the user joins `UserCompetitionEventPartyInfo` to `EssenCompetitionEventInfo` on PartyType, filters only by UserNum, and returns PartyType, point, accPoint, rewardLevel, eventType, SubPartyType and ReceivedSeasonPassRewardLevel. It has no ORDER BY.

The old C# consumer ignored PartyType and overwrote the outgoing header SubPartyType for every row; the final row was therefore nondeterministic and could belong to an older event.

R188607 now has an overload that reads both PartyType and EventType:
- it sets the ACK header SubPartyType only when row EventType equals the active EventType and row PartyType equals the effective PartyType;
- it preserves every returned event row in the Client collection;
- it writes zero into the Account SubPartyType when no active SubParty mapping exists, rather than retaining a value from an older event.

The legacy overload remains for non-R188607 profiles. The wire serializer itself is unchanged. This DB result set provides scalar fields only and does not define the Client parser's nested byte-pair maps, footer DWORDs or second keyed collection; do not claim the populated serializer is now compatible.

## 27. Reconfirmed direct TypeID47 consumer and separation from stage-card eligibility — 2027-01-02

### 27.1 First collection has a direct EventType34 → TypeID47 point consumer

- The first top-level PartyUserInfo collection is keyed by the row's BYTE `eventType`; the two following DWORDs are retained as the key's `point` and `accPoint` values in the Client pair store at `CNetClientManager+0x96F0`.
- Client method `0x14016E940` is a TypeID47-side consumer: it reads the currently selected EventType from `this+0x1E8`, looks up that key in `CNetClientManager+0x96F0`, and takes the first DWORD from the pair for the point display/property update path.
- The TypeID47 constructor/setting path already uses `useCompetitionEvent` as the selected active event number; current known R188607 value is 34. Thus a PartyUserInfo first-collection row with `eventType=34` supplies the point data that the TypeID47 page reads.
- The request/ACK route is raw327 / logical358. The ACK header PartyType/SubPartyType is read before the first-collection loop and stored at manager `+0x9788/+0x978A`; PartyType148 passes the previously recovered TypeID47 gate.

### 27.2 The remaining collections are separate state updates, not proven Join-card gates

- The `+0x2158` event-manager vtable resolves to `CTRNetEventHandler` wrapper `0x141625C40`. It conditionally forwards data to the optional CTRLobbyUI listener at `CTRLobbyUI+0x2D00+0x30`, slot `+0x40`.
- Independently of that optional listener, the wrapper merges the second parsed collection into a Client global state model at `0x142B045F0+0x40`; two footer DWORDs are copied into the payload for keyed record 20001 at offsets `+0x48/+0x4C`.
- The wrapper also submits four fixed MissionMsgDispatcher type-1 pairs `(48,1)`, `(27,1)`, `(28,1)`, `(93,1)`. Those update/replay the generic Client mission/condition state path. They are not RoomKind IDs and must not be inserted into the Atelier stage or RoomKind tables.
- The current evidence establishes PartyUserInfo's direct TypeID47 use for the EventType34 point pair and its separate Mission/global-state side effects. It does **not** establish that the nested collections or the four message IDs decide whether Join_1…Join_10 exist or are eligible.

### 27.3 Exact Server comparison and remaining uncertainty

- Current `CompetitionEventHandle.competitionEvent_partyUserInfo` reads result columns `partyType`, `eventType`, `SubPartyType`, `point`, `accPoint`, `rewardLevel`, and `ReceivedSeasonPassRewardLevel`; for R188607 it selects the outgoing header SubPartyType only from the active EventType34/effective PartyType row, but preserves every returned event row in the list.
- Current `CompetitionEvent_PartyUserInfo` writes the initial row fields `eventType`, `point`, `accPoint`, then widens `rewardLevel` into the DWORD that Client reads as `nestedCount`. It then writes `ReceivedSeasonPassRewardLevel` as a DWORD, another DWORD zero, and one final DWORD after all rows.
- Client instead expects `nestedCount` BYTE key/value pairs plus one trailing BYTE per first-level row, then two footer DWORDs and a separately counted second collection. The C# model has no corresponding pair-list fields, trailing flag or second top-level collection model.
- The zero-row Server branch writes exactly three DWORD zeros after the first count, which matches the Client's two footer DWORDs plus a zero second-collection count. This is structural layout parity for the empty path only.
- For a populated row, the first three row fields align with the TypeID47 point pair, but the remaining serialized data is not the Client's nested grammar. The actual runtime row count and values for the affected user are not present in the current analysis workspace; do not assume that the procedure returns zero rows or that `rewardLevel` equals the required nested count.

### 27.4 G01 decision

- Keep PartyUserInfo as a confirmed source for TypeID47 EventType34 point data; do not conflate its payload with raw1409 PartyInfo, raw1453 TodayGame, raw2117 SeasonChannelSchedule, raw694 PlayerCount or raw207 QuickJoin.
- The populated serializer mismatch needs a later source-backed correction for point/reward/mission state. It is not yet a proven gate for the ten Atelier stage entries. Do not add guessed nested key/value pairs or alter reward levels to zero.
- The immediate stage-list investigation remains the Server-backed predicates consuming the raw2117 schedule/list and the local Atelier RoomInfo rows. The later room-entry metadata (RoomKindInfo/MapInfo/PlayerCount) remains a separate playability gate.

Verification: current Server source was fetched from the active branch and compared against the SHA-verified Client disassembly and existing report evidence. No production Server change, DB mutation, C# build, AgentServer restart or live Client test was performed in this addendum.