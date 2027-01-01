# Task65 — R187237 PartyID Dual-Source Helper and Status Caller Dataflow

**Client:** R187237 unpacked binary  
**SHA-256:** `caa4328d361ede1756525f198a17c5834a78d0f9ae6354213b96580fc1f95922`  
**Branch:** `work/r187237-room-inner-opcode-compat`

## Executive result

This pass confirms that Client helper `0x14068F2D0` can send two distinct 64-bit Party identifiers in two different protocol messages:

- Packed RoomServer wrapper inner opcode 1266 takes its Int64 from Network Manager `+0x9450`.
- Direct raw opcode 1469 takes its Int64 from the helper's caller-supplied `r8` argument.

Callsite inspection shows the caller-supplied value is loaded from Party/list objects (commonly `[object+0x30]`) or another collection field (`[object+0x98]`). This is consistent with a distinction between the current manager-held PartyID and a selected/list PartyID, but their exact business roles and equality relationship are not proven.

The evidence materially narrows the PartyID model and confirms the raw-1469 body width. It does not justify enabling raw 1469 or synthesizing ACK 1991.

## 1. Helper 0x14068F2D0: two ID sources

### 1.1 Helper inputs

At function entry:

- `edx` is saved as Status (`r14d` / `edi`, depending on helper path).
- `r8` is saved as a 64-bit caller-provided value (`r15`).
- `rcx` is the Network Manager pointer.

### 1.2 Packed wrapper inner 1266

For nonzero Status, helper reads:

`[NetworkManager + 0x9450]`

and writes this qword after:

1. Outer opcode 1885 (`0x075D`)
2. Inner opcode 1266 (`0x04F2`)
3. Int16 Status

The qword is written as an 8-byte field. This is the manager-held ACK1991 PartyID.

### 1.3 Direct raw 1469

The helper separately builds a packet containing:

1. Raw opcode 1469 (`0x05BD`)
2. Int16 Status
3. Int64 from caller-supplied `r8` (saved in `r15`)

This direct raw-1469 send is gated by a server setting. The helper reads the setting with default `"true"`; exact value `"false"` skips this send. Status 0 skips the packed wrapper/inner-1266 branch but can still reach the setting-gated raw-1469 send.

**Important:** the helper does not simply duplicate one ID into both packets. It uses manager `+0x9450` for inner 1266 and caller `r8` for raw 1469.

## 2. Caller-supplied ID sources

### 2.1 Status 0 caller

At `0x141020286`, the caller computes an indexed record address using stride `0xB0`, then loads qword at record offset `-0x30` into `r8`. It invokes helper with Status 0.

This caller is inside a GuildMatch UI function referencing controls including Cancel, Guild Search, All View, Next, Previous, Search, and Apply. The exact event branch that selects Status 0 remains unresolved.

### 2.2 Status 1 caller

At `0x141021451`, caller loads qword `[rbx+0x98]` into `r8` and invokes helper with Status 1. The function then iterates list/party entries and issues Status 2 operations for their IDs.

The value at `+0x98` is a qword field from the caller object; this pass does not claim it is the same structure field as PartyInfo `+0x30`.

### 2.3 Status 2 caller in Accept dialog

At `0x14102183F`, inside function `0x141021730–0x1410218D4` with diagnostic string `GUILD_MATCH_UI::CGuildMatchAcceptDlg::onButtonEventNotify`, caller loads:

`r8 = [selectedItem + 0x30]`

and calls helper with Status 2.

The same function checks list/UI state and status values before reaching this call. This confirms the caller-provided ID comes from the selected item in the Accept dialog, but does not distinguish accept vs reject action.

### 2.4 Status 2 collection callers

At `0x141021B86` and `0x141021BC7`, caller loads `[entry + 0x30]` and invokes helper with Status 2 while iterating collection entries.

These `+0x30` values are structurally consistent with the PartyInfo ID field previously observed in MyPartyInfo parsing and map-key insertion, but this pass does not prove every such object has the exact same type.

## 3. Consequences for PartyID identity

The Client has at least two separate dataflow sources entering the same helper:

- Manager PartyID: `NetworkManager + 0x9450`, used by wrapper inner 1266.
- Caller-selected/list ID: helper argument `r8`, used by raw 1469.

MyPartyInfo's qword at PartyInfo `+0x30` is known to be a 64-bit key in the Client Party map. Some raw-1469 callers load a qword at object `+0x30`, so those callsites are compatible with passing a Party-map ID. However, no direct equality or assignment between that PartyInfo qword and manager `+0x9450` is established.

A robust Server implementation should model these as separately sourced 64-bit IDs until evidence proves they share an identity domain.

## 4. Raw 1469 request body is now confirmed

Unlike the earlier Task59 inventory, this pass disassembles the actual packet builder. The raw-1469 body constructed by helper `0x14068F2D0` is:

| Field | Width | Source |
|---|---:|---|
| Status | 2 bytes | helper `edx` |
| PartyID | 8 bytes | caller `r8` |

Total body length: **10 bytes**.

This confirms the helper's raw-1469 construction, not necessarily every possible raw-1469 sender. The direct send remains setting-gated.

## 5. Server decision

Keep current fail-closed behavior until status semantics and server state transitions are established:

- Raw 1469 body is known to be Int16 + Int64 for this Client helper.
- Status 3 is explicitly labelled Cancel PartyID in a caller.
- Status 0 is the ApplyBtn/TeamList path (backend transition unknown); Status 1 is the Accept dialog Yes-path action and Status 2 is used on its No-path plus collection paths, without a universal status meaning.
- Manager-held PartyID and caller-supplied PartyID must remain distinct fields in the protocol model.
- Do not use MyPartyInfo composite qword or GuildMatchRoomID as a substitute for ACK1991 PartyID.
- Do not enable Raw 1469 or emit ACK 1991 from this evidence alone.

## Validation

Static disassembly of the uploaded R187237 Client binary. No live Client test, C# build, Node test execution, or successful GitHub Actions run is claimed.


## 6. Task67 — Status 0 caller refinement

Status 0 callsite `0x141020286` is under the UI `ApplyBtn` label branch, not the CancelBtn branch. The ApplyBtn path parses `TeamList`, indexes a record with stride `0xB0`, and passes qword `[record-0x30]` to the raw-1469 helper with Status 0. Backend semantics remain unproven.


## 7. Task68 — Raw 1469 is gated by enableMakeGuildParty

The string lookup in helper `0x14068F2D0` is now resolved to the literal ServerSetting key `enableMakeGuildParty` at VA `0x141B8E170`. The default value adjacent to it is `"true"`; the helper compares the resolved value to literal `"false"` at `0x141B52568` and skips the direct raw-1469 send only on that exact match.

This supports describing raw 1469 as part of the Make Guild Party feature path. It does not prove that every raw-1469 sender uses this helper or define the server state transitions.
