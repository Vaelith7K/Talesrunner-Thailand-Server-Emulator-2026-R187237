# R188607 UserPoint 2904 — Player Reward Procedure Candidate Inventory

Date: 2026-12-15
Target Client: R188607
Server branch: `work/r187237-room-inner-opcode-compat`
Server HEAD before this report: `d409c0b650baf08985b5163c00a3f4cc76dffabf`

## Purpose

Follow up the Helper Reward Step class-2904 grant gap by checking additional player-facing reward handlers. The goal is to distinguish explicit UserPoint writes from opaque reward stored procedures that may return generic reward rows. No procedure body is present in the inspected repository; no hidden SQL behavior is inferred.

## 1. Player-facing reward stored procedures returning generic reward rows

### Competition Event point reward

Source: `AgentServer/AgentServer.Packet/CompetitionEventHandle.cs`

- `Handle_PointReward` reads a reward level and Season Pass flag, checks the Season Pass item when requested, and calls `competitionEvent_pointReward`.
- That method calls `usp_competitionEvent_pointReward(userNum,eventType,rewardLevel,useSeasonPass)`.
- It reads result columns `rewardType`, `rewardItem`, and `rewardCount` into generic `ExchangeItemInfo` rows.
- `CompetitionEvent_PointReward` serializes those rows as four Int32 values (type, id, count, int.MaxValue).

This is a real player-facing claim path with server-side eligibility/error results such as already-claimed, wrong reward level, and insufficient points. It is a candidate for further inspection of generic reward classes. It does not identify rewardType 2904, a UserPoint category mutation, or an atomic Helper claim. The procedure body is unavailable.

### Thank Offering reward

Source: `AgentServer/AgentServer.Packet/ThankOfferingHandle.cs`

- `Handle_Reward` calls `usp_ThankOfferingEvent_Reward(userNum,roomKind)`.
- It maps result columns `fdRewardType`, `fdRewardItem`, and `fdRewardCount` into generic `ExchangeItemInfo` rows.
- `ThankOffering_Reward_ACK` returns type/id/count plus one additional Int32 per row.
- The separate `ThankOfferingEvent_GetUserPoint` calls `usp_ThankOfferingEvent_GetUserPoint` and reads `normalPoint` / `hcPoint`.

The source proves separate reward-claim and point-read procedures, not that the reward procedure grants class 2904 or updates the Helper Shop balance. The SQL body is unavailable.

### Event Pick Board

Source: `AgentServer/AgentServer.Packet/EventPickBoardHandle.cs`

- `eventPickBoardGive` calls `usp_eventPickBoardGive` and reads generic `RewardType`, `RewardID`, and `RewardCount`.
- The C# caller updates cached TR for type 200 and flags EXP refresh for type 500.
- No class-2904 or UserPoint handling is visible in the inspected C# caller.

The procedure may have additional database side effects, but that cannot be established from the caller.

## 2. Other reward procedures checked

- `usp_DiceBoard_Draw` returns draw state, item, total EXP, and total game money; no explicit UserPoint class handling is visible in the inspected caller.
- TalesKnight reward paths call `usp_TalesKnightReward` and `usp_TalesKnightsRewardReceive`, but the inspected C# does not establish a class-2904/UserPoint grant.
- The GM dialog `GMTool_GiveUserPoint.cs` explicitly calls `usp_GM_giveUserPoint(nickname,rewardGroup,point)`. This is the only explicit generic UserPoint write callsite identified in the inspected source set, but it is a GM-only path and is not a valid substitute for a player Reward Step claim.

## 3. Updated interpretation

The prior grant-boundary report's phrase “Class-2904 grant remains unproven” remains correct. Its earlier shorthand that the GM procedure was the only point-write-shaped candidate should be read narrowly: it is the only explicit generic UserPoint write callsite found, while several player-facing reward stored procedures return generic reward rows whose hidden SQL may have additional effects.

No source proves that any of those opaque procedures:
- accepts reward class 2904 as a supported grant type;
- increments the same UserPoint category queried by `usp_requestUserPoint`;
- uses a transaction compatible with the class-100 item grant;
- records Helper MissionID/StepIndex claim state; or
- protects against replay/concurrent claims.

## 4. Exact next work

1. Trace Client raw1127 sender callsite for Helper Shop and confirm the request value 2904 directly, if the SHA-verified EXE is available for further disassembly.
2. Inspect the actual Server DB routine definitions only if they are present in the repository or supplied by the user; do not infer from procedure names/result columns.
3. Continue type154 key-field and authoritative Helper event-source analysis. The opaque reward procedures do not solve the Helper progress trust boundary.
4. Do not implement a class-2904 grant by reusing the GM procedure or by assuming a generic rewardType branch.

Verification: Server source inspection only. No Client disassembly performed in this increment; no production source, opcode, SQL, or configuration changes; no build, runtime, database, or live Client test.


## 2026-12-15 addendum — Helper Shop request group 2904 and existing Server query path

The SHA-verified Client EXE was recovered from Library and the raw1127 sender was traced:

- `CGameUserPointManagement` vtable at `0x141F5A310`; internal request path `0x141678570`; raw packet builder `0x141678750`.
- The builder writes raw opcode `0x0467` (1127) and one DWORD `rewardGroup`.
- Helper Shop callsites `0x1400FA0F9`, `0x1400FC5F6`, and `0x1400FF88C` pass `0x0B58` (2904) through the manager. This proves the Client uses UserPoint group 2904 for the Helper Shop.
- Server `R188607OpcodeTable.cs` maps raw1127 -> logical1924. `ClientConnection.cs:1292` dispatches to `LobbyHandle.Handle_GetUserPoint`; the handler reads the Int32 group and calls `usp_requestUserPoint(userNum, rewardGroup)` for 2904. The procedure result fields read by C# are `pointAccumulated` and `pointCurrent`.
- Server `GetUserPoint.cs` sends raw364/logical1010 with three DWORDs: type, accumulated/total, current.

This confirms the existing balance-query path is already present and must not be reimplemented. It remains a read path; no class-2904 grant/write transaction, Helper step ledger, or claim idempotency behavior is proven. The earlier “if the EXE is available” next step is complete. The remaining point-write investigation is limited to opaque reward procedures whose SQL bodies are unavailable.


## 2026-12-15 class-2904 grant-path refinement

- Resource `essenmissionrewardinfo.txt` has 180 class-2904 rows for missions 23699–23758 (60 missions × 3 steps), all RewardID=0. Amount schedules: Type44 23699–23749 = 2/2/3; Type65 23750–23756 = 2/2/3; Type65 23757–23758 = 7/7/15.
- Client ACK consumer `0x141666400` class-2904 branch ignores the RewardID/amount registers and calls `0x141667670` with only group 2904. That helper looks up/inserts a local UserPoint cache record; no local amount increment is observed. Separate raw1127 path refreshes group 2904 from Server.
- Thus class-2904 balance must be persisted by Server claim transaction before Client balance refresh. ACK amount is not a point balance.
- Only explicit UserPoint write callsite found remains GM-only `usp_GM_giveUserPoint(nickname,rewardGroup,point)` in `GMTool_GiveUserPoint.cs`; procedure body absent, and no SQL files exist in Server repo. Do not reuse it for player Reward Step without procedure/transaction/idempotency proof. `usp_requestUserPoint` is read-only.
