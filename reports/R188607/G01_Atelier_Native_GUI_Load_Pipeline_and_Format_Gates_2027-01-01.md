# G01 Atelier Native GUI Load Pipeline and Format Gates — 2027-01-01

## Scope

This is a static Client-binary continuation of the G01 Atelier investigation. It follows the native GUI loader called by the TypeID47 path and establishes the file-format gates / error branches that can be checked during a real Client run.

No Client, GUI or PKG file was changed. No runtime/debugger session or package repack was performed.

## Exact resource versions and root records

Research repository `Vaelith7K/TalesRunner-R188607-Server-Research`, branch `main`, commit `b3d8e191e06aadc5932c1b74cd3066180571bceb`.

| Resource | Blob SHA | Bytes | Header version at 0x34 | Root name (uint16 length at 0x48) | First control type |
|---|---|---:|---:|---|---|
| `2025_atelier_lobby.gui` | `5282d6ebec169a4de6b76452642d3c81837b2216` | 16,238 | 6 | `2025_Atelier_Lobby` | `Dialog` |
| `2025_atelier_selectmodedlg.gui` | `c6bdd72e24dea33d10919ac6c2435a5c26891358` | 19,644 | 6 | `2025_Atelier_SelectModeDlg` | `Dialog` |
| `2025_atelier_lobby_sylinderdlg.gui` | `11a812345b23471a2e1f31dc38959a283b0ac932` | 1,845 | 6 | `2025_Atelier_Lobby_SylinderDlg` | `Dialog` |

All three begin with the 13-byte `TRGUIDescFile` magic. The uint32 version field at file offset `0x34` is exactly `6` for each. The two-byte root-name length is at `0x48`; the root name starts at `0x4A`. Each root's first serialized control type is `Dialog`.

The dedicated child contents remain as established in the prior report:
- SelectMode has `Join_1`–`Join_10` and `DisJoin_1`–`DisJoin_10`.
- Sylinder has `TierImg`, `TierName`, and `MyAtelierBtn`.

## Native load pipeline and validation branches

Client binary: `trgame_unpacked(1).exe`, SHA-256 `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`, PE32+ x64, ImageBase `0x140000000`.

### A. Outer UI loader

- `0x1413E1CA0` is the native `CTRUserInterface::loadGUI` path used by the TypeID47 root/child callsites.
- It calls internal parser/description helper `0x1416EBC10` at `0x1413E1D27`.
- A nonzero AL from that helper takes the loader error path at `0x1413E1EC1`.
- The outer path has explicit failure text:
  - `CTRUserInterface::loadGUI failed! %s` at VA `0x141F1B0A8`.
  - `: no controls.` at VA `0x141F1B0D0`.
  - `: not a dialog.` at VA `0x141F1B0E0`.
- The root/child caller must still inspect the returned pointer and readiness state; static presence of these messages does not prove any of these failures occurred in the current test.

### B. TRGUIDescFile signature and version gate

Within `0x1416EBC10`, the description-load routine `0x1416EBE70`:
- Looks up/checks the `TRGUIDescFile` signature (13-byte marker) in the loaded description.
- Reads the internal version field at `[rbx+0x15C]`.
- Compares it to `6`; `jg` branches to the `File version is Newer than loader.` diagnostic at `0x1416EBFB3`.
- The corresponding text is at VA `0x141F61310`.

Therefore the static Client loader accepts version `6` at this gate and rejects values greater than `6`. The three Research Atelier files are version `6`, so they do not trip this particular newer-than-loader gate on their recorded headers. This is not proof that the installed Client uses identical files or that the later parsing stage succeeds.

### C. Controls and root-dialog validation

The control-tree validation routine begins at `0x1416EC020`:
- It obtains the serialized control count and iterates controls, building a lookup/tree structure.
- Its wrapper at `0x1416EC23A` calls the description parser, then checks the resulting root/control structure.
- If the parser returns no root/control-description object, the branch at `0x1416EC25F` assigns diagnostic ID `0x2A` and the text `CGUIDescriptionInfo::loadGUI: no controls.` (VA `0x141F612B0`).
- If a valid root candidate is not found, has no required `0x100` flag, has zero controls, or fails the Dialog-type check (the code compares the resolved object's `+0x48` field to `2`), the error branch assigns diagnostic ID `0x2B` and `CGUIDescriptionInfo::loadGUI: not a dialog.` (VA `0x141F612E0`).
- The failure wrapper formats `CGUIDescriptionInfo::loadGUI(%s) failed! %s` at VA `0x141F61338` from the resource path and the parser's diagnostic text.

The exact interpretation of internal object offsets is limited to the disassembly: the code's explicit comparisons and messages are confirmed, but their live values for the current Client session are unknown.

## TypeID47 direct paths remain stronger than the Parent route hypothesis

The same Client binary has dedicated hardcoded path references and calls:
- Root path string at VA `0x141CD99D8`: `gui3/2025_Atelier/Lobby/2025_Atelier_Lobby.gui`, referenced at `0x14016BD93`, copied into the TypeID47 owner configuration; the Root initializer is called at `0x14016CCDF`.
- SelectMode path string at VA `0x141CD9AB8`: `gui3/2025_Atelier/Lobby/2025_Atelier_SelectModeDlg.gui`, referenced at `0x14016C050`, passed to SelectMode construction at `0x14016C084`. The controller calls the native loader at `0x140D4DEFA`; result stored at `[r13+0x10]` and null-tested at `0x140D4DF06–0x140D4DF09`.
- Sylinder path string at VA `0x141CD9908`: `gui3/2025_Atelier/Lobby/2025_Atelier_Lobby_SylinderDlg.gui`, referenced at `0x14016CF5A`, passed to `0x1400C46F0`; that routine calls the native loader at `0x1400C4730` and returns the pointer to the caller.

The TypeID47 root load remains at `0x140D3F5AC`; the returned root is stored at owner+`0x30`. Readiness helper `0x140D3FFF0` returns bit 1 of the DWORD at root+`0x18` when the root pointer is non-null.

Together, these callsites make the Parent's embedded `SubDlgRouteJ/N` to 2024 Nightmare a weaker hypothesis for this TypeID47 path: TypeID47 separately supplies dedicated Atelier child paths. The stale Parent values are still confirmed static data; this analysis does not prove no other code path reads them.

## Editor safety note

The public `arstacth/GUITool` source `src/Gui/GuiModel.cs` (blob `4fc56f9a97c1c872b34e771f167315aa2b11ee46`) is not an appropriate binary-preserving patcher for these files:
- `KnownKeys` omits `SubDlgRoute`, and `ReadProps` does not decode values for unknown keys.
- `SaveGui` builds a new output buffer rather than preserving original bytes.
- The Research resources contain a root-name-length field at `0x48` and root name beginning `0x4A`; the editor's SaveGui writes an integer control count at `0x4C` in its newly built header. This is a different serialization strategy and must not be assumed to round-trip the live resource without loss.
- The README marks the project incomplete.

Do not use this editor to rewrite the production Parent/child GUI resources.

## Updated proof boundary

**Confirmed statically**
1. All three Research Atelier resources are valid-looking `TRGUIDescFile` files with version `6`, named roots, and `Dialog` as their first control type.
2. Client's version gate rejects versions greater than 6; these Research resources are exactly version 6.
3. Client has explicit native error branches/messages for no controls, not a dialog, and newer-than-loader.
4. TypeID47 passes dedicated Atelier paths for root, SelectMode and Sylinder; it separately null-checks SelectMode's loader result and exposes a root readiness test.

**Still unknown**
1. Whether the installed Client GUI files and PKG entries match the Research blobs.
2. Whether each root/child loader call executes in the test session and what each call returns.
3. Whether the root readiness bit becomes set.
4. Whether the Event page fails at resource load, root/child initialization, or subsequent event data/UI initialization.

## Next exact action

Instrument one Client run and capture these checkpoints separately:
1. `0x140D3F5AC`: Root load return RAX; owner+`0x30`; then result of `0x140D3FFF0`.
2. `0x140D4DEFA`: SelectMode load return RAX and the null branch at `0x140D4DF06–0x140D4DF09`.
3. `0x1400C4730`: Sylinder load return RAX and caller storage at owner+`0x248`.
4. Capture Client diagnostics around each call for `no controls`, `not a dialog`, and `File version is Newer than loader.`.
5. Only after all required dialogs load and are ready, click `Join_1` and capture raw207. Then proceed to QuickJoin/RoomKind/MapInfo.

Do not patch Parent routes or change Server/DB/ACK mappings before this evidence. If a resource does fail, first verify the exact installed resource/package bytes and only then choose a byte-preserving repair.

## Changes in this pass

- Static disassembly and Research resource inspection only.
- Documentation-only changes in the emulator repository.
- No Server code, DB/SQL, opcode map, Client binary, GUI file or PKG was changed.
- No build, repack, debugger run or live Client test was performed.
