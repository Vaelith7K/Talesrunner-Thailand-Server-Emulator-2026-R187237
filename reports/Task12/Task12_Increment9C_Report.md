# Task 12 — Increment 9C: Namespace Registry & Width/Domain Admission Validation

**Delivered:** 2026-11-10. Implementation commit `c87c0c31959f8968da83e9bdb8b7adcddb981ec1`, test-strengthening commit `b1a35b9`, and this report in the commit after that (hash in the hand-back message).
**Scope actually implemented:** DG-01 first half (validated namespace registry) and DG-04 (protocol width/domain validation at admission time), both on the **offline admission path only**.
**This is NOT a mapping activation increment.** `EnableRxTranslation=false`, `EnableTxTranslation=false`, `ApprovedRxEntries` empty, `ApprovedTxEntries` empty. No active mappings. No login, client or server runtime test was run. No database access. **Task 12 is not complete** — see section 13.

---

## 1. Baseline and safety gate (Part 0)

| Check | Result |
|---|---|
| HEAD contained `2fd03a189f4442996df8feb48d94fe2696db3731` | yes (`git merge-base --is-ancestor`) |
| HEAD contained `d7cebda0537f7ca4e017963c9603d8b6c0b2b253` | yes |
| HEAD contained `004333998576d73a3fb135b965165b79259e68a6` | yes (was HEAD at start) |
| Working tree at start | clean |
| `Conf.EnableRxTranslation` | `false` — [AgentServer/AgentServer/Conf.cs:210](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer/Conf.cs#L210) |
| `Conf.EnableTxTranslation` | `false` — [Conf.cs:219](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer/Conf.cs#L219) |
| `R187237OpcodeTable.ApprovedRxEntries` | empty list — [R187237OpcodeTable.cs:768](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/R187237OpcodeTable.cs#L768) |
| `R187237OpcodeTable.ApprovedTxEntries` | empty list — [R187237OpcodeTable.cs:773](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/R187237OpcodeTable.cs#L773) |
| Active mappings | 0 |
| Manifest rows | 735 |

Gate values and approval counts were **re-measured inside the 9C suite**, not inherited from the previous report: the first three PASS lines of section 8 are `gates still default OFF`, `both approval lists still empty`, `manifest still 735 rows`.

No constraint from the spec was violated: no `Opcodes.cs` / `RoomOpcodes` / internal protocol enum value changed, no Anti-Cheat/XIGNCODE change, neither resolver's resolve semantics touched, no payload-position or `AuthorProcess`/`EmitProcess` fields added, DG-03 catalog/resolver candidate-set work not implemented.

---

## 2. DG-01 — the validated namespace registry

### 2.1 What changed structurally

Before this increment a namespace was a free-form string. The scope test in the catalog was
`d.Namespace == @namespace` ([MappingAdmissionCatalog.cs](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/MappingAdmissionCatalog.cs)), so any plausible-looking but never-declared string silently invented a new scope, and "different namespace" could not be told apart from "typo".

`ProtocolNamespaceRegistry` replaces that with a **declared identity**:

- [ProtocolNamespaceRegistry.cs](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/ProtocolNamespaceRegistry.cs) — `ProtocolTransport` enum (`ClientWire`, `WrappedPayloadSelector`, `InterServerEnvelope`, `CompiledActorSelector`, `Unknown`), `ProtocolNamespaceEntry` (16 fields, all facts), 11 rows, and the public API `All`, `Count`, `TryResolve` (:232), `ResolveOrThrow` (:238), `SameScope` (:253), `IsRegistered` (:260), `Outer` (:269), `UNKNOWN`.
- The static constructor ([ProtocolNamespaceRegistry.cs:201](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/ProtocolNamespaceRegistry.cs#L201)) **fails closed** — it throws on a duplicate identity, on a row without an evidence reference, and on one alias string bound to two identities.
- [ProtocolDomainValidator.cs](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/ProtocolDomainValidator.cs) — the DG-04 layer (section 5).
- [MappingAdmissionCatalog.cs:107](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/MappingAdmissionCatalog.cs#L107) resolves the scope through the registry; [:115](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/MappingAdmissionCatalog.cs#L115) resolves every descriptor namespace; [:135](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/MappingAdmissionCatalog.cs#L135) `NamespaceMatches` compares **identities**, not strings; [:183](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/MappingAdmissionCatalog.cs#L183) integrity layer 1 (DG-01) and [:191](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/MappingAdmissionCatalog.cs#L191) integrity layer 2 (DG-04) run **in front of** the untouched evidence rules.

Required behaviours, and where each is proven:

| Requirement | Implementation | Proof |
|---|---|---|
| An unknown namespace produces an explicit validation error, never an implicit scope | `TryResolve` returns false → named error in `ValidationErrors`; `Validate()` rejects the whole scope (:183) | `resolving an unknown namespace throws an explicit validation error`, `an unregistered scope string is reported as unregistered instead of becoming a scope`, `the unregistered scope produces a NAMED validation error`, `the unregistered scope admits nothing` |
| Namespace equality uses a stable registered identity, not arbitrary string equality | `ProtocolNamespaceEntry.Matches` + `SameScope` on `Id` | `alias "Opcodes" and alias "OuterGameProtocol" are one scope`, `RoomOpcodes and eRoom are one scope`, `outer and Room surfaces are different scopes`, `two identical UNREGISTERED strings are not a scope (identity, not string equality)` |
| One registry, not two independently maintained ones | `tools/namespace_registry.js` parses the C# rows (:22 `REGISTRY_REL`, :124 `parse()`), verifies them against the real declarations (`--check`, :358) and emits the digest the C# suite cross-checks | `compiled registry and offline tool agree on every field`, `the offline digest holds exactly the 11 compiled rows`, `the offline tool reads the same outer alias the catalog resolves` |
| Ownership not inferred from a namespace string | `OwningProcess` is taken from the process tree that declares the enum and the evidence ref names the read/write site; where source does not establish it the field is `UNKNOWN` (row 6) | `every registry row carries a source evidence reference` + section 3 |
| No payload-position / authorship fields | not added — the entry has 16 fields, none positional, none authorship-related | registry file inspection; `check()` in the JS asserts the field list it parses |

### 2.2 The registry table (11 rows)

Reproduced from [reports/Task12/evidence/namespace_registry_digest.tsv](file:///D:/TRTH_SERVER_20261028-main/reports/Task12/evidence/namespace_registry_digest.tsv), which is emitted from the C# rows and byte-compared against them by the 9C suite. `ceiling` is the exclusive client-wire ceiling (`-1` = not proven for that surface), `write_max` the proven `PacketWriter.WriteOP` bound.

| scope (identity) | aliases | owner | transport | underlying | representable | declared | members | ceiling | write\_max | domain | outer |
|---|---|---|---|---|---|---|---|---|---|---|---|
| AgentServer.Structuring.Opcode.Opcodes | OuterGameProtocol, Opcodes | AgentServer | ClientWire | System.Int32 | −2147483648..2147483647 | 1..2572 | 757 | 8192 | 32767 | yes | **yes** |
| RoomServer.Structuring.Opcode.RoomOpcodes | RoomOpcodes, eRoom | RoomServer | WrappedPayloadSelector | System.Int32 | −2147483648..2147483647 | 53..2305 | 266 | −1 | −1 | yes | no |
| TRCommon.Protocol.eRoomAgentProtocol | eRoomAgentProtocol | AgentServer\|RoomServer | InterServerEnvelope | System.Int32 | −2147483648..2147483647 | 311..10311 | 313 | −1 | 32767 | yes | no |
| NetMsg.Room.RMProtocol | RMProtocol | AgentServer\|RoomServer | CompiledActorSelector | **System.Byte** | 0..255 | 1..39 | 39 | −1 | −1 | yes | no |
| CommunityAgentServer…eCommunityAgentOpcode | eCommunityAgentOpcode | CommunityAgentServer | ClientWire | System.Int16 | −32768..32767 | 0..18 | 12 | −1 | −1 | yes | no |
| CommunityAgentServer…eCommunityAgentOpcode.**Inner** | eCommunityAgentOpcode.Inner | **UNKNOWN** | **Unknown** | **UNKNOWN** | int64 full | **UNKNOWN** | **−1** | −1 | −1 | **no** | no |
| LoadBalanceServer.Structuring.Opcode.LBSOpcodes | LBSOpcodes | LoadBalanceServer | ClientWire | System.Int16 | −32768..32767 | 1..2 | 2 | −1 | −1 | yes | no |
| RelayServer.Structuring.Opcode.Opcodes | RelayOpcodes | RelayServer | ClientWire | System.Int32 | −2147483648..2147483647 | 21..39 | 10 | −1 | −1 | yes | no |
| AgentServer.Structuring.Opcode.eCommunityProtocol | eCommunityProtocol, Community | AgentServer | WrappedPayloadSelector | System.Int32 | −2147483648..2147483647 | 0..47 | 38 | −1 | −1 | yes | no |
| AgentServer.Structuring.Opcode.eGuildProtocol | eGuildProtocol, Guild | AgentServer | WrappedPayloadSelector | System.Int32 | −2147483648..2147483647 | 0..573 | 53 | −1 | −1 | yes | no |
| AgentServer.Structuring.Opcode.eMyRoomProtocol | eMyRoomProtocol, MyRoom | AgentServer | WrappedPayloadSelector | System.Int32 | −2147483648..2147483647 | 0..244 | 81 | −1 | −1 | yes | no |

Two rows record duplicate declarations rather than being two rows: the outer `Opcodes` namespace also exists as the Room client-enum copy, and `eRoomAgentProtocol` is declared in both trees. `ProtocolNamespaceRegistry` holds one identity each and lists the copies in `DuplicateDeclarations`. That is a claim, so the 9C suite proves it against the compiled sources rather than resting on the comment:

```
PASS the two RoomOpcodes.cs copies declare one namespace: same members, same values  [266/266]
PASS the two eRoomAgentProtocol.cs copies are byte-identical  [17496 bytes]
PASS the outer Opcodes row's duplicate declaration shares one value per name  [shared=588 divergent=0]
```

The third line is stated carefully on purpose: the Room copy of the outer enum is *not* the same member set (588 names against 757), only the same value for every name they share — the alignment Increment 7 established, now guarded by an assertion.

### 2.3 Cross-namespace reuse preserved, and isolation preserved

The three-way reuse of the number 2 is registered as **three distinct identities over one number**, not one namespace:

- `PASS outer eServer_LOGIN_OK_ACK == 2`
- `PASS eCommunityAgentOpcode.LOGIN_REQ == 2`
- `PASS LBSOpcodes.HASH_CHECK_ACK == 2`
- `PASS the three namespaces sharing the number 2 stay three distinct identities`
- `PASS the reuse is real width evidence: both inner client namespaces are Int16-backed (declared : short)`

Isolation is unchanged and re-measured:

- `PASS seven foreign-namespace descriptors are still counted as excluded, none folded into the outer scope` → `ScopeExcludedCount == 7`
- `PASS only the outer TX row survives the foreign exclusion (its single pair is offline data, gated in the runtime)` → `AdmittedCount == 1`, `ActivePairs.Count == 1` (offline descriptor data; the runtime still reads the empty approval lists)
- `PASS RMProtocol / eRoom / LBSOpcodes / eCommunityAgentOpcode remain non-outer namespaces by identity`
- `PASS AG_TO_RM_TO_User is a RMProtocol member, declared by the registry row that points at packages/NetMsg.dll`
- `PASS eRoom_UPDATE_AVATAR_INFO stays a RoomServer-owned RoomOpcodes member`
- `PASS eCommunityAgentOpcode.LOGIN_REQ is declared in the Community agent's own namespace`

### 2.4 The `INNER_NAMESPACE` prefix rule — retained, with the exact remaining difference

The spec asked the prefix rule to become registry-derived **if** that could be done without changing unrelated review semantics. It cannot, and this increment measured why instead of asserting it.

Name-shape classification is ambiguous in this repository in both directions:

- `PASS the outer Opcodes enum itself declares 7 eRoom_* members (Opcodes.cs:712-758)` — so an `eRoom_` prefix does not imply the Room surface;
- `PASS RoomOpcodes declares eRoom_* names too => the mapping name -> namespace is ambiguous` — `RoomOpcodes.cs:11` declares `eRoomProtocol_WRAP = 970` and `:235` declares `eServer_FARM_CRAFT_PROTOCOL = 2166`, so an `eServer_` prefix does not imply the outer surface either.

Membership classification over the 2450-name review corpus (CSV 2450 ∪ manifest 735 ∪ register 28):

```
agree inner=256  agree outer=728 | legacy-only=7  registry-only=11 | undecidable-by-membership=1448
legacy says inner, declaration says outer: eRoom_ [eRoom_MAKE_ITEM_FOR_MAP_GENERATE_MULTI_REQ,
  eRoom_MAKE_ITEM_FOR_MAP_GENERATE_MULTI_ACK, eRoom_TYPEINGRUN_GOBLINRACING_QUESTION_ACK,
  eRoom_FLASHCARD_QUESTION_ACK, eRoom_FLASHCARD_ANSWER_REQ, eRoom_FLASHCARD_ANSWER_ACK, eRoom_FLASHCARD_RESULT]
declaration says inner, legacy says outer: eRelayServer_, eServer_, eUDPProtocol_
undecidable by membership (no readable declaration): 1448, of which legacy-inner 291
```

So the rule is **retained as an explicitly documented compatibility rule**:
- defined once at [tools/namespace_registry.js:199](file:///D:/TRTH_SERVER_20261028-main/tools/namespace_registry.js#L199) as `LEGACY_INNER_NAMESPACE = /^(eRoom_|RM_|RMProtocol|eRoomAgentProtocol)/` (the union of the two previously duplicated regexes);
- consumed by [tools/promotion_review.js:60](file:///D:/TRTH_SERVER_20261028-main/tools/promotion_review.js#L60) and [tools/evidence_classify.js:247](file:///D:/TRTH_SERVER_20261028-main/tools/evidence_classify.js#L247) — no second copy is maintained;
- proven loss-free for the corpora that matter: `RMProtocol` occurs zero times as a name in the CSV/manifest/register corpora, so widening to the union changes no classification.

**Exact remaining difference (reported, not hidden):** 7 names the prefix rule calls inner that registry membership calls outer (`eRoom_MAKE_ITEM_FOR_MAP_GENERATE_MULTI_REQ/ACK`, `eRoom_TYPEINGRUN_GOBLINRACING_QUESTION_ACK`, `eRoom_FLASHCARD_QUESTION_ACK`, `eRoom_FLASHCARD_ANSWER_REQ/ACK`, `eRoom_FLASHCARD_RESULT`); 11 names membership calls inner that the prefix rule calls outer (`eRelayServer_*`, `eUDPProtocol_*`, and `eServer_`-shaped Room members); 1448 names membership cannot decide at all because their declaring type is not readable in this workspace. Registry **identity** still separates the namespaces (`PASS the overlap changes nothing about scope: classification by registered identity still separates them`); the difference lives only in the offline *review* label, and closing it needs the R187237 client opcode name table (blocker E4), not more inference.

---

## 3. Source evidence per namespace

Every field in section 2.2 comes from one of these; the registry stores the reference in `EvidenceRef` and `check()` refuses to emit a row without one.

| Namespace | Declaration | Read site (RX) | Write site (TX) | Width / range source |
|---|---|---|---|---|
| `AgentServer.Structuring.Opcode.Opcodes` | `Opcodes.cs:9-765`, 757 members, min 1 max 2572 | first `Int16` at `AgentServer.Network.Connection/ClientConnection.cs:423`, dispatch `:216`/`:231` | `LocalCommons.Network/PacketWriter.cs:144-148` (`Convert.ToInt16`) | CIL `Int32`; ceiling ≥ 8192 dropped + disconnected at `ClientConnection.cs:440` |
| `RoomServer.Structuring.Opcode.RoomOpcodes` | `RoomOpcodes.cs:9-275` both copies, 266 members, 53..2305, `[Flags]` | carried as the inner value after the 10017 envelope | via envelope writers | CIL `Int32`; **no socket ceiling proven for this surface** |
| `TRCommon.Protocol.eRoomAgentProtocol` | declared twice, `AgentServer/TRCommon.Protocol/eRoomAgentProtocol.cs:3-316` and the RoomServer copy, 313 members, 311..10311 | envelope reader | `WRAP_ROOM_REQ = 10017` written at `AgentServer.Packet.RoomServer/eRoom_CHANGE_USER_ACTIVE_ITEMS.cs:12` through `WriteOP` | CIL `Int32`; the ≥ 8192 client gate does **not** govern it |
| `NetMsg.Room.RMProtocol` | **binary only** — `packages/NetMsg.dll`, no source in this workspace | `AgentServer/AgentServer/RoomServer.cs:79-99` | `AgentServer.Packet.RoomServer/AG_TO_RM_TO_User.cs:10` | read reflectively (`Enum.GetUnderlyingType`/`GetValues`) by `tools/tests/ProtocolSurfaceAcceptance.cs:57-63` and `Increment7RoomAlignmentAndCaptureReadiness.cs:281`: `System.Byte`, 39 members, 1..39 |
| `eCommunityAgentOpcode` | `CommunityAgentServer/…/eCommunityAgentOpcode.cs:3-16`, `short`, 12 members, 0..18 (`FORWARD_ONE_REQ` and `FORWARD_ONE_ACK` share 7) | first `Int16` at `CommunityAgentServer.Network.C/ClientConnection.cs:157-179` | same process writers | CIL `Int16`; **no ≥ 8192 gate exists in that process** (grep `8192` matches only the Agent socket and unrelated Room constants) |
| `eCommunityAgentOpcode.Inner` | not declared anywhere | `CommonHandle.cs:102,120-122` forward literals 7/8/18 through the body without naming a namespace or width | — | UNKNOWN by source (Increment 6 report B-09) |
| `LBSOpcodes` | `LoadBalanceServer/…/LBSOpcodes.cs:3-7`, `short`, exactly `HASH_CHECK_REQ=1` / `HASH_CHECK_ACK=2` | `LoadBalanceServer.Network.Conn/ClientConnection.cs:77` | `LoadBalanceServer.Packet.Send/HashCheckOK.cs:11` | CIL `Int16`; own port `bin/settings.ini:7 LoadBalanceServerPort=9500` |
| `RelayServer.Structuring.Opcode.Opcodes` | `RelayServer/…/Opcodes.cs:6-17`, 10 members, 21..39 | first-field compare `RelayServer.Network.Connection/ClientConnection.cs:70`, dispatch `:126-132` | same process | CIL `Int32`; no ≥ 8192 gate in this process |
| `eCommunityProtocol` | `AgentServer/…/eCommunityProtocol.cs:3-45`, 38 members, 0..47 | the `Int16` read from the `COMMUNITY_SERVER_PROTOCOL` body is cast at `ClientConnection.cs:581-586` | — | CIL `Int32`; the outer socket ceiling governs the **outer wire only**, never this selector |
| `eGuildProtocol` | `eGuildProtocol.cs:3-56`, 53 members, 0..573 | body `Int16` cast at `ClientConnection.cs:1470` | — | CIL `Int32` |
| `eMyRoomProtocol` | `eMyRoomProtocol.cs:3-84`, 81 members, 0..244 (last one only wire-known, named `_WIRE_244`) | body `Int16` cast at `ClientConnection.cs:741` | — | CIL `Int32` |

Independent verification, not self-reporting: `node tools/namespace_registry.js --check` re-derives member counts, declared ranges, underlying types and name patterns from the declaration files (and from `NetMsg.dll` for `RMProtocol`) and compares them against the rows it parsed. Result this run: `check: OK (identities unique, aliases bound once, legacy prefixes declared)`, exit 0.

---

## 4. Fields deliberately represented as UNKNOWN

| Row | Field | Value | Why (and why not guessed) |
|---|---|---|---|
| `eCommunityAgentOpcode.Inner` | owner, transport, underlying, declared range, member count, name pattern | `UNKNOWN` / `Unknown` / `-1` | `CommonHandle.cs:102,120-122` forwards the literals 7/8/18 through the body without naming a namespace or a width. A sibling enum name would be a guess about a different surface, so nothing is claimed and admission **fails closed** (`PASS an unknown domain rejects every number it is asked about (fail closed)`, `PASS admission into an unknown-domain namespace yields nothing and is counted as a domain rejection`). |
| `NetMsg.Room.RMProtocol` | source artifact | `packages/NetMsg.dll` | No `.cs` declaration exists in this workspace; the facts are reflective reads against the shipped binary. Recorded as binary-derived, never presented as source-read. |
| `eRoomAgentProtocol` | owning process | `AgentServer\|RoomServer` | The same type name is genuinely declared in both trees; a single owner would be an invention. |
| `RMProtocol`, `eRoomAgentProtocol` (envelope) | owning process / transport | `AgentServer\|RoomServer`, `CompiledActorSelector` / `InterServerEnvelope` | Ownership is **recorded, not enforced** — that is DG-02's half, deferred by ADR-12-4 until the multi-unit data model exists. No `AuthorProcess`/`EmitProcess` fields added in this increment. |
| All non-client rows | `WireCeilingExclusive` | `-1` | The `< 8192` gate is proven only on the Agent client socket (`ClientConnection.cs:440`). Applying it elsewhere would be exactly the transport error DG-04 forbids. |
| Rows without a proven writer | `SignedWriteMax` | `-1` | `Convert.ToInt16` is proven in `RoomServer/LocalCommons.Network/PacketWriter.cs:144-148`, used by the Agent client and the inter-server envelope writer; no other surface's write path was traced to that code. |
| `RMProtocol` | `DuplicateDeclarations` | empty | `NetMsg.dll` is one assembly; the duplicate `RoomOpcodes`/`eRoomAgentProtocol` copies are already recorded on their own rows. An empty list is stated explicitly, never left null (`PASS every registry row states its duplicate declarations explicitly (empty list, never null)`). |

---

## 5. DG-04 — domain rules and reason codes

[ProtocolDomainValidator.cs](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/ProtocolDomainValidator.cs) answers one question — *is this number even producible by this namespace and this surface?* — with **four facts kept as four separate reasons** so they cannot be confused:

| Reason code | Line | Meaning |
|---|---|---|
| `namespace-not-registered` | [:23](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/ProtocolDomainValidator.cs#L23) | DG-01: the scope/descriptor namespace declares nothing |
| `out-of-domain:underlying-type` | [:24](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/ProtocolDomainValidator.cs#L24) | the enum's CIL type cannot encode the number at all |
| `out-of-domain:declared-range` | [:25](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/ProtocolDomainValidator.cs#L25) | outside the interval the members actually declare |
| `out-of-domain:client-wire-ceiling` | [:26](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/ProtocolDomainValidator.cs#L26) | the Agent client socket drops wire ≥ 8192 before dispatch |
| `out-of-domain:signed-writeop` | [:27](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/ProtocolDomainValidator.cs#L27) | `PacketWriter.WriteOP` converts with `Convert.ToInt16`, so a TX number > 32767 is not writable |
| `out-of-domain:domain-unknown` | [:28](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/ProtocolDomainValidator.cs#L28) | fail closed when source did not establish the domain |

**Capacity vs declaration, recorded separately as required.** `RepresentableMin/Max` come from the CIL underlying type; `DeclaredMin/Max` + `MemberCount` from the members that exist. Because descriptor semantics need an interval test rather than a member-set test, the limitation is written into the validator itself — [ProtocolDomainValidator.cs:35](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/ProtocolDomainValidator.cs#L35) `DeclaredRangeLimitation = "declared range is an interval, not a member set: passing it does not prove a named member exists"` — and is embedded in every declared-range reason string (:87). Proven by `PASS interval membership is not a naming proof: 3 is undeclared yet inside the interval, and the validator says so in its reason text` and `PASS the limitation is stated in the validator itself, so no caller can read a domain pass as a naming proof`. No interval pass is ever presented as a naming proof.

**Transport constraints apply only to the transport they govern.** `RawIsSocketWire(entry)` (:43) states which side of a pair is the socket number: on a `ClientWire` surface the raw side is the wire and the logical side is the enum value (so the ceiling governs raw, the declared interval governs logical); on an inner, inter-server or compiled surface both sides are members. Proven by `PASS the outer surface is the client socket, so the 8192 ceiling governs its raw side only`, `PASS the inter-server envelope has no client ceiling: the transport rule is applied only to its own transport`, and the three `PASS no non-client surface inherits the 8192 client rule: …` lines (RMProtocol, eRoomAgentProtocol, RoomOpcodes).

Requirement-by-requirement results (all from the 9C suite):

| # | Requirement | Verdict / PASS line |
|---|---|---|
| 1 | Out-of-domain rejected with a stable reason | `RMProtocol 256 is rejected as outside the underlying type, not as an unknown opcode`; `770 the CMA surface cannot declare is rejected as out-of-domain (the ADR-12-2 fixture defect)` |
| 2 | Transport rules scoped to their own transport | `the inter-server envelope has no client ceiling` + the three no-inherit lines |
| 3 | Client wire ≥ 8192 rejected | `client wire 8191 is in domain`, `client wire 8192 is rejected by the proven RX ceiling (ClientConnection.cs:440)` |
| 4 | Client TX > 32767 rejected with the explicit signed-`WriteOP` reason | `client TX 32767 does not violate the signed WriteOP bound (it still violates the 8192 ceiling, separately)`, `client TX 32768 is rejected with the explicit Convert.ToInt16 WriteOP reason (PacketWriter.cs:144-148)` |
| 5 | `WRAP_ROOM_REQ = 10017` valid inter-server, invalid as client wire | `WRAP_ROOM_REQ 10017 is valid in the inter-server domain`, `the same 10017 is invalid as an outer client wire` |
| 6 | `RMProtocol` 256 rejected, 39 passes | `RMProtocol 39 is in its own domain`, `RMProtocol 256 is rejected …` |
| 7 | Domain rejections counted apart from evidence rejections | `domain, evidence and namespace rejections are three separate counts (1/1/0)`, `an evidence rejection keeps its evidence reason; the domain layer did not rewrite it` |
| 8 | Never admits a descriptor evidence already rejected | see section 7 |
| 9 | Runtime resolvers untouched; validation offline only | `gated resolvers still pass numbers through byte-identically`, `RX translate-once regression intact (resolve semantics not modified)` |
| 10 | Unknown domain fails closed | `the forwarded payload namespace is declared UNKNOWN by source`, `an unknown domain rejects every number it is asked about (fail closed)` |

---

## 6. Admission counts before → after, domain separated from evidence

The two new layers run **before** the evidence rules and can only reject more, never admit more. On every real input set they add **zero** rejections, because no register or manifest number is outside its own domain:

| Input set | Before (9B, `0043339`) | After (9C, `c87c0c3`) | `DomainRejectedCount` | `NamespaceRejectedCount` |
|---|---|---|---|---|
| RX login register scope (21 descriptors) | 5 admitted / 15 candidate / 1 rejected | 5 admitted / 15 candidate / 1 rejected | **0** | **0** |
| TX login register scope (7 descriptors) | 0 admitted / 6 candidate / 1 rejected | 0 admitted / 6 candidate / 1 rejected | **0** | **0** |
| Foreign-namespace exclusion set (8 descriptors) | `ScopeExcludedCount = 7`, `AdmittedCount = 1` | identical | 0 (excluded descriptors never reach the domain layer) | 0 |
| Descriptor-suite evidence fixtures | 2 rejected / 3 candidate | 2 rejected / 3 candidate | 0 | 0 |

Verbatim PASS lines carrying these numbers:

```
PASS RX register totals unchanged: 21 / 5 admitted / 15 candidate / 1 rejected
PASS TX register totals unchanged: 7 / 0 admitted / 6 candidate / 1 rejected
PASS the two new layers add no rejection to the register: every register number is in its own domain
PASS the register scope resolves to the outer registry row with no named validation error
PASS no excluded descriptor is silently re-labelled as a domain rejection
PASS those exclusions are scope exclusions, not domain or registry rejections (counts stay separable)
PASS the pre-9C evidence verdicts are unchanged (2 rejected / 3 candidate)
```

Counts are three separable fields on the report — `DomainRejectedCount`, `NamespaceRejectedCount`, `EvidenceRejectedCount` ([MappingAdmissionCatalog.cs:37](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/MappingAdmissionCatalog.cs#L37), [:59](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/MappingAdmissionCatalog.cs#L59)) — with `RejectedByDomain` / `RejectedByNamespace` carried per decision (:14) so a reason can never be re-labelled after the fact.

The fixture that proves the separation is real (three descriptors, three different fates): `9000→200` rejected by the client ceiling (domain), `2306→2306` rejected on evidence (declared `CONFLICT`), `100→210` admitted clean → `RejectedCount == 2`, `DomainRejectedCount == 1`, `EvidenceRejectedCount == 1`.

---

## 7. Proof that no evidence-rejected descriptor became admitted

Structural argument: the integrity layers sit at the **top** of the per-descriptor loop and each ends in `continue` on rejection only ([MappingAdmissionCatalog.cs:183-198](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/MappingAdmissionCatalog.cs#L183)). A descriptor that fails domain or namespace validation gains a rejection; a descriptor that passes reaches the **unchanged** evidence rules. No evidence rule was edited, and no code path can move a decision toward `Admitted`. Collision sets still run over `_inScope.Where(d => !d.IsIdentity)` exactly as before.

Tested directly, with the five evidence-test descriptors (Conflict, Unknown, NameMatched-only, body-unknown, ChainRisk):

```
PASS no descriptor that the evidence rules rejected is admitted by the domain layer
PASS every evidence-test descriptor is in-domain, so nothing is rejected for the wrong reason
PASS the clean descriptor is still the only admitted pair
PASS the pre-9C evidence verdicts are unchanged (2 rejected / 3 candidate)
PASS an evidence rejection keeps its evidence reason; the domain layer did not rewrite it
```

Cross-checked independently by the two suites that own the pre-existing verdicts, run **unchanged**: descriptor acceptance 31 PASS / 0 FAIL and increment 8 50 PASS / 0 FAIL. DG-03 behaviour is preserved as required — the whole-set veto still applies to the exact proposed activation set only, the chain guard is not weakened, no global two-sided veto was introduced:

```
PASS DG-03: {1555->71, 71->914} is still detected as a chain risk, unmodified by 9C
PASS the chain verdict is still an evidence/set-level rejection, never a domain rejection
```

DG-03 catalog/resolver candidate-set work was **not** implemented in this increment; it is recorded as a separate future task in section 13.

---

## 8. Test commands and results

All seven suites run from the project root in Git Bash; all were re-run against the committed tree.

| Command | Result |
|---|---|
| `bash tools/run_increment9c_acceptance.sh` | **EXIT 0 — 88 PASS / 0 FAIL** (new; compiles 21 sources incl. both enum copies, both resolvers, the manifest, the register, `PacketWriter.cs`, `Conf.cs`, `eCommunityAgentOpcode.cs`, `LBSOpcodes.cs`, `eRoomAgentProtocol.cs`) |
| `bash tools/run_increment7_acceptance.sh` | EXIT 0 — 80 PASS / 0 FAIL (unchanged assertions; the runner gained only the two new source lines) |
| `bash tools/run_increment8_acceptance.sh` | EXIT 0 — 50 PASS / 0 FAIL (unchanged) |
| `bash tools/run_rx_acceptance.sh` | EXIT 0 — 46 PASS / 0 FAIL (unchanged) |
| `bash tools/run_tx_collision_proof.sh` | EXIT 0 — 32 PASS / 0 FAIL (runner gained the two new source lines) |
| `bash tools/run_descriptor_acceptance.sh` | EXIT 0 — 31 PASS / 0 FAIL |
| `bash tools/run_protocol_surface_acceptance.sh` | EXIT 0 — 62 PASS / 0 FAIL |
| `node tools/namespace_registry.js --check` | EXIT 0 — `check: OK (identities unique, aliases bound once, legacy prefixes declared)` |
| `node tools/namespace_registry.js --emit reports/Task12/evidence/namespace_registry_digest.tsv` | EXIT 0 — 11 rows, cross-checked field-by-field by the 9C suite |

Focused 9C coverage required by the spec — all present: namespace identity and alias equality; unknown namespace → explicit named error, nothing admitted; cross-namespace duplicate `2` cases; the seven foreign cases; the INNER_NAMESPACE fallback (tested, with the difference measured); `RMProtocol` 39/256; 8191/8192; 32767/32768 with the signed-`WriteOP` reason; 10017 dual verdict; unknown domain fail-closed; counts separation; and existing-evidence-rejection-never-converted-into-admission.

**Assertions were not weakened to obtain green.** Two test edits were needed, both recorded honestly:
1. [tools/tests/DescriptorAdmissionAcceptance.cs](file:///D:/TRTH_SERVER_20261028-main/tools/tests/DescriptorAdmissionAcceptance.cs) — the scope strings of cases 2/3/5/6 changed from the placeholders `("P","NS")` to the registered `(AgentServer, OuterGameProtocol)`, because DG-01 makes an unregistered namespace a rejection *by design*. Expectations of admitted/candidate/rejected counts are unchanged; the fixtures that deliberately test the constructor's `ArgumentException` keep `"P"`/`"NS"`.
2. [tools/tests/ProtocolSurfaceAcceptance.cs](file:///D:/TRTH_SERVER_20261028-main/tools/tests/ProtocolSurfaceAcceptance.cs) — one fixture's logical value moved from 770 to 15. Reason, recorded at the edit: 770 is a number the CMA surface can encode but never declares (`eCommunityAgentOpcode.cs:3-16` declares 0..18), and the new DG-04 layer rejects it out-of-domain — which is the intended ADR-12-2 behaviour, so the *input* was corrected while the assertion (`7 is admissible in the CMA scope`) keeps its meaning. This is the ADR-12-2 fixture defect becoming a real rejection, and it is the one place this increment changed a verdict.

Three assertions were **added** on top of the delivered suite (commit `b1a35b9`, 85 → 88 PASS) after the
evidence text was audited: the registry records duplicate declarations on three rows and claimed the copies
are one namespace, while the suite only checked that the declared paths exist. The added checks compare the
compiled enums against each other — 266/266 members at equal values for the two `RoomOpcodes.cs` copies,
byte-identity for the two `eRoomAgentProtocol.cs` copies, and one shared value per shared name (588 shared,
0 divergent) for the outer enum's Room copy. No existing assertion was touched, and no production file
changed, so the Release build above still describes the committed tree.

Two further corrections were instrument bugs found while measuring, not expectation changes: the counts fixture's "clean" row `100→200` collided as a shared target with the deliberately domain-rejected `9000→200`, so the clean row became `100→210` (the asserted 1/1/0 split is unchanged); and the digest emitter printed `Int64.MaxValue` off by one and put the always-empty `duplicates` column last, which made `git diff --check` flag trailing tabs in a generated artifact on every regeneration — both fixed in `tools/namespace_registry.js`.

---

## 9. Build result

Production C# files changed, so the full solution was rebuilt in Release against the committed tree:

```
MSBuild.exe TR_SERVER.sln -t:Rebuild -p:Configuration=Release -nologo -v:m -clp:WarningsOnly
EXIT 0
```

- Errors: **0**
- Warnings: **123** warning lines — CS0169 ×55, CS0414 ×24, CS0649 ×21, CS0219 ×9, CS0618 ×6, CS0661 ×4, CS0660 ×4
- The warning population is **identical** to the Increment 8 baseline build (`reports/Task12/build/ReleaseRebuild_Increment8.log`, also 123 lines) after normalizing the repo-root prefix: `diff` of the sorted warning lines reports no difference, and **0** diagnostics name `ProtocolNamespaceRegistry.cs`, `ProtocolDomainValidator.cs` or `MappingAdmissionCatalog.cs`.
- Log: [reports/Task12/build/ReleaseRebuild_Increment9C.log](file:///D:/TRTH_SERVER_20261028-main/reports/Task12/build/ReleaseRebuild_Increment9C.log) (gitignored via `.gitignore:34 *.log`, consistent with prior increments).
- **No source content was edited to silence a warning.** The built server and client were **not** started, and no login test or packet experiment was performed.

Note on process: the first rebuild attempt this session returned exit 1 with `MSBUILD : error MSB1008` — a Git Bash path-mangling artifact of `/p:`-style switches, not a compile failure. The instrument was corrected before the result was read; the numbers above come from the correctly invoked full rebuild.

---

## 10. Byte-identity proof

`git rev-parse` blob hashes compared between the baseline commit `0043339` and the 9C commit `c87c0c3`. All 18 runtime/enum paths are **identical**:

| Blob (identical at base and HEAD) | File |
|---|---|
| `cab48659a259cb366b14ee4ea65767a7568453e4` | `AgentServer/AgentServer.Structuring.Opcode/OpcodeRxResolver.cs` |
| `eb9b1b8e01bff38f69f43524494ccda3fd1767dc` | `AgentServer/AgentServer.Structuring.Opcode/OpcodeTxResolver.cs` |
| `2d660a2805dd4b22853ae58ba7b3b6018effbc03` | `R187237OpcodeTable.cs` (manifest — the 735 rows and both approval lists) |
| `02e9a853493cbd927b391181d1467a7f9aec63a9` | `LoginPathRegister.cs` |
| `5d97e36961384411c13309774c47f886ba2f48d9` | `AgentServer/AgentServer/Conf.cs` (the gates) |
| `3f38e7fd682903328eb06fe91155cc2ae629c671` | `AgentServer.Structuring.Opcode/Opcodes.cs` |
| `85255147ee2873a0af47d63b5ada6128b6c51604` | `RoomServer/RoomServer.Structuring.Opcode/Opcodes.cs` |
| `44e3fe4ad6f94ba8b57c1004182b133a717237ce` | `AgentServer.Structuring.Opcode/RoomOpcodes.cs` |
| `df89b0b6fc913bd6e768a0a82a13c44ba7c7ebbd` | `RoomServer.Structuring.Opcode/RoomOpcodes.cs` |
| `df8f5d5f6bd9187f4830bf20fe1c115fb2931d8d` | `AgentServer.Network.Connection/ClientConnection.cs` |
| `b2c759d88953a506229432614870431b5d4b2874` | `RoomServer/LocalCommons.Network/PacketWriter.cs` |
| `8c36afadb4764ef7c3ae1b32e85096a3fb8625e7` | `AgentServer/TRCommon.Protocol/eRoomAgentProtocol.cs` |
| `8c36afadb4764ef7c3ae1b32e85096a3fb8625e7` | `RoomServer/TRCommon.Protocol/eRoomAgentProtocol.cs` |
| `b9686acd2a24548e2979fd26494c8b578f733f94` | `CommunityAgentServer…/eCommunityAgentOpcode.cs` |
| `ba196e580e79f4ba8773246a60e1199d044f6a2e` | `LoadBalanceServer…/LBSOpcodes.cs` |
| `64d001b08f3404a70dee90ba7be17d2f4831a294` | `eCommunityProtocol.cs` |
| `cac590203cebd597331f24e242391bf319eaa313` | `eGuildProtocol.cs` |
| `cb35f5c06ee25b3986e522fdc2d734522963c9c8` | `eMyRoomProtocol.cs` |

The two resolvers are byte-identical, so their single-dictionary-lookup resolve semantics cannot have changed; the manifest is byte-identical as required. Only four production files changed at all, and three of them are new inert infrastructure plus its `.csproj` registration — `MappingAdmissionCatalog.cs` (offline admission only) is not referenced by the runtime resolve path.

---

## 11. Gate and approval-list verification (post-commit)

Re-checked after the commit rather than inherited:
- `Conf.cs` blob unchanged (`5d97e369…`) → both gates still compile to `false` ([Conf.cs:210](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer/Conf.cs#L210), [:219](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer/Conf.cs#L219)).
- `R187237OpcodeTable.cs` blob unchanged (`2d660a28…`) → `ApprovedRxEntries` / `ApprovedTxEntries` are still empty read-only lists, manifest still 735 rows.
- The 9C suite asserts all three at runtime against the compiled sources: `gates still default OFF`, `both approval lists still empty`, `manifest still 735 rows (byte-identical input to the resolvers)`.
- `ActivePairs` produced by the offline catalog is descriptor data gated behind `ActivationPermission` (default `false`) and the OFF runtime gates. **No mapping is active. No activation is authorized by this report.**

---

## 12. Git

Repository unchanged (`git init` never run); project identity preserved by passing it inline for every commit — no global or local Git configuration was modified:

| Commit | Contents |
|---|---|
| `c87c0c31959f8968da83e9bdb8b7adcddb981ec1` | `Task 12 Increment 9C: validated namespace registry and domain admission checks` — 16 files changed, 1480 insertions(+), 22 deletions(-) |
| `b1a35b9` | `Task 12 Increment 9C: prove the duplicate namespace declarations agree` — 1 file changed, 30 insertions(+): `tools/tests/NamespaceRegistryDomainAcceptance.cs` only, no production file touched, no rebuild implied (the test is not in `AgentServer.csproj`). Suite 85 → 88 PASS with nothing weakened |

This report is delivered in the commit immediately after `b1a35b9`, which deliberately excludes it (the
same practice as Increment 9B): a file cannot contain its own commit hash, and a published commit is not
amended. That third hash is given in the hand-back message.
Identity was supplied inline only — `-c user.name="TRTH_SERVER" -c user.email="trth@localhost"` — and
nothing was written to `git config`, global or local.

One git operation is worth stating plainly rather than burying: the commit that became `b1a35b9` was
first created with an already-staged intermediate copy of this report swept into it. Since the repository
has no remote and no upstream (`git remote -v` empty, `git branch -vv` shows no tracking ref), nothing was
published, so it was undone with `git reset --soft HEAD~1` — which discards no work, index and working tree
preserved — the report was unstaged, and the test amendment was recommitted alone as `b1a35b9`. No
`--force`, no `--no-verify`, no history rewrite beyond that one unpublished local commit created seconds
earlier.

**New files (6):** `AgentServer/AgentServer.Structuring.Opcode/ProtocolNamespaceRegistry.cs`, `.../ProtocolDomainValidator.cs`, `tools/namespace_registry.js`, `tools/run_increment9c_acceptance.sh`, `tools/tests/NamespaceRegistryDomainAcceptance.cs`, `reports/Task12/evidence/namespace_registry_digest.tsv`.
**Modified files (10):** `AgentServer/AgentServer.Structuring.Opcode/MappingAdmissionCatalog.cs` (83/5 — the two integrity layers + separated counts), `AgentServer/AgentServer.csproj` (2/0 — the two new sources), `tools/promotion_review.js` (scope strings and the inner-prefix rule now come from the registry), `tools/evidence_classify.js` (same prefix rule, one shared definition), `tools/run_descriptor_acceptance.sh`, `tools/run_increment7_acceptance.sh`, `tools/run_protocol_surface_acceptance.sh`, `tools/run_tx_collision_proof.sh` (compile list only), `tools/tests/DescriptorAdmissionAcceptance.cs`, `tools/tests/ProtocolSurfaceAcceptance.cs` (the two fixture changes explained in section 8).

Pre-commit checks, all run and reported before committing:
- `git status --porcelain` — exactly the 16 files above staged by name; nothing else, no leftovers.
- `git diff --cached --check` — **exit 0**. It initially reported 8 `trailing whitespace` findings in the generated digest (an empty final TSV column); the emitter's column order was fixed so `duplicates` is no longer last, and the digest regenerated. After that, the only remaining notice is the informational `CRLF will be replaced by LF` line for the TSV (index normalization, not a content change).
- Nothing under `database/` was touched, staged or committed; `md/15555.md` remains untracked as decided in the earlier increment. No credentials, tokens, account secrets or capture artifacts containing secrets were added — the only new artifact is the registry digest derived from source declarations.
- **Line endings actually changed: none.** Measured two ways, not asserted. `git ls-files --eol` reports `i/lf w/lf` for every file this increment touched — the two new `.cs`, `AgentServer.csproj`, the four `.sh` runners, both edited test files, `tools/namespace_registry.js`, both edited offline tools — and the same `w/lf` for files this increment did not touch (`Conf.cs`, `Opcodes.cs`, `ClientConnection.cs`, `PacketWriter.cs`, `R187237OpcodeTable.cs`, the 9B report), so the new files match the tree rather than introducing a convention. Byte-level confirmation: CR count is 0 in all of them. The one exception is the generated [namespace_registry_digest.tsv](file:///D:/TRTH_SERVER_20261028-main/reports/Task12/evidence/namespace_registry_digest.tsv) (12 CR bytes), which is what every other generated evidence artifact in that directory already is (`collisions.tsv` 394, `evidence_classification.tsv`, `promotion_review.tsv`, …): the offline emitters write `\r\n` deliberately and `.gitattributes` normalizes the index to LF. No mass conversion of any kind was performed.
- The `LF will be replaced by CRLF the next time Git touches it` notices printed by `git add` are this machine's `core.autocrlf=true` configuration talking about a hypothetical future checkout; they describe no change made here, and the tree remained LF throughout.
- Full `git diff --check` (unstaged) before staging also exited 0.

---

## 13. Remaining blockers, and the exact next increment

**Closed by this increment:** DG-01 first half (validated registry, single shared definition, identity-based scope, explicit unknown-namespace errors); DG-04 (four-layer width/domain validation at admission time with separated counts and fail-closed behaviour); the ADR-12-2 770 fixture defect is now a real rejection instead of a documented one; `git diff --check` is clean for the generated evidence artifact.

**Still open:**
1. **E4 — the authoritative R187237 client opcode name table.** Identity pairs still cannot reach `CAPTURE_CONFIRMED`, and 1448 corpus names remain undecidable for namespace membership. Until it exists, the prefix rule stays as the documented compatibility rule of section 2.4.
2. **Mapping-exercised captures.** Every capture on disk was taken with translation off, so no capture proves a `Wire → Logical` pairing. Gated-off liveness captures and mapping-exercised captures must stay separate classes (Increment 9B runbook).
3. **DG-02 / ADR-12-4 — ownership and multi-unit position fields.** Deferred on purpose: `OwningProcess` is recorded, not enforced, and no `AuthorProcess`/`EmitProcess` field exists. This increment added neither.
4. **DG-03 — whole-set veto unit.** Recorded as a separate future task. Its behaviour (exact proposed activation set only) and the `{1555→71, 71→914}` block are preserved and asserted here; no global two-sided veto exists.
5. **`RMProtocol` remains binary-derived.** Facts come from `packages/NetMsg.dll` via reflection; there is no source declaration in this workspace.
6. **`eCommunityAgentOpcode.Inner` remains UNKNOWN** and fails closed. Closing it needs a source or capture that names the forwarded payload's namespace and width.
7. Runtime translation is still OFF and **Task 12 is not complete.** Nothing in this increment authorizes activation, login testing, or packet experiments.

**Exact next recommended increment:** DG-03's deferred piece as its own increment (the veto unit applied to the exact proposed activation set, with candidate-set semantics in the catalog/resolvers), *or*, if the owner can obtain E4, a name-table increment that replaces the `INNER_NAMESPACE` compatibility rule with registry membership and re-runs the offline promotion review against it. Both remain offline; activation stays out of scope until mapping-exercised captures exist.
