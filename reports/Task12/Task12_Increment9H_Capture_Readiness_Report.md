# TalesRunner Task 12 — Increment 9H: Capture Readiness Audit

Date: 2026-11-10
Repository: `D:/TRTH_SERVER_20261028-main`
Branch: `master`
Baseline HEAD at audit start: `2b37f4ae1799c1e124d2bddd393c9bd42082f29a` (9G report commit)
Nature of the work: **read-only readiness audit**. No client, no server, no login, no packet
experiment, no real capture, no database, no source/tool/config edit, no evidence chain run.

---

## 1. Scope and verdict

9H answers one question only: **can the tooling that already exists collect the four pieces of
evidence that Increment 9F listed as missing, and under what conditions?** It prepares a runbook; it
does not execute one.

| Item to prove | 9F starting state | 9H readiness | One-line reason |
|---|---|---|---|
| S→C liveness of logical **1555** `eServer_GET_AVATAR_ACK` | `NAME_MATCHED`, `PARTIAL_EVIDENCE` | **PARTIAL** | Emitter and TX observation point exist, but the packet is not a login packet — an in-game StatSystem/equip/FamilyInfo action is required, and wire 71 is ambiguous with a live logical |
| S→C liveness of logical **71** `eServer_Divination_CHECK_FREE_ASK` | `SOURCE_VERIFIED`, `PARTIAL_EVIDENCE` | **PARTIAL** | Single emitter, needs an in-game divination click (index 1–3) plus a DB stored procedure; wire 914 itself is unambiguous |
| S→C liveness of logical **815** `eServer_GAME_OPTION_GET_ACK` | `NAME_MATCHED`, `PARTIAL_EVIDENCE` | **READY** (class-A) | Fires on an ordinary login with no send guard; instrument already logs post-translation S→C |
| Full 734-byte body of raw **1004** `eServer_GAME_OPTION_SET_REQ` | hex clipped at 256 B, `BodyStatus.Unknown` | **READY with configuration** | The opt-in full-body path exists, is clamped to 64 KiB and is already proven on a 734-byte fixture by a committed test; it needs `ProtocolCaptureFullBody=true` + a restart |
| `mapping_applied=true` for all four pairs | absent | **BLOCKED** (not a tooling gap) | Only a translation-ON run can produce it; that is an Owner activation decision, and `1555→71` + `71→914` cannot even be approved together |

**Overall verdict: PARTIAL.** The instrument is materially more capable than 9F's retained corpus
suggests (direction, both opcode bases, self-describing truncation, opt-in full body, a per-process
gate-state echo and an offline session join are all implemented, and several are proven by tests), so
three of the four items need no new code. What is missing is (a) an operator-authorised capture run,
(b) *per-row* provenance — gate state and session are recorded per process and joined offline, not
carried by the row, and (c) attribution of the corpus that exists, which was written by builds older
than HEAD. Details in §8.

---

## 2. Preflight and Git state at start of 9H

| Check | Value |
|---|---|
| Repository root | `D:/TRTH_SERVER_20261028-main` |
| Branch | `master` |
| HEAD | `2b37f4ae1799c1e124d2bddd393c9bd42082f29a` |
| 9G implementation commit in ancestry | `3c5c54278bfb6bd9a3b71441bbfb5fe49bdb4672` — confirmed by `git merge-base --is-ancestor` |
| 9G report commit | `2b37f4a…`, parent `3c5c542…`, contains exactly one path: `reports/Task12/Task12_Increment9G_Citation_Integrity_Report.md` |
| Implementation commit intact | tree `b3a2ae134b2003147dd9d8c69838ee96cac9a90b`, parent `6b1e2e7…`, register blob `9fb5f3b7d411aa59e8bd6b172a44f58815ac7ea9716206931629c1b285ad4096` — matches the hash recorded in 9G §3 |
| Staged paths at start | 0 |
| Unstaged changes at start | 0 |
| `git status --porcelain=v1` at start | the three preserved files only |

9G file-preservation re-verified at the start of this increment (SHA-256, all unchanged):
`Task12_Increment9E_Report.md` `eabfdb576be1…`, `Task12_Increment9F_Evidence_Readiness_Report.md`
`1e75bb06595f…`, `Task12_Increment9F_ReadinessMatrix.tsv` `363c49762cab…`. They stayed untracked and
unmodified throughout; no stash/reset/restore/clean/overwrite/delete was used at any point.

---

## 3. What was inspected

**Server-side capture instrument (the only structured packet writer found):**

* [AgentServer/AgentServer.Network/ProtocolDump.cs](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Network/ProtocolDump.cs) — paths `:30-34`, headers `:44-45`, `Rx` `:92`, `Rx` unhandled `:97`, `Tx` `:107`, cap resolution `:138-167`, verbose marker `:169-172`, `Write` `:174-288`, row build `:209-228`, seen-row build `:229-241`, human row `:242-260`, append `:261-265`, dedup key `:269`, `AddBounded` `:293-312`, `EnsureHeader` + schema roll-aside `:314-342`, `Hex` `:402-415`
* [AgentServer/AgentServer.Network.Connection/ClientConnection.cs](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Network.Connection/ClientConnection.cs) — framing `:104-131`, RX log site `:418-432`, rejects `:440-452`, sequence gate `:464`, dispatch switches `:470` / `:481`, `case eServer_GAME_OPTION_SET_REQ` `:509-511`, default/UNHANDLED branch `:1810-1822`, TX egress `:241-258`
* [AgentServer/AgentServer/Conf.cs](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer/Conf.cs) — `ProtocolDebug=true` `:182`, dye pad `:186`, `EnableRxTranslation=false` `:210`, `EnableTxTranslation=false` `:219`, `ProtocolCaptureFullBody=false` `:227`, `ProtocolCaptureMaxBytes=65536` `:234`, `ProtocolDumpMaxFileBytes` `:237`
* `AgentServer/AgentServer/Form1.cs` — the ini reads (`:638-665`) and the boot echo (`:666-674`) that together decide and record every gate this audit depends on
* `bin/settings.ini` (gitignored) — `:29 ProtocolDebug=true`, `:36 ProtocolCaptureFullBody=false`, `:37 65536`, `:38 8388608`, `:39 4`; **no** `EnableRxTranslation`, `EnableTxTranslation` or `ClientProfileId` keys present
* Emitters/handlers for the four items: `AgentServer/AgentServer.Packet.Send/GET_AVATAR_ACK.cs`, `…/GET_AVATAR_FAIL_ACK.cs`, `…/CheckDivinationFree_ACK.cs`, `…/GameOptionGetAck.cs`, `AgentServer/AgentServer.Packet/LobbyHandle.cs`, `…/ParkHandle.cs`, `…/PackedAckMap.cs`, `…/LobbyUnhandledHandle.cs`, `AgentServer/AgentServer.Structuring/Account.cs`, `AgentServer/AgentServer.Structuring.Opcode/Opcodes.cs`, `…/R187237OpcodeTable.cs`, `…/OpcodeRxResolver.cs`, `…/OpcodeTxResolver.cs`, `…/LoginPathRegister.cs`

**Offline tools:** [tools/capture_intake.js](file:///D:/TRTH_SERVER_20261028-main/tools/capture_intake.js)
(v1+v2 auto-detect `:202-217`, sibling discovery `:14`/`:63`, `--out/--dump/--seen/--intercept/--agentlog`
usage `:20-21`, `OUT` default `:36`, hex normalisation `:179`, completeness inference `:194`, output
columns `:787-794`, read-only drift check `:866`), `tools/evidence_classify.js` (`--evidence`, writes
`register_reconciliation.tsv` `:456`), `tools/promotion_review.js` (`--evidence` `:41`, requires
`mapping_applied=true` `:399`), `tools/promotion_decide.js` (`--out`, `FORBIDDEN_OUT` `:35-40`),
`tools/tests/capture_intake_selftest.js`, and the committed C# harness
[tools/tests/Increment7RoomAlignmentAndCaptureReadiness.cs](file:///D:/TRTH_SERVER_20261028-main/tools/tests/Increment7RoomAlignmentAndCaptureReadiness.cs)
(compiled by `tools/run_increment7_acceptance.sh:38`).

**Retained capture corpus (local, gitignored, read-only):** `bin/Logs/Agent/protocol_dump.tsv`,
`bin/Logs/Agent/opcodes_seen.tsv`, `bin/Logs/Agent/intercept.txt`, `bin/Logs/Agent/Info/*_Agent.log`.
No hex from these files is reproduced in this report.

---

## 4. Capability of the existing instrument (9H §B3, twelve checks)

| # | Required capability | Verdict | Evidence |
|---:|---|---|---|
| 1 | Separate C→S and S→C | **YES** | `dir` is a parameter: RX passes `"C->S"` (`ProtocolDump.cs:92`, `:97`), the egress path passes `"S->C"` (`:107`) from `ClientConnection.cs:258`. Measured in the retained corpus: 88 `S->C` + 71 `C->S` rows |
| 2 | Raw wire and logical opcode, separately | **YES** | `raw_opcode` / `logical_opcode` columns (`:44`, written at `:212`/`:216`); RX snapshots the wire before translation (`ClientConnection.cs:424`) and logs the resolved value too (`:425`) |
| 3 | Real payload length | **YES, with a definition caveat** | `pkt_len = body.Length` (`:190`, `:222`). The buffer is the inner frame (`2` opcode bytes + body) — the 8-byte marker/length header and the trailer are excluded (`ClientConnection.cs:115-124`, `num3 = num2 - 9`). Frame length and CRC are not logged |
| 4 | Full payload, not capped at 256 B | **YES, opt-in** | Legacy default 256 (`:39`, `:153`) with `Conf.cs:227 false`; `ProtocolCaptureFullBody=true` (or the marker file `bin\Logs\Agent\protocol_dump_verbose`, `:169-172`) raises the cap to `ProtocolCaptureMaxBytes` (`Conf.cs:234` = 65536), clamped to [256, 4 MiB] (`:41-42`, `:156-167`). Proven on fixtures: 734 B and 23,846 B captured whole, hex round-tripping byte-for-byte (`Increment7RoomAlignmentAndCaptureReadiness.cs:344-357`) |
| 5 | Verifiable hex | **YES** | `BitConverter.ToString` upper-case dash-separated, `"..."` appended when clipped (`:408-413`); intake stores `hex_bytes` + `hex_sha1` (`capture_intake.js:179`, columns `:793`) |
| 6 | Timestamp + session/connection marker | **PARTIAL (join recovers it offline)** | The row carries `time` as `DateTime.Now.ToString("HH:mm:ss.fff")` — time-of-day, local clock, no date (`:208`) — plus `ip`, which TX rows send as `""` (`:107`). No account, user, session or socket column, although `EP`, `IP`, `session` and `CurrentAccount.UserID` are all in scope at the call sites (`ClientConnection.cs:57`, `:86`, `:89`). The join does exist: `intercept.txt` gets one ISO banner per process — `===== intercept yyyy-MM-dd HH:mm:ss =====` (`ProtocolDump.cs:275-279`) — and `capture_intake.js` reads it (`:405-415`) to emit `session_id`, `date` and an honest `date_basis` (`:596-624`, columns `:787-789`): `intercept_session_marker`, `intercept_session_window`, `ambiguous_multiple_session_windows`, `no_session_window`. So correlation is time-window proximity across two files, one window per process — not per connection, not per row |
| 7 | Record which gate state produced a row | **YES per process / NO for the retained corpus** | `Form1.cs:667-671` prints at every boot `ProtocolDebug`, then `ProtocolCaptureFullBody` + `ProtocolCaptureMaxBytes` + `ProtocolDumpMaxFileBytes` + `ProtocolDumpKeepRotations` (`:668`), `wireNameTable=… rows=…` (`:669`) and `ClientProfileId={0} EnableRxTranslation={1} EnableTxTranslation={2}` (`:671`), plus `ServerBuild` (`:674`); the ini keys are read once at boot (`Form1.cs:638-665`), so the line cannot drift mid-run. The 9B runbook §1.3 and §5 already tell the operator to use exactly these lines (`Task12_Increment8_CaptureOwnerRunbook.md:89-106`, `:367-370`), and `bin/AgentServer.exe` on disk (mtime 2026-11-10 22:10) contains those literals (UTF-16 scan). Measured against that: all 8 retained logs echo **only** `ProtocolDebug` and carry `ServerBuild` 2026-11-08 04:38 → 2026-11-09 — they predate the HEAD build, so the **existing corpus is unattributable** while a HEAD-built run self-documents. Residual gap is granularity (per process, not per row), not absence of the echo |
| 8 | `mapping_applied` for the packet | **YES but derived** | `mappingApplied = wire != logical ? "yes" : "no"` (`:207`, column `:44`, intake tri-state). It is inferred from the two numbers, not read from the resolver, so an approved *identity* mapping would also print `no`. For the four pairs of this audit raw ≠ logical, so a `yes` row is meaningful — and can only be produced by a translation-ON run |
| 9 | Log-observed vs dispatched vs emitted | **PARTIAL** | RX is logged at `:426`, i.e. after translation but before the `wire >= 8192` reject (`:440`), the pre-login reject (`:448`), the sequence reject (`:464`) and dispatch (`:481`), so a row does not prove dispatch. The `default:` branch marks `UNHANDLED` (`:1819-1822`) and is the only discriminator; two shims get first refusal before it, `PackedAckMap.TrySendEmptyAck(this, wire, …)` `:1811` (keyed on the **wire**) and `LobbyUnhandledHandle.TryHandle(this, num, …)` `:1815` (keyed on the logical). TX rows do prove bytes were framed and handed to the socket (single choke point `:258`), but carry no emitter-class attribution |
| 10 | Protection of secrets | **NO** | No redaction exists anywhere in `ProtocolDump`. With `ProtocolDebug=true` today (`Conf.cs:182`, `bin/settings.ini:29`) login-family bodies are hexed; the retained `protocol_dump.tsv` row 3 (wire 15, `len=66`) contains the account name as readable ASCII bytes, and the wire 17 / 18 family (257 / 259 B ECC key exchange) is hexed too. Independent of the dump, the audit found full-buffer logging of the same family in `LoginHandle.cs:36` and a 96-byte `LOGIN_REQ` hex line at `ClientConnection.cs:436-438`. The only current protection is where the files live (§10) |
| 11 | Local, gitignored storage that cannot mix with sources | **YES, with a hole** | Files land under `<cwd>\Logs\Agent\` (`:30-34`), in practice `bin/Logs/Agent/`; `git check-ignore` confirms `.gitignore:2 [Bb]in/` and `:12 [Ll]ogs/` cover them. The hole: the protection is positional, not content-based — a copy at the repository root or under `captures/`, `evidence/`, `tmp/` or `reports/Task12/` is **not** ignored (measured, §10.2) |
| 12 | Completeness / damage check on the payload | **PARTIAL** | The row self-describes: `pkt_len`, `cap_len`, `truncated` (`:193`, `:222-224`). Intake detects truncation three ways (`truncated` column, the `...` ellipsis, and `pkt_len === hex_bytes`) — `capture_intake.js:186-196` — and re-hashes its inputs to detect drift (`:76`, `:866`). Missing: no check that `hex_bytes ≤ pkt_len`, and `cap_len` is recorded but never cross-validated against the hex actually present |

Suppression check (so an absent row is not misread): live-spam rows are dropped for S→C only
(`:183`, `live && isLogin && dir == "S->C" && !unhandled`) and the live sets are raw `322` and logical
`699`/`648` (`:64-65`). **None of 1555, 71, 815, 377, 914, 1004 is suppressed.**

---

## 5. The corpus that exists today (measured, not inherited)

| Measurement | Value |
|---|---|
| `protocol_dump.tsv` schema | **v1**, 11 columns (`time dir phase wire server name len ip flag inner hex`), UTF-8 BOM |
| Current source schema | **v2**, 18 columns with `raw_opcode`/`logical_opcode`/`mapping_applied`/`pkt_len`/`cap_len`/`truncated` (`ProtocolDump.cs:44`) |
| Consequence | the retained capture was written by an older build; the next run of a v2 build **moves it to `protocol_dump.tsv.pre-current-schema`** and starts a fresh file (`EnsureHeader` `:330-341`) |
| Rows | 159 (88 S→C / 71 C→S); phases only `prelogin` (35) and `login` (124) |
| Truncation | `maxHexBytes = 256`; 36 rows carry less hex than `len`; every wire-1004 row is `len` 734 or 728 with exactly 256 hex bytes |
| Target opcodes present | wire 1004 ×4 (734/734/728/734), 1800 ×4, 858 ×4 — **no row at all** for 1555, 71, 815, 914 or 377 |
| `opcodes_seen.tsv` | v1, 94 observation rows, one row per (dir, opcode) per session run |
| Boot logs | 8 files with `ServerBuild` stamps 2026-11-08 04:38 → 2026-11-09; each echoes `ProtocolDebug` and none echoes the capture / `ClientProfileId` / translation line that HEAD prints at `Form1.cs:668`, `:671` — i.e. they were written by builds older than HEAD (§4 row 7) |

Three consequences for the audit: the missing TX evidence is a **trigger** gap, not a logging gap (the
instrument demonstrably records S→C); the phase column cannot distinguish "in lobby", "in game" or "in
a room" — it is `isLogin ? "login" : "prelogin"` (`:197`); and the age of the corpus is corroborated by
two independent signals (the v1 schema and the shorter boot echo), so §4 row 7's YES describes a
HEAD-built run, not this data.

---

## 6. TX readiness (9H §B4)

Shared egress facts, verified first-hand:

* `SendAsync(NetPacket)` `ClientConnection.cs:210` → `EncryptPacket` `:241`; the logical opcode is
  read from the buffer `:245`, resolved `:246` (`Profile.Tx.Resolve`), and on a change the opcode is
  rewritten on a private copy `:252-256`; **`ProtocolDump.Tx(logicalOp, wireOp, packet, …)` runs at
  `:258`, after the rewrite** — so a capture sees exactly the bytes that go on the wire.
* Today `wire == logical`: `Conf.cs:219 EnableTxTranslation = false` (key absent from
  `bin/settings.ini`), `ApprovedTxEntries` empty (`R187237OpcodeTable.cs:773`), and
  `OpcodeTxResolver.cs:64-68` returns the logical value when disabled or unknown.
* **Chain guard:** `OpcodeTxResolver.cs:51-57` throws `TX mapping chain detected` if any approved
  pair's raw value is itself an approved logical key. `1555→71` and `71→914` are exactly that pair,
  so the resolver cannot be constructed with both. This is the code-level reason the DG-03 whole-set
  veto stays; 9H does not propose approving one to dodge the other.

### 6.1 logical 1555 → wire 71 (`eServer_GET_AVATAR_ACK`)

* Emitter `AgentServer/AgentServer.Packet.Send/GET_AVATAR_ACK.cs:9`, opcode written `:15`, body
  `ns.Write(0)` `:16`, two avatar halves `:18-19`, `isUseCostume` `:20`, then a fixed
  `const int bodyNeed = 353` padded by `ns.Fill` `:22-27` and the `last` byte `:28`. Inner length is
  therefore **2 + 4 + 353 + 1 = 360 bytes**, determinate at `AvatarDyePadBytes = 130`
  (`Conf.cs:186`).
* It is **not** a login packet. Construction sites found (none on the login path):
  `PackedAckMap.cs:113` / `:144` (StatSystem page set/save), `PackedAckMap.cs:291`
  (`RefreshProfileAfterStatWindowClose`, `:278`), `CoupleHandle.cs:231` (own FamilyInfo view, inside a
  600 ms continuation), and `Account.cs:1044` inside `_sendAvatarInfoOK` (`:1022`), which is guarded
  only by `Connection != null` and reached from `setAvatarInfoAndSendTCP` (`:968`) — called directly
  by `ItemHandle.cs:245`/`:252` and `MyRoomHandle.cs:2673`, and by `checkEquipmentItem` (`:916`) only
  behind the avatar-diff test `if (flag || flag2)` (`:934`) **and** `if (bDefaultAvatar)` (`:937`).
* Second emitter of the *same* opcode: `GET_AVATAR_FAIL_ACK.cs:10` writes
  `eServer_GET_AVATAR_ACK` too, so an observed row must be told apart by body length (360 B vs a
  short failure ack).
* Ambiguity: **wire 71 is a live logical today** — `Opcodes.cs:239 eServer_Divination_CHECK_FREE_ASK = 71`.
  Observing 71 on the wire therefore proves nothing by itself.

### 6.2 logical 71 → wire 914 (`eServer_Divination_CHECK_FREE_ASK`)

* Emitter `CheckDivinationFree_ACK.cs:6`, opcode `:10`, body int 0 + int `pDivination` + bool
  `isFree`, and `_ = last;` at `:14` — `last` is discarded, so the inner length is a fixed
  **2 + 4 + 4 + 1 = 11 bytes**.
* One construction site, `ParkHandle.cs:393`, inside `Handle_CheckDivinationFree` `:386` behind the
  guard `if (num >= 1 && num <= 3)` `:390`: a divination index outside 1–3 produces **no packet at
  all**. Trigger is an in-game divination/park interaction, and the free flag comes from the DB
  (`ParkHandle.cs:622-649`; `usp_checkDivinationFree` at `:632`, a failure caught and reduced to a log
  line at `:647`), so the account must exist in the database.
* Wire 914 is **not** any logical value in `Opcodes.cs` (measured: no `= 914` member) — the only
  ambiguity is procedural: 914 can only appear while `71→914` is approved, and that approval is
  entangled with `1555→71` by the chain guard.

### 6.3 logical 815 → wire 377 (`eServer_GAME_OPTION_GET_ACK`)

* Emitter `GameOptionGetAck.cs:7`, opcode `:14`, three length-prefixed blobs `:15-17`
  (`ushort` length + bytes each) and two `int` flags `:18-19`; `last` discarded `:20`.
  Inner length is **data-dependent → UNKNOWN** (`2 + 3·(2+L) + 8`).
* One construction site, `LobbyHandle.cs:192`, with **no send guard**: the payload is defaulted at
  `:170` and the DB load at `:175` sits inside a `try/catch` (`:173-181`), so even a failed load still
  emits an all-empty ACK. Its request side is the ordinary login path — `case Opcodes.eServer_GetGameOption`
  at `ClientConnection.cs:506-507` — and the in-source comment at `LobbyHandle.cs:183-185` records
  that the client will not finish login without it. **This is the cheapest class-A capture of the
  three: one login, no in-game action.**
* Ambiguity: wire 377 is also a live logical (`Opcodes.cs:337 eServer_GUILDMATCH_GET_LATEST_MATCH_REQ = 377`),
  and logical 815 collides with a manifest raw (`R187237OpcodeTable.cs:297 ("eServer_DISCONNECT_FROM_SERVER_ACK", 815, 1746)`).

### 6.4 Collision matrix

| Wire that would be observed | Also a live logical (`Opcodes.cs`) | Manifest entries (`R187237OpcodeTable.cs`) | Verdict for a single row |
|---|---|---|---|
| 71 | `:239` Divination_CHECK_FREE_ASK = 71 | `:59` raw 71/logical 1555 · `:327` raw 914/logical 71 | **ambiguous** — must be paired with body length and `mapping_applied=yes` |
| 914 | none | `:327` raw 914 | unambiguous |
| 377 | `:337` GUILDMATCH_GET_LATEST_MATCH_REQ = 377 | `:164` raw 377/logical 815 · `:675` raw 2051/logical 377 | **ambiguous** |
| 1555 | `:72` GET_AVATAR_ACK = 1555 | `:59` logical 1555 | clean, but shared with the FAIL ack body family |
| 815 | `:737` GAME_OPTION_GET_ACK = 815 | `:164` logical 815 · `:297` raw 815 (DISCONNECT) | ambiguous post-translation |

### 6.5 What each item still needs to reach `CAPTURE_CONFIRMED`

* **Class A (gates-off liveness)** — one S→C row with `logical_opcode` = 1555 / 71 / 815, its full
  body, and an operator note naming the action that caused it. The instrument can produce this today
  (§4 rows 1-5), for 815 with no extra setup at all. This promotes *emission*, never the wire mapping.
* **Class B (mapping proof)** — a row with `mapping_applied=yes` showing 1555→71, 71→914, 815→377.
  Not producible while the gates stay off, not approvable for the 71/914 pair at all under the chain
  guard, and requires a separately approved activation decision. 9H keeps DG-03 intact and proposes
  no subset enablement.
* No name or enum match is treated as proof of a mapping anywhere in this audit.

---

## 7. RX 1004 → 429 readiness (9H §B5)

1. **Can the tooling store the full 734 bytes?** Yes, in the same row, when
   `ProtocolCaptureFullBody=true` (cap 65536, `Conf.cs:234`); with today's config the row is
   `pkt_len=734 / cap_len=256 / truncated=yes` (`ProtocolDump.cs:189-193`) — which is exactly what the
   retained corpus shows (4 rows, 256 hex bytes each). Already proven on a 734-byte synthetic body by
   the committed harness (`Increment7RoomAlignmentAndCaptureReadiness.cs:344-351`).
2. **Where is data cut or bounded?** Only in `ProtocolDump.Hex` (`:408-413`) via
   `ResolveCaptureBytes` (`:138-154`). The receive path itself does not truncate: the framing loop
   trusts the client's 4-byte length prefix (`ClientConnection.cs:115-124`) and **no maximum packet
   size constant exists** on this path; 23,846-byte frames are present in the corpus. The only other
   numeric ceilings are the capture caps (256 default / 65536 opt-in / 4 MiB hard) and the per-file
   rotation budget (`AddBounded` `:293-312`) — rotation *deletes* the oldest backup, so it must be
   disabled for an evidence run (`ProtocolDumpMaxFileBytes=0`, `:302`).
3. **What does `len` mean?** The inner frame: 2 opcode bytes + body, excluding the 8-byte
   marker/length prefix and the trailer, and excluding the last byte that the dispatcher consumes as
   `b` (`ClientConnection.cs:421-426`, `:453`, `:121 num3 = num2 - 9`). It is **not** a pure payload
   length, and the frame length/CRC are not recorded.
4. **Hex ↔ byte cross-check?** Possible by hand (`len("XX-")` count vs `pkt_len`, intake stores
   `hex_bytes`/`hex_sha1`); **automatic** only in the one direction `pkt_len === hex_bytes →
   truncated=false` (`capture_intake.js:194`). No check exists that `hex_bytes ≤ pkt_len`, and no
   check ties `hex_bytes` to `cap_len`.
5. **Can the full body be retained locally as evidence?** Yes — the file already sits under
   `bin/Logs/Agent/` which is gitignored twice over (§10), and intake records per-source SHA-1 plus a
   drift check (`capture_intake.js:76`, `:866`) without mutating inputs. A 2 MiB disk budget is
   advised before enabling full-body mode.
6. **Can field boundaries and reader consumption be analysed afterwards?** Yes offline, and 9H did it
   read-only: the handler `LobbyHandle.cs:754` takes a full-body branch when `reader.Remaining >= 32`
   (`:757`) that reads three `ReadLEUInt16`-length blobs (`:769-772`, each length rejected if `> 8192`
   or not fitting, `:770`), then **requires `reader.Remaining == 9` exactly** (`:774-775`) and consumes
   `Flag1`/`Flag2` as two `int32` (`:779-780`). So the consumed total is `2 + 3·(2+Lᵢ) + 9`, the blob
   contents are stored uninterpreted (`:772`), and any surplus is a hard rejection caught at
   `:787-789`. The `< 32`-byte branch reads only 5 bytes (`:793-794`). Nothing here classifies the
   734-byte body: the arithmetic is satisfiable by many `(L₁,L₂,L₃)` triples, so
   `BodyStatus.Unknown` stands.
7. **Can a capture prove raw 1004 became logical 429 before dispatch?** Not today. With
   `EnableRxTranslation=false` (`Conf.cs:210`) the resolver returns the raw value
   (`OpcodeRxResolver.cs:60-64`) and no `Opcodes` member equals 1004 (measured: no `= 1004` entry), so
   the packet falls into `default:` at `ClientConnection.cs:1810`, where the two shims get first
   refusal (`:1811` on the wire, `:1815` on the logical — neither contains a literal 1004/429, so an
   `UNHANDLED` row at `:1821-1822` is the expected outcome but must be observed, not assumed) — i.e.
   `Handle_SetGameOption` is **not** reached with the gates off, exactly as the 9G register comment
   states. The proof requires `mapping_applied=yes` from a translation-ON run, which is an Owner
   activation decision outside this increment.

---

## 8. Blockers and limitations

| ID | Blocker / limitation | Class | Smallest remedy (proposal only — not applied in 9H) |
|---|---|---|---|
| H-1 | The retained logs and dump were written by builds older than HEAD (`ServerBuild` 2026-11-08/09, `ProtocolDebug` echo only), so **the existing corpus** cannot be attributed to a gate state | process / corpus — **not** an instrument gap | nothing to code: build from HEAD (`Form1.cs:668`, `:671` print the whole state), archive the old bundle, and always ship the boot log with the dump as runbook §1.3 requires |
| H-2 | Provenance is per process, not per row: `time` has no date, no row carries the gate state, TX rows carry no `ip`, and the offline join is time-window proximity whose own `date_basis` admits `ambiguous_multiple_session_windows` / `no_session_window` | instrument | add an ISO-8601 timestamp and a per-connection id (optionally an account id) to the schema — v3, auto-rolled-aside by `EnsureHeader` `:330-341` — so a row is self-describing without a join |
| H-3 | `mapping_applied` is derived from `wire != logical`, so identity mappings read `no` | instrument | record the resolver's actual decision instead of the inequality |
| H-4 | `phase` collapses everything post-login into `login`; the three TX items need lobby/in-game triggers that then cannot be distinguished | instrument | add a coarse phase derived from account state |
| H-5 | Live login-family payloads (account name, ECC key exchange) are hexed to disk, and one handler logs a full login buffer | **security** | redact named sensitive opcodes, or gate body capture behind an explicit opt-in that also suppresses the login families |
| H-6 | Rotation silently deletes rows (`ProtocolDumpMaxFileBytes` default 8 MiB / 4 backups) | instrument/config | keep `ProtocolDumpMaxFileBytes=0` during an evidence run (existing supported value, `:302`) |
| H-7 | The next capture run renames the only retained v1 corpus to `.pre-current-schema` | process | archive `bin\Logs\Agent\` before the first v2 run (intake still discovers the sibling, `capture_intake.js:63`) |
| H-8 | `{1555→71, 71→914}` cannot be co-approved — the resolver throws | by design (DG-03) | none in 9H; the veto and the 9D suite stay as they are |
| H-9 | Wire 71 and 377 are live logical values | evidence risk | treat any single 71/377 row as inconclusive; require body-shape + `mapping_applied=yes` |
| H-10 | Register `Tx(377, 815)` carries `CollisionStatus.None` while `Opcodes.cs:337` and `R187237OpcodeTable.cs:297` both collide | **documentation defect, not changed here** | a 9G-style classification review in a later increment (changing a class is a mapping/evidence decision, outside 9H authority) |
| H-11 | Client-side field layouts remain unobtainable (`trgame.exe` is XIGNCODE-protected) | out of reach | unchanged from 9F; not proposed |

---

## 9. Capture runbook (design only — nothing in it was executed)

Every command, key and file below exists in the repository today. Items marked **[to develop]** do
not, and must be built or approved before the step is possible.

### 9.0 Applies to all runs

* Preconditions: Owner approval for a capture session; a working `bin/settings.ini`; a database with
  the account to be used; one client install of the R187237 profile. 9H grants none of these.
* Capture-on is **not** translation-on: `EnableRxTranslation` / `EnableTxTranslation` stay absent or
  `false` (`Conf.cs:210`, `:219`) and both approval lists stay empty (`R187237OpcodeTable.cs:768`,
  `:773`). A run that shows otherwise is a different evidence class and must be quarantined.
* Settings are read once at boot, so the server must be restarted after editing `settings.ini`
  (`Form1.cs:638-665`).
* Build from HEAD, and keep the boot log: `Form1.cs:668` and `:671` print the capture settings and
  `ClientProfileId` + both translation flags, which is the only gate provenance a bundle gets today
  (§4 row 7, H-1). A log that echoes only `ProtocolDebug` means an old build is running — the run is
  unattributable and should be stopped.
* Before the run: copy `bin\Logs\Agent\` somewhere outside the repository (H-7), and note the
  wall clock, the account name and each action with its timestamp — the row cannot carry them (H-2).
* Recommended keys for an evidence run: `ProtocolDebug=true`, `ProtocolCaptureFullBody=true`,
  `ProtocolCaptureMaxBytes=65536`, `ProtocolDumpMaxFileBytes=0`, `ProtocolDumpKeepRotations=8`.
  `ProtocolDumpMaxFileBytes=0` is required, not cosmetic (H-6).
* Collect `intercept.txt` with the dump: the offline join needs its per-process ISO banner to
  reconstruct `session_id` and `date` (§4 row 6).
* Fields that must be present in every accepted row: `dir`, `raw_opcode`, `logical_opcode`,
  `mapping_applied`, `pkt_len`, `cap_len`, `truncated`, `time` + the operator's date note, and an
  intake `date_basis` that is not `ambiguous_multiple_session_windows` / `no_session_window`.
* A capture is **invalid as evidence** when: `truncated=yes` and body status is claimed;
  `mapping_applied=no` and a wire mapping is claimed; the boot log or the operator note shows a gate
  other than the intended one; the row cannot be tied to a recorded action; the file was moved outside
  `bin/Logs/Agent/` before intake; or the wire value is one of the §6.4 ambiguous numbers without a
  body-shape corroboration.
* Offline intake afterwards, always into a scratch directory outside the repository (§10.3):
  `node tools/capture_intake.js --out <scratch> --dump <file> --seen <file> --intercept <file> --agentlog <dir>`,
  then `node tools/evidence_classify.js --evidence <scratch>` and
  `node tools/promotion_review.js --evidence <scratch>`.

### 9.1 TX — logical 815 `eServer_GAME_OPTION_GET_ACK` (expected wire 377)

* Preconditions: gates-off session, one registered account, database reachable.
* Call path that must fire: client sends `eServer_GetGameOption` (logical 653) →
  `ClientConnection.cs:506-507` → `LobbyHandle.Handle_GetGameOption` (`LobbyHandle.cs:168`) →
  `Client.SendAsync(new GameOptionGetAck(payload, last))` (`:192`) → egress `:245-258`.
* Collection point: `protocol_dump.tsv` row from `ProtocolDump.Tx` (post-translation, `:258`).
* Expected direction `S->C`; expected `logical_opcode` 815; expected `raw_opcode` **815 while gates are
  off**, 377 only in an approved translation-on run.
* Expected payload length: **UNKNOWN** — `2 + 3·(2+L) + 8`, all three blob lengths come from the DB.
  Record `pkt_len` instead of asserting a number; a first run with no stored row is expected to be a
  minimum-size (all-empty) ACK.
* Completeness test: `truncated=no` and `cap_len == pkt_len`; intake must show
  `hex_bytes == pkt_len` and a matching `hex_sha1`.
* Notes to write: time of the login, account, whether the DB load failed (`GAME_OPTION_GET …
  macroBytes=` line at `LobbyHandle.cs:176` says which).

### 9.2 TX — logical 71 `eServer_Divination_CHECK_FREE_ASK` (expected wire 914)

* Preconditions: as 9.1 **plus** an in-game character standing at a divination/park machine, and the
  `usp_checkDivinationFree` procedure present (`ParkHandle.cs:622-649`).
* Call path: client sends `eServer_Divination_CHECK_FREE_REQ` (logical 1183) →
  `ClientConnection.cs:1637-1638` → `ParkHandle.Handle_CheckDivinationFree` (`:386`) → guard
  `num >= 1 && num <= 3` (`:390`) → `SendAsync(new CheckDivinationFree_ACK(...))` (`:393`) → egress.
* Expected direction `S->C`; `logical_opcode` 71; `raw_opcode` 71 with gates off, 914 only after
  approval.
* Expected payload length: **11 bytes** (`2 + 4 + 4 + 1`; `last` is discarded,
  `CheckDivinationFree_ACK.cs:14`) — a row of any other length is not this packet.
* Invalid-capture conditions specific to this row: index outside 1–3 sends nothing (an empty log is
  the expected outcome, not evidence of absence of the emitter); a row whose `raw_opcode` is 71 must
  not be read as the mapped wire, since 71 is this packet's own unmapped logical value.

### 9.3 TX — logical 1555 `eServer_GET_AVATAR_ACK` (expected wire 71)

* Preconditions: an in-game character with equipment; the StatSystem window must be openable.
* Call paths (any one): save/close the StatSystem page (`PackedAckMap.cs:113`/`:144`/`:291`), equip or
  unequip an item (`ItemHandle.cs:245`/`:252` → `Account.cs:968` → `_sendAvatarInfoOK` → send at
  `:1044`), or view your own FamilyInfo (`CoupleHandle.cs:231`, 600 ms delayed). The `checkEquipmentItem`
  route (`Account.cs:916`) needs both the avatar diff (`:934`) and `bDefaultAvatar` (`:937`), so prefer
  one of the three direct routes.
* Expected direction `S->C`; `logical_opcode` 1555; `raw_opcode` 1555 with gates off, 71 only after
  approval — **and 71 can never be approved together with 914→71's counterpart** (chain guard,
  `OpcodeTxResolver.cs:51-57`), so the class-B capture for this row is blocked by design.
* Expected payload length: **360 bytes** (`GET_AVATAR_ACK.cs:16-28`, `bodyNeed = 353` at `:22`,
  pad width from `Conf.cs:186`); the failure variant shares the opcode with a much shorter body
  (`GET_AVATAR_FAIL_ACK.cs:10`), so length is the discriminator.
* Invalid-capture conditions: `truncated=yes` (360 > 256 default cap ⇒ full-body mode is mandatory);
  a row attributed to no recorded action; any 71-wire claim from a gates-off run.

### 9.4 RX — raw 1004 `eServer_GAME_OPTION_SET_REQ` (logical 429), full 734-byte body

* Preconditions: gates-off session, an account that already completed login (the option set is a
  post-login packet), the client's game-option screen opened so it emits the dump.
* Verify the raw value: the row must read `raw_opcode 1004`; with gates off, `logical_opcode` is also
  1004 and `mapping_applied=no` — that is the correct, expected class-A observation, and the `default:`
  branch should mark it `UNHANDLED` (`ClientConnection.cs:1810-1822`) because no `Opcodes` member equals
  1004 today. Record that flag; do not treat it as a lost handler.
* Collect the full 734 bytes: `ProtocolCaptureFullBody=true` with
  `ProtocolCaptureMaxBytes >= 1024` (65536 recommended) so `cap_len == pkt_len` and `truncated=no`;
  the alternative per-run escape hatch is the marker file `bin\Logs\Agent\protocol_dump_verbose`
  (`ProtocolDump.cs:169-172`), which needs no restart.
* Length and hex cross-check: `pkt_len` (expected 734, or 728 as once observed — the body is
  data-dependent) must equal the dash-separated byte count of `hex` minus the trailing `...`; intake
  reports `hex_bytes`/`hex_sha1` and sets `truncated` from the ellipsis even on legacy rows
  (`capture_intake.js:186-196`).
* Session, timestamp, direction: `dir=C->S`, `time` for the row, `ip` on RX rows, and the operator's
  external date note (§9.0). Intake can attach a derived `session_id` + `date` from the `intercept.txt`
  banner, but that join is per process and time-based, so its `date_basis` must be recorded and must
  not be `ambiguous_multiple_session_windows` / `no_session_window`; a per-row session key is
  **[to develop]** (H-2).
* Raw vs logical separation: `raw_opcode` / `logical_opcode` / `mapping_applied` are separate columns
  (`:44`); never re-derive one from the other by hand. The client-basis name for 429 is
  `eServer_ANUBIS_START_GAME_ACK` and for 1004 `eServer_GAME_OPTION_SET_REQ`
  (`tools/trgame_client_opcodes.tsv:424`, `:996`) — the WireCrossing the register already records.
* Credential protection: this packet is post-login but its neighbours (15/17/18/1) are not — see §10.
* Invalid-capture conditions: `truncated=yes`; a body whose arithmetic cannot satisfy
  `2 + 3·(2+Lᵢ) + 9` reported as a validated layout (that would be reclassification, which 9H forbids);
  any claim that 1004 reached `Handle_SetGameOption` without a `mapping_applied=yes` row; a run whose
  settings snapshot was not recorded.

---

## 10. Security and Git preservation (9H §B7)

### 10.1 Where raw capture may live

Raw dumps stay local under `bin\Logs\Agent\` only. That directory is ignored twice
([.gitignore:2](file:///D:/TRTH_SERVER_20261028-main/.gitignore#L2) `[Bb]in/`,
[:12](file:///D:/TRTH_SERVER_20261028-main/.gitignore#L12) `[Ll]ogs/`), and `git ls-files bin/*` is
empty, so nothing under `bin/` has ever been committed.

### 10.2 The hole, measured

Ignore coverage is positional. Tested with `git check-ignore` (read-only, no files created):
`protocol_dump.tsv`, `captures/protocol_dump.tsv`, `evidence/protocol_dump.tsv`,
`reports/Task12/capture_raw.tsv` and `tmp/dump.tsv` are all **NOT IGNORED**, while
`bin/Logs/Agent/protocol_dump.tsv`, `bin/capture/x.tsv` and `Logs/y.tsv` are ignored. There is no
content-based pattern (no `*dump*`, no capture extension) and 9H does not add one. **Rule for every
future run: never copy a raw dump into the working tree, and never stage with a wildcard.**
This matters because the payloads are sensitive: the retained corpus already contains an account name
in readable ASCII inside a login body, and the ECC session-key exchange family (257/259 bytes) is
hexed too. `LoginHandle.cs:36` additionally logs a complete login buffer outside the dump.

### 10.3 Publishing evidence

Only derived, checked summaries go into the repository — the artefacts already tracked under
`reports/Task12/evidence/` (`opcode_observations.tsv`, `evidence_classification.tsv`,
`promotion_review.tsv`, `register_reconciliation.tsv`). They carry opcode numbers, lengths, name
provenance and hashes, not packet hex. Any new published table must be re-verified to contain no `hex`
column before staging.

### 10.4 Tool execution safety (standing rule, re-confirmed)

`capture_intake.js`, `evidence_classify.js`, `promotion_review.js` and `promotion_decide.js` all write
inside the repository **by default** — `path.join('reports','Task12','evidence')`
([tools/capture_intake.js:36](file:///D:/TRTH_SERVER_20261028-main/tools/capture_intake.js#L36), and the
same default in the other three), which is how `register_reconciliation.tsv` was rewritten in place
during the 9G regression sweep. The safe pattern is the supported redirect: `--out <scratch>` for
intake/decide and `--evidence <scratch>` for classify/review, with `<scratch>` outside the working
tree. Intake additionally hashes every source file (`:76`) and reports drift (`:866`) without writing
to it. `promotion_decide.js` refuses outputs inside `AgentServer`, `RoomServer`, `bin` or
`TR_SERVER.sln` (`FORBIDDEN_OUT` `:35-40`).

### 10.5 Parser testing without real traffic

Synthetic fixtures are already the norm and were used as the readiness proof instead of any live run:
the C# harness writes a 734-byte and a 23,846-byte body to a temporary directory
(`Increment7RoomAlignmentAndCaptureReadiness.cs:325`, `:344-357`) and `tools/tests/capture_intake_selftest.js`
builds v2-shaped TSVs in temp. **No real capture was created, moved or read into the repository during
9H**, and no fixture was changed.

---

## 11. Acceptance criteria (9H §B9)

| # | Criterion | Result | Where |
|---:|---|---|---|
| 1 | Existing capture tools identified | **PASS** | §3, §4 — one structured writer (`ProtocolDump.cs`) + three offline tools + two test harnesses |
| 2 | Point of the packet path where each records | **PASS** | §4 rows 2/9, §6 (post-translation egress `:258`), §7 (post-translation, pre-dispatch `:426`) |
| 3 | Direction, raw/logical, length, full payload, `mapping_applied` assessed | **PASS** | §4 rows 1-5, 8 |
| 4 | TX paths for all three verified against source | **PASS** | §6, every emitter/call site/guard cited |
| 5 | RX 1004→429 path and full-body limit assessed | **PASS** | §7, seven sub-questions answered individually |
| 6 | Actionable TX + RX runbooks | **PASS** | §9, written only from tools and keys that exist; gaps marked **[to develop]** |
| 7 | Confidentiality and no-raw-commit rule | **PASS** | §10, with the ignore hole measured rather than assumed |
| 8 | No game start, no login, no real capture, no translation enabled | **PASS** | §12 — every measurement came from files already on disk plus read-only source |
| 9 | No mapping, activation policy or runtime change | **PASS** | §12 — `git status` clean except this report; blob comparison of the gate files |
| 10 | Readiness stated as READY / PARTIAL / BLOCKED per item | **PASS** | §1 table; per-item conditions in §6.5 and §7 |

---

## 12. Out of scope / not done (9H §B8 confirmation)

Not executed, by instruction: Client or Server startup · any login or packet/opcode experiment · any
real capture · enabling RX/TX translation · adding approved RX/TX entries · changing an activation
permission · calling `ActivationFactory` · editing any mapping, handler, serializer, resolver, opcode
table or capture tool · database or Anti-Cheat/XIGNCODE work · new client binary extraction or opcode
re-extraction · running the evidence chain in place.

Runtime immutability proof: no tracked file was modified during 9H (the working tree held exactly the
three preserved untracked reports at start and this new report at stage time), so
`git diff --name-only` between the baseline commit and the 9H commit lists only this file. All
dormancy values quoted in §6 (Conf flags, empty approval lists, empty resolver effect, DG-03 chain
guard) were read from `HEAD` content, not asserted.

---

## 13. Recommendations for the next increment (proposals only)

One increment is recommended, and only one:

**9I — Capture provenance and correlation columns (instrument increment).** Fix H-2 and H-3 in one
pass: add an ISO-8601 timestamp and a per-connection session key (optionally an account id) to the v2
schema, which becomes v3 and is auto-rolled-aside by `EnsureHeader`, and make `mapping_applied`
reflect the resolver's decision rather than `wire != logical`. It deliberately excludes boot-echo
work: `Form1.cs:668`/`:671` already print the gate state, so H-1 is closed by running a HEAD build,
not by editing source. It is source work in `ProtocolDump.cs` / the two `ClientConnection.cs` call
sites plus their existing acceptance harnesses, it changes no byte on the wire, and it is what turns a
capture bundle from a set of rows correlated by a time-window join — a join that reports its own
ambiguity — into evidence a reviewer can attribute row by row without trusting a second file.

Deferred, in priority order, not bundled: H-5 redaction (needs its own security review), H-10 the
`Tx(377, 815)` collision-class review (an evidence decision, so a 9G-style documentation increment),
H-4 phase granularity, and any capture run itself — which needs explicit Owner approval for a server
restart with diagnostics enabled and, for class-B rows, the activation decision that Task 12 has not
been given.

---

## 14. Git record and hand-back

| Item | Value |
|---|---|
| Baseline HEAD | `2b37f4ae1799c1e124d2bddd393c9bd42082f29a` |
| 9G implementation / report | `3c5c54278bfb6bd9a3b71441bbfb5fe49bdb4672` / `2b37f4ae1799c1e124d2bddd393c9bd42082f29a` |
| 9H report commit | the child of `2b37f4a…` on `master`; this file is its only path (full hash in the hand-back message, since a commit cannot contain its own id) |
| Files changed by 9H | this report only — no source, tool, config, `.gitignore` or evidence artefact |
| Preserved untracked files | unchanged, still untracked (§2) |
| Staged paths after commit | 0 |

Task 12 is **not** complete. 9H established that most of the missing evidence is collectable with the
instrument as it stands, and that three concrete instrument gaps (provenance, correlation, derived
`mapping_applied`) plus one by-design blocker (the `{1555→71, 71→914}` chain veto) still stand between
here and a capture bundle an Owner can act on. Real mapping evidence and the Owner's activation
decision remain outstanding.
