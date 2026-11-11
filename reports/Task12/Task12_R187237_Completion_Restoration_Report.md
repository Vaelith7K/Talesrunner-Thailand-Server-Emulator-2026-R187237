# Task 12 — R187237 Completion Track Restoration

| | |
|---|---|
| Date | 2026-11-11 |
| Repository | `D:\TRTH_SERVER_20261028-main` |
| Baseline HEAD at task start | `b1555f1447939d0eda2d1441d7f7261dd170651d` |
| Active Client target | **R187237** (restored as the sole target by this task) |
| Deferred target | R187506 (suspended; reference material only) |
| Nature of this task | Repository audit + development-track restoration. **No compatibility code was changed.** |
| Deliverable | this file (`reports/Task12/Task12_R187237_Completion_Restoration_Report.md`) |

Evidence labels used throughout: **CONFIRMED** = re-measured from source/Git/corpus in this task, **LIKELY** =
mechanism verified in source but outcome not observed here, **UNKNOWN** = not established, **NOT DONE** = work this
task deliberately did not perform. Every `path:line` below was opened and read during this task; nothing is quoted
from an earlier report without re-verification.

---

## 1. Verified Git baseline

| Item | Value (read from Git in this task) | Status |
|---|---|---|
| Branch | `master` | CONFIRMED |
| HEAD | `b1555f1447939d0eda2d1441d7f7261dd170651d` — *Task 12 Increment 9K: R187506 intake verification and operator runbook* | CONFIRMED |
| HEAD parent | `fabcadd0d05443e93b204a528c94132c1c3486cb` (9J report commit) | CONFIRMED |
| Latest **implementation** commit | `aaa12951cef90c560cc84d571ae98c6caef102f0` — *9J: redact sensitive protocol capture payloads*, parent `db8e274e4cda8ba8ad37f3cb52fd533bbf455cb3`, 53 paths, +4036 / −1537. It is also the newest commit touching `AgentServer/` and `tools/` (`git log -1 -- AgentServer/`) | CONFIRMED |
| Latest **report** commits | `b1555f1…` (2 paths, +964, both `.md`) and `fabcadd…` (1 path, +484) | CONFIRMED |
| Commits touching `database/` after the seed | none — `git log -1 -- database/` returns nothing; the tree is only in the initial commit `1ee6667` | CONFIRMED |
| Remotes | `git remote -v` prints nothing — **this clone has no remote, so a push is structurally impossible** | CONFIRMED |
| Identity | `user.name` / `user.email` unset; `core.autocrlf=true` (machine setting); inline `-c` only, as in every earlier increment | CONFIRMED |
| Working tree at task start | no tracked modification, nothing staged; 4 untracked entries (§9) | CONFIRMED |
| Line-ending policy | `.gitattributes` header (Increment 9A) + `* text=auto` — automatic detection, no forced conversion | CONFIRMED |

The 9J handback verified in Increment 9K PART B is still intact: `aaa1295…` is the unique parent of `fabcadd…`, and
`fabcadd…` touches exactly one report path. Nothing in this task modified history.

---

## 2. Confirmed active target and deferred target

**Active: R187237.** The runtime selects it from configuration and snapshots it per connection:
`AgentServer/AgentServer/Conf.cs:201` (`ClientProfileId = "R187237"`), read at `AgentServer/AgentServer/Form1.cs:642-644`,
echoed at boot (`AgentServer/AgentServer/Form1.cs:671`), snapshotted at `AgentServer/AgentServer.Network.Connection/ClientConnection.cs:98`
(`Profile = ProtocolProfile.Create(Conf.ClientProfileId, Conf.EnableRxTranslation, Conf.EnableTxTranslation)`).
The shipped wire manifest is R187237-only: `AgentServer/AgentServer.Structuring.Opcode/R187237OpcodeTable.cs:11`
(`ProfileId = "R187237"`) and its generated header `:1-4`.

**Deferred: R187506 — and it is genuinely isolated.** `git grep -l "187506"` over tracked files returns only the two
Increment 9K documents (`Task12_Increment9K_Operator_Runbook.md`, `Task12_Increment9K_Preparation_Report.md`).
There is **no** R187506 reference in any `.cs`, `.js`, `.sh`, `.tsv`, `.ini` or in `bin/settings.ini`
(verified by `grep -rln "187506"` over `AgentServer/`, `tools/`, `bin/settings.ini` → empty). The Owner-supplied
`csv/R187506/trgame_opcode.csv` is untracked, byte-unchanged, and was not read into any mapping (§9). No R187506
opcode value was used anywhere in this audit's conclusions; the two R187506 reports are left as inactive reference
material, unmodified.

Also unchanged and not touched by this task: no R187506 mapping implemented, no active opcode table modified, no
combined R187237+R187506 definition exists anywhere, no previous work discarded.

---

## 3. Current R187237 compatibility status

**One-line verdict: R187237 reaches the server, authenticates, and then stops being understood. It is NOT fully
playable, and nothing in this audit changes that.**

| Flow | Status | Basis |
|---|---|---|
| Framing / decrypt / dispatch pipeline | works, version-independent | `AgentServer/AgentServer.Network.Connection/ClientConnection.cs:425-437` boundary, `:482`/`:493` outer `switch ((Opcodes)num)` |
| Login handshake (login family 1-18) | **CONFIRMED observed working** in the retained corpus | all 18 login-family numbers are identity pairs (`raw == logical`). Retained dump covers 5 connection bursts; each shows pre-login C->S `1`, `15`, `17` and S->C `14`, `16`, `18` (5 rows of each) |
| Pre-login keepalive (LIVE_MSG) | **CONFIRMED broken** — dropped by the pre-login filter | 7 `Pre-login opcode 1761` warnings in 4 of the 5 retained Warning logs — 5 line up with the 5 retained bursts, the other 2 belong to run `20261108_052329`, whose packets are not in the retained dump. Raw 1761 is captured 13× in `protocol_dump.tsv`: `phase=prelogin` 5× (exactly one per burst) + `phase=login` 8×, all `pkt_len=3`, `hex_bytes=3` |
| Post-login reshuffled traffic | **CONFIRMED broken** — unhandled or misdispatched | disposition table below |
| Session lifetime | **LIKELY broken** — nothing refreshes `LastPingTime` any more | `AgentServer/AgentServer/SocketCheck.cs:17` + `AgentServer/AgentServer/Conf.cs:174` (`TimedOutCheckTime = 30000`) |
| Lobby / game entry / gameplay | not established | 0 approved mappings; `reports/Task12/Task12_Increment9F_ReadinessMatrix.tsv` = 1269 candidates, of which **5** are `READY_FOR_OWNER_REVIEW` and 1264 are not |
| Room / inner namespaces | blocked (B-03 / B-04) | §6 BLK-8/9 |

**Observed traffic disposition** (the 12 distinct C->S wires the R187237 client really sent in the login phase of the
retained corpus, judged against the dispatcher as it stands today, with both gates off):

| Raw wire the client sends | Client means (R187237 manifest) | What this server does with it today |
|---|---|---|
| 8 | `NOTIFY_MY_UDP_REQ` → 8 (identity) | admitted pre-login, `case` exists → handled |
| 10 | `I_AM_COMPLETE_FULL_CONNECTION` → 10 (identity) | admitted pre-login, `case` exists → handled |
| 111 | `SHOP_REQUEST_CHECK_CASH_REQ` → 720 | **MISDISPATCH**: runs `eServer_FAMILY_GET_FAMILY_INFO_REQ` (`Opcodes.cs` member 111, cased) |
| 217 | `GET_SERVER_TIME_REQ` → 716 | `default:` at `:1822` → unhandled (`217` is not an enum member at all) |
| 363 | not a manifest raw wire | **MISDISPATCH**: runs `eServer_KICK_PLAYER_REQ` — client intent UNKNOWN |
| 780 | `LOG_OUT_REQ` → 1764 | `default:` → unhandled → the client's own logout never fires |
| 858 | `GAME_OPTION_GET_REQ` → 653 (cross-name, `WireCrossing`) | `default:` → unhandled |
| 1004 | `GAME_OPTION_SET_REQ` → 429 | `default:` → unhandled (register `LoginPathRegister.cs:72-76`: the handler exists but is never reached while translation is off) |
| 1599 | not a manifest raw wire | `default:` → unhandled |
| **1761** | **`LIVE_MSG` → 1129** | **pre-login: dropped at `:460-463`; login phase: `default:` → unhandled. Either way `LastPingTime` is not refreshed** |
| 1800 | `GET_AVATAR_REQ` → 1203 | `default:` → unhandled → avatar refresh never happens |
| 2306 | `UDP_STATISTICS_NOTIFY` → 2306 (identity) | named enum member, **never cased** → `default:` (register marks it `Conflict`, `LoginPathRegister.cs:80`) |

Extrapolated to the whole target (measured from `R187237OpcodeTable.cs` + the 283 distinct
`case Opcodes.<name>` labels in `ClientConnection.cs`): of the **634** non-identity manifest wires an R187237 client
can send, **82** coincide with a cased enum number and therefore **run an unrelated handler** (examples: raw 377 →
`GUILDMATCH_GET_LATEST_MATCH_REQ`, raw 653 → `eServer_GetGameOption`, raw 716 → `GET_SERVER_TIME_REQ`, raw 46 →
`WEDDING_SUIT_FOR_DIVORCE_REQ`), **120** are named-but-never-cased enum numbers → `default:`, and **432** are not enum
members at all → `default:`. On egress, **196** of the logical numbers this server writes are also *some* client raw
wire, so a translated-out value can be re-read by the client as a different packet. All CONFIRMED by direct
measurement in this task (`Opcodes.cs` has 757 explicit-value rows / 754 distinct numbers).

---

## 4. Completed systems (R187237 track)

These are complete **with evidence**, and none of them needs re-doing for R187237:

1. **Manifest / opcode table** — `R187237OpcodeTable.cs` `All` (`:26`) holds **735** name-keyed entries: **101 identity**,
   **634 reshuffled**, 735 distinct names / 735 distinct raw wires / 735 distinct logicals, **0 duplicate raw keys**.
   Provenance: generated, header `:1-4` names its two inputs and its generator
   (`tools/gen_r187237_opcode_table.js:9-10`, `:50` — reads `csv/trgame_unpacked_opcode.csv` (tracked, since
   `1ee6667`) + `Opcodes.cs`, writes the `.cs`); classification Identity/Reshuffled; "do not hand-edit".
2. **Client wire→name table used by the instrument** — `tools/trgame_client_opcodes.tsv` (2450 rows) with its sidecar
   `tools/trgame_client_opcodes.provenance.json`; `evidence_classify.js` agrees with the R187237 CSV **2450/2450**
   (measured in Increment 9K). Correct for the restored target.
3. **Boundary translation infrastructure** — RX `OpcodeRxResolver` (failure policy documented at
   `AgentServer/AgentServer.Structuring.Opcode/OpcodeRxResolver.cs:7-17`: disabled/unknown → passthrough, resolve once,
   never re-resolve; chain guard `:58+`), TX `OpcodeTxResolver` + copy-before-mutate at the egress
   (`AgentServer/AgentServer.Network.Connection/ClientConnection.cs:250`, `:256`, `:268`), immutable per-connection profile (`ProtocolProfile.cs:31-34`).
4. **Activation safety architecture** — DG-01…DG-04: namespace registry, width/domain validation, exact-set snapshot +
   whole-set veto (`ActivationSetVeto.cs`), dormant gated factory with no production call site
   (`ActivationFactory.cs:83`), value-bound operator authorization (`OperatorActivationAuthorization.cs:7-24`).
   9E/9D suites pass (§8 baseline).
5. **Capture instrument v4** — `ProtocolDump.cs` (`:259-266` decides redaction before the capture ladder),
   21-column `protocol_dump.tsv` + 14-column `opcodes_seen.tsv` + `intercept.txt`, per-row
   `mapping_applied` from the resolver's own answer, `timestamp_utc` + `connection_id`, bounded rotation.
6. **Fail-closed sensitive-capture redaction (9J)** — `CaptureRedactionPolicy.cs`: the 20-number withheld set built from
   the Agent enum, `IsSensitive` (`:128`), `IsUnclassifiable` (`:144`), account-token redaction (`:165`); sibling
   servers' credential-bearing sinks closed in the same commit.
7. **Offline evidence chain** — `tools/capture_intake.js` → `evidence_classify.js` → `promotion_review.js` (+
   `promotion_decide.js` decision state, `namespace_registry.js`), five evidence classes, five promotion rules,
   no runtime writes. Retained output: 18 tracked files under `reports/Task12/evidence/`.
8. **Login-path register** — 28 inert descriptors (`LoginPathRegister.cs:36-90`), **all with
   `activationPermission: false`** (`:28`, `:33`): 11 `CaptureConfirmed`, 6 `SourceVerified`, 10 `NameMatched`,
   1 `Conflict`; body status 5 `BodyVerified` / 18 `Partial` / 5 `Unknown`; collisions 21 `None` / 5 `WireCrossing` /
   2 `ChainRisk`.
9. **Verification tooling** — 20 regression runners wired into `tools/run_increment9j_regression_table.sh` (§8).

---

## 5. Incomplete systems

Ordered by §3's priority list.

1. **RX translation (the critical path)** — `ApprovedRxEntries` is **empty**
   (`R187237OpcodeTable.cs:768`) and `EnableRxTranslation=false` (`AgentServer/AgentServer/Conf.cs:210`, ini read at `AgentServer/AgentServer/Form1.cs:646-647`).
   Consequence: 634 reshuffled client wires are misdispatched (82) or unhandled (552). Evidence readiness: **5**
   candidates complete, 630 not (readiness matrix, RX 635 rows).
2. **TX translation** — `ApprovedTxEntries` **empty** (`:773`), `EnableTxTranslation=false` (`AgentServer/AgentServer/Conf.cs:219`). No S->C
   capture exists for the two ACK targets that would complete the first round-trips
   (`LoginPathRegister.cs:85` "no S->C capture" for 1555→71, `:89` same for 815→377); TX-01 infrastructure exists,
   activation does not.
3. **Server dispatch/handler compatibility** — the pre-login admission filter is evaluated on the **logical** basis only
   (`AgentServer/AgentServer.Network.Connection/ClientConnection.cs:460`), so 6 of its 11 whitelisted numbers are unreachable for an R187237 client (§6 BLK-1);
   the `default:` branch mixes bases deliberately but with legacy shims: `PackedAckMap.TrySendEmptyAck(this, wire, …)`
   at `:1823` is keyed on **enum** values (`AgentServer/AgentServer.Packet/PackedAckMap.cs:22-25` uses
   `(ushort)Opcodes.…` for both sides) yet receives the **raw** wire, and `LobbyUnhandledHandle.TryHandle(this, num, …)`
   at `:1827` receives the logical value while its own `case` labels include bare numbers (`case 1274`, `case 1696`,
   `case 1266` at `AgentServer/AgentServer.Packet/LobbyUnhandledHandle.cs:44,46,50`). None of the six campaign wires
   (1761, 217, 1800, 858, 780, 1004) appears in either shim — measured, 0 hits.
4. **Login/character flow** — login itself is capture-proven, but the character-side round trip is not: GET_AVATAR_REQ
   (raw 1800) unhandled, GET_AVATAR_ACK (1555→71) has neither an emission capture nor an approved pair, and its wire
   71 collides with the TX mapping chain for 914→71 (`CollisionStatus.ChainRisk`, chain guard
   `OpcodeTxResolver.cs:58-64`). `LOGIN_AUTH_ACK` has a second serializer that is never constructed
   (`AgentServer/AgentServer.Packet.Send/LoginCheck.cs:10`, recorded at `LoginPathRegister.cs:59`).
5. **Lobby / game entry** — GAME_OPTION_GET (858→653) unhandled on RX and its ACK body is unresolved (12 × `b1` in the
   CSV vs 2 flags written — `GameOptionGetAck.cs:14-19`); GAME_OPTION_SET (1004→429) has a 734-byte body that is
   still `BodyStatus.Unknown`. LOG_OUT (780→1764) unhandled, so a client-initiated logout does not fire.
6. **Session lifetime** — `AgentServer/AgentServer/SocketCheck.cs:17` disconnects any account whose `LastPingTime` is older than
   `Conf.TimedOutCheckTime = 30000` (`AgentServer/AgentServer/Conf.cs:174`). The only client-driven refresh sites are `case
   Opcodes.eServer_LIVE_MSG` (`AgentServer/AgentServer.Network.Connection/ClientConnection.cs:668-673`) and `case Opcodes.eServer_GET_SERVER_TIME_REQ` →
   `AgentServer/AgentServer.Packet/LobbyHandle.cs:57` → `AgentServer/AgentServer.Structuring/Account.cs:706`. Both are keyed on logical numbers the R187237 client never sends
   (1761, 217), so the refresh path is unreachable. LIKELY, not observed in this task.
7. **Inner namespaces (B-04)** — 9 nested namespace switches in the Agent dispatcher
   (`AgentServer/AgentServer.Network.Connection/ClientConnection.cs:600, 753, 818, 1009, 1438, 1482, 1606, 1632, 1749` over `eCommunityProtocol`,
   `eMyRoomProtocol`, `FarmProtocol`, `eShuProtocol`, `ePartyProtocol`, `eGuildProtocol`, `eTalesMarbleProtocol`,
   `eThankOfferingProtocol`, `GuildPlantProtocol`) have **no R187237 target tables**; the RX resolver states it does not
   cover inner reads (`OpcodeRxResolver.cs:14-16`).
8. **Room envelope (B-03)** — Room/Agent wrap contract (compiled `NetMsg.dll`) and the 970/1211 collisions remain
   unresolved (`reports/Task12/Task12_Implementation_Report.md:142`); the Room alignment artifacts exist
   (`tools/room_opcode_alignment_audit.js`, `reports/Task12/RoomOpcodeAlignmentMatrix.tsv`) but nothing is approved.
9. **Runtime-mapping evidence class** — by design, no `mapping_applied=true` row exists anywhere yet: the whole corpus
   is a gates-off R187237 capture (0 promotions eligible per `promotion_review.js`, 9K run re-confirmed). That column
   can only be produced *after* a mapping is live, so the 5 `READY_FOR_OWNER_REVIEW` rows cannot be closed by more
   passive capture — they are waiting on the Owner's activation decision, not on evidence that does not exist.

---

## 6. Concrete blockers

Each is specific, cited, and states the evidence that would retire it. IDs reuse the campaign's own labels where they
exist (C-01/C-02/B-03/B-04/B-05 come from `Task12_Implementation_Report.md:134-143`).

| ID | Blocker | Source evidence | What retires it |
|---|---|---|---|
| **BLK-1 (C-02, sharpened)** | The pre-login admission test compares only the **resolved logical** number: `AgentServer/AgentServer.Network.Connection/ClientConnection.cs:460` (`if (!CurrentAccount.isLogin && num != (ushort)Opcodes.eServer_LOGIN_AUTH_REQ && … )`), then `:462` logs `Pre-login opcode {0}` and `:463` returns. With `EnableRxTranslation=false`, `num` is the raw wire (`:433`, `:436`), so of the 11 whitelisted numbers only **5** (1, 8, 10, 15, 17) are R187237 raw wires for the same name; `1129`(→raw 1761), `716`(→raw 217), `685`(→raw 1607), `1188`(logical of raw 984), `19`, `2039` are unreachable | CONFIRMED: 7 `Pre-login opcode 1761` warnings in 4 Warning logs; corpus rows `phase=prelogin wire=1761 len=3 truncated=false` × 5 sessions | Either the RX pair `1761→1129` is approved (then `1129` is already whitelisted, so the filter, the `case` and the ping refresh all start working at once), or an Owner decision to make the filter dual-basis (§7 explains why the filter-only edit is **not** safe) |
| **BLK-2** | Ping/timeout path unreachable: `AgentServer/AgentServer/SocketCheck.cs:17` + `AgentServer/AgentServer/Conf.cs:174` (30 000 ms) vs refresh sites `AgentServer/AgentServer.Network.Connection/ClientConnection.cs:668-673` and `:665`→`AgentServer/AgentServer.Packet/LobbyHandle.cs:57`→`AgentServer/AgentServer.Structuring/Account.cs:706`, all keyed on logical numbers | Mechanism CONFIRMED; the disconnect itself LIKELY/UNOBSERVED. The "11 s self-logout" in `Task12_Implementation_Report.md:178` was **not** reproduced here — the mechanism implies >30 s, so that figure is treated as unverified | A live run after activation, or a log-timestamp study of the retained corpus (read-only, could be done offline) |
| **BLK-3** | Zero approved mappings on both sides: `R187237OpcodeTable.cs:768`, `:773`; gates `AgentServer/AgentServer/Conf.cs:210`, `:219`; register permissions all `false` (`LoginPathRegister.cs:28`, `:33`); factory has no production call site (`ActivationFactory.cs:83`) | CONFIRMED by reading all five | Per-mapping evidence + an explicit Owner activation decision. **Not** a code gap |
| **BLK-4** | Misdispatch hazard: **82** reshuffled client wires equal a cased enum number and run an unrelated handler with a body parsed at the wrong offsets | CONFIRMED by measurement against `Opcodes.cs` + the 283 `case Opcodes.*` labels | RX activation is the only real fix; until then it is a hazard inventory, and it must never be "fixed" by adding raw-number `case` labels (that would fabricate semantics) |
| **BLK-5** | TX emission evidence absent for the two first-round-trip ACKs: `LoginPathRegister.cs:85` (1555→71, `NameMatched`, `BodyStatus.Unknown`, `ChainRisk`), `:89` (815→377, `NameMatched`, `Unknown`); chain guard `OpcodeTxResolver.cs:58-64` forbids 914→71 and 1555→71 together | CONFIRMED from source | Two authorized captures in an in-game session with full-body mode (runbook scenarios S1/S3) |
| **BLK-6** | GAME_OPTION_GET_ACK body conflict: CSV says 12 × `b1`, `GameOptionGetAck.cs:14-19` writes 3 length-prefixed fields + 2 flags | Recorded in `Task12_Implementation_Report.md:158`; **not** re-adjudicated here | A complete-body capture of the ACK + a field-by-field read; also: `AgentServer/AgentServer.Packet/LobbyHandle.cs:183-188`'s comment/log claims "Packed GET_ACK (wire 780)" and is stale R186632 residue — it must not be used as evidence |
| **BLK-7** | GAME_OPTION_SET_REQ 734-byte body layout UNKNOWN (`LoginPathRegister.cs:76`, `BodyStatus.Unknown`) | CONFIRMED the claim is still open: 11 corpus rows for wire 1004, all pre-9J schema | A full-body (`ProtocolCaptureFullBody=true`, cap ≥ 1024) capture + arithmetic reconciliation |
| **BLK-8 (B-04)** | 9 inner namespaces have no R187237 target tables; resolver does not cover inner reads (`OpcodeRxResolver.cs:14-16`) | CONFIRMED (switch list above) | Per-namespace tables from client-side evidence — an extraction the owner has not authorized |
| **BLK-9 (B-03)** | Room↔Agent envelope contract + 970/1211 wrap collision unresolved | Recorded `Task12_Implementation_Report.md:142`; alignment artifacts exist | Compiled-contract analysis + Room-side capture |
| **BLK-10 (C-01)** | UDP_STATISTICS_NOTIFY: name says 2306, no `case` exists, the functional handler sits at `RX_1912`/2045 — register `Conflict` (`LoginPathRegister.cs:79-80`) | CONFIRMED: 2306 is an enum member with **no** case label; 11 corpus records exist for it | A direction+body proof; until then no approval |
| **BLK-11** | Wire 14 (`USER_CONNECTION_POSSIBLE`) is declared RX although all its captures are S->C, and no emitter/dispatch/serializer for it exists (`LoginPathRegister.cs:52-57`) | CONFIRMED as recorded; still unresolved | An emitter search that actually finds one, or an Owner ruling to reclassify |
| **BLK-12** | Corpus schema gap bounds old evidence: all 411 retained records are v1 → `provenance=not_recorded`, `redaction=null`, no session/date basis | CONFIRMED by re-running intake over the retained corpus in Increment 9K | Nothing — it is a property of the historical capture; only new captures carry v4 columns |
| **BLK-13** | `LOGIN_AUTH_ACK` has two serializers, one never constructed (`LoginPathRegister.cs:59` citing `AgentServer/AgentServer.Packet.Send/LoginCheck.cs:10`) | Recorded; construction not re-checked in this task | A construction-site search before any login-body approval |

---

## 7. Recommended next implementation task

### Increment 10 — **Retire C-02: make the R187237 keepalive work, and deliver the first activation decision packet**

**Why this task and not another.** LIVE_MSG (raw **1761** → logical **1129**) is the **smallest evidence-complete
mapping in the entire campaign**, and the only one that is simultaneously: CAPTURE_CONFIRMED on a complete body
(29 retained rows, of which 26 carry `pkt_len=3` with 3 hex bytes and `truncated=false` — 13 in `protocol_dump.tsv`
as 5 `phase=prelogin` + 8 `phase=login`, mirrored by 13 `intercept.txt` rows across the 3 session-labelled capture
sessions; the remaining 3 `opcodes_seen.tsv` rows have no body), **reads no body** in its handler
(`AgentServer/AgentServer.Network.Connection/ClientConnection.cs:668-673` only stamps `LastPingTime`), **emits no ACK** (so it has **zero TX dependency** —
unlike 1800→1203, which the plan made contingent on the 1555→71 TX ACK, `Task12_Implementation_Report.md:136`),
already covered by the pre-login whitelist on the logical side (`:460`), and free of chain risk (no other raw wire
maps to logical 1129; with a one-member RX set the chain guard at `OpcodeRxResolver.cs:58+` cannot fire).
Activating it is expected to fix BLK-1 and BLK-2 together, which is the difference between "client authenticates then
gets dropped" and "client stays connected".

**Exact scope (4 deliverables, all offline, no gate flipped, nothing approved):**

1. **Dormancy-preserving verification suite (new code).** `tools/tests/LiveMsgActivationPacketAcceptance.cs` +
   `tools/run_increment10_acceptance.sh`, built on the existing pattern (a `csc.exe`-compiled console suite; the
   shipped approval lists and `Conf` values are asserted, never written). Checks: `OpcodeRxResolver` constructed with
   exactly the one pair `(1761, 1129)` resolves 1761→1129 and leaves **all other** raw numbers byte-identical;
   `FromManifest(false)` still passthrough for every one of the 735 manifest rows and the 101/634 census is
   unchanged; the shipped `ApprovedRxEntries.Count == 0` and `EnableRxTranslation == false` (the suite must **fail** if
   someone pre-approves the pair); the pre-login predicate admits 1129 after translation and still admits 1/8/10/15/17;
   no `TX` pair is implied; and the intake-side expectation (`mapping_applied=yes` + complete body ⇒ the row can
   satisfy body completeness, which a `mapping_applied=no` row cannot — `evidence_classify.js:183-198`).
2. **The activation decision packet for the Owner.** Build the one-member `ActivationCandidateSet`, run it through the
   **whole-set veto** (`ActivationSetVeto.cs`) and the factory's six conditions offline
   (`ActivationFactory.cs`, authorization binding `OperatorActivationAuthorization.cs:7-24`), and record the verdict
   verbatim — including which condition is *not* satisfied by code alone (every register descriptor carries
   `activationPermission: false`, `LoginPathRegister.cs:28`, and the operator authorization is an out-of-band object the
   factory never constructs). The packet contains: the exact two-line diff (one `KeyValuePair` added to
   `ApprovedRxEntries`, `EnableRxTranslation=true` in `bin/settings.ini`), the expected observable change
   (0 `Pre-login opcode 1761` warnings; a `protocol_dump.tsv` row `raw=1761 logical=1129 mapping_applied=yes`; a live
   session that survives >30 s), the single-line rollback, and the DG-03 veto output.
3. **A short hazard register for BLK-4** (the 82 misdispatch rows + the two shim tables keyed on the wrong basis,
   `PackedAckMap.cs:22-25` called with `wire` at `AgentServer/AgentServer.Network.Connection/ClientConnection.cs:1823`) recorded as findings in the increment
   report — **no** new `case` labels, no shim edits, because there is no evidence yet for what those packets mean.
4. **Explicitly rejected alternative, recorded so nobody re-tries it:** editing only the pre-login filter to accept the
   **raw** numbers. Measured consequence: with `!isLogin`, an admitted-but-unhandled packet reaches `default:` and then
   `DDOS_Filter(IP, 2)` at `AgentServer/AgentServer.Network.Connection/ClientConnection.cs:1836-1838`, i.e. the silent drop is replaced by a **penalty-accruing**
   path while `LastPingTime` still is not refreshed. That makes the situation worse and does not retire C-02.

**Out of scope for Increment 10 (do not start):** enabling either gate, populating either approval list in the shipped
table, TX activation, 1004's body, 2306 (C-01), the 9 inner namespaces (B-04), Room (B-03), and any R187506 work.

---

## 8. Required tests and expected results

**Baseline captured by this task** (`bash tools/run_increment9j_regression_table.sh`, run 2026-11-11, **exit 0,
"all 20 regression runners passed"**):

| Runner | Result |
|---|---|
| `run_increment9j_acceptance` | 162/162 redaction checks |
| `capture_redaction_intake_acceptance` | 39/39 |
| `run_increment9i_acceptance` | 111/111 provenance checks |
| `capture_provenance_intake_acceptance` | 29/29 |
| `capture_intake_selftest` / `evidence_classify_selftest` / `increment8_regression` | 16/16 · 18/18 · 16/16 |
| `run_increment9g_citation_acceptance` + `citation_integrity_acceptance` | 69 passed, 0 failed (both) |
| `run_descriptor_acceptance` · `run_rx_acceptance` · `run_protocol_surface_acceptance` · `run_tx_collision_proof` | PASS · PASS · PASS · PASS |
| `run_increment7_acceptance` | 80 PASS / 0 FAIL |
| `run_increment8_acceptance` | 18/18 + 16/16 |
| `run_increment9c_acceptance` · `run_increment9d_acceptance` · `run_increment9e_acceptance` | namespace+domain PASS · DG-03 veto PASS · 9E factory PASS |
| `run_increment9er_acceptance` | canonical identity **523 PASS, 0 FAIL** |
| `namespace_registry_check` | clean |

Last recorded Release build for the current sources: `reports/Task12/build/ReleaseRebuild_Increment9J.log` —
**123 `warning CS`, 0 `error CS`**; `bin/AgentServer.exe` mtime 2026-11-11 07:08. No `.cs` file has changed since
`aaa1295…`, so that build still describes HEAD. This task did **not** rebuild (nothing to rebuild — no source change).

**For Increment 10, the required suite is:**

1. New `run_increment10_acceptance.sh` + `LiveMsgActivationPacketAcceptance.cs` → **expect: every check passes**; the
   suite must additionally self-prove dormancy (`ApprovedRxEntries.Count == 0`, `EnableRxTranslation == false`,
   `ApprovedTxEntries.Count == 0`) — if those ever read non-zero the suite fails by design.
2. Three mutation controls, each of which must turn the new suite **red**: (a) pre-approving the pair in the shipped
   table; (b) handing the veto a two-member set that also contains 914→71 (chain/collision must be refused); (c)
   re-labelling the candidate's evidence class to `NameMatched` (the factory must refuse an un-admitted set).
3. Full regression: all 20 existing runners → **expect exit 0 with the counts above unchanged** (this task changes no
   code, so any movement is a red flag, not noise).
4. Release rebuild only once real code changes (the new suite is compiled by `csc.exe`, not by the solution):
   **expect 0 `error CS` and the same 123 `warning CS`** — warnings are compared, never silenced.
5. Promotion gate for the mapping itself: no `CAPTURE_CONFIRMED`→runtime claim may be recorded without a
   `mapping_applied=true` row (rule 3 of `evidence_classify.js:14-22`), so **the offline expectation is "0 promotions,
   0 automatic admissions"** and the activation decision stays with the Owner.
6. Invariant checks after every step: both gates false, both approval lists empty, activation permissions false, DG-03
   veto intact, no production `ActivationFactory` call site, `database/` untouched, no `bin/` or `csv/R187506/` file
   staged, 20/20 corpus hashes, 3 preserved artifacts unchanged, no push.

---

## 9. Preserved artifacts and working-tree status

| Artifact | SHA-256 (before and after this task — identical) | State |
|---|---|---|
| `reports/Task12/Task12_Increment9E_Report.md` | `eabfdb576be15b580ada6f5e39b160f40f4847e448316d4cb6e31e80d23f338e` | untracked, preserved |
| `reports/Task12/Task12_Increment9F_Evidence_Readiness_Report.md` | `1e75bb06595f3632fca6b23fbf552b4e88586056b539cd79094d612472a99ea1` | untracked, preserved |
| `reports/Task12/Task12_Increment9F_ReadinessMatrix.tsv` | `363c49762cab42e92ddd68a7d4a78fddd35ac85e87cc78669fe1e2533ece7baf` | untracked, preserved (the 1269-row matrix used in §5) |
| `csv/R187506/trgame_opcode.csv` (Owner-supplied) | `ffe7cb56c1eada173b7d96a81fd540e78eaaf25186127e4cdafd0067ef2eaae5` | untracked, **not deleted, not renamed, not committed, not used** |
| Historical R187237 corpus | 20 files under `bin/Logs/Agent/` (17 `Info`/`Warning`/`Error` logs + `intercept.txt` + `opcodes_seen.tsv` + `protocol_dump.tsv`) | `sha256sum -c` → **20/20 OK**; gitignored, never staged |

This task modified **no** tracked file, **no** opcode table, **no** register, **no** gate, **no** serializer,
**no** handler, and **no** mapping. Its only new content is this report, committed alone. Nothing was pushed, no
history rewritten, no `git add -A` / `.` / `clean` / `reset` / `stash` used. The R187237 captures and reports keep
their original labels — nothing was relabelled, and the R187506 documents remain clearly marked as reference material
for a deferred target.

**Final state recorded after the report commit:** see the handback message (`git rev-parse HEAD`,
`git status --porcelain`) — the four untracked entries above are expected to remain the only non-tracked items.

---

## 10. Facts, inferences, unknowns, and work not performed

**CONFIRMED (measured in this task):** §1 Git baseline; §2 target isolation (0 code references to R187506); the
manifest census 735/101/634 and 0 duplicate raw keys; the 28-descriptor register distribution; the observed-wire
disposition table; 82/120/432 dispatch outcome split and 196 TX crossings; 7 `Pre-login opcode 1761` warnings in 4 of
the 5 retained Warning logs; 29 corpus rows for raw 1761 of which 26 carry a complete 3-byte body (`pkt_len=3`,
`hex_bytes=3`, `truncated=false`) and 5 are `phase=prelogin`, one per connection burst; whitelist reachability 5/11; readiness matrix
729 INSUFFICIENT / 535 PARTIAL / 5 READY (1269 candidates); empty approval lists; both gates false; 20/20 regression runners exit 0 today;
20/20 corpus and 4/4 preserved-artifact hashes unchanged.

**LIKELY (mechanism verified, outcome not observed here):** BLK-2's session loss from the un-refreshed `LastPingTime`;
that BLK-4's misdispatches corrupt session state rather than merely logging (no body-offset trace was executed).

**UNKNOWN:** whether the R187237 client tolerates a missing pre-login keepalive ACK; the true cause/timing of the
"11 s self-logout" cited by the Increment 1-2 report; what packets 363 and 1599 mean to the client (they are not
manifest raw wires); all body layouts marked `Unknown`; whether Room/Community/Relay/LBS flows work for R187237 at all
(no capture covers them); everything whose evidence class is still `NAME_MATCHED`.

**NOT DONE (deliberately, and outside this task's boundary):** no gate flip; no approved mapping; no handler,
serializer, dispatcher or emitter change; no new capture; no client/server run; no login; no database access; no
XIGNCODE/AntiCheat work; no Release rebuild; no extraction; no push; no history rewrite; no R187506 implementation.

**Restated per instruction:** R187237 is **not** complete. The evidence shows login-level compatibility plus a broken
keepalive and an untranslated post-login protocol surface; full playability requires per-mapping evidence, the Owner's
activation decisions on both directions, and authorized live captures that Qoder has not performed.
