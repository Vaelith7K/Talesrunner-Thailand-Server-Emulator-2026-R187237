# Task 13 — Increment 20 report: the depth-3 pass over the 36 rows whose effect continues past depth 2

**Increment:** 20 (roadmap row 20, self-added; depends on row 19, which depends on row 13)
**Class:** READY, no production code changed — a read-only analysis widening
**Workstream:** W3 (BLK-4 misdispatch hazard register)
**Shipped source modified:** none. The four files this increment touches are the generator, the acceptance
suite, the mutation-control script and the register they produce, all under `tools/` and `reports/`.

---

## 1. Objective, and the one clause the measurement refused to satisfy

Increment 19 left the register in a state it could describe exactly: 36 of the 68 delegating hazard rows hand
their effect to a *third* method, and the register **named** those 58 call targets without reading them. The
roadmap drew the conclusion in one sentence — "a depth-3 pass is now precisely scoped, but it buys description,
not the evidence the 82 rows lack"
(`reports/Task12/Task13_R187237_Full_Completion_Roadmap.md:338`, section 6 item 10).

This increment runs that pass and reports what it measured. The sentence turns out to be **half wrong**, and the
half that is wrong is the half a reader would act on:

* **Right:** depth 3 manufactures no evidence. The 82 rows' `evidence_class`, `body_status` and
  `collision_status` stay dashes, exactly as BLK-16's rule requires, and nothing in this increment changes
  that. No capture was read, no gate opened, no permission granted.
* **Wrong:** that it therefore buys only description. Reading the 54 bodies changed **three** claims that a
  reader could previously only have guessed at: the foreign frame is **unreachable at depth 3 in all 36 rows**
  (0 of them hand a `PacketReader` to a method that declares one), the database claim is **promoted** on 34
  rows from "a method it calls mentions the database" to "the body I am reading names the database", and the
  register's own frame rule is shown to be **keyed on the declared parameter type rather than on an identifier
  named `reader`** — which matters because 34 of those 54 bodies hold a `MySqlDataReader` local called
  `reader`, and a name-keyed instrument would have reported frame contact on 26 rows and `PARSES` on 25.

So the pass is worth what an instrument is worth: it converted three "unknown" cells into three measured ones,
and it caught the trap that would have made the wrong answer look confident. That is recorded as correction 11
in roadmap section 6, and section 10 below states what it decides and what it does not.

## 2. Verified source baseline

| Item | Value | How verified |
|---|---|---|
| HEAD before this increment | `b5fa0fc` — *Task 13 Increment 19: deliver the depth-2 handler frame report, log entry and roadmap status* | `git log --oneline -3` |
| Register before | 82 rows x **32** columns, 123 lines | `git show HEAD:…HazardRegister.tsv` snapshotted to `$TEMP/i20_baseline_register.tsv` |
| Register after | 82 rows x **40** columns, 159 lines = 82 data rows + 1 column header + 76 comment lines | `wc -l`, `grep -c '^#'`, field count per row |
| Columns 1–31 | **byte-identical** to the Increment 19 register | `diff <(cut -f1-31 old) <(cut -f1-31 new)` → empty |
| Generator | `tools/gen_misdispatch_hazard_register.js` 532 → 670 lines | `git show HEAD:… \| wc -l` vs `wc -l` |
| Suite | `tools/tests/MisdispatchHazardAcceptance.cs` 1381 → **1727** lines, 126 → **138** checks | same, plus the runner's own count line |
| Controls | `tools/run_increment13_mutation_controls.sh` 329 → 485 lines, 43 → **56** controls | `wc -l`, and the run's own `OK` tally |
| Gates | `AgentServer/AgentServer/Conf.cs:210` `EnableRxTranslation = false`, `Conf.cs:219` `EnableTxTranslation = false` | read at the coordinates, not from memory |
| Approval lists | `AgentServer/AgentServer.Structuring.Opcode/R187237OpcodeTable.cs:768` `ApprovedRxEntries` and `:773` `ApprovedTxEntries`, both empty | read at the coordinates |

## 3. What depth 2 left unread, quantified before writing any rule

Counted from the shipped register and the shipped handler sources, before the new columns existed:

* **58** further-effect name occurrences across **36** rows; **54** distinct method bodies; those bodies sit in
  **21** files under `AgentServer/AgentServer.Packet/`.
* Aggregation per row is uneven, which is why the columns are documented as aggregates: 27 rows read 1 body,
  4 rows read 2, 2 rows read 3, and one row each reads 4, 5 and **8** bodies — row `142`, whose depth-2 handler
  hands its frame to eight separate methods.
* **0 of the 54** declare a `PacketReader` parameter. That single number is the increment's result, so it was
  measured twice — once by the generator's scanner and once by an independently written C# walk — before any
  check was written against it.
* **34 of the 54** bodies contain the text `MySqlDataReader`/`MySqlCommand`, and in a large share of them the
  local variable holding it is literally named `reader`.

## 4. Actual implementation

**`tools/gen_misdispatch_hazard_register.js`** (532 → 670 lines, read-only). A new `depth3(row)` stage runs
after the depth-2 stage and consumes only what depth 2 already wrote into the row: the names in
`depth2_further_effect_calls`. For each name it resolves exactly one method body through the same
`handlerMethod()` resolver depth 2 uses — which is fail-closed, so a target that resolves to 0 or 2 definitions
aborts the whole run rather than producing a register with a guessed cell.

**The eight columns** (32–39; `reason_codes` moves to 40): `depth3_target_sites`, `depth3_targets_read`,
`depth3_frame_reachable`, `depth3_replies`, `depth3_reply_packets`, `depth3_account_effect`,
`depth3_database_reached`, `depth3_further_effect_calls`. Each aggregates over the row's bodies with a
documented precedence: `PARSES` > `LENGTH_ONLY` > `NO` > `NO_READER_PARAM` for the frame, `WRITES` > `READS` >
`NONE` for account state, `DIRECT` > `VIA_LOCAL_CALL` > `NO` for the database, `YES` for any reply, and `|`
lists for the packet classes and the names that continue past depth 3.

**Frame rule, stated where it can be checked:** `depth3_frame_reachable` is decided by the *declared parameter
list* of the resolved method, never by whether its body mentions an identifier called `reader`. The 46 rows with
a dash in these columns are rows whose depth-2 body already reached the end of what this instrument can follow —
not rows nobody looked at, which the header now says in as many words.

**Five new reason codes** take the vocabulary from 17 to 22: `DEPTH3_FRAME_UNREACHED` 36,
`DEPTH3_DATABASE_TEXT` 36, `DEPTH3_EFFECT_DELEGATES_FURTHER` 9, `DEPTH3_REPLIES_TO_CLIENT` 5,
`DEPTH3_ACCOUNT_TRAFFIC` 1.

**Revisit accounting.** Depth 3 produced 18 further-effect names; 3 of them resolve back to a method the same
row already read at depth 2 or depth 3, so 15 are written and 3 are not. The header states that as an identity
(`18 = 15 + 3`), counted as names rather than mentions, and states the consequence: 1 row named nothing but
revisits, so without the filter the continuing population would read 10 instead of 9. That difference is a call
cycle, not new work.

**`tools/tests/MisdispatchHazardAcceptance.cs`** (1381 → 1727 lines) gained section **L** — 13 checks, L01…L13,
12 asserted and 1 measured — written as a second, independently formulated implementation of the same depth-3
analysis: where the generator scans raw lines and counts braces, the C# side blanks comments and string literals
first and matches braces on the result, and where the generator reads its own `depth2_further_effect_calls` cell,
L re-derives the names from its own depth-2 walk. Every cell is then required to agree with the register, row by
row. L08 carries the **wrong** rule deliberately — it recomputes the frame verdict as if it were keyed on the
identifier `reader` and asserts what that rule would have claimed (34 bodies, 26 rows, 25 of them `PARSES`) —
so the difference between the two rules is measured rather than argued.

**Proof that widening the file could not be waved through:** the register as it now stands is red against the
suite as it stood before section L (section 7, row 3), and the new columns are the reason. Data columns 1–31
being byte-identical proves the widening is additive, and the `expect_depth3_only_moved` control proves the new
columns are the only part of the instrument that can see a change made three frames down.

## 5. Exact files changed

| Path | Change | Lines |
|---|---|---|
| `tools/gen_misdispatch_hazard_register.js` | `depth3(row)` stage, 8 new columns, 5 new reason codes, 8 new header lines, two depth-labelled tally blocks, the revisit identity sentence, and a refusal message that no longer misnames the depth it fired at | 532 → 670 |
| `tools/tests/MisdispatchHazardAcceptance.cs` | section **L** (13 checks), the `Depth3` scan class, `NaiveReaderTouch`/`NaiveReaderParse`, `HeaderNumberAfterIn`/`HeaderNumberBeforeIn`, the depth-3 block in section I, and J14/K09 re-pointed at the depth-labelled lines | 1381 → 1727 |
| `tools/run_increment13_mutation_controls.sh` | `expect_depth3_moved`, `expect_depth3_only_moved`, `expect_moved_but_pinned`, named column ranges, 13 new controls, two depth-3 authorities added to the drift guard | 329 → 485 |
| `reports/Task12/Task13/Task13_Increment13_MisdispatchHazardRegister.tsv` | regenerated: 32 → 40 columns, 123 → 159 lines, columns 1–31 byte-identical | 195 diff lines |

No file under `AgentServer/`, `database/`, `bin/` or `csv/` was modified. The register is written only to
`$TEMP` during verification; the shipped copy changes only when the generator is asked to rewrite it.

## 6. Tests and controls added

**13 new mutation controls**, each naming the assertion it must break:

| Control | Shipped fact it breaks | Assertion that must go red |
|---|---|---|
| `tsv-depth3-site-edited` | the depth-3 citation `CoupleHandle.cs:665` | L02 |
| `tsv-depth3-frame-edited` | `NO_READER_PARAM` → `PARSES` on wire 63 | L07 (with I04 and L03) |
| `tsv-depth3-packet-renamed` | `GET_AVATAR_ITEMS_ACK` → a class nobody declares | L10 (with L03) |
| `tsv-depth3-db-demoted` | `DIRECT` → `NO` on wire 46 | L04 (with I04) |
| `tsv-depth3-revisit-sum` | the header identity `18 = 15 + 3` | L12 — **see section 9 item 8: this control was green at first, because nothing read that sentence** |
| `tsv-depth3-counterfactual` | the header's `instead of 9` | L12 |
| `tsv-depth3-extra-cell` | a 41st cell on row 46 | A04 (with A03) |
| `d3-reply-added-only-depth3-sees-it` | a `SendAsync(new CashPointAck())` inside `WeddingSuitForDivorce` | requires columns 32–39 to move **and 1–31 to stay byte-identical** |
| `d3-account-write-moves-register` | `currentAccount.InGame = true;` inside a depth-3 body | columns 32–39 |
| `d3-further-call-moves-register` | a new `ItemHandle.getCurrentAvatarInfo(...)` call at depth 3 | columns 32–39 |
| `d3-reader-param-added-moves-frame` | a declared `PacketReader` parameter on a depth-3 method | columns 32–39 |
| `d3-reader-named-local-does-not-reach-frame` | a `MySqlDataReader reader` local plus `reader.Read()` at depth 3 | requires column 38 to move and **column 34 to stay byte-identical** |
| `d3-ambiguous-target-refused` | a second definition of `TryCreateRoomForQuickJoin` | the generator must exit non-zero and write **no register** |

Two of them are the shape this increment exists for. `d3-reply-added-only-depth3-sees-it` is the claim that
depth 3 is a separate read and not a re-description: the same edit that moves eight cells is required to leave
thirty-one untouched. `d3-reader-named-local-does-not-reach-frame` is the claim pinned from the shipped side:
the register is asked to *not* move a column, and it does not, while the database column beside it does.

The existing `expect_depth2_moved` range was corrected from `24-32` to `24-31` at the same time. Before
Increment 20 that range meant "depth-2 plus reason_codes"; once `reason_codes` moved to 40 the same text would
have silently widened into `depth3_target_sites`, so a depth-3 movement could have satisfied a depth-2
control. All three depth-2 controls still move cells inside 24–31, which is the narrower and true claim.

## 7. Test results

| Command | Exit | Result |
|---|---|---|
| `bash tools/run_increment13_acceptance.sh` | 0 | `reproducible: 82 data rows + 1 column header + 76 comment lines = 159 lines, identical across two runs and to the shipped register`; `INCREMENT 13 MISDISPATCH HAZARD REGISTER ACCEPTANCE PASSED (138 checks)` — 138 PASS / 0 FAIL, plus 8 MEAS printout lines |
| `bash tools/run_increment13_mutation_controls.sh` | 0 | `baseline mirror: green (138 checks)`; `all 56 misdispatch-register mutation controls behaved as expected (increments 13, 19 and 20)`; all 18 mirrored paths re-hashed **unchanged**, `GameRoomHandle.cs` and `CoupleHandle.cs` now among them |
| The pre-Increment-20 suite (`b5fa0fc`, 1381 lines, 126 checks) against the delivered register | 1, red as required | `INCREMENT 13 MISDISPATCH HAZARD REGISTER ACCEPTANCE FAILED: 5 of 126 checks` — `A03` (found 40 columns), `A04`, `A10`, `I02` (vocabulary 22 vs 17), `I04` (36 rows) |
| Every `tools/run_*.sh` re-run against the delivered tree (25 = 23 inherited + this instrument's 2) | 0 × 25 | all green in one sweep: Increment 13 **138 checks** and **56/56 controls**, Increment 10 76, Increment 11 76, Increment 12 118, Increment 7 80 PASS / 0 FAIL, Increment 8 16/16, 9I 111/111, 9J 162/162, 9ER 523 PASS / 0 FAIL, 9G citation integrity 69/69, `run_increment9j_regression_table` "all 20 regression runners passed", descriptor / RX / TX / protocol-surface / 9C / 9D / 9E all PASS |
| Direct reproducibility, outside any runner | 0 | two fresh `node tools/gen_misdispatch_hazard_register.js` writes into scratch paths are byte-identical to each other **and** to the shipped file; `diff` of columns 1–31 against the `b5fa0fc` register returns no lines |

The three new measurements the suite prints rather than asserts, verbatim, because they are population facts the
campaign must not turn into coverage claims:

```
MEAS L11 account state at this frame: 0 rows write, 1 read and 35 touch neither; the reader is wire 63. Nothing
           here is a write of another player's state, which is the question an activation decision asks first
PASS L08 the trap is real and the register avoids it: a name-keyed frame rule would fire on 34 of these bodies
           and claim frame traffic on 26 rows (25 of them as PARSES), and every one of those rows states
           NO_READER_PARAM, because the column reads the declared parameter type and these bodies are running queries
PASS L12 the revisit filter is accounted for, not asserted: 18 candidate names = 15 written + 3 suppressed as
           already read in the same row, 1 row stops only because of it, and no cell names a body that row
           already read (0); the header's own "which is why 18 = 15 + 3" agrees
```

## 8. Build results

`MSBuild.exe TR_SERVER.sln -t:Rebuild -p:Configuration=Release -v:m -nologo` (MSBuild from Visual Studio
Community 18): **exit 0, 0 errors** — the string `error` does not occur once in the log — and **123 warning
lines**, the same census Increments 12, 13 and 19 recorded. The same solution was rebuilt a second time with the
BuildTools toolchain before that, also exit 0 / 0 errors / 123 warnings, so the figure is not a toolchain
artifact. The stronger statement holds again and is the relevant one: this increment changed **no** file the
solution compiles. The generator is Node, the runner is bash, the suite is compiled outside the solution by
`csc.exe`, and the register is a report artifact, so no warning could be new, none was silenced and none was
touched. The build result is a non-regression proof, not a correctness claim about depth 3.

## 9. Instrument defects found while building this, each fixed in the instrument

1. **A header sentence that mixed two populations.** The first draft said "3 of the 58 named calls resolve
   back to a method this row already read". 58 is the count of depth-2 name occurrences; 3 is the count of
   depth-4 candidate names. Writing the sentence as an identity — `18 = 15 + 3` — made the mismatch impossible
   to phrase, so the numbers were recomputed from the row data and the sentence rewritten around them.
2. **Revisits counted as mentions.** Two bodies of one row can reach the same method, and the row reads it
   once. Counting mentions made the subtraction meaningless, which is what an accounting line exists to be
   checked against. `candidates`, `written` and `revisited` are now set-sized, so `candidates = written +
   revisited` is arithmetic rather than two tallies that happen to look similar.
3. **Ambiguous header needles.** The depth-2 and depth-3 tally blocks ask the same four questions in the same
   words, so reading "a database call is DIRECT in " returned the shallower number and a check could pass on
   the wrong line. Every continuation line now names its own depth (`#   depth 2:` / `#   depth 3:`), and the
   suite reads numbers with `HeaderNumberAfterIn`/`HeaderNumberBeforeIn`, which return `-1` unless exactly one
   header line matches both the needle and the line phrase. A vague needle is treated as a broken instrument,
   not as a smaller number.
4. **A needle that pointed at the wrong line of its own block.** L12 first asked for the counterfactual with
   `"would read "` inside the line containing "revisit accounting" — but the counterfactual lives on the
   continuation line, so the helper returned `-1` and the check failed. It now reads the line containing
   "a call cycle, not new work" and pins both halves of it (`would read 10`, `instead of 9`).
5. **A refactor that would have written a JavaScript array into a TSV cell.** `depth3()` briefly returned
   `sites` as an array; the register would have rendered object noise instead of a citation list. Caught on the
   diff before the file was written, and reverted to `sites.join('|')`.
6. **A measurement scratch script that measured nothing.** The first naive-rule probe tested the regex against
   the method descriptor object instead of its body string and reported 0 rows. The corrected probe reported
   34 bodies / 26 rows / 25 as `PARSES`, which are the numbers L08 now carries. The standing rule held: suspect
   the instrument before the code.
7. **The fail-closed message misnamed the depth it fired at.** `handlerMethod()` serves both depths but threw
   a message beginning "depth-2 target", so the new depth-3 refusal control would have printed a wrong-depth
   sentence inside a correct run. The message now names the target rather than a depth.
8. **A decorative claim about my own header, found only by a control.** The control
   `tsv-depth3-revisit-sum` first failed as "the mutation changed nothing": its sed let ERE read `+` as a
   quantifier, so it matched nothing. After escaping it, the same control failed a second and worse way — the
   suite stayed green although a shipped fact was broken. Nothing in section L read the identity sentence.
   That sentence is exactly the kind of prose a reader trusts, and it was unenforced. L12 now pins all four of
   its numbers (18, 15, 3 and the cycle-only row count), and the control goes red on L12 as intended.
9. **A column range that quietly became cross-depth.** `expect_depth2_moved` compared `cut -f24-32`, written
   when 32 was `reason_codes`. Widening the register moved `reason_codes` to 40 and put
   `depth3_target_sites` at 32, so the old range would have let a depth-3 cell satisfy a depth-2 control. The
   ranges are now named in one place — `D1_RANGE`, `D2_RANGE`, `D3_RANGE`, `LOW_RANGE` — and the depth-2
   control compares 24-31, which all three of its controls still move.

## 10. What depth 3 decides, and what stays open

**Decides.**

1. **The foreign frame is unreachable three frames down, in every row.** 0 of the 36 continuing rows hand the
   body to a method that declares a `PacketReader`, so the corruption story in its strong form — the wrong
   handler parses my bytes and rewrites my session — has no depth-3 instance at all. Depth 2 already showed 18
   rows stopping for that reason; depth 3 shows the remaining 36 stopping one frame further out.
2. **The database claim gets stronger, not merely longer.** 34 rows move from depth 2 stating "a method this
   tool can read mentions the database" (`VIA_LOCAL_CALL`) to depth 3 stating "the body I am reading names the
   database" (`DIRECT`); 2 more reach it through a method at that frame; 0 of the 36 have no database text. For
   a misdispatched frame the durable consequence is server-side state, not a client-visible packet.
3. **5 rows still answer the client at that frame**, with 4 distinct declared packet classes — `CashPointAck`,
   `GET_AVATAR_ITEM_ONE_ACK`, `GET_AVATAR_ITEMS_ACK`, `GET_AVATAR_FAIL_ACK`. A misdispatched number can
   therefore produce a second, well-formed-looking reply two handlers away from the case that ran.
4. **Account state at depth 3 is 1 row (`READS`, wire 63) and 0 writes.** Nothing three frames down assigns
   through `CurrentAccount` or a local alias of it, which is the first question an activation decision asks.
5. **The `reader` name collision is now an enforced fact rather than a hazard.** 34 of the 54 bodies hold a
   database reader local named `reader` or `mySqlDataReader`, and a frame rule keyed on that identifier would
   have reported frame contact on 26 rows and `PARSES` on 25 of them. Section L carries the wrong rule on
   purpose (L08) and the controls pin the right one from the shipped side, so the difference is measured rather
   than argued.

**Stays open.**

* 9 rows continue past depth 3, naming 15 calls (12 distinct methods). The register names them instead of
  asserting them, and that boundary is written into the scope-limit line for the depth-3 columns.
* The evidence columns do not move. All 82 rows keep their dashes in `evidence_class`, `body_status` and
  `collision_status`; the 21 Rx descriptors still cover 0 of the 82; `activation_permission` is still `false`
  everywhere. BLK-16 is unchanged: none of this can be manufactured by adding columns.
* What a live session does with a misdispatched frame is still not shown, because nothing here ran a session:
  no process started, no socket opened, no packet sent, no capture read, no database connected, no path under
  `database/` entered, no gate opened and no approval entry added.
* Per-number activation remains an owner decision (DG-01 through DG-04). The register exists to make that
  decision answerable per wire; forty columns do not make it for anyone.

## 11. Next executable increment

Every unblocked roadmap row — 10, 11, 12, 13, 19 and now 20 — is delivered. Rows 14-18 stay
EVIDENCE-/OWNER-BLOCKED, and their exit tests are capture-shaped rather than code-shaped.

A depth-4 pass is precisely scorable after this increment: **9 rows, 15 names, 12 distinct bodies**. The
assessment of its value is weaker than the one depth 3 earned. Depth 3 answered the reachability question
definitively (0 of 36) and promoted the database claim on 34 rows; depth 4 would read helpers of helpers, where
the same two rules — declared parameter types, and text presence — have already stopped producing surprises,
and where the only new claim would be a longer list of `DIRECT` database citations.

So the next useful work is owner-facing rather than a fourth frame: rebuild the per-number activation decision
packet from the 40 columns (the 53 `TRUE_LOGICAL_NOT_CASED` rows, the 26 `TRUE_LOGICAL_IS_ALSO_A_CLIENT_WIRE`
rows, the 34 rows whose depth-3 body names a database call and the 5 that reply to the client at that frame),
because that is the artifact an activation decision consumes. It is blocked on the owner, not on this campaign.
The depth ladder stays available and its remaining scope is now stated as a number: 12 bodies.
