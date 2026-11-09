# Task 11.9 — C-02 LIVE_MSG Numeric Collision Dossier

- **Task:** 11.9 — Authorized Target-Contract Acquisition & Conflict Adjudication
- **Work package:** WP-6 (C-02)
- **Status:** CONFLICT DOSSIER (read-only). C-02 remains **CONFLICT**.
- **Date:** 2026-11-09
- **Mode:** STRICT READ-ONLY. No source/config/runtime change, no build, no run, no probe, no packet injection, no live client/server contact.
- **Rule:** `LIVE_MSG` as a name is not evidence that target `1761` must map to legacy `1129`. The direction, the handler, and the ACK requirement must each be proven separately.

---

## 1. Evidence layers

| # | Layer | Evidence | Exact content | Class |
|---:|---|---|---|---|
| 1 | Legacy symbol | `AgentServer/AgentServer.Structuring.Opcode/Opcodes.cs:80` | `eServer_LIVE_MSG = 1129,` | SOURCE_VERIFIED |
| 2 | Target symbol at 1129 | `csv/trgame_unpacked_opcode.csv` row 1129 | `1129,eServer_CHALLENGE_MAP_END_REQ,` | TARGET ARTIFACT (unversioned) |
| 3 | Target symbol at 1761 | `csv/trgame_unpacked_opcode.csv` row 1761 | `1761,eServer_LIVE_MSG,` | TARGET ARTIFACT (unversioned) |
| 4 | Legacy `CHALLENGE_MAP_END_REQ` | `Opcodes.cs:464` | `eServer_CHALLENGE_MAP_END_REQ = 585,` | SOURCE_VERIFIED |
| 5 | Pre-login whitelist | `ClientConnection.cs:422` | Whitelist includes `eServer_LIVE_MSG` (=1129), **not 1761** | SOURCE_VERIFIED |
| 6 | Functional handler | `ClientConnection.cs:630-635` | `case Opcodes.eServer_LIVE_MSG:` → if `CurrentAccount != null`, `LastPingTime = Utility.CurrentTimeMilliseconds()`; no ACK sent | SOURCE_VERIFIED |
| 7 | Timeout consumer | `AgentServer/AgentServer/SocketCheck.cs:17` | Disconnects accounts where `CurrentTime > LastPingTime + Conf.TimedOutCheckTime` | SOURCE_VERIFIED |
| 8 | ACK class | `AgentServer/AgentServer.Packet.Send/TcpLiveMsgAck.cs:10` | `ns.WriteOP(Opcodes.eServer_LIVE_MSG)`; **zero instantiation sites** (C-03) | SOURCE_VERIFIED (negative) |
| 9 | Observed pre-login 1761 | `bin/Logs/Agent/Warning/20261108_053115_Agent.log:3-4`, `:20-21`, `:37-38` | `RX wire 1761 server 1761 bytes 3 login:false` then `Pre-login opcode 1761 bytes 3` | AVAILABLE_BUT_UNVERIFIED (local loopback) |
| 10 | Observed post-login 1761 | Info log 05:32:04.564, 05:32:14.511, 05:39:11.550, 05:39:21.568, 05:40:12.744 | `Lobby opcode 1761 ignored remain=1 user:sagex092` | AVAILABLE_BUT_UNVERIFIED (local loopback) |
| 11 | Observed 1761 bytes | `protocol_dump.tsv:5`, `:22`, `:29`, `:36`, `:55`, `:60` | `C->S`, `len 3`, hex `E1-06-00`, `E1-06-08`, `E1-06-01`, `E1-06-10` | AVAILABLE_BUT_UNVERIFIED (local loopback) |
| 12 | Negative observation | All inspected Agent logs | No `1129` frame; no `CHALLENGE_MAP_END_REQ` record | AVAILABLE_BUT_UNVERIFIED |

---

## 2. Required separations

### 2.1 Legacy source behavior

- `eServer_LIVE_MSG = 1129` (`Opcodes.cs:80`).
- The dispatch case at `:630` is keyed on that legacy value.
- When reached, it updates `LastPingTime` and sends **no ACK**.
- `TcpLiveMsgAck` exists but is never constructed, so the ACK class is not part of the observed behavior (C-03).
- Liveness timeout is enforced by `SocketCheck.cs:17` using `LastPingTime + Conf.TimedOutCheckTime`.

### 2.2 Target symbol identity

| Numeric | Target symbol (CSV) | Legacy symbol | Same operation? |
|---:|---|---|---|
| 1129 | `eServer_CHALLENGE_MAP_END_REQ` | `eServer_LIVE_MSG` | **NO** — different symbol |
| 1761 | `eServer_LIVE_MSG` | No legacy enum member equals 1761 | **TARGET-ONLY** |
| 585 | `eServer_MISSION_USER_MISSION_UPDATE_ACK` | `eServer_CHALLENGE_MAP_END_REQ` | **NO** — different symbol |

The numeric `1129` names two different operations in the two builds. This is the collision.

### 2.3 Target wire direction

- 1761 is observed **C→S** in the local loopback session, both pre-login and post-login.
- No **S→C** 1761 frame was observed.
- 1129 was not observed at all.
- The CSV has no direction column.

**UNKNOWN:** the R187237 client's authoritative direction and timing for 1129 and 1761.

### 2.4 Actual R187237 inbound behavior

The workspace cannot prove R187237 behavior. In the local loopback session:

1. Pre-login 1761 is **dropped by the whitelist** at `:422-425` because 1761 is not in the whitelist.
2. Post-login 1761 passes the whitelist and reaches the main switch.
3. No `switch` case matches 1761; `LobbyUnhandledHandle.TryHandle` is called at `:1789`.
4. `LobbyUnhandledHandle.cs:203-209` has no 1761 case; the `default` branch logs `Lobby opcode 1761 ignored remain=1` and consumes the byte.

Therefore the legacy `LIVE_MSG` handler at `:630` is **never reached by raw 1761** in the current source.

### 2.5 Liveness semantics

| Question | Answer | Evidence |
|---|---|---|
| Does 1761 refresh `LastPingTime` in the current source? | **No** | No case; generic ignore at `LobbyUnhandledHandle.cs:203-209` |
| Does 1129 refresh `LastPingTime`? | **Yes, if 1129 is sent** | `ClientConnection.cs:630-635` |
| Is 1129 ever sent by the target client? | **UNKNOWN / not observed** | No 1129 in logs |
| Is there another liveness refresh? | `GET_SERVER_TIME_REQ` case at `:627` calls `HandlePingTime`; target 217 is also observed but ignored (`Lobby opcode 217 ignored remain=1`) | `ClientConnection.cs:627-629`; Info log 05:39:24.610, 05:39:30.965 |
| Timeout threshold | `Conf.TimedOutCheckTime` (value not asserted here) | `SocketCheck.cs:17` |

### 2.6 ACK requirement

- The legacy handler sends **no ACK**.
- `TcpLiveMsgAck` writes `eServer_LIVE_MSG` (1129) and is never instantiated (C-03).
- No ACK for 1761 was observed in the logs.
- The target client's ACK expectation is **UNKNOWN**.

### 2.7 Side effects

| Path | Side effect | Evidence |
|---|---|---|
| Legacy 1129 case | Updates `LastPingTime` only | `ClientConnection.cs:630-635` |
| 1761 in current source | None; default ignore consumes the remaining byte | `LobbyUnhandledHandle.cs:203-209` |
| Timeout path | Disconnect + account removal | `SocketCheck.cs:17-30` |

---

## 3. C-02 adjudication

| Decision | Result |
|---|---|
| Previous status (Task 11.7) | **CONFLICT** |
| Proposed status | **CONFLICT** (no change) |
| What is newly established | Local observation confirms 1761 is C→S at pre-login and post-login, is dropped pre-login, and is generically ignored post-login. 1129 is not observed. |
| What remains unresolved | Whether the R187237 client sends 1129 at all; whether it expects an ACK for 1761; whether 1761 is the real liveness carrier; the intended mapping of target 1129 (`CHALLENGE_MAP_END_REQ`); whether a resolver should translate 1761 → 1129. |
| Why no promotion | The target's intended liveness behavior and ACK contract are not proven. A name match (`LIVE_MSG`) and a current-server ignore path are not sufficient. The blocker's closure criterion — "Prove namespace separation and that 1129 is never remapped to 1761 blindly" — is not met. |
| Runtime impact | None. No mapping, resolver, handler, or whitelist change was made or approved. |

---

## 4. Artifacts required to close C-02

| ID | Artifact | Required contents | Owner / authorization | What it proves | What it cannot prove |
|---|---|---|---|---|---|
| T119-C02-01 | Target R187237 capture of 1129 and 1761 | Direction, timing, full body, response (if any), pre/post-login phase | Capture authorization | Actual client liveness traffic | Server correctness |
| T119-C02-02 | Target contract rows for 1129 and 1761 | Namespace, symbol, direction, body layout, ACK requirement | Owner / vendor | Target wire contract | Runtime activation |
| T119-C02-03 | Client liveness specification | Timeout, keepalive interval, expected ACK, disconnect behavior | Owner / client developer | Intended liveness semantics | Wire identity |
| T119-C02-04 | Evidence that target `CHALLENGE_MAP_END_REQ` is unrelated to liveness | Body and handler semantics for target 1129 | Owner / vendor | Namespace separation | Liveness mapping |
| T119-C02-05 | `TcpLiveMsgAck` target layout | Field-level layout and whether the target client expects it | Owner / vendor | ACK compatibility | Liveness trigger identity |

No artifact in this table was acquired.

---

## 5. Stop-condition statement

No stop condition was triggered. The dossier did not access protected client code, did not run or probe any process, and did not modify any file outside this report. The local logs are observational only and are explicitly labeled `AVAILABLE_BUT_UNVERIFIED`.
