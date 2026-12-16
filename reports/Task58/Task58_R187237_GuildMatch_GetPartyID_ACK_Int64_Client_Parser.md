# Task58 — R187237 GuildMatch GET_PARTY_ID ACK 1991 Client Parser

**Repository:** Vaelith7K/Talesrunner-Thailand-Server-Emulator-2026-R187237  
**Branch:** work/r187237-room-inner-opcode-compat  
**Client input:** `/mnt/data/trgame_unpacked.exe`  
**SHA-256:** `caa4328d361ede1756525f198a17c5834a78d0f9ae6354213b96580fc1f95922`  
**ImageBase:** `0x140000000`

## Executive finding

The R187237 outer dispatcher routes server wire opcode **1991** (`eServer_GUILDMATCH_GET_PARTY_ID_ACK`) to a client parser that consumes **exactly one 8-byte value** and passes it to the GuildMatch callback.

The parser:

1. Copies 8 bytes from the packet reader into the network manager field at offset `+0x9450`.
2. Reloads that qword.
3. Invokes the manager callback through vtable slot `+0x1CB8`, passing the qword.

Together with the opcode name `GET_PARTY_ID_ACK`, this establishes the client ACK contract as one **Int64 PartyID** value. It does not establish how the server should create or resolve that PartyID.

This supersedes the earlier conclusion in Task35/Task37 that the CSV `b8` descriptor alone left ACK 1991's field semantics unknown. The CSV did not prove the semantics; the client parser now does.

## 1. Dispatcher calculation

The outer dispatcher at VA `0x14064D2D0` computes:

- index = raw opcode - 2
- table base RVA = `0x66D164`
- target VA = ImageBase + signed 32-bit table entry

For raw 1991:

- table raw file offset: `0x66E478`
- signed relative entry: `0x0066798A`
- case VA: `0x14066798A`

The case at `0x14066798A` calls parser VA **`0x1407240B0`**.

## 2. Parser VA 0x1407240B0

The relevant instructions are:

| VA | Instruction behavior |
|---|---|
| `0x1407240C0` | Set destination to manager + `0x9450` |
| `0x1407240C7` | Set read length to 8 |
| `0x1407240D0` | Call packet-reader copy helper `0x140272F50` |
| `0x1407240DC` | Reload manager callback owner |
| `0x1407240E3` | Load the qword at manager + `0x9450` |
| `0x1407240F0` | Tail-call vtable slot `+0x1CB8` |

The packet reader is explicitly asked to copy **8 bytes**, not two separately read Int32 fields. The callback receives the complete qword in the second argument register.

The callback implementation behind vtable slot `+0x1CB8` has not yet been identified by concrete implementation address. No callback behavior beyond the passed qword is inferred here.

## 3. Cross-reference to inner request 1266

The same manager field is read by the shared sender helper `0x14068F2D0` when it constructs the distinct packed-room request:

- outer opcode 1885
- inner opcode 1266
- Int16 status
- Int64 value loaded from manager + `0x9450`

Therefore the 8-byte value received from ACK 1991 is retained in client state and later reused as the 64-bit field of inner request 1266.

This is a direct data-flow connection between ACK 1991's 8-byte field and the inner request 1266's 8-byte field. It does not prove that the separate outer request 1469's PartyID argument is always identical to this manager field.

## 4. Cross-reference to outer request 1469

Task57 independently established that outer request 1469 writes:

- Int16 status
- Int64 value passed by its caller

The identified RoomKind 79 caller loads that qword from `[rbx+0x30]` and logs it using the client string `CANCEL : PartyID[%ld]`.

Thus both the ACK1991 path and outer1469 path carry 64-bit PartyID-shaped values. The binary evidence does not yet prove their storage alias or equality at every callsite.

## 5. Server implementation boundary

Current AgentServer behavior remains fail-closed:

- Raw 80 is intercepted and validated as an empty request.
- ACK 1991 is withheld.
- The server does not fabricate an Int64 PartyID from the existing Int32 `GuildMatchRoomID`.
- The legacy ACK serializer that wrote two Int32 values was removed by the Task37 correction and must not be restored.
- The RoomServer and AgentServer room models still identify GuildMatch rooms with Int32 `GuildMatchRoomID` and signed Int32 room-session IDs.

The client parser now gives us the required ACK field width and meaning, but the server still needs an authoritative PartyID lifecycle: allocation, uniqueness scope, storage, propagation between AgentServer and RoomServer, lookup, invalidation, and the mapping from PartyID to the two GuildMatch waiting-room entities.

## 6. Safe next implementation gate

1. Identify the callback implementation behind vtable slot `+0x1CB8` and confirm its validation/state behavior.
2. Trace the PartyID object's creation and invalidation on the client side.
3. Inspect the client raw-80 request sender and confirm which UI state asks for the ID.
4. Define a server-side 64-bit PartyID lifecycle rather than aliasing an Int32 room ID.
5. Update inner 1266 and outer 1469 handling to resolve PartyID through that lifecycle only after status semantics are proven.
6. Add tests for cross-room isolation, stale IDs, duplicate IDs, and both GuildMatch parties.

## Validation boundary

This report is based on the outer dispatcher entry and the direct parser disassembly. It is not a live Client test.

No ACK 1991 was enabled, no PartyID was fabricated, and no C# build or runtime acceptance is claimed.
