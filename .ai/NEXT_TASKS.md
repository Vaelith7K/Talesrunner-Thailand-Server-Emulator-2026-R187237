## CURRENT G01 NEXT ACTION — run reversible Atelier Kind19 UserInfo visibility test (2027-01-01)

**New proof:** User's Navicat outputs show EssenNewSeasonPass only has active Kind12/13/14. No Kind19 row exists. UserNum1 has no Kind19 point/reward rows. Current UserInfo query returns exactly 12/13/14; handler converts Group0 to1. This exactly explains the existing raw1330 ACK payload100 = 10-byte header +3×30-byte rows.

Client resources confirm Atelier Kind19/Group1, with ticket mapping Free132379 / Plus132380 / CompetitionEventType34. Do not assume fdSourceItemNum=386 from HARVEST_ITEM_TYPE386. Unknown nullable config values are not set.

Files:
- Apply (test only): `database/diagnostics/G01_Atelier_NewSeasonPass_Kind19_Apply_Test.sql`
- Rollback: `database/diagnostics/G01_Atelier_NewSeasonPass_Kind19_Rollback_Test.sql`
- Full proof: `reports/R188607/G01_Atelier_Kind19_Database_Absence_and_UserInfo_Visibility_Test_2027-01-01.md`
- Handler now uses `R188607DiagnosticLog.Write("SEASONPASS_USERINFO_ROWS", ...)` to report Kind/Group/flags/times without changing ACK.
- Acceptance assertion updated but not run.

Next:
1. Back up DB/table.
2. Run Apply_Test SQL in one Navicat session; return all result sets. Gate must say 0 existing Kind19 / 3 matching active template rows / 0 triggers; inserted_rows=1; ledger_rows=1.
3. Build/restart latest Server and open SeasonPass once.
4. Confirm structured log reports 4 rows including `19/1:free=0:plus=0` and raw1330 payloadBytes130. This proves sub-UI data visibility only.
5. Observe SeasonPass sub-UI. Keep root/child GUI readiness and whole Event blank symptom separate.
6. Roll back with paired SQL after testing unless deliberately retaining this config.

No user progress/reward rows are fabricated. Do not guess fdResettable/fdSourceItemNum/fdPoint/fdRewardCondition. No DB data changed by this work.

---
## CURRENT G01 NEXT ACTION — verify Atelier Kind19 inside Season Pass UserInfo ACK (2027-01-01)

Runtime ACK raw1330/logical1723 was submitted twice at payloadBytes=100. Existing serializer makes this exactly 3 rows (10-byte header + 3×30-byte rows); the historical packet log does not show their Kind IDs.

The current Server query returns Kind19 only if `EssenNewSeasonPass.fdUsePeriod=1` or this user has `UserNewSeasonPassPoint.fdPoint IS NOT NULL`; it always keeps fallback Kinds12/13/14. The Client Atelier Season Pass resource is Kind19/Group1. Do not infer the 3 rows are the legacy 12/13/14 without reading them.

Changes already committed:
- R188607-only pre-ACK diagnostic reports count and Kind/Group/Free/Plus/StartMs/EndMs. It does not change packet bytes.
- Test `tools/tests/r188607_new_season_pass_userinfo_acceptance.js` asserts diagnostic presence (not run).
- SQL `database/diagnostics/G01_Atelier_NewSeasonPass_UserInfo_ReadOnly.sql` (6 SELECT result sets, @UserNum=1).
- Report `reports/R188607/G01_Atelier_SeasonPass_UserInfo_ACK_RowCount_and_Kind19_Filter_2027-01-01.md`.

Next:
1. Deploy/run the current Server diagnostic-only change, then inspect the new log's SeasonPass UserInfo row summary.
2. Execute all six SQL result sets in Navicat and compare active Kind19 / user point / reward-state fields.
3. Client parser regards Free/Plus byte true only when exactly 1; inspect DB field values before any conversion change.
4. Keep native Root / SelectMode / Sylinder loader checkpoints separate; a missing Kind19 would affect SeasonPass substate, but is not proof that the whole Atelier page is blank.

Do not change ACK wire contract, inclusion predicate, DB rows or opcodes before evidence.

---

## CURRENT G01 NEXT ACTION — validate the TR Auction command-5 data source (2027-01-01)

- Latest runtime receives raw2170 with map=False and 7-byte decrypted payload at 01:30:55.989. This is expected special routing; do NOT map raw2170 into the shared table.
- Client TypeID47 init calls `CNetClientManager::request_GetAuctionInfo` at 0x14016D07C. Builder 0x140759B70 emits outer raw2170 and nested command4 with no args. The common call is reached whether the Parent Sylinder child is absent or child setup succeeds.
- Client expects ACK command5 parsed as: status:int32; optional int64 only for status1/6; state:int32; time:int64. Exact value semantics and time domain are not proven.
- Server `TRAuctionR188607Handle` deliberately captures command4 without ACK5. This leaves Auction data uninitialized but is not proven to blank entire Atelier page.

**Next**
1. Run every result set in `database/diagnostics/G01_Atelier_TR_Auction_Data_Model_Discovery_ReadOnly.sql` against active DB in Navicat.
2. Continue analysis of Client callback at vtable slot +0x3340 for status/state/time semantics.
3. Implement only after the DB model and Client parser semantics agree; never guess status0/zero values.
4. Next Client test must show raw2170 command4 capture and command5 response. Keep TypeID47 root/child GUI readiness checks separate.

Report: `reports/R188607/G01_Atelier_TR_Auction_GetAuctionInfo_Runtime_and_Client_ACK_Contract_2027-01-01.md`.

---

## G01 blocker correction — PartyType 148 already passes TypeID47 gate (2027-01-01)

Do not change PartyUserInfo ACK, PartyType, opcode map, PlayerCount or Season Schedule for this gate.
- TypeID47 writes lower/upper bounds 147/150 at owner+0x1EC/+0x1EE (DWORD value 0x00960093).
- Client gate reads manager+0x9788, rejects <=147 (jle) and >=150 (jge); therefore only 148 and149 pass.
- Existing server ACK evidence is PartyType=148/SubPartyType=0; Client parser reads that PartyType into the exact field that the gate checks. Gate is passed by current test value.
- Next is Root loadGUI return and readiness, then SelectMode and Sylinder loader return/null outcomes. Follow `reports/R188607/G01_Atelier_TypeID47_Strict_PartyType_Window_Proven_2027-01-01.md` and `reports/R188607/G01_Atelier_Native_GUI_Load_Pipeline_and_Format_Gates_2027-01-01.md`.

---

## CURRENT G01 NEXT ACTION — instrument Client Atelier GUI load gates (2027-01-01)

**Do not patch Parent routes yet.** TypeID47 supplies Root, SelectMode and Sylinder paths directly in native code. The old Parent SubDlgRouteJ/N values to 2024 Nightmare are static facts, not confirmed causal for this path.

Research resource facts:
- Parent blob `5282d6ebec169a4de6b76452642d3c81837b2216`; SelectMode `c6bdd72e24dea33d10919ac6c2435a5c26891358`; Sylinder `11a812345b23471a2e1f31dc38959a283b0ac932`.
- All are TRGUIDescFile version6 at file offset0x34; root names at0x4A; first control type Dialog. SelectMode contains Join_1..10 / DisJoin_1..10; Sylinder contains TierImg, TierName, MyAtelierBtn.

Native failure gates in Client SHA256 `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`:
- Outer GUI loader 0x1413E1CA0 -> 0x1416EBC10.
- Description loader checks TRGUIDescFile and rejects version >6 (message VA 0x141F61310).
- Control/root validation 0x1416EC020 distinguishes no controls (diag0x2A / VA0x141F612B0) from not a dialog (diag0x2B / VA0x141F612E0); parser wrapper VA0x141F61338.
- Outer UI error `CTRUserInterface::loadGUI failed! %s` VA0x141F1B0A8.
- TypeID47 direct calls: Root 0x140D3F5AC (then inspect owner+0x30 and ready helper0x140D3FFF0); SelectMode 0x140D4DEFA (inspect RAX/null branch at 0x140D4DF06..09); Sylinder 0x1400C4730 (inspect RAX / owner+0x248).

Next test: one Client run with breakpoints/log capture at those 3 calls; record return pointer, storage/null branch, Root readiness, and any three parser error messages. If a loader fails, compare the exact installed GUI/package resource bytes before any change. After all dialogs ready, click Join_1 and capture raw207; then and only then unblock QuickJoin/RoomKind/MapInfo.

No DB/ACK/PartyType/PlayerCount/Schedule edits for this task. Do not use public GUITool for binary resource rewriting; it does not preserve unknown properties.

Detailed report: `reports/R188607/G01_Atelier_Native_GUI_Load_Pipeline_and_Format_Gates_2027-01-01.md`.
Previous Parent route offsets report: `reports/R188607/G01_Atelier_Parent_Route_Binary_Offsets_and_GUI_Loader_Proof_Boundary_2027-01-01.md`.

---

## CURRENT G01 NEXT ACTION — capture Atelier root and direct child GUI loader outcomes (2027-01-01)

**Priority correction:** Parent route mismatch is byte-proven but its role in the TypeID47 runtime path is not. Do not patch `SubDlgRouteJ/N` solely from the static Research file.

- Research Parent blob `5282d6ebec169a4de6b76452642d3c81837b2216`: `SubDlgRouteN` at key offset 1336 -> old 2024 Nightmare Sylinder path at 1349; `SubDlgRouteJ` at key offset 1660 -> old 2024 Nightmare SelectMode path at 1673. Both path payloads carry a trailing 0x03 marker.
- Correct Atelier SelectMode blob `c6bdd72e24dea33d10919ac6c2435a5c26891358` has Join_1..Join_10 / DisJoin_1..DisJoin_10.
- Correct Atelier Sylinder blob `11a812345b23471a2e1f31dc38959a283b0ac932` has TierImg, TierName and MyAtelierBtn.
- Client SHA-256 `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`:
  1. Root loadGUI call: 0x140D3F5AC -> 0x1413E1CA0. Inspect RAX, owner+0x30 and readiness helper 0x140D3FFF0 (bit1 of root+0x18).
  2. SelectMode loadGUI call: 0x140D4DEFA -> 0x1413E1CA0. Inspect caller and RAX; its return is stored at [r13+0x10] and null-tested immediately after.
  3. Sylinder loadGUI call: 0x1400C4730 -> 0x1413E1CA0. Inspect RAX / returned pointer.
- Installed Parent bytes were not present in Library (full 413-item listing); Research blob is not proof of the exact installed Client file.
- Do not use the incomplete public GUITool to rewrite a production GUI file: KnownKeys omits SubDlgRoute and SaveGui reconstructs a new file. TRTools 0.1.0 is a possible newer GUI/PKG editor, but its publisher claims have not been independently validated in this work.
- Only after runtime proves a Parent route is consumed, prepare a reversible patch using a byte-preserving tool and compare output/untouched regions. Then verify SelectMode Join_1..Join_10; click Join_1 and capture raw207. Keep QuickJoin/RoomKind/MapInfo work after raw207.
- No Server/DB/ACK/PartyType/PlayerCount/Schedule changes for this task.
- Report: `reports/R188607/G01_Atelier_Parent_Route_Binary_Offsets_and_GUI_Loader_Proof_Boundary_2027-01-01.md`.

---

## CURRENT NEXT G01 ACTION — correlate pre-Lobby raw957 with raw327 PartyType write (2027-01-01)

Static PartyType path is decoded:
- LOGIN_OK raw2 parser `0x1407902C0` writes manager+0x9788, but current `LoginUserInfo.cs` sends zero in that slot.
- Outer scene-entry `0x1415D9890` sends raw957 at `0x1415DA0C8`, before CTRLobbyUI is initialized at `0x1415DA10E`.
- raw327 PartyUserInfo ACK / logical358 enters parser `0x14079CC00`; after status=0 it writes PartyType at `0x14079CC5D` and SubPartyType at `0x14079CC72`.
- TypeID47 root loader `0x140D3F510` checks PartyType 148/149 before loading root. Its own raw957 at `0x140D3F737` is only a post-load refresh.

**Next exact test:** in one fresh session correlate (a) raw957 sender/caller at `0x1415DA0C8`, (b) Server PartyUserInfo response and PartyType148, (c) Client raw327 parser entry and PartyType immediately after `0x14079CC5D`, (d) click EventChannelBtn and builder `0x14123F886`, and (e) TypeID47 gate `0x140D3F574`. If gate sees 148/149, stop treating PartyType as blocker and inspect loadGUI return/readiness. Do not modify LOGIN_OK guard bytes, DB PartyType, ACK body, Schedule, PlayerCount or MapInfo from static evidence.

PartyUserInfo non-empty nested-row parsing is a separate audit because Client stores PartyType before entering the nested rows.

Report: `reports/R188607/G01_Atelier_TypeID47_PartyType_Login_and_Lobby_Bootstrap_2027-01-01.md`.

---

## CONFIRMED GATE UPDATE — TypeID47 requires useCompetitionEvent=34 (2027-01-01)

At Client predicate `0x141058C50`, TypeID47 takes the setting lookup branch at `0x141059022`, reads literal key `useCompetitionEvent` (VA `0x141CD8B38`) from `manager+0x93C8`, and accepts only value `0x22` = 34 at `0x141059287–0x14105928A`. Supplied runtime evidence already has `useCompetitionEvent=34`; this specific gate should pass. Do not spend more time treating this predicate as the likely blank-root cause. It proves only pre-factory TypeID47 eligibility, not successful Atelier root GUI/data loading.

The remaining pointer identity issue is unchanged: at `0x14123CA78`, RCX (owner+0x2D00) is stored to builder+0x18, but it has not been proven equal to global `0x142B40AD0`.

---

## CURRENT NEXT G01 ACTION — prove EventChannelListInfo owner pointer identity at runtime (2027-01-01)

The Client-first trace now proves the handoff from Lobby UI owner to the generic Event Channel builder, but not the origin/identity of the owner source pointer.

- Resource row: `script/EventChannelListInfo.txt` → `2025Atelier,45,47`.
- Parser startup: `0x14123BB47 → 0x141058AB0 → 0x141057C20`; result stored at global `0x142B40AD0`.
- UI handoff: `0x14123CA65` reads owner+0x2D00; `0x14123CA6C` reads builder at owner+0x2C80; `0x14123CA78` writes source into builder+0x18.
- Builder: `0x1410620D0` walks 0x28-byte rows (TypeID at +0, control name at +8); TypeID47 factory is `0x141059330 → 0x14105ACA0 → 0x14016BB50`.

**Do not assume** owner+0x2D00 is pointer-identical to global `0x142B40AD0`. Full Client disassembly shows only startup initialization plus two callback dispatches as direct global references; no non-null direct store to owner+0x2D00 was located. Its vector/tree layout does match the parser output shape.

**Next exact work:** break at `0x14123CA78` while opening Event Channel and compare RCX (owner source), RAX (builder), and `[0x142B40AD0]`; then confirm `[RCX+0x18]` at `0x1410620D0` and inspect the TypeID47 row at `0x1410621B0`. If no runtime debugger is used, continue static hunt for a bulk/indirect writer to owner+0x2D00; do not close the identity edge on layout similarity alone.

Report: `reports/R188607/G01_Atelier_EventChannelListInfo_to_TypeID47_Builder_Dataflow_2027-01-01.md`.

Do not modify Server, DB, opcode maps, Schedule, PlayerCount, PartyType, ACK bodies or Client resources from this result. No raw207 exists yet; keep room start/GoalIn blocked by the seven missing Atelier tblMapInfo rows.

---

## CURRENT NEXT G01 ACTION — capture TypeID47 Client GUI loader outcomes (2027-01-01)

**New static Client result:** TypeID47 explicitly loads the Atelier parent and dedicated Atelier child files. Do not change the Server or patch the parent .gui's old SubDlgRoute strings until the actual loader result is known.

- Root `gui3/2025_Atelier/Lobby/2025_Atelier_Lobby.gui`: `0x14016BB50` stores the path; `0x140D3F510` calls `0x1413E1CA0` after the PartyType strict interval 147 < value < 150 and stores the root at +0x30.
- SelectMode `gui3/2025_Atelier/Lobby/2025_Atelier_SelectModeDlg.gui`: passed to `0x140D4DA10`, then controller `0x140D4DE80` directly calls `0x1413E1CA0`.
- Sylinder `gui3/2025_Atelier/Lobby/2025_Atelier_Lobby_SylinderDlg.gui`: passed from Type47 initialization to `0x1400C46F0`, which directly calls `0x1413E1CA0`.
- The Client loader includes diagnostics `CTRUserInterface::loadGUI failed! %s`, `no controls.`, `not a dialog.`.

The stale 2024 Nightmare paths in the Research parent `SubDlgRouteJ/N` remain confirmed, but are not proven to drive the traced TypeID47 direct load path. Do not patch them based on static mismatch alone.

### Next steps

1. During a fresh R188607 Client login and selection of 2025Atelier, capture Client-side log/debug output containing any of the exact loadGUI diagnostics. Distinguish root failure from SelectMode/Sylinder failure.
2. Verify the exact installed GUI resource package. The available `GameLauncher.zip` was inspected and contains only launcher project/source and a demo video, not the game GUI resource pack.
3. If root fails, verify the installed root path/file and generic resource-provider outcome. If root loads but one child fails, verify that specific dedicated Atelier child file and its dialog/control names. Only then prepare a reversible resource correction.
4. Do not change Server PlayerCount, Schedule, PartyType, ACK serializers or EventChannelRenewal handlers. Existing diagnostics already show all ten PlayerCount rows; no raw207 was seen.
5. Once SelectMode is visible, test Join_1 once and capture raw207 (RoomKind392 / Map5314). Do not investigate QuickJoin before raw207 exists. Do not Ready/start/GoalIn while the seven Atelier MapInfo rows remain missing.

Detailed Client trace: `reports/R188607/G01_Atelier_TypeID47_Root_GUI_Load_and_Direct_Child_Controllers_2027-01-01.md`.

---

## CURRENT NEXT G01 ACTION — trace Atelier Lobby root load, not just its child routes (2027-01-01)

**Clarification:** The user's “Lobby Event page” is indeed the 2025 Atelier Lobby root when TypeID47 has been selected. There are distinct preceding and nested GUI layers:

1. Normal Lobby `EventChannelBtn` → generic chooser `LobbyChannelDlgEvent.gui`.
2. Chooser entry `2025Atelier,45,47` → TypeID47 / `CTRWinterChannel2025Dlg` → Atelier root `2025_Atelier_Lobby.gui`.
3. Inside that root, `SelectMode` and `Sylinder` are subdialogs.

The Research selector has two active serialized `2025Atelier` ImageButton records and catalogue row `2025Atelier,45,47`. The TypeID47 initializer `0x14016BEB0` builds the Atelier root prefix and loads `Atelier_roominfo.txt`. The parent resource itself embeds old Nightmare child routes for SelectMode and Sylinder, despite dedicated Atelier child files existing.

**Do not overstate the result:** the child-route defect is real in Research, but it does not prove the Atelier root page itself fails to load. Installed Client resource identity and root load outcome remain unverified. EventChannelRenewal is a separate 2022/2023 UI family.

### Next steps

1. Continue from TypeID47 root initializer `0x14016BEB0` → helper `0x140D47BD0`; establish the exact root GUI load result and the generic `SubDlgRouteJ/N` loader path. Preserve the open TypeID47 member `+0x78` writer.
2. Keep the selector's visible-control registration and `2025Atelier` row-selection handoff as a separate open edge; do not invent a click callback.
3. Do not edit/repack Client assets until the installed package/resource version is identified. The Research path mismatch may require a reversible Client resource correction only after confirming that same parent resource is loaded.
4. Do not change Server PlayerCount, Schedule, PartyType, ACK serializers, or EventChannelRenewal handlers for this UI-layer ambiguity. The current diagnostics already show PlayerCount rows loaded and there was no RX raw207.
5. Once the correct Atelier SelectMode child is actually visible, click Join_1 once and capture raw207 (RoomKind392 / Map5314). Do not diagnose QuickJoin before that request exists. Do not start/Ready/GoalIn while the seven Atelier MapInfo rows remain missing.

Detailed synthesis report: `reports/R188607/G01_Atelier_Lobby_Event_Layered_Route_Clarification_2027-01-01.md`.

---

## CURRENT NEXT G01 ACTION — validate/fix Atelier SelectMode GUI route before another QuickJoin test (2027-01-01)

**This supersedes the immediate raw207-click task until the map-selection dialog is actually available.**

### Client resource finding

Research R188607 main revision `b3d8e191e06aadc5932c1b74cd3066180571bceb`:

- Parent `gui3/2025_atelier/lobby/2025_atelier_lobby.gui` blob `5282d6ebec169a4de6b76452642d3c81837b2216` embeds:
  - `SubDlgRouteJ SelectMode` → `gui3/2024_nightmare/lobby/2024_nightmare_selectmodedlg.gui`.
  - `SubDlgRouteN Sylinder` → `gui3/2024_nightmare/lobby/2024_nightmare_lobby_sylinderdlg.gui`.
- Correct Atelier SelectMode exists: blob `c6bdd72e24dea33d10919ac6c2435a5c26891358`, internal name `2025_Atelier_SelectModeDlg`, Join_1..Join_10.
- The referenced Nightmare SelectMode is internally named `2021_EmotionIsland_SelectModeDlg`, contains Join_1..Join_9 and Ghost buttons.
- Correct Atelier Sylinder exists: blob `11a812345b23471a2e1f31dc38959a283b0ac932`, internal name `2025_Atelier_Lobby_SylinderDlg`, controls TierImg/TierName/MyAtelierBtn. The referenced Nightmare child is internally named `2023_Blossom_Lobby_SylinderDlg` and contains SeasonPass/Gauge controls instead.

This is static resource mismatch evidence. Do not claim the installed Client necessarily loads these exact bytes until the installed package is verified/repacked.

### Latest live Server evidence

User's `diagnostics-20270101.log`, connection `4495418a-000001`:
- TypeID47 ServerSetting is ClientVisible with `useCompetitionEvent=34`.
- PartyUserInfo ACK body reports PartyType148 / EventType34.
- Schedule ACK contains RoomKinds392–400/402.
- PlayerCount cache count45 contains all ten Atelier RoomKinds with Min1/Max8.
- PlayerCount logical1624/raw694 payload is 550 bytes; decoding all 45 records confirms the same ten rows as (1,8).
- 64-event connection history contains no RX raw207 / logical QuickJoin. No room-entry handler failure was observed in this run.

Earlier controlled DB tests applied/read back RoomKindInfo 392–400/402 as GameMode54 / Channel61 / PlayMode3. This is a reversible historical-family candidate test, not direct recovered production data. The current log does not independently expose each RoomKindInfo cache tuple. All seven Atelier tblMapInfo rows remain missing; do not Ready/start/GoalIn.

### Next steps

1. Validate the installed Client package. The SelectMode parent route should target the Atelier-specific SelectMode file, not the Nightmare file. The parent Sylinder route should likewise target the Atelier-specific Sylinder file.
2. Do not alter PlayerCount, Schedule, PartyType, ACK serializers, or add EventChannelRenewal ACKs for this symptom.
3. Once the correct SelectMode dialog is loaded and Join_1 is visibly selectable, click Join_1 only. Capture raw207 body: RoomKind392, Map5314, three option bytes and final MaxUser; correlate AgentServer / RoomServer create/enter result.
4. Only after room creation/entry is verified should MapInfo be addressed. Do not Ready/start/GoalIn while the seven tblMapInfo rows are absent.

Detailed reports:
- `reports/R188607/G01_Atelier_Client_GUI_Route_Check_2027-01-01.md`
- `reports/R188607/G01_Atelier_PlayerCount_UI_Eligibility_Parameters_2026-12-31.md`

## CURRENT NEXT G01 ACTION — correlate one Atelier Join click with raw207 and RoomKind creation

The user's 15:59 → 16:00 test proves the raw381 ScheduleInfo label returns to the current-hour display. It does not open maps. raw381 is only the timestamp/UI label path.

Native Client evidence:
- CTREventChannelSelectModeDlg vtable VA 0x141E8A360; slot +0x28 → 0x140D4F630.
- This method queries MaxUser through 0x140D530A0 and calls the raw207 QuickJoin builder 0x140739F50.
- The raw207 body contains RoomKindID, three option bytes, MapNum and MaxUser. This is distinct from raw220 PartyJoin.
- Dedicated report: reports/R188607/G01_Atelier_QuickJoin_and_RoomKind_Server_Blocker_2026-12-31.md.

Server-side blocker if raw207 is received:
- RoomHolder.LoadRoomKindInfo loads RoomKindIDs via usp_getRoomKindID.
- TryCreateRoomForQuickJoin refuses empty-room creation if the requested RoomKind is missing from RoomHolder.RoomKindInfos, then logs Invalid RoomKind ID.
- User's DB output has no RoomKind 392–400/402 rows and no enabled PlayerCount rows for those IDs.
- Existing 381–386 values GameMode54/Channel61/PlayMode3 are not proven values for Atelier. Do not copy them blindly.

Next evidence:
1. Trigger one visible Atelier Join button (single stage, e.g. Join_1) and capture the same-session RX raw207 / logical QuickJoin line and the following AgentServer lines.
2. If no raw207: continue Client GUI control binding/visibility; DB rows cannot fix an unissued request.
3. If raw207 then Invalid RoomKind ID: the missing essenroomkindid row is the immediate failure. Need proven GameMode/Channel/PlayMode values before making a reversible seed.
4. If room creation forwards: follow RoomServer response, then MapInfo loading for the exact MapNum.

Do not change ScheduleInfo/raw381, raw2117, PartyType, row ID, date bounds or DB metadata by guess.

---

## CURRENT NEXT G01 ACTION — trace 2025 Atelier child GUI routes into Type47 +0x78

New confirmed resource finding (Research main):
- Parent `gui3/2025_atelier/lobby/2025_atelier_lobby.gui` (blob 5282d6ebec169a4de6b76452642d3c81837b2216) embeds:
  - `SubDlgRouteJ SelectMode` → `gui3/2024_nightmare/lobby/2024_nightmare_selectmodedlg.gui`
  - `SubDlgRouteN Sylinder` → `gui3/2024_nightmare/lobby/2024_nightmare_lobby_sylinderdlg.gui`
- Correct 2025 children exist alongside it:
  - SelectMode blob c6bdd72e24dea33d10919ac6c2435a5c26891358, Join_1…10, WinLose_Dlg1Copy.
  - Sylinder blob 11a812345b23471a2e1f31dc38959a283b0ac932, MyAtelierBtn/TierName/TierImg.
- Wrong Nightmare SelectMode dialog internal name `2021_EmotionIsland_SelectModeDlg`, only Join_1…9. Wrong Sylinder dialog internal name `2023_Blossom_Lobby_SylinderDlg`, lacks MyAtelierBtn.

Native callback dependency:
- Type47 vtable 0x141CDA0D0 slot +0xC0 → thunk 0x140D412A0; it loads Type47+0x78 and drops the Schedule callback if null.
- Non-null path reaches 0x14020C0F0, which uses the nested GUI object and resolves Win%d, Lose%d, Alarm%d/Alarm, Mission%d, RewardBtndis and ObjectView controls.
- Concrete +0x78 writer/object still unknown.

**Next exact work:** trace the Type47 parent `2025_Atelier_Lobby.gui` loader and generic `SubDlgRouteJ/N` instantiation to establish whether the embedded old paths are consumed, then locate the setter for Type47+0x78. Only after confirming literal consumption prepare a reversible resource correction to the correct two Atelier child paths. No speculative GUI or Client binary patch.

Detailed report: `reports/R188607/G01_Atelier_SelectMode_Resource_Route_Mismatch_2026-12-31.md`.

Server-side parallel discriminator remains the new R188607 `logicalPayloadHex` trace from commit 0617cef6407481059cbec3ab723bf89e71f07059; request one full trace only after AgentServer rebuild/restart. Do not touch DB, RoomKinds, PartyType, row ID or dates.

---

## CURRENT NEXT G01 ACTION — verify Client-visible useCompetitionEvent=34 before more raw2117 work

User reports Atelier Join_1..Join_10 stage buttons are still hidden after the ID-first Schedule ACK retest.

Client R188607 binary SHA-256: `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`.

Exact Client pre-factory gate:
- `0x1410620D0` calls `0x141058C50` for each descriptor TypeID before factory `0x141059330`.
- TypeID47 looks up `useCompetitionEvent` in CNetClientManager+0x93C8, calls CRT `atoi`, and requires 34 at `0x141059287`.
- A false predicate skips TypeID47 construction before the Atelier dialog can proceed.

Important current Server source behavior:
- `ServerSettingHolder.LoadServerSettingInfo()` adds an R188607 memory-only Client-visible `useCompetitionEvent=34` only when the DB has **no matching row**.
- Any explicit DB row suppresses this fallback. If the row is `fdOnlyServerSetting=1), raw193 omits it. If Client-visible but its value does not parse to 34, the Client predicate fails.
- Server log `activeEventType=34` alone does not establish Client visibility.
- Per-login source diagnostic already exists: `TraceR188607Type47ServerSetting` with state/source/value/fdOnlyServerSetting/clientWireSettingCount/logical1200→raw193/packetBytes.

New additions:
- Read-only Navicat query: `database/diagnostics/G01_Type47_useCompetitionEvent_ClientVisibility_ReadOnly.sql`.
- Acceptance: `tools/tests/r188607_type47_use_competition_event_setting_acceptance.js`.
- Workflow step added in `.github/workflows/r187237-room-compat-build.yml`.
- V8 exact-source harness: PASS 19/19; no native Node/Actions/Release/live test.
- Full evidence: `reports/R188607/G01_TypeID47_useCompetitionEvent_raw193_gate_2026-12-31.md`.

**Next runtime evidence:** one fresh R188607 login with the AgentServer branch build, preserving:
`TraceR188607Type47ServerSetting profile=... connection=... key=useCompetitionEvent state=... source=... value=... fdOnlyServerSetting=... clientWireSettingCount=... logicalOpcode=1200 expectedRaw=193 packetBytes=...`

Decision:
1. `ServerOnly` or value not parsing to 34 → inspect the read-only SQL result and make an explicit, profile-safe correction only after confirming the existing row.
2. `ClientVisible`, value 34 → this Server preflight source is correct. Verify raw193 TX translation and Client raw193 receive/map-complete (+0x93D0) before `0x1410620D0). If passed, follow LobbyChannelDlgEvent root/resource and descriptor gates.
3. Do not change RoomKinds, PartyType, schedule row ID or raw2117 payload based on this gate alone.

The previous raw2117 payload-hex test remains secondary. It records the exact logical body before TX rewrite/encryption and still needs a fresh runtime capture. The raw2117 receiver +0x30/C0 callback is a separate Schedule/status UI route; it is not proven to create numbered Join buttons. Stage Join_1..Join_10 actions are QuickJoin raw207.

---

## CURRENT NEXT G01 ACTION — verify actual raw2117 bytes before Client listener work

User reports Atelier stages remain absent after the ID-first Serializer retest. The earlier 93-byte size is not proof of byte order: ID-first and strings-first rows have the same total length.

New trace committed:
- `ClientConnection.SendAsync` logs `logicalPayloadHex` for the R188607 SeasonChannelSchedule ACK after Tcp.Write submission.
- The hex is the original logical packet before TX opcode translation/encryption, so its first two bytes are logical 2125 (`4D-08`), not raw 2117.
- With rowCount=1 and rowId=1, expected first 12 bytes are `4D-08-01-00-00-00-01-00-00-00-13-00`.
- Acceptance test executed in V8 harness against exact GitHub-readback files: PASS 23/23; no native Node process, C# build, Actions run or deployed-client test.

**Next operator evidence:** rebuild/restart AgentServer from this branch, open EventChannel once, and capture the whole line:
`R188607 SeasonChannelSchedule TX submitted ... logical=2125 raw=2117 map=true ... logicalPayloadHex=...`

Decision:
1. If the prefix or following row fields are not ID → Start → End → RoomKinds, fix the actual running build/serializer path first.
2. If the payload is correct and the stages are still absent, stop changing Server schedule values/RoomKinds/PartyType/DB. The remaining target is Client parser/list object `CTRLobbyUI+0x2D00` listener `+0x30` and virtual callback `+0xC0`.
3. Further exact native-address work needs the matching R188607 EXE or complete IDA/Ghidra export in the active workspace; do not invent the writer or vtable from the existing frontier.

Detailed report: `reports/R188607/G01_Atelier_Post_IDFirst_Hidden_Stage_Payload_Trace_2026-12-31.md`.

---

## CURRENT NEXT G01 ACTION — 2026-12-31 raw2117 ID-first correction and listener attachment boundary

Exact R188607 Client parser 0x1407B3180 reads each Schedule row as Int32 rowId first, then Start, End and RoomKinds strings. The Server serializer is committed to this ID-first layout for all profiles; R188607/EventType34 still gates only the ten Atelier RoomKind append and diagnostics. Do not touch RoomKinds or row ID.

The parser callback chain is confirmed: parser → CNetClientManager+0x6618 slot +0x2F18 → wrapper 0x141636910 → CTRLobbyUI+0x2D00 parser/list object → attached listener +0x30 → listener virtual +0xC0.

A bounded scan of 212 CTRLobbyUI root-getter callsites found no confirmed non-null +0x30 attachment writer. Constructor 0x141058AB0 writes +0x30=null at 0x141058B64; cleanup 0x14123BC10 clears it at 0x14123BCFF. Similar store 0x1415DEDF3 belongs to different CTRLobbyUI+0x2D38 object and is a false positive. This does not prove the pointer is always null; indirect/alias/helper registration remains open.

**Next actions:**
1. Build AgentServer Release and restart.
2. Re-enter EventChannel with corrected ID-first Schedule ACK and verify whether the ten Atelier stages appear.
3. If still absent, trace the exact +0x30 listener registration/writer and concrete listener vtable +0xC0 implementation, then follow its state update to selector/TypeID47 UI.
4. Do not guess an attachment, alter PartyType/RoomKinds/row id, or change DB.

Detailed reports: G01 SeasonChannelSchedule §§14–15 and EventChannelListInfo §13.
---

## CURRENT NEXT G01 ACTION — 2026-12-31 raw2117 ID-first correction

The exact R188607 Client parser at 0x1407B3180 (binary SHA256 9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4) reads each Schedule row as:
1. Int32 rowId first;
2. Start string;
3. End string;
4. RoomKinds string.

It then stores the strings at in-memory offsets +0/+0x20/+0x40 and the buffered rowId at +0x60 (stride0x68). The previous strings-first interpretation was incorrect.

**Committed correction:** SEASON_CHANNEL_SCHEDULE_ACK.cs now writes ID → Start → End → RoomKinds for all profiles. R188607/EventType34 still exclusively controls the ten-ID Atelier RoomKind append; ServerSetting/override precedence unchanged. Acceptance test now enforces the actual Client wire order.

**Next actions:**
- Build AgentServer Release and restart.
- Re-enter EventChannel and verify the ten Atelier stages display with the corrected ID-first ACK.
- If still absent, follow parser callback: 0x1407B3180 → CNetClientManager vtable +0x2F18 → wrapper 0x141636910 → CTRLobbyUI+0x2D00 parser object → attached listener +0x30 → listener vtable +0xC0. Trace the +0x30 writer and final UI consumer.
- Do not alter RoomKinds, PartyType or row id. No DB mutation is needed for this protocol-order correction.

Detailed report: reports/R188607/G01_SeasonChannelSchedule_R188607_WireLayout_Correction_2026-12-31.md §14. The earlier 12:27 ACK send trace still proves Tcp.Write submission only; it does not prove Client parse/render.
---

## CURRENT NEXT G01 ACTION — 2026-12-31 12:27 proof (Server Schedule TX confirmed)

The 12:27:35 trace on connection 3d951507-000001 proves:
- raw957 PartyUserInfo request received;
- Type47 gate writer queued with partyType148/subPartyType0;
- complete active EventType34 row id1 with RoomKinds392,393,394,395,396,397,398,399,400,402;
- Schedule ACK reached Tcp.Write submission, logical2125/raw2117/map=true, payloadBytes93/frameBytes103.

The client then requested raw1280 PartyInfo and raw1682 TodayGame. Source dispatch maps these to Handle_GetPartyPointInfo (DB procedure-backed PartyInfo ACK) and Handle_TodayGameInfo (currently static TodayGame ACK). Their relation to stage visibility has not been proven.

**Next:** visually check whether Atelier's ten stage buttons appeared. If still absent, investigate Client raw2117 receive/parser and its downstream UI consumer, then correlate schedule row id1 and RoomKinds to the selector. Keep this separate from the existing script/eventchannellistinfo.txt / 2025Atelier TypeID47 GUI-builder research. Do not alter allowlist, PartyType, or row id. No Server Release build or native Client acceptance test is claimed by this log.
Detailed report: reports/R188607/G01_SeasonChannelSchedule_R188607_WireLayout_Correction_2026-12-31.md §13.
---

## CURRENT NEXT G01 ACTION — 2026-12-31 12:23 capture (supersedes earlier raw2117-first step)

The supplied 12:23:22–12:23:35 excerpt has no raw957, raw2116, Type47 gate writer line, or SeasonChannelSchedule TX-submitted line. This only establishes that the EventChannel schedule path is not evidenced in this excerpt; it does not establish Client rejection of raw2117.

**Capture one real EventChannel open attempt and correlate these in the same connection/session:**
1. RX raw957 / logical65 `eServer_COMPETITION_EVENT_PARTY_USER_INFO_REQ`.
2. `R188607 Type47 gate writer queued ... partyType=... subPartyType=...`.
3. `R188607 SeasonChannelSchedule TX submitted ... logical=2125 raw=2117 map=true`.

Decision:
- No raw957: trace EventChannel open/click → Client dispatcher; do not change Server ACK or RoomKinds.
- raw957 and partyType=0: Handler intentionally suppresses PlayerCount/Schedule; investigate active EventType-34 Party membership/PartyType lookup.
- raw957 and partyType>0 but no TX: verify rebuilt process and SendAsync/disconnect/exception path.
- TX appears: then capture raw2117 wire/Client receive and trace parser/UI consumer; TX log is only Tcp.Write submission proof.

Do not alter the already-complete RoomKinds row (392,393,394,395,396,397,398,399,400,402), do not guess row id, and do not change DB/opcodes/resources on this excerpt alone. Detailed evidence is report §12.
---

## LATEST AUTHORITATIVE G01 UPDATE — 2026-12-31 (Atelier stage visibility; runtime row present; ACK order corrected)

**User capture:** raw381 ScheduleInfo is good. At 12:09:29 the Server logs profileLayout=R188607 / activeEventType=34 / source=ServerSetting / id=1 / RoomKinds=392,393,394,395,396,397,398,399,400,402 / containsAtelierRoomKinds=true. autoAddedAtelierKinds=false means the user's active ServerSetting already contained all ten IDs. The tested failure is therefore not an absent RoomKind allowlist.

### New actionable source correction
- User capture follows raw957 / PartyUserInfo request; no RX raw2116 is visible in the excerpt. Current code proactively sends raw2117 from Handle_PartyUserInfo.
- Previous R188607 Handle_PartyUserInfo queue order was PlayerCount → SeasonChannelSchedule → PartyUserInfo, unlike the successful/already-member PartyJoin branches which queue PartyUserInfo first.
- Corrected R188607-only order to PartyUserInfo → PlayerCount → SeasonChannelSchedule. PartyType=0 still gets no JoinOK. Legacy behavior unchanged.
- Added post-Tcp.Write submission log in ClientConnection.SendAsync for R188607 logical SeasonChannelSchedule ACK; expected output logical=2125 raw=2117 and resolved map status.
- Acceptance JS now checks this ordering and targeted send trace. Manual workflow already includes it.
- Detail: reports/R188607/G01_SeasonChannelSchedule_R188607_WireLayout_Correction_2026-12-31.md §11.

### Next test
1. Read back latest sources/acceptance and run source assertions.
2. Rebuild AgentServer Release and restart.
3. Open Event Channel. Verify new `R188607 SeasonChannelSchedule TX submitted ... logical=2125 raw=2117` appears.
4. Check UI: do Atelier stages display after PartyUserInfo ACK is now sent first?
5. If still missing, don't change RoomKinds (already complete). Capture actual outgoing raw2117 payload / Client receive and trace callback to GUI; investigate schedule row ID semantics with evidence before changing id=1.

Separate note: logout raw1012 currently yields `usp_HuMongPickBoard_GiveItem expected 4 got 1`; parked outside active G01 stage work.
---

## LATEST AUTHORITATIVE G01 UPDATE — 2026-12-31 (PlayerCount controlled test prepared)

User returned full PlayerCount schema and historical rows. Target IDs392–400/402 absent. The table has PK fdRoomKindID and NOT NULL fdMin/fdMax/fdUse; no triggers. All ten Atelier Client room entries use TeamMode0 (Single). Spring2025 seasonal RoomKinds369–374 all used enabled 1/8/1, while Summer2025 values vary. The **1/8/1 values are a reversible controlled-test candidate, not a recovered Atelier production contract**.

Prepared:
- database/diagnostics/G01_Atelier_PlayerCount_Apply_Test.sql — inserts all ten or zero; checks no existing target rows, no triggers and ten exact RoomKindInfo rows 54/61/3; creates a separate rollback ledger.
- database/diagnostics/G01_Atelier_PlayerCount_Rollback_Test.sql — removes only unchanged 1/8/1 rows marked by the ledger; preserves the ledger for verification.

### Next operator action
Back up DB/table, run Apply in Navicat and return gate + inserted_rows + ledger count + target readback.
If all ten read back as 1/8/1:
1. Restart AgentServer and RoomServer to reload PlayerCount caches.
2. Capture PlayerCount ACK: it must contain RoomKinds392–400/402 with Min1/Max8.
3. Reopen Atelier and check all ten cards become selectable; test Join_1 room creation/entry only.
4. Do not Ready/start/GoalIn: all seven Atelier tblMapInfo rows remain absent.
Keep the rollback ledger until accepted or rolled back.

Partial Event GUI remains a separate follow-up: seven EventChannelRenewal requests are currently capture-only/no-ACK; attribute missing panels via logs and implement ACKs only from exact payload evidence.

Detailed report: reports/R188607/G01_Atelier_PlayerCount_UI_Eligibility_Parameters_2026-12-31.md.

---

## LATEST AUTHORITATIVE G01 UPDATE — 2026-12-31 (Atelier map controls disabled: PlayerCount allowlist gap)

**Screenshot diagnosis:** the Atelier page and SelectModeDlg controls are present; all ten Join cards appear grey/Preparing. The high-confidence cause is missing enabled `EssenCompetitionEvent_PlayerCount` rows for RoomKinds392–400/402. AgentServer builds `RoomKindPlayerNum` from `fdUse=1` rows and the PlayerCount ACK serializes only that list. User's old packet capture `intercept.txt` line624 shows the Client requests raw1122/logical455 and receives raw481/logical1624 with 35 RoomKind records, none Atelier. Server source comment says an incomplete list leaves event tabs with no enterable modes. Exact per-control Client state branch remains to be disassembled.

### Distinct blockers
- RoomKindInfo: applied/DB-readback verified for all ten; not yet confirmed reloaded by restarting AgentServer and RoomServer.
- PlayerCount: no rows for 392–400/402. This is the current UI allowlist gap and also supplies MinUser/MaxUser. Values are unknown; do not copy MapOption or one historical common cap.
- MapInfo: all seven Atelier map records absent; separate gameplay/GoalIn risk, not the current best-supported disabled-card cause.
- Other partial Event GUI: seven EventChannelRenewal raw requests are capture-only/no-ACK (726,799,1070,1227,1579,1797,1811). Panels depending on these remain data-incomplete. Use capture logs to attribute the exact missing panels; never send guessed ACKs.

### Next operator action
Run `database/diagnostics/G01_Atelier_PlayerCount_Schema_Preflight_ReadOnly.sql` and return all five result sets. Then establish authoritative fdMin/fdMax/fdUse for each Atelier RoomKind before any guarded PlayerCount test. Keep current RoomKindInfo rollback ledger. Once both metadata tables are ready, restart both services and verify ACK membership then Join_1. Do not Ready/start/GoalIn while MapInfo is missing.

Detailed report: `reports/R188607/G01_Atelier_PlayerCount_UI_Eligibility_Parameters_2026-12-31.md`.

---

## LATEST AUTHORITATIVE G01 UPDATE — 2026-12-31 (Atelier RoomKindInfo test applied)

**Live DB result returned by user:** guarded Apply gate was open (0 existing target rows, 0 triggers); all ten rows 392–400 and402 were inserted; rollback ledger contains ten rows; SELECT readback confirms GameMode54 / Channel61 / PlayMode3 for all ten. Name columns are blank/NULL. Status is operator-applied and DB-readback verified, not yet service/runtime or live Client verified.

### Next immediate test
1. Restart AgentServer and RoomServer to reload the startup RoomKindInfo caches.
2. Test only Atelier Join_1 (RoomKind392 / Map5314): confirm AgentServer QuickJoin creation log, RoomServer room creation/entry, and that Client enters the room.
3. Do not Ready/start/GoalIn. All seven Atelier tblMapInfo rows are absent; PlayerCount and EssenMapNumByRoomKind are not populated.
4. Keep the rollback ledger until the controlled test is accepted or rolled back. Do not run rollback now.

Detailed result: `reports/R188607/G01_Atelier_Historical_EventChannel_RoomKind_Map_Comparison_2026-12-31.md` and `reports/R188607/G01_Atelier_Server_RoomProvisioning_Parameters_2026-12-31.md`.

---

# ACTIVE NEXT TASKS — R188607

## LATEST AUTHORITATIVE G01 UPDATE — 2026-12-31 (Control MapInfo comparison complete)

**This supersedes the prior instruction to run the control-map comparison.** User returned the result; all six Summer control maps exist in `tblMapInfo`, while all seven Atelier maps remain absent.

### Live DB comparison
- Summer control MapInfo rows:
  - 5308: fdRuleType1, fdRewardType1, Goal20, PlayMode3, LimitLapTime20000, MapRuleType=/normal.
  - 5309: same as 5308.
  - 5310: fdRuleType45568, fdRewardType4, Goal20, PlayMode2, LimitLapTime20000, MapRuleType=/crowd_team_goal_more/assault_default_attr/royal_rumble/hit_and_death.
  - 5311: fdRuleType1, fdRewardType1, Goal20, PlayMode3, LimitLapTime20000, MapRuleType=/normal.
  - 80201/80202: fdRuleType64, fdRewardType1, Goal20, PlayMode1, LimitLapTime105000, MapRuleType=/boss_hunt.
  - All six: CanTimeAttack1, StartType1, RewardLengthRate10, FullRewardLengthRate10, LimitRewardMultipleRate1, Overhead1. fdKind blank; MapName columns arrived mojibake.
- No tblMapInfo rows for Atelier maps 5314, 5315, 80301, 80302, 5316, 5317, 5318. This is a missing Atelier map metadata set, not a total absence of Summer Event Channel map metadata.
- No Atelier rows were returned from EssenRoomKindAttr or EssenMapEvent; EssenMapNumByRoomKind only contained Summer mappings381–386. useMapNumByRoomKindIDCheck=false.

### Client/DB mapping proof
- Research Summer2025 roominfo blob `a85cc7650c3b919fa222040544680dd09d0ddc05`: Client fdRoomMode318–323 for RoomKinds381–386; live Server DB GameMode for those kinds is54, Channel61, PlayMode3. fdRoomMode is not Server GameMode.
- Atelier roominfo blob `e4de55a02815115cf80631a8c03d3fd855dd3290`: fdRoomMode392–402; this must not be copied to Server GameMode.
- MapOption resource blob `a21bcd5dc3ba424eda1fa9fac06cc0441c7214dc`: fdNum392 points to Map5313 and fdNum393 to Map98035, while Client Atelier RoomKind392/393 map to5314/5315. fdNum is not a RoomKind FK.
- For Summer control Map5308, MapOption Min/Max=8/8 but Server RoomKind381 PlayerCount Min/Max=4/8. MapOption Min/Max cannot be copied directly to PlayerCount.
- Client gamemoderule blob `cb38cb09aa3a1a34ef2353a5c8ff0e15694f27e6`: 80301/80302→RuleNum117; 5317→RuleNum118. These are Client rule values, not proven Server tblMapInfo fdRuleType/fdMapRuleType.
- Do not transplant any Summer MapInfo, RoomKind, or PlayerCount values to Atelier.

### Immediate blockers and next step
- AgentServer still cannot load Atelier RoomKindInfo because essenroomkindid has no 392–400/402 rows. Empty-room QuickJoin and normal MAKE_ROOM fail closed at that lookup.
- Exact Server RoomKind GameMode/Channel/PlayMode, PlayerCount Min/Max/Use, and Atelier MapInfo fields remain unproven.
- Run `database/diagnostics/G01_Atelier_MapOption_RoomKind_Routine_FK_ReadOnly.sql` to inspect stored routine references, declared foreign keys, triggers, and full table DDL. Check whether any DB-level relationship explicitly maps MapOption to RoomKindInfo/PlayerCount. The SQL is read-only; routine metadata can be incomplete without privileges.
- Parameter record: `reports/R188607/G01_Atelier_MapInfo_MapOption_Parameters_2026-12-31.md`.
- Runtime/source investigation: `reports/R188607/G01_Atelier_MapInfo_Runtime_Gap_2026-12-31.md`.
- No production code/DB writes, Release build, or Client test were performed. No migration is safe yet.

---

---

## AUTHORITATIVE G01 SERVER-FIRST CHECKPOINT — 2026-12-31 (RoomKind DB gap)

**Direction:** G01 Lobby Event remains the only active implementation group. Continue with server/database contracts that can be proven from R188607 resources and the deployed Server/DB. Do not guess RoomKind values or switch into unrelated Client reverse work.

### Completed and user-verified
- EventType34 / PartyType148 Atelier membership and RewardGroup11961 first-join reward are committed; fresh-account PartyJoin reward test passed.
- raw1150 ItemPoint live test passed: user consumed ItemNum132400 ten times and observed +100,000 personal points. Uploaded AgentServer log shows ten matching transaction-committed records, each point=10,000 and ackQueued=true rawAck=1303 status4.
- Existing-room Atelier QuickJoin MapNum filtering is implemented for RoomKinds392–400 and 402.

### Latest RoomKind DB snapshot returned by user (2026-12-31)
- essenroomkindid has only rows 381–387 in the requested range. No rows exist for Atelier RoomKinds392–400 or 402.
- essencompetitionevent_playercount has only rows 381–387; no 392–402 rows.
- EssenMapNumByRoomKind exists but returned no rows for RoomKinds392–402.
- Comparison rows, not Atelier values: RoomKinds381–386 use GameMode54 / Channel61 / PlayMode3; 387 uses GameMode9 / Channel59 / PlayMode2. PlayerCount rows: 381=4/8, 382=8/8, 383=8/8, 384=8/8, 385=12/12, 386=8/8, 387=4/8; all fdUse=1.
- Active settings remain competitionEventOn=true / useCompetitionEvent=34.
- usp_getRoomKindID is a direct SELECT projection of RoomKindID, GameMode, Channel, PlayMode from essenroomkindid.

### Client resource vs Server DB boundary
- Research main resource script/eventchannel/winter2025/atelier_roominfo.txt gives Join_1..Join_10 → RoomKinds392–400 and 402, MapNums 5314, 5315, 80301, 80302, 5316, 5317, 5314, 5314, 5314, 5318, and TeamMode=0 (Single). It also has fdRoomMode equal to the RoomKindID and ItemMode=3.
- eventchannelgameroomui.data entry 8 sets TeamIndex1=148 and SingleTeamCountRoomKind=392–400 (402 is deliberately absent from this count list).
- These are Client presentation/resource fields. They do not establish Server DB GameMode/Channel/PlayMode or PlayerCount.
- A concrete cross-check disproves treating fdRoomMode as GameMode: Summer2025 Client resource rows have fdRoomMode318–323, while DB GameMode is 54 for RoomKinds381–386. Do not insert GameMode392–402.

### Server loader/runtime implications
- AgentServer and RoomServer RoomHolder.LoadRoomKindInfo() load RoomKindID/GameMode/Channel/PlayMode from usp_getRoomKindID.
- Both load enabled PlayerCount rows (fdUse=1) into MinUser/MaxUser.
- NormalRoom.setGameMode applies GameMode-dependent default slot count, overrides max with PlayerCount.MaxUser when present, and PlayMode==2 auto-readies the entrant. PlayerCount.MinUser is also used by start validation.
- AgentServer Atelier QuickJoin creation requires a RoomKindInfo row. It classifies the request as Event when Channel==61, or when RoomKindID>=310 and a PlayerCount entry exists. Therefore Channel and PlayerCount cannot be guessed or treated as interchangeable.
- RoomServer MapRoomKind loader reads EssenMapNumByRoomKind; when useMapNumByRoomKindIDCheck is true and no mapping exists, current source logs the mismatch but continues room creation. This empty mapping is not the primary RoomKindInfo blocker. AgentServer already has the R188607 Atelier MapNum crosswalk.

### Next tasks (in this order)
1. Run database/diagnostics/G01_Atelier_MapInfo_MapOption_RoomKindAttr_ReadOnly.sql. It queries tblMapInfo, EssenCompetitionEvent_MapOption, EssenRoomKindAttr and EssenMapEvent for the exact Atelier map and RoomKind ranges.
2. Inspect the live tblMapInfo results for MapNums5314, 5315, 80301, 80302, 5316, 5317 and5318. Confirm each map exists and its Server PlayMode/RuleType contract.
3. Compare live EssenCompetitionEvent_MapOption rows with the Research file. Treat fdGameMode/fdMin/fdMax there as map-level option fields; do not copy them into essenroomkindid or EssenCompetitionEvent_PlayerCount without a proven mapping.
4. Use EssenRoomKindAttr and EssenMapEvent only if returned rows establish a direct RoomKind contract. Exact RoomKind GameMode/Channel/PlayMode and PlayerCount Min/Max/Use remain unproven.
5. Only after authoritative values are supported, prepare an insert-only guarded migration for RoomKinds392–400 and402. Include preflight/postflight and manual COMMIT. No PartyType/reward changes.
6. Test empty-room QuickJoin for a known Join_ entry, verify actual room creation and map assignment, then perform the consolidated Release build.
7. Continue remaining Lobby Event / Event Channel gates.

### Verification boundary
- The resource and DB row gaps are confirmed; exact target GameMode/Channel/PlayMode and Min/Max remain unresolved.
- ItemPoint and PartyJoin reward passed, but no Release build or complete Lobby Event end-to-end pass is claimed.
- Focused resource report: reports/R188607/G01_Atelier_RoomKind_Resource_Parameters_2026-12-30.md.
- Focused implementation report: reports/R188607/G01_Atelier_Server_ItemPoint_Transaction_and_RoomKind_Implementation_2026-12-30.md.
- Latest DB frontier: reports/R188607/G01_Atelier_RoomKind_DB_Gap_Results_2026-12-31.md.

---


Last consolidated: 2026-12-29
Canonical scope authority: `.ai/WORK_REGISTRY.md`
Historical detailed queue preserved verbatim: `.ai/archive/NEXT_TASKS_pre_registry_20261222.md`





## Superseding Client packet-path update — exact Atelier Join_ raw207 builder (2026-12-30)

- Hash-verified Client `trgame_unpacked(1).exe`: SHA-256 `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`.
- `Join_` prefix at `0x140D4F76F` resolves Join_1..Join_10 and directly invokes packet builder `0x140739F50`. Payload after opcode is RoomKindID LE32, three bytes (constant 2, row+0x3C, derived code 4/5/6/3 from row+0x30), MapNum LE32, final LE32 result from helper `0x140D530A0` (semantics unknown). Server Handle_RandomEnterRoom reads exactly int32, 3 bytes, int32, int32.
- `RandomJoin_` is another direct raw207 path. `TeamJoin_` and `GroupJoin_` are callback/state paths with no direct raw207 builder observed.
- Correction: `0x140D51AA2` is `RandomJoin_{}`, not SelectJoin. No literal SelectJoin found in this EXE. Outgoing raw220 sender/body remains unknown; a generic mapper's kind12→220 branch is a lead only.
- Detailed field/addresses/capture limitations: `reports/R188607/G01_Atelier_Client_Join_Action_QuickJoin207_Trace_2026-12-30.md`. Do not conflate room QuickJoin with EventType34 personal membership or use guessed data.

## Superseding G01 update — Atelier RoomKind resource crosswalk (2026-12-30)

- Research R188607 `atelier_roominfo.txt` maps Join_1..Join_10 to RoomKind 392–400 and 402 and MapNum 5314, 5315, 80301, 80302, 5316, 5317, 5314, 5314, 5314, 5318. All ten rows are TeamMode=0 (Single); this is lobby/game-room configuration, not a backend score aggregation rule. Detailed raw values and provenance: `reports/R188607/G01_Atelier_RoomKind_Resource_Parameters_2026-12-30.md`.
- GameRoomUI entry 8 has TeamIndex1=148 and SingleTeamCountRoomKind=392–400, omitting 402 although Join_10 uses 402. Keep the entry list and count subset separate. 401 is absent from this Atelier roominfo list.
- Server RoomHolder reads RoomKind/GameMode/Channel/PlayMode through `usp_getRoomKindID` and enabled Min/Max/Use through `EssenCompetitionEvent_PlayerCount`. User reported no 392–402 rows in either table. Thus Server cannot load those RoomKind metadata records and empty-room QuickJoin creation cannot pass its RoomKindInfo lookup; actual Channel/capacity values remain unknown. Existing-room search can still match by RoomKindID but cannot apply the configured MapNum filter when RoomKindInfo is absent.
- Server ClientConnection dispatch confirms raw207 QuickJoin and raw220 Competition PartyJoin are distinct routes. RandomJoin is not PartyJoin. SelectJoin's final raw220 builder/body remains unproven.
- Added strictly READ-ONLY `database/diagnostics/G01_Atelier_RoomKind_Data_Contract_ReadOnly.sql` for RoomKind/PlayerCount 381–402, optional map lookup and deployed `usp_getRoomKindID` definition. Execute and return results before proposing any RoomKind/cap/map seed.
- Do not infer Channel/GameMode/PlayMode/min/max, do not copy older Channel46/47 team balancing, do not add PartyType149/SubParty/rewards, and preserve personal Atelier score semantics. No DB or production C# changes, build or live test in this checkpoint.

## Superseding G01 update — EventType34 seed contract complete; personal score model (2026-12-30)

- The latest user result confirms no rows for EventType34/PartyTypes148/149 in EssenCompetitionEventInfo or GameDataCompetitionEventInfo; no SubParty mappings for 148/149; and no membership for the user holding ItemNum132400. The full event-type inventory contains legacy rows through EventType32, with no 34. Several entries have one PartyType; EventType32 → PartyType140 is the highest listed EventType and closest listed PartyType to 148/149.
- Schema keys are now known: EssenCompetitionEventInfo PK=fdPartyType; GameDataCompetitionEventInfo PK=(fdEventType,fdPartyType); UserCompetitionEventPartyInfo PK=(fdUserNum,fdPartyType) and has no EventType column. Exact PartyJoin, AfterProcess, PartyUserInfo and AddPoint signatures are known.
- **User correction:** EventType34 scores are personal, with no competing scoring factions. Only PartyType148 appears in the ItemPoint table. Do not seed both 148/149 as candidates; the legacy least-member PartyJoin procedure would distribute users across them.
- Client RandomJoin raw207 is QuickJoin-to-room and dispatches to GameRoomHandle.Handle_RandomEnterRoom; Competition PartyJoin raw220 is a separate membership request. The generic QuickJoin code uses PartyType parity only for Channel46/47 room-capacity placement. Atelier room Channel values remain unknown until checked against usp_getRoomKindID.
- **Next:** run the new READ-ONLY single-party reference diagnostic for EventType32/PartyType140 plus usp_getRoomKindID definition and PlayerCount rows for room kinds392–402. Then decide whether the old PartyJoin can safely serve a single PartyType148 candidate or requires an R188607-only adapter. Do not mutate the DB or implement score/team aggregates until the raw220 Client body and reference row settings are understood. Keep raw1150 capture-only.
 

## Latest G01 frontier — EventType-34 membership/PartyJoin DB gap (2026-12-30)

- The user executed `G01_Atelier_ItemPoint_AtomicDebit_Cleanup_ReadOnly.sql`. Current inventory now has one owned ItemPoint Potion: `tblAvatarUser`, ItemNum 132400, count 1. All four descriptors (132388/132394/132400/132406) are `fdCharacter=0`, `fdPosition=178`, `fdCanStack=1`, `fdNotDeleteWhenExpired=0`.
- No matching `EssenItemCollectionDesc` or `UserItemCollectionElements` rows exist for the four ItemNums. Their current debit path needs no Collection point/element cleanup. Relevant Collection, inventory, membership and event-definition tables are InnoDB.
- Settings: `competitionEventOn=true`, `useCompetitionEvent=34`. Yet there are no `EssenCompetitionEventInfo` definitions for EventType34/PartyTypes148 or 149, and no linked UserCompetitionEventPartyInfo membership rows.
- This blocks `usp_competitionEvent_addPoint`: its event-scoped membership lookup can `LEAVE main_proc` silently. Do not treat a successful CALL/no SQL exception as a point award.
- Live `usp_competitionEvent_partyJoin` also selects the join PartyType from `GameDataCompetitionEventInfo` for the requested EventType, then delegates to AfterProcess which reads `EssenCompetitionEventInfo` and inserts UserCompetitionEventPartyInfo. The latest seed diagnostic confirms no EventType34 rows in GameDataCompetitionEventInfo, no SubParty map for 148/149, and no owner membership.
- Routine signatures now confirmed: `usp_giveItemByUserNum(usernum,pcharacter,position,itemkind,pGiveCount,OUT ret)`; `usp_deleteUserItem(usernum,itemdescnum,Count,deleteAll,OUT retval)`; `usp_competitionEvent_addPoint(userNum,point BIGINT)`. No grant is needed for the current snapshot and no grant was executed.
- **Next:** run the new READ-ONLY `G01_Atelier_EventType34_PartyJoin_SeedContract_ReadOnly.sql` to inspect full schema/indexes and existing 34/148/149 rows across Essen and GameData main/subparty tables, including membership rows for the existing Potion owner. Then decide the narrow R188607-only membership/PartyJoin compatibility path. Keep raw1150 capture-only; do not create speculative team totals, rewards, rows or ACK semantics.

## Latest G01 frontier — Atelier 148/149 team-index crosswalk (2026-12-29)

- Focused report: reports/R188607/G01_Atelier_2025_PartyType_TeamIndex_Crosswalk.md; PartyUserInfo report §§23–24.
- Current Atelier GameRoomUI sets TeamIndex1=148. Client stores it at object+0x3BFC and room-list counts compare both the base and base+1; current room-index pair is therefore 148/149.
- Type47 PartyType gate independently accepts 148/149; ItemPoint catalogue provides four PartyType148 item rows only. No reason to reject 149 from that omission.
- Atelier Scenario still says 127/128, the previous LastChaos pair; treat as copied legacy until a direct TeamJoin callback proves it.
- Server TryLoadExistingParty reads most recent UserCompetitionEventPartyInfo without EventType filter, and LoadPartyOntoAccount overrides login PartyType. Logged 149/0 can still be stale persisted/login data. Do not create EventType34 DB rows yet.
- Listener false lead closed: callback wrapper reads [CTRLobbyUI+0x2D00] then child+0x30. +0x2D30 stores are separate; 0x14123BD70 is a null cleanup store.
- Next: resolve same-session PartyType source and EventType34 row contract, then derive member counts/SubPartyType/reward rows; separately finish PartyUserInfo nested row/footer semantics and trace the TeamJoin callback. Do not change serializer/DB until these facts are proven.



- Focused report: `reports/R188607/G01_R188607_PartyUserInfo_Client_Parser_vs_Server_Serializer.md` §§21–22.
- The prior static finding remains: Type9 -> `0x14172C8A0` is the only direct D60+0 root-creation caller found, via `0x141722A27`. Similar inserts target D60+0xD20/+0xD50 or temporary maps.
- **Correction:** ConditionGroup groups 3691–3699 link to Mission 70–78 and Chaos War contribution-point missions with 2021 time windows. Their Type28 rows are secondary under primary Type27. Do not treat missing primary Type28 as evidence the 2025_atelier Event Map needs root28.
- Type10/B280/B4B0 uses the separate dispatcher+0x18 relation context; B4B0 builds GroupNum-to-condition links. B8F0 later dispatches op0x15 (21). This is not C8A0/Type9 or D60.
- **Next:** stop tracing legacy groups 3691–3699. Resume PartyUserInfo nested row/footer semantics (without changing populated serializer until semantics are explicit) and trace only resource/call edges tied to `2025_atelier`. Avoid speculative DB seeds or mapping old 2021 mission rows into new Atelier tables.



- Focused report: `reports/R188607/G01_R188607_PartyUserInfo_Client_Parser_vs_Server_Serializer.md` §21.
- Client executable SHA-256 revalidated: `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`.
- D60+0 root creation is statically traced through Type9 -> `0x14172C8A0`; full .text direct-call scan found one direct caller at `0x141722A27`. The other suspicious inserts target D60+0xD20 or D60+0xD50, or local/caller-supplied temporary maps.
- D050 root miss skips root-specific child traversal, but may still emit operation15 and populate D60+0xD50 for later type16 replay. Do not characterize the path as a total no-op.
- The current Research ConditionGroup table contains nine fdType28 rows but zero retained primary rows; Type9/C8A0 therefore cannot derive a root28 from this resource. This is static evidence only; installed resource identity, live D60 roots and Atelier UI dependency remain unproven.
- **Next:** follow Type10 -> B4B0 -> operation9 GroupNum production for groups 3691–3699; verify installed Mission resource identity; separately establish PartyUserInfo nested row/footer semantics before any populated serializer or new DB schema change. Do not seed old 2021 rows or infer that a DB edit can create Client-local D60 state.

## Active execution: G01 — Lobby Event ONLY

> **2026-12-24 timing correction:** LobbyChannelDlgEvent.gui is preloaded during CTRLobbyUI initialization via the main Lobby root's ChannelModeDlgBase anchor (0x14123CA1F → 0x14123CA60 → 0x14122E8C2). The EventChannelBtn mode-2 branch later only shows the cached root. Capture the resolver and child +0x10 during Lobby entry, not just after clicking. Do not confuse ChannelBonusBase with ChannelModeDlgBase. Resolver null is not synonymous with missing file: distinguish provider/read, TRGUIDescFile type, version +0x15C > 6, internal descriptor pointer and non-Dialog branches. Full detail: Frontier §28 / Native Trace §14.

> **2026-12-26 root provenance resolved:** CTRLobbyUI loads `gui\\FrameBase\\Main_Frame.gui` and stores its root at `+0x18` (`0x14123C23F–0x14123C244`); it separately loads `gui\\lobby\\lobby.gui` at `+0xF90` (`0x14123C4F0–0x14123C4F8`). `ChannelModeDlgBase` preload uses the Lobby root, while `SubLobbyFrame/EventChannelBtn` lookup calls `0x1416D72A0` with the Main_Frame root at `0x14123CCCF` and stores result `+0xEC8`. Therefore no `SubLobbyFrame` string in lobby.gui is expected. The missing evidence is the actual `gui/FrameBase/Main_Frame.gui` resource/tree: it is absent from Research, both repos' path history, and this session's Library/workspace; `GameLauncher.zip` is launcher source only. Next: inspect Main_Frame.gui or capture its live child-tree lookup results. Do not repeat RCX identity investigation or infer null. See Frontier §33 / Native Trace §20.

> **2026-12-26 resolver algorithm + control inventory:** `0x1416D72A0` splits path segments on `/` (`0x141D22C68`) and resolves existing child records in order. `0x1416D6C70` rejects a parent with bit `0x100` at `+0x18`, then scans child container `+0x88/+0x98` and exact-compares child name at `+0x60` / length `+0x78`; missing/blocked returns null. `SubLobbyFrame` must be found before `EventChannelBtn` can be examined. The Main_Frame constructor also resolves nine SubLobbyFrame controls, storing EventChannelBtn at `+0xEC8`; full callsite/field inventory is Frontier §34.3. The constructor then attaches `CHANNEL_INFO_DESC_EVENT` to the EventChannelBtn control, and its later mode-2 handler sends Boolean true to `0x1416D4610` for that control. Those are presentation/state uses, not callback-binding proof. Next runtime discriminator: inspect the actual Main_Frame child records and compare `+0xEC8` to the hit-tested ImageButton; do not claim the click registration is solved. See Frontier §34 / Native Trace §21.

> **2026-12-26 selected-control state trace:** EventChannelBtn name branch invokes `0x141244960` at `0x141243015`, which calls `0x1416D4610(false)` for `+0xEC8` at `0x1412449E0`; after mode-2 child show and conditional `0x1410620D0` descriptor load, it calls `0x1416D4610(true)` for the same pointer at `0x141243088` (state byte at control `+0x1FF`, store `0x1416D4620`). This is state behavior after the handler branch is reached, not registration proof. The setter always stores the Boolean at `+0x1FF`, but its vtable `+0x168` parent notification is conditional on `[control+0x1F8] == 2` plus parent/child checks; see Frontier §36 / Native Trace §23. Also distinguish Lobby-root `NpcMatchModeChannelBtn`/`RainbowLeagueBtn` at `+0xEF0/+0xEF8` from the nine Main_Frame SubLobbyFrame controls. See Frontier §35 / Native Trace §22.

> **2026-12-24 TypeID47 gate corrected:** the useCompetitionEvent value is read from the process-wide CNetClientManager singleton at 0x142A9C6E0, member tree +0x93C8. The object is RTTI-confirmed CNetClientManager; GS:0x58/+0x2C is only MSVC static-init guard bookkeeping, not per-thread storage. TypeID47 passes only when imported CRT atoi(value_string)==34 (call 0x1410591A5, IAT 0x141C67320). Exact raw value/provider and the code/resource/packet that populates this manager map remain unknown. Capture the manager pointer, map entry/string, atoi EAX, predicate AL, then factory registry/constructor. Details: Selector Configurable Parameters §9; Frontier §29; Native Trace §§15–16.

> **2026-12-24 ServerSetting producer→consumer link:** R188607 raw193/logical1200 is the initial settings packet. Client handler 0x1406CBC90 clears CNetClientManager+0x93C0 and repopulates it from count:Int32 + key/value strings with UInt16 byte lengths, then sets +0x93D0. This is the exact map read by TypeID47 useCompetitionEvent. Server sends all tblserversettinginfo rows with fdOnlyServerSetting=false before LOGIN_OK/PartyUserInfo, but it does not seed useCompetitionEvent; a missing or server-only DB row leaves the Client key absent/default "0" and fails atoi==34. The deployed row/value is unknown. Raw1201's current builder matches Client parser; WriteAnsiFixed_intSize is misleadingly named but writes a short length. No serialization change. Resume by correlating actual DB row → outgoing raw193 → Client +0x93D0/map/atoi. Details: Selector Parameters §10 / Frontier §30 / Native Trace §17.

> **2026-12-25 setting snapshot / per-login trace:** AgentServer loads settings during Form1.Init and caches raw193 in DBInit.GameServerSetting before LoginTrafficManager starts. ServerSettingManager edits DB/grid only; it does not refresh the runtime holder/cache. Restart AgentServer after changing a row. Added R188607-only log marker TraceR188607Type47ServerSetting immediately before raw193 send; read its Missing/ServerOnly/ClientVisible state, value, fdOnly flag, visible count and packet bytes, then correlate with Client 0x1406CBC90 / +0x93D0 / 0x1410592DA. This log is a startup-snapshot observation, not live DB query or Client receipt. Full detail: Selector Parameters §10.7–10.9 / Frontier §31 / Native Trace §18.

Do not start Type155, Type49, MyRoom, PC Room, Emblem, or unrelated system implementation while G01 is active. Their findings remain preserved and are registered under their owning group in `.ai/WORK_REGISTRY.md`.

### G01 task sequence

1. **G01-001 — Event Channel entry and gate**
   - **Server source-order and provenance milestone:** usp_login.partyType initializes Account.PartyType; a positive latest UserCompetitionEventPartyInfo.fdPartyType overrides it, while no row/lookup error/non-positive persisted value preserves the usp_login value. PartyUserInfo replay is gated on effective Account.PartyType > 0, not row existence. The R188607-only diagnostic records both sources, lookup/row status, applied flag, final value and send decision. PartyUserInfo serializes status, PartyType:Int16, then SubPartyType:Int16; the Client writes PartyType to CNetClientManager+0x9788.
   - Expanded tools/tests/r188607_type47_gate_source_order_acceptance.js in the manual workflow. In addition to PartyType/usp_login source ordering, PartyUserInfo field order and no forced LOGIN_OK 148/149, it guards the ServerSetting startup snapshot → raw193 producer contract, Client-visible row filter, separate competitionEventOn/useCompetitionEvent keys and the R188607-only diagnostic. The exact test body was exercised against GitHub-read source files through an in-memory V8 fs/path harness and passed; this is not a Node CLI run. GitHub Actions and Windows build were not run.
   - Parameter source record: reports/R188607/R188607_Type47_Gate_Configurable_Parameters.md.
   - DB evidence boundary: the supplied main tr_game_db dump is an LFS pointer only; its SQL payload is not available in the repository. The log DB dump does not include the party tables. See reports/R188607/R188607_Type47_Gate_Configurable_Parameters.md §7.
   - **2026-12-22 TCP enqueue-order follow-through:** successful LOGIN_REQ enters LoginProcess from the ClientConnection ReceiveActor; LOGIN_OK then PartyUserInfo are submitted in call order as Tcp.Write messages to the same connection actor. This confirms Server enqueue order, not Client processing/click timing. See reports/R188607/R188607_Type47_Gate_Configurable_Parameters.md §9.
   - **2026-12-23 static entry-path correction (full Research tree recheck):** Do not mark the visible `EventChannelBtn` click edge complete. At Research main `9be91d63932e102f3f6e887f44d81dd665279d94`, the recursive 5,560-entry tree has only `gui/lobby/lobby.gui` under `gui/lobby/` (blob `e953f3c82345410055149b2c73b13e2387805e8d`); no companion callback/GUI sidecar exists in that directory. The complete decoded blob still has two ImageButton records, one visual resource occurrence and no readable action/callback token. `script/eventchannellistinfo.txt` blob `dc0c791fc8dc394cb2e49cf7dbb3dd3521e8e3c6` confirms `2025Atelier,45,47`. This narrows the checked-in resource boundary only; native registration or a live click-correlated trace is still required. Static disassembly now proves that the `CTRLobbyUI::onButtonClick` exact-name branch for `EventChannelBtn` activates/shows `LobbyChannelDlgEvent.gui` through child-manager mode 2 and invokes the child descriptor loader. This is handler-branch-to-dialog proof, not proof that either serialized visible ImageButton is registered to the handler. Separately, the Research catalogue row `2025Atelier,45,47` and the executable's TypeID47 factory/class/context route are independently proven; the actual child GUI descriptor (including a TypeID47 record), selector-row population and row-click callback linking to TypeID47 are not proven. This supersedes the earlier wording that described catalogue selection → Type47 activation as a proven end-to-end edge. Research `gui/lobby/lobby.gui` has two visible `EventChannelBtn` ImageButton records, but no readable action/callback binding was found. Neither visible button has a proven edge to the native name-match branch, selector population, or the generic `LobbyBtn` callback. Keep EventChannelBtn click → selector unresolved; do not connect it to `GoToPark_169`. See Foundation Audit §2026-12-23 and Control Separation §2026-12-23.
   - **Still open — exact visible/row event edge:** the primary `CTRLobbyUI` vtable is `0x141EFB498`; slot `+0x28` points to `CTRLobbyUI::onButtonClick` at `0x141242760`. Generic broadcaster `0x140031440` can invoke listener slot `+0x28`, but it is shared Engine fan-out and no evidence shows the relevant listener vector contains this Lobby singleton for the EventChannelBtn control; treat it only as a candidate mechanism, not proof. More importantly, the child selector resource `gui/lobby/LobbyChannelDlgEvent.gui` is absent from the Research tree, so its actual descriptor rows/control identifiers cannot currently be read. Recover that GUI resource or its installed-client equivalent, then identify the registered control and the callback that activates TypeID47. The Type47 class's vtable +0x90 method `0x14016E8F0` dispatches TypeID47 into the active child context; its TypeID47 dispatcher branch `0x141059CD0` finds the registered ID47 object, resolves its associated control/object, writes Lobby state `CTRLobbyUI+0xF40=9`, and stores the TypeID/object back to context +0x20/+0x28. A separate generic callback `0x140D483F0–0x140D486A4` dispatches runtime DWORD `[callbackObject+0x124]` into the same active child context; owner and exact control identity remain unassigned. Neither has yet been tied to a selector row click. `EventBtn1`–`EventBtn5` are excluded: their `0x1410E2F30` name handler belongs to RTTI class `CTRFarmUIEventDlg`, not the Channel selector. `0x1410629C0` is the separate `NpcMatchModeChannelBtn` path. `CTRNetPlayManager::openEventChannel` at `0x14164CF00` has a traced direct caller chain from `CTRLogoIntroUI::onEndIntro` (`0x1412546A0`), not from a proven selector-row callback; do not use it as surrogate proof. Separately capture PartyType resolution/writer, `loadGUI` result and raw2170 command4 from one actual connection. Do not force 148/149 or patch LOGIN_OK. Full evidence: `reports/R188607/R188607_EventChannelBtn_Native_NameDispatch_Trace.md` §§9,11–13.
   - **2026-12-23 native EventChannelBtn → selector-dialog activation (static proof):** `SubLobbyFrame/EventChannelBtn` is resolved at `0x14123CCB4` through `0x1416D72A0` and stored at `CTRLobbyUI+0xEC8`. RTTI identifies the exact-name branch at `0x141242FC8` as `CTRLobbyUI::onButtonClick`; it invokes the child manager at `CTRLobbyUI+0x2C70` with mode 2. The manager's child `+0x10` is loaded through `0x141061BC0` from `gui\\lobby\\LobbyChannelDlgEvent.gui` and the mode-2 path makes its root visible via vtable `+0x8`. Therefore the native handler branch → dedicated Lobby Channel dialog activation is proven. The visible serialized ImageButton → native callback registration edge remains unproven; likewise the selector's row population and row-selection callback remain open. Do not claim the actual visible click or Type47 selection handoff is live-verified. Full trace: `reports/R188607/R188607_EventChannelBtn_Native_NameDispatch_Trace.md`.
   - **2026-12-23 native child TypeID factory / Type47 context route:** Immediately after child GUI activation, EventChannelBtn calls `0x1410620D0` with the active child `CTRLobbyUI+0x2C80` and `EDX=1`. It processes 0x28-byte descriptors, resolves each GUI control name, reads TypeID from the first DWORD and calls factory `0x141059330`. The map at `0x14105950C` maps TypeID47→selector3→`0x14105ACA0`→`CTRWinterChannel2025Dlg` constructor `0x14016BB50`; RTTI confirms direct base `CTREventChannelDlg`. Type47 vtable +0x90 (`0x14016E8F0`) obtains active child context and dispatches ID47 into `0x141059540`; the TypeID47 branch `0x141059CD0` performs control/object resolution, sets Lobby state +0xF40 to 9, and stores ID/object at context +0x20/+0x28. This proves a connected native **descriptor-loader/factory/Type47-context architecture**, but does not prove the missing child GUI actually declares TypeID47 or that a visible selector-row click invokes this method. Exact parameter table and impact are in `R188607_Lobby_Channel_Selector_Configurable_Parameters.md` §8; addresses/caveats in Native Trace §§11–12.
   - **2026-12-23 evidence-boundary guard:** corrected the Control Separation report's stale summary so it distinguishes native dialog activation, TypeID47 factory capability, and the still-unproven descriptor/row-click edges. Added `tools/tests/r188607_eventchannelbtn_selector_evidence_acceptance.js` and a manual-workflow step to prevent future reports from claiming a complete visible click-to-Type47 path without the missing descriptor/callback evidence.


   - **Client writer inventory:** manager construction initializes +0x9788 to zero; LOGIN_OK reads UInt16 zero there; successful PartyUserInfo and PartyJoin ACK parsers write PartyType to +0x9788 and SubPartyType to +0x978A. The actual comparator is 0x140D3F510; 0x140D3FFF0 is a separate flag check. Bounds 147/150 come from packed DWORD 0x00960093 at 0x14016BDB6. See `R188607_Type47_Gate_Configurable_Parameters.md` §11.
   - **Server send tracing:** the R188607-only helper tags login PartyUserInfo, successful PartyJoin ACK, post-join PartyUserInfo, already-joined PartyUserInfo and explicit PartyUserInfo responses with their outgoing PartyType/SubPartyType.
   - **Still open:** correlate those logs with raw2170 command4 from the same live session and establish the last successful field writer at the actual Type47 activation time. The visible root click-to-selector callback edge is also unresolved; see the correction above. Do not force 148/149 or patch LOGIN_OK.
   - **2026-12-23 Channel Info raw350 receive/body boundary:** raw1463 `eServer_CHANNEL_INFO_REQ` → logical1811 calls `LobbyHandle.Handle_GetOfficialCompetitionOpenTime`, consumes one Int32 and queues current raw350 `eServer_CHANNEL_INFO_ACK` → logical2055 with Server-only body `[1,0,0,0]`. Client main receive dispatch routes raw350 at `0x1406E4273` to `0x140793E00`; that routine does not read from the supplied packet cursor through `0x1402DF230`, instead operates the pending callback/container at manager `+0x97E8` and invokes callback interface `+0x6618` vtable `+0x21E0`. Thus raw350 receive dispatch is proven, but four body-field semantics/validation and the UI effect are not. Leave the serializer unchanged. Raw1811 `eServer_EVENT_CHANNEL_GET_USER_POINT_REQ` → logical3006 is a different request, intercepted before shared dispatch, with Client ACK raw1277. Never route raw1811 into Channel Info. Full trace: Control Separation report §2026-12-23 raw350 addendum.
   - **Caller-attribution correction:** the directly traced raw1463 builder `0x1407296B0` has a caller at `0x140D0890F` within helper `0x140D08260`; all three direct wrapper callers (`0x140D07CE2`, `0x140D07E1F`, `0x140D07F5F`) reference the RoyalRumble GUI family, including `Lobby_RoyalRumble_Main.gui`, `Lobby_RoyalRumbleGuide.gui`, `Lobby_RoyalRumbleGuideDlg.gui`, and control `CoopDlgBack`. Its request array is `count=1`, `value[0]=0`; Server currently reads only the count. This is not evidence for EventChannelBtn / LobbyChannelDlgEvent / TypeID47 bootstrap. Keep raw1463/RoyalRumble separate, and leave the Server parser/ACK unchanged until array semantics and raw350 callback consumer are proven.
   - **2026-12-23 activation discriminator refinement:** For a fresh Type47 root Dialog, the constructor sets root flag bit 0x2 before registry insertion, and its descriptor has no reuse key; the earlier frame/update-order theory is withdrawn. The remaining local gate dependency is PartyType 148/149 and successful `loadGUI` returning a non-null Atelier root (absent later flag-clear evidence). A same-connection/session raw2170 nested command4 proves PartyType passed, `loadGUI` succeeded and activation reached its two-request send stage; absence alone cannot distinguish PartyType rejection from `loadGUI` failure. Correlate `TraceR188607Type47GateWrite`, PartyType source-resolution/PartyUserInfo send, Client `CTRUserInterface::loadGUI` diagnostics and raw2170 command4. Do not change LOGIN_OK reserve fields or force PartyType.
   - **Lobby selector parameter provenance:** Research `script/content/lobbychanneldlg_init.data` blob `c4468e7333557ed5f56ec0f571aa36c2a8710f5b` contains `NpcMatchMode="0"`; Client reads it via `0x14124AAD0` and stores the returned string at caller object `+0x28`. Meaning remains unknown. `script/eventchannellistinfo.txt` blob `dc0c791fc8dc394cb2e49cf7dbb3dd3521e8e3c6` contains `2025Atelier,45,47`; columns are control ID, display order and Event Channel type. Client parser object is loaded into global `0x142B40AD0`; its later virtual methods are used, but GUI row materialization is not assigned. Full field provenance/impact/risk record: `reports/R188607/R188607_Lobby_Channel_Selector_Configurable_Parameters.md`.
   - **2026-12-24 command-ID route traced (supersedes the first callback checkpoint):** corrected API registration map: `allocCommandID` implementation `0x1418A9CF0` is registered from `initGameScript` `0x1418ABDEC`; `setCommandID` implementation `0x1418B66F0` is registered from `initGUIScript` `0x1418B85D3`. Both use Boost.Python `scope_setattr_doc` import `0x141C67950`. `0x1418B6731` is only the setCommandID error path; `0x141BD2FE8` is memcmp. `setCommandID(controlId,name)` resolves a GUI control through `CGUIManager` (`0x141702710`, RTTI confirmed), then writes the resolved command ID to control+0x54. `CGUIFrameButton` RTTI/vtable `0x141F61800`, slot+0x78=`0x1416D9780`, can invoke `CCommandManager::fireOnCommand` at `0x1419D20B0`. EventChannelBtn's actual control ID, script call, command target and link to `CTRLobbyUI::onButtonClick` remain open. **Next:** decode the `ImageButton` record/GUI loader → CGUIFrameButton instance/control ID; find `setCommandID` script call; resolve `fireOnCommand` target registration and whether it reaches `CTRLobbyUI`. Full details: `reports/R188607/R188607_EventChannelBtn_Callback_Binding_Research_Frontier.md` §§2,6–8.
   - **2026-12-24 CCommandTarget vs click-listener boundary:** `CTRLobbyUI` automatically registers through `CCommandTarget` constructor `0x1419D1C50` / helper `0x1419D2370` into CCommandManager vector table at manager+0x40 keyed by ID&0x7fff. This table dispatches target slot+0x08; root slot+0x08 `0x141028F40` handles EXIT ID0x385, while EventChannelBtn is primary slot+0x28 `0x141242760`. Default `IntTRUserInterface` slot+0x28 (`0x14002F620`) forwards descriptor DWORD to target slot+0x08; these are separate mechanisms. Direct `0x140031440` caller families were classified as Capture::RenderJobCharacterExt (`0x140030140` RTTI; callsites `0x1400308AD/E9`), geometry notifications (`0x14100DD1A–DD89`), and CTRObjectView layout (`0x1412DBEC0`), not Lobby click dispatch. **Next:** resolve nested `CTRCommonUIBase+0x100` initializer `0x140FC0F20`, then find concrete registration/forwarding for `IUserInterfaceListener+0x10` or primary `CTRLobbyUI*` into a slot+0x28 listener vector. Full evidence/frontier: `R188607_EventChannelBtn_Callback_Binding_Research_Frontier.md` §§8–10.
   - **2026-12-24 BottomBar/secondary-interface RTTI correction:** nested object `CTRLobbyUI+0x100` created by `0x140FC0F20` is `CTRBottomBarDlg` (COL `0x142660910`, TypeDescriptor `0x14295ED68`), another CCommandTarget-derived subobject, not the Lobby click listener. `CTRLobbyUI` RTTI hierarchy places `IUserInterfaceListener` at +0x10; its secondary vtable slot+0x28 is no-op `0x140029BC0`, while primary slot+0x28 is `onButtonClick` `0x141242760`. Any callback registration must carry the primary root pointer or a proven forwarding adapter. **Next:** trace primary-root/adapter insertion or the post-constructor `CGUIButton+0x208` owner store in root GUI setup `0x14123C0A0–0x14123E3C4`; use `0x1416D72A0` and retained control `+0xEC8` as anchors. Full details: frontier report §11.
   - **2026-12-24 mouse click dispatch and three downstream routes:** `CGUIManager` `0x141702C30` maps `WM_LBUTTONDOWN 0x201→event2`, `WM_LBUTTONUP 0x202→event3`, and `WM_LBUTTONDBLCLK 0x203→event4`; correct the earlier temporary left-up=4 note (it is event3). Mouse dispatch `0x141703280` calls hit-tested `CGUIButton` slot+0x48 (`0x1416D4740`). Event3 at `0x1416D4B14` revalidates pressed/hit-test state, invokes callback vector +0x1E0 via `0x1416DA030`, sends `(commandID +0x54, controlID +0x50)` to associated `CGUIControl+0x78` via `0x1416D9780`, then invokes optional owner +0x208 with event3 if present. These are three separate downstream mechanisms. The name binder `0x1412480A0` resolves a child by `0x1416D6C70` and appends a callback via `0x1416D9F80`; root uses it for GoBuff/GoEveryDay/GoItemLottery/Close under +0x2E28 and Yes/SkipBtn/TutorialBtn_01 under +0x2E78, not EventChannelBtn. `CGUIControl+0x78` propagates command/control IDs to its own parent if flag0x20; otherwise it invokes CCommandManager `0x1419D20B0` (target slot+0x08), not root onButtonClick slot+0x28. No EventChannelBtn callback vector entry, command ID, or owner assignment is proven. **Next:** decode its ImageButton record/control ID; inspect exact CGUIManager table instance and EventChannelBtn's +0x1E0/+0x54/+0x208; find missing GUI script/resource bindings or a concrete live click observation. Full details: frontier report §§19–21.

   - **2026-12-24 runtime ControlID allocator / CommandID API follow-through (supersedes the prior static-ID decoding step):** Research gui/lobby/lobby.gui has EventChannelBtn ImageButton descriptor first DWORD 0; GUI parser 0x1413E206E passes it to resolver/factory, and ImageButton factory 0x140132B40 allocates a runtime ID from the GUI-manager generation/free-slot path before registration. The static resource therefore cannot supply a numeric ControlID; 0x14440 is geometry. Client setCommandID(controlId,name) API is separately registered from initGUIScript at 0x1418B85D3 (implementation 0x1418B66F0) and writes command ID to control +0x54; allocCommandID is registered separately from initGameScript. No EventChannelBtn call/binding was found in the checked Research snapshot. Command dispatch through associated CGUIControl+0x78 → CCommandManager targets CCommandTarget slot +0x08, not Lobby primary onButtonClick slot +0x28. **Next:** stop deriving a numeric ID from static resource; obtain the loaded EventChannelBtn instance's generated ControlID and actual +0x1E0 callback vector / +0x54 command / +0x208 owner through the installed GUI/script package or a runtime Client observation. Keep all three activation routes separate. Full proof table and provenance: R188607_EventChannelBtn_Callback_Binding_Research_Frontier.md §22.


   - **2026-12-24 PC Room owner-route exclusion + complete selector resource-tree check:** the explicit CTRLobbyUI root-init writes found to CGUIButton+0x208 in 0x14123C0A0–0x14123E3C4 assign CTRLobbyUI+0xDD0 to PcRoomOnBtn / PcRoomOffBtn (0x14123DCE5, 0x14123DD5C). RTTI identifies +0xDD0 as CGUIButtonEventNotify; slot-0 handler 0x141240210 checks those exact PC Room control names and does not call primary CTRLobbyUI::onButtonClick. This route is not EventChannelBtn. Correct root initializer is 0x14123B720; 0x14123BC10 is the destructor. Separately, the full Research recursive tree at main 9be91d63932e102f3f6e887f44d81dd665279d94 (5,560 entries; tree 1fd5cfd9d7b65802fa1bd1f4524e26007809ddb1) has no gui/lobby/LobbyChannelDlgEvent.gui; gui/lobby/lobby.gui is the only tracked file under gui/lobby/. lobbychanneldlg_init.data contains only NpcMatchMode=0; the 2025Atelier,45,47 row is catalogue metadata, not the missing custom descriptor. EventChannelRenewal resources select the older 2023_DimensionTryOut family and are not Atelier replacements. **Next:** obtain the installed R188607 selector GUI or runtime-loaded descriptor vector, then correlate the generated EventChannelBtn ControlID with its actual callback/command/owner values and a click. Do not infer any of these from PC Room. See Frontier §§24–25 and Control Separation's 2026-12-24 addendum.


   - **2026-12-24 conditional selector-root failure chain:** child root setup calls `0x141061BC0` from `0x14122E8C2`; resolver `0x1413E1CA0` at `0x141061C67` returns the pointer stored to child context `+0x10` at `0x141061C6C`. A null pointer enters `ERR_INIT_USER_INTERFACE` at string VA `0x141CE4118`, passed to generic message UI `0x14136D6B0`. The descriptor loader `0x1410620D0` checks that same +0x10 at `0x141062115` and returns at `0x141062987` before descriptor iteration/factory `0x141059330`. Parent `CTRLobbyUI::onButtonClick` calls it at `0x141243039` then resumes at `0x14124303E` without checking load success. **If** the installed Client resolver returns null, the selector descriptors/TypeID47 object and the Type47 raw2169/raw2170 bootstrap are suppressed for that route even though parent Lobby UI work continues. This is not proof that the installed file is absent or that resolver null means file-not-found; no installed resource package/runtime result is available. See Frontier §26. Next live discriminator: inspect the actual installed selector GUI or capture the resolver result, child-context +0x10 and ERR_INIT_USER_INTERFACE on the same Client click; do not patch Server ACKs for this pre-ACK failure.


   - **2026-12-24 selector asset source/provenance closure:** exact path history for gui/lobby/LobbyChannelDlgEvent.gui is zero commits in both Research and Emulator; global file search across all three accessible owner repositories returns zero hits. Legacy TRTH_SERVER_2021 recursive tree (3,119 entries) has no LobbyChannel/EventChannel path and is not a valid R188607 resource substitute. The mounted /mnt/data/r188607 has the unpacked EXE and GameLauncher.zip only; the 78-entry zip is a Launcher bundle, no GUI/resource archive or Game.exe, and its manifest Game.exe hash/size are still placeholder/0. **Blocker:** obtain the installed R188607 resource package or live resolver capture for the same click (0x1413E1CA0 return, child context +0x10, ERR_INIT_USER_INTERFACE). Do not fabricate/borrow a selector GUI or patch Server ACKs before a Type47 object exists. See Frontier §27.


2. **G01-002 — Type47 activation / Event page bootstrap**
    - **2026-12-23 USERPOINT_VER2 / StockExchange separation:** corrected crosswalk raw1127→logical1924 request and raw364→logical1010 ACK. Client raw364 parser 0x140793F60 reads three u32 values, stores (type,total,current) in CGameUserPointManagement, and invokes callback +0x21e8. The generic request builder writes internal identifier1924 plus three u32 values from a UI event-0x193 caller; Server Handle_GetUserPoint reads only the first and calls usp_requestUserPoint. The trailing request fields, deployed procedure contract, and any StockExchange caller requesting MyPoint keys 0x4b1 / 0x4b2 remain unresolved. Keep this distinct from outer2168 / command20. Full record: R188607_StockExchange_Atelier_GUI_Trace.md §§78A–80.
   - Preserve the traced Type47 path and activation requests: raw2169 ItemCollection inner2/theme23/flag0; raw2170 TR Auction command4.
   - **2026-12-25 parent-vs-feature bootstrap boundary:** Type47 activation 0x14016CCC0 performs local root/Trading Post/Mission setup and then submits raw2169 Group23 plus raw2170 command4. Their responses initialize CollectionType187 count and Auction state/time respectively; raw2184 command0 is child Mission/Lottery only. No inspected callsite waits for these ACKs to render the parent Type47 page, so none is evidenced as its page-open trigger. Raw2170 stays capture-only because authoritative current Auction phase/deadline/attendance data are missing. See Feature Matrix addendum 2026-12-25 and Control Separation report.
   - **2026-12-25 Lobby root lookup vs resource resolver separation:** new Frontier §32 records that `SubLobbyFrame` is not in the checked Lobby GUI blob even though native code walks `SubLobbyFrame/EventChannelBtn`. The next static/runtime discriminator is the actual root pointer passed to `0x1416D72A0` and the first/second component lookup results, not another scan for generic EventChannel packets. Do not infer null from a missing resource string; do not confuse this path lookup with the separate `0x1413E1CA0` load of `LobbyChannelDlgEvent.gui`.
   - **2026-12-24 Type47 local initializer / Trading Post count-source trace:** activation method `0x14016CCC0` calls local Trading Post initializer `0x1401708B0` after the PartyType/root-state gates and before sending raw2169 Group23 and raw2170 command4; it later calls local Mission counter `0x140170690` in the same method. Trading Post config `script/eventchannel/winter2025/atelier_tradingpostdata.data` blob `97ddbc43cd8d4e17364da50ae22e2b26a53d8f38` has 3 TabInfo rows: (Type101, item132291, condition100), (Type102, item0, condition1700), (Type103, item132307, condition100). Native helper maps condition100 to Client inventory count and condition1700 to Client manager `+0x96F0` key2; Type meanings and key2 business source remain unknown. These are local reads, not Server ACK fields. Initializer formats Count1–Count3 against the loaded Type47 root; checked root/Sylinder/TradingPost GUI blobs do not contain those names, but missing controls are skipped. This is an unresolved resource/code mismatch, not proof of a page-open failure. Mission counter separately updates root `MissonCount` from local Mission row states 2/5. Full parameters/risks: `R188607_Atelier_TradingPost_Configurable_Parameters.md`. No ACK/DB implementation is justified from this pass.
   - **Separate the two Type47 PointGathering configs:** parent Type47 controller loads `EventChannelPPVer2Data.data` through `0x1402289A0` (PGNum87/PuzzleKind37); child Mission page loads `EventChannelDailyMission.data` through `0x140213AD0` (PGNum82/MissionType67/PuzzleKind33). The Mission page constructor callsite is `0x14020FE8B`; do not substitute parent PGNum87 for child Mission PGNum82.
   - The Mission page initializer sends raw2184 command0/arg0=0. That wire argument does not itself identify PGNum; server-side context resolution remains unproven. See `R188607_Type47_Mission_vs_PPVer2_PointGathering_Config_Lineage.md`.
   - **2026-12-22 capture-route evidence correction:** `ClientConnection.cs` intercepts the seven raw requests only for logged-in R188607 sessions, passes them to the capture handler and returns before shared logical dispatch. That proves receipt/consumption, not which UI control/page originated the request. Corrected the inline comment that had overclaimed UI attribution. No dispatch behavior changed. If any request is part of page bootstrap, its no-ACK capture behavior is a plausible blocker, but page correlation and ACK body remain unproven.
   - **2026-12-22 CSV provenance cross-check:** compared all 743 active profile table entries with tracked `csv/trgame_unpacked_opcode.csv` (blob `2173d22a6af13dbc1022c03f434129183b844a8d`, 2,457 rows): 742 exact-name entries match raw values with zero mismatches; one documented GetGameOption alias is intentional. Duplicate Library files without `(2)` are a different 2,450-row CSV and must not be used as the R188607 source. Corrected source provenance comment in `R188607OpcodeTable.cs`. See Foundation Audit §2026-12-22 CSV provenance.
   - **2026-12-22 Client class-family qualification:** executable RTTI strings show legacy `CTREventChannelRenewal*` classes separately from `CCTREventChannelScenarioWinter2025`. Although the seven EVENT_CHANNEL opcode names are in the executable, there is no proven link from any Atelier control to those seven requests. Keep protocol identity confirmed, but Atelier page/control association unproven until action-correlated capture or Client call-chain evidence. See Foundation Audit §2026-12-22 class-family boundary.
   - **2026-12-22 Client executable cross-check:** supplied `trgame_unpacked(1).exe` (50,590,720 bytes, SHA-256 `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`) contains all 14 exact EVENT_CHANNEL request/ACK opcode-name strings, plus `SubLobbyFrame/EventChannelBtn`, `CTRNetPlayManager::openEventChannel`, `CTREventChannelLoader::loadFile`, Winter2025 Atelier paths and `CTREventChannelScenarioWinter2025`. This proves symbol/resource presence, not the click call edge. The supplied 20s pcapng is unsuitable for payload evidence (only 443 TCP payload bytes total; 237 one-byte payload segments, no complete game frame established). Next: recover actual parser/serializer call sites from the Client binary and cross-check body contracts. See Foundation Audit §2026-12-22 executable/capture cross-check.
   - **2026-12-22 opcode/resource crosswalk:** the seven intercepted raw requests (726/799/1070/1227/1579/1797/1811) are named `eServer_EVENT_CHANNEL_*` in the R188607 manifest, logical 3000–3006, with paired ACKs 2036/1007/450/1237/927/748/1277. Raw 1811 is correctly intercepted before shared dispatch; raw 1463 separately maps Channel Info to logical 1811. The `eventchannelrenewal*.data` files select only the older `2023_DimensionTryOut` family, while the verified Atelier room/UI assets are under `winter2025` and `gui3/2025_atelier`; do not conflate the two. See Foundation Audit §2026-12-22 opcode crosswalk.
   - **2026-12-22 GUI binary re-audit:** Research `gui/lobby/lobby.gui` (blob `e953f3c82345410055149b2c73b13e2387805e8d`, Research main `9be91d63932e102f3f6e887f44d81dd665279d94`) was decoded and scanned. `EventChannelBtn` occurs as ImageButton controls with visual-state properties; `NewImg2025_Atelier` is an Image control. No readable click/command/script/callback property token was found. This does not prove the control is inert; the native callback edge remains unverified. See Foundation Audit §2026-12-22.
   - **2026-12-22 activation discriminator:** Type47 activation requires two local guards: PartyType 148/149, then the separate UI-root flag predicate at 0x140D3FFF0. A false predicate checks fallback state and may deactivate or return through the epilogue; either way the request pair is suppressed. A same-connection raw2170 command4 capture proves PartyType passed, CTRUserInterface::loadGUI returned a non-null root, the root-state predicate passed and activation reached its send stage; absence alone remains ambiguous. The exact root path, null-return branch and false-predicate fallback are documented in R188607_Type47_Gate_Configurable_Parameters.md §13. Section §14 now confirms that the common geometry helper tests mask 0x100, not the predicate's mask 0x2; two direct .text OR sites set mask 0x2 on UI nodes after rectangle comparisons, but neither is proven to be the Atelier root object. Do not treat the rectangle helper as proof that the root predicate is satisfied. R188607 raw2169/inner2/group23 now has a dedicated Group23→CollectionType187 read adapter; other groups remain on the generic ItemCollection path and the separate inner6 individual claim remains capture-only. TR Auction remains capture-only and can leave Auction state unavailable, but no source proves its missing ACK blanks the entire parent page. MissionBtn raw2184 command0 is child-page bootstrap, not parent Event Channel bootstrap. **2026-12-22 GUI dependency closure:** nine Type47 GUI surfaces were checked against the Research resource tree. Root Lobby's 2025-local assets and two 2024 Nightmare dependencies are present; its unresolved root reference is common gui/Total/1024_BaseFrame02.png, which is not tracked in the Research snapshot. This is not proof it is missing from the installed Client. Mission child dependencies are present except common GUI assets; Auction/SeasonPass retain some legacy gui2 dependencies absent from the snapshot. See R188607_Atelier_Type47_Feature_Request_Matrix.md. Use any available Client-side diagnostic to distinguish: (a) PartyType check rejects before loadGUI, (b) CTRUserInterface::loadGUI failed! after PartyType passed, and (c) root loaded but second predicate false. Raw2170 command4 on the same connection means the flow passed all three stages. Continue tracing the actual root UI binding/load failure and activation response path; do not infer failure from the Research snapshot alone.
   - **My Atelier Group23 read correction:** R188607 raw2169/inner2/group23/flag0 maps `CollectionGroup=23` to Client-configured `CollectionType=187`; it counts distinct `fdID` CollectionNum values and reuses the existing inner5/status0/value ACK. Invalid user/DB query failures withhold ACK. See configurable-parameter report §§10,12.
   - **Atelier Category Group21 refresh correction:** R188607 raw2169/inner2/group21/flag0 maps `CollectionGroup=21` to Client-configured `CollectionType=175`; callbacks `OnRecvContentsMileageReceiveReward` and `onRecvMissionGiveRewardOK` issue this post-notification refresh. The new R188607-only handler counts distinct `fdID` values and reuses inner5/status0/value; invalid user/DB query failures withhold ACK. Group21 is not routed through the Group23 adapter or Generic query. See configurable-parameter report §14.
   - Keep all other ItemCollection groups/themes and profiles on their existing routes.

3. **G01-003 — PointGathering and TR Auction**
   - **Client parser milestone:** R188607 raw2184 command-0 Mission/Lottery request and command-1 response parser are now traced from the uploaded executable. Command-1's variable record layout and nested Client lookup-key list are documented in `reports/R188607/R188607_PointGathering_Raw2184_Client_Protocol_Deep_Dive.md`. The Server capture adapter logs the proven `0 → 1` response selector but remains fail-closed.
   - **Config lineage milestone:** Type47's parent PPVer2 loader independently selects PGNum87, while the child Mission page loader selects PGNum82 (MissionType67/PuzzleKind33). PGNum82 Client step rewards map thresholds 10–130 to groups11948–11960. These Client config values do not prove Server progress/claim rows; don't infer PGNum from command0 arg0=0 or hardcode either board in the raw adapter. See `R188607_Type47_Mission_vs_PPVer2_PointGathering_Config_Lineage.md`.
   - **Existing Server data candidate only:** `CompetitionEventHandle.Handle_PointGatheringMyInfo` reads `UserPointGathering(fdPoint, fdAccPoint)` and emits the separate compact `PointGathering_MyInfoAck`. This cannot be substituted for raw2184 command1's status/header/count/variable-row/nested-key response. The source tree has no demonstrated raw2184 data/claim schema; no live DB schema was inspected.
   - **Mission RewardBtn request milestone:** the linked Atelier Reward dialog's `RewardBtn` emits raw2184 command5 with arg0=Mission page PGNum (from the Mission loader's object field) and arg1=integer property `rewardPoint`. The capture handler now logs both args. Incoming selector5 is structurally status/key/value but has not been proven as this action's ACK; keep expectedResponseCommand=-1. The property semantics, runtime values, reward catalogue and claim transaction remain open. See `R188607_PointGathering_Raw2184_Client_Protocol_Deep_Dive.md` §11.
   - **Mission row claim request milestone:** row `GetBtn` and `AllGetBtn` use outer raw370, body `[Int32 9, Int32 rowKey]`. AllGetBtn iterates ten rows and sends individual claims only when Client keyed state is 2. Downstream Client success/failure consumers are now located at `0x141726890` / `0x1417269F0`, with wrappers `0x1415EB790` / `0x1415EBFF0`; these are not yet tied to raw629/raw66 receive parsers. Candidate raw370→logical733 and raw629 entries remain outside explicit approval lists; raw66 has no profile-table entry, and raw629/raw66 parser bodies remain unverified. Existing logical733 Server reward handler may lack kind9 `MissionInfo` hydration because ordinary user-mission load excludes kind9; the Type47 page's preceding add/load path is not proven. **Safety follow-through:** `Type47MissionRowClaimR188607Handle` now intercepts logged-in R188607 raw370 requests with first Int32 kind 9 before logical dispatch, captures `[9,rowKey]` and connection/session identity, and returns without ACK/DB mutation. Other raw370 kinds are not captured by this guard. See `R188607_Type47_Mission_GetBtn_Raw370_Contract_Gap.md` §9.
   - **G01 cross-feature capture correlation:** EventChannelRenewal raw requests, My Atelier inner6, Season Pass GetBtn raw1000 and Stock Exchange raw2168 now log ConnectionId/Session, matching PointGathering raw2184, TR Auction raw2170 and the raw370 kind-9 guard. This is diagnostic correlation only; it does not attribute the legacy EventChannelRenewal family to an Atelier control.
   - **Still open:** semantic names for command-1 fields and nested keys, authoritative R188607 progress catalogue/data source, per-user persistence, reward semantics, and transaction rules. Other outgoing commands 2/5/7/9 have known request shapes, but their response pairings are not assumed. Keep raw2184 separate from legacy `CompetitionEventHandle.Handle_PointGatheringMyInfo` and its `PointGathering_MyInfoAck` contract.
   - Client resource and configurable-value inventory: `reports/R188607/R188607_PointGathering_Client_Resource_Crosscheck.md` and `reports/R188607/R188607_PointGathering_Configurable_Parameters.md`.
   - **Client ACK parser milestone:** TR Auction request 4→ACK5 has the conditional optional Int64 plus `state:Int32` / `time:Int64`; request 6→ACK7 has `count` plus 25-byte records (`type:Int32, take:Byte, bid/item/bidCost/minCost/maxCost:Int32`). Callback/vtable bindings are traced to `OnRecvGetAuctionInfo` and `OnRecvGetAttendanceResult`. ACK9/11/13/15 are status-only. See `R188607_EventChannelRenewal_Bootstrap_Trace.md` §29.
   - **Join argument milestone:** request cmd12's second Int32 is parsed from the Atelier `BiddingPrice` Edit control; GUI `MaxNumChars=20`; first Int32 remains opaque and the local `+0xE4` comparison value is only an upper-bound candidate. See §30 and `R188607_PointGathering_Configurable_Parameters.md`.
   - **2026-12-22 resource boundary:** Research `eventchannelauction.data` Entry2 (`SelectIndex="2"`) provides Atelier GUI paths and raw integer JoinWait/Bidding/Break values 5/10/5; the unit is not specified. `eventchannelauctionresult.data` provides GUI paths only. Neither supplies live Auction `state/time` or attendance rows. The independent Server-time protocol and Client synchronized Unix-millisecond clock are now traced; see `R188607_PointGathering_Configurable_Parameters.md` §§11,13 and Bootstrap Trace §31.
   - **2026-12-23 Client state/time crosswalk:** ACK5 state maps 1=`AuctionStart`, 2=countdown, 3=`BattleState7`, 4=`AuctionResultWait`, 5=`AuctionResultEnd` (unknown fallback=`BattleState7`). State2 `time` is an absolute Unix-epoch-millisecond deadline in the Client's synchronized Server-time Clock. The conditional optional Int64 (status1/6) is also consumed by a timer against that same clock, but its business meaning is unresolved. Server-time request raw762→logical716 is answered by `HandlePingTime` with `DateTimeOffset.UtcNow.ToUnixTimeMilliseconds()`; logical ACK1287→raw1926.
   - **Still open:** authoritative current Auction phase/state and deadline source, phase transition rules, optional Int64 meaning, status-result semantics, attendance source, bid/item/cost semantics, transaction/settlement rules and authoritative R188607 DB structures. Do not derive state/deadline from static timer integers or invent an empty ACK.
   - Preserve capture-only guards until the data source, business rules and transaction behavior are proven. Keep raw2170 separate from raw2162→logical2170 Thank Offering; future ACKs must use the raw-send transport seam.

4. **G01-004 — My Atelier individual reward**
   - **Client parser milestone:** inner7 `EVENT_REWARD_ACK` is status Int32, then on success a count Int32 followed by `count` pairs of Int32 values (8 bytes per pair). A one-pair result calls vtable slot `+0x3310`; zero/multiple-pair results call `+0x3318`. The callback pair values are forwarded into Client keyed state, but their business meanings are not proven. See `R188607_Lobby_Event_Control_Separation_Type47.md` §My Atelier EVENT_REWARD_ACK inner7.
   - **Request contract already traced:** inner6 sends selected-row DWORD from row `+0x80`, second Int32 zero, and flag 1. Selected-row DWORD semantic remains unresolved. Server acceptance test now asserts the argument offsets and trailing sequence-byte frame accounting.
   - **Group-read status:** CollectionGroup23→CollectionType187 and Atelier Category CollectionGroup21→CollectionType175 use separate R188607-specific read routes, each counting distinct CollectionNum IDs and reusing the Client-verified ACK5 order with DB-failure no-ACK behavior. Deployed DB and live UI refresh remain unverified. **Still open for individual claims:** selected-row argument meaning, authoritative reward rows, atomic claim rules, duplicate protection and inner7 status/error semantics.
   - Keep current R188607 inner6 capture-only guard fail-closed until evidence supports implementation.

5. **G01-005 — Remaining Lobby Event controls and mission status**
   - **Season Pass GetBtn protocol milestone:** Client `GetBtn` sends raw outer 1000 with `PassKind:Int32`, constant byte 3, `GroupIndex:Byte`, trailing byte 0. Client expects raw1743 Reward ACK: status, count, 20-byte rows, then one metadata block (two Int32, two bool bytes, two Int64, subCount and 3-byte subrecords). R188607 raw1000 is intercepted before the legacy switch and remains capture-only. The first two Int32s used by the Client's local key/value update are the metadata fields, not the first two fields of each 20-byte reward row. See `R188607_NewSeasonPass_Client_DataAndProtocol.md` §§5,10.
   - **Season Pass data milestone:** Atelier Kind19/Group1 has Free and Plus reward tracks, 50 levels each; all 100 reward-map entries resolve to Client reward-detail rows. Ticket items are 132379/132380, CompetitionEventType34. Keep raw1000 capture-only until PassKind/GroupIndex runtime mapping, authoritative user state and duplicate-safe claim transaction are proven.
   - **UpgradeBtn Shop bootstrap milestone:** clicking the Season Pass `UpgradeBtn` builds the selected offer context and calls the generic Shop service. The Client sends raw requests 1689 (Shop Category), 806 (Shop Display List), 677 (User Buy Count List) and 1389 (User Wish List). All four are already mapped/dispatched in R188607 Server source; the wish-list response is only an empty placeholder ACK. Existing handlers were not changed. See `R188607_NewSeasonPass_Client_DataAndProtocol.md` §9.
   - **Still open:** map the selected Upgrade offer's ItemDesc/ShopDisplayNum to authoritative Shop data; trace the later buy/confirm button to its exact outbound purchase serializer and prove whether it uses `SHOP_BUY_PRODUCTS_TOGETHER_REQ` (or another purchase route); verify Server-side price, currency and inventory transaction semantics. Do not treat UpgradeBtn itself as a purchase or grant.
   - **SeasonPassBtn UserInfo bootstrap is now traced:** Type47 dispatcher → V2 dialog method `0x1401E4A40` → raw1199 empty-body request; existing Server route 1199→1805 loads UserInfo rows and returns logical1723→raw1330. Parser/serializer body order is aligned for subCount=0. See `R188607_NewSeasonPass_Client_DataAndProtocol.md` §11.
   - **Still open for Season Pass UserInfo:** verify live DB values for `fdFreeSPRewardLvl` / `fdPlusSPRewardLvl`, because Client normalizes the two response bytes as booleans (`byte==1`); establish whether 3-byte per-row subrecords should be non-empty and where their authoritative state lives. Do not normalize/clamp without live schema/row evidence.
   - Trace the remaining SeasonPassBtn child actions, ExchangeBtn, CollectionBtn and other feature callbacks from R188607 Client callsites.
   - **Event Mission Status Client parser milestone (2026-12-23):** Client builder at 0x140703250 sends raw1123 with one Int32 selector 6; raw756 parser at 0x1406CFC4D reads type:Int32, value:Int32, flag:Byte, valueA:Int64, valueB:Int64, stringLength:UInt16, stringBytes and calls CTRNetEventHandler slot252. Callback accepts types 3 and 4–6; type6 has an additional UI-state-gated branch. Raw1625 reads signed Int16 before slot253, but its error meaning is unresolved. The old 27-byte body is the exact fixed minimum for an empty string, not a wrong-size packet; it echoes selector6 as type6 and zeros the remaining fields without authoritative values. R188607 now intercepts raw1123/selector6 before logical205 and withholds that synthetic type6 response/DB lookup. See R188607_OneDayMission_Event_Status_Client_Protocol.md.
   - **Still open:** semantic names/ranges for all ACK fields, request selector meaning, status/error mapping, authoritative per-user OneDayMission source and any transaction/schedule conditions. The static Client catalogue is not a Server state contract; see R188607_OneDayMission_Event_Status_Configurable_Parameters.md.
   - Keep OneDayMission Event Status separate from Type47 MissionBtn raw2184 command0 and from Lobby Quest raw1185/1412/1565 until a Client call path proves any relationship.
   - **Root control follow-through:** MissionBtn → Mission UI initializer raw2184/cmd0/arg0=0 is confirmed; MissionDlg/GetBtn/AllGetBtn child callbacks remain open. LotteryBtn dispatcher branch exists, but root GUI labels it `//LotteryBtn`, so active reachability is unproven. CollectionBtn opens a distinct controller; its query timing/group is not assumed from My Atelier. ExchangeBtn uses generic key `0x4E2A`, while PawnShopBtn uses key22/mode2; keep both separate, and continue resolving their controller/vtable targets and child actions.
   - Do not conflate Emblem Event List/User Info with Lobby Event.

6. **G01-006 — Integration verification**
   - Build the exact changed solution/configuration.
   - Run focused acceptance tests, including the R188607 raw370 kind-9 guard, Group23→CollectionType187 and Group21→CollectionType175 distinct-ID reads / DB-failure no-ACK checks, EventChannelRenewal, PointGathering, TR Auction raw dispatch, TR Auction Server-clock domain and My Atelier inner6 claim isolation checks wired into the manual compatibility workflow.
   - Test clean server startup and live R188607 path: Lobby → Event Channel → Event page → feature actions.
   - Record each evidence level; no completion claim without live Client evidence.

## Change boundary

- Production changes are limited to G01-owned Lobby Event handlers, serializers, data access, narrowly required LOGIN_OK integration, and focused tests.
- Do not change unrelated Type155/Type49/PC Room/MyRoom/Emblem/social/gameplay logic.
- Do not change shared opcode translation or generic ACK behavior unless an exact G01 packet path proves it necessary and regression tests cover other profiles.
- Keep ClientProfileId=R188607 behavior isolated from other profiles.
- Client R188607 is the specification; 2021 DB/server is reference-only.

## Nine-group board

See `.ai/WORK_REGISTRY.md` for the canonical nine groups, scope ownership, exclusions, dependencies and acceptance gates. G01 is the only active implementation queue; G02–G09 remain registered and queued.

   - **2026-12-22 root-bit update trace:** setter 0x14081BE2F is reached from UI-manager routine 0x140ADE1A0; its code walks UI objects and performs rectangle/state checks before setting mask 0x2 at +0x18. This suggests (but does not prove) a frame/update-order dependency for the Type47 second guard. Still open: resolve root virtual +0x110 target and prove whether the exact loaded root is in the manager collection before activation. No Server-side flag patch is justified.
   - **2026-12-22 root Dialog creation/reuse closure:** Atelier root record parent index=-1, d8=0, d9=1. Parser allocates and zeroes its 0x158 descriptor; initializer/decoder leave descriptor +0x110 zero. Generic factory checks +0x110 before object creation, so this root cannot reuse an existing Dialog. Type2 factory creates a new Dialog; base constructor 0x1416D6820 writes mask 0x2 to object +0x18 at 0x1416D6949 before registry insertion. Concrete Dialog +0x110 is a no-op and +0x40 only initializes the subcontrol. §15 update-order hypothesis is formally withdrawn; the two UI-manager setters relate to other node classes. See gate report §§16–17. Continue with effective PartyType/loadGUI first-gate diagnostics or a separately proven later Dialog-specific clear.

## 2026-12-22 — G01 My Atelier Group23 → CollectionType187 implementation

- Client config `atelier_myateliercollectiondata.data`: `CollectionGroup=23`, `GetRewardIndividual=true`, tab `CollectionType=187`, schedule start `2023-06-01 00:00:00`, end `2027-09-13 06:00:00` (timezone unknown).
- Client collection catalogue: group row `fdGroup=23,fdType=187`; item list contains 80 `fdType=187` ArtDrawing item rows and only three `fdType=23` Inferno rows. Full provenance and field inventory are recorded in `R188607_PointGathering_Configurable_Parameters.md` §10.
- Added `MyAtelierGroup23R188607Handle` for only R188607 raw2169 / inner2 / group23 / flag0. It queries owned `fdType=187` rows and queues the existing `PackedItemCollectionValueAck` inner5 response.
- Inserted this handler before `ItemCollectionR188607Handle` inner6 capture and the generic logical switch. My Atelier individual reward claim remains isolated and capture-only.
- Added the handler to the explicit AgentServer project compile list, a focused Node acceptance script, and the manual build workflow. No opcode mapping or shared `LobbyHandle` code changed.
- Verification boundary: GitHub readback/source assertions only. No deployed DB count, local Node execution, GitHub Actions run, Windows Release build, or live R188607 Client validation is claimed.

   - **2026-12-23 Resource selector/config cross-check:** Parent Type47 loader selects PPVer2 `ActiveIndex=3` / PGNum87 / HarvestType386 / PuzzleKind37; Mission child loader independently selects DailyMission `ActiveIndex=6` / PGNum82 / MissionType67 / HarvestType386 / PuzzleKind33. In `essenpointgathering.txt`, PGNum87 is `fdUsing=false` (end `2026-02-11 06:00:00`) while PGNum82 is `fdUsing=true` (end `2026-12-22 07:00:00`). Dates remain raw strings with timezone/boundary unknown. Full selector fields, Research revision/blob SHAs and UI/protocol/DB/gameplay boundaries are in `R188607_PointGathering_Configurable_Parameters.md` §16. This does not prove why the root Event page is blank or map raw2184 arg0=0 to either PGNum.

- **2026-12-23 Feature Matrix / gate parameter consistency:** corrected `R188607_Atelier_Type47_Feature_Request_Matrix.md` so it no longer calls the Type47 check a TeamIndex gate or joins the visible EventChannelBtn click to Type47 activation without the missing child GUI/row callback. The actual gate is the Client `CNetClientManager+0x9788` PartyType comparison (147 < value < 150, accepting 148/149) plus loaded-root predicates; `TeamIndex1=148` is a separate room UI resource field. Refreshed the source revision/blob provenance in `R188607_Type47_Gate_Configurable_Parameters.md` to current Server HEAD `ec4d47c…`.

## 2026-12-25 — G01 source-acceptance execution boundary

The exact bodies of these existing static test scripts were executed through the functions V8 runtime with an in-memory fs/path shim populated only from GitHub-read files at the branch head: r188607_itemcollection_group23_type187_acceptance.js, r188607_tr_auction_raw_dispatch_acceptance.js, r188607_pointgathering_raw_dispatch_acceptance.js, and r188607_event_channel_capture_acceptance.js. All four passed. The corrected Type47 ServerSetting/PartyType acceptance script also passed in the same type of harness. These runs are source-level JavaScript assertion executions, not Node CLI execution, not Actions workflow execution, not a C# build, not a database query, and not a live Client test.
## 2026-12-25 — G01 acceptance matrix at branch snapshot 4549815dabc9d6d9b956a5aa4106a6edabe9c70c

Eight focused source-acceptance scripts passed against GitHub-read files from the same Branch snapshot:
1. `tools/tests/r188607_type47_gate_source_order_acceptance.js` — PASS.
2. `tools/tests/r188607_itemcollection_group23_type187_acceptance.js` — PASS.
3. `tools/tests/r188607_tr_auction_raw_dispatch_acceptance.js` — PASS.
4. `tools/tests/r188607_pointgathering_raw_dispatch_acceptance.js` — PASS.
5. `tools/tests/r188607_event_channel_capture_acceptance.js` — PASS.
6. `tools/tests/r188607_myatelier_itemcollection_reward_capture_acceptance.js` — PASS.
7. `tools/tests/r188607_tr_auction_server_clock_domain_acceptance.js` — PASS.
8. `tools/tests/r188607_eventchannelbtn_selector_evidence_acceptance.js` — PASS.

Execution method: each exact JavaScript body was invoked in the functions V8 runtime with an in-memory fs/path shim populated by source and report files read from this GitHub branch. This checks the static assertions against one coherent checked-in snapshot. It is not Node CLI execution, not GitHub Actions, not a C# compile/build, not a DB query, and not a live Client test.

Scope covered: Type47 PartyType/ServerSetting source order and cached raw193 producer; Group23→CollectionType187 vs Group21→175 and inner6 claim-route isolation; TR Auction raw2170 request dispatch and server clock domain; PointGathering raw2184 and EventChannelRenewal capture-only routes; selector/native child dialog/factory evidence boundaries; no inferred ACK or configuration value.

Runtime boundary remains open: actual installed R188607 selector GUI/root resolution during Lobby initialization, visible EventChannelBtn callback/row selection, same-session raw193 Client map completion/+0x93D0 and atoi result, deployed DB row/value, and live Event page rendering. No Windows build, Actions run, deployed DB test, or live Client test was performed.
## 2026-12-25 — G01 root-path frontier and final static acceptance pass at branch snapshot f039f2a189817f5f2de44c7229f41972a8f998dd

### Static acceptance
All eight G01-focused source acceptance scripts passed against source/report files read from this exact GitHub Branch HEAD:
1. `tools/tests/r188607_type47_gate_source_order_acceptance.js` — **PASS**.
2. `tools/tests/r188607_itemcollection_group23_type187_acceptance.js` — **PASS**.
3. `tools/tests/r188607_tr_auction_raw_dispatch_acceptance.js` — **PASS**.
4. `tools/tests/r188607_pointgathering_raw_dispatch_acceptance.js` — **PASS**.
5. `tools/tests/r188607_event_channel_capture_acceptance.js` — **PASS**.
6. `tools/tests/r188607_myatelier_itemcollection_reward_capture_acceptance.js` — **PASS**.
7. `tools/tests/r188607_tr_auction_server_clock_domain_acceptance.js` — **PASS**.
8. `tools/tests/r188607_eventchannelbtn_selector_evidence_acceptance.js` — **PASS**.

Execution method: exact JavaScript bodies were run in the functions V8 runtime using an in-memory `fs/path` shim populated from GitHub-read files at this same HEAD. This is source-level assertion execution only; it is not Node CLI, GitHub Actions, C# compile/build, deployed DB or live Client testing.

### Latest root-resource finding
- Re-decoded Research `gui/lobby/lobby.gui` (Research main `9be91d63932e102f3f6e887f44d81dd665279d94`, blob `e953f3c82345410055149b2c73b13e2387805e8d`) after whitespace-stripping the base64 payload. The decoded size is 97,865 bytes, matching the Git tree size.
- The full decoded blob contains two `EventChannelBtn` ImageButton records at byte offsets 2363 and 51103, a third filename substring inside `1024_EventChannelBtn02.png` at 61477, `ChannelModeDlgBase` and `ChannelBonusBase` as separate Frame records, and two distinct `GoToPark_169` ImageButton records at 49733 and 97217. `NewImg2025_Atelier` is a visual Image record.
- Neither ASCII nor UTF-16LE scanning finds `SubLobbyFrame` / `SubLobby` anywhere in this checked resource. Native code nevertheless asks tree/path resolver `0x1416D72A0` for `SubLobbyFrame/EventChannelBtn` and stores the result at `CTRLobbyUI+0xEC8`. This mismatch raises a root-identity question; it does not establish a null return or absence from the installed Client.
- The tree/path resolver `0x1416D72A0` is distinct from the child-dialog resource resolver `0x1413E1CA0` for `LobbyChannelDlgEvent.gui`. The next discriminator is actual RCX/root RTTI and the first/second child lookup return values at Lobby initialization. Keep GoToPark_169 separate.

### Verification boundary
No production C#, opcode mapping, ACK body, SQL/DB row, runtime setting or non-G01 group was changed. No Windows build, Actions run, deployed DB query or live R188607 Client test was performed. Visible ImageButton → native callback, selector row → TypeID47 and Parent Event Page rendering remain unproven.
### G01-001 — New active frontier after root provenance closure (2026-12-26)

- Root identity is **statically resolved**: CTRLobbyUI+0x18 is the loaded gui\FrameBase\Main_Frame.gui root; CTRLobbyUI+0xF90 is the separately loaded gui\lobby\lobby.gui root.
- The EventChannelBtn path SubLobbyFrame/EventChannelBtn is walked against Main_Frame at 0x14123CCCF, then stored at +0xEC8. The separate ChannelModeDlgBase anchor and selector child preload use the Lobby root.
- **Do not** continue asking which root/RCX pointer is passed; the constructor data flow proves it. Do not treat missing SubLobbyFrame in lobby.gui as a mismatch.
- Research `main` revision `b3d8e191e06aadc5932c1b74cd3066180571bceb` now includes `gui/framebase/main_frame.gui` (Blob `671a7fe8f122eaa86a3746d3dcf5c4f2e6effac0`). However its decoded bytes do not contain `SubLobbyFrame`, `SubLobby` or `EventChannelBtn` in ASCII/UTF-16LE, while native code walks `SubLobbyFrame/EventChannelBtn` against Main_Frame. Treat this as a resource revision/overlay/runtime-tree discrepancy; do not infer null. Capture the installed Main_Frame root and the first/second child lookup results.
- Selector child descriptor is now found in latest Research: `gui/lobby/lobbychanneldlgevent.gui` has two active `2025Atelier` ImageButton descriptors at byte offsets 19,194 / 33,638; `eventchannellistinfo.txt` maps `2025Atelier,45,47`. This supersedes old descriptor-absent statements. Still open: visible EventChannelBtn click registration, active duplicate selection, row callback→TypeID47 slot/factory, mixed-case path resolution and same-session PartyType/useCompetitionEvent/raw2170 correlation.
## 2026-12-26 — G01 Main_Frame root provenance closure + current eight-test regression pass

Static Client disassembly resolved the previous root identity question: `CTRLobbyUI+0x18` is the loaded `gui\\FrameBase\\Main_Frame.gui` root; `CTRLobbyUI+0xF90` is the separate `gui\\lobby\\lobby.gui` root. `SubLobbyFrame/EventChannelBtn` is walked against Main_Frame at `0x14123CCCF` and stored at `+0xEC8`; `ChannelModeDlgBase` and the preloaded `LobbyChannelDlgEvent.gui` child use the Lobby root. The absence of SubLobbyFrame from lobby.gui is expected. Main_Frame.gui itself remains unavailable in accessible resources; next obtain that file or capture its runtime child tree. See Frontier §33 / Native NameDispatch Trace §20.

### Regression acceptance at source snapshot `e2c112c4db0c4cb80b78c07c39fe54fccda38fa7`

All eight G01 acceptance scripts passed:
1. `tools/tests/r188607_type47_gate_source_order_acceptance.js` — **PASS**.
2. `tools/tests/r188607_itemcollection_group23_type187_acceptance.js` — **PASS**.
3. `tools/tests/r188607_tr_auction_raw_dispatch_acceptance.js` — **PASS**.
4. `tools/tests/r188607_pointgathering_raw_dispatch_acceptance.js` — **PASS**.
5. `tools/tests/r188607_event_channel_capture_acceptance.js` — **PASS**.
6. `tools/tests/r188607_myatelier_itemcollection_reward_capture_acceptance.js` — **PASS**.
7. `tools/tests/r188607_tr_auction_server_clock_domain_acceptance.js` — **PASS**.
8. `tools/tests/r188607_eventchannelbtn_selector_evidence_acceptance.js` — **PASS**.

Execution method: exact JavaScript test bodies were run in the functions V8 runtime with an in-memory `fs/path` shim populated from GitHub-read source files at the same branch HEAD. This is source-level assertion execution only—not Node CLI, GitHub Actions, C# compile/build, deployed DB, runtime Server, or live R188607 Client testing.

Change boundary: no production C#, opcode, ACK serializer, SQL/DB, PartyType, LOGIN_OK or runtime configuration changed. The only code-like file adjustment in this pass was the selector evidence acceptance script; G01 behavior remains unvalidated live.
## 2026-12-26 — G01 current-frontier regression set (8/8 PASS)

All eight G01-focused acceptance scripts passed at branch source snapshot `ebe45a711577f7ba1e556cb3c864bce7260164c5`:
1. `tools/tests/r188607_type47_gate_source_order_acceptance.js` — **PASS**.
2. `tools/tests/r188607_itemcollection_group23_type187_acceptance.js` — **PASS**.
3. `tools/tests/r188607_tr_auction_raw_dispatch_acceptance.js` — **PASS**.
4. `tools/tests/r188607_pointgathering_raw_dispatch_acceptance.js` — **PASS**.
5. `tools/tests/r188607_event_channel_capture_acceptance.js` — **PASS**.
6. `tools/tests/r188607_myatelier_itemcollection_reward_capture_acceptance.js` — **PASS**.
7. `tools/tests/r188607_tr_auction_server_clock_domain_acceptance.js` — **PASS**.
8. `tools/tests/r188607_eventchannelbtn_selector_evidence_acceptance.js` — **PASS**.

Execution method: each exact JavaScript test body was run in the functions V8 runtime with an in-memory `fs/path` shim populated by GitHub-read source/report files from this same branch HEAD. This is static source assertion execution only—not Node CLI, GitHub Actions, C# compile/build, deployed DB, runtime Server, or live R188607 Client testing.

The selector guard now also checks Main_Frame vs Lobby root identity, nine SubLobbyFrame lookup paths, distinct Lobby-root NpcMatchMode/Rainbow controls, EventChannelBtn false/true state writes and the conditional notification boundary. Visible ImageButton callback registration, Main_Frame child lookup result in the installed package, selector row→TypeID47 and live Event page activation remain unverified.

## 2026-12-26 — G01 latest selector-resource frontier (supersedes older absence notes)

- Latest Research `main` revision `b3d8e191e06aadc5932c1b74cd3066180571bceb` now contains `gui/lobby/lobbychanneldlgevent.gui` (Blob `c6f99c6b7d252cec8d447a76006545c7e796928c`), with two active `2025Atelier` ImageButton descriptors at byte offsets 19,194 and 33,638, plus matching catalogue row `2025Atelier,45,47` from Blob `dc0c791fc8dc394cb2e49cf7dbb3dd3521e8e3c6`.
- This supersedes the older statement in this file that the actual child selector descriptor/TypeID47 row was absent. Keep the older dated analysis as history; use Frontier §37 and [R188607_Lobby_Channel_Selector_Descriptor_Crosscheck.md](../reports/R188607/R188607_Lobby_Channel_Selector_Descriptor_Crosscheck.md) as current evidence.
- Research also contains `gui/framebase/main_frame.gui` (Blob `671a7fe8f122eaa86a3746d3dcf5c4f2e6effac0`), but the decoded file has no `SubLobbyFrame` / `EventChannelBtn` string despite native lookup against Main_Frame. Do not assume the runtime lookup returns null; obtain the installed package or capture resolver result/tree.
- **Still open:** visible `EventChannelBtn` ImageButton → `CTRLobbyUI::onButtonClick` registration; which duplicate `2025Atelier` descriptor is actually hit-tested; selected-row callback → TypeID47 factory/slot +0x90; installed provider's path-capitalization behavior; same-session `useCompetitionEvent` setting map, PartyType and raw2170 command4.
- Keep `GoToPark_169` distinct. Do not change raw opcode maps, generic ACKs, LOGIN_OK or settings to force the page. Existing Group23→CollectionType187 read remains separate; Auction/PointGathering response handlers stay capture-only where contracts are unresolved.
- The PointGathering parameter report was rechecked: PGNum87 is `2026-02-11 06:00:00` in the source `yyyy-MM-dd HH:mm:ss` string; PGNum82 is a different row ending `2026-12-22 07:00:00`; no timezone or raw2184 arg0→PGNum binding is proven.
- Current Main_Frame note: the Research file is present but does not serialize the nine `SubLobbyFrame/*` names. Preserve the exact mismatch rather than repeating generic root-identity research.

## 2026-12-26 — G01 catalogue parser frontier

- **Parser correction:** result record 3 (`+0x48`) is string data; records 4 (`+0x60`) and 5 (`+0x78`) independently feed two numeric tree keys. Their producer/meaning is unknown, so neither is mapped to CSV values 45 or 47. Do not claim `EVENT_CHANNEL_TYPE=47` is a numeric tree key. See Frontier §40 and the corrected parser trace.
- Exact trace: [R188607_EventChannelListInfo_Native_Parser_Trace.md](../reports/R188607/R188607_EventChannelListInfo_Native_Parser_Trace.md), Native Trace §25, selector parameter ledger §11.4.
- **Refined native result:** parser slot `+0x168` is called by Client routine `0x141622080`, with explicit `onRecvCompetitionEventPointGatheringRankAck` diagnostics; it is not identified as a raw2184 selector. The neighboring TeamPointAck uses a distinct receiver and is mapped raw426/logical1632. Slot `+0xD8` belongs to a separate keyed-tree update routine `0x1416369F0` and remains semantically unassigned. See [Raw2184 Deep Dive §14](../reports/R188607/R188607_PointGathering_Raw2184_Client_Protocol_Deep_Dive.md).
- **Next:** trace the producer/caller of the +0xD8 16-byte keyed-tree update to identify its data domain; trace display-order field `45` consumer and first capture `2025Atelier` → active GUI descriptor; then close selected-row callback → TypeID47 slot `+0x90`. Keep RankAck-labelled callback and legacy TeamPoint raw426/logical1632 pair outside raw2184 unless a direct dispatch edge proves otherwise.

## 2026-12-26 — G01 parser field-mapping correction

- **Parser correction:** result record 3 (`+0x48`) is string data; records 4 (`+0x60`) and 5 (`+0x78`) independently feed two numeric tree keys. Their producer/meaning is unknown, so neither is mapped to CSV values 45 or 47. Do not claim `EVENT_CHANNEL_TYPE=47` is a numeric tree key. See Frontier §40 and the corrected parser trace.


## 2026-12-26 — G01 parser post-matcher vector and corrected key boundary

- Updated [R188607_EventChannelListInfo_Native_Parser_Trace.md](../reports/R188607/R188607_EventChannelListInfo_Native_Parser_Trace.md) §§3–6, Native NameDispatch Trace §25, selector parameter ledger §11.4 and selector descriptor cross-check §8 to withdraw the unsupported “capture group 3 → atoi → TypeID47 tree key” conclusion.
- Exact R188607 EXE: parser `0x141057C20` uses input regex `(.+?),(.+?),(.+?)`, then invokes helpers `0x14008F9B0`, `0x1400D7BB0` and `0x14008F300` before counting the downstream 0x18-byte record vector at `0x141058039`. The downstream indices cannot be equated with regex capture indices without tracing those helper transformations.
- Result index 3 (`+0x48`), conditional on count > 3, is string-copied/appended. Result index 4 (`+0x60`), conditional on count > 4, feeds the first tree key via `atoi` call instruction `0x141058248`. Result index 5 (`+0x78`), conditional on count > 5, feeds a second tree key via `atoi` at `0x14105858C`. The exact producer/meaning of records 3–5 and mapping to CSV columns remain unproven.
- For `2025Atelier,45,47`, the header still defines field 3 as `EVENT_CHANNEL_TYPE`, but its text `47` is not proven to be either numeric key. Independent TypeID47 factory support remains a separate confirmed fact. No Server opcode/ACK/PartyType/LOGIN_OK/DB change is justified.
- **Next G01 trace:** resolve the producer/descriptor conversion chain into the downstream 0x18-byte vector and the source of records 4/5; trace the consumer of order `45`; trace the first-field `2025Atelier` binding to one runtime selector descriptor; then close selected-row callback → TypeID47 vtable slot `+0x90`. Keep duplicate choice, installed path resolution and the visible EventChannelBtn callback as independent open edges.
- This is static Client binary analysis/documentation only. No C# build, Server runtime, DB runtime or live Client click test was performed.


## 2026-12-26 — G01 match-result index mapping confirmed

Supersedes the previous provisional note that capture-to-tree mapping remained unproven. Helper `0x14008EBB0` adds 2 to a logical regex result index; matcher `0x1400D7BB0` requests logical result0 and compares begin/end with the whole line. Absolute slot2 is full match; slots3/4/5 are capture groups1/2/3.

For `2025Atelier,45,47`: group1 is control name `2025Atelier`; group2 `45` feeds the first native tree; group3 `47` feeds the second native tree. Source header names field3 `EVENT_CHANNEL_TYPE`. Resource key47 is not raw opcode47, PartyType148/149 or TeamIndex1=148.

**Next G01 task:** trace both native-tree lookup consumers; bind `2025Atelier` to one of the duplicate active GUI descriptors; follow selected-row callback to TypeID47 factory/vtable slot `+0x90`. Continue separately with visible EventChannelBtn callback registration and installed resource resolution. No opcode/ACK/DB/LOGIN_OK change; no build or live Client test.


## 2026-12-26 — G01 vector consumer and selected-name producer frontier

The EventChannelListInfo capture mapping and parser storage are resolved (parser trace §§3–7; Frontier §41). The current native route is now:

- Parser sorts rows by order using a temporary stack RB tree, then flattens {TypeID, control-name} records (0x28-byte stride) into catalogue vector +0x40/+0x48.
- Persistent TypeID RB tree is separately rooted at catalogue +0x58; do not confuse it with the temporary order tree or the child name association map.
- EventChannelBtn handler calls builder 0x1410620D0 at 0x141243039 with child context [CTRLobbyUI+0x2C80], EDX=1.
- Builder checks child root +0x10, iterates the sorted vector, resolves each control name through 0x1416D6E10, applies pre-factory 0x141058C50, calls TypeID factory 0x141059330, and inserts a name-keyed child-context association via 0x141063960 (call 0x14106235F).
- Builder's second phase matches child selected-name state +0x40 against the name map, copies {TypeID, control, name} to child context +0x30, calls TypeID dispatcher 0x141059540, and on AL=1 invokes control setter 0x1416D4610(true) and stores selected TypeID/control at +0x30/+0x38.

**New active task:** trace the full xref/write set for child-context selected-name string +0x40, from first assignment through reads in 0x1410620D0. Identify the concrete GUI event/command handler that writes it and connect its source ControlID/descriptor to 2025Atelier. Do not call 0x141063960 map insertion a callback or 0x141059540 the mouse callback. Keep these separate: (1) EventChannelBtn visible input registration, (2) selector row selection event registration, (3) name→TypeID/control association, (4) TypeID dispatcher, (5) installed resource path/runtime result. Duplicate descriptor selection and installed resource resolution remain open. No Server opcode/ACK/DB change; no live Client test or build was performed.


## 2026-12-27 — G01 selector-row native route advanced

- **New static route:** primary `CTRLobbyUI::onButtonClick` has a dynamic `Event_` prefix branch. It checks the first six bytes, strips the prefix, and calls `0x1410629C0` with the remaining name and child context `[CTRLobbyUI+0x2C80]` (root callsite `0x14124322C`).
- **Shared selection helper:** `0x1410629C0` looks up the suffix in child-context map `+0x20`, extracts TypeID and GUI control, calls `0x141059540`, then on success activates the selected control and stores TypeID/control at `+0x30/+0x38`.
- **Second candidate:** RTTI `.?AVCTREventModeChannelUI@@` is confirmed from COL `0x142666370`; its vtable slot `+0x28` is `0x141062F10`, which resolves a GUI object's name at `+0x60` and passes it to the same helper.
- **Important correction:** the selection helper clears context string `+0x40`; it does not write the incoming name there. Do not keep treating the +0x40 writer as the sole selector-row route.
- **Next:** trace the producer/registration that turns descriptor `2025Atelier` into the root callback identifier `Event_2025Atelier`, or proves the CTREventModeChannelUI slot+0x28 callback is attached to the row. Then distinguish the two duplicate descriptors using the installed GUI/resource path. Keep visible EventChannelBtn parent registration separate.
- **Evidence:** exact Client SHA-256 `9b7526b6b2bc49864e47cada8111c84923b9246c8d8dff4382358b241713057a4`; detailed addresses and proof table in Frontier §44. Static analysis only; no server source/protocol/DB/config change, no build, no live Client click test.


## 2026-12-27 — G01 selector-name static binary regression test

- Added `tools/tests/r188607_event_selector_name_dispatch_acceptance.js`.
- It accepts a path to the Client EXE, parses PE32+ sections, verifies the exact SHA-256, then checks the Event_ prefix/suffix dispatch, child name-map TypeID/control offsets, TypeID dispatcher/control-state calls, and CTREventModeChannelUI RTTI/vtable edge.
- Executed locally with Node.js against the Library binary: **PASS, 29 checks**.
- Scope is static binary evidence only; no live click, Server build or integration test.


## 2026-12-27 — G01 CTREventModeChannelUI resource-load edge

- Parent object-creation callsite `0x14122E845` installs vtable `0x141ED54B0` on a newly initialized CTREventModeChannelUI child object and stores it at parent `+0x10`.
- Parent then calls `0x141061BC0` at `0x14122E8C2`.
- The loader references `gui\\lobby\\LobbyChannelDlgEvent.gui` at VA `0x141ED5480`.
- This proves static parent→child instance→resource-load path; installed-package resolver result and duplicate descriptor runtime choice remain open.
- Static test `tools/tests/r188607_event_selector_name_dispatch_acceptance.js` now contains 34 checks and passed locally against the SHA-verified binary.

## 2026-12-27 — Selector parameter ledger synchronized with native callback trace

Updated `R188607_Lobby_Channel_Selector_Configurable_Parameters.md` §11.3 and added §11.6. It now records the proven `Event_` suffix route and CTREventModeChannelUI convergence, while preserving the unresolved `2025Atelier` descriptor→callback registration and duplicate-choice boundaries. No tunable value, schedule or Server setting was found or changed.


## 2026-12-27 — G01 root/child GUI resource crosswalk

Research main revision `b3d8e191e06aadc5932c1b74cd3066180571bceb` contains:
- `gui/lobby/lobby.gui` Blob `e953f3c82345410055149b2c73b13e2387805e8d`: two `ImageButton / EventChannelBtn` records at name offsets 2,363 and 51,103.
- `gui/lobby/lobbychanneldlgevent.gui` Blob `c6f99c6b7d252cec8d447a76006545c7e796928c`: two `ImageButton / 2025Atelier` records at offsets 19,207 and 33,651.

The third root literal at 61,477 is only the sprite filename `1024_EventChannelBtn02.png`. The resources close the previous missing-resource evidence gap but not duplicate selection, installed package identity, native pointer-to-record correlation or callback registration.

Next: correlate the instantiated control pointers with the exact listener-vector insertion/registration path for `CTRLobbyUI`; separately trace the CTREventModeChannelUI callback binding for the selector row. Do not assume either duplicate is active from file order. Static resource test: `tools/tests/r188607_lobby_eventchannel_resource_acceptance.js`.


## 2026-12-27 — G01 next frontier: listener-vector insertion and PPVer2 parser

New proven root path: CTRLobbyUI's `onButtonClick` is vtable slot `+0x28`; generic broadcaster `0x140031440` dispatches listener slot `+0x28`; control lookup resolves `SubLobbyFrame/EventChannelBtn` and stores the pointer at `+0xEC8`. The EventChannelBtn handler opens the selector through `0x14122EA70` mode 2 and `0x1410620D0` mode 1, except when `[this+0xF40] == 9`.

Next, trace the exact writer that inserts CTRLobbyUI into the EventChannelBtn control's listener vector and CTREventModeChannelUI into the 2025Atelier row's listener vector. The broadcaster vector is at `+0x170/+0x178`; it invokes slot `+0x28`. Then trace the PPVer2 parser's use of `ActiveIndex="3"` and the TypeID47 page resource resolver. Do not infer the meaning of state 9 or change settings. Keep duplicate descriptors and installed package resolution open until proven.


## 2026-12-27 — G01 PPVer2 parser closed; resume callback binding

Completed this increment:
- Proved native CTREventChannel_PPVer2MainDlg parser 0x1402289A0 loads EventChannelPPVer2Data.data, reads ActiveIndex string "3", selects record "3", and stores GuiPrefix/HarvestType/PuzzleKind/PGNum at +0xB8/+0xD8/+0xDC/+0xE0.
- Proved PGNum87 filters fdPGNum in EssenPointGathering_StepReward.txt and selects 11 rows (point 50–600; reward groups 12345–12355).
- Proved the LotteryBtn name branch reaches PPVer2 method 0x1402248C0, which builds ItemLotteryLvBtnDlg.gui and ItemLotteryBase.gui paths from GuiPrefix. Matching Research resources are present.
- Added a dedicated PPVer2 configurable-parameter report and static acceptance test.

Next G01 task (do not repeat the completed parser work):
1. Trace the exact writer/registration call that inserts CTRLobbyUI into the EventChannelBtn listener vector.
2. Trace the exact writer/registration call that inserts CTREventModeChannelUI into the 2025Atelier row listener vector.
3. Reconcile Main_Frame root resource (which lacks serialized SubLobbyFrame/EventChannelBtn names) with the runtime attachment/lookup path; do not assume the missing node is present in that file.
4. Close the visible selector-row click -> TypeID47 slot +0x90 -> selected-row handoff.
5. Keep the Research LobbyChannelDlgEvent GUI file present in the evidence model; the remaining gap is the precise descriptor/callback mapping, not file existence.

No Server/DB/opcode/ACK/config implementation changes are authorized from this evidence alone.


## 2026-12-27 — G01 callback-container separation; resume at +0x460 owner

The latest native pass resolved a structural distinction, not the EventChannelBtn registration itself:

- Generic input dispatch at 0x14100DD1A / 0x14100DD3F / 0x14100DD64 / 0x14100DD89 passes each selected child control's +0x460 event-source subobject to broadcaster 0x140031440.
- Broadcaster 0x140031440 reads listener vector +0x170/+0x178 and invokes virtual slot +0x28. The sibling broadcaster 0x140031B04 reads the same vector but invokes slot +0x10; neither function appends listeners.
- Named-control callbacks use a different CGUIControl vector at +0x1E0/+0x1E8/+0x1F0, with 0x40-byte records. Helper 0x1412480A0 -> 0x1416D9F80 appends; dispatcher 0x1416DA030 invokes slot +0x10 on the stored callable.
- CTRLobbyUI named bindings found in the inspected registration batch are GoBuff, GoEveryDay, GoItemLottery, Close, SkipBtn and TutorialBtn_01. EventChannelBtn was not in that batch, which is bounded absence only.

Resume by identifying the constructor/vtable for the actual CGUIControl+0x460 event-source subobject, then trace the writer that mutates its +0x170/+0x178 vector. Keep that independent from the named-control +0x1E0 list. After the add writer is proven, resolve both EventChannelBtn and selector-row (2025Atelier) listener registrations. See Frontier §46.

No Server/DB/opcode/ACK/config implementation changes are justified by this finding.


## 2026-12-28 — G01 CommandTarget route supersedes event-source-only click hypothesis

The primary Lobby button callback route is now traced through the CGUIButton command proxy, rather than assuming the `CGUIControl+0x460` notifier vector must contain CTRLobbyUI:

- CTRLobbyUI ctor chain: `0x14123B762 → 0x141025540 → 0x1413E09B0 → 0x1419D1C50`, establishing CCommandTarget inheritance.
- CCommandTarget generates a generation/slot ID, stores it at target+8, and registers its pointer in CCommandManager+0x40 via `0x1419D2370`.
- CGUIButton proxy `0x1416ECA40` reads button+0x208, validates it against Manager+0x18, resolves Manager+0x40 pointer and invokes target vtable+0x28. It passes GUIControlID and CCommandID separately.
- Generic factory `0x14002E520` copies intermediate descriptor+8 → button+0x208, while descriptor+0x10 is separately registered as GUIControlID.
- CTRLobbyUI virtual callback resolves its GUIControlID to a name and compares against EventChannelBtn at `0x141242FCC`; its matching branch invokes selector builder `0x1410620D0` at `0x141243039`, except when Lobby state+0xF40 equals 9.
- allocCommandID/setCommandID use a CCommandManager name tree at +0x78 with a separate +0x88 counter. The equivalence of this tree's node+0x40 value to generation-tagged CTarget IDs has **not** been proven.

**Next exact target (do not return to generic listener-vector hunting as the only theory):** trace the intermediate ImageButton descriptor producer and its +8/+0x10 field origins; trace the caller/writers of allocCommandID/setCommandID and prove the ID-domain bridge; then bind the actual target/control IDs to the two EventChannelBtn records and separately to the 2025Atelier row.

Research root resource remains blob `e953f3c82345410055149b2c73b13e2387805e8d`, two EventChannelBtn descriptors at name offsets 2,363/51,103. Neither duplicate's runtime identity or IDs are proven. Static acceptance: `node tools/tests/r188607_commandtarget_button_dispatch_acceptance.js /path/to/trgame_unpacked.exe` → PASS 67 checks. No live click, Windows build, Server, opcode, ACK, DB or configuration changes.


## 2026-12-28 — G01 CCommandID-to-CTarget subscription bridge resolved

A correction/refinement to the previous “ID-domain bridge unproven” item:
- CCommandManager+0x78 remains the name-to-CCommandID tree used by allocCommandID/setCommandID.
- CCommandManager+0x58 is a separate dispatch tree keyed by CCommandID. Writer 0x1419D1D70 appends the subscriber's generated CTarget ID (from target+8) to the matched command node's recipient vector at node data+0x28.
- Dispatcher 0x1419D20B0, called from GUIButton fallback 0x1416D9780, uses the incoming CCommandID to find that vector, validates each generation-tagged recipient through Manager+0x18/+0x40 and calls recipient vtable slot+0x08.
- Direct GUIButton target dispatch remains a separate path: button+0x208 validates as a CTarget ID and calls target vtable+0x28.

The IDs are not numerically identical; the subscription tree bridges them. What remains open for G01 is which path EventChannelBtn uses and the exact +0x08/+0x10 intermediate descriptor values, control instance and duplicate selection. See Frontier §48.

Next: trace serialized GUI to intermediate descriptor to button+0x208 for EventChannelBtn, preserving the distinction between direct CTarget ID and named CCommandID fallback; then close the corresponding 2025Atelier row callback independently. No Server/DB/opcode/ACK/config changes.


## 2026-12-28 — G01 GUI factory field-source correction; context+0x08 is the next owner proof

The new 0x14002E520 disassembly narrows the factory input:
- The newly created GUI control returns with its generated GUIControlID at control+0x50. The factory reads it at 0x14002E927, writes it into context+0x10 at 0x14002E92A, then registers that output with GUI Control Manager.
- The factory separately reads the pre-existing context+0x08 at 0x14002E95C and copies it to CGUIButton+0x208 at 0x14002E95F.
- Therefore context+0x10 is an output from the created control, not a serialized raw GUIControlID. Do not continue looking for context+0x10 in the GUI resource record.
- Because CTRLobbyUI inherits CCommandTarget and CTarget ctor stores its generated ID at object+8, context+0x08 could be the owning UI's CTarget ID when this UI-load callback runs on CTRLobbyUI. This is a strong candidate direct-dispatch explanation, but the exact dynamic owner context for gui/lobby/lobby.gui is not yet proven.
- The factory calls context virtual slot+0x90 at 0x14002E57F; for CTRLobbyUI that vtable slot resolves to 0x141246C30, while the CTRUserInterface base slot resolves to 0x1413E1AB0. Continue by resolving the exact dynamic owner/call path, then bind context+8 to the two EventChannelBtn records.

Static test: node tools/tests/r188607_commandtarget_button_dispatch_acceptance.js <R188607-client.exe> → PASS 107 checks. No live Client click or Server/DB/protocol/config changes.


## 2026-12-28 — G01 next proof: identify ImageButton factory callback owner

Frontier §50 supersedes any inference that the resolver's first argument is the UI owner:
- CTRLobbyUI constructor 0x14123C0A0 passes a local ControlID holder to resolver 0x1413E1CA0 for both Main_Frame and Lobby roots; Lobby's holder is read from Main_Frame root+0x50.
- Resolver 0x1413E1CA0 forwards that holder/path/output to 0x1416EBC10. This argument is distinct from the generic factory callback's RCX/`this`.
- Factory 0x14002E520 invokes its incoming object's virtual slot+0x90; it copies context+0x08 to button+0x208 and writes generated control+0x50 to context+0x10.
- New test `tools/tests/r188607_gui_factory_context_owner_boundary_acceptance.js` passes 21 checks against exact Client SHA.

Next actions:
1. Trace registration and dispatch of the ImageButton factory callback 0x14002E520 to identify its actual RCX owner for Lobby.
2. Resolve the owner's vtable/constructor and the meaning of owner+0x08; do not assume CTarget ID until proven.
3. Bind the value to both EventChannelBtn ImageButton records and resolve duplicate selection.
4. Continue 2025Atelier row → CTREventModeChannelUI → TypeID47 independently; do not conflate it with the Lobby button route.


## 2026-12-28 — G01 Event Page root-cause priority and Type47 raw193 fallback

**Active priority remains G01-001 → G01-002.** Do not restart general GUI factory/descriptor research. Diagnose the first failure boundary in the real Type47 activation chain.

### New source-level defect addressed
- Client R188607 Type47 reads Client-visible setting key useCompetitionEvent from the settings map rooted at CNetClientManager+0x93C8 and requires atoi(value_string)==34.
- Server raw193/logical1200 is built from only rows with fdOnlyServerSetting=false. Before this change, ServerSettingHolder had no missing-key default for useCompetitionEvent; competitionEventOn=true is a separate Server-only boolean and does not satisfy this Client gate.
- Added a runtime-only default useCompetitionEvent=34 only for selected ClientProfileId=R188607 and only when no matching key exists in the loaded DB settings. It is Client-visible and is added before raw193 packet construction and LoadDBInfo.
- The fallback is memory-only, not inserted into the shared settings table, to avoid leaking an R188607 value into a later R187237 runtime. Existing row value and fdOnlyServerSetting are preserved exactly.
- No PartyType, LOGIN_OK field, shared opcode map, generic ACK, DB row, or other profile behavior was changed.
- Details and configurable parameter record: reports/R188607/R188607_Lobby_Event_Control_Separation_Type47.md §20 and reports/R188607/R188607_Type47_Gate_Configurable_Parameters.md §9.

### Regression and evidence
- Updated tools/tests/r188607_type47_gate_source_order_acceptance.js.
- Executed the exact test body in Functions V8 using GitHub-read source/report files from one branch snapshot: PASS, source-level JavaScript assertions.
- Not performed: Node CLI, GitHub Actions, Windows C# build, DB runtime query, AgentServer runtime, raw193 Client receive capture, or live R188607 test.

### Next actions — stay on Event Page failure path
1. Capture one R188607 login session and inspect TraceR188607Type47ServerSetting (state/value/visibility), R188607 Type47 PartyType resolution, and PartyUserInfo send diagnostic.
2. Confirm the Client receives/parses raw193 and map value is 34; Server enqueue/log alone is not Client receipt proof.
3. Confirm the final Client CNetClientManager+0x9788 value is 148 or 149 immediately before Type47 activation; do not force either value.
4. Determine whether activation emits raw2169 inner2/theme23 and raw2170 command4.
5. If activation emits both, close the raw2170 command4 response/parser contract and any other response that directly blocks the visible Event Page. raw2169 Group23→CollectionType187 already has a Server response path. raw2170 remains capture-only; do not fabricate ACK.
6. If one of the gates fails, fix its actual data path and regression coverage before proceeding. If both pass and requests emit, do not spend time on unrelated GUI factory owner questions.
7. Keep PointGathering raw2184 separate and defer independent auction/mission subfeatures until the Event Page main surface renders.

Remember: the exact deployed DB setting and live Client map/PartyType values remain unknown. The missing-key branch defect is fixed in source, but root cause in the user's running instance is still conditional on runtime evidence.


## 2026-12-28 — G01 follow-up: source-aware raw193 diagnostics and Atelier root-resource closure

### New implementation/acceptance
- ServerSettingHolder now exposes R188607UseCompetitionEventRuntimeDefaultApplied. It resets false on each settings load and becomes true only if the R188607-only missing-key helper actually adds the in-memory Client-visible useCompetitionEvent=34 entry.
- LoginTrafficManager now includes source=R188607RuntimeDefault or source=DatabaseRow in TraceR188607Type47ServerSetting. This makes the post-fallback startup snapshot distinguishable; state/value/fdOnlyServerSetting remain in the same-session log.
- Updated tools/tests/r188607_type47_gate_source_order_acceptance.js to assert reset/application/provenance and the exact source field.
- Exact acceptance test body executed in Functions V8 from one GitHub-read source snapshot: PASS (source-level assertion only). No Node CLI, C# build, Actions, DB or live Client run.

### New Client Resource closure
- Research main revision b3d8e191e06aadc5932c1b74cd3066180571bceb (complete recursive tree, 14,745 entries) contains gui3/2025_atelier/lobby/2025_atelier_lobby.gui and all 31 file-reference occurrences in that root resolve to tracked files.
- Root GUI includes the expected Event lobby controls including MissionBtn, CollectionBtn, SeasonPassBtn, ExchangeBtn, AuctionAdmitBtn, AuctionResultBtn and LotteryBtn.
- Both nested SubDlgRoute GUI resources and all six 2025 Atelier image assets are present; gui/total/1024_baseframe02.png is also present. This supersedes the older §13 note that BaseFrame was absent in Research.
- Status: reports/R188607/R188607_Lobby_Event_Control_Separation_Type47.md §21.

### Root-cause interpretation and active next step
- No new evidence supports a missing root GUI/reference asset in the current Research snapshot. This is not proof of installed CPK parity or runtime load success.
- The ordinary Dialog constructor sets Type47 root bit 0x2 before registry insertion; do not modify the generic factory or patch this bit without direct runtime proof of a later clear.
- Parent Event page render has not been tied to an ACK from raw2169 Group23, raw2170 command4, or child raw2184. Do not invent ACKs to make the parent visible.
- The unresolved first gate is now the effective PartyType at activation (Client +0x9788 accepts 148/149), with actual Client loadGUI return also to be checked. Login source reads usp_login.partyType using GetShort; a positive latest UserCompetitionEventPartyInfo.fdPartyType overrides it. Missing/failed/non-positive DB override preserves usp_login.partyType.
- Next single-session evidence: TraceR188607Type47ServerSetting including source; PartyType resolution and send logs; Client loadGUI failure (if any); raw2170 command4 capture. A command4 capture proves both local activation guards passed. No command4 capture alone remains ambiguous.
- Auction ACK5 body shape is documented but authoritative schedule/phase/deadline source is absent. Keep raw2170 capture-only.


## 2026-12-28 — G01 final source-acceptance matrix at HEAD e167cfa

All eight G01-focused source-acceptance scripts passed against GitHub-read dependencies from one coherent branch snapshot, HEAD `e167cfa664cd24e219a1f41e9d4b5a6d82c269e1`:

1. `r188607_type47_gate_source_order_acceptance.js` — PASS.
2. `r188607_itemcollection_group23_type187_acceptance.js` — PASS.
3. `r188607_tr_auction_raw_dispatch_acceptance.js` — PASS.
4. `r188607_event_channel_capture_acceptance.js` — PASS.
5. `r188607_eventchannelbtn_selector_evidence_acceptance.js` — PASS.
6. `r188607_pointgathering_raw_dispatch_acceptance.js` — PASS.
7. `r188607_myatelier_itemcollection_reward_capture_acceptance.js` — PASS.
8. `r188607_tr_auction_server_clock_domain_acceptance.js` — PASS.

Execution method: exact test bodies evaluated in Functions V8 with an in-memory filesystem shim populated by GitHub-read source/report dependencies from the same HEAD. This is static source/report assertion testing only—not Node CLI, Actions, C# Build, DB Runtime, Server Runtime or Live Client.

**Active next step remains runtime evidence, not broad RE:** obtain one session correlated across raw193 source/value/visibility, effective PartyType and PartyUserInfo send, Client loadGUI result if logged, and raw2170 command4. Keep parent page rendering separate from feature-data ACKs. Do not invent parent-page ACKs, hardcode PartyType, or patch the Dialog factory.


## 2026-12-28 — Direction-separated Client mapping runtime is wired

- AgentServer RX/TX resolvers now read the selected Client directory through ClientOpcodeMappingCatalog; hard-coded R187237/R188607 branches have been removed from both resolver factories. The no-profile overloads remain only as obsolete fail-fast methods, so no implicit R187237 default is possible.
- AgentServer boot validates the selected Client's four Agent map files, loads/snapshots them, and reports approved RX/TX and broad RX/TX counts from that selected data. R188607 still forces RX=true, TX=true and Broad=true after settings load.
- RoomServer now uses the same profile directory model for independent room_rx.tsv and room_tx.tsv files. Its boot check loads and validates both directions; missing or corrupt selected-profile maps cannot silently fall back to another Client.
- Both project files use wildcard Content entries to copy their own direction-specific TSV assets into protocol-maps/<ClientId>/ in the output directory.
- Exact source parity was executed against both Agent source tables and both Room translator source tables: R187237 Agent RX/TX 635/636, approved RX/TX 10/14, Room RX/TX 260/260; R188607 Agent RX/TX 725/725, approved RX/TX 1/1, Room RX/TX 260/260.
- The R188607 old 711 reshuffled-count assertion is corrected to 725; the R187237 headless acceptance has updated table census and explicit profile IDs. The isolation test now checks both Room TSV files against the exact profile source dictionaries.
- TR_CLIENT_MAPS_ROOT enables offline test/replay against an explicit root; production defaults to protocol-maps beside each executable. Map snapshots are cached for process lifetime; restart AgentServer and RoomServer after changing data.
- Verification is source/map-data parity only. No MSBuild/Release build, deployed output-folder inspection, server startup or live Client test has been run here. G01 Lobby Event remains the active feature work after this protocol infrastructure dependency.


## Additional verification — profile boundaries and pre-patch generator

- Agent ingress and egress consume the connection snapshot selected for the Client: ClientConnection RX uses Profile.Rx.Resolve; normal Agent TX uses Profile.Tx.Resolve. The resolver factories load separate files for the explicit ClientProfileId and no-profile overloads throw.
- Room ingress uses the session ProtocolProfileId in RoomServer/RoomServer/AgentServer.cs before dispatch. Room egress uses RoomOpcodeTranslator.TryTranslateTx in RoomServer/RoomServer.Structuring/Account.cs before WrapRoomInnerPacket/AgentConnect.Tell. The data files therefore cover both active Room directions, not just map storage.
- The pre-patch exporter tools/gen_client_opcode_maps.js was executed in an isolated V8 test harness against the exact fetched profile source files. It generated all 12 expected output files in an in-memory filesystem, with counts matching the committed manifests for R187237 and R188607. This is generator execution, not a local Node CLI run or disk write.
- Exact source-to-file parity for all 12 committed mapping files passed. Both new JS acceptance files and the generator pass JavaScript syntax compilation; the R188607 protocol acceptance test also passes syntax compilation after fixing a pre-existing duplicate const declaration.
- GitHub Actions returned no workflow runs or status checks for the latest commit. MSBuild, deployed startup, output-directory copy verification and Live Client validation remain pending.


## 2026-12-28 G01 — Party Info / Today Game DB-first checkpoint

- Confirmed raw1280/logical598 and raw1682/logical301 already dispatch in `ClientConnection.cs` to `CompetitionEventHandle.Handle_GetPartyPointInfo` and `Handle_TodayGameInfo`; do not add duplicate handlers.
- Party Info calls `usp_competitionEvent_partyInfo`; exceptions are caught and can produce an empty list. Actual procedure body is not in the tracked main DB dump.
- Today Game response is currently hardcoded in `CompetitionEvent_TodayGameInfo.cs` and does not consult DB. Do not expect DB edits to alter this serializer.
- Read-only DB inspection script: `database/diagnostics/G01_competition_event_map_readonly.sql`. Run it before proposing any DB row change. It inspects the stored procedure bodies and schema/data candidates without mutations.
- ACK queue/Client parser acceptance remains unverified. Next: obtain script result sets, then correlate same-session outgoing logical ACK 599/302 and trace their R188607 receive-side parsers. No production code or DB data changed.
- Full boundary: `reports/R188607/G01_Competition_Event_Map_DB_First_Checkpoint.md`.


## 2026-12-28 — G01 PartyJoin R188607 Client contract checkpoint

- Client executable `trgame_unpacked(1).exe` was materialized from Library and SHA-256 verified as `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`.
- Static disassembly of Client VA `0x14079D460` confirms PartyJoinOK success ACK: 4-byte status, 16-bit PartyType, 16-bit SubPartyType, 32-bit reward count, then 20-byte reward records. PartyType writes to Client manager +0x9788; SubPartyType writes to +0x978A. Failure branches to the failure callback.
- R188607 resource `script/eventchannel/eventchannelgameroomui.data` entry 8 (Atelier) confirms `TeamIndex1=148` and room kinds 392–400. Existing Type47 comparator accepts 148/149, but the resource proves only TeamIndex1=148; second PartyType and SubPartyType mappings remain unproven.
- Excluded old resources: `eventchannelrenewal/eventchanneldata.data` only describes 2022/2023 events; `roomgui/gameroomuichannelpartyjoin.data` has only old 2021/2022 entries; `EssenCompetitionEvent_MapOption.txt` row fdNum=34 is a map-option row (map 5157, 8–8 players), not Server fdEventType=34.
- Existing Server handler is already reached by raw220/logical1706. It passes `useCompetitionEvent` (34) into `usp_competitionEvent_partyJoin`; missing EventType-34 DB configuration is the current demonstrated DB error, not a missing handler.
- New evidence report: `reports/R188607/G01_R188607_PartyJoin_Client_Contract_and_DB_Seed_Requirements.md`.
- Do not seed speculative PartyType 149 or SubPartyType rows. Next: trace Client consumer of the 20-byte reward vector; identify the Client's second PartyType/SubPartyType source; compare PartyJoinOK and PartyUserInfo serializers against their Client parsers; then construct a reversible EventType-34 migration.
- No production C# or DB mutation, build, DB runtime test or live Client success test was performed.


### G01 PartyJoin serializer/resource follow-up — 2026-12-28
- Current `CompetitionEvent_PartyJoinOK.cs` matches Client parser VA `0x14079D460`: Int32 result, Int16 PartyType, Int16 SubPartyType, Int32 reward count, five Int32 values per 20-byte reward record.
- Client consumer VA `0x141666610` advances 20-byte records and consumes only first three DWORDs through `0x141666400`; the final two are ignored by this consumer. Do not rewrite this serializer for the NULL fdPartyType error.
- Research `essencompetitionevent_itempoint.txt` has four rows for PartyType 148 (item IDs 132388/132394/132400/132406; points 100/1000/10000/50000) and no PartyType 149 row.
- Research `essencompetitioneventwinnerreward.txt` has no EventType 34 row; `essencompetitionpointreward.txt` has no CompetitionType 34 row. This is negative evidence only; it does not prove PartyJoin must return zero rewards.
- PartyType 148 is supported by two independent Client resources; PartyType 149 remains only gate-accepted, not resource-proven. SubPartyType mapping remains unknown. PartyUserInfo parser at VA `0x14079CC00` remains a separate contract to compare.
- Updated focused report §9–10. Next exact steps: trace PartyUserInfo parser/serializer, trace reward callback, identify authoritative current Party/SubParty source. No DB seed or production source edit yet.


## 2026-12-28 — G01 PartyUserInfo Client parser / serializer mismatch
- Disassembled SHA-verified R188607 Client at VA `0x14079CC00`. Common header is status DWORD, PartyType WORD, SubPartyType WORD, first collection count DWORD.
- The first collection is nested: each record reads eventType byte, two DWORD values, a nested count DWORD, nested byte-pairs, then one trailing byte. After that collection the parser reads two DWORD footer values and a second top-level count, followed by a second nested collection.
- Current `CompetitionEvent_PartyUserInfo.cs` emits each populated row as eventType byte + five DWORDs + trailing DWORD zero. This is not the observed nested grammar: the Client interprets the current rewardLevel DWORD as nested count. Populated packets can therefore shift the remaining stream. Do not claim non-empty serializer compatibility.
- Empty serializer branch writes three trailing DWORD zeros after count=0, which aligns structurally with the Client's two footer DWORDs plus second-list count=0. This is not a live callback/UI acceptance proof.
- Focused report: `reports/R188607/G01_R188607_PartyUserInfo_Client_Parser_vs_Server_Serializer.md`.
- No C# / DB mutation, build or live Client test. Next: trace Client callback target via manager vtable +0x2158 at `0x14079D1FA–0x14079D247`, identify both nested collection semantics/footer fields, then inspect actual `usp_competitionEvent_partyUserInfo` result sets before changing serializer. Keep EventType-34 DB seed separate and do not invent PartyType 149/SubParty rows.


### 2026-12-29 — PartyUserInfo byte grammar and DB consumer follow-up
- Re-disassembled Client parser VA `0x14079CC00` from the SHA-verified executable with exact instruction addresses. First collection: outer byte key, two DWORD scalars, DWORD child count, then child pairs of bytes (nested byte→byte map). Two DWORD footer values follow; second collection: outer byte key, DWORD child count, byte-pair children (also nested byte→byte map). The second child pair is packed as a 16-bit value at `0x14079D1C4–0x14079D1CE`.
- Refinement: first collection is inserted into Client manager state at `+0x96F0` before callback; do not state that both collections are passed as separate callback arguments. Callback via vtable slot `+0x2158` at `0x14079D1FA–0x14079D247` receives PartyType, pointers to the two scalar locals, the two footer DWORDs and second collection object. Semantic names still unknown.
- Fetched full `CompetitionEventHandle.cs`: `usp_competitionEvent_partyUserInfo` result consumer expects columns `point`, `accPoint`, `rewardLevel`, `eventType`, `ReceivedSeasonPassRewardLevel`, `SubPartyType`. `SubPartyType` is overwritten for every row (last row wins). This is code contract only; live procedure body/results remain unavailable.
- Current populated serializer still mismatches: widened `rewardLevel` is read by Client as nested child count, but Server then emits only one byte ReceivedSeasonPassRewardLevel plus a DWORD zero, not the required child byte pairs and trailing byte, and its final DWORD cannot replace the two footer DWORDs plus second-list count.
- Current Atelier SeasonPass resource says NewSeasonPassKind=19, NewSeasonPassGroup=1; MyAtelierCollection resource says CollectionGroup=23 and CollectionType=187; neither proves PartyUserInfo nested-map semantics. ItemPoint resource supports PartyType148 only; four Atelier items, AddSeasonPassPoint=false.
- Updated focused report §§7–10. No C# or DB mutation, no build or live Client test. Next: resolve callback implementation and obtain live procedure definition/results before serializer patch; no guessed byte pairs, footer values, PartyType149 or SubPartyType seed.

### 2026-12-29 — PartyUserInfo callback interface follow-up
- The parser callsite 0x14079D1FA–0x14079D247 loads an interface pointer from parent this+0x6618, then invokes its vtable slot +0x2158.
- The parser failure/cleanup path 0x14079D2B4–0x14079D2C4 invokes slot +0x2160 on the same interface object.
- Setter 0x1406C3AD0 writes RDX to [RCX+0x6618]; its function pointer appears at .rdata VA 0x141D78268. The assigned runtime object and concrete callback target are still unresolved.
- Filtered unrelated displacement matches; no class identity or callback semantics were inferred from offset coincidence. Next: trace parent construction/setter invocation, resolve slots +0x2158/+0x2160, then map the live stored-procedure body and representative result rows. No source/DB mutation, build or live Client test.


### 2026-12-29 — PartyUserInfo callback target and second-collection consumer resolved
- First virtual dispatch is now resolved through RTTI: `CTRNetEventHandler` vtable `0x141F51F08`, +0x2158 -> `0x141625C40`; +0x2160 -> failure wrapper `0x141622EC0`.
- Success wrapper conditionally invokes `CTRLobbyUI+0x2D00+0x30` vtable +0x40, then independently sends second collection + both footer DWORDs to `0x1401E9FF0` via global state accessor `0x1401E9D00`. The map is merged into global +0x40; record key 20001 gets footer values at payload +0x48/+0x4C.
- The consumer cross-references the first collection in Client manager +0x96F0 and updates a `MyPoint` property from a first-record DWORD. Related keyed IDs 20000/20001/20003/20016/20024 have consumers but are not semantically named.
- Resource cross-check: Auction Popup GUI has MyPoint1/MyPoint2/MinPoint controls. Trading Post Contribution Point (Type102, threshold/ConsumeCondition 1700) is separately declared; do not equate it to MyPoint without further proof.
- Current state: Client static trace advanced; optional listener writer, record semantics, live stored-procedure body/result rows remain open. No C#/DB change, build or live Client verification.
- Next: trace `CTRLobbyUI+0x2D00+0x30` registration, keyed-record virtual consumers (+0x80/+0xA8), then capture live `SHOW CREATE PROCEDURE tr_game_db.usp_competitionEvent_partyUserInfo` and sample results. Build a wire fixture before production serializer edits.


### 2026-12-29 — PartyUserInfo property/vector semantics tightened
- Correction: `MyPoint` is a generic Client property string. Function `0x1401AFF2B` uses the same property key for a computed sum of counts from item IDs `0x4B1` and `0x4B2`; Auction GUI name matches alone do not identify PartyUserInfo field semantics.
- Correction: `0x1401EA3E4` has two separate paths: a lookup of keyed record 20001 and a non-empty vector passed in as R8. Do not call the R8 vector a child of record 20001 without tracing its caller.
- The R8 vector is 20-byte stride; current loop `0x141666610` reads only DWORD1, DWORD2 and DWORD3, routes them through `0x141666400` and does not read the trailing eight bytes. The dispatcher resolves item descriptors for a subset of first-DWORD cases; not enough to call all records reward entries.
- Next: identify the `0x1401EA3E4` caller/R8 producer and other trailing-byte consumers; resolve `CTRLobbyUI+0x2D00+0x30` listener writer; obtain live SP body/results before serializer edits. No production or DB changes/build/client proof.


### 2026-12-29 — PartyUserInfo mission-message side effects identified
- RTTI proves singleton 0x142B648D0 is CMissionMsgDispatcher, not CGameManager; latter is 0x142A9B050.
- PartyUserInfo success inserts type-1 ID/value pairs (48,1),(27,1),(28,1),(93,1); type1 handler increments ID-indexed state and notifies. It then replays map through type16; type16 looks up supplied IDs in nested state maps, marks matching slots 1 and may send type17 changed-ID notification. Business names of IDs unknown; no Event Map UI linkage assumed.
- Optional CTRLobbyUI listener +0x2D00+0x30 remains unresolved. Lifecycle caller uses slot +0x88 too; destructor clears field, no direct non-destructor writer identified in literal offset xrefs, but helper/alias registration cannot be excluded.
- Next: resource/mission table crosswalk for IDs 48/27/28/93, deeper optional listener registration trace, then request live stored-procedure body/sample rows to map populated PartyUserInfo wire. No C#/DB patch/build/client test.


### 2026-12-29 — Four PartyUserInfo MissionMsgDispatcher keys mapped to legacy GroupList rows
- Client loads `EssenMissionConditionGroup.txt`, `EssenMissionConditionGroupList.txt` and `EssenMissionInfo.txt`; GroupList loader inserts by first column `fdNum`. PartyUserInfo IDs 27/28/48/93 map to mission/group pairs 52/52, 53/53, 86/86 and 135/135.
- These MissionInfo entries have an explicit 2021-01-01 only validity period. Their descriptions are TR item gift, Lucky Item gift, Triathlon completion, and Four Easy Map completion. Do not assign fdNum as mission/group number; GroupDesc separately has numeric group 48/93 records that are unrelated.
- The crosswalk supports the MissionMsgDispatcher interpretation but does not show that these are current Atelier Event Map records. Exact live dispatcher map instance and optional CTRLobbyUI listener remain unresolved.
- Next: trace loader output into type16 state map; continue indirect listener writer hunt; obtain deployed PartyUserInfo stored-procedure body/sample rows before any populated serializer edit. No C#/DB change/build/client test.


### 2026-12-29 — Corrected Mission resource → D050 → type16 bridge
- Resource context under dispatcher +0x08: ConditionGroup indexes +0x00 (fdGroupNum), +0x10 (fdGroupNum aggregate), +0x20 (fdConditionNum); GroupList full map +0x30 and matching fdNum membership set +0x60; MissionInfo +0x40.
- D050 0x14172D050 conditionally links those indexes: D60+0 outer rule by incoming event ID -> child key at +0x1C -> ConditionGroup aggregate via resource +0x10 -> aggregate first DWORD checked in GroupList fdNum set +0x60 -> primary group record +0x00 -> derive vectors and merge to D60+0xD50. It can also emit type15/type12. D50 replay later emits type16 to dispatcher +0x18. All are distinct contexts; no direct loader write into type16 state map.
- PartyUserInfo type1 pairs invoke D9D0; it updates D60+0x18+id*4 then calls D050 with id. D050 requires an outer entry in D60+0 and additional gates. Do not assume all four PartyUserInfo IDs create replay entries.
- ConditionGroup crosswalk from PartyUserInfo GroupList IDs: 27->group52->condition73; 28->53->74; 48->86->203/347/348; 93->135->302/303/304. GroupList fdNum index includes 73/74/203 but not 347/348/302/303/304. Static data only; no runtime allow/deny conclusion.
- Next: find D60+0 outer rule-map producer and confirm presence for IDs 48/27/28/93; map D050 vectors and type12/type15 effects; optional listener and live SP rows; then fixture/serializer. No production C#, DB, build or Client test.


### 2026-12-29 — Critical semantic correction for PartyUserInfo IDs 27/28/48/93
- The PartyUserInfo success wrapper sends (48,1),(27,1),(28,1),(93,1) through outer dispatcher code 0 / operation 1, which updates dispatcher counters and replay IDs. Replay is type16 into dispatcher+0x18 state context.
- Type10 handler populates the same state context from the ConditionGroup secondary index at resourceContext+0x20. That index is built by ConditionGroup loader helper 0x141721760 and is keyed by fdConditionNum. GroupList fdNum is stored separately at resourceContext+0x30 and is not the lookup used by this type10/type16 path.
- Thus IDs 27/28/48/93 in this PartyUserInfo path resolve as ConditionNum: 27->group34/type0/op4/goal0; 28->group34/type2/op2/goal2; 48->group40/type16/op3/goal0; 93->group41/type2/op2/goal1. GroupList fdNum values with same numbers are independent numeric collisions. Withdraw the prior implication that this path uses GroupList mission 52/53/86/135 or their 2021 date.
- Next: trace the cloned ConditionGroup record through 0x14171B4B0 and the nested type16 state consumer; resolve optional CTRLobbyUI listener; obtain the live PartyUserInfo SP body/sample rows before serializer edits. No C#/DB changes/build/live test.


### 2026-12-29 — Superseding correction: PartyUserInfo IDs are D60 root keys (fdType-derived), not ConditionNum
- PartyUserInfo success wrapper uses outer dispatch 0 / operation 1: pair DWORD1/DWORD2 -> 0x14172D9D0 -> D050 with DWORD1. It does not call Type10.
- D050 searches D60+0 by incoming ID. Type9 case 0x141722A0B–0x141722A27 calls C8A0 with GroupNum; C8A0 reads the first primary ConditionGroup row for that fdGroupNum and takes row+0x08 (fdType) as D60 root key. Primary map keeps first row per fdGroupNum.
- Type10 is separate: 0x14171B280 searches resourceContext+0x20 keyed fdConditionNum and calls B4B0 to derive Type9 group messages. Matching numeric ConditionNum rows 27/28/48/93 do not establish the PartyUserInfo field domain. Withdraw the previous §16 interpretation.
- Current resource scan by first row per group: candidate fdType27=9 groups (0/9 GroupList fdNum membership by first condition), fdType28=0 groups, fdType48=16 groups (13/16 membership), fdType93=19 groups (0/19 membership). D050 membership is a conditional sub-branch, not unconditional reject. These counts do not prove active runtime D60 entries.
- Next: trace live Type9/Type10 producer population, D050 vector/type12/type15, optional listener, and live PartyUserInfo stored-procedure rows before serializer design. No C#/DB/build/live-client change.


### 2026-12-29 — G01 ConditionGroup relation builder and CTRLobbyUI callback container
- Refined ConditionGroup resource indexes: primary GroupNum +0x00, secondary aggregate keyed fdGroupNum +0x10, ConditionNum aggregate +0x20; loader helper 0x141721760 consumes (fdConditionNum,fdGroupNum) tuple. GroupList +0x30/+0x60 is separate.
- Type10 B280 -> clone 0x50 ConditionGroup aggregate -> B4B0. CC30 extracts linked DWORD values from pointer entries at record+0x08 (each pointer+0x04). B4B0 builds relation structures in stateContext+0x00/+0x10 and sends Type9 for each linked value. Type9 C8A0 creates D60 relation entries; D050 conditionally evaluates/filter/dependently replays using selector 0x51, evaluator DC30 and side operations 12/15. Do not assign semantic labels to raw fields/codes.
- These are dependency graph population paths distinct from PartyUserInfo's direct op1 -> D9D0 -> D050 path documented in §17.
- CTRLobbyUI+0x2D00 is a shared optional UI callback/container surface with slots +0x40/+0x88/+0xA0/+0xD0/+0x160/+0x168/+0x170/+0x178/+0x180/+0x1D8/+0x1E0; 0x14123CA65 syncs two DWORDs into listener+0x38/+0x3C and stores pointer on owner +0x2C80+0x18. Destructor clears container; constructor has no direct non-null write and no direct non-destructor registration writer is identified. Not proven to own the Atelier Event Map.
- Next: find active Type9/Type10 producer / D60 +0 root population for ids 27/28/48/93; trace CTRLobbyUI +0x2C80 owner and child insertion; obtain live SP body/result rows before serializer edit. No production code, DB, build or live Client change.


### 2026-12-29 — Candidate G01 PartyUserInfo fdType=28 root-map gap
- D60+0 is the PartyUserInfo D050 root map; D60+0x10 is parent CMissionMsgDispatcher pointer, resource context via dispatcher+0x08. D050 searches D60+0 by PartyUserInfo key and skips per-root child/dependency walk on miss.
- Only traced root creator is Type9->C8A0: it follows D60+0x10 to dispatcher/resource context, finds primary ConditionGroup row by fdGroupNum, reads that row's fdType at +0x08 and creates/uses D60+0 root keyed by fdType. ConditionGroup loader retains the first primary row per group.
- Research blob 153ac214aa96134edf33c6b3d32bf4758f303804 census: fdType27 = 9 primary groups; fdType28 = 9 rows but 0 primary (all secondary in same groups whose primary is 27); fdType48=16 primary; fdType93=19 primary. For current resource, no Type9/C8A0 path can create root28.
- PartyUserInfo still increments counter28 through operation1, but absent another root writer D050 cannot perform root-28 child dependency processing. This is a promising static mismatch, not yet live root/UI proof.
- Next: find alternate writers/copies to D60+0; trace D050 root-miss behavior to UI consumer; verify installed resource revision; obtain deployed PartyUserInfo SP body/sample rows before editing serializer/DB. No production changes/build/client test.


### 2026-12-29 — Type47 constructor establishes current PartyType bounds

- Direct Client proof: 2025 Atelier Type47 ctor 0x14016BB50 writes +0x1EC DWORD 0x00960093 (Min 147, Max 150), +0x1E8=34, +0x1F4=386. Constructor resource strings identify the Atelier Lobby and TeamJoin.
- Type47 activation 0x14016CCC0 calls 0x140D3F510; helper compares NetClientManager+0x9788 to this+0x1EC/+0x1EE and rejects <=147 or >=150. Thus only PartyType 148 and 149 pass.
- The generic EventChannelRenewal PartyTypeMin/Max global parser is unrelated; it parses old 2022/23 config ranges 90–105.
- The current Scenario resource's PartyType values 127/128 cannot satisfy this Type47 Gate; do not seed these values.
- +0x1E8=34 is also read by Type47 method 0x14016E940 and used as key in Client manager +0x96F0. It matches Server useCompetitionEvent=34 but does not prove DB rows or SP results.
- Next: trace the actual 2025 TeamJoin/PartyJoin UI callback and determine whether the selected PartyType is sent in the request or assigned by server procedure; resolve EventType34 GameData rows/member counts/subparty set/reward result rows. Keep DB/serializer unchanged until this is sourced. No C#/DB/build/live-client change.



### 2026-12-29 — RandomJoin is wire 207 QUICK_JOIN, not PartyJoin wire 220

- Direct trace: action string RandomJoin -> 0x140D50740 -> packet builder 0x140739F50; opcode 0x00CF written at buffer+8. TSV maps wire 207 to eServer_QUICK_JOIN_REQ.
- PartyJoin request is separately wire 220 eServer_COMPETITION_EVENT_PARTY_JOIN_REQ; its Client builder/body remains unknown. Server handler currently does not read PacketReader fields and relies on SP/state, but that does not prove request220 is empty.
- SelectJoin at 0x140D51AA2 is only generic action registration so far; trace its eventual consumer before mapping it to a wire request.
- Next: locate wire220 builder or captured incoming body; correlate same-session login and persisted PartyType provenance. Do not use 207 payload as PartyJoin schema or make DB edits from inference.



### 2026-12-29 — Main tr_game_db dump unavailable; read-only PartyJoin discovery added

- The main DB SQL dump is only a Git LFS pointer (175,143,181 bytes); the accessible SQL is the log DB's eight-table schema only. Do not claim its absence proves event table/procedure absence.
- Added database/diagnostics/G01_Atelier_PartyJoin_ReadOnly_Discovery.sql for live inspection of PartyJoin/PartyInfo routines and signatures, event/party/subparty tables and columns, and existing PartyType/SubPartyType/PartyPoint distributions.
- Next: run against active tr_game_db; capture actual SHOW CREATE PROCEDURE for PartyJoin and PartyUserInfo, metadata and query outputs; determine event scoping before any DB or handler change. No seed or DDL until verified.



### 2026-12-30 — Live PartyJoin DB contract and R188607 EventType scope fix

- Live MariaDB procedure confirms PartyJoin assigns the least-populated GameDataCompetitionEventInfo PartyType for active EventType and reads the definition from EssenCompetitionEventInfo. The reported EventType34 query has no target rows.
- UserCompetitionEventPartyInfo has no fdEventType. R188607 precheck/login lookup and already-joined fallback now JOIN EssenCompetitionEventInfo and filter active EventType; non-R188607 lookup remains unchanged.
- PartyUserInfo SP returns all event rows without ORDER BY. R188607 ACK header SubPartyType now comes from the active EventType+PartyType row, while all rows remain in the Client collection. Empty active SubParty writes zero; no stale account SubParty reuse.
- Supplied SubParty mappings contain no main 148/149. Do not invent subparty values.
- The supplied addPoint routine does not update EventType34 team aggregates. Trace the actual current Atelier point producer before building team-total behavior.
- Reports/scripts: `G01_Atelier_Live_DB_Procedure_Contract_2026-12-30.md`, `G01_Atelier_Event34_PartyJoin_Status_ReadOnly.sql`, `r188607_competition_event_current_scope_acceptance.js`.
- Next: derive EventType34 Essen+GameData row field values and reward/member-count policy from Client evidence; trace current Atelier team-point producer; finish PartyUserInfo nested-data source. Run local source acceptance and Release build, then login/PartyJoin/PartyUserInfo live regression. No DB mutation or live Client test yet.


### 2026-12-30 — Preserve legacy PartyJoin exception fallback

- Follow-up review caught that the shared PartyJoin SP exception handler also needed the profile-scope flag.
- It now receives `isR188607` from the caller: R188607 uses the active EventType-scoped resolver; other profiles use the legacy resolver.
- Acceptance test updated to assert both branches. Not executed yet; build/live Client test remains pending.

### 2026-12-30 — EventType 34 is a new-Client contract; strict Type47 state provenance

- User's explicit requirement: EventType 34 is defined by the new R188607 Client; its absence in the older Server/DB is expected and is the compatibility gap to implement, not a reason to reject or renumber 34.
- Client proof: Type47 constructor `0x14016BB50` writes `this+0x1E8=34`; Gate `0x140D3F510` accepts only PartyType 148/149. Research resource `essencompetitionevent_itempoint.txt` (blob `c09f2a1c6b14c18e4502396b421df2be046a4ef8`) maps PartyType 148 items 132388/132394/132400/132406 to 100/1000/10000/50000 points; all have `fdAddSeasonPassPoint=false`.
- Legacy generic reward resource audit: JoinRatioReward only EventType10; WinnerReward EventTypes0–19; PointReward EventTypes1–25 (34 in later column is a reward level, not EventType); no Type47 proof that these reward procedures are used by Atelier. Do not seed reward IDs or `fdGroup` from unrelated events.
- Supplied live `usp_competitionEvent_addPoint` updates user point for 34 but its team aggregate whitelist excludes 34. Read-only SQL now searches INFORMATION_SCHEMA routines, triggers and events for actual callers; next export the exact deployed procedure and trace the real item-point producer before writing a reversible migration.
- Source commit `1d96d0bcad9321cede618716e58b25d85bbf11c7`: R188607 login hydration, PartyUserInfo request, and login replay now revalidate active-event membership; no current-event row clears stale PartyType/SubPartyType; scoped SubParty zero no longer falls through to global legacy mapping. Other profiles retain prior behavior.
- Acceptance test extended but not executed. No Release build, DB mutation, server startup or live Client test.
- Next: trace Type47 PartyJoin/UI consumers and DB routine producer references for the four item IDs; derive exact EventType34 Essen/GameData rows and point aggregate semantics; identify whether the generic reward SPs actually back this Client's UI. Keep reward seed and SQL procedure rewrite blocked until grounded.

### 2026-12-30 — ItemPoint file is loaded at Client startup; consumer still unproven

- Client executable SHA-256 `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`: ItemPoint path string is passed from startup resource setup at `0x141907842` to dispatcher `0x140CE5200`, which calls dedicated parser `0x140CE2E40` at `0x140CE5622`.
- Parser reads lines, performs three integer conversions and inserts 12-byte records. Research file blob `c09f2a1c6b14c18e4502396b421df2be046a4ef8` confirms item IDs 132388/132394/132400/132406 → 100/1000/10000/50000 for PartyType 148; fourth flag false on all rows.
- Proven: startup loading and record insertion. Not proven: exact getter/read-side callsite, field-to-column mapping, fourth flag semantics, outgoing packet/DB award path. Packet enum strings `POINT_ADD_USE_ITEM_REQ`, `CONTRIBUTE_ITEM_LIST_REQ`, `ACC_TEAMPOINT_REQ` are not enough to assign Type47 ownership.
- Next: xref the resource manager's read path and trace use of PartyType148/item IDs to outgoing packet. Only then patch Server handler/DB aggregate.

### 2026-12-30 — Correction: Atelier EventType34 score is personal, not team-based

- User clarified that Atelier has no team/faction split; ItemPoint scores are individual player points. Earlier references to a missing EventType34 team aggregate, team-point producer, two teams, or PartyType148/149 as two teams are withdrawn.
- `usp_competitionEvent_addPoint`'s user-level `UserCompetitionEventPartyInfo.fdPoint/fdAccPoint` update is the relevant legacy path to investigate. Its missing team aggregate update for EventType34 is not a defect for Atelier and must not be patched as a team score.
- Do not seed GameDataCompetitionEventInfo/GameDataCompetitionEventSubParty aggregate point totals for Atelier absent contradictory Client evidence. Do not infer that PartyType149 is a second team; its precise role remains unproven.
- Next: trace ItemPoint consumer to personal-score request and confirm whether the four ItemPoint rows feed `usp_competitionEvent_addPoint` or a different personal-score handler; then derive personal point/reward thresholds from Type47 UI/Client resources.

### 2026-12-30 — ItemPoint map first runtime presence consumer located

- Confirmed loader ownership: 0x140CE5200 calls 0x140CE2E40 at 0x140CE5622 with the same resource object in RCX. Parser stores its map at this+0x160 (R14 is the incoming RCX plus offset 0x160 for the map container).
- In accepted row processing, parser executes three integer conversions (first and second DWORDs, third WORD widened into the 12-byte record at offset +8). It stores the first two converted values together in bytes +0..+7 and the third at +8..+11. The Research CSV header orders those first three numeric columns as fdItemNum,fdPoint,fdPartyType; the final fdAddSeasonPassPoint boolean is not converted/stored by this parser path. This maps the record layout to ItemNum/Point/PartyType by source-column order; the boolean's consumption elsewhere is still unresolved.
- First runtime consumer/presence gate: helper 0x140CE6B60 checks candidate object's [object+0x160] != 0 at 0x140CE6C1D. It then checks the candidate's WORD at +2 against one caller-provided DWORD list and its DWORD at +0x9C against another list; only candidates satisfying both list predicates are appended to the caller's output pointer vector. It does not dereference the ItemPoint map records or read the numeric point field.
- Caller found at 0x14011C646: calls 0x140031CD0 to obtain the object passed in RCX, supplies a separate array at [r14+0x14B0] and two temporary value ranges, then invokes 0x140CE6B60. The caller function builds/filters a pointer list; its domain labels and the semantics of the +2/+0x9C fields are not assigned yet.
- Proof boundary: startup parse + map population + one runtime non-null/presence filter are now proven. No evidence yet that the four ItemNum entries are looked up to obtain their point values, no proven fourth-flag use, no outgoing packet builder from this path, and no Server dispatch linkage. Packet enum-name strings remain insufficient. Do not modify the award handler or usp_competitionEvent_addPoint until the actual point read and packet callsite are found.
- Next: resolve caller 0x14011C050 and the object collection at +0xF8/+0x100 in 0x140CE6B60; search for an actual lookup/dereference of the table records (not merely +0x160 non-null), then follow any item award call to the Client packet builder and R188607 dispatch.

### 2026-12-30 — Qualification of the first runtime filter lead

- Correction to the prior wording: the fact that `0x140CE6B60` tests `[candidate+0x160] != 0` does **not** prove that this member is the ItemPoint map. The parser `0x140CE2E40` separately uses its own `this+0x160` as the ItemPoint hash-map object, but equivalence of the parser object class and the candidates scanned by the filter is not proven.
- `0x140031CD0` returns a function-local/thread-safe singleton rooted at `0x14298A2E0`; first-time initialization calls `0x140CBDAA0`, which initializes a broad global registry/root (vtable pointer installed at `0x141E80C70`). `0x140CE6B60` scans the pointer range `[root+0xF8, root+0x100)`; candidates with a non-null member at +0x160 must also match two supplied filter arrays: WORD `[candidate+2]` and DWORD `[candidate+0x9C]`. `0xFFFFFFFF` is a wildcard in either array. The helper only appends candidate pointers; it does not inspect any 12-byte row or `fdPoint`.
- The only caller found for `0x140CE6B60` is `0x14011C646` inside `0x14011C050`. That caller's owning UI/control parser includes names such as `Position_All`, `RareGrade_All`, `NextPosition`, `PrevPosition`, `AllOffBtn`, `UserInfo DlgBtn`, `CharSelect DlgBtn`, and `ItemInfo Btn`; `0x14011C050` processes integer filter vectors stored at object offsets +0x1568/+0x1570 and +0x1580/+0x1588. This is consistent with generic item/resource-list filtering, not evidence of a Type47/Atelier score-award path.
- Current safe label for this branch: **generic resource-object presence/filter lead only**. Withdraw any interpretation that it has already proven an ItemPoint consumer. The startup parser/map population remains proven independently.
- Next: resume at actual read access to the 12-byte map records (keyed by ItemNum) and/or direct code xrefs to packet-name constants. Do not use `0x140CE6B60` as the score getter or attach it to Atelier unless another callsite proves the connection.

### 2026-12-30 — ItemPoint raw Client request route added (capture-only)

- Native Client raw names/IDs: 1150 POINT_ADD_USE_ITEM_REQ; 1303 POINT_ADD_USE_ITEM_ACK; 1258 POINT_ADD_USE_ITEM_FAILEDACK; 1739 CONTRIBUTE_ITEM_LIST_REQ; 472 CONTRIBUTE_ITEM_LIST_ACK; 1224 ACC_TEAMPOINT_REQ.
- Important opcode basis: Client TSV values are raw Client wire IDs. `R188607OpcodeTable` translates supported raw IDs to legacy internal logical handler IDs. These ItemPoint/Contribution/ACC TeamPoint IDs have no active legacy map entry. Do not add them to old logical enums by guessing.
- Added `CompetitionEventItemPointR188607Handle` plus raw-before-logical dispatch for 1150/1739/1224. It captures opaque decrypted frame bytes for R188607 and emits no ACK or DB mutation.
- ACC_TEAMPOINT_REQ remains unclassified and is not treated as an Atelier team score. No team model or score aggregate is introduced.
- Added static acceptance script `tools/tests/r188607_competition_event_itempoint_raw_capture_acceptance.js`; not executed. No build/client test occurred.
- Next: obtain actual client capture for raw 1150 and 1739; decode exact body/ACK record layouts; then design personal `fdPoint/fdAccPoint` update and ACK only from that evidence. Do not use raw 1224 to create Atelier team persistence.
### 2026-12-30 — Raw 1150 request body statically decoded

- Client builder `0x14070DA90` initializes raw 1150 via `0x1406BB240`, serializes incoming EDX as DWORD 0 and literal DWORD `1` as DWORD 1, then sends via `0x1406E8F90`.
- Wrapper `0x140F23050` requires the EDX argument to be positive, gets send context via `0x14003B050`, and calls builder with the same value. Raw 1150 body is therefore exactly 8 bytes: Int32 arg0 (meaning not yet identified) + Int32 1.
- Registration call near `0x14074BF4F` supplies constants 0x47E (1150), 0x4EA (1258), and 0x517 (1303), supporting request/failure/success packet ID relationship. Do not infer parameter semantics beyond IDs.
- Capture adapter decodes/logs arg0 and arg1 at packet offsets 2 and 6 only for raw 1150 and flags an eight-byte body with arg1==1. Raw1739/raw1224 remain opaque. No ACK/DB mutation.
- Next: resolve callback data source for wrapper `0x140F23050` and prove whether arg0 is ItemNum from the ItemPoint config. No build or live Client capture yet.
### 2026-12-30 — Raw1150 ItemNum semantics and Competition Point Potion gate confirmed

- UI action/type 0x00B2 at 0x140F1D62F obtains current PartyType WORD from NetClientManager+0x9788 and selected ItemNum DWORD from [RDI+0x1C]. It calls `0x140CBF290(manager, itemNum, partyType)`.
- `0x140CBF290` performs a 12-byte map row lookup: DWORD row+0 compared to ItemNum; WORD row+8 compared to PartyType. It does not read DWORD row+4 (the point amount).
- Match => `MSG_USE_COMPETITION_POINT_POTION_CHECK` / message ID 0xE12; no match => `MSG_USE_COMPETITION_POINT_POTION_NOT_EXIST` / 0xE13. Confirms Competition Point Potion gate.
- Selected ItemNum is passed into callback wrapper 0x140F23050, which passes the same positive Int32 into builder 0x14070DA90. Builder emits raw 1150 body [Int32 ItemNum, Int32 literal 1]. Capture handler now logs `itemNum` and `arg1`, while leaving ACK/persistence pending.
- Caveat: parser loader dispatcher caller at 0x1419086D2 passes a different singleton (0x142AEF400 via 0x1415CD200) than lookup helper's manager singleton 0x14298A2E0 via 0x140031CD0. Row layout/key contract matches, but direct map-instance identity is not proven; report records the discrepancy.
- Server action must validate active EventType34, allowed PartyType/config, ItemNum, event window, count semantics, replay/duplicate behavior; then apply personal fdPoint/fdAccPoint. No team aggregate logic.
- Next: trace raw 1150 ACK body and Server-side item-use reward semantics; resolve which resource registry is populated for lookup helper. Raw1739 and raw1224 still opaque/unclassified for Atelier.
### 2026-12-30 — Correction: ItemPoint parser and Potion lookup share one singleton

- The parser and Potion lookup use the same singleton `0x14298A2E0`. Startup owner `0x141906630` calls `0x140031CD0` at `0x1419077B9`, saves the result to RBX at `0x1419077BE`, then passes `RCX=RBX` to dispatcher `0x140CE5200` at `0x1419086D2`. Parser `0x140CE2E40` populates map at `this+0x160`.
- UI lookup at `0x140F1D648` obtains the same `0x140031CD0` singleton and calls `0x140CBF290`, which searches that ItemPoint table by `(ItemNum, PartyType)`. The previous note naming singleton `0x142AEF400` for the parser was a mistaken caller attribution and is withdrawn.

### 2026-12-30 — Raw 1303 success-ACK parser decoded

- Client receive dispatcher `0x1406C7380` sends raw1303 to parser `0x14079E780` through jump table `0x1406E5B88`. Parser reads 13 bytes: three Int32 values then one status byte. Raw1258 has no dedicated entry in this receive table and reaches generic default `0x1406E59D7` (only this dispatcher table is covered).
- status4 branch `0x14079E818`: uses opaque key EBX from string helper, adds DWORD0 and DWORD1 to two slots (+0/+4) of keyed pair store at response object+0x96F0; then calls `0x140721370` with DWORD2 and vtable +0x21B8 with DWORD0.
- status0 branch `0x14079EADA`: uses opaque key derived from string lookup and helper `0x1407DAEA0` to add DWORD0 to both pair slots (+0/+4) in +0x96F0; sends raw1280 PARTY_INFO_REQ (no body), calls `0x140721370` with DWORD2, then vtable +0x21B0 with DWORD0.
- `0x140721370` sends raw542 GET_AVATAR_ITEM_ONE_REQ with Int32 DWORD2. Keep it labelled AvatarItemOneArg until sample/dataflow proves it is the original ItemNum.
- Other status invokes virtual slot +0x21C0. No runtime ACK sample. Do not assume DWORD0/DWORD1 are fdPoint/fdAccPoint or infer status0/status4 business names; pair key and semantics are still open.
- Next: trace readers of the +0x96F0 pair store and virtual slots +0x21B0/+0x21B8/+0x21C0 to map fields and key. Then identify raw1258 behavior. Only afterward design personal-score SQL/ACK path; never use team aggregates.
### 2026-12-30 — Raw327 proves the EventType-keyed personal point pair (supersedes prior unknown-field wording)

- Client raw327 `eServer_COMPETITION_EVENT_PARTY_USER_INFO_ACK` is mapped raw327→logical358. Server serializer writes row order: `eventType` byte, `point` Int32, `accPoint` Int32, rewardLevel Int32, season reward level Int32, reserved Int32.
- Client raw327 parser `0x14079CC00` reads PartyType/SubPartyType separately into `[+0x9788]/[+0x978A]`, then uses each row's eventType byte as key into pair store `+0x96F0` and copies `point` / `accPoint` into pair slots +0/+4. `useCompetitionEvent` (`0x141CD8B38`, helper IAT `0x141C67320`) is the active EventType key. It is not PartyType/SubPartyType.
- Type47 UI `0x14016E940` reads EventType 34 from `this+0x1E8`, looks up the same keyed pair, and uses the first DWORD as its displayed point count.
- Consequently raw1303 status4 adds DWORD0→personal fdPoint and DWORD1→personal fdAccPoint; status0 adds DWORD0 to both. The business status meanings remain unresolved. Raw1303 DWORD2 is passed to GET_AVATAR_ITEM_ONE_REQ and is only labelled InventoryRefreshItemArg pending proof that it equals request ItemNum.
- `usp_competitionEvent_addPoint(userNum,point)` matches status0 arithmetic (personal fdPoint/fdAccPoint both +point); it is a candidate path only, not yet confirmed as raw1150 producer. No DB/SP changes made.
- Next: trace which Client confirmation outcome/status produces raw1303 status0 or 4, identify whether status4 sets a distinct accumulator rule, and find Server inventory consume/delete routine for ItemNum before implementation. Do not use team aggregate tables.

### 2026-12-30 — Raw1150 inventory consumption audit (no persistence primitive proven)

- `ItemHandle.Handle_GetAvatarItemOne` → `getAvatarItemOne` → `usp_getAvatarItem` is read-only inventory refresh; it reads rows from `tblAvatarUser`/`tblAvatarUserCharacter`. `m_count<=0` only triggers in-memory stale-cache removal before ACK.
- `CActiveItems.useItem()` decrements only `NetItemInfo.m_count` in an in-memory dictionary; `deleteItem()` / `updateItemCount()` are cache-only. Do not use these as DB consumption.
- `usp_getActiveFuncItem` calls `usp_deleteUserItemList` in its expired-item cleanup branch using a temporary table of expired items. That is not proof of a normal Potion-consume contract.
- Domain-specific procedures `usp_useShoutItem`, `usp_useExtraAbilityItem`, and `usp_shu_useItem` are not validated for Atelier and must not be copied without matching Client/DB proof.
- R188607 raw2064 `USE_ITEM_BY_BUTTON_REQ` maps to logical1121 but has no direct ClientConnection switch case, no PackedAckMap entry, and no LobbyUnhandled case; it falls to unhandled. This generic request is not the Type47 raw1150 Potion request.
- Added read-only diagnostic `database/diagnostics/G01_Atelier_ItemPoint_InventoryConsume_ReadOnly.sql` to discover live inventory deletion routines/triggers and relevant definitions. No DB access or mutation occurred in this session.
- Keep raw1150 capture-only. Next: obtain live MariaDB routine output for `usp_deleteUserItemList` and procedures that modify `tblAvatarUser`/`tblAvatarUserCharacter`; trace status0/status4 producer and confirm raw1303 DWORD2 identity; then design one atomic personal-score+inventory transaction. No team aggregate logic.
### 2026-12-30 — Read-only inventory diagnostic expanded to exact ItemPoint IDs

- The SQL diagnostic now queries `tblAvatarItemDesc` for four Potion ItemNums and scans both `tblAvatarUser` and `tblAvatarUserCharacter` for their `fdCount`, `fdUserNum`, and item key. This identifies descriptor class and actual inventory backing without changing data.
- The `tblavataritemdesc.txt` Research asset is 60MB and encoded fetch exceeded the file-tool message limit; UTF-8 fetch is unavailable for its encoding. Do not claim item classification from it. The live DB metadata query is the next authoritative practical check.
- Run `database/diagnostics/G01_Atelier_ItemPoint_InventoryConsume_ReadOnly.sql` against active `tr_game_db` and capture the result sets plus `SHOW CREATE PROCEDURE` for any routine found to modify these tables. Keep all queries read-only.
### 2026-12-30 — Raw1303 DWORD2 is confirmed as inventory-refresh ItemNum

- `0x140721370` sends raw542 `eServer_GET_AVATAR_ITEM_ONE_REQ` with DWORD2 as its only Int32 body.
- Server raw542→logical1324 mapping is present in `R188607OpcodeTable.cs`; ClientConnection dispatches logical1324 to `ItemHandle.Handle_GetAvatarItemOne`.
- `Handle_GetAvatarItemOne` reads one Int32 ItemNum and invokes `getAvatarItemOne` → `usp_getAvatarItem`; procedure reads both `tblAvatarUser` and `tblAvatarUserCharacter` inventory state. So raw1303 DWORD2 is an inventory-refresh ItemNum selector.
- Exact equality with raw1150 request ItemNum remains unproven; do not yet use field2 as a deletion key without validation.
- raw1258 still lands on the examined receive dispatch default/log path `0x1406E59D7`; no dedicated parser body discovered.
- Next: keep status0/status4 reason unresolved; get live read-only DB routine/trigger output and prove raw1150 consumption path before implementing atomic item consume + personal-score update.
## Latest G01 frontier — EventType34 personal AddPoint DB crosswalk (2026-12-30)

- New focused report: `reports/R188607/G01_Atelier_EventType34_Personal_AddPoint_DB_Crosswalk_2026-12-30.md`.
- The user-supplied MariaDB export (`ข้อความที่วาง (1)(8).txt`, 2026-12-29) contains the complete `usp_competitionEvent_addPoint` body. With `useCompetitionEvent=34` and a user membership row whose PartyType joins `EssenCompetitionEventInfo.fdEventType=34`, the procedure reaches its ELSE branch and increments personal `fdPoint` and `fdAccPoint` by the same `point` delta. EventType34 is excluded from both the special daily-cap list and the later aggregate-update whitelist. This is consistent with personal Atelier scoring; do not add 34 to any team aggregate list.
- The supplied `usp_competitionEvent_pointReward` body chooses aggregate `GameDataCompetitionEventInfo.fdPoint` when `EssenCompetitionEventInfo.fdGroup=1`, otherwise personal `UserCompetitionEventPartyInfo.fdAccPoint`. Whether the Atelier Client actually invokes this procedure is not proven; do not seed fdGroup/reward rows until the R188607 reward path/resource is traced.
- The personal AddPoint routine does not consume inventory and declares no explicit transaction. It is not yet a complete raw1150 implementation. Raw1303 status 0 arithmetic matches it, but status0 business meaning and raw1150 status choice remain unproven.
- **Next:** trace Client status0/status4 selection at raw1150 confirmation/callback and the ACK virtual slots +0x21B0/+0x21B8/+0x21C0; obtain live read-only DB output for Potion descriptor/inventory class and all persistent inventory mutators; only then design an atomic personal-score + item-consumption path. Raw1150 remains capture-only; no team aggregate.


### 2026-12-30 — ItemPoint acceptance harness syntax correction

- Fixed a duplicate top-level `const connection` declaration in `tools/tests/r188607_competition_event_itempoint_raw_capture_acceptance.js`; it previously caused a parse-time SyntaxError before any assertion could execute.
- Added a guard that the EventType34 AddPoint crosswalk preserves the personal-only scope and explicitly records that the legacy point procedure does not consume inventory.
- No production handler, opcode, or SQL was changed. The full Node test and Release build have not been executed; GitHub workflow remains manual-only and this script is not currently wired into it.
- Continue with Client raw1303 status selector/callback provenance and read-only live DB inventory-consumption evidence. No team aggregate work.


### 2026-12-30 — Raw1150 sender chain resolved; raw1303 branch labels corrected

- Client executable SHA reverified: `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`.
- Exact UI path: action code `0x00B2` → lookup helper `0x140CBF290(ItemNum, current PartyType)` → confirmation callback `0x140F23050` → serializer `0x14070DA90` → raw1150. Wire body is two Int32s: selected ItemNum and constant 1.
- Four known ItemPoint rows are only PartyType148, not 149; keep PartyType149 purpose unresolved and never infer teams.
- raw1303 status4 increments personal pair fields separately (DWORD0, DWORD1), refreshes raw542 using DWORD2 and invokes vslot +0x21B8. Status0 increments both counters by DWORD0 under key0, refreshes raw1280 and raw542, and invokes +0x21B0. Other nonzero/non4 statuses invoke +0x21C0.
- Withdraw the earlier UI message-name mapping for status0/status4: lookup constants do not directly match the two previously claimed resource keys. Keep labels unresolved until the Client string table lookup contract is proven.
- **Next:** trace the origin of the status byte/key used by the raw1150 Server reply; obtain owner-run read-only inventory diagnostics and exact deployed persistent item mutator definitions; then design/test one atomic personal-score + debit transaction. Do not emit a guessed status, do not mutate DB, and do not add team aggregates.


### 2026-12-30 — raw1303 callback status messages resolved

- Corrected string-table ordinal calculation: the first `LANGUAGECODE\tTHAI` header is not an entry. Callback keys are now aligned exactly to the entries after that header.
- Status 0 → `MSG_CONTRIBUTE_SUCCESS`; status 4 → `MSG_ADD_COMPETITION_EVENT_POINT` with `%d`; status 1 → `HS_ERR_UNKNOWN`; status 2 → `FAILED_CANNOT_CONTRIBUTE_MORE_TODAY`; status 3 → `MSG_DRHELL_BATTLE_CANNOT_INPUT`.
- Status 4 is now the strongest Client-side candidate for raw1150 ItemPoint success, but remains unproven as the Server response contract. No hardcoded reply status.
- Expanded the READ-ONLY inventory diagnostic to list item/use/delete/consume/competition-event routines, schema-wide relevant triggers and scheduled events. It still performs no CALL or mutation.
- Next: obtain the owner's read-only diagnostic output and exact deployed inventory mutator routine bodies; determine whether Potion inventory is in tblAvatarUser or tblAvatarUserCharacter; then design an atomic personal score + debit procedure. Keep raw1150 capture-only and no team aggregate.


### 2026-12-30 — raw1150 response registration confirmed

- Client initializer at 0x14074BF4F calls 0x140767300 with request raw1150 (0x047E), response count 2, raw1303 (0x0517) and raw1258 (0x04EA). The helper iterates both 16-bit response IDs and records them in the request registration structure.
- The callback string-table mapping is resolved: status0 = MSG_CONTRIBUTE_SUCCESS; status4 = MSG_ADD_COMPETITION_EVENT_POINT; statuses1–3 = HS_ERR_UNKNOWN / daily contribution cap / DrHell restriction.
- The raw1150 Server return status remains unproven. Status4 is strongest Client-side candidate for Potion success, but no hardcoded status or handler change.
- **Next:** persistent inventory mutator provenance, actual Potion inventory table, exact deployed routine/trigger bodies, and a single atomic debit + personal score transaction. Keep raw1150 capture-only; no team aggregate.


### 2026-12-30 — raw1303 status map key distinction resolved

- Status4 reads Client setting `useCompetitionEvent` and uses that value as the point-pair key; Type47 Atelier uses EventType 34.
- Status0 parses literal `"0"` and updates only pair key 0, while also requesting raw1280 PartyInfo refresh. It does not update the Type47 key-34 score pair.
- Therefore status4 is required for the raw1303 ACK path itself to update the Atelier score shown by Type47. This is Client-side behavior; the Server raw1150 response still needs implementation and live confirmation.
- Next: owner-run DB inventory diagnostics and exact persistent item mutator definitions, then atomic personal score + one-item debit. No team aggregate.


### 2026-12-30 — Shared ItemPoint gate and fourth field parser boundary

- Found three UI callers of `0x140CBF290`: `0x140F1D648`, `0x1412BFBEE`, `0x14134909C`. All test action `0x00B2`, pass selected ItemNum plus current PartyType and reuse confirmation callback `0x140F23050` / raw1150 serializer `0x14070DA90`.
- Rechecked ItemPoint parser `0x140CE2E40`: it performs three numeric conversions, stores a 12-byte record for ItemNum/Point/PartyType, and does not convert/store the fourth `fdAddSeasonPassPoint` boolean in this Client runtime map.
- This does not prove the Server ignores the boolean. Continue to locate server-side use before deriving `fdAccPoint` behavior from false.
- Next: owner-run expanded read-only DB diagnostic and exact persistent item-debit definitions; resolve DWORD2 equality. No team aggregate.


### 2026-12-30 — raw1258 failure-ACK receive path classified

- The Client initializer registers raw1150 with two response IDs: raw1303 success and raw1258 failure. The receive-dispatch table slot for raw1258 resolves to `0x1406E59D7`, not a dedicated payload parser.
- The target branch calls `0x1407608A0` and logs `[%s]Unknown. protocol=%s` (`0x141D48938`) under `CCommunityClient::dispatchPacket` (`0x141D48960`), then releases the temporary diagnostic buffer. No typed payload reads or packet-specific ACK callback were observed on this slot.
- Classification: registered/named failure response, but generic unknown-protocol fallback in the examined dispatcher. This does not establish an empty body, payload schema, or whether another subsystem handles the ID.
- **Next:** do not synthesize raw1258. Keep raw1150 capture-only; obtain the owner's read-only inventory diagnostic and deployed mutator definitions, then prove one atomic Potion debit + personal EventType-34 score update and capture the actual raw1303 response.


### 2026-12-30 — raw1258 generic response-state bookkeeping qualification

- Incoming dispatcher `0x1406C7380` calls `0x140767240` before the raw parser table, passing `client+0x188` and the incoming raw opcode.
- The helper looks up the registered opcode node and clears its state byte at node+2 recursively across related child nodes. The registration helper `0x140767300` establishes the raw1150 request node and response nodes raw1303/raw1258.
- Thus raw1258 is not completely untouched: generic response-state bookkeeping runs before dispatch. It still has no typed payload parser or packet-specific ACK callback in the examined table; it proceeds to `0x1406E59D7` and the Unknown-protocol diagnostic. Do not invent an empty/body schema.
- **Next:** inventory diagnostic results and exact deployed mutator definitions; maintain capture-only raw1150 pending atomic personal-score + Potion debit proof.


### 2026-12-30 — Live ItemPoint Inventory SQL results received

- User's executed READ-ONLY diagnostic returned ItemPoint descriptors: 132388→(fdCharacter=0,fdPosition=178,fdItemKind=69), 132394→70, 132400→71, 132406→72. This descriptor shape routes to ordinary `tblAvatarUser` in the existing delete procedure.
- The union query over `tblAvatarUser` and `tblAvatarUserCharacter` returned no owner rows for any of the four ItemNums; there is currently no Potion test stock in either store according to this snapshot.
- Relevant tables `tblAvatarUser`, `tblAvatarUserCharacter`, `UserCompetitionEventPartyInfo`, and `EssenCompetitionEventInfo` are InnoDB. The matching trigger/scheduled-event diagnostic result sets had no rows.
- Live routine bodies show `usp_deleteUserItem` and `usp_deleteUserItemList` each issue `START TRANSACTION`/savepoint and their own `COMMIT`; `usp_subtractByType` routes type100/400 through `usp_deleteUserItem`. MariaDB `START TRANSACTION` implicitly commits an existing transaction, so these are excluded from the new combined debit+score transaction.
- The returned `usp_competitionEvent_addPoint` body updates personal `fdPoint/fdAccPoint) for EventType34 and excludes 34 from the party-aggregate whitelist. It has no explicit transaction start/commit or nested calls, but silently leaves when active membership is absent; prevalidate and verify score deltas before committing an outer wrapper.
- **Next:** create the minimal raw1150 atomic design using direct `tblAvatarUser` row DML plus the personal EventType34 score update, with explicit membership/item/expiry validation and rollback checks. Before live acceptance, grant one Potion through a reversible normal item-grant path to a dedicated test account. Do not call the legacy delete/subtract helpers; do not add PartyType149 rows or team aggregate.


### 2026-12-30 — ItemPoint delete-helper Collection side effects pending

- The returned `usp_deleteUserItem` body also updates `UserItemCollection.fdPoint`, deletes `UserItemCollectionElements`, and decrements `fdReleasedItemCount` when an element existed. The first inventory diagnostic did not query these Collection relations for ItemNums 132388/132394/132400/132406.
- A narrower READ-ONLY follow-up is now committed: `database/diagnostics/G01_Atelier_ItemPoint_AtomicDebit_Cleanup_ReadOnly.sql`. It checks full descriptor fields, `EssenItemCollectionDesc`, existing Collection elements, and inventory count/expiry after a normal test grant.
- Do not implement a simplified direct inventory UPDATE until these possible side effects are classified. Keep the debit+personal score in one outer transaction; do not call legacy delete/subtract helpers that start and commit their own transactions.


### 2026-12-30 — R188607 raw1303 ACK wire-send seam confirmed

- The capture adapter receives raw1150 before the shared logical switch and still sends no ACK. No raw1303 ACK enum member/logical alias exists in `Opcodes`/R188607OpcodeTable/approved TX map.
- `ClientConnection.SendAsync(NetPacket)` invokes the profile TX resolver; `SendAsyncRaw(NetPacket)` calls `EncryptPacket(payload, false)`, preserving framing/encryption while bypassing the outer TX map. This is the appropriate isolated future sender for an already-proven raw wire opcode 1303; it also bypasses normal ProtocolDump TX logging, so explicit outcome logging is required.
- Client raw1303 body is 3 Int32 + status byte. Status4 is required for EventType34 point pair updates. Do not add synthetic legacy enum/TX entries.
- Extended `G01_Atelier_ItemPoint_AtomicDebit_Cleanup_ReadOnly.sql` to inspect Collection table engines/keys, score table lock keys, active event settings, EventType34 definitions and event-scoped 148/149 membership.
- **Next:** execute that READ-ONLY follow-up; once the relevant tables and membership are proven, prepare an atomic transaction that reproduces applicable Collection cleanup and calls transaction-neutral personal AddPoint. Keep raw1150 capture-only until one Potion owner row and runtime response are verified.


### 2026-12-30 — Raw1150 C# transaction owner requirement

- `AgentServer.Database.MySqlCommandHelper` creates/opens its own connection and does not expose a `MySqlTransaction` binding. It cannot be used to sequence the inventory debit, Collection cleanup and personal AddPoint in one caller-owned transaction.
- The R188607 event handler already uses direct `MySqlConnection` / `MySqlCommand` for scoped DB reads. A future raw1150 handler should own one direct connection+transaction and bind every command (including `CALL usp_competitionEvent_addPoint`) to it. Keep AddPoint transaction-neutral; the wrapper owns commit/rollback and verifies the exact score deltas before sending raw1303 status4.


### 2026-12-30 — Separate normal Potion test-grant path identified

- User-supplied routine output shows `usp_giveItemByUserNum` resolves the descriptor tuple `(fdCharacter,fdPosition,fdItemKind)` and inserts/increments ordinary `tblAvatarUser`. Its own START TRANSACTION/COMMIT means it is a separate grant operation, never a nested raw1150 debit helper.
- Known tuples: 132388→(0,178,69), 132394→(0,178,70), 132400→(0,178,71), 132406→(0,178,72).
- Extended the cleanup READ-ONLY diagnostic to retrieve exact `information_schema.PARAMETERS` metadata for grant/delete/AddPoint routines. No test Potion was granted. Do not draft/run a grant until exact signature, `fdCanStack` and a dedicated test user are confirmed.

## Superseding G01 update — EventType32 reference and Atelier RoomKind gap (2026-12-30)

- User supplied the follow-up SQL results. Legacy EventType32 -> Main PartyType140 exists; Essen subparties 141/142 are Team A/B and GameData maps those legacy subparties. This is a reference shape only: the user's explicit Atelier requirement remains personal EventType34 points, not team aggregation.
- Legacy point/reward rows in the supplied result cover EventTypes 7 and 19–22; they do not establish EventType34 reward levels/items. Do not copy them into Atelier.
- `usp_getRoomKindID` selects RoomKindID, GameMode, Channel, PlayMode from `essenroomkindid`. PlayerCount schema has PK fdRoomKindID and fdMin/fdMax/fdUse, but actual rows for Atelier RoomKinds392–402 were not supplied.
- Added `database/diagnostics/G01_Atelier_RoomKind_PlayerCount_PartyJoin_ReadOnly.sql` and report `reports/R188607/G01_Atelier_EventType34_PartyJoin_RoomKind_Followup.md`.
- **Next:** execute that read-only SQL and return RoomKind392–402 rows, PlayerCount392–402 rows, and SHOW CREATE bodies for PartyJoin + AfterProcess. Then map raw220 Client request fields to the routine and determine the smallest R188607-only single-party membership path. Do not seed 148/149, subparties, rewards or room caps from guesses. raw1150 remains capture-only.
 
## 2026-12-30 — Live PartyJoin procedure + missing Atelier room rows

- User returned full schema/indexes and live `SHOW CREATE` for PartyJoin/AfterProcess. `EssenCompetitionEventInfo` PK=PartyType; GameData main-event PK=(EventType,PartyType); UserCompetitionEventPartyInfo PK=(UserNum,PartyType), stores personal fdPoint/fdAccPoint, no EventType column.
- RoomKind392–402 and PlayerCount392–402 result sets were empty. Do not infer Channel/PlayMode/capacity or seed those IDs.
- Active settings: competitionEventOn=true, useCompetitionEvent=34. Legacy PartyJoin selects PartyType only from GameData rows for active EventType, then optional SubParty from the main-party mapping; AfterProcess reads reward/EXP config from Essen using active EventType, inserts membership, and may issue rewards.
- With no EventType34 Essen/GameData Party rows, the generic PartyJoin path has no valid joinPartyType and cannot safely create Atelier membership. This is a confirmed current DB gap, not a client UI issue.
- Membership table can store personal score by user/PartyType. Existing resource evidence suggests PartyType148 candidate, but this SQL alone does not prove it is the sole correct membership key. No PartyType149/team/subparty seed.
- Full details: `reports/R188607/G01_Atelier_EventType34_PartyJoin_RoomKind_Followup.md` (commit `7f59b8ea1a2718f7ebf7e9bd280c766985efa56d`).
- **Next:** inspect Client raw220 PartyJoin callsite/handler and separately trace RoomKind392–402 from R188607 resources + server loader. Determine whether this event actually invokes PartyJoin or uses a dedicated single-Party membership path. Do not change DB or enable raw1150 consumption until membership path is proven.


- Further raw220 lead closure: helper `0x1405CE050` maps kind12 to value 0xDC, but the direct callers serialize outer opcodes 0x0409, 0x0536, 0x00E7 and 0x01AB. This is an inner code/field, not proof of top-level raw220. Updated focused trace §6.


## Superseding G01 raw220 update — general sender known, Atelier link open (2026-12-30)

- Client `0x14070D860` emits top-level raw220 with one WORD body value. General serializer/body is known; not yet an Atelier-specific contract.
- `0x1401F28E0` caller is legacy EventChannelRenewalUI configured to 2023 Dimension TryOut, not Atelier.
- `0x1412E15E0` handles `JoinBtn`, tests PartyType via `0x140D437A0`, and can send WORD [object+0x28]. Current 2025 Atelier GUI descriptor has `JoinTeam` control, not `JoinBtn`; link unproven.
- Other senders include two guarded WORD0 calls and action dispatcher [r14+0x18]; ownership unproven.
- Dedicated callsite report: `reports/R188607/G01_Atelier_Raw220_PartyJoin_Sender_Caller_Classification_2026-12-30.md`. Do not treat generic caller as Atelier PartyType148 until callback ownership is proven.
- Continue tracing the Atelier JoinTeam object's callback registration and the specific caller; then establish WORD semantics, ACK and membership storage. No Server change until confirmed. Execute read-only Personal_Point_Storage diagnostic and RoomKind diagnostic.


## G01 protocol gap — raw220 WORD body is not consumed by current Server (2026-12-30)

- Verified R188607 RX mapping raw220->logical1706 PartyJoin_REQ; TX mapping logical401 PartyJoin_ACK->wire1661.
- Client sender emits a single WORD. Current CompetitionEventHandle.Handle_PartyJoin accepts PacketReader but consumes none of it; it calls generic PartyJoin SP with active EventType34. This is a confirmed body/handler mismatch, but semantics/Atelier caller ownership are not yet known.
- Current logical401 ACK serializer emits result int32, then on OK PartyType int16, SubPartyType int16, rewardCount int32, and five int32 fields per reward. PartyUserInfo follows as a separate packet.
- Do not patch reader or SP yet. Continue tracing the Atelier JoinTeam callback to its actual caller and determine WORD meaning; obtain live diagnostics for EventType34 Party148 and PersonalPoint mappings first.
- See G01_Atelier_Raw220_PartyJoin_Sender_Caller_Classification_2026-12-30.md §8.


## G01 next: prove Atelier JoinTeam callback ownership

- Generic raw220 JoinBtn callback 0x1412E15E0 is in vtable 0x141F068E0 constructed by 0x1412E7440; its direct constructor callsites are associated with legacy park/event UI resources (PierootParty, Park_AssaultRaid, WinterFestival2016). It is not yet a 2025 Atelier owner.
- Atelier TeamJoinBase descriptor contains JoinTeam at byte offset 1004 but no embedded action callback name. Do not equate JoinTeam to JoinBtn.
- Continue identifying the code that binds the 2025 Atelier JoinTeam control to a callback/action, then test whether that route reaches raw220 sender 0x14070D860. Current generic handler reader/ACK gap is recorded separately.


## G01 instrumentation checkpoint — awaiting raw220 request observation

- Commit e70059f38a3273624931dd922da4494a5ffdd649: R188607-only non-consuming PartyJoin body log records reader offset, remaining, first 16 bytes hex, and LE WORD. It does not move reader offset or alter join logic/state.
- Other profiles unchanged. Do not infer PartyType from the logged WORD before the Atelier JoinTeam callback is proven.
- Build not verified: no dotnet on PATH; GitHub hostname could not resolve for local clone; GitHub commit status/workflow response empty. No local or CI build claim.


## G01: exact TeamJoinStart raw220 Close trigger proven; next resolve team selection

- Atelier Scenario CCTREventChannelScenarioWinter2025::_endText creates lambda_1 and stores it in TeamJoinStart callable wrapper. Clicking Close invokes lambda_1 and sends raw220 with WORD 0 once per Scenario instance. Prev/Next only paginate. Detailed: G01_Atelier_TeamJoinStart_Close_Raw220_Trigger_2026-12-30.md.
- Correction: controller+0x90 is callable target for wrapper +0x58, not an independent callback. Do not repeat earlier misclassification.
- Next trace TypeSelectDlg (_Join.gui) and TeamSelectDlg (_Join_TeamChoicePopup.gui), particularly Angel/Devil buttons and Random/Select Join confirmation, to identify raw220 calls and WORD values. Do not interpret zero as PartyType or event reset yet.
- Keep PartyType148 ItemPoint personal separate from faction types 127/128, and keep RoomKind raw207 flow separate from raw220 party selection.


## 2026-12-30 — EventType34 PartyJoin seed-contract read-only results received

- User supplied the full result set from `G01_Atelier_EventType34_PartyJoin_SeedContract_ReadOnly.sql` (MariaDB 10.4.28 / tr_game_db).
- Confirmed `EssenCompetitionEventInfo` PRIMARY key is `fdPartyType` alone; `GameDataCompetitionEventInfo` PRIMARY key is (`fdEventType`,`fdPartyType`). UserCompetitionEventPartyInfo is keyed by (user,PartyType), has personal fdPoint/fdAccPoint, and has no fdEventType.
- No Essen or GameData rows for EventType34 / PartyTypes148–149. No Essen or GameData SubParty rows for 148/149. Existing PartyType148 membership count is 0. EventType34 JoinRatioReward query for 148/149 returns 0 rows.
- Active settings remain `competitionEventOn=true`, `useCompetitionEvent=34`. The EventType inventory includes legacy types 0–32 with gaps and no EventType34 / PartyType148/149 row.
- These read-only results satisfy the currently documented preflight conditions for operator review of the existing guarded insert-only seed. They do not mean the seed ran or was committed.
- **Next:** operator reviews/runs `database/migrations/R188607_Atelier_EventType34_PersonalParty148_Seed.sql` in a controlled transaction. Inspect all postflight results; COMMIT only if exactly one Essen 34/148 and one GameData 34/148 row exist with fdGroup=0 / fdRewardGroupID=0, no subparty rows, no 148 membership before seed, and no 34/148-or-149 JoinRatioReward rows. ROLLBACK on any unexpected value.
- After committed seed: test PartyJoin -> PartyUserInfo for one test user, requiring PartyType148 and SubPartyType0; only then test owned ItemNum132400 raw1150 and verify inventory -1 plus personal fdPoint/fdAccPoint +10,000 and raw1303 status4. RoomKind392–402/PlayerCount remains separately blocked.
- Detailed record: `reports/R188607/G01_Atelier_EventType34_SeedContract_ReadOnly_Results_2026-12-30.md`. No DB write, build, Server startup or Client test is claimed.


## G01 seed hardening follow-up (2026-12-30)

- Updated the write-capable EventType34 seed to preflight and postflight both EssenCompetitionEventSubParty and GameDataCompetitionEventSubParty for PartyTypes148/149.
- Expanded both JoinRatioReward checks to EventType34 and PartyTypes148/149, matching the read-only diagnostic.
- Updated static acceptance assertions to require the expanded reward predicate and both SubParty-table checks.
- Seed remains insert-only and does not add PartyType149, subparties, rewards or team rows; no auto-COMMIT.
- **Next:** operator reviews/runs the guarded seed and returns postflight output. Do not claim Node test/build/DB execution; none was run here.


## 2026-12-30 — User returned EventType34/PartyType148 seed postflight

- User supplied all 12 result sets from the guarded Atelier seed. Preflight: no Essen/GameData definition, no EventType34 JoinRatioReward for PartyTypes148/149, no Essen/GameData SubParty rows, and PartyType148 user membership count=0.
- Postflight: exactly one Essen row (34,148,'2025 Atelier', rewardGroup=0, point=0, memberCount=0, limitExp=0, group=0); exactly one GameData row (34,148,point=0,memberCount=0); no Essen/GameData SubParty rows; PartyType148 membership count=0; no EventType34 JoinRatioReward for 148/149.
- Assessment: all 12 result sets match the expected personal EventType34/PartyType148 seed contract.
- **Transaction durability is unconfirmed.** The seed leaves COMMIT commented. Ask operator whether they executed COMMIT or ROLLBACK. If COMMIT, verify rows from a fresh connection before runtime tests. If ROLLBACK, rerun guarded seed and inspect all result sets before COMMIT.
- After durable commit: PartyJoin(EventType34) for controlled test user -> verify PartyUserInfo PartyType148/SubPartyType0 -> raw1150 ItemNum132400 -> verify inventory -1 and personal fdPoint/fdAccPoint +10,000 -> raw1303 status4.
- Detailed user-result report: `reports/R188607/G01_Atelier_EventType34_Seed_Postflight_Results_2026-12-30.md`. No runtime/build/client validation is claimed.

## G01 — EventType34 / PartyType148 seed commit verified (2026-12-30)

- Supersedes the earlier transaction-unknown checkpoint: user returned Navicat Premium results `AutoCommit=1`, `InTransaction=0`, Essen lookup `34 / 148 / 2025 Atelier`, and GameData lookup `34 / 148` after committing.
- Combined with the prior 12 seed result sets, the DB seed gate is closed for the current session. No second independent connection was explicitly confirmed.
- **Next:** controlled test account → invoke Atelier PartyJoin once → inspect `UserCompetitionEventPartyInfo` for PartyType148 / SubPartyType0 and baseline personal fdPoint/fdAccPoint → only then test raw1150 with owned ItemNum132400 → verify inventory -1, both personal counters +10,000, and raw1303 status4.
- Do not claim PartyJoin/ItemPoint runtime success yet. No direct DB connection, Server startup, Node execution, Release build, or Client test was performed by the assistant.
- Detailed record: `reports/R188607/G01_Atelier_EventType34_Seed_Commit_Verification_2026-12-30.md`.

### G01 post-PartyJoin verification script added (2026-12-30)

- Added read-only `database/diagnostics/G01_Atelier_EventType34_PartyJoin_PostJoin_ReadOnly.sql`. Set `@userNum` to the controlled test account after the Client PartyJoin action; it reports all event-resolved memberships, focused EventType34/PartyType148/SubPartyType0 count, and personal fdPoint/fdAccPoint baseline.
- Updated `tools/tests/r188607_atelier_server_adapter_acceptance.js` to assert the diagnostic covers EventType34, PartyType148, SubPartyType, and both personal counters.
- **Next user-side runtime step:** trigger the Atelier PartyJoin action once on the controlled test account, then run the new read-only diagnostic with that account's UserNum and return all three result sets. Do not test raw1150 until membership is exactly one PartyType148/SubPartyType0 row.
- The SQL diagnostic and acceptance source are committed, but the Node acceptance script has not been executed; no runtime/build/client result is claimed.

## G01 — Atelier first PartyJoin reward items (2026-12-30)

- User requirement: grant ItemNums **132340, 132338, 132379** immediately on the first successful PartyJoin action.
- Proven source path: `CompetitionEventHandle.Handle_PartyJoin` → `usp_competitionEvent_partyJoin(userNum,eventType)` first result set (`rewardType`, `rewardItem`, `rewardCount`) → `ExchangeItemInfo` list → `CompetitionEvent_PartyJoinOK`.
- Existing-member path must remain unchanged: it skips PartyJoinOK because even an empty JoinOK can reopen the first-join reward UI. Do not resend JoinOK to existing members.
- Current EventType34/PartyType148 seed has `fdRewardGroupID=0`, so the main PartyJoin reward list is disabled. Do not guess a nonzero group or direct-grant items in C#.
- **Next:** run `database/diagnostics/G01_Atelier_FirstPartyJoin_RewardItem_Crosswalk_ReadOnly.sql` and return every result set. Inspect deployed PartyJoin/AfterProcess procedure bodies, reward group schema and indexes, and exact mapping of all three ItemNums to rewardType/rewardItem/rewardCount. Confirm whether the procedure's DB path grants inventory or only returns the reward payload before changing DB config.
- Report: `reports/R188607/G01_Atelier_First_PartyJoin_Reward_132340_132338_132379_2026-12-30.md`. No C#/DB reward change, SQL execution, build or live reward test is claimed.

## G01 Atelier first-join reward — next action (2026-12-31)

- [x] Crosswalked ItemNums 132340, 132338, 132379 to RewardGroupID 11961 detail rows (type 100, count 1 each).
- [x] Confirmed current EventType34/PartyType148 main reward group remains 0; no JoinRatioReward rows reported.
- [ ] Resolve missing EssenRewardGroup header for 11961.
- [ ] Inspect deployed usp_giveReward implementation and establish required header semantics.
- [ ] Only then prepare minimal EventType34/PartyType148 DB change; preserve already-joined no-regrant behavior.
- [ ] Client-test first PartyJoin grants exactly once, repeat PartyJoin grants nothing.


## G01 Atelier first PartyJoin reward — 2026-12-31 update

- [x] Confirmed deployed `usp_competitionEvent_partyJoin` first-join guard and transaction path.
- [x] Confirmed deployed `usp_competitionEvent_partyJoin_AfterProcess` reads the main `fdRewardGroupID`, calls `usp_giveReward`, and returns reward rows to PartyJoin ACK.
- [x] Confirmed `usp_giveReward` rewardType100 invokes `usp_giveItemByDescNum`; Group11961 detail rows each request one item at 100% giveRate under giveMethod0 semantics.
- [x] Confirmed existing giveMethod0 header examples use fdLuckyDependency=0, fdGiveMethod=0, fdMaxGiveCount=0, fdMinGiveCount=0.
- [ ] Verify all other references to RewardGroupID11961 and compare full valid header rows.
- [ ] Prepare guarded/reversible insertion of missing Group11961 header and update EventType34/PartyType148 fdRewardGroupID only.
- [ ] First PartyJoin client test: exactly one each of 132340,132338,132379; repeat PartyJoin: no duplicate grant/JoinOK.
- Do not modify C# or AfterProcess unless DB configuration test disproves this path. No DB write/build/client test is yet verified.


## G01 Atelier first PartyJoin reward — migration ready (2026-12-31)

- [x] User confirmed Group11961 has no other references in the queried event/reward configuration.
- [x] User supplied Group11587 giveMethod0 header values: 0/0/0/0.
- [x] Added guarded migration `database/migrations/R188607_Atelier_FirstPartyJoin_RewardGroup11961.sql`; readback verified at commit `a99cfeae8ea0c4b3a3fa34fd1a23530441a92d51`.
- [ ] Run migration in Navicat; verify inserted header count=1, updated Atelier row count=1 and exact postflight values; COMMIT only if all match, otherwise ROLLBACK.
- [ ] Test first PartyJoin using a user with no existing PartyType148 membership; verify exactly one each of ItemNums132340/132338/132379.
- [ ] Repeat PartyJoin and verify no duplicate reward / no PartyJoinOK re-send.
- Do not reset/delete existing membership rows. Existing members cannot receive this first-join reward retroactively through the normal PartyJoin path.


## G01 — Atelier first PartyJoin reward closed (2026-12-31)

- [x] Guarded RewardGroup11961 migration executed and COMMIT confirmed by user.
- [x] Fresh-account Atelier first PartyJoin test reported **passed** by user.
- [x] Reward configuration: EventType34 / PartyType148 -> RewardGroup11961; items 132340, 132338, 132379 (one each).
- [x] Existing PartyJoin DB grant and ACK path retained; no handler/SP changes needed for this fix.
- Evidence boundary: user reported pass; no raw client log or independent fresh-account inventory query supplied. No build result is claimed.


## Superseding G01 frontier — deployed schema does not link MapOption to RoomKind (2026-12-31)

- User executed `G01_Atelier_MapOption_RoomKind_Routine_FK_ReadOnly.sql`.
- Routine-reference result contained only `tr_game_db.usp_getRoomKindID` (PROCEDURE; SQL_DATA_ACCESS=`NO SQL`; IS_DETERMINISTIC=`NO`). Its separately supplied deployed body selects RoomKindID/GameMode/Channel/PlayMode from `essenroomkindid`.
- No FK rows were returned among MapOption, RoomKindInfo, PlayerCount and EssenMapNumByRoomKind. No triggers were attached to those four tables.
- Exact DDL confirms MapOption's only PK is `fdNum`; `fdMapNum` is nullable and has no declared key. RoomKindInfo and PlayerCount each key independently on `fdRoomKindID`. EssenMapNumByRoomKind has no declared primary key or FK. All four use InnoDB.
- Therefore no declared schema relationship or attached trigger establishes MapOption → RoomKindInfo/PlayerCount. Do not interpret MapOption fdNum as RoomKindID and do not copy its GameMode/Min/Max fields.
- Added next SELECT-only catalog scan: `database/diagnostics/G01_Atelier_RoomKind_Authoritative_Source_Catalog_ReadOnly.sql`. It discovers candidate tables/columns, routines, views and triggers across the DB, including triggers on other tables whose action references the target objects.
- **Current next user action:** run the catalog SQL and return all six result sets. Keep DB migration and empty-room QuickJoin fail-closed until authoritative target RoomKind and PlayerCount values are established.
- No DB write, production C# change, Release build or live Client test was performed.
- Detailed result and diagnostic boundary: `reports/R188607/G01_Atelier_DB_Source_Catalog_2026-12-31.md`.


## 2026-12-31 — Secondary RoomKind source catalog returned

- [x] User returned the database-wide table/column, routine-definition, trigger and view catalog.
- [x] Confirmed `usp_getRoomKindID` still reads only `essenroomkindid`; no supplied routine definition uses `EssenMapEvent` or `EssenMapBoardInfo` as an alternate loader.
- [x] Trigger and view result sets are empty.
- [x] Identified secondary candidate tables: `EssenMapEvent(fdRoomkindID,fdMapNum,fdUseRoomKind)`, `EssenMapBoardInfo(fdRoomKindID,fdMapNum)`, `GameDataCompetitionEventRoomKindInfo(schedule,party,roomkind,accpoint)`, and `EssenCompetitionEventPoint2_Logic_RoomKind_GameMode(fdRoomKind,fdGameMode)`.
- [ ] Run `database/diagnostics/G01_Atelier_Secondary_RoomKind_Map_Sources_ReadOnly.sql` and return all eight result sets.
- [ ] Determine whether EssenMapEvent / EssenMapBoardInfo contain authoritative Atelier RoomKind↔MapNum rows; keep their role separate from AgentServer RoomKindInfo until source code proves consumption.
- [ ] Check whether scoring/competition tables contain Atelier IDs, but do not use them as substitutes for RoomKind GameMode/Channel/PlayMode or PlayerCount Min/Max/Use.
- [ ] No migration until direct values for RoomKindInfo and PlayerCount are established. Empty-room QuickJoin and normal MAKE_ROOM remain fail-closed.
- Evidence: `reports/R188607/G01_Atelier_MapInfo_Runtime_Gap_2026-12-31.md`.


## G01 Atelier — secondary RoomKind/Map sources returned (2026-12-31)

- [x] User returned candidate row queries: EssenMapEvent, EssenMapBoardInfo, EssenMapNumByRoomKind, Point2 Logic, GameDataCompetitionEventRoomKindInfo, and additional RoomKind limit/bonus tables.
- [x] Confirmed no target rows in EssenMapEvent or EssenMapBoardInfo.
- [x] Confirmed EssenMapNumByRoomKind still contains only Summer control rows 381–386; no Atelier 392–400/402.
- [x] Confirmed no target rows in the returned scoring/competition/limit/bonus candidates.
- [x] Re-inspected active Server callsites: RoomHolder reads RoomKindInfo only from usp_getRoomKindID and PlayerCount separately; MapHolder reads MapInfo from usp_getMapInfo and map crosswalk from EssenMapNumByRoomKind; inspected loaders do not use EssenMapEvent/EssenMapBoardInfo.
- [x] Confirmed R188607 Atelier MapNum switch in AgentServer supports existing-room filtering but does not bypass the missing RoomKindInfo lookup for empty-room creation.
- [ ] Find an authoritative source for Server RoomKind392–400/402 GameMode/Channel/PlayMode and PlayerCount Min/Max/Use. Do not derive from Client fdRoomMode or MapOption values.
- [ ] Establish complete Atelier tblMapInfo rows / exact map-rule metadata before full race testing; missing MapInfo remains a goal-time null risk.
- [ ] Only after direct source proof, prepare guarded migration and test QuickJoin empty-room create, normal MAKE_ROOM, entry, start and goal path.
- Evidence: reports/R188607/G01_Atelier_MapInfo_Runtime_Gap_2026-12-31.md. No DB mutation, C# change, build, startup or live Client test in this checkpoint.


## G01 Atelier — additional Room Entry Guard / Map Support diagnostic (2026-12-31)

- [x] Re-inspected the full NormalRoom.EnterRoomCheck path. It has password/session/game-state/capacity/kick/admin/Assault AttackPoint/GuildMatch checks; no running-distance/EXP guard is read from EssenRoomKindEntryCondition or EssenRoomKindLevelLimit in this active method.
- [x] Reconfirmed RoomKindInfo loaders: usp_getRoomKindID only; enabled EssenCompetitionEvent_PlayerCount rows loaded separately. MapInfo is from usp_getMapInfo; RoomServer separately loads EssenMapNumByRoomKind and EssenRunlympicMap.
- [x] Cross-checked additional Client resources: no Atelier IDs in Client roomkind-not-use-character, map-not-use-character, start-item, Team League reward, guild roomkind list, or collection-renewal map settings. Assist-item RoomKind allowlist does include 392–400, 401, 402, but it is not a RoomKindInfo contract and 401 is not an Atelier room.
- [x] Recorded Client-only Join_2 entry condition (kind1 running distance, mode0 at-or-above, raw threshold0; unit/sentinel unknown) in reports/R188607/G01_Atelier_RoomEntryCondition_Parameters_2026-12-31.md.
- [x] Added 18-result SELECT-only diagnostic database/diagnostics/G01_Atelier_Entry_Guards_And_Map_Support_ReadOnly.sql.
- [x] Added focused source report reports/R188607/G01_Atelier_Entry_Guards_And_Map_Support_Source_2026-12-31.md.
- [ ] Run the new diagnostic in Navicat and return all 19 result sets: RoomKind entry condition/level/character/penalty tables plus Atelier MapNum support tables.
- [ ] Review any returned auxiliary rows against actual active Server consumer callsites; do not let scoring/map-feature rows substitute for RoomKindInfo, PlayerCount or tblMapInfo.
- [ ] Continue locating authoritative RoomKind392–400/402 GameMode/Channel/PlayMode, PlayerCount Min/Max/Use, and seven Atelier tblMapInfo profiles. Keep empty-room QuickJoin and normal MAKE_ROOM fail-closed until values are proven.
- Evidence: reports/R188607/G01_Atelier_Entry_Guards_And_Map_Support_Source_2026-12-31.md and reports/R188607/G01_Atelier_RoomEntryCondition_Parameters_2026-12-31.md. No DB mutation, production C# change, build, startup or live Client test in this checkpoint.


### Diagnostic count correction — 2026-12-31

- The current G01_Atelier_Entry_Guards_And_Map_Support_ReadOnly.sql has **19** result sets, not 18.
- Result 19 is EssenAssaultModeLimitInfo, a verified RoomServer-loaded and runtime-enforced AttackPoint limit keyed by RoomKindID.
- Run the current file at commit 29610c12daf5ebe43046d3ef867a78e665fc2f5e and return all 19 result sets.
- This table does not replace RoomKindInfo or PlayerCount.


## G01 Atelier — all 19 auxiliary guard/map support results empty (2026-12-31)

- [x] User ran the current G01_Atelier_Entry_Guards_And_Map_Support_ReadOnly.sql; all Result 1–19 were empty.
- [x] Closed the target-data search for these auxiliary candidate tables: EntryCondition, LevelLimit, NotUseCharacter, PenaltyInfo, Alchemist QuickJoin, Contents Mileage, TalesKnight stage boost, MapGenerateItem, map character restriction, checkpoint/lap-time, MapStartItem, MapSpecificCompetitionPoint, CollectionRenewal, SmartChannel, Runlympic, ItemRacing map, MapGroup, TeamLeague RoomKind reward and Server-loaded Assault AttackPoint limits.
- [x] Cross-compared Client event roominfo resources: Spring2025 RoomKinds369–374, Summer2025 381–386, Conan2025 388–390, Atelier392–400/402, plus Winter2024 and earlier event seasons. Summer2025 rows are a useful live Server control only; do not copy GameMode54/Channel61/PlayMode3 to Atelier without proof.
- [x] Added historical Server comparison diagnostic: database/diagnostics/G01_EventChannel_Historical_RoomKind_Map_Comparison_ReadOnly.sql.
- [x] Added reports/R188607/G01_Atelier_Historical_EventChannel_RoomKind_Map_Comparison_2026-12-31.md.
- [ ] Run the new nine-result historical comparison SQL and return all rows for RoomKinds285–402 and Client event maps.
- [ ] Compare historical Server RoomKindInfo, PlayerCount, map crosswalk, MapOption, RoomKindAttr, MapEvent/Board and tblMapInfo rows against their Client roominfo tuples; distinguish exact analogues from coincidence.
- [ ] Only then propose a reversible migration for Atelier. No GameMode/Channel/PlayMode, PlayerCount or MapInfo values are approved yet.


### Server field semantics relevant to historical comparison

- [x] Confirmed Channel61 alone marks an Event room in AgentServer TryCreateRoomForQuickJoin, once RoomKindInfo exists. The alternative is RoomKindID>=310 plus enabled PlayerCount.
- [x] Confirmed GameMode54 uses RoomServer's default 8-slot/is8Player branch; enabled PlayerCount overrides max slots and supplies MinUser for CheckReadyPlayerNum.
- [x] Confirmed PlayMode2 auto-readies entrants; PlayMode3 does not.
- [x] Confirmed missing MapInfo does not block setMapNum construction but can crash GoalIn due unchecked TryGetValue dereference.
- [ ] Do not use these semantics to assign Atelier values. The historical comparison SQL must first show exact provisioned controls; Atelier's own tuple remains unproven.


## G01 Atelier — nine historical Event Channel comparison results returned (2026-12-31)

- [x] Result 1 confirms historical Event Channel RoomKinds use GameMode54/Channel61 consistently across 2022–2025; recent 2024–2025 seasons use PlayMode3, while older rows prove PlayMode can vary.
- [x] Confirmed Client fdRoomMode is not Server fdGameMode: Spring2025 values305–310 and Summer2025 values318–323 coexist with Server GameMode54.
- [x] Result 2 confirms PlayerCount is RoomKind-specific: Spring2025 369–374 are 1/8/1; Summer2025 381–386 vary from 4/8 to 12/12; no Atelier rows.
- [x] Result 3 confirms no Atelier EssenMapNumByRoomKind rows; historical map pools can be one-to-many.
- [x] Result 4 confirms all seven Atelier tblMapInfo records are missing: 5314, 5315, 80301, 80302, 5316, 5317, 5318.
- [x] Result 5 finds MapOption only for 5314 and 5315. fdNum is not RoomKindID, MapOption GameMode is not Server GameMode, and MapOption Min/Max is not PlayerCount (Map5308 mismatch proves this).
- [x] Result 6 has only Spring2025 RoomKindAttr data, no Atelier rows. Results7–9: no EssenMapEvent, no relevant MapBoard records, no Assault limits.
- [ ] Run `database/diagnostics/G01_Atelier_RoomKindInfo_Schema_Preflight_ReadOnly.sql` and return all three results so a reversible RoomKindInfo-only test can be drafted against exact column/default/constraint rules.
- [ ] Do not create PlayerCount values from MapOption or historical common values; no Atelier Min/Max/Use evidence exists.
- [ ] Resolve exact MapInfo metadata for the seven Atelier maps before any race-start/goal test; missing MapInfo remains a goal-in null risk.
- Evidence: `reports/R188607/G01_Atelier_Historical_EventChannel_RoomKind_Map_Comparison_2026-12-31.md` and `reports/R188607/G01_Atelier_Server_RoomProvisioning_Parameters_2026-12-31.md`. No DB mutation, C# change, build, startup or live Client test occurred.


## G01 Atelier — exact RoomKindInfo schema and guarded controlled test (2026-12-31)

- [x] User returned exact SHOW CREATE TABLE for essenroomkindid: two nullable name columns; RoomKindID PK; GameMode and Channel required; PlayMode nullable; InnoDB utf8mb4.
- [x] Confirmed active AgentServer/RoomServer RoomHolder loaders consume only RoomKindID, GameMode, Channel and PlayMode; nullable text fields can remain NULL without inventing enum strings.
- [x] Created `database/diagnostics/G01_Atelier_RoomKindInfo_Apply_Test.sql`: all-or-none insertion for RoomKinds392–400/402 using historical-family test candidate GameMode54/Channel61/PlayMode3. It inserts nothing if any target ID already exists or any trigger exists; tracks a complete insert in a rollback ledger.
- [x] Created `database/diagnostics/G01_Atelier_RoomKindInfo_Rollback_Test.sql`: deletes only unchanged rows recorded by that test ledger.
- [ ] Back up the database/table and run the Apply test in Navicat. Return gate values, inserted_rows, rollback_ledger_rows and all ten target rows.
- [ ] Restart AgentServer and RoomServer after insert so both startup caches reload, then test empty-room QuickJoin creation/entry only.
- [ ] Keep race start/finish/GoalIn blocked: all seven Atelier tblMapInfo rows remain missing. Do not infer PlayerCount from MapOption; no Atelier PlayerCount or crosswalk rows have been proven.
- Evidence: `reports/R188607/G01_Atelier_Historical_EventChannel_RoomKind_Map_Comparison_2026-12-31.md` and `reports/R188607/G01_Atelier_Server_RoomProvisioning_Parameters_2026-12-31.md`. No DB write was executed by this work session.


## G01 Atelier — PlayerCount test applied; runtime verification pending (2026-12-31)

- [x] User applied guarded PlayerCount test in Navicat: 10 rows inserted, 10 rollback ledger rows.
- [x] DB readback confirms RoomKinds392–400/402 all fdMin=1, fdMax=8, fdUse=1.
- [x] RoomKindInfo test rows392–400/402 also already exist and read back as GameMode54/Channel61/PlayMode3.
- [ ] Restart AgentServer and RoomServer so both startup caches reload.
- [ ] Verify PlayerCount ACK raw481/logical1624 includes all ten Atelier RoomKinds.
- [ ] Reopen Atelier and confirm Join_1..Join_10 cards become enabled (not grey/Preparing).
- [ ] Test Join_1 only: AgentServer QuickJoin creation, RoomServer create/enter, Client enters room.
- [ ] If cards remain disabled, capture the PlayerCount request/ACK and AgentServer logs; do not infer the cause from DB alone.
- [ ] Keep both rollback ledgers until accepted or rolled back.
- [ ] Do not Ready/start/GoalIn: tblMapInfo rows for maps5314,5315,80301,80302,5316,5317,5318 are still absent; GoalIn path is unsafe.
- [ ] Diagnose remaining missing Event GUI panels separately through EventChannelRenewal request logs; no guessed ACKs.
- Candidate PlayerCount 1/8/1 is reversible test configuration, not proven Atelier production truth.


## LATEST AUTHORITATIVE G01 UPDATE — 2026-12-31 (OfficialCompetitionOpenTime ACK audited)

Inspected the actual working-branch handler and serializer:
- `LobbyHandle.Handle_GetOfficialCompetitionOpenTime` reads/discards one LE Int32 and sends `GetOfficialCompetitionOpenTime_ACK`.
- `GetOfficialCompetitionOpenTime_ACK` writes logical `CHANNEL_INFO_ACK` followed by four fixed Int32 values `1,0,0,0`.
- This serializer does not read the supplied `CompetitionEventPeriod_StartDateTime` / `EndDateTime` values or any schedule table/holder.
- R188607 raw1463 -> logical1811 collides with this legacy `CHANNEL_INFO_REQ` handler. This does not prove its ACK body is the data source for the Atelier schedule text.
- Logical ACK2055 -> raw350 is the previously recorded TX mapping, but the Client receive-side parser and the four fields' meanings remain unverified.

**Do not change the four constants to 4/5 by guess.** The exact Client parser for raw350/logical2055 and the UI state consumer must be identified first. Also establish whether Atelier's 04:00–04:59 label comes from this ACK or a distinct EventChannelRenewal data path.

Detailed report: `reports/R188607/G01_OfficialCompetitionOpenTime_ACK_Audit_2026-12-31.md`.

Next concrete action: inspect the R188607 Client receive dispatch/parser for logical2055/raw350; locate the four sequential field reads and their destination state, then trace the visible schedule label's getter. No DB change, source change, build, restart, or Client test was performed in this audit.


## LATEST AUTHORITATIVE G01 UPDATE — 2026-12-31 (R188607 SeasonChannelSchedule ACK field order corrected)

**Confirmed Client parser contract**
- R188607 raw ACK2117 dispatch case VA 0x1406E51D3 calls parser VA 0x1407B3180.
- Parser reads Int32 row count; for each row: three strings (Start, End, RoomKinds), each with a UInt16 byte length, then Int32 row ID.
- It stores strings at row offsets +0x00/+0x20/+0x40 and row ID at +0x60; row stride 0x68.
- String helper 0x1406BC330 reads the 2-byte length then exactly that many bytes.
- Server PacketWriter.WriteAnsiFixed_intSize writes a 2-byte length and TRAnsi bytes, so the string prefix/encoding already matches. The actual pre-change defect was **row field order**: server emitted Int32 ID before the strings.

**Implemented profile-isolated correction**
- `SEASON_CHANNEL_SCHEDULE_ACK.cs`: new R188607 layout sends Start, End, RoomKinds, then Int32 Id.
- Existing one-argument constructor defaults to the original legacy order; other Client profiles retain their original format.
- `CompetitionEventHandle.cs`: all six known schedule ACK sends use `SendSeasonChannelSchedule`, selecting the layout by `Client.Profile.ProfileId == "R188607"`.
- No opcode values, DB settings, date formatting, RoomKind list contents, or override-file behavior changed.
- Added `tools/tests/r188607_season_channel_schedule_wire_layout_acceptance.js`.

**Evidence / verification**
- R188607 raw2116 request → logical2124; raw2117 ACK → logical2125.
- Atelier GUI `gui3/2025_atelier/lobby/2025_atelier_lobby.gui` contains `StaticText ScheduleInfo`, default `00:00 ~ 00:00`. The schedule parser's row collection goes to the Client event-listener callback. This makes the malformed ACK a strong cause candidate; the last callback-to-control setter edge is not yet proven.
- GitHub readback in-memory assertions passed 16/16. The committed Node acceptance file itself has not been run as a local process.
- No C# Release build, DB write, service restart, raw capture, or live Client test.

Detailed report: `reports/R188607/G01_SeasonChannelSchedule_R188607_WireLayout_Correction_2026-12-31.md`.

**Next operator test after build:** capture raw2117 after R188607 enters Event Channel and verify rows decode as Start | End | RoomKinds | Id; then check whether ScheduleInfo changes to 04:00–04:59. If not, trace the callback-to-control setter. Separately verify whether `competitionEventUsingRoomKind` still omits Atelier RoomKinds392–400/402; this wire fix does not append them.


### ScheduleInfo native renderer follow-up — 2026-12-31

- Client function VA `0x140170140` finds the Atelier `ScheduleInfo` control using string key VA `0x141CD9C98`.
- It has a `--:--` placeholder at VA `0x141CD9C90` and formats four time fields through template VA `0x141CD9C70`: `{0:02}:{1:02} ~ {2:02}:{3:02}`.
- It calls the text-control setter through vtable offset `+0x30`.
- Before formatting it reads two 64-bit values from the singleton returned by `0x14003B050`, object offsets `+0x9708` and `+0x9710`; these values are used with Client clock state to produce the four time parts.
- **Unproven:** the writer/source of those two fields and whether raw2117's parsed schedule rows populate them. Therefore the raw2117 field-order correction is confirmed, but not yet established as the final fix for the displayed 04:00–04:59 / --:-- state.

Next exact callsites: trace initialization/writers for singleton fields +0x9708/+0x9710 and follow raw2117 parser callback wrapper 0x141636910 to the object receiving the schedule vector. Do not alter raw350 or guess the two time values.



## LATEST AUTHORITATIVE G01 UPDATE — 2026-12-31 (R188607 NextGameInfo schedule bounds now pushed at login)

### Client proof
- R188607 raw381 = `eServer_COMPETITION_EVENT_NEXT_GAMEINFO_ACK`, logical546. Client dispatcher case VA 0x1406E3E6B calls parser VA 0x14079D9D0.
- Parser reads result Int32 then UInt16/byte/byte. **Nonzero result skips schedule parsing.** A zero result enters parser 0x140762200.
- Successful body reads 2 Int32 header fields, a record count and optional 9-byte rows, then Int64 start/end timestamps. Those QWORDs populate Client singleton offsets +0x9708/+0x9710, the same bounds read by native Atelier ScheduleInfo renderer 0x140170140.
- Body continues with length-prefixed string, Int32, another length-prefixed string, byte, and nested list count. Parser 0x140761820 accepts nested count zero.
- Server Utility.ConvertToTimestamp uses local-epoch milliseconds and GameDate Gregorian normalization.

### Source change
- Added a success-layout overload to existing `CompetitionEvent_NextGameInfo.cs`: status=0, exact parser field widths/order, empty optional lists, start/end qwords from passed DateTimes. Original one-argument constructor is unchanged.
- `LoginTrafficManager.LoginProcess` now pushes this raw381 ACK only for R188607, immediately after SendAlreadyJoinedAtLogin.
- Current daily window: 04:00:00.000 to 04:59:59.999 local server time; if login is at/after the current window end, bounds roll to the following day. Log prefix: `R188607_NEXT_GAMEINFO`.
- Added `tools/tests/r188607_next_gameinfo_schedule_ack_acceptance.js`.

### Verification boundary
- GitHub readback source assertions passed **25/25** across serializer, login sender, timestamp helper, mapping, and acceptance script.
- The committed Node test was not run as a local Node process. No Release build, DB write, service restart, live login, raw381 capture, or GUI test.
- The reported close-state string `04:59 - 05:00` remains unverified and is not claimed complete. This change supplies the active 04:00–04:59 time bounds; it does not change event activation flags or DB schedule tables.

Detailed report: `reports/R188607/G01_NextGameInfo_R188607_ScheduleBounds_2026-12-31.md`.

**Next action:** consolidated AgentServer Release build, restart AgentServer, capture outgoing raw381 and verify its success body/timestamps; test Atelier before 04:00 and within the active window, then separately trace the reported 04:59–05:00 close display.


## LATEST AUTHORITATIVE G01 UPDATE — 2026-12-31 (ScheduleInfo closing-minute transition added)

### Client state-machine proof
- Native updater VA 0x140170140 first sets ScheduleInfo to `--:--`, reads start/end from singleton +0x9708/+0x9710, and compares Client time.
- Before start: state1, placeholder remains.
- Within [start,end] inclusive: state2, formats `HH:mm ~ HH:mm`.
- After end: state0, placeholder remains.
- Therefore the separate close label requires a second raw381 bounds update during the 04:59 minute.

### Implemented
- `LoginTrafficManager.SendR188607ScheduleInfo` chooses Daily (04:00:00.000–04:59:59.999) or Closing (04:59:00.000–05:00:00.000) according to local GameDate.
- Login sends this shared helper after the existing Party/Event setup.
- Added `R188607ScheduleInfoActor` in existing compiled `LoginTrafficActor.cs`; `LoginTrafficManager.Init` starts a uniquely named one-second Quartz job independent of `useLoginTrafficManager`. In the minute 04:59 it sends the Closing bounds once per local date to logged-in R188607 accounts only.
- Acceptance test expanded to cover the closing selection and daily broadcast.

### Verification
- GitHub source readback assertions: **31/31** passed across C# source, project inclusion, test and raw381 map.
- No Node process execution, Release build, DB change, server restart, simulated clock test, raw381 capture or live Client test.
- Closing-minute broadcast is based on the user's described daily UI phase; it is not gated by a separately verified CompetitionEvent activation flag.

Detailed report: `reports/R188607/G01_NextGameInfo_R188607_ScheduleBounds_2026-12-31.md`.

**Next:** Release build; boundary tests at 03:59, 04:00–04:58, 04:59 and after 05:00 with raw381 capture and visible ScheduleInfo verification.


### Source-structure correction — 2026-12-31
- `R188607ScheduleInfoActor` is now wrapped in its own `namespace AgentServer.Holders` block at the end of the existing `LoginTrafficActor.cs`.
- The existing AgentServer.csproj already compiles `AgentServer.Holders\LoginTrafficActor.cs`; no project-file change is needed.
- Follow-up GitHub readback assertions passed 31/31 after the correction. No actual compile has been run.
- Latest code/test commits: actor namespace correction `a2ac35fee57ea7c3a75ac09f6650bb9ec198bc44`; test guard correction `41297d37c5f0f6d83a10f68d0c095c539c7e7587`.


## AUTHORITATIVE CORRECTION — R188607 raw381 has NO result/status preamble (verified against supplied Client EXE)

- Re-materialized the exact R188607 executable `trgame_unpacked(1).exe` from Library and rechecked SHA-256: `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`.
- Dispatcher raw381 case VA `0x1406E3E6B` calls wrapper `0x14079D9D0`. The wrapper does `lea rcx,[singleton+0x9700]`, calls parser `0x140762200` directly with the packet reader, then invokes listener vtable offset `+0x2150` with the parsed structure. There is **no** result/status header on this path.
- The parser at `0x140762200` consumes: Int32 header1, Int32 header2, Int32 recordCount; if count>0 each record is Int32 + Int32 + byte + byte + byte (= **11 bytes**); then Int64 start at destination +0x08, Int64 end at +0x10, length-prefixed string +0x18, Int32 +0x38, length-prefixed string +0x40, byte written to +0x70, nested parser destination +0x60. Nested parser `0x140761820` reads an Int32 count and accepts zero.
- The function `0x14079DA40` that starts by reading Int32/UInt16/byte/byte belongs to the **next dispatcher case**, not raw381. Prior notes describing it as raw381's result/status parser were incorrect and are superseded by this correction.
- Corrected `CompetitionEvent_NextGameInfo.cs`: removed the erroneous 8-byte result/status preamble. The R188607 body now begins exactly with three Int32 values (header1=0, header2=0, count=0), followed by the two timestamps and remaining fields. The legacy one-argument constructor is unchanged.
- Updated `tools/tests/r188607_next_gameinfo_schedule_ack_acceptance.js` to require the direct-parser field order, exactly three Int32 values before the timestamps, and no short/byte status preamble.
- Native ScheduleInfo updater `0x140170140` reads the same singleton +0x9708/+0x9710 bounds. It accepts equality at start and end; it returns to placeholder only when current time is strictly greater than end. Therefore the already-implemented Daily (04:00:00.000–04:59:59.999) and Closing (04:59:00.000–05:00:00.000) intervals remain aligned with the recovered Client comparisons.
- Current R188607 closing-minute implementation remains in scope: login helper selects Daily or Closing, and one-second Quartz actor broadcasts Closing once per local date to already logged-in R188607 clients. This broadcast is not yet gated by a proven DB event activation flag.

**Verification limits:** source-level readback only. Do not claim Node execution, C# Release build, server restart, actual raw381 capture or live Client verification. Exact correction is recorded in `reports/R188607/G01_NextGameInfo_R188607_ScheduleBounds_2026-12-31.md`.

**Next action:** verify current branch readback, then do the Release build and controlled boundary tests at 03:59, 04:00, 04:58, 04:59, exactly 05:00, and just after 05:00. For packet validation, decode three leading Int32 values (not status bytes), then both Int64 timestamp bounds.


### Atelier ScheduleInfo parameter report — 2026-12-31

Separate parameter record created:
`reports/R188607/G01_Atelier_ScheduleInfo_Daily_Closing_Parameters_2026-12-31.md`.

It records proven Daily bounds 04:00:00.000–04:59:59.999 and Closing bounds 04:59:00.000–05:00:00.000; inclusive start/end comparisons; Client's actual tilde separator; local-epoch millisecond timestamp semantics; Server/Client timezone assumptions; R188607 profile scope; one-second closing actor; DB activation gating not yet applied; risks and exact live boundary test matrix. It explicitly states that the schedule is currently hard-coded in Server code, not loaded from DB, and does not itself authorize event entry/reward claims.


### Latest G01 schedule-source verification — 2026-12-31

- Re-fetched eight authoritative source/test files from the current working branch after the raw381 preamble correction and the Quartz startup guard update.
- GitHub readback source assertions passed **43/43**. Checks include direct raw381 body order/no preamble/three leading Int32 values; unchanged legacy constructor; daily/closing windows; R188607 profile filter; actor once-per-date filtering; QuartzActor initialized before the sole LoginTrafficManager.Init call; existing project compile item; timestamp utility; and raw381/logical546 mapping.
- This is not execution of the committed Node acceptance script. No C# Release build, DB change, AgentServer restart, clock simulation or live Client test has occurred.
- Parameter record: `reports/R188607/G01_Atelier_ScheduleInfo_Daily_Closing_Parameters_2026-12-31.md`. It includes exact daily/closing bounds, inclusive comparison semantics, timezone assumptions, event activation gating boundary and a worked 2027-01-01 UTC+07:00 raw381 timestamp example.
- Next: consolidated AgentServer Release build, then live boundary checks at 03:59:59.999, 04:00, 04:58, 04:59, 05:00 exactly and just after 05:00; verify raw381 first three Int32s and the two Int64 bounds. Confirm server timezone before comparing against the worked sample.


### Current-HEAD raw381 wire-width / payload validation — 2026-12-31

- Extended `tools/tests/r188607_next_gameinfo_schedule_ack_acceptance.js` to inspect `PacketWriter.cs` and `NetPacket.cs`: short/UInt16=2 bytes, Int32=4, Int64=8, ANSI string prefix=UInt16 TRAnsi byte length, default NetPacket writer little-endian.
- Empty-list raw381 internal payload is **43 bytes including the two-byte opcode** (2 opcode + 3×4-byte Int32 + 2×8-byte timestamps + 2-byte empty string prefix + 4-byte Int32 + 2-byte empty string prefix + 1-byte boolean + 4-byte nested count). Does not include outer TCP framing/checksum.
- Current-HEAD GitHub source readback assertions passed **43/43** across serializer layout, exact direct parser header, writer widths, LE encoding, payload size, profile-guarded time segments, Quartz actor/startup order, R188607 filtering, opcode mapping, project inclusion and workflow/test/report links.
- This is readback/source assertion work only. The committed Node acceptance test was not run as a process; no Release build, DB write, AgentServer restart, raw381 capture or live Client boundary test occurred.
- Test blob at this checkpoint: `4ebeed236aa5e50deb6ce76fd9cf919e90e8af92`.
- Updated parameter report: `reports/R188607/G01_Atelier_ScheduleInfo_Daily_Closing_Parameters_2026-12-31.md`. It contains the 43-byte payload math and timezone-qualified timestamp example.
- Consolidated workflow remains manual-only; a G01 ScheduleInfo Node guard is now included. It has not been triggered.



### Additional Atelier resource schedules isolated — 2026-12-31

- Research repo `Vaelith7K/TalesRunner-R188607-Server-Research`, main HEAD `b3d8e191e06aadc5932c1b74cd3066180571bceb`.
- Resource `script/eventchannel/winter2025/atelier_collection_category.data`, blob `b4175e65528d38bb091671dc4defe2776e642a3e`: CollectionType175, Schedule_Start `2025-12-09 00:00:00`, Schedule_End `2027-06-11 05:00:00`.
- Resource `script/eventchannel/winter2025/atelier_myateliercollectiondata.data`, blob `38c3aac03da4566b097f218723e800dfdb4e3031`: CollectionType187, Schedule_Start `2023-06-01 00:00:00`, Schedule_End `2027-09-13 06:00:00`.
- These are per-panel Client resource date windows, not raw381 daily/closing values. Their parser, timezone, comparison semantics and effect on Server request gating are unresolved. Do not transfer these values to raw381 or DB settings.
- Ruled out: `atelier_leaflet.txt` has no literal 04:00/04:59/05:00 or Schedule_Start/End fields; `atelier_scenariodata.data` contains party configuration/localized NPC text, not these time windows. Spring Channel step-reward config is not Atelier schedule data.
- Dedicated parameter report: `reports/R188607/G01_Atelier_CollectionResource_ScheduleParameters_2026-12-31.md`.
- Next proof: trace Client parsers/callsites that consume Schedule_Start/End for CollectionType175 and 187; determine timezone, comparison operators, disable/hide behavior and any request suppression. Keep this separate from ScheduleInfo manager offsets +0x9708/+0x9710.



### G01 Atelier schedule source separation — 2026-12-31

- Additional Research repo review (main HEAD `b3d8e191e06aadc5932c1b74cd3066180571bceb`) isolated two panel-specific Client resource schedules:
  - CollectionType175, `atelier_collection_category.data` blob `b4175e65528d38bb091671dc4defe2776e642a3e`: 2025-12-09 00:00:00 to 2027-06-11 05:00:00.
  - CollectionType187, `atelier_myateliercollectiondata.data` blob `38c3aac03da4566b097f218723e800dfdb4e3031`: 2023-06-01 00:00:00 to 2027-09-13 06:00:00.
- These resource dates are not the raw381 daily/closing ScheduleInfo bounds. Parser, timezone and comparison semantics remain unresolved. Separate report: `reports/R188607/G01_Atelier_CollectionResource_ScheduleParameters_2026-12-31.md`.
- Native binary contains adjacent resource/type metadata strings: `ClientScheduleOpen_Test` VA 0x141CE3DC8, `CTREventChannelCollection` 0x141CE3E28, `CTREventChannelCollection_MultiUI` 0x141CE3E70, `Schedule_End` 0x141CE3EE8, `Schedule_Start` 0x141CE3EF8, `DisableImg` 0x141CE3F08, `TabBtnName` 0x141CE3F18. No function/callsite is yet proven for ClientScheduleOpen_Test; keep it classified as a native metadata candidate.
- Current-HEAD GitHub source readback assertions for raw381 work now pass **43/43**, including opcode/byte writer widths, Int32/Int64 widths, TRAnsi UInt16 prefix, little-endian PacketWriter and 43-byte internal payload calculation. This is not local Node execution, build, or live Client verification.
- Next: trace native loader / method dispatch for CTREventChannelCollection and how TabData Schedule_Start/End controls DisableImg or panel behavior. Keep separate from raw381 QWORD manager state.



## LATEST AUTHORITATIVE G01 UPDATE — Atelier Collection tab date gate traced (2026-12-31)

### Scope and resources
- Still G01 only. Client binary trgame_unpacked(1).exe, 50,590,720 bytes, SHA256 9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4, ImageBase 0x140000000.
- Research repo main HEAD b3d8e191e06aadc5932c1b74cd3066180571bceb.
- CollectionType175: script/eventchannel/winter2025/atelier_collection_category.data, blob b4175e65528d38bb091671dc4defe2776e642a3e, Start 2025-12-09 00:00:00, End 2027-06-11 05:00:00, CollectionGroup21.
- CollectionType187: script/eventchannel/winter2025/atelier_myateliercollectiondata.data, blob 38c3aac03da4566b097f218723e800dfdb4e3031, Start 2023-06-01 00:00:00, End 2027-09-13 06:00:00, CollectionGroup23, GetRewardIndividual=true.
- These are per-panel Client resource dates, not raw381 Daily/Closing values and not manager +0x9708/+0x9710.

### Native parser and TabData row layout
- Correct string VAs (earlier §8 addresses were file offsets treated as RVAs, and were low by 0xC00): ClientScheduleOpen_Test 0x141CE49C8; CTREventChannelCollection 0x141CE4A28; CTREventChannelCollection_MultiUI 0x141CE4A70; DisMent 0x141CE4A98; Schedule_End 0x141CE4AE8; Schedule_Start 0x141CE4AF8; DisableImg 0x141CE4B08; TabBtnName 0x141CE4B18.
- Main row parser 0x140201050; collection vtable 0x141CD9F70 slot +0xF8. MultiUI parser 0x1402019A0 at slot +0x100.
- TabData fields: Index +0x28, TabBtnName +0x30, DisableImg +0x50, Start QWORD +0x70, End QWORD +0x78, CollectionType +0x80, DisMent +0x88.
- Schedule_Start parser lookup 0x140201560 -> date helper 0x14012BC20 at 0x14020158B -> store +0x70. Schedule_End lookup 0x1402015D5 -> helper at 0x140201600 -> store +0x78.

### Date conversion and clock domain
- 0x14012BC20 calls 0x141939F00 with Client global timezone offset 0x1428E36B4.
- 0x141939F00 uses SystemTimeToFileTime, subtracts FILETIME epoch global 0x1428E36D8, converts ticks to milliseconds and subtracts timezone offset.
- Initial Client binary value at 0x1428E36B4 is 25,200,000 ms = UTC+07:00. A runtime override was not observed; do not assume deployed configuration cannot change it.
- Current Client timestamp comes from 0x140ECD820. Parsed resource timestamps and current time are compared in this adjusted millisecond domain.

### Strict date gate and override
- Tab selection/date gate 0x1401FF210 (collection vtable +0xC0) finds the row by Index in object map +0x2720, reads Client time, then reads ClientScheduleOpen_Test through setting helper 0x14007F050 with fallback argument zero.
- Ordinary allowed condition is strict: now > Start AND now < End. Equality at either endpoint is outside range.
- When in range or override nonzero, invokes refresh vtable +0xD8 (0x1401FFB30), updates selected Index +0x2740, state +0x2744 and CollectionType +0x2748.
- When out of range and override zero, passes DisMent to message helper 0x1400CA740 and returns without selecting tab. No Event Channel packet send was identified on this blocked selection path; this is not proof of universal Server-side authorization.
- ClientScheduleOpen_Test is an actual setting key; nonzero bypasses the date restriction. Its deployed runtime value remains unknown.

### Independent UI consumers
- TabBtnName: resolve by name through 0x1416D6C70; compare row Index to current selection; helper 0x1416D4610 sets selected byte flag +0x1FF and may call related-control transition slot +0x168.
- DisableImg: refresh method 0x1401FFB30 calculates Boolean true when out of date range and override zero; resolves row +0x50 name through 0x1416D6C70; invokes the resolved control's virtual slot +0x08.
- RTTI/vtable cross-check: CGUIControl 0x141F60B78, CGUIImageCtrl 0x141F62230, CGUIButton 0x141F60410, and CGUIImageButton 0x141F61F88 share slot +0x08 target 0x140E6B520.
- 0x140E6B520 toggles GUI control flags bit 0x02 at object +0x18 according to the Boolean, unless flag bit 0x100 is set; on update it also clears bit 0x04. Exact visual meaning of bit 0x02 is not identified; do not label it as hide/disable without renderer proof.
- DisMent is passed only by out-of-range selection path to 0x1400CA740 -> message manager 0x14136D640 -> formatter 0x140029EA0 -> forwarder 0x14136D6B0. Final presentation surface is not traced; supplied DisMent values are empty.

### Separation from raw381
- Collection date parser writes TabData row +0x70/+0x78. raw381 writes Client singleton ScheduleInfo manager +0x9708/+0x9710. Do not merge these schedule sources or reuse their DB settings.

### Remaining proof boundary and next actions
1. Identify visual meaning of GUI flag bit0x02 from a concrete renderer/paint/interaction path.
2. Trace DisMent through 0x14136D6B0 to final UI only if needed for G01.
3. Determine deployed ClientScheduleOpen_Test value from actual Client configuration; the Research XML assets do not show it.
4. Inspect Server-side date enforcement/claims separately; native UI gate is not security authorization.
5. Live test CollectionType175 and 187 immediately before Start, exactly at Start, inside, exactly at End and immediately after End. No live test has occurred.

Detailed report: reports/R188607/G01_Atelier_CollectionResource_ScheduleParameters_2026-12-31.md.


## G01 AUTHORITATIVE FRONTIER — Atelier Collection tab date gate and Server request cross-check (2026-12-31)

- Client binary SHA256: 9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4, ImageBase 0x140000000.
- Research resource values: CollectionType175 / Group21 Start 2025-12-09 00:00:00, End 2027-06-11 05:00:00 (blob b4175e65528d38bb091671dc4defe2776e642a3e); CollectionType187 / Group23 Start 2023-06-01 00:00:00, End 2027-09-13 06:00:00 (blob 38c3aac03da4566b097f218723e800dfdb4e3031).
- Client native parser 0x140201050 writes TabData fields: Index +0x28; TabBtnName +0x30; DisableImg +0x50; Schedule_Start QWORD +0x70; Schedule_End QWORD +0x78; CollectionType +0x80; DisMent +0x88. The collection object vtable slot +0xF8 points to this parser; MultiUI slot +0x100 points to 0x1402019A0.
- Correct VAs for resource keys (older §8 values were off by 0xC00): ClientScheduleOpen_Test 0x141CE49C8; CTREventChannelCollection 0x141CE4A28; CTREventChannelCollection_MultiUI 0x141CE4A70; DisMent 0x141CE4A98; Schedule_End 0x141CE4AE8; Schedule_Start 0x141CE4AF8; DisableImg 0x141CE4B08; TabBtnName 0x141CE4B18.
- Date parser helper 0x14012BC20 -> conversion helper 0x141939F00. It converts SYSTEMTIME to FILETIME, subtracts FILETIME epoch 0x1428E36D8, scales to ms, then subtracts Client global timezone offset 0x1428E36B4. Initial binary offset=25,200,000 ms (UTC+07:00); runtime override is unknown. Client current adjusted time from 0x140ECD820.
- Tab gate 0x1401FF210 (collection vtable +0xC0) looks up row by Index then enforces strict condition now>Start && now<End. Exact equality at Start or End is closed. Setting ClientScheduleOpen_Test read through 0x14007F050 bypasses this gate when nonzero; deployed value unknown.
- Successful gate selects CollectionType and calls refresh method 0x1401FFB30 (vtable +0xD8). Out-of-range path routes DisMent through helper 0x1400CA740 then returns without selecting tab.
- TabBtnName is resolved by generic control resolver 0x1416D6C70 and updated as selected state through 0x1416D4610 (byte flag +0x1FF; related control transition +0x168).
- DisableImg is separately resolved through the same resolver and receives date-derived Boolean via common control vtable slot +0x08. CGUIControl/CGUIImageCtrl/UIButton/UIImageButton vtables all map slot+0x08 to 0x140E6B520. That method toggles control flags bit0x02 at object +0x18 (guarded by bit0x100) and clears bit0x04 when it updates. Visual meaning of bit0x02 is not proven; do not call it hide/disable yet.
- DisMent goes through message manager 0x14136D640 / formatter 0x140029EA0 / forwarder 0x14136D6B0. Final display surface not traced; supplied resource values are empty.

### Server cross-check (proven source, no DB execution)
- ClientConnection.cs intercepts raw2169/inner2/Group21 and calls AtelierCategoryGroup21R188607Handle. This handler maps Group21 -> CollectionType175, counts distinct owned fdID from essenitem_collectionrenewal_itemlist joined to tblavataruser, filtered by fdType=175 and fdUse=1; it sends inner5 status0/count. It has no schedule/date/activation check.
- ClientConnection.cs also intercepts raw2169/inner2/Group23 and calls MyAtelierGroup23R188607Handle. It maps Group23 -> CollectionType187, uses the same count query with fdType=187 and fdUse=1; it has no schedule/date/activation check.
- Raw2169/inner6 My Atelier reward calls ItemCollectionR188607Handle, which is capture-only: logs request, returns handled, no DB write and no ACK because inner7 EVENT_REWARD_ACK transaction/data source is unproven. Therefore no claim authorization/date-gate conclusion is possible for rewards.
- Precise conclusion: Client UI tab selection enforces strict date bounds; two implemented Server read handlers do not duplicate that gate. This does not prove other server detail/reward paths or security behavior. Individual reward claim path remains unimplemented/capture-only.
- Source blobs at inspection: ClientConnection.cs c8eeb900b4e4a663d8b8d68f35564376fa188f60; AtelierCategoryGroup21R188607Handle.cs af425191ab522c1ac5748d5b38faff974915ecb6; MyAtelierGroup23R188607Handle.cs 282b2617bc79d95c17c0c84ad93e56c379be02ad; ItemCollectionR188607Handle.cs ce76aa441880b0cc595cb191f2918334fe5384ee.

Detailed parameter report: reports/R188607/G01_Atelier_CollectionResource_ScheduleParameters_2026-12-31.md. Its §§9–10 contain exact VAs, field offsets, strict boundary semantics, consumer wiring and Server handler findings.

### Remaining G01 proof boundary / next work
1. Determine runtime ClientScheduleOpen_Test value from actual deployed Client config; Research clientsettinggame/network/ui XML files do not define it.
2. Identify visual meaning of GUI control flag bit0x02 at 0x140E6B520 via a specific renderer/interaction path before calling DisableImg visibly hidden/disabled.
3. Trace DisMent to its final visible UI surface only if needed.
4. Establish whether server has another authoritative date gate for Collection detail or reward operations. Current Group21/Group23 handlers only answer counts; My Atelier claim is capture-only.
5. Boundary-test both CollectionTypes immediately before start, exactly at start, inside, exactly at end, immediately after end. No DB, build, runtime or live Client test occurred in this investigation.


## G01 UPDATE — Collection Client setting search and Server boundary acceptance test (2026-12-31)

- Enumerated Research repo script/*.xml: 28 XML files inspected at Research main HEAD b3d8e191e06aadc5932c1b74cd3066180571bceb. No ClientScheduleOpen_Test literal in any inspected XML, including clientsettinggame/network/ui/channel/filegroup and configuration.xml. Deployed runtime key remains unknown; another source/default path may populate it.
- Server source confirms raw2169/inner2 Group21 and Group23 are intercepted in ClientConnection before legacy fallback and only for logged-in R188607 profiles.
- Group21 handler maps to CollectionType175 and counts distinct user-owned fdID from essenitem_collectionrenewal_itemlist joined to tblavataruser, filtering fdType=175, fdUse=1; it returns inner5 status0/value. No Schedule_Start/End, ClientScheduleOpen_Test, DateTime/GameDate or event activation gate in this handler.
- Group23 handler maps to CollectionType187 and applies the same count query with fdType=187, fdUse=1; no date gate in the read handler.
- My Atelier reward inner6 handler remains capture-only. It expects the distinct inner7 EVENT_REWARD_ACK body but performs no DB write and sends no ACK. Do not infer reward authorization/date gating from this not-yet-implemented path.
- Added tools/tests/r188607_atelier_collection_schedule_server_boundary_acceptance.js and a manual static-validation step in .github/workflows/r187237-room-compat-build.yml. The guard checks group/type mapping, raw request shapes, SQL count filters, current lack of schedule gate in the two count handlers, dispatch/profile ordering, and the capture-only claim boundary.
- The committed test and workflow step have not been run. No C# Release build, DB mutation, service restart or live Client boundary test.
- Parameter report updated: reports/R188607/G01_Atelier_CollectionResource_ScheduleParameters_2026-12-31.md §§10–12. It documents Client vs Server authority boundary and the 28-file XML search.

### Next exact G01 actions
1. Establish the deployed ClientScheduleOpen_Test runtime value from actual Client configuration; do not infer from the absent Research XML key.
2. Trace GUI flag bit0x02 at control object +0x18 through the renderer/interaction code to identify what the DisableImg control actually does.
3. Trace DisMent helper 0x14136D6B0 to final visible message surface only if necessary.
4. Decide with Client evidence whether Server needs an authoritative CollectionType175/187 date gate; the read handlers currently do not enforce Client dates, and the reward claim path is still capture-only.
5. Live boundary-test both CollectionTypes immediately before start, exactly at start, inside, exactly at end, and immediately after end. No live test has occurred.


## G01 ADDENDUM — DisableImg control flag vs actual visibility query (2026-12-31)

- Re-opened SHA-verified Client executable (50,590,720 bytes, SHA256 9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4) and disassembled visibility/traversal helpers.
- `0x1416D9170` is a recursive parent visibility query: follow parent pointer at control +0x80; a visible parent returns true; otherwise the local byte at control +0x5C is returned.
- `0x140E6B520`, called by the `DisableImg` control's vtable slot +0x08, changes flags DWORD bit0x02 at control +0x18 (unless bit0x100 blocks updates) and clears bit0x04 after update. It does not write the visibility byte +0x5C.
- `0x1416D8720` separately iterates child controls and invokes child vtable slot +0xD8 only when child flags at +0x18 include bit0x40 and bit0x02 and do not include bit0x01. This proves bit0x02 participates in a generic child update/traversal path, not its exact visual meaning.
- Correct conclusion: the schedule gate writes a common control flags bit via DisableImg. The explicit visibility query uses +0x5C, therefore do not call bit0x02 hide/visible. Need to trace child +0xD8 consumer/render path to identify bit semantics.
- Detailed report §9.5 and new §14 updated: `reports/R188607/G01_Atelier_CollectionResource_ScheduleParameters_2026-12-31.md`.
- GitHub source/documentation readback assertions for Server boundary/test/workflow had passed 15/15 before this addendum. This is not Node script execution. No C# Release build, DB write, service restart, raw packet capture or live Client test.
- An attempt to clone via local Git failed because the runtime has no DNS/network access to github.com; use the GitHub connector for repository reads/writes. Do not claim local Node/Release execution.

### Next exact step
Trace child vtable slot +0xD8 reached from `0x1416D8720` (base CGUIControl target `0x1416D90F0`) and identify where flags bit0x02 affects rendering/input. Keep `DisMent` final presentation and runtime ClientScheduleOpen_Test value as separate unknowns; do not modify Server/DB date gates until a Client-owned or Server-owned schedule source is proven.


## G01 ADDENDUM — DisableImg child layout/update path (2026-12-31)

- Client binary SHA256 remains 9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4.
- `0x1416D8720` is a generic child traversal helper. It checks child flags DWORD at +0x18: bit0x40 set, bit0x02 set, bit0x01 clear; only then invokes child vtable slot +0xD8.
- Base CGUIControl implementation of +0xD8 is `0x1416D90F0`. It checks child layout descriptor at object +0xF0, reads parent pointer +0x80 and parent bounds +0xD0..+0xDC, calls geometry helper `0x1416E6D50`, and writes the child rectangle at +0xF4.
- Therefore bit0x02 is proven as a prerequisite for this child layout/update traversal. It is not the direct visible byte: `0x1416D9170` recursively checks parent +0x80 and returns local visibility byte +0x5C when no parent is visible. The setter `0x140E6B520` changes bit0x02 at +0x18, not +0x5C.
- Remaining unknown: whether the date-gated `DisableImg` control is hidden, displayed, enabled, disabled, or otherwise affected by separate render/input logic. Do not name a visual meaning solely from its resource field name.
- Detailed report sections 9.5, 13–15 updated: `reports/R188607/G01_Atelier_CollectionResource_ScheduleParameters_2026-12-31.md`.
- No production code or DB change; no local Node test, Release build or live Client test. The committed source-level Server-boundary guard remains included in the manual workflow and is not yet executed.

### Next exact Client target
Trace the actual renderer/input path that consumes the `CGUIControl` flags bit0x02 or the `DisableImg` control's own type (TabBtn1DisImg in both supplied resources). Determine whether the control is visually drawn, receives hit testing, or merely gets layout refreshed. Do not change resource dates or add Server date enforcement until that Client behavior and Server authority requirement are proven.


### Latest native schedule override xref audit — 2026-12-31

- Re-opened the SHA-verified R188607 Client binary and searched all direct code references to `ClientScheduleOpen_Test` at VA `0x141CE49C8`. There are **five** references:
  1. `0x1401FF334` — Collection Tab selection gate `0x1401FF210`.
  2. `0x1401FFC60` — Collection refresh `0x1401FFB30`.
  3. `0x1402088EE` — Atelier Collection panel Date/GuideBtn/GradeTabBtn/GetBtn updater `0x140208660`.
  4. `0x14030E340` — additional setting/time helper `0x14030E290`, called from `0x14030D229` in surrounding method `0x14030D180`; downstream owner/return contract not fully assigned.
  5. `0x14038AED6` — generic custom-text UI loader `0x14038AD00`.

- The first three are Collection-specific and all access the same Client singleton map at +0x93C8. Their normal Collection TabData gate is strict: allowed only while `now > Start && now < End`; exact equality at either endpoint is outside the range. `0x140208660` uses `0x140ECD820` + `0x140ECDB50` for the current Client millisecond timestamp and applies that state to Date/GuideBtn/GradeTabBtn/GetBtn controls.

- The generic loader `0x14038AD00` reads resource keys `Check_Time`, `StartTime` and `EndTime`. When Check_Time is true and ClientScheduleOpen_Test is zero, it allows equality at both ends (`StartTime <= now <= EndTime`). It is called from eight observed callsites: `0x1403418DF`, `0x14038C6CA`, `0x140390109`, `0x1403903D8`, `0x1405F6A16`, `0x140FC0160`, `0x14103BF02`, `0x141243E9C`. Not all caller feature owners are classified yet.

- **Risk correction:** `ClientScheduleOpen_Test` is a shared singleton setting, not a Collection-only switch. A nonzero override can bypass date checks outside the two Collection tabs, including the generic custom-text UI loader. Do not turn it on as an unproven Collection fix. The key-map population source and actual deployed runtime value are still unknown; the observed getter falls back to 0 only when the key is absent.

- Followed blocked row `DisMent` through the Message Manager: gate `0x1401FF210` → wrapper `0x1400CA740` → manager singleton `0x14136D640` / method `0x14136D6B0` → child control named `Message` → text setter at vtable +0x30. Research `gui/message.gui` has Dialog/StaticText Message (blob `01a303939fe4142068de0b720ce84a470e3b8f37`). This proves generic Dialog text routing, not a toast type. Both Atelier resource rows have empty DisMent.

- Clock correction: `0x140ECD820` returns the Client clock manager; `0x140ECDB50` computes the current clamped millisecond timestamp. Do not treat it as day ordinal.
- Dedicated parameter report updated: `reports/R188607/G01_Atelier_CollectionResource_ScheduleParameters_2026-12-31.md`, now §§16–18 contain the five xrefs, generic loader, Message dialog route and clock clarification.
- No resource value, runtime Client setting, Server code, DB value or event activation flag was modified. No live Client config inspection, Node execution, Release build, AgentServer restart or Client boundary test was performed.

**Next exact targets:** identify the setting-map population path for singleton +0x93C8; determine which configuration source can assign ClientScheduleOpen_Test; classify the owner of helper 0x14030D180/0x14030E290; map the eight 0x14038AD00 callers before considering any global override. Keep this within G01 and do not use the override speculatively.


### G01 — ClientScheduleOpen_Test Server-setting source completed — 2026-12-31

**Client receive path now confirmed**
- R188607 raw193 = `eServer_GET_SERVERSETTING_INFO_ACK`, logical1200. Dispatcher case VA `0x1406CBC90` clears and rebuilds the shared map.
- RTTI identifies the dispatcher method's secondary `CNetClientManager` base with offset +8. Parser access at secondary `this+0x93C0` is exactly complete-object `CNetClientManager+0x93C8`, the map previously identified by Collection schedule consumers.
- raw193 body is Int32 row count, then key and value length-prefixed strings per row. Pair builder `0x1403D7E30` copies first string as key and second as value; insert helper `0x140180610` adds to the map. Post-load byte at complete object +0x93D8 is set and callback vtable slot +0x2B0 runs.
- R188607 raw1201 = `eServer_GET_SERVERSETTING_INFO_CHANGED_ACK`, logical2021. It uses the same map: type1/type2 upsert key/value; type3 finds and deletes key. Client handler VA `0x1406CC02E`; map helpers `0x140518070`, `0x14002B0D0`, `0x140180F80`, `0x140787110`.

**AgentServer delivery path**
- `ServerSettingHolder.LoadServerSettingInfo` reads `fdKey, fdValue, fdOnlyServerSetting` from `tblserversettinginfo`.
- `BuildClientSettingPacket` filters out `OnlyServerSetting=true`, writes logical1200 + count + key/value string pairs, and caches `DBInit.GameServerSetting`.
- Login sends this cache with `NP_Byte`; ordinary `ClientConnection.SendAsync` applies profile TX translation, turning logical1200 into R188607 raw193.
- A DB row for `ClientScheduleOpen_Test` must have `fdOnlyServerSetting=0` to reach the Client. Missing or ServerOnly means Client map has no key; native getter fallback is 0.
- The only R188607 memory-only default currently added by the holder is `useCompetitionEvent=34`; it is unrelated. No automatic default for `ClientScheduleOpen_Test`.
- Server setting manager edits SQL directly; it does not refresh local `ServerSettingHolder`, rebuild `DBInit.GameServerSetting`, or send `ServerSettingChange`. The main `Reload tblServerSettingInfo` button sends reload messages to LB and RoomServer, not the AgentServer local cache. Restart/reinitialize AgentServer to reload a Navicat edit before the next raw193 login packet.
- Added R188607-only startup log `R188607_CLIENT_SCHEDULE_OVERRIDE` with Missing/ServerOnly/ClientVisible, exact value, OnlyServer flag and raw193 inclusion. No key is seeded or changed.
- Existing `ServerSettingChange` serializer emits one type1 row for raw1201; its use by the setting manager has not been observed.

**Files / test**
- New acceptance test: `tools/tests/r188607_atelier_schedule_setting_raw193_delivery_acceptance.js`.
- Added to manual workflow `.github/workflows/r187237-room-compat-build.yml`.
- Detailed source trace and read-only SQL query: `reports/R188607/G01_Atelier_CollectionResource_ScheduleParameters_2026-12-31.md` §19–20.
- Read-only Navicat query:
```sql
SELECT fdKey, fdValue, fdOnlyServerSetting, fdDesc
FROM tblserversettinginfo
WHERE LOWER(REPLACE(fdKey, ' ', '')) = 'clientscheduleopen_test';
```

**Verification:** current source readback assertions passed **22/22** across holder, serializer, login sender, NP_Byte, TX resolver, mapping, admin edit/cache boundary, acceptance test and manual workflow. This is not running the Node file or workflow. No current DB row/value was queried, no DB write, no AgentServer Release build/restart, no raw193/raw1201 capture, and no live Client test.

**Next exact action:** obtain the read-only Navicat row result above; compare it to the new startup log after AgentServer restart. Do not set the value nonzero before deliberately testing its impact on all five shared ClientScheduleOpen_Test consumers.


### Raw193 ServerSetting acceptance verification manifest — 2026-12-31

- Current test file blob: `tools/tests/r188607_atelier_schedule_setting_raw193_delivery_acceptance.js` = `3f4cfbd44af51a3b7fe6c730e12c973e536990e8`.
- Manual workflow blob: `.github/workflows/r187237-room-compat-build.yml` = `03a61909b18b648b1cfd3b6017d9667a4402a31f`.
- Diagnostic source blob: `ServerSettingHolder.cs` = `0e022b081786106fedf4dd20c94af9a8d372fd8b`.
- Readback assertions passed **22/22** across ServerSetting DB source, raw193 build/cache, login send, NP_Byte, TX resolver, raw193/raw1201 mappings, admin-edit/cache boundary, test inclusion and manual workflow.
- Acceptance JavaScript passed V8 compile-only syntax validation. It was not executed as a Node process; manual GitHub Actions workflow was not triggered.
- Detailed report §19–20: `reports/R188607/G01_Atelier_CollectionResource_ScheduleParameters_2026-12-31.md`.
- Next operator evidence is the read-only Navicat query result for `ClientScheduleOpen_Test`; no current DB value has been observed. Restart AgentServer after any intentional row/visibility edit so the local cached raw193 packet is rebuilt. Do not set a nonzero value until side effects across all five Client consumers are tested.



### Historical SQL Library audit — no current ClientScheduleOpen_Test row evidence — 2026-12-31

- Inspected Library files `ผลsql.txt` (1,190,644 bytes / 34,391 lines), `ข้อความที่วาง (2).txt` (117,504 bytes / 3,377 lines), and `ข้อความที่วาง (1)(8).txt` (15,384 bytes / 426 lines).
- These are stored-procedure/source dumps containing procedure references to `tblServerSettingInfo`; exact search for `ClientScheduleOpen_Test` returned 0 matches in all three. They are not settings-table SELECT result snapshots.
- Also inspected `ข้อความที่วาง (1)(4).txt` (findstr source-path output) and `ข้อความที่วาง (1)(20261230-172344).txt` (competition-event procedures); neither is a settings-row result.
- No uploaded historical artifact establishes the current MariaDB row's existence, `fdValue`, or `fdOnlyServerSetting`. Do not infer from stored-procedure code.
- Detail added to §21 of `reports/R188607/G01_Atelier_CollectionResource_ScheduleParameters_2026-12-31.md`.
- The one authoritative next check remains the read-only Navicat query from §20:
```sql
SELECT fdKey, fdValue, fdOnlyServerSetting, fdDesc
FROM tblserversettinginfo
WHERE LOWER(REPLACE(fdKey, ' ', '')) = 'clientscheduleopen_test';
```


### Read-only Navicat diagnostic committed — 2026-12-31

- Added `database/diagnostics/G01_ClientScheduleOpen_Test_ReadOnly.sql`, blob `af4923c2c31905ee82aca79d97e8b37742a90142`.
- Script runs two SELECTs only: matching row with fdValue/fdOnlyServerSetting/fdDesc and derived raw193 visibility; duplicate-key count after the same space-removal/case-insensitive normalization as AgentServer.
- Acceptance test updated to read this SQL file and ensure no data/DDL mutation statements: `tools/tests/r188607_atelier_schedule_setting_raw193_delivery_acceptance.js`, current blob `61a66b0ace29cfa46544f4e4753f763258db38f1`.
- Existing manual workflow includes the test: blob `03a61909b18b648b1cfd3b6017d9667a4402a31f`.
- GitHub source/report readback assertions passed **12/12** for the SQL/test/workflow/startup diagnostic and historical-file evidence boundary. V8 syntax compile-only passed; script body not executed; workflow not triggered.
- No live MariaDB row result is available. Historical uploaded SQL files were stored-procedure/source dumps, not tblserversettinginfo SELECT output. Exact key was absent in those files.
- Next operator step: run `database/diagnostics/G01_ClientScheduleOpen_Test_ReadOnly.sql` in Navicat Premium and supply the result; then compare it with the `R188607_CLIENT_SCHEDULE_OVERRIDE` startup log after AgentServer restart. Do not modify the row or set nonzero before an isolated cross-consumer test.



### Node acceptance execution boundary — 2026-12-31

- Node is installed in the analysis container, but GitHub connector source files are not mounted there. Attempt to pull the exact branch raw file into the container was blocked because the browser could not open the GitHub raw/blob page; no source files were manually reconstructed for execution.
- The new raw193 ServerSetting acceptance script has passed V8 syntax compilation and GitHub readback assertions, but its body was not executed. The manual GitHub Actions workflow was not triggered.
- Record this as syntax/readback verification only. Next reliable execution is a manual workflow_dispatch after authorization or running the committed test in a checkout of this exact branch.


### G01 — ClientScheduleOpen_Test ServerSetting source resolved for R188607 — 2026-12-31

**Profile direction correction (authoritative):**
- R188607 manifest Entry constructor order is `(RawWire, Logical)`.
- `eServer_GET_SERVERSETTING_INFO_ACK` entry is raw193 / logical1200.
- Shared `Opcodes.eServer_GET_SERVERSETTING_INFO_ACK` constant is logical1200.
- `R188607BroadTestMappingSet` builds TX direction as logical→raw; `OpcodeTxResolver` resolves logical1200 to raw193. `ClientConnection.SendAsync(NetPacket)` applies this TX resolver.
- Do not call raw1200 the R188607 wire opcode. raw1200 is a logical Server opcode here.

**R188607 Client binary parser:**
- Exact SHA remains `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`.
- Dispatcher table base VA `0x1406E5B88`; raw193 index = 193-2 = 191; table entry resolves to parser VA `0x1406CBC90`.
- Parser reads Int32 count, then for each row two strings via UInt16-length helper `0x1406BC330`; builds a key/value pair (`0x1403D7E30`) and inserts into settings map at singleton +0x93C0 via `0x140180610`.
- It sets Client setting-loaded byte +0x93D0 to 1 and invokes listener vtable slot +0x2B0.
- This populates the same shared map later read by the five `ClientScheduleOpen_Test` native consumers.

**Historical capture evidence — R187237 only:**
- User-supplied `1.txt` line 9, capture UTC `2026-12-05T21:08:45.480Z`, connection `abdc90e0-000001`, login S->C.
- Wire/raw76, logical1200, length 23,846, count 691.
- Entire packet decoded: all 691 key/value pairs parsed; final offset 23,846 with no trailing bytes.
- `ClientScheduleOpen_Test` at zero-based entry index421, value `"1"`.
- The accompanying user note identifies the capture as R187237. This is not evidence of the current R188607 database/runtime value. The R187237 legacy wire is raw76; R188607 wire is raw193.

**Current Server source:**
- `ServerSettingHolder` reads fdKey/fdValue/fdOnlyServerSetting from `tblserversettinginfo`.
- Only rows with `fdOnlyServerSetting=false` are put in the cached Client packet.
- R188607 holder logs `R188607_CLIENT_SCHEDULE_OVERRIDE`: Missing / ServerOnly / ClientVisible, value, visibility and inclusion.
- No forced/default `ClientScheduleOpen_Test` exists in `LoadServerSettingInfo`; only other known defaults `competitionEventOn=true` and `useCompetitionEvent=34`.
- Login sends cached `DBInit.GameServerSetting` via `NP_Byte` and `SendAsync(NetPacket)`; R188607 TX broad map translates logical1200 to raw193.
- Conf source defaults R188607/TX=true/broad=true, but deployed settings.ini remains uninspected.
- ServerSettingManager updates DB row and grid only; it does not rebuild the in-memory ServerSettingHolder cache or DBInit packet. A DB edit alone is not a live update to the current running process.

**Source-level test and report:**
- Added `tools/tests/r188607_client_schedule_override_raw193_acceptance.js`.
- Added manual workflow step in `.github/workflows/r187237-room-compat-build.yml`; workflow remains manual-only and was not run.
- GitHub current-source readback assertions passed **25/25** across DB read/filter, no forced test-key default, packet builder/send, raw/logical pair, TX inverse direction and ClientConnection egress.
- Detailed report: `reports/R188607/G01_ClientScheduleOpen_Test_ServerSettings_Raw193_2026-12-31.md`.
- Updated Collection resource parameter report §19:
  `reports/R188607/G01_Atelier_CollectionResource_ScheduleParameters_2026-12-31.md`.

**No actions:** no DB SELECT on user's live DB, no DB mutation, no settings.ini read, no Node process run, no GitHub Actions run, no Release build, no AgentServer restart, no current R188607 raw193 capture or live Client test.

**Next exact operator evidence:** after restarting the configured R188607 AgentServer, inspect the existing `R188607_CLIENT_SCHEDULE_OVERRIDE` startup log and verify TX/broad mapping flags; then capture raw193 and decode count/key/value strings. Only this will establish the current runtime value. Do not turn the global test override on as a workaround.


## G01 — raw2117 receiver next discriminator (2026-12-31)
1. Resolve concrete vtable/type of parser/list object `0x142B40AD0 + 0x30` receiver.
2. Find non-null writer/registration for parser/list `+0x30` (constructor initializes null; teardown clears it; bounded direct-store scan is not proof of permanent null).
3. Resolve receiver virtual slot `+0xC0` implementation and trace its state writes to selector/TypeID47 controls.
4. Do not conflate slots `+0x160` TeamPointAck, `+0x168` RankAck, `+0xD8` keyed-tree update with Schedule handler; no Server/DB edits based on this map.
5. Exact R188607 EXE/disassembly must be accessible to continue native analysis; otherwise stop at the documented proof boundary rather than infer addresses.


## CURRENT NEXT G01 ACTION — 16:25 payload proves raw2117 ID-first; move to raw193 TypeID47 preflight

The user's 16:25:54 TX line includes exact `logicalPayloadHex`:
- prefix `4D-08-01-00-00-00-01-00-00-00-13-00` proves logical2125, one row, rowId=1, Start string length 19;
- decoded strings are Start `2026-01-01 00:00:00`, End `2099-12-31 23:59:59`, RoomKinds `392,393,394,395,396,397,398,399,400,402`.
- Thus running AgentServer uses the corrected ID-first serializer. Do not edit/rebuild this serializer again absent contrary wire evidence.

The excerpt does not include `TraceR188607Type47ServerSetting`, which is emitted during login before raw193 settings packet send. Since the excerpt begins after the login burst, this absence is inconclusive.

**Next:** obtain one full fresh-login log containing `TraceR188607Type47ServerSetting ... state=... source=... value=... fdOnlyServerSetting=... logicalOpcode=1200 expectedRaw=193 packetBytes=...`. This checks the Client's pre-factory TypeID47 predicate requiring `atoi(useCompetitionEvent)==34` at Client VA `0x141059287`. If ServerOnly/wrong value, inspect read-only SQL and make a verified profile-safe correction. If ClientVisible value34, continue to raw193 RX/map-complete and LobbyChannelDlgEvent root/descriptor loading. Do not change RoomKind/PlayerCount/PartyType/schedule DB values.

No raw207 appears in the provided excerpt; that is expected while no Join button is visible.


## CURRENT NEXT G01 ACTION — capture raw193 Client-visible setting packet

The latest 20:21 excerpt contains no login-time setting marker or raw193/raw2117/raw207 lines, but may simply start after login. Do not interpret the omission as proof the Server failed to send the setting.

A new R188607-only diagnostic logs the raw193 TX submission from `ClientConnection.SendAsync(byte[])`, including the exact logical payload hex. Expected logical1200 → raw193 with `useCompetitionEvent=34` present.

**Next:** rebuild/restart AgentServer from the latest branch, perform one fresh login, and capture the complete login lines:
1. `TraceR188607Type47ServerSetting ...`
2. `R188607 ServerSetting TX submitted ... logical=1200 raw=193 map=true ... logicalPayloadHex=...`

If Server state/value/visibility is wrong, inspect the read-only DB diagnostic before changing the exact row. If raw193 payload is correct, continue Client receive/parse +0x93D0 map-complete and TypeID47 pre-factory gate `0x1410620D0`. Do not change DB, RoomKinds, PartyType, schedule ID/date or raw2117 yet.

Report: `reports/R188607/G01_raw193_ServerSetting_TX_trace_2026-12-31.md`.

[ ] Rebuild/restart AgentServer with durable R188607 diagnostics; inspect log/R188607/diagnostics-yyyyMMdd.log for logical1200 ServerSetting, logical2125 Schedule ACK, and logical694 PlayerCount ACK. Record row count from ACK payload and compare mapping/raw opcode. Then continue TypeID47 useCompetitionEvent=34 gate / GUI construction path; do not treat PlayerCount ACK as proven cause of missing Join buttons.


## CURRENT NEXT G01 ACTION — determine TypeID47 root readiness in the official Client (2027-01-01)

Assume the Client and GUI package are complete official-server files. Do not request or search for another package and do not change GUI resources on the basis of the old parent SubDlgRoute strings.

The native TypeID47 path is:
1. Final primary vtable is `0x141CDA0D0`; slot `+0x08` calls `0x14016CCC0`.
2. `0x14016CCC0` calls root loader `0x140D3F510`.
3. Root loader gates on Client manager WORD `+0x9788`, accepting only PartyType 148 or 149.
4. It calls `0x1413E1CA0` for `gui3/2025_Atelier/Lobby/2025_Atelier_Lobby.gui`; the returned pointer is stored at owner `+0x30`.
5. The callback immediately calls `0x140D3FFF0`, which returns true only when owner `+0x30` is non-null and bit `0x2` of DWORD `rootUI+0x18` is set. A false result diverts to cleanup.

Next investigation/test must distinguish these three conditions in the same open attempt: PartyType word before loader; loader return pointer; readiness predicate result. If PartyType is wrong, inspect the earlier Client PartyUserInfo ACK dispatch/order. If GUI loader returns null, use Client-side `CTRUserInterface::loadGUI failed! %s`, `no controls.`, or `not a dialog.` diagnostics. If it returns a pointer but readiness is false, trace the GUI object's initialization/ready bit. Do not "fix" this by altering PartyType/PlayerCount/Schedule/ACK/DB without proof.

TypeID47's MyAtelier button is also native-wired: primary vtable `+0x48 -> 0x14016F630`, secondary interface `0x141CDA2E0 +0x28 -> 0x14016F6C0`; the handler matches `MyAtelierBtn` and constructs a dedicated dialog/controller. Existing raw957/raw1280 and raw1682 packet pairs are not exclusive to TypeID47; the server's collectionGroup23 log is supportive correlation, not standalone proof of the root being displayed.

Report: `reports/R188607/G01_Atelier_TypeID47_Callback_Gating_and_Runtime_Packet_Attribution_2027-01-01.md`.


## CURRENT NEXT G01 ACTION — prove Client PartyType handoff before Atelier root (2027-01-01)

Do not change Server/DB/Client resources yet. Server source confirms the R188607 PartyUserInfo handler queues status=0 + PartyType/SubPartyType ACK before PlayerCount/Schedule; the Client raw327 parser stores the header PartyType before nested event rows. The remaining uncertainty is runtime receipt/order, not another Server-side PartyType guess.

1. In one fresh R188607 login, correlate raw957 request and raw327 response.
2. At Client parser `0x14079CC00`, inspect status and the PartyType write at `0x14079CC5D` to manager+0x9788.
3. After selecting `2025Atelier`, inspect the value at TypeID47 root gate `0x140D3F574`.
4. If PartyType is 148/149, inspect GUI loader return at owner+0x30 and readiness `(rootUI+0x18)&0x2` via `0x140D3FFF0`. If PartyType changed, find the intervening writer/reset.

Do not repeat PlayerCount/Schedule work, edit raw2117, repurpose LOGIN_OK/HackAlarm bytes, or start QuickJoin/race work until the TypeID47 root is proven visible.
Report: `reports/R188607/G01_Atelier_TypeID47_PartyUserInfo_Server_Path_and_Client_Gate_2027-01-01.md`.


## ACTIVE G01 NEXT TASK — verify and correct Atelier GUI child routes (2027-01-01)

Supersedes the immediate PartyType breakpoint task for now. Do not rewrite PartyUserInfo/PlayerCount/Schedule/opcodes: existing Jan 1 evidence has PartyType148/SubParty0 in raw327/logical358 ACK, PlayerCount cache45 including all Atelier RoomKinds392–400/402 Min1/Max8, schedule includes all ten, and no raw207 QuickJoin in the 64-entry packet history.

1. Compare the installed Client's `gui3/2025_atelier/lobby/2025_atelier_lobby.gui` bytes/hash with Research main blob `5282d6ebec169a4de6b76452642d3c81837b2216`.
2. Inspect/validate the two existing child routes: SelectMode currently points to `gui3/2024_nightmare/lobby/2024_nightmare_selectmodedlg.gui` despite Atelier child `gui3/2025_atelier/lobby/2025_atelier_selectmodedlg.gui` (blob `c6bdd72e24dea33d10919ac6c2435a5c26891358`); Sylinder currently points to `gui3/2024_nightmare/lobby/2024_nightmare_lobby_sylinderdlg.gui` despite Atelier child `gui3/2025_atelier/lobby/2025_atelier_lobby_sylinderdlg.gui` (blob `11a812345b23471a2e1f31dc38959a283b0ac932`).
3. If installed parent bytes match, create a reversible patched copy, change only these two route targets, repack/reload the GUI resource pack, and verify SelectMode visibly shows Join_1..Join_10. Do not overwrite official source files destructively.
4. Click Join_1 only and capture raw207. Then proceed to QuickJoin, RoomKind and MapInfo server work. Keep MapInfo/mode DB changes blocked until raw207 reaches AgentServer.

Report: `reports/R188607/G01_Atelier_GUI_Route_vs_PartyType_Gate_Priority_2027-01-01.md`.


## G01 Client binary evidence update — 2027-01-01

Exact Library Client binary `trgame_unpacked(1).exe` SHA-256 `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`. Disassembly confirms PartyUserInfo parser `0x14079CC00` reads status then PartyType WORD to manager+0x9788 at `0x14079CC5D` and SubParty WORD to +0x978A. TypeID47 gate `0x140D3F574` reads +0x9788; GUI load call `0x140D3F5AC` stores root at owner+0x30; readiness helper `0x140D3FFF0` tests bit1 of root+0x18. Binary strings include the dedicated Atelier SelectMode and Sylinder GUI paths and `MyAtelierBtn`.

Continue with installed parent GUI byte/hash verification, then reversible route patch/repack only if it matches Research snapshot. Visually confirm SelectMode, click Join_1, capture raw207. Do not repeat ACK/PartyType/PlayerCount/Schedule work or mutate RoomKind/MapInfo before raw207.
Report: `reports/R188607/G01_Client_Binary_PartyType_Parser_and_Atelier_GUI_Assets_2027-01-01.md`.


## G01 — Latest evidence: Kind19 ACK submitted; Client parser/UI still open (2027-01-01)

Do not repeat DB lookup or server-side ACK sizing work. Fresh log proves:
- UserInfo request raw1199 -> logical1805.
- UserInfo rows=4: Kind12,13,14,19; Kind19 is Group1 / Free0 / Plus0.
- ACK logical1723 -> raw1330, payloadBytes130/frameBytes140, repeated.
- Prior connection in same file is 3 rows / 100 bytes.
- Remote closes TCP at 16:24:07.572; reason is unknown. TX_SUBMITTED does not prove Client parsing or display.

1. Trace exact R188607 Client receive parser for raw1330/logical1723, including count and full per-row field widths/order.
2. Determine whether Client accepts Kind19 and whether post-parse filters inspect date, ticket, reward/config records, or kind-specific resources.
3. Find the callback/manager/control that consumes the parsed Kind19 row and drives the Atelier SeasonPass panel.
4. If parser accepts the row but panel is still missing, resume the separate Atelier parent/child GUI route/readiness work. Do not conflate missing SeasonPass data with root GUI load failure.
5. Do not fill the still-NULL nullable DB fields by guess. Verify Apply inserted_rows and rollback_ledger_rows, but keep rollback deferred until the Client-side test completes.

Report: `reports/R188607/G01_Atelier_Kind19_UserInfo_Runtime_Acceptance_2027-01-01.md`.
