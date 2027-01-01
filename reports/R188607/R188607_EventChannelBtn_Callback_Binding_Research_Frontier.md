# R188607 EventChannelBtn — Callback Binding Research Frontier

- Date: 2026-12-24
- Target Client: R188607
- Client artifact: Library file `trgame_unpacked(1).exe` (materialized as `trgame_unpacked(1)_2.exe`)
- Size: 50,590,720 bytes
- SHA-256: `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`
- Research repository: `Vaelith7K/TalesRunner-R188607-Server-Research`
- Research revision: `9be91d63932e102f3f6e887f44d81dd665279d94`
- `gui/lobby/lobby.gui` blob: `e953f3c82345410055149b2c73b13e2387805e8d`
- Server branch base HEAD: `79208442f2856e27358eade07ec1ebcf9b148942`
- Scope: G01-001 visible EventChannelBtn → native callback/command registration.

## 1. Existing edges — do not rediscover

The Native NameDispatch Trace already proves:
1. Lobby initialization resolves `SubLobbyFrame/EventChannelBtn` at `0x14123CCB4` and stores its control pointer at `CTRLobbyUI+0xEC8`.
2. `CTRLobbyUI::onButtonClick` at `0x141242760` has an exact-name branch for `EventChannelBtn`.
3. That branch activates `gui\\lobby\\LobbyChannelDlgEvent.gui` through child-manager mode 2.
4. The child loader `0x1410620D0` processes custom descriptors and dispatches TypeIDs to the factory. TypeID47 can construct `CTRWinterChannel2025Dlg`.

These are handler/loader/factory proofs. They do not prove the visible ImageButton is registered to the root callback or that a selector row invokes TypeID47.

## 2. Python-facing command APIs — corrected registration map and implementation

The executable SHA was rechecked against the established R188607 artifact. PE imports, RTTI, exact string xrefs and full function bodies establish the following corrected map. This supersedes the initial checkpoint table that incorrectly treated the error-path string reference as a second registration.

| API | Native implementation | Python scope registration | Callable adapter | Script initializer |
|---|---:|---:|---:|---|
| `allocCommandID` | `0x1418A9CF0` | `0x1418ABDEC` | `0x1418AE1F0` | `initGameScript` |
| `setCommandID` | `0x1418B66F0` | `0x1418B85D3` | `0x1418B94F0` | `initGUIScript` |

Both registrations call the indirect import slot `0x141C67950`. PE import resolution identifies this slot as Boost.Python `scope_setattr_doc` (`boost::python::detail::scope_setattr_doc`), so this is Python-scope API registration, not the generic GUI listener registry.

**Important correction:** `0x1418B6731` is inside the `setCommandID` implementation's failure path. It references the error string at VA `0x141F8BBD0` (`setCommandID(%d, ) : cannot find gui control.`); it is not a separate registration callsite. The actual API name string `setCommandID` is at VA `0x141F8BFF0`, used by the sole observed GUI-scope registration at `0x1418B85D3`. The apparent wrapper `0x141BD2FE8` is a thunk to the VCRUNTIME `memcmp` import and is used for string comparisons; it is not the API callable adapter. The callable adapter is `0x1418B94F0`.

### 2.1 allocCommandID implementation

Function `0x1418A9CF0` receives a string name and obtains the command-name manager through `0x14022EB10`. It searches the name tree rooted at manager offset `+0x78`. If the name exists, it returns the stored ID from the matching node's `+0x40` field. If absent, it increments the counter at manager `+0x88`, inserts the new ID/name pair through `0x14191F940`, and returns the new integer. Thus the observed implementation provides stable lookup/reuse by command name, allocating a new integer when no matching name exists.

### 2.2 setCommandID implementation and actual GUI-control effect

Function `0x1418B66F0` receives an integer control ID in ECX and a command-name string in RDX.

- It calls `0x141702710`, a thread-local getter that returns the initialized `CGUIManager` singleton at `0x142B642A0`. The vtable/CompleteObjectLocator resolves to RTTI `.?AVCGUIManager@@`; its constructor/initializer is `0x141702060`.
- It uses the supplied integer to validate the GUI manager's control-ID table at `+0x50` (8-byte entries) and retrieve the control pointer from the parallel object array at `+0x78`.
- It checks bit `0x100` in the control object's flags at `+0x18`. Missing/invalid control returns through the error path at `0x1418B672F`, using the message `setCommandID(%d, ) : cannot find gui control.`
- For a valid control, it obtains the command-name manager via `0x14022EB10`, searches its name tree, and on a match reads the integer from the matched node's `+0x40` field and writes that value to the GUI control object at `+0x54`. The not-found path uses the observed global fallback value at `0x1428E4B7C`; its semantic label is not assigned here.

This establishes that `setCommandID(controlId, commandName)` is intended to assign a resolved command ID to a registered GUI control object. It does **not** prove that Lobby's `EventChannelBtn` calls this API, which control ID the GUI record supplies, or which command name it would use.

### 2.3 Command dispatch from GUI controls

The Client contains exact diagnostics:
- `CCommandManager::fireOnCommand: %s` at VA `0x142539D18`;
- `CCommandManager::fireOnCommand: command target not found! cmd=%d` at VA `0x142539C80`;
- `CCommandManager::fireOnCommand: command target not found!! cmd=%d` at VA `0x142539CD0`.

The corresponding dispatch routine is `0x1419D20B0`. It reads the first DWORD of the supplied command descriptor as a command ID, resolves that key in a tree at manager offset `+0x58`, iterates target IDs in the matching node's vector at `+0x28`, resolves each target through the registry returned by `0x14022EB10`, validates the indexed target slot, and invokes the resolved target object's virtual slot `+0x08` with the command descriptor. Missing command/targets use the diagnostics above.

A GUI-side route reaches this dispatcher from `0x1416D97DD`, inside `0x1416D9780`. RTTI/CompleteObjectLocator for the vtable at `0x141F61800` identifies `CGUIFrameButton`; its vtable slot `+0x78` points to `0x1416D9780`. The method checks the button/control state and either forwards to an associated object at `+0x80` (virtual slot `+0x78`) or falls back to `CCommandManager::fireOnCommand` with the command event ID. The generic GUI control factory path at `0x140132B40` calls constructor `0x1416D44B0` and installs this `CGUIFrameButton` vtable for the corresponding constructed control object.

**What this closes:** Python APIs exist to allocate named command IDs and assign them to registered GUI controls; GUI button command dispatch can forward those IDs into CCommandManager target routing.

**What remains open:** the exact `lobby.gui` ImageButton record → runtime `CGUIFrameButton` control ID/instance → `setCommandID` invocation → target registration → `CTRLobbyUI::onButtonClick` path is not yet proven. Do not join these paths merely because their signatures or command IDs look compatible. In particular, `CCommandTarget` and `CTRCommandTarget` have separate RTTI names in this executable; the actual target object and adapter must be identified before asserting that `fireOnCommand` invokes the Lobby callback.


## 3. Resource boundary checked

Research main has 5,560 entries and no `gui/lobby/LobbyChannelDlgEvent.gui`. The exact `EventChannelBtn` string begins at byte offset `0x962` in an `ImageButton` record in `lobby.gui`. The nearby numeric bytes have not been assigned semantic fields. The decoded record contains no readable command/script/callback property token. The independent catalogue row `2025Atelier,45,47` is metadata, not proof of a TypeID47 child descriptor.

## 4. Candidates closed — do not repeat without a new xref

| Candidate | Conclusion |
|---|---|
| `0x141025E20` listener insertion from Lobby initialization | Inserts lazy `CTRNewAlchemistController` at `CTRLobbyUI+0xC90`, not primary Lobby root. |
| `CTRLobbyUI+0xDD0` / `0x141240210` | PC Room `PcRoomOffBtn/PcRoomOnBtn` handler, not EventChannelBtn. |
| `0x140132050` owner assignment | Caller/owner is `CTRTradingItemRateDlg`, not Lobby. |
| `0x140031440` generic listener broadcaster | Its direct callsites in this executable were classified as capture/render or geometry/layout notifications (`0x1400308AD/E9`, `0x14100DD1A–DD89`, `0x1412DBEC0`); no direct EventChannel click caller or Lobby listener-vector membership was identified. |
| `0x140031B80` → `0x1409FC570` | Thread-local state/resource UI processing, not the missing listener insertion. |
| `0x1412DBEC0` / `CTRObjectView` | Layout/rect notification, not click dispatch. |
| `CGUIButton` constructor around `0x1416D44B0` | Initializes `button+0x208` to null; any owner assignment must occur later. |

The exclusions distinguish the root callback from PC Room, New Alchemist, Trading Item Rate and generic layout/listener machinery. Do not reopen them without a new direct xref or instance evidence.

## 5. Current proof boundary

| Edge | Status |
|---|---|
| Root GUI lookup → `CTRLobbyUI+0xEC8` | Static proof |
| Name branch → `CTRLobbyUI::onButtonClick` | Static proof |
| Native branch → mode-2 child dialog activation | Static proof |
| Child descriptor loader → TypeID factory | Static proof |
| TypeID47 factory → Atelier dialog class | Static proof |
| Actual child GUI TypeID47 descriptor | Unverified; child GUI absent from Research |
| Script APIs `allocCommandID` / `setCommandID` are registered | Static proof |
| EventChannelBtn actually calls either Script API | Not established |
| Primary Lobby root is in the click/command registry used by this control | Not established |
| Visible ImageButton → root callback | Not established |
| Selector row click → TypeID47 invocation | Not established |

## 6. Next action — resume at these exact addresses

1. Identify the exact numeric control ID encoded in the `EventChannelBtn` ImageButton record only after establishing the GUI descriptor layout; trace the GUI loader path that constructs the `CGUIFrameButton` instance and inserts it into `CGUIManager` at `0x141702710`.
2. Find actual script/resource calls to `setCommandID(controlId, commandName)` for Lobby controls. The Research tree search has not identified a tracked Python script callsite; determine whether the relevant GUI Python scripts/resources are present in a different package or omitted from the Research snapshot.
3. Trace the target-ID registration path used by `CCommandManager::fireOnCommand` (target object list, node+0x28 vector and virtual slot+0x08). Resolve whether it creates/invokes a `CCommandTarget` instance, a `CTRCommandTarget` adapter, or another object. Do not assume `CTRLobbyUI::onButtonClick` is that target.
4. Inspect the callsites/virtual callers of `CGUIFrameButton` slot `+0x78` (`0x1416D9780`) and determine which event it represents. Then follow the button's `+0x54` command ID from the actual EventChannelBtn instance into the dispatcher.
5. Only join the command route to the known EventChannelBtn name-match branch at `CTRLobbyUI::onButtonClick` (`0x141242760`) after a concrete target/adapter identity is proven. Otherwise keep visible click → root callback unresolved.

Do not re-open §4 candidates unless a new direct xref or instance-registration fact changes the evidence.

## 7. Change and test boundary

No production Server source, opcode map, request parser, ACK serializer, SQL, DB content or runtime configuration changed. No Client code was executed. No source tests, Actions, Server build, DB integration test or live Client click test were performed in this pass. This report preserves the current frontier so continuation starts from §6 rather than repeating earlier candidate scans.


## 8. CCommandTarget registration is not the EventChannel click-listener edge

A complete reread of the CCommandTarget constructor/helper resolves what was previously only described as a target-table insertion:

- `CTRLobbyUI`'s primary inheritance chain is `CTRCommonUIBase → IntTRUserInterface → CTRCommandTarget → CCommandTarget`, all at primary offset 0. The separate `IUserInterfaceListener` subobject begins at `CTRLobbyUI+0x10`; `CGUIButtonEventNotify` is another separate subobject at `+0xDD0`.
- `IntTRUserInterface` constructor `0x1413E09B0` calls `CCommandTarget` constructor `0x1419D1C50`. The CCommandTarget constructor assigns a target ID in `this+0x08` and calls helper `0x1419D2370` with manager from `0x14022EB10`, the address of that ID, and `this` as the target pointer.
- Helper `0x1419D2370` manages a pointer vector whose begin/end/capacity are at manager `+0x40/+0x48/+0x50`. It uses `targetId & 0x7fff` as the slot index, grows the vector when required, then stores the target object pointer at `vectorBegin + slot*8`. This is the CCommandTarget lookup table used by `CCommandManager::fireOnCommand`.
- Destructor `0x1419D1D00` clears the corresponding target pointer slot and releases the associated ID/reference state. The constructor/destructor pair therefore confirms automatic registration and removal in the command-target table.

This means the primary `CTRLobbyUI` object is automatically present in the **CCommandTarget** registry because of its base constructor. It does **not** prove the button click listener edge. `CCommandManager::fireOnCommand` resolves a target ID and invokes target virtual slot `+0x08`; it does not call the root's `onButtonClick` slot `+0x28`.

The distinction is verified at the root vtable:

- Primary `CTRLobbyUI` vtable `0x141EFB498`, slot `+0x08` → `0x141028F40`. This is the common Exit command path; it checks command ID `0x385` (`EXIT`) and performs Lobby exit behavior.
- The same primary vtable slot `+0x28` → `0x141242760`, the RTTI-identified `CTRLobbyUI::onButtonClick` method with the exact `EventChannelBtn` name branch.
- Default `IntTRUserInterface::onButtonClick` at `0x14002F620` reads the first DWORD from the click descriptor passed in R8 and forwards that value to the target object's virtual slot `+0x08`. Root `CTRLobbyUI` overrides slot `+0x28`; therefore a listener/click broadcaster must invoke slot `+0x28` on the primary Lobby pointer to reach the EventChannelBtn branch. The CCommandManager command-target table is a different mechanism.

The root constructor chain inspected is `CTRLobbyUI` `0x14123B720` → `CTRCommonUIBase` `0x141025540` → `IntTRUserInterface` `0x1413E09B0` → `CCommandTarget` `0x1419D1C50`. In the inspected `IntTRUserInterface` constructor body, after the CCommandTarget base constructor it installs its two interface vtables and initializes local fields/vectors; no explicit insertion of the primary root pointer into the `0x140031440` broadcaster vector was observed. `CTRCommonUIBase` subsequently calls `0x140FC0F20` on its nested subobject at `this+0x100`; that helper initializes another CCommandTarget-derived object/fields, but it is not yet proven to register the primary root as a click listener.

## 9. Direct callsite classification for generic slot-+0x28 broadcaster

The direct callsite inventory for `0x140031440` was rechecked. The function itself iterates the listener-like vector at `[this+0x170, this+0x178)` and calls each element's virtual slot `+0x28`, forwarding the two arguments unchanged. However, the discovered direct callsite families are not the EventChannelBtn root click:

- `0x1400308AD` and `0x1400308E9` occur inside `0x1400305D0`, called at `0x1400303D5` from `0x140030140`. The caller function's vtable/COL at `0x141CB5840` points to COL `0x14259DAA0`; the COL TypeDescriptor at `0x1429209A0` names `Capture::RenderJobCharacterExt`. This call chain updates capture/render-job geometry and fans out notifications through nested subobjects. It is not Lobby UI input.
- `0x14100DD1A`, `0x14100DD3F`, `0x14100DD64`, and `0x14100DD89` occur in the same geometry-update routine. It computes transformed rectangle/viewport values, then notifies child objects at parent offsets `+0x60`, `+0x68`, `+0x70`, and `+0x78`, each through a child subobject at `+0x460`. These calls are layout/rect notifications, not a click-correlated EventChannelBtn dispatch.
- `0x1412DBEC0` is the already identified `CTRObjectView` layout/rect notification path.

Thus `0x140031440` is a real generic slot-`+0x28` fan-out mechanism, but its located direct uses are capture/layout notifications. No direct caller currently proves that the relevant vector contains the primary `CTRLobbyUI*` for the `EventChannelBtn` click. Do not use it as proof of the root button callback merely because its virtual slot and argument shape are compatible.

## 10. Updated proof boundary and next action

| Edge | Status |
|---|---|
| `CTRLobbyUI` automatically registers as a `CCommandTarget` at primary offset 0 | Static proof; manager+0x40 slot table keyed by ID low 15 bits |
| `fireOnCommand` → target slot `+0x08` | Static proof; not the EventChannelBtn click callback |
| Root primary slot `+0x08` | Static proof; handles `EXIT` ID `0x385` |
| Root primary slot `+0x28` | Static proof; `CTRLobbyUI::onButtonClick` / EventChannelBtn name branch |
| `IntTRUserInterface` default slot `+0x28` | Static proof; forwards descriptor DWORD to target slot `+0x08` |
| `0x140031440` → listener slot `+0x28` | Static generic mechanism; found direct callsites are capture/layout only |
| Primary `CTRLobbyUI*` present in the exact listener vector used for EventChannelBtn click | Not established |
| `IUserInterfaceListener+0x10` registration/bridge to primary `onButtonClick` | Not established |
| Visible `EventChannelBtn` ImageButton → primary `CTRLobbyUI::onButtonClick` | Not established |

**Resume from new frontier (do not repeat the closed candidates in §4):**

1. Treat `0x140FC0F20` as closed: it constructs `CTRBottomBarDlg` at `CTRLobbyUI+0x100` and registers that nested BottomBar as its own CCommandTarget. Do not reopen it as a listener manager.
2. Trace the actual registration API/writer for the primary `CTRLobbyUI*` or a forwarding adapter into the vector used by `0x140031440` (only if a new root-associated callsite appears), or the exact setter that writes the root/adapter pointer into the button owner field `CGUIButton+0x208` after the constructor initializes it to null.
3. Re-check the event-listener secondary base only as a pointer-adjustment question: `IUserInterfaceListener` is at `CTRLobbyUI+0x10`, and its secondary vtable slot `+0x28` is a no-op; a valid EventChannel path must preserve primary object offset 0 or explicitly forward to it.
4. Use the root initializer/control setup around `0x14123C0A0–0x14123E3C4`, exact control lookup `0x1416D72A0`, retained pointer `CTRLobbyUI+0xEC8`, and setter/factory xrefs as the next address-level boundary. Join to `CTRLobbyUI::onButtonClick` at `0x141242760` only after a concrete runtime instance/adapter edge is found.

No production Server code, opcode, request/ACK parser, SQL, DB data, or runtime configuration changed. No source tests, Actions, Release build, DB integration, or live Client test was performed in this batch.


## 11. RTTI correction: nested +0x100 is CTRBottomBarDlg, not the Lobby listener manager

The `CTRCommonUIBase` constructor's call to `0x140FC0F20` was followed through its actual vtable writes and RTTI Complete Object Locators. The helper is a constructor for a nested `CTRBottomBarDlg` object:

- `CTRCommonUIBase` constructor `0x141025540` calls `0x140FC0F20` with RCX=`this+0x100`.
- `0x140FC0F20` first calls `CCommandTarget` constructor `0x1419D1C50`, then installs primary vtable `0x141EC2F38` and secondary vtable `0x141EC2F28` at nested-object offset `+0x10`.
- COL for primary vtable `0x141EC2F38` is `0x142660910`, with TypeDescriptor `0x14295ED68` → RTTI `.?AVCTRBottomBarDlg@@`. The secondary COL at `0x1426608C0` has offset 16 and the same type.
- Its hierarchy descriptor at `0x142660790` lists `CTRBottomBarDlg` → `CTRCommandTarget` → `CCommandTarget`, plus `CTRDialogHandler@COMBINATION_SHOP` at nested offset +0x10. The nested BottomBar is therefore another command-target-derived UI object, not a listener manager for the primary Lobby root.

The primary `CTRLobbyUI` hierarchy was re-parsed from its COL/CHD (`CTRLobbyUI` COL `0x142672540`, CHD `0x1426722A8`):

| Base | Primary-object offset |
|---|---:|
| `CTRLobbyUI` / `CTRCommonUIBase` / `IntTRUserInterface` / `CTRCommandTarget` / `CCommandTarget` | 0 |
| `IUserInterfaceListener` | `+0x10` |
| `IntTRMessengerListener` | `+0xE8` (232) |
| `CProcessBottomInterface` | `+0xF0` (240) |
| `IntTRRhaonUserReportListener` | `+0xF8` (248) |
| `IntTask` | `+0xD78` (3448) |
| `CTRLevelUpInterface` | `+0xD80` (3456) |
| `CGUIButtonEventNotify` | `+0xDD0` (3536) |
| `CTRDialogHandler@COMBINATION_SHOP` | `+0xDD8` (3544) |

The `CTRCommonUIBase` secondary vtable at `0x141EC9180` has COL offset `+0x10`; its slot `+0x28` points to `0x140029BC0`, a single `ret 0` no-op stub. The corresponding `IntTRUserInterface` secondary vtable at `0x141D04018` has the same slot `+0x28` no-op. The primary `CTRLobbyUI` vtable remains distinct: slot `+0x28` is `0x141242760` (`onButtonClick`). Therefore do not use the `IUserInterfaceListener+0x10` secondary subobject as if it were the primary button callback; a registration route must either store the primary `CTRLobbyUI*` or an adapter that explicitly forwards to it.

**Updated implementation boundary:** `0x140FC0F20` is now closed as a BottomBar constructor path, not the root click registration. Continue from the primary root pointer/adapter insertion and the actual control-owner store. Do not reopen the nested BottomBar, secondary no-op vtable, or the already excluded PC Room/New Alchemist/Capture/layout candidates without a new direct xref.


## 12. Root control lookup `0x1416D72A0` is a tree/path resolver, not a callback binder

A full disassembly of `0x1416D72A0–0x1416D724C` and its child search helpers was inspected, using the exact Lobby callsite for `SubLobbyFrame/EventChannelBtn` as the anchor.

- At root-init callsite `0x14123CCB1–0x14123CCD4`, Lobby builds the path string from literal VA `0x141EFA3C0` (`SubLobbyFrame/EventChannelBtn`), calls `0x1416D72A0` with the GUI tree root in RCX and the temporary path string in RDX, and stores the returned pointer at `CTRLobbyUI+0xEC8`.
- `0x1416D72A0` parses the path into components and walks the existing GUI child tree. Its child lookup helpers include `0x1416D6C70` (match child name string against the child record's string field), `0x1416D6D40` (match an additional integer/control attribute plus name), and `0x1416D6E10` (match another integer-keyed control entry). The resolver returns the found control pointer or null.
- These helpers inspect flags and child arrays at the current GUI node (including its `+0x88/+0x98` child-vector bookkeeping and child string/ID fields). They do not write `CGUIButton+0x208`, do not write command ID `+0x54`, and do not call a listener/command registration API. The only object stores in the `0x14123CCB1` path are the returned pointer to `CTRLobbyUI+0xEC8` and temporary string cleanup.

Therefore the native root lookup proves that Lobby can find and retain the named control; it does not bind its click to `CTRLobbyUI::onButtonClick`.

## 13. Generic CGUIFrameButton factory/parent attach does not assign the callback owner

The generic control-creation path was checked separately so the absence of a root-init setter is not mistaken for a universal constructor behavior:

- Factory `0x140132B40` resolves the numeric control ID through `CGUIManager` (`0x141702710`, tables `+0x50/+0x78`) and validates control flag `0x100`.
- It allocates the 0x290-byte frame-button object, calls base `CGUIButton` constructor `0x1416D44B0` with that control ID, installs `CGUIFrameButton` primary vtable `0x141F61800`, and initializes its auxiliary members `+0x270/+0x278/+0x280/+0x288`.
- It then calls `0x141703A10(parent, button, resolvedControl)`. That method inserts the button pointer into the parent's child vector at `parent+0x78`, stores the parent pointer in `button+0x80`, links the child into the parent's attached-child list and calls the button's virtual slot `+0x40`.
- The `CGUIFrameButton` slot `+0x40` implementation is `0x1416F32F0`. It reads the control ID from `button+0x50`, resolves the GUI object through `CGUIManager`/`0x140194E40`, stores auxiliary control/property objects at `button+0x278`, `+0x280`, and `+0x288`, then invokes a method through the resolved object vtable `+0x180` to apply a property. It does not write `button+0x208`.
- Base constructor `0x1416D44B0` initializes `button+0x208` to null (instruction `0x1416D458A`). Neither the generic factory nor the parent-attach helper/slot+0x40 initializer assigns a callback owner to this field.

This establishes a useful negative boundary: generic control creation/attachment supplies the parent pointer (`+0x80`) and auxiliary resource bindings, but it does not automatically populate the special owner field `+0x208`. A later parent-specific store or a separate event-routing mechanism is required.

## 14. Exact root-init owner stores are PC Room only in the inspected section

The root initializer range `0x14123C0A0–0x14123E3C4` was re-read around every explicit `+0x208` store:

| Store | Control name | Owner written | Meaning established by string/RTTI context |
|---|---|---|---|
| `0x14123DCE5` | `PcRoomOnBtn` (literal VA `0x141CE41B0`) | `CTRLobbyUI+0xDD0` | `CGUIButtonEventNotify` PC Room handler |
| `0x14123DD5C` | `PcRoomOffBtn` (literal VA `0x141CE41A0`) | `CTRLobbyUI+0xDD0` | Same PC Room handler |

By contrast, the EventChannelBtn lookup at `0x14123CCB1–0x14123CCD4` only stores the returned control pointer at `CTRLobbyUI+0xEC8`; it does not write `control+0x208` in that sequence. This does not prove there is no later setter elsewhere, but it prevents the two PC Room assignments from being reused as proof for EventChannelBtn.

## 15. New proof boundary and next concrete path

| Edge | Status |
|---|---|
| `0x1416D72A0` path lookup → returned EventChannelBtn pointer | Static proof; tree lookup only |
| Returned pointer stored at `CTRLobbyUI+0xEC8` | Static proof |
| Path lookup attaches callback/owner | Not observed; helper is a lookup-only resolver |
| Generic `CGUIButton` constructor → `button+0x208=null` | Static proof |
| Generic `CGUIFrameButton` factory + parent attachment | Static proof; writes parent at +0x80 and property refs at +0x278/+0x280/+0x288 |
| Generic factory or slot+0x40 init → owner at +0x208 | Not observed |
| Root init `+0x208` stores | Only PcRoomOnBtn/PcRoomOffBtn → `CTRLobbyUI+0xDD0` in inspected range |
| EventChannelBtn visible click → primary `CTRLobbyUI::onButtonClick` | Still unproven |

**Resume from this exact frontier:**

1. Trace the click/input event path for a `CGUIFrameButton` using its parent pointer at `+0x80`, especially whether the event bubbles through the `SubLobbyFrame` parent chain to the primary Lobby object; do not confuse slot `+0x78` command dispatch with `CTRLobbyUI::onButtonClick` at slot `+0x28`.
2. Identify the runtime type/vtable of `SubLobbyFrame` from the GUI parser/control registry and follow the event callback of that parent. The parent child-vector attachment routine is `0x141703A10`; the control factory is `0x140132B40`; the frame-button auxiliary setup is `0x1416F32F0`.
3. Compare a known button that reaches an `IntTRUserInterface::onButtonClick` override and trace the same input/event entry path back to the root parent. A new direct callsite or runtime event edge is required before joining it to `CTRLobbyUI`.
4. If no bubbling route is present, search for a parent-specific primary-root/adapter store after GUI tree creation. Do not reopen PC Room, New Alchemist, BottomBar, Trading Item Rate, Capture/render or layout candidates without a new direct xref.

No production Server source, opcodes, packet handlers, ACK serializers, SQL, DB data or runtime config changed. No Client execution, source tests, Actions, Release build, DB test or live click test was performed in this batch.


## 16. Parent +0x68/+0x78 bubbling is keyboard input, not the EventChannel click callback

The earlier §15 next action suggested tracing `CGUIFrameButton` parent bubbling through slot `+0x78` as a possible route to `CTRLobbyUI::onButtonClick`. A direct comparison of the actual root and button vtables now closes that hypothesis: these slots are keyboard-event methods, not the click callback.

- Primary `CTRLobbyUI` vtable `0x141EFB498`, slot `+0x28` remains `0x141242760` (`CTRLobbyUI::onButtonClick`, exact `EventChannelBtn` string branch).
- The same root vtable slot `+0x68` points to thunk `0x1401F4690`, which jumps to `0x1413E0C30`. That method compares the event/key argument in RDX with `0x1B` (Escape) before executing the Lobby keyboard handling path. This is a keyboard path, not the named button callback.
- Root slot `+0x78` points to `0x141028F70`. It accepts only RDX=`0x7A`; its diagnostic call uses the exact context string `CTRCommonUIBase::onKeyUp` at VA `0x141EC8760` and source line `0x6F` (111). This is the root key-up route.
- `CGUIButton` methods `0x1416D9700` (slot `+0x68`) and `0x1416D9780` (slot `+0x78`) check control flag `0x20`, load parent/control pointer `button+0x80`, and forward the same arguments to the corresponding parent vtable slot `+0x68` / `+0x78`. Therefore this bubbling path can carry keyboard input to the root's key handlers; it does not dispatch to root slot `+0x28`.
- `CGUIFrameButton` slot `+0x28` (`0x1416F3290`) delegates to an optional helper at `button+0x270`, virtual slot `+0x28`; if absent it clears the output string/descriptor. Slot `+0x30` (`0x1416F32C0`) delegates to the same helper's slot `+0x30`. The base `CGUIButton` slot `+0x28` (`0x1414A81A0`) also clears the returned string. These are auxiliary getter/forwarding methods, not the EventChannel click dispatch.

**Correction:** do not continue tracing parent slot `+0x78` as a path to `EventChannelBtn`. A concrete click route must independently reach primary root slot `+0x28` or a proven adapter to it.

## 17. Additional owner/command candidates classified by RTTI

Two more candidates were inspected to avoid re-opening them as Lobby callback paths:

1. The owner-store pattern in `0x14036E600` creates a GUI root/control collection, resolves a nested control and stores `this+0x10` at `resolvedControl+0x208` (store at `0x14036E993–0x14036E997`). Its direct caller `0x140375A87` belongs to `CTRSelectShopMainPopupDialog` (caller vtable `0x141CFAC28`, RTTI `.?AVCTRSelectShopMainPopupDialog@@`). This proves a parent-specific owner-binding pattern exists elsewhere, but it is not the Lobby instance or EventChannelBtn.
2. The command/event object builder `0x1400EAD90` installs primary vtable `0x141CD1240`, whose RTTI is `CTRCapsuleMachineV2ItemInfoDlg`; its nested vtables at `0x141CD10F0` and `0x141CD12E8` resolve to `CYesNoDialogEx<CSendToItemStorageProcess>` and `CTRCapsuleMachineV2GiftDialog`. The call at `0x1400EAD13` to generic event dispatcher `0x1400EA070` is inside this item-info dialog construction path. It is not evidence that the Lobby ImageButton uses this dispatcher.

## 18. Current click-path proof boundary and next addresses

| Edge | Status |
|---|---|
| `CGUIButton+0x80` parent bubbling via slot `+0x68/+0x78` | Confirmed keyboard-event propagation; not the EventChannel click callback |
| `CTRLobbyUI` slot `+0x68` / `+0x78` | Escape/key-up handlers; not `onButtonClick` |
| `CTRLobbyUI` primary slot `+0x28` → `onButtonClick` | Static method/name-branch proof; visible button invocation still unproven |
| `CGUIFrameButton+0x28/+0x30` | Optional helper getter/forwarding methods; not owner dispatch |
| `0x14036E600` owner store | `CTRSelectShopMainPopupDialog` only |
| `0x1400EAD90` / `0x1400EA070` | CapsuleMachineV2 item-info construction/event path; no Lobby binding |
| EventChannelBtn visible click → primary Lobby slot `+0x28` | Still unproven |

**Resume from this frontier (do not repeat the keyboard bubbling path):**

1. Inspect `CGUIFrameButton` slot `+0x98` (`0x1416D4EC0`) and slot `+0xE8` (`0x1416F3700`), then enumerate their actual input-manager callers. Identify which concrete method handles mouse/button activation rather than key-down/up.
2. Trace the generic GUI input dispatcher from the resolved `EventChannelBtn` control ID to either a callback owner at control `+0x208` or the primary `CTRLobbyUI` listener method at slot `+0x28`. Require an instance/type link; do not infer from matching virtual offsets.
3. Search for additional post-constructor stores to `CGUIButton+0x208` and classify each containing function by RTTI/caller. The `0x14036E600` → `CTRSelectShopMainPopupDialog` store is a comparison only.
4. Keep `setCommandID` / `CCommandManager::fireOnCommand` (target slot `+0x08`) separate from the primary `CTRLobbyUI::onButtonClick` route (slot `+0x28`) unless a concrete adapter is found.

**Verification boundary:** exact Client SHA-256 `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`; Research main revision `9be91d63932e102f3f6e887f44d81dd665279d94`. Static disassembly/RTTI/string evidence only. No Server production handler, opcode, ACK, SQL, DB, runtime configuration or Client behavior changed. No Node test, Actions run, Release build or live click test was executed.

## 19. Mouse input reaches CGUIButton event code 3 on left-button-up

With the keyboard-bubbling hypothesis closed in §16, the actual Windows mouse-message path was traced through the GUI manager rather than through the key-event vtable slots.

- `CGUIManager` message handler `0x141702C30` decodes Windows mouse messages and calls mouse dispatcher `0x141703280` with an internal event code. The exact mapping in the inspected branch is `WM_LBUTTONDOWN (0x201) → 2`, `WM_LBUTTONUP (0x202) → 3`, `WM_LBUTTONDBLCLK (0x203) → 4`, `WM_RBUTTONDOWN (0x204) → 5`, `WM_RBUTTONUP (0x205) → 6`, and `WM_RBUTTONDBLCLK (0x206) → 7`. The earlier temporary mapping of left-button-up to 4 was incorrect; event 4 is left-button double-click.
- Mouse dispatcher `0x141703280` resolves the hit-tested control and invokes its vtable slot `+0x48`; for `CGUIButton`, slot `+0x48` is event routine `0x1416D4740`.
- In `0x1416D4740`, internal event 3 (left-button-up) enters the branch at `0x1416D4B14`. It clears the pressed-state word at button `+0x1FD`, validates the pressed control ID in `CGUIManager+0x2FC`, rechecks hit-test through manager `+0x90` vtable slot `+0xD8`, and then executes the activation path.
- The event-3 activation order is material: optional manager notification using button `+0x250` (guarded by button flag `+0x201`) → invoke the button's callback vector through `0x1416DA030` → invoke the associated control object's vtable slot `+0x78` with `(commandID=button+0x54, controlID=button+0x50)` → if button `+0x208` is non-null, invoke that owner's vtable slot 0 with event code 3 and the button pointer.
- Mouse-down event 2 uses a different branch and may notify the optional owner `+0x208` with event code 2; do not confuse down/pressed state with the completed left-button-up activation.

This establishes the generic Client click path through the button event object. It does not yet identify which of its downstream routes the specific EventChannelBtn instance uses.

## 20. Three separate downstream routes after a button click

The event-3 branch must not be collapsed into a single notion of 'button callback'. It has three distinct mechanisms with different data and target contracts.

### 20.1 Per-button callback vector

- `CGUIButton` holds a callback vector at `+0x1E0` (begin/end/capacity at `+0x1E0/+0x1E8/+0x1F0`); each element occupies `0x40` bytes.
- `0x1416D9F80(control, binder)` appends a binder/callback record to that control's vector. `0x1416DA030(control)` iterates the records and invokes the stored callback object's vtable slot `+0x10`; an empty vector returns false.
- The native name-binding helper `0x1412480A0(provider, controlName, binder)` resolves a named control with `0x1416D6C70`; if found, it calls `0x1416D9F80` on the resolved control. This is a concrete name → resolved GUI control → per-control callback registration mechanism.
- `CTRLobbyUI` uses this mechanism for nested Lobby UI controls: method `0x141246E50` binds `GoBuff`, `GoEveryDay`, `GoItemLottery`, and `Close` under `this+0x2E28`; method `0x141247170` binds `Yes`, `SkipBtn`, and `TutorialBtn_01` under `this+0x2E78`. These are confirmed named callback registrations, but none names `EventChannelBtn`, and the provider objects are nested child managers rather than the root's `EventChannelBtn` control.
- Separate GUI/controller callsites also use `0x1416D9F80` (for example the `CraftBoardBtn` lookup at `0x14122A42F`); that is evidence the callback-vector system is reused by other dialogs, not evidence for the root EventChannelBtn edge.

### 20.2 Associated CGUIControl command route

- The pointer at `CGUIButton+0x80` used by the event-3 branch is the associated `CGUIControl` resolved from the GUI manager, not the `CTRLobbyUI` root and not the attached visual parent node. The generic factory/attach path sets it from the resolved control object.
- The associated `CGUIControl` vtable is `0x141F60B78` (COL `0x14268E868`, RTTI `.?AVCGUIControl@@`). Its slot `+0x78` is `0x1416D9780`. That method checks flag `0x20` at control `+0x18`; when set and its own parent pointer at `+0x80` exists, it forwards the `(commandID,controlID)` pair to that parent's slot `+0x78`. Otherwise it checks the global fallback command value at `0x1428E4B7C` and dispatches a non-fallback command via `CCommandManager::fireOnCommand` at `0x1419D20B0`.
- `fireOnCommand` resolves a command name/ID and target IDs, then invokes target slot `+0x08`. It does not invoke `CTRLobbyUI::onButtonClick` at primary root slot `+0x28`. This command route remains distinct from the name-based Lobby click handler.

### 20.3 Optional special owner at CGUIButton+0x208

- The event-3 branch separately checks `button+0x208`; if non-null it invokes owner vtable slot 0 with `(button, eventCode=3)`. This is the direct special-owner callback mechanism.
- The generic `CGUIButton` constructor initializes `+0x208` to null, and the only explicit stores found in the inspected `CTRLobbyUI` root-initializer range are the PC Room assignments for `PcRoomOnBtn` / `PcRoomOffBtn` to `CTRLobbyUI+0xDD0` (§14). No EventChannelBtn owner store has been found.

## 21. EventChannelBtn proof boundary after mouse-path tracing

| Edge | Status |
|---|---|
| Windows `WM_LBUTTONUP` → internal event 3 | Static proof in `0x141702C30` |
| Mouse dispatcher → hit-tested `CGUIButton` slot `+0x48` | Static proof (`0x141703280` → `0x1416D4740`) |
| Event 3 → per-control callback vector | Static proof (`0x1416D4BD8` → `0x1416DA030`) |
| Named callback attach helper | Static proof (`0x1412480A0` → `0x1416D6C70` → `0x1416D9F80`) |
| Root nested callback registrations | Static proof for GoBuff/GoEveryDay/GoItemLottery/Close and Yes/SkipBtn/TutorialBtn_01 only |
| EventChannelBtn registered in that callback vector | Not found / not proven |
| Event 3 → associated `CGUIControl+0x78` | Static proof; command-ID/parent propagation route |
| `CGUIControl+0x78` → CCommandManager target slot `+0x08` | Static proof; distinct from root `onButtonClick` |
| Event 3 → optional owner `CGUIButton+0x208` | Static proof as generic mechanism; EventChannelBtn owner not found |
| EventChannelBtn visible click → primary `CTRLobbyUI::onButtonClick` slot `+0x28` | Still unproven |

**Resume from this exact frontier (do not repeat keyboard or layout scans):**

1. Identify the actual numeric `controlID` and runtime `CGUIButton/CGUIControl` objects for `SubLobbyFrame/EventChannelBtn`. Decode the ImageButton record layout from `lobby.gui` using known named controls and the GUI parser/factory; then follow that ID through `CGUIManager` tables `+0x50/+0x78`.
2. For that exact EventChannelBtn control, determine whether event-3 activation has a non-empty callback vector `+0x1E0`, nonzero command ID `+0x54`, or non-null special owner `+0x208`. Use a new callsite/resource binding or an instrumented live Client observation; do not infer these fields from unrelated controls.
3. Search the GUI script/package source omitted from the Research snapshot for `setCommandID` and any native/script callback registration for the EventChannelBtn numeric ID. The Research tree currently lacks `gui/lobby/LobbyChannelDlgEvent.gui`; do not assume it contains root button bindings.
4. If command-ID route is used, resolve its registered target and verify whether a concrete adapter calls primary Lobby slot `+0x28`; default CCommandTarget dispatch to slot `+0x08` is not that edge. If owner route is used, identify the exact owner object/RTTI and its handler. If callback-vector route is used, identify the callback function/closure and its target context.

**Verification boundary:** Client SHA-256 `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`; Research main revision `9be91d63932e102f3f6e887f44d81dd665279d94`; `gui/lobby/lobby.gui` blob `e953f3c82345410055149b2c73b13e2387805e8d`. This is static disassembly/RTTI/resource evidence only. No Server production handler, opcode, ACK, SQL, DB, runtime config, or Client state was changed. No Node test, Actions run, Release build, DB integration, or live Client click test was performed.

## 22. Runtime-generated EventChannelBtn ControlID and the separate setCommandID API (2026-12-24)

This pass closes the prior static-resource assumption that the visible EventChannelBtn must expose a fixed numeric ControlID. The R188607 packed Lobby resource uses a runtime-allocation sentinel for this control, so its actual numeric ID and final click bindings cannot be recovered from the resource bytes alone.

### 22.1 Resource ControlID is zero; ImageButton factory allocates the runtime ID

- Research gui/lobby/lobby.gui is blob e953f3c82345410055149b2c73b13e2387805e8d at Research main revision 9be91d63932e102f3f6e887f44d81dd665279d94. The first DWORD in the EventChannelBtn ImageButton descriptor is 0.
- Generic GUI parser code at Client VA 0x1413E206E reads the descriptor's first DWORD and passes it into resolver/factory path 0x1416DC600.
- The ImageButton construction path reaches 0x140132B40. Its zero-ID branch bypasses reuse-by-existing-ControlID and obtains a new identifier from the GUI manager's generation/free-slot allocator (generation counter at manager +0x58; free-slot helper 0x140132FA0). It then constructs the CGUIFrameButton and attaches/registers the control through 0x141703A10.
- Therefore the static descriptor proves that EventChannelBtn's ID is allocated at runtime. A numeric value such as the neighboring geometry DWORD 0x14440 is not its ControlID; it belongs to the ImageButton geometry record. Do not hardcode a guessed ID or search the manager table using a geometry field.
- Lobby root initializer resolves the named path SubLobbyFrame/EventChannelBtn through 0x1416D72A0 and stores the returned pointer at CTRLobbyUI+0xEC8. This remains a tree/path lookup, not a callback binder or command assignment.

### 22.2 setCommandID is a separate script API, not proof of the Lobby click callback

- Client registers setCommandID from initGUIScript at 0x1418B85D3; implementation is 0x1418B66F0. The function accepts a numeric control ID and command name, resolves the control through CGUIManager and writes the resolved command ID to CGUIControl+0x54 (store at 0x1418B688D). Its error/fallback path is distinct from the successful setter path.
- allocCommandID is a separate API: implementation 0x1418A9CF0, registered from initGameScript at 0x1418ABDEC. Do not merge the two registration paths.
- The resulting button event-3 command route goes from associated CGUIControl+0x78 into CCommandManager::fireOnCommand and then a CCommandTarget slot +0x08. That route is not the primary CTRLobbyUI::onButtonClick slot +0x28, which owns the exact-name EventChannelBtn branch.
- No setCommandID call or script/resource binding naming EventChannelBtn was found in the checked-in Research snapshot or the inspected Lobby root-initializer range. Because the setter is a Python/GUI Script binding and the Research snapshot does not contain every installed script/package, this is a bounded absence, not proof that no installed script can call it.

### 22.3 Updated proof boundary

| Property / edge | Current result |
|---|---|
| EventChannelBtn descriptor ControlID field | Static proof: first DWORD is 0 |
| ImageButton zero-ID handling | Static proof: runtime GUI-manager generation/free-slot allocator assigns an ID |
| Exact numeric runtime ControlID | Unknown without the running Client instance |
| Root name lookup | Static proof: path lookup result stored at CTRLobbyUI+0xEC8; no binding write in that sequence |
| setCommandID(controlId,name) API | Static proof: API registration, implementation, ControlID lookup and command-ID store at +0x54 |
| EventChannelBtn calls setCommandID / receives a command ID | Not found in checked Research sources; installed script/runtime state remains unverified |
| EventChannelBtn callback vector +0x1E0 | Still not established for the concrete runtime object |
| EventChannelBtn special owner +0x208 | Still not established; scanned Lobby root stores remain limited to PC Room controls |
| EventChannelBtn click → primary CTRLobbyUI::onButtonClick +0x28 | Still unproven |

**Next concrete step:** stop trying to derive a static numeric ControlID from lobby.gui. The next discriminating evidence must identify the actual runtime EventChannelBtn object and record its generated ControlID, callback-vector count/target, final command ID, associated-control parent chain, and owner pointer. This requires either an installed-client-equivalent GUI/script package that exposes the post-load binding or a runtime observation of the loaded GUI manager. Keep callback vector, command route and owner route separate; do not connect CCommandTarget slot +0x08 to Lobby root slot +0x28 by virtual-offset similarity.

**Verification boundary:** Client SHA-256 9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4; Research revision 9be91d63932e102f3f6e887f44d81dd665279d94; Lobby GUI blob above. Static binary/resource/API disassembly only. No production Server source, opcode, handler, ACK, SQL, database row or runtime configuration changed. No Node test, GitHub Actions run, Windows Release build, deployed DB test or live Client click test was performed.


## 23. Type47 local initializer versus asynchronous bootstrap responses; Trading Post TabInfo count sources (2026-12-24)

This pass follows Type47 activation from the post-gate branch through its local UI initializers and network request builders. It distinguishes Client-side display values from Server-owned state; do not create a new ACK from the TabInfo file.

### 23.1 Type47 activation order

Inside `0x14016CCC0`:
1. the PartyType comparator `0x140D3F510` reads `CNetClientManager+0x9788` and requires 148 or 149;
2. the Type47 root is loaded and the separate root-state predicate must pass;
3. local Trading Post count initializer `0x1401708B0` is called at `0x14016CDBD`;
4. the method submits raw2169 ItemCollection inner2 / Group23 / flag0 at `0x14016D06F`;
5. the method submits raw2170 TR Auction nested command4 at `0x14016D07C`;
6. local Mission counter initializer `0x140170690` is called at `0x14016D084`.

The local initializers are invoked in the activation method itself and are not called as continuations of the ItemCollection or Auction ACK parsers. The request submissions are asynchronous from the Client UI code; the inspected method does not wait for an ACK before it proceeds with its local initializer/control work. Consequently, the missing raw2170 ACK can leave Auction state unavailable, but there is no evidence that it blocks root-page activation or the two local count initializers. This does not prove every later panel action works.

### 23.2 Trading Post TabInfo count path

- Type47 constructor `0x14016BB50` loads `script/EventChannel/Winter2025/Atelier_TradingPostData.data` through `0x14022A580`; parsed object is stored at `this+0x268`.
- The resource has three TabInfo rows: (Type 101, ConsumeItem 132291, ConsumeCondition 100), (Type 102, ConsumeItem 0, ConsumeCondition 1700), (Type 103, ConsumeItem 132307, ConsumeCondition 100). See the dedicated [Trading Post configurable-parameter report](R188607_Atelier_TradingPost_Configurable_Parameters.md) for raw values, blob, field provenance and caveats.
- Initializer `0x1401708B0` traverses the parsed TabInfo vector at object `+0x1D0/+0x1D8` with a 0x38-byte record stride. Strongly supported native record mapping is `+0x30`=ConsumeCondition and `+0x2C`=ConsumeItem.
- Helper `0x140CBF310`: condition 100 obtains Client inventory quantity for item IDs 132291 or 132307; condition 1700 ignores the JSON ConsumeItem value 0 and reads Client NetClientManager `+0x96F0` using key 2. The semantic label/unit and authoritative Server source for that key-2 value are unresolved. The condition values are branch selectors, not proven fees/thresholds.
- The initializer formats `Count1`, `Count2`, `Count3` and attempts to set these on the loaded Type47 root. Null lookups are skipped. In checked Research GUI blobs, the root exposes `MissonCount`, `ItemCount1`, `ItemCount2`; the Sylinder GUI exposes `Point`; the Trading Post GUI exposes `ItemCount` and `Tab1`–`Tab3`. No Count1–Count3 names were found in those checked resources. Record as a code/resource mismatch, not as proof of a page-open failure.
- The later `0x140170690` Mission counter is a separate local path: it counts Client Mission rows with field `+0x30` equal to 2 or 5 and updates the exact `MissonCount` root control. Business labels for those two row states are not proven.

### 23.3 Server contract boundary

- Existing raw2169 Group23 → CollectionType187 handling serves the My Atelier group read using its established ItemCollection inner5 ACK; it does not return the TabInfo counts above.
- Raw2170 command4 remains R188607 capture-only because authoritative Auction phase/deadline/attendance data is missing. Its missing ACK can leave Auction state unavailable, but no evidence proves that the absent Auction ACK is the cause of the entire Event page being blank.
- Raw2184 command0 remains child Mission/Lottery bootstrap, separate from the parent Type47 root and Trading Post values.
- No production handler, opcode map, ACK, SQL, database object or runtime config is changed by this pass. Do not add a fabricated response for a value read locally from Client inventory or Client manager state.

**Resume:** continue the separate EventChannelBtn visible-click → primary `CTRLobbyUI::onButtonClick` registration proof and the installed-resource/runtime check for the Count1–Count3 control-name mismatch. Keep PartyType and root-state gate diagnostics separate from asynchronous feature ACK paths.

**Verification boundary:** static Client disassembly/resource evidence only. Server source was inspected but not changed. No Node test execution, Actions run, Release build, deployed DB test or live Client test was performed.


## 24. The +0xDD0 button-owner route is the PC Room handler, not the Event Channel click route

The previous sections distinguish three generic button-activation routes. This pass classifies the explicit CTRLobbyUI root-initializer owner stores found in the inspected Lobby setup range 0x14123C0A0–0x14123E3C4:

- At 0x14123DCE5, the root initializer stores CTRLobbyUI+0xDD0 into the resolved PcRoomOnBtn control's CGUIButton+0x208.
- At 0x14123DD5C, it stores the same CTRLobbyUI+0xDD0 subobject into the resolved PcRoomOffBtn control's CGUIButton+0x208.
- RTTI for the root hierarchy identifies the subobject at CTRLobbyUI+0xDD0 as CGUIButtonEventNotify. The generic button activation path calls the optional owner object's vtable slot 0 when CGUIButton+0x208 is non-null; this is separate from the per-button callback vector and associated CGUIControl+0x78 command route.
- The slot-0 implementation for this owner is 0x141240210. It reads the activated control name from the event/control object at +0x60 and contains explicit comparisons for PcRoomOnBtn and PcRoomOffBtn in its event-code 0/1 branches. The matched path performs PC Room guide/control state work; it does not call primary CTRLobbyUI::onButtonClick at slot +0x28.
- No EventChannelBtn name comparison or Event Channel dialog action appears in this owner handler. This is a positive classification of the +0xDD0 owner route as PC Room-specific, not evidence for EventChannelBtn.

This closes the tempting but incorrect shortcut of assigning the known CTRLobbyUI+0xDD0 owner pointer to EventChannelBtn. It does not prove that the EventChannelBtn has no other callback, command, or owner path; its specific runtime +0x1E0, +0x54, and +0x208 values remain unknown.

### Correct root-construction identity

The global CTRLobbyUI initialization routine is 0x14123B720, which initializes the global object at 0x142B3DDD0, calls CTRCommonUIBase construction at 0x141025540, and installs the primary vtable 0x141EFB498 plus the IUserInterfaceListener secondary vtable at object offset +0x10 (0x141EFAFE8). The primary root vtable slot +0x28 remains CTRLobbyUI::onButtonClick at 0x141242760; the secondary IUserInterfaceListener slot +0x28 is the no-op stub 0x140029BC0. Do not treat the secondary base as a forwarding implementation of the primary click handler.

**Address-label correction:** 0x14123BC10 is the CTRLobbyUI destructor, not its constructor. The constructor/initialization routine is 0x14123B720; 0x14123BBD0 is the deleting-destructor wrapper. This corrects the address label used during the earlier scratch disassembly pass and does not change the vtable/hierarchy findings.

## 25. Complete Research-tree check narrows the missing selector resource boundary

The Research main revision was checked through its complete recursive Git tree, not only by searching the gui/lobby folder:

- Research commit: 9be91d63932e102f3f6e887f44d81dd665279d94
- Tree SHA: 1fd5cfd9d7b65802fa1bd1f4524e26007809ddb1
- Recursive tree entries: 5,560.
- gui/lobby/lobby.gui is the only tracked path under gui/lobby/.
- gui/lobby/LobbyChannelDlgEvent.gui does not occur anywhere in the checked recursive tree, even though the Client native name-dispatch branch requests gui\lobby\LobbyChannelDlgEvent.gui.

The adjacent data files do not fill that resource gap:

| Research resource | Blob SHA | Exact content/evidence | What it does not prove |
|---|---|---|---|
| script/content/lobbychanneldlg_init.data | c4468e7333557ed5f56ec0f571aa36c2a8710f5b | JSON contains only "NpcMatchMode":"0". | No selector rows, TypeID list, control names, or TypeID47 descriptor. |
| script/eventchannellistinfo.txt | dc0c791fc8dc394cb2e49cf7dbb3dd3521e8e3c6 | Contains 2025Atelier,45,47, the catalogue row previously traced by the native loader. | Catalogue metadata is not the missing child GUI descriptor and does not prove row population or click binding. |
| script/eventchannelrenewal/main/eventchannelrenewallobby.data | 4e65b7ea2bac75aee1c7282f1d67f18acf1cb149 | SelectIndex 3 points at 2023_DimensionTryOut Lobby paths. | This is the older EventChannelRenewal family, not the R188607 Winter2025 Atelier GUI. |
| script/eventchannelrenewal/main/eventchannelrenewalui.data | edcf16351dee66a11a8b6f979d742a8abeb194ee | SelectIndex 3 points at 2023_DimensionTryOut Main/Tab/SubTab paths. | It is not a substitute for the missing LobbyChannelDlgEvent.gui and not the Atelier UI configuration. |
| script/eventchannelrenewal/eventchanneldata.data | 004ac561da69279b16b1d4b0989e06493ca57cea | SelectIndex 3 names 2023_DimensionTryOut and its separate ChannelRoomMode/RoomMode/CompetitionType values. | It must not be reused to populate TypeID47 or the Winter2025 Atelier page. |

The correct Atelier-specific resources remain under gui3/2025_atelier/ and script/eventchannel/winter2025/; their presence does not supply the missing selector dialog file. This is a Research-snapshot absence only. It is not proof that the installed Client package lacks the GUI file.

### Updated G01-001 proof table

| Edge | Status after this pass |
|---|---|
| Root global construction and primary/secondary vtable identity | Static proof; constructor label corrected to 0x14123B720 |
| Native exact-name EventChannelBtn branch → mode-2 LobbyChannelDlgEvent.gui activation | Static proof of handler behavior |
| PC Room owner subobject CTRLobbyUI+0xDD0 and its two explicit button assignments | Static proof; PC Room-only handler 0x141240210 |
| EventChannelBtn visible ImageButton → primary CTRLobbyUI::onButtonClick | Still unproven |
| EventChannelBtn runtime callback vector +0x1E0, command +0x54, special owner +0x208 | Still unobserved |
| Actual selector GUI descriptors / presence of TypeID47 row | Not verifiable from checked Research tree; file absent there |
| Catalogue metadata 2025Atelier,45,47 | Static proof; not a descriptor or a row-click callback |
| Selector row click → TypeID47 virtual/context dispatch | Still unproven |
| Installed Client asset presence/content and live click behavior | Not inspected / not verified |

**Resume from this exact boundary:** obtain the actual installed R188607 gui/lobby/LobbyChannelDlgEvent.gui resource (or a runtime dump of its loaded descriptor vector), then correlate an actual EventChannelBtn mouse-up with the generated ControlID and the specific control's callback-vector/command/owner values. Until that data exists, do not invent a selector registration or copy the PC Room owner assignment to EventChannelBtn. Keep the native dialog branch, TypeID47 factory capability, and visible click/row handoff as three separate evidence levels.

**Change boundary:** this is static executable/Research resource analysis. No Server handler, opcode, ACK serializer, SQL, database, runtime configuration, or Client binary was changed. No Node acceptance test, GitHub Actions run, Windows Release build, deployed DB check, or live Client click test was performed.


## 26. Selector GUI resource-resolution failure suppresses the descriptor/Type47 path

This section connects the native EventChannelBtn name branch to the resource resolver, its null-result error path, the TypeID descriptor loader's null guard, and the parent handler's subsequent instructions. The result is a **conditional Client-side failure explanation**, not proof that the installed Client currently lacks the resource.

### 26.1 Exact selector child-root creation and resolver result

The child-context setup routine contains a call to root loader `0x141061BC0` at `0x14122E8C2`. The caller has allocated/initialized the child context object and passes it together with the selector resource identifier/path state. In `0x141061BC0`:

1. The resolver call is `0x141061C67 → 0x1413E1CA0`.
2. The resolver's RAX result is stored directly into child context `+0x10` at `0x141061C6C`.
3. The loader reads child context `+0x10` and tests it at `0x141061CC1–0x141061CC4`.
4. A non-null root branches to the successful setup path at `0x141061E4A`.
5. A null root falls through to the error-construction path beginning at `0x141061CCA`. The error-key lookup uses the exact Client string `ERR_INIT_USER_INTERFACE` at VA `0x141CE4118`. The resulting message text is passed to `0x14136D6B0` at `0x141061DE4`.

The disassembly constructs and submits an error/message string; it does not identify the resolver's null cause. Null can represent failure to resolve/load/register/construct the GUI root. The static evidence is therefore **resolver result is null → init error branch**, not specifically “file does not exist”.

### 26.2 Error display is a second resource-dependent path

The generic message routine `0x14136D6B0` attempts to resolve `gui\\message.gui` through the same resource resolver at `0x14136D7A7`. On its non-null path it locates the `Message` control (string VA `0x141CB55B0`), constructs a `CGUIAnimatorScaleUpFadeIn` instance (vtable `0x141E7B860`), and passes the supplied text to its virtual slot `+0x30`.

This is a generic animated message-UI route, not enough evidence to call it a modal dialog or guarantee that a user sees the error. Its own GUI resource/manager path must also succeed.

### 26.3 Descriptor loader refuses to run without the child root

The Event Channel descriptor loader is `0x1410620D0`. At entry:

- `0x141062115` compares the child context's qword `+0x10` against zero.
- If it is null, `0x141062119` branches directly to `0x141062987`, the common cleanup/epilogue, which returns at `0x1410629B8`.
- This branch precedes the descriptor iteration beginning at `0x141062170`, the GUI child-name resolution at `0x1410621BE–0x1410621C2`, and the TypeID factory call at `0x1410622D1` → `0x141059330`.

Therefore a null child root means this loader does not enumerate descriptors or construct any custom TypeID object on that call. It cannot reach the TypeID47 factory path from a missing root.

### 26.4 Parent EventChannelBtn handler does not gate its continuation on this load result

In the exact-name EventChannelBtn branch in `CTRLobbyUI::onButtonClick`:

- `0x14124301A–0x141243026` calls child-manager mode 2 via `0x14122EA70`.
- The parent then loads the child-context pointer from `CTRLobbyUI+0x2C80` at `0x14124302B`, checks only whether that context object pointer itself is non-null at `0x141243032–0x141243035`, and conditionally calls `0x1410620D0` at `0x141243039`.
- Immediately after the call returns, execution continues at `0x14124303E` and calls `0x14122C8C0`; there is no test of child context `+0x10`, loader success status, or a Type47-object result between the loader call and this continuation.

This means the parent can continue other Lobby UI state work even when the selector root loader returned through its null-root path. That continuation is not proof that the selector loaded.

### 26.5 Conditional causal chain and server-side consequence

If the selector root resolver returns null in the user's installed R188607 Client, the statically supported chain is:

1. `LobbyChannelDlgEvent.gui` root pointer is stored as null at child context `+0x10`.
2. Client enters the `ERR_INIT_USER_INTERFACE` message-construction path.
3. The custom descriptor loader sees `+0x10 == 0` and returns before descriptor iteration/TypeID factory.
4. Parent Lobby click handler continues, but no selector descriptor or TypeID47 object is constructed from that context.
5. The Type47 constructor/activation path `CTRWinterChannel2025Dlg` → `0x14016CCC0` is consequently not reached from that missing descriptor; its automatic raw2169 Group23 and raw2170 command4 requests are not emitted by this route.

This gives a concrete distinction for live tracing:
- If there is no raw2170 nested command4 from the same session, the failure may be before Type47 activation; inspect the selector root resolver result and the Client's `ERR_INIT_USER_INTERFACE` diagnostic rather than assuming an Auction ACK problem.
- If raw2170 command4 is observed from the same session, that particular activation passed the PartyType/root gates and reached its send stage, so a missing selector-root explanation does not apply to that activation attempt.

### Evidence and change boundary

| Address / evidence | What is proven statically |
|---|---|
| `0x14122E8C2 → 0x141061BC0` | Child selector root setup calls the root loader |
| `0x141061C67 → 0x1413E1CA0`; store at `0x141061C6C` | Resolver result becomes child-context `+0x10` |
| `0x141061CC1–0x141061CC4`; `ERR_INIT_USER_INTERFACE` at `0x141CE4118` | Null result enters initialization-error construction |
| `0x141061DE4 → 0x14136D6B0` | Error text is passed to generic message-UI path |
| `0x14136D7A7`; `gui\\message.gui`; `0x141E7B860` | Generic message UI independently resolves its resource and constructs an animated message control |
| `0x141062115–0x141062119 → 0x141062987` | Descriptor loader returns early when child-context `+0x10` is null |
| `0x141062170`, `0x1410622D1 → 0x141059330` | Descriptor iteration and factory call occur only beyond the null guard |
| `0x141243039 → 0x14124303E` | Parent resumes after loader without checking root/load success |

The checked Research snapshot still lacks `gui/lobby/LobbyChannelDlgEvent.gui`, but no installed Client resource package or runtime resolver result is available in the current evidence set. Do not mark this conditional cause as the proven user's live failure. Obtain the installed resource or capture the resolver/root pointer and `ERR_INIT_USER_INTERFACE` behavior in the actual Client before changing resources or Server code.

No Server production code, opcode map, ACK, SQL, database, runtime configuration, or Client binary was changed in this pass. No Node test, Actions run, Release build, deployed DB check, or live Client test was performed.


## 27. Repository-history and mounted-file audit confirms the installed selector asset is still unavailable

This pass checked whether the missing selector GUI could be recovered from another accessible repository, deleted path history, or an already mounted upload:

| Source | Exact check | Result | Boundary |
|---|---|---|---|
| Research repo Vaelith7K/TalesRunner-R188607-Server-Research | GitHub path history for gui/lobby/LobbyChannelDlgEvent.gui | 0 commits | It was not found as a deleted/renamed tracked file at this exact path. |
| Active Emulator repo Vaelith7K/Talesrunner-Thailand-Server-Emulator-2026-R187237 | GitHub path history for gui/lobby/LobbyChannelDlgEvent.gui | 0 commits | Active repo history does not provide the asset either. |
| Research repo | Path history for gui/lobby/lobby.gui | 1 commit: 9be91d63932e102f3f6e887f44d81dd665279d94 (2026-12-20, “Add R188607 root lobby GUI”) | Confirms the checked Research lobby root GUI arrived in that single resource commit; it is not history for the child selector GUI. |
| All repositories accessible under owner Vaelith7K | Global file search for LobbyChannelDlgEvent | 0 file hits; accessible repository list contains the active Emulator, Research, and TRTH_SERVER_2021 | No additional tracked copy was surfaced across accessible repositories. |
| Legacy TRTH_SERVER_2021 | Searches for LobbyChannelDlgEvent, EventChannelBtn, and LobbyChannelDlg; recursive main tree | 0 search hits; 3,119 entries and no matching LobbyChannel/EventChannel paths | This older repo is not evidence for the R188607 target and must not be used as a substitute for the R188607 Client resource. |
| Current mounted workspace /mnt/data/r188607 | File enumeration for selector GUI, GUI/archive/resource extensions and client packages | The relevant mounted files are the unpacked EXE and GameLauncher.zip; no installed Client resource package or selector GUI is present | EXE-only static analysis cannot reveal the installed resolver outcome. |
| GameLauncher.zip | ZIP index / manifest | 78 entries; 52,727,389 bytes uncompressed; includes Launcher source/build output and qqq.mp4; no .gui, .trz, .pak, or game Game.exe asset. server/checkv/version.json declares Game.exe with hash REPLACE_WITH_REAL_MD5 and size 0. | It is a launcher project bundle, not a usable game Client/resource archive. |

### Updated evidence boundary

The selector asset is not merely absent from the current Research tree: it is also absent from the checked path history of both main project repositories, absent from all three repositories accessible to the connected account by file search, and absent from the currently mounted workspace. None of these checks proves the asset is missing from the user's installed Client or from an external CDN/patch package not uploaded here.

Next concrete input/evidence required to close the remaining root-load branch: the actual R188607 installed resource package containing gui/lobby/LobbyChannelDlgEvent.gui, or a runtime capture showing (for the same EventChannelBtn click) the resolver return at 0x1413E1CA0, child-context +0x10, and the ERR_INIT_USER_INTERFACE path. Without one of those, do not fabricate a selector GUI, borrow a legacy 2021 resource, or change Server ACK logic to mask a pre-ACK Client resource failure.

No Server code, opcode mapping, ACK, SQL, DB or runtime configuration was changed. No automated test, build or live Client validation was run.


## 28. Lobby Channel root is preloaded during Lobby UI initialization; mode 2 only shows it

This addendum corrects the timing implied by §26. The selector root is **not first loaded when the user clicks EventChannelBtn**. The child manager and its GUI root are initialized during CTRLobbyUI construction, provided the Lobby root contains and resolves the ChannelModeDlgBase anchor. The later EventChannelBtn branch uses mode 2 to show the already-created/cached child root. The null-resolver failure chain in §26 remains valid, but its runtime observation point must move earlier to Lobby initialization.

### 28.1 Lobby root control that gates child-manager construction

The native CTRLobbyUI root initializer/constructor is 0x14123C0A0. After loading the main gui\lobby\lobby.gui root, it resolves the exact control name ChannelModeDlgBase:

- the name string is at Client VA 0x141EFA1E0;
- the lookup helper 0x1416D7810 is called at 0x14123CA1F;
- a null lookup branches from 0x14123CA33 to 0x14123CA9B, bypassing child-manager initialization;
- on a non-null lookup, the constructor reads the control rectangle (+0xD0/+0xD4) and calls child-manager initializer 0x14122E690 at 0x14123CA60, passing the manager stored at CTRLobbyUI+0x2C70, the frame geometry and the root version.

The checked Research gui/lobby/lobby.gui is blob e953f3c82345410055149b2c73b13e2387805e8d at Research main 9be91d63932e102f3f6e887f44d81dd665279d94; its decoded 97,865-byte content contains the Frame record/name ChannelModeDlgBase at byte offset 0xACA. Thus the currently checked-in root resource has the exact anchor required by this constructor branch. This does not prove the user's installed package has the same blob or that its runtime lookup succeeds.

### 28.2 Child GUI load happens during Lobby initialization

The manager initializer 0x14122E690 creates/initializes the child record at manager +0x10 (0x14122E801–0x14122E8AC) and calls the generic child-root loader 0x141061BC0 at 0x14122E8C2.

That loader copies the embedded path gui\\lobby\\LobbyChannelDlgEvent.gui (path constant VA 0x141ED5480) and calls resolver 0x1413E1CA0 at 0x141061C67. The resolver's RAX result is stored in child-context +0x10 at 0x141061C6C. In other words, the child root is prepared and cached as part of the Lobby initialization branch, before any EventChannelBtn click is needed.

### 28.3 What the later EventChannelBtn click actually does

When CTRLobbyUI::onButtonClick reaches the exact-name EventChannelBtn branch, it calls 0x14122EA70 with mode 2 (0x14124301A–0x141243026). That routine selects the already-existing child at manager +0x10, reads its cached root pointer at child +0x10, and, when non-null, invokes root vtable slot +0x8 with true. Mode 2 does not call 0x141061BC0 or re-resolve the GUI path; it is a show/activate operation for the cached root.

After that show operation, the parent still calls descriptor loader 0x1410620D0 at 0x141243039. Its null-root guard remains the previously documented 0x141062115–0x141062119; a null cached root returns before descriptor iteration and TypeID factory. The parent continues at 0x14124303E without checking the root or descriptor-loader result.

### 28.4 Do not confuse ChannelModeDlgBase with ChannelBonusBase

The two names have different jobs and must not be interchanged:

- ChannelModeDlgBase is the main Lobby root anchor that gates construction of child manager CTRLobbyUI+0x2C70 and the preloaded LobbyChannelDlgEvent.gui child.
- ChannelBonusBase is a separate frame/anchor. The checked lobby.gui has a Frame named ChannelBonusBase at byte offset 0xB7A; native main-root setup uses a distinct lookup/child-layout path around 0x14123CAE3. The selector child loader also looks up its own ChannelBonusBase only after a child root has successfully loaded (around 0x141061F37) to initialize the optional child/layout context at child +0x60. It is not the ChannelModeDlgBase gate and is not the callsite that first loads LobbyChannelDlgEvent.gui.

Missing ChannelBonusBase may skip that separate subchild/layout work; it does not, by itself, establish that the selector root resolver returned null.

### 28.5 Resolver null has several statically visible failure categories

The resolver 0x1413E1CA0 calls resource helper 0x1416EBC10 at 0x1413E1D27. The helper setup path passes through 0x1416EBB30, generic provider routine 0x140068C50, and descriptor validation helper 0x1416EBE70. The latter checks RTTI against TRGUIDescFile (type descriptor VA 0x141F612A0) and checks the descriptor version DWORD at +0x15C.

Observed failure branches include:

| Failure branch | Static discriminator | Diagnostic / effect |
|---|---|---|
| Provider/resource open-read path returns false | 0x1416EBC10 result is false after the provider/stream path | Resolver returns null; this category is broader than a proven path-not-found event. |
| Wrong loaded resource type | TRGUIDescFile RTTI comparison fails in 0x1416EBE70 | "Unknown file type." (string VA 0x141D8C238, referenced at 0x1416EBFE6). |
| Descriptor version is newer than loader support | [TRGUIDescFile+0x15C] > 6 | "File version is Newer than loader." (string VA 0x141F61310, referenced at 0x1416EBFB3). |
| Provider/helper reports success but the resolver's expected descriptor pointer is null | resolver checks its internal descriptor pointer around 0x1413E1FD6 | "CTRUserInterface::loadGUI failed! %s" (string VA 0x141F1B0A8), then null result. |
| Resolved registry/resource object is not a Dialog | resolver's Dialog-type validation around 0x1413E2169 | "not a dialog." (string VA 0x141F1B0E0), then null result. |

Therefore child-context +0x10 == 0 is a decisive root-load failure observation, but it does not by itself distinguish absent file, unmounted package, I/O/provider failure, bad descriptor type, incompatible version, missing internal resource object, or non-Dialog registry object. Do not report "file not found" unless the actual provider/index lookup or a Client diagnostic proves that exact cause.

### 28.6 Correct runtime observation order

For the same R188607 process/session, capture these stages in order:

1. Lobby construction: CTRLobbyUI initializer 0x14123C0A0; verify ChannelModeDlgBase lookup at 0x14123CA1F, branch result, and child-manager call 0x14123CA60.
2. Pre-click child creation: 0x14122E8C2 → 0x141061BC0; capture the exact path, child pointer, and resolver return at 0x1413E1CA0; confirm the value written to child +0x10 at 0x141061C6C.
3. If resolver is null, capture the 0x1416EBC10 result, TRGUIDescFile RTTI/version decision (+0x15C), and which resolver diagnostic branch executes.
4. Later click: 0x14122EA70 mode 2; confirm whether the cached root is null/non-null and whether vtable +0x8 is called.
5. Descriptor stage after show: 0x1410620D0; if root is non-null, capture descriptor count/records and TypeID factory calls. If root is null, the null guard returns before that stage.

A same-session raw2170 nested command4 still proves the Type47 activation path passed its own gate and reached request submission for that particular attempt. Its absence alone cannot distinguish PartyType rejection from preloaded-root failure; the resolver/root capture at Lobby initialization is the earlier discriminator.

### Evidence and change boundary

This is a static Client executable + Research resource audit. It corrects the timing of §26 and expands the resolver failure taxonomy; it does not prove the user's installed Client has a missing asset or identify which failure branch occurs live. The Research lobby.gui blob proves ChannelModeDlgBase exists in the checked snapshot only. The installed R188607 resource package/runtime capture remains unavailable.

No Server production code, opcode mapping, ACK, SQL, database, runtime configuration, or Client binary changed. No automated Node test, GitHub Actions run, Windows build, deployed DB check, or live Client test was performed.


## 29. TypeID47 pre-factory useCompetitionEvent predicate — CNetClientManager settings map

A non-null selector root plus a TypeID47 descriptor is not enough to guarantee a Type47 object. The custom descriptor loader filters individual records before and after the factory.

### 29.1 Descriptor enumeration and independent skip branches

The descriptor loader 0x1410620D0:
- returns before enumeration if child root +0x10 is null;
- also returns before enumeration if child custom registry/context +0x18 is null;
- reads descriptor range from registry +0x40/+0x48 with record stride 0x28;
- resolves control-name data from record +0x08 against root +0x10 via 0x1416D6E10;
- skips a record if named-control lookup returns null (0x1410621CD → 0x1410623B1);
- checks child context +0x28 against capacity threshold 4 at 0x1410621D6–0x1410621DB;
- passes descriptor first DWORD (TypeID) in EDX to predicate 0x141058C50 at 0x1410621E3;
- skips the record when predicate AL is zero (0x1410621E8–0x1410621EA);
- only after that calls factory 0x141059330 at 0x1410622D1 and inserts TypeID/control association through 0x141063960 at 0x14106235F.

These are record-level skips: failure of the TypeID47 descriptor does not establish that every other custom descriptor fails.

### 29.2 The setting tree belongs to CNetClientManager, not TLS

The object getter 0x14003B050 returns static storage at 0x142A9C6E0. The object's type is confirmed by RTTI:
- object vftable pointer 0x141D78038;
- CompleteObjectLocator 0x1425D3D60;
- TypeDescriptor 0x14293CE20;
- exact type string .?AVCNetClientManager@@.

The getter references GS:0x58 only for the MSVC thread-safe function-local-static initialization guard. Its per-thread +0x2C epoch slot is bookkeeping, not storage for the settings map. Guard variable is at 0x142A9C6D0; the getter uses acquire/release helpers 0x141BCDFD8 / 0x141BCDF6C. First initialization zeroes static storage 0x142A9C6E0 for 0xADA0 bytes, invokes constructor 0x1406C4AC0 and registers the static destructor. The manager's setting tree is the member at +0x93C8.

### 29.3 Imported atoi and exact TypeID47 condition

For TypeID47 (0x2F), predicate 0x141058C50 branches at 0x141059022 and constructs the exact key useCompetitionEvent from Client VA 0x141CD8B38. It searches CNetClientManager+0x93C8.

The associated value string is passed in RCX to imported CRT atoi at 0x1410591A5 through IAT slot VA 0x141C67320. PE import resolution identifies symbol atoi from api-ms-win-crt-convert-l1-1-0.dll (FirstThunk RVA 0x1C672D0; symbol index 10). atoi returns EAX, which is copied into EBX. At 0x141059287 the TypeID47 branch requires EBX == 0x22, or **34 decimal**, and returns its boolean in AL at 0x1410592DA.

The actual predicate is **atoi(value_string) == 34**. It is not a raw comparison to "TRUE" or the text "0x22". The raw setting string and the code/resource/packet path that populates CNetClientManager+0x93C8 remain unknown. Do not prescribe a config edit from the key name or comparison constant alone.

### 29.4 Independent consumers corroborate the shared settings map

- The second useCompetitionEvent consumer at 0x140160F43 obtains the same CNetClientManager singleton, searches the same +0x93C8 member for the same key literal, and calls the same atoi import at 0x1401610D5.
- Function 0x1400C35A0 reads the separate key ATTENDANCE_TEST_MODE from the same manager tree (literal VA 0x141CCCF80) and invokes the same atoi import at 0x1400C3775. This is a second setting on the same manager map, not a TypeID47-specific data container.

These are consumer callsites only. They do not show who populates the map or which value is live.

### 29.5 Consequence and runtime discriminator

If AL=0, loader 0x1410620D0 skips the TypeID47 record before factory 0x141059330. Other custom descriptors may still be processed. This can prevent CTRWinterChannel2025Dlg construction and its raw2169 Group23/raw2170 command4 bootstrap even though the selector root itself loaded successfully.

If AL=1, factory 0x141059330 still checks TypeID bounds, registry count +0x08 <4, registry pointer +0x68, and duplicate-TypeID state. TypeID47 routes through selector 3 to 0x14105ACA0 → 0x14016BB50. A passing validator is not proof that the factory inserted a usable object.

At callsite 0x1410621E3 confirm EDX=0x2F. Inside 0x141058C50 capture the manager pointer (expected 0x142A9C6E0), key lookup result in +0x93C8, exact value string pointer/content in RCX at 0x1410591A5, atoi EAX/EBX and final AL at 0x1410592DA. The accepted integer is 34. If AL=1, continue into factory and record registry +0x08 count, +0x68 pointer, duplicate TypeID lookup, constructor call and returned object. Only after a Type47 object is confirmed should the separate PartyType 148/149 activation gate be treated as the next step.

Full parameter ownership, raw provenance, remaining unknowns and risks are in R188607_Lobby_Channel_Selector_Configurable_Parameters.md §9. No value is guessed and no Server change is justified by this static evidence.

**Change boundary:** Client static disassembly, RTTI and PE import-table analysis plus bounded GitHub source search. No runtime setting value, installed resource package, Server production code, opcode/ACK, SQL/DB, resource or Client binary changed. No Node test, Actions, Release build, deployed DB or live Client test was run.


## 30. ServerSetting raw193 is the producer of the Client map consumed by TypeID47

R188607 mapping identifies eServer_GET_SERVERSETTING_INFO_ACK as raw193/logical1200 and eServer_GET_SERVERSETTING_INFO_CHANGED_ACK as raw1201/logical2021.

Client receive dispatch 0x1406C7380 routes raw193 to 0x1406CBC90. It resets CNetClientManager+0x93C0 through 0x140180FA0, reads a 4-byte count with 0x1406BC2C0, reads key/value strings using 0x1406BC330 (2-byte length prefix), constructs the pair through 0x1403D7E30, and updates the map through 0x140180610. It sets CNetClientManager+0x93D0=1 and invokes callback vtable +0x2B0. This is the exact map whose internal tree at +0x93C8 is searched by TypeID47 preflight.

Server SettingHolder reads tblserversettinginfo and BuildClientSettingPacket filters OnlyServerSetting=false. It writes logical1200/raw193, an Int32 row count and key/value strings. LoginTrafficManager sends this packet before LoginUserInfo and PartyUserInfo. PacketWriter.Write(int) is four-byte little-endian; WriteBIG5Fixed_shortSize uses a 16-bit byte length and TRAnsi bytes, matching the Client parser.

The Server does not seed useCompetitionEvent. It seeds separate competitionEventOn with OnlyServerSetting=true, which is filtered from the Client list. LoadDBInfo separately maps useCompetitionEvent into Server-side ServerSettings but does not bypass the Client wire filter.

Conditional chain:
- absent useCompetitionEvent DB row, or fdOnlyServerSetting=true → no key in raw193;
- Client clears the settings map at raw193, so lookup later misses;
- TypeID47 preflight uses default "0" and requires atoi(value)==34, thus skips before factory 0x141059330.

If the row is included, its actual value must still parse to 34. Actual DB row and packet contents are unavailable. Do not assert the user's row is missing or invent a value.

Client raw1201 receiver 0x1406CC02E reads Int32 count, Int32 operation, and two 16-bit length-prefixed strings per record. Operation 1 uses 0x140518070 and 0x14002B0D0 to resolve/create the key and assign its value. Operations 2/3 share the alternate map branch; business labels remain unresolved. The current Server builder's WriteAnsiFixed_intSize name is misleading: PacketWriter implements it with a short byte count and TRAnsi encoding, same as WriteBIG5Fixed_shortSize. The two Int32 fields also match. No raw1201 serializer change is justified.

Runtime discriminator: correlate DB row fdValue/fdOnlyServerSetting → outgoing raw193 → Client +0x93D0/+0x93C8 → atoi at 0x1410591A5 and AL at 0x1410592DA → factory. Static trace only; no deployed DB or live Client capture.


## 31. ServerSetting payload is cached at AgentServer startup; admin grid edits do not refresh it

The previous §30 producer→consumer chain is the correct static data path, but the operator-visible setting editor has an additional lifecycle boundary:

1. AgentServer Form1.Init calls ServerSettingHolder.LoadServerSettingInfo() during startup.
2. LoadServerSettingInfo() reads DB rows, applies its runtime upserts and calls BuildClientSettingPacket(), storing the serialized payload in DBInit.GameServerSetting.
3. LoginTrafficManager.LoginProcess sends that existing byte array for each successful login; it does not query tblserversettinginfo again.
4. ServerSettingManager.EditSetting() performs an UPDATE and reloads the WinForms DataGridView only. It does not invoke ServerSettingHolder.LoadServerSettingInfo(), rebuild DBInit.GameServerSetting, or send ServerSettingChange from this button path.

Therefore a DB edit after AgentServer startup leaves the in-memory settings list and cached raw193 packet unchanged for later logins in the same process. Restart AgentServer after modifying/creating useCompetitionEvent or changing fdOnlyServerSetting; otherwise the next login continues using the old startup snapshot. The admin form's Success alert is not authoritative DB/runtime proof: EditSetting initializes result=0, does not assign a database affected-row result to it, and btnEdit_Click shows Success whenever that value is zero.

### 31.1 R188607-only login diagnostic

A per-login log was added directly before Client.SendAsync(new NP_Byte(DBInit.GameServerSetting)) in LoginTrafficManager.LoginProcess, guarded by traceR188607Type47. Marker:

TraceR188607Type47ServerSetting

Fields: profile, connection/session, key state (Missing / ServerOnly / ClientVisible), exact loaded value, fdOnlyServerSetting, number of Client-visible settings, logical opcode 1200 / expected R188607 raw wire 193, and cached packet byte count.

The log reports the startup-loaded in-memory snapshot that built the cached packet; it is not a DB query or a Client packet capture. Correlate it with Client raw193 receive 0x1406CBC90, map-complete byte CNetClientManager+0x93D0, and TypeID47 predicate 0x1410592DA.

### Evidence and change boundary

- Static source basis: Form1.cs blob 3a3b99bdb2556d8a6bec578b6071d1ae4f9d1566; ServerSettingHolder.cs blob 8eac19a16e38e6f8958f842eaa03ddb4886b4706; LoginTrafficManager.cs prior blob 807b1cb65238e99c5518e4150ed73f77210539fb; ServerSettingManager.cs blob 3a58519da1d566d2481b6004db88a71ba67862f9.
- Main DB payload remains unavailable: repository reference-dumps README documents the 175,143,181-byte tr_game_db_utf8mb4.sql as a 134-byte LFS pointer in this workspace. The included log dump contains only tr_game_db_log, not the main setting table. No row/value conclusion is made.
- No DB row, schema, migration, packet layout, opcode or non-R188607 runtime behavior changed. The only production-code change is a read-only diagnostic in the R188607 login path.


## 32. Historical Lobby-resource scan — SubLobbyFrame is not in lobby.gui (not the resolver root)

This is a resource/native-path consistency observation, **not** a conclusion that the lookup fails. The later Client disassembly in §33 resolves the root identity: the path lookup uses the separately loaded Main_Frame.gui tree, not the gui/lobby/lobby.gui root. The missing SubLobbyFrame string in this Lobby child resource is therefore not a path mismatch.

### 32.1 Exact Research resource provenance and byte inventory

- Research repository: `Vaelith7K/TalesRunner-R188607-Server-Research`
- Revision: `9be91d63932e102f3f6e887f44d81dd665279d94`
- Resource: `gui/lobby/lobby.gui`
- Blob SHA: `e953f3c82345410055149b2c73b13e2387805e8d`
- Git tree size and independently decoded byte length: **97,865 bytes**.
- The base64 response was whitespace-stripped before decoding; the decoded length matches the Git tree size. The complete byte array was searched for ASCII and UTF-16LE spellings.

Exact string observations (offsets below are zero-based byte positions of the ASCII name/file-name strings, not GUI-manager ControlIDs):

| Resource string | Byte offset(s) | Serialized type / context | What is established |
|---|---:|---|---|
| `EventChannelBtn` | 2363, 51103 | Two `ImageButton` records | Two serialized controls with visual-state properties. Both use `1024_lobby_tab.png` for Down/Normal/Over artwork. |
| `1024_EventChannelBtn02.png` | 61472 | Image filename (the substring `EventChannelBtn` begins at 61477) | Asset-name occurrence, not a third ImageButton. |
| `ChannelModeDlgBase` | 2717 | `Frame` record name | The named parent anchor exists in this checked resource. |
| `ChannelBonusBase` | 2890 | Separate `Frame` record name | A different frame/anchor; do not substitute it for ChannelModeDlgBase. |
| `GoToPark_169` | 49733, 97217 | Two `ImageButton` records | Separate Park controls, not the EventChannelBtn records. Their own Down/Normal/Over image properties reference `..\\park\\2025_prewinter\\2025_prewinter_btn01.png`. |
| `NewImg2025_Atelier` | 97754 | `Image` record | A visual Image control, not an action binding. Its image file is `1024_eventchannelbtn02.png`. |

Other ImageFile properties in this Lobby resource reference `..\\..\\gui3\\2025_atelier\\lobby\\2025_atelier_lobby_base02.png`. These are visual-resource fields; they do not identify a click callback, command ID or server action. The Park button name/records and the EventChannelBtn name/records remain separate. No numeric control ID should be inferred from the `_169` suffix; the EventChannelBtn ImageButton's first DWORD remains zero and the runtime GUI manager allocates its ControlID.

### 32.2 The unresolved first component in the native tree path

The executable's Lobby initializer builds the exact path `SubLobbyFrame/EventChannelBtn` at `0x14123CCB1–0x14123CCD4`, calls tree/path resolver `0x1416D72A0`, and stores the returned pointer at `CTRLobbyUI+0xEC8`. The checked `lobby.gui` blob contains both `EventChannelBtn` records, but the complete decoded byte array contains **no** literal `SubLobbyFrame` or `SubLobby` in either ASCII or UTF-16LE. No case-variant full path is present either.

The resolver disassembly recorded in §12 splits the supplied path and walks an existing GUI child tree by child names/entries. At the time of this historical scan, the exact tree root had not yet been established. Section §33 supersedes that open question: the native constructor loads Main_Frame.gui into CTRLobbyUI+0x18 and the EventChannelBtn path lookup uses that root. The serialized SubLobbyFrame contents and the installed lookup result remain unavailable because Main_Frame.gui is not in the checked Research/Library resources. The absence of the name from this one checked resource blob does **not** prove the resolver returns null.

### 32.3 Keep the two resolver paths separate

There are two distinct operations and breakpoints:

1. **Control-tree lookup:** `0x1416D72A0` at `0x14123CCB1` resolves `SubLobbyFrame/EventChannelBtn` and writes the result to `CTRLobbyUI+0xEC8`. This is a GUI child-tree lookup, not the child-dialog resource loader and not a callback binder.
2. **Child-dialog resource load:** during Lobby construction, `0x14122E8C2 → 0x141061BC0 → 0x1413E1CA0` resolves `gui\\lobby\\LobbyChannelDlgEvent.gui`; its result is stored at the child context `+0x10`. This is a separate resource-provider/type/version/dialog validation path.

Do not use a null result from one path as evidence about the other.

### 32.4 Next concrete discriminator

The active next boundary is recorded in §33. Root identity has been resolved statically. The remaining observation is the first-component `SubLobbyFrame` lookup within Main_Frame.gui, the nested `EventChannelBtn` lookup, final RAX and the store to `CTRLobbyUI+0xEC8`; compare that pointer with the hit-tested ImageButton. The Lobby-root `ChannelModeDlgBase` preload and the dedicated LobbyChannelDlgEvent resource resolver remain separate operations. Until this capture exists, keep visible EventChannelBtn click → `CTRLobbyUI::onButtonClick` unproven. No Server ACK, opcode, PartyType, LOGIN_OK or production behavior change is justified by this resource-only observation.

Cross-reference: Native NameDispatch Trace §19; Lobby Event Control Separation 2026-12-25 addendum; active G01-001 queue in `.ai/NEXT_TASKS.md`.

## 33. CTRLobbyUI root identity resolved — Main_Frame.gui is the parent of the SubLobbyFrame path

This section supersedes the open RCX/root-identity question in §32. It is based on disassembly of the exact R188607 Client executable previously used for the native callsite addresses.

### 33.1 Client artifact and constructor register provenance

- Client: R188607; file trgame_unpacked(1).exe, 50,590,720 bytes.
- SHA-256: 9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4 (matches the previously recorded artifact SHA).
- Function: CTRLobbyUI constructor/root initializer at 0x14123C0A0; prologue copies incoming this from RCX to RSI at 0x14123C0D7.
- The constructor builds the exact resource path from literal VA 0x141CE4130, whose bytes decode to gui\FrameBase\Main_Frame.gui. The local string length is initialized to 0x1C (28 bytes). It invokes resource resolver 0x1413E1CA0 at 0x14123C23F, then stores returned RAX at [RSI+0x18] at 0x14123C244.
- The same constructor separately builds gui\lobby\lobby.gui from literal VA 0x141EFA218, invokes 0x1413E1CA0 at 0x14123C4F0, and stores that returned root at [RSI+0xF90] at 0x14123C4F8.

Thus the two GUI roots are separate fields: CTRLobbyUI+0x18 is Main_Frame.gui; CTRLobbyUI+0xF90 is lobby.gui. This is now a static code fact, not a hypothesis about an arbitrary or dynamically created RCX root.

### 33.2 Which tree each subsequent lookup uses

| Operation | Tree pointer supplied to lookup | Callsite | Result/consumer |
|---|---|---|---|
| LobbyDlgBase lookup | [RSI+0xF90] (Lobby GUI root) | 0x14123C936 via 0x1416D6EE0 | Lobby dialog/layout setup |
| ChannelModeDlgBase lookup | [RSI+0xF90] (Lobby GUI root) | 0x14123CA1F via 0x1416D7810 | Geometry feeds child-manager initializer 0x14122E690 at 0x14123CA60; LobbyChannelDlgEvent.gui is preloaded here |
| SubLobbyFrame/CooperationRoomBtn lookup | [RSI+0x18] (Main_Frame GUI root) | 0x14123CB6F calls 0x1416D72A0; store at 0x14123CB74 (+0xEA8) | Main-frame sublobby control pointer |
| SubLobbyFrame/GuildChannelBtn lookup | [RSI+0x18] (Main_Frame GUI root) | 0x14123CBC7 calls 0x1416D72A0; store at 0x14123CBCC (+0xEB0) | Main-frame sublobby control pointer |
| SubLobbyFrame/EventChannelBtn lookup | [RSI+0x18] (Main_Frame GUI root) | 0x14123CCCF calls 0x1416D72A0; store at 0x14123CCD4 | Returned control pointer stored at CTRLobbyUI+0xEC8 |

For EventChannelBtn specifically, code reloads RBX=[RSI+0x18] at 0x14123CC8F, supplies it as RCX at 0x14123CCCC, calls the tree/path resolver at 0x14123CCCF, and stores RAX at [RSI+0xEC8] at 0x14123CCD4. The full path literal is SubLobbyFrame/EventChannelBtn at 0x141EFA3C0.

This explains why SubLobbyFrame is not present in the checked gui/lobby/lobby.gui blob: the native path is walked against the separately loaded Main_Frame root. The two EventChannelBtn ImageButton records in lobby.gui are still evidence of visual controls, but are not enough to reconstruct the parent Main_Frame tree or prove that the path lookup returns one of those exact runtime instances.

### 33.3 Resource availability / provenance boundary

- Research main 9be91d63932e102f3f6e887f44d81dd665279d94 has 5,560 non-truncated tree entries and does not contain gui/FrameBase/Main_Frame.gui.
- Exact GitHub path history for gui/FrameBase/Main_Frame.gui is empty in both Research and active Emulator repositories.
- The accessible Library inventory (376 returned entries across two pages) contains no Main_Frame.gui or GUI resource files. The mounted /mnt/data/r188607 workspace contains only trgame_unpacked(1).exe and GameLauncher.zip.
- GameLauncher.zip has 78 entries and is the Visual Studio/WPF launcher project bundle (source, build metadata, launcher executable and a video); it contains no Main_Frame.gui, Client Game.exe or game resource archive.

This does not prove the installed Client is missing Main_Frame.gui. The executable's resolver can obtain it from the user's installed resource package, which is not present in the accessible files for this session.

### 33.4 Correct next boundary

Root identity is closed statically. The next concrete requirement is the actual R188607 gui/FrameBase/Main_Frame.gui resource (or a live Client trace from the installed package). With that resource/runtime, inspect whether the Main_Frame tree contains or receives SubLobbyFrame, then follow its child lookup for EventChannelBtn and correlate the final pointer with the hit-tested control.

Do not repeat the generic root-identity scan. Do not infer a null lookup from the missing string in lobby.gui. Keep this path lookup separate from (a) the Lobby GUI's ChannelModeDlgBase preload gate and (b) the dedicated LobbyChannelDlgEvent.gui resource resolver. No Server ACK, opcode, PartyType, LOGIN_OK, DB or production code change is justified by this static root-provenance correction.
## 34. Main_Frame path resolver mechanics and the nine SubLobbyFrame control lookups

This section extends §33 with the resolver's exact static traversal behavior and the full set of Lobby fields populated from the Main_Frame tree. It does not establish which nodes exist in the unavailable Main_Frame.gui file or what the installed Client returns at runtime.

### 34.1 Path segmentation uses the forward slash delimiter

In `0x1416D72A0`:
- The helper initializes a delimiter string from RDATA VA `0x141D22C68`; the bytes are `2F 00` (the single character `/`).
- The path component scanner `0x1416DBE20` is used repeatedly while the resolver walks the supplied path.
- After each component is parsed, the resolver selects a child lookup helper and, when a non-null child is found, continues with that child as the next parent. A null child causes the remaining path walk to terminate and the function returns null.

For `SubLobbyFrame/EventChannelBtn`, the two requested names are separate tree components: first `SubLobbyFrame` under Main_Frame, then `EventChannelBtn` under the resolved SubLobbyFrame node. The resolver does not call the GUI control factory to create a missing path component; it traverses the already loaded child tree.

### 34.2 Child-name lookup is against existing child records

The plain name helper is `0x1416D6C70`:
- Parent argument is RCX; requested component string is RDX.
- If bit `0x100` is set in DWORD `[parent+0x18]`, the helper returns null immediately.
- Otherwise it enumerates the parent's child-record container tracked at `parent+0x88` through `parent+0x98`.
- For each child record, the name string is read from `child+0x60` (length at `child+0x78`); the helper checks the length and compares the name bytes using `0x141BD2FE8`.
- An exact name match returns that existing child record. Exhausting the child records returns null.

The related helper `0x1416D6D40` performs a name lookup with an additional DWORD match against `child+0x48`; `0x1416D72A0` selects the name-only or keyed helper according to the parsed component metadata. Do not assign semantics to the `0x100` parent bit or the extra child DWORD without further Client evidence.

Consequence: the first runtime discriminator is now exact. At Main_Frame lookup, determine whether the parent-child scan returns the existing `SubLobbyFrame` child. If it does, the second scan must then find `EventChannelBtn` under that child. If the first component is absent or lookup is blocked by the parent bit, `CTRLobbyUI+0xEC8` receives null at `0x14123CCD4`. This is a conditional static path outcome; no live null/non-null result is available.

### 34.3 All nine SubLobbyFrame paths are stored in CTRLobbyUI

The executable contains these nine exact path literals and the Lobby constructor resolves them against `[RSI+0x18]` (Main_Frame root). The final column is the destination member and the result-store instruction.

| Path component | Path literal VA | Resolver call | CTRLobbyUI member / result store |
|---|---:|---:|---|
| `CooperationRoomBtn` | `0x141EFA1B8` | `0x14123CB6F` | `+0xEA8`, `0x14123CB74` |
| `GuildChannelBtn` | `0x141EFA198` | `0x14123CBC7` | `+0xEB0`, `0x14123CBCC` |
| `LadderMatchBtn` | `0x141EFA400` | `0x14123CC1F` | `+0xEB8`, `0x14123CC24` |
| `RunChannelBtn` | `0x141EFA3E0` | `0x14123CC77` | `+0xEC0`, `0x14123CC7C` |
| `EventChannelBtn` | `0x141EFA3C0` | `0x14123CCCF` | `+0xEC8`, `0x14123CCD4` |
| `TutorialRoomBtn` | `0x141EFA3A0` | `0x14123CD27` | `+0xED0`, `0x14123CD2C` |
| `CompetitionMatchBtn` | `0x141EFA378` | `0x14123CD7F` | `+0xED8`, `0x14123CD84` |
| `MiniGameChannelBtn` | `0x141EFA350` | `0x14123CDD7` | `+0xEE0`, `0x14123CDDC` |
| `NormalTRKPopupBtn` | `0x141EFA330` | `0x14123CE2F` | `+0xEE8`, `0x14123CE34` |

This confirms that EventChannelBtn belongs to a nine-control SubLobbyFrame group in Main_Frame, rather than being a child of the separate Lobby GUI root. It still does not show which of those nine lookups succeed in the installed resource package.

### 34.4 EventChannelBtn pointer consumers are presentation/state consumers, not proof of callback binding

Two later native consumers of the resolved pointer are now identified:

1. **Lobby constructor description fields:** after the path lookups, code checks `CTRLobbyUI+0xEC8` at `0x14123D339`. If non-null, it resolves the localization key `CHANNEL_INFO_DESC_EVENT` (literal VA `0x141EFA2E8`, passed at `0x14123D348–0x14123D357`) and stores the resulting string at `control+0x20` (`0x14123D35C–0x14123D37D`). Earlier in the same constructor, the button also receives the shared `BALLOON_LOBBY_2` property at `control+0x210` (`0x14123CF21–0x14123CF7B`).
2. **EventChannelBtn mode-2 branch:** after the child selector has been shown and descriptor loader `0x1410620D0` has been called, the parent handler reads `CTRLobbyUI+0xEC8` at `0x14124307C`. When non-null, it calls `0x1416D4610` with `DL=1` at `0x141243088–0x14124308A`. The method writes that Boolean to `control+0x1FF` at `0x1416D4620` and follows its control-state notification path (including virtual slot `+0x168`).

These callsites prove that the pointer is used for the button's description/balloon and subsequent Boolean state update. They do not prove the event registration edge from the visible ImageButton to `CTRLobbyUI::onButtonClick`, the callback owner, a command ID or a selector-row callback.

### 34.5 Current frontier

The native root identity and path-walk algorithm are now statically closed. The remaining resource/runtime boundary is:
- actual `gui/FrameBase/Main_Frame.gui` bytes or an installed-Client capture of its child tree;
- whether the `SubLobbyFrame` child exists and passes its parent `+0x18` bit check;
- whether its nested `EventChannelBtn` child exists and the exact pointer stored at `CTRLobbyUI+0xEC8`;
- comparison of that pointer with the hit-tested visible ImageButton and its callback/command/owner fields.

Do not repeat the root-identity investigation. Do not treat Main_Frame resource absence from Research as proof the installed Client is missing it, and do not treat the two EventChannelBtn ImageButton records in `lobby.gui` as proven identities of the Main_Frame control. No Server ACK/opcode/PartyType/LOGIN_OK/DB change is justified by this static native trace alone.
## 35. Lobby-root auxiliary controls and the EventChannelBtn false-to-true state sequence

This section records additional pointer users found in the Lobby constructor and the native EventChannelBtn branch. It strengthens the UI-state trace but does not close the visible click callback registration edge.

### 35.1 Two additional controls are resolved from the Lobby root

After the nine Main_Frame `SubLobbyFrame/*` lookups in §34.3, the constructor resolves two separate controls from `[RSI+0xF90]` (the Lobby GUI root) with keyed child lookup helper `0x1416D6D40`:

| Control name | Literal VA | Lookup callsite | Destination member/store |
|---|---:|---:|---:|
| `NpcMatchModeChannelBtn` | `0x141EFA318` | `0x14123CE8F` | `CTRLobbyUI+0xEF0`, store `0x14123CE94` |
| `RainbowLeagueBtn` | `0x141EFA300` | `0x14123CEEF` | `CTRLobbyUI+0xEF8`, store `0x14123CEF4` |

These are not additional `SubLobbyFrame/*` entries. The nine Main_Frame entries remain exactly those listed in §34.3; do not extend that table with `+0xEF0/+0xEF8`.

### 35.2 Constructor state/setup pass

The constructor invokes `0x14123F0E0` at `0x14123D5CC`. The same method is also called from `0x14123F480` at `0x14123F4EE`. Static disassembly shows it invokes each selected control's virtual slot `+0x08` with Boolean true for members including `+0xEB8`, `+0xEB0`, `+0xEC8`, `+0xED8`, `+0xEE0`, and the separate Lobby-root controls `+0xEF0/+0xEF8`.

The `+0xEA8` CooperationRoomBtn pointer follows a separate conditional branch: depending on a Client state predicate, it receives virtual slot `+0x08` with false or true; on one branch, when its byte at `+0x1FF` is set, the code calls `0x1416D4610(false)`. The exact semantic name of the virtual slot `+0x08` and the controlling predicate are not established here. Do not describe this as a click callback, command assignment, or proven visible/enabled state.

### 35.3 EventChannelBtn mode-2 path explicitly clears then sets its Boolean control-state byte

The EventChannelBtn name branch has this native sequence:

1. At `0x141243015`, it calls shared reset helper `0x141244960` before showing the selector child.
2. `0x141244960` checks its Lobby UI/root preconditions and calls `0x1416D4610` with `EDX=0` for stored controls at `+0xEA8`, `+0xEB0`, `+0xEB8`, `+0xEC0`, `+0xEC8`, `+0xED0`, `+0xED8`, `+0xEE0`, `+0xEF0`, and `+0xEF8`. The EventChannelBtn false-state call is at `0x1412449E0`, after loading `[rdi+0xEC8]` at `0x1412449D2`.
3. It then shows the preloaded `LobbyChannelDlgEvent.gui` child by calling manager mode 2 at `0x14124301A`; if the child root exists, it invokes descriptor loader `0x1410620D0` at `0x141243039`.
4. After descriptor loading, it reads `[CTRLobbyUI+0xEC8]` at `0x14124307C`; if non-null, it calls `0x1416D4610` with `DL=1` at `0x141243088`. The setter writes that Boolean to control byte `+0x1FF` at `0x1416D4620` and enters its state-notification path.

Thus the native handler branch performs a Boolean state transition for the cached EventChannelBtn control: false before selector activation, then true after the child show/descriptor-loader attempt, conditional on a non-null control pointer. This describes what happens once the handler branch is reached; it is not proof that the visible ImageButton has been registered to `CTRLobbyUI::onButtonClick`.

The reset helper also clears the separate Lobby-root `+0xEF0/+0xEF8` controls. It does not call the setter for `+0xEE8` (NormalTRKPopupBtn) in the inspected sequence. Do not equate this reset list with the nine Main_Frame controls.

### 35.4 Updated proof boundary

| Edge | Result |
|---|---|
| Main_Frame root → nine `SubLobbyFrame/*` path lookups | Static proof; runtime child results unavailable |
| Separate Lobby-root `NpcMatchModeChannelBtn` / `RainbowLeagueBtn` lookups into `+0xEF0/+0xEF8` | Static proof; not SubLobbyFrame entries |
| EventChannelBtn description/balloon assignment when `+0xEC8` is non-null | Static proof |
| EventChannelBtn Boolean control-state reset false → set true in mode-2 handler | Static proof, conditional on pointer non-null |
| Visible ImageButton → `CTRLobbyUI::onButtonClick` registration | Still unproven |
| Selector row → TypeID47 slot `+0x90` invocation | Still unproven |

No Server handler, ACK, opcode mapping, SQL/DB, PartyType or LOGIN_OK change follows from this UI state sequence.
## 36. Qualify the state setter's notification path

A final read of `0x1416D4610` narrows the meaning of the false/true sequence documented in §35. The setter always writes the supplied `DL` Boolean to `[control+0x1FF]` at `0x1416D4620`. Immediately afterward it compares DWORD `[control+0x1F8]` with `2` at `0x1416D4616`; if it is not `2`, the method skips the parent/child notification logic and exits through `0x1416D46F8`.

When the `+0x1F8 == 2` branch is taken, additional conditions are still required before a virtual notification: the method walks related control/parent pointers and checks the parent/child relation, parent type DWORD `+0x48 == 4`, parent state DWORD `+0x1F8 == 2`, and the related state byte at `+0x1FF`. Only on the matching path does it clear the related byte and call that object's vtable slot `+0x168` at `0x1416D46A4–0x1416D46AB`. A second parent traversal can also continue before return.

Therefore the exact proven statement is: `0x1416D4610` stores the Boolean at control `+0x1FF` unconditionally; its additional parent/child state-notification work is conditional on type and relationship checks. Do not describe every EventChannelBtn false/true write as necessarily firing vtable `+0x168`. This is still a state setter/notification path, not proof of a mouse click callback.

The EventChannelBtn branch's false call (`0x1412449E0`) and true call (`0x141243088`) remain valid as setter invocations, because both write the byte; whether either invocation takes the notification sub-branch depends on the runtime control type and parent state, which have not been captured.

## 37. 2026-12-26 — LobbyChannelDlgEvent descriptor and active TypeID47 catalogue row found

The earlier Research-tree absence result in §§25 and 27 was tied to Research revision `9be91d63932e102f3f6e887f44d81dd665279d94`. Latest Research `main` revision `b3d8e191e06aadc5932c1b74cd3066180571bceb` now contains the GUI and catalogue assets missing from that older snapshot.

### 37.1 Exact resource evidence

| Resource | Blob SHA | Size |
|---|---|---:|
| `gui/lobby/lobbychanneldlgevent.gui` | `c6f99c6b7d252cec8d447a76006545c7e796928c` | 33,946 bytes |
| `script/eventchannellistinfo.txt` | `dc0c791fc8dc394cb2e49cf7dbb3dd3521e8e3c6` | 1,051 bytes |
| `gui/framebase/main_frame.gui` | `671a7fe8f122eaa86a3746d3dcf5c4f2e6effac0` | 10,391 bytes |

The selector resource decodes as root `LobbyChannelDlgEvent` / class `Dialog` and contains 92 ImageButton records. Two active `2025Atelier` records begin at byte offsets 19,194 and 33,638 (name strings at 19,207 and 33,651), both using `1024_channelbtn06.png`. The matching catalogue row is exactly `2025Atelier,45,47`; its header identifies the fields as control name, order and `EVENT_CHANNEL_TYPE`. The old descriptor-absent/TypeID47-row-unknown conclusion is superseded for this Research revision.

### 37.2 What is and is not proven

- **Closed statically:** selector descriptor exists in latest Research; active `2025Atelier` ImageButton descriptor(s) exist; the separate catalogue includes the matching TypeID47 row.
- **Still open:** which duplicate descriptor is active/visible/hit-tested; GUI input registration and visible EventChannelBtn-to-`CTRLobbyUI::onButtonClick` callback; row-click callback binding the catalogue entry to TypeID47 factory/slot +0x90; installed Client resolution of mixed-case resource paths.
- **Main_Frame caveat:** Research now contains `gui/framebase/main_frame.gui` (Blob `671a7fe8...`), but decoded bytes contain no `SubLobbyFrame`, `SubLobby` or `EventChannelBtn` ASCII/UTF-16LE names. The executable resolves those names against Main_Frame. This is a resource/client revision or runtime-tree discrepancy, not proof that the live lookup fails. Obtain the installed package or same-session resolver/tree capture.
- Separate `lobby.gui` EventChannelBtn controls and `GoToPark_169` Park controls remain different controls.

Full byte offsets and provenance: [R188607_Lobby_Channel_Selector_Descriptor_Crosscheck.md](R188607_Lobby_Channel_Selector_Descriptor_Crosscheck.md). Parameter ledger: [R188607_Lobby_Channel_Selector_Configurable_Parameters.md](R188607_Lobby_Channel_Selector_Configurable_Parameters.md) §11.

### 37.3 Next discriminator

Capture one R188607 session from Lobby initialization through EventChannelBtn click: Main_Frame resource resolver result; `SubLobbyFrame` then `EventChannelBtn` child lookup; hit-tested control identity versus `CTRLobbyUI+0xEC8`; GUI input/callback owner and command/vector; LobbyChannelDlgEvent resolver result and child-context `+0x10`; descriptor-loader record count; and selected `2025Atelier` control TypeID/factory handoff. Correlate TypeID47 preflight setting map, PartyType 148/149 and raw2170 command4 in the same session. Do not force configuration or invent a Server ACK.

No Server handler, opcode table, ACK serializer, DB transaction, LOGIN_OK field or runtime configuration changed. No build, DB runtime test or live Client test was performed.

## 38. Superseded — previous TypeID numeric-key inference withdrawn

The prior §38 claim that parser regex capture 3 is converted with `atoi` and that `EVENT_CHANNEL_TYPE=47` is a numeric native tree key was incorrect. It conflated the string-handling result record at `+0x48` with separate numeric result records at `+0x60` and `+0x78`. The corrected disassembly is recorded in §40 and [EventChannelListInfo Native Parser Trace](R188607_EventChannelListInfo_Native_Parser_Trace.md) §§3–5. Do not use the old §38 numeric-index conclusion.

## 39. 2026-12-26 — Split legacy CompetitionEvent callbacks from raw2184 nested dispatch

The virtual-consumer analysis refines §38:
- Slot `+0x168` is called by Client routine `0x141622080`, whose diagnostic strings explicitly say `onRecvCompetitionEventPointGatheringRankAck` and report two vector sizes. It uses global object `0x142B40AD0` subobject `+0x30`. This is a RankAck-named CompetitionEvent callback path; exact outer wire ID/registration is still unproven.
- The adjacent legacy `TeamPointAck` routine at `0x141622030` uses a different receiver root (`0x14123C030` result + `0x2D00` + `0x30`) and slot `+0x160`. R188607 opcode table explicitly maps TeamPoint ACK raw426/logical1632 and request raw1132/logical1826; Server `Handle_TeamPointGathering` sends that ACK. Do not reuse raw426/logical1632 for raw2184.
- Slot `+0xD8` callsite belongs to `0x1416369F0`, which updates a keyed tree from 16-byte records (u16 key, dword value) before invoking the global object subobject +0x30 slot +0xD8. Its business semantic remains unidentified; do not call it selector sorting or rank data without its caller/producer.
- raw2184 selectors use the independent connection-owned callback root `[r13+0x6618]` and slots `+0x3040..+0x3088` in the separately documented nested dispatcher. No matching edge from the named RankAck or +0xD8 routine into those selectors is established.

This supersedes §38's statement that both +0x168 and +0xD8 were wholly unnamed. The order-field `45` consumer, first-field `2025Atelier` binding/duplicate choice, selected-row → TypeID47 slot `+0x90`, exact RankAck wire registration, and +0xD8 producer remain open. Detailed callsites and legacy TeamPoint raw/logical mapping: [Raw2184 Protocol Deep Dive](R188607_PointGathering_Raw2184_Client_Protocol_Deep_Dive.md) §14.

## 40. 2026-12-26 — Corrected EventChannelListInfo result-record mapping

Disassembly correction to §§25/38 and selector parameter §11.4:

- The input regex at `0x141CD19C8` is `(.+?),(.+?),(.+?)`, but the parser invokes conversion/descriptor helpers `0x14008F9B0`, `0x1400D7BB0` and `0x14008F300` before it counts the downstream 0x18-byte record vector at `0x141058039`. The later vector indices are not proven to be raw regex capture indices.
- Result record index 3 (`+0x48`), when downstream count > 3, is copied/appended as string data via `0x14008ECB0` / `0x14002AFF0`; it is not the `atoi` path.
- Result record index 4 (`+0x60`), only when downstream count > 4, is converted by CRT `atoi` at instruction `0x141058248` (IAT `0x141C67320`) and provides the first native tree key. When count <= 4, the fallback object at `[rsp+0x120]` is used.
- Result record index 5 (`+0x78`), only when downstream count > 5, is converted by `atoi` at `0x14105858C` and provides the second native tree key. When count <= 5, the same fallback object is used.
- The producer/semantics of downstream records 3–5 are not mapped to CSV fields. For `2025Atelier,45,47`, third capture text is `47` and follows the downstream string path. Therefore **do not claim that EVENT_CHANNEL_TYPE 47 is either numeric tree key**.

This correction supersedes the prior numeric TypeID interpretation. Exact callsite and field proof: [EventChannelListInfo Native Parser Trace](R188607_EventChannelListInfo_Native_Parser_Trace.md) §§3–6. Next: trace the producer chain feeding the downstream vector (helpers `0x14008F9B0`, `0x1400D7BB0`, `0x14008F300`), identify the origin/domain of records `+0x60` / `+0x78`, and independently trace the consumer of order `45` and the first-field `2025Atelier` binding. Map those records to source columns only if a direct data-flow link supports it. Do not guess that they equal CSV order 45 or TypeID 47.


## 41. 2026-12-26 — EventChannelListInfo capture-to-tree mapping resolved

This supersedes the provisional §40 boundary. Helper `0x14008EBB0` maps logical match-result index `n` to absolute vector slot `n+2`; matcher `0x1400D7BB0` requests logical result0 and compares begin/end with the entire input line. Absolute slot2 is full match; slots3/4/5 are capture groups1/2/3.

For Research row `2025Atelier,45,47`: capture1 is the control-name string; capture2 `45` passes `atoi` at `0x141058248` and is inserted as first native-tree key; capture3 `47` passes `atoi` at `0x14105858C` and is inserted as second native-tree key. The source header calls capture3 `EVENT_CHANNEL_TYPE`.

Thus `EVENT_CHANNEL_TYPE=47` is proven as a numeric key in the second Client-side tree. It remains distinct from raw opcode47, PartyType148/149 and TeamIndex1=148. Still open: consumers/lookups of both trees; `2025Atelier`→active duplicate GUI descriptor; selected-row callback→TypeID47 factory/slot `+0x90`; visible EventChannelBtn callback registration; installed resource resolution.

Next investigate the tree consumers and name→GUI/row→factory edges; do not repeat the capture-offset analysis.


## 42. 2026-12-26 — Native EventChannelListInfo consumer and selected-name activation traced

This extends §41 after the capture-to-tree mapping was resolved. Research resource: TalesRunner-R188607-Server-Research/main revision b3d8e191e06aadc5932c1b74cd3066180571bceb; row 2025Atelier,45,47. Exact Client EXE SHA-256 remains 9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4.

### 42.1 Parser produces a sorted vector, not one undifferentiated tree

- Temporary stack order tree [rsp+0xE0]: 0x50-byte nodes keyed by CSV order (capture2). Payload carries TypeID + control-name string.
- Parser flattens that tree in ascending order into a vector at catalogue object +0x40/+0x48, record stride 0x28: DWORD TypeID at +0x00, std::string name at +0x08.
- Persistent TypeID-keyed tree is separately rooted at parser state/outer catalogue +0x58, with 0x48-byte nodes keyed by TypeID. Destructor 0x141058A30 tears down the vector strings and this persistent tree separately.
- For 2025Atelier,45,47, 45 sorts the row; 47 is the TypeID; vector payload is {47, "2025Atelier"}.

### 42.2 EventChannelBtn child builder consumes the vector

EventChannelBtn branch invokes 0x1410620D0 at 0x141243039 using RCX=[CTRLobbyUI+0x2C80], EDX=1. Builder entry:
- child root context +0x10 must be non-null (0x141062115), otherwise it returns before processing rows;
- catalogue pointer is context +0x18;
- vector begin/end are catalogue +0x40/+0x48, stride 0x28;
- row name is found under the child root through 0x1416D6E10 at 0x1410621BE;
- TypeID is checked by 0x141058C50 at 0x1410621E3;
- if accepted, factory 0x141059330 is called at 0x1410622D1.

### 42.3 Name association map and selected-name second phase

- Builder creates a name-keyed child-context map rooted at context +0x20. Insert helper 0x141063960 is called at 0x14106235F; its 0x70-byte node stores name key +0x20, TypeID +0x40, GUI pointer +0x48, and copied name +0x50. It returns an existing node for equal name keys; this is not GUI callback registration.
- With EventChannelBtn's EDX=1, the builder then executes its selected-name phase. It compares the current selected name in child-context state +0x40 against name-map keys, clears an old selected control when applicable (0x1416D4610(false) at 0x14106246F), and copies a matching {TypeID, control, name} tuple through helper 0x141062ED0 into context +0x30.
- It calls TypeID dispatcher 0x141059540 at 0x141062651. If AL=1, it calls 0x1416D4610(true) on the matched control and stores selected TypeID/control pointer at context +0x30/+0x38.

The code proves catalogue vector → child GUI-name resolution → preflight → custom-control factory → name-key association map → selected-name match → TypeID dispatcher → control-state/selection update.

### 42.4 What remains unproven

- No current callsite has yet been tied to the writer/producer of selected-name string childContext +0x40.
- No evidence yet identifies which duplicate 2025Atelier descriptor is actually hit-tested or which GUI event/command writes that selected-name string.
- Name-map insert 0x141063960 is not callback registration; TypeID dispatcher 0x141059540 is not the mouse callback; control setter 0x1416D4610 is not event registration.
- The dispatcher's TypeID-keyed lookup is not assumed to be the same RB tree as the parser's persistent TypeID/name tree at catalogue +0x58 without a direct pointer/data-flow proof.
- Installed resource resolution, visible EventChannelBtn click registration, and live Client behavior remain separate runtime proof boundaries.

**Next G01 step:** xref every read/write of child-context +0x40 and isolate its writer; then trace the GUI event that selects the 2025Atelier name, keeping static name-map construction and TypeID dispatch separate from mouse callback registration. Do not repeat the already-resolved regex mapping, parser storage layout, or Main_Frame root identity.


## 43. 2026-12-27 — Randomized-slot selector state and dual Event Channel activation routes

This section corrects the provisional random-pool/time-bucket interpretation and separates the state-refresh route from the visible row-input route. Client EXE SHA-256: `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`.

### 43.1 Setter/getter semantics corrected

The process-wide manager is returned by `0x140C9C520), global object `0x142B104A0). `0x140CA0C50` writes the first current-value store at array pointer `+0x80); `0x140CA0E90` reads it. `0x140CA0D40` / `0x140CA0E20` are the distinct second store at array pointer `+0x68).

The setters call PRNG `0x1419FFE40`, multiply normalized output by 10, choose slot 0–9 and encode the selected slot in the corresponding index triple. The getter does not call PRNG: it decodes the saved slot index and reads that exact record. Thus the arrays are not ten candidate channels; the randomization changes the **storage location on each write**. It is not a time bucket or random channel picker. Business names for the two stores remain unknown.

### 43.2 TypeID47 selector-code feedback

The TypeID47 switch case in `0x141059540` begins at `0x141059CD0` and, after its UI-manager guard, writes:
- `EDX=0x55` to first store through `0x140CA0C50` at `0x141059CEB`;
- `EDX=0x147` to second store through `0x140CA0D40` at `0x141059CF8`.

The first stored value is read by Lobby refresh method `0x14123F480` through `0x140CA0E90` at `0x14123F541`. Selector code `0x55` routes to Event Channel state-9 branch `0x14123F81E). That branch invokes child builder `0x1410620D0` with EDX=0 at `0x14123F886), then reads the stored code again and calls `0x141062F70` at `0x14123F8A5`. The resolver's code-to-TypeID table maps `0x55` to 47; it searches persistent catalogue tree `+0x58) and activates the mapped child TypeID/control.

Other observed state-9 codes are `0x0B,0x0D,0x15,0x16,0x17,0x19,0x1E,0x1F,0x20,0x3B`, mapping to other TypeIDs. This is an internal state-code domain, not a wire opcode or PartyType.

### 43.3 Separate the two UI paths

**EventChannelBtn click:** `CTRLobbyUI::onButtonClick` calls child builder `0x1410620D0` at `0x141243039` with EDX=1. This invokes its selected-name second phase using child-context `+0x40). Its writer and actual GUI input registration remain unresolved.

**Lobby state refresh:** `0x14123F480` reads the manager's stored code; for code `0x55` it enters state-9 branch, shows the preloaded child, calls the builder with EDX=0, then uses `0x141062F70` to resolve the stored code directly against the persistent TypeID tree. This is not a row click and does not identify the selected-name `+0x40) writer.

An independent code-`0x55` writer also exists at `0x14162007B` in function `0x14161FB00`; its event/business meaning is still unknown. The second store value `0x147) has not been assigned a semantic label.

### 43.4 Active next proof target

Do not repeat parser mapping, tree consumer or PRNG/time-bucket analysis. Resume at:
1. writer/callers of child selected-name `+0x40);
2. concrete GUI row event/command to `2025Atelier` control identity;
3. visible parent EventChannelBtn input callback registration;
4. installed LobbyChannelDlgEvent/Main_Frame resource resolver outputs and active duplicate descriptor.
Keep the TypeID47 manager feedback route as a separate Lobby state-refresh path. No Server protocol/ACK/DB/PartyType/LOGIN_OK change, no build, and no live Client test.


## 44. 2026-12-27 — Event_ selector command reaches the child name-map selection helper

Exact Client executable: `trgame_unpacked(1).exe`, SHA-256 `9b7526b6b2bc49864e47cada8111c84923b9246c8d8dff4382358b241713057a4`. The Library binary was materialized and re-hashed before disassembly; the SHA matches the previously established R188607 Client identity.

### 44.1 A second, dynamic route inside CTRLobbyUI::onButtonClick

The EventChannelBtn entry branch and the selector-row route are separate branches of the same primary Lobby click handler:

- EventChannelBtn exact-name branch compares the incoming name with the literal at `0x141EFA650` and calls child builder `0x1410620D0` at `0x141243039` with EDX=1.
- A later branch constructs the six-byte literal `Event_` from VA `0x141CDF044` at `0x1412430D4`.
- It calls `0x141920F10` at `0x141243102` to compare the beginning of the incoming control-name string against that six-byte prefix. The helper compares the prefix length and bytes; it is a prefix test, not a requirement that the complete input equal only `Event_`.
- When the prefix matches, the handler obtains the incoming string length, subtracts six and copies the suffix beginning at input+6. It then calls `0x1410629C0` at `0x14124322C`, passing the child selector context at `[CTRLobbyUI+0x2C80]` and the suffix string.
- Therefore the primary Lobby handler contains a static route of the form `Event_<suffix>` → child name-map selection helper. This is distinct from EventChannelBtn opening the child page.

This proves the native handler's dynamic naming contract. It does **not** yet prove that the Research descriptor named `2025Atelier` generates or registers the incoming callback/control identifier `Event_2025Atelier`; that GUI-to-command binding remains a separate edge.

### 44.2 The shared name-map selection helper

Disassembly of `0x1410629C0–0x141062EC5` confirms the following:

1. The helper receives the child context in RCX and the selected name string in RDX.
2. It clears the previous selected GUI control when one is present, then resets child-context selected result fields `+0x30/+0x38`.
3. It clears the string object at child-context `+0x40`. The incoming name is held in the function argument and used for the map search; this function body does not store that incoming name into `+0x40`. Accordingly, do not identify this helper as the writer of `+0x40`.
4. It searches the name-keyed map rooted at child-context `+0x20`. The matched node supplies TypeID at node `+0x40` and GUI-control pointer at node `+0x48`.
5. It calls TypeID dispatcher `0x141059540` with the matched TypeID. If the dispatcher returns AL=1, it calls `0x1416D4610(true)` on the matched GUI control and stores the active TypeID/control pair at child-context `+0x30/+0x38`.

This closes the static name → child map → TypeID dispatcher → selected-control state transition. It does not prove that a live mouse click generated the input string.

### 44.3 CTREventModeChannelUI virtual callback candidate

A second route into the same helper was identified:

- The vtable installed by constructor `0x141061B20` begins at `0x141ED54B0`; its Complete Object Locator is `0x142666370`.
- The associated TypeDescriptor resolves to RTTI `.?AVCTREventModeChannelUI@@`.
- Vtable slot `+0x28` points to `0x141062F10`.
- Method `0x141062F10` receives a control/event argument, calls `0x1416D6750`, obtains the resolved object's name string at `+0x60`, and tail-calls `0x1410629C0` with the CTREventModeChannelUI context and that name.

Thus the Client has a class-identified virtual callback method that converts a resolved GUI control's name into the same child name-map selection operation. Its concrete registration/invocation for either duplicate `2025Atelier` descriptor is not yet proven. Do not merge this virtual method with the separate root `Event_` prefix branch until a direct registration or runtime instance edge is found.

### 44.4 Corrected proof boundary and next work

| Edge | Status |
|---|---|
| EventChannelBtn exact-name branch → builder EDX=1 | Static proof |
| Root `Event_` prefix route → suffix extraction → `0x1410629C0` | Static proof |
| `0x1410629C0` name-map lookup → TypeID dispatcher → selected-control state | Static proof |
| CTREventModeChannelUI RTTI and vtable slot +0x28 → same helper | Static proof |
| `2025Atelier` descriptor → generated `Event_2025Atelier` callback/control identifier | Not proven |
| CTREventModeChannelUI callback method registered on the active selector row | Not proven |
| Which of the two duplicate `2025Atelier` descriptors is loaded/hit-tested | Not proven |
| Visible EventChannelBtn ImageButton → primary Lobby callback registration | Not proven |
| Installed resource resolver output / live Client behavior | Not proven |

The earlier task to find a writer of child-context `+0x40` remains open, but it is no longer a valid substitute for the direct row-selection path: the root `Event_` route passes the suffix directly to the name-map helper, and the helper clears rather than writes `+0x40`. Prioritize the missing GUI-to-command/virtual-callback registration and duplicate descriptor identity. Keep the parent EventChannelBtn registration and installed resource resolver as independent edges.

**Verification boundary:** static disassembly/RTTI only. No Server source, opcode, ACK, DB, PartyType, LOGIN_OK or runtime configuration changed. No tests, Windows build, deployed Server run, or live Client click test was performed.


### 44.5 Static binary regression check

Added `tools/tests/r188607_event_selector_name_dispatch_acceptance.js`. It parses the supplied PE32+ image, verifies the exact Client SHA-256, and checks the Event_ prefix/suffix callsites, name-map fields, TypeID/control-state calls, and RTTI/vtable edge. Run with:

```sh
node tools/tests/r188607_event_selector_name_dispatch_acceptance.js /path/to/trgame_unpacked.exe
```

Local execution against the re-materialized Library binary passed **29 checks**. This is a static binary/evidence regression test, not a live Client click test or Server acceptance test.


### 44.6 Parent creation and concrete Lobby resource-load callsite

The CTREventModeChannelUI instance is not merely inferred from a vtable table:
- Parent constructor path at `0x14122E845` allocates and initializes the child object, installs vtable `0x141ED54B0`, constructs its name-map and selected-name string fields, and stores the instance under the parent object at `+0x10`.
- Parent callsite `0x14122E8C2` calls child load method `0x141061BC0` with that instance.
- The load method references the exact resource path string at VA `0x141ED5480`: `gui\\lobby\\LobbyChannelDlgEvent.gui`.

This closes the static parent object creation → CTREventModeChannelUI instance → LobbyChannelDlgEvent GUI load call chain. It still does not prove that the resource resolver finds the file in the installed client package, nor that the loaded descriptor's duplicate `2025Atelier` entry is the hit-tested one.

The static acceptance script now checks this constructor/vtable/resource-load edge as well. It passed **34 checks** against the exact SHA-verified binary.

### 44.7 Resource provenance cross-reference

The exact Research resource identity remains the one recorded in selector parameter report §11.2: Research repository `main` revision `b3d8e191e06aadc5932c1b74cd3066180571bceb`, `gui/lobby/lobbychanneldlgevent.gui` Blob SHA `c6f99c6b7d252cec8d447a76006545c7e796928c`. The Client loader path uses mixed-case `gui\\lobby\\LobbyChannelDlgEvent.gui`; this static path/resource-name match does not establish that the Research blob is the installed package copy. The two serialized `2025Atelier` records and their duplicate-choice uncertainty remain as documented in selector parameter report §11.1.


### 44.8 Root EventChannelBtn and selector descriptor resource crosswalk

Research `main` revision `b3d8e191e06aadc5932c1b74cd3066180571bceb` provides both GUI assets:

- Root `gui/lobby/lobby.gui`, Blob SHA `e953f3c82345410055149b2c73b13e2387805e8d`, 97,865 bytes: two exact `ImageButton / EventChannelBtn` records at name offsets 2,363 and 51,103. A third literal at 61,477 belongs to sprite filename `1024_EventChannelBtn02.png`, not a control record.
- Child `gui/lobby/lobbychanneldlgevent.gui`, Blob SHA `c6f99c6b7d252cec8d447a76006545c7e796928c`, 33,946 bytes: two exact `ImageButton / 2025Atelier` records at name offsets 19,207 and 33,651. Both use the `1024_channelbtn06.png` image family.

This closes the earlier Research-resource availability gap for the root control name and confirms duplicate records on both sides of the handoff.

**Still unproven:** which duplicate is instantiated/visible/hit-tested; whether Research main is the installed Client package copy; whether native lookup `0x14123CCB4` resolves to either specific root record; and whether either root/row ImageButton is registered to `CTRLobbyUI::onButtonClick` or CTREventModeChannelUI slot +0x28. No explicit script/command callback token was found in the inspected serialized strings; that absence does not prove there is no runtime binding.

Static resource acceptance script: `tools/tests/r188607_lobby_eventchannel_resource_acceptance.js`. It validates exact Git blob IDs and record type/name offsets. No live Client click test.


### 44.9 Root EventChannelBtn: control lookup, shared listener contract and click branch

The exact R188607 Client EXE SHA-256 remains `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`.

**Resource → CTRLobbyUI control pointer**
- The Research root resource `gui/lobby/lobby.gui` (revision `b3d8e191e06aadc5932c1b74cd3066180571bceb`, Blob `e953f3c82345410055149b2c73b13e2387805e8d`) contains two serialized `ImageButton / EventChannelBtn` records at name offsets 2,363 and 51,103.
- Native string `SubLobbyFrame/EventChannelBtn` is at VA `0x141EFA3C0`; simple command name `EventChannelBtn` is at `0x141EFA650`.
- RTTI confirms the primary `CTRLobbyUI` vtable address point at `0x141EFB498` (COL at `0x141EFB490`, TypeDescriptor `.?AVCTRLobbyUI@@`). Slot `+0x28` is `CTRLobbyUI::onButtonClick` at `0x141242760`; slot `+0x80` is the Lobby control lookup method at `0x14123C0A0`.
- The lookup method constructs the exact path, calls `0x1416D72A0` at `0x14123CCCF`, and stores the returned control pointer at `[CTRLobbyUI+0xEC8]` at `0x14123CCD4`.

**Shared GUI event listener contract**
- Generic broadcaster `0x140031440` reads listener-vector begin/end at object offsets `+0x170/+0x178`, iterates the listener pointers, and calls `[listener.vtable+0x28]` at `0x14003147C`.
- Both `CTRLobbyUI` and `CTREventModeChannelUI` implement this same slot: `CTRLobbyUI+0x28 → 0x141242760`; `CTREventModeChannelUI+0x28 → 0x141062F10`.
- This proves the native callback implementations satisfy the same generic listener ABI. The exact writer that inserts the `CTRLobbyUI` instance into the specific `EventChannelBtn` control's listener vector is still not proven; do not call this a live click test.

**EventChannelBtn click behavior**
- `CTRLobbyUI::onButtonClick` compares the incoming command name against the 15-byte `EventChannelBtn` string.
- Native gate: if `[CTRLobbyUI+0xF40] == 9`, execution branches to the common exit at `0x141243B46` before opening the selector. The semantic label for state 9 is not established.
- Otherwise it invokes overlay cleanup `0x141244960`, calls wrapper state `2` via `0x14122EA70` on `CTRLobbyUI+0x2C70`, then calls child selector builder `0x1410620D0` with mode `1` when `CTRLobbyUI+0x2C80` is non-null.
- This is distinct from the `Event_` prefix branch, which strips six bytes and dispatches a suffix to `0x1410629C0`. Do not conflate the generic prefix route with the exact `EventChannelBtn` branch.

The expanded static regression script now checks the CTRLobbyUI RTTI/vtable, root control path lookup, shared listener slot, state gate and child selector activation. It passes 59 assertions against the exact Client binary. Live GUI dispatch and the specific listener-vector insertion remain open.


## 45. 2026-12-27 — PPVer2 ActiveIndex, PGNum row selection and Atelier Lottery resource flow

### Research provenance

- Research main revision: b3d8e191e06aadc5932c1b74cd3066180571bceb.
- PPVer2 data: script/eventchannel/eventchannelppver2data.data, blob 554b99e1cdf11ab114a4cb92739d4beb857b9578, 1,034 bytes, UTF-16LE.
- StepReward table: script/content/pointgathering/essenpointgathering_stepreward.txt, blob 983e19c83c04045d595c5dd2d9f76e038ca545b7, 17,396 bytes, UTF-16LE.
- Atelier lobby GUI: gui3/2025_atelier/lobby/2025_atelier_lobby.gui, blob 5282d6ebec169a4de6b76452642d3c81837b2216, 16,238 bytes.
- Lottery child GUI resources: ItemLotteryLvBtnDlg blob 57fcca8ae444b11812e8ff97a19ac6113d499cbf (2,440 bytes); ItemLotteryBase blob baeb44e4c516c63ecd04a13de4acd08bbaea29c3 (23,858 bytes).

### Native parser: ActiveIndex -> selected record -> object fields

- RTTI owner: CTREventChannel_PPVer2MainDlg, TypeDescriptor string VA 0x142928C30.
- Parent constructor callsite 0x14016C2ED invokes loader 0x1402289A0; the subsequent initialization callsite 0x14016C2F5 invokes 0x140227E60.
- Loader path is script/EventChannel/EventChannelPPVer2Data.data at VA 0x141CE5DD8; it is passed to the generic loader at 0x140228A6F.
- ActiveIndex key lookup at 0x140228ADE and string conversion at 0x140228AEA produce string "3". The second lookup at 0x140228B17 uses that value as the top-level record key. This closes the ActiveIndex selection path rather than merely observing a matching number in the file.
- Selected record GuiPrefix is read at 0x140228B5B/0x140228B67 and stored at owner +0xB8 by helper 0x14002F910 at 0x140228B77. HarvestType, PuzzleKind and PGNum are stored at +0xD8, +0xDC and +0xE0 (stores 0x140228BE8, 0x140228C0D and 0x140228C32).
- Active record 3 values: GuiPrefix gui3/2025_Atelier/Lobby/2025_Atelier_; HarvestType 386; PuzzleKind 37; PGNum 87.

### PGNum is a StepReward fdPGNum selector, not a count

- Method 0x140227E60 reads script/Content/pointgathering/EssenPointGathering_StepReward.txt (string VA 0x141CE4920), parses the table rows and converts the first field to an integer.
- It compares the parsed first field with owner +0xE0 at 0x1402284AA. Equality branches to matching-row processing at 0x1402284FD. The Research header identifies the first field as fdPGNum.
- PGNum 87 therefore selects these 11 rows: (fdPoint, fdRewardGroupID) = (50,12345), (100,12346), (150,12347), (200,12348), (250,12349), (300,12350), (350,12351), (400,12352), (450,12353), (500,12354), (600,12355).
- This corrects any interpretation of PGNum as a row count. Reward-group IDs are not ItemNums or proof of a user claim/award transaction.

### LotteryBtn resource chain

- Native control-name dispatcher compares LotteryBtn (string VA 0x141CD9BE8) and calls PPVer2 method 0x1402248C0 at 0x14016F8DB.
- Research Atelier Lobby GUI contains two LotteryBtn records (byte offsets 10,061 and 15,923); which duplicate is active remains unknown.
- Method 0x1402248C0 consumes owner GuiPrefix +0xB8 and constructs ItemLotteryLvBtnDlg.gui and ItemLotteryBase.gui paths, then calls resource resolver 0x1400C46F0 at 0x1402249E1 and 0x140222991.
- Both child resources exist in Research and their root names match the constructed suffixes: 2025_Atelier_ItemLotteryLvBtnDlg and 2025_Atelier_ItemLotteryBase.
- This closes the PPVer2 dynamic prefix -> Lottery child-resource path, but not installed package resolution or live resource loading.

### Corrected attribution and remaining boundary

- Native path string at VA 0x141CD9908 is the specific SylinderDlg resource path, not the GuiPrefix key. The actual GuiPrefix parser key is at VA 0x141CE5230 and is consumed in loader 0x1402289A0.
- Mission child DailyMission remains a separate loader 0x140213AD0 with ActiveIndex 6 / PGNum 82 / PuzzleKind 33. Do not substitute PPVer2 parent PGNum 87 for Mission PGNum 82.
- HarvestType 386 and PuzzleKind 37 are stored and passed downstream, but their enum semantics and Server mapping are not proven. Do not map them to TypeID, PartyType or opcode values.
- EventChannelBtn listener-vector registration and selector-row selected-name -> TypeID47 handoff remain open. Do not repeat the PPVer2 parser work; resume from those exact callback edges.
- No Server code, opcode, ACK, DB or runtime config was changed. No Windows build or live Client/DB test was performed.

Detailed parameter ledger: R188607_EventChannelPPVer2_Configurable_Parameters.md. PointGathering cross-reference: R188607_PointGathering_Configurable_Parameters.md §17.


## 46. 2026-12-27 — Separate GUI named-control callbacks from the button event-source listener vector

Client executable SHA-256: `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`.

### A. The generic button event-source broadcaster

- The call at `0x140031440` receives an event-source object in RCX, reads its listener-vector begin/end from `+0x170/+0x178`, iterates pointer-sized entries, and invokes each listener's vtable slot `+0x28` at `0x14003147C`.
- Lobby input dispatch at `0x14100DD1A` checks a child `CGUIControl` pointer at parent `+0x60), tests child `+0x338), adds `0x460` to the child pointer and calls `0x140031440`. The same pattern occurs for sibling child pointers at parent offsets `+0x68`, `+0x70` and `+0x78` at callsites `0x14100DD3F`, `0x14100DD64` and `0x14100DD89`.
- Therefore the input path uses a distinct event-source subobject at `CGUIControl+0x460`; the broadcaster's `+0x170/+0x178` vector is not the same storage as the named-control callback vector below.
- A second broadcaster, `0x140031B04`, reads that same `+0x170/+0x178` vector but calls listener vtable slot `+0x10` at `0x140031B3C`; it then invokes another optional object at source `+0x40) through slot `+0x10` and updates a state byte at `+0x148`. This is another dispatch path, not the vector insertion writer.
- Neither `0x140031440` nor `0x140031B04` appends/registers listeners. Their bodies only enumerate and invoke existing entries.

### B. A separate named-control callback list on CGUIControl

- Lobby helper `0x1412480A0` resolves a control by name through `0x1416D6C70), then appends a 0x40-byte callable record to the target control's separate vector at `+0x1E0) (begin `+0x1E0), end `+0x1E8), capacity `+0x1F0)). It delegates the append/copy to `0x1416D9F80`.
- `0x1416D9F80` copies the callable record, manages the shared-function object stored at record `+0x38), advances the end pointer by `0x40), and uses growth helper `0x1403C0260` when capacity is exhausted.
- Dispatcher `0x1416DA030` loops the `+0x1E0/+0x1E8` records in 0x40-byte steps and invokes the callable interface through vtable slot `+0x10) at `0x1416DA096`. This is not the event-source `+0x170/+0x178) listener vector; it has a different record stride and callable ABI.

### C. Confirmed CTRLobbyUI named-control bindings — bounded batch only

- `CTRLobbyUI` constructs the bound member-callable in the code path around `0x141246E50`; binder vtable address point `0x141EFAD00) is installed into the callable object. Its invocation implementation is vtable slot `+0x10), target `0x14014CF40`, which performs the bound-member call to `CTRLobbyUI::onButtonClick(CGUIControl*)`.
- Within this registration path, helper `0x1412480A0` binds the names `GoBuff` (string VA `0x141EFA8BC`), `GoEveryDay` (`0x141EFA8B0`), `GoItemLottery` (`0x141EFA8A0`) and `Close` (`0x141CCD500`). A nearby additional registration routine `0x141247170` binds `SkipBtn` (`0x141CE4858`) and `TutorialBtn_01` (`0x141EFAC40`).
- `EventChannelBtn` does not appear in the names wired by these inspected routines. This is a bounded negative result for this registration batch only; other registration paths remain possible.
- Consequently, this named-control callback evidence does **not** close `EventChannelBtn` → primary `CTRLobbyUI::onButtonClick` registration. Do not substitute the `+0x1E0) callable list for the event-source `+0x170/+0x178) listener vector.

### D. RTTI clue and exact unresolved edge

- The Client contains the RTTI name literal `.?AVCGUIButtonEventNotify@@` beginning at VA `0x142923918) (name bytes at `0x142923928`). This confirms the type name is present in the binary, but the candidate RTTI/vtable correlation examined so far does not establish which constructor creates the `CGUIControl+0x460` event source or which function appends its listener vector. Do not cite the RTTI literal alone as proof of a concrete event-notify instance.
- The exact insertion writer for the `CGUIControl+0x460` event-source vector remains unresolved for both the parent `EventChannelBtn` and the selector row `2025Atelier`.
- The child selector's separate `CTREventModeChannelUI::onButtonClick` slot `+0x28) and primary `CTRLobbyUI::onButtonClick` slot `+0x28) are still known callback implementations; their implementation slots do not, by themselves, prove either registration.
- The Research selector has two active serialized `2025Atelier` ImageButton descriptors; which instance receives the event remains unproven.

### E. Next G01 task

Trace the construction/attachment path that yields the event-source pointer `CGUIControl+0x460`, then find the code that mutates that object's begin/end vector at `+0x170/+0x178`. Work backwards from the `+0x460` subobject constructor/vtable and from all writes to the matching vector fields. Keep the separate named-control `+0x1E0) callback mechanism out of this path. After the actual registration owner is identified, correlate the specific `EventChannelBtn` and `2025Atelier` control instances with their respective listener entries.

**Verification boundary:** static PE disassembly and RTTI/string inspection only. No Server source, protocol, opcode, ACK, DB, runtime configuration or other profile changed. No Windows build, live Client input test, deployed Server test or DB runtime test was performed.


## 47. 2026-12-28 — CGUIButton CommandTarget dispatch and EventChannelBtn name resolution

### Evidence identity

- Target Client: R188607.
- Client executable SHA-256: `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`.
- Research snapshot: `Vaelith7K/TalesRunner-R188607-Server-Research`, main `b3d8e191e06aadc5932c1b74cd3066180571bceb`.
- Root Lobby resource: `gui/lobby/lobby.gui`, Blob `e953f3c82345410055149b2c73b13e2387805e8d`, two ImageButton records named `EventChannelBtn` (name offsets 2,363 and 51,103; record starts 2,348 and 51,088).

### A. CTRLobbyUI is a CCommandTarget through its base chain

- `CTRLobbyUI` constructor `0x14123B720` calls `IntTRUserInterface` constructor `0x141025540` at `0x14123B762`.
- `IntTRUserInterface` constructor enters `CTRCommonUIBase` constructor `0x1413E09B0` at `0x14102555A`.
- `CTRCommonUIBase` constructor enters `CCommandTarget` constructor `0x1419D1C50` at `0x1413E09CC`.
- The Lobby singleton storage address is `0x142B3DDD0`; the singleton construction path is not evidence that its generated command ID is a particular constant. Do not infer an ID from global construction order alone.

### B. CCommandTarget ID and target-pointer registration

- `CCommandTarget::CCommandTarget` obtains `CCommandManager` through `0x14022EB10` at `0x1419D1C6E`.
- If the free-slot pool is non-empty, it removes a slot through `0x140132FA0` at `0x1419D1C90`, increments that slot's generation value, and encodes the full ID as `(generation << 15) | slot` (sequence `0x1419D1C99–0x1419D1CC5`).
- It stores the generated ID at `CCommandTarget+0x08` (`0x1419D1CD0`) and calls registration helper `0x1419D2370` (`0x1419D1CE2`).
- Helper `0x1419D2370` masks the low 15 bits of the ID and stores the target pointer in the CCommandManager target-pointer vector rooted at `+0x40` (write at `0x1419D2526`). The vector is grown as needed. This is the target-object registry consumed by the GUIButton proxy below.
- CCommandManager initialization establishes a 0xFA0 (4,000) generation/slot table; each slot begins with its slot index and generation value 1 (loop around `0x1419D25F0–0x1419D2613`). The target ID generation/slot fields are not the Lobby GUI control ID.

### C. CGUIButton proxy validates button+0x208 and calls the target

Native proxy `0x1416ECA40`:

1. Obtains `CCommandManager` through `0x14022EB10` at `0x1416ECA58`.
2. Reads the button's 32-bit command ID from `CGUIButton+0x208` at `0x1416ECA5D`.
3. Extracts the low 15-bit slot at `0x1416ECA6F`, validates the full ID against the generation/ID table rooted at Manager `+0x18` at `0x1416ECA80`, and resolves the target pointer from Manager `+0x40` at `0x1416ECA8A`.
4. Copies the two 32-bit input wrappers into distinct stack temporaries: the GUIControlID and CCommandID. It calls the resolved target's virtual slot `+0x28` at `0x1416ECAAC`, with the addresses of those two temporaries in RDX/R8.
5. If the ID is invalid or the target pointer is absent, it resets `button+0x208` to the invalid sentinel and invokes the fallback route at `0x1416ECADA`.

This statically establishes the click-dispatch ABI: GUIButton command ID → CCommandManager target slot → target vtable `+0x28`, with GUIControlID and CCommandID delivered separately. It is not a live click test.

### D. Descriptor factory separates CCommandID from GUIControlID

- Generic GUI control descriptor handler `0x14002E520` reads the intermediate descriptor DWORD at `+0x08` and copies it into `CGUIButton+0x208` at `0x14002E95C–0x14002E95F`. This is the CCommandID field consumed by the proxy.
- The same handler separately reads intermediate descriptor DWORD at `+0x10` at `0x14002E96A`, obtains GUI Control Manager `0x141702710` (`0x14002E965`), and registers that value through `0x1416F31A0` (`0x14002E988`).
- Therefore descriptor `+0x08` (button CCommandID) and `+0x10` (GUIControlID) are separate values and separate registries. The code that transforms serialized `ImageButton` data into this intermediate descriptor, including the actual values for the two `EventChannelBtn` records, has not yet been connected.

### E. CTRLobbyUI receives the two IDs and resolves the actual control name

- `CTRLobbyUI::onButtonClick` is the primary Lobby target callback at `0x141242760` (vtable slot `+0x28`). Its entry preserves the two wrapper arguments separately: RDX (GUIControlID) and R8 (CCommandID).
- It validates the first argument through GUI Control Manager `0x141702710` at `0x1412427F6`, checks the Manager `+0x50` ID table at `0x14124280F–0x141242817`, then resolves the control node through Manager `+0x78` and takes the name string at node `+0x60` (`0x141242819–0x141242856`).
- It compares the resolved name against the exact `EventChannelBtn` literal at VA `0x141EFA650` (comparison callsite `0x141242FCC`).
- In the matching branch it tests Lobby state `[this+0xF40] == 9` at `0x141242FEA`; equality exits before selector activation. Otherwise it resets the state, clears overlay, calls wrapper mode 2 via `0x14122EA70`, and calls selector builder `0x1410620D0` with EDX=1 at `0x141243039` when child context `+0x2C80` exists.

This closes the native **target callback → GUIControlID → EventChannelBtn name → selector builder** route. It does not identify the actual target CCommandID assigned to the control or prove either duplicate descriptor's active runtime identity.

### F. allocCommandID / setCommandID named mapping is a separate unresolved link

- Script API `allocCommandID` is native method `0x1418A9CF0`; its registration name string is at `0x141F899F8`. It searches the CCommandManager name tree at `+0x78`; when the name is absent it increments Manager `+0x88` at `0x1418A9E25` and inserts the new name/value via `0x14191F940` at `0x1418A9E44`. Existing entries return the value stored at node `+0x40`.
- CCommandManager constructor initializes the Manager `+0x88` named-command counter to decimal 100,000 at `0x1419D2094`.
- Script API `setCommandID` is native method `0x1418B66F0`. It validates a GUIControlID in GUI Control Manager, then searches the CCommandManager name tree at `+0x78`, returning node `+0x40` at `0x1418B68DF`. Its diagnostic string is `setCommandID(%d, ) : cannot find gui control.` at VA `0x141F8BBD0`; the registered API name is a separate string in the binder table.
- These methods establish a name→numeric-value map and a GUIControlID-aware lookup API. **They do not by themselves prove that the returned node value is the generation-tagged CCommandTarget ID consumed by the GUIButton proxy.** The target pointer registry (Manager `+0x18/+0x40)) and name tree (Manager `+0x78`), including its separate counter at `+0x88`, must remain separate until a writer/consumer links them explicitly.
- The `setCommandID` body returns the name-tree value; the caller/script that supplies this result to the GUI descriptor/control and the exact `EventChannelBtn` invocation are not yet found in Research resources or the checked native call path.

### G. EventChannelBtn-specific proof boundary and next G01 trace

| Edge | Status |
|---|---|
| CTRLobbyUI inheritance from CCommandTarget | Confirmed by constructor calls |
| CTarget generation/slot ID and target-pointer registration | Confirmed |
| CGUIButton+0x208 → target validation → virtual slot +0x28 | Confirmed |
| Separate GUIControlID and CCommandID arguments | Confirmed |
| CTRLobbyUI GUIControlID → control name → EventChannelBtn branch | Confirmed |
| EventChannelBtn branch → selector child builder | Confirmed, subject to existing state-9 gate |
| Named command tree allocCommandID/setCommandID functions | Confirmed |
| Named-tree value ↔ generation-tagged CTarget ID equivalence | **Unproven** |
| Intermediate descriptor +0x08/+0x10 producer for serialized root ImageButton | **Unproven** |
| Actual CCommandID and GUIControlID values for the two EventChannelBtn records | **Unproven** |
| Which duplicate EventChannelBtn ImageButton is instantiated/hit-tested | **Unproven** |
| Actual setCommandID/allocCommandID caller binding EventChannelBtn to CTRLobbyUI | **Unproven** |
| Live R188607 GUI click/selector result | **Not tested** |

Next exact G01 work:
1. Trace the producer that constructs the intermediate descriptor consumed by `0x14002E520` from serialized `ImageButton` records, including where its `+0x08` and `+0x10` values originate.
2. Trace all writers/readers of CCommandManager name-tree node `+0x40` and the exact caller of `setCommandID`; prove or reject the link to generation-tagged target IDs rather than assuming the namespaces match.
3. Bind both runtime `EventChannelBtn` control instances (or determine which one is selected) to the actual target/control IDs; retain Main_Frame/SubLobbyFrame resource attachment as a separate unresolved edge.
4. Apply the same ID-domain/callback proof to `2025Atelier` row → `CTREventModeChannelUI` slot `+0x28` → TypeID47 handoff.

The previous §46 `CGUIControl+0x460` event-source vector and the named-control `+0x1E0` callable list remain distinct native mechanisms. They are not substitutes for the now-confirmed CGUIButton → CCommandTarget path. Keep §46 as historical evidence, but do not continue treating its unresolved vector writer as the only possible EventChannelBtn click registration.

**Verification:** new Node static binary test `tools/tests/r188607_commandtarget_button_dispatch_acceptance.js` passes **67 checks** against the exact SHA-verified Client executable. No live click or Server integration was performed. No Server source, opcode, ACK, DB, runtime configuration or profile changed.


## 48. 2026-12-28 — CCommandID subscription tree bridges command keys to CTarget recipients

### A. Two distinct GUIButton dispatch paths

The previous §47 traced the CGUIButton proxy at 0x1416ECA40. It first treats button+0x208 as a candidate generation/slot CCommandTarget ID. If valid, it resolves the target from CCommandManager+0x40 and invokes virtual slot +0x28 at 0x1416ECAAC. If direct target lookup fails, it resets the field to the invalid sentinel and calls fallback 0x1416D9780 at 0x1416ECADA.

Fallback 0x1416D9780 has two subpaths:
- If button flags include bit 0x20 and button+0x80 callback object exists, it invokes that object's vtable slot +0x78 with the two input wrappers.
- Otherwise it obtains CCommandManager, reads CCommandID, checks the default sentinel at 0x1428E4B7C, and for a non-sentinel value calls 0x1419D20B0 at 0x1416D97DD.

Do not merge the direct CTarget::onButtonClick route (virtual slot +0x28) with the named-command subscriber route (virtual slot +0x08).

### B. Subscription writer: CCommandID key to CTarget IDs

Function 0x1419D1D70 receives a target object in RCX and a pointer to a DWORD command ID in RDX:
- It obtains CCommandManager via 0x14022EB10 at 0x1419D1D86, reads the command key at [RDX] at 0x1419D1D8B, and selects the dispatch RB-tree rooted at Manager+0x58 at 0x1419D1D9D.
- It searches the tree via 0x1400F2A10 at 0x1419D1DAC. Existing nodes are keyed by command ID at node+0x1C; a new node stores the key at 0x1419D1EDC and is inserted through 0x14002A880 at 0x1419D1F05.
- It reads the subscriber's generation/slot CTarget ID from [target+0x08] at 0x1419D1E20 and appends that DWORD to the recipient vector carried by the command node (node data at +0x28). The ordinary append writes the DWORD at 0x1419D1F14 and advances vector end by four bytes at 0x1419D1F16. Growth is delegated to 0x1419D28F0 at 0x1419D1F28.

This establishes a real ID-domain bridge without equating the numbers: the command ID is the tree key, while the vector stores one or more independently generated CTarget IDs for subscribers.

### C. Command dispatcher: same CCommandID key to registered target callbacks

Function 0x1419D20B0 consumes a pointer to a CCommandID:
- It obtains the dispatch RB-tree from Manager+0x58 at 0x1419D2149 and compares the incoming command ID against each tree node key at +0x20 (comparison at 0x1419D2160).
- On a match it obtains the recipient vector at node+0x28 at 0x1419D2196, then reads each 32-bit CTarget ID at 0x1419D21B8.
- It extracts the low 15-bit slot, verifies the full generation value against Manager+0x18, resolves the object pointer from Manager+0x40, and calls each recipient's virtual slot +0x08 at 0x1419D21FF, passing the original CCommandID value.

Because the GUIButton fallback calls this dispatcher with the button's CCommandID wrapper, the relationship between named-command IDs in Manager+0x78 (allocCommandID/setCommandID) and the subscriber tree at Manager+0x58 is now proven: the name-tree result is a command key; the dispatch tree maps that key to registered CTarget recipients. The command key is not itself the recipient's generation/slot ID.

### D. Other native subscription callers are not EventChannelBtn evidence

- 0x1410E7F8F registers command key 0x385 on its current target object. The class identity and relation to Lobby controls are not established here.
- CTRGameApplication construction at 0x141918900 registers several command keys on its CTarget base subobject at this+0xA8, including 0x385, 0x3E9, 0x3EA, 0x3EC, 0x3EB, 0x3F4, 0x3F7, 0x8B6, 0x3F3, 0xBB9 and 0x3FE. These are examples only; do not label any of them EventChannelBtn.

### E. Corrected EventChannelBtn proof boundary

| Edge | Status |
|---|---|
| CCommandTarget generation ID to Manager target-pointer table | Confirmed |
| CCommandID to Manager+0x58 subscriber list of CTarget IDs | Confirmed |
| Button fallback CCommandID to subscriber dispatcher to target vtable+0x08 | Confirmed |
| Button direct valid target ID to target vtable+0x28 | Confirmed |
| allocCommandID/setCommandID name mapping to fallback command-key namespace | Confirmed at general mechanism level |
| Which path the actual EventChannelBtn descriptor uses | Unproven |
| Intermediate descriptor +0x08 source and exact button CCommandID value | Unproven |
| Intermediate descriptor +0x10 source and exact GUIControlID value | Unproven |
| Exact EventChannelBtn control instance to CTRLobbyUI direct target mapping | Unproven |
| Named-command subscription specifically connecting EventChannelBtn to CTRLobbyUI | Not found / unproven |
| Duplicate EventChannelBtn descriptor runtime selection | Unproven |

This refines §47's earlier “numeric equivalence unproven” wording: equality is not expected or required. The correct relationship is the Manager+0x58 subscription tree, whose key is CCommandID and whose recipient vector contains generation-tagged CTarget IDs. The general bridge is now confirmed; the EventChannelBtn-specific value and route remain open.

### F. Next G01 trace

1. Trace the GUI serialization reader/factory input that supplies the intermediate descriptor consumed by 0x14002E520; source the separate +0x08 CCommandID and +0x10 GUIControlID fields.
2. Trace where the direct CTarget ID or fallback command key is assigned to CGUIButton+0x208 for the runtime SubLobbyFrame/EventChannelBtn instance. Keep the two duplicate Research resource records (name offsets 2,363 and 51,103) distinct until runtime selection is proved.
3. Trace the corresponding 2025Atelier row route independently; it may use CTREventModeChannelUI slot+0x28 or a generic command subscription, but neither is inferred from shared ABI alone.
4. Do not reuse IDs from the unrelated CTRGameApplication subscription batch or infer a numeric EventChannelBtn value from the command-tree counter.

Verification: tools/tests/r188607_commandtarget_button_dispatch_acceptance.js passes 92 checks against the exact SHA-verified Client binary. Static binary only; no live click, Windows build, Server runtime or DB test. No Server source, opcode, ACK, DB, config or profile change.


## 49. 2026-12-28 — GUI control factory field provenance: generated GUIControlID output versus inherited dispatch value

### A. Factory callback and UI-load context

The native GUI-control creation callback at 0x14002E520 receives its context in RCX and preserves it in RSI (0x14002E569). Before constructing the control it invokes the context object's virtual slot +0x90 at 0x14002E57F. It then calls 0x1413E1CA0 at 0x14002E87B, passing a temporary load context, the resource descriptor/path and an output structure; this helper is in the CTRUserInterface::loadGUI path (diagnostic string "CTRUserInterface::loadGUI failed! %s" at VA 0x141F1B0A8).

The helper returns a newly resolved/created GUI control pointer in RAX, which the caller stores in RBX. The following field operations are on that returned control and the original UI-load context; do not describe both values as fields read directly from the serialized .gui record.

### B. context+0x10 is an output generated from the created control

- At 0x14002E927, the factory reads the new control's DWORD at CGUIControl+0x50.
- At 0x14002E92A, it writes that value into the factory/UI context at context+0x10.
- It obtains the GUI Control Manager at 0x14002E965, re-reads context+0x10 at 0x14002E96A, compares it with the invalid/default sentinel at 0x14002E971, and registers it via 0x1416F31A0 at 0x14002E988.

Correction to the earlier provisional boundary: context+0x10 is not established as a raw ControlID attribute from the serialized ImageButton. The observed producer is the newly created CGUIControl+0x50; the factory writes that generated/current GUIControlID back into the context before registration.

### C. context+0x08 is an existing value copied to every created GUIButton

- At 0x14002E95C, the callback reads the pre-existing DWORD at context+0x08.
- At 0x14002E95F, it copies that value into the new button's CGUIButton+0x208.
- The control's own generated GUIControlID at control+0x50 is a separate value and is not the source of button+0x208.

This narrows the remaining question: identify who owns the context passed as RCX and who populated its +0x08 before the GUI control is created. The field is a pre-existing dispatch value; it is not proven to come from the serialized ImageButton bytes.

### D. Conditional connection to CCommandTarget and direct Lobby dispatch

Independent native evidence establishes:
- CCommandTarget::CCommandTarget writes its generation/slot ID to target+0x08 and registers the target pointer in CCommandManager.
- CTRLobbyUI construction enters CCommandTarget through IntTRUserInterface → CTRCommonUIBase; the target base is constructed at offset zero of the Lobby object.
- If the GUI factory's context is the owning CTRLobbyUI instance, then context+0x08 is that object's generated CTarget ID. The factory would consequently put the Lobby target ID in each child button's +0x208; the CGUIButton proxy would validate it through the direct-target table and invoke target virtual slot +0x28, which is CTRLobbyUI::onButtonClick at 0x141242760.
- The base CTRUserInterface vtable slot +0x90 resolves to 0x1413E1AB0; the CTRLobbyUI vtable slot +0x90 (table address 0x141EFB528) resolves to Lobby override 0x141246C30. The virtual call at 0x14002E57F is therefore dynamically dispatched and can distinguish the actual UI owner.

Proof boundary: this is a strong direct-target explanation for the common UI-load path, but the exact dynamic owner object at the specific gui/lobby/lobby.gui load and its context+0x08 value have not yet been correlated to the two EventChannelBtn records. Do not label the button's runtime value as the CTRLobbyUI CTarget ID until that last owner/callsite edge is closed. The fallback CCommandID/subscriber route in §48 remains a separate possibility if direct-target validation fails.

### E. Current interpretation of the two IDs

| Value | Confirmed producer/use | Not to be confused with |
|---|---|---|
| New control's CGUIControl+0x50 | Read at 0x14002E927; copied to context+0x10 and registered in GUI Control Manager | CTarget ID, CCommandID, Event Channel TypeID47 |
| Existing context+0x08 | Read at 0x14002E95C; copied to CGUIButton+0x208 | The new control's GUIControlID at control+0x50 |
| CCommandTarget+0x08 | Generated generation/slot target ID, validated by button proxy's direct route | Named command-tree key at Manager+0x78 or TypeID47 |
| CCommandID | Used by GUIButton fallback and Manager+0x58 subscription tree | CTarget ID or GUIControlID |

### F. Next G01 action

1. Trace the exact CTRUserInterface::loadGUI call path for Lobby and determine the dynamic context object passed to the 0x14002E520 callback.
2. Prove whether that context is the CTRLobbyUI singleton (and thus whether context+0x08 equals its generated CTarget ID); correlate the produced value to CGUIButton+0x208.
3. Reconcile this direct route with the two serialized EventChannelBtn ImageButton records (root resource blob e953f3c82345410055149b2c73b13e2387805e8d, name offsets 2,363/51,103) and identify which instance is selected at runtime.
4. Keep the 2025Atelier row callback → CTREventModeChannelUI → TypeID47 path separate until its owner/control context is proven. Do not assume that its row uses the same parent or CTarget ID.

Verification: tools/tests/r188607_commandtarget_button_dispatch_acceptance.js passes 107 static checks against Client SHA-256 9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4. The new checks assert the factory's virtual +0x90 call, UI-load helper edge, control+0x50 → context+0x10, context+0x08 → button+0x208, Manager registration, and the distinct +0x90 vtable targets. No live click, Windows build, Server runtime or DB test. No Server code, opcode, ACK, DB, runtime config or profile changed.


## 50. 2026-12-28 — GUI resolver input versus control-factory owner context

### A. Exact Lobby GUI load callsites

The SHA-verified R188607 Client executable is:
`9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`.

The Lobby constructor at 0x14123C0A0 calls the generic GUI resolver 0x1413E1CA0 for both the main frame and Lobby resource:

- Main_Frame: 0x14123C226 loads the GUIControlID sentinel into the local DWORD at `[rbp-0x60]`; 0x14123C22F–0x14123C23B prepares R8=output, RDX=resource path and RCX=&local DWORD; 0x14123C23F calls 0x1413E1CA0. The returned root is stored at CTRLobbyUI+0x18 (0x14123C244).
- Lobby resource: 0x14123C4D6 reads the current Main_Frame root at CTRLobbyUI+0x18, then reads its +0x50 GUIControlID and stores it in the local DWORD at `[rbp-0x60]` (0x14123C4DA–0x14123C4DD). 0x14123C4E0–0x14123C4EC prepares output/path/local-ID arguments; 0x14123C4F0 calls 0x1413E1CA0. The returned Lobby root is stored at CTRLobbyUI+0xF90 (0x14123C4F5).

### B. The resolver's first argument is not the UI object

At 0x1413E1CCA–0x1413E1CD0, 0x1413E1CA0 preserves its three incoming arguments separately as RDI=output, RSI=resource path and RBX=the first context pointer. At 0x1413E1D1D–0x1413E1D27 it calls 0x1416EBC10 with RCX=&temporary parser context, RDX=path and R8=output. Therefore the resolver's RCX at the Lobby callsites is the local ControlID holder, not the CTRLobbyUI pointer.

This closes a potentially misleading inference: the 0x1413E1CA0 RCX argument cannot be used as proof that the generic ImageButton factory's `this` is CTRLobbyUI. The helper's local ID-holder context and the factory's own RCX/`this` are distinct call arguments in different routines.

### C. Control-factory context remains a separate dynamic object

The generic factory callback at 0x14002E520 preserves its own incoming RCX as RSI at 0x14002E569 and invokes that object's virtual slot+0x90 at 0x14002E57F. It separately calls 0x1413E1CA0 at 0x14002E87B for a nested GUI resource. After the child control is created, it copies the created control's +0x50 into factory context+0x10 (0x14002E927/0x14002E92A), and copies the pre-existing context+0x08 into CGUIButton+0x208 (0x14002E95C/0x14002E95F).

The two writes remain proven. The identity and lifetime of the factory's incoming RCX object at the specific `gui/lobby/lobby.gui` ImageButton creation remain unproven. Its +0x08 value must not yet be called the CTRLobbyUI CTarget ID. The dynamic vtable targets 0x141246C30 (CTRLobbyUI slot+0x90) and 0x1413E1AB0 (CTRUserInterface base slot+0x90) show that the virtual call can distinguish runtime types, but do not identify which type was passed at this exact callback.

### D. Regression coverage

Added `tools/tests/r188607_gui_factory_context_owner_boundary_acceptance.js`. It verifies the exact Client SHA, the two Lobby constructor resolver callsites and their local ControlID-holder argument shape, resolver forwarding into 0x1416EBC10, factory context preservation and virtual call, the distinct +0x08/+0x10 writes, and the base/Lobby vtable targets.

Result against the exact Client binary: **PASS 21 GUI factory/context-owner boundary checks**.

### E. Updated proof boundary and next action

Confirmed:
- Main_Frame and Lobby root load use a local ControlID holder as the resolver's first argument.
- Lobby root load derives that holder from Main_Frame root control+0x50.
- The generic factory callback has a separate incoming `this` object; context+0x08 is copied to button+0x208 and context+0x10 receives the created control's generated GUIControlID.
- Base and CTRLobbyUI virtual slot+0x90 implementations differ.

Still open:
1. Trace the actual call/registration path that invokes 0x14002E520 for ImageButton and identify the dynamic object passed in RCX.
2. Resolve that object's constructor/vtable and determine whether its +0x08 is a CTarget ID, a command ID or another factory dispatch value.
3. Correlate the resulting button+0x208 value and GUIControlID to both EventChannelBtn records and identify which duplicate is selected.
4. Keep the 2025Atelier row → CTREventModeChannelUI → TypeID47 trace independent.

No Server, handler, opcode map, ACK, database, runtime config or profile was changed. No Windows build or live Client click was performed.
