# R188607 Type155 — PC Room / Membership Predicate Writer Trace

Date: 2026-12-22
Target Client: R188607
Binary SHA-256: `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`

## Scope

Follow-up to `R188607_Type155_Server_Source_Integration_Audit.md` and the existing Client callback ABI trace. This pass resolves concrete functions that directly mutate the Type155 shared-context fallback trees. It does not yet prove the full producer/consumer lifecycle or the Server-side authoritative data source.

## Newly resolved functions

### 1. Direct writer into shared-context +0xE78

Function `0x1415D04C0`:

- Calls shared-context accessor `0x1412887B0`.
- Forms the tree header at returned context `+0xE78`.
- Passes its second argument (RDX) as the key/value argument to generic ordered-tree insertion helper `0x14012C060`.
- Therefore this function directly inserts a DWORD-keyed entry into the exact +0xE78 tree previously queried by Type155 helper `0x141288A80`.

This is stronger than the prior callback-name hypothesis: the target function itself writes the predicate's +0xE78 tree. The remaining proof is to establish the concrete receiver object's vtable/registration and the upstream source of the RDX key.

The function pointer occurs in the Client read-only data at file offset `0x1F51640`, VA `0x141F52240`. The surrounding table includes adjacent functions `0x1415D04F0`, `0x1415D0530`, and `0x1415D06D0`; table ownership still requires RTTI/constructor cross-reference before assigning a class name.

### 2. Membership-side map construction into +0xE88

Function `0x1415D0530`:

- Receives a vector-like input in RDX and converts/copies it through helper `0x1400D8AA0`.
- Obtains shared context through `0x1412887B0`, then forms the ordered-tree header at context `+0xE88`.
- Iterates every DWORD in the converted input.
- For each key, searches the +0xE88 tree and inserts a new tree node when the key is absent; existing keys are retained.
- After processing, it logs the current +0xE90 value (the tree count/size field in the shared context layout).

This proves that +0xE88 is populated from a DWORD collection and behaves as a set (deduplicated keys), rather than a count or a single membership flag.

### 3. Membership-side removal from +0xE88

Function `0x1415D06D0`:

- Converts its RDX vector-like input through `0x1400D8AA0`.
- Obtains the same shared context and iterates the supplied DWORD keys.
- Searches the +0xE88 ordered tree and erases matching entries through `0x14015B390`.
- Logs the resulting +0xE90 tree count.

Together, `0x1415D0530` and `0x1415D06D0` establish add/remove operations over a deduplicated DWORD-key set at +0xE88. They do not yet establish what the DWORDs represent in business terms or which server table owns them.

### 4. Adjacent state callback

Function `0x1415D04F0`:

- Reads a context pointer from its receiver at `[rcx+0x28]`.
- Sets byte `[context+0x8E8]` to 1.
- Checks a global state field at `[0x14003AD40() + 0x240]`; when equal to 1, it dispatches `0x141658650(context)`.

This is a separate readiness/state callback adjacent to the +0xE78 writer in the same read-only function-pointer table. Do not conflate the +0x8E8 state byte with either fallback tree.

## Revised evidence boundary

| Question | Status after this pass |
|---|---|
| Does a concrete Client function write the Type155 +0xE78 tree? | Yes: `0x1415D04C0` inserts its RDX key into context +0xE78. |
| Does a concrete Client function populate Type155 +0xE88? | Yes: `0x1415D0530` inserts a vector of DWORD keys into context +0xE88. |
| Does a concrete Client function remove +0xE88 keys? | Yes: `0x1415D06D0` erases supplied DWORD keys. |
| Are these keys semantically PC Room / Membership item IDs? | Not yet proven. |
| Is the RawWire 6 receiver at client +0x6610 conclusively bound to the +0xE78 writer? | Not yet proven by constructor/vtable registration. |
| Is the RawWire 430 receiver at client +0x6618 conclusively bound to the +0xE88 add/remove functions? | Not yet proven by constructor/vtable registration. |
| Is the authoritative R188607 Server producer/table/procedure known? | No. |
| Is a complete Type155 Server evaluator safe to implement now? | No; the two fallback inputs and auxiliary branches still lack authoritative Server providers. |

## Next investigation

1. Resolve RTTI/COL and constructor writes for the vtable containing `0x1415D04C0`, then prove its receiver is the object at Client +0x6610 and slot +0x338.
2. Resolve the +0x1AB8 target for the Client +0x6618 receiver and cross-reference it with +0xE88 add/remove operations.
3. Trace the callers and producers of the DWORD vectors passed to `0x1415D0530` / `0x1415D06D0`; identify exact source resource, packet direction, and lifetime.
4. Only after the above, define matching Server packet serializers and R188607 data providers. Do not guess DB table names or reuse unrelated storage data.

Static binary analysis only. No production C# or SQL changes, no active DB query, no build, and no live Client/server test were performed in this pass.
