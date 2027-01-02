# CURRENT G01 NEXT ACTION — Verify R188607 Schedule row-key / RoomKind status contract at runtime (2027-01-02)

**Controlling instruction:** Treat R188607 Client and game resources as complete/correct. Read Client code for business conditions, status predicates and parser contracts; compare with Server/DB. No GUI/render/resource investigation or Client modification.

## Confirmed Type47 / Atelier conditions

- TypeID47 is 2025 Atelier. `useCompetitionEvent=34` is ClientVisible; PartyType148 passes the strict Client gate `147 < PartyType < 150`.
- The ten local RoomInfo entries are Join_1…Join_10 → RoomKinds392–400/402 and maps5314/5315/80301/80302/5316/5317/5314/5314/5314/5318. The only explicit per-button Client entry rule is Join_2 running distance >=0.
- The Client builds those ten base records locally from RoomInfo. Server RoomKind data is overlaid later; PlayerCount is already populated and acknowledged for all ten RoomKinds at Min1/Max8 from the operator-applied reversible test. Do not reapply or modify those rows.
- raw207 QuickJoin is sent only after a selected Join action. AgentServer requires RoomKindInfo to create the room; the tested RoomKindInfo 54/61/3 values are candidate values, while seven Atelier MapInfo rows remain missing and block safe race start/GoalIn. Do not start a race or guess MapInfo.

## Newly confirmed raw2117 / raw381 stage-status contract

- raw2117/logical2125 Client parser `0x1407B3180` stores each row as Int32 rowId followed by three length-prefixed strings; rowId is retained at row+0x60.
- raw381/logical546 direct parser `0x140762200` writes its first Int32 to `CNetClientManager+0x9700`, and start/end timestamps to `+0x9708/+0x9710`.
- SelectMode updater `0x140D4EA20` compares Manager+0x9700 to each parsed Schedule row+0x60. It invokes per-room updater `0x140D50DD0` only for an exact row-ID match. Before this patch the Server sent raw381 key 0 while raw2117 emitted row ID1: this prevented the row from being selected.
- `0x140D50DD0` splits Schedule row string #2 on commas and checks the plain numeric RoomKindID token (example `392`) against the token list. If that token is absent, the corresponding RoomKind status processing is skipped. Therefore string #2 must carry numeric RoomKind CSV, not EndDate.
- The Client also resolves `MapImg1`…`MapImg10` from the local Join control index; those are UI control names and are not RoomKind IDs. Do not convert RoomKind392 into `MapImg392`.
- R188607 raw2117 rows now serialize as `rowId, Start, numeric RoomKind CSV, End`; non-R188607 profiles retain the previous `rowId, Start, End, Kinds` layout.
- R188607 raw381 now takes the primary row ID from `SEASON_CHANNEL_SCHEDULE_ACK.GetR188607PrimaryRowId()` (first valid override row, otherwise the same default ID1) instead of hardcoded zero. `LoginTrafficManager` passes and logs that same ID.
- Detailed report: `reports/R188607/G01_Atelier_SeasonSchedule_Client_JoinState_Contract_2027-01-02.md` (commit `92953001ce56061723c594a2a53e99ba9d56f252`).

## Next actions

1. Build AgentServer Release and restart AgentServer; do not change DB or RoomServer metadata for this test.
2. Verify same-session `R188607_NEXT_GAMEINFO scheduleRowId=...` matches `SeasonChannelSchedule row id=...` and that the raw2117 second string is the numeric RoomKind CSV.
3. If the Client stage status still does not update, continue tracing only the remaining predicates inside `0x140D50DD0` and correlate the exact RoomInfo record fields to the data consumed. Do not infer required token strings from control names alone.
4. Keep raw1453 TodayGame, raw327 PartyUserInfo nested mission/global state, raw991 ranking RoomList and raw350 Royal Rumble separate unless a direct Client data dependency is proven.
5. Only after one false/missing predicate is identified should a minimal R188607 Server/DB correction be considered. Any tunable event parameters need a separate detailed report.

## Keep protocol paths separate

- raw2117: SeasonChannelSchedule row list and numeric RoomKind allowlist.
- raw381: separate schedule row selector plus hour bounds; the first DWORD must match the raw2117 row ID.
- raw694: PlayerCount Min/Max map for post-selection room status/QuickJoin.
- raw207: selected-stage QuickJoin request.
- raw1453: TodayGame nested parser defect remains unlinked to the ten Join eligibility condition.
- raw327: PartyType gate and EventType34 point pair are proven; populated nested mission/global state is a separate serializer contract issue.
- raw1015 is the ranking-page SearchBt request, unrelated to Atelier. raw1463/raw350 is Royal Rumble, parked separately.

## Existing evidence to reuse

- Jan 2 same-connection PartyUserInfo PartyType148, SeasonChannelSchedule row id1 / full RoomKinds, PlayerCount ACK with the ten rows, PartyInfo and TodayGame request sequence.
- Detailed reports:
  - `reports/R188607/G01_Atelier_RoomInfo_Entry_Eligibility_Conditions_2027-01-02.md`
  - `reports/R188607/G01_Atelier_SeasonSchedule_Client_JoinState_Contract_2027-01-02.md`
  - `reports/R188607/G01_Atelier_TodayGame_ACK_Client_Condition_Contract_2027-01-02.md`
  - `reports/R188607/G01_R188607_PartyUserInfo_Client_Parser_vs_Server_Serializer.md`
- Do not request duplicate logs until the current build/runtime capture can discriminate the row ID and numeric RoomKind string fields.

## Explicitly out of scope

- GUI Manager/render flags, viewport sync, Z-order, dialog visibility, resource mounting or integrity.
- Client EXE patch/repack, resource edits or debugger setup for the user.
- Type155, Auction, SeasonPass and unrelated systems.

**No DB mutation is justified from the current Schedule contract evidence.**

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
