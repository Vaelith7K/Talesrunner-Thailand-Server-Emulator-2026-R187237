# TalesRunner Task 12 — Increment 9J: Sensitive Capture Redaction

Date: 2026-11-11
Repository: `D:/TRTH_SERVER_20261028-main`
Branch: `master`
Baseline HEAD at start: `db8e274e4cda8ba8ad37f3cb52fd533bbf455cb3` — *Task 12 Increment 9I: deliver the capture provenance report*
Nature of the work: **a security fix to diagnostic logging.** Synthetic fixtures only. No client, no server,
no login, no packet experiment, no real capture, no translation gate touched.

---

## 1. Baseline HEAD and Git state

Measured before any edit in this increment:

| Check | Value |
|---|---|
| Repository root | `D:/TRTH_SERVER_20261028-main` |
| Branch | `master` |
| HEAD | `db8e274e4cda8ba8ad37f3cb52fd533bbf455cb3` (the expected 9I delivery commit) |
| Index before staging | empty (0 staged paths) |
| `git config user.name` / `user.email` | both unset → inline `-c` identity required and used; no Git config was changed |
| `core.autocrlf` | `true` on this machine (pre-existing, not modified); `.gitattributes` pins `*.tsv/*.md/*.js/*.json text eol=lf` |
| Untracked files at start | exactly the three 9E/9F artifacts that every increment must preserve |
| `bin/Logs/Agent/` | 20 files, present, hashed before any work (§14) — and `bin/` is gitignored at `.gitignore:2`, so capture data cannot be staged |

No `git reset`, `git clean`, `git stash`, `git checkout --`, `git commit --amend`, or file-overwriting
revert was used at any point in this increment.

---

## 2. PART A — Increment 9I finalization result: **PASS**

The 9I commits were verified from Git objects, not from the working tree:

| Item | Value | Result |
|---|---|---|
| 9I Commit A | `7ed05c6ec4070f3dd5c7a84bb123f2d90defda03` | parent `ef65231988d6b9f6e313fb8aace8a2d33bb65144` (9H), 20 paths, 4806 insert / 509 delete — the provenance implementation |
| 9I Commit B | `db8e274e4cda8ba8ad37f3cb52fd533bbf455cb3` | adds exactly one path, `reports/Task12/Task12_Increment9I_Capture_Provenance_Report.md` — the report split is correct |
| 9I suites re-run | `run_increment9i_acceptance` 111/111, `capture_provenance_intake_acceptance` 29/29 | PASS (§9) |
| Preserved untracked files | 3 files, SHA-256 `eabfdb57…d23f338e`, `1e75bb06…72a99ea1`, `363c4976…3ece7baf` | identical, untouched, still untracked |
| Corpus integrity | 411 captured payload values in `bin/Logs/Agent/protocol_dump.tsv` | 0 changed |

No 9I file had to be repaired, so PART A produced no commit: 9I was already finalized at `db8e274`, which is
the baseline this increment builds on.

---

## 3. Sensitive opcode and log surface matrix (B2)

No opcode number is guessed from a name. The withheld set is **derived** in
`CaptureRedactionPolicy.Build()` from `Enum.GetValues(typeof(Opcodes))` in two groups, so a future enum
member added to the login path is withheld without anybody remembering to update a list:

* **group 1 — name fragments** (`SensitiveNameFragments`): `LOGIN`, `ECC`, `SESSIONKEY`,
  `CLIENT_HASH_CHECK`, `USER_CONNECTION_POSSIBLE`, `NOTIFY_MY_UDP` → opcodes 1-4, 8, 9, 12, 13, 15-18, 72, 243;
* **group 2 — pre-auth names whose body this server never parses** (`UnclassifiablePreAuthNames`, exact enum
  names): `eServer_I_AM_COMPLETE_FULL_CONNECTION` (10), `eServer_DUMMY_11` (11), `eServer_PRELOGIN_19` (19),
  `eServer_PRELOGIN_1188` (1188), `eServer_RX_1077` (2039) — each is whitelisted before authentication and its
  body is either read by no handler or ignored by it, so its contents cannot be classified and rule 9 applies.

| Direction | Opcode / Source | Sensitive data in the payload | Logging location | Treatment delivered |
|---|---|---|---|---|
| C→S | `1 eServer_LOGIN_REQ` | account, password material, client hash | `ProtocolDump.Rx` (instrument), `IConnection`/`IConnection2` framing errors | hex body replaced by `REDACTED`, `redacted=yes`, `cap_len=0` |
| C→S | `15 eServer_LOGIN_AUTH_REQ` (66 B) | account, encrypted password, hash | `ProtocolDump.Rx`; `LoginHandle.cs:104/111/143` | instrument withholds; the handlers state counts/candidates only, account via `RedactAccount` |
| C→S | `17 eServer_ECC_SESSIONKEY_EXCHANGE_REQ` (257 B) | client ECC public key / key-exchange material | `ProtocolDump.Rx`; `ClientConnection.cs:450` | withheld, `RX auth-frame … bytes=N redacted=yes` |
| S→C | `16 eServer_LOGIN_AUTH_ACK` (29/35 B) | login result + account | `ProtocolDump.Tx`; `LOGIN_AUTH_ACK_THAI.cs:24`; `LoginHandle.cs:143` | body withheld; name → `<redacted>` |
| S→C | `18 eServer_ECC_SESSIONKEY_EXCHANGE_ACK` (259 B) | 256-byte server key material | `ProtocolDump.Tx`; `LoginHandle.cs:271` send path | withheld on both bases |
| C→S / S→C | `2,3,4,8,9,10,11,12,13,14,19,72,243,1188,2039` | login-window / pre-auth frames (auth result, protocol-version rejection, NOTIFY_MY_UDP, I_AM_COMPLETE, CLIENT_HASH_CHECK REQ/ACK, USER_CONNECTION_POSSIBLE, PRELOGIN, wait-login state, estimated remain time, ANUBIS/PRELOGIN 1188, RX_1077 2039) | instrument + the catch-all dump | withheld; 2039 is included because `eServer_RX_1077 = 2039` sits in that window |
| both | opcode whose name is unknown on **both** bases | role unknowable → possibly a login frame | `ProtocolDump`, `ClientConnection.cs:1868-1875` catch-all | fail-closed: rule 9 → withheld (`IsUnclassifiable`) |
| C→S | first frame of any connection, unparsed | an undecrypted login request | 12 × `LocalCommons.Network/IConnection.cs` / `IConnection2.cs` framing faults (6 projects each compile their own copy) | `bytes={n} buffer=REDACTED redacted=yes`; the offset/length/ip numbers that diagnose the framing bug are kept |
| C→S | opaque UDP blobs before any opcode is known | unknown, may be login | `RelayServer …/ClientConnection.cs` unknown-packet, `UdpIntercept`, `RawUdpHost`, `UdpHoneypot`, `UDPHandle.cs:126 ConnectUser`, `CommunityAgentServer …/C/ClientConnection.cs` unhandle + receive-error, `CommonHandle.cs:193`, `LoadBalanceServer …/ClientConnection.cs` (incl. `HASH_CHECK_REQ` body), `RoomServer/AgentServer.cs` farm frames, `CmIntercept` | withheld with an explicit `redacted=yes` / `body=REDACTED` state |
| — | account name in plain text | 11 call sites across `LoginHandle.cs` (7), `ClientConnection.cs` (3), `LOGIN_AUTH_ACK_THAI.cs` (1) | same lines | `CaptureRedactionPolicy.RedactAccount(...) → <redacted>`; **no digest is ever substituted** (rule 5) |
| — | payload text + SHA-1 of every captured body published into a *tracked* artifact | `tools/capture_intake.js` → `reports/Task12/evidence/capture_records.json`, and a real account id in `sessions.json` | offline chain | `publishRecord()` drops `hex_text`/`hex_sha1`; account → `<redacted>`; artifacts republished (§6, §14) |

Deliberately **retained** (audited, not overlooked, and pinned so they cannot silently grow):

| Retained site | Why it is not a credential sink | Pin |
|---|---|---|
| `RelayServer/RelayServer.Network.Packet/UDPHandle.cs` :35 :53 :64 :108 — four `BitConverter.ToString(ack)` | the bytes are server-generated `Send e*ACK` frames the relay itself built; no client data reaches them | 9J suite pins the count at exactly 4 **and** that every one is a `Send e*ACK` line |
| `DyeingHandle.cs` ×3 | parameters bound into a SQL statement, never written to a log | inventory §11 |
| `XignCodeRuntime.cs` ×1 | file digest for the anti-cheat hash check, not a packet | inventory §11 |
| `TrgameUdpPoke.cs` (relay) | audited explicitly because rule B2 names "session key or token": it performs **no** byte-to-text conversion at all, and its two log lines carry only a port, `bytes=<length>` and the numeric session index read back from `login_ok.flag`. That index is a correlation id of the same class as the `connection_id` rule 2 keeps, not key material — the 256-byte ECC exchange it stands in for never appears here | §11 scan; absent from the byte-to-text inventory by construction |
| 4-byte `08-07-01-40` cited in three evidence files | the non-sensitive `GET_AVATAR_REQ` body the evidence chain uses as capture proof | 9J intake check asserts it is the *only* dash-hex run anywhere in the tracked evidence tree |

`eServer_ADD_HACKING_TOOL_HASH_ACK` (**opcode 5**) is explicitly **outside** the withheld set and the suite
pins that — it is the anti-cheat hash ACK, a credential-free frame — so the set cannot quietly widen into
anti-cheat traffic the operator still needs to see.

---

## 4. Redaction design and fail-closed behaviour (B3)

New file `AgentServer/AgentServer.Network/CaptureRedactionPolicy.cs`, plus one decision point in
`ProtocolDump.Write()`:

```csharp
bool redact  = CaptureRedactionPolicy.IsSensitive(wire, logical)
            || CaptureRedactionPolicy.IsUnclassifiable(rawName.Name != "?", logicalName.Name != "?");
int  cap     = redact ? 0 : ResolveCaptureBytes(live && !unhandled, Conf.ProtocolCaptureFullBody, VerboseDump(), Conf.ProtocolCaptureMaxBytes);
int  captured= redact ? 0 : Math.Min(len, cap);
string hex   = redact ? CaptureRedactionPolicy.RedactedBodyMarker : Hex(body, cap);
```

`redact` is computed **before** the capture ladder, so the ladder can never override it. The nine rules:

| # | Rule | Implementation | Proven by |
|---|---|---|---|
| 1 | a sensitive opcode never writes raw/hex body | `cap=0`, `captured=0`, hex column = `REDACTED` | suite A/B; mutations `fullbody_overrides_redaction`, `policy_redacts_nothing`, `tx_skips_redaction` |
| 2 | keep non-revealing metadata | timestamp, direction, phase, raw opcode, logical opcode, `mapping_applied`, packet length, capture length, connection_id, redacted state all still written | suite E + §6 |
| 3 | explicit state | `redacted=yes` in `intercept.txt`, `redacted` column (`yes`/`no`) in both TSVs, `body_status=redacted` in the intake | suite A/B + §7 intake; mutation `intake_redacted_counts_as_captured` |
| 4 | no placeholder mixed into hex | the marker is a whole-field word, written *instead of* `Hex(...)`; `Hex()` is never fed a placeholder | suite F; mutation `inner_bytes_leak` |
| 5 | no hash of a sensitive payload | nothing anywhere digests a body; `RedactAccount` returns the constant `<redacted>`, and the intake no longer publishes `hex_sha1` at all | suite H; mutations `intake_publishes_payload`, `auth_ack_account_returns` |
| 6 | Full Body Capture cannot override redaction | `Conf.ProtocolCaptureFullBody` is consumed only inside `ResolveCaptureBytes`, which is on the non-redacted branch | suite C; mutation `fullbody_overrides_redaction` (16 assertions red) |
| 7 | `protocol_dump_verbose` cannot override redaction | the verbose marker file is emitted as `REDACTED` for a redacted row | suite C; mutation `verbose_overrides_redaction` |
| 8 | the 256 → 65536 cap raise leaks nothing | ladder is 16 / 256 / configured clamped to [256 B, 4 MiB]; a redacted row short-circuits to 0 before the cap is consulted | suite C/E |
| 9 | uncertain classification ⇒ redact | `IsUnclassifiable` when neither basis names the wire, and the catch-all dump is gated by `IsSafeToDumpSingleBasis(num)` (false for opcode 0) | suite D/G; mutations `unclassifiable_dropped`, `single_basis_classification`, `clientconnection_catchall_ungated` |

The name-lookup failure mode is closed structurally: `redact` keys on **both numeric bases plus** the
lookup-failure test, never on the resolved name alone — mutation `redaction_keyed_on_name_only` proves that
reducing it to a name test turns 16 assertions red.

What redaction does **not** do: it does not disable `Conf.ProtocolDebug`, does not disable
`ProtocolCaptureFullBody`, does not shrink `ProtocolCaptureMaxBytes`, does not stop rotation, and does not
suppress a row. Every sensitive packet is still fully represented in the ledger by its metadata.

---

## 5. Files changed and why (Commit A, 53 paths, +4036 / −1537)

| Group | Paths | Reason |
|---|---|---|
| Policy | `AgentServer/AgentServer.Network/CaptureRedactionPolicy.cs` (new), `AgentServer/AgentServer.csproj` | the classifier itself; the csproj gains the one `<Compile Include>` so it ships |
| Instrument | `AgentServer/AgentServer.Network/ProtocolDump.cs` | schema v4: `redact` decision ahead of the ladder, `redacted` column in both TSVs and in `intercept.txt`, header rollover |
| Agent login sinks | `LoginHandle.cs` (9 lines), `ClientConnection.cs` (5), `LOGIN_AUTH_ACK_THAI.cs` (1) | the paths that actually carry credential data, per §3 |
| Framing copies | 12 × `*/LocalCommons.Network/IConnection.cs` + `IConnection2.cs` (Agent, CommunityAgent, LoadBalance, LocalCommons, Relay, Room) | each project compiles its own copy; the first frame of a connection is an undecrypted login request |
| Sibling servers | `RelayServer`: `…Connection/ClientConnection.cs`, `UdpIntercept.cs`, `RawUdpHost.cs`, `UdpHoneypot.cs`, `UDPHandle.cs:126` · `CommunityAgentServer`: `…Network.C/ClientConnection.cs`, `CmIntercept.cs`, `CommonHandle.cs` · `LoadBalanceServer`: `…Network.Conn/ClientConnection.cs` · `RoomServer`: `RoomServer/AgentServer.cs` | opaque-buffer and intercept writers (§3) |
| Register citations | `AgentServer/AgentServer.Structuring.Opcode/LoginPathRegister.cs` (3 lines) | the LoginHandle/ACK edits moved lines, so three citation coordinates were re-anchored (135→145, 294→271, 366→348, `LOGIN_AUTH_ACK_THAI.cs:12→13`) — required by the 9G citation-integrity contract, no opcode/direction/evidence class changed |
| Offline chain | `tools/capture_intake.js` | v4 parsing, `redacted` as a fourth body state, `publishRecord()` strips payload text and digest |
| Existing suites adapted | `tools/tests/CaptureProvenanceAcceptance.cs`, `Increment7RoomAlignmentAndCaptureReadiness.cs`, `capture_intake_selftest.js`, `capture_provenance_intake_acceptance.js`, `increment8_regression.js`, `tools/run_increment7_acceptance.sh`, `run_increment9c_acceptance.sh`, `run_increment9i_acceptance.sh`, `run_increment9i_mutation_controls.sh` | each expected the pre-v4 column set; see the per-file reason in §7 |
| New 9J suites | `tools/tests/CaptureRedactionAcceptance.cs`, `capture_redaction_intake_acceptance.js`, `capture_redaction_mutations.js`, `tools/run_increment9j_acceptance.sh`, `run_increment9j_mutation_controls.sh`, `run_increment9j_regression_table.sh` | B5 acceptance + mutation controls + the one-command regression table |
| Republished artifacts | 8 files under `reports/Task12/evidence/` | §6 and §14 — this is the change that removes the credential payload text and the account id from tracked files (897 insert / 1295 delete: net −398 lines) |

Old expectations that were **replaced rather than relaxed** (spec B6 allows this only with a reason):

| Suite | Old expectation | New expectation | Reason |
|---|---|---|---|
| `capture_intake_selftest.js`, `CaptureProvenanceAcceptance.cs`, `Increment7RoomAlignmentAndCaptureReadiness.cs` | a captured row's hex column is the body | the hex column is `REDACTED` for a sensitive wire and `cap_len` is 0 | the security contract, not a convenience: a row that keeps its hex for opcode 15 is a leak |
| `capture_provenance_intake_acceptance.js` | published record columns include a body digest | digest column gone; `redacted` appended | rule 5 |
| `increment8_regression.js` T12 | published evidence is reproducible with the pre-9J intake output | reproducible against the republished v4 artifacts | the artifacts are now derived from a tool that withholds payloads |

No assertion count was lowered anywhere: the 9J suite alone adds 162 checks and the intake suite 39, and the
9I/8/7 suites still report the same or larger totals as before (§7, §9).

---

## 6. Schema and version compatibility

Capture schema moves **v3 → v4** by appending one column to each file and nothing else:

| File | v3 | v4 | Change |
|---|---|---|---|
| `protocol_dump.tsv` | 20 columns | **21 columns** | `redacted` appended last (`TsvHeader`, ProtocolDump.cs:70) |
| `opcodes_seen.tsv` | 13 columns | **14 columns** | `redacted` appended last (`SeenHeader`, ProtocolDump.cs:71) |
| `intercept.txt` | — | — | the line gains ` redacted=yes` only in the redacted case |

* `EnsureHeader` moves any file whose header is not the current schema aside before writing, so an old v1/v2/v3
  file is never parsed as v4 and never mixed into a v4 table.
* All 9I provenance fields survive unchanged: `timestamp_utc`, `timestamp_basis`/`connection_id`,
  `provenance_status`, `metadata_status`, `metadata_issues`.
* Meanings are untouched by construction: `mapping_applied` is still the resolver's own decision,
  `timestamp_utc` still the recorded UTC stamp, `connection_id` still the connection lifetime identity,
  `pkt_len` still the full packet length, `cap_len` still the count of bytes the writer was willing to keep —
  which for a redacted row is correctly **0**, and `truncated` therefore stays meaningful rather than
  collapsing to `unknown`.
* Retained legacy corpus is v1/v2/v3 with no `redacted` column. The intake reads that as **null** —
  "an absent statement", never `no` — and attaches **no** new limitation to a legacy row, because the
  classifier reads `opcode_observations` columns by index. Verified: 411/411 legacy rows still classify with
  `records_by_redacted_state = {null: 411}` and evidence classes unchanged (`evidence_classification.tsv`
  is byte-identical after the republish).
* Offline chain version `capture-intake/3`; the republished `intake_manifest.json` states the 9J contract keys
  (`redacted_body_is_a_fourth_state_not_absent_or_not_recorded`,
  `redacted_rows_never_satisfy_body_completeness`, `no_sensitive_payload_is_reproduced_by_the_intake`,
  `body_payload_text_and_digest_are_not_published`).

---

## 7. Acceptance test results (B5)

`bash tools/run_increment9j_acceptance.sh` compiles the **real shipped sources** plus
`tools/tests/CaptureRedactionAcceptance.cs` with Roslyn and runs it. **162/162 passed.**

| Section | Covers | Result |
|---|---|---|
| A | sensitive RX: no body anywhere, every metadata column still full (rules 1–3) | PASS |
| B | sensitive TX: the egress path is not exempt | PASS |
| C | the opt-ins cannot reopen the window — Full Body ON, `protocol_dump_verbose` ON, cap raised to 65536 (rules 6, 7, 8) | PASS |
| D | classification cannot be escaped — rule 9, and a sensitive packet **missing from the name table** is still withheld | PASS |
| E | non-sensitive diagnostics are unchanged: hex still recorded, full body up to cap, `pkt_len`/`cap_len`/`truncated` meaningful, RX/TX direction, `mapping_applied` from the resolver, `connection_id`, `timestamp_utc` (rule 2) | PASS |
| F | secret scan over every sink of the instrument — the marker is never mixed into hex, no placeholder inside a hex field | PASS |
| G | the classifier itself: exact 20-member withheld set, both-bases firing, opcode 5 excluded, ordinary game opcodes not withheld | PASS |
| H | source-level sink scan of the login log paths: account reaches a log only through `RedactAccount`, no digest anywhere (rules 4, 5) | PASS |
| I | schema v4, the 9I fields intact, and dormancy | PASS |
| J | the same rule applied to the sibling servers, the 4 retained relay ACK dumps, the `ProtocolDebug` guards and the whole-repository byte-to-text inventory | PASS |

`node tools/tests/capture_redaction_intake_acceptance.js` — **39/39 passed**: four body states stay distinct
(recorded / empty / withheld / not-recorded), a rejected row keeps its ledger line but not its payload, the
manifest counts the states, `--out` keeps every file in the scratch dir, the tracked evidence tree carries no
credential payload, no digest and no account name, and the published column contract is exact.

Also re-run as part of B5: 9G citation integrity 69/69 (the register re-anchoring in §5), 9I provenance
111/111 and its intake 29/29, increment-7 80/80 (its capture-readiness expectations now state the redacted
body for login frames).

---

## 8. Mutation control results (B5)

`bash tools/run_increment9j_mutation_controls.sh` — each control rewrites one shipped file into a deliberately
broken copy **under `%TEMP%` only**, runs the 9J suites against that copy, and requires the suite to go red. A
mutation whose `from` snippet does not match exactly once aborts, so a silent no-op cannot masquerade as a
passing control.

| Mutation (the bug it injects) | Assertions that went red |
|---|---|
| `fullbody_overrides_redaction` — Full Body Capture beats the redaction decision | 16 |
| `verbose_overrides_redaction` — the verbose marker reopens a withheld body | 3 |
| `redaction_keyed_on_name_only` — classification trusts the resolved name alone | 16 |
| `unclassifiable_dropped` — rule 9 removed | 4 |
| `tx_skips_redaction` — the TX path never consults the policy | 8 |
| `single_basis_classification` — one basis is enough to call a wire harmless | 2 |
| `inner_bytes_leak` — nested inner-packet bytes escape the redaction | 1 |
| `policy_redacts_nothing` — the policy always answers "not sensitive" | 24 |
| `loginhandle_raw_logging_returns` — raw Login buffer logging comes back | 3 |
| `loginhandle_account_and_candidates_return` — the account name is logged plainly again | 2 |
| `clientconnection_auth_hex_returns` — the auth-frame line hex-dumps again | 6 |
| `clientconnection_catchall_ungated` — the catch-all dump stops consulting the policy | 1 |
| `iconnection_buffer_dump_returns` — framing errors dump the receive buffer | 3 |
| `auth_ack_account_returns` — the login ACK emitter names the account | 2 |
| `relay_intercept_hex_returns` / `cm_intercept_hex_returns` / `sibling_framing_hex_returns` / `relay_unknown_packet_hex_returns` / `lb_hashcheck_blob_returns` | 3 each |
| `byte_dump_site_added_elsewhere` — a **new** byte-to-text dump site appears outside the audited list | 1 |
| `intake_publishes_payload` — the intake publishes body text/digest again | 3 |
| `intake_infers_missing_state` — the intake infers a redaction state a row never stated | 2 |
| `intake_redacted_counts_as_captured` — a withheld body is tallied as captured evidence | 7 |

**23/23 controls behaved as expected**, and the run ends by re-hashing 19 shipped files: all **unchanged**.
Every mutation named in the spec — Full Body bypass, verbose bypass, name-lookup-failure bypass, TX skip,
LoginHandle raw buffer logging returning — has a control, and each one fails loudly.

---

## 9. Full regression (B6)

`bash tools/run_increment9j_regression_table.sh` — **20/20 runners, all exit 0**:

| Runner | Result |
|---|---|
| `run_increment9j_acceptance` | 162/162 |
| `capture_redaction_intake_acceptance` | 39/39 |
| `run_increment9i_acceptance` | 111/111 |
| `capture_provenance_intake_acceptance` | 29/29 |
| `capture_intake_selftest` | 16/16 |
| `evidence_classify_selftest` | 18/18 |
| `increment8_regression` | 16/16 (incl. T12 evidence reproducibility, T13 mapping manifest unchanged, T14 Approved RX/TX empty, T15 no implicit activation) |
| `run_increment9g_citation_acceptance` | Citation integrity 69/69 + all section A–H checks |
| `citation_integrity_acceptance` | 69/69 |
| `run_descriptor_acceptance` | ALL PASSED |
| `run_rx_acceptance` | ALL PASSED |
| `run_protocol_surface_acceptance` | PASSED (RM_TO_User=3 / LOGIN_FAILED_ACK=3 overlap still safe: disjoint channels) |
| `run_tx_collision_proof` | PASSED |
| `run_increment7_acceptance` | 80 PASS / 0 FAIL |
| `run_increment8_acceptance` | 18/18 classify + 16/16 regression |
| `run_increment9c_acceptance` | NAMESPACE REGISTRY + DOMAIN PASSED |
| `run_increment9d_acceptance` | **DG-03 ACTIVATION-SET VETO PASSED** |
| `run_increment9e_acceptance` | 9E GATED ACTIVATION FACTORY PASSED |
| `run_increment9er_acceptance` | 523 PASS / 0 FAIL (523 checks) |
| `namespace_registry_check` | exit 0 |

Two suites were red on the first table run — `capture_provenance_intake_acceptance` (published observation
columns vs the 9J contract) and `increment8_regression` T12 / `run_increment8_acceptance` T12 (the three
evidence TSVs were not reproducible). Both had the same cause: the tracked artifacts had been generated by the
pre-9J intake. Fixed by **republishing** the artifacts from the retained inputs with the shipped chain
(`capture_intake.js` → `evidence_classify.js` → `promotion_review.js`), not by relaxing either assertion. After
the republish all 20 runners pass.

---

## 10. Release build and warning comparison (B6)

```
MSBuild.exe TR_SERVER.sln -t:Rebuild -p:Configuration=Release -nologo -v:m
```

| Metric | 9I baseline | 9J | Verdict |
|---|---|---|---|
| Exit | 0 | **0** | OK |
| `warning CS` lines | 123 | **123** | same count |
| errors | 0 | **0** | OK |
| Histogram | CS0169 55, CS0414 24, CS0649 21, CS0219 9, CS0618 6, CS0661 4, CS0660 4 | **identical** | no new code, none removed |
| Warning set, order-insensitive | — | differs in **exactly one line** | `CommunityAgentServer.Packet/CommonHandle.cs(192,9) CS0219` → `(193,9)` |

The single movement is the 1-line H-5 comment added above that statement in `CommonHandle.cs`. No unrelated
warning was "fixed" to make the report look clean (§17 of the 9I report follows the same rule). Log retained
at `reports/Task12/build/ReleaseRebuild_Increment9J.log` (gitignored by `.gitignore:34 *.log`, same as every
previous increment).

The build is the load-bearing compile check: the 9J suite's static text checks were green at 104/104 while a
real C# error (`packetReader.Buffer.Length` mis-spelled as `b.Length`, where `b` is a `byte`) sat in
`ClientConnection.cs:533`. MSBuild found it; the suite could not.

---

## 11. Security review performed inside this scope

* **Surface derived, not guessed.** The withheld set comes from `Enum.GetValues(typeof(Opcodes))` filtered by
  name fragments, cross-checked against the dispatch in `ClientConnection` and the handlers in `LoginHandle`,
  against the 28-row login register, and against `tools\trgame_client_opcodes.tsv` (2450 rows). Opcode 5,
  322, 699, 648, 1478, 1800, 1004, 429 were examined individually and stay capturable; 60000/60001/99999 are
  unclassifiable and therefore withheld by rule 9.
* **Not only "login requests" were considered.** Frames that are not login requests but sit in the
  authentication window (NOTIFY_MY_UDP, CLIENT_HASH_CHECK REQ/ACK, I_AM_COMPLETE, the 1077→2039 RX, the 1188
  pre-login ACK) are withheld because their bodies carry auth or key material.
* **Every logger, not just `ProtocolDump`.** An exhaustive byte-to-text inventory was taken over all seven
  shipped projects (`BitConverter.ToString`, `Utility.ByteArrayToString`, `ToString(hex)`, format-string hex
  hints). Each hit is either inside the gated instrument, inside the gated catch-all, or on an explicit list
  with a reason; the suite asserts the inventory is *exactly* that list, and the control
  `byte_dump_site_added_elsewhere` proves a new dump site turns it red.
* **The repository's own artifacts were in scope.** `reports/Task12/evidence/capture_records.json` held 234
  payload hex runs and `sessions.json` held a real 8-character account id (5 userid values). After this
  increment: 0 hex runs beyond the one non-sensitive 4-byte avatar proof, and every published userid is
  `<redacted>`. Trailing-tab structure and the 411-row count of `capture_records.tsv` are unchanged
  (411 rows before, 411 after).
* **No diagnostic value lost.** Framing faults still report offset/length/size/ip/bytes; error lines still
  report the exception text and opcode; the login flow still logs success/failure counts and candidate tallies.
  Nothing was silenced to be safe (`git diff --check` reports only the TSV's pre-existing trailing tabs).
* **Dormancy of the redaction itself.** The fix changes what is *written*, never what is *accepted*: packet
  parsing, serialization, encryption and authentication logic are untouched; no behaviour change is required
  for a login to succeed or fail.

---

## 12. Proof the RX/TX gates are closed and DG-03 intact (B7)

| Invariant | Evidence |
|---|---|
| `Conf.EnableRxTranslation = false` | `AgentServer/AgentServer/Conf.cs:210` |
| `Conf.EnableTxTranslation = false` | `Conf.cs:219` |
| `Conf.ProtocolCaptureFullBody = false` (unchanged by 9J) | `Conf.cs:227` |
| `Conf.ProtocolCaptureMaxBytes = 65536`, `ProtocolDumpMaxFileBytes = 8388608`, `ProtocolDumpKeepRotations = 4` | `Conf.cs:234/237/240` — values untouched |
| Approved RX entries empty | `R187237OpcodeTable.cs:768` |
| Approved TX entries empty | `R187237OpcodeTable.cs:773` |
| No new production `ActivationFactory` call site | `grep -rln "ActivationFactory\."` across all seven shipped projects → **0 files** |
| No activation permission gained | register still 28 descriptors, `activationPermission: true` count **0** |
| DG-03 chain guard still blocks `{1555→71, 71→914}` | `run_increment9d_acceptance` PASSED; `tools/tests/ActivationSetVetoAcceptance.cs:132` asserts the whole set is rejected, `:138-148` assert the two chain pairs |
| `increment8_regression` T13/T14/T15 | runtime mapping manifest byte-identical, Approved RX/TX empty, no implicit runtime activation — all PASS |

The 9J edits touch only log/format statements and one new read-only policy class; no resolver, descriptor,
admission or activation file was modified.

---

## 13. Proof no client, no server, no login, no real capture (B7/B8)

* Every test is a console suite compiled into `%TEMP%` and run headless, or a Node script. Nothing in
  `tools/run_increment9j_*.sh` starts `AgentServer`, `RoomServer`, `RelayServer`, `CommunityAgentServer`,
  `LoadBalanceServer` or the game client; no process was launched beyond `csc.exe`, `MSBuild.exe` (compiler
  only, never the produced binaries) and `node`.
* No socket is opened, no packet is sent, no login is performed, and no capture is produced: the only files
  the 9J suites write are `%TEMP%` executables and synthetic TSVs under an `os.tmpdir()` scratch directory.
* All fixtures are synthetic. The two values the suites scan every output for are the invented canaries
  `50-41-53-53-57-30-52-44` ("PASSw0RD", as dash-joined hex) and `syntheticacct-ZZ9J-MUST-NOT-LEAK`; they are
  not real credentials and are used precisely because a leak is unmistakable.
* `--out`-scoped runs are asserted to keep every file inside the scratch dir, and the suites re-hash the
  published evidence tree before and after to prove they did not rewrite it while testing (§9's republish was
  a separate, explicit `node tools/capture_intake.js` invocation of the shipped chain, whose own guard
  reported `11/11 inputs unchanged`).
* Anti-cheat/XIGNCODE files, the database, and the client binary were not opened for writing; no opcode was
  re-extracted from the client.

---

## 14. Capture corpus protection (B8)

Recursive SHA-256 over all 20 files in `bin/Logs/Agent/` (`protocol_dump.tsv`, `opcodes_seen.tsv`,
`intercept.txt`, and every `Error/`, `Info/`, `Warning/` log), snapshot
`%TEMP%/corpus_before_9j.txt` taken **before** any edit and `%TEMP%/corpus_after_9j.txt` **after** the full
regression, mutation controls and Release rebuild:

| Check | Result |
|---|---|
| Corpus files compared | 20 / 20 |
| SHA-256 identical | **20 / 20 — byte-for-byte unchanged** |
| Captured payload values in `protocol_dump.tsv` | 411, **0 changed** |
| Intake read-only guard | `contract.inputs_modified = 0`, `read_only_check.drifted_files = []`, 11/11 inputs unchanged |
| `increment8_regression` T12 | `assert.deepStrictEqual(inputs.map(sha1File), beforeIn, 'a capture artifact was modified')` — PASS |
| Mutation-control guard | the 19 shipped files the controls touch re-hashed at the end of the run — all unchanged |
| Staged paths under `bin/` | **0** (`bin/` is gitignored at `.gitignore:2`) |
| Raw capture copied into the repository | none; the republished artifacts strictly *remove* data (§11) |
| Corpus regenerated from real data | no — the evidence artifacts are re-derived from the retained inputs by the offline chain, the inputs themselves were read-only |

No hex payload from the corpus is quoted anywhere in this report.

---

## 15. Increment 9J commits (B9)

| Commit | Hash | Contents |
|---|---|---|
| A | `aaa12951cef90c560cc84d571ae98c6caef102f0` | *Task 12 Increment 9J: redact sensitive protocol capture payloads* — parent `db8e274e4cda8ba8ad37f3cb52fd533bbf455cb3`; 53 paths, +4036 / −1537 |
| B | this file | *Task 12 Increment 9J: sensitive capture redaction report* — one path |

Both created with the inline identity only, `-c user.name='TRTH_SERVER' -c user.email='trth@localhost'`
(author of Commit A verified as `TRTH_SERVER <trth@localhost>`); no Git config was modified and no existing
commit was amended. The complete staged diff was inspected before each commit: 0 staged paths under `bin/`,
0 added lines containing the retained corpus's account identifier (it appears on 4 **removed** lines only),
the only added dash-hex run being the synthetic canary named in §13.

---

## 16. Final Git state

| Item | Value |
|---|---|
| Branch | `master` (unchanged, no remote push performed) |
| HEAD | the 9J Commit B on top of `aaa1295…` on top of `db8e274…` |
| Working tree | clean except the three preserved untracked files |
| Preserved files | `reports/Task12/Task12_Increment9E_Report.md`, `Task12_Increment9F_Evidence_Readiness_Report.md`, `Task12_Increment9F_ReadinessMatrix.tsv` — never opened for writing, still untracked, hashes unchanged |
| Staged paths after the commits | 0 |
| Line endings | no mass conversion performed; the only Git notices are the expected `LF will be replaced by CRLF` messages from `core.autocrlf=true`, which do not change the committed LF blobs for `.cs/.tsv/.md/.js/.json` |

---

## 17. Remaining risks

1. **Git history still contains the pre-9J evidence artifacts.** The payload hex runs and the real account id
   are gone from the tracked *tree*, but they remain in the blobs of earlier commits. Removing them needs a
   history rewrite, which this increment's rules forbid. Mitigation: the repository is local and never pushed;
   the retained corpus itself is gitignored. **Action for the owner: decide whether history scrubbing or
   rotation of that account's password is warranted** — the login corpus is real credential history.
2. **The 411 captured rows are pre-redaction.** Legacy v1–v3 rows still hold real login bodies inside
   `bin/Logs/Agent/` (gitignored). Redaction protects captures taken *after* this increment. Old files stay
   exactly as they are (B8 forbids touching them), so the operator should treat the existing corpus as
   sensitive material at rest.
3. **Withheld-set completeness is name-driven.** Group 1 matches enum-name fragments and group 2 is an
   explicit enum-name list, so a login-path opcode whose name matches neither — and which is nevertheless named
   on both numeric bases, so rule 9 does not catch it — would stay capturable. The unnamed case is fully
   covered; the named-but-unrecognised case is mitigated by §8's `policy_redacts_nothing` /
   `redaction_keyed_on_name_only` controls and by §7 G pinning the set to exactly 20 members, which makes an
   accidental narrowing visible. Concretely: a future member named e.g. `eServer_TOKEN_REFRESH` would need a
   new fragment or group-2 entry, so **re-check §3 whenever `Opcodes.cs` gains a login-window member**.
4. **No runtime proof.** Everything here is static analysis, a compiled unit of real sources, and synthetic
   fixtures. Until a real capture is taken with the v4 writer, the redaction has never been exercised against
   live login traffic; that is inherently outside this increment's permissions (§13) and is the residual
   verification gap.
5. **Sibling-server coverage is sink-level, not path-level.** The relay/community/LB/room sinks were closed
   from their dispatch and opcode evidence, but those projects share no instrument; a sink introduced later in
   one of them is caught only by the byte-to-text inventory (mutation `byte_dump_site_added_elsewhere`), which
   is a whitelist and therefore must be kept honest as those projects grow.

---

## 18. Next increment — exactly one proposal

**Increment 9K: a v4 capture session, run by the operator, against the redaction-hardened instrument — then
re-baseline the evidence chain on that capture.**

Concretely: the owner starts the AgentServer with `ProtocolDebug=true` and `ProtocolCaptureFullBody=true`,
performs the 9H runbook's four targeted observations (TX `1555→71`, TX `71→914`-adjacent chain left to the
DG-03 veto, TX `815`, RX `1004→429`), and logs in once. The resulting capture is the first that can prove all
four of these at once, none of which this increment can prove from static evidence:

* a **redacted** login row and a **fully captured** game row coexisting in the same v4 file, with the ladder,
  verbose marker and raised cap demonstrably unable to reopen the login body (§4 rules 6–8 in production);
* `mapping_applied`, `timestamp_utc` and `connection_id` populated by the real resolver on v4 rows, so the 9I
  `not_recorded` columns stop being the only observed state;
* the withheld set confirmed against live traffic rather than enum names (risk 3), including whether any
  login-window wire needs a new fragment;
* `body_rows_redacted` / `redacted_states` in `opcode_observations.tsv` becoming non-null, which then lets the
  classifier distinguish "body captured" from "body refused" in the readiness matrix instead of inferring it.

Deliverables of 9K would be the fresh corpus hashes, the republished evidence tree, the readiness matrix
re-scored on v4 rows, and a promotion review of the four target wires — and it is the first increment in this
task that requires actions the 9J rules explicitly forbid here (server start, login, real capture), so it needs
the owner to execute it.
