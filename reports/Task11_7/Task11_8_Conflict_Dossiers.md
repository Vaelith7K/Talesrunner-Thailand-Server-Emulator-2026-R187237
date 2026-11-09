# Task 11.8 — Conflict Dossiers (C-01, C-02, C-03, C-04)

- **Status:** EVIDENCE DOSSIERS (read-only). All conflicts remain open. No blocker closed or downgraded.
- **Date:** 2026-11-09
- **Mode:** STRICT READ-ONLY.
- **Rule:** a conflict is not a mapping. Numeric equality, name equality, and `REQ + 1` are not body-compatibility evidence.

---

## C-01 — `2306 eServer_UDP_STATISTICS_NOTIFY` vs functional handler keyed on legacy `2045`

### C-01.1 Evidence layers

| Layer | Evidence | Exact content | Status |
|---|---|---|---|
| Source declaration | `AgentServer/AgentServer.Structuring.Opcode/Opcodes.cs:618` | `eServer_UDP_STATISTICS_NOTIFY = 2306,` | CONFIRMED |
| Source declaration | `RoomServer/RoomServer.Structuring.Opcode/Opcodes.cs:586` | `eServer_UDP_STATISTICS_NOTIFY = 2306,` | CONFIRMED |
| Source references (all `.cs`) | Repository search for `eServer_UDP_STATISTICS_NOTIFY` | Only the two enum declarations above; **no reader, writer, handler, or case** | CONFIRMED |
| Functional handler | `AgentServer/AgentServer.Network.Connection/ClientConnection.cs:1807–1813` | `case Opcodes.eServer_RX_1912:` → if `PackedOptionDumpUtc != DateTime.MinValue` and `(UtcNow - PackedOptionDumpUtc).TotalSeconds <= 2.0`, call `PackedLogout(b, "UDP_STATISTICS")` | CONFIRMED |
| Legacy numeric value | `AgentServer/AgentServer.Structuring.Opcode/Opcodes.cs:678` | `eServer_RX_1912 = 2045,` | CONFIRMED |
| Handler side effects | `ClientConnection.cs:320–330` | `PackedLogout` sends `PackedDisconnectFromServerAck(last)`, runs `HandleLogout` (DB `usp_logout`), sets `bLogin = false`, and calls `Disconnect(1500)` | CONFIRMED |
| Target CSV | `csv/trgame_unpacked_opcode.csv:2259` | `2306,eServer_UDP_STATISTICS_NOTIFY,` | CONFIRMED |
| Target CSV at 2045 | `csv/trgame_unpacked_opcode.csv:2030` | `2045,eServer_STANDBY_PURCHASE_DICISION_ADD_LIST_ACK,b4` | CONFIRMED |
| Capture | Task 11.7 H-003 (`md/15555.md` L3754, L3815) | Client sends `2306` with a 51-byte payload | HISTORICAL |

### C-01.2 Separation of claims

| Question | Answer | Status |
|---|---|---|
| Is `2306` declared as `UDP_STATISTICS_NOTIFY` in source? | Yes, Agent and Room enums. | CONFIRMED |
| Is there a functional handler for `eServer_UDP_STATISTICS_NOTIFY`? | No `.cs` reference beyond the declarations. | CONFIRMED |
| Is the functional UDP-statistics/logout handler keyed on `2306`? | No. It is keyed on `eServer_RX_1912` (`2045`). | CONFIRMED |
| Does the target table call `2045` UDP statistics? | No. CSV says `eServer_STANDBY_PURCHASE_DICISION_ADD_LIST_ACK`. | CONFIRMED |
| Does the capture prove the handler is reachable? | No. A C→S capture of `2306` proves the client emitted it; it does not prove the server dispatched it to the `2045` case. | UNKNOWN |
| Which process/transport owns `2306`? | The CSV is a flat table and does not state process or transport. Agent TCP, Relay UDP, Community, or another boundary are all possible. | UNKNOWN |
| Is `2306` safe to treat as an Agent TCP opcode? | No. It must not be inferred from the flat CSV. | HOLD |

### C-01.3 Why this is a conflict, not a mapping

A mapping `2306 → 2045` would claim that the target client's UDP-statistics notify should execute the legacy `eServer_RX_1912` handler, which forces a packed logout (DB logout + disconnect within 1.5 s). That is an irreversible side effect. Numeric difference alone does not establish the operation, direction, or body. The legacy handler is additionally guarded by `PackedOptionDumpUtc` within 2.0 s, so even a correct numeric route may not fire.

### C-01.4 What the evidence proves / does not prove

Proves:
- Symbol/value mismatch between the source declaration and the functional handler.
- The functional handler is legacy-number-keyed and has forced-logout side effects.
- The target table assigns `2045` to a different operation.

Does not prove:
- The target client's intended operation for `2306`.
- Process/transport or direction.
- Body layout or 51-byte field semantics.
- That the `PackedOptionDumpUtc` guard would be satisfied.

### C-01.5 Status and required next evidence

**Status: CONFLICT (retained).** No status change.

Required next evidence:
1. Target opcode table with explicit process/transport and direction for `2306`.
2. Capture correlation showing whether `2306` is ever answered, and by which process.
3. Body layout for the 51-byte payload.
4. Owner decision on whether the `2045` handler should be retired, re-keyed, or left dormant.
5. Proof of the `PackedOptionDumpUtc` trigger.

No mapping `2306 → 2045` is approved or proposed. The value `2306` is not added to any approved Agent RX boundary.

---

## C-02 — `1129` legacy `eServer_LIVE_MSG` vs target CSV `eServer_CHALLENGE_MAP_END_REQ`; target `1761` `eServer_LIVE_MSG`

### C-02.1 Evidence layers

| Layer | Evidence | Exact content | Status |
|---|---|---|---|
| Legacy value | `AgentServer/AgentServer.Structuring.Opcode/Opcodes.cs:80` | `eServer_LIVE_MSG = 1129,` | CONFIRMED |
| Legacy mirror | `RoomServer/RoomServer.Structuring.Opcode/Opcodes.cs:76` | `eServer_LIVE_MSG = 1129,` | CONFIRMED |
| Target CSV at 1129 | `csv/trgame_unpacked_opcode.csv:1120` | `1129,eServer_CHALLENGE_MAP_END_REQ,` | CONFIRMED |
| Target CSV at 1761 | `csv/trgame_unpacked_opcode.csv:1750` | `1761,eServer_LIVE_MSG,` | CONFIRMED |
| Pre-login whitelist | `ClientConnection.cs:422–426` | Allow-list includes `(ushort)Opcodes.eServer_LIVE_MSG` (= `1129`); does **not** include `1761` | CONFIRMED |
| Handler | `ClientConnection.cs:630–635` | `case Opcodes.eServer_LIVE_MSG:` → if `CurrentAccount != null`, set `LastPingTime = Utility.CurrentTimeMilliseconds()` | CONFIRMED |
| Target enum search | `Opcodes.cs` search for `= 1761` | No legacy enum member equals `1761` | CONFIRMED |
| Capture | Task 11.7 H-002 (`md/15555.md` L3728, L3745, L3783) | Client sends `1761` with a 3-byte payload | HISTORICAL |
| Dead TX packet | `AgentServer/AgentServer.Packet.Send/TcpLiveMsgAck.cs:6–12` | Writes `ns.WriteOP(Opcodes.eServer_LIVE_MSG)`; zero instantiations (C-03) | CONFIRMED |

### C-02.2 Exact reason raw `1761` cannot reach the legacy `1129` handler

There are four independent barriers, each sufficient:

1. **Pre-login gate.** Before login, `:422–426` allows only a fixed numeric list. `1129` is on it; `1761` is not. A pre-login `1761` frame is logged and `return`ed at `:424–425`.
2. **Dispatch cast.** After login, dispatch is `switch ((Opcodes)num)` at `:455`. The switch cases are legacy enum constants. No legacy enum member equals `1761` (verified by search for `= 1761`), so no case can match `1761`.
3. **PAM fallback.** `PackedAckMap.TrySendEmptyAck(this, wire, ...)` at `:1785` looks up `1761` in a dictionary whose keys are legacy REQ values (`PackedAckMap.cs:22–49`). `1761` is not a key (inventory D01–D24). It returns `false`.
4. **LUH fallback.** `LobbyUnhandledHandle.TryHandle(this, num, ...)` at `:1789` switches on the raw value. Repository search finds no `1761` case. It returns `false`.

Result: post-login raw `1761` reaches `ProtocolDump.Unhandled` at `:1796` and is logged as unhandled. `LastPingTime` is **not** refreshed by the live-msg path, which is the B-08 liveness dependency.

### C-02.3 Separation of claims

| Question | Answer | Status |
|---|---|---|
| Does a legacy `LIVE_MSG` handler exist? | Yes, `:630–635`. | CONFIRMED |
| Is the handler absent? | No — it exists. It is **unreachable from the target raw value**. | CONFIRMED |
| Can raw `1761` reach it today? | No, for the four reasons in §C-02.2. | CONFIRMED |
| Is `1761 → 1129` an approved mapping? | No. It is at most a `NAME_MATCHED` candidate with an unreachable handler. | HOLD |
| Does Room's `eServer_LIVE_MSG = 1129` change the Agent analysis? | No. Room is a separate process and does not receive the client TCP frame directly. | CONFIRMED |
| Does the target client depend on liveness refresh? | Very likely, but the timeout value and client behavior are not proven from source. | LIKELY / UNKNOWN |

### C-02.4 What the evidence proves / does not prove

Proves:
- Numeric `1129` is reused for different target operations.
- Raw `1761` cannot reach the legacy handler in current source.
- The pre-login gate would drop `1761` even if a resolver were placed after the gate.

Does not prove:
- That `1761` is the only liveness packet the target client uses.
- The target body layout or 3-byte payload semantics.
- That mapping `1761 → 1129` is safe (side effects are only `LastPingTime`, but the client's expected ACK is unknown; `TcpLiveMsgAck` is dead).
- That `1129` should be removed from the pre-login whitelist.

### C-02.5 Status and required next evidence

**Status: CONFLICT (retained).** No status change.

Required next evidence:
1. Target client capture showing whether `1761` expects an ACK and what body it carries.
2. Target protocol table with direction for `1129` and `1761`.
3. Proof of the client's liveness/timeout behavior.
4. Owner decision on resolver placement relative to the pre-login gate (B-01 §2).
5. A decision on `TcpLiveMsgAck` (C-03) — it cannot currently be cited as LIVE_MSG TX evidence.

No mapping `1761 → 1129` is approved or proposed.

---

## C-03 — `TcpLiveMsgAck` instantiation audit

### C-03.1 Definition and build inclusion

| Item | Evidence | Content | Status |
|---|---|---|---|
| Class definition | `AgentServer/AgentServer.Packet.Send/TcpLiveMsgAck.cs:6–12` | `public sealed class TcpLiveMsgAck : NetPacket`; constructor writes `ns.WriteOP(Opcodes.eServer_LIVE_MSG)` | CONFIRMED |
| Project inclusion | `AgentServer/AgentServer.csproj:548` | `<Compile Include="AgentServer.Packet.Send\TcpLiveMsgAck.cs" />` | CONFIRMED |
| Namespace | `TcpLiveMsgAck.cs:4` | `namespace AgentServer.Packet.Send` | CONFIRMED |

### C-03.2 Repository-wide instantiation search

Search scope: all text files in `D:\TRTH_SERVER_20261028-main` for `TcpLiveMsgAck`, excluding the generated report folder in interpretation.

| Match | Location | Interpretation |
|---|---|---|
| 1 | `AgentServer/AgentServer.csproj:548` | Build inclusion, not instantiation |
| 2 | `AgentServer/AgentServer.Packet.Send/TcpLiveMsgAck.cs:6` | Class declaration |
| 3 | `AgentServer/AgentServer.Packet.Send/TcpLiveMsgAck.cs:8` | Constructor declaration |
| 4–5 | `reports/Task11_7/Task11_7_Final_Architecture_Baseline.md:221, :238` | Historical/current audit statement |
| 6 | `reports/Task11_7/Task11_7_Evidence_Index.md:33` | Historical evidence entry |
| 7 | `reports/Task11_7/Task11_7_Blocker_Register.csv:14` | Historical blocker row |

Result: **zero `new TcpLiveMsgAck(...)` call sites** in inspected source.

### C-03.3 Indirect-creation search

| Mechanism | Search | Result |
|---|---|---|
| Direct construction | `new TcpLiveMsgAck` | No matches |
| Reflection factory | `Activator.CreateInstance`, `Type.GetType`, `Assembly.Load`, `GetTypes()` under `AgentServer/` | Only `LocalCommons.Network` socket-type instantiation (`AsyncListener.cs:82`, `AsyncListener2.cs:82`, `AsyncListenerUDP.cs:30`, `:77`) and an encoding-provider `Type.GetType` (`PacketWriter.cs:575`). None references `TcpLiveMsgAck`. |
| Registration/DI | Text search for `TcpLiveMsgAck` | No registration, container, or factory match |
| Packet registry | No packet-type registry referencing this class | No match |

### C-03.4 Limitations

- Compiled binaries (`bin/`, `packages/`) were **not** decompiled. A reflection lookup by a string not equal to `TcpLiveMsgAck` cannot be fully excluded.
- The search covers `.cs`, `.csproj`, and report text in the workspace; it does not cover external assemblies.
- No build, run, or probe was performed.

### C-03.5 Status and required next evidence

**Status: CONFIRMED (dead code) — retained.** No blocker status change.

Required next evidence (only if someone wants to cite it as LIVE_MSG TX evidence):
1. A source path that constructs or registers `TcpLiveMsgAck`, or
2. A compiled-assembly inspection (separate authorization) proving an indirect creation path, or
3. An owner decision to remove it from evidence use.

The class must not be deleted or modified in Task 11.8.

---

## C-04 — NEW: `690` inner branch and `1182`/`988`/`2045` target-vs-legacy misalignment

This conflict was discovered during Task 11.8 source inspection. It was **not** recorded in the Task 11.7 baseline. It does **not** change any blocker status.

### C-04.1 Evidence

| Item | Evidence | Content | Status |
|---|---|---|---|
| Enclosing case | `ClientConnection.cs:1545` | `case Opcodes.eServer_ARCHIVES_GET_USERINFO_REQ:` | CONFIRMED |
| Inner branch | `ClientConnection.cs:1546–1553` | `if (wire == 690) { CapybaraShopHandle.Handle_UserInfo(...); } else { Archives.Handle_GetUserInfo(...); }` | CONFIRMED |
| Legacy ARCHIVES value | `Opcodes.cs:525` | `eServer_ARCHIVES_GET_USERINFO_REQ = 1182,` | CONFIRMED |
| Legacy ARCHIVES ACK | `Opcodes.cs:526` | `eServer_ARCHIVES_GET_USERINFO_ACK = 1885,` | CONFIRMED |
| Target 690 | `csv/trgame_unpacked_opcode.csv:685` | `690,eServer_TEAM_POINT_GATHERING_RECV_PERSONAL_REWARD_REQ,` | CONFIRMED |
| Target 1182 | `csv/trgame_unpacked_opcode.csv:1173` | `1182,eServer_PRIVATE_PUZZLE2_GET_MYINFO_REQ,` | CONFIRMED |
| Target 988 | `csv/trgame_unpacked_opcode.csv:981` | `988,eServer_ARCHIVES_GET_USERINFO_REQ,` | CONFIRMED |
| Legacy 988 | `Opcodes.cs:446` | `eServer_STORAGE_ITEM_LIST_REQ = 988,` | CONFIRMED |
| Target 2045 | `csv/trgame_unpacked_opcode.csv:2030` | `2045,eServer_STANDBY_PURCHASE_DICISION_ADD_LIST_ACK,b4` | CONFIRMED |
| Legacy 690 | `Opcodes.cs` search `= 690` | No legacy enum member equals `690` | CONFIRMED |
| `wire` identity | `ClientConnection.cs:404` | `wire = num`; no reassignment | CONFIRMED |

### C-04.2 Source control-flow result

- The case at `:1545` is entered only when the dispatch value equals legacy `1182`.
- Inside the case, `wire = num = 1182`.
- `wire == 690` is therefore **always false**.
- `CapybaraShopHandle.Handle_UserInfo` (`:1548`) is unreachable via this branch.
- `Archives.Handle_GetUserInfo` (`:1552`) always runs for the case.

### C-04.3 Target mismatch result

| Target value | Target symbol | What current source does with that raw value | Consequence |
|---:|---|---|---|
| `690` | `eServer_TEAM_POINT_GATHERING_RECV_PERSONAL_REWARD_REQ` | No legacy case equals `690`; PAM has no `690` key; LUH has no `690` case → unhandled | Target team-point gathering is not handled by the `690` inner branch (which is dead) |
| `1182` | `eServer_PRIVATE_PUZZLE2_GET_MYINFO_REQ` | Dispatches to `eServer_ARCHIVES_GET_USERINFO_REQ` case | Wrong handler for target `1182` |
| `988` | `eServer_ARCHIVES_GET_USERINFO_REQ` | Dispatches to legacy `eServer_STORAGE_ITEM_LIST_REQ` (`Opcodes.cs:446`) | Wrong handler for target `988`; archives request is misrouted |
| `2045` | `eServer_STANDBY_PURCHASE_DICISION_ADD_LIST_ACK` | Dispatches to `eServer_RX_1912` (C-01) | Wrong handler / forced-logout risk |

### C-04.4 Status

**Status: CONFLICT (new).** Recorded as `C-04` in the Task 11.8 consistency audit and closeout. It is **additional evidence supporting B-01 and C-01**, not a new blocker and not a status change for B-01/C-01.

### C-04.5 What the evidence proves / does not prove

Proves:
- The `wire == 690` branch is unreachable.
- Legacy `1182` and target `1182` denote different operations.
- Legacy `988` and target `988` denote different operations.
- The current case cannot be correct for both R186632 and R187237 numbering.

Does not prove:
- The intended historical purpose of the `wire == 690` branch.
- The target body layouts for 690, 988, 1182, or 2045.
- Which process/transport carries target `690`.
- That target `988` should be routed to the Archives handler.

### C-04.6 Required next evidence

1. Target table with direction, process, and body signature for `690`, `988`, `1182`, `2045`.
2. Capture evidence for target team-point gathering and archives user-info.
3. Owner decision on whether to split the legacy case into separate target-aware handlers.
4. Explicit statement that no numeric remap `690 → 1182` or `1182 → 988` is approved.

No source was changed to reflect C-04.

---

## Summary

| ID | Conflict | Status after Task 11.8 | Status change? |
|---|---|---|---|
| C-01 | `2306` symbol vs functional handler at legacy `2045` | **CONFLICT** | No |
| C-02 | Legacy `LIVE_MSG 1129` vs target `1129`/`1761` | **CONFLICT** | No |
| C-03 | `TcpLiveMsgAck` never instantiated | **CONFIRMED (dead code)** | No |
| C-04 | `690` dead branch + `1182`/`988`/`2045` target mismatch | **CONFLICT (new)** | New record; no blocker change |

No conflict was resolved. No mapping was promoted. No implementation was performed.
