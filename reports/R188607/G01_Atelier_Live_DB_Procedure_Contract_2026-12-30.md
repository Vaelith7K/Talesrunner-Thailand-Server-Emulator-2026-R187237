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

The user reports the EventType-34 target lookup found the expected columns but no rows. The generic PartyJoin procedure requires both:
1. EventType-34 definitions in EssenCompetitionEventInfo.
2. Matching EventType-34 runtime rows in GameDataCompetitionEventInfo.

A row only in one of these two tables is insufficient. No seed is authored here because the required name, main/subparty reward groups, group mode, point policy and member-count EXP threshold have not all been sourced.

The user also supplied the PartyType/counter pairs `107→0,108→0,111→0,115→10,119→0,123→0,127→0,128→0,136→0,140→1`. The exact query header was not included, so these pairs are recorded as untyped source output and are not treated as the main GameDataCompetitionEventInfo rows.

## 5. Other stored procedures that affect the implementation

### `usp_competitionEvent_partyInfo`

Reads the active `useCompetitionEvent`; when its percentage-reset timer expires it recomputes team user percentages from active EventType GameData member counts and upserts GameDataCompetitionEventPartyUserCount. It finally returns partyType, point and userDiffPercent from the active EventType's GameData rows. Missing EventType-34 GameData rows therefore also means there are no current PartyInfo team rows.

### `usp_competitionEvent_partyUserInfo`

Returns all joined event rows for a user: `partyType, point, accPoint, rewardLevel, eventType, SubPartyType, ReceivedSeasonPassRewardLevel`. It joins user party rows to EssenCompetitionEventInfo by PartyType and filters only by UserNum. There is no ORDER BY.

The previous C# consumer ignored row PartyType, accumulated every event row, and overwrote the header SubPartyType with every row. This makes the final header value dependent on unspecified result order and may select a SubPartyType from another event. The R188607 branch now preserves every event row for the Client collection but selects the header SubPartyType only from the row matching both active EventType and active PartyType. Other profiles retain the original all-row overload.

### `usp_competitionEvent_addPoint`

For EventType 34, the supplied procedure's user-point update can increment the user's fdPoint/fdAccPoint. However, the later team-aggregate update block explicitly lists EventTypes 1 and 3–15; it does not include EventType 34. Therefore this routine does not update GameDataCompetitionEventInfo.fdPoint or GameDataCompetitionEventSubParty.fdAccPoint for EventType 34. Trace the actual Atelier point producer before relying on this legacy procedure for team totals.

### `usp_competitionEvent_pointReward` and Join rewards

PointReward uses `EssenCompetitionEventInfo.fdGroup` to choose between team aggregate point and user's accumulated point, then queries EssenCompetitionPointReward for the requested EventType/PartyType/level/SeasonPass mode. No EventType-34 reward rows were found in the inspected Client text resource. Do not guess fdGroup, thresholds, reward levels or season-pass mode.

Although EssenCompetitionEventInfo has `fdRewardGroupID_byChoiceJoining`, the supplied AfterProcess does not read it. It uses the main-party reward group, optional SubParty reward group and JoinRatioReward rows. Do not map Scenario `RandomJoinReward=9091` or `SelectJoinReward=9090` into this column without finding its actual consumer.

## 6. R188607 handler correction

The live user-party table has no EventType column. The old C# pre-check selected the latest UserCompetitionEventPartyInfo row by UserNum only, while the stored procedure's own AlreadyJoined predicate checks whether the user's PartyType belongs to the requested EventType. An old event membership could therefore cause R188607 PartyJoin to short-circuit as already joined even though the player has no Atelier membership.

The R188607 path now resolves persisted membership with:
`UserCompetitionEventPartyInfo JOIN EssenCompetitionEventInfo ON fdPartyType WHERE fdUserNum=@u AND fdEventType=@eventType`.
The same captured EventType is passed to the PartyJoin SP and its already-joined exception fallback. Non-R188607 profiles continue to use the legacy resolver.

The R188607 PartyUserInfo/login-replay path now selects the header SubPartyType by active EventType + active PartyType, while preserving the full set of result rows for the Client collection. It also overwrites a stale account SubPartyType with zero when the active event has no SubParty mapping. The non-R188607 PartyUserInfo overload remains unchanged.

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
