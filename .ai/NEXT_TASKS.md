# CURRENT G01 NEXT ACTION — Consolidated Room + Farm entry validation after PRF1 and 16-byte ACK fixes (2027-01-03)

**Controlling instruction:** Treat R188607 Client and game resources as complete/correct. Read Client for business conditions/contracts only. Do not investigate GUI rendering/resource defects or modify Client assets.

## raw461 NEW_ROOM_USER_ACK audit frontier (2027-01-03)

- `GameRoom_SendPlayerInfo.cs` is the RoomServer writer for logical `eServer_NEW_ROOM_USER_ACK` (observed wire raw461/logical1936). The source writer's order was re-read, together with all main create/join/Farm call chains. Normal room create sends Begin ACK → generic Room ACK → player ACK. Existing Room/Farm join sends Begin ACK → generic/Farm ACK → player ACK after adding the player. New Farm create sends Begin ACK → Farm item positions → Farm ACK → player ACK.
- The supplied Client hash remains `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`. Client string `eServer_NEW_ROOM_USER_ACK` is at VA `0x141D72CC8`. `onRecvAddNewClient` string is at VA `0x141F56148`, with its downstream consumer at `0x141653CB0`; this consumes an already-decoded user record and copies it into room-player state. `CTRNetEventHandler::onRecvEnterRoom` at `0x1415EFF30` is likewise a higher-level room callback. Neither function is the raw461 socket-buffer parser.
- The old Join_7 trace in `diagnostics-20270102(2).log`, connection `5d9e1316-000001` / room `1906928209`, sent raw888 payloadBytes=65 at 15:46:32.767 and raw461 payloadBytes=2243 at 15:46:32.771, then submitted several subsequent packets before the Client closed at 15:46:33.455. This is pre-16-byte-ACK-patch evidence; 65 bytes is the old raw888 layout, not a post-fix result. 2243 bytes is one account/sample only, not a universal expected size.
- Proof boundary: no reliable Client data/call edge from the raw461 symbol to a complete field-by-field network parser was identified. The downstream `onRecvAddNewClient` structure is not sufficient to infer wire field widths/order. Do not change `GameRoom_SendPlayerInfo` based on this partial trace. Detailed report: `reports/R188607/G01_R188607_NEW_ROOM_USER_ACK_raw461_ClientConsumer_Trace_2027-01-03.md`, commit `99780d0d77969e9a9d14e15900c7aa254741c13e`.
- Next discriminator: after the already-planned both-server rebuild, first verify raw888 becomes 81 bytes and the Client stays connected through the raw461 ACK and following room initialization. Only if it still closes after the 81-byte raw888 should raw461 parser/field-order tracing resume using that fresh session's exact diagnostics. Do not treat the old 2243-byte sample as a failure by itself.
## Public Farm profile-envelope gap fixed in Source (2027-01-03)

- Static trace found one Agent→Room producer that did not satisfy the required shared `PRF1` parser contract: `AgentServer/AgentServer.Packet.RoomServer/RM_CreatePublicFarmRoom_Player.cs` (new Public Farm create).
- AgentServer `FarmHandle.Handle_CreatePublicFarm` sends that message as `RM_EnterPublicFarm_PlayerInfo_REQ`; RoomServer dispatches it to `FarmHandle.Handle_CreatePublicFarm`, which calls `GameRoomHandle.EnterRoomGetUserInfo`. The shared parser unconditionally requires marker `0x31465250`, a bounded profile string, a supported profile and a match with `RoomServer.Conf.ClientProfileId`. The old Public Farm producer skipped the marker and sent FarmUniqueNum immediately after AvatarLock, so it was rejected before the Farm fields were read.
- Fixed by writing PRF1 and `User.Connection.Profile.ProfileId` after AvatarLock and before FarmUniqueNum. This matches the private-farm producer and leaves the remaining Public Farm fields/order intact.
- The other three producers already carry the marker: `RM_SendPlayerInfo` (normal room create/QuickJoin create), `RM_PlayerEnterRoom` (existing room/Farm entry), and `RM_CreateFarmRoom_PlayerInfo` (Private/Guild Farm create).
- Added `tools/tests/r188607_agent_room_profile_context_acceptance.js` to guard all four producers, shared parser validation, public-farm dispatch, and the Farm ACK extension placement.
- Source commit `d45572c5e0dad572ae33c67417a92ac37d66d877`; test source initial commit `9275909e8e4d9e5ce82e6c55e072954a595e056c`, class-name correction `4836e39324e3729b188ece64e86455c2b9ddea0a`; final report `reports/R188607/G01_R188607_PublicFarm_PRF1_ProfileEnvelope_Fix_2027-01-03.md` commit `6fde2ae77c3cc792eefafddf862576919b1125ff`.
- Final GitHub readback checks passed 14/14, including the corrected class name `RM_CreatePublicFarmRoom_PlayerInfo`. The static acceptance script now contains the AgentServer sender-call assertion. No Node execution, C# build, restart or runtime Farm test.

## Latest runtime result — QuickJoin crosswalk is verified for Join_7

- New readback from `diagnostics-20270102(2).log` (repeated in (3)/(4)) captures one same-connection Join_7 test: `raw207/logical63` → `roomKind=398`, `requestedMapNum=5314`; RoomKindInfo exists with Channel61; PlayerCount is 1–8; no eligible existing room was found; AgentServer submitted empty-room creation with `createdMapNum=5314`; connection then reached `inGame=True`, room ID `1906928209`.
- Official `atelier_roominfo.txt` defines Join_7 / RoomKind398 → MapNum5314. The requested and created map are identical. Do not keep investigating or modify the AgentServer RoomKind→MapNum crosswalk based on this test.
- The raw888 ACK in this test was 65 bytes because the test occurred at 15:46 Bangkok, before the common 16-byte ACK patch was committed at 16:15 Bangkok. The 65-byte observation is pre-patch evidence, not a failed test of the current code. The post-patch expected generic room ACK size is 81 bytes.
- Detailed update: `reports/R188607/G01_Atelier_Runtime_Map_Assignment_and_QuickJoin_Trace_2027-01-02.md` (commit `54db7bbf03a9e1282e8fab09df605e5d7dca50ed`).
- raw1453 TodayGame was also traced to `CTREventChannelRenewalManager` and the separate `CTRRewardItem_MultiViewDlg` model; the resource's Class20001 is Renewal “Lobby”, while Atelier uses the normal EventChannel TeamIndex148 configuration. No direct dependency on TypeID47 Atelier eligibility was found. Keep the malformed TodayGame ACK issue separate; see `reports/R188607/G01_Atelier_Raw1453_TodayGame_Renewal_Manager_Scope_Exclusion_2027-01-03.md` (commit `b2d082be79272997795c569fc4faffff51bcd501`).

## Latest runtime result

- User screenshot shows the Atelier page and ten local stage slots; the user confirms the intentional stage click caused the subsequent game/connection close and does not regard that close as a new lobby-page issue.
- `diagnostics-20270102(1).log` confirms `useCompetitionEvent=34` ClientVisible, and raw2117/logical2125 payload 93 bytes with rowCount1, rowId1, Start `2026-01-01 00:00:00`, string #2 numeric RoomKind CSV `392,393,394,395,396,397,398,399,400,402`, string #3 End `2099-12-31 23:59:59`.
- `PLAYERCOUNT_REQUEST_HANDLED` confirms all ten RoomKinds 392–400/402 with Min=1 / Max=8.
- raw207/logical63 was received at `15:33:24.003`; Server then sent room-inner/game-state packets and was inGame with a room ID before the remote Client closed the connection at `15:33:24.995`. User states this was expected from the deliberate test click; do not misclassify as a lobby crash.
- This diagnostic file has no raw381 payload event, so the displayed `15:00 ~ 15:59` label is consistent with the test time but does not independently prove which row ID was sent in raw381.

## Official RoomKind / MapNum pairs

Rechecked against Research `script/eventchannel/winter2025/atelier_roominfo.txt` (SHA `e4de55a02815115cf80631a8c03d3fd855dd3290`). Server `TryGetR188607AtelierMapNum` matches all ten exactly:

| Join | RoomKind | MapNum |
|---|---:|---:|
| Join_1 | 392 | 5314 |
| Join_2 | 393 | 5315 |
| Join_3 | 394 | 80301 |
| Join_4 | 395 | 80302 |
| Join_5 | 396 | 5316 |
| Join_6 | 397 | 5317 |
| Join_7 | 398 | 5314 |
| Join_8 | 399 | 5314 |
| Join_9 | 400 | 5314 |
| Join_10 | 402 | 5318 |

Join_7/8/9 deliberately reuse MapNum5314. The three similar thumbnails on the right of the user's screenshot may be consistent with this local data; do not change the map crosswalk based on repetition alone.

## New R188607-only diagnostics committed

- `NEXT_GAMEINFO_ACK_TX`: records raw381 logical payload hex and first DWORD `scheduleRowId` after write submission.
- `ATELIER_QUICKJOIN_REQUEST`: logs decoded RoomKind, requested MapNum, three neutral byte flags, tail DWORD, RoomKindInfo Channel, PlayerCount Min/Max, counts of existing rooms / exact MapNum rooms / eligible rooms, and a compact room preview without room names.
- `ATELIER_QUICKJOIN_SELECTED_ROOM`: records the existing room selected and its actual MapNum.
- `ATELIER_QUICKJOIN_NO_MATCH`: records whether no-room fallback creation was submitted.
- `ATELIER_QUICKJOIN_CREATE_ROOM`: records actual MapNum/Channel/Min/Max resolved for the new Atelier room.
- No QuickJoin filter, MapNum crosswalk, room-creation condition, DB value, MapInfo row, or packet behavior was changed. Diagnostics are R188607 Atelier-only.
- Report: `reports/R188607/G01_Atelier_Runtime_Map_Assignment_and_QuickJoin_Trace_2027-01-02.md` (commit `5e80c373775bf509faa740b3c6c599b0a3d45c6a`).
- Source commits: `4e968d03b566b4144d9a66036e6a384c4618eab7`, `bb3e0fc5617e0bba17d771265e4db82aea19421e`, `9ec0236ebc5e0b5523e100df09228d9454ddb395`; acceptance source `57f298b59acce62d4012b60193eae77c61c5b1b1`.
- Focused GitHub source assertions passed 8/8. The acceptance script itself and C# build have not been executed.

## Next actions

1. The user has stopped all Servers. No action is required from the user now; do not ask for another Client test until ready.
2. Before the consolidated validation batch, build/restart **both AgentServer and RoomServer** from this branch. AgentServer now contains the Public Farm PRF1 envelope fix; RoomServer contains the generic/Farm 16-byte R188607 ENTER_ROOM_ACK extensions. The old advice to rebuild RoomServer only applied before the Public Farm AgentServer correction.
3. Enter one ordinary Atelier stage (Join_7 / RoomKind398 is already proven to request MapNum5314 and create MapNum5314). Check generic raw888 payloadBytes=81 (the previous pre-patch sample was 65), RoomServer completion of the room messages, and Client acceptance.
4. Test Private Farm Kind75 and Guild Farm Kind76: confirm the internal PRF1 envelope is accepted and `SendFarmInfo` puts the 16-byte extension before the Farm-specific block.
5. Create a new Public Farm, then join it as a separate case. Confirm the `Missing Agent->Room profile context marker` rejection is gone and the Farm ACK sequence reaches `SendFarmInfo`.
6. Keep normal race/GoalIn disabled until the seven Atelier `tblMapInfo` rows for maps 5314, 5315, 80301, 80302, 5316, 5317 and 5318 are independently confirmed. No map seed or DB mutation follows from the QuickJoin trace.

## Keep separate

- raw2117: Schedule row list; current runtime payload now confirms numeric RoomKind CSV in string #2.
- raw381: Schedule selector/time bounds; new TX diagnostics now make the first DWORD visible.
- raw694: PlayerCount Min/Max; runtime confirms 1–8 for the ten RoomKinds.
- raw207: Join_7/RoomKind398 → requested MapNum5314 → created MapNum5314 is runtime-verified; no Agent crosswalk correction is needed for this sample.
- raw1453 TodayGame is scoped to the EventChannelRenewal manager path; no direct TypeID47 Atelier gate was found. Its malformed ACK remains a separate issue. raw327 PartyUserInfo nested mission/global state, raw1015 ranking search, and raw350 Royal Rumble remain separate.

**No DB mutation or MapInfo seed is justified by the current screenshot/log alone.**

## Out of scope

- GUI/render flags, viewport, Z-order, resource mounting or integrity investigation.
- Client EXE/resource modification or debugger setup.
- Type155, Auction, SeasonPass and unrelated systems.

## Diagnostic clarification — generic Room forwarding labels (2027-01-02)

- Resolved: the `R187237 GuildMatch` prefix came from generic AgentServer RoomServer forwarding logs guarded only by `CurrentAccount.GuildNum > 0`; it did not identify the active profile or prove R187237 dispatch. The three statements now log neutral event names plus actual `Profile.ProfileId` and guild number. See `reports/R188607/G01_RoomServer_Forwarding_Log_Profile_Label_Clarification_2027-01-02.md`.
- Keep current Atelier proof boundary unchanged: AgentServer forwarding submission is not proof of RoomServer handler completion. Obtain RoomServer logs for 15:46:30–15:46:34 and correlate room `1906928209` / inner opcodes 1435, 830, 1480. Do not reopen the unrelated GUI/render investigation or infer GuildMatch from the legacy prefix.


# CURRENT R188607 ROOM-ENTRY FOLLOW-UP — Validate shared ENTER_ROOM_ACK extension (2027-01-02)

The latest source correction targets the common room-entry failure reported by the user: R188607 creates/enters rooms but disconnects/crashes during Farm/Park/general room initialization, while R187237 Client previously entered Farm/Park normally.

## Evidence and committed correction

- R188607 raw888 ENTER_ROOM_ACK parser at Client VA 0x1407942E0 reads an unconditional 16-byte block immediately after PosWeight (0x140794578–0x14079458E), calls helper 0x14190B870, and only then parses RoomKind75/76 Farm-specific data. Helper copies the block to global 0x142A8BC90. Follow-on optional handling requires WORD@0 == 2 and DWORD@+4 != 0; four zero DWORDs are the neutral disabled form.
- Existing RoomServer GameRoom_SendRoomInfo wrote only one byte after PosWeight. The observed RoomKind398 ACK was raw888/logical91, payloadBytes=65; it was missing the 16-byte shared block. Existing SendFarmInfo started Farm-specific data directly after PosWeight, but the R188607 parser expects the common 16 bytes before the Farm block.
- R188607-only fix committed: four zero DWORDs added after PosWeight in GameRoom_SendRoomInfo and SendFarmInfo. Both generic create and join call sites pass the owning recipient's ProtocolProfileId. Farm serializer uses User.ProtocolProfileId. R187237 wire layout remains on its legacy path.
- Source commits: 3432682d516bda1ab4f3d015782bc05f530008b6, 6348cf4eba3ccbe14b08d61f79ff89e20424cb25, 80519100308b402f9c127bfb477de642e68b33e3, 16a2c425c1532d8152f343690b6d5c3a029df8e9, ff07ac137e76551b04773b76ba56e6ce2c0faeb4.
- Acceptance source added: tools/tests/r188607_room_enter_ack_extension_acceptance.js (commit 4c53dd69d1f0cdde31a108aee4f56ccf059f6917); not executed. Detailed report: reports/R188607/G01_R188607_EnterRoomACK_SharedExtension_16Byte_Contract_2027-01-02.md (commit f450d0fa2eae7650489b9c9a1cd5008a6d66fb7e).

## Next consolidated test batch (do not run yet)

1. User has shut down Servers. No immediate restart, build, SQL or Client test is requested; finish the source review first.
2. When the consolidated test is ready, build/restart **both AgentServer and RoomServer** from this branch. AgentServer is needed for the new Public Farm PRF1 envelope; RoomServer is needed for the shared R188607 room/Farm ACK extensions.
3. Normal Atelier Join_7 / RoomKind398: confirm requested/created MapNum5314 remains unchanged, generic raw888 payloadBytes is 81 (pre-patch sample was65), and correlate RoomServer completion with Client entry. Also confirm the Client remains connected through raw461 NEW_ROOM_USER_ACK and the following room initialization; the old 2243-byte raw461 sample is pre-patch and is not a universal length target.
4. Private Farm Kind75 and Guild Farm Kind76: confirm PRF1 envelope accepted, then `SendFarmInfo` sends the four-DWORD extension before Farm-specific data.
5. New Public Farm create: confirm `RM_EnterPublicFarm_PlayerInfo_REQ` reaches `FarmHandle.Handle_CreatePublicFarm`, there is no `Missing Agent->Room profile context marker` rejection, and the same 16-byte extension precedes the Farm block.
6. Join an already-created Public Farm separately to exercise `RM_PlayerEnterRoom` rather than the new-public-farm producer.
7. If raw888 is 81 bytes but the Client still closes after raw461, resume the raw461 parser/field-order trace from that fresh session. Do not alter `GameRoom_SendPlayerInfo` using only the old pre-patch log or the downstream Client `onRecvAddNewClient` consumer.
8. Keep normal race/GoalIn disabled until all seven Atelier `tblMapInfo` rows are independently confirmed. Preserve R187237's legacy one-byte room tail and test compatibility separately.

No Release build, acceptance script execution, RoomServer restart, live Client test, or R187237 regression test has been performed yet.
