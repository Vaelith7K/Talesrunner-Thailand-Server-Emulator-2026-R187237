> **SUPERSEDED FOR THE OWNER'S LIVE DATABASE (2026-12-11).** The historical conclusions below were derived from the 2026-10-12 starter-schema dump and must not be used as the live Costume procedure diagnosis. The Owner's live `usp_myRoomSetCostumeCharacterSetting` accepts zero as an unequip; the confirmed live typo is instead in REAL Avatar `usp_myRoomSetCharacterSetting`, where the `transAcWrist` upper-bound predicate incorrectly references `transExpansion`. See [Task14_8e_Live_DB_Correction_20261211.md](evidence/Task14_8e_Live_DB_Correction_20261211.md). Do not apply the historical SQL migration below to the live DB. No database change was made by this commit.

---

# Task 14.8-E — Baseline Regression Analysis and Repair of the Avatar/Costume Equipment Bug

Owner's directive: `TASK 14.8-E` (sections 1–10). Scope: the Avatar equipment bug and the Costume-to-Avatar
interference, investigated as a regression against the original source, repaired where a cause is proven, and
reported with executed tests plus a mandatory full Release rebuild.

| section | what it answers | where |
|---|---|---|
| A | the baseline, established from Git, and its limitation | §1–2 |
| B | baseline vs current, behaviourally, across the four areas the directive names | §3–5 |
| C | the repair actually made, and what was deliberately not touched | §6–8 |
| D | the scenarios run, their level, PASS/FAIL/BLOCKED | §9–11 |
| E | the full rebuild and the binaries it produced | §12 |
| F | what is still blocked and what single input closes each | §13–15 |

Every number below was produced by executing the tool named beside it in this worktree on 2026-11-19; the
artifacts live in [reports/Task14/evidence/](file:///D:/TRTH_SERVER_20261028-main/reports/Task14/evidence) and are
re-runnable. Nothing here is a re-statement of an earlier report's figure unless it says so.

---

## 1. Baseline — what "the original source" resolves to, and where the baseline does not exist

**Established (measured, read-only).**

```
$ git rev-list --count HEAD                  59
$ git log -1 --date=iso 1ee6667              1ee6667a84437648b3a072d8992383b394f2ba31  2026-11-10 01:28:58 +0700
$ git rev-list --parents -n 1 1ee6667        1ee6667…                        (one field = no parent = root)
```

`1ee6667` is the root commit and the only defensible baseline: it is the first state of this repository, it is
titled "Initial commit: TRTH server sources, tools, tests, configuration and Task 12 reports", and it carries the
Avatar implementation the Owner's premise needs. That implementation is not a stub at the baseline — the two
stores, both save procedures and the whole `SaveCharSetting`/`ItemOnOff` path exist there: `AvatarInfo.cs`,
`AdvancedAvatarInfo.cs`, `ItemHandle.cs` are byte-identical at that commit and at HEAD (see the blob table), and
the schema text that defines the procedures predates the commit by four weeks. So "verify that the Avatar
implementation actually existed in that baseline" is **yes, and complete**.

The directive forbids assuming the baseline. The alternative candidates were checked and rejected: `2fd03a1` and
`d7cebda` (both 2026-11-10, one hour later) are already Task 12 Increment 9B development commits, so they cannot
be "before development" any better than the root; no tag, no branch and no second root exists.

**Limitation, reported rather than papered over.** The `<> 0` clause that causes the stuck-avatar symptom lives
in the **database**, and the database text has no Git history: `.gitignore:62-64` excludes `database/` ("the
database starter dump is a" 109 MB artifact, kept out of the repo). Git therefore cannot answer "what did the
procedure say at the baseline". The strongest available evidence is used instead, per §1 of the directive: the
untouched install input [database/tr_game_db_starter_20261012.zip](file:///D:/TRTH_SERVER_20261028-main/database/tr_game_db_starter_20261012.zip)
(14,225,082 B, entry `tr_game_db_starter_20261012.sql`, raw 109,478,322 B, crc32 `988d9fbc`, entry stamped
**2026-10-12 21:56**) — read as bytes out of the archive by
[tools/task14_8e_costume_zero_repair.js](file:///D:/TRTH_SERVER_20261028-main/tools/task14_8e_costume_zero_repair.js),
never from the working tree. The only migration in the repo,
`database/migrations/20261014_rank_daily_only.sql`, mentions neither `CostumeCharacterSetting` nor
`AvatarCharacterSetting` (measured: 0 occurrences), so no development-time SQL change to these two procedures
exists inside this repository at all.

**Consequence, stated plainly because it changes the answer.** The Owner's premise — "the original source did not
exhibit this bug, so treat it as a regression introduced during development until evidence proves otherwise" —
is tested directly and **the evidence proves otherwise for the storage half of the bug**: the defect is present in
the earliest install input this project has ever held (2026-10-12), four weeks before the root commit. It is not
something any later edit introduced. The premise still holds for nothing else on this path, because everything
else on it is byte-identical to the baseline or is a guard added later that refuses *more*, not less. One escape
remains and it is an Owner fact, not a repo fact: if the live server was installed from a dump that is not
retained here, then the live text could differ from the archived one. `SHOW CREATE PROCEDURE` closes that in one
read-only statement — §14.

## 2. Preservation gates, resolved from Git before anything was compared

| gate | command | result |
|---|---|---|
| worktree + index vs HEAD on production source | `git status --porcelain -- AgentServer RoomServer TRCommon` (excluding `??`) | empty — this task edited no production C# file |
| the Owner's pending DW-032 revert | `git diff --cached --name-only` | **17 paths**, unchanged in count and content from the state DW-032 records; none of them committed, touched or restaged by this task |
| the baseline comparison itself | `git cat-file blob 1ee6667:<file>` vs `git rev-parse HEAD:<file>` | digests captured in [Task14_8e_baseline_diff_measured.txt](file:///D:/TRTH_SERVER_20261028-main/reports/Task14/evidence/Task14_8e_baseline_diff_measured.txt) |
| schema text identity | the repair tool's own disk invariants | the file on disk is, byte-for-byte, the archived install input with exactly the 14 cited clauses removed and nothing else different |
| no history rewritten | no `reset`/`clean`/`checkout`/`stash`/`amend`/force-push was run in this task | — |

`database/` is gitignored, so a `git status` gate on it would be vacuous. That is why the schema is gated by the
archive instead: `--check-target` recomputes the repaired bytes *from the zip entry* and compares them to the disk.

## 3. Regression comparison — the four areas the directive names, measured

**Request handling.** The baseline and current readers of the `SaveCharSetting` part list differ in exactly one
hunk, and it is the 14.8-D guard. Baseline [MyRoomHandle.cs:259](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Packet/MyRoomHandle.cs#L259)
clamped a count it could not honour and walked anyway; current refuses the block. Over the Owner's own 94
`C->S` 1299/inner-11 frames (
[Task14_8e_walk_ab_measured.txt](file:///D:/TRTH_SERVER_20261028-main/reports/Task14/evidence/Task14_8e_walk_ab_measured.txt)):

| reader | frames that refused | (slot, kind) pairs handed to ownership validation |
|---|---|---|
| baseline (clamp) | 0 of 94 | **118** |
| current (guard) | 91 of 94 | **0** |

The two readers disagree on 91 of 94 frames. 14.8-E changed nothing here — this is the 14.8-D repair, kept per
§4 of the directive ("maintain the SaveCharSetting layout guard introduced in Task 14.8-D unless evidence proves
that guard itself incorrect"). No evidence proves it incorrect; the layout probe (§5) proves the opposite, that
the baseline decode cannot fit these frames at all.

**Server-side state.** `MergeWireKeepMaxIntoAccount` at
[MyRoomHandle.cs:210](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Packet/MyRoomHandle.cs#L210)
and `OverlayUnlessMaxValue` at
[MyRoomHandle.cs:227](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Packet/MyRoomHandle.cs#L227)
are **byte-identical to the baseline** (measured by
[tools/task14_8e_gen_matrix.js](file:///D:/TRTH_SERVER_20261028-main/tools/task14_8e_gen_matrix.js):
`identical_to_baseline_1ee6667 yes`, merge body 492 chars, overlay body 360 chars). The in-memory keep-marker rule
(65535 = keep, 0 = clear) is therefore the same rule the project shipped with, and it is the same rule the
avatar procedure implements. There is no behavioural difference between original and current to demonstrate,
because there is no difference.

**Persistence.** This is where original and current diverge — from each other, not from the baseline. Both save
procedures exist in one text, and the two halves of that text treat the same wire value differently:

| | `usp_myRoomSetAvatarCharacterSetting` (schema lines 44485–44608) | `usp_myRoomSetCostumeCharacterSetting` (44609–44717) |
|---|---|---|
| part rules | 14 | 14 |
| rules that refuse to store a `0` | **0** | **14** |
| key of the row it writes | `fdUserNum AND fdCharacter` | `fdUserNum` alone |

Avatar: `WHEN <bare> <> 65535 THEN <bare>` — a `0` is a value, so an unequip clears the column.
Costume, as shipped: `ELSEIF <bare> <> 65535 AND <bare> <> 0 THEN SET costumeX = <bare>; END IF;` — a `0` is a
second keep marker, so an unequip cannot be written and the row keeps holding the item the player took off. The
14 atoms are on schema lines 44635, 44638, 44641, 44644, 44647, 44650, 44653, 44656, 44659, 44662, 44665, 44668,
44671, 44674 (`head, topbody, downbody, foot, acHead, acFace, acHand, acBack, acNeck, pet, expansion, acWrist,
acBooster, acTail`).

The read path settles which meaning is correct: [ItemHandle.cs:281-298](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Packet/ItemHandle.cs#L281-L298)
projects `IFNULL(t1.fdTopBody,0)` etc., and `usp_checkMyCostumeSetting` writes literal `0` into these same columns
to clear an unowned kind (14 statements). So `0` already means "nothing worn" everywhere else in the schema; only
the costume save procedure disagrees, and it is the one procedure that has to record an unequip.

**Client communication.** `Handle_ItemOnOff` and `ItemOnOff` changed across 14.8-B/C (the `ChangedTalesBook`
swallow removed, `Account.cs` hunk, refusal now answers nothing). Those changes make requests *reach* the database
and make sessions *terminate*; the full diff is in
[Task14_8e_baseline_lifecycle_diff.txt](file:///D:/TRTH_SERVER_20261028-main/reports/Task14/evidence/Task14_8e_baseline_lifecycle_diff.txt).
None of them writes a setting, moves a kind between stores, or touches the two procedures — the same conclusion
14.8-D §5 reached from the opposite direction, and 14.8-E had to reproduce it before repairing anything.

## 4. Blob identity table — the regression question in one place

| file | baseline blob | HEAD blob | identical | hunks that differ |
|---|---|---|---|---|
| `AgentServer/AgentServer.Packet/ItemHandle.cs` | `6d4f1757` | `6d4f1757` | **yes** | 0 |
| `AgentServer/TRCommon/AvatarInfo.cs` | `099015f3` | `099015f3` | **yes** | 0 |
| `AgentServer/TRCommon/AdvancedAvatarInfo.cs` | `4210d445` | `4210d445` | **yes** | 0 |
| `AgentServer/AgentServer.Packet/MyRoomHandle.cs` | `62ef20c3` | `5b90f418` | no | 4 (guard, 58018 swallow, refusal silence, `ChangedTalesBook` use) |
| `AgentServer/AgentServer.Structuring/Account.cs` | `e5cc858f` | `937fe838` | no | 1 (the `ChangedTalesBook` property itself) |

Three of the five files of the equip lifecycle — including both store types and the whole read path — have never
been edited since the baseline. A file whose blob is unchanged cannot hold a code regression, so the search for
"the change that introduced this" narrows to two files, four hunks and one property, all of which the diff in §3
shows removing behaviour rather than adding it. That is the actual answer to §2 of the directive: the demonstrated
behavioural difference between original and current is **not in the source**, and pretending otherwise would have
produced a plausible-looking repair that could not have fixed anything.

## 5. The layout question, scored instead of asserted (Bug B's cause)

The costume half of the corruption the Owner reports arrives through `SaveCharSetting`'s part list. Which decoding
of that tail is real was not assumed; every candidate was scored against all 94 frames by exact byte fit
([Task14_8e_layout_probe_measured.txt](file:///D:/TRTH_SERVER_20261028-main/reports/Task14/evidence/Task14_8e_layout_probe_measured.txt)):

| candidate | frames that fit exactly |
|---|---|
| shipped: int32-LE count + 4-byte records | 0 of 94 |
| int32-LE count + 8-byte records | 0 of 94 |
| int32-BE count + 4-byte records | 0 of 94 |
| int32-BE count + 8-byte records, no filler | 0 of 94 |
| **int32-BE count + 8-byte records + 4-byte filler** | **94 of 94** |
| int32-BE count + 8-byte records + 8-byte filler | 0 of 94 |

Under the one fitting decoding: 1,017 records; the record's leading byte equals the frame's own character in
1017/1017; every slot is inside 1..14 (0 outside); the item equals a real-half value of that frame in 294/1017,
a costume-half value in only 2/1017. The baseline reader (4-byte records) would have walked 2,125 records and
1,406 of them begin with an Int16 greater than 14 — i.e. slot numbers that do not exist. The independent census
([Task14_8e_record_census_measured.tsv](file:///D:/TRTH_SERVER_20261028-main/reports/Task14/evidence/Task14_8e_record_census_measured.tsv),
same 94 frames, geometry int32 count @376 / records @380 / stride 8) finds 462 slot-kind rows, flag pairs
`0,0`=265 `0,1`=481 `1,0`=269 `1,1`=2, classifications `real/half_only`=94 `real/flagged_for_this_half`=269
`cos/half_only`=97 `cos/flagged_for_this_half`=2, and **no** connection with a kind flagged for the other half or
a different slot. That last line is the measured reason "Costume item affects Avatar slot" is not a server-side
routing decision: nothing in the Owner's own traffic asks for it. What produces it is a reader that cuts records
across boundaries and hands the resulting garbage to a validator that then *writes the slot it was told about*.

## 6. The repair actually made

One change, in the schema text, of exactly the shape §4 of the directive allows: the smallest responsible edit
that restores correct behaviour, preserving everything else.

**Removed the 14 `AND <bare> <> 0` atoms from `usp_myRoomSetCostumeCharacterSetting`** so a costume part rule
reads `ELSEIF <bare> <> 65535 THEN SET costumeX = <bare>; END IF;` — the same meaning the avatar procedure has
always had, and the meaning the read path and `usp_checkMyCostumeSetting` already implement.

| fact | value |
|---|---|
| file | [database/tr_game_db_starter_20261012/tr_game_db_starter_20261012.sql](file:///D:/TRTH_SERVER_20261028-main/database/tr_game_db_starter_20261012/tr_game_db_starter_20261012.sql) |
| lines changed | 14 (44635…44674, step 3) |
| bytes removed | 227 (109,478,322 → 109,478,095) |
| line count | 62,481 before and after — nothing added, removed or reordered |
| sha256 before / after | `aec309aad702dd96…` / `c902991ea894d55f…` |
| avatar procedure | untouched, byte-identical |
| tables, columns, indexes, parameters, other statements | untouched |
| applied to a live database | **no** — nothing in this task connected to or executed anything (see §7) |

Applied by execution, then re-verified by a second execution against the archive:

```
$ node tools/task14_8e_costume_zero_repair.js --apply --emit-sql      sha256_before=aec309aa… sha256_after=c902991e…
$ node tools/task14_8e_costume_zero_repair.js --check-target          exit 0, 13 invariants ok / 0 FAIL
```

The tool is state-aware because the honest failure mode here was a half-applied edit: it recomputes the target
from the untouched zip entry, classifies the disk as `pre-repair`, `post-repair` or `UNRECOGNISED`, refuses to
write in the third state, reports `NOTHING TO DO` in the second, and gates all ten transform invariants
(one repair per costume rule, the removed bytes equal the shrink, the line count survives, no atom remains, the
avatar text is untouched, prefix and suffix byte-identical, re-encode lossless, UTF-8 round-trip) plus three
disk invariants. Full transcript:
[Task14_8e_costume_zero_repair_measured.txt](file:///D:/TRTH_SERVER_20261028-main/reports/Task14/evidence/Task14_8e_costume_zero_repair_measured.txt).

The same text is also delivered as a reviewable, **unapplied** proposal for the Owner's own database —
[Task14_8e_costume_clear_repair.sql](file:///D:/TRTH_SERVER_20261028-main/reports/Task14/evidence/Task14_8e_costume_clear_repair.sql)
— self-contained (`DROP PROCEDURE`, `DELIMITER ;;`, this procedure only up to its own `END ;;`, `DELIMITER ;`),
with a read-only investigation plan in its header. It is not run by this task and, until the Owner applies it,
the live server keeps the behaviour the retained logs show.

## 7. What was deliberately not changed, against each prohibition

| prohibition (§4/§6/§7/§8 of the directive) | how it was honoured, and the proof |
|---|---|
| Do not weaken item-ownership validation | No ownership code was edited. `checkInvalidItemDescNum` / `usp_hasUserItem` paths are untouched; the scenario matrix still refuses an unowned kind and still reports the marker counts (`avatar_kind`=363, `costume_kind`=99) rather than suppressing them |
| Do not fabricate successful responses | 14.8-C's silence-on-refusal is intact and re-cited (MyRoomHandle.cs `ItemOnOff` refusal arm); this task added no answer to any request |
| Do not invent packet fields, item definitions, DB structures or protocol behaviour | The layout was scored, not assumed (§5); every clause the repair touches is quoted out of the archive; the emitted proposal is generated from the procedure text, not hand-written |
| Do not rewrite the entire Avatar system | One clause set in one procedure. 227 bytes. |
| If a root cause needs unavailable DB evidence, do not modify production data; provide the evidence and a proposal | No connection was opened. The live text of both procedures is unavailable evidence → named exactly in §14, with `SHOW CREATE PROCEDURE` as the closing statement, and the proposal file above |
| Preserve unrelated working fixes | The 14.8-D guard and the 14.8-B/C equip repairs were kept; `--check-target` state, the walk A/B table and the matrix all still measure them as shipped |
| Scope limited to Avatar/Costume | No Private Room loop, Cube Store, Tales-Book background, Shop or other system was reopened; no network redesign; no final audit |
| `settings.ini` | not touched (the repair is a text/schema one and no binary changed, §12) |

## 8. The second instrument the repair needed: an actual before/after test, not an inspection

Reporting "we removed the clause" would be source inspection. The directive's §5 forbids counting that as a test,
so the two procedures were **modelled as code and replayed** against the rows the Owner's booted server actually
read back
([tools/task14_8e_sp_persistence_model.js](file:///D:/TRTH_SERVER_20261028-main/tools/task14_8e_sp_persistence_model.js),
[measured](file:///D:/TRTH_SERVER_20261028-main/reports/Task14/evidence/Task14_8e_sp_persistence_model_measured.txt)):
both texts are parsed out of their own bytes (pre = the archive entry, post = the working tree, `repair_state=APPLIED`,
`texts_differ_by_the_atom_only=yes`, `differences_beyond_the_atom=0`), then 29 boots / 223 paired requests /
184 carrying transform pairs / 94 row reads are replayed through them and compared with the server's logged reads.

| | pre-repair text (what the schema as installed does) | post-repair text |
|---|---|---|
| avatar clears stored | 70 of 70 | 70 of 70 (identical — the avatar half never changed) |
| costume unequips stored | **0 of 99** (96 refused by the `<> 0` rule, 3 unobserved) | **99 of 99** |
| historical reads the text fails to predict | 0 of 127 | **4** (0 avatar, 4 costume) |
| merge rule slots predicted | 231 predicted / 231 agree / 0 differ | same rule, same result |

The 4 divergences are the whole point, and they are not a regression of the repair: all four are item **2927** on
account `sagex092`, characters 10 and 17, at 2026-11-16 16:52:41 / 2026-11-16 23:27:50 / 2026-11-17 02:43:05 /
2026-11-17 14:15:00 — reads that returned 2927 *after* the client had asked to clear it. They are the stuck
items, logged by the Owner's own server. A repaired rule that predicted those rows perfectly would have changed
nothing. The negative control says the same thing from the other side
([control_origin_is_memory](file:///D:/TRTH_SERVER_20261028-main/reports/Task14/evidence/Task14_8e_sp_persistence_model_measured.control_origin_is_memory.txt)):
modelling the save as memory-only, with no row read back, misses 7 of 127 — so the 127/127 match of the installed
text is a fact about these two procedures, not an artefact of a model that ignores the database.

Log-level agreement, independently
([Task14_8e_log_reconcile_measured.txt](file:///D:/TRTH_SERVER_20261028-main/reports/Task14/evidence/Task14_8e_log_reconcile_measured.txt)):
273 checks, 273 agree, 0 deviate; 231/231 memory-independent slots; 42/42 keep-markers with 173 uncheckable for
lack of a prior state. Two controls prove the instrument can be red: inverting the rule deviates on 241 of 251
checks, and omitting the reload writer deviates on 42 of 446.

## 9. Required scenarios, executed

Levels: 1 Source Verified · 2 Resolver Verified · 3 Offline Automated Test · 4 Release Rebuild · 5 Server Startup
(log evidence of a boot the Owner performed) · 6 Live Client Verified (Owner only; **nothing in this task claims
level 6**). The scenario bodies are the shipped merge/overlay code, extracted and called on real frame values, so
"executed" here means a function ran and returned, not that a source line was read.

Case ids are the harness's own, in the order it prints them; `expected` and `actual` columns are produced by
comparing the two structures the shipped merge returns, so "as expected" below means the harness compared them and
they matched, not that a reader agreed.

| # | scenario | expected | actual | result | level |
|---|---|---|---|---|---|
| A1 | Avatar equip into an empty slot (`p2=3702`, all else 65535) | real half `p2=3702`, costume half unmoved | matched, `real_moved=yes costume_moved=no` | PASS | 3 |
| A2 | Avatar replace 3702 → 2927 in slot 2 | only slot 2 changes | matched | PASS | 3 |
| A3 | **Avatar unequip** (wire sends the clear marker 0) | slot 2 empty; "this is the row a stuck unequip would fail" | matched, `real_moved=yes` | PASS | 3, and 5 in the store via §8 |
| A4 | Avatar re-equip after that clear | 2927 returns | matched | PASS | 3 |
| A5 | Avatar keep-marker (65535 over a worn 2927) | nothing moves | matched, `real_moved=no` | PASS | 3 |
| A6, A7, A8 | The Owner's own whole outfits, byte-for-byte from 2026-11-18 04:21:07.260 and 04:21:13.130, and the second applied over the first | 15 real slots reconstructed exactly as sent, accessors included | matched, including `p0=17` | PASS | 3 |
| C1–C4 | Costume equip / replace / **unequip** / re-equip (mode 1) | costume half only; C3 is the mirror of A3 | matched, `real_moved=no costume_moved=yes` | PASS | 3, and 5 in the store via §8 |
| X1 | Costume edit must not overwrite Avatar (both stores hold the Owner's halves; only costume top-body changes) | avatar half identical to how it went in | matched | PASS | 3 |
| X2 | Avatar edit must not overwrite Costume | costume half untouched in every slot | matched | PASS | 3 |
| X3 | One kind worn in both stores (2927), avatar one replaced by 3702 | only the avatar slot moves | matched | PASS | 3 |
| X4 | Both halves asserted in one request | overlay order real-then-costume, no cross-write | matched | PASS | 3 |
| X5 | **Costume edit over a full Avatar outfit** — the ordering the Owner reports as the costume bug | all 12 avatar slots and 7 accessors identical, costume `p2=5054` | matched, `real_moved=no costume_moved=yes` | PASS | 3 |
| M1 | Costume mode toggle with keep markers everywhere | nothing moves | matched | PASS | 3 |
| U1, U2 | Unrelated accessory / effect-item slots touched (and one accessory cleared) | slot 2 and its costume twin untouched | matched | PASS | 3 |
| N1 | No-op save (every slot 65535) | nothing written | matched | PASS | 3 |
| Z1 | All-zero half | the whole store clears | matched | PASS | 3 |
| G1 | Null account / null outfit / null request | no change, no throw | `no-change,no-throw` | PASS | 3 |
| P1, P2 | Persistence: written to the character-setting store and read back; a pre-task row loaded by a later server | the row carries the (half, slot, kind) memory holds | not executable offline — the procedure and the inline SELECT are the subject, not a callable | **BLOCKED** | 1 (substituted by the §8 model at 3 and 5) |
| R2, R3 | Reconnect reconstruction, with and without a mode toggle | memory identical to pre-disconnect | not executable offline (same loader as P2) | **BLOCKED** | 1 |
| E1 | Equip answer when the store refuses | an actionable answer or a terminating silence | level 6 only; the measured behaviour is 14.8-C's silence, kept | **BLOCKED** | 1 |
| T1 | Record-block routing by the client's own `(b0,b1)` flags | the server reads the flags and routes by them | not executable offline, **but measured on the wire**: 94/94 frames put every kind in exactly one half and never flag the other | **BLOCKED** (measured, not assumed) | 3 evidence |
| — | Full regression suite `Task14EquipSlotIntegrity` (sections A–D, incl. the re-pointed D4 symmetry check) | all green | `RESULT PASS task14_8d equip slot integrity` | PASS | 3 |
| — | Dedicated acceptance runner, steps 0–7 | every gate green | `RESULT PASS`, exit 0 | PASS | 3 |
| — | Full Release rebuild (`/t:Rebuild`) | 0 errors, fresh binaries | 0 Error(s), exit 0 | PASS | 4 |
| — | Boot both servers and reproduce / clear the stuck item on screen | Owner observation | not attempted, per §5 of the directive | **BLOCKED** | 6 (Owner) |
| — | `tools/run_increment22_mutation_controls.sh` | — | not run, ever, at the Owner's standing instruction | **SKIPPED** | — |

Tally from the harness: **executed_pass 23, executed_fail 0, reported_blocked 6**, level
`3-offline-automated; no server booted, no socket opened, no database read, no client run`
([Task14_8e_scenario_matrix_measured.txt](file:///D:/TRTH_SERVER_20261028-main/reports/Task14/evidence/Task14_8e_scenario_matrix_measured.txt)).
What raises A3/C3 above offline automation is the level-5 measurement in §8: across the Owner's retained boots the
procedure was handed **32 avatar clears and 99 costume clears**, and the schema as installed stored 32 of 32 in
the avatar half and **0 of 99** in the costume half (96 refused by the `<> 0` rule, 3 on a row no log observed);
in the boots built after the 14.8-D guard the log-level count agrees at the finer scope — the avatar half held all
32 of its clears while the costume half lost 42 of its 51 back to the stored row
([Task14_8e_log_reconcile_measured.txt](file:///D:/TRTH_SERVER_20261028-main/reports/Task14/evidence/Task14_8e_log_reconcile_measured.txt)).
The memory side was always correct, in both halves; the store is where the item stayed stuck, which is exactly
what the repair in §6 changes.

## 10. Interpretation of a green sweep in a tree with a pending revert

The whole-runner sweep is the only way to see whether this repair broke anything elsewhere, and its tally must be
read with DW-032 in mind: the Owner's staged `git revert --no-commit 36a7920` withdraws 17 instrument/evidence
files while the source those instruments pin stays shipped. The sweep was run to completion after the repair
(`%TEMP%/task14_1_final_sweep.log`, 4,644 lines, exit 0, counted from its own `^RESULT … tools/` verdict lines):

| verdict | count | which |
|---|---|---|
| `PASS` | 34 | includes `tools/run_task14_8e_regression_acceptance.sh`, the +1 over the 33 that DW-016 records for this tree, and `run_task14_8d_equip_slot_acceptance.sh` and `run_task14_1_acceptance.sh` still green |
| `FAIL` | 11 | **8 = DW-032**: `run_increment13_acceptance`, `run_increment13_mutation_controls`, `run_increment21_acceptance`, `run_increment21_mutation_controls`, `run_task14_2_acceptance`, `run_task14_3_4_acceptance`, `run_task14_7_acceptance`, `run_task14_8_acceptance` — the reverted pins read 4 RX / 10 TX against a table declaring 4 RX / 11 TX, and the reverted hazard TSV no longer matches a fresh generator run ("NOT REPRODUCIBLE: the shipped register does not match a fresh run"). **3 = DW-016**: `run_increment22_scratch_dryrun`, `run_increment24_scratch_dryrun`, `run_increment24_validation` — historical guards that refuse to re-pin a dormant/pre-activation record against the now-armed tree |
| `SKIPPED` | 2 | `run_increment22_mutation_controls.sh`, never run at the Owner's standing instruction, plus the sweep's own self-exclusion line |

**11 FAIL, the same 11, none of them new** — every red names a file or a premise this task did not touch, and no
red points at the schema text, the repair tool, the SP model, the layout probe or the equip suites. That is the
attribution, and it is why this report does not present a green sweep it does not have. A red belonging to
DW-032 or DW-016 is not evidence about 14.8-E, and silencing one by relaxing an expectation would be the exact
thing the Owner's standing rule forbids — so nothing was relaxed. Until the Owner decides whether the revert
stays, the sweep cannot certify the shipped tree, and no green of mine says anything about it.

## 11. Full rebuild evidence (mandatory, §8 of the directive)

Command, captured in [Task14_8e_rebuild_measured.txt](file:///D:/TRTH_SERVER_20261028-main/reports/Task14/evidence/Task14_8e_rebuild_measured.txt)
from the log at [Task14_8e_rebuild_output.txt](file:///D:/TRTH_SERVER_20261028-main/reports/Task14/evidence/Task14_8e_rebuild_output.txt):

```
"C:\Program Files (x86)\Microsoft Visual Studio\18\BuildTools\MSBuild\Current\Bin\MSBuild.exe" TR_SERVER.sln -t:Rebuild -p:Configuration=Release
```

Incremental build was not used: `-t:Rebuild` recompiles every project. `MSBuild version 18.11.0-1.26475.11`,
**0 Error(s)**, 123 Warning(s) (pre-existing IDs CS0169/0219/0414/0618/0649/0660/0661), exit code 0. The command
was executed twice in this task — once at 05:08 as §8 requires, and again at 05:50 *after* the schema repair was
applied, so that no reader has to ask whether the reported binaries precede the change being reported. The second
run is what produced the table below (elapsed 3.18 s); six projects produced executables, including both targets
the directive names. No existing executable was substituted: the rebuild was attempted first, and an earlier
attempt in this task that carried a misspelt switch was refused with `MSB1001` and is recorded as a refusal, not
a build.

| binary | last-modified | size | sha256 | fresh? |
|---|---|---|---|---|
| `bin/AgentServer.exe` | 2026-11-19 05:50:42.126 | 1,681,408 | `85a3e732054cc7d5302c247921593da8483882e8bb0634163a355bcdc482fdc3` | yes |
| `bin/RoomServer.exe` | 2026-11-19 05:50:43.245 | 764,928 | `99e82938d4088343342f69c06178e090c3e8c037b219447cfec6e2ffbe87b73f` | yes |
| `bin/CommunityAgentServer.exe` | 2026-11-19 05:50:42.340 | 68,096 | `c1c2b3ffbb10c89cb50ca3bb3e1b08f4cab215cd2c4d5a82482c40d0e36bf1a4` | yes |
| `bin/LoadBalanceServer.exe` | 2026-11-19 05:50:42.519 | 66,560 | `58b629a5b555a15f9164889a452c49afd8b421956cb611f54e6b213f3ba13e44` | yes |
| `bin/RelayServer.exe` | 2026-11-19 05:50:42.691 | 77,824 | `b1563fd01176daa913ee9375e2877116e121a23fb48c8a292a082a16cc0d0731` | yes |
| `bin/TRServerSetup.exe` | 2026-11-19 05:50:43.396 | 31,744 | `d04fb37c4f0b00ace05806007502c5c3bc53db8e8c715ead8d61df1f81d0b93c` | yes |

Both targets post-date the newest source file they include (`MyRoomHandle.cs`, 2026-11-19 01:16:03.240), so no old
binary is being reported as new. Their SHA-256 is *unchanged* from before this task, which needs an explanation
rather than a hand-wave: no production source line changed in 14.8-E (the §2 gate, worktree and index identical to
HEAD), and both projects compile deterministically — measured, not assumed:
`<Deterministic>true</Deterministic>` at `AgentServer/AgentServer.csproj:14` and `RoomServer/RoomServer.csproj:14`.
New timestamps with identical bytes is the correct signature of "rebuilt from unchanged source", and it is also
the signature of the repair itself: **the fix is in the schema text, not in the IL**, so no binary could have
carried it.

## 12. Bug A and Bug B, answered separately and classified

**Bug A — Avatar/Costume equipment remains stuck.** Classification: **Database/Data Issue**, with one
`Missing Implementation` sub-part already registered. Cause identified and corrected in the schema text: the 14
`AND <bare> <> 0` atoms in `usp_myRoomSetCostumeCharacterSetting`, measured to refuse 96 of 99 costume unequips
in the Owner's own logs while the avatar procedure, without those atoms, stored 70 of 70. Not a source regression
(§3, §4). Residual honesty required: the live procedure text was never read by this task, so "the repair removes
the cause" is proven against the archived install input and the behaviour the logs show; the Owner's
`SHOW CREATE PROCEDURE` output is what converts that into a statement about the running server. A second,
independent stuck-item cause stays where it is registered: DW-028, item 58018 is a background the server itself
publishes (`usp_getUserInfo` projects `IFNULL(talesbookbg, 58018)`) while `usp_hasUserItem` looks only in
`tblAvatarUser` for position 126, so it can be worn and never owned; DW-031 is the ownership-chain fall-through
that overwrites a correct answer for the same `fdItemDescNum`.

**Bug B — Costume item affects Avatar slot.** Classification: **Protocol Compatibility Issue**. Cause identified
and the channel closed: the `SaveCharSetting` part list is not int32-LE count + 4-byte records; the baseline
reader clamped a count that could not fit and produced 118 fabricated (slot, kind) pairs over 94 frames, each of
which the validator wrote into the slot it was *told* about — a costume item value appearing in an Avatar slot.
The only decoding that fits all 94 frames is int32-BE count + 8-byte records + 4-byte filler, whose records carry
a leading byte equal to the frame's own character in 1017/1017 and slots inside 1..14 with no exceptions. Repaired
by the 14.8-D guard, kept by this task: the block is now refused (91 of 94 frames) and 0 pairs are fabricated,
which is why the memory-side half of the Owner's complaint stops at the source rather than at a cosmetic fix.
Not "resolved" in the fuller sense: refusing the block means the worn-item list in those requests does nothing at
all, so the authoritative record definition plus the two tables' before/after rows for one live equip are still
required — DW-036.

Neither bug is claimed as resolved without its cause named, and neither is claimed as resolved on the Owner's
screen, which no tool in this task is permitted to look at.

## 13. Remaining blockers, with the verification level each one needs

| id | blocker | what is missing | level that closes it |
|---|---|---|---|
| DW-032 | the staged, uncommitted revert of `36a7920` (17 files) and the 8 sweep reds it causes | an Owner decision whether the revert stays | Owner's call; until then the sweep cannot certify this tree |
| live procedure text | whether the installed `usp_myRoomSetCostumeCharacterSetting` still contains the 14 atoms | `SHOW CREATE PROCEDURE` — one read-only statement | 5 (Owner) |
| DW-036 | the authoritative `SaveCharSetting` record layout | a definition of the 8-byte record's leading byte, plus `tblAvatarCharacterSetting` / `UserCostumeCharacterSetting` rows before and after one Costume equip | 6 (Owner) |
| DW-028 / DW-031 | 58018 as a published-but-unowned item, and the ownership-chain fall-through | the Owner's data decision on the missing `tblAvatarUser` row | 5/6 (Owner) |
| DW-023 | live Client verification of the equip routes on the rebuilt binaries | the Owner boots `bin/AgentServer.exe` (`85a3e732…`, 2026-11-19 05:50:42) and `bin/RoomServer.exe` (`99e82938…`, 05:50:43) | 6 (Owner) |
| rotation | DW-030: the equip argument rests on rotating dump files | the corpus will age out; census re-run required before any new claim | instrument |

## 14. Deferred Work Register — why no row was added here, and what should be

A natural closing row for this task is "live database procedure text unverified and `database/` un-versioned".
That row belongs in `Deferred_Work_Register.md`, and in `Development_Priority_Roadmap.md` and
`Task14_Overall_Progress.md` — **all three of which are inside the Owner's 17-file staged revert**. Editing them
now would either land on top of content the Owner has staged and not committed, or be silently withdrawn by the
revert when the Owner resolves DW-032. So nothing was written into them, their staged content is untouched, and
this section stands as the record of the row that needs adding once DW-032 is resolved. Committing this task's
own files uses explicit pathspecs (`git commit -- <paths>`), which leaves the staged index exactly as the Owner
left it.

## 15. What this task did not do

No database connection, statement or data change of any kind. No Client launched, no server booted, no level-6
claim. No opcode, packet layout, field, response value, item definition, reward or mechanic invented; the layout
work scored candidates against the Owner's traffic instead of proposing one. No Shop, no Task 14.5 Events, no
other system, no final audit. No production C# source edited, no `settings.ini` touched, no published commit
amended, no Git history rewritten, no old evidence edited or deleted. `run_increment22_mutation_controls.sh` was
not run and is reported SKIPPED.
