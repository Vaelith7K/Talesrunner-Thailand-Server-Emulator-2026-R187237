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

## 7. Proof boundary

**Confirmed:** native load path; exact regex; helper's +2 logical-to-absolute mapping; matcher logical result 0 full-line comparison; capture1 string; capture2 `atoi` → first-tree key 45; capture3 `atoi` → second-tree key 47; source header labels column3 `EVENT_CHANNEL_TYPE`.

**Still open:** consumers/lookups of both trees; mapping string `2025Atelier` to the active/hit-tested duplicate GUI descriptor; selected-row callback to TypeID47 factory/vtable `+0x90`; visible Lobby EventChannelBtn callback registration; installed resource path/overlay resolution.

No raw opcode, ACK, PartyType, LOGIN_OK, schedule, reward or DB contract is inferred. No Server/DB implementation changed; no C# build, deployed Server test, DB runtime query or live Client click test was performed.

## 8. References

See [Selector Configurable Parameters](R188607_Lobby_Channel_Selector_Configurable_Parameters.md) §11.4, [Selector Descriptor Cross-Check](R188607_Lobby_Channel_Selector_Descriptor_Crosscheck.md), [Native NameDispatch](R188607_EventChannelBtn_Native_NameDispatch_Trace.md) §25 and [Callback-Binding Frontier](R188607_EventChannelBtn_Callback_Binding_Research_Frontier.md) §41.
