# Task 13 — Increment 13 Report — the BLK-4 misdispatch hazard register (W3)

Roadmap row: **13**. Scope: turn BLK-4's 82 misdispatch rows into a maintained, generated hazard register so
that an activation decision can be made **per number** instead of globally.
Exit test: *generator + acceptance suite; census reproducible from `Opcodes.cs` and the manifest* — met in full.
Commits: implementation `b5df8d7`, instrument repairs `46339ed` + `cdf6c3f`, this report follows as the fourth
commit. No shipped source file was modified by this increment.

## 1. Objective

BLK-4 has always been stated as a count: 82 R187237 client wires, while the RX gate is closed, are the numeric
value of some *unrelated* `Opcodes` member that the dispatcher actually cases, so a frame laid out for packet A
runs packet B's handler. A count cannot be approved. The owner needs, for each of those 82 numbers, which
handler runs, where that case body sits, whether it consumes the foreign body, what happens to that same
number if RX *were* enabled for it alone, whether it is reachable before login today and after activation,
whether `default:` would have answered it instead, and what evidence already exists.

So this increment produced that table as an **instrument**, not as a document: `node
tools/gen_misdispatch_hazard_register.js` derives every cell from shipped source, and a C# suite that re-derives
the same classification with its own independently written walk of the dispatcher has to agree with it row for
row. Two things were required of the instrument beyond the roadmap's exit test:

1. **Reproducibility without rewriting the tree.** Verification runs the generator twice into `$TEMP` and
   `cmp`s both against the shipped file; nothing regenerates into the working copy, so a green run cannot
   quietly "fix" a stale artifact, and the file carries no clock.
2. **Per-number facts that survive a source change.** Every header tally is re-parsed *and* recomputed, so a
   hand-edited cell, a drifted authority or a new colliding wire turns the suite red rather than producing a
   plausible-looking file.

## 2. Verified source baseline

Everything below was measured against the tree at `add59c5` (Increment 12's report commit) before the first
edit, and again after delivery; the second measurement is what §7 reports.

| Authority | What it contributed | Measured |
|---|---|---|
| [AgentServer/AgentServer.Structuring.Opcode/Opcodes.cs](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/Opcodes.cs) | name → logical (R186632) value | 757 named members, 754 distinct values (3 aliases) |
| [AgentServer/AgentServer.Structuring.Opcode/R187237OpcodeTable.cs](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/R187237OpcodeTable.cs) | the R187237 client's own numbers | 735 `Entry` rows = 101 identity + 634 reshuffled |
| [AgentServer/AgentServer.Network.Connection/ClientConnection.cs](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Network.Connection/ClientConnection.cs) | what the dispatcher really does | 1940 lines, `switch ((Opcodes)num)` at `:482` and `:493`, 283 `case Opcodes.*` labels over 283 distinct values, 9 fall-through labels, pre-login guard at `:460` with 11 names |
| [AgentServer/AgentServer.Packet/PackedAckMap.cs](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Packet/PackedAckMap.cs) | the `default:` empty-ACK fallback | 24 `ReqOpcodeToAckOpcode` keys + 10 explicit `opcode ==` tests = 26 distinct |
| [AgentServer/AgentServer.Packet/LobbyUnhandledHandle.cs](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Packet/LobbyUnhandledHandle.cs) | the lobby fallback | 74 distinct `switch (serverOp)` case values |
| [AgentServer/AgentServer.Structuring.Opcode/LoginPathRegister.cs](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/LoginPathRegister.cs) | evidence already on file | 21 Rx descriptors, 0 of them for any of the 82 hazards |

Gate state re-verified, not assumed: `Conf.EnableRxTranslation=false`, `Conf.EnableTxTranslation=false`
(compiled defaults, read through the real `Conf` type), `R187237OpcodeTable.ApprovedRxEntries` and
`.ApprovedTxEntries` both 0 entries, and every descriptor built by the shipped `Rx()`/`Tx()` helpers carries
`activationPermission: false` — the literal is read from those helpers, so a future permission flip changes
this register instead of being contradicted by it.

The census is the arithmetic the whole increment rests on, and the header prints it so it can be checked by
hand: `735 = 101 identity + 634 reshuffled; 634 = 82 + 120 + 432` — 82 MISDISPATCH (a cased handler runs),
120 NAMED_NOT_CASED (a real enum member no label reaches, answered by `default:`), 432 NOT_AN_ENUM_MEMBER
(not an enum value at all, answered by `default:`).

## 3. Root cause

`AgentServer/AgentServer.Network.Connection/ClientConnection.cs:436` is `num = Profile.Rx.Resolve(wire, out
rxMappingApplied);` — one resolution site, before both switches. With the gate closed and no approved pair,
the shipped resolver returns the wire unchanged, so `wire == num`, and the `switch ((Opcodes)num` at `:482`
selects a handler by **numeric coincidence** rather than by protocol identity. That is the entire mechanism of
BLK-4, and it is why the hazard is live today rather than a consequence of activation: activation *removes*
each row as a misdispatch and replaces it with whatever the true logical does, which the register records per
row in `true_logical_cased`.

Two consequences the campaign had been stating loosely, and can now state exactly:

* The pre-login guard at `:460` tests `num`, i.e. the **unresolved** value while the gate is closed. Reachability
  before login is therefore a property of the number *and of the gate state*, which is why the register carries
  `prelogin_off` and `prelogin_on` as separate columns instead of one "pre-login" boolean.
* Falling into `default:` is not the same as being unanswered: `PackedAckMap`'s 26 values and
  `LobbyUnhandledHandle`'s 74 are real behaviours. The register records which of the 82 would be answered by a
  shim if RX were enabled for that row alone — and `AckOpcodeIntCount` must **not** count as coverage, because
  it is keyed on ACK opcodes and only sizes a reply body.

## 4. Actual implementation

**`tools/gen_misdispatch_hazard_register.js`** (390 lines, read-only). Nine stages: parse the enum; parse the
manifest; find both dispatch switch regions by brace balance and every `case Opcodes.X:` label with its body;
resolve fall-through labels to the body they actually execute; read the pre-login guard; read both shims' value
sets; read the Rx descriptors **and the permission literal from the shipped `Rx()`/`Tx()` helpers**; analyse
each case body (first call, `packetReader` use, `SendAsync`, `CurrentAccount` effect, nested switch); classify
all 735 wires and emit 82 rows × 24 columns with a self-describing header. It never runs the server or client,
never sends a packet, never reads a capture, never opens a gate and never modifies a source file — the last two
of those are asserted by the suite (J12/J13) rather than only claimed in the header.

**The 24 columns** are the decision, in this order: the wire and what it really is (`raw_wire`, `client_name`,
`manifest_site`, `true_logical`), what runs instead and where (`hijack_enum`, `hijack_declared_at`, `case_site`,
`handler`, `body_at_case`, `handler_replies`, `account_effect`, `nested_switch`), what activation for this row
alone would do (`true_logical_cased`, `true_logical_case_site`, `hijack_legit_raw`, `prelogin_off`,
`prelogin_on`, `ack_shim`, `lobby_shim`), what is already on file (`evidence_class`, `body_status`,
`collision_status`, `activation_permission`) and `reason_codes`.

**`reason_codes` is the part a reader is meant to argue with.** Twelve machine-derived facts, no recommendation:
`TRUE_LOGICAL_NOT_CASED` 53, `TRUE_LOGICAL_IS_ALSO_A_CLIENT_WIRE` 26, `BODY_NOT_CONSUMED` 21,
`HANDLER_BRANCHES_AGAIN` 5, `HIJACK_HANDLER_HAS_NO_MANIFEST_ROW` 5, `LOBBY_SHIM_COVERS_TRUE_LOGICAL` 5,
`HANDLER_BODY_FROM_FALLTHROUGH` 3, `PRELOGIN_LOST_ON_ACTIVATION` 2, `ACK_SHIM_COVERS_TRUE_LOGICAL` 1 and
`BODY_DELEGATES_TO_HANDLER_CLASS` 68; `PRELOGIN_GAINED_ON_ACTIVATION` and `CASED_IN_BOTH_SWITCHES` fire on 0
rows today but stay in the vocabulary because the code that derives them is real. One row (`1532`) carries
`NONE`, and the suite pins that count and the invariant that a `NONE` row still reaches a cased handler.

**Instrument defects found while building this, each fixed in the instrument and re-measured — not one
expectation relaxed:**

1. `activation_permission` was hardcoded `false`. Now read from the shipped helpers, so `permission-granted`
   (a mirror with `activationPermission: true`) turns the suite red — the register cannot silently keep
   asserting "nothing is approved" after somebody approves something.
2. `AckOpcodeIntCount` keys were being counted as `default:` coverage, which made raw `48` look "would be
   answered". H07/H08/H09 now pin the distinction, including that the 48 row reads `ack_shim=NO`.
3. The lobby shim was undercounted (only `(ushort)Opcodes.` forms matched, not bare numerics) — 74 is now
   derived from `switch (serverOp)` itself and cross-checked by H11.
4. Fall-through labels produced `(nothing)` bodies. Body scanning now tracks the real end of each label and
   resolves `case A: case B: body` to B's body, marking `HANDLER_BODY_FROM_FALLTHROUGH` (3 rows).
5. `J11` used `Regex.Matches` without `Multiline` against a `^`-anchored pattern, so it counted 0 switches and
   asserted nothing. It now counts switch heads line by line and requires 2.
6. `A10` forbade `|` in every column, which is vacuous-to-wrong because `reason_codes` legitimately joins with
   `|`; the rule now applies to the other 23 columns and `reason_codes` gets its own vocabulary check.
7. `I06` estimated "10 rows carry no reason code"; measurement said 1. The constant follows the measurement and
   the row now carries an invariant instead of a guess.
8. The header tallies were compared loosely. `I05` now tokenises the tally line and requires a **bidirectional
   exact match** with a recount from the rows, so both a stale number and a hand-added token fail.
9. `handler_replies` and `account_effect` were nearly constant columns, i.e. decorative. The cause was real and
   worth stating: 68 of the 82 case bodies hand the frame to a handler class one call frame deeper. So the
   generator gained `BODY_DELEGATES_TO_HANDLER_CLASS`, a body-status census line and an explicit **Scope limit**
   line, the two column docs were rewritten to say "the case body itself, a handler class is not followed into
   its own body", and F10/F11/J14 pin that the shapes partition 82 and that the reason code and the column
   cannot disagree. This is the honest treatment of an evidence gap: named, counted and machine-checked, not
   papered over and not deleted from the register.
10. The **runner** overstated the row count, and it surfaced only when this report quoted it: step 1's
    `grep -c -v '^#'` also matched the tab-separated column header, so a green run printed "83 data rows" beside
    a register that says 82 in its own header, its tallies and its suite. Fixed after delivery in `cdf6c3f`; the
    register, the generator and the suite were unchanged. The defect was only cosmetic, but a measurement line
    that disagrees with the artifact it measures is a number waiting to be cited wrongly.

**`tools/tests/MisdispatchHazardAcceptance.cs`** (1019 lines, 115 checks + 5 measured lines, sections A–J + S)
does not reuse the generator's scan. It compiles `Conf.cs`, `Opcodes.cs`, `OpcodeRxResolver.cs`,
`OpcodeTxResolver.cs`, `R187237OpcodeTable.cs` and `ProtocolProfile.cs`, reads the dispatcher and the two shims
and the descriptor file as text, and re-derives the classification its own way. Section E constructs the **real
shipped resolver** per row and proves both that `Resolve` maps raw→logical only when activated and that the
chain guard throws for every one of the 26 rows whose true logical is itself a client wire.

## 5. Exact files changed

| File | Change |
|---|---|
| [tools/gen_misdispatch_hazard_register.js](file:///D:/TRTH_SERVER_20261028-main/tools/gen_misdispatch_hazard_register.js) | new — the generator, 390 lines, read-only over the repository |
| [reports/Task12/Task13/Task13_Increment13_MisdispatchHazardRegister.tsv](file:///D:/TRTH_SERVER_20261028-main/reports/Task12/Task13/Task13_Increment13_MisdispatchHazardRegister.tsv) | new — the register: 128 lines = 45 header comments + column header + 82 rows, 24 columns, LF, no clock |
| [tools/tests/MisdispatchHazardAcceptance.cs](file:///D:/TRTH_SERVER_20261028-main/tools/tests/MisdispatchHazardAcceptance.cs) | new — 115-check suite, sections A–J + S |
| [tools/run_increment13_acceptance.sh](file:///D:/TRTH_SERVER_20261028-main/tools/run_increment13_acceptance.sh) | new — step 1 regenerates twice into `$TEMP` and byte-compares; step 2 compiles and runs the suite |
| [tools/run_increment13_mutation_controls.sh](file:///D:/TRTH_SERVER_20261028-main/tools/run_increment13_mutation_controls.sh) | new — 31 controls in 7 groups |
| [tools/run_increment9i_mutation_controls.sh](file:///D:/TRTH_SERVER_20261028-main/tools/run_increment9i_mutation_controls.sh) | modified — control `m6` repaired, see §7; +24/−6, no shipped source touched |
| [tools/run_increment13_acceptance.sh](file:///D:/TRTH_SERVER_20261028-main/tools/run_increment13_acceptance.sh) | modified — `cdf6c3f`: step 1's measurement line counted the column header as a data row and printed "83 data rows" for a register of 82; it now separates data rows, the column header and the comment lines, and the three sum to the file's line count. The suite's own row pin (A05) was always right; only the number an operator reads was wrong |

`.gitattributes` pins `*.tsv text eol=lf`, so the register's byte-reproducibility survives a fresh checkout.
No `.cs`, `.sh` or `.js` under `AgentServer/` changed: the generator and the suite are the only new readers of
the shipped dispatcher, and both treat it as text.

## 6. Tests added

| Section | Checks | What it proves |
|---|---|---|
| **A** | 12 | the file is the artifact the roadmap names: 45 header comment lines, exactly 24 columns on every line, 82 data rows, no tab-count drift, `reason_codes` excluded from the no-pipe rule that guards the other 23 columns, no `YYYY-MM-DD` anywhere and no `Date` in the generator |
| **B** | 14 | the header's citations are true of the code as compiled: 757/754 from the real enum, 735 rows and the identity/reshuffled split from the real manifest, 283 labels and 2 switch regions found by the suite's own walk, the guard line and both switch lines cited at the coordinates this suite locates, the shim counts read from the shim files, 21 descriptors and both permission literals read from the shipped helpers |
| **C** | 10 (+1 measured) | a **second implementation** reaches the same census: re-derived MISDISPATCH == 82 == the row count, the three categories partition 634, no wire is classified twice, the header's arithmetic line parses into 7 numbers that all match the recomputation, and the identity population is provably not in the hazard set |
| **D** | 10 (+1 measured) | every row names a handler that really runs: `hijack_enum` is the label cased at exactly that value, `case_site` is that label's line in `ClientConnection.cs`, `hijack_declared_at` is that member's line in `Opcodes.cs`, no row's hijacked handler is the packet the frame actually is (the definition of the hazard), and raw `80` is shown end to end as a measurement |
| **E** | 7 (+1 measured) | the shipped resolver performs the arithmetic the register describes: activation of one pair maps raw→logical and reports `applied`, the single-argument overload agrees, the gate-closed path returns the raw unchanged (which is why all 82 are live today), **the chain guard throws for all 26 chain-risk rows**, and nothing is approved on either side |
| **F** | 13 | the body columns describe the cited case body and not a belief about the handler: `packetReader` consumption re-derived per row against the cited line, 61 PARSES / 0 LENGTH_ONLY / 21 NO partition 82 and equal the header's census sentence, the handler shapes 68 delegate / 12 inline / 2 swallow partition 82 too, `BODY_DELEGATES_TO_HANDLER_CLASS` fires exactly on the delegating rows, and the two descriptor-coverage header sentences match the dash columns |
| **G** | 10 | pre-login reachability is a property of the number and of the gate: `prelogin_off`/`prelogin_on` re-derived from the guard's own value set for both the raw and the logical of every row, the 2 losses and 0 gains identified, and the guard reads the unresolved value |
| **H** | 11 | what `default:` really covers: 24 + 10 = 26 ack values and 74 lobby values re-read from the shim files, every row's `ack_shim`/`lobby_shim` cell matched against those sets, `AckOpcodeIntCount` proven **not** coverage (H07/H08/H09 pin the raw-48 case), and measured coverage of this hazard set is 1 ack row + 5 lobby rows |
| **I** | 11 (+1 measured) | the reason codes are re-derivable from the row they annotate: all 12 codes recomputed per row, the header tally an exact bidirectional recount, `NONE` rows == 1 with the invariant that such a row still reaches a cased handler, 29 + 53 == 82 for `true_logical_cased`, the chain-risk population == 26, and `CASED_IN_BOTH_SWITCHES` measured at 0 rows today |
| **J** | 13 (+1 measured) | producing the register moved nothing: both gates still `false` as compiled, both approval lists still empty, the deployment ini opens neither gate, the five shipped authorities have their exact line counts (1940 / 344 / 214 / 778 / 775 / 91), the dispatcher still cases exactly 283 members and resolves exactly once, the generator states its own limits and writes none of the files it reads, and the register's Scope-limit line names the reason code it quantifies |
| **S** | 4 | the run leaks nothing: no printed line is a credential assignment, no capture file or `.pcap` is named, no IPv4 appears, and every row's name is a manifest-declared opcode so no synthetic subject can ride along |

31 mutation controls, each breaking exactly one shipped fact in a `$TEMP` mirror and requiring the suite to go
red (24) or the **regenerated** register to move (7), then re-hashing every mirrored path against the shipped
tree: 3 census controls (make a hazard an identity pair, collide two raw wires, renumber an enum member), 3
dispatcher controls (rename the hijack label, drift the file's line count, delete a fall-through partner **on
one line** so only the fall-through fact changes), 2 guard controls, 4 shim controls, 4 descriptor/permission/
gate controls, 8 hand-edited-register controls (a hijack cell, an added reason code, a deleted row, four
different header sentences, the column header), and 7 register-moves controls including
`body-delegation-removed` and `fallthrough-partner-removed-register`.

Two controls were wrong before they were right, and both are recorded because each was a *false* result:

* `ack-special-case-dropped` and `body-delegation-removed` aimed at text that does not exist
  (`eServer_LIVE_MSG` as an ack test; `Handle_GetAvatarItems(client, packetReader)`). Retargeted to the shipped
  `PackedAckMap.cs:216` test and the real `ClientConnection.cs:705` call — the ack one now bites the exact fact
  it names, since `983 → 915` is the register's only ack-covered row.
* `fallthrough-body-split` appended `break;` **to the label line** and the suite stayed green. That is not a
  passing test, it is an instrument that cannot see the mutation: both implementations match the label by
  prefix and read the body from the next line, so same-line code is invisible to them. Replaced by deleting
  the partner label on its own line, which keeps `ClientConnection.cs` at 1940 lines and therefore cannot be
  passed off by the line-count pin — and it turns 4 assertions red.

`expect_red`/`expect_register_moves` also gained a guard this increment found the hard way: a rejected `sed -E`
program truncates its redirect target, and the mirror had "succeeded" by testing an *empty* file. Mutations now
land through a side file, must survive `sed` and must be non-empty before they replace the target. Six controls
were in fact being silently mis-applied (tab-indented `[ ]+` patterns that never matched, and one unmatched
paren) and all six now behave.

## 7. Test results

| Command | Exit | Result |
|---|---|---|
| `bash tools/run_increment13_acceptance.sh` | 0 | `reproducible: 82 data rows + 1 column header + 45 comment lines = 128 lines, identical across two runs and to the shipped register`; `INCREMENT 13 MISDISPATCH HAZARD REGISTER ACCEPTANCE PASSED (115 checks)` — 115 PASS / 0 FAIL, 5 MEAS. This is the post-`cdf6c3f` print; before it the same green run said "83 data rows" |
| `bash tools/run_increment13_mutation_controls.sh` | 0 | baseline mirror green (115 checks); **all 31 controls behaved as required** (24 red-as-required, 7 register-moved); every shipped path re-hashed unchanged |
| Every `tools/run_*.sh` re-run against the delivered tree (25 = 23 inherited + this increment's 2) | 22 → 25 pass | First pass: all green except `run_increment9i_mutation_controls.sh`, which was red for a real reason and is repaired below. Re-run after `cdf6c3f`: **all 25 exit 0** — `run_increment9j_regression_table` at 20/20, `citation_integrity_acceptance` at 69/69, `run_increment9er_acceptance` at 523/523 |
| `bash tools/run_increment9j_regression_table.sh` | 0 | all 20 regression runners green, unchanged — including `citation_integrity_acceptance` and `run_increment9g_citation_acceptance` |
| `MSBuild.exe TR_SERVER.sln -t:Rebuild -p:Configuration=Release` | 0 | 0 errors, 123 warning lines, identical to the Increment 12 baseline (§8) |

The five lines the suite *measures* instead of asserting, printed verbatim from the run, because they are
environment or history facts the campaign must not convert into claims:

```
MEAS C10   categories: 101 identity / 82 misdispatch / 120 named-not-cased / 432 not-a-member
MEAS D10   raw 80: eServer_GUILDMATCH_GET_PARTY_ID_REQ (true logical 798) runs
           ItemHandle.Handle_GetAvatarItems at AgentServer/AgentServer.Network.Connection/ClientConnection.cs:704
MEAS E05b  of those 26 chain-risk rows, 26 have a second reshuffled client sitting on that logical value today;
           the remaining 0 land on an identity row or on this client itself, where no co-approval pair exists yet
MEAS I12   CASED_IN_BOTH_SWITCHES fires on 0 rows: the 283 labels carry 283 distinct values, so no number is
           cased twice today and the code stands ready for the day one is
MEAS J04   local bin/settings.ini reports rx=(absent) tx=(absent); the register describes the shipped default
           deployment either way
```

**A defect found in the inherited chain, and repaired.** Re-running every runner under `tools/` — not just the
20 in the 9J table — turned `run_increment9i_mutation_controls.sh` red, and the red is real: its control `m6`
extracted `git show HEAD:` of the login-path register and required citation integrity to go red on those
"stale" coordinates. Once 9I's own citation repair was committed, HEAD equalled the working copy, so the file
under test was no longer stale, the suite stayed green, and the control reported **OK forever without testing
anything**. `3c5c542` (the revision the repair landed on) is now pinned instead of `HEAD`, and both premises
the old version only assumed are checked first: the shipped register must verify green, and the copy under test
must actually differ from it. The control bites again — 21 citation checks red — and the runner exits 0.
This is commit `46339ed`, deliberately separate from the register itself.

That blind spot is why the failure existed at all: `run_increment9i_mutation_controls.sh` is **not** one of the
20 cases in `run_increment9j_regression_table.sh`, so no inherited table ever re-ran it. This increment's
verification therefore runs every `tools/run_*.sh` it owns rather than trusting the table's coverage, and says
so; the table itself is left at 20 cases so that every earlier report's "all 20 runners" claim stays true.

## 8. Build results

`MSBuild.exe TR_SERVER.sln -t:Rebuild -p:Configuration=Release -v:m -nologo`: **exit 0, 0 errors, 123 warning
lines** — 55 × CS0169, 24 × CS0414, 21 × CS0649, 9 × CS0219, 6 × CS0618, 4 × CS0661, 4 × CS0660 — byte-for-byte
the class census Increment 12 recorded. All 7 targets built (`AgentServer.exe`, `CommunityAgentServer.exe`,
`LoadBalanceServer.exe`, `RelayServer.exe`, `RoomServer.exe`, `TRServerSetup.exe`, `LocalCommons.dll`).

The stronger statement is available here: this increment touched **no** file the solution compiles, so no
warning could be new and none was silenced. Nothing was changed to quiet a diagnostic, and the register's own
suite is compiled outside the solution by `csc.exe`, so it adds no project reference and no build surface.

## 9. Commit hashes

- Implementation: `b5df8d7` — *Task 13 Increment 13: generate the BLK-4 misdispatch hazard register from
  shipped source* (5 files, +1822: the generator, the generated register, the suite and the two runners). No
  report file, no shipped source.
- Instrument repair: `46339ed` — *Task 13 Increment 13: repair the 9I stale-coordinate control, which had
  unlocked itself* (1 file, +24/−6).
- Measurement repair: `cdf6c3f` — *Task 13 Increment 13: stop the acceptance runner counting the column header
  as a data row* (1 file, +4/−1; the runner re-verified green at 115 checks afterwards).
- Report commit: this commit, containing only `reports/…` paths (this report, the roadmap, the implementation
  log). Staged paths were listed explicitly; no `git add -A`/`.`/`clean`/`reset`/`stash`; inline identity
  `-c user.name='TRTH_SERVER' -c user.email='trth@localhost'`; no remote push, no history rewrite; the
  untracked owner and inherited artifacts were left in place.
- Every number in §6–§8 was produced against the tree as delivered by `b5df8d7` + `46339ed` + `cdf6c3f`, after
  those commits — not from an earlier working state.

## 10. What the register decides, and what stays blocked

The 82 rows are decision material, not a recommendation, and three findings are the reason the table was worth
building:

1. **The only hazard that writes server state is the LIVE_MSG row.** `account_effect=WRITES` occurs exactly
   once, raw `1129` = `eServer_CHALLENGE_MAP_END_REQ`, whose hijacked body is `CurrentAccount.LastPingTime` —
   the D-1/D-2 subject itself, reached today by the wrong packet. Its neighbour `716` (`ITEM_ONOFF_ACK` →
   `GET_SERVER_TIME_REQ`, `LobbyHandle.HandlePingTime`) is the second state-adjacent row. Both lose pre-login
   reachability when activated (`PRELOGIN_LOST_ON_ACTIVATION`, the only 2 rows), so an activation that ignores
   them changes login-time behaviour as well as in-game behaviour. BLK-2's timeout evidence therefore belongs
   to this table, not only to D-1.
2. **26 of the 82 cannot be approved alone.** Their true logical is itself another client's wire, and the
   shipped resolver's chain guard throws on exactly that set — verified by constructing the real
   `OpcodeRxResolver` per row. All 26 have a reshuffled co-approvable counterpart today (`E05b`), which turns
   "who signs off 1761" from a single-pair question into a set question, and is the strongest argument yet for
   per-number rather than global activation decisions.
3. **None of the 82 has any evidence on file.** `evidence_class`/`body_status`/`collision_status`/
   `activation_permission` are dashes for every row: the campaign's 21 descriptors cover the *unhandled*
   population, not this one. `BLK-4` is therefore still open after this increment, in a precisely better state:
   82 numbers, each with a named handler, a cited body, a stated reachability and a stated evidence gap.

The scope limit is in the file and asserted by the suite, so it cannot be forgotten: 68 of the 82 case bodies
delegate to a handler class this generator does not follow (`BODY_DELEGATES_TO_HANDLER_CLASS`). That is a
named gap in the evidence, **not** a clean bill of health, and it is the single largest remaining piece of
unblocked implementation work (see §11). `handler_replies=NO` for all 82 similarly means "the case body sends
nothing itself", not "the client hears nothing".

Still blocked, unchanged by this increment: D-1…D-4 (owner decisions), rows 14–16 (owner captures), rows
17–18 (owner rulings), BLK-16 (31 unverifiable wire claims needing authorities, EVIDENCE-BLOCKED by design),
BLK-6/BLK-7 (the `GAME_OPTION_GET` ACK body conflict) and BLK-2's runtime half. This increment opened no gate,
added no approval entry, granted no permission and touched no descriptor.

## 11. Next executable increment

Everything left in the schedule that is not owner- or evidence-gated is a gap this register just named. The
next unblocked increment therefore is:

**Increment 19 (roadmap row 19, W3 continued) — close the delegation gap.** Rows 14–18 of the schedule are
already claimed by other workstreams and are owner- or evidence-gated, so this new unblocked work takes the next
free row instead of renumbering anything; it is the first row the campaign has had to add to itself.

Follow each of the 68 `BODY_DELEGATES_TO_HANDLER_CLASS` rows one call frame into its handler — 29 distinct
`Handle` classes under `AgentServer/AgentServer.Packet/`, 68 distinct `Class.Method` targets — and record, per
row, whether that body reads `packetReader` fields, at what offsets, and what it writes. The generator gains a
depth-2 authority set and the hazard register gains the columns that would let `handler_replies` and
`account_effect` stop being case-body-only; the suite's `BODY_DELEGATES_TO_HANDLER_CLASS` population then
becomes the count of rows that *still* cannot be resolved, and should fall toward 0. Exit test: the register
states, for each of the 82, either the effect or an explicit named reason it cannot. No activation, no gate, no
runtime.

Roadmap rows 14–18 remain EVIDENCE-/OWNER-BLOCKED and BLK-16 remains drained only by producing authorities,
never by rewording a claim. Increment 13 is delivered; the campaign continues.
