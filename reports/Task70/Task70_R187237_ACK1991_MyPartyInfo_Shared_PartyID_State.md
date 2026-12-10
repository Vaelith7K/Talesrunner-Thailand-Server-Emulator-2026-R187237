# Task70 — R187237 ACK1991 and MyPartyInfo Shared PartyID State

**Client binary:** `trgame_unpacked.exe`  
**SHA-256:** `caa4328d361ede1756525f198a17c5834a78d0f9ae6354213b96580fc1f95922`  
**Branch:** `work/r187237-room-inner-opcode-compat`  
**Scope:** Static disassembly of the uploaded Client and read-only inspection of the current Server serializers.

## Executive finding

A direct cross-packet dataflow link has now been proven:

- The MyPartyInfo parser takes the qword at party-info structure offset `+0x30` and writes it to Network Manager `+0x9450`.
- The separate GetPartyID ACK 1991 parser copies its 8-byte body directly into that same Network Manager `+0x9450` field.

These are two packet paths writing the same Client state slot. The MyPartyInfo qword is also used as a 64-bit key in the GuildMatch party-info tree. This is strong evidence that the MyPartyInfo qword is the Client's current PartyID representation.

The current Server serializer already emits this qword as:

`((ulong)1 << 32) | (uint)room.GuildMatchRoomID`

This is now a concrete candidate encoding for ACK 1991, not an unrelated ID namespace. However, the GuildMatch-specific Raw 80 request path/body remains unidentified, so ACK 1991 must remain withheld until that inbound boundary is resolved.

## 1. Binary identity

- File: `/mnt/data/trgame_unpacked.exe`
- Size: 49,935,360 bytes
- SHA-256: `caa4328d361ede1756525f198a17c5834a78d0f9ae6354213b96580fc1f95922`
- PE: AMD64 / PE32+

## 2. MyPartyInfo parser writes manager +0x9450

Parser VA: `0x140723F50`.

Relevant control/data flow:

1. `0x140723F7C` calls body reader `0x1407621F0` to initialize the MyPartyInfo result structure.
2. `0x140723F90` reads the one-byte success flag.
3. If success is 1, `0x140723FA7` calls the full body reader `0x14074D1B0` with structure base `[rbp-0x79]`.
4. The body qword at structure offset `+0x30` is therefore at `[rbp-0x49]`.
5. `0x140723FAC` loads that qword.
6. `0x140723FB0` writes the full qword to `[rdi+0x9450]`, where `rdi` is the Network Manager/context passed to the parser.
7. `0x140723FC9` dispatches the MyPartyInfo event callback through vtable slot `+0x1CA8`.

The parser is the common conditional parser for the MyPartyInfo ACK family: raw inner 669 and outer 1233.

## 3. ACK 1991 parser writes the same field

Parser VA: `0x1407240B0`.

Relevant instructions:

| VA | Operation |
|---|---|
| `0x1407240C0` | Forms destination `manager + 0x9450` |
| `0x1407240C7` | Sets copy length to 8 bytes |
| `0x1407240D0` | Copies ACK body into that destination |
| `0x1407240DC` | Loads the stored qword |
| `0x1407240F0` | Dispatches vtable slot `+0x1CB8` |

The vtable slot resolves to GetPartyID success callback `0x141523A70`.

Therefore, the two parsers are not merely reading fields with similar shapes: both directly write the same eight-byte manager field.

## 4. MyPartyInfo qword is a functional party key

The MyPartyInfo success callback `0x141562410`:

- Reads qword `[partyInfo+0x30]`.
- Logs it as `ID = [%ld]`.
- Copies it into the GuildMatch UI model at `+0x88`.
- Passes the complete party-info structure to `0x14141BB20`.

Helper `0x14141BB20` reads the same qword and uses it as the key in the ordered tree/map at UI model `+0x98`. The value is not truncated to 32 bits.

The ActionNotify lookup helper `0x14141BD20` reads the UI model's `+0x88` qword and searches that same map using 64-bit comparisons. Thus the MyPartyInfo ID participates in actual party-info lookup.

## 5. Server's current wire composition

Current Server file:

`RoomServer/RoomServer.Packet.Send/GameRoom_UpdateGuildMatchRoomI.cs`

The shared serializer `R187237GuildMatchPartyInfoBodySerializer.WriteBody` writes:

1. `writer.Write(room.GuildMatchRoomID);`
2. `writer.Write(1);`

The Client body reader copies those consecutive 4-byte values into the 8-byte MyPartyInfo field at structure offset `+0x30`.

On little-endian x64, the exact resulting qword is:

`((ulong)1 << 32) | (uint)room.GuildMatchRoomID`

Both raw inner 669 and outer 1233 use this shared serializer. This means the existing Server is already placing the composite value into the exact Client field that the ACK 1991 parser also populates.

## 6. GetPartyID success callback and helper clarification

Success callback `0x141523A70`:

- Reads Network Manager `+0x9450`.
- Rejects the global sentinel and values `<= 0`.
- Checks room/UI context and pending state.
- Calls `0x140697620`.

The callback does **not** pass the PartyID qword as a separate argument to `0x140697620`. That helper is a generic Client send/context wrapper used by multiple call sites; it builds a room-wrapper packet (outer 1885, inner 325 / `0x0145`) from room/context fields. It should not be described as a PartyID map lookup or as the authoritative PartyID consumer.

Other Client senders do explicitly load manager `+0x9450` and place the qword in later RoomServer wrapper messages, including the paths inventoried in Task64.

## 7. What is proven vs. still open

### Proven

- MyPartyInfo qword `+0x30` is copied to manager `+0x9450`.
- ACK 1991's 8-byte body is copied to the same manager `+0x9450`.
- MyPartyInfo qword is used as a 64-bit GuildMatch party-info map key.
- Existing Server MyPartyInfo serializer emits `0x00000001_GuildMatchRoomID` at that qword position.

### Not yet proven

- Whether the two packet responses are numerically identical in every state transition.
- Which GuildMatch-specific Client sender issues Raw 80, and whether its body is empty.
- Whether the existing room-ID composition is globally unique across multiple RoomServer processes.
- Full server-side create/join/leave/cancel/expiry lifecycle for the Client PartyID.

## 8. Implementation decision

The shared-field proof materially narrows the design:

- Treat the MyPartyInfo qword and ACK 1991 qword as the same Client PartyID state slot.
- Use the existing MyPartyInfo qword composition as the leading candidate for ACK 1991's value.
- Do not yet enable ACK 1991 because the inbound Raw 80 GuildMatch request contract is not identified; Raw 80 has multiple unrelated Farm Point, Myroom, and Guild Farm constructions.
- Keep Raw 1469 fail-closed until server-side PartyID ownership and status transitions are implemented.
- Do not repurpose the legacy Int32 `CurrentPartyID` Account property without proving its existing lifecycle and semantics.

## 9. Next work

1. Find the GuildMatch-specific Raw 80 request sender, distinguishing it from the already classified Farm Point, Myroom, and Guild Farm callers.
2. Determine whether Raw 80 is an empty request or carries an additional context/body in that sender.
3. Check whether the current composite qword's uniqueness scope is adequate for the deployed RoomServer topology.
4. Implement ACK 1991 using the canonical current PartyID value only after the request boundary is proven.
5. Then implement Raw 1469 lookup and status transitions against the same PartyID owner.

## Validation

Static disassembly of the uploaded binary and read-only Server source inspection. No C# build, Node tests, live Client test, or successful GitHub Actions run is claimed.
