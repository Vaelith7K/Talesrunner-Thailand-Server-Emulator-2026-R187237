# Task63 — MyPartyInfo 64-bit ID Field, Client Map-Key Use, and Server Wire Composition

**Client:** R187237 unpacked binary  
**SHA-256:** `caa4328d361ede1756525f198a17c5834a78d0f9ae6354213b96580fc1f95922`

## Executive finding

The qword at MyPartyInfo structure offset `+0x30` is confirmed to be a meaningful 64-bit ID value used by the Client's GuildMatch UI model:

- MyPartyInfo callback VA `0x141562410` reads `[r8+0x30]` as a qword.
- It logs the value using the format string `ID = [%ld]`.
- It copies the complete qword into a UI model field at `[rcx+0x88]`.
- It passes the party-info structure to helper VA `0x14141BB20`.
- That helper reads the same qword from `[rdx+0x30]` and uses it as a key in an ordered tree/map associated with the UI model at `[rcx+0x98]`.

The current Server MyPartyInfo serializer writes two Int32 values consecutively at this position:

1. `room.GuildMatchRoomID`
2. `1`

The Client parser reads those 8 bytes as one qword. Therefore the current wire value is exactly:

`((ulong)1 << 32) | (uint)room.GuildMatchRoomID`

This confirms the qword's exact wire composition and Client use as a 64-bit map key. It does **not** yet prove that this MyPartyInfo ID is the same identifier returned by separate ACK 1991 (`GET_PARTY_ID_ACK`). Do not reuse this composite value for ACK 1991 until that identity relationship is established.

## 1. Client callback VA 0x141562410

The function is identified by its diagnostic string `CTRNetPlayManager::onRecvGuildMatchMyPartyInfoOK`.

Relevant instructions:

| VA | Operation |
|---|---|
| `0x14156242B` | Load qword from `[r8+0x30]` |
| `0x14156242F` | Set log format argument / length context |
| `0x141562435` | Use format string `ID = [%ld]` |
| `0x141562461` | Reload the qword from `[rsi+0x30]` |
| `0x14156246C` | Copy qword to UI model field `[rcx+0x88]` |
| `0x141562476` | Pass full party-info structure to `0x14141BB20` |

The callback uses a 64-bit load/store for this field. No 32-bit truncation is visible in this path.

## 2. Client map-key helper VA 0x14141BB20

This helper receives the party-info structure in `rdx` and the UI model in `rcx`.

At entry it:

1. Loads qword `[rdx+0x30]`.
2. Resolves the ordered-tree/map storage at UI model + `0x98`.
3. Compares the qword against existing 64-bit tree keys.
4. Finds or inserts an entry using that qword.
5. Associates the remaining party-info structure/data with the selected map entry.

This confirms the MyPartyInfo qword is a functional 64-bit identity key, not merely a reserved field or a value logged for diagnostics.

## 3. Server serializer's exact wire value

Current shared serializer:

`RoomServer/RoomServer.Packet.Send/GameRoom_UpdateGuildMatchRoomI.cs`

writes the body in this order:

- `writer.Write(room.GuildMatchRoomID);`
- `writer.Write(1);`
- then the room-name string.

The Client body reader at VA `0x14074D1B0` copies 8 bytes into structure offset `+0x30`. On little-endian x64, the first Int32 occupies the low 32 bits and the second Int32 occupies the high 32 bits.

Thus the value currently sent is:

`0x00000001_GuildMatchRoomID`

This report does not decide whether that legacy composition is correct for all R187237 states; it records the exact bytes and Client use.

## 4. Relationship to ACK 1991 remains unresolved

Task58/Task61 established a separate path:

- Raw 1991 parser reads 8 bytes into Network Manager + `0x9450`.
- It invokes the success-side callback at `0x141523A70`.
- That callback validates the stored qword as positive and not equal to a global sentinel.
- The adjacent failure callback at `0x141523BC0` is named `onRecvGuildMatchGetPartyIDFailed`.

This strongly confirms ACK 1991 returns a positive 64-bit PartyID-like value. However, no direct equality comparison or assignment between ACK1991's manager field and MyPartyInfo's structure field `+0x30` has yet been found.

Therefore:

- Do not claim ACK1991 PartyID equals the MyPartyInfo qword.
- Do not use `GuildMatchRoomID` alone as PartyID.
- Do not emit ACK1991 by copying the existing two-Int32 MyPartyInfo composition without proving the identity link.

## 5. Next proof target

The next binary trace should find where the Client copies or compares Network Manager + `0x9450` against the MyPartyInfo UI model field at `+0x88` / tree key `+0x30`. A direct equality, assignment, or shared accessor would establish whether these are the same PartyID namespace.

If they are the same, the existing MyPartyInfo serializer provides a concrete candidate 64-bit encoding to verify against ACK 1991. If they differ, the server needs two distinct 64-bit identifiers or a translation relationship.

## Validation

Static Client disassembly and current Server serializer inspection only. No live Client test, C# build, Node test execution, or GitHub Actions success is claimed.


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
