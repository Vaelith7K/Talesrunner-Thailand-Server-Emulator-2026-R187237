# R188607 Collection Helper — Reward Step Server Dispatch and Grant Gap Revalidation

Date: 2026-12-15
Target Client: R188607
Client EXE: `trgame_unpacked(1).exe`
Client EXE SHA-256: `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`
Client opcode CSV: `trgame_unpacked_opcode(2).csv`
Client opcode CSV SHA-256: `0e79f33d391291d48376bb6585e6e6ed52a30c317ec1ab5ccc363ba32cc0397b`
Server branch: `work/r187237-room-inner-opcode-compat`
Server HEAD at start of this revalidation: `e78137c0ba950a29b5f341901c4b8146754bd1a8`

## Scope

Resume the existing Collection Helper / Mission Reward Step investigation from the current worklog. This pass revalidates the relevant Client callback boundary, current R188607 mapping inventory, Server dispatch, kind-15 progress persistence, and UserPoint 2904 integration. It deliberately does not implement a Reward Step handler because the authoritative grant transaction and Client ACK parser remain unresolved.

## 1. Client binary identity and packet callback boundary

The Library copy of `trgame_unpacked(1).exe` was materialized and SHA-256 rechecked. It matches the previously analyzed binary hash above. The opcode CSV was also materialized and independently hashed; its rows confirm:

- raw 615: `eServer_COLLECTION_HELPER_MISSION_GET_USER_MISSION_REQ`, no fixed body descriptor.
- raw 312: `eServer_COLLECTION_HELPER_MISSION_GET_USER_MISSION_ACK`, descriptor `b4`.
- raw 1651: `eServer_MISSION_GIVE_REWARD_STEP_REQ`, descriptor `b8 b4`.
- raw 836: `eServer_MISSION_GIVE_REWARD_STEP_ACK`, descriptor `b8 b4`.
- raw 1851: `eServer_MISSION_GIVE_REWARD_STEP_FAILED_ACK`, descriptor `b8 b2`.
- raw 1127 / 364: USERPOINT_VER2 request / ACK; ACK descriptor `b4 b4 b4`.

Static disassembly rechecked the callback wrappers:

- Success callback wrapper at VA `0x1415EC0D0` receives an 8-byte header pointer and a vector-like reward collection. It computes record count from begin/end pointers using a 20-byte stride, reads DWORD `header+4` for logging, clears the in-flight flag, triggers the Helper user-list refresh through the raw-615 sender, and forwards the record vector to `0x141666610`.
- Failure callback wrapper at VA `0x1415EC170` reads/logs DWORD `header+4`, obtains a parsed failure value, and forwards that value to the Client error/resource path at `0x141727200`.
- The 20-byte success record consumer at `0x141666610` reads the first three DWORDs per record and forwards them to the class dispatcher. The last eight bytes are not consumed by this callback path.
- User-list success wrapper at VA `0x1415ECB20` forwards its parsed payload to Helper manager callback `0x1400F3600`.

Important limitation: these are event/callback wrappers and consumers, not the raw network packet parser. This pass did not identify the parser that constructs the 8-byte header, success vector, or failure-value object. Therefore neither ACK header DWORD, the exact wire count placement, nor the two trailing reward-record DWORDs are assigned new semantics here.

## 2. Mapping and Server dispatch revalidation

Current generated manifest `AgentServer/AgentServer.Structuring.Opcode/R188607OpcodeTable.cs` contains these candidate name-matched entries:

- raw 615 -> logical 1747: Helper user-list request.
- raw 312 -> logical 1976: Helper user-list ACK.
- raw 1449 -> logical 1777: Guild Mission user-list request.
- raw 119 -> logical 158: Guild Mission user-list ACK.

The manifest's `ApprovedRxEntries` and `ApprovedTxEntries` are still empty. The existence of a generated entry is not approval and does not activate a mapping.

The manifest has no raw-1651 Reward Step request entry, no raw-836 success ACK entry, and no raw-1851 failure ACK entry. It does contain an unrelated name-matched row with raw 505 -> logical 1651 (`eServer_DOLIMPAN_RECEIVE_REWARD__ACK`); do not mistake that logical value for a Reward Step mapping.

Rechecked `ClientConnection.cs`: the existing Mission dispatch cases include generic mission update, generic mission complete-check, legacy Mission Give Reward, and Guild Mission user-list. There is no Helper user-list request/ACK dispatch and no Reward Step request/ACK dispatch. Consequently, the current source has no end-to-end Server route for these Helper packet operations.

## 3. Kind-15 progress path — validation boundary

Current Server source still supports kind 15 in `MissionHolder.UpdateByCondition`. For kinds 2, 3, and 15, it checks that the account has the mission and that its MissionKind matches, then persists the condition values supplied in the request through `mission_ConditionUpdateAchievedPoints` and updates the in-memory condition state from returned rows.

The generic `Mission.Handle_UpdateMission` path checks count, duplicate condition IDs, and that each condition belongs to the mission's configured ConditionGroup. It then calls `UpdateByCondition`. It does not call `MissionHolder.ConditionDBCheck`.

The separate `Handle_CompleteMission` path calls `ConditionDBCheck` before `usp_mission_CompleteMission`. The current `ConditionDBCheck` only includes condition types 12, 22, 26, 28, 37, 51, 75, 78, 94, and 113. Prior Helper resource analysis established that most Helper condition types fall outside this set.

Therefore:
- A kind-15 mission progress persistence route exists.
- The generic update request is not, by itself, proof that the submitted achieved-point values were independently validated against authoritative gameplay events.
- Do not grant Helper Reward Step items/points solely because the Client submitted a condition value or StepIndex.
- The Reward Step claim transaction must validate current mission progress and claim state server-side before issuing either reward class.

## 4. UserPoint class 2904 — read path is not a grant path

Current `LobbyHandle.Handle_GetUserPoint` reads one Int32 rewardGroup and calls `usp_requestUserPoint(userNum,rewardGroup)` for ordinary point categories. It returns the resulting accumulated/current values through `GetUserPoint`, whose serializer writes the logical USERPOINT_VER2 ACK opcode followed by three Int32 values. This is structurally consistent with Client raw 364 descriptor `b4 b4 b4`.

This confirms a generic read path that can query rewardGroup 2904 if the database supports it. It does not show how a Reward Step claim adds points to category 2904.

The only additional write-shaped clue found in the inspected source is the GM-only dialog `GMTool_GiveUserPoint.cs`, which calls `usp_GM_giveUserPoint` with nickname, rewardGroup, and point. This is an administrative tool path, not evidence that the Client Reward Step transaction uses that procedure or its data contract. Do not reuse it without a verified call path and database contract.

## 5. Legacy reward path remains non-equivalent

The existing `Mission.Handle_MissionGiveReward` calls `usp_mission_GiveRewardEx`, updates mission challenge state, and emits the legacy Mission Give Reward ACK. Its serializer writes 20-byte reward rows (five Int32s), with the first three fields structurally matching the Reward Step consumer's class/rewardID/amount reads.

That is only a reusable row-shape reference. No evidence establishes that the legacy stored procedure grants class 100 items or class 2904 points, advances Helper StepIndex, or atomically persists a Reward Step claim. It must not be repurposed as the new claim transaction based on record stride alone.

## 6. Current status

| Area | Evidence status |
|---|---|
| Client binary identity | SHA-256 revalidated |
| Client request/ACK opcode descriptors | CSV confirmed |
| Success/failure callback consumers | Static disassembly revalidated |
| Raw success/failure ACK parser and exact wire framing | Not resolved |
| Candidate Helper user-list mappings | Present in manifest; not approved |
| Helper user-list Server dispatch | Missing in inspected ClientConnection path |
| Reward Step mapping and dispatch | Missing |
| Kind-15 generic progress persistence | Existing source path |
| Authoritative validation of all Helper condition types | Incomplete |
| UserPoint 2904 read path | Existing generic read path |
| UserPoint 2904 Reward Step grant path | Unknown |
| Class-100 Reward Step grant transaction | Unknown |
| Atomic step-claim persistence / replay protection | Unknown |
| Client SQL schema / stored procedures | Not available; do not infer |
| Build / runtime / live Client verification | Not performed |

## 7. Source references revalidated

- `AgentServer/AgentServer.Structuring.Opcode/R188607OpcodeTable.cs` — blob `6addd0d07a046d9fd8a578e39dd7d2519d7fef76`
- `AgentServer/AgentServer.Network.Connection/ClientConnection.cs` — blob `2f3881b3d8c952a2b98d73d5d8a270fee59238f5`
- `AgentServer/AgentServer.Packet/Mission.cs` — blob `05046feeb3ae1666c8c58f8f0568d66fd644cffd`
- `AgentServer/AgentServer.Holders/MissionHolder.cs` — blob `da8956d24a316b065ca50030a71cdaab18a5a0ec`
- `AgentServer/AgentServer.Packet/LobbyHandle.cs` — blob `cf698ff79106acbe1cbfdcffec4ab200ac432d04`
- `AgentServer/AgentServer.Packet.Send/GetUserPoint.cs` — blob `6e5ee689f75bf0218b9f318bbbfdfe8cacf3c1ab`
- `AgentServer/AgentServer.Packet.Send/MissionGiveReward_ACK.cs` — blob `4c6e0f5f747f63af4c19d332898283b0fd7bb34a`
- `AgentServer/AgentServer.Dialog/GMTool_GiveUserPoint.cs` — blob `3f5aa96e51f1cdd9c224b9996a121f0f77187eab`

## 8. Exact next steps

1. Continue tracing the Client receive dispatcher/parser that constructs the Reward Step success and failure callback arguments. Prove header field reads, count location/width, record bounds, and failure-status normalization.
2. Trace the raw-312 Helper user-list ACK parser and establish its exact map/tree serialization before implementing the Server ACK.
3. Trace Client Helper callsites and the authoritative Server event sources for the Helper condition types not covered by `ConditionDBCheck`; do not trust client-supplied achieved points as a reward authorization.
4. Identify the existing Server-owned item-grant and point-grant transaction boundaries and verify whether they can atomically update the Helper step claim. Treat the GM point procedure and legacy mission reward procedure as clues only.
5. Only after those contracts are proven, add the exact mappings, dispatch, handler, ACK serializers, and persistence integration. Then run focused checks, one consolidated Release build, and staged live Client verification.

No production Server source, opcode approvals, SQL, or runtime configuration were changed in this pass.


## 2026-12-15 follow-up — Client sender and callback argument revalidation

- Exact sender sequence: `0x1400F8830` calls `0x140701E20`; it emits raw1651 (`0x0673`) with 12 bytes (MissionInfo descriptor payload +0x0C, MissionID, StepIndex), then conditionally emits raw1449 (`0x05A9`) with no body when `EnableMissionSystem` is not `false`. Both sends use `0x1406E8F90`.
- The raw1449 sidecar is separate from Reward Step's 12-byte body and must remain a separate Guild Mission refresh request. Existing raw1449->logical1777 mapping remains a candidate only; no approval was made.
- Success callback header DWORD +4 is used for logging; no ACK header field semantics are proven. Reward rows are passed separately as a 20-byte-stride vector.
- Failure callback receives a separate parsed failure DWORD through `r8`, dereferences it, and passes it to `0x141727200`; header DWORD +4 is separately logged. The error UI uses the parsed DWORD as an error selector.
- Helper raw312 success callback passes a tree/map-like object to `0x1400F3600`; that manager copies the object into its state using `0x1400E8BC0`. The raw312 parser and exact wire map layout remain unresolved.
- New report: `reports/R188607/R188607_RewardStep_Request_Send_And_Callback_Argument_Revalidation.md`.
- No Server source, opcode approvals, SQL, or runtime configuration changed. No build/runtime/live Client verification.
