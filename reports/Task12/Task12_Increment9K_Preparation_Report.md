# Task 12 — Increment 9K Preparation Report: R187506 Opcode Intake Verification

**Active target Client:** `R187506`
**Historical reference Client:** `R187237`
**Repository:** `D:\TRTH_SERVER_20261028-main` · branch `master`
**Baseline HEAD at the start of this increment:** `fabcadd0d05443e93b204a528c94132c1c3486cb`
**Nature of the increment:** offline preparation and verification only. No live capture, no build
change, no mapping change, no gate change (§11).

> **Headline result.** `csv/R187506/trgame_opcode.csv` is a well-formed, complete opcode table of the
> same size and the same 2450 names as the R187237 file, but it is **not equivalent to it**: 2015 of
> the 2450 names sit on different opcode numbers, and the `Wire` (payload-signature) column is empty
> throughout. Everything the repository has so far — the instrument's name table, the R187237 name
> manifest, the register's curated claims — remains R187237-scoped. **R187506 runtime compatibility is
> not established by this increment and is not claimed anywhere in it.**

---

## 1. Scope

| PART | Task | Result |
|---|---|---|
| A | Verify `csv/R187506/trgame_opcode.csv` and compare it with `csv/trgame_unpacked_opcode.csv` | **done** — §3, §4 |
| B | Verify the Increment 9J Git handback from Git objects | **done** — §5, all checks pass |
| C | Prepare the R187506 operator runbook from the actual source | **done** — §6, new file |
| D | This report | **done** |
| E | Relevant offline validation + report-only commit | **done** — §7, §9 |

Nothing in 9K modifies protocol behaviour. No file under `AgentServer/`, `RelayServer/`,
`RoomServer/`, `CommunityAgentServer/`, `LoadBalanceServer/`, `LocalCommons/` or `tools/` was changed.

---

## 2. Baseline state

| Item | Value |
|---|---|
| HEAD at baseline | `fabcadd0d05443e93b204a528c94132c1c3486cb` (= 9J Commit B) |
| Branch | `master` (`refs/heads/master`) |
| Working tree at baseline | clean of tracked modifications; untracked: `csv/R187506/`, `reports/Task12/Task12_Increment9E_Report.md`, `reports/Task12/Task12_Increment9F_Evidence_Readiness_Report.md`, `reports/Task12/Task12_Increment9F_ReadinessMatrix.tsv` |
| New input from the Owner | `csv/R187506/trgame_opcode.csv` — 106 926 bytes, mtime 2026-11-11 15:42, untracked |
| Gate state verified before starting | `EnableRxTranslation=false` (`AgentServer/AgentServer/Conf.cs:210`), `EnableTxTranslation=false` (`:219`), `ApprovedRxEntries` / `ApprovedTxEntries` empty (`AgentServer/AgentServer.Structuring.Opcode/R187237OpcodeTable.cs:768`, `:773`), zero `ActivationFactory.` callsites outside its own file (measured over `AgentServer/*/`), DG-03 veto class present (`ActivationSetVeto.cs:154`) |

---

## 3. PART A — R187506 opcode CSV intake verification

### 3.1 Existence and identity

| File | Size | SHA-256 |
|---|---|---|
| `csv/R187506/trgame_opcode.csv` | 106 926 B | `ffe7cb56c1eada173b7d96a81fd540e78eaaf25186127e4cdafd0067ef2eaae5` |
| `csv/trgame_unpacked_opcode.csv` (R187237, tracked) | 111 003 B | `bcc1fdfa3c40485a216cc2f54d398556bca64ffa90e3359b3df0b34a7e1198f0` |

Both files were read as bytes before parsing: the first 19 bytes of each are
`4f 70 63 6f 64 65 2c 4e 61 6d 65 2c 57 69 72 65 0d 0a` = `Opcode,Name,Wire\r\n`.

### 3.2 Structure of `csv/R187506/trgame_opcode.csv`

| Property | Measured |
|---|---|
| Header | `Opcode,Name,Wire` — identical to the R187237 header |
| Encoding | UTF-8, **no BOM**, no NUL bytes, pure ASCII content |
| Delimiter | `,` (comma); every row splits into exactly 3 fields |
| Line terminator | CRLF only; file ends with CRLF followed by one empty trailing line |
| Data records | **2450** |
| Ordering | strictly ascending by `Opcode`, 0 out-of-order rows |
| Empty / malformed rows | 1 trailing blank line; **0** rows with a field count ≠ 3; **0** non-numeric opcodes; **0** empty names |
| Duplicates | **0** duplicate opcodes, **0** duplicate names, **0** duplicate `(opcode,name)` pairs; 2450 distinct opcodes and 2450 distinct names |
| Value range | 0 … 2072 (all inside `ushort`) |
| Direction field | **absent.** The schema has no direction column. The `eServer*` / `eRoom*` / `eUDPProtocol*` / `eRelayServer*` name prefixes (1874 / 554 / 14 / 8) are a naming convention, not a direction assertion, and are identical in both files |
| `Wire` column | **empty in all 2450 rows** (see §4.4) |

Per the Owner's statement, this CSV came from the established TRProtocol workflow and is not an
unpacked executable; no extraction was requested and no `provenance.md` was expected or created. The
file's own structure is consistent with that claim: the same three columns, the same name vocabulary,
the same row count and the same ascending order as the accepted R187237 file.

### 3.3 Structure of the historical `csv/trgame_unpacked_opcode.csv`

Identical on every property above **except** the `Wire` column, which is populated in **863 of 2450**
rows with 14 distinct tokens (e.g. `b4 b2 b4 b8`, `b256 b1`, `str16`).

---

## 4. PART A — R187237 vs R187506 comparison

Method: both files parsed with the documented format (CRLF split, header removed, comma split into
three fields), indexed by opcode number and by name, then compared set-wise and row-wise. The
comparison script ran from `%TEMP%` and wrote nothing into the repository.

### 4.1 Records present in both / in one only

| Comparison basis | Result |
|---|---|
| Opcode numbers present in both files | **2436** |
| Opcode numbers only in R187237 | **14** — `248, 271, 341, 584, 634, 714, 920, 985, 1115, 1175, 1396, 1658, 1937, 2071` |
| Opcode numbers only in R187506 | **14** — `250, 350, 363, 428, 741, 866, 989, 1031, 1497, 1552, 1840, 1885, 1961, 2026` |
| Names present in both files | **2450 — the complete name set is identical**; 0 names only in R187237, 0 only in R187506 |

### 4.2 Same opcode, different name

* Of the 2436 shared numbers, **2001 name a different protocol** and **435 keep the same name**.
* Examples (R187237 → R187506 for the same number):
  * `43` `eRoom_ASSAULT_MODE_REBIRTH_REQ` → `eRoom_FORWARD_TO_MY_TEAM_USER_REQ`
  * `44` → `eServer_PICK_BOARD_USE_ACK`
  * `71` `eServer_GET_AVATAR_ACK` → `eServer_FAIRY_TALE_BOOK_GET_TOP_50_RANKER_LIST_ACK`
  * `377` `eServer_GAME_OPTION_GET_ACK` → `eServer_HUMONG_PICKBOARD_GET_MYINFO_REQ`
  * `1004` `eServer_GAME_OPTION_SET_REQ` → `eServer_ANUBIS_GET_GATE_LIST_ACK`
  * `429` `eServer_ANUBIS_START_GAME_ACK` → `eServer_MAP_BOOKMARK_REMOVE_REQ`
* Stability that *was* found: **numbers 0-20 name the same packets in both files** (19 is named by
  neither), so the core login / `CLIENT_HASH_CHECK` / `USER_CONNECTION_POSSIBLE` /
  `LOGIN_AUTH` / `ECC_SESSIONKEY_EXCHANGE` block carries over unchanged.

### 4.3 Same name, different opcode

* **2015 of 2450 names (82.2 %) sit on a different opcode number in R187506**; 435 keep their number.
* Examples (name: R187237 → R187506):
  * `eServer_GET_AVATAR_ACK`: 71 → **477**
  * `eServer_GAME_OPTION_GET_ACK`: 377 → **1841**
  * `eServer_GAME_OPTION_SET_REQ`: 1004 → **1434**
  * `eRoom_ASSAULT_MODE_REBIRTH_REQ`: 43 → **258**
  * `eServer_DUCTILITY_GET_USER_INFO_REQ`: 49 → **2060**
* This is the whole picture of the change: **not a set difference, but a renumbering.** The protocol
  vocabulary is the same; the numbering is a near-total relayout.

### 4.4 Duplicates, ambiguity and schema/formatting differences

| Item | Finding |
|---|---|
| Duplicate or ambiguous entries inside either file | none — 1:1 opcode↔name in both files, so `name_evidence` would still be `CSV_UNIQUE` for all 2450 rows |
| Row-order comparison | at identical line numbers only **320** triples match; **2130** differ, and every sampled difference is the `Wire` column becoming empty with `opcode` and `name` unchanged |
| `Wire` column | R187237: 863 populated rows / 14 distinct tokens. R187506: **0 populated**. There is no case of empty→filled; all 857 differences on shared opcodes are filled→empty |
| Byte identity | the files are **not** byte-identical (different SHA-256, different size) |
| **Reliability impact 1 — the payload signatures are gone** | column 2 is a truncated payload signature, explicitly *not* an opcode (`tools/gen_client_opcode_name_table.js:7-8`). It was the only body-shape hint a CSV ever carried, and the R187506 file has none, so no offline body-shape cross-check is possible from this input |
| **Reliability impact 2 — no direction field** | neither file states TX/RX, so nothing in the CSV can corroborate or contradict the register's direction claims |
| **Reliability impact 3 — a generator trap** | `gen_client_opcode_name_table.js` hard-codes `'csv/trgame_unpacked_opcode.csv:col0'` into every generated row at `:68` regardless of the input path, so regenerating from the R187506 CSV with the current tool would emit 2450 rows **citing the wrong source file** (only the sidecar's `generatedFrom` would be correct). Flagged; not changed (§10, OD-3) |

### 4.5 Verdict

**The two CSVs are not equivalent, and the difference is semantic, not cosmetic.** Equal row counts and
an equal name set hide a renumbering of 2015 protocol names plus the loss of the payload-signature
column. Per the Owner's instruction, **no mapping, register, manifest, name table, enum or
configuration file was modified in response to these differences** — they are reported, not repaired.

---

## 5. PART B — Increment 9J Git handback verification

All facts below were read from Git objects (`git log`, `git show`, `git diff-tree`), not from the
working tree and not from the 9J report's text.

| Check | Expected | From Git | Result |
|---|---|---|---|
| Commit A | `aaa12951cef90c560cc84d571ae98c6caef102f0` | present, subject `Task 12 Increment 9J: redact sensitive protocol capture payloads`, author `TRTH_SERVER <trth@localhost>`, date 2026-11-11 07:10:07 +0700 | **PASS** |
| Commit A parent | `db8e274e4cda8ba8ad37f3cb52fd533bbf455cb3` | exactly that (`%P`), which is 9I Commit B "deliver the capture provenance report" | **PASS** |
| Commit A contents | the 9J implementation + republished evidence | **53 paths**, 4036 insertions / 1537 deletions; instrument + policy + sinks across 6 projects, 7 `evidence/` artifacts, 5 new `tools/tests/*9j*`/runner files, 4 adapted runners | **PASS** |
| Commit B hash | *not guessed* — obtained from Git | `fabcadd0d05443e93b204a528c94132c1c3486cb` | **PASS** |
| Commit B parent / contents | report-only | parent `aaa1295…`; **exactly 1 path**, `reports/Task12/Task12_Increment9J_Sensitive_Capture_Redaction_Report.md` | **PASS** |
| Current HEAD | Commit B | `fabcadd0d05443e93b204a528c94132c1c3486cb` | **PASS** |
| Branch | unchanged | `master` (`refs/heads/master`) | **PASS** |
| Working tree | only the preserved untracked artifacts | no tracked modification or staged change; untracked = the 3 preserved files + the new `csv/R187506/` | **PASS** |
| Preserved untracked artifact 1 | `eabfdb57…d23f338e` | `reports/Task12/Task12_Increment9E_Report.md` = `eabfdb576be15b580ada6f5e39b160f40f4847e448316d4cb6e31e80d23f338e` | **PASS** |
| Preserved untracked artifact 2 | `1e75bb06…72a99ea1` | `reports/Task12/Task12_Increment9F_Evidence_Readiness_Report.md` = `1e75bb06595f3632fca6b23fbf552b4e88586056b539cd79094d612472a99ea1` | **PASS** |
| Preserved untracked artifact 3 | `363c4976…3ece7baf` | `reports/Task12/Task12_Increment9F_ReadinessMatrix.tsv` = `363c49762cab42e92ddd68a7d4a78fddd35ac85e87cc78669fe1e2533ece7baf` | **PASS** |
| Historical corpus | 20/20 unchanged | `sha256sum -c` against the 9J post-commit snapshot: **20 OK, 0 FAILED** (`protocol_dump.tsv`, `opcodes_seen.tsv`, `intercept.txt`, 16 `Info/`, 4 `Error/`+`Warning/` logs) | **PASS** |

No verification failed, so nothing had to be documented as a discrepancy and nothing was repaired. No
Git history was modified, nothing was pushed, and no credential, account id or sensitive payload value
is printed in this report — the corpus verification used **hashes only**.

---

## 6. PART C — Operator runbook

* **Created:** `reports/Task12/Task12_Increment9K_Operator_Runbook.md` (new file; there was no 9K
  runbook before this increment).
* **Basis:** every statement was read out of the source at HEAD. The 9H runbook
  (`Task12_Increment9H_Capture_Readiness_Report.md` §9) was used as the scenario skeleton, and each of
  its instrument claims was re-verified against the v4 writer before being carried over.
* **Active target throughout:** `R187506`, with `R187237` labelled as the historical reference on every
  number, name and claim.
* Coverage of the ten required items:

| Required item | Section |
|---|---|
| Pre-capture checklist | §1 (12 checks) |
| Target Client version R187506 | §2 |
| Required capture configuration + gate-state verification | §3.1 (nine keys with defaults and read sites), §3.2 (four verification steps) |
| Scenarios TX 1555→71, TX 815, RX 1004→429, login redaction | §4 S1 / S2 / S3 / S4 |
| ProtocolDump v4 output handling | §5 (21-column and 14-column schemas, 12 reading rules) |
| Offline capture-intake commands | §6 (three commands as implemented, plus the tools' own guarantees) |
| Evidence evaluation requirements | §7 (nine requirements, incl. the classifier's five hard rules) |
| Stop conditions and failure handling | §8 (10 stop conditions + preservation-first handling) |
| Opcode vs body vs runtime evidence | §9 (ladder table, measured comparison, worked trap, open unknowns) |
| Preserving R187237 evidence | §10 (five rules, do-not-touch list) |

* **Corrections applied to the inherited 9H text** because the instrument has moved since: the row now
  carries `timestamp_utc` / `connection_id` / `mapping_applied` / `redacted`, so the 9H instruction to
  pair rows by time-window proximity is replaced by "use `connection_id`, keep the operator note for
  the action"; `truncated=yes` on a `redacted=yes` row is now an **expected** value rather than a
  clipping defect; and the 9H statement that intake publishes `hex_bytes`/`hex_sha1` is superseded —
  9J removed both published columns (`tools/capture_intake.js:996-1003`).
* **Terminology note recorded in the runbook:** the spec writes "TX 1555 → logical 71"; the TX resolver
  maps *logical → raw wire*, so the runbook states the claim as "logical 1555 → wire 71" and explains
  that the wire-71 half is unobservable while the gates are off.
* **Explicit limitation stated at the top of the runbook:** it is preparation for an authorized
  operator and **does not authorize Qoder to perform a live capture**; nothing in it was executed.

---

## 7. Tests and validation performed (all offline, all read-only over the repository)

| Validation | Command | Result |
|---|---|---|
| 9J redaction acceptance (real instrument + real policy compiled by the shipped runner) | `bash tools/run_increment9j_acceptance.sh` | **162 / 162 PASS** |
| 9I capture-provenance acceptance | `bash tools/run_increment9i_acceptance.sh` | **111 / 111 PASS** |
| 9J intake-side redaction acceptance | `node tools/tests/capture_redaction_intake_acceptance.js` | **39 / 39 PASS** (incl. "the tracked evidence tree carries no credential payload, digest or account name") |
| 9G citation integrity | `node tools/tests/citation_integrity_acceptance.js` | **69 passed / 0 failed** |
| Offline chain exercised exactly as the runbook documents it | `node tools/capture_intake.js --out <scratch> …` → `evidence_classify.js` → `promotion_review.js` | **ran clean**: 411 records, 0 rejected, 11/11 inputs unchanged (read-only proven), schema auto-detected as `dump-v1/seen-v1/intercept-v1`, `provenance not_recorded=411`, `redaction null=411`; 38 wires → 13 `CAPTURE_CONFIRMED` + 25 `SOURCE_VERIFIED`, **0 eligible**, 0 automatic promotions |
| 9J regression table (20 runners, incl. 9A-9J suites, descriptor/RX/TX/protocol-surface, DG-03 veto, canonical identity) | `bash tools/run_increment9j_regression_table.sh` | **all 20 runners exit=0 — "all 20 regression runners passed"**: 162/162, 39/39, 111/111, 29/29, 16/16, 18/18, 16/16, 69 citations, 69 citations, descriptor PASS, RX PASS, protocol-surface PASS, TX collision PASS, 80/0, 18+16, namespace/domain PASS, DG-03 PASS, 9E PASS, 523/523 identity, namespace registry check clean |
| New-document citation audit | TEMP script over both new `.md` files: every `path:line[-line]` reference resolved against the repository | **89 citations, 0 out-of-range, 0 missing file, 0 ambiguous basename** |
| Git / preservation guards after the commit | `git status --porcelain`, `git diff --check`, `sha256sum -c` on the corpus, hashes of the 3 preserved files | §9 |

Two observations from the chain run are worth keeping because they bound what today's corpus can prove:
the retained R187237 corpus is **schema v1**, so all 411 rows report `provenance not_recorded` and
`redaction null` — the v4 columns (and therefore the 9I/9J guarantees) apply only to captures taken
from HEAD forward. `outstanding: 1264` and `collisions: 393` are the unchanged historical backlog, not
9K findings.

**No test, assertion or acceptance criterion was relaxed, and nothing was edited to make a check
pass.** No code changed in this increment, so no new test was written either.

---

## 8. Facts, inferences, unknowns, and work not performed

### 8.1 Verified facts (measured first-hand in this increment)

1. The structure of both CSVs, as tabulated in §3.
2. All comparison statistics in §4, including the 2015 renumbered names, the 14+14 one-sided numbers,
   the identical name set, and the emptied `Wire` column.
3. `tools/trgame_client_opcodes.tsv` is generated from the R187237 CSV: all 2450 rows cite
   `csv/trgame_unpacked_opcode.csv:col0`, it matches R187237 on 2450/2450 wires and R187506 on
   **435/2450**.
4. The shipped `Opcodes` enum has 756 explicit-value members (0 implicit), and matches **neither** CSV
   on the tail: 101 name-agreements with R187237, 100 with R187506.
5. Every configuration key, code default, sink, column and command cited in the runbook exists at the
   cited line, and the gate state is as §2 records.
6. The 9J handback in §5, and all validation results in §7.

### 8.2 Inferences (reasonable, not proven)

1. The R187506 CSV most likely reflects a genuine client-side renumbering rather than a corrupted
   export, because the name set, order, ranges and formatting are intact and only the numbering moved.
   **Nothing in the repository proves this.**
2. A name table regenerated from the R187506 CSV would be self-consistent (`CSV_UNIQUE` on all 2450
   rows) — inferred from the generator's logic, not executed against the tracked artifact.
3. Numbers 0-20 being stable suggests the login block's numbering is unchanged, which is *why* the
   policy's numeric withheld set still covers the 1-18 login families. This is an argument about the
   CSV, not about runtime behaviour.

### 8.3 Unknowns (explicitly unresolved)

1. **Whether any packet body, length, field order or serialization differs between R187237 and
   R187506.** No R187506 frame has ever been captured; the CSV cannot answer this.
2. Whether the server's handlers, dispatch and emission behaviour behave the same for the R187506
   client (including whether login completes at all).
3. Which R187506 wire numbers actually carry credential / key-exchange material, and whether the nine
   `LOGIN`-shaped numbers outside the withheld set (§6 S4 of the runbook) are ever seen on the wire.
4. What the R187506 client reports in the `Client protocol version … ver:` field
   (`AgentServer/AgentServer.Packet/LoginHandle.cs:301`) — unknown until a login is captured.
5. Whether the register's RX/TX claims (`1555→71`, `815→377`, `1004→429`) survive as mappings on
   R187506, or were R187237-specific.
6. The provenance chain of the new CSV itself beyond the Owner's statement and its internal
   consistency: no extraction metadata accompanies it.

### 8.4 Work not performed (and why)

* No live capture, no server/client start, no login, no packet experiment — outside 9K's scope and
  forbidden by its restrictions; the runbook is written for an authorized operator.
* No name-table regeneration, no register/manifest/enum change, no gate or approval-list change — the
  differences are reported, not repaired (§4.5).
* No broad client binary audit and no additional extraction — explicitly excluded.
* No database access, no XIGNCODE/AntiCheat work, no history rewrite, no push.
* No Release rebuild: **no C# file changed in this increment**, so a rebuild would validate nothing
  new; the four compiled suites above exercise the shipped instrument instead.

---

## 9. PART E — Files changed, commits and final state

| Item | Value |
|---|---|
| Commit A (implementation/helper) | **not created** — no implementation or helper file needed a change, so an empty Commit A was deliberately avoided |
| Commit B (documentation) | the single 9K commit on top of the `fabcadd…` baseline, containing exactly the two §9 paths. A commit cannot record its own hash, so the 40-character value is given in the handback message and is recoverable with `git rev-parse HEAD` / `git log -1 --format=%H` |
| Commit B paths | `reports/Task12/Task12_Increment9K_Operator_Runbook.md`, `reports/Task12/Task12_Increment9K_Preparation_Report.md` |
| Commit identity | inline `-c user.name='TRTH_SERVER' -c user.email='trth@localhost'`; no git config change |
| Staging | exact paths only; no `git add -A`, `git add .`, `git clean`, `git reset`, `git stash` |
| `git diff --check` before committing | no whitespace errors |
| Line endings | both files authored with LF; `.gitattributes` `* text=auto` with `core.autocrlf=true` means Git normalizes on check-in, which is the same behaviour every earlier Task 12 report had |
| Final HEAD | `fabcadd0d05443e93b204a528c94132c1c3486cb` (this increment's baseline, §2) plus Commit B and nothing else — one documentation commit on `master`, no push, no history rewrite |
| Final working tree | no tracked file left modified or staged; the only untracked entries are the 3 preserved 9E/9F artifacts and `csv/R187506/` (OD-1), i.e. the same set §5 recorded before the commit |
| Preserved artifacts after the commit | the 3 untracked files re-hashed to the §5 values; `csv/R187506/trgame_opcode.csv` re-hashed to `ffe7cb56…2eaae5`; corpus still 20/20 OK |

The R187506 CSV was **left untracked on purpose**: 9K authorizes a report-and-runbook commit, and
committing an Owner-supplied intake artifact is a separate decision (§10, OD-1).

---

## 10. Remaining risks and owner decisions

| ID | Risk / decision | Class | Recommendation (proposal only) |
|---|---|---|---|
| OD-1 | `csv/R187506/trgame_opcode.csv` is untracked, so the comparison in §4 has no in-repo artifact behind it | process | Owner: either commit the CSV (it contains no payload, only numbers and names) or record its SHA-256 `ffe7cb56…2eaae5` in a tracked note. 9K did neither without approval |
| OD-2 | The instrument's wire→name table is R187237-derived and matches R187506 on 435/2450 numbers, so **82 % of `raw_name` cells in an R187506 capture are mislabelled** | tooling | Owner decision before any R187506 evidence campaign: regenerate the name table for R187506 into a separate, clearly labelled artifact (do not overwrite the R187237 table) — see runbook §1.7 and §10 |
| OD-3 | `gen_client_opcode_name_table.js:68` hard-codes the R187237 path into every generated row's `source_opcode_column` | helper defect | Fix with the R187506-table work (OD-2), not piecemeal: the change alters generated provenance text, so it belongs with a test that pins the new behaviour |
| OD-4 | The redaction policy's withheld set is derived from the Agent **enum**, whose numbering matches neither CSV; four of its members (72, 243, 1188, 2039) are ordinary game wires in both CSVs | security/design trade-off, already accepted in 9J | Owner: keep the fail-closed numeric set as-is until a mapping-aware sensitive-surface review is scheduled; 9K changed nothing |
| OD-5 | The R187506 CSV has no `Wire` payload signatures, so the historical cross-check between CSV hints and captured bodies is unavailable for the new target | evidence capability | Accept; body evidence must come from captures, not from the CSV |
| OD-6 | Neither CSV carries a direction field, so no opcode table can corroborate a register direction claim | structural limit | Accept; direction evidence stays `SOURCE` + `CAPTURE` only |
| OD-7 | The retained corpus is schema v1: 411/411 rows state no provenance and no redaction state, so the 9I/9J columns exist only for captures taken from HEAD | corpus | First R187506 run must be taken on a build from HEAD and shipped with its boot log (runbook §1.2-§1.3) |
| OD-8 | Historical Git blobs still contain pre-9J sensitive payloads | security, pre-existing | Owner-only decision: publish/push, history rewrite and credential rotation remain out of scope for every increment so far; the repository must not be pushed without that decision |
| OD-9 | `1555→71` and `71→914` can never be co-approved (chain guard `OpcodeTxResolver.cs:58-64`), so the class-B capture for runbook S1 is blocked by design | by design (DG-03) | Keep the whole-set veto; if the Owner wants the mapping proof, the decision is about the set, not about the guard |
| OD-10 | Task 12 overall still needs: an R187506-scoped name table/manifest/register decision (OD-2), a gated operator capture session, and activation decisions | programme | 9K is preparation. **Task 12 is not complete.** |

---

## 11. Constraint confirmation

For this increment: the game client was not started; the server was not started; nobody logged in; no
packet experiment and no live capture was performed; RX and TX translation were not enabled; no
approved RX/TX mapping was added; no `ActivationFactory` production callsite was added; no activation
permission was changed; the DG-03 whole-set veto was not bypassed; the database was not accessed or
modified; XIGNCODE / AntiCheat was not used; no additional client binary was extracted or unpacked;
Git history was not rewritten and nothing was pushed; no raw capture, credential, account id or
sensitive payload was committed.

`EnableRxTranslation` and `EnableTxTranslation` remain `false`; both approval lists remain empty;
production `ActivationFactory` callsites remain zero; activation permissions remain false; the DG-03
veto remains intact. `database/` was not touched. Historical R187237 evidence keeps its name, its
location and its labels; nothing was relabelled as R187506 evidence.

**R187506 protocol compatibility is not established. This increment verifies and documents an opcode
CSV, confirms the 9J handback, and prepares an operator runbook.**
