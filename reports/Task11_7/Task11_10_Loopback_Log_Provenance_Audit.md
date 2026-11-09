# Task 11.10 — Local Loopback Log Provenance Audit

- **Task:** 11.10 — Artifact Intake & Evidence Gate
- **Work package:** WP-5
- **Status:** PROVENANCE AUDIT (read-only). No log was regenerated, edited, or re-captured.
- **Date:** 2026-11-09
- **Scope:** only the log artifacts referenced by Task 11.9. No new workspace-wide log search was performed.
- **Rule:** a log without provenance cannot confirm a target contract. Absence of an opcode in a log is **not** evidence that the client does not use that opcode.

---

## 1. Scope and method

Task 11.9 referenced five log artifacts:

1. `bin/Logs/Agent/protocol_dump.tsv`
2. `bin/Logs/Agent/intercept.txt`
3. `bin/Logs/Agent/opcodes_seen.tsv`
4. `bin/Logs/Agent/Warning/20261108_053115_Agent.log`
5. `bin/Logs/Agent/Info/20261108_053115_Agent.log`

Each was assessed against the nine provenance fields required by WP-5:

| Code | Field |
|---|---|
| P1 | Exact client build |
| P2 | Timestamp and timezone |
| P3 | Process identity |
| P4 | Session context |
| P5 | Login state |
| P6 | Direction |
| P7 | Raw bytes |
| P8 | Capture method |
| P9 | Log source path and SHA-256 |

Ratings:

- **PROVENANCE_COMPLETE** — all nine fields present and independently verifiable.
- **PROVENANCE_PARTIAL** — some fields present, but at least one mandatory field is missing or unverifiable.
- **PROVENANCE_INSUFFICIENT** — too few fields to support even an observational claim.

---

## 2. Artifact identity (re-verified, unchanged from Task 11.9)

| # | Path | Size (bytes) | Lines | Modified | SHA-256 |
|---:|---|---:|---:|---|---|
| 1 | `bin/Logs/Agent/protocol_dump.tsv` | 25,719 | 92 (header + 91 frames) | 2026-11-08 05:40:17 | `E4A5646D8D88F34B104803AECC32CCA63AB0C96C8A55D0B433AA4080ED122903` |
| 2 | `bin/Logs/Agent/intercept.txt` | 28,889 | 183 (header + 91 frames × 2 lines) | 2026-11-08 05:40:17 | `41465E2EEF6B53E2979D6871F24E7DDCA334EEBC67C7BDDF582B1F1D6673D49B` |
| 3 | `bin/Logs/Agent/opcodes_seen.tsv` | 1,124 | 31 (header + 30 rows) | 2026-11-08 05:39:31 | `E5AA8E175DB39368C8612CA9EB1FA60308ACEEC9DEA0817AE52B778C91D7DE89` |
| 4 | `bin/Logs/Agent/Warning/20261108_053115_Agent.log` | 5,261 | 50 | 2026-11-08 05:40:17 | `92F95641CC3310188DCCC3E52D03DC8312C4A44DAB988B62A9AABCD88E95D390` |
| 5 | `bin/Logs/Agent/Info/20261108_053115_Agent.log` | 9,610 | 117 | 2026-11-08 05:40:17 | `FA1143F6AFC6371AF779C5B5B3AE2393DAA57DDE092B81CBD246398ADC0ADB97` |

All five hashes match the values recorded in `Task11_9_Cross_Document_Consistency_Audit.md`. No file changed during Task 11.10.

---

## 3. Nine-field provenance matrix

Legend: **Y** = present and verifiable; **P** = partial or inferable only; **N** = absent.

| Field | protocol_dump.tsv | intercept.txt | opcodes_seen.tsv | Warning log | Info log |
|---|---|---|---|---|---|
| P1 Exact client build | **N** | **N** | **N** | **N** | **N** |
| P2 Timestamp + timezone | **P** (time only, no date/tz) | **P** (date header, time only, no tz) | **P** (time only, no date/tz) | **Y** (+07:00) | **Y** (+07:00) |
| P3 Process identity | **P** (IP 127.0.0.1 only) | **P** (IP 127.0.0.1 only) | **N** | **P** (IP only; no PID) | **P** (AgentServer 127.0.0.1:9153; no PID) |
| P4 Session context | **N** | **N** | **N** | **N** | **P** (account `sagex092`; no session ID) |
| P5 Login state | **Y** (`prelogin` / `login` per frame) | **N** | **N** | **Y** (`login:true/false` per RX) | **P** (login events, not per frame) |
| P6 Direction | **Y** (`S->C` / `C->S`) | **Y** (`S->C` / `C->S`) | **Y** (`dir` column) | **P** (RX only) | **P** (server events, no frame direction) |
| P7 Raw bytes | **P** (hex; 20/91 truncated at 256 bytes) | **P** (hex; same 20/91 truncation) | **N** (length only) | **N** | **N** |
| P8 Capture method | **P** (server-side ProtocolDump; not independent) | **P** (same server-side source) | **P** (derived index) | **P** (Serilog server log) | **P** (Serilog server log) |
| P9 Path + SHA-256 | **Y** | **Y** | **Y** | **Y** | **Y** |
| **Rating** | **PARTIAL** | **PARTIAL** | **INSUFFICIENT** | **PARTIAL** | **PARTIAL** |

**No artifact reaches PROVENANCE_COMPLETE.** The blocking fields are P1 (client build), P4 (session identity), and full P7 (untruncated bytes).

---

## 4. Per-file findings

### 4.1 `protocol_dump.tsv`

**Present**

- 91 frames covering 05:32:01.044 → 05:40:17.201.
- Columns: time, direction, phase, wire, server, name, length, IP, flag, inner, hex.
- Direction per frame; `phase` distinguishes `prelogin` from `login`.
- Complete bytes for the short frames relevant to Task 11.9:
  - 1761: 8 frames, 3 bytes each, complete (`E1-06-00`, `E1-06-08`, `E1-06-01`, `E1-06-10`).
  - 2306: 2 frames, 51 bytes each, complete.

**Missing or limited**

- No client build; only the server's protocol-version check (`ver:2498`) appears in the Info log, not here.
- Time-of-day only; no date or timezone inside the file.
- No account, session ID, or PID.
- 20 of 91 frames are truncated at 256 hex bytes; the largest recorded length is 23,846 bytes, so long bodies are incomplete.
- Server-side instrumentation, not an independent wire capture. It records the server's decrypted view, not what the client put on the wire.

**Rating: PROVENANCE_PARTIAL.**

### 4.2 `intercept.txt`

**Present**

- Header line: `===== intercept 2026-11-08 05:32:01 =====`.
- 91 frames, same order and timestamps as `protocol_dump.tsv`.
- Direction, wire, mapped value, length, IP, and a following hex line.

**Missing or limited**

- Same 20/91 256-byte truncation as `protocol_dump.tsv`.
- No login phase, no account, no session ID, no client build, no timezone.
- It is a second rendering of the same server-side record, not an independent capture.

**Important:** `protocol_dump.tsv` and `intercept.txt` have the same 91 frames, the same timestamps, the same truncation count, and the same bytes. They are **one source**, not two. They cannot be used as mutual corroboration under Rule R2 of the acceptance checklist.

**Rating: PROVENANCE_PARTIAL.**

### 4.3 `opcodes_seen.tsv`

**Present**

- 30 first-seen rows, each with first-seen time, direction, wire, server, name, inner, length, flag.
- Useful as an index of which opcodes appeared at least once in the session.

**Missing or limited**

- No bytes, only lengths.
- No date, timezone, account, session, client build, or process ID.
- First-seen only; not an exhaustive frame list and not a complete opcode inventory.
- Derived from the same session as the two files above.

**Rating: PROVENANCE_INSUFFICIENT.** It is an index, not evidence.

### 4.4 `Warning/20261108_053115_Agent.log`

**Present**

- Full timestamps with `+07:00`.
- RX lines with `wire`, `server`, `bytes`, `login:true/false`, and `ip`.
- Pre-login drop line for 1761.
- 2306 RX lines in the post-login phase.

**Missing or limited**

- No client build; only the protocol version 2498 is logged elsewhere.
- No account in the RX lines; IP only.
- RX direction only; no symmetric TX record.
- No raw bytes.
- Server-side log, not an independent capture.

**Rating: PROVENANCE_PARTIAL.**

### 4.5 `Info/20261108_053115_Agent.log`

**Present**

- Full timestamps with `+07:00`.
- Server startup context: `AgentServer is listening on 127.0.0.1:9153`, `ServerBuild=2026-11-08 04:42`, `ProtocolDebug=true`.
- Account `sagex092` and protocol version `2498` at login.
- Dispatch lines:
  - `Lobby opcode 1761 ignored remain=1 user:sagex092` (5 occurrences).
  - `Lobby opcode 2306 ignored remain=49 user:sagex092` (2 occurrences).
  - `Lobby opcode 217 ignored remain=1 user:sagex092` (2 occurrences).

**Missing or limited**

- `ServerBuild` is the local server build, not the client build.
- No session ID or PID.
- No raw bytes; no per-frame direction.
- The account is present, but the frames are not keyed to a session that can be independently verified.

**Rating: PROVENANCE_PARTIAL.**

---

## 5. Session boundary and coverage

| Item | Value | Evidence |
|---|---|---|
| Server start | 2026-11-08 05:31:15.693 +07:00 | Info log line 1 |
| First recorded frame | 05:32:01.044 | protocol_dump, intercept |
| Last recorded frame | 05:40:17.201 | Info log; protocol_dump |
| Approximate session span | 8 min 16 s of traffic; ~9 min process uptime | Derived |
| Client host | 127.0.0.1 (loopback) | protocol_dump, intercept, warnings |
| Account | `sagex092` | Info log |
| Protocol version | `2498` | Info log (3 login events) |
| Client build | **not recorded** | All five artifacts |
| Server build | `2026-11-08 04:42` (local) | Info log line 5 |

Coverage is one local client, one account, one run, one transport endpoint. It is not a multi-client or production-shaped session.

---

## 6. Frame-level completeness for Task 11.9's key opcodes

| Opcode | Frames | Bytes recorded | Complete? | Notes |
|---|---:|---|---|---|
| 1761 | 8 (3 pre-login, 5 post-login) | 3 each | **Yes** | Hex `E1-06-00` pre-login; `E1-06-08`, `E1-06-01`, `E1-06-10` post-login |
| 2306 | 2 (both post-login) | 51 each | **Yes** | The 51-byte body is fully present; no field interpretation is asserted |
| 1129 | 0 | — | — | Not observed; **not** proof of non-use |
| 2045 | 0 | — | — | Not observed; **not** proof of non-use |
| 690 | 0 | — | — | Not observed; **not** proof of non-use |
| 988 | 0 | — | — | Not observed; **not** proof of non-use |
| 1182 | 0 | — | — | Not observed; **not** proof of non-use |

The absence rows are recorded to prevent a false negative inference. The session is short, single-client, and first-seen-indexed; it cannot establish that the R187237 client never sends an opcode.

---

## 7. What these logs can and cannot establish

### Can establish (current local server behavior only)

- The local server received 1761 pre-login and post-login and dropped the pre-login instance at the whitelist.
- The local server received 2306 post-login and routed it to the generic ignore path with 49 bytes remaining.
- The local server received 1761 post-login and routed it to the generic ignore path with 1 byte remaining.
- The local server did not observe 1129/2045/690/988/1182 **in this session**.

### Cannot establish

- The R187237 client build or its intended semantics.
- That 2306 is or is not the target equivalent of legacy 2045.
- That 1761 is or is not the target liveness carrier.
- The target body layout of 2306, 1761, or any other opcode.
- That the absence of an opcode in this session means the client never uses it.
- Wire-level framing, because the logs are server-side decrypted views.

---

## 8. Upgrade conditions

To move any of these artifacts to `PROVENANCE_COMPLETE`, all of the following are required:

1. Exact client build and package SHA-256 (P1).
2. Full date, time, and timezone in every artifact (P2).
3. Process ID or session ID linked to the account (P3/P4).
4. Untruncated frame bytes, or a declared, lossless encoding (P7).
5. A named capture method with custody, and independence from the server log (P8).
6. Confirmation that the capture is not derived from the same server-side instrumentation (Rule R2).

Until then, the logs remain `AVAILABLE_BUT_UNVERIFIED` and can support only the statement "the local server behaved this way on 2026-11-08".

---

## 9. Verdict

| Question | Answer |
|---|---|
| Artifacts rated `PROVENANCE_COMPLETE` | **0 of 5** |
| Artifacts rated `PROVENANCE_PARTIAL` | **4 of 5** (`protocol_dump.tsv`, `intercept.txt`, Warning log, Info log) |
| Artifacts rated `PROVENANCE_INSUFFICIENT` | **1 of 5** (`opcodes_seen.tsv`) |
| Independent capture sources | **0** (the two frame logs are one server-side record) |
| Overall loopback provenance | **PROVENANCE_PARTIAL** |
| Target-contract confirmation | **NONE** |

The local loopback logs confirm **current local behavior**, not **R187237 target intent**. They cannot close C-01, C-02, or C-04, and they cannot raise B-03/B-04/B-05/B-09 above their current statuses.

**Task 12 remains NOT APPROVED. Runtime Mapping Approval remains 0.**
