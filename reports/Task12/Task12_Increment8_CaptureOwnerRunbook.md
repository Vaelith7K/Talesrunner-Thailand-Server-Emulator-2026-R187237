# Task 12 — Increment 8, Part E: Capture Owner Runbook

Audience: whoever operates the R187237 server and can run a client session.
Purpose: produce protocol **evidence** that this workspace can classify offline.
Applies to: the diagnostic capture path only.

> ## The one rule this runbook exists to enforce
>
> **Turning capture on is not turning translation on.** Everything below changes *what the server
> writes to its own log files*. It never changes a byte that goes to or comes from a client, never
> changes which opcode a packet carries, and never promotes a mapping.
>
> Two settings are on that axis and are **out of scope for this runbook**:
> `EnableRxTranslation` and `EnableTxTranslation` ([Conf.cs:210](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer/Conf.cs#L210),
> [:219](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer/Conf.cs#L219)). They are `false`
> in code, their keys are **absent** from `bin/settings.ini`, and they must stay that way until
> **activation approval** is given separately. Nothing in this runbook asks you to set them, and a
> capture whose value comes from a translation-on server is a different kind of evidence that this
> increment does not request. Do not run a login experiment to "see what happens" — that needs its
> own approval.

### Switch map — which knob touches which axis

| Key (`bin/settings.ini` `[Server]`) | Code default | Axis | What it changes | Task 12 rule |
|---|---|---|---|---|
| `ProtocolDebug` | `true` in code ([Conf.cs:182](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer/Conf.cs#L182)) **and** in [bin/settings.ini:29](file:///D:/TRTH_SERVER_20261028-main/bin/settings.ini#L29) | diagnostics only | whether `protocol_dump.tsv` / `opcodes_seen.tsv` / `intercept.txt` are written at all | the rule is **OFF by default**; today's shipped value is a recorded deviation (Part D **N-8**) — see §1.4 |
| `ProtocolCaptureFullBody` | `false` ([Conf.cs:227](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer/Conf.cs#L227), settings.ini:36) | diagnostics only | whether a row records up to the cap instead of the legacy 256-byte window, and whether `cap_len` / `truncated` are filled | **keep OFF** unless you are doing an approved capture |
| `ProtocolCaptureMaxBytes` | `65536` ([Conf.cs:234](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer/Conf.cs#L234), settings.ini:37) | diagnostics only | per-row body cap, clamped to [256, 4 MiB] | leave at 65536 — see §2 |
| `ProtocolDumpMaxFileBytes` | `8388608` (settings.ini:38) | diagnostics only | per-file size before rotation; `0` disables rotation | see §2.3 — rotation **deletes** the oldest backup |
| `ProtocolDumpKeepRotations` | `4` (settings.ini:39) | diagnostics only | how many `.1 … .4` backups survive | raise to `8` for long sessions |
| `ClientProfileId` | `R187237` ([Conf.cs:201](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer/Conf.cs#L201)) | behaviour | which client profile the listener binds | do not change; §5 uses it to *identify* the session |
| `EnableRxTranslation` | `false`, key absent | **behaviour / mapping** | rewrites inbound wire numbers | **do not touch** without activation approval |
| `EnableTxTranslation` | `false`, key absent | **behaviour / mapping** | rewrites outbound wire numbers | **do not touch** without activation approval |

Runtime files written (all under the server's `bin` directory,
[ProtocolDump.cs:30-33](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Network/ProtocolDump.cs#L30)):

* `Logs\Agent\protocol_dump.tsv` — the table. v2 header has 18 columns:
  `time dir phase raw_opcode raw_name raw_name_evidence logical_opcode logical_name
  logical_name_evidence mapping_applied scope pkt_len cap_len truncated flag ip
  inner_raw_unresolved hex`
* `Logs\Agent\opcodes_seen.tsv` — one row per (direction, opcode) ever seen.
* `Logs\Agent\intercept.txt` — human-readable rendering with `raw=… logical=… map=… pkt=… cap=…
  trunc=…` and the hex under it.
* `Logs\Agent\Info\yyyyMMdd_HHmmss_Agent.log` — the boot log, including the settings echo (§1.3).

---

## 1. Enabling diagnostic capture safely

### 1.1 Pre-flight (30 seconds, no restart)

1. Confirm you are about to change **only** diagnostics keys. `EnableRxTranslation` and
   `EnableTxTranslation` must be absent or `false`; `ClientProfileId` must stay `R187237`.
2. Check free disk on the server host. A full-body login+lobby session is dominated by the two big
   payloads (see §2.2); budget **2 GiB free** for a comfortable session, not 200 MiB.
3. Make a pristine copy of whatever is in `bin\Logs\Agent\` **right now** and keep it. Rotation and
   the schema roll-aside (§4.1) are the only ways this evidence gets destroyed.

### 1.2 Enable

Edit `bin\settings.ini`, `[Server]` section, and set:

```ini
ProtocolDebug=true
ProtocolCaptureFullBody=true
ProtocolCaptureMaxBytes=65536
ProtocolDumpMaxFileBytes=0
ProtocolDumpKeepRotations=8
```

`ProtocolDumpMaxFileBytes=0` turns rotation **off** for the duration of a capture
([ProtocolDump.cs:303-308](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Network/ProtocolDump.cs#L303):
with `cap <= 0` the rotate branch is never taken). Prefer that during an evidence session: with the
default 8 MiB / 4 rotations, rows older than ~170 large payloads are **deleted**, and a deleted row
cannot be re-derived offline. Put it back to `8388608` when you are done (§1.4).

Then restart the Agent server. The capture settings are read once at boot
([Form1.cs:652-665](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer/Form1.cs#L652));
absent keys keep the code defaults, so if a line is missing nothing surprising is enabled.

### 1.3 Verify — from the server's own log, not from memory

The boot log prints exactly what the process decided
([Form1.cs:667-671](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer/Form1.cs#L667)).
Grep the newest `Logs\Agent\Info\*_Agent.log` for:

```
ProtocolDebug=True
ProtocolCaptureFullBody=True ProtocolCaptureMaxBytes=65536 ProtocolDumpMaxFileBytes=0 ProtocolDumpKeepRotations=8
wireNameTable=… rows=2450
ClientProfileId=R187237 EnableRxTranslation=False EnableTxTranslation=False
```

That last line is the safety proof: it is the same line that would show `True` if translation had
 somehow been enabled. **Do not ship a capture whose boot log shows
 `EnableRxTranslation=True` / `EnableTxTranslation=True`** unless you were specifically granted
 activation approval and the hand-back notes say so — that capture is E-8/E-9-class evidence and
 must not be mixed into an ordinary diagnostic bundle.

### 1.4 Two escape hatches, and what "OFF by default" means here

* **Per-run, no config edit, no restart:** create an empty marker file
  `bin\Logs\Agent\protocol_dump_verbose`. `VerboseDump()`
  ([ProtocolDump.cs:169-171](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Network/ProtocolDump.cs#L169))
  checks its existence on every row, and `ResolveCaptureBytes`
  ([ProtocolDump.cs:138-154](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Network/ProtocolDump.cs#L138))
  then uses the configured cap instead of the legacy 256 bytes. Delete the marker to go back.
  Precedence is: live-spam rows always 16 bytes → `ProtocolCaptureFullBody` → verbose marker →
  legacy 256.
* **Today's shipped default is `ProtocolDebug=true`**, which contradicts the OFF-by-default rule in
  this increment's spec. It was **not** changed here, because that file governs operator-visible
  behaviour. Until the deviation is resolved (Part D **N-8**), "capture is off" is only true in the
  weaker sense: rows are written, but bodies stay at the 256-byte window and nothing is promoted.
  If you want a quiet server today, set `ProtocolDebug=false` in `bin\settings.ini` — that is a safe,
  reversible, diagnostics-only edit — and record that you did it in the hand-back note.

### 1.5 Rollback

Restore `bin\settings.ini` to the values in §1.2 *reversed* (`ProtocolDebug=false` or `true` as the
owner prefers, `ProtocolCaptureFullBody=false`, `ProtocolDumpMaxFileBytes=8388608`,
`ProtocolDumpKeepRotations=4`), delete the verbose marker if you made one, and restart. Rollback
touches no packet, no database row, no mapping and no approval list.

---

## 2. Configuring the capture size limit

### 2.1 The rule

Leave `ProtocolCaptureMaxBytes=65536`. It is clamped to `[256, 4194304]`
(`MinCaptureBytes`/`MaxCaptureBytes`, [ProtocolDump.cs:41-42](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Network/ProtocolDump.cs#L41))
and 64 KiB already exceeds every login-path payload observed so far. A larger cap buys nothing;
a smaller cap re-creates the truncation that blocked B-05.

### 2.2 Why 64 KiB is the right number (measured, not guessed)

| Wire | Meaning (client name table) | `pkt_len` seen | legacy 256 window | at 65536 |
|---|---|---|---|---|
| `1200` S→C | `eServer_GET_SERVERSETTING_INFO_ACK` | 23,846 B | truncated (10 rows, all `truncated`) | complete |
| `1004` C→S | `eServer_GAME_OPTION_SET_REQ` | 728–734 B | truncated (8 rows) | complete |
| `160` S→C | — | 22,286 B | truncated | complete |
| `984` S→C | — | 422 B | truncated | complete |
| `1624` S→C | — | 430 B | truncated | complete |
| `2`, `17`, `18`, `850` | login family | 259 / 263 / 426 / up to 426 | truncated (850 mixed) | complete |

Row cost: the hex column is 2 characters per body byte, so a full 23,846-byte row is ~47.7 KiB of
text. Ten of those plus a normal login path ≈ 0.5 MiB. A whole session stays comfortably under a
few hundred MiB.

### 2.3 If you must use rotation instead of `=0`

Keep `ProtocolDumpMaxFileBytes` ≥ 64 MiB for a full-body session (at 8 MiB the big payloads push
each other out within one login), and `ProtocolDumpKeepRotations` ≥ 8. Naming is
`protocol_dump.tsv.1 … .N`, and the **oldest is deleted** when it exceeds `N`
([ProtocolDump.cs:344-374](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Network/ProtocolDump.cs#L344)).
Copy the whole family off the host before the next session, not after.

---

## 3. Collecting the required packet directions

A capture is only useful for the directions it actually contains. The corpus now on hand has 15
C→S wires and 23 S→C wires out of 38 observed, and **0 rows** for several login-critical pairs —
which is why the Part C review allows 0 promotions.

### 3.1 Per-session checklist

For each session, tick both directions of what you intended to see. `dir` in the TSV is `C->S`
(client→server) or `S->C` (server→client); if a required row is missing, the session did not
produce it and must be repeated — nothing offline can substitute.

| # | Required rows | Direction | How to make them appear | Status today |
|---|---|---|---|---|
| 1 | `71` | S→C | log in, reach the lobby (server answers avatar request `1800`) | **absent** (E-1) |
| 2 | `377` | S→C | open the game-options panel (answers `858`) | **absent** (E-1) |
| 3 | `1004` | C→S | save game options | present but truncated (E-3) |
| 4 | `1200` | S→C | login → server settings blob | present but truncated (E-3) |
| 5 | `1456` C→S, `190` S→C, `815` S→C | both | character select, server-time answer, forced disconnect | absent (E-2) |
| 6 | `983` C→S + `653` S→C | both | DOM-info request/answer pair | absent (E-2) |
| 7 | `2050` S→C | S→C | a kick | absent (E-2) |
| 8 | `1761` C→S, `217` C→S | C→S | stay connected past one ping interval | present, complete (E-8 needs the mapping-exercised version) |
| 9 | Room wrapper (`10017`) + inner Room opcodes | both, inside a Room | lobby → enter a room → play | absent (E-5, N-4) |
| 10 | Community / LBS inner payloads | both | a Community session | absent (E-7) |
| 11 | wire `363` C→S | C→S | already captured; needs a *name*, not a capture | present, complete, unnamed (N-5) |

### 3.2 Direction is part of the evidence

Intake keys every record by `dir / raw_opcode / logical_opcode / mapping_applied`, and the review
refuses to let an S→C row support a C→S claim. Five register rows are already known to declare the
wrong direction (Part D **N-3**), so do not "help" by labelling a row to match the register — label
it as captured. If the register disagrees, that disagreement is itself a finding worth shipping.

### 3.3 What a session must NOT include

No translation gates flipped (§header), no `Opcodes.cs` or manifest edit, no database change, no
third-party proxy that rewrites bytes. A capture whose provenance is unclear is worse than no
capture, because the intake tool will still accept its rows and a reviewer must then re-derive the
provenance by hand.

---

## 4. Preserving complete original capture files

### 4.1 Two things that silently damage originals

1. **Rotation** deletes the oldest backup (§2.3).
2. **Schema roll-aside**: when the server starts and finds a file whose first line is not the
   current 18-column header, it renames that file to `<name>.pre-current-schema[.N]` and starts a
   fresh headered file
   ([ProtocolDump.cs:314-342](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Network/ProtocolDump.cs#L314)).
   Your old evidence is *not* lost, but it is no longer at the primary path. Keep those files: the
   intake tool deliberately discovers rotated **and** rolled-aside siblings, oldest schema first,
   so a mixed-v1/v2 bundle is readable — v1 rows simply carry no `truncated`/`mapping_applied` and
   are treated as "not recorded", never as "not present".

### 4.2 Hand-back bundle (exact contents)

One ZIP per session, nothing edited, nothing truncated, no re-saving through Excel:

```
protocol_dump.tsv            (+ .1 … .N if rotation happened)
protocol_dump.tsv.pre-current-schema[.N]   (if present)
opcodes_seen.tsv             (+ rotated siblings)
intercept.txt                (+ rotated siblings)
Info/<every *_Agent.log covering the session>
settings.ini                 (the exact file used for that run)
SESSION.txt                  (see §4.3)
```

Do not delete or "clean" the `.pre-current-schema` files and do not concatenate the rotated ones —
intake reads them in order and reports the schema it found per file.

### 4.3 `SESSION.txt` — the fields that remove the ambiguity we currently have

Today 121 of 411 records fall in time windows shared by more than one session, so their date basis
is `ambiguous_multiple_session_windows` (Part D **N-9**). Please fill in:

```
session_label  : e.g. 2026-11-10_R187237_login_lobby_01
client_version : R187237            ; must match ClientProfileId in the boot log
server_build   : <ServerBuild= line from the boot log>
host           : <machine name>
start_utc      : 2026-11-10T09:12:03Z
end_utc        : 2026-11-10T09:31:44Z
account        : <test account name>  ; no password, no token, nothing secret
actions        : login -> lobby -> options panel open -> options saved -> kicked
translation    : EnableRxTranslation=False EnableTxTranslation=False   ; copy from the boot log
notes          : anything unusual (proxy, reconnect, crash, second client on the same host)
```

**Never** put credentials, session keys, or ECC-exchange bytes in the hand-back note — the dump
already contains packet hex, so the note only needs identity and timing.

### 4.4 Integrity

`capture_intake.js` records sha1, byte size, mtime and per-file schema for every input and re-checks
that it did not modify anything (`read_only_check`). Do not re-hash or "fix" a file first: an
original with an odd mtime is still evidence, and intake reports the drift rather than hiding it.

---

## 5. Identifying the correct R187237 session

The wrong-client capture is the most expensive mistake available here, because it looks exactly
like a right one.

1. **Before the session:** the boot log line
   `ClientProfileId=R187237 EnableRxTranslation=False EnableTxTranslation=False` (Form1.cs:671)
   says which profile the listener bound. `Conf.ClientProfileId` defaults to `R187237`
   ([Conf.cs:201](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer/Conf.cs#L201)).
2. **The client itself:** confirm the client build/version you launch is R187237, and record it in
   `SESSION.txt`. One client version per server instance (Strategy A) — do not mix builds inside a
   bundle.
3. **The strongest signal is the wire numbers.** R187237 numbers are the *raw* column. If the
   `raw_opcode` values you see are the logical R186632 numbers instead (e.g. you see `716` where
   `217` is expected, or `1203` where `1800` is expected), you are looking at the wrong client or
   at a server with translation enabled — stop and re-do, do not ship it.
   Reference pairs from the currently-held corpus: `217 C->S`, `1800 C->S`, `858 C->S`,
   `1004 C->S`, `1761 C->S`, `1200 S->C`, `1091 S->C`, `1420 S->C`.
4. **The name column:** `raw_name` / `raw_name_evidence` are filled from the 2,450-row
   CSV-derived table. Names like `eRoom_*` appearing on an *outer* wire are expected in some places
   and are a flag, not an error — 18 such claims are already quarantined (Part D **N-4**).
5. **Multiple processes:** intake reports `server_processes: 8` and `intercept_sessions: 3` for the
   existing bundle. If you started the Agent more than once, keep every `Info/*.log` so intake can
   attribute records; if you started two Agents on one host, capture on one only.

---

## 6. Importing captures with `capture_intake.js`

Run from the workspace root (`D:\TRTH_SERVER_20261028-main`). Node only; nothing is built.

```
node tools/capture_intake.js
```

That reads the shipped paths. For a hand-back bundle in its own directory:

```
node tools/capture_intake.js \
  --dump   D:/captures/2026-11-10_login_01/protocol_dump.tsv \
  --seen   D:/captures/2026-11-10_login_01/opcodes_seen.tsv \
  --intercept D:/captures/2026-11-10_login_01/intercept.txt \
  --agentlog  D:/captures/2026-11-10_login_01/Info \
  --out    reports/Task12/evidence
```

`--out` is the only place the tool writes. It never edits an input (enforced: `read_only_check`,
`inputs_modified: 0`). Outputs: `intake_manifest.json`, `capture_records.tsv`,
`capture_records.json`, `sessions.json`, `rejected_rows.tsv`.

Read the console summary:

```
inputs        : 11 file(s)
  bin/Logs/Agent/protocol_dump.tsv -> dump-v1 (159 accepted, 0 rejected)
records       : 411
rejected kept : 0 (never discarded)
wires observed: 38 (C->S:15, S->C:23)
body evidence : {"complete_bodies_present":29,...}
read-only     : 11/11 inputs unchanged
```

Two things to check on every import:

* **`schema`** — you want `dump-v2` for a new capture. `dump-v1` means the file predates the
  full-body instrument and its rows can never support a body claim (Part D **N-2**).
* **`rejected_rows.tsv`** — rows are kept, never discarded. A rejected row is a schema/field problem
  to report, not data to delete.

**A truncated row never qualifies for a body claim.** Intake records `truncated=yes/no/unknown`
faithfully; the classification and review layers are the ones that refuse to promote on it — which
is the point of §7/§8, not something to work around by editing the file.

---

## 7. Reviewing results with `evidence_classify.js`

```
node tools/evidence_classify.js            # reads reports/Task12/evidence, writes back to it
node tools/evidence_classify.js --evidence reports/Task12/evidence
```

Output is `opcode_observations.tsv` (one row per wire with its length distribution, body
completeness, per-source support, and the `mapping_applied` values seen), `evidence_classification.tsv`
(the **numeric** ladder per observation), `register_reconciliation.tsv` (how the register's 28
claims fare against the data), and `outstanding_evidence.tsv`.

What the numbers mean — and this is the distinction the whole exercise turns on:

* `CAPTURE_CONFIRMED` **on the numeric axis** = "this wire number was seen, with this much body".
  It says nothing about which logical opcode the packet *means*.
* `eligible: 0 (proposal only; runtime untouched)` — the classifier proposes; it never admits.
  Nothing it writes reaches a resolver, a manifest or an approval list.
* `register recon` categories are findings about the *register*, not grants: e.g.
  `register_claim_has_no_capture_row: 16` means 16 claims have no data at all, and
  `register_logical_not_exercised_by_capture: 6` means the capture exercised the number but not the
  pairing (translation was off) — exactly the case that must not be promoted.

With the current corpus: classes `{"CAPTURE_CONFIRMED":13,"SOURCE_VERIFIED":25}` and
1,264 outstanding items. Expect that shape. A future bundle should move specific wires from
`all_captured_bodies_truncated` to `complete_bodies_present`; if it moves *nothing*, the capture was
not the one that was needed (§3).

---

## 8. Inspecting promotion decisions

### 8.1 The review — why each promotion is or is not allowed

```
node tools/promotion_review.js
node tools/promotion_review.js --evidence reports/Task12/evidence
```

Reads `capture_records.tsv` + `opcode_observations.tsv` + the register + the 735-entry manifest +
the 2,450-row name table + source evidence (283 RX dispatch cases, 312 TX emitters), and writes
`promotion_review.tsv` (1,484 claims × 36 columns), `name_matched_entries.tsv`, `collisions.tsv`,
`semantic_conflicts.tsv`, `capture_vs_mapping.tsv`, `promotion_review.md`,
`promotion_review_summary.json`.

Per claim, the columns answer the spec point by point: `direction`, `raw_wire_opcode`,
`logical_opcode`, `process`, `namespace`, `pkt_len_min/max/distinct`, `body_completeness`,
`numeric_class` **vs** `semantic_class` (two separate axes, deliberately never merged),
`collisions`, `semantic_conflicts`, `missing_promotion_requirements`, `blocked_because`, and
`promotion_allowed`.

Current answer: `promotions_allowed = 0`, `automatic_promotions = 0`, semantic axis
`{SOURCE_VERIFIED: 579, NAME_MATCHED: 905}` with **zero** `CAPTURE_CONFIRMED`, while the numeric
axis has 13. The `blocked_because` tally is the honest explanation of why
(e.g. `no provably complete captured body: 1454`, `identity pairing is name/spec-level only: 215`,
`the only name at this wire is a Room-surface name: 18`).

`capture_vs_mapping.tsv` (24 rows) is the file that shows the difference concretely: a wire whose
captured number equals the observed logical value while the manifest says that value should travel
as a different wire. That is the signature of a pairing that has never been exercised — not a
contradiction, and not promotable.

### 8.2 The decision ledger — recording a human decision, reversibly

The review never changes anything. A *person* records a classification, and every record is
attributed and reversible:

```
node tools/promotion_decide.js --list
node tools/promotion_decide.js --history
node tools/promotion_decide.js --verify

node tools/promotion_decide.js --record \
  --actor "<who>" --reason "<why>" --evidence "<ref,ref>" \
  --direction C->S --raw 1800 --logical 1203 --name eServer_GET_AVATAR_REQ \
  --claim-source register --class SOURCE_VERIFIED

node tools/promotion_decide.js --revert R0003-xxxxxxxx --actor "<who>" --reason "<why>"
node tools/promotion_decide.js --record ... --dry-run      # nothing written
```

Rules the tool enforces (do not look for a way around them, and do not file a bug when you hit one):

* **No batch mode.** An unattributed decision is refused.
* **A decision must be one the review made.** `--record` for a wire the review never emitted, or
  with a class the review did not allow, is rejected; overriding a `promotion_allowed=no` verdict
  requires `--override-reason`, and the override is written into the entry where it stays visible.
* **Append-only history** (`decision_history.jsonl`) with a hash chain (`prev_entry_sha1` →
  `entry_sha1`). Editing a past line is detected by `--verify`, which then exits non-zero and writes
  `decision_history_verify.json` with status `BROKEN`.
* **Reverting is not deleting.** `--revert` appends a new entry that drops the named decision from
  the effective stack, uncovering whatever it superseded, and the original evidence and original
  entries are untouched.
* **Input snapshot.** Each entry hashes the evidence files it was based on, so evidence drift
  (a re-import that changed `capture_records.tsv`) is reportable.
* **Write fence.** `--out` pointing into `AgentServer/`, `RoomServer/`, `bin/` or the `.sln` is
  refused. Everything lands under `reports/Task12/evidence`.

**Recording a decision here is not activation.** It does not add a pair to
`ApprovedRxEntries`/`ApprovedTxEntries`, does not edit a manifest, and does not change a gate. It is
the audit trail for a classification, so a later increment can be argued with rather than guessed at.

---

## 9. Exporting the evidence report

Order of operations for a hand-back review (each step reads only what the previous one wrote):

```
node tools/capture_intake.js       --dump … --seen … --intercept … --agentlog …
node tools/evidence_classify.js
node tools/promotion_review.js
node tools/promotion_decide.js --verify
node tools/promotion_decide.js --list
```

Then send, or archive, these files:

| File | What it answers |
|---|---|
| `intake_manifest.json` | what was imported, from where, sha1/size/mtime/schema, how many rows rejected, read-only proof |
| `capture_records.tsv` / `.json` | every record, keyed by `dir/raw/logical/mapping_applied`, with `truncated` honoured |
| `opcode_observations.tsv` | per wire: length distribution, body completeness, per-source support |
| `evidence_classification.tsv` | the **numeric** ladder |
| `promotion_review.tsv` | the two-axis per-claim verdict + `missing_promotion_requirements` + `blocked_because` |
| `name_matched_entries.tsv` | the still-name-only list (the actual to-do list) |
| `collisions.tsv`, `semantic_conflicts.tsv`, `capture_vs_mapping.tsv` | the three negative findings |
| `promotion_review_summary.json` | one-page totals, `runtime_modified:false`, `manifest_modified:false`, `automatic_promotions:0` |
| `decision_history.jsonl` + `decision_state.json` + `decision_history_verify.json` | who decided what, reversibly, and that the chain is intact |
| `outstanding_evidence.tsv` | the machine-readable version of Part D |

Reporting conventions, so the export is not misread:

* Quote counts, not impressions — and always name the axis when you say a class. "13
  `CAPTURE_CONFIRMED`" without the word *numeric* is a misreport.
* A `--verify` result of `BROKEN` stops the export. Fix provenance before publishing conclusions.
* Anything Part D lists as `OPEN` stays `OPEN` in the export even after a capture arrives, until the
  review actually promotes it. An arriving bundle that changes nothing is a normal outcome and should
  be reported as such.
* Nothing in this export path can make Task 12 "complete". Completion needs the semantic axis to move,
  and that needs approvals, not files.
