# R188607 Guild Mission Refresh Sidecar — Raw 1449

Date: 2026-12-15
Client: `trgame_unpacked(1).exe`
Client SHA-256: `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`
Server branch: `work/r187237-room-inner-opcode-compat`
HEAD before this documentation update: `5597eb91d5e4feb16be2c9753f608c19f663a176`

## 1. Client TX evidence

The R188607 Client opcode CSV declares:

- `1449,eServer_GUILD_MISSION_GET_USER_GUILD_MISSION_REQ,`
- `119,eServer_GUILD_MISSION_GET_USER_GUILD_MISSION_ACK,b4`
- `1974,eServer_GUILD_MISSION_GET_USER_GUILD_MISSION_FAILED_ACK,b2`

The Reward Step sender `0x140701E20` sends native raw 1449 as a no-body sidecar after the Reward Step request. The same refresh is part of the Client's mission-state refresh path.

This is a Guild Mission user-list request, not a second Reward Step request and not the Helper user-list request (raw 615).

## 2. Existing Server RX handler

Server enum:

`eServer_GUILD_MISSION_GET_USER_GUILD_MISSION_REQ = 1777`

The existing dispatch path is present:

- `ClientConnection.cs:1210-1211` dispatches logical 1777 to `Mission.Handle_GetGuildMissionList`.
- `Mission.cs:188-192` calls `guildMission_GetUserGuildMission` and sends `GetGuildMissionList_ACK`.
- The handler does not read request-body fields, matching the Client CSV's empty request descriptor and the Client sender's no-body packet.
- The data loader calls existing stored procedure `usp_guildMission_GetUserGuildMission`.

Thus the native raw 1449 -> logical 1777 RX candidate has matching Client direction, exact enum name, and an existing Server dispatch/handler.

## 3. Existing Server TX serializer

Server enum:

`eServer_GUILD_MISSION_GET_USER_GUILD_MISSION_ACK = 158`

The existing `GetGuildMissionList_ACK.cs` serializer writes:

1. logical ACK opcode 158;
2. 4-byte `info.Count`;
3. for each row: 4-byte `missionNum`, 1-byte `isMaster`, and 3 reserved zero bytes;
4. a trailing 4-byte zero.

`PacketWriter.Write(bool)` writes exactly one byte; `Fill(3)` writes three bytes. Therefore the per-row body emitted by this Server serializer is 8 bytes, after the 4-byte count, followed by a 4-byte trailing zero.

The Client CSV declares raw ACK 119 with a `b4` fixed descriptor. This is consistent with the Server's count-prefixed variable list, but the Client-side ACK parser/record consumer has not yet been traced to verify the 8-byte row and trailing sentinel byte-for-byte.

## 4. R188607 mapping candidates and activation boundary

Existing candidate table entries:

- raw 1449 -> logical 1777 (`eServer_GUILD_MISSION_GET_USER_GUILD_MISSION_REQ`)
- raw 119 -> logical 158 (`eServer_GUILD_MISSION_GET_USER_GUILD_MISSION_ACK`)

Candidate collision checks over the 727-entry `R188607OpcodeTable.All` set:

- RX raw 1449 is unique.
- RX output logical 1777 is not another raw key; no RX chain was found for this entry.
- TX logical 158 is unique.
- TX output raw 119 is also a logical key in a different candidate (`eServer_MESSAGE_GET_OPTION_ACK`, logical 119). The one-step TX resolver does not recursively translate outputs, but the set-level admission system treats co-activation with that mapping as a chain risk. Any TX activation must be evaluated as an exact proposal, not enabled by a broad candidate list.

The runtime `ApprovedRxEntries` and `ApprovedTxEntries` remain empty. No approval was added in this increment; the evidence is recorded for the project's exact-set activation process.

## 5. Relationship to Reward Step

The Reward Step request path sends raw 1651 and the Guild Mission refresh sidecar raw 1449. The sidecar's Server handler is already implemented. It should remain a separate request/response path:

- Reward Step request: raw 1651 (new handler still missing).
- Guild Mission refresh request: raw 1449 -> logical 1777 (existing handler).
- Guild Mission list ACK: logical 158 -> raw 119 (existing serializer).
- Helper user-list refresh: raw 615 -> logical 1747 candidate (separate new handler still missing).

Do not conflate Guild Mission and Collection Helper Mission user-list state.

## 6. Verification boundary and next steps

- Static Client disassembly: raw1449 sender and Reward Step sidecar relationship traced.
- Client CSV: request/ACK/failure opcode names and fixed descriptors checked.
- Server source validation: dispatch, handler, DB loader call, and ACK serializer confirmed.
- Body verification: Server serializer row width confirmed from PacketWriter; Client parser confirmation remains pending.
- Build: not run.
- Runtime test: not run.
- Live Client verification: not run.
- No code or opcode approval changed.

Next:

1. Trace the Client raw119 Guild Mission ACK parser to verify the 8-byte row and trailing DWORD.
2. Evaluate the raw1449 RX mapping as a single exact activation proposal; do not add broad mappings.
3. Evaluate raw119 TX separately with the chain-risk rule in mind.
4. Continue the new Reward Step handler/grant transaction analysis; the existing Guild Mission handler does not implement Reward Step.
