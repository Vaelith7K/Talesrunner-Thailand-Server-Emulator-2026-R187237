# Task100 — R187237 GuildMatch Server Join and Match Action Integration

**Branch:** `work/r187237-room-inner-opcode-compat`  
**Scope:** Continue server-side GuildMatch work after the ACK1991 reserved-ID lifecycle. Build and live testing are intentionally deferred until the server changes are consolidated, per user direction.

## Implemented in this pass

### 1. Raw80 reservation concurrency and cleanup

- Raw80 JoinBtn1 reservation and lobby-handshake consumption now execute under `Account.GuildMatchWaitingRoomLock`.
- Concurrent Raw80 callbacks for the same account cannot allocate competing GuildMatchRoomIDs.
- Duplicate Raw80 requests reuse the existing reservation.
- Entry success, leave, room-create failure, synchronous forward failure, and account room reset now clear the pending reservation and handshake state under the same account lock, avoiding races with a retry.
- Updated the Task99 acceptance source assertion and Task99 report.

### 2. GuildMatchRoomID namespace across AgentServer processes

A review found that a plain per-process counter starting at 1 could collide when more than one AgentServer connects to the same RoomServer. The allocator now uses the RoomServer-assigned AgentID as an 11-bit namespace and a local atomic 20-bit sequence:

`GuildMatchRoomID = (AgentID << 20) | sequence`

This remains a positive Int32, is carried as the low DWORD under the existing PartyID high DWORD 1, and gives each AgentServer connected to the same live RoomServer a separate ID range. Invalid AgentID or sequence exhaustion fails closed. The scheme relies on RoomServer's existing monotonic AgentID assignment while its active room set exists; it is not a durable database sequence.

### 3. Raw1469 Match Action route

Client evidence in Task57 establishes an exact 10-byte body: Int16 status + Int64 PartyID. Status values 0–3 are documented by the caller/status inventory; status 3 is the RoomKind79 PartyID cancel path, status 0 is the ApplyBtn/TeamList path, and status 1/2 are the Accept dialog Yes/No paths.

The old AgentServer parser reads only Int16 + Int32 and is not used for the R187237 client packet.

A dedicated `Handle_MatchActionRequest` now:

1. Requires exactly 10 body bytes.
2. Reads the complete Int16 status and Int64 PartyID.
3. Accepts only the observed status range 0–3.
4. Requires canonical PartyID high DWORD 1 and a positive low DWORD in the supported Int32 room-key range.
5. Requires the caller to be in a valid RoomKind79 room mirror with matching guild and RoomServer identity.
6. Resolves the low DWORD to exactly one RoomKind79 room mirror on the same RoomServer.
7. Rejects unknown, stale, ambiguous, cross-RoomServer, self, and same-guild targets.
8. Forwards the validated target key through the existing internal `RM_ChooseGuildForMatch` message. The legacy RoomServer status handling and serializers remain unchanged.

The resolver does not assume the selected PartyID is the caller's own ACK1991 PartyID. It resolves the exact PartyID supplied by the Client against live room mirrors.

### 4. Packed inner Match Action request 1266

The Client also sends packed outer 1885 / inner 1266 for nonzero Match Action statuses. Its body is Int16 status + Int64 PartyID from Network Manager +0x9450. AgentServer now validates this packet before forwarding:

- Exact 10-byte body and status 1–3.
- Canonical PartyID high DWORD 1 and positive low DWORD.
- Low DWORD must match the current RoomKind79 room mirror, whose guild must match the account.
- The current room mirror and account must belong to the same RoomServer. The room mirror is authoritative; the asynchronously updated account-side GuildMatch ID is not an extra gate.

The inner request is forwarded unchanged only after those checks pass. This prevents RoomServer's legacy Int32 read from receiving an arbitrary or stale qword. Status 0 does not use this inner request path.

### 5. RoomServer route and disconnect safety

- AgentServer stores RoomServer routes in a `ConcurrentDictionary`, watches each connected RoomServer actor, and unwatches a replaced actor. On actor termination it removes the dead route and purges all room mirrors belonging to that RoomServer.
- Raw80 now withholds ACK1991 when no RoomServer actor is connected.
- Raw1469 verifies the caller's exact RoomServer actor still exists before forwarding the selected PartyID.
- Packed inner 1266 verifies the same route before forwarding the current PartyID.
- Client disconnect clears the pending reservation, create-pending flag, and lobby-handshake state under the account lock before the account is removed from the active session table.
### 6. Atomic RoomServer pair acceptance

RoomServer can receive GuildMatch actions from multiple AgentServer actors. The previous status-1 path validated both waiting rooms and then changed the target room from kind 79 to kind 81 without a shared lock. Two simultaneous accepts could therefore race and both attempt to claim the same rival room.

A RoomServer-wide `GuildMatchPairingLock` now serializes the complete ChooseGuildForMatch validation and state transition. The second request re-reads the room states after acquiring the lock and is rejected if the target has already transitioned to kind 81. Existing serializers and status behavior are unchanged.

### 7. Raw dispatch and diagnostics

- ClientConnection intercepts raw 1469 before the legacy logical-opcode switch and routes it to the dedicated parser.
- Raw 920 remains in the generic withheld-stage path.
- Raw 1469 handler milestones remain in the metadata-only trace allowlist; no packet body is added to event details.
- Updated the dedicated Raw1469 source-contract test and raw-dispatch regression assertions.
- Updated Task57 and Task59 to mark the earlier fail-closed decision as superseded by the constrained resolver.

### 8. Raw295 paired-room entry path

Raw295 is already intercepted at the raw-wire boundary and routed to `GameRoomHandle.Handle_EnterRoomForGuild`. The handler uses the proven three-Int32 + length-prefixed string + Int64 PartyID body:

- Field 2 remains diagnostic-only; it is never used as a room-session routing key.
- PartyID must match the account's remembered source GuildMatchRoomID and source RoomServer.
- The target must be the unique RoomKind81 mirror whose `RivalGuildMatchRoomID` points back to that source and whose `RivalGuildNum` matches the authenticated account's guild.
- The request is forwarded through the ordinary `RM_PlayerEnterRoom` path to the resolved target.
- The Client's observed `4321` placeholder is normalized to empty only for a passwordless RoomKind81 target; all other password checks remain unchanged.

The UserEnterRoomOK callback now captures the pending reservation before clearing it. If the room mirror has not yet arrived on its separate actor path, that reservation supplies the source identity and RoomServerID. This closes the immediate-leave race that could otherwise leave Raw295 without a remembered source identity.

### 9. Existing ACK1991 room identity lifecycle retained

- AgentServer reserves the GuildMatchRoomID before ACK1991.
- The same ID is appended to the internal AgentServer-to-RoomServer create message.
- RoomServer materializes that exact ID on the RoomKind79 room.
- MyPartyInfo publishes the same high-DWORD/low-DWORD PartyID.

## Files changed in this pass

- `AgentServer/AgentServer.Packet/GuildMatchR187237Handle.cs`
- `AgentServer/AgentServer.Network.Connection/ClientConnection.cs`
- `AgentServer/AgentServer.Structuring/Account.cs`
- `AgentServer/AgentServer/RoomServer.cs`
- `AgentServer/AgentServer.Packet/GameRoomHandle.cs`
- `AgentServer/AgentServer.Packet.RoomServer/RM_SendPlayerInfo.cs`
- `AgentServer/AgentServer.Structuring/Rooms.cs`
- `AgentServer/AgentServer.Network/GuildMatchProtocolTrace.cs`
- `RoomServer/RoomServer.Packet/GameRoomHandle.cs`
- `RoomServer/RoomServer.Packet/GuildMatchHandle.cs`
- `tools/tests/guildmatch_match_action_request_body_acceptance.js`
- `tools/tests/guildmatch_r187237_raw_dispatch_acceptance.js`
- `tools/tests/guildmatch_party_id_raw_dispatch_acceptance.js`
- `reports/Task56/Task56_R187237_GuildMatch_ActionNotify_Conditional_Body.md`
- `reports/Task57/Task57_R187237_GuildMatch_MatchAction_Request_1469_Body.md`
- `reports/Task59/Task59_R187237_GuildMatch_PartyID_Lifecycle_and_Status_Inventory.md`
- `reports/Task98/Task98_R187237_Raw295_Account_Scoped_Source_RoomServer_Binding.md`
- `reports/Task99/Task99_R187237_GuildMatch_ACK1991_Reserved_ID_Lifecycle.md`

## Validation status

- JavaScript syntax parsing: PASS for the updated acceptance scripts.
- Source-contract inspection: completed for the Raw80 lock, AgentID-partitioned PartyID namespace, Raw1266/Raw1469 exact bodies, canonical PartyID guards, unique same-RoomServer resolution, Raw295 paired-target resolution, and internal RM_CreateRoom_REQ framing.
- Actor lifecycle review: RoomServer routes are death-watched; termination removes the route and stale room mirrors. Pair acceptance is serialized across AgentServer actors.
- C# Build: **not run**, intentionally deferred until the server-side change set is consolidated.
- Full acceptance execution: **not run**.
- Live Client test: **not run**.

## Remaining server-side review before the single build/test pass

1. Source review confirmed normal `RemoveRoom` messages and RoomServer actor termination both remove AgentServer room mirrors; the exact RM_CreateRoom_REQ tail is guarded at five bytes (reserved Int32 + sequence byte).
2. Keep the legacy RoomServer status 0/1/2/3 notification behavior unchanged until the Client action callback and real state transitions are validated together; the new Raw1469 route validates IDs and the pairing lock prevents double-claim races, but neither rewrites those business semantics.
3. The reservation remains reusable if the Client retries Raw80 before creating a room; create failures, leave, entry, reset, and disconnect clear it. A lost RoomServer response after a one-way internal forward still requires runtime observation; no speculative timer/retry was added.
4. Then run one consolidated AgentServer + RoomServer build, fix all compile issues together, run the acceptance suite, and only then begin live Client testing.

No successful build or runtime behavior is claimed by this report.

## 10. Final source-only integration review

A follow-up review of the current branch confirmed:

- The updated `RM_SendPlayerInfo` constructor has exactly two in-repository call sites in `AgentServer/AgentServer.Packet/GameRoomHandle.cs`: the normal room-create path passes the captured reservation, and quick-join passes zero. RoomKind79 is rejected by the serializer if no positive reservation is supplied.
- `RoomServerList` consumers use concurrent-dictionary-compatible operations (`Count`, `Values`, `TryGetValue`, `ContainsKey`, and the indexer); no remaining `.Add` or `.Remove` call sites were found in the reviewed route-management code.
- RoomServer's RoomKind79 internal parser consumes the reservation only after the fixed room fields and requires exactly five bytes to remain (Int32 reservation + final sequence byte). The matching serializer appends those fields in that order.
- The RoomServer pair-accept lock covers account lookup, both-room validation, the RoomKind79→81 transition, rival identity assignment, and all corresponding notifications. This prevents two concurrent status-1 requests from both claiming the same waiting room.
- The legacy RoomServer behavior is intentionally unchanged for statuses other than 1: it emits the existing `InvitingForGuildMatch` notifications. The Client-side business meaning of statuses 0/2/3 still needs a live capture/state-transition check; changing it now would be speculative.
- AgentServer's `ServerStatus.MyAgentID` is a process-wide value, matching the current one-RoomServer-per-AgentServer topology assumed by the existing server architecture. The AgentID-partitioned allocator is collision-safe for multiple AgentServer processes connected to the same RoomServer, but a deployment where one AgentServer simultaneously connects to multiple RoomServers would require a per-RoomServer allocator namespace rather than this global value.
- The RoomServer create request is a one-way actor message. The current code can detect a synchronous serialization/forward exception, but cannot distinguish a lost request or lost response after `Tell` returns. No timeout/retry is added without a correlated ACK protocol, because a blind retry could create a duplicate room.

No source changes were needed from this review. These are integration constraints to carry into the consolidated build and live test, not claims of runtime verification.

## 11. Follow-up source review: Raw1469 through paired-room transition

A further source-only review traced the current R187237 Match Action request across both server boundaries:

- AgentServer requires the exact 10-byte body (Int16 status + Int64 PartyID), validates status 0–3, PartyID high DWORD 1 and positive signed low DWORD, and binds the caller to its current RoomKind79 mirror, guild identity, and RoomServer route.
- The PartyID low DWORD must resolve to exactly one different RoomKind79 mirror on the caller's RoomServer, with a nonzero, different GuildNum. Ambiguous, stale, self, cross-server, or non-waiting candidates fail closed.
- The internal RM_ChooseGuildForMatch message carries the already-resolved low DWORD. RoomServer independently resolves it through its own room mirror and revalidates both waiting-room states, the caller's GuildMatchRoomID binding, distinct room identity, complete guild/master serializer prerequisites, and distinct guild numbers before changing state.
- Status 1 performs the 79→81 transition under the RoomServer-wide pairing lock, records the reciprocal source GuildMatchRoomID and RivalGuildNum, clears search state, and broadcasts the updated target-room mirror before the paired-room notifications.
- Status 0/2/3 retain the existing invitation notification path. Their exact Client-side business meaning remains unverified, so no semantics were changed.
- The lock prevents simultaneous status-1 requests from claiming the same target room, but does not create a durable transaction or delivery acknowledgement. If a process stops between state mutation and notification delivery, recovery remains a runtime/architecture concern; no speculative retry was introduced.

This review found no evidence-backed source change to make in the current status/action handlers. The remaining work is now concentrated on the consolidated build, executable acceptance checks, and live Client observation—not another speculative rewrite of the status protocol.

Validation remains source-only: no C# build, acceptance execution, or live Client test is claimed.

## 12. Follow-up source review: RoomKind81 entry and reciprocal room mirror

Reviewed the complete post-pairing path from the AgentServer Raw295 handler through the internal room-entry packet and RoomServer entry handler:

- The RoomServer RM_CreateRoom_ACK serializer emits the GuildMatch fields for both RoomKind79 and RoomKind81: guild name, reserved fields, canonical GuildMatchRoomID, GuildNum, RivalGuildMatchRoomID, and RivalGuildNum.
- The AgentServer mirror parser reads those fields into the matching NormalRoom mirror. This supplies the reciprocal relation required by the Raw295 resolver; the target must be RoomKind81, point back to the caller's source GuildMatchRoomID, and identify the caller's authenticated GuildNum.
- Raw295 forwards the resolved target room's own session ID and RoomKindID, plus the source GuildMatchRoomID, in RM_PlayerEnterRoom. The RoomServer parser consumes the three trailing Int32 fields in the same order (RoomKindID, FarmUniqueNum, GuildMatchRoomID) and resolves entry by the target session ID. It does not mistake the source PartyID for the destination room session.
- NormalRoom.EnterRoom then applies the ordinary room admission checks, sets the entering account's current room/session state, sends the standard room-entry packets, and broadcasts a fresh room mirror. The account's GuildMatch source identity is retained separately on the AgentServer side as LastGuildMatchRoomId / LastGuildMatchRoomServerID for the guarded Raw295 resolution.
- The reciprocal mirror is therefore present before the AgentServer is allowed to forward Raw295, and the internal packet's destination/source identifiers are not swapped.

No evidence-backed code change was made in this pass. RoomKind81 uses the normal room capacity/password/admission path; no new special bypass was added. Runtime confirmation is still required to establish whether the current Client's RoomKind81 entry and subsequent in-room interactions complete successfully.

Validation remains source-only. No C# build, executable acceptance run, or live Client test is claimed.


## 13. Follow-up source review: RoomKind81 member initialization, team assignment, and match start

Reviewed the RoomServer-side NormalRoom constructor, EnterRoom, LeaveRoom/room-state update call sites, PressStartGame, the player serializers, and the GuildMatch pair transition.

### Confirmed behavior

- Pair acceptance changes the selected rival room from RoomKind79 to RoomKind81 in place. It does not construct a new room, so the existing room ID, original guild identity, original GuildMatchRoomID, GuildInfo, players, room master, map, and room settings remain attached to the same object. The new reciprocal source identity is stored in RivalGuildMatchRoomID and RivalGuildNum.
- RoomKind81 does not have a separate member-entry serializer. Its entrants use the normal EnterRoom sequence: UserEnterRoomOK, ENTER_ROOM_ACK, NEW_ROOM_USER_ACK for the entrant and existing players, room-master update, sorted hero-class indices, and room-list mirror refresh.
- The normal player serializer includes each account's GuildInfo/guild number, Team, ready state, and room position. The standard room-info serializer includes the actual RoomKindID and IsTeamPlay values. No GuildMatch-specific player-body layout was found or introduced.
- EnterRoom updates AgentServer's room mirror after adding the player. The current RM_To_AG_UpdateTeamInfo packet is only emitted for isCompetitionEventMode() RoomKindIDs; GuildMatch kinds 79/81 are not in that competition-event list. No evidence was found that the GuildMatch client depends on this competition-only team-count packet.
- PressStartGame is generic for RoomKind81: it uses CheckReadyPlayerNum, CheckCanStart, the configured GameMode/RoomKindPlayerNum constraints, and then broadcasts GameRoom_StartGame2 and the normal RM_StartGame_REQ room-mirror update. There is no explicit RoomKind81 branch that checks both guild identities, RivalGuildNum, IsGuildMatching, or a GuildMatch-specific minimum from code. The actual min/max/game mode values are loaded from database procedure usp_getRoomKindID and optional EssenCompetitionEvent_PlayerCount, so source alone cannot establish the live RoomKind81 start requirements.
- IsGuildMatching is set for all members of both rooms at pair acceptance. The reviewed NormalRoom entry/start code does not consult this flag; it remains a state marker for other consumers, not a start gate in this path.

### Important unresolved team assignment condition

For IsTeamPlay == 2, ordinary non-competition rooms assign a joining player's Team by current team counts. RoomKind79 has an explicit special case assigning its creator/entrants to Team 1. RoomKind81 has no special case: the existing target-room members keep their current Team values, and new entrants are assigned to whichever team currently has fewer members.

This means the server does not explicitly bind a joining account's Team to GuildNum versus RivalGuildNum. Depending on the actual RoomKind81 IsTeamPlay setting and the two guilds' member counts/entry order, count-balancing can theoretically split members of one guild across both teams. The RoomKindID/GameMode/IsTeamPlay configuration and expected GuildMatch team composition must be confirmed from the live database/client behavior before changing this logic. No speculative team reassignment was made.

### Start-gating conclusion

The generic start path is structurally functional, but code does not guarantee that both guilds have entered or that teams are guild-homogeneous before the room master starts. This may be intentional if the Client/DB configuration enforces the required roster, but that constraint is not visible in this repository's source. It is a concrete item for the consolidated live test rather than a reason to invent new server rules.

No source change was made in this pass. Build, executable acceptance, and live Client tests remain intentionally deferred.


## 14. Follow-up source review: paired-guild metadata delivery to both sides

Checked the three packet emitters used immediately after status-1 pairing:

- The source waiting room (the room that remains RoomKind79) receives its own inner GuildMatch party-info ACK (669) and an outer Match Action notification containing the target rival's guild/room identity.
- The target room (changed to RoomKind81) receives the reciprocal outer Match Action notification containing the source guild/room identity, followed by the outer MyPartyInfo ACK (1233) carrying its own party information.
- These notifications are broadcast to all members already present in each room before either side enters the paired-room transition. The Raw295 path is issued by a member who is still in the source room and whose source GuildMatch identity is preserved until the new room entry succeeds.

Consequently, the ordinary RoomKind81 EnterRoom sequence does not need to replay these GuildMatch metadata packets for the normal pair-then-enter flow: both sides have already received their own party information and the rival information before moving. The new entrant then receives the standard room/player list, which includes each player's guild identity and Team. No additional GuildMatch metadata resend was added without evidence of a reconnect or late-entry case that misses the original notifications.

This closes the source-level question of whether the existing pair notifications cover both sides. Reconnect/late-entry restoration remains unverified at runtime.


## 15. Paired-room admission and team ownership hardening

The deeper post-pairing review found two concrete gaps in the ordinary RoomServer room-entry path:

1. Raw295 validated the rival guild and paired-room mirror, but the generic RM_UserEnterRoom_REQ / NormalRoom.EnterRoomCheck path did not validate guild membership for RoomKind81. A caller able to obtain the paired room session could therefore attempt ordinary room entry without being one of the two matched guilds.
2. RoomKind79 correctly places its waiting-party members on Team 1. After conversion to RoomKind81, however, the generic join path balanced all new entrants by current team counts. Unequal party sizes or a late join could place a member of the rival guild onto Team 1, or a member of the room-owning guild onto Team 2. This conflicts with the existing result path, which treats GuildNum as the GuildMatch identity and Team as the team-result field.

### Changes made

- NormalRoom.EnterRoomCheck now rejects non-GM RoomKind81 entrants unless the room has valid, distinct owner/rival guild IDs and the account has a matching authenticated GuildNum plus matching GuildInfo.
- NormalRoom.EnterRoom now assigns Team 1 to the paired room's owning GuildNum and Team 2 to RivalGuildNum for non-GM RoomKind81 entrants when IsTeamPlay is 2. Other room kinds retain the original balancing behavior. Existing owner-guild members retain Team 1 from their RoomKind79 waiting-room lifecycle.
- RoomServer.Packet.GameRoomHandle.Handle_CreateGameRoom now rejects direct client creation of RoomKind81. That kind is a paired state reached only by the status-1 transition from an already valid RoomKind79 room; allowing direct creation would create an unpaired room without GuildInfo or reciprocal identity.
- Extended guildmatch_party_id_raw_dispatch_acceptance.js with source assertions for paired-room guild admission, deterministic guild-to-team assignment, and direct-create rejection.

### Boundaries and remaining checks

- The RoomKind81 admission check intentionally permits Attribute==3 staff/spectator accounts, matching the existing privileged-entry convention. They remain outside ordinary player-count/start minimum calculations; runtime UI behavior for staff spectators is not asserted.
- The team binding applies only when IsTeamPlay == 2. Actual RoomKind81 GameMode, IsTeamPlay, MinUser, and MaxUser values still come from the live usp_getRoomKindID / room-kind configuration and must be checked during the consolidated environment validation.
- No third-party account can now use the normal room-entry path to join a paired room; the Raw295 path remains additionally bound to the caller's saved source PartyID, source guild, RoomServer, and unique reciprocal target.
- No Build, executable acceptance run, or live Client test was performed. This remains source-level implementation only.


## 16. GuildMatch result-recording and spectator isolation

The result path was reviewed from Execute_GameEnd through rank ordering, GenResult, per-player usp_gameresultPlayer, and the guild-level usp_guildMatchRecord call.

### Confirmed result behavior

- RoomKind81/82/83 use the existing GuildMatch reward calculation in Calc_DropItem. It calculates guildMatchPoint and guildPoint per player's rank and passes them to usp_gameresultPlayer together with the actual RoomKindID.
- GenResult serializes the team-play flag, the winning Team derived from the highest-ranked result row, each player's GuildInfo guild number, rank, and Team. The earlier RoomKind81 guild-to-team binding therefore aligns the serialized team winner with the owning/rival guild identity.
- The guild-level record is written through usp_guildMatchRecord after rank calculation. The current call supplies successiveWin=0, winTeamLadderPoint=0, loseTeamLadderPoint=0, matchType=0. Stored procedure implementation is not present in this repository, so the meaning/default behavior of those zero values cannot be validated from source alone.

### Fix made

- The previous guild-level result selection used room.PlayerList() without excluding Attribute==3 spectators. A GM/spectator could therefore be selected as the highest-ranked player (and have GuildNum 0 or missing GuildInfo), potentially suppressing or corrupting the guild result.
- The result path now builds a guildMatchPlayers list containing only non-GM players with positive GuildNum and non-null GuildInfo, selects the winner and opposing guild from that list, and verifies both guild records before calling usp_guildMatchRecord.
- Added a source assertion to the GuildMatch acceptance script for spectator exclusion and valid opposing guild identities.

### Remaining source/configuration boundary

- The winner is the guild of the highest-ranked eligible player. This is consistent with the current GenResult team winner only when all members of each guild remain on their assigned Team; section 15 now enforces that for new RoomKind81 entrants.
- A guild-level forfeit/no-opponent case is logged and does not call usp_guildMatchRecord. No forfeiture policy was invented.
- Database procedure bodies and live RoomKind81 values are external to this source tree and remain part of the single consolidated environment check.
- No Build, executable acceptance run, or live Client test was performed.


## 17. Configuration cross-check: waiting-room TeamPlay default

Cross-checked Task34's recorded RoomKind79 creation contract after the RoomKind81 admission/team hardening:

- The established automatic waiting-room settings are explicitly IsTeamPlay=0, item mode 0, step-on disabled.
- The status-1 pairing transition changes RoomKindID from 79 to 81 and sets reciprocal guild identities; it does not currently change IsTeamPlay.
- Therefore the deterministic Team 1 / Team 2 assignment added in section 15 is deliberately conditional on IsTeamPlay==2 and must not be interpreted as proof that the current GuildMatch default uses conventional team-play mode.
- For the documented default IsTeamPlay=0, GuildMatch outcome persistence is driven by the GuildNum/rank path in Execute_GameEnd and guildMatchRecord, not by GenResult's optional Team summary. GenResult writes its Team winner block only when IsTeamPlay is nonzero.
- No automatic IsTeamPlay mutation was introduced. Changing the waiting-room setting or pairing transition without R187237 client evidence could alter the Client's GuildMatch room UI or result parser.

This correction narrows the claim in sections 15–16: guild-identity admission and spectator-safe guild result selection are active safeguards; guild-to-Team mapping is a defensive compatibility path only for configurations that actually use IsTeamPlay=2. Confirm the live RoomKind81 IsTeamPlay value during the consolidated validation.


## 18. Room-inner register/cancel safety and return-to-prepare route audit

Reviewed the actual RoomServer AgentServer actor dispatch and the GuildMatch room-inner handlers:

- The active inbound room-inner dispatch routes OTHER_PARTYINFO, REGIST_MATCH, UNREGIST_MATCH, and MATCH_ACTION to RoomServerHandle.
- REGIST_MATCH previously dereferenced Rooms.GetRoom(User.CurrentRoomId) without checking that the room existed or that the sender was still a member of a RoomKind79 waiting room. UNREGIST_MATCH had the same null dereference and room-kind omission.
- Both handlers now fail closed unless the sender's current room exists, is RoomKind79, and contains that account. They log a bounded diagnostic and do not mutate search state for stale/non-waiting senders. Existing readiness-count and notification semantics remain unchanged.
- Extended the GuildMatch source acceptance script with checks for the register/cancel guards.

### Return-to-prepare remains an explicit unknown

- RoomServerHandle.Handle_BackPrepareGuildMatch exists but is empty.
- GameRoom_BackPrepareGuildMatch is an outbound serializer for the room-kind-change notification; the active room-inner dispatch inspected here does not route an inbound GuildMatch request to the empty handler.
- No evidence in the current source proves that a completed RoomKind81 match is supposed to revert to RoomKind79 in-place. The current implementation leaves the paired room as RoomKind81 after GameEndReset; players can leave and a fresh RoomKind79 waiting room can be created through the established flow.
- No speculative reset to RoomKind79 was added because doing so would need to restore/replace GuildMatchRoomID, clear reciprocal identity, reinitialize Team/party metadata, update AgentServer mirrors, and match the Client's post-result UI state. Those transitions are not evidenced by the current request traces.

No Build, executable acceptance run, or live Client test was performed.


## 19. Waiting-room membership boundary (RoomKind79)

A further check of AgentServer's RoomKind79 room-list filter showed that the GuildMatch browser intentionally lists other guilds' waiting rooms as rival candidates. That list must not be interpreted as permission to enter those rooms as a member.

- Before this fix, NormalRoom.EnterRoomCheck applied GuildMatchPartyMemberCount to RoomKind79 but did not verify that the joining account belonged to the room's guild. A rival/third-party account that obtained a RoomKind79 session could therefore join the waiting party and affect its ready count or search registration.
- The membership gate now applies to both RoomKind79 and RoomKind81:
  - RoomKind79 admits only a non-GM account whose authenticated GuildNum and GuildInfo match the waiting room's GuildInfo.guildNum.
  - RoomKind81 admits only the paired room's owning GuildNum or its positive RivalGuildNum, with a valid account GuildInfo and distinct room-side guild identities.
- This also closes the narrow transition race where an outsider might pass a RoomKind79 check while the room is being converted to RoomKind81: both states enforce membership in the room's recorded guild set.
- The existing rival-room list visibility remains unchanged; rival rooms are discoverable as match candidates, but cannot be joined through the ordinary room-entry path.
- Updated the source acceptance assertion to cover both waiting and paired room admission.

This is an admission boundary only; it does not change status-0/2/3 action semantics, room-list visibility, or database party-size configuration.


## 20. Search/cancel/pair action caller binding

The RoomServer's RM protocol handlers were rechecked after the ordinary room-entry admission gate:

- LookingForGuildMatch, PickGuildForMatch, CancelLookingForGuildMatch, and ChooseGuildForMatch now share IsWaitingRoomMember validation.
- The helper requires RoomKind79, a valid room GuildInfo, matching account GuildNum, and that the account is actually present in the room's player list.
- This prevents stale sessions or a caller whose account room pointer is not backed by actual room membership from starting/canceling search or submitting a pairing action.
- Pair acceptance still independently validates the rival room's GuildInfo/master serializer prerequisites, distinct guild identity, the caller's canonical GuildMatchRoomID binding, and the atomic pairing lock.
- The REGIST_MATCH/UNREGIST_MATCH room-inner handlers have their separate membership checks from section 18. Their existing ready-count and ACK behavior was not rewritten.

The GuildMatch acceptance script now asserts this caller-to-room binding helper and its use by the action handlers. No status semantics were changed.


## 21. Pair-state publication order

The paired-room transition now writes RivalGuildMatchRoomID, RivalGuildNum, and the search-state reset before publishing RoomKindID=81. EnterRoomCheck uses RoomKindID as the admission discriminator, so publishing 81 last avoids exposing a transient paired state before its reciprocal identity fields are populated. The AgentServer mirror and client notifications are still emitted only after all state fields are set.

Added a source assertion that both reciprocal fields precede the RoomKindID=81 assignment. No wire body or action semantics changed.


## 22. Room-transfer participation marker correction

Raw295 is issued after the source RoomKind79 leave has completed. RoomServer therefore clears CurrentGuildMatchRoomId during LeaveRoomReset, while AgentServer preserves the source identity separately as LastGuildMatchRoomId/LastGuildMatchRoomServerID for the Raw295 resolver.

The pairing transition sets IsGuildMatching=true for members of both rooms before the source guild moves. Clearing IsGuildMatching during the source-room leave would make the moving guild's marker differ from the target guild's marker. Since the current source does not establish that this marker should be reset during the transfer, the leave reset clears only CurrentGuildMatchRoomId and deliberately preserves IsGuildMatching. The acceptance assertion was corrected to protect this distinction.


## 23. Raw1459 retry-pick state guard

Task52/54 establishes that the client sends raw1459 only after receiving the RoomKind79 REGIST_MATCH ACK with canStart=true. The existing route is raw1459 → logical1216 → AgentServer PickGuildForMatch → RoomServer RM_PickGuildForMatch; it is a retry/pick operation, not the separate logical1733 observer-reservation route that emits logical620.

RoomServer Handle_PickGuildForMatch now additionally requires IsSearchGuildMatch=true, alongside the caller's validated RoomKind79 membership. A stale or forged retry-pick request can no longer increment RandomSearchTime or trigger the seven-attempt cancellation path when the party never entered active search. The separate Handle_LookingForGuildMatch/observer-reservation behavior and its logical620 ACK remain unchanged.

Added a source assertion for the active-search gate. No RX/TX opcode mapping or packet body was changed.


## 24. Guild-scoped rival room-list filtering

AgentServer's RoomKind79 room-list path previously dereferenced User.GuildInfo.guildName without first proving that the requesting account had a valid GuildInfo matching GuildNum. A malformed/no-guild request could throw, and the filter used display name rather than the canonical guild identity.

The handler now:
- returns an empty RoomKind79 list unless User.GuildNum is positive and User.GuildInfo.guildNum matches it;
- lists only rooms with a positive GuildNum different from the caller's GuildNum;
- leaves the room-list wire serializer and page layout unchanged.

This matches the intended GuildMatch browser behavior: rival waiting rooms are visible as candidates, but membership is enforced separately by RoomKind79 EnterRoomCheck. Added a source assertion for the canonical GuildNum filter.


## 25. GuildMatch RX/TX opcode boundary cross-check

Cross-checked the packet classes exercised by the waiting-room, pairing, and result paths against the active R187237 opcode tables:

- Room-inner RegistMatch request/ACK: client wire 1348 → legacy 996; legacy ACK 1613 → client wire 300.
- Room-inner UnregistMatch request/ACK: client wire 1703 → legacy 1673; legacy ACK 1186 → client wire 1744.
- Room-inner MatchAction request/ACK/notify: client wire 1266 → legacy 109; legacy ACK 275 → client wire 1688; legacy notify 190 → client wire 848.
- Room-inner MyPartyInfo ACK: legacy 323 → client wire 669.
- Room-inner change-room-kind notify: legacy 1564 → client wire 186.
- Outer search/retry path: raw 1459 → logical 1216; logical retry 1232 → raw 411.
- Separate outer observer-reservation response: logical 620 → raw 1150; raw 97 → logical 1733 is not part of the 1459 route.
- Outer rival action notify and MyPartyInfo ACK: logical 1208 → raw 1511; logical 952 → raw 1233.
- Raw 80 / ACK1991 and Raw295 continue to use their separately guarded raw-boundary routes; they are not routed through an unapproved legacy mapping.

No additional opcode changes were necessary in this pass. The source-level packet classes inspected resolve to existing R187237 mappings; the active acceptance scripts include the exact mappings for the principal room-inner and outer-game paths. No Build or live packet validation was performed.


## 26. Room-inner register/cancel account-guild binding

The REGIST_MATCH and UNREGIST_MATCH guards were tightened to require more than a matching UserNum in the room:
- RoomKind79 and room GuildInfo must exist.
- The sender must have a positive GuildNum and non-null GuildInfo.
- Both sender GuildInfo.guildNum and room GuildInfo.guildNum must equal the sender's GuildNum.
- The sender must still appear in the room player list.

This prevents a stale account or a guild identity changed after room entry from controlling the old guild's search state. Readiness counting and all valid request/ACK layouts remain unchanged.


## 27. Client return-to-prepare request: confirmed wire, unresolved state transition

The client binary and opcode CSV were checked for eRoom_GUILDMATCH_LEAVE_MATCH_ROOM_BRING_MYPARTY_REQ:

- The R187237 CSV identifies room-inner wire 154 and has no body descriptor.
- Static disassembly of trgame_unpacked.exe shows the client building the packed room envelope (outer 1885) followed by inner opcode 154, with no additional body fields before send.
- RoomServer/RoomServer/AgentServer.cs currently groups this opcode with the no-op cases. RoomServerHandle.Handle_BackPrepareGuildMatch is empty.
- The server does have GameRoom_BackPrepareGuildMatch, which sends eRoom_GUILDMATCH_CHANGE_ROOMKIND_NOTIFY with RoomKindID=79 (wire 186).

This is a real unsupported post-match/return-to-prepare action, not an RX mapping omission. It is intentionally not implemented in this pass: the request carries no party ID or destination, and the current pairing flow moves the source guild's members into the target RoomKind81 room while the original RoomKind79 source room may be deleted when empty. A safe implementation must establish how the two guilds are split or returned, what happens if the source room no longer exists, which side owns the new GuildMatchRoomID, and how both AgentServer mirrors and each client's party-info state are restored. Simply changing the shared RoomKind81 room to 79 would mix two guilds in a single-party waiting-room state and conflict with the new RoomKind79 membership/search invariants.

No speculative response or RoomKind mutation was added. This remains a documented feature gap for a later evidence-backed implementation or an explicit scope decision; it is not included in the initial pair/enter/start/result source path.


### Client-state qualification for the raw154 request

A second pass through the client function containing the send site narrows the interpretation above:

- The sender is in the handler branch for inner opcode 2205 (eRoom_Runlympic_RACE_NOTIFY), not a direct RoomKind81 post-match callback.
- Before building outer 1885 + inner 154, the client checks its current room-kind state against 0x51 (81). If the state is 81, it branches away and does not send this request from that path.
- Therefore the request name alone does not establish that RoomKind81 GuildMatch completion should reset the paired room. It is a bodyless compatibility request emitted from another room-state branch, and may be relevant to legacy/other room flows.
- The existing no-op dispatch is retained. The outbound serializer's existence is not enough to justify changing paired-room lifecycle semantics.

This makes raw154 a low-confidence cross-mode compatibility route, not a confirmed blocker in the RoomKind81 pair/enter/start/result flow. Its behavior should be revisited only with a capture showing raw154 while in a specific GuildMatch room state.


## 28. Build trigger held until owner-authorized consolidated run

The PR's compatibility workflow previously ran on every branch push and pull request, which could start a build before the agreed source-review checkpoint. Its trigger is now workflow_dispatch only. The workflow still contains the existing static-validation and Windows Release build jobs, but neither is automatically started by subsequent source commits or PR updates. The one consolidated validation/build remains deferred until the source audit is complete and explicitly authorized.


### CI event audit

The automatic push/pull_request runs that occurred before the trigger change all completed with runner_id=0 and zero job steps (latest inspected run 48625060157). Neither static-validation nor build reached a runner, so these failures are infrastructure provisioning failures, not source/test/build results. After commit e1d4876 the workflow is workflow_dispatch-only; no run has been started for the later commits.


## 29. REGIST_MATCH active-search publication order

The retry-pick route now requires IsSearchGuildMatch=true. The REGIST_MATCH handler previously broadcast the successful ACK before setting GuildMatchMode, RandomSearchTime=0, and IsSearchGuildMatch=true. Because the client can react immediately to that ACK with raw1459, this ordering exposed a small cross-actor/network race where the retry could arrive before the active-search state was published.

The handler now initializes mode, retry counter, and active-search flag before broadcasting the successful ACK. The ACK body and readiness condition are unchanged. Added a source assertion that state publication precedes the ACK broadcast.


## 30. Canonical room identity required at GuildMatch admission

The RoomKind79/81 membership gate now also requires the reserved GuildMatchRoomID to be positive. For RoomKind81 it additionally requires a positive RivalGuildMatchRoomID as well as a positive, distinct RivalGuildNum. This prevents a room with valid-looking guild numbers but missing/zero canonical PartyID linkage from accepting players. The check is consistent with the Task99 reserved-ID lifecycle and the Raw295 reciprocal source-room resolver. Added source assertions for both canonical identity requirements.


## 31. Account GuildInfo consistency on match actions

IsWaitingRoomMember now requires the caller's positive GuildNum, non-null GuildInfo, GuildInfo.guildNum matching GuildNum, room GuildInfo matching the same GuildNum, and actual player-list membership. This makes the search/retry/cancel/pair action guard consistent with the ordinary room-entry gate and prevents a stale account guild profile from authorizing actions against a room. Added a corresponding source assertion.


## 32. RoomKind81 start now requires both full GuildMatch parties

The previous generic CheckReadyPlayerNum/CheckCanStart path could permit a RoomKind81 game to start with only one guild present when the ordinary GameMode minimum was satisfied (especially when IsTeamPlay=0, which is the documented waiting-room default). The room master could therefore start before the rival party had finished entering the paired room.

CheckCanStart now applies a GuildMatch-specific precondition for RoomKind81:
- both canonical GuildMatchRoomID and RivalGuildMatchRoomID must be positive;
- GuildInfo.guildNum and RivalGuildNum must be positive and distinct;
- GuildMatchPartyMemberCount must be positive;
- the room must contain exactly GuildMatchPartyMemberCount non-GM players from the owning guild and exactly that many from the rival guild.

If any condition fails, the start is rejected with the existing cannot-start error code 3 and a diagnostic stating the two side counts. Ordinary room kinds and the generic ready/minimum rules are unchanged. This uses the same server setting already used to cap RoomKind79 waiting-party membership and to decide whether REGIST_MATCH is ready, so it enforces the established full-party contract rather than inventing a new size.

Added a source assertion for the paired-room start gate. Build and live behavior remain deferred.


## 33. GuildMatch participation marker lifecycle on paired-room exit

The source guild must leave its RoomKind79 waiting room before Raw295 can enter the paired RoomKind81 room. Therefore LeaveRoomReset deliberately does not clear IsGuildMatching unconditionally; that would erase the marker during the source-to-target transfer. The marker is now cleared specifically when a player leaves or is kicked from RoomKind81. This preserves the paired state while transferring into the match room and avoids carrying the marker into unrelated rooms after leaving the paired room. CurrentGuildMatchRoomId continues to clear on every room leave. Added source assertions for both normal leave and kick paths.


### Paired-room re-entry

A non-GM account that leaves RoomKind81 has its participation marker cleared. If it later rejoins the same valid paired room through the normal admission path, EnterRoom restores IsGuildMatching=true. GM/spectator accounts remain excluded. This closes the full marker lifecycle without clearing the flag during the initial RoomKind79 → RoomKind81 transfer.


## 34. Paired-room capacity inherits the waiting-room allocation

The RoomKind79 NormalRoom constructor calls setGameMode with RoomKindInfo loaded through usp_getRoomKindID. RoomKindInfo contains GameMode, Channel, and PlayMode (not MaxUser); setGameMode derives MaxPlayersCount from GameMode (for example, GameMode 1/5/14 use 8, GameMode 3 uses 20, and GameMode 2 uses SurvivalMaxUserNum or GMRoomMaxUserNum), then initializes SlotCount and PosList from that capacity. Pair acceptance changes RoomKindID to 81 in-place and does not rerun setGameMode from RoomKind81's RoomKindInfo.

Because the paired start gate now requires GuildMatchPartyMemberCount members from each guild, the host room must have capacity for at least 2 × GuildMatchPartyMemberCount players and at least GuildMatchPartyMemberCount free slots when the rival party enters. The source tree does not contain the live RoomKind79/81 database rows or the usp_getRoomKindID body, so the actual MaxUser/SlotCount values cannot be confirmed here. No speculative slot expansion was added; the consolidated database/config check must verify the RoomKind79-created room already has enough slots for both full parties. If not, the pairing transition needs an evidence-backed capacity conversion using the RoomKind81 configuration.


## 35. Pair acceptance validates target room capacity before changing state

Section 34 identified that the target room's MaxPlayersCount/SlotCount are inherited from the RoomKind79 instance. Pair acceptance now fails closed before setting RoomKindID=81 unless:
- MaxPlayersCount is at least 2 × GuildMatchPartyMemberCount; and
- SlotCount (the number of enabled slots) minus Players.Count (all occupied positions, including GM/spectator accounts) is at least GuildMatchPartyMemberCount, leaving enough genuinely free enabled positions for the rival party. PlayerCount excludes Attribute==3, so it is not used for physical slot availability.

This prevents the server from publishing a paired RoomKind81 state that cannot admit the full opposing party. The check uses the existing room capacity fields and existing server setting; it does not resize slots or alter the room's map/mode. A capacity failure is logged and leaves both waiting rooms unchanged. Added a source assertion for the precondition.

The live RoomKind79 MaxUser value must still be confirmed: if it is below the required paired population, the server will now reject pairing rather than enter a dead-end state. In that case the correct follow-up is to inspect and use the actual RoomKind81 database configuration, not to guess a slot count.


## 36. RoomKind79 → RoomKind81 configuration compatibility

CanHostPairedGuildMatch now also requires RoomHolder.RoomKindInfos to contain RoomKind81 and requires its GameMode, Channel, and PlayMode to match the live RoomKind79 instance's already-initialized values. Pair acceptance rejects and logs a missing or mismatched RoomKind81 configuration before changing room state. This prevents the in-place RoomKindID=81 transition from retaining incompatible GameMode/Channel/PlayMode settings from the waiting room. Capacity checks from section 35 still apply afterward. Added a source assertion for the config compatibility check.

The actual database values are not available in this source repository; the consolidated environment check must confirm RoomKind79 and RoomKind81 share the expected configuration. The server now fails closed if they do not.


## 37. Physical slot admission for GuildMatch rooms

NormalRoom.PlayerCount intentionally excludes Attribute==3 staff/spectator accounts, but SlotCount is the number of enabled room positions and Players.Count includes every occupied position. Using PlayerCount for GuildMatch room admission could therefore let a non-GM pass the capacity check even when staff accounts already occupy the remaining enabled positions.

RoomKind79/81 now use Players.Count < SlotCount for physical slot admission. Other room kinds retain the existing PlayerCount-based rule, and Attribute==3 retains the existing privileged-entry bypass. The pairing capacity precondition likewise uses SlotCount - Players.Count to calculate truly free positions. Added a source assertion for the GuildMatch-only capacity branch.


## 38. Per-guild membership cap inside RoomKind81

The full-party start gate requires exactly GuildMatchPartyMemberCount members from each guild. Without a matching entry cap, either side could admit extra same-guild accounts into the paired room, leaving the room permanently above the exact start count.

NormalRoom.EnterRoomCheck now counts existing non-GM members of the joining account's authenticated GuildNum for RoomKind81 and rejects the next entrant with the existing GuildMatch party-cap error 23 once that side reaches GuildMatchPartyMemberCount. The two guilds are counted independently; the combined room can therefore hold up to twice the configured party size, subject to physical SlotCount/MaxPlayersCount. RoomKind79's existing single-guild cap remains unchanged. Added a source assertion for the per-guild cap.


## 39. Source-audit closeout and consolidated validation boundary

The source-level GuildMatch pass now covers:
- R187237 raw/inner/outer opcode routing, reserved PartyID lifecycle, AgentID partitioning, and AgentServer↔RoomServer route/mirror lifecycle;
- RoomKind79 creation, rival-list filtering, guild-only admission, register/cancel/search caller binding, active retry state, and pairing race/order;
- RoomKind81 reciprocal identity, config compatibility, full-party capacity, per-guild admission caps, paired-room re-entry, full-party start gating, and spectator-safe result selection;
- Raw295 source-to-target entry and preservation of source PartyID on the AgentServer side;
- RoomKind81 result persistence call path and post-game room reset behavior.

Static-only checks at this checkpoint:
- Five relevant JavaScript acceptance files parse successfully.
- Seven modified C# files have balanced braces and parentheses.
- The consolidated source assertions pass for guild admission, canonical IDs, per-side party caps, paired-room config/capacity, full-party start, spectator-safe results, search-state publication order, retry guard, and rival-list filtering.
- These are source/structure checks only. The acceptance scripts have not been executed, and no C# compilation has been performed.

### External validation still required

1. Verify live RoomKind79 and RoomKind81 GameMode/Channel/PlayMode match, and that the inherited GameMode-derived capacity can hold two full GuildMatch parties. Pairing now rejects a missing/mismatched RoomKind81 config or insufficient capacity.
2. Verify the live GuildMatchPartyMemberCount setting and that the RoomKind79/81 configuration supports exactly that many members per guild.
3. Inspect/confirm external stored procedure behavior for usp_getRoomKindID, usp_gameresultPlayer, and usp_guildMatchRecord; their definitions are not in this repository.
4. Client/runtime confirmation remains for action statuses 0/2/3, post-match/re-entry UI behavior, and the cross-mode bodyless raw154 request. Raw154 is not proven to be a RoomKind81 post-match action.
5. The final live test should exercise both complete parties entering the same RoomKind81 room, both sides reaching ready, start rejection before both sides are full, successful start after both sides are full, and the guild result update.

No Build or executable acceptance test was run. The GitHub Actions workflow is now manual-only so future source commits cannot accidentally start a build; the consolidated validation/build remains a separate authorized step.


## 40. Pair transition participation markers exclude staff spectators

The status-1 pair transition now sets IsGuildMatching=true only for non-GM accounts in the source and target waiting rooms. Attribute==3 staff/spectators are not guild participants and are already excluded from per-guild party counts, match start counts, and guild result selection. This keeps the participation marker consistent with those existing exclusions. Added a source assertion for both room-side marker loops.


## 41. Successful pairing stops search state on both rooms

Status-1 pairing now clears IsSearchGuildMatch and RandomSearchTime on both the target room being converted to RoomKind81 and the caller/source waiting room. Previously only the target side was reset. The source room also receives the cancel notification and may temporarily remain alive while its members move through Raw295, so retaining its search flag could allow stale retry-pick requests or leave an empty search state behind. Both search states are now stopped before the paired RoomKind81 state is published. Added source assertions for both sides.
