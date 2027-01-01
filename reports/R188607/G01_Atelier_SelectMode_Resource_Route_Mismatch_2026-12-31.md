# G01 Atelier — SelectMode and Sylinder resource-route mismatch

Date: 2026-12-31  
Client: R188607 `trgame_unpacked(1).exe`  
SHA-256: `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`  
Research repository: `Vaelith7K/TalesRunner-R188607-Server-Research`, branch `main`

## 1. Confirmed parent-resource references

The exact Research resource blob `gui3/2025_atelier/lobby/2025_atelier_lobby.gui` (blob `5282d6ebec169a4de6b76452642d3c81837b2216`, 16,238 bytes) has internal dialog name `2025_Atelier_Lobby`.

Its two child routes resolve to older Nightmare resources:

| Route kind | Route/control name | Embedded child path |
|---|---|---|
| `SubDlgRouteJ` | `SelectMode` | `f:\\svn\\kr_trunk\\gui3\\2024_nightmare\\lobby\\2024_nightmare_selectmodedlg.gui` |
| `SubDlgRouteN` | `Sylinder` | `f:\\svn\\kr_trunk\\gui3\\2024_nightmare\\lobby\\2024_nightmare_lobby_sylinderdlg.gui` |

These are literal strings extracted from the parent `.gui` blob, not inferred from filenames.

## 2. Correct Atelier children exist in the same Research snapshot

| Resource | Blob SHA | Confirmed internal name / notable controls |
|---|---|---|
| `gui3/2025_atelier/lobby/2025_atelier_selectmodedlg.gui` | `c6bdd72e24dea33d10919ac6c2435a5c26891358` | `2025_Atelier_SelectModeDlg`; Join_1…Join_10; DisJoin_1…DisJoin_10; InfoBtn1…10; MapImg1…10; `WinLose_Dlg1Copy` |
| `gui3/2025_atelier/lobby/2025_atelier_lobby_sylinderdlg.gui` | `11a812345b23471a2e1f31dc38959a283b0ac932` | `2025_Atelier_Lobby_SylinderDlg`; `MyAtelierBtn`, `TierName`, `TierImg`, `SelectModeCopy`, `GaugeCopy` |

The referenced Nightmare SelectMode file is `gui3/2024_nightmare/lobby/2024_nightmare_selectmodedlg.gui` (blob `e753f98f9fe5a4f1c8c0e88cbe96a884b562ab99`). Its internal dialog name is `2021_EmotionIsland_SelectModeDlg`; it contains Join_1…Join_9 and `WinLose_Dlg1Copy`, but no Join_10.

The referenced Nightmare Sylinder file is `gui3/2024_nightmare/lobby/2024_nightmare_lobby_sylinderdlg.gui` (blob `78d0867e7c3b1492b8a81325bb0159a7675cb177`). Its internal dialog name is `2023_Blossom_Lobby_SylinderDlg`; it contains old SeasonPass/Gauge controls and does not contain `MyAtelierBtn`.

This is a concrete resource cross-reference mismatch: the 2025 Atelier parent names 2024 Nightmare children even though dedicated 2025 Atelier children exist in the same resource set.

## 3. Native Type47 path evidence

The Type47 object primary vtable begins at VA `0x141CDA0D0`; constructor `0x14016BDF0` initializes the `CTRWinterChannel2025Dlg` object and calls base initializer `0x140D3F480`.

Its Type47 UI initialization method `0x14016BEB0`:
- builds the root prefix `gui3/2025_Atelier/Lobby/2025_Atelier` from RDATA VA `0x141CD99B0` at callsite `0x14016BF53`;
- passes that prefix into helper `0x140D47BD0` at `0x14016BF79`;
- explicitly loads `script/EventChannel/Winter2025/Atelier_roominfo.txt` from VA `0x141CD9AF0` at callsite `0x14016C021`.

The EXE also contains the full path strings:
- `gui3/2025_Atelier/Lobby/2025_Atelier_Lobby.gui` at VA `0x141CD99E0`;
- `gui3/2025_Atelier/Lobby/2025_Atelier_SelectModeDlg.gui` at VA `0x141CD9AC0`;
- `gui3/2025_Atelier/Lobby/2025_Atelier_Lobby_SylinderDlg.gui` at VA `0x141CD9920`.

Important limit: a focused disassembly xref scan found a direct code reference to the root prefix and Atelier roominfo path, but no direct code xref to the full SelectMode/Sylinder path constants. Their presence proves the Client binary knows those paths; it does not alone prove those full strings are dynamically loaded in this execution path. The parent `.gui` itself is the direct source of the embedded `SubDlgRouteJ/N` child paths.

## 4. Link to the Schedule receiver

The existing raw2117 callback chain is:
- parser `0x1407B3180` → wrapper `0x141636910`;
- wrapper loads the EventChannel parser/list object's attached listener at `+0x30`;
- it calls listener virtual slot `+0xC0` only when non-null.

For `CTRWinterChannel2025Dlg`, the vtable at `0x141CDA0D0` has slot `+0xC0` pointing to thunk `0x140D412A0`. The thunk loads `[this+0x78]`; if null, it returns without processing the Schedule rows; otherwise it tail-jumps to `0x14020C0F0`.

Consumer `0x14020C0F0` reads its UI object through the nested pointer's `+0x10`, calls the GUI control lookup helper `0x1416D6C70`, and updates dynamic controls named:
- `Win%d`
- `Lose%d`
- `Alarm%d` and `Alarm`
- `Mission%d`
- `RewardBtndis`
- `ObjectView`

The `WinLose_Dlg1Copy` frame exists in both the older Nightmare SelectMode file and the correct Atelier SelectMode file. This supports a relationship between the Schedule consumer and the SelectMode GUI, but does not yet prove the concrete object stored at `CTRWinterChannel2025Dlg+0x78`, or prove that a bad child route is the reason it is null.

## 5. Assessment

**Confirmed**
1. The 2025 Atelier parent resource embeds older 2024 Nightmare paths for both `SelectMode` and `Sylinder`.
2. Dedicated Atelier child resources exist in the same Research resource snapshot.
3. The wrong SelectMode file has only nine Join buttons and a different internal dialog name; the correct Atelier file has ten.
4. The Type47 Schedule callback is dropped when `CTRWinterChannel2025Dlg+0x78` is null; otherwise it updates the nested UI controls listed above.

**Strongly supported, not yet proven at runtime**
- The parent `2025_Atelier_Lobby.gui` is expected to supply the `SelectMode` and `Sylinder` child routes for the Type47 lobby UI.
- Its old child paths are a plausible explanation for the missing ten-stage Atelier selector and missing Atelier-specific Sylinder controls.

**Still unknown**
- Whether the running Client actually loads this exact parent blob and follows `SubDlgRouteJ/N` rather than a separately selected resource path.
- The concrete class/object stored at Type47 member `+0x78`, and the exact registration code that sets it.
- Whether this mismatch directly causes the `+0x78` null gate or merely loads an obsolete-but-compatible child dialog.

## 6. Next exact step

Do not change Server Schedule row ID, dates, RoomKinds, PartyType or DB. Do not patch the Client executable.

Next, trace the Type47 parent GUI load and the generic `SubDlgRouteJ` instantiation path, then identify the setter for `CTRWinterChannel2025Dlg+0x78`. If the loader confirms it consumes the embedded path literally, prepare a separate, reversible resource correction replacing both old child references with:
- `gui3/2025_atelier/lobby/2025_atelier_selectmodedlg.gui`
- `gui3/2025_atelier/lobby/2025_atelier_lobby_sylinderdlg.gui`

A live Client test is still required after any resource change. No resource, Server source, DB or Client binary was modified in this investigation.
