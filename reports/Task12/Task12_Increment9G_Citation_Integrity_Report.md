# TalesRunner Task 12 — Increment 9G: Citation Integrity Repair

Date: 2026-11-10 (UTC timestamps in the tool logs are recorded per run)
Repository: `D:/TRTH_SERVER_20261028-main`
Branch: `master`
Baseline HEAD (expected and observed): `6b1e2e716b7a17f2ad4da48d8ac4f53591068627` — *Task 12 Increment 9E: deliver the resume report*
Implementation commit: `3c5c54278bfb6bd9a3b71441bbfb5fe49bdb4672` — *Task 12 Increment 9G: repair register citation integrity*
Report commit: recorded in section 12 (this file is committed separately from the implementation).

---

## 1. Scope and verdict

Increment 9G repairs the citation and documentation defects that Increment 9F recorded in
[Task12_Increment9F_Evidence_Readiness_Report.md](file:///D:/TRTH_SERVER_20261028-main/reports/Task12/Task12_Increment9F_Evidence_Readiness_Report.md)
section 13. Nothing in this increment changes runtime behaviour, opcode mappings, activation policy or
production configuration.

| Required by 9G | Result |
|---|---|
| Six incorrect line citations repaired | done — all six re-measured against the actual source before editing, then corrected |
| Ambiguous basename-only references repaired | done — 27 ambiguous `.cs` tokens (26 line-bearing + 1 no-line) now name repository-relative AgentServer paths; 8 additional wrong module-label paths (`Send/`, `Holders/`, `Packet/`) corrected; 5 more unique-basename citations upgraded for uniformity |
| `1004→429` description corrected | done — mapping and classifications untouched; the false "handler never invoked" claim removed |
| Two narrative "no S→C capture" references preserved | done — both still narrative, no fabricated citation substituted |
| Strict invariants preserved | done — 28 descriptors, all mappings, directions, evidence/body/collision classes and every `activationPermission: false` are byte-identical; only EvidenceRef strings and comments differ |
| Acceptance tests | done — new citation-integrity suite (68 checks, sections A–H) plus the 11 existing Task 12 suites, all green |
| Derived evidence artifacts | had to be regenerated — see section 8; the increment-8 suite proves the evidence tree must stay reproducible from its inputs |
| Client/Server startup, login tests, captures, database | **not performed**, as instructed |

**Verdict: Increment 9G is delivered.** Task 12 is **not** complete: real mapping evidence and the Owner's
activation decision remain outstanding (section 11).

---

## 2. Preflight and preservation (9G section 1)

Measured before any edit:

| Check | Value |
|---|---|
| Repository root | `D:/TRTH_SERVER_20261028-main` |
| Branch | `master` |
| HEAD | `6b1e2e716b7a17f2ad4da48d8ac4f53591068627` (matches the expected baseline) |
| `git config user.name` / `user.email` | both unset → inline `-c` identity required and used; no Git config was changed |
| `core.autocrlf` | `true` on this machine (pre-existing; not modified). `.gitattributes` pins `*.tsv/*.md/*.js/*.json text eol=lf`, so committed blobs stay LF |
| Index state before staging | empty (0 staged paths) |
| `git status --porcelain=v1` before edits | exactly the three files 9G requires preserved |
| Ancestry of the 9E / 9E-R / 9F work | `6b1e2e7`, `b2c8183`, `6e0d4a1`, `e6e5db2`, `f00b847` — all ancestors of HEAD |

Preserved untracked files, re-hashed after the increment (identical to the values recorded in 9F/9E delivery):

| File | SHA-256 | Status |
|---|---|---|
| `reports/Task12/Task12_Increment9E_Report.md` | `eabfdb576be15b580ada6f5e39b160f40f4847e448316d4cb6e31e80d23f338e` | untracked, never staged, unchanged |
| `reports/Task12/Task12_Increment9F_Evidence_Readiness_Report.md` | `1e75bb06595f3632fca6b23fbf552b4e88586056b539cd79094d612472a99ea1` | untracked, never staged, unchanged |
| `reports/Task12/Task12_Increment9F_ReadinessMatrix.tsv` | `363c49762cab42e92ddd68a7d4a78fddd35ac85e87cc78669fe1e2533ece7baf` | untracked, never staged, unchanged |

No stash, reset, restore, clean, overwrite or delete was applied to those paths. The baseline register was
copied to a session-owned temp file (`%TEMP%/trth-9g-citations/LoginPathRegister.cs.before`,
SHA-256 prefix `46a8075ecbefdc34`, equal to the hash recorded during preflight) and used as the negative
control and as the before/after reference.

---

## 3. Files changed

| Path | Change |
|---|---|
| [AgentServer/AgentServer.Structuring.Opcode/LoginPathRegister.cs](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/LoginPathRegister.cs) | 20 EvidenceRef strings corrected, 1 inaccurate comment replaced, citation-resolution legend added; 29 insertions / 21 deletions |
| [tools/tests/citation_integrity_acceptance.js](file:///D:/TRTH_SERVER_20261028-main/tools/tests/citation_integrity_acceptance.js) | new — sections A–H citation-integrity suite, 68 checks |
| [tools/run_increment9g_citation_acceptance.sh](file:///D:/TRTH_SERVER_20261028-main/tools/run_increment9g_citation_acceptance.sh) | new — runner with `acceptance` and `negative-control` modes |
| `reports/Task12/evidence/promotion_review.tsv` | regenerated by `tools/promotion_review.js`; `register_evidence_ref` column only, 20 rows |
| `reports/Task12/evidence/name_matched_entries.tsv` | regenerated; `register_evidence_ref` only, 6 rows |
| `reports/Task12/evidence/promotion_review.md` | regenerated; 20 register-claim lines |
| `reports/Task12/evidence/register_reconciliation.tsv` | regenerated by `tools/evidence_classify.js`; `register_evidence_ref` only, 20 rows |
| `reports/Task12/Task12_Increment9G_Citation_Integrity_Report.md` | this report (separate commit) |

Post-repair register SHA-256: `9fb5f3b7d411aa59e8bd6b172a44f58815ac7ea9716206931629c1b285ad4096`.
File keeps LF line endings, 91 lines; no line-ending conversion was performed anywhere.

No packet handler, serializer, resolver, opcode table, capture tool or client extraction artifact was edited.

---

## 4. All 28 register descriptors: citation validation after the repair

Validation rule for each row: every `.cs` token must resolve to an existing repository-relative file whose
cited range lies inside that file; every `csv:N` / `opcodes_seen.tsv:N` / `protocol_dump.tsv:N` token must lie
inside its instrument. The 28 EvidenceRef strings carry 40 `.cs` citations and 49 instrument citations
(32 `csv:N`, 15 `opcodes_seen.tsv:N`, 2 `protocol_dump.tsv:N`); all resolve. The register also carries one
extra `opcodes_seen.tsv:2` inside the narrative comment above row 14, which is not a descriptor citation.

| # | descriptor | class / body / collision | `.cs` citations | csv+tsv citations | all resolve | EvidenceRef changed |
|---:|---|---|---:|---:|---|---|
| 1 | Rx 1→1 `eServer_LOGIN_REQ` | CaptureConfirmed / Partial / None | 1 | 2 | yes | yes |
| 2 | Tx 2→2 `eServer_LOGIN_OK_ACK` | SourceVerified / Partial / None | 2 | 2 | yes | yes |
| 3 | Rx 3→3 `eServer_LOGIN_FAILED_ACK` | NameMatched / Partial / None | 1 | 1 | yes | yes |
| 4 | Rx 4→4 `eServer_LOGIN_FAILED_MISS_MATCH_PROTOCOL_VERSION_ACK` | NameMatched / Partial / None | 0 | 1 | yes | no |
| 5 | Rx 5→5 `eServer_ADD_HACKING_TOOL_HASH_ACK` | NameMatched / Partial / None | 1 | 1 | yes | yes |
| 6 | Rx 6→6 `eServer_GET_PCROOMITEM_INFO` | NameMatched / Partial / None | 1 | 1 | yes | yes |
| 7 | Rx 7→7 `eServer_GET_PCROOMUSER_LUCKY_BONUS` | NameMatched / Partial / None | 1 | 1 | yes | yes |
| 8 | Rx 8→8 `eServer_NOTIFY_MY_UDP_REQ` | CaptureConfirmed / Partial / None | 0 | 2 | yes | no |
| 9 | Tx 9→9 `eServer_NOTIFY_MY_UDP_ACK` | SourceVerified / Partial / None | 2 | 2 | yes | yes |
| 10 | Rx 10→10 `eServer_I_AM_COMPLETE_FULL_CONNECTION` | CaptureConfirmed / Partial / None | 0 | 2 | yes | no |
| 11 | Rx 11→11 `eServer_DUMMY_11` | NameMatched / Partial / None | 1 | 1 | yes | yes |
| 12 | Rx 12→12 `eServer_CLIENT_HASH_CHECK_REQ` | NameMatched / Partial / None | 0 | 1 | yes | no |
| 13 | Rx 13→13 `eServer_CLIENT_HASH_CHECK_ACK` | NameMatched / Partial / None | 0 | 1 | yes | no |
| 14 | Rx 14→14 `eServer_USER_CONNECTION_POSSIBLE` | CaptureConfirmed / Partial / None | 0 | 2 | yes | no |
| 15 | Rx 15→15 `eServer_LOGIN_AUTH_REQ` | CaptureConfirmed / Partial / None | 0 | 2 | yes | no |
| 16 | Tx 16→16 `eServer_LOGIN_AUTH_ACK` | SourceVerified / Partial / None | 3 | 2 | yes | yes |
| 17 | Rx 17→17 `eServer_ECC_SESSIONKEY_EXCHANGE_REQ` | CaptureConfirmed / Partial / None | 0 | 2 | yes | no |
| 18 | Tx 18→18 `eServer_ECC_SESSIONKEY_EXCHANGE_ACK` | SourceVerified / Partial / None | 2 | 2 | yes | yes |
| 19 | Rx 1800→1203 `eServer_GET_AVATAR_REQ` | CaptureConfirmed / BodyVerified / None | 3 | 2 | yes | yes |
| 20 | Rx 858→653 `eServer_GAME_OPTION_GET_REQ=>eServer_GetGameOption` | SourceVerified / BodyVerified / WireCrossing | 3 | 2 | yes | yes |
| 21 | Rx 1761→1129 `eServer_LIVE_MSG` | CaptureConfirmed / BodyVerified / WireCrossing | 2 | 3 | yes | yes |
| 22 | Rx 217→716 `eServer_GET_SERVER_TIME_REQ` | CaptureConfirmed / BodyVerified / WireCrossing | 2 | 3 | yes | yes |
| 23 | Rx 1004→429 `eServer_GAME_OPTION_SET_REQ` | CaptureConfirmed / Unknown / WireCrossing | 2 | 3 | yes | yes |
| 24 | Rx 780→1764 `eServer_LOG_OUT_REQ` | CaptureConfirmed / BodyVerified / WireCrossing | 2 | 3 | yes | yes |
| 25 | Rx 2306→2306 `eServer_UDP_STATISTICS_NOTIFY` | Conflict / Unknown / None | 3 | 2 | yes | yes |
| 26 | Tx 71→1555 `eServer_GET_AVATAR_ACK` | NameMatched / Unknown / ChainRisk | 3 | 1 | yes | yes |
| 27 | Tx 914→71 `eServer_Divination_CHECK_FREE_ASK` | SourceVerified / Unknown / ChainRisk | 3 | 0 | yes | yes |
| 28 | Tx 377→815 `eServer_GAME_OPTION_GET_ACK` | NameMatched / Unknown / None | 2 | 2 | yes | yes |

20 of 28 rows changed; the 8 unchanged rows (4, 8, 10, 12, 13, 14, 15, 17) carry no `.cs` citation at all —
they cite only the client CSV, the capture logs or the manifest identity, so there was nothing to disambiguate.

---

## 5. The six corrected line citations (9G section 2)

Every replacement was measured against the current source first. `ClientConnection.cs` here is always
[AgentServer/AgentServer.Network.Connection/ClientConnection.cs](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Network.Connection/ClientConnection.cs)
(1,922 lines); the three same-basename copies in `CommunityAgentServer`, `LoadBalanceServer` and
`RelayServer` are 270, 152 and 192 lines, which is also why the stale citations were silently wrong.

| Descriptor | Cited range before | Cited range after | Verified content at the new range |
|---|---|---|---|
| Rx 1800→1203 `eServer_GET_AVATAR_REQ` | `ClientConnection.cs:568-569` | `AgentServer/AgentServer.Network.Connection/ClientConnection.cs:573-574` | 573 `case Opcodes.eServer_GET_AVATAR_REQ:` / 574 `ItemHandle.Handle_GetCurrentAvatarInfo(this, packetReader, b);` |
| Rx 858→653 `eServer_GAME_OPTION_GET_REQ` | `ClientConnection.cs:501-502` | `…/ClientConnection.cs:506-507` | 506 `case Opcodes.eServer_GetGameOption:` / 507 `LobbyHandle.Handle_GetGameOption(this, b);` |
| Rx 1761→1129 `eServer_LIVE_MSG` | `ClientConnection.cs:651-655` | `…/ClientConnection.cs:656-661` | 656 `case Opcodes.eServer_LIVE_MSG:` … 658-660 `CurrentAccount.LastPingTime = Utility.CurrentTimeMilliseconds();` … 661 `break;` |
| Rx 217→716 `eServer_GET_SERVER_TIME_REQ` | `ClientConnection.cs:648-649` | `…/ClientConnection.cs:653-654` | 653 `case Opcodes.eServer_GET_SERVER_TIME_REQ:` / 654 `LobbyHandle.HandlePingTime(this, 1, b);` |
| Rx 1004→429 `eServer_GAME_OPTION_SET_REQ` | `ClientConnection.cs:504` | `…/ClientConnection.cs:509-511` | 509 `case Opcodes.eServer_GAME_OPTION_SET_REQ:` / 510 explanatory comment / 511 `LobbyHandle.Handle_SetGameOption(this, packetReader, b);` |
| Rx 780→1764 `eServer_LOG_OUT_REQ` | `ClientConnection.cs:1824-1826` | `…/ClientConnection.cs:1829-1831` | 1829 `case Opcodes.eServer_LOG_OUT_REQ:` / 1830 `case Opcodes.eServer_RX_1490:` / 1831 `PackedLogout(b, "LOG_OUT_REQ");` |

What the stale ranges actually pointed at, recorded for the audit trail: 568-569 was
`ItemHandle.Handle_GetActiveFuncItem_Position(...)` plus its `break;`, 501-502 was
`LoginHandle.Handle_LoginSuccess(...)`, 651-655 and 648-649 landed on the closing braces of the preceding
cases, 504 was `LoginHandle.Handle_NOTIFY_MY_UDP(...)`, and 1824-1826 sat inside the `DDOS_Filter` guard
block. Each was off by exactly the 5-line shift that earlier increments' source edits introduced.

Two companion citations on the same rows were verified rather than moved, because they were already correct:
`AgentServer/AgentServer.Packet/ItemHandle.cs:23` (`bool bRequestNickName = reader.Remaining > 0 &&
reader.ReadBoolean();`, the defensive bool the row's comment claims) and
`AgentServer/AgentServer.Packet/LobbyHandle.cs:168` (`public static void Handle_GetGameOption(ClientConnection
Client, byte last)` — the no-reader signature that supports the `SourceVerified` claim).

---

## 6. Basename disambiguation (9G section 3)

Pre-repair inventory, measured mechanically: **27 ambiguous `.cs` tokens, of which 26 carry a line number** —
the 26 that 9F reported, plus `Opcodes.cs(login family)` on Rx 1→1, which is the same basename with no line.
All 27 were repaired. Every one resolves to an AgentServer project; none was redirected to another process.

| Cited file (basename) | Same-basename copies in repo | Path now cited | Tokens repaired |
|---|---:|---|---:|
| `Opcodes.cs` | 3 (AgentServer / RelayServer / RoomServer) | `AgentServer/AgentServer.Structuring.Opcode/Opcodes.cs` | 17 (16 with lines + 1 no-line) |
| `ClientConnection.cs` | 4 (AgentServer.Network.Connection / CommunityAgentServer.Network.C / LoadBalanceServer.Network.Conn / RelayServer.Network.Connection) | `AgentServer/AgentServer.Network.Connection/ClientConnection.cs` | 7 |
| `ItemHandle.cs` | 2 (AgentServer.Packet / RoomServer.Packet) | `AgentServer/AgentServer.Packet/ItemHandle.cs` | 1 |
| `LobbyHandle.cs` | 2 (AgentServer.Packet / RoomServer.Packet) | `AgentServer/AgentServer.Packet/LobbyHandle.cs` | 1 |
| `LoginCheck.cs` | 2 (AgentServer.Packet.Send / FB.LoginCheck) | `AgentServer/AgentServer.Packet.Send/LoginCheck.cs` | 1 |
| `LoginUserInfo.cs` | 2 (AgentServer.Packet.Send / FB.LoginUserInfo) | `AgentServer/AgentServer.Packet.Send/LoginUserInfo.cs` | 1 |

Semantics were checked per token, not assumed. For `LoginCheck.cs:10` the FlatBuffers copy
(`AgentServer/FB.LoginCheck/LoginCheck.cs`) has no statement at line 10 at all, while
`AgentServer/AgentServer.Packet.Send/LoginCheck.cs:10` is `ns.WriteOP(Opcodes.eServer_LOGIN_AUTH_ACK);` — so
the packet-send copy is the intended target and the row's "exists but is never constructed" claim stays true.
For `LoginUserInfo.cs:20` the same test applies: line 20 of the FlatBuffers model is a generated accessor
body, while `AgentServer/AgentServer.Packet.Send/LoginUserInfo.cs:20` is
`ns.WriteOP(Opcodes.eServer_LOGIN_OK_ACK);`, the emitter the row claims.

Separate defect class, also repaired (8 tokens): paths prefixed with a bare module label that never matched a
real directory, e.g. `Send/Login_NOTIFY_MY_UDP.cs:10`, `Holders/LoginTrafficManager.cs:141`,
`Packet/LoginHandle.cs:135/294/366`, `Send/LOGIN_AUTH_ACK_THAI.cs:12`, `Send/LoginGenKey.cs:10`,
`Send/LoginUserInfo.cs:20`. The real directories are `AgentServer.Packet.Send`, `AgentServer.Holders` and
`AgentServer.Packet`, so those references did not resolve as written even though the intended file was
findable by a human. Each was verified line by line before rewriting, e.g.
`AgentServer/AgentServer.Holders/LoginTrafficManager.cs:141` is
`Client.SendAsync(new LoginUserInfo(currentAccount, logininfo, last));` and
`AgentServer/AgentServer.Packet/LoginHandle.cs:294` is `Client.SendAsync(new LoginGenKey(key));`.

Five further citations used basenames that are unique in the repository (`GET_AVATAR_ACK.cs:15`,
`GET_AVATAR_FAIL_ACK.cs:10`, `CheckDivinationFree_ACK.cs:10`, `GameOptionGetAck.cs:14-19`,
`R187237OpcodeTable.cs:327`). They were not ambiguous, so 9G did not require changing them; they were
upgraded to repository-relative paths anyway so that one rule applies to every `.cs` citation in the register
and a future basename collision cannot silently break resolution. This is the only place where the repair
went beyond the 26 required references, and it changed path text only — no mapping, class or claim.

Exceptions and deliberate non-changes:

* The two narrative references describing missing S→C captures were preserved verbatim as narrative:
  Tx 71→1555 ends `…; no S->C capture` and Tx 377→815 ends `…; no S->C capture`. No file citation was
  invented for them, and the check `F3` in the new suite fails if a citation ever appears after that clause.
* `Rx 2306→2306` keeps its `ClientConnection.cs:1828-1833 (RX_1912=2045)` range. 9F did not flag it as wrong,
  the cited range does contain `case Opcodes.eServer_RX_1912:` at line 1833, and narrowing it is not part of
  this increment's authority. Only its path was disambiguated.
* `csv:N`, `opcodes_seen.tsv:N` and `protocol_dump.tsv:N` shorthands were left as written and defined once in
  the register's doc comment instead, because rewriting 49 instrument tokens would inflate the diff far beyond
  a citation repair. Verified facts behind the legend: `csv:N` is line N of the tracked
  [csv/trgame_unpacked_opcode.csv](file:///D:/TRTH_SERVER_20261028-main/csv/trgame_unpacked_opcode.csv)
  (2,452 lines, header `Opcode,Name,Wire`; sampled rows confirm `csv:1789 → 1800,eServer_GET_AVATAR_REQ`,
  `csv:852 → 858,eServer_GAME_OPTION_GET_REQ`, `csv:424 → 429,eServer_ANUBIS_START_GAME_ACK`);
  `opcodes_seen.tsv` and `protocol_dump.tsv` live in `bin/Logs/Agent/` (95 and 161 lines) and are
  **gitignored build output, not tracked repository files** — a limitation, recorded in section 11.

---

## 7. The corrected 1004→429 description (9G section 4)

Before:

```
// GAME_OPTION_SET_REQ: capture C->S 1004 len734; case 429 exists but handler never invoked; 734-byte body UNKNOWN.
```

After:

```
// GAME_OPTION_SET_REQ: capture C->S 1004 len734. case 429 exists and DOES invoke LobbyHandle.Handle_SetGameOption
// (ClientConnection.cs:509/511); with EnableRxTranslation=false an incoming R187237 raw 1004 is not translated to
// logical 429, so that raw packet never reaches the handler while translation is disabled - the handler is not
// missing. The 734-byte body stays UNKNOWN until a full-body capture is obtained.
```

The old sentence asserted something false. [ClientConnection.cs:509](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Network.Connection/ClientConnection.cs#L509)
opens `case Opcodes.eServer_GAME_OPTION_SET_REQ:` and
[line 511](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Network.Connection/ClientConnection.cs#L511)
calls `LobbyHandle.Handle_SetGameOption(this, packetReader, b);`, whose definition is
[LobbyHandle.cs:754](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Packet/LobbyHandle.cs#L754).
The reason a raw R187237 1004 does not exercise that path today is that RX translation is off
([Conf.cs:210](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer/Conf.cs#L210)), so 1004 is never
rewritten to the logical 429 the switch tests. The mapping `1004→429`, the `CaptureConfirmed` class, the
`Unknown` body status and the `WireCrossing` collision status were not changed, and the increment does not
claim the handler is missing.

---

## 8. Derived evidence artifacts: why they had to be regenerated

The 9F report left this as an open question. It turned out not to be optional: the existing increment-8
regression case **T12 "original evidence remains unchanged"** re-runs `capture_intake.js`,
`evidence_classify.js` and `promotion_review.js` against the real inputs into a temporary evidence directory
and requires `opcode_observations.tsv`, `evidence_classification.tsv` and `promotion_review.tsv` to come out
byte-identical to the published copies
([tools/tests/increment8_regression.js:605-630](file:///D:/TRTH_SERVER_20261028-main/tools/tests/increment8_regression.js#L605-L630)).
`promotion_review.js` copies each descriptor's EvidenceRef into the `register_evidence_ref` column, so
repairing the register necessarily made the published artifact non-reproducible, and T12 failed
(15/16) on the first sweep. Relaxing T12 or hand-editing the artifact would have destroyed the property it
protects, so the artifacts were regenerated with the shipped tools instead.

Method and verification:

1. The whole chain was run twice into two throwaway evidence directories outside the repository.
2. Both runs produced byte-identical `promotion_review.tsv` (SHA-1 `2f907308ecd4…`),
   `name_matched_entries.tsv` (`c47c7349448d…`) and `promotion_review.md` (`eeb05f255ea2…`) — the outputs are
   deterministic, so what was published is exactly what the tool produces, not a hand-edited file.
3. Field-by-field comparison of the regenerated tables against HEAD proved the change is confined to one
   column: `promotion_review.tsv` 1,484 rows before and after, 0 unmatched keys, differing column
   `register_evidence_ref` in 20 rows; `name_matched_entries.tsv` 905 rows before and after, same column,
   6 rows; `register_reconciliation.tsv` 29 rows before and after, same column, 20 rows;
   `promotion_review.md` 20 of 570 lines, all inside `register asserts:` lines.
   `opcode_observations.tsv`, `evidence_classification.tsv`, `capture_records.tsv`, `collisions.tsv`,
   `rejected_rows.tsv`, `semantic_conflicts.tsv`, `outstanding_evidence.tsv` and `capture_vs_mapping.tsv`
   came out identical — no classification, readiness or mapping value moved.
4. `promotion_summary.json`, `promotion_review_summary.json` and `sessions.json` were already identical.
   `capture_records.json` and `intake_manifest.json` differed **only** by their `generated_at_utc` field, so
   they were deliberately **not** republished: restamping a timestamp is churn, not a citation repair.
5. One process note worth recording: during the first regression sweep, `evidence_classify.js` refreshed
   `register_reconciliation.tsv` in the working tree as part of the shipped suite's own in-place step, before
   the deliberate publication. Its bytes were then checked against the deterministic temp-run output
   (identical, SHA-1 `7b0f87809e00…`), so the published file is the tool's output either way. This is the
   instrument's behaviour, not an anonymous edit — and it is why the 9F caution "never run the evidence chain
   in place" is kept in section 11 as a standing caveat.

Final hashes of the published artifacts:

| Artifact | SHA-256 |
|---|---|
| `reports/Task12/evidence/promotion_review.tsv` | `c71ac21b49e21ac2622a716f83055d62793e35e84eef4314343b8e7bee59211b` |
| `reports/Task12/evidence/name_matched_entries.tsv` | `63a9cc38c4cd41cb1cd16b83b8346fe0fb7433480b661c24cd966929ef20ced2` |
| `reports/Task12/evidence/promotion_review.md` | `2e5ad5fb548ff3501ee37cd0462c72169326022a1d9666fb0d6428d8f52de01d` |
| `reports/Task12/evidence/register_reconciliation.tsv` | `4184bc7d7a60ab81750cdcb13b714d69045e9947aa17a47e591e0e14eb2da8fa` |

---

## 9. Acceptance tests (9G section 6, eight required checks)

New suite: [tools/tests/citation_integrity_acceptance.js](file:///D:/TRTH_SERVER_20261028-main/tools/tests/citation_integrity_acceptance.js),
run by [tools/run_increment9g_citation_acceptance.sh](file:///D:/TRTH_SERVER_20261028-main/tools/run_increment9g_citation_acceptance.sh).

| 9G required check | Suite section | Result |
|---|---|---|
| 1. All 28 descriptors still exist | A | PASS — 28 (Rx 21 / Tx 7), keys unique, the seven RX reshuffles and three TX ACKs present by raw→logical→name |
| 2. Every citation resolves to the intended project and file | B | PASS — 40 `.cs` citations exist; all start with `AgentServer/`; `Process = "AgentServer"` |
| 3. Every cited line range within bounds | C | PASS — `.cs`, capture-log and `csv:` ranges all inside their files |
| 4. The six corrected references point to actual dispatch cases and handler calls | D | PASS — cited range checked against the *cited* content, not the expected one: 6×(path+range exact, dispatch case present, handler call present) + stale-range absence + `2306` RX_1912 range + the fact that no `case …UDP_STATISTICS_NOTIFY` exists |
| 5. The 1004→429 explanation is accurate | E | PASS — false claim gone, 509/511 named, cause attributed to `EnableRxTranslation=false`, body still UNKNOWN, mapping and classes unchanged |
| 6. The two narrative references are intact | F | PASS — exactly 2 rows still end with `no S->C capture`, both still `NameMatched`/`Unknown`, neither gained a file citation |
| 7. No citation silently resolves to a different project with the same basename | G | PASS — 0 basename-only tokens; 283 colliding `.cs` basenames exist in the repo, 6 of them cited by the register, each now pinned to one AgentServer path; no `Send/`, `Holders/`, `Packet/` label survives |
| 8. All activation/dormancy invariants unchanged | H | PASS — measured, see section 10 |

Total **68 passed / 0 failed**.

Negative control (`bash tools/run_increment9g_citation_acceptance.sh negative-control`) points the same suite
at the pre-repair register copy: **33 passed / 35 failed, exit 1**, with the failures landing exactly on the
repaired defects (stale ranges, missing paths, the false `handler never invoked` claim, basename-only tokens).
The suite therefore detects the defect it was written for instead of passing vacuously.

---

## 10. Regression suites and Release rebuild

All eleven Task 12 acceptance runners plus the mutation controls and the namespace registry check, after the
repair and after the artifacts were published:

| Suite | Result |
|---|---|
| `run_descriptor_acceptance.sh` | PASS — ALL DESCRIPTOR ACCEPTANCE CASES PASSED |
| `run_rx_acceptance.sh` | PASS — ALL ACCEPTANCE CASES PASSED |
| `run_protocol_surface_acceptance.sh` | PASS — PROTOCOL SURFACE ACCEPTANCE PASSED |
| `run_tx_collision_proof.sh` | PASS — TX COLLISION PROOF PASSED |
| `run_increment7_acceptance.sh` | PASS — 80 PASS / 0 FAIL |
| `run_increment8_acceptance.sh` | PASS — 16/16 (was 15/16 before the artifacts were regenerated) |
| `run_increment9c_acceptance.sh` | PASS — NAMESPACE REGISTRY + DOMAIN ACCEPTANCE PASSED |
| `run_increment9d_acceptance.sh` | PASS — DG-03 ACTIVATION-SET VETO ACCEPTANCE PASSED |
| `run_increment9e_acceptance.sh` | PASS — 9E GATED ACTIVATION FACTORY ACCEPTANCE PASSED |
| `run_increment9er_acceptance.sh` | PASS — Canonical identity acceptance: 523 PASS, 0 FAIL |
| `run_increment9g_citation_acceptance.sh` | PASS — 68/68 |
| `run_increment9e_acceptance.sh mutations` | PASS — 12 mutation controls |
| `node tools/namespace_registry.js --check` | PASS |

The descriptor suites are structure-asserting (28 rows, all permissions false, RX decisions 21 / admitted 5 /
candidate 15 / rejected 1 and TX 7 / 0 / 6 / 1, canonical round-trips) and none of them pins the EvidenceRef
strings, which is why a citation-only repair keeps them green. `tools/namespace_registry.js` parses descriptor
*names*, and `promotion_review.js` consumes EvidenceRef verbatim — hence section 8.

Release rebuild, full solution:

```bash
"/c/Program Files (x86)/Microsoft Visual Studio/18/BuildTools/MSBuild/Current/Bin/MSBuild.exe" \
  TR_SERVER.sln -t:Rebuild -p:Configuration=Release -nologo -v:m -clp:WarningsOnly
```

Exit 0, **0 errors, 123 warnings**, logged locally to
[reports/Task12/build/ReleaseRebuild_Increment9G.log](file:///D:/TRTH_SERVER_20261028-main/reports/Task12/build/ReleaseRebuild_Increment9G.log)
(`*.log` is gitignored; no build artifact or log is staged). Warning population compared with the previous
baseline `ReleaseRebuild_Increment9E_Resume2.log` by extracting every raw `warning CS…` line with Node,
sorting, and comparing the complete lines: **both contain exactly 123 entries and the two sorted populations
are identical** (0 only-in-baseline, 0 only-in-9G).

| Warning code | 9D | 9E | 9G |
|---|---:|---:|---:|
| CS0169 | 55 | 55 | 55 |
| CS0414 | 24 | 24 | 24 |
| CS0649 | 21 | 21 | 21 |
| CS0219 | 9 | 9 | 9 |
| CS0618 | 6 | 6 | 6 |
| CS0661 | 4 | 4 | 4 |
| CS0660 | 4 | 4 | 4 |
| Total | **123** | **123** | **123** |

No warning was suppressed and no source was altered to silence one. The Client and Server were never started,
no login or packet experiment was run, no capture was generated, and the database was not accessed.

---

## 11. Dormancy measurements after the repair

| Invariant | Measured |
|---|---|
| `Conf.EnableRxTranslation` | `Conf.cs:210` `public static bool EnableRxTranslation = false;` |
| `Conf.EnableTxTranslation` | `Conf.cs:219` `public static bool EnableTxTranslation = false;` |
| `ApprovedRxEntries` | `R187237OpcodeTable.cs:768`, empty `new List<KeyValuePair<ushort, ushort>>().AsReadOnly()` |
| `ApprovedTxEntries` | `R187237OpcodeTable.cs:773`, empty in the same form |
| Runtime mapping manifest | 735 `new Entry(...)` rows (101 identity + 634 reshuffled) — unchanged |
| Register descriptors | 28 (Rx 21 / Tx 7); `activationPermission: true` occurs 0 times; both helpers pass `activationPermission: false` |
| `ActivationFactory` call sites | referenced only by `AgentServer/AgentServer.Structuring.Opcode/ActivationFactory.cs`, `…/OperatorActivationAuthorization.cs`, `tools/tests/ActivationFactoryAcceptance.cs`, `tools/tests/CanonicalIdentityDraftBindingAcceptance.cs` → **0 production call sites**, factory stays dormant |
| Resolver mapping activated | none; no resolver source was touched |
| DG-03 whole-set veto | still exercised by the 9D suite; the `{1555→71, 71→914}` chain set remains blocked |

---

## 12. Git record

Two commits, implementation and report separate, created with inline identity
`-c user.name='TRTH_SERVER' -c user.email='trth@localhost'`; no Git config was changed and no previous commit
was amended. Staging used exact paths only (`git add -- <path> …`); `git add -A` was never used. Staged names
and the complete staged diff were inspected before committing, and `git diff --check` was reviewed: the
"trailing whitespace" it reports on the evidence TSVs is the tool's own row format (each line ends with a tab
for the final empty column — 489 such rows already exist at HEAD), not whitespace introduced here.

| Item | Value |
|---|---|
| Implementation commit | `3c5c54278bfb6bd9a3b71441bbfb5fe49bdb4672` — *Task 12 Increment 9G: repair register citation integrity* — 7 files, +373 / −87 |
| Report commit | recorded below once this file is committed |
| Parent of implementation commit | `6b1e2e716b7a17f2ad4da48d8ac4f53591068627` |
| `git status --porcelain=v1` immediately after the implementation commit | `?? reports/Task12/Task12_Increment9E_Report.md`, `?? reports/Task12/Task12_Increment9F_Evidence_Readiness_Report.md`, `?? reports/Task12/Task12_Increment9F_ReadinessMatrix.tsv` |

Nothing else was staged: no log, capture, credential, database file, build output, or the three preserved
untracked artifacts.

---

## 13. Limitations and what remains outstanding

* **L-1** The citation repair makes the register self-consistent with today's source; it does not add a single
  byte of new wire evidence. Every evidence class, body status and collision status is exactly what 9F recorded.
* **L-2** `opcodes_seen.tsv` and `protocol_dump.tsv` are gitignored local logs under `bin/Logs/Agent/`. The
  register now documents that, but a clean checkout cannot resolve those 17 instrument citations from the
  repository alone (the other 32 `csv:N` tokens do resolve against the tracked CSV); the capture corpus is
  still an out-of-band artifact (9F section 9, blocker unchanged).
* **L-3** Derived-artifact reproducibility depends on the working tree holding the tool's own CRLF bytes; a
  fresh checkout normalizes `.tsv` to LF, which is a pre-existing fragility of T12, not introduced here and not
  fixed in this increment.
* **L-4** `Rx 2306→2306` stays `Conflict`: no `case …eServer_UDP_STATISTICS_NOTIFY` exists anywhere in
  `ClientConnection.cs`, and nothing links raw 2306 to the functional 2045 path.
* **L-5** The `1004` full-body capture is still missing, so the 734-byte body of
  `eServer_GAME_OPTION_SET_REQ` remains `Unknown`.
* **L-6** Real mapping evidence (category A captures and category D bodies) and the Owner's activation decision
  are outstanding; `READY_FOR_OWNER_REVIEW` remains 5 rows of 1,269 as measured in 9F.

Task 12 is **not** complete. Increment 9G repaired citation integrity only.

---

## 14. Hand-back list (9G section 9)

1. Preflight HEAD `6b1e2e7…`, branch `master`, index empty, status exactly the three preserved untracked files — section 2.
2. Files changed — section 3.
3. All 28 descriptor citation validation results — section 4.
4. The six corrected references, before → after with verified content — section 5.
5. The 26 (+1) basename disambiguations, the 8 corrected module-label paths, the 5 optional uniformity
   upgrades, and every exception — section 6.
6. The corrected `1004→429` explanation — section 7.
7. Acceptance and regression results, including the negative control and the artifact regeneration — sections 8, 9, 10.
8. Dormancy measurements — section 11.
9. Implementation and report commit hashes — section 12.
10. Final Git status — section 12 and the closing summary of this delivery.
