# Task84 — PartyID +0x9450 consumer census and packed Room wrapper contracts

## Scope

Audit direct disassembly references to the Client Network Manager's qword at +0x9450, focusing on outgoing packet builders that consume the value after ACK1991/MyPartyInfo.

Client: `trgame_unpacked.exe`  
SHA-256: `caa4328d361ede1756525f198a17c5834a78d0f9ae6354213b96580fc1f95922`  
Image base: `0x140000000`

## Executive findings

1. The full `objdump -D -Mintel` output contains 14 direct references to displacement `+0x9450` in the relevant manager/context-shaped operands.
2. Three packet-builder functions read the qword and serialize it into outer Room wrapper 1885:
   - `0x14068E910`: inner opcode 1348 (`0x0544`), status Int16, PartyID Int64; status 3 appends Int32 zero.
   - `0x14068EBD0`: inner opcode 1703 (`0x06A7`), status Int16, PartyID Int64; status 3 appends Int32 zero.
   - `0x14068F2D0`: inner opcode 1266 (`0x04F2`), status Int16, PartyID Int64; the wrapper returns without sending when status is zero.
3. The shared qword is therefore actively reused by multiple distinct outgoing packed Room operations, not merely displayed in UI.
4. The qword's writers remain phase-separated: ACK1991 writes it before MAKE_ROOM_REQ; MyPartyInfo writes a room-derived qword after the RoomKind79 room has been created. The same slot does not prove the values are equal.
5. One additional byte-store pair at offsets +0x9450/+0x9451 exists in a large packet-dispatch function. Its base object has not been proven to be the same Network Manager instance, so it is recorded as an unresolved offset collision rather than classified as a PartyID write.

## 1. Direct reference inventory

The direct references found by searching the full executable disassembly include:

- `0x1402755B3`: reads qword and passes it to helper `0x140638A00` with related manager state.
- `0x140675D8B`, `0x140675DFB`: reads qword in paired context helpers.
- `0x14068E962`: wrapper 1348.
- `0x14068EC22`: wrapper 1703.
- `0x14068F334`: wrapper 1266.
- `0x140723FB0`: MyPartyInfo parser writes qword.
- `0x1407240C0`: ACK1991 parser forms the destination for an 8-byte copy.
- `0x1407240DC`: reads qword for ACK1991 callback dispatch.
- `0x140D98CAC`: reads qword and passes it to helper `0x140638E20`.
- `0x1415123C2`: reads qword and forwards it to helper `0x1406C2ED0`.
- `0x141523AF1`: ACK1991 success callback reads and validates qword.
- `0x141523CC5`: compares the qword with a pending/UI object value.

A separate dispatcher instruction pair at `0x14065EAB4` and `0x14065EABB` writes byte 1 at offsets +0x9450 and +0x9451 from a stack-held base pointer. The available disassembly does not establish that this base pointer is the same Network Manager object used by the PartyID parser. It is not counted as a confirmed PartyID writer.

## 2. Wrapper 1348 — VA 0x14068E910

Arguments:
- RCX: manager/context
- EDX: status
- Manager +0x9450: 64-bit PartyID

Serialized packet:
| Field | Width | Value |
|---|---:|---|
| Outer opcode | 2 | 1885 (`0x075D`) |
| Inner opcode | 2 | 1348 (`0x0544`) |
| Status | 2 | low 16 bits of EDX |
| PartyID | 8 | manager +0x9450 |
| Optional tail | 4 | zero only when status equals 3 |

The packet is submitted through `0x1406705A0`.

Observed callsites:
- `0x14035102D`: status 5.
- `0x14102478E`: caller-supplied status.
- `0x141097730`: caller-supplied status.
- `0x141099040`: caller-supplied status.
- `0x1410A3532`: status 4.

## 3. Wrapper 1703 — VA 0x14068EBD0

Serialized packet:
| Field | Width | Value |
|---|---:|---|
| Outer opcode | 2 | 1885 (`0x075D`) |
| Inner opcode | 2 | 1703 (`0x06A7`) |
| Status | 2 | low 16 bits of EDX |
| PartyID | 8 | manager +0x9450 |
| Optional tail | 4 | zero only when status equals 3 |

Observed callsites:
- `0x1403547B7`
- `0x141097EA2`
- `0x1410A4F8B`

The two later callsites load status from object field +0x78 after checking a separate object state value against 2 or 5. This shows the wrapper is reused by multiple state branches; the business meaning of those state values is not assigned here.

## 4. Wrapper 1266 — VA 0x14068F2D0

Arguments:
- RCX: manager/context
- EDX: status
- R8: caller-supplied 64-bit value, separate from PartyID
- Manager +0x9450: PartyID copied into the packet

If EDX is zero, the function returns without submitting this wrapper. Otherwise:

| Field | Width | Value |
|---|---:|---|
| Outer opcode | 2 | 1885 (`0x075D`) |
| Inner opcode | 2 | 1266 (`0x04F2`) |
| Status | 2 | low 16 bits of EDX |
| PartyID | 8 | manager +0x9450 |

Observed callsites include:
- `0x141020286`: status 0, early return.
- `0x141021451`: status 1.
- `0x14102159C`: status 2 in a collection loop.
- `0x14102162D`: status 2 in a separate object-state branch.
- further status 2 calls in the same caller family.

This is the packed 1266 stage already separated in Task65 from the distinct raw1469 request. Do not treat inner 1266 as raw1469.

## 5. Lifecycle interpretation

Combined with Task70 and Task83:

- MyPartyInfo parser writes its 64-bit field into manager +0x9450.
- ACK1991 parser copies its 8-byte body into that same field.
- MyPartyInfo callback uses the qword as a 64-bit GuildMatch map key.
- Three different Room wrapper builders later read the qword and serialize it in outgoing packet bodies.
- ACK1991's value must be valid before the success callback sends MAKE_ROOM_REQ.
- The RoomServer's new GuildMatchRoomID is allocated during MAKE_ROOM handling, and MyPartyInfo carries that later room-derived value.

Thus +0x9450 is shared current GuildMatch PartyID state across response parsing, UI/map behavior, and multiple outgoing operations. But static consumers alone do not identify the authoritative pre-room server-side source or prove the ACK1991 and MyPartyInfo values are numerically equal.

## 6. Server decision

No production source change is made in this task.

Keep:
- Raw80's exact four-byte Int32 validation.
- Room state as diagnostic context only.
- ACK1991 withheld pending proof of its independent pre-room identity source.
- Legacy Account.CurrentPartyID (ordinary Party Int32) separate.
- Raw1469 fail-closed until its PartyID owner/status lifecycle is implemented.

Do not substitute the later room-derived `(1UL << 32) | GuildMatchRoomID` for ACK1991 solely because both phases share the same Client storage slot.

## 7. Next investigation

1. Trace the MakeRoom descriptor at manager +0x5608 back to its initialization and check whether it references the pre-room PartyID indirectly.
2. Trace object construction/reset paths for the manager +0x9450 field and determine when it is cleared.
3. Identify the server-side owner and allocator for the pre-room identity required by ACK1991.
4. Reconcile the three wrapper call families with the Client's Lobby, room-entry, and GuildMatch action lifecycle.
5. Implement ACK1991 only after the independent identity's scope and lifetime are established.

## Verification limits

- Re-disassembled the uploaded Client using `objdump -D -Mintel`.
- Searched all direct +0x9450 displacement references.
- Reconstructed the three packed Room wrapper field sequences from the actual store widths and order.
- Confirmed representative callsite status arguments.
- No C# build, full acceptance suite, live Client test, or successful GitHub Actions run is claimed.
