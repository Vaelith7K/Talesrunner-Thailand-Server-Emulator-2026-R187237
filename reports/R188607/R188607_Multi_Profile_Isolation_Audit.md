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


## Follow-up audit — Agent listener fan-out and shared runtime state (2026-12-17)

This pass inspected the current branch's Agent listener startup, connection lifecycle, and the shared event holders. It identifies additional blockers that must be addressed before enabling a second profile listener.

### Confirmed listener and account registry coupling

1. `Form1` creates the client listener as `ServerStatus.ServerActor` using only `Conf.AgentPort`. It separately creates the RoomServer and LoadBalance actors. The inspected startup does not create a second client-facing listener.
2. `ClientConnection.CurrentAccounts` is a process-static `ConcurrentDictionary<int, Account>`, keyed by the generated session integer. Connection creation and disconnect publish online counts from this one global collection to `ServerStatus.LBServerActor`.
3. `ServerStatus.ServerActor` is a single process-static actor reference. Existing global send/broadcast paths therefore have no explicit profile target. A second listener cannot safely be introduced by only constructing another `AgentServer(endpoint, profileId)`: connection admission, global fan-out, account enumeration, online counts and logout/notification paths must first be made listener/profile aware.
4. The session integer is generated from `Session.Generate(ServerStatus.MyAgentID)`; the current source uses a process-global registry and does not attach the profile to its key. A composite identity (profile + session) or globally unique session contract must be established before splitting or sharing registries across listeners.

### Event-domain shared holders

The following event/mission holders are process-static and are loaded once during startup:

- `MissionHolder`: mission condition maps, collection mission map, daily mission definitions, quest maps, quest-event set, reload state and a mission actor reference.
- `EventPickBoardHolder`: dice-board set, event-pick-board definitions, basic-info map and HuMong pick-board data.
- `AnniversaryHolder`: anniversary action and event definitions.

These are currently global configuration/cache objects, not proof by themselves of cross-user reward leakage. Their DB source and semantics may be profile-neutral and shareable. Before multi-profile admission, each holder must be classified field-by-field as either (a) verified profile-neutral game data that may be shared, or (b) profile-specific definitions/state that must be partitioned by profile. User progress and reward claims must remain keyed to the correct account/database contract.

### Lobby Event bootstrap findings

- `LobbyHandle.Handle_ShowPage` reads a web-page type, marks account economy fields for refresh, and sends `ShowPage`. `ShowPage` only returns a configured URL for web-page types 0, 1, 2, 3, 6 and 27. It is not an Event data bootstrap packet.
- The Event/Mission UI is driven by separate request opcodes routed in `ClientConnection`: daily mission list, finished count, event mission status, optional mission info, collection mission info, mission add/remove/update/complete/reward, attendance, event pick-board, competition schedule/points, season pass and anniversary requests.
- `OnedayMission_EventStatusAck` currently documents its body as unmeasured: it echoes the group and appends 23 bytes of padding based on prior Overpop/RemainSize observations. Its own source explicitly says field meanings remain unknown. This must not be treated as a production-correct Event status serializer. Next work must recover the actual response layout from client packet evidence or disassembly before replacing the placeholder.
- `DailyMissionInfo` returns a zero 64-bit body, whereas `GetUserDailyMission_ACK` serializes the account's mission definitions and finish counts. These are different ACK paths and should not be conflated during bootstrap work.
- Attendance, Event Pick Board, Competition Event, Season Pass and Anniversary have concrete handler paths, but presence of a handler is not evidence that all request/response bodies, DB procedures, schedule gating or reward transaction semantics are complete.

### Revised safe implementation order

1. Finish the Agent admission/fan-out/account-registry design for profile-bound listeners. Do not enable a second listener until all process-global routing paths are classified.
2. Introduce profile-scoped outer dispatcher/handler/serializer selection; no shared profile-dependent handler fallback.
3. Keep verified profile-neutral event definition caches shared only after schema and source-table equivalence are established. Partition profile-specific definitions and all protocol-specific session state.
4. Recover the true Event Mission Status ACK layout. Do not extend or reinterpret the current padded placeholder by guesswork.
5. Implement and validate Lobby Event bootstrap as a request/response sequence, then proceed through Daily Mission/Event Status, Collection Helper, Season Pass and Schedule/Point/Lucky Bag.

### Verification boundary

This pass is a source inspection only. No production source was changed in this follow-up, no C# build or GitHub Actions run was performed, and no live R188607 client test was run. The findings above are architecture blockers and implementation evidence, not a claim that multi-profile admission or Lobby Event is complete.

## Follow-up implementation — Agent login session reservation (2026-12-17)

### Additional source trace
- `AgentServer/AgentServer.Packet/LoginHandle.cs` creates the authenticated Account after credential verification and inserts it into `ClientConnection.CurrentAccounts` using `TryAdd(Client.session, ...)`.
- Before this change, the boolean result from `TryAdd` was ignored. The handler could continue to send a successful `LOGIN_AUTH_ACK_THAI` even when the process-wide session registry did not accept the new Account.
- `AgentServer/AgentServer.Network.Connection/ClientConnection.cs` generates the session before login using `Session.Generate(ServerStatus.MyAgentID)`; the same static registry is read for online counts, duplicate-login checks, and disconnect cleanup.
- `AgentServer/AgentServer.Structuring/ServerStatus.cs` confirms `ServerActor` and `LBServerActor` are single static actor references.
- `AgentServer/AgentServer/Form1.cs` currently creates exactly one client listener at startup at `Conf.AgentPort`, stores it in `ServerStatus.ServerActor`, and enumerates the global Account registry for administrative actions and online counts.

### Implemented correction
File: `AgentServer/AgentServer.Packet/LoginHandle.cs`
- Construct the authenticated Account as a local candidate.
- Assign it to `Client.CurrentAccount` only after `CurrentAccounts.TryAdd` succeeds.
- If reservation fails, set the login-auth result to false, mark the connection's placeholder Account blocked, and log the duplicate session reservation with session/profile/IP context.
- The existing auth ACK now reflects the failed reservation because the result flag is changed before ACK construction.

This is a fail-closed guard for a session-key collision; it does not prove collisions have occurred, nor does it establish that the session generator is globally unique. It preserves the existing process-wide Account registry and does not enable multiple listeners.

### Acceptance coverage
- Extended `tools/tests/room_profile_session_context_acceptance.js` with a static assertion that login auth checks the `TryAdd` result, only assigns the authenticated Account after successful reservation, and marks the failed reservation path blocked.
- This is a source-level assertion only. The script has not yet been executed in this pass; no build, CI run, or live client test is claimed.

### Remaining multi-profile blockers
1. Verify the full `Session.Generate` implementation and uniqueness scope before relying on a process-wide integer key across profile listeners.
2. Replace the single-listener startup with a profile-bound listener group only after configuration explicitly maps each endpoint to one profile.
3. Preserve global account-capacity and duplicate-login semantics deliberately; route broadcasts to all listener children while keeping profile-specific packet/handler behavior inside each connection.
4. Audit every AgentServer/RoomServer/LoadBalance broadcast, reload, logout, and notification path before activating a second listener.

## Follow-up implementation — Session generator and listener routing audit (2026-12-17)

### Session generation finding

File: `AgentServer/AgentServer.Function/Session.cs`

- The previous implementation instantiated `new Random()` inside every `Session.Generate` call and immediately drew three values.
- On older .NET Framework runtimes, time-seeded `Random` instances created within the same clock tick can repeat sequences. Rapid connection acceptance could therefore produce avoidable repeated session candidates.
- Updated the generator to reuse one static `Random` protected by a lock. This removes per-connection time-based reseeding and makes concurrent calls safe.
- The generator retains the existing integer composition and ServerID byte placement. This is a collision-risk reduction, **not** a uniqueness guarantee. Random collisions remain possible; the LoginHandle fail-closed registry reservation added earlier remains necessary.

### Listener and LoadBalance routing findings

Files:
- `AgentServer/AgentServer/Form1.cs`
- `AgentServer/AgentServer/AgentServer.cs`
- `AgentServer/AgentServer.Network.Connection/ClientConnection.cs`
- `LoadBalanceServer/LoadBalanceServer/AgentServer.cs`
- `AgentServer/AgentServer.Structuring/ServerStatus.cs`

Confirmed:
1. `Conf.AgentPort2` is read from INI, but startup creates only one client listener on `Conf.AgentPort`. The second configured port is not activated by this startup path.
2. `AgentServer(EndPoint, profileId)` creates child ClientConnections with a listener-bound profile, but the process still has one static `ServerActor`, one static `LBServerActor`, and one process-wide `CurrentAccounts` dictionary keyed by an integer session.
3. Session generation is random and does not encode a profile identity. The Account registry and all online-count calculations currently aggregate across every connection in that Agent process.
4. `LoadBalanceServer.AgentServer` registers Agent actor references in `_agentClients`. It broadcasts `AccountCheckRequest`, `AccountCheckResponse`, reloads, notifications and disconnect requests to every registered Agent actor. Online totals are summed across registered Agent actors.
5. The current `AccountCheckRequest` includes Session, UID and ServerID but no ClientProfileId or unique listener identity. Simply registering two profile listeners from the same Agent process would not give LoadBalance a safe way to route a response to the originating profile listener.
6. Agent disconnect calls `LoginTrafficManager.Logout(..., bSendToAllAgentServer: true)`, removes the session from the global dictionary and publishes process-wide online counts. Any listener-group conversion must preserve exactly-once cleanup and correct aggregate counts.

### Implemented session generator correction

- `Session.Generate` now uses a single synchronized Random instance rather than constructing a time-seeded Random for each connection.
- `tools/tests/room_profile_session_context_acceptance.js` now asserts this invariant and the previously added fail-closed registry reservation.
- The generated integer format is intentionally unchanged. A future profile-aware session key must be designed with the full Agent/LoadBalance/Room protocol contract in view; this patch does not change session wire identity.

### Remaining hard blockers before a second listener

- Decide and implement a stable listener identity/profile routing contract for Agent-to-LoadBalance requests and responses.
- Decide whether Session IDs are globally unique across Agent processes or only within one Agent process; the current generator does not prove uniqueness.
- Preserve the global account capacity, duplicate-login policy and online-count aggregation while ensuring the same account check response is not incorrectly consumed by a different profile listener.
- Route process-wide broadcasts deliberately to all listener actors, but keep per-connection packet dispatch and profile-dependent serialization inside the owning listener's children.
- Audit every message type accepted by `AgentServer` and every sender/receiver path before changing Form1 startup.

### Verification boundary

GitHub source fetch confirmed the Session generator and acceptance assertion changes. The acceptance script was not executed in this pass; no C# build, CI run or live client test is claimed.


## Follow-up audit — LoadBalance request routing and listener ownership (2026-12-17)

### Source files re-fetched from the working branch

- `LoadBalanceServer/LoadBalanceServer/AgentServer.cs` (blob `f157b835f77032ebb02c6b57c705b68f3d3a15fd`)
- `AgentServer/AgentServer.Network.Connection/ClientConnection.cs` (blob `7e003cb6ea0df2c32ad23b617edf695d5e740bd9`)
- `AgentServer/AgentServer.Structuring/ServerStatus.cs` (blob `be0e61198ce4c7ec9eb88255da8c6b2e59935d91`)
- `AgentServer/AgentServer/AgentServer.cs` (blob `5041766fcaf230c85106e22c92217ec1b807c86c`)
- `AgentServer/AgentServer.Packet/LoginHandle.cs` (blob `25fd58bb34f01cf58d77a09e42347ac6f79fadff`)

### Confirmed routing behavior

1. LoadBalance registers each Agent actor in `_agentClients` keyed by the actor reference after receiving `AgentToLBSRequest`; the registration response carries only the Agent port.
2. `AccountCheckRequest` is broadcast to every registered Agent actor. `AccountCheckResponse` is also broadcast to every registered Agent actor. The inspected message-handling code does not select a destination by ProfileId or listener identity.
3. `OnlineUserUpdate` updates per-Agent actor counts and broadcasts the aggregate `TotalLoginUser` count to every registered Agent actor. This is a deliberate global aggregate and should remain global unless product semantics explicitly change.
4. Other messages including reloads, notifications, guild operations and `DisconnectUser` are broadcast to every Agent actor. These must be classified as global fan-out versus account/session-targeted messages; do not blanket-filter all messages by profile.
5. Agent `ClientConnection` still owns one process-static `CurrentAccounts` dictionary keyed by integer session. Connection construction and disconnect publish counts from that registry to the single `ServerStatus.LBServerActor` reference.
6. Disconnect calls `LoginTrafficManager.Logout(session, userId, bSendToAllAgentServer: true)`, removes the session from the shared dictionary, and then publishes online counts. Any listener-group conversion must preserve exactly-once logout and avoid removing a different listener's account when keys collide.
7. The explicit-profile `AgentServer(EndPoint, profileId)` constructor correctly creates each child `ClientConnection` with the listener's profile, and rejects an empty/invalid profile before binding. However, this constructor does not establish listener identity for LoadBalance, change the global Account registry, or replace the single static `ServerActor`/broadcast ownership model.
8. Login reservation now checks `CurrentAccounts.TryAdd` and fails authentication if the reservation fails. This is a useful fail-closed guard, but it is not a global uniqueness guarantee for the random session generator and does not solve profile/listener routing.

### Architecture decision required before implementation

- Introduce an explicit ListenerId (or equivalent immutable registration identity) at Agent listener startup and register it with LoadBalance together with the profile identity and endpoint metadata.
- Account-check requests must carry a correlation/owner identity sufficient for the response to return only to the originating listener. Do not infer ownership from ProfileId alone if multiple listeners may serve the same profile.
- Preserve broadcast semantics for truly global configuration/reload messages. For account/session-targeted operations, route by explicit owner identity or a globally unique session contract.
- Keep online totals globally aggregated if that is the intended UI/server behavior, while exposing per-listener counts internally for diagnostics and lifecycle correctness.
- Replace the single static listener reference with a listener-group abstraction only after all current send/broadcast call sites have been classified. Child connections must remain bound to their immutable ProtocolProfile.
- Decide session identity semantics explicitly: either enforce process-wide unique session IDs with collision-safe allocation, or use a composite internal key (ListenerId + Session) while preserving any legacy wire Session contract expected by RoomServer and LoadBalance.

### Implementation boundary

No listener fan-out or LoadBalance message schema was changed in this audit. Changing the LBS message contract without inspecting all producers/consumers in the NetMsg projects and RoomServer would risk breaking Agent startup, account checks and logout. The next source pass must trace `AccountCheckRequest`, `AccountCheckResponse`, `AgentToLBSRequest`, `DisconnectUser` and `LoginTrafficManager.Logout` definitions and all call sites before implementing the routing contract.

### Verification boundary

This entry records source inspection from the named branch and blob revisions above. No C# build, acceptance-script execution, CI run or live mixed-profile test was performed in this pass.


## Superseding architecture decision — single-profile runtime (2026-12-17)

The earlier sections titled **“Required architecture correction,” “Remaining hard blockers before a second listener,”** and **“Architecture decision required before implementation”** describe a multi-profile / multi-listener target. Those recommendations are **superseded and must not be implemented**. They were based on an incorrect interpretation of the deployment requirement.

### Correct target

- One running AgentServer runtime selects exactly one Client Profile at startup (for example, R188607).
- That runtime starts its existing single client-facing listener on the configured Agent port. Do not create one listener or port per profile; do not enable AgentPort2 for profile routing.
- All client connections accepted by that runtime inherit the same selected, immutable profile snapshot.
- To run another client version, start a separate server deployment/runtime with that version selected in its startup configuration. Simultaneous mixed-profile admission inside one runtime is out of scope unless the user explicitly changes this requirement.
- Keep RX/TX mappings, profile-specific dispatch, parsers, ACK construction/serialization, validation and protocol-dependent session interpretation isolated behind the selected profile. Never fall through to another profile's handler as a compatibility fallback.
- Shared process-wide Account registries, ServerActor/LBServerActor references, global online counts and broadcast paths are acceptable within this single-profile runtime when their semantics are otherwise correct. They do not need ListenerId partitioning merely to support multiple client versions across separate deployments.
- Existing LoadBalance broadcasts to registered Agent actors are cluster-wide Agent operations, not profile-selection or per-profile listener routing. Preserve their current semantics unless a separately demonstrated cluster correctness defect requires a change.
- Session collision protection and safe account lifecycle handling remain valid correctness concerns, but they do not justify adding ListenerId, composite profile/session routing, or multiple listeners. Keep the existing wire/session contract unless evidence demonstrates a real defect.

### Source evidence rechecked

- `AgentServer/AgentServer/AgentServer.cs` has an explicit-profile constructor. It validates the requested profile before binding and passes the same `_profileId` to every accepted child `ClientConnection`.
- `AgentServer/AgentServer/Form1.cs` is the startup owner and creates the one client listener; the runtime is not required to start a listener per profile.
- `AgentServer/AgentServer.Structuring.Opcode/ProtocolProfile.cs` documents Strategy A as one client version per server instance and an immutable connection snapshot. This matches the corrected deployment model.
- `AgentServer/AgentServer/Conf.cs` stores one `ClientProfileId` for the runtime. Profile selection belongs at startup, not per incoming connection.
- `LoadBalanceServer/LoadBalanceServer/AgentServer.cs` broadcasts account-check and other cluster messages across registered Agent actors and aggregates online counts. This is existing Agent-cluster behavior, not evidence that one Agent runtime needs multiple profile listeners.
- `AgentServer/AgentServer.Function/Session.cs` uses a synchronized shared Random instance. This reduces repeated time-seeded sequences but does not mathematically guarantee uniqueness; retain the fail-closed `CurrentAccounts.TryAdd` guard and assess session generation on its own merits.

### Work-plan correction

1. Remove ListenerId, listener-group, per-profile port, multi-listener fan-out and multi-profile-in-one-runtime routing from the implementation backlog.
2. Audit and enforce startup profile selection: validate the configured ID once before listener startup; reject unknown/empty IDs; ensure every child connection receives that exact profile snapshot.
3. Trace the active RX/TX and dispatch/serializer paths to verify strict isolation for the selected profile, with no cross-profile fallback or packet-path reread of mutable global profile configuration.
4. Keep shared runtime registries and global Agent/LBS actors as they are unless a concrete lifecycle or correctness bug is independently demonstrated.
5. Return to the agreed Foundation priority after this bounded profile-boundary check: Lobby Core + Lobby Event first, then the remaining account, inventory, economy and event foundations.

### Historical note

The earlier ListenerId/multi-listener recommendations remain in this document solely as an audit trail of the superseded analysis. They are not requirements, blockers, or approved implementation tasks. No additional ports, listeners, ListenerId protocol fields, or LoadBalance profile routing should be introduced for the current target.


## Startup profile snapshot implementation — 2026-12-17

### Source change
- `AgentServer/AgentServer/AgentServer.cs`: the listener now creates one immutable `ProtocolProfile` from the selected startup profile and the RX/TX/broad-mapping settings before sending `Tcp.Bind`. The same `ProtocolProfile` object is passed to every accepted `ClientConnection` child.
- `AgentServer/AgentServer.Network.Connection/ClientConnection.cs`: added a constructor accepting the immutable `ProtocolProfile` object, rejects null, and stores that exact object. The existing two-argument and string-profile constructors remain as compatibility entry points and create their own snapshots for any non-listener callers.
- This removes per-connection rereads of mutable global RX/TX/broad-mapping configuration on the normal Agent listener path. The selected profile and mapping gates are now frozen for the lifetime of that listener/runtime.

### Startup ordering confirmed
- `Form1.BeginBoot()` calls `Boot()` and returns on failure before creating the ActorSystem and client listener.
- `Boot()` reads `settings.ini`, validates `ClientProfileId` against the supported R187237/R188607 IDs, and reads the RX/TX/broad-mapping gates.
- `Form1` creates one `AgentServer` actor on `Conf.AgentPort`; no second profile listener is created. `AgentPort2` is read from settings but is not used to start another profile listener in this startup path.
- The listener constructor independently validates the selected profile through `ProtocolProfile.Create` before binding.

### Regression assertion
- Updated `tools/tests/room_profile_session_context_acceptance.js` to assert that the listener creates one profile snapshot before binding, passes that exact object to every accepted child, and that ClientConnection stores it rather than rebuilding it from global config.
- Re-fetched all three changed files from the branch after commit. Equivalent in-memory source assertions passed **6/6**.

### Verification boundary
- Commits: `73aa5a82d44d56e36e23798771242d6cc385676d` (listener snapshot), `3f60f5987e2f56faf35613886d8535b3b3fc92ee` (connection accepts shared snapshot), `6b9b35cf05687ef9e92c59185044ed01c0d5ee59` (acceptance assertion).
- GitHub fetch confirmed the committed source and test changes. The committed Node acceptance script was **not executed** in this environment; only equivalent in-memory source assertions were evaluated. No C# build, CI run or live-client test is claimed.

### Next
- Continue the bounded audit for profile-dependent handler/serializer fallbacks and any packet-path reads of global `Conf.ClientProfileId`.
- Then resume Foundation work at Lobby Core + Lobby Event; do not expand into multi-listener routing.


## GuildMatch profile-source isolation correction — 2026-12-17

### Confirmed issue
- `AgentServer/AgentServer.Packet/GuildMatchR187237Handle.cs` contained nine reads of process-global `Conf.ClientProfileId` to choose request/ACK wire IDs, protocol branches and diagnostics.
- The file currently contains both R187237 and R188607 raw-wire paths despite its R187237-specific class/file name. This is a remaining profile-handler organization issue; it must not be mistaken for fully separated profile adapters.

### Implemented correction
- Added a local `GetProfileId(ClientConnection client)` accessor and replaced all nine global profile reads with the owning connection's immutable `client.Profile.ProfileId` snapshot.
- Null/missing connection profile returns an empty ID; existing profile-specific comparisons then fail closed rather than silently selecting R187237 through global defaults.
- Updated `tools/tests/room_profile_session_context_acceptance.js` to assert that this adapter reads the connection snapshot and contains no `Conf.ClientProfileId` dependency.

### Remaining separation work
- This patch removes mutable global profile reads but does **not** complete the requested per-profile handler-file split. The shared `GuildMatchR187237Handle` still contains R188607-specific branches and is misleadingly named. Before claiming strict handler separation, split profile-specific wire parsing/dispatch/ACK serialization into distinct R187237 and R188607 adapters while sharing only proven profile-neutral guild business operations.
- Do not blindly clone the entire handler: first classify which packet layouts/ACKs are proven identical and which are version-specific. Preserve the existing provisional/unverified ACK warnings.

### Verification boundary
- Commit: `ebf27b66fd79070a3f1a4ef4c6dbd572d2ad7f72` (connection snapshot source), followed by `808b554d783e91a83f3e3873d38157d25b15ea48` (acceptance assertion).
- GitHub fetch confirmed the source and acceptance-script edits. No execution of the committed Node script, C# build, CI run or live-client test is claimed.

### Next
- Continue auditing for other packet handlers/serializers that read `Conf.ClientProfileId` or combine profile-specific parsing in one file.
- Then complete the profile adapter boundary in a bounded batch and return to Lobby Event Foundation work.


## GuildMatch parser boundary — 2026-12-17

- Extracted the R188607 occupation-rank parser into `GuildMatchR188607Handle.cs`; the R187237-named adapter no longer contains that parser implementation.
- The shared rank query/ACK operations remain in `GuildMatchHandle.cs`.
- R188607 dispatch is fail-closed: when the dedicated parser does not recognize a packet, it returns without attempting the R187237 8-byte-header parser or legacy mode parser. This prevents cross-profile fallback within this protocol handler.
- Added the new source to the explicit AgentServer project Compile list and added static acceptance assertions for the parser boundary and blocked fallback.
- Verification is source-level only. No C# build, Node acceptance execution, CI or live-client test is claimed.
- Remaining audit items include other mixed-profile handlers/serializers and the process-global profile choice inside GuildMatchProtocolTrace file naming. The latter is diagnostic routing, not a packet dispatch decision, but should be changed to use the connection/runtime profile when practical.


## GuildMatch request/ACK boundary hardening — 2026-12-17

- R188607 raw GuildMatch request IDs 561, 1378 and 191 now dispatch from `ClientConnection` to `GuildMatchR188607Handle`; the R187237 raw IDs 1306, 1642 and 920 dispatch to `GuildMatchR187237Handle`.
- Shared Get Guild Info / My Party Info operation bodies accept explicit wire IDs from the selected adapter. No profile-specific request ID is inferred from mutable global configuration in the shared operation.
- Both profile adapters reject direct calls for a connection carrying the other profile.
- Removed global profile selection from `GuildMatchGetGuildInfoAck`: the raw opcode is now an explicit constructor argument supplied by the selected adapter path. This closes a packet serializer path that previously reread `Conf.ClientProfileId` after the request had already been dispatched.
- The R187237 adapter no longer contains the R188607 occupation-rank parser or invokes the R188607 parser. R188607 unmatched protocol requests remain fail-closed.
- Static acceptance assertions were extended. Source re-fetch confirms the intended dispatch and explicit ACK opcode injection. No Node test execution, C# build, CI or live-client test has been performed.

### Remaining
- GameRoom's packed-room and GuildMatch enter-room handlers share body parsing where current source evidence indicates the same layout across both profiles; only their wire IDs differ. Keep proven shared layout logic, and audit any future wire-specific differences separately.
- GuildMatch trace file naming still reads startup global profile configuration for diagnostic filenames only; the one-profile-per-runtime design makes this runtime-consistent, and it does not select packet handlers or wire opcodes.
- Audit other serializers for any remaining profile-specific raw opcode decisions before marking this pass complete.


### RoomServer runtime Profile consistency guard (2026-12-17)
- AgentServer's `RM_SendPlayerInfo` / enter-room envelopes carry the immutable connection Profile ID under the private `PRF1` marker; RoomServer validates the marker and stores the Profile on the session Account.
- RoomServer RX resolves the session Account before translating the client inner opcode; TX uses the same session Profile. The translator itself is explicit-profile and does not read global configuration.
- Gap found and closed: the Room parser previously accepted either supported Profile even if it differed from RoomServer's own startup `Conf.ClientProfileId`. The parser now rejects that mismatch before binding the session Profile, preserving the one-Profile-per-deployment rule and catching Agent/RoomServer configuration drift.
- Static acceptance coverage now asserts the mismatch rejection. No Node execution, C# build, CI pass, or live-client test is claimed.
- Compatibility note: the generated R187237 inner-opcode table documents seven legacy enum values with no exact CSV symbol; current TX behavior intentionally leaves such values unchanged. Review those individually before changing the fallback policy.


### Fail-closed Room TX mapping (2026-12-17)
- RX translation is already fail-closed. The audit found TX was asymmetric: when a logical opcode had no mapping for the session Profile, RoomServer logged a warning but returned the original logical packet, potentially leaking a legacy enum value to the client.
- Changed the unmapped TX path to return null after logging. Both NetPacket sends marked as room-inner and raw byte-array room-inner sends pass through this method, so unsupported output is dropped before wrapping/forwarding.
- Updated the R187237 translator header count to 8 unmapped enum members (267 enum symbols, 259 mapped symbols).
- Static acceptance now checks that unmapped TX is dropped. Runtime/build validation remains outstanding.


### Unmapped Room opcode classification — 2026-12-17

The eight unmatched legacy enum members were checked against the R188607 opcode TSV and the corresponding RoomServer handlers/serializers. They are not a blanket request to add eight translator rows:

| Legacy enum symbol | Classification | Decision |
|---|---|---|
| `eRoom_SURVIVAL_RANDOM_GAMEOVER_NOTIFY` | **Active Room-inner TX.** `RandomGameOver_Die2` emits it with `WriteRoomOpcode`, reached from `NormalRoom.RandomGameOverNotify`. The R188607 TSV has no same-name notify symbol; it has separate checkpoint and race-length request/ACK symbols only. | Keep unmapped and fail closed. Do not alias it to checkpoint ACK (the legacy numeric value 1297 is shared by that different enum member) or infer a replacement from nearby numbers. Requires packet capture/client evidence to identify a valid R188607 equivalent. |
| `eServer_FARM_CRAFT_PROTOCOL` | **Outer packet, not Room-inner.** Farm-craft serializers call `ns.WriteOP(RoomOpcodes.eServer_FARM_CRAFT_PROTOCOL)`, not `WriteRoomOpcode`. R188607 TSV contains `eServer_FARM_CRAFT_PROTOCOL` at wire opcode 2158. | Exclude from Room-inner translator. Its normal outer-opcode path must be audited separately if profile translation is required there. |
| `eRoom_EnterEvent` | Legacy Tower Event enum name. Current `TowerEvent.cs` sends `TowerEvent_Enter_ACK`, whose serializer writes `eServer_TOWER_OF_ORDEAL_EVENT_ENTER_ACK` using `ns.WriteOP`. | Do not add a Room-inner alias; Tower Event is using the outer server-opcode family. |
| `eRoom_GetBox`, `eRoom_GetBox2`, `eRoom_GiveUP`, `eRoom_UserGetItemInfo` | Legacy Tower Event enum names. Current handler responses use the `eServer_TOWER_OF_ORDEAL_EVENT_*` serializers with `ns.WriteOP`; the R188607 TSV has distinct outer request/ACK entries for get item, quiz box, give-up and box-list operations. | Exclude from Room-inner translator. Preserve outer opcode handling and verify request dispatch in the outer packet router as a separate audit. |
| `eRoom_RX_1824` | No active serializer/handler use was found in the targeted source paths inspected in this pass. | Leave unmapped; do not invent an alias. Retain as unresolved legacy enum until a concrete call site or capture is found. |

This classification supersedes earlier notes that treated all eight entries as generic legacy values or suggested preserving unmapped TX packets. The fail-closed TX change remains correct: the active RandomGameOver notify currently has no proven R188607 wire mapping and is dropped rather than leaking legacy opcode 1297. The Farm Craft and Tower Event entries are not candidates for this Room-inner translator because their observed serializers use the outer opcode writer.

Scope limitation: this was a targeted classification of the eight unmatched symbols and their directly related handlers/serializers, not yet a complete repository-wide enumeration of every `WriteRoomOpcode` call site. Continue the serializer scan before declaring the Room TX audit complete. No opcode mappings were added in this pass.


### Correction — aliased Room logical opcode 1297 (2026-12-18)

A deeper serializer audit found a semantic collision missed by the prior unmatched-symbol classification. `RoomOpcodes.cs` contains two distinct enum symbols with the same numeric value:

- `eRoom_SURVIVAL_RANDOM_GAMEOVER_CHECK_POINT_ACK = 1297`
- `eRoom_SURVIVAL_RANDOM_GAMEOVER_NOTIFY = 1297`

The generated profile TX dictionaries are keyed by the numeric legacy opcode. Both profiles already have a mapping for logical 1297, but that mapping is specifically the checkpoint ACK:

- R187237: logical 1297 -> wire 1494
- R188607: logical 1297 -> wire 988

Therefore the earlier note that the Notify packet would be dropped by the unmapped-TX path was incorrect. Before this correction, `RandomGameOver_Die2` could be silently serialized as the Checkpoint ACK wire opcode. This is a semantic packet corruption, not a missing numeric mapping.

#### Implemented correction
- `NetPacket` now carries an optional semantic `RoomOpcodeSymbol` alongside the logical ushort, and exposes a symbol-aware `WriteRoomOpcode(ushort, string)` overload.
- `RandomGameOver` explicitly labels its packet as `eRoom_SURVIVAL_RANDOM_GAMEOVER_CHECK_POINT_ACK`.
- `RandomGameOver_Die2` explicitly labels its packet as `eRoom_SURVIVAL_RANDOM_GAMEOVER_NOTIFY`.
- `Account.TranslateRoomInnerTx` now rejects logical opcode 1297 unless the semantic symbol is exactly the checkpoint ACK. The Notify packet is dropped because no matching profile wire symbol has been proven. Raw byte-array sends carrying 1297 are also dropped because they have no semantic identity.
- Existing numeric mapping remains unchanged for the proven checkpoint ACK. No guessed wire mapping was added for Notify.
- The static acceptance script now asserts symbol metadata propagation, explicit serializer identities, and fail-closed behavior for Notify/unlabelled raw bytes.

#### Broader serializer scan
- Enumerated all 234 C# files under `RoomServer/RoomServer.Packet.Send`; direct `WriteRoomOpcode` call sites were inspected across the set.
- Inspected the RoomServer packet handler, internal RoomServer packet and Account/NormalRoom source paths; no additional `WriteRoomOpcode` call sites were found outside the serializer directory.
- The enum has 268 entries and exactly one duplicated numeric value: 1297. This establishes the known numeric alias set in the current `RoomOpcodes.cs`.
- Dynamic `GameRoom_RoomOptionAck` continues to receive a logical opcode from its caller; its normal title/password/item/step-on ACK values are distinct. Any future caller passing an aliased logical value must supply semantic identity through the new overload.

#### Verification boundary
- GitHub source re-fetch confirms the changed NetPacket metadata, Account guard, both explicit serializer labels, and acceptance assertions.
- Static source assertions were inspected only; the Node acceptance script was not executed. No C# build, CI, or live-client test is claimed.
- Remaining unknown: the correct R188607 wire opcode for Random Game Over Notify. Resolve only from a client opcode table entry or packet capture proving the same semantic event; do not alias to Checkpoint ACK.


### Outer TX collision — RoomServer Farm Craft opcode (2026-12-18)

Following the Room-inner serializer scan, the outer packet path was traced end-to-end for Farm Craft. This revealed a separate R188607 outer-TX namespace collision:

1. RoomServer Farm Craft serializers `FarmCraft_ModifyFarmMapOK`, `GetFarmCraftMapData`, and `GetCurrentMapFarmCraftItem` write `RoomOpcodes.eServer_FARM_CRAFT_PROTOCOL` with `ns.WriteOP`. The RoomServer enum currently assigns this symbol logical value **2166**.
2. `RoomServer.Account.SendAsync(NetPacket)` forwards this outer packet to AgentServer without applying the Room-inner translator.
3. AgentServer `ClientConnection.SendAsync(byte[])` calls `EncryptPacket(packet, true)`, which resolves the first ushort through the connection's Profile TX resolver.
4. R188607's outer opcode manifest assigns logical **2166** to the different symbol `eServer_TRIPLE_BBOB_PROTOCOL`, mapping it to wire **2174**. The broad R188607 resolver is built from the full `R188607OpcodeTable.All` list.
5. The R188607 TSV identifies `eServer_FARM_CRAFT_PROTOCOL` at wire **2158**. That symbol is absent from the AgentServer outer `Opcodes.cs` enum and from both AgentServer outer opcode tables.

Therefore, with R188607 broad TX translation active, the three RoomServer Farm Craft outer packets are at risk of being rewritten from logical 2166 to wire 2174 (Triple Bbob) instead of Farm Craft wire 2158. This is a distinct namespace collision: the same numeric value is being used by RoomServer's Farm Craft outer symbol and AgentServer's R188607 Triple Bbob logical symbol. The R187237 table has Triple Bbob as identity 2174, and the currently approved R187237 TX set does not map 2166, so this specific collision is R188607-specific.

#### Evidence and scope
- `RoomServer/RoomServer.Packet.Send/FarmCraft_ModifyFarmMapOK.cs`, `GetFarmCraftMapData.cs`, and `GetCurrentMapFarmCraftItem.cs` write the Farm Craft outer opcode.
- `RoomServer/RoomServer.Structuring.Opcode/RoomOpcodes.cs` and the byte-identical AgentServer RoomOpcodes copy declare Farm Craft as 2166.
- `AgentServer/AgentServer.Network.Connection/ClientConnection.cs` outer byte-array send calls `EncryptPacket(packet, true)`; that method resolves the leading opcode through `Profile.Tx.Resolve`.
- `AgentServer/AgentServer.Structuring.Opcode/R188607OpcodeTable.cs` contains `eServer_TRIPLE_BBOB_PROTOCOL` raw 2166 -> logical 2174; `R188607BroadTestMappingSet` inverts all manifest entries for TX.
- `tools/trgame_client_opcodes_R188607.tsv` contains `eServer_FARM_CRAFT_PROTOCOL` raw wire 2158. The R187237 TSV contains it at 2166.
- Tower Event is different: its requests are explicitly dispatched by outer `eServer_TOWER_OF_ORDEAL_EVENT_*` cases in ClientConnection, and the two outer manifests contain the corresponding names. Its old `eRoom_*` aliases are not Room-inner mappings.

#### Do not patch by numeric substitution
Adding Farm Craft as another outer mapping with logical 2166 would create a duplicate logical key and fail resolver construction (or be semantically ambiguous). A correct fix needs a distinct shared internal logical ID for Farm Craft (or an equivalent explicit semantic envelope) and profile-specific TX entries: R187237 wire 2166, R188607 wire 2158. Any such change must preserve the R187237 owner-approved TX activation boundary; do not silently widen `ApprovedTxEntries`. No code mapping was added in this pass.

Verification: source paths and table rows were re-fetched from the branch and traced statically. No Node acceptance execution, C# build, CI, or live-client validation is claimed.


## Farm Craft dual-boundary Profile mapping — 2026-12-18

### Evidence and actual packet paths

`eServer_FARM_CRAFT_PROTOCOL` is declared in `RoomServer/RoomServer.Structuring.Opcode/RoomOpcodes.cs` as logical opcode `2166`. The exact native client values are now confirmed from both profile CSV sources:

| Profile | Native wire | Shared logical |
|---|---:|---:|
| R187237 | 2166 | 2166 |
| R188607 | 2158 | 2166 |

This symbol crosses **two distinct boundaries**, which explains why inspecting only its enum namespace gave an incomplete answer:

1. **Client → RoomServer (packed Room RX).** The client sends its inner packet in the profile-specific packed Room outer envelope (R187237 outer 1885; R188607 outer 824). `GameRoomHandle.Handle_PackedRoomWrap` forwards the inner bytes as `RM_Packet`. `RoomServer.AgentServer.Handle_RoomPacket` resolves the inner opcode with the session's `ProtocolProfileId` through `RoomOpcodeTranslator.TryTranslateRx`, then dispatches `RoomOpcodes.eServer_FARM_CRAFT_PROTOCOL` to the FarmCraft subcommand switch. Before this change, the missing Room RX mapping caused this request to be dropped fail-closed.
2. **RoomServer → Client (outer TX).** The FarmCraft response serializers `GetFarmCraftMapData`, `FarmCraft_ModifyFarmMapOK`, and `GetCurrentMapFarmCraftItem` call `ns.WriteOP(RoomOpcodes.eServer_FARM_CRAFT_PROTOCOL)`; they do not call `WriteRoomOpcode`. Consequently `Account.SendAsync(NetPacket)` does not wrap them in the private RMI envelope or use Room-inner TX. It forwards raw bytes to AgentServer, whose non-RMI receive branch calls `ClientConnection.SendAsync(byte[])` and the Profile-selected outer `Profile.Tx.Resolve`. This boundary needs the AgentServer outer TX mapping. The AgentServer-side ShopBuy serializer uses the same logical symbol.

### Implemented mappings

- Added shared logical enum symbol `eServer_FARM_CRAFT_PROTOCOL = 2166` to AgentServer `Opcodes.cs`. The declaration has no trailing inline comment so both table generators parse it.
- **R187237 Agent outer table:** identity row `2166 -> 2166`; no approval-list pair is needed for identity.
- **R188607 Agent outer table:** `2158 -> 2166` RX and `2166 -> 2158` TX. Both are explicit entries in the Profile's approved lists and remain gated by the runtime RX/TX translation flags.
- **R187237 Room inner table:** identity RX/TX `2166 <-> 2166`.
- **R188607 Room inner table:** RX `2158 -> 2166`; TX `2166 -> 2158`.
- Room translator count is now 260 symbols per Profile (259 exact `eRoom_*` matches plus the FarmCraft cross-namespace alias), 520 RX/TX dictionary pairs per Profile.

### Generator and manifest integrity corrections

- Fixed `tools/gen_r187237_opcode_table.js` to read `csv/archive/R187237/trgame_unpacked_opcode.csv`. It previously read the R188607 current CSV despite its R187237 header, which could silently regenerate the wrong wire numbers.
- Exact comparison against the archived R187237 CSV found one additional stale omission, `eServer_MISSION_USER_MISSION_UPDATE_FAILED_ACK` (`1841 -> 257`); restored it to the R187237 generated table.
- R187237 Agent manifest now has 738 rows: 104 identity and 634 reshuffled.
- R188607 Agent manifest now has 729 rows: 18 identity and 711 reshuffled. Its generator also preserves the pre-existing reviewed Game Option alias (`1652 -> 653`) instead of dropping it on regeneration.
- Updated generator mutation mirror to copy the archived R187237 CSV and updated acceptance expectations for both manifests and FarmCraft paths.

### Verification boundary

Static source/table consistency checks passed for the evidence-derived values, generated-table row sets, mapping uniqueness, Profile-specific Room RX/TX pairs, and updated acceptance assertions. The Node acceptance scripts, generator execution, C# build, CI, and live-client test have **not** been run in this environment. Do not treat source inspection as runtime validation.


## Room opcode collision and serializer-boundary audit — 2026-12-18

A full enum-level check was performed after the FarmCraft dual-boundary mapping was implemented:

- `RoomOpcodes.cs` contains 268 declarations: 266 `eRoom_*` symbols, `eRoomProtocol_WRAP`, and the cross-namespace `eServer_FARM_CRAFT_PROTOCOL` alias.
- Exactly one duplicate logical numeric value exists: **1297**, shared by `eRoom_SURVIVAL_RANDOM_GAMEOVER_CHECK_POINT_ACK` and `eRoom_SURVIVAL_RANDOM_GAMEOVER_NOTIFY`.
- Both corresponding serializers pass explicit semantic symbols to `NetPacket.WriteRoomOpcode(logicalOpcode, logicalSymbol)`. `Account.TranslateRoomInnerTx` only permits the proven checkpoint-ACK mapping and drops the notify or unlabelled 1297 packet. No other duplicate numeric value was found.
- R187237 has 259 exact `eRoom_*` mappings plus the FarmCraft alias. Seven symbols intentionally remain unmapped: `eRoom_SURVIVAL_RANDOM_GAMEOVER_NOTIFY`, `eRoom_EnterEvent`, `eRoom_GetBox`, `eRoom_GetBox2`, `eRoom_GiveUP`, `eRoom_UserGetItemInfo`, and `eRoom_RX_1824`. No guessed mappings were added.
- The FarmCraft serializer path remains distinct from packed Room-inner TX: its three RoomServer serializers use ordinary `ns.WriteOP`, while normal Room-inner serializers mark packets with `WriteRoomOpcode`. Do not collapse these paths.

This addendum supersedes the earlier provisional FarmCraft notes in this report that stated its serializer/forwarding path was not located or that the FarmCraft mapping was absent. The later **Farm Craft dual-boundary Profile mapping** section is the current evidence-backed status.

Verification remains source-level only. No Node acceptance execution, C# build, CI, or live-client validation is claimed.


## Complete RoomServer packet serializer inventory — 2026-12-18

All **234** C# files under `RoomServer/RoomServer.Packet.Send` were scanned for `WriteRoomOpcode` and direct `WriteOP` packet-opcode writes.

- Room-inner serializers consistently mark their logical opcode with `WriteRoomOpcode`, feeding the owning session's Profile-specific Room-inner TX translation.
- The only direct `WriteOP(RoomOpcodes.eServer_FARM_CRAFT_PROTOCOL)` exception is the three FarmCraft response serializers already documented above. These are outer FarmCraft protocol packets and correctly use the separate AgentServer outer TX boundary; they are not an unmarked Room-inner send.
- The 69 distinct outer `Opcodes.eServer_*` symbols found in this serializer inventory were cross-checked against AgentServer `Opcodes.cs` and both Profile opcode tables. **All 69 are present in the shared enum, R187237 table, and R188607 table.** No missing outer symbol was found in this inventory.
- All four dynamic `GameRoom_RoomOptionAck` call sites were checked. They explicitly pass the logical Room symbol for title, password, item mode, and stepping mode ACKs, so dynamic construction does not bypass Profile-aware TX translation.

No new mapping change was justified by this inventory. The seven unmatched Room enum members remain fail-closed pending evidence; the duplicate 1297 Notify remains intentionally dropped. Verification is source/static inspection only; no Node acceptance run, C# build, CI, or live-client validation is claimed.


## Room dispatch versus Profile RX mapping audit — 2026-12-18

Compared all **118** `case RoomOpcodes.*` labels in `RoomServer/RoomServer/AgentServer.cs` with the R187237 and R188607 Room RX translators:

- **112** cases are mapped in both Room Profiles.
- The remaining **six** are not missing Room mappings. Five legacy Tower Event aliases share their numeric values with outer AgentServer request symbols: `eRoom_EnterEvent=2104`, `eRoom_GetBox=2106`, `eRoom_GetBox2=2108`, `eRoom_GiveUP=2109`, and `eRoom_UserGetItemInfo=2111`. The sixth, `eRoom_RX_1824=2213`, aliases outer `eServer_SUBJECTKING_QUESTION_REQ`.
- `ClientConnection` has dedicated outer dispatch cases for all six requests. The outer Profile RX tables translate R188607 native opcodes to these shared outer logical IDs; R187237 retains identity values. The old RoomServer switch labels are therefore duplicate legacy aliases and cannot be reached through the current fail-closed Room RX translation.
- These six symbols must remain excluded from Room translators. Adding them would incorrectly conflate outer packets with packed Room-inner packets or create duplicate dispatch paths.

All 118 dispatch labels are now classified: 112 true Room-inner cases and six outer-protocol aliases. Source inspection only; no Node acceptance execution, C# build, CI, or live-client validation is claimed.


## Game Result Room-inner TX boundary defect — fixed 2026-12-18

### Finding

The two Room result builders, `GameModeHandle.GenResult_ForMiniGameMode` and `GameRoomEvent.GenResult`, construct a byte array beginning with logical `eRoom_GAME_RESULT_RANK=96`. Both send it through `GameRoom_GameResult2`. That serializer previously copied the entire byte array into an ordinary, unmarked `NetPacket`.

Because `Account.SendAsync(NetPacket)` only applies Room-inner translation and RMI wrapping when `IsRoomOpcodePacket` is true, this payload bypassed the Room session Profile mapping and was forwarded as if it were an outer packet. The required native Room wire opcodes are **1006 for R187237** and **924 for R188607**, not logical 96.

### Fix

`GameRoom_GameResult2` now marks `eRoom_GAME_RESULT_RANK` with `WriteRoomOpcode` and copies only the original payload body (offset 2 onward). The logical opcode is emitted once by the marker method; the rest of the generated payload remains byte-for-byte unchanged. Both mini-game and standard game-result paths continue to use this serializer.

Added static acceptance assertions for the marked opcode, body-only copy, and both call sites. No opcode mapping table changes were needed.

Verification is source-level only. The Node acceptance script has not been executed; no C# build, CI, or live-client test has been run.


## Lobby Event packet-schema blockers and request guard — 2026-12-18

- Event Mission Status logical request 205 is routed to `UnknownHandle.Handle_FF5602`. The handler now rejects missing-account or truncated requests with fewer than four body bytes; it no longer invents group=0. Valid requests retain the observed-length response.
- Event Status ACK remains **not schema-verified**. The current group+23-byte tail yields a 29-byte packet, matching the observed parser consumption from the oversized probe; the exact meaning and population of the 23 tail bytes remain unknown. The current padded response is a probe-compatible placeholder, not a completed event implementation.
- Collection Helper logical request 1747 -> ACK 1976 is intercepted in `PackedAckMap` and emits a generic one-int empty ACK. It has no account-backed mission data. Do not substitute the separate Collection Mission data source (`EssenCollectionMissionInfo`, logical request 1083) or the separate Item Collection renewal protocol.
- Login event/quest bootstrap currently mixes a DB-derived active quest list (`QuestEventNotify_ACK`) with a fixed four-ID lobby event notify and a nine-zero-byte Lobby Quest User Info message. Their client-side field semantics have not been verified for R188607; preserve them as distinct messages until client evidence is available.
- Acceptance script now statically checks the malformed-request guard and explicitly asserts the unresolved ACK/stub status. No Node execution, C# build, CI, DB runtime, or live-client validation performed.


## Lobby Quest Event Notify now data-driven — 2026-12-18

The R186937 reference implementation supplied a directly reusable data contract for the separate Lobby Quest Event Type Notify (not the Event Mission Status request): active event types come from `essenlobbyquesttypeinfo`. R188607 now loads distinct `fdQuestType` values where `fdActive=1`, DB `NOW()` is within `fdStartTime` and `fdEndTime`, and `fdQuestType` is 1-3. Type 4 is excluded as the client enum's Max sentinel. The loader runs during `MissionHolder.LoadMissionDataInfo`; `GetLobbyQuestEventNotify` serializes the active count and values instead of a fixed list 1-4. Static acceptance assertions cover the query filters and serializer. This does not establish the Event Mission Status ACK schema or Collection Helper user data schema. No runtime DB or live-client validation was performed.
