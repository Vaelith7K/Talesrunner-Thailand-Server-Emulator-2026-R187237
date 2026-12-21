# R188607 Type 155 — Client evaluator and ItemDesc predicate

## Evidence identity

- Client file: `trgame_unpacked(1).exe`
- SHA-256: `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`
- PE: AMD64 / PE32+, image base `0x140000000`, timestamp `2026-12-08 00:15:38`
- This note records static disassembly findings only. It does not claim a completed Server implementation.

## Type 155 dispatch and return value

The evaluator at `0x14172DC30` dispatches on the condition type stored at descriptor offset `+0x08`. The dispatch-table entry for type 155 resolves to `0x1417321CA`.

The Type 155 path is:

1. Calls `0x141043A30` to obtain the client item-list/context object.
2. Calls `0x14104B110` with an output vector at the caller's stack frame.
3. Calls `0x14034FCD0` on that vector. Disassembly of this helper proves it returns `(end - begin) / 8`, i.e. the number of pointer entries.
4. Returns that count as the Type 155 achieved value.

Therefore Type 155 is a **count of qualifying item-descriptor entries** produced by the enumeration routine. It is not, in this path, a boolean ownership result and it is not itself an emblem display or status-stat calculation routine. How the returned count is consumed by the mission/emblem layer must be followed separately.

## Enumeration filter

The enumeration routine at `0x14104B110` walks the active client item list through the object at `[context + 0x10]`, then iterates its entries. For each entry it takes the descriptor pointer at `entry + 0x28`, reads the candidate key at `entry + 0x64` (the disassembly computes `r13 = entry + 0x28`, then reads `[r13 + 0x3C]`), and performs a lookup in the global descriptor tree rooted at `0x14298A300`. A missing tree entry or null descriptor pointer is skipped. If the resolved descriptor has type 3, the enumerator substitutes the pointer at descriptor `+0xB0` and skips the candidate if that pointer is null. It then invokes `0x140CB7B10` on the resulting descriptor. Only candidates for which the predicate returns true are appended to the output vector. The vector stores the `entry + 0x28` pointer (`r13`), not the descriptor pointer passed to the predicate.

The routine's output is consequently a filtered list of item descriptor pointers, and Type 155 returns its length.

## Recursive predicate: `0x140CB7B10`

The predicate examines the item descriptor's type field at `+0x20`.

### Type 4 branch

When `[descriptor + 0x20] == 4`:

- The child pointer array begins at `+0xD0`; its end pointer is at `+0xD8`.
- The function recursively calls itself for each non-null child.
- A recursively qualifying child is accepted only when the child's byte at `+0x56` is zero.
- The branch returns true as soon as such a child is found; otherwise it returns false after exhausting the child array.

This is an OR-style recursive child predicate, with the additional `child[+0x56] == 0` gate. It is not equivalent to treating every child as automatically qualifying.

### Non-Type-4 branch

For all other descriptor types, the function does not enter the `+0xD0/+0xD8` recursive-child loop. It first examines the pointer at `+0x138`:

- If non-null and its DWORD at `+0x04` equals `0x438`, it performs a lookup using the current descriptor's DWORD at `+0x1C`, then checks a byte-valued key at the selected descriptor's `+0x04` against the client item metadata tree.
- If non-null but the `+0x04 == 0x438` discriminator does not match, it follows a separate item/metadata lookup path.
- If null, it falls back to further checks involving descriptor fields `+0x4C`, `+0x02`, and the child/list structures at `+0xB0`, `+0xB8`, and `+0xC0`.

The latter paths contain additional list and metadata comparisons and are not yet fully named or translated into domain-level semantics. They must not be guessed into a Server rule.

## Type 3 / Type 4 distinction

The recursive function's explicit special case is Type 4. Type 3 does not enter that recursive branch and therefore must not be modelled as the same child-graph type. The Type 155 enumeration still calls the predicate for each candidate, so Type 3 candidates are evaluated through the non-Type-4 path.

This supports a more precise distinction: Type 4 is the explicit recursive-child branch inside the predicate; Type 3 is specially unwrapped by the *enumerator* through its `+0xB0` pointer before the predicate is called. The predicate itself sees the unwrapped object and applies the non-Type-4 logic unless that object's own type is 4. Therefore a Server implementation must preserve both stages and must not flatten Type 3 and Type 4 into one rule. It does **not** yet establish all non-Type-4 metadata semantics.

## Server implementation boundary

Do not implement Type 155 as a count of raw inventory rows, a count of owned base items, or a boolean. The proven output is the count of entries accepted by the Client enumeration predicate.

Before adding the production evaluator, complete the remaining non-Type-4 branches and identify the exact Server-side sources corresponding to:
- the item-list enumeration source used by `0x14104B110`;
- descriptor type and child-array fields;
- descriptor byte `+0x56`;
- the metadata/tree lookup structures used by `0x140CB7B10`.

The Client's `tblAvatarItemDesc` / `tblAvatarItemDescEx` data should remain the authority for the R188607 descriptor graph. Legacy 2021 database structures are not evidence for these offsets or rules.

## Key addresses

| Address | Finding |
|---|---|
| `0x14172DC30` | Mission-condition evaluator / type dispatch |
| `0x1417321CA` | Type 155 dispatch target |
| `0x14104B110` | Enumerates and filters qualifying item descriptors |
| `0x140CB7B10` | Recursive item-descriptor predicate |
| `0x14034FCD0` | Vector pointer-count helper: `(end - begin) / 8` |
| `0x141043A30` | Obtains item-list/context used by Type 155 enumeration |



## Follow-up disassembly: enumerator pre-processing (confirmed)

A second pass over `0x14104B110` established that Type 3 handling occurs before the recursive predicate, not inside the predicate's Type 4 branch:

- The active item-list object is obtained from `[rcx + 0x10]`, then dereferenced.
- The loop entry pointer is advanced by a fixed `+0x28`; the candidate lookup key is read at `entry + 0x64`.
- The key is looked up in the global tree rooted at `0x14298A300`.
- The resolved descriptor pointer is read from the tree node at `+0x28`.
- If the resolved descriptor's type at `+0x20` is 3, the enumerator replaces the predicate input with the pointer at descriptor `+0xB0`. A null replacement is rejected.
- The predicate is then called with that resolved/replaced pointer.
- On success, the output vector receives the original loop entry's `entry + 0x28` pointer, not the transformed predicate input.

This matters for the Server data model: Type 3 is a wrapper/unwrapping case in the enumeration stage, whereas Type 4 is a recursive child-list case in the predicate stage. The distinction is now directly supported by the call-site disassembly.

## Non-Type-4 predicate: further confirmed structure

The remaining body of `0x140CB7B10` contains three ordered fallback layers after the `+0x138` test:

1. **Primary metadata path (`+0x138` non-null):** the routine branches on the pointed object's DWORD at `+0x04`. The `0x438` case performs a lookup keyed by the current descriptor's DWORD at `+0x1C`, then resolves a byte key from a nested descriptor and tests it against a metadata tree. The other case walks a linked/tree structure and compares the current descriptor's `+0x1C` key against stored DWORD keys.
2. **Secondary list path (`+0xB0` non-null):** iterates the pointer vector at `[list + 0xB8, list + 0xC0)`. Each non-null entry is checked using either a helper keyed by its word at `+0x00` and DWORD at `+0x1C`, or a byte-key tree lookup derived from the entry's DWORD at `+0x1C`. A match short-circuits true.
3. **Tertiary vector path:** iterates the descriptor's pointer vector at `[descriptor + 0xB8, descriptor + 0xC0)`, applying the corresponding helper/tree membership checks. A match returns true; exhausting the vector returns false.

The exact semantic names and the helper contracts at `0x1412887B0`, `0x1412889F0`, `0x14128B280`, `0x14128B630`, and `0x141288B00` still require caller/callee analysis. The offsets above are observed memory accesses, not asserted C# field names.


## Helper-chain refinement: condition/item lookup contracts

Disassembly of the called helpers confirms that the non-Type-4 paths are not simple membership tests against one flat item-number list.

### `0x1412889F0` and `0x141288820`

- `0x1412889F0` performs a tree lookup using its second argument, obtains a descriptor pointer from the matched node, and applies the same Type 3 `+0xB0` unwrapping rule before forwarding the descriptor's WORD at `+0x00` and DWORD at `+0x1C`.
- It forwards those values to `0x141288820`. The latter selects a per-WORD bucket in a table rooted in the object returned by `0x140031CD0`. WORD values in the range `0xC9..0xDE` are remapped by subtracting `0x92` before computing the bucket offset; other values use the original WORD. Each bucket is 0x30 bytes.
- The selected bucket must have a non-null pointer at `+0x28`. The helper `0x141287860` is then called with the bucket and the DWORD key; a null result rejects the lookup.
- For a successful record, descriptor bytes `+0x55`, `+0x56`, and `+0x8A` govern follow-up behavior. In the observed branches, a positive DWORD at returned-record `+0x1A` is decremented and written back (clamped at zero); one branch calls `0x1412879D0` instead. These are stateful client-side checks, not a pure read-only predicate.

### `0x141288B00`

- This helper also selects a 0x30-byte bucket using the WORD key, with a range-dependent remapping rule, and resolves a descriptor by the DWORD key.
- If the bucket has a non-null pointer at `+0x28`, it calls `0x141287860`. A returned record is accepted only when its DWORD at `+0x1A` is positive, subject to a descriptor-field gate: `descriptor[+0x4C] > 0` or `descriptor[+0x02] != 0x00C8`.
- If that direct lookup does not produce a qualifying record, the helper checks the client-state byte at object offset `+0xE70`; when the byte permits fallback, it calls `0x141288A80` and then `0x141288AC0`.

### Interpretation boundary

The helper chain shows that these paths consult per-category client state and may mutate a progress-like field. The exact user-facing meaning of the WORD category, DWORD key, returned-record `+0x1A`, and descriptor flags is not established by the disassembly alone. Do not rename them as “emblem”, “owned”, “equipped”, or “mission count” fields without matching call-site/data evidence. This also means a Server port must separate a pure eligibility predicate from any stateful client-side condition/progress side effects rather than copying the helper behavior wholesale.
