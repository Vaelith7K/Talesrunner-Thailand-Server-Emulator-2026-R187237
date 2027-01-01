# Task47 — R187237 GuildMatch GetGuildInfo 72-Byte Record Consumer Trace

## Scope and input

Static follow-up on the unpacked R187237 client. The goal is to trace what the GetGuildInfo success callback does with its 72-byte records and identify any safely recoverable field semantics. No server code, opcode map, or serializer is changed.

- Input: `trgame_unpacked.exe`
- Size: 49,935,360 bytes
- SHA-256: `caa4328d361ede1756525f198a17c5834a78d0f9ae6354213b96580fc1f95922`
- Image base: `0x140000000`

## Confirmed callback call chain

Function `0x141522CD0` (the GetGuildInfo success callback candidate) receives:

- `EDX`: an integer argument, saved as `ESI`;
- `R8`: a vector-like object, saved as `R14`.

It first checks client/UI state and obtains an object through `0x14116FCF0`. If the state gates pass, it calls:

1. `0x14102B530` with that object in `RCX` and the original integer argument in `EDX`;
2. iterates the vector from `[R14]` to `[R14+8]`, advancing by `0x48` (72) bytes per record;
3. dispatches records with DWORD `[record+0x38] == 1` to `0x14102C170`;
4. dispatches records with DWORD `[record+0x38] == 3` to `0x14102C850`;
5. for type 3, copies DWORD `[record+0x40]` into client-object offset `+0x2088`, then calls `0x14102D3C0` after the record loop.

The callback destroys/releases the vector-like object through `0x14074AEC0` on exit.

## Consumer details and record-field observations

### Type 1 — function `0x14102C170`

The consumer treats the callback record pointer as its second argument. It reads:

- DWORD at record offset `+0x28` and `+0x2C` for a bounds/availability calculation;
- DWORD at record offset `+0x00`, then uses that value as an index/key in a client-side string/resource lookup path.

The lookup has a fallback string `MSG_RANK_INFO_1` at VA `0x141D67610`. When a value is available, the function formats/constructs a client-side text value from the resolved resource. This is evidence that the record carries at least a resource/string key and additional numeric metadata. It does not establish the field's server-side wire representation.

### Type 3 — function `0x14102C850`

The consumer reads:

- DWORD at record offset `+0x34`, passed as an integer to a formatting helper;
- the client-object DWORD at offset `+0x2088`, which was just copied from record offset `+0x40`.

The formatting path references the format string `%d%s` at VA `0x141B5EEF0`. It also uses the string/resource key path whose fallback is `ITEM_POINT` at VA `0x141B71460`.

This confirms that type-3 records feed a numeric-plus-text UI presentation and update the client object's `+0x2088` field. The exact business meaning of the number and the full 72-byte record schema remain unidentified.

### Follow-up UI update — function `0x14102D3C0`

This function checks the client-object DWORD at `+0x2088` and uses its sign/zero comparison to update multiple UI flag bytes when associated UI elements are active. This confirms that the type-3 `+0x40` value influences subsequent UI state. It does not identify a GuildMatch protocol field name.

## Integer argument boundary

The callback's original `EDX` value is passed unchanged to `0x14102B530`. That routine checks it against a limited set/ranges before continuing through its own UI/state logic. It is therefore a callback context/type argument consumed by the client-side processing path; there is no evidence here that it is a raw network opcode.

## What is now established

- The success callback consumes a vector of 72-byte records.
- The record discriminator is DWORD offset `+0x38`; observed supported cases are 1 and 3.
- Type 1 uses at least `+0x00`, `+0x28`, and `+0x2C`; `+0x00` participates in a resource/string lookup with fallback `MSG_RANK_INFO_1`.
- Type 3 uses at least `+0x34` and `+0x40`; `+0x34` feeds a `%d%s` format path and `+0x40` is copied into client object offset `+0x2088`.
- The callback's integer argument is forwarded to a UI/state routine and must not be mistaken for an opcode based on this evidence.

## Still unresolved

- Which receive decoder populates the vector.
- Whether the vector is assembled from one ACK body or multiple decoded structures.
- The wire-level record encoding, field widths, byte order, and count framing.
- The meaning of the callback integer argument.
- The exact semantic names of the type-1/type-3 records and their fields.
- The relationship between the observed callback-pointer sequence and the receive-dispatch registration path.

## Engineering decision

Do not infer an ACK646 wire schema from these consumer-side offsets. Keep ACK646 serialization unchanged, keep raw80 fail-closed, and keep ACK1991 withheld until the receive decoder or packet-body construction path is identified.

## Validation limits

Static disassembly and string cross-references only. No C# build, automated test, runtime capture, or live client acceptance test is claimed. No server source was modified.
