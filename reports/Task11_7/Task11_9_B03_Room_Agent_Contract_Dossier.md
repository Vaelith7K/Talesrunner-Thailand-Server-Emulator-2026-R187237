# Task 11.9 — B-03 Room ↔ Agent Internal Contract Dossier

- **Task:** 11.9 — Authorized Target-Contract Acquisition & Conflict Adjudication
- **Work package:** WP-1 (B-03)
- **Status:** EVIDENCE DOSSIER (read-only). B-03 remains **UNKNOWN**.
- **Date:** 2026-11-09
- **Baseline:** Task 11.7 Architecture Baseline + Task 11.8 Evidence Hardening
- **Mode:** STRICT READ-ONLY. No source, config, CSV, enum, DB, client, or runtime file was modified. No build, run, attach, probe, packet injection, or live contact was performed.
- **Rule:** an inferred envelope is not a verified serializer contract. Numeric equality and method-name similarity are not proof.

---

## 1. Evidence classification key

| Label | Meaning in this dossier |
|---|---|
| **SOURCE_VERIFIED** | Directly read from workspace source at the cited `SourcePath:Line`. |
| **BINARY_CONTRACT_VERIFIED** | Proven from an executable contract (serializer implementation, type metadata, or authoritative capture). |
| **DOCUMENTED** | Stated in an existing workspace report with a traceable source citation. |
| **INFERRED** | Follows from source shape but is not directly proven. |
| **UNKNOWN** | No sufficient direct evidence. |

---

## 2. Artifacts examined and integrity record

| Artifact | Size (bytes) | Modified | SHA-256 | Class |
|---|---:|---|---|---|
| `bin/NetMsg.dll` | 17,920 | 2026-10-28 15:45:44 | `4B1956A346CAEEBFA96C355DDE67C2798041DA34B9F59CC59C535AD8ED084EFC` | BINARY (compiled only) |
| `packages/NetMsg.dll` | 17,920 | 2026-10-28 15:45:44 | `4B1956A346CAEEBFA96C355DDE67C2798041DA34B9F59CC59C535AD8ED084EFC` | BINARY (compiled only) |
| `AgentServer/AgentServer.Network.Connection/ClientConnection.cs` | 73,213 | 2026-10-28 15:45:44 | `431202DE889EBD1FB8D720AB9FEDF0F535D09EB888F9A9FD00C54B3297C2D53B` | SOURCE |
| `AgentServer/AgentServer/RoomServer.cs` | 2,920 | 2026-10-28 15:45:44 | `011C00968DE543C2E8B6E368CDDE6FB811B8002D39DC26C39FCD406C1685F130` | SOURCE |
| `RoomServer/RoomServer/AgentServer.cs` | 23,510 | 2026-10-28 15:45:44 | `8BF00BAE1F0D60DC152AE0607A6B69CF6C2F0D8F8CE91D53AD91B2317805086D` | SOURCE |
| `RoomServer/RoomServer.Structuring/Account.cs` | 8,014 | 2026-10-28 15:45:44 | `AEE943D00CAA8D340BCB7F5DFC33905A20054884BAD611DA58B452C407DCE4BF` | SOURCE |
| `AgentServer/AgentServer.Packet.RoomServer/AG_TO_RM_TO_User.cs` | 384 | 2026-10-28 15:45:44 | `7B99FA3D2A65D00FD854309539E8CDE34F81B81D6F399C101554F34AC1473FF4` | SOURCE |
| `AgentServer/TRCommon.Protocol/eRoomAgentProtocol.cs` | 17,496 | 2026-10-28 15:45:44 | `AA15B2226F2A8C743D186B7F79186FBFEED091D795FBCDCCBC00C0145FF6B48D` | SOURCE |
| `AgentServer/App.config` | 1,870 | 2026-10-28 15:45:44 | — (not hashed; no Akka/serializer section) | CONFIG |
| `RoomServer/App.config` | 1,541 | 2026-10-28 15:45:44 | — (not hashed; no Akka/serializer section) | CONFIG |

**Provenance note:** `NetMsg.dll` is referenced from both `RoomServer/RoomServer.csproj` and `AgentServer/AgentServer.csproj` with `<HintPath>..\packages\NetMsg.dll</HintPath>`. Both copies share the same SHA-256. No source file for `namespace NetMsg` exists in the workspace. The DLL carries a 2021 build timestamp in `bin/bin/NetMsg.dll` and a 2026 copy timestamp in the other locations, but no version metadata was readable without binary inspection, which is outside the read-only mandate.

---

## 3. Required answers

### Q1. Room สร้าง byte[] จากโครงสร้างใด?

**Answer (SOURCE_VERIFIED, partial):**

- `RoomServer/RoomServer.Structuring/Account.cs:240-249`:
  `SendAsync(NetPacket packet)` calls `packet.ToArray()` and then `AgentConnect.Tell(bytes)`.
- `RoomServer/RoomServer.Structuring/Account.cs:251-254`:
  `SendAsync(byte[] msg)` calls `AgentConnect.Tell(msg)` directly.
- `RoomServer/RoomServer/AgentServer.cs:42-45`:
  the Room actor receives `RM_Packet req` and calls `Handle_RoomPacket(req.Session, req.data)`.
- `RoomServer/RoomServer/AgentServer.cs:54-59`:
  the Room actor also receives a raw `byte[] packet`, copies it, and calls `HandlePacket(base.Sender, array)`.

So there are **two distinct byte paths**:

1. `NetPacket.ToArray()` → raw packet bytes with no extra Room header (`Account.cs:242-248`).
2. `RM_Packet` → `Session` + `data` fields (`AgentServer.cs:42-45`). The `RM_Packet` type definition is only in `NetMsg.dll`; its field types and serializer are **UNKNOWN**.

`NetPacket.ToArray()` returns the packet writer buffer (`LocalCommons/LocalCommons.Network/NetPacket.cs`, `ToArray()`), and `WriteOP` writes a 16-bit value (`LocalCommons/LocalCommons.Network/PacketWriter.cs:144-148`). Therefore the first two bytes of a `NetPacket`-derived byte[] are the opcode in little-endian order. This is **SOURCE_VERIFIED** for the `LocalCommons` `NetPacket` used by both Agent and Room projects.

**Not answered:** how `RM_Packet` itself is serialized by Akka, and whether the Room-side `NetMsg.Room` type is byte-identical to the Agent-side reference.

### Q2. Envelope มี header, length, namespace หรือ routing metadata อะไร?

**Agent → Room (SOURCE_VERIFIED for the packet body; UNKNOWN for Akka envelope):**

`AgentServer/AgentServer.Packet.RoomServer/AG_TO_RM_TO_User.cs:8-15` writes, in order:

| Offset (within packet body) | Field | Type / width | Evidence |
|---:|---|---|---|
| 0 | `RMProtocol.AG_TO_RM_TO_User` | 16-bit opcode via `WriteOP` | `AG_TO_RM_TO_User.cs:10`; `PacketWriter.cs:144-148` |
| 2 | `Session` | `int` (32-bit) | `AG_TO_RM_TO_User.cs:11` |
| 6 | `RoomID` | `int` (32-bit) | `AG_TO_RM_TO_User.cs:12` |
| 10 | inner packet length | `ushort` (16-bit) | `AG_TO_RM_TO_User.cs:13` |
| 12 | inner packet bytes | `packet.Length` bytes | `AG_TO_RM_TO_User.cs:14` |

This proves a length-prefixed inner payload for this specific message. It does **not** prove that every Room → Agent message uses the same envelope.

**Room → Agent (SOURCE_VERIFIED, raw path):**

- `Account.cs:240-249` sends `packet.ToArray()` as raw bytes.
- `AgentServer/AgentServer/RoomServer.cs:66-71` receives `byte[]`, copies it, and calls `HandlePacket(array)`.
- `AgentServer/AgentServer/RoomServer.cs:74-79` reads `short num = packetReader.ReadLEInt16()` and switches on `(RMProtocol)num`.

So the Room → Agent byte path has a **2-byte little-endian `RMProtocol` selector followed by an opaque body**. No separate namespace field, profile field, or per-message length field was found on this path.

**UNKNOWN:** the exact `RMProtocol` numeric values; whether `RM_Packet` carries additional metadata; whether Akka preserves the byte[] length and content unchanged.

### Q3. Agent แยก message type จากข้อมูลใด?

**SOURCE_VERIFIED:** from the first 16-bit value of the received byte[]:

- `AgentServer/AgentServer/RoomServer.cs:76-79`: `PacketReader(data, 0)`, `ReadLEInt16()`, `switch ((RMProtocol)num)`.
- `RoomServer/RoomServer/AgentServer.cs:81-86`: same pattern on the Room side.

The selector is the `RMProtocol` value, not an inner `eServer`, `eRoom`, or `eRoomAgentProtocol` value. Inner dispatch occurs only after the envelope case is selected (for example `RoomServer/RoomServer/AgentServer.cs:162-164` detects `eRoomAgentProtocol_WRAP_ROOM_REQ` and then `:567-570` reads a nested `RoomOpcodes` value).

### Q4. ใครเป็นผู้กำหนดว่า opcode ภายในเป็น eRoom, eServer หรือ protocol อื่น?

**SOURCE_VERIFIED (structural):** the inner namespace is chosen by the producer of the inner payload, and the receiver selects it by the envelope case:

- `RoomServer/RoomServer/AgentServer.cs:162-164` treats `eRoomAgentProtocol_WRAP_ROOM_REQ` as a wrapper and then reads `(RoomOpcodes)reader.ReadLEInt16()` at `:569-570`.
- `AgentServer/AgentServer/RoomServer.cs:79-102` handles seven `RMProtocol` cases, each of which owns its inner parsing.

Therefore there is **no single global opcode authority**. `RMProtocol` selects the envelope; the inner value is defined by the message family (`RoomOpcodes`, `eRoomAgentProtocol`, or a payload-specific contract).

**UNKNOWN:** the exact numeric tables for `RMProtocol` and `RoomOpcodes` as compiled in this workspace; the target R187237 equivalents.

### Q5. Serialization ใช้ custom serializer, Akka serializer หรือ binary contract แบบใด?

**Evidence:**

| Item | Finding | Class |
|---|---|---|
| `NetMsg.Room` types | Referenced through `using NetMsg.Room;`; no source in workspace; only `NetMsg.dll` | BINARY (compiled only) |
| `AgentServer/App.config` | Startup/runtime/binding redirects only; **no Akka HOCON, no `serializers` block** | SOURCE_VERIFIED |
| `RoomServer/App.config` | Same; no Akka HOCON, no `serializers` block | SOURCE_VERIFIED |
| Inline Akka config | Task 11.8 D-02 recorded inline Akka remote configs in `Form1.cs` but **no explicit custom serializer binding** | DOCUMENTED |
| `byte[]` transport | `AgentConnect.Tell(bytes)` and `Receive(delegate(byte[] packet))` | SOURCE_VERIFIED |
| `RM_Packet` transport | `AgentConnect.Tell(msg)` / `Receive(delegate(RM_Packet req))` | SOURCE_VERIFIED (call sites only) |

**Conclusion:** the workspace proves that **Akka actor messaging is used**, and that both `byte[]` and `RM_Packet` are sent as actor messages. It does **not** prove which serializer handles them, whether a custom serializer exists, or whether serialization is byte-preserving. No `SerializerBinding`, `serializers { ... }`, or custom serializer class was found in the inspected source/config.

**BINARY_CONTRACT_VERIFIED count for the serializer: 0.**

### Q6. มีหลักฐานยืนยัน byte order, field order และ length semantics หรือไม่?

| Property | Evidence | Class |
|---|---|---|
| `RMProtocol` selector byte order | `ReadLEInt16()` at `AgentServer/RoomServer.cs:77` and `RoomServer/AgentServer.cs:84`; `WriteOP` writes 16-bit at `PacketWriter.cs:144-148` | SOURCE_VERIFIED |
| `AG_TO_RM_TO_User` field order | `AG_TO_RM_TO_User.cs:10-14`: opcode, Session (int), RoomID (int), ushort length, bytes | SOURCE_VERIFIED |
| Inner length is 16-bit | `ns.Write((ushort)packet.Length)` at `AG_TO_RM_TO_User.cs:13`; `ReadLEUInt16()` at `RoomServer/AgentServer.cs:561` | SOURCE_VERIFIED |
| Inner length counts only inner bytes | `packet.Length` is the byte[] passed to the constructor; the length field precedes exactly those bytes | SOURCE_VERIFIED for this message |
| General `RM_Packet` field order | Only `req.Session` and `req.data` are used (`RoomServer/AgentServer.cs:42-45`); type definition absent | UNKNOWN |
| Akka wire byte order / framing | No serializer implementation or binding found | UNKNOWN |

**No evidence establishes a general Room ↔ Agent wire contract beyond the `AG_TO_RM_TO_User` packet body and the 2-byte `RMProtocol` selector.**

### Q7. มีส่วนใดเป็นเพียง inferred behavior จาก Source โดยยังไม่มี serializer implementation?

| Inferred item | Why inferred | Required proof |
|---|---|---|
| `RM_Packet` preserves `Session` and `data` across processes | Type is compiled-only; only member usage is visible | Source or authoritative type dump of `NetMsg.Room.RM_Packet` |
| `byte[]` arrives unchanged and with the same length | Akka default serializer behavior is not configured in-repo | Serializer binding + round-trip test/capture |
| Per-recipient copy semantics | No copy/ownership evidence found | Serializer or actor mailbox evidence |
| `RMProtocol` numeric values are stable between Agent and Room | Both reference the same DLL path, but build/version identity is not proven | Assembly version/hash + deployment evidence |
| Room → Agent path always carries a 2-byte opcode | Only the inspected handlers read it that way | Exception audit of all Room → Agent producers |

### Q8. Can the Room-to-Agent envelope support a resolver?

**Answer: NOT PROVEN.**

The source shows a 2-byte selector and a length-prefixed inner payload for one message family, but a resolver requires at least:

1. a proven namespace discriminator,
2. a proven raw-vs-logical opcode boundary,
3. a proven serializer that preserves the inner bytes,
4. a proven per-recipient copy/ownership rule.

Items 1 and 2 are partially source-visible; items 3 and 4 are **UNKNOWN**. Therefore no resolver placement or resolver design is justified by this evidence.

---

## 4. What this dossier establishes and what it does not

### Established (SOURCE_VERIFIED)

- Room → Agent uses Akka `Tell` with raw `byte[]` or `RM_Packet`.
- Agent receives `byte[]`, copies it, and reads a 16-bit little-endian `RMProtocol` selector.
- `AG_TO_RM_TO_User` has a concrete field order and a 16-bit inner length.
- `eRoomAgentProtocol_WRAP_ROOM_REQ` introduces a nested `RoomOpcodes` value.
- `NetMsg.Room` has no source in the workspace.
- No Akka serializer binding exists in `App.config`.

### Not established (UNKNOWN / INFERRED)

- `RM_Packet` definition and serializer behavior.
- Per-recipient copy semantics.
- General Room → Agent envelope for all message types.
- `RMProtocol` numeric table and version identity.
- Whether the Room and Agent deployments use the same `NetMsg.dll` build at runtime.
- Whether any resolver can be safely inserted at this boundary.

---

## 5. B-03 adjudication

| Decision | Result |
|---|---|
| Previous status (Task 11.7) | **UNKNOWN** |
| Proposed status | **UNKNOWN** (no change) |
| Reason | New source evidence clarifies the Agent→Room `AG_TO_RM_TO_User` body and the 2-byte `RMProtocol` selector, but the serializer contract, `RM_Packet` definition, and per-recipient copy semantics remain absent. The blocker's closure criterion — "locate Room-side envelope and Akka serializer binding or DLL source; prove per-recipient copy semantics" — is not met. |
| Remaining uncertainty | `NetMsg.Room` numeric values; serializer identity; `RM_Packet` layout; cross-process byte preservation; runtime version binding. |
| Runtime impact of this task | None. No runtime mapping was proposed or approved. |

---

## 6. Artifacts required to close B-03

| ID | Artifact | Required contents | Owner / authorization | What it proves | What it cannot prove |
|---|---|---|---|---|---|
| T119-B03-01 | `NetMsg.Room` source or authoritative type contract | `RM_Packet`, `RMProtocol`, `AgentConnectRequest/Response`, `AG_TO_RM_TO_User`, `AG_TO_RM_TO_User_OnlyMe`, `RM_KickPlayer_REQ` definitions with member types and numeric values | Owner / vendor | Envelope field order and selector values | Client body layout; runtime activation |
| T119-B03-02 | Akka serializer binding / HOCON | Exact `serializers` block or `SerializerBinding` call, serializer class, manifest, and byte[] handling | Owner / vendor | Wire preservation and type resolution | That the target client parses the payload |
| T119-B03-03 | Per-recipient copy/ownership evidence | Code or test showing whether the same byte[] instance is shared across recipients | Owner | Broadcast safety | Handler semantics |
| T119-B03-04 | Deployment identity evidence | Assembly version/hash of `NetMsg.dll` on Room and Agent hosts | Owner / operator | Version compatibility | Contract correctness |
| T119-B03-05 | Authorized Room→Agent→client trace | Direction-stamped trace of one forwarded room packet end-to-end | Owner + capture authorization | Actual envelope stripping/rewriting | Client acceptance |

No artifact in this table was acquired. All remain requests.

---

## 7. Stop-condition statement

No stop condition was triggered in this work package. The dossier did **not** access protected client code, did **not** decompile `NetMsg.dll`, did **not** run or probe any process, and did **not** modify any file outside this report. If the owner requires the `NetMsg.dll` contract, decompilation or vendor source must be authorized separately; it is not performed here.
