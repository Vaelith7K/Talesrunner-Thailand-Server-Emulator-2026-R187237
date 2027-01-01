# G01 — Atelier EventType34 personal-point storage model (2026-12-30)

## Scope

This note distinguishes the Atelier CompetitionEvent item-point route from Type47 PointGathering boards and from a third schema-only per-step table. Target is R188607. All findings are static Client resources, existing Server source, the supplied stored-procedure text, and the user's earlier live schema/row summaries. No live SQL was executed from this workspace.

## 1. R188607 item-to-point map is a single PartyType148 bucket

Research source:
- `script/clientiteminfo/essencompetitionevent_itempoint.txt`
- blob SHA `c09f2a1c6b14c18e4502396b421df2be046a4ef8`
- header: `fdItemNum,fdPoint,fdPartyType,fdAddSeasonPassPoint`

The Atelier-specific tail rows are:

| ItemNum | Point | PartyType | AddSeasonPassPoint |
|---:|---:|---:|---|
| 132388 | 100 | 148 | false |
| 132394 | 1,000 | 148 | false |
| 132400 | 10,000 | 148 | false |
| 132406 | 50,000 | 148 | false |

This is direct Client resource evidence that these four item IDs feed CompetitionEvent ItemPoint type 148 and do not add Season Pass points. There is only one PartyType value for this item family; the file does not define Team A/B or a second Atelier team. This aligns with the owner's explicit requirement that Atelier's score is personal rather than a two-sided team score. It does **not** by itself prove the database storage table, item-consumption transaction, ACK body, or reward logic.

The separate R188607 raw1150 adapter `CompetitionEventItemPointR188607Handle.cs` is currently capture-only. Its comments and static Client trace identify body ItemNum + Int32 value 1 for the statically resolved request, but it intentionally performs no ACK, item debit, point mutation or reward. Keep this safety boundary: do not implement a consume/update path until the Server ACK and atomic inventory/score transaction are established.

## 2. Legacy CompetitionEvent procedure model uses UserCompetitionEventPartyInfo, not PersonalPoint

The supplied older procedure text `ผลsql.txt` includes `usp_competitionEvent_addPoint`, `usp_competitionEvent_partyJoin`, `usp_competitionEvent_partyUserInfo`, and `usp_competitionEvent_pointReward`.

In that available procedure text:

- `usp_competitionEvent_addPoint` reads active EventType from `tblServerSettingInfo.useCompetitionEvent`, looks up a user's `UserCompetitionEventPartyInfo` row whose PartyType is configured in `EssenCompetitionEventInfo` for that EventType, and returns without changing points if no membership row is found.
- It adds personal `fdPoint` and `fdAccPoint` to that user's `UserCompetitionEventPartyInfo` row. It updates `GameDataCompetitionEventInfo` / `GameDataCompetitionEventSubParty` aggregates only for a hard-coded list of older EventTypes; EventType34 is not on that list.
- `usp_competitionEvent_partyUserInfo` reads point/accPoint/reward-level values from `UserCompetitionEventPartyInfo` joined to `EssenCompetitionEventInfo`.
- `usp_competitionEvent_pointReward` also resolves the user's configured PartyType membership from `UserCompetitionEventPartyInfo` and reward rows from `EssenCompetitionPointReward`.

This shows that the legacy CompetitionEvent code can store a *per-user* score using a single PartyType bucket; the table name's word "Party" does not automatically mean a two-team scoreboard. However, this is an older routine set and is not automatically the R188607/EventType34 implementation contract. The live EventType34 DB currently has no proven matching Party definition/GameData row, so its generic PartyJoin/addPoint route cannot work merely because the Client itempoint file says PartyType148.

## 3. UserCompetitionEventPersonalPoint is a separate schema candidate, not yet an established EventType34 path

The supplied schema inventory `ข้อความที่วาง (1)(9).txt` lists:

- `usercompetitioneventpersonalpoint.fdEventType`
- `fdUserNum`
- `fdStep`
- `fdPoint`
- `fdIsReward`

This shape looks like per-user per-step point/reward state, which is distinct from `UserCompetitionEventPartyInfo(fdUserNum, fdPartyType, fdPoint, fdAccPoint,...)`. But the inventory supplied only column metadata: it did not establish the primary/unique key, defaults, engine, indexes, data rows, or a routine/caller.

The accessible stored-procedure text file `ผลsql.txt` does not contain a reference to `usercompetitioneventpersonalpoint`; the inspected Server `CompetitionEventHandle.cs` likewise has no such table usage. The current raw1150 itempoint handler is capture-only and does not update either structure. Therefore **do not select this table as Atelier's live score store solely from its name or columns**.

Required proof: live `SHOW CREATE TABLE`, index metadata, EventType34 aggregate rows by Step and reward state, and the reset-table mapping described next.

## 4. PointGathering PGNum82/87 is a different Type47 feature path

The Client's PointGathering resources provide a separate and independently verified path:

- `script/content/pointgathering/essenpointgathering.txt`, blob `f62921377038b36405ef7127f72ade33885e6770`, defines PGNum82 as "2025 Tales Atelier lottery board 1", fdType=1, fdUsing=true, 2025-11-01 00:00 to 2026-12-22 07:00, with fdLimitAccPoint=-1.
- PGNum87 is a separate "Atelier Event lottery board" row, fdUsing=false, with 2025-12-01 00:00 to 2026-02-11 06:00. It is not the same board as PGNum82.
- `essenpointgathering_stepreward.txt`, blob `983e19c83c04045d595c5dd2d9f76e038ca545b7`, gives PGNum82 thresholds 10–140 mapped to reward groups 11948–11960, while PGNum87 thresholds 50–600 map to different reward groups 12345–12355.
- The Type47 parent PPVer2 and child Mission pages load different data: parent uses PGNum87; child Mission page uses PGNum82. Their raw2184 request/response path is a separate nested protocol; the child Mission initialization sends raw2184 command0 with selector argument 0.
- Current older Server `Handle_PointGatheringMyInfo` reads `UserPointGathering(fdUserNum, fdPGNum, fdPoint, fdAccPoint)`. That simple two-counter ACK is not proven equivalent to the raw2184 command-1 parser, which expects a variable collection of structured 0x58-byte records.

Do not use PGNum82/87, their step reward IDs, or `UserPointGathering` as a substitute for EventType34's CompetitionEvent ItemPoint store without an explicit mapping.

## 5. A possible bridge exists, but its live rows are unknown

The schema inventory lists `essenpointgathering_competitioneventresetinfo` with columns:
- fdPGNum
- fdCompetitionEventType
- fdIsPersonal

This is the only located schema object whose column names explicitly bridge a PGNum to a CompetitionEventType and a personal/group flag. No row values for PGNum82, PGNum87, or EventType34 were supplied. It may govern reset behavior for PointGathering state; do not presume it maps the itempoint PartyType148 track.

The new strictly read-only diagnostic is:
`database/diagnostics/G01_Atelier_Personal_Point_Storage_ReadOnly.sql`

It checks:
1. table presence, schema and indexes for `UserCompetitionEventPersonalPoint`, `UserPointGathering`, itempoint and the PG reset bridge;
2. live item-point rows for 132388/132394/132400/132406;
3. Essen and GameData rows for EventType34 / PartyType148;
4. PGNum82/87 ↔ CompetitionEventType reset mappings;
5. aggregate per-step state for EventType34 without returning UserNum;
6. PGNum82/87 per-user count aggregates without account identifiers;
7. aggregate existing user PartyType148 score rows;
8. live definitions for the legacy addPoint / pointReward / partyUserInfo procedures.

The script contains only INFORMATION_SCHEMA, SELECT and SHOW CREATE operations. It does not CALL stored procedures or mutate state.

## 6. Confirmed boundary and implementation decision

**Confirmed**
- Client has a single Atelier ItemPoint resource bucket PartyType148 for four item IDs, with scores 100 / 1,000 / 10,000 / 50,000 and SeasonPass flag false.
- The older PartyInfo model stores an individual user's score on a single PartyType row; legacy addPoint depends on an existing user membership row and an Essen configuration row.
- EventType34 currently lacks proven Essen/GameData PartyType definitions in the user's supplied live DB output.
- PGNum82/87 are distinct Type47 PointGathering boards and use the older UserPointGathering source on the separate legacy MyInfo path.
- UserCompetitionEventPersonalPoint is only schema evidence so far, not a proven runtime path.

**Unknown**
- Live primary/unique key and current rows of UserCompetitionEventPersonalPoint.
- Whether EventType34 maps to PGNum82/87 in EssenPointGathering_CompetitionEventResetInfo (or any other bridge).
- Whether PartyType148 is intended only as an individual membership bucket or a different adapter is required by R188607.
- The live raw1150 ACK and item-debit / point-credit transaction contract.
- The deployed live definitions of addPoint, partyUserInfo and pointReward may differ from the supplied procedure dump.

**Decision:** preserve personal score semantics; do not add team split or party/subparty logic. Do not choose UserCompetitionEventPersonalPoint or UserCompetitionEventPartyInfo as the implementation store until the live diagnostic resolves the schema, membership and reset mappings. Keep raw1150 capture-only. No production C# or DB changes, no builds and no live Client tests were made in this checkpoint.
