# Task 13 — Increment 19 Report — the depth-2 handler frame of the BLK-4 hazard register (W3 continued)

Roadmap row: **19**. Scope: close the delegation gap Increment 13 named in its own scope-limit line — follow the
68 `BODY_DELEGATES_TO_HANDLER_CLASS` hazard rows one call frame into their handler classes and give the register
the columns that let `handler_replies` and `account_effect` stop being case-body-only.
Exit test: *the register states, for each of the 82, either the handler's effect or a named reason it cannot be
stated; `BODY_DELEGATES_TO_HANDLER_CLASS` population measured and falling; generator + suite still
byte-reproducible* — met, with one word of that test reported honestly rather than rounded (§1).
Commits: implementation `bcb305e`, this report follows as the second commit. No shipped source file was modified.

## 1. Objective, and the one clause the measurement refused to satisfy

Increment 13 ended by naming its own blind spot: 68 of the 82 case bodies do nothing in the dispatcher except
hand the frame to a `*Handle` class, and the generator stopped at the case body. Two of the columns an activation
decision leans on were therefore measuring a *delegation statement* while looking like effect statements —
`handler_replies` is `NO` for **all 82** rows, and `account_effect` is `NONE` for 81 of them. Neither claim was
false. Both were easy to misread as "the client hears nothing / nothing is touched", which is the opposite of
what a misdispatched frame does to a shop, a cube or a wedding.

So this increment widened the register by eight columns and made them prove their own derivation twice. The
register now says, per delegating row, which method the case hands the frame to and at what line, whether that
handoff actually passes the dispatcher's `PacketReader`, what the handler does with it, whether it replies and
with which packet classes, what it does to the account, whether database traffic is reachable from it, and which
further methods it names instead of asserting.

One clause of the exit test did **not** come out the way roadmap prose hoped. `BODY_DELEGATES_TO_HANDLER_CLASS`
was to be "measured and falling". It is measured, and it is **unchanged at 68** — and it has to stay 68, because
it is a fact about the shipped dispatcher (68 case bodies delegate) and this increment was forbidden from
changing shipped behaviour. What actually fell to **0** is the population the clause was reaching for: delegating
rows whose effect was not stated. Before: 68 rows carried the code and no effect. After: 68 rows carry the code
*and* eight depth-2 cells; 65 of the 82 rows now carry at least one `DEPTH2_*` fact; every one of the 82 ends
with either a stated effect or a stated reason; the remaining `NONE` row is `1532`, which acts inline and whose
whole effect depth 1 already prints. The number that meant something went to zero; the number that names the
mechanism did not move, and the report says so rather than rewording the test.

## 2. Verified source baseline

Everything below was measured against the tree at `24a8a6f` (Increment 13's report commit) before the first edit
and re-measured after delivery; §7 reports the second measurement.

| Authority | What it contributed | Measured |
|---|---|---|
| [reports/Task12/Task13/Task13_Increment13_MisdispatchHazardRegister.tsv](file:///D:/TRTH_SERVER_20261028-main/reports/Task12/Task13/Task13_Increment13_MisdispatchHazardRegister.tsv) | the 82 subjects, unchanged | 128 → 142 lines, 24 → 32 columns, columns 1–23 byte-identical (0-line diff) |
| [AgentServer/AgentServer.Network.Connection/ClientConnection.cs](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Network.Connection/ClientConnection.cs) | the delegation call each row's own case label makes, and its argument list | 1940 lines, 283 labels, `packetReader` declared at `:425`, `Resolve` at `:436`, switches at `:482`/`:493` |
| [AgentServer/AgentServer.Packet/](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Packet) | the handler bodies one frame down | 62 `.cs` files, of which 47 are `*Handle.cs`; the 68 delegating rows resolve into **29** of them, 68 distinct `Class.Method` bodies |
| [AgentServer/AgentServer.Packet.Send/](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Packet.Send) | whether a reply the register names is a real type | 548 files declaring 583 types; all **87** packet classes the depth-2 reply column names are among them |

Unchanged authorities re-checked, not inherited: the enum (757 named / 754 distinct), the manifest (735 rows = 101
identity + 634 reshuffled = 82 + 120 + 432), both shims (ack 26, lobby 74), `LoginPathRegister` (21 Rx descriptors,
0 of them for any of the 82).

Gate state re-measured at delivery, because an instrument that only proves things about handler bodies still has
to prove it did not open anything: `Conf.EnableRxTranslation=false`, `Conf.EnableTxTranslation=false`,
`ApprovedRxEntries` 0, `ApprovedTxEntries` 0, `activationPermission: false` in every descriptor — and
`git status` shows only `tools/` and `reports/` paths. None of the four untracked owner artifacts was touched.

## 3. What depth 1 could not say, quantified

The justification for the increment is arithmetic on the file Increment 13 shipped:

| Column | At depth 1 (case body) | At depth 2 (handler body) |
|---|---|---|
| `handler_replies` / `depth2_replies` | `NO` for **82 of 82** | `YES` for **61**, `NO` for 7, `-` for the 14 inline |
| reply classes | not recorded | **87** distinct packet classes named |
| `account_effect` / `depth2_account_effect` | `NONE` 81, `WRITES` 1 | `WRITES` **6**, `READS` **30**, `NONE` 32 |
| body vs frame | `body_at_case` PARSES 61 / NO 21 | `depth2_body_reads` PARSES **42**, LENGTH_ONLY **2**, NO **6**, NO_READER_PARAM **18** |
| database | invisible | DIRECT **0**, VIA_LOCAL_CALL **34**, NO **34** |
| effect continues past the handler | invisible | **36** rows name their next calls instead of asserting them |

Two of those lines are worth stopping on. The 6 `WRITES` rows are a **6-fold** increase over depth 1's single
case-body write, and they are exactly the kind of row an activation decision must not wave through: `142`
→ `ShopHandle.cs:23`, `307` → `ItemTradeHandle.cs:57`, `644` → `DyeingHandle.cs:17`, `1470` →
`CubeHandle.cs:37`, `1706` → `CompetitionEventHandle.cs:44`, `1821` → `EventPickBoardHandle.cs:42`. And the 18
`NO_READER_PARAM` rows are the opposite finding: 18 of the 68 delegations hand the frame to a method that takes
no reader at all, so the foreign body cannot be parsed by it — which is a fact *against* the "corrupt session
state" LIKELY, and could only be produced by looking one frame down.

## 4. Actual implementation

**`tools/gen_misdispatch_hazard_register.js`** (390 → 532 lines, read-only). A tenth authority set and a new
stage 7b ([tools/gen_misdispatch_hazard_register.js:250](file:///D:/TRTH_SERVER_20261028-main/tools/gen_misdispatch_hazard_register.js#L250))
sit between the case-body analysis and the emit: parse the `*Handle.cs` bodies into method records; for each
delegating row take the target from **its own case label's** call, not from anywhere in the file; resolve
`Class.Method` to a method definition; derive the eight cells; emit them before `reason_codes` and extend the
vocabulary. Two properties were treated as the design, not the details:

* **Fail-closed resolution.** `handlerMethod`
  ([tools/gen_misdispatch_hazard_register.js:303](file:///D:/TRTH_SERVER_20261028-main/tools/gen_misdispatch_hazard_register.js#L303))
  throws unless the target resolves to **exactly one** definition — "Ambiguity here is a blocker, not a guess".
  A register that picked one of two same-named methods would be asserting an effect it had not identified. The
  generator therefore refuses to write rather than guess, and a control proves it
  (`d2-ambiguous-target-refused`, exit 1, naming `resolves to 2 definitions`).
* **Every verb qualified as a text read.** `depth2_database_reached` is derived from five tokens
  (`MySqlCommand|MySqlConnection|MySqlCommandHelper|ExecuteNonQuery|ExecuteReader`) matched against source text.
  It says the code a misdispatched frame reaches *mentions* database traffic; no connection was opened, no
  command run, no database read — asserted by `J15` rather than only disclaimed in the header, and the header's
  own scope line says "text only: no connection is opened, no query run".

**The eight columns** (24–31, `reason_codes` moves to 32): `depth2_target_site`, `depth2_reader_handed_in`,
`depth2_body_reads`, `depth2_replies`, `depth2_reply_packets`, `depth2_account_effect`,
`depth2_database_reached`, `depth2_further_effect_calls`. The last is deliberately a *name list*, not a claim:
36 rows pass the effect further, and the register names the next methods instead of expanding them, so the tool
never asserts an effect it did not read. The 14 rows that act in the case body itself carry `-` in all eight, and
`K02` pins that a dash means "inline", not "unread".

**Five new reason codes** take the vocabulary from 12 to 17: `DEPTH2_PARSES_FOREIGN_BODY` 42,
`DEPTH2_EFFECT_DELEGATES_FURTHER` 36, `DEPTH2_DATABASE_TEXT` 34, `DEPTH2_READER_NOT_PASSED` 18,
`DEPTH2_ACCOUNT_WRITES` 6. Each is derived from the columns it sits next to, and `I04` re-derives the whole set
per row, so a code and its columns cannot disagree.

**`tools/tests/MisdispatchHazardAcceptance.cs`** (1019 → 1381 lines) gained section K
([tools/tests/MisdispatchHazardAcceptance.cs:1224](file:///D:/TRTH_SERVER_20261028-main/tools/tests/MisdispatchHazardAcceptance.cs#L1224))
— **a second, differently formulated implementation of the same depth-2 analysis**. It walks the dispatcher with
its own regexes, indexes every method in `AgentServer.Packet` its own way, re-derives the reader's name from the
target's *signature* rather than assuming `reader`, rebuilds the account-alias rule, and requires agreement with
the shipped file cell for cell. It hard-codes 15 measured depth-2 population pins, so a drift in either
implementation is caught by the other. It also cross-checks two things the generator cannot check about itself: that the
reader verdict and the parse verdict cannot contradict each other (`K06` — nothing parses a frame it was never
handed), and that every packet class the reply column names is a type actually declared under
`AgentServer/AgentServer.Packet.Send` (`K08`). Checks went 115 → **126** PASS plus 7 MEAS; `A03`, `A04`, `A10`,
`I02`, `I04` and `J14` were widened in place (column count, the joined-list whitelist, the vocabulary, the
scope-limit line) and `J15` is new outside K.

**Proof that widening the file could not be waved through by the old instrument:** the suite as it stood at
`24a8a6f`, compiled and run against the delivered 32-column register, fails **6 of its own 115** checks —
`A03`, `A04`, `A10`, `I02`, `I04`, `J14`. The two implementations moved together on purpose, not accidentally.

## 5. Exact files changed

All four paths are in commit `bcb305e`; no shipped source, no `.csproj`, no config, no report prose.

| Path | Change |
|---|---|
| [tools/gen_misdispatch_hazard_register.js](file:///D:/TRTH_SERVER_20261028-main/tools/gen_misdispatch_hazard_register.js) | +150/−8 (390 → 532 lines) — stage 7b, the tenth read-only authority and its parsing rules, the depth-2 derivation, 8 columns, 5 reason codes, header tallies |
| [tools/tests/MisdispatchHazardAcceptance.cs](file:///D:/TRTH_SERVER_20261028-main/tools/tests/MisdispatchHazardAcceptance.cs) | +383/−21 (1019 → 1381 lines) — section K, the Send-directory type index, 15 depth-2 population pins, widened A/I/J/S checks |
| [tools/run_increment13_mutation_controls.sh](file:///D:/TRTH_SERVER_20261028-main/tools/run_increment13_mutation_controls.sh) | +111/−8 (226 → 329 lines) — 12 new controls, a per-PID scratch mirror, a `cmp`-based mirror-identity guard, `expect_generator_refuses`, `expect_depth2_moved` |
| [reports/Task12/Task13/Task13_Increment13_MisdispatchHazardRegister.tsv](file:///D:/TRTH_SERVER_20261028-main/reports/Task12/Task13/Task13_Increment13_MisdispatchHazardRegister.tsv) | +102/−88 (128 → 142 lines) — regenerated, not hand-edited: 32 columns, 17-code vocabulary, 4 new depth-2 tally lines |

The register keeps its name (`Task13_Increment13_…`), because it is the same artifact being widened; the header's
first line now reads *"Task 13 Increment 13 — misdispatch hazard register (BLK-4), with Increment 19's depth-2
handler frame"* so the file states which increments produced it.

## 6. Tests and controls added

**12 new mutation controls**, each naming the assertion it must break:

| Control | Mutates | Must do |
|---|---|---|
| `d2-reader-param-renamed` | `ShopHandle.Handle_BuyItem`'s reader parameter name | suite red on **K04** |
| `d2-database-word-added` | insert a `MySqlCommand` line into a handler body | suite red on **K05** |
| `d2-account-write-added` | insert a `Client.CurrentAccount.LastPingTime = 1;` | suite red on **K05** |
| `d2-reply-added` | insert a second `SendAsync(new …)` | suite red on **K04** |
| `d2-target-made-ambiguous` | duplicate `Handle_ItemDetailInfo` in the same class | suite red on **K01** |
| `tsv-depth2-site-line-edited` | hand-edit a `depth2_target_site` line number | suite red on **K03** |
| `tsv-depth2-packet-renamed` | hand-edit a reply class to a non-type | suite red on **K08** |
| `tsv-depth2-reads-edited` | hand-edit `PARSES` → `NO` | suite red on **I04** |
| `d2-signature-rename-moves-register` | the reader rename again | the **regenerated** register's columns 24–32 move, columns 1–23 must not |
| `d2-database-word-moves-register` | the database token again | same |
| `d2-account-write-moves-register` | the account write again | same |
| `d2-ambiguous-target-refused` | the duplicate definition | the **generator exits 1, writes nothing**, and says `resolves to 2 definitions` |

The first eight are the suite's teeth against a stale or hand-edited artifact; the three `…-moves-register`
controls are its teeth against itself — they prove the columns are *derived*, because a source edit that should
change the answer does change it, and provably only there (`expect_depth2_moved` diffs `cut -f24-32` and requires
columns 1–23 to be untouched). The refusal control is the one that matters most for trust: it is the only form of
evidence that a fail-closed path really is closed, and it was exactly the path that turned out not to be (§9.2).
Total controls: 31 → **43**, all behaving.

## 7. Test results

| Command | Exit | Result |
|---|---|---|
| `bash tools/run_increment13_acceptance.sh` | 0 | `reproducible: 82 data rows + 1 column header + 59 comment lines = 142 lines, identical across two runs and to the shipped register`; `INCREMENT 13 MISDISPATCH HAZARD REGISTER ACCEPTANCE PASSED (126 checks)` — 126 PASS / 0 FAIL, 7 MEAS |
| `bash tools/run_increment13_mutation_controls.sh` | 0 | `baseline mirror: green (126 checks)`; `all 43 increment-13 mutation controls behaved as expected`; every mirrored path re-hashed **unchanged**, `Conf.cs`, `Opcodes.cs`, both resolvers and the manifest among them |
| The pre-Increment-19 suite (from `24a8a6f`) against the delivered register | red, as required | `FAILED: 6 of 115 checks` — `A03`, `A04`, `A10`, `I02`, `I04`, `J14` |
| Every `tools/run_*.sh` re-run against the delivered tree (25 = 23 inherited + this instrument's 2) | 0 × 25 | all green in one sweep: Increment 10 76, Increment 11 76, Increment 12 118, Increment 13 **126**, Increment 7 80/80, 9I 111/111, 9J 162/162, 9ER 523/523, `run_increment9j_regression_table` "all 20 regression runners passed", `run_increment9i_regression_table`, descriptor / RX / TX / protocol-surface / 9C / 9D / 9E / 9G all PASS |
| Direct reproducibility, outside any runner | 0 | two fresh `node tools/gen_misdispatch_hazard_register.js` writes into scratch paths are byte-identical to each other **and** to the shipped file; columns 1–23 differ from `HEAD~1`'s file by 0 lines |

The two new measurements the suite prints rather than asserts, verbatim, because they are population facts the
campaign must not turn into coverage claims:

```
MEAS K10   the vocabulary that column tests is grounded in shipped method bodies (340 methods under
           AgentServer/AgentServer.Packet contain one of its five tokens)
MEAS K12   depth-2 census read back from the rows: 42 parse the foreign frame, 2 read only its length,
           6 leave it unread, 18 cannot reach it, 61 reply to the client …
```

## 8. Build results

`MSBuild.exe TR_SERVER.sln -t:Rebuild -p:Configuration=Release -v:m -nologo` (MSBuild from Visual Studio
Community 18): **exit 0, 0 errors** — the string `error` does not occur once in the log — and **123 warning
lines**, the same census Increments 12 and 13 recorded. The stronger statement holds again and is the relevant
one: this increment changed **no** file the solution compiles. The generator is Node, the runner is bash, the
suite is compiled outside the solution by `csc.exe`, and the register is a report artifact, so no warning could
be new, none was silenced and none was touched. The build result is a non-regression proof, not a correctness
claim about depth 2.

## 9. Instrument defects found while building this, each fixed in the instrument

1. **A file-existence check that was wrong about the world.** `K08` first asked whether
   `AgentServer.Packet.Send/<Class>.cs` exists. 548 files declare 583 types, and **6** of the 87 classes the
   register names have no file of their own — `CapybaraShopTodayScheduleAck` and `CapybaraShopUserInfoAck` share
   `CapybaraShopAcks.cs`, while `COMBINATION_SHOP_GET_ITEM_DETAIL_INFO_ACK`, `GetOfficialCompetitionOpenTime_ACK`,
   `eServer_ITEM_COLLECTION_ADD_ACK` and `CompetitionEvent_RoomKindPlayerNum` live in files whose names are
   truncated below the type name (`COMBINATION_SHOP_GET_ITEM_DETA.cs`, `GetOfficialCompetitionOpenTime.cs`,
   `eServer_ITEM_COLLECTION_ADD_AC.cs`, `CompetitionEvent_RoomKindPlaye.cs`). So the check failed on real,
   declared types. The
   **expectation was right** (a reply column must not name a type that does not exist) and the **probe was
   wrong**: it now scans type declarations (`class|struct <Name>`) and asks that question directly, at 87 named
   classes all present among 583 declared types. Nothing was relaxed to green; the count stayed 87.
2. **A greedy regex that made a fail-closed path fail-open.** The method index keyed a definition by the last
   identifier before `(` on a modifier line. For a one-line method (`public void X(...) { SendAsync(new Foo()); }`)
   that is `Foo`, so the control that duplicates `Handle_ItemDetailInfo` was indexed under the wrong key,
   `handlerMethod` counted one definition, and the generator calmly wrote a register — the exact opposite of
   refusing. The head pattern now forbids `;`, `{` and newline inside the return-type span
   ([tools/gen_misdispatch_hazard_register.js:264](file:///D:/TRTH_SERVER_20261028-main/tools/gen_misdispatch_hazard_register.js#L264)),
   a duplicate is seen as a duplicate, and the control bites: exit 1, no output, `resolves to 2 definitions`. The
   register regenerated byte-identically after the fix, which is what proved the fix changed no answer.
3. **Two mutation controls sharing one scratch tree, and a red baseline that was not the code's fault.**
   The mirror path had no PID, so a background re-run and a foreground run collided; the unmutated "baseline must
   be green" step then failed on the *other* run's mutations. The path is now `${TEMP}/trth13i13_mutations.$$`,
   and — because a contaminated mirror can produce a plausible green as easily as a bogus red — the runner now
   `cmp`s all six authorities against the working tree before it mutates anything and refuses to continue with
   `MIRROR REJECTED: … is not an exact copy of this tree, so no control result read from it is evidence`.
4. **A guard of my own that was always true.** The first mirror check tested `-e "$REPO/AgentServer/AgentServer"`,
   which is a real directory in this repository, so it rejected every run for a fake reason. Replacing it with
   content comparison is both honest and stricter: existence proves nothing, equality proves the thing that
   matters. Suspect the instrument, including the part added five minutes ago.
5. **A control planned, then dropped before it was ever written.** `d2-body-parse-removed` would have deleted a
   `reader.Read…` line selected by `^[\t\t\t]reader\.Read`. The one line in `ShopHandle.cs` matching that shape is
   not inside `Handle_BuyItem`, so the control would have mutated an unrelated method and passed or failed for
   reasons unrelated to the claim — a flaky control is worse than no control, so it is not in the file, and this
   report is where that decision is recorded.
6. **One fact the register's own header had to be told.** The `# Depth-2 coverage` line originally implied depth
   2 saw everything reachable. It does not: 36 rows pass the effect further. The header now states that those
   calls are *named* in `depth2_further_effect_calls` "rather than asserted here", and `J14` requires the header
   to carry that sentence — the artifact must document its own remaining limit in its own text.

## 10. What depth 2 decides, and what stays open

For an activation decision the eight columns change the question from "which handler runs" to "what does running
it do", on the same 82 numbers:

1. **61 of the 82 hazards answer the client.** Depth 1 said none of them did. A misdispatched frame now has a
   named reply (87 distinct packet classes across the population), which is the difference between a silent
   stall and a coherent-looking wrong answer reaching the client.
2. **34 of them reach database text, and 6 write account state inside the handler.** `DEPTH2_DATABASE_TEXT` covers
   34 rows, every one of them `VIA_LOCAL_CALL` — the token appears in a method the delegating body calls, not in
   the handler's own body, and `DIRECT` is 0. Depth 1 reported one writer in the whole register; depth 2 reports
   six. Any owner decision about per-number activation now has to be read against those rows — `142`, `307`,
   `644`, `1470`, `1706`, `1821` — not against a count.
3. **18 delegations hand the frame to a method that takes no reader.** Those rows cannot corrupt a body they
   never see, which is evidence *for* the benign interpretation of the hazard and against the blanket "corrupt
   session state" phrasing the Restoration Report carried as LIKELY. The 6 `body_reads=NO` rows (`557`, `1192`,
   `1347`, `1604`, `1706`, `1805`) are the milder version: reader in hand, nothing read.
4. **The gap moved, it did not close.** 36 rows delegate a third time. Closing that is a real depth-3 pass — same
   machinery, one more frame — and its cost is now measurable rather than speculative: it would only be worth
   doing where a depth-2 name is itself an effect claim, which the register lists per row.

Still blocked and unchanged by this increment: D-1…D-4 (owner decisions), rows 14–16 (owner captures), rows
17–18 (owner rulings), BLK-16 (the wire-claim census, drained only by producing authorities, never by rewording),
BLK-6/BLK-7
and BLK-2's runtime half. This increment opened no gate, added no approval entry, granted no permission, touched
no descriptor, ran no client, sent no packet, read no capture and **connected to no database**. `database/` was
not entered.

## 11. Next executable increment

The schedule's unblocked rows are now all delivered (10, 11, 12, 13, 19); 14–18 remain EVIDENCE-/OWNER-BLOCKED
and the register's evidence columns for all 82 rows are still dashes, which only a capture can change. The next
step this campaign can take without an owner is therefore either the depth-3 pass over the 36 rows whose effect
continues past depth 2 — now precisely scoped, since the register names each next call — or holding at
Increment 19 until the capture runbook produces the authority the 82 rows need. Given that a third frame widens
description without producing any of the missing evidence, the honest recommendation is the latter: **BLK-4 is
now as decidable on paper as it will get without a capture**, and the campaign should say that rather than
manufacture a fourth column.
