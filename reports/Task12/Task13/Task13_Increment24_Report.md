# Task 13 Increment 24 — the limited Lobby activation, executed

Owner authority: **OWNER AUTHORIZATION — LIMITED LOBBY MAPPING / INCREMENT 24** (sections 1–7).
Scope correction in force: Connection → Login → Authentication → Character Flow → **Lobby**, and stop there.

Implementation commit: **`ad1243f` — "Task 13 Increment 24: activate the authorized RX four and TX two"**
(76 files, 7721 insertions, 1159 deletions; 3 files under `AgentServer/`, 67 under `tools/`, 6 registers/artifacts).
This document is the delivery side of that commit pair.

---

## 0. The answer, before the evidence

The authorized set is **live in the shipped code**. All ten mandatory pre-activation validations were run,
twice — once against the dormant tree and once against the armed one — and both runs returned
**9 PASS, 1 FINDING, 0 FAIL**, so section 2's condition ("If any validation fails, DO NOT activate") was met
and section 3's authorization was exercised for exactly RX 4 + TX 2 and nothing else.

What this increment does **not** answer is the milestone question. The Client has not been started. No live
session was run, because section 5 conditions it on the owner being ready to operate the Client, and that
coordination has not happened yet. So:

> **R187237 does not reach the Lobby as far as this repository can prove.** The mapping decision that blocked
> fourteen increments is closed; what remains is a RUNTIME-BLOCKED unknown — whether the armed server actually
> lands the real Client on the Lobby screen — and only the authorized session can settle it. This report does
> not claim the Client is playable, does not claim any screen was reached, and does not promote a static
> prediction into observed behaviour.

---

## 1. §7.1 — the exact RX and TX mappings activated

### RX — raw wire → logical enum (4 pairs, ingress, gated by `Conf.EnableRxTranslation`)

| raw | logical | name as recorded in the manifest | where it lands in the dispatcher | descriptor permission |
|---|---|---|---|---|
| `217` | `716` | `eServer_GET_SERVER_TIME_REQ` | `LobbyHandle.HandlePingTime` (cased) | granted |
| `858` | `653` | `eServer_GAME_OPTION_GET_REQ` ⇒ `eServer_GetGameOption` (cross-name route) | `LobbyHandle.Handle_GetGameOption` (cased) | granted |
| `1761` | `1129` | `eServer_LIVE_MSG` | inline stamp site, no `Handle_*` method (cased) | granted |
| `1800` | `1203` | `eServer_GET_AVATAR_REQ` | `ItemHandle.Handle_GetCurrentAvatarInfo` (cased) | granted |

### TX — logical enum → raw wire (2 pairs, egress, gated by `Conf.EnableTxTranslation`)

| logical | raw | name | descriptor permission |
|---|---|---|---|
| `377` | `815` | `eServer_GAME_OPTION_GET_ACK` | granted |
| `71` | `1555` | `eServer_GET_AVATAR_ACK` / `GET_AVATAR_FAIL_ACK` | granted |

Nothing else was activated. The two approval lists are exactly these six pairs, the gates are exactly two
booleans, and the descriptors that carry permission are exactly six (`Rx 4 / Tx 2`), which is the number the
single authority in the repository prints:

```text
$ node tools/approved_activation_set.js
approved_activation_set: ARMED_APPROVED — armed rx=4 tx=2 gates=on/on permitted=6
  gates          rx=true tx=true (authorization: rx=true tx=true)
  ApprovedRxEntries  217->716 858->653 1761->1129 1800->1203   authorized: 217->716 858->653 1761->1129 1800->1203
  ApprovedTxEntries  815->377 1555->71   authorized: 815->377 1555->71
  permitted        Rx 4 / Tx 2   authorized: Rx 4 / Tx 2
```

That tool is the **only** place a reader of this repository should get this answer from, and it is a reader:
it opens no gate and grants nothing, it parses the shipped bytes and compares them to the authorized set held
in its own source. Its `--flags` mode is what every probe and controls runner in `tools/` now receives, so a
test can no longer disagree with the shipped tree by accident.

### Section 4 exclusions — all still excluded, measured not asserted

`1004→429`, `780→1764`, `111→720`, `363`, the Divination TX `71→914`, full-table activation and "anything
else": validation V07 read the two lists off the disk and reported `section 4 exclusions found live: none`,
and V06 proved the loudest one is enforced by code rather than by this document — adding `71→914` to the
authorized TX set makes the **shipped** chain guard throw
`TX mapping chain detected: logical 1555 -> raw 71 is itself a logical key`.

No unresolved `SET_GAME_OPTION` or `LOG_OUT` response path was touched, because none was approved and none
was needed for these six pairs.

---

## 2. §7.2 — the digests calculated for this set

Computed by compiled C# (`AgentServer/AgentServer.Structuring.Opcode/ActivationCandidateSet.cs`, run as the
shipped-mode probe by `tools/run_increment24_validation.sh` step 3a), not by JavaScript. `tools/activation_validate.js`
reads the values out of the probe transcript and refuses to re-implement the fingerprint — a second
implementation would be a second authority, and two authorities disagreeing is the class of defect
Increment 21 named.

| what | digest | population |
|---|---|---|
| **RX 4, this set** | `c00bdbacb922bfdbb8cad8d6d03cdd403588a15b1f250bc2665b6da92ce27aab` | `members=4 translate=4`, `permitted=4/4`, `registered=True` |
| **TX 2, this set** | `d9b00eddaceee0394f6f40859c80f7e2a79e680565979589e53f097288b0961d` | `members=2 translate=2`, `permitted=2/2`, `registered=True` |
| inherited six-RX digest — **must not be reused** | `e331ff9ab87b0eebe3fb0469da45e7d3887d88f06f9ff116cb3431031118d947` | differs from RX 4 above |
| inherited two-TX candidate digest — **must not be reused** | `0660eb5124ea7d18a78679b7fb1bd998213a4697817f360a0de24857230b87a5` | differs from TX 2 above |

These are **fresh** values, as section 2 required. They are also **stable**: a scratch-mode compile — which
fingerprints the generator's own carried output rather than the hand-placed shipped bytes — reproduced both
digests exactly, and `reports/Task12/Task13/Task13_Increment24_ScratchActivationDryRun.md` labels them
`rx4 reproduced` / `tx2 reproduced`. The conclusion the evidence supports is narrow and worth stating: a
digest here fingerprints **the proposal**, not the file it was written into.

**One limit on that sentence, found by reading the digest code rather than by trusting two records.**
`MemberIdentity` writes `d.ActivationPermission` into the hash
([ActivationCandidateSet.cs:143](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/ActivationCandidateSet.cs#L143),
inside `ComputeDigest` at
[:167-186](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/ActivationCandidateSet.cs#L167-L186)),
so the digest fingerprints the proposal **together with the permission state of its descriptors**. That is why
the same four RX pairs carry `28cca84b…` in the dormant Pre record and `c00bdbac…` in the armed Post record,
and why the two inherited must-not-reuse labels moved too (`2e7cb3af…`/`d11adacf…` before,
`e331ff9a…`/`0660eb51…` after). No comparison in either record is invalid — each was computed against values
recomputed in its own state — but a digest is **not portable across an activation**, and nobody should diff a
pre number against a post number and read the difference as a set change. The set did not change: V02's pair
list is identical in both records, character for character.

---

## 3. §7.3 — the generator NOTE for `858 → 653`

The owner accepted this permanent NOTE conditionally: the generator must stay fail-closed and the NOTE must be
narrowly scoped. Both conditions were checked, and one of the owner's premises about the NOTE turned out to
be wrong in a way that does **not** affect the activation but does affect future ones.

The NOTE, verbatim as the toolchain prints it:

```text
NOTE  ApprovedRxEntries: (858, 653) is not a row of the name-matched manifest
      (a cross-name route such as GAME_OPTION_GET_REQ=>GetGameOption is expected to be absent from All)
```

Scope: it names one pair. It is emitted from the carry-over path of
[tools/gen_r187237_opcode_table.js:162](file:///D:/TRTH_SERVER_20261028-main/tools/gen_r187237_opcode_table.js#L162),
and it is genuinely a `NOTE`, not a `problem`: `carryOverProblems()`
([:71](file:///D:/TRTH_SERVER_20261028-main/tools/gen_r187237_opcode_table.js#L71))
sorts identity and manifest-absence items into `notes` and domain / ambiguity / chain items into `problems`,
and line
[:161](file:///D:/TRTH_SERVER_20261028-main/tools/gen_r187237_opcode_table.js#L161)
`if (problems.length) throw new CarryOverError(...)` — regeneration **stops** on a real problem. That is the
fail-closed half, and it holds: scenario S9, seeded with exactly the authorized set, carried with one NOTE and
`owner_approval_match=true`, writing `RX 217->716 858->653 1761->1129 1800->1203 TX 815->377 1555->71`.

The narrow-scoping half is where the premise is wrong. V09's finding line:

```text
S10 (authorized set + the section 4 exclusion 1004->429) carried with 1 NOTE —
this is the finding: the toolchain CARRIES a widening, so the NOTE is not the guard
```

So the NOTE does **not** prevent a wider set from surviving regeneration — it merely annotates a pair the
name-matched manifest does not contain. What actually prevents widening is **membership comparison**, and it
is in four independent places: V07 of the validator (shipped lists vs the authorized set), C04 of the dry-run
suite (a carried scratch table vs the authorization), F04/F05 of the probe (bytes read off the disk), and the
approval-carry-over suite (39/39 green, proving regeneration cannot *add* a pair). The owner's condition is
met, but by the guards rather than by the NOTE — recorded here so nobody later treats the NOTE as a safety
property.

---

## 4. §7.4 — pre- and post-activation validation results

| | pre-activation | post-activation |
|---|---|---|
| artifact | [Task13_Increment24_PreActivationValidation.md](file:///D:/TRTH_SERVER_20261028-main/reports/Task12/Task13/Task13_Increment24_PreActivationValidation.md) | [Task13_Increment24_PostActivationValidation.md](file:///D:/TRTH_SERVER_20261028-main/reports/Task12/Task13/Task13_Increment24_PostActivationValidation.md) |
| authorization state read from the shipped bytes | **DORMANT** — both gates false, both lists empty, no descriptor permitted | **ARMED_APPROVED** — rx=4 tx=2 gates=on/on permitted=6 |
| verdict | **ACTIVABLE-WITH-FINDINGS** — 9 PASS, 1 FINDING, 0 FAIL | **ACTIVABLE-WITH-FINDINGS** — 9 PASS, 1 FINDING, 0 FAIL |

All ten owner validations, both runs: `V01` re-read source/repo · `V02` built the candidate set pair by pair ·
`V03` fresh digests · `V04` dry-run + regression/acceptance · `V05` TX chain guard accepts exactly the two-entry
set · `V06` `71→914` excluded and no collision introduced · `V07` no unapproved mapping · `V08` the `363`
hazard — **FINDING** · `V09` the NOTE does not widen · `V10` files/digests/results recorded.

### The one FINDING, stated as the owner has to rule on it

V08 asks the toolchain to verify that the `363` hazardous dispatch "remains gated out". **That property is one
the source never had, so the validation cannot be satisfied as worded.** What was measured instead:

- `363` is in no approval list, is not an approved pair, and grants no descriptor — so this activation neither
  adds nor enables it. *Confirmed.*
- `eServer_KICK_PLAYER_REQ = 363` in [Opcodes.cs:375](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/Opcodes.cs#L375),
  and its `case` label at [ClientConnection.cs:1096](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Network.Connection/ClientConnection.cs#L1096)
  is unconditional — no gate of its own.
- Before login, the pre-login frame filter at
  [:460](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Network.Connection/ClientConnection.cs#L460)
  does not exception the kick opcode, so a logged-out connection is dropped before the switch; after login the
  switch runs it. Reachability is therefore identical before and after this activation.
- The approval lists gate **translation**, and translation happens before the dispatch
  (`Profile.Rx.Resolve` at [:436](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Network.Connection/ClientConnection.cs#L436),
  `switch ((Opcodes)…)` at
  [:482](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Network.Connection/ClientConnection.cs#L482)).
  They cannot gate a case label.

Closing `363` would mean editing dispatch code, which section 3 does not require and section 4 does not
approve. It is reported for a ruling, not fixed silently, and **not counted as green**. The two files that
would have to change for it are hash-guarded in this very record and came out byte-unchanged
(`ClientConnection.cs 3ae068b1…`, `Opcodes.cs 21fde35c…`).

### Reproducibility, re-measured after the implementation commit

Section 2's results are only useful if they describe the tree rather than the moment. Re-running
`tools/run_increment24_validation.sh` on `ad1243f`, pointed at a scratch artifact so the shipped records stay
untouched, produced a render that differs from the committed Post record on **exactly two lines**, both
tree-metadata:

```text
< - Tree: `master@ad1243f`, 6 `git status --porcelain` line(s)
> - Tree: `master@48aaa88`, 81 `git status --porcelain` line(s)
```

and the matching V01 evidence line with the same two fields. Every verdict, every digest, every suite footer,
the controls count and the whole file/hash table are byte-identical. An earlier pair of renders had differed
the same way by `81` vs `72` porcelain lines; that older console record no longer survives on disk, so the
post-commit render above is the claim and `72` is offered only as the observation it was. A porcelain count is
tree metadata, not a verdict — this increment's own artifacts appear in the tree as untracked lines.

### Suites and build behind V04, post-activation

```text
green  authorization-module: 40/40 authorization-module checks passed — tree state ARMED_APPROVED
green  dry-run-instrument:   37/37 scratch dry-run checks passed (tool: shipped) — tree state ARMED_APPROVED
green  approval-carryover:   39/39 approval-list carry-over checks passed (generator: shipped) — ARMED_APPROVED
green  lobby-burst-replay:   31/31 lobby-burst replay checks passed (generator: shipped)
green  lobby-reply-side:     26/26 lobby_reply_side checks passed
green  citation-integrity:   OK - all section A-H checks passed
green  mutation-controls:    guarded hashes identical after the run; controls: 28/28 ok
dry-run record: 12 scenarios, 7 carried, 5 refused, 0 not matching their own expectation
```

Full regression sweep over every `tools/run_*.sh` in the repository — 33 runners: **32 green, 1 red**.
The red is expected and is not a mapping failure:

```text
EXIT(1) run_increment22_scratch_dryrun
  → "An activation exists in the shipped tree; these scratch scenarios would no longer describe it."
```

That runner's own fail-closed preflight refuses to replay *dormancy* scenarios against an *armed* tree. The
assertion was **not** relaxed; the scenario set it guards was superseded by `run_increment24_scratch_dryrun`,
which is green and does describe the armed state. `run_increment22_mutation_controls.sh` was **not run**, on
the owner's standing instruction, and is recorded as skipped rather than as passing.

Release rebuild: `MSBuild.exe TR_SERVER.sln -t:Rebuild -p:Configuration=Release` → exit 0, **0 errors,
123 pre-existing warnings**, `bin/AgentServer.exe` 1679872 bytes — newer than all three armed source files, so
the binary that exists was compiled from the armed tree.

---

## 5. §7.5 — files changed and implementation details

### Production code — 3 files, and only the three section 3 named

| file | change |
|---|---|
| [AgentServer/AgentServer/Conf.cs:212](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer/Conf.cs#L212), [:223](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer/Conf.cs#L223) | both translation gates `false` → `true`; the two doc comments rewritten to state that a declaration is only the **shipped default** and that `settings.ini` decides what a running server does |
| [R187237OpcodeTable.cs:770](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/R187237OpcodeTable.cs#L770), [:777](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/R187237OpcodeTable.cs#L777) | the two approval lists populated with exactly the four RX and two TX pairs, each comment rewritten so "empty until a gate passes" no longer misdescribes a file that now carries an operator decision |
| [LoginPathRegister.cs:37](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/LoginPathRegister.cs#L37), applied at [:48](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/LoginPathRegister.cs#L48) (Rx) and [:53](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/LoginPathRegister.cs#L53) (Tx) | `activationPermission: false` → `activationPermission: IsOwnerApproved(direction, raw, logical)` |

The register change is the interesting one, and it was written deliberately as **data rather than as a flag**.
`IsOwnerApproved` is a four-term Rx branch and a two-term Tx branch of literal `(raw, logical)` comparisons:

```csharp
private static bool IsOwnerApproved(ProtocolDirection direction, ushort raw, ushort logical)
{
    if (direction == ProtocolDirection.Rx)
    {
        return (raw == 217 && logical == 716) || (raw == 858 && logical == 653)
            || (raw == 1761 && logical == 1129) || (raw == 1800 && logical == 1203);
    }
    return (raw == 377 && logical == 815) || (raw == 71 && logical == 1555);
}
```

Nothing about it is derived from a name, an evidence class or a collision status, so the granted set is
readable without executing anything, and every row outside it — the unapproved `1004→429` and `780→1764`, the
conflicting `2306→2306`, the excluded Divination `71→914` — stays unpermitted without anyone having to remember
to exclude it. The `ProtocolDirection.Rx` branch is kept even though it is the only `if` in the method,
because the authorization reader splits the grant set by direction and needs something to split against.

**What permission does *not* do**, stated because the register's own doc comment used to invite the opposite
reading: the runtime resolver takes its pairs from `ApprovedRxEntries` / `ApprovedTxEntries`, not from this
register. Descriptor permission is one of several conditions the admission catalog checks and grants nothing by
itself.

### Tooling — new in this increment

| file | role |
|---|---|
| [tools/approved_activation_set.js](file:///D:/TRTH_SERVER_20261028-main/tools/approved_activation_set.js) | the single authorization authority: the authorized set as data, the shipped state as a parse, `DORMANT`/`ARMED_APPROVED` as a verdict, `--flags` as the CLI contract every probe inherits |
| [tools/activation_validate.js](file:///D:/TRTH_SERVER_20261028-main/tools/activation_validate.js) | the ten validations of section 2, each row citing a machine line; PASS / FINDING / FAIL; never activates |
| [tools/run_increment24_validation.sh](file:///D:/TRTH_SERVER_20261028-main/tools/run_increment24_validation.sh) | owns the evidence-producing steps, re-hashes the must-not-change files after writing the table, and refuses to overwrite a record of a different state |
| `tools/run_increment24_scratch_dryrun.sh` + `.js`, `tools/run_increment24_mutation_controls.sh`, `tools/tests/ScratchActivationProbe.cs`, `tools/tests/AuthorizationArgs.cs` | the armed-state dry-run, its 28 controls, and the shared flag plumbing |

One guard in that list earned its keep immediately. `run_increment24_validation.sh` originally wrote its
artifact to the shipped Pre path unconditionally; a step-0 state-mismatch refusal was added after the incident
in §11 below, and it demonstrably works — the default-path run in the sweep exited 1 with:

```text
PREFLIGHT FAILED: reports/.../Task13_Increment24_PreActivationValidation.md is the record of a DORMANT
tree and this tree is ARMED_APPROVED … That file is evidence of section 2 and regenerating it here would
overwrite it.
```

### Registers re-derived so they describe the armed tree

`Task13_Increment13_MisdispatchHazardRegister.tsv`, `Task13_Increment22_LobbyBurstReplay.tsv` and
`Task13_Increment23_LobbyReplySide.tsv` were **re-generated**, not hand-edited, and their runners require byte
equality with a second fresh regeneration. They were re-pointed at the armed state — including the clause
`EnableRxTranslation=true with 4 approved RX pair(s)` now printed in the reply-side header — because
dormancy-scoped registers would have been the most misleading artifacts this increment could have left behind.

---

## 6. §7.6 — the live Client session: what was prepared, what was run

**Not run.** Section 5's condition — "Do not begin the live session before the owner is ready to operate the
Client. Prepare the server and session procedure first, then coordinate the actual session with the owner" —
is why this section is short. The preparation exists:

[Task13_Increment24_LiveSession_Runbook.md](file:///D:/TRTH_SERVER_20261028-main/reports/Task12/Task13/Task13_Increment24_LiveSession_Runbook.md)
— §1 what only a session can prove, §2 the bounds restated from the authorization, §3 the Qoder-side pre-flight
(checked off, all of it completed before the owner sits down), §4 the pass itself with the **owner driving the
Client**, §5 the evidence collected afterwards, §6 rollback stated for the state as it is now, §7 a coordinator
checklist deliberately left blank because it must be filled in at the session.

**Actual Client screen reached: none recorded.** There is no screenshot, no `mapping_applied` field, no
capture row and no server log line produced by an armed run, because no armed run happened. Any statement that
a screen was reached would be fabricated, and the distinction this campaign exists to keep is exactly this one.

The one pre-flight item that **was** executed is item 7, read-only, and it found something worth having found.

---

## 7. §7.7 — captured-response findings, credentials and account names excluded

### New capture material: none

Zero rows were added to `reports/Task12/evidence/capture_records.tsv` by this increment. What is reported here
is the **retained** corpus read again under the armed code, which is a different question from what the corpus
contains:

| direction | rows | distinct wires | what the armed state does to them |
|---|---|---|---|
| C→S | 182 | **15** | **4** now reach a cased handler through approved translation; 5 stay identity-answered; 2 misdispatch; 4 stay ignored |
| S→C | 229 | **23** | **23 of 23** still read `TX_IDENTITY(no approved pair for this logical)` — the TX two translate nothing in this corpus |

The four that moved, with the handler each now reaches: `217→716` `LobbyHandle.HandlePingTime`,
`858→653` `LobbyHandle.Handle_GetGameOption`, `1761→1129` (inline stamper), `1800→1203`
`ItemHandle.Handle_GetCurrentAvatarInfo`. The two that misdispatch are unchanged by this activation
(`111 → CoupleHandle.Handle_GetFamilyInfo`, `363 → GameRoomHandle.Handle_KickPlayer`), and the four ignored
(`780`, `1004`, `1599`, `2306`) stay ignored.

**That 23-of-23 line is the most load-bearing number in this report.** It means the TX half of the
authorization changes nothing that this repository has ever observed. The static corpus therefore cannot
confirm the TX pairs at all — which is precisely why the session is *load-bearing* rather than *confirmatory*,
and why "the mapping decision is closed" is not the same sentence as "the Lobby is reachable".

Two reply-path facts survive the activation unchanged, both named in Increment 23 and re-checked here: wire
`1816` is produced by a packed-ack shim that writes a caller-supplied number straight into the opcode slot, so
the TX table is never consulted and no mapping can change it; and `1746` belongs on raw `815`, which the
authorized `815→377` pair does not reach.

### Credential and account-name handling

The corpus was taken under the schema-v4 capture path with the fail-closed redaction built in Task 12
Increment 9J; that redaction suite and its mutation controls both ran green in this increment's sweep
(`run_increment9j_acceptance`, `run_increment9j_mutation_controls`, `run_increment9j_regression_table`).

For this increment specifically: no account name, no credential, no credential-derived hash and no
client-side file content appears in any artifact it wrote. The three production files carry numbers and
booleans only. The validation records carry digests of **source files**, never of payloads. `bin/settings.ini`
holds a MySQL password and was read only for its four `[Server]` gate/capture keys, with secret-bearing lines
filtered before anything was printed; the file is gitignored and **was not staged**.

---

## 8. §7.8 — remaining blockers and unresolved response paths

| # | blocker or unknown | class | what closes it |
|---|---|---|---|
| 1 | **Whether the armed server actually lands the R187237 Client on the Lobby screen.** The four RX pairs make four requests reach handlers that the corpus says never arrived at them; nothing observed proves the Client's next step. | RUNTIME-BLOCKED | the authorized live session — runbook §3→§5, owner drives |
| 2 | **The TX two are unverified by any observation.** 23/23 retained replies are identity-shaped, so `815→377` and `1555→71` are activated on structural authority, not on a captured reply. | EVIDENCE-BLOCKED until the session | the same session; capture must show `mapping_applied` on a moved reply |
| 3 | **`settings.ini` is gitignored, so the armed runtime does not come from a clone.** A fresh clone of `ad1243f` boots **dormant**, because [Form1.cs:646-649](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer/Form1.cs#L646-L649) overwrites both compiled defaults from the ini and a missing key yields `false`. | durability gap, not a defect | an owner decision about the ini, or the session is taken on this machine only |
| 4 | **Who set the ini's two gate keys `true`, and when.** Measured `mtime 2026-11-13 04:09:44`, both keys present at `:40-41`; the campaign cannot attribute the edit and will not guess. | attribution gap | the owner's recollection; the pre-flight check in runbook item 7 now makes the answer irrelevant to correctness |
| 5 | **`363` is dispatched post-login and was never gated by anything this authorization controls** (V08 FINDING). | OWNER-BLOCKED | a ruling: leave it, or authorize a dispatch-code change |
| 6 | `1004→429`, `780→1764`, `111→720`, `2306`, `1599`, and the `SET_GAME_OPTION` / `LOG_OUT` response paths. | EXCLUDED, deliberately | separate authorization; section 4 forbids widening this one |
| 7 | `1746` on raw `815`, and `1816` bypassing TX entirely. | UNRESOLVED response paths | not fixable by mapping; needs owner ruling or dispatch-level work that is not authorized |
| 8 | Rows 14–18 of the roadmap remain EVIDENCE-/OWNER-BLOCKED; the 82 hazard rows' evidence columns stay dashes until a capture supplies the authority. | inherited | session capture |

---

## 9. §7.9 — Room and Gameplay: not started

No Room, no character selection beyond what the retained corpus describes, no gameplay opcode, no lobby-to-room
transition work. Concretely: no `Room*` handler was modified, no Room envelope or `S2S_` message was added, no
`Opcodes.cs` member was renumbered (the file is hash-guarded at `21fde35c…` and byte-unchanged), and no
candidate outside the six authorized pairs was placed in either approval list. The alternative that would have
made identity dispatch line up with both gates off — renumbering `Opcodes.cs` to R187237 wire values — remains
rejected as an activation bypass, exactly as Increment 23's §11 recorded it.

The milestone boundary in section 6 is Connection → Login → Authentication → Character Flow → **Lobby**, and
this increment stops there. Nothing in the armed set reaches past it: all four RX pairs land in
`LobbyHandle` / `ItemHandle` request paths and the two TX pairs answer `GAME_OPTION_GET` / `GET_AVATAR`.

---

## 10. Verification levels, reported separately (Master Task §6: never promote one into another)

1. **Source implementation** — CONFIRMED. Three production files changed, reviewed line by line and diff
   reviewed before staging; the six authorized pairs are the entire content of both lists.
2. **Synthetic / unit** — CONFIRMED. 40 authorization-module, 37 dry-run-instrument, 39 approval-carry-over,
   31 lobby-burst-replay, 26 lobby-reply-side checks; 28 Increment-24 controls plus the inherited
   10/18/31/18/9 sets, all re-pointed to the armed facts.
3. **Regression** — CONFIRMED. 32 of 33 `tools/run_*.sh` green with one expected-red fail-closed preflight;
   citation-integrity green; the red was diagnosed to its own message, not absolved.
4. **Release build** — CONFIRMED. `-t:Rebuild` exit 0, 0 errors, 123 pre-existing warnings, none introduced on
   a changed line; the shipped exe post-dates all three armed sources.
5. **Authorized runtime** — **NOT PERFORMED.** No server started, no socket opened, no process spawned against
   a Client.
6. **Actual Client behaviour** — **NOT OBSERVED.** Zero screenshots, zero new capture rows.
7. **Full playable session to Lobby** — **NOT ACHIEVED AND NOT CLAIMED.**

Level 4 is the highest this increment reaches. Everything above level 4 is a session outcome, and the session
is the owner's to start.

---

## 11. What went wrong during this increment, and what was done about it

Recorded because these are the facts a reader needs in order to trust §4, and because three of them were found
by instruments rather than by reading.

1. **The Pre-activation record was overwritten, then recovered.** The validation runner wrote to the shipped
   Pre path unconditionally; an armed run at 05:20 replaced the dormant record. The 03:57 dormant render
   survived as a byte-identical copy in temp and was restored to the shipped path **without hand edits**. The
   root cause was fixed in the tool — the step-0 state-mismatch refusal described in §5 — so the incident
   cannot recur, and the fix has since fired correctly on a default-path run.
2. **A full dormant run at 03:59 invalidated itself.** Its own drift check failed, so it was not reconstructed
   and not published as evidence. The surviving 03:57 render is the record of section 2's dormant half; it
   records six suites because that run used the fast path, which the artifact says in its own V04 lines.
3. **The C# controls runners were silently proving nothing.** They failed closed on **missing authorization
   flags** — `CS0103 AuthorizationArgs` in six of them — and reported mutation controls as "red as required"
   while testing a build that could not have seen the authorization at all. This is the worst kind of green in
   a campaign built on verification. Fixed by deriving `$FLAGS` once from the untouched mirror
   (`node tools/approved_activation_set.js --flags`), freezing it, refusing to run the runner at all if it is
   empty, passing it to every `exe`, and requiring a **green unmutated baseline** before any control counts.
   `run_increment9i_*` and `run_increment9j_*` additionally gained the baseline they never had, and runner 21's
   misleading `MIRROR BUILD FAILED` label was corrected to name what actually failed.
4. **Ten stale dormancy assumptions in inherited runners.** Sed programs in runners 10, 11, 12, 21 and 23
   pinned `false` gates and empty lists as preconditions and would have "fixed" the tree back to dormant to
   make themselves pass. Re-pointed to the armed facts. Two of the corrections were themselves wrong on the
   first attempt (a comma position that would have corrupted runner 12's TX list; unescaped parentheses under
   `sed -E` in runner 23) and each is now verified by running the program and `node --check`-ing the result
   before it is wired in.
5. **`bin/settings.ini` disagreed with the armed source — and then didn't.** The pre-flight discovered that a
   compiled-default reading is not the runtime truth (item 3 of §8), which invalidated two sentences already
   published in roadmap §2: "a `settings.ini` with no key means the compiled default stands" (it **forces**
   `false`) and a clause making an `ActivationFactory` call site a precondition of activation (that factory
   "has no production call site" — a category error). Both were corrected in place with the error named, not
   silently rewritten, and runbook item 7 was rewritten from prose into an executed two-part machine check.
6. **No assertion was relaxed to reach green, anywhere in this increment.** Where a runner went red because the
   world had genuinely changed (runner 22's scratch dry-run), the red was kept, its message quoted, and its
   supersession named (`run_increment24_scratch_dryrun`, green). Where a runner went red because the harness was
   broken, the harness was fixed.

---

## 12. Rollback

Four places, not three, and stated precisely for the state as it is now (runbook §6 carries the same list with
its full reasoning):

* `Conf.cs:212` and `:223` — both gates back to `false`;
* `R187237OpcodeTable.cs:770` and `:777` — both lists back to `new List<KeyValuePair<ushort, ushort>>().AsReadOnly();`;
* `LoginPathRegister.cs:37` — `IsOwnerApproved` back to the form that grants nothing, keeping its `Rx` branch;
* `bin/settings.ini:40-41` — **the two keys that actually decide what a running server does.** Rolling back
  only the source leaves a server armed.

Then `node tools/approved_activation_set.js` must print `DORMANT`, and
`run_increment23_acceptance.sh` + `run_increment24_validation.sh` must go green against that state. Note the
ordering trap the runner guard creates in the other direction: in a **dormant** tree, `run_increment24_validation.sh`
on its default path legitimately regenerates the **Pre** record — point `INC24_VALIDATION_ARTIFACT` somewhere
else if the Post record matters to you. The campaign keeps the armed state unless the owner asks for the
rollback.

---

## 13. What the owner has to decide next

**One thing, and it is not a mapping question.** The server is armed, the build is current, the pre-flight is
done, and the session procedure is written. Section 5 forbids starting it alone, so the request is:

> Say when, and operate the Client yourself. The runbook's §3 checklist is already ticked; §4 is yours to
> drive, with Qoder reading the capture afterwards.

Everything else in §8 is either not blocking the Lobby attempt (items 6–8), or gets answered by the session
itself (items 1–2), or is a durability note about how the repository relates to this machine (items 3–4).
Item 5 — `363` — wants a ruling but does not gate the session.

Under the Scope Correction the campaign stops generating further static registers about this path: the four RX
pairs were the last mapping decision the corpus could justify making without a live run, the TX pairs were the
last that the code's own guards could justify, and every remaining unknown about the Lobby screen is a
behaviour question that only the socket can answer.
