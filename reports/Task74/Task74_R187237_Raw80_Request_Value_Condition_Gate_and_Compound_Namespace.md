# Task74 — Raw80 request value, condition gate, and compound packet namespace

## Scope

Continue Task73 by tracing the Raw80 helper's second integer argument, its condition lookup, the ACK1991 success callback's use of the two stored values, and the other immediate Raw80 construction sites. This report is based on the uploaded executable:

- File: `trgame_unpacked.exe`
- SHA-256: `caa4328d361ede1756525f198a17c5834a78d0f9ae6354213b96580fc1f95922`
- Image base: `0x140000000`

The source-side work is limited to a conservative Raw80 body parser and diagnostics. No ACK1991 response is enabled.

## Executive findings

1. The standalone GuildMatch Raw80 helper writes exactly one LE Int32: the incoming `EDX` value. In the observed GuildJoinGuide caller this is decimal 79.
2. The second integer argument (decimal 81 in that caller) is **not written into the Raw80 body**. Before sending, the helper passes it to a condition lookup routine. That routine searches a condition table keyed by the second integer and checks the current client-side mode/state against the returned entry.
3. The same two integers are retained separately in the GuildMatch subobject. After ACK1991, the success callback uses the first value (79) to query another client configuration table and forwards the second value (81) as a separate argument to the next packed operation.
4. The evidence does **not** establish that either 79 or 81 is the current room's `RoomKindID`. Treating 79 as a RoomKind precondition was an unsupported assumption in the previous Server handler and has been removed from the diagnostic gate.
5. The other two direct immediate Raw80 constructions are nested in compound packet buffers whose leading opcodes are 1192 (Farm Point) and 1299 (MyRoom close). They are not evidence of standalone top-level Raw80 requests.
6. The AgentServer handler now requires exactly four body bytes and parses the LE Int32 for diagnostics. It still withholds ACK1991 because the exact server-side identity/lifecycle binding is not yet proven.

## 1. The two arguments are separate

The common helper is `0x14141B4D0`. At entry:

- `r15d = edx` — first integer argument.
- `r14d = r8d` — second integer argument.
- `r12d = r9b` — one-byte flag.

The helper invokes `0x14050D2B0` with `EDX = r14d` before building the request. It does not pass `r15d` to this condition routine.

### 1.1 Second argument: condition-table lookup

At `0x14050D2B0`:

- Saves incoming `EDX` as the lookup key.
- Reads current client state from the global object returned by `0x1400E8870`, including a 16-bit value at offset `+0x44C8`.
- Calls `0x14050D110` with the saved incoming integer as the key.
- `0x14050D110` searches a tree rooted at `[object+0x58]` using that key and returns the matching entry/collection.
- The caller then checks the current state value against the returned collection entries.

Therefore the second argument is a key into a client-side condition table. Its exact product-level meaning is not recovered, but it is not part of the Raw80 packet body.

The GuildJoinGuide caller at `0x14102BD4E` supplies:

- `EDX = 79`
- `R8D = 81`
- `R9B = 1`

This proves only that 79 is the request value and 81 is the condition key in this call path. In other words, **79 is the four-byte Raw80 body value; 81 is a condition-table lookup key**. It does not prove that 79 or 81 is a RoomKind ID.

## 2. Exact standalone Raw80 body

At `0x14141B8CD`, the helper writes UInt16 `0x0050` (Raw80). At `0x14141B8F8`, it writes `r15d` as a four-byte DWORD. It then submits the complete buffer through `0x1406705A0`.

Observed wire body:

```text
UInt16 opcode = 0x0050
Int32  request_value = incoming EDX
```

For the hardcoded GuildJoinGuide caller, `request_value = 79`.

The four known direct callers all obtain the same GuildMatch subobject through `0x141562010` before invoking the helper:

| Caller | First argument (request value) | Second argument (condition key) |
|---|---|---|
| `0x140164287` | `[rbx+0x08]` | `[rbx+0x04]` |
| `0x1401672F4` | `[rbx+0x08]` | `[rbx+0x04]` |
| `0x141028FF9` | `[r14+0x58]` | `[r14+0x5C]` |
| `0x14102BD4E` | literal 79 | literal 81 |

The first three callers use runtime values; the fourth is the only one of these four where both values are statically visible at the callsite.

## 3. ACK1991 success callback uses both values independently

The success callback is `0x141523A70`. It obtains the same GuildMatch subobject through `0x141562010`, requires its pending flag at `+0xA8`, and validates the Network Manager qword at `+0x9450` as non-sentinel and positive.

After that validation:

- It loads the first stored integer from subobject `+0x24` (the Raw80 body value) and passes it as `R8D` to `0x140CA8300`.
- `0x140CA8300` uses that value as a key in a client configuration tree and, when present, copies a 12-byte configuration record into the output structure.
- It loads the second stored integer from subobject `+0x28` and retains it as a separate argument.
- It then calls `0x140697620`, forwarding the output structure, both stored values, and additional state into the next packed operation.

This proves that the two integers are distinct inputs to the GuildMatch continuation. It does not identify the server-side object ID or establish that either integer is a room kind.

The Network Manager qword remains a separate identity source. Task70 established that MyPartyInfo and ACK1991 both write/read the same qword slot at `+0x9450`. The existing MyPartyInfo serializer candidate remains:

`(1UL << 32) | (uint)room.GuildMatchRoomID`

The equality of that candidate to the value required by every Raw80 request lifecycle is still not proven.

## 4. Other Raw80 byte sequences are nested compound operations

### 4.1 Farm Point

Function `0x1406B4890` builds a buffer beginning with UInt16 `0x04A8` (decimal 1192). Later it appends UInt16 `0x0050` (Raw80) and immediately submits the same buffer through `0x1406705A0`.

The Raw80 construction is therefore after the leading Farm Point opcode in one compound buffer. It is not a standalone top-level Raw80 frame in this construction.

### 4.2 MyRoom close

Function `0x1406C1600`, called from the `CTRMyroomDlg::close` context, builds a buffer beginning with UInt16 `0x0513` (decimal 1299). It appends UInt16 `0x0050`, then a UInt16 string length and the string bytes, and submits the complete buffer once.

Again, Raw80 is an inner element following the parent opcode, not the leading opcode of the transmitted buffer.

### 4.3 Dispatch implication

These two constructions do not justify routing all occurrences of the byte value 80 through the top-level AgentServer Raw80 handler. The standalone Raw80 helper is a separate construction with the exact four-byte Int32 body and the GuildMatch subobject caller chain.

The existing top-level interception remains appropriate for the standalone helper, subject to continued verification of the raw frame parser and connection boundary. The nested Raw80 values should be handled by their parent packet parsers if those compound paths are implemented.

## 5. Server implementation performed

Updated `AgentServer/AgentServer.Packet/GuildMatchR187237Handle.cs`:

- Rejects invalid outer frames.
- Requires exactly four request body bytes.
- Reads the request value as explicit little-endian Int32 from packet offset 2.
- Logs the parsed request value, current room ID, actual RoomKindID, and GuildMatchRoomID.
- Does not treat request value 79 as a RoomKindID.
- Does not send ACK1991.

The current diagnostic still records the MyPartyInfo Int64 candidate but marks `request_binding=unverified`. Legacy `Account.CurrentPartyID` remains untouched.

Updated `tools/tests/guildmatch_party_id_raw_dispatch_acceptance.js` to require the exact four-byte parser, the LE Int32 decode, and the absence of a hard-coded `RoomKindID == 79` gate. The test continues to assert that no speculative ACK1991 serializer/send call exists.

## 6. Remaining gate before ACK1991

1. Recover the semantics of the condition-table key 81 and request/config key 79 from the relevant data tables or runtime records.
2. Confirm the exact AgentServer account/room lifecycle when each of the four direct callers fires.
3. Establish which room/session object owns the client PartyID qword and whether the MyPartyInfo serializer candidate is returned for this exact request.
4. Verify uniqueness/scope of `GuildMatchRoomID` across RoomServer processes and restarts before using it as the low DWORD of a client-visible identity.
5. Implement ACK1991 only after the response value and preconditions are proven, then run the focused acceptance suite and both C# builds.

## Verification and limitations

- Re-disassembled `0x14141B4D0`, `0x14050D2B0`, `0x14050D110`, all four direct callers, `0x141523A70`, `0x140CA8300`, `0x140697620`, `0x1406B4890`, and `0x1406C1600`.
- Verified the exact immediate body write and compound packet leading opcodes.
- Updated the AgentServer Raw80 parser and acceptance assertions in the work branch.
- No ACK1991 response behavior was added.
- No C# build or live Client test is claimed. The latest GitHub Actions runs completed with failure but exposed no job steps or retrievable logs; the failure cause remains unavailable.
