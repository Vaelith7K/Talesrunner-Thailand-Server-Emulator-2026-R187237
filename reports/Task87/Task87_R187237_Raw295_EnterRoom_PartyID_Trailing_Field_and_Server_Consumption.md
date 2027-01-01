# Task87 — Raw295 GuildMatch enter-room sender: appended PartyID and Server parser gap

## Scope

Trace the Client's direct Raw295 `eServer_ENTER_ROOM_GUILDMATCH_REQ` sender, including its appended manager +0x9450 qword, and compare the exact body with AgentServer and RoomServer parsing.

Client binary SHA-256: `caa4328d361ede1756525f198a17c5834a78d0f9ae6354213b96580fc1f95922`.

## Executive findings

1. One direct Raw295 packet builder was found at `0x1406C31F0`, reached through caller `0x1406C2ED0` from the UI function containing `0x1415123BD`.
2. The builder emits a standalone opcode 295 packet with three Int32 values, a length-prefixed string, and a trailing Int64 copied from Network Manager `+0x9450`.
3. In the observed caller path, the appended qword comes from the same manager slot that MyPartyInfo populates. The caller also obtains the GuildMatch UI model created/updated by the MyPartyInfo callback, so this is a post-MyPartyInfo room/list operation, not the pre-room ACK1991 bootstrap.
4. The first Int32 in this path is sourced from the GuildMatch UI model's `+0x1C` field. The MyPartyInfo callback populates that field from PartyInfo body offset `+0x88`, whose Server serializer value is 1. This first field is therefore 1 in the observed path and must not be casually labeled as the low GuildMatchRoomID.
5. The second Int32 is a caller-provided room-session candidate. The AgentServer handler uses the second field to resolve `Rooms.GetRoom(roomsession)`.
6. The third Int32 is selected from 79, 80, 143, or 144 in the observed sender family.
7. The current AgentServer handler parses the three Int32 fields and password string but leaves the trailing 8-byte PartyID unconsumed. It forwards the first Int32 as a `guildmatchroomid` argument to RoomServer; RoomServer's RM parser reads and discards that final argument. The trailing qword is not validated or consumed by the current Server path.
8. No production source change is made. Whether the trailing qword is an authorization/identity check or redundant Client metadata remains unproven.

## 1. Client sender and branch selection

Caller:
- UI function region: `0x141511C00–0x1415124C4`.
- Calls helper `0x1406C2ED0` at `0x141512419`.
- The helper branches to `0x1406C31F0` for selected mode values.

The caller prepares:
- EDX = `r15d`, loaded from GuildMatch UI model `[rax+0x1C]`.
- R8D = `r12d`, loaded from the caller's `[rbp-0x50]` value.
- R9D = selected value 79, 80, 143, or 144.
- A string object whose source literal in this path is `"4321"`.
- A qword loaded from Network Manager `[manager+0x9450]`.

The helper's branch logic includes the observed 79/80 and 143/144 values. This is a sender family for several selected room-kind/mode cases; do not generalize it to every GuildMatch action.

## 2. Exact Raw295 body

At `0x1406C31F0`:

| Order | Width | Source |
|---|---:|---|
| Opcode | 2 | `0x0127 = 295` |
| Field 1 | 4 | EDX, from GuildMatch UI model `+0x1C` |
| Field 2 | 4 | R8D, from caller `[rbp-0x50]` |
| Field 3 | 4 | R9D, selected 79/80/143/144 |
| String length | 2 | string helper's length prefix |
| String data | variable | caller's string object (observed literal `4321`) |
| PartyID | 8 | caller's stack argument copied from manager `+0x9450` |

The PartyID is explicitly written as an eight-byte scalar at `0x1406C3380–0x1406C338D`.

The packet is submitted through generic Client send helper `0x1406705A0`. This builder writes opcode 295 directly; it is not an inner opcode inside outer 1885.

## 3. Why this is post-MyPartyInfo

MyPartyInfo body reader `0x14074D1B0` reads:
- the qword at PartyInfo struct `+0x30`;
- later Int32 values at `+0x80`, `+0x84`, `+0x88`, and `+0x8C`.

The shared Server serializer `R187237GuildMatchPartyInfoBodySerializer.WriteBody` writes, after guild name:
- Int32 0;
- Int32 `room.ID`;
- Int32 1;
- Int32 0.

Client callback `0x141562410` then:
- stores the PartyInfo qword from `[rsi+0x30]` into manager +0x9450 and the UI model map key;
- writes `[rsi+0x88]` into GuildMatch UI model `+0x1C`;
- writes `[rsi+0x84]` into GuildMatch UI model `+0x20`.

Thus in the current Server serializer:
- UI model +0x1C receives the literal 1;
- UI model +0x20 receives the room session ID;
- manager +0x9450 receives the 64-bit PartyID whose low DWORD is GuildMatchRoomID and high DWORD is 1.

The Raw295 caller reads UI model +0x1C and manager +0x9450, so this sender uses state populated by the MyPartyInfo response. It is not evidence for the earlier ACK1991 pre-room identity.

## 4. AgentServer parser

`AgentServer/AgentServer.Packet/GameRoomHandle.cs`, `Handle_EnterRoomForGuild`, parses:
1. first Int32 into local `guildmatchroomid`;
2. second Int32 into `roomsession`;
3. third Int32 is skipped;
4. Int16 password length;
5. password bytes.

It validates the password length and resolves:
`NormalRoom room = Rooms.GetRoom(roomsession)`.

It then forwards:
`RM_PlayerEnterRoom(currentAccount, pw, room.ID, room.RoomKindID, 0, guildmatchroomid, last)`.

The handler does not read the eight-byte PartyID after the password. The remaining frame bytes are left unread.

The first field's local name `guildmatchroomid` is not enough to establish its actual meaning. In the traced Client path it is sourced from the UI model +0x1C field, which the current MyPartyInfo serializer populates with 1.

## 5. RoomServer parser

`AgentServer/AgentServer.Packet.RoomServer/RM_PlayerEnterRoom.cs` serializes:
- target room ID;
- password;
- RoomKindID;
- FarmUniqueNum;
- the first Raw295 Int32 as the final GuildMatch-related Int32.

`RoomServer/RoomServer.Packet/GameRoomHandle.cs`, `Handle_EnterRoom`, reads:
- room ID;
- password;
- RoomKindID;
- FarmUniqueNum;
- one final Int32, which it discards.

It then calls `Rooms.GetRoom(roomId).EnterRoom(User, pw, last)`.

The RoomServer does not validate the forwarded first field or the original trailing PartyID. The room-entry gate currently checks account room state, password, play state, and other normal room rules.

## 6. Compatibility implications

Established:
- Raw295's Client body contains a trailing Int64 PartyID.
- That qword is sourced from the shared manager +0x9450 state.
- The observed caller is downstream of MyPartyInfo state population.
- AgentServer currently ignores the trailing qword.
- RoomServer currently ignores the forwarded first Int32.

Not established:
- Whether the trailing PartyID is intended as an authorization token, an identity consistency field, or redundant metadata.
- Whether the qword's low DWORD should match the selected room's GuildMatchRoomID or the sender's own CurrentGuildMatchRoomId.
- Whether all Raw295 caller variants use the same fixed string or mode values.
- Whether rejecting mismatched qwords is part of the R187237 contract.

No parser or authorization change is made in this task. Do not add a speculative equality check between the PartyID and target room ID.

## 7. Next investigation

1. Trace the source of caller `[rbp-0x50]` and identify which room/session value it represents.
2. Determine whether the trailing qword matches the sender's own AgentServer `CurrentGuildMatchRoomId` or the target room's `GuildMatchRoomID`.
3. Trace the Raw295 success/error response path and determine whether the Client depends on the Server validating the qword.
4. Only then decide whether to consume and validate the trailing PartyID in `Handle_EnterRoomForGuild`.

## Verification and limits

- Re-disassembled `0x1406C2ED0`, `0x1406C31F0`, the caller region, MyPartyInfo parser `0x14074D1B0`, and callback `0x141562410`.
- Confirmed only one direct immediate Raw295 builder in the full disassembly scan.
- Read the exact AgentServer and RoomServer parser/forwarding code.
- Static analysis only; no C# build, full acceptance suite, or live Client test is claimed.
