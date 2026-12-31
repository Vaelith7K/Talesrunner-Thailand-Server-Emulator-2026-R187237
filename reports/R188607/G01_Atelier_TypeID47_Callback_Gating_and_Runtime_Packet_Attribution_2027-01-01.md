# G01 — TypeID47 Atelier callback, root readiness gate, and packet attribution

Date: 2027-01-01  
Target: R188607  
Client SHA-256: `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`

## User clarification

The user confirms the Client and GUI/resource set are complete and originate from the official server. Treat this as the working premise. This investigation does not identify a missing or damaged GUI package and makes no resource replacement recommendation.

## Corrected TypeID47 virtual dispatch

The TypeID47 constructor at `0x14016BB50` initially installs the base vtable, but later replaces the primary vtable pointer at `0x14016BCAB` with `0x141CDA0D0`. The final primary table includes:

- `+0x08 -> 0x14016CCC0`: TypeID47 callback.
- `+0x18 -> 0x140D3FFF0`: root readiness predicate.
- `+0x48 -> 0x14016F630`: TypeID47 event/control callback.

The callback at `0x14016CCC0` calls the base root loader `0x140D3F510`, then invokes the final-vtable `+0x18` readiness predicate. Earlier shorthand that described `0x140D3F510` itself as the final TypeID47 primary-vtable slot was inaccurate; it is the base root-loading implementation reached from the TypeID47 callback.

## Root-load decision sequence

The base method `0x140D3F510` reads the 16-bit Client manager field at `manager+0x9788`. It rejects values `<=147` and `>=150`; only PartyType 148 or 149 passes.

On a passing value, it calls `0x1413E1CA0` with the stored full root path:

`gui3/2025_Atelier/Lobby/2025_Atelier_Lobby.gui`

The returned UI pointer is stored at TypeID47 object `+0x30`. A null return takes the failure/cleanup path. On a non-null return, the method binds controls including `SelectMode` and `Sylinder`, attaches their dedicated Atelier child controllers, and sends PartyUserInfo and PartyInfo requests (raw 957/logical 65 and raw 1280/logical 598). The TodayGame request (raw 1682/logical 301) is conditional in the root-load path.

The readiness predicate `0x140D3FFF0` is very small and directly testable in the disassembly:

1. Read the root pointer from object `+0x30`.
2. Return false for a null pointer.
3. Read DWORD at `rootUI+0x18`, shift right one, and return bit 0 — equivalent to testing bit `0x2` of the original DWORD.

Therefore there are separate failure gates even with the complete official files:
- PartyType is not 148/149 before root loading.
- `loadGUI` returns null.
- `loadGUI` returns a pointer, but the readiness bit `(rootUI+0x18) & 0x2` is not set, causing the TypeID47 callback to take its cleanup path.

The third gate is important: successful file lookup alone is not enough to pass the TypeID47 callback.

## MyAtelier control is part of TypeID47

The final TypeID47 vtable routes the event callback to `0x14016F630`. The secondary interface table at `0x141CDA2E0` has `+0x28 -> 0x14016F6C0`.

In `0x14016F6C0`, the Client compares the incoming control/event name against the literal `MyAtelierBtn` at `0x14016F9E0`. On a match it creates a dedicated dialog/controller (constructor `0x140169A20`, allocation size `0x27B0`), stores the object on the TypeID47 owner at `+0x270`, then invokes its virtual initialization method. Separately, TypeID47 construction references `Atelier_Collection_Main.data` and the `Atelier_MyAtelierCollectionData.data` descriptor block, storing the associated object at `+0x278`.

This proves that the My Atelier button and its handler are in the TypeID47 class's own native event route. It does not, by itself, prove which exact Client callsite emitted a given collection-protocol request.

## Runtime packet attribution — what the existing logs prove

The saved AgentServer log `ข้อความที่วาง (1)(7).txt` contains repeated clusters around 22:45:54 and 22:46:09:

- Client request raw 957/logical 65.
- Server handler queues PartyType 149/SubPartyType 0 for the R188607 Type47 gate writer.
- Client request raw 1280/logical 598.
- Client request raw 1682/logical 301.
- Client request raw 2169/logical 2177; the My Atelier collection handler records inner command 2, collectionGroup 23, mappedCollectionType 187.

The newer `diagnostics-20270101.log` also records Server TX submission for PartyUserInfo ACK raw 327/logical 358, PartyInfo ACK raw 1409/logical 60, and TodayGame ACK raw 1453/logical 1088.

These observations are consistent with the Atelier route being exercised, particularly the My Atelier collection request, but must not be overstated:
- `TX_SUBMITTED` proves Server write submission, not Client receipt or parser completion.
- Another native class implementing `IEventChannelRenewalDialog` (method `0x1401C6690`) can independently load a GUI and send the same raw957/raw1280 pair. Those two requests are not unique proof of TypeID47.
- TodayGame raw1682 has additional Client callsites, so it is also not a unique discriminator.
- The exact dispatch binding from ACK raw327 to the candidate Client PartyUserInfo parser has not been proven by a direct callsite.

The candidate Client parsers `0x14079CC10` and `0x14079D460` write PartyType/SubPartyType to `manager+0x9788/+0x978A`, matching the expected ACK field layout. However, static parser candidates plus Server TX submission do not establish that the field was populated before the TypeID47 root-load gate.

## Current proof boundary and next action

No Server or DB correction is supported by this evidence. Do not alter PartyType, PlayerCount, schedule rows, ACK serializers, or GUI files based on this trace.

The next decisive Client-side observation is the state at each branch during the same attempt to open 2025 Atelier:

1. The PartyType word at `manager+0x9788` immediately before `0x140D3F510` reads it.
2. The return pointer from `0x1413E1CA0` / TypeID47 object `+0x30`.
3. The boolean returned by `0x140D3FFF0`, specifically whether `(rootUI+0x18) & 0x2` is non-zero.
4. Whether execution continues from `0x14016CCC0` into the subsequent TypeID47 control initialization.

If the first value is outside 148/149, investigate the earlier Client-side PartyUserInfo ACK dispatch/order. If the pointer is null, inspect the Client's own `CTRUserInterface::loadGUI failed! %s`, `no controls.`, or `not a dialog.` diagnostic. If the pointer is non-null but the readiness bit is clear, investigate the GUI object's initialization/ready state rather than changing Server data.

## Changes and validation

- Report only; no source, opcode, ACK, database, Client binary, or GUI resource changed.
- No build, repack, GitHub Actions run, or live Client test was performed.
- Static evidence is from the exact Client SHA above and the referenced saved Server diagnostics.
