# R188607 Collection Helper Reward Step — Grant Boundary and Idempotency Source Audit

Date: 2026-12-15
Target Client: R188607
Client EXE SHA-256: `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`
Server branch: `work/r187237-room-inner-opcode-compat`
Server HEAD at start: `cc3bde6d9c7c5595649871844e4b3c994a56ff18`

## Scope

Continue the existing Helper Reward Step investigation. This pass examines the actual Server item-grant and point-grant callsites, transaction boundaries, kind-15 progress trust boundary, and the already-traced Client ACK framing. It does not add a speculative Reward Step handler or invent Client SQL.

## 1. Client packet contracts now resolved

The report `R188607_RewardStep_And_Helper_Raw_ACK_Parser_Contracts.md` contains the raw receive-parser traces. The exact framing is:

- Raw 836 success: 8-byte header, Int32 record count, then count × 20-byte reward records.
- Raw 1851 failure: 8-byte header, then signed Int16 failure status. The parser sign-extends the status for the callback.
- Raw 312 Helper user-list success: Int32 count, then count × (Int32 key + Int32 value), inserted into an ordered map.

For raw 836, the downstream consumer reads record DWORDs +0x00/+0x04/+0x08; the trailing two DWORDs remain semantically unknown. The two success-header DWORD meanings also remain unassigned. The failure status is distinct from the 8-byte header.

This supersedes earlier statements in the revalidation notes that the raw ACK parsers and raw312 map framing were still unresolved. It does not resolve Server opcode targets, ACK serializers, or persistence semantics.

## 2. Existing class-100 item grant callsites

### Attendance

`AgentServer/AgentServer.Packet/AttendanceHandle.cs`:

- `TryClaimNewAttendance` reads configured reward rows and explicitly accepts only reward type 100.
- It ensures `usernewattendanceclaim` exists with primary key `(fdUserNum, fdClaimDate, fdRewardType)`.
- It begins a MySQL transaction, inserts the claim marker first, then calls `usp_giveItemByDescNum` for each item using `usernum`, `itemDescNum`, `pcheck=1`, `pGiveCount`, and output `ret`.
- A nonzero return throws and rolls back. A duplicate-key error is caught and returns false. The transaction commits only after all item grants succeed.

This is concrete evidence that the Server has an item-by-description grant call pattern and a separate claim-ledger pattern for a feature-specific class-100 reward. The Attendance table/key is not a Helper schema and must not be reused or renamed as such without a separate design decision. The stored-procedure body is unavailable; its internal transaction behavior is not inferred.

### Collection Renewal month reward

`AgentServer/AgentServer.Packet/LobbyHandle.cs::ClaimCollectionMonthReward` also calls `usp_giveItemByDescNum` inside a MySQL transaction and marks the month row before commit.

However, the visible source reads `fdIsRewardItem` and checks `alreadyPaid` before beginning the transaction. The later UPDATE is not conditional on `fdIsRewardItem=0`, and the code does not check affected-row count. This demonstrates transaction-scoped item grant + marker update, but the visible caller does not establish a race-safe claim reservation/idempotency boundary. The unknown stored-procedure body and database isolation details prevent stronger claims.

## 3. Class-2904 point grant remains absent

- `LobbyHandle.Handle_GetUserPoint` calls `usp_requestUserPoint(userNum,rewardGroup)` and reads `pointAccumulated` / `pointCurrent`. This is a read path, including for a caller-supplied rewardGroup such as 2904; it does not add points.
- The inspected write-shaped call `usp_GM_giveUserPoint` exists only in `AgentServer/AgentServer.Dialog/GMTool_GiveUserPoint.cs`. It is invoked by a GM dialog using nickname, rewardGroup, and point, and checks a returned `ret`. It is not a Client Reward Step handler, does not establish a Helper claim transaction, and is not shown enlisted in the same transaction as item grants.
- No player-facing class-2904 grant callsite, Helper step ledger, or combined item + point transaction was found in the inspected source.

Do not reuse `usp_GM_giveUserPoint` or infer its procedure contract from the three parameter names.

## 4. Progress validation still blocks reward authorization

- `Mission.Handle_UpdateMission` accepts client-provided (ConditionNum, achievedPoint) values after count, duplicate-ID, and ConditionGroup membership checks.
- `MissionHolder.UpdateByCondition` kind-15 path checks that the user's mission exists and has MissionKind 15, then persists the submitted values through `usp_mission_ConditionUpdateAchievedPoints`. It does not recompute progress from gameplay events or enforce monotonicity in this branch.
- `MissionHolder.ConditionDBCheck` only includes types 12, 22, 26, 28, 37, 51, 75, 78, 94, and 113. The Helper resource set contains 263 conditions across 103 missions, with only types 22, 26, and 51 overlapping that checked subset.
- The existing Server MissionHolder does not expose a proven Helper StepInfo/MissionRewardInfo loader or a Server-owned per-MissionID step cursor.

Consequently, the generic kind-15 update route cannot authorize a Reward Step claim. A claim handler must not trust the requested StepIndex, cached challengeState, or client-supplied achievedPoint without authoritative Server-side progress validation.

## 5. Current evidence/status matrix

| Area | Status |
|---|---|
| Raw 836 / 1851 ACK framing | Static Client disassembly complete |
| Raw 312 map framing | Static Client disassembly complete |
| Helper resource reward pairs | 320 steps, exactly one class-100 and one class-2904 row per step |
| Class-100 item grant primitive | Existing `usp_giveItemByDescNum` call pattern found |
| Feature-specific atomic claim example | Attendance insert-ledger + item grants in one transaction |
| Collection Renewal claim safety | Visible precheck occurs before transaction; no conditional marker update |
| Class-2904 player grant | Not found |
| Authoritative Helper condition progress | Incomplete |
| Helper step cursor persistence | Not established |
| Reward Step RX/TX opcode approval and dispatch | Missing |
| Reward Step ACK serializer | Missing |
| Client SQL schema/procedure | Unavailable; not inferred |
| Build / runtime / live Client | Not performed |

## 6. Exact next work

1. Continue Client disassembly around the type-154 evaluator to identify the exact condition-record field passed as its Alchemist counter-map key; do not assume ConditionNum or fdGoalPoint.
2. Trace authoritative Server event sources for the Helper condition families, prioritizing the nested types 44/65 and Emblem-backed 152/155 plus Alchemist-backed 154. The Client evaluator alone is not a Server event source.
3. Determine whether any existing Server-owned persistence primitive can store a per-MissionID Helper step cursor and protect claim replay without relying on unavailable Client SQL.
4. Only after those contracts are established, select collision-free logical opcodes, implement the request/ACK path and transaction, then run focused checks, one consolidated Release build, and staged live Client verification.

No production Server source, opcode mapping/approval, SQL, or runtime configuration was changed in this audit. No build, runtime, database, packet-capture, or live Client test was run.
