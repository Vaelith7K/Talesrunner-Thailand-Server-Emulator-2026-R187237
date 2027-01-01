# G01 Atelier Parent Route Binary Offsets and GUI Loader Proof Boundary — 2027-01-01

## Scope

This pass continues the R188607 G01 investigation. It verifies the route values in the Research Parent GUI at the byte level, rechecks the dedicated Atelier child dialogs, and correlates those findings with the Client's native GUI-loader callsites. It does **not** change the Parent GUI or any Client package.

## Exact Research resource evidence

Research repository: `Vaelith7K/TalesRunner-R188607-Server-Research`  
Branch: `main`  
Commit at inspection: `b3d8e191e06aadc5932c1b74cd3066180571bceb`

Parent:
- Path: `gui3/2025_atelier/lobby/2025_atelier_lobby.gui`
- Git blob SHA: `5282d6ebec169a4de6b76452642d3c81837b2216`
- GitHub file size: 16,238 bytes
- Binary header: `TRGUIDescFile`

The binary contains two serialized `SubDlgRoute` entries. The subkey byte immediately following the key distinguishes J and N.

| Entry | Key-length field | Key bytes | Subkey | Value begins | Stored path |
|---|---:|---:|---:|---:|---|
| Sylinder route | 1334 (`0B 00`) | 1336: `SubDlgRoute` | `N` at 1347 | 1349 | `f:\\svn\\kr_trunk\\gui3\\2024_nightmare\\lobby\\2024_nightmare_lobby_sylinderdlg.gui` |
| SelectMode route | 1658 (`0B 00`) | 1660: `SubDlgRoute` | `J` at 1671 | 1673 | `f:\\svn\\kr_trunk\\gui3\\2024_nightmare\\lobby\\2024_nightmare_selectmodedlg.gui` |

The path payloads have a trailing `0x03` marker before the following zero byte / next serialized field. Treat the field as structured binary; do not replace strings by a blind byte overwrite or assume a plain null-terminated string format.

### Dedicated Atelier children are present

- `gui3/2025_atelier/lobby/2025_atelier_selectmodedlg.gui`
  - blob SHA: `c6bdd72e24dea33d10919ac6c2435a5c26891358`
  - 19,644 bytes
  - internal dialog name: `2025_Atelier_SelectModeDlg`
  - serialized control names include `Join_1` through `Join_10` and `DisJoin_1` through `DisJoin_10`.
- `gui3/2025_atelier/lobby/2025_atelier_lobby_sylinderdlg.gui`
  - blob SHA: `11a812345b23471a2e1f31dc38959a283b0ac932`
  - 1,845 bytes
  - internal dialog name: `2025_Atelier_Lobby_SylinderDlg`
  - serialized control names include `TierImg`, `TierName`, and `MyAtelierBtn`.

This confirms a real static mismatch between the Parent's embedded route metadata and the dedicated Atelier children in the Research snapshot. It does not establish that those Parent route fields are used by the runtime path below.

## R188607 Client native loader correlation

Client artifact:
- `trgame_unpacked(1).exe`
- SHA-256: `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`

Previously established root loader:
- TypeID47 predicate checks PartyType at `0x140D3F574`.
- Root `loadGUI` call is `0x140D3F5AC`, targeting native loader `0x1413E1CA0`.
- Loader result is stored at owner+`0x30`; null is rejected.
- Readiness helper `0x140D3FFF0` returns bit 1 of the DWORD at root+`0x18` when the root pointer is non-null.

Additional exact child loader callsites from fresh disassembly:
- SelectMode controller calls `0x1413E1CA0` at `0x140D4DEFA`; its return is stored at `[r13+0x10]` at `0x140D4DF02`, then tested for null at `0x140D4DF06–0x140D4DF09`.
- Sylinder loader calls `0x1413E1CA0` at `0x1400C4730`; the result is retained in RBX and returned by the routine at `0x1400C4790`.
- The Client binary also contains the dedicated Atelier root/child resource path strings.

Interpretation:
- The native code has direct loader callsites for the dedicated child dialogs. This makes it unsafe to assume that the Parent's embedded `SubDlgRouteJ/N` values control those particular TypeID47 child loads.
- The stale Parent route values remain a confirmed static fact, but their active runtime effect is **unproven**.
- A static callsite does not prove that the call occurs in the user's session, that the loader returns non-null, or that the dialog is ready/visible.

## Tool / serialization safety audit

The public `arstacth/GUITool` source was inspected:
- `src/Gui/GuiModel.cs`, blob SHA `4fc56f9a97c1c872b34e771f167315aa2b11ee46`.
- Its `KnownKeys` list does not include `SubDlgRoute`.
- Its `ReadProps` path does not decode a value payload for an unrecognized key; the parser uses heuristics to scan controls/properties.
- Its `SaveGui` creates a new `TRGUIDescFile` buffer from the parsed model instead of preserving the original byte stream.

The repository README itself describes the editor as incomplete. Do not use this implementation to rewrite the production Parent GUI unless a complete round-trip test proves every unknown field and byte is preserved.

A newer public announcement for **TRTools 0.1.0** dated 2026-12-20 advertises a GUI editor, PKG extraction/repacking, project output outside the game directory, and byte-identical unchanged saves. Those are the publisher's claims; the executable was not downloaded, run, or independently validated in this session. Reference: https://forum.ragezone.com/threads/release-trtools-0-1-0-all-in-one-tales-runner-client-editor-pkg-gui-effects-characters-maps-items.1281275/

## Installed resource availability

A complete Library listing was paged through: 413 items across 5 pages. It contains no `.gui` or `.pkg` file. The only TalesRunner-related package candidate was the previously inspected `GameLauncher.zip`, which contains launcher source/project material and a demo video, not the installed Client GUI package. Therefore the exact Parent bytes mounted by the user's running Client have not been compared with Research blob `5282d6e...`.

## Current proof boundary

**Confirmed**
1. Research Parent has `SubDlgRouteN/J` values to the 2024 Nightmare Sylinder/SelectMode files at the exact offsets above.
2. Correct 2025 Atelier SelectMode and Sylinder child files exist in the Research snapshot and contain the expected Atelier controls.
3. R188607 native Client code has explicit `loadGUI` calls for root, SelectMode, and Sylinder.
4. Client loader outcomes in the actual session remain unknown.

**Not confirmed**
1. Whether the installed Parent file is byte-identical to the Research Parent.
2. Whether the Parent route metadata is read by the TypeID47 runtime child path.
3. Whether the root/child loader calls execute in the user's session, return non-null, and reach the GUI-ready state.
4. Whether the Event page is blank because of a GUI resource/load issue or a later data/UI initialization issue.

## Next exact action

Stop treating the Parent route mismatch as the proven cause. In a fresh Client session, inspect the loader outcomes separately:
1. Root loader at `0x140D3F5AC`: inspect RAX, owner+`0x30`, then readiness through `0x140D3FFF0`.
2. SelectMode loader call at `0x140D4DEFA`: identify the caller and inspect the loader return/null branch.
3. Sylinder loader call at `0x1400C4730`: inspect the loader return value.
4. Only patch route metadata if runtime evidence shows that this metadata is actually consumed. Use a byte-preserving GUI/PKG editor and retain an untouched backup.
5. Once SelectMode is visibly loaded, verify `Join_1`–`Join_10`, click `Join_1`, and capture raw207. Keep RoomKind/MapInfo server work behind that raw207 boundary.

## Changes made in this pass

- Documentation only in the emulator repository.
- No Server source, DB/SQL, opcode maps, Client binary, Client GUI resource, or package was changed.
- No build, package repack, or live Client test was performed.
