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

**Proven:** startup load and shared registry identity; 12-byte ItemPoint row layout; Potion lookup by `(ItemNum, PartyType)`; raw1150 body `[Int32 ItemNum, Int32 1]`; raw1303 13-byte body and branch arithmetic; raw327 initializes pair-store by EventType and names the fields as personal `point/fdPoint` and `accPoint/fdAccPoint`; Type47 EventType34 UI reads the personal point field.

**Still open:**
1. Whether the Server emits status 4 for raw1150 still needs a live response or Server-side contract. Client-side map semantics are resolved: status 4 updates the active `useCompetitionEvent` pair (34 for Atelier), while status 0 updates fixed key `0` only.
2. Raw1303 DWORD2 / `InventoryRefreshItemArg` exact relationship to raw1150 ItemNum.
3. Raw1258 is registered as the failure response, but its slot in the examined Client receive dispatcher resolves to the generic `Unknown. protocol=%s` diagnostic (`CCommunityClient::dispatchPacket`); no typed raw1258 payload parser or packet-specific callback was found. Its payload schema and whether another subsystem handles it remain unproven.
4. The authoritative DB routine/transaction for consuming one Potion ItemNum and adding its configured personal score atomically; `usp_competitionEvent_addPoint` matches status-0 arithmetic but is not yet proven as the intended raw1150 producer.
5. Raw1739 contribution-list request/ACK schema and whether that UI path belongs to Atelier.
6. How PartyType149 is used and when it is granted; do not infer teams.

Do not seed team aggregates, do not infer that 148/149 are teams, and do not patch point/reward procedures from the resource rows alone.

## 5. Next trace frontier

Continue from the raw1150 server consume/persistence gap: run the expanded READ-ONLY inventory diagnostic against active `tr_game_db` to identify descriptor class, actual inventory table, and all persistent item mutators/triggers/scheduled events. Obtain exact deployed `SHOW CREATE` definitions for the relevant routines. Client-side raw1303 map-key behavior is resolved: status 4 updates active `useCompetitionEvent` (34 for Atelier); status 0 updates fixed key `0`. The ItemPoint resource loader parses only the first three numeric columns into its 12-byte map record; the fourth `fdAddSeasonPassPoint` boolean is not part of this Client map. Remaining Client-side edge is the DWORD2-to-request ItemNum relation. The Server raw1150 status4 implementation remains unconfirmed. Raw1258 is now narrowed to a generic unknown-protocol diagnostic/default slot in the examined Client receive dispatcher (no typed payload parser); its body schema remains unknown. Only then design one atomic personal-score + inventory update; no team aggregate.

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
- Registration initializer at `0x14074BF4F–0x14074BF6B` calls helper `0x140767300` with `EDX=0x47E` (request 1150), `R8D=2` (two associated response IDs), `R9D=0x517` (raw1303) and a fifth stack argument `0x4EA` (raw1258). The helper loops exactly two WORD response IDs and installs them in the request's registration structure. Together with the Client opcode-name table, this confirms raw1150's registered response pair as raw1303 `eServer_COMPETITION_EVENT_POINT_ADD_USE_ITEM_ACK` and raw1258 `eServer_COMPETITION_EVENT_POINT_ADD_USE_ITEM_FAILEDACK`. The receive-dispatch table still has no dedicated raw1258 payload parser; registration of the ID does not establish its body schema.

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
| 1 | 4 bytes | `[rbp-0x31]` | `pointDelta`; added to the active EventType's personal `fdPoint` pair slot (+0) |
| 2 | 4 bytes | `[rbp-0x21]` | `accPointDelta`; added to the active EventType's personal `fdAccPoint` pair slot (+4) |
| 3 | 4 bytes | `[rbp-0x2D]` | `InventoryRefreshItemNum`; passed as the one-Int32 body of raw 542 `GET_AVATAR_ITEM_ONE_REQ` |
| 4 | 1 byte | `[rbp-0x59]` | status selector; branch meaning remains unassigned |

The parser uses read helper `0x1402DF230` for each field. No packet sample has yet confirmed this body at runtime; 13 bytes is the static receive-parser read contract.

### Status branches observed

- The pair-store key is now resolved: the parser looks up the Client setting string `useCompetitionEvent` through IAT helper `0x141C67320` (string VA `0x141CD8B38`). The resulting integer is the event key; for Atelier it is EventType `34`, not PartyType or SubPartyType.
- `status == 4`: branch begins at `0x14079E818`. It reads the Client setting `useCompetitionEvent` through IAT helper `0x141C67320` (setting string VA `0x141CD8B38`) and uses the resulting integer as the key in the response object's `+0x96F0` pair store. For Type47 Atelier that is EventType `34`. At `0x14079EA52–0x14079EAB5`, it finds/creates the key-34 pair and adds DWORD0 to pair slot +0 (personal `point`/`fdPoint`) and DWORD1 to pair slot +4 (personal `accPoint`/`fdAccPoint`). It then calls `0x140721370` with DWORD2 and invokes vtable slot `+0x21B8` with DWORD0.
- `status == 0`: branch starts at `0x14079EADA`. It constructs literal string `"0"`, parses it to integer key `0` through IAT helper `0x141C67320`, and calls helper `0x1407DAEA0` to add DWORD0 to both pair slots at **fixed key 0**. It then sends raw 1280 (`eServer_COMPETITION_EVENT_PARTY_INFO_REQ`, no body) via `0x14070D970`, calls `0x140721370` with DWORD2, and invokes vtable slot `+0x21B0` with DWORD0. This branch does not update Type47's EventType34 pair.
- Other status values call a virtual method at vtable slot `+0x21C0` and return. Client feedback is mapped in Section 16: status 0 invokes `MSG_CONTRIBUTE_SUCCESS`; status 4 invokes `MSG_ADD_COMPETITION_EVENT_POINT` with DWORD0. Status 4 updates the active EventType key; status 0 updates only fixed key 0, so the two branches are not interchangeable for Type47 Atelier.
- `0x140721370` constructs raw 542 (`eServer_GET_AVATAR_ITEM_ONE_REQ`) and serializes DWORD2 as its 4-byte body. R188607 maps raw542→logical1324; `ClientConnection` dispatches logical `GET_AVATAR_ITEM_ONE_REQ` to `ItemHandle.Handle_GetAvatarItemOne`, which reads one Int32 ItemNum, queries `usp_getAvatarItem`, and sends `GET_AVATAR_ITEM_ONE_ACK`. Therefore DWORD2 is conclusively an **inventory refresh ItemNum**. The Client parser does not itself prove that DWORD2 always equals the ItemNum from the initiating raw1150 request; that echo relationship remains unproven. This path is inventory refresh, not proof that an item was consumed or deleted.

### Current proof boundary

The pair-store key and pair-field meanings are established by raw327 PartyUserInfo ACK (Section 11): `useCompetitionEvent` is the EventType key, DWORD0 is personal `point/fdPoint`, and DWORD1 is personal `accPoint/fdAccPoint`. The raw1303 status4 branch updates the active key (34 for Atelier); status0 hardcodes key 0 and does not update the Type47 point pair. Feedback labels are resolved: status0 invokes `MSG_CONTRIBUTE_SUCCESS`; status4 invokes `MSG_ADD_COMPETITION_EVENT_POINT` with numeric DWORD0; status1–3 select the named error messages in Section 16. Therefore status4 is required for the raw1303 ACK path to update the Type47 EventType34 point pair, although the Server's actual raw1150 response has not yet been captured. DWORD2's exact relationship to request ItemNum remains open. Do not implement award/consumption SQL until persistent item debit and transaction semantics are proven. This remains personal score only; no team aggregate is involved.

## 11. Raw327 PartyUserInfo ACK proves EventType-keyed personal point pair

An independent initialization path establishes the pair-store's key and both field names; this closes the previous semantic ambiguity in Section 10.

### Server TX contract

- R188607 native Client wire table identifies raw 327 as `eServer_COMPETITION_EVENT_PARTY_USER_INFO_ACK`; `R188607OpcodeTable.cs` maps raw 327 to legacy logical 358 (`new Entry("eServer_COMPETITION_EVENT_PARTY_USER_INFO_ACK", 327, 358)`).
- Server serializer `AgentServer/AgentServer.Packet.Send/CompetitionEvent_PartyUserInfo.cs` writes the successful response header as: result Int32 0, PartyType UInt16, SubPartyType UInt16, row count Int32.
- Each user row is serialized in this exact order: `eventType` byte, `point` Int32, `accPoint` Int32, `rewardLevel` Int32, `ReceivedSeasonPassRewardLevel` Int32, trailing reserved Int32 0. `CompetitionPartyUserInfo` declares `eventType`, `point`, and `accPoint` as separate fields.
- `CompetitionEventHandle.competitionEvent_partyUserInfo` maps the live stored-procedure columns `point` and `accPoint` into those correspondingly named fields. The supplied live DB contract says `usp_competitionEvent_partyUserInfo(userNum)` returns the personal row values from `UserCompetitionEventPartyInfo`.

### Client RX consumer

- Client receive dispatcher raw327 resolves through thunk `0x1406E3DDB` to parser `0x14079CC00`.
- Parser reads PartyType and SubPartyType separately into connection state `[+0x9788]` and `[+0x978A]`. It then iterates event rows; the row's eventType byte is used as the key into the connection-owned pair store at `+0x96F0`, and the two following DWORDs are written to pair slots +0 and +4.
- The same parser reads setting `useCompetitionEvent` through IAT helper `0x141C67320` (the Client string is at VA `0x141CD8B38`) and looks up that EventType key in the pair store. Thus the map key is the active EventType, not PartyType or SubPartyType.
- The Type47 UI method at `0x14016E940` reads its EventType from object `+0x1E8` (the Type47 constructor writes `34` there), looks up the pair by this EventType, and consumes the first DWORD as the displayed point value. This connects the Type47 UI to the same `point` field carried in the raw327 PartyUserInfo row.

### Semantic resolution for the raw1303 pair updates

The field names in the Server serializer and the Client's raw327 parser independently match the pair-store layout. Therefore the raw1303 arithmetic in Section 10 is semantically:

| ACK status | Pair-store key | Pair +0 | Pair +4 |
|---:|---|---|---|
| 4 | active `useCompetitionEvent` (34 for Atelier) | personal `fdPoint += DWORD0` | personal `fdAccPoint += DWORD1` |
| 0 | fixed key `0` | personal `fdPoint += DWORD0` | personal `fdAccPoint += DWORD0` |

The Client-visible outcomes and map keys are now mapped: status0 is `MSG_CONTRIBUTE_SUCCESS` at fixed key 0; status4 is `MSG_ADD_COMPETITION_EVENT_POINT` with `%d` at the active `useCompetitionEvent` key (34 for Atelier); statuses1–3 resolve to generic/daily-limit/DrHell messages. Thus status4 is required for the raw1303 ACK to update the Type47 EventType34 point pair. A live raw1150 response is still needed to verify that the Server actually emits it.

### DB alignment and implementation boundary

- The live table `UserCompetitionEventPartyInfo` has personal `fdPoint` and `fdAccPoint` columns and no `fdEventType`; the event key is obtained by joining the row's PartyType to `EssenCompetitionEventInfo` and filtering EventType.
- `usp_competitionEvent_addPoint(userNum,point)` is consistent with the status-0 Client arithmetic because it increments both personal `fdPoint` and `fdAccPoint` by the same delta. This is a candidate persistence helper, not yet proven as the raw1150 producer's intended Server routine.
- For Atelier, the four ItemPoint config values are personal points for PartyType148: Item132388=100, 132394=1000, 132400=10000, 132406=50000; `fdAddSeasonPassPoint=false`. Do not add GameData/team aggregate updates.
- No raw1150 DB mutation, stored-procedure modification, inventory deletion, or ACK serializer has been implemented. The capture adapter remains R188607-only and capture-only.

## 12. Verification boundary for the raw327/raw1303 pair crosswalk

- **Confirmed statically:** raw327 dispatcher/parser and eventType-keyed pair-store writes; raw1303 pair-store arithmetic/status branches; Type47 EventType34 pair reader.
- **Confirmed from active Server source:** raw327 ACK serializer field order and semantic member names (`eventType`, `point`, `accPoint`); R188607 raw327→logical358 mapping; C# DB row mapping to `point`/`accPoint`.
- **Correlated with user-supplied live DB contract:** `UserCompetitionEventPartyInfo.fdPoint/fdAccPoint` and `usp_competitionEvent_addPoint` personal-score path.
- **Still unresolved:** the Server's raw1150 result implementation and 13-byte raw1303 body values (status4 is the Client-required form to update the EventType34 pair); meaning of raw1150 DWORD1 literal 1; exact relationship between raw1303 DWORD2 and request ItemNum; whether any separate path consumes `fdAddSeasonPassPoint` outside the three-field Client ItemPoint map; authoritative persistent item-consumption routine and duplicate/replay rules; raw1739/1224 semantics.
- **Not performed:** Release build, Node acceptance-script execution, database mutation/test, AgentServer startup, raw packet capture, or live Client test.

## 13. Server inventory-consumption path audit for raw1150

This section distinguishes inventory refresh/cache maintenance from an authoritative persistent item consumption. No routine was selected for raw1150 because the inspected source does not establish one.

### Paths explicitly ruled out

- `ItemHandle.Handle_GetAvatarItemOne` reads one Int32 selector and calls `getAvatarItemOne`. That helper calls `usp_getAvatarItem`, whose supplied Task14 SQL definition selects item descriptors and reads `fdCount`, `fdExp`, `fdUsing`, `fdGotDateTime`, and expiry data from `tblAvatarUser` / `tblAvatarUserCharacter`. It is a read/refresh operation, not a delete or decrement operation. When the returned count is already `<=0`, the handler only removes the stale object from `currentAccount.activeItem` memory before sending the item ACK.
- `usp_getActiveFuncItemOne` is used by `Handle_GetActiveFuncItem_List`; it retrieves active function-item rows. It is not the generic avatar inventory consume routine.
- `CActiveItems.useItem(itemDescNum)` decrements the in-memory `NetItemInfo.m_count` and removes the dictionary entry at zero. The method contains no DB call. `CActiveItems.deleteItem(...)` and `updateItemCount(...)` are likewise cache operations. No authoritative persistence should be inferred from these methods.
- The inspected `usp_getActiveFuncItem` expiry-cleanup SQL creates a temporary `DeleteUserItemTable` for expired inventory and calls `usp_deleteUserItemList(1,@ret)`. That call is inside the expired-item cleanup branch and is not evidence that the same procedure is the correct normal-use primitive for a Competition Point Potion.
- Existing special-use examples are domain-specific: shout items use `usp_useShoutItem`; extra-ability items use `usp_useExtraAbilityItem`; Shu items use `usp_shu_useItem`. Their payloads/eligibility and side effects do not match the raw1150 contract, so none is reused as an Atelier implementation.

### Generic button item request is not raw1150

- R188607 opcode table maps Client raw 2064 `eServer_USE_ITEM_BY_BUTTON_REQ` to logical 1121. Its ACK raw1538 is separately mapped to logical 1280.
- The active `ClientConnection` switch has no `USE_ITEM_BY_BUTTON_REQ` case. The fallback `PackedAckMap` has no logical 1121 key, and `LobbyUnhandledHandle` has no logical 1121 case. Thus this mapped request currently reaches the generic unhandled path; it is not a live generic consume handler to copy.
- The Type47 Potion callback separately emits raw1150 `eServer_COMPETITION_EVENT_POINT_ADD_USE_ITEM_REQ` with body `[Int32 ItemNum, Int32 1]`. Do not conflate raw1150 with raw2064 or add a legacy alias for either without a source-grounded body/handler contract.

### Current Server-side conclusion

At this frontier the AgentServer has no proven persistent inventory-consumption path for raw1150. The existing raw1150 adapter must remain capture-only. A correct implementation will need one authoritative DB transaction/procedure that validates the active EventType34 membership, confirms the ItemNum/PartyType row and available inventory count, applies the corresponding personal point/accPoint delta under the correct ACK-status rule, consumes exactly one eligible item if the server contract requires consumption, and returns an agreed 13-byte success ACK or a proven failure response. Do not implement this as separate non-atomic cache decrement plus point update.

### Read-only live DB diagnostic

Added `database/diagnostics/G01_Atelier_ItemPoint_InventoryConsume_ReadOnly.sql` to inspect the live MariaDB routine definitions and triggers touching `tblAvatarUser` / `tblAvatarUserCharacter`, including `usp_deleteUserItemList`, `usp_useShoutItem`, `usp_useExtraAbilityItem`, and Competition Event routines. It performs metadata SELECTs only; it contains no DDL/DML and should be run on the owner's active `tr_game_db` to discover the actual deletion contract before any stored procedure is written.


### Section 13 follow-up — Potion inventory class and table probe

To resolve whether ItemNums 132388/132394/132400/132406 are stored in the ordinary inventory or character-specific inventory, the read-only DB diagnostic now queries `tblAvatarItemDesc(fdItemNum,fdCharacter,fdPosition,fdItemKind)` and both `tblAvatarUser` and `tblAvatarUserCharacter` for the four IDs. Those fields are the same inventory metadata/ownership paths used by the Server's existing `usp_getAvatarItem` reader. No result has been observed yet because this session has no live DB connection; do not assume which inventory table contains the Potion.

## 14. Raw1303 DWORD2 is an inventory refresh ItemNum

The last raw1303 DWORD is passed unchanged into `0x140721370`. That function builds raw opcode 542 and writes the supplied DWORD as its only Int32 body field. The server-side crosswalk is exact:

- `R188607OpcodeTable.cs`: `new Entry("eServer_GET_AVATAR_ITEM_ONE_REQ", 542, 1324)`.
- `ClientConnection.cs`: logical `eServer_GET_AVATAR_ITEM_ONE_REQ` dispatches to `ItemHandle.Handle_GetAvatarItemOne`.
- `ItemHandle.Handle_GetAvatarItemOne`: reads one `Int32 num = reader.ReadLEInt32()`, builds the item-number list, and calls `getAvatarItemOne`.
- `getAvatarItemOne`: invokes `usp_getAvatarItem`, which joins the descriptor with both ordinary inventory (`tblAvatarUser`) and character-specific inventory (`tblAvatarUserCharacter`) count/expiry state.

Therefore raw1303 DWORD2 is an inventory **ItemNum selector for a subsequent one-item refresh**. Its business role is now stronger than the former generic `InventoryRefreshItemArg` label. What is not yet proven is that this number is always identical to the ItemNum from the triggering raw1150 request; the server could return a different item to refresh, and no runtime sample has been observed.

Before the raw-opcode parser table is selected, the inbound dispatcher at `0x1406C7380` calls response-state helper `0x140767240` at `0x1406C7423`, passing the Client's response-registration structure at `client+0x188` and the incoming raw opcode. The helper looks up the corresponding opcode node and, when present, clears its state byte at node+2 recursively across its registered child nodes. The request initializer `0x140767300` builds this request/response node relationship for raw1150→raw1303/raw1258. This is generic per-opcode response bookkeeping only: the pre-dispatch helper does not inspect the packet payload or invoke a typed ACK parser/callback.

The receive dispatcher raw1258 default target `0x1406E59D7` takes the generic diagnostic branch rather than a raw1258-specific payload parser:
- It calls `0x1407608A0` to format the protocol name/diagnostic value.
- It calls the logger `0x14002AEC0` with format string `0x141D48938` = `[%s]Unknown. protocol=%s` and context string `0x141D48960` = `CCommunityClient::dispatchPacket`.
- It then releases the temporary diagnostic buffer through `0x140029E90`.
No typed payload fields are read and no packet-specific ACK callback is selected on this table slot. Thus the Client initializer's raw1150→raw1258 registration and the native opcode name identify it as the named failure response, but they do not establish a body schema or a usable failure-ACK contract. The generic pre-dispatch response-state reset does run for a registered raw1258 node, but this is not a typed payload parser/callback. This finding is scoped to the examined receive dispatcher; it does not rule out a different subsystem handling the ID. Do not fabricate an empty or structured raw1258 response.


## 15. Raw1150 Client request initiation — complete static sender chain

The exact Client executable was re-materialized from the Library and SHA-256 rechecked before disassembly:

- `trgame_unpacked(1).exe`
- SHA-256: `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`
- PE32+ x86-64; image base `0x140000000`

### 15.1 ItemPoint lookup gate

The Client item-use action path reaches the check at `0x140F1D621` when the action code is `0x00B2`. It obtains:

- candidate ItemNum from the selected UI row at `[rdi+0x1C]`;
- current PartyType from the Client event context at `[global+0x9788]`;
- ItemPoint resource owner from `0x140031CD0`.

It calls helper `0x140CBF290` with the candidate ItemNum and current PartyType. The helper walks the loaded map and checks both values: record DWORD at +0 equals the candidate ItemNum and WORD at +8 equals the current PartyType. It returns true only for an exact pair. This is stronger than a resource-file presence test: the Client runtime action is gated by the same ItemNum/PartyType pair.

When the pair is not found, this path enters its refusal UI branch. When found, it creates a confirmation action object whose callback vtable begins at `0x140F23050`.

### 15.2 Confirm callback and raw serializer

The callback at `0x140F23050` receives the selected ItemNum in EDX, rejects non-positive values, obtains the Client network/session object through `0x14003B050`, and calls `0x14070DA90`.

`0x14070DA90` is the actual request serializer:

1. Calls the packet-buffer writer with opcode `0x047E` (decimal 1150).
2. Writes the selected ItemNum as the first Int32 body field.
3. Writes constant Int32 `1` as the second body field.
4. Sends the completed frame through `0x1406E8F90`.

Thus the full static sender contract is **raw1150 + 8-byte body [ItemNum, 1]**, and the user action path first validates exact ItemNum/PartyType membership before reaching this callback. The earlier address `0x140F23050` is the UI confirmation callback, not the packet serializer; the packet serializer is `0x14070DA90`.

### 15.3 Consequence for the four Atelier Potion definitions

The checked Research resource `script/clientiteminfo/essencompetitionevent_itempoint.txt` has exactly these four Atelier Potion rows and all are PartyType 148:

| ItemNum | Points | PartyType | fdAddSeasonPassPoint |
|---:|---:|---:|---|
| 132388 | 100 | 148 | false |
| 132394 | 1,000 | 148 | false |
| 132400 | 10,000 | 148 | false |
| 132406 | 50,000 | 148 | false |

No row for these four ItemNums under PartyType 149 appears in that resource. The Client Gate's acceptance of PartyType 149 does not mean these four items pass the runtime ItemPoint check when the current PartyType is 149. PartyType 149's broader role remains unresolved; it is not treated as a second team.

## 16. Raw1303 status branches — corrected field/callback crosswalk

The Client parser at `0x14079E780` reads three Int32 fields followed by one status byte (13-byte body). It branches on the status byte:

### Status 4 branch

- Reached only when status byte equals 4.
- Updates the Client personal point-pair map at `r15+0x96F0`: it finds the relevant local key and adds DWORD0 to the first 32-bit counter and DWORD1 to the second 32-bit counter independently.
- Passes DWORD2 to `0x140721370`; that function builds raw opcode `0x021E` (decimal 542) with a single Int32 body field. This is the one-item inventory refresh selector.
- Calls `CTRNetEventHandler` virtual slot +`0x21B8` with DWORD0. The resolved callback is `0x141626A50`.

### Status 0 branch

- Reached only when status byte equals 0.
- Calls `0x1407DAEA0` on the Client personal point-pair map at `r15+0x96F0`, with local key 0 and DWORD0 as the increment. The helper increments both 32-bit counters by that same DWORD0 amount.
- Calls `0x14070D970`, which builds raw opcode `0x0500` (decimal 1280) with no additional body fields, to refresh Competition Event PartyInfo.
- Also passes DWORD2 to `0x140721370` for raw542 one-item inventory refresh.
- Calls virtual slot +`0x21B0` with DWORD0. The resolved callback is `0x1416268D0`.

### Other non-zero statuses

If status is non-zero and not 4, the parser calls virtual slot +`0x21C0` (resolved callback `0x141626B40`) and returns without entering either point-update branch.

### StringTable callback mapping — corrected and confirmed

The earlier note that withdrew the UI labels was itself incorrect: it compared callback keys against physical line numbers without accounting for the first `LANGUAGECODE\tTHAI` header row. The Client string-table index is the zero-based entry ordinal **after** that header. The Client callback constants therefore match the resource exactly:

| raw1303 status | callback slot | Client callback VA | string-table index | Resource key | Client-visible text |
|---:|---:|---:|---:|---|---|
| 0 | +0x21B0 | `0x1416268D0` | `0xB01` (2817) | `MSG_CONTRIBUTE_SUCCESS` | สนับสนุนเรียบร้อยแล้ว |
| 1 | +0x21C0 | `0x141626B40` | `0x777` (1911) | `HS_ERR_UNKNOWN` | เกิดข้อผิดพลาดไม่ทราบสาเหตุ |
| 2 | +0x21C0 | `0x141626B40` | `0x3C7` (967) | `FAILED_CANNOT_CONTRIBUTE_MORE_TODAY` | วันนี้ไม่สามารถสนับสนุนได้อีก |
| 3 | +0x21C0 | `0x141626B40` | `0xB1D` (2845) | `MSG_DRHELL_BATTLE_CANNOT_INPUT` | ไม่สามารถสนับสนุนได้ในขณะโจมตี และสามารถสนับสนุนได้ผ่านด็อกเตอร์เฮลเรด |
| 4 | +0x21B8 | `0x141626A50` | `0x9F8` (2552) | `MSG_ADD_COMPETITION_EVENT_POINT` | แต้มสนับสนุน %d เพิ่มขึ้น |

For status 1–3, the shared error callback subtracts one from the status and selects the corresponding table key above. Other nonzero statuses routed to that callback do not match these three explicit cases in the inspected function.

**raw1150 success-status assessment:** status 4 is the strongest Client-side candidate for an ItemPoint Potion success response because it enters the personal-counter branch with separate DWORD0/DWORD1 deltas, invokes the callback that displays `MSG_ADD_COMPETITION_EVENT_POINT` with a numeric amount, and refreshes the ItemNum in DWORD2. Status 0 instead displays the generic `MSG_CONTRIBUTE_SUCCESS`, increments both counters with the same delta under key 0, and requests raw1280 PartyInfo refresh. This is a **strongly supported candidate, not a proven Server contract**: no captured live raw1303 response has yet been tied to a raw1150 request. Do not hardcode status 4 until the Server-side request/result contract or a live packet confirms it.

### 16.1 What this establishes and what remains open

Confirmed statically:
- raw1150 is the Client item contribution request and its body is [ItemNum, 1].
- The item action is gated by exact ItemNum plus current PartyType in the loaded Client map.
- raw1303 uses two distinct point-update branches (status 0 and status 4); each updates personal point counters, but with different arithmetic/key behavior.
- Both point-update branches consume DWORD2 as a raw542 inventory refresh selector; status 0 additionally sends raw1280 PartyInfo refresh.
- The existing Server raw1150 adapter remains capture-only; no ACK, inventory debit, or point mutation was added.

Not proven:
- The exact Server status emitted for an Atelier raw1150 success remains unconfirmed. Status 4 is strongly supported by the Client point-added toast and separate-delta counter branch, but no captured live raw1303 response has yet been tied to raw1150.
- That DWORD2 must echo the raw1150 ItemNum on every response.
- The fourth resource boolean's runtime use.
- Which live DB routine/trigger performs persistent Potion debit, which inventory table contains these four definitions, and how that debit can be atomic with personal AddPoint.
- Raw1258 remains a separate failure-ACK path with no dedicated parser in the examined dispatch table.

No DB data, server handler, or production SQL was changed. No local build, acceptance run, AgentServer startup, packet capture, or live Client test was performed in this batch.


## 17. Corrected callback-key calculation and error statuses — 2026-12-30

The Client raw1303 callbacks were rechecked from the same SHA-256-verified executable after correcting the string-table ordinal calculation. The first line of `script/stringtable.txt` is a language header, so the actual zero-based string index is (physical line number, 1-based) minus 2. The five constants now align exactly:

- `0x9F8` → `MSG_ADD_COMPETITION_EVENT_POINT` (status 4; displays DWORD0 as `%d`).
- `0xB01` → `MSG_CONTRIBUTE_SUCCESS` (status 0).
- `0x777` → `HS_ERR_UNKNOWN` (status 1).
- `0x3C7` → `FAILED_CANNOT_CONTRIBUTE_MORE_TODAY` (status 2).
- `0xB1D` → `MSG_DRHELL_BATTLE_CANNOT_INPUT` (status 3).

This supersedes the previous sentence claiming these names were withdrawn/unassigned. The status 4 branch is the strongest Client-side match for raw1150 ItemPoint success, but Server status choice remains unproven without a live response or a Server-side contract. Status 2's daily contribution refusal and status 3's DrHell-specific refusal are Client message mappings; they are not proof those refusals can occur for the Atelier PartyType148 ItemPoint path.


## 18. Request/ACK registration helper confirmation — 2026-12-30

The initializer callsite at `0x14074BF4F` supplies:
- request `0x047E` / raw1150 in EDX;
- associated-response count `2` in R8D;
- response ID `0x0517` / raw1303 in R9D;
- second response ID `0x04EA` / raw1258 as the fifth stack argument.

Helper `0x140767300` stores the request key, iterates the two supplied 16-bit response IDs, and records them in the per-request registration structure. The native opcode-name table labels those IDs as the success ACK and failure ACK, respectively. This confirms the request ↔ success/failure response ID relationship statically. It does **not** reveal the raw1258 payload schema or prove which raw1303 status is returned for each raw1150 outcome.


## 19. raw1303 map-key distinction — status4 is the Type47 EventType path

A targeted re-read of the status branches in `0x14079E780` establishes a key difference:

- **Status 4:** the parser reads Client setting `useCompetitionEvent` through `0x141C67320` (setting string VA `0x141CD8B38`) and uses the parsed integer as the key in the pair map at `+0x96F0`. For Type47 Atelier this is EventType 34. It increments that key's `fdPoint` by DWORD0 and `fdAccPoint` by DWORD1.
- **Status 0:** the parser constructs literal string `"0"`, parses it to key 0 through the same helper, and increments both pair fields at key 0 by DWORD0. It also requests raw1280 PartyInfo refresh. It does not update the Type47 EventType34 point pair.

Consequently, status4 is not merely the callback with the better matching toast: it is the raw1303 branch that updates the pair consumed by the Type47 page. If raw1303 is expected to update the Atelier display immediately after raw1150, status4 is required. This is a Client-side requirement; the exact Server response body and persistent counter deltas still need implementation from the DB/item contract and live validation. Do not treat status0 as an equivalent Atelier success ACK.


## 20. ItemPoint action gate has multiple UI callers

Cross-reference search on the SHA-verified Client executable finds three callers of helper `0x140CBF290`, all within UI action paths that test action/type `0x00B2` and pass the selected object's DWORD at `+0x1C` (ItemNum) together with current PartyType from `[NetClientManager+0x9788]`:

- `0x140F1D648` — the already traced Type47 ItemPoint button path.
- `0x1412BFBEE` — a second UI action handler; on match it opens the same `MSG_USE_COMPETITION_POINT_POTION_CHECK` dialog and registers confirmation callback `0x140F23050`.
- `0x14134909C` — a third UI action handler; it uses the same pair lookup and prompt, then registers callback `0x140F23050`.

Both additional callsites pass the same candidate ItemNum and current PartyType into `0x140CBF290`; both reuse the same confirmation callback and raw1150 serializer. This proves that the pair-existence gate is shared across three UI callers, but does not identify the full screen/business label of the two additional callsites. It does not change the wire contract or the requirement to validate the active event membership on the Server.


## 21. Fourth ItemPoint resource field is not stored by this Client parser

The Research resource header has four columns: `fdItemNum,fdPoint,fdPartyType,fdAddSeasonPassPoint`. In parser `0x140CE2E40`, the row path performs three numeric conversions (calls to IAT integer helper `0x141C67320` at `0x140CE338F`, `0x140CE344A`, and `0x140CE3505`). The third conversion is narrowed to WORD at stack offset `+0x58`. It then allocates a 12-byte map record (`mov ecx,0x0C` at `0x140CE35A0`), writes the first two converted values into the first QWORD, and writes the third value at record offset `+8` as a DWORD. The fourth `fdAddSeasonPassPoint` boolean is not converted or stored by this parser path.

This is scoped to the Client ItemPoint runtime map. It does not prove that the Server ignores the boolean, nor that no other resource/Server path reads it. Do not treat the false values as a proven rule for `fdAccPoint` without locating the Server-side consumer.


## 22. User-supplied live DB ItemPoint inventory diagnostics — 2026-12-30

**Evidence source:** uploaded SQL result file `ผลsql.txt` supplied in this conversation. This is the user's executed MariaDB output, not a query run by this session. The active database context provided for this task is `tr_game_db` / MariaDB 10.4.28.

### Descriptor and inventory result

The descriptor query returned these four rows in `tblAvatarItemDesc` (selected fields: `fdItemNum,fdCharacter,fdPosition,fdItemKind`):

| ItemNum | fdCharacter | fdPosition | fdItemKind |
|---:|---:|---:|---:|
| 132388 | 0 | 178 | 69 |
| 132394 | 0 | 178 | 70 |
| 132400 | 0 | 178 | 71 |
| 132406 | 0 | 178 | 72 |

For all four entries, `fdCharacter=0`; none satisfies the legacy delete procedure's character-inventory predicate `c <> 0 AND p = 0 AND k = 0`. The relevant ordinary-inventory branch is therefore `tblAvatarUser`, not `tblAvatarUserCharacter`.

The diagnostic's union query over `tblAvatarUser` and `tblAvatarUserCharacter` returned **no ownership rows for any of the four ItemNums** at the time of the user's query. This is an important test-data gap: the DB contains descriptors but no currently recorded owner/count row for these four ItemNums in either inventory table. It does not prove that the Client cannot display a locally configured action, nor that a normal item-grant flow cannot create the ownership rows.

The output reports InnoDB for `tblAvatarUser`, `tblAvatarUserCharacter`, `UserCompetitionEventPartyInfo`, and `EssenCompetitionEventInfo`. The two inventory table column lists expose `fdCount` and the expected user/item keys. The direct and schema-wide trigger result sets and the scheduled-event result set returned no rows under the diagnostic filters; no trigger/event-backed Potion debit path was identified in this capture.

### Existing delete path — confirmed but not transaction-composable

The returned live routine bodies show:

- `usp_deleteUserItem` starts its own transaction, creates savepoint `tran_usp_myRoomDeleteItem`, decrements `tblAvatarUser.fdCount` by its Count argument when `fdCount >= Count` (for these descriptors), removes the row when the remaining count is non-positive, applies its other ordinary-item cleanup, and ends with `COMMIT`.
- `usp_deleteUserItemList` also starts its own transaction/savepoint and has the same ordinary-inventory count-decrement/delete branch using its temporary `DeleteUserItemTable`.
- `usp_subtractByType` routes subtract types 100 and 400 through `usp_deleteUserItem`.

This is not safe to call from inside a new wrapper transaction that must atomically change both inventory and personal score. MariaDB documents that `START TRANSACTION` implicitly commits an already active transaction; nested transactions are not supported. The helper's internal `COMMIT` would also end the transaction in progress. See [MariaDB START TRANSACTION](https://mariadb.com/docs/server/reference/sql-statements/transactions/start-transaction).

### Existing personal AddPoint path — usable inside an outer transaction, with a guard

The same uploaded SQL result includes the current `usp_competitionEvent_addPoint` body:

- It reads the active `useCompetitionEvent`, resolves the user's PartyType from `UserCompetitionEventPartyInfo` through `EssenCompetitionEventInfo`, and leaves without a score update if either the setting or a matching membership row is absent.
- For EventType 34, the routine bypasses the older daily-cap branch and executes the personal ELSE update: `fdPoint += point` and `fdAccPoint += point` for the resolved user/PartyType row.
- Its party-aggregate update block has an explicit EventType whitelist that excludes 34, which agrees with the user's personal-score-only requirement.
- No `START TRANSACTION`, `COMMIT`, or nested `CALL` is present in the inspected procedure body. Although the routine metadata declares `NO SQL`, the body plainly contains DML; the declaration must not be mistaken for read-only behavior.

This makes the existing AddPoint routine a candidate to be called inside a single outer transaction after membership has been validated and locked. Because its no-membership path exits normally rather than raising an error, an atomic wrapper must prevalidate the active EventType/PartyType row and verify the exact post-call score delta before committing. Alternatively the wrapper can perform the equivalent personal UPDATE directly. Do not assume the wrapper is complete until that failure path is made rollback-safe.

### Implementation boundary after this DB result

1. Do **not** call `usp_deleteUserItem`, `usp_deleteUserItemList`, or `usp_subtractByType(100/400)` from an outer raw1150 transaction.
2. Build the eventual raw1150 database operation around the InnoDB `tblAvatarUser` row and the InnoDB personal membership row, using direct row-locked DML (or the transaction-neutral AddPoint procedure after explicit prevalidation).
3. Preserve the exact ItemNum→point mapping from the R188607 ItemPoint resource. The DB result does not provide a persisted mapping table, and PartyType 149's role remains unresolved.
4. The current database has no owned potion rows for any of the four ItemNums, so the debit/rollback path cannot yet be exercised against an existing inventory row. Do not fabricate a test owner or mutate live inventory as part of this research checkpoint.

No DB writes, production handler changes, stored-procedure changes, build, test execution, AgentServer startup, packet capture, or live Client test were performed in this milestone.


## 23. Legacy delete helper has Collection side effects — follow-up required

The live `usp_deleteUserItem` body also:
- obtains a point delta from `EssenItemCollectionDesc` (defaulting its local variable to zero when no row is found);
- updates `UserItemCollection.fdPoint`;
- deletes a matching `UserItemCollectionElements` row;
- decrements `UserItemCollection.fdReleasedItemCount` when such an element was removed.

The current inventory diagnostic did not query `EssenItemCollectionDesc` or `UserItemCollectionElements` for the four ItemPoint ItemNums. These effects must be resolved before replacing the helper with narrower direct DML; otherwise the new transaction could leave Collection state inconsistent. The known descriptor shape (`fdCharacter=0, fdPosition=178`) does rule out the legacy wear-off branch that runs only for positions 0–14, 106, 117, 604 or 607.

A focused READ-ONLY follow-up is now committed at `database/diagnostics/G01_Atelier_ItemPoint_AtomicDebit_Cleanup_ReadOnly.sql`. It checks the full descriptor fields, Collection definition rows, existing Collection elements and post-grant inventory count/expiry. No procedure is called and no data is modified.


## 24. Server raw1303 ACK delivery path — no legacy opcode alias required

Source review of the active R188607 Server branch confirms:

- `ClientConnection` intercepts raw1150/1739/1224 before the shared logical-opcode switch and routes all three to the R188607-only capture adapter. That adapter logs the decoded raw1150 fields and returns without ACK or DB mutation.
- The native raw1303 ACK name is not present as a Server `Opcodes` enum member, a `R188607OpcodeTable` logical alias, or an approved R188607 TX map entry. Adding a fake legacy logical opcode or a global TX alias is therefore not the established route.
- `ClientConnection.SendAsync(NetPacket)` uses `EncryptPacket(..., applyOuterOpcodeTranslation:true)`; it resolves the first UInt16 through the selected profile's TX map.
- `ClientConnection.SendAsyncRaw(NetPacket)` instead calls `EncryptPacket(payload, false)`. This preserves the common framing/encryption path while bypassing outer TX mapping, which is suitable for a packet object whose first UInt16 is already the proven R188607 Client wire opcode 1303. This raw method does not write the normal `ProtocolDump.Tx` record; it currently emits only the GuildMatch raw-TX trace path, so any future ItemPoint response needs its own explicit outcome log.
- Client-side raw1303 body shape is already established as three Int32 fields followed by one status byte. Status 4 is the branch that updates the active `useCompetitionEvent` pair (EventType 34), with DWORD0/DWORD1 as separate personal point/accPoint deltas and DWORD2 passed to raw542 as the one-item refresh selector. The exact echo relation between the initiating raw1150 ItemNum and DWORD2 remains unproven, though the selected Potion ItemNum is the strongest candidate.

**Implementation boundary:** when DB atomicity and the response values are proven, the clean isolated sender is a dedicated R188607 packet class writing raw opcode 1303 and the 13-byte body, then calling `SendAsyncRaw`. Do not add raw1303 to the legacy enum, broad TX map or another profile's mapping. Do not connect this sender to the capture adapter yet: DB collection cleanup, active EventType-34 membership and one real inventory row still need validation.


## 25. DB transaction implementation surface in the current Server code

The shared `AgentServer.Database.MySqlCommandHelper` constructor always creates and opens its own `MySqlConnection(Conf.Connstr)`. Its API has no `MySqlTransaction` property or transaction-injection constructor. It is therefore not suitable for coordinating the Inventory decrement, optional Collection cleanup and `usp_competitionEvent_addPoint` call in one caller-owned transaction.

The existing R188607 `CompetitionEventHandle` already uses direct `MySqlConnection` / `MySqlCommand` blocks for event-scoped membership lookups. A future raw1150 transaction should likewise own one connection and one `MySqlTransaction`, bind every SQL command (including the call to the transaction-neutral `usp_competitionEvent_addPoint`) to that transaction, verify both score deltas and inventory row effects, then commit before sending raw1303 status4. This is a design crosswalk only; no production method has been added.


## 26. Normal test-stock grant path identified (not executed)

The uploaded live routine definition for `usp_giveItemByUserNum` shows that it resolves an item descriptor by the tuple `(fdCharacter, fdPosition, fdItemKind)`, then updates/inserts the user's ordinary `tblAvatarUser` row for this descriptor class. It owns its own `START TRANSACTION`/`COMMIT`, so it can be used only as a separate item-grant operation before the raw1150 consumption test; never call it inside the combined debit+score transaction.

The four known tuples from the user's live descriptor output are:
- 132388 → `(0,178,69)`
- 132394 → `(0,178,70)`
- 132400 → `(0,178,71)`
- 132406 → `(0,178,72)`

The upcoming cleanup diagnostic now queries `information_schema.PARAMETERS` for the exact signature of `usp_giveItemByUserNum` and related routines before any grant command is drafted. No Potion has been granted and no DB mutation has been performed. Do not run a grant until a dedicated test account is selected and the returned signature/`fdCanStack` metadata are checked.
