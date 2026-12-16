# R188607 Anniversary Receive Reward 1033 — Client/Server Contract Collision Audit

- Target Client: R188607
- Client SHA-256: 9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4
- Branch: work/r187237-room-inner-opcode-compat
- Date: 2026-12-16
- Scope: compare the EventChannel Renewal Daily Mission GetBtn request 1033 and its client ACK family against the current AgentServer RX/TX route.
- Static source/disassembly audit only. No production code, opcode table, SQL, runtime configuration or DB changed. No build or live-client test performed.

## 1. Confirmed R188607 Client request 1033

The Client request builder at VA 0x14070BB30 writes outer request opcode 1033, then two caller-supplied Int32 values and one caller-supplied UInt8, before submitting through the normal send path at 0x1406E8F90.

The concrete EventChannel Renewal Daily Mission GetBtn caller is VA 0x1401A5C09 inside routine 0x1401A5A90. It is gated by the exact UI action string GetBtn. The caller supplies:
- Int32 from component field +0x160, populated from UI property ObjectNum.
- Int32 from component field +0x164, populated from UI property ActionNum.
- UInt8 constant 0xFF.

Therefore the observed application body for this Client path is exactly 9 bytes:
Int32 ObjectNum, Int32 ActionNum, UInt8 0xFF.

The separate ActionItem property is loaded into field +0x168 and is not passed by this GetBtn call. Do not substitute it for either request integer.

## 2. Confirmed current AgentServer RX route and parser mismatch

The R188607 opcode table contains:
- Entry eServer_ANNIVERSARY_RECEIVE_REWARD_REQ: raw 1033 -> logical 1462.
- Opcodes.cs defines eServer_ANNIVERSARY_RECEIVE_REWARD_REQ = 1462.

ClientConnection.HandleReceived resolves the raw wire opcode through Profile.Rx.Resolve before its logical switch. The logical 1462 case calls Anniversary.Handle_ReceiveReward.

The current handler reads only:
- Int32 num
- UInt8 grade

It then calls usp_anniversaryReceiveReward(userNum, num, grade). For the observed R188607 Daily Mission GetBtn body, those reads consume the first Int32 ObjectNum and the low byte of the second Int32 ActionNum as grade. The remaining three bytes of ActionNum and the trailing 0xFF are not parsed by this handler.

This is a concrete body-contract mismatch between the R188607 Client callsite and the current legacy Anniversary handler. The stored-procedure call is also based on the old anniversary reward model; no evidence currently proves that it represents the Renewal Daily Mission ObjectNum/ActionNum operation.

## 3. Current AgentServer response is not Client ACK 771

If the legacy stored procedure returns success, Anniversary.Handle_ReceiveReward sends Anniversary_ReceiveReward_ACK. That serializer writes:
- logical eServer_ANNIVERSARY_GET_REWARD_GRADE_LIST_ACK = 1027;
- a zero status byte;
- ObjectNum;
- grade;
- rewardItemNum.

The R188607 TX table maps eServer_ANNIVERSARY_GET_REWARD_GRADE_LIST_ACK from logical 1027 to raw 399.

The R188607 Client opcode manifest separately names raw 771 as eServer_ANNIVERSARY_RECEIVE_REWARD_ACK. The inspected AgentServer Opcodes.cs has no eServer_ANNIVERSARY_RECEIVE_REWARD_ACK enum entry, and the R188607 mapping table has no matching named ACK entry. Thus the existing Server success response is raw 399, not the Client's named ACK 771.

## 4. Client ACK 771 receive evidence and unresolved recipient

The R188607 main CNetClientManager::dispatchPacket has a typed case for raw ACK 771. It calls parser VA 0x14078BB10. The parser reads a leading byte and, on its zero branch, reads fixed fields plus a count and repeated 20-byte records; it then dispatches through CTRNetEventHandler virtual slot 547 (byte offset 0x1118) to wrapper VA 0x1415DE500.

The wrapper fans the status and 20-byte records through several observer/manager interfaces. The Daily Mission component has a real callback at VA 0x1401A5E60 that also consumes 20-byte records and uses the resource callback name IEventChannelRenewalDailyMission::onRecvAnniversaryReceiveRewards. However, the runtime identity of the wrapper's dynamic observer/registry recipient has not yet been resolved. Matching record stride and Anniversary naming are not sufficient to claim ACK 771 definitely invokes 0x1401A5E60.

Evidence status:
- Client GetBtn -> request 1033 with ObjectNum, ActionNum, 0xFF: **Confirmed**.
- Server raw1033 -> logical1462 -> Anniversary.Handle_ReceiveReward: **Confirmed**.
- Existing Server handler reads Int32 + UInt8 only: **Confirmed**.
- Existing Server success serializer sends logical1027 -> raw399: **Confirmed**.
- Client ACK771 parser and 20-byte record path: **Confirmed**.
- ACK771 runtime recipient equals Daily Mission callback 0x1401A5E60: **Unknown / not proven**.
- Business meaning of ACK771 record fields and complete success/failure body contract: **Unknown**.

## 5. Nearby names that must remain separate

- Generic UserPoint read: R188607 raw1127 eServer_USERPOINT_VER2_REQ -> logical1924, handled by LobbyHandle.Handle_GetUserPoint; response logical1010 maps to raw364. It reads usp_requestUserPoint. This is not EventChannel Get User Point raw1811/ACK1277.
- Stock Exchange UserPointReceive: outer raw2168, nested request command20 / ACK command21. It has a separately traced UI and callback path. It is not EventChannel raw1811/1277.
- Season Channel schedule: raw2116 eServer_SEASON_CHANNEL_SCHEDULE_REQ -> logical2124, routed to CompetitionEventHandle.Handle_SEASON_CHANNEL_SCHEDULE_REQ and SEASON_CHANNEL_SCHEDULE_ACK logical2125. This is not Schedule Reward raw799/1579 with ACK1007/927.
- Existing raw identity collisions also include raw799 -> legacy GET_AVATAR_ITEM_LIST_REQ and raw1811 -> legacy CHANNEL_INFO_REQ; raw1227 collides with TALESKNIGHT_ADVENTURE_RESULT_ACK. These must be intercepted by raw value only after their Client body and intended response contracts are proven. Preserve existing unrelated legacy mappings.

## 6. Implementation decision / next evidence

Do not route R188607 Daily Mission GetBtn request 1033 through the current legacy Anniversary.Handle_ReceiveReward parser. Do not merely change its read width or swap the ACK opcode: the correct transaction semantics, ACK771 field layout, runtime callback recipient, and DB grant/idempotency contract are not yet fully established.

Next:
1. Resolve the dynamic observer target reached by ACK771 wrapper 0x1415DE500 and prove or reject the link to Daily Mission callback 0x1401A5E60.
2. Decode the complete ACK771 zero/nonzero branches and map fields to the callback's consumed data without assigning semantics prematurely.
3. Identify the correct DB state/reward source for ObjectNum + ActionNum and inspect transaction/idempotency behavior before writing a new procedure or handler.
4. Keep the old Anniversary handler/procedures unchanged as read-only legacy reference until a verified R188607-specific replacement is justified.

No production handler, mapping, SQL/schema/migration, runtime configuration or DB was changed. No build or live-client verification was performed.


## 7. ACK771 dynamic observer slot — competing interface registrations found

A deeper pass over the exact Client disassembly narrowed the unresolved ACK771 recipient to a shared runtime interface slot, but did not identify which interface is active at ACK time.

- ACK771 wrapper 0x1415DE500 calls manager accessor 0x14018DF50, loads the pointer stored at manager+0x10, then invokes that object's virtual slot +0x18.
- The EventChannel Renewal Daily Mission constructor path at 0x1401A43E0 installs its three vtable address points, then callsite 0x1401A4631 stores this+0x08 into manager+0x10. Its cleanup path at 0x1401A49A7 clears manager+0x10.
- A separate CProcessBottomInterface-backed path also writes the same manager+0x10 slot: around 0x14018F038 it stores rdi+0x20 after calling the same accessor. The corresponding RTTI-backed CProcessBottomInterface vtable address point is VA 0x141CDBF10 (file offset 0x1CDB310), whose +0x18 slot points to 0x14018F4F0.
- The Daily Mission interface address point 0x141CDC8E0 has its +0x18 slot at 0x1401A5E60, the callback whose body consumes 20-byte records and calls the resource callback IEventChannelRenewalDailyMission::onRecvAnniversaryReceiveRewards.
- Thus the wrapper's +0x18 virtual call is structurally compatible with more than one runtime interface target. The shared manager slot is dynamically written/cleared; static code proves the Daily Mission registration path exists, but not that it remains the active value when ACK771 arrives. The competing CProcessBottomInterface registration demonstrates why a global/static pointer guess is unsafe.

Updated evidence boundary:
- **Confirmed:** wrapper uses manager+0x10 and virtual slot +0x18.
- **Confirmed:** Daily Mission registration and cleanup writes to manager+0x10; its interface slot +0x18 is 0x1401A5E60.
- **Confirmed:** a separate CProcessBottomInterface-backed path writes the same manager+0x10 slot; its vtable slot +0x18 is 0x14018F4F0.
- **Unknown:** runtime ordering/lifetime at the moment ACK771 is received, and therefore the actual target selected by the wrapper.
- **Not proven:** ACK771 always reaches Daily Mission callback 0x1401A5E60.

This narrows the problem to runtime registration/lifetime or a concrete call-path condition, not merely an absent static xref. A live trace or stronger construction/ownership chain is still required. Do not patch the handler based on the candidate pointer alone.

## 8. Legacy Server Anniversary paths — ObjectAction is not a safe substitute

A direct source inspection of the active branch separates the legacy Anniversary server operations:

- Anniversary.Handle_ObjectAction reads three Int32 fields (12 bytes): object number, action number and count. It checks the loaded EssenAnniversaryEvent relationships, then invokes usp_anniversaryAction with user number, user luck, anniversary number, object number, action number and count. Positive results can emit three distinct response families: AddObjectValue ACK, IntegratedRewardGiveReward ACK, and ObjectAction ACK.
- AnniversaryHolder.LoadAnniversaryInfo reads action definitions from EssenAnniversaryAction(fdActionNum, fdActionType, fdActionValue) and event definitions from EssenAnniversaryEvent(fdAnniversaryNum, fdObjectNum, fdActionNum, fdConditionNum, fdReactionNum).
- The R188607 raw1033 mapping resolves to logical1462 ReceiveReward, and the active ClientConnection.HandleReceived switch dispatches that logical opcode to Anniversary.Handle_ReceiveReward, not Handle_ObjectAction.
- Handle_ReceiveReward reads only Int32 + UInt8 and invokes usp_anniversaryReceiveReward(userNum, anniversaryNum, grade). Its existing ACK serializer writes logical1027 (eServer_ANNIVERSARY_GET_REWARD_GRADE_LIST_ACK), not the Client's named raw ACK771.

This confirms the existing raw1033 collision is not fixed by redirecting it to the old ObjectAction routine. The ObjectAction contract is 12 bytes and carries a third Int32 count, with a different stored procedure and multi-ACK side effects; R188607 GetBtn's observed body is 9 bytes (ObjectNum, ActionNum, 0xFF).

### Database evidence still missing

The recursively inspected branch tree contains no checked-in SQL/schema file defining usp_anniversaryAction, usp_anniversaryReceiveReward, EssenAnniversaryAction or EssenAnniversaryEvent. Therefore their transaction boundaries, row locks, unique constraints, reward inventory mutations and duplicate-claim protections are not established. C# call parameter names and table column names are not a substitute for procedure definitions or live schema inspection.

### Updated implementation guardrail

Do not repurpose Handle_ObjectAction, change the old Anniversary parser, or write a new SQL procedure from the current evidence. First obtain authoritative SQL definitions/schema (or a sanitized schema/procedure export) and finish the ACK771 callback/field contract. Preserve the legacy handlers and stored procedures unchanged as reference.

## 9. Additional confirmed TX mismatch: legacy ACK logical 1027 does not become Client raw 771

The R188607 generated opcode table and egress path were inspected:

- The R188607 Client opcode inventory identifies raw771 as eServer_ANNIVERSARY_RECEIVE_REWARD_ACK.
- The existing Server Anniversary_ReceiveReward_ACK serializer writes logical1027 (eServer_ANNIVERSARY_GET_REWARD_GRADE_LIST_ACK).
- The generated R188607 name-intersection table currently pairs raw399 with logical1027. It does not contain an Anniversary logical1027 -> raw771 TX mapping.
- ApprovedTxEntries in R188607OpcodeTable is empty. In broad mapping mode, the generated inverse mapping sends logical1027 as raw399; in conservative mode, the opcode remains logical1027. ClientConnection.SendAsync(NetPacket) applies the selected TX resolver once before framing/encryption.
- Thus the current legacy ReceiveReward response cannot emit the Client's raw771 ACK identity through either of these current mapping modes.

This is an independently confirmed egress mismatch. It must not be fixed by adding a mapping alone: ACK771's Client parser reads a status-led variable/repeated record structure and dispatches through a listener/observer fan-out, while the legacy Server serializer body is status byte + Int32 object number + UInt8 grade + Int32 rewardItemNum. Their field-level compatibility and actual Daily Mission observer target remain unproven.

The legacy and current Anniversary.cs / AnniversaryHolder.cs files are byte-identical to the read-only TRTH_SERVER_2021 source versions checked for comparison. The current Anniversary_ReceiveReward_ACK serializer differs from the 2021 original only by omitting the trailing last byte; the current outer framing/encryption path appends its own framing marker, so this difference is not treated as proof of the R188607 ACK incompatibility. The opcode identity and body layout remain the actual blockers.

No production code, opcode mapping, SQL, database or runtime configuration was changed. No build or live-client test was run.



## 10. ACK771 success-branch wire width is incompatible with the legacy ACK body

A focused re-disassembly of Client parser VA 0x14078BB10 establishes the read order on its leading-status-zero branch:

1. Read one leading UInt8 status.
2. When status is zero, read DWORD A (4 bytes), DWORD B (4 bytes), and one UInt8 field.
3. Read a DWORD repeat count N.
4. Read N repeated DWORD values (4 bytes each). Each value is normalized into a 20-byte in-memory record: DWORD 100, the repeated value, DWORD 1, and QWORD 0x7FFFFFFF.
5. Read one additional DWORD after the repeated list. If it equals 4, the parser copies an extended block from its listener/context object (source offsets beginning at +0x5440) and passes that state through helper 0x1406B1BE0; this branch does not read another variable-length packet block at that point.
6. Dispatch the status and vector-like range through listener virtual slot +0x1118 (slot 547).

For N=0, the zero-status branch still consumes at least 18 bytes including the leading status: 1 + 4 + 4 + 1 + 4 + 4. The legacy Server Anniversary_ReceiveReward_ACK body is only 10 bytes total: status byte + Int32 object number + UInt8 grade + Int32 reward item number. It cannot satisfy the Client parser's minimum zero-status read sequence. The two 32-bit fields, one-byte field, count, and post-list DWORD have not been semantically identified; do not relabel them as object/action/reward fields without further evidence.

On a nonzero leading status, the parser skips the zero-status payload reads and dispatches an empty repeated-record range with that status. This is a distinct parse path; the business meaning of each status remains unknown.

Updated evidence boundary:
- **Confirmed:** zero-status read widths/order and 20-byte normalized record construction at 0x14078BB10.
- **Confirmed:** minimum zero-status parse consumption is 18 bytes when N=0.
- **Confirmed:** legacy Server ACK serializer emits 10 bytes total (status + 4 + 1 + 4).
- **Confirmed:** the legacy ACK body is structurally too short for Client ACK771's zero-status branch, independently of the already-confirmed opcode mismatch.
- **Unknown:** semantic identity of parser fields, whether the trailing DWORD's value 4 is a particular mode/selector, and the runtime observer selected by wrapper 0x1415DE500.

No production code, opcode mapping, SQL/schema/migration, runtime configuration or DB was changed. No build or live-client test was performed.

## 11. Read-only legacy SQL dump comparison: procedure behavior is now visible, but is not a current R188607 schema

A read-only comparison source was located in Vaelith7K/TRTH_SERVER_2021, main/database/tr_game_db.sql. Its Navicat header identifies MySQL 10.4.24 and dump date 2022-03-07. This file is outside the active R188607 branch and is treated only as historical reference, not as the current database contract.

### Legacy Anniversary schema

The 2022 dump defines these structures and keys:

- EssenAnniversary: primary key fdAnniversaryNum; title, default value and using flag.
- EssenAnniversaryAction: primary key fdActionNum; action type/value.
- EssenAnniversaryEvent: primary key fdEventNum; anniversary/action/condition/reaction/object fields.
- EssenAnniversaryReaction: primary key fdReactionNum; reaction type/value.
- EssenAnniversaryReward: composite primary key (fdAnniversaryNum, fdGrade); threshold value and reward item.
- GameDataAnniversary: primary key fdAnniversaryNum; global fdValue.
- UserAnniversaryInfo: composite primary key (fdUserNum, fdObjectNum).
- UserAnniversaryReceivedReward: composite primary key (fdUserNum, fdAnniversaryNum, fdGrade), providing a DB-level uniqueness constraint for a user's claimed grade.

### Legacy ObjectAction procedure

usp_anniversaryAction accepts userNum, lucky, anniversaryNum, objectNum, actionNum and icount. It starts a transaction, looks up action metadata, optionally consumes item/TR through usp_subtractByType, iterates reactions selected from EssenAnniversaryEvent by anniversaryNum/actionNum, and handles add/subtract/global value updates or reward-group calls. It commits and returns separate add/subtract/reward result sets. This belongs to the legacy ObjectAction route; it does not make the R188607 9-byte raw1033 GetBtn body compatible with the old 12-byte three-Int32 Handle_ObjectAction parser.

### Legacy ReceiveReward procedure: important non-atomic behavior

usp_anniversaryReceiveReward accepts userNum, anniversaryNum and grade. It:
1. Selects rewardItemNum from EssenAnniversaryReward joined to GameDataAnniversary when the configured threshold fdValue is met.
2. Returns without a result row when no eligible reward exists.
3. Checks UserAnniversaryReceivedReward for an existing (user, anniversary, grade) claim.
4. If absent, inserts the claim row, then calls usp_giveItemByDescNum(userNum, rewardItemNum, 0, 1, @ret).
5. Selects rewardItemNum as the result after the call.

The procedure itself contains no START TRANSACTION / COMMIT / ROLLBACK around the claim-row insert and inventory grant, and it does not inspect @ret after usp_giveItemByDescNum. The composite primary key prevents duplicate claim rows, but the claim marker and item grant are not proven atomic. In the inspected helper, the ordinary item path delegates to usp_giveItemByUserNum, which has its own transaction; other item categories use separate direct update/insert paths. Therefore the old procedure does not establish an atomic claim+grant guarantee.

The old C# Anniversary.anniversaryReceiveReward helper treats the presence of the returned rewardItemNum row as success, and Handle_ReceiveReward then sends Anniversary_ReceiveReward_ACK. Since the SQL procedure selects rewardItemNum after the helper call without checking @ret, a non-throwing item-grant failure can still be reported to C# as a successful claim. This is a historical implementation risk, not a behavior to reproduce.

### Request incompatibility remains

The old C# Handle_ReceiveReward reads Int32 anniversaryNum + UInt8 grade (5 application bytes). R188607 raw1033 GetBtn sends Int32 ObjectNum + Int32 ActionNum + UInt8 0xFF (9 bytes). The old Handle_ObjectAction instead reads three Int32 values (12 bytes). Neither legacy receive path is a direct byte-compatible implementation for the R188607 request. Do not route raw1033 to ObjectAction or reuse the old ReceiveReward procedure by renaming parameters.

No SQL or C# from TRTH_SERVER_2021 was copied or modified. No active R188607 production code, mapping, DB, or runtime configuration was changed.
