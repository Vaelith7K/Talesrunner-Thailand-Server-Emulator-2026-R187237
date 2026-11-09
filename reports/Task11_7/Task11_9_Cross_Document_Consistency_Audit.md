# Task 11.9 — Cross-Document Consistency Audit

- **Task:** 11.9 — Authorized Target-Contract Acquisition & Conflict Adjudication
- **Work package:** WP-9
- **Status:** AUDIT (read-only). No baseline file was modified.
- **Date:** 2026-11-09
- **Compared:** Task 11.7 (7 artifacts), Task 11.8 (9 artifacts), Task 11.9 (this set)
- **Rule:** no blocker is closed merely because documentation increased. A status changes only when direct evidence answers the blocker's own closure question.

---

## 1. Baseline integrity record

### 1.1 Task 11.7 artifacts

| # | File | Size | Modified | SHA-256 |
|---:|---|---:|---|---|
| 1 | `Task11_7_Architecture_Decision_Record.md` | 5,085 | 2026-11-08 23:21:43 | `17BAA2C469758EBF641117AD16B2940CED4A0636D69ABC1EA6A03097A5012C99` |
| 2 | `Task11_7_Blocker_Register.csv` | 5,584 | 2026-11-08 23:23:01 | `CD9ACA5F4DAAB7522F0E3C8CB42B3DEE851AA7DB7D0B8A14F02A7382068E21B0` |
| 3 | `Task11_7_Evidence_Index.md` | 7,195 | 2026-11-09 00:00:25 | `A21045C91242BB90DC0C6A0468EEEFDB2AA7EDEB14F1B37AD968E5F888C5EB8B` |
| 4 | `Task11_7_Final_Architecture_Baseline.md` | 15,307 | 2026-11-09 00:00:25 | `19E8420792C3C80D99433D46105CEA93C2D3B0522BD0C4108FBECB182835F50B` |
| 5 | `Task11_7_Mapping_Classification_Policy.md` | 6,898 | 2026-11-09 00:00:28 | `D698104160AFE0A44192B9223A5C53CAB9096EEEF524F3EBE57D1258892AF4AC` |
| 6 | `Task11_7_RX_Boundary_Register.csv` | 5,379 | 2026-11-08 23:22:38 | `1C242CF1CFF030F00CB984E456548EE5B47BFCA7FD04C23F4C35A524969BAA13` |
| 7 | `Task11_7_TX_Boundary_Register.csv` | 2,075 | 2026-11-08 23:22:44 | `A573EBE2A06E57B6D4CCD572D827655D6E89D14D662D57D0BFC6F6599B1C63F4` |

### 1.2 Task 11.8 artifacts

| # | File | Size | Modified | SHA-256 |
|---:|---|---:|---|---|
| 1 | `Task11_8_B01_RX_Semantics_Dossier.md` | 19,342 | 2026-11-09 00:17:48 | `85D00A8C59661BBD22E6918934740E36FBF9B68E5764FB9FF43D61AA12CAE2EA` |
| 2 | `Task11_8_B02_PackedAckMap_Inventory.csv` | 18,774 | 2026-11-09 00:18:10 | `A07CC9B33B28617FD90446A831D186339ADB83233D0BD6E35F0B3C268AC98F8B` |
| 3 | `Task11_8_B06_Relay_Scope_Audit.md` | 12,582 | 2026-11-09 00:19:09 | `A4D33DA7F80A43244494B437D91105A8543A94CAE787F4A98308092BF9AB3AB3` |
| 4 | `Task11_8_B07_Profile_Design_Options.md` | 12,765 | 2026-11-09 00:19:46 | `A4C814EEF8A964290C4DAE71FE88D0299A90974DE37BF64633C50F09526D4C97` |
| 5 | `Task11_8_B10_Diagnostic_Truth_Table.md` | 9,326 | 2026-11-09 00:18:25 | `409C12F962AD8A5E9C0F986953E02C09779BAAE9639A69EF884DFA655F01D6C6` |
| 6 | `Task11_8_Conflict_Dossiers.md` | 16,691 | 2026-11-09 00:18:49 | `A865F0D81EFFA4D5FD9F50BEB7B10099CAD8E0D8393D7EB8D1169FC177D772EE` |
| 7 | `Task11_8_Cross_Document_Consistency_Audit.md` | 13,700 | 2026-11-09 00:20:30 | `48B0038B7ACF5A075A2BA730C880F474CC268A3BCD2BEE5FEEB0C969591625D4` |
| 8 | `Task11_8_External_Artifact_Request_Pack.md` | 17,303 | 2026-11-09 00:19:30 | `E78E3260E65913CAA023E3280FCAE6A5E0B45FED7F13983C5FD5A35195ED41BC` |
| 9 | `Task11_8_Final_Closeout.md` | 9,302 | 2026-11-09 00:20:25 | `819C0F0452A54EA4AB734A61095466060F9B6EFD696D026D2AEC159EFC31785C` |

**Result:** all 7 Task 11.7 and all 9 Task 11.8 artifacts exist. No Task 11.7/11.8 file was modified by Task 11.9. All hashes above are the pre-Task-11.9 values, re-verified during baseline integrity.

### 1.3 Key runtime artifacts

| File | Size | Modified | SHA-256 |
|---|---:|---|---|
| `bin/Logs/Agent/protocol_dump.tsv` | 25,719 | 2026-11-08 05:40:17 | `E4A5646D8D88F34B104803AECC32CCA63AB0C96C8A55D0B433AA4080ED122903` |
| `bin/Logs/Agent/intercept.txt` | 28,889 | 2026-11-08 05:40:17 | `41465E2EEF6B53E2979D6871F24E7DDCA334EEBC67C7BDDF582B1F1D6673D49B` |
| `bin/Logs/Agent/opcodes_seen.tsv` | 1,124 | 2026-11-08 05:39:31 | `E5AA8E175DB39368C8612CA9EB1FA60308ACEEC9DEA0817AE52B778C91D7DE89` |
| `bin/Logs/Agent/Warning/20261108_053115_Agent.log` | 5,261 | 2026-11-08 05:40:17 | `92F95641CC3310188DCCC3E52D03DC8312C4A44DAB988B62A9AABCD88E95D390` |
| `bin/Logs/Agent/Info/20261108_053115_Agent.log` | 9,610 | 2026-11-08 05:40:17 | `FA1143F6AFC6371AF779C5B5B3AE2393DAA57DDE092B81CBD246398ADC0ADB97` |
| `csv/trgame_unpacked_opcode.csv` | 111,003 | 2026-11-08 10:48:06 | `BCC1FDFA3C40485A216CC2F54D398556BCA64FFA90E3359B3DF0B34A7E1198F0` |
| `bin/NetMsg.dll` | 17,920 | 2026-10-28 15:45:44 | `4B1956A346CAEEBFA96C355DDE67C2798041DA34B9F59CC59C535AD8ED084EFC` |
| `packages/NetMsg.dll` | 17,920 | 2026-10-28 15:45:44 | `4B1956A346CAEEBFA96C355DDE67C2798041DA34B9F59CC59C535AD8ED084EFC` |

---

## 2. Blocker status reconciliation (B-01 … B-10)

| ID | Task 11.7 status | Task 11.9 evidence | Status after Task 11.9 | Change? |
|---|---|---|---|---|
| B-01 | CONFLICT | `wire = num` at `:404`; 690 branch constant-false at `:1546`; no resolver found | **CONFLICT** | No |
| B-02 | CONFIRMED (gap) | Task 11.8 counts unchanged; no new PAM evidence | **CONFIRMED (gap)** | No |
| B-03 | UNKNOWN | `AG_TO_RM_TO_User` body and 2-byte `RMProtocol` selector source-verified; `NetMsg.Room` still compiled-only; no serializer binding | **UNKNOWN** | No |
| B-04 | UNKNOWN | 9 inner dispatch sites + `eRoom` widths confirmed; 0 target inner tables | **UNKNOWN** | No |
| B-05 | UNKNOWN | CSV `Wire` remains signature-only; 0 field-level layouts | **UNKNOWN** | No |
| B-06 | UNKNOWN | Not in Task 11.9 scope; no new evidence | **UNKNOWN** | No |
| B-07 | CONFIRMED (gap) | Login version `num = 2498` is read and logged only; the `1.3.5.1_rel_...` field is used as the hash-check string, not stored as a profile carrier | **CONFIRMED (gap)** | No |
| B-08 | CONFIRMED (dependency) | 1761 post-login reaches generic ignore; 1129 never observed; liveness refresh still unproven | **CONFIRMED (dependency)** | No |
| B-09 | UNKNOWN | Community namespace separation and framing source-verified; target `remain` contract still absent | **UNKNOWN** | No |
| B-10 | CONFIRMED (gap) | Not in Task 11.9 scope; no new diagnostic evidence | **CONFIRMED (gap)** | No |

**Blocker status changes: 0.**

---

## 3. Conflict status reconciliation (C-01 … C-04)

| ID | Task 11.7/11.8 status | Task 11.9 evidence | Status after Task 11.9 | Change? |
|---|---|---|---|---|
| C-01 | CONFLICT | 2306 observed C→S, 51 bytes, post-login; no `case` 2306; generic ignore `remain=49`; handler keyed on 2045; target 2045 is standby ACK | **CONFLICT** | No |
| C-02 | CONFLICT | 1761 observed C→S pre/post-login; pre-login dropped; post-login ignored `remain=1`; 1129 not observed; case at `:630` unreachable from 1761 | **CONFLICT** | No |
| C-03 | CONFIRMED (dead code) | Not in Task 11.9 scope; zero `TcpLiveMsgAck` instantiation retained | **CONFIRMED (dead code)** | No |
| C-04 | CONFLICT (new in 11.8) | 690 branch constant-false re-confirmed; target 988/476 vs legacy 1182/1885; dead branch calls Capybara shop handler | **CONFLICT** | No |

**Conflict status changes: 0.** C-04 remains a Task 11.8 record, not modified.

### 3.1 Status-change record requirement

Because **no** blocker or conflict changed status, there is no previous-status → proposed-status transition to justify. For completeness, every status above retains:

| Field | Value |
|---|---|
| Previous status | Same as Task 11.7 (or Task 11.8 for C-04) |
| Proposed status | **No change** |
| Exact evidence | See the evidence column in §2/§3 and the dossiers |
| SourcePath:Line / artifact reference | Cited inline in §2/§3 and in each dossier |
| Reason for change | **None — closure criteria not met** |
| Remaining uncertainty | Listed in each dossier and in the Final Closeout §1.3–§1.4 |

---

## 4. New observational evidence register

These items are **new observations from pre-existing files**, not new authoritative artifacts. They do not change any status.

| ID | Observation | Source | Class | Status effect |
|---|---|---|---|---|
| N-01 | 1761 is C→S at pre-login, len 3, hex `E1-06-00` | `protocol_dump.tsv:5` | AVAILABLE_BUT_UNVERIFIED | None |
| N-02 | 1761 is C→S post-login, len 3, hex `E1-06-08` / `E1-06-10` / `E1-06-01` | `protocol_dump.tsv:22,29,55,60` | AVAILABLE_BUT_UNVERIFIED | None |
| N-03 | Post-login 1761 reaches `LobbyUnhandledHandle` default and logs `remain=1` | Info log 05:32:04.564, etc. | AVAILABLE_BUT_UNVERIFIED | Confirms C-02 current behavior; no status change |
| N-04 | 2306 is C→S, len 51, post-login, hex starts `02-09-E4-A6-EF-6A…` | `protocol_dump.tsv:31,92`; Warning log `:17,50` | AVAILABLE_BUT_UNVERIFIED | Confirms C-01 direction observation; no status change |
| N-05 | Post-login 2306 reaches `LobbyUnhandledHandle` default and logs `remain=49` | Info log 05:32:15.865, 05:40:17.201 | AVAILABLE_BUT_UNVERIFIED | Confirms no handler; no status change |
| N-06 | No 1129, 2045, 690, 988, or 1182 frame appears in the inspected logs | All Agent logs | AVAILABLE_BUT_UNVERIFIED | Keeps liveness and archive conflicts open |
| N-07 | Login version `num = 2498` is logged; the `1.3.5.1_rel_2a7368…` string is the hash-check string | Info log 05:32:04.383; `LoginHandle.cs:302-336` | SOURCE_VERIFIED + local log | Supports B-07 gap wording; no status change |
| N-08 | Community `eCommunityAgentOpcode` and Agent `eCommunityProtocol` reuse numeric values with different meanings; `eCommunityProtocol` duplicates 18 | `eCommunityAgentOpcode.cs`; `eCommunityProtocol.cs` | SOURCE_VERIFIED | Supports B-09 namespace separation; no status change |

---

## 5. Mapping candidate reconciliation

`Task11_7_Mapping_Classification_Policy.md:43-61` lists **17** candidate operations. Task 11.9 rechecks the same set and does not add or promote any.

| Stage | Count after Task 11.8 | Count after Task 11.9 | Change? |
|---|---:|---:|---|
| DISCOVERED only | 0 | 0 | No |
| NAME_MATCHED | 16 | 16 | No |
| ROUTING_VERIFIED | 0 | 0 | No |
| BODY_VERIFIED | 0 | 0 | No |
| OFFLINE_TESTED | 0 | 0 | No |
| APPROVED_FOR_RUNTIME | 0 | 0 | No |
| UNKNOWN-DIRECTION / CONFLICT | 1 (`UDP_STATISTICS_NOTIFY`) | 1 (`UDP_STATISTICS_NOTIFY`) | No |

**Mappings above NAME_MATCHED: 0.** **Runtime approvals: 0.**

The B-05 register tracks 29 packet-level rows: the 17 candidate operations expanded across their REQ/ACK legs, plus the C-01/C-02/C-04 conflict wires and the five PAM identity candidates. This is **not** a candidate-count change and **not** a promotion.

---

## 6. Discrepancy register carry-forward (D-01 … D-10) and new items

| ID | Prior statement | Current finding | Classification | Blocker change? | Action needed |
|---|---|---|---|---|---|
| D-01 | `ProtocolDump` path `AgentServer/AgentServer/Network/ProtocolDump.cs` | Actual `AgentServer/AgentServer.Network/ProtocolDump.cs` | Wording correction | No | None |
| D-02 | "No serializer config in repo" | Inline Akka configs exist; no explicit serializer binding | Wording correction | No | Confirm B-03 wording |
| D-03 | Pipeline order sanity → sequence → switch | Whitelist at `:422-426` sits between sanity and sequence | Ordering correction | No | None |
| D-04 | "LBS relay producer" | LBS = hash-check + Agent control; Relay = UDP relay | Scope correction | No | Confirm B-06 wording |
| D-05 | 5 identity candidates | 5 dictionary + 1 outside-dictionary (`CASH_POINT_REQ` 2381) | Count refinement | No | Confirm counting convention |
| D-06 | 12 int-count overrides implied reachable | 12 declared, 11 reachable; N11 shadowed | Refinement | No | None |
| D-07 | Baseline omits pre-login whitelist | Whitelist at `:422-426` | Documentation correction | No | None |
| D-08 | `ProtocolDump.Unhandled` phase label not discussed | Hard-codes `isLogin: true` at `ProtocolDump.cs:30` | Diagnostic detail | No | None |
| D-09 | 322/699/648 live gate not discussed | `live` = `wire == 322` OR `server == 699` OR `server == 648` at `:49` | Diagnostic detail | No | None |
| D-10 | 690 branch status not separately recorded | Constant-false; target 690/1182/988 mismatch | New conflict C-04 | No blocker change | Target evidence |
| **D-11** | Community framing described only as "offset 4 / offset 8" | Active Akka path uses 4-byte frame length + 4-byte CRC (`ClientConnection.cs:54-98`, `:147-159`); a separate `IConnection2.cs` uses a 2-byte length deframe but is not the inspected Akka path | **New documentation clarification** | No | State the exact path in future B-09 work; do not treat the two deframes as interchangeable |
| **D-12** | Login version handling previously summarized as "version read/logged/not stored" | Confirmed: `num` is logged at `LoginHandle.cs:321`; the long `1.3.5.1_rel_...` string is a separate Big5 string used by `ServerSettingHolder.HashList` (`:330`) | **Wording confirmation** | No | Keep B-07 gap wording precise: the hash-check string is not a profile carrier |

**No discrepancy changes a blocker or conflict status.**

---

## 7. Baseline wording that must not be silently changed

| Item | Required retained wording |
|---|---|
| Audit Closure | **ACHIEVED (conditional)** — condition: B-03/B-04/B-05/B-09 remain UNKNOWN and C-01/C-02/C-04 remain CONFLICT; 0 target artifacts acquired |
| Implementation Readiness | **NOT ACHIEVED** |
| Task 12 | **NOT APPROVED** |
| Runtime Mapping Approval | **0** |
| Mappings above NAME_MATCHED | **0** |
| C-04 origin | Newly recorded in Task 11.8, not a Task 11.7 baseline item |
| C-03 | **CONFIRMED (dead code)** — do not cite `TcpLiveMsgAck` as proof of LIVE_MSG TX |

---

## 8. Consistency verdict

| Check | Result |
|---|---|
| All Task 11.7 artifacts present | **PASS** (7/7) |
| All Task 11.8 artifacts present | **PASS** (9/9) |
| Task 11.7/11.8 files modified | **NONE** |
| Blocker statuses consistent with baseline | **PASS** (0 changes) |
| Conflict statuses consistent with baseline | **PASS** (0 changes) |
| Candidate count consistent | **PASS** (17 operations; 0 promotions) |
| Runtime approvals introduced | **NONE** |
| New authoritative target artifacts | **0** |
| New observational evidence recorded without promotion | **PASS** (N-01…N-08) |
| Discrepancies explained | **PASS** (D-01…D-12; no silent baseline edit) |

**Task 11.9 is internally consistent with Task 11.7 and Task 11.8.**
