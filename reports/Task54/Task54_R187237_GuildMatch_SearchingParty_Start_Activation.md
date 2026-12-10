# Task54 — R187237 GuildMatch SearchingPartyStart Activation

## Owner authorization

The operator explicitly authorized the two exact outer-game mappings:

- RX raw wire 1459 → logical 1216 (`eServer_GUILDMATCH_SEARCHING_PARTY_START_REQ`).
- TX logical 620 → raw wire 1150 (`eServer_GUILDMATCH_SEARCHING_PARTY_START_ACK`).

No other GuildMatch mapping is activated by this task. Raw 920 and 1469 remain intercepted/withheld. Raw 80 / ACK1991 and the provisional ACK646 contract are unchanged.

## Source changes

### 1. Runtime approved mapping table

Updated `AgentServer/AgentServer.Structuring.Opcode/R187237OpcodeTable.cs`:

- Added `(1459, 1216)` to `ApprovedRxEntries`.
- Added `(620, 1150)` to `ApprovedTxEntries`.

The RX resolver consumes raw wire as its key. The TX resolver consumes logical opcode as its key. No enum values or packet body serializers were changed.

### 2. Owner permission register

Updated `AgentServer/AgentServer.Structuring.Opcode/LoginPathRegister.cs`:

- `IsOwnerApproved(Rx, 1459, 1216)` returns true.
- `IsOwnerApproved(Tx, 1150, 620)` returns true.
- Added evidence descriptors for both pairs.
- RX body contract: exactly one little-endian Int16 mode (2 body bytes), established from client function `0x14068E910` and the existing Int16 reader.
- TX body contract: Int16 mode + one-byte status, established from `RoomServer/RoomServer.Packet.Send/LookingForGuildMatch.cs` and the client callback argument contract.

### 3. Raw 1459 dispatch gate

Updated `AgentServer/AgentServer.Network.Connection/ClientConnection.cs`:

- Removed raw 1459 from `Handle_UnmappedStageRequest` interception.
- Kept raw 920 and 1469 in the fail-closed stage gate.
- Raw 1459 now proceeds through the single `Profile.Rx.Resolve(wire)` boundary and then the existing logical opcode switch.
- Logical 1216 is dispatched to the existing `GuildMatchHandle.Handle_PickGuildForMatch` case.

This preserves one-time RX translation and avoids a parallel direct raw handler.

## Important routing correction

A source review found that Task52 previously described the raw 1459 route incorrectly.

The actual existing server route is:

1. raw 1459 → logical 1216;
2. AgentServer `Handle_PickGuildForMatch` reads Int16 mode and sends `RM_PickGuildForMatch`;
3. RoomServer `Handle_PickGuildForMatch` increments `RandomSearchTime`;
4. RoomServer sends `CannotFindGuildForMatch`, whose logical opcode is `eServer_GUILDMATCH_SEARCHING_PARTY_RETRY` (411);
5. after seven unsuccessful attempts, RoomServer clears search state and broadcasts cancellation.

It does **not** emit logical 620. The earlier Task52 claim that raw 1459 entered `Handle_LookingForGuildMatch` was incorrect and has been corrected in that report.

The separate logical 620 ACK is emitted by `RoomServer/RoomServer.Packet.Send/LookingForGuildMatch.cs` when the separate `Handle_LookingForGuildMatch` route runs. That route corresponds to logical `eServer_GUILDMATCH_OBSERVER_ENTER_ROOM_RESERVATION_REQ` (1733). The TX 620 → 1150 mapping is valid for that emitter, but it is not the direct response to the raw 1459 / logical 1216 pick-retry request.

## Regression checks added

Added `tools/tests/guildmatch_searching_party_start_activation_acceptance.js` to check:

- exact RX/TX pair membership;
- owner permission entries;
- raw 1459 is no longer swallowed by the unmapped-stage gate;
- resolver-before-switch ordering;
- logical 1216 dispatches to the existing PickGuildForMatch handler;
- the distinct retry response (logical 411) is not conflated with the SearchingPartyStart ACK (logical 620).

Updated `tools/tests/guildmatch_r187237_raw_dispatch_acceptance.js` to expect the revised raw-stage gate.

These are source-contract tests. They were added but not executed in this environment.

## Expected runtime interpretation

With RX translation enabled and the R187237 profile selected, the next client attempt should show:

- RX raw 1459, logical 1216, map=yes;
- no `1459_SEARCHING_PARTY_START_REQ_REACHED` withhold event;
- RoomServer's PickGuildForMatch route should run for a valid RoomKind 79 lobby;
- the expected unsuccessful-pick response is logical 411, which maps to wire 1232 when the selected TX resolver contains that mapping (for example, the broad manifest resolver).

For logical 620 emitted by the separate LookingForGuildMatch path, TX mapping should produce raw 1150. This is independently visible in the TX trace.

A successful runtime test must still confirm the actual branch, RoomKind 79 lookup, and resulting client UI state. A queued socket write alone is not proof of client acceptance.

## Unchanged safety boundaries

- Raw 920 and 1469 remain fail-closed.
- Raw 80 remains fail-closed; ACK1991 is withheld.
- ACK646 body/semantics remain unchanged and provisional.
- No room-inner opcode mapping is modified.
- No speculative handler or serializer body is added.
- No C# build, automated test execution, or live client acceptance is claimed.

## Files changed

- `AgentServer/AgentServer.Structuring.Opcode/R187237OpcodeTable.cs`
- `AgentServer/AgentServer.Structuring.Opcode/LoginPathRegister.cs`
- `AgentServer/AgentServer.Network.Connection/ClientConnection.cs`
- `tools/tests/guildmatch_r187237_raw_dispatch_acceptance.js`
- `tools/tests/guildmatch_searching_party_start_activation_acceptance.js`
- `reports/Task52/Task52_R187237_GuildMatch_RegistMatch_to_SearchingParty_Start_Chain.md` (correction addendum)


## Narrow-profile dependency note

The separate `LookingForGuildMatch` → logical 620 emitter is reached through logical `eServer_GUILDMATCH_OBSERVER_ENTER_ROOM_RESERVATION_REQ` (1733), whose R187237 manifest pair is raw 97 → logical 1733. Raw 97 was **not** included in this authorization's ApprovedRxEntries. Therefore:

- in broad-manifest mode, raw 97 can still resolve through the broad manifest if that setting is enabled;
- in narrow approved mode, raw 97 remains untranslated unless separately authorized in a future evidence-backed decision;
- TX 620 → 1150 is active for any legitimate logical-620 emission, but this task does not authorize the raw97 RX pair or claim the logical620 ACK is the response to raw1459.

The previous runtime trace showed raw 1004 translating to logical 429, which was evidence that broad mapping was active for that earlier run. The current `settings.ini` selection must be checked on the next launch rather than assumed.
