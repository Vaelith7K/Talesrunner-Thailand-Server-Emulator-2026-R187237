# G01 R188607 — NEW_ROOM_USER_ACK (raw461) Client-consumer trace and proof boundary

Date: 2027-01-03  
Target: R188607  
Branch: `work/r187237-room-inner-opcode-compat`  
Client: `trgame_unpacked(1).exe` SHA-256 `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`  
Scope: Static review of Room/Farm packet sequence and the raw461 consumer path. No Client modification, GUI/render investigation, resource changes, DB mutation, or unrelated feature work.

## Established server packet flow

### Ordinary room creation

RoomServer `GameRoomHandle.Handle_CreateGameRoom` sends this sequence to the newly-created player's Client:

1. `GameRoom_GoodsInfo`
2. `GameRoom_EnterRoomOK` (the room-entry begin ACK)
3. `GameRoom_SendRoomInfo` — logical `ENTER_ROOM_ACK`, raw888 for the observed R188607 session
4. `GameRoom_SendPlayerInfo` — logical `NEW_ROOM_USER_ACK`, raw461
5. `GameRoom_GetRoomMaster`
6. `GameRoom_UnknownResponse`
7. `GameRoom_ChangeMap_FF0906`

The generic room ACK now writes the R188607-only four-zero-DWORD/16-byte extension after PosWeight. R187237 remains on its legacy one-byte tail.

### Existing room entry and Farm entry

`NormalRoom.EnterRoom` sends the room-entry begin ACK, then either:
- generic `GameRoom_SendRoomInfo` for non-Farm RoomKinds; or
- `SendFarmInfo` for RoomKind75/76 (with `SendFarmItemPos` for Kind75).

After the player is inserted into `Players`, it sends `GameRoom_SendPlayerInfo` for the entering player and the other existing players. Farm Kind75 may also have the craft-map ACK sent before the begin ACK in this existing-room path; that ordering is retained and not changed here because the relevant Client receive contract has not been established in this pass.

### New Private/Public Farm creation

RoomServer `FarmHandle.Handle_EnterFarm` / `Handle_CreatePublicFarm` currently send:
1. `GameRoom_EnterRoomOK`
2. `SendFarmItemPos`
3. `SendFarmInfo`
4. `GameRoom_SendPlayerInfo`
5. `GameRoom_GetRoomMaster`
6. optional current craft-map item data for the owner

The Farm serializer now places the R188607 16-byte extension immediately after PosWeight and before its Farm-specific block. The separate missing Public Farm Agent→Room PRF1 envelope was already corrected and is recorded in `G01_R188607_PublicFarm_PRF1_ProfileEnvelope_Fix_2027-01-03.md`.

## raw461 source and old runtime evidence

- `GameRoom_SendPlayerInfo.cs` emits logical opcode `eServer_NEW_ROOM_USER_ACK`; the Client opcode symbol exists in the supplied executable at VA `0x141D72CC8`. The packet includes session, room position, UDP data, identity/guild/level/readiness, two packed avatar halves, experience/team/relay/couple fields, active items, item/character attributes, packed Farm-or-stub data, PartyType/SubPartyType, optional Shu, TopRank and AvatarLock.
- The server source is blob `c548a29b5d7c8a8cd5319fbfd93e0e02fe19e255`. The writer contains comments about earlier over-population/alignment experiments; this pass found no new direct Client packet-parser evidence that justifies altering the field order.
- In `diagnostics-20270102(2).log`, connection `5d9e1316-000001`, room `1906928209`, the old build submitted raw888/logical91 at payloadBytes=65 at `15:46:32.767`, followed by raw461/logical1936 at payloadBytes=2243 at `15:46:32.771`. Subsequent RoomInner/raw packets were submitted; the connection was forcibly closed at `15:46:33.455`.
- This capture predates the R188607 16-byte ENTER_ROOM_ACK extension. The 65-byte raw888 value is therefore expected for that old build and does not test the patched serializer. Current generic raw888 target for the same baseline case is 81 bytes. The 2243-byte raw461 value is a single old sample, not a guaranteed length for all accounts or room types.

## Client trace and what it proves

- Client string `onRecvAddNewClient: iPlayerIndex=..., userid=..., numRank=..., bReady=..., real characterKind=..., costume characterKind=..., teamColor=..., relayTeamPosition=...` is at VA `0x141F56148`.
- Its cross-reference is inside function `0x141653CB0`. That function consumes a previously materialized user/player data object and copies its fields into the Client room-player state; the destination record uses a `0x378`-byte stride. It logs already-decoded values such as user ID, rank, readiness, character kinds, team color and relay position.
- The higher-level `CTRNetEventHandler::onRecvEnterRoom` callback appears at VA `0x1415EFF30`, likewise handling room state after packet data is decoded.
- These are downstream consumers, not the raw461 socket-buffer decoder. No reliable call/data edge from the raw461 symbol to a complete field-by-field parser was established in this pass. In particular, the source comment's `trRelease 0x82F660` reference is not used here as proof of this executable's R188607 raw461 parser.

## Decision

**Do not modify `GameRoom_SendPlayerInfo` in this checkpoint.** The current source writer and its old 2243-byte runtime sample establish that a populated ACK is submitted; they do not prove whether the Client accepts every field. The only Client function positively identified here is a post-decode consumer, so changing writer widths/order based on its structure would be speculative.

The next decisive discriminator is the already-planned post-fix runtime check:
1. Build/restart both AgentServer and RoomServer after the Public Farm PRF1 and Room/Farm 16-byte ACK changes.
2. Enter the ordinary Atelier Join_7 / RoomKind398 case. Confirm generic raw888 payloadBytes=81 and that the Client remains connected through raw461 and the following room initialization.
3. If raw888 is 81 and the Client still closes after raw461, collect a fresh diagnostic window containing raw888, raw461 and the close, plus the RoomServer packet submission/handler window. Only then continue the raw461 decoder/field-order trace; do not infer a serializer defect from the old pre-patch capture.

## Verification boundary

- Server callsite/order review: source readback only.
- Client: static string/disassembly inspection against the SHA recorded above.
- Old runtime: diagnostic metadata only; no raw packet body dump.
- No C# Release build, no committed Node acceptance script execution, no Server restart, no post-patch Client test, no DB change.
- User's Servers are stopped; no immediate build/restart/test request is made in this report.

