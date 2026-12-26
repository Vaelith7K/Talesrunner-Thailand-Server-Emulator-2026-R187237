# R188607 Lobby Event Channel Selector — Descriptor Cross-Check

- Recorded: 2026-12-26 (Asia/Bangkok)
- Target Client: **R188607**
- Client executable SHA-256: `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`
- Research repository: `Vaelith7K/TalesRunner-R188607-Server-Research`
- Research branch/revision: `main` / `b3d8e191e06aadc5932c1b74cd3066180571bceb`
- Server repository/branch: `Vaelith7K/Talesrunner-Thailand-Server-Emulator-2026-R187237` / `work/r187237-room-inner-opcode-compat`
- Server source HEAD inspected before this documentation commit: `61748e0826d25fe5275c229f75116526dcf1097a`

## 1. Source provenance

| Source | Research path | Blob SHA | Bytes |
|---|---|---|---:|
| Main lobby frame | `gui/framebase/main_frame.gui` | `671a7fe8f122eaa86a3746d3dcf5c4f2e6effac0` | 10,391 |
| Event Channel selector | `gui/lobby/lobbychanneldlgevent.gui` | `c6f99c6b7d252cec8d447a76006545c7e796928c` | 33,946 |
| Event Channel catalogue | `script/eventchannellistinfo.txt` | `dc0c791fc8dc394cb2e49cf7dbb3dd3521e8e3c6` | 1,051 |
| Dialog init data | `script/content/lobbychanneldlg_init.data` | `c4468e7333557ed5f56ec0f571aa36c2a8710f5b` | 52 |
| 2025 Atelier page root | `gui3/2025_atelier/lobby/2025_atelier_lobby.gui` | `5282d6ebec169a4de6b76452642d3c81837b2216` | 16,238 |

Earlier absence findings refer to older Research revision `9be91d63932e102f3f6e887f44d81dd665279d94`; they are superseded for latest Research `main` revision `b3d8e191e06aadc5932c1b74cd3066180571bceb`.

## 2. LobbyChannelDlgEvent descriptor

The decoded `gui/lobby/lobbychanneldlgevent.gui` is a `TRGUIDescFile` with root `LobbyChannelDlgEvent`, class `Dialog`, and 92 serialized ImageButton records.

- `2025Atelier` is an active (not `//`-commented) ImageButton in two records: starts at byte offsets **19,194** and **33,638**; name strings are at **19,207** and **33,651**.
- Both records reference `1024_channelbtn06.png` for their button states.
- Preceding 2025 controls `2025SpringBtn`, `2025K-ChampionshipBtn`, `2025AnimalVillage` and `2025Conan` are commented with leading `//` in the first region; `2025Atelier` is not commented there.

This proves two serialized descriptors with the same name. It does not establish which region is visible/hit-tested at runtime or which pointer receives input.

## 3. Catalogue crosswalk

The exact `script/eventchannellistinfo.txt` row is:

```text
2025Atelier,45,47
```

Its header identifies columns as control name, order, and `EVENT_CHANNEL_TYPE`. Thus the row records name `2025Atelier`, order `45`, and `EVENT_CHANNEL_TYPE=47`. This value is a resource type, not an opcode. Keep TypeID 47, PartyType 148/149 and raw wire opcode 47 distinct. The separate `script/content/lobbychanneldlg_init.data` contains only `{"NpcMatchMode":"0"}`; its business meaning is not inferred.

## 4. Client code and other GUI roots

Static Client disassembly establishes that the exact-name `CTRLobbyUI::onButtonClick` EventChannelBtn branch shows the cached `LobbyChannelDlgEvent.gui` child using mode 2, then invokes the custom descriptor loader. The TypeID47 factory path maps the type to `CTRWinterChannel2025Dlg`. The Research GUI now supplies the previously unavailable selector descriptor and active `2025Atelier` ImageButton; the catalogue supplies the matching type-47 row.

The separate `gui/lobby/lobby.gui` has two `EventChannelBtn` ImageButton records (offsets 2,363 and 51,103), a `ChannelModeDlgBase` Frame anchor, and separate `GoToPark_169` ImageButton records (offsets 49,733 and 97,217). The Park control remains distinct.

Research `gui/framebase/main_frame.gui` is present, but its decoded 10,391 bytes contain no ASCII/UTF-16LE `SubLobbyFrame`, `SubLobby` or `EventChannelBtn` names, despite native code resolving `SubLobbyFrame/EventChannelBtn` against Main_Frame. This is an unresolved resource revision/overlay/runtime-tree discrepancy, not proof of a null live lookup. Path capitalization differs between lowercase Research paths and mixed-case executable literals; installed provider behavior has not been observed.

## 5. Evidence boundary

| Fact / edge | Status |
|---|---|
| Selector GUI descriptor present in Research | Confirmed |
| Root name/class | Confirmed: LobbyChannelDlgEvent / Dialog |
| Active `2025Atelier` ImageButton records | Confirmed twice in serialized data |
| Matching `2025Atelier,45,47` catalogue row | Confirmed |
| TypeID47 Client factory / dialog support | Confirmed by Client disassembly |
| EventChannelBtn native branch shows selector child | Confirmed when branch is entered |
| Visible EventChannelBtn ImageButton → native callback registration | **Unproven** |
| Which duplicate `2025Atelier` record is live/hit-tested | **Unproven** |
| Selector row click → TypeID47 slot `+0x90` / factory | **Unproven** |
| Installed mixed-case path resolution and Main_Frame child tree | **Unproven** |
| Runtime `useCompetitionEvent`, PartyType and Type47 activation | Requires same-session Client/Server capture |

## 6. Server impact

No Server implementation change is justified by this resource discovery. Raw2169/inner2/Group23/flag0 remains covered by the profile-specific Group23→CollectionType187 read path. Raw2170/TR Auction command4 and raw2184/PointGathering remain capture-only where their authoritative response/data contracts are unresolved. No shared opcode, generic ACK, LOGIN_OK field, PartyType or runtime setting was changed.

No C# build, deployed Server test, DB runtime query or live Client test was performed.

## 7. Related reports

- [Selector Configurable Parameters](R188607_Lobby_Channel_Selector_Configurable_Parameters.md) §11.
- [Native NameDispatch Trace](R188607_EventChannelBtn_Native_NameDispatch_Trace.md) §24.
- [Callback Binding Frontier](R188607_EventChannelBtn_Callback_Binding_Research_Frontier.md) §37.
- [Type47 Feature Request Matrix](R188607_Atelier_Type47_Feature_Request_Matrix.md).

## 8. Corrected native catalogue parser boundary

The Client's input regex is `(.+?),(.+?),(.+?)`, but the later 0x18-byte vector consumed by the native parser is processed after conversion helpers and is not proven to be the raw regex-capture array. In that downstream vector, result record 3 (`+0x48`) follows a string-copy/append path; records 4 (`+0x60`) and 5 (`+0x78`) conditionally feed two separate `atoi`/tree-key paths when the corresponding record counts exist.

For catalogue row `2025Atelier,45,47`, `47` remains the source-labelled `EVENT_CHANNEL_TYPE` value and the independent Client TypeID47 factory path remains proven. The parser disassembly does **not** prove 47 is a numeric tree key: the producer/meaning of downstream records 4 and 5 and their mapping to CSV fields remain unresolved. Likewise, the exact order consumer for 45, the GUI control binding and selected-row callback remain open.

See [R188607_EventChannelListInfo_Native_Parser_Trace.md](R188607_EventChannelListInfo_Native_Parser_Trace.md) §§3–6 and Selector Configurable Parameters §11.4.
