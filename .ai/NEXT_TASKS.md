# CURRENT G01 NEXT ACTION — Atelier Parent/Child Dialog render eligibility (2027-01-02)

**Primary goal:** resolve the R188607 Type47 2025 Atelier blank page from the supplied Client executable. Continue static analysis; do not ask the user to install/run a debugger.

## Authoritative correction: child Dialogs are nested under Parent

- Type47 passes the Parent root ControlID to the SelectMode/Sylinder generic loader.
- Generic factory 0x140194C60 creates a new child Dialog and passes the resolved Parent object to registration 0x141703A10.
- Registration stores Parent at child+0x80 and inserts into Parent+0x88. The children are not independent roots on the normal new-object path.
- Dialog vtable 0x141F613F0 slot+0xF8 uses recursive renderer 0x1416D9580.
- This corrects the earlier root-registration theory. Details: reports/R188607/G01_Atelier_ParentChild_Dialog_Nesting_and_Render_Path_2027-01-02.md.

## Current strongest candidate: render bit0x4 is not restored after visibility changes

- Renderer requires (flags+0x18 & 0x6)==0x6.
- Visible setter 0x140E6B520 sets/clears bit0x2 and clears bit0x4 on a visibility transition.
- Recursive state synchronizer 0x1416D9470 restores bit0x4 to a control subtree.
- Child Dialog materializer calls Manager update 0x1417038F0 after constructing child controls. Dialog factory supplies +0x48=2 / +0x4C=2; if update reaches its state-sync tail, a nested Dialog may receive bit0x4.
- Manager update can early-return when display dimensions are unchanged. Manager resize path 0x14170441D and guarded transition path 0x1418FC966 also call the recursive synchronizer on Manager root.
- Exact owner/setter for Manager byte+0x354 and whether Type47 navigation triggers the guarded transition sync remain unknown.

## Next static-only tasks

1. Identify writes/ownership for GUI Manager byte+0x354; resolve the predicate around 0x1418FC966 and connect it to Event Channel / Type47 page transition.
2. Verify if the child materializer's 0x1417038F0 call early-returns under the normal stable viewport, and whether any following Manager-wide sync occurs.
3. Trace render state of Parent Frame SelectMode, nested Dialog root, and its controls through the 0x1416D9580 recursion; look for clip/visibility/lock differences.
4. If the child subtree is proven render-eligible, return to the SelectMode RoomInfo Boolean gate and exact ResourceManager resolution path.

## Keep separate / do not repeat

- PartyType148, useCompetitionEvent34, Schedule, PlayerCount, PartyInfo/TodayGame ACKs, and broad opcode mapping were checked; do not alter without contrary evidence.
- Client resources include Atelier RoomInfo rows and the matching SelectMode descriptor; no Server packet currently supplies the static Join_1..10 catalogue.
- No raw207 QuickJoin request observed; do not invent RoomKind/MapInfo values.
- TR Auction command4/command5 and SeasonPass tests are separate from initial Type47 rendering failure.
- Type155 and other work groups remain paused.
- Do not patch Parent SubDlgRouteJ/N or change Server/DB/opcodes on current evidence.

**No action is required from the user.** Continue static executable analysis; no debugger install, runtime pointer capture, SQL change, repack, or Client resource patch is requested.
