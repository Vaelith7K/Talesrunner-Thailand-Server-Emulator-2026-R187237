# Task75 — GuildMatchRoomID scope, RoomServer identity, and AgentServer mirror

## Scope

Verify whether the current server-side candidate for the Client's 64-bit PartyID is unique beyond one RoomServer process, and confirm that AgentServer actually receives the GuildMatchRoomID needed to construct the MyPartyInfo candidate.

This report uses the current work branch source and the uploaded Client disassembly findings from Tasks70–74. It does not enable ACK1991.

## Executive findings

1. AgentServer's room mirror **does receive** the GuildMatchRoomID for RoomKind 79 rooms. The RoomServer room-list packet includes it, and AgentServer parses it into `NormalRoom.GuildMatchRoomID`.
2. RoomServer allocates GuildMatchRoomID from a static process-local Int32 counter initialized to 1, using `Interlocked.Increment`. This guarantees atomic allocation within that RoomServer process, not global uniqueness across processes or restarts.
3. RoomServer advertises its identity through `ServerStatus.MyRoomServerID`, initialized to 1. Its AgentConnectResponse sends that value as `ConnectedRoomID`; AgentServer stores its RoomServer actor in a dictionary keyed by ConnectedRoomID.
4. AgentServer's connection registry can represent multiple RoomServer IDs, but the inspected RoomServer startup/config files do not show an override for `MyRoomServerID`. Under the inspected default, a second RoomServer would also advertise ID 1 and collide in AgentServer's `RoomServerList.Add`. This suggests the current source is effectively single-RoomServer by default; it is not proof that no external/runtime override exists. In addition, AgentServer `Rooms.GetRoomForGuild(int guildmatchroomid)` searches the entire mirrored `RoomList` by `GuildMatchRoomID` alone and does not include `RoomServerID` in the predicate. Duplicate local GuildMatchRoomIDs across RoomServers would therefore make this lookup ambiguous even if the RoomServer registry were assigned distinct keys.
5. The MyPartyInfo serializer candidate `(1UL << 32) | (uint)GuildMatchRoomID` is therefore usable as a candidate for the current single RoomServer process, but it is not yet a proven globally unique identity across a multi-process deployment or after restart overlap.
6. Raw80 diagnostics now include `RoomServerID`, actual `RoomKindID`, and `GuildMatchRoomID` separately, so future observations can expose the real scope without assuming request value 79 is RoomKind 79.

## 1. RoomServer allocation scope

Source: `RoomServer/RoomServer.Structuring/Rooms.cs`

- `Rooms.GuildMatchRoomID` is a static Int32 initialized to 1.
- `RoomServer/RoomServer.Structuring/NormalRoom.cs` assigns it only in the RoomKind 79 creation path:
  `GuildMatchRoomID = Interlocked.Increment(ref Rooms.GuildMatchRoomID) - 1`.
- The allocated value is copied to the RoomServer Account's `CurrentGuildMatchRoomId`.
- The allocation is atomic for concurrent GuildMatch room creation in one process.
- The counter is not loaded from a database or durable sequence in the inspected source, so it restarts from 1 when the RoomServer process restarts.

## 2. RoomServer identity and multi-instance registry

Source: `RoomServer/RoomServer.Structuring/ServerStatus.cs`

`MyRoomServerID` is initialized to 1.

Source: `RoomServer/RoomServer/AgentServer.cs`

On `AgentConnectRequest`, RoomServer responds with:

- `AgentID = num`
- `ConnectedRoomID = ServerStatus.MyRoomServerID`

Source: `AgentServer/AgentServer/RoomServer.cs`

- AgentServer receives `ConnectedRoomID`.
- It inserts the actor into `RoomServerList` with `RoomServerList.Add(rsp.ConnectedRoomID, base.Sender)`.
- `ServerStatus.ToRoomServer(..., RoomServerID)` routes by this dictionary key; RoomServerID 0 is the random/unspecified selection path.

This means AgentServer has a multi-RoomServer registry shape, but the inspected RoomServer identity default is fixed at 1. No assignment to `MyRoomServerID` was found in the inspected `Form1.cs` or `Conf.cs`; neither file exposes a per-instance setting. A multi-instance deployment would need distinct IDs and a verified assignment mechanism before it could safely use process-local GuildMatchRoomID values as a global identity.

## 3. AgentServer room mirror receives GuildMatchRoomID

Source: `RoomServer/RoomServer.Packet.RoomServer/RM_To_AG_CreateRoom_AddList_AC.cs` (RoomServer serializer) and `AgentServer/AgentServer.Packet.RoomServer/RoomServerHandle.cs` (AgentServer parser).

- The RoomServer room-list ACK writes the GuildMatch metadata for RoomKind 79.
- AgentServer's `CreateRoom_AddList` parser reads the room's RoomServerID, room session ID, RoomKindID, and other room-list fields.
- For `roomKindId == 79`, the parser reads the guild name, skips the reserved field, reads `guildMatchRoomID` as LE Int32, skips the trailing reserved field, and assigns it to the AgentServer `NormalRoom`.
- The mirrored `NormalRoom` stores both `RoomServerID` and `GuildMatchRoomID`.

Thus the AgentServer raw-80 handler has access to the exact RoomServer ID and GuildMatchRoomID for a mirrored RoomKind 79 room. It does not need to repurpose the legacy Party subsystem's `Account.CurrentPartyID`.

## 4. Cross-RoomServer lookup collision

AgentServer `Rooms.GetRoomForGuild(int guildmatchroomid)` is implemented as a first-match search over all `RoomList.Values` using only:

`f.GuildMatchRoomID == guildmatchroomid`

It does not include `RoomServerID` in the lookup predicate. This is another reason not to treat the process-local GuildMatchRoomID as globally unique in a multi-RoomServer deployment: even with unique RoomServer registry keys, duplicate local GuildMatchRoomIDs could resolve to the wrong mirrored room.

## 5. Candidate 64-bit PartyID and uniqueness boundary

Task70 confirmed the Client reads the MyPartyInfo 8-byte value into Network Manager `+0x9450`; ACK1991 also writes its 8-byte value into that same slot.

The current RoomServer MyPartyInfo serializer writes:

- LE Int32 `room.GuildMatchRoomID`
- LE Int32 `1`

On the Client's little-endian 64-bit read, this yields:

`(1UL << 32) | (uint)room.GuildMatchRoomID`

This is a concrete source candidate, not yet an approved ACK1991 value for every Raw80 request. Its scope is bounded by the RoomServer-local counter and current RoomServer identity configuration. Before a multi-RoomServer deployment, the low DWORD would need a global allocator or a proven partitioning scheme that preserves the Client's observed fixed high DWORD.

## 6. Diagnostic change

Updated `AgentServer/AgentServer.Packet/GuildMatchR187237Handle.cs` so the Raw80 withheld event records:

- `requestValue` — the parsed four-byte request Int32.
- `roomServer` — the actual RoomServerID from the mirrored room.
- `roomKind` — the actual mirrored RoomKindID.
- `guildMatchRoom` — the mirrored GuildMatchRoomID.

This is metadata only. It does not change dispatch, room state, PartyID allocation, or ACK behavior.

Updated `tools/tests/guildmatch_party_id_raw_dispatch_acceptance.js` to require the RoomServerID diagnostic field.

## 7. Remaining gate

- Confirm whether the deployment is intentionally single-RoomServer and whether an external launcher/configuration sets a unique `MyRoomServerID`.
- Trace the exact lifecycle timing of each Raw80 caller relative to room creation and the MyPartyInfo packet.
- Verify whether all valid Raw80 requests should return the current room's candidate, a guild-scoped existing room's candidate, or a different PartyID source.
- Only after those points are proven, implement ACK1991 and its negative/positive lifecycle tests.

## 8. Verification

- Inspected `Rooms.cs`, `NormalRoom.cs`, RoomServer `ServerStatus.cs`, `AgentServer.cs`, `Form1.cs`, `Conf.cs`, AgentServer `RoomServer.cs`, AgentServer `RoomServerHandle.cs`, and the room-list serializer.
- Confirmed the AgentServer mirror parses and stores RoomServerID and GuildMatchRoomID.
- Confirmed the RoomServer counter is process-local and initialized at 1.
- Confirmed the default RoomServer identity is 1 and is returned to AgentServer as ConnectedRoomID.
- Updated Raw80 diagnostics and its acceptance assertion.
- No ACK1991 behavior was added. No C# build or live Client test is claimed.
