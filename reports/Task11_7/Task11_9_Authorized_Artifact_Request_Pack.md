# Task 11.9 — Authorized Artifact Request Pack

- **Task:** 11.9 — Authorized Target-Contract Acquisition & Conflict Adjudication
- **Work package:** WP-8
- **Status:** EVIDENCE REQUEST PLAN (read-only). **No artifact in this pack was acquired.**
- **Date:** 2026-11-09
- **Mode:** STRICT READ-ONLY. No download, decompilation, decryption, patching, live capture, client modification, or EAC/XIGNCODE/Wellbia interaction was performed.
- **Rule:** no simulated artifact may stand in for real evidence. Each request states what it proves and what it cannot prove.

---

## 0. Request status summary

| Group | Count | Meaning |
|---|---:|---|
| **ALREADY_AVAILABLE** | 8 | Present in the workspace and already inspected; usable only within its class |
| **AVAILABLE_BUT_UNVERIFIED** | 4 | Present but lacks verifiable target version/provenance or is compiled-only |
| **USER_MUST_PROVIDE** | 3 | Requires a user/owner declaration or authorization |
| **OWNER_REQUEST_REQUIRED** | 16 | Requires the project owner, vendor, or client developer |
| **NOT_OBTAINABLE_FROM_CURRENT_WORKSPACE** | 4 | Outside the read-only mandate; requires separate authorization |
| **Total requests** | **35** | None acquired in Task 11.9 |

Authorization labels:

- **OWNER** — project owner approval required.
- **VENDOR** — upstream/vendor or binary owner required.
- **CAPTURE** — authorized capture session with a test client required.
- **USER** — a user/owner declaration or written authorization required.
- **NONE-YET** — not obtainable under the current read-only mandate.

---

## 1. ALREADY_AVAILABLE

These files exist and were inspected read-only. They support source-level reasoning but cannot close any target-contract blocker by themselves.

| Artifact ID | Related blocker | Requested artifact | Required contents | Expected owner | Version requirement | Why needed | What it proves | What it cannot prove | Authorization |
|---|---|---|---|---|---|---|---|---|---|
| T119-A01 | B-03/B-04/B-05/B-09/C-01/C-02/C-04 | Agent `ClientConnection.cs` | RX pipeline, dispatch, PAM/LUH call sites | Workspace | Legacy source | Establish current behavior | Legacy dispatch and gate behavior | Target behavior | ALREADY_AVAILABLE |
| T119-A02 | B-03 | `RoomServer/AgentServer.cs`, `RoomServer/Account.cs`, `AG_TO_RM_TO_User.cs` | Room dispatch, SendAsync, envelope fields | Workspace | Legacy source | Establish envelope shape | Partial Agent→Room envelope | Serializer contract | ALREADY_AVAILABLE |
| T119-A03 | B-04 | Nine inner enums and dispatch sites | Widths, values, handlers | Workspace | Legacy source | Establish inner read widths | Legacy widths and tables | Target inner tables | ALREADY_AVAILABLE |
| T119-A04 | B-09 | Community `ClientConnection.cs`, `CommonHandle.cs`, `NetPacket.cs` | Framing, `remain`, CRC, dispatch | Workspace | Legacy source | Establish legacy Community framing | Legacy framing and namespace separation | Target Community contract | ALREADY_AVAILABLE |
| T119-A05 | B-05 | Candidate handlers and ACK writers | Current reads/writes for candidate ops | Workspace | Legacy source | Compare legacy body expectations | Legacy body behavior | Target body layout | ALREADY_AVAILABLE |
| T119-A06 | C-01/C-02/C-04 | `Opcodes.cs` (Agent and Room) | Enum values and declarations | Workspace | Legacy source | Establish legacy numeric identities | Legacy values | Target values | ALREADY_AVAILABLE |
| T119-A07 | B-03/B-04/B-05/B-09 | Task 11.7/11.8 reports | Baselines, blocker register, policy, dossiers | Workspace reports | Task 11.7/11.8 | Preserve audit continuity | Prior findings and statuses | New target evidence | ALREADY_AVAILABLE |
| T119-A08 | C-01/C-02/C-04 | Task 11.8 External Artifact Request Pack | Prior request definitions | Workspace reports | Task 11.8 | Avoid duplicate requests | Prior scope | Acquisition | ALREADY_AVAILABLE |

---

## 2. AVAILABLE_BUT_UNVERIFIED

| Artifact ID | Related blocker | Requested artifact | Required contents | Expected owner | Version requirement | Why needed | What it proves | What it cannot prove | Authorization |
|---|---|---|---|---|---|---|---|---|---|
| T119-U01 | B-05/C-01/C-02/C-04 | `csv/trgame_unpacked_opcode.csv` | `Opcode,Name,Wire` rows | Workspace | **No version header; R187237 binding unproven** | Only flat target table present | Numeric symbol list and signature tokens | Field layout, direction, namespace, version identity | AVAILABLE_BUT_UNVERIFIED |
| T119-U02 | C-01/C-02 | `bin/Logs/Agent/protocol_dump.tsv`, `intercept.txt`, `opcodes_seen.tsv` | Direction, wire, len, hex | Workspace logs | Local loopback, 2026-11-08 | Observational evidence for 1761/2306 | Local direction and dispatch | Authoritative R187237 behavior | AVAILABLE_BUT_UNVERIFIED |
| T119-U03 | C-01/C-02 | `bin/Logs/Agent/Warning/20261108_053115_Agent.log` and `bin/Logs/Agent/Info/20261108_053115_Agent.log` | RX and ignore records | Workspace logs | Local loopback, 2026-11-08 | Confirm actual dispatch path | 1761/2306 reached generic ignore | Target intent or ACK requirement | AVAILABLE_BUT_UNVERIFIED |
| T119-U04 | B-03 | `bin/NetMsg.dll`, `packages/NetMsg.dll` | Compiled `NetMsg.Room` types | Workspace / vendor | SHA-256 `4B1956A…84EFC`; no readable version metadata | Envelope types referenced | Existence and reference path | Type contract; serializer; byte preservation | AVAILABLE_BUT_UNVERIFIED (binary inspection not performed) |

---

## 3. USER_MUST_PROVIDE

| Artifact ID | Related blocker | Requested artifact | Required contents | Expected owner | Version requirement | Why needed | What it proves | What it cannot prove | Authorization |
|---|---|---|---|---|---|---|---|---|---|
| T119-USR01 | All | Written declaration of the exact target client build | Build number, release label, hash of the client package or opcode table | User | Must match R187237 | Tie every target artifact to one build | Provenance | Contract correctness | USER |
| T119-USR02 | All | Provenance statement for `trgame_unpacked_opcode.csv` | Source tool, extraction date, client build, hash | User / owner | R187237 | The CSV currently has no version header | Whether the CSV is authoritative | Field semantics | USER |
| T119-USR03 | All | Authorization decision for owner/vendor requests and captures | Which requests are approved, by whom, under what isolation | User | N/A | No acquisition can proceed without approval | Legal/scope basis | Technical content | USER |

---

## 4. OWNER_REQUEST_REQUIRED

### 4.1 B-03 — Room ↔ Agent contract

| Artifact ID | Related blocker | Requested artifact | Required contents | Expected owner | Version requirement | Why needed | What it proves | What it cannot prove | Authorization |
|---|---|---|---|---|---|---|---|---|---|
| T119-B03-01 | B-03 | `NetMsg.Room` source or authoritative type contract | `RM_Packet`, `RMProtocol`, `AgentConnectRequest/Response`, `AG_TO_RM_TO_User`, `AG_TO_RM_TO_User_OnlyMe`, `RM_KickPlayer_REQ` with types and numeric values | Owner / vendor | Must match deployed Agent and Room | Envelope selector and payload fields are compiled-only | Field order and selector values | Client body layout | OWNER / VENDOR |
| T119-B03-02 | B-03 | Akka serializer binding / HOCON | `serializers` block or `SerializerBinding`, serializer class, manifest, byte[] handling | Owner / vendor | Must match deployed runtime | No binding found in repo | Wire preservation and type resolution | Target client acceptance | OWNER / VENDOR |
| T119-B03-03 | B-03 | Per-recipient copy/ownership evidence | Code or test showing shared vs copied byte[] | Owner | Deployed build | Broadcast safety unresolved | Copy semantics | Handler semantics | OWNER |
| T119-B03-04 | B-03 | Deployment identity | Assembly version/hash of `NetMsg.dll` on each host | Owner / operator | Must match runtime | Same DLL path is not proof of same build | Version compatibility | Contract correctness | OWNER |
| T119-B03-05 | B-03 | Authorized Room→Agent→client trace | Direction-stamped end-to-end packet trace | Owner + capture | R187237 | Proves envelope stripping/rewriting | Actual path | Client acceptance | CAPTURE |

### 4.2 B-04 — Target inner namespace tables

| Artifact ID | Related blocker | Requested artifact | Required contents | Expected owner | Version requirement | Why needed | What it proves | What it cannot prove | Authorization |
|---|---|---|---|---|---|---|---|---|---|
| T119-B04-01 | B-04 | Target `eCommunityProtocol` table | Values, width, direction per member | Owner / vendor | R187237 | Agent inner dispatch cannot be resolved | Target inner numbering | Body layout | OWNER / VENDOR |
| T119-B04-02 | B-04 | Target `eMyRoomProtocol` table | Values, width, direction | Owner / vendor | R187237 | Same | Target inner numbering | Body layout | OWNER / VENDOR |
| T119-B04-03 | B-04 | Target `FarmProtocol` table | Values, width, direction | Owner / vendor | R187237 | Same | Target inner numbering | Body layout | OWNER / VENDOR |
| T119-B04-04 | B-04 | Target `eShuProtocol` table | Values, **confirm 8-bit width**, direction | Owner / vendor | R187237 | Source reads one byte | Target width | Body layout | OWNER / VENDOR |
| T119-B04-05 | B-04 | Target `ePartyProtocol` table | Values, **confirm 8-bit width**, direction | Owner / vendor | R187237 | Source reads one byte | Target width | Body layout | OWNER / VENDOR |
| T119-B04-06 | B-04 | Target `eGuildProtocol` table | Values, width, direction | Owner / vendor | R187237 | Agent inner dispatch | Target inner numbering | Body layout | OWNER / VENDOR |
| T119-B04-07 | B-04 | Target `eTalesMarbleProtocol` table | Values, **confirm 32-bit width**, direction | Owner / vendor | R187237 | Source reads four bytes | Target width | Body layout | OWNER / VENDOR |
| T119-B04-08 | B-04 | Target `eThankOfferingProtocol` table | Values, width, direction | Owner / vendor | R187237 | Agent inner dispatch | Target inner numbering | Body layout | OWNER / VENDOR |
| T119-B04-09 | B-04 | Target `GuildPlantProtocol` table | Values, width, direction | Owner / vendor | R187237 | Agent inner dispatch | Target inner numbering | Body layout | OWNER / VENDOR |
| T119-B04-10 | B-04 | Target `eRoom` / `RoomOpcodes` table | Values, width, direction, wrapped vs unwrapped framing | Owner / vendor | R187237 | Room dispatch and wrapper | Target Room numbering | Body layout | OWNER / VENDOR |

### 4.3 B-05 — Field-level body layouts

| Artifact ID | Related blocker | Requested artifact | Required contents | Expected owner | Version requirement | Why needed | What it proves | What it cannot prove | Authorization |
|---|---|---|---|---|---|---|---|---|---|
| T119-B05-01 | B-05 | Field-level body layouts for the 17 candidate operations | Offset, width, signedness, endianness, terminator, optionality, variable-length rule, truncation behavior | Owner / client developer | R187237 | CSV `Wire` is signature-only | Target body contract | Runtime acceptance | OWNER |
| T119-B05-02 | B-05 | Body layouts for conflict wires 690, 988, 1129, 1182, 1761, 2045, 2306 | Same detail as above | Owner / client developer | R187237 | Conflict bodies unknown | Target body contract | Handler correctness | OWNER |
| T119-B05-03 | B-05 | Independent corroboration | Capture + table, or two independent captures, per candidate | Owner + capture | R187237 | Single source is insufficient | Corroborated layout | Runtime activation | CAPTURE |

### 4.4 B-09 — Community contract

| Artifact ID | Related blocker | Requested artifact | Required contents | Expected owner | Version requirement | Why needed | What it proves | What it cannot prove | Authorization |
|---|---|---|---|---|---|---|---|---|---|
| T119-B09-01 | B-09 | Target Community opcode table | Values, width, direction | Owner / vendor | R187237 | Separate namespace from Agent | Target numbering | Inner payload | OWNER / VENDOR |
| T119-B09-02 | B-09 | Target `remain` contract | Inner namespace, width, direction, length semantics, field layout | Owner / capture | R187237 | `remain` is forwarded opaque | What `remain` carries | Server writer correctness | OWNER / CAPTURE |
| T119-B09-03 | B-09 | Community capture | Presence, friend-add, gift-check flows with `remain` bytes | Capture | R187237 | No target capture exists | Client behavior | Forwarder correctness | CAPTURE |
| T119-B09-04 | B-09 | CRC/length specification | Polynomial, coverage, frame-length semantics | Owner / vendor | R187237 | Framing is legacy-side only | Frame compatibility | Inner opcode identity | OWNER / VENDOR |
| T119-B09-05 | B-09 | Target gift-check ACK layout | Field-level layout for `18` / `CHECK_GIFT` | Owner | R187237 | `NP_Hex("120000000000")` is unproven | ACK compatibility | Other Community ops | OWNER |

### 4.5 C-01 — UDP_STATISTICS_NOTIFY

| Artifact ID | Related blocker | Requested artifact | Required contents | Expected owner | Version requirement | Why needed | What it proves | What it cannot prove | Authorization |
|---|---|---|---|---|---|---|---|---|---|
| T119-C01-01 | C-01 | Direction-stamped target capture of 2306 | Process/transport, timing, full 51-byte body, response | Capture | R187237 | Observed only on local loopback | Target direction and timing | Intended semantic | CAPTURE |
| T119-C01-02 | C-01 | Target contract entry for 2306 | Namespace, direction, body, ACK requirement | Owner / vendor | R187237 | CSV row alone has no direction/body | Target wire contract | Server behavior | OWNER / VENDOR |
| T119-C01-03 | C-01 | Target contract entry for 2045 | Symbol, direction, body, process | Owner / vendor | R187237 | Legacy handler keys on 2045 | Whether 2045 still exists | Relationship to 2306 | OWNER / VENDOR |
| T119-C01-04 | C-01 | Client behavior with no response | Trace after 2306 is ignored | Capture | R187237 | Unknown whether 2306 affects liveness/logout | Client reaction | Other side effects | CAPTURE |
| T119-C01-05 | C-01 | `UDP_STATISTICS` functional definition | Trigger conditions and purpose | Owner / client developer | R187237 | Name alone is not semantics | Intended purpose | Wire compatibility | OWNER |

### 4.6 C-02 — LIVE_MSG

| Artifact ID | Related blocker | Requested artifact | Required contents | Expected owner | Version requirement | Why needed | What it proves | What it cannot prove | Authorization |
|---|---|---|---|---|---|---|---|---|---|
| T119-C02-01 | C-02 | Target capture of 1129 and 1761 | Direction, timing, body, response, phase | Capture | R187237 | Only 1761 was observed locally | Actual client liveness traffic | Server correctness | CAPTURE |
| T119-C02-02 | C-02 | Target contract rows for 1129 and 1761 | Namespace, symbol, direction, body, ACK | Owner / vendor | R187237 | 1129/1761 collision unresolved | Target wire contract | Runtime activation | OWNER / VENDOR |
| T119-C02-03 | C-02 | Client liveness specification | Timeout, keepalive interval, ACK, disconnect behavior | Owner / client developer | R187237 | `LastPingTime` chain unproven | Intended liveness semantics | Wire identity | OWNER |
| T119-C02-04 | C-02 | Target `CHALLENGE_MAP_END_REQ` semantics | Body and handler for target 1129 | Owner / vendor | R187237 | Proves namespace separation | Target 1129 meaning | Liveness mapping | OWNER / VENDOR |
| T119-C02-05 | C-02 | Target `TcpLiveMsgAck` layout | Field-level ACK layout | Owner / vendor | R187237 | ACK class is dead code | ACK compatibility | Liveness trigger identity | OWNER / VENDOR |

### 4.7 C-04 — Archive opcode misalignment

| Artifact ID | Related blocker | Requested artifact | Required contents | Expected owner | Version requirement | Why needed | What it proves | What it cannot prove | Authorization |
|---|---|---|---|---|---|---|---|---|---|
| T119-C04-01 | C-04 | Target archives user-info capture | Request/response wires, direction, bodies | Capture | R187237 | Legacy 1182/1885 vs target 988/476 | Actual target flow | Handler correctness | CAPTURE |
| T119-C04-02 | C-04 | Target team-point gathering capture | Wire 690, response, body | Capture | R187237 | Dead `wire == 690` branch | Whether 690 is used | Archives semantics | CAPTURE |
| T119-C04-03 | C-04 | Target Private Puzzle 2 capture | Wire 1182, response, body | Capture | R187237 | Legacy 1182 collision | Target 1182 meaning | Archives semantics | CAPTURE |
| T119-C04-04 | C-04 | Target tables for 690/988/1182/2045 | Namespace, symbol, direction, body | Owner / vendor | R187237 | CSV rows alone are insufficient | Target numbering | Server behavior | OWNER / VENDOR |
| T119-C04-05 | C-04 | Capybara shop contract | Request/response layout and trigger | Owner / vendor | R187237 | Dead branch calls Capybara handler | Whether the branch had a trigger | Archives mapping | OWNER / VENDOR |
| T119-C04-06 | C-04 | Independent corroboration | Table + capture, or two captures | Owner + capture | R187237 | One source is insufficient | Corroboration | Handler correctness | CAPTURE |

---

## 5. NOT_OBTAINABLE_FROM_CURRENT_WORKSPACE

| Artifact ID | Related blocker | Requested artifact | Required contents | Expected owner | Version requirement | Why needed | What it proves | What it cannot prove | Authorization |
|---|---|---|---|---|---|---|---|---|---|
| T119-X01 | B-03/B-04/B-05 | Protected client code or decompiled client binary | Opcode tables, handlers, body layouts | Client owner | R187237 | Only direct client contract could settle body/namespace questions | Target contract | Server correctness | NONE-YET — requires separate written authorization; must not bypass protections |
| T119-X02 | All | EAC / XIGNCODE / Wellbia internals | Anti-cheat or protection internals | N/A | N/A | **Out of scope and prohibited** | Nothing relevant | Nothing | NONE-YET — prohibited |
| T119-X03 | C-01/C-02/C-04 | Live runtime activation proof | Server/client running with a mapping active | Owner + capture | R187237 | Would prove runtime behavior | Activation result | Contract proof | NONE-YET — no build/run/probe under this mandate |
| T119-X04 | B-03/B-09/B-05 | Authoritative vendor SDK / protocol documentation | Versioned schema and serializer spec | Vendor | R187237 | Workspace has no target schema | Contract | Runtime behavior | NONE-YET — vendor request required |

---

## 6. Acquisition status and stop-condition note

| Statement | Value |
|---|---|
| Artifacts acquired in Task 11.9 | **0** |
| Downloads performed | **0** |
| Decompilations performed | **0** |
| Captures performed | **0** |
| Runtime probes performed | **0** |
| Files modified outside this report set | **0** |

No request in this pack is acquirable under the current read-only mandate. Every item remains a request. The next action is **user/owner authorization**, not automatic acquisition.

---

## 7. What no single artifact can prove

- A name match cannot prove body compatibility.
- A numeric match cannot prove namespace identity.
- A capture proves client behavior, not server correctness.
- A client table proves numbering, not handler semantics.
- A decompiled DLL proves a contract, not runtime activation.
- No single artifact can move a mapping above `NAME_MATCHED`; `ROUTING_VERIFIED` requires end-to-end dispatch proof, and `BODY_VERIFIED` requires field-level layout plus corroboration.

**Task 12 remains NOT APPROVED. Runtime Mapping Approval remains 0.**
