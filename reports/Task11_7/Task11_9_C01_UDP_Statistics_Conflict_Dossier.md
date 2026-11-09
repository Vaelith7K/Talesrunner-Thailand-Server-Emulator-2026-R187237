# Task 11.9 — C-01 UDP_STATISTICS_NOTIFY Conflict Dossier

- **Task:** 11.9 — Authorized Target-Contract Acquisition & Conflict Adjudication
- **Work package:** WP-5 (C-01)
- **Status:** CONFLICT DOSSIER (read-only). C-01 remains **CONFLICT**.
- **Date:** 2026-11-09
- **Mode:** STRICT READ-ONLY. No source/config/runtime change, no build, no run, no probe, no packet injection, no live client/server contact.
- **Rule:** do not conclude that `2306` must map to `2045`, or that `2045` must map to `2306`. A numeric symbol match and a handler keyed on another value are two separate evidence questions.

---

## 1. Evidence layers

| # | Layer | Evidence | Exact content | Class |
|---:|---|---|---|---|
| 1 | Target symbol | `csv/trgame_unpacked_opcode.csv` row 2306 | `2306,eServer_UDP_STATISTICS_NOTIFY,` | TARGET ARTIFACT (unversioned) |
| 2 | Legacy Agent declaration | `AgentServer/AgentServer.Structuring.Opcode/Opcodes.cs:618` | `eServer_UDP_STATISTICS_NOTIFY = 2306,` | SOURCE_VERIFIED |
| 3 | Legacy Room declaration | `RoomServer/RoomServer.Structuring.Opcode/Opcodes.cs:586` | `eServer_UDP_STATISTICS_NOTIFY = 2306,` | SOURCE_VERIFIED |
| 4 | Source references to the symbol | Repository search for `eServer_UDP_STATISTICS_NOTIFY` | Only the two enum declarations; **no reader, writer, handler, or case** | SOURCE_VERIFIED (negative) |
| 5 | Functional handler | `AgentServer/AgentServer.Network.Connection/ClientConnection.cs:1807-1813` | `case Opcodes.eServer_RX_1912:` → if `PackedOptionDumpUtc` is within 2 seconds, `PackedLogout(b, "UDP_STATISTICS")` | SOURCE_VERIFIED |
| 6 | Legacy numeric value of the functional handler | `Opcodes.cs:678` | `eServer_RX_1912 = 2045,` | SOURCE_VERIFIED |
| 7 | Handler side effects | `ClientConnection.cs:320-330` (`PackedLogout`) | Sends `PackedDisconnectFromServerAck(last)`, runs `HandleLogout` (DB `usp_logout`), sets `bLogin = false`, calls `Disconnect(1500)` | SOURCE_VERIFIED |
| 8 | Target value 2045 | `csv/trgame_unpacked_opcode.csv` row 2045 | `2045,eServer_STANDBY_PURCHASE_DICISION_ADD_LIST_ACK,b4` | TARGET ARTIFACT (unversioned) |
| 9 | Observed direction | `bin/Logs/Agent/protocol_dump.tsv:31`, `:92` (2026-11-08) | `C->S`, `login`, `2306`, `len 51`, `ip 127.0.0.1`; hex starts `02-09` | AVAILABLE_BUT_UNVERIFIED (local loopback) |
| 10 | Observed dispatch | `bin/Logs/Agent/Info/20261108_053115_Agent.log:80`, `:116` | `Lobby opcode 2306 ignored remain=49 user:sagex092` | AVAILABLE_BUT_UNVERIFIED (local loopback) |
| 11 | Immediate pre-dispatch log | `bin/Logs/Agent/Warning/20261108_053115_Agent.log:17`, `:50` | `RX wire 2306 server 2306 bytes 51 login:true ip:127.0.0.1` | AVAILABLE_BUT_UNVERIFIED (local loopback) |
| 12 | Negative observation | All inspected Agent logs | No `1129`, no `2045`, no `UDP_STATISTICS`, no forced-logout record in the 2026-11-08 session | AVAILABLE_BUT_UNVERIFIED |

---

## 2. Direction adjudication

| Question | Evidence | Result |
|---|---|---|
| Is 2306 observed C→S? | `protocol_dump.tsv:31`, `:92`; `intercept.txt:61`, `:183` | **YES (local loopback only)** |
| Is 2306 observed S→C? | No S→C record in the inspected logs | **NOT OBSERVED** |
| Is 2306 present before login? | All 2306 records are `login:true` | **POST-LOGIN ONLY (observed)** |
| Does the target CSV encode direction? | CSV has only `Opcode,Name,Wire` columns; no direction column | **UNKNOWN** |

**Do not generalize** the local loopback direction to the R187237 client. The logs are from a locally hosted test session at `127.0.0.1`, not an authoritative R187237 capture.

---

## 3. Actual Agent dispatch

### 3.1 Is there a `case` for 2306?

**No.** `ClientConnection.cs` dispatches on `switch ((Opcodes)num)` at `:455` and contains no `case Opcodes.eServer_UDP_STATISTICS_NOTIFY`. A repository search finds the symbol only in the two enum declarations.

### 3.2 Where does 2306 go?

Observed path:

1. `ClientConnection.cs:403`: `num = packetReader.ReadLEUInt16()` → 2306.
2. `:404`: `wire = num` → 2306.
3. No matching `switch` case.
4. `:1789`: `LobbyUnhandledHandle.TryHandle(this, num, packetReader, b)` is called.
5. `LobbyUnhandledHandle.cs:203-209`: no case matches 2306, so the `default` branch logs `Lobby opcode 2306 ignored remain=49` and advances `reader.Offset += reader.Remaining`.

So the observed behavior is **generic ignore with 49 bytes consumed**. There is no UDP-statistics side effect and no logout in this path.

### 3.3 Is the functional handler reachable from 2306?

**No, not under the current source.**

- The functional handler is keyed on `Opcodes.eServer_RX_1912`, whose value is 2045 (`Opcodes.cs:678`).
- Dispatch uses the raw `num` (`ClientConnection.cs:455`); there is no resolver stage that rewrites 2306 to 2045.
- `wire` is assigned once at `:404` and is not reassigned before `:1546` or `:1789` (Task 11.7/11.8 evidence).
- Therefore `case Opcodes.eServer_RX_1912` is reached only when the client sends 2045, not when it sends 2306.

### 3.4 Guard condition

Even if 2045 were reached, `PackedLogout(b, "UDP_STATISTICS")` is conditional on `CurrentAccount.PackedOptionDumpUtc != DateTime.MinValue` and `(UtcNow - PackedOptionDumpUtc).TotalSeconds <= 2.0` (`:1808-1812`). The inspected logs contain no `PackedOptionDumpUtc` context for the 2306 frames, so the guard state at 2306 time is **UNKNOWN**.

---

## 4. Namespace / collision analysis

| Candidate explanation | Evidence for | Evidence against | Verdict |
|---|---|---|---|
| 2306 is a target `eServer` opcode with no legacy handler | CSV row 2306; no handler in `.cs` | None | **LIKELY, not proven** |
| 2306 is the target wire for the legacy 2045 UDP-statistics semantics | Symbol name similarity; both relate to UDP statistics | Target 2045 is a different operation; no resolver; no capture of a 2045 frame; handler guard unknown | **UNPROVEN — do not map** |
| 2306 is an Agent↔Room internal opcode that leaked into the client CSV | Both Agent and Room declare 2306 | CSV is an `eServer_*` table; observed frame is C→S client TCP at 127.0.0.1:9153 | **UNLIKELY but not disproved** |
| 2306 is a Room-only or Relay-only opcode | Room also declares 2306 | No Room/Relay log shows 2306; observed client TCP frame | **NO EVIDENCE** |

The 51-byte observed body starts:

`02-09-E4-A6-EF-6A-00-00-00-00-EF-A6-EF-6A-00-00-00-00-00-00-00-00-00-00-00-00-00-00-00-00-00-00-00-00-02-00-00-00-02-00-00-00-02-00-00-00-02-00-00-00-04`

The first two bytes are the little-endian opcode; the remaining 49 bytes are payload. No field layout is asserted here. The repeated 4-byte patterns are **not** interpreted as timestamps or counters because that would be body inference from observation alone.

---

## 5. C-01 adjudication

| Decision | Result |
|---|---|
| Previous status (Task 11.7) | **CONFLICT** |
| Proposed status | **CONFLICT** (no change) |
| What is newly established | 2306 is observed C→S, post-login, 51 bytes, and is generically ignored (`remain=49`) in the local loopback session. |
| What remains unresolved | Whether the target client intends 2306 to trigger UDP-statistics/logout behavior; whether 2045 ever appears in target traffic; what the 49-byte body means; whether the target client requires an ACK. |
| Why no promotion | Observation of a current server ignoring 2306 does not prove the target client's intent or that 2045 is the correct semantic equivalent. The blocker's closure criterion — "Prove which logical opcode the target client 2306 maps to; do not treat 2306 as identity" — is not met. |
| Runtime impact | None. No mapping, resolver, or handler change was made or approved. |

---

## 6. Artifacts required to close C-01

| ID | Artifact | Required contents | Owner / authorization | What it proves | What it cannot prove |
|---|---|---|---|---|---|
| T119-C01-01 | Target R187237 direction-stamped capture of 2306 | pcap or server log with process/transport annotation, timing, and full body | Capture authorization | Direction and post-login timing | Intended semantic |
| T119-C01-02 | Target contract entry for 2306 | Namespace, direction, body layout, ACK requirement | Owner / vendor | Target wire contract | Server behavior |
| T119-C01-03 | Target contract entry for 2045 | Symbol, direction, body layout, process | Owner / vendor | Whether 2045 still exists in target | Relationship to 2306 |
| T119-C01-04 | Client behavior evidence when no response is sent | Client log/trace after sending 2306 with no server response | Capture authorization | Whether 2306 affects liveness/logout | Other side effects |
| T119-C01-05 | Definition of `UDP_STATISTICS` semantics in R187237 | Functional description and trigger conditions | Owner / client developer | Intended purpose | Wire compatibility |

No artifact in this table was acquired.

---

## 7. Stop-condition statement

No stop condition was triggered. The dossier did not access protected client code, did not run or probe any process, and did not modify any file outside this report. The local logs are used only as observational evidence and are explicitly labeled `AVAILABLE_BUT_UNVERIFIED`.
