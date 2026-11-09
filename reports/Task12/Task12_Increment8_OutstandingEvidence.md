# Task 12 — Increment 8, Part D: Outstanding Evidence Inventory

Generated: 2026-11-09 (Increment 8). Scope: reconcile every evidence item that still blocks
R187237 login-protocol work, carried forward from `Task12_Increment7_Report.md` §11 (E-1…E-9)
and the items newly surfaced by the Part C promotion review (N-1…N-9).

**Read this first — what this document does not claim.**

* No external evidence was collected during Increment 8. Every item whose status is `OPEN`
  below is still open. Nothing was marked collected because a tool can now *read* it.
* No client was started, no login experiment was run, no service was launched for client
  testing, no database was touched, and no runtime mapping, manifest or gate was changed.
* "Collectable" and "collected" are different states. Increment 7 made the capture instrument
  able to record 734-byte and 23,846-byte bodies; that removed an *instrument* ceiling
  (B-14) and changed nothing about the *evidence* ceiling (B-05, B-12).
* Where an item cannot be closed with what exists in this workspace, it is recorded as blocked
  with the reason, not guessed at.

Evidence corpus this inventory is written against (all files unchanged, read-only intake;
sha1 and row counts from `reports/Task12/evidence/intake_manifest.json`):

| Artifact | sha1 (first 12) | bytes | mtime (UTC) | schema | rows in / rejected |
|---|---|---|---|---|---|
| `bin/Logs/Agent/protocol_dump.tsv` | `68e6d6faa8be` | 46,842 | 2026-11-08 21:49:55 | `dump-v1` (11 cols) | 159 / 0 |
| `bin/Logs/Agent/opcodes_seen.tsv` | `8b89c8ccb63d` | 3,407 | 2026-11-08 21:49:55 | `seen-v1` (8 cols) | 93 / 0 |
| `bin/Logs/Agent/intercept.txt` | `93366388848b` | 52,467 | 2026-11-08 21:49:55 | `intercept-v1` (3 cols) | 159 / 0 |
| `bin/Logs/Agent/Info/*.log` (8 files) | per manifest | 409…9,610 | 2026-11-07…08 | — | — |

Intake totals: **411 records, 0 rejected, 38 distinct wires observed, 3 intercept sessions,
8 server-process identities.** Body completeness over those 38 wires: 29 with complete bodies,
8 all-truncated, 1 mixed (`850`). **All 38 wires are `dump-v1`** — i.e. the entire corpus predates
the Increment 7 full-body instrument, so it has no `cap_len`, no `truncated` and no
`mapping_applied` column, and its hex window is the legacy 256 bytes.

---

## 1. Inventory at a glance

Statuses: `OPEN` = required evidence does not exist here. `OPEN-PARTIAL` = some of it exists and
the rest does not. `CLOSED-OFFLINE` = closeable from this workspace without any new capture.

| ID | Item (short) | Status | Closes | Approval needed |
|---|---|---|---|---|
| E-1 | S→C full-body capture of `GET_AVATAR_ACK` (wire 71) and `GAME_OPTION_GET_ACK` (wire 377) | OPEN | B-05, B-12 | Yes — owner-side capture with a real client session |
| E-2 | Field-level body layout for wires 1456, 2050, 983, 653, 190, 815, 1004 | OPEN | B-05 | Yes — client-side artifact and/or capture + decode |
| E-3 | Full-length bodies for wire 1004 (728–734 B) and wire 1200 (23,846 B) | OPEN-PARTIAL: rows exist, bodies truncated | B-14 → B-05 | Yes — owner-side capture (v2 schema) |
| E-4 | Authoritative R187237 client opcode name table | OPEN-PARTIAL: self-supplied CSV-derived table exists | B-10 names, B-13 target meaning | No for use; Yes for *confirmation* (independent artifact) |
| E-5 | Room wrapper 10017 capture + inner `RoomOpcodes` capture | OPEN (10017 absent from every artifact) | B-04, B-09 | Yes — owner-side capture |
| E-6 | Deployed `NetMsg.dll` / `NetMsg.LBS` / `Akka.dll` hashes **from the Room and LBS hosts** | OPEN | B-06 residual | Yes — host-side access |
| E-7 | Target client Community inner-payload table | OPEN | B-09 | Yes — client-side artifact |
| E-8 | Post-translation liveness capture (1761/217 arrival + `LastPingTime` refresh) | OPEN-PARTIAL: pre-translation arrival already captured; post-translation and refresh-effect unproven | B-08 | Yes — activation approval + login run |
| E-9 | One capture containing both bases for the aligned symbols (`logical=498 raw=498` and `logical=498 → raw=1478` with `mapping_applied=yes`, `truncated=no`) | OPEN | B-12/B-13 promotion, non-regression proof | Yes — activation approval |
| N-1 | 24 identity-observation clashes: captures carry the wire number as itself while the manifest says that value travels as a different wire | OPEN (the clash is *measured*, not open; what is open is the resolution evidence) | semantic axis of every non-identity pair | Yes — activation approval |
| N-2 | Entire corpus is `dump-v1`: no `truncated`/`cap_len`/`mapping_applied` columns, 256-byte window | OPEN (new capture needed) | B-05, B-12, E-1/E-3 | Yes — owner-side capture |
| N-3 | 5 register rows declare a direction that contradicts the capture they cite; 24 claims show data only in the opposite direction | CLOSED-OFFLINE (fixable here) | register integrity | No — but the fix is a source edit, so it is scheduled, not applied silently |
| N-4 | 18 claims whose only client name at that wire is a Room-surface `eRoom_*` name | OPEN | B-04, B-09, DG-02 | Yes — same as E-5 |
| N-5 | Wire 363 (C→S, 35 B, complete) has no name in the 2,450-row client table | OPEN | B-10 completeness | Yes — independent name table or body decode |
| N-6 | 393 `chain_risk` collision findings across the backlog manifest | OPEN, and **not** closeable by capture | DG-01…DG-04 | Architecture decision, not evidence |
| N-7 | 905 claims still semantically `NAME_MATCHED`; 0 claims promotable today | OPEN | admission catalog | Yes — E-1/E-2/E-3/E-4/E-9 combined |
| N-8 | Shipped diagnostic default `ProtocolDebug=true` conflicts with the Part E "OFF by default" rule | OPEN (documented deviation) | Part E runbook correctness | Yes — approval to change shipped `bin/settings.ini` / `Conf.cs` |
| N-9 | Session attribution ambiguity: 121 of 411 records fall in windows shared by more than one session | OPEN | provenance of every capture-derived promotion | No — runbook + owner labelling |

---

## 2. Item detail

Each item carries the eight required attributes: current status · existing evidence references ·
exact missing evidence · collection method · required packet direction and session context ·
whether a full body is required · which blocker it closes · whether separate approval is required.

### E-1 — S→C full-body capture of `GET_AVATAR_ACK` and `GAME_OPTION_GET_ACK`

* **Current status:** OPEN. Neither wire appears in the corpus at all — the 38 observed wires are
  `1, 2, 8, 9, 10, 14, 15, 16, 17, 18, 111, 160, 217, 358, 363, 557, 672, 780, 850, 858, 896, 967,
  984, 1001, 1004, 1010, 1091, 1200, 1385, 1420, 1465, 1599, 1624, 1761, 1800, 1958, 2125, 2306`.
  71 and 377 are not among them, in either direction.
* **Existing evidence references:** `tools/trgame_client_opcodes.tsv:70` (`71 =
  eServer_GET_AVATAR_ACK`, `CSV_UNIQUE`) and `:373` (`377 = eServer_GAME_OPTION_GET_ACK`,
  `CSV_UNIQUE`); [LoginPathRegister.cs:72](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/LoginPathRegister.cs#L72)
  (`Tx(71, 1555, …, "csv:70; Opcodes.cs:72; GET_AVATAR_ACK.cs:15; GET_AVATAR_FAIL_ACK.cs:10; no
  S->C capture", EvidenceClass.NameMatched, BodyStatus.Unknown, CollisionStatus.ChainRisk)`);
  the register's `Tx(377, 815, …)` row; `reports/Task12/evidence/outstanding_evidence.tsv`
  rows `C->S|S->C 71 -> 1555 manifest_pair_never_captured` and `… 377 -> 815 …`;
  `promotion_review.tsv` claims `Tx 71->1555` and `Tx 377->815`, both `promotion_allowed=no`.
* **Exact missing evidence:** `protocol_dump.tsv` **v2** rows with `dir=S->C`, `raw_opcode=71` and
  `raw_opcode=377`, `truncated=no`, full hex body, from a session on the R187237 client — plus the
  field-by-field layout of each body (which is E-2, not this item).
* **Collection method:** owner-side capture only. Diagnostic capture ON
  (`ProtocolDebug=true` already set; `ProtocolCaptureFullBody=true` to be set), translation gates
  left exactly as they are, one client session reaching the lobby, then send back the whole
  `protocol_dump.tsv*` + `opcodes_seen.tsv` + `intercept.txt` set (Part E §1, §3, §4).
* **Direction / session context:** S→C. `71` is emitted when the server answers the avatar
  request (`1800 → 1203` in the register); `377` is emitted when the server answers the game-option
  request (`858 → 653`). Both are post-authentication, lobby-entry traffic.
* **Full body required:** yes — a truncated body cannot establish anything about a payload.
* **Closes:** B-05 (for these two wires), B-12 (`GET_AVATAR_ACK` / `GAME_OPTION_GET_ACK` wire
  meaning), and the residual of B-11's "`71` vs `914`" question — at name level the CSV-derived
  table already says `914 = eServer_Divination_CHECK_FREE_ASK`, i.e. *not* an avatar packet, but
  that is a name-level statement and does not promote the mapping.
* **Separate approval required:** **yes** — needs a real client session, which is out of scope for
  Task 12 and was not run here.

### E-2 — Field-level body layout for wires 1456, 2050, 983, 653, 190, 815, 1004

* **Current status:** OPEN. Bytes alone do not give offsets, and five of these seven wires were
  never observed at all (1456, 2050, 983, 653, 190, 815 — none in the 38); only 1004 was observed,
  and its body is truncated.
* **Existing evidence references:** names from `tools/trgame_client_opcodes.tsv` — `1456 =
  eServer_SELECT_START_CHARACTER_REQ`, `2050 = eServer_KICK_PLAYER_REQ`, `983 =
  eServer_DOM_INFO_REQ`, `653 = eServer_DOM_INFO_ACK`, `190 = eServer_GET_SERVER_TIME_ACK`, `815 =
  eServer_DISCONNECT_FROM_SERVER_ACK`, `1004 = eServer_GAME_OPTION_SET_REQ`. Server-side source
  evidence exists for the *routes* (`promotion_review.tsv` `server_side_source_evidence` column:
  283 dispatch cases in `ClientConnection.cs`, 312 emitter names under `AgentServer.Packet.Send`),
  and for `1004` the capture rows (`trunc_true=8`, `body_bytes_max=256`, `pkt_len 728..734`).
* **Exact missing evidence:** per-field offsets/types/lengths as the **client** reads and writes
  each body — not a hex blob. `CSV col2` signatures were disqualified in Increment 7 and are not
  a substitute.
* **Collection method:** client-side disassembly / client protocol spec from the owner, or a
  full-body capture plus a field decode agreed with the client side. Neither is producible here.
* **Direction / session context:** 1456 C→S (character select), 2050 S→C (kick), 983 C→S and 653
  S→C (DOM info pair), 190 S→C (server-time answer), 815 S→C (disconnect answer), 1004 C→S
  (game-option save). Session: character selection, in-game DOM panel, options panel, forced exit.
* **Full body required:** yes, and full body alone is still not enough — this item is about
  layout, not length.
* **Closes:** B-05 proper. Until then every `BodyStatus.BodyVerified` claim stays where the source
  puts it and no wire becomes `BodyVerified` on capture length alone.
* **Separate approval required:** **yes** for the client-side artifact; no capture inside Task 12.

### E-3 — Full-length bodies for wire 1004 and wire 1200

* **Current status:** OPEN-PARTIAL. The rows exist; the bodies do not.
  `opcode_observations.tsv`: `1004 C->S len 728..734, body_bytes_max=256,
  all_captured_bodies_truncated, trunc_true=8`; `1200 S->C len 23846, body_bytes_max=256,
  all_captured_bodies_truncated, trunc_true=10`. Both are `dump-v1` rows, so they also carry no
  `truncated` column of their own — the truncation is inferred from `body_bytes_max < pkt_len`.
* **Existing evidence references:** `reports/Task12/evidence/capture_records.tsv` (record ids for
  both wires), `opcode_observations.tsv` rows above, `intake_manifest.json`
  `wires_by_body_completeness` (`all_captured_bodies_truncated: 8`, `mixed: 1`), and the
  Increment 7 finding that B-14 (the 256-byte window) was what made this impossible.
* **Exact missing evidence:** v2-schema rows for `1004` (≥734 B body) and `1200` (≥23,846 B body)
  with `truncated=no`. The instrument supports both (`ProtocolCaptureMaxBytes=65536`,
  [Conf.cs:234](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer/Conf.cs#L234)).
* **Collection method:** owner-side capture with `ProtocolCaptureFullBody=true`; no code change.
  Also closeable for any *previously archived* truncated corpus by re-capturing — old v1 rows can
  never be repaired, only replaced.
* **Direction / session context:** 1004 C→S (client saving game options); 1200 S→C
  (`eServer_GET_SERVERSETTING_INFO_ACK`, the 23 KB server-settings blob sent right after login).
* **Full body required:** yes — that is the entire item.
* **Closes:** B-14 (already closed for the instrument) → the body half of B-05 for these two wires.
* **Separate approval required:** **yes** — a client session is still a client session.

### E-4 — Authoritative R187237 client opcode name table

* **Current status:** OPEN-PARTIAL. A table exists and is loaded by every Part C computation, but
  it is **self-supplied**: it was generated from the CSV that ships in this workspace, so it can
  agree with itself and prove nothing about the target client.
* **Existing evidence references:** `tools/trgame_client_opcodes.tsv` (2,450 rows, all
  `name_evidence=CSV_UNIQUE`, all `source_opcode_column=col0`, 0 ambiguous) and its provenance
  sidecar `tools/trgame_client_opcodes.provenance.json`; `promotion_review_summary.json`
  `reference_inputs.csv_name_rows = 2450`.
* **Exact missing evidence:** an independent confirmation that these names are the R187237 client's
  names — a second artifact (client-side name enumeration, or a capture where a name and its
  observed behaviour agree), plus a name for wire 363 (see N-5).
* **Collection method:** owner-supplied client artifact, or one capture whose decoded body matches
  a named packet's documented effect.
* **Direction / session context:** n/a (reference data), except that behaviour-level confirmation of
  any single name needs that packet's own direction and session.
* **Full body required:** no for the name table itself; yes for the behaviour-agreement route.
* **Closes:** the name column of B-10, the target-meaning half of B-13, and — jointly with E-1/E-9 —
  the `NAME_MATCHED` ceiling on 905 claims (N-7).
* **Separate approval required:** using the table needs none; *promoting on the strength of it*
  needs the independent confirmation, which needs an owner-supplied artifact.

### E-5 — Room wrapper 10017 and inner `RoomOpcodes` capture

* **Current status:** OPEN. `10017` appears in no artifact: it is not among the 38 observed wires
  and not present in `tools/trgame_client_opcodes.tsv` at all.
* **Existing evidence references:** the Room alignment corpus produced in Increment 7 —
  `reports/Task12/RoomOpcodeAlignmentMatrix.tsv` (71/71 `MATCH`),
  `reports/Task12/RoomInternalNamespaceSnapshot.json`,
  `reports/Task12/RoomDeclaredDivergenceCensus.tsv` (empty) — and the 18 Room-surface findings
  (N-4) that show why the inner namespace leaks into outer-wire reasoning.
* **Exact missing evidence:** a capture showing (a) the outer wrapper that carries Room traffic and
  how its inner opcode is framed, and (b) inner `RoomOpcodes` values as they appear on the wire.
* **Collection method:** owner-side capture during in-Room play, with the Room process logging on
  the same bounded dump path; requires the room-side capture build, not the Agent alone.
* **Direction / session context:** both directions, inside a running Room (lobby → room entry →
  gameplay). A login-lobby-only session will not produce it.
* **Full body required:** yes for framing (inner header layout), not only the opcode number.
* **Closes:** B-04 and part of B-09; also the evidence half of DG-02 (cross-process authorship).
* **Separate approval required:** **yes**.

### E-6 — Deployed binary identity from the Room and LBS hosts

* **Current status:** OPEN. This workspace can only prove that *its own* copies are identical; a
  deployed host was never hashed here.
* **Existing evidence references:** the Increment 7 statement of the same limit, plus the LBS relay
  trace behind B-06.
* **Exact missing evidence:** sha1 (or better) of the deployed `NetMsg.dll`, `NetMsg.LBS` and
  `Akka.dll` **on the Room and LBS hosts**, with host name and path.
* **Collection method:** host-side command listing; an operator action on the deployment, not a
  code change.
* **Direction / session context:** n/a.
* **Full body required:** n/a.
* **Closes:** the residual of B-06 (LBS relay producer identity).
* **Separate approval required:** **yes** — it touches hosts outside this workspace.

### E-7 — Target client Community inner-payload table

* **Current status:** OPEN. Inner numbers appear in source only as raw literals; there is no enum
  to read them from, so no amount of source reading produces the table.
* **Existing evidence references:** `promotion_review.tsv` rows whose inner numbers are literal-only,
  and the Increment 7 §11 statement of the same.
* **Exact missing evidence:** the Community inner-payload opcode table for the target client, with
  the wrapper it travels in.
* **Collection method:** client-side artifact (E-4 family) or an in-Community capture (E-5 family).
* **Direction / session context:** both, in a Community/LBS session.
* **Full body required:** yes, for the same framing reason as E-5.
* **Closes:** B-09.
* **Separate approval required:** **yes**.

### E-8 — Post-translation liveness evidence (1761 / 217 and `LastPingTime`)

* **Current status:** OPEN-PARTIAL — the pre-translation half already exists and should be credited
  as existing:
  `1761` (`eServer_LIVE_MSG`) C→S, 13 dump rows, `len 3..3`, `complete_bodies_present`;
  `217` (`eServer_GET_SERVER_TIME_REQ`) C→S, `len 3..3`, `complete_bodies_present`, both counted
  in `opcode_observations.tsv`. What is missing is (a) the same traffic **after** translation is
  enabled and (b) proof that the handler side effect actually fires.
* **Existing evidence references:** [ClientConnection.cs](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Network.Connection/ClientConnection.cs)
  — `case Opcodes.eServer_GET_SERVER_TIME_REQ: LobbyHandle.HandlePingTime(this, 1, b)` and
  `case Opcodes.eServer_LIVE_MSG: CurrentAccount.LastPingTime = Utility.CurrentTimeMilliseconds();`
  (both present as dispatch cases, which is what makes them `SOURCE_VERIFIED` and not invented);
  `Opcodes.cs` holds the logical values `716` (server-time) and `1129` (live-msg) that the manifest
  maps `217` and `1761` to; the two `capture_vs_mapping.tsv` rows for 217 and 1761.
* **Exact missing evidence:** a capture where `1761`/`217` arrive **as their mapped wire numbers**
  with `mapping_applied=yes`, together with a server-side observation that `LastPingTime` advanced
  (log line or diagnostic field), and that `EnableTimedOutCheck` did not then kick the session.
* **Collection method:** gated run after activation approval — translation ON for exactly these
  pairs is an activation decision, not a diagnostic one, and is deliberately not scheduled here.
* **Direction / session context:** C→S, inside an authenticated, connected session, long enough to
  cross one timeout window.
* **Full body required:** no (both bodies are 3 bytes and already complete); the missing axis is
  mapping, not length.
* **Closes:** B-08.
* **Separate approval required:** **yes** — activation approval, plus a login run.

### E-9 — One capture with both bases for the aligned symbols

* **Current status:** OPEN. Neither base is in the corpus: `498` is not an observed wire, and
  `1478` is not an observed wire.
* **Existing evidence references:** the Increment 7 alignment (`Room` now emits canonical logical
  `498` / `140` into the TX hook instead of `1375` / `1920`), the manifest rows `1478 ← 498`
  (`eServer_LEVEL_UP_ME_ACK`) and `1332 ← 140` (`eServer_TALESKNIGHT_REINFORCE_UNIT_ACK` from the
  name table), and `promotion_review.tsv`'s `NAME_MATCHED` verdicts for them.
* **Exact missing evidence:** a single capture set that contains both `logical=498 raw=498`
  (translation off — the today-behaviour base) and `logical=498 → raw=1478` with
  `mapping_applied=yes, truncated=no` (the activation base).
* **Collection method:** capture ON before activation for base 1 (no approval beyond a client
  session), then again with the pair activated for base 2. The alignment is already proven at name
  level offline; only the behaviour-level agreement is missing. This is the item that promotes the
  level-up/exp TX pair off `NAME_MATCHED` **and** is the only way to show alignment did not regress
  a working path.
* **Direction / session context:** S→C, in-game, during a level-up and an equip-reinforce.
* **Full body required:** yes.
* **Closes:** B-12 and the behavioural half of B-13/DG-02.
* **Separate approval required:** **yes** for base 2 (activation); base 1 needs only the capture
  approval.

### N-1 — Identity-observation clashes (24) — *new in Increment 8*

* **Current status:** measured, and the resolution evidence is OPEN. With both gates off the
  resolver is identity, so every captured row resolves `raw == logical`. The review therefore
  reports 24 findings in `capture_vs_mapping.tsv` where the wire number equals the observed logical
  value while a manifest pair says that value should travel as a different wire — e.g. `1800`
  captured as itself vs manifest `1800 → 1203`; `217` vs `217 → 716`; `858` vs `858 → 653`;
  `1004` vs `1004 → 429`; `1761` vs `1761 → 1129`; and S→C cases such as manifest `76 → 1200`
  observed as `1200`, `1146 → 1091` observed as `1091`.
* **Existing evidence references:** `reports/Task12/evidence/capture_vs_mapping.tsv` (24 rows, each
  with the capture record ids in `refs`), tallied as
  `promotion_review_summary.json → identity_observation_clashes = 24`.
* **Exact missing evidence:** the same traffic captured with the mapping exercised, i.e.
  `mapping_applied=yes` and `raw != logical` for those pairs. This is E-9 generalised to the other
  23 pairs.
* **Collection method:** only by activating a mapping and capturing — i.e. an activation decision.
  The clash itself is **not** evidence of a wrong mapping; it is the signature of a pairing that
  has never been exercised, which is exactly why a complete body cannot promote it.
* **Direction / session context:** 7 C→S and 17 S→C as listed per row; login, lobby and in-game.
* **Full body required:** yes, because the promotion target is semantic, not numeric.
* **Closes:** the semantic ceiling on non-identity pairs (with E-4).
* **Separate approval required:** **yes** — translation must be ON.

### N-2 — The corpus predates the full-body instrument (all 38 wires are `dump-v1`) — *new*

* **Current status:** OPEN (irreparable for existing files; replaceable by a new capture).
* **Existing evidence references:** `intake_manifest.json → wires_by_schema` (`dump-v1: 38`,
  `seen-v1: 38`, `intercept-v1: 38`) and the corpus mtime `2026-11-08T21:49:55Z`, which is before
  the Increment 7 build.
* **Exact missing evidence:** any v2-schema artifact — the columns `cap_len`, `truncated`,
  `mapping_applied` and the un-windowed body simply do not exist in the old files, so no offline
  re-reading can recover them.
* **Collection method:** one owner-side capture with `ProtocolCaptureFullBody=true` (Part E §1–§2);
  intake then reports `schema: dump-v2` and the truncated-body blockers (E-1, E-3, N-1) become
  collectable instead of un-collectable.
* **Direction / session context:** both, login → lobby → in-game.
* **Full body required:** yes, by definition.
* **Closes:** unlocks B-05/B-12 data collection; closes nothing by itself.
* **Separate approval required:** **yes** (a client session), and no code change.

### N-3 — Register direction rows contradict the captures they cite — *new, closeable offline*

* **Current status:** CLOSED-OFFLINE as a *finding* (fully characterised here); the correcting
  source edit is scheduled, not applied silently, because it changes an evidence-bearing file.
* **Existing evidence references:**
  [LoginPathRegister.cs:35](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/LoginPathRegister.cs#L35),
  `:42`, `:47`, `:49`, `:51` — `Rx(2, … "capture opcodes_seen.tsv:10 S->C len263")`,
  `Rx(9, … "S->C len2")`, `Rx(14, … "S->C len4")`, `Rx(16, … "S->C len35")`,
  `Rx(18, … "S->C len259")`. Every one of those five packets is `*_ACK`-named, and every one is
  observed **only S→C** in `opcode_observations.tsv` (`2 S->C 263`, `9 S->C 2`, `14 S->C 4`,
  `16 S->C 35`, `18 S->C 259`). An audit of all 28 register rows against their own `evidenceRef`
  strings finds **exactly these 5** contradictions and no others. Separately, the review's
  bidirectional manifest expansion produces 24 claims with a non-empty `numeric_opposite_refs`
  column; most of those are by design — the manifest is claimed in both directions precisely so
  that an unobserved direction is visible — so only the 5 register rows count as a defect.
* **Exact missing evidence:** none external for 4 of the 5. What is needed is a decision on which
  of the register's direction declarations is authoritative for the login family, resolvable from
  source: `eServer_LOGIN_OK_ACK`, `eServer_NOTIFY_MY_UDP_ACK`, `eServer_LOGIN_AUTH_ACK` and
  `eServer_ECC_SESSIONKEY_EXCHANGE_ACK` each have a server-side emitter under
  `AgentServer.Packet.Send` (`LoginUserInfo.cs:20`, `Login_NOTIFY_MY_UDP.cs:10`,
  `LoginCheck.cs:10` + `LOGIN_AUTH_ACK_THAI.cs:12`, `LoginGenKey.cs:10`), which is offline proof
  they are TX, not RX. `eServer_USER_CONNECTION_POSSIBLE` (14) has **no emitter and no dispatch
  case anywhere** in this source — only `Opcodes.cs:28`, `R187237OpcodeTable.cs:41`, the register
  row and that capture — so its direction cannot be corrected offline and needs E-2-class evidence.
* **Collection method:** offline for the 4 emitter-proven rows — re-derive direction from
  dispatch/emitter evidence, move those register rows to `Tx(...)`, and re-run
  `promotion_review.js`; row 14 stays as-is with its contradiction recorded, because inventing a
  direction for it would be a guess.
* **Direction / session context:** n/a.
* **Full body required:** no.
* **Closes:** register integrity for the login family; removes a false `Conflict` risk class before
  any descriptor is admitted from it.
* **Separate approval required:** no — but it is a source edit to an evidence-bearing file, so it is
  listed as a candidate for Increment 9 rather than done mid-increment.

### N-4 — 18 claims whose only client name at that wire is an `eRoom_*` name — *new*

* **Current status:** OPEN (blocked by E-5/E-7, not by a missing tool). The review already refuses
  them: `blocked_reasons["the only name at this wire is a Room-surface name, which does not confirm
  an outer mapping"] = 18`.
* **Existing evidence references:** `promotion_review.tsv` rows for C→S/S→C `2231, 2232, 2243,
  2247, 2248, 2249, 2250` (14, `claim_source=manifest_identity`) and S→C `160`, `1200`, `1420`,
  `1958` (4, `claim_source=captured_wire`), each with `csv_name_at_raw` = an `eRoom_*` name — e.g.
  `1200 → eRoom_STEPPED_MY_BIRTHDAY_CAP_REQ` while the outer name table also says `1200 =
  eServer_GET_SERVERSETTING_INFO_ACK` at a different index, and `160 → eRoom_CORUN_MODE_…` for a
  wire the manifest treats as `1428 → 160`.
* **Exact missing evidence:** the inner/outer namespace attribution rule — which namespace owns a
  given wire number in the target client, and how an inner Room opcode is framed inside an outer
  packet (identical to E-5), plus Part F test 16's guarantee that this cannot silently promote.
* **Collection method:** E-5 capture; nothing in this workspace can supply the rule.
* **Direction / session context:** as E-5.
* **Full body required:** yes.
* **Closes:** B-04, part of B-09, and the evidence half of DG-02.
* **Separate approval required:** **yes**.

### N-5 — Wire 363 is unnamed — *new*

* **Current status:** OPEN. C→S, `len 35..35`, `complete_bodies_present`, and no entry in the
  2,450-row client name table: `promotion_review.tsv` is the only place a claim is blocked with
  `client spec does not name this wire as the claimed packet` (count = 1).
* **Existing evidence references:** `opcode_observations.tsv` row `363 C->S` (dump 1 / seen 1 /
  intercept 1), `promotion_review.tsv` `captured_wire` claim `363`.
* **Exact missing evidence:** a name (E-4) or a body decode (E-2 method) for this single wire.
* **Collection method:** owner-supplied name table, or capture plus client-side decode.
* **Direction / session context:** C→S; the session context is unknown precisely because the wire
  is unnamed — that is the finding, not an assumption.
* **Full body required:** yes if promoted by body; no if promoted by an authoritative name.
* **Closes:** the completeness half of B-10.
* **Separate approval required:** **yes**.

### N-6 — 393 `chain_risk` collision findings — *new measurement of a design property*

* **Current status:** OPEN, and explicitly **not** closeable by capture. `chain_risk` fires when two
  non-identity manifest pairs could chain (`A→B` and `B→C`), so it is a property of the 735-entry
  backlog manifest, not of a missing byte.
* **Existing evidence references:** `promotion_review_summary.json → collisions_by_kind.chain_risk =
  393`; per-claim detail in `collisions.tsv`; the reason tally
  `blocked_reasons["collision chain_risk"] = 674`.
* **Exact missing evidence:** none external — what is missing is a decision: DG-01…DG-04 from
  Increment 6 §6 (descriptor identity, cross-process authorship, unit/position, and the pre-login
  gate basis). The instruction for this increment was not to implement them, and they were not.
* **Collection method:** architecture decision, then re-run the review offline.
* **Direction / session context:** n/a.
* **Full body required:** no.
* **Closes:** nothing directly; it gates how many pairs can ever be admitted at once.
* **Separate approval required:** decision approval, not evidence.

### N-7 — 905 claims are still semantically `NAME_MATCHED`, and 0 are promotable today — *new census*

* **Current status:** OPEN by design. `promotion_review_summary.json`: semantic axis
  `{SOURCE_VERIFIED: 579, NAME_MATCHED: 905}` with **no** `CAPTURE_CONFIRMED` at all; numeric axis
  `{CAPTURE_CONFIRMED: 13, SOURCE_VERIFIED: 25, UNKNOWN: 1446}`; `promotions_allowed = 0`;
  `automatic_promotions = 0`. That asymmetry is the numeric-vs-semantic distinction working as
  specified: 13 wires are numerically confirmed **only** because a capture proves the number was
  seen, and none of them proves a `Wire → Logical` pairing, because translation was off.
* **Existing evidence references:** `promotion_review.tsv` (all 1,484 claims),
  `name_matched_entries.tsv` (the NAME_MATCHED list in one file), `evidence_classification.tsv`.
* **Exact missing evidence:** the union of E-1, E-2, E-3, E-4 and E-9. There is no offline route
  from `NAME_MATCHED` to `CAPTURE_CONFIRMED` for a semantic pairing with what exists here, and no
  shortcut was taken.
* **Collection method:** see those items.
* **Direction / session context:** per claim, in the TSV.
* **Full body required:** yes for the pairing-proof route.
* **Closes:** the admission catalog, and only through real evidence.
* **Separate approval required:** **yes** (multiple items).

### N-8 — Shipped diagnostic default `ProtocolDebug=true` vs the "OFF by default" rule — *new*

* **Current status:** OPEN as a documented deviation. The Part E rule is that diagnostic capture is
  OFF by default. What ships is capture-verbose ON:
  [Conf.cs:182](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer/Conf.cs#L182)
  `public static bool ProtocolDebug = true;` and
  [bin/settings.ini:29](file:///D:/TRTH_SERVER_20261028-main/bin/settings.ini#L29)
  `ProtocolDebug=true`. The *new* keys are correctly off
  (`ProtocolCaptureFullBody=false`, Conf.cs:227 / settings.ini:36), and both translation gates are
  off (Conf.cs:210, :219) with no override key present in `settings.ini`, so behaviour and
  translation remain identity — this item is about log volume, not about mapping.
* **Existing evidence references:** the `Conf.cs` and `settings.ini` lines above; the boot log that
  prints them ([Form1.cs:668](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer/Form1.cs#L668),
  `:671`); `ProtocolDump` rotation caps (Conf.cs:237, :240).
* **Exact missing evidence:** none — this is a configuration-approval item, not a data item.
* **Collection method:** either set `ProtocolDebug=false` in `bin/settings.ini` (an owner action with
  a documented restore path, Part E §1) or keep the current default and record it as an accepted
  deviation. Editing the shipped default was **not** done here: it changes a file that affects
  operator-visible behaviour, and Part D forbids silent config changes.
* **Direction / session context:** n/a.
* **Full body required:** n/a.
* **Closes:** Part E's correctness claim about defaults.
* **Separate approval required:** **yes** — shipped-config change approval.

### N-9 — Session attribution: 121 of 411 records are ambiguous — *new*

* **Current status:** OPEN. `intake_manifest.json → records_by_date_basis`:
  `intercept_session_marker: 159`, `intercept_session_window: 131`,
  `ambiguous_multiple_session_windows: 121` — i.e. for ~29 % of records the only date basis is a
  time window shared by more than one session, and the corpus spans 3 intercept sessions and 8
  server-process identities.
* **Existing evidence references:** the manifest fields above; `sessions.json`; the intake contract
  `unknown_means: "not_recorded_by_the_source_artifact_not_absent"`.
* **Exact missing evidence:** per-record session identity — a capture bundle whose filename or
  header names the client, the server process and the session, plus the server's own boot log line
  that prints `ClientProfileId` (Form1.cs:671).
* **Collection method:** runbook-only (Part E §4–§5): take one capture per session, ship the whole
  `Logs/Agent` directory including `Info/*.log`, and label the archive.
* **Direction / session context:** both.
* **Full body required:** no.
* **Closes:** the provenance precondition for every capture-derived promotion — a promotion whose
  session is ambiguous is not a promotion.
* **Separate approval required:** **no** (procedural), but it must be followed.

---

## 3. Approval matrix

| Approval | Needed by | Effect if granted |
|---|---|---|
| Owner-side diagnostic capture (client session, translation gates **unchanged**) | E-1, E-3, E-5, E-7(partial), N-2, N-4, N-9 | Produces v2-schema evidence that can raise the **numeric** axis and complete the corpus. Does **not** promote any mapping. |
| Independent client artifact (name table / field layouts) | E-2, E-4, N-5 | Supplies the semantic name level; still not a pairing proof. |
| Host-side access | E-6 | Closes B-06 residual. |
| Activation approval (translation ON for admitted pairs) | E-8, E-9, N-1 | The only route to semantic `CAPTURE_CONFIRMED` and to non-regression proof. Not requested by this increment. |
| Shipped-config change approval | N-8 | Sets `ProtocolDebug=false` by default. |
| Architecture decision (DG-01…DG-04) | N-6 | Determines how many pairs can be admitted together. |
| None required (offline work) | N-3 | Corrects the register direction column in a scheduled increment. |

## 4. What closes without any external evidence

Only N-3. Everything else in §1 needs data that does not exist in this workspace or an approval
that has not been given, and is left `OPEN` rather than inferred. No capture was simulated, no
name was assumed, and no mapping was promoted on completeness.

**Task 12 remains incomplete.** B-05, B-06, B-08, B-09, B-12 and DG-02 stay open, and 905 claims
stay `NAME_MATCHED` (`promotions_allowed = 0`).
