# CURRENT G01 NEXT ACTION — Resolve the R188607 RoomList request fields and Atelier eligibility sources (2027-01-02)

**Controlling instruction:** Treat the R188607 Client and game resources as complete/correct. Read Client code only for business conditions, data predicates and parser contracts; compare with Server/DB. Do not diagnose or modify Client GUI/render/resources.

## Confirmed contracts and gates

- TypeID47 is the Atelier channel; Client-visible \`useCompetitionEvent=34\` and PartyType148 satisfy the previously verified gates.
- SeasonChannelSchedule raw2117/logical2125 uses the ID-first row contract; live logical payload was captured with row ID1 and all ten RoomKinds392–400/402.
- PartyInfo ACK raw1409 has an Int32 count and 16-byte records; current Server serializer matches that stride.
- TodayGame ACK raw1453 is structurally malformed in current Server code: Client row parser \`0x140762200\` reads the third DWORD as nestedCount, but Server writes 56 while total packet is 61 bytes. Do not guess 56→0/1 or invent nested rows.
- TodayGame callback \`0x141626240\` reaches the EventChannel listener through slot +0x48; raw2117 callback wrapper \`0x141636910\` reaches the same listener through slot +0xC0. They are separate callback contracts. Direct TodayGame dependency on the ten Atelier stage buttons is not proven.
- ROOM_LIST raw1015/logical1513 is built by Client writer \`0x140720AB0\`. Its body is BYTE + UInt16-length string + DWORD + BYTE. The SearchBt callback calls it after retrieving a string from the child object. The current Server \`Handle_GetRoomList\` still reads three Int32 values + BYTE; this is a confirmed request-shape mismatch.
- ROOM_LIST ACK raw991/logical436 type-0 record field widths/order match the Client parser. This is not the problem identified so far.
- raw207 is the separate Atelier QuickJoin path. Existing no-RoomKindInfo / no-PlayerCount / no-MapInfo rows for 392–400/402 are later room-entry blockers; do not seed guessed DB values.

## Active investigation

1. Decode the semantics/source of the four raw1015 request fields: first BYTE from caller object +0x28, SearchBt child string from +0x20/vtable+0x28, DWORD from +0x60, final BYTE from +0x2C. Do not assume the DWORD is RoomKind, page size or count until the Client model writers prove it.
2. Use the new \`ROOM_LIST_REQUEST_WIRE\` diagnostic after AgentServer rebuild/restart to record the actual numeric values and query byte length on the same connection. Query text itself is deliberately not logged.
3. Implement a profile-isolated R188607 request decoder only after field semantics and filter rules are established; keep legacy request parsing for other profiles.
4. Separately continue Client Type47 card eligibility predicates. Keep raw2117 Schedule, raw1453 TodayGame, raw991 RoomList, raw207 QuickJoin and PlayerCount independent unless a direct data dependency is proven.
5. Assign TodayGame nested-row/child-ID business meanings only if its consumer/config is explicitly tied to TypeID47/Atelier.
6. Once the first false/missing eligibility condition is tied to a Server/DB source, make the smallest R188607-only correction and document all configurable parameters separately.

## Existing evidence to reuse

- Jan 2 PartyUserInfo/PartyInfo/TodayGame and SeasonChannelSchedule sequence. Do not repeat these tests without a specific missing value.
- Active SeasonChannelSchedule row ID1: 2026-01-01 through 2099-12-31; RoomKinds392–400/402. Do not alter.
- Ten Atelier local RoomInfo rows map Join_1…Join_10 to RoomKinds392–400/402 and maps5314/5315/80301/80302/5316/5317/5314/5314/5314/5318.
- Existing RoomKindInfo / PlayerCount / MapInfo absence is a later raw207 room-entry blocker; do not guess metadata.
- Detailed raw1015 Client sender report: \`reports/R188607/G01_R188607_ROOM_LIST_Client_Request_Wire_Contract_2027-01-02.md\`.
- Companion raw991 ACK report: \`reports/R188607/G01_Atelier_RoomList_REQ_ACK_Client_Contract_2027-01-02.md\`.

## Explicitly out of scope

- GUI Manager render flags, viewport sync, Z-order, Dialog visibility, resource mounting/integrity.
- Client EXE patch/repack, resource edits, debugger setup for the user.
- Type155, Auction, SeasonPass and unrelated systems.

Historical GUI/render hypothesis report remains historical/off-scope.

**No database mutation is justified from the current request-shape evidence.**
