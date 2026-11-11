# Task 13 — Increment 11 Report — numeric basis of the dispatcher's `default:` branch

**Objective class:** real production source change (TASK 13 PART 3.1).
**Safety statement up front:** no translation gate was opened, no approval entry was added, no
activation permission was granted, no packet was placed on a wire, no client or server was started, no
capture was read or produced, no database was touched. R187506 material was not read or used.

---

## 1. Objective

Make the two catch-all shims that `HandleReceived` calls from its `default:` branch agree on one
numeric basis, and prove which basis is the intended one for each of them rather than assuming it.

PART 3.1 named both of them as suspected mixed-basis functions. The task was explicitly *not* to
rewrite shims on a hunch: "For each defect, prove the mismatch, determine the correct intended basis,
add tests, and implement only a change supported by evidence. If the correct packet semantics are
unknown, preserve the existing behavior and record the exact blocker." Two defects found on the way
were therefore preserved and recorded (§10), not edited.

## 2. Verified source baseline

- Starting commit: `ccbc80e` — *Task 13: open the full-completion roadmap and deliver Increment 10*.
- Working tree at start: the four files listed in §5 were clean; the three untracked owner artifacts
  (`csv/R187506/`, `reports/Task12/Task12_Increment9E_Report.md`,
  `reports/Task12/Task12_Increment9F_*`) were left untouched and are still untracked.
- Facts re-read from source before editing anything:
  - `AgentServer/AgentServer.Network.Connection/ClientConnection.cs:433` reads the opcode field into
    `num`, `:434` copies it to `wire`, `:436` resolves it exactly once
    (`num = Profile.Rx.Resolve(wire, out rxMappingApplied)`), `:460` runs the pre-login admission guard
    on `num`, `:482`/`:493` dispatch on `(Opcodes)num`.
  - `ClientConnection.cs:98` builds the per-connection profile from
    `Conf.ClientProfileId, Conf.EnableRxTranslation, Conf.EnableTxTranslation`.
  - Both gates ship `false` (`AgentServer/AgentServer/Conf.cs:210`, `:219`) and both approval lists ship
    empty (`AgentServer/AgentServer.Structuring.Opcode/R187237OpcodeTable.cs:768`, `:773`).
  - The send path stamps a **logical** opcode into the header (`AgentServer/AgentServer.Packet.Send/PackedEmptyAck.cs:22`)
    and `EncryptPacket` reads it back and resolves it as TX
    (`ClientConnection.cs:254`, `:256`).
- Classification of the baseline mismatch: **SOURCE_VERIFIED** for both the defect and the intended
  basis. No capture and no runtime evidence was used, and none was needed to decide a basis that is
  written down in the shipped key domain.

## 3. Root cause

`default:` called `PackedAckMap.TrySendEmptyAck(this, wire, …)` while it called
`LobbyUnhandledHandle.TryHandle(this, num, …)` — the raw client wire into one shim, the resolved
logical value into the other, one line apart ([ClientConnection.cs:1823](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Network.Connection/ClientConnection.cs#L1823), previously `wire`).

The empty-ACK shim's own domain proves which of the two was wrong: all 50 `Opcodes` members it cites —
10 hand-written REQ branches, 24 REQ→ACK pairs, 12 stub-size ACK keys, de-duplicated to 26 REQ numbers
— resolve through the shipped enum to the manifest **Logical** column, 50/50, and none of the
reshuffled ones equals its own manifest **Raw** column (0/50). Its values are also TX inputs: what the
map selects is written into the packet header and then resolved by `Profile.Tx.Resolve`.

Re-keying the map onto raw numbers is not the fix, and the shipped code already says so: for **5 of the
24** pairs the ACK's raw wire value is itself another row's logical value, so a raw-keyed map would be
resolved a second time — and the production TX chain guard
([OpcodeTxResolver.cs:58-66](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/OpcodeTxResolver.cs#L58-L66))
refuses to construct a resolver over exactly those five pairs, by throwing. The correct basis is the
resolved one.

Why it behaved until now: with `ApprovedRxEntries` empty and `EnableRxTranslation=false`, the resolver
passes every value through and reports `mappingApplied=false`, so `wire == num` for every frame a
client can send. The defect was latent, and would have fired silently the moment D-1 (or any other RX
pair) is approved: 20 of the 26 REQ numbers would miss the map, 7 of them would then be swallowed by a
`LobbyUnhandledHandle` label and logged as an ignored lobby opcode instead of answered — including
attendance reward claim (raw 561 → logical 771), where the branch that *grants the reward* would never
have run.

## 4. Actual implementation

Three shipped files, no new production type, no new gate, no behaviour change under the shipped
configuration.

1. **The call** — `ClientConnection.cs:1823`: `TrySendEmptyAck(this, wire, …)` → `TrySendEmptyAck(this, num, …)`.
   One token. Line count of the file is unchanged at 1940; `:1827` (`LobbyUnhandledHandle`) already
   passed `num`, so the branch now has one basis.
2. **The names that invited the wrong argument** — [PackedAckMap.cs](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Packet/PackedAckMap.cs):
   `ReqWireToAckWire` → `ReqOpcodeToAckOpcode` (`:24`), `AckWireIntCount` → `AckOpcodeIntCount` (`:55`),
   parameter `ushort wire` → `ushort opcode` (`:74`) and its 10 comparisons; the comment that claimed
   DOM_INFO was "885 → 1562" now states what the manifest says (logical 915, R187237 raw 983, ACK
   logical 425). Renames only — no key, value or branch condition was altered.
3. **Two false shipped comments corrected with the measurement, not with opinion** — the PackedAckMap
   class doc now states the contract a caller must honour (`:19-20`), and
   [LobbyUnhandledHandle.cs:10-14](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Packet/LobbyUnhandledHandle.cs#L10-L14)
   no longer claims "this Agent stores shuffled wire IDs directly in Opcodes" (its caller passes the
   resolved value, and 10 of its 21 numeric labels match no opcode on *either* basis, so the old
   sentence was wrong twice). **No `case` label was added, deleted or renumbered in either shim, and no
   raw number was pasted into the dispatcher** — that alternative is rejected by PART 2.5 and pinned as
   rejected by B05/B08.

## 5. Exact files changed

| File | Change |
|---|---|
| `AgentServer/AgentServer.Network.Connection/ClientConnection.cs` | 1 line: `:1823` shim argument `wire` → `num` |
| `AgentServer/AgentServer.Packet/PackedAckMap.cs` | two dictionary names, one parameter name + 10 comparisons, class doc, one stale comment |
| `AgentServer/AgentServer.Packet/LobbyUnhandledHandle.cs` | class doc only (4 lines replaced); no executable line changed |
| `tools/tests/DispatchBasisAcceptance.cs` | new — 76-check basis suite (sections A–H) |
| `tools/run_increment11_acceptance.sh` | new — compiles 6 shipped sources + the suite, reads 5 as text |
| `tools/run_increment11_mutation_controls.sh` | new — 18 controls in a `$TEMP` mirror |
| `tools/tests/LiveMsgActivationPacketAcceptance.cs` | `case 15 / 2.5` expectation updated to the fixed basis (label rewritten to say why) |

## 6. Tests added

`tools/tests/DispatchBasisAcceptance.cs` — 76 checks, offline, run from the repository root:

- **A — the basis inside `HandleReceived`**: landmarks present and ordered (read → copy → resolve →
  dump → guard → dispatcher → shim); `num` written exactly 3 times and `wire` exactly once *inside a
  window sliced to that path* (the file has unrelated `int num` locals at `:118` and `:406`); no `ref`
  or `out` of either number anywhere in the file; the capture call receives both bases.
- **B — the branch now agrees**: the ACK shim receives `num`, no call site in the file hands it `wire`,
  the lobby shim keeps `num`, the dump keeps both, the DDOS strike path is untouched, and no numeric
  `case` label was added — pinned as *the whole file contains exactly the 2 pre-existing ones* (the
  unrelated DDOS `switch (type)` at `:1909`/`:1912`).
- **C — every surviving raw-basis line judged**: 7 executable lines between the resolve and the shim,
  all 7 classified (3 diagnostics, 1 log-spam filter `:442`, 1 redaction judge `:448`, the 8192 frame
  bound `:452`, the dead `wire == 690` fork `:1584`), plus a completeness check that past the shim only
  the two `ProtocolDebug` diagnostics still read the raw number. The 8192 bound is proven
  **basis-indistinguishable** (largest manifest raw 2498, largest logical 2498, largest enum value 2572
  — all below it), so it needs no change and none was made.
- **D — the shim's domain is logical**: 50/50 cited names are manifest rows, 50/50 equal their
  `Logical`, 0/50 equal their own `Raw`; 10 branches / 24 pairs / 12 size keys / 26 REQ numbers; the
  three renames and the doc contract.
- **E — the send path proves the same basis and rules out re-keying**: TX boundary at `:254`/`:256`,
  `PackedEmptyAck.cs:22`, the 5 double-translation collisions, the shipped chain guard rejecting
  exactly those sets, and reshuffled pairs round-tripping raw→logical→wire through the real resolvers.
- **F — neutral today, correct after activation**: shipped resolver disabled with `Count=0`, both gates
  `false`, both approval lists empty, passthrough with `mappingApplied=false` over all 735 raws and
  every REQ number on either basis; then the divergence once a pair is activated — 20/20 miss→hit,
  0 raw numbers landing on a *different* entry, 6 identity REQs provably unaffected, 7 requests that
  were being swallowed, with F10b explaining why the honest count is 7 and not 9 (2 of the 9 matching
  lobby labels are `CUSTOM_RANDOMBOX` rows that are not ACK-shim REQs at all).
- **G — the lobby shim's labels measured and preserved**: exactly the 21 numeric labels, bucketed
  9 enum+manifest-logical / 1 enum-only (`2039` = `eServer_RX_1077`, which has no manifest row) /
  1 manifest-raw-only (`1368`) / 10 naming nothing on either basis.
- **H — dormancy**: manifest still 735 rows (101 identity / 634 reshuffled), profile still `R187237`,
  zero `activationPermission: true` in the register, zero production callers of
  `ActivationFactory.Build`, the pre-login guard still names `eServer_LIVE_MSG` by enum, and no raw
  `1761` anywhere on the dispatch path.

## 7. Test results

| Command | Exit | Result |
|---|---|---|
| `bash tools/run_increment11_acceptance.sh` | 0 | 76/76 checks passed |
| `bash tools/run_increment11_mutation_controls.sh` | 0 | 18/18 controls behaved as required; baseline mirror green; every shipped path re-hashed **unchanged** |
| `bash tools/run_increment10_acceptance.sh` | 0 | 76/76 (it reads the same `default:` branch, so it was re-run, not assumed) |
| `bash tools/run_increment10_mutation_controls.sh` | 0 | 10/10 |
| `bash tools/run_increment9j_regression_table.sh` | 0 | all 20 regression runners passed, exit=0 each |

The controls that must bite, and did: `ack-shim-moved-back-to-raw` (4 red), `lobby-shim-moved-onto-raw`
(3), `resolve-step-removed` (5), `raw-number-case-added` (1), `unhandled-strike-removed` (1),
`map-renamed-to-wires` (11), `stub-map-renamed-to-wires` (2), `param-renamed-to-wire` (1),
`comparisons-use-wire` (6), `doc-contract-removed` (1), `lobby-doc-claim-restored` (1),
`lobby-numeric-label-dropped` (3), `frame-sanity-bound-lowered` (2), `dead-fork-basis-changed` (3),
`tx-chain-guard-removed` (1), `rx-gate-opened` (2), `approval-entry-added` (2), `permission-granted` (1).

Two instrument defects were found and fixed while writing the suite, and are recorded because they
would have produced a false green rather than a false red: the raw-basis census window originally
scanned to end-of-file (it swept in unrelated methods and a log string that merely contains the word
"wire"), and a missing landmark made `LineWith` index out of range, which crashed the suite before it
could report a FAIL. The window is now sliced to the traced path with a closing completeness check, and
the suite reports a thrown section as a failure. Expectations were corrected **only** where measurement
disagreed with a remembered number (7 swallowed requests, not 9) — no assertion was relaxed to reach
green.

## 8. Build results

`MSBuild.exe TR_SERVER.sln -p:Configuration=Release` after the source change: **exit 0, 0 errors,
45 warning lines**, all pre-existing (none names a file this increment touched). Final log:
`/tmp/increment11_build3.log` (run against the tree as delivered by `bb8e045`; `/tmp/increment11_build2.log`
is the same result one commit earlier). Release output rebuilt for `AgentServer`,
`CommunityAgentServer`, `LoadBalanceServer`, `RelayServer`, `RoomServer`, `TRServerSetup`.

## 9. Commit hash

- Implementation: `424b4e5` — *Task 13 Increment 11: make the dispatcher's two catch-all shims agree on
  one numeric basis* (7 files, +826/−26), followed by `bb8e045` — *state the measured shadowing count in
  the lobby shim's doc* (1 file, 1 line; the doc written in the first commit claimed 9 shadowed REQ
  labels where the measured intersection is 7). Both touch only shipped source/docs, never a report.
- Report commit: this commit, containing only `reports/…` paths. Staged paths were listed explicitly;
  no `git add -A`/`.`/`clean`/`reset`/`stash`; inline identity
  `-c user.name='TRTH_SERVER' -c user.email='trth@localhost'`; no remote push, no history rewrite.
  The second implementation commit arrived after the first verification pass, so everything below was
  re-run against the final tree rather than reused from the earlier one.

## 10. Remaining blockers

Carried forward, unchanged in meaning: BLK-1 (pre-login admission / LIVE_MSG decision D-1), BLK-2
(session lifetime, D-2), BLK-3 (zero approved mappings on both sides), BLK-4 (82 misdispatch rows),
BLK-5 (TX emission evidence for the first round-trip ACKs — that is what E04/E05 now ties to specific
pairs), BLK-6 (stale R186632 residue cited as evidence), BLK-7 (734-byte `GAME_OPTION_SET_REQ` body),
BLK-8 (9 inner namespaces), BLK-10 (UDP_STATISTICS direction), BLK-11 (wire 14), BLK-13
(`LOGIN_AUTH_ACK` dual serializers). Two new ones, both created by *preserving* code rather than
guessing at it:

- **BLK-14 — the `wire == 690` capybara fork is dead for this profile and its intent is UNKNOWN.**
  [ClientConnection.cs:1584](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Network.Connection/ClientConnection.cs#L1584)
  sits inside `case Opcodes.eServer_ARCHIVES_GET_USERINFO_REQ:` (`:1583`, R187237 raw 988 → logical
  1182), so it is only ever evaluated when the resolved value is already 1182. 690 is neither a
  manifest raw, nor a manifest logical, nor any `Opcodes` value — the branch cannot run on either
  basis. Which R187237 request means "capybara shop user info" is established by no source line, no
  capture and no body layout in this tree. **Class: EVIDENCE-BLOCKED.** Preserved verbatim; C08–C11 pin
  the fact so that deleting or "fixing" it later is a decision, not an accident.
- **BLK-15 — 12 of the 21 `LobbyUnhandledHandle` numeric labels name no opcode for this client.**
  10 name nothing on either basis (379, 1266, 1356, 2208, 2209, 2228, 2285, 2486, 2488, 2490); 1
  (`1368`) is a manifest **raw** whose logical is 987 (`eServer_ENCHANT_SYSTEM_REMOVE_SEAL_REQ`), so it
  works today only because nothing is translated and goes dead the moment that pair activates; 1
  (`2039`) is `eServer_RX_1077`, an enum member with no R187237 manifest row at all although it is in
  the pre-login allowlist. **Class: EVIDENCE-BLOCKED** (their packet semantics come from another client
  profile; no R187237 evidence names them). Labels left exactly as shipped; G01–G05, G08 pin the census.
- BLK-4 keeps its shape but gains a sharper reason to be worked: the 5 double-translation pairs found
  in E04/E05 are a per-number hazard, which is what Increment 13's register is for.

## 11. Next executable increment

**Increment 12** (READY, PART 3.6 / W6): the operator-facing surface truth — the window title still
reports the wrong client build (`AgentServer/AgentServer/Form1.cs:614-615`) and `SocketTimeoutCheck()`
is an empty method that is still called (`:607`, `:695-697`), plus stale R186632 comments that have been
cited as evidence (BLK-6). **Increment 13** (READY, W3) is its parallel alternative: the BLK-4 hazard
register generated from `Opcodes.cs` and the manifest, which now has a concrete first entry — the 5
pairs in E04.

Neither depends on an owner decision. The LIVE_MSG activation itself remains **D-1, the owner's alone**,
and this increment deliberately made it *safer to decide* rather than deciding it: with the basis fixed,
activating an RX pair can no longer silently switch 20 lobby requests off.
