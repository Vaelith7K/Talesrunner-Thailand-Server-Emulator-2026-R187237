# Task 11.7 — Mapping Classification Policy

Status: FINAL (read-only policy)
Scope: every RX and TX opcode mapping considered for R187237 compatibility.

---

## 1. Stage Definition

| Stage | Meaning | Minimum evidence required to enter |
|---|---|---|
| **DISCOVERED** | A numeric value was observed in CSV, enum, capture, or source | one citable occurrence |
| **NAME_MATCHED** | Client CSV symbol and legacy symbol denote the same protocol operation | CSV row + legacy enum member + identical symbol semantics |
| **ROUTING_VERIFIED** | The value provably reaches the intended handler at runtime | dispatch path proven end-to-end, including resolver placement, whitelist domain, and fallback ordering |
| **BODY_VERIFIED** | Field-level layout of the packet is proven | field-by-field layout from client binary or capture, with offsets, widths, signedness, and terminators |
| **OFFLINE_TESTED** | The mapping was exercised without live client risk | recorded test artifact |
| **APPROVED_FOR_RUNTIME** | Explicit approval to activate | BODY_VERIFIED + OFFLINE_TESTED + rollback plan + isolation plan + owner approval |

Special states:

- **HOLD** — not to be actioned; evidence insufficient or risk unacceptable.
- **REJECTED** — proven wrong or unsafe.

---

## 2. Non-Negotiable Rules

1. Exact symbol match is **not** body compatibility.
2. Routing verified is **not** safe activation.
3. A server TX capture does **not** prove the client parsed the packet.
4. Side effects must be audited at branch and transaction level before approval.
5. Unknown wire must **not** be passed through arbitrarily.
6. Identity mapping requires an explicit `ExplicitIdentityFlag`; numeric equality alone is insufficient.
7. A dispatch `case` existing does **not** imply routing is verified: dispatch is keyed on the **raw** value (`ClientConnection.cs:455`), while legacy cases use legacy numbers.
8. No stage may be skipped. No stage may be inferred from a later stage.

---

## 3. Current Classification of Candidate Pairs

All pairs remain at **NAME_MATCHED**. `ROUTING_VERIFIED` = 0. `BODY_VERIFIED` = 0. `OFFLINE_TESTED` = 0. `APPROVED_FOR_RUNTIME` = 0.

| Operation | RX (client wire → legacy) | TX (legacy → client wire) | Stage | Reason not promoted |
|---|---|---|---|---|
| GAME_OPTION_GET_REQ | 858 → 653 | — | NAME_MATCHED | raw != logical at dispatch; body empty |
| GAME_OPTION_GET_ACK | — | 815 → 377 | NAME_MATCHED | body conflict (`b1×8` vs 2×int32) |
| GET_NICKNAME_REQ | 907 → 1057 | — | NAME_MATCHED | raw != logical; body empty |
| GET_NICKNAME_ACK | — | 1420 → 2015 | NAME_MATCHED | `b4` only |
| ENTER_MY_NICKNAME_REQ | 1770 → 1383 | — | NAME_MATCHED | raw != logical; body empty |
| ENTER_MY_NICKNAME_ACK | — | 1370 → 672 | NAME_MATCHED | result-code conflict |
| SELECT_START_CHARACTER_REQ | 1456 → 345 | — | NAME_MATCHED | irreversible DB side effect |
| SELECT_START_CHARACTER_ACK | — | 1071 → 1544 | NAME_MATCHED | `b4` only |
| GET_SERVER_TIME_REQ | 217 → 716 | — | NAME_MATCHED | pre-login gate would drop 217 |
| GET_SERVER_TIME_ACK | — | 1287 → 190 | NAME_MATCHED | `b8` LIKELY only |
| GET_AVATAR_REQ | 1800 → 1203 | — | NAME_MATCHED | raw != logical; body empty |
| GET_AVATAR_ACK | — | 1555 → 71 | NAME_MATCHED | `b4` only |
| GAME_OPTION_SET_REQ | 1004 → 429 | — | NAME_MATCHED | 734-byte body truncated in evidence |
| LOG_OUT_REQ | 780 → 1764 | — | NAME_MATCHED | body empty |
| KICK_PLAYER_REQ | 2050 → 363 | — | NAME_MATCHED | captured 363 is an error report |
| LIVE_MSG | 1761 → 1129 | 1129 → 1761 | NAME_MATCHED | handler unreachable from raw 1761 (C-02) |
| UDP_STATISTICS_NOTIFY | 2306 → UNKNOWN | — | **UNKNOWN-DIRECTION / CONFLICT** | no reader/writer; handler keyed on 2045 (C-01) |

---

## 4. Special Cases Under Review

| Case | Classification | Reason |
|---|---|---|
| `2050 → 363` | HOLD | would drive `KICK_PLAYER_REQ` with room side effects; captured 363 is an error report |
| `217 → 716` | HOLD | pre-login whitelist does not include 217; gate drops it |
| `1456 → 345` | HOLD | triggers irreversible DB writes (`FirstLoginHandle.cs:111`) |
| `983 → 915` | HOLD | legacy/target numeric reuse; direction unproven |
| `111` | UNKNOWN | no CSV row; inner/greeting ambiguity |
| `1188` | UNKNOWN | alias vs target wire unresolved |
| `1599` | HOLD | `AUCTION_SCHEDULE`; no handler |
| `2039` | UNKNOWN | direction mismatch |
| `363 captured error-report` | CONFLICT | no CSV row; body is a text error report |
| `14 greeting` | UNKNOWN | Agent greeting vs Community PROFILE_REQ ambiguity |
| `PAM 5 identity candidates` | NAME_MATCHED + ExplicitIdentity candidate | REQ-only identity; ACK=REQ+1 is a numbering convention, not independent identity evidence; routing/body UNKNOWN |

For 2436, the functional `LobbyUnhandledHandle` case (`LobbyUnhandledHandle.cs:101`) is shadowed by the earlier `PackedAckMap` hit (`PackedAckMap.cs:257`) and is not proof of functional routing.

---

## 5. PackedAckMap Verified Counts

Source: `AgentServer/AgentServer.Packet/PackedAckMap.cs`.

| Metric | Count | Lines |
|---|---|---|
| `ReqWireToAckWire` dictionary entries | **24** | 24–48 |
| `AckWireIntCount` overrides | **12** | 55–69 |
| Prelookup `if (wire == ...)` conditions | **10** | 74, 80, 119, 156, 203, 208, 214, 220, 240, 251 |
| Post-lookup ACK override | **1** | 261 |
| Dictionary lookup | 1 | 257 |
| Call sites | **1** | `ClientConnection.cs:1785` |
| Identity candidates (legacy REQ == CSV wire) | **5** | 2343, 2345, 2357, 2436, 2440 |

The historical 10-vs-11 discrepancy is resolved as **10 prelookup conditions**; the extra count came from the post-lookup override or the lookup itself.

All five are REQ-only identity candidates. Their ACK values are REQ+1 in both builds (2344, 2346, 2358, 2437, 2441), but ACK = REQ + 1 is a numbering convention, not independent identity evidence; identity classification applies to the REQ leg only. Numeric identity is CONFIRMED; mapping classification remains NAME_MATCHED / ExplicitIdentity candidate only; routing/body compatibility remains UNKNOWN.

---

## 6. Promotion Checklist

To move a mapping from NAME_MATCHED to ROUTING_VERIFIED:

1. Prove the resolver stage exists and where it sits relative to sanity, whitelist, sequence check, and dispatch.
2. Prove which variable each stage consumes (`rawWire` vs `logicalOpcode`).
3. Prove fallback ordering for PAM and LUH.
4. Prove no earlier gate drops the value (including pre-login whitelist).

To move from ROUTING_VERIFIED to BODY_VERIFIED:

1. Field-by-field layout with offsets and widths.
2. Length terminator semantics.
3. Signedness and endianness.
4. Optional/variable fields and their sentinels.

To move from BODY_VERIFIED to APPROVED_FOR_RUNTIME:

1. OFFLINE_TESTED artifact.
2. Rollback plan.
3. Isolation plan.
4. Explicit owner approval.
