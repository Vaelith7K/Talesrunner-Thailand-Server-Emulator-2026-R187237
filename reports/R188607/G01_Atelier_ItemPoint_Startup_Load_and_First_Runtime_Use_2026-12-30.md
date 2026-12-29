# R188607 2025 Atelier ItemPoint — Startup Load and First Runtime Use

- Date: 2026-12-30
- Client executable: trgame_unpacked(1).exe
- SHA-256: 9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4
- Research resource: script/clientiteminfo/essencompetitionevent_itempoint.txt
- Resource blob: c09f2a1c6b14c18e4502396b421df2be046a4ef8
- Active Server branch: work/r187237-room-inner-opcode-compat

## 1. Resource row contract

The Client resource header is:

```text
fdItemNum,fdPoint,fdPartyType,fdAddSeasonPassPoint
```

The four PartyType-148 entries are:

| ItemNum | Point | PartyType | AddSeasonPassPoint |
|---:|---:|---:|---|
| 132388 | 100 | 148 | false |
| 132394 | 1,000 | 148 | false |
| 132400 | 10,000 | 148 | false |
| 132406 | 50,000 | 148 | false |

These are ItemPoint resource values, not a team scoreboard. Atelier points are personal per-player score as clarified by the user. PartyType 149's role is still not established by these rows.

## 2. Startup loader and parser

- Startup setup references the path at 0x141907842 (path VA 0x142527af8).
- Startup dispatcher 0x140CE5200 calls parser 0x140CE2E40 at 0x140CE5622 with RCX equal to the resource object and RDX equal to the filename.
- Parser prologue sets R14=RCX; at 0x140CE2FE1–0x140CE2FEB it adds 0x160 and clears the old map container. Accepted lines pass through three integer conversions at 0x140CE338F, 0x140CE344A, and 0x140CE3505.
- At 0x140CE35A0–0x140CE35D5, the parser allocates a 12-byte row when needed and writes the first two converted DWORD values to row bytes +0..+7 and the third converted value, widened from WORD, to +8..+11. This storage matches the order of the first three CSV columns (fdItemNum, fdPoint, fdPartyType). The fourth boolean is not parsed/stored by this observed parser function; whether another path consumes it remains open.

## 3. First runtime use: presence filter only

A cross-reference scan found function 0x140CE6B60 and its single caller 0x14011C646:

- Caller 0x14011C646 obtains an object from 0x140031CD0, passes a source list at [r14+0x14B0] and two temporary value ranges, and calls 0x140CE6B60.
- 0x140CE6B60 iterates candidate pointers in a range held by its object argument ([object+0xF8] through [object+0x100]).
- At 0x140CE6C1D, it checks candidate [candidate+0x160] != 0. It then compares candidate WORD [candidate+2] against values in one supplied list and DWORD [candidate+0x9C] against values in the second list. Candidates satisfying both list tests are appended to an output pointer vector.
- This is a real runtime consumer of the +0x160 resource-presence field, but the function does not dereference an ItemPoint row, compare ItemNum, or read the numeric point value. The exact semantic labels for the candidate object's fields and the caller's filters are not yet proven.

## 4. What is now proven vs. still open

**Proven:** exact startup resource path; dispatcher-to-parser call; parser's map initialization and 12-byte row write; first runtime non-null/presence check and list filter.

**Still open:**
1. An actual read-side lookup/dereference of the 12-byte ItemPoint records.
2. Whether the fourth fdAddSeasonPassPoint boolean is consumed in another path.
3. Whether items 132388/132394/132400/132406 flow to a personal-score packet.
4. Exact outgoing request builder, body fields, Server opcode/handler, and whether it calls usp_competitionEvent_addPoint or another personal-score routine.
5. How PartyType 149 is used and how/when it is granted to a player.

Do not seed team aggregates, do not infer that 148/149 are teams, and do not patch point/reward procedures from the resource rows alone.

## 5. Next trace frontier

Start with caller 0x14011C050 and the object collection used by 0x140CE6B60. Resolve what object [candidate+0x160] represents and whether a separate getter iterates/looks up the records. Search from that read to packet builders; correlate only after the request body is known. Keep the personal-score contract and current profile isolation intact.

## 6. Verification boundary

Static Client executable disassembly and Research resource inspection only. No C# source changes, DB mutation, Release build, AgentServer startup, or live R188607 Client test occurred during this trace.

### 2026-12-30 — Qualification of the first runtime filter lead

- Correction to the prior wording: the fact that `0x140CE6B60` tests `[candidate+0x160] != 0` does **not** prove that this member is the ItemPoint map. The parser `0x140CE2E40` separately uses its own `this+0x160` as the ItemPoint hash-map object, but equivalence of the parser object class and the candidates scanned by the filter is not proven.
- `0x140031CD0` returns a function-local/thread-safe singleton rooted at `0x14298A2E0`; first-time initialization calls `0x140CBDAA0`, which initializes a broad global registry/root (vtable pointer installed at `0x141E80C70`). `0x140CE6B60` scans the pointer range `[root+0xF8, root+0x100)`; candidates with a non-null member at +0x160 must also match two supplied filter arrays: WORD `[candidate+2]` and DWORD `[candidate+0x9C]`. `0xFFFFFFFF` is a wildcard in either array. The helper only appends candidate pointers; it does not inspect any 12-byte row or `fdPoint`.
- The only caller found for `0x140CE6B60` is `0x14011C646` inside `0x14011C050`. That caller's owning UI/control parser includes names such as `Position_All`, `RareGrade_All`, `NextPosition`, `PrevPosition`, `AllOffBtn`, `UserInfo DlgBtn`, `CharSelect DlgBtn`, and `ItemInfo Btn`; `0x14011C050` processes integer filter vectors stored at object offsets +0x1568/+0x1570 and +0x1580/+0x1588. This is consistent with generic item/resource-list filtering, not evidence of a Type47/Atelier score-award path.
- Current safe label for this branch: **generic resource-object presence/filter lead only**. Withdraw any interpretation that it has already proven an ItemPoint consumer. The startup parser/map population remains proven independently.
- Next: resume at actual read access to the 12-byte map records (keyed by ItemNum) and/or direct code xrefs to packet-name constants. Do not use `0x140CE6B60` as the score getter or attach it to Atelier unless another callsite proves the connection.

## 7. R188607 raw request route gap and capture adapter

The R188607 native Client opcode-name table and the live branch's broad RX/TX maps were cross-checked. Important distinction: the Client TSV `wire` column is the **raw Client opcode**; `R188607OpcodeTable` maps some raw values to existing legacy logical AgentServer handler IDs. The native Client names relevant to this branch are:

| Raw Client opcode | Name | Current R188607 legacy map entry |
|---:|---|---|
| 1150 | `eServer_COMPETITION_EVENT_POINT_ADD_USE_ITEM_REQ` | none |
| 1303 | `eServer_COMPETITION_EVENT_POINT_ADD_USE_ITEM_ACK` | none |
| 1258 | `eServer_COMPETITION_EVENT_POINT_ADD_USE_ITEM_FAILEDACK` | none |
| 1739 | `eServer_COMPETITION_EVENT_CONTRIBUTE_ITEM_LIST_REQ` | none |
| 472 | `eServer_COMPETITION_EVENT_CONTRIBUTE_ITEM_LIST_ACK` | none |
| 1224 | `eServer_COMPETITION_EVENT_ACC_TEAMPOINT_REQ` | none |

`AgentServer.Network.Connection.ClientConnection.HandleReceived` reads the original Client value into `wire`, resolves it into `num`, and already supports profile-guarded raw interception before `switch ((Opcodes)num)`. The new `CompetitionEventItemPointR188607Handle` uses that established pattern for raw 1150, 1739 and 1224. It captures the complete decrypted frame and frame/body sizes, then returns without ACK, stored-procedure call, reward mutation, or point update. Raw 1150 now has a statically proven 8-byte two-DWORD request body; the semantic identity of DWORD0 remains unresolved. Raw 1739 and 1224 bodies remain opaque.

The `ACC_TEAMPOINT_REQ` packet is captured only as an unclassified named request; it is not interpreted as an Atelier team score. Atelier remains a personal-score event, and no team aggregate logic or DB changes were introduced.

Build and live client traffic have not been verified. Raw 1150's sender layout is statically decoded; the static acceptance script is added but was not executed in this GitHub-only edit session.
## 8. Raw 1150 sender and verified body layout

Static disassembly of the Client executable identifies a sender for the raw `0x047E` / 1150 request:

- Builder `0x14070DA90` calls packet-header helper `0x1406BB240` with `EDX=0x47E`.
- The builder serializes the saved incoming `EDX` value as the first DWORD of the body, advances the output pointer by 4, then serializes a second DWORD with literal value `1`. It sends through `0x1406E8F90`.
- The single direct caller found is wrapper `0x140F23050`. It rejects `EDX <= 0`, saves the positive value, obtains the send context via `0x14003B050`, then passes that saved value as `EDX` to `0x14070DA90`.
- Therefore the statically established body contract for raw 1150 is exactly 8 bytes: `Int32 arg0` (positive caller-supplied value; semantic identity not yet proven) followed by `Int32 1`. It is not yet safe to rename `arg0` as `ItemNum` or a quantity without resolving the UI callback's data source.
- Registration initializer near `0x14074BF4F–0x14074BF6B` passes raw request `0x47E` alongside `0x4EA` (1258) and `0x517` (1303) to a registration helper. This corroborates the request/failure/success ID set, but the helper argument roles beyond the observed constants are not assigned here.

The capture adapter now decodes and logs the two DWORDs for raw 1150 at offsets 2 and 6 (after the two-byte outer opcode), flags whether the packet matches the static eight-byte shape and second-field constant, and still preserves the full decrypted frame. Raw 1739 and 1224 remain opaque.

Next Client trace: resolve how the positive value reaches wrapper `0x140F23050` (function-pointer/callback registrations reference it at `0x140F1D6E2`, `0x1412BFC92`, and `0x141349130`) and whether the originating value is sourced from the ItemPoint table's `fdItemNum` field.
## 9. ItemPoint use callback: the first DWORD is ItemNum

Static disassembly resolved the previously unknown first DWORD in raw 1150:

- The selected-item UI callback at `0x140F1D62F` handles action/type `0x00B2` (178). It obtains current PartyType as WORD from `[NetClientManager+0x9788]` at `0x140F1D632`.
- The UI obtains the manager via `0x140031CD0`, passes selected object's DWORD `[RDI+0x1C]` as `EDX` and current PartyType as `R8W` to `0x140CBF290` at `0x140F1D648`.
- `0x140CBF290` scans the map representation on its `RCX` object (bucket array pointer `[+0x168]`, begin `[+0x178]`, end `[+0x180]`). For each 12-byte row it compares DWORD row+0 against EDX and WORD row+8 against R8W. This is an exact `(ItemNum, PartyType)` existence lookup; it does not read DWORD row+4 (`fdPoint`).
- On a match the UI opens string key `MSG_USE_COMPETITION_POINT_POTION_CHECK` from `0x141EB3238`, message ID `0x0E12`; on no match it follows the branch at `0x140F1D76A` and shows `MSG_USE_COMPETITION_POINT_POTION_NOT_EXIST` (message ID `0x0E13`). This ties action `0x00B2` to the Competition Point Potion existence gate.
- The callback registration path at `0x140F1D6CA` passes the same selected-object `[RDI+0x1C]` to wrapper `0x140F23050`. That wrapper rejects values `<=0`, then calls builder `0x14070DA90` with the same value. Builder emits raw `0x047E` / 1150 with body DWORD0 equal to this value, DWORD1 literal `1`.
- Therefore raw 1150 body field 0 is now **confirmed ItemNum**, not an arbitrary quantity or party ID. Field 1 is a literal constant 1 in the Client builder; do not yet assign business meaning such as quantity without Server ACK semantics.

### Resource-owner identity qualification

The read-side helper and parser use matching 12-byte row layout and the same `(DWORD ItemNum, WORD PartyType)` fields. However, do not yet claim the two object instances are identical: the single dispatcher caller found at `0x1419086D2` enters the loader with `RBX` sourced from `0x1415CD200` (singleton at `0x142AEF400`), whereas `0x140031CD0` returns singleton `0x14298A2E0` for the lookup helper. The constructors/vtables differ. This may be parallel resource registries or a second population path; a direct object-identity link remains open. The lookup helper is conclusively the Competition Point Potion gate from its callsite and UI message strings, but the ItemPoint CSV parser's exact population relationship to that lookup's map must remain qualified until linked.

### Consequence for Server implementation

The Client validates that `(ItemNum, current PartyType)` exists in its local ItemPoint table before it sends raw 1150. The Client-side path does not add `fdPoint` to a client-side total; it sends the ItemNum and constant 1 for Server-side processing. This supports implementing the award as a personal score mutation only after the Server has verified the active EventType34 membership, allowed PartyType, current event window, ItemNum/PartyType configuration, count semantics, and anti-replay/duplicate rules. Do not use `ACC_TEAMPOINT_REQ` or any team aggregate for this Atelier action.
