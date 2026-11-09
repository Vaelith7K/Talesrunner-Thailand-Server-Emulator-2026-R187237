# Task 11.8 — B-06 Relay / LBS Scope Audit

- **Status:** EVIDENCE DOSSIER (read-only). B-06 remains **UNKNOWN**; no closure.
- **Date:** 2026-11-09
- **Mode:** STRICT READ-ONLY. No process was started, probed, or connected.
- **Note:** B-06's historical label "LBS relay producer" does not match the inspected source. The finding is recorded as a **scope/wording correction**, not a blocker closure.

---

## 1. Process / transport table

| Process | Entry point | Producer | Consumer | Transport | Packet class | Opcode namespace | Game payload or control-only | Evidence |
|---|---|---|---|---|---|---|---|---|
| **LoadBalanceServer (LBS) — client TCP** | `LoadBalanceServer/LoadBalanceServer/Program.cs:20` `Main` | Client hash-check request | `ClientConnection.HandleReceived` `:73–93` → `CommonHandle.Handle_0x01` `:10–26` | TCP | `HashCheckOK` / `HashCheckFail` via `packet.Compile()` | `LBSOpcodes.HASH_CHECK_REQ` (`:77`); local namespace | **Control-only** (hash/anti-cheat); no game payload | `LoadBalanceServer/...Network.Conn/ClientConnection.cs:73–93`; `...Packet/CommonHandle.cs:10–26` |
| **LBS — Agent control actor** | `LoadBalanceServer/LoadBalanceServer/AgentServer.cs:9` | Agent registrations, account-check requests/responses, reload, capsule updates, byte[] broadcasts | Fan-out to registered `_agentClients` | Akka remote (TCP) | `NetMsg.LBS` message types plus raw `byte[]` | `NetMsg.LBS`; byte[] has **no namespace** | **Control + opaque fan-out**; no client-facing game relay | `AgentServer.cs:15–48, :63–69, :84–93` |
| **RelayServer — client UDP** | `RelayServer/RelayServer/Program.cs:24` `Main`; `RawUdpHost.Start(Conf.RelayPort)` `:64` | Client UDP registration/ping/confirm/P2P wrap | `Handler` (`Handler.cs:13–24`) → `ClientConnection.HandleReceived` (`:19`) → `Dispatch` (`:122–140`) | UDP | `NetPacket` subclasses (`Connect_04FF5604`, `Connect_04FF5A04`, `Connect_Confirm`, `Connect_04FF5804`) | `RelayServer.Structuring.Opcode.Opcodes` (`eRelayServer_*`, `eUDPProtocol_*`) | **Control + opaque P2P relay**; not `eServer` game dispatch | `RelayServer/RelayServer.Network.Connection/ClientConnection.cs:19–140`; `...Packet/UDPHandle.cs:15–128` |
| **RelayServer — Agent control** | `RelayServer/RelayServer/Program.cs:77` `InstallAgentServer` | `AgentConnection` constructor sends `Net_RegisterRelayServer` (`AgentConnection.cs:12–18`) | `AgentServerHandle.Handle_RelayRegisterResult` (`:13–28`) | TCP | `Net_RegisterRelayServer`; `eRelayAgentProtocol` byte enum | `eRelayAgentProtocol` (`REGISTER_RESULT=0`, `REMOVE_CLIENT=2`) | **Control-only**; connection is **not established** by current `Main` | `Program.cs:60–74` (no call to `InstallAgentServer`); `:77–95`; `AgentConnection.cs:12–18`; `AgentServerHandle.cs:13–28` |
| **AgentServer — relay advertisement** | `AgentServer/AgentServer/Form1.cs:618–645` | `Conf.RelayAdvertiseIP` / `Conf.RelayPort` | `LoginUserInfo.WriteRelaySockaddr` (`:149–160`) | TCP (inside `LOGIN_OK`) | `LoginUserInfo` (`NetPacket`) | `eServer` outer | **Control/metadata**; advertises relay endpoint | `LoginUserInfo.cs:149–160`; `Conf.cs:20,26,28–...`; `Form1.cs:618–625, :645` |
| **AgentServer — Agent↔Room / Agent↔LBS byte[]** | `AgentServer/AgentServer/RoomServer.cs:66–71`; `AgentServer/AgentServer/LBServer.cs:100–103` | Room / LBS | Agent actor | Akka remote (TCP) | raw `byte[]` | **None carried** | **Control/envelope**; namespace lost | `RoomServer.cs:66–71`; `LBServer.cs:100–103` |

---

## 2. Answers to the five required questions

### 2.1 What does LBS demonstrably handle?

**Client-facing TCP (CONFIRMED):**
- `ClientConnection.HandleReceived` reads a frame, then checks `packetReader.ReadLEInt16() == (short)LBSOpcodes.HASH_CHECK_REQ` (`LoadBalanceServer.Network.Conn/ClientConnection.cs:77`).
- If matched, `CommonHandle.Handle_0x01` reads a hash string and sends `HashCheckOK` or `HashCheckFail` (`CommonHandle.cs:10–26`).
- Any other opcode is logged and `DDOS_Filter` is applied (`ClientConnection.cs:82–92`).
- Therefore LBS client TCP handles **hash-check only**. It does not parse or relay `eServer` game packets.

**Agent-facing control (CONFIRMED):**
- The LBS `AgentServer` actor receives `AgentToLBSRequest`, `AccountCheckRequest`, `AccountCheckResponse`, `ReloadSetting`, `CapsuleMachineItemUpdate`, `HuMongPickBoardUpdate`, `SetServerReady`, `CanShopOperation`, `ReloadHash`, `OnlineUserUpdate`, `WaitLoginUserInfo`, `DelWaitLoginUserInfo`, and `byte[]` (`AgentServer.cs:15–120`).
- `byte[]` is fanned out to every registered Agent (`AgentServer.cs:63–69`).
- This is **Agent↔LBS control and broadcast**, not client game-packet relay. The `byte[]` carries no namespace.

### 2.2 What does RelayServer demonstrably handle?

**Client UDP (CONFIRMED):**
- `RawUdpHost.Start(Conf.RelayPort)` binds the UDP socket (`Program.cs:64`).
- `Handler` receives `Udp.Received`, copies the datagram, and calls `ClientConnection.HandleReceived(array, x.Sender)` (`Handler.cs:13–24`).
- `Dispatch` handles:
  - `eRelayServer_REGIST_REQ` (21) → `UDPHandle.Handle_FirstConnect` (`:15–55`) — creates an `AccountInfo` keyed by session.
  - `eRelayServer_LIVE_MSG_REQ` (25) → `UDPHandle.Handle_Ping` (`:77–110`) — updates `LastPingTime`, sends `eRelayServer_LIVE_MSG_ACK` (26).
  - `eRelayServer_P2P_WRAP_REQ` (23) → `UDPHandle.Handle_ConnectUser_04FF5804` (`:112–128`) — reads `key`, `length`, `byte[]`, and forwards an **opaque payload** to the peer's `remoteIpEndPoint`.
  - `eUDPProtocol_PING_REQ` (28), `eUDPProtocol_FOR_CONNECT_CONFIRM_REQ/ACK` (38/39) (`:57–75`).
- Relay is a **client↔client UDP relay** for opaque payloads. It does not interpret `eServer`, `eRoom`, or any game namespace.

**Agent control (PARTIAL / NOT WIRED):**
- `InstallAgentServer()` is defined at `Program.cs:77–95` and would create an `AgentConnection` to `Conf.ServerIP:Conf.AgentPort2`.
- `Main` (`Program.cs:44–75`) calls `Boot()`, creates the actor system, starts `RawUdpHost`, creates `RelayServer`, and optionally `SocketCheck`. It **never calls `InstallAgentServer()`**.
- Therefore the Agent↔Relay TCP control connection is **not established by current `Main`**. `NET_RelayRegistrationResult` exists (`AgentServer/AgentServer.Packet.RelayServer/NET_RelayRegistrationResult.cs:5–13`) but no sender was found.

### 2.3 Where is relay information advertised to the client?

- `AgentServer/AgentServer.Packet.Send/LoginUserInfo.cs:146` calls `WriteRelaySockaddr(ns)` at the end of the `LOGIN_OK` body construction.
- `WriteRelaySockaddr` (`:149–160`) writes:
  - `short 2` (address family marker),
  - port as `Enumerable.Reverse(BitConverter.GetBytes((short)Conf.RelayPort))`,
  - 4 IPv4 bytes from `Conf.GetRelayAdvertiseIP()`,
  - 8 zero bytes.
- Configuration is loaded at `AgentServer/AgentServer/Form1.cs:618–625` (`RelayAdvertiseIP`, `RelayServerPort`) and logged at `:645`.
- `Conf.GetRelayAdvertiseIP()` (`Conf.cs:28–...`) validates an IPv4 literal and falls back to a local address.
- **This is the only relay advertisement found in source.** It advertises the RelayServer UDP endpoint, not the LBS endpoint.

### 2.4 Is there evidence of game-packet relaying?

| Interpretation | Evidence | Verdict |
|---|---|---|
| RelayServer forwards opaque UDP payloads between clients | `UDPHandle.cs:112–128` reads a length-prefixed byte array and sends it to the peer | **CONFIRMED opaque relay** |
| RelayServer parses `eServer`/`eRoom` game opcodes | `Dispatch` switches only on `eRelayServer_*` / `eUDPProtocol_*` (`ClientConnection.cs:122–140`) | **No evidence** |
| LBS relays client game packets | LBS client path handles hash-check only (`ClientConnection.cs:73–93`); LBS byte[] fan-out is Agent→Agent (`AgentServer.cs:63–69`) | **No evidence** |
| Agent forwards Room bytes to clients | `AgentServer/RoomServer.cs:66–71` receives `byte[]` and calls `HandlePacket` (Agent-side `RMProtocol` dispatch, seven cases at `:79–102`) | **CONFIRMED Room→Agent forwarding exists**, but namespace is compiled `RMProtocol` and the client-facing shape is unproven (B-03) |
| A game-packet producer exists in LBS | No handler produces game packets; only hash ACKs and Agent control fan-out | **No evidence** |

Conclusion: the only demonstrated "relay" of game payload is **RelayServer UDP P2P wrap**, which is opaque and client↔client. No server-side game-packet producer was found in LBS.

### 2.5 Is TX-03 correctly scoped to LBS, RelayServer, Agent, or UNKNOWN?

- Task 11.7 defines **TX-03 = LoadBalanceServer TCP egress** and **TX-04 = RelayServer UDP egress** (`Task11_7_TX_Boundary_Register.csv` rows TX-03, TX-04).
- The inspected LBS TCP egress is `ClientConnection.SendAsync(NetPacket)` → `packet.Compile()` → `Tcp.Write` (`LoadBalanceServer.Network.Conn/ClientConnection.cs:63–65`). It is used by `CommonHandle` for `HashCheckOK`/`HashCheckFail`.
- Therefore TX-03 is **correctly scoped to LoadBalanceServer TCP**, but its **only proven producer is hash-check control**, not a game-packet relay.
- TX-04 is **correctly scoped to RelayServer UDP**.
- The B-06 label "LBS relay producer" is **mis-scoped**: LBS is a hash-check and Agent-control hub; RelayServer is the UDP relay. The blocker should be read as "Relay/LBS producer and namespace provenance", and it remains **UNKNOWN**.

---

## 3. Agent↔Relay handoff analysis

| Item | Evidence | Status |
|---|---|---|
| Agent listens on `AgentPort` | `AgentServer/AgentServer/Form1.cs:540–541` creates `AgentServer` actor on `Conf.AgentPort` | CONFIRMED |
| Agent reads `AgentPort2` | `Form1.cs:623` | CONFIRMED |
| Relay reads `AgentServerTCPPort2` | `RelayServer/RelayServer/Program.cs:104` | CONFIRMED |
| Relay would connect to Agent on `AgentPort2` | `Program.cs:82–94` | CONFIRMED (definition) |
| `InstallAgentServer` is called from `Main` | No call in `Program.cs:44–75`; only definition at `:77` and internal `:94` | **CONFIRMED absent** |
| Agent accepts a Relay registration connection | No listener or handler for `NET_RelayRegistrationResult` sending was found | **UNKNOWN / absent** |
| Relay removes clients on Agent request | `AgentServerHandle.Handle_RemoveClient` (`:30–40`) exists, but the control connection is not established | **UNKNOWN** |

Result: the Agent↔Relay control handoff is **defined but not wired** in current `Main`. Do not claim it is active.

---

## 4. Agent relay advertisement details

- `Conf.RelayAdvertiseIP` (`AgentServer/AgentServer/Conf.cs:20`) is documented as the IP written into `LOGIN_OK` relay sockaddr.
- `Conf.RelayPort` (`:26`).
- `Conf.GetRelayAdvertiseIP()` (`:28–...`) validates `IPAddress.TryParse` and `AddressFamily.InterNetwork`.
- `Form1.cs:618–620` reads `RelayAdvertiseIP`; `:624` reads `RelayServerPort`.
- `LoginUserInfo.cs:149–160` writes family marker, reversed port, 4 IP bytes, 8 zero bytes.
- This proves **advertisement**, not that the client connects, not that Relay accepts, and not that any game packet flows.

---

## 5. What is proven / not proven

Proven:
- LBS client TCP handles hash-check only.
- LBS Agent actor fans out control messages and opaque `byte[]` to Agents.
- RelayServer handles UDP registration, ping/ACK, confirm, and opaque P2P wrap.
- Relay's Agent control connection is not established by `Main`.
- Agent advertises a relay UDP endpoint in `LOGIN_OK`.
- No LBS game-packet producer was found.

Not proven:
- Any game-packet relay through LBS.
- The provenance/namespace of LBS `byte[]` fan-out.
- Whether the client actually connects to the advertised relay.
- Any Agent↔Relay control handoff at runtime.
- Any client-facing game payload shape through Relay.
- Whether `TX-03` ever emits anything other than hash-check ACKs.

---

## 6. B-06 status and required next evidence

**Status: UNKNOWN (retained).** No closure.

Required next evidence:
1. An authoritative statement of what "relay" means in the target architecture (client↔client UDP, Agent↔Relay control, or LBS fan-out).
2. The producer and namespace of every `byte[]` sent to LBS (`LBServer.cs:102`) and fanned out (`LBS AgentServer.cs:63–69`).
3. Proof of whether `InstallAgentServer()` is invoked by any entry point other than `Main` (none found).
4. A capture or protocol table showing whether the target client uses the advertised relay endpoint.
5. Confirmation that TX-03 is control-only or that a game producer exists.

Until then, B-06 is **HOLD**, and no relay path may be described as a proven game-packet boundary.
