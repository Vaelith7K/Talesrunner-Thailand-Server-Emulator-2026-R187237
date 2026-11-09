# Task 11.9 — B-09 Community Protocol Contract Dossier

- **Task:** 11.9 — Authorized Target-Contract Acquisition & Conflict Adjudication
- **Work package:** WP-4 (B-09)
- **Status:** EVIDENCE DOSSIER (read-only). B-09 remains **UNKNOWN**.
- **Date:** 2026-11-09
- **Mode:** STRICT READ-ONLY. No source/config/runtime change, no build, no run, no probe, no live client/server contact.
- **Rule:** same numeric opcode in two namespaces is not the same protocol. The Community namespace must be judged independently from the Agent `eServer` namespace.

---

## 1. Artifacts examined

| Artifact | Size (bytes) | Modified | SHA-256 |
|---|---:|---|---|
| `CommunityAgentServer/CommunityAgentServer.Network.C/ClientConnection.cs` | 7,361 | 2026-10-28 15:45:44 | `14E4F9168C5B1D9B16DD6038A83A536EAD3AAC017F70C897C5E08CC4D1A2328D` |
| `CommunityAgentServer/CommunityAgentServer.Packet/CommonHandle.cs` | 6,924 | 2026-10-28 15:45:44 | `0A63AA80FA2A52E1D19045B88C155D74A11C4707DE328C2ED9C91213F8F9445B` |
| `CommunityAgentServer/LocalCommons.Network/NetPacket.cs` | 5,320 | 2026-10-28 15:45:44 | `53DD3610A40ABFA0D9FE632F4A3F9D16AB79F71CA8369AA9B72C458082C139A6` |
| `CommunityAgentServer/CommunityAgentServer.Structuring.Opcode/eCommunityAgentOpcode.cs` | — (read) | 2026-10-28 15:45:44 | — (not hashed) |
| `AgentServer/AgentServer.Structuring.Opcode/eCommunityProtocol.cs` | — (read) | 2026-10-28 15:45:44 | — (not hashed) |
| `AgentServer/AgentServer.Structuring.Opcode/Opcodes.cs` | — (read) | 2026-10-28 15:45:44 | — (not hashed) |
| `CommunityAgentServer/CommunityAgentServer.Packet.Se/NP_Byte.cs` | — (read) | 2026-10-28 15:45:44 | — (not hashed) |
| `CommunityAgentServer/CommunityAgentServer.Packet.Se/NP_0x07.cs` | — (read) | 2026-10-28 15:45:44 | — (not hashed) |
| `CommunityAgentServer/CommunityAgentServer.Packet.Se/NP_0x08.cs` | — (read) | 2026-10-28 15:45:44 | — (not hashed) |

All Community source files carry the same 2026-10-28 15:45:44 timestamp as the rest of the baseline; none was modified by this task.

---

## 2. Required answers

### Q1. Community ใช้ namespace ร่วมกับ Agent หรือไม่?

**Answer: NO — not proven, and the source shows a separate namespace.**

| Layer | Agent TCP | Community TCP |
|---|---|---|
| Process | `AgentServer` | `CommunityAgentServer` |
| Selector enum | `eServer` / `Opcodes` | `eCommunityAgentOpcode` |
| Inner table | `eCommunityProtocol` (wrapped by `eServer_COMMUNITY_SERVER_PROTOCOL = 1464`) | `eCommunityAgentOpcode` |
| Dispatch | `ClientConnection.cs:455` (`switch ((Opcodes)num)`) | `CommunityAgentServer.Network.C/ClientConnection.cs:159` (`switch ((eCommunityAgentOpcode)num)`) |
| Transport path | Akka actor connection with 4-byte length + 4-byte CRC | Akka actor connection with 4-byte length + 4-byte CRC |

The same numeric values appear in different namespaces:

| Numeric | `eCommunityAgentOpcode` (Community process) | `eCommunityProtocol` (Agent inner) |
|---:|---|---|
| 2 | `LOGIN_REQ` | `ADD_FRIEND_REQ` |
| 7 | `FORWARD_ONE_REQ` / `FORWARD_ONE_ACK` | `GET_FRIEND_LIST_WAIT_ACK` |
| 8 | `FORWARD_OFFLINE_ACK` | `ACCEPT_FRIEND_REQ` |
| 18 | `CHECK_GIFT_REQ` | `UNBLOCK_FRIEND_ACK` and `CHECK_GIFT_REQ` (duplicate in the same enum) |

This is exactly the cross-namespace numeric collision the task forbids treating as identity. **No claim is made that Community and Agent share a protocol.**

### Q2. Opcode width และ byte order คืออะไร?

**SOURCE_VERIFIED (legacy implementation):**

- `eCommunityAgentOpcode : short` — 16-bit signed (`eCommunityAgentOpcode.cs:3`).
- RX: `packetReader.ReadLEInt16()` at `CommunityAgentServer.Network.C/ClientConnection.cs:157` — **16-bit little-endian**.
- TX: `NetPacket.Compile()` writes a 32-bit length and a 32-bit CRC before the packet body (`LocalCommons.Network/NetPacket.cs:114-120`); `SendAsync` logs the opcode at `wire[8] | (wire[9] << 8)` (`ClientConnection.cs:132-137`) — **16-bit little-endian at wire offset 8**.
- RX opcode location: `HandleReceived` skips four bytes (`ReadLEUInt32`, `:156`) and then reads the opcode (`:157`). Relative to the frame body passed to `HandleReceived`, the opcode is at **body offset 4**; relative to the full wire frame it is at **wire offset 8** (after the 4-byte length prefix).

**UNKNOWN:** whether the target R187237 Community client uses the same width/offset. The Community source is legacy-side only.

### Q3. `remain` มีความหมายอย่างไร?

**SOURCE_VERIFIED:** `remain` is not the frame remainder. It is an explicitly length-prefixed inner byte array:

- `CommonHandle.Handle_0x06` (`CommonHandle.cs:54-55`):
  `short length = reader.ReadLEInt16(); byte[] remain = reader.ReadByteArray(length);`
- `CommonHandle.Handle_0x07` (`CommonHandle.cs:80-81`): same pattern.
- `NP_0x07` and `NP_0x08` write `remain` verbatim into the outbound packet (`NP_0x07.cs:13`, `NP_0x08.cs:13`).

Therefore `remain` is an **opaque inner payload with its own 2-byte length**. Its inner namespace, width, direction, and target meaning are **UNKNOWN**. It is forwarded byte-for-byte to another Community connection.

### Q4. Length ที่อ่านได้เป็น payload length, remaining length หรือ frame length?

**SOURCE_VERIFIED (legacy Community path):**

- RX `ClientConnection.cs:65`: `num2 = BitConverter.ToInt32(array, num)` — this is the **total frame length**.
- `num3 = num2 - 4`; the code copies from `num + 4` (`:82-85`). The copied array therefore contains the **CRC (4 bytes) + opcode (2 bytes) + payload**.
- `HandleReceived` then skips the 4-byte CRC (`:156`) and reads the 2-byte opcode (`:157`).

So the 32-bit field is a **frame length that includes the 4-byte length field itself and the 4-byte CRC**, not a payload-only length.

TX confirmation: `NetPacket.Compile()` level 3 writes `(int)(ns.Length + 8)` (`NetPacket.cs:114-117`), where `ns.Length` is the body (opcode + payload) and `8` is the 4-byte length + 4-byte CRC.

**UNKNOWN:** whether the target client's `remain` length field counts the inner opcode, the inner payload only, or the whole inner frame. The source only proves the legacy server's read/forward behavior.

### Q5. มีหลักฐานยืนยันว่า Agent resolver สามารถใช้กับ Community ได้หรือไม่?

**Answer: NO.**

A resolver usable across both would require at least:

1. a shared namespace authority — disproved by the separate enums and processes;
2. a shared framing contract — partially similar (4-byte length + CRC) but implemented in different classes with different body-offset handling;
3. a shared inner-opcode table — absent;
4. evidence that the same numeric values mean the same operation — disproved by the collision table in Q1.

Therefore reusing the Agent resolver design for Community is **not supported by evidence** and must not be attempted in this task.

---

## 3. Framing evidence detail

### 3.1 RX frame

| Wire offset | Field | Evidence | Class |
|---:|---|---|---|
| 0 | total frame length (Int32 LE) | `CommunityAgentServer.Network.C/ClientConnection.cs:65` | SOURCE_VERIFIED |
| 4 | first 4 bytes of frame body copied into `array2` | `:82-85` | SOURCE_VERIFIED |
| body 0 | 4 bytes skipped as `ReadLEUInt32` | `:156` | SOURCE_VERIFIED |
| body 4 | opcode (Int16 LE) | `:157` | SOURCE_VERIFIED |
| body 6 | payload | `:159` dispatch onward | SOURCE_VERIFIED |
| wire 8 | opcode (equivalent absolute offset) | derived from the two steps above | SOURCE_VERIFIED (derived) |

### 3.2 TX frame

| Wire offset | Field | Evidence | Class |
|---:|---|---|---|
| 0 | length = `ns.Length + 8` (Int32 LE) | `LocalCommons.Network/NetPacket.cs:114-115` | SOURCE_VERIFIED |
| 4 | CRC32 of first `min(16, body.Length)` bytes | `NetPacket.cs:116-118`, `CheckSum` at `:135-139` | SOURCE_VERIFIED |
| 8 | body (opcode + payload) | `NetPacket.cs:117-119` | SOURCE_VERIFIED |
| 8-9 | opcode (Int16 LE) | `ClientConnection.cs:132-137` | SOURCE_VERIFIED |

`NP_Byte` uses `base(3, 0)` (`NP_Byte.cs:8`), i.e. serializer level 3, packet id 0. The level-3 branch is the one that writes length + CRC + body.

### 3.3 Conditional `18,0` check

`CommonHandle.Handle_0x07` checks `remain.Length >= 2 && remain[0] == 18 && remain[1] == 0` (`CommonHandle.cs:82`) and then calls `Handle_CheckGift`. This is a **literal two-byte prefix check**, not a proven 16-bit little-endian `0x0012` test. Because `eCommunityAgentOpcode.CHECK_GIFT_REQ = 18` is a 16-bit enum, both readings are plausible; the source does not prove which one the target client intends.

`IsPresenceForward` reads `remain[0] | (remain[1] << 8)` and matches `7, 11, 33, 34` (`CommonHandle.cs:96-104`). `IsOfflineFriendPayload` matches inner `8` and excludes presence values (`:110-123`). These are legacy heuristics; their target meaning is **UNKNOWN**.

---

## 4. What this dossier establishes and what it does not

### Established (SOURCE_VERIFIED, legacy side)

- Community uses a separate process and a separate 16-bit `eCommunityAgentOpcode` table.
- RX frame = Int32 length + body; opcode at body offset 4 / wire offset 8.
- TX level-3 frame = Int32 length + CRC32 + body; CRC covers only the first 16 body bytes.
- `remain` is a 2-byte-length-prefixed opaque inner payload.
- `18,0` is a literal prefix check; `7,11,33,34` and `8` are legacy inner-value heuristics.
- Agent `eCommunityProtocol` and Community `eCommunityAgentOpcode` reuse the same numbers with different meanings.
- `eCommunityProtocol` itself contains a duplicate value 18 (`UNBLOCK_FRIEND_ACK` and `CHECK_GIFT_REQ`).

### Not established (UNKNOWN)

- Target R187237 Community opcode table and width.
- Target `remain` namespace and inner contract.
- Target CRC algorithm/coverage and length semantics.
- Target `18,0`, `7`, `11`, `33`, `34`, `8` meanings.
- Whether the target client expects `NP_Hex("120000000000")` for a gift check.
- Any shared resolver authority with Agent.

---

## 5. B-09 adjudication

| Decision | Result |
|---|---|
| Previous status (Task 11.7) | **UNKNOWN** |
| Proposed status | **UNKNOWN** (no change) |
| Reason | The dossier clarifies legacy Community framing and proves the namespace separation, but no target contract for `remain`, the Community opcode table, or the inner payload was acquired. The blocker's closure criterion — "prove `remain` namespace and target contract" — is not met. |
| Remaining uncertainty | Target Community table, width, CRC, `remain` semantics, `18,0` meaning, inner namespace, target ACK layout. |
| Runtime impact | None. No resolver reuse was designed or approved. |

---

## 6. Artifacts required to close B-09

| ID | Artifact | Required contents | Owner / authorization | What it proves | What it cannot prove |
|---|---|---|---|---|---|
| T119-B09-01 | Target Community opcode table | Full `eCommunityAgentOpcode` (or equivalent) with numeric values, width, direction | Owner / vendor | Target numbering | Inner payload semantics |
| T119-B09-02 | Target `remain` contract | Inner namespace, width, direction, length semantics, field layout | Owner / capture | What `remain` carries | Server writer correctness |
| T119-B09-03 | Direction-stamped Community capture | One presence flow, one friend-add flow, one gift-check flow with `remain` bytes | Capture authorization | Target client behavior | That the legacy forwarder is correct |
| T119-B09-04 | CRC/length specification | Exact CRC polynomial/coverage and frame-length semantics | Owner / vendor | Frame compatibility | Inner opcode identity |
| T119-B09-05 | Target gift-check ACK layout | Field-level layout of the `18` / `CHECK_GIFT` response | Owner / client documentation | ACK compatibility | Other Community operations |

No artifact in this table was acquired.

---

## 7. Stop-condition statement

No stop condition was triggered. The dossier did not access protected client code, did not run or probe any process, and did not modify any file outside this report. Target Community contract acquisition requires owner/vendor authorization and, for captures, a separate authorized capture session.
