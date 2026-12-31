# R188607 AgentServer Diagnostic Resilience — 2026-12-31

## Scope
Strengthen the AgentServer-side evidence trail for the active R188607 G01 Lobby Event / 2025 Atelier investigation. The goal is to make key events recoverable when the interactive log window scrolls, filters, or hides messages, and to preserve failures that happen after the packet was queued.

## Changes
- Reworked `AgentServer/AgentServer.Network.Connection/R188607DiagnosticLog.cs`:
  - Daily UTF-8 log files under `AgentServer executable directory/log/R188607/`.
  - Rotate each daily file at 8 MiB and keep four archives (`.001`–`.004`).
  - Flush writes to disk and permit concurrent readers.
  - If the executable directory is not writable, retry under `%LOCALAPPDATA%/TRServer/AgentServer/log/R188607/`.
  - If both paths fail, emit a rate-limited `System.Diagnostics.Trace` failure notice rather than swallowing every I/O error silently.
  - Normalize event details to one physical line so multiline exceptions cannot break event grouping.
- `ClientConnection.cs` captures its actor reference in the constructor (`_self = Self`) and uses the captured `_self` as sender on all four TCP write paths; it also receives `Tcp.CommandFailed`. R188607 command failures and connection-close events are saved to the durable file. Synchronous TX exceptions are also saved.
- `LoginTrafficManager.cs` persists the per-login TypeID47 `useCompetitionEvent` state (Missing/ServerOnly/ClientVisible), source, exact value, and raw193 packet size in the durable file, in addition to the existing Serilog line.
- `CompetitionEventHandle.Handle_GetRoomKindPlayerNum` records when the PlayerCount request reaches the handler, total cached row count, and the actual cached entries for Atelier RoomKinds 392–400 and 402 before constructing the ACK.
- `Program.cs` writes an R188607 startup marker, making it possible to verify that the rebuilt AgentServer loaded the new logger.

## Interpretation boundaries
- `TX_SUBMITTED` means the command was handed to the Akka TCP connection actor; it is not proof that the bytes reached the socket peer or that Client parsing succeeded.
- A subsequent `TCP_COMMAND_FAILED` event is positive evidence that Akka rejected a write command.
- Absence of `TCP_COMMAND_FAILED` is not proof of remote delivery; no per-write acknowledgement was added because that would alter every packet's acknowledgement behavior and add unnecessary traffic.
- `PLAYERCOUNT_REQUEST_HANDLED` proves dispatch reached the handler; its `atelierRoomKinds` field shows the cache state used to serialize the ACK.
- The TypeID47 setting trace records the server-side per-login decision; raw193 Client receive and the native Client factory gate still require runtime confirmation.

## Runtime locations
Primary:
`AgentServer executable directory/log/R188607/diagnostics-yyyyMMdd.log`

Fallback when the executable directory is not writable:
`%LOCALAPPDATA%/TRServer/AgentServer/log/R188607/diagnostics-yyyyMMdd.log`

Rotated files append `.001` through `.004`.

## First live capture — 2026-12-31 20:48–20:49 (local time)

The uploaded `diagnostics-20261231.log` confirms the instrumented executable was running from `C:\\Users\\PC\\Desktop\\sa\\Talesrunner-R187237-MAIN\\bin\\`.

Observed evidence:
- `AGENTSERVER_START` identifies Profile `R188607`.
- `TYPE47_SETTING_LOGIN` reports `useCompetitionEvent` as `ClientVisible`, sourced from `DatabaseRow`, value `34`, and `fdOnlyServerSetting=False`. The packet contains 690 client-wire settings.
- `SERVERSETTING_TX_SUBMITTED` records logical1200 → raw193, map=true, payloadBytes=23787. This proves the send path reached its submission marker, not that the Client parsed the packet.
- `TX_SUBMITTED` records the Season Channel Schedule ACK logical2125 → raw2117 (93-byte payload). The encoded schedule contains the configured Atelier RoomKinds 392–400 and 402.
- `PLAYERCOUNT_REQUEST_HANDLED` proves a PlayerCount request reached the handler. At that moment RoomHolder contained 45 rows, with each Atelier RoomKind 392–400 and 402 cached as Min=1, Max=8.
- The capture also shows repeated PlayerCount ACK submissions logical1624 → raw694 (550-byte payload).
- Two `TX_EXCEPTION` events occurred at 20:49:18.493 and 20:49:18.497. Both identify `System.NotSupportedException: There is no active ActorContext`, with the stack ending at `ActorBase.get_Self()` in `ClientConnection.SendAsync(NetPacket)`, source line342.
- No `TCP_COMMAND_FAILED` or `TCP_CONNECTION_CLOSED` marker appears in this 16-event capture. Their absence is not proof of successful remote delivery.

## Follow-up correction

The first live capture exposed a bug in the diagnostic patch: passing `Self` directly to `_connection.Tell(...)` causes ActorBase to resolve the current ActorContext. `SendAsync` can be invoked from asynchronous continuations, where no active ActorContext exists. The call therefore throws before the TCP write is submitted.

Correction committed after reviewing the capture:
- Capture the actor reference once in the ReceiveActor constructor (`_self = Self`) while ActorContext is active.
- Use the captured `_self` as the sender on all four TCP write paths: NetPacket, already-resolved NetPacket, room-inner byte array, and outer byte array.
- Extend the source acceptance test to require constructor capture and all four captured-sender call sites, and to reject the previous direct `Self` send pattern.

Runtime confirmation is recorded below. The user confirmed the appended 20:54–20:55 session was captured from the latest AgentServer source fix (`1ed6e76`; followed by test-only commit `07fdd0c`). The later `c614ac8` commit series updated documentation only. The absence of `TX_EXCEPTION` in that session confirms the ActorContext exception no longer reproduces in the tested AgentServer. Do not infer successful socket delivery solely from `TX_SUBMITTED`.

## Validation boundary
- Source acceptance added to the manual GitHub Actions static-validation job.
- The user built/deployed and ran the AgentServer source correction, then supplied the appended diagnostics session. The absence of `TX_EXCEPTION` is runtime confirmation of the corrected sender path.
- No induced TCP write failure test, Client-side raw193 parse/factory observation, or native Event Channel render confirmation is included in this log.
- Client binary and database were unchanged for this diagnostic test.


Appended capture, same physical log file — 2026-12-31 20:54–20:55 (local time):
- A second `AGENTSERVER_START` appeared at 20:54:26 with Profile R188607 and the same base directory. It created a new connection/session identity.
- `TYPE47_SETTING_LOGIN` again showed `useCompetitionEvent=34`, ClientVisible, DatabaseRow, `fdOnlyServerSetting=False`, 690 client-visible settings.
- `SERVERSETTING_TX_SUBMITTED` logical1200/raw193, `TX_SUBMITTED` schedule logical2125/raw2117, and PlayerCount logical1624/raw694 were recorded again. `PLAYERCOUNT_REQUEST_HANDLED` again showed cacheCount=45 and all Atelier RoomKinds392–400/402 at Min=1, Max=8.
- No `TX_EXCEPTION` appears in the appended second session, unlike the first session's two ActorContext failures. The user explicitly clarified that this session was generated from the latest AgentServer source commit available at test time: `1ed6e76` (followed by test-only `07fdd0c`). The later `c614ac8` and `61551f5` commits were documentation-only and did not change the tested AgentServer source or binary. Record this capture as runtime confirmation of the captured-`_self` sender correction; the build provenance is the user's direct confirmation rather than an embedded binary hash.
- At 20:55:35 the peer closed connection `554c4fd1-000001`: `TCP_CONNECTION_CLOSED ... ErrorClosed('An existing connection was forcibly closed by the remote host')`. This is a remote-side close notification, not a logged `TCP_COMMAND_FAILED`. There is no `TCP_COMMAND_FAILED` event in the appended capture.

## Peer-close follow-up instrumentation — 2026-12-31

### Why this change was needed
The previous `TCP_CONNECTION_CLOSED` line identified an `ErrorClosed` with “An existing connection was forcibly closed by the remote host”, but the file did not contain the complete sequence of packets immediately before the reset. That reason describes the TCP-level peer reset; it does not identify which application packet, if any, caused the Client to exit or close the socket.

### Source change
Commit: `585faf69ef6d3cf971b0165fe891ada9ceb27a82`.

`ClientConnection.cs` now keeps a per-connection ring of the latest 24 packet metadata records:
- RX outer frames: raw wire opcode, resolved logical opcode, mapping result, payload/frame byte counts.
- TX submissions (`TX_SUBMITTED`) for `NetPacket`, raw `NetPacket`, byte-array outer packets, and RoomInner packets: corresponding wire/logical opcode and mapping metadata. This marker means only that the write command was handed to the Akka TCP actor; it is not proof of socket delivery or Client parsing.
- Each entry also carries login, in-game, room ID, and user number state.
- A lock protects the queue because send paths may execute on asynchronous continuations.
- `TCP_CONNECTION_CLOSED` writes the account state and the recent packet history; `TCP_COMMAND_FAILED` includes the same history.
- The history stores metadata only and is bounded to 24 entries. Each record contains a local millisecond timestamp for RX/TX order correlation. It does not add payload dumps or per-packet disk writes; the existing selected-ACK hex trace remains unchanged.

Acceptance source updates: `8e24a0303d44221f32ed2d0c4d7c77bf656d8877`, `e562889a45da4487287bd31e0ead090147f1bff0`, `55eab1801e9e9c17b4e37e9bb9b4b1728db6c03d`, and `ffb2171566071d0185484938295afe0b7340906c` add checks for the queue bound, RX and all four TX routes, the original RX TCP-frame length, explicit `TX_SUBMITTED` semantics, the raw-send opcode local variable, the close/failure snapshots, and per-entry timestamps.

### Validation boundary
- GitHub source updates succeeded and each text replacement was guarded by a unique anchor.
- Source-level checks confirmed the existing four TCP writes remain intact, all RX/TX history paths are present, the RX frame parser passes its original frame length into the history, and all TX entries are labeled `TX_SUBMITTED`.
- The exact repository acceptance JavaScript file was executed in a V8 harness using mocked, read-only filesystem reads backed by the latest GitHub source files; it passed all 43 assertions, including timestamped packet-history verification. This confirms the source-level acceptance script logic against the retrieved branch content, but is not a Windows Node environment, C# Release build, or socket runtime failure-injection test.
- No C# Release build, AgentServer deployment, Client test, or new socket-close reproduction has yet been performed.
- No database or Client binary changes were made.

### Next discriminator
On the next reproduction, inspect `TCP_CONNECTION_CLOSED`'s `recentPackets=[...]`:
- If a final `TX_SUBMITTED` entry is followed by no further RX, the last server response becomes the prime Client-side parsing/handling candidate, but still is not proof that the response was delivered or malformed.
- If the Client sends additional RX requests before closing, use their exact raw/logical IDs and sequence to find the last handler reached.
- If `TCP_COMMAND_FAILED` appears, compare its snapshot with the close event to identify the rejected write.
- If the history is empty, the close occurred before any packet was processed on that connection; then the investigation moves to connection/login lifecycle rather than Atelier ACK serialization.

Source semantics refinement: commit `9a330f31e464406b5748c077f948ff2d54730b02` passes the original TCP frame length (`num2`) from the frame parser into the RX record and renames all four TX history paths to `TX_SUBMITTED`, avoiding any implication of peer receipt. Follow-up source commit `2e7142737501d74f37a7c88962bd5347706be64e` declares the raw NetPacket opcode from its local payload before recording it; acceptance commit `55eab1801e9e9c17b4e37e9bb9b4b1728db6c03d` guards that declaration and frame plumbing. Timestamp source commit `9fbd16c0a547a1ecd87f352289d3f383332acc6e` adds millisecond timestamps to each history entry. These are source/test changes only; no runtime capture has been produced from them yet.

### Analysis of repeated ACK submissions in the prior capture
A focused Library search of `diagnostics-20261231(1).log` found exactly five submissions of each of these logical ACKs in each session:
- Schedule ACK: logical 2125 / raw 2117.
- PlayerCount ACK: logical 1624 / raw 694.

Only one `PLAYERCOUNT_REQUEST_HANDLED` marker appears per session (20:49:20.105 and 20:55:23.109). This is not sufficient to label the other ACKs duplicates: source review found five non-identical writer call paths for PlayerCount/Schedule responses outside the dedicated PlayerCount handler — two mutually exclusive `Handle_PartyJoin` branches, the R188607 branch in `Handle_PartyUserInfo` (with a distinct legacy branch), and `SendAlreadyJoinedAtLogin`; the dedicated Schedule request handler is another schedule-only path. Several of these functions intentionally send both ACK types together. The exact source of each submission remains unknown because the old diagnostic did not retain the RX sequence. The new timestamped history will show which request opcodes preceded each response and prevent conflating separate request flows with a retry loop.


## Follow-up live capture — 2026-12-31 23:31–23:32 (uploaded diagnostics-20261231(3).log)

Connection `a49ce5b0-000001`, session `-1641873116`, userNum 1, Profile R188607. AgentServer startup marker at 23:31:11.332; login marker at 23:32:30.845.

### What the capture establishes

- `useCompetitionEvent=34` remained `ClientVisible`, sourced from `DatabaseRow`; the ServerSetting ACK was submitted as logical1200 → raw193.
- The close snapshot contains the latest 24 packet metadata entries only. Its retained range begins at 23:32:34.797, so earlier packets from the same login may have been evicted from the ring.
- Event-related requests in the retained range:
  - 23:32:42.499 RX raw1015/logical1513 `ROOM_LIST_REQ`; 23:32:42.507 TX raw991/logical436 `ROOM_LIST_ACK`.
  - 23:32:43.271 RX raw957/logical65 `COMPETITION_EVENT_PARTY_USER_INFO_REQ`; 23:32:43.284 TX raw327/logical358 `COMPETITION_EVENT_PARTY_USER_INFO_ACK`.
  - The PartyUserInfo path also submitted PlayerCount logical1624/raw694 and Season Channel Schedule logical2125/raw2117 ACKs (payload sizes 550 and 93 bytes respectively).
  - 23:32:43.299 RX raw1280/logical598 `COMPETITION_EVENT_PARTY_INFO_REQ`; 23:32:43.312 TX raw1409/logical60 `COMPETITION_EVENT_PARTY_INFO_ACK`.
  - 23:32:43.315 RX raw1682/logical301 `COMPETITION_EVENT_TODAY_GAME_REQ`; 23:32:43.317 TX raw1453/logical1088 `COMPETITION_EVENT_TODAY_GAME_ACK`.
- Additional retained traffic includes ItemCollection raw2169/logical2177 and New Season Pass UserInfo raw1199/logical1805 → raw1330/logical1723.
- At 23:32:47.410 the Client sent GameOptionSet raw1423/logical429. AgentServer submitted the corrected ACK raw738/logical52 at 23:32:47.425. This occurs at the Exit Game stage as previously clarified and is not part of the Event-page opening chain.
- The packet-history close marker follows the GameOptionSet and UDP Statistics Notify. A peer close after the Exit Game flow is not used as evidence that the earlier Event page failed.

### What remains unknown

- The uploaded file does not state whether the Event page visually displayed or remained blank.
- The retained 24-packet tail contains the three main Competition Event requests above, but it does not show any of the seven EventChannelRenewal requests. Because the tail begins at 23:32:34.797, their absence from this retained tail does not prove those requests were not sent earlier.
- Source review shows the R188607 EventChannelRenewal route intercepts raw requests 726, 799, 1070, 1227, 1579, 1797, and 1811, with associated ACK raw IDs 2036, 1007, 450, 1237, 927, 748, and 1277. The current handler deliberately consumes those requests without sending ACKs while their payload contracts are pending. Its prior `Log.Warning` goes to the Serilog sink, not the dedicated durable R188607 diagnostics file, so the uploaded daily log could not prove whether these requests reached that handler.
- `TX_SUBMITTED` proves a write was handed to the Akka TCP actor; it does not prove Client receipt, parse, or UI rendering. The new capture gives no native Client parse/render confirmation.

### Diagnostic improvement committed next

- Increase the per-connection packet history from 24 to 64 metadata entries to avoid losing the start of a short lobby/Event Channel interaction.
- Persist a bounded (up to 256 bytes) decrypted packet sample for each EventChannelRenewal request as `EVENT_CHANNEL_RENEWAL_CAPTURED`, while still sending no speculative ACK and performing no DB mutation.
- Persist the payload hex for the three selected Competition Event ACKs (`PARTY_USER_INFO_ACK`, `PARTY_INFO_ACK`, `TODAY_GAME_ACK`) as `EVENT_CHANNEL_ACK_TX_SUBMITTED`, so a later capture can inspect the exact ACK bodies rather than only their lengths.
- Existing PlayerCount and Schedule ACK payload traces remain in place.

Validation: the source/test updates are covered by the existing manual workflow checks `r188607_agentserver_durable_diagnostics_acceptance.js` and `r188607_event_channel_capture_acceptance.js`. These are source-level checks only; no Windows C# Release build or post-instrumentation runtime test has been performed.


### Read-back validation after the follow-up diagnostics patch

The latest branch files were fetched back from GitHub and checked against 23 targeted source-level assertions:
- packet-history limit is 64;
- the three selected Competition Event ACKs have a durable payload-hex trace with connection/session identity;
- all four TCP write paths still use the constructor-captured actor sender;
- all seven EventChannelRenewal raw request / expected-ACK pairs remain profile-routed;
- EventChannelRenewal writes at most 256 decrypted bytes to the durable diagnostics sink, records truncation, and still emits no speculative ACK;
- GameOptionSet remains profile-specific (R188607 logical52/raw738; other profiles legacy803);
- the existing manual workflow contains both updated diagnostics acceptance scripts.

Result: **23/23 targeted source assertions passed** against the exact GitHub branch content. This is a source read-back check; it is not execution of the repository Node scripts, a Windows C# Release build, a GitHub Actions run, or a post-patch Client runtime test.


## Live packet capture — 2027-01-01 01:29–01:30 local

Source: user-uploaded `diagnostics-20270101.log`. Connection `4495418a-000001`, session `1714094386`, userNum 1.

### Session and diagnostics status

- `AGENTSERVER_START` confirms Profile R188607.
- `TYPE47_SETTING_LOGIN`: `useCompetitionEvent=34`, `ClientVisible`, source `DatabaseRow`, `fdOnlyServerSetting=False`, 690 client-visible settings.
- `SERVERSETTING_TX_SUBMITTED`: logical1200 → raw193, mapping applied, payload 23,787 bytes.
- The connection-close snapshot contains exactly 64 packet-history entries (33 RX, 31 TX), from 01:30:41.801 through 01:30:59.040. This confirms the expanded ring was in the deployed build.
- The daily file contains the new `EVENT_CHANNEL_ACK_TX_SUBMITTED` traces, confirming durable ACK-payload capture is active.
- No `TX_EXCEPTION` or `TCP_COMMAND_FAILED` event appears in this file. Absence is not proof of network delivery; `TX_SUBMITTED` remains Akka command-submission evidence only.

### Competition Event request/response sequence

The retained packet-history tail shows this Event-page request sequence:

- 01:30:55.942 RX raw957 / logical65 — `COMPETITION_EVENT_PARTY_USER_INFO_REQ`; 01:30:55.950 TX raw327 / logical358 — ACK.
- 01:30:55.963 TX raw694 / logical1624 — PlayerCount ACK (550 bytes).
- 01:30:55.966 TX raw2117 / logical2125 — Season Channel Schedule ACK (93 bytes).
- 01:30:55.968 RX raw1280 / logical598 — `COMPETITION_EVENT_PARTY_INFO_REQ`; 01:30:55.976 TX raw1409 / logical60 — ACK.
- 01:30:55.977 RX raw1682 / logical301 — `COMPETITION_EVENT_TODAY_GAME_REQ`; 01:30:55.978 TX raw1453 / logical1088 — ACK.
- Immediately after, ItemCollection raw2169/logical2177 and New Season Pass UserInfo raw1199/logical1805 are also received and answered.

The captured ACK bodies parse consistently with the checked-in serializers:

- PartyUserInfo ACK (39 bytes): status 0; PartyType 148; SubPartyType 0; one row; eventType 34; point 0; accumulated point 0; reward level 0; Season Pass reward level 0; trailing count 0.
- PartyInfo ACK (22 bytes): one row; PartyType 148; point 0; userDiffPercent 100. The 8-byte point field is correctly interpreted as Int64.
- TodayGame ACK (61 bytes): the two timestamp values decode to 2027-01-01 00:00:00 through 2027-01-02 00:00:00 in Asia/Bangkok. Its other fields match the current static serializer values (1,1,8,56,0,1,0; byte0; short1; int48; long0).

All three selected ACKs use their expected R188607 raw mappings and were submitted with mapping applied:
- logical358 → raw327;
- logical60 → raw1409;
- logical1088 → raw1453.

### Schedule and PlayerCount contents

- Season Channel Schedule payload (93 bytes) contains one row: start `2026-01-01 00:00:00`, end `2099-12-31 23:59:59`, roomKinds `392,393,394,395,396,397,398,399,400,402`. All ten 2025 Atelier room kinds are present.
- PlayerCount handler logged cacheCount=45 and Atelier RoomKinds392–400/402 each with Min=1, Max=8. The submitted ACK is 550 bytes, consistent with opcode + count + 45 three-Int32 rows + trailing zero.

### EventChannelRenewal: not observed in this run

There is no `EVENT_CHANNEL_RENEWAL_CAPTURED` record anywhere in the daily file, and none of the seven registered raw request opcodes appear in the 64-entry RX history:
- 726 → expected ACK2036
- 799 → expected ACK1007
- 1070 → expected ACK450
- 1227 → expected ACK1237
- 1579 → expected ACK927
- 1797 → expected ACK748
- 1811 → expected ACK1277

Because the dedicated durable capture is active in this build, the absence of its event marker means none of these seven requests reached that capture handler during the observed connection. This does not establish whether a button/tab requiring those requests was never clicked or whether the Client did not enter that code path. It does establish that the core PartyUserInfo / PartyInfo / TodayGame sequence ran without any EventChannelRenewal request being captured.

### Separate traffic: Collection Mission burst

The 64-entry history records nine RX raw1647/logical1083 `COLLECTION_MISSION_GET_USER_MISSION_REQ` requests and nine corresponding TX raw127/logical365 ACK submissions in approximately 43 ms (01:30:41.801–01:30:41.844). Source dispatch reads a 4-byte collection-mission type, calls `optional_collectionMission_Load(account, type)`, then sends `CollectionMissionInfo_ACK`. The diagnostic history records sizes/opcodes but not those request-body type values, so the nine types cannot be recovered from this capture. Treat this as a separate Collection Mission burst, not as nine Competition Event requests.

### Exit flow and proof boundary

At 01:30:59.030 the Client sends GameOptionSet raw1423/logical429; AgentServer submits the corrected ACK raw738/logical52 at 01:30:59.038. UDP Statistics Notify raw2301/logical2306 follows at 01:30:59.040, then the connection closes with `PeerClosed` at 01:30:59.052. As previously established, GameOptionSet is sent by the in-client Exit Game flow; this closing sequence is separate from the earlier Event-page request sequence and is not treated as the Event-page failure cause.

The log does not report whether the Event page was visually blank or rendered. It proves the relevant requests reached AgentServer and the listed ACKs were submitted, not that Client parsing or UI rendering succeeded.
