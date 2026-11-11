# Task 13 — Increment 10 — LIVE_MSG Owner Activation Decision Packet

**Repository:** `D:\TRTH_SERVER_20261028-main`
**Active client:** R187237 only. **Deferred/frozen:** R187506.
**Source baseline this packet was measured against:** HEAD `8647d4d` (one commit after the Task 13 starting baseline `b1555f1`).
**Companion deliverables:** `reports/Task12/Task13_R187237_Full_Completion_Roadmap.md` (D-1),
`reports/Task12/Task13/Task13_Increment10_Report.md` and
`reports/Task12/Task13_R187237_Implementation_Log.md` (Increment 10),
`tools/tests/LiveMsgActivationPacketAcceptance.cs` + `tools/run_increment10_acceptance.sh` (76 checks),
`tools/run_increment10_mutation_controls.sh` (10 controls).

**Status of this packet: PROPOSAL ONLY — NOTHING HERE IS APPLIED.**
RX translation is still off, the production approval lists are still empty, and `activationPermission` for this candidate is still `false`. The final activation decision belongs to the owner. This document may show the change; it does not make it.

---

## 1. Exact candidate

| Field | Value | Source |
|---|---|---|
| Process | `AgentServer` | `AgentServer/AgentServer.Structuring.Opcode/LoginPathRegister.cs:28` |
| Namespace | `OuterGameProtocol` | same |
| Direction | `Rx` (client → server, ingress) | same |
| Raw wire (what R187237 actually sends) | `1761` (0x06E1, little-endian `E1-06`) | `AgentServer/AgentServer.Structuring.Opcode/R187237OpcodeTable.cs:591` |
| Logical opcode (what this server's dispatcher speaks) | `1129` | `AgentServer/AgentServer.Structuring.Opcode/Opcodes.cs:80` — `eServer_LIVE_MSG = 1129` |
| Pair as a resolver would hold it | `1761 → 1129` | `AgentServer/AgentServer.Structuring.Opcode/ActivationCandidateSet.cs:85-93` (`InputKey`/`OutputValue`: RX key = RawWire, value = Logical) |
| Manifest classification | Reshuffled (`raw != logical`), `Identity == false` | `R187237OpcodeTable.cs:21` (`Identity = rawWire == logical`) |
| Register evidence class | `CaptureConfirmed` | `LoginPathRegister.cs:69` |
| Body status | `BodyVerified` | same |
| Collision status | `WireCrossing` | same |
| Activation permission | `false` — hard-coded by the `Rx(...)` helper, not per-row | `LoginPathRegister.cs:28` |

One pair, one direction. This candidate carries **no TX implication** (§7).

## 2. Why this candidate is first

`1761` is the most frequent client→server opcode in the retained corpus: 13 rows in `bin/Logs/Agent/protocol_dump.tsv` versus 10 for the next most frequent (`850`) out of 159 rows total. Every one of those 13 rows records `server=1761`, i.e. the resolved value equals the raw value — no translation happened — and `name=?`. The frame is admitted nowhere and answered nowhere. See §4.

## 3. Handler behavior (what the server would do with 1129)

`AgentServer/AgentServer.Network.Connection/ClientConnection.cs:668-673`:

```csharp
case Opcodes.eServer_LIVE_MSG:
    if (CurrentAccount != null)
    {
        CurrentAccount.LastPingTime = Utility.CurrentTimeMilliseconds();
    }
    break;
```

Three properties matter for the decision, and all three are asserted by the suite (`tools/tests/LiveMsgActivationPacketAcceptance.cs:484`):

1. The handler reads **no payload** — no `packetReader` call, no length expectation. A 3-byte frame and a 10-byte frame would be handled identically.
2. The handler sends **nothing** — no ACK, no reply, no serializer involved. Activation cannot change any outbound byte.
3. Its only effect is one assignment to `LastPingTime`, plus a `break` — it cannot fall through into another case and it cannot reach `DDOS_Filter` (`ClientConnection.cs:1838`), which lives in the `default:` branch that this case bypasses.

So the blast radius of admitting 1129 to the dispatcher is exactly one field write on the connection's own `Account` object.

## 4. Pre-login whitelist interaction

The shipped guard is `ClientConnection.cs:460`:

```csharp
if (!CurrentAccount.isLogin && num != (ushort)Opcodes.eServer_LOGIN_AUTH_REQ && num != (ushort)Opcodes.eServer_ECC_SESSIONKEY_EXCHANGE_REQ
    && num != (ushort)Opcodes.eServer_PRELOGIN_19 && num != (ushort)Opcodes.eServer_LOGIN_REQ && num != (ushort)Opcodes.eServer_NOTIFY_MY_UDP_REQ
    && num != (ushort)Opcodes.eServer_I_AM_COMPLETE_FULL_CONNECTION && num != (ushort)Opcodes.eServer_LIVE_MSG
    && num != (ushort)Opcodes.eServer_DOM_USER_INFO_ACK && num != (ushort)Opcodes.eServer_GET_SERVER_TIME_REQ
    && num != (ushort)Opcodes.eServer_RX_1077 && num != (ushort)Opcodes.eServer_PRELOGIN_1188)
```

Facts measured, not assumed:

- **11 clauses, all on `num`** (the resolved value), zero on `wire` (the raw value) — `LiveMsgActivationPacketAcceptance.cs:460`.
- **`eServer_LIVE_MSG` is already in this list.** The admission filter does not need to be touched by this activation. The defect is upstream of the filter, not inside it.
- The value the guard is comparing at runtime is the *raw* one (`1761`), because the resolver passed it through: `ClientConnection.cs:433-437` reads `num`, snapshots `wire`, then reassigns `num` from `Profile.Rx.Resolve(wire, …)`, which with `EnableRxTranslation=false` returns `1761` unchanged. Suite `:503` pins this: `!allow.Contains(shipped.Resolve(Wire, out applied))`.
- The guard's entire body is `Log.Warning("Pre-login opcode {0} bytes {1} ip:{2}", num, data.Length, IP); return;` (`:462-463`) — warning plus return. No `DDOS_Filter`, no `Disconnect`, no `SendAsync` (suite `:518`). Dropping a pre-login frame therefore costs the client nothing but the packet, and costs the server one log line.
- The drop happens **after** capture: `ProtocolDump.Rx(...)` is called at `:437`, above the guard at `:460`, and the guard block contains no `ProtocolDump` reference (suite `:522`). This is why 13 dropped frames are visible in the corpus at all.
- Login-phase frames never reach this guard at all — `!CurrentAccount.isLogin` is false, so they fall through to the real dispatcher and land in `default:` (`:1822`). There they take the debug branch (`:1831-1835`, `Log.Warning("Unhandled opcode …")` + `ProtocolDump.Unhandled`) but **not** the DDOS charge, because the strike is gated on `if (!CurrentAccount.isLogin)` (`:1836-1838`). Neither phase costs the client a strike today; the pre-login drop is silent-but-logged at the guard and the login-phase drop is logged twice.

**Interaction after activation:** raw `1761` → resolver → `1129` → `allow.Contains(1129)` is true (it is one of the 11) → the guard passes → dispatch reaches `:668`. Suite `:466` asserts exactly this composition with a temporary one-member resolver: `wouldBe == Logical && applied && allow.Contains(Logical)`.

## 5. LastPingTime interaction (and what it actually protects)

Complete site list for the field, verified by enumerating every occurrence of `LastPingTime` under `AgentServer/`:

| Role | Site | Detail |
|---|---|---|
| Declaration | `AgentServer/AgentServer.Structuring/Account.cs:185` | `public long LastPingTime { get; set; }` |
| Init | `AgentServer/AgentServer.Packet/LoginHandle.cs:132` | set when the account object is created at login, from the same local as `LastCheckTime` |
| Writer 1 | `ClientConnection.cs:671` | the LIVE_MSG handler — **the only writer reachable from a client frame alone** |
| Writer 2 | `Account.cs:706` | `checkActiveItem` sets `LastPingTime` first, then applies a 60 s throttle (`:707`) to the DB work |
| Writer 2's trigger | `LobbyHandle.cs:57` | `User.checkActiveItem(last)` at the tail of `HandlePingTime` |
| That trigger's opcode | `ClientConnection.cs:665-666` | `case Opcodes.eServer_GET_SERVER_TIME_REQ: LobbyHandle.HandlePingTime(this, 1, b)` — logical 716 |
| Reader | `AgentServer/AgentServer/SocketCheck.cs:17` | `CurrentTime > w.LastPingTime + Conf.TimedOutCheckTime` over `ClientConnection.CurrentAccounts` |
| Scheduler | `AgentServer/AgentServer/Form1.cs:599-606` | `if (Conf.EnableTimedOutCheck)` → Akka `TimeOutCheck` actor + Quartz job, `WithIntervalInSeconds(60).RepeatForever()` |
| Fallback | `Form1.cs:607` → `:695-697` | `SocketTimeoutCheck()` exists and its body is **empty** |

So there are two refresh mechanisms, and **both are gated behind a reshuffled RX opcode**:

- LIVE_MSG: manifest raw `1761` → logical `1129` (`R187237OpcodeTable.cs:591`).
- GET_SERVER_TIME_REQ: manifest raw `217` → logical `716` (`R187237OpcodeTable.cs:114`).

With translation off, the server compares `LastPingTime` against a value written exactly once, at login (`LoginHandle.cs:132`). That is the real content of BLK-2 — not "the client dies at 30 s".

**The deployed configuration currently disables the killer.** `bin/settings.ini:22-23` sets `EnableTimedOutCheck=false` and `TimedOutCheckTime=300000`, against compiled defaults `true` / `30000` (`Conf.cs:174`, `:176`). `bin/settings.ini` is untracked, so the suite reads it conditionally and passes on absence, failing only on an explicit `true` for the translation keys (`LiveMsgActivationPacketAcceptance.cs:201`, `:218`).

Consequence, stated as the owner decision it is:

- If the sweep stays **off** (deployed state), activating LIVE_MSG restores nothing observable — no timeout exists to prevent. It removes a `Log.Warning` per keepalive and makes the refresh path reachable again, which is hygiene, not a fix.
- If the sweep is ever turned **on** (`EnableTimedOutCheck=true`, either by editing the ini or by running a build whose compiled default applies while the ini key is absent), then every R187237 session becomes a countdown from login with no way to reset it, and LIVE_MSG activation is what stops the countdown.
- The safe order is therefore **activate LIVE_MSG (D-1) before re-enabling the timeout sweep (D-2), never the reverse.**

Per the task's own constraint, this packet does **not** claim the client disconnects after any particular duration — no runtime observation exists for that (§10).

## 6. Collision and chain-risk assessment

- **Raw-key uniqueness:** `1761` appears as `RawWire` in exactly 1 manifest row, and as `Logical` in 0 rows (suite `:175`, `:180`). So the RX pair `1761→1129` cannot be ambiguous (DG-01) with anything else in the manifest.
- **Declared collision `WireCrossing`:** logical `1129` is itself a raw wire in the manifest — `R187237OpcodeTable.cs:394` `new Entry("eServer_CHALLENGE_MAP_END_REQ", 1129, 585)`, and `Opcodes.cs:464` `eServer_CHALLENGE_MAP_END_REQ = 585`. The register row names it: `LoginPathRegister.cs:69` evidence string ends `csv:1120 (1129=CHALLENGE_MAP_END_REQ)`.
- **Is that crossing reachable as a chain?** Only if the RX pair `1129→585` is also activated in the same scope. Then `1761→1129→585`, and the resolver constructor refuses it: `OpcodeRxResolver.cs:58-64` throws when any pair's output is also a key. The suite proves the guard still bites for exactly this pairing (`:265` — "the resolver constructor still refuses 1761->1129 co-activated with 1129->585 (chain guard)") and that the veto reports it (`:403`, ideal chain fixture rejected for the chain **alone**).
- **For the one-member proposal there is no chain at all** (§8). The crossing is a *co-activation* constraint, and it is a real one: whoever later proposes CHALLENGE_MAP_END_REQ must not add `1129→585` to the same RX set as this pair without resolving the order first.
- **The register's other chain-flagged rows are TX and untouched here:** `LoginPathRegister.cs:85` `Tx(71, 1555, "eServer_GET_AVATAR_ACK", … ChainRisk)` and `:87` `Tx(914, 71, "eServer_Divination_CHECK_FREE_ASK", … ChainRisk)` — `1555→71→914`. The suite rejects that two-member TX set on ChainRisk and names both halves (`:381-391`). Case 13 of the task spec is that pair, and it is red → green material only if someone proposes it.
- **DDOS interaction, measured rather than assumed:** the guard drop charges nothing (§4). In `default:` the strike is `ClientConnection.cs:1836-1838`, i.e. `if (!CurrentAccount.isLogin) { DDOS_Filter(IP, 2); }` — so the 8 **login-phase** 1761 frames reached `default:` but incurred **no** strike, and the 5 pre-login ones never reached `default:` at all. What the login-phase ones did incur is the debug branch at `:1831-1835`: `Log.Warning("Unhandled opcode {0} …")` plus `ProtocolDump.Unhandled(wire, num, …)`, enabled by `Conf.ProtocolDebug` (`bin/settings.ini:29 ProtocolDebug=true`). `Conf.BlockDDOS` (`:1888`, compiled `false` at `Conf.cs:188`, deployed `true` at `bin/settings.ini:25`) is therefore not part of this candidate's symptom. Activation removes this opcode from `default:` entirely and adds no new strike source.

## 7. No TX mapping is implied or modified

- The shipped TX approval list is empty and stays empty (`R187237OpcodeTable.cs:773`; suite `:187`).
- Zero register rows in the TX direction mention 1761 or 1129 (suite `:294`).
- A resolver built for this proposal is RX-only: with both gates opened and only this pair admitted, the factory result is `Rx != null && Tx == null` (suite `:301`), and `ActivationFactory.cs` only constructs `OpcodeRxResolver` for `set.Direction == Rx`.
- `Conf.EnableTxTranslation` is not part of this decision and stays `false` (`Conf.cs:219`; suite `:194`).

Case 10 of the task spec is satisfied as a regression, not as an argument.

## 8. DG-03 result (whole-set veto over the exact proposal)

Proposed set: scope `AgentServer / OuterGameProtocol / Rx`, one member, provenance mandatory (`ActivationCandidateSet.cs:59` rejects a blank one).

| Check | Measured result | Suite line |
|---|---|---|
| Member's own admission verdict | `Admitted` (both `Status` and `EvidenceStatus`) | `:320` |
| Set-level veto over the 1-member set | **accepted**; `ApprovedPairs == ResolverPairs` (1 pair) | `:336` |
| Chain findings | none possible (a chain needs 2+ pairs) | `:391` counts chains only for the 2-pair TX fixture |
| Duplicate / out-of-scope / ambiguous / shared-target | none | veto codes enumerated at `ActivationSetVeto.cs` |
| What a rejection *does* happen for | `Permission` + `Authorization` **only** — no `Evidence`, no `Domain` finding | `:328-334` |
| Pair-only veto input (no ledger) | fails closed with `EvidenceUnavailable` | `:357` |
| Two-member conflicting TX set (case 13) | rejected, `ChainRisk`, `ApprovedPairs == 0`, but `EvaluatedPairs` still lists both members | `:366-371`, `:385-391` |

Read plainly: **DG-03 does not veto this candidate.** The evidence and domain layers pass. What blocks activation is the two governance conditions in §9, which is exactly the intended shape — the veto is not the owner's proxy.

The whole-set rule remains effective and is not bypassed to obtain this result: the same fixture machinery rejects an under-evidenced member (`:350`, `Rx(1004, 429, … BodyStatus.Unknown)` → `Evidence`) and a chain-only set (`:403`).

## 9. ActivationFactory conditions — which ones fail today

`AgentServer/AgentServer.Structuring.Opcode/ActivationFactory.cs` requires six conditions before it constructs a resolver. For this candidate, measured against the shipped tree:

| # | Condition | State | Evidence |
|---|---|---|---|
| 1 | Member admitted by the catalog (evidence layer) | **PASS** | `CaptureConfirmed` + `BodyVerified` + no set-level conflict → `Admitted` (suite `:320`) |
| 2 | Scope namespace registered | **PASS** | `OuterGameProtocol` resolves in `ProtocolNamespaceRegistry` (DG-01 layer 1 does not fire) |
| 3 | Whole-set veto accepts | **PASS** | `Verdict.Accepted` (suite `:336`) |
| 4 | `ActivationPermission == true` on every member | **FAIL** | `LoginPathRegister.cs:28` hard-codes `false`; finding category `Permission` (suite `:328`) |
| 5 | Valid `OperatorActivationAuthorization` | **FAIL** | no operator id, no auth ref, no digest binding; category `Authorization` (suite `:331`). A wrong fingerprint yields `FingerprintMismatch` (suite `:343`) |
| 6 | Resolver construction + result nulling on any failure | **HOLDS** | `!ResolverConstructed && Rx == null && Tx == null` (suite `:326`); `ActivationFactory.cs` `Rx = resolverConstructed ? rx : null` (suite `:559`) |

So: the *technical* gates are already satisfied for this one pair; the *authority* gates are not, and only the owner can supply them. Conditions 4 and 5 are deliberately kept red in the shipped tree (mutation control `permission-granted` → 4 failures; `approval-entry-added` → 6).

## 10. What the retained captures prove about runtime

The 29 records for `wire_raw=1761` in `reports/Task12/evidence/capture_records.tsv`:

| source_kind | direction | phase | count | `pkt_len` | `hex_bytes` | `mapping_applied` | `provenance_status` |
|---|---|---|---|---|---|---|---|
| intercept | C->S | unknown | 13 | 3 | 3 | `unknown` | `not_recorded` |
| protocol_dump | C->S | login | 8 | 3 | 3 | `unknown` | `not_recorded` |
| protocol_dump | C->S | prelogin | 5 | 3 | 3 | `unknown` | `not_recorded` |
| opcodes_seen | C->S | unknown | 3 | 3 | 0 | `unknown` | `not_recorded` |

Body evidence, from the 13 `protocol_dump` rows (`hex` column): the frame is `E1-06-<b>`.

| phase | `<b>` values observed | rows |
|---|---|---|
| prelogin | `00` | 5 |
| login | `08` | 4 |
| login | `01` | 3 |
| login | `10` | 1 |

The third byte is **not constant**, and the handler never reads it (§3). That is consistent with `BodyVerified` for this server's purposes — the server accepts any 1-byte tail and ignores it — but it is *not* proof that the byte is meaningless to the client. No client-side reading of that byte has been established, and this packet does not assume one.

Cadence, from the same rows: the three keepalives of one attempt sit at `t`, `t+1.39 s`, `t+10 s` (e.g. `05:32:03.175`, `05:32:04.563`, `05:32:14.510`). Session ids (`6b50683c`, `bddc3511`, `ed410048`) are derived from file spans, and `connection_id` is **empty for all 159 intercept rows** (measured), so these timestamps cannot be split into per-connection lifetimes. Any claim of the form "the client disconnects after N seconds" is unsupported by this corpus, and the observed 10 s cadence is a client polling interval, not a timeout.

## 11. Evidence split — A / B / C

### A. What source and offline tests prove (claimable now)

1. `1761` is the R187237 client wire for `eServer_LIVE_MSG`, and `1129` is this server's own enum value for it (`R187237OpcodeTable.cs:591`, `Opcodes.cs:80`).
2. With `EnableRxTranslation=false` the shipped RX resolver is a pure passthrough, so `1761` reaches the guard and the dispatcher as `1761`, and is dropped (`Conf.cs:210`, `ClientConnection.cs:433-437`, `:460`; suite `:273-279`).
3. A one-member resolver holding `1761→1129` resolves to `1129` and leaves every other probed raw unchanged (suite `:247-258`; task cases 1 and 2).
4. The guard already whitelists `1129`, so post-activation the frame is admitted without editing the guard, and the dispatch case at `:668` is then reachable (suite `:466`, `:475`).
5. That case writes only `LastPingTime` and sends nothing (suite `:484`).
6. Both approval lists are empty and both gates are false in the shipped configuration, and the deployed ini opens no gate (suite `:186-190`, `:193-195`, `:201-218`; task cases 3-7).
7. DG-03 accepts the one-member set and rejects the conflicting two-member TX set; the veto cannot be bypassed by handing it pairs without a ledger (suite `:336`, `:357`, `:385-391`; task cases 12 and 13).
8. The factory refuses today on `Permission` + `Authorization` only, and nulls both resolvers on refusal (suite `:326-334`; task case 11).
9. Re-labelling this candidate `NameMatched` demotes it to `Candidate` ("name match alone is insufficient") and the set then fails on the evidence category — so the current `CaptureConfirmed` classification is load-bearing, not decorative (suite `:414-426`; task case 14).
10. `ActivationFactory.Activate` has zero callers anywhere in `AgentServer/**` outside its own file, and `ClientConnection.cs` references none of the activation types (suite `:541-546`). **The activation machinery is dormant.**
11. Co-activating `1129→585` with this pair is refused by the resolver's chain guard (suite `:265`).
12. Ten register rows are `NameMatched` (8 RX), none of them admitted (suite `:431`).
13. Ten independent mutation controls each turn one of these facts off and the suite goes red: 6, 3, 4, 5, 4, 1, 1, 3, 1, 1 failures respectively; the unmutated mirror is green at 76 checks and all 19 touched shipped paths re-hash as `unchanged`.

### B. What retained captures prove

1. The R187237 client really does send `1761` — 29 records, three instrument kinds, three session spans, dates 2026-11-08 and 2026-11-09.
2. It sends it both **before** and **after** login (5 `prelogin`, 8 `login` dump rows) — the frame is unhandled in both phases, and the login-phase instances went to `default:` rather than the guard.
3. The frame is 3 bytes with a 1-byte payload whose value varies (`00`/`01`/`08`/`10`), captured complete (`hex_bytes == pkt_len`), not truncated.
4. The client polls roughly at `t`, `t+1.4 s`, `t+10 s`.
5. `map=1761` on every intercept row — the resolver decision recorded at capture time was "no translation", which independently corroborates gate state 6 in section A.

**Corpus limitations that bound all of the above:** v1 schema rows carry a single name column of unattributed basis; there is no `mapping_applied` column in v1 (the intake records say `unknown`), no `connection_id`, and `provenance_status=not_recorded` for every 1761 row. Retained captures therefore prove *what the client sent and what the server resolved*, not *what the client did next*.

### C. What only a future authorized live-client test can prove

1. That the client stops emitting whatever symptom prompted the keepalive hypothesis — i.e. any behavioral change at all from admitting 1129.
2. That a session survives past `TimedOutCheckTime` **with `EnableTimedOutCheck=true`**, and how long it survives without activation. Neither direction is currently observable because the deployed ini disables the sweep.
3. That the 1-byte payload being ignored is actually harmless to the client (no client-side state machine depends on the server echoing something).
4. That no other R187237 packet the client sends in the same window is also being dropped for the same reason and matters more (the corpus shows 159 rows and 634 reshuffled manifest entries; only a live session shows the ordering).
5. That the fix does not regress the login → character list → lobby flow, which no offline suite can reach.
6. Nothing in section A or B is upgraded to "runtime mapping confirmed" until this test is authorized and recorded. Synthetic tests do not prove client compatibility.

## 12. Expected behavior after activation (predicted, not observed)

With `ApprovedRxEntries` holding only `1761→1129` and `EnableRxTranslation=true`, `EnableTxTranslation=false`:

| Observation point | Before | After |
|---|---|---|
| `ClientConnection.cs:435` `num` for this frame | `1761` | `1129` |
| `rxMappingApplied` at `:435` | `false` | `true` |
| `ProtocolDump.Rx` at `:437` server column | `1761` | `1129` |
| intercept/`capture_records` line | `wire=1761 … map=1761` | `wire=1761 … map=1129` |
| Pre-login guard `:460` | fires `Log.Warning("Pre-login opcode 1761 …")`, drops | passes (`1129` is whitelisted), no warning |
| Dispatcher `:493` | falls to `default:` `:1822` | `case eServer_LIVE_MSG` `:668` |
| `Account.LastPingTime` | frozen at the login value (`LoginHandle.cs:132`) | refreshed per keepalive (`:671`) |
| Any outbound byte | none | **none — unchanged** |
| All other raw opcodes | passthrough | passthrough (map holds one non-identity pair; identity pairs are dropped at `OpcodeRxResolver.cs:44-48`) |
| TX path | logical values emitted raw | **unchanged**, gate stays false |

The one non-obvious consequence: because the login-phase instances were going to `default:`, they were also candidates for `PackedAckMap.TrySendEmptyAck(this, wire, …)` (`:1823`) and `LobbyUnhandledHandle.TryHandle(this, num, …)` (`:1827`) — the two basis-mixing shims that Increment 11 addresses. Activating this pair removes `1761` from `default:` altogether, which *hides* that interaction for this opcode rather than fixing it. Do not read a clean session after activation as evidence about the shims.

## 13. Exact proposed change — SHOWN, NOT APPLIED

Two edits, both currently absent from the tree. **Do not apply these in the same change as any other mapping.**

**(a)** `AgentServer/AgentServer.Structuring.Opcode/R187237OpcodeTable.cs:768` — replace the empty RX list construction with one approved pair:

```csharp
// CURRENT (shipped, unchanged by this packet):
public static readonly IReadOnlyList<KeyValuePair<ushort, ushort>> ApprovedRxEntries = new List<KeyValuePair<ushort, ushort>>().AsReadOnly();

// PROPOSED, NOT APPLIED:
public static readonly IReadOnlyList<KeyValuePair<ushort, ushort>> ApprovedRxEntries = new List<KeyValuePair<ushort, ushort>>
{
    new KeyValuePair<ushort, ushort>(1761, 1129), // eServer_LIVE_MSG — CaptureConfirmed+BodyVerified, DG-03 accepted, owner auth <ticket>
}.AsReadOnly();
```

**(b)** `bin/settings.ini`, `[Server]` section — add the gate the loader already reads at `Form1.cs:646-647` (the key is currently **absent**, which is why the compiled `false` at `Conf.cs:210` stands):

```ini
EnableRxTranslation=true
```

`EnableTxTranslation` must remain absent or `false`. `Conf.ClientProfileId` stays `R187237` (`Conf.cs:201`; absent from the ini).

What this change does **not** touch, deliberately:
- the pre-login guard (`ClientConnection.cs:460`) — already correct, no clause added or removed;
- the dispatcher (`:493`, `:1822`) — no raw-number `case` labels, per the task's explicit prohibition;
- `LoginPathRegister.cs:28` — `activationPermission` stays `false` in the register. If the owner wants the register to reflect the decision, that is a separate, explicit edit to that row, not a side effect;
- `Conf.EnableTxTranslation`, `Conf.BlockDDOS`, `Conf.EnableTimedOutCheck`, the timeout threshold;
- the 633 other reshuffled manifest rows. **Populating `ApprovedRxEntries` from the whole manifest is a different and much larger decision and is not what this packet proposes.**

Because the profile is snapshotted per connection at `ClientConnection.cs:98` from config loaded at `Boot()` before the listener, both edits require a server restart, and a restart affects new connections only.

## 14. Exact rollback instructions

Rollback is the inverse of §13 and is byte-exact because nothing else changed:

1. Delete the `new KeyValuePair<ushort, ushort>(1761, 1129)` line and restore `ApprovedRxEntries` to `new List<KeyValuePair<ushort, ushort>>().AsReadOnly();` at `R187237OpcodeTable.cs:768`. Verify with:
   `git diff -- AgentServer/AgentServer.Structuring.Opcode/R187237OpcodeTable.cs` (expect empty against the pre-activation commit) and
   `git show <pre-activation-sha>:AgentServer/AgentServer.Structuring.Opcode/R187237OpcodeTable.cs | sed -n '765,775p'`.
2. Remove `EnableRxTranslation=true` from `bin/settings.ini` (or set it to `false`). Note `bin/settings.ini` is **untracked** — Git cannot restore it. Keep the pre-activation copy: `cp bin/settings.ini bin/settings.ini.bak.<date>` before activating, or the rollback is manual line deletion.
3. Restart the server. Existing connections keep their pre-rollback snapshot, so restart is not optional.
4. Re-verify dormancy claims that the suite owns:
   `bash tools/run_increment10_acceptance.sh` → must exit 0 with `76 checks`; if the approval entry or the ini gate was left behind, this is where it goes red (mutation controls `approval-entry-added` = 6 failures and `rx-gate-opened` = 3 failures demonstrate both paths bite).
   `bash tools/run_increment9j_regression_table.sh` → must exit 0 with `all 20 regression runners passed`.
5. Confirm the runtime signature (§15 item 1) went back to `EnableRxTranslation=False` and the corpus line back to `map=1761`.
6. No data rollback is needed: the handler writes only `LastPingTime` and sends no packet, so no persisted state and no outbound byte was ever produced by the activated path.

## 15. Runtime observations required to verify success

To be recorded with the activation decision, each as an observation, not an inference:

1. **Startup log line** `ClientProfileId=R187237 EnableRxTranslation=True EnableTxTranslation=False` — emitted at `Form1.cs:671`. Confirms the gate state the process actually loaded.
2. **A `protocol_dump` / `intercept` row for the same frame showing `wire=1761 … map=1129`** (or `server=1129` in the v1 dump column) with `mapping_applied=true` under schema ≥ v3. This is the only direct proof that translation happened on a live connection. Note the current `ProtocolDump` rows carry `provenance_status=not_recorded` and no `connection_id`, so capture provenance must be recorded for the verifying session or the observation is unattributable.
3. **Absence of `Pre-login opcode 1761` warnings** in `bin/Logs/Agent/` for a session that produced ≥3 keepalives. Absence of the warning plus presence of (2) is what distinguishes "admitted" from "silently dropped somewhere else".
4. **`LastPingTime` advancing** — observable as a log or debugger value on the connection's `Account` between two keepalives, and required because it is the entire purpose of the pair.
5. **The client completing login → character list → lobby in the same session with no other new drop.** A session that reaches lobby but stops is not evidence about LIVE_MSG; it is evidence about the next blocker.
6. **The timeout behavior only if D-2 is also decided:** with `EnableTimedOutCheck=true` and `TimedOutCheckTime=T`, a connection that stays up beyond `T` past the last `LastPingTime` write proves the refresh path; a connection killed at ~`T` proves it was not refreshing. **This observation must not be attempted before item 4 confirms the writer runs**, and it is the observation that would replace the inherited "30-second" claim (roadmap §6 correction 1) with measured fact.
7. **Negative control:** a second session with `EnableRxTranslation=false` in the same build, reproducing item 2's absence and the `Pre-login opcode 1761` warning, so the difference is attributable to the gate and not to the build, the client, or the account.

## 16. Recommendation

**READY to activate, blocked only on owner authority.** Evidence layer, domain layer, DG-03, resolver safety and rollback shape are all green in offline measurement; conditions 4 and 5 of §9 are the missing signatures. Two constraints on the recommendation:

1. If the timeout sweep is to stay disabled (the deployed state), this activation buys log hygiene and reachability, not a fixed disconnect. Say so in the decision rather than crediting it later for something else.
2. If D-2 (re-enabling `EnableTimedOutCheck`) is planned at all, D-1 must land first.

The campaign does not wait on this: Increment 11 (the `PackedAckMap`/`LobbyUnhandledHandle` numeric-basis defect, roadmap W4) is READY and independent, and per PART 4 the work moves on.

---

*Every line number in this document was re-opened and confirmed against HEAD `8647d4d` while writing it, and the measured counts (§2, §10, §11A.13) come from the commands in `reports/Task12/Task13_R187237_Implementation_Log.md`, Increment 10.*
