# Task30 — Guild Match Body Contract: Serializer Byte-Level Verification

Date: 2026-12-07  
Target branch: `work/r187237-room-inner-opcode-compat`

## Scope

This increment verifies byte layout in the checked-in legacy and current serializers. It does **not** attempt to inventory or remap opcode numbers. It does not claim that a legacy body is accepted by R188181 until the R188181 client-side reader is proven.

## 1. Endianness correction to Task29

The statement that `PacketWriter.CreateInstance()` defaulting to Big-endian proves the Guild Match packet is Big-endian was incomplete.

- `PacketWriter.CreateInstance()` without arguments defaults to `LittleEndian: false`.
- Both legacy and current `NetPacket()` constructors explicitly call `PacketWriter.CreateInstance(16, LittleEndian: true)`.
- Consequently, packets inheriting the default `NetPacket()` constructor write integer fields Little-endian unless a packet uses a different constructor or explicitly changes the writer.
- `WriteOP` delegates to `Write(short)`; with this writer configuration the two-byte inner packet identifier is also little-endian.

This corrects the earlier inference: the Guild Match response below is little-endian because of the actual `NetPacket` constructor, not because of the standalone PacketWriter default.

## 2. GET_PARTY_ID response: exact checked-in serializer delta

Legacy file: `RoomServer/RoomServer.Packet.Send/GameRoom_JoinGuildMatch.cs`

Write sequence:
1. `WriteOP(...)`: 2-byte inner identifier.
2. `Write(Rooms.GuildMatchRoomID)`: 4-byte signed integer.
3. `Write(1)`: 4-byte signed integer.
4. `Write(last)`: 1 byte.

Therefore the legacy serialized packet body is 11 bytes including its 2-byte inner identifier; the data following that identifier is 9 bytes. Integer values are little-endian under the default NetPacket constructor.

Current file: `RoomServer/RoomServer.Packet.Send/GameRoom_JoinGuildMatch.cs`

Write sequence:
1. `WriteOP(...)`: 2 bytes.
2. `Write(Rooms.GuildMatchRoomID)`: 4 bytes.
3. `Write(1)`: 4 bytes.
4. The `last` argument is explicitly discarded.

Therefore the current serialized packet body is 10 bytes including the 2-byte inner identifier; only 8 bytes follow it. This is a concrete one-byte difference from Source 2021. It is not an opcode mapping issue.

**Status:** confirmed source-level serializer difference. The R188181 parser contract is not yet proven, so this report does not change the serializer or claim the missing byte is definitely required by R188181.

## 3. Do not conflate the two guild-info response families

The current and legacy `AgentServer.Packet.Send.GuildInFoACK` serializers are for the general guild-operation response family. They write an outer guild-operation identifier, a guild protocol sub-identifier, then a comparatively large guild information structure.

The R188181 executable strings previously observed for the Guild Match lobby refer to a separate Guild Match callback name (`onRecvGuildMatchGetGuildInfo`) and its failure callback. A matching label or similar phrase is not sufficient evidence that the general `GuildInFoACK` serializer is the response expected by the Guild Match lobby.

There are also source-level differences in the general guild-info serializer:
- legacy uses `WriteBIG5Fixed_intSize` for the three strings and writes `last`;
- current uses `WriteAnsiFixed_intSize` and discards `last`.

These differences are recorded as separate protocol evidence only. They must not be applied to the Guild Match-specific GET_GUILD_INFO response without a client parser or packet-construction call site proving the relationship.

## 4. What this establishes for the waiting-room path

- The current GET_PARTY_ID response serializer is one byte shorter than the legacy serializer after the same leading two-byte inner identifier.
- The current room creation handler parses a different MAKE_ROOM layout from the old RoomServer handler. The current AgentServer reader documents a 12-byte prefix, a map integer, three separately length-prefixed strings (name, auxiliary, password), then room-kind/options. The legacy RoomServer reader expected a different field order and fewer strings.
- The current room creation path already has explicit parsing and room creation logic for RoomKindID 79; this does not prove that all subsequent Guild Match lobby packets are accepted by the new client.

## 5. Still unverified

1. R188181's exact read sequence and field widths for Guild Match GET_GUILD_INFO success/failure.
2. R188181's exact read sequence for GET_PARTY_ID success/failure, including whether the trailing `last` byte is consumed by the client packet dispatcher or by the packet-specific reader.
3. The exact client request body written for GET_GUILD_INFO and GET_PARTY_ID.
4. The distinct Friendly Match and Guild War values/conditions, if the lobby's response depends on the selected mode.
5. Runtime body bytes after decryption. The supplied capture is encrypted at the transport layer; packet lengths alone do not identify the inner body schema.

## 6. Next implementation gate

Do not enable speculative GET_GUILD_INFO ACKs and do not silently change GET_PARTY_ID serialization yet. First establish the client-side body readers and the dispatcher boundary for the trailing sequence byte. Then add byte-level tests for both the complete inner body and the packet-specific body, and only then update the response serializer.

No runtime code was changed in this increment.
