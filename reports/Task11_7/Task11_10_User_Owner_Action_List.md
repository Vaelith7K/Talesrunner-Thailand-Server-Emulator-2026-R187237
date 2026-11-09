# Task 11.10 — User / Owner Action List

- **Task:** 11.10 — Artifact Intake & Evidence Gate
- **Work package:** WP-6
- **Status:** ACTION PLAN (read-only). No artifact was requested externally, downloaded, or acquired.
- **Date:** 2026-11-09
- **Baseline:** Task 11.7, Task 11.8, Task 11.9
- **Rule:** every item below reuses a Task 11.9 request ID. No existing workspace file is re-requested as if it were missing. Only provenance, authorization, or genuinely absent contract evidence is requested.

---

## 0. How to use this list

1. Start at **§1 USER_CAN_PROVIDE**. Without these three declarations and one authorization, no owner/vendor request can be accepted.
2. Send **§2 OWNER_OR_VENDOR_REQUIRED** only after the user confirms the target build and authorizes the approach.
3. Treat **§3 OPTIONAL_SUPPORTING_EVIDENCE** as gate-D inputs, not as the first asks.
4. Do not send anything in **§4 NOT_REQUIRED_AT_THIS_STAGE**.
5. When an artifact arrives, attach the universal intake record and the relevant checklist from `Task11_10_Artifact_Acceptance_Checklist.md` before reviewing it.

---

## 1. USER_CAN_PROVIDE

These are declarations or authorizations that only the project user can supply. They are prerequisites, not protocol evidence.

### 1.1 `T119-USR01` — Exact target client build declaration

| Field | Content |
|---|---|
| **What to provide** | A written statement naming the exact R187237 client build used for this compatibility project |
| **Required version** | R187237; must match the build used for any capture or CSV extraction |
| **Must contain** | Build number, release label, client executable `FileVersion`, client package SHA-256, and the date the build was obtained |
| **Ask from** | The project user / build owner |
| **Unlocks** | Gate A; every target artifact's version binding |
| **If unavailable** | No target artifact can pass provenance; B-03/B-04/B-05/B-09 and C-01/C-02/C-04 remain UNKNOWN/CONFLICT indefinitely |
| **Why not already satisfied** | The local logs show protocol version `2498`, not a build identity; the CSV has no version header |

### 1.2 `T119-USR03` — Written authorization decision

| Field | Content |
|---|---|
| **What to provide** | A written approval naming which Task 11.9 requests are authorized, by whom, under what isolation, and until when |
| **Required version** | N/A (process authorization) |
| **Must contain** | Approver identity; approved artifact IDs; whether owner/vendor contact is allowed; whether an authorized capture session is allowed; isolation rules; expiry date |
| **Ask from** | The project user / owner |
| **Unlocks** | Gate 0; all owner/vendor and capture requests |
| **If unavailable** | All 39 owner-section requests and 10 capture-dependent requests stay blocked; no acquisition can proceed |
| **Why not already satisfied** | Task 11.9 recorded 0 acquisitions and no authorization decision |

### 1.3 `T119-USR02` — Provenance statement for `trgame_unpacked_opcode.csv`

| Field | Content |
|---|---|
| **What to provide** | A provenance statement for the CSV already in the workspace (`csv/trgame_unpacked_opcode.csv`, SHA-256 `BCC1FDFA3C40485A216CC2F54D398556BCA64FFA90E3359B3DF0B34A7E1198F0`) |
| **Required version** | Must be tied to `T119-USR01` |
| **Must contain** | Extraction tool/script and version, extraction date and timezone, source client build, CSV hash, and an explicit statement that the CSV was extracted from that build |
| **Ask from** | The user or the person who generated the CSV |
| **Unlocks** | Gate A; makes the flat symbol table usable as a version-bound reference |
| **If unavailable** | The CSV remains `AVAILABLE_BUT_UNVERIFIED`; its rows cannot be treated as R187237 symbols |
| **Why not already satisfied** | The CSV has no version header, no extraction metadata, and no build relationship |

### 1.4 Existing workspace artifacts — confirm, do not re-supply

These are already present. The user only needs to confirm ownership/provenance or authorize inspection. Do **not** create duplicate requests for the files themselves.

| Artifact ID | Existing object | User action | Impact if not confirmed |
|---|---|---|---|
| `T119-U01` | `csv/trgame_unpacked_opcode.csv` | Confirm it came from the `USR01` build | Remains version-unbound |
| `T119-U04` | `bin/NetMsg.dll`, `packages/NetMsg.dll` | Confirm deployment identity; authorize or decline binary inspection | Remains identity-only |
| `T119-U02` | `bin/Logs/Agent/protocol_dump.tsv`, `intercept.txt`, `opcodes_seen.tsv` | Confirm the client build and session that produced them | Remains `PROVENANCE_PARTIAL` |
| `T119-U03` | `bin/Logs/Agent/Warning/20261108_053115_Agent.log`, `bin/Logs/Agent/Info/20261108_053115_Agent.log` | Confirm the same build/session and whether any later session exists | Remains `PROVENANCE_PARTIAL` |

### 1.5 Coverage gap the user can resolve with the owner

The Task 11.9 B-04 register lists 12 namespaces, but the request pack has 10 B-04 table requests. **NS-11 `eRoomAgentProtocol`** has no dedicated request; **NS-12 `eCommunityAgentOpcode`** is covered indirectly by `T119-B09-01`.

| Gap | User action | Impact if unresolved |
|---|---|---|
| `G-01` — no dedicated request for NS-11 target table | Ask the owner to include the `eRoomAgentProtocol` values in the `T119-B04-10` response or as an addendum | Room/Agent wrapper numbering remains unproven even after the other ten tables arrive |

This is a reconciliation note, not a new request ID.

---

## 2. OWNER_OR_VENDOR_REQUIRED

These require the client/protocol owner, the vendor, or a delegated client developer. Send only after `T119-USR01` and `T119-USR03` are satisfied.

### 2.1 B-03 — Room ↔ Agent contract

| Request | What to ask for | Required version | Must contain | Ask from | Unlocks | If unavailable |
|---|---|---|---|---|---|---|
| `T119-B03-01` | `NetMsg.Room` source or authoritative type contract | Must match deployed Agent and Room builds | `RM_Packet`, `RMProtocol`, `AgentConnectRequest/Response`, `AG_TO_RM_TO_User`, `AG_TO_RM_TO_User_OnlyMe`, `RM_KickPlayer_REQ` with types and numeric values | Owner / vendor | Envelope field order and selector values | B-03 stays UNKNOWN |
| `T119-B03-02` | Akka serializer binding / HOCON | Must match deployed runtime | `serializers` block or `SerializerBinding`, serializer class, manifest, `byte[]` handling | Owner / vendor | Wire preservation and type resolution | B-03 stays UNKNOWN |
| `T119-B03-03` | Per-recipient copy/ownership evidence | Deployed build | Code or test showing shared vs copied `byte[]` | Owner | Broadcast safety | Room broadcast risk remains |
| `T119-B03-04` | Deployment identity | Must match runtime | Assembly version/hash of `NetMsg.dll` on each host | Owner / operator | Version compatibility | Same-path assumption remains unproven |

### 2.2 B-04 — Target inner namespace tables

| Request | Namespace to request | Must contain | Ask from | If unavailable |
|---|---|---|---|---|
| `T119-B04-01` | `eCommunityProtocol` (NS-01) | Values, width, direction per member | Owner / vendor | Inner dispatch unproven |
| `T119-B04-02` | `eMyRoomProtocol` (NS-02) | Values, width, direction | Owner / vendor | Inner dispatch unproven |
| `T119-B04-03` | `FarmProtocol` (NS-03) | Values, width, direction | Owner / vendor | Inner dispatch unproven |
| `T119-B04-04` | `eShuProtocol` (NS-04) | Values, **confirmed 8-bit width**, direction | Owner / vendor | Width mismatch risk |
| `T119-B04-05` | `ePartyProtocol` (NS-05) | Values, **confirmed 8-bit width**, direction | Owner / vendor | Width mismatch risk |
| `T119-B04-06` | `eGuildProtocol` (NS-06) | Values, width, direction | Owner / vendor | Inner dispatch unproven |
| `T119-B04-07` | `eTalesMarbleProtocol` (NS-07) | Values, **confirmed 32-bit width**, direction | Owner / vendor | Width mismatch risk |
| `T119-B04-08` | `eThankOfferingProtocol` (NS-08) | Values, width, direction | Owner / vendor | Inner dispatch unproven |
| `T119-B04-09` | `GuildPlantProtocol` (NS-09) | Values, width, direction | Owner / vendor | Inner dispatch unproven |
| `T119-B04-10` | `eRoom` / `RoomOpcodes` (NS-10) | Values, width, direction, wrapped vs unwrapped framing | Owner / vendor | Room dispatch unproven |

**Addendum for `G-01`:** ask for the `eRoomAgentProtocol` values (NS-11) in the same response.

### 2.3 B-05 — Field-level body layouts

| Request | What to ask for | Must contain | Ask from | If unavailable |
|---|---|---|---|---|
| `T119-B05-01` | Body layouts for the 17 candidate operations | Offset, width, signedness, endianness, terminator, optionality, variable-length rule, truncation behavior | Owner / client developer | No body compatibility |
| `T119-B05-02` | Body layouts for 690, 988, 1129, 1182, 1761, 2045, 2306 | Same detail as above | Owner / client developer | Conflict bodies stay unknown |

### 2.4 B-09 — Community contract

| Request | What to ask for | Must contain | Ask from | If unavailable |
|---|---|---|---|---|
| `T119-B09-01` | Target Community opcode table | Values, width, direction | Owner / vendor | Community dispatch unproven |
| `T119-B09-02` | Target `remain` contract | Inner namespace, width, direction, length semantics, field layout | Owner / capture | `remain` stays opaque |
| `T119-B09-04` | CRC/length specification | Polynomial, coverage, frame-length semantics | Owner / vendor | Frame compatibility unproven |
| `T119-B09-05` | Target gift-check ACK layout | Field-level layout for `18` / `CHECK_GIFT` | Owner | Gift-check ACK unproven |

### 2.5 C-01 — UDP_STATISTICS_NOTIFY

| Request | What to ask for | Must contain | Ask from | If unavailable |
|---|---|---|---|---|
| `T119-C01-02` | Target contract entry for 2306 | Namespace, direction, body, ACK requirement | Owner / vendor | 2306 meaning unknown |
| `T119-C01-03` | Target contract entry for 2045 | Symbol, direction, body, process | Owner / vendor | 2045 relationship unknown |
| `T119-C01-05` | `UDP_STATISTICS` functional definition | Trigger conditions and purpose | Owner / client developer | Semantics unknown |

### 2.6 C-02 — LIVE_MSG

| Request | What to ask for | Must contain | Ask from | If unavailable |
|---|---|---|---|---|
| `T119-C02-02` | Target contract rows for 1129 and 1761 | Namespace, symbol, direction, body, ACK | Owner / vendor | Collision unresolved |
| `T119-C02-03` | Client liveness specification | Timeout, keepalive interval, ACK, disconnect behavior | Owner / client developer | Liveness semantics unknown |
| `T119-C02-04` | Target `CHALLENGE_MAP_END_REQ` semantics | Body and handler for target 1129 | Owner / vendor | Namespace separation unproven |
| `T119-C02-05` | Target `TcpLiveMsgAck` layout | Field-level ACK layout | Owner / vendor | ACK compatibility unproven |

### 2.7 C-04 — Archive opcode misalignment

| Request | What to ask for | Must contain | Ask from | If unavailable |
|---|---|---|---|---|
| `T119-C04-04` | Target tables for 690, 988, 1182, 2045 | Namespace, symbol, direction, body | Owner / vendor | Target numbering unproven |
| `T119-C04-05` | Capybara shop contract | Request/response layout and trigger wire | Owner / vendor | Dead-branch intent unknown |

### 2.8 Vendor alternative

| Request | What to ask for | Must contain | Ask from | If unavailable |
|---|---|---|---|---|
| `T119-X04` | Authoritative vendor SDK / protocol documentation | Versioned schema and serializer spec | Vendor | Use the individual owner requests instead |

---

## 3. OPTIONAL_SUPPORTING_EVIDENCE

These are capture-dependent or corroboration items. They are **not** the first asks; they become necessary at Gate D and at `BODY_VERIFIED`. They require an authorized capture session.

| Request | What to capture | Why it is supporting | Precondition |
|---|---|---|---|
| `T119-B03-05` | Room → Agent → client trace | Shows envelope stripping/rewriting | `B03-01`, `B03-02`, authorized capture |
| `T119-B05-03` | Independent corroboration per candidate | Required for `BODY_VERIFIED` | `B05-01`, `B05-02` |
| `T119-B09-03` | Presence, friend-add, gift-check flows with `remain` | Shows actual client behavior | `B09-01`, `B09-02` |
| `T119-C01-01` | Direction-stamped 2306 | Resolves direction/body observation | `USR01`, authorized capture |
| `T119-C01-04` | Client reaction when 2306 is ignored | Shows whether 2306 affects liveness | `C01-01` |
| `T119-C02-01` | 1129 and 1761 traffic | Shows actual liveness traffic | `USR01`, authorized capture |
| `T119-C04-01` | Archives request/response | Shows target 988/476 flow | `USR01`, authorized capture |
| `T119-C04-02` | Team-point gathering 690 | Shows whether 690 is used | `USR01`, authorized capture |
| `T119-C04-03` | Private Puzzle 2 1182 | Shows target 1182 meaning | `USR01`, authorized capture |
| `T119-C04-06` | Independent corroboration | Required for conflict adjudication | `C04-01` … `C04-03` |

**Capture minimums:** exact client build, full timestamp with timezone, direction per frame, process/session identity, capture method, complete frame bytes, frame-boundary rule, and login state. A capture missing the client build is supporting only.

---

## 4. NOT_REQUIRED_AT_THIS_STAGE

| Item | Reason |
|---|---|
| `T119-X01` — protected client code or decompiled binary | Not authorized; must not bypass protections. Use owner/vendor contract requests instead. |
| `T119-X02` — EAC / XIGNCODE / Wellbia internals | Out of scope and prohibited; provides nothing relevant to protocol compatibility. |
| `T119-X03` — live runtime activation proof | Requires build/run/probe, which this mandate forbids; only relevant after Gates A–D. |
| `T119-A01` … `T119-A08` | Already in the workspace and already used as legacy-source anchors; no action needed. |
| Re-requesting `T119-U01` … `T119-U04` files | They exist. Only provenance or authorization is requested (§1.4). |

---

## 5. Recommended request order

| Order | Request(s) | Why first |
|---:|---|---|
| 1 | `T119-USR01`, `T119-USR03` | Without build identity and authorization, nothing else can be accepted |
| 2 | `T119-USR02` | Binds the CSV to the build; cheap and user-controlled |
| 3 | `T119-B03-01`, `T119-B03-02`, `T119-B03-04` | Unblocks the largest architectural blocker |
| 4 | `T119-B04-01` … `T119-B04-10` (+ `G-01` addendum) | Unblocks all inner dispatch |
| 5 | `T119-B05-01`, `T119-B05-02` | Unblocks body compatibility |
| 6 | `T119-B09-01`, `T119-B09-02`, `T119-B09-04`, `T119-B09-05` | Unblocks Community |
| 7 | `T119-C01-02/03/05`, `T119-C02-02/03/04/05`, `T119-C04-04/05` | Contract-side conflict evidence |
| 8 | Capture requests in §3 | Only after authorization and the contract-side items |

---

## 6. Short request template (owner / vendor)

> Subject: R187237 protocol contract request — [artifact ID]
>
> We are validating compatibility for the R187237 client build **[build number / release label]** (package SHA-256 **[hash]**).
> We request **[artifact name]** in a form that states: namespace, direction, opcode values, field order, field types and widths, signedness, byte order, string encoding, length semantics, optional/conditional fields, ACK requirement, and the exact build it describes.
> This will be used only to assess compatibility. It will not be used to modify, patch, or bypass the client or any protection.
> Please confirm the artifact's version, SHA-256, and chain of custody.

## 7. Short capture authorization checklist

Before any capture, confirm in writing:

- [ ] Exact client build and package hash
- [ ] Capture environment and isolation
- [ ] Capture method and tool
- [ ] Timezone and clock source
- [ ] Process/session identity to record
- [ ] Frame-boundary/length rule
- [ ] Storage location, hash, and custody
- [ ] Confirmation that no protection bypass is involved

---

## 8. Impact summary

| If these are missing | Consequence |
|---|---|
| `USR01` / `USR02` | No target artifact passes provenance; all target claims remain unverified |
| `USR03` | No owner/vendor or capture request can proceed |
| `B03-01` / `B03-02` | B-03 stays UNKNOWN; no cross-process resolver design is justified |
| `B04-*` | B-04 stays UNKNOWN; inner dispatch cannot be assessed |
| `B05-*` | B-05 stays UNKNOWN; no body compatibility |
| `B09-*` | B-09 stays UNKNOWN; Community remains opaque |
| `C01-*` / `C02-*` / `C04-*` | Conflicts remain unresolved; no offline test design is meaningful |

**Implementation Readiness remains NOT ACHIEVED. Task 12 remains NOT APPROVED. Runtime Mapping Approval remains 0.**
