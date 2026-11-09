# Task 11.7 — Architecture Decision Record

Status: FINAL (ARCHITECTURAL DECISION, read-only)
Each answer carries an evidence class. `UNKNOWN` is retained where source does not decide.

---

### ADR-1. Can one Resolver serve the whole server?

**Decision: NO.**
Evidence: RX dispatch exists in at least four separate processes/namespaces — Agent outer (`ClientConnection.cs:455`), Agent inner at nine points (`:561, :715, :779, :971, :1400, :1443, :1568, :1594, :1711`), Room eRoom (`RoomServer/AgentServer.cs:188, :570`), Community (`CommunityAgentServer/.../ClientConnection.cs:159`), LBS (`LoadBalanceHandler.cs:21`). A single resolver cannot own all of these without crossing process boundaries and incompatible framings.
Class: **ARCHITECTURAL DECISION** supported by SOURCE-VERIFIED dispatch sites.

### ADR-2. How must RX and TX be separated by process/namespace?

**Decision:** RX and TX are separate registers. RX is per inbound process and per namespace. TX is per client-facing egress process (Agent, Community, LoadBalance) plus the adjacent Relay UDP path.
Evidence: three distinct `Compile()`/encryption paths (`Agent ClientConnection.cs:233`; `Community ...:132`; `LBS ...:65`).
Class: **ARCHITECTURAL DECISION**.

### ADR-3. What metadata must a packet envelope carry?

**Decision:** at minimum `rawWire`, `logicalOpcode`, `namespace`, `producerProcess`, `profileId`, and the immutable payload. The exact carrier is **UNKNOWN** for Room↔Agent because `RM_Packet` is compiled-only.
Class: **ARCHITECTURAL DECISION** + **UNKNOWN** (carrier).

### ADR-4. Where can metadata NOT be added because of a compiled dependency?

**Decision:** inside `RM_Packet` / `NetMsg.dll` types and inside the Akka serializer binding. Both are compiled-only.
Evidence: no serializer configuration or DLL source in repo (B-03).
Class: **UNKNOWN** / **CONFIRMED (gap)**.

### ADR-5. Which paths still lack a proven Producer/Namespace?

**Decision:** LBS relay producer (B-06), Community forwarded inner namespace (B-09), Room→Agent envelope (B-03), and the 2306 logical target (C-01).
Class: **UNKNOWN**.

### ADR-6. Can a static cache survive per-connection egress transformation?

**Decision: UNKNOWN — do not assume.**
Reason: `NetPacket` instances may be shared; mutation in place would leak across connections. Any cache must be copied before per-connection transformation. No cache owner was proven.
Class: **UNKNOWN** (TX-05).

### ADR-7. When must a Profile be loaded and validated?

**Decision:** before the first dispatch that depends on it, and before any egress transformation. Current source has no profile field, so this is proposed.
Evidence: no profile/version field found on the connection; `LoginHandle.cs:109–123` replaces the account record.
Class: **ARCHITECTURAL DECISION** + **CONFIRMED (gap)** B-07.

### ADR-8. What must a Profile snapshot bind to?

**Decision:** bind immutably to the connection/session at authentication time; never re-read mutable global config per packet.
Evidence: `Conf.cs:168–195` exposes static mutable settings.
Class: **ARCHITECTURAL DECISION**.

### ADR-9. Does reload affect old connections or only new ones?

**Decision: UNKNOWN.**
No reload semantics are evidenced for existing connections. Reload must be explicitly defined before activation (B-07).
Class: **UNKNOWN**.

### ADR-10. Should Community and LBS be separate protocol boundaries from Agent?

**Decision: YES.**
Evidence: different process, framing, and offset — Community `ClientConnection.cs:157–159`; LBS `LoadBalanceHandler.cs:21`; Agent `ClientConnection.cs:455`.
Class: **ARCHITECTURAL DECISION** + SOURCE-VERIFIED.

### ADR-11. Do inner protocols require a contract per namespace?

**Decision: YES.**
Evidence: nine inner dispatch points with different read widths (Int16/Int32/byte). A shared contract is impossible without a target table.
Class: **ARCHITECTURAL DECISION** + **UNKNOWN** target tables (B-04).

### ADR-12. When is a Body Adapter required?

**Decision:** whenever the target client's body layout differs from the legacy serializer for the same operation. Because B-05 is unproven, **no adapter can be specified yet**.
Class: **UNKNOWN**.

---

## Summary Table

| ADR | Decision | Class |
|---|---|---|
| 1 | No single resolver | ARCHITECTURAL DECISION |
| 2 | Separate RX/TX per process and namespace | ARCHITECTURAL DECISION |
| 3 | Envelope metadata required; carrier UNKNOWN | DECISION + UNKNOWN |
| 4 | Compiled dependency blocks metadata inside RM_Packet/Akka | UNKNOWN |
| 5 | LBS, Community, Room↔Agent, 2306 lack producer/namespace | UNKNOWN |
| 6 | Static cache safety unproven | UNKNOWN |
| 7 | Profile before first dependent dispatch | DECISION + GAP |
| 8 | Immutable per-connection snapshot | DECISION |
| 9 | Reload semantics unknown | UNKNOWN |
| 10 | Community and LBS are separate boundaries | DECISION |
| 11 | Per-namespace inner contracts required | DECISION + UNKNOWN |
| 12 | Body adapter needed only if layouts differ; unproven | UNKNOWN |

**Implementation Readiness: NOT ACHIEVED. Task 12: NOT APPROVED.**
