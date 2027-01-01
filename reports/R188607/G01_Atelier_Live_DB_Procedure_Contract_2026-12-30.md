# G01 — R188607 Atelier live Competition Event DB contract

- Captured: 2026-12-30 (Asia/Bangkok)
- Live database supplied by user: tr_game_db / MariaDB 10.4.28
- Client target: R188607, Type47 Atelier
- Type47 constructor: active event key candidate 34; PartyType gate accepts 148/149; HarvestType 386
- Server branch: work/r187237-room-inner-opcode-compat

## 1. Core finding: PartyJoin is server-assigned

The supplied live `usp_competitionEvent_partyJoin(userNum,eventType)` checks whether the user already has a PartyType that belongs to the requested EventType through `EssenCompetitionEventInfo` (excluding PartyType 7). It then:

1. Starts a transaction.
2. Selects the least-populated main PartyType from `GameDataCompetitionEventInfo` where `fdEventType=eventType`, ordered by `fdMemberCount ASC`.
3. Selects the least-populated eligible SubPartyType from `GameDataCompetitionEventSubParty` constrained by `EssenCompetitionEventSubParty` for the selected main PartyType.
4. Calls `usp_competitionEvent_partyJoin_AfterProcess(userNum,joinPartyType,subPartyType,0)`.
5. Returns the Join reward result set first, then a second result set containing `joinPartyType, SubPartyType` (NULL normalized to zero).

This proves that the live PartyJoin procedure allocates PartyType on the Server. It does not expect a PartyType value from the Client. The separately traced Type47 TeamJoin `RandomJoin` request is wire 207 `QUICK_JOIN_REQ`; it is not the PartyJoin wire 220 schema.

## 2. Routine signatures and C# result-set contract

The supplied live metadata reports:

| Routine | Inputs |
|---|---|
| `usp_competitionEvent_partyJoin` | `userNum INT, eventType SMALLINT` |
| `usp_competitionEvent_partyJoin_AfterProcess` | `userNum INT, joinPartyType SMALLINT, subPartyType SMALLINT, diffPercent INT` |
| `usp_competitionEvent_partyUserInfo` | `userNum INT` |
| `usp_competitionEvent_partyInfo` | none |
| `usp_competitionEvent_addPoint` | `userNum INT, point BIGINT` |
| `usp_competitionEvent_pointReward` | `userNum INT, eventType SMALLINT, rewardLevel SMALLINT, useSeasonPass INT` |

AfterProcess creates a six-column temporary reward table internally, but its final SELECT exposes only `rewardType, rewardItem, rewardCount`. The outer PartyJoin procedure then returns `joinPartyType, SubPartyType`. This matches the existing Server caller's first resultset / `NextResult()` / second resultset flow and the structurally verified PartyJoinOK ACK. The PartyJoinOK serializer is not the missing-data fault.

## 3. Main-party and SubParty rules

### Main-party selection

The selected main party is the row with minimum `GameDataCompetitionEventInfo.fdMemberCount` for the active EventType. There is no secondary ORDER BY key, so when both rows have the same count the initial selection side is not deterministic from this SQL alone.

AfterProcess reads `fdMemberCountLimitExp` from the selected Essen definition. It increments main and subparty member counters only when this limit is zero or the user's EXP meets the limit. Below a positive limit, it still persists the user party row and continues reward processing but skips the member-count increments. A guessed positive threshold can therefore stop the balancing counters from advancing.

### Optional SubParty

The live `UserCompetitionEventPartyInfo.fdSubPartyType` is nullable, and the outer PartyJoin ACK normalizes a missing SubParty to zero. The supplied SubParty map contains only:

| MainPartyType | SubPartyType values |
|---:|---|
| 61 | 63, 64, 65 |
| 62 | 66, 67, 68 |
| 127 | 130 |
| 128 | 132 |
| 140 | 141, 142 |

No mapping for 148 or 149 was supplied. Do not infer a SubParty number by incrementing or copying old event mappings. With no eligible map, the live procedure can return SubPartyType 0.

## 4. Live table contract and missing rows

The user supplied schema shows:

- `EssenCompetitionEventInfo` includes the main-party definition, name, reward-group IDs, point/member-count fields, EXP threshold, group mode, point reset/daily limit, underdog and win/draw/season-pass flags.
- `GameDataCompetitionEventInfo` contains `fdEventType, fdPartyType, fdPoint, fdMemberCount, fdHighLevelMemberCount`.
- `UserCompetitionEventPartyInfo` contains eight columns: user, PartyType, point/accPoint, join date, reward levels, SubPartyType. It has **no fdEventType column**.
- `EssenCompetitionEventSubParty` and `GameDataCompetitionEventSubParty` are the definition/counter pair for optional SubParty.

The EventType-34 target lookup found the expected columns but no rows in the legacy DB. **That absence is expected compatibility work, not evidence that the new Client's value 34 is invalid.** The SHA-verified 2025 Atelier Type47 constructor writes EventType 34 and its Gate accepts PartyType 148/149; the Server must be extended to support that Client contract.

The generic PartyJoin procedure requires both:
1. New EventType-34 definitions for the Client's PartyTypes 148 and 149 in EssenCompetitionEventInfo.
2. Matching EventType-34 runtime rows for both parties in GameDataCompetitionEventInfo.

A row only in one of these two tables is insufficient. The required extension is therefore clear, but a safe data migration still needs the exact configured name, main-party reward policy, group mode, point policy and member-count EXP threshold. Those must be sourced rather than copied from a different event or guessed. Missing legacy rows are the reason to build this support, not a reason to reject EventType 34.

The user also supplied the PartyType/counter pairs `107→0,108→0,111→0,115→10,119→0,123→0,127→0,128→0,136→0,140→1`. The exact query header was not included, so these pairs are recorded as untyped source output and are not treated as the main GameDataCompetitionEventInfo rows.

## 5. Other stored procedures that affect the implementation

### `usp_competitionEvent_partyInfo`

Reads the active `useCompetitionEvent`; when its percentage-reset timer expires it recomputes team user percentages from active EventType GameData member counts and upserts GameDataCompetitionEventPartyUserCount. It finally returns partyType, point and userDiffPercent from the active EventType's GameData rows. Missing EventType-34 GameData rows therefore also means there are no current PartyInfo team rows.

### `usp_competitionEvent_partyUserInfo`

Returns all joined event rows for a user: `partyType, point, accPoint, rewardLevel, eventType, SubPartyType, ReceivedSeasonPassRewardLevel`. It joins user party rows to EssenCompetitionEventInfo by PartyType and filters only by UserNum. There is no ORDER BY.

The previous C# consumer ignored row PartyType, accumulated every event row, and overwrote the header SubPartyType with every row. This makes the final header value dependent on unspecified result order and may select a SubPartyType from another event. The R188607 branch now preserves every event row for the Client collection but selects the header SubPartyType only from the row matching both active EventType and active PartyType. Other profiles retain the original all-row overload.

### `usp_competitionEvent_addPoint`

For EventType 34, the supplied procedure's user-point update can increment the user's fdPoint/fdAccPoint. However, the later team-aggregate update block explicitly lists EventTypes 1 and 3–15; it does not include EventType 34. Therefore this routine does not update GameDataCompetitionEventInfo.fdPoint or GameDataCompetitionEventSubParty.fdAccPoint for EventType 34.

The R188607 Research Client resource `script/clientiteminfo/essencompetitionevent_itempoint.txt` (SHA-256 `c09f2a1c6b14c18e4502396b421df2be046a4ef8`) provides a direct Atelier contribution contract for PartyType 148:
- item 132388 → 100 points
- item 132394 → 1,000 points
- item 132400 → 10,000 points
- item 132406 → 50,000 points
All four rows set fdAddSeasonPassPoint=false. This proves the Client-side item/point mapping; it does not yet identify which Server request or DB routine awards these points. The read-only diagnostics now search routine, trigger and event definitions for callers of `usp_competitionEvent_addPoint`, so the aggregate patch can be attached to the actual producer rather than assumed.

### `usp_competitionEvent_pointReward` and Join rewards

PointReward uses `EssenCompetitionEventInfo.fdGroup` to choose between team aggregate point and user's accumulated point, then queries EssenCompetitionPointReward for the requested EventType/PartyType/level/SeasonPass mode. The inspected Client resource `script/essencompetitionpointreward.txt` contains EventType values 1–25 (not 34); `script/essencompetitionevent_joinratioreward.txt` has only EventType 10 rows; and `script/essencompetitioneventwinnerreward.txt` has EventType values 0–19 (not 34). These are real data-coverage gaps in the inspected generic reward resources, but they do not prove that Atelier uses these legacy reward paths. Do not invent `fdGroup`, thresholds, reward levels or season-pass mode, and do not assume a 34 row belongs in every generic reward table until the Type47 UI/Client receive path proves the consumer.

Although EssenCompetitionEventInfo has `fdRewardGroupID_byChoiceJoining`, the supplied AfterProcess does not read it. It uses the main-party reward group, optional SubParty reward group and JoinRatioReward rows. Do not map Scenario `RandomJoinReward=9091` or `SelectJoinReward=9090` into this column without finding its actual consumer.

## 6. R188607 handler correction

The live user-party table has no EventType column. The old C# pre-check selected the latest UserCompetitionEventPartyInfo row by UserNum only, while the stored procedure's own AlreadyJoined predicate checks whether the user's PartyType belongs to the requested EventType. An old event membership could therefore cause R188607 PartyJoin to short-circuit as already joined even though the player has no Atelier membership.

The R188607 path now resolves persisted membership with:
`UserCompetitionEventPartyInfo JOIN EssenCompetitionEventInfo ON fdPartyType WHERE fdUserNum=@u AND fdEventType=@eventType`.
The same captured EventType is passed to the PartyJoin SP and its already-joined exception fallback. Non-R188607 profiles continue to use the legacy resolver.

R188607 Type47 state now uses active-event membership as its only authoritative PartyType source:
- Login hydration clears a login-carried PartyType/SubPartyType if there is no UserCompetitionEventPartyInfo row joined to the configured active EventType. It does not carry a positive value from `usp_login.partyType` across events.
- PartyUserInfo requests always re-resolve the same active-event row; a stale Account.PartyType is cleared when no active membership exists.
- Login replay also revalidates before sending a PartyUserInfo ACK, so it cannot write an old PartyType back to the Client gate.
- The event-scoped resolver treats persisted SubPartyType 0 as authoritative and no longer calls the global PartyType-only EnsureDefaultSubParty fallback.
- All these changes are R188607-only; the non-R188607 legacy lookup and default-SubParty path remain unchanged.
- The PartyUserInfo serializer and collection row layout were not changed.

## 7. Verification boundary

- Updated source: `AgentServer/AgentServer.Packet/CompetitionEventHandle.cs`.
- New source-level acceptance test: `tools/tests/r188607_competition_event_current_scope_acceptance.js`.
- New read-only data check: `database/diagnostics/G01_Atelier_Event34_PartyJoin_Status_ReadOnly.sql`.
- New live procedure report: this file.

No database row, setting, table, Stored Procedure or Client resource was changed. No Release build, Server startup, live DB retest after the C# patch, or live Client test has been performed. The acceptance script is added for the next local test run; it has not been executed here.


## 8. Profile isolation follow-up (2026-12-30)

A post-commit source review caught one compatibility edge: the exception fallback inside the shared PartyJoin helper initially used the new event-scoped resolver for every profile. It now receives an explicit `eventScopedLookup` flag from `Handle_PartyJoin`. R188607 uses the EventType-scoped JOIN; non-R188607 profiles continue using the old latest-user-row query in this exception path as well.

Follow-up source commit: `5ae32d32af8f2c15dae30e470d1a9ee388b4f65b`.

The source-level acceptance script was updated to assert both branches. It has not yet been executed, and no build or runtime validation is claimed.

## 9. Client EventType-34 resource cross-check (2026-12-30)

The user's key compatibility requirement is now recorded as a design constraint: EventType 34 is a value defined by the new Client's 2025 Atelier Type47 feature. The old Server/DB not having EventType 34 rows is expected and is precisely the gap the emulator must bridge. The Client evidence remains the authority: Type47 constructor writes 34 and the Gate accepts PartyType 148/149.

Resource checks against Research branch main:
- `essencompetitionevent_itempoint.txt`: four item contribution rows for PartyType 148 (132388/100, 132394/1000, 132400/10000, 132406/50000), each with fdAddSeasonPassPoint=false.
- `essencompetitionevent_joinratioreward.txt`: only EventType 10 entries in the checked file.
- `essencompetitioneventwinnerreward.txt`: EventTypes 0–19 only; no 34 entry.
- `essencompetitionpointreward.txt`: EventTypes 1–25 only; no 34 entry. Values 34 found in later columns are reward levels, not the EventType discriminator.
- `essencompetitionevent_playlimit.txt`: room-kind entries 247–251; Atelier room kinds in `atelier_roominfo.txt` are 392–402, so do not reuse these play limits by assumption.
- `essencompetitionevent_pointgatheringreward.txt`: rank reward bands 1–10 through 2001–10000000 using groups 2174–2179; this is a separate-looking ranking resource and is not yet proven to be the Type47 CompetitionEvent point-reward path.

These findings separate the positively proven Client contract (EventType 34, parties 148/149, item-point rows) from legacy reward resources that do not contain 34. The latter must be traced to the Type47 page's actual request/ACK consumers before adding any reward rows.

## 10. Latest R188607 state-isolation patch

Source commit `1d96d0bcad9321cede618716e58b25d85bbf11c7` updates `CompetitionEventHandle.cs`: login hydration clears stale login PartyType/SubPartyType for R188607 if active-event membership is absent; PartyUserInfo requests always re-resolve current-event membership; login replay revalidates before sending PartyUserInfo; and event-scoped SubPartyType zero no longer falls through to a global legacy mapping.

The source-level acceptance script was extended to cover these invariants, but it has not been run. No Release build or live Client test is claimed. No database rows, procedures or settings have been changed.

## 11. Client ItemPoint resource load proof (2026-12-30)

Static inspection of the SHA-256 verified Client executable `trgame_unpacked(1).exe` (`9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`) now confirms the ItemPoint file participates in the Client's startup resource loading:
- The path string `script\\ClientItemInfo\\EssenCompetitionEvent_ItemPoint.txt` is referenced by startup resource setup at `0x141907842` (path VA `0x142527af8`).
- The startup resource dispatcher `0x140CE5200` routes this filename to the dedicated parser `0x140CE2E40` at callsite `0x140CE5622`.
- The parser opens the file and iterates lines through the common resource reader; for each accepted row it performs three integer conversions and allocates/inserts a 12-byte record into its resource map (record stores 8 bytes from the first two converted values plus a 4-byte slot populated from the third conversion).
- Research resource blob `c09f2a1c6b14c18e4502396b421df2be046a4ef8` contains four PartyType-148 rows: item 132388→100, 132394→1000, 132400→10000, 132406→50000; the row's fourth field `fdAddSeasonPassPoint` is false for all four.

This proves the rows are loaded into Client runtime data, rather than merely being unused text in the Research repository. It does **not** yet prove which runtime getter consumes the 12-byte record, which outgoing packet causes a point award, or how the fourth boolean affects processing. Those remain explicit proof gaps; do not infer that `eServer_COMPETITION_EVENT_POINT_ADD_USE_ITEM_REQ`, `...CONTRIBUTE_ITEM_LIST_REQ`, or `...ACC_TEAMPOINT_REQ` is the Atelier award route from enum-name strings alone.

Current Client symbol evidence includes those three packet-name strings, along with the older generic PartyInfo/PointReward request names. The server-side `CompetitionEventHandle.cs` currently exposes `Handle_PointReward` and `Handle_TeamPointGathering`, but no dedicated handler named for ContributionItemList or AccTeamPoint. This is a search frontier, not yet proof of an unhandled request: the new Client may route its contribution through another packet family.

Next exact RE targets: find read-side callsites for the resource map populated by `0x140CE2E40`; map the three stored fields back to ItemNum/Point/PartyType; find where `PartyType=148` and the four item IDs are used; then link that callsite to an outgoing packet/Server dispatch before changing `usp_competitionEvent_addPoint` or adding a new handler.

## 12. User correction — Atelier points are personal, not team totals (2026-12-30)

**Authoritative correction from the user:** 2025 Atelier EventType 34 does not divide participants into competing teams/factions. The ItemPoint values are **individual player points**, not team contribution points. Do not model PartyType 148/149 as two teams merely because the Type47 Gate accepts those numeric values; PartyType is an event membership/category discriminator here unless further Client proof establishes a different role.

Consequences for the DB/Server contract:
- The personal `UserCompetitionEventPartyInfo.fdPoint` / `fdAccPoint` path in `usp_competitionEvent_addPoint` is the relevant starting point for Atelier personal score. The missing EventType-34 team aggregate update is **not a defect for this event** and must not be patched as a team-score feature.
- The four ItemPoint rows (PartyType 148; item IDs 132388/132394/132400/132406; 100/1000/10000/50000 points) should be traced to the personal-score request and persisted user row.
- Do not add/seed `GameDataCompetitionEventInfo.fdPoint` or `GameDataCompetitionEventSubParty.fdAccPoint` as Atelier team totals unless later direct Client evidence contradicts the user's clarification.
- The generic `fdGroup`/team-vs-personal behavior in the old PointReward procedure must not be presumed to describe Atelier. Trace the Type47 UI's actual score/reward consumer; personal point thresholds, if any, still require Client resource or code proof.
- PartyType 149 remains a Client Gate-accepted value but its exact purpose/availability is not established by the PartyType-148 ItemPoint rows. Do not call it a second team.

This correction supersedes earlier wording in this report and `.ai` notes that described an Atelier team aggregate, team points, two teams, or a need for another team-point producer. Those statements were an incorrect interpretation of the generic legacy DB procedure, not a Client-backed Atelier requirement.

### 2026-12-30 — ItemPoint map first runtime presence consumer located

- Confirmed loader ownership: 0x140CE5200 calls 0x140CE2E40 at 0x140CE5622 with the same resource object in RCX. Parser stores its map at this+0x160 (R14 is the incoming RCX plus offset 0x160 for the map container).
- In accepted row processing, parser executes three integer conversions (first and second DWORDs, third WORD widened into the 12-byte record at offset +8). It stores the first two converted values together in bytes +0..+7 and the third at +8..+11. The Research CSV header orders those first three numeric columns as fdItemNum,fdPoint,fdPartyType; the final fdAddSeasonPassPoint boolean is not converted/stored by this parser path. This maps the record layout to ItemNum/Point/PartyType by source-column order; the boolean's consumption elsewhere is still unresolved.
- First runtime consumer/presence gate: helper 0x140CE6B60 checks candidate object's [object+0x160] != 0 at 0x140CE6C1D. It then checks the candidate's WORD at +2 against one caller-provided DWORD list and its DWORD at +0x9C against another list; only candidates satisfying both list predicates are appended to the caller's output pointer vector. It does not dereference the ItemPoint map records or read the numeric point field.
- Caller found at 0x14011C646: calls 0x140031CD0 to obtain the object passed in RCX, supplies a separate array at [r14+0x14B0] and two temporary value ranges, then invokes 0x140CE6B60. The caller function builds/filters a pointer list; its domain labels and the semantics of the +2/+0x9C fields are not assigned yet.
- Proof boundary: startup parse + map population + one runtime non-null/presence filter are now proven. No evidence yet that the four ItemNum entries are looked up to obtain their point values, no proven fourth-flag use, no outgoing packet builder from this path, and no Server dispatch linkage. Packet enum-name strings remain insufficient. Do not modify the award handler or usp_competitionEvent_addPoint until the actual point read and packet callsite are found.
- Next: resolve caller 0x14011C050 and the object collection at +0xF8/+0x100 in 0x140CE6B60; search for an actual lookup/dereference of the table records (not merely +0x160 non-null), then follow any item award call to the Client packet builder and R188607 dispatch.


## 13. User-supplied live ItemPoint inventory/debit procedure output (2026-12-30)

Source: uploaded `ผลsql.txt`, the user's executed READ-ONLY diagnostic output for `tr_game_db` (MariaDB 10.4.28). This section supersedes the earlier state that was waiting for the inventory diagnostic.

### Descriptor/ownership

The four descriptor rows are `132388,0,178,69`, `132394,0,178,70`, `132400,0,178,71`, `132406,0,178,72` for columns `fdItemNum,fdCharacter,fdPosition,fdItemKind`. All have `fdCharacter=0`; by the exact branch in `usp_deleteUserItem` this routes to `tblAvatarUser`, not `tblAvatarUserCharacter`.

The diagnostic's union query over both inventory tables found no owned row for any of the four ItemNums. Treat this as a missing test-stock condition, not proof that the ItemPoint feature does not exist. The output confirms InnoDB for both inventory tables and `UserCompetitionEventPartyInfo`/ `EssenCompetitionEventInfo`. The direct and schema-wide trigger result sets and scheduled-event result set had no matches under the diagnostic filters.

### Transaction audit

- `usp_deleteUserItem`: has `START TRANSACTION`, a savepoint, `UPDATE tblAvatarUser SET fdCount = fdCount - Count ... AND fdCount >= Count` for this descriptor class, deletion of zero-count rows and related cleanup, then `COMMIT`.
- `usp_deleteUserItemList`: independently starts a transaction/savepoint, decrements `tblAvatarUser` through the DeleteUserItemTable loop, removes zero-count rows and commits.
- `usp_subtractByType`: for subtract types 100 and 400, calls `usp_deleteUserItem` and propagates its return code.

MariaDB's official transaction reference says `START TRANSACTION` implicitly commits the current transaction if one is active. As a result, none of these three routines is a suitable nested debit helper for a combined debit+score transaction. The new raw1150 operation must own a single transaction and use direct inventory DML for this ordinary consumable (or a separately redesigned helper that does not start/commit its own transaction). Source: [MariaDB START TRANSACTION](https://mariadb.com/docs/server/reference/sql-statements/transactions/start-transaction).

### AddPoint routine cross-check

The same SQL result returns the full `usp_competitionEvent_addPoint` body. For EventType 34 it resolves the active user's party row, bypasses the legacy daily-cap list, and updates the personal row's `fdPoint` and `fdAccPoint` by the supplied `point` amount. Its separate aggregate block does not include EventType 34. No explicit `START TRANSACTION`, `COMMIT`, or nested `CALL` appears in this procedure body, so it can be evaluated as a transaction-neutral candidate inside an outer transaction.

Important failure-path caveat: AddPoint uses `LEAVE main_proc` when the active setting or matching membership is absent; it does not raise an error to force the caller's transaction to roll back. A wrapper must lock/prevalidate the EventType-34 membership first and verify the exact point delta before committing. No actual raw1150 Server call path has been changed.

### Collection-cleanup dependency discovered

The live `usp_deleteUserItem` body also queries `EssenItemCollectionDesc`, updates `UserItemCollection.fdPoint`, deletes matching `UserItemCollectionElements`, and decrements `UserItemCollection.fdReleasedItemCount` when a Collection element was present. The first ItemPoint inventory diagnostic did not query those two Collection tables for the four ItemNums. Therefore a raw1150 direct-DML wrapper must not omit these effects until their applicability is checked.

New focused READ-ONLY follow-up: `database/diagnostics/G01_Atelier_ItemPoint_AtomicDebit_Cleanup_ReadOnly.sql`. It queries the four descriptor rows including `fdType/fdCanStack/fdNotDeleteWhenExpired`, their `EssenItemCollectionDesc` mappings, any matching `UserItemCollectionElements`, and the inventory count/expiry rows after a normal Potion grant. No data is changed.

### Current implementation decision

The best next design is a dedicated, atomic raw1150 procedure/handler for PartyType-148 ItemPoint rows:
- validate active EventType 34, membership, ItemNum→point mapping and current inventory count/expiry;
- lock the matching `tblAvatarUser` and `UserCompetitionEventPartyInfo` rows;
- debit exactly one item directly from `tblAvatarUser`;
- apply the personal score delta (using the transaction-neutral AddPoint body only after guarding its silent no-op path, or direct equivalent DML);
- rollback both changes on any mismatch, and return the raw1303 success fields only after commit.

Do not call the legacy delete wrappers in the outer transaction. Do not implement PartyType149 item rows or any team aggregate from current evidence. Since the diagnostic found no current ownership row for any of the four ItemNums, the next DB validation requires a normal, reversible grant of one Potion to a dedicated test account; no test grant has been performed by this session.


## 15. R188607 raw1303 wire delivery crosswalk

The active Server branch already offers a raw-wire send seam:
- `SendAsync(NetPacket)` applies the profile's outer TX resolver before encryption.
- `SendAsyncRaw(NetPacket)` skips TX resolution by calling `EncryptPacket(payload, false)` but retains the common frame/encryption routine.
- The R188607 ItemPoint raw1303 ACK has no legacy `Opcodes` enum member, R188607 logical alias or approved broad TX entry. It should remain a dedicated raw-wire response, not a synthetic legacy logical opcode.
- The Client's 13-byte body is three Int32 values plus a status byte. Status4 is required to update the Type47 active EventType34 personal point pair; DWORD2 initiates the Client's raw542 one-item inventory refresh. The response must be emitted only after the database transaction has committed.
- `SendAsyncRaw` does not call the usual `ProtocolDump.Tx` hook, so a production handler must log request/result/response explicitly.

No packet serializer or response send was added in this checkpoint. It remains blocked on the transaction/data checks below.


## 16. C# transaction connection boundary

The shared `MySqlCommandHelper` opens a fresh `MySqlConnection` in its constructor and exposes parameter/execute/read methods but no way to attach a caller-owned `MySqlTransaction`. Do not use one or more independent helper instances for a combined raw1150 operation: they cannot share a caller's transaction.

The existing Server code already uses direct `MySqlConnection` and `MySqlCommand` for event-scoped lookups. A future handler may own one direct connection plus `MySqlTransaction`, then set that same transaction on every command and call the verified transaction-neutral `usp_competitionEvent_addPoint` using that connection. The stored procedure must remain free of `START TRANSACTION`/`COMMIT`; the C# wrapper is the sole transaction owner. Any failure to find the locked inventory/membership rows or to observe the exact before/after score deltas must roll back and withhold raw1303 status4.


## 17. Test-stock grant contract — signature verified; no grant needed

The live MariaDB metadata result confirms the full signature of `usp_giveItemByUserNum`:
`IN usernum INT, IN pcharacter INT, IN position INT, IN itemkind INT, IN pGiveCount INT, OUT ret INT`.
The related `usp_giveItemByDescNum` signature is also confirmed as four IN arguments (`usernum, itemDescNum, pcheck, pGiveCount`) plus `OUT ret`. `usp_deleteUserItem` accepts `usernum, itemdescnum, Count, deleteAll` plus `OUT retval`; `usp_competitionEvent_addPoint` accepts `userNum INT, point BIGINT`.

The cleanup diagnostic now found one existing row for ItemNum `132400` in `tblAvatarUser`, with count 1. No grant is needed for this current inventory snapshot. The four descriptors are stackable (`fdCanStack=1`) and report `fdNotDeleteWhenExpired=0`. The previous no-owner condition is superseded by this result. No grant or other database write was performed.

## 18. Live cleanup result and EventType-34 membership blocker

The user's follow-up READ-ONLY SQL output (MariaDB 10.4.28, `tr_game_db`) resolves the cleanup questions:

- `EssenItemCollectionDesc` has no matching rows for ItemNums 132388, 132394, 132400 or 132406.
- `UserItemCollectionElements` has no matching rows for those four ItemNums.
- All five relevant tables are InnoDB: `EssenCompetitionEventInfo`, `EssenItemCollectionDesc`, `UserCompetitionEventPartyInfo`, `UserItemCollection`, and `UserItemCollectionElements`.
- The returned columns show the expected fields for inventory, membership and Collection records. The `tblAvatarUser` index output includes the user/item lookup key; `UserCompetitionEventPartyInfo` has its composite primary key on user and PartyType; `UserItemCollectionElements` has a user index.
- Settings remain `competitionEventOn=true` and `useCompetitionEvent=34`.
- The EventType-34 lookup for PartyTypes 148/149 in `EssenCompetitionEventInfo` returned no rows. The corresponding join to `UserCompetitionEventPartyInfo` also returned no rows.

### Consequence for the raw1150 transaction

The direct inventory debit can reproduce the ordinary `tblAvatarUser` count decrement without omitting any currently applicable Item Collection effect for these four ItemNums: the descriptor mapping and matching Collection elements are absent. The current ItemNum 132400 has one owned item to exercise the debit path once the event membership prerequisite exists.

However, the current AddPoint stored procedure still cannot award points in this database snapshot. Its own lookup resolves the user's PartyType by selecting `UserCompetitionEventPartyInfo` rows whose PartyType belongs to `EssenCompetitionEventInfo` for the active `useCompetitionEvent`. With no EventType-34 PartyType definition and no joined membership row, the procedure takes its normal `LEAVE main_proc` path without raising an error. A caller must not treat a zero-error CALL as proof that a score was added.

### Existing PartyJoin flow is not a seed shortcut

The uploaded live definition of `usp_competitionEvent_partyJoin` shows that it:
1. Checks existing membership against PartyTypes listed in `EssenCompetitionEventInfo` for the requested EventType.
2. Starts its own transaction.
3. Selects `joinPartyType` from `GameDataCompetitionEventInfo` filtered by `fdEventType=eventType`, ordered by member count.
4. Selects an optional subparty using `GameDataCompetitionEventSubParty` and `EssenCompetitionEventSubParty`.
5. Calls `usp_competitionEvent_partyJoin_AfterProcess`, which reads `EssenCompetitionEventInfo` again for reward group and member-count limit and then inserts/updates `UserCompetitionEventPartyInfo`.

Therefore, the legacy Join routine requires more than a UserCompetitionEventPartyInfo row: its event-definition and GameData candidate rows are part of the selection contract. The diagnostic did not query the complete `GameDataCompetitionEventInfo` / subparty seed state, so their EventType-34 state is still **unknown**, not presumed absent. The next diagnostic checks the exact column/index contracts and all relevant 148/149/34 rows before choosing whether to build an R188607-only membership adapter or a compatible event-data seed.

This does not turn PartyTypes 148/149 into teams. The user's correction remains authoritative: Atelier points are individual player points; no team aggregate is required. The only proven ItemPoint resource mapping currently targets PartyType 148. PartyType 149's role remains unresolved.

No database write, test-stock grant, PartyJoin execution, raw1150 persistence change, production ACK, build, test run, AgentServer startup or live Client test was performed.


## 19. Follow-up seed-contract result — all EventType-34 PartyJoin rows absent (2026-12-30)

The user supplied the complete READ-ONLY follow-up result for MariaDB 10.4.28 / tr_game_db:

- EssenCompetitionEventInfo has a primary key on fdPartyType alone; fdEventType is not part of that primary key. Required non-null fields include fdName and fdRewardGroupID. Its other listed fields include personal/group mode fdGroup, initial point/member counts, limits, and reward/reset flags.
- GameDataCompetitionEventInfo has a composite primary key (fdEventType,fdPartyType) plus a non-unique PartyType index. This is the candidate set selected by the legacy PartyJoin procedure.
- EssenCompetitionEventSubParty has a composite primary key (fdMainPartyType,fdSubPartyType); GameDataCompetitionEventSubParty is keyed by fdSubPartyType.
- UserCompetitionEventPartyInfo has a composite primary key (fdUserNum,fdPartyType); it has no fdEventType column. Event scope is recovered through the Essen definition join.
- No rows were returned for EventType 34 / PartyTypes 148 or 149 in EssenCompetitionEventInfo or GameDataCompetitionEventInfo. No SubParty mapping rows were returned for 148/149, and no membership rows were returned for the user who owns ItemNum 132400.
- The user's full EssenCompetitionEventInfo event-type inventory lists legacy EventTypes 0–32 (with gaps) and no 34. Several EventTypes in that inventory have one PartyType (including 7, 19–24, 26–29, 31 and 32). EventType32 → PartyType140 is the highest listed EventType and the closest listed PartyType to 148/149, making it a useful comparison candidate, not the only single-party model nor a specification for Atelier.
- Exact signatures are confirmed: usp_competitionEvent_addPoint(userNum INT, point BIGINT); usp_competitionEvent_partyJoin(userNum INT, eventType SMALLINT); usp_competitionEvent_partyJoin_AfterProcess(userNum INT, joinPartyType SMALLINT, subPartyType SMALLINT, diffPercent INT); usp_competitionEvent_partyUserInfo(userNum INT).
- Active settings remain competitionEventOn=true, useCompetitionEvent=34.

### Design consequence

The legacy PartyJoin procedure chooses the least-populated row from GameDataCompetitionEventInfo for the active EventType, then invokes AfterProcess to read the matching EssenCompetitionEventInfo row and insert UserCompetitionEventPartyInfo. Adding both PartyTypes 148 and 149 as GameData candidates would deliberately distribute members between the two rows; that is not justified for a user-confirmed personal-score event and would also place users into PartyType 149 even though the only proven ItemPoint mappings target 148. Do not seed two candidate rows as a supposed two-team setup.

The evidence presently favors testing a single PartyType-148 candidate as the smallest old-procedure compatibility shape, but it is not yet authorized for DB mutation: required values such as fdName, fdRewardGroupID, fdGroup, and PartyJoin reward behavior must be compared with existing single-candidate definitions, especially EventType31 / PartyType136 and EventType32 / PartyType140, first. Also inspect the raw220 Client request body; raw207 TeamJoin RandomJoin is a separate QuickJoin-to-room packet.

The Client Type47 gate accepts 148 and 149, but the gate interval alone does not require the Server to assign both. PartyType149's exact role remains unresolved. No team score aggregate will be implemented. No DB rows or procedures were changed; no PartyJoin/QuickJoin was executed by this session.

## 20. Room QuickJoin is not Event membership or score aggregation

Static Server source review of AgentServer/AgentServer.Network.Connection/ClientConnection.cs and AgentServer/AgentServer.Packet/GameRoomHandle.cs confirms:

- Raw logical eServer_QUICK_JOIN_REQ and eServer_QUICK_JOIN_EX_REQ dispatch to GameRoomHandle.Handle_RandomEnterRoom.
- That handler reads a RoomKindID, three one-byte fields, a MapNum Int32 and a further Int32. If the loaded RoomKindInfo.Channel is 46 or 47, it calculates Account.PartyType & 1 and uses the parity to select RedTeamCount or BlueTeamCount capacity filtering when a RoomKindPlayerNum entry exists.
- RoomHolder.LoadRoomKindInfo populates RoomKindInfo.Channel from usp_getRoomKindID; RoomKindPlayerNum is populated from EssenCompetitionEvent_PlayerCount where fdUse=1. The live Channel values for Atelier room kinds 392–402 have not been supplied, so the Channel46/47 branch is conditional and not yet proven to run for those kinds.
- Competition Event PartyJoin raw220 dispatches to CompetitionEventHandle.Handle_PartyJoin, which calls usp_competitionEvent_partyJoin. It is a separate membership path; do not substitute raw207 schema for raw220.

This generic room-side filter is not a team-score update. EventType34 AddPoint updates the personal UserCompetitionEventPartyInfo row; do not add any EventType34 party/team aggregate.

Next read-only comparison: inspect full Essen/GameData rows for all single-PartyType legacy EventTypes (especially EventType31/PartyType136 and EventType32/PartyType140), optional subparty and Join/PointReward references; inspect the definition of usp_getRoomKindID and EssenCompetitionEvent_PlayerCount rows for 392–402. This will refine, not bypass, the Client-derived personal-score rule.
