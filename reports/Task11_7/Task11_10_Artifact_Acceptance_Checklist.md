# Task 11.10 — Artifact Acceptance Checklist

- **Task:** 11.10 — Artifact Intake & Evidence Gate
- **Work package:** WP-3
- **Status:** GATE DEFINITION (read-only). No artifact was acquired or accepted.
- **Date:** 2026-11-09
- **Baseline:** Task 11.7, Task 11.8, Task 11.9
- **Mode:** STRICT READ-ONLY. No source, config, CSV, enum, DB, client, or runtime file was modified.
- **Rule:** an artifact is accepted only against the checklist for its type. A name match, a numeric match, or a handler reference is not an acceptance criterion.

---

## 0. Purpose

This checklist defines the **minimum evidence condition** for accepting an artifact before it can influence a blocker status, a conflict adjudication, or an offline test design. It is deliberately stricter than "the file exists". Acceptance is per artifact, per field, and recorded with a checklist result.

Acceptance does **not** authorize runtime use. `APPROVED_FOR_RUNTIME` remains outside this gate.

---

## 1. Universal intake record

Every artifact, regardless of type, must be entered with the following record before any technical review.

| Field | Required content | Reject if |
|---|---|---|
| Artifact ID | The Task 11.9 ID it answers (for example `T119-B04-04`) | The artifact cannot be tied to a request |
| Provider | Person/entity who supplied it | Provider unknown |
| Supply date | ISO-8601 date and timezone | Date missing |
| Delivery form | File, repository commit, signed document, capture file | Unverifiable oral statement only |
| File name and path | Exact path in the intake area | Path missing |
| Size | Bytes | Size missing |
| SHA-256 | Full 64-hex hash computed at intake | Hash missing or unverifiable |
| Signature / chain of custody | Signer or custody log, if available | Signature claimed but not verifiable |
| Declared target version | Client build / protocol version this artifact claims to describe | Version absent |
| Claimed scope | Namespace, direction, opcodes covered | Scope broad and unbounded |
| Custody classification | Owner, vendor, user, capture, derived | Classification missing |
| Reviewer | Person performing the checklist | Reviewer missing |
| Result | PASS / CONDITIONAL / FAIL | No result recorded |
| Conditions | Exact missing field or correction required | Conditions not written |

**Rule:** a file hash confirms identity, not correctness. A matching SHA-256 proves the file did not change after intake; it does not prove the file describes R187237.

---

## 2. Evidence-class ceiling

An accepted artifact can raise evidence only to the ceiling allowed by its checklist type and corroboration. It cannot skip stages.

| Checklist type | Maximum evidence it can support alone | Cannot support |
|---|---|---|
| A — Build / CSV | Provenance for target binding; `DISCOVERED` for the symbol table | `NAME_MATCHED` beyond symbol text; any body claim |
| B — Schema / Header (no body) | `NAME_MATCHED` for numbering and direction | `ROUTING_VERIFIED`, `BODY_VERIFIED` |
| B — Schema with full field contract | `BODY_VERIFIED` **only if** independently corroborated by D | `OFFLINE_TESTED`, `APPROVED_FOR_RUNTIME` |
| C — Serializer / Binary contract | Internal binary contract; `ROUTING_VERIFIED` candidate for the internal boundary | Target client acceptance |
| D — Capture / Log | Observed behavior; corroboration input | `BODY_VERIFIED` alone; server correctness |
| B + D (independent sources) | `BODY_VERIFIED` candidate for the covered operation | Runtime approval |
| A + B + C + D | Offline test readiness for the covered operation | `APPROVED_FOR_RUNTIME` without separate approval |

**Independent** means the two sources do not derive from the same generator. A server-side log and a dump produced from the same server log are one source, not two.

---

## 3. Checklist A — Client Build / CSV

Applies to: `T119-USR01`, `T119-USR02`, `T119-U01`.

| # | Requirement | Why it is required | Pass criterion | Reject / conditional trigger |
|---:|---|---|---|---|
| A1 | Exact client version | Ties every downstream artifact to one build | Version string present and consistent with R187237 | Version missing or generic ("latest") |
| A2 | FileVersion / product version | Distinguishes build variants with the same marketing name | FileVersion present for the client executable or package | FileVersion missing |
| A3 | Client package SHA-256 | Prevents silent substitution | 64-hex hash present and reproducible | Hash missing or non-reproducible |
| A4 | CSV source | Proves where the opcode table came from | Tool/script name and version, or export method | "Extracted from client" with no tool |
| A5 | Extraction date | Establishes the artifact's time boundary | ISO-8601 date with timezone | Date missing |
| A6 | CSV SHA-256 | Identity of the exact CSV | Hash present and matches the reviewed file | Hash mismatch |
| A7 | CSV-to-build relationship | Prevents using a table from another build | Explicit statement that the CSV was extracted from the declared build, or a reproducible extraction recipe | Relationship asserted but not demonstrated |
| A8 | Namespace coverage statement | Prevents treating a flat `eServer` CSV as a full protocol schema | States which namespaces are included and excluded | Claims "all opcodes" without namespaces |

**Acceptance result for A:** passes only if A1–A8 are present. A CSV that passes A becomes **version-bound**, but its `Wire` column remains signature-only and cannot satisfy Checklist B or C.

---

## 4. Checklist B — Protocol Schema / Header

Applies to: `T119-B03-01`, `T119-B04-01` … `T119-B04-10`, `T119-B05-01`, `T119-B05-02`, `T119-B09-01`, `T119-B09-02`, `T119-B09-04`, `T119-B09-05`, `T119-C01-02`, `T119-C01-03`, `T119-C01-05`, `T119-C02-02`, `T119-C02-03`, `T119-C02-04`, `T119-C02-05`, `T119-C04-04`, `T119-C04-05`, `T119-X04`.

| # | Requirement | Why it is required | Pass criterion | Reject / conditional trigger |
|---:|---|---|---|---|
| B1 | Source owner | Establishes authority | Named owner or vendor with role | Anonymous or "a friend" |
| B2 | Target version | Binds schema to R187237 | Same build identity as Checklist A | Version differs from A1/A2 |
| B3 | Namespace | Prevents cross-namespace numeric reuse | Exact enum/namespace name | Namespace implied only by number |
| B4 | Direction | Prevents REQ/ACK and C→S/S→C inversion | Direction stated per opcode | Direction inferred from name suffix |
| B5 | Opcode | Identifies the operation | Numeric value plus symbol | Number only |
| B6 | Field definitions | Enables body construction | Ordered field list | Field list absent or "see client" |
| B7 | Type and width | Prevents read/write size mismatch | Type and bit width per field | Width guessed from name |
| B8 | Signedness | Prevents negative/large-value misread | Signed/unsigned per numeric field | Not stated |
| B9 | Byte order | Prevents endianness mismatch | Explicit LE/BE, per field where mixed | Assumed from platform |
| B10 | String encoding | Prevents text corruption | Encoding (Big5, UTF-8, UTF-16, etc.) and terminator rule | Encoding absent |
| B11 | Length semantics | Prevents frame/field boundary errors | Counts bytes vs elements, includes/excludes prefix, max length | "Variable" with no rule |
| B12 | Optionality and conditionals | Prevents unconditional parse of conditional fields | Condition and default stated | Conditional fields unmarked |
| B13 | Truncation / padding behavior | Prevents accepting malformed bodies | Rule stated | Not stated |
| B14 | ACK requirement | Prevents missing or spurious responses | Required/not required, with ACK opcode and body | Unknown |

**Acceptance result for B:** a table with B1–B5 only passes as a **numbering artifact** and caps at `NAME_MATCHED`. B6–B13 are mandatory to attempt `BODY_VERIFIED`. B14 is mandatory for any request that may await a response.

---

## 5. Checklist C — Serializer / Binary Contract

Applies to: `T119-B03-01`, `T119-B03-02`, `T119-B03-03`, `T119-B03-04`, `T119-U04`, `T119-B09-02`, `T119-B09-04`, `T119-X04`.

| # | Requirement | Why it is required | Pass criterion | Reject / conditional trigger |
|---:|---|---|---|---|
| C1 | Assembly or source identity | Distinguishes contract from a lookalike | Assembly name/version or source commit | Identity unknown |
| C2 | Version | Binds contract to the deployed runtime | Version consistent with the deployment | Version unknown |
| C3 | SHA-256 | Identity of the exact binary/source | Hash present and stable | Hash missing |
| C4 | Serializer implementation or authoritative contract | Proves how types become bytes | Serializer class/config, or normative schema | "Akka default" with no binding |
| C5 | Field serialization order | Prevents field-order drift | Order stated or derivable from contract | Order assumed |
| C6 | Length and framing behavior | Prevents envelope/frame mismatch | Framing rule and length field semantics | Framing guessed |
| C7 | Recipient-specific copy behavior | Prevents shared-mutable-buffer bugs | Shared vs copied stated for multi-recipient sends | Not addressed |
| C8 | Unknown-type / manifest behavior | Prevents silent deserialization fallback | Manifest/binding rule stated | Not addressed |

**Acceptance result for C:** C1–C6 are mandatory. C7 is mandatory for B-03 broadcast paths. A compiled DLL without C4–C6 is **identity-only** and cannot close B-03.

---

## 6. Checklist D — Network Capture / Logs

Applies to: `T119-B03-05`, `T119-B05-03`, `T119-B09-03`, `T119-C01-01`, `T119-C01-04`, `T119-C02-01`, `T119-C04-01`, `T119-C04-02`, `T119-C04-03`, `T119-C04-06`, `T119-U02`, `T119-U03`.

| # | Requirement | Why it is required | Pass criterion | Reject / conditional trigger |
|---:|---|---|---|---|
| D1 | Exact client build | Ties the observed behavior to R187237 | Same identity as Checklist A | Build absent; protocol version 2498 alone is insufficient |
| D2 | Capture timestamp and timezone | Orders events and proves session window | Full date, time, timezone | Time-of-day only, no date/timezone |
| D3 | Direction | Prevents C→S/S→C inversion | Direction per frame | Direction inferred from payload |
| D4 | Process / session identity | Distinguishes concurrent sessions | Process name/PID or session ID, and account | IP only; no session key |
| D5 | Capture method and provenance | Distinguishes wire capture from server-side logging | Method named (pcap, proxy, server instrumentation) and custody | Method unknown |
| D6 | Raw packet bytes or trustworthy complete representation | Enables independent frame parsing | Full frame bytes, or a lossless encoding with declared truncation | Truncated without declaration |
| D7 | Frame boundary and length interpretation | Prevents header/payload offset errors | Boundary and length rule stated | Length field ambiguous |
| D8 | Login state / connection context | Separates pre-login and post-login behavior | State per frame or per contiguous block | State absent |
| D9 | Artifact hash and path | Identity and custody | SHA-256 plus exact path | Hash missing |

**Acceptance result for D:** D1–D9 are mandatory for a **target** capture. A capture missing D1 is **supporting only**, even if all bytes are present. A capture failing D6 is **partial** and cannot prove body completeness. Server-side logs that record decrypted frames are not independent wire captures; they prove what the server observed, not what the client sent on the wire.

---

## 7. Per-artifact acceptance matrix

| Artifact ID | Checklist | Additional acceptance condition | Maximum evidence after acceptance |
|---|---|---|---|
| `T119-USR01` | A | Must include build number, FileVersion, package hash | Provenance only |
| `T119-USR02` | A | Must include extraction tool, date, build, CSV hash | Provenance only |
| `T119-U01` | A | Passes only when A1–A8 complete | Version-bound symbol table |
| `T119-B03-01` | B + C | `RMProtocol` values and every envelope type present | Binary/envelope contract |
| `T119-B03-02` | C | Serializer class + manifest + `byte[]` handling | Internal routing contract |
| `T119-B03-03` | C | Copy behavior demonstrated, not asserted | Broadcast safety |
| `T119-B03-04` | C | Per-host hashes, not one DLL path | Deployment identity |
| `T119-B03-05` | D | Direction-stamped end-to-end trace | Observed path |
| `T119-B04-01` … `T119-B04-10` | B | B1–B5 minimum; B6–B14 for body work | `NAME_MATCHED` (numbering) |
| `T119-B05-01`, `T119-B05-02` | B | B1–B14 for each field | `BODY_VERIFIED` candidate |
| `T119-B05-03` | D | Independent second source | Corroboration only |
| `T119-B09-01` | B | B1–B5 plus direction | `NAME_MATCHED` |
| `T119-B09-02` | B + D | Inner namespace + length rule + bytes | `BODY_VERIFIED` candidate |
| `T119-B09-03` | D | D1–D9 | Observed Community behavior |
| `T119-B09-04` | B | CRC polynomial and coverage | Frame contract |
| `T119-B09-05` | B | Full ACK field layout | ACK contract |
| `T119-C01-01`, `T119-C01-04` | D | D1–D9; 2306 body complete | Conflict evidence |
| `T119-C01-02`, `T119-C01-03` | B | B1–B14 | Conflict contract |
| `T119-C01-05` | B | Functional definition, not name gloss | Semantics |
| `T119-C02-01` | D | Both 1129 and 1761 covered | Conflict evidence |
| `T119-C02-02`, `T119-C02-04`, `T119-C02-05` | B | B1–B14 | Conflict contract |
| `T119-C02-03` | B | Timeout and ACK behavior | Liveness semantics |
| `T119-C04-01` … `T119-C04-03` | D | D1–D9; request and response | Conflict evidence |
| `T119-C04-04`, `T119-C04-05` | B | B1–B14 | Conflict contract |
| `T119-C04-06` | D | Independent corroboration | Corroboration only |
| `T119-U02`, `T119-U03` | D | Cannot exceed `PROVENANCE_PARTIAL` as currently produced | Supporting only |
| `T119-U04` | C | C4–C6 required; binary inspection currently unauthorized | Identity only |
| `T119-X04` | B + C | Versioned schema and serializer spec | Alternative contract route |

---

## 8. Cross-artifact acceptance rules

| Rule | Statement |
|---|---|
| R1 — Independence | A table and a capture count as two sources only if neither was generated from the other. |
| R2 — No circular corroboration | A server log and a dump produced from that log are one source. |
| R3 — Direction before body | A body layout cannot be accepted for an operation whose direction is unproven. |
| R4 — Namespace before number | A numeric opcode is accepted only inside its proven namespace. |
| R5 — Version before everything | An artifact that cannot be tied to the declared client build is supporting evidence, not contract evidence. |
| R6 — Body needs fields | A `Wire` signature such as `b4 b8` is not a field contract; it cannot pass B6–B13. |
| R7 — ACK needs evidence | A REQ with no proven ACK requirement cannot be assessed for response compatibility. |
| R8 — Local loopback ceiling | Local `127.0.0.1` logs can prove current server behavior only; they cannot pass D1. |
| R9 — No silent promotion | Acceptance of an artifact does not change a blocker status; the status change requires a separate written adjudication. |
| R10 — No runtime leap | Acceptance does not authorize `OFFLINE_TESTED` or `APPROVED_FOR_RUNTIME`. |

---

## 9. Rejection and conditional acceptance

### 9.1 Mandatory rejection

Reject the artifact outright if any of the following is true:

- The file hash cannot be reproduced.
- The declared client version is not R187237 and no mapping to R187237 is provided.
- The artifact is an assertion with no file, commit, or capture.
- The artifact is derived from protected client code obtained by bypassing protection.
- The artifact contains EAC/XIGNCODE/Wellbia internals.
- The artifact was produced by modifying the client.
- The artifact's namespace is unknown and the number is reused across namespaces.

### 9.2 Conditional acceptance

Accept with conditions, and record the conditions, if:

- Checklist A passes but B–D are absent: accept **provenance only**.
- Checklist B passes B1–B5 but not B6–B14: accept **numbering only**, cap at `NAME_MATCHED`.
- Checklist D passes D2–D9 but not D1: accept **supporting observation only**, no target claim.
- A capture is complete but the client build is only a protocol version: accept **local behavior evidence**, label `AVAILABLE_BUT_UNVERIFIED`.
- A vendor document is versioned but unsigned: accept **reference only**, require a second source for body claims.

### 9.3 Acceptance record

Every accepted artifact must carry:

| Field | Value |
|---|---|
| Result | PASS / CONDITIONAL / FAIL |
| Checklist(s) applied | A / B / C / D |
| Failed items | Exact IDs |
| Maximum evidence allowed | Stage name from the Task 11.7 policy |
| Status change authorized | NO (unless separately adjudicated) |
| Reviewer and date | Name + ISO-8601 |

---

## 10. What this checklist deliberately does not do

- It does not accept the local loopback logs as target evidence.
- It does not accept the CSV `Wire` column as a body contract.
- It does not accept `NetMsg.dll` as a type contract without inspection or vendor source.
- It does not accept a name match as protocol identity.
- It does not authorize any mapping, resolver, test, build, or runtime change.

**Task 12 remains NOT APPROVED. Runtime Mapping Approval remains 0.**
