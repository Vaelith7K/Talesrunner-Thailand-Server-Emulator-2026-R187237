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

## 2. New result — script API registration xrefs

The exact executable was re-materialized from Library and its SHA-256 matched the established R188607 artifact. PE section mapping and full `llvm-objdump` disassembly yielded:

| API string | File offset | Client VA | Callsite | Initializer |
|---|---:|---:|---:|---|
| `allocCommandID` | `0x1F88DF8` | `0x141F899F8` | `0x1418ABDEC` | `initGameScript` |
| `setCommandID` | `0x1F8AFD0` | `0x141F8BBD0` | `0x1418B6731` | `initGameVRScript` |
| `setCommandID` | `0x1F8B3F0` | `0x141F8BFF0` | `0x1418B85D3` | `initGUIScript` |

The preceding wrapper calls are `0x1418AE1F0` for the `allocCommandID` registration, `0x141BD2FE8` for the Game-VR `setCommandID` registration, and `0x1418B94F0` for the GUI `setCommandID` registration. Each path then calls the same indirect registration slot at `0x141C67950`, with the API name in RCX and the prepared function/object result in RDX.

**Established:** the Client exposes script API registrations with these names in the Game, Game-VR and GUI script initialization paths.

**Not established:** whether these APIs are used by the Lobby GUI or EventChannelBtn; whether either API assigns `CGUIButton+0x208`; or whether the registered function pointer is `CTRLobbyUI::onButtonClick`. API registration is not the same as a control binding.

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

1. Resolve wrapper targets `0x1418AE1F0`, `0x141BD2FE8`, `0x1418B94F0` and indirect registration slot `0x141C67950` to their concrete registry/function objects.
2. Follow the registered implementations of `allocCommandID` and `setCommandID`; determine their actual effects from code, not from their names.
3. Search actual tracked Research script/resource files for calls or bindings that use the APIs or generated command IDs. A registration-only result must remain registration-only.
4. Trace GUI control creation/registration from the control identifiers in `lobby.gui` only after the record layout is established; identify a concrete owner/command-target store that reaches the primary `CTRLobbyUI` object.
5. Join the edge to `CTRLobbyUI::onButtonClick` only after a concrete Lobby control instance/callsite is found. Otherwise keep the visible click unresolved and obtain the installed-client GUI resource or a click-correlated runtime trace.

Do not re-open §4 candidates unless a new direct xref or instance-registration fact changes the evidence.

## 7. Change and test boundary

No production Server source, opcode map, request parser, ACK serializer, SQL, DB content or runtime configuration changed. No Client code was executed. No source tests, Actions, Server build, DB integration test or live Client click test were performed in this pass. This report preserves the current frontier so continuation starts from §6 rather than repeating earlier candidate scans.
