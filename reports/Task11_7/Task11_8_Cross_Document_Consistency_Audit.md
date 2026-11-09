# Task 11.8 — Cross-Document Consistency Audit

- **Status:** AUDIT (read-only). No baseline file was modified.
- **Date:** 2026-11-09
- **Compared:**
  - `Task11_7_Final_Architecture_Baseline.md`
  - `Task11_7_Blocker_Register.csv`
  - `Task11_7_Mapping_Classification_Policy.md`
  - `Task11_7_Evidence_Index.md`
  - `Task11_7_RX_Boundary_Register.csv`
  - `Task11_7_TX_Boundary_Register.csv`
  - `Task11_7_Architecture_Decision_Record.md`
  - Task 11.8 dossiers (this task)
- **Roadmap note:** No `*Roadmap*` file exists in the workspace. The "Implementation Readiness Roadmap (2026-11-09)" is available only as a planning reference in the Task 11.8 prompt, so its internal claims cannot be line-audited. Where the prompt attributes a claim to the roadmap, this audit treats it as a planning statement, not source truth.

---

## 1. Blocker status reconciliation (B-01 … B-10)

| ID | Task 11.7 status | Task 11.8 evidence | Status after Task 11.8 | Change? |
|---|---|---|---|---|
| B-01 | CONFLICT | `wire` assigned once at `:404`; 690 branch constant-false; consumer table complete; insertion options unselected | **CONFLICT** | No |
| B-02 | CONFIRMED (gap) | 24 dictionary + 10 prelookup + 1 postlookup + 12 int-count + 1 lookup + 1 call site; 5 dictionary identity + 1 outside-dictionary identity condition | **CONFIRMED (gap)** | No |
| B-03 | UNKNOWN | `NetMsg.Room` compiled-only (`bin/NetMsg.dll`); inline Akka configs exist but no explicit serializer binding; Room-side `AG_TO_RM_TO_User` handling found | **UNKNOWN** | No |
| B-04 | UNKNOWN | Nine inner dispatch widths confirmed; `eRoom` confirmed; no target inner tables in workspace | **UNKNOWN** | No |
| B-05 | UNKNOWN | CSV `Wire` remains signature-only; no field layouts | **UNKNOWN** | No |
| B-06 | UNKNOWN | LBS is hash-check + Agent control fan-out; RelayServer is the UDP relay; Relay Agent control not wired | **UNKNOWN** (scope wording corrected) | No |
| B-07 | CONFIRMED (gap) | No profile field on connection or Account; version read/logged/not stored; five design options unselected | **CONFIRMED (gap)** | No |
| B-08 | CONFIRMED (dependency) | Raw `1761` cannot reach legacy `1129` handler (four barriers); liveness refresh not proven | **CONFIRMED (dependency)** | No |
| B-09 | UNKNOWN | Community `remain` forwarded opaque; `18,0`, `7,11,33,34`, `8` meanings unproven | **UNKNOWN** | No |
| B-10 | CONFIRMED (gap) | Path corrected to `AgentServer/AgentServer.Network/ProtocolDump.cs`; remap flag structurally dead; hex caps 16/256/unlimited | **CONFIRMED (gap)** | No |

**Blocker status changes: 0.** No blocker met its existing closure criteria.

---

## 2. Conflict status reconciliation (C-01 … C-04)

| ID | Task 11.7 status | Task 11.8 evidence | Status after | Change? |
|---|---|---|---|---|
| C-01 | CONFLICT | No `.cs` reader/handler for `eServer_UDP_STATISTICS_NOTIFY`; handler keyed on legacy `2045`; target `2045` is a different operation; `PackedLogout` side effects confirmed | **CONFLICT** | No |
| C-02 | CONFLICT | Legacy `1129` vs target `1129`/`1761`; pre-login gate includes 1129 not 1761; no legacy enum = 1761; PAM/LUH miss | **CONFLICT** | No |
| C-03 | CONFIRMED (dead code) | Zero `new TcpLiveMsgAck`; no factory/reflection/registration path in inspected source | **CONFIRMED (dead code)** | No |
| C-04 | *not recorded* | `690` branch constant-false; target `690` is team-point gathering; target `1182` is Private Puzzle 2; target `988` is archives; legacy `988` is storage item list | **CONFLICT (new)** | **New record** |

C-04 is **newly discovered**. It supports B-01 and C-01 but does not change either status.

---

## 3. Mapping candidate count

### 3.1 Task 11.7 policy table

`Task11_7_Mapping_Classification_Policy.md:43–61` lists **17** candidate operations:

1. GAME_OPTION_GET_REQ
2. GAME_OPTION_GET_ACK
3. GET_NICKNAME_REQ
4. GET_NICKNAME_ACK
5. ENTER_MY_NICKNAME_REQ
6. ENTER_MY_NICKNAME_ACK
7. SELECT_START_CHARACTER_REQ
8. SELECT_START_CHARACTER_ACK
9. GET_SERVER_TIME_REQ
10. GET_SERVER_TIME_ACK
11. GET_AVATAR_REQ
12. GET_AVATAR_ACK
13. GAME_OPTION_SET_REQ
14. LOG_OUT_REQ
15. KICK_PLAYER_REQ
16. LIVE_MSG
17. UDP_STATISTICS_NOTIFY

### 3.2 Stage distribution

| Stage | Count | Notes |
|---|---:|---|
| DISCOVERED only | 0 | Every listed operation has CSV + legacy evidence |
| NAME_MATCHED | 16 | All except `UDP_STATISTICS_NOTIFY` |
| ROUTING_VERIFIED | 0 | No end-to-end dispatch proof |
| BODY_VERIFIED | 0 | No field layouts |
| OFFLINE_TESTED | 0 | No test artifact |
| APPROVED_FOR_RUNTIME | 0 | No owner approval |
| UNKNOWN-DIRECTION / CONFLICT | 1 | `UDP_STATISTICS_NOTIFY` |
| **Mappings above NAME_MATCHED** | **0** | Consistent with baseline |

**Mapping approval count: 0.** Unchanged.

### 3.3 Identity candidate register

| Layer | Task 11.7 | Task 11.8 | Reconciliation |
|---|---|---|---|
| Dictionary entries with legacy REQ == target wire | 5 (`2343, 2345, 2357, 2436, 2440`) | 5 (D05, D06, D12, D13, D24) | Consistent |
| Conditions outside the dictionary with legacy REQ == target wire | Not stated | 1 (`CASH_POINT_REQ` 2381, P05) | **Count refinement**: 6 total identity observations, 5 dictionary + 1 condition |
| ACK legs treated as independent identity | No | No | Consistent: `ACK = REQ + 1` is not independent evidence |

The difference is a **counting-boundary refinement**, not a status change. `CASH_POINT_REQ` was always executable identity behavior in `PackedAckMap.cs:203`; Task 11.7's "5" counted dictionary entries only.

### 3.4 Newly noted shadowing

| Item | Evidence | Effect |
|---|---|---|
| `ENTRY_SYSTEM_SHOP_SCHEDULE_NOTIFY` int-count override N11 | `PackedAckMap.cs:67` vs post-lookup intercept `:261–264` | N11 is unreachable for the D22 path; reachable int-count overrides = 11 of 12 |
| `SELECT_SHOP_TRADE_INFO` LUH case | `LobbyUnhandledHandle.cs:101` vs PAM hit at `PackedAckMap.cs:257` | Already noted in Task 11.7; confirmed |
| Literal `1274` LUH case | `LobbyUnhandledHandle.cs:44` vs PAM entry D02 | Another PAM shadowing instance; no status change |

---

## 4. PackedAckMap count reconciliation

| Metric | Task 11.7 | Task 11.8 derived | Match? |
|---|---:|---:|---|
| Dictionary entries | 24 | 24 (D01–D24) | Yes |
| Prelookup conditions | 10 | 10 (P01–P10) | Yes |
| Post-lookup ACK conditions | 1 | 1 (Q01) | Yes |
| Total opcode-specific conditions | 11 (historical ambiguity) | 11 (10 pre + 1 post) | Yes — ambiguity resolved |
| Integer-count overrides | 12 | 12 (N01–N12) | Yes |
| Dictionary lookups | 1 | 1 (L01) | Yes |
| Call sites | 1 | 1 (C01) | Yes |
| Prelookup conditions in dictionary | Not stated | 8 | New detail |
| Prelookup conditions outside dictionary | 2 | 2 (P05, P08) | Yes |
| Identity candidates (dictionary) | 5 | 5 | Yes |
| Distinct REQ keys with dedicated behavior | Not stated | 26 (24 + 2 outside) | New detail |
| Reachable int-count overrides | 12 (implied) | 11 (N11 shadowed) | **Refinement** |

The historical "10 vs 11" discrepancy is resolved: **10 prelookup + 1 postlookup = 11 opcode-specific conditions**. Neither the lookup (`:257`) nor the int-count dictionary is a condition.

---

## 5. TX boundary count reconciliation

| Claim | Source | Task 11.8 finding | Match? |
|---|---|---|---|
| "7 TX boundaries" | Historical Task 11.6 topic list | Not seven independent boundaries | Corrected in Task 11.7 |
| Three client-facing TCP egress processes | Task 11.7 baseline §4.1 | Agent (`ClientConnection.cs:202–238`), Community (`ClientConnection.cs:130–139`), LBS (`ClientConnection.cs:63–65`) | Yes |
| One adjacent UDP egress | Task 11.7 baseline §4.1 | Relay (`UDPHandle.cs:53,64,73,108`; `ClientConnection.cs:122–140`) | Yes |
| Two producer patterns (TX-05, TX-06) | Task 11.7 baseline §4.2 | TX-05 cache owner UNKNOWN; TX-06 `PackedAckMap`/literal writers | Yes |
| LBS egress producer | Task 11.7 TX-03 "LBS handlers" | Only hash-check ACKs found; no game-packet producer | **Wording refinement** |

TX boundary count after Task 11.8: **3 client-facing TCP + 1 adjacent UDP + 2 producer patterns**. No change to the count; only the LBS producer description is refined.

---

## 6. Current vs proposed RX/TX pipeline

| Statement | Task 11.7 | Task 11.8 | Verdict |
|---|---|---|---|
| No RX resolver | Baseline §1.1, §3.1 | Confirmed; `wire = num` only at `:404` | Consistent |
| Dispatch on raw `num` | Baseline §3.1 | Confirmed at `:444`, `:455` | Consistent |
| Pre-login whitelist presence | RX register RX-02 | Confirmed at `:422–426` | Consistent in register |
| Pipeline order in baseline prose | Baseline §3.1 lists sanity → sequence → switch | **Omits the pre-login whitelist between sanity and sequence** | **Discrepancy D-07** |
| PAM receives raw `wire` | Baseline §3.1, §10.3 | Confirmed at `:1785` | Consistent |
| LUH receives raw `num` | Baseline §3.1 | Confirmed at `:1789` | Consistent |
| Dump path | Evidence Index E-024/E-025: `AgentServer/AgentServer/Network/ProtocolDump.cs` | Actual: `AgentServer/AgentServer.Network/ProtocolDump.cs` | **Discrepancy D-01** |
| Remap flag | Baseline §3.1, B-10 | Confirmed dead at `:80` | Consistent |
| TX dump arguments | Not stated | Both `wireOp` (`:238`) | New detail |

---

## 7. LBS / Relay scope reconciliation

| Statement | Task 11.7 | Task 11.8 | Verdict |
|---|---|---|---|
| B-06 "LBS relay producer unknown" | Blocker register row B-06 | LBS client TCP = hash-check only; LBS = Agent control fan-out; RelayServer = UDP relay | **Wording/scope correction D-04** |
| Relay is adjacent UDP | Baseline §4.1 | Confirmed | Consistent |
| LBS Agent fan-out | Historical Task 11.6 | Confirmed `byte[]` fan-out at `LBS AgentServer.cs:63–69` | Consistent |
| Agent↔Relay handoff | Not stated | `InstallAgentServer` defined but never called from `Main` | New detail |
| Relay advertisement | Baseline §4.1 (adjacent) | `LoginUserInfo.cs:149–160` advertises relay sockaddr | Consistent |

Status remains **UNKNOWN**; no closure.

---

## 8. Serializer / Akka wording reconciliation

| Statement | Task 11.7 | Task 11.8 | Verdict |
|---|---|---|---|
| "No serializer config in repo" | Blocker register B-03 root cause; ADR-4 | Inline Akka remote configs exist at Agent `Form1.cs:499`, Room `Form1.cs:298`, LBS `Program.cs:57`, Relay `Program.cs:61`; **no explicit custom serializer binding** found | **Wording correction D-02** |
| `NetMsg.Room` compiled-only | Baseline §5 | Confirmed: `bin/NetMsg.dll`, `packages/NetMsg.dll`, no `namespace NetMsg` source | Consistent |
| Akka remote serialization UNKNOWN | Baseline §5 | Still UNKNOWN | Consistent |

Status remains **UNKNOWN**.

---

## 9. Audit Closure vs Implementation Readiness

| Decision | Task 11.7 | Task 11.8 | Change? |
|---|---|---|---|
| Audit Closure | ACHIEVED (conditional) | Still achieved in the sense that Task 11.8 evidence is registered, but the audit now has an additional open conflict (C-04) | No upgrade |
| Implementation Readiness | NOT ACHIEVED | **NOT ACHIEVED** | No |
| Task 12 | NOT APPROVED | **NOT APPROVED** | No |
| Approved runtime mappings | 0 | **0** | No |
| Mappings above NAME_MATCHED | 0 | **0** | No |
| Blocker status changes | 0 | **0** | No |

Task 11.8 improves evidence quality and planning completeness only. It does not make the project implementation-ready.

---

## 10. Discrepancy register

| ID | Old statement | New evidence | Type | Status-changing? | Owner decision required |
|---|---|---|---|---|---|
| D-01 | `ProtocolDump` path is `AgentServer/AgentServer/Network/ProtocolDump.cs` (Evidence Index E-024/E-025) | Actual path `AgentServer/AgentServer.Network/ProtocolDump.cs` | Path/wording correction | No | No — file correction only |
| D-02 | "No serializer config in repo" (B-03 root cause) | Inline Akka remote configs exist; no explicit custom serializer binding found | Wording correction | No | No |
| D-03 | Baseline §3.1 pipeline order: sanity → sequence → switch | Whitelist at `:422–426` sits between sanity (`:414`) and sequence (`:427`) | Ordering/wording correction | No | No |
| D-04 | B-06 "LBS relay producer" | LBS = hash-check + Agent control fan-out; RelayServer = UDP relay | Scope/wording correction | No | Yes — confirm blocker wording |
| D-05 | "5 identity candidates" | 5 dictionary + 1 outside-dictionary identity condition (`CASH_POINT_REQ` 2381) | Count-boundary refinement | No | Yes — confirm counting convention |
| D-06 | "12 int-count overrides" (implied all reachable) | 12 declared, 11 reachable; N11 shadowed by Q01 | Refinement | No | No |
| D-07 | Baseline §3.1 omits pre-login whitelist | Whitelist exists at `:422–426` | Documentation correction | No | No |
| D-08 | `ProtocolDump.Unhandled` phase label not discussed | `Unhandled` hard-codes `isLogin: true` (`ProtocolDump.cs:30`), mislabeling pre-login unhandled frames | New diagnostic detail | No | No |
| D-09 | `322/699/648` live gate not discussed | `live = wire == 322 \|\| server == 699 \|\| server == 648` (`:49`) | New diagnostic detail | No | No |
| D-10 | `690` branch status not separately recorded | Branch constant-false; target `690`/`1182`/`988` mismatch | **New conflict C-04** | **No blocker change**, but new conflict | **Yes** — target evidence and handler decision |

---

## 11. Statements explicitly retained unchanged

- B-01 … B-10 statuses: retained.
- C-01, C-02: retained as CONFLICT.
- C-03: retained as CONFIRMED (dead code).
- Mapping approval count: 0.
- Mappings above NAME_MATCHED: 0.
- Task 12: NOT APPROVED.
- Implementation Readiness: NOT ACHIEVED.
- EAC remains out of scope.

No baseline file was edited. This audit records discrepancies rather than silently resolving them.
