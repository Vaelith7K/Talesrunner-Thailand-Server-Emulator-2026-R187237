# Task 12 — Increment 9B: Register Integrity Patch & Architecture Decision Record

Delivered 2026-11-10, continuing from the committed Increment 9A
(`1ee6667` `Initial commit: TRTH server sources, tools, tests, configuration and Task 12 reports`).

**What this increment is:** the register correction that Increment 9A §3 proposed is now applied, the
chain-veto question (DG-03) has a recorded decision, DG-04/DG-01 have accepted directions with
implementation plans, and the Capture Owner Runbook is corrected so it no longer asks for evidence its
own instrument cannot produce.

**What this increment is not:** no mapping is activated, no gate moved, no capture was collected, no
server or client was started, and no promotion is allowed. **Task 12 remains incomplete.**

---

## 1. Constraint compliance

| Constraint | Status | Proof |
|---|---|---|
| RX/TX translation gates stay OFF | **Held** | [Conf.cs:210](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer/Conf.cs#L210) `EnableRxTranslation = false`, [:219](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer/Conf.cs#L219) `EnableTxTranslation = false`; `bin/settings.ini` still carries no translation key (absent ⇒ code default) |
| Approved RX/TX lists stay empty | **Held** | [`R187237OpcodeTable.cs:768`](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/R187237OpcodeTable.cs#L768) / [:773](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/R187237OpcodeTable.cs#L773) both empty; descriptor acceptance "register (gated) ⇒ 0 active pairs on both directions" passes |
| Runtime manifest and resolver code unchanged | **Held** | `R187237OpcodeTable.cs`, `OpcodeRxResolver.cs`, `OpcodeTxResolver.cs`, `MappingAdmissionCatalog.cs`, `ProtocolMappingDescriptor.cs`, `ProtocolProfile.cs`, `Opcodes.cs` are absent from `git diff --name-only` and byte-identical to `1ee6667` |
| No chain-guard change, no `ChainSafe` exception | **Held** | guard blocks (`OpcodeTxResolver.cs:49-56`, `OpcodeRxResolver.cs:47-55`, `MappingAdmissionCatalog.cs:111-118`) untouched; ADR-12-1 is documentation only |
| No Agent `Opcodes.cs` change, no internal Room namespace change | **Held** | neither appears in the diff |
| No Anti-Cheat / XIGNCODE change | **Held** | not touched |
| No database access or modification | **Held** | `database/` remains untracked and unopened; `git ls-files database` → 0 |
| No login experiment, no service start, no capture collection | **Held** | no `AgentServer`/`RoomServer` process was launched; the three capture files still read `2026-11-09 04:49:55.491` and intake re-proves `read-only : 11/11 inputs unchanged` |
| No fabricated evidence | **Held** | every new register `EvidenceRef` names an artifact that was re-read this increment (§2.3); no capture count was invented |
| Expected Part B results | **Matched, all eight** | §3.3 |
| "Do not adjust expected tests merely to make them pass" | **Held, with two disclosed fixture changes** | §4 — one expectation the patch necessarily moves, one selector that hard-coded a claim source. No other expectation was touched, and both changes are justified by measurement rather than by the desire for green |
| Build policy: build only if a production C# file changed and a build is necessary | **No full solution build run** | one production file did change, so compilation was verified directly: `run_descriptor_acceptance.sh` and `run_increment7_acceptance.sh` compile the real `LoginPathRegister.cs` with `csc` (`run_descriptor_acceptance.sh:12`) and link it against the real catalog/resolvers. A Release rebuild would produce an assembly whose only difference is inert data; per the increment's build rule it was not run, and that reasoning is recorded rather than hidden |

---

## 2. Part A — the exact register changes applied

Applied to [`LoginPathRegister.cs`](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/LoginPathRegister.cs):
`git diff --stat` = **9 insertions, 4 deletions in one file** (four row replacements + a five-line
comment). The patch was produced by the same anchor-checked script that generated the measured temp
variant, and the shipped file was `cmp`-verified identical to it.

| Row | Before | After | Fields changed |
|---|---|---|---|
| 2 | `Rx(2, 2, "eServer_LOGIN_OK_ACK", "csv:4; capture opcodes_seen.tsv:10 S->C len263", EvidenceClass.CaptureConfirmed, …)` | `Tx(2, 2, "eServer_LOGIN_OK_ACK", "csv:4; capture 13/13 records S->C len263 (opcodes_seen.tsv:10); emitter Send/LoginUserInfo.cs:20 target=263; sent Holders/LoginTrafficManager.cs:141", EvidenceClass.SourceVerified, …)` | direction helper, evidence class, evidence ref |
| 9 | `Rx(9, 9, … "csv:11; capture opcodes_seen.tsv:22 S->C len2", CaptureConfirmed, …)` | `Tx(9, 9, … "csv:11; capture 13/13 records S->C len2 (opcodes_seen.tsv:22); emitter Send/Login_NOTIFY_MY_UDP.cs:10 (opcode-only body); sent Packet/LoginHandle.cs:366", SourceVerified, …)` | as above |
| 16 | `Rx(16, 16, … "csv:18; capture opcodes_seen.tsv:4 S->C len35", CaptureConfirmed, …)` | `Tx(16, 16, … "csv:18; capture 13/13 records S->C len29\|35 (opcodes_seen.tsv:4); live emitter Send/LOGIN_AUTH_ACK_THAI.cs:12 (27+L); sent Packet/LoginHandle.cs:135; LoginCheck.cs:10 exists but is never constructed", SourceVerified, …)` | as above, plus the R-03 length correction and the R-02 dead-citation note |
| 18 | `Rx(18, 18, … "csv:20; capture opcodes_seen.tsv:7 S->C len259", CaptureConfirmed, …)` | `Tx(18, 18, … "csv:20; capture 13/13 records S->C len259 (opcodes_seen.tsv:7); emitter Send/LoginGenKey.cs:10 (2+256+1); sent Packet/LoginHandle.cs:294", SourceVerified, …)` | as above |
| **14** | `Rx(14, 14, "eServer_USER_CONNECTION_POSSIBLE", "csv:16; capture opcodes_seen.tsv:2 S->C len4", CaptureConfirmed, …)` | **unchanged**, with a five-line comment above it | none |

`BodyStatus.Partial`, `CollisionStatus.None` and `activationPermission: false` are unchanged on all four
rows — both helpers hardcode `activationPermission: false`
([:23, :28](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/LoginPathRegister.cs#L23)),
and the bodies are still not field-verified (2/18 are truncated past the v1 window).

The comment added over wire 14, verbatim:

```csharp
			// Wire 14 is left as declared Rx even though all 13 of its capture records are S->C
			// (opcodes_seen.tsv:2, len4): no emitter, dispatch case or serializer for 14 exists in this
			// tree, so its packet identity and the correct direction helper are both unresolved, and
			// flipping the helper alone would replace one unproven claim with another
			// (reports/Task12/Task12_Increment9A_Report.md section 2.5).
```

### 2.1 Register composition before → after

Measured by compiling the real register against the real catalog and dumping both scopes
(`probe`, same source list as `run_descriptor_acceptance.sh`):

| Scope | Before (`1ee6667`) | After (9B) |
|---|---|---|
| RX decisions / admitted / candidate / rejected | 25 / 5 / 19 / 1 | **21 / 5 / 15 / 1** |
| TX decisions / admitted / candidate / rejected | 3 / 0 / 2 / 1 | **7 / 0 / 6 / 1** |
| Total register rows | 28 | **28** (unchanged) |
| `ActivePairs` RX / TX | 0 / 0 | **0 / 0** |
| TX collisions surfaced | 1 (`chain risk 1555->71 (output is a key)`) | **1, same string** |
| `Tx(71, 1555)` GET_AVATAR_ACK status | `Rejected` (chain risk) | **`Rejected`, unchanged** |

Four rows moved; nothing was added, removed, admitted or activated.

---

## 3. Part B — reconciliation, in a temporary workspace first

### 3.1 Method and control validation

Two throwaway workspaces under `%TEMP%\task12_9b\` (`control`, `patched`), each carrying `tools/`,
`AgentServer/`, the capture inputs at their **repository-relative** paths (`bin/Logs/Agent/…`) and a copy
of `reports/Task12/evidence`, so the chain ran with its default relative arguments — the absolute-path
mistake recorded in 9A §4.1 is not repeated.

`control` (unpatched register) versus the committed 9A baseline, artifact by artifact:

| Result | Artifacts |
|---|---|
| **byte-identical** (15) | `capture_records.tsv`, `capture_vs_mapping.tsv`, `collisions.tsv`, `evidence_classification.tsv`, `name_matched_entries.tsv`, `opcode_observations.tsv`, `outstanding_evidence.tsv`, `promotion_review.md`, `promotion_review.tsv`, `promotion_review_summary.json`, `promotion_summary.json`, `register_reconciliation.tsv`, `rejected_rows.tsv`, `semantic_conflicts.tsv`, `sessions.json` |
| differ only in volatile fields (2) | `capture_records.json` → 1 field (`generated_at_utc`); `intake_manifest.json` → `generated_at_utc`, `root` (`"control"` vs `"TRTH_SERVER_20261028-main"`) and per-input `mtime`. Zero content fields differ; all 411 records are field-equal. |

The control therefore reproduces the published tree, so §3.2–§3.4 measure a real before/after.

### 3.2 Corpus-scale impact, `patched` vs `control`

| Artifact | Rows before | Rows after | Differing rows |
|---|---|---|---|
| `promotion_review.tsv` | 1484 | 1484 | **16** |
| `register_reconciliation.tsv` | 28 | 28 | **8** |
| `name_matched_entries.tsv` | 905 | 905 | **8** |
| `opcode_observations.tsv` | 38 | 38 | **0** |
| `evidence_classification.tsv` | 38 | 38 | **0** |
| `outstanding_evidence.tsv` | 1264 | 1264 | **0** |
| `collisions.tsv` | 393 | 393 | **0** |
| `capture_vs_mapping.tsv` | 24 | 24 | **0** |
| `rejected_rows.tsv` / `semantic_conflicts.tsv` | 0 / 0 | 0 / 0 | **0** |
| `capture_records.tsv` | 411 | 411 | **0** |

Identical to Increment 9A §4.3, row for row. Row counts never move: the correction **re-attributes**
claims (a flipped register row swaps the opposite direction's pairing from `manifest_identity` to
`register` and back), it does not create or destroy evidence.

### 3.3 The eight expected results — all matched, none adjusted

| Expected (9A §4.4, `dir_and_class`) | Required | Measured (temp) | Measured (real tree) |
|---|---|---|---|
| `agree` | 8 | **8** | **8** |
| `register_claim_has_no_capture_row` | 12 | **12** | **12** |
| `register_ahead_engine_body_proof_missing_only` | 1 | **1** | **1** |
| `register_ahead_of_engine` | 0 | **0** | **0** |
| `register_logical_not_exercised_by_capture` | 6 | **6** | **6** |
| `register_conflict_not_reproducible_from_capture` | 1 | **1** | **1** |
| `promotion_allowed` | 0 | **0** | **0** |
| automatic promotions | 0 | **0** | **0** |

Verdict tally over all 28 register rows: 8 + 12 + 1 + 6 + 1 = **28** ✓.

### 3.4 The five contradiction rows, before → after (from `register_reconciliation.tsv`)

| Wire | Before (control) | After (patched) |
|---|---|---|
| 2 | `C->S`, register `CaptureConfirmed`, engine columns empty → `register_claim_has_no_capture_row` | `S->C`, register `SourceVerified`, engine `SOURCE_VERIFIED`, blockers `tx_capture_taken_with_translation_disabled`, `every_captured_body_is_truncated`, `mapping_applied_not_stated_by_capture_schema` → **`agree`** |
| 9 | as above | `S->C`, engine `SOURCE_VERIFIED`, blockers `tx_capture_taken_with_translation_disabled`, `mapping_applied_not_stated_by_capture_schema` → **`agree`** |
| 14 | `C->S`, `CaptureConfirmed`, → `register_claim_has_no_capture_row` | **byte-identical row** — `C->S`, `CaptureConfirmed`, `register_claim_has_no_capture_row` (comment only; the parser reads no comments) |
| 16 | as wire 2 | `S->C`, engine `SOURCE_VERIFIED` → **`agree`** |
| 18 | as wire 2 | `S->C`, engine `SOURCE_VERIFIED`, truncated-body blocker → **`agree`** |

Four of the five direction contradictions are resolved; the fifth is preserved and its reason is now
recorded in the file itself, not only in a report.

### 3.5 What else moved, and whether anything moved unexpectedly

Global totals are unchanged, re-read from the real `promotion_review_summary.json`:
claims `register 28 / manifest_identity 183 / manifest_backlog 1260 / captured_wire 13`;
semantic `SOURCE_VERIFIED 579 / NAME_MATCHED 905`; numeric `CAPTURE_CONFIRMED 13 / SOURCE_VERIFIED 25 /
UNKNOWN 1446`; `collisions_by_kind.chain_risk 393`; `promotions_allowed 0`; `automatic_promotions 0`;
`runtime_modified false`; `manifest_modified false`.

Per-source buckets shift, and the shift is exactly the four rows moving home — the totals cancel:

| Bucket | Before | After |
|---|---|---|
| register semantic | `SOURCE_VERIFIED 14 / NAME_MATCHED 14` | `SOURCE_VERIFIED 18 / NAME_MATCHED 10` |
| register numeric | `CAPTURE_CONFIRMED 10 / SOURCE_VERIFIED 2 / UNKNOWN 16` | `CAPTURE_CONFIRMED 10 / SOURCE_VERIFIED 6 / UNKNOWN 12` |
| manifest_identity semantic | `NAME_MATCHED 149 / SOURCE_VERIFIED 34` | `NAME_MATCHED 153 / SOURCE_VERIFIED 30` |
| manifest_identity numeric | `SOURCE_VERIFIED 6 / UNKNOWN 177` | `SOURCE_VERIFIED 2 / UNKNOWN 181` |

Nothing else changed. `register_ahead_of_engine` stayed at 0 (it would have been 2 under the
direction-only variant, which is why 9A §3.1 recommends these eight fields); no claim crossed from
`NAME_MATCHED` to `SOURCE_VERIFIED` corpus-wide; no collision, outstanding-evidence item or observation
row moved.

### 3.6 Real evidence regeneration

After both temp comparisons succeeded, the chain was re-run against the real tree
(`node tools/capture_intake.js` → `evidence_classify.js` → `promotion_review.js`). The regenerated
artifacts are byte-identical to the measured `patched` workspace for 15 of 17, with only the two
volatile `.json` files differing (wall clock), and only these seven files change in the repository:
`capture_records.json`, `intake_manifest.json` (timestamp only), `name_matched_entries.tsv`,
`promotion_review.md`, `promotion_review.tsv`, `promotion_review_summary.json`,
`register_reconciliation.tsv`. `evidence_classification.tsv`, `collisions.tsv`,
`outstanding_evidence.tsv`, `opcode_observations.tsv`, `capture_vs_mapping.tsv`, `rejected_rows.tsv`,
`semantic_conflicts.tsv` and `sessions.json` are untouched.

---

## 4. Test results — all six suites

| Suite | Result |
|---|---|
| `bash tools/run_increment8_acceptance.sh` | **16/16** capture-intake selftest · **18/18** evidence-classify selftest · **16/16** increment-8 regression cases T01–T16 (first run: **14/16** — see §4.1) |
| `bash tools/run_descriptor_acceptance.sh` | **31 PASS / 0 FAIL** · `ALL DESCRIPTOR ACCEPTANCE CASES PASSED` (compiles the patched register) |
| `bash tools/run_rx_acceptance.sh` | **46 PASS / 0 FAIL** · `ALL ACCEPTANCE CASES PASSED`, incl. "rx chain guard rejects co-activation 1800->1203 + 1203->819" |
| `bash tools/run_tx_collision_proof.sh` | **32 PASS / 0 FAIL** · `TX COLLISION PROOF PASSED`, incl. "producer-blind: value 71 rewrites to 914 whatever packet emitted it" and "two INNER-namespace members also equal 71" |
| `bash tools/run_protocol_surface_acceptance.sh` | **62 PASS / 0 FAIL** · `PROTOCOL SURFACE ACCEPTANCE PASSED`, incl. `RMProtocol` underlying-type assertion and "TX chain guard still intact" |
| `bash tools/run_increment7_acceptance.sh` | **80 PASS / 0 FAIL** |

Three cases failed on the first post-patch run. Each was investigated to a cause, and the causes are
recorded here rather than smoothed over:

### 4.1 `descriptor acceptance` — "RX register totals" (1 failure)

`DescriptorAdmissionAcceptance.cs:103` pinned the register's RX composition at `25 / 5 / 19 / 1`. The
patch moves four rows out of RX scope, so the measured value became `21 / 5 / 15 / 1` (§2.1, computed
from the real catalog, not from the assertion). The per-row cases around it — `GET_AVATAR_REQ`,
`GAME_OPTION_GET_REQ`, `LIVE_MSG`, `GET_SERVER_TIME_REQ` and `LOG_OUT_REQ` admitted,
`GAME_OPTION_SET_REQ` candidate, `UDP_STATISTICS_NOTIFY` rejected — all still passed, which is what
establishes that the movement is composition, not classification.

**Change made:** the expectation updated to the measured `21 / 5 / 15 / 1`, **and** a TX-scope totals
check added (`7 / 0 / 6 / 1`), because the patch *writes into* TX and the suite said nothing about what
TX contains. Both are pinned with a comment naming the cause. No other case was altered; the new
assertion is a tightening, not a loosening.

### 4.2 `increment-8 regression` T11 — "the staged review made the identity claim the ledger can cite"

T11 stages `S->C 2→2` and selected `claim_source === 'manifest_identity'`. Before the patch the register
declared wire 2 as **C→S**, so the manifest's S→C pairing was uncovered and became the citable row; after
the patch the register itself owns `S->C 2→2`, the manifest pairing is suppressed by `registerKeys`, and
the row's source is `'register'`. This is 9A §4.3's re-attribution, arriving in a fixture that had
hard-coded which source would own the row. T11's actual subject — that an offline classification is
reversible and that reverting preserves history — is unaffected.

**Change made:** the selector now accepts either source for that pairing, with a comment stating why. The
rest of the case runs unchanged and passes, including `engine_review.promotion_allowed === 'no'` and the
tamper-detection step.

### 4.3 `increment-8 regression` T15 — "the decision ledger leaked into the real evidence tree"

This one was **my error, and the fence worked.** T15 asserts that no `decision_history*`,
`decision_state*` or `offline_decisions*` file exists under `reports/Task12/evidence`. My `node
tools/promotion_decide.js --verify` (run without `--out`, following the runbook's own §8.2 command block)
wrote `decision_history_verify.json` into the real evidence tree. The file was removed — it is transient
tool output created this session, untracked, and `--verify` regenerates it on demand — and T15 passes.
The runbook's §8.2 command block has been corrected to carry `--out "$TMP/decision_ledger"` with a note
about the fence (§5.6), so the next operator does not repeat it.

No expected test value was weakened to achieve any of this: after the two fixture corrections above, the
suites report 31 + 46 + 32 + 62 + 80 + (16 + 18 + 16) passing cases and **0 failures**.

---

## 5. Parts C and D — the decisions recorded

Full text: [`Task12_Increment9B_Architecture_Decision_Record.md`](file:///D:/TRTH_SERVER_20261028-main/reports/Task12/Task12_Increment9B_Architecture_Decision_Record.md)
(ADR-12-1 … ADR-12-6). Summary and current status:

| ADR | Subject | Status | One-line decision |
|---|---|---|---|
| **12-1** | DG-03, the unit of chain veto | **ACCEPTED** | **The whole-set veto applies to the exact mapping set proposed for activation, not to the entire offline backlog.** |
| **12-2** | DG-04, width/domain validation | **ACCEPTED** | an admission-time integrity check over each namespace's real domain; never a resolver change |
| **12-3** | DG-01 first half, namespace identity | **ACCEPTED** | a validated Namespace Registry grounded in declarations and ownership, replacing free-form scope strings |
| **12-4** | DG-01 second half + DG-02 | **DEFERRED** | multi-unit position identity and `AuthorProcess`/`EmitProcess` move only as a pair, and only once a written data model plus evidence entry condition exist |
| **12-5** | serializer-level wire identity | **REJECTED** | unsupported by source at three independent points (no association mechanism, four non-constant opcode arguments, serializers that are not single-valued) |
| **12-6** | what this increment changes at runtime | **NOTHING** | resolvers, catalog, descriptors and manifest byte-identical; gates off; lists empty |

The three rules that make ADR-12-1 testable rather than rhetorical:

1. **The runtime resolver stays fail-closed** — a chain-unsafe proposed set must still refuse to
   construct, with no partial build.
2. **Catalog and resolver must evaluate the same candidate set under equivalent chain-safety rules** —
   for a set S, `catalog(S).ActivePairs == resolver(S).pairs`. The predicate already matches
   (`keys.Contains(value)` on both sides); what is wrong today is that the catalog vetoes per descriptor
   and so can hand the runtime a pair the runtime would refuse to build. That disagreement, not the 393
   count, is DG-03.
3. **An individually safe pair is never admitted while its complete proposed set is unsafe.**

And the measurement that keeps the decision honest: the manifest holds **735 entries — 101 identity and
634 translations**. If all 634 were activated together, 196 RX and 196 TX pairs would satisfy
`output ∈ keys`. The 393 `collisions.tsv` findings are that hypothetical (plus one C→S finding from
register-declared pairings such as `858→653` joining the key space) — **they are not 393 vetoes of 393
separate proposals, and the 735 entries must never be scored as one candidate set.**

`{1555→71, 71→914}` remains blocked on both instruments, the chain guard is not disabled or weakened, and
no `ChainSafe` exception was introduced; any future exception needs its own exercised-capture evidence and
its own approval.

---

## 6. Part E — Capture Owner Runbook corrections

[`Task12_Increment8_CaptureOwnerRunbook.md`](file:///D:/TRTH_SERVER_20261028-main/reports/Task12/Task12_Increment8_CaptureOwnerRunbook.md),
now carrying an Increment 9B amendment banner. The existing safety rule ("turning capture on is not
turning translation on"), the §1 switch map, §3.3's prohibitions and every approval boundary are kept.

| § | Change | Reason (9A reference) |
|---|---|---|
| **3.0** (new) | two capture classes stated separately — **A** gates-off liveness, **B** mapping-exercised — with what each can prove and the approval each needs | D-1: the checklist merged two experiments with different ceilings |
| **3.1 rows 1a/1b** | `71` split into **1a: logical `1555` S→C, class A** (emitter `GET_AVATAR_ACK.cs:15`, trigger = the client must actually send `1800`) and **1b: `71`, class B, activation-approved** | §6.1 row 1: with the TX gate off the resolver returns its input, so a gates-off session can only ever show `1555` |
| **3.1 rows 2a/2b** | same split for **`815`** (class A, route is live at `ClientConnection.cs:506` → `LobbyHandle.cs:192`) vs **`377`** (class B) | §6.1 row 2 |
| **3.1 rows 3/4** | `1004` and `1200` explicitly marked **"class A, full body"** with the measured lengths (728..734 B; 23,846 B) and the settings that make them whole | §6.1 rows 3–4: the full-body requirement is preserved, not dropped |
| **3.1 row 9** | Room wrapper `10017` re-labelled **not collectable**; the "how to make them appear" column no longer offers an action | §6.1 row 9 |
| **3.1 rows 10/11** | Community/LBS inner payloads and wire `363` marked as byte-capture vs *not-a-capture* items | §6.2 D-5 |
| **3.2** | the N-3 sentence rewritten: four rows corrected, wire 14 deliberately preserved, and the reconciliation verdict named as the detector | Part A of this increment |
| **3.4** (new) | `mapping_applied=yes` explained as a runtime property: compiled approval-list entry → **rebuild** → gate on with separate activation approval → traffic that exercises the pair. States plainly that `settings.ini` cannot supply a mapping and that identity pairs cap at `SOURCE_VERIFIED` whatever the class | D-1/D-2; `OpcodeRxResolver.cs:70-72` |
| **3.5** (new) | E-4, E-6, E-7 marked **not captures**; **E-5 marked uncollectable with current instrumentation** — no `ProtocolDump` on the Akka Agent→Room path, none anywhere in `RoomServer/**`, and `10017` above the `wire >= 8192` client ceiling. No claim that `ProtocolDump` can capture Agent↔Room traffic | §6.1 row 9, §6.2 D-5 |
| **3.6** (new) | what a complete body does **not** prove: field-level types (E-2), packet identity (N-4's `1200` counter-example), or an identity pairing | §6.1 rows 4–5 |
| **4.3** | `SESSION.txt` gains **`surfaces_visited`** and **`emission_expected`**, each with the reason it exists | D-4 |
| **8.2** | ledger commands shown with `--out "$TMP/decision_ledger"` plus the T15 fence note | §4.3 above |

No server was started and no capture was collected while making these corrections; every new number in
them was read from the existing corpus or from source.

---

## 7. Runtime state verification (re-checked, not inherited)

| Guard | Result |
|---|---|
| `EnableRxTranslation` / `EnableTxTranslation` | both `false` at `Conf.cs:210` / `:219`; **absent** from `bin/settings.ini` ⇒ code default applies |
| `ApprovedRxEntries` / `ApprovedTxEntries` | both empty (`R187237OpcodeTable.cs:768`, `:773`); descriptor suite case "register (gated) ⇒ 0 active pairs on both directions" passes |
| Runtime manifest | `R187237OpcodeTable.cs` unchanged (735 `new Entry(` rows); not in the diff |
| Resolvers / catalog / descriptors | `OpcodeRxResolver.cs`, `OpcodeTxResolver.cs`, `MappingAdmissionCatalog.cs`, `ProtocolMappingDescriptor.cs`, `ProtocolProfile.cs` unchanged; not in the diff |
| `Opcodes.cs`, Room namespaces, Anti-Cheat | unchanged; not in the diff |
| Active pairs | `0` in both scopes (§2.1) |
| Promotion state | `promotions_allowed 0`, `automatic_promotions 0`, `runtime_modified false`, `manifest_modified false` |
| Decision ledger | 0 entries recorded; history chain `OK`; no ledger file present in the evidence tree (T15) |
| Capture inputs untouched | intake reports `read-only : 11/11 inputs unchanged`; `protocol_dump.tsv` / `opcodes_seen.tsv` / `intercept.txt` modification times still `2026-11-09 04:49:55.491` |
| No login experiment / no service started | confirmed: no `AgentServer` or `RoomServer` process was launched in this increment |

---

## 8. Git

Repository: the Increment 9A repository (no `git init` re-run); branch `master`; the neutral project
identity is used inline (`-c user.name="TRTH_SERVER" -c user.email="trth@localhost"`), and nothing was
written to `git config`.

Pre-commit checks, all run and inspected before committing:

| Check | Result |
|---|---|
| `git status` reviewed | 11 modified tracked files + 2 new files (the ADR and this report); nothing unrelated |
| `database/` not tracked | `git ls-files database` → **0**; `git check-ignore -v database` confirms the `.gitignore` rule |
| `md/15555.md` not tracked | → **0** matches |
| credentials / secrets / build artifacts staged | none — no `.sql`, `.log`, `.exe`, `credentials.txt`, `.env`; `bin/settings.ini` and `bin/hash.ini` remain ignored. A pattern scan over the whole tree matches 41 files, all pre-existing vendored `packages/*.dll` recorded as D-8 below, none added by this increment |
| `git diff --check` | 4 findings, all `trailing whitespace` on the four regenerated `promotion_review.tsv` register rows (23–26). It is a property of the generator, not of this patch: every data row ends with an empty final column, so the committed 9A baseline carries the same trailing tab on all 769 rows of that file (`promotion_review.tsv` HEAD=769 / WORK=769, `name_matched_entries.tsv` HEAD=489 / WORK=489). Rewriting generated evidence to silence a lint warning would move it away from the pipeline output, so it was left as produced |
| Line endings | `LoginPathRegister.cs` is LF in the blob and on disk and **stays LF**, so the patch adds no conversion. The machine-level `core.autocrlf=true` still means `* text=auto` paths smudge to CRLF on a fresh checkout, and the user's `*.tsv/*.md text eol=lf` rules still rewrite the 14 CRLF generated artifacts to LF — unchanged from the Increment 9A hand-back note, still open for a decision, and deliberately not "fixed" by touching file contents in this increment |

**Commit created for the Increment 9B changes** (code, tests, evidence, ADR, runbook):
`2fd03a189f4442996df8feb48d94fe2696db3731` — 12 files, +466 / −112, and this report deliberately
excluded. Changed files:

| File | Change |
|---|---|
| `AgentServer/AgentServer.Structuring.Opcode/LoginPathRegister.cs` | +9 / −4 — four rows corrected, wire 14 comment added |
| `tools/tests/DescriptorAdmissionAcceptance.cs` | +6 / −2 — RX totals corrected, TX totals check added |
| `tools/tests/increment8_regression.js` | +4 / −1 — T11 claim-source selector no longer hard-codes one source |
| `reports/Task12/Task12_Increment8_CaptureOwnerRunbook.md` | Part E corrections (§3.0, 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 4.3, 8.2) |
| `reports/Task12/Task12_Increment9B_Architecture_Decision_Record.md` | new — ADR-12-1 … ADR-12-6 |
| `reports/Task12/evidence/register_reconciliation.tsv` | 8 of 28 rows changed (§3.4) |
| `reports/Task12/evidence/promotion_review.tsv` | 16 of 1484 rows re-attributed (§3.2) |
| `reports/Task12/evidence/name_matched_entries.tsv` | 8 of 905 rows re-attributed |
| `reports/Task12/evidence/promotion_review.md` | regenerated rendering of the above |
| `reports/Task12/evidence/promotion_review_summary.json` | per-source buckets shift, totals unchanged (§3.5) |
| `reports/Task12/evidence/capture_records.json`, `intake_manifest.json` | `generated_at_utc` only |

This report is delivered in the commit immediately following `2fd03a189f4442996df8feb48d94fe2696db3731`,
plus one small accuracy amendment after that (a file cannot contain its own commit hash, and amending a
published commit is not done); those hashes are given in the hand-back message.

---

## 9. Remaining blockers, and the exact next increment

### 9.1 Closed by this increment

| Id | Was | Now |
|---|---|---|
| **B-14 / N-3** | five register rows contradict their own cited captures | **4 of 5 corrected in the shipped register** (wires 2, 9, 16, 18). Wire 14 re-scoped and documented in-file |
| **R-01** | `CaptureConfirmed` on identity S→C rows was a permanent over-claim | **closed** — those four rows now say `SourceVerified`, which is the ceiling the rule allows |
| **R-02** | `LoginCheck.cs:10` cited-shaped dead code | **closed as a citation item** — the row now states that `LoginCheck.cs:10` exists but is never constructed, and cites the live emitter |
| **R-03** | row 16 claimed one length where captures show two | **closed** — `len29\|35` |
| **DG-03 (decision half)** | "which instrument vetoes, over which set" undecided | **decided and recorded** (ADR-12-1). Implementation still pending |
| **DG-04 (direction half)** | width validation undecided | **decided** (ADR-12-2) with plan + acceptance criteria; not implemented |
| **Runbook D-1…D-5** | the runbook asked for impossible evidence | **corrected** (§6) |

### 9.2 Still open

| Id | Blocker | Status |
|---|---|---|
| **E-5 / N-4** | Room wrapper `10017` and inner Room opcode evidence | open and **uncollectable with the current instrumentation**; needs either a RoomServer-side dump instrument (code change + approval) or a client-side capture outside this workspace |
| **E-8 / E-9 / N-1** | mapping-exercised (`mapping_applied=yes`) rows | open; class B only — compiled approval-list edit + rebuild + **separate activation approval**. No such approval exists today |
| **E-1** | GET_AVATAR / GAME_OPTION answers on the wire | open, now correctly split: `1555`/`815` need a session that actually triggers them (never emitted in the corpus); `71`/`377` need class B |
| **E-2** | field-level layouts for 1456, 2050, 983, 653, 190, 815, 1004 | open; a complete body is not a layout (runbook §3.6) |
| **E-4** | authoritative R187237 client opcode name table | open-partial (the 2,450-row derived table names wires; confirmation of outer pairings still needs the independent artifact). Not a capture |
| **E-6 / E-7** | deployed binary identity of Room/LBS hosts; Community inner table | open. Not captures |
| **N-7** | 905 claims semantically `NAME_MATCHED`, 0 promotable | **unchanged by this increment** — which is the point: the patch is integrity, not progress |
| **N-8** | shipped `ProtocolDebug=true` deviates from the OFF-by-default rule | unchanged (`bin/settings.ini:29`) |
| **N-6 / DG-03 implementation** | catalog per-descriptor veto vs resolver whole-set throw | decision recorded; the change itself awaits its own increment and approval |
| **DG-01 / DG-02 second half** | multi-unit position identity, `AuthorProcess`/`EmitProcess` | deferred behind ADR-12-4's three entry conditions |
| **New — D-6** | the Increment 8 **Outstanding-Evidence inventory** still describes E-1 as a `71`/`377` capture, E-5 as "owner-side capture", and N-3 as "scheduled, not applied" | those rows now lag the corrected runbook and the shipped register. One-line updates proposed, **not applied** — the inventory was not in this increment's scope |
| **New — D-7** | machine-level `core.autocrlf=true` plus the agreed `.gitattributes` will, on a fresh clone, smudge the `* text=auto` C# paths to CRLF and the `eol=lf` evidence artifacts to LF | reported, not "fixed"; the fix is an attribute decision for the user, not a content rewrite in this increment |
| **New — D-8** | the tree still carries 41 vendored third-party binaries under `packages/` (`Akka*.dll`, `DotNetty*.dll`, `MySql.Data.dll`, `BouncyCastle.Crypto.dll`, …), all present in the initial commit | surfaced only by the post-commit scan for artifact patterns. Neither 9B commit added or touched them, and none is a credential or a local build output — they are NuGet restore sources. Left as found: removing them is a repository-policy decision, not part of this increment |

### 9.3 Exact next recommended increment

**Task 12 — Increment 9C: Namespace Registry and width-domain validation (offline only).**

1. Land ADR-12-2 first: derive each protocol namespace's numeric domain from its declaration
   (`RMProtocol` byte, `Opcodes`/`RoomOpcodes` int-backed flags, `eRoomAgentProtocol` inter-server range
   vs the client `>= 8192` ceiling, `WriteOP`'s `Convert.ToInt16`), and add the admission-time
   out-of-domain rejection to the offline catalog path only. Acceptance = ADR-12-2's five criteria, with
   all six suites required to pass **unchanged**.
2. Land ADR-12-3: replace the scope-string comparison with the registry, then re-measure N-4's 18
   Room-surface-at-wire claims and report the result (expected: no promotions, because the registry
   changes attribution, not evidence).
3. Then ADR-12-1's implementation increment: make the catalog's chain verdict set-level and add the
   `catalog(S).ActivePairs == resolver(S).pairs` equivalence test. Keep `{1555→71, 71→914}` failing, and
   re-run Increment 5 §1.2's single-pass proof rather than assuming it.
4. Fix the D-6 inventory lag with one-line edits.
5. Only after 1–4: ask for the class-B decision (E-8/E-9/N-1) *as an activation question*, and the
   E-5 instrumentation decision *as a tooling question*. Neither is answered by a capture session.

**Task 12 status: not complete.** Both gates are off, both approval lists are empty, active pairs are 0,
promotions allowed are 0, and every E-class evidence gap except the register-integrity items remains
open. This increment corrected the register, recorded four architecture decisions and made the capture
runbook technically honest; it activated nothing and authorized no login test.
