# Task 13 — Increment 12 Report — operator-facing surface truth (W6 + W5)

**Objective class:** real production source change plus a generator that turns a whole defect class
into a maintained register (TASK 13 PART 3.6 / PART 4 "continue with other independent work").
**Safety statement up front:** no translation gate was opened, no approval entry was added, no
activation permission was granted, no packet body was invented, no raw number was added to the
dispatcher, no reaper behaviour was changed, no client or server was started, no capture was read or
produced, no database was touched. R187506 material was not read or used.

---

## 1. Objective

Stop the shipped process from asserting things about itself that its own configuration contradicts,
and build the instrument that finds the rest of them.

Three surfaces were in scope, all of them listed in roadmap row 12:

1. **The window title** named a client build the compiled process may not serve (W6).
2. **`SocketTimeoutCheck()`** stood in the reaper's coordinate as an empty method that is still
   called, so the timeout path read as implemented (W6).
3. **The `GAME_OPTION_GET_ACK` comment** cited a wire number belonging to a different opcode, and
   presented an R186632-era payload layout as though it applied to the active client. This is the
   "also:" clause of BLK-6 — whose primary meaning is the ACK **body** conflict (CSV says 12 × `b1`
   against `GameOptionGetAck.cs:14-19`'s 3 length-prefixed fields + 2 flags) — and the number was
   already established as wrong in Task 12: `Task12_Increment4_Report.md:68` and
   `Task12_Increment5_Report.md:201-204` both say 780 is `LOG_OUT_REQ` and that the comment "must not
   be used as evidence". What this increment did is make the **source** agree with a conclusion the
   campaign reached two increments ago and never carried into the file (W5).

A per-file fix would have left the class untouched, so the increment also ships
`tools/gen_wire_claim_census.js`: it cross-checks **every** numeric wire claim in `AgentServer`
against three independent authorities and emits the result as a register
(`reports/Task12/Task13/Task13_Increment12_WireClaimCensus.tsv`). PART 4 forbids promoting a mapping
on a name alone; the register is the same discipline pointed at comments — it says which claims are
verified, which are contradicted, and which cannot be attributed at all. It does not edit them.

## 2. Verified source baseline

- Starting commit: `3afeecb` — *Task 13 Increment 11: deliver the dispatch-basis report, roadmap
  correction and log entry*. Both shipped files edited here were clean at the start.
- Working tree at start: the four untracked owner/inherited artifacts (`csv/R187506/`,
  `reports/Task12/Task12_Increment9E_Report.md`, `reports/Task12/Task12_Increment9F_Evidence_Readiness_Report.md`,
  `reports/Task12/Task12_Increment9F_ReadinessMatrix.tsv`) were left untouched; they are still
  untracked and unmodified after this increment.
- Facts re-read from source before editing anything:
  - [AgentServer/AgentServer/Form1.cs:614-615](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer/Form1.cs#L614)
    assigned `"TR SERVER : AgentServer · R186632"` to `Text` and `titleLabel.Text`, and the very next
    statement (`:616`) is `new FileIniDataParser().ReadFile("settings.ini")` — the claim was written
    before the config that could contradict it was even loaded. The same literal appeared twice more
    in the designer region (`:1387`, `:1450`).
  - The build is configuration-selected, not compile-time-selected:
    [ClientConnection.cs:98](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Network.Connection/ClientConnection.cs#L98)
    builds each connection's profile from `Conf.ClientProfileId, Conf.EnableRxTranslation, Conf.EnableTxTranslation`.
  - The reaper: [Form1.cs:599](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer/Form1.cs#L599)
    `if (Conf.EnableTimedOutCheck)` guards the whole `ActorOf(... new SocketCheck() ...)` + Quartz
    registration (`:601`); [SocketCheck.cs:17](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer/SocketCheck.cs#L17)
    is the only expression using `LastPingTime + Conf.TimedOutCheckTime` in this process, and it
    disconnects at `:22`. Compiled defaults are
    [Conf.cs:174](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer/Conf.cs#L174)
    `TimedOutCheckTime = 30000` and `:176` `EnableTimedOutCheck = true`, both overwritten
    unconditionally from the ini at `Form1.cs:636-637`.
  - `SocketTimeoutCheck()` in AgentServer had an **empty body** and was called at `:607`. The
    identical name in the sibling server is a real implementation —
    [Program.cs:101](file:///D:/TRTH_SERVER_20261028-main/CommunityAgentServer/CommunityAgentServer/Program.cs#L101)
    checks `Conf.EnableTimedOutCheck` and arms a `Timer` doing the same `LastPingTime` sweep. So the
    AgentServer method was a leftover name from a moved implementation, not a second reaper.
  - The ACK's two numbers: [Opcodes.cs:737](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/Opcodes.cs#L737)
    `eServer_GAME_OPTION_GET_ACK = 815`; manifest row
    [R187237OpcodeTable.cs:164](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/R187237OpcodeTable.cs#L164)
    `Entry("eServer_GAME_OPTION_GET_ACK", 377, 815)`. The number the comment claimed — 780 — is that
    same manifest's raw wire for a different opcode
    (`:284 Entry("eServer_LOG_OUT_REQ", 780, 1764)`), and the serializer stamps the enum, not the
    wire ([GameOptionGetAck.cs:14](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Packet.Send/GameOptionGetAck.cs#L14)).
- Classification of the baseline: **SOURCE_VERIFIED** for all three defects. No capture and no runtime
  evidence was used, and none was needed to establish that a literal contradicts the config loader in
  the same method, or that a raw number in a comment belongs to another opcode in the shipped manifest.

## 3. Root cause

Three independent causes, one shared enabler.

1. **The title states as a constant something the deployment decides at run time.** `ProtocolProfile.cs`'s
   own header records the design (Task 12-A.2/A.3, ADR-7/ADR-8): one client profile per instance, selected
   from configuration at `Boot()` before the listener starts. So "which build this process serves" is an
   `ini` fact, and `Boot()` prints a build name two lines *before* it reads that `ini` — the literal cannot
   be true at the moment it executes, whatever it says. This is a structural reading of shipped source,
   not a chronological one: the whole upstream tree arrives in a single commit (`1ee6667`), so nothing about
   *when* the suffix was written is knowable from this repository and no such claim is made here.
2. **The empty method is a name without an implementation.** AgentServer's real sweep is the Akka
   `SocketCheck` actor (`Form1.cs:599-605`, `SocketCheck.cs:17`), and the same-named method in the sibling
   server is a `System.Threading.Timer` doing the identical `LastPingTime` predicate
   (`CommunityAgentServer/CommunityAgentServer/Program.cs:101-112`) — which, together with three `Form1.cs` fields the compiler
   reports as never used (`sockettimer`, `checktimer`, `checktimer2`, CS0169), is the structural shape of a
   sweep that was moved out of the timer and into the actor while the call site kept the old name and the
   body was hollowed out — again a structural reading, since the upstream tree arrives squashed. What
   survives in the shipped file is a startup call that *looks* like the second half of the timeout story,
   inside the same method as the real gate. The campaign had already caught this and warned about it:
   Increment 10's log entry records "an empty method that is still called at `:607`… recorded so nobody
   re-reads it as a second sweep". A warning in a report is the right response to a *finding*; the right
   response one increment later is to delete the trap, which is what happened here.
3. **The comment mixed bases and borrowed a foreign number.** `wire 780` is LOG_OUT_REQ's R187237 raw
   value; the GET_ACK is logical 815 with raw 377. The surrounding prose ("so R186632 restores the saved
   window mode…") stated an unverified layout as fact. Both halves were already known — Inc 4 and Inc 5
   quarantined them, and BLK-6's own row carries the comment as an "also:" clause next to its primary
   body-conflict meaning — but known-and-quarantined is not known-and-fixed: the shipped file still said
   it, in a comment and in a log string an operator can paste into a bug report.
4. **Enabler: nothing checked any of this mechanically.** The campaign had a citation-integrity suite for
   `file:line` coordinates (9G) and basis suites for executable code (11), but no instrument that reads a
   *prose* number and asks which basis it claims and whether either authority holds it. Every finding in
   this class so far was produced by a human who happened to look at that line, which is why the fix kept
   landing on one file at a time. The census (H01–H13 of the new suite) is that missing instrument; §10
   reports where its other 30 claims actually stand.

## 4. Actual implementation

1. `Boot()` no longer asserts a build. It now assigns the neutral `"TR SERVER : AgentServer"`
   (`Form1.cs:614-615`) and the two designer literals (`:1387`, `:1450`) lost the suffix, so no
   surface can show a build name before the config is read.
2. The hollow `SocketTimeoutCheck()` was replaced by `ApplyServerTitle()`
   ([Form1.cs:697](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer/Form1.cs#L697)), called
   from `Init()` **after** `Boot()` returns (`:607`), so it reads loaded values. The title is derived
   from exactly the three config facts that decide which protocol the process speaks:
   `profile {Conf.ClientProfileId} · rx:{on|off} · tx:{on|off}`. It cannot be wrong about a build it
   does not know, and it changes when the deployment changes.
3. The reaper's two config facts are now logged next to the profile line
   (`:671`, `EnableTimedOutCheck={3} TimedOutCheckTime={4}`), so a log excerpt corroborates the title
   instead of leaving the sweep's state invisible without a debugger. **This is observability, not a
   behaviour change**: the gate, the actor registration, the threshold source and the Quartz trigger
   are untouched.
4. The GET_ACK comment
   ([LobbyHandle.cs:183-184](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Packet/LobbyHandle.cs#L183))
   now names both bases and both numbers, the `ProtocolDebug` log token changed from `ack=wire780` to
   `ack=logical815 GET_ACK` (`:188`) — the only operator-visible string that lied about an ACK another
   subsystem keys on — and the payload sentence states the BLK-6 limit explicitly (`:190-191`, "not
   body evidence").
5. `tools/gen_wire_claim_census.js` (new) scans every `AgentServer/*.cs` outside
   `*Structuring.Opcode`, extracts each numeric claim with its enclosing type/method, ties it to the
   opcodes stamped in that scope plus the names written in the sentence, and classifies it against
   `Opcodes.cs`, `R187237OpcodeTable.cs` and `csv/trgame_unpacked_opcode.csv`. Its output is committed
   as generated data with the authorities' own counts in the header, and the acceptance suite
   regenerates and byte-compares it.

**Deliberately not done:** no gate, approval list, permission, veto, dispatcher case, packet body or
serializer was modified; no claim in the register was "fixed" by editing prose to match a guess; the
reaper was not enabled, disabled or retuned; no disconnect duration is asserted anywhere (BLK-2).

## 5. Exact files changed

| File | Change |
|---|---|
| [AgentServer/AgentServer/Form1.cs](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer/Form1.cs) | modified — 6 hunks at `:607`, `:614-615`, `:671`, `:695-697`, `:1387`, `:1450`; 9 +/−9 lines; **1513 lines before and after** |
| [AgentServer/AgentServer.Packet/LobbyHandle.cs](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Packet/LobbyHandle.cs) | modified — 3 hunks at `:183-185`, `:188`, `:190-191`; 6 +/−6 lines, comments and one log token; **1236 lines before and after** |
| [tools/gen_wire_claim_census.js](file:///D:/TRTH_SERVER_20261028-main/tools/gen_wire_claim_census.js) | new — the generator |
| [tools/tests/OperatorSurfaceAcceptance.cs](file:///D:/TRTH_SERVER_20261028-main/tools/tests/OperatorSurfaceAcceptance.cs) | new — 118-check suite, sections A–J + S |
| [tools/run_increment12_acceptance.sh](file:///D:/TRTH_SERVER_20261028-main/tools/run_increment12_acceptance.sh) | new — regenerate + byte-compare the register, then compile and run the suite |
| [tools/run_increment12_mutation_controls.sh](file:///D:/TRTH_SERVER_20261028-main/tools/run_increment12_mutation_controls.sh) | new — 31 controls in 6 groups |
| [reports/Task12/Task13/Task13_Increment12_WireClaimCensus.tsv](file:///D:/TRTH_SERVER_20261028-main/reports/Task12/Task13/Task13_Increment12_WireClaimCensus.tsv) | new — generated register, 31 claims |

No other file was staged. Both shipped files kept their exact line counts, so every coordinate cited
by earlier increments — including `LoginPathRegister.cs:67` → `LobbyHandle.cs:168`, which the 9G
citation suite verifies — is still valid.

## 6. Tests added

`OperatorSurfaceAcceptance.cs`, 118 checks; the per-section counts below are what the run reports, not
what the design intended (they were corrected after measuring, per §7).

| Section | Checks | What it proves |
|---|---|---|
| **A** | 8 | the title surface is closed: all 5 title sites are title assignments, none carries a client build token, no *comment* in `Form1.cs` names a build either, only one site composes a longer string, and none of the form's 36 other `Text` literals does |
| **B** | 17 | the derived title is real derivation: `Form1.cs:697` is declared once and called once (`:607`, last act of `Init()` after `Boot()`), assigns label and form together, **lifts into 6 pieces** whose only config reads are profile id + both gates in that order, those three are verified against the **real compiled `Conf`** by name *and* type, and re-evaluating the lifted expression with substituted values tracks the substitution — with `Conf.ClientProfileId = R187237` the false R186632 statement is not merely absent but **not producible** by this code |
| **C** | 7 | the no-op reaper is gone (identifier absent from `Form1.cs` and the whole AgentServer tree, no empty-bodied method left, no stub or comment kept), and the sibling's genuinely working `SocketTimeoutCheck` is still declared, called and gated on the same `Conf` flag — so removing the name from AgentServer blinded nothing |
| **D** | 10 (+1 measured) | the reaper that does exist is untouched: gate → `SocketCheck` actor named `TimeOutCheck` → `CreateJob` → 60 s trigger, one `Receive` deciding on `LastPingTime + Conf.TimedOutCheckTime` (`:17`) and disconnecting (`:22`), threshold read from `Conf` exactly once, compiled defaults `true`/`30000` (`Conf.cs:176`/`:174`), both ini reads inside `Boot()` and **unconditional**, one writer and two readers for the gate; `D10` measures the live deployment rather than asserting it |
| **E** | 10 | the new log line cannot lie: one startup line built from the profile (`:671`), 5 labels / 5 arguments in matching order, placeholders `0..4` with no gap, every field real on compiled `Conf`, inside `Boot()`, no `ProtocolDebug` branch in the file so it prints for every operator |
| **F** | 13 | the GET_ACK facts from three authorities: enum 815 (`Opcodes.cs:737`), manifest raw 377 and logical 815 (`R187237OpcodeTable.cs:164`), 377 ≠ 815, the serializer stamps through the **enum name** with no numeric `WriteOP`, the **real shipped TX resolver** maps 815→377 only when activated and leaves 815 untouched under the shipped gates, RX maps 377→815 back, and 780 is a real R187237 wire belonging to `eServer_LOG_OUT_REQ` whose logical is 1764 (`:284`, `Opcodes.cs:303`) |
| **G** | 14 | the handler text is basis-explicit and its symptom survived: `Handle_GetGameOption` at `:168` still sends the ACK at `:192`, the region states 815 under the word "logical" and 377 under a raw-basis word, 780 appears nowhere in the file, the debug token is `ack=logical815`, the opcode is named and not only numbered, the BLK-6 caveat and its explicit "not body evidence" refusal are present, the login-timeout symptom is still recorded, and the `Conf.ProtocolDebug` gate is unchanged |
| **H** | 12 | the register is generated, not typed: claims == data rows (31), 17 columns everywhere, `verdicts=` equals a recount of the rows, vocabulary closed, MISMATCH ≤ 20 (a new false claim turns this red), no row cites `Form1.cs`, none lies inside `:168-192`, no 780 claim survives, and `enumMembers`/`manifestRows`/`csvRows` equal the counts of the three live authorities (757 / 735 / 2450) |
| **I** | 14 | the citation contract: 1513 and 1236 lines, 11 absolute `Form1.cs` coordinates (476, 495, 599, 607, 610, 636-637, 671, 697, 1387, 1450), `LobbyHandle.cs:168`, and the fact that `LoginPathRegister.cs:67`'s citation of it still resolves |
| **J** | 9 | dormancy: both gates still `false` as compiled, profile default R187237, both approval lists still 0 entries, every descriptor still refuses permission, and **neither file gained a settings writer** — each gate keeps exactly one assignment, from `settings.ini`, absent-key-means-false |
| **S** | 4 | hygiene: the deployment's database credential string was never printed (read only to prove that), no printed line carries a password assignment in any case, the transcript names no connection key, and measurements print as evidence rather than assertions |

`run_increment12_acceptance.sh` step 1 runs the generator into a temp path and `cmp -s` against the
shipped register, printing a `cut -f1-3,16` diff on mismatch; step 2 compiles `Conf.cs`, `Opcodes.cs`,
`OpcodeRxResolver.cs`, `OpcodeTxResolver.cs`, `R187237OpcodeTable.cs`, `ProtocolProfile.cs` and the
suite, so sections B, F and J exercise **real shipped code**, not a transcription.

31 mutation controls, each breaking exactly one shipped fact and requiring the suite to go red, then
re-hashing every mirrored path against the shipped tree: 5 build-claim returns, 5 derivation
breakages (hardcode the profile, invert a ternary, drop the tx fact, delete the call, apply the title
before `Boot()`), 2 no-op-reaper returns, 6 reaper-path breakages (ungate it, bake the threshold,
drop/guard the ini read, delete the new log facts, swap the argument order), 4 GET_ACK claim
breakages (restore `wire780`, strip the basis, strip the BLK-6 caveat, stamp the raw 377 in the
serializer), and 9 register/dormancy/line-count/sibling controls — including
`new-false-wire-claim-added`, which writes a plausible-but-wrong `// Wire 1398 is the GAME_OPTION
GET_ACK.` into the mirrored serializer and requires the **regenerated** register to gain that row,
proving the census actually reads the tree.

## 7. Test results

| Command | Exit | Result |
|---|---|---|
| `bash tools/run_increment12_acceptance.sh` | 0 | register byte-identical to regeneration; `INCREMENT 12 OPERATOR-SURFACE ACCEPTANCE PASSED (118 checks)`; 118 PASS / 0 FAIL |
| `bash tools/run_increment12_mutation_controls.sh` | 0 | baseline mirror green (118 checks); all 31 controls behaved as required; every shipped path re-hashed **unchanged** |
| `bash tools/run_increment11_acceptance.sh` | 0 | 76/76 (it reads `ClientConnection.cs`, re-run, not assumed) |
| `bash tools/run_increment11_mutation_controls.sh` | 0 | 18/18 against the tree as delivered |
| `bash tools/run_increment10_acceptance.sh` | 0 | 76/76 |
| `bash tools/run_increment10_mutation_controls.sh` | 0 | 10/10 |
| `bash tools/run_increment9j_regression_table.sh` | 0 | **all 20 regression runners passed**, exit=0 each — including `run_increment9g_citation_acceptance` and `citation_integrity_acceptance` at 69/69, `run_increment9er_acceptance` at 523/523 and `run_increment7_acceptance` at 80/80 |

Two measured lines the suite prints rather than asserts, because both are environment facts the
campaign must not turn into claims:

```
MEAS D10 local deployment on this machine: EnableTimedOutCheck=false TimedOutCheckTime=300000 — measured, not asserted.
       Whether a real client is dropped after that long is BLK-2 runtime evidence this suite does not have.
MEAS H02 # counts: claims=31 enumMembers=757 manifestRows=735 csvRows=2450
```

Three instrument defects were found and fixed while building this suite, and are recorded because each
would have produced a false green: (1) the generator emitted raw line text, so an embedded tab broke
the 17-column contract — it now normalises runs of tabs and the legend says so, and the shipped
register was regenerated rather than hand-patched; (2) `bin/settings.ini` turned out to be gitignored
(`.gitignore:2 [Bb]in/`), so any assertion on its *values* would have been environment-fragile — the
suite now asserts only structure (keys parse, file byte-identical after reading) and *measures* the
values into the log; (3) four controls initially reported "the mutation changed nothing, so it tested
nothing" because the sed patterns left `+`, `(` and `)` unescaped — fixed in the patterns, not in the
expectations. No assertion was relaxed to reach green.

## 8. Build results

`MSBuild.exe TR_SERVER.sln -t:Rebuild -p:Configuration=Release -v:m -nologo` after the source change:
**exit 0, 0 errors, 123 warning lines** — 55 × CS0169, 24 × CS0414, 21 × CS0649, 9 × CS0219,
6 × CS0618, 4 × CS0661, 4 × CS0660 — every one a pre-existing unused-field, unused-variable, obsolete-
API or `==`/`!=`-override warning. `LobbyHandle.cs` produces none. `AgentServer/Form1.cs` produces 9
(`components`, `sockettimer`, `checktimer`, `checktimer2`, `logScrollRail`, `logScrollThumb`,
`_thumbDrag`, `_thumbDragOffsetY`, `_logUiBusy`) and all 9 are field declarations at lines 51–143,
while this increment's diff hunks are `607`, `614-615`, `671`, `695-697`, `1387`, `1450` — verified
against `git show HEAD~1`, where the same fields already generate the same warnings. Nothing was
changed to silence a warning. All 7 projects rebuilt: `AgentServer.exe`, `CommunityAgentServer.exe`,
`LoadBalanceServer.exe`, `RelayServer.exe`, `RoomServer.exe`, `TRServerSetup.exe`, `LocalCommons.dll`.

Incidental, not acted upon: three of those 9 warnings are `sockettimer`, `checktimer` and
`checktimer2` never being used — independent confirmation of BLK-2's finding that AgentServer's
legacy WinForms timer fields are dead and the Akka `SocketCheck` actor is the only sweep in this
process. Left exactly as shipped; deleting them is a separate decision.

## 9. Commit hash

- Implementation: `a3c44db` — *Task 13 Increment 12: make the AgentServer window title state what the
  deployment actually runs* (7 files, +1381/−15: the two shipped sources, the generator, the suite,
  the two runners and the generated register). It contains no report file.
- Report commit: this commit, containing only `reports/…` paths (this report, the roadmap and the
  implementation log). Staged paths were listed explicitly; no `git add -A`/`.`/`clean`/`reset`/`stash`;
  inline identity `-c user.name='TRTH_SERVER' -c user.email='trth@localhost'`; no remote push, no
  history rewrite; the four untracked owner/inherited artifacts were left in place.
- Every number in §7 and §8 was produced against the tree as delivered by `a3c44db`, after it was
  committed — not from an earlier working state.

## 10. Remaining blockers

One new blocker, created by measuring instead of guessing:

- **BLK-16 — the shipped prose register of numeric wire claims is generated, stale as a set, and only
  4 claims in 31 are verified.** `tools/gen_wire_claim_census.js` classifies each of the 31 numeric
  wire claims in `AgentServer` outside the opcode assemblies: **4 OK_LOGICAL** (the number is a
  candidate's enum value), **20 MISMATCH** (no opcode tied to that sentence holds the number on either
  basis), **1 NAMED_SUBJECT_NOT_IN_ENUM**
  ([LobbyUnhandledHandle.cs:51](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Packet/LobbyUnhandledHandle.cs#L51)
  asserts "Wire 1406 is `eServer_GUILDMATCH_PROTOCOL`". Neither half survives contact with the
  authorities: that name is absent from `Opcodes.cs` and from the R187237 manifest, appearing only in
  the client CSV (`csv/trgame_unpacked_opcode.csv:1297` = Opcode `1306`, wire `b8`), while 1406 is
  absent from all three except as the CSV's `eRoom_SURVIVAL_CHECK_POINT_REQ` row. The `case` the
  sentence sits in ties it to `eServer_SELECT_SHOP_TRADE_INFO_ACK` (5 candidates), **5 UNATTRIBUTED**
  (the sentence names nothing the tool can tie it to) and **1 AMBIGUOUS_SUBJECT**
  ([ClientConnection.cs:522](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Network.Connection/ClientConnection.cs#L522),
  287 candidate opcodes in scope, so no verdict is sound). **Class: EVIDENCE-BLOCKED, deliberately.** A MISMATCH verdict is
  *not* proof that a comment is wrong — several rows cite `debug_trgame` offsets or an older client's
  measurement, and the number may be true for a basis this repository does not hold; it is proof that
  the claim cannot be used as evidence in this campaign. That is the exact failure mode BLK-6 described,
  now enumerated instead of hunted. Repairing a row needs the authority that backs it (a capture, or a
  named source line), not a rewording. This increment repaired **one** row — `LobbyHandle.cs:183-191` —
  because three shipped authorities contradicted it directly (780 belongs to LOG_OUT_REQ: manifest
  `:284`; the ACK is 815/377: `Opcodes.cs:737`, manifest `:164`); the claim count moved 32 → 31 as a
  result, which the register's own header records.
- BLK-2 (session lifetime) — unchanged and **not** advanced by this increment's observability change.
  The mechanism is source-confirmed (`SocketCheck.cs:17` sweeps on `LastPingTime + Conf.TimedOutCheckTime`,
  and the only reachable refresher for an R187237 client needs RX 217→716, which is inactive) and the
  deployment value is now logged instead of hidden, but **no client-visible duration is claimed**: that
  needs runtime evidence nobody in this campaign has. What the source does license is the ordering
  warning already in D-2 — arming the sweep before the refresher path is activated makes the predicate
  true for accounts the sweep is meant to keep.
- BLK-6 — **primary meaning unchanged and still open**: the `GAME_OPTION_GET_ACK` body conflict (the
  client CSV's 12 × `b1` against `GameOptionGetAck.cs:14-19`'s 3 length-prefixed fields + 2 flags,
  Restoration Report §"BLK-6"), which needs a complete-body capture and is untouched here; BLK-7 keeps
  the `SET_REQ` half. What this increment closed is that row's **"also:" clause** — the `LobbyHandle.cs:183-188`
  comment and log token that claimed "Packed GET_ACK (wire 780)" and was flagged "must not be used as
  evidence" from Increment 4 onward. It now states both bases, so a reader cannot be misled by it in the
  first place. Its one live citation survives intact: `Task12_Increment9H_Capture_Readiness_Report.md:186`
  quotes those lines for *"the client will not finish login without it"*, and that symptom sentence was
  kept verbatim (pinned by G12). As a set, the clause generalises into BLK-16, which is its enumerated
  form: 30 more claims in the same category, none of them repaired by guessing.
- BLK-14 (dead `wire == 690` fork) and BLK-15 (lobby numeric labels) — unchanged, still preserved and
  still pinned by Increment 11's controls. BLK-15's 12 unlabelled numbers and BLK-16's 20 MISMATCH rows
  overlap in kind but not in scope: BLK-15 is executable `case` labels, BLK-16 is prose claims.
- BLK-1, BLK-3, BLK-4, BLK-5, BLK-7…BLK-11, BLK-13 keep their inherited ids and meanings. D-1…D-4
  remain the owner's decisions; nothing here pre-empts them.

## 11. Next executable increment

Increment 13 (READY, W3): generate BLK-4's 82 misdispatch rows into a maintained hazard register so an
activation decision can be made per number instead of globally, seeded with the 5 double-translation
pairs already pinned by Increment 11's E04/E05 and the `1368`-style raw-as-logical labels from BLK-15.
It needs no owner decision and no capture.

Blocked, in the order they become unblocked: D-1 (LIVE_MSG pre-login admission) and D-2 (sweep policy)
are the owner's; Increments 14–16 need the runbook captures (S1/S3, the 734-byte `GAME_OPTION_SET_REQ`
body, the 9 inner namespaces); 17 needs a ruling on UDP_STATISTICS and wire 14; BLK-16 repair needs one
backing authority per row and can proceed row by row alongside implementation work.
