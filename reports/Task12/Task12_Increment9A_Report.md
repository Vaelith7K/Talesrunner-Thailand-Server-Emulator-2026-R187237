# Task 12 — Increment 9A: Register Integrity & Collision Architecture Decision Preparation

Delivered: 2026-11-10.
Parent: `reports/Task12/Task12_Increment8_Report.md`. Inputs it consumes: Part D findings
N-1…N-9 (`Task12_Increment8_OutstandingEvidence.md`), design gaps DG-01…DG-04
(`Task12_Increment6_Report.md` §6.2), the chain remedy comparison (`Task12_Increment5_Report.md` §3),
and the capture runbook (`Task12_Increment8_CaptureOwnerRunbook.md`).

**This increment prepares decisions. It does not activate protocol translation and does not change
runtime behaviour.** No C# file was modified, nothing was rebuilt, no server or client was started,
and the register was not edited. Every correction in §3 is a *proposal*, measured in a throwaway
copy of the workspace (§4).

---

## 1. Constraint compliance

| Constraint (from the increment spec) | State at delivery | How it was checked |
|---|---|---|
| No login experiment | Held | No client started; no session created. `tasklist` shows no `AgentServer`/`RoomServer` process. |
| Do not start AgentServer or RoomServer | Held | Capture inputs unchanged since `2026-11-09 04:49:55.491` (`protocol_dump.tsv`, `opcodes_seen.tsv`, `intercept.txt` all carry that mtime). |
| RX/TX translation remain OFF | Held | [Conf.cs:210](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer/Conf.cs#L210) `EnableRxTranslation=false`, `:219` `EnableTxTranslation=false`; neither key exists in `bin/settings.ini`, so absent-key → code default. |
| Approved RX/TX lists remain empty | Held | [R187237OpcodeTable.cs:768](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/R187237OpcodeTable.cs#L768) and `:773` both `new List<KeyValuePair<ushort,ushort>>().AsReadOnly()`. |
| No runtime mapping modifications | Held | `R187237OpcodeTable.cs` mtime `2026-11-09 05:27:27`, unchanged; suites T13/T15 pass (§8). |
| No resolver or chain-guard changes | Held | `OpcodeRxResolver.cs`, `OpcodeTxResolver.cs`, `MappingAdmissionCatalog.cs` not opened for write; `run_rx_acceptance.sh` / `run_tx_collision_proof.sh` / `run_increment7_acceptance.sh` all pass with their original assertions (§8). |
| No Agent `Opcodes.cs` changes | Held | mtime `2026-11-09 04:59:28`. |
| No Anti-Cheat / XIGNCODE changes | Held | Not touched; no anti-cheat file appears in this increment's work. |
| No internal Room namespace changes | Held | `RoomOpcodes.cs`, `RoomServer/**` read-only; Room artifacts were copied into temp workspaces, never written back. |
| Do not alter actual register entries | Held | All five rows still read `Rx(...)` (§3.1 prints them verbatim); no workspace write targeted the real repository. |
| No database access or modification | Held | No connection was opened; no query tool invoked. |
| Do not fabricate external evidence | Held | §5/§6 list what is missing as missing. Nothing is claimed as captured that was not already in `bin/Logs/Agent/`. |
| Do not disable the chain guard globally | Held | Guard untouched in both instruments (catalog and runtime resolvers). |
| Do not approve any mapping | Held | `promotion_allowed = yes` count is 0 in all three measured variants (§4.5). |
| Do not implement any architecture change | Held | §5 is a decision study; the only "changes" are temp-copy register edits. |
| Do not start the client or collect captures | Held | §6 works from the existing corpus and from the instrument's call graph. |

One honest deviation to record: four files under `reports/Task12/evidence/`
(`evidence_classification.tsv`, `outstanding_evidence.tsv`, `register_reconciliation.tsv`,
`promotion_summary.json`) were **rewritten at 01:04** by a diagnostic re-run of
`evidence_classify.js` against the real evidence directory during Part A/B work. Their **bytes are
unchanged** — §4.1 proves the published tree is exactly reproducible from the unchanged captures and
unchanged code, and every figure quoted by the Increment 8 report still matches the current files
(1484 review rows, 905 `NAME_MATCHED`, 579 `SOURCE_VERIFIED`, 393 `chain_risk`, 24 identity clashes,
0 allowed). The mtimes moved; the content did not. Future increments run the chain only inside a
temp workspace.

---

## 2. Part A — the five N-3 register contradictions

### 2.1 What the instrument itself proves about direction

This is the fact that makes the whole of Part A decidable, so it is worth stating before the table.
`ProtocolDump` writes a row tagged `S->C` from exactly one place:
[ProtocolDump.cs:107](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Network/ProtocolDump.cs#L107)
`Write("S->C", …)`, which is reached only from `ProtocolDump.Tx(...)`, which has exactly one caller:
[ClientConnection.cs:258](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Network.Connection/ClientConnection.cs#L258),
inside `EncryptPacket` on the Agent's own client socket egress. The two `C->S` calls (`:92`, `:97`)
come from `Rx`/`Unhandled`.

**Consequence:** an `S->C` row in `protocol_dump.tsv` is not an inference from a name — it is proof
that *this Agent process wrote those bytes to a client socket*. Direction for all five rows is
therefore settled by the instrument, independent of any serializer. The serializers add the second
independent proof (and, for four of five, the body arithmetic).

### 2.2 The five rows as they actually stand

Verbatim from [LoginPathRegister.cs](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/LoginPathRegister.cs)
— unchanged at delivery:

```csharp
:35  Rx(2, 2,  "eServer_LOGIN_OK_ACK",                    "csv:4; capture opcodes_seen.tsv:10 S->C len263",  EvidenceClass.CaptureConfirmed, BodyStatus.Partial, CollisionStatus.None),
:42  Rx(9, 9,  "eServer_NOTIFY_MY_UDP_ACK",               "csv:11; capture opcodes_seen.tsv:22 S->C len2",   EvidenceClass.CaptureConfirmed, BodyStatus.Partial, CollisionStatus.None),
:47  Rx(14, 14,"eServer_USER_CONNECTION_POSSIBLE",        "csv:16; capture opcodes_seen.tsv:2 S->C len4",    EvidenceClass.CaptureConfirmed, BodyStatus.Partial, CollisionStatus.None),
:49  Rx(16, 16,"eServer_LOGIN_AUTH_ACK",                  "csv:18; capture opcodes_seen.tsv:4 S->C len35",   EvidenceClass.CaptureConfirmed, BodyStatus.Partial, CollisionStatus.None),
:51  Rx(18, 18,"eServer_ECC_SESSIONKEY_EXCHANGE_ACK",     "csv:20; capture opcodes_seen.tsv:7 S->C len259",  EvidenceClass.CaptureConfirmed, BodyStatus.Partial, CollisionStatus.None),
```

Each row is self-contradicting in the same way: the `Rx(...)` helper
([:24-27](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/LoginPathRegister.cs#L24))
builds a descriptor with `ProtocolDirection.Rx`, while the row's own `EvidenceRef` string says
`S->C`. The captures cited in the string are correct; the declared direction is not.

### 2.3 Evidence matrix

Capture columns are from `reports/Task12/evidence/capture_records.json` and `opcode_observations.tsv`;
source columns are from the current C# tree. Every one of the five wires has exactly **13 capture
records, all `S->C`, zero `C->S`**, backed by three independent files
(`protocol_dump.tsv` 5 records, `opcodes_seen.tsv` 3, `intercept.txt` 5 per direction-observation)
across 3 sessions.

| Register Entry | Claimed Direction | Observed Direction | Capture Evidence | Source Evidence | Proposed Correction | Confidence |
|---|---|---|---|---|---|---|
| `Rx(2, 2, eServer_LOGIN_OK_ACK)` [:35](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/LoginPathRegister.cs#L35) | C→S (Rx) | **S→C, 13/13 records, 0 C→S** | wire 2, logical 2, len 263..263, phase `login`, `02:51:51.094…05:40:12.719`, records `56f65b1a16503612`, `af044c57559f6298`, `b7bb6797c5392295` +10; body `all_captured_bodies_truncated`; `mapping_applied=unknown` | Emitter [LoginUserInfo.cs:20](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Packet.Send/LoginUserInfo.cs#L20) `WriteOP(Opcodes.eServer_LOGIN_OK_ACK)` with an explicit `int target = 263;` pad — exactly the observed length; sent via `Client.SendAsync` at [LoginTrafficManager.cs:141](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Holders/LoginTrafficManager.cs#L141). Enum decl `Opcodes.cs:16 = 2`. No `case` for this name anywhere. CSV row 4 `2,eServer_LOGIN_OK_ACK,b4 b2 b4 b8` | `Rx→Tx`; `EvidenceClass.CaptureConfirmed → SourceVerified` | **Conclusive.** Four independent proofs agree: instrument, emitter, length arithmetic, `SendAsync` egress. |
| `Rx(9, 9, eServer_NOTIFY_MY_UDP_ACK)` [:42](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/LoginPathRegister.cs#L42) | C→S | **S→C, 13/13, 0 C→S** | wire 9, len 2..2, phase `login`, `02:51:51.252…05:40:12.750`, records `e582302b8dd1375a`, `1324fdb9514ca4ba`, `0da65847d67fedbf` +10; body `complete_bodies_present` | Emitter [Login_NOTIFY_MY_UDP.cs:10](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Packet.Send/Login_NOTIFY_MY_UDP.cs#L10): the constructor body is `WriteOP` **only**, so 2 bytes is the whole packet — matches the capture exactly. Sent at [LoginHandle.cs:366](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Packet/LoginHandle.cs#L366). `Opcodes.cs:23 = 9`. No `case` for the name. | `Rx→Tx`; `CaptureConfirmed → SourceVerified` | **Conclusive.** |
| `Rx(14, 14, eServer_USER_CONNECTION_POSSIBLE)` [:47](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/LoginPathRegister.cs#L47) | C→S | **S→C, 13/13, 0 C→S** | wire 14, len 4..4, phase `prelogin`, `02:51:47.701…05:40:09.424`, records `985b5daa5eb72138`, `ee4c15ea5ae11f2b`, `8920048fff186bc9` +10; hex `0E-00-01-00`; body `complete_bodies_present` | **No emitter, no dispatch case, no serializer.** Repo-wide search for the name finds only `Opcodes.cs:28`, `RoomServer.Structuring.Opcode/Opcodes.cs:24`, `R187237OpcodeTable.cs:41` and this register row. The only numeric-literal `WriteOP` in the whole Agent send path is `UpdateMission_ACK.cs:25` (`257`), so it is not an anonymous literal write of 14 either. Name at wire 14 is unique in the client table (`tools/trgame_client_opcodes.tsv:16`, `CSV_UNIQUE`); CSV row 16 `14,eServer_USER_CONNECTION_POSSIBLE,b2` is consistent with the observed 2-byte payload `01-00`. | **Preserve the row as it stands**; record the contradiction (§3.3) | **Split: direction conclusive, identity NOT resolvable offline.** The instrument proves the Agent emitted it; nothing in this workspace proves *which code* emitted it or what the payload field means. |
| `Rx(16, 16, eServer_LOGIN_AUTH_ACK)` [:49](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/LoginPathRegister.cs#L49) | C→S | **S→C, 13/13, 0 C→S** | wire 16, len 29 **and** 35 (two distinct lengths, `pkt_len_distinct=2`), phase `prelogin`, records `e0454c90165ec724`, `de78a9299b8f987e`, `95545f5879384099` +10; body `complete_bodies_present` | Two classes write the name: [LoginCheck.cs:10](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Packet.Send/LoginCheck.cs#L10) — **dead code, `new LoginCheck(` appears nowhere** — and [LOGIN_AUTH_ACK_THAI.cs:12](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Packet.Send/LOGIN_AUTH_ACK_THAI.cs#L12), live at [LoginHandle.cs:135](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Packet/LoginHandle.cs#L135). Its body arithmetic is `2 + 4 + 4 + (2+9) + (2+L) + 4 = 27+L` (`WriteAnsiFixed_intSize` = short length + bytes, [PacketWriter.cs:327](file:///D:/TRTH_SERVER_20261028-main/AgentServer/LocalCommons.Network/PacketWriter.cs#L327)); observed 29 and 35 ⇒ account-id lengths 2 and 8. `Opcodes.cs:30 = 16`. No `case` for the name. | `Rx→Tx`; `CaptureConfirmed → SourceVerified`; and correct the row's `len35` note to `len29|35` | **Conclusive**, with a live-emitter caveat: only `LOGIN_AUTH_ACK_THAI` can produce it; `LoginCheck` must not be cited as support. |
| `Rx(18, 18, eServer_ECC_SESSIONKEY_EXCHANGE_ACK)` [:51](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/LoginPathRegister.cs#L51) | C→S | **S→C, 13/13, 0 C→S** | wire 18, len 259..259, phase `prelogin`, records `47fcefd6531b2944`, `d68371412f1e46d2`, `a04358e38e1b32b1` +10; body `all_captured_bodies_truncated` | Emitter [LoginGenKey.cs:10](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Packet.Send/LoginGenKey.cs#L10): `WriteOP` + `Write(key,0,key.Length)` + `Write((byte)1)` = `2 + 256 + 1 = 259` — matches both the capture and CSV row 20 (`18,eServer_ECC_SESSIONKEY_EXCHANGE_ACK,b256 b1`). Sent at [LoginHandle.cs:294](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Packet/LoginHandle.cs#L294). `Opcodes.cs:32 = 18`. No `case` for the name. | `Rx→Tx`; `CaptureConfirmed → SourceVerified` | **Conclusive.** |

### 2.4 Audit completeness over the whole register

All 28 register rows were re-checked against their own `EvidenceRef` strings and against the
observation table. The result reproduces Increment 8's number exactly: **these five rows are the only
direction contradictions in the register.** The remaining 23 rows either declare a direction the
captures support, or declare a direction with no capture row at all (`register_claim_has_no_capture_row`,
16 rows before correction → 12 after, §4.4) — an absence, not a contradiction.

### 2.5 One correction to Increment 8's own wording

`Task12_Increment8_OutstandingEvidence.md` N-3 says of wire 14 that "its direction cannot be corrected
offline". That is too strong, and this increment's §2.1 evidence supersedes it. Precisely:

* **direction** *is* settled offline — the `S->C` row can only have been written by `EncryptPacket`;
* **what is not settled** is the packet's identity: no serializer, no dispatch case, no field layout
  beyond the observed 2 payload bytes, and no name evidence stronger than the client table's
  `CSV_UNIQUE`.

I therefore did **not** put row 14 into the patch. Flipping it would make the row *direction-correct*
while implicitly claiming a source-verified TX path that does not exist in this workspace, and the
reconciliation would then report `register_ahead_of_engine` for a row whose emitter nobody can name —
replacing a visible contradiction with an invisible one. Row 14 stays, with the finding recorded in
its own voice (§3.3).

---

## 3. Exact minimal patch proposal (NOT applied)

### 3.1 Recommended patch — 8 field changes across 4 lines

Recommended because §4.6 measures that the direction-only variant leaves four *new* over-claims
behind, while this variant makes the register agree with the engine on all four rows.

```diff
--- a/AgentServer/AgentServer.Structuring.Opcode/LoginPathRegister.cs
+++ b/AgentServer/AgentServer.Structuring.Opcode/LoginPathRegister.cs
@@ line 35 @@
-			Rx(2, 2, "eServer_LOGIN_OK_ACK", "csv:4; capture opcodes_seen.tsv:10 S->C len263", EvidenceClass.CaptureConfirmed, BodyStatus.Partial, CollisionStatus.None),
+			Tx(2, 2, "eServer_LOGIN_OK_ACK", "csv:4; capture 13/13 records S->C len263 (opcodes_seen.tsv:10); emitter Send/LoginUserInfo.cs:20 target=263; sent Holders/LoginTrafficManager.cs:141", EvidenceClass.SourceVerified, BodyStatus.Partial, CollisionStatus.None),
@@ line 42 @@
-			Rx(9, 9, "eServer_NOTIFY_MY_UDP_ACK", "csv:11; capture opcodes_seen.tsv:22 S->C len2", EvidenceClass.CaptureConfirmed, BodyStatus.Partial, CollisionStatus.None),
+			Tx(9, 9, "eServer_NOTIFY_MY_UDP_ACK", "csv:11; capture 13/13 records S->C len2 (opcodes_seen.tsv:22); emitter Send/Login_NOTIFY_MY_UDP.cs:10 (opcode-only body); sent Packet/LoginHandle.cs:366", EvidenceClass.SourceVerified, BodyStatus.Partial, CollisionStatus.None),
@@ line 49 @@
-			Rx(16, 16, "eServer_LOGIN_AUTH_ACK", "csv:18; capture opcodes_seen.tsv:4 S->C len35", EvidenceClass.CaptureConfirmed, BodyStatus.Partial, CollisionStatus.None),
+			Tx(16, 16, "eServer_LOGIN_AUTH_ACK", "csv:18; capture 13/13 records S->C len29|35 (opcodes_seen.tsv:4); live emitter Send/LOGIN_AUTH_ACK_THAI.cs:12 (27+L); sent Packet/LoginHandle.cs:135; LoginCheck.cs:10 exists but is never constructed", EvidenceClass.SourceVerified, BodyStatus.Partial, CollisionStatus.None),
@@ line 51 @@
-			Rx(18, 18, "eServer_ECC_SESSIONKEY_EXCHANGE_ACK", "csv:20; capture opcodes_seen.tsv:7 S->C len259", EvidenceClass.CaptureConfirmed, BodyStatus.Partial, CollisionStatus.None),
+			Tx(18, 18, "eServer_ECC_SESSIONKEY_EXCHANGE_ACK", "csv:20; capture 13/13 records S->C len259 (opcodes_seen.tsv:7); emitter Send/LoginGenKey.cs:10 (2+256+1); sent Packet/LoginHandle.cs:294", EvidenceClass.SourceVerified, BodyStatus.Partial, CollisionStatus.None),
```

Before → after, field by field:

| Row | Field | Before | After | Evidence supporting the change |
|---|---|---|---|---|
| 2, 9, 16, 18 | direction helper | `Rx(...)` (`ProtocolDirection.Rx`) | `Tx(...)` (`ProtocolDirection.Tx`) | 13/13 capture records S→C, 0 C→S; `S->C` rows only producible at `ClientConnection.cs:258`; a server-side `WriteOP` emitter per row; zero `case` entries for any of the four names |
| 2, 9, 16, 18 | `EvidenceClass` | `CaptureConfirmed` | `SourceVerified` | `evidence_classify.js` rates every identity **S→C** row `SOURCE_VERIFIED` (rank 2) while identity **C→S** rows get `CAPTURE_CONFIRMED` (rank 3): `evidence_classification.tsv` rows `S->C 2/9/14/16/18 SOURCE_VERIFIED 2`. `promotion_review.js:381-382` grants `CAPTURE_CONFIRMED` only to **non-identity** pairs whose translation was exercised, so an identity TX row can never reach rank 3 from a capture. Keeping `CaptureConfirmed` therefore states more than the instrument can ever support. |
| 2, 9, 16, 18 | `EvidenceRef` | names one `opcodes_seen.tsv` line, cites no emitter | names the record count, the direction, the emitter and the send site | the corrected row now has two independent evidence families, which is what made the old rows unauditable |
| 2, 9, 16, 18 | `BodyStatus`, `CollisionStatus`, `activationPermission` | `Partial` / `None` / `false` | **unchanged** | bodies are still not field-verified, and nothing here may become active: for wire 2/18 the captured body is truncated (263 B, 259 B > the 256-byte v1 window), and `Rx`/`Tx` both hardcode `activationPermission: false` ([LoginPathRegister.cs:24-31](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/LoginPathRegister.cs#L24)) |
| 14 | everything | `Rx(14, 14, …, CaptureConfirmed, Partial, None)` | **no change proposed** | §2.5 — direction provable, identity not |
| — | `R187237OpcodeTable`, approval lists, resolvers, chain guard, `Opcodes.cs` | | **no change proposed** | out of scope for this increment by the constraint list |

### 3.2 Why this is "minimal"

It touches only the four rows that are conclusively wrong, changes only the two fields those rows
provably mis-state (direction, evidence class), leaves body and collision status at what the evidence
supports, and adds no new descriptor, no new list entry and no runtime consumer. The `EvidenceRef`
text changes are metadata that the tools parse for nothing (`loadRegister` reads the direction, the
two numbers, the name and the three enum flags —
[promotion_review.js:123-145](file:///D:/TRTH_SERVER_20261028-main/tools/promotion_review.js#L123));
they are included because a row that cites `opcodes_seen.tsv:10` without naming the emitter is the
reason this contradiction survived four increments undetected.

### 3.3 Second, non-source proposal: record row 14 where the next reader will look

Row 14 needs no edit, but the finding should not live only in this report. Candidate (for the same
Increment 9B patch set, still not applied): append to `LoginPathRegister.cs`'s class comment a
one-line note that `Rx(14, 14, …)` is kept as declared because the emitting code path is unknown,
with a pointer to §2.5. This is deliberately listed separately because editing a comment in an
evidence-bearing file is a source change, and the register's *data* stays exactly as audited.

---

## 4. Part B — reproducibility impact, measured in temporary copies only

### 4.1 Method, and why the first attempt was not trustworthy

Three throwaway workspaces were built under `%TEMP%` (never in the repository): `control` (verbatim
copy of the shipped tree), `dir_only` (four `Rx→Tx` flips), `dir_and_class` (that plus the four
`EvidenceClass` downgrades). Each copy carries `tools/`, `csv/`, `AgentServer/`, and — critically —
the capture inputs at their **repository-relative paths** (`bin/Logs/Agent/protocol_dump.tsv`,
`opcodes_seen.tsv`, `intercept.txt`, `Info/*_Agent.log`), so the chain could be run with its default
relative arguments.

An earlier attempt passed absolute `--dump/--seen/--intercept/--agentlog` paths and produced a control
that was **not** byte-identical to the published tree. A field-level diff localised every difference
to path-derived identifiers — `record_id` ×411, `source_file` ×411, `session_id` ×159,
`example_record_ids` ×76, `numeric_capture_refs` ×56, `numeric_opposite_refs` ×45, `source_files` ×38 —
with all counts, tallies and contract fields equal. Those identifiers are content-addressed *from the
path string*, so absolute paths change them legitimately. Copying the files to their normal relative
location instead of pointing at them removes the artifact entirely. This is recorded because it is a
property of the intake tool any future reproducer will hit.

### 4.2 Control validation

Against the published tree, the control workspace reproduced:

| Artifact | Result |
|---|---|
| `capture_records.tsv`, `opcode_observations.tsv`, `evidence_classification.tsv`, `promotion_review.tsv`, `register_reconciliation.tsv`, `name_matched_entries.tsv`, `outstanding_evidence.tsv`, `collisions.tsv`, `capture_vs_mapping.tsv`, `rejected_rows.tsv`, `semantic_conflicts.tsv`, `sessions.json`, `promotion_review_summary.json` | **byte-identical** |
| `capture_records.json`, `intake_manifest.json` | identical except `generated_at_utc` (a wall clock) and, in the manifest, `root: "TRTH_SERVER_20261028-main"` → `"control"` (the workspace directory name). Field-level comparison of all 411 records: zero differing fields. |

The rest of §4 therefore measures a genuine before/after, not a reproduction artifact.

### 4.3 What the correction changes, at corpus scale

`dir_only` vs `control`, row-set differences per artifact:

| Artifact | Rows before | Rows after | Differing rows |
|---|---|---|---|
| `promotion_review.tsv` | 1484 | 1484 | **16** |
| `register_reconciliation.tsv` | 28 | 28 | **8** |
| `name_matched_entries.tsv` | 905 | 905 | **8** |
| `intake_manifest.json` | — | — | only the per-claim-source tally block |
| `opcode_observations.tsv` | 38 | 38 | **0** |
| `evidence_classification.tsv` | 38 | 38 | **0** |
| `outstanding_evidence.tsv` | 1264 | 1264 | **0** |
| `collisions.tsv` | 393 | 393 | **0** |
| `capture_vs_mapping.tsv` | 24 | 24 | **0** |

Row counts do not move at all. That is structural, not lucky: `promotion_review.js:765-824` starts
`claims` from the register, then adds every manifest pairing in **both** directions *unless*
`registerKeys` (direction + raw + logical) already covers it. Flipping a register row therefore
swaps that pairing's `claim_source` from `register` in one direction to `manifest_identity` in the
other, in both directions at once — hence 8 pairs = 16 differing review rows and 8 differing
`name_matched_entries` rows. **The correction re-attributes claims; it never creates or destroys
evidence.**

### 4.4 Are the five contradictions resolved?

Yes for four, honestly no for the fifth, and the "no" is informative:

| Wire | Before (register claim) | After `dir_only` | After `dir_and_class` |
|---|---|---|---|
| 2 | C→S `num=UNKNOWN sem=NAME_MATCHED body=not_captured allowed=no`; recon `register_claim_has_no_capture_row` | S→C `SOURCE_VERIFIED / SOURCE_VERIFIED`, body `all_captured_bodies_truncated`, support 13, emitter ref `Send/LoginUserInfo.cs:20`; recon `register_ahead_engine_body_proof_missing_only` | same classes; recon **`agree`** |
| 9 | as above | S→C `SOURCE_VERIFIED`, body `complete_bodies_present`; recon `register_ahead_of_engine` | recon **`agree`** |
| 14 | C→S `UNKNOWN / NAME_MATCHED`, `register_claim_has_no_capture_row` | **unchanged, byte-identical** | **unchanged** |
| 16 | as above | S→C `SOURCE_VERIFIED`, complete bodies; recon `register_ahead_of_engine` | recon **`agree`** |
| 18 | as above | S→C `SOURCE_VERIFIED`, truncated bodies; recon `register_ahead_engine_body_proof_missing_only` | recon **`agree`** |

The direction contradiction is resolved for all four rows: after the flip, no register row claims a
direction its own captures contradict, and each gains the emitter reference it previously lacked
(losing the `only name-level sources agree` note). Wire 14's contradiction is *not* resolved by any
offline patch, and neither variant touches it.

Reconciliation verdict tally, 28 register rows:

| Verdict | control | dir_only | dir_and_class |
|---|---|---|---|
| `agree` | 4 | 4 | **8** |
| `register_claim_has_no_capture_row` | 16 | 12 | 12 |
| `register_ahead_engine_body_proof_missing_only` | 1 | 3 | 1 |
| `register_ahead_of_engine` | 0 | **2** | 0 |
| `register_logical_not_exercised_by_capture` | 6 | 6 | 6 |
| `register_conflict_not_reproducible_from_capture` | 1 | 1 | 1 |

`dir_only` trades 4 no-capture-row entries for 4 over-claims, 2 of which
(`register_ahead_of_engine`, wires 9 and 16) are **permanent**: rule
[promotion_review.js:381-382](file:///D:/TRTH_SERVER_20261028-main/tools/promotion_review.js#L381)
grants the numeric top rung only to non-identity pairs whose translation was exercised, so an
identity S→C row cannot be raised by any future capture. That is the measurement behind §3.1's
evidence-class change. `dir_and_class` is the only variant that ends with **zero new verdicts of any
kind** — 4 rows simply move from `register_claim_has_no_capture_row` to `agree`.

### 4.5 Did anything else change unexpectedly?

No, and this is the strongest result in Part B. Across all three variants:

* claims by source `register 28 / manifest_identity 183 / manifest_backlog 1260 / captured_wire 13` — identical;
* semantic classes `SOURCE_VERIFIED 579 / NAME_MATCHED 905` — identical;
* numeric classes `CAPTURE_CONFIRMED 13 / SOURCE_VERIFIED 25 / UNKNOWN 1446` — identical;
* outstanding-evidence scope `C->S 630 / S->C 634` and 1264 rows — identical, 0 differing rows;
* collisions 393, identity-observation clashes 24, semantic conflicts 0 — identical;
* `promotion_allowed = yes` — **0 in all three variants**, automatic promotions 0;
* every blocked-reason count identical: 1454 `no provably complete captured body`, 1269 `semantic mapping not capture-confirmed`, 905 `only name-level sources agree`, 674 `collision chain_risk`, 215 identity-name-level-only, 18 Room-surface-at-wire, 18 Room-surface-as-claim-name, 1 `client spec does not name this wire as the claimed packet`.

One real side effect, worth naming rather than burying: the four displaced
`manifest_identity` rows (the opposite direction of each flipped pair) now carry
`wire_observed_only_in_opposite_direction_S->C`. Before the patch that note sat on the register row;
after it, it sits on the manifest claim. The note is correct in both places — no C→S record exists for
those wires — and its total count is unchanged. Nothing moved from `NAME_MATCHED` to
`SOURCE_VERIFIED` corpus-wide, because the register rows' gain and the manifest rows' loss cancel.

### 4.6 Runtime state during Part B

The runtime manifest, the approval lists and the register in the real repository were compared against
each temp workspace's copy at the end of every run: `LoginPathRegister.cs`, `R187237OpcodeTable.cs`,
`Opcodes.cs` byte-identical to the published tree; `Conf.cs` and `settings.ini` still show both gates
`false` and no translation key. `real register still Rx(2,2,…): true`.

---

## 5. Part C — DG-01…DG-04 and the 393 chain findings: decision study

Nothing in this section is implemented. It compares six candidate solutions against the four design
gaps and against the 393 chain findings, and says which decision each option actually requires from
the user.

### 5.1 The gaps restated as testable propositions

| Gap | Statement | Verified current shape |
|---|---|---|
| DG-01 | Payload position / protocol unit is not part of descriptor identity | `ProtocolMappingDescriptor` has `Process`, `Namespace`, `Direction`, `RawWire`, `Logical`, `PacketName`, `EvidenceRef`, `Evidence`, `Body`, `Collision`, `ActivationPermission` — **no position or unit field** ([ProtocolMappingDescriptor.cs:17-27](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/ProtocolMappingDescriptor.cs#L17)). The catalog's identity is `(Process, Namespace, Direction)` equality ([MappingAdmissionCatalog.cs:73](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/MappingAdmissionCatalog.cs#L73)) and its keys are `Key = Rx ? RawWire : Logical`, `Value = Rx ? Logical : RawWire` (`:84-85`) — a number pair only. |
| DG-02 | No `AuthorProcess` vs `EmitProcess` distinction | One `Process` string, hardcoded `AgentServer` at [LoginPathRegister.cs:18](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/LoginPathRegister.cs#L18). A Room-authored packet that leaves through the Agent TX hook has one place to be described, and it is the wrong one. |
| DG-03 | The catalog chain guard is one-sided | [MappingAdmissionCatalog.cs:111-119](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/MappingAdmissionCatalog.cs#L111) flags a descriptor only when `keys.Contains(Value(d))` — the **upstream** side. For `{1555→71, 71→914}` it rejects `1555→71` and leaves `71→914` `Admitted`, present in `ActivePairs`. |
| DG-04 | Descriptor width is `ushort`-only | Descriptor `RawWire`/`Logical` are `ushort` (`:19-20`), the table entries are `ushort` (`R187237OpcodeTable.cs:15-16`), the resolver maps are `Dictionary<ushort,ushort>`. Real opcode domains are narrower or differently-bounded: `NetMsg.Room.RMProtocol` has **`byte`** underlying type (asserted at `tools/tests/ProtocolSurfaceAcceptance.cs:170`, `RM_TO_User == 3`); `Opcodes` and `RoomOpcodes` are `[Flags]` enums with **no explicit base ⇒ `int`** ([Opcodes.cs:8-9](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/Opcodes.cs#L8)); `eRoomAgentProtocol.WRAP_ROOM_REQ = 10017` ([eRoomAgentProtocol.cs:22](file:///D:/TRTH_SERVER_20261028-main/AgentServer/TRCommon.Protocol/eRoomAgentProtocol.cs#L22)); the RX socket gate rejects `wire >= 8192` ([ClientConnection.cs:440](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Network.Connection/ClientConnection.cs#L440)); and `WriteOP` converts with **`Convert.ToInt16`** — signed ([PacketWriter.cs:144-148](file:///D:/TRTH_SERVER_20261028-main/AgentServer/LocalCommons.Network/PacketWriter.cs#L144)). |

### 5.2 What the 393 chain findings actually are (measured this increment)

The number was reported in Increment 8 but not characterised, and the characterisation changes the
decision. From `collisions.tsv` and `promotion_review.tsv`:

* 393 findings = **197 C→S + 196 S→C**; every one is `kind = chain_risk`; **each names exactly 2
  claimants** (786 mentions over 338 distinct pair strings, i.e. no finding is longer than a 2-step
  adjacency); 674 claims are blocked by the reason `collision chain_risk`.
* **0 of the 338 chain-adjacent pairs is an identity pair**, and **0 of them carries an
  inner-namespace CSV name at its wire number** — all 674 (per-direction) are named from the outer
  `eServer_*` table. So the chain population is genuinely entirely outer-scope.
* 13 of the 393 findings touch a `LoginPathRegister` pair (the rest are backlog-only).
* The backlog is near-permutational: 629 C→S pairs have 629 distinct inputs and 629 distinct outputs,
  and 436 of those outputs are not inputs; S→C is 631/631 with 438. That is why "chain" is common —
  translating a backlog *en masse* would frequently land on a number that is itself a key.
* Making the guard symmetric is not a small change: the downstream rule ("this claim's input is
  somebody's output") fires on **393 additional claims**, taking chain-blocked claims from 393 to
  786 of 1269 non-identity mapping claims — 62% of the entire backlog, including the register's own
  `Tx(914, 71)` pair, which today is `Admitted`.

The structural point for the decision: chain risk is only meaningful **relative to the set actually
activated**. Both instruments currently evaluate the whole 735-entry backlog as one candidate set,
which is why a design property reads as 393 findings. The runtime resolvers disagree with the catalog
about the same set on purpose: [OpcodeTxResolver.cs:51-57](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/OpcodeTxResolver.cs#L51)
and [OpcodeRxResolver.cs:49-55](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/OpcodeRxResolver.cs#L49)
throw for the **whole set** at construction (B-11: that is why the injective `{1555→71, 71→914}`
cannot even build a profile today), while the catalog vetoes **per descriptor**. A human reading the
catalog sees one pair approved; the runtime would refuse the pair set. That disagreement — not the
393 count — is DG-03.

### 5.3 Option comparison

Each option is assessed on the seven axes the spec requires. "Chain effect" is the §5.2 measurement.

| # | Option | Problem addressed | Required code changes | Compatibility with current architecture | Collision risk introduced | Regression requirements | Changes RX/TX resolver semantics? | Needs new external evidence? | Chain effect | Recommendation |
|---|---|---|---|---|---|---|---|---|---|---|
| 1 | **Namespace-aware descriptor identity** (register the namespace as data — a real domain with an owning process — instead of a free-form string, and make it part of collision analysis) | DG-01 (partly), DG-02 (partly), N-4's 18 blocked claims, and the TX-collision proof's fact that two INNER-namespace members also equal 71 | Add a validated namespace registry consumed by `MappingAdmissionCatalog` scope matching (`:73`); no descriptor field change needed (Namespace already exists); `promotion_review.js` already emits `name_namespace_basis` and the two Room-surface guards, so the offline tool needs only the registry, not new columns | **High.** Scope isolation already exists as a mechanism; this makes its input trustworthy instead of a string constant | Low — it narrows what counts as the same key space. Risk is mis-registering a namespace, which would *hide* a real collision | Descriptor/catalog unit tests plus the existing `run_descriptor_acceptance.sh` and `run_protocol_surface_acceptance.sh`; no runtime change, so no rebuild-only regression | **No.** The resolvers take flat pair lists and never see namespaces | **No** — the inner/outer attribution facts are already in the tree (CSV name columns, enum decls, dispatch switches) | **0 of 393.** Measured: no chain-adjacent pair carries an inner-namespace name | **Adopt for evidence integrity, not for chain risk.** Cheap, offline, and it is the only option that touches N-4. |
| 2 | **Payload-position / protocol-unit identity** (add "which field of which unit this number is" to descriptor identity) | DG-01 as stated: envelope number vs inner number, same value, different unit | New descriptor fields (position/unit) + catalog key includes them + admission rules for multi-unit packets; the offline tools need the same axes to avoid disagreeing with the catalog | **Medium.** The descriptor type is inert and extensible, but nothing in the runtime consumes it, and the runtime only ever reads offset 0 (TX `packet[0]|packet[1]` at `ClientConnection.cs:245`, RX `ReadLEUInt16` at `:423`) — inner envelopes are switched on **unresolved** at `:470,481,588,741,806,997,1426,1470,1594,1620` | Reduces false collisions (two units can share a number legitimately). New risk: an under-specified position field silently collapses two units back into one key — exactly today's bug with extra structure | Descriptor acceptance tests + a new fixture per multi-unit shape (outer+inner, triple, packet-in-packet) | **No** if it stays descriptor-level; **yes** if a resolver is ever asked to translate a second field — that would be a new translation point, which Increment 5 §1.2's single-pass invariant currently forbids | **No** — measured from source: 119 outer→inner adjacent `WriteOP` pairs in 117 files, 168 inner-namespace write sites, 9 files with ≥3 writes, `AG_TO_RM_TO_User` embedding an opaque `byte[]`, and 11 `Packet.Send` files whose *outer* value is a `RoomOpcodes`/`eRoomAgentProtocol` member | **0 of 393** (all chain pairs are outer) | **Design it before any multi-unit register is built.** It is a prerequisite for expressing B-13/E-5 as data, but it buys nothing on chain risk and should not be bought as a chain fix. |
| 3 | **Separate `AuthorProcess` and `EmitProcess`** | DG-02 exactly: Room-authored, Agent-emitted packets have nowhere to live; B-13's structural cause | Two fields replacing one, all 28 register rows re-declared, catalog scope matching split (`author == catalog.Process` for the runtime hook vs `emit`), admission rules stated per pair | **Medium.** Clean at descriptor level; but the register's `Rx`/`Tx` helpers hardcode one `Process`, so every row changes shape. `ProtocolMappingDescriptor` is inert, so no runtime file must change | Neutral for collisions if scope still isolates; risk is admitting an authored-elsewhere pair into the Agent resolver, which today's `:73` equality prevents | Descriptor tests + an explicit "a Room-authored descriptor cannot enter the Agent scope" case (Increment 6 test 8 already covers the shape) | **No** | **Partly.** The *pairing* is source-provable (`ServerStatus.ToRoomServer` / `NormalRoom.cs:81` `Tell(...)`), but the R187237 wire identity of a Room-authored client packet needs E-5-class evidence, which is currently un-collectable (§6.3) | **0 of 393** | **Right model, wrong order.** Without the option-2 unit axis and without E-5 evidence, this option creates a second field that nothing can fill in honestly. |
| 4 | **Width-aware opcode representation** (per-domain width + validation, instead of universal `ushort`) | DG-04 | Descriptor/catalog/resolver gain a domain descriptor with a width and a valid range; `WriteOP`'s `Convert.ToInt16` signedness and the `wire >= 8192` socket gate become explicit inputs to validation | **Medium.** Contained inside the opcode namespace; the runtime pair lists stay `ushort` and keep working, because every client-facing value in use fits | **Low** — it can only *reject* more, never admit more. Real defect closed: today a descriptor can be admitted for a number its own namespace cannot produce (`RMProtocol` is `byte`-underlying; `eRoomAgentProtocol` 10017 exceeds the client socket's 8192 ceiling) | One validation test per domain + `run_rx_acceptance.sh` / `run_tx_collision_proof.sh` unchanged (no semantics change) | **No** — validation at admission, not at resolve | **No** — widths are derivable from the declarations | **0 of 393**, but it explains why the 10000+ inter-server space can never legitimately appear as a client wire | **Adopt cheaply, and treat it as an integrity check, not a mapping feature.** Highest value per line of change among the four DG fixes. |
| 5 | **Narrowly scoped TX chain handling** (the Increment 5 §3 option 4, kept as design of record: a per-entry chain-safety grant conditioned on re-proven single-pass, both target wires capture-proven, the intermediate proven a wire in exactly one other pair, and the activated set injective) | DG-03, B-11, and the catalog↔runtime veto disagreement | Guard-local: a `ChainSafe`-style flag on the descriptor plus the same condition set re-verified at admission; catalog veto unit changes from whole-set to per-set-consistent-with-runtime, or the disagreement is documented and kept | **High.** It is the only option that lives entirely inside the guard that is already the problem; `Resolve` is untouched ([OpcodeTxResolver.cs:62-69](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/OpcodeTxResolver.cs#L62)) | Does not add collisions; *decides* which of 393 to tolerate. The naive alternative — a symmetric guard — is measurable here and is **bad**: 393 → 786 chain-blocked claims, 62% of the backlog, and it vetoes `Tx(914, 71)` | Acceptance tests per granted pair + the existing chain-guard cases must **keep passing unchanged** (`run_rx_acceptance.sh` "chain guard rejects co-activation", `run_increment7_acceptance.sh` "RX chain guard is symmetric") | **No**, provided translate-once is re-proven, not assumed. Increment 5 §1.2 is the proof of record and must be re-run after any egress-path change | **Yes — this is the blocker.** A granted pair needs its wire proven by an exercised capture (`mapping_applied=true`), which is E-8/E-9/N-1-class evidence and cannot exist while the gates stay off (§6.2) | Reduces the *relevant* set from 393 to the pairs actually activated — the 393 are an artifact of evaluating the whole backlog as activatable | **Design of record; do not widen it.** Reject "make the guard two-sided" as a global veto, and reject "delete the guard" (Increment 5 §3 option 1) as trading a loud failure for a silent one across ~772 egress sites. |
| 6 | **Serializer-level wire identity** ("each serializer declares its own outbound wire number"), assessed against actual source evidence | Would remove producer-blindness at the point of emission, in principle addressing DG-01/DG-03 | **None exists to build on.** There is no serializer↔number association of any kind today: no attributes on the ~604 `NetPacket` classes, no `Dictionary<Opcodes|ushort, serializer>` registry, no factory table keyed by opcode; `R187237OpcodeTable` is referenced only by the two resolvers and by tests | **Low.** 548 files in `AgentServer.Packet.Send` (542 with `WriteOP`, 718 call sites) plus 32 in `Packet.RoomServer` would each need a declaration, and the translation point (`EncryptPacket`) does not know which class produced a buffer | **High.** The mapping is not single-valued at serializer level: `LobbyEmptyAck.cs:7-12` takes `ushort ackOp` and 13+ different callers pass different values (`LobbyUnhandledHandle.cs:58-152`); `PieroOlympicPackets.cs:46`, `UnknownCMPacket1.cs:8` take a variable; `UpdateMission_ACK.cs:25` writes `(short)257` with no enum at all; 119 outer+inner pairs, 9 triple-opcode files, `AG_TO_RM_TO_User` opaque inner packet, 11 files whose outer value is a Room-namespace member | Would require re-auditing every egress site and every one of the 4 non-constant opcode arguments | **Yes** — it moves translation from a value map to a producer context, which is a change of the approved architecture (this is Increment 5 §3 option 3, already judged "architecturally right, out of scope without separate approval") | **No** — every needed fact is in source | **0 of 393** | **Not supported by the evidence.** The instruction "if supported by actual source evidence" fails at three independent points: no association mechanism exists, the opcode argument is not always a compile-time constant, and one serializer routinely emits more than one number. **Reject for this architecture.** |

### 5.4 What the user is being asked to decide, and in which order

1. **DG-04 / option 4** — accept width validation as an integrity check. Cheapest, offline, no
   evidence dependency, no semantics change.
2. **DG-01 + DG-02 / options 1 → 2 → 3 in that order** — these three are one decision about whether
   the descriptor model is allowed to express multi-unit protocol at all. Option 1 (namespace
   registry) is the only one of the three with no evidence blocker, so it is the natural first step;
   options 2 and 3 should be decided as a pair, because a position field without author/emission
   attribution reproduces B-13 in a new shape.
3. **DG-03 / option 5** — decide the *unit of veto* (whole-set, as the runtime resolvers do, or
   per-descriptor, as the catalog does) before deciding any chain exception. The two instruments
   currently disagree about the same pair set, and that disagreement is a correctness problem
   independent of the 393.
4. **Option 6** — record as rejected, with §5.3's three measurements as the reason.

No option in this table requires opening a gate. Only option 5 requires external evidence at all, and
that is E-8/E-9-class, i.e. an activation decision.

---

## 6. Part D — is the requested capture set sufficient?

Assessed against the runbook §3.1 checklist and the E-*/N-* inventory, using the corpus and the
instrument's call graph. No client was started and no capture was collected in this increment.

### 6.1 Verdict per requested row

| Runbook row | Asked for | Sufficient as asked? | Measurement |
|---|---|---|---|
| 1 | S→C `71` (GET_AVATAR_ACK) | **No — unsatisfiable as literally stated.** Two separate problems. (a) *Number*: with `EnableTxTranslation=false` the socket can only ever show the logical value, because `Profile.Tx.Resolve` returns its input unchanged ([OpcodeTxResolver.cs:64-66](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/OpcodeTxResolver.cs#L64)); `GET_AVATAR_ACK.cs:15` writes logical **1555**, so a gates-off capture shows `S->C 1555`, never `71`. (b) *Emission*: neither 71 nor 1555 is in the corpus at all (38 observed wires, `1555` absent), so the packet has never been sent in any captured session. Reachable paths do exist — `new GET_AVATAR_ACK(...)` at `PackedAckMap.cs:113,144,291` and `CoupleHandle.cs:231`, `GET_AVATAR_FAIL_ACK` at `ItemHandle.cs:41,233,257`, and RX `case Opcodes.eServer_GET_AVATAR_REQ:` at `ClientConnection.cs:573` — so the trigger is "the client must actually ask", not "reach the lobby". Split the ask: (i) collect `S->C 1555` (+ its 353-byte success body and 4-byte fail body) under gates-off — proves liveness and body, caps at `SOURCE_VERIFIED`; (ii) obtain `71` only in an activation-approved session (E-9 class). Also note B-12 (`GET_AVATAR_ACK` and `GET_AVATAR_FAIL_ACK` share logical 1555 with different shapes) means one wire number cannot describe both. |
| 2 | S→C `377` (GAME_OPTION_GET_ACK) | **No for the number, yes for the substance.** Same identity argument (emitter writes logical **815**, [GameOptionGetAck.cs:14-19](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Packet.Send/GameOptionGetAck.cs#L14)); neither 815 nor 377 is observed. The route *is* live — `case Opcodes.eServer_GetGameOption:` at `ClientConnection.cs:506` → `LobbyHandle.cs:192 Client.SendAsync(new GameOptionGetAck(payload, last))` — so opening the options panel must produce `S->C 815`; its absence means the panel was never opened in the captured sessions. Ask for `815` full-body with the 2 flag bytes decoded, and reserve `377` for an approved activation session. |
| 3 | C→S `1004`, currently truncated | **Yes.** 8 records, len 728..734, `all_captured_bodies_truncated`, `mapping_applied=unknown`, all `dump-v1`. A v2 capture with `ProtocolCaptureFullBody=true` and cap 65536 records it whole (≤ 734 ≪ cap). Closes E-3's 1004 half. Note the register's RX row also flags `CollisionStatus.WireCrossing` (logical 429 is `ANUBIS_START_GAME_ACK`'s wire), and `case Opcodes.eServer_GAME_OPTION_SET_REQ:` exists at `:509` — so this row is body evidence, not pairing evidence. |
| 4 | S→C `1200`, currently truncated | **Body: yes. Naming: no.** 10 records, len 23846..23846 (within cap, and §2.2's 2 GiB budget is right), `all_captured_bodies_truncated`. But N-4's blocking reason is not length: the only client name at wire 1200 is `eRoom_STEPPED_MY_BIRTHDAY_CAP_REQ` while the outer table names 1200 as `eServer_GET_SERVERSETTING_INFO_ACK` at another index. A complete body cannot lift an inner-namespace-name block (`promotion_review.js:374-378`), so this row needs the option-1 namespace rule **and** E-4-class naming evidence, not just bytes. |
| 5 | `1456` C→S, `190` S→C, `815` S→C | **Yes for capture, and `815` is the row that also feeds #2.** Absent from the corpus; all three are ≤ the cap. E-2's field-layout half still needs the client-side decoder for the `1004`/`1456` bodies — a complete body proves *length and bytes*, not field types (project memory trap: field types come from declarations, never from sizes). |
| 6 | `983` C→S + `653` S→C | **Yes**, with the same semantic ceiling: `653` is also the logical of `eServer_DOM_INFO_ACK → 425`, i.e. a chain-adjacent value (§5.2), so these rows land inside the 393 and cannot be activated as a set without the option-5 decision. |
| 7 | `2050` S→C (a kick) | **Yes.** |
| 8 | `1761` C→S, `217` C→S | **Present and complete** (both `complete_bodies_present`), and the row already says the mapping-exercised version is E-8. Correct: nothing new to collect while the gates stay off. |
| 9 | Room wrapper `10017` + inner Room opcodes, both directions, inside a Room | **No — the instrument cannot produce it.** `ProtocolDump` is wired only into `AgentServer`'s client connection (`Tx` call site `ClientConnection.cs:258`, `Rx` call site `:426`, plus `Unhandled`). The Agent→Room path is Akka messaging, not a `ClientConnection`: `NormalRoom.cs:81,89 value.Tell(new AG_TO_RM_TO_User(...).ToArray())` and `ServerStatus.ToRoomServer(...)` (`GuildFarmHandle.cs:86`, `Account.cs:1168`). `RoomServer` has its own `LocalCommons.Network` copy and **no `ProtocolDump` reference anywhere in `RoomServer/**`**. Separately, `10017` is not a legal client wire at all — the RX path rejects `wire >= 8192` (`ClientConnection.cs:440`). So E-5/N-4 need either a new RoomServer-side dump instrument (a code change, outside this increment) or a client-side capture outside this workspace. The runbook asks for evidence its own §1 switch map cannot generate. |
| 10 | Community / LBS inner payloads | **Not by `ProtocolDebug` either**, for the same reason: the inner envelopes are switched on unresolved numbers (`ClientConnection.cs:588,741,806,997,1426,1470,1594,1620`), so their opcode bytes are inside the payload the dumper treats as body. A v2 body does capture those bytes, which is enough to *see* them but not enough to name them — that is E-7. |
| 11 | wire `363` C→S | **Correctly classified as not-a-capture item.** Present and complete (len 35, `complete_bodies_present`), unnamed in the 2450-row client table. Needs a name (E-4) or a decode, not bytes. |

### 6.2 Missing capture *settings* (the runbook's own gaps)

* **D-1 — no checklist row for a mapping-exercised session.** E-8, E-9 and N-1 all need traffic with
  `mapping_applied=yes` and `raw != logical`; runbook §3.1 has no row producing it, and §3.3 forbids
  the configuration that would ("No translation gates flipped"). §1.3 line 96-99 acknowledges that
  class of capture exists but never specifies how to collect it. The gap is worse than a missing
  checklist line: approved pairs are compiled data — `FromManifest` reads
  `R187237OpcodeTable.ApprovedRxEntries` / `ApprovedTxEntries`
  ([OpcodeRxResolver.cs:70-72](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/OpcodeRxResolver.cs#L70))
  and **no `settings.ini` key can supply a mapping**. Producing `mapping_applied=yes` traffic
  therefore requires a source edit to the approval list, a rebuild, and an activation approval — an
  Increment-9B/10 decision, not a capture setting. The runbook should say so explicitly, or its §3.3
  ban reads as making E-8/E-9/N-1 uncollectable by construction.
* **D-2 — `mapping_applied` is `unknown` for every one of the 411 existing records.** Confirmed
  field-level: all 38 observation rows report `mapping_applied=unknown` and all records are
  `dump-v1`/`seen-v1`/`intercept-v1`. So no offline re-reading of the current corpus can ever close
  N-1's 24 clashes (this reproduces N-2 from the inside).
* **D-3 — the dump-side name table now exists, so a v2 capture will be named.**
  `tools/trgame_client_opcodes.tsv` is present with 2450 rows + header, generated from
  `csv/trgame_unpacked_opcode.csv`, and `ProtocolDump` searches `tools\…`, `..\tools\…` and
  `trgame_client_opcodes.tsv` ([ProtocolDump.cs:459-461](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Network/ProtocolDump.cs#L459))
  — from `bin`, `..\tools\` resolves. The existing rows show `raw_name=?` only because they predate
  it. This removes one earlier worry (§1.3's `wireNameTable=… rows=2450` line is now actually
  achievable) and should be recorded as *ready*, not *missing*.
* **D-4 — `SESSION.txt` (§4.3) needs two more fields** to attribute what a v2 capture will contain:
  (i) `surfaces_visited:` login / lobby / in-game / room / community / LBS — because 17 of the 24
  identity-observation clashes and the entire E-5 class are room-or-later, and today's 121
  ambiguous-window records (N-9) cannot be attributed by time alone; (ii) `emission_expected:` which
  S→C packets the session was *supposed* to trigger, so an absent row is a finding rather than a gap
  in the checklist.
* **D-5 — nothing in the requested set closes E-4, E-6 or E-7.** E-4 (authoritative client opcode
  name table) is a document, E-6 is deployed-binary identity from Room and LBS hosts, E-7 is the
  client's Community inner table. The runbook lists them as capture rows #10/#11-adjacent; they
  should be marked "not a capture" so a well-run session is not scored as having failed.

### 6.3 Sufficiency summary

| Evidence gap | Closed by the requested set? |
|---|---|
| E-1 (S→C bodies of 1555/815) | **Partly** — bodies yes once emission is triggered; the *numbers* 71/377 no (D-1) |
| E-2 (field layout of 1456/2050/983/653/190/815/1004) | **Partly** — bytes yes, field types need declarations, not capture |
| E-3 (full-length 1004, 1200) | **Yes** |
| E-4 (client name table) | **No — not a capture** |
| E-5 (Room wrapper 10017 + inner Room opcodes) | **No — un-instrumented path** (§6.1 row 9) |
| E-6 (binary identity of Room/LBS hosts) | **No — not a capture** |
| E-7 (Community inner payload table) | **No — payload-internal, needs E-4/E-7-class data** |
| E-8 (post-translation liveness 1761/217) | **No — needs D-1's activation-approved session** |
| E-9 (both bases for aligned symbols) | **No — same** |
| N-1 (24 identity-observation clashes) | **No — same, and `mapping_applied` is `unknown` on every existing row** |
| N-2 (corpus predates full-body instrument) | **Yes** — a v2 capture is exactly what this asks for |
| N-4 (18 Room-surface-named claims) | **No — needs the option-1 namespace rule plus E-5** |
| N-5 (wire 363 unnamed) | **No — needs a name** |
| N-9 (121 ambiguous session windows) | **Yes**, provided `SESSION.txt` is filled and D-4's fields are added |

---

## 7. Updated blockers

| Id | Blocker | Status after 9A | Change |
|---|---|---|---|
| **B-14 / N-3** | Five register rows declare a direction their own cited captures contradict | **4 of 5 closeable offline, patch measured, not applied.** Wire 14 re-scoped: direction provable, identity unresolved | Was OPEN-generic; now has an exact 8-field patch with before/after results (§3.1, §4.4) |
| **New — R-01** | Register `EvidenceClass.CaptureConfirmed` on the four identity TX rows is a permanent over-claim: identity S→C rows cannot exceed rank 2 by rule | OPEN, resolved *inside* the §3.1 patch; unresolved if only the direction is fixed | New finding, measured in §4.4/§4.6 |
| **New — R-02** | `LoginCheck.cs:10` is cited-shaped evidence that is dead code (`new LoginCheck(` occurs nowhere); only `LOGIN_AUTH_ACK_THAI.cs:12` can emit wire 16 | OPEN as a register-citation hygiene item; the patch records it | New finding |
| **New — R-03** | Register row 16's `EvidenceRef` states a single length (`len35`) where the captures show two (`len29|35`, `pkt_len_distinct=2`) | OPEN; corrected in the proposed patch | New finding |
| **DG-03 / N-6** | 393 chain findings, and the catalog (per-descriptor veto) disagrees with the resolvers (whole-set throw) about the same pair set | **Characterised, not closed.** Naive two-sided guard measured: 393 → 786 blocked claims (62% of backlog) | Refocused from "count" to "unit of veto" |
| **DG-01 / DG-02** | Multi-unit protocol is inexpressible as descriptor data; Room-authored/Agent-emitted has no place | Unchanged, now with measured counts: 119 outer→inner pairs in 117 files, 168 inner write sites, 9 triple files, 11 Room-named-outside files | Evidence strengthened |
| **DG-04** | `ushort`-only width with no domain validation | Unchanged; concrete defects identified (`RMProtocol` byte, `10017` vs the 8192 socket gate, `Convert.ToInt16` signedness) | Sharpened |
| **B-05 / B-12 / E-1** | GET_AVATAR family wire identity and two-shape single logical | **Re-scoped**: gates-off capture cannot show `71`; must split liveness (1555) from pairing (71) | Now blocked by D-1 as well as by emission never having been observed |
| **E-5 / N-4 / DG-02 half** | Room wrapper evidence | **Escalated to an instrument gap**: no `ProtocolDump` on the Agent→Room path and none in `RoomServer/**` | Was "absent from capture set"; now "uncollectable with current instrumentation" |
| **E-8 / E-9 / N-1** | Mapping-exercised evidence | **Escalated**: not a capture setting — requires a compiled approval-list edit + rebuild + activation | Was "only by activating a mapping"; now with the mechanism named |
| **B-13** | Room-declared divergence | Unchanged | — |
| **B-10 / N-5** | wire 363 unnamed | Unchanged; runbook row 11 correctly says "needs a name" | — |
| **N-7** | 905 claims semantically `NAME_MATCHED`, 0 promotable | Unchanged and **unchanged by the patch** (§4.5) — confirms the patch is integrity, not progress | — |
| **N-8** | Shipped default `ProtocolDebug=true` vs the OFF-by-default rule | Unchanged (`settings.ini:29` still `ProtocolDebug=true`, `ProtocolCaptureFullBody=false`) | — |

Task 12 status: **not complete.** 0 promotions allowed, both gates off, both approval lists empty, and
every E-class blocker still open. Increment 9A closed one internal consistency question and produced
decision material; it did not advance the evidence ladder.

---

## 8. Verification

### 8.1 Suites run at delivery (all against the untouched repository)

| Suite | Result |
|---|---|
| `bash tools/run_increment8_acceptance.sh` (`capture_intake_selftest.js`, `evidence_classify_selftest.js`, `increment8_regression.js`) | capture intake selftest PASS · **18/18** evidence-classify checks · **16/16** increment-8 regression cases T01–T16 |
| `bash tools/run_rx_acceptance.sh` | `ALL ACCEPTANCE CASES PASSED` (incl. "chain guard rejects co-activation 1555->71 + 71->914", "default-OFF TX: no translation, no copy, opcode preserved") |
| `bash tools/run_tx_collision_proof.sh` | `TX COLLISION PROOF PASSED` (incl. "producer-blind: value 71 rewrites to 914 whatever packet emitted it", "two INNER-namespace members also equal 71") |
| `bash tools/run_descriptor_acceptance.sh` | `ALL DESCRIPTOR ACCEPTANCE CASES PASSED` (register gated ⇒ 0 active pairs both directions; RX/TX gate OFF ⇒ passthrough; translate-once intact) |
| `bash tools/run_protocol_surface_acceptance.sh` | `PROTOCOL SURFACE ACCEPTANCE PASSED` (DG-02 coverage hole; `RMProtocol` underlying-type assertion at `:170`; chain guard intact) |
| `bash tools/run_increment7_acceptance.sh` | **80 PASS / 0 FAIL** |

### 8.2 State guards re-checked, not inherited

| Guard | Evidence |
|---|---|
| Runtime manifest unchanged | `R187237OpcodeTable.cs` byte-identical to the published copy in every temp workspace; 735 `new Entry(...)` rows; `ApprovedRxEntries` (`:768`) and `ApprovedTxEntries` (`:773`) both empty lists |
| Approved RX/TX entries empty | suites T14/T15 pass; catalog `ActivePairs == 0` under `FromManifest(false)` and `FromManifest(true)` |
| Translation gates OFF | `Conf.cs:210`, `:219` both `false`; no `EnableRxTranslation`/`EnableTxTranslation` key in `bin/settings.ini` (absent ⇒ code default) |
| No service or client testing | no `AgentServer`/`RoomServer` process; `protocol_dump.tsv` / `opcodes_seen.tsv` / `intercept.txt` all still `2026-11-09 04:49:55.491` |
| Existing evidence files unchanged | 13 of 15 artifacts byte-identical to a fresh reproduction; content-equal for the remaining 2 apart from `generated_at_utc` and the workspace `root` label; every Increment-8 figure still matches (§1). Four classify outputs re-written at 01:04 with identical bytes — disclosed in §1 |
| Proposed temp results reproducible | §4.1 method + §4.2 control validation; three variants re-run from scratch in this session |
| Register untouched | all five rows still read `Rx(...)`; `grep -nE "Rx\((2|9|14|16|18), "` returns the 5 shipped lines at `:35,42,47,49,51` |
| No build performed | correct for this increment: no C# file was modified, so nothing needed rebuilding; the last Release output predates the work |

---

## 9. Exact next recommended increment

**Task 12 — Increment 9B: Apply the register integrity patch and choose the veto unit.**
Suggested order, each step independently approvable:

1. **Apply §3.1's 8-field patch** (`dir_and_class`), re-run the chain in a temp copy first and then
   into `reports/Task12/evidence/`, and ship the before/after tables from §4.4/§4.6 as the acceptance
   evidence. Expected: `agree 4 → 8`, zero new `register_ahead_*` verdicts, 0 promotions allowed.
2. **Decide the veto unit (DG-03)** and record it: per-descriptor catalog vs whole-set resolver
   throw. Write the decision down before any descriptor is admitted, because §5.2 shows the two
   instruments currently disagree about `{1555→71, 71→914}`.
3. **Adopt option 4 (width/domain validation)** as an admission-time integrity check: it needs no
   evidence, no runtime change, and closes a real defect class (`RMProtocol` byte-domain, the 8192
   client-wire ceiling, `Convert.ToInt16` signedness).
4. **Adopt option 1 (namespace registry)** and re-measure N-4's 18 blocked claims against it. Do not
   expect it to move the 393 (measured: 0 of 393).
5. **Instrument the Agent↔Room path, or declare E-5 un-collectable.** Until one of those is true,
   runbook §3.1 row 9 asks for evidence that cannot exist (D-1/E-5). Prefer an explicit
   "not-collectable-with-current-tools" status over a silent expectation.
6. **Amend the runbook** with D-1…D-5: a separate activation-approved capture session class (with the
   compiled-list-edit + rebuild prerequisite stated), the two new `SESSION.txt` fields, the corrected
   wording of rows #1/#2 (1555/815 liveness vs 71/377 pairing), and rows #10/#11 marked not-capture.
7. Then, and only then, a capture session — still requiring its own approval, still with the gates
   off unless activation is separately granted.
