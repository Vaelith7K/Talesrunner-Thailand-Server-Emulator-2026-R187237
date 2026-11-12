# Task 13 — Increment 21 report: the Login → Lobby critical path, and the toolchain that was eating its activation

**Active client:** R187237 only. **R187506:** FROZEN, not read by anything in this increment.
**Brief:** TASK 13 PLAYABLE-FIRST DEVELOPMENT, Increment 21, §2 Priority 1 — "R187237 Client successfully
connects, completes the supported login flow, and reaches the Lobby", with §2's instruction to *"implement
verified missing functionality instead of producing another analysis-only report"* and §5's instruction to stop
widening the depth analysis.
**Bottom line, stated before any detail:** the Lobby is **not** reached by this increment, and no offline
increment could reach it — see §12 for the seven verification levels and §13 for the two authorities that stand
between this tree and that milestone. What this increment delivers is (a) the measurement that names the blocker
precisely instead of by reputation, (b) the **fix of a real defect on exactly that path**, and (c) the suites and
controls that prove both.

---

## 1. Objective, and the one thing that had to be true first

Priority 1 asks for connect → supported login → Lobby. The pipeline in §4 of the brief
(Client Request → Opcode Resolution → Dispatcher → Handler → Body Parsing → Server State → Response Serializer →
Response Opcode → Client-visible Result → Acceptance Test) was walked for every request the captured client
actually sends, and it terminated on the second stage for the requests that matter. Two consequences shaped this
increment:

1. The blocking question is not "which handler is missing". It is "which wire number never becomes a logical
   number at all", which is a translation-gate question — and §6 forbids opening that gate here.
2. Before any activation decision could even be *recorded*, the place it is recorded had to stop being
   destroyed. That place turned out to be unsafe, and fixing it is the implementation of this increment (§5).

## 2. Verified source baseline

`ffe3d7c` — *Task 13 Increment 20: deliver the depth-3 handler frame report, log entry and roadmap status*.
Working tree clean apart from this increment. Pre-flight state, re-measured rather than recalled:

| Fact | Where | Measured |
|---|---|---|
| RX translation gate | `AgentServer/AgentServer/Conf.cs:210` | `public static bool EnableRxTranslation = false;` |
| TX translation gate | `AgentServer/AgentServer/Conf.cs:219` | `public static bool EnableTxTranslation = false;` |
| Active profile | `AgentServer/AgentServer/Conf.cs:201` | `ClientProfileId = "R187237"` |
| Approved RX pairs | `AgentServer/AgentServer.Structuring.Opcode/R187237OpcodeTable.cs:768` | empty list |
| Approved TX pairs | `AgentServer/AgentServer.Structuring.Opcode/R187237OpcodeTable.cs:773` | empty list |
| Activation permissions | `AgentServer/AgentServer.Structuring.Opcode/LoginPathRegister.cs:28`, `:33` | `false` on every descriptor |
| Manifest arithmetic | same generated file | 735 rows / 101 identity / 634 reshuffled |

## 3. The request sequence the client really runs

Source: `reports/Task12/evidence/capture_records.tsv` (411 frames, committed artifact of an earlier authorized
session). The suite parses it and asserts against it; nothing below is a remembered list.

* **15 distinct C->S wire numbers**: `1, 8, 10, 15, 17, 111, 217, 363, 780, 858, 1004, 1599, 1761, 1800, 2306`
  (A02). All are below the dispatcher's `wire >= 8192` reject ceiling, so none is lost to it (A03).
* Classified against the shipped dispatcher with the gates as they are (B05–B09):

| Class | Count | Wires |
|---|---|---|
| Identity number **and** cased — answered today | 6 | 1, 8, 10, 15, 17, 363 (`eServer_KICK_PLAYER_REQ`) |
| Reshuffled onto a cased member — **misdispatch** | 1 | 111 → `FamilyGetFamilyInfoReq` |
| Enum member nobody cases | 1 | 2306 (`eServer_UDP_STATISTICS_NOTIFY`) |
| Not an `Opcodes` member at all | 7 | 217, 780, 858, 1004, 1599, 1761, 1800 |

* **Login is not the blocker** (B10). `eServer_LOGIN_REQ` (1), `ECC_SESSIONKEY_EXCHANGE_REQ` (17),
  `NOTIFY_MY_UDP_REQ` (8), `I_AM_COMPLETE_FULL_CONNECTION` (10) and `LOGIN_AUTH_REQ` (15) are all identity
  numbers on cased labels; they dispatch and answer with no translation at all. That is why the server works
  today for the part of the flow that works.

## 4. The blocking sequence, measured

| Step | Measurement | Check |
|---|---|---|
| Client sends `GAME_OPTION_GET_REQ` on wire **858** | present in the frame-level capture | A05 |
| Server response | **0 frames** sent in the whole window | A07b |
| Client waits | **9.912 s** of silence | A06, A07 |
| Client then sends | `LIVE_MSG` 1761, `GAME_OPTION_SET_REQ` 1004, `UDP_STATISTICS_NOTIFY` 2306, **`LOG_OUT_REQ` 780** | A08 |
| Repeated? | **13** captured 858 requests across the capture's 3 source groups; shortest silence **4.423 s**; in **13 of 13** the server answered none and the client used the same give-up sequence — no outliers | A09, A10 |

So the failure is not "a handler replied with a bad body". It is **no egress at all**: 858 is not an enum member,
RX translation is (correctly) off, the number therefore reaches `switch ((Opcodes)num)` as 858, misses every case,
and falls to the `default:` shims, which are keyed on the other basis and know nothing about it. The two replies
the client is waiting on — `GAME_OPTION_GET_ACK` and `GET_AVATAR_ACK` — additionally carry
`BodyStatus.Unknown` in the register (F02, F03), so opening the gate alone would not be enough to call the Lobby
reached.

## 5. Actual implementation — the approval lists now survive their own toolchain

**The defect.** The two runtime approval lists in §2 are the *only* place an activation decision can live:
`OpcodeRxResolver.FromManifest` and `OpcodeTxResolver.FromManifest` read nothing else. They live inside
`R187237OpcodeTable.cs`, a generated file whose line 4 — emitted by the generator itself — reads
*"Regenerate with tools/gen_r187237_opcode_table.js"*. Before this increment that command was destructive:

```
HEAD:tools/gen_r187237_opcode_table.js:44   ... ApprovedRxEntries = new List<...>().AsReadOnly();\n");
HEAD:tools/gen_r187237_opcode_table.js:48   ... ApprovedTxEntries = new List<...>().AsReadOnly();\n");
HEAD:tools/gen_r187237_opcode_table.js:50   fs.writeFileSync(path.join(root, "...R187237OpcodeTable.cs"), out);
```

Both lists were hard-emitted empty and the target was truncated, and the tool then printed a success line. An
owner who approved `858→653` / `1800→1203` / `815→377` would have held that decision only until the next
regeneration — of anything, including an unrelated manifest refresh — and no suite in twenty increments could
have caught it, because the file *was* correct as a function of its inputs. This is the reason P1's unblock was
not documentable, and it is a source-level defect, so it is in scope.

**The fix** (`tools/gen_r187237_opcode_table.js`, 50 → 205 lines):

| Behaviour | Line | What it guarantees |
|---|---|---|
| `node … [outPath]` | `:36` | verification can regenerate into scratch; the runner never writes the shipped file |
| `class CarryOverError` | `:58` | one refusal type, non-zero exit, nothing written |
| read-back of the existing initializer | `:111`–`:164` | the shipped list text is carried **verbatim** — formatting, order and comments intact |
| declaration-terminator scan | `:120`–`:140` | ends at the first line-closing `;`, so a damaged file yields a precise message instead of a wrong one |
| boundary / shape / literal-count refusals | `:144`, `:148`, `:156` | never reads across a declaration boundary, never guesses at a list it cannot parse |
| semantic checks mirroring the resolvers | `:71`–`:109` | ambiguity, chain and ushort-domain sets are reported at generation time because the real constructors already throw on them |
| direction-aware manifest lookup | `:102` | an approved TX pair is checked as `(logical, raw)`, so the tool does not tell the operator that every TX row is unmanifested |
| absent target ⇒ two `WARNING` lines | `:175`–`:176` | a fresh generation is loud about emitting empty lists, not silently empty |
| emission templates on the carried value | `:197`, `:201` | `\t\t… ApprovedRxEntries = ${rx.initializer};` — the empty literal is gone from the source |

The resolvers remain the semantic authority; the generator only refuses to write a set it can prove would stop
the server at boot. With both lists empty — the shipped state — the emitted file is byte-identical to the one
checked in before Increment 21, which is why this fix carries no behaviour change at all.

## 6. The rehearsal — what it decides, and what it deliberately cannot

`tools/tests/LoginLobbyActivationRehearsal.cs` re-derives §3's classification in C# from the **compiled** enum,
manifest, register and resolvers, plus its own differently written text walk of the dispatcher, and agrees with
§3 row for row. Beyond that it *executes* the operator's decision offline:

* **D01–D04**: constructing the real `OpcodeRxResolver` over the 6 critical-path pairs
  (`858→653`, `1800→1203`, `1761→1129`, `217→716`, `1004→429`, `780→1764`) does not throw — the set is boot-safe —
  translates exactly 6 pairs, keeps identity out of the map, and every resolved logical lands on a real dispatcher
  case (`ClientConnection.cs:518`, `:585`, `:668`, `:665`, `:521`, `:1841`).
* **D05–D06**: the same set under `EnableRxTranslation=false` translates nothing and reports
  `mapping_applied=false`, so a capture taken today can never be misread as evidence that a mapping ran.
* **E01–E07**: the TX side is where the set question bites. `815→377` and `1555→71` build a working
  `OpcodeTxResolver`; adding the third register row — Divination, logical `71 → raw 914`, whose key is the other
  pair's target wire — throws for real:
  `TX mapping chain detected: logical 1555 -> raw 71 is itself a logical key`. An activation packet must therefore
  carry the two critical-path replies **without** Divination. Increment 13 proved the same class of constraint for
  RX on 26 of 82 rows; this is the TX half, measured on the exact packet a Lobby unblock needs.
* **F01–F03**: each critical-path descriptor's own evidence triple is printed, and the two reply bodies are
  `Unknown`. The rehearsal refuses to convert "would dispatch" into "would work".
* **G01–G05**: dormancy re-proved at the end of a run that constructs real resolvers — both shipped lists still
  empty, no file outside the opcode infrastructure constructs a resolver, no descriptor asks for permission and no
  production file constructs an `OperatorActivationAuthorization`.

What it cannot prove: that any client receives anything. Every resolver it builds is a local object inside one
assertion; no `ClientConnection`, no socket, no process.

## 7. Exact files changed

*Modified (1):* `tools/gen_r187237_opcode_table.js`.

*Added (4):* `tools/tests/opcode_table_approval_carryover_acceptance.js` (353 lines),
`tools/tests/LoginLobbyActivationRehearsal.cs` (554 lines), `tools/run_increment21_acceptance.sh` (74 lines),
`tools/run_increment21_mutation_controls.sh` (244 lines).

*Delivered with this report (3):* this file,
`reports/Task12/Task13_R187237_Implementation_Log.md` (`## Increment 21`) and
`reports/Task12/Task13_R187237_Full_Completion_Roadmap.md` (row 21, §6 item 12).

*Not touched:* any shipped runtime source, any `.cs` in the solution, `Conf.cs`, the opcode manifest,
`csv/` (read only), `reports/Task12/evidence/capture_records.tsv` (read only), anything under `database/`,
`.csproj`/`.sln`, Git configuration and history.

## 8. Tests and controls added

* **36 carry-over checks** (35 asserted + 1 measured), tmpdir fixtures only, sections A–E: pristine regenerate is
  byte-identical to the shipped table and deterministic; a seeded 7-RX / 3-TX activation survives **verbatim**, in
  order, direction preserved, with **exactly** three NOTEs and no false fourth; nine damaged or unsafe targets are
  each refused with a non-zero exit **and the target file left byte-unchanged**; an absent target exits 0 with
  exactly two WARNING lines; section E pins the dormancy invariants and proves the hard-emitted empty literal is
  gone from the generator source while the write it used to precede still follows every refusal.
* **66 rehearsal checks** (51 asserted + 15 measured), sections A–G above.
* **18 mutation controls** (10 generator `G1`–`G10`, 8 rehearsal `R1`–`R8`). `G1` reinstates the
  pre-Increment-21 defect (hard-emit both lists empty) and must make the suite red — it does. The rest break one
  rule each: never read the target, ignore semantic problems, drop the domain / literal-count / shape / boundary
  checks, accept a missing declaration, silence the WARNING, read the manifest in one orientation. `R1`–`R8` break
  one shipped fact each inside a mirror: the 858 target, its evidence class, an activation permission, the capture's
  stall timestamp, the capture's wire number, the Conf gate, a populated approval list and a deleted dispatcher
  label. The runner rejects a stale mirror before trusting it, distinguishes "harness broke" from "assertion went
  red" (rc 3 vs rc≠0), requires each sed program to actually change something, and re-hashes all 16 inputs at the
  end — drift voids the results.

## 9. Test results

```
bash tools/run_increment21_acceptance.sh          exit 0
  reproducible: a fresh generation equals the shipped …R187237OpcodeTable.cs byte for byte
  36/36 approval-list carry-over checks passed (generator: shipped)
  INCREMENT 21 LOGIN-TO-LOBBY ACTIVATION REHEARSAL PASSED (66 checks)

bash tools/run_increment21_mutation_controls.sh   exit 0
  rehearsal mirror baseline: green (51 PASS lines)
  MUTATION CONTROLS PASSED: 18 controls, every one of them able to make its suite red
  repository unchanged: 16 tracked input hashes identical after the run
```

Full sweep of every runner the campaign owns, re-run against the delivered tree: **27 / 27 green, 0 red** —
`descriptor`, `increment7`, `increment8`, `increment10` (+controls), `increment11` (+controls), `increment12`
(+controls), `increment13` (+controls, 138 checks / 56 controls), `increment21` (+controls), `increment9c`, `9d`,
`9e`, `9er` (523/523), `9g` citation integrity, `9i` (111/111, +controls, +regression table), `9j` (162/162,
+controls, +regression table), `protocol_surface`, `rx`, `tx_collision_proof`.

Shipped-table integrity: `sha256 R187237OpcodeTable.cs` measured before the first command and after the last
commit is `c2d2db0ba5aa…c13478cf`, and `git status` shows the file unmodified — the acceptance runner regenerates
into `$TEMP` only.

## 10. Build results

`MSBuild.exe TR_SERVER.sln -t:Rebuild -p:Configuration=Release -v:m -nologo` → **exit 0, 0 errors, 123 warnings**,
the same census as Increments 12, 13, 19 and 20; no warning sits on a line this increment produced, because no
compiled file changed. Non-regression proof only.

## 11. Instrument defects found while building this, each fixed in the instrument

1. **A timeline built from the wrong column.** Ordering the capture by `source_line` produced a silence of
   86,399.999 s. `capture_records.tsv` is three per-source chronological groups concatenated, with empty
   `session_id`, `connection_id` and `date` on these rows, so that column is not a global clock. Ordering is now by
   row within a `protocol_dump.tsv` frame group, and every timeline assertion stays inside one group. **The
   instrument was wrong, not the capture.**
2. **A remembered list that was missing a frame.** The expected give-up tail was `1761, 1004, 780`; the capture
   sends `1761, 1004, 2306, 780` — `UDP_STATISTICS_NOTIFY` sits between them and the remembered list had dropped
   it. The assertion was corrected **to the measured value** and made stronger (A07b "0 frames answered", A10
   "13 of 13, no outliers"). No expectation was relaxed to reach green.
3. **`Enum.IsDefined(typeof(Opcodes), (ushort) 858)` throws.** The enum's underlying type is Int32 and it carries
   aliases, so a boxed `ushort` raises `ArgumentException` ("Enum underlying type and the object must be same type")
   and "the" name of a value depends on declaration order. The instrument now builds an alias-aware name map and
   accepts *any* alias as a case label. This is also how wire 363 was found to be cased, which the remembered list
   had put in the wrong bucket.
4. **A refusal that diagnosed the wrong cause.** A missing terminator was reported by a message produced after a
   scan that had already walked into the neighbouring declaration: `indexOf(";")` stopped inside the comment
   *"activation decision; never populate…"* and `indexOf(".AsReadOnly();")` ran on into the TX declaration. The scan
   now stops at a line-closing `;` and refuses across a declaration boundary, so a damaged file produces a true
   sentence.
5. **A NOTE that lied about TX rows.** The manifest-lookup check read `(raw, logical)` for both directions, which
   reported every approved TX pair as unmanifested. Fixed at `:102`, pinned by B06, and control `G10` reinstates
   the one-orientation read to prove the suite notices.
6. **Two harness bugs in the runners themselves.** The acceptance runner grepped the JS suite for `PASSED` while
   the suite prints `checks passed`, so a green suite exited 1; and the control runner used `local label="$1" …
   log="$WORK/$label…"`, which `set -u` rejects because a `local` list cannot see its own earlier assignments — the
   runner died before running a single control. Both were found by running the runners, not by reasoning about
   them, and both were fixed before any result was read.

## 12. Verification levels, reported separately as §7 requires

| Level | Status | Basis |
|---|---|---|
| 1 — Source implementation | **CONFIRMED** | one Node tool changed, reviewed line by line, defect cited against `HEAD`; no shipped runtime source touched |
| 2 — Synthetic / unit tests | **CONFIRMED** | 36 + 66 checks green, including a second independent implementation of the classification and real resolver constructions that throw the real guard message |
| 3 — Regression tests | **CONFIRMED** | 27/27 runners green, 18/18 controls behave as required, 16 mirrored inputs + the shipped table hash-identical after the run |
| 4 — Release build | **CONFIRMED** | full solution rebuild, 0 errors / 123 pre-existing warnings, none introduced |
| 5 — Authorized runtime verification | **NOT PERFORMED** | no server or client process started; §7 forbids live experiments without explicit authorization, and none was given |
| 6 — Actual Client behaviour | **NOT OBSERVED IN THIS INCREMENT** | everything about client behaviour here is read from a committed capture of an earlier authorized session, with that artifact's own blind spots (truncated hex, no full bodies, empty session columns) |
| 7 — Full playable session | **NOT ACHIEVED** | **R187237 does not reach the Lobby.** Compiling a rehearsal is not entering the game, and no level-1–4 result may be described as compatibility |

## 13. What stands between this tree and Priority 1

Two authorities, neither of which this campaign holds:

1. **The owner's activation decision** for the six RX and two TX pairs in §6 — now reproducible, boot-safe, and
   (as of this increment) durable through regeneration. §6 of the brief keeps both gates false and both lists empty
   here, so the decision cannot be taken in this tree.
2. **Two reply bodies**: `GAME_OPTION_GET_ACK` (logical 815 → raw 377) and `GET_AVATAR_ACK` (logical 1555 → raw
   71) are both `BodyStatus.Unknown`. The runbook scenarios for them already exist; they need an authorized
   capture, not more source reading.

Both are recorded as the precise evidence needed, per §2's "if a required protocol detail is unknown, isolate it
and document the precise evidence needed". Guessing either would be the shortcut the brief rules out.

## 14. Next executable increment

* **Highest-priority blocker:** the §13 activation decision. It is now the single thing that moves P1, and the
  artifact an owner signs has, for the first time, a place to land that survives the toolchain.
* **Next dependency-ready implementation task:** rebuild the per-number decision packet as
  `ActivationCandidateSet` + digest (the mechanism Task 12 Increment 9E already built and left dormant), bound to
  exactly the §6 set, so the decision is auditable and cannot be carried to a different snapshot. This needs no
  authority beyond writing tools.
* **Next milestone after activation:** re-run this rehearsal as a real session under authorization, with a v4
  capture, and check the §4 sequence changes at wire 858 — client sends 858, server sends ≥1 frame, the 9.912 s
  silence disappears and `LOG_OUT_REQ` (780) stops appearing in that position.
* **Explicitly not next:** depth-4 delegation analysis (§5 of the brief), the Client Compatibility Toolkit (§8),
  and any further register widening. Those are deferred by instruction, and §4 of this report shows the Lobby
  blocker is not one of them.
