# R188607 Legacy Mission Reward / UserPoint Procedure Reference Analysis

Date: 2026-12-15
Target Client: R188607
Repository branch: `work/r187237-room-inner-opcode-compat`
Remote HEAD inspected before this report: `a20f865efbb107db560df24c64499306d69adfaf`

## Purpose and evidence boundary

The user supplied legacy SQL definitions for `usp_mission_GiveRewardEx` and `usp_GM_giveUserPoint` to help determine whether they can support the R188607 Collection Helper Reward Step flow.

These definitions are treated as **user-provided legacy reference material**, not as verified definitions from the deployed R188607 database. They have not been executed against a database, matched to a schema/version, or found in the Server repository. No new Client SQL contract is inferred from them.

This analysis combines:
- the exact SQL text supplied by the user in the conversation;
- current branch Server source `AgentServer/AgentServer.Packet/Mission.cs`;
- current branch GM callsite `AgentServer/AgentServer.Dialog/GMTool_GiveUserPoint.cs`;
- existing R188607 Client disassembly/resource reports, especially `R188607_RewardStep_And_Helper_Raw_ACK_Parser_Contracts.md`, `R188607_HelperPoint_2904_UserPoint_Path.md`, and `R188607_CollectionHelper_RewardStep_Grant_Boundary_And_Idempotency_Source_Audit.md`.

## 1. Legacy `usp_mission_GiveRewardEx` — what the supplied body proves

### Inputs and selection

The supplied signature is:

`(userNum, missionKind, missionNum, pLucky, challengeState, strengthenItemNum)`

The body:
- uses `missionKind` to select either `UserMissionOneDayInfo` for kinds 3/4/5/6 or `UserMissionInfo` otherwise;
- selects only rows whose `fdChallengeState = 2` at the initial eligibility stage;
- when `missionNum < 0`, selects all eligible mission IDs in the selected kind/table path; otherwise selects the requested mission ID;
- returns early when no eligible mission rows are found;
- reads base reward definitions from `EssenMissionRewardInfo` for those mission IDs.

The `challengeState` input is not the initial eligibility value: it is used later when updating the selected mission rows. For kind 6, the procedure additionally resolves root mission rewards and rare-reward rows. The procedure is mission-level and has no StepIndex or Helper-step cursor input.

### Reward execution

For ordinary reward classes (anything other than 9999), the procedure delegates to:

`usp_giveRewardByRewardType(userNum, pLucky, pclass, preward, amount, 1, @ret)`

A special class-2100 / mission-5046 branch updates Shu MP. Class 9999 takes a separate random-reward path through `usp_giveReward` when `isOneDay = 0`, then replaces the placeholder row with the generated rewards and records rare-reward data.

The supplied definition does **not** include the body of `usp_giveRewardByRewardType` or `usp_giveReward`. Therefore it does not prove that class 100 item rewards or class 2904 UserPoint rewards are supported by those helpers, nor how either class is persisted.

### State mutation and result sets

After reward processing, the procedure updates the relevant mission row(s) to the supplied `challengeState`. It then returns:
1. a result set containing `MissionNum` rows;
2. a result set containing `rewardType`, `rewardID`, `amount`, and `playTime` for rows whose class is not 9999.

There is no explicit `START TRANSACTION`, `COMMIT`, row-locking clause, or step-specific claim ledger in the supplied body. The isolation level is set to READ UNCOMMITTED. The body therefore does not establish an atomic, replay-safe per-step claim operation.

### Comparison to current Server path

Current `Mission.Handle_MissionGiveReward` reads only two DWORDs (`missionKind`, `missionNum`), supplies `challengeState = 5`, and calls the C# wrapper for `usp_mission_GiveRewardEx`. The wrapper reads the two result sets described above. The legacy ACK writes a mission-list section followed by reward rows of five Int32 values.

The R188607 Helper Reward Step request is a separate 12-byte request and contains a MissionID and StepIndex in addition to an unresolved first DWORD. The R188607 success ACK parser reads an 8-byte header, a DWORD count, then 20-byte records. Although the legacy reward row stride is also 20 bytes and its first three DWORDs are reward type, reward ID, and amount, this is only partial record-level compatibility. It does not make the outer ACK format or claim semantics compatible.

**Conclusion:** do not route the Helper Reward Step request to `Handle_MissionGiveReward`, and do not reuse `usp_mission_GiveRewardEx` as the step-claim transaction. It has no StepIndex, selects mission-level challengeState=2 records, updates mission-level challenge state, and does not prove per-step idempotency.

## 2. Legacy `usp_GM_giveUserPoint` — what the supplied body proves

The supplied signature is:

`(nickname, rewardGroup, point)`

The procedure:
- resolves `nickname` to `UserInfo.fdUserNum`;
- returns `ret = 1` if the nickname is not found;
- reads `fdPoint` and `fdPointAccumulated` from `UserInfoPoint` for the supplied `rewardGroup`;
- inserts a zero-valued `UserInfoPoint` row if none exists;
- increases `fdPointAccumulated` only when `point > 0`;
- rejects a change that would make `fdPoint + point < 0`;
- updates `fdPoint` by the signed `point` delta and writes the accumulated value;
- returns a single scalar result set containing `ret`.

This proves that, in the supplied legacy schema, a generic point-write operation targets `UserInfoPoint` and takes the point category as a parameter. It is consistent with the Server's separate `usp_requestUserPoint(userNum,rewardGroup)` read path, but does not prove that the R188607 database retains the same table or column contract.

The current Server callsite is `GMTool_GiveUserPoint.cs`, a GM dialog that collects nickname, point type, and point amount, calls this procedure, and displays success/failure from `ret`. No player-facing Helper Reward Step callsite uses it.

The supplied procedure contains no explicit transaction or row lock around read/insert/update. Concurrent grants can therefore not be assumed to be serialized or replay-safe from this definition alone. It also has no MissionID/StepIndex claim marker and does not combine point mutation with an item grant.

**Conclusion:** this definition is useful evidence for the old UserPoint data model and the shape of a generic point adjustment. It is not sufficient authorization to call the GM procedure from a player claim handler. In particular, do not assume it is safe for class 2904 Helper rewards or that its old table/columns are present in the R188607 database.

## 3. What R188607 Client evidence independently establishes

- Helper Mission reward resources contain 320 MissionID/StepIndex reward pairs; each pair has one class-100 row and one class-2904 row. Class-2904 rows use RewardID 0 and carry the configured point amount.
- The Client Reward Step success consumer reads the first three DWORDs of each 20-byte reward record as reward class, reward ID, and amount. The trailing two DWORDs remain semantically unknown.
- For class 2904, the success consumer updates/looks up the local UserPoint cache category; it does not increment the balance by the ACK amount. The Client separately requests UserPoint group 2904 through raw1127.
- The Server already has a generic raw1127 -> logical1924 -> `LobbyHandle.Handle_GetUserPoint` -> `usp_requestUserPoint` read path. This query path is not a grant path.
- The Client Reward Step request is 12 bytes. Existing disassembly identifies MissionID and StepIndex fields, while the first DWORD remains unresolved. The Helper manager maintains a per-MissionID cursor; its accessor returns stored value +1 (or 1 when absent), but the exact relationship between that cursor, completed steps, and already-claimed steps is not fully proven.
- Success raw836 is parsed as 8-byte header + DWORD count + count × 20-byte records. Failure raw1851 is parsed as 8-byte header + signed Int16 status. The two header DWORD meanings and the last two DWORDs in each reward record remain unknown.
- Raw1651 currently has no approved R188607 RX mapping and collides with an existing Server logical ACK enum. Raw836/raw1851 have no approved TX mappings or dedicated logical enums. Do not activate mappings by guessing.

## 4. Safe conclusions and unresolved contracts

| Question | Evidence-based conclusion |
|---|---|
| Can legacy `usp_mission_GiveRewardEx` claim one Helper step? | No. No StepIndex; mission-level selection/state mutation; different outer ACK. |
| Does its generic reward call support class 100? | Unknown. The delegated helper body is not supplied. |
| Does its generic reward call support class 2904? | Unknown. The delegated helper body is not supplied. |
| Does `usp_GM_giveUserPoint` write the old point balance? | Yes, the supplied body updates `UserInfoPoint.fdPoint` and `fdPointAccumulated`. |
| Is `usp_GM_giveUserPoint` a proven player-facing R188607 grant path? | No. Only a GM dialog callsite is present; no step ledger or combined transaction is shown. |
| Does R188607 require the old `UserInfoPoint` table? | Not established by Client evidence. Client proves a UserPoint category 2904 request/response contract, not its SQL schema. |
| Can current raw1127 query handler grant points? | No. It reads and serializes the balance only. |
| Can Reward Step be implemented safely now? | Not yet. Step cursor persistence, authoritative eligibility for all Helper condition types, class-100 grant, class-2904 grant, and one atomic replay-safe claim boundary remain unresolved. |

## 5. Recommended next investigation (no production change yet)

1. Trace the existing Server `usp_giveRewardByRewardType` contract only if a verified definition becomes available; determine whether class 100 and class 2904 are actually supported, without assuming from the procedure name.
2. Continue the existing Client/Server condition-source audit and keep Reward Step eligibility independent from client-supplied `achievedPoint`.
3. Design a Server-owned per-MissionID step cursor/claim ledger with a unique claim key and one transaction that reserves the step, grants class 100, grants class 2904, and commits together. This is a design target, not a claim that the current database has such a table or procedure.
4. Only after the grant and persistence contracts are proven, select collision-free logical opcodes and implement RX/TX handlers and serializers using the proven raw layouts. Keep current opcode approvals empty until then.

## Verification classification

- User-provided legacy SQL body analysis: completed by static reading; not executed against a database.
- Server source validation: current branch `Mission.cs`, GM dialog callsite, and existing UserPoint query path inspected.
- Client static analysis/resource validation: carried forward from the SHA-verified R188607 reports cited above.
- Build verification: not performed.
- Runtime test: not performed.
- Database integration test: not performed.
- Live Client verification: not performed.

No production C# source, opcode manifest, SQL, or runtime configuration was changed for this analysis.


## 6. Additional Server-side reward callsites inspected (2026-12-15)

### `Mission.cs` wrapper behavior

The current branch source confirms the legacy wrapper:
- opens its own `MySqlConnection`;
- invokes `usp_mission_GiveRewardEx` with the six parameters described above;
- reads the first result set into `MissionList`;
- advances to the second result set and maps only `rewardType`, `rewardID`, and `amount` into `ExchangeItemInfo`; it reads `playTime` but discards it;
- catches exceptions, logs an error, and returns the output lists in their initialized (possibly empty) state.

The legacy handler then sends no ACK if either list is empty. This reinforces that the wrapper's apparent reward row type does not expose a class-specific persistence implementation to C#; the actual mutation is hidden inside the SQL procedure chain.

### Existing generic item grant callsite is not the mission reward helper

A separate current Server path in `LobbyHandle.cs`, `ClaimCollectionMonthReward`, calls `usp_giveItemByDescNum(usernum,itemDescNum,pcheck,pGiveCount,ret)` to grant one item. The procedure body is absent. It is used for a different Item Collection monthly reward and does not establish that this is the implementation behind `usp_giveRewardByRewardType`, nor that it supports Helper Mission class100 records.

This monthly reward code does show a C#-managed transaction that wraps the item grant call and a subsequent update to `gamedataitem_collectionrenewal_monthinfo`. However, its eligibility reads (`fdIsRewardItem`, points, and month date) occur before `BeginTransaction()`; the later update does not include `AND fdIsRewardItem=0` and does not check affected-row count. Therefore the source alone does not prove concurrent duplicate-claim prevention. It is an example of transaction scope around two writes, not a safe idempotency template to copy unchanged.

### Other reward-adjacent callsites

- `Mission.cs` has a separate `usp_quest_Reward` path that reads returned reward rows into `ExchangeItemInfo`, but the stored procedure body is not available and its semantics are quest-specific. It does not prove Helper Step support.
- `LobbyHandle.cs` `requestUserPoint` calls `usp_requestUserPoint(userNum,rewardGroup)` and reads `pointAccumulated` / `pointCurrent`; `Handle_GetUserPoint` serializes those values. This is a read path only.
- The only visible C# callsite for `usp_GM_giveUserPoint` remains `GMTool_GiveUserPoint.cs`. No player Helper claim callsite was found in the inspected Server sources.

### Revised grant-path evidence table

| Candidate | What current source proves | What remains unproven |
|---|---|---|
| `usp_giveRewardByRewardType` | Called by the supplied legacy mission SQL for non-9999 classes (per user-supplied body) | Procedure definition, class100/class2904 support, atomicity, result/error contract |
| `usp_giveItemByDescNum` | Called by a separate monthly item reward path with usernum/itemDescNum/pcheck/pGiveCount/ret | Whether it underlies the generic reward helper or supports Helper class100 |
| `usp_quest_Reward` | Quest-specific Server wrapper consumes rewardType/rewardID/amount rows | SQL body and relevance to Helper steps |
| `usp_GM_giveUserPoint` | GM dialog invokes nickname/rewardGroup/point; supplied legacy body updates UserInfoPoint | Player authorization, R188607 schema compatibility, concurrency safety, step idempotency |
| `usp_requestUserPoint` | Reads pointAccumulated/pointCurrent for a rewardGroup | Any write/grant behavior (none visible in wrapper) |

## 7. Updated next investigation

1. Treat `usp_giveRewardByRewardType`, `usp_giveItemByDescNum`, `usp_quest_Reward`, and `usp_requestUserPoint` as separate contracts until definitions or database execution prove otherwise.
2. Do not infer that `usp_giveItemByDescNum` is a safe class100 grant primitive merely because it grants one item in another feature.
3. Do not copy the monthly reward's transaction structure as-is: its eligibility check is outside the transaction and the claim marker update is not a compare-and-set.
4. The next source-level task is to map the actual reward type handlers and item/point persistence entry points exposed by current Server source, then identify what remains opaque behind unavailable stored procedures. For database-level confirmation, obtain the exact deployed procedure definitions and schema version from the user's database export; do not invent them.


## 8. Follow-up reward data-flow audit (2026-12-15)

### 8.1 Reward type values are passed through C# as opaque integers

The current `Mission.cs` legacy reward wrapper maps SQL result columns directly:
- `rewardType` -> `ExchangeItemInfo.type`
- `rewardID` -> `ExchangeItemInfo.id`
- `amount` -> `ExchangeItemInfo.count`

The `usp_quest_Reward` wrapper similarly maps `rewardType`, `rewardItem`, and `rewardCount` into the same three integer fields. No reward-class dispatcher or class-specific persistence logic is visible in these wrappers. The database procedures own the actual grant semantics; C# receives already-granted result descriptions. Thus `ExchangeItemInfo` is a result/serialization carrier, not proof of how class100 or class2904 is persisted.

### 8.2 Quest reward path is not a reusable Helper Step grant contract

The current `Mission.cs` `quest_Reward` call:
- invokes `usp_quest_Reward(userNum, questNum, choiceRewardGroupID)`;
- reads zero or more `rewardType/rewardItem/rewardCount` rows and a `missionNum`;
- then updates in-memory QuestInfo challengeState to 3, increments completeCount, records endTime, and if missionNum > 0 sets the linked in-memory MissionInfo challengeState to 2.

No SQL definition was available for `usp_quest_Reward`. The C# wrapper does not pass a Helper StepIndex and has no explicit transaction around any separate item/point writer. It cannot establish a per-step atomic claim contract.

### 8.3 Monthly Collection item grant transaction — precise concurrency limitation

The full current `ClaimCollectionMonthReward` method was inspected. It reads the configured reward item, month row, point total, and already-claimed flag before opening a transaction. Inside the transaction it:
1. calls `usp_giveItemByDescNum` with userNum, itemDescNum, pcheck=1, pGiveCount=1, and output ret;
2. updates the month row's `fdIsRewardItem=1` and reward item number;
3. commits or rolls back both writes.

The marker UPDATE predicate is only `fdUserNum=@u AND fdSettingMonthDate=@d`; it does not require the previous flag to be zero and the code does not verify affected-row count. The earlier `alreadyPaid` check is outside the transaction. Therefore two concurrent callers can both pass the pre-check, both grant the item, and both update the same marker before either sees the other's claim. This is a concrete duplicate-grant race in the C# transaction boundary unless hidden behavior inside `usp_giveItemByDescNum` independently prevents it (that procedure body is unavailable). Do not treat this as a safe idempotency template.

### 8.4 UserPoint read contract

`LobbyHandle.Handle_GetUserPoint` reads one Int32 rewardGroup from the request, calls `requestUserPoint(userNum,rewardGroup)`, then sends `GetUserPoint(rewardGroup,totalPoint,currentPoint)`. The helper calls `usp_requestUserPoint` and reads `pointAccumulated` and `pointCurrent`. For group 2100 there is a separate special case reading `UserShuInfo.fdMP`. For group 2904 the generic read path is used. No write occurs in this handler.

### 8.5 Updated evidence boundary

| Finding | Classification |
|---|---|
| Mission and Quest C# wrappers map reward type/id/count fields | Source validation |
| The wrappers do not implement class-specific reward writes | Source validation of these wrappers only; DB procedure internals opaque |
| Monthly Collection reward's eligibility pre-check is outside transaction and marker update is not compare-and-set | Source validation; concurrency race follows from visible control flow, DB engine isolation and hidden procedure behavior not runtime-tested |
| UserPoint group 2904 uses generic read handler | Source validation |
| Actual class100/class2904 DB persistence semantics | Unknown; no procedure body or DB execution evidence |
| Helper step atomicity/idempotency | Not implemented/proven in inspected code |

No C# source was changed by this audit. No DB, build, runtime, or live Client test was performed.


## 9. Direct C# write-path inventory: Item Collection points versus UserPoint

### 9.1 `UserItemCollection.fdPoint` is written by `RefreshCollectionProgress`

A deeper read of the current `LobbyHandle.cs` shows that the comment near `RefreshCollectionProgress` saying the server never wrote `UserItemCollection.fdPoint` is stale/inconsistent with the method body immediately below it.

The method:
1. Computes owned Collection points by joining `essenitem_collectionrenewal_itemlist` and `essenitem_collectionrenewal_itemrank` against the user's owned avatar item description numbers.
2. Reads the previous `UserItemCollection.fdPoint`.
3. Computes `gained = ownedPoints - storedPoints` (or zero if no prior row).
4. Adds positive `gained` to the current month row's `fdCurMonthPoint`.
5. Upserts `UserItemCollection(fdUserNum, fdPoint, fdReleasedItemCount, fdNoticedLevel)`, setting `fdPoint=ownedPoints`.

This is a real C# write path for the Collection score cache. It is not a write to the generic `UserPoint` reward-group balance and does not establish a writer for reward group 2904. Do not conflate `UserItemCollection.fdPoint` with `UserInfoPoint.fdPoint` / `fdPointAccumulated`.

### 9.2 Potential concurrent month-score double increment

The read of stored `fdPoint`, calculation of `gained`, monthly increment, and subsequent upsert are not enclosed in a transaction or protected by a row lock/compare-and-set. Two overlapping Collection refresh requests can both read the same old stored score, independently calculate the same positive delta, and each increment `gamedataitem_collectionrenewal_monthinfo.fdCurMonthPoint`, before either upsert advances the cached total. This is a source-level race inferred from the visible sequence; it has not been reproduced against a live database. The month increment is additive SQL (`fdCurMonthPoint = fdCurMonthPoint + @gained`), so the two updates can both apply.

### 9.3 Current C# UserPoint write evidence remains narrow

Within the audited source files:
- `Handle_GetUserPoint` -> `requestUserPoint` -> `usp_requestUserPoint` is read-only.
- The only confirmed C# callsite for `usp_GM_giveUserPoint` remains `AgentServer/AgentServer.Dialog/GMTool_GiveUserPoint.cs`, a GM tool.
- No player-facing C# writer for `UserInfoPoint` reward group 2904 was found in the inspected files.
- Mission and Quest reward procedures may perform DB-side grants, but their procedure bodies are unavailable; no inference about their internal writes is permitted.

### 9.4 Item grant entry-point inventory

The inspected player-facing C# code invokes `usp_giveItemByDescNum` only in the Collection monthly reward method among the files audited. Mission reward and Quest reward are delegated to `usp_mission_GiveRewardEx` and `usp_quest_Reward`; the user-supplied legacy body shows `usp_giveRewardByRewardType` / `usp_giveReward` delegation for the old Mission procedure, but the bodies of those grant procedures were not supplied. Card Pack opening delegates to `usp_cardPack_CardOpen` and consumes reward descriptors from its result; the actual grant semantics are hidden in that procedure. None of these establishes a proven R188607 Helper class100 implementation.

No Production C# was changed. This section is source inspection only; concurrency behavior has not been runtime-tested.


## 10. Reward request caller, serialization, and ACK behavior

### 10.1 Mission reward caller

`Handle_MissionGiveReward` reads missionKind and missionNum, then serializes calls with `lock(currentAccount.missionLock)` before invoking `usp_mission_GiveRewardEx`. It returns without ACK when either returned MissionList or reward list is empty. On non-empty output it updates in-memory Mission/DailyMission challengeState to 5, marks TR/EXP for DB refresh, and sends `MissionGiveReward_ACK`.

This lock is an in-process per-account critical section around this handler; it is not proof of cross-process/database idempotency and it does not establish a MissionID+StepIndex claim key.

### 10.2 Quest reward caller

`Handle_QuestReward` checks that the Quest ID exists in the static Quest map, then calls `usp_quest_Reward`. If returned reward list is non-empty, it marks TR/EXP for refresh and sends both `QuestReward_ACK` and `QuestUserInfo_ACK(isUpdate=true)`. Unlike Mission reward handler, this caller has no visible `missionLock` or other C# synchronization around the stored procedure call. Actual duplicate protection, if any, is hidden in `usp_quest_Reward` and cannot be asserted without its SQL body.

### 10.3 Card Pack reward caller

`Handle_CardPackOpen` reads cardPackNum and openType, calls `OpenCardPack`, and sends `CardPackOpen` only when the stored-procedure wrapper returns true. `usp_cardPack_CardOpen` returns rows; C# extracts `fdRewardType/fdRewardItem/fdRewardCount` only for rows where `fdType == 2`, and updates in-memory TR from `remainGameMoney`. The procedure body is unavailable, so its actual grant and concurrency semantics remain unknown.

### 10.4 Relevance to Helper Step

These paths demonstrate different legacy caller patterns (per-account lock, no visible lock, stored-procedure success gating) but none is evidence for the R188607 Helper Step's 12-byte request, 20-byte success records, or 10-byte failure ACK. Do not reuse their ACK layouts, reward type mappings, or synchronization assumptions for raw 1651/836/1851.


## 11. Additional reward-producing call paths: Attendance, Farm Exchange, selective package, and fishing

### 11.1 New Attendance — concrete class-100 grant boundary

Current branch source: `AgentServer/AgentServer.Packet/AttendanceHandle.cs`.

- `Handle_NewAttendanceReward` accepts rewardType 1 or 2, resolves the current day's reward group from `Logs/script/attendancerenewal/essennewattendancereward.txt`, and reads reward rows from `essenrewardgroupdetail`.
- The implementation explicitly accepts only rows where `fdRewardType == 100`, `fdRewardItem > 0`, and `fdRewardCount > 0`. Any other reward type aborts the claim. This is direct evidence that this particular Attendance implementation supports item-class 100 only; it does not establish support for class 2904.
- The claim inserts `usernewattendanceclaim(fdUserNum,fdClaimDate,fdRewardType)` and grants each row through `usp_giveItemByDescNum` on the same MySQL connection and transaction. A duplicate-key error returns failure; the table primary key is `(fdUserNum,fdClaimDate,fdRewardType)`. The item grant and claim marker therefore share a visible transaction boundary and a unique claim key for this Attendance feature.
- `EnsureNewAttendanceTable` creates that table at runtime. It is an Attendance-specific ledger keyed by date and rewardType, not a Helper MissionID/StepIndex ledger.
- The ACK is sent after `TryClaimNewAttendance` returns; on success the handler refreshes each granted item through `ItemHandle.SendAvatarItemOne` and flags TR/EXP refresh.
- Important boundary: this proves the C# call pattern and explicit type-100 gate, but the stored procedure body for `usp_giveItemByDescNum` remains unavailable. It does not prove the procedure's internal semantics for other classes, nor that the current R188607 deployed database has this Attendance table/procedure contract.

### 11.2 Farm Exchange — opaque reward procedure, partial balance handling

Current branch source: `AgentServer/AgentServer.Packet/FarmHandle.cs`, method `FarmExchangeItem`.

- Calls `usp_exchangeItemGiveReward(pUserNum,pItemNum,pCount,rewardCondition,itemNums)`.
- Maps returned `rewardType/rewardID/amount` into `ExchangeItemInfo`.
- C# explicitly adds returned amount to in-memory `User.TR` for class 200 and `User.Exp` for class 500. Other classes are returned in the reward list without a visible local balance mutation in this method.
- SQL body is unavailable. No conclusion can be made about class 100 inventory persistence, class 2904 UserPoint persistence, or transaction/idempotency behavior.

### 11.3 Selective package — another opaque generic reward-result path

Current branch source: `AgentServer/AgentServer.Packet/ShopHandle.cs`, method `openSelectivePackage`.

- Calls `usp_openSelectivePackage(pUserNum,pItemDescNum,pBoxItemNums_ETC,pBoxItemNums_CASH)`.
- Maps returned `rewardType/rewardID/amount` rows into `ExchangeItemInfo`, and reads `totalExp` and `totalGameMoney` into the account cache.
- The caller sends `Shop_OpenSelectivePackage_ACK` with the returned reward rows.
- This is another reward-producing stored-procedure candidate, but the procedure body is absent. The C# wrapper does not establish whether class 100 or 2904 is supported or how either is persisted.

### 11.4 Shop, Shu, Farm purchase, and Fishing procedures are separate domains

- `ShopHandle.BuyItemCheck` calls `usp_shopBuyProductItemDescNum_New`; `GiftItemCheck` calls `usp_shopGiftItem_New`; Shu purchases call `usp_shu_buyItem`; Farm purchases call `usp_Farm_BuyProductItemDescNum`. These are purchase/gift flows with payment and item acquisition, not evidence of a Helper reward grant.
- The C# shop purchase wrapper updates account TR/Cash from returned fields, but the SQL bodies are unavailable. Do not treat those procedures as a generic reward API.
- Fishing uses `usp_Fishing_Success` and `usp_Fishing_GiveItemToMyRoom`; the C# wrappers consume result/status data but do not expose a generic class2904 writer. These are fishing-domain operations.

### 11.5 Updated candidate assessment

| Candidate | What source proves | What remains unproven for Helper Step |
|---|---|---|
| `usp_giveItemByDescNum` | Used by monthly Collection and New Attendance; New Attendance explicitly gates reward class 100 and wraps marker + grants in one transaction | Internal procedure body; whether all item descriptor semantics are suitable; no class2904 grant |
| `usp_exchangeItemGiveReward` | Farm Exchange returns rewardType/ID/amount; C# handles class 200 TR and 500 EXP locally | Class 100/2904 DB effects, claim marker, atomicity |
| `usp_openSelectivePackage` | Selective package returns generic reward rows and total EXP/TR | Class 100/2904 DB effects, replay protection |
| `usp_shopBuyProductItemDescNum_New`, `usp_shopGiftItem_New`, `usp_shu_buyItem`, `usp_Farm_BuyProductItemDescNum` | Purchase/gift operations with payment/result fields | Not established as reward primitives |
| `usp_Fishing_Success`, `usp_Fishing_GiveItemToMyRoom` | Fishing-domain result/item transfer | Not established as Helper reward primitives |
| `usp_GM_giveUserPoint` | Legacy user-supplied SQL reference; GM-only C# caller | No player claim key; no combined item + point transaction; no R188607 deployment proof |

### 11.6 Implementation implication

New Attendance provides a useful *pattern reference* for a claim ledger: a unique claim key is inserted in the same transaction as the item grant, and duplicate-key rejection prevents a second claim for that key. It is not a drop-in Helper implementation. A Helper claim would need its own authoritative eligibility source and a unique key scoped to user + MissionID + StepIndex, with both class-100 item grant and class-2904 point persistence committed atomically. The class-2904 writer and deployed SQL contracts are still not identified. Keep raw1651/raw836/raw1851 unmapped and do not reuse Attendance's table or claim semantics.

### 11.7 Verification boundary

- Static Server source inspection only: `AttendanceHandle.cs`, `FarmHandle.cs`, `ShopHandle.cs`, `FishingHandle.cs`.
- No stored-procedure bodies were available for the newly identified candidates.
- No DB execution, build, runtime, or Live Client verification.
- No production C#, opcode, SQL, or config changes.


## 12. Exchange System, Guild points, and direct inventory-write boundary

### 12.1 Exchange System is a generic reward-result wrapper, not a verified class-2904 writer

Current branch source: AgentServer/AgentServer.Packet/ExchangeHandle.cs.

- Handle_ExchangeItem reads an Exchange System key, exchangeID, and count, then calls ExchangeItemEx and returns the rows in ExchangeItem ACK.
- ExchangeItemEx invokes usp_exchangeSystem_ExchangeEx(userNum,exchangeID,pCount). It consumes rows with resultType, type, id, and count.
- For resultType == 0, C# subtracts count from in-memory TR only when type == 200; these rows represent the input/cost side in this wrapper.
- For resultType == 1, C# serializes the returned type/id/count as reward rows. The wrapper does not perform a local UserInfoPoint update or directly insert an inventory item.
- The older usp_exchangeSystem_Exchange wrapper has the same broad resultType split but no count argument. Both stored procedure bodies are unavailable. They may persist exchange effects internally, but that is unverified. The reward-row shape alone does not prove class100 or class2904 persistence.
- This adds an opaque candidate to the inventory, not a reusable Helper grant implementation.

### 12.2 Guild point balances are separate domains

Current branch source: AgentServer/AgentServer.Packet/GuildHandle.cs.

- Handle_GetContributionPoint reads a per-user/per-guild contribution balance through usp_guild_getContributionPoint.
- Handle_GetGuildPoint reads a guild-level balance through usp_guild_getGuildPoint.
- Guild skill purchase/reset uses usp_guild_addGuildSkill and usp_guild_resetGuildSkill, returning guild point and skill-point values to the Guild UI.
- These are Guild contribution/treasury/skill balances. They are not UserInfoPoint(fdRewardGroup=2904); similar naming does not establish shared storage or semantics.
- Guild gift-box handling calls usp_guild_useGiftBox and returns received item/count fields, but its stored procedure body is unavailable. This is a guild gift-box domain flow, not evidence of Helper Step class100+2904 atomic grant.

### 12.3 Direct item writes inspected are narrowly scoped

- ItemHandle.cs direct SQL statements in the inspected ranges are avatar-state/inventory reads, package descriptor resolution, and owned-character lookup; no generic class-100 reward grant or UserPoint write was identified there.
- ShopHandle.cs contains a direct transaction that inserts a purchased character into tblAvatarUserCharacter and initializes character-setting/CPK reference rows. It is specifically a duplicate-purchase completion path for character products, not a general item grant service. Do not broaden it into Helper reward infrastructure.
- ShopHandle.cs also calls usp_renewalShop_getMileage for a mileage read and usp_openSelectivePackage for selective package opening; neither C# wrapper exposes a class2904 balance mutation.
- GameRoomHandle.cs and LoginHandle.cs were checked for obvious direct point/reward writers in the fetched source. The inspected callsites did not expose a class2904 write contract. This is scoped source inspection, not proof that no such writer exists anywhere in the repository or hidden DB procedures.

### 12.4 Updated evidence classification

| Path | Observable behavior | Relevance to Helper Step |
|---|---|---|
| usp_exchangeSystem_ExchangeEx | Exchange input/output rows; C# debits TR cost and serializes reward rows | Opaque DB effects; class100/2904 and replay safety unknown |
| usp_guild_getContributionPoint, usp_guild_getGuildPoint | Read Guild-specific point balances | Not UserPoint group2904 |
| usp_guild_addGuildSkill, usp_guild_resetGuildSkill | Guild skill point/treasury operations | Separate Guild economy |
| usp_guild_useGiftBox | Returns gift-box item result | DB internals unknown; not Helper |
| Shop character insert path | Inserts one character product and initializes related settings | Product-specific recovery path, not generic grant |
| usp_renewalShop_getMileage | Mileage read | Not UserPoint group2904 |

### 12.5 Current conclusion and remaining proof gap

- The only visible C# callsite for usp_GM_giveUserPoint remains the GM dialog. The player-facing usp_requestUserPoint path remains a read.
- Other point-like fields located in Guild and Item Collection code are domain-specific and must not be conflated with generic UserPoint rewardGroup 2904.
- No fetched player-facing C# callsite in this audit proves a write to UserInfoPoint rewardGroup 2904.
- Several procedures return generic reward records, but their SQL bodies are unavailable. Do not infer their internal writes from names, output columns, or ACKs.
- To unblock Helper Step implementation, the minimum missing evidence is either (a) the deployed SQL definition and schema for the actual class100 and class2904 grant path, including its transaction semantics, or (b) an approved new Server-owned schema/API contract that atomically records (userNum, missionID, stepIndex) and applies both rewards. A separate Client point refresh is required after a successful 2904 write.
- Keep raw1651/raw836/raw1851 unmapped; do not route through Exchange System, Guild, Attendance, Mission, or Quest handlers.

### 12.6 Verification boundary

- Static source inspection only: ExchangeHandle.cs, GuildHandle.cs, ItemHandle.cs, ShopHandle.cs, GameRoomHandle.cs, LoginHandle.cs, and the previously audited LobbyHandle.cs / GMTool_GiveUserPoint.cs.
- GitHub code search did not return usable matches for the branch-specific point identifiers; findings above are limited to explicitly fetched files and inspected ranges. Do not treat this as a complete repository-wide negative search.
- No SQL procedure bodies for the new opaque candidates, no DB execution, no Release build, no runtime test, and no Live Client verification.
- No production source, opcode, SQL, or config changes.


## 13. Additional event and progression reward handlers: point-domain separation

### 13.1 Thank Offering uses its own point domain

Current branch source: `AgentServer/AgentServer.Packet/ThankOfferingHandle.cs`.

- `Handle_GetUserPoint` reads `normalPoint` and `hcPoint` from `usp_ThankOfferingEvent_GetUserPoint(UserNum)`, then serializes them through `ThankOffering_UserPoint_ACK`.
- `Handle_Reward` calls `usp_ThankOfferingEvent_Reward(UserNum,RoomKind)`; C# reads `fdRewardType/fdRewardItem/fdRewardCount` rows and returns them through `ThankOffering_Reward_ACK`.
- These are explicitly named Thank Offering balances and event rewards. No C# write to `UserInfoPoint(fdRewardGroup=2904)` is visible in this handler. The reward procedure body is unavailable, so hidden database effects remain unknown.
- The fallback values of 10000 for both balances are assigned before the read and remain if the procedure call fails; this is a separate correctness concern for that event's display, not evidence of Helper Point support.

### 13.2 Event Pick Board and Anniversary return generic reward rows but do not prove class-2904 persistence

Current branch sources: `EventPickBoardHandle.cs` and `Anniversary.cs`.

- Event Pick Board calls `usp_eventPickBoardUse` and `usp_eventPickBoardGive`, consuming `RewardType/RewardID/RewardCount` rows. The give wrapper locally adds type 200 to cached TR and flags EXP refresh for type 500; other types are only represented in the returned reward record. Its procedure body is unavailable.
- Anniversary calls `usp_anniversaryAction`, reads add/sub result values and reward rows (`rewardType/rewardItem/rewardCount`), and locally updates cached TR/EXP only for types 200/500. Other reward types are returned to the Client without a visible local UserPoint mutation.
- Both systems are plausible places where SQL may apply additional reward effects, but neither C# wrapper proves a type-2904 write, the underlying account table, or atomic replay protection.

### 13.3 Archives, Dice Board, Dolimpan, and Tales Knights are separate opaque reward domains

Current branch sources: `Archives.cs`, `DiceBoardHandle.cs`, `DolimpanHandle.cs`, and `TalesKnightHandle.cs`.

- Archives calls `usp_Archives_GetReward` and serializes returned `rewardType/rewardItem/rewardCount`; its exchange path returns reward-item descriptors and a refreshed item number through a separate result set. SQL effects are opaque.
- Dice Board's `usp_DiceBoard_Draw` returns board state, reward item, total EXP, and total game money; C# updates cached EXP/TR from those returned totals. No class-2904 mutation is visible in the wrapper.
- Dolimpan maintains a named `DolimpanPoint` balance and per-item `Point` values via `usp_Dolimpan_Get` / `usp_Dolimpan_AddPoint`; reward receipt returns `NewItemNum/RewardItemNum`. This is a board-specific currency, not evidence of UserPoint reward group 2904.
- Tales Knights calls `usp_TalesKnightReward(UserNum,RewardList)` and `usp_TalesKnightsRewardReceive(UserNum,ItemNum)`; the latter returns a refreshed item number. Their SQL internals are unavailable and the inspected C# wrappers do not expose a class-2904 writer.
- The above procedures remain database candidates only. Do not infer their hidden writes from procedure names, result columns, or the existence of a reward ACK.

### 13.4 Database helper boundary

Current branch source: `AgentServer/AgentServer.Database/MySqlCommandHelper.cs`.

- The helper opens and owns a `MySqlConnection`, builds a command, and exposes Execute/ExecuteSingle/ExecuteNonQuery plus reader accessors.
- The inspected class has no transaction property, transaction injection, BeginTransaction, Commit, or Rollback API. A caller using this helper cannot visibly combine its command with a separately managed claim-ledger transaction through this wrapper as written.
- This is a limitation of this helper class only. Direct `MySqlConnection` callers and stored procedures can still implement transactions internally; no global claim about all database paths follows.

### 13.5 Updated candidate disposition

| Candidate path | Observable C# contract | Helper Step class-2904 status |
|---|---|---|
| Thank Offering | Dedicated normal/HC point reads; generic event reward rows | Separate point domain; DB reward internals unknown |
| Event Pick Board | Generic reward rows; local TR/EXP cache handling only | DB internals unknown; no visible C# writer |
| Anniversary | Generic reward rows; local TR/EXP cache handling only | DB internals unknown; no visible C# writer |
| Archives | Generic reward rows and item refresh result | DB internals unknown |
| Dice Board | Board reward item plus total EXP/TR | No visible class-2904 writer |
| Dolimpan | Dedicated DolimpanPoint and board-item point values | Separate currency domain |
| Tales Knights | RewardList procedure and item refresh result | DB internals unknown; no visible class-2904 writer |

### 13.6 Conclusion and verification boundary

- This pass adds more opaque reward-producing stored procedures, not a reusable Helper Step grant path.
- The distinction remains: an ACK containing a reward type is not proof that the database has persisted that reward, and a named event point is not necessarily `UserInfoPoint(fdRewardGroup=2904)`.
- No inspected C# caller in this pass visibly writes `UserInfoPoint` group 2904. This is a scoped finding limited to the named files, not a repository-wide absence claim.
- No SQL definitions were available for these new candidates. No DB execution, build, runtime, or Live Client verification was performed.
- No production C#, opcode, SQL, or configuration changes were made. Raw 1651/836/1851 remain unmapped.


## 14. RoomServer reward pipeline and generic UserPoint writer candidates

### 14.1 `usp_updateUserPoint` is the strongest direct point-writer candidate, but its 2904 support is unproven

Current branch source: `RoomServer/RoomServer.Packet/GameModeHandle.cs`.

- `UpdateUserPoint(int UserNum, int rewardGroup, int deltaPoint)` calls `usp_updateUserPoint` with parameters `userNum`, `rewardGroup`, `deltaPoint`, `isTodayMaxPoint=0`, and output parameter `resultpoint`.
- The method signature is group-parameterized, so it is a more relevant candidate than event-specific point procedures.
- The only callsite found in this fetched file is MiniGame result handling, which calls `UpdateUserPoint(userNum, 2400, MiniGameStarPoint)`. That proves group 2400 usage only.
- No SQL definition for `usp_updateUserPoint` is present in the repository's tracked SQL files. The procedure's target table, accepted rewardGroup values, sign/limit behavior, locking, and transaction semantics are unknown.
- Therefore, do not assume group 2904 is accepted or that this procedure updates `UserInfoPoint`. It is a candidate for further DB-contract verification, not an approved Helper writer.

### 14.2 `usp_gameReward_GiveReward` is a generic game-result grant candidate

Current branch source: `RoomServer/RoomServer.Packet/GameRoomEvent.cs`.

- `GetGameReward` selects reward group/subgroup entries from `GameRewardHolder`, builds parallel comma-delimited lists for group, subgroup, reward type, reward ID, and amount, then calls `usp_gameReward_GiveReward`.
- `GetBonusStageGameReward` calls the same procedure with a single bonus-stage reward row.
- Both wrappers consume returned `rewardType/rewardID/rewardAmount` rows into `GameRewardResult`. The Room ACK serializer writes each result as RewardID, RewardType, RewardAmount (12-byte record).
- `GameRewardHolder` loads group/rate/subgroup configuration through separate stored procedures. The reward grant procedure body itself is not in the repository.
- This is a generic reward grant path in the game-result domain and could be relevant to understanding class dispatch, but neither its class-2904 support nor its claim/idempotency semantics are proven. Its ACK record must not be reused as evidence for Helper's separate 20-byte raw836 ACK.

### 14.3 Other point-like systems remain distinct

- `CompetitionEventHandle.LoadPointGathering` reads `UserPointGathering(fdUserNum,fdPGNum)`; the inspected method is read-only and is not the `UserInfoPoint` group-2904 reader/writer.
- `usp_competitionEvent_pointReward` returns generic reward rows and maps known procedure errors for already-received, not-next-level, and insufficient-point conditions. This suggests procedure-level eligibility/duplicate checks, but the SQL body and exact claim key/atomicity are unavailable.
- `usp_competitionEvent_addPoint` is a separate competition-event point path.
- `AssaultModeHandle.DungeonRaidAddPoint` calls `usp_DungeonRaidAddPoint`; this is a Dungeon Raid-specific balance, not proven to be UserInfoPoint 2904. The Anubis point handler currently sends literal zero.
- `ParkHandle.Handle_CapsuleMachineV2Protocol` explicitly treats V2 inner action 10 as ACK-only and does not grant a reward because V2 reward tables are absent. Do not treat that ACK as a completed reward path.

### 14.4 Updated Helper implementation decision

- Two new high-priority DB candidates are now identified: `usp_updateUserPoint` (parameterized rewardGroup; confirmed group 2400 callsite) and `usp_gameReward_GiveReward` (generic game reward dispatch).
- Neither procedure's SQL body is tracked in the repository. No evidence yet establishes that either supports class 2904, targets the same storage as `usp_requestUserPoint(group=2904)`, or can atomically combine the Helper claim key with class-100 and class-2904 grants.
- Do not route Helper Step through either procedure, and do not infer class-2904 support from the parameter names or generic reward rows. The next proof must come from the deployed procedure definition/schema or an explicitly approved new atomic Server-owned claim/grant contract.
- No production source, opcode, SQL, or config changes were made. Static source inspection only; no DB execution, Release build, runtime, or Live Client verification. Raw 1651/836/1851 remain unmapped.


## 15. Remaining RoomServer point/reward callsites

### 15.1 Room-side UserPoint read matches the lobby read-only contract

Current branch source: `RoomServer/RoomServer.Packet/LobbyHandle.cs`.

- The RoomServer `requestUserPoint(UserNum,rewardGroup,...)` calls `usp_requestUserPoint` and reads `pointAccumulated/pointCurrent`.
- This is a read-only path in the inspected C# method, consistent with the previously audited AgentServer lobby handler. It does not establish any write behavior for group 2904.

### 15.2 Additional room currencies and rewards are separate or opaque

- `AssaultModeHandle.DungeonRaidAddPoint` is called from the room game-result flow and writes through `usp_DungeonRaidAddPoint`; the paired read uses `usp_DungeonRaidGetUserPoint`. This is a Dungeon Raid-specific balance, not proven to be UserInfoPoint.
- `FarmHandle.GetFarmPoint` reads `FarmPoint` through `usp_Farm_GetFamrPoint`; it is a Farm-specific balance.
- `FarmHandle` also calls the already-audited opaque `usp_exchangeItemGiveReward`, returning rewardType/rewardID/amount and locally adjusting only TR/EXP for types 200/500.
- `TowerEvent` calls `usp_TowerEvent_GiveReward` and consumes a single `GiveItem` result. The procedure body and any inventory/point side effects are unavailable.
- These paths do not add evidence for a group-2904 writer.

### 15.3 Scoped result

- Across the inspected RoomServer reward paths, the only candidate with a generic rewardGroup argument remains `usp_updateUserPoint` (observed caller uses 2400), alongside the opaque generic reward-dispatch procedure `usp_gameReward_GiveReward`.
- The RoomServer lobby's `usp_requestUserPoint` call is read-only. Dungeon Raid, Farm, and Tower Event balances/rewards are separate domains or opaque procedures.
- No SQL definitions for these procedures were found in the repository tree; only five SQL/migration/evidence files are tracked, and none provides these procedure bodies.
- No production source, opcode, SQL, or config changes. Static source inspection only; no DB execution, build, runtime, or Live Client verification.


## 16. Additional AgentServer reward/point callsite sweep — 2026-12-15

### 16.1 Scope

A follow-up static source sweep inspected additional AgentServer packet handlers that were not individually discussed in the earlier reward-domain sections, including Alchemist, Assault/Dungeon Raid, Competition Event, Hot Time, Park Capsule V2, Tutorial Channel, Guild Plant, Guild Farm, Community, Gacha, Dyeing, Enchant, Item Trade, Private Puzzle, Single Challenge, and related handlers. The repository tree contains only five tracked `.sql` files, none of which defines the opaque UserPoint/reward procedures identified in Sections 14–15.

This is a scoped source review, not a complete proof that no writer exists in every project or in deployed stored-procedure bodies.

### 16.2 No new generic UserPoint group-2904 writer established

- The additional handlers did not expose a new direct C# write to `UserInfoPoint` or a verified player-facing writer for rewardGroup 2904.
- `GuildPlantHandle.guildPlant_changeMyPointItem` calls `usp_guildPlant_changeMyPointItem(userNum,guildNum,itemIndexNum)`; its adjacent rank-list method reads `fdPoint`. These are Guild Plant contribution/item-point semantics, not evidence of generic UserPoint group 2904.
- `AssaultModeHandle.DungeonRaidAddPoint` remains the dedicated Dungeon Raid point domain already classified in prior sections.
- `CompetitionEventHandle` reads `UserPointGathering` and uses event-specific procedures such as `usp_competitionEvent_pointReward`; the reward procedure reports duplicate/already-received and eligibility errors, but without its SQL body the exact claim key, grant side effects, and transaction boundary remain unknown.
- `HotTimeHandle` uses `usp_hotTimeCheckMyInfo` and `usp_hotTimeEventApply`; the C# wrapper does not reveal the procedure's grant implementation or prove class-2904 support.
- `ParkHandle` explicitly documents Capsule Machine V2 inner action 10 as ACK-only because the V2 reward tables are unavailable. It is not a grant candidate.

### 16.3 Tutorial Channel fallback is not a reusable claim/grant pattern

Current branch source: `AgentServer/AgentServer.Packet/TutorialChannel.cs`.

- The primary path calls `usp_TutorialChannel_GiveReward(user,type,level)` and returns the reward rows read from that procedure.
- If that call returns false, the fallback reads configured reward descriptors from `essentutorialchannel_rewardinfo` and `essenrewardgroupdetail`, inserts a marker with `INSERT IGNORE INTO UserTutorialChannelInfo(fdUserNum,fdType,fdLevel)`, and sends the reward descriptors in an ACK.
- In the visible fallback path, there is no corresponding item/point grant call between reading the configured reward descriptors and sending the ACK. The procedure may have performed partial effects before failing, but its body is unavailable; therefore actual grant state is unknown.
- This fallback must not be copied as an idempotent Reward Step design. A reward-description ACK and a claim marker do not prove that the reward was persisted. It is a separate legacy behavior worth a future safety review, but no production change is made in this pass.

### 16.4 Candidate disposition and next gate

- The two strongest generic candidates remain `usp_updateUserPoint` (only observed caller uses rewardGroup 2400) and `usp_gameReward_GiveReward` (opaque generic game-result reward dispatcher). Neither SQL body is tracked in the repository or verified for group 2904.
- No additional source-only candidate closes the class100 + class2904 combined grant and per-step idempotency requirement.
- The next viable path is to obtain deployed SQL definitions/schema for the candidate procedures and their underlying grant routines, or to design an explicitly approved Server-owned atomic claim/grant schema. If designing new SQL, first specify the required tables, unique claim key `(userNum,missionID,stepIndex)`, transaction ownership, class100 grant adapter, class2904 balance mutation, and post-commit point refresh contract. Do not apply migrations to a live database without authorization.
- Keep raw1651/raw836/raw1851 unmapped and unhandled until the claim, grant, logical identity, and ACK contracts are established.

### 16.5 Verification boundary

- GitHub source fetch and static inspection only.
- No deployed SQL definitions were available for the opaque procedures; no DB connection or execution was performed.
- No production C#, opcode mapping, SQL migration, or configuration was changed.
- No Release build, runtime, packet-capture, or Live Client verification was performed.


## 17. Helper condition event-source trust audit — Type44 / Type65 / Emblem-backed 152+155 / Type154 — 2026-12-15

### 17.1 Type44 — map-specific stage-play condition

Client/resource evidence already cross-walked in `R188607_Helper_Type44_Type65_StageEvent_And_Server_Result_Audit.md`:

- Type44 occurs in 51 Helper missions (23699–23749).
- Each corresponding ConditionGroup includes a Type1 child whose `fdGoalPoint` is the numeric MapNum and a Type44 child whose goal is the 2.1-billion sentinel.
- The Client Type44 event carries an Int32 PlayMapNum; the evaluator uses the nested Type1 child to match that map identity.
- All 51 map IDs were cross-checked against the Client map-list resources.

New Server-side source revalidation:

- `RoomServer.Packet.GameRoomEvent.Execute_GameEnd` is a natural server lifecycle boundary and sees the room participants and room fields.
- However, the current room/map selection path does not prove a trustworthy map identity by itself:
  - `MapHolder.ResolveChangeMap` returns any positive requested map without checking RoomKind membership.
  - `RoomServerHandle.Handle_StartLoading` can continue after missing MapInfo or an allowlist warning.
  - The create-room map↔RoomKind check is configuration-gated and can log/create anyway when no valid map list exists.
- Therefore a Type44 progress writer must not blindly count `room.PlayingMapNum`. It needs a local, fail-closed validation at the mission-progress boundary: a real `MapInfos` entry, a loaded `MapRoomKinds[RoomKindID]` membership check, and a verified relation between the selected room map and final PlayingMapNum (including any legitimate bonus-stage override). Do not globally change map-selection behavior as part of this feature without separate compatibility tests.

Assessment: Type44 is a plausible Server-derived event at game end, but its trusted map-selection predicate and exactly-once room-session identity are not yet implemented. No per-user/map play counter table or event ledger is present in the inspected Helper path.

### 17.2 Type65 — boss-stage Normal clear

- Type65 occurs in nine Helper missions (23750–23758); the Client resource crosswalk resolves their basic/Normal map IDs.
- The Client GameEndType cannot authorize a clear: `GameRoomHandle.Handle_GameEndInfo` reads it from the Client packet and stores values 1–5 without independent boss-clear validation.
- Additional RoomServer inspection found the boss/object HP update routes are also client-fed:
  - `AssaultMode_SetObjectInfo` reads object IDs and HP from the request and initializes `AnubisObjectBoss`.
  - `AssaultMode_DecreaseObjectEnergy` reads the requested object and damage amount, then decrements server memory by that supplied amount.
  - Corun boss energy handlers similarly accept client-supplied values.
- These structures are useful for gameplay relay/state but do not prove a server-authoritative boss-death/clear signal for the Helper Type65 missions.

Assessment: Type65 must remain unsupported for reward authorization until the actual boss-stage completion predicate is derived from a Server-owned encounter state or validated result source. Do not treat GameEndType=1 or HP<=0 in these client-fed handlers as proof of a legitimate clear.

### 17.3 Types152 and 155 — Emblem metadata joined to client item records

Existing Client disassembly reports identify `CTREmblemManager` metadata and a join to `CClientItemList` records filtered by an unresolved predicate. The Emblem ACK and notification crosswalk shows:

- Server has an Emblem Acquire request path.
- The User Info List Client callback is a no-op despite parsing the 16-byte records.
- The Event List callback writes to a different EmblemManager tree than the one read by types152/155.
- Notifications mutate Emblem metadata state, but the relevant secondary ClientItemList state population and predicate semantics are not fully resolved.

No Server-side data source can yet be mapped safely to the Client's type152/type155 condition result. Do not equate these types with Emblem count, ownership, acquisition, or Event List rows without completing the data-owner trace.

### 17.4 Type154 — narrow guard exists, but the source is not cheat-proof

Current `MissionHolder.UpdateByCondition` already overrides client-supplied Type154 achievedPoint using `usp_IndividualRecordGetGame.fdDistance / 100`, failing closed on read failure and preserving monotonic progress for accumulative conditions.

Important limitation remains: RoomServer `Handle_GameEndInfo` accepts Client-provided `RaceDistance`, and `GameRoom_UpdateIndividualGameRecord` passes that value into `usp_IndividualRecordUpdateGame`. The procedure body is unavailable and no independent distance derivation is proven. Thus the guard blocks direct achievedPoint forgery but does not make the underlying distance cheat-proof. Reward Step claim-time validation must re-read the same source and must not describe it as independently measured movement.

### 17.5 Implementation gate and SQL design decision

The new SQL allowance in the project Master Prompt is applicable, but this pass does not yet justify a production DDL or grant procedure:

- Type44 needs a validated room/map event and idempotent session identity.
- Type65 needs a trustworthy boss-clear predicate.
- Types152/155 need their ClientItemList predicate/data-source contract.
- Type154 needs a decision on the trust level of persisted client-fed distance.
- The point-group 2904 mutation target and transaction contract remain unknown.
- The item grant procedure's transaction behavior remains unverified.

A future Server-owned SQL subsystem may reasonably require separate condition-progress/event records and a Reward Step claim ledger with a unique key `(fdUserNum, fdMissionNum, fdMissionStep)`. This is an architecture candidate only, not an established schema. Before DDL, define data ownership, per-event idempotency, concurrency/locking, item grant enlistment, class-2904 balance mutation, ACK retry behavior, and rollback semantics. Do not create a table that merely records claims while leaving either reward grant outside the same transaction.

### 17.6 Verification boundary

- GitHub source re-fetch and static C# inspection only.
- Client disassembly/resource conclusions are referenced from the existing SHA-verified reports; the EXE was not re-materialized in this pass.
- No production C#, opcode, SQL, migration, or config change.
- No database connection/execution, Release build, runtime, packet capture, or Live Client test.


## 18. Full AgentServer packet-handler callsite sweep and Helper condition validation boundary — 2026-12-15

### 18.1 Scope and result

Re-fetched all 64 tracked C# files under `AgentServer/AgentServer.Packet/` from this branch and searched their source for:
- `MissionHolder.UpdateByCondition`
- `Handle_UpdateMission` / `UpdateMission`
- `ConditionDBCheck`
- `mission_ConditionUpdateAchievedPoints`
- `ConditionInfoByConditionNum`
- direct MissionInfo condition-progress updates.

The only progress-update callsite found in this 64-file Packet directory is the expected `Mission.Handle_UpdateMission` path (which itself calls `MissionHolder.UpdateByCondition`). No other gameplay, inventory, social, farm, event, or room-result packet handler in this scanned directory directly submits a Server-derived Helper condition update through that method. The 16 remaining Packet files were also fetched and had no matches.

This is a scoped source finding, not a claim that no other project, actor, scheduled job, or internal message path can update mission state. It does establish that no ready-made AgentServer Packet event bridge was found in the complete tracked Packet directory.

### 18.2 Existing kind-15 progress path accepts Client-reported values

`Mission.Handle_UpdateMission` reads:
- mission kind
- MissionID
- count
- repeated (ConditionNum, achievedPoint) pairs.

It checks count bounds, duplicate ConditionNums, and that each ConditionNum belongs to the configured ConditionGroup. It then passes the supplied values to `MissionHolder.UpdateByCondition`.

For kind 15, `UpdateByCondition` verifies that the user has the mission and that the stored MissionKind is 15. It persists the submitted values for matching condition rows. The only special authoritative override in this branch is Type154, which re-reads `usp_IndividualRecordGetGame.fdDistance / 100`; other Helper condition types still use the Client-supplied achievedPoint in this update path.

The ACK returns the persisted value. It is not an independent validation step. A Reward Step implementation must not treat the stored kind-15 condition value as trusted merely because it was previously ACKed by this handler.

### 18.3 Existing DB completion check only covers three Helper condition types

The Helper resource crosswalk was rejoined against the current research-repository resource blobs:
- `essenmissionconditiongroup.txt` SHA `153ac214aa96134edf33c6b3d32bf4758f303804` (UTF-16LE).
- `essenmissionconditiongrouplist.txt` SHA `63760bde61c1836a1bbe0880357c5fddbc4286bb`.
- `essencollectionhelpermissioninfo.txt` SHA `5f115adf89abef74c815b5898b1a74f920f99857`.
- `essenmissionconditiongroupdesc.txt` SHA `d7e8c5b938f7d69339f04da4e0677497b8bd8d86`.

Among the 263 Helper condition rows, the current `MissionHolder.ConditionDBCheck` switch overlaps only types 22, 26, and 51:
- Type22: Mission 23787, ConditionNum 62379, operator 0, goal 60203; GroupDesc: "점령전 보상 1회 받기" (receive Occupation War reward once).
- Type22: Mission 23794, ConditionNum 62388, operator 0, goal 77667; GroupDesc: "강태공의 낚싯대 아이템 보유" (own the Angler's Rod item).
- Type26: Mission 23792, ConditionNum 62386, operator 2, goal 2,100,000,000; GroupDesc: "친구 %d명 추가" (add the configured number of friends).
- Type51: Mission 23787, ConditionNum 62381, operator 2, goal 2,100,000,000; same Occupation War reward group.
- Type51: Mission 23794, ConditionNum 62390, operator 2, goal 2,100,000,000; same Angler's Rod group.

The group descriptions describe the mission objective, not necessarily the exact semantics of every child Type. The SQL body of `usp_mission_ConditionDBCheck` is unavailable, so the exact query/ownership logic and whether these particular rows are checked exactly as expected remain unverified.

### 18.4 Completion path is not Reward Step

`Mission.Handle_CompleteMission` calls `UpdateByCondition`, then `ConditionDBCheck`, then `usp_mission_CompleteMission`. That is the legacy mission-completion path. It is not the new Reward Step request (raw1651) or its ACK flow, and it does not establish a per-MissionID StepIndex cursor or an atomic class100/class2904 grant.

Consequently:
- Type22/26/51 have a potentially useful DB completion check in the legacy CompleteMission path, but no proven Reward Step claim-time gate.
- The other Helper types are not in the current ConditionDBCheck switch.
- The majority of Helper condition rows still require a Server-owned event/state source, or a separately designed claim-time validator.
- Do not treat the current kind-15 update ACK or legacy CompleteMission result as sufficient authorization for Reward Step.

### 18.5 Architecture implication

No direct AgentServer Packet event bridge exists in the scanned directory. Type44's candidate source is RoomServer start-loading; Type65 still lacks an independently verifiable boss-clear predicate; Type154 has the narrow persisted-distance read guard but inherits the trust limitation of client-fed RaceDistance; Emblem Types152/155 remain unresolved. Other single-instance Helper types (e.g. Farm harvest, login time, daily mission clear, fish acquisition, Alchemy actions, couple/guild actions, collection points, title ownership) should be implemented only from their domain-owning Server event/state, not from generic Client UpdateMission values.

A future design should separate:
1. Server-owned event ingestion and per-condition progress calculation;
2. a fail-closed Helper Step eligibility validator using the actual StepInfo threshold;
3. an atomic claim/grant boundary covering the item100 and point2904 rewards;
4. a cursor/read response that repopulates the Client's per-MissionID StepIndex.

Do not implement the claim ledger or event writers until the grant transaction and event idempotency keys are specified.

### 18.6 Verification boundary

- Complete 64-file AgentServer Packet source fetch/search; no matching progress-update callsite outside `Mission.Handle_UpdateMission` was found in that directory.
- Static source and resource crosswalk only.
- No production C#, opcode, SQL, migration, or config changes.
- No database execution, Release build, runtime, packet capture, or Live Client verification.


## 19. Correction: Helper Types152/153 are stat-threshold conditions; Type155 is title-count — 2026-12-15

### 19.1 Supersedes the earlier Emblem classification

This section corrects Section17.3's earlier grouping of Types152/155 as Emblem-backed conditions. A direct rejoin of the R188607 Helper resource rows to `EssenMissionConditionGroupDesc` shows that:
- Types152 and 153 belong to the 13 stat-threshold missions 23773–23785.
- Type155 belongs to Mission23769, whose group description is "칭호 %d개 획득" (acquire the configured number of titles).

The prior CTREmblemManager observation has not been proven to be the source of Types152/153 and must not be used to classify those stat conditions. Type155 may still use a title/emblem Client subsystem, but the Server ownership source is not established.

Resource revision: `Vaelith7K/TalesRunner-R188607-Server-Research` main at `3b0f4718fc57ba9b1a8ab00085fc4f95aa56654f`. Relevant blobs:
- ConditionGroup UTF-16LE: `153ac214aa96134edf33c6b3d32bf4758f303804`.
- ConditionGroupList: `63760bde61c1836a1bbe0880357c5fddbc4286bb`.
- Helper CategoryInfo: `5f115adf89abef74c815b5898b1a74f920f99857`.
- ConditionGroupDesc: `d7e8c5b938f7d69339f04da4e0677497b8bd8d86`.

### 19.2 Type152/153 paired row structure

Each of the 13 missions has exactly one Type152 row with `fdOperatorType=0` and a numeric `fdGoalPoint`, followed by one Type153 row with `fdOperatorType=2`, `fdGoalPoint=2,100,000,000`, and `fdAccumulative=true`.

| Mission | Condition152 | Type152 GoalPoint | Condition153 | Group description (English summary) |
|---:|---:|---:|---:|---|
| 23773 | 62337 | 231 | 62339 | Maximum dash gauge |
| 23774 | 62340 | 2 | 62342 | Bonus EXP |
| 23775 | 62343 | 1 | 62345 | Bonus TR |
| 23776 | 62346 | 287 | 62348 | Obstacle-collision evasion chance |
| 23777 | 62349 | 17 | 62351 | Maximum speed |
| 23778 | 62352 | 256 | 62354 | Dash maximum-speed increase |
| 23779 | 62355 | 9 | 62357 | Luck |
| 23780 | 62358 | 120 | 62360 | Landing-dash duration increase |
| 23781 | 62361 | 121 | 62363 | Machine-boss bonus damage (StatSystem excluded) |
| 23782 | 62364 | 87 | 62366 | Human-boss bonus damage (StatSystem excluded) |
| 23783 | 62367 | 185 | 62369 | Animal-boss bonus damage (StatSystem excluded) |
| 23784 | 62370 | 322 | 62372 | Demon-boss bonus damage (StatSystem excluded) |
| 23785 | 62373 | 214 | 62375 | Attack power |

This strongly supports (but does not yet prove at the Client pointer/dataflow level) that Type152 supplies a stat selector/attribute key and Type153 evaluates the selected current stat value. The Type152 evaluator's known short path returns a DWORD at offset `+0x10` from its condition-related object; the Type153 evaluator calls a separate subsystem routine. The exact pointer join, stat scaling, rounding, and operator comparison are still to be proven.

### 19.3 Existing Server stat source and important mismatch

Current Server source has a useful stat calculation foundation:
- `Account.mixUserItemAttr()` rebuilds `charAbilityAttr` from equipped avatar, active items, user item attributes, and avatar lock, then calls `UpdateUserLuck()`.
- `Account.getAttr(short attrType, out float value)` reads `charAbilityAttr.m_characterAttr.m_attr.m_mapAttr`.
- `Account.encodeUserCharAttr()` separately calls `StatSystemSp.LoadActiveBonuses(this)`.
- `StatSystemSp.LoadActiveBonuses` joins the active page in `userstatsysteminfo` / `userstatsystemdetailinfo` to `essenstatsystemnodeinfo`, returning `fdNodeType -> fdAttrValue`.
- `CUserItemAttrManager.encodeUserCharAttr` adds those active StatSystem bonuses to the base character attributes for the Client's character-attribute serialization.

Important distinction: `Account.getAttr` reads the existing `charAbilityAttr` map, while the active StatSystem bonuses are added separately in the serialization path. Therefore `getAttr` alone is not proven equivalent to every Client-evaluated stat. The four boss-damage mission descriptions explicitly exclude StatSystem, which may require a different inclusion rule from other stat missions. Do not simply call `getAttr` and assume all Type153 values match the Client.

Implementation candidate: calculate Type153 from the same Server-owned effective attribute components, using Type152's selected attr key, but first prove the Client's exact source/scale/rounding and whether the selected condition includes or excludes active StatSystem bonuses. Recompute at claim time; do not trust stored Client achievedPoint.

### 19.4 Type155 — title ownership count remains unsupported

- Helper Mission23769 has Type155 ConditionNum62333, operator2, sentinel goal2.1b, and group description "acquire the configured number of titles".
- `StatSystemSp.Load` reads `fdTitle` strings from `userstatsystemdetailinfo`; these are user-configured StatSystem page labels, not evidence of acquired title ownership.
- The current Server `AcquireEmblem_ACK` is a packet serializer that emits a fixed ACK shape; its existence does not establish an Emblem/title inventory or a durable ownership count.
- No authoritative Server title ownership table/query or Client-to-Server title acquisition bridge has been proven in this pass.

Type155 remains blocked until the Client's title-count source is identified and joined to a Server-owned ownership list or equivalent durable state.

### 19.5 Updated condition-source status

- Type152: stat selector/attribute key — Strongly Supported by the paired resource rows and the Client evaluator's short return path; exact pointer mapping still pending.
- Type153: effective stat value — Strongly Supported by mission descriptions and paired condition rows; exact Client formula and StatSystem inclusion rules pending. Server has an attribute foundation but needs a matching validator.
- Type155: title count — Resource meaning confirmed; authoritative Server ownership source not found.
- The earlier Emblem classification is withdrawn for Type152/153. Do not map Type155 to Emblem until its title ownership dataflow is proven.

### 19.6 Verification boundary

- Static Client evaluator report, R188607 resource crosswalk, and AgentServer stat source inspection.
- No production C#, opcode, SQL, migration, or config change.
- No DB execution, Release build, runtime, packet capture, or Live Client verification.
