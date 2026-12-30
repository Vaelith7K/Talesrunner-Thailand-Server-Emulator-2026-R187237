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
