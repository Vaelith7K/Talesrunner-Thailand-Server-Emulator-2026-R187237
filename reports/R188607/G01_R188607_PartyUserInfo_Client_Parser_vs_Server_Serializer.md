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
