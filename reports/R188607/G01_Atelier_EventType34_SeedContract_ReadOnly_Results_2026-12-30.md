# G01 Atelier EventType34 PartyJoin seed-contract read-only results — 2026-12-30

## Scope and source
User supplied the complete result set from `database/diagnostics/G01_Atelier_EventType34_PartyJoin_SeedContract_ReadOnly.sql`, run against MariaDB 10.4.28 / tr_game_db. This report records those returned results only; it does not claim direct DB access or execution by this session.

## Confirmed schema and index contract
- `EssenCompetitionEventInfo`: columns include `fdEventType`, `fdPartyType`, `fdRewardGroupID`, `fdGroup`, and the point/member/reward settings. Its PRIMARY key is only `fdPartyType`. Therefore a PartyType can be bound to only one Essen event definition in this schema; do not treat (EventType, PartyType) as its key.
- `GameDataCompetitionEventInfo`: PRIMARY key is (`fdEventType`, `fdPartyType`). It can hold event-scoped candidate rows.
- `EssenCompetitionEventSubParty`: PRIMARY key (`fdMainPartyType`, `fdSubPartyType`).
- `GameDataCompetitionEventSubParty`: PRIMARY key `fdSubPartyType`.
- `UserCompetitionEventPartyInfo`: PRIMARY key (`fdUserNum`, `fdPartyType`); fields include personal `fdPoint` and `fdAccPoint`, but there is no `fdEventType` column.
- `EssenCompetitionEvent_JoinRatioReward`: index begins with (`fdCompetitionType`, `fdPartyType`); it is an independent reward cursor and must be checked separately from the main reward group.

## Supplied data results
1. No matching rows were returned by the EssenCompetitionEventInfo query for EventType34 or PartyTypes148/149.
2. No matching rows were returned by the GameDataCompetitionEventInfo query for EventType34 or PartyTypes148/149.
3. Existing EventType inventory was reported as:
   - 0: 2 parties (6,7); 1: 2 (10,11); 3: 2 (14,15); 4: 2 (18,19); 5: 2 (22,23); 6: 2 (26,27); 7: 1 (29); 8: 3 (31,32,33); 9: 3 (36,37,38); 10: 2 (41,42); 11: 2 (45,46); 12: 2 (49,50); 13: 2 (53,54); 14: 2 (57,58); 15: 2 (61,62); 16: 2 (71,72); 17: 2 (75,76); 19: 1 (79); 20: 1 (83); 21: 1 (87); 22: 1 (91); 23: 1 (95); 24: 1 (103); 25: 2 (107,108); 26: 1 (111); 27: 1 (115); 28: 1 (119); 29: 1 (123); 30: 2 (127,128); 31: 1 (136); 32: 1 (140).
   - No EventType34 definition or PartyType148/149 appears in this inventory.
4. No EssenCompetitionEventSubParty rows were returned for main PartyTypes148/149.
5. No GameDataCompetitionEventSubParty rows were returned for the related subparty set.
6. The aggregate `UserCompetitionEventPartyInfo` count for PartyType148 was 0.
7. The EventType34 JoinRatioReward query for PartyTypes148/149 returned no rows (0).
8. Exact routine parameter metadata returned:
   - `usp_competitionEvent_addPoint(userNum INT, point BIGINT)`
   - `usp_competitionEvent_partyJoin(userNum INT, eventType SMALLINT)`
   - `usp_competitionEvent_partyJoin_AfterProcess(userNum INT, joinPartyType SMALLINT, subPartyType SMALLINT, diffPercent INT)`
   - `usp_competitionEvent_partyUserInfo(userNum INT)`
9. Active settings remain `competitionEventOn=true` and `useCompetitionEvent=34`.

## Interpretation
- The preconditions observed in this snapshot for the proposed single personal bucket are clear: no existing Essen or GameData definitions for 34/148/149; no subparty mappings for 148/149; no existing PartyType148 user memberships; and no EventType34/PartyType148-or-149 ratio rewards.
- These results support proceeding to operator review of the existing insert-only seed `database/migrations/R188607_Atelier_EventType34_PersonalParty148_Seed.sql`; they do not themselves execute that seed or authorize an automatic COMMIT.
- The Essen primary key being PartyType-only is a critical global uniqueness constraint. Recheck immediately before INSERT; any PartyType148 definition appearing in any event must stop the seed.
- Do not create PartyType149, subparties, team/faction score rows, JoinRatioReward rows, or reward groups. Atelier scoring remains personal.
- The inventory list is not evidence that any legacy PartyType should be repurposed. Keep the existing 34/148 one-party proposal separate.

## Validation boundary
No DB write, seed execution, COMMIT, PartyJoin runtime, raw1150 test, build, AgentServer startup, or live Client test is reported here. Results above are user-supplied read-only output.

## Next action
Operator reviews and executes the existing guarded insert-only seed in a controlled DB session. Inspect every postflight result before COMMIT; ROLLBACK on any unexpected row/value. After a successful committed seed, validate PartyJoin/PartyUserInfo membership and SubPartyType=0 before testing the raw1150 ItemPoint transaction. RoomKind392–402 and PlayerCount data remain a separate unresolved DB block.
