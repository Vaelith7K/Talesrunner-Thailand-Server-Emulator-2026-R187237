# Task 12 — Increment 9K Operator Runbook: R187506 Capture Preparation

**Active target Client:** `R187506`
**Historical reference Client:** `R187237` (all existing corpus, register claims and name tables)
**Repository:** `D:\TRTH_SERVER_20261028-main`
**Baseline HEAD when written:** `fabcadd0d05443e93b204a528c94132c1c3486cb` (`master`, Increment 9J delivered)
**Status:** preparation only.

> **This document does not authorize Qoder to perform a live capture.** Every step below is executed by
> the Owner or by an operator the Owner authorizes, on a machine with a real client install and a real
> database. Nothing in this runbook was executed while writing it: no client was started, no server was
> started, nobody logged in, no packet was sent or received, and no new capture was produced.
>
> Every file path, configuration key, column name and command in this runbook was read out of the
> repository at the baseline commit. Anything that does not exist yet is marked **[to develop]**.

---

## 0. How to read this runbook

There are five evidence categories in Task 12 and they are **not** interchangeable. This runbook tags
each expected observation with the strongest category it can produce, and states the category it is
often mistaken for.

| Tag | Meaning | Source that can produce it |
|---|---|---|
| `OPCODE-CSV` | A number/name pair stated by a client opcode CSV. Proves only what that CSV says. | `csv/R187506/trgame_opcode.csv`, `csv/trgame_unpacked_opcode.csv` |
| `NAME` | The instrument resolved a number to a name from the CSV-derived table or the Agent enum. | `raw_name` / `logical_name` columns of `protocol_dump.tsv` |
| `SOURCE` | Server code demonstrably dispatches (RX) or emits (TX) a named opcode. | reading `ClientConnection.cs`, the `*.Packet` handlers |
| `CAPTURE` | A frame was observed on the wire with its length/truncation state. | `protocol_dump.tsv` / `opcodes_seen.tsv` / `intercept.txt` |
| `RUNTIME-MAPPING` | A row states `mapping_applied=yes`, i.e. a resolver actually rewrote that number. | `mapping_applied` column, translation-ON runs only |

**Standing rule for R187506:** the R187506 opcode CSV is `OPCODE-CSV` evidence. It changes no
classification, no mapping and no gate. `OPCODE-CSV` evidence can never become `CAPTURE` or
`RUNTIME-MAPPING` evidence by comparison, by name agreement, or by the two CSVs having the same row
count. See §9.

---

## 1. Pre-capture checklist

Run this checklist **before** starting the Agent server. Each line is a check, not advice; a failed
line stops the run (§8).

1. **Owner authorization for this specific run is on record** — the scenario ids from §4 being run,
   the Client build, the account to be used, and whether translation gates stay off (default: **yes,
   they stay off**; §3 proves how to verify).
2. **Build from the commit you are capturing on.** Record `git rev-parse HEAD` and the
   `ServerBuild=` line the boot log prints (`AgentServer/AgentServer/Form1.cs:674`). A dump written by
   an older binary cannot be attributed to the current instrument (blocker H-1 in
   `reports/Task12/Task12_Increment9H_Capture_Readiness_Report.md`).
3. **Keep the boot log with the dump.** `AgentServer/AgentServer/Form1.cs:667`, `:668`, `:670` and `:671` are the only lines
   that echo the capture configuration and the gate state; a bundle without them is unattributable.
4. **Archive the previous `bin\Logs\Agent\` bundle outside the repository.** The first write of a new
   schema version rolls the old file aside (`AgentServer/AgentServer.Network/ProtocolDump.cs:406-434`, `.pre-current-schema`), and the
   intake still discovers rolled-aside and rotated siblings — but only while they are still in that
   directory. The retained R187237 corpus must never be overwritten in place (§10).
5. **Disk budget.** Full-body mode at `ProtocolCaptureMaxBytes=65536` writes up to ~192 KiB per row of
   hex text. Budget ≥ 2 GiB free for a login-and-lobby session and keep the run short.
6. **Rotation must be off for the duration of an evidence run**: `ProtocolDumpMaxFileBytes=0`.
   Otherwise `ProtocolDump.RotateIfNeeded` (`:436-466`) **deletes** the oldest backup, and rows are lost
   silently.
7. **R187506 naming caveat — read before interpreting a single row.** The wire-name table the
   instrument loads (`AgentServer/AgentServer.Network/ProtocolDump.cs:546-553` → `tools\trgame_client_opcodes.tsv`) is generated from
   the **R187237** CSV: all 2450 rows cite `csv/trgame_unpacked_opcode.csv:col0`, and it agrees with
   `csv/R187506/trgame_opcode.csv` on only **435 of 2450** wire numbers (§9.2). So in an R187506 run
   the `raw_name` / `logical_name` columns describe the **R187237** meaning of that number. Record the
   numbers; do not read the names as R187506 facts.
8. **A scratch output directory outside the repository** for intake/classification output, e.g.
   `E:\task12\r187506\<yyyymmdd-HHMM>\` (the tracked evidence tree is the R187237 record — §10).
9. **An operator action log** (plain text, kept with the bundle): wall clock, account used, and every
   in-game action with its timestamp. A row still carries no account id, and `connection_id` is a
   random tag, so the action ↔ row pairing comes from this note and nowhere else.
10. **Database reachable and the test account exists.** Scenario S2 (TX 815) emits even when its DB
    load fails; S1/S3 need a real character with equipment/options rows.
11. **XIGNCODE / AntiCheat posture is unchanged and out of scope.** `Conf.EnableXignCode` stays
    `false` (`AgentServer/AgentServer/Conf.cs:195`); the boot log echoes it at `AgentServer/AgentServer/Form1.cs:670`. A run that needs the SDK loaded
    is not covered by this runbook.
12. **Confirm the redaction policy is loaded, not bypassed.** `CaptureRedactionPolicy` is a compile-time
    part of the instrument (`AgentServer/AgentServer.Network/ProtocolDump.cs:261-266`); there is no configuration key that turns it
    off, and any file that claims to add one is a stop condition (§8).

---

## 2. Target Client version: R187506

* **Declared target for all 9K documentation: `R187506`.** Historical reference: `R187237`.
* **`ClientProfileId` is a label, not a validator.** The shipped default is
  `Conf.ClientProfileId = "R187237"` (`AgentServer/AgentServer/Conf.cs:201`); an `[Server]` value
  overrides it verbatim (`AgentServer/AgentServer/Form1.cs:642-644`), it is put into `ProtocolProfile.ProfileId`
  (`AgentServer/AgentServer.Network.Connection/ClientConnection.cs:98` → `ProtocolProfile.cs:31-34`) and the
  resolvers ignore it — `OpcodeRxResolver.FromManifest(bool)` (`:101-104`) and
  `OpcodeTxResolver.FromManifest(bool)` (`:102-105`) read only the enabled flag and the two approval
  lists. **Setting `ClientProfileId=R187506` therefore changes nothing about which numbers are
  translated.** It only changes the string in the boot echo.
* **For a gates-off R187506 evidence run this increment, leave `ClientProfileId` at its default** and
  record the target version in the operator log + the bundle directory name. Renaming the profile
  before the register, the manifest and the name table have been re-bound to R187506 would label the
  bundle with a version the code does not implement.
* **The client-reported version is observable in the capture.** `LoginHandle.cs:301` logs
  `Client protocol version userid:{0} ver:{1}` from the `int16` the client sends in
  `Handle_LoginSuccess` (`AgentServer/AgentServer.Packet/LoginHandle.cs:282`). The account id is replaced by
  `CaptureRedactionPolicy.RedactAccount` (`AgentServer/AgentServer.Network/CaptureRedactionPolicy.cs:165`, token `<redacted>` at
  `:43`), and the intake reads the `ver:` value back per session
  (`tools/capture_intake.js:706-711`). **Expected observation for this run:** the `ver:` value the
  R187506 client reports. **Unknown today:** what that number is — no R187506 frame has been captured.
  The literal prefix `Client protocol version userid:` must stay byte-identical, because the intake's
  regex depends on it.
* **Not yet re-bound to R187506** (each is a separate owner decision and a separate increment;
  **[to develop]** for 9K):
  1. `tools/trgame_client_opcodes.tsv` — the instrument's wire→name table (R187237-derived, §1.7).
  2. `AgentServer/AgentServer.Structuring.Opcode/R187237OpcodeTable.cs` — the R187237 name manifest
     the classifier reads (`tools/evidence_classify.js:41`).
  3. `AgentServer/AgentServer.Structuring.Opcode/LoginPathRegister.cs` — the curated claims, whose
     evidence references are R187237 line numbers.
  4. `AgentServer/AgentServer.Structuring.Opcode/Opcodes.cs` — the logical enum (756 explicit members;
     it agrees with the R187237 CSV on 101 names and with the R187506 CSV on 100, so it matches
     **neither** CSV tail).
  5. `CaptureRedactionPolicy`'s withheld number set, which is derived from that enum
     (`AgentServer/AgentServer.Network/CaptureRedactionPolicy.cs:79`, `:88-108`) — see §4.S4.

---

## 3. Required capture configuration and gate-state verification

### 3.1 The keys (exact names, real defaults, where they are read)

All keys live in `bin/settings.ini`, section `[Server]`. `bin/` is gitignored, so this file is
**per-machine and never committed**. Current file on this machine:
`ProtocolDebug=true`, `ProtocolCaptureFullBody=false`, `ProtocolCaptureMaxBytes=65536`,
`ProtocolDumpMaxFileBytes=8388608`, `ProtocolDumpKeepRotations=4`.

| Key | Code default | Read at | Value for an R187506 evidence run |
|---|---|---|---|
| `ProtocolDebug` | `true` (`AgentServer/AgentServer/Conf.cs:182`) | `AgentServer/AgentServer/Form1.cs:638-639` | `true` — this is the master switch: `ProtocolDump.Write` returns immediately when false (`AgentServer/AgentServer.Network/ProtocolDump.cs:241-244`) |
| `ProtocolCaptureFullBody` | `false` (`AgentServer/AgentServer/Conf.cs:227`) | `AgentServer/AgentServer/Form1.cs:652-653` | `true` (needed for S1/S2/S3 bodies; **cannot** widen a redacted row, `:263`) |
| `ProtocolCaptureMaxBytes` | `65536` (`AgentServer/AgentServer/Conf.cs:234`) | via `Conf` in `:263` | `65536`; clamped to `[256, 4 MiB]` by `ClampCaptureBytes` (`:220-231`) |
| `ProtocolDumpMaxFileBytes` | `8388608` (`AgentServer/AgentServer/Conf.cs:237`) | `:394` | **`0`** — disables rotation, which is destructive (`:436-466`) |
| `ProtocolDumpKeepRotations` | `4` (`AgentServer/AgentServer/Conf.cs:240`) | `:443` | irrelevant while the cap is `0`; `8` if the Owner insists on a cap |
| `EnableRxTranslation` | `false` (`AgentServer/AgentServer/Conf.cs:210`) | `Form1.cs` boot, then `AgentServer/AgentServer.Network.Connection/ClientConnection.cs:98` | **stays `false`** |
| `EnableTxTranslation` | `false` (`AgentServer/AgentServer/Conf.cs:219`) | same | **stays `false`** |
| `ClientProfileId` | `"R187237"` (`AgentServer/AgentServer/Conf.cs:201`) | `AgentServer/AgentServer/Form1.cs:642-644` | leave at default for 9K (§2) |
| `EnableXignCode` | `false` (`AgentServer/AgentServer/Conf.cs:195`) | `AgentServer/AgentServer/Form1.cs:640-641` | **stays `false`** |

Settings are read **once at boot** (`AgentServer/AgentServer/Form1.cs:638-665`); editing the file has no effect until the
server restarts.

The per-run escape hatch for body capture is the marker file
`bin\Logs\Agent\protocol_dump_verbose` (`AgentServer/AgentServer.Network/ProtocolDump.cs:48`, tested per row by `VerboseDump()` at
`:233-236`). It raises the window to the configured cap without a restart, and like the opt-in key it
**cannot** reopen a redacted row (`:263`, ladder at `:202-218`). Delete it when the run ends so the
next operator does not inherit it.

### 3.2 Gate-state verification — do this on every run

1. **Before starting:** confirm the approval lists are empty in the source you built:
   `R187237OpcodeTable.cs:768` (`ApprovedRxEntries`) and `:773` (`ApprovedTxEntries`) — both are
   `new List<KeyValuePair<ushort, ushort>>().AsReadOnly()`.
2. **Start the server and read the boot log.** The lines that must appear are
   `AgentServer/AgentServer/Form1.cs:667` (`ProtocolDebug=`), `:668` (the four capture keys), `:670` (`EnableXignCode=`) and
   `:671` (`ClientProfileId=… EnableRxTranslation=False EnableTxTranslation=False`), plus
   `:674` (`ServerBuild=`).
   * A boot log that echoes **only** `ProtocolDebug=` is a pre-9I/9J binary → **stop** (§8).
   * `EnableRxTranslation=True` or `EnableTxTranslation=True` in a gates-off run → **stop**, quarantine
     the bundle.
3. **Prove it from the data, not just the echo.** In a gates-off run every RX/TX row must have
   `raw_opcode == logical_opcode` and `mapping_applied=no`
   (`AgentServer/AgentServer.Structuring.Opcode/OpcodeRxResolver.cs:101-104` / `OpcodeTxResolver.cs:102-105` return the input unchanged when
   disabled/unknown; the resolver's own decision is what fills the column, `ProtocolDump.cs:261-266`
   region and the 9I change record). A row with `mapping_applied=yes` in a gates-off run means the
   bundle is not what the operator said it is.
4. **Record the state in the bundle**: copy the boot log and `bin/settings.ini` next to the capture
   files, and note `git rev-parse HEAD`.

---

## 4. Capture scenarios

Every scenario below assumes §1 and §3 passed, gates **off**, and the §5 output handling.
"Expected" means what the shipped code path produces today, read from source — it is a prediction, not
evidence. Only the row is evidence.

### S1 — TX: logical 1555 `eServer_GET_AVATAR_ACK`, candidate wire 71

> Terminology: the TX resolver maps **logical → raw wire**, so the mapping under test is
> "logical 1555 → wire 71". With the gates off, `raw_opcode` stays 1555 and the wire 71 half of the
> claim is **not observable at all** in this run.

* **Trigger (any one):** open/save/close the StatSystem page
  (`PackedAckMap.cs:113`, `:144`, `:291`), equip or unequip an item
  (`AgentServer/AgentServer.Packet/ItemHandle.cs:245`/`:252` → `AgentServer/AgentServer.Structuring/Account.cs:968` → `_sendAvatarInfoOK` → send at `:1044`), or view your
  own FamilyInfo (`AgentServer/AgentServer.Packet/CoupleHandle.cs:231`, fires after a 600 ms continuation). Avoid the
  `checkEquipmentItem` route (`AgentServer/AgentServer.Structuring/Account.cs:916`): it needs both the avatar diff (`:934`) and
  `bDefaultAvatar` (`:937`).
* **Collection point:** `ProtocolDump.Tx(...)` runs **after** the egress opcode rewrite
  (`AgentServer/AgentServer.Network.Connection/ClientConnection.cs:254-256` reads the logical opcode and resolves it, `:257-266` rewrites it on a private copy, dump at `:268`), so the row shows the bytes that go out.
* **Expected v4 row:** `dir=S->C`, `logical_opcode=1555`, `raw_opcode=1555`, `mapping_applied=no`,
  `pkt_len=360` (`GET_AVATAR_ACK.cs:16-28`, `bodyNeed = 353` at `:22`, `Conf.AvatarDyePadBytes = 130`
  at `AgentServer/AgentServer/Conf.cs:186`), `cap_len=360`, `truncated=no`, `redacted=no`.
* **Discriminator you must apply:** the same opcode number is also written by
  `GET_AVATAR_FAIL_ACK.cs:10`, and wire/number 71 is itself a live logical value
  (`AgentServer/AgentServer.Structuring.Opcode/Opcodes.cs:239 eServer_Divination_CHECK_FREE_ASK = 71`). Length (360 B) plus the operator's action
  note is what separates the three cases; the number alone separates none of them.
* **Evidence still missing:** (a) any S→C row with `logical_opcode=1555` at all — today there is none
  in the retained corpus; (b) the actual body bytes on a real R187506 client; (c) any observation of
  the number 71 emitted **by** this code path.
* **A successful observation proves:** the server emits logical 1555 with a 360-byte inner frame on an
  R187506 client connection (`CAPTURE` + `SOURCE`). It also proves the instrument stored the whole
  body (`cap_len == pkt_len`, `truncated=no`).
* **It does not prove:** that the R187506 client expects 1555, that 1555 ever travels as wire 71
  (`RUNTIME-MAPPING` requires `mapping_applied=yes`, which needs an approved translation run), the
  field meanings inside the 353-byte half, or anything about the client-side struct. The
  `1555→71` / `71→914` pair cannot even be co-approved: the chain guard throws
  `TX mapping chain detected` (`AgentServer/AgentServer.Structuring.Opcode/OpcodeTxResolver.cs:58-64`), and the DG-03 whole-set veto stays.
* **Invalidates the row:** `truncated=yes` (360 > the 256-byte legacy window ⇒ full-body mode is
  mandatory); no action note; `redacted=yes` (would mean the fail-closed rule fired on an
  unclassifiable frame — a finding to report, not a usable body).

### S2 — TX: logical 815 `eServer_GAME_OPTION_GET_ACK`, candidate wire 377

* **Trigger:** log in. The client asks for game options during login:
  `case Opcodes.eServer_GetGameOption` (`AgentServer/AgentServer.Network.Connection/ClientConnection.cs:518-519`) →
  `LobbyHandle.Handle_GetGameOption` (`AgentServer/AgentServer.Packet/LobbyHandle.cs:168`) → `SendAsync(new GameOptionGetAck(...))`
  (`AgentServer/AgentServer.Packet/LobbyHandle.cs:192`) → egress. **No send guard**: the payload is defaulted at `:170` and the DB
  load at `:175` is inside a `try/catch` (`:173-181`), so even a failed load emits an all-empty ACK.
  This makes S2 the cheapest class-A capture available — one login, no in-game action.
* **Expected v4 row:** `dir=S->C`, `logical_opcode=815`, `raw_opcode=815`, `mapping_applied=no`,
  `pkt_len=` **data-dependent** (`2 + 3·(2+L) + 8`; the three blob lengths come from the DB),
  `truncated=no` with full-body mode, `redacted=no`.
* **Discriminators:** number 377 is itself a live logical
  (`AgentServer/AgentServer.Structuring.Opcode/Opcodes.cs:337 eServer_GUILDMATCH_GET_LATEST_MATCH_REQ = 377`) and logical 815 collides with a
  manifest raw (`AgentServer/AgentServer.Structuring.Opcode/R187237OpcodeTable.cs:297`, `("eServer_DISCONNECT_FROM_SERVER_ACK", 815, 1746)`).
* **Evidence still missing:** a real R187506 S→C row for 815 with a complete body, and the actual blob
  lengths the R187506 client sends back on the matching `SET` (S3).
* **Proves:** emission of 815 and the concrete body length/bytes on this client (`CAPTURE`).
* **Does not prove:** the `815→377` mapping, the meaning of the three blobs, or that the R187506
  client accepts the body. A complete body is *content* evidence, not *pairing* evidence — see
  `tools/promotion_review.js:7-21` on why those two axes are kept apart.
* **Invalidates the row:** an unrecorded `pkt_len`; a note that the DB load failed without the
  `GAME_OPTION_GET … macroBytes=` line (`AgentServer/AgentServer.Packet/LobbyHandle.cs:176`) copied into the bundle (an all-empty ACK
  and a loaded ACK are different observations with the same opcode).

### S3 — RX: raw 1004 `eServer_GAME_OPTION_SET_REQ`, candidate logical 429, full 734-byte body

* **Trigger:** finish login, open the client's game-option screen and close/apply it so the client
  dumps the option set. Post-login packet: the account must already exist.
* **Expected v4 row:** `dir=C->S`, `raw_opcode=1004`, `logical_opcode=1004` (gates off),
  `mapping_applied=no`, `ip=<client ip>`, `pkt_len=734` (728 was observed historically — the body is
  data-dependent; **record**, do not assert), `cap_len == pkt_len`, `truncated=no`, `redacted=no`,
  `flag=UNHANDLED` expected, `inner_raw_unresolved` = the raw little-endian read of `body[2..3]`.
* **Why `UNHANDLED` is the correct outcome today:** no `Opcodes` member equals 1004, so the dispatch
  falls to `default:` (`AgentServer/AgentServer.Network.Connection/ClientConnection.cs:1822`) where the two shims get first refusal
  (`:1823` on the wire, `:1826` on the logical), and `ProtocolDump.Unhandled` at `:1835` and neither contains 1004 or 429. Record the flag; do
  not read it as a lost handler.
* **Requirements:** `ProtocolCaptureFullBody=true` (or the verbose marker) with
  `ProtocolCaptureMaxBytes >= 1024`; rotation off (`ProtocolDumpMaxFileBytes=0`).
* **Evidence still missing:** every byte of a complete 1004 body on R187506; whether the R187506
  client still uses 1004 for this at all (that number is an **R187237** `OPCODE-CSV`/`CAPTURE` fact —
  under `csv/R187506/trgame_opcode.csv` the name at 1004 is different, §9.3); the field layout
  (9H §7.6 showed the handler's arithmetic `2 + 3·(2+Lᵢ) + 9` is satisfiable by many triples, so the
  body stays `BodyStatus.Unknown`).
* **Proves:** that this exact client build sent a 1004-byte-basis frame of length N with body B
  (`CAPTURE`), and — from `flag=UNHANDLED` — that the gates-off server does not route it
  (`RUNTIME`-adjacent, negative).
* **Does not prove:** that 1004 becomes logical 429 (that is `RUNTIME-MAPPING`; unreachable with the
  gates off), that `Handle_SetGameOption` (`AgentServer/AgentServer.Packet/LobbyHandle.cs:754`) is the right handler for R187506, or
  any field boundary. Note that 429's R187237 client-basis name is
  `eServer_ANUBIS_START_GAME_ACK` (`tools/trgame_client_opcodes.tsv`), i.e. the raw/logical pair is
  already a known WireCrossing on the historical table.
* **Invalidates the row:** `truncated=yes` combined with any layout claim; `redacted=yes` (would mean
  the frame could not be classified on either basis); a body presented as "validated" when its
  arithmetic is only "satisfiable" — reclassification is not an operator step.

### S4 — Login / authentication redaction verification

This scenario does not collect protocol facts. It verifies that the 9J redaction holds against a real
R187506 login, which is the one thing synthetic tests cannot prove.

* **What the instrument must do** (`AgentServer/AgentServer.Network/ProtocolDump.cs:259-266`): a frame whose raw **or** logical number
  is in `CaptureRedactionPolicy.Sensitive`, or which is named by neither the Agent enum nor the
  wire-name table (`IsUnclassifiable`, `CaptureRedactionPolicy.cs:144`), is written with
  `cap_len=0`, `truncated=yes`, `hex=REDACTED` and `redacted=yes`; every metadata column still lands.
* **The withheld numbers are derived from the shipped enum, not from a CSV**
  (`AgentServer/AgentServer.Network/CaptureRedactionPolicy.cs:79`, built at `:88-108` from name fragments `:50-59` and the exact
  pre-auth names `:64-71`):
  `1, 2, 3, 4, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 72, 243, 1188, 2039` (20 values; pinned by
  `tools/tests/CaptureRedactionAcceptance.cs:815`). Opcode 5
  (`eServer_ADD_HACKING_TOOL_HASH_ACK`, `AgentServer/AgentServer.Structuring.Opcode/Opcodes.cs:19`) is deliberately outside the set.
* **The set is numeric and enum-based, so its high members do not match either CSV.** Measured at the
  baseline: enum 72 is `eServer_NOTIFY_BE_WAIT_LOGIN_STATE_ACK` (`AgentServer/AgentServer.Structuring.Opcode/Opcodes.cs:60`) and 243 is
  `eServer_ESTIMATED_REMAIN_TIME_FOR_LOGIN_ACK` (`:61`) — withheld because their **enum** names carry
  the `LOGIN` fragment — while the R187237 CSV calls those numbers
  `eServer_LALA_GraduatedAlbumUpdate_REQ` and `eServer_GUILDMATCH_OBSERVER_ENTER_ROOM_DATA`, the
  R187506 CSV calls them `eRoom_EAT_ITEM_FOR_MAP_GENERATE_ACK` and
  `eServer_ENTRY_SYSTEM_SHOP_SCHEDULE_NOTIFY`; number 19 appears in **neither** CSV. Expect four
  ordinary-looking game wires (72, 243, 1188, 2039) to read `redacted=yes` on any client. That is
  9J's documented fail-closed cost — a withheld body on a harmless frame, never a leaked one — so it
  is **not** a defect to work around, and it is not a reason to disable body capture.
* **Checklist during the run:**
  1. Log in with the test account, then immediately stop the server and copy the bundle.
  2. `protocol_dump.tsv`: every login-family row (`raw_opcode` or `logical_opcode` in the list above)
     has `redacted=yes` **and** the literal `REDACTED` in the `hex` column, with `cap_len=0`.
  3. `opcodes_seen.tsv` carries the same `redacted` column (14-column v4 header).
  4. `intercept.txt`: the same rows show `redacted=yes` and the `REDACTED` token where the hex line
     used to be (`AgentServer/AgentServer.Network/ProtocolDump.cs:330`).
  5. Agent **Info/Warning/Error** logs: no account name and no credential bytes. The sinks to look at
     are `LoginHandle.cs:40` (`Login frame bytes={0} redacted=yes`), `:104`, `:111`, `:143`, `:301`,
     `:306`, `:315`, `:328`, `:354`; `AgentServer/AgentServer.Network.Connection/ClientConnection.cs:450`, `:533`, `:932`, `:1872-1875`
     (the catch-all is gated by `IsSafeToDumpSingleBasis`, `CaptureRedactionPolicy.cs:156`);
     `LOGIN_AUTH_ACK_THAI.cs:24`.
  6. Grep the whole bundle for the account name actually used and for the dash-hex pattern of a
     password/ECC field. **Any hit is a stop condition**, not a cleanup item (§8) — report it to the
     Owner before the bundle leaves the capture machine, and do not publish the bundle.
  7. Ordinary post-login wires must **still** be captured: 498, 429, 1203, 71, 815, 1077, 2045, 322,
     699, 648, 0 stay capturable. A run where everything reads `redacted=yes` means the fail-closed
     branch swallowed the session (unclassified names) — that is a finding about the R187506 name
     table, not a redaction success.
* **Proves:** that the shipped policy holds against real R187506 login traffic, including the
  fail-closed half, end-to-end (`CAPTURE`-level security evidence).
* **Does not prove:** that the withheld **numbers** are the complete sensitive set for R187506. What
  *is* established offline is narrow: numbers **0-20 name the same packets in both CSVs** (19 is named
  by neither), so the core login/ECC/session-key block 1-18 carries over unchanged — but the R187506
  CSV puts `LOGIN`-shaped names on **nine** numbers outside the withheld set
  (`649, 800, 841, 960, 1359, 1428, 1975, 1990, 2072`, e.g. `800 eServer_SNDA_LOGIN_OK_ACK`,
  `1359 eServer_SNDA_LOGIN_REQ`). Those nine are **CSV statements about numbering**, not proof that
  the client sends credential bodies on them, and the policy derives its set from the shipped enum,
  not from a CSV. Whether any of them needs withholding on R187506 is an **unknown** that needs a
  mapping-aware review plus runtime evidence — not an assumption read off this table.

---

## 5. ProtocolDump v4 output handling

Three files, all under `bin\Logs\Agent\` (created on first write, `ProtocolDump.cs:45-49`):

| File | v4 schema | Where the header is defined |
|---|---|---|
| `protocol_dump.tsv` | **21 columns** | `ProtocolDump.cs:70` |
| `opcodes_seen.tsv` | **14 columns** | `:71` |
| `intercept.txt` | human-readable, per-process banner `===== intercept yyyy-MM-dd HH:mm:ss =====` | `:368` |

`protocol_dump.tsv` columns, in order:
`time, dir, phase, raw_opcode, raw_name, raw_name_evidence, logical_opcode, logical_name,
logical_name_evidence, mapping_applied, scope, pkt_len, cap_len, truncated, flag, ip,
inner_raw_unresolved, hex, timestamp_utc, connection_id, redacted`.

Reading rules:

1. **`time` is local clock text; `timestamp_utc` is the dated value** — ISO-8601, milliseconds,
   explicit `Z`, taken from UTC inside the writer (`:139-142`). Never join two files on `time` alone.
2. **`connection_id`** = `<8-hex process tag>-<000001 sequence>` (`:104-105`, `:128-132`). It ties a
   connection's RX and TX rows together, is unique within a process, changes after a restart, and
   carries **no** account, user, session or IP-derived value.
3. **`mapping_applied`** is the resolver's own decision, never a comparison of the two opcode columns.
   `unknown` (`NotRecorded`, `:64`) means the writer had no decision to report — it is not `no`.
4. **`redacted`** has three states: `yes` (the writer saw the body and withheld it), `no` (recorded),
   and absent/`unknown` on a pre-v4 file. `REDACTED` in `hex` is a **word**, never hex — and it is
   deliberately not hex-shaped text so a reader cannot mistake it for clipped payload.
5. **`pkt_len` is the inner frame length** (2 opcode bytes + body), excluding the 8-byte
   marker/length prefix, the trailer and the final byte the dispatcher consumes
   (`AgentServer/AgentServer.Network.Connection/ClientConnection.cs:130`: `int num3 = num2 - 9`; the opcode is read at `:433` and `b` is the consumed trailer). It is not a payload length and the frame CRC is
   not recorded.
6. **`hex` is dash-separated uppercase** and gains `...` when clipped; count the bytes as
   `len("XX-")`, and check it against `cap_len`.
7. **`scope`** is the constant `AgentServer/OuterGameProtocol` (`:51`) — Room/inner-namespace frames are
   out of scope for this instrument, and an out-of-scope claim caps classification at
   `SOURCE_VERIFIED` (`tools/evidence_classify.js:204-209`).
8. **The name columns are R187237 meanings** (§1.7). `raw_name_evidence` tells you how much to trust a
   name: `?` + `UNKNOWN_NOT_IN_WIRE_NAME_TABLE` means "number not in the table", `?` +
   `NAME_TABLE_ABSENT` means the table failed to load at all, which is a **stop condition** (§8) — the
   fail-closed rule will then withhold bodies en masse (`LookupWire`, `:468-479`).
9. **Header migration:** a file whose first line is not the current header is moved to
   `<name>.pre-current-schema` (`.1`, `.2`… if taken) and a fresh header is written
   (`EnsureHeader`, `:406-434`). Old rows are never rewritten in place — and never deleted, unless the
   operator cleans the directory.
10. **Rotation:** with `ProtocolDumpMaxFileBytes > 0` the writer rotates into `.1 … .N` and **deletes**
    the oldest backup (`:436-466`); with `KeepRotations = 0` it deletes the file itself. For evidence
    runs the cap must be `0`.
11. **`opcodes_seen.tsv` is deduplicated** on `dir + raw + logical + connection_id` (`:360`); the
    timestamp is excluded on purpose. A wire first seen C→S still gets its S→C row.
12. **Verify the schema before trusting an analysis:**
    `head -1 bin/Logs/Agent/protocol_dump.tsv` must equal the 21-column header above; anything shorter
    means a pre-v4 writer produced the file, and the intake will label it `dump-v1/v2/v3` (and
    `v4?` if a header carries `redacted` in a different arrangement — that mismatch is a finding).

---

## 6. Offline capture-intake commands (as implemented)

Run from the repository root (the tools resolve inputs against `process.cwd()`), with **Node.js**, on a
copy of the bundle. The three commands below are the shipped chain, verbatim from each tool's usage
header.

```bash
# 1) intake → machine-readable inventory (tool version: capture-intake/3)
node tools/capture_intake.js \
  --out   "E:/task12/r187506/<run>/evidence" \
  --dump  "E:/task12/r187506/<run>/protocol_dump.tsv" \
  --seen  "E:/task12/r187506/<run>/opcodes_seen.tsv" \
  --intercept "E:/task12/r187506/<run>/intercept.txt" \
  --agentlog  "E:/task12/r187506/<run>/Info"

# 2) classification (per direction+wire rank + ceiling reasons)
node tools/evidence_classify.js --evidence "E:/task12/r187506/<run>/evidence"

# 3) promotion review (numeric rank vs semantic pairing, per claimed mapping)
node tools/promotion_review.js --evidence "E:/task12/r187506/<run>/evidence"
```

Facts about this chain, from the sources:

* Defaults (`tools/capture_intake.js:52-56`): `--out reports/Task12/evidence`, and the four inputs
  default to `bin/Logs/Agent/{protocol_dump.tsv, opcodes_seen.tsv, intercept.txt, Info}`. **Never run
  an R187506 bundle with the default `--out`** — that is the tracked R187237 evidence tree (§10).
* Schema is **auto-detected from the header, never assumed** (`:340-351`, `:432-443`); rotated and
  rolled-aside siblings are discovered too.
* Read-only over every input; it records per-source SHA-1 and re-checks for drift instead of mutating.
* **No body text or body digest is published any more.** 9J removed `hex_sha1` / `hex_text` from the
  record columns (`:996-1003`, `publishRecord`), so a tracked artifact cannot carry a credential
  payload. Expect exactly the published columns; a record set that reintroduces a digest column is a
  stop condition.
* A redacted row is a **third** body state, kept distinct from "no body":
  `body_completeness` returns `all_captured_bodies_redacted` / `mixed_recorded_and_redacted`
  (`:905-917`), the manifest asserts
  `redacted_rows_never_satisfy_body_completeness: true` (`:1162`), and the intake raises issues when a
  `redacted=yes` row contradicts itself (`redacted_row_records_cap_len`, `redacted_row_records_hex`,
  `redacted_row_leaks_inner_bytes`, `:313-322`).
* Outputs to read first: `intake_manifest.json` (tool version, source paths + hashes, tallies),
  `capture_records.tsv/.json`, `opcode_observations.tsv`, `rejected_rows.tsv`, `sessions.json`,
  then `evidence_classification.tsv` and `promotion_review.md`.
* `evidence_classify.js` reads its **semantic references from R187237 sources**: the R187237 name
  manifest (`:41`), `Opcodes.cs` (`:42`), `LoginPathRegister.cs` (`:43`) and the R187237-derived
  `tools/trgame_client_opcodes.tsv` (`:44`). An R187506 bundle processed by this chain therefore gets
  **R187237-laden `ceiling_reasons`**. Quote the numeric findings; do not quote its name/mapping
  conclusions as R187506 facts. Re-binding these four inputs is **[to develop]** (§2).
* `promotion_review.js` writes only under the evidence directory and never touches
  `R187237OpcodeTable.cs`, the approval lists, the `Conf` gates or any `.cs` file (its header, `:23-24`).
* Optional, read-only offline helper (does not need a bundle):
  `bash tools/run_increment9j_acceptance.sh` re-proves the redaction contract against the shipped
  instrument with synthetic credential-shaped data only.

---

## 7. Evidence evaluation requirements

An R187506 observation is only as strong as the weakest of these checks. Rules 1-5 are the classifier's
own hard rules (`tools/evidence_classify.js:14-22`).

1. **A name match alone never exceeds `NAME_MATCHED`** — however many sources agree. That includes a
   name agreed between the Agent enum, the R187237 table **and** the R187506 CSV.
2. **`CAPTURE_CONFIRMED` requires the wire in a capture plus at least one provably complete body**
   (`body_completeness` ∈ `complete_bodies_present`, `mixed_complete_and_truncated`, `:143`). A wire
   whose bodies are all clipped stops at `SOURCE_VERIFIED`; a wire whose bodies are all **redacted**
   can never reach it, by design (§5.4, §6).
3. **A capture taken with translation disabled proves the value the server put on the wire, not the
   mapping.** TX rows with `mapping_applied != true` are capped (`:183-198`) — S1/S2/S3 in this runbook
   are gates-off by construction, so **none of them can produce a mapping confirmation.**
4. **Contradiction is a finding, not a rank** — one wire seen with several logicals, or claimed by
   several manifest names for the same direction, is `CONFLICT`.
5. **Nothing the engine marks `admission_eligible` is an admission.** Eligibility additionally
   requires `rxPairConfirmed` and a non-identity pair (`:291`); the register and approval lists change
   only through an Owner activation decision behind the DG-03 whole-set veto.
6. **Two axes stay apart** (`tools/promotion_review.js:7-21`): numeric observation confidence vs
   semantic pairing confidence. A complete body never promotes a pairing.
7. **Row-level acceptance for this runbook** — an accepted row must state: `dir`, `raw_opcode`,
   `logical_opcode`, `mapping_applied`, `pkt_len`, `cap_len`, `truncated`, `redacted`,
   `timestamp_utc`, `connection_id`, `scope`, and (RX) `ip`; plus an operator action note that ties it
   to a moment on the wall clock.
8. **Bundle-level acceptance**: boot log with the four echo lines (§3.2), `settings.ini` copy,
   `git rev-parse HEAD`, the Client build, the account used (in the operator note, never in a tracked
   artifact), and the intake manifest's source hashes.
9. **R187506-specific**: for every claimed number, state which CSV it came from. `1004 → 429`,
   `1555 → 71`, `815 → 377` are **R187237** claims; under `csv/R187506/trgame_opcode.csv` those numbers
   carry different names (§9.3). A row that simply shows the old number is not confirmation of the old
   claim, and is not a contradiction of it either — it is a new observation about a different table.

---

## 8. Stop conditions and failure handling

**Stop immediately** (do not "finish the run and note it later") when any of these occurs:

| # | Condition | Why it is terminal |
|---|---|---|
| 1 | Boot log lacks `AgentServer/AgentServer/Form1.cs:668` / `:671`, or shows the wrong gate state | the bundle is unattributable (H-1) |
| 2 | `ProtocolDump.cs:546-553` failed to load the name table (rows read `NAME_TABLE_ABSENT`) | every name column and the fail-closed branch are meaningless |
| 3 | Any credential, account name, password, ECC/session-key material or raw login body appears in the bundle | 9J regression; publishing it would leak. Quarantine on the capture machine, notify the Owner |
| 4 | A `redacted=yes` row that also shows `cap_len > 0`, hex bytes, or numeric `inner_raw_unresolved` | the writer's contract is broken; run intake (`:313-322`) to enumerate the contradictions before doing anything else |
| 5 | `mapping_applied=yes` in a gates-off run | the state is not what was declared; every mapping-adjacent conclusion in the bundle is void |
| 6 | Rotation is active, or `protocol_dump.tsv` was moved/deleted before intake | rows are already gone (H-6) |
| 7 | `truncated=yes` on a body the operator intends to analyse | the layout cannot be evaluated; only length is evidence |
| 8 | The R187506 client disconnects/rejects at login in a scenario the runbook says needs a session | stop and report; do not "work around" it by enabling a gate, a mapping or an emulator-level change |
| 9 | Any request to enable `EnableRxTranslation` / `EnableTxTranslation`, add an approved entry, or bypass the DG-03 veto | outside this runbook; Owner decision only |
| 10 | The bundle was written into the tracked evidence tree, or `git status` shows new tracked changes you did not intend | wrong location; restore by hand, never with `git reset`/`clean`/`checkout --` |

**Failure handling:**

* Preserve everything: copy `bin\Logs\Agent\` **and** the boot log to the scratch directory **before**
  touching anything. A failed run is still evidence about the instrument.
* Record what failed with its coordinates (file, line/column, `timestamp_utc`, `connection_id`) and the
  operator action note. Do not edit, re-run intake over, or delete the failed bundle.
* Run the intake anyway (into the scratch dir) — `rejected_rows.tsv` exists precisely so malformed
  output stays visible with its source coordinates instead of being dropped.
* Report to the Owner: HEAD, scenario id, stop-condition number, observed values, and the intake
  manifest path. Do not open a code change from a capture machine.
* **Never** "fix" a failed run by relaxing an expectation, hand-editing a TSV, or re-labelling an
  artifact.

---

## 9. Opcode evidence vs packet-body vs runtime evidence

### 9.1 The ladder

| Claim | Strongest evidence that supports it | Evidence that does **not** support it |
|---|---|---|
| "The R187506 table maps number N to name X." | a row of `csv/R187506/trgame_opcode.csv` (`OPCODE-CSV`) | the R187237 CSV, the enum, a matching name in another file |
| "This client/server pair actually put N on the wire." | a v4 row with that `raw_opcode`, plus a dated boot log (`CAPTURE`) | any CSV, the enum, the register |
| "The body of that frame is this byte sequence." | `truncated=no`, `cap_len == pkt_len`, `redacted=no` and the `hex` of that row (`CAPTURE`, complete-body) | `truncated=yes`; `redacted=yes`; a satisfiable layout |
| "Field boundaries / semantics are as the handler reads them." | source read of the handler **plus** a complete body that fits it (`SOURCE`+`CAPTURE`) | length alone; a name; arithmetic that merely *could* fit |
| "Server dispatch reaches handler H for this frame." | `flag`/dispatch observation in a run whose gate state is recorded (`RUNTIME`) | a `case` existing in source; an `UNHANDLED` absence |
| "N translates to L." | `mapping_applied=yes` showing that exact pair, with a complete body (`RUNTIME-MAPPING`) | **anything** in this runbook: gates-off rows cannot show it (rule 3) |

### 9.2 What the R187506 CSV comparison established (and its limits)

Measured in 9K against both files (all counts re-derived, not inherited):

* Same header `Opcode,Name,Wire`, same delimiter, UTF-8 without BOM, CRLF terminators, strictly
  opcode-ascending, **2450 data rows** each, 0 malformed rows, 0 duplicate opcodes, 0 duplicate names,
  and the identical multiset of 2450 names (1874 `eServer*`, 554 `eRoom*`, 14 `eUDPProtocol*`,
  8 `eRelayServer*`).
* `2450 / 2450` names appear in both files; **2015** of them sit on a **different** opcode number in
  R187506, and only **435** keep their number.
* Of the 2436 numbers common to both files, **2001** name a different protocol and **435** agree.
* **14** numbers are R187237-only (`248, 271, 341, 584, 634, 714, 920, 985, 1115, 1175, 1396, 1658,
  1937, 2071`) and **14** are R187506-only (`250, 350, 363, 428, 741, 866, 989, 1031, 1497, 1552,
  1840, 1885, 1961, 2026`).
* The `Wire` column is **empty in every R187506 row**; in R187237 it is populated in 863 rows (14
  distinct tokens). That column is a truncated **payload signature** and must never be used as an
  opcode (`tools/gen_client_opcode_name_table.js:7-8`), but its absence removes the only body-shape
  hint the CSV ever carried.
* Row counts are equal and the name sets are equal; **the files are not equivalent** and are not
  byte-identical (SHA-256 `bcc1fdfa…1198f0` vs `ffe7cb56…2eaae5`).
* Consequence for the instrument: the shipped wire-name table agrees with R187237 on 2450/2450 rows and
  with R187506 on **435/2450** — so 82 % of the `raw_name` cells in an R187506 capture carry the wrong
  label for that number (§1.7).

### 9.3 Worked example of the trap

`eServer_GET_AVATAR_ACK` is number **71** in the R187237 CSV and **477** in the R187506 CSV; the
number 71 means `eServer_FAIRY_TALE_BOOK_GET_TOP_50_RANKER_LIST_ACK` in R187506, and 477 means
`eRoom_FARM_MODIFY_OPTION_TALKING_ACK` in R187237. The same trap applies to every number used in §4:
`377` = `eServer_GAME_OPTION_GET_ACK` (R187237) but `eServer_HUMONG_PICKBOARD_GET_MYINFO_REQ`
(R187506); `1004` = `eServer_GAME_OPTION_SET_REQ` (R187237) but `eServer_ANUBIS_GET_GATE_LIST_ACK`
(R187506); `429` = `eServer_ANUBIS_START_GAME_ACK` (R187237) but `eServer_MAP_BOOKMARK_REMOVE_REQ`
(R187506). So a row showing `raw_opcode=71` in an R187506 session is **not** "GET_AVATAR_ACK observed",
and a row showing 477 is not either — the number is only interpretable together with the table the
operator intended. Quote `number + table`, never `number + a name taken from the other table`.

### 9.4 What remains unknown for R187506 after this CSV intake

Whether packet bodies, lengths, field order/serialization, handler behaviour, server dispatch and
server emission behaviour differ from R187237 — **the CSV cannot answer any of these**, and no R187506
frame has been captured. R187506 runtime compatibility is **not** established. Establishing it needs
the scenarios in §4, and mapping claims additionally need an approved translation decision.

---

## 10. Preserving R187237 historical evidence

R187237 evidence is a historical record, not an outdated draft. It stays where it is, with its name,
and is never re-labelled as R187506.

1. **Do not modify, move or rename** any of:
   * `csv/trgame_unpacked_opcode.csv` — the R187237 CSV (tracked).
   * `tools/trgame_client_opcodes.tsv` (+ its `.provenance.json`) — the R187237-derived name table the
     instrument loads. Regenerating it from another CSV is a mapping-visible change requiring an Owner
     decision, and the current generator hard-codes the R187237 path into every generated row's
     `source_opcode_column` (`tools/gen_client_opcode_name_table.js:68`), so a "quick regeneration" from
     the R187506 file would produce a table that **cites the wrong source CSV**.
   * `reports/Task12/evidence/**` — the tracked intake output of the **R187237** corpus
     (`bin/Logs/Agent/**`, 20 files, hashes recorded in the 9I/9J reports).
   * `AgentServer/AgentServer.Structuring.Opcode/{Opcodes,R187237OpcodeTable,LoginPathRegister}.cs` —
     the historical claims themselves. `R187237OpcodeTable` keeps its name for that reason.
   * `reports/Task12/Task12_Increment{3..9J}*.md` — each is scoped to R187237 by construction.
2. **New client version ⇒ new artifacts, new directory, new labels.** R187506 bundles live in the
   scratch tree (`E:/task12/r187506/<run>/…`), never in `bin/Logs/Agent/` shared with an R187237
   bundle, and never with `--out` pointing at `reports/Task12/evidence`.
3. **When an R187506 finding contradicts an R187237 claim, record both.** The correct statement is
   "`LoginPathRegister` asserts X for R187237; capture Y in an R187506 session is inconsistent with
   X", followed by a new R187506-scoped entry. Editing the R187237 register to match R187506 destroys
   the provenance of every earlier increment and its acceptance tests.
4. **The repository contains historical blobs with sensitive material** (pre-9J captures). Do not
   publish, push, or rewrite history; rotating the affected credentials is a separate Owner decision.
   9J closed the live sinks; it did not — and must not — rewrite the past.
5. **Label every new document and bundle with its target client.** In 9K deliverables that means the
   header line "Active target Client: `R187506`" plus an explicit "historical reference: R187237", and
   in tables a `table=` or `client=` qualifier on every number.

---

## 11. Appendix — offline verification actually run while writing this runbook

Read-only, no bundle, no server, no client (`git status` confirmed the tree unchanged afterwards):

* Structure + comparison of the two CSVs, and agreement of `tools/trgame_client_opcodes.tsv` against
  each (§9.2) — parsed with the documented format (`Opcode,Name,Wire`, CRLF, no BOM).
* Enum coverage: `Opcodes.cs` has 756 explicit-value members, 0 implicit; agreement with the two CSVs
  measured per name (§2, item 4).
* Gate-state reads quoted in §3, each at the cited line.
* `bash tools/run_increment9j_acceptance.sh`,
  `bash tools/run_increment9i_acceptance.sh`,
  `node tools/tests/capture_redaction_intake_acceptance.js`,
  `node tools/tests/citation_integrity_acceptance.js`,
  `node tools/capture_intake.js` re-run against the **existing** R187237 corpus into a scratch
  directory, plus `bash tools/run_increment9j_regression_table.sh` — see
  `reports/Task12/Task12_Increment9K_Preparation_Report.md` §7 for results.

Not done, deliberately: no live capture, no name-table regeneration, no mapping/register change, no
gate change, no build of the client, no database access, no push.
