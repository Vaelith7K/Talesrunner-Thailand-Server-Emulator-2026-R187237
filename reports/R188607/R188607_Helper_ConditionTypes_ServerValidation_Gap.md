# R188607 Helper Condition Types — Server Validation Gap

Date: 2026-12-15
Client: `trgame_unpacked(1).exe`
Server branch: `work/r187237-room-inner-opcode-compat`

## 1. Helper condition resource join

Resources:

- CategoryInfo: `script/mission/levelmission/essencollectionhelpermissioninfo.txt`, SHA `5f115adf89abef74c815b5898b1a74f920f99857`
- ConditionGroupList: `script/mission/essenmissionconditiongrouplist.txt`, SHA `63760bde61c1836a1bbe0880357c5fddbc4286bb`
- ConditionGroup: `script/mission/essenmissionconditiongroup.txt`, SHA `153ac214aa96134edf33c6b3d32bf4758f303804`

Join keys:

- CategoryInfo `fdMissionNum` -> ConditionGroupList `fdMissionNum`
- ConditionGroupList `fdGroupNum` -> ConditionGroup `fdGroupNum`

Result:

- 103 Helper MissionIDs.
- 103 matching GroupList rows and 103 unique GroupNums.
- 263 condition definitions for those groups.
- 263 unique ConditionNums.

## 2. Helper condition type distribution

ConditionGroup schema: `fdConditionNum,fdGroupNum,fdType,fdOperatorType,fdGoalPoint,fdAccumulative`.

Helper `fdType` counts:

| fdType | Rows |
|---:|---:|
| 0 | 80 |
| 1 | 64 |
| 2 | 4 |
| 16 | 1 |
| 17 | 1 |
| 22 | 2 |
| 26 | 1 |
| 34 | 1 |
| 39 | 1 |
| 44 | 51 |
| 51 | 2 |
| 54 | 2 |
| 60 | 1 |
| 63 | 1 |
| 65 | 9 |
| 71 | 1 |
| 79 | 2 |
| 84 | 1 |
| 103 | 1 |
| 119 | 1 |
| 128 | 1 |
| 129 | 1 |
| 130 | 1 |
| 139 | 1 |
| 146 | 1 |
| 148 | 1 |
| 150 | 1 |
| 151 | 1 |
| 152 | 13 |
| 153 | 13 |
| 154 | 1 |
| 155 | 1 |

Operator distribution is mixed; most definitions use operator 2, while types 0/1 and 152/153 also use other operator values. Preserve the exact `fdOperatorType` and `fdGoalPoint` per row; do not flatten them into one generic condition rule.

## 3. Comparison with current Server ConditionDBCheck

The inspected Server `MissionHolder.ConditionDBCheck` selects only these condition types:

`12, 22, 26, 28, 37, 51, 75, 78, 94, 113`

Only three of those types occur in the Helper set: 22, 26, and 51. The remaining Helper types—including 0, 1, 2, 16, 17, 44, 65, and 152–155—are not covered by that inspected DB-check switch.

This is a data-backed coverage gap for the current `ConditionDBCheck`; it is not a claim that no other Server event code exists anywhere. Further source tracing is required for each type.

## 4. Existing kind-15 update path and trust boundary

The Server already has a kind-15 path:

- `Mission.Handle_UpdateMission` reads kind, MissionID, count, and conditionNum/achievedPoint pairs.
- It checks that conditionNums are unique and belong to the mission's configured group.
- `MissionHolder.UpdateByCondition` accepts kinds 2, 3, and 15, checks that the user's MissionInfo exists and has the same MissionKind, then updates the in-memory achieved-point values and persists them through `usp_mission_ConditionUpdateAchievedPoints`.

The inspected update path does not derive the achievedPoint from an authoritative event for each Helper fdType. It accepts the client-supplied value after membership/duplicate checks. The separate `ConditionDBCheck` is used by the legacy completion path and covers only its fixed subset of types.

Therefore the current source proves kind-15 condition progress can be loaded/updated, but it does not prove independent Server validation of most Helper condition types. A new Reward Step handler must not grant rewards solely because the client reports a completed step or sends an arbitrary challengeState.

## 5. Consequence for Reward Step

The Helper StepInfo resource has 320 (MissionID, StepIndex) rows, and MissionRewardInfo has exactly two reward rows for each pair (class 100 and 2904). The Server must validate that the relevant conditions/achieved points satisfy the selected step's `fdAchievedPoint` threshold before issuing those records.

The current Server has no proven complete evaluator for the Helper fdType set and no new Reward Step grant transaction. Do not implement a permissive handler that trusts client-reported progress.

## 6. Next steps

1. Trace Client event producers for Helper fdTypes, prioritizing 44, 65, and 152–155.
2. Map those events to authoritative Server events/data already available.
3. Determine whether the new Helper state map is `MissionInfo.challengeState` or a separate per-step progress value.
4. Only then implement step-threshold validation and reward grant/persistence.


## 2026-12-15 addendum — StepInfo threshold is separate from ConditionGroup goal

Helper StepInfo has 320 rows across 103 missions; all per-mission thresholds are non-decreasing and range 1..3,600,000. Every Helper ConditionGroup has one fdGoalPoint sentinel 2,100,000,000, so this value must not be mistaken for the step threshold. The Client UI separately obtains StepInfo AchievedPoint and the per-MissionID step selector. See `reports/R188607/R188607_Helper_StepThresholds_And_ConditionGroup_Relationship.md`.


## 2026-12-15 addendum — exact Helper Type154 resource row

A byte-encoding-aware re-read of the three resource joins confirms the counts above are 103 Helper MissionIDs, 103 unique GroupNums, and 263 condition definitions. Exactly one Helper condition has fdType154:

- MissionID 23693
- GroupNum 13284
- ConditionNum 62129
- fdOperatorType 2
- fdGoalPoint 2,100,000,000
- fdAccumulative true

The 2.1b value is the ConditionGroup fdGoalPoint sentinel, not the StepInfo threshold. The Client ConditionGroup parser stores fdGoalPoint at record +0x10. The type154 Alchemist map lookup key is still unresolved; do not assume it is ConditionNum or fdGoalPoint.

An intermediate count of 104 missions / 321 steps was a parsing artifact caused by including UTF-8 BOM-prefixed header rows in CategoryInfo and StepInfo. The correct counts remain 103 missions / 320 steps / 640 reward rows.

## 2026-12-15 correction — Type154 progress now has a narrow Server-owned source

The earlier statement that Helper Type154 had no authoritative Server progress source is superseded. Client raw1989 eRoom_INDIVIDUAL_GAME_RECORD_NOTIFY second DWORD is the Server-returned Individual Game Record distance; the Client Type154 evaluator reads that value and divides by 100. MissionHolder.UpdateByCondition now overrides client-supplied achievedPoint for Type154 in kind15 using existing usp_IndividualRecordGetGame.fdDistance / 100, preserving monotonicity when the definition is accumulative. See R188607_Helper_Type154_ServerProgress_Authoritative_Read_Guard.md.

The broader coverage gap remains: other Helper condition types still need authoritative sources. MissionHolder.ConditionDBCheck still does not include Type154, so this progress update guard must not be misrepresented as a complete mission-completion or Reward Step claim validator. usp_mission_CompleteMission SQL body remains unavailable.


## 2026-12-15 addendum — Type44/65 resource semantics and Client event IDs

Resource cross-reference now confirms:
- Type44: 51 Helper missions (23699–23749), described as playing a named stage N times.
- Type65: 9 Helper missions (23750–23758), described as clearing a named boss stage on Normal N times.
- Type65 basic/Normal map-list codes are documented in R188607_Helper_Type44_Type65_StageEvent_And_Server_Result_Audit.md.

Client event emission:
- Type44 event44 is emitted from 0x141655E80 with a value from an optional-like payload and dispatched via 0x1417237B0.
- Type65 event65 value1 is emitted by 0x141474D74 and 0x1414765BE.
- The Type44/65 evaluators use nested condition child records; Type65 additionally queries nested child types156/157.

Server boundary:
- NormalRoom has PlayingMapNum/GameMode/RoomKindID; GameRoomEvent.Execute_GameEnd is the result boundary.
- GameRoomHandle.Handle_GameEndInfo directly accepts Client-supplied GameEndType and RaceDistance. Consequently, GameEndType alone cannot authorize Type65 Normal boss-clear progress.
- Type44's optional event value still needs exact mapping to Server PlayingMapNum. Type65 needs a server-verifiable boss-clear/difficulty predicate. No production code changed for these types.


## 2026-12-15 addendum — complete AgentServer Packet callsite sweep and DB-check overlap

- All 64 tracked C# files under `AgentServer/AgentServer.Packet/` were fetched from the target branch and searched for mission condition update/validation calls. The only `MissionHolder.UpdateByCondition` callsite in that directory is `Mission.Handle_UpdateMission`; no other Packet handler directly bridges its gameplay event into a Server-derived Helper condition update.
- `Handle_UpdateMission` validates count, duplicate ConditionNums, and ConditionGroup membership, then persists the Client-supplied achievedPoint. For kind15, only Type154 is recomputed from `usp_IndividualRecordGetGame.fdDistance / 100`; other Helper types remain Client-fed in this path.
- Current `ConditionDBCheck` switch overlaps only Helper types 22, 26, and 51. Resource crosswalk: Type22 rows are Mission 23787 / Condition 62379 / operator0 / goal60203 (Occupation War reward group) and Mission 23794 / Condition 62388 / operator0 / goal77667 (Angler's Rod ownership group); Type26 is Mission23792 / Condition62386 / operator2 / sentinel goal; Type51 rows are Mission23787 / Condition62381 and Mission23794 / Condition62390, both operator2 / sentinel goal.
- GroupDesc strings describe the mission objective, not necessarily each child condition's full semantics. SQL body `usp_mission_ConditionDBCheck` is unavailable.
- Legacy `Handle_CompleteMission` calls UpdateByCondition -> ConditionDBCheck -> `usp_mission_CompleteMission`; this does not validate new Reward Step claims or provide per-MissionID StepIndex persistence / atomic class100+class2904 grant.
- This pass is static source/resource inspection only. No production code, opcode, SQL, migration, config, DB, build, runtime, or live Client changes/tests.
