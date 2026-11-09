# Task 11.8 — B-10 Diagnostic Truth Table

- **Status:** EVIDENCE DOSSIER (read-only). B-10 remains **CONFIRMED (gap)**.
- **Date:** 2026-11-09
- **Actual source path:** `AgentServer/AgentServer.Network/ProtocolDump.cs`
- **Mode:** STRICT READ-ONLY. `ProtocolDump` was not modified.

---

## 1. Path correction (CONFIRMED)

Task 11.7 `Task11_7_Evidence_Index.md` E-024 and E-025 cite `AgentServer/AgentServer/Network/ProtocolDump.cs`. That path **does not exist** in the workspace. The file is:

`D:\TRTH_SERVER_20261028-main\AgentServer\AgentServer.Network\ProtocolDump.cs`

This is a **path/wording correction**, not a behavioral change.

---

## 2. Call sites (CONFIRMED)

Repository-wide search for `ProtocolDump.` in `.cs` files under `AgentServer/` returns exactly three call sites:

| # | Direction | Call site | Exact arguments |
|---:|---|---|---|
| 1 | RX | `AgentServer/AgentServer.Network.Connection/ClientConnection.cs:405` | `ProtocolDump.Rx(wire, num, packetReader.Buffer, CurrentAccount.isLogin, IP)` |
| 2 | TX | `AgentServer/AgentServer.Network.Connection/ClientConnection.cs:238` | `ProtocolDump.Tx(wireOp, wireOp, packet, CurrentAccount != null && CurrentAccount.isLogin)` |
| 3 | Unhandled | `AgentServer/AgentServer.Network.Connection/ClientConnection.cs:1796` | `ProtocolDump.Unhandled(wire, num, packetReader.Buffer, IP)` |

No other process calls `ProtocolDump`. Community has `CmIntercept` (`CommunityAgentServer/CommunityAgentServer.Network.C/ClientConnection.cs:158`; `:138`), LBS has no dump, Relay has `UdpIntercept` (`RelayServer/RelayServer.Network.Connection/ClientConnection.cs:75, :84, :91`). Those are different diagnostics and are outside B-10.

### 2.1 RX argument equality (CONFIRMED)

- `num = packetReader.ReadLEUInt16()` at `ClientConnection.cs:403`.
- `ushort wire = num` at `:404`; no reassignment (`:405, :406, :408, :410, :1546, :1785, :1796` are reads).
- Therefore `Rx(wire, num, ...)` receives **the same numeric value twice**.

### 2.2 TX argument equality (CONFIRMED)

- `EncryptPacket` reads `ushort wireOp = (ushort)(packet[0] | (packet[1] << 8));` at `ClientConnection.cs:237`.
- It then calls `ProtocolDump.Tx(wireOp, wireOp, packet, ...)` at `:238`.
- Therefore TX also receives **the same numeric value twice**, and the value is the opcode already written into the outbound packet (legacy write-time value), not a target/logical distinction.

### 2.3 Unhandled argument equality (CONFIRMED)

- `Unhandled(wire, num, ...)` at `:1796` is inside the `default:` branch after both PAM (`:1785`) and LUH (`:1789`) returned `false`.
- `wire == num`, so the unhandled dump also receives the same value twice.

---

## 3. Truth table

| Diagnostic path | Call site | First argument | Second argument | Current value domains | Gate | Hex limit | Can show remap today? | Evidence reliability |
|---|---|---|---|---|---|---|---|---|
| `Rx` | `ClientConnection.cs:405` | `wire` | `num` | both raw uint16, equal | `Conf.ProtocolDebug` (`ProtocolDump.cs:45`); `live = wire == 322 \|\| server == 699 \|\| server == 648` (`:49`); not the live-TX login suppression (`:52`, applies only to `S->C`) | live: 16 bytes (`:61–64`); verbose-flag file: `int.MaxValue` (`:65–68`); default: 256 bytes (`:69–72`) | **No** — `:80` compares `wire != server`, but both are equal | Raw opcode and frame arrival only; body truncated; not logical opcode |
| `Tx` | `ClientConnection.cs:238` | `wireOp` | `wireOp` | both equal; value read from outbound bytes 0–1 | `Conf.ProtocolDebug`; `live` gate on `wire/server`; live login non-unhandled TX is **dropped** (`:52–55`) | live: 16; verbose: unlimited; default: 256 | **No** — arguments are identical | Raw TX opcode as written; cannot prove target/client acceptance |
| `Unhandled` | `ClientConnection.cs:1796` | `wire` | `num` | both raw uint16, equal | `Conf.ProtocolDebug` (`:45`); reached only after PAM and LUH miss; `isLogin` is hard-coded `true` in `Unhandled` (`:30`) | same `live`/verbose/default rule | **No** — equal arguments | Proves no Agent switch case matched; cannot prove which case should have matched |

---

## 4. Gate and truncation detail

| Rule | Exact line(s) | Exact code / behavior | Effect |
|---|---|---|---|
| Master gate | `ProtocolDump.cs:45–48` | `if (!Conf.ProtocolDebug) return;` | No dump when `ProtocolDebug` is false. |
| `live` classification | `:49` | `bool live = wire == 322 \|\| server == 699 \|\| server == 648;` | Depends on numeric literals; not a namespace or direction test. |
| Live TX login suppression | `:52–55` | `if (live && isLogin && dir == "S->C" && !unhandled) return;` | A live login TX frame that uses one of the three literals is not written at all. |
| Hex limit — live | `:61–64` | `hexMax = 16;` | Only 16 body bytes are logged. |
| Hex limit — verbose | `:65–68` | `hexMax = int.MaxValue;` | Full body, only when `Logs\Agent\protocol_dump_verbose` exists (`:38–41`). |
| Hex limit — default | `:69–72` | `hexMax = 256;` | First 256 body bytes only. |
| Hex formatter | `:169–182` | `BitConverter.ToString(body, 0, n)`; appends `"..."` when truncated | Full `len` is logged separately (`:59`), but body content is truncated. |
| `inner` heuristic | `:74–78` | `inner = (ushort)(body[2] \| (body[3] << 8));` | This is **bytes 2–3 of the body**, not a proven inner opcode. It is also applied to TX frames. |
| Remap flag | `:80` | `string flag = unhandled ? "UNHANDLED" : (wire != server ? "remap" : "");` | Structurally dead: every call site passes equal values. |
| Seen-wire dedupe | `:121` | `if (SeenWires.Add(wire))` | Deduplicated on `wire` only; an RX and TX of the same number collapse to the first observation. |
| Name lookup | `:151–167` | `NameOf(wire, server)`; special-case `1077` | Uses `tools\trgame_client_opcodes.tsv`, not `csv/trgame_unpacked_opcode.csv`. |
| Phase label | `:79` | `string phase = isLogin ? "login" : "prelogin";` | `Unhandled` forces `isLogin: true` at `:30`, so pre-login unhandled frames are mislabeled `login`. |

---

## 5. Dead remap-flag proof (CONFIRMED)

`ProtocolDump.cs:80` computes:

`flag = unhandled ? "UNHANDLED" : (wire != server ? "remap" : "")`

Every call site supplies:

- `Rx(wire, num, ...)` where `wire = num` (`ClientConnection.cs:404`).
- `Tx(wireOp, wireOp, ...)` (`ClientConnection.cs:238`).
- `Unhandled(wire, num, ...)` where `wire = num` (`ClientConnection.cs:404`).

Therefore `wire != server` is always false, and the `remap` flag can never be emitted today. The column `flag` in `protocol_dump.tsv` and `opcodes_seen.tsv` cannot prove remapping. This matches Task 11.7 and is retained.

---

## 6. Capability classification

| Capability | Verdict | Reasoning |
|---|---|---|
| Can prove packet arrival | **PARTIAL / YES (conditional)** | RX writes at `:405` after decrypt and a successful 2-byte read, but before sanity (`:414`), whitelist (`:422`), and sequence checks (`:428`). It proves the frame reached `HandleReceived` and decoded an opcode, not that the server accepted it. TX writes at `:238` when `SendAsync` is called. Files are written only when `Conf.ProtocolDebug` is true and the log directory is writable. |
| Can prove numeric opcode | **YES** | The raw uint16 is logged as `wire` and `server`. |
| Can prove handler selection | **NO (partial exception)** | Only the `Unhandled` path proves a **miss** (no switch case, PAM miss, LUH miss). A normal RX line does not record which `case` matched. |
| Can prove body layout | **NO** | Hex is truncated to 16 or 256 bytes by default; `inner` is a 2-byte heuristic; no field decoding. |
| Can prove actual remapping | **NO** | The `remap` flag is structurally dead (§5). Both arguments are always equal. |
| Can prove complete payload | **NO** | `len` records the full length, but hex is truncated unless the verbose flag file exists. |
| Can distinguish raw wire from logical opcode | **NO** | No logical value exists in current source; both parameters are the same raw value. |
| Can prove client parsed or accepted a packet | **NO** | TX logging happens before transmission; no acknowledgement correlation. |
| Can prove encryption/decryption correctness | **NO** | Dump occurs after decrypt (RX) and before encrypt (TX); it does not validate either operation end-to-end. |

---

## 7. Consequences for B-10

1. A `protocol_dump.tsv` RX line proves the raw number the server decoded, not the operation the client intended.
2. The `remap` column is unusable as evidence of any resolver.
3. The `inner` column cannot be used as an inner-opcode table without independent proof of body bytes 2–3.
4. `Unhandled` is the only handler-selection signal, and it proves a miss only.
5. Live-body evidence is capped at 16 bytes unless `Logs\Agent\protocol_dump_verbose` exists; this can hide body fields required by B-05.

### Required next evidence (B-10)

1. A diagnostic design (not implemented here) that records raw and logical values separately, or an owner decision that no such split is needed.
2. A non-dead remap indicator, or removal of the `remap` claim from evidence use.
3. Confirmation of whether bytes 2–3 are an inner opcode for any namespace (B-04).
4. Body capture sufficient for B-05, with explicit truncation policy.

No diagnostic code was changed. B-10 remains **CONFIRMED (gap)** and **HOLD**.
