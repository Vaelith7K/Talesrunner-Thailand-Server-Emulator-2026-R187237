# CURRENT G01 NEXT ACTION — Recover Atelier eligibility predicates without conflating protocol paths (2027-01-02)

**Controlling instruction:** Treat the R188607 Client and game resources as complete/correct. Read Client code only for business conditions, data predicates and parser contracts; compare them with Server/DB. Do not diagnose or modify Client GUI/render/resources.

## Confirmed contracts and gates

- TypeID47 is the Atelier channel; Client-visible \`useCompetitionEvent=34\` and PartyType148 satisfy the previously verified gates.
- SeasonChannelSchedule raw2117/logical2125 is the ID-first row contract; the live logical payload was captured with row ID1 and all ten RoomKinds392–400/402.
- PartyInfo ACK raw1409 has an Int32 count and 16-byte records; current Server serializer matches that stride.
- TodayGame ACK raw1453 is structurally malformed in the current Server implementation: row parser \`0x140762200\` reads the third DWORD as nestedCount, but Server sends 56 and the packet only has 61 bytes. Do not change 56 to 0/1 or invent nested rows.
- TodayGame outer parser callback \`0x141626240\` calls the listener at \`CTRLobbyUI+0x2D00+0x30\` through virtual slot \`+0x48\`. The raw2117 Schedule wrapper \`0x141636910\` calls the same listener through slot \`+0xC0\`. These are separate callbacks and must not be conflated. Direct linkage of TodayGame to the ten Atelier stage cards is not yet proven.
- ROOM_LIST raw1015/logical1513 is a room-browser query. Server filters the in-memory \`Rooms.RoomList\` by the request RoomKind; raw207 is the separate Atelier QuickJoin path. Current type-0 ROOM_LIST ACK header/row widths match the Client parser. Detailed evidence: \`reports/R188607/G01_Atelier_RoomList_REQ_ACK_Client_Contract_2027-01-02.md\`.
- PartyUserInfo PartyType148, SeasonChannelSchedule row and PlayerCount lists are already known to pass in the captured EventChannel initialization; do not repeat or alter these without contrary evidence.

## Active investigation

1. Keep the ten Atelier SelectMode RoomInfo rows as the authoritative local client mapping: Join_1…Join_10 → RoomKinds392–400/402 and maps5314/5315/80301/80302/5316/5317/5314/5314/5314/5318.
2. Trace the Client's actual business predicates for each Type47 stage/activity card and identify the exact server-backed field/source that changes its status. Keep raw2117 Schedule, raw1453 TodayGame, raw991 RoomList, raw207 QuickJoin and PlayerCount separate unless a proven caller/data dependency links them.
3. Resolve the semantics and required data source for TodayGame nested rows/child IDs, but only claim relevance to Atelier if its Client consumer or config explicitly maps to TypeID47/Atelier.
4. Use the new \`ROOM_LIST_REQUEST\` and \`ROOM_LIST_ACK_TX\` diagnostics to verify whether raw1015 actually requests RoomKinds392–400/402. Do not treat the raw1015 line alone as proof.
5. Once a specific eligibility predicate is tied to a Server/DB source, make the smallest R188607-only correction and add its separate configurable-parameter report.

## Existing evidence to reuse

- Jan 2 PartyUserInfo/PartyInfo/TodayGame and SeasonChannelSchedule sequence; no duplicate test request until a specific missing value is identified.
- Active SeasonChannelSchedule row ID1: 2026-01-01 through 2099-12-31; RoomKinds392–400/402. Do not alter this complete list.
- Existing RoomKindInfo / PlayerCount / MapInfo absence for 392–400/402 is a later room-entry/playability blocker after raw207; do not seed guessed database values.
- Current ROOM_LIST serializer already matches the Client's type-0 record widths/order; do not rewrite it absent a contradictory payload capture.
- TodayGame shape mismatch remains proven, but no proof that it gates the main ten Atelier stage buttons.

## Explicitly out of scope

- GUI Manager render flags, viewport sync, Z-order, Dialog visibility, resource mounting/integrity.
- Client EXE patch/repack, resource edits, or debugger setup for the user.
- Type155, Auction, SeasonPass, and unrelated systems.

Historical report \`G01_Atelier_NewDialog_StateRefresh_ShortCircuit_2027-01-02.md\` remains out of scope.

**No user action is required until the new runtime trace is available.**
