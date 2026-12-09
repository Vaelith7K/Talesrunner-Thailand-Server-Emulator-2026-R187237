# Task44 — R187237 GuildMatch Callback Table Boundary Audit

## Scope

Continue Task43 using the same user-supplied unpacked client image. This pass checks the contiguous function-pointer region containing the GetGuildInfo success and failure callbacks and re-examines the success callback's machine code. It does not modify server code or infer an ACK body from callback ABI alone.

## Input identity

- File: `trgame_unpacked.exe`
- Size: 49,935,360 bytes
- SHA-256: `caa4328d361ede1756525f198a17c5834a78d0f9ae6354213b96580fc1f95922`
- PE: AMD64 / PE32+, ImageBase `0x140000000`

## Callback table evidence

Task43's pointer at file offset `0x1DC8E88` was re-read as a little-endian 64-bit pointer:

| File offset | Stored VA | Role established by code |
|---:|---:|---|
| `0x1DC8E88` | `0x141522CD0` | GetGuildInfo success callback candidate |
| `0x1DC8E90` | `0x141522E10` | Adjacent GetGuildInfo failure callback |
| `0x1DC8E98` | `0x141522E40` | Next callback-like function |
| `0x1DC8EA0` | `0x141522FB0` | Next callback-like function |
| `0x1DC8EA8` | `0x141522FE0` | Next callback-like function |
| `0x1DC8EB0` | `0x1415230D0` | Next callback-like function |
| `0x1DC8EB8` | `0x1415231B0` | Next callback-like function |
| `0x1DC8EC0` | `0x141523270` | Next callback-like function |

The entries are consecutive 8-byte pointers in the unpacked image's read-only data region. The same surrounding region contains many more function pointers. This supports treating it as a callback/function dispatch table candidate, but does not yet identify its owning class, table base, index-to-opcode mapping, or registration/initialization routine. It is not labelled a C++ vtable.

A raw scan found the callback function addresses in this table, but did not find a separate literal pointer to the table's start address. Therefore a direct code xref to the table base has not been established by this pass.

## Success callback re-check

Disassembly at `0x141522CD0` confirms:

1. Windows x64 argument `EDX` is preserved as a 32-bit integer.
2. `R8` is preserved as a vector-like begin/end pair.
3. The vector length is calculated from `[R8+8] - [R8]`; the resulting count is logged as the second `(%d)`.
4. The loop advances the current record pointer by `0x48` bytes.
5. The callback reads a 32-bit field at record offset `+0x38`; values 1 and 3 select different handling paths.
6. The value at record offset `+0x40` is read on the value-3 path and copied to an object field at offset `+0x2088`.

These facts reaffirm the Task43 correction: the success callback consumes a collection of 72-byte records. They do not disclose the record's network serialization layout or prove the meaning of the first integer argument.

## What this pass establishes

- The success and failure callback functions occupy adjacent slots in a larger contiguous 8-byte function-pointer region.
- The region is consistent with a callback dispatch table candidate.
- The callback's vector record stride and the observed fields at `+0x38` and `+0x40` are reproducible from the machine code.

## Still unresolved

- The table's owner, true beginning/end, and registration/initialization code.
- The table slot index associated with the R187237 GuildMatch GetGuildInfo ACK opcode.
- The network receive dispatcher branch that selects this callback.
- The packet decoder or builder that allocates/populates the vector passed in `R8`.
- The full 0x48-byte record layout and the meaning/source of `EDX`.
- The exact ACK646 wire body.

## Next investigation

Do not edit ACK646. The next static-analysis step is to identify the callback table's owning object and the network-event dispatch path that indexes it. Then follow the matching receive handler backward to the routine that constructs the vector. If table ownership cannot be recovered from static references alone, use runtime tracing/breakpoints on `0x141522CD0` and its caller/dispatch site with a GuildMatch GetGuildInfo response.

No server serializer, opcode mapping, or room-entry behavior was changed in this task. No client runtime test or server build is claimed.


## Additional neighboring-handler identification

A focused disassembly of the adjacent function entries found two more GuildMatch failure-handler identities from their referenced diagnostic strings:

- Function VA `0x141522FB0` references `CTRNetEventHandler::onRecvGuildMatchGetLatestInfoFailed`.
- Function VA `0x1415231B0` references `CTRNetEventHandler::onRecvGuildMatchMyGuildRankInfoFailed`.

This makes the surrounding function-pointer cluster more strongly consistent with a GuildMatch network-event callback family, rather than an unrelated generic function list. It still does not establish the table's owning object, slot-to-wire-opcode mapping, or the success-response decoder. No ACK646 layout conclusion follows from these neighboring failure handlers.
