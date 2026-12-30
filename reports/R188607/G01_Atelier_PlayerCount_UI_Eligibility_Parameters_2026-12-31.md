# G01 Atelier — PlayerCount UI Eligibility Parameter Evidence

Date: 2026-12-31
Target Client: R188607
Status: Client room IDs known; Server PlayerCount values for Atelier are missing and unproven.


## 9. Atelier PlayerCount allowlist — exact parameters and current UI blocker (2026-12-31)

### Client-visible room parameters
Source: Research main `script/eventchannel/winter2025/atelier_roominfo.txt`, blob `e4de55a02815115cf80631a8c03d3fd855dd3290`.

| Button | RoomKindID | MapNum | Client TeamMode | Client ItemMode |
|---|---:|---:|---:|---:|
| Join_1 | 392 | 5314 | 0 (Single) | 3 (NotCheck) |
| Join_2 | 393 | 5315 | 0 (Single) | 3 (NotCheck) |
| Join_3 | 394 | 80301 | 0 (Single) | 3 (NotCheck) |
| Join_4 | 395 | 80302 | 0 (Single) | 3 (NotCheck) |
| Join_5 | 396 | 5316 | 0 (Single) | 3 (NotCheck) |
| Join_6 | 397 | 5317 | 0 (Single) | 3 (NotCheck) |
| Join_7 | 398 | 5314 | 0 (Single) | 3 (NotCheck) |
| Join_8 | 399 | 5314 | 0 (Single) | 3 (NotCheck) |
| Join_9 | 400 | 5314 | 0 (Single) | 3 (NotCheck) |
| Join_10 | 402 | 5318 | 0 (Single) | 3 (NotCheck) |

The binary Client SelectModeDlg resource blob `c6bdd72e24dea33d10919ac6c2435a5c26891358` contains Join_1..Join_10, DisJoin_* and MapImg*/JoinMapTitle* control names. This confirms GUI controls exist, not why a specific state is active.

### PlayerCount packet contract observed in prior capture
User Library `intercept.txt`, line 624 (capture timestamp 22:04:02.806–22:04:02.809; timezone not established):
- Request raw1122/logical455: `eServer_COMPETITION_EVENT_PLAYERCOUNT_LIST_REQ`.
- ACK raw481/logical1624: `eServer_COMPETITION_EVENT_PLAYERCOUNT_LIST_ACK`.
- ACK total packet size 430 bytes; count=35; each record is 12 bytes: RoomKindID, MinUser, MaxUser; trailing Int32 zero.
- 35 captured records include RoomKinds369–374 and381–387 but none of 392–400/402.

### Server-owned configuration values
Server loader reads only `EssenCompetitionEvent_PlayerCount` rows with `fdUse=1` into the RoomKindPlayerNum dictionary. The ACK serializer emits all dictionary entries, with each row's fdMin/fdMax. The same serialized values affect RoomServer: fdMax overrides default capacity and fdMin participates in minimum-player start validation.

| Target RoomKind | fdMin | fdMax | fdUse | Status |
|---:|---:|---:|---:|---|
| 392 | Unknown | Unknown | No row | Missing |
| 393 | Unknown | Unknown | No row | Missing |
| 394 | Unknown | Unknown | No row | Missing |
| 395 | Unknown | Unknown | No row | Missing |
| 396 | Unknown | Unknown | No row | Missing |
| 397 | Unknown | Unknown | No row | Missing |
| 398 | Unknown | Unknown | No row | Missing |
| 399 | Unknown | Unknown | No row | Missing |
| 400 | Unknown | Unknown | No row | Missing |
| 402 | Unknown | Unknown | No row | Missing |

Do not fill PlayerCount from MapOption:
- Map5314 MapOption Min/Max is 8/8.
- Map5315 MapOption Min/Max is 12/12.
- Neither row has an established FK or mapping to PlayerCount; historical Map5308 proves MapOption 8/8 can differ from its actual Server PlayerCount 4/8.
- Five other Atelier maps have no MapOption rows.

### Other known PlayerCount comparator values — historical only
- Spring2025 RoomKinds369–374: 1/8/1.
- Summer2025 RoomKind381: 4/8/1; 382–384: 8/8/1; 385: 12/12/1; 386: 8/8/1.
These prove per-RoomKind variation, not Atelier values. The capture's 35-row list is historical and not a target seed.

**Operational conclusion:** Missing PlayerCount rows are the high-confidence cause of missing enterable Atelier mode entries. The exact client control-state branch is not yet independently disassembled, but Server source explicitly notes that an incomplete PlayerCount list leaves event tabs with no enterable modes. Exact fdMin/fdMax/fdUse for all Atelier RoomKinds remain unknown until an authoritative source is found.


## 10. Cross-season TeamMode comparison and PlayerCount test candidate (2026-12-31)

### Exact Client TeamMode comparison

The Client resource enum comment defines TeamMode 0=Single and TeamMode 2=DefaultTeam.

| Season / RoomKinds | Client TeamMode | Live Server PlayerCount values | What it supports |
|---|---|---|---|
| Spring2025 369–374 | Mixed: 369,370,373,374 Single; 371,372 DefaultTeam | All six = 1/8/1 | Enabled seasonal EventChannel precedent for Min1/Max8 |
| Summer2025 381–384 | Single | 381=4/8; 382–384=8/8 | Single modes do not have one universal minimum across all seasons |
| Summer2025 385–386 | DefaultTeam | 385=12/12; 386=8/8 | Team-mode values can be higher, but do not establish Atelier |
| Winter2025 Atelier 392–400,402 | All ten = Single | No rows | Target values remain unknown |

Atelier is a personal-score event, not team scoring, and all ten Client rows use TeamMode0. Spring2025 has a 1/8/1 precedent across both Single and team-marked seasonal rows. Summer2025 proves PlayerCount may vary by RoomKind. Therefore, TeamMode0 does not deterministically imply Min1 or Max8.

### Controlled UI-eligibility test candidate

Candidate for all ten Atelier IDs: **fdMin=1, fdMax=8, fdUse=1**.

Reason:
- fdUse=1 is required for AgentServer and RoomServer to load the row into RoomKindPlayerNum.
- Min1/Max8 is an actual enabled 2025 Spring EventChannel configuration for all six RoomKinds in that seasonal group.
- Max8 is consistent with the normal eight-player RoomKind54 default and observed seasonal event caps. It does not copy MapOption values.
- Min1 permits the controlled test to avoid a multi-player start threshold if a start test is eventually appropriate; the current test is limited to card selection, room creation and entry.
- Do not Ready/start/GoalIn yet: all seven Atelier tblMapInfo rows are still absent, and the RoomServer goal path can dereference missing MapInfo.

This is a **reversible test candidate**, not a direct Atelier production value. If it restores lobby selection/entry, verify ACK membership and only then plan gameplay testing after MapInfo is independently sourced.

### Runtime effect of the candidate
- PlayerCount list ACK includes each target RoomKind with Min1 and Max8.
- NormalRoom applies MaxUser=8 to room capacity and uses MinUser=1 in the generic RoomKindPlayerNum start check.
- Both AgentServer and RoomServer must restart after the DB write because each loads PlayerCount into a startup cache.

### Prepared controlled-test files
- database/diagnostics/G01_Atelier_PlayerCount_Apply_Test.sql
- database/diagnostics/G01_Atelier_PlayerCount_Rollback_Test.sql

Apply is all-or-none and checks no existing target PlayerCount rows, no attached triggers and all ten RoomKindInfo rows still exactly 54/61/3. It creates a dedicated rollback ledger. Rollback removes only rows that still match the exact test tuple and retains the ledger for inspection; the operator manually drops the ledger only after verifying a complete rollback.
