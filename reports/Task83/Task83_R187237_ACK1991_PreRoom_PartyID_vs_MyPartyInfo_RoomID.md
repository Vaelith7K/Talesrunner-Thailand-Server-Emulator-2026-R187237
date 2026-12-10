# Task83 — ACK1991 pre-room PartyID boundary vs later MyPartyInfo room identity

## Scope

Reconcile the newly proven ACK1991 → MAKE_ROOM_REQ sequence with the Client's shared Network Manager +0x9450 qword and the later MyPartyInfo serializer. Determine whether the room-derived qword can be used as the ACK1991 response.

## Executive findings

1. ACK1991 success callback 0x141523A70 reads the 64-bit value written by the ACK parser into Network Manager +0x9450 and requires it to be positive and not equal to the global -1 sentinel.
2. On success, the callback calls 0x140697620, which builds and sends raw448 MAKE_ROOM_REQ.
3. The MakeRoom helper serializes a separate room-settings descriptor from manager subobject +0x5608. The qword at +0x9450 is not passed as a direct argument to the MakeRoom serializer and is not directly copied by the observed helper path.
4. The RoomServer allocates GuildMatchRoomID inside NormalRoom construction only after it receives MAKE_ROOM_REQ. The later MyPartyInfo response then writes a qword derived from that newly allocated room ID into the same Network Manager +0x9450 slot.
5. Therefore the MyPartyInfo room-derived qword is a later phase value. It cannot be assumed to be the ACK1991 response for the new room unless the server preallocates/reserves that room ID before ACK1991. No such preallocation path exists in the current Server code or was identified in the Client sequence.
6. The qword slot is shared across the ACK1991 and MyPartyInfo phases, but shared storage does not prove value equality. The two values may represent a pre-room GuildMatch PartyID followed by a room-associated identity, or a reserved ID later materialized as a room ID. That distinction remains unresolved.
7. The legacy Account.CurrentPartyID is the ordinary Party subsystem's Int32 field and must not be widened or repurposed as this GuildMatch PartyID.
8. No code change is made. ACK1991 remains withheld until the independent pre-room PartyID source is identified.

## 1. ACK1991 requires a valid pre-room qword

The Client parser at 0x1407240B0 reads exactly 8 bytes from ACK1991 into Network Manager +0x9450.

Success callback 0x141523A70:

- reads the qword from +0x9450;
- rejects the global sentinel at 0x14274B328;
- rejects values <= 0;
- checks the pending Raw80 GuildMatch subobject state;
- then continues to the Client MakeRoom helper.

This value must exist before the MakeRoom request is sent. It is not a response that can be postponed until after the new room's MyPartyInfo packet without changing the Client's success sequence.

## 2. The next Client request is MakeRoom, not MyPartyInfo

The callback calls 0x140697620. That helper calls 0x141866F10, which writes raw opcode 448 (eServer_MAKE_ROOM_REQ) and serializes a separate room-settings descriptor through 0x141867AD0.

The MakeRoom helper receives the descriptor at manager subobject +0x5608 and uses its room-setting fields and strings. In the observed callback path, the +0x9450 qword is checked as a success precondition but is not passed directly into the MakeRoom serializer. The saved Raw80 value 79 is separately passed to a configuration lookup before this call; it is not passed directly as the serialized RoomKindID argument.

This is consistent with a two-phase sequence:

1. ACK1991 supplies a usable pre-room GuildMatch identity.
2. The Client sends MAKE_ROOM_REQ to create the actual room.

The precise semantic use of the pre-room identity after this callback remains to be traced.

## 3. The room-derived MyPartyInfo qword is created later

The Server's RoomServer NormalRoom constructor:

- receives MAKE_ROOM_REQ through RM_CreateRoom_REQ;
- creates the RoomKind79 NormalRoom;
- allocates GuildMatchRoomID using the RoomServer-local atomic counter;
- assigns that ID to RoomServer-side User.CurrentGuildMatchRoomId.

The RoomServer then sends UserEnterRoomOK and the room-list ACK. The room-entry packet chain later sends MyPartyInfo.

The MyPartyInfo body serializer writes the room GuildMatchRoomID and high DWORD 1. The Client parser reads the resulting 64-bit qword and stores it in the same Network Manager +0x9450 slot.

Thus the qword in +0x9450 has two proven writers at different stages:

- ACK1991 parser, before MAKE_ROOM_REQ;
- MyPartyInfo parser, after the RoomKind79 room exists.

The second writer's value is derived from a room ID that is allocated after the first writer's ACK success continuation.

## 4. Why the values cannot be equated yet

The fact that both parsers write the same memory location proves shared current-identity storage, not identical identity values.

For the new RoomKind79 flow:

- the ACK1991 value is required before the Client sends MAKE_ROOM_REQ;
- the RoomServer GuildMatchRoomID is allocated during handling of MAKE_ROOM_REQ;
- the MyPartyInfo-derived qword arrives after room creation.

Equality is possible only if the server reserves the eventual room ID before ACK1991 and carries that reservation through MAKE_ROOM_REQ into RoomServer. The current Server allocates GuildMatchRoomID inside NormalRoom construction and does not reserve it during GET_GUILD_INFO or Raw80 handling.

No Client evidence found so far proves that the MakeRoom request body contains the ACK1991 qword or that the RoomServer consumes a reserved PartyID from that body. The observed MakeRoom helper is driven by a separate room-settings descriptor.

## 5. Server identity boundaries

The Server currently has three distinct concepts:

- AgentServer Account.CurrentPartyID: Int32 ordinary Party subsystem state.
- AgentServer Account.CurrentGuildMatchRoomId: Int32 mirror of a RoomKind79 room's GuildMatchRoomID.
- Client ACK1991 +0x9450 qword: a pre-room GuildMatch identity required by the Client success callback, with no approved Server source yet.

Do not widen CurrentPartyID, copy CurrentGuildMatchRoomId into it, or return the later room-derived composite as ACK1991 without proof.

## 6. Next evidence needed

1. Trace every pre-room Client read/write of Network Manager +0x9450 and identify which later GuildMatch actions consume the ACK1991 value before MyPartyInfo overwrites it.
2. Trace the Client's MakeRoom descriptor at manager +0x5608 back to its initialization and determine whether any of its fields encode or reference the pre-room PartyID.
3. Identify the intended Server-side PartyID owner: per-account, per-guild, or per-GuildMatch session. Do not infer this from ordinary Party.CurrentPartyID.
4. Determine whether the ACK1991 value is newly allocated, retrieved from an existing GuildMatch party, or reserved as the eventual GuildMatchRoomID.
5. Only then add a dedicated Server model/allocator and implement the ACK1991 serializer.

## Verification and limits

- Re-disassembled ACK1991 success callback 0x141523A70.
- Re-disassembled MakeRoom helper 0x140697620 / 0x1406976C0 and serializer 0x141866F10 / 0x141867AD0.
- Reconciled Client packet order with RoomServer NormalRoom allocation and the later MyPartyInfo send.
- Cross-checked ACK1991 parser, MyPartyInfo parser, and current Server serializers.
- No ACK1991 serializer was added; no speculative response was emitted.
- No C# build, full Node acceptance suite, live Client test, or successful GitHub Actions run is claimed.
