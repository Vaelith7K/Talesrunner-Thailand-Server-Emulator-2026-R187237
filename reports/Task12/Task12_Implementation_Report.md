# Task 12 — Implementation Report (Increment 1: RX + Increment 2: TX Translation Infrastructure)

- **Task:** 12-A — Implementation Preparation + gated RX resolver infrastructure
- **Project:** TalesRunner R187237 Server Compatibility
- **Workspace:** `D:\TRTH_SERVER_20261028-main`
- **Baseline:** Task 11.7 Final Architecture Baseline / ADR-1…12; Task 12-A Design Plan (Qoder export `md/15555.md`)
- **Date:** 2026-11-09
- **Authorization:** User approved Task 12 development in writing (this session). Explicitly **not** approval to skip verification or run a premature login experiment.
- **Mode:** Source edits within Task 12 scope. Strategy A preserved (one client version R187237 per instance). No architecture change. No fabricated evidence.

---

## 0. Status summary

| Item | Result |
|---|---|
| AgentServer Rebuild (Release) | **PASS — EXIT 0, 0 errors** (`bin/AgentServer.exe` rebuilt 2026-11-09 10:29:44, after Increment 4 sources) |
| Headless acceptance cases | **46 / 46 PASS** (`tools/run_rx_acceptance.sh`) + **30 / 30 PASS** (`tools/run_descriptor_acceptance.sh`, Increment 4) |
| Runtime behavior change with default config | **NONE** (RX gate OFF, TX gate OFF, 0 approved mappings) |
| Runtime-approved mappings (RX + TX) | **0** (unchanged) |
| Mappings above NAME_MATCHED | **0** (unchanged) |
| Enum `Opcodes.cs` values | **UNCHANGED** (no "just change the enum") |
| Anti-cheat | **UNTOUCHED** |

This increment implements the **infrastructure** of Task 12-A steps 1–6 for both RX (Increment 1) and TX (Increment 2). It does **not** activate any reshuffled mapping. Activation remains gated on the body/route evidence registered in §4.

> **Follow-up increments (same Task 12):** Increment 3 evidence closure — [`Task12_Increment3_Report.md`](Task12_Increment3_Report.md); Increment 4 login register + descriptor-based admission + TX collision design — [`Task12_Increment4_Report.md`](Task12_Increment4_Report.md). Increment 4 added `ProtocolEvidence.cs`, `ProtocolMappingDescriptor.cs`, `MappingAdmissionCatalog.cs`, `LoginPathRegister.cs` (all inert, no runtime consumer) and kept every gate in this table unchanged.

---

## 1. Recovered plan executed

Task 12-A Design Plan (export `md/15555.md:83998–84030`), mapped to delivered artifacts:

| Plan step | Deliverable | Evidence class |
|---|---|---|
| 1. Manifest + permanent counting units | `R187237OpcodeTable.cs` (735 name pairs) + `tools/gen_r187237_opcode_table.js` | SOURCE-VERIFIED (derived from CSV ∩ enum) |
| 2. Immutable profile before listener/greeting | `ProtocolProfile.cs`; loaded in `Form1.cs:Boot()` before listener | ARCHITECTURAL DECISION implemented |
| 3. Profile bound to connection, not Account | `ClientConnection.Profile` get-only, set at construction | SOURCE-VERIFIED |
| 4. Separate RX/TX contracts | RX-01 resolver `OpcodeRxResolver.cs`; TX unchanged this increment | ARCHITECTURAL DECISION (RX only) |
| 5. Failure policy | translate-once, unknown→raw, chain guard, ambiguity guard | SOURCE-VERIFIED + acceptance tests |
| 6. Acceptance cases (offline) | `tools/tests/RxResolverAcceptance.cs` (23 cases) | OFFLINE_TESTED (resolver logic only) |

---

## 2. Files changed / created (reason + impact)

### Created
| File | Reason | Impact |
|---|---|---|
| `AgentServer/AgentServer.Structuring.Opcode/R187237OpcodeTable.cs` | Name-keyed manifest from `csv/trgame_unpacked_opcode.csv` ∩ `Opcodes.cs` | Data only; `ApprovedRxEntries` empty → no runtime effect |
| `AgentServer/AgentServer.Structuring.Opcode/OpcodeRxResolver.cs` | Translate-once RX resolver with failure policy | Active map empty by default → no-op |
| `AgentServer/AgentServer.Structuring.Opcode/ProtocolProfile.cs` | Immutable per-connection profile snapshot (ADR-7/8) | Conservative default = legacy behavior |
| `tools/gen_r187237_opcode_table.js` | Reproducible manifest generator | Build-time optional; not invoked by server |
| `tools/tests/RxResolverAcceptance.cs` | Headless acceptance cases | Not in server build |
| `tools/run_rx_acceptance.sh` | Compile + run acceptance cases | Dev tooling |

### Modified
| File | Change | Reason | Impact when gate OFF |
|---|---|---|---|
| `AgentServer/AgentServer/Conf.cs` | Added `ClientProfileId="R187237"`, `EnableRxTranslation=false` | Config-selected profile + activation gate | None (defaults conservative) |
| `AgentServer/AgentServer/Form1.cs` (`Boot()`) | Parse optional `ClientProfileId` / `EnableRxTranslation` before listener | Profile available before first dispatch (ADR-7) | None (keys optional) |
| `AgentServer/AgentServer.Network.Connection/ClientConnection.cs` | `Profile` property + construction snapshot; RX-01 `num = Profile.Rx.Resolve(wire)`; sanity on raw `wire` | Translate raw→logical once before dispatch; `wire` stays raw for dump/fallback | `Resolve(wire)==wire` → identical to legacy |
| `AgentServer/AgentServer.csproj` | Register 3 new Compile items | Include subsystem in build | None |

**RX-01 hook detail:** `wire` retains the immutable raw value (diagnostics, sanity `wire >= 8192`, PAM fallback). `num` becomes the logical dispatch key. With the gate OFF, `num == wire`, so the whitelist, both `switch ((Opcodes)num)` blocks, and fallback behave exactly as before. `ProtocolDump.Rx(wire, num, …)` now records raw vs logical and marks `remap` when they differ.

---

## 2b. Increment 2 — gated TX egress infrastructure (TX-01)

Motivated by §4.1: both login ACKs emit **logical** opcodes (GET_AVATAR_ACK 1555, GAME_OPTION_GET_ACK 815) that R187237 reads as wire **71 / 377**. RX alone cannot complete login, so the TX egress resolver is a required dependency. Implemented as gated infrastructure mirroring RX — **default OFF, 0 approvals, no runtime change**.

### Created
| File | Reason | Impact when gate OFF |
|---|---|---|
| `AgentServer/AgentServer.Structuring.Opcode/OpcodeTxResolver.cs` | Translate-once logical→wire resolver; ambiguity + chain guards; unknown→logical passthrough | Active map empty → `Resolve(x)==x` |

### Modified
| File | Change | Reason | Impact when gate OFF |
|---|---|---|---|
| `R187237OpcodeTable.cs` | Added empty `ApprovedTxEntries` (logical→raw) | Gated TX approval list | Empty → no-op |
| `tools/gen_r187237_opcode_table.js` | Emit `ApprovedTxEntries` on regenerate | Keep manifest reproducible | Build-time only |
| `ProtocolProfile.cs` | Added immutable `Tx`; `Create(id, rxEnabled, txEnabled)`; `Disabled` carries both | Per-connection TX snapshot (ADR-7/8) | Conservative default |
| `Conf.cs` | Added `EnableTxTranslation=false` | TX activation gate | None |
| `Form1.cs` (`Boot()`) | Parse optional `EnableTxTranslation`; log it | Gate loaded before listener | None (key optional) |
| `ClientConnection.cs` | `Create(...)` 3-arg; TX hook in `EncryptPacket` | Translate logical→wire once at egress | `Resolve==input` → no copy, byte-identical |
| `AgentServer.csproj` | Register `OpcodeTxResolver.cs` | Include in build | None |
| `tools/tests/RxResolverAcceptance.cs` | +16 TX cases (incl. copy-before-mutate) | Offline verification | Not in server build |
| `tools/run_rx_acceptance.sh` | Compile 4 subsystem files | Run RX+TX cases | Dev tooling |

**TX-01 hook detail (`EncryptPacket`, copy-before-mutate — TX-05 / ADR-6):**
```
ushort logicalOp = packet[0] | (packet[1] << 8);   // value written by ns.WriteOP
ushort wireOp    = Profile.Tx.Resolve(logicalOp);  // OFF => wireOp == logicalOp
if (wireOp != logicalOp) {                         // only when a mapping is approved
    byte[] copy = new byte[packet.Length];         // NEVER mutate caller buffer
    Buffer.BlockCopy(packet, 0, copy, 0, packet.Length);
    copy[0] = (byte)(wireOp & 0xFF);
    copy[1] = (byte)((wireOp >> 8) & 0xFF);
    packet = copy;
}
ProtocolDump.Tx(logicalOp, wireOp, packet, ...);   // flags "remap" when they differ
```
**Why copy-before-mutate is mandatory (SOURCE-VERIFIED):** `SendAsync(NetPacket)` calls `packet.ToArray()` → `PacketWriter.ToArray()` → `MemoryStream.ToArray()`, which returns a fresh copy (safe). But `SendAsync(byte[])` passes the **caller's** array straight into `EncryptPacket`, and the **non-encrypt** path (`CurrentAccount.bLogin==false` or no key) keeps that original reference — `Encrypt.EncryptServerPayload` only returns a new array on the encrypt path (`LocalCommons.Cryptography/Encrypt.cs:31–41`). Rewriting bytes [0..1] in place would corrupt a shared/reused caller buffer. The hook therefore rewrites a private copy only when a translation actually occurs. With the gate OFF no copy is made and the frame is byte-identical to legacy.

**Scope boundary:** this resolver covers the **Agent outer eServer egress** only (TX-01). Community/LBS/Room TX boundaries and inner-namespace writes are **not** covered (B-04/B-03 remain blocked). The opcode rewrite changes only the 2-byte outer opcode; serializer **bodies** are untouched — the GAME_OPTION_GET_ACK flag-count question (§4.1) is a separate body gate that activation must still resolve.

---

## 3. Evidence-derived census (manifest)

Computed from existing evidence files only (no fabrication):

| Metric | Value |
|---|---:|
| Enum members (`Opcodes.cs`) | 757 |
| CSV rows (`trgame_unpacked_opcode.csv`) | 2450 |
| Names in BOTH (manifest `All`) | **735** |
| Identity (raw == logical) | **101** |
| Reshuffled (raw != logical) | **634** |
| Enum-only (no CSV row) | 22 |
| CSV-only (no enum member) | 1715 |
| Numeric collisions (R187237 wire == logical of a *different* name) | **202** |

The 202 collisions are the structural reason the enum must **not** be edited and the resolver must translate **before** the dispatch switch (ADR confirms). Capture-confirmed login pairs verified in the manifest: `1800→1203` GET_AVATAR_REQ, `1761→1129` LIVE_MSG, `217→716` GET_SERVER_TIME_REQ, `780→1764` LOG_OUT_REQ, `1004→429` GAME_OPTION_SET_REQ.

---

## 4. Activation blocker register (precise evidence required)

The gate (`EnableRxTranslation`) and `ApprovedRxEntries` are intentionally empty. To activate a login-path mapping, each operation must pass the body/route gates. The following are **specific, evidence-backed blockers**, not generic waits:

| Operation | Raw→Logical | Blocker | Exact evidence needed to activate |
|---|---|---|---|
| GET_AVATAR_REQ | 1800→1203 | **RX body VERIFIED safe**; TX ACK 1555→71 pending | RX reader confirmed (§4.1). Activation still requires the TX ACK increment (logical 1555 → wire 71) so the client receives a recognizable GET_AVATAR_ACK |
| GAME_OPTION_GET_REQ | 858→653 (`eServer_GetGameOption`) | **RX body VERIFIED ignored**; TX ACK 815→377 + flag-count question | RX handler takes no reader (§4.1). TX ACK needs 815→377; CSV GET_ACK body shows 12×b1 flags vs server writes 2 (§4.1) — body layout must be adjudicated before activation |
| GAME_OPTION_SET_REQ | 1004→429 | B-05 body | 734-byte body layout proof (memory: block1=145, block2=563 byte-verified, 3rd block forced to 9); handler currently never invoked |
| LIVE_MSG | 1761→1129 | C-02 conflict | Adjudicate numeric 1129 (legacy LIVE_MSG) vs CSV 1761; confirm 3-byte body refreshes `LastPingTime`; pre-login whitelist path |
| UDP_STATISTICS_NOTIFY | 2306→? | C-01 conflict | Resolve symbol-at-2306 vs functional-handler-at-2045; direction proof; no functional reader/writer exists today |
| Inner namespaces (9) | — | B-04 | Per-namespace R187237 target wire tables (absent from CSV); resolver explicitly does NOT cover inner reads |
| Room eRoom / wrap | 970/1211 | B-03 + H-02 | R187237 wrap wire (970 collides with QUEST_REMOVE_REQ); Room↔Agent envelope/serializer contract (compiled NetMsg.dll) |
| TX egress translation | — | B-05/B-06 | Per-boundary TX design (Agent/Community/LBS); not implemented this increment |

**Rule preserved:** receiving a name match does not approve activation; a capture without the exact client build is supporting evidence only; two views of one server log are not independent corroboration (Task 11.10 gate rules).

### 4.1 Verified body / TX findings (read-only this increment)

Source-verified against the current tree (citations below). These advance the activation evidence but **do not** activate anything.

**GET_AVATAR_REQ — RX body safe (SOURCE-VERIFIED):**
- Reader: `ItemHandle.Handle_GetCurrentAvatarInfo` reads exactly one defensive boolean: `bool bRequestNickName = reader.Remaining > 0 && reader.ReadBoolean();` (`AgentServer/AgentServer.Packet/ItemHandle.cs:23`). No fixed-width reads → tolerant of the 4-byte R187237 body (opcode2 + bool1 + sequence1). RX translation 1800→1203 will not desynchronize the reader.
- ACK emitted: `GET_AVATAR_ACK` writes `Opcodes.eServer_GET_AVATAR_ACK` = **1555** (`AgentServer/AgentServer.Packet.Send/GET_AVATAR_ACK.cs:15`; `Opcodes.cs:72`). R187237 wire for that name = **71** (`csv/trgame_unpacked_opcode.csv:70`, body `b4`). → **TX dependency: 1555→71** before the client can recognize the ACK.

**GAME_OPTION_GET_REQ — RX body ignored (SOURCE-VERIFIED):**
- Handler: `LobbyHandle.Handle_GetGameOption(ClientConnection Client, byte last)` takes **no PacketReader** — it never reads the REQ body; it loads `GameOptionPayloadStore.Load` and sends `GameOptionGetAck` (`AgentServer/AgentServer.Packet/LobbyHandle.cs:168–192`). RX translation 858→653 is body-safe.
- ACK emitted: `GameOptionGetAck` writes `Opcodes.eServer_GAME_OPTION_GET_ACK` = **815** (`AgentServer/AgentServer.Packet.Send/GameOptionGetAck.cs:14`; `Opcodes.cs:737`). R187237 wire = **377** (`csv/trgame_unpacked_opcode.csv:373`). → **TX dependency: 815→377**.
- **Body-layout question (UNKNOWN, must adjudicate before activation):** CSV GET_ACK body = `str16 str16 str16` + **12×b1**; server `GameOptionGetAck` writes 3 length-prefixed fields (`WriteField`) + **2** flags (`payload.Flag1`, `payload.Flag2`) (`GameOptionGetAck.cs:14–19`). The 3 `str16` fields align with `WriteField`; the flag count (12 vs 2) does **not**. This is a serializer/body gate, not an opcode gate — recorded, not guessed.
- **Stale-comment trap (CONFIRMED):** `LobbyHandle.cs:183–188` comment/log claims "Packed GET_ACK (wire 780)". The serializer actually writes logical **815** (wire 780 is `LOG_OUT_REQ` in R187237). The comment is historical R186632 packing residue and must not be used as activation evidence.

**Consequence for the Roadmap:** the two smallest login operations are RX-body-safe but **cannot complete login on RX alone** — both need the TX egress increment (TX-01 Agent boundary) to rewrite the ACK opcode, and GAME_OPTION_GET_ACK additionally needs the flag-count body question resolved. TX is therefore a **required dependency**, confirming §6 step 3 is not optional.

---

## 5. Verification performed

1. `MSBuild AgentServer.csproj /t:Rebuild /p:Configuration=Release` → **EXIT 0, 0 errors** (pre-existing warnings only); `bin/AgentServer.exe` rebuilt 2026-11-09 05:26:11.
2. `tools/run_rx_acceptance.sh` → **39/39 PASS** (23 RX + 16 TX), including: disabled passthrough (RX+TX), translate-once, unknown passthrough, identity skip, chain guard, ambiguity guard, manifest census (735/101/634), 0 approvals (RX+TX), capture-confirmed RX pairs, TX ACK pairs (1555→71, 815→377), profile snapshot immutability, and **copy-before-mutate** (shared buffer left intact, translated copy carries wire opcode + unchanged body).
3. Default-config behavior equivalence: `OpcodeRxResolver.FromManifest(false).Resolve(x)==x`, `OpcodeTxResolver.FromManifest(false).Resolve(x)==x`, and both `FromManifest(true).Count==0` (no approvals) → runtime unchanged on RX and TX.

**Not performed (per authorization):** live R187237 login experiment. That is the end goal after dependencies are ready and mappings are approved.

---

## 6. Next steps (Roadmap continuation)

1. **TX egress infrastructure — DELIVERED (Increment 2, gated OFF).** `OpcodeTxResolver` + copy-before-mutate hook at `EncryptPacket` (TX-01) are in place and verified. The remaining work is **activation**, not infrastructure: approve specific logical→wire pairs in `ApprovedTxEntries` and set `EnableTxTranslation=true`. **Gated decision — requires user approval; do not activate unilaterally.**
2. **Resolve the GAME_OPTION_GET_ACK body flag-count question** (CSV 12×b1 vs server 2 flags, §4.1) and C-02 (LIVE_MSG 1761) / the GAME_OPTION_GET chain (858/377) — these directly cause the observed 11s self-logout (capture `bin/Logs/Agent/Info/20261109_044752_Agent.log`). The TX opcode rewrite alone does not fix a body-layout mismatch.
3. **Activate the first evidence-complete login operation** only after its RX body **and** TX ACK (opcode + body) gates pass. Smallest candidate GET_AVATAR_REQ (RX 1800→1203 verified safe; TX ACK 1555→71). Add the RX pair to `ApprovedRxEntries` + the TX pair to `ApprovedTxEntries`, set both gates true, rebuild, capture. **Activation is an explicit user decision.**
4. **Inner-namespace (B-04) and Room envelope (B-03)** remain blocked on target tables / compiled contract; flag precisely, do not guess.
5. **Build full solution + R187237 login test** only after the login-path dependencies above are approved.

---

## 7. Constraints honored

- Strategy A single-version; no multi-version architecture.
- Enum values unchanged; RX/TX translation-first.
- No opcode guessed from CSV/name alone (manifest is NAME_MATCHED; activation list empty).
- Anti-cheat untouched.
- Task 7–11 evidence and conclusions preserved; no blocker downgraded.
- No fabricated data: manifest derived strictly from `csv/trgame_unpacked_opcode.csv` ∩ `Opcodes.cs`.