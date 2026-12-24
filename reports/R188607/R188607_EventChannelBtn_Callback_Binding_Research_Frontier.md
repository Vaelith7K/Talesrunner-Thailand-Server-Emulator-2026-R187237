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
| `0x140031440` generic listener broadcaster | Shared fan-out to slot `+0x28`; no proof its relevant vector contains the Lobby singleton for this control. |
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
