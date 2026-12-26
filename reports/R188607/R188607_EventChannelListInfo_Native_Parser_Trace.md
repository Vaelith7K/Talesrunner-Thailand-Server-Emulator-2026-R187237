# R188607 EventChannelListInfo — Native Parser and Post-Matcher Record Map

- Target Client: R188607
- Client executable SHA-256: `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`
- Research repository revision: `b3d8e191e06aadc5932c1b74cd3066180571bceb`
- Research path: `script/eventchannellistinfo.txt`
- Research Blob SHA: `dc0c791fc8dc394cb2e49cf7dbb3dd3521e8e3c6`
- Server repository/branch: `Vaelith7K/Talesrunner-Thailand-Server-Emulator-2026-R187237` / `work/r187237-room-inner-opcode-compat`
- Server source HEAD before this documentation correction: `406cbfcd510fcf2862a23476c82f9af5077940cd`

## 1. Source row and raw columns

Research `script/eventchannellistinfo.txt` has a header whose decoded column labels are control name, order, and `EVENT_CHANNEL_TYPE`. The target line is exactly:

```text
2025Atelier,45,47
```

| Column | Raw value | Meaning proven by source header | Native handling established by this trace |
|---|---|---|---|
| 1 | `2025Atelier` | Control name / identifier | Matching text exists in two active selector ImageButton descriptors; the precise runtime duplicate/binding is unresolved |
| 2 | `45` | Order value | It is captured by the three-field row matcher; its exact native sort/order consumer is unresolved |
| 3 | `47` | `EVENT_CHANNEL_TYPE` | It is captured as text and follows the string handling path described below; it is **not proven** to be either native numeric tree key |

The source header's TypeID meaning remains distinct from raw opcode 47, PartyType 148/149, TeamIndex1=148, event PGNum, and reward IDs. Static TypeID47 factory support is an independent Client fact; it does not change the parser boundary below.

## 2. Lobby initialization and file loading

- Path literal: `script/EventChannelListInfo.txt`, VA `0x141ECE950`.
- Lobby initialization callsite: `0x14123BB47`.
- Loader/parser object constructor: `0x141058AB0`.
- Returned object storage: global `0x142B40AD0`.
- The loader calls parser body `0x141057C20` with the catalogue path and parser subobject. This is a native file-load path, not only an embedded path string.
- The parser reads successive lines through `0x141A097D0` at `0x141057DB0`; it materializes the comment marker `//` at `0x141057DD5–0x141057DE0`, checks it through `0x141920F10` at `0x141057DF2`, and loops past comment lines.

## 3. Regex input versus the downstream record vector

At `0x141057D08–0x141057D1E`, the parser configures a matcher with the pattern at VA `0x141CD19C8`. The bytes decode exactly to:

```regex
(.+?),(.+?),(.+?)
```

This input matcher has three comma-separated capture groups. However, the downstream 0x18-byte record vector consumed later in the function must **not** be treated as the raw regex match-result array: after matcher setup, the parser passes through conversion/descriptor helpers at `0x14008F9B0`, `0x1400D7BB0` and `0x14008F300` before counting and consuming the vector.

At `0x141058039–0x141058063`, the parser computes the downstream vector's record count from its begin/end pointers at `[rsp+0x100]` and `[rsp+0x108]`, using a 0x18-byte stride. The index checks at the following callsites refer to this post-matcher vector. The available static trace does not establish how each downstream record index is produced from the original three captures or any additional descriptor state.

## 4. Result record 3 — string data, not an integer key

- When the downstream vector contains more than three records, the parser selects result record index 3 at base `+0x48`; the selection is visible at `0x141058303–0x141058314`.
- Helper `0x14008ECB0` copies that record's range into a string.
- The parser walks the resulting string to its terminator and appends it to the output string object at `[rsp+0x178]` through `0x14002AFF0` (call at `0x141058345`).
- String data is appended here. This is not the imported `atoi` path.

The exact semantic name of downstream result record 3, and whether it corresponds directly to one of the CSV columns or to a transformed/combined descriptor value, are not established. Do not label result index 3 as “regex capture group 3” merely because the input regex has three captures.

## 5. Result records 4 and 5 — conditional numeric tree keys

### Result record 4 / first native tree

- The code tests the downstream vector count against 4 at `0x14105808E`. When the downstream count is greater than 4, it selects base `+0x60` (record index 4) at `0x141058093`; otherwise it uses the fallback object at `[rsp+0x120]`.
- The selected text is copied to a temporary string. The CRT `atoi` IAT slot is `0x141C67320`; the first call instruction is at `0x141058248`.
- The returned integer is stored at `[rsp+0x88]`. It becomes the key at node offset `+0x20` for the first native tree; the node allocation is 0x50 bytes and insertion uses `0x14002A880` (call at `0x14105870C`).

### Result record 5 / second native tree

- The code tests the downstream vector count against 5 at `0x1410583D4`. When the downstream count is greater than 5, it selects base `+0x78` (record index 5) at `0x1410583D7`; otherwise it uses the same fallback object at `[rsp+0x120]`.
- The selected text is passed through the same CRT `atoi` IAT slot `0x141C67320`, with the second call instruction at `0x14105858C`.
- The returned integer is stored at `[rsp+0x170]` and is then used as the key at node offset `+0x20` for a second native tree. Its node allocation is 0x48 bytes and insertion also uses `0x14002A880` (call at `0x141058824`).

These are two separate, conditional numeric-key paths. The producer/meaning of downstream records 4 and 5 and their business meanings have not been identified. The current evidence does not map result records 4 or 5 to CSV order `45`, `EVENT_CHANNEL_TYPE=47`, or any other source column.

## 6. Evidence boundary and follow-up

**Confirmed:** Lobby-init file load; line-by-line reading and comment skipping; the exact three-capture regex; the later 0x18-byte vector count; result index 3's string-copy/append path; conditional result indices 4 and 5 being converted with `atoi` and used as keys in two different native trees.

**Not confirmed:** how the downstream vector is produced from the regex/descriptor helpers; the semantic source of result records 3/4/5; any mapping of the two numeric keys to CSV values `45` or `47`; the order-45 consumer; the first-field-to-active-GUI-control binding; which duplicate `2025Atelier` descriptor is live; and the selected-row callback to TypeID47 vtable slot `+0x90`.

For `2025Atelier,45,47`, the third CSV field remains source-labelled `EVENT_CHANNEL_TYPE` and its text value is `47`, but the parser trace does **not** prove that `EVENT_CHANNEL_TYPE=47` is either numeric tree key. Static TypeID47 factory support and the separate catalogue row remain valid; the previously claimed numeric-index link is withdrawn.

This Client-side parser trace does not define a wire opcode, Server ACK, PartyType, schedule, reward or DB field. No Server implementation change is justified by this evidence alone. No C# build, deployed Server test, DB runtime query or live Client click test was performed.

## 7. Related reports

- [Selector descriptor bytes and TypeID47 row](R188607_Lobby_Channel_Selector_Descriptor_Crosscheck.md).
- [Selector configurable values and source fields](R188607_Lobby_Channel_Selector_Configurable_Parameters.md) §11.
- [Native EventChannelBtn / Type47 dispatch trace](R188607_EventChannelBtn_Native_NameDispatch_Trace.md) §§4, 15, 24–26.
- [Current callback-binding frontier](R188607_EventChannelBtn_Callback_Binding_Research_Frontier.md) §§37–40.
- [Type47 feature/request matrix](R188607_Atelier_Type47_Feature_Request_Matrix.md).
