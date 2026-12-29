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

## 3. Earlier generic resource-list filter lead — not the ItemPoint read path

A cross-reference scan found function 0x140CE6B60 and its single caller 0x14011C646:

- Caller 0x14011C646 obtains an object from 0x140031CD0, passes a source list at [r14+0x14B0] and two temporary value ranges, and calls 0x140CE6B60.
- 0x140CE6B60 iterates candidate pointers in a range held by its object argument ([object+0xF8] through [object+0x100]).
- At 0x140CE6C1D, it checks candidate [candidate+0x160] != 0. It then compares candidate WORD [candidate+2] against values in one supplied list and DWORD [candidate+0x9C] against values in the second list. Candidates satisfying both list tests are appended to an output pointer vector.
- This is a generic UI resource-list candidate filter only. It has no proven relationship to the ItemPoint map or Atelier score; do not use it as the ItemPoint lookup or score getter. The actual ItemPoint read path is `0x140CBF290`, documented in Section 9.

## 4. What is now proven vs. still open

**Proven:** startup resource load; exact 12-byte map record layout; same singleton object is passed from startup dispatcher to parser and then used by the Potion lookup helper; read-side `(ItemNum, PartyType)` existence test; raw 1150 ItemNum body; raw 1303 response parser and its 13-byte read contract.

**Still open:**
1. The business meanings of the three raw 1303 DWORD fields and status values 0/4.
2. Raw 1258 failure semantics (no dedicated receive-dispatch case was found).
3. How `fdPoint` is applied to personal `fdPoint/fdAccPoint` in the Server, whether raw 1150's field1 literal 1 represents count/slot/flag, and whether `usp_competitionEvent_addPoint` is the correct persistence routine.
4. Raw 1739 contribution-list request/ACK schema and whether that UI path belongs to Atelier.
5. How PartyType149 is used and when it is granted; do not infer teams.

Do not seed team aggregates, do not infer that 148/149 are teams, and do not patch point/reward procedures from the resource rows alone.

## 5. Next trace frontier

Continue from raw 1303 parser `0x14079E780`: trace the opaque keys feeding the pair store at object+0x96F0 and inspect readers of that pair to decide whether its two DWORDs are point/accPoint or another UI state. Then resolve vtable callbacks +0x21B0/+0x21B8/+0x21C0 and the raw 1258 default path. Only after response semantics are proven should the Server award handler call a personal-score persistence routine.

## 6. Verification boundary

Static Client executable disassembly, Research resource inspection, and GitHub source edits only. A raw-request capture-only adapter was added, but no capture has been observed. No DB mutation, Release build, AgentServer startup, live R188607 Client test, or acceptance-script execution occurred.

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

`AgentServer.Network.Connection.ClientConnection.HandleReceived` retains the original Client value in `wire`, resolves it into `num`, and supports profile-guarded raw interception before `switch ((Opcodes)num)`. `CompetitionEventItemPointR188607Handle` intercepts raw 1150, 1739 and 1224 only for R188607. It logs the complete decrypted frame and does not send an ACK or mutate DB state. Raw 1150 body is statically confirmed as 8 bytes: `Int32 ItemNum`, `Int32 1`; raw 1739 and 1224 remain opaque.

The `ACC_TEAMPOINT_REQ` packet is captured only as an unclassified named request; it is not interpreted as an Atelier team score. Atelier remains a personal-score event, and no team aggregate logic or DB changes were introduced.

Build and live client traffic have not been verified. Raw 1150's sender layout is statically decoded; the static acceptance script is added but was not executed in this GitHub-only edit session.
## 8. Raw 1150 sender and verified body layout

Static disassembly of the Client executable identifies a sender for the raw `0x047E` / 1150 request:

- Builder `0x14070DA90` calls packet-header helper `0x1406BB240` with `EDX=0x47E`.
- The builder serializes the saved incoming `EDX` value as the first DWORD of the body, advances the output pointer by 4, then serializes a second DWORD with literal value `1`. It sends through `0x1406E8F90`.
- The single direct caller found is wrapper `0x140F23050`. It rejects `EDX <= 0`, saves the positive value, obtains the send context via `0x14003B050`, then passes that saved value as `EDX` to `0x14070DA90`.
- Therefore raw 1150 body is exactly 8 bytes: `Int32 ItemNum` (selected object's `[RDI+0x1C]`) followed by `Int32 1`. The ItemNum meaning is confirmed by the UI lookup/confirmation gate in Section 9; the literal `1` has not yet been assigned business semantics.
- Registration initializer near `0x14074BF4F–0x14074BF6B` passes raw request `0x47E` alongside `0x4EA` (1258) and `0x517` (1303) to a registration helper. This corroborates the request/failure/success ID set, but the helper argument roles beyond the observed constants are not assigned here.

The capture adapter now decodes and logs the two DWORDs for raw 1150 at offsets 2 and 6 (after the two-byte outer opcode), flags whether the packet matches the static eight-byte shape and second-field constant, and still preserves the full decrypted frame. Raw 1739 and 1224 remain opaque.

Next Client trace: start at the receive dispatcher for raw 1303 (`0x1406C7380` → `0x14079E780`) and map the three DWORD fields/status branches to Server-side point update and refresh semantics.
## 9. ItemPoint use callback: the first DWORD is ItemNum

Static disassembly resolved the previously unknown first DWORD in raw 1150:

- The selected-item UI callback at `0x140F1D62F` handles action/type `0x00B2` (178). It obtains current PartyType as WORD from `[NetClientManager+0x9788]` at `0x140F1D632`.
- The UI obtains the manager via `0x140031CD0`, passes selected object's DWORD `[RDI+0x1C]` as `EDX` and current PartyType as `R8W` to `0x140CBF290` at `0x140F1D648`.
- `0x140CBF290` scans the map representation on its `RCX` object (bucket array pointer `[+0x168]`, begin `[+0x178]`, end `[+0x180]`). For each 12-byte row it compares DWORD row+0 against EDX and WORD row+8 against R8W. This is an exact `(ItemNum, PartyType)` existence lookup; it does not read DWORD row+4 (`fdPoint`).
- On a match the UI opens string key `MSG_USE_COMPETITION_POINT_POTION_CHECK` from `0x141EB3238`, message ID `0x0E12`; on no match it follows the branch at `0x140F1D76A` and shows `MSG_USE_COMPETITION_POINT_POTION_NOT_EXIST` (message ID `0x0E13`). This ties action `0x00B2` to the Competition Point Potion existence gate.
- The callback registration path at `0x140F1D6CA` passes the same selected-object `[RDI+0x1C]` to wrapper `0x140F23050`. That wrapper rejects values `<=0`, then calls builder `0x14070DA90` with the same value. Builder emits raw `0x047E` / 1150 with body DWORD0 equal to this value, DWORD1 literal `1`.
- Therefore raw 1150 body field 0 is now **confirmed ItemNum**, not an arbitrary quantity or party ID. Field 1 is a literal constant 1 in the Client builder; do not yet assign business meaning such as quantity without Server ACK semantics.

### Resource-owner identity qualification

The parser and read-side helper use the **same singleton instance**, not parallel registries:

- Startup owner function `0x141906630` calls `0x140031CD0` at `0x1419077B9`; it saves the returned singleton in `RBX` at `0x1419077BE`.
- The owner keeps that value in `RBX` and passes it as `RCX` to dispatcher `0x140CE5200` at `0x1419086D2` (`mov rcx,rbx` at `0x1419086CF`).
- Dispatcher calls parser `0x140CE2E40` at `0x140CE5622` with that same resource object; parser owns the ItemPoint map at `this+0x160`.
- The Potion UI lookup at `0x140F1D648` independently obtains the same singleton through `0x140031CD0` and calls `0x140CBF290` with it; the lookup helper reads the hash-map storage at `+0x168/+0x178/+0x180` belonging to the ItemPoint map at `+0x160`.

The prior note that loader path `0x1419086D2` used singleton `0x142AEF400` was an incorrect caller attribution and is withdrawn. The correct identity chain proves that the startup-loaded ItemPoint rows are the rows checked by the Competition Point Potion lookup.

### Consequence for Server implementation

The Client validates that `(ItemNum, current PartyType)` exists in its local ItemPoint table before it sends raw 1150. The Client-side path does not add `fdPoint` to a client-side total; it sends the ItemNum and constant 1 for Server-side processing. This supports implementing the award as a personal score mutation only after the Server has verified the active EventType34 membership, allowed PartyType, current event window, ItemNum/PartyType configuration, count semantics, and anti-replay/duplicate rules. Do not use `ACC_TEAMPOINT_REQ` or any team aggregate for this Atelier action.

## 10. Raw 1303 success-ACK receive parser and side-effect paths

### Receive dispatch

- Client inbound outer dispatcher is `0x1406C7380`. It selects a handler through the raw-opcode relative jump table at `0x1406E5B88` (base `0x140000000`).
- Raw 1303 selects parser `0x14079E780`.
- Raw 1258 has no dedicated entry in this receive dispatcher table: its table slot resolves to the generic diagnostic/default target `0x1406E59D7`. This is only a statement about the examined receive table; do not claim the failure response is ignored by every Client subsystem.

### Raw 1303 parser body

`0x14079E780` reads a fixed 13-byte body, sequentially:

| Order | Width | Parser local | Semantic status |
|---:|---:|---|---|
| 1 | 4 bytes | `[rbp-0x31]` | DWORD0; business meaning unresolved |
| 2 | 4 bytes | `[rbp-0x21]` | DWORD1; business meaning unresolved |
| 3 | 4 bytes | `[rbp-0x2D]` | DWORD2; passed into GET_AVATAR_ITEM_ONE_REQ |
| 4 | 1 byte | `[rbp-0x59]` | status selector |

The parser uses read helper `0x1402DF230` for each field. No packet sample has yet confirmed this body at runtime; 13 bytes is the static receive-parser read contract.

### Status branches observed

- `status == 4`: branch begins at `0x14079E818`. An indirect helper call at IAT slot `0x141C67320` follows string construction/lookup and yields opaque key `EBX`. At `0x14079EA52–0x14079EAB5`, the parser finds/creates a keyed pair record in the response object's `+0x96F0` store, adds DWORD0 to pair slot +0 and DWORD1 to pair slot +4, then calls `0x140721370` with DWORD2. It next invokes the response object's vtable slot `+0x21B8` with DWORD0.
- `status == 0`: branch starts at `0x14079EADA`. A key derived through the string path is used with helper `0x1407DAEA0`; that helper adds DWORD0 to both DWORD slots of a keyed pair in the response object's `+0x96F0` store. The parser then sends raw 1280 (`eServer_COMPETITION_EVENT_PARTY_INFO_REQ`, no body) via `0x14070D970`, calls `0x140721370` with DWORD2, and invokes vtable slot `+0x21B0` with DWORD0.
- Other status values call a virtual method at vtable slot `+0x21C0` and return.
- `0x140721370` constructs raw 542 (`eServer_GET_AVATAR_ITEM_ONE_REQ`) and serializes the supplied DWORD2 as its 4-byte body. This proves the third ACK DWORD is passed as the avatar-item request argument; it is strongly consistent with the consumed ItemNum but should remain labelled `AvatarItemOneArg` until a runtime sample or an explicit register/dataflow comparison closes that semantic identity.

### Current proof boundary

The Client success-ACK parser reveals a pair-store update and refresh behavior, but DWORD0/DWORD1 are not yet named `point`/`accPoint`, the `+0x96F0` key is not yet identified as a PartyType or event type, and status 0/4 business meanings remain unassigned. Do not implement SQL updates by mapping these fields to `fdPoint/fdAccPoint` yet. The Server still needs to validate raw 1150's ItemNum against the active EventType34 PartyType configuration and apply the authoritative personal score; no team aggregate path is involved.
