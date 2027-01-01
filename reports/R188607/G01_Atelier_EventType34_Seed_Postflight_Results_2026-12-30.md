# G01 Atelier EventType34 / PartyType148 seed postflight results — 2026-12-30

## Source
User returned the 12 result sets from running `database/migrations/R188607_Atelier_EventType34_PersonalParty148_Seed.sql` against the active database. The results are user-supplied; this session did not connect to or execute SQL against the database.

## Returned results, in seed statement order
1. EssenCompetitionEventInfo preflight: no rows.
2. GameDataCompetitionEventInfo preflight: no rows.
3. EssenCompetitionEvent_JoinRatioReward preflight for EventType34 / PartyTypes148,149: no rows.
4. EssenCompetitionEventSubParty preflight for main PartyTypes148,149: no rows.
5. GameDataCompetitionEventSubParty preflight for the selected SubParty set: no rows.
6. UserCompetitionEventPartyInfo count for PartyType148 before seed: 0.
7. Essen postflight: exactly the returned row `34, 148, '2025 Atelier', 0, 0, 0, 0, 0` for columns (fdEventType, fdPartyType, fdName, fdRewardGroupID, fdPoint, fdMemberCount, fdMemberCountLimitExp, fdGroup).
8. GameData postflight: exactly the returned row `34, 148, 0, 0` for (fdEventType, fdPartyType, fdPoint, fdMemberCount).
9. EssenCompetitionEventSubParty postflight: no rows.
10. GameDataCompetitionEventSubParty postflight: no rows.
11. UserCompetitionEventPartyInfo count for PartyType148 after seed: 0.
12. Final EssenCompetitionEvent_JoinRatioReward query for EventType34 / PartyTypes148,149: no rows.

## Assessment
All twelve returned result sets match the expected seed contract: one personal EventType34/PartyType148 Essen definition; one GameData candidate; fdGroup=0; zero reward group; no pre-existing or newly-created SubParty rows; no existing PartyType148 membership; and no JoinRatioReward rows for either PartyType148 or149. No PartyType149/team/reward rows were reported.

## Transaction status boundary
The result sets establish that the expected rows were visible to the session that ran the script. They do NOT establish whether the transaction was committed or rolled back. The seed deliberately leaves COMMIT commented out. Operator must confirm the final transaction action. If not yet committed, COMMIT only after verifying the above result sets in the same transaction; if already rolled back, rerun the seed and review again. After COMMIT, verify the two definition rows from a fresh connection before runtime testing.

## Next runtime validation
After confirming durable COMMIT from a fresh connection:
1. Run PartyJoin for EventType34 with a controlled test user.
2. Query PartyUserInfo and verify exactly one PartyType148 membership with SubPartyType=0.
3. Test ItemPoint raw1150 using an owned ItemNum132400.
4. Verify inventory decremented by one and personal fdPoint/fdAccPoint each increase by 10,000.
5. Verify raw1303 ACK status4 only after successful transaction.

No PartyJoin runtime test, ItemPoint transaction, build, AgentServer startup, or live Client test is claimed by this report.
