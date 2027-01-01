# CURRENT G01 NEXT ACTION — Prove Atelier Type47 state refresh and RoomInfo load (2027-01-02)

**Primary goal:** resolve the R188607 Type47 2025 Atelier blank page from the supplied Client executable. Continue static analysis only; do not ask the user to install/run a debugger.

## Established Parent/Child structure

- Type47 passes the Parent root ControlID to SelectMode/Sylinder child loaders.
- Generic factory 0x140194C60 creates a new child Dialog and passes the resolved Parent pointer to registration 0x141703A10.
- Registration stores Parent at child+0x80 and inserts into Parent+0x88. These are nested Dialogs, not independent Manager roots.
- Dialog vtable 0x141F613F0 slot+0xF8 uses recursive renderer 0x1416D9580.
- Detailed report: reports/R188607/G01_Atelier_ParentChild_Dialog_Nesting_and_Render_Path_2027-01-02.md.

## Render eligibility: current proof boundary

- Renderer requires (flags+0x18 & 0x6)==0x6.
- Visible setter 0x140E6B520 sets/clears bit0x2 and clears bit0x4 on a visibility transition.
- Recursive state sync 0x1416D9470 restores bit0x4 throughout a Dialog subtree.
- New Dialog materialization calls Manager update 0x1417038F0; that update can early-return when cached/current display dimensions match.
- Corrected constructor evidence: Manager constructor 0x141702060 sets Manager+0x354 and Manager+0x355 to 1 (WORD 0x0101). State-context initializer 0x140B77B50 sets context+0x80 to 1. Thus the Manager-wide sync gate is enabled by default, but the Type47 navigation path reaching it remains unproven.
- Update caller 0x14191C3C0 invokes 0x1418FBA60 with the state context; its late branch 0x1418FC966 calls recursive sync on Manager root when context+0x80 and Manager+0x354 are nonzero.

## Next static-only tasks

1. Trace when Type47 Event-channel navigation enters update caller 0x14191C3C0 / 0x1418FBA60; establish whether the call reaches 0x1418FC966 after SelectMode child creation.
2. If root sync runs, deprioritize bit0x4 as the blank-page cause and continue the SelectMode initializer's RoomInfo Boolean gate at vtable+0x130 / method 0x140D4A440.
3. Trace ResourceManager path handling for script/EventChannel/Winter2025/Atelier_roominfo.txt through 0x14020A920, 0x141A093C0 and 0x141A09570; prove file/pack resolution and Boolean failure conditions. Do not infer installed-pack state from Research repo presence alone.
4. If root sync does not run on Type47 navigation, trace the state-context gate and determine whether newly materialized child Dialogs remain without bit0x4. Do not patch until this branch is proven.

## Keep separate / do not repeat

- PartyType148, useCompetitionEvent34, Schedule, PlayerCount, PartyInfo/TodayGame ACKs, and broad opcode mapping were already checked. Do not change without contrary evidence.
- Client resources contain Atelier RoomInfo rows; static Join_1..Join_10 controls do not wait for a Server catalogue packet.
- No raw207 QuickJoin request observed; do not invent RoomKind/MapInfo values.
- TR Auction command4/command5 and SeasonPass tests are separate from initial Type47 rendering.
- Type155 and other groups remain paused.
- Do not patch Parent SubDlgRouteJ/N or change Server/DB/opcodes on current evidence.

**No action is required from the user.** Continue static Client analysis; no debugger install, runtime pointer capture, SQL change, repack, or Client resource patch is requested.
