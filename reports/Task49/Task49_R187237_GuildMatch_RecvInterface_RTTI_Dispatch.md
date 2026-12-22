# Task49 — R187237 GuildMatch Receive-Interface RTTI Dispatch

## Scope

Trace the UI-interface calls made by the GuildMatch searching-party callbacks after Task48 reconciled the pointer slots. This is static analysis of the same unpacked R187237 client. No server code or packet serializer is changed.

## Input identity

- File: `trgame_unpacked.exe`
- Size: 49,935,360 bytes
- SHA-256: `caa4328d361ede1756525f198a17c5834a78d0f9ae6354213b96580fc1f95922`
- ImageBase: `0x140000000`

## RTTI type descriptors

Two MSVC-style TypeDescriptor structures are present in the image:

| TypeDescriptor VA | Mangled name |
|---:|---|
| `0x142793478` | `.?AVCGuildMatchRecvInterface@@` |
| `0x142789BA8` | `.?AVCTRGameRoomUIBase@@` |

The first structure has the expected TypeDescriptor shape: a type_info vftable pointer at offset 0, a null spare pointer at offset 8, and the mangled class name at offset 16.

The callbacks load these two addresses into the RTTI-helper argument registers. The call target `0x141A78022` is a short indirect-jump thunk; its ultimate target is not named in this unpacked image. The argument setup matches the MSVC x64 `__RTDynamicCast` calling convention: source object, zero vf-delta, source type descriptor, target type descriptor, and a zero final flag. Therefore the best-supported interpretation is a runtime cast from `CTRGameRoomUIBase` to `CGuildMatchRecvInterface`. The thunk's final target was not symbol-resolved, so this is recorded as ABI-based identification rather than a recovered import name.

## Three callback paths

### Slot 12 — `0x141524160`

- Diagnostic: `CTRNetEventHandler::onRecvGuildMatchSearchingPartyStartACK`.
- Loads the object at `[RBX+0x38]` as the source object for the RTTI helper.
- Supplies `CTRGameRoomUIBase` as source type and `CGuildMatchRecvInterface` as target type.
- On successful cast, invokes the returned interface object's vtable entry at byte offset `+0x18`.
- Updates local room/UI state and then calls another object method at vtable offset `+0x438`.

### Slot 22 — `0x141524260`

- No direct diagnostic string was found in this function; its semantic callback name remains unresolved.
- Performs the same source-to-target RTTI cast using the same two TypeDescriptor addresses.
- On successful cast, invokes the returned interface object's vtable entry at byte offset `+0x20`.
- Updates a local UI flag and returns through the callback path.

This is a stronger description than the previous guessed label. Slot 22 must remain unnamed until a symbol, registration entry, or caller establishes its semantic role.

### Slot 23 — `0x141524320`

- Diagnostic: `CTRNetEventHandler::onRecvGuildMatchSearchingMatchStop`.
- Performs the same source-to-target RTTI cast.
- On successful cast, invokes the returned interface object's vtable entry at byte offset `+0x28`.
- Clears related local room/UI state before returning.

## What this establishes

1. `CGuildMatchRecvInterface` is an actual client RTTI class/interface name, not merely an incidental diagnostic string.
2. The SearchingPartyStartACK, unidentified slot-22 callback, and SearchingMatchStop paths all attempt to obtain this interface from a `CTRGameRoomUIBase` object.
3. Those three paths dispatch to adjacent interface virtual-method offsets `+0x18`, `+0x20`, and `+0x28`, respectively.
4. Slot 22 is not safe to name from adjacency alone, even though it sits between the SearchingPartyFailed and SearchingMatchStop pointers.
5. These are post-receive UI/interface actions. They do not identify the network packet decoder or wire opcode.

## Remaining unknowns

- The concrete class implementing `CGuildMatchRecvInterface`.
- The method names corresponding to interface vtable offsets `+0x18`, `+0x20`, and `+0x28`.
- The exact semantic role of callback slot 22.
- The receive decoder and packet-body construction path feeding these callbacks.
- The ACK646 body schema and the 72-byte GetGuildInfo record wire encoding.

## Engineering decision

Do not map callback slots to network opcodes. Keep ACK646 unchanged, raw80 fail-closed, and ACK1991 withheld. The next useful binary target is the registration/dispatch code that selects the network callback before these UI handlers execute, not further edits to the UI callbacks.

## Validation limits

Static PE disassembly, RTTI TypeDescriptor inspection, and string cross-references only. No server source was changed. No C# build, automated test, runtime capture, or live client acceptance test is claimed.


## Concrete implementers (Task50)

Task50 resolves two concrete RTTI classes containing both CTRGameRoomUIBase and CGuildMatchRecvInterface: CTRGameRoomUIGuildMatchParty and CTRGameRoomUIOccupationGuildMatchParty. In both, the interface subobject is at displacement 0x3930. Their interface vftables confirm the callback targets at +0x18, +0x20, and +0x28. Notably, +0x20 has different concrete behavior in the two UI classes (SearchingPartyRetry diagnostic versus GuildMatchArea Point Info diagnostic), so slot 22 remains semantically unresolved at the network layer. See [Task50](../Task50/Task50_R187237_GuildMatch_Concrete_RecvInterface_Implementers.md).
