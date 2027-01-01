# Task 35 — R187237 GuildMatch GET_PARTY_ID route audit

**Repository:** `Vaelith7K/Talesrunner-Thailand-Server-Emulator-2026-R187237`  
**Branch:** `work/r187237-room-inner-opcode-compat`  
**Audited head:** `94e5181b45ea04908b084eef7870f2c5a72bc159`  
**Scope:** Read-only source audit of raw GET_PARTY_ID request/ACK routing and GuildMatch room-ID ownership. No runtime code or opcode approvals changed.

## 1. Confirmed raw opcode candidates

The checked-in R187237 CSV and name-matched manifest identify:

| Direction | Raw wire | CSV name | Descriptor | Legacy logical candidate |
|---|---:|---|---|---:|
| C->S | 80 | `eServer_GUILDMATCH_GET_PARTY_ID_REQ` | empty | 798 |
| S->C | 1991 | `eServer_GUILDMATCH_GET_PARTY_ID_ACK` | `b8` | 706 |
| Room inner S->C | 669 | `eRoom_GUILDMATCH_MY_PARTYINFO_ACK` | `b1` | Room namespace |

The first two candidates are present in `R187237OpcodeTable.All`, but neither is present in `ApprovedRxEntries` / `ApprovedTxEntries`.

## 2. The existing GET_PARTY_ID route is currently unreachable for raw 80

`ClientConnection.HandleReceived` contains the legacy logical dispatch:

```cs
case Opcodes.eServer_GUILDMATCH_GET_PARTY_ID_REQ:
    GameRoomHandle.Handle_JoinGuildMatch(this, b);
    break;
```

However, raw 80 is not explicitly intercepted before the logical switch and raw 80 -> logical 798 is not approved. Therefore the R187237 raw-80 request does not reach this case through the current approved resolver path.

The corresponding handler only does:

```cs
Client.SendAsync(new GameRoom_JoinGuildMatch(last));
```

The TX candidate logical 706 -> raw 1991 is also not approved. Consequently, even if the legacy handler were reached, the normal `SendAsync` path has no approved translation that would emit raw 1991.

**Conclusion:** the legacy GET_PARTY_ID request/ACK route is not currently wired for R187237 raw opcodes. This is a source-level finding; it does not establish that raw 80 was required in the supplied waiting-room run. The supplied trace did not contain raw 80.

## 3. The existing ACK serializers read the wrong room-ID source

Both:
- `AgentServer/AgentServer.Packet.Send/GameRoom_JoinGuildMatch.cs`
- `RoomServer/RoomServer.Packet.Send/GameRoom_JoinGuildMatch.cs`

write `Rooms.GuildMatchRoomID` followed by constant `1`.

But `Rooms.GuildMatchRoomID` is a global allocation counter, not the current user's room ID:
- RoomServer allocates the actual ID in `NormalRoom` with `Interlocked.Increment(ref Rooms.GuildMatchRoomID) - 1`.
- The created room stores that value in `NormalRoom.GuildMatchRoomID`.
- The user-specific value is stored in `Account.CurrentGuildMatchRoomId` on the RoomServer side.
- AgentServer's `RoomServerHandle.CreateRoom_AddList` stores the received ID in its per-room `NormalRoom.GuildMatchRoomID`, but does not update `AgentServer.Structuring.Rooms.GuildMatchRoomID`.
- AgentServer's `Account.CurrentGuildMatchRoomId` is not populated by the existing `UserEnterRoomOK` actor message; that message currently carries Session, RoomID, Pos and RoomServerID only.

The RoomServer allocation counter is incremented before a later serializer would read it, so using the counter also risks returning the next ID rather than the current room's ID. On AgentServer, the corresponding counter has no synchronization from the RoomServer allocation in the inspected route.

**Conclusion:** if GET_PARTY_ID is activated, the current serializers cannot be trusted to return the creator's actual GuildMatchRoomID. The response must use a verified per-room/per-account ID source, not the global allocation counter.

## 4. Distinguish the observed 669 packet from GET_PARTY_ID

The supplied runtime trace proves RoomServer forwarded inner opcode 669 with a 3-byte inner payload after envelope removal. The active serializer `GameRoom_GuildMatchRoomInfo` writes:
- inner opcode 669;
- one body byte, value 1.

That matches the CSV `b1` descriptor for `eRoom_GUILDMATCH_MY_PARTYINFO_ACK`.

It is not the same packet as outer opcode 1991:
- 669 is a Room-inner ACK in the `eRoom_` namespace;
- 1991 is an outer Server ACK in the `eServer_` namespace with an 8-byte body.

The 669 submission therefore does not prove that GET_PARTY_ID ACK 1991 was sent.

## 5. What this does and does not explain

The supplied waiting-room trace contains:
- raw 1642 request and raw 646 ACK submission;
- automatic RoomKind 79 creation;
- standard room-entry responses;
- Room-inner 669 submission;
- no observed raw 80 request;
- no observed raw 1991 ACK.

Therefore this audit identifies a broken *latent GET_PARTY_ID path*, but cannot yet claim that it is the direct cause of the current “กำลังเตรียม” stall. The client may not have requested raw 80 in this run, or the expected transition may require a different callback/packet.

## 6. Safe next implementation gate

Do not approve 80 -> 798 or 706 -> 1991 as a generic mapping yet. Before changing runtime behavior:

1. Recover the R187237 client receive callback for raw 1991 and request writer for raw 80, or obtain an authoritative R187237 packet trace showing the request/response exchange.
2. Establish whether the auto-created RoomKind 79 flow must proactively emit raw 1991 or whether the client must first request raw 80.
3. If raw 80 is confirmed in this flow, add an explicit raw-boundary dispatch and a dedicated raw-1991 serializer using the correct current GuildMatchRoomID. Do not route it through an unapproved legacy mapping.
4. Carry the per-room GuildMatchRoomID to AgentServer only if the verified request/response path needs it; do not use the allocation counter as a substitute.
5. Add tests for raw opcode, 8-byte body, room-ID source, and no cross-room/global-counter leakage.

## Validation status

- Branch-specific source inspection: completed for the raw dispatcher, approved opcode manifests, Agent/RoomServer room-ID stores, room-list update parser, and both GET_PARTY_ID serializers.
- Runtime code changes: none.
- Opcode approvals: unchanged.
- Build/CI: not run; no build claim is made.
