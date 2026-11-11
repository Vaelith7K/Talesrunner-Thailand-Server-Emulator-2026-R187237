# Task 13 — Increment 10 Report — LIVE_MSG (R187237 wire 1761 → logical 1129)

Scope: TASK 13 PART 2 (2.1–2.5). The inherited state is described in
`reports/Task12/Task12_R187237_Completion_Restoration_Report.md` and is not repeated here; only what
this increment measured, added and changed of record is written down.
Master documents: `reports/Task12/Task13_R187237_Full_Completion_Roadmap.md`,
`reports/Task12/Task13_R187237_Implementation_Log.md`.

---

## 1. Objective

Settle — by execution rather than prose — the single question that decides whether an R187237 client
can keep a session alive: what actually happens to raw RX `1761` in the shipped server, and what would
change if `1761 → 1129` were activated. Deliver (a) a dormancy-preserving acceptance suite covering all
15 required cases, (b) the owner activation decision packet, (c) a measured answer to BLK-2 (session
lifetime) and to the rejected filter-only alternative. Change no compatibility behaviour, activate
nothing.

## 2. Verified source baseline

`8647d4d` — *Task 12: deliver the R187237 completion-track restoration report*, the one commit after the
brief's stated starting baseline `b1555f1` (*Increment 9K*). Verified with
`git log --oneline b1555f1..8647d4d` (one commit) and `git status --porcelain` (only the four preserved
untracked entries: `csv/R187506/`, `Task12_Increment9E_Report.md`,
`Task12_Increment9F_Evidence_Readiness_Report.md`, `Task12_Increment9F_ReadinessMatrix.tsv`). No Task 13
implementation existed after the Restoration Report, so nothing had to be salvaged, and no roadmap or log
existed, so both were created (PART 1).

## 3. Root cause

`ClientConnection.HandleReceived` resolves the RX wire **once** and then evaluates every subsequent
decision against the resolved number:

* resolve-once: `ClientConnection.cs:433-436` — `num = packetReader.ReadLEUInt16(); ushort wire = num;
  num = Profile.Rx.Resolve(wire, out rxMappingApplied);`
* capture uses both bases correctly (`:437`), which is why the corpus is readable at all;
* pre-login guard `:460` — 11 clauses, all on `num`, none on `wire`;
* dispatcher `:493` — `switch ((Opcodes)num)`.

With `Conf.EnableRxTranslation=false` (`Conf.cs:210`) and an empty `ApprovedRxEntries`
(`R187237OpcodeTable.cs:768`), `Profile.Rx` is a pure passthrough, so `num == wire == 1761` for an
R187237 keepalive. `1761` is not one of the guard's 11 values and is **not a value of this server's
`Opcodes` enum at all** (verified: no member has value 1761; `Enum.IsDefined(typeof(Opcodes), (int)1761)`
is false), so pre-login the frame is dropped at `:462-463` (log + return) and, once authenticated, it
falls to `default:` `:1822`. The `LastPingTime` refresh exists only on the resolved side of that
boundary (`:668-673`).

**Therefore this is a numeric-basis gap, not a missing handler.** The handler, the guard entry and the
manifest row are all present and correct; only the resolver feeding them is switched off.

## 4. Actual implementation

No production source was modified, and the three prohibitions were respected: RX translation stays
`false`, both approval lists stay empty, every `activationPermission` stays `false`. The implementation
this increment contributed is executable verification:

1. **`tools/tests/LiveMsgActivationPacketAcceptance.cs`** — 76 checks, six sections A–F. It compiles and
   exercises the *real* shipped `OpcodeRxResolver`, `OpcodeTxResolver`, `ActivationCandidateSet`,
   `ActivationSetVeto`, `MappingAdmissionCatalog`, `ActivationFactory`, `OperatorActivationAuthorization`,
   `LoginPathRegister`, `R187237OpcodeTable`, `ProtocolProfile` and `Conf`. All 15 PART 2.2 cases are
   labelled `case NN` in the output. `ClientConnection.cs` is **not** compiled and never written: the
   suite parses the shipped guard expression and resolves each of its 11 names through the real `Opcodes`
   enum, so editing the guard reddens the suite instead of leaving it asserting a remembered list.
2. **`tools/run_increment10_acceptance.sh`** — builds the suite with the repository's Roslyn `csc.exe`
   over exactly the 16 shipped sources it needs, from the repo root, and refuses to run if the compiler is
   absent.
3. **`tools/run_increment10_mutation_controls.sh`** — mirrors those sources plus the two text-read files
   (`ClientConnection.cs`, `bin/settings.ini`) into `$TEMP`, proves the unmutated mirror green first, then
   breaks exactly one shipped fact per control and requires the suite to go red. A control that would be a
   no-op (`cmp`) is rejected rather than silently passing. It finishes by re-hashing every touched shipped
   path.

Two implementation-quality points worth keeping, because both were bugs in the first draft:
`Enum.IsDefined(typeof(Opcodes), Wire)` with a `ushort` argument is **always** false (type mismatch) and
would have passed for the wrong reason — the check uses `(int)Wire`; and `Enum.Parse` on an enum with no
declared underlying type boxes an `Int32`, so `(ushort)`-casting it throws `InvalidCastException` — the
helper uses `Convert.ToUInt16`.

## 5. Exact files changed

Added (5): `tools/tests/LiveMsgActivationPacketAcceptance.cs`, `tools/run_increment10_acceptance.sh`,
`tools/run_increment10_mutation_controls.sh`,
`reports/Task12/Task13_R187237_Full_Completion_Roadmap.md`,
`reports/Task12/Task13_Increment10_LIVE_MSG_Activation_Decision.md`.
Added by this report's commit: this file, plus
`reports/Task12/Task13_R187237_Implementation_Log.md` (created in PART 1, carries the Increment 10 entry).
Modified: no `AgentServer/**` source, no `tools/*.js`, no `Conf.cs`, no manifest, no register, no ini.
Deleted: nothing. `database/` untouched. `csv/R187506/` untouched and unmodified (frozen client).

## 6. Tests added

76 assertions + 10 mutation controls. Coverage against PART 2.2:

| Case | What now proves it |
|---|---|
| 1 | temp one-member RX resolver `(1761,1129)` resolves and reports `mappingApplied=true` (`:247`) |
| 2 | 21 probed raw values unchanged and `applied=false` (`:256`); DG-01 ambiguity + chain guard still throw (`:265`, `:269`) |
| 3 | manifest 735 = 101 identity + 634 reshuffled (`:172`) |
| 4/5 | `ApprovedRxEntries` / `ApprovedTxEntries` empty, and neither contains 1761 or 1129 (`:186-192`) |
| 6/7 | `Conf.EnableRxTranslation`/`EnableTxTranslation` false, profile still `R187237`, and the untracked deployed ini opens no gate (`:193-218`) |
| 8 | the live allowlist lifted from `:460` contains logical 1129 (`:446-468`) |
| 9 | identity pre-login values 1/8/10/15/17 resolve to themselves and are still whitelisted (`:489-496`) |
| 10 | shipped TX resolver holds 0 pairs; a fully gated RX activation yields `Rx != null && Tx == null` (`:292-304`) |
| 11 | factory refuses on `Permission` + `Authorization` only, nulls both resolvers, wrong fingerprint → `FingerprintMismatch` (`:326-343`) |
| 12 | DG-03 whole-set rules: pair-only input fails closed `EvidenceUnavailable`; a two-member set approves 0 pairs yet still reports both in `EvaluatedPairs` (`:357-375`) |
| 13 | the real register TX chain `1555→71→914` rejected on `ChainRisk`, both halves named (`:381-391`) |
| 14 | re-labelled `NameMatched` → `Candidate` ("name match alone is insufficient"), set then rejected; permission never promotes class; 10 `NameMatched` rows (8 RX) none admitted (`:409-431`) |
| 15 | `FromManifest(false)` and `ProtocolProfile.Create(...)` are pure passthrough with `mappingApplied=false` (`:273-279`) |

Plus the PART 2.5 rejected-behaviour regression (1761 not in the guard, not an enum value, guard body is
drop-only, default-branch basis mixing) and the dormancy scan (no `ActivationFactory.Activate` caller
anywhere in `AgentServer/**`; `ClientConnection` references none of the activation types).

## 7. Test results

Run against the tree at commit `36ead4f` (the implementation commit of this increment):

| Command | Exit | Result |
|---|---|---|
| `bash tools/run_increment10_acceptance.sh` | **0** | `INCREMENT 10 LIVE_MSG ACTIVATION ACCEPTANCE PASSED (76 checks)` — 76 PASS, 0 FAIL |
| `bash tools/run_increment10_mutation_controls.sh` | **0** | baseline mirror green at 76 checks; 10/10 controls red as required — `approval-entry-added` 6, `rx-gate-opened` 3, `permission-granted` 4, `factory-wired-in` 5, `live-msg-removed-from-guard` 4, `guard-moved-onto-raw-basis` 1, `live-msg-case-deleted` 1, `name-matched-admitted` 3, `chain-guard-removed` 1, `chain-veto-bypassed` 1; all 19 re-hashed shipped/derived paths reported `unchanged` |
| `bash tools/run_increment9j_regression_table.sh` | **0** | `all 20 regression runners passed` — 9J 162/162, 9J intake 39/39, 9I 111/111, 9I intake 29/29, capture-intake 16/16, evidence-classify 18/18, increment8 16/16, citation-integrity 69/69 (×2 runners), descriptor, rx, protocol-surface, tx-collision, increment7 80/80, increment8 18/18+16/16, 9C namespace+domain, 9D DG-03 veto, 9E gated factory, 9E-R 523/523, namespace_registry check |

Errors: none. Compiler warnings: none reported by any run.

One expected red during development is worth recording, because it was the instrument that was wrong
three times, not the code: the `NameMatched` census was assumed at 14 register rows (measured 10, of which
8 RX); the guard clause count was assumed at 12 (measured 11, and the assertion is now derived from the
parsed guard rather than remembered); and `dispatch.IndexOf("default:")` found a *nested* `default:` at
`:656` because the file contains two sequential `switch ((Opcodes)num)` statements (`:482`, `:493`). The
suite now anchors on `LastIndexOf` plus tab-depth, which is what distinguishes the outer `default:`.

## 8. Build results

Not claimed, and not needed: no shipped C# changed, so the solution build is byte-identical to the
`8647d4d` state and a rebuild would have proven nothing about this increment. The only compilation
performed is the Roslyn build of the acceptance suite and of each mutation mirror — 11 successful
compilations (baseline + 10 controls). A Release build is scheduled with Increment 11, which does change
shipped source.

## 9. Commit hash

* Implementation (3 `tools/` files): `36ead4f` — *Task 13 Increment 10: add the LIVE_MSG
  dormancy-preserving acceptance suite*.
* Reports (roadmap, log, decision packet, this report): the next commit on `master`; readable with
  `git log -1 --format=%H`. They are deliberately two commits (PART 6/PART 7).

No push, no history rewrite, no `git add -A`/`.`, no `clean`, no `reset`, no `stash`; inline identity
`-c user.name='TRTH_SERVER' -c user.email='trth@localhost'`; exact paths staged. `git config core.autocrlf`
is `true` on this machine and `.gitattributes` intentionally leaves C# to git's automatic detection, so
the three added files produced the standard LF→CRLF-on-checkout notice; no existing file's endings were
touched.

## 10. Remaining blockers

| Id | Blocker | Class | What would clear it |
|---|---|---|---|
| BLK-1 / D-1 | LIVE_MSG `1761→1129` is not activated | OWNER-BLOCKED (technically READY) | owner decision on the packet; the two failing factory conditions are `Permission` and `Authorization`, nothing else |
| BLK-2 / D-2 | session-lifetime policy | OWNER-BLOCKED, latent | decide `EnableTimedOutCheck`; must follow D-1, never precede it |
| BLK-3 / D-3 | TX bodies (1555→71, 71, 815→377) uncaptured | EVIDENCE-BLOCKED | runbook scenarios S1/S3 authorized |
| BLK-4 | 82 manifest rows whose raw value *is* another `Opcodes` value | READY to register, blocked per-number | Increment 13 hazard register, then per-mapping decisions |
| BLK-5 | 734-byte `GAME_OPTION_SET_REQ` body | EVIDENCE-BLOCKED | full-body capture; no invented structure |
| BLK-6…13 | as inherited from Task 12 §6, unchanged | mixed | see roadmap §3/§4 |
| new | capture provenance for any verifying session | RUNTIME-BLOCKED | `connection_id` is empty on all 159 v1 intercept rows, so a future activation cannot be attributed unless it is captured with schema ≥ v3 |

Nothing in this increment was blocked by code. Nothing in it was claimed as client-runtime evidence.

## 11. Next executable increment

**Increment 11 (roadmap W4, PART 3.1):** make the two `default:`-branch shims agree on one numeric basis.
`ClientConnection.cs:1823` passes `wire` (raw) into `PackedAckMap.TrySendEmptyAck`, whose parameter is
named `wire` but whose every key and comparison is `(ushort)Opcodes.*` — logical values — while `:1827`
passes `num` (resolved) into `LobbyUnhandledHandle.TryHandle`. Behaviour is provably identical today only
because `wire == num` for every shipped connection; the moment any of those REQ numbers is activated
with a reshuffled wire, the raw-basis shim stops matching its own dictionary — 24 map entries plus the
10 hand-written branches, for exactly the opcode that was activated — and the stub ACK (or the StatSystem
save) silently stops happening. `LobbyUnhandledHandle`'s internal numeric labels still need source-level
verification before any claim about it. Constraint kept: no raw-number `case` labels, and where a shim's
packet semantics are unknown the existing behaviour is preserved and the blocker recorded. Increment 10's
`defaultBranch.Contains("PackedAckMap.TrySendEmptyAck(this, wire")` assertion is expected to change in
that increment, deliberately and as part of a scoped change — not by relaxing an expectation to pass.
