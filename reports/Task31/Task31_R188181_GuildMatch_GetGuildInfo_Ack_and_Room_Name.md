# Task 31 — R188181 Guild Match GET_GUILD_INFO ACK and Waiting-Room Name

**Repository:** `Vaelith7K/Talesrunner-Thailand-Server-Emulator-2026-R187237`  
**Branch:** `work/r187237-room-inner-opcode-compat`  
**Target client:** R188181  
**Scope:** Complete the guild-info handshake needed before the client creates a Guild Match waiting room. No opcode discovery campaign and no matching/war implementation.

## 1. Findings

### 1.1 Request and response body contracts

The tracked R187237 client opcode manifest `csv/trgame_unpacked_opcode.csv` contains:

| Client opcode | Name | Body descriptor |
|---:|---|---|
| 1642 | `eServer_GUILDMATCH_GET_GUILD_INFO_REQ` | empty |
| 646 | `eServer_GUILDMATCH_GET_GUILD_INFO_ACK` | `b4 b4` |
| 1518 | `eServer_GUILDMATCH_GET_GUILD_INFO_FAILED_ACK` | `b2 b2` |
| 1306 | `eServer_GUILDMATCH_PROTOCOL` | `b8` |

The active raw-wire handler already verifies that request 1642 has no body. It previously suppressed the response, so the client callback could never complete.

The 1306 request is a single little-endian 64-bit scalar. The observed values are 4 and 9 (the high four bytes are zero). Existing client-side callback strings identify the two success-ACK arguments as Guild Match type and failure reason. The implementation therefore caches 4/9 from 1306 and sends the success ACK fields as `(matchType, 0)`. The two 32-bit widths are directly supported by the CSV descriptor; the field interpretation is supported by the client callback text.

### 1.2 Where the guild name comes from

The success ACK 646 does **not** carry a guild-name string: its descriptor is exactly two 4-byte fields. The server already has the guild-name source in `GuildInfo.guildName`.

The existing `GuildHandle.GetGuildInfo` database routine calls `usp_guild_getGuildInfo` using the logged-in nickname and fills `guildNum`, `guildName`, master, member and other guild fields. The Guild Match handler now ensures that this data exists and matches the account's current `GuildNum` before acknowledging the request.

The subsequent `MAKE_ROOM_REQ` has its own room-name string. `GameRoomHandle.ReadCreateRoomRequest` parses that string. For RoomKindID 79, the server now overrides it with `CurrentAccount.GuildInfo.guildName` and forces the password to an empty string. This makes the room name authoritative on the server rather than trusting a client-supplied name.

## 2. Changes made

| File | Change |
|---|---|
| `AgentServer/AgentServer.Structuring/Account.cs` | Added per-account `GuildMatchType` state |
| `AgentServer/AgentServer.Packet/GuildMatchR187237Handle.cs` | Cache valid mode 4/9 from raw 1306; on raw 1642 validate membership/mode, ensure guild data/name, and send success ACK 646 |
| `AgentServer/AgentServer.Packet.Send/GuildMatchGetGuildInfoAck.cs` | New raw ACK serializer: opcode 646 + int32 match type + int32 failure reason + trailing sequence byte |
| `AgentServer/AgentServer.Network.Connection/ClientConnection.cs` | Added `SendAsyncRaw` to encrypt/send an already-resolved wire packet without the legacy R186632 TX map; 1642 dispatch now passes the sequence byte |
| `AgentServer/AgentServer.Packet/GameRoomHandle.cs` | RoomKindID 79 uses the account's guild name and always clears the room password |
| `tools/tests/guildmatch_get_guild_info_ack_acceptance.js` | Added static checks for the handshake, serializer, descriptors, and room-name/password behavior |
| `.github/workflows/r187237-room-compat-build.yml` | Added the new acceptance script to the workflow |

### Why a raw send method is necessary

Wire opcode 646 collides with an unrelated legacy logical opcode in the old TX namespace. Sending the packet through ordinary `SendAsync(NetPacket)` would allow the R186632 TX map to rewrite it. The new `SendAsyncRaw` path deliberately calls `EncryptPacket(payload, false)`, preserving wire opcode 646 while retaining the normal session encryption and frame construction.

## 3. Validation

The following source-level assertions were checked against the current branch contents:

- mode 4/9 is cached from the 8-byte 1306 body;
- 1642 handler receives the sequence byte;
- guild data is loaded and checked against the account's GuildNum;
- success ACK 646 serializes two 4-byte fields and the sequence byte;
- raw send bypasses legacy TX translation;
- CSV descriptors for 646 and 1518 match `b4 b4` and `b2 b2`;
- RoomKindID 79 forces the guild name and an empty password.

**Result: 10/10 source assertions passed.** This is source-level validation only, not proof that the R188181 client has accepted the packet at runtime.

GitHub Actions runs 235 (push event), 234 (PR event), and 233 (push event) ended in failure before any job steps were reported. The jobs endpoint returned an empty step list and the log download was unavailable, so these runs do not establish a compiler error or a successful build. No runtime acceptance result is claimed.

## 4. Remaining runtime gate

The handshake implementation is now present, but the waiting-room flow is **not yet confirmed working in the client**. The decisive runtime check is:

1. Server receives 1306 with mode 4 or 9 and logs `dispatch=mode_cached`.
2. Server receives empty-body 1642 and logs `1642_ACK_SENT` with the same mode and failure reason 0.
3. Client proceeds to send MAKE_ROOM for RoomKindID 79.
4. Server logs the parsed request and sends the create-room request with the guild name and no password.
5. Client reaches its own Guild Match waiting room and receives the room/party information.

If step 2 is rejected by the client, the remaining uncertainty is the semantic order/value of the two 32-bit ACK fields—not the field widths or the source of the guild name. The separate failure ACK 1518 is intentionally not synthesized because its two 16-bit failure values have not been established.

## 5. Commits

- `1a6d44bb2889d9fcfe1393d7e394853ecfa7d0e5` — raw-wire send path
- `750da8ebf80387817e47f8f785ebb8027a85aae9` — cache mode and answer 1642
- `d1eedba1840c2f113575d53bf10a8177ee18a3b3` — ACK serializer
- `8b175d72cab5e98dd8505cf28a892d225070dd40` — enforce guild name and no password
- `e2f56c3ecf023c787af16bb180c935172c5066da` — acceptance test
- `5ea20d26971882128d45a43d7fce1a2c0eaf3058` — include test in CI

