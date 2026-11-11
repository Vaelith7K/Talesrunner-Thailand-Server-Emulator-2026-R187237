# Task 13 — R187237 Implementation Log

Running record of TASK 13. One entry per increment, each carrying the eleven items PART 8 requires.
Plan and dependency classes: `reports/Task12/Task13_R187237_Full_Completion_Roadmap.md`.
Inherited blocker ids (BLK-1…BLK-13) come from
`reports/Task12/Task12_R187237_Completion_Restoration_Report.md` §6 and are never renumbered here.

Evidence classes are reported as the task demands them — **source implementation** / **synthetic test
verification** / **build verification** / **actual Client runtime verification** — and a lower class is
never allowed to imply a higher one.

---

## Increment 10 — LIVE_MSG (R187237 wire 1761 → logical 1129)

**Objective.** Stop auditing and settle the one candidate that decides whether an R187237 client can
stay connected: trace wire 1761 through the real shipped path, prove with executable checks what is
and is not active, hand the owner a complete activation decision, and close BLK-2 (session lifetime)
and the filter-only alternative with measurements rather than inference.

**Verified source baseline.** `8647d4d` (*Task 12: deliver the R187237 completion-track restoration
report*), the single commit after the brief's stated starting baseline `b1555f1`
(*Task 12 Increment 9K*). `git log --oneline b1555f1..8647d4d` → one commit; `git status` before the
work showed only the four preserved untracked entries (`csv/R187506/`,
`Task12_Increment9E_Report.md`, `Task12_Increment9F_Evidence_Readiness_Report.md`,
`Task12_Increment9F_ReadinessMatrix.tsv`) and no implementation existed after the Restoration Report,
so nothing had to be salvaged. No Task 13 roadmap or log existed either, so both were created.

**Root cause.** `ClientConnection.HandleReceived` resolves the RX wire once
([:433-436](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Network.Connection/ClientConnection.cs#L433))
and then runs the pre-login allowlist and the dispatcher against the **resolved** number
([:460](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Network.Connection/ClientConnection.cs#L460),
[:493](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Network.Connection/ClientConnection.cs#L493)).
While `EnableRxTranslation=false` the resolved number *is* the client's raw wire, so an R187237
keepalive arrives as 1761 — a number that is not in the allowlist and not a value of this server's
`Opcodes` enum — and is dropped pre-login or falls to `default:` post-login. The refresh of
`LastPingTime` lives only on the resolved side of that boundary
([:668-673](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Network.Connection/ClientConnection.cs#L668)).
This is a numeric-basis gap, not a missing handler.

**Actual implementation.** No production source was changed, and none of PART 2.3's prohibitions were
touched: RX translation stays off, both approval lists stay empty, every
`activationPermission` stays false. What was added is executable evidence:

* `tools/tests/LiveMsgActivationPacketAcceptance.cs` — 76 checks in six sections, compiling the real
  shipped resolver, candidate set, DG-03 veto, admission catalog, gated factory, register, manifest,
  profile and `Conf`. Cases 01–15 of PART 2.2 are labelled by case number in the output.
  `ClientConnection.cs` is deliberately **not** compiled: the suite lifts the live pre-login allowlist
  out of the shipped guard expression by parsing it and resolving each name through the real
  `Opcodes` enum, so a guard edit turns the check red instead of the suite asserting a remembered copy.
* `tools/run_increment10_acceptance.sh` — builds and runs it from the repository root.
* `tools/run_increment10_mutation_controls.sh` — mirrors the compiled set plus the two text-read files
  into `$TEMP`, breaks one shipped fact per control, and requires red. Ten controls:
  `approval-entry-added`, `rx-gate-opened`, `permission-granted`, `factory-wired-in`,
  `live-msg-removed-from-guard`, `guard-moved-onto-raw-basis`, `live-msg-case-deleted`,
  `name-matched-admitted`, `chain-guard-removed`, `chain-veto-bypassed`. The mirror's unmutated
  baseline is verified green first (76 checks), so each control differs from production in exactly
  one file.

**Exact files changed.** Added: `tools/tests/LiveMsgActivationPacketAcceptance.cs`,
`tools/run_increment10_acceptance.sh`, `tools/run_increment10_mutation_controls.sh`,
`reports/Task12/Task13_R187237_Full_Completion_Roadmap.md`,
`reports/Task12/Task13_R187237_Implementation_Log.md` (this file),
`reports/Task12/Task13_Increment10_LIVE_MSG_Activation_Decision.md`,
`reports/Task12/Task13/Task13_Increment10_Report.md`.
Modified: nothing. Deleted: nothing. `database/` untouched; `csv/R187506/` untouched.

**Tests added.** 76 assertions across the 15 required cases plus the PART 2.5 rejected-behaviour
regression and the dormancy scan; 10 mutation controls.

**Test results.** `bash tools/run_increment10_acceptance.sh` → **exit 0**, 76/76 PASS.
`bash tools/run_increment10_mutation_controls.sh` → **exit 0**; baseline mirror green at 76 checks;
all 10 controls went red (6, 3, 4, 5, 4, 1, 1, 3, 1, 1 assertions respectively) and the script's own
SHA-256 re-hash of all 19 touched shipped paths reported every one `unchanged`, so the controls
demonstrated bite without touching the tree.
Inherited regression `bash tools/run_increment9j_regression_table.sh` → **exit 0**, `all 20 regression
runners passed`, including 9J 162/162 + intake 39/39, 9I 111/111 + intake 29/29, intake 16/16,
classify 18/18, increment8 16/16, citation 69/69 ×2, descriptor, rx, protocol-surface,
tx-collision, increment7 80/80, 9C, 9D, 9E, 9E-R 523/523 and `namespace_registry.js --check`.

**Build results.** No C# production source changed, so no solution rebuild was required and none was
used as a claim. The only compilation performed is the Roslyn build of the acceptance suite and of
each mutation mirror, all of which succeeded; compiler warnings: none reported.

**Commit hash.** Implementation commit `36ead4f` — *Task 13 Increment 10: add the LIVE_MSG
dormancy-preserving acceptance suite* (3 `tools/` files). The report commit carrying this entry
(roadmap, log, decision packet, increment report) is the next commit on `master`, readable with
`git log -1 --format=%H`; the two are deliberately separate per PART 6/PART 7. Full text of the
increment's own record: `reports/Task12/Task13/Task13_Increment10_Report.md`.

**Remaining blockers.** BLK-1 and BLK-2 are unchanged in status — they are **owner-blocked, not
code-blocked**, and Increment 10 deliberately did not act on them. Concretely still open:
D-1 the LIVE_MSG decision itself; D-2 the session-lifetime policy (see the correction below, the
deployed ini is what is masking this); D-3 capture authorization for the TX bodies; D-4 inner
namespaces. BLK-4, 5, 6, 7, 8, 9, 10, 11, 12, 13 all remain as recorded in Task 12 §6.

**Findings that correct the inherited record.** (Full text in roadmap §6; the load-bearing ones:)

1. `SocketCheck` is not running in the shipped deployment at all:
   [Form1.cs:599-606](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer/Form1.cs#L599)
   creates the actor and the 60-second Quartz job only `if (Conf.EnableTimedOutCheck)`, and
   `bin/settings.ini:22` ships `EnableTimedOutCheck=false` with `:23` `TimedOutCheckTime=300000`.
   The compiled defaults (`Conf.cs:174` 30 000 ms, `:176` true) are not what is deployed. BLK-2 is
   therefore a latent defect plus a landmine: re-enabling the sweep before D-1 disconnects every
   R187237 client `TimedOutCheckTime` after login.
2. `LastPingTime` has exactly three writers and two readers in `AgentServer`: writers
   [LoginHandle.cs:132](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Packet/LoginHandle.cs#L132)
   (once, at login), `ClientConnection.cs:671` (LIVE_MSG, needs 1761→1129),
   [Account.cs:706](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring/Account.cs#L706)
   (`checkActiveItem`, reached only through logical 716, so needs RX 217→716); readers
   [SocketCheck.cs:17](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer/SocketCheck.cs#L17)
   and `Account.cs:707` (its own 60 s throttle). No timer, no other opcode refreshes it.
3. The filter-only alternative's danger was overstated in Task 12 and is corrected: `DDOS_Filter`
   returns immediately unless `Conf.BlockDDOS`, and its ban branch needs a firewall rule literally
   named `DDOS Block` (`ClientConnection.cs:1898`) that nothing in this repository creates. The
   present consequence of admitting raw 1761 pre-login is unauthenticated entry into the dispatcher
   plus, with the deployed `BlockDDOS=true`, one `UnknownOpcodeTime` strike per **pre-login**
   keepalive — the charge sits inside `if (!CurrentAccount.isLogin)` at `:1836-1838`, so login-phase
   frames reach `default:` uncharged and take only the `Conf.ProtocolDebug` branch (`:1831-1835`).
   In today's tree this opcode incurs no strike at all, because the guard drops the pre-login ones
   above the dispatcher. Login clears the counters (`LoginHandle.cs:146`), which further bounds the
   blast radius. It is still not a fix — the *why* is now accurate.
4. Wire 1761 is not an `Opcodes` value and occurs once in the manifest
   ([R187237OpcodeTable.cs:591](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/R187237OpcodeTable.cs#L591)),
   so it is not one of BLK-4's 82 misdispatch numbers. Fewer hazards attach to this candidate than to
   the BLK-4 average; the suite asserts it.
5. Re-reading the retained intake output for wire 1761 gives 29 records over four sources, of which
   the 13 `protocol_dump` rows split **5 pre-login / 8 login-phase**, all `pkt_len=3`,
   `truncated=false`, `hex_bytes=3`, `mapping_applied=unknown` (v1 schema). The 8 login-phase rows are
   new: the client keeps sending the keepalive while authenticated, where it is equally unhandled.
6. `AgentServer/AgentServer/Form1.cs:695-697` — `SocketTimeoutCheck()` is an empty method that is
   still called at `:607`. It contributes nothing to BLK-2; recorded so nobody re-reads it as a
   second sweep.
7. **The 1761 body is not a constant.** Reading the `hex` column of the 13 `protocol_dump` rows gives
   `E1-06-<b>` with `b = 00` on all 5 pre-login frames and `b ∈ {01×3, 08×4, 10×1}` on the 8
   login-phase ones. The handler never reads `b` (`ClientConnection.cs:668-673`, suite check `:484`),
   so `BodyVerified` is correct *for this server*, but no client-side meaning for that byte has been
   established and none is assumed. Observed cadence within one attempt: `t`, `t+1.39 s`, `t+10 s`.
   The 13 `intercept.txt` rows all read `map=1761`, i.e. the instrument recorded a no-translation
   decision, and `connection_id` is empty for all 159 intercept rows, so these timestamps cannot be
   split into per-connection lifetimes — no disconnect duration is claimed from them.

**Claimed evidence classes for Increment 10.**

* *Source implementation* — the tests and runners only; no production behaviour was implemented.
* *Synthetic test verification* — 76 checks green, 10 controls red-as-required. These prove the
  shipped gates behave as specified and that nothing shipped is active.
* *Build verification* — not claimed; no shipped source changed.
* *Actual Client runtime verification* — **not performed and not claimed.** No client, server,
  socket, login or packet was involved. Nothing in this increment demonstrates that R187237 stays
  connected, and the 1761 corpus rows are historical observations from an unactivated server.

**Next executable increment.** Increment 11 (roadmap W4): make the two dispatcher shims agree on one
numeric basis — `ClientConnection.cs:1823` passes `wire` into `PackedAckMap.TrySendEmptyAck`, whose
keys are all `(ushort)Opcodes.*` logical values, while `:1827` passes `num` into
`LobbyUnhandledHandle.TryHandle`. Behaviour is provably identical today because the gates are closed
(`wire == num` for every connection), and the defect becomes live the instant any activation lands, so
this is real source work that needs no owner decision. It must not be done by adding raw-number `case`
labels, and where a shim's packet semantics are unknown the existing behaviour is preserved and the
blocker recorded.

---

## Increment 11 — numeric basis of the dispatcher's `default:` branch (W4)

Full report: `reports/Task12/Task13/Task13_Increment11_Report.md`.

**Objective.** PART 3.1 asked for the mixed raw/logical-basis functions to be proved, judged and — only
where the evidence supports it — repaired, without blindly rewriting the shims and without inventing
packet semantics. Concretely: make `PackedAckMap.TrySendEmptyAck` and `LobbyUnhandledHandle.TryHandle`
see one basis, and prove which basis each is actually written against.

**Verified source baseline.** `ccbc80e` (*Task 13: open the full-completion roadmap and deliver
Increment 10*). Re-read before editing: the resolve-once boundary
([:433-436](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Network.Connection/ClientConnection.cs#L433)),
the guard on the resolved number
([:460](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Network.Connection/ClientConnection.cs#L460)),
the two dispatcher switches (`:482`, `:493`), the TX boundary
(`:254`/`:256`), both gates `false` (`Conf.cs:210`, `:219`) and both approval lists empty
(`R187237OpcodeTable.cs:768`, `:773`).

**Root cause.** SOURCE_VERIFIED. `default:` passed the **raw** wire to the empty-ACK shim and the
**resolved** number to the lobby shim one line apart (`ClientConnection.cs:1823` vs `:1827`). The
shim's own domain decides which was intended: all 50 `Opcodes` members it cites resolve to the manifest
**Logical** column (50/50) and none to their own **Raw** (0/50); its outputs are TX inputs, because
`PackedEmptyAck.cs:22` stamps the selected number into the header and `EncryptPacket` resolves it.
Re-keying the map onto raw values is refused by the shipped code itself: for 5 of the 24 pairs the ACK
raw is another row's logical, which is precisely what the TX chain guard
(`OpcodeTxResolver.cs:58-66`) throws on.

**Actual implementation.** Three shipped files, no new type, no new gate.
`:1823` argument `wire` → `num` (one token; the file stays 1940 lines);
`ReqWireToAckWire`→`ReqOpcodeToAckOpcode`, `AckWireIntCount`→`AckOpcodeIntCount`, parameter
`wire`→`opcode` and its 10 comparisons, the DOM_INFO comment corrected to the manifest's own numbers;
the two false class-doc claims (PackedAckMap "wires", LobbyUnhandledHandle "Thai wire opcodes")
replaced by the measurement. No `case` label was added, removed or renumbered in either shim, and the
two defects whose semantics are unknown were preserved.

**Exact files changed.** Modified: `ClientConnection.cs` (1 line), `PackedAckMap.cs`,
`LobbyUnhandledHandle.cs` (doc only), `tools/tests/LiveMsgActivationPacketAcceptance.cs` (`case 15/2.5`
expectation follows the fixed basis). Added: `tools/tests/DispatchBasisAcceptance.cs`,
`tools/run_increment11_acceptance.sh`, `tools/run_increment11_mutation_controls.sh`.

**Tests added.** 76 checks in sections A–H: the basis census inside `HandleReceived` (windowed to the
traced path, so unrelated `int num` locals at `:118`/`:406` and a log string containing the word "wire"
cannot be counted); the `default:` branch now agreeing, pinned as "the file contains exactly the 2
pre-existing numeric case labels"; every surviving raw-basis line classified with the 8192 bound proven
basis-indistinguishable; the shim's logical domain 50/50; the TX proof that rules out re-keying;
neutrality today plus the quantified divergence after activation (20/20 miss→hit, 0 wrong-entry,
7 swallowed, 6 identity no-ops); the 21 lobby labels bucketed 9/1/1/10 and preserved; dormancy.

**Test results.** `bash tools/run_increment11_acceptance.sh` exit 0 (76/76);
`bash tools/run_increment11_mutation_controls.sh` exit 0 (18/18 controls red-as-required, mirror
baseline green, all shipped paths re-hashed unchanged); `bash tools/run_increment10_acceptance.sh`
exit 0 (76/76) and `bash tools/run_increment10_mutation_controls.sh` exit 0 (10/10) — both re-run
because they read the same branch; `bash tools/run_increment9j_regression_table.sh` exit 0, "all 20
regression runners passed".

**Build results.** `MSBuild.exe TR_SERVER.sln -p:Configuration=Release` exit 0, 0 errors, 45 pre-existing
warning lines (`: error` matches: 0); `bin/AgentServer.exe` and the other five outputs rebuilt. Run
twice — once after the basis fix, once after `bb8e045` — same result.

**Commit hash.** Implementation `424b4e5` (7 files, +826/−26) and `bb8e045` (1 file, 1 line — the lobby
shim's doc corrected from "9 labels shadowed" to the measured 7, written after the first verification
pass and re-verified against); report commit follows, `reports/` only. Inline identity, exact paths
staged, no push.

**Remaining blockers.** New **BLK-14** (EVIDENCE-BLOCKED): the `wire == 690` capybara fork inside
`case Opcodes.eServer_ARCHIVES_GET_USERINFO_REQ:` (`ClientConnection.cs:1584`, that case being raw 988 →
logical 1182) is unreachable on either basis — 690 is not a manifest raw, not a manifest logical and
not an enum value — and which R187237 request means "capybara shop user info" is established nowhere in
this tree; preserved verbatim. New **BLK-15** (EVIDENCE-BLOCKED): 12 of the 21 `LobbyUnhandledHandle`
numeric labels name no opcode for this client — 10 nothing on either basis (379, 1266, 1356, 2208,
2209, 2228, 2285, 2486, 2488, 2490), `1368` is a manifest **raw** whose logical is 987 and goes dead
when that pair activates, `2039` is `eServer_RX_1077` with no manifest row at all. BLK-1…BLK-13 keep
their inherited ids and meanings; BLK-4 gains 5 concrete per-number entries from E04.

**Claimed evidence classes for Increment 11.**

* *Source implementation* — CONFIRMED: three shipped files changed, reviewed line by line, one
  behavioural token.
* *Synthetic test verification* — CONFIRMED: 76 checks green and 18 controls that each break exactly
  one shipped fact and turn the suite red; the neutrality claim (F01–F06) is measured through the real
  shipped resolver and the real profile factory, not asserted.
* *Build verification* — CONFIRMED: Release, 0 errors.
* *Actual Client runtime verification* — **NOT performed and NOT claimed.** No client, server, socket,
  login or packet was involved. Nothing here demonstrates that an R187237 client is answered correctly;
  it demonstrates which numeric basis the shipped code is written against, that the two shims now share
  it, and that no behaviour observable today changed.

**Next executable increment.** Increment 12 (READY, W6 + W5): the operator-facing surface — the window
title still advertises `R186632` (`Form1.cs:614-615`), `SocketTimeoutCheck()` is an empty method that is
still called (`:607`, `:695-697`), plus BLK-6's stale R186632 comment cited as evidence
(`LobbyHandle.cs:183-188`). Increment 13 (READY, W3, the BLK-4 hazard register) may run in parallel and
now has five concrete first rows. D-1 remains the owner's alone — this increment deliberately made
activating it safer rather than activating it.

---

## Increment 12 — operator-facing surface truth, and the wire-claim register (W6 + W5)

Full report: `reports/Task12/Task13/Task13_Increment12_Report.md`.

**Objective.** Roadmap row 12: stop the shipped process from asserting things about itself that its own
configuration contradicts, and build the instrument that finds the rest of them instead of repairing one
file at a time. Three surfaces (the window title's client build, the empty `SocketTimeoutCheck()` that is
still called, the `GAME_OPTION_GET_ACK` comment citing another opcode's raw wire) plus a generator that
cross-checks *every* prose wire claim in `AgentServer` against three authorities.

**Verified source baseline.** `3afeecb` (*Task 13 Increment 11: deliver the dispatch-basis report…*).
Re-read before editing: the title literal at `Form1.cs:614-615` executes **before** the
`ReadFile("settings.ini")` at `:616`, and twice more in the designer region (`:1387`, `:1450`); the build
is config-selected (`ClientConnection.cs:98` → `ProtocolProfile.Create(Conf.ClientProfileId, …)`); the
reaper is `if (Conf.EnableTimedOutCheck)` (`:599`) around the `SocketCheck` actor (`:601`, deciding at
`SocketCheck.cs:17`, disconnecting at `:22`), compiled defaults `true`/`30000` (`Conf.cs:176`, `:174`)
overwritten unconditionally at `Form1.cs:636-637`; AgentServer's `SocketTimeoutCheck()` had an empty body
while the sibling's same-named method (`CommunityAgentServer/CommunityAgentServer/Program.cs:101-112`)
is a real `Timer` sweep;
and the ACK's numbers come from three authorities (`Opcodes.cs:737` = 815, `R187237OpcodeTable.cs:164` =
377/815, `:284` = 780 → **1764** for `LOG_OUT_REQ`). The four untracked owner artifacts were untouched, as
they still are.

**Root cause.** SOURCE_VERIFIED — three causes and one enabler. (1) A build name written as a constant
where the design (ADR-7/ADR-8) makes it an `ini` value, printed before that value is loaded. (2) A startup
call whose name promises a sweep the file no longer contains. (3) A comment and a `ProtocolDebug` token
that cited `wire 780`, which is LOG_OUT_REQ's R187237 raw, and asserted an R186632-era payload layout as
though verified. The enabler: nothing machine-checked prose numbers, so each of these needed a human who
happened to look at that line — which is also why every previous repair was one file wide.

**Actual implementation.** Two shipped files, 15 lines rewritten in place, no new type and no new
behaviour. `Boot()` now assigns the neutral base string at four sites; the hollow `SocketTimeoutCheck()`
became `ApplyServerTitle()` (`:697`), called as the last act of `Init()` (`:607`) so it reads *loaded*
configuration and composes `profile {id} · rx:{on|off} · tx:{on|off}` from `Conf.ClientProfileId` and both
gates; the startup log gained `EnableTimedOutCheck={3} TimedOutCheckTime={4}` (`:671`); the GET_ACK
comment and log token moved to `logical 815` / raw `377`, and the payload sentence now names BLK-6 instead
of implying verification. Both files kept their exact line counts (1513 / 1236). Nothing was enabled,
gated, retuned or activated: the reaper's gate, threshold source, actor registration and Quartz trigger
are byte-identical, and so are both approval lists and every `activationPermission`.

**Exact files changed.** Modified: `AgentServer/AgentServer/Form1.cs` (6 hunks, 9 +/−9),
`AgentServer/AgentServer.Packet/LobbyHandle.cs` (3 hunks, 6 +/−6 — comments plus one log token).
Added: `tools/gen_wire_claim_census.js`, `tools/tests/OperatorSurfaceAcceptance.cs`,
`tools/run_increment12_acceptance.sh`, `tools/run_increment12_mutation_controls.sh`,
`reports/Task12/Task13/Task13_Increment12_WireClaimCensus.tsv` (generated). Commit `a3c44db`, 7 files,
+1381/−15, containing no report file.

**Tests added.** 118 checks in sections A–J + S: the title surface is closed (A8); the derived title is
*lifted out of `Form1.cs:697` and evaluated* against the real compiled `Conf`, including a substituted
config that it must follow (B17); the no-op reaper is gone and the sibling's real one is intact (C7); the
reaper that does exist keeps its order, gate, defaults and unconditional ini reads, while the live
`bin/settings.ini` is only measured and left byte-identical (D10 + 1 MEAS); the new log line's 5 labels
must match its 5 arguments in order (E10); the GET_ACK facts come from the three live authorities and the
**real TX/RX resolvers**, which are proven still disabled (F13); the handler states its basis, has lost
780, and kept the login-timeout symptom that 9H cites (G14); the register is re-derivable — claims ==
rows, verdict tally recounted, all three authority counts matched, no hand edit survives (H12); the
citation contract holds (I14); dormancy and credential hygiene are re-proved (J9, S4). Plus 31 mutation
controls in 6 groups, one per way each surface could silently go false again — including a control that
injects a plausible-but-wrong wire claim and requires the **regenerated** register to gain it, which is
what proves the census reads the tree rather than a snapshot of it.

**Test results.** `run_increment12_acceptance.sh` exit 0 (118/118, register byte-identical to
regeneration); `run_increment12_mutation_controls.sh` exit 0 (baseline mirror green at 118, all 31 controls
behaved as required, every shipped path re-hashed **unchanged**); `run_increment11_acceptance.sh` exit 0
(76/76) and its 18 controls exit 0 against the delivered tree; `run_increment10_acceptance.sh` exit 0
(76/76) and its 10 controls exit 0; `run_increment9j_regression_table.sh` exit 0 — **all 20 inherited
runners passed**, including 9G citation acceptance at 69/69 and 9E-R at 523/523.

**Build results.** `MSBuild.exe TR_SERVER.sln -t:Rebuild -p:Configuration=Release` exit 0, **0 errors**,
123 warning lines (55 CS0169, 24 CS0414, 21 CS0649, 9 CS0219, 6 CS0618, 4 CS0661, 4 CS0660), all
pre-existing: `LobbyHandle.cs` emits none, and `AgentServer/Form1.cs`'s 9 are field declarations at
`:51-143` — outside every hunk (`607`, `614-615`, `671`, `695-697`, `1387`, `1450`) and identical in the
pre-edit commit. No warning was silenced. All 7 outputs rebuilt.

**Commit hash.** Implementation `a3c44db` — *Task 13 Increment 12: make the AgentServer window title state
what the deployment actually runs*. Report commit: the one delivering this entry, the Increment 12 report
and the roadmap §4/§6 updates, containing only `reports/…` paths. Exact paths staged; no `git add -A`,
`.`, `clean`, `reset` or `stash`; inline identity `-c user.name='TRTH_SERVER'`
`-c user.email='trth@localhost'`; no push, no history rewrite.

**Findings that correct the inherited record.** Full text in roadmap §6.7; the load-bearing ones:

1. **BLK-16** — of the 31 prose wire claims the census can attribute, **4** are verified logical values,
   **20** name a number no tied opcode holds on either basis, **1** names `eServer_GUILDMATCH_PROTOCOL`
   (present in the client CSV at 1306, absent from this enum and this manifest) while claiming wire 1406
   (absent from both of those too, and the CSV's 1406 is `eRoom_SURVIVAL_CHECK_POINT_REQ`), **5** are
   unattributable and **1** has 287 candidates in scope. EVIDENCE-BLOCKED by design: a MISMATCH is not
   proof a comment is false, it is proof the claim cannot be used here. The claim count moved 32 → 31 when
   the one directly contradicted row was repaired.
2. `a3c44db`'s message says the false title "was cited as evidence in reports". Searched and **not
   supported**: no report quotes the caption string and none cites `Form1.cs:61x` for a protocol fact. The
   title was only ever *listed* as a defect. The commit is published and PART 7 forbids rewriting history,
   so the correction lives here.
3. The GET_ACK comment **was** cited — `Task12_Increment9H_Capture_Readiness_Report.md:186` relies on
   `LobbyHandle.cs:183-185` for "the client will not finish login without it" — and that citation still
   resolves, because the repair kept the symptom sentence (pinned by G12) and changed only the number's
   basis and the payload claim. It also narrows the novelty: `Task12_Increment4_Report.md:68` and
   `Task12_Increment5_Report.md:201-204` had already established 780 = `LOG_OUT_REQ` and written "must not
   be used as evidence". This increment is where the source caught up with a Task 12 conclusion.
4. **BLK-6's primary meaning is the ACK body conflict** (CSV 12 × `b1` vs `GameOptionGetAck.cs:14-19`'s 3
   length-prefixed fields + 2 flags), with this comment as its "also:" clause; roadmap row 12 and
   Increment 11 §10 had been referring to the clause alone. The body conflict is untouched and still needs
   a complete-body capture.
5. The compiler corroborates §6.1 independently: CS0169 for `sockettimer`, `checktimer` and `checktimer2`
   in `AgentServer/Form1.cs` — never used — is the fingerprint of the sweep that now lives in the Akka
   actor.
6. No historical claim is possible for any of this: the entire upstream tree arrives in one commit
   (`1ee6667`), so every "why is it like this" above is a structural reading, not a date.

**Claimed evidence classes for Increment 12.**

* *Source implementation* — CONFIRMED: two shipped files, 15 lines, reviewed line by line; the only
  runtime-visible changes are what the caption says, what one debug-gated log token says, and one extra
  startup log line.
* *Synthetic test verification* — CONFIRMED: 118 checks green, 31 controls that each break exactly one
  shipped fact and turn the suite red, the register byte-compared against its own regeneration, and the
  neutrality of the reaper and ACK paths proven through the **real compiled `Conf`, resolvers and
  manifest**.
* *Build verification* — CONFIRMED: full Release rebuild, 0 errors, warning set unchanged.
* *Actual Client runtime verification* — **NOT performed and NOT claimed.** The window was never opened,
  no server was started and no client connected. Nothing here shows what an operator sees; it shows that
  what the shipped code composes cannot contradict the configuration it reads. In particular this
  increment produces **no** evidence about session lifetime (BLK-2) or about the ACK body (BLK-6/BLK-7).

**Next executable increment.** Increment 13 (READY, W3): generate BLK-4's 82 misdispatch rows into a
maintained hazard register, seeded with the 5 double-translation pairs from Increment 11 and the
`1368`-class raw-as-logical labels from BLK-15, so an activation decision can be taken per number rather
than globally. D-1…D-4 and the capture-gated Increments 14–17 remain blocked on the owner and on evidence,
not on implementation capacity. BLK-16 can be drained one row at a time alongside them, but only by
producing the authority behind each claim — never by rewording it.
