# G01 — Atelier child Dialog state-refresh short-circuit (2027-01-02)

## Scope and evidence

- Target: TalesRunner R188607, Type47 / 2025 Atelier.
- Client executable: `trgame_unpacked(1).exe`
- SHA-256 verified in this pass: `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`
- Analysis is static disassembly only. No Client runtime memory, build, database, or Server source was changed.

## Confirmed call chain

1. Type47 SelectMode initialization calls the generic GUI loader at `0x140D4DEFA`.
2. Generic loader `0x1413E1CA0` parses the GUI descriptor and calls materializer `0x1416DC600` at `0x1413E2079`.
3. When the requested ControlID is not already materialized, `0x1416DC600` creates the Dialog via factory `0x140194C60` (call at `0x1416DC71A`) and marks the new-object path with local flag `[rbp-0x2c]=1` at `0x1416DC6E9`.
4. After descriptor controls/children have been materialized, `0x1416DC600` checks that new-object flag at `0x1416DD15E` and calls `0x1417038F0` at `0x1416DD16F`, passing the GUI Manager and the newly created Dialog pointer.
5. Manager update `0x1417038F0` first checks Manager+`0x355 == 1`. Manager constructor `0x141702060` initializes Manager+`0x354/+0x355` to `1/1`, so this gate is enabled by default.
6. The update then compares the currently observed dimensions/state values against the cached values. If both pairs match, it returns at `0x141703924` before reaching the recursive render-state synchronization.
7. If the dimensions differ, the update recalculates Dialog/viewport geometry. For a newly created Dialog with the expected state marker (`Dialog+0x48 == 2`) it tail-jumps to `0x1416D9470` at `0x1417039FF`.

## Why this matters to the blank child UI

- Renderer `0x1416D9580` traverses the Dialog subtree and invokes a control's draw routine only when `(flags+0x18 & 0x6) == 0x6`.
- Base control constructor `0x1416D6820` initializes the flags field to zero. The materializer's visible setter sets bit `0x2`, but on a visibility transition it clears bit `0x4` (setter `0x140E6B520`).
- Recursive synchronization `0x1416D9470` sets bit `0x4` unless lock bit `0x100` is set, then recurses over the child list at `+0x88`.
- Therefore the new Dialog materializer does request a state refresh, but the refresh is conditional on a dimension/state change. If Type47 creates the child while the cached dimensions are already current, Manager update can short-circuit and leave controls with bit `0x2` but without the renderer-required bit `0x4`.

This is a **leading, source-supported hypothesis** for the observed parent-shell/child-content split. The static evidence proves the short-circuit and the render mask; it does not yet prove the actual flags on the user's running SelectMode Dialog or exclude every indirect/virtual path that might synchronize it.

## Corrected prior interpretation

The earlier proposed route through `0x14191C3C0 -> 0x1418FBA60` is not evidence of an Atelier navigation refresh. The continuation reaches `0x14191C920`, whose log callsites identify `CTRGameApplication::doScreenCapture` and `CTRRhaonUserReportListenerList::fireOnCaptureScreenshotComplete`. This is a screenshot/capture path and must not be treated as a normal Type47 navigation callback.

A separate display-dimension update path calls recursive sync on the Manager root at `0x14170441D`; it is relevant when dimensions change, not proof that opening Atelier triggers it. The screenshot continuation's sync at `0x1418FC966` is likewise not a navigation proof.

## Independent RoomInfo resource gate

- SelectMode's vtable+0x130 target `0x140D4A440` calls `0x14020A920` with the stored `Atelier_roominfo.txt` path and returns that helper's Boolean.
- `0x14020A920` initializes a text-file object via `0x141A093C0`, then calls `0x141A09570`. That path attempts VFS/file lookup through `0x1419C90E0` (including the lower-level path resolver calls `0x140608F30` / `0x14060B450`).
- The loader returns false when the file lookup yields no stream; on a found stream it reads the header/BOM and proceeds. This is a local mounted-resource/open gate, not a Server packet or DB gate.
- The EXE embeds the path string `script/EventChannel/Winter2025/Atelier_roominfo.txt`. The executable alone does not prove that this exact file is present in the running client's mounted resource package, nor does the current static pass prove the runtime open result.

## Decision

Do **not** change the Server, SQL, opcode mappings, or TodayGame ACK from this evidence. The more direct candidate is the child Dialog render-state refresh short-circuit; RoomInfo file-open failure remains a separate possible stop before local Join-row materialization.

## Next static actions

1. Trace all writes to the control flags field `+0x18` and all indirect/virtual routes capable of restoring bit `0x4`; confirm whether a newly materialized nested Dialog can receive that bit without `0x1416D9470`.
2. Trace the exact Type47 Parent/SelectMode creation sequence through `0x1416DC600` and the Manager update, preserving the resolved Parent pointer and Dialog state marker.
3. Identify the cached-dimension source and whether any normal channel-navigation call updates those values before/after the child Dialog is materialized.
4. Continue the RoomInfo file resolver at `0x1419C90E0` only after the render-state path is bounded; avoid speculative resource repacking.
5. If the remaining static evidence confirms a missing bit-`0x4` initialization on new nested Dialogs, implement the smallest profile-neutral Client-side-independent Server change only if applicable; otherwise prepare a narrowly scoped Client resource/GUI load diagnosis. No Client patch is authorized by this report.

## Verification boundary

- Static disassembly checked against the SHA above.
- No source code, DB, resource pack, EXE, or opcode table changed.
- No Release build or live Client test was performed.


## Addendum — core control-flag writers bounded

A second pass over the GUI control implementation region (`0x1416D6000–0x141700000`) refines the initial flag description:

- Base control constructor `0x1416D6820` first initializes `flags+0x18=0` at `0x1416D6846`, then on the ordinary unlocked path writes `0x2` at `0x1416D6949`. Thus the effective initial state is bit `0x2` only; renderer-required bit `0x4` is absent.
- Descriptor materialization at `0x1416DCD73` invokes virtual slot+0x8 with descriptor byte `+0xD9` (visibility). It later applies descriptor byte `+0xD8` to bit `0x1`; this property path does not set bit `0x4`.
- Visibility setter `0x140E6B520` and equivalent core routine `0x1416FCD12` update bit `0x2`; when visibility changes and lock bit `0x100` is clear, both clear bit `0x4`. They do not set it.
- Within the scanned GUI control implementation range, the only instruction sequence that sets bit `0x4` on the control flags field is `0x1416D9503` inside recursive sync `0x1416D9470`. Other flags writers in that range affect different bits (for example 0, 7, 10, 11, or 0x40).
- Recursive sync direct call sites remain self-recursion `0x1416D9553`, display-dimension update `0x14170441D`, screenshot capture `0x1418FC966`, plus the Manager-update tail-call at `0x1417039FF`. No direct Type47 navigation callsite to the recursive sync was found in this pass; indirect paths remain a proof boundary.

This strengthens the missing-bit hypothesis but does not prove the running SelectMode Dialog's flags. The earlier wording “base flags start at zero” should be read as the constructor's first write; the constructor then normally changes the final value to `0x2` before returning.


## Addendum — default viewport values and the post-load SetRect callback

### Manager update's initial dimensions

- The lazy initializer behind `0x14005AD20` creates the object used at global `0x142A8D228` through constructor `0x1419FFC90`.
- The object stored at global+`0x8` is allocated at `0x1419FFD15`; constructor writes width `0x500` (1280) at context+`0x0C` and height `0x3C0` (960) at context+`0x10`.
- The constructor then copies that packed width/height pair into context+`0x14`, +`0x1C`, +`0x24`, and +`0x2C`. In particular, the current pair read by Manager update at +`0x24/+0x28` begins equal to the baseline pair at +`0x0C/+0x10`.
- `0x1417038F0` compares current +`0x24/+0x28` against baseline +`0x0C/+0x10`; equality reaches its early return at `0x141703924`. Thus on the default, unchanged 1280×960 context the new-Dialog materializer's call is expected to short-circuit. A runtime display/viewport change can alter the current pair and take the refresh path; whether that happened in the user's session is not available from Server logs.

### SelectMode's geometry call does not supply the missing refresh

- After its RoomInfo load/materialization branch, SelectMode initializer calls rectangle setter `0x1416D82D0` at `0x140D4E062` to apply Parent Frame geometry.
- The setter finishes through the object's virtual slot+`0x110` (call at `0x1416D8444`). In the Dialog vtable at `0x141F613F0`, slot+`0x110` resolves to `0x140029BC0`, a no-op stub. It is not the viewport handler `0x141704200` and does not invoke recursive bit-state sync `0x1416D9470`.
- Therefore this post-load rectangle adjustment does not independently rescue the child's render eligibility.

### Refined conclusion and boundary

- Confirmed static mechanism: with unchanged default viewport pair, a newly created nested Dialog can pass through visible flag setup (bit0x2) and the materializer's Manager update can return before the recursive state sync that sets bit0x4.
- Confirmed no direct Type47 navigation call to `0x1416D9470` was found. The direct sync call paths remain the resize/viewport update at `0x14170441D`, screenshot capture at `0x1418FC966`, recursive self-call, and Manager-update tail path `0x1417039FF`.
- `0x14191C3C0 -> 0x1418FBA60 -> 0x14191C920` is screenshot processing, not an Atelier navigation callback.
- This remains a leading Client-side hypothesis. Server diagnostics cannot expose the live Client's context dimensions or Dialog flags; no runtime memory was captured. The separate RoomInfo local-file-open Boolean is still another independent gate.


## Addendum — viewport refresh method identified as GUI Manager virtual slot

- Global GUI Manager initialization starts at `0x141702060`; it installs primary vtable `0x141F62C88` at global object `0x142B642A0` and initializes the root Dialog at global+`0x90` with Dialog vtable `0x141F62FE8`.
- The primary vtable's slot+`0x30` resolves to `0x141704200`. This function reads the GUI viewport context, compares old/current dimension pairs, recalculates scale ratios at context+`0x98..0xA4` when they differ, invokes the rendering backend through Manager root+`0x90`, and directly calls recursive eligibility sync `0x1416D9470` at `0x14170441D`. It then reapplies the root rectangle and marks Manager controls dirty.
- This identifies `0x141704200` as the GUI Manager's viewport/dimension-change operation, distinct from Type47's SelectMode loader. It explains why a genuine viewport change can restore bit0x4 across the root subtree.
- The event-source/OS message that dispatches this virtual slot remains unresolved. No direct Type47 callsite or Type47-specific size change was found in the inspected initialization route. The normal Type47 sequence still loads SelectMode, runs the local RoomInfo gate/materializer, and applies a rectangle through Dialog slot+0x110 no-op.
- Keep the key conditional explicit: if an actual display/viewport change or another external path has already synchronized the root after child creation, the missing-bit hypothesis weakens. Server logs do not contain the Client's viewport generation or flags, so static proof cannot establish the live session state.
