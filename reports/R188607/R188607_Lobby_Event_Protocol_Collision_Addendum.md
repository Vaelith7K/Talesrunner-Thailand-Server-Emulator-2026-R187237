# R188607 Lobby Event / Auction Protocol Collision Addendum

- Target Client: R188607, SHA-256 `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`
- Branch: `work/r187237-room-inner-opcode-compat`
- Date: 2026-12-13
- Scope: additional binary disassembly and exact RX identity-fallback collision checks.
- Static analysis only. No production code, SQL or runtime setting changed. No Release build or live Client test performed.

## 1. Exact identity-fallback collisions

The full relevant R188607 opcode table was compared with the legacy Server Opcodes enum and ClientConnection fallback. The EventChannelRenewal and direct Auction System names do not have dedicated entries in the R188607 name-matched table. The RX resolver returns the original raw value when no mapping is found.

| R188607 raw | Client request name | Existing logical enum at same number | Consequence if raw passes through unchanged |
|---:|---|---|---|
| 799 | EVENT_CHANNEL_SCHEDULE_REWARD_GET_USER_INFO_REQ | GET_AVATAR_ITEM_LIST_REQ | ClientConnection has a GET_AVATAR_ITEM_LIST_REQ dispatch case; unrelated avatar-list handling |
| 1227 | EVENT_CHANNEL_GET_TEAM_LUCKYBAG_REQ | TALESKNIGHT_ADVENTURE_RESULT_ACK | Collides with an ACK enum, not a matching inbound request handler; falls through toward default handling |
| 1696 | AUCTION_REGISTER_ITEM_CHECK | STORAGE_USER_COUNT_REQ | PackedAckMap handles this key and sends StorageUserCountAck; unrelated response |
| 1811 | EVENT_CHANNEL_GET_USER_POINT_REQ | CHANNEL_INFO_REQ | ClientConnection dispatches to LobbyHandle.Handle_GetOfficialCompetitionOpenTime; unrelated response |
| 2170 | TR_Auction_PROTOCOL | THANK_OFFERING_PROTOCOL | Thank Offering parser reads an Int32 subcommand and advances another four bytes; incompatible with the observed four-byte TR Auction request body |

The current R188607 table maps the same legacy logical values from other Client raw numbers:

| R188607 raw mapped to legacy logical | Logical value / legacy enum |
|---:|---|
| 1081 | 799 / GET_AVATAR_ITEM_LIST_REQ |
| 1282 | 1227 / TALESKNIGHT_ADVENTURE_RESULT_ACK |
| 98 | 1696 / STORAGE_USER_COUNT_REQ |
| 1463 | 1811 / CHANNEL_INFO_REQ |
| 2162 | 2170 / THANK_OFFERING_PROTOCOL |

These are not mappings for the new Client raw values in the first table. They show why a new R188607 packet must be intercepted by its raw wire value before legacy logical dispatch. Preserve the existing legacy mappings and behavior.

## 2. Disassembled TR Auction request construction

Read-only disassembly of the exact R188607 executable establishes:

- CNetClientManager::request_AuctionRegist, function entry VA `0x140170d20`: constructs outer opcode `0x087A` (decimal 2170), writes nested four-byte protocol value `10`, sets body length to four bytes, and sends. No additional request fields are written in this routine.
- The request_Auction_AttendanceResult construction branch at VA `0x14016ffc9`: constructs the same outer opcode `0x087A`, writes nested protocol value `6`, sets body length to four bytes, and sends.
- The binary contains method-name strings for request_AuctionJoin, request_AuctionUnRegist and request_Auction_GetRewareded, but their complete packet bodies and nested values have not yet been disassembled. Do not infer them from the two observed routines.

The direct Auction System UI loader path at VA `0x140c89470` references `gui/lobby/Auction/AuctionMain.gui` and initializes the Auction UI object. This is distinct from the EventChannelRenewal Auction class family and from the TR Auction nested protocol.

## 3. Remaining unknowns

- EventChannelRenewal UI first-open callback and first request/ACK are not yet identified.
- The referenced `script/EventChannelRenewal/Main/EventChannelRenewalUI.data` script resource is not available as a separate Library file, so the UI callback cannot yet be traced from its asset source.
- TR Auction Join / UnRegist / GetRewarded body layouts remain unverified.
- Direct Auction System request serializers and ACK parsers remain unverified. Do not merge their opcodes with the TR Auction nested protocol.
- No runtime capture confirms which EventChannelRenewal request is sent first when the Client opens the page.

## 4. Implementation guardrails

1. Do not rely on identity fallback for any new EventChannelRenewal or Auction packet.
2. Add R188607-specific raw interception before the legacy logical switch, and preserve R187237 behavior.
3. Do not change the existing raw 98→logical 1696, raw 1081→logical 799, raw 1282→logical 1227, raw 1463→logical 1811, or raw 2162→logical 2170 mappings.
4. Do not create empty success ACKs or infer request bodies from opcode names.
5. Finish the EventChannelRenewal first-open request/ACK trace before implementing the Event page bootstrap.
6. Keep direct Auction System, TR Auction nested protocol, Nickname Auction, Lobby Quest, Quest Event, Competition Event, Talesbook and MyRoom as separate systems.

## 5. Verification status

| Check | Result |
|---|---|
| Raw 799 identity collision | Confirmed: GET_AVATAR_ITEM_LIST_REQ dispatch case |
| Raw 1227 identity collision | Confirmed: ACK enum collision; no matching request handler identified |
| Raw 1696 identity collision | Confirmed: STORAGE_USER_COUNT_REQ PackedAckMap response |
| Raw 1811 identity collision | Confirmed: CHANNEL_INFO_REQ dedicated dispatch |
| Raw 2170 identity collision | Confirmed: THANK_OFFERING_PROTOCOL parser mismatch |
| TR Auction Register | Disassembled: outer 2170, nested 10, body length 4 |
| TR Auction AttendanceResult | Disassembled branch: outer 2170, nested 6, body length 4 |
| Direct Auction System GUI loader | Observed at VA `0x140c89470` |
| EventChannelRenewal first-open flow | Unknown |
| Direct Auction System request/ACK body layouts | Unknown |
| Release build / live Client test | Not performed |
