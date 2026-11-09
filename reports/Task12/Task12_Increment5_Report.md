# Task 12 — Increment 5: TX Collision Proof & Evidence Closure

Date: 2026-11-09
Scope: prove the TX collision `1555 → 71` / `71 → 914` from real source, decide what wire
`GET_AVATAR_ACK` should emit on the evidence that exists, compare remedies, and close the
GAME_OPTION / GET_AVATAR evidence gap with an acquisition plan.
Constraints honoured: runtime translation still OFF, both approval lists still empty, no login
experiment, no `Opcodes.cs` edit, no anti-cheat change, no architecture change, **no depth-2
chain-guard exception implemented**, no fabricated evidence.

Verification entry points used in this report:
- `bash tools/run_rx_acceptance.sh` → 46 PASS / EXIT 0
- `bash tools/run_descriptor_acceptance.sh` → 30 PASS / EXIT 0
- `bash tools/run_tx_collision_proof.sh` → 32 PASS / EXIT 0 (new this increment)
- `MSBuild TR_SERVER.sln -t:Rebuild -p:Configuration=Release` → EXIT 0, `bin/AgentServer.exe` 2026-11-09 11:07

---

## 1. TX resolver — source trace (not name-based reasoning)

### 1.1 Where the opcode comes from

The TX value is read out of the packet bytes at egress; the server never passes a symbol to the
resolver. [AgentServer/AgentServer.Network.Connection/ClientConnection.cs:245](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Network.Connection/ClientConnection.cs#L245)

```csharp
ushort logicalOp = (ushort)(packet[0] | (packet[1] << 8));   // little-endian bytes 0..1
ushort wireOp    = Profile.Tx.Resolve(logicalOp);            // :246
```

So the resolver is **producer-blind**: it sees only a 16-bit number, never the serializer type,
namespace, or packet identity. That single fact drives the whole collision discussion below.

### 1.2 How many times translation runs per packet — exactly once

AgentServer has exactly two `Tcp.Write.Create` sites, and both obtain their bytes from
`EncryptPacket`:

| # | Site | Path |
|---|------|------|
| 1 | [ClientConnection.cs:216](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Network.Connection/ClientConnection.cs#L216) | `SendAsync(NetPacket)` → `EncryptPacket(packet.ToArray())` |
| 2 | [ClientConnection.cs:232](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Network.Connection/ClientConnection.cs#L232) | `SendAsync(byte[])` → `EncryptPacket(packet)` (`:231`) |

`Resolve()` is called only inside `EncryptPacket`
([OpcodeTxResolver.cs:62-69](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/OpcodeTxResolver.cs#L62-L69)),
which each send path calls once. Grep of the whole AgentServer tree for `Tcp.Write.Create` returns
only those two lines ⇒ **one translate pass per outbound packet, no second pass anywhere.**

Per-packet trace with both gates OFF (current production state), for `GET_AVATAR_ACK`:

```
ItemHandle.cs:226+ → new GET_AVATAR_ACK(...)
  GET_AVATAR_ACK.cs:15   ns.WriteOP(Opcodes.eServer_GET_AVATAR_ACK)   // writes logical 1555 into bytes[0..1]
ClientConnection.SendAsync(NetPacket)                                  // :210
  packet.ToArray()          → [1555, …body…]
  EncryptPacket(...)        → :245 logicalOp = 1555
                            → :246 Profile.Tx.Resolve(1555)
                                 OpcodeTxResolver.Resolve :64  !Enabled → return 1555
                            → :247 wireOp == logicalOp → copy block (:252-256) NOT executed
                            → :258 ProtocolDump.Tx(1555, 1555, …)
                            → :260 encrypt with session key
Tcp.Write.Create(...)       // :216  → wire bytes carry 1555, byte-identical to legacy R186632
```

### 1.3 What key the mapping is looked up by

`_logicalToRaw` is a `Dictionary<ushort,ushort>` keyed by the **logical (server enum) value**
([OpcodeTxResolver.cs:22](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/OpcodeTxResolver.cs#L22)),
populated from `R187237OpcodeTable.ApprovedTxEntries` via
[OpcodeTxResolver.cs:72-74](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/OpcodeTxResolver.cs#L72-L74),
and identity pairs are skipped (`logical == raw → continue`, `:38-41`). Lookup is
`TryGetValue(logicalOp)` (`:68`); unknown → passthrough.

Two consequences that are load-bearing for §2:
- **one logical → one wire** is structurally guaranteed; a second source with a different target
  for the same logical throws `Ambiguous TX mapping` (`:44`).
- **many logicals → one wire** is *not* rejected by the resolver (`:48 map[logical] = raw`);
  only the offline admission catalog vetoes that shape.

### 1.4 Is translation re-applied? What the chain guard actually prevents

No re-application exists today. The guard is therefore **preventive**, not corrective —
[OpcodeTxResolver.cs:51-57](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/OpcodeTxResolver.cs#L51-L57)

```csharp
// Chain guard: a raw output must not itself be a logical key, otherwise a
// second (accidental) resolve would corrupt the value.
foreach (KeyValuePair<ushort, ushort> pair in map)
    if (map.ContainsKey(pair.Value))
        throw new ArgumentException($"TX mapping chain detected: logical {pair.Key} -> raw {pair.Value} is itself a logical key", ...);
```

It rejects *set construction*, not a runtime double-resolve: the exception is thrown in the
constructor, i.e. at `ProtocolProfile.Create` →
[ClientConnection.cs:90](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Network.Connection/ClientConnection.cs#L90)
— **inside the connection constructor**. Its premise ("if a second resolve ever happened…") is
counterfactual given §1.2.

### 1.5 Combined result of the two pairs, from source alone

`{1555→71}` and `{71→914}`: the first pair's *output* 71 is the second pair's *key*, so the guard
fires and no profile can be built. Because the guard is checked in the constructor and the profile
is built per connection, activating both entries today would not mistranslate traffic — **it would
prevent every client connection from being constructed at all**. That is the honest current
behaviour, and it is what case C below proves.

Also confirmed at source, so no cross-namespace leakage can reach this hook:
- Agent↔Room internal traffic terminates in the Agent's own room actor
  ([AgentServer/AgentServer/RoomServer.cs:66-79](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer/RoomServer.cs#L66-L79)
  `switch ((RMProtocol)num)`); it is never handed to `ClientConnection.SendAsync`.
- RoomServer has its own egress
  ([RoomServer/LocalCommons.Network/NetPacket.cs:197](file:///D:/TRTH_SERVER_20261028-main/RoomServer/LocalCommons.Network/NetPacket.cs#L197)),
  so the Agent TX hook cannot rewrite room packets.
- Census re-run for this increment: inner-namespace enums appear in 85 send files, **0 of them in
  the first `WriteOP` field**; envelope opcodes own `bytes[0..1]`. Two *inner* members do equal 71
  (`eGuildProtocol.cs:51 GET_GUILD_USER_INFO_ACK`, `eMyRoomProtocol.cs:76 …_GET_USERSLOT_INFO_FAILED_ACK`),
  which is exactly why a value-keyed TX map is only safe under that first-field invariant.

---

## 2. Collision simulation — cases A / B / C (executed, not hand-computed)

Harness: [tools/tests/TxCollisionProof.cs](file:///D:/TRTH_SERVER_20261028-main/tools/tests/TxCollisionProof.cs)
(run 2026-11-09, 32 PASS / EXIT 0). Each case builds a real `OpcodeTxResolver` and calls `Resolve`.

| | A: only `1555→71` | B: only `71→914` | C: both |
|---|---|---|---|
| Resolver built? | yes | yes | **no — throws** |
| Exception | – | – | `TX mapping chain detected: logical 1555 -> raw 71 is itself a logical key` |
| `GET_AVATAR_ACK` logical before send | 1555 (`Opcodes.cs:72`) | 1555 | n/a (profile never exists) |
| `GET_AVATAR_ACK` mapping found? | yes → 71 | no → passthrough 1555 | n/a |
| `GET_AVATAR_ACK` final wire | **71** (= its own R187237 row, csv:70) | **1555** ✗ — R187237 names 1555 `eServer_ROOMKIND_PLAYCOUNT_4_LIMITED_ACK` (csv:1544) | n/a |
| `CheckDivinationFree_ACK` logical before send | 71 (`Opcodes.cs:239`) | 71 | n/a |
| its mapping found? | no → passthrough | yes → 914 | n/a |
| its final wire | **71** ✗ (should be 914, csv:907) | **914** ✓ | n/a |
| Other users of logical 71 | inner `GET_GUILD_USER_INFO_ACK` / `GET_USERSLOT_INFO_FAILED_ACK` are 2nd-field only ⇒ untouched | would be rewritten if ever placed in field 1 ⇒ test `producer-blind: value 71 rewrites to 914 whatever packet emitted it` | n/a |
| Unrelated packets | logical 1200 (`GET_SERVERSETTING_INFO_ACK`) and 815 (`GAME_OPTION_GET_ACK`) unchanged in A | unchanged in B | – |
| Net defect | **two different packets share wire 71** (avatar ACK + Divination ASK) → wrong-dispatch risk on the Divination side only | avatar reply lands on a wire that means a different packet | 100 % connection-formation failure (regression, not mistranslation) |

Reachability caveat for A (this is why the defect is *latent*, not live): the Divination ACK is
emitted only from
[ParkHandle.cs:393](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Packet/ParkHandle.cs#L393),
reached only by RX dispatch
[ClientConnection.cs:1632-1633](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Network.Connection/ClientConnection.cs#L1632-L1633)
(`case Opcodes.eServer_Divination_CHECK_FREE_REQ`, logical 1183), which an R187237 client reaches
only if RX `441→1183` is admitted. RX is OFF, and wire 441 / 1183 appear in **no** capture in this
workspace (`opcodes_seen.tsv`, `protocol_dump.tsv`, `intercept.txt`). Neither 71 nor 914 nor 1555
appears in any capture either. So case A's collision cannot be observed post-login today, and it is
not on the login path.

**Answer to the required question — should `GET_AVATAR_ACK` emit wire 71 or 914?**
On the evidence available, **71**. The only R187237-attributable statement about either number is
the name row `70: opcode 71, name eServer_GET_AVATAR_ACK` in `csv/trgame_unpacked_opcode.csv`, and
914 belongs to `907: opcode 914, name eServer_Divination_CHECK_FREE_ASK`. Evidence class is
**NAME_MATCHED only** — zero capture confirmation, zero client-reader confirmation. **71 is not the
avatar ACK's competitor; 71 is its target and simultaneously the Divination ASK's logical.** The
pair set `{1555→71, 71→914}` is injective on domains and targets (1555→71, 71→914; distinct
outputs, each equal to that packet's own CSV row — proven as `C(designed)` checks), so under the
single-pass semantics of §1.2 it *would* be self-consistent. The chain guard nevertheless refuses
it. That is a **guard false-positive under translate-once**, not a proven unsafe mapping — and it
is not a licence to relax the guard yet, because the expected wires themselves are only
NAME_MATCHED (see §3, §6).

Explicitly avoided per instruction: I did **not** assume depth-2 termination makes the chain correct.
The terminator was proven from data, not assumed: `R187237OpcodeTable.All` contains no entry whose
`Logical == 914` (test line "chain terminator proof: 914 is not a TX key in the manifest").

---

## 3. Remedy comparison (no semantics change implemented)

| Option | Safety | Complexity | Regression surface | Verdict |
|---|---|---|---|---|
| **1. Original translate-once, chain guard deleted** | Depends entirely on §1.2 staying true. One future second egress (or a `byte[]` re-send) silently corrupts 1555→71→914. | trivial | global | Reject — trades a loud failure for a silent one, protection removed for all 772 egress callsites. |
| **2. Atomic pair activation** (`{1555→71, 71→914}` as one indivisible unit, all-or-nothing) | Does not change the guard's premise; the pair set still trips it, so it needs an exception anyway. Helps activation hygiene, not correctness. | low-medium | activation code only | Not sufficient alone. |
| **3. Scoped mapping by serializer / packet identity** (key = process+namespace+direction+serializer or origin tag) | Highest: removes producer-blindness, makes inner-namespace 71 structurally impossible rather than census-dependent. | high | every `SendAsync` producer; 2 egress signatures; ~772 `WriteOP` sites re-audited; needs a Room/Community/LBS mirror | Architecturally right, but it is a **change to the approved architecture** and is out of scope without separate approval. |
| **4. Narrowly scoped chain-guard exception** (per-entry `ChainSafe` flag, granted only when: single-pass invariant re-proven, both target wires proven by capture, the intermediate is proven to be a wire in some other pair and a logical in exactly one pair, and the pair set is injective) | Good and auditable: exception is per mapping, never global; guard stays for every other set. | low (guard-local) | the guard block only | **Recommended design of record — NOT implemented.** Blocked on evidence (§5/§6), not on design. |
| **5. Producer-side override** (the two colliding serializers emit their approved R187237 wire directly, bypassing the value map) | Very contained: no resolver semantics change, no cross-packet effect. | medium (per-serializer) | only the 4 files that emit 1555/71 | Viable fallback if the catalog route stalls; still needs the same wire+body evidence and its own approval. |
| 6. Value-keyed remap applied twice (chain walk) | Rejected — this is the corruption path the guard exists for (`896→1716→1105→1147→1867→1777` from Task 11). | – | – | Reject. |

**Safest single option:** keep option 4 as the design, keep both gates OFF, and let the offline
admission catalog remain the enforcement point. The catalog already does this correctly without
touching resolver semantics: with a shared-wire set it reports `ActivePairs 0 / Rejected 2` even
when given activation permission (test line "admission catalog vetoes the shared-wire set even with
activation permission"). No production file was modified in this increment.

---

## 4. GAME_OPTION and GET_AVATAR — body evidence status

| Item | Verified from source | Evidence class | Still missing |
|---|---|---|---|
| RX `858 → 653` (`GAME_OPTION_GET_REQ` → `GetGameOption`) | 858 captured: `protocol_dump.tsv` `5A-03-80` len 3; `Info/20261109_044752_Agent.log` `Lobby opcode 858 ignored remain=1`; logical 653 = `Opcodes.cs:661`; dispatch `ClientConnection.cs:501-502` → `LobbyHandle.Handle_GetGameOption(this, b)` (`LobbyHandle.cs:168`), which reads **no** request body beyond `last` | wire CAPTURE_CONFIRMED (C→S); body: server side consumes 0 fields ⇒ consistent, but the client's produced body layout is only inferred from a 3-byte frame | one more capture from a different account/option set to confirm the 1-byte payload is constant, not contextual |
| TX `815 → 377` (`GAME_OPTION_GET_ACK`) | emitted unconditionally at `LobbyHandle.cs:193` via `GameOptionGetAck` (`GameOptionGetAck.cs:14` writes logical 815, `Opcodes.cs:737`); R187237 row `373: 377 = eServer_GAME_OPTION_GET_ACK`; wire 815 is claimed by `809: eServer_DISCONNECT_FROM_SERVER_ACK` | **NAME_MATCHED, zero captures** — 377 and 815 appear in no S→C capture, because RX 858 is currently dropped and the handler never runs | S→C capture of the ACK; client handler identity for 377 and for 815 |
| `GameOptionGetAck` **server** body | `GameOptionGetAck.cs:9-29`: 3 × `WriteField` (u16 length + bytes) → `Flag1`, `Flag2`, `_ = last` | SOURCE_VERIFIED (server producer only) | – |
| `GAME_OPTION_GET_ACK` **client** body | CSV row 373 signature `str16 str16 str16 b1×12` | **UNKNOWN — not usable as proof.** Re-measured instrument: the CSV payload column is a truncated field-prefix (2450 rows, 863 with any signature, token count distribution 1×514 / 2×183 / … / max 15). A 3-string + flag shape also cannot be reconciled with 12 `b1` without a reader | client packet reader for 377, or a length-verified S→C capture |
| TX `1555 → 71` (`GET_AVATAR_ACK`) | producers `GET_AVATAR_ACK.cs:15` (body = int result + `bodyNeed = 353` packed avatar + `last`) called from `ItemHandle` (login path, `PackedAckMap.cs:113/144/291`), `CoupleHandle.cs:231`; **and** `GET_AVATAR_FAIL_ACK.cs:10` writes the *same* logical 1555 with a *different* 4-byte body (`Write((int)result)`), from `ItemHandle.cs:41/233/257` | **NAME_MATCHED (csv:70)**; body of the success shape and the fail shape are both SOURCE_VERIFIED server-side, client expectation UNKNOWN | client handler for wire 71 — specifically whether one handler serves both the 353-byte and the 4-byte shapes (a single-key mapping cannot separate them) |
| `GET_AVATAR_FAIL_ACK` | shares logical 1555 ⇒ same target wire | evidence gap identical to the row above | proof of how the client distinguishes success from failure at 71 (result field vs separate wire) |
| RX `1800 → 1203` (`GET_AVATAR_REQ`) | captured `08-07-01-40` len 4, `Lobby opcode 1800 ignored remain=2`; dispatch `ClientConnection.cs:568-569` | CAPTURE_CONFIRMED | – |

Additional instrument warning recorded for future tasks: the in-source comment and debug string at
[LobbyHandle.cs:183-189](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Packet/LobbyHandle.cs#L183-L189)
label this ACK as "wire780". That is stale/wrong (780 is the client's own `LOG_OUT` number in
R187237; the server emits logical 815). It must not be used as evidence.

Per instruction, no CSV partial payload signature was promoted to client body proof anywhere above.

---

## 5. Evidence acquisition plan

### 5.1 Re-surveyed inside this workspace (what is available offline)

| Asset | Status | What it can prove | What it cannot prove |
|---|---|---|---|
| `csv/trgame_unpacked_opcode.csv` (2450 rows / 2450 distinct opcodes) | present | which **name** owns which wire number | body layout (column 3 is a truncated prefix, max 15 tokens, 514 single-token rows) |
| `bin/Logs/Agent/protocol_dump.tsv`, `opcodes_seen.tsv`, `intercept.txt` (52,467 B) | present | C→S wires 858/1004/1800/1761/2306/780 with lengths and hex; S→C lengths/flags for the legacy-verified subset | **no row for 71, 914, 1555, 441, 1183, 377, 815** ⇒ cannot confirm the colliding wires |
| Agent / Room / Community / LBS source + serializers | present | server-side producer, logical value, server body | client-side expectation |
| R187237 client install `D:\TalesRunner` (trgame.exe 29,736,296 B, dated 2026-10-29) | present | binary only | opcode table / reader without disassembly — not attempted; not permitted to fabricate |
| `bin/trgame.bat` → `C:\Program Files\Hof\Talesrunner\debug_trgame.exe` | **absent** | – | – |
| Packet captures (`*.pcap*`, `*.etl`, Network Monitor) | **none in workspace** (verified by find) | – | any S→C proof |
| `.pkg` archives, `Intro.dat` etc. | present | asset containers | no readable client opcode table found in prior increments |
| XIGNCODE | active (`xigncode.log` in client dir) | blocks live client-side inspection | – |

Conclusion: **nothing further in this workspace can upgrade a single NAME_MATCHED wire to
CAPTURE_CONFIRMED, and nothing can establish a client body layout.** That is a verified negative,
not an un-searched assumption.

### 5.2 External evidence required (precise asks)

1. **S→C capture with opcode + total length** for: `GET_AVATAR_ACK` on its R187237 wire (expect 71),
   `GET_AVATAR_FAIL` case on the same or a different wire, `GAME_OPTION_GET_ACK` (expect 377),
   and `Divination_CHECK_FREE_ASK` (expect 914). One login + one divination interaction + one
   options save on a reference R187237 server is enough. Needed per packet: full frame hex, or at
   minimum opcode + exact length + which account state produced it.
2. **Client packet reader / dispatcher for those wires** — either the disassembled handler that
   services wire 71 and 377 (field-by-field consumption, with the read offset for each field), or a
   source/SDK equivalent. This is the only artefact that can retire the "CSV prefix" limitation.
3. **Packet ↔ serializer ↔ handler linkage** — for the pair `1555→71` and `71→914`, confirmation of
   which client function handles which wire, so that the shared-wire question in case A can be
   closed by evidence instead of by inference.
4. **Divination request/response pair** on R187237 (wire 441 → response), to establish whether the
   logical-71 producer is ever reachable; today 441 is in no capture.
5. A **second GET_AVATAR shape discriminator** — data showing how the client tells
   `GET_AVATAR_ACK` (353-byte body) from `GET_AVATAR_FAIL_ACK` (4-byte body) when both share logical
   1555 in our table.

### 5.3 Split: obtainable from current source vs must be supplied

- Obtainable from source (already obtained, no further work needed): server logical values, all
  producer call sites, server-side body layouts, egress count, inner-vs-outer field census,
  chain-terminator property of 914, absence of any manifest TX pair targeting 1555.
- Must be supplied from outside (cannot be produced read-only here): items 1-5 of §5.2.
  Until then every mapping in §4 stays at NAME_MATCHED / UNKNOWN and nothing may be promoted to
  `BODY_VERIFIED` or `APPROVED_FOR_RUNTIME`.

---

## 6. Acceptance tests added (behaviour only; no gate opened)

New: [tools/tests/TxCollisionProof.cs](file:///D:/TRTH_SERVER_20261028-main/tools/tests/TxCollisionProof.cs)
+ [tools/run_tx_collision_proof.sh](file:///D:/TRTH_SERVER_20261028-main/tools/run_tx_collision_proof.sh)
— 32 checks, headless, offline, no login, no activation. Coverage: enum truth (1555, 71); manifest
rows and wire/logical uniqueness; chain-terminator proof for 914; Case A, Case B, Case C (guard
throw + message text) and Case C-designed (injective outputs 71 / 914 matching their own CSV rows);
ambiguous-key rejection; shared-target builds but the catalog vetoes (`ActivePairs 0 / Rejected 2`);
inner-namespace 71 excluded by scope (`ScopeExcludedCount 1`); production manifest empty (`Count 0`)
and default-OFF passthrough for 1555 / 71 / 914 plus RX 1800; producer-blind rewrite; no
`ApprovedRxEntries` / `ApprovedTxEntries` change. Existing suites re-run unchanged: 46 RX-boundary
checks and 30 descriptor-admission checks, all PASS.

Contract check performed as required: current resolver behaviour **matches** the designed contract
except for one documented divergence — the chain guard rejects a pair set that the single-pass
implementation would translate correctly. Reported here, **not** fixed in code (no semantics change,
no chain exception implemented).

---

## 7. Build results

```
MSBuild TR_SERVER.sln -t:Rebuild -p:Configuration=Release   → EXIT 0
  AgentServer -> bin\AgentServer.exe   1,616,384 B  2026-11-09 11:07
  RoomServer  -> bin\RoomServer.exe      764,928 B  2026-11-09 11:07
  TRServerSetup -> bin\TRServerSetup.exe            2026-11-09 11:07
Warnings only (CS0660/CS0661/CS0618/CS0649/CS0169/CS0414), all pre-existing, none in
AgentServer.Structuring.Opcode.
No source file under AgentServer/, RoomServer/ or LoadBalanceServer/ was modified in this increment;
the only new files are the test and its runner script.
```

---

## 8. Gate and approval state after the build (re-checked, not inherited)

| Control | Value | Location |
|---|---|---|
| `Conf.EnableRxTranslation` | `false` | [AgentServer/AgentServer/Conf.cs:210](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer/Conf.cs#L210) |
| `Conf.EnableTxTranslation` | `false` | [AgentServer/AgentServer/Conf.cs:219](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer/Conf.cs#L219) |
| `ApprovedRxEntries` | empty list | [R187237OpcodeTable.cs:768](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/R187237OpcodeTable.cs#L768) |
| `ApprovedTxEntries` | empty list | [R187237OpcodeTable.cs:773](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/R187237OpcodeTable.cs#L773) |
| `bin/settings.ini` | contains **no** `EnableRxTranslation` / `EnableTxTranslation` / `ClientProfileId` keys ⇒ `Form1.cs:646-649` `ContainsKey` false ⇒ gates forced false at load | [Form1.cs:646-653](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer/Form1.cs#L646-L653) |
| Runtime mapping active | none — `FromManifest(false)` yields `Count 0` for both resolvers (asserted by test) | – |
| Offline-only code | `MappingAdmissionCatalog`, `LoginPathRegister`, `ProtocolMappingDescriptor` have **zero references** outside `AgentServer.Structuring.Opcode` (grep of AgentServer/RoomServer/LoadBalanceServer) | – |
| `Opcodes.cs` values | unchanged (`:34 1200`, `:71 1203`, `:72 1555`, `:239 71`, `:661 653`, `:737 815` re-read post-build) | – |
| Anti-cheat / XIGNCODE | untouched | – |
| No login experiment run | confirmed — no server started in this increment | – |

---

## 9. Remaining Task 12 blockers

1. **B-01 (open, evidence)** — no capture for wire 71, 914, 1555, 377, 815, 441, 1183 ⇒ the two
   colliding pairs and GAME_OPTION TX stay NAME_MATCHED. Blocking activation, not design.
2. **B-04 (open)** — client body layouts for `GAME_OPTION_GET_ACK` and `GET_AVATAR_ACK` /
   `GET_AVATAR_FAIL_ACK` unproven; the CSV prefix column is formally disqualified as proof (§4).
3. **New, this increment — B-11 (chain-guard false positive under translate-once)**: the guard
   refuses the injective set `{1555→71, 71→914}` at profile construction, which today means
   connection-construction failure rather than mistranslation. Fix is designed (option 4), blocked
   on B-01/B-04 plus separate approval.
4. **New, this increment — B-12 (same logical, two shapes)**: `GET_AVATAR_ACK` (353-byte body) and
   `GET_AVATAR_FAIL_ACK` (4-byte body) share logical 1555, so any single-key mapping sends both to
   wire 71. A value-keyed resolver cannot express "same opcode, different body". Needs client
   handler evidence (§5.2 item 5).
5. **B-05..B-10 (unchanged from Task 11.6)** — Room→Agent envelope, Akka serializer, inner-namespace
   target tables, LBS relay producer, liveness chain, Community opaque payload, numeric-only
   diagnostic gates. Not touched by this increment; none can be closed read-only.

---

## 10. Recommended next step

Do **not** relax the chain guard and do **not** activate `1555→71` yet. The collision is now fully
characterised: it is a guard false-positive plus an evidence gap, and the evidence gap is the
binding constraint — expected wires are NAME_MATCHED only, and the case-A defect is latent
(divination is unreachable with RX OFF and wire 441 is uncaptured).

Recommended order:
1. Collect §5.2 items 1-3 (S→C capture for 71 / 914 / 377 with lengths + the client readers for
   wires 71 and 377). This is the only work that can change a status from NAME_MATCHED.
2. With that evidence in hand, bring the **option-4 narrowly scoped chain-guard exception** for
   approval as a separate change (per-entry flag, guard intact for all other sets, injectivity +
   single-pass + terminator assertions kept in the acceptance suite), then activate `1555→71` alone
   — never `71→914` until the divination pair is captured.
3. Keep RX `858→653` as the next admission candidate on its own merits (it is capture-confirmed on
   the C→S side and is the packet whose silence starts the 11 s self-logout), independent of the TX
   collision; the GAME_OPTION ACK stays UNKNOWN.
4. Only after 1-3: one supervised login experiment. Nothing in this increment authorises it.
