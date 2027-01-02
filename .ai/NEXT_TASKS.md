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
