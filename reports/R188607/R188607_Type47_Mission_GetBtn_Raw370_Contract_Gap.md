# R188607 Type47 Mission GetBtn / AllGetBtn — raw370 contract and Server gap

- Date: 2026-12-22
- Client: R188607, SHA-256 `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`
- Server branch: `work/r187237-room-inner-opcode-compat`
- Research role: R188607 Client resources only; no legacy DB is treated as authoritative.

## Executive result

The Type47 child Mission page has a third, separate request path: the per-row `GetBtn` and `AllGetBtn` actions emit **outer raw opcode 370**, with a two-Int32 application body `[9, missionRowKey]`. This is not raw2184 PointGathering command0, not raw2184 RewardBtn command5, and not the separate raw1651 MissionGiveRewardStep / Collection Helper path.

The opcode table has a candidate mapping raw370 → logical733, which dispatches to the existing `Mission.Handle_MissionGiveReward`. That existing Server handler is not yet proven safe/complete for the Type47 row action: regular Mission hydration explicitly excludes MissionKind 9, while the handler later indexes the regular in-memory mission dictionary for every non-daily kind. The Client page's prior row-add / hydration path has not yet been proven. No production mapping approval or behavior change is made in this pass.

## 1. Client row GetBtn callback and wire body

### Row callback at `0x14020FC10`

- The callback returns without sending when its row/action object argument is null.
- It reads `Int32 [rowObject + 0x08]` as the row key.
- It builds exactly two Int32 values:
  1. constant `9`;
  2. the row key from `[rowObject + 0x08]`.
- It proceeds only when the row key is positive.
- It submits the 8-byte body through Client generic packet sender `0x1407015D0`.

The Mission page setup code at `0x14020EA23` stores `0x14020FC10` as a child-action callback in a descriptor whose child control name comes from the `GetBtn` resource string at VA `0x141CD0B44`. This links the callback to the row-level Get button setup. The wire action is row-specific; it is not an aggregate claim packet.

### AllGetBtn action at `0x14021205C`

- The Type47 Mission page dispatcher compares the action name with the Client string `AllGetBtn` at VA `0x141CE5450` and checks the expected 9-character name.
- When selected, it sets page object byte `+0x19C = 1`, invokes its page-level virtual method, then iterates ten row subobjects from original page offsets `+0x40` through `+0xD0), stride `0x10`.
- Each row is passed to helper `0x14020FAB0`; the helper performs its own eligibility check and sends an independent request only for an eligible row.
- The helper reads row key `[row + 0x08]`, searches a Client manager tree rooted at the object returned by `0x141722140` (tree pointer at manager `+0x20)), and compares the key against node `+0x20`.
- For a found entry it reads the state at node `+0x30`; it emits the same `[9, rowKey]` request only when that state equals `2`.

Thus AllGetBtn loops through ten page rows and filters by the Client-side state value 2; it is not one server-side “claim all” command. The meaning of that state value is not assigned a semantic name here.

## 2. Generic sender establishes the actual outer opcode

At generic sender `0x1407015D0`, the Client:
- writes UInt16 `0x0172` at the packet opcode position (instruction at `0x140701898`), which is decimal raw opcode **370**;
- appends the 8-byte caller payload;
- submits the resulting packet through `0x1406E8F90`.

The resulting Client request is therefore:

| Field | Type | Value/source |
|---|---|---|
| Outer opcode | UInt16 | raw 370 (`0x0172`) |
| Argument 0 | Int32 | constant 9 |
| Argument 1 | Int32 | row key from Client row object +0x08 |
| Application body | 8 bytes | two Int32s; frame also has sequence byte |

This call path is independent of the raw2184 nested-protocol sender.

## 3. Keep three Type47 Mission request families separate

| UI action | Request | Payload | Evidence status |
|---|---|---|---|
| Mission page initialization | raw2184 / nested command0 | Int32 arg0=0 | Proven initializer request; matching nested command1 response parser shape traced, data semantics remain open |
| Reward dialog `RewardBtn` | raw2184 / nested command5 | Int32 PGNum, Int32 integer property `rewardPoint` | Proven sender args; command5 ACK pairing remains unproven |
| Mission row `GetBtn` / `AllGetBtn` | outer raw370 | Int32 9, Int32 row key | Proven row callback and generic sender wire opcode |

Do not alias any of these to:
- raw1651 `MISSION_GIVE_REWARD_STEP_REQ` / raw836 ACK / raw1851 failed ACK (separate step-reward family);
- outer raw2168 Stock Exchange;
- outer raw2170 TR Auction;
- legacy PointGathering compact counter ACK;
- raw2184 nested command9 (different namespace/action).

## 4. R188607 opcode table and runtime translation gate

Current R188607 Client inventory records:
- raw66 — `eServer_MISSION_GIVE_REWARD_FAILED_ACK`;
- raw370 — `eServer_MISSION_GIVE_REWARD_REQ`;
- raw629 — `eServer_MISSION_GIVE_REWARD_ACK`;
- raw836 / raw1651 / raw1851 — separate `MISSION_GIVE_REWARD_STEP` request/ACK/failure family.

Current Server profile table contains:
- `new Entry("eServer_MISSION_GIVE_REWARD_REQ", 370, 733)`;
- `new Entry("eServer_MISSION_GIVE_REWARD_ACK", 629, 840)`.

The current logical enums and dispatch are:
- logical733 `eServer_MISSION_GIVE_REWARD_REQ` → `Mission.Handle_MissionGiveReward`;
- logical840 `eServer_MISSION_GIVE_REWARD_ACK` serializer opcode;
- no logical failed-ACK enum or R188607 profile-table row was found for the Client inventory's raw66 `MISSION_GIVE_REWARD_FAILED_ACK`.

**Important runtime gate:** the production `R188607OpcodeTable.ApprovedRxEntries` / `ApprovedTxEntries` still contain only the separately approved FarmCraft alias (raw2158/logical2166). The raw370 and raw629 table rows are not explicitly approved in those lists. `ProtocolProfile.Create(..., broadSystemMappings:false)` uses the explicit manifest; `broadSystemMappings:true` uses the broad test map built from the full profile table. The broad path must not be confused with an individually reviewed production approval. This report does not add raw370 or raw629 to the production allowlist.

## 5. Existing Server handler is a conditional contract gap

### Dispatch and request decode

When logical733 reaches the current dispatch, `ClientConnection` calls `Mission.Handle_MissionGiveReward`. The handler reads exactly two Int32s:
- `num` = mission kind;
- `missionNum` = mission row number.

For the Client raw370 row request these bytes are `[9, rowKey]`, so the current handler interprets the first value as missionKind 9 and the second as missionNum.

### Reward procedure and response gate

The existing handler calls `usp_mission_GiveRewardEx` through `mission_GiveRewardEx` with:
- `userNum`;
- `missionKind`;
- `missionNum`;
- `pLucky` from the account's Luck;
- `challengeState=5`;
- `strengthenItemNum=-1`.

The C# reader expects two result sets: the first returns `MissionNum` values; the second returns `rewardType`, `rewardID`, `amount` and `playTime`. The handler only sends `MissionGiveReward_ACK` when both the mission list and reward list are non-empty. An empty/missing result currently returns without a reply. The actual stored procedure body is not present in the evidence used for this pass, and no live DB definition was inspected.

### Kind-9 hydration / in-memory lookup risk

- The standard `mission_GetMissionUserInfo` loader puts `kind==3` rows in DailyMission; it puts other rows in `User.Mission.MissionInfo` only when `kind != 9`. It therefore explicitly excludes MissionKind 9 from that ordinary in-memory dictionary hydration.
- The existing optional-mission info request uses `usp_optionalMission_GetUserInfo` and returns only `missionNum, completeCount` through `UserOptionalMissionInfo_ACK`; it does not populate `User.Mission.MissionInfo` in that method.
- There is a separate `usp_optionalMission_addUserMission` helper in `MissionHolder` with `missionKind=9`, but a Type47 Mission-page caller of this helper has not been established.
- The generic `MISSION_USER_MISSION_ADD_REQ` route can load a mission via `mission_AddUserMissionList`; that function adds the returned mission into `User.Mission.MissionInfo` even when kind 9. However, no Type47 Mission-page call path to that add request has been proven yet.
- After the reward procedure returns, the existing reward handler updates `currentAccount.Mission.MissionInfo[item]` for every `num != 3` mission. If the procedure returns a kind-9 mission row that was not hydrated into that dictionary, the indexer can fail. Whether the stored procedure could mutate/grant before that point is unknown; this is a conditional ordering risk, not a confirmed live exploit or observed failure.

### Existing Server serializer

`MissionGiveReward_ACK` currently writes:
- count of returned mission rows, each with `kind:Int32, missionNum:Int32`;
- reward count;
- five Int32 values per reward entry: `type, id, count, int.MaxValue, 0` (20 bytes per item).

That is the current Server serializer shape. Its exact agreement with the R188607 Client raw629 parser has not yet been re-established in this pass. Do not call it proven solely from the nearby Client request trace.

## 6. Implementation decision for this increment

No production handler, opcode allowlist, serializer, database call or schema was changed.

Do not promote raw370→logical733 or logical840→raw629 into the explicit R188607 production allowlist until all of these are established:
1. Whether the Mission page first triggers a kind-9 add/load path before the row GetBtn is enabled.
2. How the server hydrates all relevant kind-9 records and whether the reward handler's in-memory dictionary lookup is safe.
3. The authoritative R188607 stored-procedure/data contract for mission eligibility, claim-once behavior, returned mission rows and rewards.
4. The raw66 failure ACK trigger/body and the exact raw629 success ACK parser/body.
5. A source-backed transaction/duplicate-claim boundary.

No 2021 database object or speculative SQL was introduced.

## 7. Verification boundary

- **Confirmed by uploaded Client static disassembly:** row callback body, GetBtn setup callback pointer, AllGetBtn iteration, per-row state/key lookup, raw370 generic sender opcode.
- **Confirmed by Research Client opcode inventory:** raw66/raw370/raw629 and separate raw1651/raw836/raw1851 names.
- **Confirmed by Server source readback:** candidate profile entries, explicit allowlist boundary, request dispatch, mission handler/procedure parameters and result-set consumption, kind-9 hydration exclusion, existing ACK serializer.
- **Not performed:** live DB/stored-procedure inspection, packet capture, raw629/raw66 Client parser analysis, R188607 live Client/Server run, Release build, test execution or GitHub Actions run.


## 8. Client Mission reward callback endpoints — parser still not identified

A second targeted disassembly pass resolved the Client-side success/failure callback endpoints used by the Mission reward message dispatcher:

- Success endpoint 0x141726890 logs through the Client message label CMissionMsgDispatcher::onRecvMissionGiveRewardOK at 0x141F64A18.
  - It receives a vector whose iteration stride is 8 bytes.
  - It extracts the upper DWORD of each 8-byte entry as a lookup key, searches the dispatcher's ordered tree rooted at object +0x28 (node key at +0x1C), and performs a keyed update when an entry exists.
  - If the optional callback object at dispatcher +0x20 is set, it forwards the vector and companion argument to callback method 0x141736190.
- Failure endpoint 0x1417269F0 logs two DWORD values through CMissionMsgDispatcher::onRecvMissionGiveRewardFailed[%d][%d] at 0x141F64A50.
  - It uses the second DWORD as the ordered-tree lookup key under dispatcher +0x28; if found, it updates that keyed entry.
  - It constructs a failure notification and forwards the two-field payload to the optional callback object at dispatcher +0x20 (method 0x141734C20).
- Adapter wrappers 0x1415EB790 and 0x1415EBFF0 respectively call those success and failure endpoints. The Client script callback name onRecvMissionGiveRewardOK is also present in the dispatcher callback-name lookup path.

This establishes the downstream callback/consumer layer, not the network receive parser. It does not prove that raw629 invokes the success endpoint or raw66 invokes the failure endpoint, and it does not establish the wire record/count/status layout. The incoming parser and its request-to-response registration are still open. Do not derive the ACK body from the callback's in-memory vector.

### Follow-up boundary

- Raw370 request and its [9,rowKey] body are confirmed.
- Success/failure callback endpoints and their high-level in-memory input shapes are now identified.
- Still unresolved: raw629 parser, raw66 parser, exact parser-to-callback edges, status/result meanings, whether an error callback is selected for missing row key, and the exact match to the existing Server MissionGiveReward_ACK serializer.
- No opcode allowlist, Server handler, ACK serializer, SQL procedure or DB schema was changed.

## 9. 2026-12-22 — Fail-closed raw370 guard added before legacy Mission dispatch

The row-level Client request contract remains the statically confirmed outer raw370 body `[Int32 9, Int32 rowKey]`. The Server-side risk was rechecked against the current branch source: when broad R188607 translation maps raw370 to logical733, `ClientConnection` dispatches `Mission.Handle_MissionGiveReward`; that handler calls `mission_GiveRewardEx` and then expects ordinary in-memory `MissionInfo` rows for non-daily kinds. Kind-9 hydration and procedure/transaction semantics remain unestablished.

To prevent this unverified request from entering the generic legacy reward path, `Type47MissionRowClaimR188607Handle` now intercepts only a logged-in R188607 raw370 request whose first Int32 is exactly kind 9. It captures the 8-byte body shape and row key, labels raw629/raw66 only as candidate response IDs, and logs ConnectionId/Session. It returns without ACK, stored procedure, mission-state mutation, item grant or currency mutation. Other raw370 kinds are not captured by this guard and keep their existing path.

No row was added to `ApprovedRxEntries` or `ApprovedTxEntries`; raw370→logical733 and logical840→raw629 remain unchanged candidate table entries. The raw66 failure ACK remains absent from the profile table. This is a safety boundary, not reward-claim implementation.

### Verification added

- The raw370 static acceptance test now checks guard scope, row-key offset, connection correlation, no ACK/DB access, project compile inclusion and interception order before logical733.
- The GitHub manual workflow already includes the raw370 acceptance test. The workflow was not dispatched; no test execution, Windows Release build, live DB check or live R188607 Client test is claimed.

**Current state:** raw370 kind-9 is fail-closed before legacy dispatch; reward ACK/data/DB implementation remains blocked on Client parser correlation and authoritative R188607 transaction evidence.
