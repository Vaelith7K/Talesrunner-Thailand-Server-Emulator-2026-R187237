# R188607 EventChannelBtn — Native Lookup, Dialog Activation and Selector Handoff Trace

- Date: 2026-12-23
- Target Client: R188607
- Client artifact: `trgame_unpacked(1).exe`
- SHA-256: `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`
- Research repository: `Vaelith7K/TalesRunner-R188607-Server-Research`
- Research revision: `9be91d63932e102f3f6e887f44d81dd665279d94`
- Server repository/branch: `Vaelith7K/Talesrunner-Thailand-Server-Emulator-2026-R187237` / `work/r187237-room-inner-opcode-compat`
- Scope: native Lobby Event Channel root control, Event Channel dialog visibility, catalogue resource load, and the still-open row-selection handoff.
- Evidence level: static PE string/RTTI/disassembly and exact Research resource readback. No runtime click trace, Release build, or live Client test.

## 1. Root control lookup

The Client string `SubLobbyFrame/EventChannelBtn` is referenced by native Lobby initialization at VA `0x14123CCB4`, inside `0x14123C0A0–0x14123E3C4`.

At `0x14123CCB1–0x14123CCD4`, the code:
- builds the exact 0x1D-byte control path;
- calls GUI lookup helper `0x1416D72A0`;
- stores the returned control pointer in the Lobby UI object at offset `+0xEC8`.

This proves the native Lobby initializer resolves and retains a control pointer for the exact named Event Channel control. It does not by itself show how the GUI event system registers the callback for that pointer.

## 2. Native callback method and EventChannelBtn branch

The exact string `EventChannelBtn` is referenced at VA `0x141242FC8`, inside the native function range `0x141242760–0x1412440AA` (range from the PE exception-function table). RTTI contains the nested lambda type `.?AV<lambda_1>@?LO@??onButtonClick@CTRLobbyUI@@MEAA_NVCGUIControlID@@VCCommandID@@@Z@` at file offset `0x2916710`, identifying this function as the `CTRLobbyUI::onButtonClick` callback family.

The exact-name comparison succeeds into the EventChannelBtn branch at `0x141242FD9`. The branch:
- runs Lobby local cleanup/state handling;
- checks and updates the Lobby state field at `+0xF40`;
- closes/clears the competing child component at `+0x2CF8`;
- calls the child-dialog manager at `CTRLobbyUI+0x2C70` with mode `2` (`0x14124301A–0x141243026));
- performs additional local control visibility/state updates.

The branch has no direct call to `CTRNetPlayManager::openEventChannel` or a raw packet builder. The fact that these method/resource names exist elsewhere in the executable is not evidence that the root branch directly invokes them.

## 3. The EventChannelBtn branch activates a dedicated Lobby Channel dialog

This is the key follow-through beyond the earlier cleanup-only description.

### 3.1 Child construction

The Lobby UI constructs its child-dialog manager at `0x14122E690`. That manager allocates the child stored at manager offset `+0x10` and calls the generic GUI loader `0x141061BC0` during construction (`0x14122E8AC–0x14122E8C2`).

The loader's embedded GUI path is the exact string:

```text
gui\\lobby\\LobbyChannelDlgEvent.gui
```

The path constant is at Client VA `0x141ED5480`; the loader copies it at `0x141061C32`. Its returned root is retained by the child component object.

### 3.2 Mode-2 activation

The EventChannelBtn branch passes mode `2` to `0x14122EA70`. In that method:
- it selects the child at manager offset `+0x10`;
- reads that child's loaded GUI root from child offset `+0x10`;
- invokes the root's vtable slot `+0x8` with the Boolean argument derived from `mode == 2`, which is true for this branch;
- skips the non-mode-2 cleanup path for that child.

The static call chain therefore establishes that the `CTRLobbyUI::onButtonClick` EventChannelBtn branch activates/shows the dedicated `LobbyChannelDlgEvent.gui` child. This is not merely the presence of an unrelated Event Channel string or a state-label update.

### 3.3 What remains unresolved at the root

Still not proven:
- that the visible ImageButton instance in `gui/lobby/lobby.gui` is the exact runtime control pointer resolved at `CTRLobbyUI+0xEC8`;
- the event-system registration edge from that control pointer to `CTRLobbyUI::onButtonClick`;
- which controls/rows are instantiated inside `LobbyChannelDlgEvent.gui` and how their callbacks are registered;
- which selected-row callback carries the chosen Event Channel type into the next native operation.

At the older Research revision `9be91d63932e102f3f6e887f44d81dd665279d94`, the checked tree did not contain `gui/lobby/LobbyChannelDlgEvent.gui`. This has since been superseded: latest Research `main` revision `b3d8e191e06aadc5932c1b74cd3066180571bceb` contains `gui/lobby/lobbychanneldlgevent.gui` (Blob `c6f99c6b7d252cec8d447a76006545c7e796928c`). See §24 and the descriptor cross-check. The installed package/version and path-case resolution still require runtime verification.

## 4. Channel selector configuration and catalogue

The Client reads `script/Content/LobbyChannelDlg_init.data` through `0x14124AAD0`. The Lobby initializer prepares the key `NpcMatchMode` at `0x14123FD19`, passes it to the resource lookup at `0x14123FD31`, and copies the returned string into the caller object's field `+0x28` (`0x14123FD3D–0x14123FD57`). The Research resource contains only `"NpcMatchMode":"0"`. Its semantic effect remains unknown; do not assume it disables, hides, or filters an NPC mode.

The Client also embeds and loads `script/EventChannelListInfo.txt`:
- embedded path VA: `0x141ECE950`;
- loader/parser construction: `0x141058AB0`;
- Lobby initialization callsite: `0x14123BB47`;
- returned loader object stored globally at `0x142B40AD0`.

Later code reads the global's nested parser and calls virtual methods at slots `+0x168` and `+0xD8` (observed at `0x141622198` and `0x141636AD7`). This confirms a native load/use path for the channel catalogue. The semantics of those virtual methods and the bridge from catalogue data into the visible selector rows are not yet named.

Research source `script/eventchannellistinfo.txt`, blob `dc0c791fc8dc394cb2e49cf7dbb3dd3521e8e3c6`, contains the exact row:

```text
2025Atelier,45,47
```

The file comment defines the columns as control identifier, display order, and Event Channel type. Thus the catalogue associates `2025Atelier` with order `45` and type `47`. This is not an opcode, PartyType, TeamIndex, event schedule or reward ID.

Detailed field/source/impact record: `reports/R188607/R188607_Lobby_Channel_Selector_Configurable_Parameters.md`.

## 5. Separate openEventChannel method — caller context correction

The executable contains the method-name string `CTRNetPlayManager::openEventChannel`; the function body is at `0x14164CF00–0x14164D23D`. One static call chain reaches it through `0x141653140`, entered from `0x1412546A0`.

The caller at `0x1412546A0` references the diagnostic string `CTRLogoIntroUI::onEndIntro` at `0x141EFCC68`. This is a Logo Intro transition path. It is **not** evidence that a row click inside `LobbyChannelDlgEvent.gui` calls `openEventChannel`. Do not use this call chain as proof of the selector's selected-row handoff. A different virtual/delegate path may still reach the manager method, but that connection has not yet been recovered.

This caller-context correction is important: EventChannelBtn → local Lobby Channel dialog activation is now statically traced; Lobby Channel dialog row selection → Event Channel manager handoff is still open.

## 6. Control separation

`GoToPark_169` remains a separate branch and must not be substituted for EventChannelBtn. The proven mode-2 child activation above is specific to the EventChannelBtn branch. Do not route this UI through Park navigation, `LobbyBtn`, or a guessed callback.

## 7. Next trace

1. Resolve how the control pointer at `CTRLobbyUI+0xEC8` is registered with the `CTRLobbyUI::onButtonClick` callback.
2. Recover the `LobbyChannelDlgEvent.gui` control tree or native control-binding path, then identify the selected-row callback and its data key.
3. Follow that selected-row callback into `CTRNetPlayManager::openEventChannel` or its actual target; do not reuse the Logo Intro caller as a surrogate.
4. Correlate a live click with selector population, selected type 47, PartyType at activation, `loadGUI` outcome and raw2170 command4 on the same connection/session if static registration remains opaque.



## 9. Candidate GUI event-listener bridge — vtable and dispatcher evidence

This section narrows the callback-registration question but deliberately does not close it without the instance-registration edge.

### 9.1 CTRLobbyUI callback vtable slot

- Primary `CTRLobbyUI` vtable address: `0x141EFB498`.
- Global singleton storage: `0x142B3DDD0`; the lazy initializer writes the primary vtable pointer there at `0x14123B7A0–0x14123B7A7`.
- Primary vtable entry at byte offset `+0x28` (slot index 5) points to `0x141242760`, the RTTI-identified `CTRLobbyUI::onButtonClick` function.
- The lambda RTTI type recorded in §2 encodes a virtual method with Boolean return and two arguments, `CGUIControlID` and `CCommandID`.

This verifies that `onButtonClick` is exposed as a virtual listener callback at slot `+0x28`, rather than merely being a standalone function whose name happens to match the control.

### 9.2 Generic listener-vector broadcaster

Client function `0x140031440` iterates a vector-like listener collection:
- collection begin pointer: `[this+0x170]`;
- collection end pointer: `[this+0x178]`;
- each element is treated as a listener object pointer;
- for each listener it loads the listener's vtable and calls virtual slot `+0x28`;
- the caller's `RDX` and `R8` values are forwarded unchanged to that callback.

The dispatcher is called from multiple event-bearing paths, including `0x1400308AD`, `0x1400308E9`, `0x14100DD1A`, `0x14100DD3F`, `0x14100DD64`, `0x14100DD89`, and `0x1412DBEC0`. The latter passes an event payload pointer based on `[rsi+0x108]` and a separate argument in `R8` to a listener collection at `[rsi+0x30]+0x460`.

The callback slot and parameter shape are compatible with `CTRLobbyUI::onButtonClick(CG​​UIControlID,C​​CommandID)`. This makes the generic listener broadcaster a concrete candidate bridge for GUI command delivery.

### 9.3 Registration edge remains unproven

The static evidence does **not** yet show:
- which exact listener-vector instance is associated with `LobbyChannelDlgEvent.gui` or the `SubLobbyFrame/EventChannelBtn` control;
- the function that inserts the `CTRLobbyUI` singleton/pointer into that vector;
- that the broadcaster call associated with the actual click passes the EventChannelBtn control ID and reaches the `CTRLobbyUI` singleton;
- the visible ImageButton's runtime binding to the resolved control pointer at `CTRLobbyUI+0xEC8`.

Do not mark the UI event-registration edge complete based solely on the shared vtable slot. Next trace the vector insertion/registration writer for the exact listener collection used by the Event Channel control, then correlate it with the dispatcher callsite and the listener object's identity. If that dynamic edge cannot be recovered statically, use a click-correlated runtime trace.

## 10. Current proof boundary after this pass

| Edge | Result |
|---|---|
| Lobby native lookup resolves `SubLobbyFrame/EventChannelBtn` into `CTRLobbyUI+0xEC8` | Static proof |
| Name-dispatch branch is `CTRLobbyUI::onButtonClick` | Static proof |
| Branch activates `LobbyChannelDlgEvent.gui` child through mode 2 | Static proof |
| `CTRLobbyUI::onButtonClick` occupies primary vtable slot `+0x28` | Static proof |
| Generic listener-vector broadcaster invokes slot `+0x28` forwarding two arguments | Static proof |
| Exact listener vector contains the target `CTRLobbyUI` singleton for this control | Not proven |
| Visible ImageButton → resolved pointer → callback registration | Not proven |
| Dialog row population / selected-row callback | Not proven |
| Selected type 47 → Type47 factory/manager | Not proven as a connected chain |

No Server source, opcode map, SQL, runtime config or ACK behavior changed. No acceptance script, Release build or live Client click test was performed.



## 11. Child-dialog custom-control materialization and TypeID factory

The EventChannelBtn branch does more than set the selector root visible. Immediately after the mode-2 visibility call, it invokes a custom-control loader on the loaded child object:

- Callsite: `0x141243037–0x141243039`.
- RCX = `[CTRLobbyUI+0x2C80]` (the loaded Event Channel dialog child object).
- EDX = `1`.
- Direct target: `0x1410620D0`.

### 11.1 Descriptor processing

Function `0x1410620D0` walks a descriptor vector through the context at `[this+0x18]`:

- vector begin/end: context offsets `+0x40` / `+0x48`;
- record stride: `0x28` bytes (the loop advances by `0x28`; the vector count is computed by division by 40);
- first DWORD of each record: the TypeID passed to the factory;
- record data beginning at `+0x08`: passed to GUI lookup helper `0x1416D6E10` to resolve a control in the dialog's loaded GUI tree;
- after layout/geometry resolution, the TypeID is read at `0x1410622C6–0x1410622D1` and passed to factory `0x141059330`;
- the loader then adds the descriptor TypeID and resolved GUI-control association to the child object's map at `this+0x20` via `0x141063960`.

This proves the EventChannelBtn branch asks the opened `LobbyChannelDlgEvent` child to materialize and register the custom-control descriptors declared by that child. It does **not** reveal the actual descriptor list contents because the corresponding `LobbyChannelDlgEvent.gui` asset is not present in the Research snapshot.

### 11.2 TypeID → concrete factory mapping

Factory `0x141059330` indexes a TypeID translation table at VA `0x14105950C` and a relative jump table at `0x1410594F8`. It accepts the bounded TypeID domain 3 through 47, but the table maps only these observed IDs to implemented constructor branches:

| Descriptor TypeID | Translation selector | Factory branch | Concrete constructor | Evidence |
|---:|---:|---:|---:|---|
| 3 | 0 | `0x1410593DF` | `0x141059F60` | Direct branch target |
| 4 | 1 | `0x1410593F4` | `0x14105A3C0` | Direct branch target |
| 5 | 2 | `0x141059409` | `0x14105A7C0` | Direct branch target |
| 6 | 1 | `0x1410593F4` | `0x14105A3C0` | Same translated branch as TypeID 4 |
| 7 | 1 | `0x1410593F4` | `0x14105A3C0` | Same translated branch as TypeID 4 |
| 47 | 3 | `0x14105941E` | `0x14105ACA0` | Exact table selector and call target |

TypeIDs 8–46 map to selector value `4`, which indexes the fifth relative-jump-table entry at `0x141059508` and lands in the default/failure block `0x1410594DC`; the current executable therefore does not materialize them through one of the four concrete constructor branches. The supported TypeID list above is a code mapping, not a claim about all possible Event Channel catalogue entries.

For TypeID 47, the factory branch at `0x14105941E–0x141059426` calls `0x14105ACA0`. That allocator creates a 0x308-byte object and invokes the concrete constructor `0x14016BB50`.

### 11.3 TypeID 47 is the Atelier Event Channel class

RTTI identifies `CTRWinterChannel2025Dlg` (TypeDescriptor at file offset `0x2925810`) and its direct base `CTREventChannelDlg` (TypeDescriptor at `0x2925978`, base offset zero). The concrete TypeID 47 object therefore derives from the common Event Channel dialog class.

Constructor `0x14016BB50`:
- installs primary vtable `0x141CDA0D0` (secondary tables at `+0x10=0x141CDA2E0` and `+0x20=0x141CDA0B0`);
- stores GUI path `gui3/2025_Atelier/Lobby/2025_Atelier_Lobby.gui` in object field `+0x1C8`;
- stores strict PartyType bounds in `+0x1EC/+0x1EE` by writing DWORD `0x00960093` at `0x14016BDBD` (147 lower bound, 150 upper bound; accepted values 148 and 149).

Primary vtable slot `+0x08` points to `0x14016CCC0`. That method forwards the received `CGUIControlID/CCommandID` arguments to common base callback `0x140D3F510`, then performs the Type47-specific root-state/activation work. The shared callback reads Client manager `+0x9788`, rejects values `<=147` or `>=150`, reads the control ID from its first callback argument, and resolves the corresponding control against the Type47 GUI path at object `+0x1C8`.

When the later Type47 activation predicate succeeds, the method sends the previously traced requests:
- raw `2169`: ItemCollection inner command 2, theme/group 23, flag 0 (callsite `0x14016D06F`);
- raw `2170`: TR Auction nested command 4 (callsite `0x14016D07C`).

### 11.4 What this adds — and what it does not

The native code now establishes the following conditional architecture:

```text
CTRLobbyUI::onButtonClick(EventChannelBtn)
  → show LobbyChannelDlgEvent child (mode 2)
  → load custom-control descriptors from the child context
  → descriptor TypeID is passed to 0x141059330
  → TypeID 47 branch constructs CTRWinterChannel2025Dlg
  → Type47 callback uses CTREventChannelDlg base gate
  → if PartyType/root predicates pass, send raw2169 + raw2170 command4
```

This is a factory/handler path, **not yet a fully proven selected-row path**. The precise limitations are:

1. The Research tree has no `gui/lobby/LobbyChannelDlgEvent.gui` file, so the actual selector descriptor entries and their TypeID values cannot be read back from the current resource snapshot.
2. The independent catalogue row `2025Atelier,45,47` confirms Atelier's catalogue type, but it does not by itself prove the child GUI contains a descriptor whose first DWORD is 47.
3. The exact selected-row callback/callsite that activates the Type47 object through its vtable slot `+0x08` has not been tied to the dialog child map.
4. The visible Lobby ImageButton → native callback registration edge remains separately unresolved.

Do not treat factory support for TypeID47 as proof the missing dialog resource contains that descriptor, or as proof a visible selector row click has been tested. Do not assign the separate `0x1410629C0` path to EventChannel selector row selection: its known direct `CTRLobbyUI::onButtonClick` callsite at `0x14124322C` belongs to the distinct `NpcMatchModeChannelBtn` branch.

## 8. Verification boundary

- Client artifact SHA-256: verified against the materialized executable.
- `EventChannelBtn` control path lookup and retained pointer: statically verified.
- `CTRLobbyUI::onButtonClick` name-dispatch branch: statically verified from the string xref and RTTI.
- EventChannelBtn branch → mode-2 child manager → `LobbyChannelDlgEvent.gui` root activation: statically verified.
- `NpcMatchMode="0"` resource read and storage at caller object `+0x28`: statically verified; meaning unresolved.
- Event Channel catalogue loader and `2025Atelier,45,47` resource row: statically verified.
- Visible control event-registration edge: unresolved.
- Selector row callback and selected type → manager handoff: unresolved.
- Server source, opcode, DB and runtime configuration: unchanged.
- Release build, runtime DB check and live R188607 Client click test: not performed.


## 12. TypeID 47's own transition callback and selector-context dispatch

A further xref pass found that TypeID 47 is not only constructible by the child descriptor loader; the resulting `CTRWinterChannel2025Dlg` class also has a virtual method that dispatches TypeID 47 back through the currently loaded Lobby Channel child context.

### 12.1 Type47 vtable slot +0x90

- Type47 primary vtable: `0x141CDA0D0`.
- Entry at byte offset `+0x90`: `0x14016E8F0`.
- Method `0x14016E8F0` first checks the optional child object at `this+0x58`; if present, it invokes that child's virtual slot `+0xA0`.
- It then obtains the active Lobby UI singleton through `0x14123C030`, reads child `[CTRLobbyUI+0x2C80]`, then its custom context at `+0x18`, and tail-jumps to `0x141059540` with `EDX=0x2F` (decimal 47).

This is an exact Type47-class → current Lobby Channel child context → TypeID47 dispatcher edge. It is stronger than simple constructor support: the Type47 object itself has a virtual route that re-enters the TypeID47 registry associated with the active Channel dialog. The specific UX label/action of vtable slot +0x90 is not named by RTTI, so do not call it the selected-row click handler without its invocation site.

### 12.2 TypeID47 dispatcher effects

The generic custom TypeID dispatcher `0x141059540` uses the TypeID key to find the registered object in the supplied custom context. TypeID47's relative jump-table entry selects block `0x141059CD0`.

Observed TypeID47 branch behavior:
- requires the global UI manager state at `+0x6678` to be populated;
- calls two manager helpers with raw constants `0x55` and `0x147` (their semantic labels are not proven; do not reinterpret these as protocol opcodes);
- looks up key `0x2F` in the custom context's secondary tree at `context+0x10` and obtains the associated registered object;
- resolves a control/object path through `0x14002F710` and the downstream helper `0x1414004E0` when the relevant child is available;
- updates `CTRLobbyUI+0xF40` to state value `9`;
- stores TypeID `47` at `context+0x20` and the resolved associated object at `context+0x28`;
- obtains a follow-on child/control reference through the context record at `+0x3C`, copies the returned geometry values, and returns success.

The observable state write and context-object handoff establish that this TypeID47 branch performs a concrete Lobby UI transition/association, not only a passive type lookup. The precise user-facing name of state 9 and the meanings of helper constants 0x55/0x147 remain unassigned.

### 12.3 Separate generic event callback using the current selector context

A second path at `0x140D483F0–0x140D48530` was traced:
- after processing its own GUI/event payload and invoking its own virtual control callbacks, it retrieves `[CTRLobbyUI+0x2C80]` and that child object's custom context at `+0x18`;
- it reads a runtime DWORD from the callback/control object at `+0x124`;
- it passes that DWORD to `0x141059540` as the custom TypeID.

This proves another event-bearing Client method can route a runtime control-object TypeID through the currently loaded Lobby Channel custom context. The method's exact owning class/control and the identity of the object at `+0x124` are not established. It is therefore a useful candidate for the selector's custom-control click path, but it is not yet proven to be a particular Event Channel row or the 2025 Atelier selection.

### 12.4 Updated edge status

| Edge | Result |
|---|---|
| EventChannelBtn branch → child GUI activation | Static proof |
| Child custom-control loader → per-record TypeID factory | Static proof |
| Factory TypeID47 → `CTRWinterChannel2025Dlg` concrete class | Static proof |
| Type47 vtable +0x90 → active child TypeID47 dispatcher | Static proof |
| TypeID47 dispatcher → Lobby state 9 + context object handoff | Static proof; state label/meaning unresolved |
| Generic callback object +0x124 → active child TypeID dispatcher | Static proof; object/row identity unresolved |
| Actual `LobbyChannelDlgEvent.gui` contains TypeID47 descriptor | Unverified; resource absent from Research snapshot |
| Visible channel-row click invokes Type47 vtable +0x90 | Unverified |
| TypeID47 selection → verified EventChannel open/activation UI | Not yet proven as the complete user action |

Keep the positive evidence and the remaining click edge separate. Do not report full click-to-Type47 entry as completed until the missing descriptor/callback identity is established.


## 13. Explicitly excluded control-name lookalike: EventBtn1–EventBtn5 belong to Farm UI

A resource/string cross-reference pass found the literals `EventBtn1` through `EventBtn5` in the same Client executable. They must **not** be used as evidence for the Lobby Channel selector's row controls.

- The strings are at file offsets `0x1eddc68`, `0x1eddc78`, `0x1eddc88`, `0x1eddc98`, `0x1eddca8` (corresponding VAs `0x141ede868` through `0x141ede8a8`).
- Native name comparisons are in function `0x1410E2F30–0x1410E31A8`; each match maps the suffix 1–5 to a local integer and calls the receiver's virtual slot +0x08, followed by helper `0x1410E3210`.
- The function pointer `0x1410E2F30` is in the vftable at `0x141EDE8C0`, slot +0x28. The preceding CompleteObjectLocator at `0x14266A0F8` has TypeDescriptor RVA `0x02962398`, which resolves to `0x142962398` and the exact RTTI name `.?AVCTRFarmUIEventDlg@@`.
- Therefore the `EventBtn1`–`EventBtn5` name-dispatch method is a `CTRFarmUIEventDlg` method. It is a Farm UI path, not `LobbyChannelDlgEvent.gui` or the R188607 Event Channel selector. The nearby Farm type/resource strings corroborate the RTTI result.

Keep these names out of the Event Channel selector click-chain hypothesis. The selector's actual child GUI file remains absent from the Research resource tree; do not invent its row control names from the Farm dialog.


## 14. 2026-12-24 — Pre-click preload chronology and resolver failure taxonomy

This addendum corrects the timing implied by §3.1. The child manager is constructed from the main Lobby initializer, before the user selects Event Channel. The later EventChannelBtn branch does not perform the first root load; it shows a cached child.

### 14.1 Main Lobby anchor → child manager → selector root loader

CTRLobbyUI constructor/root initialization is 0x14123C0A0. It resolves the exact main-root frame name ChannelModeDlgBase (Client string VA 0x141EFA1E0) through helper 0x1416D7810 at 0x14123CA1F. If that lookup is null, the branch at 0x14123CA33 skips child-manager setup. If non-null, the constructor obtains the frame geometry and calls child-manager initializer 0x14122E690 at 0x14123CA60 for CTRLobbyUI+0x2C70.

Manager initialization creates the child context at manager +0x10 and invokes 0x141061BC0 at 0x14122E8C2. The loader resolves gui\\lobby\\LobbyChannelDlgEvent.gui by 0x1413E1CA0; its result is written to child context +0x10 at 0x141061C6C. Thus the selector root is preloaded during Lobby initialization, not on the later button click.

The checked Research gui/lobby/lobby.gui blob e953f3c82345410055149b2c73b13e2387805e8d (Research main 9be91d63932e102f3f6e887f44d81dd665279d94) contains a Frame named ChannelModeDlgBase at byte offset 0xACA. It also separately contains a Frame named ChannelBonusBase at byte offset 0xB7A. These are distinct controls.

### 14.2 Click is a cached-root show operation

The EventChannelBtn branch at 0x14124301A–0x141243026 calls child-manager function 0x14122EA70 with mode 2. That path reads the already-created child and cached root at child +0x10, then invokes the root vtable slot +0x8 with true when non-null. Mode 2 does not call 0x141061BC0 and does not resolve the path again. The branch then invokes descriptor loader 0x1410620D0 at 0x141243039; its null guard still prevents descriptor iteration/TypeID factory if the cached root is null.

### 14.3 ChannelBonusBase is not the preload gate

ChannelBonusBase belongs to a separate layout/child path in the Lobby root and also appears as a post-root optional anchor in the selector child (0x141061F37, child context +0x60). It is not the ChannelModeDlgBase control that triggers creation of the selector child manager. A missing ChannelBonusBase is therefore not direct proof of the selector's initial root-load failure.

### 14.4 Resolver failure classes

The resolver 0x1413E1CA0 delegates to 0x1416EBC10 (called at 0x1413E1D27); the helper path includes provider initialization 0x1416EBB30, generic file-provider routine 0x140068C50, and TRGUIDescFile validation 0x1416EBE70. The inspected branches distinguish:
- provider/resource open-read helper failure;
- non-TRGUIDescFile resource ("Unknown file type.", VA 0x141D8C238);
- descriptor version [+0x15C] > 6 ("File version is Newer than loader.", VA 0x141F61310);
- a null expected descriptor pointer ("CTRUserInterface::loadGUI failed! %s", VA 0x141F1B0A8);
- a resolved object that is not a Dialog ("not a dialog.", VA 0x141F1B0E0).

All can yield a null GUI root. The current static evidence does not prove file-not-found or which branch occurs on the user's installed Client.

Correct live breakpoint order: Lobby constructor / ChannelModeDlgBase lookup → 0x14122E8C2 child preload → 0x1413E1CA0 result and child +0x10 write → provider/type/version diagnostic → later 0x14122EA70 cached-root show → 0x1410620D0 descriptor/TypeID stage.

The visible ImageButton callback registration and selector row → TypeID47 handoff remain separate, unresolved edges. No live click, user-installed resource package, or runtime trace was available in this pass.


## 15. 2026-12-24 — Descriptor preflight and TypeID47 useCompetitionEvent gate

The non-null cached child root is only the first prerequisite. The descriptor loader contains additional record-level filters before calling the TypeID factory.

### 15.1 Descriptor record processing

At 0x1410620D0:
- child root context +0x10 null returns before enumeration;
- child custom context +0x18 null also returns before enumeration;
- descriptor vector begin/end are read from custom context +0x40/+0x48, with record stride 0x28;
- record control-name data begins at +0x08 and is resolved by 0x1416D6E10 against child root +0x10;
- a missing control is skipped at 0x1410621CD → 0x1410623B1;
- child context +0x28 is compared with 4 at 0x1410621D6–0x1410621DB; a value >=4 skips the record's factory path;
- record first DWORD is passed as EDX to 0x141058C50 at 0x1410621E3. AL=0 skips the record at 0x1410621E8–0x1410621EA;
- after AL=1, layout setup continues and factory 0x141059330 is called at 0x1410622D1;
- the loader inserts the TypeID/control association through 0x141063960 at 0x14106235F.

These are record-level skips, not necessarily total dialog-load errors.

### 15.2 TypeID47 reads a string from the CNetClientManager singleton map

In validator 0x141058C50, TypeID47 (0x2F) branches to 0x141059022 and constructs the exact key useCompetitionEvent from Client VA 0x141CD8B38. Accessor 0x14003B050 returns static storage at 0x142A9C6E0. RTTI confirms the concrete type is CNetClientManager: vtable 0x141D78038, CompleteObjectLocator 0x1425D3D60, TypeDescriptor 0x14293CE20, exact name .?AVCNetClientManager@@.

The accessor's GS:0x58 / current-thread +0x2C reads are only MSVC thread-safe function-local-static guard bookkeeping. They do not make the CNetClientManager object or its +0x93C8 settings tree thread-local. Static storage is initialized once at 0x142A9C6E0; the guard variable is 0x142A9C6D0, with acquire/release helpers 0x141BCDFD8 / 0x141BCDF6C. The manager constructor is 0x1406C4AC0.

### 15.3 TypeID47 uses imported atoi; the numeric gate is 34

The key-associated value string is passed in RCX to imported C-runtime atoi at 0x1410591A5 through IAT slot 0x141C67320. PE import resolution maps this slot to symbol atoi from api-ms-win-crt-convert-l1-1-0.dll (FirstThunk RVA 0x1C672D0; symbol index 10). The atoi return EAX is copied into EBX. The TypeID47-specific branch requires atoi(value_string) == 0x22 (34 decimal) at 0x141059287 and returns AL at 0x1410592DA.

This is not a raw "TRUE" string comparison and not a raw comparison of text "0x22". The actual string and the code/resource/packet source that fills the manager settings map remain unknown. Do not write a guessed setting.

If the predicate returns false, the descriptor is skipped before factory 0x141059330. It can prevent TypeID47 object creation and its raw2169 Group23/raw2170 command4 bootstrap even when the child root is non-null.

### 15.4 Factory is another independent gate

Factory 0x141059330 checks TypeID nonzero and <0x30, registry count at +0x08 below 4, registry pointer +0x68 non-null, and existing same-TypeID registration state. TypeID47 routes through table selector 3 to 0x14105ACA0 → 0x14016BB50. A passing predicate is not proof of factory insertion.

## 16. 2026-12-24 — CNetClientManager tree ownership and shared setting consumers

The useCompetitionEvent search tree is member +0x93C8 of the process-wide CNetClientManager static singleton, not a per-thread object:

- Getter 0x14003B050 returns static storage 0x142A9C6E0.
- The object is CNetClientManager by RTTI: vtable 0x141D78038; CompleteObjectLocator 0x1425D3D60; TypeDescriptor 0x14293CE20; exact name .?AVCNetClientManager@@.
- The static guard lives at 0x142A9C6D0. The getter uses GS:0x58 and the current thread's +0x2C epoch slot as MSVC initialization bookkeeping; this is not the map's storage.
- Initializer path zeroes 0x142A9C6E0 for 0xADA0 bytes, calls constructor 0x1406C4AC0 and registers the static destructor callback. Constructor code around 0x1406C6E58–0x1406C6E79 establishes/uses member tree +0x93C8.
- Guard helper 0x141BCDF6C advances global epoch 0x1428E1D20 and records the new epoch for the calling thread; helper 0x141BCDFD8 performs the guard acquisition path. These TLS operations ensure a thread observes static initialization; they do not create separate manager instances.

Independent map consumers:
- useCompetitionEvent is searched from both TypeID47 preflight 0x141058C50 and another Client function at 0x140160F43; the latter also calls atoi through IAT 0x141C67320 at 0x1401610D5.
- ATTENDANCE_TEST_MODE (literal VA 0x141CCCF80) is searched by 0x1400C35A0 against the same manager +0x93C8 tree; it also calls the same atoi import at 0x1400C3775.
- This supports the +0x93C8 member as a shared named setting map. These callsites are readers and do not identify the setter/provider for the map or the live useCompetitionEvent string.

Correct live breakpoint: first confirm singleton pointer 0x142A9C6E0 and the +0x93C8 key lookup; inspect the exact string passed in RCX at 0x1410591A5, atoi EAX, predicate AL at 0x1410592DA, then factory registry state and constructor result. Do not set a config value from the numeric comparator alone.


## 17. 2026-12-24 — Client raw193/raw1201 ServerSetting map readers

R188607 raw193 (logical1200) is eServer_GET_SERVERSETTING_INFO_ACK. Client receive dispatch 0x1406C7380 routes it to 0x1406CBC90:
- reset CNetClientManager+0x93C0 through 0x140180FA0;
- read 4-byte count via 0x1406BC2C0 (r8d=4);
- read each key/value via 0x1406BC330, which consumes a two-byte length (r8d=2, movzwl);
- assemble through 0x1403D7E30 and update the same map through 0x140180610;
- set manager byte +0x93D0=1 and call callback vtable +0x2B0.
This populates the same +0x93C8 settings tree searched by TypeID47 preflight.

R188607 raw1201 (logical2021) is eServer_GET_SERVERSETTING_INFO_CHANGED_ACK. Client handler 0x1406CC02E reads a 4-byte count, a 4-byte operation per row through 0x1406BAD10, two strings via the same 16-bit length helper, then calls callback vtable +0x2B8. Operation 1 (0x1406CC12B–0x1406CC154) uses 0x140518070 to find/create the keyed value and 0x14002B0D0 to assign it. Operations 2 and 3 share the alternate branch at 0x1406CC0AD–0x1406CC124; their business labels remain unassigned.

ServerSettingHolder.BuildClientSettingPacket writes count as Int32 and strings as two-byte length + TRAnsi bytes. ServerSettingChange writes count=1, operation=1, and strings through WriteAnsiFixed_intSize. That name is misleading: PacketWriter implements it using a short byte count and TRAnsi bytes, same as WriteBIG5Fixed_shortSize. PacketWriter.Write(int) emits four little-endian bytes. The inspected initial and changed packet layouts therefore match Client readers; no serializer mismatch was found.

Server enqueues the initial settings packet before LoginUserInfo/PartyUserInfo. This is Server ordering only. Actual useCompetitionEvent DB row/value and runtime Client map entry are not available.


## 18. 2026-12-25 — Startup snapshot and R188607 per-login setting diagnostic

Form1.Init calls ServerSettingHolder.LoadServerSettingInfo() before LoginTrafficManager.Init(). That call reads the DB setting rows and builds DBInit.GameServerSetting. Each successful login then sends that cached byte array; it does not re-read the DB.

The ServerSettingManager WinForms Edit path updates the DB and refreshes its own grid, but it does not reload ServerSettingHolder, rebuild DBInit.GameServerSetting, or send the changed-setting ACK from that edit path. This means a DB edit after AgentServer startup is not reflected in subsequent raw193 login payloads in the same process. Restart AgentServer after changing/creating a setting row or fdOnlyServerSetting.

Added R188607-only diagnostic immediately before the login raw193 send:

TraceR188607Type47ServerSetting

It records the loaded useCompetitionEvent row state (Missing, ServerOnly, ClientVisible), exact in-memory value, fdOnlyServerSetting, visible-setting count, connection/session, logical1200 / expected raw193, and cached packet byte count. It is a snapshot diagnostic, not a DB query or an encrypted Client frame capture.


## 19. 2026-12-25 — Lobby resource string inventory vs SubLobbyFrame tree lookup

The checked Research resource is `gui/lobby/lobby.gui`, Research main `9be91d63932e102f3f6e887f44d81dd665279d94`, blob `e953f3c82345410055149b2c73b13e2387805e8d`, 97,865 bytes. After whitespace-stripped base64 decode, the complete byte array was searched for ASCII and UTF-16LE strings.

- `EventChannelBtn` is present in two `ImageButton` records at byte offsets 2363 and 51103; both use `1024_lobby_tab.png` for visual states. The third substring occurrence at 61477 belongs to filename `1024_EventChannelBtn02.png`, not a control.
- `ChannelModeDlgBase` is a `Frame` name at offset 2717; `ChannelBonusBase` is a different `Frame` name at offset 2890.
- `GoToPark_169` is present in two other `ImageButton` records at offsets 49733 and 97217, each with Park button artwork `..\\park\\2025_prewinter\\2025_prewinter_btn01.png`. This remains separate from EventChannelBtn.
- `NewImg2025_Atelier` at offset 97754 is an `Image` record, not an action/command record. Other 2025 Atelier base-image path fields are visual properties only.
- The complete checked blob contains no `SubLobbyFrame` / `SubLobby` literal in ASCII or UTF-16LE.

Native Lobby initialization still passes `SubLobbyFrame/EventChannelBtn` into tree/path resolver `0x1416D72A0` at `0x14123CCB1` and stores the returned pointer at `CTRLobbyUI+0xEC8`. The helper's documented behavior is to split the path and walk an existing GUI child tree. The checked resource absence of the first path component creates an unresolved root-identity question, but it is **not proof** of a null return: the RCX argument may identify a different or runtime-constructed tree, or the installed package may differ from this Research snapshot.

Section §20 supersedes the original RCX/root identity question: Main_Frame.gui is the tree used for `SubLobbyFrame/EventChannelBtn`; Lobby.gui is a separate root used for ChannelModeDlgBase preload. The actual Main_Frame resource and runtime child-walk result remain unavailable. See Frontier §33.

## 20. 2026-12-26 — Main_Frame vs Lobby GUI root split; SubLobbyFrame lookup provenance

Client artifact SHA-256 9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4, file size 50,590,720 bytes.

Disassembly of CTRLobbyUI constructor 0x14123C0A0 establishes:
- Incoming this is copied from RCX into RSI at 0x14123C0D7.
- Path literal VA 0x141CE4130 is gui\FrameBase\Main_Frame.gui. The constructor calls resolver 0x1413E1CA0 at 0x14123C23F and stores RAX to [RSI+0x18] at 0x14123C244.
- Separate path literal VA 0x141EFA218 is gui\lobby\lobby.gui. It calls the same resource resolver at 0x14123C4F0 and stores RAX to [RSI+0xF90] at 0x14123C4F8.

The constructor then uses separate roots:
- LobbyDlgBase lookup at 0x14123C936 and ChannelModeDlgBase lookup at 0x14123CA1F use [RSI+0xF90], the Lobby GUI root. ChannelModeDlgBase geometry feeds child manager 0x14122E690 and the preloaded LobbyChannelDlgEvent.gui child.
- Event Channel lookup reloads RBX=[RSI+0x18] at 0x14123CC8F, passes it as RCX to 0x1416D72A0 at 0x14123CCCF with path SubLobbyFrame/EventChannelBtn, and stores returned RAX at [RSI+0xEC8] at 0x14123CCD4. The nearby CooperationRoomBtn and GuildChannelBtn paths are also looked up against [RSI+0x18] and stored at +0xEA8/+0xEB0.

Therefore §19's absence of SubLobbyFrame from gui/lobby/lobby.gui was not an unresolved mismatch: the native path resolver uses Main_Frame.gui instead. CTRLobbyUI+0x18 is Main_Frame root; CTRLobbyUI+0xF90 is Lobby root. The actual Main_Frame GUI resource is not available in the Research tree or this session's Library/workspace, so the serialized SubLobbyFrame contents and first-child lookup outcome cannot yet be inspected. Do not infer null.

Resource provenance checked: Research main 9be91d63932e102f3f6e887f44d81dd665279d94 has no gui/FrameBase/Main_Frame.gui; exact path history is empty in Research and Emulator. The uploaded GameLauncher.zip contains 78 launcher-project entries, no game resource package. Next: obtain actual Main_Frame.gui or capture its live tree/lookup results; root identity itself is closed. See Frontier §33.
## 21. 2026-12-26 — Main_Frame child-path traversal and EventChannelBtn pointer consumers

Client executable: R188607 `trgame_unpacked(1).exe`, SHA-256 `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`.

### Resolver traversal
- `0x1416D72A0` initializes its path delimiter from RDATA `0x141D22C68`, whose bytes are `2F 00` (slash), and advances path components with helper `0x1416DBE20`.
- Component lookup calls the existing-child helpers `0x1416D6C70` (name-only) or `0x1416D6D40` (name plus DWORD qualifier), according to the parsed component metadata.
- `0x1416D6C70` rejects the current parent when `[parent+0x18] & 0x100` is nonzero; otherwise it enumerates child records through the container at `+0x88/+0x98`, compares the requested name with each child string at `+0x60`/length `+0x78`, and uses `0x141BD2FE8` for byte comparison. Matching returns the existing child; no match returns null.
- Consequently, the path `SubLobbyFrame/EventChannelBtn` is two sequential lookups, not a control creation instruction. A missing/blocked first component prevents the second component lookup; a missing/blocked second component returns null. The actual Main_Frame tree is still unavailable, so these outcomes remain unobserved.

### Nine Main_Frame sublobby controls
The same `CTRLobbyUI` constructor resolves nine exact `SubLobbyFrame/*` path literals against `[RSI+0x18]`, storing the pointers at `+0xEA8` through `+0xEE8`: CooperationRoomBtn, GuildChannelBtn, LadderMatchBtn, RunChannelBtn, EventChannelBtn, TutorialRoomBtn, CompetitionMatchBtn, MiniGameChannelBtn and NormalTRKPopupBtn. The detailed path-literal VAs, resolver callsites and destination offsets are in Frontier §34.3.

### EventChannelBtn use after lookup
- Constructor checks `+0xEC8` at `0x14123D339`; when non-null it resolves `CHANNEL_INFO_DESC_EVENT` (VA `0x141EFA2E8`) and stores its text at the control's `+0x20`. The shared `BALLOON_LOBBY_2` property is assigned to the control's `+0x210`.
- The later EventChannelBtn handler's mode-2 branch reads the pointer from `+0xEC8` at `0x14124307C` and, if non-null, calls `0x1416D4610` with Boolean true at `0x141243088`. That method writes the Boolean at control `+0x1FF` and follows its control-state notification logic.

These are presentation/state usages of the resolved control, not callback-registration proof. The visible ImageButton→CTRLobbyUI::onButtonClick edge and selector row→TypeID47 handoff remain unproven. Full callsite table and proof boundary: Frontier §34.
## 22. 2026-12-26 — Separate Lobby-root controls and EventChannelBtn Boolean state sequence

### Additional Lobby-root controls
The constructor's two later keyed lookups use Lobby root `[RSI+0xF90]`, not Main_Frame: `NpcMatchModeChannelBtn` (literal VA `0x141EFA318`) is resolved at `0x14123CE8F` and stored at `+0xEF0`; `RainbowLeagueBtn` (literal VA `0x141EFA300`) is resolved at `0x14123CEEF` and stored at `+0xEF8`. These are separate from the nine `SubLobbyFrame/*` pointers in Main_Frame.

### Constructor state setup
Constructor call `0x14123D5CC` invokes method `0x14123F0E0`. Its per-control path uses virtual slot `+0x08` with Boolean true on selected stored controls (`+0xEB8`, `+0xEB0`, `+0xEC8`, `+0xED8`, `+0xEE0`, plus `+0xEF0/+0xEF8`), while CooperationRoomBtn `+0xEA8` has a separate conditional true/false branch. The same method is called from `0x14123F480` at `0x14123F4EE`. Exact semantics of slot `+0x08`/its predicate are not assigned here; this is not click-callback proof.

### EventChannelBtn branch state sequence
- EventChannelBtn branch calls reset helper `0x141244960` at `0x141243015` before the mode-2 child show operation.
- That helper calls `0x1416D4610(false)` for control pointer `+0xEC8` at `0x1412449E0` (and for a set of other stored controls).
- After mode-2 child show and conditional descriptor loader `0x1410620D0`, the branch reloads `+0xEC8` at `0x14124307C` and calls `0x1416D4610(true)` at `0x141243088` if non-null.
- `0x1416D4610` writes the supplied Boolean to control byte `+0x1FF` at `0x1416D4620` and executes its state-notification path.

This statically confirms the parent's selected-control state sequence false → true once `CTRLobbyUI::onButtonClick` reaches the EventChannelBtn branch. It does not show how a mouse click is bound/forwarded to that branch. Keep visible ImageButton registration and row → TypeID47 invocation unproven. Full proof/caveats: Frontier §35.
## 23. 2026-12-26 — State setter notification is conditional

Disassembly of `0x1416D4610` at `0x1416D4610–0x1416D4703` shows the Boolean store at `[rcx+0x1FF]` (`0x1416D4620`) occurs before its type check. The setter then compares DWORD `[control+0x1F8]` to `2` (`0x1416D4616`); if unequal, it skips the parent/child notification path and exits.

For type `2`, notification still depends on related parent/child pointers and fields: parent relationship checks, parent DWORD `+0x48 == 4`, parent DWORD `+0x1F8 == 2`, and the related byte `+0x1FF`. Only when those checks match does the method clear the related byte and call its object's vtable slot `+0x168` at `0x1416D46A4–0x1416D46AB`.

The EventChannelBtn false/true calls in §22 therefore prove the Boolean writes, not that every call triggers a virtual notification. Runtime control type/parent state remains unknown. This helper is not the missing click-registration edge.

## 24. 2026-12-26 — Research selector descriptor and TypeID47 row cross-check

Research `main` revision `b3d8e191e06aadc5932c1b74cd3066180571bceb` contains `gui/lobby/lobbychanneldlgevent.gui` (Blob `c6f99c6b7d252cec8d447a76006545c7e796928c`, 33,946 bytes). The decoded resource root is `LobbyChannelDlgEvent` / `Dialog`; it contains 92 ImageButton records and two active `2025Atelier` records starting at byte offsets 19,194 and 33,638. Name strings begin at 19,207 and 33,651. Both records reference `1024_channelbtn06.png`.

The same Research revision's `script/eventchannellistinfo.txt` (Blob `dc0c791fc8dc394cb2e49cf7dbb3dd3521e8e3c6`) contains `2025Atelier,45,47`. Its header identifies columns as control name, order, and EVENT_CHANNEL_TYPE. This confirms the static selector descriptor/control name and catalogue type-47 row unavailable in the older Research snapshot. It does not prove that a specific row record is bound to a specific duplicate ImageButton at runtime.

Correction to §§19–20 provenance: Research revision `9be91d63932e102f3f6e887f44d81dd665279d94` did not contain this selector file; latest revision `b3d8e191...` does. The exact filename in Research is lowercase (`lobbychanneldlgevent.gui`), while the Client literal is `LobbyChannelDlgEvent.gui`; actual installed package lookup/case behavior remains unobserved.

Research also contains `gui/framebase/main_frame.gui` (Blob `671a7fe8f122eaa86a3746d3dcf5c4f2e6effac0`, 10,391 bytes), but the decoded file has no ASCII or UTF-16LE `SubLobbyFrame`, `SubLobby` or `EventChannelBtn` string. Static Client code resolves `SubLobbyFrame/EventChannelBtn` against Main_Frame. This supplied descriptor does not close the live tree mismatch; do not infer a null lookup.

**Updated boundary:** selector descriptor and `2025Atelier,45,47` catalogue row are proven in Research; visible ImageButton→native callback registration, active duplicate/region selection, selector row→TypeID47 slot +0x90 invocation, actual installed resource resolution and live activation remain unproven. The selected-row callback → TypeID47 factory/slot +0x90 remains unproven. Full provenance and next discriminator: [R188607_Lobby_Channel_Selector_Descriptor_Crosscheck.md](R188607_Lobby_Channel_Selector_Descriptor_Crosscheck.md).

## 25. 2026-12-26 — EventChannelListInfo regex capture and tree-key mapping

### 25.1 Load and matcher
- Embedded path `script/EventChannelListInfo.txt`: VA `0x141ECE950`.
- Lobby init `0x14123BB47` calls loader `0x141058AB0`; returned object stored at `0x142B40AD0`; parser body `0x141057C20`.
- Line reader `0x141A097D0` at `0x141057DB0` skips lines beginning `//`.
- Regex at `0x141CD19C8`: `(.+?),(.+?),(.+?)`.

### 25.2 Logical-to-absolute result slots
The vector at `[rsp+0x100]` uses 0x18-byte records. Helper `0x14008EBB0` returns `begin+(logicalIndex+2)*0x18` after bounds checking. Matcher `0x1400D7BB0` calls the helper with logical index 0 at `0x1400D7D69` and `0x1400D7D7D`, then compares the returned begin/end against the entire input-line iterators `[rbx+0x18]` and `[rbx+0x20]`. Absolute slot2 is logical result0/full match; slots3/4/5 are regex capture groups1/2/3.

### 25.3 Group 1 — control name
When vector count > 3, parser selects slot3 (`+0x48`) at `0x141058303–0x141058314`; `0x14008ECB0` copies its submatch and `0x14002AFF0` appends it at `0x141058345`. For the Research row this is `2025Atelier`.

### 25.4 Group 2 — order / first tree
When count > 4, parser selects slot4 (`+0x60`) at `0x141058093`; CRT `atoi` IAT `0x141C67320` is called at `0x141058248`. The integer becomes the `+0x20` key in a 0x50-byte first-tree node inserted via `0x14002A880` at `0x14105870C`. For the catalogue row capture2 is order `45`.

### 25.5 Group 3 — Event Channel type / second tree
When count > 5, parser selects slot5 (`+0x78`) at `0x1410583D7`; `atoi` is called at `0x14105858C`. The integer becomes the `+0x20` key in a 0x48-byte second-tree node inserted via `0x14002A880` at `0x141058824`. For the catalogue row capture3 is `47`, named `EVENT_CHANNEL_TYPE` in the Research header.

This proves key47 is in the second native tree, but it is a Client resource key, not wire opcode47, PartyType148/149 or TeamIndex1. Independent TypeID47 factory support maps key47 to `CTRWinterChannel2025Dlg`; the selected-row callback supplying this key to that factory remains unproven.

### 25.6 Open edges
Tree lookup consumers; `2025Atelier` name-to-active-duplicate ImageButton binding; which duplicate is visible/hit-tested; selected-row callback to TypeID47 vtable slot `+0x90`; visible Lobby EventChannelBtn callback registration; and installed mixed-case resource path/overlay. No Server opcode/ACK/PartyType/LOGIN_OK/DB/schedule/reward change is justified.

Full proof: [EventChannelListInfo Native Parser Trace](R188607_EventChannelListInfo_Native_Parser_Trace.md) §§1–7.

## 26. 2026-12-26 — CompetitionEvent PointGathering callback roots: RankAck, TeamPointAck and +0xD8

The parser/global-object virtual calls previously grouped as unnamed consumers now have a sharper boundary.

- **RankAck-named routine:** VA `0x141622080` uses .rdata string `onRecvCompetitionEventPointGatheringRankAck (%d)(%d)` at `0x1416220B9` (string VA `0x141F4C518`) and `...RankAck vector size (%d)(%d)` at `0x141622111` (string VA `0x141F4C4D0`). After collection-size calculations/tree traversal it calls the global object `0x142B40AD0` subobject `+0x30` vtable slot `+0x168` at `0x1416221B3`.
- **TeamPointAck-named neighboring routine:** VA `0x141622030` logs `onRecvCompetitionEventPointGatheringTeamPointAck (%d)` at `0x14162203D`, but dispatches to a different receiver: result of `0x14123C030` + `0x2D00` + `0x30`, virtual slot `+0x160` at `0x14162206E`. The R188607 table maps the TeamPoint ACK raw426 → logical1632 and request raw1132 → logical1826. Server `CompetitionEventHandle.Handle_TeamPointGathering` constructs that TeamPoint ACK.
- **Unnamed +0xD8 routine:** VA `0x1416369F0` updates a keyed tree from 16-byte records (u16 key at `+0`, dword value at `+8`, target-node value at `+0x20`), then calls the global object's `+0x30` subobject vtable slot `+0xD8` at `0x141636B26`. Its business meaning remains unassigned.

The RankAck label does not provide its exact outer wire ID; the inspected logical opcode enum/R188607 table have a TeamPoint req/ACK pair but no named RankAck mapping. The raw2184 parser uses a separate connection-owned receiver root and callback-slot range, so do not treat any of these neighboring CompetitionEvent routines as raw2184 nested command handlers. Full distinction, offsets and source evidence: [Raw2184 Protocol Deep Dive](R188607_PointGathering_Raw2184_Client_Protocol_Deep_Dive.md) §14.


## 27. 2026-12-26 — EventChannelListInfo vector, child map and selected-name activation

This section follows the already-proven §25 parser output into the Event Channel child loader. It does not close the visible mouse/callback registration edge.

### 27.1 Parser storage and ordered vector

- Parser state is passed as outer catalogue object +0x40; global outer object is 0x142B40AD0.
- Parser-state +0x00/+0x08/+0x10 holds output vector begin/end/capacity; +0x18 is the persistent TypeID-keyed RB-tree sentinel; +0x20 is count/state.
- A stack-local order tree at [rsp+0xE0] uses 0x50-byte nodes keyed by the source order field. Its payload carries TypeID and control-name string.
- After parsing, the tree is traversed in ascending order at 0x14105886F–0x14105890F; each output-vector record is 0x28 bytes with TypeID DWORD at +0x00 and std::string at +0x08. The temporary order tree is freed at 0x14105893E–0x141058950.
- The persistent type tree is a separate 0x48-byte-node RB tree keyed by TypeID at node +0x20, with control-name string value starting at +0x28. Destructor 0x141058A30 destroys vector strings in 0x28-byte strides and separately destroys parser-state tree +0x18.
- For 2025Atelier,45,47, order 45 determines vector ordering, TypeID 47 is the persistent type-key, and the output record carries {47, "2025Atelier"}.

### 27.2 EventChannelBtn calls the child builder

The EventChannelBtn branch invokes 0x1410620D0 at 0x141243039 with RCX=[CTRLobbyUI+0x2C80] and EDX=1, after the preloaded LobbyChannelDlgEvent child has been shown. The builder:
1. Checks child root context +0x10 at 0x141062115; null returns before descriptor iteration/factory.
2. Reads EventChannelListInfo object from context +0x18 and vector begin/end from catalogue +0x40/+0x48.
3. Iterates 0x28-byte {TypeID, name} rows; name at +0x08 is resolved against child GUI using 0x1416D6E10 at 0x1410621BE.
4. Passes the row TypeID through pre-factory validator 0x141058C50 at 0x1410621E3; only rows passing the validator continue to factory 0x141059330 at 0x1410622D1.

### 27.3 Name-keyed association map is not an event callback map

The builder assembles {name, TypeID, GUI-control pointer, name} and inserts it in child context +0x20 through 0x141063960 at 0x14106235F. The helper compares existing name keys with 0x140036910, allocates 0x70-byte nodes, and stores:
- name key at node +0x20;
- TypeID at +0x40;
- GUI-control pointer at +0x48;
- second name string at +0x50.

Existing equal name keys return their existing node. This confirms a name→TypeID/control lookup map, not a mouse callback registration or proof that either duplicate serialized 2025Atelier descriptor is hit-tested.

### 27.4 Second phase: selected name → TypeID dispatcher → control state

With EDX=1 from EventChannelBtn, the builder enters its second phase after constructing the name map. It reads/compares the child context's current selected-name state at +0x40; the active selection tuple uses TypeID +0x30 and GUI pointer +0x38. A prior active control can be cleared through 0x1416D4610(false) at 0x14106246F.

For a matching name-map node, the loader copies node TypeID/name/control pointer through helper 0x141062ED0 into child context +0x30 at 0x141062605, then calls TypeID dispatcher 0x141059540 at 0x141062651. If AL=1, it sets the matching control through 0x1416D4610(true) at 0x14106265E and records selected TypeID/control pointer at context +0x30/+0x38.

This proves the native selected-name-to-TypeID activation half of the route. It does **not** identify the code that writes child-context selected-name +0x40, nor the visible ImageButton input/callback that should choose 2025Atelier. The TypeID dispatcher's TypeID-keyed lookup context is not assumed to be the same tree as the parser's persistent TypeID/name tree at catalogue +0x58; a direct link remains unproven.

### 27.5 Exact proof boundary

**Confirmed:** ordered parser vector layout/lifetime; EventChannelBtn call to the child builder; per-row GUI name lookup; pre-factory validation; TypeID factory invocation; child context name-keyed association map; second phase matching the selected name and invoking TypeID dispatcher/control-state activation.

**Still open:** the writer/source of selected-name childContext+0x40; the hit-tested duplicate descriptor and its event/command callback; actual runtime selector-resource path result; and live EventChannelBtn click → selected row. No Server opcode, ACK, DB, PartyType or LOGIN_OK changes were made.


## 28. 2026-12-27 — State-refresh selector code is randomized-slot storage, separate from the visible row input path

The process-wide manager returned by `0x140C9C520` (global object `0x142B104A0`) has two encoded ten-record stores. First setter/getter: `0x140CA0C50` / `0x140CA0E90`, array pointer `+0x80), encoded index `+0x38/+0x40/+0x48). Second pair: `0x140CA0D40` / `0x140CA0E20`, array pointer `+0x68), index `+0x50/+0x58/+0x60).

The setters call PRNG `0x1419FFE40`, multiply its normalized output by 10 and select a storage slot 0–9. They store the encoded slot index, then write EDX into that one 24-byte record. Getters only decode the saved index and return the value from that record; they do not call PRNG. This is randomized-slot current-value storage, **not** a random channel candidate picker and not a time bucket.

### 28.1 TypeID47 selector-state writer and reader

- TypeID47 dispatcher case `0x141059CD0` writes first-store code `0x55` at `0x141059CEB), and separately writes `0x147` to the second store at `0x141059CF8`.
- Lobby refresh method `0x14123F480` reads first-store value at `0x14123F541`. Its state-switch table routes code `0x55` to Event Channel state branch `0x14123F81E`.
- The branch shows the cached child and runs `0x1410620D0` with EDX=0 at `0x14123F886); it then gets the same stored code at `0x14123F88E` and calls `0x141062F70` at `0x14123F8A5`.
- `0x141062F70` maps code `0x55` to TypeID 47, directly searches persistent catalogue tree `+0x58`, reads the stored name, resolves the child name-map entry and dispatches TypeID47.

Other Event Channel state-9 inputs include codes `0x0B,0x0D,0x15,0x16,0x17,0x19,0x1E,0x1F,0x20,0x3B`, which map to other TypeIDs. This is an internal state-code domain, not a wire opcode table.

### 28.2 Keep it separate from EventChannelBtn click

The visible EventChannelBtn name branch in `CTRLobbyUI::onButtonClick` calls child builder `0x1410620D0` at `0x141243039) with EDX=1. That path invokes the builder's selected-name second phase, which uses child-context `+0x40). Its writer and actual GUI input/callback registration remain unresolved.

The state-refresh branch above calls the same builder with EDX=0 and then separately activates the TypeID decoded from the manager's stored selector code through `0x141062F70`. It is not proof of mouse selection and does not identify the selected-name `+0x40) writer.

One additional code-`0x55` writer exists at `0x14162007B` in function `0x14161FB00`; its business meaning has not been established. The second-store value `0x147` remains unassigned.

**Next:** resolve the selected-name `+0x40) writer and actual selector GUI event/command; separately identify the second-store value `0x147) only if its producer/consumer leads directly to G01 UI behavior. Do not revisit PRNG/time-bucket or conflate state refresh with row clicks.


## 2026-12-27 — Resource-side EventChannelBtn and selector records

Research main revision `b3d8e191e06aadc5932c1b74cd3066180571bceb` contains the Lobby resource `gui/lobby/lobby.gui` (Blob `e953f3c82345410055149b2c73b13e2387805e8d`) with two `ImageButton / EventChannelBtn` records at offsets 2,363 and 51,103. The child `gui/lobby/lobbychanneldlgevent.gui` (Blob `c6f99c6b7d252cec8d447a76006545c7e796928c`) contains two `ImageButton / 2025Atelier` records at offsets 19,207 and 33,651. The third root occurrence at 61,477 is the sprite filename, not a third control.

This closes resource-side name availability only. Duplicate runtime identity, installed package resolution, native pointer correlation and event registration remain open. The existing listener-vector broadcaster/vtable compatibility is still only a candidate bridge. See Frontier §44.8 and run the resource acceptance script for static blob/offset regression.
