# Task 40 — R187237 GuildMatch Signed Room-ID End-to-End Audit

**Repository:** `Vaelith7K/Talesrunner-Thailand-Server-Emulator-2026-R187237`  
**Branch:** `work/r187237-room-inner-opcode-compat`  
**Parent correction:** Task39  
**Scope:** Verify the room-session ID representation from RoomServer creation through AgentServer storage and lookup.

## Findings

The negative RoomKind 79 room ID observed in the supplied trace (`-931162258`) is valid under the current implementation:

1. RoomServer declares `NormalRoom.ID` as `int`, generates a 32-bit room ID, assigns it directly to `User.CurrentRoomId`, and indexes the room with `Rooms.AddRoom(ID, this)`.
2. RoomServer returns `UserEnterRoomOK.RoomID = User.CurrentRoomId` to the AgentServer actor.
3. AgentServer's `ClientConnection` stores `rsp.RoomID` directly in `Account.CurrentRoomId`.
4. The RoomServer room-list notification is parsed by AgentServer as `int iD = reader.ReadLEInt32()` and indexed with `Rooms.AddOrUpdateRoom(normalRoom.ID, normalRoom)`.
5. AgentServer's `Rooms.GetRoom(int)` uses `ConcurrentDictionary<int, NormalRoom>.TryGetValue` with the exact key.

No positive-only validation is present in these ID transfer/storage steps. Task39 fixed the only positive-only guard found in the raw-80 diagnostic lookup.

## GuildMatch room-list metadata alignment

The audit also checked the room-list notification that supplies AgentServer with the GuildMatch room ID:

- `WriteAnsiFixed_intSize` writes a 2-byte `short` byte-length prefix (confirmed in `PacketWriter.cs`), so the AgentServer parser's `ReadLEInt16` is correct.
- RoomServer emits: guild-name length + guild-name bytes, reserved Int32, GuildMatchRoomID Int32, trailing reserved Int32.
- AgentServer consumes: 2-byte length + name bytes, skips the reserved Int32, reads GuildMatchRoomID as Int32, then skips the trailing reserved Int32.

The sender and receiver layouts therefore align. This does **not** identify a room-list metadata parsing defect in the inspected GuildMatch fields.

## Room-entry inner-response mapping cross-check

The RoomKind 79 entry sequence's inner packets were also reconciled against the R187237 translator:

| Existing serializer | Legacy room opcode | R187237 wire opcode | Observed in supplied trace |
|---|---:|---:|---|
| `GameRoom_GoodsInfo` | 66 | 785 | Yes |
| `GameRoom_GetRoomMaster` | 277 | 823 | Yes |
| `GameRoom_ChangeMap_FF0906` | 104 | 395 | Yes |
| `GameRoom_GuildMatchRoomInfo` | 323 | 669 | Yes |

The source translator contains these exact pairs, and the supplied RoomServer-forward trace contains each corresponding raw inner opcode. The GuildMatch party-info serializer writes the one-byte value required by the R187237 CSV descriptor `b1`. This confirms the identified inner-opcode translation path and body width; it does not prove that the Client accepts the semantic value `1` or that the callback completes the UI transition.

## Change

Extended `tools/tests/guildmatch_party_id_raw_dispatch_acceptance.js` with source-contract assertions covering:
- RoomServer signed Int32 room creation and indexing;
- AgentServer Int32 room-list parsing and indexing;
- exact-key dictionary lookup;
- direct propagation of `UserEnterRoomOK.RoomID` into the AgentServer account;
- matching 2-byte guild-name length prefix and the GuildMatch room-list metadata field order;
- the four R187237 inner-wire mappings observed during room entry: 785, 823, 395, and 669, including the one-byte GuildMatch party-info body.

These assertions complement Task39's test that raw-80 lookup treats only room ID zero as “not in a room”.

## Protocol safety

No wire opcode, packet body, ACK 1991 serializer, GuildMatch state transition, or room creation behavior was changed. Raw 80 remains fail-closed until the R187237 client parser for ACK 1991 is recovered.

## Validation boundary

A separate source-contract review checked the same 17 conditions represented by the updated acceptance test against the current branch; all 17 passed. This is not a claim that Node executed the test file or that the C# projects compile. GitHub Actions still exits before runner steps start (`runner_id=0`, `steps=[]`), so build validation remains unavailable.


## Superseding correction — Task55

The earlier statement above that raw inner opcode 669 has an exactly one-byte complete body was based on the CSV descriptor b1 alone. That conclusion is superseded by the R187237 client disassembly in Task55 (reports/Task55/Task55_R187237_GuildMatch_MyPartyInfo_Conditional_Body_Reverse_Engineering.md).

The client opcode dispatcher routes both raw 669 (eRoom_GUILDMATCH_MY_PARTYINFO_ACK) and raw 1233 (eServer_GUILDMATCH_MY_PARTYINFO_ACK) to the same parser. That parser reads a one-byte success flag and, when it equals 1, reads the complete party-info structure. The CSV b1 descriptor therefore under-describes this conditional response and must not be treated as the complete success-body contract.

Task55 records the disassembly evidence and the corresponding server correction. The room-inner opcode mapping 669 -> 323 remains unchanged.
