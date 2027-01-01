# G01 Atelier Season Pass UserInfo ACK Row Count and Kind-19 Filter — 2027-01-01

## Executive finding

The latest runtime packet history contains two successful submissions of the existing Season Pass UserInfo ACK:
- 01:30:41.858 — raw1330 / logical1723, `payloadBytes=100`, `frameBytes=110`.
- 01:30:55.991 — raw1330 / logical1723, `payloadBytes=100`, `frameBytes=110`.

The Server serializer writes a 2-byte opcode, 4-byte status, 4-byte row count, then each row as:
- Kind Int32 (4)
- Group Int32 (4)
- Free flag byte (1)
- Plus flag byte (1)
- StartMs Int64 (8)
- EndMs Int64 (8)
- subCount Int32 (4)

Base row = 30 bytes; header including opcode = 10 bytes. Therefore:
`100 = 10 + (3 × 30)`.

The ACK is **not empty**: the wire payload contains exactly 3 UserInfo rows. The current packet-history entry does not preserve the per-row payload bytes, so the three Kind/Group values cannot be recovered from this log alone.

## Exact Server loader filter

Source: `AgentServer/AgentServer.Packet/CompetitionEventHandle.cs`, blob before this diagnostic-only edit:
`41444a574655c31448886aeb5eff4312806e4c36`.

The existing query selects from `EssenNewSeasonPass e`, left joining:
- `UserNewSeasonPassPoint p` on current `fdUserNum` and matching `fdSeasonPassKind`;
- `UserNewSeasonPassReward r` on current `fdUserNum`, matching Kind, and `fdGroupNum=1`.

Its inclusion predicate is:

```sql
WHERE (
    e.fdUsePeriod = 1
    OR p.fdPoint IS NOT NULL
    OR e.fdKind IN (12, 13, 14)
)
```

The Research Client's Atelier New Season Pass resource declares:
- `NewSeasonPassKind=19`
- `NewSeasonPassGroup=1`
(resource `script/eventchannel/winter2025/atelier_seasonpassdata.data`, blob `db3930977a41add0f80788bf43e36a3d42616807`).

Consequently, Kind19 is returned by the current query only if either:
1. `EssenNewSeasonPass.fdUsePeriod=1` for Kind19, or
2. the logged-in user has a `UserNewSeasonPassPoint` row for Kind19 with non-NULL `fdPoint`.

A Kind19 reward-state row by itself does **not** satisfy the WHERE predicate. Kind12/13/14 are explicitly retained as legacy fallbacks regardless of their active period or user progress. The observed three rows are consistent with the three fallback kinds alone, but this is not proven without the actual DB result and the new Kind-level diagnostic.

## Wire flag semantic caution

The Client UserInfo parser normalizes the two flag bytes to true only when the value is exactly `1`. The Server currently serializes `fdFreeSPRewardLvl` and `fdPlusSPRewardLvl` as raw bytes. The DB column names imply reward-level values, but the deployed column types and actual values have not been inspected in this pass.

Do not change to Boolean normalization or leave raw levels until the live schema/data confirms whether these columns are constrained to 0/1 or contain progress levels. The new diagnostic query explicitly exposes the source values.

## Diagnostic-only source change

Updated `CompetitionEventHandle.Handle_NewSeasonPassUserInfo` to emit one R188607-only information line after loading rows and before sending the same existing ACK:
- `rowCount`
- each row's Kind/Group
- Free/Plus source byte values
- normalized StartMs/EndMs

The log intentionally excludes account identifiers and point totals. It does not alter the query, row contents, ACK serialization, status, count, or TX route.

Existing static acceptance `tools/tests/r188607_new_season_pass_userinfo_acceptance.js` now also checks that this per-row diagnostic remains present.

## New read-only DB script

`database/diagnostics/G01_Atelier_NewSeasonPass_UserInfo_ReadOnly.sql`:
- Result 1 — schema/column inventory for the three source tables.
- Result 2 — configuration rows for Kind12/13/14/19 and active period flags.
- Result 3 — per-user join values and the current predicate decision.
- Result 4 — exact row set under the current Server WHERE predicate.
- Result 5 — explicit Kind19 progress/reward join.
- Result 6 — all Kind19 reward-state rows for the user.

The script defaults `@UserNum=1` based on the supplied runtime packet history; change it if testing another account. It is SELECT-only and was not executed in this session.

## Proof boundary

**Confirmed**
1. The Server submitted the existing UserInfo ACK twice with payloadBytes=100.
2. The exact source serializer layout gives 10 header bytes + 30 bytes per row; the ACK contains exactly 3 rows.
3. The current server loader's inclusion filter excludes Kind19 unless its event row is marked in-use or the user has a matching point row.
4. Client resources declare Atelier Kind19 / Group1.
5. The ACK query reads raw Free/Plus reward-level source values and the Client parser only treats byte value exactly 1 as true.

**Not confirmed**
1. Which three Kind/Group rows were included in the two existing 100-byte ACKs.
2. Whether the active database marks Kind19 `fdUsePeriod=1`.
3. Whether this user has a Kind19 point row / reward row.
4. Whether the two reward-level columns contain only 0/1.
5. Whether missing Kind19 from UserInfo would block all of TypeID47 or only leave Season Pass sub-UI uninitialized.

## Next exact action

1. Deploy this diagnostic-only logging change in the next Server build.
2. Run the new SELECT-only SQL in Navicat and preserve all six result sets.
3. Confirm the next UserInfo ACK line contains Kind19/Group1.
4. Do not alter Kind19 inclusion predicate or flag conversion until the DB result and Client state-consumer semantics agree.
5. Continue tracking Root / SelectMode / Sylinder load returns independently; do not treat SeasonPass data as proof of entire Event root readiness.

## Changes in this pass

- One R188607-only Server diagnostic log was added; wire behavior is unchanged.
- One SELECT-only DB diagnostic script and one report added.
- Static test source updated; not executed.
- No build, DB query execution, live Client test, opcode map change, ACK serializer change, or GUI/PKG change.
