# Task 11.8 — B-01 RX Semantics Dossier

- **Status:** EVIDENCE DOSSIER (read-only). B-01 remains **CONFLICT**; no blocker status change.
- **Date:** 2026-11-09
- **Primary source:** `AgentServer/AgentServer.Network.Connection/ClientConnection.cs`
- **Mode:** STRICT READ-ONLY. No source, config, CSV, enum, DB, client, or runtime change.
- **Labels:** CONFIRMED / LIKELY / UNKNOWN / CONFLICT / HOLD.

This dossier separates **CURRENT SOURCE BEHAVIOR** from **PROPOSED DESIGN OPTIONS**. No resolver exists in current source, and no option below is approved.

---

## 1. CURRENT SOURCE BEHAVIOR (CONFIRMED)

### 1.1 Verified pipeline order

File: `AgentServer/AgentServer.Network.Connection/ClientConnection.cs`
Method: `HandleReceived(byte[] data)` begins at `:389`.

| Step | Line(s) | Exact code | Proves |
|---|---|---|---|
| Entry guard | `:391–394` | `if (!ServerStatus.isReady \|\| CurrentAccount == null \|\| CurrentAccount.isDisconnected) return;` | No packet is processed before an `Account` exists. `CurrentAccount` is created in the constructor at `:83`. |
| Reader | `:395` | `PacketReader packetReader = new PacketReader(data, 0);` | Frame offset 0 for Agent TCP. |
| Opcode variable | `:396` | `ushort num = 0;` | `num` is the decoded opcode variable. |
| Decrypt | `:399–402` | `if (CurrentAccount.isLogin) packetReader.Decrypt(CurrentAccount.EncryptKey, CurrentAccount.XorKey);` | Decryption happens **before** the opcode read. |
| Raw read | `:403` | `num = packetReader.ReadLEUInt16();` | First two decoded bytes are the opcode, little-endian. |
| Raw alias | `:404` | `ushort wire = num;` | `wire` is a copy of the same raw value. |
| RX diagnostic | `:405` | `ProtocolDump.Rx(wire, num, packetReader.Buffer, CurrentAccount.isLogin, IP);` | Dump receives both parameters, but they are equal. |
| Debug suppression | `:406–409` | `if (Conf.ProtocolDebug && wire != 322 && wire != 1254) Log.Warning(...)` | Numeric exclusion literals. |
| LOGIN_REQ hex | `:410–413` | `if (Conf.ProtocolDebug && (wire == 1 \|\| num == 1)) Log.Warning("LOGIN_REQ hex ...")` | Redundant equality. |
| Sanity | `:414–421` | `if (num >= 8192) { Log.Error(...); DDOS_Filter(IP, 2); CurrentAccount.isDisconnected = true; Disconnect(); return; }` | Reject domain is `< 8192` on the raw value. |
| Pre-login whitelist | `:422–426` | `if (!CurrentAccount.isLogin && num != (ushort)Opcodes.eServer_LOGIN_AUTH_REQ && ... ) { Log.Warning(...); return; }` | Numeric allow-list compares the raw value to **legacy enum** values. |
| Body tail | `:427` | `byte b = packetReader.Buffer.LastOrDefault();` | `b` is the last body byte, not the opcode. |
| Sequence | `:428–443` | `if (CurrentAccount.GotClientKey && CurrentAccount.isLogin) { ... SequenceNum ... }` | Sequence validation is independent of the opcode value. |
| Pre-switch | `:444–454` | `switch ((Opcodes)num) { case Opcodes.eServer_CLIENT_WEB_PAGE_URL_ACK: ... }` | A raw cast, one side-effect case. |
| Main dispatch | `:455–1783` | `switch ((Opcodes)num)` | Dispatch selects on the **raw** value cast to the legacy enum. |
| 690 branch | `:1545–1553` | `case Opcodes.eServer_ARCHIVES_GET_USERINFO_REQ: if (wire == 690) { CapybaraShopHandle.Handle_UserInfo(...); } else { Archives.Handle_GetUserInfo(...); }` | Nested numeric check inside a legacy case. |
| PAM fallback | `:1784–1788` | `default: if (PackedAckMap.TrySendEmptyAck(this, wire, packetReader, b)) break;` | PAM receives the raw `wire`. |
| LUH fallback | `:1789–1792` | `if (LobbyUnhandledHandle.TryHandle(this, num, packetReader, b)) break;` | LUH receives the raw `num` after PAM misses. |
| Unhandled diagnostic | `:1793–1797` | `Log.Warning("Unhandled opcode {0} ...", num, ...); ProtocolDump.Unhandled(wire, num, ...)` | Diagnostic only; both values equal. |
| Exception logs | `:1827, :1831` | `Log.Warning("HandleReceived exception opcode={0} ...", num, ex)` | `num` may still be `0` if the read threw. |

### 1.2 `wire` assignment audit (CONFIRMED)

Repository text search over the file for `\bwire\s*=` returns **exactly one assignment**:

- `:404  ushort wire = num;`

All other `wire` occurrences are reads: `:405, :406, :408, :410, :1546, :1785, :1796`. Therefore, inside one `HandleReceived` invocation, `wire == num` for the entire lifetime of the frame. There is no RX resolver or reassignment in current source.

### 1.3 Consumer table

| # | Consumer | Source location | Current variable | Current numeric domain | Intended future domain | Evidence | Unknowns |
|---:|---|---|---|---|---|---|---|
| 1 | Raw opcode read | `ClientConnection.cs:403` | `num` | `0..65535`, LE uint16 | `rawWire` (immutable) | `ReadLEUInt16()` | Whether every target client frame uses the same 2-byte offset (Community/LBS use different offsets). |
| 2 | Raw alias | `ClientConnection.cs:404` | `wire` | same as `num` | `rawWire` | `ushort wire = num` | None in current source. |
| 3 | RX dump | `ClientConnection.cs:405` | `wire`, `num` | equal | raw + logical (diagnostic) | `ProtocolDump.Rx(wire, num, ...)` | Dump cannot currently distinguish the two. |
| 4 | RX wire spam gate | `ClientConnection.cs:406–409` | `wire` | raw; excludes `322`, `1254` | raw | literal comparisons | Values are legacy-specific and may not match target. |
| 5 | LOGIN_REQ hex gate | `ClientConnection.cs:410–413` | `wire`, `num` | `1` | raw | redundant equality | None. |
| 6 | Sanity reject | `ClientConnection.cs:414–421` | `num` | `< 8192` | raw | `num >= 8192` | Target validity of all namespaces above 8191 is unproven. |
| 7 | Pre-login whitelist | `ClientConnection.cs:422–426` | `num` | legacy allow-list (includes `1129`) | logical (proposed) or raw | numeric `!=` against `Opcodes.*` | Target `1761` is absent (C-02); no target pre-login table exists. |
| 8 | Last body byte | `ClientConnection.cs:427` | `b` | `0..255` | body tail | `Buffer.LastOrDefault()` | Not an opcode; terminal-byte semantics are unproven per packet. |
| 9 | Sequence validation | `ClientConnection.cs:428–443` | `b`, `CurrentAccount.SequenceNum` | `0..255` | unchanged | sequence compare/update | Target sequence algorithm unproven outside inspected source. |
| 10 | Pre-switch side effect | `ClientConnection.cs:444–454` | `(Opcodes)num` | raw cast | logical (if changed) | one case (`CLIENT_WEB_PAGE_URL_ACK`) | None beyond ordering. |
| 11 | Main dispatch | `ClientConnection.cs:455–1783` | `(Opcodes)num` | raw cast | logical (proposed) | `switch ((Opcodes)num)` | No resolver exists. |
| 12 | `wire == 690` branch | `ClientConnection.cs:1545–1553` | `wire` | `690`, nested under case `1182` | disputed | `wire == num` | See §3; branch is constant-false. |
| 13 | PAM fallback | `ClientConnection.cs:1785` | `wire` | raw | defined PAM domain | `TrySendEmptyAck(this, wire, ...)` | Dictionary keys are legacy values (B-02). |
| 14 | LUH fallback | `ClientConnection.cs:1789` | `num` | raw | defined LUH domain | `TryHandle(this, num, ...)` | LUH cases mix enum and literal legacy values. |
| 15 | Unhandled log/dump | `ClientConnection.cs:1795–1796` | `num`, `wire` | raw, equal | raw + logical | diagnostic calls | Cannot prove handler selection. |
| 16 | Exception log | `ClientConnection.cs:1827, :1831` | `num` | raw or `0` | raw | log only | `num` may be `0` on early throw. |
| 17 | TX opcode read | `ClientConnection.cs:237` | `wireOp` | `packet[0] \| packet[1] << 8` | logical-at-write-time | `EncryptPacket` | TX path; not an RX consumer. |
| 18 | TX dump | `ClientConnection.cs:238` | `wireOp`, `wireOp` | equal | target/logical (diagnostic) | `ProtocolDump.Tx(wireOp, wireOp, ...)` | Equal arguments defeat remap detection. |

### 1.4 Reachability of the `wire == 690` branch (CONFIRMED constant-false)

- The enclosing case is `case Opcodes.eServer_ARCHIVES_GET_USERINFO_REQ:` at `:1545`.
- Legacy `eServer_ARCHIVES_GET_USERINFO_REQ = 1182` (`AgentServer/AgentServer.Structuring.Opcode/Opcodes.cs:525`).
- Dispatch is `switch ((Opcodes)num)` at `:455`; the case is entered only when `num == 1182`.
- `wire` is assigned once at `:404` as `wire = num` and never reassigned (§1.2).
- Therefore, inside the case, `wire == 1182`, and `wire == 690` is **always false**.
- Consequence: `CapybaraShopHandle.Handle_UserInfo` at `:1548` is unreachable through this branch. The `else` branch `Archives.Handle_GetUserInfo` at `:1552` always executes for the case.
- Confidence: **CONFIRMED** (source control flow).
- This is a source fact; it is **not** a statement about the target client's intended semantics.

### 1.5 What the evidence proves and does not prove

Proves:
- Current RX has one numeric value used for sanity, whitelist, dispatch, PAM, and LUH.
- No remapping is performed.
- The 690 branch cannot execute.
- The pre-login gate and dispatch are legacy-number based.

Does not prove:
- Which target-client value maps to which legacy handler.
- That target `690`, `1182`, or `988` has the semantics implied by the legacy enum names.
- Any body layout or direction for the conflicting values.
- That the sequence/terminal-byte algorithm is unchanged in R187237.

### 1.6 Required next evidence for B-01

1. Target outer `eServer` table with explicit direction and numeric width.
2. Proof of the target value(s) that the R187237 client actually sends for login, liveness, archives/user-info, and team-point gathering.
3. Owner-approved definition of `rawWire` vs `logicalOpcode` and of the PAM/LUH input domain.
4. A decision on the 690 branch (§3), separately recorded.

---

## 2. PROPOSED DESIGN OPTIONS (NOT APPROVED)

These are placements under consideration. They are **design options**, not current behavior. No option is selected. All require owner approval before implementation.

### 2.1 Comparison table

| Option | Placement | Required variables | Pre-login effect | Sequence effect | PAM/LUH effect | Diagnostic effect | Main risk | Unresolved evidence |
|---|---|---|---|---|---|---|---|---|
| **A** | Before sanity validation (`:413`) | `rawWire`, `logicalOpcode` | Resolver must work before authentication | None | Must define which value PAM/LUH receive | Must log both values | Operates on unvalidated input; pre-auth profile source unknown | Pre-auth profile carrier; malformed-value policy |
| **B** | After sanity, before whitelist (`:421–422`) | `rawWire`, `logicalOpcode` | Whitelist becomes logical; target pre-login values must map | None | Defined-domain inputs possible | Both values available | Changes pre-login gate semantics; may admit or drop frames differently | Target pre-login allow-list |
| **C** | After whitelist (`:426`) | `rawWire`, `logicalOpcode` | Preserves current raw pre-login behavior exactly | None | Defined-domain inputs possible | Both values available | Target pre-login opcodes absent from legacy whitelist are dropped before resolve (C-02/B-08) | Whether target client needs pre-login opcodes not in the legacy list |
| **D** | Before main dispatch (`:455`) | `rawWire`, `logicalOpcode` | Unchanged raw whitelist | Unchanged | PAM/LUH must be ordered relative to resolver | Both values available | Whitelist still raw; target-only pre-login values still dropped | Same as C |
| **E** | Separate inner-protocol dispatch (nine namespaces) | Per-namespace `innerRaw`, `innerLogical` | Outer pre-login unaffected | Unaffected | PAM/LUH are outer-only | Must log namespace + inner value | Nine contracts; read widths differ (Int16/Int32/byte) | B-04 target inner tables |
| **F** | Separate Room `eRoom` dispatch | Room-local `rawRoom`, `logicalRoom` | N/A (Room process) | N/A (Room process) | N/A | Must not reuse Agent dump semantics | Room↔Agent envelope and serializer unknown | B-03 `NetMsg.Room` contract; B-04 `eRoom` table |

### 2.2 Option A — before sanity

- **Advantages:** single earliest point; every later consumer can use `logicalOpcode`; sanity can optionally validate the logical value.
- **Risks:** the resolver runs on a value that has not passed the `< 8192` check; a malformed or hostile value reaches map lookup; the profile needed to choose a mapping may not exist before login; the sanity log would report a mapped value unless both are retained.
- **Required raw/logical variables:** immutable `rawWire` (from `:403`), separate `logicalOpcode`.
- **Pre-login behavior:** changed; resolver must handle pre-auth frames.
- **Sequence validation:** unchanged (independent of opcode).
- **PAM/LUH:** must be specified; passing `wire`/`num` unchanged would silently defeat the resolver.
- **Diagnostic correctness:** must log both; current dump cannot.
- **Unresolved evidence:** pre-auth profile source; malformed-value policy.

### 2.3 Option B — after sanity, before whitelist

- **Advantages:** sanity remains on the raw value; whitelist can be expressed in logical terms; one resolver point for both pre-login and post-login.
- **Risks:** changes the admission decision at `:422`; if a target value maps to a legacy pre-login opcode, behavior changes; if it does not, the frame is still dropped.
- **Required variables:** `rawWire`, `logicalOpcode`.
- **Pre-login behavior:** whitelist becomes logical; currently `1129` is listed and `1761` is not.
- **Sequence:** unchanged.
- **PAM/LUH:** can receive logical values if explicitly wired.
- **Diagnostics:** both values available.
- **Unresolved evidence:** target pre-login allow-list and direction.

### 2.4 Option C — after whitelist

- **Advantages:** preserves the current raw pre-login gate exactly; smallest change to admission behavior; mapping only affects post-login dispatch and fallbacks.
- **Risks:** target-client pre-login opcodes that are not in the legacy list are dropped before they can be mapped. This is the exact C-02/B-08 failure mode for `1761`.
- **Required variables:** `rawWire`, `logicalOpcode`.
- **Pre-login behavior:** unchanged raw legacy gate.
- **Sequence:** unchanged.
- **PAM/LUH:** defined-domain inputs possible.
- **Diagnostics:** both available.
- **Unresolved evidence:** whether target client depends on pre-login frames outside the legacy list.

### 2.5 Option D — before main dispatch

- **Advantages:** minimal delta from current behavior; sanity, whitelist, and sequence remain byte-for-byte as today; mapping cannot affect admission.
- **Risks:** does not fix pre-login target-only opcodes; two switch statements (`:444` and `:455`) must be kept consistent; PAM/LUH receive raw unless explicitly changed.
- **Required variables:** `rawWire`, `logicalOpcode`.
- **Pre-login behavior:** unchanged.
- **Sequence:** unchanged.
- **PAM/LUH:** must be explicitly re-plumbed; otherwise B-02 remains.
- **Diagnostics:** both available only if logged.
- **Unresolved evidence:** pre-login target needs; PAM/LUH domain definition.

### 2.6 Option E — separate inner-protocol dispatch

- **Advantages:** isolates the nine inner namespaces; outer `eServer` resolver stays small; each namespace can have its own table and width.
- **Risks:** nine independent resolvers; read widths already differ (`ReadLEInt16`, `ReadLEInt32`, `byte`); no target inner tables exist (B-04); a wrong width silently consumes body bytes.
- **Required variables:** per-namespace raw and logical inner values.
- **Pre-login behavior:** unaffected (inner protocols are post-login).
- **Sequence:** unaffected.
- **PAM/LUH:** outer-only; inner handlers do not use them.
- **Diagnostics:** must log namespace plus inner value; current `inner` field is a heuristic (`ProtocolDump.cs:75–78`).
- **Unresolved evidence:** B-04 target tables for all nine namespaces.

### 2.7 Option F — separate Room `eRoom` dispatch

- **Advantages:** Room is a separate process and transport boundary; it can own its own table without touching Agent outer RX.
- **Risks:** Room↔Agent envelope loses namespace/type identity when converted to `byte[]`; `RMProtocol`/`RM_Packet` come from compiled `NetMsg.dll`; no serializer binding was found.
- **Required variables:** Room-local raw and logical `eRoom` values.
- **Pre-login behavior:** N/A (Room process).
- **Sequence:** N/A.
- **PAM/LUH:** N/A.
- **Diagnostics:** must not reuse Agent `ProtocolDump` semantics.
- **Unresolved evidence:** B-03 envelope contract; B-04 `eRoom` table.

---

## 3. THE 690 BRANCH — FOUR SEPARATE QUESTIONS

| # | Question | Answer | Status |
|---:|---|---|---|
| 1 | What is the current source fact? | `case eServer_ARCHIVES_GET_USERINFO_REQ` (legacy `1182`) contains `if (wire == 690)`. Because `wire == num` and the case requires `num == 1182`, the condition is always false. `CapybaraShopHandle.Handle_UserInfo` is unreachable; `Archives.Handle_GetUserInfo` always runs. | **CONFIRMED** |
| 2 | Does `690` exist as a target wire? | Yes. R187237 CSV row `690` is `eServer_TEAM_POINT_GATHERING_RECV_PERSONAL_REWARD_REQ` (`csv/trgame_unpacked_opcode.csv:685`). This is a **different operation** from archives user info. | **CONFIRMED** (CSV) |
| 3 | Is the branch obsolete? | The branch is unreachable in current source. Whether it was ever correct requires history not present in this workspace. It is at minimum **inconsistent** with the target table, which assigns `690` to team-point gathering. | **LIKELY obsolete / UNKNOWN intent** |
| 4 | Should a future resolver preserve or replace it? | Not decided. A resolver that maps target `690` to legacy `1182` would route team-point gathering into the Archives handler, which the CSV names show is a different operation. The branch is evidence **against** numeric remapping, not a template for it. | **HOLD** |

Additional target mismatch discovered during this pass (recorded as **C-04** in the conflict dossier, not a blocker status change):

- Target CSV row `1182` = `eServer_PRIVATE_PUZZLE2_GET_MYINFO_REQ` (`csv/trgame_unpacked_opcode.csv:1173`), not `ARCHIVES_GET_USERINFO_REQ`.
- Target CSV row `988` = `eServer_ARCHIVES_GET_USERINFO_REQ` (`csv/trgame_unpacked_opcode.csv:981`), while legacy `988` = `eServer_STORAGE_ITEM_LIST_REQ` (`Opcodes.cs:446`).
- Target CSV row `2045` = `eServer_STANDBY_PURCHASE_DICISION_ADD_LIST_ACK` (`csv/trgame_unpacked_opcode.csv:2030`), while legacy `2045` = `eServer_RX_1912` (`Opcodes.cs:678`).

Therefore the existing case is misaligned for the target numbering in at least two directions, and the `690` inner test is not a usable compatibility mechanism.

---

## 4. SUMMARY

| Item | Result |
|---|---|
| `wire` assigned more than once? | No — only `ClientConnection.cs:404`. |
| Resolver present in current source? | No. |
| 690 branch reachable? | No — constant-false inside case `1182`. |
| B-01 status change? | None. Remains **CONFLICT**. |
| Design option selected? | None. All options are **HOLD** pending owner approval and target evidence. |
| New conflict recorded? | Yes — **C-04** (690/1182/988/2045 target-vs-legacy mismatch). |
| Implementation readiness effect? | None. This dossier improves evidence; it does not make the project implementation-ready. |

### Required next evidence (B-01)

1. Target `eServer` outer table with direction and width.
2. Target values and direction for login, liveness, archives/user-info, and team-point gathering.
3. Owner decision on resolver placement and on PAM/LUH input domain.
4. Owner decision on the 690 branch.
5. Explicit target pre-login allow-list.

No implementation authorization is requested or implied by this dossier.
