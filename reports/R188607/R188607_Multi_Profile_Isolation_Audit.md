# R188607 / Multi-Profile Isolation Audit — 2026-12-17

## Inspected revision

- Repository: `Vaelith7K/Talesrunner-Thailand-Server-Emulator-2026-R187237`
- Branch: `work/r187237-room-inner-opcode-compat`
- Source revision: `2d2a500812d8117add393015b77815b69de4c567`
- Scope: AgentServer protocol profile construction, Agent RX resolver, RoomServer inner opcode translator and RoomServer profile configuration.
- This is a source-path audit; no runtime or build claim is made.

## Confirmed source facts

### AgentServer outer profile

File: `AgentServer/AgentServer.Structuring.Opcode/ProtocolProfile.cs`

- `ProtocolProfile` is an immutable object containing ProfileId, Rx resolver and Tx resolver.
- `ClientConnection` owns a readonly Profile property.
- `AgentServer/AgentServer.Network.Connection/ClientConnection.cs` creates the profile in its constructor using `Conf.ClientProfileId`, `EnableRxTranslation`, `EnableTxTranslation`, and `EnableBroadSystemMappings`.
- This correctly snapshots the selected mapping object onto each client connection and prevents a later mutable config read for each Agent packet.

However, the source comments explicitly define Strategy A as **one client version per server instance**, with the profile selected from global configuration before the listener starts. This is not yet simultaneous multi-profile admission within one server instance. Per-connection storage alone does not make it multi-profile if every connection is constructed from the same global ClientProfileId.

### AgentServer RX resolver

File: `AgentServer/AgentServer.Structuring.Opcode/OpcodeRxResolver.cs`

- The resolver instance owns its own raw-to-logical dictionary and identity set.
- Profile selection chooses either R187237 or R188607 mapping data.
- Unknown or disabled values remain unchanged; no arbitrary profile fallback is present in this resolver.
- This is a useful boundary primitive, but it is still only the outer eServer opcode resolver. It does not itself supply profile-specific packet handlers, parsers, ACK serializers, validation rules or session-state models.

### RoomServer inner profile

Files:
- `RoomServer/RoomServer.Structuring.Opcode/RoomOpcodeTranslator.cs`
- `RoomServer/RoomServer.Structuring.Opcode/R187237RoomOpcodeTranslator.cs`
- `RoomServer/RoomServer.Structuring.Opcode/R188607RoomOpcodeTranslator.cs`
- `RoomServer/RoomServer/Conf.cs`

Confirmed:
- Both profile-specific generated inner opcode tables exist.
- The dispatcher facade `RoomOpcodeTranslator` is static.
- Each call reads the process-global `RoomServer.Conf.ClientProfileId` and chooses the R188607 or R187237 translator.
- RoomServer Conf exposes one static ClientProfileId, default R188607.

This is a concrete global-profile selection boundary in RoomServer. It does not associate a profile snapshot with an individual RoomServer client/session/room. If a single RoomServer process must host clients of different profiles concurrently, this global selector cannot satisfy that requirement.

### Agent ↔ Room bridge

File: `AgentServer/AgentServer.Packet.RoomServer/RoomServerHandle.cs`

- The bridge decodes room metadata and updates shared Agent-side room/account mirrors.
- The inspected methods shown here do not carry an explicit ClientProfileId/Profile object in their signatures.
- This is not enough evidence to conclude the entire bridge is profile-unsafe; the full envelope and connection ownership path must be traced before changing it.

## Required architecture correction

The current architecture is a useful starting point for profile-selected translation, but it does not yet meet the user's required per-client multi-profile isolation.

Target model:

1. Detect/resolve the ClientProfileId at the admission boundary before profile-dependent packet parsing.
2. Create one immutable per-client profile context.
3. Keep separate profile-specific RX/TX maps, outer dispatcher, inner Room dispatcher, request parser, ACK builder/serializer, validation and protocol-specific session state.
4. Carry the profile context explicitly across Agent↔Room and any other service boundary where packet interpretation depends on the client profile.
5. Do not read a mutable process-global ClientProfileId during packet dispatch.
6. Do not use shared handler instances, cross-profile fallback, or a default-profile handler as a compatibility fallback.
7. Share only profile-neutral infrastructure and business/database services after proving their data contracts are profile-independent.
8. Preserve independent R187237 and R188607 handler namespaces. A logical opcode may be an internal identifier only; it must not route both profiles into a shared profile-dependent handler.

## Next source audit steps

1. Trace LoadBalanceServer admission and AgentServer connection creation to establish whether a reliable profile discriminator is available before profile-dependent decoding. Do not guess from packet values.
2. Trace the full Agent ClientConnection RX and TX path, including every fallback dispatcher and generic ACK map, and classify which handlers are profile-dependent.
3. Trace RoomServer's actual accepted client connection classes and the complete inner packet receive/send path. Identify where the process-global translator is called.
4. Trace Agent↔Room envelope construction/decoding and determine the minimum explicit profile metadata needed to preserve the per-client context across services.
5. Define a profile handler registry with separate R187237 and R188607 implementations before converting individual handlers. Reject unknown profiles rather than silently falling back.
6. Add static architecture acceptance tests proving profile isolation, no global profile reads in packet paths, no cross-profile handler fallback, and correct profile propagation across service boundaries.
7. Only then migrate handlers in coherent domain batches and run the complete Windows solution build.

## Non-claims

- This audit does not claim all Agent or Room handlers are shared.
- It does not claim a live mixed-profile server test has been performed.
- It does not claim any source implementation has been changed to support simultaneous mixed profiles.
- It does not claim a successful Release build or live R188607/R187237 client validation.


## Follow-up implementation status — 2026-12-17

The initial audit above is a snapshot of revision `2d2a500...`. Since then, the Room inner protocol boundary has been changed:

- Agent-to-Room room-enter, room-create and farm-entry envelopes now carry a private `PRF1` profile context.
- RoomServer stores the profile on the session Account.
- Room inner RX/TX translation now uses the owning session profile; the translator no longer reads process-global `Conf.ClientProfileId`.
- Missing/unsupported profile context is rejected/dropped instead of falling back.
- Static acceptance test `tools/tests/room_profile_session_context_acceptance.js` is added to the manual CI workflow.
- Implementation details and verification boundary: `reports/R188607/R188607_Agent_Room_PerSession_Profile_Context_Implementation.md`.

This closes the previously identified Agent-to-Room session-context gap. It does **not** close mixed-profile admission at AgentServer: Agent ClientConnection still snapshots the process-global profile, and the inspected startup has one client listener. Outer Agent RX/TX and profile-specific handler/serializer separation remain outstanding.
