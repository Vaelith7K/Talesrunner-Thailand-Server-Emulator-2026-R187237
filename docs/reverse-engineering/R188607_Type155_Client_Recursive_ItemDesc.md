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

The enumeration routine at `0x14104B110` iterates the client item-list entries. For each candidate it resolves the corresponding descriptor and invokes `0x140CB7B10`. Only candidates for which that predicate returns true are appended to the output vector.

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

This supports the Client distinction that Type 3 is the ordinary path and Type 4 is the special recursive-child path. It does **not** yet establish all non-Type-4 metadata semantics.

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

