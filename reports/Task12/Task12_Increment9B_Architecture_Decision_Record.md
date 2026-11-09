# Task 12 — Increment 9B Architecture Decision Record

Scope: the architectural decisions taken in Increment 9B — the unit of chain veto (DG-03), width/domain
validation (DG-04), namespace identity (DG-01), the deferred multi-unit and authorship model (DG-01/DG-02),
and serializer-level wire identity. Format follows
[Task11_7_Architecture_Decision_Record.md](file:///D:/TRTH_SERVER_20261028-main/reports/Task11_7/Task11_7_Architecture_Decision_Record.md):
each decision carries its evidence basis, and `UNKNOWN` is kept where source does not decide.

Status legend: **ACCEPTED** = decided, not yet implemented · **DEFERRED** = direction agreed, data model
open · **REJECTED** = decided against, with the measurement that decides it.

**Nothing in this record is implemented.** No resolver, catalog, descriptor, gate, approval list or manifest
file was modified by Increment 9B. RX and TX translation remain OFF, both approval lists remain empty, and
`{1555→71, 71→914}` remains blocked.

---

## ADR-12-1 — The unit of chain veto (DG-03). Status: **ACCEPTED**

**Decision: the whole-set veto applies to the exact mapping set proposed for activation, not to the entire
offline backlog.**

Both instruments already use the *same* chain-safety predicate; what differed was the unit they applied it
to, and therefore what each one *says* about the same pair set.

| Instrument | Predicate | Unit of veto | Consequence for `{1555→71, 71→914}` |
|---|---|---|---|
| Runtime resolvers | `map.ContainsKey(pair.Value)` ([OpcodeTxResolver.cs:49-56](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/OpcodeTxResolver.cs#L49), [OpcodeRxResolver.cs:47-55](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/OpcodeRxResolver.cs#L47)) | the **whole constructed set** — the constructor throws, so no profile exists | refuses to build at all (B-11) |
| Offline catalog | `keys.Contains(Value(d))` ([MappingAdmissionCatalog.cs:111-118](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/MappingAdmissionCatalog.cs#L111)) | **per descriptor** — only the upstream row is `Rejected` (`:154`) | vetoes `1555→71`, leaves `71→914` `Admitted` |
| Offline review tool | same rule, applied to every claim in the corpus | the **whole backlog** | reports 393 chain findings and 674 chain-blocked claims |

Three rules follow from the decision, and they are the acceptance criteria for whichever implementation
increment takes it up:

1. **Fail-closed stays.** The runtime resolvers keep throwing at construction when the *proposed* set is
   chain-unsafe. A set that cannot be built cannot run; no partial construction, no last-pair-dropped,
   no logged warning instead of an exception.
2. **The catalog and the resolvers must evaluate the same candidate activation set with equivalent
   chain-safety rules.** For any set S, `catalog(S).ActivePairs == resolver(S).pairs` must hold: a pair the
   catalog would hand to the runtime must be a pair the runtime would accept. Today they disagree on the
   second half of a chain, which means a human reading the catalog can be shown one approved pair that the
   runtime would refuse to build.
3. **Never admit a pair because it is individually safe when the complete proposed set is unsafe.**
   Chain safety is a property of the set, so the catalog's verdict for a chain-adjacent pair must be a
   set-level rejection, not a per-row one.

**Explicitly out of this decision:**

* **The 735 manifest entries are not a candidate activation set and must not be scored as one.** The
  manifest holds 101 identity entries and 634 translations
  ([R187237OpcodeTable.cs](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/R187237OpcodeTable.cs));
  if all 634 were activated simultaneously, 196 RX and 196 TX pairs would satisfy `output ∈ keys`. That
  arithmetic — not 393 real conflicts — is what `collisions.tsv` reports, and 197 C→S vs 196 S→C differs
  only because register-declared pairings such as `858→653` add keys to the same space. **The 393 findings
  are a hypothetical about mass activation. They are not 393 vetoes of 393 separate proposals.**
* **The chain guard is not weakened.** No global disable, no relaxed predicate, no deletion
  (Increment 5 §3 option 1 stays rejected: it trades a loud failure for a silent corruption across ~772
  egress callsites).
* **No `ChainSafe` exception is introduced here.** Increment 5 §3 option 4 remains the design of record
  and remains unimplemented; any future per-entry exception needs its own exercised-capture evidence
  (`mapping_applied=true`, which is E-8/E-9-class and therefore an activation decision) plus its own
  explicit approval.
* **`{1555→71, 71→914}` stays blocked.** Both instruments must keep refusing it: the resolvers already do,
  and the catalog's rejection of the upstream pair is correct as far as it goes.

Rejected alternative — *make the guard two-sided globally*. Measured in Increment 9A §5.2: the downstream
rule fires on 393 additional claims, taking chain-blocked claims from 393 to 786 of 1269 non-identity
mapping claims (62% of the backlog) and vetoing the register's own `Tx(914, 71)`. That is the same
category error as the 393 count: it scores the whole backlog as if it were one proposal.

---

## ADR-12-2 — Width/domain validation is an admission-time integrity check (DG-04). Status: **ACCEPTED**

**Decision: validate an opcode against its own protocol's actual domain and valid range at admission
time. Never at resolve time. Never as a mapping feature.**

The domain facts are all in source, and today a descriptor can be admitted for a number its own namespace
cannot produce:

| Fact | Where | Why it is a defect today |
|---|---|---|
| `NetMsg.Room.RMProtocol` has `byte` underlying type (`RM_TO_User == 3`, ≤ 39) | asserted at [ProtocolSurfaceAcceptance.cs:170](file:///D:/TRTH_SERVER_20261028-main/tools/tests/ProtocolSurfaceAcceptance.cs#L170) | a `ushort` descriptor in the Room namespace can name values 256..65535 that the protocol cannot encode |
| Client RX socket rejects `wire >= 8192` | [ClientConnection.cs:440-442](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Network.Connection/ClientConnection.cs#L440) | any outer client mapping ≥ 8192 is unexercisable: the packet is dropped and the account disconnected before dispatch |
| `WriteOP` converts with `Convert.ToInt16` (signed) | [PacketWriter.cs:144-148](file:///D:/TRTH_SERVER_20261028-main/AgentServer/LocalCommons.Network/PacketWriter.cs#L144) | a `ushort` wire > 32767 throws at write time, not at admission |
| `eRoomAgentProtocol.WRAP_ROOM_REQ = 10017` | [eRoomAgentProtocol.cs:22](file:///D:/TRTH_SERVER_20261028-main/AgentServer/TRCommon.Protocol/eRoomAgentProtocol.cs#L22) | legal for the inter-server envelope, illegal as a client wire — only a domain check can express that |
| `Opcodes` / `RoomOpcodes` are `[Flags]` enums with no explicit base ⇒ `int` | [Opcodes.cs:8-9](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/Opcodes.cs#L8) | descriptor `ushort` silently truncates a namespace that is wider than it |

**Constraints that come with the decision:** it must not change RX/TX resolver semantics; the runtime pair
lists stay `Dictionary<ushort, ushort>` and the resolve path stays a single map lookup; validation can only
ever *reject more*, never admit more.

### Implementation plan (for a later increment — not this one)

1. Introduce a namespace-domain descriptor (name, owning process, underlying numeric type, inclusive valid
   range, transport: client socket / inter-server / UDP, and whether the client-wire ceiling applies).
2. Populate it from declarations, not from guesses: reflection over the real enum underlying types
   (`NetMsg.Room.RMProtocol`, `Opcodes`, `RoomOpcodes`, `eRoomAgentProtocol`, `eCommunityAgentOpcode`,
   `LBSOpcodes`) plus the two behavioural bounds already in source (`8192` socket gate, `ToInt16` writer).
3. Add an admission-time check in the offline catalog path only: a descriptor whose `RawWire`/`Logical`
   leaves its declared domain is `Rejected` with reason `out-of-domain`, and is counted separately from
   evidence rejections.
4. Record the client-wire ceiling as a domain property, so E-5's `10017` reads as *not a client opcode*
   rather than as missing evidence.

### Acceptance criteria

* A descriptor for `RMProtocol` value 256 is `Rejected` with reason `out-of-domain`; value 39 is not.
* A descriptor claiming client wire 8192 or above is `Rejected` as out-of-domain, while the same number in
  the `eRoomAgentProtocol` inter-server domain validates.
* A value > 32767 in the client TX domain is `Rejected` with the `Convert.ToInt16` reason attached.
* `run_rx_acceptance.sh`, `run_tx_collision_proof.sh` and `run_descriptor_acceptance.sh` pass **unchanged**,
  including every resolve-path case: proof that no resolver semantics moved.
* `OpcodeRxResolver`/`OpcodeTxResolver` source and the 735-entry manifest stay byte-identical; both gates
  stay `false`; both approval lists stay empty.

---

## ADR-12-3 — Namespace identity comes from a validated registry, not from strings (DG-01 first half). Status: **ACCEPTED**

**Decision: adopt a validated Namespace Registry. Namespace identity is grounded in actual protocol
declarations and ownership, not in arbitrary strings.**

Today the namespace is a free-form string: the scope test is `d.Namespace == @namespace`
([MappingAdmissionCatalog.cs:73](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/MappingAdmissionCatalog.cs#L73)),
and the register hardcodes `OuterNamespace = "OuterGameProtocol"`
([LoginPathRegister.cs:19](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/LoginPathRegister.cs#L19)).
Scope isolation is therefore only as trustworthy as a typo: an unregistered but plausible-looking namespace
string silently creates a new scope, and a mismatched one silently excludes a real mapping. This is the
mechanism that has to be trustworthy before N-4's 18 Room-surface-at-wire claims can be settled — the
offline review already refuses semantic confirmation to inner-namespace names
(`INNER_NAMESPACE` guard in [promotion_review.js:52](file:///D:/TRTH_SERVER_20261028-main/tools/promotion_review.js#L52)),
but it recognises them by prefix pattern, not by declaration.

**Boundary set now:** the registry does **not** by itself resolve DG-01's payload-position half, and it
buys nothing on chain risk — measured in Increment 9A §5.2: 0 of the 338 chain-adjacent pairs carries an
inner-namespace name, so all of them are genuinely outer-scope.

### Implementation plan

1. Declare each protocol namespace from its owning source artifact: the enum type (`Opcodes`,
   `RoomOpcodes`, `RMProtocol`, `eRoomAgentProtocol`, `eCommunityAgentOpcode`, `LBSOpcodes`), the process
   that owns it, the transport it travels on, and its numeric domain (from ADR-12-2).
2. Replace the scope string comparison with a registry lookup; an unknown namespace string is an error at
   validation time, not a new implicit scope.
3. Keep the offline tools and the catalog reading the same registry, so they cannot disagree about which
   namespace a name belongs to.
4. Re-measure N-4's 18 blocked claims against the registry and report the result; no promotion is expected
   from this change alone.

### Acceptance criteria

* A descriptor naming an unregistered namespace is refused at scope-resolution time with a named error,
  not admitted into a scope invented by the string.
* Increment 6's isolation cases keep passing: 7 foreign-namespace descriptors → `ScopeExcludedCount == 7`,
  `AdmittedCount == 1`; `AG_TO_RM_TO_User`, `eRoom_UPDATE_AVATAR_INFO`, `LBSOpcodes.HASH_CHECK_ACK`,
  `eCommunityAgentOpcode.LOGIN_REQ`, `RMProtocol` remain non-outer.
* The prefix-based `INNER_NAMESPACE` pattern is either derived from the registry or explicitly documented
  as a stand-in, with the difference reported.
* Cross-namespace number reuse stays provable: `eServer_LOGIN_OK_ACK == 2`, `eCommunityAgentOpcode.LOGIN_REQ
  == 2` and `LBSOpcodes.HASH_CHECK_ACK == 2` must not merge into one key space.

---

## ADR-12-4 — Multi-unit protocol and authorship attribution. Status: **DEFERRED**

**Decision: DG-01's payload-position / protocol-unit identity and DG-02's `AuthorProcess` vs `EmitProcess`
split remain deferred until their complete data model and evidence requirements are specified.** They are
agreed as the right shape and rejected as a pair of separate changes: a position field without author/emission
attribution reproduces B-13 in a new shape, and an authorship field without a position axis has nowhere
honest to put the value.

What is already measured, so the deferral is not a guess:

* The descriptor has no position or unit field
  ([ProtocolMappingDescriptor.cs:16-26](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/ProtocolMappingDescriptor.cs#L16));
  catalog identity is a number pair (`Key`/`Value` at `:84-85`).
* 119 outer→inner adjacent `WriteOP` pairs in 117 files, 168 inner-namespace write sites, 9 files writing
  three or more opcodes, `AG_TO_RM_TO_User` carrying an opaque inner `byte[]`, 11 `Packet.Send` files whose
  outer value is a Room-namespace member.
* The runtime translates exactly one position — first field of the outer frame (TX `packet[0]|packet[1]` at
  [ClientConnection.cs:245](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Network.Connection/ClientConnection.cs#L245),
  RX `ReadLEUInt16` at `:423`); inner envelopes switch on **unresolved** numbers at
  `:470,481,588,741,806,997,1426,1470,1594,1620`.
* DG-02's structural cause is B-13: a Room-authored, Agent-emitted packet has one `Process` field to
  describe it, and it is the wrong one.

**Entry condition for lifting the deferral** (all three, stated so a future increment can be judged):

1. A written data model covering: which field of which unit a number sits in, the unit's own identity
   (outer frame / Room envelope / Community payload / LBS payload), and how a descriptor states the
   distinction between authorship and emission.
2. Evidence for at least one multi-unit pairing that cannot be expressed today — B-13 or E-5 — with the
   wire identity proven by a source or capture artifact, not by a comment.
3. An explicit statement of whether a second translation point is ever permitted. Increment 5 §1.2's
   single-pass invariant currently forbids it; a position axis that implies re-resolution is a change to
   that invariant and needs its own approval.

Until those exist, nothing in the register, catalog or tools should grow a position or authorship field —
an under-specified position field silently collapses two units back into one key, which is today's bug with
extra structure.

---

## ADR-12-5 — Serializer-level wire identity. Status: **REJECTED** for the current architecture

**Decision: rejected, consistent with Increment 9A §5.3 option 6.** The instruction to adopt it only "if
supported by actual source evidence" fails at three independent points, each measured:

1. **No association mechanism exists.** Nothing links a serializer class to an opcode number: no attributes
   on the ~604 `NetPacket` classes, no opcode-keyed registry, no factory table; `R187237OpcodeTable` is
   referenced only by the two resolvers and by tests.
2. **The opcode argument is not a compile-time constant.** Four write sites take a variable — including
   `LobbyEmptyAck.cs:7-12`, whose `ushort ackOp` is supplied differently by 13+ callers
   (`LobbyUnhandledHandle.cs:58-152`), plus `PieroOlympicPackets.cs:46`, `UnknownCMPacket1.cs:8`, and
   `UpdateMission_ACK.cs:25` writing `(short)257` with no enum at all.
3. **One serializer is not single-valued.** 119 outer→inner pairs in 117 files, 9 files with three or more
   opcode writes, `AG_TO_RM_TO_User`'s opaque inner packet, and 11 files whose emitted outer value is a
   Room-namespace member.

It would also move translation from a value map to a producer context — a change to the approved
architecture (Increment 5 §3 option 3, already judged "architecturally right, out of scope without separate
approval") — and touch 548 files in `AgentServer.Packet.Send` plus 32 in `Packet.RoomServer`.

Reopening condition: only alongside ADR-12-4's data model, and only with a demonstrated mechanism for
declaring per-serializer wire identity that survives points 2 and 3.

---

## ADR-12-6 — What this record changes right now. Status: **NOTHING RUNTIME**

| Question | Answer |
|---|---|
| Did any resolver, catalog, descriptor or manifest file change? | No — `OpcodeRxResolver.cs`, `OpcodeTxResolver.cs`, `MappingAdmissionCatalog.cs`, `ProtocolMappingDescriptor.cs`, `R187237OpcodeTable.cs` are byte-identical to the Increment 9A commit. |
| Are RX/TX gates still OFF? | Yes — `Conf.cs:210`, `:219` both `false`; no translation key in `bin/settings.ini`. |
| Are the approval lists still empty? | Yes — `ApprovedRxEntries` (`R187237OpcodeTable.cs:768`) and `ApprovedTxEntries` (`:773`). |
| Is any mapping activated? | No — 0 active pairs, 0 promotions allowed, 0 automatic promotions. |
| Does `{1555→71, 71→914}` still fail? | Yes — TX catalog keeps `Rejected` on chain risk; the resolvers still refuse to build it. |
| What did change? | The register's four proven-wrong rows (Increment 9A §3.1), one descriptor-admission expectation and one regression-fixture selector that the register change forced. |
