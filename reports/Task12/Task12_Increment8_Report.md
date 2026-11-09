# Task 12 — Increment 8 Report (Parts A–F)

Client: R187237 · Server: `D:\TRTH_SERVER_20261028-main` · Processed: 2026-11-10
Predecessor: `reports/Task12/Task12_Increment7_Report.md`

> **Increment 8 changed nothing that runs.** RX translation is OFF, TX translation is OFF,
> `ApprovedRxEntries` and `ApprovedTxEntries` are still empty, the R187237 manifest is byte-identical,
> no resolver or chain-guard code was edited, no Anti-Cheat/XIGNCODE code was touched, no login
> experiment was performed and no server was started. Everything delivered here is offline analysis
> plus documentation, verified by `tools/tests/increment8_regression.js` (16/16).
> **Task 12 is NOT complete.** See §11.

---

## 1. What Increment 8 was for

Increment 7 built the instrument (`ProtocolCaptureFullBody`, the v2 capture schema, the CSV name
table, the raw/logical diagnostics split) but produced no verdicts, because the corpus on disk
predates the instrument. Increment 8 builds the **judgement layer** over that corpus — offline,
reversible, and honest about what it cannot conclude — and then states exactly which evidence is
still missing and who has to collect it.

| Part | Deliverable | Where |
|---|---|---|
| A | Capture intake: normalize every artifact into one inventory, provenance-complete | `tools/capture_intake.js` |
| B | Evidence classification: two-axis ladder with strict promotion rules | `tools/evidence_classify.js` |
| C | Promotion review + reversible offline decision ledger with auditable history | `tools/promotion_review.js`, `tools/promotion_decide.js` |
| D | Outstanding evidence inventory (E-1…E-9, N-1…N-9) + blocker matrix | `reports/Task12/Task12_Increment8_OutstandingEvidence.md` |
| E | Capture owner runbook (9 capabilities) | `reports/Task12/Task12_Increment8_CaptureOwnerRunbook.md` |
| F | 16-case regression suite + full-suite run + Release rebuild + gate re-probe | `tools/tests/increment8_regression.js`, `tools/run_increment8_acceptance.sh`, this report |

Reproduce everything in one command:

```bash
bash tools/run_increment8_acceptance.sh
```

---

## 2. Part A — capture intake (results, not re-implemented)

`tools/capture_intake.js` reads only the shipped artifacts, in read-only mode, and writes only under
`--out`.

```
records        : 411   (protocol_dump 159, opcodes_seen 93, intercept 159)
rejected rows  : 0     (kept in rejected_rows.tsv, never discarded)
wires observed : 38    (C->S 15, S->C 23)
inputs         : 11 read, 0 modified, 11/11 hash-verified unchanged
sessions       : 3 intercept markers, 8 server-process boots correlated
schema         : dump-v1 / seen-v1 / intercept-v1
```

The properties that make Part B possible:

* **Nothing is dropped.** An unreadable direction is rejected *and* retained with
  `direction: unknown`, so it can never vote on an observation while staying in the inventory.
* **Nothing is invented.** Absent files are listed in `missing_inputs`; an absent `Info` log yields
  zero server processes rather than an assumed build.
* **`unknown` ≠ `false`.** A source that has no `truncated`/`mapping_applied`/`scope` column records
  `not_recorded`, which is an absence of statement — not a statement of absence. This distinction
  drives several Part B caps.
* **Dates are provenance.** A dump row carries a clock time and no date; it is dated only when
  exactly one intercept session window accepts it (`intercept_session_window`), else
  `no_session_window` / `ambiguous_multiple_session_windows` / empty. 121 of 411 records are
  window-ambiguous (N-9).
* **Bodies are content-addressed** (`hex_sha1`) so duplicates collapse visibly instead of inflating
  confidence.

---

## 3. Part B — evidence classification (results, not re-implemented)

`tools/evidence_classify.js` scores each of the 38 observed wires on **two independent ladders**:

```
numeric ladder  (was the wire number seen, and with what body?)
  UNKNOWN < NAME_MATCHED < SOURCE_VERIFIED < CAPTURE_CONFIRMED   (+ CONFLICT)
semantic ladder (is the Wire -> Logical pairing established?)
  name agreement alone caps at NAME_MATCHED
```

Assignments on the shipped corpus: `CAPTURE_CONFIRMED` 13, `SOURCE_VERIFIED` 25,
**admission-eligible 0**.

Rules that carry the increment ([evidence_classify.js:176](file:///D:/TRTH_SERVER_20261028-main/tools/evidence_classify.js#L176),
[:204](file:///D:/TRTH_SERVER_20261028-main/tools/evidence_classify.js#L204),
[:236](file:///D:/TRTH_SERVER_20261028-main/tools/evidence_classify.js#L236)):

1. Name agreement across CSV + enum + manifest never exceeds `NAME_MATCHED`.
2. `CAPTURE_CONFIRMED` needs the wire in a capture **and** one provably complete body.
3. **A TX capture taken while translation is disabled is capped at `SOURCE_VERIFIED`** — it proves
   the number the server put on the wire, not a reshuffled mapping.
4. Contradicting sources are `CONFLICT`, never a higher rank.
5. A capture whose own `scope` states a namespace other than `AgentServer/OuterGameProtocol` is not
   outer-protocol evidence and is capped — while a schema that states no scope is *not* treated as a
   contradiction.
6. The manifest pairing must actually have been **exercised** by the capture
   (`manifest_pair_not_exercised_by_capture`).
7. Nothing classification produces is written into a runtime approval list.

> `CAPTURE_CONFIRMED` on the numeric axis is a statement about **a number seen on a socket**. It is
> never, by itself, a statement that a Wire→Logical mapping is confirmed — which is precisely the
> distinction Part F case 08 pins.

---

## 4. Part C — promotion review (implementation and decisions)

### 4.1 What the review outputs

`tools/promotion_review.js` builds one row per claim from four claim sources
(`register`, `manifest_identity`, `manifest_backlog`, `captured_wire`) — **1,484 rows** in
`promotion_review.tsv`, each carrying:

`direction · raw_wire_opcode · logical_opcode · mapping_kind · process=AgentServer ·
namespace=OuterGameProtocol · server_name · claim_source · pkt_len_min/max/distinct ·
body_completeness · numeric_class · semantic_class · numeric_support · numeric_capture_refs ·
csv_name_at_raw · csv_name_evidence · enum_value_of_server_name · server_side_source_evidence ·
collisions · semantic_conflicts · name_namespace_basis · missing_promotion_requirements ·
blocked_because · promotion_allowed`

```
claims by source : register 28 · manifest_identity 183 · manifest_backlog 1260 · captured_wire 13
semantic classes : SOURCE_VERIFIED 579 · NAME_MATCHED 905
numeric classes  : CAPTURE_CONFIRMED 13 · SOURCE_VERIFIED 25 · UNKNOWN 1446
collisions       : 393 (all chain_risk) · semantic conflicts 0 · identity-observation clashes 24
still-name-only  : name_matched_entries.tsv — 905 rows
promotion_allowed: 0     automatic_promotions: 0
```

### 4.2 Why every promotion is blocked (measured census)

| blocked_because | rows |
|---|---|
| only name-level sources agree | 905 |
| no provably complete captured body | 1454 |
| semantic mapping not capture-confirmed | 1269 |
| collision chain_risk | 674 |
| identity pairing is name/spec-level only, no client opcode table confirms it | 215 |
| the only name at this wire is a Room-surface name, which does not confirm an outer mapping | 18 |
| the claimed name is itself a Room-surface name, so the claim is not an outer-protocol mapping | 18 |
| client spec does not name this wire as the claimed packet | 1 |

Rows carry several reasons at once; `missing_promotion_requirements` names the *specific* artifact
that would close each one, in the same row.

### 4.3 Guards added while building Part F (all inside the offline chain)

Part F's fixtures could express states the shipped v1 corpus cannot, and three of them exposed real
holes. Each fix is in an offline tool only — no runtime source was touched:

| # | Hole | Fix |
|---|---|---|
| 1 | Rule 5 and the review's namespace guard fired only when the *sole* namespace basis was `other`, so a wire mixing `not_recorded\|other` escaped. An absence was silently diluting a contradiction. | "includes `other` **and not** `outer`" in [evidence_classify.js:204](file:///D:/TRTH_SERVER_20261028-main/tools/evidence_classify.js#L204) and [promotion_review.js:376](file:///D:/TRTH_SERVER_20261028-main/tools/promotion_review.js#L376) |
| 2 | A claim whose **own** `server_name` is a Room-surface member (`eRoom_*`/`RM_*`/`eRoomAgentProtocol*`) could reach semantic `CAPTURE_CONFIRMED` from a numeric-only capture — an inner-namespace number laundered into an outer mapping. | third guard `claimNameIsInner` ([promotion_review.js:375](file:///D:/TRTH_SERVER_20261028-main/tools/promotion_review.js#L375), block at `:456`) |
| 3 | `blocked_because` is joined with `" ; "` but one message contained a bare `;`, so the field could not be split reliably. | message reworded; evidence regenerated |

Consequence: the 18 `RoomSurfaceName` claims in the shipped corpus now each carry an explicit
Room-surface block plus a `missing_promotion_requirements` entry, and the corpus was regenerated
byte-reproducible under test 12.

### 4.4 The gate is satisfiable, so "no" means evidence

Test 10(c) calls `reviewClaim()` with every axis genuinely satisfied — outer name at the wire,
dispatch case present, complete body, `mapping_applied=true` exercising exactly this pairing, no
collision, no inner-namespace name — and the engine answers `promotion_allowed = yes`.
The gate is therefore evidence-driven, not a hard-wired refusal. It reports 0 on the real corpus
because the real corpus has no such evidence, not because the code would never allow one.

### 4.5 The decision ledger

`tools/promotion_decide.js` is the only place an offline classification may be recorded, and it is
a ledger of human statements, not of machine promotions:

* **Attribution is mandatory.** `--actor`, `--reason`, `--evidence` and a target that exists in
  `promotion_review.tsv`; anything else is refused and writes nothing.
* **Contradicting the engine needs `--override-reason`**, and the entry stores
  `overrides_review: true` beside the untouched `review_row`.
* **Append-only + hash-chained.** `decision_history.jsonl` carries `prev_entry_sha1` from `GENESIS`
  and `entry_sha1` per line; `--verify` reports `BROKEN` (and exits non-zero) if any line is edited,
  reordered or removed. Test 11 proves this by editing a line and watching verification fail.
* **Reversible without deleting.** `--revert` appends a new entry that drops one decision from the
  effective stack, uncovering the decision it superseded, or falling back to the engine review when
  the stack empties. Reverting a revert is refused — it would rewrite history.
* **Input snapshot.** Each entry hashes the four evidence inputs; `--verify` lists decisions whose
  underlying evidence moved afterwards.
* **Write fence.** `--out` inside `AgentServer/`, `RoomServer/`, `bin/` or the solution file is
  refused outright (test 15 proves it).
* **No batch, no automatic mode.** `automatic_promotions: 0` is a constant, not a tally.

**Offline decisions recorded in this increment: none.** No human has yet been given the reviewed
evidence, and an agent asserting a classification would be exactly the fabrication the increment
forbids. The capability is delivered and tested in temp directories; `reports/Task12/evidence/`
contains no ledger files by design.

---

## 5. Part D — updated blocker matrix

Full detail, per item: what exists, what is missing, how to collect it, direction, session context,
whether a full body is required, which blocker it closes, and whether separate approval is needed —
`reports/Task12/Task12_Increment8_OutstandingEvidence.md` (§1 at-a-glance, §2 E-1…E-9 + N-1…N-9,
§3 approval matrix, §4 closeable-offline list).

| ID | Item | Status | Closes | Approval |
|---|---|---|---|---|
| E-1 | S→C full-body capture of `GET_AVATAR_ACK` (71) and `GAME_OPTION_GET_ACK` (377) | OPEN | B-05, B-12 | Yes — owner capture |
| E-2 | Field-level body layout for 1456, 2050, 983, 653, 190, 815, 1004 | OPEN | B-05 | Yes — client artifact and/or decode |
| E-3 | Full-length bodies for 1004 (728–734 B) and 1200 (23,846 B) | OPEN-PARTIAL | B-14 → B-05 | Yes — owner capture (v2) |
| E-4 | Authoritative R187237 client opcode name table | OPEN-PARTIAL (self-supplied CSV-derived only) | B-10 names, B-13 meaning | Use: no · Confirmation: yes |
| E-5 | Room wrapper 10017 + inner `RoomOpcodes` capture | OPEN (10017 absent from every artifact) | B-04, B-09 | Yes — owner capture |
| E-6 | Deployed `NetMsg.dll` / `NetMsg.LBS` / `Akka.dll` hashes **from Room and LBS hosts** | OPEN | B-06 residual | Yes — host access |
| E-7 | Target client Community inner-payload table | OPEN | B-09 | Yes — client artifact |
| E-8 | Post-translation liveness (1761/217 arrival + `LastPingTime` refresh) | OPEN-PARTIAL | B-08 | Yes — activation approval + login run |
| E-9 | One capture holding both bases for the aligned symbols | OPEN | B-12/B-13 promotion, non-regression proof | Yes — activation approval |
| N-1 | 24 identity-observation clashes | measured; resolution evidence OPEN | semantic axis of non-identity pairs | Yes — activation approval |
| N-2 | Whole corpus is `dump-v1` (no `truncated`/`cap_len`/`mapping_applied`, 256-byte window) | OPEN | B-05, B-12, E-1, E-3 | Yes — owner capture |
| N-3 | 5 register direction rows contradict their cited capture; 24 claims have data only in the opposite direction | CLOSED-OFFLINE (fix available, not applied) | register integrity | Yes — it is a source edit |
| N-4 | 18 claims whose only client name at that wire is `eRoom_*` | OPEN (now explicitly blocked by guard) | B-04, B-09, DG-02 | Yes — same as E-5 |
| N-5 | Wire 363 (C→S, 35 B, complete) is unnamed in the 2,450-row client table | OPEN | B-10 completeness | Yes |
| N-6 | 393 `chain_risk` collision findings | OPEN — **not closeable by capture** | DG-01…DG-04 | Architecture decision, not evidence |
| N-7 | 905 claims still semantically `NAME_MATCHED`; 0 promotable | OPEN | admission catalog | Yes — E-1+E-2+E-3+E-4+E-9 combined |
| N-8 | Shipped default `ProtocolDebug=true` vs the runbook's "diagnostic capture OFF by default" | OPEN (documented deviation) | Part E correctness | Yes — approval to change `Conf.cs`/`settings.ini` |
| N-9 | 121/411 records fall in windows shared by more than one session | OPEN | provenance of capture-derived promotions | No — runbook labelling |

Unresolved Task 12 blockers inherited from Increments 1–7 and still open:
**B-04, B-05, B-06, B-08, B-09, B-10, B-12, B-13, B-14, DG-01…DG-04.** None was closed by
Increment 8; several became *precisely measurable*, which is the difference this increment had to
offer.

---

## 6. Part E — capture owner runbook

Location: `reports/Task12/Task12_Increment8_CaptureOwnerRunbook.md` (§§1–9, switch map,
`SESSION.txt` template, R187237 identification test).

1. Enabling diagnostic capture safely — §1, with pre-flight, verify-from-log, two escape hatches, rollback
2. Configuring the capture size limit — §2, the rule plus the measured 64 KiB justification
3. Collecting the required packet directions — §3, per-session checklist and what a session must NOT include
4. Preserving complete original files — §4, the two silent corruptors, exact hand-back bundle, `SESSION.txt`, integrity
5. Identifying the correct R187237 session — §5
6. Importing captures with `capture_intake.js` — §6
7. Reviewing results with `evidence_classify.js` — §7
8. Inspecting promotion decisions — §8 (review + ledger)
9. Exporting the evidence report — §9

The runbook's central split, stated first and enforced throughout:
**diagnostic capture ≠ protocol translation.** Capture observes numbers on a socket; translation
rewrites them. Every capture setting the runbook turns on is OFF by default in `Conf.cs`, and the
runbook never asks for `EnableRxTranslation`/`EnableTxTranslation` — turning those on is a separate,
individually approved decision (§1.4, §3.3).

---

## 7. Part F — test results

### 7.1 New suite: `tools/tests/increment8_regression.js` — 16/16 PASS

| # | Case | What it pins |
|---|---|---|
| 01 | valid complete capture import | v2 header detection, 0 rejections, `truncated=false` (not `unknown`) from the writer's `no`, `mapping_applied=true`, `namespace_basis=outer`, `body_status=present`, `hex_sha1` + source-file sha1 provenance, client version 2498 read from the boot log, and honest dating: no fabricated date without a window, `no_session_window` outside one, `intercept_session_window` inside one |
| 02 | truncated capture cannot qualify for semantic promotion | `all_captured_bodies_truncated`, cap at `SOURCE_VERIFIED`, every review row blocked with "no provably complete captured body", missing list names the full-length body |
| 03 | missing client version | the absent `Info` log is listed in `missing_inputs`, no `client_ver` is fabricated, zero server processes inferred, the capture row survives attributed to no session, nothing promotes |
| 04 | unknown direction | `unparsable_direction` rejection recorded and counted, row kept with `direction: unknown`, the raw value never passed through, and it votes on no observation |
| 05 | unknown/foreign namespace | a `RoomServer/InnerRoomProtocol` scope caps the wire and blocks every claim; a schema with **no** scope column (`not_recorded`) must *not* be read as a contradiction |
| 06 | duplicate capture records | 3 identical rows → 1 independent source file, 1 distinct body hash, support counted not merged, and the promotion verdict is byte-identical to the single-row run |
| 07 | conflicting opcode observations | two logicals on one wire → `CONFLICT`, `admission_eligible: no`, 0 allowed |
| 08 | numeric capture confirmation without semantic promotion | (a) 1800 seen with a complete body → numeric `CAPTURE_CONFIRMED` + `manifest_pair_not_exercised_by_capture`, semantic blocked; (b) identity TX pair captured with translation off → `tx_capture_taken_with_translation_disabled` cap, "identity pairing is name/spec-level only"; neither bundle promotes anything |
| 09 | NAME_MATCHED remains NAME_MATCHED | 20 sampled uncaptured shipped claims replayed against a bundle about other wires keep `NAME_MATCHED`/`UNKNOWN`, appear in `name_matched_entries.tsv`, and promote nothing |
| 10 | explicit promotion with complete provenance | unattributed decision refused and writes nothing; a blocked review needs `--override-reason`; the accepted entry keeps actor/reason/override reason/2 evidence refs/≥4 input hashes/`GENESIS` chain link/`overrides_review: true`/the untouched `review_row`; **and the engine gate is satisfiable — with every axis satisfied it says `yes`** |
| 11 | reversible offline classification | supersede → revert uncovers the earlier decision → revert the last one hands the verdict back to the blocked engine review; history is append-only (4 entries, original still on disk); revert-of-revert refused; `--verify` OK, then `BROKEN` + non-zero exit after one edited line |
| 12 | original evidence remains unchanged | capture inputs byte-identical before/after the whole chain; a temp-dir run leaves the real tree untouched; the published `opcode_observations.tsv`, `evidence_classification.tsv` and `promotion_review.tsv` are **byte-reproducible** from the inputs; `inputs_modified: 0`, `drifted_files: []` |
| 13 | runtime mapping manifest remains unchanged | 6 mapping-bearing sources byte-identical for the whole suite; `new Entry("` count still 735 |
| 14 | Approved RX/TX entries remain empty | both lists still empty read-only; no `.Add/.Insert/.Remove/.Clear/.AddRange` anywhere in `AgentServer`/`RoomServer`; the four chain tools contain no write call targeting runtime code |
| 15 | no implicit runtime activation | `EnableRxTranslation`/`EnableTxTranslation`/`ProtocolCaptureFullBody` false in `Conf.cs` and not `true` in `settings.ini`; gate-bearing files byte-identical; the gate→`ProtocolProfile.Create`→`FromManifest`→`ApprovedRx/TxEntries` chain intact (empty lists ⇒ zero active pairs); a runtime-tree `--out` is refused; no ledger file leaked into the real evidence tree |
| 16 | CSV inner-namespace names cannot become outer semantic confirmations | an `eRoom_*` name at the wire caps the semantic class, is displayed in `csv_name_at_raw`, noted as `csv_name_from_inner_namespace` and blocked; the same claim with an outer name **does** confirm (so it is the guard, not a blanket block); a claim whose own name is Room-surface is separately blocked; all 18 shipped `RoomSurfaceName` claims stay blocked with the guard text |

### 7.2 All suites, run after the deliverable was complete

| Suite | Result |
|---|---|
| `tools/run_increment8_acceptance.sh` → `capture_intake_selftest.js` | **16/16** |
| `tools/run_increment8_acceptance.sh` → `evidence_classify_selftest.js` | **18/18** |
| `tools/run_increment8_acceptance.sh` → `increment8_regression.js` | **16/16** |
| `tools/run_rx_acceptance.sh` | **46 PASS / 0 FAIL** |
| `tools/run_descriptor_acceptance.sh` | **30 PASS / 0 FAIL** |
| `tools/run_tx_collision_proof.sh` | **32 PASS / 0 FAIL** |
| `tools/run_protocol_surface_acceptance.sh` | **62 PASS / 0 FAIL** |
| `tools/run_increment7_acceptance.sh` | **80 PASS / 0 FAIL** |

The new runner is `tools/run_increment8_acceptance.sh` (three Node suites, no compilation).

---

## 8. Release rebuild

```
MSBuild.exe TR_SERVER.sln -t:Rebuild -p:Configuration=Release -v:m -nologo
exit code 0 · 0 errors · 123 pre-existing warning lines (CS0618/CS0649/CS0169/CS0414/CS0660/CS0661)
outputs: AgentServer.exe · RoomServer.exe · CommunityAgentServer.exe · LoadBalanceServer.exe ·
         RelayServer.exe · TRServerSetup.exe · bin\bin\LocalCommons.dll
log: reports/Task12/build/ReleaseRebuild_Increment8.log
```

The build touches **only** compiled output. `bin/settings.ini`, `Conf.cs` and
`R187237OpcodeTable.cs` hash-identical before and after (`sha1sum -c`, no failures).
No project file, no source file and no settings key was modified by Increment 8.

---

## 9. Post-build gate verification (independent, via reflection)

`powershell -File tools/post_build_gate_probe.ps1` reads the freshly built `bin/AgentServer.exe`
itself — it does not read the source it is meant to double-check:

```
EnableRxTranslation       = False          EnableTxTranslation      = False
ProtocolDebug             = True           ProtocolCaptureFullBody  = False
ProtocolCaptureMaxBytes   = 65536          ProtocolDumpMaxFileBytes = 8388608
ProtocolDumpKeepRotations = 4              ClientProfileId          = 'R187237'

All manifest rows      = 735
ApprovedRxEntries      = 0        ApprovedTxEntries   = 0
profile.Create(..,false,false).Rx.Count = 0   .Tx.Count = 0   profile.Disabled.Tx.Count = 0
distinct enum values probed = 754
identity violations Rx = 0        identity violations Tx = 0
```

Requested independent verification, item by item:

| Requirement | Verified by | Result |
|---|---|---|
| RX translation OFF | probe (`EnableRxTranslation=False`) + T15 (`Conf.cs`, `settings.ini`) | ✅ |
| TX translation OFF | probe (`EnableTxTranslation=False`) + T15 | ✅ |
| Approved RX/TX entries empty | probe (0 / 0) + T14 (declaration + no writers) | ✅ |
| Runtime profiles contain zero active mappings | probe: `profile.Create(…,false,false).Rx/.Tx.Count = 0`, `Disabled.Tx.Count = 0`; T15: the only feed into a resolver is `FromManifest(…)` → the approval lists, which are empty | ✅ |
| Resolver identity behavior unchanged | probe: 754 distinct enum values, **0** identity violations Rx and Tx; `run_rx_acceptance` 46/46; `run_descriptor_acceptance` 30/30 | ✅ |
| Anti-Cheat / XIGNCODE untouched | no file matched in the diff scope; `EnableXignCode=false` read from the real boot log in the intake corpus; no test or tool edits it | ✅ |
| Agent `Opcodes.cs` untouched | T13 byte-hash guard | ✅ |
| Internal Room namespaces untouched | `Room RoomOpcodes members = 266`, `eRoomAgentProtocol members = 313`, `WRAP_ROOM_REQ = 10017`, `NetMsg RMProtocol members = 39 (Byte, max 39)` — all identical to the Increment 7 probe; T13 covers both Room `Opcodes.cs`/`RoomOpcodes.cs` copies | ✅ |
| No client login experiment | nothing in this increment opens a socket; every suite is Node-over-files or csc-compile-and-run-headless | ✅ |
| No AgentServer/RoomServer started for testing | the probe loads the assembly by reflection only; no process was launched | ✅ |
| Database untouched | no SQL, seed, schema or connection-string file was read or written; the offline chain takes no DB parameter | ✅ |
| No runtime mapping / manifest modification | T12 (`inputs_modified: 0`, byte-reproducible), T13 (6 mapping files byte-identical, 735 rows), T14/T15 | ✅ |
| No chain-guard change | `run_rx_acceptance` chain-guard cases and `run_descriptor_acceptance` chain-guard cases pass unchanged | ✅ |
| No fabricated captures or external evidence | T03 (absent log ⇒ `missing_inputs`, nothing inferred), T12 (byte-reproducibility from the shipped inputs) | ✅ |
| No promotion from completeness or CSV matching alone | T02, T08, T16; `automatic_promotions: 0`; 0 rows allowed | ✅ |

---

## 10. Exact external evidence still required

Nothing below has been collected. Nothing below will be collected by this workspace. Each item maps
to §5 and to the runbook section that tells the owner how to produce it.

1. **A v2-schema, full-body capture bundle** (`ProtocolCaptureFullBody=true`,
   `ProtocolCaptureMaxBytes` ≥ 65536, `ProtocolDumpMaxFileBytes=0`) covering, per session, with a
   `SESSION.txt`: **C→S** `GET_AVATAR_REQ` 1800, `GAME_OPTION_SET_REQ` 1004; **S→C** `GET_AVATAR_ACK`
   71, `GAME_OPTION_GET_ACK` 377, the 1004 and 1200 responses at full length, and the Room wrapper
   10017 — closing E-1, E-3, E-5, N-2 and the numeric half of N-1. *(Approval: owner-side capture.)*
2. **Field-level body layout** for wires 1456, 2050, 983, 653, 190, 815, 1004 — E-2. *(Client
   artifact and/or decode.)*
3. **An independent, authoritative R187237 client opcode name table** — the artifact that can turn
   the 215 identity claims and the 905 `NAME_MATCHED` claims into anything more — E-4, N-5, N-7.
4. **Deployed `NetMsg.dll` / `NetMsg.LBS` / `Akka.dll` hashes from the Room and LBS hosts** — E-6.
5. **Target client Community inner-payload table** — E-7.
6. **Post-translation liveness capture** (1761/217 arrival, `LastPingTime` refresh) — E-8. Requires a
   *separate* activation decision plus a login run; not requested here.
7. **One capture holding both bases for the aligned symbols** (`logical=498 raw=498` untranslated and
   `logical=498 → raw=1478` with `mapping_applied=yes, truncated=no`) — E-9. Requires the same
   separate activation decision.
8. **Not evidence, and unsolvable by capture:** the 393 `chain_risk` collision findings (N-6 / DG-01…
   DG-04) need an architecture decision about descriptor admission, and N-8 needs a decision on
   whether the shipped `ProtocolDebug=true` default becomes OFF.
9. **Closeable here but deliberately not done:** N-3 — 5 register direction rows contradict the
   captures they cite; the fix is a `LoginPathRegister.cs` edit and is scheduled, not applied
   silently, because a register is a claim the review consumes.

**No offline classification decision has been recorded.** The ledger is empty until a named human
reads `promotion_review.tsv` and decides.

---

## 11. Task 12 status and recommended Increment 9

**Task 12 is not complete.** R187237 login compatibility is still unproven end-to-end: both
translation gates are OFF, both approval lists are empty, every runtime resolver is identity, and
0 of 1,484 claims is promotable on current evidence. Increments 1–8 have made the state exact;
they have not made it sufficient.

Recommended Increment 9, in the order that unblocks the most per unit of risk:

1. **Hand the review to the owner and get the bundle (items 1 + 3 of §10).** Everything capture-based
   is downstream of it. Point them at the runbook §1–§5; nothing in that step needs a translation
   decision, so it is the cheapest real progress available.
2. **Fix the register direction contradictions (N-3) — 5 rows — under approval,** then re-run
   `capture_intake → evidence_classify → promotion_review` and re-check `register_reconciliation.tsv`
   (today: 4 agree / 16 no capture row / 1 body-proof missing / 6 logical-not-exercised / 1 conflict
   not reproducible). This is the only blocker closeable with zero external evidence.
3. **Re-run the chain on the new v2 bundle** and let the numeric axis fill in. Expect wires to move
   from `truncation_unstated_by_capture_schema` to a real `truncated=no`, and only then start asking
   whether a pairing is exercised.
4. **Decide the chain-risk architecture question (N-6, DG-01…DG-04)** — offline, design-only. Until
   it is answered, 674 claims are blocked by a property of the admission model rather than by
   missing data, so no amount of capture will move them.
5. **Record explicit offline classifications** in `promotion_decide.js` — per pair, attributed, with
   evidence refs — producing an admission *proposal* list. Still no runtime change.
6. **Only then, and as a separate individually-approved decision,** a single-pair pilot:
   `ApprovedRxEntries` + `EnableRxTranslation`, E-8/E-9 liveness capture, and a non-regression proof
   for the aligned Room symbols. Until 5 and 6 have explicit approvals, the gates stay as they are.

Deliverables added by Increment 8:
`tools/capture_intake.js` · `tools/evidence_classify.js` · `tools/promotion_review.js` ·
`tools/promotion_decide.js` · `tools/tests/increment8_regression.js` ·
`tools/run_increment8_acceptance.sh` · `reports/Task12/Task12_Increment8_OutstandingEvidence.md` ·
`reports/Task12/Task12_Increment8_CaptureOwnerRunbook.md` · `reports/Task12/evidence/` (17 artifacts,
byte-reproducible) · `reports/Task12/build/ReleaseRebuild_Increment8.log` · this report.
