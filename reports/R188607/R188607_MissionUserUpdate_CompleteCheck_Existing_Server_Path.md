# R188607 Generic Mission Update and Complete-Check — Existing Server Path

Date: 2026-12-15
Client SHA-256: `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`
Server branch: `work/r187237-room-inner-opcode-compat`

## 1. Client request packet evidence

Client CSV:

- `1169,eServer_MISSION_USER_MISSION_UPDATE_REQ,`
- `1749,eServer_MISSION_USER_MISSION_UPDATE_ACK,b8 b8`
- `1750,eServer_MISSION_USER_MISSION_UPDATE_FAILED_ACK,b8 b4 b2`
- `1214,eServer_MISSION_USER_MISSION_COMPLETE_CHECK_REQ,`
- `2017,eServer_MISSION_USER_MISSION_COMPLETE_CHECK_ACK,b8 b2`

Static sender disassembly:

### Raw 1169 — User Mission Update

Sender around `0x140700D11` writes:

1. raw opcode 1169;
2. 8-byte mission key (two Int32 values);
3. 4-byte condition count;
4. repeated 8-byte condition records.

The Server handler reads the same logical sequence: kind, missionNum, count, then conditionNum/achievedPoint pairs.

### Raw 1214 — User Mission Complete Check

Sender around `0x1407012A6` writes:

1. raw opcode 1214;
2. 8-byte mission key (two Int32 values);
3. 2-byte field;
4. 4-byte condition count;
5. repeated 8-byte condition records.

The Server handler reads kind, missionNum, short field, count, then conditionNum/achievedPoint pairs.

The exact semantic name of the 2-byte field is not assigned here.

## 2. Existing Server dispatch and handlers

- `ClientConnection.cs` dispatches logical 1983 to `Mission.Handle_UpdateMission`.
- `ClientConnection.cs` dispatches logical 356 to `Mission.Handle_CompleteMission`.
- `Handle_UpdateMission` validates unique condition IDs and that they belong to the mission's configured group, then calls `MissionHolder.UpdateByCondition`.
- `UpdateByCondition` supports mission kinds 2, 3, and 15.
- `Handle_CompleteMission` updates condition values, invokes `MissionHolder.ConditionDBCheck`, and calls the existing mission completion transaction.

This proves the generic Server mission progress/completion path can accept kind-15 mission records. It does not prove that the Helper-specific UI directly invokes these generic requests; direct Client callsite linkage from `CTRCollectionHelperMissionManager` remains to be traced.

## 3. Existing Server ACK serializers

- `UpdateMission_ACK` uses logical 1903 and writes kind, missionNum, conditionNum, achievedPoint: 16 bytes, matching Client raw1749 descriptor `b8 b8`.
- `UpdateMissionFailed_ACK` uses logical 257 and writes kind, missionNum, conditionNum, reason (Int16): 14 bytes, matching Client raw1750 descriptor `b8 b4 b2`.
- `CompleteMission_ACK` uses logical 128 and writes kind, missionNum, short: 10 bytes, matching Client raw2017 descriptor `b8 b2`.

## 4. Evidence-backed opcode metadata correction

The Server already had `UpdateMissionFailed_ACK` but wrote its logical opcode as a hardcoded `(short)257`. The Client CSV names raw1750 as `eServer_MISSION_USER_MISSION_UPDATE_FAILED_ACK`, and the existing serializer body matches its descriptor.

Small source correction made:

- `Opcodes.cs`: added `eServer_MISSION_USER_MISSION_UPDATE_FAILED_ACK = 257`.
- `R188607OpcodeTable.cs`: added candidate raw1750 -> logical257.
- `UpdateMission_ACK.cs`: replaced the hardcoded `(short)257` with the named enum.

This is candidate metadata and a named constant only. `ApprovedRxEntries` and `ApprovedTxEntries` remain empty, so no runtime mapping was activated by this change.

Candidate mappings now include:

- raw1169 -> logical1983
- raw1749 -> logical1903
- raw1750 -> logical257
- raw1214 -> logical356
- raw2017 -> logical128

## 5. Helper relationship and remaining validation gap

The Helper MissionInfo records are kind 15, and the generic Server update path supports kind 15. However:

- the Client Helper-specific raw615 user-list request still has no Server handler/ACK serializer;
- the Client Reward Step raw1651 request still has no Server handler/ACK serializer;
- the Helper condition set includes many fdTypes not covered by the current Server `ConditionDBCheck`;
- the current kind-15 update path persists client-supplied achievedPoint values after membership checks; it does not prove event-level validation for all Helper condition types;
- direct Client linkage from the Helper manager to raw1169/raw1214 is not yet proven.

Do not treat the existing generic mission update path as sufficient proof for Reward Step eligibility.

## 6. Verification boundary and next steps

- Static Client disassembly: request body layouts for raw1169/raw1214 traced.
- Client CSV: request/ACK/failure descriptors checked.
- Server source validation: dispatch, handlers, and ACK serializer sizes match.
- Opcode metadata: candidate raw1750->257 added; not approved.
- Build: not run.
- Runtime test: not run.
- Live Client verification: not run.
- SQL: unchanged.

Next:

1. Trace whether the Helper-specific manager calls the generic raw1169/raw1214 requests.
2. Map Helper fdTypes to authoritative Server event producers and close the validation gap.
3. Continue raw312 parser/state-map semantics and Reward Step raw1651 handler/transaction.
