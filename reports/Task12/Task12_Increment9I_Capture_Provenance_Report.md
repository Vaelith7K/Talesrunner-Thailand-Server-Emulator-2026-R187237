# TalesRunner Task 12 — Increment 9I: Capture Provenance and Correlation Columns

Date: 2026-11-11
Repository: `D:/TRTH_SERVER_20261028-main`
Branch: `master`
Baseline HEAD at start: `ef65231988d6b9f6e313fb8aace8a2d33bb65144` — *Task 12 Increment 9H: deliver the capture readiness audit*
Nature of the work: **targeted implementation of the capture instrument's provenance columns, plus offline
readers and tests.** Synthetic fixtures only.

---

## 1. Baseline HEAD and Git state

Measured before any edit:

| Check | Value |
|---|---|
| Repository root | `D:/TRTH_SERVER_20261028-main` |
| Branch | `master` |
| HEAD | `ef65231988d6b9f6e313fb8aace8a2d33bb65144` (the expected 9H commit) |
| `git config user.name` / `user.email` | both unset → inline `-c` identity required and used; no Git config was changed |
| `core.autocrlf` | `true` on this machine (pre-existing, not modified). `.gitattributes` pins `*.tsv/*.md/*.js/*.json text eol=lf`, so committed blobs stay LF |
| Index before staging | empty (0 staged paths) |
| `git status --porcelain=v1` before edits | exactly the three files 9I must preserve |
| Register SHA-256 at start | `9fb5f3b7d411aa59e8bd6b172a44f58815ac7ea9716206931629c1b285ad4096` (the 9G value — matches the spec's preflight) |

Preserved untracked files, re-hashed after the increment — all three identical to the values recorded in
9E/9F/9G delivery, and none of them was opened for writing, reformatted or restated:

| File | SHA-256 | Status |
|---|---|---|
| `reports/Task12/Task12_Increment9E_Report.md` | `eabfdb576be15b580ada6f5e39b160f40f4847e448316d4cb6e31e80d23f338e` | untracked, never staged, unchanged |
| `reports/Task12/Task12_Increment9F_Evidence_Readiness_Report.md` | `1e75bb06595f3632fca6b23fbf552b4e88586056b539cd79094d612472a99ea1` | untracked, never staged, unchanged |
| `reports/Task12/Task12_Increment9F_ReadinessMatrix.tsv` | `363c49762cab42e92ddd68a7d4a78fddd35ac85e87cc78669fe1e2533ece7baf` | untracked, never staged, unchanged |

All three equal the values recorded in the 9F, 9G and 9H reports, so none of them was edited, reformatted
or restated at any point in 9I.

---

## 2. The 9H commit that this increment builds on

| Item | Value |
|---|---|
| 9H report commit (full hash) | `ef65231988d6b9f6e313fb8aace8a2d33bb65144` — *Task 12 Increment 9H: deliver the capture readiness audit* |
| 9G implementation commit | `3c5c54278bfb6bd9a3b71441bbfb5fe49bdb4672` |
| 9G report commit | `2b37f4ae1799c1e124d2bddd393c9bd42082f29a` |
| 9E report commit | `6b1e2e716b7a17f2ad4da48d8ac4f53591068627` |

9H left two defects that make a future owner capture unusable as mapping evidence, and 9I is exactly the
increment that removes them:

* **H-2** — `protocol_dump.tsv` / `opcodes_seen.tsv` carried no per-row UTC instant and no per-connection
  identity, so rows from two connections were inseparable and a row could only be dated by joining the
  human `intercept.txt` log.
* **H-3** — `mapping_applied` was written as `wire != logical`, i.e. a *reader's guess about* the
  resolver, not the resolver's answer. With `EnableRxTranslation=false` an incoming raw 1800 resolves to
  1800, so the instrument recorded the identity as "no mapping" while an explicitly approved identity
  pair is a mapping the resolver did use.

---

## 3. Files changed

Tracked files modified (`git diff --numstat`, added / removed lines):

| File | + | − | What changed |
|---|---:|---:|---|
| [AgentServer/AgentServer.Network/ProtocolDump.cs](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Network/ProtocolDump.cs) | 92 | 23 | schema v3 headers, `TimestampUtc`, `NewConnectionId`, optional `connectionId` / `mappingApplied` parameters, connection-aware dedup key, `EnsureHeader` roll-aside |
| [AgentServer/AgentServer.Structuring.Opcode/OpcodeRxResolver.cs](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/OpcodeRxResolver.cs) | 32 | 1 | `Resolve(rawWire, out mappingApplied)` overload + the approved-identity set |
| [AgentServer/AgentServer.Structuring.Opcode/OpcodeTxResolver.cs](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/OpcodeTxResolver.cs) | 31 | 1 | the mirror for the TX direction |
| [AgentServer/AgentServer.Network.Connection/ClientConnection.cs](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Network.Connection/ClientConnection.cs) | 19 | 7 | `ConnectionId` (one per connection), the two resolver call sites, three `ProtocolDump` call sites |
| [AgentServer/AgentServer.Structuring.Opcode/LoginPathRegister.cs](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/LoginPathRegister.cs) | 8 | 8 | **citation coordinates only** — see section 15 |
| [tools/capture_intake.js](file:///D:/TRTH_SERVER_20261028-main/tools/capture_intake.js) | 124 | 10 | v3 readers, recorded-vs-inferred separation, nine new validations, manifest coverage counters |
| [tools/tests/Increment7RoomAlignmentAndCaptureReadiness.cs](file:///D:/TRTH_SERVER_20261028-main/tools/tests/Increment7RoomAlignmentAndCaptureReadiness.cs) | 18 | 11 | the 9E-era harness re-anchored to the v3 column count/indexes (sanctioned test-harness update; assertions not relaxed) |
| [tools/tests/citation_integrity_acceptance.js](file:///D:/TRTH_SERVER_20261028-main/tools/tests/citation_integrity_acceptance.js) | 15 | 8 | section D expectations moved to the new coordinates, same strength, plus one new guard `D4b` |

Derived artifacts regenerated by the shipped offline chain (never hand-edited):
`reports/Task12/evidence/capture_records.json` (+2468/−2, six appended fields),
`capture_records.tsv` (412/412 rows re-emitted: header 30 → 36 columns, existing values byte-identical —
verified cell-by-cell against the `HEAD` blob), `intake_manifest.json` (+18/−4),
`promotion_review.tsv` / `.md` and `name_matched_entries.tsv` (7/7, 7/7, 1/1 — register citation text),
`register_reconciliation.tsv` (7/7 — same).

New files:

| File | Role |
|---|---|
| [tools/tests/CaptureProvenanceAcceptance.cs](file:///D:/TRTH_SERVER_20261028-main/tools/tests/CaptureProvenanceAcceptance.cs) | 103-check C# suite compiled against the real shipped instrument and resolvers |
| [tools/tests/capture_provenance_intake_acceptance.js](file:///D:/TRTH_SERVER_20261028-main/tools/tests/capture_provenance_intake_acceptance.js) | 29-check intake suite over synthetic v3/v2/v1 fixtures in `%TEMP%` |
| [tools/run_increment9i_acceptance.sh](file:///D:/TRTH_SERVER_20261028-main/tools/run_increment9i_acceptance.sh) | runner: compiles `Conf.cs` + `ProtocolDump.cs` + the 12 opcode-layer files + the suite |
| [tools/run_increment9i_mutation_controls.sh](file:///D:/TRTH_SERVER_20261028-main/tools/run_increment9i_mutation_controls.sh) | six negative controls against deliberately broken copies in `$TEMP` |
| [tools/run_increment9i_regression_table.sh](file:///D:/TRTH_SERVER_20261028-main/tools/run_increment9i_regression_table.sh) | the section 11 table as a script, so the numbers are reproducible |

Not touched, as required: any handler, serializer or packet wire format; `Conf.cs` defaults or gates;
`R187237OpcodeTable.cs`; the mapping descriptors or activation permissions; `ActivationFactory`; the
database; anti-cheat / XIGNCODE; the Login redaction path (H-5); client binary audit or opcode extraction.

---

## 4. Schema v3 — before and after

The v2 columns keep their names, count and positions; v3 appends. A reader that indexes the first 18
dump columns therefore still lands on the same field it always did.

`Logs/Agent/protocol_dump.tsv` header (18 columns at v1 → 18 at v2 → **20 at v3**):

```
time  dir  phase  raw_opcode  raw_name  raw_name_evidence  logical_opcode  logical_name
logical_name_evidence  mapping_applied  scope  pkt_len  cap_len  truncated  flag  ip
inner_raw_unresolved  hex  → + timestamp_utc  → + connection_id
```

`Logs/Agent/opcodes_seen.tsv` header (**11 at v2 → 13 at v3**): the same two appends after `flag`.
`Logs/Agent/intercept.txt` is unchanged — it is a human log and 9I deliberately gave it no machine role.

Header handling ([ProtocolDump.cs:62-63](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Network/ProtocolDump.cs#L62-L63)
for the constants, [ProtocolDump.cs:362-410](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Network/ProtocolDump.cs#L362-L410)
for `AddBounded` / `EnsureHeader`):

| Situation | Behaviour |
|---|---|
| File absent | written with the v3 header |
| File header == v3 | appended to |
| File header == v1 or v2 | moved aside to `protocol_dump.tsv.pre-current-schema` (`.1`, `.2` … if already taken), then a fresh v3 file starts. **The legacy file is never rewritten**, and no old row is reinterpreted |
| Header present but cell count ≠ header columns | the row is a structural surprise and is left to the offline reader to reject; the writer does not silently pad |
| Size cap / rotation | `ProtocolDumpMaxFileBytes` = 8 MiB, `ProtocolDumpKeepRotations` = 4 — unchanged, and the roll-aside is separate from rotation |

`HeaderChecked` and `SeenKeys` are process-wide, so header verification is per path — a test that switches
capture directories must observe the header contract again, which the suite relies on.

---

## 5. Synthetic v3 rows produced by the shipped writer

The following four rows are the real output of `ProtocolDump` from the shipped source, written into
`%TEMP%` by a scratch driver. **Every value is synthetic**: the bodies are fabricated byte patterns, the
IP is loopback, no connection existed, no packet was sent, and no server ran. Only the opcode numbers and
names are the project's own.

Header + rows as the writer emitted them (tabs shown as ` | ` for readability):

```
time | dir | phase | raw_opcode | raw_name | raw_name_evidence | logical_opcode | logical_name | logical_name_evidence | mapping_applied | scope | pkt_len | cap_len | truncated | flag | ip | inner_raw_unresolved | hex | timestamp_utc | connection_id
00:09:57.796 | C->S | login | 1800 | ? | NAME_TABLE_ABSENT | 1203 | eServer_GET_AVATAR_REQ | AGENT_OPCODES_ENUM | yes | AgentServer/OuterGameProtocol | 4 | 4 | no | remap | 127.0.0.1 | 16385 | 08-07-01-40 | 2026-11-10T17:09:57.797Z | 89f6d0dd-000001
00:09:57.802 | C->S | login | 15   | ? | NAME_TABLE_ABSENT | 15   | eServer_LOGIN_AUTH_REQ     | AGENT_OPCODES_ENUM | yes | AgentServer/OuterGameProtocol | 4 | 4 | no |      | 127.0.0.1 | 513   | 0F-00-01-02 | 2026-11-10T17:09:57.802Z | 89f6d0dd-000001
00:09:57.804 | S->C | login | 71   | ? | NAME_TABLE_ABSENT | 1555 | eServer_GET_AVATAR_ACK     | AGENT_OPCODES_ENUM | no  | AgentServer/OuterGameProtocol | 4 | 4 | no | remap |        | 1     | 53-07-01-00 | 2026-11-10T17:09:57.804Z | 89f6d0dd-000001
00:09:57.805 | C->S | login | 9999 | ? | NAME_TABLE_ABSENT | 4    | …MISS_MATCH_PROTOCOL_VERSION_ACK | AGENT_OPCODES_ENUM | no | … | 4 | 4 | no | UNHANDLED | 127.0.0.1 | 0 | 0F-27-00-00 | 2026-11-10T17:09:57.805Z | 89f6d0dd-000001
```

What each row demonstrates:

| Row | Provenance point |
|---|---|
| 1 (RX reshuffle, `mapping_applied=yes`) | `timestamp_utc` is ISO-8601 with milliseconds and an explicit `Z`; local `time` (`00:09:57.796`) and UTC (`17:09:57.797Z`) are separate columns derived from separate clocks — this machine is `+07:00` |
| 2 (RX identity `15→15`, still `yes`) | the explicit-identity case of section 8: raw == logical is **not** automatically "no mapping" |
| 3 (TX, `mapping_applied=no`) | written while the TX gate is off — the resolver states it used nothing, and the instrument records `no` because the resolver said so, not because `71 != 1555` |
| 4 (`UNHANDLED`) | the default-branch row carries the same connection id and the same clock as the handled rows |
| all four | one `connection_id` (`89f6d0dd-000001`) across RX, TX and unhandled; stamps strictly non-decreasing |

---

## 6. `connection_id`: lifecycle and properties

Allocation is a single read-only generator
([ProtocolDump.cs:113-124](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Network/ProtocolDump.cs#L113-L124)):

```csharp
public static string NewConnectionId()
{
    long sequence = Interlocked.Increment(ref _connectionSequence);
    return ProcessTag + "-" + sequence.ToString("D6", CultureInfo.InvariantCulture);
}
```

`ProcessTag` is the first 8 characters of a fresh `Guid.NewGuid().ToString("N")` per process. The shape is
`<8 hex tag>-<6 digit sequence>`, e.g. `89f6d0dd-000001`.

The five required properties, each with the check that proves it (suite section B, 18 checks):

| # | Property | Proof |
|---|---|---|
| 1 | Stable for the whole connection | `ConnectionId` is assigned once in the constructor ([ClientConnection.cs:99](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Network.Connection/ClientConnection.cs#L99)) and exposed as a get-only auto-property (:76); the RX, TX and unhandled rows of one connection all carry it |
| 2 | Unique among connections in one process | two connections never share an id, and the same packet arriving on a different connection is recorded instead of deduplicated (checks `(2)` and `(2b)`) |
| 3 | Thread-safe, cheap, non-colliding | 32 threads × 200 ids → 6400 ids, all distinct; `Interlocked.Increment` is the only mutable state |
| 4 | Monotonic sequence | the counter only advances, so a later connection always gets a later id |
| 5 | Contains no personal data | `NewConnectionId()` takes no argument, so no account, userid, session number or IP can be embedded; the tag is process-random and the check asserts the id is not an IP in disguise |

The connection lifecycle itself is **unchanged**: 9I did not add, remove or reorder any open/close/handshake
step. The id is generated in the constructor and read at the three existing capture call sites; nothing else
consults it. A capture made before 9I simply has no `connection_id` column — the reader treats that as
*not recorded*, never as a shared empty connection.

---

## 7. Resolver API: what changed and why

The smallest change that lets the resolver state its own decision, with the resolution rules untouched
([OpcodeRxResolver.cs](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/OpcodeRxResolver.cs)):

```csharp
public ushort Resolve(ushort rawWire) { bool unused; return Resolve(rawWire, out unused); }

public ushort Resolve(ushort rawWire, out bool mappingApplied)
{
    if (!Enabled) { mappingApplied = false; return rawWire; }
    ushort logical;
    if (_rawToLogical.TryGetValue(rawWire, out logical)) { mappingApplied = true; return logical; }
    mappingApplied = _identityRawWires.Contains(rawWire);
    return rawWire;
}
```

`OpcodeTxResolver.cs` mirrors it with `_identityLogicalOpcodes`.

Reasoning and safety:

* The **returned opcode is identical** to the pre-9I `Resolve(rawWire)` for every input, verified over the
  boundary keys `0, 2, 15, 16, 498, 815, 1555, 1800, 65535` in both gate states. Nothing that dispatch,
  encoding or a handler sees can move.
* `Count`, the translate map, the ambiguity records and the DG-03 chain guards were not modified. The
  identity set is a *separate* `HashSet` consulted only to answer the `out` parameter, so adding it does
  not turn an unmapped wire into a mapped one.
* The existing single-argument method is kept as a thin delegation, so no other call site had to change
  and no overload-resolution surprise is possible.
* Call sites in `ClientConnection.cs` use the two-argument form:
  [:255-256](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Network.Connection/ClientConnection.cs#L255-L256)
  (TX) and [:435-437](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Network.Connection/ClientConnection.cs#L435-L437)
  (RX). The `if (wireOp != logicalOp)` remap log condition at
  [ClientConnection.cs:257](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Network.Connection/ClientConnection.cs#L257)
  was **left exactly as it was** — 9I did not change runtime branching.
* One diagnostic line changed wording of its *source*, not its meaning for the protocol: the `map=` field of
  the RX warning at [:444](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Network.Connection/ClientConnection.cs#L444)
  now prints the resolver's answer instead of re-deriving it from the two numbers printed beside it. It is a
  `Log.Warning` string; no packet, dispatch or return value depends on it.

**Assessment of the risk the spec asked about:** the change is additive and provably behaviour-preserving;
no evidence appeared that a resolver API change would alter runtime behaviour, so there was nothing to stop
over. This is asserted by mutation control M1 (section 11), which puts the old `wire != logical` expression
back into the writer and turns four assertions red — the suite detects the defect rather than accepting
either spelling.

---

## 8. Explicit identity mapping

The case that the old formula got wrong. A pair whose raw and logical values are equal *and which an
approved entry actually states* is a mapping the resolver used; a value with no entry is not. Measured,
not argued — `mapping_applied` is read out of the resolver in both directions:

| Condition | Resolver's answer | Recorded `mapping_applied` |
|---|---|---|
| Gate off, any value | not consulted / nothing applied | `no` |
| Gate on, value has no entry | falls through, returns input | `no` |
| Gate on, entry changes the value | entry used | `yes` |
| **Gate on, entry states an identity pair (raw == logical)** | **entry used** | **`yes`** |
| Caller cannot state the decision (older call shape) | — | `unknown` |

The last row matters for honesty: the parameter is `bool?`, so "the instrument does not know" is
representable. It is written as `unknown` and the intake reads it as absent. The writer never falls back to
comparing opcodes to fill it in.

The intake side has the mirror rule: an explicit identity pair is read as `mapping_applied=true`, and a
`raw != logical` row whose recorded value is `false` stays `false` (intake suite checks 5 and 6). Mutation
control M5 recomputes the field from the two opcode columns and turns four checks red.

---

## 9. Backward compatibility with v1 and v2

What a legacy file means, and what 9I refuses to invent:

| Legacy situation | Behaviour |
|---|---|
| v1/v2 `protocol_dump.tsv` or `opcodes_seen.tsv` on disk | detected by header (`dump-v1`/`dump-v2`/`seen-v1`/`seen-v2`), rows parsed exactly as before, `provenance_status = not_recorded` |
| Missing provenance columns | `timestamp_utc`, `timestamp_basis`, `connection_id` stay `null` — **no fake id is back-filled**; the only code path that could invent one is exercised by mutation control M4, which turns a check red |
| Dating a legacy row | keeps the existing session-window join (`date_basis = intercept_session_window` / `no_session_window` / `ambiguous_multiple_session_windows`); a v3 row is dated from its own stamp instead (`date_basis = row_timestamp_utc`) and never needs the join |
| Legacy `mapping_applied` | `unknown` where v1 had a `True/False`/absent value; never re-derived from `raw != logical` (M5) |
| Intercept rows | carry no provenance in any schema — `intercept.txt` gained no machine contract |
| v3 header with a v2-width row | rejected with file + line coordinates and retained, not silently padded |
| v3 header with columns in a different order | read by name (intake check 22), so a re-ordered append-only writer still parses |
| The corpus committed in `bin/Logs/Agent/` | all pre-v3. 411 records → `provenance_status: not_recorded`, `metadata_status: consistent`, `metadata_issue_codes: {}`; the intake reports zero provenance coverage for it rather than pretending otherwise |

`opcode_observations.tsv` is deliberately unchanged: its header and rows are byte-identical to the published
artifact, asserted directly (intake check 25). That is why `evidence_classify.js`, `promotion_review.js` and
the increment-8 suite keep passing without modification.

---

## 10. New validations

Nine issue codes, each reported without editing the value it complains about
([tools/capture_intake.js:219-265](file:///D:/TRTH_SERVER_20261028-main/tools/capture_intake.js#L219-L265)):

| Code | Fires when | Kept as |
|---|---|---|
| `timestamp_utc_missing_v3` | a v3 dump/seen row leaves the column empty | the row, value `''` |
| `timestamp_utc_not_recorded` | the cell is `unknown` / `not_recorded` / `-` | the token, not a synthesised date |
| `timestamp_utc_unparsable` | present but not ISO-8601-UTC-parsable | the raw string |
| `connection_id_not_recorded_v3` | a v3 row has no connection id (or one containing a tab/pipe) | `null` |
| `hex_bytes_exceeds_pkt_len` | captured bytes > declared packet length | both numbers |
| `cap_len_below_hex_bytes` | declared cap smaller than the hex actually present | both numbers |
| `cap_len_above_hex_bytes` | declared cap larger than the hex present while the row is not clipped | both numbers |
| `truncated_false_without_full_hex` | `truncated=false` but `hex_bytes ≠ pkt_len` | the row, excluded from "complete" evidence |
| `mapping_applied_value_unrecognized` | a value outside the `yes/no/true/false/-/unknown/not_recorded` vocabulary | `null` + the raw text |

Supporting rules:

* `yes/no` and `True/False` land on one tri-state so v1, v2 and v3 writers compare (check 17).
* `opcodes_seen` rows have no body column, so `cap_len` consistency is not demanded of them (check 18).
* Every record now carries `provenance_status`, `metadata_status` and `metadata_issues`; the manifest
  publishes `records_by_provenance_status`, `records_by_metadata_status`, `metadata_issue_codes`,
  `records_with_recorded_utc_timestamp`, `records_with_recorded_connection_id`, `distinct_connection_ids`
  and `source schema` per file, so a reader sees coverage rather than having to trust it.
* The contract block states the four 9I rules explicitly, including
  `mapping_applied_is_never_recomputed_from_opcodes` and `timestamp_utc_is_never_a_deduplication_key`.
* Nothing in `Conf.cs` defaults or gates moved, and the tool never writes outside `--out`.

---

## 11. Test matrix and full results

### 11.1 New 9I suites

[`tools/tests/CaptureProvenanceAcceptance.cs`](file:///D:/TRTH_SERVER_20261028-main/tools/tests/CaptureProvenanceAcceptance.cs),
compiled against the real shipped `ProtocolDump`, both resolvers, `Conf` and the register:

| Section | Focus | Checks | Result |
|---|---|---:|---|
| A | `timestamp_utc`: write-time UTC, one clock for both directions, independent of `intercept.txt` | 15 | PASS |
| B | `connection_id`: stable per connection, unique, thread-safe, monotonic, impersonal | 18 | PASS |
| C | `mapping_applied`: the resolver's own answer in RX and TX, including identity and `unknown` | 24 | PASS |
| D | v3 header, v1/v2 roll-aside, old files preserved byte-for-byte | 21 | PASS |
| E | size caps, rotation, gates and packet bytes untouched | 12 | PASS |
| F | nothing activated, nothing else touched | 13 | PASS |
| **Total** | | **103** | **103 PASS / 0 FAIL, exit 0** |

[`tools/tests/capture_provenance_intake_acceptance.js`](file:///D:/TRTH_SERVER_20261028-main/tools/tests/capture_provenance_intake_acceptance.js)
(synthetic fixtures in `%TEMP%`, `--out` inside the scratch dir): **29 passed / 0 failed, exit 0** —
schema detection, v3 recorded provenance, date-from-row, identity mapping read as `true`, no re-derivation,
consistency, clipped-body consistency, per-connection counting, three timestamp defect codes, connection
absent code, four length/truncation codes, mapping vocabulary, tri-state unification, seen-row exemption,
v1 and v2 as-recorded, v2-width row under a v3 header, reordered header, intercept rows, multi-session
correlation, observation-contract byte-compatibility, tool version, `--out` containment, read-only inputs,
contract block.

### 11.2 Regression — every Task 12 suite, run after the implementation and the artifact regeneration

Recorded by [`tools/run_increment9i_regression_table.sh`](file:///D:/TRTH_SERVER_20261028-main/tools/run_increment9i_regression_table.sh);
no assertion count was reduced and no expectation was relaxed to obtain a pass.

| Suite | Exit | Reported result |
|---|---:|---|
| `run_increment9i_acceptance.sh` | 0 | 103/103 capture-provenance checks |
| `capture_provenance_intake_acceptance.js` | 0 | 29/29 increment-9I intake checks |
| `capture_intake_selftest.js` | 0 | 16/16 capture-intake checks |
| `evidence_classify_selftest.js` | 0 | 18/18 evidence-classify checks |
| `increment8_regression.js` | 0 | 16/16 increment-8 regression cases |
| `run_increment9g_citation_acceptance.sh` | 0 | 69 passed / 0 failed (was 68 — one guard added, none removed) |
| `run_descriptor_acceptance.sh` | 0 | ALL DESCRIPTOR ACCEPTANCE CASES PASSED |
| `run_rx_acceptance.sh` | 0 | ALL ACCEPTANCE CASES PASSED |
| `run_protocol_surface_acceptance.sh` | 0 | PROTOCOL SURFACE ACCEPTANCE PASSED |
| `run_tx_collision_proof.sh` | 0 | TX COLLISION PROOF PASSED |
| `run_increment7_acceptance.sh` | 0 | 80 PASS / 0 FAIL |
| `run_increment8_acceptance.sh` | 0 | 18/18 + 16/16 |
| `run_increment9c_acceptance.sh` | 0 | NAMESPACE REGISTRY + DOMAIN ACCEPTANCE PASSED |
| `run_increment9d_acceptance.sh` | 0 | DG-03 ACTIVATION-SET VETO ACCEPTANCE PASSED |
| `run_increment9e_acceptance.sh` | 0 | 9E GATED ACTIVATION FACTORY ACCEPTANCE PASSED |
| `run_increment9er_acceptance.sh` | 0 | Canonical identity acceptance: 523 PASS / 0 FAIL |
| `node tools/namespace_registry.js --check` | 0 | PASS |

Two suites were red at an intermediate point and the cause is recorded rather than hidden:
`increment8_regression` T12 and `run_increment8_acceptance` failed with *"promotion_review.tsv is not
reproducible from the inputs"* because re-anchoring the register citations (section 15) changes a derived
column. The fix was to re-run the shipped offline chain, not to relax the check; both are 16/16 again.

### 11.3 Negative controls (mutation controls)

[`tools/run_increment9i_mutation_controls.sh`](file:///D:/TRTH_SERVER_20261028-main/tools/run_increment9i_mutation_controls.sh)
— every control mutates a **temporary copy** under `$TEMP`; the repository is never modified, and the script
re-hashes the three files it copies and fails on drift.

| Control | Defect re-introduced | Result |
|---|---|---|
| M1 | writer re-derives `mapping_applied` from `wire != logical` | **4 assertions red** (identity pair, explicit-false, `unknown` fallback) |
| M2 | dedup key made connection-blind (the H-2 defect) | **1 assertion red** (second connection's packet swallowed) |
| M3 | `timestamp_utc` emitted without the `Z` marker | **4 assertions red** |
| M4 | intake back-fills an invented `connection_id` onto v1/v2 rows | **1 intake check red** |
| M5 | intake recomputes `mapping_applied` from the two opcode columns | **4 intake checks red** |
| M6 | register restored from `HEAD:` (pre-9I citation coordinates) | **21 citation checks red** |
| guard | `ProtocolDump.cs` / `capture_intake.js` / `LoginPathRegister.cs` unchanged by the run | unchanged × 3 |

M4 initially stayed green: the v2 assertion checked `provenance_status` and `timestamp_utc` but not
`connection_id`, so the back-fill was uncovered. The assertion was strengthened until the control turned
red — the suite was changed to *add* an expectation, never to drop one.

---

## 12. Build result and warning comparison

```bash
"/c/Program Files (x86)/Microsoft Visual Studio/18/BuildTools/MSBuild/Current/Bin/MSBuild.exe" \
  TR_SERVER.sln -t:Rebuild -p:Configuration=Release -nologo -v:m -clp:WarningsOnly
```

Exit **0**, **0 errors**, **123 warnings**, logged to
[reports/Task12/build/ReleaseRebuild_Increment9I.log](file:///D:/TRTH_SERVER_20261028-main/reports/Task12/build/ReleaseRebuild_Increment9I.log)
(`*.log` is gitignored; no build artifact is staged).

Warning population compared with the 9G baseline by extracting every `warning CS…` line, sorting and
comparing complete lines: **123 vs 123, identical — 0 only-in-baseline, 0 only-in-9I**. The code
distribution is also unchanged:

| Warning code | 9C | 9D | 9E (Resume2) | 9G | 9I |
|---|---:|---:|---:|---:|---:|
| CS0169 | 55 | 55 | 55 | 55 | 55 |
| CS0414 | 24 | 24 | 24 | 24 | 24 |
| CS0649 | 21 | 21 | 21 | 21 | 21 |
| CS0219 | 9 | 9 | 9 | 9 | 9 |
| CS0618 | 6 | 6 | 6 | 6 | 6 |
| CS0661 | 4 | 4 | 4 | 4 | 4 |
| CS0660 | 4 | 4 | 4 | 4 | 4 |
| **Total** | **123** | **123** | **123** | **123** | **123** |

No source was edited to silence a warning.

---

## 13. Runtime dormancy proof

Measured after the edits and after the Release build, against the 9E/9G baseline:

| Invariant required | Measured now | Baseline |
|---|---|---|
| `EnableRxTranslation=false` | [Conf.cs:210](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer/Conf.cs#L210) `public static bool EnableRxTranslation = false;` | unchanged |
| `EnableTxTranslation=false` | [Conf.cs:219](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer/Conf.cs#L219) | unchanged |
| Other capture gates untouched | `ProtocolCaptureFullBody=false` (:227), `ProtocolCaptureMaxBytes=65536` (:234), `ProtocolDumpMaxFileBytes=8388608` (:237), `ProtocolDumpKeepRotations=4` (:240) | unchanged |
| Approved RX/TX entries still empty | [R187237OpcodeTable.cs:768](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/R187237OpcodeTable.cs#L768) and `:773`, both `new List<KeyValuePair<ushort, ushort>>().AsReadOnly()` | unchanged |
| No mapping changed | `R187237OpcodeTable.cs` not in the modified set; **735** `new Entry("` rows; the DG-03 chain rows `:59` (`GET_AVATAR_ACK` 71/1555) and `:327` (`CHECK_FREE_ASK` 914/71) are as committed | unchanged |
| No activation permission added | `activationPermission: true` occurs **0** times in the register; both helpers pass `false`; 28 descriptors (Rx 21 / Tx 7) | unchanged |
| No production `ActivationFactory` call site | references exist only in `ActivationFactory.cs` and `OperatorActivationAuthorization.cs` → **0 production call sites**; the suite's source-shape checks assert those two files never mention `NewConnectionId`, `timestamp_utc` or `mappingApplied` | unchanged |
| DG-03 chain guard still in force | `ActivationSetVeto.cs` untouched; `{1555→71, 71→914}` still refused — `run_increment9d_acceptance.sh` exit 0 | unchanged |
| No handler / serializer / wire-format edit | `git diff --name-only` matches nothing under `Packet/`, `*Handle*`, `*Serializer*`; the `ClientConnection.cs` diff contains only the property, its constructor assignment, two resolver calls, three capture calls, one comment and one log string | confirmed |
| No Client or Server startup | `tasklist` for `AgentServer.exe` and `RoomServer.exe`: *"No tasks are running which match the specified criteria"* | confirmed |
| No login or packet experiment | no socket was opened by any test: every suite drives `ProtocolDump` / resolvers directly inside a temp working directory; 411 pre-existing capture records still parse to the same values | confirmed |
| No real capture produced | `bin/Logs/Agent/*` mtimes still 2026-11-09; `increment8_regression` T12 hashes the three capture inputs before and after the whole suite and asserts no change | confirmed |

---

## 14. Security review performed inside this scope

* **No new personal or sensitive field is written.** `timestamp_utc` is an instant; `connection_id` is a
  process-random tag plus a counter. Neither is derived from account, userid, session number, IP or MAC,
  and the generator takes no argument, so a future caller cannot pass one in by accident.
* **No new secret-bearing column.** The hex body column is unchanged in name, position and content. Capture
  bodies can still contain session material — that is defect **H-5** (Login redaction), explicitly out of
  9I scope, so **capture files remain sensitive and must not be published** (see section 16).
* **Redaction behaviour not modified**: the Login redaction code path was neither read for change nor edited,
  per the increment's prohibition.
* **No path-injection or traversal surface added.** The writer still composes paths from the fixed
  `Logs\Agent\…` constants; `connectionId` is written into a TSV cell after the intake-side check that it
  contains no tab or pipe, and the writer's own token set is machine-generated.
* **Dedup and rotation are bounded as before** — 8 MiB per file, 4 rotations, plus the `.pre-current-schema`
  roll-aside, which preserves rather than deletes; no file is removed by 9I code.
* **Offline tools stay read-only over inputs.** The intake verifies the SHA-1 of each input file before and
  after and reports `inputs_modified: 0` / `drifted_files: []`, and every 9I test run writes only into a
  scratch directory it created.
* **Tests keep synthetic data out of the evidence path.** All fixtures live under `%TEMP%`; no synthetic
  capture file is ever placed where a real one would be read as evidence.

---

## 15. Scope note: the register citation re-anchoring (and why it was unavoidable)

`ClientConnection.cs` grew 12 lines above the dispatch cases that the register cites, so eight `EvidenceRef`
coordinates in [LoginPathRegister.cs](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/LoginPathRegister.cs)
stopped pointing at the code they describe. 9G made those coordinates machine-checked, so leaving them stale
would have made the citation-integrity suite red and, worse, would have re-created exactly the class of
defect 9G was created to remove.

| Cited range before | after | Descriptor |
|---|---|---|
| `ClientConnection.cs:573-574` | `585-586` | Rx 1800→1203 |
| `:506-507` | `:518-519` | Rx 858→653 |
| `:656-661` | `:668-673` | Rx 1761→1129 |
| `:653-654` | `:665-666` | Rx 217→716 |
| `:509-511` (and the `509/511` narrative) | `:521-523` | Rx 1004→429 |
| `:1829-1831` | `:1841-1843` | Rx 780→1764 |
| `:1828-1833` | `:1840-1845` | Rx 2306→2306 |

Only the coordinates moved. `EvidenceClass`, `BodyStatus`, `CollisionStatus`, raw/logical pairs and names are
byte-identical, so no evidence was promoted and no claim changed strength. Each new range was re-anchored
**by content** — the cited window must still contain the dispatch case and the handler call — and the
citation suite gained a guard (`D4b`) that fails if any pre-9I coordinate survives anywhere in the register.
Register SHA-256: `9fb5f3b7…4096` → `e6683f6cf65914e19687e23a9f9903bbac756c9bd44bb9421ef2a075699a8814`.
Negative control M6 (the `HEAD` copy of the register against the current suite) goes red on 21 checks, so
the repaired coordinates are genuinely load-bearing.

Because those strings are inputs to the offline chain, the derived artifacts that quote them were
regenerated by the shipped tools (`capture_intake` → `evidence_classify` → `promotion_review`), and only
then did the increment-8 suite return to 16/16.

---

## 16. Limitations that remain

1. **9I does not fix H-5 (Login redaction).** The hex column still records body bytes verbatim, so a real
   capture remains sensitive material. Out of scope by instruction.
2. **9I does not fix H-4 (phase granularity).** `phase` is still the coarse `prelogin` / `login` /
   `game` label; a provenance-complete capture is still not enough to order a client's state machine.
3. **9I does not fix H-10 (TX 377 collision classification).** Wire 377 / logical 815 stays where 9F/9H left
   it; nothing in this increment touches collision policy.
4. **9I produced no real capture.** Every row quoted here is synthetic. The committed `bin/Logs/Agent/`
   corpus is still pre-v3, so its 411 records report `provenance_status: not_recorded` and zero timestamp /
   connection coverage. The provenance columns are ready and proven; they are empty until an Owner run.
5. **`mapping_applied` is now truthful, not stronger.** With the gates off it records `no` for every row,
   which is the correct answer and still not evidence of a pairing. Promotion rules are unchanged: a
   capture taken while translation is disabled cannot prove a `raw → logical` pair.
6. **`connection_id` is per-process, not globally unique.** A tag is 8 hex characters of one GUID, so
   correlating across two server processes uses `(process tag, id)`; cross-run joins need the tag.
7. **Timestamps are write-time, from one clock.** `DateTime.UtcNow` is the host clock; two hosts' clocks can
   disagree, and the column is not a sequence number — it must never be used as a dedup key, which is why
   the dedup key excludes it and the contract says so.
8. **Legacy files are moved aside, not migrated.** A pre-v3 capture becomes
   `*.pre-current-schema[.N]`. Reading it still requires the offline reader's v1/v2 paths; the writer never
   reinterprets old rows.
9. **`opcodes_seen.tsv` gained the same two columns but has no body column**, so `cap_len` /
   truncation consistency can only be validated on `protocol_dump.tsv`.
10. **Header detection is header-based.** A v3 file truncated to zero rows, or a hand-edited file with a
    lying header, is judged by its header; the intake rejects width mismatches but cannot recover a lost
    header.
11. **Register citations are still line numbers** — inherently fragile against any edit to the cited file.
    9I re-verified them; a future increment must do the same.

---

## 17. Git commits, final state

Two commits, implementation and report separate, created with inline identity
`-c user.name='TRTH_SERVER' -c user.email='trth@localhost'`; no Git config was changed, no previous commit was
amended, and `git add -A` / `git add .` / `git clean` / `git reset` / `git stash` were never used. Staging
used exact paths only (`git add -- <path> …`); the staged names and the complete staged diff were inspected
before committing.

| Item | Value |
|---|---|
| Commit A — implementation + tools + tests + regenerated derived artifacts | `7ed05c6ec4070f3dd5c7a84bb123f2d90defda03` — *Task 12 Increment 9I: record capture provenance per row and per connection* — 20 files, +4806 / −509 |
| Commit B — this report, alone | recorded in the hand-back once this file is committed; it is the unique child of `7ed05c6e…` and touches exactly one path, `reports/Task12/Task12_Increment9I_Capture_Provenance_Report.md` |
| Parent of commit A | `ef65231988d6b9f6e313fb8aace8a2d33bb65144` (9H report commit) |
| Branch | `master` |
| `git status --porcelain=v1` after commit A | the three preserved 9E/9F artifacts plus this report, all `??` — nothing modified, nothing staged |
| Staged paths at the end | none |
| Identity / config | inline `-c` only; `git config user.name` and `user.email` remain unset; `core.autocrlf` remains the machine's pre-existing `true` |
| Line endings | `.gitattributes` pins `*.tsv/*.md/*.js/*.json text eol=lf`. `git diff` printed "LF → CRLF" notices for the edited `.cs`/`.js`/`.sh` files and "CRLF → LF" for the regenerated TSVs: those are that pre-existing normalisation, not conversions introduced here. Measured directly on the staged blobs — `capture_records.tsv`, `capture_intake.js` and `ProtocolDump.cs` each contain **0 CR bytes staged and 0 at HEAD**. `git diff --cached --numstat` is content-sized throughout |
| `git diff --check` | two different things, both measured. `promotion_review.tsv` had **769** rows ending in a tab at HEAD and still has **769** — that format is the tool's own, not something 9I introduced. `capture_records.tsv` goes from **0 → 411** such rows, and that *is* new in 9I: the file now ends with the `metadata_issues` column, which is empty for every record of the pre-v3 corpus, and the writer's contract is "cell count == header count", so an empty final cell is written as a trailing tab. It is the tool's output, not whitespace added by hand, and relaxing that contract (dropping the final cell) would break the v3 width rule the intake enforces |
| Not committed | any build log (`reports/Task12/build/*.log` is gitignored), any capture under `bin/Logs/Agent/`, any credential, any database file, and the three preserved 9E/9F reports |

---

## 18. Verdict

**Increment 9I is delivered.** Each of its five goals is proven by a check that goes red when the goal is
removed:

| 9I goal | Evidence |
|---|---|
| Per-packet UTC timestamp, independent of `intercept.txt` | suite A (15 checks) + M3 |
| Per-connection id: stable, unique, thread-safe, monotonic, impersonal | suite B (18 checks) + M2 |
| `mapping_applied` from the resolver's real decision, identity included | suite C (24 checks) + M1 + intake checks 5–6 + M5 |
| v3 additive schema, legacy files protected, offline reader v1/v2/v3 | suite D (21 checks) + intake checks 1, 19–23 |
| Synthetic proof only; no client, server, login, capture or gate opened | suite E/F (25 checks) + section 13 + read-only guards |

Task 12 is **not** complete. H-2 and H-3 are closed; **H-5, H-4 and H-10 remain open**, real mapping
evidence still has to be collected by an Owner run that this increment only prepared the instrument for,
and the activation decision remains the Owner's. Increment 9J was not started, as instructed.
