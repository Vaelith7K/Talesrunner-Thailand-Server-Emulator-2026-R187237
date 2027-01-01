# R188607 EventChannelListInfo — Native Regex Capture and Tree-Key Mapping

- Target Client: R188607
- Client executable SHA-256: `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`
- Research revision: `b3d8e191e06aadc5932c1b74cd3066180571bceb`
- Source: `script/eventchannellistinfo.txt`, Blob SHA `dc0c791fc8dc394cb2e49cf7dbb3dd3521e8e3c6`
- Previous Server branch HEAD: `9f464c82490cfea66fe2045c18832f62ef54092d`

## 1. Source row and meaning

```text
2025Atelier,45,47
```

Research header columns: control name, order, `EVENT_CHANNEL_TYPE`.

| Column | Regex capture | Value | Client handling |
|---|---:|---|---|
| control name | group 1 | `2025Atelier` | String from absolute result slot 3 (`+0x48`) |
| order | group 2 | `45` | `atoi` from absolute slot 4 (`+0x60`); first native-tree key |
| `EVENT_CHANNEL_TYPE` | group 3 | `47` | `atoi` from absolute slot 5 (`+0x78`); second native-tree key |

The value 47 is a Client resource/tree key, not raw opcode 47, PartyType 148/149, TeamIndex1, PGNum or reward ID. The separate TypeID47 factory path maps key 47 to `CTRWinterChannel2025Dlg`; the selected-row callback into the factory remains a separate unproven edge.

## 2. Native loader and expression

- Embedded path literal `script/EventChannelListInfo.txt`: VA `0x141ECE950`.
- Lobby init `0x14123BB47` calls loader `0x141058AB0`; parser object stored at `0x142B40AD0`.
- Parser body `0x141057C20`; line reader `0x141A097D0` at `0x141057DB0`; lines beginning `//` are skipped.
- Regex at `0x141CD19C8`: `(.+?),(.+?),(.+?)`.

## 3. Logical result index to absolute vector slot

The match-result vector begins at `[rsp+0x100]`, uses 0x18-byte records, and its count is computed from begin/end at `[rsp+0x100]` / `[rsp+0x108]` at `0x141058039–0x141058063`. The parser passes that vector to `0x1400D7BB0` in the match context at `[rsp+0x1A0]`, call `0x141057FEC`.

Helper `0x14008EBB0` receives a logical match-result index in `edx`, adds 2, bounds-checks, and returns `begin + (index+2)*0x18`; an out-of-range request returns the fallback record at container offset `+0x20`. In `0x1400D7BB0`, calls at `0x1400D7D69` and `0x1400D7D7D` pass logical index 0. The returned record's begin/end are compared with the entire current input-line begin/end iterators at `[rbx+0x18]` and `[rbx+0x20]`. This is the full-match check.

Thus logical result 0 (whole matched line) is absolute vector slot 2 (`+0x30`). Regex match-results put the full match at logical index 0 and marked subexpressions after it in opening-parenthesis order. With this three-group expression, absolute slots 3/4/5 (`+0x48/+0x60/+0x78`) are captures 1/2/3. This resolves the earlier ambiguity: those parser offsets correspond to capture groups despite the +2 storage offset.

## 4. Capture group 1 — control name

When vector count > 3, parser selects absolute slot 3 (`+0x48`) at `0x141058303–0x141058314`. Helper `0x14008ECB0` copies its submatch range and `0x14002AFF0` appends it at `0x141058345`. Capture group 1 is `2025Atelier`.

## 5. Capture group 2 — order / first tree

When vector count > 4, parser selects absolute slot 4 (`+0x60`) at `0x141058093`; otherwise it uses fallback `[rsp+0x120]`. It converts the capture through CRT `atoi` IAT `0x141C67320`, call instruction `0x141058248`. The integer stored at `[rsp+0x88]` becomes the `+0x20` key of a 0x50-byte first-tree node inserted by `0x14002A880` at `0x14105870C`. This is capture group 2 / order `45`.

## 6. Capture group 3 — Event Channel type / second tree

When vector count > 5, parser selects absolute slot 5 (`+0x78`) at `0x1410583D7`; otherwise it uses the same fallback. CRT `atoi` IAT `0x141C67320` is called at `0x14105858C`. Result stored at `[rsp+0x170]` becomes the `+0x20` key of a 0x48-byte second-tree node inserted by `0x14002A880` at `0x141058824`. This is capture group 3 / `EVENT_CHANNEL_TYPE=47`.

The count guards are conditional (>3, >4, >5 respectively); fallback behavior does not establish any “0/-1 means unlimited” semantics.


## 7. Parser storage and dual-index lifetime

The parser subobject is passed as RCX = outer + 0x40 by loader/constructor 0x141058AB0 (call at 0x141058BDA). For global catalogue object 0x142B40AD0, the confirmed parser-state layout is:

| Outer-object offset | Parser subobject offset | Purpose |
|---|---:|---|
| +0x40 | +0x00 | Sorted descriptor vector begin |
| +0x48 | +0x08 | Sorted descriptor vector end |
| +0x50 | +0x10 | Vector capacity/end allocation |
| +0x58 | +0x18 | Persistent TypeID-keyed RB-tree sentinel |
| +0x60 | +0x20 | Parser count/state |

### 7.1 Temporary order tree

- A stack-local RB tree is initialized at [rsp+0xE0] in parser 0x141057C20.
- Each parsed row creates a 0x50-byte node. Its key at node +0x20 is capture group 2 (the source-header order field); its payload begins at +0x28 and carries the TypeID plus the control-name string.
- For 2025Atelier,45,47, the temporary sort key is 45; it is not the Event Channel type.
- After all input rows are processed, the parser walks this tree in ascending key order at 0x14105886F–0x14105890F. For each node, it writes the TypeID DWORD into the current output-vector slot, copies the control-name string immediately after it, and advances vector end by 0x28 bytes at 0x14105889C–0x1410588E.
- The temporary tree is then destroyed and its 0x50-byte nodes are released at 0x14105893E–0x141058950. The order map is a build-time sorting structure, not the persistent selector lookup.

### 7.2 Persistent TypeID tree

- Capture group 3 is converted with atoi; the resulting TypeID is used as key at node offset +0x20.
- A separate 0x48-byte node is allocated at 0x1410587CB. It stores the TypeID at +0x20 and the control-name string at +0x28 (string storage spans the following string fields); insertion uses 0x14002A880 at 0x141058824.
- The tree sentinel is the parser-state field at outer object +0x58 (parser subobject +0x18). Unlike the stack-local order tree, this TypeID tree survives parser return.
- The parser destructor/cleanup 0x141058A30 iterates the sorted vector in 0x28-byte steps and destroys each string at record +0x08; it then destroys the TypeID tree at object +0x18 and resets the count field at +0x20.

### 7.3 Flattened output vector

The stable output consumed by the Event Channel child builder is an array of 0x28-byte records:

| Record offset | Stored value |
|---|---|
| +0x00 | TypeID DWORD |
| +0x08 | control-name std::string |

The vector is sorted by the temporary order tree before the temporary tree is freed. For the Research row, its record is therefore TypeID 47 plus the string 2025Atelier, positioned according to order 45.

The vector and persistent TypeID tree are two different representations. Do not describe order 45 as the TypeID tree key or treat the temporary sort tree as the post-load selector lookup.

## 8. Event Channel child builder consumes the flattened vector

The Client descriptor/child builder is 0x1410620D0. The EventChannelBtn name branch calls it at 0x141243039 after the preloaded LobbyChannelDlgEvent.gui child is shown through manager mode 2. At that callsite, RCX=[CTRLobbyUI+0x2C80] (child context) and EDX=1.

### 8.1 Root/context guards and vector iteration

- The builder stores the incoming context in R14 and immediately tests [context+0x10] at 0x141062115. If null, it exits to cleanup/return at 0x141062987 before it reads descriptors or creates TypeID objects.
- It reads the catalogue object pointer from [context+0x18] at 0x141062144; a null catalogue pointer also exits before iteration.
- The sorted vector begin/end are read from catalogue offsets +0x40/+0x48 at 0x141062170–0x141062174. The count is derived from byte length divided by 0x28; the loop advances by 0x28 at 0x1410623B4.
- Each row's first DWORD is the TypeID; the std::string at +0x08 is passed to child-name lookup 0x1416D6E10 at 0x1410621BE–0x1410621C2 using the child root [context+0x10].
- If the named GUI child is absent, that row is skipped. If present, TypeID is passed through pre-factory predicate 0x141058C50 at 0x1410621E3; a false result skips the later factory path for that row.
- After its geometry/layout work, the builder calls TypeID factory 0x141059330 at 0x1410622D1 with the catalogue object and row TypeID.

### 8.2 Name-keyed child-context association map

For a row that reaches the association stage, the builder assembles a local entry containing:
- control-name string copied from vector record +0x08;
- TypeID DWORD;
- resolved GUI-control pointer;
- a second copy of the name string.

It inserts this entry into the child context map rooted at context+0x20 by calling 0x141063960 at 0x141062352–0x14106235F.

The insertion helper:
- compares the entry's string key at source entry +0x00 with existing node string key at node +0x20, using string comparator 0x140036910;
- allocates 0x70-byte nodes;
- stores the name key at node +0x20, TypeID at +0x40, GUI-control pointer at +0x48, and the secondary name string at +0x50;
- returns an existing node when the name key already exists instead of inserting a second name-key entry.

This is a name→TypeID/control association map in the child context. It is not proof of GUI event callback registration, and duplicate serialized 2025Atelier descriptors do not imply that two separate name-key entries are retained.

The builder also calls the resolved control's vtable slot +0x08 at 0x1410623A4–0x1410623AE with a Boolean derived from its local state. This is a control-state call in the builder; it is not evidence of a mouse event callback.

## 9. Selected-name second phase and current proof boundary

Because the EventChannelBtn caller supplies EDX=1, the builder enters its second phase after completing vector iteration. This phase is conditional on that argument and child/context state checks.

- It works with the child context's current selection fields: TypeID at +0x30, control pointer at +0x38, and name string at +0x40.
- It can clear an existing selected control through 0x1416D4610(false) at 0x14106246F, then reset the prior TypeID/control/name fields before resolving the desired name against the context's name-keyed map.
- For a matching map row, it reads the map node's TypeID at +0x40, control pointer at +0x48, and name at +0x50; helper 0x141062ED0 copies that TypeID/pointer/name tuple into child context +0x30 at 0x141062605.
- It validates the TypeID range and context, then calls dispatcher 0x141059540 with that TypeID at 0x14106264C–0x141062651. If the dispatcher returns AL=1, it sets the matched control through 0x1416D4610(true) at 0x14106265E–0x141062663 and stores the active TypeID/control pointer at child context +0x30/+0x38.

This proves a static catalogue vector → GUI child-name lookup → TypeID factory → name-keyed child association → selected-name match → TypeID dispatcher → control-state/selection update architecture. It does not show which visible ImageButton generated the selected name, who writes the selected-name field at child context +0x40, or whether a user mouse click reaches this second phase. The TypeID dispatcher's TypeID-keyed lookup context is not conclusively proven to be the same tree as the parser's persistent TypeID/name tree at catalogue +0x58; keep those data structures distinct unless a direct pointer/data-flow link is established.

**Still open:** producer/writer of selected name childContext+0x40; the callback/command path that turns a hit-tested 2025Atelier ImageButton into that selection; which of the two serialized descriptor records is active; installed selector resource resolution; and the live EventChannelBtn click registration. No raw opcode, ACK, PartyType, LOGIN_OK, DB or Server handler change is implied by this Client-side GUI builder trace.

## 10. References

- [Selector Configurable Parameters](R188607_Lobby_Channel_Selector_Configurable_Parameters.md) §11.4.
- [Selector Descriptor Cross-Check](R188607_Lobby_Channel_Selector_Descriptor_Crosscheck.md).
- [Native NameDispatch](R188607_EventChannelBtn_Native_NameDispatch_Trace.md) §§25 and 27.
- [Callback-Binding Frontier](R188607_EventChannelBtn_Callback_Binding_Research_Frontier.md) §42.


## 10. 2026-12-27 — Lobby selector-code storage and the two Event Channel activation routes

This section follows the selector-state manager using the R188607 Client executable SHA-256 `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`. It corrects the provisional “random channel pool / time bucket” interpretation.

### 10.1 The PRNG randomizes the storage slot, not the selected channel

A process-wide manager is returned by getter `0x140C9C520`; its object is at global `0x142B104A0`. It owns two separate encoded ten-slot arrays:

| First state value | Second state value |
|---|---|
| Setter `0x140CA0C50` | Setter `0x140CA0D40` |
| Getter `0x140CA0E90` | Getter `0x140CA0E20` |
| Array pointer at object `+0x80` | Array pointer at object `+0x68` |
| Encoded index triple `+0x38/+0x40/+0x48` | Encoded index triple `+0x50/+0x58/+0x60` |

- Setter `0x140CA0C50` receives the value in EDX. It calls PRNG `0x1419FFE40` using state beginning around `this+0x04`, multiplies the normalized result by 10.0 (constant VA `0x142595CA0`), converts it to an integer and clamps to slot 0–9. It encodes/stores that index in the first index triple and writes the supplied EDX value into that one record in the array at `this+0x80` (record stride 24 bytes).
- Getter `0x140CA0E90` does **not** call the PRNG. It validates/decodes the saved index triple and reads the value from the corresponding record in the first array.
- The second setter/getter pair mirrors this behavior for `this+0x68` and its separate index triple.
- PRNG `0x1419FFE40` updates its integer state, constructs a double in `[1,2)), subtracts 1.0 (constant VA `0x142595C00`) and returns a normalized pseudorandom value. It is not a clock or schedule reader.

Therefore these are encoded current-value stores whose **storage slot is randomized on write**. They are not a ten-candidate channel picker, do not randomly choose a value on each getter call, and provide no evidence of an Event schedule or time bucket. Business labels for both stored values remain unassigned.

### 10.2 Selector code → TypeID conversion

State-refresh method `0x14123F480` obtains the first stored value through `0x140CA0E90` at `0x14123F541`, then dispatches the code through a two-level switch table (byte table VA `0x14124011C`, relative target table VA `0x1412400D4`). The Event Channel state-9 branch begins at `0x14123F81E`.

The separate resolver `0x141062F70` takes that selector code, uses its conversion jump table at VA `0x1410637B0`, and searches the persistent TypeID RB-tree in the catalogue object at `catalogue+0x58` by node key `+0x20`. The matched node's control-name string begins at `+0x28); it then resolves the corresponding child name-map entry and calls TypeID dispatcher `0x141059540` before updating the active control state.

Confirmed Event Channel state-9 input codes and resolver TypeIDs:

| Selector code | Resolver TypeID |
|---:|---:|
| `0x0B` (11) | 3 |
| `0x0D` (13) | 4 |
| `0x15` (21) | 7 |
| `0x16` (22) | 6 |
| `0x17` (23) | 5 |
| `0x19` (25) | 2 |
| `0x1E` (30) | 8 |
| `0x1F` (31) | 8 |
| `0x20` (32) | 8 |
| `0x3B` (59) | 27 |
| `0x55` (85) | 47 |

The conversion switch has additional inputs/aliases and a fallback TypeID value; do not infer a one-to-one mapping for every integer in its accepted numeric range. For TypeID47, code `0x55` maps to TypeID 47 and finds the `2025Atelier` name stored under persistent tree key 47. This is an internal selector-state code, not raw opcode 0x55 or PartyType.

### 10.3 TypeID47 dispatcher feeds the selector-code store

Inside TypeID dispatcher `0x141059540`, TypeID47 case begins at `0x141059CD0`. After checking UI-manager field `+0x6678`, it calls:
- `0x140CA0C50(0x55)` at `0x141059CEB` — first current-value store;
- `0x140CA0D40(0x147)` at `0x141059CF8` — separate second current-value store.

This is direct evidence that the TypeID47 dispatcher writes selector code `0x55` to the first store. A separate writer of first-store code `0x55` exists at `0x14162007B` in function `0x14161FB00`; its business/event meaning is not established. The second-store value `0x147` also remains semantically unassigned.

### 10.4 Two distinct routes — do not call the refresh route a row click

**A. EventChannelBtn input branch**
- `CTRLobbyUI::onButtonClick` EventChannelBtn branch calls builder `0x1410620D0` at `0x141243039`, with child context `[CTRLobbyUI+0x2C80]` and `EDX=1`.
- This performs vector construction/name association and enters the selected-name second phase using child-context `+0x40`.
- The actual writer of selected-name `+0x40`, visible control's input registration, and hit-tested duplicate `2025Atelier` descriptor remain unresolved.

**B. Lobby state-refresh branch**
- `0x14123F480` reads the stored selector code, enters state-9 branch `0x14123F81E`, shows the preloaded child, and calls `0x1410620D0` at `0x14123F886` with `EDX=0` (build controls without the selected-name second phase).
- It then reads the same stored code through `0x140CA0E90` at `0x14123F88E` and calls the direct TypeID-tree resolver `0x141062F70` at `0x14123F8A5`.
- This is a state-refresh/activation route. It does not prove that a visible selector row was clicked or that it wrote child-context `+0x40`.

The TypeID47 case writing `0x55` plus the later refresh mapping `0x55` back to TypeID47 establishes a selector-state feedback path. It does not identify the business meaning of the randomized storage, prove which user action first seeds it, or close the visible EventChannelBtn/row callback.

## 11. Updated proof boundary

**Confirmed:** randomized-slot storage layout; PRNG use only for selecting a storage index at write time; getter reads the stored slot; TypeID47 dispatcher writes selector code `0x55`; state-refresh `0x14123F480` maps `0x55` back to TypeID47 and directly consumes the persistent catalogue tree; independent EventChannelBtn click branch calls the builder with `EDX=1).

**Still open:** writer of selected-name child-context `+0x40`; actual GUI event/command and ControlID binding for `2025Atelier`; active duplicate descriptor; visible EventChannelBtn input callback registration; installed resource resolution/runtime result. The second manager value `0x147) and the additional code-`0x55` writer remain unassigned.

No Server source, opcode mapping, ACK serializer, PartyType, LOGIN_OK, DB or runtime configuration changed. No C# build, DB runtime, deployed Server test or live Client click test was performed.


## 11. Root EventChannelBtn native control binding and dispatch (2026-12-27)

New exact Client proof, same SHA-256 `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`:

1. Research `gui/lobby/lobby.gui` (Blob `e953f3c82345410055149b2c73b13e2387805e8d`) contains two `ImageButton / EventChannelBtn` records at name offsets 2,363 and 51,103.
2. Native path `SubLobbyFrame/EventChannelBtn` is at VA `0x141EFA3C0`; command-name string `EventChannelBtn` is at `0x141EFA650`.
3. RTTI-confirmed `CTRLobbyUI` primary vtable address point `0x141EFB498`: slot `+0x28` = `0x141242760` (`onButtonClick`); slot `+0x80` = `0x14123C0A0` (control lookup). The latter resolves the exact path via `0x1416D72A0` and stores the pointer at `CTRLobbyUI+0xEC8`.
4. Generic listener broadcaster `0x140031440` iterates `+0x170/+0x178` and calls listener vtable slot `+0x28` at `0x14003147C`. Both CTRLobbyUI and CTREventModeChannelUI callback methods occupy slot `+0x28`.
5. The EventChannelBtn handler has a state gate `[this+0xF40] == 9` (semantic meaning unknown); otherwise it clears competing Lobby overlays, activates selector wrapper mode 2 and calls child selector builder `0x1410620D0` with mode 1.

Proof boundary: class-level resource lookup, callback implementation and generic listener ABI are confirmed. The specific insertion of the CTRLobbyUI instance into this button's listener vector remains unproven, as does installed-package duplicate selection and live click dispatch. This is separate from the `Event_` prefix suffix route and from GoToPark_169. Static acceptance expanded to 59 passing assertions.


## 12. Network Schedule ACK callback is routed into the CTRLobbyUI EventChannel-list object (2026-12-31)

A fresh disassembly of the exact R188607 executable (SHA-256 `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`) establishes a concrete bridge from the raw2117 receive parser to an EventChannel-owned listener:

- Network parser `0x1407B3180` builds the Schedule row vector and calls the event-listener object at `CNetClientManager+0x6618`, vtable slot `+0x2F18` (`0x1407B3315`).
- Callback wrapper `0x141636910` obtains the `CTRLobbyUI` singleton via `0x14123C030`, loads the parser/list object from `CTRLobbyUI+0x2D00` (global `0x142B40AD0`), obtains its attached listener at object `+0x30`, and if non-null forwards the row vector to that listener's vtable slot `+0xC0`.
- The parser/list object is constructed by `0x141058AB0` during `CTRLobbyUI` initialization at `0x14123BB47`; its `+0x30` listener field starts null. The writer that attaches the concrete listener and the target implementation at `+0xC0` remain unresolved.
- This is a real network-parser → EventChannel listener bridge, not merely a name/resource correlation. It still does not prove that the listener directly populates TypeID47 or the visible Atelier button controls.

The parser wire-order correction is recorded in [G01 SeasonChannelSchedule report §14](G01_SeasonChannelSchedule_R188607_WireLayout_Correction_2026-12-31.md). The previous wire-order conclusion in that report is superseded: raw2117 reads Int32 rowId first, then Start, End and RoomKinds strings; the ID is stored later at in-memory row offset +0x60.


## 13. Bounded search for the raw2117 EventChannel-list listener attachment writer (2026-12-31)

The raw2117 callback wrapper `0x141636910` dereferences `CTRLobbyUI+0x2D00` and then its listener field `+0x30`, conditionally dispatching the parsed vector through listener vtable `+0xC0`.

Further exact lifecycle/search findings:
- Parser/list object constructed at CTRLobbyUI init callsite `0x14123BB47` by `0x141058AB0`.
- Constructor writes null to parser/list +0x30 at `0x141058B64`.
- CTRLobbyUI teardown/cleanup `0x14123BC10` clears parser/list +0x30 at `0x14123BCFF`.
- A bounded scan of 212 calls to CTRLobbyUI root getter `0x14123C030` did not identify a confirmed non-null direct +0x30 assignment.
- Similar-looking store `0x1415DEDF3` is to a different object: its base was loaded from CTRLobbyUI+0x2D38, not the raw2117 parser/list at +0x2D00. It is excluded as a false positive.
- This does not prove parser/list +0x30 remains null for the entire process; indirect, helper, alias, and unsearched attachment paths remain possible.

Next exact targets are the actual writer/registration for parser/list +0x30 and the receiver implementation at vtable +0xC0. Do not guess an object hookup or equate the callback bridge with visible button rendering. No Client patch, Server/DB, RoomKinds or schedule row-ID change was made. The ID-first Server serializer still needs a Release build and live Client test.


## 14. Cross-callback vtable map for the raw2117 EventChannel receiver (2026-12-31)

A cross-check against `R188607_PointGathering_Raw2184_Client_Protocol_Deep_Dive.md` §14 narrows the identity and role of the listener stored at EventChannel parser/list object `0x142B40AD0 + 0x30`. The same receiver root is reached through the `CTRLobbyUI` singleton plus `0x2D00` for the TeamPointAck callback, while the RankAck and keyed-tree routines load the global object directly.

| Receiver virtual slot | Calling routine | Evidence-backed role |
|---|---|---|
| `+0xC0` | `0x141636910` | raw2117 Schedule row-vector callback wrapper; concrete receiver method still unknown |
| `+0x160` | `0x141622030` | `onRecvCompetitionEventPointGatheringTeamPointAck` consumer |
| `+0x168` | `0x141622080` | `onRecvCompetitionEventPointGatheringRankAck` consumer |
| `+0xD8` | `0x1416369F0` | keyed-tree update callback; business meaning remains unassigned |

This is a receiver-level cross-reference, not proof that the Schedule callback updates the Atelier selector. The TeamPointAck call reaches the receiver through `CTRLobbyUI+0x2D00+0x30`; the RankAck and `+0xD8` routines use the global object `0x142B40AD0+0x30`. These resolve to the same EventChannel parser/list object address in the analyzed executable. The callback methods are distinct virtual slots and must not be conflated.

### Proof boundary

- **Confirmed:** the raw2117 wrapper checks the listener at parser/list object `+0x30` and, if non-null, calls virtual slot `+0xC0` with the parsed Schedule row vector.
- **Confirmed:** separate CompetitionEvent callbacks call slots `+0x160` and `+0x168` on the same receiver subobject; the keyed-tree routine calls `+0xD8` on it.
- **Not proven:** the concrete vtable address/type of the attached receiver, the non-null writer that attaches it, the implementation behind slot `+0xC0`, and any state update from that method into the TypeID47 selector or visible Atelier controls.
- **Not justified:** changing Server Schedule fields, row ID, PartyType, DB conditions, or GUI selection behavior from this cross-reference alone.

Next static target remains the concrete vtable and registration writer for parser/list `+0x30`. If the exact R188607 executable/disassembly is not available in the active analysis workspace, do not invent further native addresses or claim the receiver has been resolved.
