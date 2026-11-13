# Task 13 Increment 24 — live Client session runbook (PREPARED, NOT RUN)

Status: **prepared only**. Section 5 of the owner's Increment 24 authorization says the session must not
begin before the owner is ready to operate the Client, so this file is the whole of what was done on this
side: the server and the procedure are prepared, and no client, server, socket, login or capture was
started by it. Everything below marked *awaiting owner* is a step that has not happened.

Owner window for this milestone: 21:00–07:00 Thailand time.

## 1. What this session can prove that offline work cannot

Two things, and only two:

* whether the real R187237 client, driving Connection → Login → Authentication → Character Flow, arrives at
  the in-game **Lobby screen** while the authorized RX4/TX2 set is armed — the screen itself, seen by the
  owner, not simulated;
* the **bodies** of the two approved replies, `GAME_OPTION_GET_ACK` (`815 → 377`) and
  `GET_AVATAR_ACK`/`GET_AVATAR_FAIL_ACK` (`1555 → 71`). Their names and field signatures come from the
  client CSV; the retained corpus holds 176 server→client rows with bytes and none of them is either reply
  on either wire (Increment 23 §8). No instrument in this repository can produce them.

Everything else the milestone needs is already measured offline; a session that reaches Lobby proves
Lobby and proves nothing about Room or gameplay, which this milestone must not claim.

## 2. Bounds, restated from the authorization before anything is run

* Qoder does not automate Client interaction and does not handle credentials. The owner performs every
  Client action, including typing anything that looks like an account or a password.
* Capture is ProtocolDump schema v4 with the credential-redaction protections that already ship
  (`AgentServer/AgentServer.Network/ProtocolDump.cs:36`): a packet the policy classifies as credential /
  authentication / key-exchange / session material contributes **no body bytes at all**, its `cap_len`
  goes to 0 and its hex column carries a word instead of hex. Neither the opt-in full-body flag nor the
  verbose marker can widen that decision.
* No credential or account name is recorded, computed, hashed or published — in any file this session
  produces, including this repository's evidence directory.
* Server-side account-table access happens only through the shipped server's own login path. No schema
  change, no manual SQL, no manual row, nothing under `database/` opened, edited or listed for editing.
* No Anti-Cheat bypass or modification.
* No unrelated experiments: one purpose, one screen, then stop.

## 3. Pre-flight, Qoder side — all of it done before the owner sits down

| # | check | command / evidence | required result |
|---|---|---|---|
| 1 | the tree still says exactly what the authorization says | `node tools/approved_activation_set.js` | `ARMED_APPROVED — armed rx=4 tx=2 gates=on/on permitted=6`, exit 0 |
| 2 | the ten validations re-run after activation | `bash tools/run_increment24_validation.sh` with `INC24_VALIDATION_ARTIFACT` pointed at `reports/Task12/Task13/Task13_Increment24_PostActivationValidation.md` | `9 PASS, 1 FINDING (V08), 0 FAIL`, and step 5 reports no drift |
| 3 | the shipped state is byte-stable | the same runner's guarded-hash step | the three activation files match `Task13_Increment24_PostActivationValidation.md` V01 (`Conf.cs 1da58f34…`, `R187237OpcodeTable.cs 1baddaa2…`, `LoginPathRegister.cs 75c2d16c…`) |
| 4 | the server binary the session runs is this tree's | `MSBuild.exe TR_SERVER.sln -t:Rebuild -p:Configuration=Release -v:m -nologo` | exit 0, 0 errors, the warning count this increment recorded as its baseline |
| 5 | the redaction rules the capture depends on are green | `bash tools/run_increment9j_acceptance.sh` | `167/167 increment-9J redaction checks passed` |
| 6 | the capture instruments are green | `bash tools/run_increment9i_acceptance.sh` | `123/123 increment-9I capture-provenance checks passed` |
| 7 | the runtime ini agrees with the armed source | `node tools/approved_activation_set.js`, then `grep -n -e EnableRxTranslation -e EnableTxTranslation -e ProtocolCapture bin/settings.ini` | the authority prints `gates=on/on`; the ini prints `EnableRxTranslation=true` and `EnableTxTranslation=true`; `ProtocolCaptureFullBody` set to the value agreed for the session and `ProtocolCaptureMaxBytes=65536`. **Both halves are required**: the authority reads `Conf.cs`, which is only the compiled default, and `Form1.cs:646-649` overwrites it from the ini on every start — an ini with no key boots dormant no matter what the source says |
| 8 | the old corpus is not overwritten | list `bin/Logs/Agent/` and record the sha256 of `protocol_dump.tsv` before the pass | a named pre-session snapshot exists; the retained corpus under `reports/Task12/evidence/` is untouched |

Item 7 splits into two different kinds of fact, and conflating them is what made this line wrong when it was
first written. `bin/settings.ini` is gitignored, holds the MySQL password, and is re-read by
`AgentServer/AgentServer/Form1.cs:646-649` (gates) and `:652-653` (capture) on every start, so it — not
`Conf.cs` — decides what a running server does. **Measured on 2026-11-13: the ini now carries
`EnableRxTranslation=true` (`bin/settings.ini:40`) and `EnableTxTranslation=true` (`:41`), the last two lines of
the file, CRLF like the rest of it, with an mtime of 04:09:44 — inside this increment's activation window.**
Earlier reads in this same session recorded those two keys as absent, and no tool call this session made is
recorded writing them, so the campaign **cannot attribute the edit**: it is either an owner action or an
unrecorded step of this one, and the report says so rather than picking the flattering reading. What is not in
doubt is the consequence — the armed source and the runtime ini now agree, and a clone of this repository does
**not** reproduce that agreement, because the file is not in Git. Re-running item 7 is therefore mandatory
before any session, and it is the only pre-flight line that reads a file outside version control.
The open decision is unchanged and belongs to the owner: `ProtocolCaptureFullBody=false`
(`bin/settings.ini:36`) is the legacy 256-byte-per-row path — enough to see *which* wires answer and their
lengths, not enough to close the two unknown bodies. The session therefore needs the owner to either set that
one key to `true` or state that the 256-byte rows are what they want. `ProtocolCaptureMaxBytes=65536` is
already above the size either reply needs, so the cap is not the blocker.

## 4. The pass itself — sequenced, with the owner driving

1. Qoder starts `bin/AgentServer.exe` (working directory `bin/`, so the logs land in
   `bin/Logs/Agent/`, `ProtocolDump.cs:45`/`:49`), then reports the process start time in UTC and the
   sha256 of the empty-then-header dump file. *Awaiting owner: "start the server".*
2. The owner launches their own R187237 client and connects to this server. This campaign does not
   launch, patch, attach to, script or otherwise drive the client, and does not read what the owner types.
3. The owner works through login → authentication → character selection → the Lobby screen, and says out
   loud which screen is on the display at each step. The milestone boundary is the Lobby screen; the pass
   stops there. No room, no gameplay, no other content.
4. If a step fails, the owner records the screen and the time; the pass ends there rather than being
   retried with an unapproved change. Each further pass reuses the same authorization (§5) and is reported
   the same way; one "yes" is not a blanket.
5. Qoder stops the server and takes the post-session evidence set (§5) only after the owner has said the
   pass is over.

## 5. Evidence collected after the pass

* `bin/Logs/Agent/protocol_dump.tsv` — snapshot copied to a named file, sha256 recorded, header line
  checked for the schema v4 columns (`timestamp_utc`, `connection_id`, `mapping_applied`, `redacted`).
* The **screen actually reached**, stated in the report as the owner described it — that is the only
  verification level that counts as "visible in the real Client", and nothing in this repository can
  promote a resolver test to it.
* `node tools/capture_intake.js --out reports/Task12/evidence` — the offline intake over the new snapshot,
  which is the only route by which new capture rows become evidence classifications.
* Whether `377` and `71` appear on the wire at all, and with what body, which is what Increment 23 §8
  said only a session can answer; then the reply-side and burst-replay registers are regenerated so the
  registers describe the new corpus rather than the old one.
* No account name, no credential, no client-side file content, no database row appears in any of it.

## 6. Rollback, stated precisely for the state as it is now

Four places, not three — and the fourth is the one that actually decides a running server. The exact inverse
of what Increment 24 wrote:

* `AgentServer/AgentServer/Conf.cs:212` and `:223` — both gates back to `false`;
* `AgentServer/AgentServer.Structuring.Opcode/R187237OpcodeTable.cs:770` and `:777` — both approval lists
  back to `new List<KeyValuePair<ushort, ushort>>().AsReadOnly();`;
* `AgentServer/AgentServer.Structuring.Opcode/LoginPathRegister.cs:37` — `IsOwnerApproved` back to the
  form that grants nothing, keeping its `ProtocolDirection.Rx` branch so the authorization reader can
  still split it by direction;
* `bin/settings.ini:40-41` — the two `Enable…Translation=true` keys **deleted or set to `false`**. Reverting
  only `Conf.cs` does not disarm a boot: `Form1.cs:646-649` takes the value from the ini when the key is
  present, so an ini left at `true` re-opens both gates over the head of the source. This is a gitignored
  owner file, so the campaign does not edit it back without the owner saying so; the owner's own
  `bin/settings.ini.bak-20261108-052234` predates the two keys and shows what the file looked like without
  them.

`node tools/approved_activation_set.js` must then print `DORMANT`, and
`bash tools/run_increment23_acceptance.sh` plus `bash tools/run_increment24_validation.sh` must go green
against that state. Note what that last command does in a dormant tree: its default artifact path is the
**pre**-activation record, and its state guard allows a same-state regeneration, so a rollback re-run
rewrites `Task13_Increment24_PreActivationValidation.md` from the new bytes. Point
`INC24_VALIDATION_ARTIFACT` at a scratch path first if the shipped pre-activation record is to be kept as it
stands. The campaign keeps the armed state unless the owner asks for the rollback.

## 7. Coordinator checklist — filled in at the session, not before

| field | value |
|---|---|
| date / Thailand time window | *awaiting owner* |
| server started (UTC) / stopped (UTC) | *awaiting owner* |
| build used (git commit + Release) | *awaiting owner* |
| `ProtocolCaptureFullBody` for this pass | *awaiting owner decision (§3 item 7)* |
| pre-session `protocol_dump.tsv` sha256 | *awaiting owner* |
| post-session `protocol_dump.tsv` sha256 | *awaiting owner* |
| screen reached, in the owner's words | *awaiting owner* |
| did 377 / 71 appear, with bodies? | *awaiting owner* |
| anything left the Lobby screen unexplained | *awaiting owner* |
