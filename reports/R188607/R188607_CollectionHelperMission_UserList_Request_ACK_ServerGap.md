# R188607 Collection Helper Mission User List — Request/ACK and Server Gap

Date: 2026-12-15
Client: `trgame_unpacked(1).exe`
Client SHA-256: `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`
Server branch: `work/r187237-room-inner-opcode-compat`
HEAD before this documentation update: `7f6c2c444f2056a332f073f54c4fa69490214655`

## 1. Client user-list request

The Client helper-list request is native opcode 615:

`eServer_COLLECTION_HELPER_MISSION_GET_USER_MISSION_REQ`

The sender is `0x140703B30`. It writes raw opcode `0x267` (615) through the Client send path and does not append a request body.

This request is sent from the Helper manager path and is also sent after the Reward Step success callback to refresh the user's Helper mission state.

## 2. Client success/failure ACK callbacks

The Client opcode CSV contains:

- `312,eServer_COLLECTION_HELPER_MISSION_GET_USER_MISSION_ACK,b4`
- `615,eServer_COLLECTION_HELPER_MISSION_GET_USER_MISSION_REQ,`
- `2051,eServer_COLLECTION_HELPER_MISSION_GET_USER_MISSION_FAILED_ACK,`

Success wrapper:

- `0x1415ECB20` obtains the Helper manager through `0x1400F2E00`.
- It passes the ACK data to `0x1400F3600`.
- `0x1400F3600` replaces/merges the manager's user-state tree at `manager+0x28` through `0x1400E8BC0`.

Failure wrapper:

- `0x1415ECB40` logs `CTRCollectionHelperMissionManager::onRecvUserCollectionHelperMissionListFailed`.
- The CSV does not declare a fixed payload descriptor for raw 2051. Do not assign an error-field width or semantic from the log alone.

## 3. User-state map and Reward Step connection

The Client Helper manager accessor `0x1400F2FA0` searches the tree at `manager+0x28` using MissionID as the key. When found, it returns the stored DWORD value plus one; when absent, it returns one.

The Reward Step request builder `0x1400F8830` uses that returned value as the third request DWORD:

- R8D passed to the send routine: MissionID.
- R9D passed to the send routine: the `manager+0x28` value plus one.
- The send routine `0x140701E20` serializes the request's three DWORDs: the previously traced pointer-derived MissionInfo payload `+0x0C`, MissionID, and this one-based StepIndex.

Therefore the Client code establishes that the Helper user-state map value is a zero-based integer used to derive the next StepIndex (stored value + 1). The exact business name of that stored integer is not assigned solely from this Client accessor.

This links the two Client flows:

1. raw 615 requests the user's Helper mission state.
2. raw 312 returns the state map consumed at `manager+0x28`.
3. Reward Step request 1651 uses the map value + 1 as StepIndex.
4. Reward Step success triggers another raw 615 request to refresh the map.

The raw312 CSV descriptor `b4` supports a 4-byte fixed count field. The callback consumer operates on a map-like tree with integer keys and integer values. The exact byte-level sequence and count/entry framing have not yet been proven by tracing the packet parser.

## 4. Server opcode/dispatch state

Existing Server enum values:

- `eServer_COLLECTION_HELPER_MISSION_GET_USER_MISSION_REQ = 1747`
- `eServer_COLLECTION_HELPER_MISSION_GET_USER_MISSION_ACK = 1976`

Existing R188607 candidate table entries:

- raw 615 -> logical 1747
- raw 312 -> logical 1976

These are candidates only. The table's approved RX/TX lists remain empty for these entries. No opcode approval was added.

Source inspection found:

- No `ClientConnection` dispatch case for logical request 1747.
- No `Mission.cs` Helper user-list handler.
- No Helper user-list ACK packet class in the inspected `AgentServer.Packet.Send` directory.
- The Server enum has no matching failed-ACK entry for raw 2051 in the inspected opcode file.

Thus the current Server has enum/candidate metadata but no verified request handler or ACK serializer for this Client flow.

## 5. Existing Server collection progress source — plausible, not proven equivalent

The existing Server source has a collection mission progress path:

- `MissionHolder.optional_collectionMission_Load(User)` iterates `CollectionMissionInfo.Keys` and calls `collectionMission_GetUserMission(User, key)`.
- `collectionMission_GetUserMission` calls `usp_collectionMission_GetUserMission` with `missionKind=11` and the supplied collection type.
- It populates `User.Mission.MissionInfo` entries with MissionNum, MissionKind, challengeState, and a challenge-expiry value.
- The Server `MissionInfo` class contains an integer `challengeState`.

This makes `MissionInfo.challengeState` a plausible source for the Client's zero-based Helper user-state map value, but no packet capture or serializer path proves the equality yet.

The Client Helper CategoryInfo schema is `fdCategory,fdMissionNum`. The existing Server collection loader reads `fdCollectionNum,fdMissionNum,fdType` from `EssenCollectionMissionInfo` and groups by `fdType`. `fdCategory` may correspond to `fdType`, but the inspected source does not prove that the two datasets are identical.

The existing `CollectionMissionInfo_ACK` uses a different legacy opcode and a different payload (type, count, then three-Int32 rows). It is not a substitute for raw312.

## 6. Handler design boundary

Potential existing data source to investigate:

- User mission progress for `MissionKind=11`, already loaded into `User.Mission.MissionInfo`.

Not yet proven safe:

- Serializing `challengeState` directly as the raw312 map value.
- Mapping Client `fdCategory` directly to Server `fdType`.
- Reusing legacy `CollectionMissionInfo_ACK` or `GetUserMissionInfo_ACK`.
- Reusing the legacy reward stored procedure for Reward Step.

Do not implement the mutating Reward Step handler until the raw312 entry serialization, Helper category mapping, reward catalogue, and grant transaction are confirmed.

## 7. Verification boundary and next steps

- Static Client disassembly: request sender, success/failure wrappers, state map accessor, and Reward Step request connection traced.
- Server source validation: enum/candidate mappings and missing dispatch/ACK class confirmed.
- Resource validation: all 103 Helper mission IDs connect to 103 GroupNums and 263 condition records; StepInfo contains 320 rows for the same 103 missions.
- Build: not run.
- Runtime test: not run.
- Live Client verification: not run.
- No Server source, opcode approval, SQL, or config changed.

Next:

1. Trace the raw312 packet parser to establish the exact count/entry wire layout and confirm the integer value's semantic name.
2. Compare Helper CategoryInfo `fdCategory` with the existing Server collection `fdType` data source; no SQL assumptions.
3. Confirm whether `MissionInfo.challengeState` is the map value before writing the new ACK serializer.
4. Trace Reward Step success ACK serialization and the authoritative grant/persistence transaction.


## 2026-12-15 correction — kind-11 backend hypothesis withdrawn

The Client MissionInfo resource contains all 103 Helper MissionIDs with second numeric field 15. The Client also uses descriptor +0x08 as a kind-like lookup value, while Reward Step request DWORD 0 is read from descriptor +0x0C.

The Server generic `mission_GetMissionUserInfo` stores kind-15 records in `User.Mission.MissionInfo`, and `Handle_UpdateMission` / `MissionHolder.UpdateByCondition` support kind 15. This is now the more relevant existing Server progress path.

The earlier suggestion that `optional_collectionMission_Load` / `collectionMission_GetUserMission` (missionKind 11) might back the Helper user list is withdrawn. That is a separate legacy collection path. `challengeState` remains a candidate for the Client map value only; raw312 parser/DB semantics are unverified.

Detailed report: `reports/R188607/R188607_Helper_MissionKind15_Server_Progress_Path.md`.
