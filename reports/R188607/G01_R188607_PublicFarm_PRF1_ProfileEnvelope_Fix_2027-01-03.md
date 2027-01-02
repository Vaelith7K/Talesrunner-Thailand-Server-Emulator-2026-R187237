# G01 R188607 — Public Farm Agent→Room profile-envelope correction

Date: 2027-01-03  
Target: R188607  
Branch: `work/r187237-room-inner-opcode-compat`  
Scope: G01 Lobby Event / Room entry / Farm entry. No Client modification, GUI investigation, or database change.

## Finding

The internal Agent→Room envelope used to create a new Public Farm omitted the mandatory `PRF1` protocol-profile context. This was a confirmed Source mismatch with the shared RoomServer parser.

### Exact route

1. AgentServer `FarmHandle.Handle_CreatePublicFarm` creates a new public-farm request using `RM_CreatePublicFarmRoom_PlayerInfo`.
2. That serializer emits the existing player/avatar/farm fields and, before the fix, proceeded from `User.avatarLock.encode(ns)` directly to `FarmUniqueNum`. It did not write the PRF1 marker or ClientProfileId.
3. RoomServer `RoomServer/RoomServer/AgentServer.cs` dispatches `RM_EnterPublicFarm_PlayerInfo_REQ` to `FarmHandle.Handle_CreatePublicFarm`.
4. That handler calls `GameRoomHandle.EnterRoomGetUserInfo`, the same shared parser used by normal room creation, normal room entry, and private/guild farm creation.
5. The parser unconditionally reads UInt32 marker `0x31465250` (`PRF1`), then a UInt16 byte length and profile string; it rejects a missing/malformed marker, unsupported profile, or a profile that differs from `RoomServer.Conf.ClientProfileId`. It only stores `User.ProtocolProfileId` after those checks.
6. Therefore the old Public Farm envelope was rejected before its subsequent FarmUniqueNum/RoomKind/name/settings fields could be consumed. It could not reach the public-farm creation path that sends Farm ACK data.

## Producer comparison

| Agent→Room route | Serializer | PRF1 before farm/room payload | Status |
|---|---|---:|---|
| Normal room create / QuickJoin empty-room create | `RM_SendPlayerInfo` | Yes | Already correct |
| Existing room / existing Farm join | `RM_PlayerEnterRoom` | Yes | Already correct |
| Private Farm / Guild Farm create | `RM_CreateFarmRoom_PlayerInfo` | Yes | Already correct |
| New Public Farm create | `RM_CreatePublicFarmRoom_PlayerInfo` | No, before this fix | Fixed in this checkpoint |

## Minimal source correction

Added two fields immediately after `User.avatarLock.encode(ns)` and before `FarmUniqueNum` in `AgentServer/AgentServer.Packet.RoomServer/RM_CreatePublicFarmRoom_Player.cs`:

- UInt32 `0x31465250` (`PRF1`)
- length-prefixed `User.Connection.Profile.ProfileId` using the existing Agent→Room string writer (UInt16 byte length + encoded bytes)

All following Public Farm fields remain in their original order: FarmUniqueNum, RoomKindID, room name/password, team/step/item/map settings, public-farm Type/MaxUser/unk1, FarmName and trailing sequence. This matches the existing RoomServer shared profile parser and the subsequent `FarmHandle.Handle_CreatePublicFarm` field reader. No client-facing packet bytes are changed by this internal envelope correction.

Source commit: `d45572c5e0dad572ae33c67417a92ac37d66d877`.

## Relationship to the R188607 Farm ENTER_ROOM_ACK fix

The RoomServer `SendFarmInfo` serializer already writes the common R188607 four-zero-DWORD 16-byte extension immediately after PosWeight and before the Farm-specific block. Both:
- new Public/Private/Guild Farm creation paths, and
- joining an existing RoomKind75/76 room through `NormalRoom.EnterRoom`

use this serializer. The extension is selected using the recipient's `Account.ProtocolProfileId`. The source correction above allows Public Farm creation to pass the profile parser so the existing serializer path can execute for that case.

The generic room serializer remains a different path: `GameRoom_SendRoomInfo` adds the 16-byte extension only for R188607 and is used by normal room create/join outside RoomKind75/76.

Related patch commits:
- Generic room ACK extension: `3432682d516bda1ab4f3d015782bc05f530008b6`.
- Farm ACK extension: `6348cf4eba3ccbe14b08d61f79ff89e20424cb25`.
- Additional call-site/profile forwarding corrections are recorded in `.ai/NEXT_TASKS.md` and the existing Room-entry report.

## Acceptance checks

Added `tools/tests/r188607_agent_room_profile_context_acceptance.js`:
- verifies marker/profile ordering in all four Agent→Room producers;
- verifies the common RoomServer parser's marker, profile-length and ProfileId checks;
- verifies the Public Farm internal opcode reaches the handler using that common parser;
- verifies the Farm ACK still places the 16-byte R188607 extension between PosWeight and the Farm block.

Test source commit (initial): `9275909e8e4d9e5ce82e6c55e072954a595e056c`; class-name correction: `4836e39324e3729b188ece64e86455c2b9ddea0a`.

Final GitHub readback assertions across the modified producer, the other three producers, AgentServer public-farm sender, parser, RoomServer dispatch, Farm handler, Farm ACK serializer, test source and report passed **14/14**. The acceptance test was corrected to use the actual class name `RM_CreatePublicFarmRoom_PlayerInfo` (the source file is `RM_CreatePublicFarmRoom_Player.cs`). This was an in-memory source/readback assertion only. The Node acceptance script has not been executed.

## Verification boundary

- Source edit committed and read back from the active branch.
- No C# Release build or compilation.
- No Node test execution.
- No AgentServer or RoomServer restart.
- No Public Farm create test, Private Farm test, Guild Farm test, or Client acceptance.
- No DB query or mutation.
- User has explicitly shut down Servers; no immediate restart/test is requested.

## Next consolidated test batch

When testing resumes, build and deploy **both AgentServer and RoomServer** from this branch. AgentServer is required for the newly fixed Public Farm internal envelope; RoomServer is required for the common 16-byte R188607 room/Farm ACK extensions.

1. Enter one ordinary Atelier stage (Join_7 / RoomKind398) and verify generic raw888 payloadBytes=81 (the earlier pre-patch sample was 65).
2. Create/enter a Private Farm (RoomKind75) and a Guild Farm (RoomKind76), verifying the RoomServer does not reject the internal profile marker and that SendFarmInfo includes the 16-byte extension before Farm fields.
3. Create a new Public Farm, verifying the previous `Missing Agent->Room profile context marker` rejection is gone, room creation reaches its normal ACK sequence, and SendFarmInfo's Farm block follows the 16-byte extension.
4. Join an already-created Public Farm to validate the separate `RM_PlayerEnterRoom` path.
5. Keep normal race/GoalIn disabled until Atelier MapInfo rows for all seven map numbers are independently confirmed.

No DB migration is required for this profile-envelope fix.
