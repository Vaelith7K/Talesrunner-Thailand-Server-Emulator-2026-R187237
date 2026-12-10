# Task81 — AgentServer CurrentGuildMatchRoomId mirror synchronization

## Scope

The RoomServer-side RoomKind79 NormalRoom already owns and assigns GuildMatchRoomID, while AgentServer Account has a CurrentGuildMatchRoomId field that was not being populated. Trace the two independent actor notifications and mirror this value safely without changing Client packet behavior.

## Executive findings

1. RoomServer NormalRoom allocates GuildMatchRoomID for RoomKind79 and assigns it to the RoomServer-side User.CurrentGuildMatchRoomId.
2. The same constructor sends UserEnterRoomOK to the AgentServer ClientConnection actor, then sends RM_To_AG_CreateRoom_AddList_ACK to the AgentServer RoomServer actor. These are separate actor destinations; their processing order is not guaranteed.
3. AgentServer Account already has CurrentGuildMatchRoomId, but its UserEnterRoomOK handler previously copied only CurrentRoomId, InGame, RoomPos, and RoomServerID. The room-list parser separately stored GuildMatchRoomID on the NormalRoom mirror but did not copy it to online Account objects.
4. The AgentServer account field could therefore remain zero even when the RoomServer room had a valid GuildMatchRoomID. This prevented a reliable account-level source for the MyPartyInfo candidate.
5. The field is now synchronized from either arrival order:
   - UserEnterRoomOK checks whether the room mirror already exists and copies its GuildMatchRoomID when RoomServerID matches and RoomKindID is 79.
   - RoomServerHandle.CreateRoom_AddList updates matching online accounts after adding the room mirror, using exact room session ID and RoomServerID.
   - UserLeaveRoomOK clears CurrentGuildMatchRoomId.
6. This is internal Server state synchronization only. It does not change the Client wire protocol, send ACK1991, widen ordinary CurrentPartyID, or approve the candidate PartyID response.

## 1. RoomServer source of truth

In RoomServer/RoomServer.Structuring/NormalRoom.cs, the RoomKind79 constructor branch:

- copies User.GuildInfo into the room;
- allocates GuildMatchRoomID using the RoomServer-local atomic counter;
- assigns User.CurrentGuildMatchRoomId = GuildMatchRoomID.

The room therefore has the authoritative GuildMatchRoomID before it sends the AgentServer entry/mirror notifications.

## 2. Two separate notifications

The NormalRoom constructor sends:

1. UserEnterRoomOK to User.AgentConnect, which is the AgentServer ClientConnection actor. This carries RoomID, Pos, and RoomServerID.
2. RM_To_AG_CreateRoom_AddList_ACK to the AgentServer RoomServer actor, which carries the room summary including RoomServerID, room session ID, RoomKindID, guild name, and GuildMatchRoomID.

These messages target different actors. Their order in the constructor is known, but their processing order across the two actor mailboxes is not guaranteed.

## 3. Previous AgentServer gap

AgentServer Account already declared:

- CurrentRoomId
- CurrentGuildMatchRoomId
- RoomServerID

Before this task:

- ClientConnection's UserEnterRoomOK handler assigned CurrentRoomId, InGame, RoomPos, and RoomServerID, but not CurrentGuildMatchRoomId.
- RoomServerHandle.CreateRoom_AddList parsed GuildMatchRoomID and stored it on the NormalRoom mirror, but did not update Account.
- UserLeaveRoomOK cleared CurrentRoomId/InGame/RoomPos/RoomServerID, but not CurrentGuildMatchRoomId.

Thus the AgentServer account could retain zero or a stale GuildMatch room ID even when its room mirror had the correct value.

## 4. Source changes

### ClientConnection.cs

On UserEnterRoomOK:

- applies CurrentRoomId, InGame, RoomPos, and RoomServerID;
- calls Rooms.GetRoom(rsp.RoomID);
- copies GuildMatchRoomID only if the mirror's RoomServerID matches rsp.RoomServerID and RoomKindID is 79; otherwise sets zero;
- clears GuildMatchWaitingRoomCreatePending under its lock.

On UserLeaveRoomOK:

- clears CurrentRoomId, InGame, RoomPos, RoomServerID;
- clears CurrentGuildMatchRoomId;
- clears GuildMatchWaitingRoomCreatePending under its lock.

### RoomServerHandle.cs

After parsing and adding the room mirror:

- iterates ClientConnection.CurrentAccounts.Values;
- matches accounts whose CurrentRoomId equals the room session ID and whose RoomServerID equals the room's RoomServerID;
- copies GuildMatchRoomID for RoomKind79, or zero for other room kinds.

### Why both paths are needed

- If the room-list ACK arrives first, UserEnterRoomOK later queries the already-created mirror.
- If UserEnterRoomOK arrives first, the room-list handler later finds the online account by its exact room session and RoomServerID.
- If the two messages interleave while the ClientConnection actor is updating state, the subsequent lookup/update path still covers the normal actor ordering.

This avoids requiring either actor to synchronously wait for the other.

## 5. Raw80 diagnostic comparison

The Raw80 observation now records both:

- GuildMatchRoomID from the current AgentServer room mirror;
- Account.CurrentGuildMatchRoomId from the account-level mirror added in this task.

This lets the next trace distinguish an absent room mirror, an account field that has not yet synchronized, and a stable matching value. The handler also logs the unapproved candidate qword `(1UL << 32) | (uint)account.CurrentGuildMatchRoomId` when the account field is positive. This is diagnostic only; Task82 shows the new room's GuildMatchRoomID is allocated after the ACK1991 success continuation sends MAKE_ROOM_REQ, so this room-derived candidate must not be assumed as the ACK1991 value.

## 6. PartyID candidate boundary

The account now has a populated GuildMatchRoomID source after the two notifications converge. The existing MyPartyInfo serializer writes the room GuildMatchRoomID and high DWORD 1, yielding the candidate:

(1UL << 32) | (uint)account.CurrentGuildMatchRoomId

However, this task does not approve this value as the ACK1991 response. Task70/73 prove the Client uses the same manager qword slot for MyPartyInfo and ACK1991, and that ACK1991 is the continuation for the Raw80 pending operation. They do not prove the server must return this room-derived candidate for every Raw80 request.

The value is now available for the next response-binding task without repurposing Account.CurrentPartyID.

## 7. Remaining limitations

- RoomServer-local GuildMatchRoomID allocation is atomic only within one RoomServer process. Multiple RoomServers may still allocate duplicate IDs.
- AgentServer Rooms.RoomList is keyed by room session ID alone; the account synchronization filters RoomServerID, but the dictionary itself does not solve cross-server duplicate room-session collisions.
- If the RoomServer room-list ACK is lost or never processed, CurrentGuildMatchRoomId may remain zero until another update path occurs.
- ACK1991 remains withheld pending proof of the independent pre-MAKE_ROOM PartyID source; the later RoomKind79 GuildMatchRoomID is allocated only after the Client's MAKE_ROOM_REQ.

## 8. Verification and limits

- Re-read RoomServer NormalRoom, RoomServer room-list serializer, AgentServer RoomServerHandle, AgentServer ClientConnection, and AgentServer Account.
- Added both actor-order synchronization paths.
- Added UserLeaveRoomOK cleanup.
- Updated the Raw80 acceptance test to assert both paths and the exact RoomServerID/session matching.
- Static source consistency checks are performed separately. No C# build, full Node acceptance suite, live Client test, or successful GitHub Actions run is claimed.
