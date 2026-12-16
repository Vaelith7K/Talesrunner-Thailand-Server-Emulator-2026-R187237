# Task88 — R187237 GuildMatch Raw295 room-entry state and response-chain audit

## Scope

Continue Task87 by tracing the Server-side room-entry lifecycle for Raw295 / `Handle_EnterRoomForGuild`, with particular attention to when `CurrentGuildMatchRoomId` is assigned and which response packets are emitted. This task does not infer the intended meaning of the trailing PartyID from naming alone.

Client binary SHA-256: `caa4328d361ede1756525f198a17c5834a78d0f9ae6354213b96580fc1f95922`.

## Findings

1. AgentServer's `Handle_EnterRoomForGuild` resolves the second Raw295 Int32 as `roomsession` via `Rooms.GetRoom(roomsession)`. If found, it forwards an `RM_PlayerEnterRoom` carrying the first Int32 in the final GuildMatch-related Int32 slot. It does not consume the trailing eight-byte PartyID.
2. `RM_PlayerEnterRoom` serializes the final GuildMatch-related Int32 after room ID, password, RoomKindID, and FarmUniqueNum. RoomServer's `Handle_EnterRoom` reads this final Int32 and discards it before calling `NormalRoom.EnterRoom`.
3. In `NormalRoom.EnterRoom`, the standard success chain is:
   - mark account InGame and set CurrentRoomId;
   - send `UserEnterRoomOK` to AgentServer;
   - send `GameRoom_EnterRoomOK`;
   - send room information and player information;
   - update `Client.CurrentGuildMatchRoomId` only when the target room's `RoomKindID == 79`;
   - broadcast the room-list update.
4. The create-room path also allocates `GuildMatchRoomID` for RoomKind79 and assigns it to the creating user's `CurrentGuildMatchRoomId`. This is a server-side room lifecycle field; the code inspected does not use it to validate Raw295's trailing PartyID.
5. The Raw295 first Int32 and the trailing PartyID remain separate values. Task87's observed Client path sourced the first field from the MyPartyInfo-backed UI model +0x1C (currently populated with literal 1 by the Server serializer), while the trailing qword comes from Network Manager +0x9450. The current Server forwards the first field but ignores the qword.
6. The normal room-entry success/error packets are emitted by RoomServer's generic `NormalRoom.EnterRoom` path. No dedicated Raw295-specific ACK or trailing-PartyID validation was found in the inspected Server path.

## Compatibility conclusion

The current Server treats Raw295 as a room-session lookup plus ordinary room entry, with an extra Int32 forwarded and discarded. It does not enforce a PartyID check. The fact that `CurrentGuildMatchRoomId` is assigned for RoomKind79 does not prove that the Client's trailing qword must equal either the sender's current room ID or the target room's GuildMatchRoomID.

Do not add a PartyID equality check, authorization rule, or parser rejection until the Client's intended validation behavior is demonstrated.

## Remaining questions

- Establish the provenance and semantic role of the second Raw295 Int32 in the Client caller. The caller passes it as the field AgentServer interprets as `roomsession`, but the current static trace has not yet established its upstream object/member source conclusively.
- Trace the Client receive-side handling of the generic room-entry success/error chain for the relevant GuildMatch UI state.
- Establish whether any Raw295 caller variant sends a different trailer or expects a PartyID-related failure response.
- Keep ACK1991 pre-room identity separate from the MyPartyInfo post-room qword until its owner and lifecycle are proven.

## Verification and limits

- Read current branch sources:
  - `AgentServer/AgentServer.Packet/GameRoomHandle.cs`
  - `AgentServer/AgentServer.Packet.RoomServer/RM_PlayerEnterRoom.cs`
  - `RoomServer/RoomServer.Packet/GameRoomHandle.cs`
  - `RoomServer/RoomServer.Structuring/NormalRoom.cs`
- Inspected Client disassembly around Raw295 caller `0x141511680–0x141512419` and the Raw295 helper path documented in Task87.
- Static source/disassembly review only. No production source changes, C# build, full acceptance-suite run, or live Client test is claimed.
