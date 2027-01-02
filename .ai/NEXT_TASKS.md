# CURRENT G01 NEXT ACTION — Correlate Atelier Join MapNum with the selected server room (2027-01-02)

**Controlling instruction:** Treat R188607 Client and game resources as complete/correct. Read Client for business conditions/contracts only. Do not investigate GUI rendering/resource defects or modify Client assets.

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

1. Build AgentServer Release from the latest branch and restart it; no DB changes are needed.
2. Open Atelier and click one stage whose MapNum appears wrong. The intentional disconnect after the click is not the current diagnostic target.
3. Correlate `NEXT_GAMEINFO_ACK_TX scheduleRowId` with `SeasonChannelSchedule row id`; then correlate `ATELIER_QUICKJOIN_REQUEST roomKind/requestedMapNum` with `ATELIER_QUICKJOIN_SELECTED_ROOM selectedMapNum` or `ATELIER_QUICKJOIN_CREATE_ROOM createdMapNum`.
4. If request RoomKind/MapNum matches the official pair and the selected/created room MapNum matches too, the Server crosswalk is not the source of the displayed-map mismatch. Only then identify the specific local Join entry whose title/image association looks wrong; do not invent a DB fix.
5. Do not begin another race/GoalIn test until the missing MapInfo records are checked independently.

## Keep separate

- raw2117: Schedule row list; current runtime payload now confirms numeric RoomKind CSV in string #2.
- raw381: Schedule selector/time bounds; new TX diagnostics now make the first DWORD visible.
- raw694: PlayerCount Min/Max; runtime confirms 1–8 for the ten RoomKinds.
- raw207: one selected-stage QuickJoin request; now instrumented to capture its exact pair and chosen room.
- raw1453 TodayGame, raw327 PartyUserInfo nested mission/global state, raw1015 ranking search, raw350 Royal Rumble remain separate.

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

## Next test

1. Build/restart RoomServer from this branch (the packet serializers are in RoomServer); AgentServer changes are not required for this packet-layout correction.
2. Create one normal room / enter Park under R188607. Confirm raw888 ENTER_ROOM_ACK payloadBytes increases by exactly 16; for the previous RoomKind398 sample expect 65→81. Confirm Client stays connected and reaches the room.
3. Enter Farm Kind75/76. Confirm SendFarmInfo bytes increases by 16 and the Farm parser fields follow the shared extension.
4. Keep R187237 path byte-identical; perform compatibility test separately if available.
5. If still failing, next trace raw461 NEW_ROOM_USER_ACK field lengths/order against GameRoom_SendPlayerInfo; do not blame the unrelated R187237 GuildMatch prefix.

No Release build, acceptance script execution, RoomServer restart, live Client test, or R187237 regression test has been performed yet.
