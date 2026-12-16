# Task64 — R187237 PartyID Cross-Use, ActionNotify Map Lookup, and Raw-80 Caller Classification

**Client:** R187237 unpacked binary  
**SHA-256:** `caa4328d361ede1756525f198a17c5834a78d0f9ae6354213b96580fc1f95922`  
**Branch:** `work/r187237-room-inner-opcode-compat`

## Executive result

This pass establishes three separate facts and keeps their relationship bounded:

1. **MyPartyInfo ID is a real Party-map key.** The MyPartyInfo callback copies the qword at party structure `+0x30` into UI model `+0x88`. The ActionNotify callback later calls `0x14141BD20`, which reads that model field and searches the ordered tree at `+0x98` using a 64-bit comparison.
2. **ACK 1991 PartyID is used after receipt.** The success callback validates the qword stored at Network Manager `+0x9450`. Several Client senders subsequently place that same qword into RoomServer wrapper messages. The callback's downstream helper `0x140697620` does not receive the qword as an argument, and this pass found no direct assignment/equality connecting `+0x9450` to the MyPartyInfo model key.
3. **Raw 80 is overloaded across unrelated caller contexts.** The three raw-80 sender constructions previously inventoried resolve to Farm Point, Myroom dialog close, and Guild Farm paths. None is proven to be the GuildMatch GetPartyID request. The CSV name is therefore not enough to identify which raw-80 frame the AgentServer handler should accept.

No server protocol behavior is enabled by this pass. Raw 80 and raw 1469 remain fail-closed; ACK 1991 remains withheld.

## 1. MyPartyInfo key lookup is confirmed

### 1.1 MyPartyInfo callback

At `0x141562410` (`CTRNetPlayManager::onRecvGuildMatchMyPartyInfoOK`):

- `0x14156242B` reads qword `[r8+0x30]`.
- `0x141562435` logs it as `ID = [%ld]`.
- `0x141562461` reloads the qword.
- `0x14156246C` copies the full qword to UI model `[rcx+0x88]`.
- `0x14156247D` calls `0x14141BB20` with the full party-info structure.

### 1.2 Party map insertion

At `0x14141BB20`:

- Loads qword `[rdx+0x30]`.
- Uses UI model map/tree at `[rcx+0x98]`.
- Compares the qword against tree node keys at `[node+0x20]`.
- Inserts/associates the party-info data under that 64-bit key when no matching node exists.

This establishes that the MyPartyInfo qword is an operational map key, not merely a log field.

### 1.3 ActionNotify retrieves the same MyPartyInfo map entry

At `0x1415237E0`:

- On Status == 1, it checks the current GuildMatch UI/room context.
- If the callback's flag argument is set, it resolves the UI model through `0x141562010`.
- At `0x1415238F9`, it calls `0x14141BD20`.
- `0x14141BD20` reads UI model `+0x88`, rejects the global sentinel and non-positive values, then searches the tree at `+0x98` using a 64-bit key comparison.
- The returned PartyInfo entry is used to copy its fields and continue the ActionNotify update path.

Therefore MyPartyInfo's qword is used by the GuildMatch ActionNotify flow as a 64-bit Party-map lookup key.

## 2. ACK 1991 PartyID state is consumed by outbound room messages

### 2.1 ACK parser and success callback

The parser at `0x1407240B0` reads 8 bytes into Network Manager `+0x9450` and invokes vtable slot `+0x1CB8`, resolved to `0x141523A70`.

The success callback:

- Reads qword `[manager+0x9450]` at `0x141523AF1`.
- Rejects the global sentinel and values <= 0.
- Resolves the active room/UI context.
- Calls `0x140697620` at `0x141523B85`.

The helper `0x140697620` builds a context structure and delegates to `0x1406976C0`. The helper uses room/context fields and manager flags such as `+0x944C` and `+0x5430`; it is not passed the PartyID qword as a separate argument. This callback chain therefore confirms validation and follow-up work, but does not establish a direct PartyID-to-MyPartyInfo-map assignment.

### 2.2 Direct outbound uses of manager +0x9450

Three Client sender functions explicitly load the qword from manager `+0x9450` and write it as an 8-byte field after RoomServer wrapper headers:

| Sender function | Wrapper / inner opcode | Body fields observed |
|---|---|---|
| `0x14068E910` | Outer 1885, inner 1348 | Int16 status, Int64 from manager `+0x9450`; Status 3 adds a trailing Int32 zero |
| `0x14068EBD0` | Outer 1885, inner 1703 | Int16 status, Int64 from manager `+0x9450` |
| `0x14068F2D0` | Outer 1885, inner 1266 (conditional) | Int16 status, Int64 from manager `+0x9450` |

The first two functions write the wrapper and inner opcode before writing the status and full qword. The third function also contains a separate direct raw-1469 packet path, described below.

This confirms that the ACK 1991 qword is persistent Client state used in later outbound room commands. It still does not prove that it equals the MyPartyInfo qword.

## 3. Raw 1469 helper behavior: dual outbound protocol path

Function `0x14068F2D0` receives:

- `edx`: status, saved as `r14d`
- `r8`: 64-bit PartyID, saved as `r15`
- `rcx`: network manager

When Status is nonzero, it first builds and submits:

- Outer opcode 1885 (`0x075D`)
- Inner opcode 1266 (`0x04F2`)
- Int16 status
- Int64 PartyID from manager `+0x9450`

The function then reads a server-setting value using default string `"true"`. If that setting is exactly `"false"`, it skips the direct raw-1469 send. Otherwise it builds a separate packet containing:

- Raw opcode 1469 (`0x05BD`)
- Int16 status
- Int64 PartyID from the caller's `r8` argument

Thus raw 1469 is not the only outbound operation in this helper. Nonzero statuses also produce the wrapper/inner-1266 message; the direct raw-1469 message is gated by the setting value. Status 0 skips the wrapper/inner-1266 section but still reaches the setting-gated raw-1469 section.

The status call-site inventory and the explicit Status 3 cancel label remain as recorded in Task59. Statuses 0, 1, and 2 are still not semantically named.

## 4. Raw-80 sender contexts are now classified more narrowly

Task62 identified three packet constructors. Caller inspection now adds these contexts:

| Constructor | Caller | Additional caller evidence | Classification |
|---|---|---|---|
| `0x1406B4890` | `0x1411A63ED` in function `0x1411A6140–0x1411A66E9` | Caller references `FAILED_BUY_FARM_POINT_CREATE_FARM` and `FAILED_BUY_FARM_POINT`; constructor writes `FARM_REQ` (1192) before raw 80 | Farm Point path; not proven GuildMatch GetPartyID |
| `0x1406C1600` | `0x1411B2176` in function `0x1411B1F70–0x1411B21E4` | Caller diagnostic string is `CTRMyroomDlg::close`; constructor writes a UInt16 string length and string bytes after raw 80 | Myroom dialog close path; not proven GuildMatch GetPartyID |
| `0x14141B4D0` | `0x140164287`, `0x1401672F4`, `0x141028FF9`, `0x14102BD4E` | Constructor contains `MSG_ENTER_GUILD_FARM_NEED_CONDITION` and `MSG_NOT_USE_CHARACTER_ROOMKIND` diagnostics | Guild Farm entry path; not proven GuildMatch GetPartyID |

The empty-body candidate is not an isolated empty request: its constructor writes Farm opcode 1192 and then raw 80 in the same submitted packet buffer. The Myroom path is a different caller and a string-body construction. These are distinct contexts and must not be merged into one GetPartyID request contract.

**Current conclusion:** no dedicated GuildMatch GetPartyID raw-80 sender has been positively identified. Keep the Server raw-80 body opaque and do not emit ACK 1991 based on these sender variants.

## 5. Identity relationship still unproven

Evidence now establishes:

- ACK 1991 -> Network Manager `+0x9450` -> positive Int64 validation -> later outbound RoomServer wrapper messages.
- MyPartyInfo body `+0x30` -> UI model `+0x88` -> ordered Party map `+0x98` -> ActionNotify lookup.

No direct assignment, equality comparison, or shared accessor between Network Manager `+0x9450` and MyPartyInfo model `+0x88` was found in this pass. Do not reuse the current Server MyPartyInfo composite value for ACK 1991 until that link is proven.

## 6. Server implementation decision

Keep current behavior:

- Raw 80 remains intercepted with opaque body handling.
- ACK 1991 remains withheld.
- Raw 1469 remains fail-closed.
- No PartyID is synthesized from `GuildMatchRoomID`.
- No server-side Int64 PartyID allocator or ownership map is added yet.

The next proof target is a direct Client-side dataflow between manager `+0x9450` and the MyPartyInfo model key, or a server-observed packet pair proving they are equal. In parallel, the GuildMatch-specific raw-80 sender must be distinguished from Farm Point, Myroom, and Guild Farm uses.

## Validation

Static disassembly of the uploaded R187237 Client and inspection of the current Server branch only. No live Client test, C# build, Node test execution, or successful GitHub Actions run is claimed.


---

## Addendum — Task70 cross-packet storage proof (2026-12-10)

A fresh disassembly of the uploaded `trgame_unpacked.exe` proves a direct shared-state link that was missed in the earlier pass. This supersedes any earlier statement in this report that no assignment or shared storage relationship was found between ACK 1991 and MyPartyInfo.

### MyPartyInfo parser writes the same Network Manager field

Parser VA `0x140723F50`:

- Reads the one-byte success flag.
- On success, calls body reader `0x14074D1B0` with the party-info structure at `[rbp-0x79]`.
- The body reader's qword field at structure offset `+0x30` is located at `[rbp-0x49]`.
- Instruction `0x140723FAC` loads that qword.
- Instruction `0x140723FB0` stores it to Network Manager `+0x9450`.
- It then invokes event-handler vtable slot `+0x1CA8`, the MyPartyInfo callback.

### ACK 1991 parser writes the same field

Parser VA `0x1407240B0` copies exactly 8 bytes from the ACK body into the same Network Manager `+0x9450` field, then dispatches vtable slot `+0x1CB8` to the GetPartyID success callback.

### Corrected conclusion

The two packet paths do not merely have similar 64-bit values:

- MyPartyInfo structure `+0x30` -> Network Manager `+0x9450`.
- ACK 1991 body Int64 -> Network Manager `+0x9450`.

They directly converge on the same Client state slot. The MyPartyInfo qword is also used as a 64-bit key in the GuildMatch party-info tree. The Client therefore treats both packet paths as writers to the same current PartyID state location.

This is strong evidence that the MyPartyInfo qword is the current PartyID representation expected by the Client. It does not prove that every MyPartyInfo update and every ACK 1991 response must be numerically identical in every lifecycle state; that requires observing the protocol transition. But it removes the earlier basis for treating the two fields as separate namespaces.

### Server-side consequence

The current MyPartyInfo serializer's qword composition `((ulong)1 << 32) | (uint)room.GuildMatchRoomID` is now a concrete candidate for the Client's current PartyID state, not merely an unrelated map key. It is still necessary to verify that the R187237 server's intended GetPartyID ACK should return this exact value and that the GuildMatch raw-80 request has been identified. Do not enable ACK 1991 solely on the basis of this shared-field proof.

### Validation

Static disassembly of the exact uploaded binary. No live Client test or server build is claimed.
