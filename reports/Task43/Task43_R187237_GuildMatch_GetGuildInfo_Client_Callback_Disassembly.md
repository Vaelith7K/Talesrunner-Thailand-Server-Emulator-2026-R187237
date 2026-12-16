# Task43 — R187237 GuildMatch GetGuildInfo Client Callback Disassembly

## Scope

Static inspection of the user-supplied `trgame_unpacked.exe` only. No server source changes were made. The purpose is to locate the client code associated with:

`eServer_GUILDMATCH_GET_GUILD_INFO_ACK onRecvGuildMatchGetGuildInfo (%d)(%d)`

## Input identity

- File: `trgame_unpacked.exe`
- Size: 49,935,360 bytes
- SHA-256: `caa4328d361ede1756525f198a17c5834a78d0f9ae6354213b96580fc1f95922`
- PE: AMD64 / PE32+; ImageBase `0x140000000`; 7 sections
- SizeOfImage: `0x2FA0000`
- EntryPoint RVA: `0x019EDBE4`

## Exact string and cross-reference

The exact log string is at file offset `0x1DD68A0`, mapped to RVA `0x1DD74A0` / VA `0x141DD74A0`.

One RIP-relative reference was found in `.text`:

- Instruction VA: `0x141522D1B`
- Instruction: `lea rdx, [rip+0x8B477E]`
- Target VA: `0x141DD74A0`
- The containing PE runtime-function (.pdata) range is RVA `0x1522CD0–0x1522E05`, i.e. VA `0x141522CD0–0x141522E05`.

This associates the function at VA `0x141522CD0` with the GuildMatch GetGuildInfo ACK callback log string. The function is a strong callback candidate, but the binary does not expose source-level symbols here, so the exact C++ class/method identity is inferred from the unique log string rather than a PDB symbol.

## ABI and vector evidence

At function entry (Windows x64 ABI):

- `EDX` is copied to `ESI` and later reused as an integer argument.
- `R8` is preserved in `R14` and treated as a vector-like object.
- The code reads the two pointers at `[R8]` and `[R8+8]`, subtracts them, then computes the element count using a multiply/shift sequence equivalent to division by `0x48` (72).
- The computed count is placed in `R9`.
- Immediately before the logging call at VA `0x141522D27`, the code sets `R8D = ESI`, `RDX = address of the ACK log string`, and `ECX = 0xE1`. The logger therefore receives the preserved first integer and the computed vector element count for the two `(%d)` placeholders.
- The subsequent loop advances the vector cursor by `0x48` bytes per element.

### Important correction to the earlier ACK hypothesis

The two `(%d)` placeholders in this callback log are **not evidence of two integer fields in the ACK body**. The disassembly shows the second logged value is the number of elements in a vector whose element stride is `0x48` bytes. The first logged value is the integer passed in `EDX`.

Therefore the earlier tentative interpretation that the log proves an ACK containing `matchType + failedReason` as two adjacent integers is not supported and must not be used to implement ACK646.

A nearby separate string at file offset `0x1DD6940` reads `eGuildMatchType = %d eFailedReason: %d`, but this inspection did not find a direct RIP-relative reference to it in `.text`. It is not yet established whether/how that separate diagnostic is related to this callback.

## Adjacent failure callback — important distinction

The next function begins at VA `0x141522E10` (runtime-function range RVA `0x1522E10–0x1522E3A`). It references the adjacent strings:

- `CTRNetEventHandler::onRecvGuildMatchGetGuildInfoFailed` at file offset `0x1DD68F0`
- `%s(line: %d) eGuildMatchType = %d eFailedReason: %d` at file offset `0x1DD6928`

Its prologue preserves the incoming `R8D` at `[RSP+0x20]`, then prepares the logging call with the method name, source line `0x42BC`, `EDX`, and the preserved original `R8D`. This is consistent with the *failure callback* receiving two scalar integer arguments: guild-match type and failure reason.

This separates two paths that must not be conflated:

- **GetGuildInfo success callback candidate** at `0x141522CD0`: `EDX` plus a vector-like argument in `R8`; the second logged number is the vector count.
- **GetGuildInfo failed callback** at `0x141522E10`: two scalar integer arguments are logged as `eGuildMatchType` and `eFailedReason`.

The failed callback's signature does not establish that the success ACK body is two adjacent integers. The success callback's vector argument remains the stronger evidence for the successful response shape.

## Callback body observations

After logging, the function checks client/UI state and obtains a manager/object through calls. It iterates the vector records:

- record stride: `0x48`
- field at record offset `+0x38` is compared against values `1` and `3`
- for value `1`, it calls a handler at VA `0x14102C170`
- for value `3`, it reads a 32-bit value at record offset `+0x40`, stores it at object offset `+0x2088`, then calls handlers at `0x14102C850` and `0x14102D3C0`

This is evidence that the callback consumes a collection of structured records and performs per-record UI/application handling. It does not, by itself, reveal the network serializer's field order or the exact meaning of every record field.

## Function-pointer table observation

The success callback function address `0x141522CD0` also appears as a 64-bit pointer at file offset `0x1DC8E88`, followed immediately by pointers to `0x141522E10`, `0x141522E40`, `0x141522FB0`, and further nearby functions. This is consistent with a contiguous callback/handler function-pointer table. The table's owning type and registration path have not yet been identified, so it is not labelled as a specific C++ vtable.

## What this proves / does not prove

### Proven by this static disassembly

1. The supplied unpacked image is a valid AMD64 PE32+ image with seven sections.
2. The unique GetGuildInfo ACK callback log string is referenced from a function at VA `0x141522CD0`.
3. That function receives one integer in `EDX` and a vector-like object in `R8`.
4. The vector element size is `0x48` bytes.
5. The second integer printed by the success callback's `(%d)(%d)` log is the vector element count, not a second scalar argument read from the packet in this function.\n6. A distinct adjacent failure callback logs two scalar values as `eGuildMatchType` and `eFailedReason`; that failure-path signature must not be projected onto the success callback.

### Not yet proven

1. The network packet's exact byte offsets, widths, and signedness.
2. Whether the first integer is exactly `eGuildMatchType` or another related enum (likely, but requires caller/decoder tracing).
3. The meanings and offsets of the `+0x38` and `+0x40` record fields.
4. Whether the callback's successful completion causes the waiting-room UI to leave “กำลังเตรียม”.
5. The exact server ACK646 body required by R187237.

## Next investigation

Trace the registration/dispatch path that calls VA `0x141522CD0`, then identify the network decoder that constructs the vector passed in `R8`. Recover the vector record's 0x48-byte layout and the first integer's source before changing the server serializer.

Keep ACK646 and all speculative response serializers unchanged until that decoder path is confirmed.
