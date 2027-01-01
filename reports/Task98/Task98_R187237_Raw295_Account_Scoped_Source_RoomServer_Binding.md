# Task98 — R187237 Raw295 account-scoped source RoomServer binding

## Reason for the additional hardening

Task97 resolved the paired RoomKind81 target from:
- PartyID low DWORD = source GuildMatchRoomID;
- target.RivalGuildMatchRoomID = source GuildMatchRoomID;
- target.RivalGuildNum = authenticated account GuildNum.

A cross-RoomServer ambiguity remained. GuildMatchRoomID is allocated by a static counter inside each RoomServer process, so the same GuildMatchRoomID can exist on different RoomServers. A globally unique target candidate is not sufficient proof that it belongs to the account's original source room if that source mirror has already been removed.

## New account-scoped identity

Added to AgentServer Account:
- `LastGuildMatchRoomId`
- `LastGuildMatchRoomServerID`

The values are cleared on every new room entry, then initialized from the RoomKind79 room mirror when the account enters a waiting room. They are also initialized by the UserEnterRoomOK handler when the matching room mirror is already present. If the room mirror arrives afterward, the room-list parser initializes them when it sees the account's current room and matching RoomServer.

Before `UserLeaveRoomOK` clears:
- `CurrentRoomId`
- `RoomServerID`
- `CurrentGuildMatchRoomId`

the ClientConnection actor copies the current GuildMatchRoomID and RoomServerID into the Last* fields. The remembered identity survives removal of the source room mirror and the account's current-room reset.

When the account enters any new room, the Last* identity is cleared first. A RoomKind79 mirror then binds the new source identity; a non-GuildMatch mirror leaves it cleared. This prevents a later Raw295 request from reusing an unrelated old waiting-room identity.

## Raw295 resolution changes

Raw295 now requires all of the following before resolving a target:
1. PartyID high DWORD is 1 and low DWORD is nonzero.
2. Authenticated account GuildNum is positive.
3. PartyID low DWORD equals `LastGuildMatchRoomId`.
4. `LastGuildMatchRoomServerID` is positive.
5. The source mirror, if present, matches the same GuildMatchRoomID, GuildNum, and remembered RoomServerID; more than one candidate fails closed.
6. Exactly one target mirror exists on the remembered RoomServer with:
   - RoomKindID 81;
   - RivalGuildMatchRoomID equal to PartyID low DWORD;
   - RivalGuildNum equal to the authenticated account GuildNum;
   - a positive target GuildNum different from the authenticated account's GuildNum.

The route is sent only to the target on the remembered source RoomServer. There is no cross-RoomServer fallback. The uninitialized Raw295 field 2 remains diagnostic-only.

## Regression coverage

Updated `tools/tests/guildmatch_party_id_raw_dispatch_acceptance.js` to assert:
- Account Last* identity fields exist;
- UserLeaveRoomOK copies current source identity before clearing current room state;
- room mirror updates initialize or clear the remembered identity;
- the remembered source identity is copied before UserLeaveRoomOK clears CurrentGuildMatchRoomId and RoomServerID;
- Raw295 validates PartyID against the remembered identity;
- target lookup is constrained to the remembered RoomServer;
- ambiguous source mirror candidates fail closed.

## Validation status

- A manual source-contract review checked 18 critical conditions across the modified Account, ClientConnection, Agent mirror parser, RoomServer pair serializer, and Raw295 handler; all 18 were present. This is not a substitute for executing the Node acceptance suite or compiling C#.
- Static source assertions have been updated but have not yet been executed in a successful CI run.
- Split CI into an Ubuntu Node validation job and a Windows 2022 MSBuild job to isolate environment provisioning. Both jobs in run `48568924239` failed before starting: `runner_id=0`, empty runner names, and `steps=[]` for both `ubuntu-latest` and `windows-2022`.
- Retried the failed jobs; the retry again returned `runner_id=0` for both jobs with no steps. The newest push run `48569838986` and PR run `48569854204` repeated the same failure for both `ubuntu-latest` and `windows-2022`. Retrying run `48569838986` again produced `runner_id=0` and no steps for both jobs. This is GitHub hosted-runner provisioning failure, not a C# compile or JavaScript test failure.
- No successful RoomServer/AgentServer build or live Client test is claimed.
- PR #1 remains Draft. Do not test the Client until a successful build is available.


## 7. UserEnterRoomOK / room-mirror ordering hardening

A final ordering review found that the ClientConnection receives UserEnterRoomOK and the AgentServer room-list mirror through separate actor paths. If UserEnterRoomOK is processed first, the room mirror may not yet exist when the account's GuildMatch identity is initialized. If the user leaves quickly, relying only on the later mirror could lose the source identity.

The UserEnterRoomOK callback now snapshots `PendingGuildMatchRoomID` and `GuildMatchWaitingRoomCreatePending` under the account lock before clearing them. It then:
- prefers the authoritative RoomKind79 mirror when it is already present for the same RoomServer;
- otherwise uses the captured reservation when the current entry was the in-flight GuildMatch MAKE_ROOM;
- binds both `CurrentGuildMatchRoomId` and `LastGuildMatchRoomId` to that ID and records the response RoomServerID;
- sets the identity to zero for normal-room entries with no GuildMatch reservation.

This ensures the source PartyID identity survives an immediate leave even if the asynchronous room mirror has not yet arrived. A later matching room mirror remains authoritative and refreshes the account state.
