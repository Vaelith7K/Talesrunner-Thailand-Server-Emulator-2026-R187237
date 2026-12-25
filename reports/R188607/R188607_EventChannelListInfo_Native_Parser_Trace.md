# R188607 EventChannelListInfo — Native Parser and Type Index Trace

- Target Client: R188607
- Client executable SHA-256: `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`
- Research repository revision: `b3d8e191e06aadc5932c1b74cd3066180571bceb`
- Research path: `script/eventchannellistinfo.txt`
- Research Blob SHA: `dc0c791fc8dc394cb2e49cf7dbb3dd3521e8e3c6`
- Server repository/branch: `Vaelith7K/Talesrunner-Thailand-Server-Emulator-2026-R187237` / `work/r187237-room-inner-opcode-compat`
- Server source HEAD before this documentation update: `9f5a310aac6061737eece1e845005457edde1267`

## 1. Source row and raw columns

Research `script/eventchannellistinfo.txt` has a header whose decoded column labels are control identifier, order, and `EVENT_CHANNEL_TYPE`. The target line is exactly:

```text
2025Atelier,45,47
```

| Column | Raw value | Meaning proven by source header | Additional native behavior |
|---|---|---|---|
| 1 | `2025Atelier` | Control identifier | Exact-string link to selector descriptor is static; which duplicate instance is live remains unresolved |
| 2 | `45` | Order / display-order value | Regex captures it as group 2; no exact sort consumer is proven in this trace |
| 3 | `47` | EVENT_CHANNEL_TYPE | Client converts capture group 3 to an integer and indexes a native tree, proven below |

The value 47 is a resource/catalogue TypeID. Keep it distinct from raw opcode 47, PartyType 148/149, TeamIndex1=148, event PGNum, or a reward ID.

## 2. Lobby initialization and file loading

- Path literal: `script/EventChannelListInfo.txt`, VA `0x141ECE950`.
- Lobby initialization callsite: `0x14123BB47`.
- Loader/parser object constructor: `0x141058AB0`.
- Returned object storage: global `0x142B40AD0`.
- The loader calls parser body `0x141057C20` with the path and parser subobject. This is a native file-load path, not only an embedded path string.

## 3. Line reading and regular-expression shape

The parser calls line reader `0x141A097D0` from `0x141057DB0`. It materializes the comment marker `//` at `0x141057DD5–0x141057DE0`, calls `0x141920F10` at `0x141057DF2`, and loops past lines recognized as comments.

At `0x141057D08–0x141057D1E`, it configures the matcher with a pattern at VA `0x141CD19C8`. The bytes in `.rdata` decode to:

```regex
(.+?),(.+?),(.+?)
```

This has exactly three comma-separated capture groups. The match-result records are 0x18 bytes each; the full match is result index 0, then capture groups 1–3 occupy indices 1–3.

## 4. Third capture is converted and indexed numerically

At `0x141058314–0x141058345`, the code checks that there are more than three match-result records and selects the result at base + `0x48`. Since each record is 0x18 bytes, this is match-result index 3: the third regex capture group.

- Helper `0x14008ECB0` copies that captured range into a string.
- At `0x14105858C`, the string is passed to IAT VA `0x141C67320`.
- The PE import table already resolves this IAT slot to CRT `atoi` (see Native NameDispatch Trace §15.3).
- The returned integer is stored at `[rsp+0x170]` at `0x141058592`.
- At `0x141058720–0x141058824`, this parsed integer becomes the search key used while traversing the second tree; the value is written to the new node's integer key field `+0x20` at `0x1410587D6`, and insertion is performed through `0x14002A880`.

Since the source header labels capture group 3 as `EVENT_CHANNEL_TYPE`, this establishes that Client consumes the TypeID column as a numeric index/key. For `2025Atelier,45,47`, the text `47` is converted to integer 47 and enters that indexed structure.

## 5. Evidence limits and follow-up

**Confirmed:** file load in Lobby initialization; line-by-line parser; comment skipping; a three-capture comma pattern; conversion of capture group 3 through `atoi`; use of the resulting integer as a native tree key.

**Not yet confirmed:** the exact native sort/consumer path for capture group 2 (`45`); the semantic names of parser subobject virtual slots `+0x168` and `+0xD8`; how the first capture string `2025Atelier` is bound to the active selector control; which duplicate `2025Atelier` GUI record is hit-tested; and the selected-row callback to TypeID47 vtable slot `+0x90`.

The current evidence does not authorize a Server opcode/ACK change, PartyType change, LOGIN_OK edit, useCompetitionEvent value guess, DB change, or schedule/reward modification. No C# build, database runtime query, Server runtime test or live Client click test was performed.

## 6. Related reports

- [Selector descriptor bytes and TypeID47 row](R188607_Lobby_Channel_Selector_Descriptor_Crosscheck.md).
- [Selector configurable values and source fields](R188607_Lobby_Channel_Selector_Configurable_Parameters.md) §11.
- [Native EventChannelBtn / Type47 dispatch trace](R188607_EventChannelBtn_Native_NameDispatch_Trace.md) §§4, 15, 24–25.
- [Current callback-binding frontier](R188607_EventChannelBtn_Callback_Binding_Research_Frontier.md) §§37–38.
