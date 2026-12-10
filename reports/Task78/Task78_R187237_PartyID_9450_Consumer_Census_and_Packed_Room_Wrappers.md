# Task78 — Client PartyID (+0x9450) consumer census and packed Room wrapper contracts

## Scope

Continue the ACK1991 / MyPartyInfo shared-state investigation by auditing every direct x64 disassembly reference to the Network Manager qword at `+0x9450` in the supplied R187237 Client binary. Focus on uses beyond the two response parsers and the previously documented Raw1469 helper.

Binary: `/mnt/data/trgame_unpacked.exe`  
SHA-256: `caa4328d361ede1756525f198a17c5834a78d0f9ae6354213b96580fc1f95922`  
Image base: `0x140000000`

## Executive findings

1. The full executable disassembly contains 14 direct instruction references to displacement `+0x9450` in the manager-shaped object. The known MyPartyInfo and ACK1991 writes remain the only direct writes found in this scan; the remaining references are reads or a byte write to a separate nearby field.
2. Three additional packet-builder functions read the qword and serialize it into outer Room wrapper 1885:
   - `0x14068E910`: inner opcode 1348 (`0x0544`), status Int16, PartyID Int64; status 3 appends a further Int32 zero.
   - `0x14068EBD0`: inner opcode 1703 (`0x06A7`), status Int16, PartyID Int64; status 3 appends a further Int32 zero.
   - `0x14068F2D0`: inner opcode 1266 (`0x04F2`), status Int16, PartyID Int64; this wrapper is skipped when its status argument is zero.
3. This proves the manager qword is an actively reused GuildMatch PartyID input to multiple distinct packed Room operations. It is not merely a passive UI field.
4. These packet builders do not establish where the qword originated for a given action. ACK1991 and MyPartyInfo both write the same slot, but a prior response can leave a valid value there. Do not assume every use follows a fresh ACK1991.
5. No Server ACK1991 implementation or PartyID ownership change is justified by this consumer census alone.

## 1. Direct reference inventory

A full `objdump -D -Mintel` of the executable was generated and searched for direct memory operands with displacement `0x9450`.

The relevant direct references are:

| VA | Operation | Interpretation |
|---|---|---|
| `0x1402755B3` | read qword | passes current PartyID into a higher-level UI/context helper |
| `0x140675D8B`, `0x140675DFB` | read qword | paired context/formatting helpers |
| `0x14068E962` | read qword | packed wrapper builder 1348 |
| `0x14068EC22` | read qword | packed wrapper builder 1703 |
| `0x14068F334` | read qword | packed wrapper builder 1266 |
| `0x140723FB0` | write qword | MyPartyInfo parser |
| `0x1407240C0` | destination address for 8-byte copy | ACK1991 parser |
| `0x1407240DC` | read qword | ACK1991 callback dispatch input |
| `0x140D98CAC` | read qword | higher-level UI/context helper |
| `0x1415123C2` | read qword | copies PartyID into a later helper call |
| `0x141523AF1` | read qword | ACK1991 success callback validity check |
| `0x141523CC5` | compare qword | pending/UI object comparison against current PartyID |

The other occurrence at `0x14065EAB4` writes a single byte at `+0x9450`; it is not a qword PartyID store and must not be conflated with the two parser writes. The scan is an exact displacement search, not a proof that no aliasing access exists through a different base or computed pointer.

## 2. Wrapper 1348 — VA 0x14068E910

The builder receives:
- RCX: manager/context
- EDX: status
- R8: caller-preserved 64-bit value read from manager `+0x9450`

Packet construction:

| Field | Width | Value |
|---|---:|---|
| outer opcode | 2 | 1885 (`0x075D`) |
| inner opcode | 2 | 1348 (`0x0544`) |
| status | 2 | low 16 bits of EDX |
| PartyID | 8 | manager `+0x9450` |
| optional field | 4 | zero only when status equals 3 |

The builder submits through generic Client send helper `0x1406705A0`.

Observed callsites include:

- `0x14035102D`: status 5.
- `0x14102478E`: status supplied by the caller.
- `0x141097730`: status supplied by the caller.
- `0x141099040`: status supplied by the caller.
- `0x1410A3532`: status 4.

These are separate call paths. Their UI/business labels are not inferred from opcode number alone.

## 3. Wrapper 1703 — VA 0x14068EBD0

The builder receives manager/context and an EDX status. It reads manager `+0x9450` and serializes:

| Field | Width | Value |
|---|---:|---|
| outer opcode | 2 | 1885 (`0x075D`) |
| inner opcode | 2 | 1703 (`0x06A7`) |
| status | 2 | low 16 bits of EDX |
| PartyID | 8 | manager `+0x9450` |
| optional field | 4 | zero only when status equals 3 |

Observed callsites:

- `0x1403547B7`
- `0x141097EA2`
- `0x1410A4F8B`

The two latter callsites load their status from an object field at `+0x78`, after checking a state value at `+0x90` against 2 or 5. This indicates the same wrapper is reused in multiple object-state branches; the raw field values are preserved rather than assigned unverified business labels.

## 4. Wrapper 1266 — VA 0x14068F2D0

This is the previously traced conditional PartyID wrapper.

It receives:
- RCX: manager/context
- EDX: status
- R8: a caller-supplied 64-bit value (not the PartyID)
- manager `+0x9450`: the PartyID copied into the packet

When EDX is zero, it returns without sending this wrapper. For nonzero EDX, the serialized body is:

| Field | Width | Value |
|---|---:|---|
| outer opcode | 2 | 1885 (`0x075D`) |
| inner opcode | 2 | 1266 (`0x04F2`) |
| status | 2 | low 16 bits of EDX |
| PartyID | 8 | manager `+0x9450` |

Observed callsites include:
- `0x141020286`: status 0; wrapper's early-return path.
- `0x141021451`: status 1.
- `0x14102159C`: status 2 inside an iteration over a collection.
- `0x14102162D`: status 2 under a separate object-state branch.
- additional status 2 callsites in the same function family.

This is consistent with Task65's previously recovered Raw1469 helper flow, where the Client sends a status-bearing packed Room operation and then conditionally emits Raw1469. The 1266 wrapper itself is not the Raw1469 packet; it has its own inner opcode and body.

## 5. What this proves about PartyID lifecycle

Combined with Task70:

- MyPartyInfo parser writes its qword into manager `+0x9450`.
- ACK1991 parser writes its eight-byte response into the same manager `+0x9450`.
- MyPartyInfo success callback uses the qword as a 64-bit key in the GuildMatch party-info map.
- Multiple distinct Room wrapper builders subsequently read this same qword and include it in packet bodies.

Therefore `+0x9450` is the shared current GuildMatch PartyID state slot used by response handlers, UI/map logic, and outgoing packed Room operations.

However, the binary evidence does not establish:
- which response first initializes the slot during a fresh Lobby GuildMatch flow;
- whether the slot is cleared when leaving the GuildMatch UI, changing guild, or disconnecting;
- whether ACK1991 always returns the same value later delivered in MyPartyInfo;
- whether a request can be answered from an existing cached PartyID rather than a newly created RoomServer room.

## 6. Server impact

No production source change is made in this task.

Keep the current safe behavior:
- Raw80 accepts only its proven four-byte Int32 body.
- Raw80 room information remains diagnostic context, not a request gate.
- ACK1991 remains withheld until the server-side PartyID source and request/response lifecycle are linked.
- Do not repurpose legacy Int32 `CurrentPartyID`.
- Do not substitute RoomServer `GuildMatchRoomID` for every caller merely because it composes a plausible positive qword.
- Raw1469 remains fail-closed pending server-side ownership/status transitions.

## 7. Next investigation

1. Trace all writers and clear/reset operations for manager `+0x9450`, including object construction, GuildMatch UI teardown, logout, and room leave.
2. Recover the exact caller sequence for Lobby `showDialog`, GuildInfo ACK, Raw80, ACK1991, and MyPartyInfo.
3. Match the pending callback object fields `+0x24`, `+0x28`, `+0x50`, and `+0xA8` with the Lobby request state.
4. Determine whether ACK1991 is a PartyID acquisition, refresh, or lookup response before implementing the Server response.

## Verification limits

- Re-disassembled the uploaded binary using `objdump -D -Mintel`.
- Enumerated direct `+0x9450` displacement references.
- Reconstructed the three packed wrapper bodies from instruction-level field writes and widths.
- Confirmed observed callsite argument setup for representative status 0/1/2/4/5 paths.
- This is static analysis only. No C# build, full acceptance suite, live Client session, or successful GitHub Actions run is claimed.
