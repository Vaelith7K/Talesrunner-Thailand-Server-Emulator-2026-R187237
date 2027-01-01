# G01 — R188607 Atelier ItemPoint raw1150 live test results

- Date: 2026-12-31 (Asia/Bangkok)
- Target: R188607 / 2025 Atelier / EventType34 / PartyType148
- Test item: ItemNum132400 (10,000 personal points per item)
- Test account in AgentServer log: userNum=3

## Result

**Passed according to the user's Client result and the attached AgentServer log.**

The user reported using ten ItemNum132400 items and seeing the complete +100,000 personal-point increase.

## Server log evidence

- PartyUserInfo in the same runtime session queued PartyType148 / SubPartyType0.
- Ten raw wire 1150 requests were observed.
- Each request has a corresponding `R188607 ItemPoint transaction committed` record.
- Every record identifies ItemNum132400, point=10000, `ackQueued=true`, raw ACK1303, status4.
- Ten committed records × 10,000 points = 100,000, consistent with the user's observed Client total.

The RX diagnostic labels raw1150 as `map=no`. This is expected for this R188607 adapter: it intercepts the raw wire opcode before normal logical opcode resolution. The transaction-committed records prove that the tested requests reached the adapter and completed.

## Scope and verification boundary

- This test exercises the existing R188607-only raw1150 handler and raw-wire raw1303 ACK path.
- No database procedure or C# code change was needed during this test.
- The supplied log proves ten transaction-committed outcomes and ten ACK-queued outcomes. It does not contain an independent before/after SQL snapshot for inventory/fdPoint/fdAccPoint, nor a TX-side packet capture of raw1303.
- The user-observed total is +100,000.
- No Release build is claimed.

## Next G01 task

Obtain the actual database rows for RoomKinds392–402 from `essenroomkindid` and `EssenCompetitionEvent_PlayerCount`, plus the deployed `usp_getRoomKindID` definition. Do not infer GameMode, Channel, PlayMode, PlayerCount min/max/use values. Keep empty-room QuickJoin creation fail-closed until those source values are confirmed.
