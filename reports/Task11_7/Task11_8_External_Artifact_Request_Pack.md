# Task 11.8 — External Artifact Request Pack

- **Status:** EVIDENCE REQUEST PLAN (read-only). No artifact was acquired.
- **Date:** 2026-11-09
- **Mode:** STRICT READ-ONLY. No download, decompilation, live capture, client modification, or EAC/XIGNCODE/Wellbia interaction was performed.
- **Rule:** each request states why it is needed, the exact questions it must answer, the minimum acceptable evidence, what it cannot prove, authorization status, workspace availability, and whether acquisition is possible now.

Authorization column values:
- **OWNER** — requires project-owner approval.
- **CAPTURE** — requires an authorized capture session with a test client.
- **VENDOR** — requires the upstream/vendor or binary owner.
- **NONE-YET** — not obtainable under the current read-only mandate.

---

## 1. B-03 — NetMsg / Akka envelope and serializer

### 1.1 `NetMsg.Room` contract

| Field | Content |
|---|---|
| Artifact requested | Source or authoritative type contract for `NetMsg.Room` |
| Why required | `RMProtocol`, `RM_Packet`, `AgentConnectRequest`, `AG_TO_RM_TO_User`, `AG_TO_RM_TO_User_OnlyMe`, and `RM_KickPlayer_REQ` are referenced from `using NetMsg.Room;` in `AgentServer/AgentServer/RoomServer.cs:12` and `RoomServer/RoomServer/AgentServer.cs:9`. The type definitions are not in the workspace. |
| Exact questions | 1. What fields does `RM_Packet` carry (`Session`, `data`, type/namespace, producer)? 2. What numeric values are `RMProtocol` members? 3. Are `AG_TO_RM_TO_User`/`AG_TO_RM_TO_User_OnlyMe` enums or classes? 4. Does `RM_Packet` carry a namespace or profile field? |
| Minimum acceptable evidence | A type dump or source excerpt showing member names, numeric values, field types, and serialization attributes. |
| What it cannot prove | Client body layout for `eRoom` opcodes (B-05); runtime routing. |
| Authorization | **OWNER** or **VENDOR** (compiled dependency). |
| Exists in workspace | Compiled only: `bin/NetMsg.dll`, `bin/bin/NetMsg.dll`, `packages/NetMsg.dll`. No source (`namespace NetMsg` search returns no `.cs`). |
| Acquisition possible now | **No** — decompilation or vendor source is outside the read-only mandate. |

### 1.2 `RMProtocol` and `RM_Packet`

| Field | Content |
|---|---|
| Artifact requested | Enum/value table for `RMProtocol`; definition of `RM_Packet` |
| Why required | Agent-side `RoomServer.HandlePacket` switches on `(RMProtocol)num` with seven cases (`AgentServer/AgentServer/RoomServer.cs:79–102`); Room-side `HandlePacket` switches on `(RMProtocol)num` (`RoomServer/RoomServer/AgentServer.cs:86–...`). Without the enum values, the envelope opcodes cannot be reconciled. |
| Exact questions | 1. Numeric value of `RM_CreateRoom_ACK`, `RM_StartGame_REQ`, `RM_ChangeMap_REQ`, `RM_ChangeSetting_REQ`, `RM_AddPublicFarmList_REQ`, `RM_UpdateFarmFishingReward_ACK`, `RM_UpdateTeamInfo`, `AG_TO_RM_TO_User`, `AG_TO_RM_TO_User_OnlyMe`, `RM_KickPlayer_REQ`. 2. Is `RM_Packet` a class with `Session`/`data`? 3. Is any member value shared with `eRoom`? |
| Minimum acceptable evidence | A value table with names and integers, plus the `RM_Packet` field list. |
| What it cannot prove | That Room and Agent use the same compiled version at runtime. |
| Authorization | **OWNER** / **VENDOR**. |
| Exists in workspace | No source. |
| Acquisition possible now | **No**. |

### 1.3 Serializer registration/binding and byte[] behavior

| Field | Content |
|---|---|
| Artifact requested | Akka HOCON or code that registers a custom serializer for `NetMsg.Room`, `NetMsg.LBS`, and `byte[]` |
| Why required | Agent, Room, LBS, and Relay build inline Akka configs (`AgentServer/AgentServer/Form1.cs:499`; `RoomServer/RoomServer/Form1.cs:298`; `LoadBalanceServer/LoadBalanceServer/Program.cs:57`; `RelayServer/RelayServer/Program.cs:61`). No `serializers { ... }` block or `SerializerBinding` call was found. If the default serializer is used, `byte[]` and `RM_Packet` behavior must be known. |
| Exact questions | 1. Which serializer handles `byte[]`? 2. Is `RM_Packet` serialized by a custom serializer or by default CLR serialization? 3. Is payload copied per recipient or shared? 4. Does deserialization preserve length and byte order? |
| Minimum acceptable evidence | The exact HOCON block or `SerializerBinding` registration, plus serializer class name and per-recipient copy semantics. |
| What it cannot prove | That the target client parses the forwarded bytes (B-05). |
| Authorization | **OWNER** / **VENDOR**. |
| Exists in workspace | No explicit serializer binding found. Inline configs exist but no `serializers` block. |
| Acquisition possible now | **No**. |

### 1.4 Room→Agent→client forwarding path

| Field | Content |
|---|---|
| Artifact requested | End-to-end call path from a Room handler to a client-facing Agent `SendAsync` |
| Why required | Room `Account.SendAsync(NetPacket)` converts to `byte[]` and calls `AgentConnect.Tell(bytes)` (`RoomServer/RoomServer.Structuring/Account.cs:240–249`); `Account.SendAsync(byte[])` calls `AgentConnect.Tell(msg)` (`:251–254`). Agent receives `byte[]` at `AgentServer/AgentServer/RoomServer.cs:66–71` and calls `HandlePacket`, which switches on `RMProtocol` (seven cases). The client-facing egress for forwarded room packets is not proven. |
| Exact questions | 1. After `RMProtocol` dispatch, which Agent handler writes to the client? 2. Is the outer `eServer` opcode added by Agent or already present in the Room bytes? 3. Is the `RMProtocol` envelope stripped before client egress? 4. Is there any per-recipient copy? |
| Minimum acceptable evidence | A call graph with exact methods and a statement of who writes the final client frame, plus a trace or capture. |
| What it cannot prove | Correctness of the client-side parse. |
| Authorization | **OWNER** + **CAPTURE**. |
| Exists in workspace | Partial: Agent and Room code paths exist; full path not proven. |
| Acquisition possible now | **Static path can be traced further (read-only); runtime proof requires CAPTURE.** |

---

## 2. B-04 — Target inner tables (nine namespaces + `eRoom`)

### 2.1 Why required

The CSV `csv/trgame_unpacked_opcode.csv` is a flat outer `eServer` table. It contains no inner namespace tables. Agent inner dispatch reads the following widths from source:

| Namespace | Source read site | Legacy read width | Target symbol | Target table present? |
|---|---|---:|---|---|
| `eCommunityProtocol` | `ClientConnection.cs:561–562` | Int16 | `switch ((eCommunityProtocol)num4)` | **No** |
| `eMyRoomProtocol` | `ClientConnection.cs:715` | Int16 | `switch ((eMyRoomProtocol)...)` | **No** |
| `FarmProtocol` | `ClientConnection.cs:779–780` | Int16 | `switch ((FarmProtocol)...)` | **No** |
| `eShuProtocol` | `ClientConnection.cs:971` | **byte** | `switch ((eShuProtocol)b3)` | **No** |
| `ePartyProtocol` | `ClientConnection.cs:1400` | **byte** | `switch ((ePartyProtocol)b2)` | **No** |
| `eGuildProtocol` | `ClientConnection.cs:1443–1444` | Int16 | `switch ((eGuildProtocol)num3)` | **No** |
| `eTalesMarbleProtocol` | `ClientConnection.cs:1568` | **Int32** | `switch ((eTalesMarbleProtocol)...)` | **No** |
| `eThankOfferingProtocol` | `ClientConnection.cs:1594` | Int16 | `switch ((eThankOfferingProtocol)num2)` | **No** |
| `GuildPlantProtocol` | `ClientConnection.cs:1711` | Int16 | `switch ((GuildPlantProtocol)...)` | **No** |
| `eRoom` | `RoomServer/RoomServer/AgentServer.cs:188`; wrapped at `:567–570` | Int16 | `switch ((RoomOpcodes)num)` | **No** |

### 2.2 Per-namespace request

For **each** of the ten namespaces, the artifact must contain:

1. **Numeric width** — byte / Int16 / Int32, with signedness.
2. **Namespace identity** — the exact enum/namespace name used by the target client.
3. **Direction** — C→S, S→C, or both, per member.
4. **Target symbol** — the R187237 name for each numeric value.
5. **Source of evidence** — client table, capture, or vendor documentation.

| Artifact | Requirement |
|---|---|
| `eCommunityProtocol` | Full value table, width Int16, direction per member. |
| `eMyRoomProtocol` | Full value table, width Int16, direction per member. |
| `FarmProtocol` | Full value table, width Int16, direction per member. |
| `eShuProtocol` | Full value table, **confirm the byte width** (source reads one byte). |
| `ePartyProtocol` | Full value table, **confirm the byte width** (source reads one byte). |
| `eGuildProtocol` | Full value table, width Int16, direction per member. |
| `eTalesMarbleProtocol` | Full value table, **confirm the Int32 width** (source reads four bytes). |
| `eThankOfferingProtocol` | Full value table, width Int16, direction per member. |
| `GuildPlantProtocol` | Full value table, width Int16, direction per member. |
| `eRoom` | Full value table, width Int16, direction per member, plus wrapped-vs-unwrapped framing. |

### 2.3 Minimum acceptable evidence

A single authoritative per-namespace table is sufficient **only if** it states width, direction, and target symbol and is corroborated by one capture per namespace. A name list without numeric values is insufficient.

### 2.4 What it cannot prove

- Field/body layout (B-05).
- That the outer namespace selector is correct for the target client.
- That the current read width is correct for every member.

### 2.5 Authorization / availability

| Item | Value |
|---|---|
| Authorization | **OWNER** + **CAPTURE** |
| Exists in workspace | No |
| Acquisition possible now | **No** |

---

## 3. B-05 — Field-level body layouts

### 3.1 Why required

`csv/trgame_unpacked_opcode.csv` column `Wire` is a **signature** (`b4`, `b1 b4`, `b8`, etc.), not a field layout. Example: `eServer_LOGIN_OK_ACK,b4 b2 b4 b8` (`csv/trgame_unpacked_opcode.csv:4`) does not give offsets, signedness, terminators, or variable-length rules. Handlers read offsets that must match the target client exactly; a mismatch causes overpop/underpop or client disconnect.

### 3.2 Minimum acceptable evidence (per target wire)

For each target wire under consideration, the artifact must specify:

| Property | Required detail |
|---|---|
| Offset | Byte offset from body start (after opcode), for every field |
| Width | 1/2/4/8 bytes |
| Signedness | signed / unsigned |
| Endianness | little-endian / big-endian |
| Terminator / sentinel | null terminator, length prefix, fixed pad, or none |
| Optionality | always present / conditional, with the condition |
| Variable-length rules | count field, length field, delimited, or remainder |
| Truncation behavior | what the client does on short/long body |
| Independent corroboration | a second source (capture + client table, or two captures) |

### 3.3 Priority wires

Task 11.7 named `1456, 2050, 983, 653, 190, 815, 1004` as body-uncertain. Add the conflict wires `690, 988, 1129, 1182, 1761, 2045, 2306` and the PAM identity wires `2343, 2345, 2357, 2436, 2440`.

### 3.4 What it cannot prove

- That the client accepted the packet (needs runtime/offline test, which is outside this task).
- That the server's current writer is correct.

### 3.5 Authorization / availability

| Item | Value |
|---|---|
| Authorization | **OWNER** + **CAPTURE**; client-binary analysis requires separate authorization and must not bypass protections |
| Exists in workspace | Signatures only; no field layouts |
| Acquisition possible now | **No** |

---

## 4. B-09 — Community forwarded `remain` namespace

### 4.1 Why required

`CommunityAgentServer/CommunityAgentServer.Packet/CommonHandle.cs` forwards opaque `remain` bytes:

- `Handle_0x06` reads `short length; byte[] remain = reader.ReadByteArray(length);` and forwards via `NP_0x07(nickname, remain)` (`:54–65`).
- `Handle_0x07` reads `remain` and, if `remain.Length >= 2 && remain[0] == 18 && remain[1] == 0`, calls `Handle_CheckGift` (`:80–85`).
- `IsPresenceForward` treats `remain[0] | remain[1] << 8` as an inner value and matches `7, 11, 33, 34` (`:96–104`).
- `IsOfflineFriendPayload` matches inner `8` and excludes presence values (`:110–123`).
- `Handle_CheckGift` replies with a literal `NP_Hex("120000000000")` (`:128`).

The target Community namespace contract is absent, so the `18,0`, `7`, `11`, `33`, `34`, and `8` meanings are unproven.

### 4.2 Exact questions

1. What namespace do the forwarded `remain` bytes belong to?
2. What are the target numeric values for presence, friend request/add, and `CHECK_GIFT`?
3. Is the `18,0` two-byte interpretation correct for the target client, or is it a little-endian 16-bit value (`0x0012 = 18`)?
4. Does `NP_Hex("120000000000")` match the target gift-check ACK layout?
5. What is `IsOfflineFriendPayload`'s inner value in the target client?

### 4.3 Minimum acceptable evidence

A target Community inner-namespace table with width and direction, plus a capture of the `remain` bytes for at least one presence, one friend-add, and one gift-check flow.

### 4.4 What it cannot prove

- Body layout of the forwarded inner packet.
- That the Community namespace is shared with any Agent inner namespace.

### 4.5 Authorization / availability

| Item | Value |
|---|---|
| Authorization | **OWNER** + **CAPTURE** |
| Exists in workspace | Source path exists; target namespace does not |
| Acquisition possible now | **No** |

---

## 5. C-01 / C-02 / C-04 — Conflict-specific target evidence

### 5.1 C-01 (`2306` vs `2045`)

| Field | Content |
|---|---|
| Artifact requested | Target table entry and capture for `2306`, plus direction/process proof |
| Exact questions | 1. Is `2306` C→S or S→C? 2. Which process/transport carries it? 3. What does the target client do when it receives no response? 4. Does `2306` ever trigger a disconnect/logout? 5. What is the 51-byte body? |
| Minimum acceptable evidence | Direction-stamped capture (pcap or server log) plus the target table row with process annotation. A flat CSV row alone is insufficient. |
| Cannot prove | That the legacy `2045` handler is semantically equivalent. |
| Authorization | **CAPTURE** |
| Exists in workspace | CSV row only; historical capture claim H-003 |
| Acquisition possible now | **No** |

### 5.2 C-02 (`1129`/`1761`)

| Field | Content |
|---|---|
| Artifact requested | Direction-stamped target rows for `1129` and `1761`; capture of `1761` |
| Exact questions | 1. Does the target client send `1761` pre-login or post-login? 2. Does it expect an ACK? 3. What is the 3-byte body? 4. Is `1129` ever sent by the target client, and in which direction? 5. What is the timeout if no liveness refresh occurs? |
| Minimum acceptable evidence | Capture showing `1761` timing and any response, plus the target table rows. |
| Cannot prove | That `1761 → 1129` is safe or that `TcpLiveMsgAck` is correct. |
| Authorization | **CAPTURE** |
| Exists in workspace | Historical capture claim H-002 |
| Acquisition possible now | **No** |

### 5.3 C-04 (`690`/`1182`/`988`/`2045`)

| Field | Content |
|---|---|
| Artifact requested | Target rows with direction/process for `690`, `988`, `1182`, `2045`, plus captures for archives user-info and team-point gathering |
| Exact questions | 1. Which value does the target client send for archives user info? 2. Which value for team-point gathering personal reward? 3. Is `1182` a Private Puzzle 2 request? 4. Is `988` the archives request? 5. What are the body layouts? |
| Minimum acceptable evidence | Two independent sources per value (e.g., table + capture), with direction. |
| Cannot prove | That any legacy handler is the correct target handler. |
| Authorization | **CAPTURE** |
| Exists in workspace | CSV rows only; no captures |
| Acquisition possible now | **No** |

---

## 6. Authorization and acquisition summary

| Artifact | Authorization | Exists now | Acquirable now |
|---|---|---|---|
| `NetMsg.Room` source/contract | OWNER / VENDOR | Compiled DLL only | No |
| `RMProtocol` value table | OWNER / VENDOR | No | No |
| `RM_Packet` definition | OWNER / VENDOR | No | No |
| Akka serializer binding | OWNER / VENDOR | No explicit binding | No |
| Per-recipient copy semantics | OWNER / VENDOR | No | No |
| Room→Agent→client path | OWNER + CAPTURE | Partial source | Static only |
| Nine inner tables | OWNER + CAPTURE | No | No |
| `eRoom` table | OWNER + CAPTURE | No | No |
| Field-level body layouts | OWNER + CAPTURE | Signatures only | No |
| Community `remain` namespace | OWNER + CAPTURE | No | No |
| C-01 / C-02 / C-04 captures | CAPTURE | Historical claims only | No |
| Client-binary analysis | Separate authorization required; must not bypass protections | N/A | No |

**No artifact in this pack is acquirable under the current read-only mandate.** All requests are recorded; none were executed.

---

## 7. What each artifact cannot prove (collective)

- Any artifact based on name or numeric equality cannot prove body compatibility.
- A capture proves client behavior, not server correctness.
- A client table proves numbering, not handler semantics.
- A decompiled DLL proves a contract, not runtime activation.
- No single artifact can move a mapping above `NAME_MATCHED`; `ROUTING_VERIFIED` still requires an end-to-end dispatch proof, and `BODY_VERIFIED` requires field-level layout plus corroboration.

No source, configuration, client, database, or runtime change was made. No acquisition was performed.
