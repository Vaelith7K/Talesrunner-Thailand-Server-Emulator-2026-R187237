# Task 12 — Increment 3 Report: Evidence Closure & Pre-Activation Verification

- **Task:** 12-A Increment 3 — read-only evidence closure + verification + targeted offline tests
- **Project:** TalesRunner R187237 Server Compatibility (baseline R186632, Strategy A)
- **Workspace:** `D:\TRTH_SERVER_20261028-main`
- **Date:** 2026-11-09
- **Authorization:** Development + source verification only. **NOT** approved: runtime activation, login experiment, runtime protocol behavior change, or declaring R187237 working.
- **Mode:** No gate flipped, no mapping approved, no `Opcodes.cs` value changed, no anti-cheat touched, no login run.

---

## 1. Work verified & performed

| # | Action | Result |
|---|---|---|
| 1 | Verified gate preservation | `EnableRxTranslation=false`, `EnableTxTranslation=false`, both approval lists empty (§6) |
| 2 | Closed GET_AVATAR RX/TX evidence with capture + collision analysis | RX 1800→1203 capture-confirmed; TX 1555→71 has a **wire-target collision** + body UNKNOWN (§2, §3) |
| 3 | Verified GAME_OPTION_GET_ACK body, fact vs assumption | Body layout **UNKNOWN**; self-logout cause is the **unanswered REQ**, not a body mismatch (§2.3) |
| 4 | Mapped the original Task 12-A 6-step plan to done / not-done | Steps 2,3,5 complete; 1,4,6 partial; blocked items registered (§7) |
| 5 | Verified resolver/profile/dump/copy safety properties | All confirmed by source + tests (§5) |
| 6 | Added 7 targeted offline acceptance cases (collision, chain-guard co-activation, default-OFF no-copy) | **46/46 PASS** (§5) |
| 7 | Rebuilt AgentServer Release | **EXIT 0**, `bin/AgentServer.exe` 2026-11-09 10:10:17 (§5) |

**Doable work executed immediately (not stopped by GET_AVATAR approval):** the collision/guard acceptance tests, the ProtocolDump semantics verification, the Boot→listener ordering verification, and this evidence register. The remaining work genuinely requires external evidence (client reader / target tables) or explicit runtime approval.

---

## 2. Evidence with source locations

### 2.0 Instrument semantics (foundation for every claim below)

- `csv/trgame_unpacked_opcode.csv:1` header = `Opcode,Name,Wire`. **The `Opcode` (first) column is the real R187237 wire value (u16 LE).** The third `Wire` column is a **partial payload field signature**, not a complete body definition. (Project memory `reference-r187237-analysis-assets`; independently proven by the capture hex below.)
- **Wire-vs-index proof:** `bin/Logs/Agent/protocol_dump.tsv:27` records `C->S … 1800 … hex 08-07-01-40`. Bytes `08 07` little-endian = `0x0708` = **1800** on the actual TCP wire. This confirms the CSV `Opcode` column is a transmitted wire value, **not** a name-table index. Same for 858: `protocol_dump.tsv:28` hex `5A-03-80` → `0x035A` = **858**.
- Capture hex is truncated ~256 bytes; the `name` column is `?` because `tools/trgame_client_opcodes.tsv` does not exist. A server S→C capture proves only what the server emitted, never what the client reads.
- Client `D:\TalesRunner\trgame.exe` is XIGNCODE-protected (`.text` entropy 8.000); static reader extraction impractical; Ghidra not installed. **No client-side body reader is obtainable in this workspace.**

### 2.1 GET_AVATAR_REQ — RX 1800 → 1203

| Attribute | Finding | Source |
|---|---|---|
| Logical opcode source | `eServer_GET_AVATAR_REQ = 1203` | `AgentServer/AgentServer.Structuring.Opcode/Opcodes.cs:71` |
| Target wire source | `1800,eServer_GET_AVATAR_REQ` (Opcode column = wire) | `csv/trgame_unpacked_opcode.csv:1789` |
| Capture evidence | `C->S wire=1800 len=4 hex=08-07-01-40`, in **all 3** login sessions | `bin/Logs/Agent/protocol_dump.tsv:27,58,89,126,156`; `opcodes_seen.tsv:25,63,90` |
| Real wire (not index) | **CONFIRMED** — hex `08-07` = 1800 LE on the wire | `protocol_dump.tsv:27` |
| Direction | C→S (RX) | capture `dir=C->S` |
| Namespace / process | Outer eServer Game Protocol / AgentServer, boundary RX-01 | `ClientConnection.cs:423–426` |
| Body compatibility | Client body = `[op2, bool1, seq1]` (len 4, hex `01-40` = bool true, seq 0x40). Handler reads one defensive boolean → tolerant. **RX body SAFE** | `ItemHandle.cs:23` (`reader.Remaining>0 && reader.ReadBoolean()`) |
| Collision (raw 1800) | **No enum member = 1800** → legacy `switch((Opcodes)1800)` hits default (ignored). No wrong-dispatch on the raw value | grep `= 1800,` in `Opcodes.cs` → none |
| Ambiguity (logical 1203) | **Unique** — only `GET_AVATAR_REQ = 1203` | grep `= 1203,` → `Opcodes.cs:71` only |
| Chain consideration | Raw 1203 is the manifest key for `ROOMKIND_ENTRY_CONDITION_REQ` (1203→819). Co-approving `{1800→1203, 1203→819}` trips the RX chain guard (offline test 18). Not needed for login | `R187237OpcodeTable.cs:414`; `Opcodes.cs:482`; case `ClientConnection.cs:1233` |

**RX classification: CAPTURE-CONFIRMED wire + BODY_VERIFIED reader + collision-clean.** This is the strongest-evidenced login pair. It is **not** APPROVED_FOR_RUNTIME (activation is user-gated).

### 2.2 GET_AVATAR_ACK — TX 1555 → 71

| Attribute | Finding | Source |
|---|---|---|
| Logical opcode source | `eServer_GET_AVATAR_ACK = 1555`, emitted by `ns.WriteOP(...)` | `Opcodes.cs:72`; `GET_AVATAR_ACK.cs:15`; **also** `GET_AVATAR_FAIL_ACK.cs:10` (two emitters of 1555) |
| Target wire source | `71,eServer_GET_AVATAR_ACK,b4` | `csv/trgame_unpacked_opcode.csv:70` |
| Capture evidence | **NONE** — S→C 71 and 1555 never appear in any capture (handler never invoked because RX 1800 was ignored) | `opcodes_seen.tsv` (no 71/1555 S→C); `protocol_dump.tsv` |
| Real wire (not index) | CSV column semantics proven by §2.0; **TX direction not capture-confirmed** (no emission observed) | — |
| Direction | S→C (TX) | serializer |
| Namespace / process | Outer eServer / AgentServer, boundary TX-01 | `ClientConnection.cs` `EncryptPacket` |
| Body compatibility | **UNKNOWN.** CSV signature `b4` is partial; server writes a 353-byte packed body (result int + 2×(46+130) + costume bool + last). No client reader, no capture. Per instrument rule, a short CSV signature does **not** prove incompatibility | `GET_AVATAR_ACK.cs:15–28`; CSV:70 |
| **Collision (target wire 71)** | **REAL RISK.** Logical `71 = eServer_Divination_CHECK_FREE_ASK` is emitted by `CheckDivinationFree_ACK.cs:10`; its R187237 wire is **914**. With only `{1555→71}` approved, an emission of logical 71 passes through as **wire 71**, which the client reads as GET_AVATAR_ACK → wrong dispatch | `Opcodes.cs:239`; `CheckDivinationFree_ACK.cs:10`; `R187237OpcodeTable.cs:327` (Divination raw=914, logical=71) |
| Collision (logical 1555 on wire) | CSV wire `1555 = ROOMKIND_PLAYCOUNT_4_LIMITED_ACK`; emitting 1555 untranslated would be misread — this is *why* TX translation is needed | `csv/trgame_unpacked_opcode.csv:1544` |
| Ambiguity | Logical key 1555 → single wire 71 (no same-key conflict). Two emitters (ACK + FAIL_ACK) both → 71; client distinguishes by result int | `GET_AVATAR_ACK.cs:15`, `GET_AVATAR_FAIL_ACK.cs:10` |
| Chain / co-activation | Safe co-activation needs `{1555→71, 71→914}`, but the TX chain guard **throws** because output 71 is itself logical key 71 (offline test 17). Guard false-positive under translate-once — must be adjudicated before activation | `OpcodeTxResolver.cs` chain guard |

**TX classification: NAME_MATCHED target + SOURCE-VERIFIED emitter, but NO capture, body UNKNOWN, and an unresolved wire-71 collision. NOT evidence-complete. NOT approved.**

### 2.3 GAME_OPTION_GET_REQ / GET_ACK — body verification (fact vs assumption)

**REQ (RX 858 → 653):**
- FACT: `858,eServer_GAME_OPTION_GET_REQ` with **empty** Wire signature (`csv:852`); capture `C->S 858 len=3 hex=5A-03-80` → body is just `[op2, seq1]`, **no payload** (`protocol_dump.tsv:28`). Handler `LobbyHandle.Handle_GetGameOption(Client, byte last)` takes **no reader** (`LobbyHandle.cs:168`). Logical `eServer_GetGameOption = 653` (`Opcodes.cs:661`), unique. No enum = 858 → legacy ignores it. **RX body-safe / trivial.**

**ACK (TX 815 → 377) — body:**
| Item | FACT (source-verified) | ASSUMPTION (unproven) |
|---|---|---|
| Serializer fields | `WriteOP(815)` + 3× `WriteField` (ushort len + bytes) + `Flag1` + `Flag2`; `last` discarded (`_ = last`) — `GameOptionGetAck.cs:14–20` | — |
| CSV body signature | `str16 str16 str16` + **12×b1** (`csv:373`) | That the client requires exactly 12 flag bytes |
| Field count | Server writes **2** flag bytes; CSV signature lists **12** | That this difference is a defect |
| Capture | S→C 377 and 815 **never appear** (REQ ignored ⇒ ACK never sent) | Any client reception behavior |
| Client reader | Unavailable (XIGNCODE) | The actual client body layout |
| Framing/encryption | TX opcode rewrite is on inner payload bytes [0..1] **before** `EncryptServerPayload` + length/CRC framing; body fields follow the opcode, so opcode translation does not alter body framing (`ClientConnection.cs EncryptPacket`; `Encrypt.cs:31–41`) | — |
| Collision (wire 815) | CSV wire `815 = DISCONNECT_FROM_SERVER_ACK` (`csv:809`). Emitting 815 untranslated *would* be read as disconnect — but **815 was never emitted**, so this is structural only | That this caused any observed disconnect |
| Collision (target wire 377) | Logical `377 = GUILDMATCH_GET_LATEST_MATCH_REQ` (`Opcodes.cs:337`); it is an **RX case label** (`ClientConnection.cs:1641`), **no TX emitter found** → low passthrough-collision risk for wire 377 | — |

**Body verdict: UNKNOWN.** The 2-vs-12 flag difference is a discrepancy between two *server-side* instruments (serializer source vs partial CSV signature); neither proves what the R187237 client reads. No client reader and no ACK capture exist.

**Self-logout cause — corrected, capture-confirmed (do NOT attribute to body):**
`opcodes_seen.tsv` session 1: `1800 @05:32:04.597`, `858 @04.598` → nothing answers 858 → `1004 @05:32:15.864` (≈11.27 s later), `2306 @15.865`, `780 @15.865`. The client **logs itself out** because `GAME_OPTION_GET_REQ` (858) falls into the default branch and is never answered. This matches project memory `r187237-login-compat` (the earlier "815 read as DISCONNECT" hypothesis was **retracted** — 815 never appears in any capture). **The body flag-count question is NOT proven to cause the self-logout and is not asserted as such.**

---

## 3. Mapping evidence status

| Mapping | Direction | Wire confirmed | Body | Collision | Status |
|---|---|---|---|---|---|
| 1800 → 1203 GET_AVATAR_REQ | RX | **CAPTURE-CONFIRMED** (hex 08-07) | **BODY_VERIFIED** (1 defensive bool, len4) | Clean (no enum=1800; 1203 unique) | **Evidence-complete for RX admission** — NOT runtime-approved (gated) |
| 1555 → 71 GET_AVATAR_ACK | TX | NAME_MATCHED (no emission capture) | **UNKNOWN** (CSV b4 partial vs 353-byte body; no reader) | **OPEN** — wire 71 also produced by logical Divination(71→914) passthrough | **NOT evidence-complete** |
| 858 → 653 GAME_OPTION_GET_REQ | RX | **CAPTURE-CONFIRMED** (hex 5A-03, len3 no body) | **BODY_VERIFIED** (handler ignores body) | Clean (no enum=858; 653 unique) | **Evidence-complete for RX admission** — NOT runtime-approved |
| 815 → 377 GAME_OPTION_GET_ACK | TX | NAME_MATCHED (no emission capture) | **UNKNOWN** (2 vs 12 flags; no reader/capture) | Low (no TX emitter of logical 377); wire 815=DISCONNECT structural only | **NOT evidence-complete** |

**Rule honored:** no mapping is classified APPROVED_FOR_RUNTIME. Name match alone never approves. The two RX pairs are evidence-complete for *admission* but activation remains an explicit user decision; the two TX ACK pairs are blocked on body evidence + (for GET_AVATAR) collision resolution.

---

## 4. Unproven suspicions (explicitly NOT concluded)

1. **GAME_OPTION_GET_ACK flag count (2 vs 12):** UNKNOWN whether the client needs 12 flags. The CSV `Wire` column is a partial signature, not a reader. **Not** asserted as a defect or as the self-logout cause.
2. **GET_AVATAR_ACK body (353 bytes vs CSV `b4`):** UNKNOWN client compatibility. Short CSV signature does not prove incompatibility (instrument rule).
3. **Wire-71 TX collision severity:** the Divination emitter exists (`CheckDivinationFree_ACK.cs:10`), but whether it is exercised on a live R187237 session post-login is UNKNOWN (no capture). The risk is structural, proven by source, not by observed misdispatch.
4. **Chain-guard false-positive:** under translate-once, `{1555→71, 71→914}` is semantically safe, yet the guard throws. Whether to relax the guard (relying on translate-once) or keep it strict (forcing external collision resolution) is an **open design decision**, not changed this increment.
5. **Self-logout timing variance:** captures show ≈11.27 s, ≈4.9 s, ≈19.4 s gaps across sessions. The cause (unanswered 858) is confirmed; the exact client timeout policy is UNKNOWN.

---

## 5. Build & acceptance test results

**Additional verification (all CONFIRMED by source + offline tests):**
| Property | Evidence |
|---|---|
| RX/TX resolver consistency | Both translate-once, unknown→passthrough, identity-skip, ambiguity+chain guards — `OpcodeRxResolver.cs`, `OpcodeTxResolver.cs`; tests 1–13 |
| Per-connection immutable profile | `ClientConnection.cs:68` get-only `Profile`; set once at construction `:90`; survives Account replacement (`LoginHandle.cs:109`) |
| Profile config loaded before listener | `Form1.cs:495` calls `Boot()` (parses gates `:646–649`) **before** listener actor `:540` / "listening" log `:541` |
| Translate-once | RX `Resolve` output not re-resolved (test 2); TX likewise (test 10); hooks resolve exactly once (`ClientConnection.cs:425`, `EncryptPacket`) |
| Unknown opcode passthrough | RX test 2, TX test 10; no guessed fallback |
| Collision / ambiguity guard | Ambiguity throws on same key→different value (tests 5,11); **new** collision fixtures 15–18 document wire-target collision + chain-guard co-activation block |
| Copy-before-mutate safety | `EncryptPacket` rewrites a private copy only when translated; `SendAsync(byte[])` caller buffer untouched (test 14); `MemoryStream.ToArray()` fresh copy (`NetPacket.cs:210`→`PacketWriter.cs:511`); encrypt path returns new array (`Encrypt.cs:31–41`) |
| ProtocolDump raw + logical | RX `Rx(wire,num)` → TSV `wire`=raw, `server`=logical (`ProtocolDump.cs:23,43`); TX `Tx(logicalOp,wireOp)` → `wire`=translated, `server`=logical (`:33`); `flag=remap` when they differ (`:80`). Sanity uses raw `wire>=8192` (`ClientConnection.cs:435`); pre-login whitelist uses logical `num` (`:443`) |
| Default OFF == legacy | `FromManifest(false).Resolve(x)==x` (RX+TX); 0 approvals ⇒ `Count==0`; TX hook makes no copy when untranslated (test 19); captures show `wire==server` on every row |

**New offline cases added (7):** TX wire-target collision passthrough (15), shared wire target allowed (16), chain-guard co-activation block 1555→71+71→914 (17), RX 1203 passthrough + chain co-activation block (18), default-OFF TX no-copy (19). These are **resolver-behavior fixtures, not runtime approvals**; approval lists remain empty.

- **Acceptance: 46 / 46 PASS** (`tools/run_rx_acceptance.sh`).
- **Build: `MSBuild AgentServer.csproj /t:Rebuild /p:Configuration=Release` → EXIT 0, 0 errors**; `bin/AgentServer.exe` rebuilt 2026-11-09 10:10:17.
- **Not performed (per authorization):** live R187237 login experiment; any runtime activation.

---

## 6. Runtime gate status (preserved)

| Gate / list | Value | Source |
|---|---|---|
| `Conf.EnableRxTranslation` | **false** | `Conf.cs:210` |
| `Conf.EnableTxTranslation` | **false** | `Conf.cs:219` |
| `Conf.ClientProfileId` | `"R187237"` (selected, but resolvers no-op while gates off) | `Conf.cs:201` |
| `R187237OpcodeTable.ApprovedRxEntries` | **empty** | `R187237OpcodeTable.cs:768` |
| `R187237OpcodeTable.ApprovedTxEntries` | **empty** | `R187237OpcodeTable.cs:773` |
| GET_AVATAR / GAME_OPTION mappings | **NOT enabled** | approval lists empty |
| `Opcodes.cs` values | **UNCHANGED** | no edits this increment |
| Runtime behavior | **Identical to legacy** (gates off, 0 approvals) | tests 8,12,19 |

---

## 7. Remaining Task 12 work (original 6-step plan, `md/15555.md:83998–84030`)

| Step | Status | Unmet acceptance criteria | Dependency | Doable without runtime mapping? |
|---|---|---|---|---|
| 1. Manifest + permanent counting units | **PARTIAL** | Multi-unit register (callsite/spelling/scoped operand/symbol/direction/activation) with SourcePath:Line; formal B-01 closure | Task 11.4 certified units; B-01 | **Yes** — this report is the login-path direction/activation register; capture hex advanced B-01 (wire-vs-index CONFIRMED) |
| 2. Immutable profile before listener | **COMPLETE** | — | — | Done (verified §5) |
| 3. Profile on connection not Account | **COMPLETE** | — | — | Done |
| 4. Separate RX/TX contracts | **PARTIAL** | Descriptor-based RX admission (raw→descriptor→logical); inner-namespace RX (9 boundaries); Community/LBS TX | B-04 inner tables; B-03 Room envelope | Outer flat contracts done; inner/other-process **blocked** |
| 5. Failure policy | **COMPLETE** | Adjudicate chain-guard false-positive (open design decision §4.4) | — | Policy implemented+tested; guard relaxation is a gated design choice |
| 6. Acceptance cases | **PARTIAL** | Protocol scenarios: pre-login 1761 whitelist, raw 111/363 gaps, DOM 983, wrappers 970/1211, namespace 1809/1810, dynamic ACK scopes, shared-buffer forwarding | B-03/B-04; whitelist uses logical `num` so needs RX active to test reshuffled pre-login | Outer resolver cases done (46); protocol-scenario cases **blocked** |

**Open blockers (unchanged, not downgraded):** B-03 (Room envelope / compiled NetMsg contract), B-04 (inner-namespace R187237 target tables absent from CSV), B-05/B-06 (target body layouts — need client reader or ACK capture; unavailable due to XIGNCODE), C-01 (UDP_STATISTICS 2306), C-02 (LIVE_MSG 1761 vs 1129). New design issue: TX chain-guard false-positive on wire-target == logical-source coincidence (§4.4).

---

## 8. Exact next step

**Stop here for runtime approval.** The infrastructure (RX+TX, gated OFF) and the offline evidence closure are complete and verified. To proceed further requires decisions/evidence that read-only work cannot produce:

1. **For the first activation candidate (GET_AVATAR):** the RX pair 1800→1203 is evidence-complete. The TX ACK 1555→71 is **not** — it needs (a) body evidence (client reader or an ACK capture, currently unavailable) and (b) resolution of the **wire-71 collision** with Divination (71→914), which the current chain guard rejects as a co-activation. **Decision required:** either obtain Divination emission evidence and adjudicate the chain-guard false-positive, or restrict TX activation scope. Do not activate unilaterally.
2. **For GAME_OPTION (the actual self-logout fix):** RX 858→653 is evidence-complete and would answer the REQ; but the client then expects GET_ACK on wire 377, whose **body layout is UNKNOWN** (2 vs 12 flags). **Evidence required:** a client-build-bound ACK capture or client reader for GAME_OPTION_GET_ACK body. Until then, body remains UNKNOWN and is **not** asserted as the logout cause.
3. **Separate runtime-approval request** will be made once the above evidence/decisions are provided. No login experiment, no gate flip, no mapping approval occurs under the current authorization.

**Recommended immediate (non-runtime) work if continuation is desired:** formalize the step-1 multi-unit direction/activation register for the full login family (1–18, 858, 1800, 1761, 217, 1004, 2306, 780) with SourcePath:Line, and design the descriptor-based RX admission contract (step 4) on paper — both are read-only and unblock the eventual activation request without changing runtime behavior.