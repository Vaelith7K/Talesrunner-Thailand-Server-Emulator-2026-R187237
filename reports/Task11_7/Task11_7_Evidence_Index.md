# Task 11.7 — Evidence Index

Status: FINAL. Every entry is either **SOURCE-VERIFIED** (current workspace) or **HISTORICAL** (Qoder export / Task 11.1–11.6). No entry is inferred from name matching.

---

## 1. Current-Source Evidence

| ID | SourcePath:Line | Proves | Class |
|---|---|---|---|
| E-001 | `AgentServer/AgentServer.Network.Connection/ClientConnection.cs:403` | RX opcode read as `ushort` | SOURCE-VERIFIED |
| E-002 | `.../ClientConnection.cs:404` | `wire = num`; no remap | SOURCE-VERIFIED |
| E-003 | `.../ClientConnection.cs:405` | dump receives `wire` and `num` separately | SOURCE-VERIFIED |
| E-004 | `.../ClientConnection.cs:414` | `num >= 8192` sanity reject | SOURCE-VERIFIED |
| E-005 | `.../ClientConnection.cs:422` | pre-login numeric allow-list; includes 1129 not 1761 | SOURCE-VERIFIED |
| E-006 | `.../ClientConnection.cs:444,455` | dispatch on raw `(Opcodes)num` | SOURCE-VERIFIED |
| E-007 | `.../ClientConnection.cs:627–635` | `GET_SERVER_TIME_REQ` handler; `LIVE_MSG` handler refreshes `LastPingTime` | SOURCE-VERIFIED |
| E-008 | `.../ClientConnection.cs:1785` | PAM called with raw `wire` | SOURCE-VERIFIED |
| E-009 | `.../ClientConnection.cs:1789` | LUH called with raw `num` after PAM miss | SOURCE-VERIFIED |
| E-010 | `.../ClientConnection.cs:1803–1813` | LOG_OUT; `RX_1912` handler labeled UDP_STATISTICS | SOURCE-VERIFIED |
| E-011 | `.../ClientConnection.cs:202,217,233,237` | Agent TX path and `EncryptPacket`; opcode read for dump only | SOURCE-VERIFIED |
| E-012 | `.../ClientConnection.cs:320–330` | `PackedLogout` side effects (ACK, DB logout, disconnect) | SOURCE-VERIFIED |
| E-013 | `.../ClientConnection.cs:1545–1553` | `wire == 690` branch | SOURCE-VERIFIED |
| E-014 | `.../ClientConnection.cs:561–562,715,779–780,971,1400,1443–1444,1568,1594,1711` | nine inner protocol dispatch points | SOURCE-VERIFIED |
| E-015 | `AgentServer/AgentServer.Packet/PackedAckMap.cs:22–49` | 24 dictionary entries | SOURCE-VERIFIED |
| E-016 | `.../PackedAckMap.cs:53–69` | 12 integer-count overrides | SOURCE-VERIFIED |
| E-017 | `.../PackedAckMap.cs:74,80,119,156,203,208,214,220,240,251` | 10 prelookup conditions | SOURCE-VERIFIED |
| E-018 | `.../PackedAckMap.cs:257,261` | dictionary lookup and one post-lookup override | SOURCE-VERIFIED |
| E-019 | `AgentServer/AgentServer.Structuring.Opcode/Opcodes.cs:80` | `eServer_LIVE_MSG = 1129` | SOURCE-VERIFIED |
| E-020 | `.../Opcodes.cs:618` | `eServer_UDP_STATISTICS_NOTIFY = 2306` | SOURCE-VERIFIED |
| E-021 | `.../Opcodes.cs:678` | `eServer_RX_1912 = 2045` | SOURCE-VERIFIED |
| E-022 | `RoomServer/RoomServer.Structuring.Opcode/Opcodes.cs:586` | Room mirror of 2306 | SOURCE-VERIFIED |
| E-023 | `AgentServer/AgentServer.Packet.Send/TcpLiveMsgAck.cs:6–12` | class writes `eServer_LIVE_MSG`; zero instantiations | SOURCE-VERIFIED |
| E-024 | `AgentServer/AgentServer/Network/ProtocolDump.cs:23,33,80` | dump directions and `remap` flag | SOURCE-VERIFIED |
| E-025 | `AgentServer/AgentServer/Network/ProtocolDump.cs:49,71,77,80` | numeric gates and 256-byte hex truncation | SOURCE-VERIFIED |
| E-026 | `AgentServer/AgentServer/SocketCheck.cs:17` | timeout uses `LastPingTime` | SOURCE-VERIFIED |
| E-027 | `AgentServer/AgentServer.Structuring/Account.cs:185` | `LastPingTime` property | SOURCE-VERIFIED |
| E-028 | `RoomServer/RoomServer/AgentServer.cs:188,567–570` | eRoom RX dispatch sites | SOURCE-VERIFIED |
| E-029 | `CommunityAgentServer/CommunityAgentServer.Network.C/ClientConnection.cs:130–132,157–159` | Community egress `Compile()` and RX dispatch | SOURCE-VERIFIED |
| E-030 | `LoadBalanceServer/LoadBalanceServer/LoadBalanceHandler.cs:21`; `...Network.Conn/ClientConnection.cs:63–65` | LBS RX offset and TX `Compile()` | SOURCE-VERIFIED |
| E-031 | `RelayServer/RelayServer.Network.Connection/ClientConnection.cs:135–141`; `...Packet/UDPHandle.cs:53,64,73,108` | Relay UDP control path | SOURCE-VERIFIED |
| E-032 | `AgentServer/AgentServer.Packet.RoomServer/AG_TO_RM_TO_User.cs`, `AG_TO_RM_TO_User_ME.cs`, `RM_KickPlayer.cs` | Agent-side envelope types exist | SOURCE-VERIFIED |
| E-033 | `csv/trgame_unpacked_opcode.csv` rows 858, 907, 1770, 1456, 217, 1800, 1004, 780, 2050, 1761, 2306, 1129, 2343, 2345, 2357, 2436, 2440 | R187237 numbering | SOURCE-VERIFIED |
| E-034 | `AgentServer/AgentServer.Packet/LobbyHandle.cs:754–785` | option SET literal and `Remaining != 9` guard | SOURCE-VERIFIED |
| E-035 | `AgentServer/AgentServer.Packet/FirstLoginHandle.cs:111` | select-character DB side effect | SOURCE-VERIFIED |

---

## 2. Historical Evidence (Qoder export)

| ID | Export reference | Claim | Class |
|---|---|---|---|
| H-001 | `md/15555.md` L24063, L26172 | client sends 858 then times out; 363 carries "Login timeout with loginok" | HISTORICAL |
| H-002 | `md/15555.md` L3728, L3745, L3783 | client sends 1761 with 3-byte payload | HISTORICAL |
| H-003 | `md/15555.md` L3754, L3815 | client sends 2306 with 51-byte payload | HISTORICAL |
| H-004 | `md/15555.md` L104545–L104556 | Task 11.6 blocker register and statuses | HISTORICAL |
| H-005 | `md/15555.md` L115735–L116041 | Task 11.7 original prompt (307 lines, three identical copies) | HISTORICAL |
| H-006 | `md/15555.md` L10876 | "UDP stats moved 2045 → 2306 (C->S)" | HISTORICAL |
| H-007 | `md/15555.md` L117720–L117760 | Task 11.7 partial working notes: pre-login gate would drop 217; PAM identity candidates | HISTORICAL |

---

## 3. Verified Counts

| Item | Value | Evidence |
|---|---|---|
| `PackedAckMap` dictionary entries | 24 | E-015 |
| `AckWireIntCount` overrides | 12 | E-016 |
| Prelookup conditions | 10 | E-017 |
| Post-lookup override | 1 | E-018 |
| `TrySendEmptyAck` call sites | 1 | E-008 |
| Identity candidates (legacy REQ == CSV wire) | 5 | E-015 + E-033 |
| Client-facing TCP egress processes | 3 | E-011, E-029, E-030 |
| Agent inner dispatch points | 9 | E-014 |
| Room RX dispatch sites | 2 | E-028 |
| Task 11.7 prompt copies | 3 identical | H-005 |

---

## 4. Not Proven (Explicit)

1. Any body layout for any target wire (B-05).
2. Any inner-namespace target contract (B-04).
3. Room-side envelope or Akka serializer binding (B-03).
4. LBS relay producer (B-06).
5. Community forwarded namespace (B-09).
6. Profile carrier or reload semantics (B-07).
7. Direction of 2306 from source alone (C-01).
8. That `TcpLiveMsgAck` is ever sent (C-03).
9. That any mapping is safe to activate.

---

## 5. Reading-Integrity Note

The Qoder export was read with `[System.IO.File]::ReadAllLines(path, UTF8)`; the file is valid UTF-8 (Thai verified at character level). The Task 11.7 prompt was reproduced from L115735–L116041 and confirmed byte-identical across all three copies by SHA-256. Historical claims in this document are labelled H-* and are not treated as source proof.

---

## 6. Deliverable Map

| ID | File |
|---|---|
| A | `Task11_7_Final_Architecture_Baseline.md` |
| B | `Task11_7_RX_Boundary_Register.csv` |
| C | `Task11_7_TX_Boundary_Register.csv` |
| D | `Task11_7_Blocker_Register.csv` |
| E | `Task11_7_Mapping_Classification_Policy.md` |
| F | `Task11_7_Architecture_Decision_Record.md` |
| G | `Task11_7_Evidence_Index.md` |
