# Task67 — R187237 Status 0 ApplyBtn Caller and Selected TeamList PartyID

**Client:** R187237 unpacked binary  
**SHA-256:** `caa4328d361ede1756525f198a17c5834a78d0f9ae6354213b96580fc1f95922`  
**Branch:** `work/r187237-room-inner-opcode-compat`

## Executive result

Status 0 is no longer an unidentified callsite. The sender at `0x141020286` is reached through the `ApplyBtn` branch in GuildMatch UI function `0x14101FD70–0x14102043A`.

The branch parses the dialog's `TeamList` data, selects an indexed record using stride `0xB0`, loads the record qword at offset `-0x30`, and passes that qword to `0x14068F2D0` with Status 0.

This supports the precise label **ApplyBtn / selected TeamList entry / Status 0**. It does not establish the backend meaning (e.g. application, invitation, reservation, or acceptance) beyond the UI action name.

## 1. UI branch proof

At `0x141020089–0x1410200A4`, the function compares the button text with the literal `ApplyBtn` at `0x141b67da8`.

On a match:

1. It obtains the dialog data at `[rdi+0x80]`.
2. It reads the associated string/list content.
3. It searches the content for the literal `TeamList` (immediate qword comparison at `0x141020108–0x141020115`).
4. It derives an indexed record address using stride `0xB0`.
5. At `0x14102027C–0x141020281`, it loads qword `[record-0x30]` into `r8`.
6. At `0x141020283`, it sets `edx = 0`.
7. At `0x141020286`, it calls `0x14068F2D0`.

Thus the Status 0 PartyID is selected from a TeamList record under the ApplyBtn branch.

## 2. Distinguish other buttons

The same UI function contains separate branches for:

- `CancelBtn`
- `GuildSearchBtn`
- `AllViewBtn`
- `NextBtn`
- `PrevBtn`
- `Search`
- `ApplyBtn`

The Status 0 sender call is in the ApplyBtn branch, not the CancelBtn branch. The CancelBtn branch at `0x14101FE59` invokes a different helper (`0x14101FBC0`), not `0x14068F2D0`.

## 3. Status map after Task66/67

| Status | Proven Client UI context | Caller-supplied ID source | Boundary |
|---:|---|---|---|
| 0 | ApplyBtn branch | selected TeamList record qword at `-0x30` | UI label known; backend transition unknown |
| 1 | Accept dialog Yes branch | caller object qword at `+0x98` | Yes path known; backend transition unknown |
| 2 | Accept dialog No branch; also list/collection loops | selected/list entry qword at `+0x30` | No path known; also used for collection operations |
| 3 | explicit Cancel PartyID callsite | caller-provided qword | Cancel label confirmed |

Do not treat these as globally defined enum semantics. The same Status 2 appears in both a No-button branch and list/collection loops.

## 4. Server decision

Raw 1469 body remains confirmed as Int16 Status + Int64 PartyID for helper `0x14068F2D0`, but keep the handler fail-closed until server-side state transitions and the identity/ownership model are implemented. The UI label ApplyBtn alone does not prove what server-side operation Status 0 must perform.

## Validation

Static disassembly of the uploaded R187237 Client binary. No live Client test, C# build, Node test execution, or successful GitHub Actions run is claimed.
