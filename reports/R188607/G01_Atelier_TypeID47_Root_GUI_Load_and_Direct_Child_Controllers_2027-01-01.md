# G01 — TypeID47 Atelier Lobby root load and direct child-controller paths

Date: 2027-01-01 (Asia/Bangkok)  
Target Client: R188607  
Client executable: `trgame_unpacked(1).exe`  
SHA-256: `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`  
Research source: `Vaelith7K/TalesRunner-R188607-Server-Research`, branch `main`, revision `b3d8e191e06aadc5932c1b74cd3066180571bceb`  
Server repository/branch: `Vaelith7K/Talesrunner-Thailand-Server-Emulator-2026-R187237` / `work/r187237-room-inner-opcode-compat`

## 1. Executive result

The R188607 Client has a concrete TypeID47 path that explicitly loads the Atelier parent Lobby GUI and then attaches the Atelier SelectMode and Sylinder child UI through **dedicated Atelier paths passed to Client UI loaders**.

This changes the interpretation of the previously found Research parent-resource mismatch:
- The Research `2025_atelier_lobby.gui` does contain stale `SubDlgRouteJ/N` strings pointing at 2024 Nightmare assets.
- However, the TypeID47 Client code independently carries the full Atelier parent, SelectMode and Sylinder paths and passes them to `CTRUserInterface::loadGUI` paths.
- Therefore the stale parent route strings are a confirmed static resource inconsistency, but they are **not yet a proven runtime cause** of the blank Atelier page or missing Join controls. In the traced TypeID47 path, the direct child-controller loads may supersede those embedded routes.
- Do not patch/repack the parent resource just because the stale strings exist. First capture whether the explicit root and child loaders return null/fail in the running Client.

## 2. Artifact identity and available resource-package boundary

The exact Library executable `trgame_unpacked(1).exe` was materialized and SHA-256 recomputed:
- Size: 50,590,720 bytes.
- SHA-256: `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`.
- This matches the established R188607 artifact used by the preceding Client reports.

The Library `GameLauncher.zip` was also materialized and inspected. It contains a Visual Studio GameLauncher source/project, launcher build files and a demo video; it has no `gui3`, Atelier resource tree, game resource archive or Client pack. It cannot be used to establish the resources installed beside the user's running Client.

Consequently the exact R188607 executable is identified, but the installed Client GUI asset package remains unavailable/unverified in this session.

## 3. Direct Atelier parent GUI root load

### 3.1 Parent root path stored by the TypeID47-side GUI object

Client routine `0x14016BB50` initializes the 0x308-byte event-channel UI object and writes the exact 46-byte path:

```text
gui3/2025_Atelier/Lobby/2025_Atelier_Lobby.gui
```

- Path literal: VA `0x141CD99D8`.
- String assignment callsite: `0x14016BD93–0x14016BDA1`.
- Destination field: object `+0x1C8`.
- The same initializer stores the PartyType interval fields at `+0x1EC/+0x1EE`: lower `0x0093` (147) and upper `0x0096` (150).

This is stronger than merely finding a filename string: the exact path is copied into the object field later consumed by the GUI load routine.

### 3.2 Runtime Client gate and load callsite

The root loading method is `0x140D3F510` (vtable slot `+0x08` on the event-channel UI object initialized above).

Its path is:

1. Runs the object's pre-load virtual callbacks at vtable slots `+0x10` and `+0x28`.
2. Retrieves the Client manager through `0x14003B050`.
3. Reads the current 16-bit value at manager offset `+0x9788`.
4. Applies strict bounds using object fields `+0x1EC` and `+0x1EE`: values `<=147` or `>=150` branch away; the accepted interval is 148 or 149.
5. For an accepted value, calls `0x1413E1CA0` with RDX = object `+0x1C8`, the full Atelier parent path.
6. Stores the returned UI root pointer at object `+0x30`.
7. A null return branches to failure/cleanup at `0x140D3FC5F`; subsequent control binding is not performed on that path.

The previously established TypeID47 UI gate `useCompetitionEvent=34` is a **separate earlier condition** in the custom-control descriptor/factory path. Do not conflate it with this later PartyType interval check.

### 3.3 Who enters this root loader

Type47 method `0x14016CCC0` calls `0x140D3F510` at `0x14016CCDF`, then calls its own vtable slot `+0x18` at `0x14016CCEA` for a separate follow-on flag check.

Thus the TypeID47 activation method explicitly enters the root GUI load routine; root-load submission does not depend on a speculative opcode or a new Server ACK.

### 3.4 GUI load error surface

The generic UI loader `0x1413E1CA0` is the same helper used by the explicit root and child path loads. The Client binary contains these diagnostic strings:
- `CTRUserInterface::loadGUI failed! %s`
- `no controls.`
- `not a dialog.`

These strings identify useful Client-side failure categories. Their presence does not prove that any of them occurred in the user's current session; no corresponding live Client log was available here.

## 4. SelectMode is also directly path-loaded

The Type47 initializer `0x14016BEB0` creates the `CTREventChannelSelectModeDlg` controller using:
- GUI path: `gui3/2025_Atelier/Lobby/2025_Atelier_SelectModeDlg.gui`, literal VA `0x141CD9AB8`, length 0x36.
- Room configuration: `script/EventChannel/Winter2025/Atelier_roominfo.txt`, literal VA `0x141CD9AF0`.
- Map-drop configuration: `script/EventChannel/Winter2025/Atelier_mapDropList.data`, literal VA `0x141CD9B28`.
- Constructor: `0x140D4DA10), called at `0x14016C084`.
- The returned controller is stored in the Type47 owner at `+0x60).

The controller constructor stores the supplied full SelectMode GUI path at controller `+0x18). Its vtable method `0x140D4DE80` (slot `+0x80`) passes that stored path to `0x1413E1CA0` and stores the returned child UI pointer at controller `+0x10`.

The parent root loader `0x140D3F510` looks up the root control named `SelectMode` and, when the control is found, invokes the controller at owner `+0x60` via vtable slot `+0x80`. This establishes a direct Atelier-specific SelectMode load path tied to the root control.

## 5. Sylinder is separately path-loaded

The R188607 Client contains the full dedicated path:

```text
gui3/2025_Atelier/Lobby/2025_Atelier_Lobby_SylinderDlg.gui
```

- Literal VA: `0x141CD9908`.
- Type47 initializer builds the path at `0x14016CF45–0x14016CF6A`.
- It finds the root control named `Sylinder` and calls `0x1400C46F0` with that control's ID and the full Atelier path.
- `0x1400C46F0` passes the path to `0x1413E1CA0` and returns the loaded UI pointer.
- The result is stored at Type47 owner offset `+0x248`.

The root-side controller method separately looks up the named `Sylinder` control before attaching its child behavior. This is a second explicit Atelier path, distinct from the embedded Nightmare path in the Research parent GUI.

## 6. Reassessment of the stale Research SubDlgRouteJ/N entries

Research parent blob `gui3/2025_atelier/lobby/2025_atelier_lobby.gui` (`5282d6ebec169a4de6b76452642d3c81837b2216`) still embeds:
- `SubDlgRouteJ SelectMode` → 2024 Nightmare SelectMode.
- `SubDlgRouteN Sylinder` → 2024 Nightmare Sylinder.

Dedicated Atelier child assets also exist:
- `2025_atelier_selectmodedlg.gui`, blob `c6bdd72e24dea33d10919ac6c2435a5c26891358`.
- `2025_atelier_lobby_sylinderdlg.gui`, blob `11a812345b23471a2e1f31dc38959a283b0ac932`.

**New interpretation:** the Client executable has direct Atelier-specific child paths and invokes the UI loader with them. The old SubDlgRoute entries may be stale metadata or fallback routing that the TypeID47 direct controller path supersedes. The disassembly traced here does not establish whether the generic GUI framework still consults those fields in parallel. Do not treat the stale path alone as the active runtime target and do not patch the parent file until the installed resource and actual loader result are known.

This corrects the earlier over-weighting of the parent resource mismatch as the likely explanation for the whole missing page. Root and child loads have explicit native callsites; the remaining discriminator is their actual success/failure in the installed Client environment.

## 7. Runtime evidence retained — no Server/DB changes indicated

User-provided `diagnostics-20270101.log` already showed:
- `useCompetitionEvent=34` as ClientVisible.
- PartyUserInfo ACK with PartyType148 / EventType34.
- Schedule ACK with RoomKinds392–400 and 402.
- PlayerCount ACK with all ten Atelier RoomKinds at Min1/Max8.
- No RX raw207 in the 64-event history.

These Server-side facts do not prove that the Client parsed the setting/ACKs or that `0x1413E1CA0` successfully loaded each GUI resource. PlayerCount is already present; QuickJoin was not reached. No reason to change Schedule, PartyType, PlayerCount, ACKs, or QuickJoin source based on this Client trace.

The seven Atelier `tblMapInfo` rows remain absent in prior user Navicat results. Do not Ready/start/GoalIn before those rows are populated from authoritative values.

## 8. Exact next discriminator

1. Verify the GUI resource package actually loaded by the running Client. `GameLauncher.zip` is only launcher source/project and does not contain the resource package.
2. During a fresh Client login and TypeID47 selection, capture the Client-side log/debug output around:
   - `CTRUserInterface::loadGUI failed! %s`
   - `no controls.`
   - `not a dialog.`
3. Determine separately whether:
   - root `2025_Atelier_Lobby.gui` returns a non-null UI pointer at the `0x140D3F510` load;
   - SelectMode direct child load returns a non-null UI pointer through `0x140D4DE80`;
   - Sylinder direct load succeeds via `0x1400C46F0`.
4. If the root load fails, inspect the exact installed path/resource provider and the returned failure; do not seed more Server data.
5. If the root loads but either child fails, compare that child's installed resource bytes and dialog/control names. Only then prepare a reversible GUI asset correction.
6. Once SelectMode is visible and the Join button is enabled, click Join_1 once and capture raw207. Continue RoomKind/MapInfo work only after that request exists.

## 9. Verification boundary

- Exact R188607 Client executable identity/SHA-256: verified.
- Static TypeID47 root path assignment and direct loader call: verified by disassembly.
- Static direct SelectMode path, controller constructor and load call: verified by disassembly.
- Static direct Sylinder path and loader call: verified by disassembly.
- Research parent/child route mismatch: verified by resource bytes.
- Whether the running installed resource package matches Research main: **not verified**.
- Actual return status of root/SelectMode/Sylinder GUI loaders in user's live Client: **not verified**.
- Live Client GUI display or click test: **not performed**.
- Server source, opcode, ACK, DB and Client resource changes: **none**.
- Release build or GitHub Actions: **not run**.

## 10. Related reports

- `reports/R188607/G01_Atelier_Lobby_Event_Layered_Route_Clarification_2027-01-01.md`
- `reports/R188607/G01_Atelier_SelectMode_Resource_Route_Mismatch_2026-12-31.md`
- `reports/R188607/G01_Atelier_Client_GUI_Route_Check_2027-01-01.md`
- `reports/R188607/R188607_Lobby_Channel_Selector_Descriptor_Crosscheck.md`
- `reports/R188607/R188607_EventChannelBtn_Native_NameDispatch_Trace.md`
