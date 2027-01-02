# G01 R188607 Atelier — Runtime screenshot, MapNum crosswalk and QuickJoin trace

Date: 2027-01-02
Target Client: R188607
Active branch: `work/r187237-room-inner-opcode-compat`

## 1. User runtime capture

Source: user-uploaded `diagnostics-20270102(1).log` and screenshot `20270102153257.webp`.

Second AgentServer session:
- AgentServer started at `15:31:36.505`, Profile R188607.
- `useCompetitionEvent=34` was reported ClientVisible at `15:32:38.503`.
- `raw2117/logical2125` Schedule ACK was submitted at `15:32:38.579` with 93 payload bytes.
- Decoded row: count=1, rowId=1, Start=`2026-01-01 00:00:00`, string #2=`392,393,394,395,396,397,398,399,400,402`, string #3=`2099-12-31 23:59:59`.
- The same corrected 93-byte payload appeared in subsequent Schedule submissions at `15:32:40.953`, `15:32:41.443`, and `15:32:41.662`.
- `PLAYERCOUNT_REQUEST_HANDLED` at `15:32:41.669` reports all ten Atelier RoomKinds 392–400/402 at Min=1, Max=8.

Runtime conclusion: the current capture confirms that the R188607 raw2117 row is now emitted with the Client-consumed numeric RoomKind CSV in string #2 and EndDate in string #3. The active row ID is 1 and the row contains all ten stage RoomKinds.

## 2. MapNum crosswalk rechecked against the official Client data

Research source: `script/eventchannel/winter2025/atelier_roominfo.txt` (SHA `e4de55a02815115cf80631a8c03d3fd855dd3290`).

| Join entry | RoomKind | MapNum |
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

Server `TryGetR188607AtelierMapNum` matches all ten RoomInfo pairs exactly. In particular, Join_7/8/9 intentionally reuse MapNum 5314; if the three repeated thumbnails on the right side of the supplied screenshot correspond to these entries, the duplication follows the official RoomInfo mapping and should not be changed as a server correction.

This crosswalk proves requested MapNum identity only. It does not prove which Join index corresponds to each visual position in the screenshot, nor does it identify which particular card the user considers incorrect.

## 3. The intentional Join test and disconnect

- The log records `RX/Outer raw=207 logical=63 payloadBytes=18` at `15:33:24.003`.
- Server subsequently sent multiple room-inner / game-state packets; the connection state was `inGame=True`, `room=-524712823`.
- At `15:33:24.995` the log records `TCP_CONNECTION_CLOSED` with `ErrorClosed('An existing connection was forcibly closed by the remote host')`.

The user explicitly states that they clicked into a stage intentionally and expects the connection/game to close during this test. This report therefore does not classify that close as a new Atelier lobby-card regression. The supplied diagnostic does not include the raw207 body, selected RoomKind, requested MapNum, chosen room MapNum, or a RoomServer map-load result, so it cannot yet determine whether the clicked stage's map selection was correct.

## 4. ScheduleInfo evidence boundary

The screenshot displays `15:00 ~ 15:59`, consistent with the reported local test hour. However, `diagnostics-20270102(1).log` does not contain a `NEXT_GAMEINFO_ACK_TX` event or a visible `R188607_NEXT_GAMEINFO` send record. The screenshot alone does not prove which raw381 first DWORD was transmitted. A new R188607-only raw381 payload diagnostic has been added to the Server source so the next capture records the exact Schedule row selector and payload.

## 5. R188607-only diagnostics added (no packet behavior change intended)

### raw381 TX
`ClientConnection.SendAsync(NetPacket)` now emits `NEXT_GAMEINFO_ACK_TX` after write submission for logical raw381/NextGameInfo. It records the first DWORD as `scheduleRowId` and the full logical payload hex.

### raw207 QuickJoin request and room selection
`GameRoomHandle.Handle_RandomEnterRoom` now emits `ATELIER_QUICKJOIN_REQUEST` for R188607 Atelier RoomKinds only, recording:
- requested RoomKind and MapNum;
- the three byte flags and trailing DWORD as neutral fields;
- whether RoomKindInfo and PlayerCount metadata exist, including Channel and Min/Max;
- number of existing rooms for the RoomKind, number matching the requested MapNum, number remaining after existing eligibility filters, and a compact room preview (IDs/MapNum/occupancy/playing state; no room names).

Path outcomes are also logged:
- `ATELIER_QUICKJOIN_SELECTED_ROOM`: the actual selected room's RoomKind and MapNum;
- `ATELIER_QUICKJOIN_NO_MATCH`: whether room auto-creation was submitted when no eligible existing room matched;
- `ATELIER_QUICKJOIN_CREATE_ROOM`: the MapNum actually resolved by the R188607 RoomKind crosswalk when a new room is prepared.

These additions are diagnostics only. Existing RoomKind and MapNum filtering, RoomServer submission, auto-create conditions, and RoomSettings values are not intentionally changed.

## 6. Source verification and current boundary

GitHub readback assertions passed 8/8 for the raw207 parser field order, Atelier-only request trace, candidate counts, no-match/selected/create outcomes, raw381 TX payload trace, and all ten official RoomKind/MapNum pairs.

Commits:
- QuickJoin trace: `4e968d03b566b4144d9a66036e6a384c4618eab7`
- raw381 diagnostic: `bb3e0fc5617e0bba17d771265e4db82aea19421e`
- create-room diagnostic cleanup: `9ec0236ebc5e0b5523e100df09228d9454ddb395`
- source acceptance script: `57f298b59acce62d4012b60193eae77c61c5b1b1`

Not yet performed: C# Release build of these latest diagnostic-only edits, execution of the new JavaScript acceptance file, AgentServer restart after these edits, or a second live Client test. No DB values, RoomKind metadata, MapInfo values, RoomInfo resources, Client binary, or packet behavior were changed in this pass.

## 7. Next discriminator

After building/restarting the current branch, one Atelier Join click is enough. Correlate the same connection:
1. `NEXT_GAMEINFO_ACK_TX scheduleRowId=...` with the Schedule row ID.
2. `ATELIER_QUICKJOIN_REQUEST roomKind=... requestedMapNum=...` with the official crosswalk above.
3. One of `ATELIER_QUICKJOIN_SELECTED_ROOM` (selected existing room MapNum) or `ATELIER_QUICKJOIN_CREATE_ROOM` (created MapNum).

If those three agree with RoomInfo, the remaining visual mismatch is not explained by the QuickJoin server MapNum mapping. Only then should the specific mismatched card be identified and traced to its Client-provided map/title association. Do not seed or change MapInfo from this screenshot alone.


## 8. Second runtime trace — Join_7 QuickJoin map assignment verified (2027-01-02 15:46 local)

Source: user Library `diagnostics-20270102(2).log`, corroborated by the appended copies in `diagnostics-20270102(3).log` and `diagnostics-20270102(4).log`.

Same connection `5d9e1316-000001`:

- `15:46:07.081 NEXT_GAMEINFO_ACK_TX`: raw381 / logical546, `scheduleRowId=1`.
- `15:46:32.632 RX raw207 / logical63`: payloadBytes=18.
- `15:46:32.636 ATELIER_QUICKJOIN_REQUEST`: `roomKind=398`, `requestedMapNum=5314`, flags `2/1/3`, tail=8, `roomKindInfo=1`, Channel=61, PlayerCount=1–8, and zero eligible existing rooms.
- `15:46:32.638 ATELIER_QUICKJOIN_CREATE_ROOM`: `createdMapNum=5314`, Channel=61, Min=1, Max=8.
- `15:46:32.649 ATELIER_QUICKJOIN_NO_MATCH`: no eligible existing room; empty-room creation submission was made.
- The Agent connection subsequently recorded `inGame=True` and room ID `1906928209`. The corresponding raw888 ACK in this old build was `payloadBytes=65` at `15:46:32.767`. The user had already clarified that the deliberate stage click and following close were expected during this test; this is not classified as a lobby-page crash.

RoomInfo crosswalk identifies RoomKind398 as Join_7 → MapNum5314. The request and create-room diagnostic therefore match the official Client's RoomKind/MapNum pair exactly. For this selected stage, AgentServer QuickJoin did not substitute another map and did not select a mismatched existing room: there were no eligible existing rooms, and the created room's MapNum was 5314.

### Why the observed 65-byte raw888 does not invalidate the later ACK patch

The four-zero-DWORD R188607 shared ENTER_ROOM_ACK extension was committed after this runtime sample:
- source commit `3432682d516bda1ab4f3d015782bc05f530008b6` at 2027-01-02 09:15:47Z (16:15:47 Asia/Bangkok), changing `GameRoom_SendRoomInfo.cs`;
- matching Farm serializer change `6348cf4eba3ccbe14b08d61f79ff89e20424cb25` at 09:15:51Z.

The raw888 65-byte sample is from 15:46 Asia/Bangkok, before those commits. It is expected to reflect the old pre-extension build; the post-patch generic RoomKind398 ACK target is 81 bytes. No Release build or live test of that later patch has yet been performed.

## 9. Updated proof boundary and next action

- **Proven for Join_7:** Client raw207 request parsed as RoomKind398 / MapNum5314; Server metadata was present; no existing room qualified; the Server submitted creation using MapNum5314 / Channel61 / PlayerCount1–8; connection state advanced to `inGame=True` with a room ID.
- **Not proven by that log:** completion of RoomServer's room creation/entry handler, Client receipt/acceptance of a valid post-patch raw888, or successful MapInfo loading / goal-time behavior.
- **Next validation is now the already-committed RoomServer ACK extension**, not another QuickJoin map-crosswalk test. After the user chooses to resume testing, build/restart RoomServer from the current branch and enter one ordinary Atelier room. For the same generic room case, check raw888 increases from the old 65 bytes to 81 bytes; correlate RoomServer logs for the room and inner messages. Keep R187237's one-byte legacy tail unchanged.
- Keep Farm Kind75/76 as a subsequent check because `SendFarmInfo` has its own R188607 extension placement before the Farm block. Do not begin a race/GoalIn test before MapInfo rows are independently validated.

No current DB mutation is required by this Join_7 evidence. No new source behavior was changed in this diagnostic analysis.
