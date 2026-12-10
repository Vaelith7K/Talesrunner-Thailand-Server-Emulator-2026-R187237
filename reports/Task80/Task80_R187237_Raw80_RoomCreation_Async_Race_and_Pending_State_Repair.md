# Task80 — Raw80 vs asynchronous RoomKind79 creation race and pending-state repair

> **Historical snapshot — superseded by Task82.** This report describes the earlier implementation that created a waiting room after raw1642. Task82 proved that ACK1991 success is followed by Client raw448 MAKE_ROOM_REQ, removed the raw1642 auto-create side effect, and moved the pending guard to the actual RoomKind79 MAKE_ROOM path. The actor-order analysis remains relevant to that later path.

## Scope

Connect Task79's Client Lobby sequence to the current Server's automatic RoomKind79 creation path. Determine when AgentServer marks the account InGame, and make Raw80 diagnostics useful during the in-flight window.

## Executive findings

1. The current Handle_GetGuildInfoRequest submits raw ACK646 to the ClientConnection TCP actor first, then calls TryCreateWaitingRoom.
2. TryCreateWaitingRoom sets Account.GuildMatchWaitingRoomCreatePending = true and forwards RM_SendPlayerInfo to a RoomServer actor via ServerStatus.ToRoomServer(..., 0). This is a separate actor path; RoomServer selection is asynchronous.
3. RM_SendPlayerInfo serializes RM_CreateRoom_REQ. RoomServer handles it through GameRoomHandle.Handle_CreateGameRoom.
4. The RoomServer NormalRoom constructor sets its RoomServer-side account to InGame=true and assigns CurrentRoomId. For RoomKind79 it also allocates GuildMatchRoomID and sets RoomServer-side CurrentGuildMatchRoomId.
5. Only after this does RoomServer send UserEnterRoomOK to the AgentServer ClientConnection actor. That actor message updates the AgentServer-side account's CurrentRoomId, InGame, RoomPos, and RoomServerID.
6. Consequently there is an asynchronous interval where the waiting-room create request is pending and AgentServer still reports InGame=false / CurrentRoomId=0. Since JoinBtn1's Raw80 callback is registered during Lobby setup before raw1642 is sent, the Client can potentially activate it while that create path is in flight. Exact scheduling is runtime-dependent, but the Server cannot assume Raw80 arrives only after the AgentServer room mirror is populated.
7. This validates the earlier Raw80 change: room state must remain diagnostic-only, not an acceptance gate.
8. A separate state bug was found: GuildMatchWaitingRoomCreatePending was set before forwarding and reset only on synchronous exception. The normal UserEnterRoomOK and UserLeaveRoomOK handlers did not clear it. The flag could remain true after successful creation and after leaving, blocking a later automatic waiting-room creation. This is now repaired.
9. Raw80 diagnostics now include waitingRoomPending, allowing a future trace to distinguish an in-flight create from a stable out-of-room state.

## 1. AgentServer ordering

GuildMatchR187237Handle.Handle_GetGuildInfoRequest:

1. Validates raw1642's empty body and guild identity.
2. Calls client.SendAsyncRaw(new GuildMatchGetGuildInfoAck(...)).
3. If the write was queued, logs 1642_ACK_WRITE_SUBMITTED.
4. Calls TryCreateWaitingRoom.

ClientConnection.SendAsyncRaw submits the encrypted packet using _connection.Tell(Tcp.Write.Create(...)).

TryCreateWaitingRoom separately calls ServerStatus.ToRoomServer(new RM_SendPlayerInfo(account, settings, 0, last), 0).

ServerStatus.ToRoomServer(NetPacket, 0) chooses a connected RoomServer actor and calls Tell(np.ToArray()). This is not a synchronous room-creation call and does not wait for the RoomServer to finish before the ACK write proceeds.

## 2. Client-to-Server packet ordering

Task79 established that the same showDialog function registers the JoinBtn1 callback first and then queues raw1642. The JoinBtn1 callback is user-activated after the UI setup returns; when it sends Raw80, both requests travel over the same Client TCP connection.

TCP preserves the byte-stream order of those sends. Under the normal UI event path, AgentServer therefore receives raw1642 before the later JoinBtn1 Raw80 request. The raw1642 handler processes synchronously in the ClientConnection actor: it queues ACK646, sets the waiting-room pending flag, and forwards RM_CreateRoom_REQ before returning to process the next inbound frame.

The remaining race is between the later Raw80 packet and the RoomServer's asynchronous completion message:

- If Raw80 is processed first, AgentServer can still see waitingRoomPending=true and InGame=false.
- If UserEnterRoomOK is processed first, AgentServer sees InGame=true and pending=false.
- Even after UserEnterRoomOK, the separate AgentServer RoomServer actor may not yet have processed the RoomKind79 room-list ACK, so the room mirror can temporarily be absent.

This narrows the expected Raw80 state to an in-flight create or a completed AgentServer entry, while preserving the fact that room-mirror availability is a separate asynchronous event. No live capture was used; the ordering conclusion follows from the static send/callback order, TCP stream semantics, and actor message paths.

## 3. RoomServer create pipeline

RM_SendPlayerInfo writes RMProtocol.RM_CreateRoom_REQ, then includes the session, AgentServer ID, user identity, guild metadata, avatar/state, and RoomSettings.

RoomServer's AgentServer.HandlePacket routes RM_CreateRoom_REQ to GameRoomHandle.Handle_CreateGameRoom.

GameRoomHandle.Handle_CreateGameRoom:

- reconstructs the account from the request via EnterRoomGetUserInfo;
- reads RoomKindID and settings;
- for RoomKind79 validates that guild identity exists;
- creates new NormalRoom(User, settings, last) when the RoomServer-side account is not already in a room.

NormalRoom constructor:

- assigns a room session ID;
- sets RoomServer-side User.InGame = true;
- sets RoomServer-side User.CurrentRoomId;
- for RoomKind79 allocates GuildMatchRoomID and sets User.CurrentGuildMatchRoomId;
- sends UserEnterRoomOK to the AgentServer connection actor;
- then broadcasts the RoomServer room-list ACK.

## 4. AgentServer state becomes authoritative only on UserEnterRoomOK

The AgentServer ClientConnection actor receives UserEnterRoomOK and sets:

- CurrentAccount.CurrentRoomId = rsp.RoomID
- CurrentAccount.InGame = true
- CurrentAccount.RoomPos = rsp.Pos
- CurrentAccount.RoomServerID = rsp.RoomServerID

Before that actor message is processed, the AgentServer-side account can still appear out-of-room even though the RoomServer has begun or completed its own creation path.

This is the exact reason an InGame or room-mirror gate in the Raw80 handler would be unsafe. The Lobby callback and RoomServer creation pipeline are independent asynchronous actors.

## 5. Pending-state bug and repair

Before this task, TryCreateWaitingRoom set:

    account.GuildMatchWaitingRoomCreatePending = true;

The only observed reset was in the synchronous exception catch. The successful UserEnterRoomOK and subsequent UserLeaveRoomOK handlers did not reset the flag.

### Source changes

AgentServer/AgentServer.Network.Connection/ClientConnection.cs now resets the flag under GuildMatchWaitingRoomLock in both transitions:

- after applying UserEnterRoomOK room state;
- after clearing room state on UserLeaveRoomOK.

AgentServer/AgentServer.Structuring/Account.cs summary now describes the field as an in-flight create guard until room entry/leave resolves.

This preserves the intended guard while the request is pending, but allows a later GuildMatch waiting-room creation after the previous room visit ends.

## 6. Raw80 diagnostics

GuildMatchR187237Handle.Handle_GetPartyIdRequest now records:

- inGame
- waitingRoomPending
- room
- roomServer
- roomKind
- guildMatchRoom

These are observations only. The handler still:

- requires exactly four Raw80 body bytes;
- parses the request value as explicit LE Int32;
- does not require a current room;
- does not send ACK1991.

## 7. What this establishes and what it does not

### Established

- ACK646 write submission occurs before the RoomServer create request is forwarded.
- Room creation is asynchronous across AgentServer and RoomServer actors.
- AgentServer's room state is updated only when UserEnterRoomOK is processed.
- Raw80 is registered as a Lobby JoinBtn1 callback and can race with that in-flight state transition.
- The pending flag now clears on successful entry and leave.

### Not established

- Whether the Client waits for ACK646 before enabling JoinBtn1.
- Whether the Client's GuildJoinGuide callback state fields implicitly gate activation on some other condition.
- Whether ACK1991 should return the new room's GuildMatchRoomID, an independent GuildMatch party identity, or a pre-existing party identity.
- Whether the server should delay ACK1991 until room creation finishes or allocate the PartyID independently.

Do not implement ACK1991 from the RoomKind79 ID until the response binding is proven.

## 8. Verification and limits

- Re-read current AgentServer handler, ClientConnection, ServerStatus, RM_SendPlayerInfo, RoomServer AgentServer, GameRoomHandle, and NormalRoom.
- Confirmed the separate actor submission points and the UserEnterRoomOK state transition.
- Confirmed pending flag reset existed only on the synchronous exception path before the change; it is now reset in both room-entry and room-leave actor handlers.
- Updated Raw80 diagnostic fields and acceptance-test assertions.
- No C# build, full Node acceptance suite, live Client test, or successful GitHub Actions run is claimed.
