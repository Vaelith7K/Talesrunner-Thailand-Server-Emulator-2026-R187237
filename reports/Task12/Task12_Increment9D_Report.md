# Task 12 — Increment 9D Report: DG-03 Exact Activation-Set Whole-Set Veto

Status: **delivered, offline only. Task 12 is NOT complete.**
RX/TX translation remains **disabled**, both runtime approval lists remain **empty**, and nothing was activated.

Decision implemented: **ADR-12-1** (ACCEPTED) — *"the whole-set veto applies to the exact mapping set proposed
for activation, not to the entire offline backlog."*
([Task12_Increment9B_Architecture_Decision_Record.md:18](file:///D:/TRTH_SERVER_20261028-main/reports/Task12/Task12_Increment9B_Architecture_Decision_Record.md#L18))

---

## 1. Preflight commit and safety verification

All preflight conditions passed before any file was edited. Measured, not assumed:

| Condition | Measured result |
|---|---|
| HEAD at start | `67f0c7eb858c6d3a102dec85357612b65d6ff99d` — "Task 12 Increment 9C: deliver the increment report" |
| `c87c0c31959f8968da83e9bdb8b7adcddb981ec1` is an ancestor | yes (`git merge-base --is-ancestor`) |
| `b1a35b9` is an ancestor | yes — full hash `b1a35b9657e6396d86f89e63104469fc376d215c` |
| `67f0c7e` is an ancestor | yes — full hash `67f0c7eb858c6d3a102dec85357612b65d6ff99d` |
| Working tree clean | yes (`git status --porcelain` empty) |
| `Conf.EnableRxTranslation` | `false` ([Conf.cs:210](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer/Conf.cs#L210)) |
| `Conf.EnableTxTranslation` | `false` ([Conf.cs:219](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer/Conf.cs#L219)) |
| `ApprovedRxEntries` | empty ([R187237OpcodeTable.cs:768](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/R187237OpcodeTable.cs#L768)) |
| `ApprovedTxEntries` | empty ([R187237OpcodeTable.cs:773](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/R187237OpcodeTable.cs#L773)) |
| Manifest rows | 735 `new Entry(` rows = 101 identity + 634 translation |
| Active mappings | 0 — `FromManifest(true).Count == 0` on both directions, because the lists are empty |
| 9C registry present and unchanged | `ProtocolNamespaceRegistry.cs` blob identical to `c87c0c3`; 11 rows |
| 9C domain validator present and unchanged | `ProtocolDomainValidator.cs` blob identical to `c87c0c3` |
| ADR-12-1 status | **ACCEPTED** |
| `{1555 → 71, 71 → 914}` blocked | yes — the unmodified `OpcodeTxResolver` constructor throws "TX mapping chain detected" |

No discrepancy was found, so no unrelated state was repaired.

---

## 2. Existing architecture and the exact candidate-set flow

### 2.1 The four populations are four different things

| # | Population | Where it lives | Size at 9D start | Is it an activation set? |
|---|---|---|---|---|
| 1 | Offline manifest rows | [R187237OpcodeTable.cs:26](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/R187237OpcodeTable.cs#L26) `All` | 735 (101 identity / 634 translation) | **No.** ADR-12-1 explicitly forbids scoring it as one |
| 2 | Catalog descriptors + per-row verdicts | [MappingAdmissionCatalog.cs](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/MappingAdmissionCatalog.cs) `Validate()` | 28 register rows per scope, split in-scope / excluded | **No.** A per-row evidence ledger over a backlog |
| 3 | The exact set proposed for ONE activation operation | **did not exist as an object before this increment** | — | This is the missing population |
| 4 | Pairs actually supplied to a runtime resolver | `ApprovedRxEntries` / `ApprovedTxEntries` → `FromManifest` | 0 and 0 | Yes, and it is empty |

### 2.2 The production activation path, traced from source

```
bin/settings.ini [Server]
  -> Form1.cs:646-649          Conf.EnableRxTranslation / EnableTxTranslation
  -> ClientConnection.cs:90    ProtocolProfile.Create(Conf.ClientProfileId, Conf.EnableRxTranslation, Conf.EnableTxTranslation)
  -> ProtocolProfile.cs:31-34  OpcodeRxResolver.FromManifest(rx) / OpcodeTxResolver.FromManifest(tx)
  -> FromManifest              R187237OpcodeTable.ApprovedRxEntries / ApprovedTxEntries   (both empty)
  -> constructor               builds the map, drops identity, throws on conflict, runs the chain guard
```

Evidence: [Form1.cs:646](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer/Form1.cs#L646),
[ClientConnection.cs:90](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Network.Connection/ClientConnection.cs#L90),
[ProtocolProfile.cs:31](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/ProtocolProfile.cs#L31),
[OpcodeRxResolver.cs:70](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/OpcodeRxResolver.cs#L70),
[OpcodeTxResolver.cs:72](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/OpcodeTxResolver.cs#L72).

**The admission catalog is not on this path at all.**

### 2.3 `ActivePairs` is provably NOT the runtime activation set

A grep for `ActivePairs` across every `.cs` file in the repository returns only its own declaring file
(property, assignment, and doc comments) plus the offline suites. There is **no production consumer**.
The relationship was therefore not assumed; it was measured, and the 9D suite asserts it directly:

> `PASS E: ActivePairs is an offline ledger product, NOT the runtime activation set (1 offline vs 0 live)`

The fixture builds a catalog whose `ActivePairs.Count == 1` while `ProtocolProfile.Create(...)` yields
`Rx.Count == 0` from the same working tree.

### 2.4 Where the exact candidate set was lost, broadened or evaluated differently

Five concrete defects, all in the pre-9D source:

1. **Broadened population.** The catalog's collision sets ran over
   `mapped = _inScope.Where(d => !d.IsIdentity)` — the *whole in-scope backlog*
   ([MappingAdmissionCatalog.cs:184](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/MappingAdmissionCatalog.cs#L184)).
   A row could be vetoed for colliding with a row nobody proposed to activate. This is the ADR-12-1 unit error.
2. **Per-row verdict instead of whole-set.** Only the upstream row was `Rejected`
   ("chain risk: co-activation blocked"); the downstream half of `{1555→71, 71→914}` stayed `Candidate`.
   ADR-12-1 rule 2 was violated: a catalog reader could be shown one approved pair the runtime would refuse to build.
3. **Silent identity drop.** Both constructors `continue` on `raw == logical`, so the map they build is not
   the set they were handed, and nothing recorded the difference.
4. **Silent duplicate collapse.** The resolver dictionary keeps one entry per key, so an *exact* repeated pair
   vanished without any finding. (A *conflicting* duplicate does throw.)
5. **No set identity.** Neither instrument could answer "which exact entries were proposed / evaluated /
   would be supplied". There was no snapshot, no provenance and no fingerprint.

### 2.5 A safe runtime boundary does exist — but it is pairs-only

The resolver constructors already fail closed correctly: they build a local map, throw on a conflicting key,
run the whole-set chain guard, and only then assign the private field
([OpcodeRxResolver.cs:26](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/OpcodeRxResolver.cs#L26),
[OpcodeTxResolver.cs:28](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/OpcodeTxResolver.cs#L28)).
No mapping becomes reachable on failure. What that boundary cannot see is descriptors: it receives
`IEnumerable<KeyValuePair<ushort,ushort>>`, so namespace, domain and evidence are unavailable there.
This is the integration gap recorded in section 5, and it is why no new activation path was invented.

---

## 3. DG-03 contract and implementation design

Three additions, one refactor, zero changes to the resolvers.

### 3.1 `ActivationCandidateSet` — the canonical snapshot (new)

[ActivationCandidateSet.cs:53](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/ActivationCandidateSet.cs#L53)

One immutable object describing one proposal for one scope. It carries `Process`, `Namespace`, `Direction`,
the resolved `ScopeNamespaceId`, a mandatory `Provenance`, and three pair views derived from **one** projection:

* `Proposed` — every member, in proposal order, identity pairs and repeats included.
* `ResolverPairs` — `InputKey → OutputValue` per member: literally what a constructor would be handed.
* `TranslationPairs` — the non-identity subset: what the constructor's map would hold.

`InputKey`/`OutputValue` ([:84](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/ActivationCandidateSet.cs#L84))
are now the single direction projection; the catalog's private `Key`/`Value` delegate to them
([MappingAdmissionCatalog.cs:161](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/MappingAdmissionCatalog.cs#L161)),
so the two instruments cannot drift apart on which side is the input.
`ScopeMatches` ([:105](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/ActivationCandidateSet.cs#L105))
is likewise the one scope-identity rule; the catalog's `NamespaceMatches` delegates to it, and it uses the
9C registry's own `SameScope` for registered identities.

### 3.2 `ActivationSetVeto` — the one whole-set contract (new)

[ActivationSetVeto.cs:172](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/ActivationSetVeto.cs#L172)

`Evaluate(set, ledger)` collects categorized findings and accepts only when there are none. Two forms:

* **with a ledger** — the catalog path. Member reasons are inherited verbatim; set rules are recomputed.
* **`Evaluate(set)`** ([:162](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/ActivationSetVeto.cs#L162)) —
  the pairs-only boundary form. Runs the identical set rules, then fails closed with
  `activation-set:evidence-unavailable`. It can never accept.

Set rules, in order: unregistered scope → empty proposal → exact duplicate pair → ambiguous key →
shared target → chain risk → per-member findings. **All** applicable findings are reported; none is
converted into another, and the first one never short-circuits the rest.

`Chains` ([:308](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/ActivationSetVeto.cs#L308))
is the ADR-12-1 predicate over the exact set: exclude identity pairs (as the constructors do), collect the
input keys, and report every pair whose output is one of those keys — **together with the downstream pairs
that consume it**, which the constructors' exception message does not name.

### 3.3 `MappingAdmissionCatalog.ProposeActivation` — the catalog boundary (new)

[MappingAdmissionCatalog.cs:172](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/MappingAdmissionCatalog.cs#L172)

```csharp
var set = new ActivationCandidateSet(Process, Namespace, Direction, proposed, provenance);
return ActivationSetVeto.Evaluate(set, Validate().Decisions);
```

The proposal is snapshotted once. `Validate()` is used only as the **evidence ledger**; its backlog-derived
set rules are deliberately not inherited.

### 3.4 The one refactor inside `Validate()` — and why it changes no verdict

To let a proposal be judged on its own membership, a member's own verdict had to be recoverable separately
from the backlog's set rules. `AdmissionDecision` gained `EvidenceStatus`, `EvidenceReason` and
`RejectedBySetRule` ([:22](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/MappingAdmissionCatalog.cs#L22)),
and the three set-rule branches moved from the middle of the evidence chain to an overlay applied afterwards
([:273](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/MappingAdmissionCatalog.cs#L273)).

Equivalence argument, case by case:

* `Conflict` / `Unknown` were already checked before the set branches and are `Rejected`; the overlay is
  skipped for any `Rejected` member, so their reasons are unchanged.
* `IsIdentity` is `Candidate`, and identity descriptors are never in `ambiguous`/`shared`/`chain` because
  those sets are built from non-identity rows only — so the overlay cannot fire on them.
* Every other row that the old code rejected via a set branch now reaches the same branch through the
  overlay, with the same status, the same reason string, and the same precedence
  (ambiguous → shared → chain).

Measured confirmation: all seven pre-existing suites pass unchanged, including the descriptor suite's
exact register totals (RX 21/5/15/1, TX 7/0/6/1) and the protocol-surface suite's DG-01 assertion that
`ActivePairs.Count == 2`. **No assertion was weakened, and no expected count was adjusted.**

### 3.5 What was deliberately not done

No `ChainSafe` exception. No global two-sided veto. No weakening of the constructor guard. No second
translation point. No change to `Resolve`. No new activation path. No manifest, approval-list, gate,
database, Anti-Cheat or XIGNCODE change.

---

## 4. Exact-set identity and immutability guarantees

| Guarantee | Mechanism | Asserted by |
|---|---|---|
| Nothing is filtered on the way in | `Proposed` keeps identity pairs and repeats; a `null` member throws instead of being dropped | D, G |
| Nothing is deduplicated | an exact repeated pair is a `duplicate-pair` rejection, and both copies stay in `EvaluatedPairs` | F, G |
| The caller cannot mutate the snapshot | defensive `ToArray()` + `Array.AsReadOnly`; `IList.IsReadOnly` is true and `Add` throws `NotSupportedException` | D |
| Clearing the caller's list afterwards changes nothing | the snapshot owns its own array | D |
| One projection, not two rebuilds | `ResolverPairs == Proposed.Select(Project)` and `TranslationPairs == ResolverPairs.Where(non-identity)` | D |
| Order is part of identity | the SHA-256 digest covers scope, provenance and every member field in order; re-ordering changes the digest but not the chain verdict | D |
| Member identity includes evidence | `MemberIdentity` covers process, namespace, direction, both numbers, packet name, evidence ref, evidence/body/collision class and permission — so the DG-01 payload-position duplicate stays two members | F |
| Provenance is mandatory | blank provenance throws `ArgumentException` | G |
| The rejection result keeps the input | `Verdict.Set` is the snapshot; `EvaluatedPairs` is always the full proposed pair list, even on rejection | A, D, G |

The four questions §4.3 requires to be answerable are answered by four distinct properties:
`Set.Proposed` (proposed), `Verdict.EvaluatedPairs` (evaluated), `Verdict.ApprovedPairs` (would be supplied
if activation were separately authorized — empty on rejection), and `Verdict.Accepted` (whole-set outcome).
`Verdict.PermittedPairs` additionally applies the operator's `ActivationPermission`, and is empty for every
register fixture, which is what keeps "accepted" from being read as "activated".

---

## 5. Catalog/runtime consistency proof — and the integration gap

### 5.1 What is proven

The 9D suite hands **the same snapshot object** to both forms and to the real, unmodified constructors:

> `PASS E: both boundaries were handed the same immutable snapshot object, not two rebuilt sets`
> `PASS E: ProposeActivation produces the identical snapshot for the identical proposal`
> `PASS E: the exact evaluated pair set is identical at both boundaries  [1555->71,71->914]`
> `PASS E: identical chain-risk verdict and identical reason details at both boundaries`

`BoundaryEquivalence` then runs seven sets (TX chain, TX single, RX safe, RX ambiguous, RX chain,
identity-only, empty) through the shared contract and the real constructor, asserting that the constructor
fails exactly when the veto finds a map-level defect and names the same defect class. The constructor's
precedence is respected: a conflicting key throws before the chain guard runs, so ambiguity wins when both
are present, while the veto reports both.

For every set the constructor accepts, the suite probes **all 65536 inputs** and asserts the resolver
translates exactly the proposal's own non-identity pairs and nothing else:

> `PASS E/RX safe: across all 65536 inputs the boundary translates exactly the proposal's own 2 non-identity pair(s) and nothing else`

And for an accepted set, `ApprovedPairs` **is** the resolver input:

> `PASS E: for an accepted set, ApprovedPairs IS the resolver input and the map holds exactly its 2 translations`
> `PASS E: translate-once semantics unchanged - an output is never re-resolved`

This is how ADR-12-1 rule 2 (`catalog(S).ActivePairs == resolver(S).pairs`) is realized. The ADR's
`catalog(S)` means "the catalog evaluated on the set S"; that is `ProposeActivation(S).ApprovedPairs`.
The pre-existing `AdmissionReport.ActivePairs` is a *backlog* product with no `S` parameter, and changing it
would break the protocol-surface suite's DG-01 assertion, so it was left exactly as it was.

### 5.2 The integration gap — stated, not claimed complete

**The runtime portion is not complete.** Production still flows
`ProtocolProfile.Create → FromManifest → the empty approval lists`. There is no descriptor-carrying
activation entry point, and the existing constructor cannot enforce namespace, domain or evidence because
it receives pairs only. Attaching the full veto there would require changing the constructor signature,
`FromManifest` and `ProtocolProfile` — i.e. inventing the activation path this increment is not authorized to
create. Per §5 of the specification, the shared contract and the offline proof were delivered instead.

Two assertions record the gap in the suite itself, so it cannot be mistaken for a completed integration:

> `PASS E: INTEGRATION GAP - the pair-only boundary form can never accept, because a resolver-shaped boundary has no evidence ledger`
> `PASS E: INTEGRATION GAP - production still flows ProtocolProfile.Create -> FromManifest -> empty approval lists; no descriptor-carrying activation path was invented`

### 5.3 Documented divergences (all one-directional: the veto is stricter, never weaker)

| Case | Resolver constructor | `ActivationSetVeto` | Why |
|---|---|---|---|
| Empty proposal | builds an empty map | rejects `activation-set:empty` | an empty proposal is not a successful activation |
| Exact repeated pair | silently collapses it | rejects `activation-set:duplicate-pair` | set identity must not be silently repaired |
| Shared target (two inputs → one output) | not checked | rejects `activation-set:shared-target` | the catalog's existing set rule, preserved |
| Identity pairs | dropped from the map | kept in `Proposed`/`ResolverPairs`, excluded from map-level rules | mirrors the constructor exactly where it matters |
| Member absent from the ledger | not applicable | rejects `activation-set:member-not-admitted` | the catalog is the evidence authority; a proposal cannot introduce an unjudged member |

The last row is a real limitation: a ledger-less member gets no domain check, because the domain verdict is
inherited from the ledger rather than recomputed. It still fails closed. Recomputing domain for unseen
members is listed as future work, not silently assumed here.

---

## 6. Chain-risk detection results

The ADR-12-1 example, evaluated as an exact two-member proposal:

```
ChainRisk/activation-set:chain-risk: chain risk 1555->71: output 71 is the input of 71->914
in the same proposed activation set [1555->71, 71->914]
```

* Whole set **rejected**; `ApprovedPairs` and `PermittedPairs` both empty — neither pair is individually
  admitted out of the rejected set.
* Category is `ChainRisk`, **not** Domain, **not** Namespace, **not** Evidence.
* Both involved pairs are named, and the reason states the rule and the set it was evaluated over.
* Each member additionally keeps its own evidence finding ("name match alone is insufficient" and
  "body not verified"), so mixed causes are all reported rather than merged into the chain reason.
* The unmodified `OpcodeTxResolver` still throws for the same pairs, and the manifest still has no
  `Logical == 914` row (the chain-terminator proof from Increment 5 is retained).

Section A of the suite: **10 PASS / 0 FAIL**. Section F (behaviour preservation): **6 PASS / 0 FAIL**.

---

## 7. Safe-subset and unrelated-manifest tests

**Safe subset.** `{1555→71}` proposed alone produces **no** chain finding, even though `71→914` exists in
both the manifest and the catalog backlog. Its verdict comes only from its own evidence:

> `PASS B: {1555->71} alone is NOT a chain: 71->914 is in the manifest and the backlog, but not in this proposal`
> `PASS B: the verdict comes from this row's own evidence  [Evidence/activation-set:member-not-admitted: name match alone is insufficient [1555->71]]`

The suite also asserts the *contrast* that makes this meaningful: the backlog ledger still marks that same
row `Rejected / "chain risk: co-activation blocked" / RejectedBySetRule`, while its `EvidenceStatus` is
`Candidate`. The proposal demonstrably did not inherit the backlog verdict. And the test states explicitly
that a non-chain verdict is not an activation approval — `ApprovedPairs` empty, approval list empty, gate false.

An evidence-clean single row (`1800→1203`) **is** accepted as a set while still carrying no permission.

**Unrelated candidates.** `{1800→1203, 858→653}` is accepted with the full 735-row manifest present,
including its `71→914` row. The manifest is frozen by §5, so the "adding unrelated offline rows" experiment
was run against the **offline backlog the ledger is computed from**, which is the population that actually
influenced the old verdict. Four rows were added: two that make *both* proposal members collide in the
backlog (a chain and a shared target), one foreign namespace, one wrong direction. The suite first asserts
that the backlog really does reject both members, then asserts the unchanged proposal's verdict, reasons,
digest, evaluated pairs and approved pairs are **identical** to the baseline:

> `PASS C: the added offline rows really do reject BOTH members in the backlog ledger (chain + shared target)`
> `PASS C: adding unrelated offline rows leaves the unchanged proposal's verdict, reasons, digest and pairs identical`

Section B: **8 PASS / 0 FAIL**. Section C: **5 PASS / 0 FAIL**.

---

## 8. Whole-set rejection behaviour

A three-member proposal `{815→377, 1555→71, 71→914}` — one unrelated member plus the chain:

* the whole set is rejected;
* `ApprovedPairs.Count == 0`: the unrelated `815→377` is **not** returned as a safe subset;
* `Set.Proposed` still holds the exact three members in order, and `EvaluatedPairs` is exactly
  `[815->377, 1555->71, 71->914]`;
* re-ordering the proposal changes the digest (so it is provably a different proposal) but not the chain verdict.

The known DG-01 defect is handled the same way without touching the old behaviour: two descriptors that
differ only outside the pair identity still produce `ActivePairs.Count == 2` from `Validate()` (the
pre-existing assertion is intact), while `ProposeActivation` refuses the duplicated proposal with
`activation-set:duplicate-pair` and zero approved pairs.

Section D: **10 PASS / 0 FAIL**.

---

## 9. Evidence / domain / namespace / chain rejection separation

Five categories, never converted into one another:

| Category | Codes used | Source of the reason text |
|---|---|---|
| `Namespace` | `namespace-not-registered` | the 9C DG-01 code and the ledger's reason, verbatim |
| `Domain` | `out-of-domain:client-wire-ceiling`, `out-of-domain:signed-writeop`, … | the 9C DG-04 reason, verbatim; the code is the stable prefix |
| `Evidence` | `activation-set:member-not-admitted`, `activation-set:evidence-unavailable` | the member's own `EvidenceReason`, verbatim ("no evidence", "conflict: unresolved routing/semantics", "name match alone is insufficient", "body not verified") |
| `SetIntegrity` | `activation-set:empty`, `:duplicate-pair`, `:out-of-scope`, `:ambiguous-key`, `:shared-target` | new, set-level |
| `ChainRisk` | `activation-set:chain-risk` | new, exact-set level |

A mixed four-member TX proposal (one out-of-domain row, one no-evidence row, and the chain pair) reports
**all** of them at once: one `Domain` finding carrying both DG-04 reasons, three `Evidence` findings, and one
`ChainRisk` finding naming both pairs — with the exact four-member input identity preserved and zero approved
pairs. The suite asserts that every domain code still starts with `out-of-domain:`, that "no evidence"
survives verbatim, and that the chain finding keeps its own code.

Fail-closed cases individually asserted: empty proposal (deterministic and stable across calls), repeated
identity pair (both copies retained, reason reports "2 times"), conflicting key, unregistered namespace,
out-of-domain pair, `Conflict` evidence, `Unknown` evidence, foreign-namespace member, ledger-less member,
null member, and blank provenance.

Section G: **20 PASS / 0 FAIL**.

---

## 10. Regression suite results

All suites were run from the project root in Git Bash, then **re-run against the committed tree**
(`HEAD = e4d4c5ab8b40a7287dd0900f16c48aaa12c51ba2`, `git status --porcelain` empty, `git diff HEAD` zero lines,
so the content under test is byte-identical to the commit). Counts below are from that second run.

| Exact command | Exit | PASS | FAIL |
|---|---|---|---|
| `bash tools/run_increment9d_acceptance.sh` | 0 | **89** | 0 |
| `bash tools/run_increment9c_acceptance.sh` | 0 | 88 | 0 |
| `bash tools/run_increment7_acceptance.sh` | 0 | 80 | 0 |
| `bash tools/run_increment8_acceptance.sh` | 0 | 50 | 0 |
| `bash tools/run_rx_acceptance.sh` | 0 | 46 | 0 |
| `bash tools/run_tx_collision_proof.sh` | 0 | 32 | 0 |
| `bash tools/run_descriptor_acceptance.sh` | 0 | 31 | 0 |
| `bash tools/run_protocol_surface_acceptance.sh` | 0 | 62 | 0 |
| `node tools/namespace_registry.js --check` | 0 | `check: OK` | — |

Total: **478 PASS / 0 FAIL** across the eight suites.

New 9D suite breakdown: A 10, B 8, C 5, D 10, E 24, F 6, G 20, Safety 6 = **89**.

Notes on method, recorded honestly:

* The first sweep used `node tools/tests/increment8_regression.js` directly and reported 16 PASS. That is
  only the third of the three suites the increment-8 runner wraps; the correct command is
  `bash tools/run_increment8_acceptance.sh`, which reports **50 PASS / 0 FAIL**. The instrument was corrected
  and the suite re-run; the 16 was not reported as the increment-8 result.
* "Against the committed tree" here means a clean working tree verified identical to `HEAD`. A detached
  worktree was not used because two suite inputs are untracked shipped artifacts
  (`bin/bin/Akka.dll` for the serializer probe, `bin/settings.ini` for the increment-8 gate cases); copying
  them into a scratch tree would have tested a reconstruction rather than the real workspace.
* No existing assertion was weakened, deleted or re-expected. The only edits to existing files are the two
  new compile lines in five runners, the two new `<Compile>` entries in the csproj, and the additive catalog
  changes in section 3.4.
* Running the 9C suite re-emits `reports/Task12/evidence/namespace_registry_digest.tsv`; the tree was still
  clean afterwards, so the regeneration is byte-identical.

---

## 11. Release build result and warning comparison

Production C# changed, so the full solution was rebuilt:

```
"/c/Program Files (x86)/Microsoft Visual Studio/18/BuildTools/MSBuild/Current/Bin/MSBuild.exe" \
  TR_SERVER.sln -t:Rebuild -p:Configuration=Release -nologo -v:m -clp:WarningsOnly
EXIT 0
```

* Errors: **0**
* Warnings: **123** lines — CS0169 ×55, CS0414 ×24, CS0649 ×21, CS0219 ×9, CS0618 ×6, CS0661 ×4, CS0660 ×4
* Log: `reports/Task12/build/ReleaseRebuild_Increment9D.log` (gitignored, like the 9C and 8 logs)
* Baseline: `reports/Task12/build/ReleaseRebuild_Increment9C.log`, also 123 lines. After normalizing the
  repo-root prefix and sorting, `diff` reports **no difference** — the warning population is identical.
* **0** diagnostics name `ActivationCandidateSet.cs`, `ActivationSetVeto.cs`, `MappingAdmissionCatalog.cs`,
  `ProtocolNamespaceRegistry.cs` or `ProtocolDomainValidator.cs`.
* No source content was edited to silence a warning.

The build ran on the same content that was then committed (the commit introduced no further edit), so it
describes the committed tree. Dash-style MSBuild switches are required in Git Bash; `/p:`-style switches are
mangled into paths and produce `MSB1008`.

---

## 12. Gate and approval-list verification after commit

Measured on `HEAD = e4d4c5a`:

| Item | Result |
|---|---|
| `Conf.EnableRxTranslation` | `false` (Conf.cs:210) |
| `Conf.EnableTxTranslation` | `false` (Conf.cs:219) |
| `ApprovedRxEntries` | empty (R187237OpcodeTable.cs:768) |
| `ApprovedTxEntries` | empty (R187237OpcodeTable.cs:773) |
| Manifest rows | 735 |
| `FromManifest(true).Count` | 0 on both directions |
| `bin/settings.ini` | untracked, untouched — mtime 2026-11-09 21:45:47, before this increment; no `Enable*Translation = true` |

Blob equality between `67f0c7e` (9C) and `HEAD` — **SAME** for every file this increment was forbidden to change:

`OpcodeRxResolver.cs`, `OpcodeTxResolver.cs`, `ProtocolProfile.cs`, `R187237OpcodeTable.cs`,
`LoginPathRegister.cs`, `ProtocolNamespaceRegistry.cs`, `ProtocolDomainValidator.cs`,
`ProtocolMappingDescriptor.cs`, `Conf.cs`.

`git diff --name-only 67f0c7e HEAD` lists exactly the 11 intended files and nothing else. No database file,
no `md/15555.md`, no secret, no credential and no capture artifact was staged or committed; a scan of the
staged diff for `password|connstr|secret|credential|15555.md|database/` returned nothing.

Prohibited activities: no server startup, no client startup, no login test, no packet experiment, no
translation enabling, no approval-list change, no database access, no Anti-Cheat/XIGNCODE change, no
external capture or credential collection. The resolver constructors exercised by the suite are test-local
instances with `enabled:true` — the established Increment 5/6 fixture pattern — and `Conf` is only read.

---

## 13. Git commits and final working-tree state

Implementation and tests were committed separately from the report, following the 9B/9C practice.
Identity was supplied inline (`-c user.name="TRTH_SERVER" -c user.email="trth@localhost"`); no local or
global Git configuration was modified, and no commit was amended.

| Commit | Contents |
|---|---|
| `e4d4c5ab8b40a7287dd0900f16c48aaa12c51ba2` | "Task 12 Increment 9D: exact activation-set whole-set veto" — 11 files, 1047 insertions, 24 deletions |

This report is delivered in the commit immediately after `e4d4c5a`, which deliberately excludes it (the same
practice as Increment 9B/9C): a file cannot contain its own commit hash, and a published commit is not
amended. That second hash is given in the hand-back message. No third commit was needed: every measurement
in this report was taken on the committed tree `e4d4c5a`, and no source or test was edited afterwards.

Files in the implementation commit (added-line counts are `git show --numstat`):

```
A  AgentServer/AgentServer.Structuring.Opcode/ActivationCandidateSet.cs      (156)
A  AgentServer/AgentServer.Structuring.Opcode/ActivationSetVeto.cs           (338)
M  AgentServer/AgentServer.Structuring.Opcode/MappingAdmissionCatalog.cs     (+70 / -24)
M  AgentServer/AgentServer.csproj                                          (+2 Compile entries)
M  tools/run_descriptor_acceptance.sh                                      (+2 source lines)
M  tools/run_increment7_acceptance.sh                                      (+2 source lines)
M  tools/run_increment9c_acceptance.sh                                     (+2 source lines)
M  tools/run_protocol_surface_acceptance.sh                                (+2 source lines)
M  tools/run_tx_collision_proof.sh                                         (+2 source lines)
A  tools/run_increment9d_acceptance.sh                                     (30)
A  tools/tests/ActivationSetVetoAcceptance.cs                              (441, 89 checks)
```

The four new files end without a final newline, so `wc -l` reports one less than Git (155/337/29/440).
`git diff --check` reports nothing for them; the missing terminator is recorded here rather than silently
"fixed", because changing it would have required a second production edit after the measured build.

Pre-commit checks: `git diff --check` exit **0**, `git diff --cached --check` exit **0**, staged names and
staged diff reviewed before committing.

**Line endings:** no file changed its line endings. `git ls-files --eol` reports `i/lf w/lf` for all six
new/changed C# and shell files, and a byte count of CR in each is **0**. Git printed
`LF will be replaced by CRLF the next time Git touches it` advisories for the seven modified tracked files;
that is the existing `core.autocrlf=true` setting describing a *future checkout*, not a conversion performed
by this commit — the index and the working tree are both LF, before and after. No mass conversion was run.

Final working tree: **clean** (`git status --porcelain` empty).

---

## 14. Remaining blockers and recommended next increment

**Task 12 is not complete.** DG-03's offline contract is delivered and tested; the runtime integration is not.

Open items, in dependency order:

1. **DG-03 runtime integration (the gap in section 5.2).** A descriptor-carrying activation entry point does
   not exist. The smallest safe design is an operator-gated factory that accepts an `ActivationCandidateSet`,
   runs `ActivationSetVeto.Evaluate(set, ledger)`, and only on acceptance constructs the resolvers from
   `Verdict.ApprovedPairs` — leaving `Resolve`, `FromManifest` and the empty approval lists untouched.
   Creating it is an activation-path change and needs its own explicit authorization; this increment
   deliberately did not invent it.
2. **Ledger-less members get no domain check.** A proposal member the catalog has never judged fails closed
   on evidence, but its numbers are not domain-checked. Either require every member to be a catalog
   descriptor (current behaviour, documented) or recompute DG-04 for unseen members. Needs a decision.
3. **DG-01 second half.** `Validate()` still duplicates a payload-position-only difference into
   `ActivePairs` (the protocol-surface assertion depends on it). The veto now refuses such a proposal, but
   the underlying pair-identity model is unchanged.
4. **B-04 inner-namespace target tables remain UNKNOWN.** The outer resolvers still do not handle inner
   namespaces; no inner namespace can be activated.
5. **Evidence still gates everything.** All 28 register rows carry `ActivationPermission = false`, the TX
   chain rows are still `NameMatched`/`BodyUnknown`, and both approval lists are empty. No pair is close to
   an activation decision on evidence grounds.

**Recommended next increment: 9E — the gated activation entry point.** Implement item 1 behind the existing
`Conf` gates, with the veto as a mandatory pre-construction step, plus item 2's decision. It must remain
offline-testable and must not populate an approval list or open a gate without a separate, explicit
activation authorization.