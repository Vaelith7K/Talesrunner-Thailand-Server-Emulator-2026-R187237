# Task61 — R187237 GET_PARTY_ID_ACK Success Callback and Failure Sibling

**Client:** R187237 unpacked binary  
**SHA-256:** `caa4328d361ede1756525f198a17c5834a78d0f9ae6354213b96580fc1f95922`

## Executive finding

The callback behind outer ACK 1991 is now located beyond the parser's vtable dispatch:

- The ACK parser at `0x1407240B0` writes the incoming 8-byte value to Network Manager + `0x9450`.
- It invokes vtable slot `+0x1CB8`.
- The relevant `CTRNetEventHandler` vftable has its address point at file offset `0x1DC72B0`.
- Vftable entry `+0x1CB8` (file offset `0x1DC8F68`) points to callback VA **`0x141523A70`**.
- The immediately following vftable entry `+0x1CC0` (file offset `0x1DC8F70`) points to VA **`0x141523BC0`**, whose diagnostic string explicitly names `CTRNetEventHandler::onRecvGuildMatchGetPartyIDFailed`.

The success-side callback at `0x141523A70` reads the stored qword from Network Manager + `0x9450`, checks that it is positive and not equal to a global sentinel, validates the current room/UI context, and then invokes downstream GuildMatch UI/state helpers.

This confirms that ACK 1991's Int64 value is not merely a parsed diagnostic field: the Client stores it as persistent PartyID state and consumes it in the success callback.

## 1. Vftable slot resolution

The Client parser's call sequence is:

- `0x1407240D5`: load event-handler object from manager + `0x6610`
- `0x1407240DC`: load the qword at manager + `0x9450`
- `0x1407240E3`: load event-handler vftable
- `0x1407240F0`: indirect tail-call through vftable slot `+0x1CB8`

The relevant vftable pointer sequence in .rdata includes:

| Vftable offset | File offset | Function target | Evidence |
|---:|---:|---|---|
| `+0x1CB8` | `0x1DC8F68` | `0x141523A70` | Success-side callback invoked by ACK parser |
| `+0x1CC0` | `0x1DC8F70` | `0x141523BC0` | Failure sibling; explicit diagnostic name |

The vftable address point is `0x1DC72B0`; the pointer immediately preceding it is the RTTI complete-object-locator pointer. This is why the slot offset is measured from `0x1DC72B0`, not from the surrounding string data.

## 2. Success-side callback VA 0x141523A70

Observed operations:

1. Resolves the active Client room/context object.
2. Checks a Client-side state flag at object offset `+0xA8`.
3. Reads current room-kind/context information and permits a restricted set of room contexts.
4. Loads the 64-bit PartyID from Network Manager + `0x9450`.
5. Compares the qword against a global sentinel and rejects non-positive values.
6. Obtains GuildMatch UI/state helpers and passes the value onward through the downstream helper chain ending at `0x140697620`.
7. Clears the callback's pending/state flag on the exit path.

The callback does not reinterpret the qword as an Int32. The full 64-bit value is loaded with a qword instruction and used in its validity checks. The observed downstream call arguments do not establish that this qword is passed as a lookup key to the next helper, so no such mapping is claimed.

This is direct evidence for a valid positive 64-bit PartyID on the success path. It does not identify the server-side allocator or the uniqueness scope.

## 3. Failure sibling VA 0x141523BC0

The adjacent vftable entry points to `0x141523BC0`. This function:

- Receives a 32-bit failure reason in `edx`.
- Emits the diagnostic string `CTRNetEventHandler::onRecvGuildMatchGetPartyIDFailed`.
- Logs the failure reason.
- Notifies the associated GuildMatch UI/state object when present.

This aligns the ACK 1991 parser's success callback with a distinct GetPartyID failure callback in the same event-handler vftable.

## 4. Relationship to MyPartyInfo

The separate MyPartyInfo callback at `0x141562410` also reads a qword at the party structure offset `+0x30`, logs it using `ID = [%ld]`, and copies it into a UI model field as a 64-bit value.

This is consistent with the GuildMatch Client retaining 64-bit party identity across both the GetPartyID ACK path and MyPartyInfo state. However, this pass does **not** prove the two values are always equal, nor does it prove the existing Server's composed `GuildMatchRoomID + reserved dword` representation is semantically correct.

That distinction is important: the current Server MyPartyInfo serializer writes an Int32 GuildMatchRoomID followed by Int32 value 1 at the qword position. The Client consumes those bytes as a qword. Until the server-side PartyID contract is proven, do not treat that legacy composition as the authoritative PartyID allocation.

## 5. Server-side implications

The correct server contract must supply a valid positive Int64 PartyID for ACK 1991. The existing Int32 `CurrentPartyID` fields and Int32 `GuildMatchRoomID` fields are not sufficient proof of that contract.

Keep the current behavior:

- Raw 80 remains intercepted.
- ACK 1991 remains withheld.
- No 64-bit value is synthesized from `GuildMatchRoomID`.
- Raw 1469 remains fail-closed until PartyID-to-party mapping and status semantics are complete.

## 6. Next implementation gate

1. Trace downstream helper `0x140697620` and the object it updates.
2. Determine the source and lifecycle of the qword stored at manager + `0x9450`.
3. Confirm whether MyPartyInfo's qword at structure + `0x30` is the same PartyID.
4. Recover the raw 80 sender and verify its body.
5. Implement an explicit server-side 64-bit PartyID lifecycle only after the identity scope is established.

## Validation

Static disassembly of parser, vftable entries, success callback, failure sibling, and MyPartyInfo callback. No live Client test, C# build, Node test execution, or GitHub Actions success is claimed.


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
