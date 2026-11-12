# Task 13 — Increment 23 report: the reply side of the observed lobby burst

## 1. Objective, and what this increment had to be keyed to

Increment 22 walked the requests Client R187237 was captured sending and predicted the replies the
shipped code would make. This increment walks the other half: it registers the **23 distinct S→C raw
wires the server actually put on that socket** (`reports/Task12/evidence/capture_records.tsv`, 229 rows)
and asks, for each one, what the client's own reading authorities say it means, whether the TX set under
review would move it, and whether the request-side walk predicted it at all.

The point of doing it in this direction is a decision the owner has to make: `EnableTxTranslation` is a
set question, and the only set proposed so far is two pairs (`815→377`, `1555→71`). Whether that set is
safe is not answerable from the request side — it is answerable only against replies the client really
received.

**Milestone status, stated plainly under the Scope Correction: this increment did NOT make the Client
reach the Lobby and, on its own, cannot.** Reaching Lobby requires (a) mapping activation and (b) a live
Client session, and both are owner-gated — §4 of the Master Task keeps activation outside this campaign's
authority, and §7 keeps "No live Client/Server experiments may be performed until the owner explicitly
authorizes them", which the Scope Correction §4 leaves unchanged. Nothing here changed shipped runtime
source. What this increment does is convert the Lobby question from an argument into two measured numbers,
and they are the two numbers §5 of the Scope Correction asks the report to stand on:

* the TX two-pair claim **touches 0 of the 23 observed replies** — so it is safe on observed traffic, and
  it is also *not* what the observed burst is waiting for;
* of the 13 replies the request-side walk predicts for that burst, **9 were never sent**, and for **8 of
  those 9** every request that should have caused them is one the shipped dispatcher does not reach while
  `EnableRxTranslation=false` — the handlers exist; they are unreachable. The gating half of Lobby is RX.

## 2. Verified source baseline

| item | value |
|---|---|
| HEAD at entry | `e2306d5` (Increment 22 report commit) |
| shipped opcode table | `AgentServer/AgentServer.Structuring.Opcode/R187237OpcodeTable.cs`, sha256 `c2d2db0ba5aa214656732bf72e4f9c5b3176a72c4642f02edd5e6fbbc13478cf` — identical at entry, after the acceptance run, after the 9-control run, and after the regression sweep |
| `AgentServer/AgentServer/Conf.cs:201` | `ClientProfileId = "R187237"` |
| `Conf.cs:210` / `:219` | `EnableRxTranslation = false`, `EnableTxTranslation = false` |
| `R187237OpcodeTable.cs:768` / `:773` | both approval lists = `new List<KeyValuePair<ushort, ushort>>().AsReadOnly()` |
| `LoginPathRegister.cs:28` / `:33` | every descriptor built with `activationPermission: false` |
| manifest | 735 entries / 735 distinct raw / 735 distinct logical / 0 duplicates (re-measured, section 7 `MEAS F`) |
| `database/` | untouched, unmodified, unstaged |
| R187506 | frozen; read only as a tracked-CSV comparison source |

## 3. What was implemented

One instrument, its suite, and its two runners. The diff is `tools/` plus `reports/`; **no shipped runtime
source changed**.

`tools/gen_lobby_reply_side.js` → `reports/Task12/Task13/Task13_Increment23_LobbyReplySide.tsv`,
**23 rows × 26 columns** behind 73 note lines. It reads seven authorities and re-derives every cell on
every run: the capture, the client CSV (`csv/trgame_unpacked_opcode.csv`), the manifest, the alias-aware
enum (`Opcodes.cs`), the whole `AgentServer/` emitter tree (`WriteOP(Opcodes.X)` stamps), the shipped
register (`LoginPathRegister.cs`), `Conf.cs`, and Increment 22's artifact for the coverage join. The
column families are: what the socket shows (`capture_rows`, `rows_with_body_bytes`, `distinct_pkt_len`,
`time_span`), what the server meant (`server_intent_enum`, `manifest_pair_for_intent`, `tx_basis`), what
the client would make of it (`wire_client_expects_for_this_intent`, `client_read_of_this_raw`,
`today_client_outcome`, `after_tx_candidate_outcome`, `full_tx_activation_changes_wire`), who makes the
reply (`emitter_classes`, `emitter_sites`, `emission_path`, `producer_sites`, `producer_files`), and the
calibration (`shipped_register_descriptor`, `predicted_by_observed_request`, `reason_codes`).

`tools/tests/lobby_reply_side_acceptance.js` — **24 checks (A1–A4, B1–B4, C1–C3, D1–D3, E1–E2, F1–F3,
G1–G5)**, written as an independently implemented second reading of the same authorities rather than as a
re-run of the generator's code.

`tools/run_increment23_acceptance.sh` — dormancy preflight, two regenerations into temp paths with byte
equality against the committed artifact, this increment's suite, **Increment 22's suite with its own
artifact hash guard**, and the postflight hash. `tools/run_increment23_mutation_controls.sh` — **9
controls** in a byte-verified `$TEMP` mirror: 6 instrument rules (M1–M6), 2 shipped authorities (A1–A2),
1 hand-edited artifact cell (R1), with 10 files re-hashed after the run.

## 4. The findings this increment exists to make

1. **The 23 observed replies split 6 identity / 17 reshuffled on the TX axis, and the client's own
   authorities settle 12 of them and leave 11 undecided.** 6 are read exactly as intended (`2, 9, 14, 16,
   18, 2125`), **6 collide** — raw `557→1095`, `672→1370`, `850→717`, `896→1909`, `967→569`, `984→1188`,
   i.e. the client's own CSV names that raw wire a different server semantic than the number our manifest
   says the intent resolves to — and **11 are undecided** because
   the manifest holds no raw key for them at all (`160, 358, 1001, 1010, 1091, 1200, 1385, 1420, 1465,
   1624, 1958`). Zero rows are ambiguous. That is the honest size of the reply-side unknown.
2. **The TX set under review touches 0 of the 23 observed replies.** Both `815` and `1555` are replies the
   server never sent in this capture, so approving the two pairs disturbs nothing the client was observed
   to receive. The other question — what *full-table* activation would do — is a different number and is
   published separately: it would move **17** of the 23 and leave **6** already correct. Nothing in this
   increment proposes full-table activation; the 17 is published so nobody has to infer it. Necessity,
   though, reads the other way, and the manifest is what says it: unapproved, logical `815` travels on raw
   **815**, which `R187237OpcodeTable.cs:297` assigns to `eServer_DISCONNECT_FROM_SERVER_ACK`, and logical
   `1555` travels on raw **1555**, which is **no entry's raw wire at all**. It also closes a loose end
   Increment 22 left open: that reply's own third TX candidate now has a target — logical `1746` → raw
   `815` — and that raw value *is* the key of pair `815 → 377`, so the chain guard at
   `OpcodeTxResolver.cs:60-66` refuses the three-pair set. That last clause is a rule-level read, not yet a
   measured scenario, and it is labelled as such wherever it appears.
3. **Reply coverage is the Lobby-facing number, and it points at RX.** Of the 13 distinct reply numbers the
   request-side walk predicts for the observed burst, **4 were seen** on the socket (`9, 16, 18, 557`) and
   **9 never were** (`3, 318, 815, 1287, 1377, 1555, 1746, 1816, 1960`). For **8 of those 9**, every
   request that should have caused the reply is `IGNORED_TODAY` or `MISDISPATCH_TODAY` in Increment 22's
   register — `318←217`, `815←858`, `1287←217`, `1377←1004`, `1555←111/1800`, `1746←217/780`,
   `1816←1004`, `1960←217`. The handler exists and is unreachable while `EnableRxTranslation=false`. The
   ninth, `3←1/217`, hangs off a request that *is* answered today, so its absence is a capture-coverage or
   conditional-branch question, and the artifact says it cannot separate those two rather than guessing.
4. **A stamp is not a producer.** The first version of this register classified every reply by the method
   containing its `WriteOP`, and packet classes stamp their opcode **inside their own constructors** — so
   22 of 23 rows came out "outside a handler", a tautology that looked like a finding. Attribution is now
   the `new <Class>(` call site, with the stamp's own method used only for the inline stampers that build
   no class (`AgentServer.Database/DBInit.cs`, `ServerSettingHolder.cs`). Measured on the 23 rows: **13
   produced inside a `Handle_*` method, 9 outside one, 1 with no producer anywhere**. Control M1 reproduces
   the original bug and requires the suite to go red.
5. **The "5 wires have no emitter" gap closes to 1.** 4 of the rows previously reported as emitter-less are
   stamped from `DBInit.cs` / `ServerSettingHolder.cs` — DB-driven pushes and settings hand-offs with no
   request behind them. Exactly **one** observed reply, wire **14**, has no `Opcodes.`-qualified stamp
   anywhere in the tree, which is precisely what `LoginPathRegister.cs:52–57` already documents: wire 14 is
   declared Rx and no emitter, dispatch case or serializer for it exists here. Its row carries
   `NO_EMITTER_IN_TREE` and `REGISTER_DECLARES_RX_FOR_AN_S_TO_C_WIRE`, not a guess.
6. **The shipped register speaks about 5 of the 23 replies, and one of those five contradicts the socket.**
   `Tx(2,2)`, `Tx(9,9)`, `Tx(16,16)`, `Tx(18,18)` agree with the capture; the fifth descriptor on an
   observed S→C wire is `Rx(14,14)`. That is a direction claim, not a numbering claim, and it is reported
   as a disagreement rather than reconciled silently.
7. **The vocabulary is honest about the corpus.** 13 distinct reason codes fire on these 23 rows out of the
   20 the header declares; the header declares rules, not a tally, and G2 requires that every declared code
   still have a rule that can produce it.

## 5. Exact files added

| path | role |
|---|---|
| `tools/gen_lobby_reply_side.js` (533 lines) | the reply-side register generator |
| `reports/Task12/Task13/Task13_Increment23_LobbyReplySide.tsv` (97 lines: 73 notes + header + 23 rows) | the register artifact |
| `tools/tests/lobby_reply_side_acceptance.js` (566 lines) | 24 independent re-derivation checks |
| `tools/run_increment23_acceptance.sh` (91 lines) | preflight, double regeneration, both suites, postflight |
| `tools/run_increment23_mutation_controls.sh` (182 lines) | 9 controls in a byte-verified mirror |

Implementation commit `57613a6`; this report, its roadmap row and its log entry are their own docs commit.

## 6. Instrument defects found while building this, each fixed in the instrument

1. **Constructor-as-producer** (§4.4) — the one defect that would have published a false conclusion, fixed
   and pinned by M1.
2. **A suite that could not read its own paths.** `read()` joined the repo root to constants that were
   already absolute (`ENOENT D:\…\D:\…`), and the `Conf.cs` constant pointed at
   `AgentServer.Structuring.Opcode/Conf.cs` when the shipped file is `AgentServer/AgentServer/Conf.cs`.
3. **A clock that does not exist.** The time columns first used `timestamp_utc`; `capture_records.tsv` has
   no global clock in that column, so `time_span` is now first-to-last over the capture's own `time` values,
   with the generator's `/^\d/` filter re-implemented rather than assumed, and `distinct_pkt_len` keeps
   non-numeric values exactly as the generator does (A2, A3).
4. **Reading a doc comment as a declaration.** The gate check first matched `Conf.cs:207`'s *comment* "Set
   EnableRxTranslation=true in" and would have asserted a runtime state from prose. It now matches only the
   declaration `public static bool <name> = (true|false);` (`tools/tests/lobby_reply_side_acceptance.js:223`).
   This is the stale-in-source-comment trap this project has recorded before, now caught in the instrument.
5. **Substring reason codes.** `NOT_PREDICTED_BY_OBSERVED_REQUEST` contains `PREDICTED_BY_OBSERVED_REQUEST`,
   so `includes()` on the cell was satisfied by the negation. Whole-token matching via `hasCode()`
   (`:84`) replaced it at all five call sites.
6. **A wrong premise about what the register claims.** C1 first compared the candidate set against *every*
   `Tx(...)` descriptor; the identity rows `Tx(2,2)`, `Tx(9,9)`, `Tx(16,16)`, `Tx(18,18)` are not claims
   that anything should move. The check now derives the claims as the register's **non-identity** Tx pairs
   minus the excluded Divination pair, and cross-reads the header's own `[815→377, 1555→71]`.
7. **Two controls that were not controls.** M1 as first written was behaviourally equivalent after the
   §4.4 fix — a mutant that cannot make a suite red tests nothing, so it was replaced with the rule it
   actually pins. Part 2 first expected the suite to report a *derivation* mismatch when a shipped authority
   (CSV, enum) was tampered with; both the generator and the suite re-read the same tampered authority, so
   the honest failure is G1, *the committed artifact went stale*. The runner's expectations and title now
   say "must go stale, not quietly re-derive".
8. **Nine sed programs that mutated nothing or destroyed their target.** Under `sed -E`, literal `(`, `)`,
   `[`, `]` and `$` are metacharacters, `|` cannot be both the delimiter and a literal, and an unescaped
   `||` in a pattern is an empty-branch alternation that matches every line — one such program produced
   `if (false) made.add'use strict';` and corrupted its target. Every program is now verified by running it
   and `node --check`-ing the result before it is wired into a control, and the runner is gated by `bash -n`.

No expectation was relaxed to reach green: the two controls that first reported `harness broke` were fixed
in the harness and in the sed programs, not in assertions.

## 7. Tests and controls

| suite | checks | notes |
|---|---|---|
| `lobby_reply_side_acceptance.js` | **24/24** | its own parsers over capture / CSV / manifest / enum / emitter tree / register / `Conf.cs` / Increment 22 artifact; measures the 6-6-11 reading split, the 0-of-23 TX claim, the 17-row full-table figure, 13/9/1 producers, the 13-predicted / 4-seen / 9-never coverage join, the 735 bijection and 13-of-20 codes |
| `run_increment23_acceptance.sh` | exit 0 | regenerates twice into temp, requires byte equality with the committed artifact, runs this suite **and Increment 22's 31 checks** with its artifact hash guard, and re-hashes the shipped table before and after |
| `run_increment23_mutation_controls.sh` | **9 controls, 9 `ok`** | M1→D1, M2→A1, M3→B3, M4→C1, M5→G2, M6→G3, A1→G1, A2→G1, R1→G1; each required to go red on a *named* check; mirror byte-verified for 3 instruments + 7 authorities and the real tree re-hashed at the end |

## 8. Regression sweep and build

* **32/32 `tools/run_*.sh` green** — every inherited runner plus this increment's two, run after the
  instrument was committed (`57613a6`) and in three sequential chunks so nothing wrote to a shared log.
  Zero red.
* **No Release build was required, and none is claimed**: this increment changed no `.cs` file, so there is
  no compiled behaviour to re-verify. What replaces it is the direct state check, done again after the sweep:
  shipped table sha256 `c2d2db0ba5aa214656732bf72e4f9c5b3176a72c4642f02edd5e6fbbc13478cf` (unchanged), both
  approval lists still the empty initializer (`grep -c … = 2`),
  `Conf.cs:201` `R187237`, `:210` `EnableRxTranslation = false`, `:219` `EnableTxTranslation = false`.
* `database/` untouched. No client, server, socket, packet, login, capture, gate or permission was used at
  any point in this increment.
* **One thing the sweep found that this increment did not expect**: `run_increment22_scratch_dryrun.sh`
  rewrites `Task13_Increment22_ScratchActivationDryRun.md` with **CR bytes in different places** than the
  committed file. The two are identical after CR stripping (`diff <(tr -d '\r' …) <(tr -d '\r' …)` clean,
  393 CR-bearing lines in both), so it is an EOL artefact of how that runner appends the two probe
  transcripts, not a changed number — but it means that artifact is **not byte-stable across regeneration**,
  unlike the two TSV registers whose runners do require byte equality. The working copy was restored to the
  committed bytes rather than committed as a line-ending churn, and the gap is reported instead of papered
  over: the fix, if this campaign is ever asked for one, belongs in that runner's transcript append, and no
  Increment 22 or 23 assertion had to be relaxed to get here.

## 9. Limitations recorded deliberately

* **Verification level.** This is level 1/2/3 evidence — source, synthetic re-derivation, regression. No
  process was started, no socket opened, no packet sent, no login performed, no capture produced, no gate
  opened, no approval entry added, no permission granted. It is not level 5, 6 or 7, and it does not show
  what the client does with any reply; it shows what the shipped code decides and what the retained
  authorities say the client expects.
* **23 rows is one capture's worth of replies.** They come from `intercept/`, `opcodes_seen/` and
  `protocol_dump/` sources across 2026-11-08…09 plus undated rows; `rows_with_body_bytes` is a byte count,
  so a wire with 0 was seen as an opcode only, and 6 of the 23 rows carry no body bytes at all. Absence of
  a reply from this corpus is not proof the server cannot send it.
* **11 undecided readings stay undecided.** Our manifest has no raw key for those numbers, so no static
  authority in this tree can say what the client expects there; only the client's own behaviour (a live
  session) or a mapping authority from the newer builds can.
* **6 collisions are name-level.** They are disagreements between the client CSV's name for a raw wire and
  our manifest's pair for the intent — real, reproducible and decision-relevant, but not proof the client
  misbehaves, because the CSV is a name authority, not a behavioural one.
* **The coverage join cannot separate capture-coverage from conditional-branch** for reply 3 (§4.3), and it
  stops at the synchronous walk: an actor hand-off (`ServerStatus.LBServerActor.Tell`) or a DB-driven push
  produces replies the request walk does not predict by design.
* **Wire 14's direction conflict is reported, not resolved** (§4.5); resolving it is Increment 17's owner
  ruling (BLK/W10-W11 row 17), not a register edit.

## 10. Remaining blockers

1. **OWNER — RX activation** for the six Lobby-path pairs. This increment moves the decision but does not
   soften it: 8 of the 9 replies the burst is missing are gated by `EnableRxTranslation`, so nothing on the
   observed Lobby path becomes reachable without it.
2. **OWNER — TX scope.** The two-pair claim is now proven collateral-free on the observed traffic (touches
   0 of 23), and the third candidate the same family needs (`1746`, for `780→1764`) is registered on the
   reply side too — as an observation, not a proposal.
3. **OWNER — authorization for the live Client session.** Under the Scope Correction, Lobby must be *seen*.
   §7 of the Master Task forbids the experiment until the owner authorizes it, and the correction keeps that
   rule.
4. **EVIDENCE — the two unknown reply bodies** (`GAME_OPTION_GET_ACK` `815→377`, `GET_AVATAR_ACK`
   `1555→71`) — need the authorized capture session; the corpus holds 176 S→C rows with bytes and none is
   either reply. Do not invent these bodies.
5. **HAZARD — `363`** stays unfixable by any mapping and is reported, not edited.

## 11. The no-gate route, considered and rejected

There is a way to make the numbers line up without touching a gate: renumber the shipped `Opcodes.cs`
members to the R187237 wire values, so identity dispatch reaches the right handler with both translations
off. This campaign considered it and does not take it. It would do by editing constants exactly the thing
§4 reserves to the owner — "Do not treat this task as permission to activate mappings" — while removing the
one mechanism (`mappingApplied`, the descriptors, the chain guards) that makes each decision visible and
reversible; it would also break the R186632 numbering the rest of the tree still reasons in and mix the two
bases the whole §4 discipline exists to keep apart. An activation the owner has not signed is not ours to
smuggle in through an enum.

## 12. Next executable increment

Under the Scope Correction's §3 and §5, the campaign stops generating registers for this milestone. The
reply-side read the previous report promised is now delivered, and it did what §11 of Increment 22 said it
would: it stopped producing new static unknowns about the Lobby path and pointed the remaining ones at
owner authority. The next executable step is therefore the owner's answer to
`Task13_Increment23_Lobby_Activation_and_LiveTest_Decision.md`, which is one consolidated request for
(i) the RX set, (ii) the TX scope, and (iii) the live Client session — and, once answered, implementing
whatever the answer permits and re-measuring Lobby against a real session rather than against a register.
