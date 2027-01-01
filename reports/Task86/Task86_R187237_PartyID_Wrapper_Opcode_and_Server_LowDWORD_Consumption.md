# Task86 — PartyID consumers map to GuildMatch Room operations and consume the low DWORD

## Scope

Cross-check the three Client +0x9450 packet-builder consumers against the R187237 inner opcode translator, legacy RoomOpcodes, and the existing RoomServer handlers. Determine how the qword PartyID is consumed by the Server after the GuildMatch room exists.

## Executive findings

1. Client packed wrapper 1348 translates to legacy `eRoom_GUILDMATCH_REGIST_MATCH_REQ = 996`.
2. Client packed wrapper 1703 translates to legacy `eRoom_GUILDMATCH_UNREGIST_MATCH_REQ = 1673`.
3. Client packed wrapper 1266 translates to legacy `eRoom_GUILDMATCH_MATCH_ACTION_REQ = 109`.
4. All three Client wrappers serialize status Int16 followed by the manager's qword at +0x9450.
5. Existing RoomServer handlers for these operations read status Int16 and then only a 4-byte Int32 from the qword's low half:
   - Register: reads low Int32 and currently discards it.
   - Unregister: reads low Int32 and currently discards it.
   - Match action: reads low Int32 and passes it to `Rooms.GetRoomForGuild`.
6. The Match action handler's low-half lookup is strong evidence that the post-room GuildMatch PartyID low DWORD is the `GuildMatchRoomID` used by RoomServer. This agrees with the MyPartyInfo candidate `(1UL << 32) | GuildMatchRoomID`.
7. This does not prove the ACK1991 pre-room value is the same identity. The ACK1991 value is needed before MAKE_ROOM_REQ, while the MyPartyInfo value is generated after RoomKind79 room creation. Keep these lifecycle phases separate.

## 1. Client opcode-to-logical mapping

From `RoomServer/RoomServer.Structuring.Opcode/R187237RoomOpcodeTranslator.cs`:

| Client inner wire | Legacy logical opcode | Name |
|---:|---:|---|
| 1348 | 996 | `eRoom_GUILDMATCH_REGIST_MATCH_REQ` |
| 1703 | 1673 | `eRoom_GUILDMATCH_UNREGIST_MATCH_REQ` |
| 1266 | 109 | `eRoom_GUILDMATCH_MATCH_ACTION_REQ` |

The reverse mappings are also present in the same translator.

From `RoomServer/RoomServer.Structuring.Opcode/RoomOpcodes.cs`, the logical enum names and values match the translator comments.

## 2. Client request body layouts

From Task78's full +0x9450 audit and the Client builder disassembly:

- Builder `0x14068E910`: outer 1885, inner 1348, status Int16, PartyID Int64; status 3 adds an Int32 zero tail.
- Builder `0x14068EBD0`: outer 1885, inner 1703, status Int16, PartyID Int64; status 3 adds an Int32 zero tail.
- Builder `0x14068F2D0`: outer 1885, inner 1266, status Int16, PartyID Int64; skipped when status is zero.

In all three builders the qword is read from manager +0x9450.

## 3. Server handler consumption

### Register match — RoomServerHandle.Handle_StartGuildMatching

The handler performs:
- `short num = reader.ReadLEInt16();`
- `reader.ReadLEInt32();`

The second read consumes only four bytes of the Client's eight-byte PartyID field. The low DWORD is currently ignored by this handler; it does not validate or resolve a PartyID object.

The handler then computes ready non-master member count, compares it with `GuildMatchPartyMemberCount`, broadcasts start state, and updates room search state if the threshold is met.

### Unregister match — RoomServerHandle.Handle_CancelGuildMatching

The handler performs:
- `reader.ReadLEInt16();`
- `reader.ReadLEInt32();`

Again, only the low DWORD of the qword is consumed. It is currently ignored before the room's matching state is cleared and cancellation is broadcast.

### Match action — RoomServerHandle.Handle_ProcessInviteForGuildMatch

The handler performs:
- `short status = reader.ReadLEInt16();`
- `Rooms.GetRoomForGuild(reader.ReadLEInt32());`

The second read consumes the low DWORD of the Client's qword PartyID and uses it as the key for the GuildMatch room lookup. The returned room is currently not retained by this handler; the handler then sends the status response to the requesting User.

This is the clearest Server-side semantic use of the low half: the Client's qword low DWORD is treated as a GuildMatchRoomID lookup key.

## 4. Relationship to MyPartyInfo

Task70/Task63 established:
- MyPartyInfo supplies a qword whose high DWORD is 1 and low DWORD is the room's GuildMatchRoomID candidate.
- The Client stores that qword in manager +0x9450.
- The three outgoing builders reuse that same manager qword.

Task86 now establishes that RoomServer's Match action handler reads the low DWORD and uses it with `Rooms.GetRoomForGuild(int guildmatchroomid)`.

This supports the post-room identity shape:

`PartyID = (1UL << 32) | (uint)GuildMatchRoomID`

It remains a post-room candidate/format confirmed by the Client parser and Server consumer. It is not automatically the correct ACK1991 response before a room exists.

## 5. Why this does not solve ACK1991

Task85 established that after ACK1991 succeeds, the Client uses the saved Raw80 request value to build MAKE_ROOM_REQ, with the JoinBtn1 value 79 becoming RoomKindID 79.

Task82/Task83 established that RoomKind79 room creation occurs after MAKE_ROOM_REQ, and only then does RoomServer allocate GuildMatchRoomID and send MyPartyInfo.

Therefore:
- The post-room PartyID qword is derived from a GuildMatchRoomID that does not yet exist at ACK1991 time.
- The ACK1991 response must be a pre-room identity accepted by the Client's positive/non-sentinel callback gate.
- The Client later replaces the same storage slot with the MyPartyInfo room identity.
- The Server should not answer ACK1991 with a guessed future Room ID or the post-room MyPartyInfo candidate.

The exact owner and lifetime of the pre-room identity remain unresolved.

## 6. Server changes

No source change is made in this task. The existing handler consumption matches the legacy low-DWORD pattern; do not widen RoomServer lookups or alter the old handlers based only on the Client's qword width.

## 7. Next investigation

1. Trace whether the ACK1991 pre-room PartyID is used in any packet before the post-room MyPartyInfo overwrite.
2. Identify whether its low DWORD is already a GuildMatchRoomID for a pre-existing room, a temporary lobby/session key, or a separate allocation.
3. Trace the Server-side business lifecycle represented by Client callback success and RoomKind79 MAKE_ROOM_REQ.
4. Only implement ACK1991 once its pre-room identity scope and collision/lifetime rules are known.

## Verification and limits

- Read the exact Client translator and legacy RoomOpcodes enum.
- Read the three RoomServer handler bodies.
- Matched each handler's Int16 + Int32 reads against the Client's Int16 + Int64 packet builder layout.
- No C# build, full acceptance suite, or live Client test is claimed.
