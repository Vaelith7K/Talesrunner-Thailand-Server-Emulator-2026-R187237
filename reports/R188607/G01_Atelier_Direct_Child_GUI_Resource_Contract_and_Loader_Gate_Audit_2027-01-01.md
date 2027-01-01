# G01 Atelier — Direct Child GUI Resource Contract and Native Loader Gate Audit

Date: 2027-01-01 (Asia/Bangkok)  
Target Client: R188607  
Client executable: `trgame_unpacked(1).exe`  
SHA-256: `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`  
Research repository: `Vaelith7K/TalesRunner-R188607-Server-Research`, branch `main`  
Emulator branch: `work/r187237-room-inner-opcode-compat`

## Executive result

The static Client/resource contract for both direct Atelier child GUIs is internally consistent:

- The Type47 initializer contains the exact 2025 Atelier SelectMode and Sylinder file paths.
- The Parent GUI contains actual Frame controls named `SelectMode` and `Sylinder`.
- Both child files exist in Research, have the loader-supported TRGUIDescFile version 6, and have a Dialog root.
- SelectMode contains the Join/DisJoin/JoinMapTitle control families expected by its native method; Sylinder contains `MyAtelierBtn`, `TierImg`, and `TierName`.
- The native parser rejects a GUI version only when it is greater than 6. These three files pass that specific gate.

This rules out a static path spelling mismatch, missing named parent Frame, unsupported version, or missing top-level Dialog as the currently demonstrated cause. It does **not** prove that the user's running Client opens the files successfully, attaches the child pointers, or makes the controls visible. The remaining decision requires the actual runtime return pointers and control lookup results.

## 1. Binary identity and exact resource path constants

The SHA-verified Client contains the following exact ASCII path constants:

| Purpose | Client VA | Exact Client path | Research blob SHA |
|---|---:|---|---|
| Parent | `0x141CD99D8` | `gui3/2025_Atelier/Lobby/2025_Atelier_Lobby.gui` | `5282d6ebec169a4de6b76452642d3c81837b2216` |
| SelectMode | `0x141CD9AB8` | `gui3/2025_Atelier/Lobby/2025_Atelier_SelectModeDlg.gui` | `c6bdd72e24dea33d10919ac6c2435a5c26891358` |
| Sylinder | `0x141CD9908` | `gui3/2025_Atelier/Lobby/2025_Atelier_Lobby_SylinderDlg.gui` | `11a812345b23471a2e1f31dc38959a283b0ac932` |

The two SelectMode data paths passed by the same Type47 constructor are:

- VA `0x141CD9AF0`: `script/EventChannel/Winter2025/Atelier_roominfo.txt`, Research blob `e4de55a02815115cf80631a8c03d3fd855dd3290`.
- VA `0x141CD9B28`: `script/EventChannel/Winter2025/Atelier_mapDropList.data`, Research blob `0a6cb7ab8b2f3012e7d208210e36a46aa45de153`.

All paths use the same resource casing as the native executable. The Research checkout stores the directory/file names in lowercase, but Windows path lookup is case-insensitive; the names and relative path components correspond.

## 2. Parent GUI really has the two direct child host controls

Parent blob: `5282d6ebec169a4de6b76452642d3c81837b2216`, 16,238 bytes, TRGUIDescFile version 6.

The extracted binary records contain:

| Control | File offset | Declared control class |
|---|---:|---|
| `Sylinder` | 1265 | `Frame` |
| `SelectMode` | 1587 | `Frame` |

These are actual named Frame records in the Parent GUI, not just unrelated binary search hits. The file also contains `SelectModeCopy`, but that duplicate is not substituted for the direct `SelectMode` host.

The Parent also retains older `SubDlgRouteJ/N` strings pointing at 2024 Nightmare child paths. That static mismatch remains real, but Type47 independently passes the two 2025 Atelier child paths directly to its loaders. No evidence in this pass proves that generic route metadata overrides those native direct paths. Do not patch the Parent route strings without runtime evidence.

## 3. SelectMode: constructor, parent-root invocation, and child contract

### Native data flow

1. Type47 constructor code around `0x14016C050–0x14016C08A` takes the SelectMode GUI path constant and constructs the SelectMode controller through `0x140D4DA10`.
2. The returned controller is stored at Type47 owner `+0x60`.
3. The Parent/root loader `0x140D3F510` invokes that controller through its vtable `+0xB8` at `0x140D3FB32`.
4. The SelectMode method begins at `0x140D4DE80`. At `0x140D4DEFA` it calls the generic GUI loader `0x1413E1CA0`, passing its stored path at controller `+0x18`.
5. The returned pointer is immediately stored at controller `+0x10` (`0x140D4DF02`). A null result takes the failure/cleanup path; a non-null result continues to child-control setup and dynamic Join title binding.
6. The method contains a `JoinMapTitle{}` template and a `DisJoin_` name prefix. The SelectMode resource includes `JoinMapTitle1`–`JoinMapTitle10` and `DisJoin_1`–`DisJoin_10`, alongside `Join_1`–`Join_10`.

The GUI file therefore contains the control families that this native setup path expects to address. This static correspondence does not prove that the pointer is non-null or that every later binding succeeds.

### SelectMode resource facts

Blob: `c6bdd72e24dea33d10919ac6c2435a5c26891358`, 19,644 bytes.

- Header: `TRGUIDescFile`; version field at file offset `0x34` is 6.
- Root name: `2025_Atelier_SelectModeDlg`.
- First control class: `Dialog`.
- Controls include `Join_1`–`Join_10`, `DisJoin_1`–`DisJoin_10`, `JoinMapTitle1`–`JoinMapTitle10`, map Info controls, and the map/team imagery controls.
- The ten Join buttons align with `Atelier_roominfo.txt` rows for RoomKinds 392–400 and 402.

## 4. Sylinder: explicit parent lookup, direct load, and binding

Type47 callback `0x14016CCC0` handles Sylinder after the RootReady branch:

1. It builds the exact key `Sylinder` at `0x14016CF1A` and calls the root control lookup `0x1416D6C70` at `0x14016CF34`.
2. If lookup returns null, the branch at `0x14016CF3F` skips to `0x14016D074`; no Sylinder child is loaded.
3. If found, Type47 passes the Sylinder path to wrapper `0x1400C46F0` at `0x14016CF7D`. The wrapper calls the same generic loader `0x1413E1CA0` at `0x1400C4730`.
4. The returned pointer is stored at Type47 owner `+0x248` (`0x14016CF85`). If null, the branch at `0x14016CFDF` also skips to `0x14016D074`.
5. Only on a non-null child does the callback bind the parent rectangle and look up `MyAtelierBtn` at `0x14016D02B`, then attach its callback.

The callback still reaches the later raw2170 Auction request when Sylinder lookup is missing or its child load returns null. Therefore raw2170 remains a post-RootReady signal, not proof that Sylinder loaded.

### Sylinder resource facts

Blob: `11a812345b23471a2e1f31dc38959a283b0ac932`, 1,845 bytes.

- Header: `TRGUIDescFile`; version 6.
- Root name: `2025_Atelier_Lobby_SylinderDlg`.
- First control class: `Dialog`.
- Controls include `TierImg`, `TierName`, and `MyAtelierBtn`.

## 5. Generic GUI loader and format gate

The shared generic loader is `0x1413E1CA0`. It calls resource-resolution code around `0x1416EBC10`, which invokes the GUI descriptor parser around `0x1416EBE70`.

The parser reads the GUI version from the parsed file structure at `[object+0x15C]`:

- `0x1416EBEA2`: load version DWORD.
- `0x1416EBEA8`: compare version against 6.
- `0x1416EBEAB`: reject only when version is greater than 6.

Thus version 6 is within the native loader's supported version boundary. All Parent, SelectMode, and Sylinder Research files are version 6 and pass this particular format gate. The generic loader has additional resource-open/parse operations; this static version result alone does not prove successful file resolution or full parse.

## 6. Current proof matrix

| Candidate | Evidence | Current disposition |
|---|---|---|
| Wrong direct SelectMode path | Exact Client constant resolves to existing Research resource | Ruled out as a static path mismatch |
| Wrong direct Sylinder path | Exact Client constant resolves to existing Research resource | Ruled out as a static path mismatch |
| Missing Parent `SelectMode` Frame | Actual Frame record at offset 1587 | Not statically missing; runtime lookup/attachment still unobserved |
| Missing Parent `Sylinder` Frame | Actual Frame record at offset 1265 | Not statically missing; runtime lookup at 0x14016CF34 still unobserved |
| Unsupported GUI version | All three are version 6; native rejects only >6 | Ruled out for the inspected version gate |
| Wrong child root type/name | Both child resources have their expected named Dialog roots | No mismatch found |
| Missing Join controls | SelectMode has Join_1–10, DisJoin_1–10, JoinMapTitle1–10 | No static control-family mismatch found |
| Missing Sylinder button | Child has MyAtelierBtn | No static control mismatch found |
| Old Parent SubDlgRouteJ/N | Confirmed stale 2024 Nightmare strings | Effect on Type47 direct-loader path remains unproven |
| Runtime file resolution / full parse failure | Depends on generic loader result | Open; requires runtime return pointer |
| Child activation/visibility after successful load | Not captured by Server log | Open; requires runtime state observation |

## 7. Next decisive runtime trace

Do not repeat PartyType, `useCompetitionEvent`, PlayerCount, Schedule, Kind19 SQL, or generic opcode-map work.

**SelectMode**
- Break at `0x140D3FB32` to confirm the SelectMode controller invocation.
- Break at `0x140D4DEFA` (generic loader call) and record return RAX at `0x140D4DEFF`.
- Inspect controller `[owner+0x60]+0x10`.
- If null, trace the generic resource resolution/parser path `0x1416EBC10` / `0x1416EBE70`; the version gate is already known to accept version 6.
- If non-null, inspect attachment and visibility of `Join_1`–`Join_10` and `JoinMapTitle1`–`JoinMapTitle10`.

**Sylinder**
- Break at `0x14016CF34` and record the result in RAX at `0x14016CF39` from the `Sylinder` parent control lookup.
- If non-null, break at `0x1400C4730`; record generic loader return at `0x14016CF82` and owner `+0x248`.
- If child is non-null, record `MyAtelierBtn` lookup result at `0x14016D030` and confirm callback attachment.
- If the lookup or child pointer is null, investigate that branch only; do not infer the failure from the later raw2170 request.

**If both children load and bind:** inspect root/display activation and visibility state. Keep TR Auction command5 separate; its semantic fields remain unproven and no fabricated ACK should be sent.

## 8. Change and verification boundary

- Client binary SHA-256 verified.
- Parent and both child GUI blobs fetched from Research and statically decoded.
- Native constructors, loader calls, child pointer storage, parser version gate, and null branches disassembled.
- No Client binary, GUI resource, Server source, database row, or opcode map was changed.
- No Release build or live Client debugger session was performed.
- Strong current conclusion: the static Client/resource contract is consistent; the actual runtime child load/attachment outcome remains the decisive unknown.
