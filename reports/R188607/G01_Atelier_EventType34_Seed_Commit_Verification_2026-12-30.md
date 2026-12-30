# G01 Atelier EventType34 / PartyType148 — Commit Verification

Date: 2026-12-30  
Repository: `Vaelith7K/Talesrunner-Thailand-Server-Emulator-2026-R187237`  
Branch: `work/r187237-room-inner-opcode-compat`

## User-returned Navicat Premium verification

After the 12 seed result sets matched the expected postflight contract, the user executed the SQL transaction commit in Navicat Premium and returned the following verification outputs:

| Query | Returned value |
|---|---|
| `@@autocommit` | 1 |
| `@@in_transaction` | 0 |
| EssenCompetitionEventInfo lookup | `34, 148, 2025 Atelier` |
| GameDataCompetitionEventInfo lookup | `34, 148` |

Interpretation:
- The session reports no active transaction after the commit.
- The EventType34 / PartyType148 row remains visible in both required definition tables.
- Together with the exact 12-result postflight supplied immediately before this check, this closes the seed transaction durability gate for the current DB session.
- This is user-returned database evidence. The assistant did not connect to MariaDB or execute SQL directly. The user did not explicitly state that the verification was performed from a second independent connection, so do not describe it as a separate-connection test.

## Accepted seed state

- Exactly one personal Atelier bucket: EventType34 / PartyType148.
- Essen row name: `2025 Atelier`.
- Essen `fdRewardGroupID=0`, `fdGroup=0`, `fdPoint=0`, `fdMemberCount=0`, `fdMemberCountLimitExp=0`.
- GameData row: EventType34 / PartyType148, point=0, memberCount=0.
- No PartyType149, SubParty rows, or EventType34 JoinRatioReward rows for PartyTypes148/149.
- PartyType148 membership count was zero in the seed postflight.

## Next execution gate

Proceed to runtime validation in this order:

1. On a controlled test account, trigger the R188607 Atelier PartyJoin path once.
2. Query `UserCompetitionEventPartyInfo` for that user and require exactly one EventType34-resolved PartyType148 membership with `fdSubPartyType=0`; inspect `fdPoint` and `fdAccPoint` before point testing.
3. If membership is correct, use one owned ItemNum132400 (10,000-point item) through the Client's raw1150 ItemPoint action.
4. Verify inventory count decreases by exactly one and personal `fdPoint` and `fdAccPoint` each increase by exactly 10,000.
5. Confirm the Client receives raw1303 with status 4 only after successful transaction commit.

Do not infer that PartyJoin or ItemPoint has passed from the seed commit. No runtime PartyJoin, ItemPoint, Server startup, Release build, or live Client test is claimed in this report. Keep RoomKind392–402 / PlayerCount as a separate unresolved subtask; do not add faction/team rows or PartyType149.

## Prepared post-join verification

- Added read-only SQL: `database/diagnostics/G01_Atelier_EventType34_PartyJoin_PostJoin_ReadOnly.sql`.
- The operator sets `@userNum` to the controlled test account after triggering PartyJoin. The script returns all event-resolved memberships, a focused EventType34 membership count (including PartyType148 and SubPartyType0 counts), and the personal point baseline.
- Added a corresponding static source assertion in `tools/tests/r188607_atelier_server_adapter_acceptance.js`. This assertion source has been committed but the Node runner has not been executed.
