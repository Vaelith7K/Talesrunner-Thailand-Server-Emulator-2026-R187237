# Task 11.8 — Final Closeout

- **Task:** 11.8 — Evidence Hardening & Artifact Acquisition Plan
- **Date:** 2026-11-09
- **Project:** TalesRunner R187237 Server Compatibility
- **Target client:** R187237 / 1.3.5.1
- **Server baseline:** R186632
- **Workspace:** `D:\TRTH_SERVER_20261028-main`
- **Mode:** STRICT READ-ONLY / EVIDENCE-BASED / DESIGN ONLY

---

## 0. Final status (required separate statements)

| Decision | Result |
|---|---|
| **Audit Closure** | **ACHIEVED (conditional)** — Task 11.8 closed its evidence scope; the condition is that C-04 is newly registered and remains unresolved, and B-03/B-04/B-05/B-06/B-09 remain UNKNOWN. |
| **Implementation Readiness** | **NOT ACHIEVED** — no target inner tables, no field-level body layouts, no Room/Akka contract, no relay/LBS provenance, no profile carrier. |
| **Task 12 authorization** | **NOT APPROVED** — no implementation authorization is requested or granted. |
| **Mapping approval count** | **0** |
| **Mappings above NAME_MATCHED** | **0** |
| **Blocker status changes** | **0** — B-01 … B-10 and C-01 … C-03 retain their Task 11.7 statuses. |
| **Newly discovered conflict** | **C-04** — `690` dead branch and `1182`/`988`/`2045` target-vs-legacy misalignment. |
| **Exact next recommended task** | **Task 11.9 — Authorized Target-Contract Acquisition & Conflict Adjudication** (read-only + owner-authorized artifact intake). Detailed below. |

---

## 1. Deliverables created

All nine artifacts were written to the existing Task 11 report directory `D:\TRTH_SERVER_20261028-main\reports\Task11_7`. No new folder was created.

| # | File | Status |
|---:|---|---|
| 1 | `Task11_8_B01_RX_Semantics_Dossier.md` | Complete |
| 2 | `Task11_8_B02_PackedAckMap_Inventory.csv` | Complete (row-derived counts + reconciliation block) |
| 3 | `Task11_8_B10_Diagnostic_Truth_Table.md` | Complete |
| 4 | `Task11_8_Conflict_Dossiers.md` | Complete (C-01, C-02, C-03, C-04) |
| 5 | `Task11_8_B06_Relay_Scope_Audit.md` | Complete |
| 6 | `Task11_8_External_Artifact_Request_Pack.md` | Complete |
| 7 | `Task11_8_B07_Profile_Design_Options.md` | Complete (options only, none selected) |
| 8 | `Task11_8_Cross_Document_Consistency_Audit.md` | Complete |
| 9 | `Task11_8_Final_Closeout.md` | This file |

No Task 11.7 artifact was modified, moved, or overwritten.

---

## 2. Work-package results

| WP | Scope | Result | Blocker status |
|---|---|---|---|
| WP-1 | B-01 RX semantics | Consumer table complete (18 consumers); `wire` assigned once at `:404`; 690 branch constant-false; six placement options compared, none selected | B-01 remains **CONFLICT** |
| WP-2 | B-02 PackedAckMap inventory | 24 dictionary + 10 prelookup + 1 postlookup + 12 int-count + 1 lookup + 1 call site; arithmetic reconciliation in CSV; 5 dictionary identity + 1 outside condition | B-02 remains **CONFIRMED (gap)** |
| WP-3 | B-10 diagnostics | Path corrected; three call sites; RX/TX/Unhandled argument equality; remap flag dead; hex caps 16/256/unlimited | B-10 remains **CONFIRMED (gap)** |
| WP-4 | C-01/C-02/C-03 + discovery | C-01 and C-02 retained; C-03 zero instantiation confirmed; **C-04 discovered** | C-01/C-02 **CONFLICT**, C-03 **CONFIRMED dead**, C-04 **new CONFLICT** |
| WP-5 | B-06 Relay/LBS | LBS = hash-check + Agent control; Relay = UDP relay; Agent relay advertisement proven; Relay Agent control not wired | B-06 remains **UNKNOWN** |
| WP-6 | External artifact pack | Requests defined for B-03, B-04 (10 namespaces), B-05, B-09, C-01/C-02/C-04 | No artifact acquired |
| WP-7 | B-07 profile options | Five options compared; `FB.LoginSuccessInfo.ClientVer` proven unusable without origin proof; none selected | B-07 remains **CONFIRMED (gap)** |

---

## 3. Quality gate checklist

| Gate | Result |
|---|---|
| Every source claim has an exact path and line range | **PASS** — all claims cite `path:line` or `path:line–line`. |
| Every count is derived from enumerated rows | **PASS** — B-02 CSV rows D01–D24, P01–P10, Q01, N01–N12, L01, C01; reconciliation R01–R14. |
| Every unresolved question is explicitly UNKNOWN or CONFLICT | **PASS** — B-03/B-04/B-05/B-06/B-09 and C-01/C-02/C-04 are labelled. |
| Current source behavior is separated from proposed design | **PASS** — B-01 §1 vs §2; B-07 is design-only. |
| No architecture option is silently selected | **PASS** — all B-01 and B-07 options are HOLD. |
| No blocker is closed or downgraded without qualifying evidence | **PASS** — 0 status changes. |
| No mapping is promoted | **PASS** — 0 mappings above NAME_MATCHED; approval count 0. |
| No source/config/database/client/runtime change occurred | **PASS** — only report files were created. |
| No build, run, probe, or executable launch occurred | **PASS** — no build/run/launch was performed. |
| EAC remains out of scope | **PASS** — `EAC_MESSAGE_REQ` was not inspected beyond its dispatch line; no EAC/XIGNCODE/Wellbia internals were touched. |

---

## 4. Key verified facts carried forward

1. **No RX resolver exists.** `wire = num` is assigned only at `ClientConnection.cs:404`; dispatch, whitelist, PAM, and LUH all consume the same raw value.
2. **The `690` branch is unreachable.** It is nested under `case eServer_ARCHIVES_GET_USERINFO_REQ` (legacy `1182`), and `wire == num`, so `wire == 690` is always false.
3. **Target numbering conflicts are real.** Target `690` = team-point gathering; target `1182` = Private Puzzle 2; target `988` = archives; target `2045` = standby purchase list ACK; target `1129` = challenge-map end; target `1761` = live msg. None aligns with the legacy handler values in the inspected cases.
4. **PAM is legacy-keyed.** 24 dictionary entries and 10 prelookup conditions consume legacy values; the sole call site passes raw `wire` (`:1785`).
5. **The diagnostic remap flag cannot fire.** All three dump call sites pass equal numeric values; `wire != server` is always false.
6. **LBS is not the relay.** LBS client TCP handles hash-check only; RelayServer is the UDP relay; Relay's Agent control connection is defined but not invoked from `Main`.
7. **No profile carrier exists.** No connection/Account profile field; protocol version is read/logged/compared but not stored; `FB.LoginSuccessInfo.ClientVer` is unused.

---

## 5. What Task 11.8 did not do

- It did not implement, prototype, or insert a resolver.
- It did not modify `ProtocolDump` or any source file.
- It did not build, run, launch, probe, or connect to any client/server.
- It did not modify the client or inspect EAC/XIGNCODE/Wellbia internals.
- It did not acquire any external artifact.
- It did not change a blocker status, promote a mapping, or authorize Task 12.
- It did not select a design option or request implementation authorization.

---

## 6. Exact next recommended task

### Task 11.9 — Authorized Target-Contract Acquisition & Conflict Adjudication

**Purpose:** convert the Task 11.8 artifact requests into owner-authorized evidence intake, and adjudicate C-01/C-02/C-04 against target contracts. It remains **read-only with respect to server source**; any capture or binary analysis requires explicit authorization and must not bypass client protections.

**Required inputs (in priority order):**

1. `NetMsg.Room` / `RMProtocol` / `RM_Packet` contract and Akka serializer binding (B-03).
2. Target inner tables for all nine Agent namespaces plus `eRoom` (B-04).
3. Field-level body layouts for the priority wires, including `690, 988, 1129, 1182, 1761, 2045, 2306, 2343, 2345, 2357, 2436, 2440` (B-05).
4. Community `remain` namespace and `18,0` / `7,11,33,34` / `8` semantics (B-09).
5. Direction/process captures for C-01, C-02, C-04.
6. Owner decisions: B-06 scope wording, B-07 profile source/counting convention, B-01 resolver placement.

**Explicit non-goals:** no implementation, no resolver insertion, no Task 12, no blocker closure without criteria, no mapping promotion on numeric/name/`REQ+1` grounds.

**Recommended sequencing within Task 11.9:**

1. Owner authorizes artifact acquisition and selects a profile/scope decision path.
2. Acquire B-03 and B-04 contracts; reconcile inner widths.
3. Acquire B-05 field layouts and corroborate with captures.
4. Adjudicate C-01/C-02/C-04 with two independent sources each.
5. Re-run the mapping policy; only then consider whether any pair reaches `ROUTING_VERIFIED`.
6. If any artifact is unavailable, stop that work package and record UNKNOWN — do not substitute inference.

**Why not Task 12:** implementation is blocked by missing target contracts (B-04/B-05), the compiled Room/Akka boundary (B-03), the unproven relay/LBS provenance (B-06), the Community namespace (B-09), and the absent profile carrier (B-07). Starting Task 12 now would require guessing, which Task 11.8 explicitly prohibits.

---

## 7. Closeout

Task 11.8 is complete as an evidence-hardening and design-options pass.

- **Audit Closure:** ACHIEVED (conditional).
- **Implementation Readiness:** NOT ACHIEVED.
- **Task 12:** NOT APPROVED.
- **Approved mappings:** 0.
- **Blocker status changes:** 0.
- **New conflict:** C-04.

The project remains **not implementation-ready**. The next step is authorized evidence acquisition and conflict adjudication (Task 11.9), not implementation.

**End of Task 11.8.**
