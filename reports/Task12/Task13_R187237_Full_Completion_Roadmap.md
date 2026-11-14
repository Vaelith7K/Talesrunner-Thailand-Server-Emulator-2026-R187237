# Task 13 — R187237 Full Completion Roadmap

**Active client:** R187237 only. **Deferred client:** R187506 — FROZEN, untouched by this campaign.
**Task 13 starting baseline (given in the brief):** `b1555f1` — *Task 12 Increment 9K: R187506 intake verification and operator runbook*.
**Baseline this roadmap actually starts from:** `8647d4d` — *Task 12: deliver the R187237 completion-track restoration report*, the one commit after `b1555f1`. `git log --oneline b1555f1..8647d4d` returns exactly that one commit, and no implementation exists between them, so nothing performed after the Restoration Report had to be preserved.
**Reference report:** `reports/Task12/Task12_R187237_Completion_Restoration_Report.md` (its §6 blocker ids BLK-1…BLK-13 are reused verbatim below).
**Companion:** `reports/Task12/Task13_R187237_Implementation_Log.md` (what was actually done, increment by increment).

This document is a plan, not a status report. Status lives in the implementation log.

---

## 1. How to read this roadmap

Two independent axes decide whether an increment can be executed. They are deliberately not merged,
because conflating them is how this campaign previously spent increments re-auditing work it could
have been shipping:

| Class | Meaning | Who can unblock |
|---|---|---|
| **READY** | Every fact needed to write the code is already in this repository. An agent can implement, test and commit it now. | nobody — it is not blocked |
| **EVIDENCE-BLOCKED** | The code is trivial; the *correct value* is not knowable from this tree. Needs a new capture, or a client-side extraction nobody has authorized. | capture owner (runbook scenarios exist) |
| **OWNER-BLOCKED** | Both the code and the evidence exist; the decision is a policy choice with production consequences. | the owner, explicitly |
| **RUNTIME-BLOCKED** | Cannot be settled without running the real client against the server. No offline work can substitute. | owner authorization for a live test |

A mapping only leaves OWNER-BLOCKED when its 12-step governance record (TASK 13 PART 4) is complete,
which in turn usually requires it to leave EVIDENCE-BLOCKED first.

**Standing rule carried forward from Task 12:** when mapping approval is blocked, work moves to a
READY item instead of stopping or re-auditing. That is what makes this a campaign and not a queue.

---

## 2. The gate chain (why "translation is off" is four separate facts)

Nothing in this campaign activates a mapping by editing one place. An R187237 RX number reaches a
handler only if **all** of these hold; each is measured, and the Increment 10 suite turns each into
an assertion that goes red if any one drifts by accident.

**Increment 24 armed this chain under the owner's limited Lobby authorization, so the four `shipped:`
claims this section carried through Increments 10–23 are now the pre-activation state. The armed reading
is below, and two of the four sentences were wrong even while they were true in practice.**

1. `R187237OpcodeTable.ApprovedRxEntries` / `ApprovedTxEntries` contain the pair — **armed: RX 4 pairs
   (`AgentServer/AgentServer.Structuring.Opcode/R187237OpcodeTable.cs:770`) and TX 2 pairs (`:777`)**;
   dormant it was two empty initializers.
2. `Conf.EnableRxTranslation` / `EnableTxTranslation` are true — **armed: both `true`
   (`AgentServer/AgentServer/Conf.cs:212`, `:223`)**, and the runtime ini that actually decides a boot
   carries `EnableRxTranslation=true` / `EnableTxTranslation=true` (`bin/settings.ini:40`, `:41`).
   The sentence this replaces — "a settings.ini with no key means the compiled default stands" — **is
   the wrong way round**: `AgentServer/AgentServer/Form1.cs:646-649` assigns
   `ContainsKey(key) && Convert.ToBoolean(value)`, so an absent key *forces false*. While the source
   default was also false the error was harmless; post-activation it would have let the campaign report
   an armed boot that the ini did not deliver. `bin/settings.ini` is gitignored, so nothing in Git
   reproduces the agreement — pre-flight item 7 of `Task13_Increment24_LiveSession_Runbook.md` measures it.
3. The descriptor carries `ActivationPermission` — **armed: it is no longer a constant**, it is
   `IsOwnerApproved(direction, raw, logical)` (`AgentServer/AgentServer.Structuring.Opcode/LoginPathRegister.cs:37`)
   applied by both helpers (`:48`, `:53`), which names exactly the 4 RX and 2 TX pairs and grants the other
   22 rows nothing. Dormant it was `false` on all 28 rows.
4. `ProtocolProfile.Create` is fed those flags and the resolver is built from the approval lists
   (`AgentServer/AgentServer.Structuring.Opcode/ProtocolProfile.cs:31-33` → `OpcodeRxResolver.FromManifest`),
   and it is reached from production (`AgentServer/AgentServer.Network.Connection/ClientConnection.cs:98`).
   **The `ActivationFactory` call-site clause in the previous version of this list was a category error:
   the factory is a separate dormant mechanism (`ActivationFactory.cs:83`), not a link in the chain that
   Increment 24 armed.** Steps 1–3 are the owner/decision inputs; step 4 is code that already shipped.

An increment that changes exactly one of the four does not enable anything; it also does not *disable*
anything, which is why the pre-flight and post-flight checks matter more than the diff — which is what
`tools/approved_activation_set.js` now measures on every run.

---

## 3. Workstreams and their dependency edges

```
                      ┌──────────────────────────────────────────────┐
   OWNER-BLOCKED ─────│ W1  RX activation of LIVE_MSG 1761→1129      │──── EVIDENCE: none outstanding
                      └───────────────┬──────────────────────────────┘
                                      │ W1 decided (either way)
                    ┌─────────────────┴──────────────────┐
                    ▼                                    ▼
   ┌────────────────────────────┐        ┌──────────────────────────────────┐
   │ W2  session lifetime       │        │ W3  misdispatch hazard (BLK-4)   │
   │     BLK-2 — depends on W1   │        │     82 raw wires over cased       │
   └────────────────────────────┘        │     enums — depends on W1 for any │
                                         │     runtime relief                │
                                         └──────────────────────────────────┘

   READY (no dependency on any owner decision):
   ┌────────────────────────────────┐ ┌────────────────────────────────┐ ┌─────────────────────────────┐
   │ W4  numeric-basis correctness  │ │ W5  evidence-quality / doc     │ │ W6  operator-facing surface │
   │     of the dispatch shims      │ │     repair and citation hygiene│ │     titles, dead code, ini  │
   └────────────────────────────────┘ └────────────────────────────────┘ └─────────────────────────────┘

   EVIDENCE-BLOCKED (capture ladder, not code):
   ┌────────────────────────────────┐ ┌────────────────────────────────┐ ┌─────────────────────────────┐
   │ W7  TX ACK bodies (BLK-5/6)    │ │ W8  RX 1004→429 734 B body     │ │ W9  inner namespaces         │
   │     1555 / 71 / 815            │ │     (BLK-7)                    │ │     (BLK-8) + Room (BLK-9)   │
   └────────────────────────────────┘ └────────────────────────────────┘ └─────────────────────────────┘

   OWNER-BLOCKED semantics (must NOT be guessed):
   ┌────────────────────────────────┐ ┌────────────────────────────────┐
   │ W10 UDP_STATISTICS 2306/2045   │ │ W11 wire 14 direction (BLK-11) │
   │      (BLK-10, register Conflict)│ │                               │
   └────────────────────────────────┘ └────────────────────────────────┘
```

**Why W4 is the first thing after Increment 10.** The shims in the dispatcher's `default:` branch are
keyed on one numeric basis while being handed the other
(`AgentServer/AgentServer.Network.Connection/ClientConnection.cs:1823` passes `wire` into
`PackedAckMap.TrySendEmptyAck`, whose keys are all `(ushort)Opcodes.*` logical values;
`:1827` passes `num` into `LobbyUnhandledHandle.TryHandle`). Today that is invisible because
`wire == num` for every connection while `EnableRxTranslation=false`. It becomes a live defect the
moment any W1 decision turns the gate on. Fixing the basis is therefore **not** an activation, is
behaviour-neutral today and is a precondition for activating safely later — which is exactly the
shape of work this roadmap should be consuming while W1 waits for a decision.

---

## 4. Increment schedule

Each row is one commit pair at most (implementation, then report), per PART 6/PART 7.

| Inc | Workstream | Objective | Depends on | Class | Exit test |
|---|---|---|---|---|---|
| **10** | W1 + W2 + W3 analysis | Trace 1761 end to end; build the dormancy-preserving acceptance suite for the LIVE_MSG candidate; produce the owner decision packet; settle BLK-2 and the filter-only alternative | — | READY (no production source change is in scope) | `bash tools/run_increment10_acceptance.sh` green; mutation controls red; 20 inherited runners green |
| **11** | W4 | Make the `default:`-branch shims agree on one numeric basis without changing any observable behaviour while the gates are closed | 10 | READY — **delivered `424b4e5` + `bb8e045`** | new basis suite green + mutation controls red; every shipped `PackedEmptyAck`/shim call site proven identical under `wire == num`; 21 runners green — **met: 76 checks, 18 controls, Increment 10's 76+10 re-run, 20 inherited runners, Release 0 errors** |
| **12** | W6 + W5 | Operator-facing surface truth: window title still says the wrong client build (`AgentServer/AgentServer/Form1.cs:614-615`), `SocketTimeoutCheck()` is an empty method that is still called (`:607`, `:695-697`); plus any stale R186632 comment that has been used as evidence (e.g. `AgentServer/AgentServer.Packet/LobbyHandle.cs:183-188`, BLK-6) | 11 | READY — **delivered `a3c44db`** | build + suites green; no behavioural change provable by diff review; citation audit green — **met: 118 checks, 31/31 controls, 20 inherited runners, Release `-t:Rebuild` 0 errors / 123 pre-existing warnings, none on a changed line; the register found 30 further unverified wire claims and they became BLK-16 rather than silent edits** |
| **13** | W3 | Turn BLK-4's 82 misdispatch rows into a maintained hazard register (generated, not hand-typed) so an activation decision can be made per-number instead of globally | 10 | READY — **delivered `b5df8d7` + `46339ed` + `cdf6c3f`** | generator + acceptance suite; census reproducible from `Opcodes.cs` and the manifest — **met: 82 rows × 24 columns byte-identical to two fresh regenerations, 115 checks green against a second independently written implementation of the same classification, 31/31 mutation controls, **all 25 `tools/run_*.sh` green** (23 inherited + its own 2) after repairing the 9I control that had unlocked itself, Release 0 errors / 123 unchanged warnings, no shipped source touched** |
| **14** | W7 | Close TX bodies for 1555→71, 71, 815→377 **when** runbook scenarios S1/S3 land | owner capture | EVIDENCE-BLOCKED | intake classifies at CaptureConfirmed with `mapping_applied` recorded, then per-mapping governance |
| **15** | W8 | Reconcile the 734-byte `GAME_OPTION_SET_REQ` body from a full-body capture | owner capture | EVIDENCE-BLOCKED | field-by-field arithmetic reconciliation; `BodyStatus.BodyVerified` |
| **16** | W9 | Inner-namespace target tables (9 namespaces) and the Room envelope | owner-authorized extraction | EVIDENCE-BLOCKED | per-namespace tables with evidence refs; no speculative tables |
| **17** | W10/W11 | UDP_STATISTICS direction/semantics and wire 14 reclassification | owner ruling | OWNER-BLOCKED | register row leaves `Conflict`/unresolved with a cited reason |
| **18** | W1/W2 | Execute whichever way the owner decided LIVE_MSG, then measure the session-lifetime consequence | owner decision | OWNER-BLOCKED → RUNTIME-BLOCKED | authorized live client run; `LastPingTime` refresh observed in a v4 capture |
| **19** | W3 continued | Close the delegation gap Increment 13 named: follow the 68 `BODY_DELEGATES_TO_HANDLER_CLASS` hazard rows one call frame into their **29** `Handle` classes (68 distinct `Class.Method` targets) and add depth-2 columns to the hazard register, so `handler_replies` / `account_effect` stop being case-body-only | 13 | READY (new — opened by Increment 13's own scope-limit line) — **delivered `bcb305e`** | the register states, for each of the 82, either the handler's effect or a named reason it cannot be stated; `BODY_DELEGATES_TO_HANDLER_CLASS` population measured and falling; generator + suite still byte-reproducible — **met, with the middle clause reported as measured: 82/82 rows now state an effect or a reason (68 gain eight depth-2 cells, 65 carry a `DEPTH2_*` code, the lone `NONE` row is inline), the population is measured and *unchanged at 68* because it counts shipped dispatcher behaviour this campaign may not alter, and the sub-population it was reaching for — delegating rows with no stated effect — fell to *0*; 126 checks green against a second implementation of the same depth-2 analysis, 43/43 controls, columns 1–23 byte-identical to Increment 13's file, two fresh regenerations identical to it, all 25 `tools/run_*.sh` green, Release 0 errors / 123 unchanged warnings, no shipped source touched, no database connected** |
| **20** | W3 continued | Close the depth-2 gap Increment 19 named: read the **58** further-effect calls that depth 2 listed but did not open, across the **36** hazard rows whose effect continues a third time, and add depth-3 columns (8 more) to the hazard register | 19 | READY (new — opened by Increment 19's own `depth2_further_effect_calls` column) — **delivered `ccd2de3`** | the register states, for each of the 36 continuing rows, what the third frame reads, replies, writes and reaches, or names what continues past it; the columns are byte-reproducible and re-derived by a second implementation; the widening provably does not touch the columns below it — **met: 82 rows x 40 columns, columns 1–31 byte-identical to Increment 19's file, 159 lines identical across two fresh regenerations, 138 checks green (section L, 13 checks, is an independently written second implementation of the same depth-3 walk), 56/56 mutation controls (13 new, including one that requires the frame column NOT to move and one that requires the generator to write no register), Release 0 errors / 123 unchanged warnings, all 25 `tools/run_*.sh` green** |
| **21** | W1 + W7 (playable-first **P1: Login → Lobby**) | Stop widening W3 and trace the real client sequence instead: find the actual blocking request/response pair for the Lobby milestone, and implement whatever of that path is buildable with the gates closed | 13, 19, 20 (dependency only in the sense that its census is re-measured, not re-used) | **READY for everything this campaign is allowed to do; the milestone itself stays OWNER-BLOCKED (activation) + EVIDENCE-BLOCKED (two reply bodies)** — **delivered `cb23bd6`** | the blocker is named from the capture rather than from a remembered list, the fix on that path is proven by a suite that goes red when it is undone, and nothing is activated — **met: 411 capture frames parsed to 15 distinct C->S wires and classified 6 identity-cased / 1 misdispatch / 1 member-not-cased / 7 not-a-member; login proven *not* the blocker (B10); the blocker measured as 0 server frames in a 9.912 s window after wire 858, repeated in **13 of 13** captured 858s, ending in the client's own `LOG_OUT_REQ`; the verified defect on that path — the generator hard-emitting both approval lists empty, i.e. silently deleting the activation the owner has not yet granted — fixed, and pinned by 36 carry-over checks + 66 rehearsal checks + **18/18 mutation controls**, control G1 being the pre-Increment-21 defect itself; all **27** `tools/run_*.sh` green, Release rebuild 0 errors / 123 unchanged warnings, shipped table hash-identical before and after, both gates still false and both lists still empty** |
| **22** | W1 + W7 (playable-first **P1: Login → Lobby**) | Stop reasoning from the 735-row manifest, which describes what *could* fire, and make the **observed burst** the basis: replay the 15 distinct C→S raw wires the client was captured sending through the shipped authorities twice — today's basis and the candidate basis — and dry-run the candidate set against the documented generator in scratch copies only | 21 (13, 19, 20 dependency only in that their census is re-measured) | **READY for everything this campaign is allowed to do; the milestone itself stays OWNER-BLOCKED (activation) + EVIDENCE-BLOCKED (two reply bodies)** — **delivered `3b94e82`** | every published column re-derived from the authorities on each run, byte-reproducible, and no mapping activated — **met: 15 rows × 22 columns (5 answered-today identity + 2 misdispatch + 8 ignored = 15; the candidate set moves 6 onto a cased handler, leaves 2 ignored and 2 misdispatching), 31 replay checks + 26 dry-run checks green, nine scenarios S0–S8 with 4 carried and 5 refused exactly as predicted and the probe re-compiled against both the shipped table (61 checks) and the S1-carried table (56), **28/28 mutation controls** red-as-required with 13 guarded hashes identical, all **30** `tools/run_*.sh` green, Release rebuild 0 errors / 123 unchanged warnings, shipped table hash-identical before and after, both gates `false`, both lists empty, every descriptor `activationPermission: false`, `database/` untouched, no process started** |
| **23** | W1 + W7 (playable-first **P1: Login → Lobby**) | Walk the observed burst the other way: register the **23 distinct S→C raw wires the shipped server actually put on the captured socket**, and ask per wire what the server meant, what the client's own authorities read it as, whether the TX set moves it, and whether the request-side walk predicted it — the read the Lobby activation decision has to stand on | 22 (21 for the burst itself) | **READY for everything this campaign is allowed to do; the milestone itself stays OWNER-BLOCKED (activation + an authorized live session)** — **delivered `57613a6`** | every published cell re-derived from the authorities on each run, byte-reproducible, and nothing activated — **met: 23 rows × 26 columns byte-identical to two fresh regenerations, 24/24 reply-side checks green against an independently written second reading, 9/9 mutation controls red-as-required (M1 pins the constructor-as-producer defect this increment found and fixed in itself), all **32** `tools/run_*.sh` green with 0 red, shipped table hash `c2d2db0b…478cf` identical at entry, after the acceptance runner, after the controls and after the sweep, both gates `false`, both lists empty, every descriptor `activationPermission: false`, `database/` untouched, no process started; decision-grade numbers: the TX two touch **0 of 23** observed replies while full-table activation would move **17**, the client's own reading authorities settle 6 / collide 6 / leave 11 undecided, and **8 of the 9** predicted-but-never-sent lobby replies are unreachable solely because `EnableRxTranslation=false`** |
| **24** | W1 + W7 (playable-first **P1: Login → Lobby**) — the activation itself, not another read of the path | Execute the owner's Increment 24 authorization: run the ten mandatory pre-activation validations, activate **exactly** RX 4 + TX 2 with both translation gates true and permission confined to the six descriptors, then re-run the validations, the suites and the build against the armed tree and re-derive the three registers so they describe it | 23 (the consolidated packet the owner answered) | **DELIVERED — implementation commit `ad1243f`. This row is what "OWNER-BLOCKED" was waiting for: the blocker on the mapping decision is closed, and the milestone is now RUNTIME-BLOCKED only, because what remains unknown is the Lobby screen in the real Client, not a number in this repository** | the activated set matches the authorized set pair for pair, nothing outside it moved, the post-activation state is reproducible rather than merely asserted, and no session was started without the owner — **met: all ten validations return 9 PASS / 1 FINDING / 0 FAIL both before and after activation, and re-rendering that record **on the implementation commit itself** reproduces it byte-for-byte except two
tree-metadata lines — `- Tree: `master@ad1243f`, 6 `git status --porcelain` line(s)` replacing
`master@48aaa88`, 81 and the matching V01 line — so every verdict, digest, suite footer and file hash in it is
reproducible rather than merely asserted (an earlier pair of renders had differed the same way by 81 vs 72
porcelain lines, but that console record no longer survives, so the pair above is the claim); fresh digests computed by the compiled probe — RX four `c00bdbac…27aab`, TX two `d9b00edd…961d` — with the inherited six-RX `e331ff9a…` and two-TX `0660eb51…` fingerprints recorded as must-not-reuse and proven different, and the scratch-mode compile reproducing both new digests, so a digest fingerprints the proposal and not the table; armed numbers measured from the re-derived registers rather than predicted: **4 of the 15** observed C→S wires now reach a cased handler through approved translation (`217→716` `HandlePingTime`, `858→653` `Handle_GetGameOption`, `1761→1129` LIVE_MSG inline, `1800→1203` `Handle_GetCurrentAvatarInfo`) while 5 stay identity-answered, 2 misdispatch and 4 stay ignored, and **23 of 23** observed S→C replies still read `TX_IDENTITY(no approved pair for this logical)` — the TX two translate nothing in the retained corpus, which is exactly why the session is load-bearing rather than confirmatory; **32 of 33** runners green, the one red being `run_increment22_scratch_dryrun`'s own fail-closed preflight refusing to replay dormancy scenarios against an armed tree (superseded by `run_increment24_scratch_dryrun`, green), and `run_increment22_mutation_controls` not run at the owner's instruction; 28/28 Increment-24 controls plus the inherited 10/18/31/18/9 sets re-pointed to the armed facts **without relaxing one assertion**, after this increment found the C# controls runners were failing closed on missing authorization flags and reporting controls as red-as-required while proving nothing — 9I and 9J additionally gained the green unmutated baseline they never had; Release rebuild exit 0 / 0 errors / 123 unchanged warnings; guarded hashes `Conf.cs 1da58f34…`, `R187237OpcodeTable.cs 1baddaa2…`, `LoginPathRegister.cs 75c2d16c…` identical across the sweep, and `ClientConnection.cs 3ae068b1…` + `Opcodes.cs 21fde35c…` byte-unchanged, so no dispatch code was edited to answer validation 2.8; `database/` untouched, no Anti-Cheat touched, no credential read, written or recorded, **no live client session started** — the runbook is prepared and its item 7 was executed read-only (authority `gates=on/on`, `bin/settings.ini:40-41` both `true`) |
| **25** | W1 + W7 (playable-first **P1: Login → Lobby**) — read the owner's live session, then arm what it proved | Classify the Create Character failure from the session capture at the level the evidence supports, activate RX `1456→345` + TX `1071→1544` through the mechanism row 24 shipped (the two approval lists plus `IsOwnerApproved`, no new gate and no dispatch edit), re-run the ten validations against the 5+3 tree, and re-point every instrument that pinned RX four / TX two | 24 (the armed tree) and the owner's live session | **DELIVERED — implementation in the working tree, `ARMED_APPROVED — armed rx=5 tx=3 gates=on/on permitted=8`. The character-flow blocker is closed as an *approval gap*, not a missing handler, and this is the first row of this roadmap whose highest verification level is 5 rather than 4** | the pair is shown untranslated before the activation and translated after it in the shipped census, the authorized set stays byte-for-byte the owner's list, the ten validations run against the armed tree without a FAIL, and nothing outside the two pairs moved — **met: the session measured from `bin/Logs/Agent/opcodes_seen.tsv` is 4031 rows / 29 connections / 133 distinct C→S and 131 distinct S→C wires (04:51:05Z–13:20:17Z) with 269 rows `redacted=yes`; raw 1456 reads `mapping_applied=no` at 04:52:16Z (preserved snapshot `bin/Logs/Agent/snapshots/20261113_live1/protocol_dump.tsv:68`, `NOT_IN_AGENT_OPCODES_ENUM`, len 5) and `→345 / yes` twice at 08:02:56Z, the reply leaving as wire 1544 57 ms later; validations return **9 PASS / 1 FINDING / 0 FAIL** with fresh digests RX `78b40acd…`, TX `5023ed3b…`, both reproduced by the scratch-mode compile and four inherited fingerprints proven different; **the authorized-only window (08:02–08:53Z, 77 rows, 3 connections) shows 6 S→C rows translated by exactly the authorized TX three** (`377→815`, `71→1555`, `1544→1071`), against the inherited "23 of 23 `TX_IDENTITY`" — TX translation firing on a live socket for the first time in this campaign; V08 stays a FINDING because validation 2.8's wording ("363 remains gated out") describes something no part of this authorization gates; `run_increment22_scratch_dryrun` / `run_increment24_scratch_dryrun` / `run_increment24_validation` left **red by design** with their state-mismatch refusals quoted and their supersession named; Release rebuild exit 0 / 0 errors / 123 unchanged warnings; no Client automated, no credential read, `database/` untouched — level 5 CONFIRMED for the first time, level 6 partial and only for these two pairs, level 7 NOT CLAIMED** |
| **26** | Task — Enable ALL Existing Legacy Server Systems (an owner instruction that reaches past this roadmap's Login→Lobby scope) | Inspect every config file, feature flag, module switch, registration switch, dispatch gate and intentionally disabled system; activate the existing RX/TX mappings the *registered* legacy systems need, not only Login and Lobby; preserve every legacy handler's behaviour; record what has no implementation instead of inventing one; make the running AgentServer actually use the enabled configuration | 25 (the authorized 5+3 set the broad table must never displace) | **DELIVERED — configuration-selected broad table shipped with `Conf.EnableBroadSystemMappings` compiled default `false`, so what a fresh clone loads is still the owner's authorized narrow set. Anti-Cheat was not touched, by rule rather than by omission** | every enabled switch traced to the code that reads it, the mapping set derived from the shipped guard instead of hand-listed, no invented system, one boot of one instance per role, and the authorized set provably undisplaced — **met: `BroadTestMappingSet.cs` walks `R187237OpcodeTable.All` (735 rows, 635 non-identity per direction) through the resolvers' own chain guard, seeding the authorized 5+3 first; measured on the rebuilt binary **RX 470 / TX 470 active, 165 RX / 164 TX excluded, approved pairs displaced = 0**, the exclusion split recomputed as RX 88 output-collision + 77 input-collision and TX 93 + 71 with 0 duplicate-key, **the guard not relaxed** (relaxing it is the proven `1555→71` + `71→914` mis-translation); `ProtocolProfile.Create` gained a 4-arg overload with the 3-arg path untouched; `Form1.cs` reads the key absent-means-false and logs mode + both populations + both exclusions at startup; runtime proof from one process per role (`20261113_155312_Agent.log`: `mappingPairsBroad=rx:470/tx:470`, listening on 127.0.0.1:9153, `Set CanShopOperation : true`, `Connected to RoomServer My ID:1`); Anti-Cheat left as shipped (`ServerSettingHolder.cs:31-35` forces the four stored rows `false`); **this row's own re-measurement corrected the enable-all report's "No Client was connected" — from 08:59Z the owner's Client did connect, and the broad regime is 3852 rows / 23 connections / 135 distinct translated pairs (71 of 132 C→S, 67 of 115 S→C)**; the gitignored-`bin/settings.ini` durability gap recorded as a blocker rather than papered over; Release rebuild exit 0, essential suites green; level 5 CONFIRMED, levels 6–7 NOT CLAIMED** |

Increments 11, 12 and 13 are independent of each other and of any owner decision; they exist so the
campaign keeps shipping real source improvements while W1, W7 and W9 wait. Row 19 was not in the original
schedule: Increment 13 finished by measuring its own blind spot, and 19 is the work that closes it.

**Delivery status.** Increment 10 is delivered: implementation commit `36ead4f` (acceptance suite +
runner + mutation controls, 76 checks green, 10/10 controls red-as-required, 20/20 inherited runners
green), report commit `ccbc80e`. Its exit test was met in full and nothing in it changed shipped
behaviour, so W1/W2 remain exactly where they were and the LIVE_MSG decision is now a signed paper
question rather than an open investigation. Its implementation/test split across `36ead4f`/`ccbc80e` is
recorded in `reports/Task12/Task13_R187237_Implementation_Log.md`.

Increment 11 is delivered too, and it is the first production source change of this campaign:
implementation commits `424b4e5` plus `bb8e045` (a one-line doc correction after the first verification
pass) — `ClientConnection.cs:1823` now passes the **resolved** number into
`PackedAckMap.TrySendEmptyAck`, so the two `default:` shims share one basis; the shim's own maps,
parameter and two false class-doc comments now state that basis; 76 new checks plus 18 mutation
controls green, the Increment 10 suite and its 10 controls re-run green against the changed branch, all
20 inherited runners green, Release 0 errors. Behaviour today is unchanged and proven unchanged
(gates closed ⇒ `wire == num`), which is exactly what the row's exit test asked for.

Increment 12 is delivered as well, and it is the second production source change: implementation commit
`a3c44db`. `Boot()` no longer stamps `· R186632` into the caption and label before it has read
`settings.ini`; the two designer literals lost the suffix; the hollow `SocketTimeoutCheck()` is gone and
its call site now applies a title **derived** from `Conf.ClientProfileId` and both gate values after the
config has loaded; and both reaper facts are logged at startup so the title has a corroborating record.
The `GAME_OPTION_GET_ACK` comment and its `ProtocolDebug` token moved off `wire 780` — which is
`eServer_LOG_OUT_REQ`'s raw wire, not this ACK's — onto `logical 815` / raw `377`, and the payload
sentence now names BLK-6 instead of implying verification. No reaper behaviour, gate, approval list or
permission moved. The increment also shipped the instrument that found the last defect in bulk:
`tools/gen_wire_claim_census.js` plus its generated register, whose remaining 30 unverifiable claims are
**BLK-16** (§6.7).

Increment 13 is delivered, and it changed **no shipped source at all**: implementation `b5df8d7`, instrument
repair `46339ed`, measurement repair `cdf6c3f`. BLK-4's 82 misdispatch rows are now
`reports/Task12/Task13/Task13_Increment13_MisdispatchHazardRegister.tsv` — 82 rows × 24 columns, regenerated
byte-identically from `Opcodes.cs`, `R187237OpcodeTable.cs`, `ClientConnection.cs` and the two shim files, and
re-derived independently by a 115-check C# suite that constructs the real `OpcodeRxResolver` per row. Three
decision-grade facts came out of it: exactly **one** hazard writes server state (raw `1129` → `LIVE_MSG`'s
`CurrentAccount.LastPingTime`), exactly **two** lose pre-login reachability if their mapping is activated alone
(`1129`, `716`), and **26** cannot be activated alone at all because the shipped chain guard throws on them — so
activation is a per-number or per-*set* question, never a global one. None of the 82 has a descriptor, and 68 of
the 82 bodies delegate one frame deeper, which the register states as a measured scope limit rather than a
clean bill of health.

Row 19 (W3 continued) was the next unblocked increment after row 13, and the first row this campaign added to
itself: close exactly that delegation gap. Rows 11–13 are independent of each other and of every owner decision;
row 19 depends only on row 13's register.

Increment 19 is delivered, and like row 13 it changed **no shipped source**: implementation `bcb305e`, this report
as its own commit. The hazard register is now 82 rows × **32** columns, with eight depth-2 cells per delegating
row derived by a tenth read-only authority — the 47 `*Handle.cs` files — and re-derived independently by a second
implementation of the same analysis inside the C# suite, which now stands at 126 checks with 43 mutation controls
(12 of them new, one requiring the generator to **refuse to write** when a target resolves to two definitions).
Columns 1–23 are byte-identical to Increment 13's file, so the widening is additive and provably so. What it bought
is recorded in §6.10: 61 of the 82 hazards answer the client, 6 write account state inside their handler, 34 reach
database text, and 18 cannot parse the foreign frame because the method they hand it to takes no reader at all.
Every unblocked row in this schedule (10, 11, 12, 13, 19) is now delivered; 14–18 remain EVIDENCE-/OWNER-BLOCKED,
and the 82 rows' own evidence columns stay dashes until a capture supplies the authority — which BLK-16's rule
forbids manufacturing by rewording.

Row 20 (W3 continued again) is the second row this campaign added to itself, and it was added on a prediction row
19 had made about it. That prediction was wrong in the half a reader would act on, and §6.11 records what the
measurement said instead.

Increment 20 is delivered and, like rows 13 and 19, it changed **no shipped source**: implementation `ccd2de3`,
this roadmap and its report in their own commit. **The hazard register is now 82 rows × 40 columns** — eight
depth-3 columns added after the eight depth-2 ones, with `reason_codes` moved to 40 and the vocabulary at 22
codes — and columns 1–31 are byte-identical to Increment 19's file, which is diffed rather than asserted. The
suite stands at **138** checks (13 of them section L) and the controls at **56**, 13 of them new. What depth 3
bought, as measured: the foreign frame is unreachable in **0 of the 36** continuing rows, the database claim is
**promoted** on **34** rows from `VIA_LOCAL_CALL` to `DIRECT`, 5 rows reply to the client at that frame, account
state there is read in 1 row and written in none, and 34 of the 54 bodies read at that frame hold a database
reader local named `reader` — which is why the frame column keys on the declared parameter type, a claim the suite
carries as a deliberate wrong rule (L08) and a control pins from the shipped side by requiring the frame column
*not* to move.

Every unblocked row in this schedule (10, 11, 12, 13, 19, 20, 21, 22, 23) is now delivered, and row 24 — the
activation those rows were building the decision for — is delivered too, so the OWNER-BLOCKED that ran through
W1 for fourteen increments is closed as of `ad1243f`. 14–18 remain
EVIDENCE-/OWNER-BLOCKED, and the 82 rows' evidence columns stay dashes until a capture supplies the authority. The
remaining mechanical scope of the W3 ladder is 12 distinct bodies across 9 rows, and `Task13_Increment20_Report.md`
§11 explains why spending it would buy less than the depth-3 pass did, and why the next useful increment is
owner-facing. Rows 21 and 22 were added by the campaign to itself on that reasoning, and both landed on the same
fact from opposite directions: the blocker is measured silence, and the toolchain the activation lands in is now
provably durable. `Task13_Increment22_Report.md` §11 names the one dependency-ready read that still needs no
authority — the reply side of the same observed burst — and says plainly that if it keeps producing unknowns, the
campaign asks for the capture session instead of manufacturing bodies for it.

Row 23 was that read, and it is the one that ended the register-making. Under the Scope Correction the milestone is
*Lobby visibly reached in the real Client*, so the value of row 23 is measured by what it removed from the list of
things this campaign could still settle offline: it settled the TX collateral question (0 of 23 observed replies,
with full-table activation's 17 published separately so nobody has to infer it), it settled where the unapproved
replies would land and therefore why RX six and TX two are one package rather than two steps, it settled the emitter
gap at one wire (`14`, whose direction conflict the shipped register already documents), and it produced the number
that says plainly that this is an activation question and not an implementation question — 8 of the 9 predicted
lobby replies unreachable while `EnableRxTranslation=false`. What it could not settle is written into the artifact
rather than smoothed over: 11 readings the client's authorities leave undecided, one reply (`3`) whose absence this
evidence cannot attribute, and the two bodies that only a session can give. So row 23 hands the milestone to §5
instead of opening row 24: `Task13_Increment23_Lobby_Activation_and_LiveTest_Decision.md` is now the one consolidated
request — D-1 and D-3 as a single package, with the live session's bounds stated before it is asked for — and the
campaign will not generate another register while an owner answer is the only thing that moves the blocker.

Rows 25 and 26 are the two rows this campaign did not plan. Row 25 exists because the owner ran the session the
previous fourteen increments were building toward, and it answered the one question a static register could not:
whether the TX set ever fires on a real socket. It does — six rows in the authorized-only window, all three
authorized pairs — which is why this roadmap publishes that measurement instead of keeping the inherited "23 of 23
identity" reading. Row 26 exists because the owner asked for more than this roadmap's scope, and the honest form of
that answer was a table the shipped guard derives rather than a list this campaign types: 470 pairs per direction is
what the chain rule can hold, 165 + 164 is what it refuses, and 0 is how many of the owner's authorized pairs the
broad set displaces. Both rows keep the compiled default narrow, so every number in §2 and §4 above still describes
what a fresh clone does — and after row 26 the campaign's scope is Task 14's, whose §6 order (14.1 bag → 14.2 shop →
14.3 farm → 14.4 check-in → 14.5 events) is the schedule now, tracked in `reports/Task14/Task14_Overall_Progress.md`
rather than in this roadmap.

---

## 5. Owner decision points (nothing else can move these)

1. **D-1 — the Lobby activation set.** Since Increment 22 this is **one packet, not one number**, and since
   Increment 23 the packet to answer is
   `reports/Task12/Task13/Task13_Increment23_Lobby_Activation_and_LiveTest_Decision.md`, which keeps
   `Task13_Increment22_Lobby_Critical_Path_Activation_Decision.md` as its detail record (per-row handler
   evidence, the nine dry-run scenarios, the toolchain's refusal rules). It carries RX six
   (`858→653`, `1800→1203`, `1761→1129`, `217→716`, `1004→429`, `780→1764`) and TX two (`815→377`,
   `1555→71`) by measured digest, with `71→914` excluded and shown to be excluded, the separate `111→720`
   yes/no, the `858→653` NOTE accepted or declined, and the `363` gate-or-leave decision. The per-number
   packet that started this ladder remains the record for LIVE_MSG alone:
   `reports/Task12/Task13_Increment10_LIVE_MSG_Activation_Decision.md`. This is the only decision that
   converts BLK-1 from *known* to *fixed* — and, see item 14, it is **not** by itself the decision that
   puts the Lobby screen on a monitor.
2. **D-2 — session lifetime policy.** `bin/settings.ini:22` currently ships `EnableTimedOutCheck=false`,
   which is what is masking BLK-2. Turning the sweep back on before D-1 lands disconnects every
   R187237 client exactly `TimedOutCheckTime` after login, because nothing refreshes `LastPingTime`
   for them. The safe order is D-1 then D-2, never the reverse.
3. **D-3 — the live-session authorization**: the owner-authorized client session that both closes runbook
   scenarios S1/S3 (TX bodies) and the full-body RX 1004 pass, and is the only instrument that can *see* the
   Lobby screen. Since Increment 23 it is requested inside the same packet as D-1, §6 of it, with its bounds
   written down before it is run (one server start on the approved set, the owner drives the client, capture
   on under the redaction rules shipped in Task 12 §9J, no credential handling, four-line rollback).
   **D-1 and D-3 are one package for the Lobby milestone, not two steps**: with RX approved and no session,
   Lobby stays unproven; with a session and no approval, the measured stall after wire `858` simply
   reproduces.
4. **D-4 — inner-namespace extraction** for the 9 non-outer namespaces, and the 734-byte body.
   Without it, in-game and Room compatibility claims cannot be made at all, whatever else completes.

---

## 6. Corrections this roadmap makes to the Restoration Report

Found while executing TASK 13 PART 2.1/2.4/2.5. They narrow claims; none of them reopens a decision.

1. **BLK-2 is latent in the shipped deployment, not an active 30-second killer.** The report cites
   `Conf.cs:174` (30 000 ms) and `Conf.cs:176` (`EnableTimedOutCheck = true`) — both are the
   *compiled defaults*. The deployed file overrides them: `bin/settings.ini:22`
   `EnableTimedOutCheck=false` and `:23` `TimedOutCheckTime=300000`. With that ini, the `SocketCheck`
   actor is never created at all (`Form1.cs:599-606` guards the whole `ActorOf` + Quartz registration),
   so no sweep runs. Consequence: BLK-2 cannot be observed in the current deployment, **and**
   enabling the sweep without D-1 is a guaranteed mass disconnect. Recorded as
   *mechanism CONFIRMED, active consequence CONFIRMED-BLOCKED-BY-CONFIG*.
2. **The filter-only alternative's ban risk is smaller than stated, and its accounting risk is
   different.** `DDOS_Filter` reaches a firewall ban only when a rule literally named `DDOS Block`
   exists (`ClientConnection.cs:1898`), and nothing in this repository creates one; `Conf.BlockDDOS`
   also ships `false` (`Conf.cs:188`), so with the compiled defaults `DDOS_Filter` returns at
   `:1888-1891` and records nothing. The real, present consequence of admitting raw 1761 pre-login is
   therefore *not* a self-inflicted ban — it is that an unauthenticated frame enters the dispatcher
   and lands in `default:`, where `PackedAckMap.TrySendEmptyAck` is consulted on the raw basis, the
   body is handed to handlers written for another packet's offsets, and (with `BlockDDOS=true`, which
   the deployed ini does set) every **pre-login** keepalive becomes an `UnknownOpcodeTime` strike
   (`:1836-1838`, `:1913`). Scope of that strike, measured in the shipped `default:` body: the charge
   sits inside `if (!CurrentAccount.isLogin)`, so it fires only on the admitted-but-unhandled
   pre-login path — 5 of the 13 captured 1761 rows are pre-login, and the 8 login-phase ones would
   still reach `default:` uncharged. In the *current* tree, where the guard drops pre-login 1761
   before the dispatcher, this opcode incurs **no** strike in either phase. The conclusion
   "the filter-only edit is not a fix" is unchanged; the reason is corrected.
3. **Wire 1761 is not a value of this server's `Opcodes` enum at all**, and appears exactly once in the
   735-row manifest (`R187237OpcodeTable.cs:591`, as the wire of `eServer_LIVE_MSG`). So 1761 is *not*
   one of BLK-4's 82 misdispatch numbers — admitting it pre-login cannot run a wrong handler by
   number-matching; it reaches `default:`. This makes LIVE_MSG a cleaner activation candidate than the
   BLK-4 average, and the fact is now asserted in the Increment 10 suite rather than argued.
4. **`LoginPathRegister.cs:68`'s comment "case 1129 only updates LastPingTime (no body read)" is
   confirmed and is not the only refresher.** `Account.checkActiveItem`
   (`AgentServer/AgentServer.Structuring/Account.cs:706`) also writes `LastPingTime`, reached only via
   `LobbyHandle.HandlePingTime` (`AgentServer/AgentServer.Packet/LobbyHandle.cs:57`), which the
   dispatcher calls only for logical 716 (`ClientConnection.cs:665-666`) — i.e. it needs RX 217→716,
   also inactive. There are exactly three writes and two reads of `LastPingTime` in the whole
   `AgentServer` tree; the enumeration is in the decision packet.
5. **A fourth capture fact sharpens BLK-1.** Re-reading the retained intake output for wire 1761
   (`reports/Task12/evidence/capture_records.tsv`, columns `wire_raw`/`phase`/`pkt_len`/`truncated`)
   gives 29 records across four sources, of which the 13 `protocol_dump` rows split **5 pre-login and
   8 login-phase**, all `pkt_len=3`, `truncated=false`, `hex_bytes=3`. The 8 login-phase rows are new
   to this roadmap: the client keeps sending the keepalive *after* login, where it is likewise
   unhandled — which is why the session never refreshes its own timestamp even once authenticated.
   The third byte is **not constant** (`E1-06-00` on all 5 pre-login rows; `01`/`08`/`10` across the 8
   login-phase rows), which `BodyVerified` tolerates because the handler never reads it, but which no
   client-side semantics have been established for. Cadence inside one attempt: `t`, `t+1.39 s`,
   `t+10 s`; `connection_id` is empty on all 159 v1 intercept rows, so these timestamps cannot be
   converted into a connection lifetime and no disconnect duration is claimed from them.
6. **The Restoration Report's "mixed basis" suspicion was right, and it was worse than a stale
   comment.** Found and repaired while executing Increment 11: `ClientConnection.cs:1823` handed the
   **raw wire** to `PackedAckMap.TrySendEmptyAck` while `:1827` handed the **resolved** number to
   `LobbyUnhandledHandle.TryHandle`, and every key of the former is a logical opcode (50/50 against the
   manifest, 0/50 equal to their own raw column). Because both gates are closed the two numbers
   coincide, so nothing observable changed today — but activating any RX pair would have silently
   switched 20 lobby requests off the ACK path, 7 of them into a lobby stub that only logs "ignored".
   The alternative reading of the defect — re-key the map onto raw numbers — is refused by the shipped
   TX chain guard for exactly 5 of the 24 pairs. Recorded as **SOURCE_VERIFIED, fixed in `424b4e5`
   (+ the doc correction `bb8e045`)**,
   with those 5 pairs handed to BLK-4's hazard register and the two sites whose semantics no evidence
   names preserved as **BLK-14** (the dead `wire == 690` fork at `ClientConnection.cs:1584`) and
   **BLK-15** (12 of the 21 `LobbyUnhandledHandle` numeric labels name no opcode for this client).
   Neither was guessed at; both are pinned by assertions, so a later "cleanup" has to be a decision.
7. **The prose layer of the same defect class is now measured, and it is bigger than the code layer:
   BLK-16.** Found while executing Increment 12. `tools/gen_wire_claim_census.js` reads every numeric
   wire claim in `AgentServer` outside `*Structuring.Opcode` and tests it against three authorities
   (`Opcodes.cs` = 757 members, `R187237OpcodeTable.cs` = 735 rows,
   `csv/trgame_unpacked_opcode.csv` = 2450 rows). Of the **31** claims that survive: **4** are verified
   logical values, **20** name a number no opcode tied to that sentence holds on *either* basis, **1**
   names `eServer_GUILDMATCH_PROTOCOL`, which exists in the client CSV (`1297: 1306,eServer_GUILDMATCH_PROTOCOL,b8`)
   but in neither this server's enum nor its manifest, while the claimed 1406 is in neither of those two
   authorities either and is the CSV's `eRoom_SURVIVAL_CHECK_POINT_REQ` row — so neither the name nor the
   number checks out, **5** cannot be attributed
   to any opcode at all and **1** (`ClientConnection.cs:522`) has 287 candidates in scope, which makes
   any verdict unsound. Repairing a row needs the authority behind it, so **BLK-16 is EVIDENCE-BLOCKED**,
   and this increment repaired the single row three authorities directly contradicted
   (`LobbyHandle.cs`'s `wire 780`, which is `eServer_LOG_OUT_REQ`'s raw at manifest `:284`) — the claim
   count moved 32 → 31 as a result, and the register's own header records that. A MISMATCH verdict is
   *not* proof a comment is false; several cite `debug_trgame` offsets or measurements taken against the
   other client. It is proof the claim **cannot be used as evidence in this campaign**, which is BLK-6's
   failure mode finally enumerated instead of hunted one file at a time.
   Two sub-corrections come with it: (a) `a3c44db`'s message says the false title "was cited as evidence
   in reports". Searched, **not supported for the title**: no file under `reports/` quotes the caption
   string `TR SERVER : AgentServer` and no report cites `Form1.cs:61x` for anything (the only `:618-645`
   citation in the tree is `reports/Task11_7/Task11_8_B06_Relay_Scope_Audit.md:18`, about relay
   advertisement). The title was only ever *listed* as a defect (roadmap row 12, Increment 11 §11). The
   defect stands — a literal at `:614` running before the `settings.ini` read at `:616` cannot state a
   config-selected build — but it corrupted no prior conclusion, and that commit cannot be amended
   (PART 7: no history rewrite), so the correction lives here instead. **The companion claim is true for
   the other file**: `Task12_Increment9H_Capture_Readiness_Report.md:186` cites
   `LobbyHandle.cs:183-185` as the record that "the client will not finish login without" the ACK, and
   that citation still resolves after the repair, because the symptom sentence was kept (pinned by G12)
   while only the *number's basis* and the payload claim changed. (b) what changed there is narrower than
   "newly discovered": `Task12_Increment4_Report.md:68` and `Task12_Increment5_Report.md:201-204` had
   already established 780 = `LOG_OUT_REQ` and written "it must not be used as evidence", and BLK-6's own
   row in the Restoration Report carries that clause. This increment is where the source finally caught up
   with a conclusion the campaign reached two Task-12 increments ago. (c) §6.1's BLK-2 finding is
   independently corroborated by the compiler: `AgentServer/Form1.cs` emits CS0169 for `sockettimer`,
   `checktimer` and `checktimer2` — never used — which is the fingerprint of the sweep that moved to the
   Akka actor, and is also why the empty `SocketTimeoutCheck()` this increment deleted had a real name at
   all (its twin in `CommunityAgentServer/Program.cs:101` still *is* a timer sweep).
8. **BLK-4's hazard class was described in three ways that the register now contradicts.** Found while executing
   Increment 13 (`b5df8d7`). (a) **No descriptor covers any of the 82.** The campaign's 21 `Rx` descriptors are
   keyed on the *unhandled* population, so `evidence_class`, `body_status`, `collision_status` and
   `activation_permission` are dashes on all 82 rows; prose that put "the register has descriptors" and "BLK-4
   needs descriptors" in the same breath was describing two disjoint sets. (b) **Falling into `default:` is not
   being unanswered.** `PackedAckMap` has 26 real values and `LobbyUnhandledHandle` 74, and they *are* behaviour —
   but coverage of this hazard set is 1 ack row (`983`) and 5 lobby rows, and `AckOpcodeIntCount` must never be
   counted as coverage at all because it is keyed on ACK opcodes and only sizes a reply body (raw `48` was the row
   that made the difference visible). (c) **Pre-login reachability is a property of the number *and* of the gate
   state**, because the guard at `ClientConnection.cs:460` tests `num` — the unresolved value while the gate is
   closed. Two rows (`1129`, `716`) lose it on activation and none gains it, so the register carries `prelogin_off`
   and `prelogin_on` separately instead of one boolean. (d) **26 of the 82 cannot be approved alone**: their true
   logical is itself another client's wire, and the shipped resolver's chain guard throws for exactly that set —
   measured by constructing the real `OpcodeRxResolver` per row, not by reading the guard. Any "activate RX"
   decision is therefore a set question. The Restoration Report's §LIKELY line that BLK-4's misdispatches corrupt
   session state is narrowed rather than closed: at the case-body layer exactly one row writes state (`1129` →
   `CurrentAccount.LastPingTime`), and 68 rows delegate one frame deeper into 29 handler classes that **no tool had
   read when this correction was written** — row **19** closed exactly that clause, so read the sentence above as
   depth-1-only and see item 10 for what one frame down actually says. It was deliberately *not* a BLK id, because
   closing it needed no external authority, only more source reading.
9. **A verification control had silently stopped verifying anything.** `run_increment9i_mutation_controls.sh`'s
   control `m6` took its "stale" copy of the login-path register from `git show HEAD:`. Once 9I's own citation
   repair was committed, HEAD equalled the working copy: the file under test was no longer stale, citation integrity
   stayed green, and the control reported **OK forever while testing nothing**. It now pins `3c5c542` and checks
   both premises it used to assume — the shipped register must verify green, and the copy under test must actually
   differ from it — after which 21 citation checks go red (`46339ed`). The reason this survived is structural: that
   runner is **not** one of the 20 cases in `run_increment9j_regression_table.sh`, so no inherited table re-ran it;
   the table has been left at 20 so every earlier "all 20 runners" claim stays true, and increments now re-run every
   `tools/run_*.sh` they own instead of trusting the table's coverage.
10. **Increment 19 corrected item 8 by reading the frame it stopped at.** The two columns an activation decision
   leans on hardest were **near-vacuous**, not merely narrow: `handler_replies` read `NO` on 82 of 82 rows and
   `account_effect` read `NONE` on 81 of 82, because a delegating case body neither replies nor writes — the
   handler does. One frame down, the same 82 numbers now show **61** hazards answering the client with **87**
   distinct packet classes, **6** writing account state (`142`, `307`, `644`, `1470`, `1706`, `1821`) plus 30
   reading it, **34** reaching database *text* through a method the tool can read (DIRECT 0 — no connection is
   opened by the instrument, ever), and **18** handing the frame to a method that takes no `PacketReader` at all,
   which is positive evidence against the blanket "corrupt session state" phrasing rather than another narrowing of
   it. `BODY_DELEGATES_TO_HANDLER_CLASS` stayed at 68 because it counts what the shipped dispatcher does, and this
   campaign was not authorised to change that; the population that fell to **0** is delegating rows with no stated
   effect. 36 rows still pass the effect a third time, and the register **names** those calls instead of expanding
   them — a depth-3 pass is now precisely scoped, but it buys description, not the evidence the 82 rows lack.
11. **Increment 20 corrected item 10's last clause by running the pass it predicted.** That clause was right that
   no evidence is manufactured — all 82 rows keep their dashes in `evidence_class`, `body_status` and
   `collision_status`, and the 21 Rx descriptors still cover 0 of them — and wrong about what description buys.
   Reading the 54 bodies (58 names over 36 rows, up to 8 bodies in one row, in 21 files) produced three claims the
   register could not previously make: no method at that frame is declared to take a `PacketReader`, so the foreign
   frame is unreachable in **0 of 36** rows; the database claim is **promoted** on **34** rows from depth 2's
   `VIA_LOCAL_CALL` ("a method this tool can read mentions the database") to depth 3's `DIRECT` ("the body I am
   reading names the database"), with 2 reached one call further and 0 rows left without database text; and 5 rows
   answer the client there with 4 declared packet classes, while account state at that frame is 1 `READS` row
   (`63`) and **0 writes**. The fourth result is a warning about the instrument rather than about the protocol: 34
   of those 54 bodies hold a `MySqlDataReader` local named `reader`, so a frame rule keyed on that *identifier*
   would have reported frame contact on **26** rows and `PARSES` on **25** of them. The register keys on the
   declared parameter list; L08 carries the wrong rule on purpose to prove the difference, and
   `d3-reader-named-local-does-not-reach-frame` pins it from the shipped side by requiring the frame column not to
   move while the database column beside it does. Remaining scope after this: 9 rows, 15 names, 12 distinct bodies
   — and a fourth frame would buy only more `DIRECT` citations, which is why the next useful increment is the
   owner-facing decision packet rather than depth 4.
12. **Increment 21 found that this roadmap's own unblock route was destructive, and closed it.** The gate chain
   above says an RX activation lives in `R187237OpcodeTable.ApprovedRxEntries`, and the generated file's own header
   says "Regenerate with `tools/gen_r187237_opcode_table.js`". Until Increment 21 those two statements were a trap:
   the generator hard-emitted **both** approval lists empty and truncated the target, so running the documented
   command deleted every approved pair and printed a success line. An owner who activated the Lobby path could
   therefore have been silently un-activated by the next regeneration of an unrelated manifest — and no suite in
   20 increments could have caught it, because the file *was* correct as a function of its inputs. The tool now
   carries the initializer through verbatim, refuses (non-zero, nothing written) when it cannot prove what a list
   approves, and warns loudly when the target is absent; 36 checks, 66 rehearsal checks and 18 controls — control
   `G1` being the old behaviour — pin it. Two further results belong with this correction. (a) The **TX half of the
   "activation is a set question" claim is now measured on the critical path itself**: `815→377` and `1555→71`
   build a working `OpcodeTxResolver`, and adding the third register row `71→914` throws its chain guard, so the
   packet an owner signs must exclude Divination rather than include "all TX rows". (b) **P1's blocker is silence,
   not a wrong body**: after wire 858 the server emitted **0 frames** for 9.912 s, and in **13 of 13** captured
   858s the client received no answer and then sent its own `LOG_OUT_REQ`. Login itself works on identity numbers.
   That is why item 11's recommendation stands, redirected: the useful next artifact is the digest-bound decision
   packet, because the place it lands is now durable.
13. **Increment 22 corrected this roadmap's own sentence about what happens when `858 → 653` is approved.** A
   draft of the new register claimed the table generator would *refuse* that pair on a later regeneration, which
   would have made the single most important activation on the Lobby path undeliverable by design. It does not:
   `carryOverProblems()` refuses only an out-of-`ushort` pair, one key approved twice with different targets, or a
   mapping chain, and manifest membership is a `NOTE`. Measured in scratch copies only — S1 (RX six + TX two)
   carries all eight pairs and prints one note about `(858, 653)`, and S3, the same set minus that pair, carries
   with **0** notes, so the note belongs to that one pair and nothing is deleted. Two further results change how an
   activation should be described to the owner rather than only how it is worded. (a) **Approving the TX set is not
   the same as giving the client a mapped reply wire**: `1004 → 429` answers through `PackedEmptyAck`, which writes
   the caller-supplied **1816** straight into the opcode slot (`REPLY_WIRE_BYPASSES_TX`), while `780 → 1764` replies
   with `PackedDisconnectFromServerAck` on wire **1746**, a *third* TX candidate this proposal deliberately does not
   sweep into the two rows it signs. (b) **The pre-login chain is judged on the resolved number**, so `1761` and
   `217` are dropped today and become reachable exactly when their own mapping is approved — the ordering of the two
   halves is therefore a client-visible question, not an implementation detail. The instrument that found all of
   this also found a hazard no mapping can fix: `363` is absent from the manifest and the client CSV, and today it
   runs `GameRoomHandle.Handle_KickPlayer`, whose first two statements read an unbounded `Int16` length and ask for
   that many Big5 bytes from a 35-byte payload; it is reported, not edited, and the retained capture cannot say what
   the length value was.
14. **Increment 23 corrected this roadmap's §5 D-1 sentence — "this is the only decision that converts BLK-1 from
   *known* to *fixed*" — by reading the reply side of the observed burst.** Three things changed, all measured, none
   of them softening BLK-1. (a) **The proposed TX scope is not what the observed burst is waiting for**: the two pairs
   `815→377` and `1555→71` touch **0 of the 23 replies the client was actually seen receiving**, because both replies
   they create were never sent at all; the number that describes collateral risk is a different question and is
   published separately (full-table activation would move **17** of the 23, leaving 6 already correct). (b) **Necessity
   still points the other way, and the manifest says so**: unapproved, `GAME_OPTION_GET_ACK` travels on raw **815**,
   which `R187237OpcodeTable.cs:297` gives to `eServer_DISCONNECT_FROM_SERVER_ACK`, and `GET_AVATAR_ACK` travels on
   raw **1555**, which is no entry's raw wire at all — so approving RX six alone buys the client a *disconnect reading*
   and a *silence*. Item 13's unnamed "third TX candidate" now has its target: logical `1746 → raw 815` — and that
   target is the *key* of pair `815 → 377`, so the `OpcodeTxResolver.cs:60-66` chain guard, read in this direction,
   refuses the three-pair set: the logout reply needs a body-level decision, not a wider table, and the packet says
   plainly that this prediction has not yet been run as a dry-run scenario. (c) **D-1 is therefore not
   sufficient for the Lobby milestone**: of the 13 replies the request-side walk predicts, 9 never appear and for 8 of
   those 9 every request that should have caused one is unreachable while `EnableRxTranslation=false` (`318←217`,
   `815←858`, `1287←217`, `1377←1004`, `1555←111/1800`, `1746←217/780`, `1816←1004`, `1960←217`), which is an
   activation-and-observation fact rather than an implementation gap — and the observation half belongs to D-3, since
   §7 keeps live Client experiments behind explicit authorization. One instrument lesson belongs here too because it
   changed a published conclusion: attributing a reply to the method holding its `WriteOP` stamp classifies *every*
   row as "outside a handler", since packet classes stamp inside their own constructors, and that tautology is what
   made earlier counts look like emitter gaps. Keyed on the `new <Class>(` call site instead, the gap is **1** wire,
   not several — `14`, whose direction conflict `LoginPathRegister.cs:52–57` already documents.

---

## 7. What completing this roadmap would and would not prove

Completing W1–W11 offline still would **not** demonstrate that R187237 is playable. Synthetic suites
prove the gates, the numbers and the dormancy invariants; only an authorized live client session
proves compatibility, and several workstreams (W7, W8, W9) additionally need captures nobody has
authorized yet. Any completion statement must therefore name the runtime evidence it is standing on,
or say plainly that it has none.
