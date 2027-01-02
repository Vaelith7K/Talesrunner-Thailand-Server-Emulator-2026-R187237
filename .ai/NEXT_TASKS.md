# CURRENT G01 NEXT ACTION — Identify remaining Server-backed Atelier stage eligibility predicates (2027-01-02)

**Controlling instruction:** Treat R188607 Client/game resources as complete and correct. Read Client code only for business eligibility conditions, data predicates and parser contracts; compare required data with Server/DB. Do not diagnose or modify Client GUI/render/resources.

## Confirmed Type47/Atelier gates

- TypeID47 is 2025 Atelier. Client-visible \`useCompetitionEvent=34\` and PartyType148 pass the previously verified gate.
- SeasonChannelSchedule raw2117/logical2125 is the Client-proven ID-first row format. The live logical payload was decoded as rowCount1, rowId1, start 2026-01-01, end 2099-12-31 and all ten RoomKinds392–400/402.
- Ten local RoomInfo mappings (Join_1…Join_10) and their MapNums are recorded in \`reports/R188607/G01_Atelier_RoomInfo_Entry_Eligibility_Conditions_2027-01-02.md\`.
- The only explicit Client per-button entry rule in \`atelier_roomentryinfo.txt\` is Join_2 running distance >=0. No explicit per-button threshold exists for Join_1 or Join_3–Join_10. The Client level-200 restriction in QuickJoin applies to RoomKinds5204/5163, not Atelier.
- QuickJoin raw207 uses the selected RoomInfo MapNum/RoomKind, obtains MaxUser from the Client's PlayerCount map, then submits the request. The inspected caller does not short-circuit when MaxUser=0.
- AgentServer's later QuickJoin path rejects the selected RoomKind if \`RoomHolder.RoomKindInfos\` lacks an entry. Existing absent RoomKindInfo/PlayerCount/MapInfo for Atelier IDs therefore remains a later room-entry/playability blocker; do not seed guessed DB values.

## Keep protocol paths separate

- raw2117/logical2125 SeasonChannelSchedule: active schedule and allowed RoomKind list; current live row is complete.
- raw1453/logical1088 TodayGame: structurally malformed fixed Server serializer (nestedCount56 vs 61-byte packet), but direct dependency on the main ten-stage card eligibility is not proven.
- raw1409/logical60 PartyInfo: 16-byte row stride matches.
- raw991/logical436 RoomList ACK: type-0 ACK record stride/order matches Client.
- raw1015/logical1513 RoomList request: traced to \`CTRRankPageDialogBase\` / \`CTRRankSportsDialogPage\` SearchBt in the ranking page, not Atelier SelectMode. Its Client body is BYTE + UInt16-length search string + DWORD page size (14) + BYTE period/category. Current Server fixed-width decoder is a separate ranking/search bug; park it outside G01 Atelier.
- raw207 QuickJoin is the separate stage-entry request.

## Active investigation

1. Continue recovering the Client's Server-backed predicates that determine the active/preparing/available state of the ten Type47 Atelier stages; tie each predicate to an exact Client comparison/callsite and the exact ACK field/source.
2. Trace the raw2117 Schedule consumer (the callback is distinct from TodayGame's raw1453 callback) and determine whether its row ID/start/end/RoomKinds are the only network-backed stage eligibility inputs.
3. Trace PlayerCount ACK use only for the post-selection QuickJoin contract; do not treat capacity data as a card-visibility gate without direct Client comparison evidence.
4. Trace RoomKindInfo/MapInfo required fields only for the later room-entry flow. Use official/analogous authoritative data or a reversible controlled DB comparison before any insertion; never guess GameMode/Channel/PlayMode/Min/Max/Use.
5. Resolve TodayGame nested-row semantics only if its receiving consumer/config is explicitly mapped to TypeID47/Atelier; otherwise park its serializer defect as separate EventChannel work.
6. After identifying the first false/missing eligibility predicate, implement the smallest R188607-only Server/DB correction and document each tunable parameter separately.

## Existing evidence to reuse

- Jan 2 same-connection PartyUserInfo PartyType148, Schedule row, PartyInfo and TodayGame request sequence.
- Confirmed raw2117 logical payloadHex from user's post-correction live test; do not alter row ID or ten-ID allowlist.
- Detailed reports:
  - \`reports/R188607/G01_Atelier_RoomInfo_Entry_Eligibility_Conditions_2027-01-02.md\`
  - \`reports/R188607/G01_Atelier_TodayGame_ACK_Client_Condition_Contract_2027-01-02.md\`
  - \`reports/R188607/G01_SeasonChannelSchedule_R188607_WireLayout_Correction_2026-12-31.md\`
  - \`reports/R188607/G01_R188607_ROOM_LIST_Client_Request_Wire_Contract_2027-01-02.md\` (ranking/search path, unrelated to Atelier)
- Do not ask for duplicate tests/logs until a specific missing field is identified.

## PartyUserInfo update — confirmed TypeID47 point input, nested state is separate

- raw327/logical358 first collection is keyed by EventType and carries point/accPoint. TypeID47 method `0x14016E940` reads selected EventType from `this+0x1E8`, looks it up in `CNetClientManager+0x96F0`, and uses the first DWORD as its displayed point value. With `useCompetitionEvent=34`, a row keyed EventType34 is the point input for Atelier.
- Header PartyType/SubPartyType is read before rows; PartyType148 passes the strict TypeID47 gate when the Client receives the ACK.
- The separate callback `CTRNetEventHandler` slot `+0x2158` resolves to wrapper `0x141625C40`; it conditionally invokes an optional CTRLobbyUI listener and independently merges the second map/footer values into Client global state. It also posts MissionMsgDispatcher type-1 pairs `(48,1),(27,1),(28,1),(93,1)`. Those IDs belong to Client mission/condition state, not RoomKinds.
- Current populated Server serializer is structurally incompatible after the first three row fields: it writes rewardLevel as nestedCount and does not emit the nested BYTE-pair list / trailing BYTE / second map grammar. The empty branch's three DWORD zeros match the two footer DWORDs plus zero second-list count only. The affected user's actual procedure rowCount/value is not known from a currently available live payload.
- This is a confirmed point/reward/mission-state contract issue, but no direct evidence makes it the visibility/eligibility gate for Join_1…Join_10. Do not patch the serializer with guessed zero counts/pairs and do not insert IDs48/27/28/93 as RoomKinds.
- Detailed update: `reports/R188607/G01_R188607_PartyUserInfo_Client_Parser_vs_Server_Serializer.md` §27 (commit `f258ce5b3cf895557154dc708f4310a769b7cd10`).

## Explicitly out of scope

- GUI Manager render flags, viewport sync, Z-order, Dialog visibility, resource mounting/integrity.
- Client EXE patch/repack, resource edits, or debugger setup.
- Type155, Auction, SeasonPass and unrelated systems.

**No database mutation is justified from current Client eligibility evidence.**

## Parked separate protocol issue — Royal Rumble ChannelInfo

- raw1463/logical1811 + raw350/logical2055 is not the Atelier stage-card path. Client sender 0x1407296B0 is called from CTRCompetitionChannelRoomModeUI, whose openUI data uses gui/lobby/RoyalRumble/* and controls RumbleTime / CompetitionChannelMapListDlg.
- Client request is Int32 count + count Int32 IDs; current LobbyHandle reads only the first Int32 and discards the ID array. Client raw350 parser accepts status0 only, then reads two Int64 time fields; current Server serializer sends status1 plus three Int32 zeros, entering the Client failure callback.
- This mismatch is recorded in reports/R188607/R188607_RoyalRumble_ChannelInfo_Request_ACK_Contract_2027-01-02.md. It is a real separate compatibility issue but has no proven dependency on TypeID47 Atelier. Do not fix or source its timestamps in G01.
