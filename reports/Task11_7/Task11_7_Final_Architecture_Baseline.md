# Task 11.7 — Final Architecture Baseline & Audit Closeout

- **Status:** FINAL (read-only audit consolidation)
- **Date:** 2026-11-08
- **Target client:** R187237 / 1.3.5.1
- **Server baseline:** R186632
- **Mode:** STRICT READ-ONLY. No source, config, CSV, enum, DB, or runtime change was made by this task.

Evidence classes used throughout:

- **SOURCE-VERIFIED** — read from current workspace source at the cited `SourcePath:Line`.
- **HISTORICAL** — claim from the Qoder export / Task 11.1–11.6, not re-proven here.
- **ARCHITECTURAL DECISION** — design conclusion, not existing behavior.
- **UNKNOWN** — insufficient evidence.
- **CONFLICT** — contradictory evidence retained as a conflict.

---

## 0. Deliverable Location

No report folder convention existed. The project root contains only `AgentServer/`, `RoomServer/`, `CommunityAgentServer/`, `LoadBalanceServer/`, `RelayServer/`, `LocalCommons/`, `csv/`, `md/`, `bin/`, `database/`, `tools/`, `packages/`, `TRServerSetup/`, plus `README.md`, `BUILD.bat`, `TR_SERVER.sln`, `.gitignore`.

Decision: create **`reports/Task11_7/`** as the report folder for A–G. Justification: no prior report directory or artifact existed to follow; creating one dedicated folder avoids scattering artifacts into source trees. No existing file was overwritten.

---

## 1. Executive Summary

| Decision | Result |
|---|---|
| **Audit Closure** | **ACHIEVED (conditional)** — boundaries registered, blockers retained, no claim exceeds evidence |
| **Implementation Readiness** | **NOT ACHIEVED** — B-03/B-04/B-05/B-06/B-09 remain UNKNOWN; no body contract; no test/rollback/isolation plan |
| **Task 12** | **NOT APPROVED** |
| **Approved runtime mappings** | **0** |
| **Mappings above NAME_MATCHED** | **0** |

Key structural facts established by this baseline:

1. The current server has **no RX resolver**. Dispatch is `switch ((Opcodes)num)` on the **raw** wire value (`ClientConnection.cs:403,404,455`). The pipeline `rawWire → sanity → RX resolve → logical whitelist → dispatch` is a **proposed architecture**, not current behavior.
2. Client-facing TCP **egress is not one boundary**. Three separate processes emit client-facing TCP: **Agent**, **Community**, **LoadBalance**. Relay UDP is an adjacent, different transport.
3. The Agent↔Room envelope is only **partially** source-visible: Agent-side `AG_TO_RM_TO_User`, `AG_TO_RM_TO_User_ME`, `RM_KickPlayer` exist; Room-side counterparts were not located in this pass (B-03).
4. `PackedAckMap` holds **24 dictionary entries**, **10 prelookup conditions**, **12 ACK integer-count overrides**, **1 post-lookup ACK override**, **1 call site**.
5. `LIVE_MSG` handler exists but is **unreachable from R187237 raw 1761** (C-02).
6. `UDP_STATISTICS_NOTIFY 2306` has **no functional reader or writer**; the functional handler is keyed on **2045** (C-01).

---

## 2. Current Source Architecture vs Proposed Target Architecture

| Aspect | Current source (SOURCE-VERIFIED) | Proposed target (ARCHITECTURAL DECISION) |
|---|---|---|
| RX entry | `num = ReadLEUInt16()` then `wire = num`; both are the same raw value (`ClientConnection.cs:403–404`) | `rawWire` retained immutable; resolver produces `logicalOpcode` |
| RX sanity | `num >= 8192` reject (`:414`) | unchanged |
| RX whitelist | numeric raw-value allow-list (`:422`) | logical whitelist after resolve |
| RX dispatch | `switch ((Opcodes)num)` (`:444`, `:455`) | dispatch on `logicalOpcode` |
| RX fallback | `PackedAckMap.TrySendEmptyAck(this, wire, …)` then `LobbyUnhandledHandle.TryHandle(this, num, …)` (`:1785`, `:1789`) | defined-domain PAM/LUH inputs |
| TX egress | per-process; Agent encrypts at `EncryptPacket` (`:233`), Community/LBS `Compile()` | per-boundary transformation, no single universal point |
| Profile | no per-connection protocol profile field found | profile carrier + immutable snapshot + reload semantics |

**Rule:** no proposed stage in this document may be described as existing source behavior.

---

## 3. RX Architecture Baseline

### 3.1 Agent Outer eServer

Boundary **RX-01**. Source: `AgentServer/AgentServer.Network.Connection/ClientConnection.cs:403–455`, fallback `:1784–1792`.

Verified order in current source:

1. raw read `:403`
2. raw copy `:404`
3. protocol dump `:405`
4. sanity `:414`
5. sequence check `:427–442`
6. `switch ((Opcodes)num)` `:444` (near-empty pre-switch) and `:455` (main)
7. `default:` → PAM `:1785` → LUH `:1789`

The dump distinguishes `wire` and `server` (`ProtocolDump.cs:23–35`) and marks `remap` when they differ (`:80`), but no remap is performed anywhere before dispatch.

### 3.2 Agent Inner Protocols (9)

All inner opcodes are read **after** the outer eServer opcode has selected the namespace. Inner values are **not** remapped in current source.

| Boundary | Protocol | SourcePath:Line | Read type |
|---|---|---|---|
| RX-07 | eCommunityProtocol | `ClientConnection.cs:561–562` | Int16 |
| RX-08 | eMyRoomProtocol | `ClientConnection.cs:715` | Int16 |
| RX-09 | FarmProtocol | `ClientConnection.cs:779–780` | Int16 |
| RX-10 | eShuProtocol | `ClientConnection.cs:971` | byte (`b3`) |
| RX-11 | ePartyProtocol | `ClientConnection.cs:1400` | byte (`b2`) |
| RX-12 | eGuildProtocol | `ClientConnection.cs:1443–1444` | Int16 |
| RX-13 | eTalesMarbleProtocol | `ClientConnection.cs:1568` | Int32 |
| RX-14 | eThankOfferingProtocol | `ClientConnection.cs:1594` | Int16 |
| RX-15 | GuildPlantProtocol | `ClientConnection.cs:1711` | Int16 |

Target contract for every inner namespace: **UNKNOWN** (B-04). No target inner wire table exists in the CSV.

### 3.3 Room eRoom

| Boundary | Source | Note |
|---|---|---|
| RX-16 | `RoomServer/RoomServer/AgentServer.cs:188` `switch ((RoomOpcodes)num)` | main room RX |
| RX-17 | `RoomServer/RoomServer/AgentServer.cs:567–570` `RoomAgentProtocol_WRAP_ROOM_REQ` → `switch ((RoomOpcodes)reader.ReadLEInt16())` | wrapped room RX |

The Agent outer resolver does **not** cover eRoom (ARCHITECTURAL DECISION supported by the separate dispatch sites).

### 3.4 Community and LoadBalance

| Boundary | Source | Note |
|---|---|---|
| RX-18 | `CommunityAgentServer/CommunityAgentServer.Network.C/ClientConnection.cs:157–159` `ReadLEInt16()` → `switch ((eCommunityAgentOpcode)num)` | separate process, own framing |
| RX-19 | `LoadBalanceServer/LoadBalanceServer/LoadBalanceHandler.cs:21` `ReadLEUInt16() - 2` | separate process, own offset |

Agent offsets must not be reused for these processes.

### 3.5 UDP and Unknown-Direction

| Boundary | Source | Status |
|---|---|---|
| RX-20 | `RelayServer/RelayServer.Network.Connection/ClientConnection.cs:135–141` (`eUDPProtocol_PING_REQ`, `FOR_CONNECT_CONFIRM_REQ/ACK`) | UDP, separate transport, out of Agent TCP scope |
| RX-21 | `2306 eServer_UDP_STATISTICS_NOTIFY` | **UNKNOWN-DIRECTION / CONFLICT (C-01)** |

`2306` is **not** in the approved Agent RX boundary list.

---

## 4. TX Architecture Baseline

### 4.1 Verified client-facing egress

| Boundary | Process | Transport | Source | Framing/encryption |
|---|---|---|---|---|
| TX-01 | AgentServer | TCP | `ClientConnection.cs:202` → `:217` → `EncryptPacket :233` | encrypt at `:233`, opcode read for dump at `:237` |
| TX-02 | CommunityAgentServer | TCP | `ClientConnection.cs:130–132` `packet.Compile()` | level-3 framing via `Compile()` |
| TX-03 | LoadBalanceServer | TCP | `ClientConnection.cs:63–65` `packet.Compile()` → `Tcp.Write` | `Compile()` |
| TX-04 | RelayServer | UDP | `UDPHandle.cs:53,64,73,108` | UDP session-first framing |

### 4.2 Correction to the "7 TX boundaries" claim

Task 11.6's seven items were **topics to examine**, not seven independently defined egress boundaries. Verified result:

- **3 client-facing TCP egress processes** (Agent, Community, LoadBalance).
- **1 adjacent UDP egress** (Relay), different transport.
- **Producer patterns** — cached packet (TX-05, UNKNOWN) and dynamic ACK / literal opcode (TX-06) — are not separate processes and must not be counted as egress boundaries.

### 4.3 Per-boundary obligations

| Boundary | Producer | Namespace | Logical opcode availability | Profile availability | Shared buffer risk | Safe transformation point |
|---|---|---|---|---|---|---|
| TX-01 | Agent handlers + Room-origin forwarded packets | eServer; eRoom via wrapper | legacy enum value at write time | UNKNOWN (no profile field found) | UNKNOWN | inside `SendAsync` before `EncryptPacket` |
| TX-02 | Community handlers | eCommunityAgentOpcode | local enum | UNKNOWN | UNKNOWN | before `Compile()` |
| TX-03 | LBS handlers | LBS local | local enum / raw | UNKNOWN | UNKNOWN | before `Compile()` |
| TX-04 | Relay handlers | eRelayServer / eUDPProtocol | local enum | N/A | UNKNOWN | before UDP send |
| TX-05 | cached/static packet | UNKNOWN | UNKNOWN | UNKNOWN | **HIGH** (shared instance risk) | must copy before mutate |
| TX-06 | `PackedAckMap` stub, literal writes | eServer | ack wire known | N/A | low | at construction |

**Do not assume one universal TX transformation point.**

---

## 5. Envelope and Metadata Contract

| Item | Status | Evidence |
|---|---|---|
| `NetPacket` | SOURCE-VERIFIED | Agent send path `ClientConnection.cs:202` |
| `NP_Byte` | HISTORICAL | Task 11.5/11.6 |
| `RM_Packet` | **UNKNOWN** | compiled-only dependency (NetMsg.dll), no source |
| `AG_TO_RM_TO_User` | SOURCE-VERIFIED (Agent side) | `AgentServer/AgentServer.Packet.RoomServer/AG_TO_RM_TO_User.cs` |
| `AG_TO_RM_TO_User_ME` | SOURCE-VERIFIED (Agent side) | `.../AG_TO_RM_TO_User_ME.cs` |
| `RM_KickPlayer` | SOURCE-VERIFIED (Agent side) | `.../RM_KickPlayer.cs` |
| Room-side counterparts | **UNKNOWN / PARTIAL** | not located in this pass |
| `ServerStatus / ToRoomServer` | HISTORICAL | Task 11.6 |
| LoadBalance fan-out | HISTORICAL | Task 11.6 |
| Akka remote serialization | **UNKNOWN** | no serializer config in repo |
| `NetMsg.dll` | **UNKNOWN** | compiled-only |

Metadata split:

1. Addable in source: wrapper fields in `AG_TO_RM_TO_*`.
2. Lost when converted to `byte[]`: type identity, namespace, producer.
3. Must cross process: user identity, room identity, origin namespace.
4. Must live in `RM_Packet` (compiled): **UNKNOWN**.
5. Unknown due to missing Akka config/DLL source: serializer binding, per-recipient copy.

No custom type may be claimed Akka-serializable without evidence.

---

## 6. Blocker Reconciliation

Full detail in `Task11_7_Blocker_Register.csv`.

- **B-01 … B-10: retained unchanged.**
- **C-01 … C-03: recorded separately.**
- No blocker was downgraded or closed in this task.

---

## 7. Mapping Classification

Full policy in `Task11_7_Mapping_Classification_Policy.md`.

Current state: every candidate pair is at most **NAME_MATCHED**. Zero `ROUTING_VERIFIED`, zero `BODY_VERIFIED`, zero `OFFLINE_TESTED`, zero `APPROVED_FOR_RUNTIME`.

---

## 8. Architecture Decision Record

Full ADR in `Task11_7_Architecture_Decision_Record.md` (12 questions).

---

## 9. Conflict Register

| ID | Conflict | Current status |
|---|---|---|
| C-01 | `2306 eServer_UDP_STATISTICS_NOTIFY` — symbol at 2306 vs functional handler at legacy 2045 (`ClientConnection.cs:1807–1813`) | **CONFLICT** |
| C-02 | Numeric `1129` — legacy `eServer_LIVE_MSG` vs R187237 CSV `eServer_CHALLENGE_MAP_END_REQ` | **CONFLICT** |
| C-03 | `TcpLiveMsgAck` exists but has no instantiation sites | **CONFIRMED dead code** |
| H-01 | `363` captured error-report vs `eServer_KICK_PLAYER_REQ` | CONFLICT (historical) |
| H-02 | `970` legacy `PackedRoomWrap` vs R187237 `QUEST_REMOVE_REQ`; `1211` legacy `RoomControl` vs R187237 `FARM_ACK` | CONFLICT (historical) |
| H-03 | `377` trailing `b1×8` (CSV) vs observed 2×int32 | CONFLICT (historical) |
| H-04 | `672` result 58 vs class constant `0x4C` = 76 | CONFLICT (historical) |

---

## 10. Mandatory Corrections Carried In

### 10.1 LIVE_MSG

- R187237 client wire **1761**; legacy `eServer_LIVE_MSG` = **1129** (`Opcodes.cs:80`).
- The legacy handler `ClientConnection.cs:630–635` **exists** and refreshes `LastPingTime` for logical 1129.
- Raw 1761 cannot reach it: dispatch is on raw `num` (`:455`).
- Pre-login raw 1761 fails the legacy whitelist (`:422`, which lists 1129, not 1761).
- Post-login raw 1761 reaches PAM/LUH fallback (`:1785`, `:1789`).
- `TcpLiveMsgAck` has **zero instantiation sites**.

Do **not** describe the handler as absent. It is **unreachable from the target client's raw value**.

### 10.2 UDP_STATISTICS_NOTIFY

- CSV 2306 = `eServer_UDP_STATISTICS_NOTIFY`.
- Legacy declarations exist in Agent (`Opcodes.cs:618`) and Room (`RoomServer\...\Opcodes.cs:586`).
- No functional reader or writer found.
- The handler `ClientConnection.cs:1807–1813` is keyed on legacy **2045** (`eServer_RX_1912`, `Opcodes.cs:678`), not 2306.
- Capture indicates C→S, but source dispatch does not prove an RX mapping.

### 10.3 PackedAckMap Count (verified)

- Dictionary entries: **24** (`PackedAckMap.cs:24–48`).
- Prelookup conditions: **10** (`:74, :80, :119, :156, :203, :208, :214, :220, :240, :251`).
- ACK integer-count overrides: **12** (`:55–69`).
- Post-lookup ACK override: **1** (`:261`, `ENTRY_SYSTEM_SHOP_SCHEDULE_NOTIFY`).
- Call sites: **1** (`ClientConnection.cs:1785`).
- Identity candidates (legacy REQ value == CSV wire): **5** — `CUSTOM_RANDOMBOX_DATA` 2343, `CUSTOM_RANDOMBOX_USERDATA` 2345, `CUSTOM_PACKAGE_DATA` 2357, `SELECT_SHOP_TRADE_INFO` 2436, `SELECT_SHOP_USER_INFO` 2440. All five are REQ-only identity candidates. Their ACK values are REQ+1 in both builds (2344, 2346, 2358, 2437, 2441), but ACK = REQ + 1 is a numbering convention, not independent identity evidence; identity classification applies to the REQ leg only. Numeric identity is CONFIRMED; mapping classification remains NAME_MATCHED / ExplicitIdentity candidate only; routing/body compatibility remains UNKNOWN.
- 2436 caveat: its functional `LobbyUnhandledHandle` case (`LobbyUnhandledHandle.cs:101`) is shadowed by the earlier `PackedAckMap` hit (`PackedAckMap.cs:257`) and is therefore not evidence of functional routing.

Resolution of the 10-vs-11 historical discrepancy: **10 prelookup conditions**. The "11th" count included the post-lookup override at `:261` or the `TryGetValue` lookup itself; neither is a prelookup condition.

---

## 11. Task 11 Closeout Decision

**Audit Closure: ACHIEVED (conditional).** Scope covered; boundaries and architecture recorded; blockers and unknowns registered; no claim exceeds evidence. Condition: the C-01/C-02 conflicts are registered, not resolved.

**Implementation Readiness: NOT ACHIEVED.** Missing: body contracts (B-05), inner target contracts (B-04), Room→Agent envelope/serializer (B-03), LBS producer (B-06), Community namespace (B-09), test/rollback/isolation plan.

**Task 12: NOT APPROVED.** Task 11 may be described as complete **only** in the Audit Closure sense, never as "ready to implement".

---

## 12. Deliverable Index

| ID | File |
|---|---|
| A | `Task11_7_Final_Architecture_Baseline.md` |
| B | `Task11_7_RX_Boundary_Register.csv` |
| C | `Task11_7_TX_Boundary_Register.csv` |
| D | `Task11_7_Blocker_Register.csv` |
| E | `Task11_7_Mapping_Classification_Policy.md` |
| F | `Task11_7_Architecture_Decision_Record.md` |
| G | `Task11_7_Evidence_Index.md` |
