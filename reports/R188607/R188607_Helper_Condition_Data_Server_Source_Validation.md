# R188607 Helper Condition Data — Server Source Validation

Date: 2026-12-15
Server branch: `work/r187237-room-inner-opcode-compat`
HEAD before this documentation update: `90fb0064882beeb29231c06a09738f033381b6d0`
Client SHA-256: `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`

## 1. Client resource relationship

The following R188607 research-repository resources were decoded using their actual BOM/encoding:

| Resource | Blob SHA | Data rows | Schema |
|---|---|---:|---|
| `script/mission/levelmission/essencollectionhelpermissioninfo.txt` | `5f115adf89abef74c815b5898b1a74f920f99857` | 103 | `fdCategory,fdMissionNum` |
| `script/mission/essenmissionconditiongrouplist.txt` | `63760bde61c1836a1bbe0880357c5fddbc4286bb` | 22,675 | `fdNum,fdMissionNum,fdGroupNum` |
| `script/mission/essenmissionconditiongroup.txt` | `153ac214aa96134edf33c6b3d32bf4758f303804` | 48,017 | `fdConditionNum,fdGroupNum,fdType,fdOperatorType,fdGoalPoint,fdAccumulative` |
| `script/mission/levelmission/essenmissionstepinfo.txt` | `fabc22506918cc9015439e2a7cd5a8342c28642d` | 320 | `fdMissionNum,fdMissionStep,fdAchievedPoint` |
| `script/mission/essenmissionrewardinfo.txt` | `254e3c29f064cb6b3764d1a50cf101227a540690` | 31,044 | `fdMissionNum,fdClass,fdRewardID,fdAmount,fdMissionStep` |

Cross-file result:

- All 103 Helper MissionIDs in CategoryInfo also exist in ConditionGroupList.
- Those Helper missions map to 103 distinct GroupNums.
- Those 103 groups resolve to 263 ConditionGroup records.
- The 320 StepInfo rows belong to 103 unique Helper MissionIDs.
- This confirms that the Helper missions are connected to the shared ConditionGroup/ConditionGroupList data, not an isolated list with no condition metadata.

For the 263 condition rows used by Helper missions:

- `fdOperatorType=0`: 79 rows.
- `fdOperatorType=2`: 104 rows.
- `fdOperatorType=4`: 80 rows.
- `fdAccumulative=true`: 103 rows; false: 160 rows.
- Type distribution includes 0, 1, 2, 16, 17, 22, 26, 34, 39, 44, 51, 54, 60, 63, 65, 71, 79, 84, 103, 119, 128, 129, 130, 139, 146, 148, 150, 151, 152, 153, 154, and 155.

Example rows from groups used by Helper missions:

- `62128,13283,54,2,2100000000,true`
- `62135,13290,1,0,701,false`
- `62136,13290,0,4,0,false`
- `62137,13290,44,2,2100000000,true`

## 2. Existing Server condition data model

Source: `AgentServer/AgentServer.Holders/MissionHolder.cs`.

Existing static indexes:

- `ConditionGroupInfo`: `missionNum -> groupNum`.
- `ConditionInfo`: `groupNum -> List<MissionConditionData>`.
- `ConditionInfoByConditionNum`: `conditionNum -> MissionConditionData`.

`LoadMissionDataInfo()` invokes `Mission_LoadConditionGroupInfo()` and `Mission_LoadConditionInfo()`.

The loaders use these existing database objects:

- `Mission_LoadConditionGroupInfo()` selects `fdMissionNum` and `fdGroupNum` from `EssenMissionConditionGroupList`.
- `Mission_LoadConditionInfo()` selects `fdGroupNum, fdConditionNum, fdType, fdOperatorType, fdGoalPoint, fdAccumulative` from `EssenMissionConditionGroup`, then constructs `MissionConditionData` with those same fields.

This Server data model structurally mirrors the R188607 Client ConditionGroup resources and the newly traced Client indexes. This is source-level compatibility evidence for the condition data shape; it is not proof that the live database currently contains the same R188607 rows.

## 3. Existing Server condition evaluation/update coverage

`MissionHolder.ConditionDBCheck()` currently builds DB-check lists only for condition types:

`12, 22, 26, 28, 37, 51, 75, 78, 94, 113`

It calls `Mission.mission_ConditionDBCheck` for those selected rows and compares returned progress with `goalPoint`.

`MissionHolder.UpdateByCondition()` has separate branches:

- For mission kinds 1 and 8, it only updates entries whose `operatorType == 2`; it special-cases types 8 and 18 as +1 and type 71 as +event value, with a default +1 for other types in that branch.
- For mission kinds 2, 3, and 15, it accepts supplied condition values and persists changed values through `Mission.mission_ConditionUpdateAchievedPoints`.

The Helper subset contains 79 rows with operator 0 and 80 rows with operator 4. The inspected `UpdateByCondition` branch does not directly process those operators. This does not prove that the entire Server lacks support elsewhere, but it is a concrete gap in the inspected generic update path. The actual mission kind and event/update route for the new Helper missions must be traced before reusing it.

## 4. Existing Collection and reward handlers are not the new Reward Step handler

Source: `AgentServer/AgentServer.Packet/Mission.cs`.

- `Handle_CollectionMissionInfo` reads one Int32 category/type and sends `CollectionMissionInfo_ACK`. It is a collection metadata request, not the new Reward Step request.
- `Handle_MissionGiveReward` reads two Int32 values (`missionKind`, `missionNum`), locks `currentAccount.missionLock`, calls `mission_GiveRewardEx`, updates the legacy mission challenge state, sets TR/EXP refresh flags, and sends `MissionGiveReward_ACK`.
- `mission_GiveRewardEx` calls legacy stored procedure `usp_mission_GiveRewardEx` and reads two result sets: MissionNum rows and `ExchangeItemInfo` reward rows (`rewardType`, `rewardID`, `amount`, `playTime`).

The new Client method `RequestMissionGiveRewardStep` sends native opcode 1651 with a 12-byte payload after the opcode (pointer-derived MissionInfo payload DWORD +0x0C, MissionID, StepIndex). The current Server legacy enum/dispatch has no Reward Step-specific handler. The old two-Int32 MissionGiveReward path is not equivalent based on the observed request layout or ACK consumer.

## 5. Reward catalogue and persistence gap

- The current `MissionHolder` source has no loader/index for the new `EssenMissionRewardInfo` resource.
- `ItemHolder.cs` is primarily an item metadata/configuration loader; no generic `AddItem/GiveItem` reward transaction API was found in that class.
- The legacy MissionGiveReward path relies on `usp_mission_GiveRewardEx` for the database operation and returns reward rows for the ACK. Its stored procedure body is not part of the inspected Client evidence and is not the new Client's SQL contract.
- The Helper CategoryInfo schema is `fdCategory,fdMissionNum`; the existing Server collection loader reads `fdCollectionNum,fdMissionNum,fdType` from `EssenCollectionMissionInfo`. The category/type columns may be related, but the source files and SQL query do not prove they are the same dataset. Do not map them by name alone.

## 6. Implementation implications

What can be reused as source-level infrastructure:

- Existing `MissionHolder.ConditionGroupInfo`, `ConditionInfo`, and `ConditionInfoByConditionNum` match the Client's ConditionGroup/ConditionGroupList indexing model.
- Existing per-user mission condition progress structures and update methods may be relevant after the Helper mission kind and update path are identified.

What is not yet safe to reuse:

- `Mission.Handle_MissionGiveReward` / `usp_mission_GiveRewardEx`.
- Existing `CollectionMissionInfo_ACK` as a substitute for Helper category data.
- The current generic condition update path for operator 0/4 rows without tracing the actual Helper event path.
- Any inferred SQL schema or new stored procedure.

No code was changed in this increment.

## 7. Verification boundary and next steps

- Static Client disassembly: completed for ConditionGroup parser/validator and Reward Step request/ACK consumer.
- External resource cross-check: completed for all five listed resources.
- Server source validation: existing condition model confirmed; Reward Step handler/reward persistence gap remains.
- Build: not run.
- Runtime test: not run.
- Live Client verification: not run.
- SQL contract for the new Client: unknown.

Next:

1. Trace the Server mission-kind assignment and user-progress loading for Helper MissionIDs 23692–23794.
2. Identify how the existing Server event handlers populate the 263 Helper condition records, especially operator 0 and 4.
3. Determine whether `EssenCollectionMissionInfo` and `EssenCollectionHelperMissionInfo` are actually the same dataset before reusing the old CollectionMissionInfo handler.
4. Trace the Reward Step success ACK serialization and grant transaction; do not implement a mutating handler until the authoritative reward source and transaction boundary are established.


## 2026-12-15 correction — Helper mission kind is 15, not the legacy kind-11 collection path

Client `EssenMissionInfo.txt` (SHA `adcd2afaf3971d40261bd04ce7c2b0b61eef3851`) contains all 103 Helper MissionIDs; the second numeric field is 15 for every ID. The Client uses descriptor `+0x08` as a kind-like value in a separate lookup path, while the Reward Step request reads descriptor `+0x0C` as request DWORD 0. Do not conflate these offsets.

The Server generic `mission_GetMissionUserInfo` loads mission kind/challengeState and stores kinds other than 3 and 9 in `User.Mission.MissionInfo`, including kind 15. `Handle_UpdateMission` and `MissionHolder.UpdateByCondition` explicitly support kind 15 and persist condition progress through the existing condition update path.

The earlier kind-11 `optional_collectionMission_Load` path is a separate legacy collection mission path and is withdrawn as a proposed Helper backend. `MissionInfo.challengeState` remains only a candidate for the Client Helper map value; the raw312 parser and DB semantics are not yet proven.

## 2026-12-15 addendum — Type154 source and progress guard

The earlier Server-source gap for Type154 is now narrowed: raw1989 Individual Game Record Notify -> CTRNetEventHandler slot292 -> Type154 event (154,1); the second DWORD is Server-returned distance and the Client evaluator divides it by 100. MissionHolder.UpdateByCondition kind15 now recomputes that value from existing usp_IndividualRecordGetGame.fdDistance rather than trusting the client. Full evidence: R188607_Helper_Type154_IndividualGameRecord_Receive_And_Server_Crosswalk.md and R188607_Helper_Type154_ServerProgress_Authoritative_Read_Guard.md.

This does not close the remaining Helper condition families or Reward Step persistence/grant boundary. No claim handler, StepIndex cursor, or class100/class2904 transaction has been added.
