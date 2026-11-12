# Task 13 — Increment 22 report: the burst the client actually sent, and what the guard really does with it

## 1. Objective, and the one thing that had to be true first

Increment 21 traced the Login → Lobby request sequence and made the approval lists survive their own
generator. This increment stops reasoning from the manifest and starts reasoning from **the capture**:
it replays the exact burst Client R187237 sent after login — the 15 distinct C→S raw wires observed in
`reports/Task12/evidence/capture_records.tsv` — through the shipped authorities twice: once as the server
behaves today (both gates off), once as it would behave if the candidate set were approved. The one thing
that had to be true first is that a decision about activating a mapping is a decision **about this burst**,
so the register has to be keyed to the burst and not to the 735-row enumeration, which describes what
*could* fire.

**Milestone status, stated plainly: this increment did NOT achieve Lobby entry and cannot.** It changes
what the campaign can prove about the blocker. The blocker remains owner-blocked (activation) plus
evidence-blocked (two reply bodies), and §13 says what would close each half.

## 2. Verified source baseline

| item | value |
|---|---|
| HEAD at entry | `aff6bf8` (Increment 21 report commit) |
| shipped opcode table | `AgentServer/AgentServer.Structuring.Opcode/R187237OpcodeTable.cs`, sha256 `c2d2db0ba5aa214656732bf72e4f9c5b3176a72c4642f02edd5e6fbbc13478cf` — identical at entry, after every run, and after the Release rebuild |
| `Conf.cs:201` | `ClientProfileId = "R187237"` |
| `Conf.cs:210` / `:219` | `EnableRxTranslation = false`, `EnableTxTranslation = false` |
| `R187237OpcodeTable.cs:768` / `:773` | both approval lists = `new List<KeyValuePair<ushort, ushort>>().AsReadOnly()` |
| `LoginPathRegister.cs:28` / `:33` | every descriptor built with `activationPermission: false` |
| `database/` | untouched, unmodified, unstaged |
| R187506 | frozen; nothing in this increment reads or writes it except as a tracked-CSV comparison source |

## 3. What was implemented

Two instruments, one shared runtime authority set, and their runners. **No shipped runtime source was
changed in this increment**: the diff is `tools/` plus `reports/`.

### 3.1 `tools/gen_lobby_burst_replay.js` — the lobby-burst replay register

Reads six authorities and re-derives everything it publishes: the capture (`capture_records.tsv`), the
client CSV (`csv/trgame_unpacked_opcode.csv`), the manifest (`R187237OpcodeTable.cs`), the alias-aware
enum (`Opcodes.cs`), the dispatcher (`ClientConnection.cs` — case labels, bodies, pre-login chain, `>= 8192`
reject) and every reply class under `AgentServer.Packet.Send`. 22 columns × 15 rows: today's basis
(`today_*`) and the candidate basis (`after_rx_*`) side by side, with a bounded depth-3 walk from the case
body to the `SendAsync` calls and the opcode stamped **inside the resolved reply class itself** (packet
files hold several classes), then TX-resolved against the candidate set.

Accounting, from the artifact's own header: **5 answered-today (identity) + 2 misdispatch + 8 ignored =
15 observed wires**; the candidate set moves **6** wires onto a cased handler, leaves **2** still ignored
and leaves **2** misdispatching (`111`, `363`).

### 3.2 `tools/scratch_activation_dryrun.js` + `tools/tests/ScratchActivationProbe.cs`

Dry-runs the candidate set against the *documented generator* in scratch copies only — nine scenarios
S0…S8 — and then compiles the same probe twice, once against the shipped table and once against the table
the generator carried in S1. Measured outcome: **9 scenarios: 4 carried, 5 refused, every verdict as
expected; shipped table byte-unchanged**, and the probe reports **61 checks (shipped, dormant tree)** and
**56 checks (scratch, armed tree)**.

## 4. The findings this increment exists to make

1. **`858 → 653` is activatable and durable; it costs a permanent generator NOTE, not a refusal.** An
   earlier draft of the register claimed the generator would reject that pair on regeneration. It would
   not. `carryOverProblems()` refuses only an out-of-`ushort` pair, one key approved twice with different
   targets, or a chain; manifest membership is a `NOTE`. Scenario S1 (the six RX + two TX as proposed)
   carries, all eight pairs survive, and prints one note about `(858, 653)`; S3 — the same set minus that
   pair — carries with **0** notes, which localises the note to that one pair. Its evidence is the
   cross-name route (`case Opcodes.eServer_GetGameOption:` → `LobbyHandle.Handle_GetGameOption`, client CSV
   naming wire 858 `GAME_OPTION_GET_REQ`), not the name-join.
2. **Divination `71 → 914` cannot ride with `1555 → 71`, and the toolchain says so before boot.** S2 seeds
   seven TX rows and the generator refuses with the same rule the real `OpcodeTxResolver` constructor
   throws (`OpcodeTxResolver.cs:64`). An operator editing the table is told at edit time, not at boot.
3. **`111 → 720` is structurally free (S4 carries) but is not on the Lobby path** — it is offered to the
   owner as its own yes/no, because wire 111 today misdispatches into
   `CoupleHandle.Handle_GetFamilyInfo` for a packet the client did not ask for.
4. **`363` has no candidate and a live hazard.** Absent from the manifest, no client CSV row, and today
   dispatched to `GameRoomHandle.Handle_KickPlayer`, whose first two statements read an unbounded `Int16`
   length from the frame body and request that many Big5 bytes from a 35-byte payload
   (`GameRoomHandle.cs:264`). No mapping fixes that; the retained v1 rows carry no hex body for `363`, so
   the actual length value is deliberately **not stated** anywhere in the packet or the register.
5. **`1004 → 429` answers with a wire no TX table can change.** `Handle_SetGameOption` sends
   `PackedEmptyAck`, which writes caller-supplied **1816** straight into the opcode slot:
   `PACKED(1816)/TX-BYPASS`, reason code `REPLY_WIRE_BYPASSES_TX`. Activating the TX set does not touch it.
6. **`780 → 1764` has a provable reply**: `PackedDisconnectFromServerAck`, opcode
   `eServer_DISCONNECT_FROM_SERVER_ACK`, wire **1746** today and `TX_NOT_APPROVED` — a third TX candidate
   this packet family needs, deliberately not swept into the two rows of the proposal.
7. **The pre-login chain is judged on the resolved number.** `1761` is dropped today with a
   `Pre-login opcode 1761` warning and is **allowed after `1761 → 1129`**; `217` likewise. The other four
   candidates are post-login requests, so the burst is unaffected — but a client that sent one before
   authentication would still be dropped.

## 5. Exact files added

| path | role |
|---|---|
| `tools/gen_lobby_burst_replay.js` | the register generator (authorities listed in its header) |
| `tools/scratch_activation_dryrun.js` | the nine-scenario generator dry-run, scratch copies only |
| `tools/tests/ScratchActivationProbe.cs` | the resolver probe compiled twice (dormant / armed) |
| `tools/tests/lobby_burst_replay_acceptance.js` | 31 independent re-derivation checks over the register |
| `tools/tests/scratch_activation_dryrun_acceptance.js` | 26 checks over the dry-run record, the digests and the artifact |
| `tools/run_increment22_acceptance.sh` | preflight, double regeneration, both suites, postflight |
| `tools/run_increment22_scratch_dryrun.sh` | documented regeneration path for the dry-run artifact |
| `tools/run_increment22_mutation_controls.sh` | 28 controls in a verified mirror |
| `reports/Task12/Task13/Task13_Increment22_LobbyBurstReplay.tsv` | the register artifact |
| `reports/Task12/Task13/Task13_Increment22_ScratchActivationDryRun.md` | the dry-run artifact, with both probe transcripts appended |
| `reports/Task12/Task13/Task13_Increment22_Lobby_Critical_Path_Activation_Decision.md` | the consolidated §7 owner packet |

## 6. Instrument defects found while building this, each fixed in the instrument

1. **A reason code the tool could never emit.** The register header promised `STILL_IGNORED_AFTER_RX`; no
   rule produced it. Fixed in the generator (not by deleting the promise from the vocabulary), and proven
   unchanged: the artifact regenerated byte-identically, because no row on today's burst fires it — the
   vocabulary describes a rule, not the corpus. Control **P7** now makes that suite red when the push goes.
2. **Fall-through case groups credited nothing.** A group of `case` labels shares the body under its last
   label; the first implementation of the walk did not know that, so `eServer_LOG_OUT_REQ` appeared to
   have no reply. Fixed; **P1** reproduces the bug and requires the suite to go red.
3. **A packed-ack shim credited with its neighbour class's opcode.** The serializer index took the whole
   file rather than the resolved class body, so a `WriteOP` from a different class could be attributed to
   a handler. Fixed at the index; **P2** reproduces it.
4. **The dry-run artifact was machine-relative.** The generator prints the target as
   `path.relative(root, target)`, so a deeper checkout turned `from <scratch>/S0_table.cs` into
   `from ..\<scratch>/S0_table.cs` and the committed artifact stopped being diffable. The mirror baseline
   caught this — not reasoning. The scrub now normalises any path that ends in the run's own target file
   name, and a render from the repository root and a render from a nested mirror are **byte-identical**.
   **X7** keeps that fix under control.
5. **The dry-run suite crashed instead of reporting** when the tool refused to publish a record
   (fail-closed verdict mismatch, or a tree that stopped being dormant). A refusal is now read as a record
   plus a named **A00** finding, so "the guard changed" and "the harness broke" stay distinguishable.

## 7. Tests and controls

| suite | checks | notes |
|---|---|---|
| `lobby_burst_replay_acceptance.js` | **31/31** | its own parsers for capture / CSV / manifest / enum / dispatcher / serializers; measures 20 handler claims and 17 reply tokens |
| `scratch_activation_dryrun_acceptance.js` | **26/26** | record shape, carried pairs, set arithmetic, digests, 14 live source hashes, guard text, both transcripts, E01–E05 |
| `run_increment22_acceptance.sh` | exit 0 | regenerates the register twice into temp and requires byte equality with the committed artifact; both suites; pre/post dormancy |
| `run_increment22_mutation_controls.sh` | **28 controls, 28 `ok`** | 9 register-instrument rules (P1–P9), 4 shipped authorities (A1–A4), 9 generator/tool guards (X1–X9), 6 artifact claims (Y1–Y6); every one able to make its suite red; 13 guarded hashes identical after the run |

No expectation was relaxed to reach green. The two controls that initially reported `harness broke` (X1–X5)
were fixed by making the *suite* able to read a refusing tool (§6.5) and by correcting twelve sed programs
that had silently mutated nothing or destroyed their target's syntax; the suites' assertions were not touched.

## 8. Regression sweep and build

* **30/30** `tools/run_*.sh` green (every inherited runner plus this increment's three).
* Release rebuild `MSBuild.exe TR_SERVER.sln -t:Rebuild -p:Configuration=Release`: **exit 0, 0 errors,
  123 warnings** — the inherited baseline, none introduced.
* Shipped table hash identical before and after both the sweep and the build; both gates still `false`;
  both approval lists still the empty initializer; every descriptor still `activationPermission: false`.
* `database/` untouched. No client, server, socket, packet, login, capture, gate or permission was used.

## 9. Limitations recorded deliberately

* The register proves what the shipped code **would decide**, from source and the retained capture. It is
  not a runtime test: no process was started, so it is level 1/2/3 evidence, never 5, 6 or 7.
* Two reply bodies stay unknown: `GAME_OPTION_GET_ACK` (`815 → 377`) and `GET_AVATAR_ACK` (`1555 → 71`).
  The corpus holds **176** server→client rows with recorded bytes and **none** of them is either reply on
  either wire, so this is a missing session, not a missing tool: the capture cap is `65536`
  (`bin/settings.ini:37`), which these replies fit inside.
* `363` cannot be resolved by any mapping and its `Handle_KickPlayer` length field is unbounded; reported,
  not edited.
* The `last` trailer is reported as a finding, not edited: `Account.cs:1044` passes a hardcoded `10`,
  `GameOptionGetAck.cs:20` accepts `last` and discards it, and `GET_AVATAR_FAIL_ACK.cs:12` accepts it,
  never writes it, and stamps the **success** opcode. Only a capture decides whether R187237 validates it.
* `1761`'s inline case body is labelled `REPLY_NOT_PROVEN_BY_WALK` rather than guessed.

## 10. Remaining blockers

1. **OWNER — activation decision** for RX six + TX two (digests `2e7cb3af…db606` and `d11adacf…be293b`),
   packaged once in `Task13_Increment22_Lobby_Critical_Path_Activation_Decision.md`.
2. **EVIDENCE — two reply bodies** need one authorized capture session that reaches the Lobby screen.
3. **HAZARD — `363`** needs either an owner decision to gate it out or evidence of what the client meant.
4. With 1–3 closed, Priority 1 (connect) → Lobby remains unproven; nothing in this campaign may claim it.

## 11. Next executable increment

Dependency-ready work that needs no authority: with the burst keyed, the two wires the burst leaves
`IGNORED` with no candidate (`1599`, `2306`) and the two that stay misdispatched (`111`, `363`) are the
remaining observed surface, and `1599`/`2306` are post-login frames whose handler is unknown to this
campaign's registers. The honest next step is a **depth-1 read of the reply side of the same burst**: the
register walks request→reply for the six candidates; the sibling instrument walks reply→client acceptance,
which static source reading cannot settle. If that read keeps producing unknowns, the campaign stops
generating registers and asks for the capture session rather than manufacturing a body for it.
