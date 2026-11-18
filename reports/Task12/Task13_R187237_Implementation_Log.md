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

---

## Increment 13 — the BLK-4 misdispatch hazard register (W3)

Full report: `reports/Task12/Task13/Task13_Increment13_Report.md`.

**Objective.** Roadmap row 13: BLK-4 has been carried as a *count* — 82 R187237 client wires that, while the RX
gate is closed, are also the numeric value of some unrelated cased `Opcodes` member, so a frame laid out for
packet A runs packet B's handler. A count cannot be approved. The increment had to turn it into a maintained,
generated register that answers, **per number**: which handler runs, where its case body sits, whether that body
consumes the foreign frame, what happens to this number alone if RX were enabled, whether it is reachable before
login today and after activation, whether `default:` would have answered it instead, and what evidence exists.
Exit test — *generator + acceptance suite; census reproducible from `Opcodes.cs` and the manifest* — met in full.

**Verified source baseline.** `add59c5` (*Task 13 Increment 12: deliver the operator-surface report…*). Re-read
before writing a line: 757 named enum members / 754 distinct values, 735 manifest `Entry` rows = 101 identity +
634 reshuffled, `ClientConnection.cs` 1940 lines with `switch ((Opcodes)num)` at `:482` and `:493` over 283 case
labels and 283 distinct values, the pre-login guard at `:460` with 11 names, `PackedAckMap` 24 keys + 10 explicit
tests = 26 distinct, `LobbyUnhandledHandle` 74 values from `switch (serverOp)`, `LoginPathRegister` 21 Rx
descriptors — **none** for any of the 82. Gate state measured, not assumed: both gates `false` as compiled, both
approval lists 0 entries, and `activationPermission: false` read from the shipped `Rx()`/`Tx()` helper bodies.
The four untracked owner artifacts were untouched, as they still are.

**Root cause.** SOURCE_VERIFIED, and unchanged in mechanism from BLK-4's original statement: one resolution site,
`ClientConnection.cs:436` `num = Profile.Rx.Resolve(wire, out rxMappingApplied);`, runs before both switches, and
with the gate closed the shipped resolver returns the wire unchanged, so `wire == num` and `:482` selects a
handler by **numeric coincidence** rather than protocol identity. What is new is the precision around it: the
pre-login guard at `:460` also tests `num`, i.e. the *unresolved* value while the gate is closed, so
reachability is a property of the number **and of the gate state** — which is why the register carries
`prelogin_off` and `prelogin_on` as two columns. And `default:` is not silence: 26 ack values + 74 lobby values
are real behaviours, while `AckOpcodeIntCount` is keyed on ACK opcodes and must never be read as coverage.

**Actual implementation.** No shipped source file changed — this increment is an instrument.
`tools/gen_misdispatch_hazard_register.js` (390 lines) derives every cell from five read-only authorities in nine
stages, including brace-balanced switch-region extraction, fall-through resolution to the body that actually
executes, and the permission literal read from the shipped helpers; it emits 82 rows × 24 columns behind a 45-line
self-documenting header carrying the inputs, the arithmetic (`735 = 101 + 634; 634 = 82 + 120 + 432`), the closed
`reason_codes` vocabulary, the body-status census, the evidence-coverage line and an explicit Scope limit. There
is no clock in the file. Verification regenerates into `$TEMP` twice and byte-compares — nothing writes into the
tree, so a green run cannot quietly "fix" a stale artifact. `tools/tests/MisdispatchHazardAcceptance.cs` (1019
lines, 115 checks) is a **second implementation**: it compiles `Conf`, `Opcodes`, both resolvers, the manifest and
`ProtocolProfile`, walks the dispatcher with its own code, re-derives the classification and requires the two to
agree row for row and column for column; section E constructs the real `OpcodeRxResolver` per row.

**Exact files changed.** Added: `tools/gen_misdispatch_hazard_register.js`,
`reports/Task12/Task13/Task13_Increment13_MisdispatchHazardRegister.tsv` (generated),
`tools/tests/MisdispatchHazardAcceptance.cs`, `tools/run_increment13_acceptance.sh`,
`tools/run_increment13_mutation_controls.sh` — commit `b5df8d7`, 5 files, +1822, no report prose and no shipped
source. Modified: `tools/run_increment9i_mutation_controls.sh` (+24/−6, commit `46339ed`),
`tools/run_increment13_acceptance.sh` (+4/−1, commit `cdf6c3f`). `.gitattributes` already pins `*.tsv text eol=lf`,
which is what makes the register's byte-reproducibility survive a fresh checkout.

**Tests added.** 115 checks in sections A–J + S: the artifact's shape (A12 — 45 header lines, exactly 24 columns,
82 rows, no date anywhere, no `Date` in the generator); its header citations true of the *compiled* authorities
(B14); a second implementation reaching the same census, with the header's arithmetic line parsed into 7 numbers
that must all match a recomputation (C10 + 1 MEAS); every row naming a handler that really runs at the cited line
(D10 + 1 MEAS); the shipped resolver performing the arithmetic and **the chain guard throwing for all 26
chain-risk rows** (E7 + 1 MEAS); the body columns describing the cited body and nothing else — 61 PARSES / 0
LENGTH_ONLY / 21 NO and 68 delegating / 12 inline / 2 swallowing, both partitioning 82, with the reason code and
the column unable to disagree (F13); pre-login reachability re-derived for both bases (G10); what `default:`
really covers, including the raw-48 case that proves `AckOpcodeIntCount` is not coverage (H11); the reason codes
re-derivable and the tally a bidirectional recount (I11 + 1 MEAS); dormancy, line counts and the generator's own
limits (J13 + 1 MEAS); output hygiene (S4). Plus 31 mutation controls in 7 groups — 24 must turn the suite red,
7 must move the **regenerated** register — over a census, the dispatcher, the guard, the shims, the descriptors,
the gates, permission, and eight ways a hand-edited TSV could pass as generated.

**Test results.** `run_increment13_acceptance.sh` exit 0 (register byte-identical to two fresh regenerations;
115/115, 0 FAIL, 5 MEAS). `run_increment13_mutation_controls.sh` exit 0 (baseline mirror green at 115, all 31
controls behaved as required — 24 red-as-required and 7 register-moved — every mirrored path re-hashed
**unchanged**). Every `tools/run_*.sh` was re-run against the delivered tree rather than assumed: 25 in total
(23 inherited + this increment's 2). On the first pass 22 were green and `run_increment9i_mutation_controls.sh`
was red for a real reason, repaired in `46339ed`; after that and `cdf6c3f` all 25 exit 0, including
`run_increment9j_regression_table.sh` at 20/20, `citation_integrity_acceptance` at 69/69 and
`run_increment9er_acceptance` at 523/523.

**Build results.** `MSBuild.exe TR_SERVER.sln -t:Rebuild -p:Configuration=Release` exit 0, **0 errors**, 123
warning lines (55 CS0169, 24 CS0414, 21 CS0649, 9 CS0219, 6 CS0618, 4 CS0661, 4 CS0660) — the identical class
census to the Increment 12 baseline. The stronger statement holds here: no file the solution compiles was touched,
so no warning could be new; the suite is compiled outside the solution by `csc.exe` and adds no project reference.

**Commit hashes.** Implementation `b5df8d7`; instrument repair `46339ed`; measurement repair `cdf6c3f`; report
commit: the one delivering this entry, the Increment 13 report and the roadmap updates, containing only
`reports/…` paths. Exact paths staged; no `git add -A`, `.`, `clean`, `reset` or `stash`; inline identity
`-c user.name='TRTH_SERVER'` `-c user.email='trth@localhost'`; no push, no history rewrite.

**Findings that correct the inherited record.**

1. **BLK-4 is now a per-number register, and the "corrupt session state" LIKELY has a measured answer at the
   case-body layer.** `account_effect=WRITES` occurs **exactly once**: raw `1129` `eServer_CHALLENGE_MAP_END_REQ`,
   whose hijacked body is `CurrentAccount.LastPingTime` at `ClientConnection.cs:668` — the D-1/D-2 subject itself,
   reached today by the wrong packet. `716` (`ITEM_ONOFF_ACK` → `GET_SERVER_TIME_REQ`, `LobbyHandle.HandlePingTime`)
   is the second state-adjacent row. Those are also the **only two** rows that lose pre-login reachability on
   activation, and `PRELOGIN_GAINED_ON_ACTIVATION` fires on 0 rows. The Restoration Report's §LIKELY line ("no
   body-offset trace was executed") is narrowed, not closed: 68 of 82 bodies delegate one frame deeper, so the
   handler classes remain unread (see 4).
2. **26 of the 82 cannot be activated alone.** Their true logical is itself another client's wire, and the shipped
   resolver's chain guard throws on exactly that set — verified by constructing the real `OpcodeRxResolver` per
   row, not by reading the guard's source. All 26 have a reshuffled co-approvable counterpart today, which turns
   "who signs off 1761" from a single-pair question into a **set** question. This is the strongest argument yet
   against any global activation decision.
3. **None of the 82 has evidence on file.** `evidence_class`/`body_status`/`collision_status`/
   `activation_permission` are dashes for every row: the campaign's 21 descriptors cover the *unhandled*
   population. Earlier prose spoke of "the register has descriptors" and "BLK-4 needs descriptors" as though about
   the same numbers — the two populations do not intersect at all.
4. **A new, quantified evidence gap: delegation depth.** 68 of the 82 case bodies hand the frame to one of **29**
   `Handle` classes (68 distinct `Class.Method` targets), which the generator does not follow. The register says so
   in its Scope-limit line, in a reason code, and in two column docs rewritten to "the case body itself";
   F10/F11/J14 pin the partition so the columns cannot drift into implying coverage. No BLK id was opened for it:
   unlike BLK-16 it needs no external authority, only more source reading, so it became roadmap row 19 (W3
   continued) rather than a blocker.
5. **An inherited control had unlocked itself, and no table would have noticed.**
   `run_increment9i_mutation_controls.sh` control `m6` used `git show HEAD:` as its "stale" register; once 9I's own
   repair was committed, HEAD equalled the working copy, the file under test was no longer stale, and the control
   reported OK forever while testing nothing. It now pins `3c5c542` and checks both premises it used to assume —
   the shipped register must verify green, and the copy under test must actually differ from it — after which 21
   citation checks go red. The blind spot existed because that runner is **not** one of the 20 cases in
   `run_increment9j_regression_table.sh`; the table was deliberately left at 20 so every earlier "all 20 runners"
   claim stays true, and this increment's verification instead runs every `tools/run_*.sh` it owns.
6. **Ten instrument defects, each fixed in the instrument, none by relaxing an expectation.** The full list is
   report §4; the four that would have produced a *false green* are worth repeating here: a hardcoded
   `activation_permission` (so a future permission flip could not have turned anything red); counting
   `AckOpcodeIntCount` keys as `default:` coverage; a `Regex.Matches` without `Multiline` against a `^`-anchored
   pattern, which found 0 switch regions and therefore asserted nothing; and six mutation controls silently
   mis-applied — tab-indented `[ ]+` patterns that never matched, plus a rejected `sed -E` program whose redirect
   had truncated its own target to an *empty file*, which the old helper reported as a successful mutation. The
   helper now lands every mutation through a side file and refuses anything `sed` rejects or that leaves the target
   empty.
7. **Two controls were wrong in a way worth naming.** `fallthrough-body-split` appended `break;` to the label line
   and the suite stayed green — not a passing test but an instrument blind to same-line code, since both
   implementations match the label by prefix and start the body on the next line. It was replaced by deleting a
   fall-through partner on its own line, which keeps `ClientConnection.cs` at 1940 lines (so the line-count pin
   cannot excuse it) and turns 4 assertions red. And this report's own §7 caught the runner printing "83 data rows"
   for a register of 82 — the count had matched the column header too. Both were fixed in the instrument
   (`46339ed`, `cdf6c3f`), not in the expectation.

**Claimed evidence classes for Increment 13.**

* *Source implementation* — CONFIRMED **for the instrument only**: 5 new/modified files under `tools/` and
  `reports/`, reviewed line by line. **No shipped source file was modified by this increment.**
* *Synthetic test verification* — CONFIRMED: 115 checks green with a second, independently written implementation
  of the classification agreeing row for row and column for column; the register byte-identical to two fresh
  regenerations; 31 controls that each break exactly one shipped fact and bite; the real compiled resolvers and
  `Conf` exercised through their own APIs; dormancy re-proved rather than inherited.
* *Build verification* — CONFIRMED: full Release rebuild, 0 errors, warning set unchanged. Since the solution
  compiles none of what changed here, that result is a non-regression proof and not a correctness claim.
* *Actual Client runtime verification* — **NOT performed and NOT claimed.** No process was started, no socket
  opened, no packet sent, no capture read, no database touched, no gate opened, no approval entry added and no
  permission granted. In particular this register does **not** show that any of the 82 hazards fires in a real
  session — it shows which handler *would* run for a number the shipped code cases, and what would change per
  number if that mapping were activated. `handler_replies=NO` for all 82 means "the case body sends nothing
  itself", not "the client hears nothing".

**Next executable increment.** Roadmap row 19 (W3 continued): close the delegation gap — follow the 68 delegating
rows one call frame into their 29 handler classes and give the register depth-2 columns, so each of the 82 ends
with either a stated effect or a stated reason it cannot have one. Rows 14–18 stay EVIDENCE-/OWNER-BLOCKED;
BLK-16 is drained only by producing authorities, never by rewording a claim.

---

## Increment 19 — the depth-2 handler frame of the misdispatch hazard register (W3 continued)

Full report: `reports/Task12/Task13/Task13_Increment19_Report.md`.

**Objective.** Roadmap row 19, the row Increment 13 opened by measuring its own blind spot: follow the 68
`BODY_DELEGATES_TO_HANDLER_CLASS` hazard rows one call frame into their handler classes and add depth-2 columns,
so `handler_replies` and `account_effect` stop being case-body-only. Exit test — *the register states, for each of
the 82, either the handler's effect or a named reason it cannot be stated; the delegating population measured and
falling; generator + suite still byte-reproducible* — met, with one clause reported as it came out (§Findings 1).

**Verified source baseline.** `24a8a6f` (*Task 13 Increment 13: deliver the BLK-4 misdispatch hazard register
report…*). Re-measured before the first edit: the register as delivered (128 lines, 24 columns, 82 rows), the
dispatcher (1940 lines, `packetReader` at `:425`, `Resolve` at `:436`, guard at `:460`, switches at `:482`/`:493`,
283 labels over 283 distinct values), `AgentServer/AgentServer.Packet/` (62 `.cs` files, 47 of them `*Handle.cs`),
`AgentServer/AgentServer.Packet.Send/` (548 files declaring 583 types). The 68 delegating rows resolve to 68
distinct `Class.Method` bodies in **29** of those 47 files. Census authorities re-checked, not inherited: 757/754
enum, 735 = 101 + 634 = 82 + 120 + 432, ack 26, lobby 74, 21 descriptors covering 0 of the 82. Gate state
re-measured at delivery: both gates `false`, both approval lists empty, every descriptor
`activationPermission: false`. The four untracked owner artifacts remain untouched.

**Root cause of the gap.** Not a defect — a scope boundary Increment 13 drew deliberately and printed in its own
header. Its consequence was a readable table that could be misread: `handler_replies` is `NO` for **82 of 82**
rows and `account_effect` is `NONE` for 81 of them, because the case body only delegates. Both statements were
true of the body they named and worthless as a description of what happens to the client. The fix is a wider
instrument, not a changed behaviour, and no shipped source was touched to get it.

**Actual implementation.** `tools/gen_misdispatch_hazard_register.js` (390 → 532 lines) gained a tenth authority
set and stage 7b: parse the `*Handle.cs` bodies, take each row's target from **its own case label's** call rather
than from anywhere in the file, resolve it, derive the cells, emit 8 columns before `reason_codes`, extend the
vocabulary from 12 to 17. Two design properties, both later proven by controls: resolution is **fail-closed** —
`handlerMethod` throws unless the target has exactly one definition ("Ambiguity here is a blocker, not a guess"),
so the generator refuses to write rather than pick between two bodies; and every database verb is qualified as a
**text read** of five tokens, asserted by `J15` rather than only disclaimed. `tools/tests/MisdispatchHazardAcceptance.cs`
(1019 → 1381 lines) gained section K — a second, differently formulated implementation that re-derives all eight
columns from the handler sources, binds the reader from the target's signature instead of assuming `reader`,
pins the measured population 15 ways and requires cell-for-cell agreement. Checks 115 → 126 PASS (+7 MEAS);
`A03`/`A04`/`A10`/`I02`/`I04`/`J14` widened in place, `J15` new. The register is 142 lines × 32 columns, of which
columns 1–23 are **byte-identical** to the previous file (0-line diff).

**Exact files changed.** Modified, all in commit `bcb305e`: `tools/gen_misdispatch_hazard_register.js`
(+150/−8), `tools/tests/MisdispatchHazardAcceptance.cs` (+383/−21),
`tools/run_increment13_mutation_controls.sh` (+111/−8, 226 → 329 lines) and the generated
`reports/Task12/Task13/Task13_Increment13_MisdispatchHazardRegister.tsv` (+102/−88). No shipped source, no
project file, no configuration. The register keeps its Increment 13 filename because it is the same artifact being
widened; its header first line now names both increments.

**Tests added.** 12 section-K checks (10 PASS + 2 MEAS) plus `J15` and 15 population pins, and **12 new mutation
controls** over the three depth-2 surfaces: handler source (rename the reader parameter, add a `MySqlCommand`
line, add an account write, add a reply, duplicate the target definition), the artifact (edit a site line number,
rename a reply class, flip `PARSES` to `NO`) and the generator (three "the regenerated register's columns 24–32
move and 1–23 must not", plus one that requires the generator to **exit 1, write nothing and say
`resolves to 2 definitions`**). Controls 31 → 43, all behaving. The widened file could not have been accepted by
the previous instrument: `24a8a6f`'s suite, compiled and run against it, fails **6 of its own 115** checks.

**Test results.** `run_increment13_acceptance.sh` exit 0 — `reproducible: 82 data rows + 1 column header + 59
comment lines = 142 lines, identical across two runs and to the shipped register`, 126/126 PASS, 0 FAIL, 7 MEAS.
`run_increment13_mutation_controls.sh` exit 0 — baseline mirror green at 126, `all 43 increment-13 mutation
controls behaved as expected`, every mirrored path re-hashed unchanged. All 25 `tools/run_*.sh` re-run against the
delivered tree in one sweep: **25 exit 0** (Increment 10 76, 11 76, 12 118, 13 **126**, 7 80/80, 9I 111/111, 9J
162/162, 9ER 523/523, `run_increment9j_regression_table` 20/20, 9C/9D/9E/9G/descriptor/RX/TX/protocol-surface all
PASS). Depth-2 facts measured at delivery: 68 rows followed into 29 files; reader handed in 50, not 18; PARSES 42
/ LENGTH_ONLY 2 / NO 6 / NO_READER_PARAM 18; replies 61 with 87 distinct packet classes, all declared; account
WRITES 6, READS 30, NONE 32; database DIRECT 0, VIA_LOCAL_CALL 34, NO 34; effect continues in 36 rows; 14 inline
rows state dashes; 65 of 82 rows carry a `DEPTH2_*` code; every row carries an effect or a reason.

**Build results.** `MSBuild.exe TR_SERVER.sln -t:Rebuild -p:Configuration=Release -v:m -nologo` exit 0, **0
errors** (the string `error` does not occur in the log at all), **123 warning lines** — the identical census to
the Increment 12 and 13 baselines. This increment changed nothing the solution compiles, so no warning could be
new and none was silenced; the build result is a non-regression proof, not a correctness claim about depth 2.

**Commit hashes.** Implementation `bcb305e`; report commit: the one delivering this entry, the Increment 19
report and the roadmap updates, containing only `reports/…` paths. Exact paths staged; no `git add -A`, `.`,
`clean`, `reset` or `stash`; inline identity `-c user.name='TRTH_SERVER'` `-c user.email='trth@localhost'`; no
push, no history rewrite.

**Findings that correct the inherited record.**

1. **A roadmap clause that measurement refused to satisfy, reported rather than reworded.** Row 19 asked for the
   delegating population "measured and falling". It is measured and **unchanged at 68**, because it counts what
   the shipped dispatcher does and shipped behaviour was out of scope. What fell to **0** is what the clause was
   reaching for: delegating rows with no stated effect. Before, 68 rows carried a reason and nothing else; after,
   all 68 carry eight depth-2 cells, 65 of the 82 carry a `DEPTH2_*` fact, and every row states an effect or a
   reason. The single remaining `NONE` row is `1532`, inline, fully described at depth 1.
2. **The register's two most decision-shaped columns were near-vacuous, and now are not.** `handler_replies` read
   `NO` on **82 of 82** rows; depth 2 finds **61 handlers replying**, naming 87 packet classes. `account_effect`
   read `NONE` on 81 and `WRITES` on 1; depth 2 finds **6 writers** — wires `142`, `307`, `644`, `1470`, `1706`,
   `1821` — plus 30 readers. Increment 13's headline "the only hazard that writes server state is the LIVE_MSG
   row" is therefore true **of case bodies** and false of effects: six handler bodies write account state, and
   the 82-row table now says which.
3. **18 of the 68 delegations cannot corrupt a body they never receive.** `depth2_body_reads=NO_READER_PARAM`: the
   case hands the frame to a method that takes no `PacketReader` at all, corroborated by
   `depth2_reader_handed_in=NO` on the same 18 rows (`K06` pins that the two cannot disagree). Six more reach a
   reader and leave it unread (`557`, `1192`, `1347`, `1604`, `1706`, `1805`). This is direct evidence against the
   Restoration Report's blanket "corrupt session state" LIKELY, which survives this increment narrowed to the 42
   rows that do parse a foreign frame.
4. **The depth-2 claim is bounded, and says so in the artifact.** 36 rows pass the effect a third time; the
   register **names** those calls in `depth2_further_effect_calls` instead of expanding them, and the header's
   scope line now carries that sentence with `J14` requiring it. `depth2_database_reached` counts source text,
   never a connection — DIRECT is 0 by construction of the tool as well as of the code.
5. **Six instrument defects, each fixed in the instrument, none by relaxing an expectation.** The two that would
   have produced a false result: a `K08` probe that asked whether each reply class had a *file* of its own and so
   failed on 6 real types (two of them sharing `CapybaraShopAcks.cs`, four in files whose names are truncated
   below the type name) — now a type
   declaration scan, with the count of 87 untouched; and a greedy method-head regex that keyed a one-line method
   under a packet class constructed inside it, which made the duplicate-definition control resolve to **one**
   definition and let the generator write a register instead of refusing — the fail-closed path was fail-open
   until the control caught it. Also: two mutation controls sharing one scratch mirror, fixed with a per-PID path
   plus a `cmp` guard that refuses to run against a tree that is not an exact copy, because a contaminated mirror
   can produce a plausible green as easily as a bogus red; that guard's first version used an existence test on a
   directory that has always existed, so it rejected every run for a fake reason; and one planned control
   (`d2-body-parse-removed`) dropped before writing, since its regex hit a line outside the method under test and
   it would have been flaky rather than load-bearing.

**Claimed evidence classes for Increment 19.**

* *Source implementation* — CONFIRMED **for the instrument only**: 3 files under `tools/` and 1 generated
  artifact, reviewed line by line. **No shipped source file was modified.**
* *Synthetic test verification* — CONFIRMED: 126 checks green against a second, independently written depth-2
  implementation agreeing cell for cell; the register byte-identical to two fresh regenerations and its columns
  1–23 byte-identical to the previous file; 43 controls, each naming the assertion it must break, including one
  that requires the generator itself to refuse; the pre-Increment-19 suite red on the widened file, which is how
  the widening is shown to be load-bearing rather than cosmetic.
* *Build verification* — CONFIRMED: full Release rebuild, 0 errors, 123 warnings unchanged. Nothing the solution
  compiles was touched, so this is a non-regression proof only.
* *Actual Client runtime verification* — **NOT performed and NOT claimed.** No process started, no socket opened,
  no packet sent, no capture read, no gate opened, no approval entry added, no permission granted, **no database
  connected to and no path under `database/` entered**. Depth 2 describes what the shipped code *would* execute
  for a number it cases today; it does not show any of the 82 firing in a real session.

**Next executable increment.** Every unblocked roadmap row (10, 11, 12, 13, 19) is delivered. Rows 14–18 remain
EVIDENCE-/OWNER-BLOCKED, and the 82 rows' `evidence_class`/`body_status`/`collision_status` stay dashes until a
capture supplies the authority — which BLK-16's rule says cannot be manufactured by rewording. The one remaining
unblocked, purely mechanical extension is a **depth-3 pass over the 36 rows whose effect continues past depth 2**;
the register now names those targets, so its scope is exact. It widens description without producing any missing
evidence, so the recommendation recorded in the report is to hold at Increment 19 and spend the next effort where
an owner decision can use it, rather than to add a fourth frame for its own sake.

## Increment 20 — the depth-3 frame of the misdispatch hazard register (W3 continued)

**Objective.** Roadmap row 20, the row Increment 19 opened by naming its own remaining gap: read the 58
further-effect calls that depth 2 listed but did not open, across the 36 hazard rows whose effect continues a
third time. Increment 19 also recorded a prediction about that work — "a depth-3 pass is now precisely scoped,
but it buys description, not the evidence the 82 rows lack"
(`reports/Task12/Task13_R187237_Full_Completion_Roadmap.md:360`, §6 item 10) — and this increment exists to test
the prediction rather than to act on it.

**Verified source baseline.** `b5fa0fc` (*Task 13 Increment 19: deliver the depth-2 handler frame report, log
entry and roadmap status*), working tree clean apart from this increment in progress. The register as it stood at
that commit is 82 rows × 32 columns; it is now 82 rows × 40 columns and columns 1–31 are byte-identical to that
file, verified by diffing the two rather than by asserting it.

**Root cause of the gap.** The same scope boundary again, one frame out. Depth 2 states what a handler method
body does; 36 of those bodies pass the effect on — `ItemHandle.ResolveInventoryItemDescNum`,
`ShopHandle.TryCompleteCharacterBuyAfterDuplicate`, `RankHandle.EnsureFarmRank` and 51 more — and Increment 19
deliberately wrote those names into `depth2_further_effect_calls` instead of pretending to have read them.

**Actual implementation.** `tools/gen_misdispatch_hazard_register.js` (532 → 670 lines) gained a `depth3(row)`
stage that consumes the names depth 2 wrote and resolves each through the same fail-closed handler resolver, so a
target that stops resolving to exactly one body aborts the run instead of guessing. The eight new columns (32–39)
are `depth3_target_sites`, `depth3_targets_read`, `depth3_frame_reachable`, `depth3_replies`,
`depth3_reply_packets`, `depth3_account_effect`, `depth3_database_reached` and `depth3_further_effect_calls`;
`reason_codes` moves to 40 and the vocabulary grows from 17 to 22 codes. The frame column is decided by the
**declared parameter type** of the resolved method and never by an identifier named `reader` — which is the whole
point of the increment, because 34 of the 54 bodies hold a database reader local with that name. The header
gained eight lines, two of them an accounting identity (`18 = 15 + 3`) that the suite now pins.
`tools/tests/MisdispatchHazardAcceptance.cs` (1381 → 1727 lines) gained section **L**, 13 checks, written as a
second implementation of the same analysis rather than as a restatement: the generator counts braces on raw
lines, L blanks comments and string literals first and matches braces on that, the generator reads its own
`depth2_further_effect_calls` cell where L re-derives the names from its own depth-2 walk, and L08 carries the
**wrong** rule (name-keyed) deliberately to prove the register does not use it.

**Exact files changed.** Modified: `tools/gen_misdispatch_hazard_register.js`,
`tools/tests/MisdispatchHazardAcceptance.cs`, `tools/run_increment13_mutation_controls.sh` (329 → 485 lines) and
the generated `reports/Task12/Task13/Task13_Increment13_MisdispatchHazardRegister.tsv`. No shipped runtime
source, no configuration, no database and no capture artifact was touched.

**Tests added.** 13 section-L checks (12 asserted + 1 measured), 5 new `DEPTH3_*` reason codes asserted
row-by-row in section I, J14 rewritten to require one scope-limit line per depth, K09 re-pointed at the depth-2
tally line, and **13 new mutation controls** — 7 hand-edits of generated depth-3 cells and header numbers, 5
source mutations read only at depth 3, and 1 requiring the generator to write no register at all. Two controls
are shaped differently from everything inherited: `d3-reply-added-only-depth3-sees-it` requires columns 1–31 to
stay byte-identical while 32–39 move, and `d3-reader-named-local-does-not-reach-frame` requires column 34 to stay
byte-identical while column 38 moves. The existing `expect_depth2_moved` range was corrected from 24-32 to 24-31
in the same change, because after the widening the old range would have let a depth-3 cell satisfy a depth-2
control.

**Test results.** `bash tools/run_increment13_acceptance.sh` exit 0 — `reproducible: 82 data rows + 1 column
header + 76 comment lines = 159 lines, identical across two runs and to the shipped register` and `INCREMENT 13
MISDISPATCH HAZARD REGISTER ACCEPTANCE PASSED (138 checks)` (138 asserted, 0 failed, 8 measured printouts).
`bash tools/run_increment13_mutation_controls.sh` exit 0 — `baseline mirror: green (138 checks)` and `all 56
misdispatch-register mutation controls behaved as expected (increments 13, 19 and 20)`, with all 18 mirrored
paths re-hashed **unchanged** and `GameRoomHandle.cs` / `CoupleHandle.cs` now among them. The
pre-Increment-20 suite (`b5fa0fc`, 1381 lines, 126 checks) run against the delivered register is **red as
required**: `FAILED: 5 of 126 checks` — `A03` (found 40 columns), `A04`, `A10`, `I02` (vocabulary 22 against 17),
`I04` (36 rows). All 25 `tools/run_*.sh` were then re-run against the delivered tree in one sweep: **25 pass / 0
fail**, including Increment 10 76 checks, Increment 11 76, Increment 12 118, Increment 7 80/0, 9I 111/111, 9J
162/162, 9ER 523/523 and the 9G citation-integrity suite 69/69.

**Build results.** `MSBuild.exe TR_SERVER.sln -t:Rebuild -p:Configuration=Release -v:m -nologo` (MSBuild from
Visual Studio Community 18): **exit 0, 0 errors, 123 warnings** — the same census Increments 12, 13 and 19
recorded; the identical rebuild through the BuildTools toolchain reproduced it, so the number is not a toolchain
artifact. No file the solution compiles was modified, so this is a non-regression proof rather than a
correctness claim about depth 3.

**Commit hashes.** Implementation `ccd2de3`; report commit: the one delivering this entry, the Increment 20
report and the roadmap status.

**Findings that correct the inherited record.**

1. **Increment 19's prediction, half overturned.** A depth-3 pass does not manufacture evidence — the evidence
   columns stay dashes and BLK-16 stands — but "description only" was wrong. It measured that the foreign frame
   is unreachable in **0 of 36** rows, that the database claim is **promoted on 34 rows** from `VIA_LOCAL_CALL`
   to `DIRECT`, and that the frame rule must be keyed on declared parameter types because a name-keyed rule would
   have reported frame contact on **26** rows and `PARSES` on **25**. Recorded as roadmap §6 item 11.
2. **One claim in my own new header was decorative, and a control found it.** `tsv-depth3-revisit-sum` first
   reported that its mutation changed nothing (an unescaped `+` in a sed pattern), and after that was fixed it
   reported that the suite stayed green although a shipped number was broken. Section L did not read the identity
   sentence at all. L12 now pins 18, 15, 3 and the cycle-only row count out of that sentence, and the control
   behaves.
3. **Two header lines asking the same question make a needle ambiguous.** The depth-2 and depth-3 tally blocks
   used identical wording, so a header-reading check could pass on the shallower line. Every continuation line now
   names its depth, and the suite refuses an ambiguous needle by returning -1.
4. **A fail-closed refusal that misnamed its own depth.** `handlerMethod()` serves depth 2 and depth 3 but threw
   a message beginning "depth-2 target", so a depth-3 ambiguity would have printed a wrong sentence inside a
   correct run. The message now names the target; both refusal controls still match it.

**Claimed evidence classes for Increment 20.**

* *Source implementation* — CONFIRMED **for the instrument only**: 3 files under `tools/` and 1 generated
  artifact, reviewed line by line. **No shipped source file was modified.**
* *Synthetic test verification* — CONFIRMED: 138 checks green against a second, independently written depth-3
  implementation agreeing cell for cell; the register byte-identical to two fresh regenerations and its columns
  1–31 byte-identical to the Increment 19 file; 56 controls, each naming the assertion it must break, including
  one that requires the generator itself to refuse and one that requires a column **not** to move; the
  pre-Increment-20 suite red on the widened file (5 of its 126 checks), which is how the widening is shown to be
  load-bearing rather than cosmetic.
* *Build verification* — CONFIRMED: full Release rebuild, 0 errors, 123 warnings unchanged. Nothing the solution
  compiles was touched, so this is a non-regression proof only.
* *Actual Client runtime verification* — **NOT performed and NOT claimed.** No process started, no socket opened,
  no packet sent, no capture read, no gate opened, no approval entry added, no permission granted, **no database
  connected to and no path under `database/` entered**. All 82 rows remain `NO_DESCRIPTIVE_EVIDENCE` on the
  capture axis: what this increment produced is text-derived description at a third frame, re-derived by a second
  implementation and falsified by controls. Depth 3 describes what the shipped code *would* execute for a number
  it cases today; it does not show any of the 82 firing in a real session.

**Next executable increment.** Every unblocked roadmap row (10, 11, 12, 13, 19, 20) is delivered; rows 14–18
remain EVIDENCE-/OWNER-BLOCKED. Depth 4 is now precisely scoped — 9 rows, 15 names, 12 distinct bodies — and is a
weaker buy than depth 3 was: the reachability question is already answered at 0, and the only new claim would be
more `DIRECT` database citations. The next useful increment is owner-facing: rebuild the per-number activation
decision packet from the 40 columns, because that is the artifact an activation decision consumes — and it waits
on the owner, not on this campaign.

## Increment 21 — the Login → Lobby critical path, and the toolchain that would have eaten its activation (playable-first P1, W1 + W7)

**Objective.** The brief for this increment changed the ordering question: not "how much more can be described
without a decision", but **how fast can R187237 reach the Lobby, and what is actually standing in the way**.
Priority 1 is connect → supported login → Lobby. This increment therefore stops widening the hazard register
(depth 4 was already recommended against) and instead traces the real client request sequence end to end, names
the exact blocking request/response pair, and ships whatever part of that path is implementable inside the
standing safety envelope (§6: gates closed, approval lists empty, permissions false, no guessed semantics).

**Verified source baseline.** `ffe3d7c` (*Task 13 Increment 20: deliver the depth-3 handler frame report, log
entry and roadmap status*), working tree clean apart from this increment. No shipped runtime source file was
modified by this increment, so the census carried forward from Increment 20 — 735 manifest rows / 101 identity /
634 reshuffled, 283 dispatcher case labels, 21 Rx descriptors — is re-used only after being re-measured by the
new suite (G03, B04, C01), not because it was remembered.

**What the client actually does, read from the committed capture.** `reports/Task12/evidence/capture_records.tsv`
is 411 frames; the client sends **15** distinct C->S wire numbers (`1, 8, 10, 15, 17, 111, 217, 363, 780, 858,
1004, 1599, 1761, 1800, 2306`), all below the dispatcher's `wire >= 8192` reject ceiling, so nothing is lost to
it (A01–A04). Against the shipped dispatcher with the gates as they are: **6 are identity numbers that are cased
and answered today** (1, 8, 10, 15, 17 and 363 = `eServer_KICK_PLAYER_REQ`), **1 is reshuffled onto a cased enum
member and misdispatches** (111 → `FamilyGetFamilyInfoReq`), **1 is a member nobody cases** (2306
`eServer_UDP_STATISTICS_NOTIFY`) and **7 are not enum members at all** (217, 780, 858, 1004, 1599, 1761, 1800) —
B05–B09. Login, ECC session-key exchange and `I_AM_COMPLETE` all run on identity numbers, so **login is not the
blocker** (B10).

**The blocking sequence, measured rather than asserted.** After the client's `GAME_OPTION_GET_REQ` on wire **858**
it sends nothing for **9.912 s and receives 0 frames in that window** — not a late answer, not an answer with a
bad body, literally no egress (A06, A07b). It then emits `LIVE_MSG` (1761), `GAME_OPTION_SET_REQ` (1004),
`UDP_STATISTICS_NOTIFY` (2306) and **its own `LOG_OUT_REQ` (780)**: the client logs itself out (A08). This is not
one bad session — the capture holds **13** such 858 requests across its three source groups, the shortest silence
after them is **4.423 s**, and in **13 of 13** the server answered none and the client fell back to the same
give-up sequence with no outliers (A09, A10). Cause: 858 has no `Opcodes` member, so with RX translation off it
cannot reach `eServer_GetGameOption`, and the two replies it waits on — `GAME_OPTION_GET_ACK` and
`GET_AVATAR_ACK` — have **no verified body** in the register (F02, F03). The four-step gate chain (roadmap §2) and
the 12-step governance record mean the next authority is the owner's activation decision plus a capture; neither
is this campaign's to manufacture.

**Actual implementation.** One verified, activation-free, source-level defect sat on that path, and it was fixed:
`tools/gen_r187237_opcode_table.js` (50 → 205 lines). The two runtime approval lists are the *only* home of the
operator's activation decision (`OpcodeRxResolver.FromManifest` / `OpcodeTxResolver.FromManifest` read nothing
else) and they live inside a generated file whose own header line tells a reader to regenerate it. Before this
increment the generator hard-emitted both lists empty (`HEAD:tools/gen_r187237_opcode_table.js:44`, `:48`) and
`fs.writeFileSync` truncated the target (`:50`), so the documented command silently destroyed the decision the
whole campaign is waiting for and printed a success line — an approved `858→653` / `1800→1203` / `815→377` set
would have existed until the next regenerate, which makes the unblock undocumentable. Now the initializer present
in the target is read back and re-emitted **verbatim** (`:172`–`:173`, `:197`, `:201`), an approval that cannot be
proved safe is refused before the file is opened (`CarryOverError`, `:58`, `:111`–`:164`), and generating over an
absent target is a loud two-line WARNING instead of a silent empty list (`:175`–`:176`). The structural refusals
mirror only what the two resolver constructors already throw on — ambiguity, chain, ushort domain — so a set that
would stop the server at boot is reported at generation time; semantic authority stays with the resolvers.
The tool also gained an optional `outPath` argument (`:36`), which is what lets the acceptance runner regenerate
into scratch instead of over the shipped table.

**Exact files changed.** Modified: `tools/gen_r187237_opcode_table.js` only. Added:
`tools/tests/opcode_table_approval_carryover_acceptance.js` (353 lines),
`tools/tests/LoginLobbyActivationRehearsal.cs` (554 lines), `tools/run_increment21_acceptance.sh` (74 lines),
`tools/run_increment21_mutation_controls.sh` (244 lines). **No shipped runtime source, no configuration, no
`database/` path, no capture artifact and no generated table was modified** — the shipped
`AgentServer/AgentServer.Structuring.Opcode/R187237OpcodeTable.cs` is byte-identical before and after this
increment (`c2d2db0b…13478cf` measured at the start and at the end of the run).

**Tests added.** 36 carry-over checks (35 asserted + 1 measured) over tmpdir fixtures: a pristine regenerate is
byte-identical to the shipped table and deterministic; a seeded 7-RX/3-TX activation survives **verbatim,
formatting included**, in order, with direction preserved and exactly three NOTEs; nine damaged or unsafe targets
are each refused with a non-zero exit **and the target left byte-unchanged**; an absent target exits 0 with
exactly two WARNING lines. 66 rehearsal checks (51 asserted + 15 measured) re-derive the whole classification in
C# from the compiled enum, manifest and register plus its own text walk of the dispatcher, and read the frames
from the committed capture rather than from a remembered list — the section it must agree with is generated by a
differently written implementation. 18 mutation controls (10 generator, 8 rehearsal), where control **G1 is the
pre-Increment-21 defect itself**.

**Test results.** `bash tools/run_increment21_acceptance.sh` exit 0 — `reproducible: a fresh generation equals the
shipped …R187237OpcodeTable.cs byte for byte`, `36/36 approval-list carry-over checks passed (generator: shipped)`
and `INCREMENT 21 LOGIN-TO-LOBBY ACTIVATION REHEARSAL PASSED (66 checks)`.
`bash tools/run_increment21_mutation_controls.sh` exit 0 — `MUTATION CONTROLS PASSED: 18 controls, every one of
them able to make its suite red`, with `repository unchanged: 16 tracked input hashes identical after the run`.
All **27** `tools/run_*.sh` were then re-run in one sweep against the delivered tree: **27 pass / 0 fail**,
including the two new harnesses, Increment 13's 138 checks and 56 controls, 9I 111/111, 9J 162/162, 9ER 523/523
and the 9G citation-integrity suite.

**Build results.** `MSBuild.exe TR_SERVER.sln -t:Rebuild -p:Configuration=Release -v:m -nologo`: **exit 0,
0 errors, 123 warnings** — the same census as Increments 12, 13, 19 and 20. Nothing the solution compiles was
modified (the changed file is a Node tool), so this is a non-regression proof, not a claim about behaviour.

**Commit hashes.** Implementation `cb23bd6`; report commit: the one
delivering this entry, the Increment 21 report and the roadmap status.

**Findings that correct the inherited record.**

1. **The campaign's own documented unblock path was destructive.** The owner decision packet written in
   Increment 10 tells the owner where an activation lives; it did not say that regenerating the table deleted it.
   From now on the tool carries the list, refuses to guess, and the suite pins all three behaviours.
2. **An activation decision is a *set* question on the TX side too, and that is now measured.** The two
   critical-path reply pairs (`815→377`, `1555→71`) construct cleanly in the real `OpcodeTxResolver`; adding the
   third register row — Divination `71→914`, whose key is the other pair's target wire — throws
   `TX mapping chain detected: logical 1555 -> raw 71 is itself a logical key` (E03, E05, E06). Increment 13
   proved the same for RX on 26 of 82 rows; this is the TX half, on the exact packet a Lobby unblock needs.
3. **Two of my own first-pass claims were instrument bugs, found before they were shipped.** (a) Sorting the
   capture by its `source_line` column produced an 86,399.999 s "silence": `capture_records.tsv` is three
   concatenated per-source chronological groups with empty `session_id` / `connection_id` / `date`, so that column
   is not a global clock and every timeline claim must stay inside one `source_file` group. (b) The rehearsal
   originally expected the give-up tail to be `1761, 1004, 780`; the capture says `1761, 1004, 2306, 780`, and the
   remembered list had dropped `UDP_STATISTICS_NOTIFY`. Both were corrected to the **measured** value, and A07b
   (`0 frames answered`) and A10 (all 13 occurrences) were added as strictly stronger assertions than the ones
   they replaced — no expectation was relaxed to reach green.
4. **`Enum.IsDefined(typeof(Opcodes), (ushort) 858)` is not a usable instrument here.** The enum's underlying type
   is Int32 and it carries aliases, so a boxed `ushort` throws `ArgumentException` ("Enum underlying type and the
   object must be same type") and "the" name of a value is declaration-order dependent. The classification now
   builds an alias-aware name map and treats *any* alias as a possible case label; that is also how wire 363 was
   found to be cased (`eServer_KICK_PLAYER_REQ`), which the remembered list had left in the not-a-member bucket.

**Claimed evidence classes for Increment 21**, at the seven levels the brief asks for.

* *1 — Source implementation* — CONFIRMED: one Node tool changed, reviewed line by line, cited against `HEAD` for
  the defect it replaces. No shipped runtime source touched.
* *2 — Synthetic / unit tests* — CONFIRMED: 36 + 66 checks green, including the rehearsal's second independent
  implementation of the classification and a real resolver construction that throws the real chain-guard message.
* *3 — Regression tests* — CONFIRMED: all 27 `tools/run_*.sh` green, 18/18 mutation controls behaving, shipped
  table and all 16 mirrored inputs hash-identical after the run.
* *4 — Release build* — CONFIRMED: full solution rebuild, 0 errors / 123 pre-existing warnings, none introduced.
* *5 — Authorized runtime verification* — **NOT PERFORMED.** No server or client process was started.
* *6 — Actual Client behaviour* — **NOT OBSERVED IN THIS INCREMENT.** Everything asserted about what the client
  does is read from the committed capture artifact of an earlier authorized session, and the capture's own blind
  spots (truncated hex, no full bodies, empty session columns) still apply.
* *7 — Full playable session* — **NOT ACHIEVED AND NOT CLAIMED. R187237 does not reach the Lobby.** Compiling a
  rehearsal is not entering the game; §2's Priority 1 milestone is still open, blocked on the owner's activation
  decision for the 6-RX/2-TX critical-path set (now durable and digest-rehearsable) and on the two reply bodies
  (`GAME_OPTION_GET_ACK`, `GET_AVATAR_ACK`) that only a capture can supply.

**Next executable increment.** The Lobby path cannot be advanced further by this campaign without authority it
does not have, and inventing a body or opening a gate to appear to progress is exactly what §6/§7 forbid. The
highest-priority blocker is therefore unchanged and now precisely packaged: the owner decision on `858→653`,
`1800→1203`, `1761→1129`, `217→716`, `1004→429`, `780→1764` (RX) and `815→377`, `1555→71` (TX) — reproducible,
boot-safe and regeneration-survivable as of this increment. The next READY implementation work that needs no
decision is to rebuild that set as the digest-bound decision packet Increment 20 recommended, because the artifact
an owner signs now finally has a durable place to land; the depth-3/depth-4 description track stays closed on
purpose, per §5.

## Increment 22 — the burst the client actually sent, and what the guard really does with it (playable-first P1, W1 + W7)

**Objective.** Increment 21 named the blocker from the capture. This increment makes the capture the
*basis* of the instrument: instead of enumerating what could fire (the 735-row manifest, the misdispatch
register, the hazard register at depth 3), it replays the **15 distinct C→S raw wires Client R187237 was
observed sending**, twice — once as the server behaves today, once as it would behave if the candidate set
were approved — and re-derives every published column from the authorities on each run. Nothing was
activated; the shipped runtime tree is not a single byte different at the end of this increment.

**Verified source baseline.** `aff6bf8` (*Task 13 Increment 21: deliver the Login → Lobby critical-path
report, log entry and roadmap status*). The dormancy facts were re-read on every run rather than
remembered: table sha256 `c2d2db0b…478cf` identical at entry, after the 30-runner sweep and after the
Release rebuild; `Conf.cs:201` `R187237`, `:210`/`:219` both `false`;
`R187237OpcodeTable.cs:768`/`:773` both empty initializers; `LoginPathRegister.cs:28`/`:33`
`activationPermission: false`; `database/` untouched. The dry-run artifact publishes **14** live source
hashes and its suite re-computes every one of them from the tree it is standing in, and the control run
re-hashes **13** guarded files and invalidates itself if any of them moved.

**What was implemented.**

1. `tools/gen_lobby_burst_replay.js` → `Task13_Increment22_LobbyBurstReplay.tsv`: 22 columns × 15 rows,
   four today-basis columns, five candidate-basis columns, a bounded depth-3 request→handler→reply walk,
   and reply opcodes taken from **inside the resolved reply class** (packet files hold several classes).
   Accounting measured by the artifact itself: **5 answered-today(identity) + 2 misdispatch + 8 ignored =
   15**; the candidate set moves **6** wires onto a cased handler, leaves **2** ignored and **2**
   misdispatching (`111`, `363`).
2. `tools/scratch_activation_dryrun.js` + `tools/tests/ScratchActivationProbe.cs` →
   `Task13_Increment22_ScratchActivationDryRun.md`: nine scenarios S0–S8 against the *documented*
   generator in scratch copies only, then the same probe compiled twice — **61 checks** against the shipped
   table, **56** against the table the generator carried in S1. Console: **9 scenarios: 4 carried, 5
   refused, every verdict as expected; shipped table byte-unchanged**.
3. Two suites and two runners: `lobby_burst_replay_acceptance.js` (**31 checks**),
   `scratch_activation_dryrun_acceptance.js` (**26 checks**), `run_increment22_acceptance.sh` (double
   regeneration + byte equality + dormancy pre/postflight), `run_increment22_scratch_dryrun.sh` (the
   documented artifact path), `run_increment22_mutation_controls.sh` (**28 controls, 28 ok**).

**Findings, each measured rather than reasoned.**

* **`858 → 653` is activatable and durable; it costs a permanent generator NOTE, not a refusal.** The
  earlier draft claim — that the generator would reject the pair on regeneration — was wrong.
  `carryOverProblems()` refuses only out-of-`ushort`, duplicate-key and chain sets; manifest membership is
  a `NOTE`. S1 — the RX six + TX two as proposed — carries all eight pairs and prints one note about
  `(858, 653)`; S3 — the manifest-derivable five + TX two, i.e. the same set minus that pair — carries
  with **0** notes, which localises the note to that one pair.
* **Divination `71 → 914` cannot ride with `1555 → 71`, and the toolchain says so before boot.** S2 seeds
  seven TX rows; the generator refuses with the rule the real `OpcodeTxResolver` constructor throws
  (`OpcodeTxResolver.cs:64`).
* **`1004 → 429` answers with a wire no TX table can change.** `Handle_SetGameOption` → `PackedEmptyAck`
  writes caller-supplied **1816** into the opcode slot: `PACKED(1816)/TX-BYPASS` +
  `REPLY_WIRE_BYPASSES_TX`.
* **`780 → 1764` has a provable reply**: `PackedDisconnectFromServerAck`, wire **1746**, `TX_NOT_APPROVED`
  today — a third TX candidate this family needs, deliberately not swept into the proposal.
* **`363` has no candidate and a live hazard**: absent from the manifest, no client CSV row, and today it
  runs `GameRoomHandle.Handle_KickPlayer` (`GameRoomHandle.cs:264`), whose first two statements read an
  unbounded `Int16` length and then request that many Big5 bytes from a 35-byte payload. No mapping fixes
  it. The retained v1 rows carry no hex body for `363`, so the length value is **not stated anywhere**.
* **The pre-login chain is judged on the resolved number**: `1761` and `217` are dropped today and allowed
  after approval; the other four candidates are post-login requests, so the burst is unaffected.
* `111 → 720` is structurally free (S4 carries) and is not on the Lobby path — offered as its own yes/no.

**Instrument defects found and fixed in the instrument (five).** A reason code the header promised but no
rule produced (fixed in the generator; the artifact regenerated byte-identically because no row on today's
burst fires it — control **P7** proves it); fall-through `case` groups credited nothing to their shared
body (**P1**); a packed-ack shim credited with a neighbour class's opcode (**P2**); the dry-run artifact
was machine-relative, because the generator prints the target as `path.relative(root, target)` and a deeper
checkout turned `<scratch>` into `..\<scratch>` — caught by the **mirror baseline, not by reasoning**, and a
root-level render and a nested-mirror render are now byte-identical (**X7**); and the dry-run suite
*crashed* instead of reporting a refusing tool, which is now a named **A00** finding so "the guard changed"
and "the harness broke" stay distinguishable. No expectation was relaxed to reach green: the two controls
that first reported `harness broke` were fixed in the suite and in twelve sed programs, not in assertions.

**Claimed evidence classes, at the seven levels.** *1 Source implementation* — CONFIRMED: two generators
and one probe, reviewed line by line, no shipped runtime source touched. *2 Synthetic/unit* — CONFIRMED:
31 + 26 checks and 61/56 probe runs. *3 Regression* — CONFIRMED: **30/30** `tools/run_*.sh` green and
**28/28** mutation controls red-as-required, 13 guarded hashes identical after the run. *4 Release build* —
CONFIRMED: **0 errors / 123 warnings**, the inherited baseline, none introduced. *5 Authorized runtime* —
**NOT PERFORMED**: no process was started. *6 Actual client behaviour* — **NOT OBSERVED**. *7 Full playable
session* — **NOT ACHIEVED AND NOT CLAIMED: R187237 DOES NOT REACH THE LOBBY.**

**Next executable increment.** The consolidated packet the brief asks for is now one document:
`Task13_Increment22_Lobby_Critical_Path_Activation_Decision.md` — RX six + TX two by digest, the separate
`111 → 720` yes/no, `71 → 914` excluded with its collision shown, the `858 → 653` NOTE accepted or declined,
`363` gated or left, and the capture session that closes the two unknown bodies. Dependency-ready work that
needs no authority: with the burst keyed, the only observed wires still unexplained are the ignored `1599`
and `2306` and the misdispatched `111`/`363`, so the next honest step is a depth-1 read of the **reply**
side of the same burst; if that keeps producing unknowns, the campaign asks for the capture session rather
than manufacturing a body for it.

## Increment 23 — the replies the client actually received, and what the TX set does to them (playable-first P1, W1 + W7)

**Objective.** Increment 22 walked the observed burst request→reply. This increment walks it reply→client:
it registers the **23 distinct S→C raw wires the shipped server put on the captured socket** (229 rows in
`reports/Task12/evidence/capture_records.tsv`) and asks, per wire, what the server meant, what the client's
own authorities would make of it, whether the TX set under review moves it, and whether the request-side
walk predicted it. Nothing was activated and no process was started; the shipped tree is byte-identical at
the end of this increment.

**Verified source baseline.** `e2306d5` (*Task 13 Increment 22: deliver the consolidated Lobby activation
packet, roadmap row 22, log entry and report*). Dormancy re-read on every run, not remembered: table sha256
`c2d2db0b…478cf` identical at entry, after the acceptance runner and after the 9-control run; `Conf.cs:201`
`R187237`, `:210`/`:219` both `false`; `R187237OpcodeTable.cs:768`/`:773` both empty initializers;
`LoginPathRegister.cs:28`/`:33` every descriptor `activationPermission: false`; the manifest re-measured as
a bijection (735 entries / 735 distinct raw / 735 distinct logical); `database/` untouched.

**What was implemented.** No shipped runtime source changed — the diff is `tools/` plus `reports/`.

1. `tools/gen_lobby_reply_side.js` (533 lines) → `Task13_Increment23_LobbyReplySide.tsv` (73 note lines +
   header + **23 rows × 26 columns**). Seven authorities re-read on every run: the capture, the client CSV,
   the manifest, the alias-aware enum, the whole-`AgentServer/` emitter tree (574 qualified stamps inside
   775 `WriteOP` calls), `LoginPathRegister.cs`, `Conf.cs`, plus Increment 22's artifact for the coverage
   join.
2. `tools/tests/lobby_reply_side_acceptance.js` (566 lines, **24 checks** A1–G5) — an independently written
   second reading of the same authorities, not a re-run of the generator.
3. `tools/run_increment23_acceptance.sh` (91 lines) — dormancy preflight, two regenerations into temp paths
   with byte equality against the committed artifact, this suite **plus Increment 22's 31 checks with their
   own artifact hash guard**, then the postflight re-hash. `tools/run_increment23_mutation_controls.sh`
   (182 lines) — **9 controls** in a byte-verified `$TEMP` mirror (6 instrument rules, 2 shipped authorities,
   1 hand-edited cell), with 10 files re-hashed afterwards.

**Findings, each measured rather than reasoned.**

* **The TX two touch 0 of the 23 observed replies**, so approving them disturbs nothing the client was seen
  to receive. Full-table activation is the other question and is published separately: **17** of the 23
  would move, 6 already correct. Neither number argues for the set on its own, because both replies the set
  creates (`815`, `1555`) were never sent at all.
* **Where they would land unapproved is decided by the manifest itself**: raw **815** is
  `eServer_DISCONNECT_FROM_SERVER_ACK`'s wire (`R187237OpcodeTable.cs:297`) and raw **1555** is no entry's
  raw wire at all. Approving RX alone therefore produces a disconnect reading and a silence, so the packet
  asks for RX six and TX two as one set.
* **Reply coverage points at RX, not TX**: of 13 predicted replies, 4 were seen (`9, 16, 18, 557`) and 9
  never (`3, 318, 815, 1287, 1377, 1555, 1746, 1816, 1960`); for **8 of those 9**, every request that should
  have caused one is `IGNORED_TODAY` or `MISDISPATCH_TODAY` in Increment 22's register — the handler exists
  and is unreachable while `EnableRxTranslation=false`. The ninth, `3←1/217`, hangs off a request that *is*
  answered today, so its absence is capture coverage or a conditional branch, and the artifact says it
  cannot tell the two apart rather than guessing.
* **The observed surface of the client's own reading**: 6 identity / 17 reshuffled; 6 read as intended, 6
  collide (`557→1095`, `672→1370`, `850→717`, `896→1909`, `967→569`, `984→1188`), 11 undecided because this
  manifest holds no raw key for them (`160, 358, 1001, 1010, 1091, 1200, 1385, 1420, 1465, 1624, 1958`), 0
  ambiguous.
* **A stamp is not a producer.** Packet classes stamp their opcode inside their own constructors, so the
  first version classified 22 of 23 rows as "outside a handler" — a tautology that looked like a finding.
  Attribution is now the `new <Class>(` call site, with the stamp's own method used only for the inline
  stampers that build no class: **13 in a `Handle_*` method, 9 outside one, 1 with no producer anywhere**.
  That one is wire **14**, which is exactly `LoginPathRegister.cs:52–57`'s documented position, and the
  earlier "5 wires have no emitter" gap closes to 1 (the other 4 are `DBInit.cs` / `ServerSettingHolder.cs`
  pushes with no request behind them).
* **The shipped register disagrees with the socket on one row's direction**: 5 observed replies carry a
  descriptor — `Tx(2,2)`, `Tx(9,9)`, `Tx(16,16)`, `Tx(18,18)` agree with the capture, and the fifth is
  `Rx(14,14)`, declared Rx for a wire this corpus only ever sees as S→C. Reported with its own reason code,
  not reconciled silently.

**Instrument defects found and fixed in the instrument (eight).** The constructor-as-producer rule above
(control **M1** reproduces it); a suite `read()` that joined the repo root to already-absolute constants,
plus a `CONF_CS` pointing at the wrong project; a `time_span` first built on `timestamp_utc`, which is not
the clock this capture carries (A2/A3 now use the `time` column and keep non-numeric `pkt_len` values exactly
as the generator does); a gate check that matched `Conf.cs:207`'s **doc comment** "Set
EnableRxTranslation=true in" instead of the declaration — the stale-in-source-comment trap, now caught in
the instrument; substring reason codes, where `NOT_PREDICTED_…` satisfied a check written for
`PREDICTED_…` (whole-token `hasCode()` at all five call sites); a wrong C1 premise that treated the
identity `Tx(n,n)` descriptors as claims; two controls that were not controls (one behaviourally
equivalent, one expecting a derivation mismatch where the honest failure is the committed artifact going
**stale**, which is how tampering a shipped authority must present); and nine `sed -E` programs that either
mutated nothing or destroyed their target's syntax, each now verified by running it and `node --check`-ing
the result before it is wired in, with `bash -n` gating the runner. No expectation was relaxed to reach
green: the controls that first reported `harness broke` were fixed in the harness and the sed programs.

**Claimed evidence classes, at the seven levels.** *1 Source implementation* — CONFIRMED: one generator and
one suite reviewed line by line, no shipped runtime source touched. *2 Synthetic/unit* — CONFIRMED: **24/24**
reply-side checks. *3 Regression* — CONFIRMED: Increment 22's **31/31** re-run inside this increment's
runner with its artifact hash guard, **9/9** mutation controls red-as-required with the real tree re-hashed
identically, and **all 32 `tools/run_*.sh` green** (0 red). *4 Release build* —
**not required by this increment**: no C# file changed; the shipped table hash is identical before and after
every run, both lists still the empty initializer and both gates still `false` when re-checked straight after
the sweep. *5 Authorized runtime* — **NOT PERFORMED**: no process started, no socket opened. *6 Actual
client behaviour* — **NOT OBSERVED**. *7 Full playable session* — **NOT ACHIEVED AND NOT CLAIMED: R187237
DOES NOT REACH THE LOBBY.**

**One finding about the previous increment's artifact, found by the sweep rather than by reading.**
`run_increment22_scratch_dryrun.sh` rewrites `Task13_Increment22_ScratchActivationDryRun.md` with CR bytes in
different places than the committed file: the two are identical after CR stripping (393 CR-bearing lines in
each), so no number moved, but that artifact is **not byte-stable across regeneration** the way the two TSV
registers are — their runners require byte equality, this one is not covered by such a guard. The working
copy was restored to the committed bytes instead of being committed as line-ending churn, and the gap is
reported, not absorbed: no assertion was relaxed, and the fix belongs in that runner's transcript append if
the owner ever asks for it.

**Next executable increment.** None that reaches Lobby without authority. The single consolidated request is
`Task13_Increment23_Lobby_Activation_and_LiveTest_Decision.md`: RX six + TX two by digest, why the TX half
matters even though it touches 0 observed replies, the two reply-path facts no mapping fixes (`1816`
bypasses TX entirely; `1746` belongs on raw `815`), `111→720` / `363` / `71→914` on their own lines, the
bounds of one live Client session with capture, and a table of what each possible answer buys. Under the
Scope Correction the campaign stops generating registers here: the reply-side read has stopped producing new
static unknowns about the Lobby path, and the remaining ones are owner-gated. The no-gate alternative —
renumbering `Opcodes.cs` to the R187237 wire values so identity dispatch lines up with both gates off — was
considered and rejected as an activation bypass, and report §11 records why.

---

## Increment 24 — the activation itself: RX four and TX two armed, both gates open, six descriptors permitted (playable-first P1, W1 + W7)

**Objective.** Rows 10–23 of this campaign existed to make one decision makeable. Increment 24 makes it, in
the only direction that counts: it runs the owner's ten mandatory pre-activation validations, activates
**exactly** the authorized set — RX `217→716`, `858→653`, `1761→1129`, `1800→1203` and TX `815→377`,
`1555→71` — with both translation gates `true` and permission confined to the six matching descriptors, then
re-runs the validations, the suites and the build against the armed tree and re-derives the three registers so
they describe what is now shipped rather than what used to be dormant. **No live Client session was started**:
section 5 conditions it on the owner being ready to drive the Client, so this increment delivers the armed
server and the session procedure, not the session.

**Verified source baseline.** `48aaa88` (*Task 13 Increment 23: deliver the reply-side report…*). State re-read
on every run rather than remembered: `Conf.cs:210`/`:219` both `false`, `R187237OpcodeTable.cs:768`/`:773` both
empty initializers, `LoginPathRegister.cs` every descriptor `activationPermission: false`, digests
`937e6415…` / `c2d2db0b…` / `565fa98b…` — the whole dormant picture recorded in the Pre-validation artifact
before a line of production code moved.

**What was implemented — three production files, and only the three section 3 named.**

| file | change |
|---|---|
| `AgentServer/AgentServer/Conf.cs:212`, `:223` | both gates `false` → `true`; both doc comments rewritten to say that a declaration is only the **shipped default** and `settings.ini` decides what a running server does |
| `R187237OpcodeTable.cs:770`, `:777` | RX four / TX two written into the two approval lists; "empty until a gate passes" removed from comments that now misdescribe a file carrying an operator decision |
| `LoginPathRegister.cs:37`, applied `:48`/`:53` | `activationPermission: false` → `IsOwnerApproved(direction, raw, logical)` — the authorization written as six literal `(raw, logical)` comparisons, **data rather than a flag**, derived from nothing but the owner's message |

Tooling added: `tools/approved_activation_set.js` (the single authorization authority — reader only, prints
`ARMED_APPROVED — armed rx=4 tx=2 gates=on/on permitted=6`, and `--flags` as the CLI contract every probe
inherits), `tools/activation_validate.js` (the ten validations, each row citing a machine line, verdicts
PASS / FINDING / FAIL), `tools/run_increment24_validation.sh` (owns the evidence-producing steps, re-hashes the
must-not-change files after writing the table, refuses to overwrite a record of a different state),
`run_increment24_scratch_dryrun.{sh,js}`, `run_increment24_mutation_controls.sh`,
`tools/tests/ScratchActivationProbe.cs`, `tools/tests/AuthorizationArgs.cs`.

**Findings, each measured rather than reasoned.**

* **Both validation runs returned 9 PASS / 1 FINDING / 0 FAIL** — dormant and armed — so section 2's condition
  was met and nothing was activated over a red row. The armed render, re-run on the implementation commit
  itself, reproduces the committed record byte-for-byte except two tree-metadata lines (HEAD and the porcelain
  count), which is what makes the post-activation state reproducible instead of merely asserted.
* **The fresh digests are `c00bdbac…` (RX four) and `d9b00edd…` (TX two)**, computed by the compiled probe and
  read out of its transcript — never re-implemented in JavaScript, because a second implementation would be a
  second authority. The scratch-mode compile reproduces both, so a digest fingerprints the proposal rather than
  the table it sits in. **And they are not portable across an activation**: `MemberIdentity` hashes
  `d.ActivationPermission` (`ActivationCandidateSet.cs:143`), which is why the same four RX pairs were
  `28cca84b…` while dormant. The records stay self-consistent — each must-not-reuse comparison was recomputed
  in its own state — but a pre/post digest difference is a **permission** difference, not a set difference.
* **V08 is a FINDING the owner has to rule on, not a green row.** Validation 2.8 asks that the `363` hazardous
  dispatch "remains gated out". Measured: `363` is in no list, is no approved pair, grants no descriptor, and
  this activation neither adds nor enables it — but the `case eServer_KICK_PLAYER_REQ` label at
  `ClientConnection.cs:1096` is unconditional, so the property the wording wants preserved is one the source
  never had. The approval lists gate *translation*, which happens before the dispatch; they cannot gate a case
  label. Closing it means editing dispatch code, which section 3 does not require and section 4 does not
  approve — so the two files that would have to change are hash-guarded in the record and came out
  byte-unchanged (`3ae068b1…`, `21fde35c…`). Reported, not fixed silently, not counted as green.
* **The generator NOTE does not do the job the authorization assumed it did.** `858→653` carries exactly the
  one NOTE the owner accepted, and the generator stays fail-closed (`throw new CarryOverError` on any
  *problem*; absence is a *note*, `gen_r187237_opcode_table.js:161`/`:162`). But scenario S10 — the authorized
  set **plus** the excluded `1004→429` — also carried with **one** NOTE. So the NOTE is information, not the
  guard against widening; the guard is membership comparison, present in four independent places (validator
  V07, dry-run C04, probe F04/F05, and the 39/39 carry-over suite). Recorded because a future reader will
  otherwise inherit the same wrong premise about the safety property.
* **Armed numbers read off the re-derived registers, not predicted: 4 of the 15 observed C→S wires** now reach a
  cased handler through approved translation (`217→716` `LobbyHandle.HandlePingTime`, `858→653`
  `LobbyHandle.Handle_GetGameOption`, `1761→1129` inline, `1800→1203`
  `ItemHandle.Handle_GetCurrentAvatarInfo`), while 5 stay identity-answered, 2 misdispatch (`111` →
  `Handle_GetFamilyInfo`, `363` → `Handle_KickPlayer`) and 4 stay ignored (`780`, `1004`, `1599`, `2306`).
* **23 of 23 observed S→C replies still read `TX_IDENTITY(no approved pair for this logical)`** — the TX two
  translate nothing in the retained corpus. This is the most load-bearing number in the increment: the TX half
  stands on structural authority alone, which is exactly why the live session is *load-bearing* rather than
  *confirmatory*, and why "the mapping decision is closed" is not the same sentence as "the Lobby is reachable".
* **A compiled default is not the runtime truth, and the roadmap had it backwards.**
  `Form1.cs:646-649` assigns both gates from `settings.ini [Server]` with
  `ContainsKey(key) && Convert.ToBoolean(value)`, so an **absent key forces `false`** regardless of what
  `Conf.cs` declares. Two sentences already published in roadmap §2 were therefore false — the missing-key
  clause, and one that made an `ActivationFactory` call site a precondition of activation when that factory
  "has no production call site" (a category error). Both corrected in place with the error named, not silently
  rewritten, and runbook item 7 was rewritten from prose into an executed two-part machine check: the authority
  prints `gates=on/on` **and** `bin/settings.ini:40-41` both read `true`. Rollback grew from three files to
  four places for the same reason — source-only rollback leaves a running server armed.
* **The armed runtime does not come from a clone.** `bin/settings.ini` is gitignored, so a fresh clone of this
  commit boots **dormant**. Measured `mtime 2026-11-13 04:09:44`; the campaign cannot attribute who set those
  two keys and will not guess. What was done instead of explaining it away: make the agreement a pre-flight
  **measurement** every session starts from, so the attribution gap cannot produce a wrong experiment.

**Instrument defects found and fixed in the instrument.** The worst was silent and green: **the C# controls
runners were failing closed on missing authorization flags** (`CS0103 AuthorizationArgs` in six of them) and
reporting mutation controls as "red as required" while testing a build that could not have seen the
authorization at all — 9J was printing 23 passing controls while proving nothing. Fixed repo-wide by deriving
`$FLAGS` once from the untouched mirror (`node tools/approved_activation_set.js --flags`), freezing it,
refusing to run at all if it is empty, passing it to every `exe`, and requiring a **green unmutated baseline**
before any control counts; 9I and 9J gained the baseline they never had, and runner 21's misleading
`MIRROR BUILD FAILED` label now names what actually failed. Also: ten stale dormancy assumptions in runners 10,
11, 12, 21 and 23 (sed programs pinning `false` gates and empty lists, which would have "fixed" the tree back
to dormant to make themselves pass) re-pointed to the armed facts, two of those corrections themselves wrong
on the first attempt (a comma position that would have corrupted runner 12's TX list; unescaped parentheses
under `sed -E` in 23) and each now verified by running the program and `node --check`-ing the result before it
is wired in. And the validation runner's own data-loss bug: it wrote its artifact to the shipped **Pre** path
unconditionally, and an armed run at 05:20 overwrote the dormant record. The 03:57 render survived as a
byte-identical copy in temp and was restored **without hand edits**; the root cause was fixed in the tool as a
step-0 state-mismatch refusal, which has since fired correctly. A full dormant run at 03:59 invalidated itself
on its own drift check and was **not** reconstructed or published. No expectation was relaxed anywhere to
reach green — where a runner went red because the world had genuinely changed
(`run_increment22_scratch_dryrun`: "An activation exists in the shipped tree; these scratch scenarios would no
longer describe it."), the red was kept, its message quoted, and its supersession named
(`run_increment24_scratch_dryrun`, green).

**Claimed evidence classes, at the seven levels.** *1 Source implementation* — CONFIRMED: three production
files, diff-reviewed before staging, six authorized pairs as the entire content of both lists.
*2 Synthetic/unit* — CONFIRMED: 40 authorization-module, 37 dry-run-instrument, 39 approval-carry-over,
31 lobby-burst-replay, 26 lobby-reply-side checks, 28/28 Increment-24 controls plus the inherited 10/18/31/18/9
sets. *3 Regression* — CONFIRMED: **32 of 33 `tools/run_*.sh` green**, one expected-red fail-closed preflight,
citation-integrity green, and `run_increment22_mutation_controls` **not run at the owner's instruction** (recorded
as skipped, not as passing). *4 Release build* — CONFIRMED: `-t:Rebuild` exit 0, **0 errors**, 123 pre-existing
warnings none introduced on a changed line, and `bin/AgentServer.exe` newer than all three armed sources, so the
binary that exists was compiled from the armed tree. *5 Authorized runtime* — **NOT PERFORMED**: no server
started, no socket opened. *6 Actual Client behaviour* — **NOT OBSERVED**: zero screenshots, zero new capture
rows. *7 Full playable session to Lobby* — **NOT ACHIEVED AND NOT CLAIMED: R187237 DOES NOT REACH THE LOBBY AS
FAR AS THIS REPOSITORY CAN PROVE.** Level 4 is the highest this increment reaches.

**Safety clauses, each with its evidence.** `database/` untouched; no Anti-Cheat file read or modified; no
credential read, written, hashed or recorded anywhere (the `settings.ini` password was filtered before
printing, and the file is gitignored and unstaged); `csv/R187506/` never staged; no `md/15555.md` touched; the
section 4 exclusions verified live-free by V07 and the loudest of them enforced by code, not prose — adding
`71→914` makes the shipped chain guard throw `TX mapping chain detected: logical 1555 -> raw 71 is itself a
logical key`. Nothing beyond Lobby: no Room handler, no Room envelope, no `Opcodes.cs` renumbering.

**Next executable increment.** One, and it is not a code increment. **The live session.** The server is armed,
the build is current, runbook §3 is ticked, and section 5 forbids starting it alone — so the request to the
owner is: say when, and drive the Client yourself, with Qoder reading the capture afterwards. Under the Scope
Correction this campaign stops generating static registers about the Lobby path: the four RX pairs were the
last mapping decision the corpus could justify without a live run, the TX two were the last the code's own
guards could justify, and every remaining unknown about the Lobby **screen** is a behaviour question only the
socket can answer. Owner-facing items that do not gate the session but do want a ruling: `363` (V08), and the
gitignored-ini durability gap.

## Increment 25 — the owner's live session ran, the character flow was read out of it, and two pairs were armed (playable-first P1, W1 + W7)

**Objective.** Execute the owner's "Unblock P4B and P5" instruction as an investigation of a session that had
already happened: read the capture the owner's own Client produced, classify the Create Character failure at the
level the evidence supports, activate the two pairs that session justified through the mechanisms Increment 24
already shipped, and say what the session proved without promoting it into a Lobby proof. Qoder automated no
Client, entered no account, handled no credential and started no server.

**Verified source baseline.** `abc7e2b` (Increment 24's report commit, on top of the `ad1243f` activation):
`node tools/approved_activation_set.js --flags` → `ARMED_APPROVED — armed rx=4 tx=2 gates=on/on permitted=6`,
both approval lists holding exactly six pairs and six descriptors permitted.

**What the session was, measured afterwards.** From the shipped v4 per-connection census
`bin/Logs/Agent/opcodes_seen.tsv`: **4031 rows across 29 connections, 133 distinct C→S and 131 distinct S→C
wires, `2026-11-13T04:51:05Z … 13:20:17Z`**, and **269 rows recorded `redacted=yes`** — the fail-closed redaction
rule fired on real traffic rather than only inside a suite. Body-level evidence survives in the preserved snapshot
`bin/Logs/Agent/snapshots/20261113_live1/` (taken 11:53 local, with `MANIFEST.sha256`); the rotating live path has
already overwritten the segment that held the 08:02Z character flow.

**The Create Character classification, and what it was not.** The request reaches the server and is not answered
by a handler, and the reason is measured rather than assumed: raw 1456 appears in the preserved snapshot at line 68
as `C->S … raw 1456 / eServer_SELECT_START_CHARACTER_REQ (CSV_UNIQUE) → logical 1456 / "?"
(NOT_IN_AGENT_OPCODES_ENUM), mapping_applied=no, pkt_len 5`. That is an **approval gap in the resolver table** —
not a missing body, not a handler defect, not a database problem — so the pair belonged to the existing
authorization mechanism and nothing else was changed to answer it.

**What was implemented — two lines in two production files, no new mechanism.**
`AgentServer/AgentServer.Structuring.Opcode/R187237OpcodeTable.cs:770` gains RX `1456→345` and `:777` gains TX
`1071→1544`; `LoginPathRegister.cs` permits exactly those two additional descriptors through the same
`IsOwnerApproved` literal comparisons. The authorization record becomes
`ARMED_APPROVED — armed rx=5 tx=3 gates=on/on permitted=8`, i.e. the owner's list and nothing beside it. Both
`Conf.cs` gates were already `true`; no dispatch code, handler or serializer was edited.

**Findings, each measured.**

* **The ten validations re-run against the 5+3 tree return ACTIVABLE-WITH-FINDINGS — 9 PASS, 1 FINDING, 0 FAIL**
  (`reports/Task12/Task13/Task13_Increment25_Validation.md`). Fresh digests: authorized RX five
  `78b40acd…c68348` and authorized TX three `5023ed3b…579bef6`, each reproduced by the scratch-mode compile, with
  Increment 24's RX-four `c00bdbac…` / TX-two `d9b00edd…` and the inherited six-RX `e331ff9a…` / two-TX
  `0660eb51…` recorded as must-not-reuse and proven different.
* **V08 is a FINDING because the validation cannot be satisfied as worded**: 2.8 asks that wire `363` "remains
  gated out", but `363` is dispatched post-login and was never gated by anything this authorization controls. The
  tool reports the true state and leaves the ruling to the owner instead of marking it PASS.
* **The session moved the TX number, which is why it was load-bearing.** In the inherited corpus this campaign
  published "23 of 23 observed replies are `TX_IDENTITY`". Re-measured per regime inside this session's own census,
  the authorized-only window (08:02Z–08:53Z, 77 rows, 3 connections) shows **6 S→C rows translated, and the three
  distinct pairs doing it are exactly the authorized TX three** — `377→815`, `71→1555`, `1544→1071` — while 5 of
  the 17 distinct C→S pairs in that window translate through the authorized RX list. The TX half of the activation
  is no longer a structural argument only; it fired on a live socket.
* **`1456` before-and-after is the cleanest single proof the campaign has**: one row `mapping_applied=no` at
  04:52:16Z (dormant for that pair) and two rows `mapping_applied=yes → 345` at 08:02:56Z (after activation), with
  the reply leaving as wire 1544 57 ms later. Same client, same census, one changed line of source.

**Instrument work this increment had to do first.** Three runners pinned the RX-4/TX-2 coordinates and would have
silently disagreed with a 5+3 tree, so they were re-pointed rather than disabled:
`tools/activation_validate.js` now derives "how many pairs came from Increment 24" as
`APPROVED_RX.length − ADDITIONS_RX.length` instead of a literal four; the Increment-22 population pins moved to the
armed-5+3 coordinates; and `run_increment22_scratch_dryrun.sh`, `run_increment24_scratch_dryrun.sh` and
`run_increment24_validation.sh` were left **red on purpose** — their step-0 state-mismatch guards refuse to render
an artifact of the RX-4/TX-2 state while the tree is 5+3, which is precisely the behaviour that saved the dormant
record from being overwritten. Their supersession is named (`run_increment25_*`, green), and their refusal messages
are quoted in `reports/Task14/Task14_1_Wardrobe_Recovery.md` §11 rather than paraphrased.

**Claimed evidence classes, at the seven levels.** *1 Source implementation* — CONFIRMED: two production files,
diff-reviewed before staging. *2 Synthetic/unit* — CONFIRMED: 39 approval-carry-over checks, 12 scratch dry-run
scenarios, the re-pointed 28/28 Increment-24 controls plus the inherited sets. *3 Regression* — CONFIRMED. *4
Release build* — CONFIRMED: exit 0, 0 errors, 123 pre-existing warnings. ***5 Authorized runtime*** — **CONFIRMED
FOR THE FIRST TIME IN THIS CAMPAIGN**: a real Client connected to the armed server and the shipped resolvers ran on
its traffic, recorded by the shipped capture. *6 Actual Client behaviour* — **PARTIAL, AND ONLY FOR THESE PAIRS**:
what the client *did* with wire 1544 is not observed; no screenshot, no in-app verification, and the owner has not
reported character-select success. *7 Full playable session to Lobby* — **NOT CLAIMED**. Lobby is a level-6/7
question and this increment reaches level 5.

**Safety clauses.** `database/` untouched; no Anti-Cheat file read or modified; no credential or account name read,
hashed or recorded anywhere in this increment (the census's `redacted=yes` rows are counted, never printed);
`csv/R187506/` never staged; `md/15555.md` untouched; `bin/settings.ini` changed only by the owner's own deployment
decision and never staged; no second server instance started; no opcode outside the owner's two activated.

**Next executable increment.** The owner's own "Enable ALL existing legacy server systems" instruction, recorded as
its own entry below — not a Lobby-scoped authorization, and executed with the standing "do not randomly activate all
opcodes" rule honoured by making the broad set *derivable from the shipped guard* rather than typed by hand, and by
keeping the authorized 5+3 as the compiled default.

## Enable-all — the broad test mapping table, and the 165 + 164 rows the shipped guard refuses (Task — Enable ALL Existing Legacy Server Systems)

**Objective.** The owner asked for every existing legacy system to be switched on, not only Login and Lobby. The
deliverable is a configuration-selected second mapping table, the switches no config could reach, an honest
NOT-IMPLEMENTED list, and one boot of one instance per role — with the owner's authorized 5+3 set preserved as the
compiled default, so the narrow configuration stays one ini key away.

**What shipped — one new production file and six touched lines.**

| layer | change |
|---|---|
| `AgentServer.Structuring.Opcode/BroadTestMappingSet.cs` | new: walks `R187237OpcodeTable.All` (735 rows, 635 non-identity per direction) through the resolvers' own chain guard and keeps the largest pair set that construction can hold; the authorized 5+3 are inserted **first** so they can never be displaced |
| `OpcodeRxResolver.cs:110`, `OpcodeTxResolver.cs:111` | `FromBroadTestManifest(bool)` added; `FromManifest` and the guard untouched |
| `ProtocolProfile.cs:41` | 4-arg `Create`; the 3-arg overload at `:31` still selects the authorized table, so every existing instrument call site is unchanged |
| `Conf.cs:234` | `EnableBroadSystemMappings`, **compiled default `false`** |
| `Form1.cs:652`, `:656`, `:680` | reads the key (absent-means-false), wires the previously decorative `useLoginTrafficManager`, and logs mode + both table populations + both exclusion counts at startup |
| `ClientConnection.cs:98` | passes the flag, same line number as before |
| deployment `bin/settings.ini` | `:48` `EnableBroadSystemMappings=true`; `:22` `EnableTimedOutCheck` false→true; `ProtocolCaptureFullBody=true` for the authorized session, with the rollback recorded in the comment above the key |

**Measured result.** `tools/post_build_gate_probe.ps1` against the rebuilt binary: **RX 470 / TX 470 pairs
active**, `ExcludedRxCount=165`, `ExcludedTxCount=164`, **approved RX/TX displaced by broad = 0**, and constructing
the broad profile with both gates `true` does not throw — that construction *is* the guard test.
`Rx.Resolve(1456)=345`, `Tx.Resolve(1071)=1544`, `Rx.Resolve(217)=716`.

**The exclusions are a constraint, not a shortcut.** 165 RX / 164 TX manifest rows stay untranslated because the
shipped resolvers throw `ArgumentException` when a map's output is also one of its inputs, and that construction
happens per connection at `ClientConnection.cs:98` — a chained set would stop every client from connecting at all.
Split, recomputed from the same walk by `tools/explain_broad_mapping_walk.js`: RX 88 output-collision + 77
input-collision; TX 93 + 71; duplicate-key ambiguity 0 both ways. **The guard was not relaxed.** Relaxing it is
exactly the false-positive mis-translation this campaign already proved (`1555→71` + `71→914`).

**What the owner's session later proved about the broad table — a number that was not available when the
enable-all report shipped.** `Task13_BroadEnablement_Report.md` §5 says "No Client was connected", and that was
true of the 15:53 boot-verification. The same day's census continues past it: from 08:59Z the owner's Client did
connect to that enabled server, and the broad regime measures **3852 rows / 23 connections / 135 distinct
translated pairs — 71 of 132 distinct C→S pairs and 67 of 115 distinct S→C pairs actually translating** (highest
counts `238→1464` ×42, `319→557` ×28, `1761→1129` ×23, then 21 connections each for `111→720`, `1800→1203`,
`858→653`, `377→815`, `136→801`, `1888→800`, `217→716`). The report's own sentence was therefore kept and corrected
rather than quietly re-edited, and this traffic is the evidence base Task 14.1 was built from.

**Could not be enabled, with the reason.** (a) the 165 / 164 chain-guard rows above; (b) the Anti-Cheat / hash
family — `HashCheck=false` (`bin/settings.ini:15`), `EnableXignCode` absent, and
`ServerSettingHolder.cs:31-35` forcing `EnableAgentHashCheck`, `useAgentHashCheck`, `useHackingScreenShot` to
`false` in code: owner rule "Do not touch Anti-Cheat", so left as shipped; (c) the systems recorded **NOT
IMPLEMENTED** rather than pretended enabled — `Task13_BroadEnablement_Report.md` §3, whose clause is that no
handler, body or mapping was invented to fill them.

**Build, validation, one boot.** `-t:Rebuild` exit 0, all five `bin/*.exe` rebuilt, no new warnings; the essential
suites green (`run_rx_acceptance`, `run_descriptor_acceptance`, `run_tx_collision_proof`,
`run_protocol_surface_acceptance`, `run_increment9j_acceptance` 167/167 redaction checks,
`run_increment9g_citation_acceptance` 73 passed / 0 failed). Startup proof read back out of
`bin/Logs/Agent/Info/20261113_155312_Agent.log`: the gates line, then
`EnableBroadSystemMappings=true useLoginTrafficManager=false mappingPairsAuthorized=rx:5/tx:3
mappingPairsBroad=rx:470/tx:470 manifestRowsExcludedByChainGuard=rx:165/tx:164`, then listening on 127.0.0.1:9153,
`Load ServerSetting Count: 1497`, `Set CanShopOperation : true` → `Set Server Ready : true`,
`Connected to RoomServer My ID:1`. One process per role; nothing duplicated.

**Durability gap, recorded as a blocker rather than fixed silently.** `bin/settings.ini` is gitignored, so this
configuration exists only on this machine: a fresh clone of any of these commits boots **narrow** (compiled
default `false`) and a re-clone loses the enable-all decision. The campaign cannot attribute the ini's edits and
will not guess; what shipped instead of an explanation is that every session starts from a *measurement*
(`node tools/approved_activation_set.js --flags` plus the startup log line) rather than from a remembered state.

**Levels.** *1* CONFIRMED (seven production files, diff-reviewed); *2* CONFIRMED; *3* CONFIRMED; *4* CONFIRMED; *5*
**CONFIRMED — 23 connections served through the broad table**; *6* **NOT CLAIMED**: a translated pair is the
server's own record of its decision, not the client's; whether the Client was satisfied by any of them is the
owner's observation, and the five bugs Task 14 lists are precisely the places where it was not; *7* NOT CLAIMED.

**Safety.** `database/` untouched, no schema touched, no SQL executed; no Anti-Cheat change; no credential read,
written, hashed or recorded; no Client automated; no duplicate server instance; the authorized 5+3 list unchanged
and provably undisplaced; every exclusion above re-verifiable by re-running the shipped walk.


---

## Task 14 P1 + P2 — the bag and the shop, both dead for the same reason: a wire number nobody translated

**Objective.** Task 14 §6 orders the owner's five tested bugs 14.1 bag → 14.2 shop → 14.3 farm → 14.4 check-in →
14.5 events. The instructions that governed this pair of increments: *"This is an implementation task, not a
report-only task"*, *"Do not randomly activate all opcodes"*, *"Do not invent missing protocol mappings"*, *"Do not
assume the purchase problem is caused by opcodes alone"*, and §4's database rules (read the dump, execute nothing).

**What changed — one production file, seven demand rows, zero new gates.** In
`AgentServer/AgentServer.Structuring.Opcode/BroadTestMappingSet.cs`, taken before the manifest walk so they win the
number, each with the capture observation that justifies it written beside it:

| increment | demanded | displaced (measured cost) | traffic the displaced rivals carried in the 4,031-row register |
|---|---|---|---|
| 14.1 | RX `810→80`, TX `1435→1438` | RX `685→810` + `80→798` (cost 2), TX `565→1435` (cost 1) | 0 rows on every side |
| 14.2 | RX `1789→142`, TX `971→1913`, `778→1623`, `171→1937`, `1335→1727` | RX `142→428`, TX `1132→971`, `1623→1570`, `1937→754`, `1585→1335` (cost 1 each) | 0 rows on every side |

Populations stayed **RX 470 / TX 470 kept, 165 / 164 excluded** — a demand converts one refusal into a keep and
pushes the row that held the number into the refusal set, so the totals are unchanged while the membership is not.
The owner's authorized **RX 5 + TX 3** is byte-for-byte unchanged and provably undisplaced (`approved_activation_set.js
--flags`, `activation_validate.js`, checks A16/A17 in both suites). No handler, serializer, `Opcodes` member,
descriptor, gate or database object was edited, and `bin/settings.ini` was not touched.

**The 14.2 evidence chain.** Four instruments agree on the owner's own retained captures: the server's warning line
`RX raw=1789 logical=1789 map=no bytes=71 … logical_name=?[NOT_IN_AGENT_OPCODES_ENUM]` six times
(`Warning/20261113_155312_Agent.log`, lines 10864 / 14253 / 343965 / 344229 / 367239 / 395505); no `Opcodes` member
equals 1789, so the `switch` at `ClientConnection.cs:482` could not match; each frame matched to the millisecond by
`Lobby opcode 1789 ignored remain=69` at *Information* level (`LobbyUnhandledHandle.cs:205`), which consumes the body
and returns `true`; and **0 rows on S→C 157 and 0 on 656** — the player received neither success nor failure. Four
shop replies that did leave went out on wires the R187237 CSV names as other systems' packets (971 → couple ACK,
778 → quiz answer, 171 → room assist items, 1335 → web-page URL), with their requests already translated in the other
direction. Causes ruled **out** with evidence rather than assumed: catalog load (a 5,612-byte category payload
reached 21 of 29 connections), the reply TX path (`Tx.Resolve(656)=157`, kept by the walk with `isDemand: false`), a
missing handler, and the procedure signature (four `Int32` parameters at `ShopHandle.cs:432-435` against
`PROCEDURE usp_shopBuyProductItemDescNum_New(IN usernum INT, IN itemdescnum INT, IN SellItemNum INT, IN shopKind INT)`
at line 49535 of the owner's dump, sha256 `aec309aa…`).

**A verification pass on the numbers this window published — six of them were wrong.** Re-measuring the report's
citations instead of trusting them produced: dump window **13:01:01.175Z → 13:20:17.968Z = 19 min 17 s**, 132,864
data rows (132,869 physical lines: 5 are headers), 38,183,266 file bytes across the five current-schema
rotations; the two attendance opcodes take **99.6 % of the rows (132,327 of 132,864) and 98.9 % of the bytes
(37.78 MB of 38.18 MB)**, i.e. **1.96 MB/min** from those two alone, not "~2.5"; the attendance storm is **57.2
requests/s from one connection** (`89811caa-000001`, a process-random tag that carries no account field) over
1,157 s, not "~73 packets/second of session time"; the unmasked-identifier surface is
**51 lines in 18 files** by the stated grep, 7 already routed through `RedactAccount` and **44 not**, not "47";
and §10's per-section check counts are **A 23 / B 16 / C 10 / D 14 / E 27 / F 11 = 101**, read off the printed labels
rather than tallied by hand. Three citations were off by a line or landed on the wrong landmark — `CanShopOperation`
484→**485**, the procedure's parameter block 431-435→**432-435**, and an in-source comment citing
`LobbyUnhandledHandle.cs:204`→**205** (corrected in the source). **A third pass over the same dump figures found the
unit mixing that produced the 99.7 %/35.90-of-38.05 pair:** that version had summed row text *without* the CRLF
terminator (so 35.90 MiB of 36.41 MiB) and then labelled the result MB, while the percentage beside it came from a
terminator-inclusive count. One method now covers both — every line counted with its terminator, headers and the
`pre-current-schema` file excluded — which is what §13/1 now states. No conclusion changed; the lesson is recorded in
the report's own words: a remembered number is not a measurement, and every figure in these reports now names the
command that produced it.

**A fourth pass caught an overstated justification, not a wrong sum.** The demand rule was written three times as
"the displaced rival was **never observed**, in either direction", and re-measuring every rival wire per direction
against the register showed that holds for the *key* side of all eight rivals and fails for four of the eight
*value* sides: C->S 810 carries 21 rows (that is the bag request itself, untranslated, which the RX `810→80`
demand exists to serve), C->S 428 carries 21 (the unnamed request behind blocker `428-1`), S->C 971 carries 21 and
S->C 1335 carries 3 (both shop replies leaving on the wrong wire — the defect, not the rival). The claim as written
was therefore true of the thing that matters — a pair cannot fire unless its key number appears — but was phrased as
a stronger statement about traffic that the register contradicts. Corrected in four places: the rule sentence in
§6 of the 14.2 report, whose rival table now splits key-side from value-side, the three citation blocks of
[BroadTestMappingSet.cs](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/BroadTestMappingSet.cs)
(including one that said "0 rows on C->S raw 142 **or S->C 428**", where the traffic is on C->S 428), the §5 point
of the 14.1 report, and the header/NOTE prose of both Task 14 suites and of
[tools/explain_broad_mapping_walk.js](file:///D:/TRTH_SERVER_20261028-main/tools/explain_broad_mapping_walk.js).
No assertion changed, no pair changed, and `--displaced` still reports the same eight rivals with the same costs;
the Release build was run again (exit 0) and the whole sweep re-executed so the published tables describe the
shipped source rather than the source as first described.

**And it caught a second error of mine, of the "instrument, not code" kind.** The first 14.3 reading of this
window said "the 4,031-row register contains no farm traffic at all", and that sentence went into
`Task14_Overall_Progress.md` §1 and §3 before it was tested. It came from a census script that asked
`tools/explain_broad_mapping_walk.js` for its default nine probe names and read the empty result as an empty
population — the tool prints the pairs it was *given*, not every manifest row, and its `module.exports` does
not expose the kept sets. Measured directly against the register and re-checked through the shipped replay
with the farm names passed explicitly, farm traffic is not absent: `eServer_FARM_REQ` (1192→1122) was sent by
**21 connections with 0 mapped**, `eServer_FARM_ACK` (1211→1958) is emitted **mapped on 21**, and
`eServer_FISHING_FARM_MASTER_REWARD_REQ` (1852→1031) on **21 mapped**; the other eight `FARM` rows are silent
on both sides. Both documents now carry the measured version, the walk's own refusal strings for the farm
request (`RX 1192 DROPPED(output-is-kept-input(chain))`, `TX 1122 DROPPED(input-is-kept-output(chain))`), and
the explanation the register alone could not give — the mapped ACK comes from
`LoginTrafficManager.cs:163` pushing `LoginFarm_GetMyFarmInfo` during login, not from the unrouted request.
The lesson is the same one recorded above in a different costume: an empty query result is not a measurement
of absence, and a tool's default arguments are not the question.

**Instrument lesson, stated once.** The register deduplicates per (direction, raw, logical, mapping_applied) per
connection, so for a single-valued tuple a "rows" figure *is* a connection count; an ad-hoc census that treats raw
and logical as separate populations double-counts identity rows (it reported "42 rows / 21 connections" where the
shipped generator says 21 / 21). `tools/gen_task14_2_shop_census.js` is the authority, and step 0 of its runner
re-`cmp`s the artifact so a citation whose measurement moved fails at once instead of ageing quietly.

**Levels.** 14.1: **4 + 5** for the table (one authorized boot read the populations back out of the log), **6 NOT
CLAIMED** — no client has asked for its bag since. 14.2: **4** (source proof, 101 synthetic checks, regression sweep,
Release rebuild); **5 not reached**, because the rebuilt binary has not been booted with a purchase attempted; 6-7 NOT
CLAIMED. The honest sentence about the shop is that the purchase request is now *routed* to the handler that could
satisfy it — not that purchasing works.

**Safety.** `database/` untouched and no statement executed (procedure text read as text from the owner's dump); no
credential or account name read, computed, hashed or recorded, and the account names present in the owner's own
`Info/` log are elided in every artifact written here — verified by `grep -rl` over `reports/Task14` and `tools`;
no Client automated; no server instance started (`tasklist` shows no AgentServer / RoomServer / LoadBalanceServer
running); no Anti-Cheat change; `tools/run_increment22_mutation_controls.sh` not run, at the owner's standing
instruction.

**Next executable increment.** Task 14.3 — Farm / Public Park (P3), which Task 14 §6 orders next and which needs no
owner input to start: the same read-the-captures-then-route method, beginning from the farm/place request numbers in
the retained register. The two things that genuinely need the owner stay on the owner's side of the line: the live
session (`LIVE-1`, whose §12 procedures are written for 14.1 and 14.2) and the capture-preservation decision
(task #201), because without bodies surviving a session the 69-byte purchase payload stays UNKNOWN and 14.2 cannot
rise above level 4.

## Task 14 P3 + P4 — one priority closed by refusing, one by re-addressing, and the reward data that is not ours to write

**Objective.** Task 14 §6 orders the owner's tested bugs 14.1 → 14.5, so after P1 + P2 came **P3 Farm / Public
Park** and **P4 Daily Check-in** ("*Daily Check-in still uses an older version*"), with P5 Events explicitly
gated behind "the four issues above are resolved and tested". The sentences that decided both outcomes:
§1 *"Do not invent missing protocol mappings"* and *"Do not replace existing systems with simplified mock
implementations"*; §2 P4 *"Do not guess the newer reward schedule or invent reward values"* and *"If newer
reward definitions are unavailable, implement only the verified compatible system and document the missing
configuration rather than inventing rewards"*; §3 *"Do not report success based only on compilation"*; §4 —
no statement executed, no schema touched, no table or column name invented.

**What changed — two demand rows, one of which repaired a live system and one priority that changed nothing.**
In `AgentServer/AgentServer.Structuring.Opcode/BroadTestMappingSet.cs`, ahead of the manifest walk, each with
its register evidence, its displaced rival and its measurements written beside it. One lobby-systems increment
wrote both rows — `DemandedRxPairs` 2 → 3, `DemandedTxPairs` 5 → 6 — and neither of them is a farm row:

| system | demanded | displaced (measured cost) |
|---|---|---|
| per-item attributes (census subject, both reports) | RX `1967→1955` | RX `1793→1967` — 0 rows / 0 conns on C->S 1793 |
| daily check-in reply (**14.4**) | TX `197→1731` | TX `2021→197` — 0 rows / 0 conns on S->C 2021 |
| farm / public park (**14.3**) | **no row added** | — ; the farm pair was tried and the resolver threw (below) |

Populations stayed **RX 470 / TX 470 kept, 165 / 164 excluded** (`tools/explain_broad_mapping_walk.js` on the
new source: `RX kept=470 excluded=165 (dupKey=7 chain=165) demanded-seeded=3`,
`TX kept=470 excluded=164 (dupKey=9 chain=164) demanded-seeded=6`), **0 approved pairs displaced**, and the
owner's authorized **RX 5 + TX 3** byte-for-byte unchanged — the same net-zero arithmetic as 14.1/14.2: one
refusal becomes a keep, the row that held the number becomes a refusal. No handler, dispatcher, packet class,
resolver, `Opcodes` member, descriptor, gate, SQL string, configuration file or database object was modified,
and `bin/settings.ini` was not touched. New instruments: `tools/gen_task14_3_4_census.js` (42 subjects, rivals
derived by replaying the shipped walk rather than copied from a list),
`reports/Task14/evidence/Task14_3_4_lobby_systems_census.tsv`, `tools/tests/Task14LobbySystemsAcceptance.cs`
(**105 checks**, A 16 / B 14 / C 24 / D 22 / E 21 / F 8) and `tools/run_task14_3_4_acceptance.sh`, whose step
0b re-measures the farm refusal and fails with `REFUSAL UNSUPPORTED` if the cost ever stops matching the
report — a refusal has to be re-proved, not inherited.

**P3 is a measured refusal, and the resolver says so in its own words.** The farm request is a real pair the
manifest already carries — `eServer_FARM_REQ (1192, 1122)` — so it could have been demanded, and demanding it
would have thrown: seeding `RX 1192→1122` into the shipped table makes `OpcodeRxResolver` raise
`RX mapping chain detected: raw 1614 -> logical 1192 is itself a raw key`, while the shipped 470-entry set
constructs cleanly in both directions (D07/D08/D09) — the indictment is of the pair, not of the table. Three
systems claim the same number: 1192 is farm's raw, it is what `eServer_COMBINATION_SHOP_GET_ITEM_DETAIL_INFO_REQ`
(1614) is *already translated into* in 22 connections, and its wanted output 1122 is itself the inbound key of
`eServer_COMPETITION_EVENT_PLAYERCOUNT_LIST_REQ` (D14/D15/D16). Accepting the farm pair costs **two live rivals
per direction and a shrink, 470 → 469** — the refusal in one number. So `Rx.Resolve(1192)=1192` and an
untranslated inbound 1192 lands two lines from where it wants: `ClientConnection.cs:1175`, the combination-shop
case, instead of the `eServer_FARM_REQ` switch at `:817`/`:829` whose sub-commands `0x16`/`0x26`/`0x2D` are all
cased at `:833`/`:851`/`:857` — nothing but the inbound number stands between this client and `FarmHandle.Handle_EnterFarm`.
The **park** is a different kind of gap: the R187237 CSV calls 1222 `PARK_ROOM_LIST_REQ`, on the server 1222 is
`WEDDING_SUIT_FOR_DIVORCE_ACK`, no enum member names a park, neither park name is a manifest row and no row
carries 1455 in either position (D20/D21/D22) — so there is **no pair to demand**, and §1 forbids inventing one.
`SearchFarm_REQ (0x43)` has no case at all and falls to log-and-drop (D19), recorded as a second gap that a
mapping cannot close. `Task14_3_Farm_Recovery.md` §8 is **None** and the systems are reported NOT IMPLEMENTED.

**P4 needed one row, and everything else P4 asked about was already implemented.** The check-in *request* side
was already routed (`C->S 1615`, 22 rows / 22 conns, `map=yes`, len 3 — E14); the answer left on wire **197**,
which the client's own CSV names `GET_SERVERSETTING_INFO_CHANGED_ACK`, where its CSV names 1731
`NEW_ATTENDANCE_GET_USER_INFO_ACK` — 22 rows / 22 conns of `map=no` ten-byte frames, i.e. result + count with
an empty claim list (E11), and **0 rows ever on 1731** (E12). The claim path is reachable — through
`PackedAckMap`, not a `switch` case; an earlier draft of this increment said it was dead, and check **C16 now
pins the correction**. "Cannot claim twice for the same day" is the `PRIMARY KEY` of `usernewattendanceclaim`
plus MySQL 1062 → `return false` → failure ack (C22); the claim row and its item grants share one transaction
that rolls back when `usp_giveItemByDescNum` returns non-zero (C23); the reset is `DateTime.Today` with the
month window `[first day, AddMonths(1))` and **no `TimeZone` or `UtcNow` token anywhere in
`AttendanceHandle.cs`** (C24) — the panel resets at the *server's* local midnight, and choosing a timezone for
the owner would have been a guess. What is genuinely missing is **owner data, not code**: the schedule file
`AttendanceHandle.cs:83-89` reads (`bin/Logs/script/attendancerenewal/essennewattendancereward.txt`) does not
exist in this deployment and nothing in the tree produces it, so the handler logs
`NewAttendance schedule missing` and refuses; and the starter configuration shipped in `database/` (read as
text, executed never) spans **2026-03-01 … 2026-10-31** with its first ten days zeroed, so today's date yields
no group id and `groupId <= 0` returns false. That is `ATT-1` / `ATT-2`, and it is exactly the case §2 P4
describes — implement the verified compatible system, document the missing configuration, invent nothing.

**Levels, kept separate.** 14.3: **4** — source proof, the resolver's own throw, 22 D-section checks,
regression sweep, Release rebuild. **Not 5, not 6, not 7**: farm and park remain unreachable and are recorded
as NOT IMPLEMENTED rather than as fixed. 14.4: **4 + compiled-code + register-derived measurement**, and
**explicitly not 5** — both rows shipped *after* the owner's 02:15:20 boot, and the register's newest row
(`2026-11-14T19:23:11.600Z`) predates these binaries, so `C->S 1955` and `S->C 1731` are still 0 rows; **not
6** — whether the panel renders, shows the right day, or can claim anything is the owner's to observe, and may
legitimately answer "empty list" until `ATT-1`/`ATT-2` are supplied.

**Verification of this window's own numbers.** The Release rebuild is **2026-11-15 03:43**, exit 0, 0 errors,
123 pre-existing warnings (CS0169 55 / CS0414 24 / CS0649 21 / CS0219 9 / CS0618 6 / CS0661 4 / CS0660 4,
counted from the full transcript), all six `bin/*.exe` at that timestamp, `tasklist` shows no server process
and **no boot of these binaries has happened**. The delivery sweep ran to **42 runner verdicts — 37 PASS, 3
FAIL, 2 SKIPPED, 0 unexpected reds**, with the three reds red-by-design (the two pre-Increment-25 scratch
dry-runs and `run_increment24_validation.sh`, each quoted) and the two SKIPPED being the owner-excluded
`run_increment22_mutation_controls.sh` and the sweep refusing to recurse into itself; all three Task 14 suites
pass against the 03:43 binaries — **69 / 117 / 105**. Two counting mistakes of mine were found and fixed rather
than published: the tally had been taken with `grep '^RESULT'`, which also matches a child suite's own
`RESULT: 89 PASS / 0 FAIL` line and over-counts verdicts by one, so the published tally names the narrower
pattern; and four rival value-side figures still read **21 rows** where the grown register now says **22**
(C->S 810, C->S 428, S->C 971; S->C 1335 stays 3). `tools/run_increment25_validation.sh` re-rendered
`Task13_Increment25_Validation.md` as it always does (self-deleting artifact, verdict unchanged) — reported,
not smoothed over.

**Instrument lesson.** A census that asks the walk for its default probe names measures the names, not the
population — the same trap as the "no farm traffic at all" sentence recorded in the entry above, and why the
generator now derives rivals by replaying the walk and pins its own input (`E01`–`E03`: `rows=4226
connections=31 sha256=8d55d572aca4…`, with `rows ≥ 4226` and `conns ≥ 31` so a stale artifact goes red instead
of ageing quietly). The register only grows, so every "0 rows" claim in this increment is re-measured against
the current corpus rather than reused.

**Safety.** `database/` untouched, no `INSERT`/`UPDATE`/`DELETE`/`ALTER`/migration executed or proposed, every
table and column name read from the shipped SQL text or the owner's dump; no reward value, group id, schedule
date or table invented. No credential or account identifier was read, computed, hashed or recorded — checks
F05/F06 verify 0 fields carry the catch-all's `user:` marker across all 42 subjects and that every
`csv_name_at_wire` is an opcode name or `?`, never free text; log reads were piped through the redaction
filter. No client automated, no account entered, no server instance started, `ProtocolCaptureFullBody` left
false and redaction left fail-closed (schema v4 unchanged). No runtime setting changed, so there is nothing to
roll back. `tools/run_increment22_mutation_controls.sh` not run, at the owner's standing instruction.

**Next executable increment.** The independent, permission-free work left is **`CAPTURE-1`** (task #201): a
per-(direction, opcode) row budget in the dump instrument so bodies survive a session — the only change that
can retire `BODY-1`, and therefore the only one that can move 14.2 above level 4 without an owner session.
Task 14.5 (Events) is *next in order* but §2 gates it on the four above being "resolved **and tested**", and
none of the four has level-6 evidence, so 14.5 starts with source investigation only. On the owner's side of
the line: `LIVE-1` — four written procedures (§12 of each of 14.1, 14.2, 14.4 and the Lobby walk), all needing
a boot of the 03:43 binaries; `ATT-1` / `ATT-2` — the reward schedule file and current-dated rows; `REDACT-1`;
`T13-22`; and `INI-1`.

## Task 14.6 — live-findings stabilization, wardrobe reply routing, and Shu diagnosis (2026-11-15–16)

**Objective and governing instruction.** Reconcile the owner's live findings with the retained source and
captures, repair only evidence-backed independent defects, and investigate Shu without bypassing collisions.
This increment follows the 2026-11-15 *FULL LEGACY SYSTEM RECOVERY* document (`b0f36895261f0bbb`), whose
section numbers differ from the 2026-11-14 instruction (`ab98c45b1d6e7dc9`). The older entries above remain
historical records, not descriptions of today's deployment. Task 14.5 Events remains **NOT STARTED — BLOCKED**;
a Shu routing decision alone cannot satisfy all prerequisites or substitute for testing.

**Production change — commit `5a8bc0d`.** `BroadTestMappingSet.DemandedTxPairs` gains exactly one existing manifest pair:
logical **1408 → client wire 716**, `eServer_ITEM_ONOFF_ACK`. Six register rows and twelve retained frames
show the reply leaving untranslated on 1408; none arrived on the client-named wire 716. The demand displaces
`TX 716→217` (`eServer_GET_SERVER_TIME_REQ`), whose outbound logical and wire sides have zero observations
in the measured register/dump. That is a measured absence, not proof that the rival can never be used.
The table remains **RX 470 / TX 470**, exclusions **165 / 164**; demands move from RX 3 / TX 6 to **RX 3 / TX 7**.
The owner's authorization record stays **RX 5 / TX 3**, and the request side `RX 118→1956` is unchanged.
No handler, serializer, opcode constant, database procedure, or runtime setting changes in this increment.

**Instrument and measurements.** `tools/gen_task14_live_findings_census.js` adds a separate 158-row evidence
snapshot, `reports/Task14/evidence/Task14_live_findings_census.tsv` (`a886173f7cd1`), over **4,804 register rows /
34 connections / 106,196 retained frames**. Demand rows come from the shipped walk rather than a copied list;
TX lookups use the raw wire side of the register. `tools/explain_broad_mapping_walk.js` exposes `walkWith()`
for source-change mirrors without changing the production resolver. The register is first-seen, not a traffic
counter: its newest tuple is not the end of the session. Of the retained frames, 43 are body-less truncated
login/handshake rows; the other 106,153 contain complete bodies.

- **A1 shop enforcement:** 55 replies comprise **50 successes and 5 refusals** — 3 reason 37 on sell number
  40644, 2 reason 4 on 40673/40674. Of the 55 requests, 54 have shopKind 4020 and one has 4012 (sell number 0);
  the latter is not evidence about the renewal-shop limit. The handler remaps the item identifier for 4020,
  not the shop kind itself. Enforcement runs; missing live limit rows remain **LIKELY**, not proved by
  the starter dump (`SHOP-LIMIT-1`). The earlier draft's 52-success count incorrectly included two refusals.
- **A2 counter:** 53 buy-count replies carry the same zero payload. The serializer discards loaded counts;
  the R187237 record layout is unknown, so no layout was invented (`SHOP-LIMIT-2`).
- **B1 unequip / C2 repair:** the stored text writes `tblAvatarUser` only while inventory reads that table
  and `tblAvatarUserCharacter`. The scope mismatch is confirmed in source; per-item table provenance is not
  present on the wire. A repair needs an evidence-backed database proposal and owner approval (`DB-1`).
- **B2 reply routing:** repaired by the single demand above, without claiming that persistence is fixed.
- **C1 unusable equipment:** all 24 measured `usp_item_On` failures temporally match item 58018; the branch
  predicts 28 requests minus 4 first-per-connection swallows = 24 failures. The other three toggled items
  have no matched failures. Two decoded item grants have future expiry, which does not disprove the owner's
  report for other items or establish what the UI drew.
- **F1 check-in:** the two retained pre-repair sessions asked 22,377 and 21,553 times on 1615, answered on 197.
  The three sessions on the 03:43 build each asked once and received one mapped answer on 1731. The retry
  storm is absent in those later sessions; reward correctness and client rendering remain unverified, with
  `ATT-1`/`ATT-2` still open. The missing-schedule refusal is observed in the retained error log.

**Shu result.** Both manifest projections exist but are excluded. Three register connections carry inbound
1979 untranslated; thirty carry outbound 850 untranslated. Only two inbound bodies survive (inner 15 on one
connection); they are followed by channel-info answers, not Shu answers. Renumbering the channel-info logical
1979 to a free internal value 1961 in the mirror yields **471 / 471** kept pairs with Shu retained and no new
demand; control 815 exposes a collision. **Not applied.** Thirteen inbound inner cases, eighteen serializers,
twenty-five stored procedures and fourteen tables were inspected as source/text. The fourteen criteria remain
5 UNKNOWN / 4 BLOCKED / 1 FAIL / 2 limited PASS / 1 SOURCE-ONLY / 1 CONFIRMED-as-not-satisfied. Three existing
fake-success sites and write-on-login behavior remain documented hazards. No Shu-specific behavior suite or
live verification exists; Shu is **BLOCKED — Owner Decision**, not recovered.

**Tests and build.** The historical 2026-11-15 22:45 sweep records **42 runners: 35 PASS / 5 FAIL / 2 SKIPPED**.
Three failures protect dormant/pre-Increment-25 evidence; two are the shop/lobby step-0 corpus guards, because
their pinned 4,226-row evidence differs from the 4,804-row register. Those guards remain red; old evidence is
not re-pinned to obtain green. Inventory passes **72 checks** end to end; the direct compiled-source shop and
lobby suites pass **117 / 105**, separately from their failing full runners. Three existing demand-count
assertions change and three inventory assertions are added (pair present, rival absent, request unchanged).
`run_increment22_mutation_controls.sh` is **SKIPPED at the owner's standing instruction**, never re-run for
this delivery. The historical Release build log records **0 errors / 123 warnings**, AgentServer output at
2026-11-15 **22:18:55 Thailand**. The new B2 pair stops at §11 **rung 4**, not 5 or 6; the older 03:43 boots do
not verify a pair they did not contain. Nothing is claimed Live Client Verified. The 2026-11-16 delivery
recheck reproduced **72 / 117 / 105 PASS**, with logs under `%TEMP%/task14_6_delivery_tIBpaI/`; the census
regenerated there matches after ignoring only `generated=`. Its preserved SHA-256 is
`a886173f7cd1eaaa3dd3e252c8ebc644167781e6597c89054f786689700d3f4d`.

**Citation retraction.** Stabilization §1 items 5–6 withdraw this increment's first citation correction:
three older citations were valid in the 2026-11-14 task, but were incorrectly checked against the differently
numbered 2026-11-15 task. Both instructions are now identified by date and digest. The earlier committed
recovery reports were not rewritten. The progress document also distinguishes compiled defaults
(`ProtocolCaptureFullBody=false`) from the deployed override (`true`); this increment did not enable it.

**Delivery and safety.** Production/tools/tests and reports/new evidence are separate commits, with no push.
The sweep-regenerated `reports/Task12/Task13/Task13_Increment25_Validation.md` differs only in its tree/status
provenance and is left unstaged rather than rewriting earlier evidence. Pre-existing untracked Task12 reports,
`csv/R187506/`, and `md/` remain excluded, as do binaries, raw captures, settings and database files. The starter
SQL was read as text only; no database connection or mutating statement was executed. No client was automated,
no account entered, no server started, and no redaction or capture setting changed. The delivery review finds
three `trailing whitespace` diagnostics: generator line 17 and generated census lines 119–120. They are
reported, not hand-edited out of the evidence. Git also warns on four C# files: `LF will be replaced by CRLF
the next time Git touches it`; no mass conversion was performed. Thus `git diff --check` is not claimed clean.
All 77 checked absolute report links resolve within their target files; a heuristic scan of the ten
production/test/report/evidence candidates found no account markers, private keys, or credential assignments.

**Next executable increment.** `CAPTURE-1` (#201) remains independent instrumentation work; the separate
corpus-refresh task must preserve the pinned historical artifacts. `LIVE-1`, `SHOP-LIMIT-1/2`, `DB-1`, `SHU-1`,
`ATT-1/2`, `REDACT-1`, and `INI-1` retain their owner/data gates. Events does not begin while those required
system prerequisites remain unresolved or untested.

## Task 14.7 — Shu recovery implementation, the 1811 re-anchor, and runtime measurement (2026-11-16–18)

**Objective and governing instruction.** The owner asked for implementation, not another source audit:
"ไม่ใช่เพียงตรวจสอบ Source หรือจัดทำรายงาน แต่ต้องพยายามหาวิธีแก้ไขและ Implement ให้ครบทุกส่วนที่มีหลักฐานรองรับ".
Every inherited 14.6 number was re-measured against the current register and dump before use, and no option was
chosen because it made a resolver count look better. Task 14.5 Events remains **NOT STARTED — BLOCKED**.
**Commit state.** This entry's production and instrument files are delivered by **`f928261`** (the Task 14.7/14.8
production-and-tools commit, whose parent is `3e50f1c`); its reports and new evidence are delivered by the reports
commit that follows it. Nothing was pushed, and no earlier commit was amended.

**Production change 1 — the collision, resolved by re-anchoring rather than by demanding.** The client assigns
**1811** to CHANNEL_INFO_REQ ([csv/trgame_unpacked_opcode.csv:1800](file:///D:/TRTH_SERVER_20261028-main/csv/trgame_unpacked_opcode.csv#L1800))
and **1979** to SHU_PROTOCOL (csv:1965). It was the *agent-side* Channel Info logical 1979 that made the two paths
collide, so that row was re-anchored to its native number:
[R187237OpcodeTable.cs:608](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/R187237OpcodeTable.cs#L608)
is now `Entry("eServer_CHANNEL_INFO_REQ", 1811, 1811)` — an identity, which the walk skips — and that frees RX key
1979 for the existing Shu row `(1979, 850)` at
[R187237OpcodeTable.cs:656](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/R187237OpcodeTable.cs#L656).
Constants moved with it in [Opcodes.cs:435-436](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/Opcodes.cs#L435)
and the matching RoomServer enum copy. The shipped walk now keeps `RX 1979→850` and `TX 850→1979`: **RX 470 kept /
164 excluded, TX 470 kept / 163 excluded**. Four rival choices were compiled and compared, not argued — legacy 1979
(reproduces both refusals), a free internal 1961 (same reachability, 471/471, but an unnecessary alias), collision
control 815 (loses Channel Info TX), and demand-and-evict (displaces a live pair). **The 471/471 route was rejected
because it privileges the count over the actual paths**, which is the owner's standing prohibition. No Shu demand
was seeded, no guard bypassed. **Authorization is untouched**: `ARMED_APPROVED` remains RX 5 / TX 3 / permitted 8,
gates on/on; broad demands remain RX 3 / TX 7; Shu is reachable only while the existing broad-table and direction
gates enable it.

**Production change 2 — fake-success and fake-selection sites repaired where evidence fixed the truth.** Nine
production files changed: character blocks no longer depend on a non-empty item list and the serializer no longer
rewrites a character to state 1; the stored name goes through the existing CP874 length-prefixed writer
([ShuWire.cs](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Packet.Send/ShuWire.cs)); zero statuses
stay zero instead of a fabricated `{240,100,1000}`; MP uses a non-negative clamp shared by
[ShuSystemHandle.cs](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Packet/ShuSystemHandle.cs),
[LoginUserInfo.cs](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Packet.Send/LoginUserInfo.cs) and
[LoginTrafficManager.cs](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Holders/LoginTrafficManager.cs)
rather than a 20 ceiling the shipped SQL position 2002 never supported; list-triggered and forced-selection UPDATEs
and the fallback-to-first-owned selection are gone; hatch grants no success-shaped reply after an absent character
row and recreates no egg; the empty manager-action and exception-path avatar stubs are gone; status arrays index by
`statusType` not reader order
([UserShuInfo.cs](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Shu/UserShuInfo.cs));
descriptor and hatch pair counts are bounded by remaining bytes. Measure of the write removal: `git show HEAD` on
`ShuSystemHandle.cs` has **3** UPDATE statements, the working file **0**, and `412799` goes from 2 occurrences to 0.

**Production change 3 — one defect the live data proved.** The Shu nested switch had no `default:` arm, so an
unarmed inner number was read, rewound and dropped silently — which is why the server log showed nothing while the
client waited. A `default:` arm now logs the inner number, remaining byte count, redacted account and buffer length
and **constructs no reply** ([ClientConnection.cs:1051-1053](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Network.Connection/ClientConnection.cs#L1051));
the house precedent is the farm and guild nested switches. Deleting that arm from a scratch copy fails the suite
(exit 5), so the new checks are proven to bite.

**Runtime measurement on the owner's 11-16/11-17 sessions.** The register is now **6,617 rows / 44 connections**
(sha256 prefix `7d01cd4be531`) over **25,402 retained dump frames**, of which only 10 connections keep bodies.
`C->S 1979→850 map=yes` and `S->C 1979→850 map=yes` are each recorded on **9 connections**, 09:47:16Z → 19:43:04Z —
the level 14.6 never reached, and now the routing's verdict. Against the same corpus **37 of 49** captured Shu
requests are followed by no S->C frame on that wire within one second (12 are). Channel Info is not collateral:
`S->C 693→2055 map=yes` survives with **8 rows corpus-wide, 3 of them after the change**. The wardrobe reply demand
is likewise observed — `TX 1408→716` on **5 connections**, all of them the demand's own answer. **Inner 22 and 23
cannot be named** (24 frames / 4 connections at 11 bytes; 13 / 3 at 12 bytes): `eShuProtocol.cs` declares 1..20,
neither CSV carries a Shu sub-opcode table, the 44 MB reference dump has no Shu inner above 20, and no packet class
writes 22 or 23. They are left UNKNOWN. **Shu's routing is closed; Shu is not** — criteria 1–11 still carry a
`LIVE UNKNOWN`, `SOURCE-ONLY` or `NOT SATISFIED` verdict, and criterion 11 fails because the DB side is untouched:
[Task14_7_Shu_Database_Proposal.md](file:///D:/TRTH_SERVER_20261028-main/reports/Task14/Task14_7_Shu_Database_Proposal.md)
carries **P1–P10, NOT EXECUTED — awaiting Owner Approval**, headed by `buyItem` ignoring
`usp_subtractByType`'s insufficient-funds return before `giveItem`. No DB connection was opened and no statement
executed.

**Reassessed sibling tracks.** Shop: the census re-rendered to **77 paired request/ACK exchanges over 43 sell
numbers — 63 with no failure code, 9 refused reason 37, 5 reason 4**; enforcement runs and the missing live monthly
limit rows stay `SHOP-LIMIT-1`. Wardrobe persistence stays `DB-1`. Farm: the measured collision refusal is
unchanged — 14.7 moved keys 1979 and 1811, neither of which is 1192, 1614 or 1122 — and 34 of the 44 connections
still translate today's pairs; the client's two park numbers have no server-side counterpart. Daily: shipped to the
limit the data allows, `ATT-1`/`ATT-2` still owner-supplied.

**Tests, sweep and build.** New suite [tools/run_task14_7_acceptance.js](file:///D:/TRTH_SERVER_20261028-main/tools/run_task14_7_acceptance.js)
plus a `.sh` runner so it joins the sweep glob instead of being disclosed in prose: **252 stage checks** — five
scenarios × 30 routing checks, extracted dispatch 29, data truth 23, fabrication/source gates 37, census instrument
13 — exit 0. Delivery sweep finished 2026-11-18 **00:26 Thailand**, **43 runner verdicts: 38 PASS / 3 FAIL /
2 SKIPPED** (the three reds are historical guards that refuse to re-pin dormant/armed-state records; one skipped is
`run_increment22_mutation_controls.sh`, **SKIPPED at the owner's standing instruction, never re-run, never reported
PASS**; the other is the sweep's self-recursion guard). Pins were re-derived to current source, never widened: the
two corpus-guard failures from 14.6 are green after generator-based current-corpus regeneration, and the committed
158-row 14.6 census is preserved unmodified — the post-14.7 census is a **new** file. Release rebuilt 2026-11-17
**22:54:26 Thailand**, exit 0, 0 errors / 123 legacy warnings, AgentServer **1,680,896** bytes
([transcript](file:///C:/Users/PC/AppData/Local/Temp/release_rebuild_147b.log)); `tasklist` shows no server process,
so **the 22:54 binaries have never been booted** and the runtime facts above are observations of the 15:08:55 set.
An earlier 22:10 attempt failed with four MSB3822 resource errors on RoomServer.csproj and is reported, not hidden.
No commit, push, production database write or client automation was performed, and no old report or evidence file was
edited to obtain green.

**Next executable increment.** `SHU-DB` (the P1–P10 approval, with migration order and rollback),
`SHU-INNER-22-23` (one reference-client capture or the client's own enum — not a guess), the owner's first boot of
the 22:54 binaries, and `CAPTURE-1` (#201) can proceed independently, but clearing one does not open 14.5: all
required prerequisites must be resolved **and** tested.

## Task 14.8 — the Inventory / Item / Equipment / Avatar checkpoint: four answer routes, four measured refusals, one new defect (2026-11-18)

**Objective and governing instruction.** The Owner's 2026-11-18 directive reorganized the priorities and told the
team to keep developing: "Create the register and proceed with actual development of the next eligible system",
and "Do not mark any system complete based only on source inspection or a successful build." PART 1 is
[`Deferred_Work_Register.md`](file:///D:/TRTH_SERVER_20261028-main/reports/Development_Priority/Deferred_Work_Register.md)
(DW-001…DW-024, statuses only `DEFERRED / SKIPPED / PERMANENTLY EXCLUDED / BLOCKED / COMPLETED`, entries never
deleted) and [`Development_Priority_Roadmap.md`](file:///D:/TRTH_SERVER_20261028-main/reports/Development_Priority/Development_Priority_Roadmap.md);
PART 2 put the active system at step 2, Inventory / Item / Equipment / Avatar, because it had never passed an
Owner Checkpoint (Shop is step 4 and Shu step 3, deferred). Shu was deferred, **not deleted**: its 14.7 behavior is untouched by this increment, and the
Shop intermittent-purchase report stays DW-009 for step 4 rather than being guessed at here.

**Production change — commit `f928261`, one file.** `DemandedRxPairs` gains `1648 → 351`
([BroadTestMappingSet.cs:116](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/BroadTestMappingSet.cs#L116))
and `DemandedTxPairs` gains `676 → 1685`
([:213](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/BroadTestMappingSet.cs#L213)),
`221 → 737` ([:230](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/BroadTestMappingSet.cs#L230))
and `140 → 1332` ([:246](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/BroadTestMappingSet.cs#L246)).
Each is an existing manifest pair that the shipped walk had been *excluding*, taken the way 14.1/14.2/14.6 took
theirs: the register shows the answer leaving on a number this client names for another system (cube-open as
`eServer_RESET_NOTIFY` on 676, bookmark as a Room eat-item on 221 across **35** connections, EXP as a TalesKnight
unit on 140 across **35**, and the trade request arriving as `STORAGE_GIFT_ITEM_ACK` on 7 connections), and the
rival it evicts has **0** observations on the side that would let it fire. Nothing else moved: no handler, no
serializer, no packet layout, no opcode constant, no stored procedure, no table, no row, no reward, and the
Owner's authorization record is still exactly **RX 5 / TX 3 / permitted 8** with `approved RX/TX displaced by
broad = 0` measured out of the built binary by `tools/post_build_gate_probe.ps1`. The walk's populations after the
four: `RX kept=470 excluded=164 (dupKey=8 chain=164) demanded-seeded=4`, `TX kept=471 excluded=162 (dupKey=13
chain=162) demanded-seeded=10` — TX keeps one more pair than it drops, because three of its rivals were already
chain-vetoed shapes rather than live keeps.

**What was refused, and refused by measurement.** `DW-019` warehouse list: the client's own wire is 2040, but
`TX 993 → 2040` evicts `TX 200 → 993`, a notify pair with a live mapped observation — replayed, not argued.
`DW-020` durability: `C->S 166` is traffic on **35** connections and has **no** manifest row, no `eServer` value
and no handler, so there is nothing to demand. `DW-021` `USE_ITEM_EX` / `STORAGE_USER_INFO` name no opcode here
and have 0 rows ever. `F6` item move / sort / expand closes as **measured absence**. `DW-022` trade *completion* is
routed but its write path runs through `usp_exchangeSystem_Exchange` with the database READ-ONLY. Each refusal is
re-measured by step 0b of `tools/run_task14_8_acceptance.sh`, so a refusal cannot quietly become a claim.

**One new defect, found by the sweep and not by the Owner.** increment-8 **T12** went red on
`S->C|256 gained logical 256`: `eServer_STAT_SYSTEM_PAY_PAGE_RESULT_ACK` passes through untranslated onto the
notice wire, and demanding its own wire (`TX 256 → 794`) evicts the **live** `TX 1035 → 256` `NOTICE_MSG_ACK`
route (2 rows / 2 connections `map=yes`). It is Shop's scope, so it was registered as **DW-024** with its measured
eviction cost rather than fixed here, and T12 gained a fourth, provably narrower attribution — a frame the shipped
table cannot translate at all — instead of a relaxed expectation. `Tx.Resolve(256)=256` and `Tx.Resolve(1035)=256`
are pinned in the case so the attribution dies if the underlying defect is ever repaired without re-arguing it.

**Instrument repairs this increment owed.** Three runners compared censuses **byte-for-byte** against a register
that is a live corpus, which is impossible while the Owner tests: `tools/check_census_reproduction.js` now compares
them **as claims** (every row's kind / subject / note exact, measured counts append-only, a subject recorded at
zero still zero). And two concurrent sweep instances wrote the same `${TEMP}/task14_1_final_sweep.log`, producing
a contaminated 54/9/3 tally — the sweep is now run as one serial instance and the clean 39/3/2 was re-measured
that way, with the suspect runners re-run individually.

**Verification.** Sweep: **39 PASS / 3 FAIL / 2 SKIPPED** — the three FAILs are DW-016's historical corpus guards
(`inc22` scratch dry-run, `inc24` scratch dry-run, `inc24` validation), disclosed and explained, not re-pinned or
silenced; the two SKIPPED are `run_increment22_mutation_controls.sh` (never run, at the Owner's standing
instruction) and the sweep's own recursion guard. This system's suites: 14.8 **71 checks**, 14.1 **72**, 14.2
**117**, 14.3/4 **105**, 14.7 **252**, increment-8 regression **16/16**, all exit 0. Release rebuild 2026-11-18
**03:29 Thailand** ([transcript](file:///C:/Users/PC/AppData/Local/Temp/build_148.log)), 0 `: error` / 123 `:
warning`, `bin/AgentServer.exe` 1,680,896 B and `bin/RoomServer.exe` 764,928 B, `bin/settings.ini` untouched at
2,654 B / 2026-11-14 22:26. **No server was started and these binaries have never run.** The register now measures
**6,818 rows / 45 connections**, newest frame 2026-11-17T20:01:45.209Z — before the build — and the four new
routes have **0 rows anywhere**: no `S->C` row on 1685, 737 or 1332, no `C->S` row with logical 351. So the
evidence level is **4 (Release build) + Resolver-Verified + compile-proved routing**, and Level 5 is *not* claimed
for these four pairs; the deliverable is §5 of the priority roadmap, the 10-item Owner Checkpoint, and a
non-response is never read as `PASS` ("ห้ามตีความการไม่ตอบกลับว่าเป็น PASS").

**Superseded an hour later, by the Owner's own hand, and kept here as written.** Every sentence above about "these
binaries" describes the **03:29** build at the moment it was delivered. The Owner then booted exactly that build at
04:19:52 (connection `34e75466-000001`), which makes the Level 5 denial above false and the four-route 0-row claim
true only for `RX 1648 → 351` — the frames, counts and what each route now reads back are in the 14.8-B entry's
"Boot 1", and the register has since grown to 7,205 rows / 47 connections.

**Next executable increment.** The Owner's answer to the checkpoint (`PASS` / `BUG` / `WAIT` / `SKIP`) and the boot
of the 03:29 binaries; then roadmap step 4 (Shop) with **DW-008**, **DW-009** and **DW-024** attached. Task 14.5
Events stays NOT STARTED — BLOCKED behind `SHU-DB`, and `CAPTURE-1` (#201) still limits capture bodies to 256 bytes.

## Task 14.8-B — the Owner's live answer: two BUGs, five source files, one fifth demand (2026-11-18)

**Objective and governing instruction.** The Owner booted the checkpoint above and came back with measured results
for all eleven scoped functions: **6 `PASS`** (cube **Receive**, costume bookmark, experience/level, bag, item
detail, avatar appearance), **2 `BUG`** — cube **Store** ("กดเก็บแล้วไอเทมหาย ไม่เข้า Storage และไม่เข้า Inventory")
and **Equip/Unequip** ("ปัญหาเดิมในหมวด Avatar ตัวละครและ Costume") — and Trade **NOT APPLICABLE**. The directive's
governing rules for this round were explicit: the `PASS` list keeps its behaviour and must not be touched for
convenience ("ห้ามทำ Regression เพื่อแก้ BUG อีกสองรายการ"), no second server instance while one runs, no client
edit, the database stays READ-ONLY, the resolver guard stays unbypassed, no fail-closed weakening, no displaced
active mapping without evidence, and no acceptance standard lowered to manufacture a `PASS`. PART 2 also corrected a
premise this log and the register had carried: **this product has no player-to-player trade at all** — the only
trade is Random Trade with the Server, which the Owner classifies as Database-related work — so no P2P system was
built, no second player was waited on, and no trade response is a condition of closing 14.8.

**Production change — five files, 92 insertions / 20 deletions.** BUG-1 had two independent halves. *Routing*:
the storage list the client polls after every store left on wire 993 with `map=no` on **36 rows across 36 of the 46
connections** (13,222 dump frames) while the client's own number **2040** had **0 rows in either direction**, so
`TX 993 → 2040` was demanded
([BroadTestMappingSet.cs:277](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/BroadTestMappingSet.cs#L277))
— the fifth demand, and the first in this campaign whose displaced rival is **live** rather than silent: `TX 200 →
993` has 1 `map=yes` row in 7,017. That cost is measured by `tools/explain_broad_mapping_walk.js` (kept 471→471,
excluded 162→162, dupKey 13→14), named at the checkpoint by `LoginLobbyActivationRehearsal` **A02c3**, and
disclosed rather than buried; the section of §5 that refused it is left standing as what was believed when it was
written, and §6 records the measurement that reversed it. *Loss*: the store branch of `usp_itemcube_accept` calls
the cube-row delete (starter SQL:38412) and only then `SIGNAL`s `Invalid count` for a stack of anything but one
(38419-38423), with the delete's final `COMMIT` permanent at 21880 and no transaction around the two — so asking
the procedure costs the item and stores nothing. The handler now refuses that attempt *before* the call and answers
the identical `DB_ERROR` with the cube row intact
([CubeHandle.cs:102](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Packet/CubeHandle.cs#L102));
the guard is **preventive** — none of the four store attempts the Owner's booted binary recorded was stacked, and all
four were answered OK by the procedure — so it is not this BUG's cause;
the procedure itself is **DW-025, a proposal with impact and rollback that was NOT executed**. The third file for
this bug is `ShopHandle.cs`, whose warehouse gift reader produced **10,069 `Data is Null` lines** in the retained
Error logs; four `IsDBNull(GetOrdinal(...))` guards now read `itemNum` / `dateTime` / `sendNickname` / `memo` the
way the writer writes them ([ShopHandle.cs:960-963](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Packet/ShopHandle.cs#L960)),
which is `userstoragegiftitem`'s own NULL-ability at starter SQL:13046-13055, not a guessed default.

BUG-2 was two silence sites, both in source, neither an invented rule. (i)
`Handle_ItemOnOff` threw away the **first** equip request of every session for item 58018 behind a
`ChangedTalesBook` flag that no code in the tree ever read — the Owner's own burst proves it: 7 `C->S 118` requests
for 58018 in
[protocol_dump.tsv.1](file:///D:/TRTH_SERVER_20261028-main/bin/Logs/Agent/protocol_dump.tsv.1)
between 04:20:56.876 and 04:20:56.987 against 6 `usp_item_On` refusals in `Error/20261118_041952_Agent.log`. The
branch and the dead field are gone ([MyRoomHandle.cs:1298](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Packet/MyRoomHandle.cs#L1298),
`Account.cs` −2). (ii) A procedure refusal answered **nothing**, so a refusal was indistinguishable from a lost
packet and the client re-sent forever; it now answers `!bOnOff` — the state the item is really in, never the state
that was asked for
([:2139](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Packet/MyRoomHandle.cs#L2139)) —
and that is licensed only because every `SIGNAL` in `usp_item_On` (40500/40521/40526, transaction 40530, first
`tblAvatarUser` write 40532) and `usp_item_Off` (40452/40460/40465, only UPDATE 40469) sits **before** its
procedure's first write, so a refusal is a proven no-op. What was *not* claimed: that 58018 should equip. The
account holds no row for it in `tblAvatarUser` or `tblAvatarUserCharacter`, so the refusal is data (C1 / **DW-012**)
and unequip persistence stays DB-1 / **DW-007**. The in-room half of the refusal path stayed silent on purpose —
0 rows in the corpus show this client accepting an `ITEM_ONOFF_ACK` inside a Room — and that gap is **DW-026**
rather than a packet invented without evidence.

**What was refused this round.** Any DB mutation (DW-025): the database was never connected to, the starter SQL and
the logs were read as text only, so no `INSERT`/`UPDATE`/`DELETE`, no DDL and no procedure executed. Any new equip
or unequip rule (PART 4's "ยังไม่อนุญาตให้เดากติกา"). Any change to the six `PASS` functions: their routes and packets
were not re-routed, and **H05** pins that the in-room notify (:2118) and the lobby ACK (:2122) still carry `bOnOff`
with exactly 2 `eServer_ITEM_ONOFF_ACK` construction sites tree-wide. The DW-019 refusal in §5 was reversed only by
re-measurement, and the two refusals that did *not* change (F4 `USE_ITEM_EX` 0 rows, F8 durability `C->S 166` with
no manifest row / no `eServer` value / no handler) were re-measured and re-registered as DW-021 / DW-020.

**Documentation corrected against the Owner's facts, not rewritten.** `DW-022` changed status `BLOCKED` →
`DEFERRED` and was re-scoped to Random Trade with the Server; `DW-019` stopped being a refusal and became the
shipped route with its measured cost; `DW-012` gained the two removed code causes beside its remaining data fact;
**DW-025** and **DW-026** were opened as new rows; `DW-023` was re-pointed to this round's build and then narrowed
again by its own boot; the register populations moved from the stale 6,818 rows / 45 connections to **7,017 / 46**
and, after the Owner booted the checkpoint binary, to the measured **7,205 / 47** (newest frame
`2026-11-18T00:04:17.049Z`); **DW-027** was opened from that boot alone — it is invisible to every instrument this
increment owns, because it is the client's reaction to a correct answer; roadmap §1 rows 1 and 2
and §3 rows F3/F7/F9/F10/F11 were re-measured; roadmap §6 and §7 record the bug round and its ten-item checkpoint and
**§8 records both of the Owner's boots against it**, while §5 keeps the text it shipped.

**Verification.** `tools/run_task14_8_acceptance.sh` grew from 71 to **98 checks** and passes, its two new sections
being **G** (G01-G09: the guard's reachability, the same `DB_ERROR` the caller would have caught, 0 OK-literal
construction sites, the procedure's own line numbers, the non-atomicity, the storage table the client reads back,
the gift reader's 10,069 measured lines) and **H** (H01-H10: both silence sites, the refusal's proven no-op in each
procedure, `Rx.Resolve(118)=1956` / `Tx.Resolve(1408)=716` both `applied=True`, and the register's own silence — re-run
after the Owner's second boot it reads **20** connections sent `C->S 118` and **7 of them never received an
`ITEM_ONOFF_ACK` on either wire**, all seven being pre-fix sessions, while the retained error logs now hold
**16,385** `usp_item_On` refusals (84 before the Owner's 07:01 session, 16,301 inside it) and **0** from `usp_item_Off`). Full sweep, one serial instance finished **2026-11-18 08:08 Thailand** ([transcript](file:///C:/Users/PC/AppData/Local/Temp/task14_1_final_sweep_post_14_8B_20261118T080822.log), 487,406 B), 44 verdicts: **39 PASS /
3 FAIL / 2 SKIPPED** — the FAILs are DW-016's historical corpus guards, disclosed and not relaxed; the SKIPPED are
`run_increment22_mutation_controls.sh`, never run at the Owner's standing instruction, and the sweep's own recursion
guard. Two instances of the sweep had again been writing the same `${TEMP}/task14_1_final_sweep.log`, and because
`tools/run_tx_collision_proof.sh` compiles to the fixed path `${TEMP}/tx_collision_proof.exe`, one instance replaced
that file while the other was exec-ing it: the runner returned **exit 127** — an un-startable process, not a failed
check — inside a transcript carrying 69 `RESULT` lines for 44 runners. That transcript was discarded rather than
tallied, and the same runner is `RESULT PASS` in the serial instance cited above; the instrument lesson is the one
the 14.8-A entry already recorded, learned a second time — this sweep runs one instance at a time, and its
transcript is now preserved under its own filename. Other suites re-measured in the same sweep: 14.1 **72**, 14.2 **117**, 14.3/4 **105**, 14.7 **252**,
increment-11 **78**, increment-12 **119**, increment-13 **142**, increment-21 **78**, the TX collision proof **90/0**,
all exit 0. Release rebuild **2026-11-18 06:47 Thailand** ([transcript](file:///C:/Users/PC/AppData/Local/Temp/build_148b.log),
30,674 B): **0 `: error`**, **123 `: warning`** in the pre-existing categories, `bin/AgentServer.exe` 1,681,408 B
@ 06:47:11 and `bin/RoomServer.exe` 764,928 B @ 06:47:14, `bin/settings.ini` bit-identical at 2,654 B /
2026-11-14 22:26:56 / md5 `be50525094aa0923ebce33d1772905e8`. `tools/post_build_gate_probe.ps1` was extended so the
demand read-back is reproducible from the binary instead of a one-off transcript, and re-run against these
binaries: `RX 5 / TX 3` approvals intact, manifest 735 rows, broad 470 / 471 kept with 164 / 162 excluded,
**demands compiled in RX 4 / TX 11 and resolving as shipped RX 4/4 / TX 11/11** including `Tx.Resolve(993)=2040`,
`approved RX/TX displaced by broad = 0`, and over 754 distinct enum values **0 identity violations in both
directions**. `EnableBroadSystemMappings` still defaults to `False` in compiled state. **This increment started no
server** — `tasklist` shows no `AgentServer.exe` / `RoomServer.exe`, and none is running as this entry is written.
What *did* run is the Owner's own two boots, and they are the difference between this round being compile-verified
and being measured.

**Boot 1 — the 03:29 binary** (the previous build of this round, before the fifth demand): [Error/20261118_041952_Agent.log](file:///D:/TRTH_SERVER_20261028-main/bin/Logs/Agent/Error/20261118_041952_Agent.log),
connection `34e75466-000001`, 199 register rows between 21:20:50.197Z and 21:31:32.732Z (= 04:20:50 → 04:31:32
Thailand). In it
`S->C 676→1685`, `737→221` and `1332→140` are each **1 row / 1 connection `map=yes`**, the equip answer
`S->C 1408→716` is `map=yes` on **6** connections, and the store chain `C->S 271→890` / `S->C 1815→522` is
`map=yes` **4 / 4** with all three store attempts (cube indexes 21, 21, 22 with `accept1 = 0`) answered result `0` =
`eCUBE_ACCEPT_RESULT_OK`, each followed within ~20 ms by a storage-list frame one 24-byte row longer
(38 → 62 → 86 → 110 B, count field 1 → 2 → 3 → 4). `TX 993 → 2040` and `RX 1648 → 351` carry **0** rows in this
session because neither shipped in the binary that was booted. That measurement is why BUG-1's root cause is stated
as routing rather than loss, and why the `CubeHandle` guard and **DW-025** are recorded as **preventive**.

**Boot 2 — the 06:47 checkpoint binary itself**, 07:00:10 Thailand
([Error/20261118_070010_Agent.log](file:///D:/TRTH_SERVER_20261028-main/bin/Logs/Agent/Error/20261118_070010_Agent.log)),
connection `676cbb79-000001`, 188 rows from 07:01:44.428 to 07:04:17.049; the register stands at
**7,205 rows / 47 connections**, newest frame `2026-11-18T00:04:17.049Z`. Three of this round's repairs answer in
it, and one of them answers too well:

- **The routed list is live.** 6 storage-list requests, **6** answers on `S->C raw 2040 logical 993 map=yes`
  (110 B = 4 rows, 07:01:54.449), and **0** frames left on `993 map=no` — where boot 1 put **all 13,115** of its
  answers. The 4 rows stored the night before are still there and now readable.
- **The gift reader is fixed.** `usp_storage_getGiftList … Data is Null` went **9,262 lines → 0** between the two
  logs, and the gift page returns a real 48-byte row.
- **The equip silence is dead, and DW-027 takes its place.** **16,301 `C->S 118→1956` requests for item 58018
  and 16,301 `S->C 716` answers, 0 unanswered**, in 142 s, every one refused by `usp_item_On`. Boot 1, same account
  and the same item (`A2-E2-00-00` in all 16,301 bodies of boot 2), sent **7 requests for 58018 and got 0 answers**,
  then stopped; the single answer that session recorded belongs to item 61231, which the procedure accepted.
  Silence ended the conversation, a truthful refusal makes it unbounded. Each loop iteration costs a
  stored-procedure call and an error-log line (14,279,676 B of log in 2.5 min). Nothing was throttled — a
  repeat-suppression rule is exactly the invented equip rule PART 4 forbids — so **DW-027 is registered as an Owner
  decision with three options**, not as a fix.
- Not exercised on this binary: a **store** (the four cube frames above belong to boot 1), the in-room equip path
  (**DW-026**), and the six `PASS` screens, which is what §7 item 9 asks the Owner to re-check.

The evidence level is therefore **4 (Release build) + Resolver-Verified + Offline-Automated, with Level 5 (Server
Startup) frames for *both* of this round's builds** — and Level 5 is a measurement of what the server sent, never a
verdict on what the client showed. Level 6 (`Live Client Verified`) belongs to the Owner alone.

**Next executable increment.** Roadmap **§7** is the ten-item checkpoint for this round; it stops there and waits
for `PASS` (→ roadmap step 4, Shop, with DW-008 / DW-009 / DW-024 attached), `BUG` (→ stay in 14.8), `WAIT` or an
explicit `SKIP`. Shop is not started before that answer ("ห้ามเริ่ม Shop จนกว่า Task 14.8 จะผ่าน Owner Checkpoint
หรือได้รับคำสั่ง SKIP"), a non-response is not read as `PASS`, and Task 14.5 Events stays NOT STARTED behind
`SHU-DB` while `CAPTURE-1` (#201) still caps capture bodies at 256 bytes.
