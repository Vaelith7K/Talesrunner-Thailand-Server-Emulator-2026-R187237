# G01 Atelier Kind19 UserInfo Runtime Acceptance — 2027-01-01

## Result

**Server-side UserInfo visibility test passed.** The Kind19 row now appears in the active Server query output and in the R188607 UserInfo ACK. This closes the specific question of whether the Server can include the Atelier Season Pass row; it does not prove the Client has parsed or rendered the Season Pass UI.

## Database row observed

The user supplied the post-test EssenNewSeasonPass row:

- fdKind=19
- fdCompetitionEventType=34
- fdResettable=NULL
- fdSourceItemNum=NULL
- fdPoint=NULL
- fdRewardCondition=NULL
- fdUsePeriod=1
- fdStartTime=2025-01-01 00:00:00
- fdEndTime=2037-12-31 23:59:59

The nullable values remain deliberately unset because their Kind19 semantics/values have not been established. The user has not yet supplied the Apply script's inserted_rows and rollback_ledger_rows result set; therefore the row's presence is confirmed, but the exact Apply/ledger counters remain unverified. Keep the rollback SQL and ledger until that is checked.

## Runtime evidence from diagnostics-20270101(2).log

Fresh AgentServer session:
- AgentServer start: 2027-01-01 16:22:16.398, profile R188607.
- TYPE47_SETTING_LOGIN at 16:23:50.012 reports useCompetitionEvent=34 as ClientVisible / DatabaseRow.
- PartyUserInfo response was submitted: logical358 -> raw327, payloadBytes=39.
- PlayerCount request was handled at 16:23:53.203. Server cacheCount=45 and RoomKinds 392–400 plus 402 are present with Min1/Max8.
- SeasonPass UserInfo request: RX raw1199 -> logical1805, payloadBytes=3.
- SeasonPass UserInfo response: TX raw1330 -> logical1723, payloadBytes=130, frameBytes=140.
- Structured diagnostic at 16:23:53.661 and 16:23:54.067 reports rowCount=4 and rows:
  - 12/Group1, Free0, Plus0
  - 13/Group1, Free0, Plus0
  - 14/Group1, Free0, Plus0
  - 19/Group1, Free0, Plus0
  All rows carry StartMs=1735664400000 and EndMs=2145891599000.
- The same 4-row diagnostic and raw1330/logical1723 130-byte ACK occur again around 16:24:03.065–16:24:03.071. This demonstrates the four-row ACK path was exercised repeatedly, not only once.
- The same file contains an earlier session with 3 rows and payloadBytes=100, providing a before/after comparison: 3×30-byte records + 10-byte header = 100; 4×30-byte records + 10-byte header = 130.

## Connection close and proof boundary

At 16:24:07.572 the Server logged TCP_CONNECTION_CLOSED with ErrorClosed('An existing connection was forcibly closed by the remote host'). This records that the remote endpoint closed the connection; the Server log does not establish why. No separate Client parser exception, GUI load message, or visual result is present in this Server log.

Therefore:
- **Confirmed:** Kind19 is returned by the Server query, normalized as Group1, serialized into the UserInfo ACK and submitted using the expected mapped raw opcode and length.
- **Not confirmed:** the Client received and accepted the 4-row ACK, displayed the Kind19 panel, populated its controls, or fixed the entire Atelier/Event page.
- Do not interpret TX_SUBMITTED alone as a Client receive/parse acknowledgement.
- Do not attribute the remote TCP close to the SeasonPass ACK without Client-side evidence.

## Next action

Continue on the exact R188607 Client. Trace the raw1330 / logical1723 UserInfo ACK receive parser and determine:
1. the exact row count and record widths the Client reads;
2. whether it accepts Kind19 / Group1 as the fourth row;
3. whether there are Client-side filters on Kind, dates, ticket/reward data, or pass configuration after parsing;
4. the UI callback/control that consumes the parsed Kind19 entry.

If the Client-side record is accepted but the UI remains absent, separate that from the still-open Atelier parent/child GUI route and readiness investigation. Do not change the ACK serializer or populate speculative NULL DB columns without a Client-side contradiction.

## Changes and verification

- No Server source or opcode changes were made in this acceptance pass.
- User DB now visibly contains the Kind19 row shown above; exact Apply ledger counters were not supplied.
- No Release build was performed in this pass; the attached runtime log is the evidence that the running AgentServer emitted the four-row response.
- No Client debugger trace or screenshot was supplied.
- Do not roll back until the Client parsing/visibility test has been completed, then use the exact paired rollback SQL unless the row is intentionally retained as real event configuration.
