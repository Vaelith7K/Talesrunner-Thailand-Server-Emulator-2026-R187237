# G01 Atelier Kind19 Database Absence and UserInfo Visibility Test — 2027-01-01

## Executive conclusion

The user's six Navicat result sets establish that the active database has no Atelier Season Pass Kind19 config row and no per-user Kind19 progress/reward rows for UserNum=1. The current Server query therefore returns only legacy Kind12/13/14. Those three rows exactly explain the observed 100-byte ACK.

This is a concrete DB data gap in the Atelier Season Pass bootstrap. It is not an opcode or serializer mismatch. A minimal reversible test is prepared to add only the missing EssenNewSeasonPass config row, then verify that the UserInfo ACK grows from 3 to 4 rows. This test does not make Season Pass reward claims or point accumulation functional.

## 1. User-supplied DB evidence

### Result 1 — deployed schema

`EssenNewSeasonPass`:
- `fdKind`: smallint, NOT NULL, primary key.
- `fdCompetitionEventType`: smallint, nullable.
- `fdResettable`: tinyint, nullable.
- `fdSourceItemNum`: int, nullable.
- `fdPoint`: int, nullable.
- `fdRewardCondition`: smallint, nullable.
- `fdUsePeriod`: tinyint, NOT NULL.
- `fdStartTime`, `fdEndTime`: datetime, nullable.

The user progress/reward tables:
- `UserNewSeasonPassPoint` key: (fdUserNum, fdSeasonPassKind); fields fdPoint and fdAccEnable.
- `UserNewSeasonPassReward` key: (fdUserNum, fdSeasonPassKind, fdGroupNum); fields fdFreeSPRewardLvl and fdPlusSPRewardLvl.

### Result 2 — event config rows

Only these rows were returned:
- Kind12, UsePeriod1, 2025-01-01 00:00:00 → 2037-12-31 23:59:59.
- Kind13, same.
- Kind14, same.

No Kind19 row exists in `EssenNewSeasonPass`.

### Result 3 — left join and inclusion predicate

For each Kind12/13/14 row, the user progress/reward fields from the left joins are NULL; `IncludedByCurrentServerWhere=1` because `fdUsePeriod=1`.

No Kind19 row exists to be evaluated by the query. Thus there is no Kind19 point row or group-1 reward row for this user in these results.

### Result 4 — exact current Server result set

The actual projected row set returned exactly Kind12, Kind13 and Kind14. For each:
- projected Group=0 (because no UserNewSeasonPassReward group-1 row);
- Free/Plus source levels=0;
- Point=0;
- UsePeriod=1;
- StartMs=1735664400000;
- EndMs=2145891599000;
- AccEnable=1.

The existing Server method then normalizes Group<=0 to Group=1 before serialization. That yields the three serialized rows Kind12/13/14, each with Group1, zero Free/Plus flags, the same start/end timestamps and zero subCount.

### Results 5 and 6 — Kind19 user state

Both returned no rows:
- no `UserNewSeasonPassPoint` row for UserNum1 / Kind19;
- no `UserNewSeasonPassReward` row for UserNum1 / Kind19.

These empty per-user tables do not prevent a minimal UserInfo visibility test because the current Server query uses LEFT JOIN and has defaults for Point, AccEnable, Group, FreeLvl and PlusLvl. They do mean this test will show an unprogressed pass, not a populated reward state.

## 2. Correlation with the latest attached runtime log

Attached file: `diagnostics-20270101(1).log`.

Latest connection:
- Server started: 15:14:57.376.
- `TYPE47_SETTING_LOGIN`: 15:16:38.588; `useCompetitionEvent=34`, ClientVisible.
- PlayerCount request was handled and the Server cache contains all ten Atelier RoomKinds 392–400 and 402, each 1–8.
- At 15:16:48.123, RX raw2170 / diagnostic logical2170 / map=False / payloadBytes=7.
- At 15:16:48.126, RX raw1199 -> logical1805 (Season Pass UserInfo request).
- At 15:16:48.131, TX raw1330 / logical1723, mapped, payloadBytes=100 / frameBytes=110.
- Client forcibly closed the TCP connection at 15:16:52.262.

The 100-byte ACK again equals 10-byte fixed header + 3×30-byte rows. It matches the three DB rows returned by Result4.

The attached log does **not** contain the new `SEASONPASS_USERINFO_ROWS` structured diagnostic. Therefore this particular run does not independently list Kind IDs in the log. The source change has now been switched from `Log.Information` to the same `R188607DiagnosticLog.Write` channel used by the other visible diagnostics; the next build/run should emit the explicit Kind/Group summary.

## 3. Client resource facts that identify the missing row

Research repository `Vaelith7K/TalesRunner-R188607-Server-Research`, `main`:
- `script/eventchannel/winter2025/atelier_seasonpassdata.data`, blob `db3930977a41add0f80788bf43e36a3d42616807`: `NewSeasonPassKind=19`, `NewSeasonPassGroup=1`, `HARVEST_ITEM_TYPE=386`.
- `script/eventchannelrenewal/seasonpass/essennewseasonpassticket.txt`, blob `d40e9bf3160e636d8ff377fa999dd338167737ef`: Kind19 / Group1 -> FreeTicket132379, PlusTicket132380, CompetitionEventType34.

Therefore the DB config row's `fdCompetitionEventType=34` is directly sourced from the Client's Kind19 ticket crosswalk. The exact values for `fdResettable`, `fdSourceItemNum`, `fdPoint`, and `fdRewardCondition` are not established. Do not assign `fdSourceItemNum=386` merely because the Client calls 386 `HARVEST_ITEM_TYPE`; the semantic relationship is not proven.

## 4. Why the minimal row test is well bounded

The active Server query only reads the following fields from `EssenNewSeasonPass`:
- `fdKind`
- `fdUsePeriod`
- `fdStartTime`
- `fdEndTime`

It separately LEFT JOINs:
- `UserNewSeasonPassPoint` for Point and AccEnable.
- `UserNewSeasonPassReward` for Group and Free/Plus reward levels.

The six Navicat results establish that all columns outside `fdKind`, `fdUsePeriod`, and the two date fields are nullable. The minimal test populates:
- Kind19 (Client resource)
- CompetitionEventType34 (Client ticket crosswalk)
- UsePeriod1 (same active value as existing current pass rows)
- the existing active window copied from Kind12/13/14.

It leaves `fdResettable`, `fdSourceItemNum`, `fdPoint`, `fdRewardCondition` NULL. That is a deliberate non-inference, not a claim that these fields are unnecessary for the complete pass system. The current UserInfo loader does not read them. No synthetic per-user point/reward data is inserted.

Predicted result, conditional on the insert gate succeeding:
- query gains one Kind19 row;
- missing LEFT JOIN values default to Point0 / AccEnable1 / Group0 / Free0 / Plus0;
- the Server's existing Group<=0 fallback changes Group0 to Group1;
- the UserInfo ACK becomes four 30-byte rows: payloadBytes=130, frameBytes=140.

The next runtime log must include `SEASONPASS_USERINFO_ROWS rowCount=4` with `19/1:free=0:plus=0` plus the existing rows 12/13/14. This would prove Client bootstrap visibility only.

## 5. Reversible SQL test files committed

Apply:
`database/diagnostics/G01_Atelier_NewSeasonPass_Kind19_Apply_Test.sql`

- Backs up the current 12/13/14 template values in a result set.
- Inserts only if Kind19 is absent, all three existing template rows match the supplied active dates and UsePeriod1, and the table has no triggers.
- Records the exact inserted row in a dedicated rollback ledger.
- Does not update existing data, progress tables, reward tables, or Server query logic.

Rollback:
`database/diagnostics/G01_Atelier_NewSeasonPass_Kind19_Rollback_Test.sql`

- Deletes only if every Kind19 field still matches the exact tuple recorded by the apply ledger.
- If the row was changed after testing, leaves it in place for review.
- Preserves the ledger for inspection; drop the ledger manually only after a successful rollback.

Neither SQL file has been executed by this work. User must retain all result sets and verify backups before running.

## 6. Code diagnostic adjustment

The R188607 UserInfo handler now uses `R188607DiagnosticLog.Write("SEASONPASS_USERINFO_ROWS", ...)` instead of Serilog Information. This uses the same structured diagnostics channel that emitted `PLAYERCOUNT_REQUEST_HANDLED` in the attached log.

It reports only:
- row count;
- Kind/Group;
- Free/Plus wire bytes;
- normalized StartMs/EndMs.

It does not include UserNum, point totals, modify the query, alter the ACK body, or change opcode mappings. The acceptance test was updated to assert this exact structured diagnostic.

## 7. Verification boundary and next action

**Confirmed**
1. DB has active Kind12/13/14 and no Kind19 config row.
2. User1 has no Kind19 point/reward rows.
3. The existing current-query row set is exactly three rows and explains the observed 100-byte ACK.
4. Client Atelier resource is Kind19/Group1 and ticket crosswalk identifies CompetitionEventType34.
5. The existing Server Group fallback turns missing reward state into Group1 / zero progress fields.

**Not confirmed**
1. Complete production values/semantics of resettable/source item/point/reward condition.
2. Whether a zero-progress Kind19 UserInfo row is enough to make the Atelier Season Pass UI appear.
3. Whether the whole Atelier/Event blank page shares this submodule failure; root/child loader readiness remains a separate workstream.
4. The next build's explicit row diagnostic and the Client's reaction to a four-row ACK.

Next:
1. Back up the DB/table.
2. Run the Apply_Test SQL in one Navicat session; return all result sets, especially gate, inserted rows, Kind19 row and rollback ledger.
3. Build/restart the Server with the committed structured diagnostic.
4. Open the Season Pass / Atelier flow once. Confirm `SEASONPASS_USERINFO_ROWS` contains Kind19/Group1 and raw1330 ACK payloadBytes=130.
5. Check whether the Season Pass section is populated; do not treat this as proof the entire Event page is fixed.
6. Run the paired rollback after the visibility test unless deliberately retaining the config row.

## Changes in this pass

- Changed only the R188607 diagnostic sink and its static test assertion.
- Added two reversible DB test SQL files and this report.
- No DB data was changed; SQL was not executed.
- No UserInfo ACK byte layout, inclusion predicate, opcode map, GUI/PKG resource, Auction ACK, or Season Pass claim path was changed.
- No build, static test execution, DB execution or live Client test was performed.
