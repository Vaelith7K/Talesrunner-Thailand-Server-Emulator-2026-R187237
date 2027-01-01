# R188607 Helper Step Thresholds and ConditionGroup Relationship

Date: 2026-12-15
Client: `trgame_unpacked(1).exe`
Server branch: `work/r187237-room-inner-opcode-compat`

## 1. Resource join and counts

Resources from `Vaelith7K/TalesRunner-R188607-Server-Research`:

- Helper CategoryInfo SHA: `5f115adf89abef74c815b5898b1a74f920f99857`
- ConditionGroupList SHA: `63760bde61c1836a1bbe0880357c5fddbc4286bb`
- ConditionGroup SHA: `153ac214aa96134edf33c6b3d32bf4758f303804`
- StepInfo SHA: `fabc22506918cc9015439e2a7cd5a8342c28642d`
- MissionRewardInfo SHA: `254e3c29f064cb6b3764d1a50cf101227a540690`

Strict numeric-row join:

- 103 Helper MissionIDs.
- 103 unique ConditionGroupNums.
- 263 ConditionGroup condition definitions.
- 320 StepInfo rows.
- 640 MissionRewardInfo rows for Helper MissionIDs.

## 2. StepInfo structure

StepInfo source columns are MissionID, MissionStep, AchievedPoint.

Step count per Helper mission:

| Steps | Missions |
|---:|---:|
| 1 | 6 |
| 2 | 8 |
| 3 | 76 |
| 5 | 12 |
| 10 | 1 |

All 103 missions have non-decreasing AchievedPoint thresholds as MissionStep increases. The threshold range is 1 through 3,600,000.

Example MissionID 23693 has ten steps with thresholds:

`100, 200, 500, 1000, 2000, 3500, 5000, 7000, 10000, 15000`.

## 3. ConditionGroup structure

Each Helper mission maps to one ConditionGroupNum.

- 23 missions have one condition definition.
- 80 missions have three condition definitions.
- Every one of the 103 groups has exactly one condition whose `fdGoalPoint` is the sentinel value `2,100,000,000`.
- The remaining 160 condition definitions are the additional two conditions in the 80 three-condition groups.

This sentinel is not the same value as the StepInfo AchievedPoint thresholds. Do not use the ConditionGroup sentinel as a step threshold.

## 4. Client UI confirms StepInfo threshold and step selector are separate

Inside the Client Collection Helper progression/UI routine `0x1400F7630`:

- `0x1400F30F0` supplies the StepInfo mapped DWORD (AchievedPoint threshold).
- `0x1400F2FA0` supplies the per-MissionID Helper progress-map value used to derive the selected/next step index.
- The routine keeps the mapped StepInfo value separately from the selected step index.
- MissionRewardInfo rows are filtered by their `+0x10` MissionStep field using the selected step index.

The Reward Step request builder also derives its StepIndex from the per-MissionID progress map; it does not use the StepInfo AchievedPoint threshold as the request StepIndex.

Therefore a Server implementation needs two separate values:

1. the current/next step state for the MissionID;
2. the AchievedPoint threshold for the requested MissionStep.

Do not conflate the step number with the achieved-point threshold.

## 5. Existing Server data model gap

Server `MissionInfo.cs` currently contains:

- MissionNum
- MissionKind
- challengeState
- challengeExpireTime
- collectionType
- ConditionInfo dictionary

There is no explicit Helper StepIndex/current-step field.

The inspected `MissionHolder.cs` loads condition and legacy collection mission data, but has no StepInfo or MissionRewardInfo loader. The existing kind-15 progress path can update condition values, but it does not establish a persisted per-step claim counter or load the StepInfo threshold/reward rows.

`challengeState` remains a possible overloaded source for the Client progress map, but this is unproven. Legacy handlers set it to 2 for completion and 5 for reward-claimed; do not assume those legacy values are the Helper step counter.

## 6. Handler design implications

- Validate the requested StepIndex against the per-MissionID step state.
- Load the corresponding StepInfo AchievedPoint threshold.
- Read authoritative condition progress and evaluate it against that threshold.
- Select exactly the MissionRewardInfo rows matching MissionID + MissionStep (two rows per Helper step in this resource set).
- Grant class 100 and class 2904 through proven Server persistence paths.
- Atomically persist reward claim and next-step state to prevent duplicate claims.

The current Server does not yet prove the authoritative event validation for most Helper fdTypes, nor the persistence path for the Helper step counter and class-2904 points. Do not implement a permissive client-trusting claim handler.

## 7. Verification boundary

- Static Client disassembly: StepInfo threshold and step selector are separate values; MissionRewardInfo filter uses MissionStep.
- Resource validation: 103 missions, 320 steps, 640 rewards, monotonic thresholds, one 2.1b sentinel condition per group.
- Server source validation: MissionInfo has no explicit step field; no StepInfo/RewardInfo loader found in MissionHolder.
- Build: not run.
- Runtime: not run.
- Live Client: not run.
- SQL: no new schema/procedure inferred.
