# R188607 G01 — ROOM_LIST request/ACK contract (2027-01-02)

## Scope

This note covers only the Client's room-list data contract and the matching AgentServer endpoint. It does not treat ROOM_LIST as the Atelier card-eligibility source unless a captured request proves that its RoomKind belongs to Atelier.

## Request path

- R188607 opcode table: raw request 1015 maps to logical \`eServer_ROOM_LIST_REQ\` (1513).
- AgentServer dispatches logical 1513 to \`GameRoomHandle.Handle_GetRoomList\`.
- The active handler reads, in order:
  1. Int32 \`roomkindid\`;
  2. Int32 reserved/ignored field;
  3. Int32 \`page\`;
  4. BYTE \`getCount\`.
- The handler obtains candidates only from \`Rooms.RoomList\`, filtered by exact \`room.RoomKindID == roomkindid\`.
- RoomKind 79 has an additional guild-identity/rival-guild filter. No corresponding Atelier-specific exclusion is present in this path.
- The response is \`GameRoom_GetRoomList\`; it is a room-browser result, not the SelectMode QuickJoin request. Atelier QuickJoin is a separate raw207 path.

The Jan 2 trace shows raw1015 in the EventChannel-open time window but does not include its request body. Therefore that trace alone does **not** establish that the requested RoomKind was one of 392–400/402.

## ACK receive contract

- R188607 opcode table: raw ACK 991 maps to logical \`eServer_ROOM_LIST_ACK\` (436).
- The Client receive dispatch case for raw991 reaches the RoomList ACK parsing path at \`0x1406D5B28\`.
- Header reads are three Int32 fields followed by a BYTE row count, matching the Server header order:
  \`roomkindid, maxPage, page, rowCount\`.
- For row type BYTE 0, the Client calls row parser \`0x140762BA0\`.

### Type-0 row layout

The parser at \`0x140762BA0\` consumes:
1. Int32 room ID;
2. UInt16-length name string;
3. UInt16-length auxiliary string;
4. BYTE open/password-availability flag;
5. BYTE player count;
6. BYTE slot count;
7. BYTE in-progress/availability flag;
8. BYTE step-on flag;
9. BYTE item-mode field;
10. Int32 map number;
11. Int32 item type;
12. BYTE team flag;
13. BYTE flag;
14. BYTE flag;
15. BYTE GM-item flag;
16. three BYTE metadata fields;
17. Int32 metadata field (Server writes 6);
18. Int32 metadata field (Server writes -1);
19. BYTE buff-present flag;
20. Int32 buff type;
21. Int32 item number.

Field names above distinguish fields by their Client use/width; the exact business meaning of all reserved flags and the two metadata integers is not assigned here.

### Server serializer comparison

The current \`GameRoom_GetRoomList\` writer sends:
- the same four-field header;
- row type BYTE 0;
- Int32 ID;
- two UInt16-length-prefixed strings;
- password/player/slot/playing/step/item/map/team/GM/buff/item fields in the same widths and order listed above.

The packet writer's default NetPacket path is little-endian; booleans and bytes are one byte, Int32 values are four bytes, and the string writer uses a 16-bit length prefix. The current Server type-0 record therefore matches the Client row parser's field-width/order contract. No speculative serializer rewrite is justified.

## What this proves / does not prove

Proven:
- ROOM_LIST is keyed by the RoomKind supplied by the request.
- Server candidates come from currently open in-memory \`Rooms.RoomList\` entries, not directly from the Atelier schedule/config rows.
- The current Server type-0 room-list header and row serialization aligns structurally with the R188607 Client receive parser.
- The request is separate from raw207 QuickJoin.

Not proven:
- The actual RoomKind carried by the Jan 2 raw1015 request, because that request body was not present in the supplied diagnostic excerpt.
- That ROOM_LIST controls visibility of the ten Atelier SelectMode entries. The complete Client local RoomInfo rows already map those entries to RoomKinds392–400/402; no evidence yet shows a raw1015 response is a prerequisite for those controls.
- That the room-list rows are non-empty for Atelier. That depends on active RoomServer rooms, not just RoomKind metadata or PlayerCount configuration.

## Targeted R188607 diagnostics added

Without changing packet behavior:
- \`GameRoomHandle.Handle_GetRoomList\` now logs the decoded request fields and candidate count as \`ROOM_LIST_REQUEST\`, R188607 profile only. It includes a compact preview of candidate room ID, RoomKind, MapNum, PlayerCount/SlotCount and in-progress state; it omits room names.
- \`ClientConnection.SendAsync(NetPacket)\` now logs the exact logical payload and resolved raw opcode for \`eServer_ROOM_LIST_ACK\` as \`ROOM_LIST_ACK_TX\`, R188607 only, after Tcp.Write submission.

These diagnostics let the next runtime capture distinguish a generic lobby ROOM_LIST request from a RoomKind392–400/402 query and verify the exact ACK body. TX submission remains distinct from remote Client receipt/acceptance.

## Changes and verification boundary

Changed:
- \`AgentServer/AgentServer.Packet/GameRoomHandle.cs\`
- \`AgentServer/AgentServer.Network.Connection/ClientConnection.cs\`

Readback source checks: 10/10 confirmed for request field parsing, exact RoomKind filter, existing GuildMatch filter, R188607 request diagnostic fields, ACK header/type-0 row order, password/player/slot/playing/step fields, and post-Tcp.Write payload trace.

No packet field/order, DB row, RoomKind metadata, Client binary, or resource was changed. No C# Release build, deployed AgentServer restart, or live Client retest is claimed.

## Next step

After the AgentServer build containing these two diagnostics is running, capture one EventChannel-open interval. Use the same connection ID to compare:
- \`ROOM_LIST_REQUEST roomKind=...\`;
- \`ROOM_LIST_ACK_TX logical=436 raw=991 payloadHex=...\`;
- existing PartyUserInfo/SeasonChannelSchedule/PlayerCount traces.

Only investigate this RoomList path further when the request's RoomKind is actually an Atelier stage kind. Otherwise keep it separate from the main Atelier card-eligibility investigation.
