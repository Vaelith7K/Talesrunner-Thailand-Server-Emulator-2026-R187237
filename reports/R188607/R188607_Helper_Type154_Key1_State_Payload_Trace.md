# R188607 Helper Condition Type 154 — Key 1 and State Payload Trace

Date: 2026-12-15
Target Client: R188607
Client EXE: `trgame_unpacked(1).exe`
Verified SHA-256: `9b7526b6b2bc49864e47cada8111c84923b9246c8d8dff4382358b241713057a4`
Opcode CSV: `trgame_unpacked_opcode(2).csv`
Opcode CSV SHA-256: `0e79f33d391291d48376bb6585e6e6ed52a30c317ec1ab5ccc363ba32cc0397b`

## Result

The Type-154 evaluator does not take its map key from ConditionNum or fdGoalPoint. It queries Individual Record condition-state Map Key **1**, reads the mapped DWORD (backed by state offset +0x08), and converts it by integer division by 100. The value at state +0x08 is populated by a separate 24-byte Client callback payload. The raw Server message that supplies that callback payload is not yet identified.

This supersedes the earlier tentative wording in `R188607_Helper_Condition_Client_Evaluator_Dispatch.md` that described the key as being read from condition data.

## 1. Evaluator dispatch and exact key

Function: `0x14172DC30` (the Helper condition achieved-point evaluator).

- Prologue initializes `r12d = 1` at `0x14172DCD6`.
- The switch dispatches on the condition type stored at `[r14+0x08]`; Type 154 reaches case block `0x141732135`.
- In that block, `r12d` is copied to a stack DWORD and passed as the lookup key through `0x1405CB370`.
- The lookup compares the returned tree node through `0x140072310`; if absent, it uses `0x1400E8A30` with the same key, then reads the mapped DWORD.
- The result is scaled by the signed-integer magic multiply/shift sequence for division by 100 before returning as the achieved value.

No instruction on the Type-154 branch replaces `r12d` before it is used. The key is therefore constant 1 for this branch, not the condition record's ConditionNum or GoalPoint.

## 2. Map Key 1 backing field

Initializer: `0x141104DE0`, operating on the state object returned by `0x141105000`. The map object is exposed at state +0x40 by `0x1411050D0`.

The initializer inserts these relevant entries:

| Map key | Backing state field |
|---:|---|
| 1 | DWORD +0x08 |
| 2 | DWORD +0x04 |
| 3 | DWORD +0x0C |
| 5 | DWORD +0x10 |
| 6 | DWORD +0x14 |
| 7 | DWORD +0x18 |
| 8 | DWORD +0x2C |
| 9 | DWORD +0x28 |
| 10 | DWORD +0x20 |
| 11 | signed WORD +0x1C |
| 12 | DWORD +0x30 |
| 13 | DWORD +0x24 |
| 14 | DWORD +0x34 |
| 15 | DWORD +0x38 |

Thus Type 154's source value is the DWORD at state +0x08, not the Individual Miscellaneous counters at +0x28 through +0x38.

## 3. Client callback that writes the Type-154 field

Function: `0x1415ED490`.

- The second argument (pointer in RDX, saved in RDI) is copied as a contiguous 24-byte block into the global state object:
  - first 16 bytes: `[RDI+0x00..0x0F]` -> state +0x04..+0x13;
  - next 8 bytes: `[RDI+0x10..0x17]` -> state +0x14..+0x1B.
- Therefore the DWORD written to state +0x08 is the second DWORD of this callback payload, at payload offset +0x04.
- After the copy, the callback allocates an 8-byte event record containing DWORDs `0x9A` (154) and `1`, then passes it to the Client Mission manager via `0x1417224E0`.

This directly links the 24-byte callback payload's second DWORD to the Client's Type-154 progress notification. The function is reached through an indirect callback table; the originating raw packet / dispatch registration and the semantic name of the 24-byte record remain unproven.

Adjacent callback `0x1415ED570` is raw1124 `eServer_INDIVIDUAL_MISCELLANEOUS_NOTIFY`; its parser reads 32 bytes and the callback copies all 32 bytes to state +0x1C..+0x3B. It does not emit the same Type-154 event.

## 4. Distinguish from other locally updated condition counters

The previously inspected action-updater functions are separate:

- `0x1411050F0` updates fields used by keys 8, 9, 10, 11, 12, etc. based on item/event metadata.
- `0x141105220` routes to the updater at `0x141104B90`, which increments state fields +0x1C and +0x20 for specific metadata cases.
- `0x1411052B0` increments +0x30, +0x34, +0x38, or +0x24 for explicit selector values 12, 14, 15, or 13.

These do not write state +0x08. Therefore it is not proven that the Helper Type-154 mission is advanced by Alchemist Mix/Enchant operations. The 24-byte callback payload is the visible writer for the field used by Type 154 in this analysis.

## 5. Server cross-check and remaining gap (historical; superseded by the crosswalk report)

- Current Server `AlchemistHandle.cs` handles the inspected Mix/Enchant/Disjoint/History routes; no matching 24-byte user-stat response path was established in that handler.
- Current Server `StatSystemHandle.cs` handles SavePage, SetPageNum, and SaveTitle. `StatSystemMyInfoAck` serializes a variable page/title/node structure, not this fixed 24-byte callback block. Do not equate the callback with StatSystem MyInfo without a Client dispatch trace.
- The Server source does not yet identify the message that provides the callback's 24 bytes or the authoritative database source for the second DWORD.

## 6. Exact next steps

1. Identify the indirect callback table / registration that invokes `0x1415ED490`, then trace backward to the Client receive parser and raw opcode.
2. Match the 24-byte callback record to the corresponding Server ACK/notify serializer and field source; use only an existing proven Server source or implement a new source after the contract is established.
3. Re-evaluate Helper Condition Type 154 using the exact key-1 field and source; do not attribute it to Mix/Enchant counters.
4. Keep class-2904 reward grant and Helper step idempotency as separate unresolved blockers.

Verification: static Client EXE disassembly (SHA-256 verified) and Server source inspection. No runtime, packet capture, database, build, or live Client test. No production source/opcode/SQL/config change.


## Follow-up — callback table boundary

Historical note, superseded by the receive-dispatch crosswalk below: callback `0x1415ED490` is an RTTI-backed `CTRNetEventHandler` virtual callback. It is reached by raw1989 `eRoom_INDIVIDUAL_GAME_RECORD_NOTIFY`; its vtable owner and raw receive parser are now identified.


### Callback table position refined

- Correct vtable base is `0x141F51F08`, with COL pointer `0x142689728` resolving to `.?AVCTRNetEventHandler@@`.
- `0x1415ED490` is vtable slot292 at `0x141F52828`; `0x1415ED570` is slot293 at `0x141F52830`.
- The previously reported local slots25/26 were based on treating a subrange as the table base and are withdrawn. Raw IDs are established by the Client receive dispatcher, not by slot numbers.


## 2026-12-15 follow-up — paired 24-byte state callbacks

Further disassembly of `0x1415ED490` and its adjacent table entry `0x1415ED570` shows a contiguous state-write pattern:

| Callback | Source | Destination | Visible Type154 event |
|---|---|---|---|
| `0x1415ED490` | RDX payload +0x00..+0x17 (24 bytes) | state +0x04..+0x1B | Yes: emits (154,1) |
| `0x1415ED570` | RDX payload +0x00..+0x17 (24 bytes) | state +0x1C..+0x33 | No matching Type154 event |

Both callbacks obtain the same state object through `0x141105000`, perform the same gate checks against the session/global state rooted at `0x14003B050` and offset +0x5430, and copy their respective 24-byte blocks only when the gate allows it. The destination ranges are adjacent and non-overlapping: callback A writes 24 bytes to +0x04..+0x1B and callback B writes 32 bytes to +0x1C..+0x3B, together populating a contiguous 0x38-byte region from +0x04 through +0x3B.

This makes the pair a stronger structural candidate for a two-part state update than treating the first 24-byte payload in isolation. It still does not prove the two callbacks are invoked by one network packet, share a raw opcode, or are registered through the same receive parser. The raw receive path and callback owner remain unresolved.

Type154's evaluator reads map key1 -> state +0x08, which is the second DWORD of callback A's 24-byte payload. Callback B's 32-byte write begins at +0x1C and therefore does not supply the Type154 key1 field.

### Static boundary check

- Disassembly confirms the writes and event emission described above.
- The pointer array at `0x141F52760` contains these two callback pointers at slots25/26. A direct code reference to the array base has not been found; no packet opcode can be assigned from the slot numbers.
- No Server packet serializer/handler or authoritative DB source has yet been matched to these callbacks.

Verification remains static Client disassembly plus Server source inspection only. No build, runtime, packet capture, DB, or live Client test.


## 2026-12-15 definitive receive and Server source correction

The full receive/Server crosswalk is now documented in `R188607_Helper_Type154_IndividualGameRecord_Receive_And_Server_Crosswalk.md`. Key corrections to the earlier intermediate notes:

1. Callback A `0x1415ED490` is invoked by Client raw1989 `eRoom_INDIVIDUAL_GAME_RECORD_NOTIFY`, not an unidentified/Alchemist callback. The parser reads exactly 24 bytes and invokes `CTRNetEventHandler` vtable slot292 (`+0x920`).
2. Server `GameRoom_UpdateIndividualGameRecord` writes six DWORDs in order: playCount, distance, clearCount, firstCount, secondCount, thirdCount. The second DWORD is the Server-returned `distance` column. Room logical1451 maps to raw1989 through the R188607 RoomOpcodeTranslator; RoomServer Account.SendAsync applies that translator.
3. Type154 evaluator key1 maps to state +0x08, the second DWORD of raw1989, and scales it by /100. Therefore the proven Client metric is Individual Game Record distance /100.
4. Callback B `0x1415ED570` is raw1124 `eServer_INDIVIDUAL_MISCELLANEOUS_NOTIFY`, whose parser reads 32 bytes and invokes vtable slot293 (`+0x928`). Callback B copies 32 bytes (two 16-byte movups blocks) into state +0x1C..+0x3B. Earlier notes saying it copied 24 bytes are incorrect and withdrawn.
5. The callback table is the RTTI-backed `CTRNetEventHandler` vtable at base `0x141F51F08`, with COL `0x142689728`. The prior claim that the subrange around `0x141F52760` had no COL was caused by an incorrect table-base calculation and is withdrawn.

The RoomServer callsite verified in this pass is `GameModeHandle.GameMode_MiniGame_RoundThread`, which sends the individual record update after its result path. The SQL body of `usp_IndividualRecordUpdateGame` remains unavailable; do not infer how it aggregates or transforms distance. No Reward Step handler or DB write has been implemented yet.
