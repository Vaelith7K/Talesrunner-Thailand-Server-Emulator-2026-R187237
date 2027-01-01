# CURRENT G01 NEXT ACTION — Type47 native child activation / visibility (2027-01-02)

**Primary goal:** resolve Lobby Event → 2025 Atelier blank/empty page from the R188607 Client's actual native execution path. Continue static analysis; do not assign debugger or executable inspection steps to the user.

## Correction: do not patch Parent SubDlgRouteJ/N yet

The Parent Research GUI contains stale SubDlgRouteJ/N paths pointing to 2024 Nightmare children. However, Type47 native code supplies explicit Atelier child paths to dedicated loaders:
- SelectMode constructor at 0x140D4DA10 receives the Atelier SelectMode GUI path; loader call is 0x140D4DEFA.
- Sylinder is resolved by the Type47 callback and loaded through 0x1400C46F0 / 0x1400C4730.

The stale route strings are a genuine static resource inconsistency, but current evidence does not prove that they override the direct Type47 paths. Do not change/repack them as the first fix. See `reports/R188607/G01_Atelier_ParentRoute_vs_NativeChildLoad_Correction_2027-01-02.md`.

## Next static-only investigation

1. SelectMode: trace from Parent callback 0x140D3FB32 into 0x140D4DE80, the GUI loader call 0x140D4DEFA, the returned pointer/store at controller+0x10, and every success continuation that attaches, registers, shows or hides the child.
2. Sylinder: trace Parent control lookup around 0x14016CF34, loader call 0x1400C4730, return/store at owner+0x248, and MyAtelierBtn lookup around 0x14016D02B. Keep its failure boundary separate from the Parent page.
3. Determine whether child Dialogs are inserted as independent roots or parented under the Parent Frame. Trace the exact show/hide calls and relevant flags.
4. For any Z-order hypothesis, inspect the GUI Manager's actual render traversal and draw submission order. Hit-test traversal and list insertion order alone do not prove GPU overdraw.
5. Continue ResourceManager path lookup only to establish the precise pack/loose-file lookup semantics. Do not infer installed-pack presence from Research repo blobs.

## Keep separate / do not repeat

- PartyType148, useCompetitionEvent34, Schedule, PlayerCount, broad opcode mapping and current ACK serializers were already checked; do not change without contrary evidence.
- No raw207 QuickJoin request has been observed. Do not invent RoomKind/MapInfo values.
- Keep TR Auction command4/command5 and Kind19 SeasonPass tests separate from the root page.
- Type155 and other groups remain paused.

**No action is required from the user.** Continue reading the supplied Client statically; no debugger installation, runtime pointer capture, SQL change, or Client resource patch is requested.


## 2027-01-02 — New render traversal evidence (continue here)

- Exact Client binary re-materialized and SHA-256 rechecked: `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`.
- SelectMode: GUI loader at 0x140D4DEFA -> pointer controller+0x10; null -> cleanup. Non-null -> vtable+0x130 RoomInfo load Boolean; only true -> vtable+0x158 row materialization. Geometry is applied at 0x140D4E062 and Parent/controller ID stored at child+0x208.
- Sylinder: lookup Sylinder at 0x14016CF34; loader at 0x1400C4730; result stored owner+0x248; null branch at 0x14016CFDC skips optional MyAtelierBtn binding and continues. Do not treat Sylinder as whole-page gate.
- Actual root-container render dispatch: vtable 0x141F62FE8 slot+0xF8 -> 0x1416D9580. It walks registered controls and calls child virtual+0xF8 only when flags+0x18 satisfy (flags & 0x6)==0x6.
- Registration at 0x141703A10 inserts newly registered controls at list head; renderer starts at tail and follows previous links. For the same container, older Parent is traversed before later SelectMode/Sylinder children. This contradicts the simple theory that Parent is drawn after and covers those children.
- New concrete gate: bit 0x4 in control flags+0x18 is required by renderer alongside bit0x2. Visible setter 0x140E6B520 manages bit0x2 and clears bit0x4 on a visibility transition when flag0x100 is not set. Meaning/setter for bit0x4 remains unknown.
- Detailed evidence: `reports/R188607/G01_Atelier_Child_Render_Traversal_and_Eligibility_2027-01-02.md`.
- Next: trace bit0x4 writes and Dialog/Frame attach virtual slot+0x40 at 0x141703B30; confirm generic loader's parent argument and per-dialog root container; trace nested control render path.
- Do not patch Parent routes or infer Z-order; no Server/DB/opcode changes justified yet.


- Additional confirmation: generic loader materializer 0x1416DC600 dispatches Dialog to factory 0x140194C60. On new ControlID (no existing object), factory calls registration 0x141703A10 with null optional parent, which uses Manager+0x90 root container. The Type47 child loader's RDX is the resource-path string object, not a parent Dialog pointer. See updated report `reports/R188607/G01_Atelier_Child_Render_Traversal_and_Eligibility_2027-01-02.md`.
