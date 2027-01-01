# G01 Atelier — Parent SubDlgRoute versus Type47 native child loading

Date: 2027-01-02 (Asia/Bangkok)
Target: R188607 / TypeID47 / 2025 Atelier
Client SHA-256: 9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4

## Purpose

Correct the next-step recommendation that proposed changing Parent GUI SubDlgRouteJ/N as the first fix. The Research resource snapshot does contain two stale routes, but Type47 also has native code that supplies direct Atelier child paths. A route-string mismatch is not, by itself, proof that the currently executed Type47 child loader consumes those stale route strings.

## Evidence

- Parent Research blob: 5282d6ebec169a4de6b76452642d3c81837b2216.
- SelectMode Atelier child blob: c6bdd72e24dea33d10919ac6c2435a5c26891358.
- Sylinder Atelier child blob: 11a812345b23471a2e1f31dc38959a283b0ac932.
- Static Client analysis recorded in the existing Type47 reports identifies direct native resource constants for Parent, SelectMode and Sylinder.
- SelectMode constructor at 0x140D4DA10 receives the Atelier SelectMode GUI path, Atelier_roominfo.txt and Atelier_mapDropList.data. Its loader calls generic loadGUI at 0x140D4DEFA.
- Type47 callback resolves the Parent control named Sylinder and calls the Sylinder GUI wrapper; the generic loader call is at 0x1400C4730.
- Therefore the stale SubDlgRouteJ/N strings may be consumed by a generic Frame route mechanism in some code path, but current evidence does not establish that they override or replace the explicit Type47 native child paths.

## Correction

Do not patch SubDlgRouteJ/N as the first experiment. Do not claim that route strings are the cause of the blank page. The earlier static route mismatch remains a real resource inconsistency, but its runtime relevance to the Type47 native loading path is unproven.

Also do not treat the earlier Z-order explanation as established. The prior reasoning about root insertion/list traversal is insufficient to prove GPU draw order or actual overdraw. No parent-over-child rendering root cause is confirmed.

## Next static investigation

1. Trace the Type47 native child-loader return paths and the subsequent child activation/attachment calls, starting at:
   - SelectMode: 0x140D3FB32 -> 0x140D4DE80 -> loadGUI call 0x140D4DEFA -> return/store controller+0x10.
   - Sylinder: Parent control lookup around 0x14016CF34 -> loadGUI call 0x1400C4730 -> return/store owner+0x248 -> MyAtelierBtn lookup around 0x14016D02B.
2. Trace the exact methods invoked after successful child load to determine whether child Dialogs are parented, independently registered, shown, or hidden. Do not infer draw order from linked-list insertion alone.
3. Trace the GUI Manager render traversal and the renderer submission order, not merely hit-test traversal, before concluding that Parent overlays Child.
4. Trace ResourceManager path normalization and pack lookup only where it can distinguish an actual child-load failure. A lowercase conversion may establish case normalization, but does not establish whether a resource exists in the installed pack.
5. Keep server ACK/DB/opcode changes out of scope unless a specific Client-side gate is shown to depend on them.

## Proof boundary

Confirmed: the Parent resource snapshot contains stale route strings; the Client's Type47 native code also passes explicit Atelier child paths to dedicated loaders; the child resource snapshots exist and are version 6.

Not confirmed: whether the generic Frame route strings are consulted in the Type47 path after native child creation; whether the installed pack bytes equal the Research blobs; whether either child load returns null at runtime; actual attachment/visibility; GPU render order; final root cause.

No Client, GUI resource, Server source, database, opcode map, or executable was modified. No build, repack, or live-client test was performed.
