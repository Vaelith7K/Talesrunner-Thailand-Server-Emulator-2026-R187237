# G01 — Disambiguate the Lobby Event and Atelier Lobby GUI layers

Date: 2027-01-01 (Asia/Bangkok)  
Target Client: R188607  
Client executable SHA-256: `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`  
Research repository: `Vaelith7K/TalesRunner-R188607-Server-Research`, branch `main`, revision `b3d8e191e06aadc5932c1b74cd3066180571bceb`  
Server repository/branch: `Vaelith7K/Talesrunner-Thailand-Server-Emulator-2026-R187237` / `work/r187237-room-inner-opcode-compat`

## 1. Result in one sentence

The user's description is correct: **2025 Atelier has its own Lobby root page**. However, the Client route passes through a generic Lobby Event Channel selector first, and the already-discovered wrong Nightmare paths are only child dialogs inside the Atelier Lobby root. They are not the Atelier root page itself and cannot, by themselves, explain an empty generic Event Channel selector.

## 2. The actual Client screen hierarchy

| Layer | Screen / resource | What the Client evidence says |
|---|---|---|
| A. Lobby entry | `SubLobbyFrame/EventChannelBtn` in the normal Lobby | Native `CTRLobbyUI::onButtonClick` has a distinct `EventChannelBtn` branch. It activates the Event Channel selector child. This is not `GoToPark_169`. |
| B. Event Channel chooser | `gui/lobby/LobbyChannelDlgEvent.gui` (Research path stored lowercase as `gui/lobby/lobbychanneldlgevent.gui`) | The selector resource has root `LobbyChannelDlgEvent`. Its active button descriptor includes `2025Atelier` twice. The catalogue row `2025Atelier,45,47` identifies order 45 and Event Channel Type 47. |
| C. Atelier Lobby root | `gui3/2025_Atelier/Lobby/2025_Atelier_Lobby.gui` | The TypeID47 Client object is `CTRWinterChannel2025Dlg`. Its initialization path builds the Atelier root prefix and explicitly loads `Atelier_roominfo.txt`. Research contains the corresponding root asset `gui3/2025_atelier/lobby/2025_atelier_lobby.gui`, internal dialog name `2025_Atelier_Lobby`. |
| D. Atelier child panels | `SelectMode` and `Sylinder` subdialogs referenced by the Atelier root | The Research parent embeds old 2024 Nightmare child paths even though Atelier-specific child resources exist. This is where the previously reported route mismatch occurs. |

Keep the separate `EventChannelRenewalUI` system out of this chain. Its loader/configuration lives under `script/eventchannelrenewal/main/` and the inspected data describes older 2022/2023 channel families; it is not the TypeID47 `2025Atelier` selector route.

## 3. Exact evidence

### A. Generic Event Channel chooser

- Client executable SHA above; the static native trace identifies `CTRLobbyUI::onButtonClick`'s exact-name `EventChannelBtn` branch. It calls the child-dialog manager in mode 2 to show the cached `LobbyChannelDlgEvent.gui` child.
- Latest Research resource `gui/lobby/lobbychanneldlgevent.gui`, blob `c6f99c6b7d252cec8d447a76006545c7e796928c`, is a `TRGUIDescFile` with root `LobbyChannelDlgEvent`; it serializes 92 ImageButton records.
- The `2025Atelier` ImageButton is present twice (record/name offsets 19,194/19,207 and 33,638/33,651). Both records reference `1024_channelbtn06.png`.
- `script/eventchannellistinfo.txt`, blob `dc0c791fc8dc394cb2e49cf7dbb3dd3521e8e3c6`, contains the exact row `2025Atelier,45,47`; its header says control name, order, Event Channel type.
- This establishes that the Research selector resource and the catalogue both contain an Atelier entry. It does **not** prove which duplicate is hit-tested, that the installed package has these bytes, or that a visible click is registered and dispatched to TypeID47.

### B. TypeID47 loads the Atelier Lobby root

- Client factory path maps TypeID 47 to `CTRWinterChannel2025Dlg`.
- Type47 constructor: `0x14016BDF0`; UI initializer: `0x14016BEB0`.
- The initializer builds root prefix `gui3/2025_Atelier/Lobby/2025_Atelier` (callsite `0x14016BF53`), passes it to helper `0x140D47BD0` (`0x14016BF79`), and explicitly loads `script/EventChannel/Winter2025/Atelier_roominfo.txt` (`0x14016C021`).
- The executable contains the full root path `gui3/2025_Atelier/Lobby/2025_Atelier_Lobby.gui` at VA `0x141CD99E0`.
- The matching Research root resource is `gui3/2025_atelier/lobby/2025_atelier_lobby.gui`, blob `5282d6ebec169a4de6b76452642d3c81837b2216`, internal dialog `2025_Atelier_Lobby`, size 16,238 bytes.

This is why the Atelier page is genuinely an Atelier Lobby. It is downstream of the generic Event Channel selector, not the same dialog as that selector.

### C. The already-found mismatch is inside the Atelier root

The parent root blob above embeds these literal route strings:

| Route | Embedded path in Atelier parent | Dedicated Atelier child that exists in the same Research revision |
|---|---|---|
| `SubDlgRouteJ` / `SelectMode` | `gui3/2024_nightmare/lobby/2024_nightmare_selectmodedlg.gui` | `gui3/2025_atelier/lobby/2025_atelier_selectmodedlg.gui`, blob `c6bdd72e24dea33d10919ac6c2435a5c26891358`; internal name `2025_Atelier_SelectModeDlg`; Join_1…Join_10 |
| `SubDlgRouteN` / `Sylinder` | `gui3/2024_nightmare/lobby/2024_nightmare_lobby_sylinderdlg.gui` | `gui3/2025_atelier/lobby/2025_atelier_lobby_sylinderdlg.gui`, blob `11a812345b23471a2e1f31dc38959a283b0ac932`; internal name `2025_Atelier_Lobby_SylinderDlg`; includes `MyAtelierBtn`, `TierName`, `TierImg` |

The old Nightmare targets have internal dialog names `2021_EmotionIsland_SelectModeDlg` and `2023_Blossom_Lobby_SylinderDlg`; the SelectMode target has only Join_1…Join_9, and the Sylinder target lacks `MyAtelierBtn`.

**Scope of this defect:** these routes affect child panels after the Atelier parent/root is reached. They are strong evidence of incorrect SelectMode/Sylinder resource wiring in the Research snapshot. They are not evidence that the generic Event Channel chooser is empty, nor proof that the Atelier parent/root itself fails to load.

Related Type47 Schedule callback evidence: vtable slot `+0xC0` enters thunk `0x140D412A0`, which reads `CTRWinterChannel2025Dlg+0x78`; if null, Schedule row processing returns without updating its nested UI. The non-null consumer `0x14020C0F0` resolves controls such as `Win%d`, `Lose%d`, `Alarm%d`, `Mission%d`, `RewardBtndis`, and `ObjectView`. The exact object/writer for member `+0x78` remains unproven. The route mismatch is a candidate explanation for missing nested controls, not a proven explanation for the null gate.

### D. EventChannelRenewal is another, separate UI family

Research files:
- `script/eventchannelrenewal/main/eventchannelrenewalui.data`, blob `edcf16351dee66a11a8b6f979d742a8abeb194ee`.
- `script/eventchannelrenewal/main/eventchannelrenewallobby.data`, blob `4e65b7ea2bac75aee1c7282f1d67f18acf1cb149`.
- `script/eventchannelrenewal/eventchanneldata.data`, blob `004ac561da69279b16b1d4b0989e06493ca57cea`.

The inspected entries are for 2022_JSCompany, 2022_Dimension and 2023_DimensionTryOut; `StartEventChannel=false` appears in the eventchannel data. There is no 2025 Atelier GUI entry in those listed Renewal UI records. Do not treat EventChannelRenewal as the data source or bootstrap for the TypeID47 Atelier root based on these files.

## 4. How to classify the user's “blank Event page” symptom

The next investigation depends on which layer is actually blank:

1. **After pressing Event, the channel chooser itself is empty / does not show 2025Atelier:** investigate Layer B: installed `LobbyChannelDlgEvent.gui`, `EventChannelListInfo.txt`, duplicate button selection, native event registration and selector-row callback. The SelectMode/Sylinder route mismatch is downstream and does not explain this state.
2. **The chooser appears, but selecting 2025Atelier does not display the Atelier parent page:** investigate Layer C: TypeID47 row-selection handoff, activation/gates, root GUI lookup/load outcome and installed resource package. The child route mismatch is not yet the first cause to assume.
3. **The Atelier parent page appears, but its stage selector / Join controls or Sylinder panel are empty, wrong, or missing:** Layer D is where the old Nightmare child routes are directly relevant. Validate the installed parent blob, then correct/repack only those child path references in a reversible Client-resource change and test the live Client.
4. **A different EventChannelRenewal page is being opened:** trace that separate UI family and its local date/data gate; do not route it through TypeID47 or infer it from the Atelier GUI files.

## 5. Existing runtime evidence — do not repeat or change unrelated settings

User-provided `diagnostics-20270101.log` already records:
- `useCompetitionEvent=34` as ClientVisible;
- PartyUserInfo ACK with PartyType148 / EventType34;
- Schedule ACK with all Atelier RoomKinds 392–400/402;
- PlayerCount cache/ACK includes all ten Atelier RoomKinds, each Min1/Max8;
- no RX raw207 / logical QuickJoin in the 64-event connection history.

Therefore PlayerCount is not the next task for this symptom, and QuickJoin has not yet been reached in that capture. Prior controlled RoomKindInfo tuples 54/61/3 are candidate test values, not direct production proof. All seven Atelier MapInfo rows remain absent in the user's prior DB results; do not start/Ready/GoalIn until those rows are authoritatively supplied and verified.

## 6. Change and verification status

- No Server source, opcode map, ACK, DB row, Client executable, or Client resource was changed in this investigation.
- No Client resource pack has been confirmed to match the Research blobs; installed-package identity and actual runtime path resolution remain unverified.
- No C# build, Client repack, or live UI test was performed.
- Confirmed status is **static Client/Research resource evidence**, not a runtime fix.

## 7. Next exact action

Do not patch the Server or edit/repack the Client resource yet. First identify the failing layer from the actual Client state, then validate that layer's installed resource against the exact Research blobs above. For Layer B, continue the visible `EventChannelBtn` / `2025Atelier` registration and row-selection handoff. For Layer C, continue the TypeID47 activation/root GUI load outcome. Only for Layer D should the two Atelier child route strings be corrected.

After the true Atelier SelectMode child is visible, test Join_1 once and capture raw207 (RoomKind392 / Map5314). Do not diagnose QuickJoin before that request exists, and do not proceed to race start while MapInfo remains missing.

## 8. Source reports

- `reports/R188607/R188607_EventChannelBtn_Native_NameDispatch_Trace.md`
- `reports/R188607/R188607_Lobby_Channel_Selector_Descriptor_Crosscheck.md`
- `reports/R188607/R188607_EventChannelListInfo_Native_Parser_Trace.md`
- `reports/R188607/G01_Atelier_SelectMode_Resource_Route_Mismatch_2026-12-31.md`
- `reports/R188607/G01_Atelier_Client_GUI_Route_Check_2027-01-01.md`
- `reports/R188607/R188607_EventChannelRenewal_Bootstrap_Trace.md`
