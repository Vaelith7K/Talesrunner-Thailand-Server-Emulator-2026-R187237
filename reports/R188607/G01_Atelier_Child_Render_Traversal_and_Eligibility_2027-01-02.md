# G01 Atelier — Child render traversal and eligibility gate

Date: 2027-01-02 (Asia/Bangkok)
Client: `trgame_unpacked(1).exe`
SHA-256: `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`
Image base: `0x140000000`

## New static findings

### 1. SelectMode native loader has two separate success gates

At `0x140D4DE80`:
- `0x140D4DEFA` calls generic GUI loader `0x1413E1CA0`.
- The returned pointer is stored at SelectMode controller `+0x10` (`0x140D4DF02`).
- Null result follows cleanup at `0x140D4E91A`; this is the hard child-GUI load failure.
- Non-null result proceeds to the controller vtable method at slot `+0x130` (`0x140D4DF76`), whose Boolean result gates the subsequent call at slot `+0x158` (`0x140D4DF8F`). This second stage loads local RoomInfo and, on success, materializes local rows/controls into controller containers. It is not the same as loading the SelectMode GUI itself.
- The successful GUI-load path also computes geometry from the Parent Frame at `0x140D4E062` and writes the Parent/controller identifier into child GUI object `+0x208` at `0x140D4E06F`.

This distinguishes: (A) child Dialog load failure, from (B) local RoomInfo/row population failure. A failure in B explains missing Join rows, but does not by itself prove that the SelectMode Dialog object was not created.

### 2. Sylinder failure remains optional to the main page path

At `0x14016CF34`, the Type47 callback looks up Parent control `Sylinder`. If found, it builds the Atelier Sylinder GUI path and calls wrapper `0x1400C46F0`; that wrapper calls generic GUI loader `0x1413E1CA0` at `0x1400C4730`. The returned pointer is stored at Type47 owner `+0x248` (`0x14016CF85–0x14016CF8C`).

The code tests that pointer at `0x14016CFDC`. If null, it branches to `0x14016D074`, bypassing only Sylinder's MyAtelierBtn binding path. If non-null, it looks up `MyAtelierBtn` at `0x14016D02B` and binds its callback. The parent callback continues after the optional Sylinder block. Therefore Sylinder is not a proven whole-page gate.

### 3. Actual GUI container render traversal is now identified

The GUI root/container vtable at `0x141F62FE8` has slot `+0xF8 = 0x1416D9580`. This method:
- iterates the container's registered child-control list;
- reads each control's flags at `+0x18`;
- only invokes that control's virtual slot `+0xF8` when `(flags & 0x6) == 0x6`;
- calls the child's render virtual at `0x1416D9603`.

This is stronger evidence than the earlier hit-test traversal. It is the container's control-render dispatch loop, although it does not alone prove final GPU compositing or pixels.

### 4. Registration and traversal order contradict the simple Parent-over-Child theory

Root registration at `0x141703A10` inserts the new control at the head of its parent container's linked list:
- new node's previous link is set to the container sentinel;
- container head is set to the new node;
- old head's previous link is updated to the new node.

The render traversal at `0x1416D9580` starts from the tail link and follows each control's `+0x10` previous link toward the sentinel. Thus the order is oldest registered control first, newest registered control last.

The Parent Atelier root is created before its native child Dialogs. For controls registered into the same root container, this means Parent is traversed before later SelectMode/Sylinder children; the children are not simply drawn first and then covered by the older Parent. **The prior Parent-over-Child overdraw hypothesis is therefore contradicted by the observed registration/render traversal order at this container level.**

This does not prove that all visual layers are correct: child render eligibility, nested Frame/control state, clipping, texture alpha, and final renderer behavior remain separate.

### 5. A concrete render-eligibility flag remains to be traced

The base control constructor `0x1416D6820` initializes `[control+0x18] = 2` (unless its special flag path is active).
The visible setter `0x140E6B520` reads bit `0x2`; when visibility changes it sets/clears that bit and, when the special `0x100` flag is not set, clears bit `0x4`.
The render traversal requires both bits in mask `0x6`.

Do not assume bit `0x4` means "enabled" or "dirty" yet. Its semantics and the exact code that sets it for loaded Dialogs/controls are not proven. However, it is now a concrete Client-side eligibility condition to trace, rather than a generic guess about Z-order.

## Updated proof boundary

Confirmed from this exact Client binary:
- SelectMode GUI pointer null check and separate RoomInfo-population Boolean gate.
- Sylinder pointer null check and optional MyAtelierBtn binding path.
- Root/container render dispatch at vtable slot +0xF8 and per-child `flags & 0x6 == 0x6` eligibility.
- New root-control registration inserts at list head; render traversal walks from tail toward head.
- Parent-first / later-child-last order for controls registered into the same container.

Not confirmed:
- exact meaning and setter for flag bit `0x4`;
- whether each Type47 Dialog uses the same root container instance and exact parent argument in every load;
- whether nested GUI child controls satisfy the render mask at runtime;
- clipping/alpha or GPU-level final compositing;
- actual runtime success of either GUI loader in the user's installed Client;
- final cause of the blank Atelier page.

## Next exact callsites

1. Trace writes to control flags `+0x18`, especially bit `0x4`; start with the root registration callback at `0x141703A10` and its virtual call `[control vtable+0x40]` at `0x141703B30`, then the Dialog/Frame materializer and attach path.
2. Trace generic loader `0x1413E1CA0` into Dialog creation/registration to confirm the exact parent argument and which container receives Parent versus child Dialogs.
3. Trace child Dialog's own vtable +0xF8 implementation and nested child-control traversal.
4. Keep ResourceManager and server/DB paths unchanged unless these Client gates point back to them.

No Client, GUI resource, Server source, DB, or opcode map was modified. No build, repack, or live Client test was performed.


## Additional confirmation: generic GUI factory root-registration path

The generic loader's control materializer at `0x1416DC600` dispatches the Dialog control type to `0x140194C60` (`0x1416DC71A`). The factory:
- obtains the GUI Manager singleton;
- looks up an existing control by descriptor ControlID;
- when no existing control is found, constructs a new Dialog and calls `0x141703A10`;
- passes the manager's existing-control lookup result as the optional parent argument. On the new-control path that lookup result is null, so registration uses the Manager's root container (the `manager+0x90` path in `0x141703A10`).

The Type47 SelectMode/Sylinder loaders pass a ControlID and resource path string to this generic loader; the RDX argument is the resource-path string object, not a parent Dialog pointer. This supports treating newly created Type47 Parent/child Dialogs as separately registered root controls unless an existing ControlID lookup reuses an object. Their registration/render order can therefore be compared in the same Manager root list when IDs are distinct.

This confirms the generic factory path but does not prove the runtime ControlIDs are distinct or that every loader call created a fresh Dialog. Those remain static/runtime boundaries.


## 2027-01-02 correction — Type47 Dialogs are Parent children

The previous additional-confirmation section above inferred root registration when the Manager lookup result was null, but did not follow the actual Type47 loader argument. Further tracing shows Type47 supplies the Parent root ControlID to the generic materializer. The factory resolves that ID to the Parent object and passes the Parent pointer to registration. The normal Type47 new-child path is therefore nested under Parent+0x88, not Manager+0x90. The root-render-order observation in the earlier section cannot be used to infer nested Dialog order. See the authoritative report reports/R188607/G01_Atelier_ParentChild_Dialog_Nesting_and_Render_Path_2027-01-02.md.

The base control constructor note is also corrected: 0x1416D6820 initializes flags+0x18 to zero. Dialog factory adds 0x40/0x20; the descriptor Visible setter sets bit0x2 and clears bit0x4 when visibility changes. The recursive 0x1416D9470 state synchronizer restores bit0x4 through the child list. Generic materialization calls Manager update 0x1417038F0, but that method can return early when viewport dimensions already match the cache. The Manager resize path 0x14170441D and guarded transition path 0x1418FC966 can run the recursive synchronizer from the Manager root. Whether Type47 reliably reaches one of these post-load sync paths remains unresolved.
