# R188607 Helper Mission Kind 15 — Existing Server Progress Path

Date: 2026-12-15
Client: `trgame_unpacked(1).exe`
Client SHA-256: `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`
Server branch: `work/r187237-room-inner-opcode-compat`

## 1. Client resource proof

Resource: `script/mission/essenmissioninfo.txt`
Blob SHA: `adcd2afaf3971d40261bd04ce7c2b0b61eef3851`

The file has no textual header row. Matching its first two numeric columns against the 103 MissionIDs from `essencollectionhelpermissioninfo.txt` gives:

- 103/103 Helper MissionIDs found.
- The second numeric field is `15` for all 103 rows.
- The second numeric field is used by the Client MissionInfo descriptor as a kind-like value (see Client descriptor access below), consistent with the `fdKind` field in the MissionInfo resource schema.

Helper CategoryInfo blob SHA: `5f115adf89abef74c815b5898b1a74f920f99857`.

## 2. Client MissionInfo descriptor field distinction

The Client looks up a MissionInfo descriptor by MissionID through `0x141726D80`.

A separate Client path at `0x140134500` reads descriptor DWORD `+0x08` and passes it to `0x141724910`, which checks that value against the MissionInfo manager's kind lookup tree. This is consistent with descriptor `+0x08` carrying the kind-like value (15 for the Helper MissionIDs).

The Reward Step request builder at `0x1400F8B93` reads descriptor DWORD `+0x0C` into request DWORD 0. This is a different offset from the kind-like `+0x08` field.

Therefore:

- Helper MissionInfo kind-like value: 15.
- Reward Step request DWORD 0: descriptor `+0x0C`, semantics still unknown.
- Reward Step request DWORD 1: MissionID.
- Reward Step request DWORD 2: StepIndex (derived by the Client from its Helper user-state map value + 1).

Do not interpret request DWORD 0 as MissionKind 15 without additional evidence.

## 3. Existing Server user mission loading supports kind 15

Source: `AgentServer/AgentServer.Packet/Mission.cs`.

- `Handle_GetUserMissionInfo` calls `mission_GetMissionUserInfo` and sends `GetUserMissionInfo_ACK`.
- `mission_GetMissionUserInfo` calls existing stored procedure `usp_mission_GetMissionUserInfo`.
- For each returned row it stores `missionNum`, `kind`, `challengeState`, and `challengeExpireTime` in `MissionInfo`.
- Kind 3 is stored in DailyMission; kind 9 is excluded; other kinds, including 15, are stored in `User.Mission.MissionInfo`.

Thus the current Server's generic mission loader already has an in-memory user mission record path for kind 15.

## 4. Existing Server condition progress update supports kind 15

Source: `AgentServer/AgentServer.Packet/Mission.cs` and `AgentServer/AgentServer.Holders/MissionHolder.cs`.

- `Handle_UpdateMission` reads kind, MissionID, count, then conditionNum/value pairs.
- It validates that condition IDs are unique and belong to the MissionID's group in `ConditionGroupInfo` / `ConditionInfo`.
- It calls `MissionHolder.UpdateByCondition`.
- The `UpdateByCondition` branch for kinds 2, 3, and 15 verifies that the user's MissionInfo exists and that `MissionInfo.MissionKind == kind`, then persists supplied achieved-point values through `Mission.mission_ConditionUpdateAchievedPoints` (`usp_mission_ConditionUpdateAchievedPoints`).

This confirms the existing Server can load kind-15 user missions and update their shared ConditionGroup progress. It does not prove the new Reward Step claim flow is implemented.

## 5. Condition validation boundary

`MissionHolder.ConditionDBCheck` only selects condition types:

`12, 22, 26, 28, 37, 51, 75, 78, 94, 113`

The Helper condition subset includes many additional types and operators. The generic kind-15 `Handle_UpdateMission` path validates condition membership and persists supplied values, but the inspected `ConditionDBCheck` is not a complete evaluator for all Helper conditions.

`Handle_CompleteMission` invokes `ConditionDBCheck` and then `mission_CompleteMission`; that legacy completion flow must not be assumed equivalent to the new step-by-step claim flow.

## 6. Why the old Collection Mission kind-11 path is not the Helper source

The Server's `optional_collectionMission_Load` / `collectionMission_GetUserMission` path calls `usp_collectionMission_GetUserMission` with `missionKind=11`. This is a separate legacy collection mission loader.

Because all 103 Helper MissionIDs have Client MissionInfo kind 15, the kind-11 path is not evidence for the new Helper mission user-state map. Do not use it as the new Helper list backend unless a separate mapping is proven.

## 7. challengeState and Reward Step boundary

The Server's generic `MissionInfo` contains `challengeState`, and `mission_GetMissionUserInfo` loads it for kind-15 missions. This is a plausible source for the Client Helper state map, whose accessor returns a stored integer +1 for StepIndex.

However, the legacy Server completion/reward handlers use challengeState values 2 and 5 for completed/rewarded states. This does not prove that the kind-15 Helper `challengeState` is the same zero-based step counter consumed by the Client. The raw312 parser and the DB semantics remain unverified.

The old `mission_GiveRewardEx` calls `usp_mission_GiveRewardEx` with missionKind, missionNum, lucky, challengeState, and strengthenItemNum. The old handler uses challengeState 5. Do not reuse this procedure for Reward Step without proof that it supports step-indexed claims and the new reward transaction.

## 8. Verification boundary and next steps

- Static Client resource check: all 103 Helper MissionIDs have second numeric MissionInfo field 15.
- Static Client disassembly: descriptor +0x08 is used as a kind-like lookup value; request DWORD 0 reads descriptor +0x0C separately.
- Server source validation: generic user mission loading and condition update paths include kind 15.
- Build: not run.
- Runtime test: not run.
- Live Client verification: not run.
- SQL schema/procedure body: not available/verified for the new Client.

Next:

1. Trace the MissionInfo parser to map descriptor +0x08 and +0x0C to exact resource columns.
2. Trace raw312 packet parsing and determine whether its map value equals `MissionInfo.challengeState` or another step-progress field.
3. Determine how kind-15 Helper Step claims update progress and grant class-100/class-2904 rewards; do not infer a new SQL procedure or reuse the legacy one.


## 2026-12-15 correction — Helper condition coverage quantified

Helper CategoryInfo -> ConditionGroupList -> ConditionGroup join yields 103 missions, 103 unique GroupNums, and 263 condition definitions. The Helper fdType set is broad; only 22, 26, and 51 overlap the Server `ConditionDBCheck` types. The existing kind-15 update path persists client-supplied achievedPoint values after membership/duplicate checks; it does not prove event-level validation for the other Helper types.

See `reports/R188607/R188607_Helper_ConditionTypes_ServerValidation_Gap.md`. Do not use the kind-15 update path alone as Reward Step eligibility proof.


## 2026-12-15 addendum — Generic mission update/complete path

Client raw1169 and raw1214 request layouts match existing Server handlers logical1983 and356; both generic handlers can operate on kind15 records. ACK serializers match raw1749, raw1750, and raw2017 descriptors. Direct Helper-manager use of these generic requests remains unproven. See `reports/R188607/R188607_MissionUserUpdate_CompleteCheck_Existing_Server_Path.md`.


## 2026-12-15 addendum — Step state is separate from StepInfo threshold

The Client UI obtains StepInfo AchievedPoint separately from the per-MissionID progress-map value used to select the current/next step. The Server MissionInfo model has no explicit step field; challengeState remains unproven. ConditionGroup fdGoalPoint sentinel 2,100,000,000 is not the step threshold. See `reports/R188607/R188607_Helper_StepThresholds_And_ConditionGroup_Relationship.md`.

## 2026-12-15 correction — Type154 is no longer client-trusted in kind15 UpdateByCondition

The earlier statement that the kind15 update path persists all supplied achievedPoint values is now too broad. MissionHolder.UpdateByCondition now special-cases Condition Type154: it reads the existing Server-owned usp_IndividualRecordGetGame.fdDistance, computes /100 as proven by Client disassembly, and persists the Server value instead of the client value. For the current accumulative Type154 definition it prevents regression. DB read errors fail closed through the existing UpdateMissionFailed ACK path.

This does not validate other Helper types, StepIndex, or Reward Step claims. ConditionDBCheck remains a separate legacy completion check that does not include Type154; do not assume this patch proves Handle_CompleteMission eligibility because the usp_mission_CompleteMission body is unavailable.
