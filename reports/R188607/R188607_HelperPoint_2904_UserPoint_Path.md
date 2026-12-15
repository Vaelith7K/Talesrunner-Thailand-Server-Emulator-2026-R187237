# R188607 Collection Helper Point — Class 2904 and Existing UserPoint Path

Date: 2026-12-15
Client SHA-256: `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`
Server branch: `work/r187237-room-inner-opcode-compat`

## 1. Client-side class 2904 usage

The Helper MissionRewardInfo resource contains 320 class-2904 rows for the 320 Helper MissionStep pairs. Each such row has RewardID 0 and carries that step's amount.

The Client Reward Step success consumer `0x141666610` passes the first three DWORDs (class, RewardID, amount) to `0x141666400`; that function has a distinct class-2904 branch. The Helper progression/UI routine `0x1400F7630` also branches on class 2904 when presenting the selected step's rewards.

The Client binary contains the UI string key `COLLECTION_HELPER_POINT`. Helper Shop code queries the Client user-point manager with type `0xB58` (decimal 2904):

- `0x1400FA0F9`: calls the manager vtable with `EDX=0xB58`, then reads a DWORD at returned record `+0x04`.
- `0x1400FC5F6`: repeats the same type-2904 lookup and reads record `+0x04`.

This strongly identifies 2904 as the Collection Helper point/user-point category used by the Helper Shop. The exact meaning of the returned record's +0x04 field (total vs current) is not assigned here.

## 2. Existing Server UserPoint protocol

Client CSV:

- `1127,eServer_USERPOINT_VER2_REQ,`
- `364,eServer_USERPOINT_VER2_ACK,b4 b4 b4`

Server source:

- `Opcodes.cs`: `eServer_USERPOINT_VER2_REQ = 1924`, `eServer_USERPOINT_VER2_ACK = 1010`.
- `ClientConnection.cs:1292` dispatches logical 1924 to `LobbyHandle.Handle_GetUserPoint`.
- `LobbyHandle.Handle_GetUserPoint` reads one Int32 type/rewardGroup and calls `requestUserPoint`.
- `requestUserPoint` calls existing `usp_requestUserPoint` with UserNum and rewardGroup, receiving total/current point values.
- `GetUserPoint.cs` serializes logical ACK 1010 as three Int32 values: type, totalpoint, currentpoint (12 bytes), matching Client raw364 descriptor `b4 b4 b4`.

The existing Server handler is generic over the supplied rewardGroup/type. It can structurally serve type 2904 if the backing procedure has a row for that group.

## 3. Existing reward row compatibility

The Server `ExchangeItemInfo` stores type/id/count. The legacy `MissionGiveReward_ACK` writes each row as five Int32 values, and the Client Reward Step success consumer reads the first three values as class/RewardID/amount from a 20-byte stride.

Thus the existing Server has:
- a generic UserPoint read path that can query rewardGroup 2904;
- a legacy reward ACK row format compatible with the Client's first-three-field reward consumer;
- a distinct class-2904 Client branch and Helper Shop point lookup.

These are strong integration clues, not proof of the new Reward Step grant transaction.

## 4. Remaining unknowns

- Direct Client callsite proving the Helper Shop sends raw1127 with request type 2904 has not yet been traced.
- The body/transaction that persists a new class-2904 reward is not proven.
- `usp_requestUserPoint` is a read path; it does not prove the write/grant procedure.
- The legacy `usp_mission_GiveRewardEx` may return class-2904 ExchangeItemInfo rows, but its body and equivalence to Reward Step are not verified.
- No new Client SQL schema/procedure has been inferred.

## 5. Verification boundary and next steps

- Static Client disassembly: Helper Shop queries user-point type 2904; Reward Step consumer has a class-2904 branch.
- Client resource validation: 320 class-2904 reward rows, RewardID 0, one per Helper step.
- Server source validation: generic UserPoint request/ACK path and 12-byte ACK layout confirmed.
- Opcode activation: candidate only; approved TX/RX lists remain empty.
- Build/runtime/live Client: not run.

Next:

1. Trace the Helper Shop's direct raw1127 request sender and confirm it sends type 2904.
2. Identify the Server write/grant path for rewardGroup 2904.
3. Confirm whether the new Reward Step transaction can reuse any existing grant method; do not infer from the read path or legacy ACK serializer alone.


## 2026-12-15 addendum — direct Client sender and Server dispatch verified

The earlier statement that the direct Client raw1127 sender had not been traced is superseded.

### Client EXE (SHA-256 verified)

- RTTI identifies `CGameUserPointManagement@USER`; its vtable is at `0x141F5A310`.
- Request builder `0x141678750` writes the 16-bit raw opcode `0x0467` (1127), followed by one DWORD parameter (`rewardGroup`).
- `0x141678570` is the manager's internal request/cache path; when the point record needs refreshing, it calls `0x141678750` with the supplied group.
- Helper Shop callsites `0x1400FA0F9` and `0x1400FC5F6` pass `EDX=0x0B58` (2904) through the manager vtable and then read the returned record at +0x04. A further Helper Shop callsite at `0x1400FF88C` invokes another manager method with the same 2904 group.
- Therefore raw1127's one-DWORD request payload is directly proven to be rewardGroup 2904 in the Helper Shop path.

### Server mapping and handler

- `R188607OpcodeTable.cs`: raw1127 `eServer_USERPOINT_VER2_REQ` -> logical1924; raw364 `eServer_USERPOINT_VER2_ACK` -> logical1010.
- `ClientConnection.cs:1292` dispatches logical1924 to `LobbyHandle.Handle_GetUserPoint`.
- `Handle_GetUserPoint` reads one Int32 rewardGroup; for 2904 it takes the generic `requestUserPoint` path.
- `requestUserPoint` calls `usp_requestUserPoint(userNum,rewardGroup)`, reads `pointAccumulated` and `pointCurrent`.
- `GetUserPoint.cs` serializes logical1010 as three Int32 values in order: type, accumulated/total, current. This matches the Client CSV raw364 descriptor of three DWORDs.

### Updated interpretation

The existing Server already has the generic 2904 balance-query path; no duplicate Request handler is needed. This is a read/query flow only. It does not prove how Reward Step class-2904 rows are granted or persisted. The Client's record +0x04 use is not labeled accumulated/current until the raw364 receive parser's field assignment is traced.

Verification: static Client EXE disassembly (SHA verified), opcode CSV mapping, Server dispatch/source validation. No runtime, packet capture, database, build, or live Client test.
