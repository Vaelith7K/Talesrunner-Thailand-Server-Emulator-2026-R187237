# R188607 Atelier EventType 34 — Personal AddPoint Procedure Crosswalk

- Date: 2026-12-30
- Active target: R188607 / G01 Lobby Event / 2025 Atelier
- Server branch: `work/r187237-room-inner-opcode-compat`
- Evidence source: user-supplied MariaDB routine export, Library file `ข้อความที่วาง (1)(8).txt`, created 2026-12-29; retrieved in this session as `turn22file0` (full routine body). This is a supplied routine export, not a new live DB query executed by this session.
- Related Client/Server evidence: `G01_Atelier_ItemPoint_Startup_Load_and_First_Runtime_Use_2026-12-30.md` §§9–14; R188607 raw1303 Client parser; raw327 PartyUserInfo parser/serializer crosswalk.

## 1. Finding: the existing personal AddPoint branch already accepts EventType 34

The supplied `usp_competitionEvent_addPoint(userNum, point)` body:

1. Reads the active EventType from `tblServerSettingInfo.fdValue` where `fdKey='useCompetitionEvent'`.
2. Resolves `partyType, subPartyType` from `UserCompetitionEventPartyInfo` for this user, constrained by `fdPartyType IN (SELECT fdPartyType FROM EssenCompetitionEventInfo WHERE fdEventType=eventType)`. If no matching membership row exists, it leaves without changing score.
3. Runs the special daily-accumulation/cap branch only for EventTypes `(4,6,7,8,9,10,11,12,13,14,15)`. EventType 34 is not in this list.
4. The ELSE branch therefore updates only the personal membership row:
   `fdPoint = fdPoint + point`,
   `fdAccPoint = fdAccPoint + point`,
   filtered by `fdUserNum=userNum AND fdPartyType=partyType`.
5. The later party-balance/team aggregate block is gated by EventTypes `(1,3,4,5,6,7,8,9,10,11,12,15)`. EventType 34 is not in this list, so this procedure does not enter that aggregate update block for Atelier.

**Conclusion:** if the active setting is 34 and the user's PartyType membership row joins to an `EssenCompetitionEventInfo` row whose `fdEventType=34`, the existing procedure's personal branch increments both personal counters by the supplied point delta. The EventType34 absence from the old aggregate whitelist is expected for this personal-score contract and must not be patched by adding 34 to a team aggregate list.

This is a static reading of the supplied routine definition. It does not prove that raw1150's current Server path calls this procedure, nor that the deployed live definition is identical to the supplied export.

## 2. Alignment with the R188607 Client

- Raw1150 request body is statically established as `[Int32 ItemNum, Int32 1]`; Client UI validates the pair `(ItemNum, current PartyType)` against the ItemPoint resource before sending.
- ItemPoint rows for PartyType 148: 132388→100, 132394→1,000, 132400→10,000, 132406→50,000.
- Raw1303 ACK has three Int32 fields plus one status byte. The Client applies status 0 as `fdPoint += DWORD0; fdAccPoint += DWORD0`, matching the arithmetic of `usp_competitionEvent_addPoint`. Status 4 instead applies DWORD0 to fdPoint and DWORD1 to fdAccPoint independently.
- Raw327 PartyUserInfo ACK independently names the pair fields `point` and `accPoint`; Type47's Client UI reads the EventType34 personal point field.
- The business reason for raw1303 status 0 versus status 4 remains unresolved. Do not assume raw1150 must use status 0 solely because the legacy procedure matches its arithmetic.

## 3. Important adjacent reward-procedure gate

The supplied `usp_competitionEvent_pointReward` body reads `EssenCompetitionEventInfo.fdGroup`:
- If `fdGroup=1`, it reads the point balance from `GameDataCompetitionEventInfo.fdPoint` (aggregate path).
- Otherwise, it reads the user's `UserCompetitionEventPartyInfo.fdAccPoint` (personal path).

This is a conditional crosswalk, not proof that Atelier's My Atelier reward UI invokes this procedure. Do not seed `fdGroup`, `EssenCompetitionPointReward`, or reward groups from old events. First trace the R188607 reward request/ACK and the matching Client reward resource. If the same legacy pointReward procedure is proven to back Atelier's personal reward path, the expected source is its personal branch, not a team aggregate.

## 4. Boundaries and unresolved items

- `usp_competitionEvent_addPoint` does not consume/decrement the ItemPoint Potion inventory item in the supplied body.
- No explicit transaction is declared in the supplied body. Atomicity with inventory consumption is therefore not established; do not combine this procedure with a separate non-atomic cache decrement and claim the operation is safe.
- The procedure requires an active EventType setting and an existing user membership row matching an `EssenCompetitionEventInfo` row. Whether the current DB contains EventType34/PartyType148 rows is not established by this routine export.
- PartyType149's role is still unresolved. Do not assume it is a team or a second score bucket.
- Raw1303 DWORD2 is confirmed as the selector for a subsequent raw542 one-item inventory refresh; exact equality with the initiating raw1150 ItemNum remains unproven.
- Raw1258 failure response and raw1739 contribution-list request remain unresolved.
- No DB changes, handler implementation, build, AgentServer startup, packet capture, or live Client test were performed for this milestone.

## 5. Next exact work

1. Trace Client code that chooses raw1303 status 0 versus 4, starting from the raw1150 confirmation callback wrapper `0x140F23050`, its associated callback registration, and the Client receive-side virtual slots `+0x21B0/+0x21B8/+0x21C0`.
2. Retrieve the active DB's read-only diagnostic results for `tblAvatarItemDesc` and the two inventory tables, plus exact definitions of all routines/triggers that modify `tblAvatarUser` or `tblAvatarUserCharacter`.
3. Prove the Server-side consume contract and transaction boundary before wiring raw1150 to a personal point update.
4. Trace the Atelier reward UI's request, ACK parser, and resource table before deciding whether `usp_competitionEvent_pointReward` or another reward path is used.
5. Keep raw1150 capture-only until those proofs are complete. No team aggregate work.


## 6. Acceptance harness correction — 2026-12-30

During continuation review, the raw ItemPoint acceptance script was found to declare `const connection` twice in the same top-level scope. Node rejects that file during parsing with a duplicate lexical declaration, so none of its assertions can run. Removed only the redundant second declaration.

The script now also reads this report and asserts that the EventType34 AddPoint crosswalk records the personal-only scope and the fact that AddPoint does not consume inventory. This guards against using that legacy point-only procedure as a complete raw1150 implementation or reintroducing a team aggregate.

Verification boundary: source edit only. The repository is not available through this session's local shell because outbound GitHub DNS resolution failed; the complete Node acceptance suite and Release build have **not** been executed. The GitHub workflow is manual-only and does not currently include this ItemPoint acceptance script; do not claim CI ran.
