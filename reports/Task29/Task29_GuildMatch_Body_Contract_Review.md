# Task29 — Guild Match Body Contract Review (R188181 / R187237)

## Scope

This task intentionally does not investigate or remap wire opcode numbers. It records only request/response body evidence relevant to getting a Guild Match member into their own waiting room. Friendly Match and Guild War remain separate client modes; the supplied capture contains both but does not annotate which user action corresponds to each encrypted packet sequence.

## 1. Confirmed R187237 MAKE_ROOM request reader

Source: `AgentServer/AgentServer.Packet/GameRoomHandle.cs`, method `ReadCreateRoomRequest(PacketReader)`.

The current reader consumes the body in this order:

| Order | Body field | Width / encoding | Evidence |
|---|---|---|---|
| 1–3 | Three leading values | 3 × int32 (12 bytes), currently skipped | `reader.Offset += 12` |
| 4 | Map number | int32 little-endian | `ReadLEInt32()` |
| 5 | Room name | uint16 little-endian byte length + that many Big5 bytes | `ReadCreateRoomString` |
| 6 | Auxiliary string | uint16 little-endian byte length + Big5 bytes | same reader; kept separate even when empty |
| 7 | Password | uint16 little-endian byte length + Big5 bytes | same reader |
| 8 | Room kind | int32 little-endian | `ReadLEInt32()` |
| 9 | Reserved/unknown value | int32 little-endian, consumed but not interpreted | `ReadLEInt32()` |
| 10 | Team setting | int32 little-endian | `ReadLEInt32()` |
| 11 | Item setting | 1 byte | `ReadByte()` |
| 12–13 | Option/reserved bytes | 2 bytes | two `ReadByte()` calls |
| 14 | Step-on setting | 1 byte boolean | `ReadBoolean()` |

The first three values and the reserved/option bytes are not assigned semantic names here because the current source does not establish their meanings. The reader enforces minimum header/options lengths and validates each length-prefixed string against remaining bytes.

The current parser's inline note attributes the request layout to the R188181 client-side writer inspection: four int32 values in total before/around the strings, three ushort-length strings (name, auxiliary, password), then kind/options. This is source commentary in the active branch; the uploaded executable has not yet been independently disassembled far enough in this task to certify each client writer instruction.

For Guild Match room creation, the handler requires a valid guild identity when room kind is 79, validates that the room kind exists, then creates a normal room and sends the normal room-entry response sequence. It does not require guild leader/master status in this path.

## 2. Successful room-creation response sequence in R187237

Source: `RoomServer/RoomServer.Packet/GameRoomHandle.cs`, `Handle_CreateGameRoom`.

The successful sequence is:

1. `GameRoom_GoodsInfo`
2. `GameRoom_EnterRoomOK`
3. `GameRoom_SendRoomInfo`
4. `GameRoom_SendPlayerInfo`
5. `GameRoom_GetRoomMaster`
6. `GameRoom_UnknownResponse`
7. `GameRoom_ChangeMap_FF0906`

The current serializers have been adjusted based on prior client-side parsing/overpop observations. In particular, `GameRoom_SendRoomInfo` writes the room maximum-player count as a byte, item type as a byte, then map, a flag byte, time, position weight, and a trailing byte; it may append a zero count for the listed low room-kind range. It intentionally does not append `last`. `GameRoom_SendPlayerInfo` likewise intentionally omits `last` and uses the packed R187237 layout documented in its comments. These are existing active-branch decisions, not a new change made by Task29.

This response chain is the relevant path to validate for the user's priority: each guild member independently creates and enters a new waiting room. The invite/matching flows are outside this first-entry gate.

## 3. GET_PARTY_ID ACK — legacy serializer versus current serializer

Source 2021:
- `AgentServer/AgentServer.Packet.Send/GameRoom_JoinGuildMatch.cs`
- `RoomServer/RoomServer.Packet.Send/GameRoom_JoinGuildMatch.cs`

Both legacy serializers write:
- `Rooms.GuildMatchRoomID`: int32
- constant `1`: int32
- `last`: 1 byte

Thus the legacy serialized body after its packet-type prefix is 9 bytes.

Current R187237:
- `AgentServer/AgentServer.Packet.Send/GameRoom_JoinGuildMatch.cs`
- `RoomServer/RoomServer.Packet.Send/GameRoom_JoinGuildMatch.cs`

Both current serializers write only:
- `Rooms.GuildMatchRoomID`: int32
- constant `1`: int32

They explicitly discard `last`, so the current body is 8 bytes. This is a real legacy/current body difference. It is **not** changed in this task because the R188181 client-side ACK reader for this message has not yet been independently proven. Do not blindly restore the legacy trailing byte.

## 4. GET_GUILD_INFO ACK — do not substitute generic GuildInfo ACK

The R188181 executable contains strings for:
- `CTRGuildMatchLobbyUI::showDialog requestGuildMatchGetGuildInfo`
- `CTRNetEventHandler::onRecvGuildMatchGetGuildInfo`
- `CTRNetEventHandler::onRecvGuildMatchGetGuildInfoFailed`
- `eServer_GUILDMATCH_GET_GUILD_INFO_ACK onRecvGuildMatchGetGuildInfo (%d)(%d)`
- `eServer_GUILDMATCH_GET_GUILD_INFO_ACK _showPopup_winAreaMsg (%d)(%d)`

These prove that the client has success/failure callbacks and logs two integer-formatted values. They do **not** prove field widths, byte order, semantic names, accepted values, or the exact success/failure body length.

Source 2021's `GuildInFoACK` is a general guild-operation response with a large guild-information structure. There is no evidence in the inspected Guild Match source that this generic serializer is the response body for the Guild Match lobby's `GET_GUILD_INFO` request. Reusing it would be speculative and is explicitly not recommended.

Current R187237 `GuildMatchR187237Handle.Handle_GetGuildInfoRequest` suppresses the ACK because the success/failure body contract is unverified. Keep that safety gate until the R188181 callback's actual reader is established.

## 5. Capture status

The supplied R188181 dual-mode capture is encrypted at the application layer. Its TCP stream must be reassembled before frame parsing; individual TCP segments are not individual game packets. The capture therefore cannot currently validate inner body fields or values. No Friendly-versus-War packet attribution is made from port numbers or timing alone.

## 6. Decisions

- Keep the current MAKE_ROOM parser and the independent-room creation path unchanged in this task.
- Do not reuse generic `GuildInFoACK` for Guild Match.
- Do not change the current 8-byte GET_PARTY_ID ACK until the R188181 ACK reader is proven.
- The next decisive evidence is the R188181 client-side deserialization path for Guild Match GET_GUILD_INFO success/failure and GET_PARTY_ID success/failure, followed by exact field offsets/types and valid enum values.
- Once those readers are proven, compare each serializer byte-for-byte and only then make a targeted body change.

## Sources inspected

- Active R187237: `AgentServer/AgentServer.Packet/GameRoomHandle.cs`
- Active R187237: `AgentServer/AgentServer.Packet/GuildMatchR187237Handle.cs`
- Active R187237: `RoomServer/RoomServer.Packet/GameRoomHandle.cs`
- Active R187237: `RoomServer/RoomServer.Packet.Send/GameRoom_SendRoomInfo.cs`
- Active R187237: `RoomServer/RoomServer.Packet.Send/GameRoom_SendPlayerInfo.cs`
- Active R187237: both `GameRoom_JoinGuildMatch.cs` serializers
- Source 2021: both `GameRoom_JoinGuildMatch.cs` serializers
- Source 2021: `AgentServer/AgentServer.Packet.Send/GuildInFoACK.cs`
- Source 2021: `RoomServer/RoomServer.Packet.Send/GameRoom_EnterRoomOK.cs`, `GameRoom_GoodsInfo.cs`, `GameRoom_SendRoomInfo.cs`, `GameRoom_SendPlayerInfo.cs`
- Supplied local executable: `trgame(2).exe` (R188181)
- Supplied local capture: `R188181_test_click(1).pcapng`
