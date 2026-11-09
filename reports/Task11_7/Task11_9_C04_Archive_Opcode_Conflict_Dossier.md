# Task 11.9 — C-04 Legacy Archive Opcode Misalignment Dossier

- **Task:** 11.9 — Authorized Target-Contract Acquisition & Conflict Adjudication
- **Work package:** WP-7 (C-04)
- **Status:** CONFLICT DOSSIER (read-only). C-04 remains **CONFLICT**, newly recorded in Task 11.8 and unchanged here.
- **Date:** 2026-11-09
- **Mode:** STRICT READ-ONLY. No source/config/enum/CSV/runtime change, no build, no run, no probe, no live client/server contact.
- **Rule:** do not fix the enum or change any opcode in this task. C-04 stays open until direct target evidence exists.

---

## 1. Evidence matrix

| # | Item | Evidence | Content | Class |
|---:|---|---|---|---|
| 1 | Enclosing dispatch case | `ClientConnection.cs:1545` | `case Opcodes.eServer_ARCHIVES_GET_USERINFO_REQ:` | SOURCE_VERIFIED |
| 2 | Inner branch | `ClientConnection.cs:1546-1553` | `if (wire == 690) { CapybaraShopHandle.Handle_UserInfo(...); } else { Archives.Handle_GetUserInfo(...); }` | SOURCE_VERIFIED |
| 3 | `wire` assignment | `ClientConnection.cs:404` | `ushort wire = num;` — assigned once, not reassigned before `:1546` | SOURCE_VERIFIED |
| 4 | Legacy ARCHIVES value | `Opcodes.cs:525` | `eServer_ARCHIVES_GET_USERINFO_REQ = 1182,` | SOURCE_VERIFIED |
| 5 | Legacy ARCHIVES ACK | `Opcodes.cs:526` | `eServer_ARCHIVES_GET_USERINFO_ACK = 1885,` | SOURCE_VERIFIED |
| 6 | Target 690 | CSV row 690 | `690,eServer_TEAM_POINT_GATHERING_RECV_PERSONAL_REWARD_REQ,` | TARGET ARTIFACT (unversioned) |
| 7 | Target 1182 | CSV row 1182 | `1182,eServer_PRIVATE_PUZZLE2_GET_MYINFO_REQ,` | TARGET ARTIFACT (unversioned) |
| 8 | Target 988 | CSV row 988 | `988,eServer_ARCHIVES_GET_USERINFO_REQ,` | TARGET ARTIFACT (unversioned) |
| 9 | Legacy 988 | `Opcodes.cs:446` | `eServer_STORAGE_ITEM_LIST_REQ = 988,` | SOURCE_VERIFIED |
| 10 | Target 2045 | CSV row 2045 | `2045,eServer_STANDBY_PURCHASE_DICISION_ADD_LIST_ACK,b4` | TARGET ARTIFACT (unversioned) |
| 11 | Legacy 2045 | `Opcodes.cs:678` | `eServer_RX_1912 = 2045,` (functional UDP_STATISTICS branch) | SOURCE_VERIFIED |
| 12 | Legacy 690 enum | Search `= 690` in `Opcodes.cs` | No legacy enum member equals 690 | SOURCE_VERIFIED (negative) |
| 13 | 690 branch reachability | `:404` + `:1545` + `:1546` | `wire = num`; the case is entered only when `num = 1182`; therefore `wire == 690` is **constant-false** inside this case | SOURCE_VERIFIED (control flow) |
| 14 | 690 handler body | `CapybaraShopHandle.Handle_UserInfo` (cited below) | Reads up to two `Int32` values (`shopNum`, `scheduleNum`) and sends `CapybaraShopUserInfoAck` | SOURCE_VERIFIED |
| 15 | Archives handler body | `Archives.Handle_GetUserInfo` | Calls `Archives_GetUserInfo`, then sends `Archives_UserInfo_ACK` | SOURCE_VERIFIED |
| 16 | Archives ACK writer | `AgentServer/AgentServer.Packet.Send/Archives_UserInfo_ACK.cs:12-21` | Writes `eServer_ARCHIVES_GET_USERINFO_ACK`, `Infos.Count`, then per row `Index`, `ItemNum`, `Count`, `NeedCount`, `IsReceived` | SOURCE_VERIFIED |
| 17 | Observed traffic | All inspected Agent logs | No 690, 988, 1182, or 2045 frame in the 2026-11-08 session | AVAILABLE_BUT_UNVERIFIED (local loopback) |

---

## 2. Source control-flow result

### 2.1 The `wire == 690` branch

```
:403  num = packetReader.ReadLEUInt16();
:404  ushort wire = num;
...
:1545 case Opcodes.eServer_ARCHIVES_GET_USERINFO_REQ:   // legacy value 1182
:1546     if (wire == 690)
:1548         CapybaraShopHandle.Handle_UserInfo(...);
:1552     else
:1553         Archives.Handle_GetUserInfo(...);
```

Because `wire` equals `num`, and the case is entered only when `num == 1182`, the condition `wire == 690` **cannot be true**. The branch is dead code under the current source. This is consistent with Task 11.7 B-01 and Task 11.8 C-04.

### 2.2 What each branch actually does

| Branch | Reads | Sends | Evidence |
|---|---|---|---|
| `wire == 690` (dead) | Up to two `Int32` (`shopNum`, `scheduleNum`) if `Remaining >= 4` | `CapybaraShopUserInfoAck(shopNum, scheduleNum, rows, last)` | `CapybaraShopHandle.Handle_UserInfo` |
| `else` (live for 1182) | No body read; calls `Archives_GetUserInfo(UserNum)` | `Archives_UserInfo_ACK` with count + repeated row fields | `Archives.cs` `Handle_GetUserInfo`; `Archives_UserInfo_ACK.cs:12-21` |

So the dead branch is not merely unreachable; it is **semantically a different operation** (Capybara shop user info) than the enclosing archives case.

### 2.3 What the target numbers mean

| Target wire | Target symbol | Target semantic | Legacy value with same number | Legacy semantic | Conflict? |
|---:|---|---|---:|---|---|
| 690 | `eServer_TEAM_POINT_GATHERING_RECV_PERSONAL_REWARD_REQ` | Team-point gathering personal reward | none | — | **YES** — no legacy handler |
| 1182 | `eServer_PRIVATE_PUZZLE2_GET_MYINFO_REQ` | Private Puzzle 2 my-info | 1182 | `ARCHIVES_GET_USERINFO_REQ` | **YES** — different operation |
| 988 | `eServer_ARCHIVES_GET_USERINFO_REQ` | Archives user info | 988 | `STORAGE_ITEM_LIST_REQ` | **YES** — different operation |
| 2045 | `eServer_STANDBY_PURCHASE_DICISION_ADD_LIST_ACK` | Standby purchase list ACK | 2045 | `eServer_RX_1912` UDP_STATISTICS branch | **YES** — different operation |

The target archives request is 988, but the legacy archives request is 1182. The legacy 1182 collides with target Private Puzzle 2. The legacy 988 collides with target archives. The dead `wire == 690` check points at a target operation that has no legacy enum at all.

### 2.4 Response serializer mismatch risk

- Legacy archives ACK is written as `Opcodes.eServer_ARCHIVES_GET_USERINFO_ACK` = **1885** (`Archives_UserInfo_ACK.cs:12`), with a body shape that starts with `Infos.Count` and repeats five fields per row (`:13-21`).
- Target archives ACK is **476** (`csv` row 476, `eServer_ARCHIVES_GET_USERINFO_ACK`).
- If the target client sends 988 and expects 476, the legacy response (1885) is the wrong wire value regardless of body correctness.
- The target body layout for 476/988 is **UNKNOWN**.

This is a second, independent misalignment from the request-side collision.

---

## 3. Current vs target vs intended vs unknown

| Dimension | Current source | Target R187237 | Legacy enum semantics | Status |
|---|---|---|---|---|
| Archives request wire | 1182 (`Opcodes.cs:525`) | 988 (CSV row 988) | `ARCHIVES_GET_USERINFO_REQ` | **CONFLICT** |
| Archives ACK wire | 1885 (`Opcodes.cs:526`) | 476 (CSV row 476) | `ARCHIVES_GET_USERINFO_ACK` | **CONFLICT** |
| Inner branch | `wire == 690` constant-false | 690 is team-point gathering | no legacy enum 690 | **CONFLICT / DEAD BRANCH** |
| 1182 | archives handler | Private Puzzle 2 | archives | **CONFLICT** |
| 988 | storage item list | archives | storage item list | **CONFLICT** |
| 2045 | UDP_STATISTICS branch | standby purchase ACK | `RX_1912` | **CONFLICT (C-01)** |
| Body compatibility | legacy Archives ACK shape | UNKNOWN | — | **UNKNOWN** |

### Potential intended behavior (not adopted)

One possible explanation is that the legacy source was written against a different client build in which 1182 was archives and 690 was a Capybara-shop variant. That explanation is **not evidence** and is not adopted. It would require a versioned client table or capture showing 690/1182/988 semantics in that build.

---

## 4. C-04 adjudication

| Decision | Result |
|---|---|
| Previous status (Task 11.8) | **CONFLICT** |
| Proposed status | **CONFLICT** (no change) |
| What is newly established | The dead-branch proof is re-confirmed at `:404`/`:1545-1553`; the ACK side is also misaligned (legacy 1885 vs target 476); the dead branch's handler is semantically Capybara shop user info, not archives. |
| What remains unresolved | Which value the target client actually sends for archives user info; the target body layout for 988/476; whether target 690 is ever used in the same flow; whether the target client expects an ACK and with what fields. |
| Why no promotion | No target capture or contract exists for 690/988/1182/2045. The conflict is proven on the legacy side but the target intent is not. C-04 remains CONFLICT until direct target evidence is available. |
| Runtime impact | None. No enum, branch, handler, or opcode change was made or approved. |

---

## 5. Artifacts required to close C-04

| ID | Artifact | Required contents | Owner / authorization | What it proves | What it cannot prove |
|---|---|---|---|---|---|
| T119-C04-01 | Target capture of archives user-info flow | Request wire, response wire, direction, timing, full bodies | Capture authorization | Actual target 988/476 behavior | Legacy handler correctness |
| T119-C04-02 | Target capture of team-point gathering flow | Request wire 690, response wire, body | Capture authorization | Whether 690 is used and how | Archives semantics |
| T119-C04-03 | Target capture of Private Puzzle 2 flow | Request wire 1182, response, body | Capture authorization | Whether target 1182 is Private Puzzle 2 | Archives semantics |
| T119-C04-04 | Target tables for 690, 988, 1182, 2045 | Namespace, symbol, direction, body layout | Owner / vendor | Target numbering and layout | Server behavior |
| T119-C04-05 | Capybara shop contract | Request/response layout and trigger wire | Owner / vendor | Whether the dead branch had a legitimate trigger | Archives mapping |
| T119-C04-06 | Two independent sources per value | Table + capture, or two captures | Owner + capture | Corroboration | Handler correctness |

No artifact in this table was acquired.

---

## 6. Stop-condition statement

No stop condition was triggered. The dossier did not access protected client code, did not run or probe any process, and did not modify any file outside this report. The conflict remains open; no enum or opcode was changed.
