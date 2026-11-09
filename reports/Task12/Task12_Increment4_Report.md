# Task 12 — Increment 4 Report: Login Protocol Register & Descriptor-Based RX Admission

Date: 2026-11-09 (build verified 10:29 local; final test re-run 10:39 local)
Scope: register + descriptor admission infrastructure + TX collision design + GAME_OPTION dependency + acceptance tests.
Boundary: **no runtime translation activated, no login experiment, no enum value changed, no anti-cheat touched.**

---

## 1. Increment 4 Result Summary

| Item | Requested deliverable | Actual result | Evidence |
|---|---|---|---|
| 1 | Login protocol direction/activation register | **BUILT** as inert descriptor data (28 entries: 25 RX + 3 TX) | [LoginPathRegister.cs:31-77](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/LoginPathRegister.cs#L31-L77) |
| 2 | Descriptor-based RX admission architecture | **BUILT + VERIFIED offline**; not wired to runtime | [ProtocolEvidence.cs](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/ProtocolEvidence.cs), [ProtocolMappingDescriptor.cs](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/ProtocolMappingDescriptor.cs), [MappingAdmissionCatalog.cs](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/MappingAdmissionCatalog.cs) |
| 3 | TX collision resolution design | **COMPARED 4 OPTIONS, recommendation = atomic depth-limited chain activation** (§6); **NOT implemented** (needs approval) | [OpcodeTxResolver.cs:49-57](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/OpcodeTxResolver.cs#L49-L57), manifest lines 59/164/297/327/414/675 |
| 4 | GAME_OPTION dependency status | **RESOLVED AS COUPLED PAIR**: RX 858→653 admissible; TX 815→377 blocked (name-match + body UNKNOWN) | §7 |
| 5 | Acceptance tests | **30 new checks, all PASS** + 46 existing checks PASS | `tools/run_descriptor_acceptance.sh`, `tools/run_rx_acceptance.sh` |
| 6 | Runtime gates preserved | **VERIFIED UNCHANGED** | §9 |
| 7 | Full Release rebuild | **EXIT 0**, `bin/AgentServer.exe` 2026-11-09 10:29:44 | §9 |

New/changed files this increment: 4 production source files, 1 csproj registration, 1 test file, 1 runner script, this report. No other file modified.

---

## 2. Login Protocol Register (Task §1)

All entries are `Process=AgentServer`, `Namespace=OuterGameProtocol`. Direction/RawWire/Logical/Name/EvidenceRef/body/collision/activation live in the source; the table below is that data rendered for review.

### 2.1 Pre-login / login family 1–18 (identity: R187237 wire == server enum)

| Raw | Logical | Packet | Dir | Evidence ref | Class | Body | Collision | Activation | Conf. |
|---|---|---|---|---|---|---|---|---|---|
| 1 | 1 | LOGIN_REQ | RX | csv:3; `opcodes_seen.tsv:8` C→S len80 | CAPTURE_CONFIRMED | Partial | None | OFF | High |
| 2 | 2 | LOGIN_OK_ACK | RX | csv:4; `opcodes_seen.tsv:10` S→C len263 | CAPTURE_CONFIRMED | Partial | None | OFF | High |
| 3 | 3 | LOGIN_FAILED_ACK | RX | csv:5; Opcodes.cs:17; **no capture** | NAME_MATCHED | Partial | None | OFF | Low |
| 4 | 4 | LOGIN_FAILED_MISS_MATCH_PROTOCOL_VERSION_ACK | RX | csv:6; no capture | NAME_MATCHED | Partial | None | OFF | Low |
| 5 | 5 | ADD_HACKING_TOOL_HASH_ACK | RX | csv:7; Opcodes.cs:19; no capture | NAME_MATCHED | Partial | None | OFF | Low |
| 6 | 6 | GET_PCROOMITEM_INFO | RX | csv:8; Opcodes.cs:20; no capture | NAME_MATCHED | Partial | None | OFF | Low |
| 7 | 7 | GET_PCROOMUSER_LUCKY_BONUS | RX | csv:9; Opcodes.cs:21; no capture | NAME_MATCHED | Partial | None | OFF | Low |
| 8 | 8 | NOTIFY_MY_UDP_REQ | RX | csv:10; `opcodes_seen.tsv:21` C→S len51 | CAPTURE_CONFIRMED | Partial | None | OFF | High |
| 9 | 9 | NOTIFY_MY_UDP_ACK | RX | csv:11; `opcodes_seen.tsv:22` S→C len2 | CAPTURE_CONFIRMED | Partial | None | OFF | High |
| 10 | 10 | I_AM_COMPLETE_FULL_CONNECTION | RX | csv:12; `opcodes_seen.tsv:23` C→S len3 | CAPTURE_CONFIRMED | Partial | None | OFF | High |
| 11 | 11 | DUMMY_11 | RX | csv:13; Opcodes.cs:25; no capture | NAME_MATCHED | Partial | None | OFF | Low |
| 12 | 12 | CLIENT_HASH_CHECK_REQ | RX | csv:14; no capture | NAME_MATCHED | Partial | None | OFF | Low |
| 13 | 13 | CLIENT_HASH_CHECK_ACK | RX | csv:15; no capture | NAME_MATCHED | Partial | None | OFF | Low |
| 14 | 14 | USER_CONNECTION_POSSIBLE | RX | csv:16; `opcodes_seen.tsv:2` S→C len4 | CAPTURE_CONFIRMED | Partial | None | OFF | High |
| 15 | 15 | LOGIN_AUTH_REQ | RX | csv:17; `opcodes_seen.tsv:3` C→S len66 | CAPTURE_CONFIRMED | Partial | None | OFF | High |
| 16 | 16 | LOGIN_AUTH_ACK | RX | csv:18; `opcodes_seen.tsv:4` S→C len35 | CAPTURE_CONFIRMED | Partial | None | OFF | High |
| 17 | 17 | ECC_SESSIONKEY_EXCHANGE_REQ | RX | csv:19; `opcodes_seen.tsv:6` C→S len257 | CAPTURE_CONFIRMED | Partial | None | OFF | High |
| 18 | 18 | ECC_SESSIONKEY_EXCHANGE_ACK | RX | csv:20; `opcodes_seen.tsv:7` S→C len259 | CAPTURE_CONFIRMED | Partial | None | OFF | High |

Because every login-family entry is `RawWire == Logical`, **no translation is required for the login family** — this is the register's main structural finding, and it matches the observed behaviour that login reaches `LOGIN_OK_ACK` before failing later. Body is `Partial` for all of them (capture proves length, not every field). None carries `ActivationPermission`; identity needs no activation.

### 2.2 Lobby/post-login RX reshuffles (the actual translation surface)

| Raw | Logical | Packet | Dir | Evidence ref | Class | Body | Collision | Activation | Conf. |
|---|---|---|---|---|---|---|---|---|---|
| 1800 | 1203 | GET_AVATAR_REQ | RX | `protocol_dump.tsv:27` hex `08-07-01-40` len4; csv:1789; Opcodes.cs:71; ClientConnection.cs:568-569; ItemHandle.cs:23 | **CAPTURE_CONFIRMED** | BODY_VERIFIED | None | OFF | High |
| 858 | 653 | GAME_OPTION_GET_REQ → `eServer_GetGameOption` | RX | `protocol_dump.tsv:28` hex `5A-03-80` len3; csv:852; Opcodes.cs:661; ClientConnection.cs:501-502; LobbyHandle.cs:168 | **SOURCE_VERIFIED** (functional route, **cross-name**) | BODY_VERIFIED (len3, no payload read) | WireCrossing | OFF | High (route) |
| 1761 | 1129 | LIVE_MSG | RX | `opcodes_seen.tsv:5` C→S len3; csv:1750; Opcodes.cs:80; ClientConnection.cs:651-655; csv:1120 | CAPTURE_CONFIRMED | BODY_VERIFIED | WireCrossing | OFF | High |
| 217 | 716 | GET_SERVER_TIME_REQ | RX | `opcodes_seen.tsv:30` C→S len3; csv:216; Opcodes.cs:53; ClientConnection.cs:648-649; csv:711 | CAPTURE_CONFIRMED | BODY_VERIFIED | WireCrossing | OFF | High |
| 1004 | 429 | GAME_OPTION_SET_REQ | RX | `opcodes_seen.tsv:27` C→S len734; csv:996; Opcodes.cs:662; ClientConnection.cs:504; csv:424 | CAPTURE_CONFIRMED | **UNKNOWN** (734-byte body never parsed) | WireCrossing | OFF | Medium |
| 780 | 1764 | LOG_OUT_REQ | RX | `opcodes_seen.tsv:29` C→S len3; csv:774; Opcodes.cs:303; ClientConnection.cs:1824-1826; csv:1753 | CAPTURE_CONFIRMED | BODY_VERIFIED | WireCrossing | OFF | High |
| 2306 | 2306 | UDP_STATISTICS_NOTIFY | RX | `opcodes_seen.tsv:28` C→S len51; csv:2259; Opcodes.cs:618 **(no dispatch case)**; ClientConnection.cs:1828-1833 (`RX_1912` = 2045) | **CONFLICT** | UNKNOWN | None | OFF | **Unresolved** |

Independent verification notes required by the task ("do not assume every number is a valid mapping"):

- **780 is not the GAME_OPTION ACK wire.** `780 = eServer_LOG_OUT_REQ` (csv:774) and is proven by capture. The stale in-source comment at [LobbyHandle.cs:183-188](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Packet/LobbyHandle.cs#L183-L188) claiming "GET_ACK = wire 780" contradicts every instrument and remains a documentation defect, not evidence.
- **2306 is NOT a usable mapping.** Client sends wire 2306 (len51) but the dispatcher has no `case 2306`; the UDP-statistics logout behaviour is implemented at `case eServer_RX_1912` (2045) in [ClientConnection.cs:1828-1833](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Network.Connection/ClientConnection.cs#L1828-L1833). Linking 2306→2045 would be a guess, so the entry is recorded CONFLICT and the catalog rejects it (test §8.8). This keeps C-01 open rather than papering over it.
- **858→653 is NOT a name match.** CSV name is `eServer_GAME_OPTION_GET_REQ`; the enum member the dispatcher uses is `eServer_GetGameOption` (653). Admission rests on the source route (dispatch case + handler) plus capture of the wire, hence SOURCE_VERIFIED, and it does not appear in the name-keyed manifest.
- **1004→429 is admitted-then-demoted.** `case 429` exists but the 734-byte request body has no verified reader, so body stays UNKNOWN → Candidate, never Active.

### 2.3 TX (egress logical → R187237 wire)

| Logical | Raw | Packet | Dir | Evidence ref | Class | Body | Collision | Activation | Conf. |
|---|---|---|---|---|---|---|---|---|---|
| 1555 | 71 | GET_AVATAR_ACK | TX | csv:70 (`b4`); Opcodes.cs:72; GET_AVATAR_ACK.cs:15; GET_AVATAR_FAIL_ACK.cs:10; **no S→C capture** | NAME_MATCHED | UNKNOWN | **ChainRisk** | OFF | Low–Medium |
| 71 | 914 | Divination_CHECK_FREE_ASK | TX | Opcodes.cs:239; CheckDivinationFree_ACK.cs:10; manifest:327 | SOURCE_VERIFIED | UNKNOWN | **ChainRisk** | OFF | Medium |
| 815 | 377 | GAME_OPTION_GET_ACK | TX | csv:373 (name+partial sig); Opcodes.cs:737; GameOptionGetAck.cs:14-19; csv:809; **no S→C capture** | NAME_MATCHED | **UNKNOWN** | WireCrossing (815 = DISCONNECT_FROM_SERVER_ACK wire, csv:809) | OFF | Low |

No TX entry is promoted above what its evidence supports: none has an S→C capture proving the R187237 client's expected wire, so all three stay below CAPTURE_CONFIRMED, and `ActivePairs` for TX is empty.

---

## 3. Admission Rules Implemented (Task §2)

`MappingAdmissionCatalog(process, namespace, direction, descriptors)` evaluates one scope at a time ([MappingAdmissionCatalog.cs:66-89](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/MappingAdmissionCatalog.cs#L66-L89)). Key/Value flip with direction (RX: raw→logical; TX: logical→raw) so the same guards protect both boundaries.

Set-level detection first, then per-descriptor decision in fixed order:

1. `Evidence == Conflict` → **Rejected** — unresolved routing, must not guess.
2. `Evidence == Unknown` → **Rejected** — no evidence.
3. `IsIdentity` → **Candidate** — nothing to translate (login family).
4. ambiguous key (one source → >1 target) → **Rejected**.
5. shared target (>1 source → one target) → **Rejected**.
6. chain risk (an output is itself a key) → **Rejected**.
7. `Evidence == NameMatched` → **Candidate** — *a CSV name match alone never admits* (rule the task required).
8. `Body != BodyVerified` → **Candidate**.
9. descriptor-level collision flag (`SharedWire`/`AmbiguousTarget`/`ChainRisk`) → **Candidate**.
10. otherwise → **Admitted**.

`ActivePairs` is produced only from `Admitted && ActivationPermission && !IsIdentity` ([MappingAdmissionCatalog.cs:183-186](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/MappingAdmissionCatalog.cs#L183-L186)). Out-of-scope descriptors are excluded *and* reported Rejected, so a RoomServer/eRoom mapping or an RX descriptor can never leak into the Agent outer TX resolver — proven by test §8.4 (`ScopeExcludedCount == 3`).

Architecture properties preserved: descriptor data is inert (nothing in `ClientConnection`/`AgentServer.cs` references the catalog; verified by grep — only `tools/tests/DescriptorAdmissionAcceptance.cs` uses it); the runtime resolvers still read the unchanged, empty `ApprovedRxEntries`/`ApprovedTxEntries`; envelope/inner namespaces (B-04) are out of scope; shared broadcast buffers are untouched because translate-once + copy-before-mutate remain in the egress path.

---

## 4. Register Outcome (computed, not asserted)

RX scope over `LoginPathRegister.All`:

| Descriptor | Status | Reason |
|---|---|---|
| GET_AVATAR_REQ 1800→1203 | **Admitted** | evidence + body + collision gates passed |
| GAME_OPTION_GET_REQ 858→653 | **Admitted** | functional route, body verified |
| LIVE_MSG 1761→1129 | **Admitted** | capture + body + clean |
| GET_SERVER_TIME_REQ 217→716 | **Admitted** | capture + body + clean |
| LOG_OUT_REQ 780→1764 | **Admitted** | capture + body + clean |
| GAME_OPTION_SET_REQ 1004→429 | Candidate | body not verified |
| UDP_STATISTICS_NOTIFY 2306 | **Rejected** | conflict |
| login family 1–18 (18 entries) | Candidate | identity: no translation needed |

Admitted = 5, Candidate = 19 (18 login-family identity + GAME_OPTION_SET_REQ), Rejected = 1, total decisions = 25, **ActivePairs = 0** (every `ActivationPermission` is false). "Admitted" means the evidence supports activation *when separately approved*; it is not activation and does not change runtime behaviour.

---

## 5. Verification Performed

| Check | Method | Result |
|---|---|---|
| Descriptor suite (10 groups / 30 assertions) | `bash tools/run_descriptor_acceptance.sh` (Roslyn csc, headless) | **30 PASS / EXIT 0** |
| RX+TX resolver suite (regression) | `bash tools/run_rx_acceptance.sh` | **46 PASS / EXIT 0** |
| Catalog inertness | grep for `MappingAdmissionCatalog\|LoginPathRegister\|ProtocolMappingDescriptor` in all `AgentServer/**/*.cs` | only `LoginPathRegister.cs` self-reference + test file — **no runtime consumer** |
| Gates OFF | `Conf.cs:210` / `:219`, `settings.ini` grep (no `ClientProfileId`/`EnableRxTranslation`/`EnableTxTranslation` keys ⇒ `Form1.cs:646-649` defaults to false) | **false / false** |
| Approval lists unchanged | `R187237OpcodeTable.cs:768` and `:773` both `.AsReadOnly()` of empty list | **unchanged (empty)** |
| Opcodes.cs untouched | file mtime `2026-11-09 04:59:28`, before this increment's edits (10:21–10:29) | **no edit this increment** |
| Full Release rebuild | `MSBuild TR_SERVER.sln /t:Rebuild /p:Configuration=Release` | **EXIT 0**, warnings only; `bin/AgentServer.exe` 10:29:44 |
| Server run / login test | — | **NOT DONE (not authorized, not attempted)** |

---

## 6. TX Collision Resolution — Options Compared (Task §3)

The concrete conflict set (manifest lines 59/327 and 164/297/675):

- TX `1555→71` (GET_AVATAR_ACK) and TX `71→914` (Divination_CHECK_FREE_ASK). Activating only the first makes every Divination ACK ([ParkHandle.cs:393](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Packet/ParkHandle.cs#L393), triggered by RX `1183`) keep emitting logical 71, which in R187237 is exactly the GET_AVATAR_ACK wire → wrong-dispatch risk. Activating both is the consistent state, but today's chain guard rejects it ([OpcodeTxResolver.cs:49-57](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/OpcodeTxResolver.cs#L49-L57)).
- Same pattern on the RX side (`1800→1203` + `1203→819`) and a third TX chain (`815→377` GAME_OPTION ACK vs `1746→815` DISCONNECT wire, manifest:297).
- Verified property that makes the guard over-conservative: the boundary resolves **exactly once** — `Profile.Tx.Resolve` has a single call site per send path ([ClientConnection.cs:246](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Network.Connection/ClientConnection.cs#L246), reached from `:216` and `:231`, never re-entered), and RX likewise. A chain never re-enters the resolver.
- Verified depth: for every pair above, the terminal value (`914`, `819`, `2051`) is not a key in its own direction (grepped across all 735 manifest entries), so each chain is depth 2 with no cycle.

| Option | Safety | Complexity | Regression risk | Verdict |
|---|---|---|---|---|
| **A. Scoped TX mapping** (per-packet-context/per-producer table instead of one flat map) | High — removes ambiguity at the source | High — every send site must carry context; egress hook only sees the 2 leading bytes | Medium-high: touches the emit path of ~700 packets | Reject for now: disproportionate to 2 known chains |
| **B. Serializer-level explicit wire identity** (serializer writes the R187237 wire itself) | Low — breaks translate-once (a boundary translate would double-map) | Medium per packet | High: bypasses the gate, cannot be switched off centrally | Reject: incompatible with the approved boundary design |
| **C. Narrowly scoped chain-guard exception** — allow a chain only when (i) both links are activated atomically as one unit, (ii) measured depth ≤ 2, (iii) no cycle, (iv) all links share process+namespace+direction | High — proven safe under the verified single-pass boundary; still refuses cycles, longer chains and partial sets | Low — confined to resolver construction validation | Low — no egress path change; default-OFF unchanged | **Recommended** |
| **D. External collision registry** (hand-maintained "wire 71 has two owners" list consulted before activation) | Medium — depends on manual completeness | Low | Low | Keep as an audit aid, not the mechanism |

**Recommendation (design only — NOT implemented):** option C with option D as review support, expressed as an *atomic activation unit*: `ApprovedTxEntries` would need to carry `{1555→71, 71→914}` together, and the guard would relax only for depth-2 acyclic in-scope chains. Per the instruction "Do not disable the chain guard globally / Do not activate either mapping", nothing was changed this increment: the guard, the resolvers and both approval lists are byte-identical to the Increment-3 state, and the current tests still assert the guard **does** reject the co-activation set (rx suite checks 17–19). Implementation of C requires explicit approval because it changes activation-time validation semantics, even though runtime stays OFF until the gate/allowlist changes.

---

## 7. GAME_OPTION Dependency (Task §4)

- **RX 858 → logical 653: verified and admissible.** Capture `protocol_dump.tsv:28` (`5A-03-80`, len3) plus the dispatch route `ClientConnection.cs:501-502` → `LobbyHandle.Handle_GetGameOption` ([LobbyHandle.cs:168](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Packet/LobbyHandle.cs#L168)). Status: **Admitted, gated (not active)**.
- **TX logical 815 → wire 377: NOT resolvable from available evidence.** The only support is the CSV name row `373 → 377,eServer_GAME_OPTION_GET_ACK`, i.e. NAME_MATCHED, with no S→C capture proving the R187237 client reads 377. Body is **UNKNOWN**: serializer writes 3 field-strings + 2 flag bytes ([GameOptionGetAck.cs:14-19](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Packet.Send/GameOptionGetAck.cs#L14-L19)) while csv:373's partial signature lists 12 `b1` after 3 `str16` — the CSV column is a truncated payload signature, so this is *not* a proven mismatch, and the wire value at csv:373 is 377 while csv:809 assigns 815 to `DISCONNECT_FROM_SERVER_ACK`.
- **The dependency is real and bidirectional:** answering the request without translating the reply would emit logical 815 on a client for which 815 is named `DISCONNECT_FROM_SERVER_ACK` in the CSV. That consequence is NAME_MATCHED-level reasoning only — recorded as a risk, not asserted as behaviour.
- **Causal statement kept exactly as evidenced:** the capture-confirmed problem is the **unanswered 858 GAME_OPTION_GET_REQ**, after which the client self-logs-out (observed ~11.27 s / 4.9 s / 19.4 s across the three sessions). **No evidence says a body mismatch causes the self-logout**, and no such claim is made here or in code. Body status stays UNKNOWN until a client reader or an S→C capture exists.

---

## 8. Acceptance Tests Added (Task §5)

`tools/tests/DescriptorAdmissionAcceptance.cs` (30 assertions, all offline, no client, no activation):

1. Descriptor rejects empty process / namespace / evidence reference.
2. Name-match-only ⇒ Candidate, never Admitted.
3. Name-match-only ⇒ zero active pairs.
4. Evidence + BodyVerified + CollisionNone ⇒ Admitted.
5. Admitted with `ActivationPermission=false` ⇒ zero active pairs (gating is separate from admission).
6. Admitted + permission ⇒ exactly one active pair.
7. Scope isolation: RoomServer/`eRoom`, Community namespace, and an RX descriptor offered to the TX catalog are all excluded (`ScopeExcludedCount == 3`) — no cross-namespace/process/direction leakage.
8. Duplicate raw → two logicals ⇒ Rejected, reason "ambiguous key 100".
9. Two raws → one logical ⇒ Rejected, reason "shared target 200", nothing admitted.
10. TX catalog over the real register surfaces `chain risk 1555->71`, GET_AVATAR_ACK Rejected, zero active pairs.
11. Register outcomes: 5 Admitted / 1004→429 Candidate / 2306 Rejected (CONFLICT), and the computed totals 25 decisions / 5 admitted / 19 candidate / 1 rejected.
12. Default-OFF: both directions produce zero active pairs and both resolvers pass through unchanged.
13. RX and TX translate-once regression intact.

Test list required by the task and where each is covered: descriptor validation (1), namespace isolation (7), direction isolation (7), duplicate mapping rejection (8), logical collision detection (9), TX collision handling design (10 + §6 analysis), unknown passthrough (12), default-OFF (12), RX/TX resolver regression (13 + the 46-check existing suite). No test invents a mapping: fixtures use synthetic numbers (100/200/999) or the register's already-evidenced entries.

---

## 9. Runtime Gates Preservation (Task §6 — mandatory)

| Gate | Required | Actual (verified this increment) |
|---|---|---|
| `EnableRxTranslation` | false | `Conf.cs:210 = false`; no `settings.ini` override ⇒ `Form1.cs:646-647` yields false |
| `EnableTxTranslation` | false | `Conf.cs:219 = false`; `Form1.cs:648-649` yields false |
| `ApprovedRxEntries` | unchanged | `R187237OpcodeTable.cs:768` — empty read-only list |
| `ApprovedTxEntries` | unchanged | `R187237OpcodeTable.cs:773` — empty read-only list |
| Runtime mapping activation | none | descriptor catalog has no runtime consumer; resolvers built from empty lists |
| Login experiment | forbidden | not performed; no server instance started |
| `Opcodes.cs` value changes | forbidden | not modified (mtime 04:59:28, predates this increment) |
| Anti-Cheat changes | forbidden | none; no XIGNCODE-related file touched |
| Profile loaded before listener | required | `Boot()`/settings parse at `Form1.cs:495`/`:616-649` precede listener creation at `:540` |
| Per-connection immutable profile | required | `ClientConnection.cs:68` `Profile { get; }`, set once at `:90` |
| Unknown passthrough / no cross-buffer mutation | required | egress rewrites only a private copy (`ClientConnection.cs:252-256`) |

Build + tests after these checks: Release rebuild EXIT 0; 46/46 RX-TX and 30/30 descriptor assertions pass.

---

## 10. Open Items, Blockers and Next Step

| ID | Item | Status | Precise need |
|---|---|---|---|
| B-01 | Full wire↔logical census validation | improved: login family proven identity, 7 RX + 3 TX register entries evidence-graded | Independent capture/hex per remaining pair before any promotion |
| B-03 | Room-server envelope handling | open | Approval + evidence; not touched |
| B-04 | Inner namespaces (eRoom/eBattle/…) | open | Descriptors for those scopes need their own capture evidence |
| B-05/B-06 | GET_AVATAR_ACK / GAME_OPTION_GET_ACK target bodies | UNKNOWN | S→C capture of R187237 client traffic, or a verified client reader (blocked: XIGNCODE, no Ghidra) |
| C-01 | 2306 vs 2045 UDP_STATISTICS | **CONFLICT (documented, unmapped)** | Evidence that client 2306 == server's 2045 behaviour |
| C-02 | 1129 / 1761 LIVE_MSG | WireCrossing recorded; RX side resolved by capture | TX-side confirmation for logical 1129 producers |
| New: T-01 | TX chain-guard exception (option C) | designed, **not implemented** | Explicit approval to change resolver construction validation, still with gates OFF |
| New: T-02 | 1004 GAME_OPTION_SET body reader | Candidate only | Field-level decode evidence for the 734-byte request |

**Actual verified result:** descriptor admission infrastructure and the evidence-graded login register are built, compiled into the Release build, and verified by 30 new offline assertions on top of the unchanged 46; runtime behaviour is byte-equivalent to the legacy server because both gates are false and both approval lists are empty. **Next single step (awaiting approval):** implement option C (atomic depth-2 chain activation in `OpcodeTxResolver`/catalog) with tests, still default-OFF — after which the only remaining gates to activation are the B-05/B-06 body/capture evidence and an explicitly authorized login trial.
