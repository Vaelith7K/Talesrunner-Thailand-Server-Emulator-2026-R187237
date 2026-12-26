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
