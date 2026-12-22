# Task95 — Raw295 third-Int32 sender discriminator audit

## Scope

Continue Task94 by identifying exactly how the R187237 Client constructs Raw295 field 3. This is intended to prevent the field from being mistaken for the destination room's RoomKindID and to narrow the interpretation of the values already logged by `295_RESOLUTION_DIAGNOSTIC`.

Client artifact:
- `trgame_unpacked.exe`
- SHA-256: `caa4328d361ede1756525f198a17c5834a78d0f9ae6354213b96580fc1f95922`

## Recovered dataflow

Raw295 caller remains in `0x141511680–0x14151508C`; the packet construction branch is `0x14151234E–0x141512419`.

Immediately before the helper call:

- `r15d` is loaded from `[rax+0x1C]` and passed as builder argument 2 (first Int32 in the packet).
- `r12d` is copied from `[rbp-0x50]` and passed as builder argument 3 (second Int32 in the packet). Task92/93 show no reaching definition on this Raw295 path.
- The third Int32 is held in `esi`, passed as builder argument 4, and selected by explicit Client-side branches:
  - default: `79` (`0x4F`);
  - when the Client state value in `r13d` equals `83` (`0x53`): `80` (`0x50`);
  - when helper `0x141844D00(r13d)` returns true: `143` (`0x8F`);
  - when helper `0x141844D40(r13d)` returns true: `144` (`0x90`).

At `0x14151175B`, the same `r13d` used by the branch logic is loaded from the Client network-manager object at offset `+0x9860`. It is therefore a Client state discriminator, not a value read from the selected Server room.

## Exact helper predicates

The helper at `0x141844D00` returns true for:
- `0x88–0x8E` where the bit mask `0x6B` selects `0x88`, `0x89`, `0x8B`, `0x8D`, and `0x8E` (decimal 136, 137, 139, 141, 142);
- `0x10C` (268);
- `0x128` (296);
- `0x129` (297).

The helper at `0x141844D40` returns true only for:
- `0x8A` (138);
- `0x8C` (140).

The branch first checks the exact `83` case, then the `D00` predicate, then the `D40` predicate; otherwise the field remains 79. The earlier Raw295 entry gate at `0x14151233E–0x141512348` also calls `0x141844C20` on this Client state value before the Raw295 branch is allowed.

## Interpretation and compatibility consequence

1. Field 3 is a Client-generated category/discriminator derived from the Client network-manager state at `+0x9860`.
2. The emitted values 79, 80, 143, and 144 are not proof that the target Server room has the same `RoomKindID`.
3. The value 80 is emitted for Client state 83; values 143 and 144 are emitted for two specific sets of Client state values. These are transformations, not identity copies.
4. The current server diagnostic correctly calls this value a `clientRoomKindHint`; it must not be used to override the actual room kind resolved from the server's room mirror.
5. This does not resolve whether PartyID low DWORD identifies the source waiting room or the destination room. Task94's two-lookup correlation remains necessary.
6. No routing, password, authorization, or RoomKind policy changes are approved by this finding.

## Validation limits

- Static disassembly review of the uploaded R187237 Client only.
- No decrypted live Raw295 capture, C# build, Node acceptance run, or successful GitHub Actions run is claimed.
