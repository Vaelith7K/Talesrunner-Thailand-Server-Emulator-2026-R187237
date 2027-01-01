# R188607 Mission Validator Context-Pointer Trace — Addendum

Date: 2026-12-15
Client: `trgame_unpacked(1).exe`
SHA-256: `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`
Branch: `work/r187237-room-inner-opcode-compat`

## Purpose

This addendum tightens the previous `R188607_Mission_Condition_Parser_Crosswalk.md` by tracing the actual register arguments at the Mission validator callsite. It corrects an ambiguity in the earlier wording: the validator's second lookup does not receive the raw validator argument as its context; it receives the same derived pointer used by the first lookup.

## Validator caller

At `0x141722bd3`, the caller invokes `0x1417242e0` with:

- `RCX = RBX` (the caller's current object pointer)
- `RDX = DWORD [R14[0] + R12*4]` (the candidate DWORD passed as the validator's third logical input)

The validator prologue at `0x1417242f5` executes `R9 = [RCX+0x08]`, retaining the original `RCX` in `RBX`.

Within the validator:

1. First lookup: `RCX = R9`, `EDX = candidate DWORD`, call `0x140cc57c0`.
2. The returned payload is converted by `0x14171cc30` into a DWORD vector.
3. Second lookup: `RCX = [RBX+0x08]`, `EDX = first DWORD from that vector`, call `0x1417218c0`.

Because `R9` was loaded from `[RBX+0x08]` and is not overwritten between these steps, both lookup helpers receive the same context pointer. Thus the validator performs two lookups against two different roots within the same context object: the first helper uses the tree rooted at `context+0x20`; the second helper uses the tree rooted at `context`.

This is stronger than the earlier crosswalk's description, which could be read as if the second lookup received a distinct context object.

## Parser loader arguments

At `0x141722eb0`, the Condition Group loader:

- Saves its incoming object pointer in `RDI`.
- Loads `RBX = [RCX+0x08]`.
- Calls parser `0x14171da90` with `RCX = RBX`.

At `0x141722fc7`, the Condition Group List loader similarly loads `RBX = [RDI+0x08]` and calls parser `0x14171e8e0` with `RCX = RBX`.

Therefore both parser entry points receive a context pointer derived from their loader object's `+0x08` field. The parser's insertion helpers then address their respective indexes relative to that parser context:

- Condition Group: `context+0x20` and `context+0x10`.
- Condition Group List: `context+0x30`.

## What is now proven, and what remains open

Proven:

- The Mission validator's first and second lookup helpers receive the exact same context pointer during one validator invocation.
- The first lookup root is `context+0x20`; the second lookup root is `context`.
- The two parser loaders each pass their own `[loader_object+0x08]` value as the parser context.
- Parser insertion roots are at offsets `+0x20/+0x10` for Group and `+0x30` for GroupList.

Not yet proven:

- That the loader object's `[+0x08]` pointer and the validator caller's `[+0x08]` pointer are the same runtime object/address.
- That the validator's root at `context` is the Group secondary index at `context+0x10`, the GroupList index at `context+0x30`, or a separate index with its own owner.
- The semantic names of the DWORD keys or payload fields.

## Next exact target

Trace the construction and lifetime of the object whose `+0x08` member supplies the parser context, then compare it with the object whose `+0x08` member supplies the validator context. The decisive evidence is a common constructor/owner assignment or a direct dataflow path proving pointer equality, not the repeated use of the same field offset.

## Verification boundary

- Disassembly addresses and call arguments checked directly against the Library executable.
- No embedded resource row contents inferred.
- No Server source, SQL, configuration, or runtime behavior changed.
- No build or client runtime test performed.


## Follow-up: Group and GroupList parser context identity within their shared loader (2026-12-15)

A further disassembly pass resolved one part of the parser-context ownership question.

- Both the Condition Group and Condition Group List parser branches are in the same loader function, `0x141722EB0`.
- At function entry, it saves the incoming parent object pointer in `RDI` and loads `RBX = [RCX+0x08]`.
- The Condition Group branch calls parser `0x14171DA90` with `RCX = RBX`.
- The Condition Group List branch later reloads `RBX = [RDI+0x08]` and calls parser `0x14171E8E0` with `RCX = RBX`.
- Since `RDI` retains the original incoming parent pointer and the same `+0x08` member is reloaded, both parsers receive the same context pointer for that loader object's invocation. This is stronger than merely observing two independent loader functions using the same field offset.

Still unresolved:
- The Mission validator caller at `0x141722BD3` passes its own current object pointer in `RCX`; validator `0x1417242E0` then derives its lookup context from `[RCX+0x08]`.
- The disassembly reviewed so far does not yet prove that this validator caller's parent object is the same object passed into loader `0x141722EB0`, so equality between the parser context and validator context remains unproven.
- Do not label the validator's root tree at `context` as the Group secondary index or GroupList index until the parent-object identity/dataflow is established.

Verification: static disassembly of the SHA-verified Client executable only; no source, SQL, build, or runtime changes.


## 2026-12-15 follow-up — Validator and parser context identity is now proven

The remaining parent-object identity question from the earlier version of this report is resolved for the observed Collection Helper validation path.

1. At `0x1400F0EB8`, the caller invokes singleton accessor `0x141722140`; the returned pointer is placed in `RSI`.
2. At `0x1400F0EED`, it passes `RCX = RSI` to wrapper `0x1417224E0`.
3. In wrapper `0x1417224E0`, the `EDX == 0` branch calls `0x1417227F0` at `0x14172252C` without replacing `RCX`; the manager singleton remains the `this` argument.
4. Validator caller `0x1417227F0` saves `RCX) into `RBX` at `0x141722800`, then passes `RCX = RBX` to validator `0x1417242E0` at `0x141722BD3`.
5. The common resource loader `0x141722EB0` is also entered with the pointer returned by the same accessor `0x141722140`; it derives parser context from `[manager+0x08]`.

Therefore, for this Helper validation path, the Validator and the Group/GroupList/MissionInfo/MissionRewardInfo loaders use the same manager singleton and the same runtime context pointer stored at manager offset `+0x08). The previous "same offset but object identity unproven" qualification is superseded.

This closes object identity only. It does not automatically assign business meaning to each tree at context offsets `+0x00`, `+0x10`, `+0x20`, `+0x30`, `+0x40`, or `+0x50). In particular, the Validator's second lookup root at `context+0x00` still needs its population source traced.

Verification: static disassembly of the SHA-verified Client executable; no production source, SQL, build, or runtime changes.
