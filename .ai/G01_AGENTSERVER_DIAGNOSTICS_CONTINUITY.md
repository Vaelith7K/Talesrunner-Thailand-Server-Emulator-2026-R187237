# G01 AgentServer Diagnostic Continuity — 2026-12-31

Active target: R188607. Scope remains G01 Lobby Event / 2025 Atelier.

The AgentServer source is being strengthened so diagnostic evidence does not depend on the interactive Console:
- Daily UTF-8 files under `log/R188607`, 8 MiB max per active file, four rolling archives, flush-to-disk.
- LocalAppData fallback: `%LOCALAPPDATA%/TRServer/AgentServer/log/R188607`.
- R188607 startup marker: `AGENTSERVER_START`.
- Per-login TypeID47 ServerSetting source/state/value: `TYPE47_SETTING_LOGIN`.
- PlayerCount handler/cache snapshot: `PLAYERCOUNT_REQUEST_HANDLED`, including RoomKinds392–400/402.
- Durable packet TX markers remain `SERVERSETTING_TX_SUBMITTED` and `TX_SUBMITTED`.
- TCP command failures and connection closes: `TCP_COMMAND_FAILED`, `TCP_CONNECTION_CLOSED`.
- TCP write sender is captured once as `_self = Self` in the constructor; all four send paths must use `_self`, never resolve `Self` from asynchronous send methods.
- Synchronous send exceptions: `TX_EXCEPTION`.

Important proof limit: `TX_SUBMITTED` means the write command was handed to the Akka TCP actor. It does not prove socket delivery or Client parsing. `TCP_COMMAND_FAILED` is positive evidence of an Akka write-command rejection; absence of it is not delivery proof.

After each AgentServer deployment, inspect the daily diagnostics file and correlate the same ConnectionId across startup/login, ServerSetting, PlayerCount and TX events. No Client rebuild or DB mutation is part of this diagnostic test.

Latest live capture (2026-12-31 20:48–20:49 local): `useCompetitionEvent=34` was ClientVisible from DatabaseRow; schedule ACK logical2125/raw2117 was queued; PlayerCount request reached its handler with cacheCount=45 and Atelier RoomKinds392–400/402 all cached as 1–8. The capture also exposed two `TX_EXCEPTION` events from resolving `Self` outside ActorContext; fixed in the follow-up source commit.

Runtime verification completed by the user: the appended 20:54–20:55 session is confirmed to be from the latest AgentServer source commit available at test time (`1ed6e76`, with test-only update `07fdd0c`). The later `c614ac8` commit series modified documentation only and did not change AgentServer source or the tested binary.

Detailed report: `reports/R188607/G01_AgentServer_Diagnostics_Resilience_2026-12-31.md`.
Acceptance: `tools/tests/r188607_agentserver_durable_diagnostics_acceptance.js`.

Appended capture, same physical log file — 2026-12-31 20:54–20:55 (local time):
- A second `AGENTSERVER_START` appeared at 20:54:26 with Profile R188607 and the same base directory. It created a new connection/session identity.
- `TYPE47_SETTING_LOGIN` again showed `useCompetitionEvent=34`, ClientVisible, DatabaseRow, `fdOnlyServerSetting=False`, 690 client-visible settings.
- `SERVERSETTING_TX_SUBMITTED` logical1200/raw193, `TX_SUBMITTED` schedule logical2125/raw2117, and PlayerCount logical1624/raw694 were recorded again. `PLAYERCOUNT_REQUEST_HANDLED` again showed cacheCount=45 and all Atelier RoomKinds392–400/402 at Min=1, Max=8.
- The user confirms this appended second session was produced by the latest AgentServer commit available at test time: source fix `1ed6e76` (followed by test-only commit `07fdd0c`). No `TX_EXCEPTION` appears in this session, confirming the ActorContext send exception is resolved in the tested AgentServer. Later `c614ac8` documentation commits occurred after the capture and did not change AgentServer source or the tested binary.
- At 20:55:35 the peer closed connection `554c4fd1-000001`: `TCP_CONNECTION_CLOSED ... ErrorClosed('An existing connection was forcibly closed by the remote host')`. This is a peer-side connection reset/close notification, not a logged `TCP_COMMAND_FAILED`. There is no `TCP_COMMAND_FAILED` event in the appended capture. Investigate why the Client/peer closes after these responses; do not conflate this with the resolved ActorContext exception.

## Peer-close packet-history instrumentation — 2026-12-31

The old capture only stated that the peer reset the socket; it did not preserve the packets immediately preceding the close. To distinguish a Client-side parser/exit after a particular ACK from an unrelated peer disconnect, AgentServer now keeps a bounded, in-memory packet metadata history per R188607 connection.

Source commits: initial ring instrumentation `585faf69ef6d3cf971b0165fe891ada9ceb27a82`; semantic/frame-length refinement `9a330f31e464406b5748c077f948ff2d54730b02`; raw-send opcode declaration fix `2e7142737501d74f37a7c88962bd5347706be64e`; packet-entry timestamp `9fbd16c0a547a1ecd87f352289d3f383332acc6e`.
Acceptance updates: `8e24a0303d44221f32ed2d0c4d7c77bf656d8877`, `e562889a45da4487287bd31e0ead090147f1bff0`, `55eab1801e9e9c17b4e37e9bb9b4b1728db6c03d`, and timestamp assertion `ffb2171566071d0185484938295afe0b7340906c`.

- Ring size: last 24 packet events per connection.
- RX captures raw wire opcode, resolved logical opcode, map result, payload/frame byte counts, and login/in-game/room/userNum state.
- `TX_SUBMITTED` captures the same metadata for NetPacket, raw NetPacket, byte-array outer packets, and RoomInner paths. It means only that the write command was handed to the Akka TCP actor, not that socket delivery or Client parsing succeeded.
- `TCP_CONNECTION_CLOSED` and `TCP_COMMAND_FAILED` now include the bounded packet-history snapshot; the close event also includes userNum/login/inGame/room state.
- No new packet payload bytes, credentials, or item contents are added to the packet-history snapshot. Each entry now includes a local millisecond timestamp to compare RX/TX order with surrounding durable events. The older explicit selected-ACK payload hex traces remain unchanged.
- Entries are held in memory and written only when a TCP failure/close snapshot is emitted; no per-packet disk write is added.

Validation boundary: source transformations were anchor-checked; all five tracking routes, a 24-entry bound, RX original-frame-length propagation, and both close/failure snapshot fields are present. The raw NetPacket path now resolves its opcode locally before recording. TX history is labeled `TX_SUBMITTED` to retain the distinction between Akka command submission and socket delivery. The repository acceptance script executed in a V8 harness with mocked read-only GitHub source reads and passed 43 checks, including the packet-entry millisecond timestamp assertion. This is source-level acceptance, not a Windows C# Release build or Client/socket runtime test; no deployment or new runtime capture has occurred.

Next test: build AgentServer from the latest branch HEAD, deploy/restart it, enter with R188607, open Event Channel / 2025 Atelier, and supply the appended daily diagnostics file after reproducing the close. The `recentPackets=[...]` field should show the final RX/TX sequence. Do not change DB or Client binaries for this instrumentation-only test.

### What the older capture establishes about repeated ACKs
The Library capture `diagnostics-20261231(1).log` contains five `logical=2125 raw=2117` schedule ACK submissions and five `logical=1624 raw=694` PlayerCount ACK submissions in each of the two sessions. It contains only one `PLAYERCOUNT_REQUEST_HANDLED` record per session, at 20:49:20.105 and 20:55:23.109 respectively. Source review of `CompetitionEventHandle.cs` confirms these ACK types can be sent from several independent paths: the two mutually exclusive PartyJoin branches, the R188607 PartyUserInfo branch (plus a separate legacy branch), the already-joined login path, and the dedicated PlayerCount/Schedule request handlers. Thus ACK counts alone do not prove a retry loop or one malformed response; the new timestamped RX history is needed to attribute each response to its triggering request.

## Confirmed R188607 GameOptionSet ACK opcode mismatch and correction — 2026-12-31

New runtime source: user-uploaded `diagnostics-20261231(2).log`, latest connection `51bd688b-000001`, session `437191136`.

### Runtime sequence and lifecycle
User clarification (2026-12-31): the Client sends GameOptionSet when the user clicks the in-client Exit Game command. This is an exit-time Game Option save/ack path, not a request generated by opening the Event page.

- 22:17:11.700 RX raw 1423 -> logical 429, payloadBytes=678, frameBytes=687.
- 22:17:11.710 TX submitted raw 1549 / logical 803, payloadBytes=2, frameBytes=12.
- 22:17:11.712 RX raw 2301 -> logical 2306, payloadBytes=51.
- 22:17:11.715 TCP_CONNECTION_CLOSED with `Akka.IO.Tcp+PeerClosed`; user confirmed they manually closed Connect.

Interpretation: the bad ACK is an exit-flow protocol correction. It cannot be used as the cause or the initial trigger of the Event page being blank, since this GameOptionSet request is sent on Exit Game. The intentional manual close is not a failure symptom. Keep both facts out of the Event-page root-cause chain.

### Exact source mismatch
- R188607 opcode table: raw 1423 / logical 429 = `eServer_GAME_OPTION_SET_REQ`.
- R188607 opcode table: raw 738 / logical 52 = `eServer_GAME_OPTION_SET_ACK`.
- R188607 opcode table: raw 1549 / logical 803 = `eServer_WEDDING_DIVORCE_REQ`.
- `Opcodes.cs`: logical 52 is `eServer_GAME_OPTION_SET_ACK`; logical 803 is `eServer_WEDDING_DIVORCE_REQ`.
- `LobbyHandle.Handle_SetGameOption()` large-payload branch previously emitted `new PackedEmptyAck(803, last, 0, writeLast:false)`, based on the old R187237 wire contract.
- `ClientConnection.SendAsync(NetPacket)` applies `Profile.Tx.Resolve(logicalOpcode,...)`, so logical 803 became raw 1549 exactly as the capture records.

This is a proven protocol mismatch in the response to the actual GameOptionSet request. User clarification (2026-12-31): the user manually closed Connect after this capture. Therefore the `PeerClosed` line is an expected user-initiated close, not a failure symptom. Do not use it as evidence that the ACK caused a disconnect, or as evidence about why the Event page is blank. The capture establishes the RX/TX order and the opcode mismatch only; it establishes no causal relationship between the ACK and connection closure or Event UI behavior.

### Source correction
Commit `93d1d12e638f2d8869faf0093041301aeef53751`:
- R188607 uses `(ushort)Opcodes.eServer_GAME_OPTION_SET_ACK` (logical 52 -> raw 738).
- Other profiles retain legacy 803.
- Existing PackedEmptyAck payload shape is unchanged.
- No DB or Client binary change.

Acceptance:
- Test file `tools/tests/r188607_game_option_set_ack_contract.js`.
- Test commit `b6f45a164acc2c89d5fdf18745e1ccb4c276eec7`.
- Manual workflow integration commit `614923bc0ff2f675ba2737145d1f12eb0cd61d59`.
- V8 harness using mocked, read-only GitHub source reads: 13/13 checks passed. This is source-level acceptance only, not a C# build or runtime test.

Detailed report: `reports/R188607/G01_GameOptionSet_ACK_Raw738_Logical52_Correction_2026-12-31.md`.

### Next action — separate the two test paths
1. Event-page investigation: build/deploy AgentServer from latest branch HEAD, log in with R188607, open Event Channel / 2025 Atelier, and capture the RX/TX sequence while the page is being opened and displayed. The relevant evidence is the request/response traffic before the user presses Exit Game; do not use the exit-time GameOptionSet ACK as the Event-page trigger.
2. GameOptionSet ACK verification: only after observing/capturing the Event page, use the Client's in-game Exit Game command. The diagnostics should show `TX_SUBMITTED logical=52 raw=738 map=True payloadBytes=2 frameBytes=12`. User-initiated Exit Game and manual Connect close are expected lifecycle actions, not failures.
3. Send the full diagnostic file and state whether the Event page was blank or displayed. Do not mutate DB or rebuild Client for this test.


## Latest R188607 Event-page capture — 2026-12-31 23:31–23:32

Uploaded file: `diagnostics-20261231(3).log`; connection `a49ce5b0-000001`, session `-1641873116`.

- TypeID47 remains `useCompetitionEvent=34`, ClientVisible / DatabaseRow; ServerSetting logical1200 → raw193 submitted.
- Retained packet tail begins 23:32:34.797 and contains:
  - ROOM_LIST_REQ raw1015/logical1513 → ROOM_LIST_ACK raw991/logical436.
  - COMPETITION_EVENT_PARTY_USER_INFO_REQ raw957/logical65 → ACK raw327/logical358, followed by PlayerCount ACK raw694/logical1624 and Schedule ACK raw2117/logical2125.
  - COMPETITION_EVENT_PARTY_INFO_REQ raw1280/logical598 → ACK raw1409/logical60.
  - COMPETITION_EVENT_TODAY_GAME_REQ raw1682/logical301 → ACK raw1453/logical1088.
  - ItemCollection raw2169/logical2177 and NewSeasonPass UserInfo raw1199/logical1805 → raw1330/logical1723.
- This uploaded capture was produced before the ring was expanded and therefore contains only the previous 24-entry history. The first retained event is 23:32:34.797, so earlier requests in the same login may have been evicted.
- Exit-time GameOptionSet at 23:32:47.410 now receives the expected corrected ACK raw738/logical52 at 23:32:47.425. This verifies the deployed source selected the new R188607 ACK mapping. It is not a packet that opens the Event page.
- The retained tail does not include the seven EventChannelRenewal raw requests (726,799,1070,1227,1579,1797,1811); this is not proof they were absent because the packet ring is capped at 24. Their capture handler still intentionally emits no ACK pending payload-contract proof, and its previous Serilog warning was not written to the dedicated daily diagnostics file.
- Event page visual outcome is not represented in this log; do not claim it rendered or remained blank based on packet submissions.

Next source-only diagnostics update: raise ring limit to 64; write bounded EventChannelRenewal request samples to `EVENT_CHANNEL_RENEWAL_CAPTURED`; persist payload hex for selected Competition Event ACKs (logical358,60,1088) as `EVENT_CHANNEL_ACK_TX_SUBMITTED`. Do not send speculative EventChannelRenewal ACKs or mutate DB. After the next Release build/deploy, capture while opening Event Channel / 2025 Atelier, then Exit Game, and send the daily log plus the visual result.


### Follow-up diagnostics source read-back — 2026-12-31

Fetched the latest branch files back from GitHub and ran 23 targeted source assertions: all 23 passed. Checks cover the 64-entry per-connection history, durable payload trace for PARTY_USER_INFO / PARTY_INFO / TODAY_GAME ACKs, all four captured-`_self` TCP sender paths, seven EventChannelRenewal request/expected-ACK pairs, 256-byte capped durable request evidence with no speculative ACK, R188607-only GameOptionSet ACK52/raw738 behavior, and presence of both scripts in the manual workflow.

Boundary: this is source read-back validation, not execution of repository Node tests, a Windows C# Release build, a GitHub Actions run, or post-patch Client runtime verification. Next: build/deploy AgentServer from this branch; capture while opening Event Channel / 2025 Atelier, then Exit Game. Inspect `EVENT_CHANNEL_RENEWAL_CAPTURED`, `EVENT_CHANNEL_ACK_TX_SUBMITTED`, and the 64-packet close snapshot. Do not change DB or rebuild Client.


## Live capture — 2027-01-01 01:29–01:30

Uploaded `diagnostics-20270101.log`; connection `4495418a-000001`, session `1714094386`, userNum 1.

- Profile R188607 started; TypeID47 `useCompetitionEvent=34` remained ClientVisible from DatabaseRow; ServerSetting logical1200/raw193 submitted.
- This deployed build contains the 64-entry ring: close snapshot has exactly 64 packet events (33 RX, 31 TX), from 01:30:41.801 through 01:30:59.040.
- Competition Event requests in the retained page-opening sequence: PartyUserInfo raw957/logical65 → ACK raw327/logical358; PartyInfo raw1280/logical598 → ACK raw1409/logical60; TodayGame raw1682/logical301 → ACK raw1453/logical1088. PlayerCount raw694/logical1624 and Season Channel Schedule raw2117/logical2125 ACKs were submitted in the same burst.
- Payload parsing: PartyUserInfo ACK reports PartyType148/SubParty0, one eventType34 row, zero points/reward levels. PartyInfo ACK reports one PartyType148 row, Int64 point0, userDiffPercent100. TodayGame timestamps cover 2027-01-01 00:00 to 2027-01-02 00:00 Asia/Bangkok.
- Season Channel Schedule body contains 2026-01-01 through 2099-12-31 and all ten Atelier RoomKinds392–400/402. PlayerCount cacheCount=45; each of the ten Atelier kinds is Min1/Max8.
- No `EVENT_CHANNEL_RENEWAL_CAPTURED` log entry exists and none of raw726,799,1070,1227,1579,1797,1811 appear in the retained RX tail. The durable capture is active in this deployed build, so those seven requests did not reach its handler during this connection. Do not fabricate their ACKs.
- Nine raw1647/logical1083 Collection Mission requests are received with nine raw127/logical365 ACK submissions within about 43ms. These are a separate Collection Mission handler that reads a four-byte type; the current packet metadata ring does not preserve the type argument.
- At 01:30:59.030 GameOptionSet raw1423/logical429 is followed by corrected ACK raw738/logical52 at .038 and UDP Statistics Notify at .040, then PeerClosed at .052. Keep this exit-time sequence separate from the earlier Event-page request chain.
- There is still no UI outcome in the log. ACK submission is not proof of Client parse/render.

Detailed capture and serializer parsing: `reports/R188607/G01_AgentServer_Diagnostics_Resilience_2026-12-31.md`.

Next discriminator: obtain the visible Event-page result for this same run. If still blank, focus next on Client handling/rendering or missing data associated with the three observed ACK bodies, not on EventChannelRenewal requests that never occurred in this session. If a specific Event Channel button/tab is clicked and still no response, the new durable EventChannelRenewal capture will record its raw request and bounded body.
