# G01 Atelier — Parent/Child Dialog nesting and render eligibility

Date: 2027-01-02  
Client profile: R188607  
Executable: trgame_unpacked(1).exe  
SHA-256: 9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4

## Scope

Continue the static investigation of the R188607 2025 Atelier Type47 Lobby page that appears blank/empty. This report corrects the earlier interpretation that SelectMode and Sylinder are independently registered root Dialogs. No Server, DB, opcode, or Client resource changes were made.

## 1. Native Type47 loaders pass the Parent root ControlID

- Type47 SelectMode initialization calls controller virtual slot +0x80 at 0x140D3F635. The argument is derived from the Atelier Parent controller's root GUI ControlID; it is not a null parent argument.
- The Sylinder path similarly resolves the Parent root ID before invoking its GUI loader wrapper at 0x1400C46F0 / generic-loader callsite 0x1400C4730.
- SelectMode's descriptor materializer then creates its own Dialog object, aligns its geometry against the Parent's Frame control named SelectMode (alignment path around 0x140D4E062), and stores the Parent/controller ID on child controller state.
- The Parent GUI still contains stale textual SubDlgRouteJ/N paths pointing to 2024 Nightmare resources. The native Type47 path explicitly supplies Atelier SelectMode/Sylinder resources; there is no evidence those stale route strings override these native calls.

## 2. Generic Dialog factory resolves the supplied Parent and registers a child

The generic load path is 0x1413E1CA0 → Dialog descriptor materializer 0x1416DC600 → Dialog factory 0x140194C60.

- The materializer checks the relevant ControlID in GUI Manager. If no matching object exists, it selects the Dialog factory and passes the resolved Parent object pointer as the optional parent argument.
- The factory allocates a new Dialog object (it does not reuse the Parent Dialog as the child), initializes its dimensions/type fields, sets Dialog vtable 0x141F613F0, then calls GUI Manager registration 0x141703A10.
- Registration uses the non-null Parent pointer: the new Dialog stores Parent at child+0x80 and is inserted into Parent's child list at parent+0x88. A null parent would instead select the Manager root container at manager+0x90.
- Therefore the normal new-object Type47 SelectMode/Sylinder path is Parent → child Dialog, not two independent roots. Runtime ControlID reuse is still possible in the general factory, but the Type47 path and resource descriptor are consistent with the intended nested Dialog route.

This supersedes the previous report's tentative note that the new Type47 Dialogs should be compared as separately registered Manager roots.

## 3. Nested Dialog render traversal

- Dialog vtable 0x141F613F0 uses the same +0xF8 render traversal implementation 0x1416D9580.
- The traversal walks the current container's child list. It invokes each child control's virtual +0xF8 only when (flags_at_+0x18 & 0x6) == 0x6.
- Because a Dialog child is attached to the Parent's +0x88 list, it is reached by the Parent Dialog's recursive render traversal. The earlier root-container Parent-before-child ordering observation does not establish nested Dialog draw ordering.
- This is GUI traversal evidence. It does not establish final GPU compositing, clipping, or alpha behavior.

## 4. Render eligibility bit 0x4 and update path

- 0x1416D9470 is the state synchronizer that sets bit 0x4 in control flags at +0x18 (when lock bit 0x100 is not set) and recursively applies the state to controls in the current Dialog's child list at +0x88.
- The renderer requires both bit 0x2 and bit 0x4.
- Visible setter 0x140E6B520 changes bit 0x2. When visibility changes and lock bit 0x100 is absent, it clears bit 0x4, so a later state-sync is required to restore render eligibility.
- Generic Dialog materialization calls Manager layout/update 0x1417038F0 at 0x1416DD16F after creating a new Dialog and its descriptor controls.
- Dialog factory sets [dialog+0x48] = 2 and [dialog+0x4C] = 2. In the Manager update path, a non-null parent does not by itself prevent the 0x1416D9470 tail-call: the [control+0x48] == 2 branch allows it when that layout-update path reaches its state-sync tail.
- However, 0x1417038F0 has an early return when its cached/current display dimensions already match. In that case the per-materialization call may not reach the state synchronizer.
- A separate Manager-wide path at 0x14170441D calls 0x1416D9470 on the Manager root container during a display/viewport change; because the helper recurses, it refreshes nested Dialogs too.
- Another UI transition path at 0x1418FC966 calls the same helper on Manager root container, but only when Manager byte +0x354 is nonzero and an upstream transition predicate passes. The exact Type47 transition that sets/clears this Manager flag has not yet been identified.

### Interpretation

A concrete failure mode is now isolated: a new Dialog can be created, have its visible bit set, and be attached correctly, but still not pass the render mask if bit 0x4 is not restored after the Visible setter clears it. The generic materializer does request a Manager layout update, but that call can early-return when dimensions are unchanged. A subsequent Manager-wide sync would restore bit 0x4; whether Type47 reliably triggers that sync is the next proof target.

This is a strong candidate path, not a confirmed root cause. Static analysis has not established the exact live state of the Manager flag or the dimensions/transition branch during the user's test.

## 5. Corrected base-constructor note

The earlier worklog said the base control constructor initializes flags at +0x18 to 2. Rechecking the code shows the base constructor 0x1416D6820 initializes the flags field to zero. The Dialog factory then ORs 0x40 and 0x20; the descriptor materializer calls the Visible setter to establish bit 0x2. The setter's visibility transition clears bit 0x4. This corrected sequence is the basis for the state-sync analysis above.

## Proof boundary / not done

Confirmed statically:
- Type47 native child loaders use the Parent root ControlID.
- Generic Dialog factory creates a new child Dialog and registers it under the resolved Parent when the Parent pointer is supplied.
- Dialog render traversal recurses through its nested child list and applies the 0x6 render eligibility mask.
- The Visible setter clears bit 0x4 on a visibility transition; the recursive state synchronizer sets it.
- Generic child Dialog materialization calls Manager layout/update after its controls are materialized.
- Manager layout/update can early-return on unchanged dimensions; Manager resize and a guarded UI transition path can run the recursive state synchronizer over the Manager root subtree.

Not confirmed:
- whether the user's actual Type47 navigation enters a Manager-wide sync path after creating SelectMode;
- which runtime branch is taken for the Manager's +0x354 UI-transition flag;
- actual child Dialog flags and render calls in the user's installed Client session;
- resource-pack lookup success or final GPU/clipping behavior;
- final root cause of the blank Atelier page.

No Client binary, GUI resource, Server source, database, opcode table, or executable was changed. No build, repack, debugger session, or live Client test was performed.

## Next investigation

1. Trace writes and transition ownership of GUI Manager byte +0x354, then connect that transition to Type47 Event-channel navigation.
2. Confirm whether the per-child materializer Manager update early-returns for the stable current viewport and whether another sync follows.
3. Trace render state of Parent Frame SelectMode, nested Dialog root, and its controls through the 0x1416D9580 recursion; look for clip/visibility/lock differences.
4. If the child subtree is proven render-eligible, return to the SelectMode RoomInfo Boolean gate and exact ResourceManager resolution path.


## 2027-01-02 — Manager-wide state-sync gates are initialized enabled

- Followed the Manager constructor 0x141702060 to its final field initialization. It writes WORD 0x0101 to absolute address 0x142B645F4, which is Manager+0x354. Therefore Manager byte +0x354=1 and byte +0x355=1 from initialization; this is not an uninitialized false flag.
- The state-context getter 0x140B77B50 lazily initializes global context at 0x142AEBEA0. Its initializer writes WORD 0x0101 at context+0x80 (absolute 0x142AEBF20), so context byte +0x80 is also initialized to 1.
- Update caller 0x14191C3C0 calls 0x140B77B50, passes the returned context to 0x1418FBA60, then branches on that update's Boolean return.
- In 0x1418FBA60, a later gate at 0x1418FC93A checks context+0x80. If nonzero, it retrieves the GUI Manager; Manager+0x354 is then checked at 0x1418FC94D. Since the Manager constructor initializes that byte to 1, this path can call 0x1416D9470 on Manager root container at 0x1418FC966.
- 0x1416D9470 recursively synchronizes bit0x4 through nested controls. Therefore the global root-subtree refresh path is enabled by default at the Manager/context initialization level.
- Important proof boundary: 0x1418FBA60 has earlier conditional exits before 0x1418FC93A; no static proof yet shows every Type47 navigation reaches that late branch. Also the actual timing/call frequency of the update caller must be correlated with Type47 channel navigation.
- Updated interpretation: bit0x4 remains a conditional render-eligibility hypothesis, but the Manager-wide sync is not disabled by default. If Type47 route reaches 0x1418FC966 after child Dialog creation, it should refresh the nested SelectMode/Sylinder subtree and this hypothesis becomes weak.
- Next: trace the Type47 event-channel transition into 0x14191C3C0 / 0x1418FBA60 and prove whether the update reaches 0x1418FC966. If it does, stop prioritizing bit0x4 and return to the SelectMode RoomInfo Boolean/resource-resolution gate.
