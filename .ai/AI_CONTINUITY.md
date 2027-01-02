# G01 PROOF UPDATE — Atelier Kind19 is absent from deployed DB (2027-01-01)

Detailed report: `reports/R188607/G01_Atelier_Kind19_Database_Absence_and_UserInfo_Visibility_Test_2027-01-01.md`.

**User's Navicat evidence**
- `EssenNewSeasonPass` schema: fdKind PK smallint; nullable fdCompetitionEventType, fdResettable, fdSourceItemNum, fdPoint, fdRewardCondition, dates; fdUsePeriod NOT NULL.
- Active config returned only Kind12/13/14, UsePeriod1, window 2025-01-01 00:00:00 to 2037-12-31 23:59:59. Kind19 absent.
- UserNum1 has no Kind19 point row and no Kind19 reward row (Result5/6 empty).
- Existing current query returns 12/13/14 only (Result4). Group=0 before server fallback; Free/Plus=0; Point0; AccEnable1. Existing handler normalizes Group0 to1.
- This directly explains raw1330 UserInfo ACK payloadBytes100 = 10-byte header +3×30-byte rows: the rows are Kind12,13,14, not Atelier Kind19.

**Latest uploaded log `diagnostics-20270101(1).log`**
- 15:16:38.588 useCompetitionEvent34 ClientVisible.
- 15:16:42.197 PlayerCount handler reports all 10 Atelier RoomKinds 392–400/402 have 1–8.
- 15:16:48.123 raw2170 map=False (dedicated TR Auction raw route).
- 15:16:48.126 RX raw1199->logical1805; 15:16:48.131 TX raw1330/logical1723 payloadBytes100.
- connection forcibly closes 15:16:52.262.
- No `SEASONPASS_USERINFO_ROWS` diagnostic line in this file. The sink has now been switched to `R188607DiagnosticLog.Write` so the next build should expose the rows explicitly.

**New Client facts**
- `atelier_seasonpassdata.data`: Kind19 / Group1 / HARVEST_ITEM_TYPE386.
- `essennewseasonpassticket.txt`: Kind19 / Group1 -> free132379, plus132380, CompetitionEventType34.
- Do not infer fdSourceItemNum=386 from the Client HARVEST_ITEM_TYPE label.

**Reversible visibility test ready**
- Apply: `database/diagnostics/G01_Atelier_NewSeasonPass_Kind19_Apply_Test.sql`.
- Rollback: `database/diagnostics/G01_Atelier_NewSeasonPass_Kind19_Rollback_Test.sql`.
- Minimal test tuple: Kind19, CompetitionEventType34, UsePeriod1, same active dates as 12/13/14. Unknown nullable fields resettable/source item/point/reward condition remain NULL. No user point or reward rows inserted.
- If insert gate opens, expected UserInfo rows 4 and raw1330 ACK payloadBytes130. Predicted, not yet tested.
- Do not treat this as a complete pass implementation; it only tests Client visibility of a zero-progress Kind19/Group1 row. Point acquisition/reward claim remains separate.

**Next exact action**
1. Back up DB/table.
2. Run all of `G01_Atelier_NewSeasonPass_Kind19_Apply_Test.sql` in one Navicat session. Return all result sets, especially gate, insertedRows, Kind19 and rollback ledger.
3. Build/restart Server from latest branch and invoke UserInfo once. Expect `SEASONPASS_USERINFO_ROWS` with Kind19/Group1 and raw1330 payloadBytes130 if row was inserted and query includes it.
4. Inspect whether SeasonPass sub-UI becomes populated; this does not prove whole Event page fixed.
5. Run paired rollback after the visibility test unless intentionally retaining the config row.

No DB data has been changed by this work.

---

# G01 NEW FRONTIER — Season Pass UserInfo ACK contains 3 rows; Kind19 inclusion unresolved (2027-01-01)

Report: `reports/R188607/G01_Atelier_SeasonPass_UserInfo_ACK_RowCount_and_Kind19_Filter_2027-01-01.md`.

- Runtime packet history shows raw1330/logical1723 ACK twice: 01:30:41.858 and 01:30:55.991; each `payloadBytes=100`, frameBytes=110. Serializer fixed header=10 bytes and each UserInfo row=30 bytes, so each ACK has exactly 3 rows. Historical packet log has no individual row fields.
- Existing query predicate includes `EssenNewSeasonPass` only when `fdUsePeriod=1`, the user has `UserNewSeasonPassPoint.fdPoint IS NOT NULL`, or `fdKind IN (12,13,14)`. Atelier Client resource uses Kind19 / Group1. Kind19 can therefore be missing unless active or user has a point row. A UserNewSeasonPassReward row by itself does not satisfy the inclusion filter.
- Added R188607-only UserInfo log before unchanged ACK: count plus each row Kind/Group/Free/Plus/StartMs/EndMs. No user ID, point, wire/body mutation. Source: `CompetitionEventHandle.Handle_NewSeasonPassUserInfo`.
- New read-only Navicat script: `database/diagnostics/G01_Atelier_NewSeasonPass_UserInfo_ReadOnly.sql` (6 result sets; @UserNum=1 from test history). Run all result sets and return full output.
- Client parser true flags only when wire byte ==1; Server forwards `fdFreeSPRewardLvl` and `fdPlusSPRewardLvl` raw. Verify deployed types/values before changing.
- Existing acceptance test updated to require row diagnostics; not executed.
- Next: compare new log row summaries with the SQL result sets, confirm Kind19/Group1 presence and flag values, then separately continue root/child GUI loader return/readiness checkpoints. Do not treat this as proof of the whole Event page's blank symptom or change the ACK/data predicate until evidence is back.

---

# CURRENT G01 FRONTIER — TypeID47 TR Auction GetAuctionInfo (2027-01-01)

Detailed report: `reports/R188607/G01_Atelier_TR_Auction_GetAuctionInfo_Runtime_and_Client_ACK_Contract_2027-01-01.md`.

**Runtime**
- `diagnostics-20270101.log`: Client RX raw2170 map=False payloadBytes7/frameBytes16 at 01:30:55.989; preceded raw2169 -> logical2177 request at 01:30:55.979 and response logical2177 at 01:30:55.988; connection PeerClosed at 01:30:59.052.
- Raw2170 map=False is expected: `ClientConnection.cs` has R188607-only pre-switch interception to `TRAuctionR188607Handle`. Raw2162 -> logical2170 remains Thank Offering. Never add raw2170 to shared broad RX map.

**Client proof**
- Client SHA256: `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`.
- Request builder `0x140759B70` = `CNetClientManager::request_GetAuctionInfo`; outer 0x87A/2170; nested command4 at 0x140759BE6; no args. TypeID47 init invokes it at `0x14016D07C`.
- It is reached after Sylinder branch convergence whether the Sylinder Parent control/child is absent or child path succeeds. So raw2170 command4 is part of TypeID47 initialization, not proof of user click or successful Sylinder load.
- ACK parser dispatcher 0x1407BCF20 command5 branch 0x1407BCF7D reads status int32, optional int64 iff status1 or6, state int32, time int64; callback vtable slot +0x3340. Semantic values/time domain remain unproven.

**Server**
- Dedicated raw2170 special route before shared switch protects logical Thank Offering 2170. No broad map change.
- `TRAuctionR188607Handle` only captures request4 and withholds ACK5; this is a confirmed missing TR Auction data response, not yet proven to blank all of Atelier.
- Existing test `tools/tests/r188607_tr_auction_raw_dispatch_acceptance.js` enforces this boundary.

**Research resources**
- `script/eventchannelrenewal/auction/eventchannelauction.data`: SelectIndex2 Atelier; GUI popup paths; JoinWaitTime5, BiddingTime10, BreakTime5. Blob `9b83d371e68576dd5a3ae503de37c10928998119`.
- `eventchannelauctionresult.data`: SelectIndex2 Atelier result popup resources. Blob `2ffae9a24164b94f9e777c7d245575acc72a5b7d`.
- These are presentation/timing config only, not live Auction state/deadline.

**Next exact action**
1. Run every result set in `database/diagnostics/G01_Atelier_TR_Auction_Data_Model_Discovery_ReadOnly.sql` in Navicat on active DB; provide output.
2. Continue native callback analysis for vtable +0x3340 to establish status/state/time semantics.
3. Join Client semantics to authoritative DB row/proc and time domain before writing ACK5.
4. In next Client run verify special raw2170 command4 capture then command5 ACK. Keep root/child GUI readiness and whole Event page issue separate.

No raw2170 mapping, no guessed ACK, no Client/GUI resource changes.

---

# G01 PROOF UPDATE — TypeID47 PartyType 148 passes the strict Client gate (2027-01-01)

- TypeID47 writer: `0x14016BDB6` writes `0x00960093` to owner+0x1EC. WORD lower bound=147 at +0x1EC; WORD upper bound=150 at +0x1EE. It also writes `0x22` at +0x1E8 and `0x182` at +0x1F4.
- Client gate at `0x140D3F574` reads manager+0x9788. It rejects PartyType <=147 (`jle` at 0x140D3F585) and >=150 (`jge` at 0x140D3F592). Valid values are exactly 148 or149.
- PartyUserInfo Client parser writes PartyType to the same manager+0x9788 field. Server diagnostic for the test ACK recorded PartyType=148/SubPartyType=0. Thus this PartyType passes; do not rework ACK/PartyType/opcode/PlayerCount/Schedule.
- Next gate is Root `loadGUI` at 0x140D3F5AC; inspect RAX and owner+0x30, then readiness helper 0x140D3FFF0. Child calls are SelectMode 0x140D4DEFA and Sylinder 0x1400C4730.
- Detailed report: `reports/R188607/G01_Atelier_TypeID47_Strict_PartyType_Window_Proven_2027-01-01.md`.

---

# CURRENT G01 FRONTIER — Atelier native GUI load validation gates (2027-01-01)

Latest static report: `reports/R188607/G01_Atelier_Native_GUI_Load_Pipeline_and_Format_Gates_2027-01-01.md`.

Research main HEAD at inspection: `b3d8e191e06aadc5932c1b74cd3066180571bceb`. Client SHA-256: `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`.

**Research Atelier resources**
- Parent blob `5282d6ebec169a4de6b76452642d3c81837b2216`, 16,238 bytes.
- SelectMode blob `c6bdd72e24dea33d10919ac6c2435a5c26891358`, 19,644 bytes, controls Join_1..10 / DisJoin_1..10.
- Sylinder blob `11a812345b23471a2e1f31dc38959a283b0ac932`, 1,845 bytes, controls TierImg / TierName / MyAtelierBtn.
- All 3 have TRGUIDescFile magic, version u32=6 at 0x34, root-name length at0x48, root name at0x4A, first control Dialog.

**Client native loader gates**
- Outer loader `CTRUserInterface::loadGUI`: 0x1413E1CA0, calls 0x1416EBC10 at 0x1413E1D27.
- Description parser at 0x1416EBE70 validates TRGUIDescFile and rejects internal version >6 (cmp/jg; message at 0x141F61310). The three Research files are exactly 6, so pass this upper-bound gate statically.
- Control/root validator at 0x1416EC020:
  - null description root -> diagnostic 0x2A, `CGUIDescriptionInfo::loadGUI: no controls.` at 0x141F612B0.
  - no valid root / zero or unsuitable root control / missing flag0x100 / Dialog class check mismatch (+0x48 !=2) -> diagnostic0x2B, `...: not a dialog.` at 0x141F612E0.
  - generic parser failure wrapper string at 0x141F61338; outer UI error string `CTRUserInterface::loadGUI failed! %s` at 0x141F1B0A8.
- TypeID47 hardcodes the dedicated Atelier Root path (VA 0x141CD99D8, reference 0x14016BD93), SelectMode path (VA 0x141CD9AB8, reference 0x14016C050), and Sylinder path (VA 0x141CD9908, reference 0x14016CF5A). Native loader calls remain root 0x140D3F5AC, SelectMode 0x140D4DEFA, Sylinder 0x1400C4730.
- Parent old 2024 Nightmare SubDlgRouteJ/N remains real data but is not proven causal for these direct TypeID47 child loads. Do not patch it without proof it is consumed.

**Next exact Client run**
1. Root call 0x140D3F5AC: capture RAX, owner+0x30, readiness helper 0x140D3FFF0.
2. SelectMode call 0x140D4DEFA: capture RAX and null branch at 0x140D4DF06..09.
3. Sylinder call 0x1400C4730: capture RAX and owner+0x248 result.
4. Capture parser messages: no controls / not a dialog / File version is Newer than loader.
5. Only after required dialogs load and are ready, click Join_1 and capture raw207.

Installed Client GUI package bytes are not yet in Library; Research blobs are not proof of installed file identity. Do not patch Client/GUI/PKG or Server/DB until these results are known.

---

# CURRENT G01 FRONTIER — Atelier Parent routes versus native GUI loader outcomes (2027-01-01)

Research main revision: `b3d8e191e06aadc5932c1b74cd3066180571bceb`. Client SHA-256: `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`.

**Exact Parent route evidence**
- Parent `gui3/2025_atelier/lobby/2025_atelier_lobby.gui`, blob `5282d6ebec169a4de6b76452642d3c81837b2216`, size 16,238 bytes.
- Sylinder route: `SubDlgRoute` key offset 1336, subkey N at 1347, path starts 1349 and points to `f:\\svn\\kr_trunk\\gui3\\2024_nightmare\\lobby\\2024_nightmare_lobby_sylinderdlg.gui` (trailing 0x03 marker).
- SelectMode route: key offset 1660, subkey J at 1671, path starts 1673 and points to `f:\\svn\\kr_trunk\\gui3\\2024_nightmare\\lobby\\2024_nightmare_selectmodedlg.gui` (trailing 0x03 marker).
- Dedicated Atelier children exist: SelectMode blob `c6bdd72e24dea33d10919ac6c2435a5c26891358`, controls Join_1..Join_10; Sylinder blob `11a812345b23471a2e1f31dc38959a283b0ac932`, controls TierImg/TierName/MyAtelierBtn.

**New native Client correlation**
- Root GUI call `0x140D3F5AC -> 0x1413E1CA0`; result owner+0x30; ready helper `0x140D3FFF0` tests bit1 of root+0x18.
- SelectMode direct GUI loader call `0x140D4DEFA -> 0x1413E1CA0`; return stored [r13+0x10] at 0x140D4DF02 and null-tested at 0x140D4DF06–0x140D4DF09.
- Sylinder direct GUI loader call `0x1400C4730 -> 0x1413E1CA0`; routine returns retained loader pointer.
- Thus Parent route mismatch is confirmed but is **not proven causal** for the TypeID47 child path; runtime call/return outcomes are still unknown.

**Do not patch the Parent yet**
- Public `arstacth/GUITool` source is incomplete; KnownKeys omits SubDlgRoute and its parser does not decode unknown-property values, while SaveGui reconstructs a new file.
- Public TRTools 0.1.0 (announcement 2026-12-20) claims a GUI/PKG editor with byte-identical unchanged saves, but we did not download or validate the binary.
- Complete Library pagination returned 413 items; no actual .gui or .pkg client resource was available. GameLauncher.zip is not the GUI pack.

**Next exact action**
1. In one fresh Client run, break at root loader call 0x140D3F5AC: capture RAX, owner+0x30 and ready result via 0x140D3FFF0.
2. Capture SelectMode loader call 0x140D4DEFA and its RAX/null branch.
3. Capture Sylinder loader call 0x1400C4730 and its return.
4. Only patch Parent route metadata if runtime evidence shows those metadata fields are consumed. Use a byte-preserving editor/PKG workflow with untouched backup.
5. After SelectMode is visible, verify Join_1..Join_10, click Join_1 and capture raw207. Keep RoomKind/MapInfo behind raw207.

Detailed report: `reports/R188607/G01_Atelier_Parent_Route_Binary_Offsets_and_GUI_Loader_Proof_Boundary_2027-01-01.md`.

---

# CURRENT G01 FRONTIER — TypeID47 PartyType must be populated by Lobby bootstrap after LOGIN_OK (2027-01-01)

Client SHA-256: `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`.

**Confirmed login/bootstrap chain**
1. Client raw2 LOGIN_OK parser `0x1407902C0` writes UInt16 to manager+0x9788 (PartyType) at `0x140790660–0x140790670`.
2. Current Server `LoginUserInfo.cs` deliberately writes zero in this slot. After login Client PartyType is therefore 0. This is intentional; do not fill it with Account.PartyType or reuse HackAlarm guard bytes.
3. Outer Client scene-entry function `0x1415D9890` sends PartyUserInfo Request raw957 at `0x1415DA0C8`, before CTRLobbyUI is initialized via `0x14123B720` at `0x1415DA10E`.
4. Server's R188607 raw957 handler resolves active EventType membership and sends PartyUserInfo ACK status=0. Existing server trace reports the intended PartyType148/SubPartyType0 in the observed session.
5. Client raw327 ACK parser `0x14079CC00` reads status; on zero it writes PartyType to manager+0x9788 at `0x14079CC5D` and SubPartyType to +0x978A at `0x14079CC72`, before nested event rows.
6. Only after PartyType is in [148,149] does TypeID47 root loader `0x140D3F510` load the Atelier root. It sends another raw957 at `0x140D3F737` only after successful root load, so that call is a refresh, not first-open initialization.

**Remaining decisive runtime boundary**
- Static Client trace proves the pre-Lobby raw957 sender and the later raw327 writer. It does not prove the raw327 ACK is received/parsed before the user clicks EventChannelBtn in the actual session.
- Correlate in one fresh session: break at sender `0x1415DA0C8`; Client raw327 parser `0x14079CC00` after `0x14079CC5D`; then Event Channel builder `0x14123F886`; finally TypeID47 PartyType gate `0x140D3F574`.
- If PartyType is 148 at parser but zero at root gate, find intervening writer/reset. If root gate sees 148/149, move on to loadGUI return, root+0x30, and readiness bit. Do not edit LOGIN_OK guard bytes, PartyType DB, Schedule, PlayerCount or ACKs without runtime proof.
- PartyUserInfo nested collection parsing remains separate. Header PartyType is stored before row list parsing, so a later nested-list parser error does not roll back the PartyType write. Keep row grammar separate from root gate.
- Distinguish the separate EventChannelRenewal raw957 caller `0x1401C6690` and TypeID47 post-load refresh `0x140D3F737` from the pre-Lobby bootstrap call.

Detailed report: `reports/R188607/G01_Atelier_TypeID47_PartyType_Login_and_Lobby_Bootstrap_2027-01-01.md`.

---

## Addendum — TypeID47 settings condition is proven (2027-01-01)

The TypeID47 predicate is now decoded, not inferred: `0x141058C50` takes TypeID47 to `0x141059022`, reads key `useCompetitionEvent` (literal VA `0x141CD8B38`) from the Client settings tree `manager+0x93C8`, and checks numeric value `34` (`0x22`) at `0x141059287–0x14105928A`. Existing runtime evidence says `useCompetitionEvent=34`, so this gate is already satisfied for that tested configuration. This is a pre-factory gate only; it does not prove the Atelier root page or its dynamic data loaded.

Keep the other open edge unchanged: `owner+0x2D00` is copied to builder+0x18 at `0x14123CA78`, but exact identity to global `0x142B40AD0` remains unproven. Runtime breakpoint `0x14123CA78` is still the direct discriminator.

---

# CURRENT G01 FRONTIER — EventChannelListInfo to TypeID47 builder handoff (2027-01-01)

**New proven link:** Lobby UI owner `+0x2D00` is copied into generic channel builder `+0x18` at Client VA `0x14123CA78`. The builder at `0x1410620D0` then iterates 0x28-byte records, resolving control name at +0x08 and TypeID at +0x00. The TypeID47 record branch creates the TypeID47 control. Do not infer global pointer identity from matching layouts.

Client SHA-256: `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`. Research main revision: `b3d8e191e06aadc5932c1b74cd3066180571bceb`.

**Confirmed chain so far**
1. Resource row: `script/EventChannelListInfo.txt` includes `2025Atelier,45,47`.
2. Startup parser: `0x14123BB47 → 0x141058AB0 → 0x141057C20`; returned object stored at global `0x142B40AD0` by `0x14123BB4D`. Parser vector begins at object+0x40, uses 0x28-byte records, TypeID at row+0 and name string at row+8; tree at +0x58.
3. UI source handoff: `0x14123CA65` loads `[owner+0x2D00]`; `0x14123CA6C` loads `[owner+0x2C80]`; `0x14123CA78` stores source to `[builder+0x18]`.
4. Builder: `0x1410620D0` reads source+0x40/+0x48 and walks 0x28-byte rows; resolves name, tests TypeID and calls `0x141059330`. TypeID47 maps to `0x14105ACA0` / ctor `0x14016BB50`, followed by virtual slot+0x08 call at `0x1410623AE`.
5. Cleanup `0x14123BC10` treats owner+0x2D00 as a 0x70-byte vector/tree object, tears down vector+0x40 and tree+0x58, then nulls field at `0x14123BD70`.

**Important correction / open edge**
- Direct global xrefs to `0x142B40AD0` in the complete binary are startup store `0x14123BB4D`, callback dispatch at `0x141622198` (subobject+0x30, vtable+0x168), and callback dispatch at `0x141636AD7` (subobject+0x30, vtable+0xD8). These last two are not the generic UI builder.
- Full disassembly found no non-null direct QWORD store to owner+0x2D00; the one direct store is cleanup nulling at `0x14123BD70`. A bulk/indirect/helper write is still possible.
- **Do not claim** `owner+0x2D00 == [0x142B40AD0]` or that the global parser pointer is passed directly to the builder. Matching object layout is evidence of compatible shape only, not identity.

**Next exact discriminator**
- Set a Client breakpoint at `0x14123CA78`. Compare RCX (owner+0x2D00), RAX (builder), and `[0x142B40AD0]`.
- At builder entry `0x1410620D0), verify `[RCX+0x18]` is the same source pointer and inspect its vector+0x40/+0x48.
- At `0x1410621B0`, confirm whether the row is TypeID47 with control string `2025Atelier`. Then follow the TypeID47 factory/callback.
- Alternative static target is to find the non-null population/copy writer for owner+0x2D00. The direct-reference scan has not found it; a runtime pointer comparison is currently more decisive.

Detailed report: `reports/R188607/G01_Atelier_EventChannelListInfo_to_TypeID47_Builder_Dataflow_2027-01-01.md`.

No Server/DB/Client-resource/opcode change is authorized by this result. Existing runtime gates remain: no raw207 Join request yet; seven Atelier `tblMapInfo` rows remain missing, so do not Ready/start/GoalIn. Do not rework PartyType, PlayerCount, Schedule, or raw2117.

---

# CURRENT G01 FRONTIER — TypeID47 explicitly loads Atelier root and dedicated children (2027-01-01)

**Supersedes the prior assumption that the stale parent SubDlgRouteJ/N strings are the likely active child paths.** R188607 TypeID47 code has explicit native GUI load calls for the Atelier root, SelectMode and Sylinder. The stale 2024 Nightmare paths in Research remain a static inconsistency, but are not yet proven to control the traced TypeID47 path.

Client artifact verified: `trgame_unpacked(1).exe`, size 50,590,720, SHA-256 `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`. Research main revision `b3d8e191e06aadc5932c1b74cd3066180571bceb`.

**Root path/load:**
- `0x14016BB50` stores `gui3/2025_Atelier/Lobby/2025_Atelier_Lobby.gui` (VA `0x141CD99D8`) at object `+0x1C8`; it sets PartyType bounds 147 and 150 at `+0x1EC/+0x1EE`.
- `0x14016CCC0` enters `0x140D3F510`.
- `0x140D3F510` reads the current Client setting word at manager `+0x9788`; strict interval 147 < value < 150 must pass (PartyType 148/149). It passes the stored root path to `0x1413E1CA0` (`CTRUserInterface::loadGUI`) and saves the returned root pointer at `+0x30`. Null result exits the UI-control binding path.
- Client loader diagnostics include `CTRUserInterface::loadGUI failed! %s`, `no controls.`, and `not a dialog.`. Their existence is static; no live log message was provided.

**Direct child loads:**
- SelectMode: `0x14016BEB0` passes `gui3/2025_Atelier/Lobby/2025_Atelier_SelectModeDlg.gui` (VA `0x141CD9AB8`), `Atelier_roominfo.txt`, and `Atelier_mapDropList.data` into controller ctor `0x140D4DA10`, stored at Type47 owner `+0x60`. Controller method `0x140D4DE80` calls `0x1413E1CA0` with its own `+0x18` path; root binder finds control `SelectMode` and invokes the controller at vtable `+0x80`.
- Sylinder: initializer `0x14016CF45–0x14016CF8C` builds `gui3/2025_Atelier/Lobby/2025_Atelier_Lobby_SylinderDlg.gui` (VA `0x141CD9908`) and passes it to `0x1400C46F0`; that routine also calls `0x1413E1CA0`. Its returned UI pointer is stored at Type47 owner `+0x248`; the root binder looks up control `Sylinder` and attaches the child behavior.

**Reassessment:** Research parent resource `gui3/2025_atelier/lobby/2025_atelier_lobby.gui` still embeds 2024 Nightmare paths for SubDlgRouteJ/N, but the Client has independent direct Atelier child paths. The generic framework may still consult the embedded fields in parallel; that edge is not proven. Do not edit/repack the parent GUI on the basis of those stale strings alone.

**Package boundary:** exact EXE is present and hash-verified. Library `GameLauncher.zip` was inspected: it is a Launcher VS project/source plus demo video, with no `gui3` resources or Client resource pack. Installed package identity remains unavailable.

**Runtime status unchanged:** user diagnostics already show `useCompetitionEvent=34` ClientVisible, PartyType148/EventType34, Schedule RoomKinds392–400/402 and PlayerCount Min1/Max8 for all ten. No raw207 in the 64-event capture. Seven Atelier `tblMapInfo` rows remain missing; do not Ready/start/GoalIn.

**Next exact discriminator:** get Client-side loader outcome during a fresh login + TypeID47 selection for root, SelectMode and Sylinder separately. Search/capture the exact diagnostics above. Establish installed GUI package identity. Only if a specific direct load fails should its installed path/resource bytes be corrected. After SelectMode is visible, capture one Join_1 raw207. No Server/DB change is supported yet.

Detailed report: `reports/R188607/G01_Atelier_TypeID47_Root_GUI_Load_and_Direct_Child_Controllers_2027-01-01.md`.

---

# CURRENT G01 FRONTIER — Atelier Lobby root and generic Event chooser are separate (2027-01-01)

**Important correction for the current symptom:** the user's Lobby Event page is genuinely the 2025 Atelier Lobby root after TypeID47 selection. Do not conflate that root with the generic Event Channel chooser that opens first.

1. `EventChannelBtn` → generic `LobbyChannelDlgEvent.gui`.
2. Selector contains two serialized active `2025Atelier` ImageButton records and catalogue row `2025Atelier,45,47`.
3. TypeID47 / `CTRWinterChannel2025Dlg` initializes the Atelier root using `0x14016BEB0` → helper `0x140D47BD0`, with explicit Atelier roominfo load. The EXE path literal is `gui3/2025_Atelier/Lobby/2025_Atelier_Lobby.gui` at `0x141CD99E0`.
4. Only *inside* that root, the `SelectMode` and `Sylinder` subdialog routes are hard-wired in the Research parent blob to 2024 Nightmare files, although dedicated Atelier children exist.

Research revision: `b3d8e191e06aadc5932c1b74cd3066180571bceb`. Synthesis report: `reports/R188607/G01_Atelier_Lobby_Event_Layered_Route_Clarification_2027-01-01.md`.

**Proof boundary:** static Client/resource paths confirmed; installed asset identity and live GUI load outcome not confirmed. A child-route mismatch does not prove the Atelier root itself is blank. EventChannelRenewal is a separate older 2022/2023 UI family. Current diagnostics already prove `useCompetitionEvent=34` ClientVisible, PartyType148/EventType34, Schedule data and all ten PlayerCount rows. No raw207 in the 64-event capture. Do not repeat PlayerCount work; do not diagnose QuickJoin before raw207; do not start/Ready/GoalIn while seven MapInfo rows are absent.

**Next exact trace:** continue TypeID47 root loader from `0x14016BEB0` / `0x140D47BD0`, then the generic `SubDlgRouteJ/N` loader and unresolved TypeID47 `+0x78` writer. Identify the installed resource package before any Client pack patch/repack. Once the correct SelectMode child is visible, capture one Join_1 raw207.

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

# CURRENT G01 FRONTIER — 2026-12-31 (16:00 test separated: ScheduleInfo vs QuickJoin/RoomKind creation)

- User tested the server's closed-hour time placeholder at 15:59, confirmed ScheduleInfo returned to the hour label at 16:00, but Atelier map did not open. This is expected from the separate protocol paths; raw381 ScheduleInfo is a display/timestamp update, not a map-open command.
- Exact R188607 SelectMode class: RTTI .?AVCTREventChannelSelectModeDlg@@; vtable VA 0x141E8A360; vtable slot +0x28 points to 0x140D4F630. That method queries PlayerCount MaxUser via 0x140D530A0 and calls QuickJoin builder 0x140739F50.
- Client QuickJoin builder serializes outer logical word 0x00CF (mapped to raw207), then RoomKind DWORD, three bytes, MapNum DWORD and MaxUser DWORD. Server GameRoomHandle.Handle_RandomEnterRoom parses RoomKind, three bytes, MapNum and trailing DWORD. The trailing MaxUser is read but not used in this handler.
- This is raw207 QuickJoin, not raw220 Competition PartyJoin. Do not route Join_1..Join_10 through PartyJoin.
- RoomHolder loads RoomKindInfos only from usp_getRoomKindID, and PlayerCount only from enabled EssenCompetitionEvent_PlayerCount rows. The user's prior DB snapshot has no RoomKindInfo or PlayerCount rows for 392–400/402.
- For no-existing-room QuickJoin, TryCreateRoomForQuickJoin immediately fails if RoomKindInfos.TryGetValue(roomkindid) fails, logs Invalid RoomKind ID, and returns error. This is a confirmed Server-side room creation blocker if the button sends raw207. It does not prove why a button itself would be hidden.
- Existing rows 381–386 have GameMode54/Channel61/PlayMode3, but those values are comparison evidence, not proven 392–402 metadata. Do not seed/copy without a reversible test and valid proof boundary.
- PlayerCount missing makes Client MaxUser getter return 0; because SelectMode handler still calls the raw207 builder and Server ignores the trailing MaxUser here, this is not yet a proven display blocker.
- raw2117 Schedule row receiver and raw381 ScheduleInfo are separate from Join QuickJoin. atelier_roominfo.txt maps Join_1..10 to RoomKind/Map; it has no hourly opening schedule.
- Detailed report: reports/R188607/G01_Atelier_QuickJoin_and_RoomKind_Server_Blocker_2026-12-31.md, commit 6f9a896d0a66e02ff0bd50f7e49cdd08bedadfa6.
- Next: test one visible Join button and correlate raw207 request on the same session with Invalid RoomKind ID or Creating quick-join room log. If no raw207 arrives, stay on Client control visibility/binding; if raw207 arrives, resolve exact RoomKind/GameMode/Channel/PlayMode and PlayerCount DB contract without guessing.
- G01 only.

# CURRENT G01 FRONTIER — 2026-12-31 (Type47 nested GUI resource mismatch found)

- User retested the ID-first raw2117 build and reports Atelier stage buttons remain absent. The actual post-ID-first payload hex still has not been captured from the rebuilt/restarted process; the older 93-byte TX length cannot prove order.
- Exact R188607 binary SHA256 remains 9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4.
- **New confirmed resource mismatch:** Research blob `gui3/2025_atelier/lobby/2025_atelier_lobby.gui` (5282d6ebec169a4de6b76452642d3c81837b2216) has `SubDlgRouteJ SelectMode` pointing to `gui3/2024_nightmare/lobby/2024_nightmare_selectmodedlg.gui`, and `SubDlgRouteN Sylinder` pointing to `gui3/2024_nightmare/lobby/2024_nightmare_lobby_sylinderdlg.gui`.
- Correct Atelier children exist in same Research main: SelectMode (blob c6bdd72e24dea33d10919ac6c2435a5c26891358) has Join_1…Join_10, DisJoin_1…10, InfoBtn1…10, MapImg1…10 and WinLose_Dlg1Copy; Sylinder (blob 11a812345b23471a2e1f31dc38959a283b0ac932) has MyAtelierBtn/TierName/TierImg. Wrong Nightmare SelectMode internal name is `2021_EmotionIsland_SelectModeDlg`, has only Join_1…9; wrong Sylinder internal name `2023_Blossom_Lobby_SylinderDlg` lacks MyAtelierBtn.
- Native Type47 init method 0x14016BEB0 uses RDATA root prefix `gui3/2025_Atelier/Lobby/2025_Atelier` at 0x141CD99B0 (xref callsite 0x14016BF53) and loads Atelier_roominfo at 0x141CD9AF0 (callsite 0x14016C021). EXE contains full paths for 2025 Atelier Lobby, SelectMode and Sylinder, but focused disassembly found no direct code xref to the full SelectMode/Sylinder strings; do not treat presence as proof they are loaded.
- Raw2117 callback Type47 vtable slot +0xC0 at 0x141CDA0D0 -> thunk 0x140D412A0; thunk reads [this+0x78], returns if null, else jumps 0x14020C0F0. Consumer resolves dynamic Win/Lose/Alarm/Mission/RewardBtndis/ObjectView controls through a GUI object behind nested +0x10. This ties stage Schedule update to a child/helper UI object, but concrete +0x78 writer/type remains unresolved.
- Detailed report: `reports/R188607/G01_Atelier_SelectMode_Resource_Route_Mismatch_2026-12-31.md`, commit 4a824f344302bf7196aed0361ac01e0cb8d6e41f.
- **Next:** trace Type47 parent GUI loading and generic `SubDlgRouteJ/N` instantiation; find setter for Type47 +0x78. If route loader consumes embedded paths literally, prepare a separate reversible resource correction to the two 2025 Atelier child files. Do not edit DB, RoomKinds, PartyType, row id or dates.
- In parallel keep the runtime raw2117 `logicalPayloadHex` test as a server-side discriminator. No Release build / native Node / Actions / post instrumentation client test claimed.
- G01 only.

# CURRENT G01 FRONTIER — 2026-12-31 (TypeID47 useCompetitionEvent raw193 gate)

- User confirms the ten Atelier stages remain hidden after the ID-first Schedule serializer change.
- New decisive Client gate: TypeID47 predicate `0x141058C50) finds `useCompetitionEvent` in CNetClientManager+0x93C8, calls CRT `atoi`, and requires 34 at `0x141059287`. If false, descriptor loader `0x1410620D0` skips TypeID47 before factory `0x141059330`.
- Server source has an R188607 memory-only Client-visible fallback `useCompetitionEvent=34`, but only when no explicit DB row exists. Any explicit row suppresses fallback. Existing `fdOnlyServerSetting=1` means raw193 omits the key; Client-visible wrong value also fails the gate. A Client-visible value parsing to 34 should pass this gate.
- The previous `activeEventType=34` Server log does NOT prove Client visibility; it is read from the same in-memory setting list and may come from the memory-only fallback or an explicit row.
- Existing login diagnostic `TraceR188607Type47ServerSetting` logs effective state/source/value/fdOnlyServerSetting/client setting count/logical1200→raw193/packet bytes before cached packet send. No supplied user log contains this marker yet.
- Added read-only SQL `database/diagnostics/G01_Type47_useCompetitionEvent_ClientVisibility_ReadOnly.sql`.
- Added `tools/tests/r188607_type47_use_competition_event_setting_acceptance.js` and workflow step. V8 harness against GitHub-readback sources: PASS 19/19. Not native Node/Actions/C# build/live test.
- Detailed report: `reports/R188607/G01_TypeID47_useCompetitionEvent_raw193_gate_2026-12-31.md`.
- **Next:** collect one current login line `TraceR188607Type47ServerSetting ...`. If ServerOnly/wrong value, review the SQL result; do not mutate yet. If ClientVisible and value=34, verify raw193 reaches Client and +0x93D0 map-complete is set before the selector descriptor loader; then investigate selector-root resource/descriptor gates.
- The raw2117 `logicalPayloadHex` trace remains committed as secondary evidence. The raw2117 +0x30/C0 callback is separate schedule/reward-status flow, not proven to create Join_1..Join_10.
- Stage controls `Join_1`...`Join_10` in `2025_atelier_selectmodedlg.gui` use QuickJoin raw207. Keep that UI route distinct from PartyJoin raw220 and raw2117 Schedule.
- Do not change RoomKinds, PartyType, Schedule row ID, DB or Client resources by guess. G01 only.

# AI Continuity — R188607

## CURRENT G01 FRONTIER — 2026-12-31 (Raw2117 ID-first correction; listener attachment unresolved)

- Latest runtime 12:27:35 on connection 3d951507-000001 proves raw957 PartyUserInfo → PartyType148/SubPartyType0 → EventType34 ServerSetting row id1 with all ten RoomKinds392,393,394,395,396,397,398,399,400,402 → Schedule ACK TX submitted logical2125/raw2117/map=true/payloadBytes93/frameBytes103.
- Exact R188607 Client binary SHA256 9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4; parser 0x1407B3180 reads Int32 rowId BEFORE three strings. It stores the strings at in-memory offsets +0/+0x20/+0x40 and buffered ID at +0x60 (stride0x68). Previous strings-first report conclusion was wrong; superseded by G01 Schedule report §14.
- Actual wire order: Int32 rowCount; each row Int32 rowId, UInt16-length Start, UInt16-length End, UInt16-length RoomKinds.
- Server serializer corrected to shared ID-first order for every profile. useR188607WireLayout gates only the R188607/EventType34 Atelier RoomKinds append and diagnostics. Ten IDs and override precedence unchanged.
- Raw2117 parser callback chain: CNetClientManager+0x6618 vtable slot +0x2F18 at 0x1407B3315 → wrapper 0x141636910 → CTRLobbyUI+0x2D00 parser/list object → attached listener field +0x30 → listener virtual +0xC0 if non-null. This proves the bridge but not the final listener target or visible stage rendering.
- Parser/list +0x30 lifecycle: constructor 0x141058AB0 writes null at 0x141058B64; CTRLobbyUI cleanup 0x14123BC10 clears it at 0x14123BCFF. Bounded scan of 212 root-getter callsites did not identify a confirmed non-null writer. Candidate store 0x1415DEDF3 was a false positive because its base came from CTRLobbyUI+0x2D38 rather than +0x2D00. This does not prove the listener is always null; indirect/helper/alias paths remain open. Report §15 and EventChannelListInfo report §13.
- Current source-readback assertions 9/9 for ID-first order, shared layout, Atelier-only append, override precedence, response sequence and TX trace. Not Node execution, Release build, Actions or post-correction live test.
- Next: build AgentServer Release; restart and load EventChannel. If stages remain absent, identify +0x30 listener attachment/registration then listener vtable +0xC0 body. Do not change RoomKinds, PartyType, schedule row id, DB or Client resources by guess.
- G01 only.

> Compact resume pointer. Read this file first; load only the active workstream's report. GitHub is the project memory/archive.

## Project identity
- Repo: `Vaelith7K/Talesrunner-Thailand-Server-Emulator-2026-R187237`
- Branch: `work/r187237-room-inner-opcode-compat`
- Active target/profile: **R188607**. Repo/branch R187237 naming is historical; do not switch.
- GitHub-first. Do not ask user to clone or use Cline/Qoder.
- One selected profile/server instance at a time; support multiple profiles in server architecture with isolated per-profile handlers/mappings. Do not add profile-specific ports without evidence.
- Work in large coherent batches; report only milestones/blockers. Never claim tests/build/runtime/live-client validation unless observed.

## CURRENT G01 FRONTIER — 2026-12-31 (Atelier DB gaps; control maps compared)

- User's MapInfo control query returned Summer rows5308,5309,5310,5311,80201,80202, but none for Atelier5314,5315,80301,80302,5316,5317,5318. See parameter report for exact fields.
- Control Server MapInfo rows vary: PlayMode1/2/3 and fdRuleType1/64/45568. Do not copy a common MapInfo row to Atelier.
- Summer2025 Client fdRoomMode318–323 while DB Server GameMode=54 for RoomKinds381–386; fdRoomMode is not Server GameMode.
- MapOption fdNum is not RoomKindID: resource fdNum392→Map5313 and fdNum393→Map98035, while Atelier RoomKind392/393→Map5314/5315. Summer Map5308 MapOption Min/Max=8/8 but Server RoomKind381 PlayerCount=4/8. Do not copy MapOption GameMode/Min/Max to Server fields.
- Client gamemoderule.data lists 80301/80302→RuleNum117 and5317→RuleNum118, but this is not mapped to Server MapInfo fdRuleType/fdMapRuleType.
- Immediate empty-room creation blocker remains missing essenroomkindid rows for RoomKinds392–400/402; AgentServer cannot load RoomKindInfo. Enabled PlayerCount rows are also absent and control eligibility/capacity/start limits. Missing MapInfo is a later gameplay risk because goal-time code dereferences the lookup result without checking success.
- New next action: run `database/diagnostics/G01_Atelier_MapOption_RoomKind_Routine_FK_ReadOnly.sql` to inspect routine references, FK links, triggers and DDL. Only use MapOption as RoomKind/PlayerCount evidence if a direct relation is returned.
- Parameter report: `reports/R188607/G01_Atelier_MapInfo_MapOption_Parameters_2026-12-31.md`; source/runtime report: `reports/R188607/G01_Atelier_MapInfo_Runtime_Gap_2026-12-31.md`.
- Keep empty-room creation fail-closed. No migration, production C# change, Release build, or full Client test has been verified.

## Resume now: Lobby Event Type 47 — 2025 Atelier (P0; corrected 2026-12-21)

## AUTHORITATIVE G01 SERVER-FIRST CHECKPOINT — 2026-12-30

**Direction correction:** Stop Client reverse work on raw220 TypeSelect/TeamSelect callbacks. That queue is paused; do not spend the next session on vtables, disassembly, callback ownership or new addresses. G01 progress now means Server/DB behavior that can be built and exercised with the R188607 Client.

### Completed Server changes
- `GameRoomHandle.cs`: R188607 Atelier RoomKinds 392–400 and 402 now retain the exact resource MapNum filter when searching existing rooms even when RoomKindInfo has not loaded. Other profiles remain on the original behavior. Team parity filtering still requires actual Channel metadata.
- Empty-room creation still fails closed without DB RoomKindInfo and enabled PlayerCount rows. Do not guess GameMode/Channel/PlayMode/min/max.
- raw1150 ItemPoint now has an R188607-only transaction path: validates exact request body and the four resource ItemNums/point values; locks active event settings, exactly one EventType34 PartyType148 membership and the ordinary inventory row; debits exactly one item; preserves existing delete-helper attribute/Collection cleanup; calls the existing personal AddPoint procedure on the same caller-owned MySqlTransaction; verifies both personal counter deltas; commits; and only then queues raw-wire 1303 status4.
- raw1739 and raw1224 remain capture-only. No team aggregate, PartyType149 or SubParty behavior was added.

### DB compatibility seed proposed, not executed
- New SQL: `database/migrations/R188607_Atelier_EventType34_PersonalParty148_Seed.sql`.
- It inserts one EventType34/PartyType148 Essen definition and one matching GameData candidate; fdGroup=0 personal mode, fdRewardGroupID=0 (no fabricated join rewards), member-count EXP limit=0.
- No PartyType149, SubParty, reward group, team aggregate or RoomKind data is seeded.
- The read-only PartyJoin seed diagnostic and the insert-only seed both check the independent EssenCompetitionEvent_JoinRatioReward cursor used by AfterProcess. EventType34 + PartyTypes148/149 must return zero rows before COMMIT; main fdRewardGroupID=0 alone does not close this reward path.
- UserCompetitionEventPartyInfo has no fdEventType column, so the read-only diagnostic and seed also require zero pre-existing PartyType148 memberships; otherwise a prior membership could be retroactively classified as EventType34.
- The seed leaves the transaction open for review; operator must inspect all postflight rows, confirm the ratio-reward result is empty, and COMMIT only if values are exact. Otherwise ROLLBACK. Guarded rollback file is adjacent.
- User's current DB still lacks EventType34 definitions/membership, so raw1150 must fail closed without consuming ItemNum132400 until this seed is reviewed/applied and PartyJoin creates the membership.

### Verification boundary
- Initial implementation baseline source-text sweep: 27/27 assertions passed before the final seed-safety follow-up.
- Latest GitHub readback verification after the seed-safety follow-up: 15/15 path/source checks passed, including the transaction, ACK order, RoomKind mappings, reward-cursor preflight, and historical Party148 membership guard.
- Committed Node acceptance script: `tools/tests/r188607_atelier_server_adapter_acceptance.js`; it was extended for both new DB stop conditions but local Node script execution was not performed.
- No Release build, DB DML, AgentServer startup, raw capture or live Client test has been run. Do not call the feature client-verified.

### Next tasks (in this order)
1. Run the read-only seed diagnostic first. Proceed to the insert-only 34/148 seed only if the existing PartyType148 membership count is zero and EventType34/PartyTypes148/149 JoinRatioReward results are empty. Return all seed preflight/postflight rows before COMMIT.
2. Verify generic PartyJoin creates exactly one PartyType148 membership with SubPartyType 0; verify PartyUserInfo returns EventType34 and points=0.
3. Test raw1150 using the already-owned ItemNum132400: inventory count -1, fdPoint +10000, fdAccPoint +10000, and raw1303 status4 queued only after commit.
4. Obtain actual RoomKind392–402 and PlayerCount392–402 rows before enabling empty-room creation.
5. Perform the consolidated Release build and controlled Client validation.

Focused implementation report: `reports/R188607/G01_Atelier_Server_ItemPoint_Transaction_and_RoomKind_Implementation_2026-12-30.md`.


### Current G01 RoomKind / PartyJoin frontier (2026-12-30)

### Current G01 Client Join wire frontier (2026-12-30 correction)

- Exact R188607 executable SHA-256: `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`. Focused trace: `reports/R188607/G01_Atelier_Client_Join_Action_QuickJoin207_Trace_2026-12-30.md`.
- Numbered `Join_1`…`Join_10` resolve selected Atelier resource row then emit raw207 through builder `0x140739F50`; raw207 body order is RoomKindID LE32, three bytes, MapNum LE32, trailing DWORD. Server QuickJoin parser reads the same positions. The three bytes and trailing DWORD remain only partially understood.
- `RandomJoin_` is also raw207. `TeamJoin_` and `GroupJoin_` are separate callback/state paths with no direct raw207 builder call in those branches. No raw220 sender/body has been mapped to these actions.
- **Withdrawn finding:** VA `0x140D51AA2` is `RandomJoin_{}`, not SelectJoin. No literal SelectJoin was found by bounded ASCII/UTF-16 scan of this image. Any older continuity/notes referring to SelectJoin at that address are superseded.
- The generic type mapper returns internal code 0xDC for kind12, but its direct callers serialize outer opcodes 0x0409/0x0536/0x00E7/0x01AB. It is not the raw220 sender. Do not use as PartyJoin evidence.
- Protocol dumps are login/prelogin only; no raw207 or raw220 records. Pcap was ACK-only. Next: continue trace only through GroupJoin_/TeamJoin_ callback consumers if their call path remains within Atelier, and separately trace the generic kind12→220 callers to find/deny a real G01 PartyJoin linkage. Preserve DB and score boundaries.


- Additional cross-check: binary `2025_Atelier_SelectModeDlg` (Research blob `c6bdd72e24dea33d10919ac6c2435a5c26891358`) contains ImageButton names Join_1..Join_10, plus DisJoin/InfoBtn controls and a global JoinBtn. This confirms the Join_10 dialog control, but no callback or raw opcode can be inferred from strings. See the exact parameter report.

- Resource crosswalk: `reports/R188607/G01_Atelier_RoomKind_Resource_Parameters_2026-12-30.md`. Atelier Join_1..10 map to RoomKind 392–400 and 402; TeamMode=0; maps are recorded there. GameRoomUI TeamIndex1=148 and SingleTeamCountRoomKind lists 392–400 but not 402. Do not merge these two resource lists.
- User SQL returned no `essenroomkindid` or `essencompetitionevent_playercount` rows for 392–402. Server RoomHolder loads RoomKind metadata through `usp_getRoomKindID` and enabled capacity from EssenCompetitionEvent_PlayerCount. Without RoomKindInfo, empty-room QuickJoin auto-create cannot proceed; when metadata is absent an existing-room search also cannot apply the requested MapNum filter. Actual Channel/GameMode/PlayMode/caps remain unknown. Run `database/diagnostics/G01_Atelier_RoomKind_Data_Contract_ReadOnly.sql` before any seed.
- raw207 routes to GameRoomHandle.Handle_RandomEnterRoom; raw220 routes to CompetitionEventHandle.Handle_PartyJoin. RandomJoin is quick room entry, not membership. SelectJoin's Client wire builder/body is still unresolved. Existing raw220 handler does not parse reader fields; it calls generic PartyJoin SP with active EventType34, which is missing its required definitions.
- Personal score only. Do not copy Channel46/47 parity balancing into Atelier, or add PartyType149, Team A/B, subparties, rewards or guessed room caps. No production C#/DB changes, build or live test in this checkpoint.
- Latest focused report: `reports/R188607/G01_Atelier_EventType34_PartyJoin_RoomKind_Followup.md` §§15–16; exact configurable values are in the separate parameter report above.


- Active task: open the R188607 Lobby Event / 2025 Atelier Event Channel (catalogue row `2025Atelier,45,47`). Do not resume Type155 as the active task.
- **Important control separation:** `GoToPark_169` is a separate Park-related Lobby button, not the Event Channel button. The previous attribution of GoToPark_169 to Type 47 was wrong and is withdrawn. Park requests raw 296 / 545 are unrelated to the Event Channel bootstrap.
- Continue from `reports/R188607/R188607_Lobby_Event_Control_Separation_Type47.md` and `reports/R188607/R188607_Lobby_Event_Foundation_Audit.md`.
- Keep `EventChannelBtn`, `GoToPark_169`, generic `LobbyBtn`, `Popup_PierootPartyBtn`, and EventChannelRenewal's seven request/ACK pairs as distinct paths. Do not connect them without a proven callback/data-flow edge.
- **Native handler/loader route is statically confirmed; visible click and row handoff are not proven:** the exact-name `CTRLobbyUI::onButtonClick` branch activates `LobbyChannelDlgEvent.gui` and calls the custom-descriptor loader. Correction from Research `main` revision `b3d8e191e06aadc5932c1b74cd3066180571bceb`: the selector GUI now exists in the Research tree and contains two active `2025Atelier` ImageButton descriptors; `eventchannellistinfo.txt` contains `2025Atelier,45,47`. The older missing-resource finding was from revision `9be91d...` and is superseded. The visible callback registration, active duplicate/hit-tested descriptor and selected-row callback to TypeID47 remain unproven. Research `gui/framebase/main_frame.gui` is present but does not serialize `SubLobbyFrame`/`EventChannelBtn`, so the installed resource/runtime tree still needs capture; do not infer null. The CTRLobbyUI+0xDD0 route belongs to PC Room, not EventChannelBtn. **Conditional failure trace:** if the child GUI resolver returns null, the loader can return before factory iteration; this is conditional, not proof of a live failure. Frontier §§24–25 / §37. Detailed current evidence: `R188607_Lobby_Channel_Selector_Descriptor_Crosscheck.md`. GoToPark_169, LobbyBtn, Popup_PierootPartyBtn and EventChannelRenewal remain separate.
- Type47 gate: activation `0x14016CCC0` calls actual PartyType comparator `0x140D3F510`, which compares manager `+0x9788` against lower/upper bounds 147/150 from packed DWORD `0x00960093` at `0x14016BDB6`; only 148/149 pass. Follow-on virtual `+0x18` target `0x140D3FFF0` is a separate flag check, not the PartyType comparator. Resource `eventchannelgameroomui.data` entry 8 has `TeamIndex1=148`.
- Client LOGIN_OK parser `0x1407902C0` reads UInt16 into `CNetClientManager+0x9788` at `0x140790660`. Current Server LoginUserInfo supplies zero at this location after the variable-length CoupleInfo.MateName field; it does not send Account.PartyType there. RequestLogin initializes Account.PartyType from `usp_login.partyType`, and only a positive latest persisted `UserCompetitionEventPartyInfo.fdPartyType` overrides it. Successful PartyUserInfo parser `0x14079CC00` and PartyJoin ACK parser `0x14079D460` can write PartyType to +0x9788 and SubPartyType to +0x978A. R188607-only send diagnostics now identify Login_PartyUserInfo_ACK, PartyJoin_ACK, PartyJoin_PartyUserInfo_ACK, already-joined PartyUserInfo, and explicit PartyUserInfo response paths. Correlate these with raw2170 command4 for the same session; do not force 148/149 or patch LOGIN_OK.
- The Type47 top-level activation method sends an automatic request pair after the Client gate passes: ItemCollection raw2169 / inner2 / theme23 / flag0, then TR Auction raw2170 / nested command4 GetAuctionInfo / no args. Child routes: MissionBtn/LotteryBtn → PointGathering raw2184/cmd0/arg0; AuctionResultBtn → TR Auction raw2170/cmd6; ArtDrawingBtn conditionally calls the same ItemCollection raw2169 builder with inner2/theme23/flag0 when `COLLECTION_TYPE=1`. The activation and ArtDrawing button are separate callsites using the same Group23 request contract. See the Feature Request Matrix.
- Work in large coherent batches; report only milestones. No guessed payloads/ACKs, no 2021 DB implementation assumptions, and no claims of build/live verification without evidence.

## Archived / paused workstream: Type155 (do not resume as the active task)
Continue from the exact evidence state in:
1. `reports/R188607/R188607_Type155_StateContext_ConditionType_Trace.md`
2. `reports/R188607/R188607_Type155_Collective_Condition_Resource_Crosswalk.md`
3. `reports/R188607/R188607_Type155_Collective_Builder_Ownership_Trace.md`
4. `reports/R188607/R188607_Type155_Server_Mission_Emblem_Crosswalk.md`
5. `reports/R188607/R188607_Type155_RecursivePredicate_ResourceMap_Trace.md`

Do not restart prior scans. Type155 Client evaluator is now directly proven: `0x14172DC30` resolves the mission condition definition by conditionNum and dispatches on `fdType` at definition+0x08; Type155 (`0x9B`) dispatches to `0x1417321CA`. That case calls Emblem manager `0x141043A30`, then `0x14104B110` to enumerate Emblem metadata records, read the Client EmblemInfo resource's 32-bit key at record data+0x3C (the resource header labels it `fdHiddenRank`; the SQL table's `fdHiddenRank TINYINT` is a separate, unresolved schema source) as the lookup key, resolve CClientItemList+0x20, require Type 3 and linked descriptor +0xB0, and call recursive predicate `0x140CB7B10`; it appends each qualifying Emblem record and `0x14034FCD0` returns the vector length. Therefore Type155 achievedPoint is the count of Emblem metadata entries whose Type-3 predicate succeeds. The predicate's normal leaf checks per-character Avatar Item ownership via `0x1412889F0` -> `0x141288B00`; special descriptors also query context maps +0xE78/+0xE88 and EndGameBonus-associated map at `0x142B43F40` and an unresolved auxiliary map bundle at `0x142B43F60`. Type-4 and nested child vectors +0xD0/+0xB0/+0xB8 recurse; +0x4C, WORD+0x02 and child +0x56 control special branches. Exact map ownership and flag semantics remain unresolved. The cache is populated by `GET_AVATAR_ITEMS_ACK` RawWire 1843 / Logical 1435: Client parser `0x1406D5DDD` calls `CTRNetEventHandler` vtable slot 351 (`+0xAF8`) / `0x141602530` with Character ID and 0x24-byte `NetItemInfo` records; `0x141287BB0` builds the per-character index. `NetItemInfo` ItemDescNum is +0x06 and `m_count` is +0x1A. Thus `0x141602530` is the Avatar Item cache updater, not the Type155 progress writer, but that cache is an upstream input to Type155.

Client mission progress round-trip: `MISSION_USER_MISSION_UPDATE_ACK` RawWire 1749 / Logical 1903 parses two 8-byte values at `0x1406CF1CA`, dispatches `CTRNetEventHandler` slot 234 (`+0x750`) / `0x1415EB460`, and `0x141725F10` updates the mission condition state. Server `UpdateMission_ACK.cs` serializes kind, missionNum, conditionNum, achievedPoint as four Int32 values. `Mission.Handle_UpdateMission` accepts conditionNum/value pairs. In inspected `MissionHolder.UpdateByCondition`, kind 15 has an authoritative override only for Type154 (Individual Game Record distance/100); Type155 currently follows the generic client-supplied achievedPoint path. `ConditionDBCheck` has no Type155 case in the inspected switch. Live SQL definitions for all five routines are now supplied and documented in `R188607_Type155_Server_Mission_Emblem_Crosswalk.md` §§16–17. AgentServer `ItemHandle` -> `usp_getCharacterAvatarItem` -> `NetItemInfo` -> `GET_AVATAR_ITEMS_ACK` source path is verified; serializer fields and paging are documented in §17. `usp_getCharacterAvatarItem` unions `tblAvatarUser` + `tblAvatarUserCharacter`, joins `EssenAvatarItemCPKRef`, and filters by character/position; this establishes the DB source for per-character Avatar Item cache rows. `usp_emblem_AcquireEmblem` resolves Emblem item/supply data, checks duplicate ownership in `tblAvatarUser`, updates global issue counts and an existing `tblEmblemUserInfo` row, grants `fdItemNum` plus optional farm item via `usp_giveItemByDescNum`, and returns `ret,irank`; `rankResult` is unused and the user-info UPDATE has no INSERT in this body. `usp_emblem_AddUserEmblemPoint` updates a separate rank-point aggregate. `usp_emblem_GetEmblemInfo` returns catalog/issue fields but omits `fdHiddenRank`; `usp_emblem_GetEmblemUserInfo` returns per-user emblemNum/missionPoint/rank/acquiredCount/expired. These bodies do not provide a direct Type155 count or the fallback/auxiliary map sources. Next obtain live CREATE TABLE for `tblEmblemInfo`, `tblAvatarItemDescEx`, `EssenAvatarItemCPKRef`, `tblEmblemUserInfo`, `GameDataEmblemIssue`, and CREATE PROCEDURE `usp_giveItemByDescNum`; then map keys and creation/ownership paths before implementing. Emblem Event/User Info ACKs remain static placeholders.

The +0x20 registry writer is proven through the `tblAvatarItemDesc.txt` loader path `0x140CC1520` and its receiver/tree contract; do not cite `0x14002A880` as an insertion helper (it is only `inc qword ptr [rcx+0x8]; ret`, as corrected in the focused trace). Node key/value are +0x20/+0x28, descriptor Item ID/type are +0x1C/+0x20. `tblAvatarItemDescEx.txt` -> `0x140CC02E0` resolves two keys (row elements +0x60/+0x78; columns 5/6) and, for non-Type-4 records including Type 3, attaches the second descriptor pointer at first descriptor+0xB0. The +0xB0 field is a linked descriptor pointer, not the final payload itself. Collective ownership remains split: `ScriptCollectiveAttrConditionDesc` -> CClientItemList+0x90; `EssenCollectiveAttr`/`EssenCollectiveRequiredCondition` -> separate CCollectiveAttrBuilder via `0x1419708C0`. Server crosswalk: Collection Mission is a separate legacy path (`EssenCollectionMissionInfo`, `usp_collectionMission_GetUserMission`, missionKind 11); inspected ACK serializes configured definitions, not loaded user rows. `Mission.Handle_AcquireEmblem` separately calls `usp_emblem_AcquireEmblem`; its inspected C# path does not calculate Type155 Emblem count. Static placeholder Emblem Event List/User Info ACKs remain separate. See `R188607_Type155_Server_Mission_Emblem_Crosswalk.md`. Do not equate Helper condition Type155 with Emblem metadata ID 155 or Character ID.

Important guardrails: Emblem identifier 155 is not Helper condition Type 155; matching keys/resource names are not ownership/progress; do not conflate `CClientItemList+0x20` with `CCollectiveAttrBuilder+0x20`. Type155 directly consumes the ItemDescEx +0xB0 linked Type-3 descriptor; exact nested child-field semantics and the relationship to durable Emblem acquisition remain unproven. The earlier parser/receiver attribution to TLS resource-registry is superseded in the focused reports. Previously rejected helper paths and evidence are documented—do not repeat them.

## Next workstreams
- P1 Lobby Event: `reports/R188607/R188607_Lobby_Event_Foundation_Audit.md`. Prove GUI action/live callback, 23-byte Event Status ACK semantics, fixed User Info payload, request-handler-ACK/DB matrix; then Collection Helper Foundation.
- P2 architecture: `reports/R188607/R188607_Whole_Server_Architecture_Inventory.md`. Trace service/session ownership, profile propagation, dispatch matrix, DB transactions, then broaden CI.
- MyRoom is not the current active task. If resumed, preserve stats and prior SaveCharSetting constraints; avoid unrelated edits.

## Database reference evidence
- User-supplied database artifacts are archived under `database/reference-dumps/`; read its `README.md` before requesting or searching SQL evidence. The database-creation script and `tr_game_db_log` schema dump are committed with SHA-256 provenance. The supplied 175,143,181-byte `tr_game_db` attachment arrived in this workspace only as an LFS pointer (OID `0777dd38e1bfa7884d05abf82eb3d3a7f5f82439f265d2390d94b5e1d0a08076`), so its SQL payload has not yet been inspected or archived; do not claim that the main game schema is absent based on this pointer.

## Compact indexes
- `.ai/NEXT_TASKS.md`: prioritized queue and stop conditions.
- `.ai/MASTER_PROGRESS.md`: workstream status/evidence boundaries.
- `.ai/SYSTEM_INVENTORY.md`: service/domain inventory.
- `.ai/WORK_HISTORY.md`: milestone chronology.
- `.ai/TECHNICAL_FINDINGS.md`: confirmed findings and anti-regression rules.
- `.ai/AI_WORKLOG.md` and `.ai/AI_PROJECT_CONTEXT.md`: historical archives; do not load by default.

## New-chat protocol
1. Read only this file.
2. Resume Type155 from the four focused reports above; load only relevant sections.
3. Search worklog only for a specific missing historical detail.
4. Update focused evidence/report and indexes only when a milestone changes the resume point.
5. Keep chat output to concise milestones. Distinguish static analysis, source assertions, build, DB runtime and live-client evidence.


Latest Type155 milestone (2026-12-18): the user-supplied R188607 executable was statically re-inspected (SHA-256 `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`). Full ItemDescEx and EmblemInfo resources show 76,539 ItemDescEx rows, 1,420 EmblemInfo rows, 1,419 distinct fdHiddenRank keys, and 305 distinct key intersections with ItemDescEx fdNum. This is only a resource-key crosswalk, not a Type155 achieved count. A new focused report documents ItemDescEx loader structure, Type-3 recursive branches, singleton fallback sets at +0xE78/+0xE88 (owner and initialization proven; population semantics unresolved), and separate global/auxiliary condition-map structures. Next P0 step: trace insertion/update writers for +0xE78/+0xE88 and the four auxiliary trees; resolve exact ItemDescEx parsed CSV columns and target ItemDesc rows. No production code, build, DB runtime or live-client verification.


Latest Type155 follow-on (2026-12-18): writer methods for the Avatar/state-manager fallback trees are now located. `0x1415D04C0` replaces singleton +0xE78 from a supplied tree; `0x1415D0530` rebuilds +0xE88 from a DWORD vector; `0x1415D06D0` erases keys from +0xE88. The erase method logs `CKeepItemList::deleteMembershipItem` strings, tying +0xE88 to KeepItemList membership-item state, not MyRoom Favor Slot. The actual GET/REMOVE_MEMBERSHIPITEM_INFO packet path and remaining key-domain uncertainty are recorded in the latest milestone below; do not use MyRoom slot procedures as the +0xE88 source.


Latest Type155 MyRoom source correction (2026-12-18): MyRoom GET_USERSLOT_INFO_ACK / SET_SLOTITEM_SETTING_ACK is a separate full-slot-record path. It is not the source of +0xE88; the +0xE88 set is maintained by GET/REMOVE_MEMBERSHIPITEM_INFO packets and CKeepItemList. Keep the MyRoom investigation separate from Type155 membership-item provenance.


Latest Client-side Type155/MyRoom refinement (2026-12-18): R188607 strings confirm the central CNetClientManager::_onRecvMyRoomProtocol dispatcher and MyRoom GET_USERSLOT_INFO_ACK / SET_SLOTITEM_SETTING_ACK / PAY_MYROOMSLOT_RESULT_ACK subprotocol names. Client function 0x1411558D0 indexes a per-slot array at object +0x1380 with stride 0x368, consistent with cached slot records. Superseded: +0xE88 is not proven to contain flattened MyRoom Avatar ItemDescNums. The direct source is the GET/REMOVE_MEMBERSHIPITEM_INFO packet path; prove the raw KeepItemNum domain against authoritative Server/resource data.


Latest Type155 Client MyRoom ACK parser milestone (2026-12-18): rematerialized the Library copy of `trgame_unpacked(1).exe` and revalidated SHA-256 `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`. Static disassembly resolves MyRoom dispatcher `0x14071B2C0`, GET_USERSLOT_INFO_ACK subprotocol 70 at `0x14071C829`, and SET_SLOTITEM_SETTING_ACK subprotocol 67 at `0x14071C745`. GET slot-info ACK reads count, then each slot number, slot name, and `0x161)-byte payload (= two `0xB0) Avatar halves + costume-mode byte), constructs `0x190)-stride records, and calls event-handler vtable slot `+0x1900`. Server serializer/handler source path matches the dual-half shape. The Client callback implementation and any transformation to the +0xE88 DWORD set remain unresolved; next trace vtable slot `+0x1900` and its downstream calls to determine whether `0x1415D0530` is invoked. +0xE78 source tree also remains unresolved. Static analysis only; no production code, SQL, build, DB runtime or live Client change/test.


Latest Type155 MyRoom callback resolution (2026-12-18): RTTI identifies vtable `0x141F51F08` as `CTRNetEventHandler`. Its slots are +0x18F8 -> `0x1416118A0` (SET ACK adapter), +0x1900 -> `0x141611AD0` (GET ACK adapter), +0x1908 -> `0x141611D20` (PAY result adapter); +0x338/+0x350/+0x358 map to the +0xE78 replace, +0xE88 rebuild and +0xE88 erase writers respectively. GET ACK callback processes both Avatar halves of each 0x190-byte slot record via `0x140EBE960`, deep-copies full records with `0x140767C50`, and forwards them to `0x140FEA7A0` for record-vector/UI update. This path does not itself project a DWORD vector or directly call the +0xE88 writer. SET ACK adapter merges records by slot number; PAY ACK has separate result handling. Thus MyRoom ACK record structure is not yet proven as the source of +0xE88 keys. Next find the actual caller/dataflow for CTRNetEventHandler vtable +0x350 (`0x1415D0530`) and +0x338 (`0x1415D04C0`). Static analysis only; no code/SQL/build/DB/live-client changes.


Latest Type155 upstream vector-source milestone (2026-12-18): a concrete caller of CTRNetEventHandler vtable +0x350 (`0x1415D0530`) is identified in ZombieMode processor method `0x14058E470`. Constructor `0x14058B100` labels the owner `CTRInGameModeProcessorImpl_ZombieMode` and initializes four 0x40-stride bucket elements at `this+0x258`; each element has a DWORD vector at offset 0, linked-list sentinel at +8 and second vector at +0x18. The method selects a bucket using `[selectedObject+0xBC]` and dispatches it to the handler's +0x350 slot, matching the RTTI-identified `CTRNetEventHandler` vtable entry `0x1415D0530`. That writer copies the supplied DWORD vector and inserts keys unchanged into singleton +0xE88. This is a separate direct source path from MyRoom GET ACK, which only processes/forwards complete slot records and does not directly build the DWORD vector. The four ZombieMode bucket vectors' population source, selector enum and key semantics remain unresolved; +0xE78 caller/tree source remains unresolved. Static analysis only; no production code/SQL/build/DB/live-client changes.


Latest Type155 KeepItemList packet milestone (2026-12-18; supersedes prior MyRoom/FAVOR_SLOT and ZombieMode +0xE88 source hypotheses): Client opcode table rows identify RawWire 430 `eServer_GET_MEMBERSHIPITEM_INFO` and RawWire 1601 `eServer_REMOVE_MEMBERSHIPITEM_INFO`. `CNetClientManager::dispatchPacket` at `0x1406C7380` maps subprotocols `0x1AE` and `0x641` to branches `0x1406C7EB9` and `0x1406C7F94`. Both read a count and two-DWORD records, compare the first DWORD with manager field `+0x6944`, append the second DWORD unchanged to a `std::vector<DWORD>`, then call the manager's `+0x6610` interface vtable slot `+0x350` (GET) or `+0x358` (REMOVE). These match `CTRNetEventHandler` vtable `0x141F51F08` entries `0x1415D0530` (rebuild singleton `+0xE88`) and `0x1415D06D0` (erase keys). The erase method logs `CKeepItemList::deleteMembershipItem`, identifying `+0xE88` as the KeepItemList membership-item set. First DWORD field semantics and second DWORD key domain remain unresolved. Server `LoginUnknownResponse3.cs` writes GET opcode plus count 0, but no sender was found in the inspected LoginHandle/LoginTrafficManager flow; no REMOVE sender or authoritative DB table/procedure has been found. The available main SQL dump is only a Git LFS pointer. AgentServer and RoomServer `ItemHolder.LoadItemSetInfo` load `tblavataritemsetdesc`/`tblavataritemsetattr` into `SetItemDescTableEx`; `SetMemberItemDesc.m_memberItemDescNum` is matched against Avatar ItemDescNum, making it a candidate to investigate, but no serialization link to KeepItemList has been proven. RoomServer `GameRoom_DeleteKeepItem`/`GameRoom_LockKeepItem` use separate `STORAGE_ITEM_UPDATE` packets; do not conflate that storage path with membership packets. Next: find authoritative Server data ownership and SQL/resource source, then implement packet senders only after schema/transaction proof; verify key relation to ItemDescEx `fdNum` and the Client EmblemInfo resource field (not SQL `fdHiddenRank` until schema bridge is proven); separately resolve `+0xE78` and auxiliary maps. The ZombieMode +0x350 bucket candidate is withdrawn because its 0x40-byte element is a list/map structure, not the DWORD vector contract. Static analysis/source inspection only; no production code, SQL, opcode, build, DB runtime, or live Client changes.


Latest Type155 KeepItemList Server audit (2026-12-18): `ItemHolder.LoadItemSetInfo` + `SetItemDescTableEx` is a separate Avatar equipment-set bonus calculator, not a proven KeepItemList membership owner; it maps currently worn Avatar ItemDescNums to set groups and computes set abilities. `Myroom_GetStorageKeepingList` / RoomServer STORAGE_ITEM_UPDATE are also a distinct storage-keeping feature. R188607 logical/TX manifest has GET membership only (RawWire 430 -> Logical 712); REMOVE membership RawWire 1601 has no logical enum or R188607 manifest entry. `LoginUnknownResponse3` is an empty GET count=0 serializer and is unreferenced by inspected LoginHandle/LoginTrafficManager login flow. No membership DB owner or acquisition/removal transaction is proven. See `R188607_Type155_RecursivePredicate_ResourceMap_Trace.md` §20. Do not invent SQL, opcode mapping, or senders; continue tracing Client membership pair fields and authoritative DB persistence.


Latest Type155 KeepItemList Client key refinement (2026-12-18): disassembly of `0x1415D0530` / `0x1415D06D0` confirms second DWORD is passed unchanged as the +0xE88 tree key; the erase path labels misses `CKeepItemList::deleteMembershipItem Not Keep ItemNum=[%d]`, so Client semantic label is Keep ItemNum. Packet first DWORD is filtered against `CNetClientManager+0x6944`; its semantic meaning is unresolved. RTTI includes `SHU_SYSTEM::CClientKeepItemList`; `setThisCharOnceRecvItemList_AlreadyRecv[%d]` is referenced from the Avatar-item callback receiving a WORD character ID, indicating per-character receive-state but not proving the membership record's first field is character ID. See recursive predicate report §21. Keep descriptor/inventory mapping and server persistence owner unresolved.

Latest Type155 membership filter-field audit (2026-12-18): full-image disassembly found only three direct CNetClientManager displacement references to +0x6944: GET and REMOVE each compare it with the first DWORD of each two-DWORD membership record; REMOVE resets the field to zero before invoking the erase callback. No other direct +0x6944 access was found, but this does not exclude initialization, bulk-copy, aliasing or indirect setter paths. The first DWORD's semantic identity and producer remain unresolved. SQL artifact recheck: make_db.sql only creates schemas; tr_game_db_log_utf8mb4.sql is the eight-table log schema; tr_game_db_utf8mb4.sql remains a 134-byte LFS pointer; Task14_1_inventory_stored_procedures.sql is a scoped inventory-procedure extract and its UserMyRoomFavorite cleanup is not proof of KeepItemList ownership. See Type155 recursive predicate report §22. No production code, SQL, opcode mapping, build, DB runtime or Live Client changes/tests.

Latest Type155 negative crosswalk (2026-12-18): MyRoom Favorites are a separate path: `MyRoomHandle.Handle_GetFavoriteList/AddFavorite/RemoveFavorite` use `usp_myRoom_GetFavorite` / `usp_myRoom_ModifyFavorite` and outer `eServer_MYROOM_ACK` subprotocols 74–79. They do not match general Client RawWire GET/REMOVE_MEMBERSHIPITEM_INFO 430/1601, and no source edge to KeepItemList callbacks was found. Do not treat `UserMyRoomFavorite` or the inventory expiration-cleanup reference as KeepItemList ownership. See recursive predicate report §23. Membership DB owner remains unresolved.

Latest Type155 auxiliary-map milestone (2026-12-18): Client `+0xE78` is populated by RawWire 6 `eServer_GET_PCROOMITEM_INFO`, not membership. Parser reads a one-byte selector into CNetClientManager+0x1F8, filters two-DWORD records by DWORD 1 == selector, collects DWORD 2, then dispatches CTRNetEventHandler vtable +0x338 / `0x1415D04C0` to replace the +0xE78 tree. Exact selector/key semantics and authoritative Server/SQL owner remain unresolved. LoginPathRegister records raw/logical 6 with no capture and BodyStatus.Partial; no PC Room handler/sender was found in inspected AgentServer packet sources. Membership remains separate: RawWire 430/1601, +0x6944 filter, +0xE88 KeepItemList. See recursive predicate report §24.

Latest Type155 consumer contract (2026-12-18): Type3 fallback call chain passes the linked ItemDesc descriptor's DWORD +0x1C into both +0xE78 and +0xE88 membership checks. Ordinary per-character Avatar Item cache is tried first; only on cache miss and when manager +0xE70 is clear does it test +0xE78, then +0xE88, returning true on either hit (OR). The +0xE78 PC Room packet's second DWORD and +0xE88 KeepItemNum must therefore match the same descriptor +0x1C numeric domain; exact CSV/DB field name remains unproven. RawWire 6 direction remains unresolved: Client has a parser, but AgentServer LoginPathRegister labels it Rx/NameMatched/BodyStatus.Partial with no capture, and the register has known direction conflicts. Do not infer TX/RX implementation from either side alone. See report §25.

Latest direction correction (2026-12-18): RawWire 6 is best-supported as Server -> Client. The same Client CNetClientManager::dispatchPacket switch handles RawWire 2 through login-ACK parser 0x1407902C0; RawWire 2 is eServer_LOGIN_OK_ACK and is sent TX by LoginTrafficManager. RawWire 6 is another case in that same Client inbound dispatcher and populates +0xE78. This conflicts with LoginPathRegister's Rx(6,6) row, which is only NameMatched/BodyStatus.Partial/no capture; treat that row's direction as incorrect/unverified. The Server TX sender and PC Room persistence source remain missing. See report §26.

Latest Type155 map-server crosswalk (2026-12-18): two placeholder serializers exist. `LoginUnknownResponse1` writes PC Room logical opcode 6 then `Fill(5)`; PacketWriter.Fill writes zero bytes, matching Client RawWire 6 header selector BYTE + count DWORD = zero selector/zero records, leaving +0xE78 empty. `LoginUnknownResponse3` writes membership logical 712 then Int32 count=0; RawWire 430 -> Logical 712, so it would leave +0xE88 empty if sent. Inspected LoginHandle, LoginTrafficManager, FirstLoginHandle, ClientConnection, LobbyHandle, LobbyUnhandledHandle and UnknownHandle contain no references to either class; callsites/trigger conditions remain unlocated (scoped negative result only). RawWire 1601 REMOVE still has no logical enum/manifest mapping. See recursive predicate report §27. No production code, SQL, opcode mapping, build, DB runtime or Live Client change/test.

Latest Type155 membership first-field refinement (2026-12-18): RTTI/vtable cross-check identifies Client CNetClientManager::dispatchPacket at 0x1406C7380 on the +8 subobject vtable 0x141D78028. The global CNetClientManager storage initialized at 0x142A9C6E0 has the corresponding dispatch-subobject +0x6944 field at global+0x694C / 0x142AA302C zero in the initial data image. Full disassembly has only three direct +0x6944 accesses: GET compare, REMOVE compare, REMOVE reset-to-zero; no nonzero direct store. Thus the observed global dispatcher's membership parser baseline filters for first DWORD == 0. Semantic identity remains unknown; indirect alias or whole-object copy paths are not excluded. Do not label it reserved, character ID, user ID, or category without further proof. See recursive predicate report §28.

Latest login lifecycle refinement (2026-12-18): `LoginTrafficManager.LoginProcess` active send burst does not instantiate/send LoginUnknownResponse1 (PC Room RawWire 6), LoginUnknownResponse2 (PC Room lucky bonus), or LoginUnknownResponse3 (Membership RawWire 430). The only PC Room-related input found in RequestLogin is `usp_login(... regpcroom=-1 ...)` alongside servernum, userid, authnum=-1, loginkey=123456 and ip. The SQL body/result contract is unavailable; do not infer meaning of regpcroom=-1 or equate it to selector=0 in the empty PC Room placeholder. See recursive predicate report §29. Next: obtain usp_login definition and trace any post-login PC Room and membership producers.

Latest PC Room packet cross-check (2026-12-18): RawWire 7 / Logical 7 `eServer_GET_PCROOMUSER_LUCKY_BONUS` is another case in the same Client inbound CNetClientManager::dispatchPacket switch as login ACK RawWire 2 and PC Room RawWire 6. It reads one byte into the same manager +0x1F8 field then dispatches vtable +0x340 (RTTI CTRNetEventHandler vtable maps this to 0x1415D04F0, which sets an owning-object +0x8E8 byte; dynamic vtable at this exact dispatch site not independently resolved). Therefore raw6 and raw7 are best-supported Server->Client; LoginPathRegister Rx entries for both are unverified/likely direction defects. Server LoginUnknownResponse2 writes Int32 zero while Client branch consumes one byte; trailing-byte behavior unproven. Shared +0x1F8 is PC Room-associated selector/status, but exact name and relation to usp_login.regpcroom remain unknown. See recursive predicate report §30.

Latest Type155 key-domain resolution (2026-12-18): Client CClientItemList::_loadItemDescEx parser 0x140CC02E0 reads descriptor DWORD +0x1C and logs it as `ItemNum` in the non-itemType-1 branch (itemType is checked at +0x20). Type155 linked Type-3 descriptor +0x1C is passed to the fallback predicate, which tests both +0xE78 and +0xE88. Therefore both PC Room and KeepItemList fallback maps are keyed by the Client ItemNum field, not slot numbers. Its numeric relationship to Server/DB ItemDescNum remains unproven; preserve the field names separately until an authoritative join is shown. Exact tblAvatarItemDescEx CSV token index and authoritative DB owner remain unresolved. MyRoom FAVOR_SLOT association for +0xE88 remains only a candidate until the ACK-to-map writer and ItemNum conversion are proven. See recursive predicate report §31 and Server Mission/Emblem Crosswalk §22.


Latest Server-side key-bridge refinement (2026-12-18): user-supplied SQL text `ข้อความที่วาง (1)(20261212-064400).txt` shows `usp_myRoomGetCharacterSetting` comparing `EssenAvatarItemCPKRef.fdItemNum` directly with `tblAvatarUserCharacter.fdItemDescNum` for a character CPK lookup. This is a specific DB equality, not universal proof that all Client ItemNum keys equal Server ItemDescNum. Server `ItemDataFromDatabase` exposes m_iItemDescNum/type/supplyItemDescNum but no m_iItemNum; `ShopItemTable` maps CPK to ItemDescNum. `ItemHolder` fills EssenAvatarItemCPKRef from tblAvatarItemDesc.fdItemNum. Therefore future Type155 server evaluation needs a schema-backed ItemNum-to-inventory join; do not blindly compare ItemNum to NetItemInfo.m_iItemDescNum, and do not assume the numeric domains differ. See recursive report §32 and crosswalk §23.

Latest historical login comparison (2026-12-18): public older source `arstacth/TR_SERVER_20210601` LoginTrafficManager.LoginProcess sent LoginUnknownResponse1/2/3 after LoginUserInfo + HackTools and before GameServerSetting. Those historical bodies were PC Room item: Fill(5)+last; PC Room lucky bonus: Int32 0+last; Membership: Int32 count 0+last. Current R188607 keeps the stub classes but ignores `last` and omits all three from LoginProcess; later `arstacth/TalesLand_Server` also omits them. This is a historical send-position comparison only, not proof the R188607 client needs the old sequence. Do not re-add empty stubs without current packet capture and authoritative data-source proof. See recursive report §33.

Latest Type155 numeric-bridge candidate (2026-12-18): Client `tblAvatarItemDesc.txt` loader labels descriptor +0x1C as itemnum. Current Server ItemHolder fills `EssenAvatarItemCPKRef.fdItemNum` from `tblAvatarItemDesc.fdItemNum`; current MyRoom_GetCharacterList and ItemHandle join inventory `fdItemDescNum` directly to both `EssenAvatarItemCPKRef.fdItemNum` and `tblAvatarItemDesc.fdItemNum`. TRKR_SERVER_20261007 has the same joins and also uses `fdItemDescNum = tblAvatarItemDescAttr.fdItemNum` for farm item attributes. Combined with the supplied SQL CPK procedure equality, this strongly suggests Client ItemNum -> DB fdItemNum -> inventory fdItemDescNum. It remains a candidate until SHOW CREATE TABLE tblAvatarItemDesc, SHOW CREATE PROCEDURE usp_getItemDescNum, and one matched Client resource/DB row are checked. The Server's m_iItemDescNum may already carry the same numeric value; do not add a duplicate field or compare without proof. See recursive report §34 and crosswalk §24.

Latest MyRoom membership consumer discovery (2026-12-18): Client recursive predicate 0x140CB82D0 checks descriptor ItemNum (+0x1C) against the shared +0xE88 KeepItemList tree (Type-4 paths recurse child vectors; linked descriptor +0xB0 is also traversed). MyRoom UI callsite 0x1412B302A invokes it and, on true, displays `MYROOM_MEMBERSHIP_ITEM_MSG`; two additional external callsites are 0x1411EDD93 and 0x1412B4939. This proves +0xE88 is consumed by MyRoom membership-item handling, but does not prove FAVOR_SLOT/UserMyRoomFavorite/slot procedures populate it. Keep producer vs consumer separate. Historical TR_SERVER_20210601 login sent the membership zero-list packet during login, consistent with this consumer; current R188607 login omits it. See recursive report §35 and crosswalk §25.

Latest Type155 producer-path rejection (2026-12-18): Client GET_USERSLOT_INFO_ACK callback +0x1900 -> 0x141611AD0 processes full 0x190-byte MyRoom slot records, refreshes Avatar halves at +0x28/+0xD8, then forwards a cloned record vector to Favor Slot UI manager 0x140FEA7A0. It does not extract a DWORD vector or call +0xE88 writer 0x1415D0530. SET ACK adapter 0x1416118A0 also merges full records by slot number only. Therefore usp_myRoomGetUserSlotInfo / GET_USERSLOT_INFO_ACK is not the direct producer of membership ItemNum keys through this path. MyRoom UI consumes +0xE88 as a membership guard, but producer is separate. See recursive report §36 and crosswalk §26.

Latest Type-3 link crosswalk (2026-12-18): Client ItemDescEx loader stores a second resolved descriptor pointer at first descriptor +0xB0 (0x140CC0F0A); Type155 follows it for Type 3 before reading linked descriptor ItemNum. Server ItemDataFromDatabase already models m_iType/m_iSupplyItemDescNum and getRealItemNum()/getSupplyItemNum() select supply descriptor for Type 3; ItemHolder loads these from usp_getItemDescNum outputs. Strong candidate: Client +0xB0 == Server m_iSupplyItemDescNum. Exact CSV token/column mapping and SQL output mapping remain unproven; validate with tblAvatarItemDescEx row and SHOW CREATE PROCEDURE usp_getItemDescNum before implementation. See recursive report §37 and crosswalk §27.

Latest Type-3 supply-link refinement (2026-12-18): supplied `usp_emblem_AcquireEmblem` resolves optional supply descriptor through `tblAvatarItemDescEx.fdVirtualItemDescNum -> fdSupplyItemDescNum`; Server `ItemDataFromDatabase.getRealItemNum()` / `getSupplyItemNum()` return `m_iSupplyItemDescNum` for Type 3, populated from `usp_getItemDescNum.supplyItemDescNum`. Type155 candidate Emblem row has hiddenRank 41013 and ItemDescEx candidates Virtual=76183, Supply=76177. Strongest hypothesis: Client Type-3 +0xB0 points to supply descriptor 76177, matching Server m_iSupplyItemDescNum. But 76177 is still a descriptor key, not final ItemNum; the linked base ItemDesc row's +0x1C ItemNum must be verified. Keep Emblem ID 155, hiddenRank 41013, reward ItemNum 41014, virtual descriptor 76183, supply descriptor 76177 and runtime fallback ItemNum separate. See recursive report §38 and crosswalk §28.

Latest Type155 two-stage lookup resolution (2026-12-18): Client helper 0x14104B110 reads EmblemInfo +0x3C fdHiddenRank and searches CClientItemList +0x20 by ItemEX fdNum (resource crosswalk: 305 intersections). Emblem 155: fdHiddenRank 41013 -> ItemEX fdNum 41013 row with virtual descriptor 76183 and supply descriptor 76177. Client ItemEX loader attaches second descriptor at +0xB0; Type155 follows it for Type3, then final fallback key is the linked descriptor +0x1C ItemNum. Thus 41013 (fdNum), 76177 (supply descriptor key), 41014 (Emblem reward ItemNum) are not the final fallback ItemNum. Historical public usp_getItemDescNum confirms Server virtual->supply mapping (fdItemNum AS itemdescnum; fdSupplyItemDescNum AS supplyItemDescNum); current ItemDataFromDatabase mirrors it, but no fdNum->virtual index exists in current model. Required Server chain: tblEmblemInfo.fdHiddenRank -> tblAvatarItemDescEx.fdNum -> fdVirtualItemDescNum -> fdSupplyItemDescNum -> base ItemDesc ItemNum. R188607 DDL/data and the base row for 76177 remain required; public SQL dumps are comparison only. See recursive report §39 and crosswalk §29.

Latest historical DB search boundary (2026-12-18): inspected public comparison SQL dumps `TR_SERVER_20210601` and `TalesLand_Server` for Membership/KeepItemList/PC Room/Noblesse tables/procedures. No obvious owner was found; the older DB has `userstoragekeepingitem`, which is the separate storage-keeping feature, not proof of +0xE88 ownership. The historical Membership serializer only sends count=0. This is negative evidence for old public dumps, not proof R188607 lacks differently named tables. Do not repurpose storage-keeping for membership. See recursive report §40.

Latest PC Room packet-width finding (2026-12-18): Client RawWire 7 parser reads exactly one byte at 0x1406C7E67–0x1406C7E86 and stores it in +0x1F8. Historical and current PacketWriter.Write(int) writes four bytes; old LoginUnknownResponse2 uses ns.Write(0) then trailing last, so its body is Int32 zero while the Client handler consumes one byte. Common dispatch epilogue checks remaining bytes and has a Remain Packet diagnostic. RawWire 6 historical Fill(5) and RawWire 430 Int32 count align with their Client reads, but RawWire 7 does not. Do not copy/send the RawWire 7 stub without current capture/serializer contract and exact byte-width/sequence validation. See recursive report §41.


Latest Type155 Server trust-boundary + storage/PC Room source trace (2026-12-19): Current `Mission.Handle_UpdateMission` validates mission/condition IDs, then `MissionHolder.UpdateByCondition` kind 15 overrides only condition type 154 using `usp_IndividualRecordGetGame.fdDistance / 100`; all other condition values, including Type155, are client-supplied and persisted. `ConditionDBCheck` only submits types 12,22,26,28,37,51,75,78,94,113; Type155 is not included. Do not implement a guessed DB-check branch: build authoritative Type155 from verified owned data. Keep-item storage path is separately proven: `MyRoomHandle.Handle_GetStorageItemList(selector=0) -> ShopHandle.storage_getKeepingItemList -> usp_storage_getKeepingItemList`; it reads attribute and item result sets and excludes rows with attr type 2/value 1 before serializing `uniqueNum,itemNum,dateTime`. This is a MyRoom storage list, not proven membership +0xE88 and not proven Type155 input. Server item catalog path `usp_getItemDescNum -> ItemHolder.LoadItemInfo -> ItemDataFromDatabase` loads `itemdescnum,type,supplyItemDescNum`; type 3 `getRealItemNum/getSupplyItemNum` return supply descriptor. PC Room `LoginUnknownResponse1` is only `eServer_GET_PCROOMITEM_INFO + Fill(5)`, with no records or DB query; no current call site/request handler was found in inspected LoginHandle/LobbyHandle/LoginTrafficManager. Client CTRLobbyUI handler remains UI-only. Full details: recursive report §§43–48. No production changes/tests.


Latest Type-3 resolver source refinement (2026-12-19): `ShopItemTable.getRealItemDataFromItemDescNum` already resolves a descriptor through `m_iSupplyItemDescNum` to the supplied descriptor row (except type 4/no-supply cases). This is a Server-side descriptor-level analogue of the Client Type-3 +0xB0 link. It can be reused after the missing Emblem `fdNum -> virtual descriptor` lookup and final base descriptor ItemNum/inventory-key equality are proven; it does not itself implement Emblem lookup, ownership enumeration, or recursive PC Room/membership traversal. See recursive report §49.


Type155 identifier-domain refinement (2026-12-19; report §50): Important correction to §§46/49 — `ItemHolder.LoadItemInfo` maps `usp_getItemDescNum.itemdescnum` into `ItemDataFromDatabase.m_iItemDescNum`; `supplyItemDescNum` is another key in that same descriptor dictionary. `GET_AVATAR_ITEMS_ACK` serializes `NetItemInfo.m_iItemDescNum`. Client Type155 fallback keys are explicitly ItemNum from ItemDescEx descriptor +0x1C. The existing Server resolver therefore proves descriptor-to-descriptor traversal, NOT equality with Client ItemNum. Do not compare Type155 Client ItemNum directly against NetItemInfo.m_iItemDescNum or m_iSupplyItemDescNum until active R188607 SQL/resource rows prove the numeric bridge. Required crosswalk is Emblem fdHiddenRank -> ItemEX fdNum -> fdVirtualItemDescNum -> fdSupplyItemDescNum -> base descriptor -> Client ItemNum -> Server Avatar inventory key. Current main-game SQL remains missing (175,143,181-byte LFS object is only a pointer). No production change.


Type155 Avatar-cache producer trace (2026-12-19; report §51): `ItemHandle.Handle_GetAvatarItems` reads charId/position; on first receive it widens to `(-1,-1)` and calls `usp_getCharacterAvatarItem(usernum,pcharacter,position)`. Result fields map into `NetItemInfo` (`itemdescnum`, character, position, kind, count, exp, using, gotDateTime, expireTime), grouped by character; `GetOwnedCharacterIds` filters via `tblAvatarUserCharacter` joined to `EssenAvatarItemCPKRef` and `tblAvatarItemDesc`; `GET_AVATAR_ITEMS_ACK` sends `NetItemInfo.m_iItemDescNum` in the Client 0x24-byte record. This is the exact Server producer path for the Client Type155 Avatar inventory leaf, distinct from `usp_getActiveFuncItem` and MyRoom storage. Procedure body/underlying joins remain missing; SQL traffic text only shows SHOW CREATE request + CALL `(1,-1,-1)`, not returned body. Still unproven whether its `itemdescnum` equals Client ItemNum (+0x1C). No code changes.


Type155 ItemNum bridge correction (2026-12-19; recursive report §52 / crosswalk §30): Do not repeat the generic ItemNum-vs-ItemDescNum investigation. Current `ItemHolder.EnsurePackedItemCpkRef()` copies `tblAvatarItemDesc.fdItemNum` into `EssenAvatarItemCPKRef.fdItemNum`; supplied `usp_myRoomGetCharacterSetting` compares that key directly with `tblAvatarUserCharacter.fdItemDescNum`; supplied `usp_getCharacterAvatarItem` unions `tblAvatarUser` and `tblAvatarUserCharacter`, joins CPK by ItemDescNum and returns that inventory key; current `ItemHandle` maps it to `NetItemInfo.m_iItemDescNum`, and `GET_AVATAR_ITEMS_ACK` sends it. Historical `usp_getItemDescNum` also aliases base `fdItemNum AS itemdescnum`. The ordinary Avatar inventory key is therefore strongly bridged to Client base descriptor ItemNum; do not add duplicate ID fields. The Dec 18 `usp_getCharacterAvatarItem` body was already supplied and summarized in crosswalk §§16–17; older §51 wording that it was unavailable is superseded. Remaining narrow checks: current `usp_getItemDescNum` projection if different, base row for supply descriptor 76177 to obtain final ItemNum, ItemEX `fdNum` uniqueness, and the two auxiliary fallback-list producers (+0xE88 KeepItemList, +0xE78 PC Room).

Type155 follow-up correction (2026-12-19; recursive report §53 / crosswalk §31): R188607 disassembly now closes the generic base ItemDesc key vs Client ItemNum uncertainty for Emblem 155. The ItemDescEx parser resolves the supply descriptor key in the Client base `tblAvatarItemDesc` ordered tree and attaches it at `+0xB0`; the base tree key is explicitly named `itemNum` by the Client `_loadItemDesc` duplicate diagnostic. For Emblem 155, ItemEX `fdNum=41013` -> virtual key 76183 / supply key 76177, and the Type-3 linked `+0xB0` base descriptor is therefore Client ItemNum **76177**. Current Server `m_iSupplyItemDescNum` already stores the same supply key; existing CPK/inventory SQL ties Avatar `fdItemDescNum` to base `fdItemNum`. Do not add a conversion property/table or reopen this ID question. Remaining blockers are exact recursive ownership/count semantics and authoritative producers for +0xE88 KeepItemList and +0xE78 PC Room fallback sets.

Type155 predicate implementation correction (2026-12-19; recursive report §54): The Client's normal leaf is a per-character Avatar Item lookup through `0x1412889F0` / `0x141288B00`; it resolves ItemDesc keys, follows Type-3 `+0xB0` links, and checks the matched ItemInfo count at `+0x1A`. Type 4 recursively tests child pointers `[+0xD0,+0xD8)` and requires child byte `+0x56 == 0` for a successful child. If normal Avatar ownership fails and singleton gate `+0xE70` is clear, it checks `+0xE78` (PC Room) then `+0xE88` (KeepItemList) as OR fallbacks, both keyed by linked ItemNum. Current Server has no active producer for those fallback lists, so the current implementation's effective source is `usp_getCharacterAvatarItem`; this is source-audit evidence, not live verification. Next code step: extract `ItemHandle.getCharacterAvatarItem`'s DB read/result mapping into a reusable read-only inventory service, then build authoritative Type155 evaluation over EmblemInfo/ItemDescEx while preserving character/count/expiry, type-4 recursion and +0x56 filtering. Do not add a duplicate ItemNum field/table. Keep PC Room and membership producers as separate follow-up capability.

Type155 Emblem metadata source (2026-12-19; recursive report §55): R188607 Client loads `script/mission/tblEmblemInfo.txt` through `CTREmblemManager::loadEmblemInfoFile`; it separately loads `tblEmblemPositionInfo.txt` and `EssenEmblemMissionInfo.txt`. Type155 helper `0x14104B110` iterates EmblemInfo rows, reads the Client resource's 32-bit lookup key at `+0x3C` (resource label `fdHiddenRank`; SQL table mapping unresolved), resolves ItemDescEx, requires Type3 + non-null `+0xB0`, then counts rows whose linked base descriptor passes the recursive ownership predicate. Current Server branch has no tracked copies/loaders for these resources; its Emblem Event/User Info ACK handlers are fixed placeholders. User DB procedure-name export lists `usp_emblem_GetEmblemInfo`, `usp_emblem_GetEmblemUserInfo`, `usp_mission_LoadEmblemMissionInfo`, but C# does not call them. Do not conflate `tblEmblemInfo.txt` with `EssenEmblemMissionInfo.txt`; get current procedure definitions to identify the authoritative EmblemInfo row source before coding the enumerator.

### Live Emblem SQL schema correction (2026-12-19)
The user supplied live R188607 DDL for `tblEmblemInfo` and `tblAvatarItemDescEx`, plus `usp_emblem_GetEmblemInfo`. Important correction: `fdHiddenRank` is `tinyint(1)`, while `fdItemNum` is `int(11)`; the Client Type155 enumerator reads a DWORD at Emblem record data +0x3C and uses it as the ItemDescEx lookup key. The SQL table's `fdHiddenRank TINYINT` cannot hold the Client resource lookup value 41013. This is a schema/source mismatch, not proof that the Client resource field label is wrong: the Client loads a separate `script/mission/tblEmblemInfo.txt` resource. Binary copy routine `0x1410453C0` copies a DWORD at record +0x3C and evaluator `0x14104B1A2` reads it. DB `fdItemNum` is a separate int field; prior Client resource evidence lists Emblem 155 `fdItemNum=41014`, so the procedure's `itemNum` output is not the 41013 Client lookup key. Keep the resource and SQL domains separate until the parser/mirror is proven. The procedure omits `fdHiddenRank`. ItemDescEx `fdNum` is not unique: the supplied table's PK is composite `(fdVirtualItemDescNum,fdSupplyItemDescNum)`, with no unique/index declaration on `fdNum`; enforce duplicate detection. See recursive report §56 and Server crosswalk §32. Do not project Client resource `fdHiddenRank=41013` onto SQL `tblEmblemInfo.fdHiddenRank`; the SQL field is TINYINT and the Client resource is a separate source.


### Type155 live Emblem 155 row (2026-12-19)
User executed the focused join query and returned Emblem 155: `dbHiddenRank=1`, `dbItemNum=41013`, `ItemEX.fdNum=41013`, virtual 76183, supply 76177, expiry flag/minutes 0, catalog count 100. This confirms the SQL bridge for this row: `tblEmblemInfo.fdItemNum -> tblAvatarItemDescEx.fdNum` and matches Client Type155 lookup key 41013. SQL `fdHiddenRank=1` is a small flag, not the key. Supersede prior notes claiming DB `fdItemNum=41014) or that it cannot supply key 41013. The focused query yielded one matching ItemEX row for 41013, but no global uniqueness follows because the DDL does not uniquely index `fdNum`. Next validate all rows returned by `usp_emblem_GetEmblemInfo` against ItemDescEx before writing the enumerator. See recursive report §57.


### Type155 cross-source field mapping resolved for Emblem 155 (2026-12-19)
The live query returned Emblem 155 with SQL fdHiddenRank=1, SQL fdItemNum=41013, ItemDescEx fdNum=41013, virtual 76183, supply 76177, no expiry, catalog count 100. This resolves the cross-source mapping: SQL tblEmblemInfo.fdItemNum (INT) corresponds to the separate Client resource tblEmblemInfo.txt DWORD at record +0x3C, whose resource header labels it fdHiddenRank; that Client value is the ItemDescEx fdNum lookup key. SQL fdHiddenRank TINYINT=1 is a separate flag and must never be used as the key. Client resource reward fdItemNum=41014 is also separate. Thus the exact chain is SQL Emblem row fdItemNum=41013 -> ItemDescEx fdNum=41013 -> virtual 76183 / supply 76177 -> linked base ItemNum 76177. This supersedes the stale crosswalk note that SQL fdItemNum differed from the Client key. The single-row result does not prove global ItemDescEx.fdNum uniqueness.

### Type155 Server inventory extraction audit (2026-12-19)
R188607 `ItemHandle.getCharacterAvatarItem` is the existing `usp_getCharacterAvatarItem` -> `NetItemInfo` -> `GET_AVATAR_ITEMS_ACK` feed. It maps itemdescnum, character, position, kind, count, exp, using, gotDateTime and nullable expireTime, grouping by character; first load queries all characters/positions with -1/-1 and then filters groups by `GetOwnedCharacterIds`. `ItemHolder.LoadItemInfo` is separate static catalog metadata via `usp_getItemDescNum`; do not use it as user ownership. Extract only the read-only DB/result mapping for a shared evaluator, preserving character identity/count/expiry and the existing packet paging/filter behavior. Existing packet path does not filter expiry; mirror Client leaf semantics rather than inventing an expiry rule. DB failure must not become a zero ownership result.

### R188607 Lobby Event Type47 callback and gate milestone (2026-12-21)
- Static Client path now closes the `EventChannelBtn` → selector → catalogue Type47 → `CTRWinterChannel2025Dlg` constructor/activation edge. The 2025 Atelier Lobby GUI is loaded from the dialog constructor. `GoToPark_169` remains a distinct Park button.
- The Atelier activation gate consumes Client manager field +0x9788 and accepts values 148/149. `eventchannelgameroomui.data` entry 8 has `TeamIndex1=148`; the Client LOGIN_OK parser populates +0x9788 from a UInt16 field. A proposed Server write of 148 into a later LOGIN_OK reserve was found to be at the wrong offset and fully reverted. No current Server patch supplies the required gate value.
- PartyUserInfo/PartyJoin ACK receive paths also write PartyType into +0x9788. This is a possible later writer, but no Server-side warning or suppression remains; determine actual packet timing in a live trace before changing Party behavior.
- This milestone's initial no-send conclusion is superseded by the later `R188607 Type47 activation-time packet burst revalidated` section: after the gate passes, activation sends raw2169 ItemCollection inner2/theme23/flag0 followed by raw2170 TR Auction command4 GetAuctionInfo. Do not infer these from EventChannelRenewal/Park routes.


### R188607 Atelier Type47 child-feature request milestone (2026-12-21)
- **Correction superseding the prior line in this log:** Type47 activation does send the raw2169/raw2170 automatic request burst. `0x14016CCC0` is the selected `CTRWinterChannel2025Dlg` activation vtable slot +8; once the TeamIndex gate passes it calls `0x1407592B0` (raw2169, inner2, theme23, flag0) at callsite `0x14016D06F`, then `0x140759B70` (raw2170, nested command4 GetAuctionInfo, no args) at `0x14016D07C`. The child lookup's null branch jumps to `0x14016D05F`, which is the ItemCollection builder callsite, so the first request is not skipped when that optional child is absent.
- MissionBtn and LotteryBtn both call PointGathering builder `0x140756F00`: raw outer 2184, nested command 0, one Int32 argument 0. Client nested ACK command1 parser exists and reads a structured list into manager+0x9980; semantic row fields/Server DB owner remain unresolved. A ProfileId=R188607 capture-only raw2184 route is committed, compile-included and intentionally ACK-less.
- AuctionResultBtn branch `0x14016FFAA` submits raw outer2170, nested command6 (AttendanceResult), no args; Client expects nested ACK command7. A ProfileId=R188607 capture-only raw2170 route is committed, compile-included and intentionally ACK-less. Preserve raw2162→logical2170 legacy Thank Offering; do not steal raw2162.
- ArtDrawingBtn creates `CTRWinter2025CombinationShop` and calls `0x140166860`. Resource `script/eventchannel/winter2025/atelier_combinationshop.data` sets `COLLECTION_TYPE=1`, matching the controller +0x260 gate. If passed, it invokes `0x1407592B0` with `edx=23`, `r8d=0`; the builder writes opcode2169 directly to the packet buffer and the observed enqueue path preserves it. R188607 receives raw2169 → logical2177 `ItemCollection_PROTOCOL`, nested inner2/theme23/flag0. Existing `LobbyHandle.Handle_ItemCollectionProtocol` reads inner/theme, ignores the trailing byte, then executes `CountOwnedCollectionTheme(userNum,23)` and returns the existing theme-value ACK. No ArtDrawing-specific or DiceBoard/TalesMarble handler is needed for this request.
- AuctionAdmitBtn opens/uses `2025_Atelier_AuctionReadyPopup.gui` through local UI helpers; it is distinct from AuctionBtn and AuctionResultBtn. The actual AuctionBtn command string is VA `0x141EC2D98`, compared at `0x140FC41DC` in dispatcher `0x140FC3BF0..0x140FC5EDD`; it checks Client setting `AuctionIsUse` (default `false`) via `0x140C8A500`, then creates/reuses a local Auction controller through `0x140C89460`. No direct TR Auction request builder is present in this click branch. The earlier `0x14016DF18` xref was actually `AuctionBtnDis` at VA `0x141CD9D28` (disabled state).
- SeasonPassBtn is a separate indirect virtual-callback route: its Type47 dispatcher invokes two page-manager virtual methods with state fields +0x20C/+0x210 and a second component at +0x50; no direct packet builder is present in this branch, but virtual targets remain unresolved. ExchangeBtn resolves generic controller key `0x4E2A`; its outbound request remains unresolved. CollectionBtn/MyAtelierBtn use distinct controllers. MyAtelier page config sets CollectionGroup23, CollectionType187 and GetRewardIndividual=true; its Group23 read uses ItemCollection inner2/theme23, while reward GetBtn sends raw2169/inner6/two Int32 args/flag1 and expects EVENT_REWARD_ACK inner7. A ProfileId=R188607 capture guard now consumes inner6 without ACK to prevent the generic inner5 fallback. ArtDrawing Category/Bundle/Action and other child buttons remain under trace. See Feature Request Matrix and Control Separation report.
- PointGathering PGNum87 Client resource is marked `fdUsing=false` and its configured end date was 2026-02-11 06:00:00. Do not force-enable or fabricate PG87 rows/rewards without authoritative R188607 schedule/DB evidence.
- Static binary/resource/source inspection only. Capture adapter acceptance scripts were added but not executed; no Release build, database runtime test or live Client test.


### R188607 Type47 activation-time packet burst revalidated (2026-12-21)
- PE exception-function table confirms `0x14016CCC0..0x14016D33A` as a single Client method. This is the same selected-dialog vtable slot +8 previously identified as the `CTRWinterChannel2025Dlg` activation routine.
- In that method, callsite `0x14016D06F` invokes `0x1407592B0` with `edx=0x17` and `r8d=0`, which serializes ItemCollection raw2169 / nested command2 / theme23 / flag0 and submits via the common sender.
- Immediately after, callsite `0x14016D07C` invokes `0x140759B70`, which serializes TR Auction raw2170 / nested command4 GetAuctionInfo / no args and submits via the common sender.
- The optional pre-request child branch at `0x14016D03C..0x14016D05C` can be absent, but its null jump targets `0x14016D05F`, the first request builder callsite. Therefore the ItemCollection and TR Auction requests are part of Type47 activation once the TeamIndex gate passes; they are not guesses based on separate EventChannelRenewal UI builders.
- The Type47 AuctionResultBtn nested command6 remains a distinct later UI action. ArtDrawing's conditional ItemCollection Group23 request is a separate callsite from the activation-time Group23 request and from AuctionResultBtn.
- The previous statement that the activation method has no packet send is explicitly withdrawn. Static binary analysis only; no build, DB runtime or live Client test.


### R188607 Auction dialog child callback follow-through (2026-12-21)
- Auction dialog setup function `0x140184190..0x140184CEE` binds `CloseBtn` to handler `0x140185D10` and `BiddingBtn` to handler `0x140185E70`. This is a separate dialog after the root AuctionBtn controller-open action.
- `CloseBtn` handler `0x140185D10` opens/uses the ReadyPopup resource `gui3\\2025_Atelier\\Lobby\\2025_Atelier_AuctionReadyPopup.gui` through local UI helpers `0x140181510` / `0x140181800`, and resolves the `buyBtn` control; this CloseBtn callback itself is a local popup flow, not a packet request. Separately, AuctionAdmitBtn's dispatcher branch registers `buyBtn` with callback `0x140170D20`; clicking buyBtn sends TR Auction raw2170 / nested command10 AuctionRegist / no args (expected ACK11).
- `BiddingBtn` handler `0x140185E70` checks a manager map and point/state thresholds, then builds/opens a local bidding subdialog and registers its child `buyBtn` to callback `0x140189D10` on owner +0x2B0 at callsite `0x1401863B9`. The BiddingBtn parent handler itself is UI setup; the child callback is a separate request action.
- Root AuctionBtn itself is source-traced to the AuctionIsUse-gated local manager. The automatic TR Auction GetAuctionInfo request remains the one issued by Type47 activation method `0x14016CCC0` (raw2170/cmd4). A later AuctionResultBtn is separately raw2170/cmd6.
- Static Client-only analysis; no Release build, DB runtime or Live Client validation.


### R188607 AuctionReadyPopup buyBtn → AuctionRegist protocol traced (2026-12-21)
- The Type47 UI command dispatcher at `0x14016F6C0` compares `AuctionAdmitBtn` at `0x14016FDDD`; that action constructs/opens the Atelier AuctionReadyPopup, then creates a callback descriptor whose function pointer is `0x140170D20` and binds it to child control name `buyBtn` via helper `0x140181800`.
- The registered `buyBtn` callback `0x140170D20` obtains the Client network manager, initializes outer opcode `0x087A` (raw2170 TR Auction), writes nested command10, and submits through `0x1406E8F90`. No arguments are serialized. The already decoded TR Auction request/ACK dispatcher defines command10 as AuctionRegist with expected nested ACK command11.
- This is the ReadyPopup child-action request. It is separate from AuctionBtn root controller opening (AuctionIsUse setting gate, no packet), Type47 activation command4 GetAuctionInfo, AuctionResultBtn command6 AttendanceResult, and the separate Bidding subdialog buyBtn → AuctionJoin cmd12 (callback `0x140189D10`). Do not conflate these actions.
- The R188607 raw2170 capture handler already logs command10 and expected ACK11. It deliberately sends no response until authoritative Auction DB/schema/ACK payload is recovered. Static Client binary evidence only; no build/runtime/live Client test.


### R188607 Bidding subdialog buyBtn → AuctionJoin protocol traced (2026-12-21)
- `BiddingBtn` handler `0x140185E70` registers child `buyBtn` to callback `0x140189D10` at `0x1401863B9` on subdialog owner +0x2B0. This `buyBtn` callback is distinct from the ReadyPopup `buyBtn` callback `0x140170D20`.
- Callback `0x140189D10` updates local controller context and conditionally invokes `CNetClientManager::request_AuctionJoin` builder `0x140759C90` at `0x14018A24E`. Arguments are passed as `edx=[context+0xE0]` and `r8d=[context+0xEC]`, two Int32s. Their business meanings remain opaque; do not rename or hardcode them.
- The builder serializes outer raw2170 / nested command12 / two Int32 args (12-byte packet total including headers). Client receive parser expects nested ACK13; branch `0x1407BD33C` reads one Int32 result/status; nonzero→error callback slot+0x3338, zero→Join success callback slot+0x33A0.
- This creates three distinct, verified Type47/TR Auction operations: activation-time GetAuctionInfo command4; AuctionAdmitBtn ReadyPopup buyBtn AuctionRegist command10/no args; BiddingBtn subdialog buyBtn AuctionJoin command12/two Int32 args. AuctionResultBtn separately sends AttendanceResult command6.
- The existing R188607 raw2170 capture adapter already recognizes command12 and expected ACK13; it intentionally sends no ACK pending authoritative data/transaction/response semantics. Static Client binary evidence only; no Release build, DB runtime or Live Client test.


### R188607 ArtDrawing ItemCollection route correction (2026-12-21)
- `atelier_combinationshop.data` confirms `COLLECTION_TYPE=1`; when the controller +0x260 gate passes, ArtDrawing calls `0x1407592B0` with theme23/flag0.
- The builder writes outer opcode2169 directly into the Client packet buffer; inspected queue path preserves the packet bytes. R188607 receives raw2169 → logical2177 `ItemCollection_PROTOCOL`, not raw2161 → logical2169 TalesMarble.
- Request body: Int32 inner=2, Int32 theme=23, byte flag=0. Server `LobbyHandle.Handle_ItemCollectionProtocol` reads inner/theme and leaves the one-byte flag unused; theme23 takes the existing `CountOwnedCollectionTheme` → `PackedItemCollectionValueAck` path. The request is already handled by existing Server code.
- The Type47 activation method uses the same builder at `0x14016D06F` with the same arguments; activation-time and ArtDrawing-click requests are separate callsites but share the same ItemCollection Group23 contract.
- Withdraw the previous TalesMarble raw2161 classification and the associated DiceBoard FillGauge request/ACK mismatch as an explanation for ArtDrawing. Raw2161→logical2169 TalesMarble remains a separate mapping and was not emitted by this builder.
### R188607 LOGIN_OK TeamIndex patch withdrawn (2026-12-21)
- A source patch had passed TeamIndex 148 to `LoginUserInfo` and wrote it into a later 32-bit reserve after the couple block. Recalculation showed that this is not the UInt16 consumed into `CNetClientManager+0x9788`; it targeted the wrong field. The patch, the LoginTrafficManager overload call and the PartyUserInfo warning were fully reverted. The exact Server field/offset that supplies the Client gate remains unresolved. Do not reapply this change.


### Separate TalesMarble command2 ACK parser evidence (not ArtDrawing)
- The Client nested TalesMarble response parser `0x1407B14CE` reads four Int32 result fields and calls callback slot `+0x2ED0`; callback `0x1416360B0` requires field1=0 and uses field3 for a Client Type3 ItemDesc `+0xB0` lookup.
- This reverse-engineered branch belongs to the distinct logical `TalesMarble_PROTOCOL` path (R188607 raw2161 → logical2169). It is **not** the ArtDrawing request identified above, because the ArtDrawing builder writes raw2169 and Server resolves that to logical2177 ItemCollection. Keep this callback evidence separate; do not apply the DiceBoard FillGauge ACK mismatch to ArtDrawing.


### R188607 My Atelier individual reward capture and ACK contract (2026-12-21)
- Client resource `script/eventchannel/winter2025/atelier_myateliercollectiondata.data`: `CollectionGroup=23`, `GetRewardIndividual=true`, `DefaultTab=1`; TabData entry 1 has `CollectionType=187`. The page loader stores CollectionGroup in controller +0x26D4; vtable +0xB0 method `0x1401FEA30` calls the shared ItemCollection builder `0x1407592B0` with that group (Group23 read path).
- MyAtelier `GetBtn` is handled by dispatcher `0x1401FEA60`. It sends only when `[object+0x2718]==0`, gets opaque selected-row DWORD from object +0x2748, passes arg0=[+0x2748], arg1=0, flag=1 to builder `0x140759480`. Writer `0x1401FF56E` loads +0x2748 from selected row `[row+0x80]`; do not assign it ItemNum/reward meaning without proof.
- Builder `0x140759480` sends raw ItemCollection opcode2169 / nested command6 / two Int32 args / byte flag1. Body width is 13 bytes after outer opcode and before trailing sequence byte. This is a claim/action request, distinct from inner2 Group23 read.
- Client ACK dispatcher routes nested command7 to parser `0x1407BCAE0`, the `EVENT_REWARD_ACK` path. It reads status Int32; for success reads count Int32 then `count` pairs of Int32 values. Single result is forwarded via callback slot +0x3310; multiple results via +0x3318. Do not call this `EAT_MAP_ITEM_ACK`; that similar string belongs to another protocol.
- The shared Server `LobbyHandle.Handle_ItemCollectionProtocol` does not implement inner6. Without a special route, inner6 would fall through to its generic nonzero-theme branch and incorrectly emit ItemCollection ACK5. The new `ItemCollectionR188607Handle` intercepts only ProfileId R188607, raw2169, nested command6 before the generic switch; it logs args/flag/body shape and returns without ACK/DB mutation. It is included in AgentServer.csproj. Acceptance script `tools/tests/r188607_myatelier_itemcollection_reward_capture_acceptance.js` was added; source assertions were evaluated in-session, but the Node script itself was not run because external source download was unavailable, and no build/live test was performed.
- Outstanding before implementation: actual R188607 data source/procedure for CollectionType187 individual rewards, meaning of selected row `[+0x80]`/second argument, ACK7 status/count/pair semantics, and atomic reward grant/duplicate-claim rules. Do not fabricate reward records or ACK fields.

### R188607 Group21 Atelier refresh requests (2026-12-21)
- Client callbacks `OnRecvContentsMileageReceiveReward` and `onRecvMissionGiveRewardOK` both issue builder `0x1407592B0` with theme21/flag0: ItemCollection raw2169 / inner2 / theme21 / flag0. This is a post-notification refresh request, separate from initial Type47 Group23 and MyAtelier Group23.
- Atelier Collection Category is Group21 / CollectionType175. Existing Server `Handle_ItemCollectionProtocol` nonzero-theme path covers this request shape; no new handler required.


### R188607 PointGathering Client resource cross-check (2026-12-22)
- Checked the Research repo's Client resources: `essenpointgathering.txt`, defaultreward, levelup, levelupreward, levelupsource, logic_pointadd, step/special-step reward and charge files, plus Team PointGathering data.
- Main board resource schema includes event ID/type/source item/count, begin/end, using flag, bounds-over, reward limit, reward-check item and accumulated-point limit. Atelier row 82 is marked using and ends 2026-12-22 07:00 in the checked-in Client resource; rows 83–88 are separate historical boards. This is Client configuration only, not proof of current Server DB state or reward availability.
- The raw2184 adapter currently captures command0/2/5/7/9 and sends no ACK. Do not equate this with the older Competition Event PointGatheringMyInfo handler: that separate logical route reads UserPointGathering counters and emits PointGathering_MyInfoAck(pgNum, point, accPoint); no raw2184 Client parser/body equivalence has been proven.
- PointGathering is multi-table/data-driven (board lifecycle, default reward groups, level thresholds, reward/source items, point-add probability/ranges, step/special-step and charge rules). Do not fabricate one-row responses or infer the new protocol's persistence from the older two-counter table.
- Focused report: `reports/R188607/R188607_PointGathering_Client_Resource_Crosscheck.md`. Production Server behavior unchanged; no Release build, DB runtime, packet capture or live Client test.


### PointGathering PGNum82 vs PGNum87 distinction (2026-12-22)
- The Client resource contains distinct Atelier rows: PGNum82 is enabled through 2026-12-22 07:00; PGNum87 (Atelier Event Lottery Board) is disabled and ended 2026-02-11 06:00.
- The already-traced Type47 PPv2 selection is PGNum87. Do not substitute enabled PGNum82 into MissionBtn/LotteryBtn or force-enable PGNum87. The enabled row is not proof that the selected PPv2 board is active.
- Added the correction to PointGathering cross-check §6 and the Atelier Feature Request Matrix. Runtime resource/version and server schedule are still unverified.


### R188607 G01 acceptance workflow integration (2026-12-22)
- Added four existing focused Node acceptance scripts to `.github/workflows/r187237-room-compat-build.yml`: EventChannelRenewal raw request capture, PointGathering raw dispatch isolation, TR Auction raw dispatch isolation, and My Atelier ItemCollection command-6 reward capture isolation.
- These checks assert profile/raw-opcode interception before generic logical dispatch, request/ACK command associations, preservation of the shared opcode map, and fail-closed behavior (no fabricated ACK/DB writes) while the wire/data contracts remain unproven.
- The workflow remains `workflow_dispatch` only. The workflow was updated but not dispatched or executed in this turn; no CI pass, Release build or live Client result is claimed.


### R188607 Season Pass GetBtn, Reward ACK and UpgradeBtn Shop linkage (2026-12-22)
- Season Pass `GetBtn` sends raw outer 1000 with a 7-byte body: `PassKind:Int32`, constant byte3, `GroupIndex:Byte`, trailing byte0. R188607 `SeasonPassR188607Handle` intercepts raw1000 before the legacy logical switch for R188607 only, captures and sends no ACK/DB mutation. Client raw1743 is its distinct Reward ACK, not Season Pass UserInfo ACK raw1330. Existing logical1743 TX mapping routes to raw1653 for Standby Purchase; any future SeasonPass raw1743 response must use `SendAsyncRaw` and not change shared opcode translation.
- Season Pass Atelier resource: Kind19/Group1, 50 Free and 50 Plus levels; map IDs11962–12061 fully crosswalk to `essenrewardgroupdetail.fdNum`. Ticket rows: free132379, plus132380, CompetitionEventType34. Four detail reward rows use numeric types 200/500 and must not be presumed to be currencies before Client consumer/source proof.
- Reward ACK raw1743 parser is status + count + count×20-byte rows + one metadata block (two Int32, two bool-normalized bytes, two Int64, subCount, subCount×3 bytes). Correction to callback interpretation: `OnRecvNewSeasonPassUserRewardAck` at `0x14163E680` uses **metadata offset0** as local state key and **metadata offset4** as state value. It forwards the 20-byte row vector separately to downstream manager callbacks at vtable `+0x468` and `+0x508`; first two row Int32s are not proven to be that metadata key/value pair. Keep row field semantics opaque. Full report: `reports/R188607/R188607_NewSeasonPass_Client_DataAndProtocol.md` §§5,9,10.
- Season Pass `UpgradeBtn` is a distinct action from `GetBtn`. Client dispatcher `0x1401E7D50` resolves the selected offer descriptor from controller `+0xAF8`, builds a descriptor vector and calls generic Shop service `0x140ED19C0` with initialization flag true. This Shop initialization emits raw requests 1689 `SHOP_CATEGORY_REQ`, 806 `SHOP_DISPLAY_LIST_REQ`, 677 `SHOP_USER_BUY_COUNT_LIST_REQ`, and 1389 `SHOP_USER_WISH_LIST_REQ` if their local sent-state flags are not set.
- All four Shop requests already exist in the R188607 opcode table and Server dispatch: raw1689→logical1292 `ShopHandle.Handle_GetShopCategoryList`; raw806→logical1560 `ShopHandle.Handle_GetShopDisplayList` (six existing catalogue ACKs); raw677→logical75 `ShopHandle.Handle_GetUserBuyList`; raw1389→logical1767 `UnknownHandle.Handle_FFCF01` which returns `UnknownPacket3` with an empty Int64 wishlist ACK. No new Shop production handler or shared mapping was added. UpgradeBtn itself is not a purchase. ItemDesc/ShopDisplayNum mapping, later purchase callback/serializer and price/currency/inventory transaction still require tracing. Acceptance test now protects these mappings/routes.
- Manual workflow remains not executed in this turn. No Release build, live DB inspection, or live R188607 Client test is claimed.


### R188607 SeasonPassBtn UserInfo bootstrap and existing Server ACK path (2026-12-22)
- Continued from Type47's `SeasonPassBtn` child branch in Client dispatcher `0x14016F630` (string match `0x14016F8FD`). The branch invokes the V2 dialog interface `+0x8` method at `0x1401E4A40`; the method initializes the level view and calls raw UserInfo sender `0x14075A410` at `0x1401E55CE`.
- Client sender `0x14075A410` writes raw outer 1199 (`0x04AF`) and no application body bytes, then submits through `0x1406E8F90`; the TCP sequence byte is transport framing. This is the ordinary Season Pass UserInfo bootstrap, not GetBtn raw1000 / Reward ACK1743 and not UpgradeBtn Shop bootstrap.
- Main receive table raw1330 goes to `0x1406E5623`, which calls parser `0x1407BDEF0`. It reads status Int32 + row count Int32 then calls `0x1407C7F00` per row. Wire row: Kind Int32, Group Int32, two bytes normalized with `byte==1`, StartMs Int64, EndMs Int64, subCount Int32, then `subCount*3` bytes. Base wire size is 30 bytes. The parser stores each row in 0x30-byte internal memory, which is not a wire stride. Callback `+0x33A8` reaches `OnRecvNewSeasonPassUserInfoAck` at `0x14163E470`.
- Existing Server route is compatible at the outer protocol level: raw1199→logical1805→`CompetitionEventHandle.Handle_NewSeasonPassUserInfo`, which loads account rows and sends `NewSeasonPass_UserInfoAck`; logical1723 maps to raw1330 using normal `SendAsync`. Existing serializer writes status0, count and rows `(Kind i32, Group i32, FreeLvl byte, PlusLvl byte, StartMs i64, EndMs i64, subCount i32=0)`. This matches the Client parser's base layout for the zero-subCount case; no new Server handler or opcode mapping was needed.
- Corrected stale XML documentation in `NewSeasonPass_UserInfoAck.cs` from “Wire 1323” to R188607 logical1723/raw1330. Added `tools/tests/r188607_new_season_pass_userinfo_acceptance.js`, which checks the button/report linkage, RX/TX mappings, dispatch, row-field order, zero subCount and normal mapped SendAsync; wired it into the existing manual workflow.
- **Open data check:** the current SQL selects columns named `fdFreeSPRewardLvl` / `fdPlusSPRewardLvl` and serializes them as bytes, while Client interprets each as true only for byte value 1. The actual R188607 table definitions/representative values were not available in the inspected source/library in this pass. Do not coerce these values or claim numeric levels are valid flags without live schema/row evidence. Similarly, the server emits no three-byte subrecords; semantic/source mapping for those remains unknown.
- Updated reports: `R188607_NewSeasonPass_Client_DataAndProtocol.md` §11 and `R188607_Lobby_Event_Control_Separation_Type47.md`; updated `.ai/NEXT_TASKS.md` and this continuity note. Commits: `d0db3671b681c851ea38582fec4db067de45059d`, `040488475bc47cfbee75c223af920ce77ba3b696`, `e61062dba4bb78a199397e657b79f2e5c6d795c7`, `9370a021e1ebc09abf5732c32307c7848319e913`, `0b91b7528be5a3117c1602f78fbeb21e4a871042`, `243ff3eefabd7c5e8b25c366c831e85f3b729f07`, `94a8e13e4d6dbd785ec874acc671d244b7aad965`.
- Verification boundary: GitHub file readbacks only; the new Node test is wired but not executed, workflow remains manual, and no Release build, live DB inspection, packet capture or live Client test was performed.


### R188607 G01 Type47 root controls and Event Mission Status mapping correction (2026-12-22)
- Type47 MissionBtn root branch opens the 2025 Atelier Mission UI (constructor `0x14020FD30`, initializer `0x14020FF90`) and sends raw2184 / command0 / Int32 0 at `0x14021085D`. Mission GUI includes CategoryDlg, MissionDlg01–10, RewardDlg1–4, GetBtn and AllGetBtn; child-button packet paths are still open.
- Root GUI resource includes MissionBtn, CollectionBtn, PawnShopBtn, SeasonPassBtn, ExchangeBtn, AuctionAdmitBtn, AuctionResultBtn and ArtDrawingBtn. LotteryBtn code exists, but packed root resource string is `//LotteryBtn`; do not claim current root visibility/active reachability. CollectionBtn opens a distinct UI via `0x140202880`; ExchangeBtn uses generic UI key `0x4E2A`; PawnShopBtn uses key22/mode2. They are not interchangeable.
- SeasonPassBtn is traced to V2 page method `0x1401E4A40` and raw1199 empty-body UserInfo request; existing Server route raw1199→logical1805→UserInfo handler and logical1723→raw1330 ACK remains compatible for subCount0, with DB flag bytes/non-empty subrecords outstanding.
- Corrected OnedayMission_EventStatusAck.cs: R188607 request raw1123→logical205, success ACK logical1395→raw756, failed ACK logical1400→raw1625. The stale “Wire1985” comment was incorrect; raw1985 is Shop Display Date List ACK. Existing ACK body is still a provisional echoed Int32 group plus 23 zero bytes (27 body bytes). Client raw756 parser and the padded tail semantics remain unknown; no body modification or new DB behavior.
- This OneDayMission Status route is not assumed to be the same feature as Type47 MissionBtn raw2184/cmd0 or Lobby Quest raw1185/1412/1565.
- Added static test tools/tests/r188607_event_mission_status_wire_mapping_acceptance.js to the manual GitHub Actions workflow. It has not been executed; workflow has not been dispatched and no build/live Client test is claimed.


### R188607 G01 PointGathering config lineage and legacy-data boundary (2026-12-22)
- Type47 parent constructor callsite `0x14016C2ED` → loader `0x1402289A0` reads `EventChannelPPVer2Data.data` (ActiveIndex3; PGNum87/PuzzleKind37/HarvestType386). Child Mission constructor `0x14020FD30` → loader `0x140213AD0` at `0x14020FE8B` reads `EventChannelDailyMission.data` (ActiveIndex6; PGNum82/MissionType67/HarvestType386). These are distinct config paths. Mission initializer raw2184 command0 arg0=0 does not itself supply PGNum.
- Static Client PGNum82 step rewards: thresholds 10–130 map to groups11948–11960. No claim that these rows are currently backed by Server DB or can be used to implement rewards.
- Server repository has a separate legacy `CompetitionEventHandle.Handle_PointGatheringMyInfo` that reads `UserPointGathering(fdPoint,fdAccPoint)` and emits compact `PointGathering_MyInfoAck`. This is not the raw2184 command1 variable-record/nested-key ACK. Candidate cross-check only; no raw2184 server data/claim source was established, and no live DB schema was inspected.
- Detailed crosswalk: `reports/R188607/R188607_Type47_Mission_vs_PPVer2_PointGathering_Config_Lineage.md`. Raw2184 remains capture-only.

- Regression guard added to `tools/tests/r188607_pointgathering_raw_dispatch_acceptance.js`: the raw2184 adapter must not hardcode PGNum82 or PGNum87. The script remains wired to the manual workflow and has not been executed.


### R188607 G01 Mission RewardBtn / raw2184 command5 (2026-12-22)
- Mission secondary interface vtable `0x141CE54D8` slot +0x28 → dispatcher `0x140211CD0`; RewardBtn branch reads integer GUI property `rewardPoint` and calls raw2184 builder `0x140757410` at `0x14021204A`.
- Request body order: nested cmd5, arg0=Mission loader PGNum (original page object +0x1A0), arg1=integer `rewardPoint` property. The property meaning/runtime value remains open. Reward dialog resource is linked from `2025_atelier_mission.gui` to 2024 Nightmare reward dialog blob `2a7e2fc3579b0d2ff659b6c5b21ed50c2fa4bf2`.
- Incoming selector5 parser reads status/key/value, updates keyed Client record +0x0C and calls +0x30B0. Do not assume this selector is the ACK for outbound command5; expectedResponseCommand stays -1.
- Raw2184 Server capture now logs both Int32 args for 8-byte requests. No ACK/DB/reward implementation; see raw2184 protocol report §11.


### R188607 G01 Type47 Mission row GetBtn / AllGetBtn raw370 (2026-12-22)
- Mission row GetBtn callback `0x14020FC10` reads `[row+0x08]`, sends raw370 body `[Int32 9, Int32 rowKey]` via generic sender `0x1407015D0` (opcode write at `0x140701898`). Setup links the callback to the GetBtn child control.
- AllGetBtn dispatcher `0x14021205C` iterates ten row subobjects (+0x40..+0xD0, stride0x10); helper `0x14020FAB0` sends one request per row whose Client manager state lookup returns state2.
- Separate actions: bootstrap raw2184/cmd0; RewardBtn raw2184/cmd5; row GetBtn/AllGetBtn outer raw370. Do not conflate raw370 with raw1651/836/1851 MissionGiveRewardStep.
- Client opcode inventory raw66 failed/raw370 request/raw629 success. R188607 table has raw370→logical733 and logical840→raw629 candidates; neither explicit pair is in ApprovedRx/ApprovedTx. Broad test map includes all table rows. No production approval added.
- Logical733 currently invokes Mission.Handle_MissionGiveReward. It calls `usp_mission_GiveRewardEx` and returns no ACK if either result set is empty; for non-daily kinds it indexes `User.Mission.MissionInfo`. Ordinary mission user-info load excludes kind9. Generic AddChallenging may add kind9 to that dictionary, but Type47 page use of that path is unproven. raw66 Client failure and raw629 success parser/body remain unverified; no live DB procedure inspected.
- Report: `R188607_Type47_Mission_GetBtn_Raw370_Contract_Gap.md`. Static guard `tools/tests/r188607_type47_mission_claim_raw370_acceptance.js` is wired into manual workflow but unexecuted. No production change.

- Mission reward downstream Client callback endpoints: success 0x141726890 / wrapper 0x1415EB790; failure 0x1417269F0 / wrapper 0x1415EBFF0. Success receives a vector of 8-byte entries and keys the dispatcher tree from the upper DWORD; failure logs two DWORDs and looks up the second. These are consumers only, not traced raw629/raw66 receive parsers. See R188607_Type47_Mission_GetBtn_Raw370_Contract_Gap.md §8.


### 2026-12-22 — G01-001 Type47 gate source-order guard
- Re-read current R188607 gate evidence and Server source. LoginTrafficManager.LoginProcess loads persisted Competition Event party state before LoginUserInfo, then sends SendAlreadyJoinedAtLogin after LOGIN_OK.
- CompetitionEventHandle.LoadPartyOntoAccount obtains PartyType from TryLoadExistingParty; the login replay serializer writes status, PartyType Int16 and SubPartyType Int16. This packet is a later Client writer of CNetClientManager+0x9788, so a LOGIN_OK reserve-field patch is not justified.
- Added a static acceptance guard for login send ordering, persisted PartyType provenance, serializer field order, the profile-scoped diagnostic and the no-hardcoded-148/149 LOGIN_OK rule. Wired it into the existing manual workflow.
- Remaining evidence gate: actual R188607 login diagnostic and packet timing at the EventChannelBtn click. No production packet bytes, DB values, opcode mappings or handlers changed; no build or live-client result is claimed.


### R188607 G01-001 Type47 gate parameter provenance
- Added reports/R188607/R188607_Type47_Gate_Configurable_Parameters.md as the separate parameter record. It records Client gate bounds 147/150, accepted values 148/149, Atelier TeamIndex1=148, the exact UserCompetitionEventPartyInfo query and field provenance, plus login send ordering and unknown live values.
- Client Research source revision: 9be91d63932e102f3f6e887f44d81dd665279d94; eventchannelgameroomui.data blob 59292289933525e04f2045dc4351014e89d68094; eventchannellistinfo.txt blob dc0c791fc8dc394cb2e49cf7dbb3dd3521e8e3c6.
- The parameter report distinguishes Client constants from persisted Server state and does not claim that the live PartyType equals TeamIndex1. It preserves unresolved DB values and packet timing.


### G01-001 database evidence boundary
- Read database/reference-dumps/README.md. The supplied main tr_game_db dump is only a Git LFS pointer (object SHA-256 0777dd38e1bfa7884d05abf82eb3d3a7f5f82439f265d2390d94b5e1d0a08076; declared 175,143,181 bytes), not accessible SQL content.
- The 2026-09-23 log DB dump contains eight log-table definitions and no row data; it is not evidence for UserCompetitionEventPartyInfo or EssenCompetitionEventSubParty. The make_db file only creates databases.
- Added this boundary to the Type47 gate configurable-parameter report. Party table schema, indexes and actual values remain unknown; no legacy 2021 schema was substituted.


## 2026-12-22 — G01 Type47 native selector and second activation guard (latest)

- Research script/eventchannellistinfo.txt row 2025Atelier,45,47 has catalogue order 45 and Event Channel type 47. Do not treat 45 as the type. The selector population function 0x1410620D0 loads the selected record's type DWORD from +0x40 and passes it to 0x141059540; type 47 enters branch 0x141059CD0 and sets Lobby state 9. The type-keyed factory table separately maps key47 through 0x14105941E → 0x14105ACA0 → CTRWinterChannel2025Dlg constructor 0x14016BB50.
- Type47 activation 0x14016CCC0 has two independent guards: first 0x140D3F510 requires CNetClientManager+0x9788 between 147 and 150 (148/149); next virtual +0x18 target 0x140D3FFF0 requires [dialog+0x30] non-null and bit1 at [UIRoot+0x18]. Failure calls virtual +0x10 to deactivate before continuing to request construction.
- Functions 0x14081BB70 and 0x14081BE2F set bit1 on UI child objects after traversal/geometry checks. This suggests a UI layout/child-processing marker, but exact identity to the activation's root pointer is still not proven.
- Type47 sends raw2169 Group23 and raw2170 command4 only after both guards. Same-connection raw2170 command4 capture means both guards passed and activation reached its first request stage. Absence is ambiguous.
- Latest server instrumentation commit 6b5da090c2f5a5587af742b406329dbbb986d550 adds ConnectionId and Session to R188607 PartyType resolution/writer logs and raw2170/raw2184 captures. It does not change packet bytes, PartyType or ACK behavior. The static acceptance script was extended, not executed.
- Next test uses one connection correlation chain: PartyType resolution → all PartyJoin/PartyUserInfo writers → EventChannelBtn → raw2170 command4. If command4 appears, move to response/UI initialization; if absent, distinguish the two local guards from selector/transport using runtime Client logging. Do not force PartyType.
- No Release build, Actions run, live DB inspection, or live Client/Server click test has been performed.


## 2026-12-22 — G01 Type47 root-GUI loader path (latest correction)

- Type47 constructor 0x14016BB50 stores exact root path gui3/2025_Atelier/Lobby/2025_Atelier_Lobby.gui at dialog +0x1C8 (constant 0x141CD99D8, length 0x2E).
- After PartyType 148/149 passes, 0x140D3F510 invokes 0x1413E1CA0, whose embedded diagnostic identifies CTRUserInterface::loadGUI. Result pointer is stored at [dialog+0x30]; null returns early at 0x140D3FC5F. PartyType failure skips the loadGUI call entirely.
- On success the Client sets root +0x208, applies root geometry via 0x1400E90F0 -> 0x1416D82D0, and binds/looks up optional children TeamGauge, Sylinder, SelectMode, EventMatchTime and TeamName. Root and two referenced 2024 Nightmare child GUI files exist in Research revision 9be91d63932e102f3f6e887f44f81dd665279d94; their presence is not proof of installed resource completeness.
- 0x1416D82D0 propagates geometry but does not directly set root bit1. Other UI traversal blocks set bit1 on nodes after rectangle comparisons; exact root-node identity remains unproven, so name the state only as an unnamed flag at [UIRoot+0x18].
- If 0x140D3FFF0 returns false, caller checks fallback [dialog+0x58] -> [fallback+0x10] -> bit1; it may call the deactivation virtual or return via epilogue. Either way it does not reach 0x14016CD22 and sends no parent activation requests.
- Same-connection raw2170 command4 means PartyType passed, root load returned a pointer and the root-state predicate passed. No command4 capture remains ambiguous. With Client debug logs, distinguish PartyType failure (no loadGUI call), explicit CTRUserInterface::loadGUI failed! and successful load followed by a false root-state check.


## 2026-12-22 — G01 Type47 second-guard bit provenance

- Full .text scan of R188607 EXE found two direct OR-immediate stores of mask 0x2 at object +0x18: 0x14081BB70 and 0x14081BE2F. Both are in UI-node traversal/rectangle-condition routines, but dynamic object identity with [dialog+0x30] is not proven.
- Type47 root geometry helper 0x1416D82D0 tests mask 0x100, distinct from 0x2, and does not directly set 0x2. The initializer calls it after loadGUI but no direct root mask-0x2 write is present in the traced initializer.
- Keep the root-state flag unnamed; no Server setting is established. Next exact static trace is the dynamic root object's virtual +0x110 callback and whether it reaches either mask-0x2 setter.


## 2026-12-22 — G01 root bit setter caller and possible update-order dependency

- The second mask-0x2 setter at 0x14081BE2F is in 0x14081BBD0 and is called by 0x140ADE1A0 at 0x140ADE227 during a broader UI-manager update sequence.
- Both setters condition bit0/bit1 updates on UI-object state and rectangle comparisons. The exact root object identity is still unproven.
- Type47's rectangle helper invokes root virtual +0x110 but uses mask0x100; no direct mask0x2 write appears in the traced root initializer.
- Possible timing issue: Type47 second guard may execute before the UI-manager update processes the root. Hypothesis only. Continue with the root virtual +0x110 target and root registration path; do not implement Server-side workaround without proof.


## 2026-12-22 — G01 root descriptor and no-reuse proof (latest)

- Atelier root GUI record has parent index -1, class Dialog, d8=0, d9=1. Parser 0x1416EC020 zero-initializes the 0x158-byte descriptor, stores no parent pointer +0x118, and assigns it as document root. Descriptor initializer 0x1416DC2D0 and decoder 0x1416E6E70 do not set +0x110.
- Generic factory 0x1416DC600 checks +0x110 first and therefore takes new-object branch for this root. It writes object key back to descriptor +0x110 only after creating object. Root serialized data cannot select reuse.
- Type2 Dialog factory 0x140194C60 calls common control constructor 0x1416D6820. The constructor sets root +0x18 = 0x2 after zeroing it, before registration. Concrete vtable +0x110 is a no-op; +0x40 subcontrol setup does not clear the bit. d9=1 reinforces/preserves it.
- Withdraw §15's update-order idea. Fresh Atelier Dialog already satisfies the second gate under the traced constructor path. If raw2170 command4 remains absent, prioritize PartyType and loadGUI log evidence, not a frame-update patch.

## 2026-12-22 — G01 raw370 Mission row-claim guard

- Client evidence: Type47 Mission row `GetBtn` and `AllGetBtn` issue outer raw370 with body `[Int32 9, Int32 rowKey]`; AllGetBtn sends individual requests for Client state-2 rows. See `R188607_Type47_Mission_GetBtn_Raw370_Contract_Gap.md` §§1–3.
- Reconfirmed that broad translation may route raw370→logical733 to `Mission.Handle_MissionGiveReward`, which invokes `mission_GiveRewardEx` before its kind-9 in-memory dictionary update. Kind-9 hydration and the active DB transaction are unproven.
- Added `Type47MissionRowClaimR188607Handle` as an R188607-only raw-wire guard for kind9. It captures body shape/rowKey and candidate raw629/raw66 IDs before logical dispatch; no ACK, stored procedure, reward grant or state mutation occurs.
- No change to `R188607OpcodeTable`, explicit allowlists, logical enums, generic ACK serializers or SQL. raw370→733/raw629 remain unapproved candidate mappings; raw66 remains absent from the profile map.
- Added the handler to the AgentServer project compile list and extended the focused raw370 acceptance test to assert fail-closed behavior and interception order.
- Verification boundary: GitHub source update only. No tests, Windows Release build, live DB inspection or live R188607 Client test is claimed.

**Next G01 evidence work:** trace raw629/raw66 receive parsers and identify the authoritative kind-9 reward/progress data source and atomic claim boundary. Do not enable ACK or promote mappings until those contracts are proven.

## 2026-12-22 — G01 capture diagnostics use consistent connection/session identity

- Added `ConnectionId` and connection `Session` to EventChannelRenewal raw captures (726/799/1070/1227/1579/1797/1811), My Atelier ItemCollection inner6, Season Pass GetBtn raw1000 and Stock Exchange raw2168 capture/reject logs.
- PointGathering raw2184 and TR Auction raw2170 already emitted the same fields; the new Type47 Mission raw370 kind-9 guard also does. This permits correlating G01 traffic from one socket/session even when several feature protocols are exercised.
- Do not infer that legacy EventChannelRenewal requests are generated by a 2025 Atelier control; that Client association remains unproven.
- Added focused acceptance assertions to each affected capture test. The manual workflow is still not run, no Windows build or live Client/DB result is claimed.

## 2026-12-22 — G01 My Atelier Group23/CollectionType187 correction

- Confirmed the Research resource crosswalk: `atelier_myateliercollectiondata.data` has CollectionGroup 23 and tab CollectionType 187; group catalogue row `fdGroup=23,fdType=187`; itemlist has 80 matching fdType187 ArtDrawing rows. fdType23 has three rows for the distinct Inferno group. The schedule strings are `2023-06-01 00:00:00` to `2027-09-13 06:00:00` (`yyyy-MM-dd HH:mm:ss`); the Client resource does not specify timezone or boundary inclusivity.
- Added R188607-only `MyAtelierGroup23R188607Handle` matching raw2169/inner2/group23/flag0 exactly. The DB query uses `fdType=187` after mapping, preserving the existing owned-avatar join and `fdUse=1` predicate.
- Reuses existing `PackedItemCollectionValueAck` inner5. The new route executes before the separate inner6 individual-reward capture and before generic logical dispatch; other profiles and groups remain unchanged.
- Added static acceptance coverage and a manual-workflow step; expanded the separate configurable-parameters report, G01 status report, feature matrix and worklog.
- Live DB row count, inner5 Client parsing/display, GitHub Actions, C# Release build and live Client behavior remain unverified.

## 2026-12-22 — G01 TR Auction runtime data gap

- Research `eventchannelauction.data` at main revision `9be91d63932e102f3f6e887f44d81dd665279d94` selects Entry2 for Atelier and contains GUI paths plus raw integer `JoinWaitTime=5`, `BiddingTime=10`, `BreakTime=5`; units are not declared. Entry1 is a different legacy Dimension UI with BiddingTime30.
- `eventchannelauctionresult.data` contains GUI paths only. These two resources do not provide current Auction state/time, time epoch, attendance rows or settlement records.
- Client ACK5 parser shape is status:Int32, conditional optional:Int64 for status1/6, state:Int32, time:Int64. State/time roles are established; enum, optional value and time unit/epoch are not. ACK7 is status/count/25-byte rows; business/data source remains unknown. See Bootstrap Trace §29.
- `TRAuctionR188607Handle` remains capture-only. Do not synthesize ACK5 from static timing settings or local wall clock, and do not return empty ACK7 rows without authoritative data.

## 2026-12-23 — G01 My Atelier Group23 ACK5 and count semantics

- Client EXE SHA-256 `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`: ItemCollection ACK inner5 parser at `0x1407BC551` reads status:Int32 then value:Int32; status zero calls vtable `+0x3308` → `0x14163CC80` → `0x1401209F0`. The downstream visual binding is not named.
- Server `PackedItemCollectionValueAck` writes inner5/status0/value in the parser's order. The new Group23 adapter reuses it.
- Existing `GetOwnedRenewalCollectionIds` uses `DISTINCT i.fdID` and documents fdID as the MapAddItemNotify CollectionNum. Group23 Type187 resource has 80 rows with 80 unique fdID values; the dedicated Group23 scalar now counts distinct fdID rather than duplicate inventory instances.
- Invalid user number or SQL failure now withholds ACK5 and logs `ackSent=false`; a successful no-owned-item query still returns status0/value0.
- Extended the Group23 acceptance script and parameter/status reports. Other ItemCollection groups, generic handler, opcode tables and other profiles remain unchanged. No Windows build, deployed DB query or live Client run is claimed.

## 2026-12-23 — G01 TR Auction state and synchronized clock crosswalk

- Client EXE `trgame_unpacked(1).exe`, SHA-256 `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`: `CTRNetEventHandler::onRecvServerTime(const __int64 &,bool)` is at `0x1415CE570`, vtable `+0x2F0`. It forwards Server Int64 to Clock sync `0x140ECD890` via Clock manager `0x140ECD820` (`0x1428F02A0`); offset refresh threshold is 100 ms.
- Server time protocol: raw762→logical716 request; `ClientConnection` calls `LobbyHandle.HandlePingTime`; active handler sends `DateTimeOffset.UtcNow.ToUnixTimeMilliseconds()` via `PingTime`; TX logical1287→raw1926. `PingTime` serializes the Int64. The separate `eServer_GET_SERVER_TIME_ACK` using `Utility.CurrentTimeMilliseconds()` is not called by this active handler.
- Auction ACK5 callback writes optional Int64 to manager +0x18 and state/time to +0x20/+0x28. State mapping: 1 AuctionStart, 2 countdown, 3 BattleState7, 4 AuctionResultWait, 5 AuctionResultEnd; unknown values fallback to BattleState7. State2 `time` is compared against synchronized clock and shown as MM:SS. Optional +0x18 is used by another timer consumer against the same clock; business meaning remains unknown.
- Thus Auction `time` and the optional value are deadline-like Unix-epoch-millisecond values in the Client's synchronized Server-time domain. This does not identify the authoritative Auction phase schedule or deadline source. Keep raw2170 capture-only; do not convert GUI duration integers 5/10/5 to timestamps.
- Full provenance/consumer chain is in `R188607_EventChannelRenewal_Bootstrap_Trace.md` §31 and `R188607_PointGathering_Configurable_Parameters.md` §13; status/matrix linked.

## 2026-12-23 — G01 Atelier Category Group21/CollectionType175 refresh adapter

- Client category resource `script/eventchannel/winter2025/atelier_collection_category.data` (Research main `9be91d63932e102f3f6e887f44d81dd665279d94`, blob `b4175e65528d38bb091671dc4defe2776e642a3e`) defines CollectionGroup21, CollectionType175, schedule `2025-12-09 00:00:00`–`2027-06-11 05:00:00`, and the Category UI paths. Timezone/boundary semantics remain unspecified.
- Catalog row `fdGroup=21,fdType=175`; resource itemlist has 33 active fdType175 rows and 33 unique fdID CollectionNum values. fdType21 contains only three unrelated legacy rows. Rank table fdItemRank134/135/136/137 maps to 1/3/5/10 points respectively; exact source SHAs and all item rows are in configurable report §14.
- Client callbacks `OnRecvContentsMileageReceiveReward` and `onRecvMissionGiveRewardOK` issue `0x1407592B0` with theme21/flag0: raw2169/inner2/group21 refresh. This is distinct from My Atelier Group23 initial read and My Atelier inner6 reward claim.
- Added `AtelierCategoryGroup21R188607Handle` for exact logged-in R188607 raw2169/inner2/group21/flag0, mapping CollectionGroup21→CollectionType175, counting distinct owned active fdID values, and reusing existing inner5/status0/value ACK. Invalid user/DB failures withhold ACK.
- Inserted before inner6/generic dispatch, added explicit project compile include, focused Node acceptance and manual-workflow step. Group23 adapter, Generic LobbyHandle, opcode table, other profiles and reward claims remain unchanged.
- No Node execution, Windows Release build, deployed DB query, GitHub Actions run or live Client display/refresh test is claimed.

## 2026-12-23 — G01 OneDayMission Event Status parser and fail-closed selector guard

- Client binary SHA-256 9b7526b6b2bc49864e47cada8111c84923b9246c8d8dff4382358b241713057a4; Research main 9be91d63932e102f3f6e887f44d81dd665279d94.
- Request builder 0x140703250 writes raw1123 (0x463) then Int32 selector6 and calls send helper 0x1406E8F90.
- Raw756 receive branch 0x1406CFC4D parses type:Int32/value:Int32/flag:Byte/valueA:Int64/valueB:Int64/UInt16 length/string bytes through 0x140761FA0 and 0x1406BC330, then calls CTRNetEventHandler slot252. Fixed minimum body is 27 bytes.
- Callback 0x1415EC610 accepts type3 or 4–6 and type6 conditionally enters a special UI update path at 0x1413CC990. Raw1625 branch reads signed Int16 before slot253; failure semantics are unresolved.
- Corrected prior interpretation: existing Server body group+23 zeros is parser-sized (type6/value0/false/Int640/Int640/empty string), but its response values are not authoritative and type6 can trigger special UI behavior.
- Added OneDayMissionEventStatusR188607Handle to intercept only logged-in R188607 raw1123/selector6 before logical205. It logs connection/session and schema, sends no ACK, performs no DB lookup, and withholds malformed matching frames. Other profiles/selectors keep their existing path.
- Updated ACK serializer comments without changing any bytes; updated existing Event Mission Status acceptance script to protect the parser schema and fail-closed route. The existing workflow already runs that script.
- Added protocol report and separate Client resource parameter inventory. No SQL, opcode map, logical enum, generic handler behavior or other group was changed. No Node execution, GitHub Actions run, Windows build, deployed DB check or live R188607 Client validation is claimed.


## 2026-12-23 — G01 PointGathering Parent/Mission selector values

- Research repo main revision `9be91d63932e102f3f6e887f44d81dd665279d94` re-read the two resources: PPVer2 blob `554b99e1cdf11ab114a4cb92739d4beb857b9578` selects ActiveIndex string `"3"`, entry3 (Atelier prefix, HarvestType386, PuzzleKind37, PGNum87); DailyMission blob `a888ce1f0d510fb910494b4290567e756b5f76c9` selects ActiveIndex string `"6"`, entry6 (Atelier prefix, MissionType67, HarvestType386, PuzzleKind33, PGNum82).
- Cross-checked the master row blob `f62921377038b36405ef7127f72ade33885e6770`: PGNum82 has fdUsing=true and raw end `2026-12-22 07:00:00`; PGNum87 has fdUsing=false and raw end `2026-02-11 06:00:00`. Timezone and end-boundary inclusion are not supplied.
- Added parameter report §16 with source paths/revisions/blob SHAs, field values/types, separate parent/child callsites, UI/protocol/DB/gameplay impact and unresolved semantics. Cross-linked the lineage and G01 status reports.
- No production code, SQL, opcode mapping or ACK behavior changed. No tests/build/Actions/deployed DB/live Client run is claimed.


## 2026-12-23 — G01 checkpoint: visible EventChannelBtn binding remains unresolved

- Research `9be91d63932e102f3f6e887f44d81dd665279d94`, `gui/lobby/lobby.gui` blob `e953f3c82345410055149b2c73b13e2387805e8d`, 97,865 bytes: two visible `EventChannelBtn` entries at byte offsets 2363 and 51103 are ImageButton records; offset 61477 is an image-resource reference; `NewImg2025_Atelier` at 97754 is a visual Image record. No readable action/callback/command token or `LobbyBtn` binding was found.
- The native `CTRLobbyUI` dispatcher has a literal `EventChannelBtn` comparison at VA `0x141242FC5`; it does Lobby-state cleanup then calls `0x14164B5B0`, the mode-label/type helper. No direct `openEventChannel` callback or packet send is established from this branch. Setup resolves `SubLobbyFrame/EventChannelBtn` and stores the pointer at `CTRLobbyUI+0xEC8`, but this does not link either serialized ImageButton to that dispatcher.
- The generic `LobbyBtn` → `CTRNetPlayManager::openEventChannel` path is separate and conditional; no evidence binds either visible ImageButton to it. Catalogue row `2025Atelier,45,47` and the downstream Type47 factory/activation path are independently established, not proof of the root click edge.
- Channel Info collision remains distinct: raw1463 → logical1811 → Channel Info handler → Server serializer raw350 body `[1,0,0,0]`; Client raw350 parser not verified. Raw1811 → logical3006 is the separate EventChannel user-point request with ACK raw1277 and a profile raw-wire capture guard.
- Activation discriminator: a same-connection/session raw2170 command4 proves both Type47 local guards and the Atelier root load were passed; without it, use PartyType resolution/writer and Client loadGUI diagnostics to distinguish the failure stage. Fresh Dialog construction sets root bit2 before registration; do not revive the withdrawn UI-frame timing theory.
- No production code, ACK, database, opcode map or Client configuration was changed by this documentation correction. Static Client/resource inspection and GitHub source readback only; no test, Release build, runtime DB, Actions or live Client run.


## 2026-12-23 — G01 root EventChannelBtn resource inventory revalidated

- Re-read Research repository Vaelith7K/TalesRunner-R188607-Server-Research at main revision 9be91d63932e102f3f6e887f44d81dd665279d94 using its complete recursive tree (5,560 entries, not truncated). gui/lobby/lobby.gui (blob e953f3c82345410055149b2c73b13e2387805e8d) is the only tracked file under gui/lobby/; no callback/GUI sidecar is present in that directory.
- Decoded the full GUI blob again: EventChannelBtn at offsets 2363 and 51103 are ImageButton records; offset 61477 is a resource filename occurrence; NewImg2025_Atelier at 97754 is an Image record. No readable OnClick/Click/Command/Action/Callback/Script/Message/Notify token occurs in the blob.
- Revalidated script/eventchannellistinfo.txt blob dc0c791fc8dc394cb2e49cf7dbb3dd3521e8e3c6 exact row 2025Atelier,45,47; 45 remains catalogue order and 47 remains Event Channel type.
- Conclusion is limited to the checked-in root GUI directory/resource. It does not prove the native registration source is absent from the Client executable or that the button is inert. Keep EventChannelBtn click → selector unresolved and distinct from GoToPark_169. No production code, opcode, packet, DB, or configuration changed.
- Next proof target remains native control-registration/callback dataflow or a runtime trace correlating an actual EventChannelBtn click with selector/type-47 activation and the same-session PartyType/loadGUI/raw2170 logs.


## 2026-12-23 — G01 native EventChannelBtn lookup and dispatch

- Client binary SHA-256 reverified: `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`.
- Native Lobby initialization resolves `SubLobbyFrame/EventChannelBtn` at `0x14123CCB4` through GUI lookup helper `0x1416D72A0`, storing the returned control pointer at object offset `+0xEC8`.
- Native control-name dispatch routine `0x141242760–0x1412440AA` compares the exact `EventChannelBtn` string at `0x141242FC8`; the matching branch performs local Lobby cleanup/state refresh and has no direct `openEventChannel` or `CTREventChannelLoader::loadFile` call in its observed direct call sequence.
- This does not prove the event-system registration edge from the resolved control pointer to the name-dispatch routine or selector opening. Do not treat this as live click proof or route the button to GoToPark.
- Full evidence: `reports/R188607/R188607_EventChannelBtn_Native_NameDispatch_Trace.md`. `.ai/NEXT_TASKS.md` and `.ai/AI_WORKLOG.md` were updated.
- No production code, ACK, SQL, opcode map, or runtime configuration changed. No build or live Client test was performed.
- Next: trace the GUI event-registration bridge for `CTRLobbyUI+0xEC8` and selector population; otherwise obtain a click-correlated runtime trace on one connection/session.


## 2026-12-23 — G01 EventChannelBtn native child-dialog proof

- Client `trgame_unpacked(1).exe` SHA-256: `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`.
- `SubLobbyFrame/EventChannelBtn` is resolved via `0x1416D72A0` at `0x14123CCB4`, stored at `CTRLobbyUI+0xEC8`. RTTI identifies the exact-name branch at `0x141242FC8` as `CTRLobbyUI::onButtonClick`.
- The EventChannelBtn branch invokes child manager `CTRLobbyUI+0x2C70` with mode 2. Its child `+0x10` loads `gui\\lobby\\LobbyChannelDlgEvent.gui` through `0x141061BC0`; mode 2 invokes the loaded root's vtable `+0x8` with true. Native EventChannelBtn branch → Lobby Channel child dialog activation is statically proven.
- Still open: visible ImageButton→native event registration; selector row creation/data binding; selected-row callback; selected Event Channel type → Type47 factory/manager. Do not treat the root-dialog proof as a completed visible click-to-Type47 path.
- Separate `NpcMatchModeChannelBtn` control is resolved at `CTRLobbyUI+0xEF8` and has its own `onButtonClick` ID branch. Research `LobbyChannelDlg_init.data` sets `NpcMatchMode="0"`; Client stores it at object `+0x28` but the semantics are unknown. Detailed parameter provenance: `reports/R188607/R188607_Lobby_Channel_Selector_Configurable_Parameters.md`.
- Client parser for `EventChannelListInfo.txt` is loaded into global `0x142B40AD0`; exact Research row `2025Atelier,45,47` remains control ID/order/type. Parser virtual calls used later are not yet mapped to selector row materialization.
- Corrected caller context: `CTRNetPlayManager::openEventChannel` at `0x14164CF00` is reached via a direct chain from `CTRLogoIntroUI::onEndIntro` at `0x1412546A0`, not a proven selector row click. Keep that link unresolved.
- Reports: `R188607_EventChannelBtn_Native_NameDispatch_Trace.md`, `R188607_Lobby_Channel_Selector_Configurable_Parameters.md`, plus updated Control Separation and Foundation Audit. Canonical WORK_REGISTRY and NEXT_TASKS were corrected; AI_WORKLOG has the detailed entry immediately above this continuity append.
- No Server source, opcode, SQL or runtime config changed. No build, runtime DB, Actions or live Client test was performed.


## 2026-12-23 — G01 TypeID47 transition and Farm control exclusion

- Reverified Client EXE `trgame_unpacked(1).exe` SHA-256 `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`.
- Immediately after EventChannelBtn activates the `LobbyChannelDlgEvent.gui` root, it invokes custom descriptor loader `0x1410620D0` on `CTRLobbyUI+0x2C80` with EDX=1. Loader reads 0x28-byte descriptors, resolves GUI control names, reads TypeID from each record's first DWORD, creates via `0x141059330` and stores TypeID/control associations in child context +0x20.
- Factory map `0x14105950C` maps TypeID47 to the `CTRWinterChannel2025Dlg` class through `0x14105ACA0` / constructor `0x14016BB50`; RTTI base is `CTREventChannelDlg`. Type47 callback +0x08 is PartyType gated at 0x140D3F510; bounds 147/150 accept 148/149.
- Type47 vtable +0x90 `0x14016E8F0` retrieves active Lobby Channel child context and dispatches ID47 to `0x141059540`. Case `0x141059CD0` resolves ID47 registry object/control, sets Lobby state `+0xF40=9` and stores ID/object at context +0x20/+0x28. The exact meaning of the state and exact UI action invoking slot +0x90 remain unnamed.
- Generic callback method `0x140D483F0–0x140D486A4` also retrieves the active child context and dispatches runtime DWORD `[callbackObject+0x124]`; owner/control identity is unresolved. Candidate only, not a proven selector row click.
- Negative cross-check: strings `EventBtn1`–`EventBtn5` and name handler `0x1410E2F30` belong to RTTI class `CTRFarmUIEventDlg` (CompleteObjectLocator `0x14266A0F8`, TypeDescriptor `0x142962398`). They are Farm UI and must not be reused as `LobbyChannelDlgEvent` row IDs. The separate `NpcMatchModeChannelBtn` path and `0x1410629C0` remain separate.
- Research snapshot lacks `gui/lobby/LobbyChannelDlgEvent.gui`; therefore actual child descriptor contents, TypeID47 row presence, visible control registration, and selected-row invocation remain unproven. Catalogue row `2025Atelier,45,47` is corroborating metadata, not proof of the missing child descriptor.
- Full technical evidence: `reports/R188607/R188607_EventChannelBtn_Native_NameDispatch_Trace.md` §§11–13; parameter record §8 of `R188607_Lobby_Channel_Selector_Configurable_Parameters.md`; Control Separation and Foundation Audit appendices.
- Updated `.ai/NEXT_TASKS.md` and `.ai/AI_WORKLOG.md` after the previous G01 checkpoint. No Server code, opcode, SQL or runtime config changed; no tests/build/Actions/DB runtime/live Client test was performed.
- Next: acquire/recover the actual LobbyChannelDlgEvent GUI descriptor or trace its live runtime resource; map custom-control descriptor TypeID47 to concrete GUI control ID, then find the input/control callback that dispatches TypeID47 or invokes Type47 vtable slot +0x90. In parallel retain same-session PartyType/loadGUI/raw2170 logging as the activation discriminator. Never patch LOGIN_OK or force 148/149.


## 2026-12-23 — G01-001 selector evidence boundary corrected

- Reconciled the Control Separation summary against the later native disassembly trace. The old summary incorrectly joined three independent facts into a fully confirmed EventChannelBtn → Type47 row-selection path.
- Corrected `reports/R188607/R188607_Lobby_Event_Control_Separation_Type47.md`: native `CTRLobbyUI::onButtonClick` branch → mode-2 `LobbyChannelDlgEvent.gui` child activation is statically proven; the descriptor loader and TypeID47 factory/virtual context route are statically present; actual child descriptor contents, TypeID47 presence in that child, visible ImageButton registration and selected-row callback remain unproven.
- Confirmed the Research `main` recursive tree is complete at 5,560 entries and does not contain `gui/lobby/LobbyChannelDlgEvent.gui`. Catalogue row `2025Atelier,45,47` remains independent metadata, not descriptor evidence.
- Added `tools/tests/r188607_eventchannelbtn_selector_evidence_acceptance.js` and wired it into the manual compatibility workflow. It is a static documentation/evidence-boundary regression guard; it does not claim runtime UI validation.
- No production handler, packet serializer, opcode mapping, LOGIN_OK field, SQL, database behavior or Client configuration changed. No local Node test, GitHub Actions run, Windows Release build, deployed DB validation or live Client click test is claimed.
- Next G01-001 work: recover the exact child GUI resource (or installed-client equivalent) and trace the visible button/row event-registration and TypeID47 invocation edge; correlate effective PartyType and raw2170 command4 on one live session without changing LOGIN_OK.


## 2026-12-23 — Type47 Feature Matrix and gate provenance reconciled

- Corrected `R188607_Atelier_Type47_Feature_Request_Matrix.md`: the native EventChannelBtn child-dialog path and the downstream TypeID47 descriptor/factory/context architecture remain separate evidence edges; the missing selector GUI/row callback still prevents a completed visible click-to-Type47 claim.
- Replaced the stale term `TeamIndex gate`. The activation comparison reads `CNetClientManager+0x9788` and accepts 148/149 via strict 147/150 bounds, followed by loaded-root predicates. Resource `TeamIndex1=148` is a distinct room UI parameter and is not the gate operand.
- Refreshed `R188607_Type47_Gate_Configurable_Parameters.md` Server revision and Blob SHAs to current branch HEAD `ec4d47c6932048c70d0cd3b5e130dfae62123825`: LoginTrafficManager `807b1c…`, CompetitionEventHandle `b86830…`, PartyUserInfo serializer `e4ed26…`, LOGIN_OK serializer `ddbeca…`.
- Added acceptance assertions that reject reintroduction of the TeamIndex-gate conflation or a completed click-path claim in the Feature Matrix.
- No runtime PartyType, LOGIN_OK bytes, PartyUserInfo body, DB data/schema, opcodes, handlers or Client config changed; no build, DB runtime or live Client test is claimed.


## 2026-12-23 — Active NEXT_TASKS stale selector claim removed

A final active-queue consistency scan found that the dated G01-001 paragraph in `.ai/NEXT_TASKS.md` still carried two superseded statements: it described the native EventChannelBtn branch as cleanup-only and called catalogue selection → Type47 construction/activation proven. The active paragraph now reflects the later disassembly: native handler branch → mode-2 child-dialog activation/descriptor loader is statically proven; the visible ImageButton registration remains unresolved; catalogue row metadata and TypeID47 factory/class/context capability are separate evidence; the actual child descriptor, row population and row-click → TypeID47 invocation remain unproven. Older chronological investigation notes are retained as historical entries, with their superseding corrections appended below them.


## 2026-12-23 — raw350 Channel Info receive dispatch traced

- Client opcode manifest confirms raw350 `eServer_CHANNEL_INFO_ACK` → logical2055; main receive-dispatch table entry for opcode350 calls `0x140793E00` at branch `0x1406E4273`.
- Direct handler `0x140793E00` does not consume its supplied packet cursor using `0x1402DF230`; it updates the pending callback/container at manager `+0x97E8` and invokes callback interface `+0x6618` vtable `+0x21E0`. Adjacent raw364 handler `0x140793F60` is a contrast that does use the packet reader for fixed-width reads.
- Existing Server `GetOfficialCompetitionOpenTime_ACK` serializer still writes four Int32 values `[1,0,0,0]`; no Client semantic interpretation/validation was established, so no serializer change was made.
- raw1463 Channel Info request→logical1811 remains separate from raw1811 Event Channel Get User Point request→logical3006/raw ACK1277. The latter stays on its existing raw-wire capture route.
- Added `tools/tests/r188607_channel_info_raw350_dispatch_acceptance.js` and a workflow step to guard this evidence boundary and preserve the unchanged Server body. This source test was not executed; no Actions, build or live Client test ran.


## 2026-12-23 — USERPOINT_VER2 mapping and receive parser reconciled (G01)

- Corrected raw/logical crosswalk: request raw1127→logical1924; ACK raw364→logical1010. Previous reversed wording was wrong.
- Server ClientConnection routes logical1924 to LobbyHandle.Handle_GetUserPoint; that handler reads one Int32 point type, then uses usp_requestUserPoint for normal types and sends GetUserPoint(type,total,current) as logical1010 (TX profile→raw364).
- Client raw364 handler 0x140793F60 reads three u32 fields, uses the first as a CGameUserPointManagement key and stores the following pair in the map at current-user+0x98a8, then invokes callback interface slot +0x21e8.
- Client builder 0x14070AE80 writes internal identifier1924 and three u32 values; caller 0x141404CBF is event0x193 and is not proven to be StockExchange. Server consumes only the first request field; two trailing values remain unresolved.
- StockExchange MyPoint reads keys 0x4b1 and 0x4b2, but no open/refresh callsite proves it requests them through USERPOINT_VER2. StockExchange outer2168 / command20 stays separate.
- Added tools/tests/r188607_userpoint_ver2_stockexchange_separation_acceptance.js and a manual workflow step; not executed in Node or Actions. No production handler, ACK, opcode map, SQL, migration or config changed.


## 2026-12-23 — raw1463 Channel Info sender attributed to RoyalRumble UI (G01 boundary)

- Followed direct callsite `0x140D0890F` to Client builder `0x1407296B0`; it is reached via helper `0x140D08260`.
- All three direct UI wrapper callers of that helper (`0x140D07CE2`, `0x140D07E1F`, `0x140D07F5F`) construct descriptors with `CoopDlgBack` and GUI paths under `gui/lobby/RoyalRumble/` (`Lobby_RoyalRumble_Main.gui`, `Lobby_RoyalRumbleGuide.gui`, `Lobby_RoyalRumbleGuideDlg.gui`). The known raw1463 send context is therefore RoyalRumble UI, not evidence for EventChannelBtn or TypeID47.
- Builder serializes an Int32 vector count followed by u32 elements. The identified helper call appends a single u32 value 0, giving count=1/value[0]=0 after outer raw1463.
- Existing Server handler reads one Int32 only (the count) and does not consume the value element before queuing raw350. The runtime effect is unknown; left handler and ACK serializer unchanged.
- Added this distinction to the Control Separation report and active NEXT_TASKS; expanded the raw350 static guard to reject accidental re-attribution to EventChannelBtn/Type47.
- The callback interface object behind raw350 manager+0x6618 vtable+0x21E0 remains unidentified. No production code, opcode, ACK, SQL, DB data or config changed. No Node test, Actions, build or live Client test ran.


## 2026-12-24 — G01 callback-binding research frontier checkpoint

- Client SHA rechecked: `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`.
- New script API registration xrefs: `allocCommandID` → `initGameScript` callsite `0x1418ABDEC`; `setCommandID` → `initGameVRScript` `0x1418B6731` and `initGUIScript` `0x1418B85D3`; shared indirect registration slot `0x141C67950`. This proves API registration only, not EventChannelBtn use.
- False trails already closed: New Alchemist `CTRLobbyUI+0xC90`; PC Room `+0xDD0`; Trading Item Rate `0x140132050`; generic broadcaster/layout candidates. Full reasons and exact next addresses are in `R188607_EventChannelBtn_Callback_Binding_Research_Frontier.md` §§4–6.
- Resume at wrapper targets `0x1418AE1F0`, `0x141BD2FE8`, `0x1418B94F0`, then map `0x141C67950` and search actual GUI-script/resource calls. Do not repeat the excluded branches without a new direct xref.
- This checkpoint is being committed to GitHub with the report and active task queue. No production behavior or DB/config changed; no build/runtime test claimed.


## 2026-12-24 — G01 command-ID API and GUI button dispatch traced; prior checkpoint corrected

- Corrected prior API map: `setCommandID` is registered only at `initGUIScript` callsite `0x1418B85D3` (callable implementation `0x1418B66F0`, adapter `0x1418B94F0`). `0x1418B6731` is its error path referencing `setCommandID(%d, ) : cannot find gui control.` at `0x141F8BBD0`, not registration. `0x141BD2FE8` is a VCRUNTIME `memcmp` thunk, not the API adapter. Both API registrations use Boost.Python `scope_setattr_doc` import `0x141C67950`.
- `allocCommandID` implementation `0x1418A9CF0` maps command names to stable integer IDs through manager `0x14022EB10`; existing names return node+0x40, missing names allocate through counter+0x88 and helper `0x14191F940`.
- `setCommandID(controlId, commandName)` obtains `CGUIManager` from `0x141702710` (RTTI/vtable confirmed; initializer `0x141702060`), resolves a control through manager tables +0x50/+0x78, requires control flag 0x100 at +0x18, resolves command name and writes the resulting ID to control+0x54.
- `CCommandManager::fireOnCommand` routine `0x1419D20B0` resolves command IDs and target-ID vectors then calls target vtable slot+0x08. A GUI-side virtual path exists in `CGUIFrameButton` (vtable `0x141F61800`, slot+0x78 target `0x1416D9780`) and calls `fireOnCommand` from `0x1416D97DD`.
- This connects script command-name binding to generic GUI button command dispatch, but does not yet establish EventChannelBtn's actual control ID, its `setCommandID` call, target object, or any link to `CTRLobbyUI::onButtonClick`. RTTI distinguishes `CCommandTarget` from `CTRCommandTarget`; do not assume identity.
- Resume at `0x140132B40` GUI control factory/record mapping, `CGUIFrameButton+0x78` path `0x1416D9780`, `CCommandManager::fireOnCommand` `0x1419D20B0`, and its registered target map/vector. Full correction and proof boundary are in the frontier report §§2 and6.


## 2026-12-24 — G01 CCommandTarget table separated from click-listener routing

- Re-read CCommandTarget constructor/helper disassembly. `IntTRUserInterface` ctor `0x1413E09B0` calls `CCommandTarget` ctor `0x1419D1C50`; ctor assigns target ID at +0x08 and calls `0x1419D2370(manager, &id, this)`. Helper grows manager vector at +0x40/+0x48/+0x50 and stores the target pointer at slot `(id & 0x7fff)`. Dtor `0x1419D1D00` clears that entry and releases the ID/ref state.
- This proves `CTRLobbyUI` primary object is registered in the CCommandTarget registry at offset 0. It is not a listener-vector insertion. `fireOnCommand` invokes target virtual slot+0x08, not root `onButtonClick` slot+0x28.
- Root primary vtable `0x141EFB498`: slot+0x08 → `0x141028F40`, EXIT command ID0x385; slot+0x28 → `0x141242760`, `CTRLobbyUI::onButtonClick`/EventChannelBtn. `IntTRUserInterface` default slot+0x28 `0x14002F620` forwards the event descriptor's first DWORD to target slot+0x08. Preserve this two-stage distinction.
- Reclassified all located direct uses of `0x140031440`: `0x1400308AD/E9` originate in `Capture::RenderJobCharacterExt` (vtable `0x141CB5840`, COL `0x14259DAA0`, TypeDescriptor `0x1429209A0`) via `0x1400305D0`; `0x14100DD1A–DD89` are geometry/rect notifications to children +0x60/+0x68/+0x70/+0x78; `0x1412DBEC0` is CTRObjectView layout. No discovered use proves primary Lobby click dispatch.
- `CTRCommonUIBase` ctor `0x141025540` calls `IntTRUserInterface` then initializes the +0x100 subobject using `0x140FC0F20`; that nested object's role/RTTI and any listener-registration side effect remain the next concrete target. `IntTRUserInterface` ctor itself has no observed direct push of primary `this` into the generic broadcaster vector.
- Full frontier report §§8–10, current task queue and worklog carry the exact distinctions. No production Server code, protocol, SQL, DB, config, build/test or live client behavior changed/claimed.


## 2026-12-24 — G01 RTTI resolves nested BottomBar and secondary listener interface

- RTTI COL/CHD for `CTRCommonUIBase` constructor's `this+0x100` shows helper `0x140FC0F20` constructs `CTRBottomBarDlg` (primary vtable `0x141EC2F38`, COL `0x142660910`, TypeDescriptor `0x14295ED68`) and its secondary subobject at +0x10. This is a nested CCommandTarget/UI child, not a listener manager for the root.
- `CTRLobbyUI` COL `0x142672540` / CHD `0x1426722A8` establishes `IUserInterfaceListener` at +0x10, while primary `CTRCommonUIBase`/`IntTRUserInterface`/`CTRCommandTarget`/`CCommandTarget` are at offset 0; PC Room `CGUIButtonEventNotify` remains +0xDD0.
- The secondary vtable at `CTRCommonUIBase+0x10` (`0x141EC9180`, COL offset 16) has slot+0x28 `0x140029BC0`, which is a no-op `ret 0`; `IntTRUserInterface` secondary table `0x141D04018` has the same no-op slot. Primary `CTRLobbyUI` slot+0x28 remains `0x141242760`. Therefore a click registration must store primary `CTRLobbyUI*` or an adapter that forwards to it, not merely the +0x10 secondary interface pointer.
- Updated frontier report §11 and current NEXT_TASKS/CONTINUITY with this correction. Next step is the primary pointer/adapter insertion or post-constructor owner store in root GUI setup around `0x14123C0A0–0x14123E3C4`, using lookup helper `0x1416D72A0` and retained control `CTRLobbyUI+0xEC8`.


## 2026-12-24 — G01 EventChannelBtn path lookup and generic button factory are not callback binding

- Full disassembly of path resolver `0x1416D72A0` confirms it parses path components and searches existing child-tree vectors; helper `0x1416D6C70` compares child names, `0x1416D6D40` and `0x1416D6E10` search alternate integer attributes. Lobby call `0x14123CCCF` returns the EventChannelBtn control pointer and stores it at `CTRLobbyUI+0xEC8`; the resolver does not write button+0x208 or command+0x54.
- Generic factory `0x140132B40` calls `CGUIButton` base constructor `0x1416D44B0`, installs `CGUIFrameButton` vtable `0x141F61800`, initializes +0x270/+0x278/+0x280/+0x288, then calls parent attach `0x141703A10`. The attach routine stores parent pointer at button+0x80, links child into parent+0x78 vector/list, and invokes button slot+0x40.
- `CGUIFrameButton+0x40` implementation `0x1416F32F0` uses button+0x50 control ID to resolve GUI control via CGUIManager and writes auxiliary object refs +0x278/+0x280/+0x288; it does not set +0x208. Base CGUIButton ctor initializes +0x208 to null.
- In the inspected root init region, the two explicit +0x208 stores are exclusively PC Room: `0x14123DCE5` for `PcRoomOnBtn`, `0x14123DD5C` for `PcRoomOffBtn`; both write `CTRLobbyUI+0xDD0`. EventChannelBtn lookup only writes `CTRLobbyUI+0xEC8`.
- Resume with the input/event bubbling path from `CGUIFrameButton` parent +0x80 / parent tree `SubLobbyFrame`, using `0x141703A10`, `0x140132B40`, `0x1416F32F0`; identify actual parent vtable and trace its callback/forwarding to primary Lobby vtable slot+0x28. Full boundary in report §§12–15. No production Server/protocol/SQL/DB/config changed; no build/test/runtime claim.


## 2026-12-24 — G01 keyboard-bubbling path separated from EventChannel click

- Re-read the primary `CTRLobbyUI` vtable. Slot +0x68 is thunk `0x1401F4690`→`0x1413E0C30`; this handler checks key value `0x1B` (Escape). Slot +0x78 is `0x141028F70`, which checks `0x7A` and logs the exact `CTRCommonUIBase::onKeyUp` context string at `0x141EC8760` (source line 111). These root callbacks are keyboard input, not `onButtonClick` at slot +0x28.
- `CGUIButton` slot +0x68 (`0x1416D9700`) and +0x78 (`0x1416D9780`) pass their event args to parent `button+0x80` through the corresponding parent vtable slots when flag 0x20 is set. This confirms keyboard-event bubbling only; it does not prove a click edge to root +0x28.
- `CGUIFrameButton` slot +0x28 (`0x1416F3290`) delegates to optional helper +0x270 at its +0x28; without helper it clears the output descriptor. Slot +0x30 (`0x1416F32C0`) similarly delegates +0x30. Base `CGUIButton` slot +0x28 (`0x1414A81A0`) also clears an output string; it is not the visible click handler.
- Classified `0x14036E600` owner-store path as `CTRSelectShopMainPopupDialog` (direct caller `0x140375A87`, RTTI `.?AVCTRSelectShopMainPopupDialog@@`). Classified `0x1400EAD90` as creating `CTRCapsuleMachineV2ItemInfoDlg` (primary vtable `0x141CD1240), with nested YesNo/Gift dialog vtables; its `0x1400EAD13` dispatch call is not Lobby binding proof.
- Updated the frontier report and G01 NEXT_TASKS. No production Server/protocol/SQL/DB/config changes; no source test execution, Actions, Release build or live click test.
- Resume at actual mouse/button input methods `CGUIFrameButton+0x98`=`0x1416D4EC0` and `+0xE8`=`0x1416F3700`; inspect their callers and map the resulting dispatch to primary Lobby vtable slot +0x28. Do not repeat keyboard, PC Room, BottomBar, New Alchemist, Trading Item Rate, or Capsule item-info candidates.


## 2026-12-24 — G01 mouse-click event path and callback/command/owner routes

- Windows input message handler `0x141702C30` maps left-button down `0x201→event2`, left-button up `0x202→event3`, double-click `0x203→event4`. The earlier temporary statement that left-up maps to 4 was corrected; event4 is double-click.
- Mouse dispatcher `0x141703280` hit-tests the current GUI manager/control and invokes the button's slot+0x48. `CGUIButton` slot+0x48 is `0x1416D4740`.
- Event3 branch `0x1416D4B14` clears pressed state, validates the pressed control ID, re-hit-tests, invokes the per-button callback vector through `0x1416DA030`, passes `(commandID=+0x54, controlID=+0x50)` to the associated `CGUIControl+0x78` at `0x1416D9780`, and finally invokes the optional owner `+0x208` with event3 if non-null.
- The per-control callback vector is at `+0x1E0`; `0x1416D9F80` appends a binder record and `0x1416DA030` iterates/calls stored callback objects at virtual slot+0x10. The native name binder `0x1412480A0` resolves a control name via `0x1416D6C70`, then appends the binder with `0x1416D9F80`.
- Existing root named registrations are confirmed but apply to nested Lobby child managers only: `0x141246E50` binds GoBuff, GoEveryDay, GoItemLottery, Close under `this+0x2E28`; `0x141247170` binds Yes, SkipBtn, TutorialBtn_01 under `this+0x2E78`. No EventChannelBtn binding appears in these root registration routines.
- `CGUIButton+0x80` in event3 is an associated `CGUIControl`, not the Lobby UI root. `CGUIControl` RTTI is `.?AVCGUIControl@@` (vtable `0x141F60B78`, COL `0x14268E868`). Its slot+0x78 `0x1416D9780` bubbles the command/control pair to its own parent when flag0x20 is set; otherwise it falls back to CCommandManager `0x1419D20B0`, which targets virtual slot+0x08. This remains separate from root `CTRLobbyUI::onButtonClick` slot+0x28.
- The optional owner `+0x208` is an additional independent event callback route. EventChannelBtn's owner remains unassigned in checked root-init stores; only PC Room stores were found there.
- Updated the frontier report §§19–21 and replaced the active G01-001 next step. No production Server/protocol/SQL/DB/config changes; test source not executed; no Actions, Release build or live Client click test.
- Resume at the exact GUI resource/parser/control ID link for `SubLobbyFrame/EventChannelBtn`: decode the ImageButton descriptor's numeric ID, resolve it through `CGUIManager` tables `+0x50/+0x78`, then inspect its runtime callback-vector `+0x1E0`, command ID `+0x54`, associated-control parent chain, and special owner `+0x208`. Keep the three mechanisms separate and require the specific EventChannelBtn object identity before making a callback claim.


## 2026-12-24 — G01 EventChannelBtn runtime ControlID and CommandID setter boundary

- Decoded the first DWORD in Research gui/lobby/lobby.gui's EventChannelBtn ImageButton record as ControlID=0. GUI parser 0x1413E206E passes the descriptor DWORD to resolver 0x1416DC600; ImageButton factory 0x140132B40 treats zero as runtime allocation, uses the GUI-manager generation/free-slot allocator, creates the frame button and registers it through 0x141703A10. Do not try to derive a fixed numeric ID from the resource. The nearby 0x14440 is geometry.
- Confirmed setCommandID(controlId,name) implementation 0x1418B66F0, registered from initGUIScript at 0x1418B85D3; successful resolution writes the command ID to control +0x54. allocCommandID implementation 0x1418A9CF0 is separately registered from initGameScript at 0x1418ABDEC. No EventChannelBtn call or binding was found in the checked Research snapshot. This bounded absence does not exclude an omitted installed script.
- Command route through associated CGUIControl+0x78 → CCommandManager dispatch targets slot +0x08; it is not the primary CTRLobbyUI::onButtonClick slot +0x28. The per-button callback vector +0x1E0 and special owner +0x208 remain independent and unresolved for EventChannelBtn.
- Updated G01 frontier, Control Separation cross-reference, active NEXT_TASKS, and the evidence-boundary acceptance guard. No production Server, opcode, ACK, SQL, DB row or runtime config changed. Static test source updated only; no Node test, Actions, Release build, DB check or live Client test is claimed.
- Resume from Frontier §22: acquire the loaded EventChannelBtn runtime object and generated ControlID, then inspect that same object's callback vector, final command and owner fields. Do not repeat fixed-ID extraction from the static GUI or infer click routing from the CCommandTarget slot.


## 2026-12-24 — G01 Type47 local Trading Post and Mission counters; ACK boundary

- Traced Type47 activation `0x14016CCC0`: after PartyType/root-state gates it calls local Trading Post initializer `0x1401708B0` at `0x14016CDBD`, then submits raw2169 Group23 at `0x14016D06F` and raw2170 command4 at `0x14016D07C`, then calls local Mission counter initializer `0x140170690` at `0x14016D084`. Local display functions are not ACK callbacks and are not gated on waiting for those responses.
- New source report: `reports/R188607/R188607_Atelier_TradingPost_Configurable_Parameters.md`. Research path `script/eventchannel/winter2025/atelier_tradingpostdata.data`, blob `97ddbc43cd8d4e17364da50ae22e2b26a53d8f38`, revision `9be91d63932e102f3f6e887f44d81dd665279d94`. TabInfo rows: (Type101, ConsumeItem132291, ConsumeCondition100), (Type102, ConsumeItem0, ConsumeCondition1700), (Type103, ConsumeItem132307, ConsumeCondition100). Native record mapping strongly supports +0x30=ConsumeCondition and +0x2C=ConsumeItem.
- Helper `0x140CBF310`: condition100 reads Client inventory quantity for item keys 132291/132307; condition1700 replaces ConsumeItem=0 with constant key2 and reads Client NetClientManager +0x96F0. The semantic label/unit and Server source for key2 remain unknown. Type101/102/103 are not semantically assigned by the inspected count caller.
- The initializer attempts Count1–Count3 on the Type47 root. Checked Research root/Sylinder/TradingPost GUI blobs do not show these names; missing controls are skipped. This is a resource/code mismatch pending installed-resource/runtime verification, not proof of root open failure. The separate Mission counter reads local Mission record field +0x30 for states 2/5 and writes MissonCount; status labels remain unknown.
- Server check: raw2169 Group23 → CollectionType187 ACK5 is a separate My Atelier collection read. Raw2170 command4 remains capture-only without authoritative Auction data; its missing ACK may leave Auction state unavailable but is not proven to block root activation. No server/opcode/ACK/SQL/DB/config change made.
- No Node acceptance test, GitHub Actions, Windows Release build, deployed DB test or live R188607 Client test was run. Continue from Frontier §23 and the separate parameter report.


## 2026-12-24 — Critical timing correction: selector GUI is preloaded at Lobby initialization

Do not wait for EventChannelBtn click to set the first resource breakpoint. CTRLobbyUI constructor 0x14123C0A0 resolves ChannelModeDlgBase at 0x14123CA1F; if present, it initializes the child manager at 0x14123CA60. Manager setup calls 0x141061BC0 at 0x14122E8C2, resolving gui\\lobby\\LobbyChannelDlgEvent.gui and storing the root pointer at child-context +0x10. EventChannelBtn mode 2 later calls 0x14122EA70 to show the cached root; it does not load the file again. ChannelBonusBase is a separate layout/optional child anchor, not the manager gate.

Resolver null has multiple possible sources: provider/open-read failure, non-TRGUIDescFile type, version [+0x15C] > 6, null internal descriptor pointer, or non-Dialog resolved object. Do not call it file-not-found without a runtime/index diagnostic. The actionable capture sequence begins during Lobby entry at 0x14123CA1F/0x14123CA60 and 0x14122E8C2, then resolver 0x1413E1CA0 and child +0x10; only afterward observe click mode 2 and the descriptor loader.

Full address/source record: Frontier §28 and Native NameDispatch Trace §14. Installed resource/runtime evidence is still missing; the installed Client failure branch is unverified.


## 2026-12-24 — TypeID47 useCompetitionEvent gate; corrected singleton ownership

The settings tree searched by TypeID47 is member +0x93C8 of the CNetClientManager process-wide function-local static singleton returned by 0x14003B050 at global address 0x142A9C6E0. RTTI confirms CNetClientManager: vtable 0x141D78038, CompleteObjectLocator 0x1425D3D60, TypeDescriptor 0x14293CE20, exact name .?AVCNetClientManager@@.

GS:0x58 and current-thread +0x2C are MSVC static-initialization epoch bookkeeping around guard 0x142A9C6D0; they are not the settings object's storage. First-use path zeroes 0xADA0 bytes at 0x142A9C6E0, calls constructor 0x1406C4AC0, registers static destruction and completes the guard.

TypeID47 reads key useCompetitionEvent (VA 0x141CD8B38) from CNetClientManager+0x93C8. Its associated value string is passed to imported CRT atoi at 0x1410591A5 via IAT 0x141C67320, and the predicate accepts only atoi(value_string)==34 decimal (0x22) at 0x141059287. The same manager map has another useCompetitionEvent reader at 0x140160F43 and an ATTENDANCE_TEST_MODE reader at 0x1400C35A0. These are read callsites, not the map's setter/provider.

The exact setting string and source that populates the manager map remain unknown. Do not set a guessed value or change Server behavior. Resume by tracing code/resource/packet paths that populate CNetClientManager+0x93C8, then capture RCX string/EAX/AL and factory registry/constructor state. Exact references: Frontier §29, Native Trace §§15–16, Selector Configurable Parameters §9.


## 2026-12-24 — Raw193 ServerSetting ACK is the producer of TypeID47's Client setting map

Client raw193 receiver 0x1406CBC90 resets CNetClientManager+0x93C0, reads count:Int32, reads key/value strings via a 16-bit byte-length helper, inserts them into the manager map, and sets +0x93D0 when complete. This is the same +0x93C8 settings tree read by TypeID47 useCompetitionEvent. R188607 maps raw193/logical1200 for initial settings and raw1201/logical2021 for changed settings.

Server ServerSettingHolder.BuildClientSettingPacket sends all tblserversettinginfo rows whose fdOnlyServerSetting is false before LoginUserInfo and PartyUserInfo. The Server does not seed useCompetitionEvent; competitionEventOn is a separate key seeded with OnlyServerSetting=true. If useCompetitionEvent is missing or server-only, the Client parser leaves the key absent and the TypeID47 lookup falls back to "0", failing atoi(value)==34. The actual deployed row/value has not been queried; do not assert absence or set 34 by guess.

The suspected raw1201 writer mismatch is closed: WriteAnsiFixed_intSize writes a 16-bit length and TRAnsi byte encoding like WriteBIG5Fixed_shortSize; the name is misleading. Existing Server packet count/operation fields are Int32 as expected. No packet builder patch is justified.

Resume from same-login correlation: tblserversettinginfo row / OnlyServer flag → outgoing raw193 pair → Client +0x93D0 / +0x93C8 map entry → atoi 0x1410591A5 / predicate AL 0x1410592DA → TypeID47 factory. Detail: Selector Parameters §10, Frontier §30, Native Trace §17.


## 2026-12-25 — G01 cached ServerSetting snapshot and per-login diagnostic

Server Setting data is loaded once during Form1.Init before LoginTrafficManager.Init. ServerSettingHolder.LoadServerSettingInfo reads DB settings and builds DBInit.GameServerSetting; each login sends that cached byte array. The ServerSettingManager.EditSetting path updates the DB and refreshes its grid only, not the in-memory holder or cached packet. Restart AgentServer after changing/creating useCompetitionEvent or changing its only-server flag.

A new R188607-only login log marker TraceR188607Type47ServerSetting runs immediately before the cached settings send and records: state Missing/ServerOnly/ClientVisible, exact loaded value, fdOnlyServerSetting, Client-visible settings count, profile/connection/session, logical1200/expected raw193 and cached packet byte count. It reflects the startup-loaded snapshot, not a live DB query or Client receive. Resume with that log, then correlate Client raw193 parser 0x1406CBC90, map-complete +0x93D0, TypeID47 predicate 0x1410592DA and factory.

The main tr_game_db_utf8mb4.sql remains only a 134-byte LFS pointer in the accessible workspace; its 175,143,181-byte payload is not mounted. The supplied log dump is a separate tr_game_db_log schema and is not evidence about tblserversettinginfo.


## 2026-12-25 — G01-001 raw193 producer/consumer regression boundary

- Revalidated active branch HEAD `2fee0cec5c4ec982d0a4c2a2c5f4d2d6f519c18d` and the exact source blobs for `Form1.cs`, `ServerSettingHolder.cs` and `LoginTrafficManager.cs`.
- Extended `tools/tests/r188607_type47_gate_source_order_acceptance.js` so its static assertions cover AgentServer startup loading ServerSetting before LoginTrafficManager, `tblserversettinginfo(fdKey,fdValue,fdOnlyServerSetting)`, raw193's Client-visible filter and field layout, the separate Server-only `competitionEventOn` default, no guessed `useCompetitionEvent` seed, and the profile/session-correlated `TraceR188607Type47ServerSetting` emitted before sending the cached packet.
- Added source provenance for the diagnostic blob and regression boundary to `R188607_Lobby_Channel_Selector_Configurable_Parameters.md` §10.9; updated the active task note. No production code, DB row, opcode, ACK or Client configuration changed.
- **Verification boundary:** GitHub source readback only. The Node test was not executed; workflow dispatch is manual and there are no workflow runs/status checks attached to the inspected HEAD; no Windows build, DB query, raw193 capture or live R188607 Client test was performed.
- **G01-001 remains open:** obtain one same-session runtime correlation of Server setting snapshot → transmitted raw193 pair → Client map completion `+0x93D0` / `+0x93C8` → `atoi`/AL result → TypeID47 factory, together with PartyType writes and raw2170 command4. The installed selector GUI / loaded descriptor remains unavailable in the checked Research snapshot; continue from Lobby-init resolver `0x1413E1CA0`, child context `+0x10`, and EventChannelBtn runtime click identity rather than repeating the static control-ID analysis.

## 2026-12-25 — G01 Type47 activation / feature-response boundary and source-acceptance results

- Revalidated active branch HEAD 5d169a195ee221611e19c0165fc4b1263da32cbf before this documentation update. No production C# handler, opcode table, ACK serializer, DB row or config value changed in this milestone.
- Corrected R188607_Atelier_Type47_Feature_Request_Matrix.md: current R188607 raw2169/inner2/group23/flag0 is intercepted by MyAtelierGroup23R188607Handle before the generic logical switch; it maps Group23→CollectionType187, counts distinct fdID and sends the existing ACK5/status0/value. Type47 activation and ArtDrawing use the same builder/body, so both are covered by the same route. Group21→CollectionType175 and inner6 individual claims remain separate. The older statement that the generic LobbyHandle route handled Group23 is superseded.
- Static Client evidence places local Type47 initialization and raw2169 Group23/raw2170 command4 sends inside activation method 0x14016CCC0, after the PartyType/root gates. Group23 ACK5 is a scalar collection-count response; Auction command4 ACK5 carries Auction state/time. Neither is shown as a prerequisite to constructing/rendering the parent page. raw2184 command0 is from the child Mission/Lottery path. Do not invent a bootstrap ACK from these feature contracts.
- Executed exact test bodies in the functions V8 runtime using an in-memory fs/path shim populated from GitHub-read branch files: r188607_itemcollection_group23_type187_acceptance.js, r188607_tr_auction_raw_dispatch_acceptance.js, r188607_pointgathering_raw_dispatch_acceptance.js and r188607_event_channel_capture_acceptance.js; all passed. r188607_type47_gate_source_order_acceptance.js also passed after normalizing a multiline method-signature assertion. This is not Node CLI, Actions, C# Build or live Client/DB verification.
- Appended the parent-vs-feature response boundary to Feature Matrix and Control Separation reports; strengthened Group23 test so it rejects the superseded generic-route description and checks Group23/Group21/inner6 dispatch order. Updated NEXT_TASKS.
- Remaining: G01-001 still needs the installed selector resource/resolver/runtime callback and same-session raw193/PartyType/raw2170 proof. G01-002 still needs the true parent selector handoff and any other page-bootstrap request/callback; no Group23/Auction response is evidenced as page-open trigger. G01-003/004 data schemas, reward/persistence and atomic claim rules remain open.
## 2026-12-25 — G01 static acceptance baseline

At the verified source snapshot `4549815dabc9d6d9b956a5aa4106a6edabe9c70c`, all eight G01-focused static acceptance scripts passed: Type47/ServerSetting, Group23→187, TR Auction dispatch, PointGathering dispatch, EventChannelRenewal capture, My Atelier inner6 reward capture, TR Auction server-clock domain, and EventChannelBtn selector evidence boundary. Each exact test body ran in a V8 harness with an in-memory fs/path shim backed by GitHub-read files from this branch. This is not Node CLI, GitHub Actions, C# build, DB or live Client verification.

Resume from actual installed Client selector GUI/root-resolution and runtime callback evidence at Lobby initialization, then correlate raw193 receive/map complete/+0x93D0/atoi and effective PartyType in one Client session. Do not infer a page-open ACK from feature-data response contracts or invent a useCompetitionEvent row/value.

## 2026-12-25 — Lobby GUI path-prefix / root identity follow-through

A complete whitespace-stripped base64 decode of Research `gui/lobby/lobby.gui` (Research main `9be91d63932e102f3f6e887f44d81dd665279d94`, blob `e953f3c82345410055149b2c73b13e2387805e8d`) produced 97,865 bytes, matching the Git tree file size. ASCII and UTF-16LE scans found two `EventChannelBtn` ImageButton names, a third filename substring, distinct `GoToPark_169` records, and no `SubLobbyFrame` / `SubLobby` literal. The native initializer nevertheless calls `0x1416D72A0` with `SubLobbyFrame/EventChannelBtn` and stores the return at `CTRLobbyUI+0xEC8`.

This is **not** a proven resolver failure. The missing first component means we must identify the RCX object/root supplied at `0x14123CCB1`, determine whether its runtime child tree is identical to the serialized Lobby root, and observe the first and second component lookups. Keep this tree lookup distinct from ChannelModeDlgBase's child-manager preload and the separate resource provider resolver `0x1413E1CA0` for LobbyChannelDlgEvent.gui. GoToPark_169 remains a separate Park ImageButton. Frontier §32 / Native Trace §19 is the next frontier.

## 2026-12-25 — G01 root path identity and eight-test acceptance result

Research `gui/lobby/lobby.gui` was fully decoded from a whitespace-stripped base64 payload at Research main `9be91d63932e102f3f6e887f44d81dd665279d94`, blob `e953f3c82345410055149b2c73b13e2387805e8d`, decoded 97,865 bytes. Two EventChannelBtn ImageButton records, separate ChannelModeDlgBase/ChannelBonusBase Frame records and separate GoToPark_169 ImageButton records were confirmed by byte offsets. No SubLobbyFrame/SubLobby literal exists in ASCII or UTF-16LE. Native root-init nevertheless passes `SubLobbyFrame/EventChannelBtn` to `0x1416D72A0`; missing path text is a root-identity question, not proof of null. Keep that tree lookup separate from `0x1413E1CA0` child resource loading.

At branch snapshot `f039f2a189817f5f2de44c7229f41972a8f998dd`, all eight G01 source acceptance tests passed: Type47/ServerSetting, Group23→187, TR Auction dispatch, PointGathering dispatch, EventChannelRenewal capture, inner6 reward capture, Auction server-clock domain and selector evidence boundary. Exact test bodies ran in functions V8 with in-memory fs/path backed by GitHub-read files at that HEAD. Not Node CLI, Actions, C# build, DB or live Client.

Next: resolve the actual root object passed in RCX at `0x14123CCB1`, trace first-component `SubLobbyFrame` lookup and second-component `EventChannelBtn` lookup, final RAX and `CTRLobbyUI+0xEC8` store. Separately capture ChannelModeDlgBase child preload and `0x1413E1CA0` result. Do not change Server handlers/ACKs from this resource-only discrepancy.
## 2026-12-26 — Main_Frame root provenance resolved from the R188607 executable

The exact R188607 executable was re-opened from the user's Library: trgame_unpacked(1).exe, 50,590,720 bytes, SHA-256 9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4. Native constructor CTRLobbyUI at 0x14123C0A0 copies this from RCX to RSI. It builds gui\FrameBase\Main_Frame.gui from literal VA 0x141CE4130, calls 0x1413E1CA0 at 0x14123C23F, and stores the returned root at [RSI+0x18] at 0x14123C244. It then loads gui\lobby\lobby.gui from literal VA 0x141EFA218 with a separate call at 0x14123C4F0, storing the Lobby root at [RSI+0xF90] at 0x14123C4F8.

The callsite for SubLobbyFrame/EventChannelBtn reloads Main_Frame [RSI+0x18] at 0x14123CC8F, passes it to 0x1416D72A0 at 0x14123CCCF, and stores the returned control at [RSI+0xEC8]. In contrast, LobbyDlgBase and ChannelModeDlgBase are looked up from Lobby root [RSI+0xF90]; ChannelModeDlgBase still gates preloading of LobbyChannelDlgEvent.gui. This explains the absent SubLobbyFrame string in lobby.gui. The root identity question is closed; no null lookup is inferred.

Availability check: exact Research/Emulator path history for gui/FrameBase/Main_Frame.gui is empty; the 5,560-entry Research tree does not contain the file. Library had 376 entries and no GUI resources. Mounted workspace had only the EXE and GameLauncher.zip; zip inventory is 78 launcher-project files, no game resource archive/Main_Frame.gui. This does not prove installed Client asset absence.

Active G01 next: obtain Main_Frame.gui or capture the installed runtime tree at the Main_Frame resolver result, the SubLobbyFrame child lookup and nested EventChannelBtn lookup. Do not rerun generic root identity searches. Full trace: Frontier §33 / Native Trace §20.
## 2026-12-26 — G01 root provenance and eight acceptance tests

The CTRLobbyUI native root identity is closed by R188607 executable SHA-256 `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`: Main_Frame.gui loads into `+0x18`, lobby.gui loads separately into `+0xF90`. EventChannelBtn's SubLobbyFrame path uses Main_Frame; ChannelModeDlgBase's child preload uses Lobby. Missing SubLobbyFrame in lobby.gui is expected; actual Main_Frame.gui bytes/runtime child tree remain unavailable. Do not repeat root identity tracing or infer resolver null. Frontier §33 is the authoritative next frontier.

At GitHub branch source snapshot `e2c112c4db0c4cb80b78c07c39fe54fccda38fa7`, all eight G01 source acceptance tests passed:
1. `tools/tests/r188607_type47_gate_source_order_acceptance.js` — **PASS**.
2. `tools/tests/r188607_itemcollection_group23_type187_acceptance.js` — **PASS**.
3. `tools/tests/r188607_tr_auction_raw_dispatch_acceptance.js` — **PASS**.
4. `tools/tests/r188607_pointgathering_raw_dispatch_acceptance.js` — **PASS**.
5. `tools/tests/r188607_event_channel_capture_acceptance.js` — **PASS**.
6. `tools/tests/r188607_myatelier_itemcollection_reward_capture_acceptance.js` — **PASS**.
7. `tools/tests/r188607_tr_auction_server_clock_domain_acceptance.js` — **PASS**.
8. `tools/tests/r188607_eventchannelbtn_selector_evidence_acceptance.js` — **PASS**.

Exact test bodies ran in functions V8 using a GitHub-read in-memory fs/path shim, not Node CLI/Actions. No Windows C# build, database runtime test, deployed AgentServer test or live Client test was run. Continue G01 from obtaining Main_Frame.gui or a live lookup trace; visible click registration and selector-row→TypeID47 remain unproven.
## 2026-12-26 — Main_Frame resolver algorithm and nine SubLobbyFrame control slots

The exact R188607 Client code confirms `0x1416D72A0` is a slash-delimited path walker. Delimiter RDATA VA `0x141D22C68` contains `/`; helper `0x1416DBE20` advances components. The name-only child resolver `0x1416D6C70` checks parent bit `0x100` at `+0x18`, enumerates the current node's child-record container `+0x88/+0x98`, and byte-compares the requested segment with child name `+0x60`/length `+0x78`. A missing or blocked segment returns null; no node is created by this lookup. Therefore runtime inspection should check `SubLobbyFrame` first, then nested `EventChannelBtn`, and read final `CTRLobbyUI+0xEC8`.

The constructor resolves nine `SubLobbyFrame/*` paths against Main_Frame and stores pointers at `+0xEA8..+0xEE8`: CooperationRoomBtn, GuildChannelBtn, LadderMatchBtn, RunChannelBtn, EventChannelBtn, TutorialRoomBtn, CompetitionMatchBtn, MiniGameChannelBtn and NormalTRKPopupBtn. Frontier §34.3 holds exact literal VAs, resolver callsites and destination writes. The previous CooperationRoomBtn callsite was corrected to `0x14123CB6F` (store `+0xEA8` at `0x14123CB74`); the earlier `0x14123C8B5` was not its path lookup.

EventChannelBtn's resolved pointer has additional presentation/state consumers: it receives `CHANNEL_INFO_DESC_EVENT` text at control `+0x20` and `BALLOON_LOBBY_2` at `+0x210`; after the mode-2 dialog show path it is passed to `0x1416D4610` with true, which writes `+0x1FF`. These are not click callback registration. Main_Frame.gui or runtime tree capture is still required to know whether the two path components resolve in the installed Client.
## 2026-12-26 — EventChannelBtn selected-state transition and two additional Lobby-root controls

The constructor's two additional control lookups are distinct from the nine Main_Frame SubLobbyFrame controls: `NpcMatchModeChannelBtn` (literal VA `0x141EFA318`) uses Lobby root `[RSI+0xF90]`, lookup `0x14123CE8F`, destination `+0xEF0`; `RainbowLeagueBtn` (literal VA `0x141EFA300`) uses the same root, lookup `0x14123CEEF`, destination `+0xEF8`.

Native EventChannelBtn handler state sequence: reset helper `0x141244960` is called at `0x141243015`; for member `+0xEC8` it invokes `0x1416D4610(false)` at `0x1412449E0`. After the child selector is shown in mode 2 and the descriptor loader is conditionally invoked, the handler checks `+0xEC8` at `0x14124307C` and invokes `0x1416D4610(true)` at `0x141243088`. The setter writes the Boolean byte at control `+0x1FF` at `0x1416D4620`. This proves handler-branch state update, not the input/callback edge to the branch.

Constructor helper `0x14123F0E0` is called at `0x14123D5CC`; it applies virtual slot `+0x08` Boolean calls to selected stored controls, with a separate conditional branch for CooperationRoomBtn. Semantics of that slot/predicate remain unnamed. Full detail: Frontier §35 / Native Trace §22.
## 2026-12-26 — Qualify state setter notification

`0x1416D4610` always stores its Boolean argument at `[control+0x1FF]` (`0x1416D4620`) before checking `[control+0x1F8] == 2`. A mismatch skips the later parent/child notification. For type `2`, virtual slot `+0x168` is only called after additional parent relationship, parent type `+0x48 == 4`, parent state `+0x1F8 == 2` and related state-byte checks; callsite is `0x1416D46A4–0x1416D46AB`. Therefore EventChannelBtn's false/true sequence proves Boolean writes only; notification remains conditional and runtime values unknown. It does not close click registration. Frontier §36 / Native Trace §23.
## 2026-12-26 — Eight G01 acceptance scripts re-run at current frontier

At GitHub Branch HEAD `ebe45a711577f7ba1e556cb3c864bce7260164c5`, all eight G01 static source acceptance tests passed:
1. `tools/tests/r188607_type47_gate_source_order_acceptance.js` — **PASS**.
2. `tools/tests/r188607_itemcollection_group23_type187_acceptance.js` — **PASS**.
3. `tools/tests/r188607_tr_auction_raw_dispatch_acceptance.js` — **PASS**.
4. `tools/tests/r188607_pointgathering_raw_dispatch_acceptance.js` — **PASS**.
5. `tools/tests/r188607_event_channel_capture_acceptance.js` — **PASS**.
6. `tools/tests/r188607_myatelier_itemcollection_reward_capture_acceptance.js` — **PASS**.
7. `tools/tests/r188607_tr_auction_server_clock_domain_acceptance.js` — **PASS**.
8. `tools/tests/r188607_eventchannelbtn_selector_evidence_acceptance.js` — **PASS**.

Execution method: each exact JavaScript test body was run in the functions V8 runtime with an in-memory `fs/path` shim populated by GitHub-read source/report files from this same branch HEAD. This is static source assertion execution only—not Node CLI, GitHub Actions, C# compile/build, deployed DB, runtime Server, or live R188607 Client testing.

No production Server source, opcode, ACK, database, PartyType, LOGIN_OK or runtime configuration changed in the root/state analysis. The actual Main_Frame.gui / LobbyChannelDlgEvent GUI resources or a live Client trace remain the required next evidence for closing the visible callback/selector handoff.

## 2026-12-26 — Current G01 selector descriptor evidence correction

Latest Research `main` revision `b3d8e191e06aadc5932c1b74cd3066180571bceb` contains `gui/lobby/lobbychanneldlgevent.gui` (Blob `c6f99c6b7d252cec8d447a76006545c7e796928c`), root `LobbyChannelDlgEvent` / `Dialog`. It has 92 ImageButton records and two active `2025Atelier` entries (record offsets 19,194 and 33,638). `script/eventchannellistinfo.txt` (Blob `dc0c791fc8dc394cb2e49cf7dbb3dd3521e8e3c6`) contains `2025Atelier,45,47`. This closes the old descriptor-absent / unknown-TypeID47-row boundary for this Research revision. The old absence reports were based on revision `9be91d63932e102f3f6e887f44d81dd665279d94` and remain historical.

Visible EventChannelBtn ImageButton → native callback registration, which duplicate selector entry is active, selected-row callback → TypeID47 factory/slot +0x90, and installed resource resolver's mixed-case path behavior are still unproven. Research also contains `gui/framebase/main_frame.gui`, but it lacks `SubLobbyFrame` / `EventChannelBtn` names; reconcile this resource/client tree discrepancy through installed package or same-session runtime capture, without inferring a null result. `GoToPark_169` remains a separate Park control.

Resume from [R188607_Lobby_Channel_Selector_Descriptor_Crosscheck.md](../reports/R188607/R188607_Lobby_Channel_Selector_Descriptor_Crosscheck.md), Frontier §37, Native Trace §24 and selector parameter report §11. Keep the root callback and selector-row invocation separate. Preserve existing raw2169 Group23→187 implementation; raw2170 Auction and raw2184 PointGathering remain capture-only where their data/ACK contracts are unresolved. PointGathering PGNum82/87 schedules/date parser/timezone remain unresolved exactly as recorded; do not force-enable either row.

## 2026-12-26 — G01 catalogue parser continuation

- **Superseded parser conclusion:** do not treat `EVENT_CHANNEL_TYPE=47` as a proven numeric tree key. Regex result record 3 is string-handled; numeric keys come from separate result records 4/5 whose source-field mapping is unknown. Current correction: Frontier §40 / `R188607_EventChannelListInfo_Native_Parser_Trace.md` §§3–5.

Resume from [R188607_EventChannelListInfo_Native_Parser_Trace.md](../reports/R188607/R188607_EventChannelListInfo_Native_Parser_Trace.md), Frontier §38, Native Trace §25 and selector parameters §11.4. Next trace parser virtual consumers `+0x168` and `+0xD8`, link first capture string `2025Atelier` to live selector GUI controls, then identify the real selected-row caller for Type47 vtable `+0x90`. Do not infer visible click registration from parser/index existence. No Server protocol/ACK, DB, PartyType, LOGIN_OK or runtime config change is justified.

Conditional pre-ACK failure frontier (not confirmed as the live user's failure): if the installed LobbyChannelDlgEvent resource resolver returns null or a non-Dialog root, the cached child context +0x10 is null/invalid and descriptor loader `0x1410620D0` returns before factory iteration; no TypeID47 object is constructed from this context. The Client may report `ERR_INIT_USER_INTERFACE` on the corresponding resource-validation path. Preserve this only as a conditional branch until resolver return, root pointer and diagnostic are captured in the same live Client session. This is not a reason to patch Server ACKs.

Historical provenance note: Frontier §27 records that the selector resource was `unavailable in the checked commit histories/current mounted workspace` at the time of that audit. That is a dated historical boundary, not the current Research state: latest Research `main` revision `b3d8e191e06aadc5932c1b74cd3066180571bceb` now contains `gui/lobby/lobbychanneldlgevent.gui` and the `2025Atelier,45,47` catalogue row as documented above. Preserve both snapshots without treating old repository/workspace absence as proof the installed Client lacks the resource.

## 2026-12-26 — Native PointGathering callback boundary correction

The old Frontier §38 called parser/global-object slots `+0x168` and `+0xD8` semantically unknown. New disassembly narrows this: `+0x168` is invoked from Client routine `0x141622080`, whose log strings explicitly name `onRecvCompetitionEventPointGatheringRankAck`; the exact outer wire ID/registration remains unproven. The nearby `TeamPointAck` callback is a different receiver path and has a known legacy mapping raw426/logical1632 (request raw1132/logical1826), with Server `Handle_TeamPointGathering` sending that packet. Slot `+0xD8` belongs to `0x1416369F0`, a 16-byte keyed-tree update routine whose business domain remains unknown.

Do not map either the RankAck-labelled routine or legacy TeamPoint raw426 to raw2184. Raw2184 nested selectors use a different connection-owned callback object/slot range. See [R188607_PointGathering_Raw2184_Client_Protocol_Deep_Dive.md](../reports/R188607/R188607_PointGathering_Raw2184_Client_Protocol_Deep_Dive.md) §14, Native Trace §26 and Frontier §39. Continue from the +0xD8 producer, display-order 45 consumer, first-field `2025Atelier` GUI binding and selected-row TypeID47 +0x90 caller.

## 2026-12-26 — Native parser field-mapping correction

A follow-up disassembly review invalidated the earlier inference that the third CSV capture (`EVENT_CHANNEL_TYPE=47`) was passed to `atoi`. The parser first invokes helper/conversion calls `0x14008F9B0`, `0x1400D7BB0` and `0x14008F300`, then counts a downstream 0x18-byte record vector at `0x141058039`; those downstream indices are not proven to equal raw regex capture indices. Result index 3 at `+0x48` (when present) is copied/appended as string data. Result index 4 at `+0x60` (only when count > 4) feeds the first tree key through `atoi` at instruction `0x141058248`; result index 5 at `+0x78` (only when count > 5) feeds a second tree key through `atoi` at `0x14105858C`. The origin/meaning of records 3–5 is not known; records 4 and 5 are the conditional numeric-key sources, but neither is mapped to CSV columns `45` or `47`. The numeric-TypeID conclusion is withdrawn. Use Frontier §40 and the corrected parser report. Do not change Server ACKs or map selector TypeID 47 to an opcode based on this parser.


## 2026-12-26 — G01 match-result index mapping confirmed

This supersedes the preceding provisional parser conclusion. Helper `0x14008EBB0` maps logical result index `n` to absolute vector slot `n+2`; matcher `0x1400D7BB0` requests logical result0 and compares begin/end with the entire input line. Absolute slot2 is full match; slots3/4/5 are regex capture groups1/2/3.

Research row `2025Atelier,45,47`: capture1 = control name `2025Atelier`; capture2 `45` = first native tree key; capture3 `47` = second native tree key. Source header labels capture3 `EVENT_CHANNEL_TYPE`. This proves parser-to-tree mapping for resource key47, but does not make it a raw wire opcode, PartyType or TeamIndex value.

Remaining G01 edges: first/second tree lookup consumers; name-to-active-duplicate GUI binding; row callback to TypeID47 factory/vtable slot `+0x90`; visible EventChannelBtn click registration; installed resource path/overlay. Do not change Server opcode/ACK/DB from this static Client evidence. See Frontier §41 and the dedicated parser trace.


## 2026-12-26 — G01 parser vector, child association map and activation second phase

The parser's dual-index construction and the Event Channel builder are now traced to the next selection-state boundary:

- EventChannelListInfo parser state is passed as outer catalogue object +0x40. Parser-state +0/+8/+0x10 is vector begin/end/capacity; +0x18 (outer +0x58) is the persistent TypeID RB-tree sentinel.
- A temporary stack RB tree at [rsp+0xE0] is keyed by CSV order (capture2) using 0x50-byte nodes. After parsing, it is traversed in ascending order and flattened into 0x28-byte vector records: TypeID DWORD at +0, control-name std::string at +8. The temporary tree is destroyed; the TypeID-keyed RB tree is separate and persistent.
- For 2025Atelier,45,47, order 45 sorts the row; TypeID/Event Channel key 47 is in the output record alongside control name 2025Atelier.
- EventChannelBtn calls builder 0x1410620D0 at 0x141243039 with child context [CTRLobbyUI+0x2C80], EDX=1. Builder checks child root +0x10, catalogue at context +0x18, reads vector at catalogue +0x40/+0x48, resolves control names through 0x1416D6E10, applies pre-factory 0x141058C50, then invokes TypeID factory 0x141059330.
- Builder creates a name-keyed map in child context +0x20 via 0x141063960 (call 0x14106235F). 0x70-byte nodes contain string key +0x20, TypeID +0x40, GUI-control pointer +0x48, and secondary name string +0x50; equal names resolve to an existing node.
- With EDX=1, its second phase checks selected-name state at child context +0x40. A matching map entry is copied by 0x141062ED0 into +0x30, sent to TypeID dispatcher 0x141059540, and on AL=1 activates the control through 0x1416D4610(true), storing TypeID/control pointer at +0x30/+0x38.
- The dispatcher TypeID lookup tree is not assumed identical to the parser's persistent TypeID/name tree at catalogue +0x58. The name map, TypeID dispatcher and control-state setter are separate stages.

**Current proof boundary:** parser vector, child-name lookup, preflight, TypeID factory, name→control association map and selected-name→TypeID activation are statically confirmed. Still open is the writer of child-context selected-name +0x40, the actual GUI event/command that updates it from a hit-tested 2025Atelier row, which duplicate descriptor is active, visible EventChannelBtn callback registration, and installed-resource runtime resolution. Do not call 0x141063960 callback registration or 0x141059540 a mouse callback.

**Next G01 action:** xref all reads/writes of child-context +0x40; identify its writer and the concrete GUI event/command handler; bind that input to the loaded control identity/descriptor for 2025Atelier. Keep visible parent EventChannelBtn callback registration and installed resource resolution as separate proof tasks. Do not repeat regex mapping, parser storage layout or Main_Frame root identity.

No Server protocol/opcode/ACK/DB/PartyType/LOGIN_OK/configuration was changed. No C# build, DB runtime, deployed Server test or live Client click test was performed. See Frontier §42, Parser Trace §§7–9 and Native NameDispatch §27.


## 2026-12-27 — G01 selector-row name dispatch route

Exact R188607 Client SHA-256 `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4` was re-materialized from Library and verified before disassembly.

New static chain:
- In primary `CTRLobbyUI::onButtonClick`, EventChannelBtn exact-name branch still opens the child selector and calls builder `0x1410620D0` with EDX=1 at `0x141243039`.
- A separate dynamic `Event_` prefix branch checks the first six bytes, strips that prefix, and calls `0x1410629C0` at `0x14124322C` with the suffix and child context `[CTRLobbyUI+0x2C80]`.
- `0x1410629C0` searches the child name map `+0x20`, gets TypeID/control from the matched node, calls `0x141059540`, then on success calls `0x1416D4610(true)` and stores the selected pair at `+0x30/+0x38`.
- RTTI for the child UI class is `.?AVCTREventModeChannelUI@@` (COL `0x142666370`, vtable `0x141ED54B0`). Its virtual slot `+0x28` (`0x141062F10`) resolves a GUI object's name from `+0x60` and calls the same selection helper.

**Correction:** the helper clears context string `+0x40`; it does not write the incoming name there. The +0x40 writer remains unresolved but must not be treated as the only row-selection route.

**Still open:** prove descriptor `2025Atelier` → callback/control name `Event_2025Atelier`, or prove CTREventModeChannelUI slot+0x28 registration on that row; distinguish the two duplicate descriptors in the installed resource; close visible EventChannelBtn → root callback registration; verify actual resource resolver/runtime behavior. Keep these as separate edges. See Frontier §44 and Control Separation report's 2026-12-27 addendum.

No Server/opcode/ACK/DB/PartyType/LOGIN_OK/configuration change. No test, Windows build, deployed Server run or live Client click test.


## 2026-12-27 — G01 static selector binary test

Created `tools/tests/r188607_event_selector_name_dispatch_acceptance.js`. It verifies the Client hash, PE32+ address mapping, Event_ prefix/suffix route, name-map offsets, dispatcher and control-state setter, and CTREventModeChannelUI RTTI/vtable route. Run: `node tools/tests/r188607_event_selector_name_dispatch_acceptance.js <R188607-client.exe>`.

The script passed 29 checks against the re-materialized Library binary. This is a static binary regression test only, not a live Client click or Server integration test.


## 2026-12-27 — G01 CTREventModeChannelUI creation and GUI load

Parent callsite `0x14122E845` creates/initializes the CTREventModeChannelUI child object and installs vtable `0x141ED54B0`; `0x14122E8C2` calls loader `0x141061BC0`, which references `gui\\lobby\\LobbyChannelDlgEvent.gui` at `0x141ED5480`. This is a static resource-load call path, not proof of installed package resolution. The regression script covers it; 34 checks passed.

## 2026-12-27 — Selector parameter report synchronized

Updated selector configurable-parameter report §11.3 and added §11.6 for the newly proven `Event_` name-dispatch and CTREventModeChannelUI resource-load route. No new configurable parameter was discovered. The descriptor→callback binding, duplicate selection and installed-resource result remain open.


## 2026-12-27 — G01 resource-side control records now present

Research main revision `b3d8e191e06aadc5932c1b74cd3066180571bceb` was checked by exact Blob SHA. `gui/lobby/lobby.gui` contains two `ImageButton / EventChannelBtn` records at offsets 2,363 and 51,103 (Blob `e953f3c82345410055149b2c73b13e2387805e8d`). `gui/lobby/lobbychanneldlgevent.gui` contains two `ImageButton / 2025Atelier` records at offsets 19,207 and 33,651 (Blob `c6f99c6b7d252cec8d447a76006545c7e796928c`). The extra root literal at 61,477 is only the sprite filename `1024_EventChannelBtn02.png`.

This closes resource-name availability in the Research snapshot, not installed package resolution or callback registration. Duplicate active-record identity and pointer-to-record correlation remain open. No Server/opcode/ACK/DB/config change, build, runtime or live Client test was performed.


## 2026-12-27 — G01 continuity: root EventChannelBtn native path closed to static boundary

Client SHA verified as `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`. Root resource has two EventChannelBtn ImageButton records. CTRLobbyUI's primary vtable slot `+0x28` is `onButtonClick` at `0x141242760`; slot `+0x80` resolves `SubLobbyFrame/EventChannelBtn` at `0x14123C0A0` and stores the control at `+0xEC8`. Generic broadcaster `0x140031440` iterates `+0x170/+0x178` and invokes listener slot `+0x28`; CTREventModeChannelUI uses the same slot for its row callback.

EventChannelBtn's branch checks `[this+0xF40] == 9`; otherwise it activates wrapper mode 2 and builds the child selector in mode 1. State-9 semantics remain unknown. The native callback implementations and generic listener ABI are statically confirmed; the specific listener-vector insertion writer and live click remain unproven.

Research data crosswalk: `eventchannellistinfo.txt` maps `2025Atelier,45,47`; `eventchannelppver2data.data` declares `ActiveIndex="3"` and record 3 has Atelier GuiPrefix, HarvestType 386, PuzzleKind 37, PGNum 87. The exact PPVer2 parser consumption and installed resolver remain open. See Frontier §44.9 and Selector Configurable Parameters §§11.8–11.9.


## 2026-12-27 — PPVer2 ActiveIndex / PGNum / Lottery resource frontier

Research main revision b3d8e191e06aadc5932c1b74cd3066180571bceb; client executable SHA-256 9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4.

Closed this increment:
- CTREventChannel_PPVer2MainDlg RTTI owner; constructor calls 0x1402289A0 then 0x140227E60.
- PPVer2 loader reads script/EventChannel/EventChannelPPVer2Data.data; ActiveIndex string "3" selects top-level record "3"; GuiPrefix stored +0xB8, HarvestType +0xD8, PuzzleKind +0xDC, PGNum +0xE0.
- Active record values: Atelier prefix gui3/2025_Atelier/Lobby/2025_Atelier_; HarvestType386; PuzzleKind37; PGNum87.
- PGNum87 is compared with parsed StepReward fdPGNum at 0x1402284AA; matching branch 0x1402284FD processes the 11 rows with points 50–600 and reward groups 12345–12355.
- LotteryBtn control-name branch at 0x14016F8DB calls PPVer2 method 0x1402248C0; dynamic prefix builds ItemLotteryLvBtnDlg.gui and ItemLotteryBase.gui paths resolved through 0x1400C46F0. Matching Research resources are present.

Do not conflate Parent PPVer2 PGNum87 with Mission child PGNum82. raw2184 command0 argument 0 does not encode either PGNum. HarvestType386/PuzzleKind37 meanings, reward-group-to-item mapping, server progress/claim data and installed resource-provider success remain unproven. No Server/DB/opcode/ACK/config change, Windows build or live Client test.

Next exact work frontier: listener-vector registration writer for EventChannelBtn and 2025Atelier selector row; runtime attachment of SubLobbyFrame given Main_Frame resource contents; selected-row click -> TypeID47 callback. See reports/R188607/R188607_EventChannelPPVer2_Configurable_Parameters.md and frontier §45.


## 2026-12-27 — G01 named-control callback vs event-source listener distinction

Exact R188607 Client SHA-256 9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4.

- Input dispatch passes child CGUIControl+0x460 to 0x140031440; that event-source object owns the listener begin/end pair at +0x170/+0x178. The broadcaster invokes listener vtable slot +0x28. 0x140031B04 is a second broadcaster on that vector using slot +0x10. Neither is an add method.
- Named-control callbacks are separate: control +0x1E0/+0x1E8/+0x1F0, 0x40-byte records, add helper 0x1416D9F80 via name binder 0x1412480A0, dispatcher 0x1416DA030 invoking stored callable slot +0x10.
- CTRLobbyUI named binding batch contains GoBuff, GoEveryDay, GoItemLottery, Close, SkipBtn, TutorialBtn_01; EventChannelBtn was not found in that specific batch. Do not infer absence in all registration paths.
- RTTI string .?AVCGUIButtonEventNotify@@ exists at 0x142923918, but no reliable constructor/vtable/add-writer link to the +0x460 event source has yet been proven.

Next exact target: the +0x460 event-source object's construction/attachment and the writer changing its +0x170/+0x178 listener vector, then correlate the two G01 control instances. Full address map and proof boundary: Frontier §46. No Server, DB, opcode, ACK, config or profile changes; no build/live test.


## 2026-12-28 — G01 CGUIButton → CCommandTarget → CTRLobbyUI command dispatch

Exact Client SHA-256 `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`.

Closed this static path:
- CTRLobbyUI ctor enters IntTRUserInterface → CTRCommonUIBase → CCommandTarget at callsites `0x14123B762`, `0x14102555A`, `0x1413E09CC`.
- CTarget ctor `0x1419D1C50` obtains CCommandManager, pops a free slot, increments generation, encodes `(generation<<15)|slot`, stores at this+8 and registers target pointer through `0x1419D2370`.
- Registration helper indexes target vector Manager+0x40 by low 15 bits and writes the target pointer; CGUIButton proxy `0x1416ECA40` reads button+0x208, validates full ID against Manager+0x18 and resolves target pointer from Manager+0x40.
- Proxy copies distinct GUIControlID/CCommandID argument wrappers to stack and invokes target virtual slot+0x28. CTRLobbyUI's virtual callback resolves GUIControlID through GUI Control Manager to a control-name string, identifies EventChannelBtn, tests state+0xF40==9, and otherwise calls selector builder `0x1410620D0`.
- Generic control factory `0x14002E520` copies intermediate descriptor+8 to button+0x208, and separately registers intermediate descriptor+0x10 as GUIControlID.
- allocCommandID/setCommandID use the CCommandManager name tree+0x78 and node+0x40. Manager+0x88 named-ID counter initializes at 100000 and increments for new names. No evidence yet proves that this returned value is the CTarget generation/slot ID.

**Still open:** ImageButton serialized-resource → intermediate descriptor construction; +8/+0x10 field producer; named-tree ID ↔ active target ID bridge; actual EventChannelBtn duplicate/runtime control selection; EventChannelBtn alloc/setCommandID caller; analogous 2025Atelier row → CTREventModeChannelUI slot+0x28 and TypeID47 handoff. Do not conflate CCommandID, GUIControlID, TypeID47 or raw opcode47.

Static Node test `tools/tests/r188607_commandtarget_button_dispatch_acceptance.js`: PASS 67 checks against SHA-verified binary. No live Client click, Windows build, Server, DB, opcode, ACK or configuration changes. Frontier §47 is the current source of exact native addresses and proof table.


## 2026-12-28 — G01 command subscription dispatcher and two GUIButton routes

Frontier §48 expands the previous CommandTarget trace with the CCommandID subscription bridge:
- GUIButton proxy 0x1416ECA40 first validates button+0x208 against the CCommandManager generation/slot table and dispatches directly to target vtable+0x28 if valid.
- If direct target resolution fails it resets the field and calls fallback 0x1416D9780. The fallback checks optional button+0x80 callback slot+0x78; otherwise it sends a non-sentinel CCommandID to 0x1419D20B0.
- 0x1419D1D70 inserts a CTarget ID (target+8) into a Manager+0x58 RB-tree node keyed by CCommandID, in a DWORD vector at node data+0x28.
- 0x1419D20B0 searches the same tree by incoming CCommandID, iterates stored CTarget IDs, validates generations using Manager+0x18, resolves object pointers through Manager+0x40 and invokes recipient slot+0x08.
- This proves the general CCommandID-to-CTarget-recipient mapping. It is not numeric identity between the two ID types and is not EventChannelBtn-specific.

Open: serialized GUI to intermediate descriptor +0x08/+0x10; actual value and route of EventChannelBtn button+0x208; duplicate control record; parallel 2025Atelier row to CTREventModeChannelUI / TypeID47. No live Client/Server or build/DB test; no Server changes.


## 2026-12-28 — G01 UI factory context and two button-ID fields

Frontier §49 supersedes the provisional view that the GUI factory context+0x10 was an unknown incoming ControlID:
- context+0x10 is populated from the newly created CGUIControl+0x50 at 0x14002E927/0x14002E92A, then registered through GUI Control Manager.
- context+0x08 is a pre-existing dispatch value copied to CGUIButton+0x208 at 0x14002E95C/0x14002E95F.
- CCommandTarget ctor independently stores its generation/slot ID at object+8. CTRLobbyUI inherits this base, so an owner-context+8 → button+0x208 direct-target route is plausible when the context dynamic type is CTRLobbyUI.
- The dynamic this identity at the specific Lobby resource-load call remains unproven. The base and Lobby virtual +0x90 methods differ (0x1413E1AB0 vs 0x141246C30); the factory invokes this slot at 0x14002E57F.
- Static test passes 107 checks. No Server/protocol/database/build/live-client changes.


## 2026-12-28 — G01 GUI resolver versus factory-owner boundary

Frontier §50 adds the Lobby constructor callsites and corrects the context distinction:
- CTRLobbyUI constructor 0x14123C0A0 calls GUI resolver 0x1413E1CA0 for Main_Frame and Lobby roots. Both calls pass a local ControlID holder as RCX, not the CTRLobbyUI pointer. The Lobby holder is derived from Main_Frame root control+0x50.
- Resolver 0x1413E1CA0 forwards the holder/path/output to 0x1416EBC10. This does not establish the incoming `this` of generic control factory 0x14002E520.
- Factory 0x14002E520 has a separate incoming RCX preserved as RSI and calls its virtual slot+0x90. It writes created control+0x50 to context+0x10 and copies context+0x08 to CGUIButton+0x208.
- The actual factory RCX owner for the Lobby ImageButton remains open. Do not infer that context+0x08 is the CTRLobbyUI CTarget ID.
- New `tools/tests/r188607_gui_factory_context_owner_boundary_acceptance.js`: PASS 21 checks against Client SHA-256 9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4. No Server/protocol/DB/build/live-click changes.


## 2026-12-28 — Active frontier: G01 Event Page first-failure diagnosis (raw193 Gate A)

### Branch snapshot and implementation
- Main branch: work/r187237-room-inner-opcode-compat
- Last verified milestone before this note: commit 3e15b89b7ea9c33f4cea8b485597e95e64634f3c (prompt refocus commit; later commits in this batch must be checked from current GitHub HEAD).
- R188607 Type47 Gate A: Client setting map is rooted at CNetClientManager+0x93C8. Client Type47 code requires atoi(useCompetitionEvent)==34.
- Previous Server source had no missing-key fallback. BuildClientSettingPacket serializes only !OnlyServerSetting rows. The separate competitionEventOn default is Server-only and does not supply the Type47 Client gate.
- Implemented in ServerSettingHolder: when Conf.ClientProfileId is R188607 and the loaded settings list has no useCompetitionEvent key, add an in-memory Client-visible runtime setting with value "34". It is memory-only to avoid writing an R188607-specific default into the shared database and affecting a later R187237 runtime. Existing DB rows, values and visibility settings are left intact.
- raw193 packet build and LoadDBInfo happen after the runtime fallback. The existing R188607 per-login snapshot diagnostic remains immediately before send.
- PartyType gate remains independent: Client +0x9788 accepts 148/149. Server PartyType still comes from usp_login.partyType with positive persisted fdPartyType override. LOGIN_OK gate slot stays zero; PartyUserInfo is sent only when effective Account.PartyType is positive.

### Files updated in this milestone
- AgentServer/AgentServer.Holders/ServerSettingHolder.cs — R188607 missing-key runtime-only default, Client-visible, profile-isolated.
- tools/tests/r188607_type47_gate_source_order_acceptance.js — verifies Client gate requirement, missing-only/profile-scoped/memory-only default, raw193 ordering and unchanged PartyType path.
- reports/R188607/R188607_Type47_Gate_Configurable_Parameters.md — §9 records raw193 setting key/value, source provenance, effect, isolation and open runtime evidence.
- reports/R188607/R188607_Lobby_Event_Control_Separation_Type47.md — §20 records the failure hypothesis, narrow fix and next runtime discriminator.
- CONTINUOUS_RESEARCH_AGENT_PROMPT.md — rewritten to prioritize actual Event Page root cause and larger cohesive work batches.

### Validation boundary
- Source-level acceptance executed successfully in Functions V8 against GitHub-read files from the same branch snapshot.
- No Node CLI, Windows build, Actions workflow, deployed DB query, server startup log, raw193 Client receive/parser capture, or live Client test was run.
- The branch fix closes the missing-row code path, but does not prove the deployed instance had a missing row. Existing ServerOnly or wrong-value rows are preserved and would still prevent the Client Type47 setting gate from receiving 34.
- The client map value and PartyType at activation still need session-correlated runtime proof.

### Next diagnostic frontier
Use one login/activation session to correlate:
1. TraceR188607Type47ServerSetting: state/value/fdOnlyServerSetting/cached raw193 bytes.
2. R188607 Type47 PartyType resolution: usp_login initial value, persisted row lookup state, final effective PartyType and source.
3. R188607 Type47 gate context queued: whether PartyUserInfo was sent and why.
4. Protocol capture of raw193 and Type47 activation requests raw2169 inner2/theme23 and raw2170 command4.
5. If both gates pass and the requests are seen, trace exact response parser(s), prioritizing the TR Auction command4 path, not generic GUI Factory ownership.
6. Maintain separation from raw2184 PointGathering, GoToPark_169, Emblem Event, SeasonPass, and other event systems.

Do not force PartyType, do not alter LOGIN_OK reserve bytes, do not create speculative ACKs, and do not reopen broad GUI reverse engineering without a direct first-failure edge.


## 2026-12-28 — Latest G01 continuation: source provenance and root GUI file closure

### Source changes after previous frontier
- `AgentServer/AgentServer.Holders/ServerSettingHolder.cs` now exposes `R188607UseCompetitionEventRuntimeDefaultApplied`. It resets false at each settings load; the R188607-only helper returns true only when it adds the memory-only Client-visible `useCompetitionEvent=34` default because the key was absent.
- `AgentServer/AgentServer.Holders/LoginTrafficManager.cs` includes `source=R188607RuntimeDefault` or `source=DatabaseRow` in `TraceR188607Type47ServerSetting`, immediately before raw193 is queued for the same connection/session.
- Existing rows remain authoritative and are not modified, including `fdOnlyServerSetting`; the fallback remains memory-only and selected-profile scoped.
- Updated `tools/tests/r188607_type47_gate_source_order_acceptance.js` asserts the provenance flag lifecycle and login diagnostic field.
- Source Acceptance exact test body re-executed in Functions V8 from GitHub-read same-snapshot files: PASS. Not Node CLI, Actions, C# Build, DB runtime or Live Client.

### Resource audit
- Latest Research `main`: `b3d8e191e06aadc5932c1b74cd3066180571bceb`, recursive tree complete (14,745 entries).
- Type47 root resource `gui3/2025_atelier/lobby/2025_atelier_lobby.gui`: Blob `5282d6ebec169a4de6b76452642d3c81837b2216`, 16,238 bytes.
- A byte-level reference scan found 31 file-reference occurrences. All target files exist in the complete Research tree, including six Atelier image assets, shared `gui/total/1024_baseframe02.png`, and nested Sylinder / SelectMode GUI files under `gui3/2024_nightmare/lobby/`.
- Root GUI declares MissionBtn, CollectionBtn, SeasonPassBtn, ExchangeBtn, AuctionAdmitBtn, AuctionResultBtn and LotteryBtn.
- This corrects the old report note saying BaseFrame was absent in the checked Research snapshot. Installed Client CPK parity and actual CTRUserInterface::loadGUI success remain runtime-unproven.

### Gate conclusion / do not repeat
- PartyType comparator: Client +0x9788, accepts 148/149.
- After PartyType gate, Client loads `gui3/2025_Atelier/Lobby/2025_Atelier_Lobby.gui`; Client logs `CTRUserInterface::loadGUI failed! %s` if loader returns null.
- Second root predicate checks root +0x18 bit 0x2. The ordinary new Dialog construction path sets this bit in base constructor before registration; the Atelier descriptor is a fresh root with no parent reuse key. No generic Factory/bit patch is justified.
- The root resource and its checked references are present in Research. That does not establish what is installed in the user's CPK or the loader's runtime result.
- raw2169 Group23 and raw2170 command4 are feature data requests, not proven parent-page render ACKs. raw2184 is a Mission/Lottery child path. Do not send synthetic ACKs to fix a parent-page blank.
- Server reads `usp_login.partyType` with GetShort; positive latest persisted `fdPartyType` overrides. No row/failed lookup/non-positive persisted value retains the usp_login value. PartyUserInfo is sent only when effective PartyType is positive. Actual value is unknown.

### Next discriminator
Use one login/click session:
1. `TraceR188607Type47ServerSetting`: state, source, value, fdOnlyServerSetting, packetBytes.
2. `R188607 Type47 PartyType resolution`: loginPartyType, persisted lookup/row status, persistedPartyType, effectivePartyType/source.
3. `R188607 Type47 gate context queued`: whether PartyUserInfo was sent.
4. Client log for `CTRUserInterface::loadGUI failed!` (if emitted).
5. raw2170 command4 capture on that same connection/session. Presence proves both Type47 local guards passed and activation reached requests. Absence by itself is inconclusive.
6. If command4 appears, move to actual subsequent feature data only if that subpanel is the blank component. Keep Auction ACK5 capture-only until its authoritative phase/deadline data source is proven.

See reports/R188607/R188607_Lobby_Event_Control_Separation_Type47.md §21 and reports/R188607/R188607_Type47_Gate_Configurable_Parameters.md §10.


## 2026-12-28 — Regression matrix closed at HEAD e167cfa

Branch snapshot: `e167cfa664cd24e219a1f41e9d4b5a6d82c269e1`.

All eight G01 focused source-acceptance scripts passed against exact GitHub-read files from this same snapshot:
- Type47 gate / raw193 producer-consumer source order.
- ItemCollection Group23 → CollectionType187.
- TR Auction raw2170 dispatch isolation.
- EventChannelRenewal raw capture route.
- EventChannelBtn / selector evidence-boundary report guard.
- PointGathering raw2184 capture dispatch.
- My Atelier inner6 reward capture guard.
- TR Auction Server-clock-domain source guard.

Execution was through the Functions V8 runtime with in-memory `fs/path` shims; no Node CLI, GitHub Actions, Windows build, DB runtime, Server startup or live Client test was performed.

The selector acceptance's obsolete report wording was updated to current Frontier/Continuity evidence. It now checks the current Event Page root-cause priority rather than requiring a stale GUI-selector RE task to remain the active queue.

### Current handoff

Source implementation and static regression are coherent. The outstanding discriminator is a same-session runtime observation:
1. `TraceR188607Type47ServerSetting`: `source`, state, value, visibility and packet bytes.
2. Effective PartyType from `usp_login.partyType` / persisted override, and whether PartyUserInfo was queued.
3. Client `CTRUserInterface::loadGUI failed!` message if any.
4. raw2170 command4 capture on the same connection/session.

A command4 capture means both Type47 local activation guards passed. If present, move to feature request/response behavior only where it explains the reported blank component. If absent, don't guess which gate failed. The source-level fallback addresses only the missing-row branch; a pre-existing ServerOnly or wrong-value DB row is intentionally preserved.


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


## 2026-12-28 — G01 Party Info / Today Game dispatch and DB boundary

At branch HEAD `f43f1049c93486dddba68da0c6211de3d0f2f8d7`, raw1280/logical598 and raw1682/logical301 already have active `ClientConnection.cs` switch routes. Party Info calls `usp_competitionEvent_partyInfo` and serializes result columns partyType/point/userDiffPercent; its catch path can return an empty list. Today Game uses a hardcoded serializer with one row and DateTime.Today/next-day timestamps; it has no DB source. The main DB reference dump does not contain the tr_game_db schema/procedure payload, so no actual DB values can be safely inferred.

Read-only DB script: `database/diagnostics/G01_competition_event_map_readonly.sql`. Detailed evidence and proof boundary: `reports/R188607/G01_Competition_Event_Map_DB_First_Checkpoint.md`. Do not add duplicate handlers or change PartyType again. Next discriminator is the actual stored procedure definition/results plus same-session outgoing ACK 599/302 and Client parser acceptance. No production code, DB row, or serializer changed; no build/live test.


## 2026-12-28 — PartyJoin Client contract / EventType-34 DB frontier

Focused report: `reports/R188607/G01_R188607_PartyJoin_Client_Contract_and_DB_Seed_Requirements.md`.

Client executable SHA-256 verified: `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`. PartyJoinOK parser at VA `0x14079D460` reads status DWORD, PartyType WORD → manager +0x9788, SubPartyType WORD → +0x978A, reward count DWORD, then 20-byte reward records. The reward record semantics remain open; next Client callsite is the consumer invoked through the event manager vtable +0x2188 from `0x14079D565`. The failure callback is vtable +0x2190.

R188607 resource `script/eventchannel/eventchannelgameroomui.data` entry 8 identifies 2025 Atelier and `TeamIndex1=148`, room kinds 392–400. Type47 gate accepts 148/149, but do not assume a second DB PartyType=149 from the upper bound. The old renewal resources do not define Atelier's missing Party/SubParty seed. In particular, map-option fdNum=34 is unrelated to Server fdEventType=34.

Server source already dispatches PartyJoin and passes runtime `useCompetitionEvent=34` to `usp_competitionEvent_partyJoin`. The observed NULL fdPartyType error follows from absent EventType-34 configuration. Next: trace the reward vector consumer; find the exact second PartyType/SubParty resource/loader; fetch the full PartyJoinOK and PartyUserInfo serializers and compare parser order; only then seed DB and modify procedure/handler if a demonstrated mismatch exists. No C# or DB mutation and no build/live test in this checkpoint.


### PartyJoin serializer parity addendum — 2026-12-28
Server `CompetitionEvent_PartyJoinOK.cs` matches Client PartyJoinOK parser VA `0x14079D460`: status Int32, PartyType/SubPartyType Int16, count Int32, 20-byte rows. Client downstream consumer `0x141666610` reads only the first three DWORDs from each row and advances 0x14 bytes. Leave this serializer unchanged for the current DB NULL failure. Research `essencompetitionevent_itempoint.txt` supplies four PartyType-148 item rows (132388/132394/132400/132406; points 100/1000/10000/50000), corroborating Atelier PartyType 148; no PartyType 149 row. WinnerReward resource has no fdEventType 34 and CompetitionPointReward has no fdCompetitionType 34. This does not prove zero Join rewards. Continue from report §§9–10; next callsites are PartyUserInfo parser VA `0x14079CC00` and reward consumer `0x141666400`. PartyType149 and all SubPartyType values remain unproven.


## 2026-12-28 — Latest G01 frontier: PartyUserInfo populated-layout mismatch

- Active branch `work/r187237-room-inner-opcode-compat`; Client SHA-256 `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`.
- Client parser VA `0x14079CC00` reads status DWORD, PartyType WORD, SubPartyType WORD, then first top-level count DWORD. Each first-level record consumes eventType byte, two DWORDs, nested count DWORD, nested byte-pairs and one trailing byte. After the first collection it reads two DWORD footer fields and a second top-level count, followed by a second nested collection.
- Server `CompetitionEvent_PartyUserInfo.cs` populated rows currently serialize eventType + point + accPoint + rewardLevel + ReceivedSeasonPassRewardLevel + zero DWORD. The Client treats the current rewardLevel DWORD as nested count; the subsequent flat fields do not match the nested byte-pair grammar. Populated PartyUserInfo is therefore not structurally proven and likely misaligns parsing when rows exist.
- Empty branch writes count=0 and three zero DWORDs; this aligns with parser's two DWORD footer reads plus second-list count=0. Only structural parity, not UI acceptance.
- Full boundary and next exact callsites: `reports/R188607/G01_R188607_PartyUserInfo_Client_Parser_vs_Server_Serializer.md`; callback invoked via manager vtable +0x2158 at `0x14079D1FA–0x14079D247`. Trace nested builders `0x14079CD20–0x14079CE21` and `0x14079D070–0x14079D1EE`; then inspect real `usp_competitionEvent_partyUserInfo` result sets.
- Do not patch serializer until nested semantics, footer values and DB schema are proven. No C# or DB mutation, build or live Client test in this pass. EventType-34 PartyJoin DB seed remains separate; PartyType149/SubPartyType are still unproven.


### 2026-12-29 — PartyUserInfo parser refinement / stored procedure consumer
- Client parser VA `0x14079CC00` byte grammar refined: first collection outer byte key + two DWORD scalars + DWORD child count + byte-pair children; Client builds nested byte→byte map. Client inserts first collection into manager state at `+0x96F0` before invoking callback. Then reads two DWORD footer values and a second collection count; second collection is outer byte key + DWORD child count + byte-pair children, with child pair packed to WORD at `0x14079D1C4–0x14079D1CE`.
- Callback at `0x14079D1FA–0x14079D247` is vtable slot `+0x2158`. Call carries PartyType, pointers to the two scalar locals, two footer DWORDs and second collection pointer. First collection is already stored on manager; don't claim callback receives both collections directly. Semantic field names and callback implementation remain unproven.
- Server procedure consumer in `CompetitionEventHandle.cs` expects `point`, `accPoint`, `rewardLevel`, `eventType`, `ReceivedSeasonPassRewardLevel`, `SubPartyType`; SubPartyType is overwritten per row. This does not prove deployed stored procedure body or result values.
- Current flat serializer remains invalid for populated packets: rewardLevel is parsed as child count, but following fields do not provide that many byte pairs + trailing byte; final DWORD does not frame footer DWORDs + second-list count. Empty zero path is only structurally aligned.
- Current Atelier resources: SeasonPass NewSeasonPassKind=19/NewSeasonPassGroup=1; MyAtelierCollection CollectionGroup=23/CollectionType=187; these do not prove PartyUserInfo maps. PartyType148 remains resource-backed; PartyType149/SubPartyType unproven.
- Full report: `reports/R188607/G01_R188607_PartyUserInfo_Client_Parser_vs_Server_Serializer.md` §§7–10. No code/DB mutation, build or live Client test. Next: resolve callback target, capture live `SHOW CREATE PROCEDURE` and representative rows, then make a proven serializer fixture.

### Callback interface trace — 2026-12-29
- Refined the callback boundary: 0x14079D1FA–0x14079D247 loads parent this+0x6618, then indirect-calls interface vtable slot +0x2158.
- The failure/cleanup path 0x14079D2B4–0x14079D2C4 calls slot +0x2160 on the same interface pointer.
- Setter 0x1406C3AD0 writes RDX to [RCX+0x6618]; its function pointer is present at .rdata VA 0x141D78268. This confirms the field is explicitly assigned, but does not identify the runtime assigned object or slot target.
- Numeric-offset xrefs elsewhere were excluded as unrelated class layouts. Concrete callback semantics remain unproven.
- Next: trace parent construction and setter invocation to identify the assigned interface object and its +0x2158/+0x2160 methods; obtain live usp_competitionEvent_partyUserInfo definition and rows before changing the serializer. No production changes, DB mutation, build or Client test.


### PartyUserInfo callback/data-consumer frontier — 2026-12-29
- The parser's first virtual call is resolved: `CTRNetEventHandler` vtable `0x141F51F08`, +0x2158 -> `0x141625C40`; failure +0x2160 -> `0x141622EC0`. See focused report §12.
- Success wrapper conditionally calls `CTRLobbyUI+0x2D00+0x30` vtable +0x40, but the runtime listener class and non-null writer are not yet identified. Constructor initializes this field to null; absence of a direct writer in the inspected xref set is not proof of permanent null.
- The second collection and both footer DWORDs independently flow to `0x1401E9FF0`; its global second-map model is `0x142B045F0+0x40`. Numeric record key 20001 gets footer values at payload +0x48/+0x4C. The consumer also cross-looks up first-list data and updates property `MyPoint`.
- Research Auction Popup GUI contains `MyPoint1`, `MyPoint2`, `MinPoint`; Trading Post Contribution Point Type102 is a separate resource concept and must not be equated with MyPoint.
- Next: identify the optional listener registration writer and keyed-record implementations (+0x80/+0xA8), then obtain live `usp_competitionEvent_partyUserInfo` definition and representative rows. Do not edit serializer/DB until the row-to-wire contract is grounded. No production source, DB or resource change; no build/client verification.


### PartyUserInfo generic property and auxiliary vector caveat — 2026-12-29
- `MyPoint` is a reused property key: `0x1401AFF2B` independently looks it up, sums count fields from item IDs `0x4B1` and `0x4B2`, and writes the formatted result. It is not Auction- or PartyUserInfo-specific; Auction GUI names are only a naming correlation.
- `0x1401EA3E4` performs a keyed record-20001 lookup and, separately, processes its incoming R8 vector. Do not assume that vector belongs to the keyed record.
- The vector consumer `0x141666610` uses 20-byte stride and reads only the first three DWORDs; `0x141666400` resolves item descriptors for a subset of first-DWORD codes. The trailing eight bytes are not used in this specific loop and remain semantically unknown.
- Next: find the R8 producer/caller and consumers of trailing bytes, trace optional CTRLobbyUI listener registration, then obtain live PartyUserInfo stored-procedure body/results. No production C#, DB, build or live Client change/test.


### PartyUserInfo mission-message frontier — 2026-12-29
- RTTI: 0x142B648D0 is CMissionMsgDispatcher; 0x142A9B050 is separate CGameManager.
- PartyUserInfo success inserts type-1 IDs/values (48,1),(27,1),(28,1),(93,1). Type 1 increments ID-indexed state, then map replay routes type16 to a nested-state matcher that marks matching slots and may send type17 update. Meanings of IDs are unknown.
- Optional listener remains unresolved: CTRLobbyUI+0x2D00+0x30, calls +0x40 in PartyUserInfo wrapper and +0x88 in lifecycle method 0x14123F350. Destructor clears +0x2D00; no direct non-destructor field writer found, but helper/alias registrations are not ruled out.
- Next: verify IDs against current R188607 condition/Atelier definitions; follow indirect listener registration paths; obtain live usp_competitionEvent_partyUserInfo body/results before serializer design. No production code, DB, build or Client change/test.


### PartyUserInfo GroupList crosswalk frontier — 2026-12-29
- Mission resources are loaded by Client wrappers: ConditionGroup descriptor at 0x141722EFF -> 0x14171DA90; GroupList descriptor 0x141722FF8 -> 0x14171E8E0; MissionInfo descriptor 0x1417231D6 -> 0x141720480.
- GroupList loader indexes by first column fdNum. PartyUserInfo values 27/28/48/93 map to mission/group 52/52, 53/53, 86/86, 135/135. All four corresponding mission entries are explicitly valid only on 2021-01-01; do not treat as 2025 Atelier content.
- GroupDesc fdGroupNum 48/93 rows are separate numeric collisions; do not confuse with GroupList fdNum 48/93.
- Next: resolve exact runtime type16 map owner/loader population, optional CTRLobbyUI listener registration, and deployed usp_competitionEvent_partyUserInfo definition plus sample rows before serializer design. No production C#, DB, build or live Client test.


### Corrected PartyUserInfo resource/replay bridge — 2026-12-29
- Separate contexts: dispatcher +0x08 resource indexes; dispatcher +0x10 D60 configuration/counters/replay; D60 +0xD50 replay map; dispatcher +0x18 type16 state context.
- Resource indexes: ConditionGroup +0x00/+0x10 keyed fdGroupNum and +0x20 keyed fdConditionNum; GroupList +0x30 full map and +0x60 fdNum membership set; MissionInfo +0x40.
- D050 0x14172D050 is the conditional bridge: D60 outer key -> child group key -> ConditionGroup aggregate -> GroupList fdNum membership test -> primary group rows -> derived vectors -> D60 +0xD50. D050 may emit type15/type12; D50 replay later sends type16 to +0x18.
- PartyUserInfo type1 pairs (48,1),(27,1),(28,1),(93,1) update D60 counters through D9D0 and call D050; D050 requires D60 +0 outer rule and additional gates. Do not claim all IDs replay.
- Group crosswalk: 27->52->condition73; 28->53->74; 48->86->203/347/348; 93->135->302/303/304. fdNum membership includes 73/74/203 but not remaining listed IDs. Static crosswalk only.
- Next: find D60 +0 rule-map producer, prove which four IDs pass, trace D050 vector/type12/type15 outputs, optional CTRLobbyUI listener, and obtain live SP body/results before serializer fixture. No code/DB/build/live-client change/test.


### PartyUserInfo ID semantic correction — 2026-12-29
- The wrapper sends (48,1),(27,1),(28,1),(93,1) via outer dispatcher code 0 / operation 1; these update counters and replay through type16.
- Type10 feeds the type16 state context from resourceContext+0x20, a ConditionGroup secondary index keyed by fdConditionNum (built by helper 0x141721760). Type16 consumes the state indexes at dispatcher+0x18.
- Therefore PartyUserInfo IDs are ConditionNum in this route: 27->group34/type0/op4/goal0; 28->group34/type2/op2/goal2; 48->group40/type16/op3/goal0; 93->group41/type2/op2/goal1. The same numeric values also occur as GroupList fdNum, but GroupList is a separate resourceContext+0x30 tree and is not this path. The earlier GroupList semantic inference/2021 validity conclusion is withdrawn for these PartyUserInfo IDs.
- Read focused report §16 for the complete static dataflow and remaining proof boundary. Next: trace cloned ConditionGroup record through 0x14171B4B0/type16 UI consumer, continue optional CTRLobbyUI listener trace, then obtain live SP definition/sample rows before serializer edits.


### PartyUserInfo ID-domain correction — 2026-12-29 (supersedes prior §16 interpretation)
- Actual wrapper route: PartyUserInfo pairs -> outer dispatch 0 / operation 1 -> 0x14172D9D0 -> D050. The wrapper does not dispatch Type10.
- D050 uses DWORD1 to search D60+0. Type9 case calls C8A0 with fdGroupNum; C8A0 retrieves the first primary ConditionGroup row for that group and uses row+0x08 (fdType) as the D60 root key. Primary ConditionGroup map is keyed by fdGroupNum and preserves the first row.
- Type10 is a separate ConditionNum path through 0x14171B280 -> resourceContext+0x20. The same IDs occurring as fdConditionNum are numeric collisions; they are not the PartyUserInfo operation-1 contract. Use the new report §17, not the prior §16 semantic claim.
- Table-derived first-row candidates: fdType27=9 groups; fdType28=0; fdType48=16 (13 first ConditionNums also exist as GroupList fdNum); fdType93=19 (none also exist). GroupList membership check in D050 is conditional and is not a blanket reject. Runtime root population/additional gates remain unknown.
- Next: trace active Type9/Type10 producers and D050 output vectors; continue optional listener registration; obtain live PartyUserInfo SP body/sample rows before serializer changes. No production code/DB/build/live-client test.


### G01 dependency graph and optional Lobby listener frontier — 2026-12-29
- ConditionGroup indexes: primary fdGroupNum +0x00, aggregate fdGroupNum +0x10, aggregate fdConditionNum +0x20; helper 0x141721760 consumes (fdConditionNum,fdGroupNum), while GroupList remains +0x30/+0x60.
- Type10 B280 clones ConditionGroup aggregate; B4B0 derives linked DWORDs from pointer array at clone+0x08 (entry+0x04), creates reciprocal state links in +0x00/+0x10 and emits Type9. Type9 C8A0 updates D60 relations; D050 applies further filter/evaluation/mode gates and can create D60 replay +0xD50 / side operations. This is separate from PartyUserInfo's direct op1 route in report §17.
- CTRLobbyUI +0x2D00 optional listener is used by many slots (+0x40, +0x88, +0xA0, +0xD0, +0x160/+168/+170/+178/+180, +0x1D8/+1E0). 0x14123CA65 syncs two DWORDs into listener+0x38/+0x3C and stores pointer on owner +0x2C80+0x18 if present. Destructor cleans; no direct non-null constructor/writer found. Class/registration and Event Map ownership remain unproven.
- Next: identify D60+0 outer-rule producers and active Type9/10 calls; trace CTRLobbyUI +0x2C80 owner and generic insertion helper; obtain live usp_competitionEvent_partyUserInfo definition and sample rows before serializer edits. No production/DB/build/client change.


### PartyUserInfo fdType=28 root-map caveat — 2026-12-29
- D60+0 root map, D60+0x10 parent dispatcher pointer. D050 searches D60+0 by the PartyUserInfo ID; root miss skips per-root child/dependency processing.
- Type9->C8A0 follows D60+0x10 -> dispatcher+0x08 ResourceContext; looks up primary GroupNum row and uses row+0x08 (fdType) as D60+0 root key. Loader retains first row per group.
- Current Research ConditionGroup blob: fdType27 has 9 primary groups; fdType28 appears in 9 secondary rows and has no primary group row (all groups primary fdType27); fdType48 has 16 primary groups; fdType93 has 19. Therefore Type9/C8A0 cannot create root28 from the current shipped table.
- This suggests PartyUserInfo (28,1) increments a counter but misses root28's dependent update unless another writer or different installed resource creates it. Not yet a live Client/blank-Map diagnosis.
- Next: audit alternate D60+0 writers, root-miss outcome, installed resource hash and live SP rows. No serializer/DB patch or build/client test.


## 2026-12-29 — PartyUserInfo D60+0 alternate-writer audit closed

- Revalidated the exact Client EXE SHA-256. D60 is allocated once by the Mission dispatcher singleton; D60+0x00 is its root map, D60+0x10 is the dispatcher backpointer.
- Type9 -> `0x14172C8A0` is the only direct root-creation callsite found in the full .text direct-call scan. The similar helper insertions at `0x14172D025` and `0x14172D6C0` are into D60+0xD20 and D60+0xD50 respectively; other checked sites use temporary maps.
- D050 root miss bypasses the root-specific dependency loop but may still emit operation15 and populate the D60+0xD50 replay map; later type16 replay is separate.
- The current Research ConditionGroup resource has zero retained primary fdType28 groups, so Type9/C8A0 cannot create root28 from that resource. This remains a static Client-resource mismatch candidate, not proof of the live Atelier page failure.
- Next: trace Type10/B4B0 operation9 GroupNum production for groups 3691–3699, verify installed resource identity, and continue PartyUserInfo nested field/DB contract analysis without speculative serializer/DB changes. No production source, SQL/DB, resource, build or live Client test was changed/performed.


## 2026-12-29 — Correction: fdType28 under Groups 3691–3699 is legacy Chaos War, not Atelier evidence

- Research GroupList rows `2992..3000, mission70..78, group3691..3699`, GroupDesc labels and MissionInfo 70–78 identify these groups as contribution-point missions in the legacy Chaos War Zone, with 2021-01-01 start/end. Their ConditionGroup order is primary Type27, Type0, secondary Type28. A root28 is not required by this layout.
- Accordingly, the §21 static absence of primary Type28 remains a correct structural observation, but **must not be presented as a likely cause of the 2025_atelier Event page blank**. Close this candidate unless a direct Atelier resource/call edge appears.
- Type10 path correction: dispatcher case `0x141722A31–0x141722A4D` calls B280 with dispatcher+0x18 context; B4B0 builds GroupNum↔condition-key relations from row pointers. A separate B8F0 consumer sends outer op `0x15` (21). None is an alternate D60+0 root writer or a Type9/C8A0 call.
- Next continuation: return to PartyUserInfo nested row/footer semantics and actual `2025_atelier` resource/call data. Do not keep spending G01 effort on legacy Groups 3691–3699. No code/DB/client asset changed or tested.

## 2026-12-29 — Atelier TeamIndex / PartyType crosswalk saved

- Current Atelier GameRoomUI entry 8 sets TeamIndex1=148. Client parser stores it as WORD at object+0x3BFC; room-count code compares against base and base+1. This supports the current 148/149 adjacent room-index pair.
- Type47 PartyType gate separately accepts 148/149. ItemPoint catalogue has four rows for PartyType148, not 149. The separate Scenario data still has 127/128 matching Winter2024 Last Chaos (GameRoomUI base127); treat Atelier's copy as legacy unless a TeamJoin callback edge proves it is active.
- Existing Server PartyType lookup is not EventType-scoped: latest UserCompetitionEventPartyInfo row by UserNum can override login state. A log 149/0 is compatible with the pair but can still be stale/login data. EnsureDefaultSubParty returns first configured mapping or 0.
- Added dedicated crosswalk report. No DB, C# or Client resource changes; no build/live test.
- Closed a callback listener false lead: [CTRLobbyUI+0x2D00] points to child, then child+0x30 is listener. +0x2D30 stores are unrelated object members; 0x14123BD70 is a zeroing cleanup store. Listener registration writer remains open.
- Next: prove same-session PartyType source and exact EventType34/PartyJoin data contract, then member count/SubPartyType/reward rows and nested PartyUserInfo schema. Keep serializer/DB unchanged meanwhile.


## 2026-12-29 — Direct Type47 Atelier constructor / Gate proof

- The Atelier Type47 factory at 0x14105AD25–0x14105AD49 allocates 0x308 and calls constructor 0x14016BB50. Its constant strings name 2025_Atelier Lobby, TeamJoin GUI template and Atelier_Leaflet resource.
- Constructor writes +0x1E8=34, +0x1EC DWORD 0x00960093 (WORD lower=147, upper=150), +0x1F4=386.
- Activation method 0x14016CCC0 calls 0x140D3F510. Gate reads manager+0x9788 and rejects values <=147 or >=150 from this instance's +0x1EC/+0x1EE. Exactly 148/149 pass.
- Type47 method 0x14016E940 reads +0x1E8 and inserts the value as a key into Client manager +0x96F0 through 0x14015FB90. Numeric 34 aligns with Server useCompetitionEvent=34, but DB schema/rows and SP success remain unknown.
- Generic EventChannelRenewal PartyTypeMin/Max parser is separate; old data ranges are 90–105. It does not supply Type47 bounds.
- This removes ambiguity over which two PartyType values the active Atelier Type47 gate accepts. Direct TeamIndex1→PartyType assignment still not proven; do not use stale Scenario values 127/128.
- Next: trace exact TeamJoin/PartyJoin UI callback and wire body; decide how the DB procedure selects/returns 148/149, member counts, SubPartyType and rewards. Keep populated PartyUserInfo serializer and DB untouched until sample rows/SP body exists.
- No production C#, SQL/DB or Client resource changed; no build, DB runtime, server startup or live Client test.


## 2026-12-29 — Party TeamJoin wire-path separation

- Type47 RandomJoin GUI action at 0x140D4FCEA flows via 0x140D50740 to builder 0x140739F50, which writes opcode 0x00CF/207 at 0x14073A165 and hands the frame to 0x1406E8F90.
- Opcode TSV says 207 is QUICK_JOIN_REQ; Competition Event PartyJoin is wire220. RandomJoin packet fields must not be treated as PartyJoin fields or PartyType input.
- SelectJoin at 0x140D51AA2 is a generic GUI action registration descriptor only in the traced path. No outgoing PartyJoin opcode was proved.
- Server PartyJoin handler currently doesn't consume PacketReader fields; SP/state determines the values observed by subsequent handlers. But the Client 220 body remains unknown; do not conclude it is no-body.
- Continue by finding actual Client wire220 callsite/receive body and the registered SelectJoin action consumer. Preserve no speculative PartyJoin DB seed or populated serializer change.
- No production C#, SQL/DB, resource, build or live Client test was changed/performed.


## 2026-12-29 — Main DB dump availability boundary and PartyJoin diagnostic

- Main tr_game_db SQL payload is not present in repo; README records only a 175,143,181-byte Git LFS pointer (SHA-256 0777dd38e1bfa7884d05abf82eb3d3a7f5f82439f265d2390d94b5e1d0a08076). Available 2026-09-23 SQL file is an eight-table tr_game_db_log schema only.
- Added database/diagnostics/G01_Atelier_PartyJoin_ReadOnly_Discovery.sql to inspect actual routine definitions/signatures, table/column metadata, and existing PartyType/SubPartyType/PartyPoint distributions using INFORMATION_SCHEMA and guarded SELECTs only.
- No DB rows or DDL changed. Live PartyJoin procedure body, EventType 34 row source, member count, SubPartyType, rewards and PartyUserInfo nested result remain unverified.
- Next: execute diagnostic against active DB and preserve all output, then derive a backed-up, reversible migration only from verified Client+DB contract. No production source/build/live Client run.


## 2026-12-30 — Live Atelier DB contract and EventType-scoped R188607 fix

- User supplied live tr_game_db / MariaDB 10.4.28 procedure bodies, signatures, table columns and Party/SubParty/point results. Full contract is in `reports/R188607/G01_Atelier_Live_DB_Procedure_Contract_2026-12-30.md`.
- PartyJoin auto-assigns the least-populated GameDataCompetitionEventInfo PartyType for active EventType. Requires matching EssenCompetitionEventInfo definition rows; reported EventType34 target lookup currently has no rows.
- UserCompetitionEventPartyInfo has no fdEventType. R188607 membership precheck, login persisted-row resolution and already-joined exception fallback now JOIN EssenCompetitionEventInfo and filter the active EventType. Non-R188607 legacy lookup preserved.
- PartyUserInfo SP returns multiple event rows with PartyType/EventType but no ORDER BY. R188607 header SubPartyType now selects only active EventType+PartyType; all returned event rows remain in the Client collection. Account SubPartyType is explicitly set to zero when no current SubParty is present. Other profiles retain old behavior.
- No SubParty maps for 148/149 were supplied; do not invent values. addPoint does not update EventType34 team aggregate in the supplied routine.
- Added live report, read-only status diagnostic and static acceptance script. No DB rows, procedures, settings or Client assets changed. No build or live Client regression has been run.


## 2026-12-30 — PartyJoin exception fallback kept profile-isolated

- Follow-up review identified the shared PartyJoin `already join party` exception catch as another path requiring the same profile gate as the pre-check.
- The helper now receives `eventScopedLookup`; R188607 scopes through EssenCompetitionEventInfo, and other profiles retain the legacy resolver.
- Acceptance test asserts both branches. Not run yet.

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
 
## 2026-12-30 G01 continuation — personal AddPoint procedure crosswalk

The supplied 2026-12-29 MariaDB routine export has now been read in full. `usp_competitionEvent_addPoint(userNum,point)` is already compatible with the **personal arithmetic** for EventType34 when an active user membership row matches `EssenCompetitionEventInfo.fdEventType=34`: EventType34 bypasses the daily-cap branch and reaches the ELSE update of personal `UserCompetitionEventPartyInfo.fdPoint/fdAccPoint` by the same delta. The later aggregate-update gate also excludes 34. Do not patch its whitelist to include 34 or add Atelier team aggregates.

The supplied `usp_competitionEvent_pointReward` uses `EssenCompetitionEventInfo.fdGroup` to choose aggregate `GameDataCompetitionEventInfo.fdPoint` versus personal `UserCompetitionEventPartyInfo.fdAccPoint`; Atelier's actual reward request/ACK/resource path is still unproven, so do not seed `fdGroup` or reward rows yet.

Focused report: `reports/R188607/G01_Atelier_EventType34_Personal_AddPoint_DB_Crosswalk_2026-12-30.md`. This is a routine-export crosswalk, not live DB runtime verification. The AddPoint procedure itself does not consume Potion inventory and has no explicit transaction. Raw1150 remains capture-only until the Client status0/status4 selection, persistent inventory consume contract, and atomic transaction are proven. See the focused report for exact boundaries.


## 2026-12-30 G01 follow-up — ItemPoint acceptance harness syntax fix

The existing raw ItemPoint acceptance script contained a duplicate top-level `const connection` declaration and therefore could not parse under Node. The duplicate declaration has been removed and the script now guards the EventType34 personal AddPoint DB crosswalk (personal-only; no inventory consumption). This is a source correction, not a test-pass claim: local repository access failed at DNS resolution in this session, the manual GitHub workflow was not dispatched, and no Release build was run. Resume Client raw1303 status selector/callback trace and the user's read-only DB inventory-consumption result. Keep raw1150 capture-only and do not add team aggregates.


## 2026-12-30 G01 — Raw1150 Client sender and raw1303 branch crosswalk

The SHA-verified R188607 executable now provides a complete static request-initiation chain: action code 0x00B2 checks the loaded ItemPoint map for exact (ItemNum, current PartyType), opens a confirmation callback at 0x140F23050, and that callback invokes the raw1150 serializer at 0x14070DA90. Wire body is [ItemNum:Int32, 1:Int32]. The four known Atelier Potion rows are only PartyType148; PartyType149 still has no corresponding row for those IDs and must not be called a second team.

Raw1303 is three Int32s plus one byte. Status4 updates two personal counters by separate deltas, refreshes one ItemNum through raw542, then invokes vslot +0x21B8. Status0 adds the first delta to both counters at map key zero, refreshes raw1280 and raw542, then invokes +0x21B0. Other nonzero/non4 statuses invoke +0x21C0. Do not assign status names or hardcode a reply status until the server response contract is captured. Earlier mapping of those callbacks to MSG_ADD_COMPETITION_EVENT_POINT / MSG_CONTRIBUTE_SUCCESS is withdrawn because the lookup constants did not match the corresponding stringtable positions.

Persistent item debit and atomicity remain the hard blocker. The supplied AddPoint routine remains personal-only and does not debit inventory. Raw1150 stays capture-only. See report `reports/R188607/G01_Atelier_ItemPoint_Startup_Load_and_First_Runtime_Use_2026-12-30.md` sections 15–16.


## 2026-12-30 G01 — raw1303 callback messages resolved by header-adjusted string indices

Correction to the prior continuation note: the previous withdrawal of the UI message labels was caused by counting the `LANGUAGECODE\tTHAI` header as a string entry. The Client uses zero-based string ordinals after that header. The exact mappings are now:
- Status0 / callback +0x21B0 / 0x1416268D0 / key 0xB01 → MSG_CONTRIBUTE_SUCCESS.
- Status4 / callback +0x21B8 / 0x141626A50 / key 0x9F8 → MSG_ADD_COMPETITION_EVENT_POINT (%d).
- Status1 / callback +0x21C0 / 0x141626B40 / key 0x777 → HS_ERR_UNKNOWN.
- Status2 / same error callback / key 0x3C7 → FAILED_CANNOT_CONTRIBUTE_MORE_TODAY.
- Status3 / same error callback / key 0xB1D → MSG_DRHELL_BATTLE_CANNOT_INPUT.

Status4 is the strongest Client-side candidate for a raw1150 ItemPoint Potion success because it uses two separate point deltas and displays a numeric point-added toast. This does not prove the Server must send status4; no live raw1303 response to raw1150 has been captured. Do not hardcode it. The read-only inventory diagnostic now also inventories named item/use/delete/consume procedures, schema-wide triggers and scheduled events; await the output and exact definitions before designing the atomic debit + personal-score operation. Raw1150 stays capture-only, no team aggregate.


## 2026-12-30 G01 — raw1150 response registration is also static-proven

The Client initializer at 0x14074BF4F invokes 0x140767300 with request raw1150 (0x047E), response count 2, raw1303 (0x0517) and raw1258 (0x04EA). The helper iterates both WORD response IDs and stores them under the request registration structure. The opcode-name table identifies raw1303 as success ACK and raw1258 as failure ACK. Raw1258 still has no dedicated payload parser in the examined receive dispatcher.

The raw1303 status feedback is also mapped in Section 16 of the focused report. Status4 / MSG_ADD_COMPETITION_EVENT_POINT is the strongest raw1150 Potion-success candidate, not yet a proven Server contract. The remaining work is now chiefly inventory mutation/atomicity and the live Server status/ACK contract.


## 2026-12-30 G01 — status4 vs status0 map-key boundary

The raw1303 parser updates different pair-store keys by status. Status4 reads `useCompetitionEvent` and uses its integer value (34 for Type47 Atelier) as the key, updating the active EventType pair. Status0 explicitly parses literal `"0"`, updates only key 0, and additionally requests raw1280 PartyInfo refresh. Thus status0 cannot by itself update Type47's key-34 point display; status4 is required for the raw1303 ACK path to increment the Atelier score shown by that page.

This is static Client proof, not a live Server packet sample. Keep raw1150 capture-only until persistent inventory debit and personal-score update are one atomic DB operation and the raw1303 response is validated. No team aggregate.


## 2026-12-30 G01 — Shared ItemPoint UI gate / fourth resource field boundary

Client disassembly shows three UI callers of the shared exact ItemNum/PartyType helper `0x140CBF290`: `0x140F1D648`, `0x1412BFBEE`, `0x14134909C`. Each checks action `0x00B2`, passes the selected ItemNum and current PartyType, and reuses confirmation callback `0x140F23050` plus the raw1150 serializer `0x14070DA90`. The full screen labels of the two extra callers are not assigned yet.

The dedicated ItemPoint parser `0x140CE2E40` performs three integer conversions and stores a 12-byte record (first two numbers in the first eight bytes, third number at +8); it does not convert/store the fourth `fdAddSeasonPassPoint` boolean in this runtime map. Server-side use of that boolean remains unknown, so do not infer `fdAccPoint` update amount from the boolean alone.


## 2026-12-30 G01 — raw1258 failure ACK default-path classification

The raw1150 request registration statically associates raw1303 and raw1258 as its two response IDs. The raw1258 slot in the examined receive dispatcher resolves to `0x1406E59D7`, whose generic diagnostic branch calls `0x1407608A0`, logs `[%s]Unknown. protocol=%s` using context `CCommunityClient::dispatchPacket`, and releases the temporary diagnostic buffer. No typed raw1258 payload reader or packet-specific callback is selected on that slot.

Keep the distinction explicit: the opcode-name table/registration calls raw1258 a failure ACK, but the examined Client dispatch path has no dedicated parser. Its body schema and any alternate subsystem handling remain unknown. Do not send a guessed empty/structured raw1258 ACK. Continue with raw1150 capture-only until the deployed persistent inventory mutator and atomic personal-score transaction are proven.


## 2026-12-30 G01 — raw1258 pre-dispatch bookkeeping qualification

The inbound dispatcher `0x1406C7380` calls `0x140767240` at `0x1406C7423` before the raw parser table, passing `client+0x188` and the incoming raw opcode. The helper looks up the opcode's registered node and, when present, clears its state byte at node+2 recursively across its child nodes. The raw1150 initializer `0x140767300` builds the request/response registration nodes for raw1303 and raw1258.

Therefore a registered raw1258 does trigger generic response-state bookkeeping, but this is not a typed payload parser or ACK callback. After that pre-dispatch side effect, raw1258 still reaches `0x1406E59D7` and the generic `Unknown. protocol=%s` diagnostic. Its body schema remains unknown; do not send a guessed empty/structured failure ACK.


## 2026-12-30 G01 — Live ItemPoint Inventory SQL results received

User supplied the executed READ-ONLY SQL output (`ผลsql.txt`) from `tr_game_db` / MariaDB 10.4.28.

- ItemPoint descriptors:
  - 132388 → `fdCharacter=0, fdPosition=178, fdItemKind=69`
  - 132394 → `fdCharacter=0, fdPosition=178, fdItemKind=70`
  - 132400 → `fdCharacter=0, fdPosition=178, fdItemKind=71`
  - 132406 → `fdCharacter=0, fdPosition=178, fdItemKind=72`
  The exact legacy deletion predicate routes these to `tblAvatarUser`.
- The query over `tblAvatarUser` + `tblAvatarUserCharacter` found no owned rows for any of the four ItemNums. There is currently no Potion stock in the queried inventory snapshot. Both inventory stores and `UserCompetitionEventPartyInfo` / `EssenCompetitionEventInfo` are InnoDB; matching triggers/scheduled events had no rows.
- Live `usp_deleteUserItem` and `usp_deleteUserItemList` bodies start transactions and commit internally. `usp_subtractByType` types 100/400 call the former. Exclude all three from a wrapper that needs a single atomic inventory+score transaction: MariaDB documents that `START TRANSACTION` implicitly commits an existing transaction.
- Live `usp_competitionEvent_addPoint` updates personal `fdPoint) and `fdAccPoint) for EventType34 and its aggregate whitelist excludes 34. The body has no explicit transaction start/commit or nested procedure calls, making it a candidate inside a single outer transaction. It silently leaves when the active setting or membership row is absent; validate membership and verify score deltas before commit.
- Next frontier: design a dedicated raw1150 transaction with direct DML on `tblAvatarUser` plus personal EventType34 score update, and obtain one Potion on a dedicated test account through the normal reversible grant path before exercising consumption. Keep raw1150 capture-only until implementation/build/live verification. No team aggregate or PartyType149 potion assumptions.


## 2026-12-30 G01 — ItemPoint Collection-cleanup side effects remain to be checked

The live `usp_deleteUserItem` routine does more than decrement `tblAvatarUser.fdCount`: it looks up `EssenItemCollectionDesc.fdPoint`, adjusts `UserItemCollection.fdPoint`, deletes a matching `UserItemCollectionElements` row, and decrements `UserItemCollection.fdReleasedItemCount` if that row existed. The first diagnostic did not inspect these rows for ItemNums 132388/132394/132400/132406.

A focused READ-ONLY diagnostic is now committed at `database/diagnostics/G01_Atelier_ItemPoint_AtomicDebit_Cleanup_ReadOnly.sql`. Do not replace the helper with narrower direct DML until the Collection effects are checked; otherwise the new raw1150 operation could desynchronize Collection state.


## 2026-12-30 G01 — Raw1303 outbound send path resolved

The active R188607 Server receive path intercepts raw1150 before the shared logical opcode switch and currently sends no ACK. The raw1303 name is not a legacy enum member, R188607 logical alias or approved broad TX entry.

`ClientConnection.SendAsync(NetPacket)` applies profile TX resolution. `SendAsyncRaw(NetPacket)` calls `EncryptPacket(payload, false)`, bypassing outer TX translation while preserving the common framing/encryption path. Thus the eventual raw1303 ACK should be a dedicated R188607 raw packet sent through `SendAsyncRaw`, not a synthetic enum value/global mapping. This seam skips normal `ProtocolDump.Tx`, so the future ItemPoint handler needs its own explicit request/result/response log.

The new follow-up READ-ONLY SQL also inspects Collection table engines/keys, score membership keys, active event settings, EventType34 PartyType 148/149 definitions and event-scoped membership. No sender, serializer, handler, SQL mutation or DB write has been implemented.


## 2026-12-30 G01 — C# transaction owner boundary

The shared `MySqlCommandHelper` always creates/opens its own connection and has no transaction-injection API. It must not be used for separate pieces of an atomic raw1150 operation. The future handler should own one direct `MySqlConnection` and `MySqlTransaction`, bind all commands and the transaction-neutral AddPoint call to that same transaction, validate before/after deltas, then commit before emitting raw1303. No production code has been changed.


## 2026-12-30 G01 — Normal test-stock grant path found, not executed

The user-supplied routine output shows `usp_giveItemByUserNum` resolves items by `(fdCharacter,fdPosition,fdItemKind)` and updates/inserts `tblAvatarUser` for ordinary inventory. It starts/commits its own transaction and therefore can only grant a dedicated test Potion before the raw1150 test, never inside the combined debit+score transaction.

The four known descriptor tuples are `(0,178,69)` through `(0,178,72)` corresponding to ItemNums 132388/132394/132400/132406. The cleanup READ-ONLY SQL now captures `information_schema.PARAMETERS` for exact routine signatures. No item grant has been performed; wait for the signature and a selected test account.


## 2026-12-30 G01 — ItemPoint inventory resolved; EventType-34 membership missing

The user's executed cleanup diagnostic returned one existing Potion row in `tblAvatarUser` for ItemNum 132400 with `fdCount=1`. All four ItemPoint descriptors (132388/394/400/406) have `fdCharacter=0`, `fdPosition=178`, `fdCanStack=1`, `fdNotDeleteWhenExpired=0`. There are no matching `EssenItemCollectionDesc` or `UserItemCollectionElements` rows for these four items, so the legacy delete helper's Collection point/element side effects do not apply to the present descriptors. Relevant tables are InnoDB. No grant is necessary and none was run.

Settings are `competitionEventOn=true`, `useCompetitionEvent=34`, but the user query found no `EssenCompetitionEventInfo` definitions for EventType34 PartyTypes148/149 and no linked `UserCompetitionEventPartyInfo` rows. The current `usp_competitionEvent_addPoint` resolves membership through that join and silently leaves when missing, so a successful CALL is not a valid success criterion. The live legacy `usp_competitionEvent_partyJoin` first chooses a PartyType from `GameDataCompetitionEventInfo`, then its AfterProcess reads `EssenCompetitionEventInfo` and inserts membership. The complete GameData main/subparty seed state is not yet known.

Routine metadata signatures are verified: giveItemByUserNum has five IN parameters plus OUT ret; deleteUserItem has four IN plus OUT retval; AddPoint has userNum INT and point BIGINT. The owned 132400 stock makes a separate grant unnecessary for this snapshot. Next: run `database/diagnostics/G01_Atelier_EventType34_PartyJoin_SeedContract_ReadOnly.sql`, then design an R188607-only membership/PartyJoin compatibility path from the exact column/index and data evidence. Preserve the user's individual-score/no-team requirement. Raw1150 remains capture-only; no production changes, writes, builds or tests are claimed.


## 2026-12-30 G01 — EventType34 PartyJoin query complete; personal scoring boundary corrected

The latest user READ-ONLY SQL output confirms: no EventType34/PartyType148 or 149 rows exist in EssenCompetitionEventInfo or GameDataCompetitionEventInfo; no SubParty mapping rows for 148/149; no membership row for the user who owns ItemNum132400. EventType inventory ends at 32 (with gaps); Several EventTypes in the list have one PartyType; EventType32→140 is the highest listed EventType and closest listed PartyType to 148/149, so it is a key comparison target. Schema/index contract: Essen event definition PK is PartyType alone; GameData main party PK is (EventType,PartyType); UserCompetitionEventPartyInfo PK is (UserNum,PartyType) and has no EventType column. PartyJoin/AddPoint routine signatures are confirmed, active settings remain on/34.

Do not create PartyTypes148 and149 as opposing score teams. The user corrected the requirement: Atelier EventType34 points are personal; there are no competing scoring factions or team aggregate. Only PartyType148 appears in the four ItemPoint resource rows. The gate's acceptance of 148/149 is not proof both must be assigned.

A further Client/Server distinction is established: Type47 GUI action RandomJoin sends raw207 QUICK_JOIN_REQ; ClientConnection maps this to GameRoomHandle.Handle_RandomEnterRoom. Competition Event PartyJoin is raw220 and goes to CompetitionEventHandle.Handle_PartyJoin. In the generic room handler, only when RoomKindInfo Channel is 46/47 does Account.PartyType & 1 affect Red/Blue room-capacity filtering; this is room placement, not point aggregation. RoomKindInfo.Channel comes from usp_getRoomKindID, and player cap is from enabled EssenCompetitionEvent_PlayerCount rows. Whether Atelier kinds392–402 enter this branch is not yet verified.

Next: compare all single-candidate legacy EventType definitions and GameData/optional subparty/Join reward rows, especially EventType31/PartyType136 and EventType32/PartyType140; read usp_getRoomKindID definition and enabled PlayerCount rows for 392–402; trace raw220 Client payload. Do not seed both 148/149 or execute PartyJoin until the minimum membership behavior and required row values are grounded. Raw1150 stays capture-only; no database write, grant, build or test execution claimed.

 
## 2026-12-30 G01 — EventType32 reference and Atelier RoomKind pending

User SQL confirms legacy EventType32 -> Main PartyType140, with Essen subparties 141/142 (Team A/B) and GameData mappings. Treat this only as a legacy main-party/subparty example; Atelier EventType34 points remain personal, with no team aggregate. Returned point/reward rows cover EventTypes7 and19–22 and do not define Atelier rewards.

The deployed `usp_getRoomKindID` body selects RoomKindID, GameMode, Channel and PlayMode from `essenroomkindid`. `essencompetitionevent_playercount` is keyed by fdRoomKindID and has fdMin/fdMax/fdUse, but actual RoomKind392–402 and player-count rows are still missing.

New read-only diagnostic: `database/diagnostics/G01_Atelier_RoomKind_PlayerCount_PartyJoin_ReadOnly.sql`. Focused report: `reports/R188607/G01_Atelier_EventType34_PartyJoin_RoomKind_Followup.md`.

Next: obtain those exact room/player-cap rows plus SHOW CREATE for PartyJoin and AfterProcess; correlate raw220 Client fields to the live routine and choose a minimal R188607-only single-party membership path. No speculative PartyType148/149, subparty, reward or player-cap seeds. raw1150 remains capture-only.

 
## 2026-12-30 G01 — PartyJoin procedure and RoomKind results

User supplied full schema/indexes and live PartyJoin/AfterProcess definitions. EssenCompetitionEventInfo PK is PartyType; GameDataCompetitionEventInfo PK is (EventType,PartyType); UserCompetitionEventPartyInfo PK is (UserNum,PartyType) and contains personal fdPoint/fdAccPoint but no EventType. RoomKind392–402 and matching player-count queries returned no rows. Active settings are competitionEventOn=true and useCompetitionEvent=34.

Legacy PartyJoin selects PartyType from GameData rows for active EventType; AfterProcess reads matching Essen config and inserts membership. With no EventType34 Essen/GameData Party definitions, generic PartyJoin has no valid Party candidate and cannot safely create membership. Its optional reward behavior makes speculative configuration risky. PartyType148 remains a resource-derived candidate for personal Atelier membership, not yet proven by these SQL results as the sole key. Do not add PartyType149, team/subparty configuration, or RoomKind/player caps.

Updated report: `reports/R188607/G01_Atelier_EventType34_PartyJoin_RoomKind_Followup.md`, commit `7f59b8ea1a2718f7ebf7e9bd280c766985efa56d`.

Next: inspect Client raw220 PartyJoin callsite + R188607 handler; separately trace room IDs392–402 from client resources and server RoomKind loader. Determine whether raw220 is required or Atelier uses a dedicated membership path. Keep raw1150 capture-only until proven.


- Further raw220 lead closure: helper `0x1405CE050` maps kind12 to value 0xDC, but the direct callers serialize outer opcodes 0x0409, 0x0536, 0x00E7 and 0x01AB. This is an inner code/field, not proof of top-level raw220. Updated focused trace §6.


### Current G01 raw220 caller frontier (2026-12-30)

- General R188607 raw220 sender is confirmed: `0x14070D860` writes outer 0xDC plus exactly one WORD body value. Detailed direct callsites and confidence classification: `reports/R188607/G01_Atelier_Raw220_PartyJoin_Sender_Caller_Classification_2026-12-30.md`.
- The PartyType-range caller at `0x1401F28E0` is legacy `EventChannelRenewalUI`, whose checked-in resource SelectIndex=3 points to 2023 Dimension TryOut. It is not proof of the 2025 Atelier caller.
- The other `JoinBtn` handler at `0x1412E15E0` calls PartyType gate and may send WORD [object+0x28]. Atelier TeamJoinBase resource uses `JoinTeam`, so don't equate the two without callback/owner evidence.
- raw220 direct callers include two WORD0 one-time branches and one action-dispatch branch using [r14+0x18]; owners remain unresolved.
- Therefore replace “raw220 sender unknown” with: “general sender/body known; Atelier-specific callback and WORD semantics unknown.” Existing Server raw220 handler has not been validated for this body/ACK and must not be changed speculatively.
- Point storage is also open: itempoint Client resource maps four Atelier items to single PartyType148; UserCompetitionEventPersonalPoint and PointGathering reset bridge remain schema-only until live diagnostic results establish keys/mappings. See `G01_Atelier_EventType34_Personal_Point_Storage_Model_2026-12-30.md`.


### Current G01 PartyJoin request/ACK proof (2026-12-30)

- R188607 RX: raw220 -> logical1706 PartyJoin request; TX: logical401 PartyJoin ACK -> raw1661. Exact source blobs and body schema in G01_Atelier_Raw220_PartyJoin_Sender_Caller_Classification_2026-12-30.md §8.
- Client top-level raw220 body is one WORD. Server Handle_PartyJoin accepts a PacketReader but currently reads none of it; it invokes the generic usp_competitionEvent_partyJoin(userNum,eventType) path. That is a protocol gap, but WORD meaning/Atelier ownership still unproven, so no speculative ReadLEInt16() or mapping to PartyType148.
- Current raw1661 ACK body: result int32; on success PartyType int16, SubPartyType int16, reward count int32, then 5 int32s per reward. PartyUserInfo is a separate packet. Do not conflate these serializers.
- Existing live DB lacks EventType34 Essen/GameData Party definition and RoomKind392–402 rows; diagnostics remain required before DB-dependent implementation.


- New owner cross-check: generic JoinBtn handler 0x1412E15E0 is the first callback in vtable 0x141F068E0 created by 0x1412E7440; its only direct constructor callsites load legacy park/event UI paths PierootParty, Park_AssaultRaid and WinterFestival2016. Atelier TeamJoinBase only shows a JoinTeam ImageButton with visual properties and no embedded callback binding. No Atelier connection proven; see raw220 report §9.


### Current raw220 runtime capture status (2026-12-30)

- Commit e70059f38a3273624931dd922da4494a5ffdd649 adds R188607-only, non-consuming logging in Handle_PartyJoin: reader offset, remaining, first 16 bytes, and first LE WORD. It reads Buffer directly; no Offset change or state mutation. Other profiles skip it.
- Build was not run: no dotnet SDK/runtime on PATH, GitHub DNS/network unavailable. No GitHub Actions status or push workflow exists for the commit. Static inspection only; do not report a successful compile. Next Client run/capture should establish actual handler-entry bytes, then resolve caller ownership before interpreting them.


### Current G01 Atelier TeamJoinStart raw220 trigger (2026-12-30)

- Exact trigger now proven: pressing Close on the Atelier TeamJoinStart controller invokes Scenario _endText lambda_1 and sends raw220 with WORD 0 (once per Scenario instance). Detailed report: G01_Atelier_TeamJoinStart_Close_Raw220_Trigger_2026-12-30.md.
- Correction: controller+0x90 is not a distinct callback; it is the erased callable target for wrapper at +0x58 installed by _endText. Close handler 0x14030E5D0 calls its vtable+0x10, then cleanup. Prev/Next use 0x14030CF30 and only navigate pages.
- This proves one Atelier raw220 sender path; it does not define WORD0 meaning. Do not map zero to PartyType148/127/128 or infer join/leave/reset. Next trace the scenario TypeSelectDlg/TeamSelectDlg and Angel/Devil selection callbacks to raw220 to identify nonzero argument behavior.


### 2026-12-30 — Latest G01 EventType34 seed-contract result

User supplied the complete read-only seed-contract SQL results from MariaDB 10.4.28 / tr_game_db. The results show no EssenCompetitionEventInfo or GameDataCompetitionEventInfo rows for EventType34 / PartyTypes148–149; no SubParty rows for 148/149; zero existing UserCompetitionEventPartyInfo rows for PartyType148; and zero EventType34 JoinRatioReward rows for PartyTypes148/149. Active settings remain competitionEventOn=true and useCompetitionEvent=34.

Schema constraint: EssenCompetitionEventInfo PRIMARY key is fdPartyType alone (not EventType+PartyType), while GameDataCompetitionEventInfo PRIMARY key is (fdEventType,fdPartyType). UserCompetitionEventPartyInfo PRIMARY key is (fdUserNum,fdPartyType), stores personal fdPoint/fdAccPoint, and has no fdEventType. The supplied event inventory lists legacy EventTypes 0–32 with gaps and no 34/148/149 row.

This satisfies the observed preflight conditions for operator review of the existing insert-only seed, but does not mean the seed has run or been committed. Next: operator runs the guarded seed in a controlled transaction, inspects all postflight rows, and commits only on exact one-row 34/148 definitions with fdGroup=0 and fdRewardGroupID=0, no subparty, no old PartyType148 membership, and no 34/148-or-149 JoinRatioReward rows. Otherwise ROLLBACK. After commit, test PartyJoin -> PartyUserInfo (PartyType148, SubPartyType0), then raw1150 with owned ItemNum132400 and verify inventory -1, personal fdPoint/fdAccPoint +10,000 and raw1303 status4. RoomKind392–402/PlayerCount remains separate. Detailed result: reports/R188607/G01_Atelier_EventType34_SeedContract_ReadOnly_Results_2026-12-30.md.


### G01 seed guard completeness correction — 2026-12-30

Following the returned read-only diagnostic results, the write-capable seed was tightened to match the diagnostic's scope: it now queries both EssenCompetitionEventSubParty and GameDataCompetitionEventSubParty in preflight and postflight, and JoinRatioReward predicates include PartyTypes148 and149 in both phases. The acceptance script now checks these conditions. No seed values changed; still one personal 34/148 bucket only, no 149/subparty/reward/team rows, and no automatic COMMIT. No SQL, Node test, build, Server startup or Client test was executed.


### 2026-12-30 — Atelier EventType34 seed postflight returned

User returned all 12 seed result sets. Preflight was empty for Essen/GameData definitions, EventType34 JoinRatioReward PartyTypes148/149, both SubParty tables, and PartyType148 membership (count 0). Postflight showed exactly one Essen row (34,148,'2025 Atelier', rewardGroup0, point0, memberCount0, limitExp0, fdGroup0), one GameData row (34,148,point0,memberCount0), no SubParty rows in either table, PartyType148 membership count0, and no EventType34 JoinRatioReward for PartyTypes148/149. All expected seed assertions therefore match.

Critical boundary: transaction COMMIT/ROLLBACK status was not included in the user's result. The seed intentionally has COMMIT commented out. Do not assume persistence. Ask whether COMMIT was issued. If committed, verify rows from a fresh connection; if rolled back, rerun and inspect before committing. Only then run PartyJoin EventType34 and verify PartyType148/SubPartyType0, followed by raw1150 ItemNum132400 and verify inventory -1, personal fdPoint/fdAccPoint +10,000, and raw1303 status4. Report: reports/R188607/G01_Atelier_EventType34_Seed_Postflight_Results_2026-12-30.md.

### 2026-12-30 — EventType34 / PartyType148 seed commit verified in Navicat

- User returned Navicat Premium verification after committing the guarded seed: `@@autocommit=1`, `@@in_transaction=0`; Essen lookup returned `34,148,2025 Atelier`; GameData lookup returned `34,148`.
- Together with the prior 12 result sets, this confirms the intended single personal 34/148 definition is present after the transaction ended. The user did not explicitly confirm a second independent connection; record this as post-COMMIT session verification, not a separate-connection test.
- Supersedes the earlier checkpoint that said COMMIT status was unknown. Do not rerun the seed.
- Runtime gate now: controlled test user → Atelier PartyJoin → query UserCompetitionEventPartyInfo (PartyType148, SubPartyType0, baseline fdPoint/fdAccPoint) → raw1150 ItemNum132400 → verify inventory -1 and personal fdPoint/fdAccPoint +10,000 → raw1303 status4.
- No runtime PartyJoin/ItemPoint, SQL execution by assistant, Server startup, Node test, Release build, or live Client validation has been performed. RoomKind392–402 / PlayerCount remains separate.
- Report: `reports/R188607/G01_Atelier_EventType34_Seed_Commit_Verification_2026-12-30.md`.

### 2026-12-30 — G01 post-PartyJoin read-only diagnostic added

- Added `database/diagnostics/G01_Atelier_EventType34_PartyJoin_PostJoin_ReadOnly.sql`: operator supplies the controlled test UserNum; query returns event-resolved memberships, focused EventType34/PartyType148/SubPartyType0 count, and personal fdPoint/fdAccPoint baseline.
- Updated `tools/tests/r188607_atelier_server_adapter_acceptance.js` with a static assertion for the new diagnostic. The script was not executed.
- Next runtime handoff: user triggers Atelier PartyJoin once on the controlled test account, runs the diagnostic with its UserNum, and returns all three result sets. Require exactly one EventType34 PartyType148 membership with SubPartyType0 before attempting raw1150.
- Seed is already committed and verified in Navicat; do not rerun it. No PartyJoin runtime, ItemPoint runtime, Server startup, Release build, or Client test has yet been verified by the assistant.

### 2026-12-30 — Atelier first PartyJoin reward frontier (132340 / 132338 / 132379)

- User confirmed all three ItemNums are intended to be granted immediately on the first successful Atelier PartyJoin.
- Active Server source `AgentServer/AgentServer.Packet/CompetitionEventHandle.cs` proves the first-join data path: `usp_competitionEvent_partyJoin(userNum,eventType)` returns a first result set with `rewardType`, `rewardItem`, `rewardCount`; C# maps each row to `ExchangeItemInfo` and sends it in `CompetitionEvent_PartyJoinOK`.
- The already-joined path intentionally skips PartyJoinOK because an empty JoinOK can reopen the Client first-join reward UI. It sends PartyUserInfo + RoomKind/schedule ACKs only. Preserve this path to prevent repeated first-join UI/reward behavior.
- Current seed uses `EssenCompetitionEventInfo.fdRewardGroupID=0`, so the main PartyJoin result set has no configured reward group. This explains no reward list but does not prove the right RewardGroupID or whether the routine grants items itself.
- Read-only DB crosswalk: `database/diagnostics/G01_Atelier_FirstPartyJoin_RewardItem_Crosswalk_ReadOnly.sql`. Detailed evidence: `reports/R188607/G01_Atelier_First_PartyJoin_Reward_132340_132338_132379_2026-12-30.md`.
- Next decisive evidence: full deployed `usp_competitionEvent_partyJoin` and `usp_competitionEvent_partyJoin_AfterProcess` bodies, reward-group table metadata/indexes, and exact rows mapping 132340/132338/132379 to reward type/count. Then choose an EventType34-only idempotent configuration.
- Do not conflate these first-join rewards with JoinRatioReward, pointReward, match-end rewards or ItemPoint potions. Do not guess IDs or add direct C# inventory grants.
- No C#/DB reward changes, SQL execution, build, AgentServer startup or live Client reward test has occurred in this checkpoint.

### G01 Atelier — first PartyJoin reward frontier (2026-12-31)

- Confirmed detail rows: RewardGroupID 11961 contains ItemNums 132340, 132338, 132379, each reward type 100 and count 1.
- User reports no matching `EssenRewardGroup` header row. Current Atelier config remains EventType34/PartyType148, `fdRewardGroupID=0`; `useCompetitionEvent=34`; no matching JoinRatioReward rows were returned.
- Do not point Party148 at group 11961 yet. Need the deployed `usp_giveReward` body and exact header check first; group header settings must not be guessed.
- Diagnostic: `database/diagnostics/G01_Atelier_RewardGroup11961_Header_And_GiveReward_ReadOnly.sql`.
- Next concrete action: inspect `SHOW CREATE PROCEDURE usp_giveReward`, then decide whether group 11961 can be safely repaired/reused or whether equivalent valid group configuration exists.


### 2026-12-31 — Atelier PartyJoin reward DB path resolved; header repair pending

The deployed PartyJoin procedure confirms first-time membership is guarded by an existence check in UserCompetitionEventPartyInfo; an existing member receives SQLSTATE 45000 / `already join party` before any reward procedure runs. On the first path it selects PartyType/SubPartyType, invokes AfterProcess within the transaction, and commits. AfterProcess inserts membership, reads the selected event/party's `EssenCompetitionEventInfo.fdRewardGroupID`, invokes `usp_giveReward` for nonzero IDs, collects the returned reward rows, and returns rewardType/rewardItem/rewardCount to the existing C# PartyJoin ACK path. Thus the normal DB path both grants inventory and produces the ACK reward list; no direct C# grant is indicated.

The user-provided `usp_giveReward` body shows rewardType100 is granted through `usp_giveItemByDescNum`. Group11961's three detail rows are the exact requested ItemNums 132340/132338/132379, one each, giveRate100. Existing giveMethod0 headers returned by the user show fdLuckyDependency=0, fdGiveMethod=0, fdMaxGiveCount=0, fdMinGiveCount=0. However, the Group11961 parent header itself is absent, and the exact reference scan for that ID is still required. Do not point Party148 at 11961 or synthesize the header until that scan is returned.

Preserve exactly-once behavior: existing membership must continue to fail before AfterProcess, and the existing C# already-joined path must continue to skip PartyJoinOK. No DB write, build, startup, or Client test is claimed. Next: inspect references to 11961 and full representative giveMethod0 header rows; then prepare a guarded DB-only header repair + Party148 mapping with backup and rollback.


### 2026-12-31 — Atelier reward header comparison and migration ready

User's GroupID11961 reference scan returned no matching rows (the UNION query returns one result set, not four separate result tabs). A valid giveMethod0 header sample Group11587 has values fdLuckyDependency=0, fdGiveMethod=0, fdMaxGiveCount=0, fdMinGiveCount=0. Based on this evidence and the exact three Group11961 detail rows, a guarded migration was committed: `database/migrations/R188607_Atelier_FirstPartyJoin_RewardGroup11961.sql`.

The script inserts only the missing Group11961 parent if the exact details and expected EventType34/PartyType148 row match, then updates only that Atelier row from rewardGroup0 to11961. It verifies the parent settings, captures the pre-change Atelier row in a connection-local temporary table, reports affected-row counts and postflight results, and leaves COMMIT manual. Commit: `a99cfeae8ea0c4b3a3fa34fd1a23530441a92d51`. Readback verified. Script has not been run against MariaDB.

Do not expect existing PartyType148 members to receive the reward after changing config; PartyJoin rejects repeat membership before reward execution. Do not delete/reset memberships. Use a never-joined test user for first-join validation, then test repeat behavior. Next: operator runs the migration and reviews all postflight outputs; COMMIT only for inserted header=1, updated Atelier row=1 and exact values, otherwise ROLLBACK.


## 2026-12-31 — Atelier first PartyJoin reward live test passed

- User confirmed the guarded migration was committed in Navicat Premium.
- User then registered a fresh account and reported the Atelier first-join reward test as **passed**.
- This closes the G01 first PartyJoin reward configuration/test item for EventType34 / PartyType148 and RewardGroup11961.
- The configured detail rows are ItemNums 132340, 132338 and 132379, one each (rewardType100, count1, giveRate100). The deployed procedure path grants rewardType100 through `usp_giveItemByDescNum` and returns the reward list through the existing PartyJoin ACK.
- No C# handler, stored procedure, or opcode mapping change was required for this reward fix. No build result is claimed as part of this DB/runtime test.
- Evidence boundary: the user reported the test passed; no raw client log, inventory screenshot, UserNum, or independent DB query output for the fresh account was supplied in this message. Do not invent those details.


## 2026-12-31 — G01 Atelier first PartyJoin reward passed; raw1150 is next

- User confirmed the guarded RewardGroup11961 migration was COMMITted in Navicat Premium and a newly registered account successfully completed the first PartyJoin reward test.
- EventType34 / PartyType148 now resolves to RewardGroup11961. Its three detail rows grant ItemNums132340,132338,132379, one each. Existing deployed PartyJoin/AfterProcess and C# ACK path remain unchanged.
- Treat the first PartyJoin reward subtask as closed based on user-reported live test; do not repeat its DB migration or modify the working reward path.
- The already-committed R188607 raw1150 handler remains the next runtime gate. It requires exactly one EventType34 membership at PartyType148 and one owned ItemPoint item; it debits one item and increments personal fdPoint/fdAccPoint in one transaction, then queues raw1303 status4 only after COMMIT.
- Next test: use a controlled member with one owned ItemNum132400; record pre/post inventory count and both personal counters. Expected deltas are inventory -1, fdPoint +10,000, fdAccPoint +10,000, and raw1303 status4/Client item refresh.
- If the new reward-test account does not own ItemNum132400, do not assume the reward group grants a Potion. Use an account with an existing owned ItemPoint item or separately review the normal item grant path before any grant.
- RoomKind392–402/PlayerCount392–402 remains a separate empty-room creation blocker. No DB values are to be guessed.
- Evidence boundary: reward pass is user-reported; raw1150, Release build, and full Event Channel/GUI flow are not yet verified.


## 2026-12-31 — G01 Atelier raw1150 ItemPoint live test passed

- User reported using ItemNum132400 ten times and receiving the full +100,000 personal points.
- Attached AgentServer log identifies userNum=3 and the same session that received PartyUserInfo with PartyType148/SubPartyType0.
- Counted ten raw1150 requests with matching `R188607 ItemPoint transaction committed` records. Each record reports itemNum=132400, point=10000, `ackQueued=true`, `rawAck=1303`, `status=4`.
- Raw1150 appears in RX diagnostics as `map=no`; this is expected for this adapter because it intercepts raw wire opcode1150 before normal logical opcode resolution. It is not a failed mapping in this tested path.
- The user-observed total increased by 100,000. The uploaded log supports ten committed transaction/ACK-queued outcomes; it does not include an independent before/after SQL inventory/score query or TX packet capture, so do not claim those separate artifacts.
- Mark raw1150 ItemPoint controlled live test complete. No Release build is established by this test.
- Next active G01 DB gate: obtain actual `essenroomkindid` and `EssenCompetitionEvent_PlayerCount` rows for RoomKinds392–402 and the deployed `usp_getRoomKindID` definition. Do not guess missing RoomKind values or enable empty-room creation prematurely.
- After RoomKind DB compatibility is resolved, perform consolidated Release build and continue the remaining Lobby Event/Type47/Event Channel runtime gates.


## 2026-12-31 — Atelier RoomKind DB gap confirmed; do not seed guessed values

- User returned RoomKind read-only diagnostic results. essenroomkindid and essencompetitionevent_playercount contain only IDs381–387 in the 381–402 range; Atelier IDs392–400 and 402 have no rows. EssenMapNumByRoomKind exists but has no matching rows for Atelier. Active settings remain competitionEventOn=true / useCompetitionEvent=34.
- Comparison only: IDs381–386 are GameMode54/Channel61/PlayMode3; ID387 is GameMode9/Channel59/PlayMode2. PlayerCount values for 381–387 are 4/8, 8/8, 8/8, 8/8, 12/12, 8/8, 4/8 respectively, all enabled. Do not transplant these values.
- Research atelier_roominfo.txt confirms ten Client button tuples: RoomKinds392–400 and 402, MapNums5314/5315/80301/80302/5316/5317/5314/5314/5314/5318, TeamMode0 Single, ItemMode3. eventchannelgameroomui.data entry8 sets TeamIndex1=148 and SingleTeamCountRoomKind392–400, excluding 402.
- The resource's fdRoomMode is not Server DB GameMode: Summer2025 resource rows use fdRoomMode318–323, while DB RoomKinds381–386 use GameMode54. Do not assign 392–402 into fdGameMode from fdRoomMode.
- Server code facts: RoomHolder.LoadRoomKindInfo() loads DB GameMode/Channel/PlayMode from usp_getRoomKindID; PlayerCount loads only fdUse=1. NormalRoom.setGameMode() derives default capacity from GameMode, overrides max with PlayerCount.MaxUser, and PlayMode2 auto-readies the entrant; start validation uses PlayerCount.MinUser. AgentServer QuickJoin room creation needs RoomKindInfo; Event eligibility is Channel61 OR (RoomKindID>=310 and a PlayerCount row exists). Therefore missing RoomKindInfo is a hard blocker; do not guess Channel or caps to bypass it.
- RoomServer.MapHolder.LoadMapRoomKind() loads EssenMapNumByRoomKind; RoomServer create path logs missing map-to-kind mapping but continues creation, so this relation table is not the primary blocker. AgentServer already has the resource MapNum crosswalk.
- Added next read-only diagnostic to inspect usp_getMapInfo, usp_getRoomKindAttr, map-related table columns and map-check setting. Review stored procedure bodies before invoking them.
- Next: establish map-info rows for MapNums5314,5315,80301,80302,5316,5317,5318; then find authoritative RoomKind GameMode/Channel/PlayMode and Min/Max/Use values. Do not prepare a RoomKind insert migration until these are proven. Afterward test QuickJoin empty-room creation, Release build, and remaining Lobby Event paths.


## 2026-12-31 — MapInfo procedure and map-option evidence

- User supplied usp_getMapInfo body: Server MapInfo is loaded from tblMapInfo, including fdPlayMode and fdMapRuleType; other columns are mapped to the RoomServer map metadata. User supplied usp_getRoomKindAttr body: RoomKind attributes are loaded from EssenRoomKindAttr (fdRoomKindID/fdAttrKey/fdAttrValue).
- User confirmed useMapNumByRoomKindIDCheck=false, competitionEventOn=true, useCompetitionEvent=34. The absence of EssenMapNumByRoomKind rows is not an active creation gate with the current false map-check setting.
- Research file script/eventchannelrenewal/roominfo/essencompetitionevent_mapoption.txt has exactly two rows matching the Atelier map crosswalk: MapNum5314: fdNum394, fdGameMode1, fdSteppingMode1, fdItemMode0, min8/max8; MapNum5315: fdNum395, fdGameMode0, fdSteppingMode1, fdItemMode1, min12/max12. The file has no rows for the other Atelier MapNums 80301,80302,5316,5317,5318.
- These MapOption values are map-level option data. No join to RoomKindInfo or EssenCompetitionEvent_PlayerCount has been proven. Do not assign fdGameMode1/0 or map-level Min/Max into RoomKind rows by assumption.
- Research Client gamemoderule.data associates MapNums80301/80302 with RuleNum117 and MapNum5317 with RuleNum118. This is Client rule metadata, not Server DB GameMode.
- Added the next read-only query for live tblMapInfo, EssenCompetitionEvent_MapOption, EssenRoomKindAttr and EssenMapEvent results. Inspect the procedure body first (already supplied) and query exact MapNums/RoomKind range; no CALL or DML.
- Next: inspect those live result sets. Exact RoomKind GameMode/Channel/PlayMode and per-RoomKind PlayerCount remain unresolved. No RoomKind migration is safe yet.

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


### 2026-12-31 — Secondary Atelier RoomKind source catalog

User returned the DB-wide catalog of candidate tables/columns, routines and definitions, triggers, and views. The table/column output identifies two additional RoomKind↔MapNum candidates: `EssenMapEvent(fdRoomkindID,fdMapNum,fdUseRoomKind)` and `EssenMapBoardInfo(fdRoomKindID,fdMapNum)`. It also identifies `GameDataCompetitionEventRoomKindInfo(fdScheduleNum,fdPartyType,fdRoomKind,fdAccPoint)` and `EssenCompetitionEventPoint2_Logic_RoomKind_GameMode(fdRoomKind,fdGameMode)`, which are competition/scoring-shaped data and are not proven room-creation metadata.

The full routine-definition output confirms `usp_getRoomKindID` directly selects RoomKindID/GameMode/Channel/PlayMode from `essenroomkindid`. No supplied routine definition references EssenMapEvent or EssenMapBoardInfo as an alternate source. Trigger and view result sets are empty. The catalog does not prove target rows exist; only schema/columns have been surfaced.

Next diagnostic: `database/diagnostics/G01_Atelier_Secondary_RoomKind_Map_Sources_ReadOnly.sql`. Run all eight SELECT/SHOW result sets. Prioritize EssenMapEvent and EssenMapBoardInfo row checks, while preserving the distinction between a map crosswalk and AgentServer's required RoomKindInfo. Scoring tables may be inspected for cross-reference only and must not supply guessed GameMode/Channel/PlayMode or PlayerCount Min/Max/Use.

No DB mutation, C# edit, build, startup or live Client test was performed. G01 remains the only active group; RoomKind392–400/402 empty-room create remains blocked until required source rows/values are proven.


## 2026-12-31 — Secondary Atelier RoomKind/Map source query returned

User returned all candidate result sets from G01_Atelier_Secondary_RoomKind_Map_Sources_ReadOnly.sql:
- EssenMapEvent: no target rows.
- EssenMapBoardInfo: no target rows.
- EssenMapNumByRoomKind: only Summer controls 381→5308, 382→5309, 383→80201, 384→80202, 385→5310, 386→5311; no Atelier 392–400/402.
- EssenCompetitionEventPoint2_Logic_RoomKind_GameMode: no target rows.
- Other Point2 logic tables: no target rows.
- GameDataCompetitionEventRoomKindInfo: no target rows.
- Additional RoomKind play-limit/guild-bonus candidates: no target rows.
- DDL confirms EssenMapEvent stores event key/RoomKind/MapNum/use flag; EssenMapBoardInfo stores RoomKind/MapNum/board fields; GameDataCompetitionEventRoomKindInfo is keyed by schedule/party/RoomKind; Point2 Logic table maps RoomKind to a string GameMode. These schemas do not by themselves prove runtime room-creation use.

Fresh active-branch source inspection:
- RoomHolder.LoadRoomKindInfo loads RoomKindInfo only from usp_getRoomKindID and loads PlayerCount separately from EssenCompetitionEvent_PlayerCount WHERE fdUse=1.
- AgentServer GameRoomHandle has the Client-derived R188607 Atelier RoomKind→MapNum switch and filters existing rooms accordingly. However TryCreateRoomForQuickJoin still requires RoomHolder.RoomKindInfos.TryGetValue to succeed before it can create an empty room. Event classification additionally requires Channel61 or RoomKindID>=310 plus an enabled PlayerCount row.
- MapHolder loads MapInfo from usp_getMapInfo and MapRoomKinds from EssenMapNumByRoomKind. The inspected loaders do not read EssenMapEvent or EssenMapBoardInfo.
- NormalRoom consumes RoomKindInfo GameMode/Channel/PlayMode and PlayerCount Min/Max. Missing MapInfo is not rejected by setMapNum but remains a goal-time null-dereference risk.

Current blocker unchanged: no target essenroomkindid rows, PlayerCount rows or Atelier tblMapInfo rows. Secondary candidate tables provide no target rows. No values can be copied or inferred; do not prepare DML/migration. Keep QuickJoin empty-room creation and normal MAKE_ROOM fail-closed. Focused report: reports/R188607/G01_Atelier_MapInfo_Runtime_Gap_2026-12-31.md.


## 2026-12-31 — Atelier Room Entry Guard / Map Support source review

New active-branch diagnostic committed: database/diagnostics/G01_Atelier_Entry_Guards_And_Map_Support_ReadOnly.sql (18 SELECT-only result sets). It checks additional RoomKind guards and per-MapNum support tables not included in the previous secondary RoomKind query.

New reports:
- reports/R188607/G01_Atelier_RoomEntryCondition_Parameters_2026-12-31.md — exact Client Join_2 running-distance condition tuple and ownership boundary.
- reports/R188607/G01_Atelier_Entry_Guards_And_Map_Support_Source_2026-12-31.md — Server callsite and Client resource cross-check.

Server evidence:
- NormalRoom.EnterRoomCheck in active RoomServer source checks session/password, running game, competition team capacity, room capacity, kick cooldown, GM/admin presence, Assault AttackPoint, duplicate accounts and GuildMatch conditions. It does not read running distance or the schema candidates EssenRoomKindEntryCondition / EssenRoomKindLevelLimit / EssenRoomKindNotUseCharacter.
- RoomHolder loads RoomKindInfo from usp_getRoomKindID and enabled PlayerCount separately. MapHolder loads MapInfo from usp_getMapInfo; RoomServer also loads EssenMapNumByRoomKind and EssenRunlympicMap. No inspected loader uses EssenMapEvent or EssenMapBoardInfo as an alternative RoomKindInfo source.
- Missing Atelier tblMapInfo remains a separate goal-time risk because NormalRoom.GoalIn dereferences MapInfo after TryGetValue without checking success.

Client Research main resources checked:
- atelier_roomentryinfo.txt blob d39c934612dd45ac2c8918f40706b5a4f50ffdfa has only Join_2,1,0,0. Comments define kind1=running-distance limit, mode0=threshold or higher, and say the script checks Client-side only. Unit/sentinel meaning of raw zero is unknown. It maps adjacent to RoomKind393/Map5315 through atelier_roominfo.txt.
- essenroomkindnotusecharacter.txt blob 2e12df79b235790578baf39546b6aba2eeb3a181 has no Atelier RoomKinds392–400/402.
- essenmapnotusecharacter.txt blob 72aeee6429ee2733da7eea7399d14091bf65d0b6, essenmapstartitem.txt blob 7ab7fdf660f847bb063961958d18e6511e794958 and collectionrenewal/essenmap_collectionrenewal_settinginfo.txt blob d738c352ff9d608e8c78319366bf7e80ff3cfb53 have no target Atelier maps.
- essenteamleagueroomkindreward.txt blob 8a1fa12ee092ebc73b86aa5e2942aeeaa28624b4 lists RoomKinds246–275 only. guild/roomkind.data blob 449e88cbe3a82442a2ee87d0c806604b2ddf4fc1 lists guild-related values 136–142 and 268/296/297, not Atelier.
- essenassistitemroomkind.txt blob 12180868f8526d35bcaafa7bb0bd4888a303f58b includes 392–400, 401 and 402, but this is only a Client assist-item eligibility list. It is not a Server GameMode/Channel/PlayMode/PlayerCount source; do not add 401 to Atelier.

Current next operator action: run database/diagnostics/G01_Atelier_Entry_Guards_And_Map_Support_ReadOnly.sql in Navicat and return all 18 result sets. No DB mutation, production code change, build, startup or live Client test occurred. The immediate RoomKindInfo/PlayerCount/MapInfo gaps remain unresolved; do not prepare DML.


### 2026-12-31 — Diagnostic amendment: include Server-loaded Assault limit

The new Atelier Entry Guards / Map Support diagnostic now has **19** result sets (not 18). Result 19 queries EssenAssaultModeLimitInfo for RoomKinds392–400/402. This is a verified Server consumer: RoomServer MapHolder loads fdRoomKindID/fdAttackLimit, and NormalRoom.EnterRoomCheck enforces the AttackPoint minimum. It is an additional entry gate, not a source for RoomKindInfo GameMode/Channel/PlayMode or PlayerCount Min/Max/Use.

Updated SQL commit: 29610c12daf5ebe43046d3ef867a78e665fc2f5e. Run the current 19-result diagnostic revision.


## 2026-12-31 — User returned all 19 Atelier Entry Guard / Map Support results empty

- User confirmed that Result 1–19 in database/diagnostics/G01_Atelier_Entry_Guards_And_Map_Support_ReadOnly.sql all returned no rows.
- Close these candidate target-data sources for Atelier RoomKinds392–400/402 and maps5314/5315/80301/80302/5316/5317/5318: RoomKind EntryCondition, LevelLimit, NotUseCharacter, PenaltyInfo, Alchemist QuickJoin search, Contents Mileage, TalesKnight stage boost, MapGenerateItem, MapNotUseCharacter, MapCheckPointLapTimeInfo, MapStartItem, MapSpecificCompetitionPoint, CollectionRenewal setting, SmartChannel, Runlympic, ItemRacing map setting, MapGroup membership, TeamLeague RoomKind reward, and Server-loaded EssenAssaultModeLimitInfo.
- This confirms no populated auxiliary guard/map-support rows were found for the target IDs. It does not create an alternate source for GameMode/Channel/PlayMode, PlayerCount Min/Max/Use or tblMapInfo. No migration values are justified.
- Compared Client historical Event Channel roominfo resources:
  - Spring2025 RoomKinds369–374; Summer2025 381–386; Conan2025 388–390; Atelier392–400/402.
  - Winter2024 352–360; Prewinter2024 350–351; other event seasons were also catalogued in the historical comparison report.
  - Summer2025 Client RoomKinds381–386 align to the user's live Server rows GameMode54/Channel61/PlayMode3, but this is a comparison anchor only. Do not copy this tuple to Atelier without further proof.
- New live DB comparison diagnostic: database/diagnostics/G01_EventChannel_Historical_RoomKind_Map_Comparison_ReadOnly.sql (9 SELECT-only result sets, RoomKinds285–402 and map sets from the historical event resources + Atelier).
- Detailed report: reports/R188607/G01_Atelier_Historical_EventChannel_RoomKind_Map_Comparison_2026-12-31.md.
- Next: user runs the nine-result historical comparison SQL and returns all results. Review actual provisioned Server rows for historical Event Channel RoomKinds/maps to determine if any exact analogue exists for Atelier. Keep RoomKind creation, PlayerCount and MapInfo DML blocked until proven.
- No DB mutation, production source change, build, startup or live Client test in this checkpoint.


### 2026-12-31 — Server semantics of historical Event Channel fields

Additional source detail added to reports/R188607/G01_Atelier_Historical_EventChannel_RoomKind_Map_Comparison_2026-12-31.md:
- TryCreateRoomForQuickJoin requires RoomKindInfo, then treats Channel61 as Event by itself; alternatively RoomKindID>=310 needs enabled PlayerCount.
- RoomServer GameMode54 takes the default 8-slot/is8Player branch. An enabled PlayerCount row overrides max slots with fdMax and the corresponding MinUser is enforced by CheckReadyPlayerNum.
- PlayMode2 auto-readies entrants; PlayMode3 does not.
- Therefore missing PlayerCount rows do not themselves imply a room cannot be made when Channel61 is known, but default capacity/start semantics differ. Atelier still has no proven Channel/PlayMode/GameMode tuple.
- Missing tblMapInfo does not block setMapNum construction, but the goal-in path dereferences GoalInLimitTime without checking TryGetValue. No playable test should be attempted until MapInfo is populated with proven values.
Sources: AgentServer GameRoomHandle blob 240fe586a3b9ed3185d6a7a6ccfcb8c1770ad5c54; RoomServer NormalRoom blob a3e46e629477affc297413d4b7042ef5e3fdfeda; AgentServer RoomHolder blob e4bfd19c6875dfbee096a67801cfe3415982de3d.


## 2026-12-31 — Atelier historical Server comparison results returned

User returned all nine result sets from `G01_EventChannel_Historical_RoomKind_Map_Comparison_ReadOnly.sql`.
- Result1: historical Event Channel RoomKinds use Server GameMode54/Channel61 across 2022–2025. PlayMode varies in older years; 2024–2025 rows341–386 consistently use PlayMode3. Atelier RoomKinds392–400/402 remain absent. The Client/Server distinction is proven: Spring2025 Client fdRoomMode305–310 and Summer2025 fdRoomMode318–323 coexist with Server fdGameMode54.
- Result2: no Atelier PlayerCount. Spring2025 RoomKinds369–374 use 1/8/1; Summer2025 381–386 vary (4/8, 8/8, 12/12) with fdUse=1. Do not assign one shared Min/Max to Atelier.
- Result3: no Atelier EssenMapNumByRoomKind rows. Spring2025 has map pools for some rooms; Summer2025 is one-to-one.
- Result4: no tblMapInfo for any Atelier MapNum 5314,5315,80301,80302,5316,5317,5318.
- Result5: MapOption rows only for Map5314 (fdNum394, GameMode1, Min/Max8/8) and Map5315 (fdNum395, GameMode0, Min/Max12/12). fdNum is not RoomKindID; MapOption GameMode/MinMax are not Server RoomKindInfo/PlayerCount. Map5308 demonstrates MinMax mismatch: MapOption8/8 vs RoomKind381 PlayerCount4/8.
- Result6: EssenRoomKindAttr has Spring2025 rows only (369–374), no Atelier target attributes. Results7/8/9: no EssenMapEvent rows; only unrelated RoomKind287/Map732 board rows; no Assault limits.
- Evidence classification: GameMode54/Channel61 is a high-confidence historical Event Channel family candidate; PlayMode3 is a strong recent-season candidate but not target-confirmed. PlayerCount, map crosswalk and all target MapInfo remain unresolved. Never substitute MapOption.
- Missing RoomKindInfo still blocks empty-room QuickJoin. Missing MapInfo remains a goal-time null-dereference risk. No DML, production C# change, build, startup or live Client test has occurred.

Focused report: `reports/R188607/G01_Atelier_Historical_EventChannel_RoomKind_Map_Comparison_2026-12-31.md`.
Separate parameter report: `reports/R188607/G01_Atelier_Server_RoomProvisioning_Parameters_2026-12-31.md`.

Next operator action: run `database/diagnostics/G01_Atelier_RoomKindInfo_Schema_Preflight_ReadOnly.sql` and return its three results. Use the exact DDL to prepare a reversible RoomKindInfo-only test; keep PlayerCount and MapInfo as separate blockers.


## 2026-12-31 — RoomKindInfo schema verified; reversible test scripts prepared

User returned exact `SHOW CREATE TABLE essenroomkindid`:
- fdRoomKind varchar(100) NULL
- fdRoomKindName varchar(50) NULL
- fdRoomKindID int NOT NULL
- fdGameMode smallint NOT NULL
- fdChannel tinyint NOT NULL
- fdPlayMode int NULL
- sole index PRIMARY(fdRoomKindID); InnoDB utf8mb4_general_ci.

Active AgentServer/RoomServer RoomHolder loaders consume only RoomKindID, GameMode, Channel and PlayMode from usp_getRoomKindID. Test leaves two name columns NULL rather than inventing symbols; PlayMode must be a concrete value for Convert.ToInt32.

Created guarded test-only SQL:
- `database/diagnostics/G01_Atelier_RoomKindInfo_Apply_Test.sql`
- `database/diagnostics/G01_Atelier_RoomKindInfo_Rollback_Test.sql`

Candidate values for RoomKinds392–400/402: GameMode54/Channel61, strongly supported as the historical Event Channel family tuple; PlayMode3 supported by all newer 2024–2025 Event Channel records but not direct Atelier DB evidence. These remain a reversible test candidate, not claimed fact. Apply script inserts all ten or zero, refuses if any target ID exists or a trigger exists, and records the exact inserted batch in a dedicated ledger. Rollback only removes ledger-marked rows that remain unchanged.

Next: user backs up and runs the Apply test in Navicat; report inserted_rows/ledger_rows and target row set. Restart both AgentServer and RoomServer to reload startup caches, then test empty-room QuickJoin creation/entry. Do not start or finish races: no PlayerCount/MapInfo/crosswalk has been inserted; MapInfo absence remains a GoalIn null risk. MapOption 12/12 for 5315 must not be substituted for PlayerCount.
No DB operation was executed by this work session.


## 2026-12-31 — Atelier RoomKindInfo test applied and DB-readback verified

User supplied Apply result:
- Insert gate open: existing target rows0, triggers0.
- inserted_rows=10; rollback_ledger_rows=10.
- Result query confirmed RoomKinds392–400 and402 all set GameMode54/Channel61/PlayMode3; nullable name fields blank/NULL.
- Ledger contains all ten.
This advances status from prepared to **operator-applied / DB-readback verified**. Do not mark service/runtime or live Client verified yet.

Next:
1. Restart AgentServer and RoomServer to reload RoomKindInfo startup caches.
2. Try only Atelier Join_1 (RoomKind392, Map5314), observe AgentServer QuickJoin creation log, RoomServer creation/entry logs, and Client room entry.
3. Do not Ready/start/GoalIn. All seven Atelier tblMapInfo records remain absent; PlayerCount and EssenMapNumByRoomKind remain unpopulated.
4. Keep rollback ledger until test accepted or rolled back. Do not run rollback yet.


## 2026-12-31 — Screenshot diagnosis: Atelier mode buttons and partial Event GUI

User supplied a live R188607 screenshot: Atelier page opens, but all ten map/mode cards show disabled/grey artwork and "กำลังเตรียม".

### High-confidence map-card cause: missing enabled PlayerCount rows
- Client `atelier_roominfo.txt` defines the ten Join_1..Join_10 entries for RoomKinds392–400/402 and their MapNums. The SelectModeDlg GUI blob `c6bdd72e24dea33d10919ac6c2435a5c26891358` contains Join_1..Join_10, DisJoin_* and map image/title controls. The GUI controls exist; the symptom is consistent with a disabled state, not a missing GUI layout file.
- User Library `intercept.txt` line624 shows Client PlayerCount request raw1122/logical455 followed by ACK raw481/logical1624, 430 bytes, count35. Decoded 35 records include historical event RoomKinds369–374 and381–387, but none of Atelier392–400/402.
- Active AgentServer RoomHolder loads RoomKindPlayerNum only from `EssenCompetitionEvent_PlayerCount WHERE fdUse=1`. `CompetitionEvent_RoomKindPlayerNum` serializes only that dictionary. Its source comment explicitly says incomplete filtering shrank the list 35→17 and left event tabs with no enterable modes.
- User's DB results show no PlayerCount rows for Atelier, and the RoomKindInfo Apply test did not touch PlayerCount. This is now the strongest explanation for all ten disabled Atelier map entries. Exact Client Join/DisJoin state branch is not yet independently disassembled, so classify the control-specific binding as strongly supported rather than full parser proof.
- MapOption values are not the PlayerCount contract. Do not use Map5314=8/8 or Map5315=12/12 as PlayerCount; Map5308 proved a historical MapOption/PlayerCount mismatch.

### Distinguish the three separate dependencies
- RoomKindInfo: ten rows have been inserted and SELECT-verified. AgentServer and RoomServer must restart to reload their startup caches; this enables room creation metadata, not the PlayerCount allowlist.
- PlayerCount: no Atelier rows. This allowlist drives the player-count ACK and also controls MaxUser/MinUser runtime behavior. Exact Min/Max/Use for each target kind remains unknown.
- MapInfo: all seven Atelier MapInfo rows still missing; separate risk at map-rule/gameplay/GoalIn, not the best-supported reason for disabled lobby cards.

### Partial Event GUI: separate no-ACK feature gap
Active R188607 capture handler `EventChannelRenewalR188607Handle` consumes raw requests726,799,1070,1227,1579,1797,1811 and deliberately sends no ACK while their request/response payload contracts remain pending (expected ACKs2036,1007,450,1237,927,748,1277 respectively). Panels that issue these requests cannot receive their expected data yet. Current screenshot does not identify which individual missing panel maps to which request; inspect AgentServer `R188607 EventChannelRenewal request captured` logs after opening those panels. Do not add guessed ACKs.
- Raw1811 is the Event Channel Get User Point request mapped to logical3006. Separate Client raw1463 is Channel Info Request mapped to logical1811; active capture interception checks the raw wire ID before logical dispatch. Keep them distinct.

### Next
1. Run `database/diagnostics/G01_Atelier_PlayerCount_Schema_Preflight_ReadOnly.sql` and return all five result sets (especially DDL and historical rows).
2. Find authoritative per-RoomKind fdMin/fdMax/fdUse; do not use MapOption or copy one common historical cap.
3. Prepare a guarded PlayerCount test only after values are justified. Keep current RoomKindInfo ledger.
4. After both services restart and PlayerCount data is present, verify the PlayerCount ACK includes IDs392–400/402, then test Join_1 room creation/entry.
5. Diagnose remaining Event GUI panels from the EventChannelRenewal capture logs and implement exact ACKs one by one after payload proof.
No PlayerCount DML, handler/ACK changes, service restart, build or current-session live-client retest was performed.


## 2026-12-31 — PlayerCount schema returned; reversible UI eligibility test ready

User returned exact EssenCompetitionEvent_PlayerCount schema: PK fdRoomKindID; NOT NULL fdMin, fdMax, fdUse; no other indexes; no triggers; current historical rows include Spring2025 RoomKinds369–374=1/8/1 and Summer2025 RoomKinds381–386 with varying limits. No Atelier target rows exist.

Client resource comparison: all ten Atelier RoomKinds392–400/402 use TeamMode0 (Single); 2025 Spring PlayerCount shows an active 1/8/1 precedent across six seasonal EventChannel RoomKinds. Summer2025 shows varying MinUser, so TeamMode does not guarantee a single cap. Prepared 1/8/1 as a reversible controlled UI-eligibility candidate, not recovered production truth.

Created:
- database/diagnostics/G01_Atelier_PlayerCount_Apply_Test.sql (all-or-none, checks no target rows, no triggers, and all ten exact RoomKindInfo rows 54/61/3; adds a separate rollback ledger).
- database/diagnostics/G01_Atelier_PlayerCount_Rollback_Test.sql (deletes only unchanged 1/8/1 batch rows and preserves the ledger for verification).

User must back up DB first and run Apply in Navicat. On successful 10-row readback, restart AgentServer and RoomServer, then test Client PlayerCount ACK membership, grey card activation and Join_1 room entry. Do not Ready/start/GoalIn: all seven Atelier MapInfo rows remain absent. No DB write/restart/build/client retest was performed.


## 2026-12-31 — Atelier PlayerCount controlled test applied and readback verified

- User executed `database/diagnostics/G01_Atelier_PlayerCount_Apply_Test.sql` in Navicat.
- Apply gate: existing target rows=0, triggers=0, inserted_rows=10, rollback_ledger_rows=10.
- User's postflight and ledger results both contain RoomKinds392–400 and402 with fdMin=1, fdMax=8, fdUse=1.
- This is a **controlled UI-eligibility test value**, not recovered production Atelier configuration. It was selected as a reversible candidate based on Spring2025 EventChannel precedent; Summer2025 shows per-RoomKind variation.
- Both RoomKindInfo (54/61/3) and PlayerCount (1/8/1) test batches are now operator-applied and DB-readback verified. Both AgentServer and RoomServer must restart to reload their startup caches.
- Next: restart both services, open Atelier, verify PlayerCount ACK includes all ten IDs and cards are enabled; then test Join_1 (RoomKind392 / Map5314) room creation/entry only.
- Do not Ready/start/GoalIn. Seven Atelier tblMapInfo rows remain absent, so GoalIn can dereference missing MapInfo. No race start/finish validation.
- Keep both rollback ledgers until UI/entry test is accepted or values are deliberately rolled back. Do not run rollback now.
- Partial Event GUI remains a separate issue: inspect EventChannelRenewal request logs and implement only ACKs with proven payload contracts.
- No service restart, runtime test, build or live Client retest has yet been reported.


## CURRENT G01 FRONTIER — 2026-12-31 (OfficialCompetitionOpenTime ACK audit)

- Actual server handler `AgentServer/AgentServer.Packet/LobbyHandle.cs::Handle_GetOfficialCompetitionOpenTime` consumes one LE Int32 without using it and sends `GetOfficialCompetitionOpenTime_ACK`.
- Actual serializer `AgentServer/AgentServer.Packet.Send/GetOfficialCompetitionOpenTime.cs` writes logical `CHANNEL_INFO_ACK` then four fixed Int32 values `1,0,0,0`; it reads no schedule/configuration data.
- R188607 raw1463 -> logical1811 routes through the legacy `CHANNEL_INFO_REQ` handler (collision). The associated logical ACK2055 -> raw350 mapping is known from the prior opcode evidence, but Client-side field semantics are not.
- **Do not change any ACK field by guessing.** The Client parser for raw350/logical2055 and the UI consumer of the 04:00–04:59 label remain the proof boundary. The label may come from a separate EventChannelRenewal data path.
- Detailed audit: `reports/R188607/G01_OfficialCompetitionOpenTime_ACK_Audit_2026-12-31.md`.
- No source/DB/runtime changes, build, service restart, or live Client test in this audit.


## CURRENT G01 FRONTIER — 2026-12-31 (R188607 SeasonChannelSchedule ACK wire order)

- Exact R188607 raw2117 dispatcher case VA `0x1406E51D3` calls parser VA `0x1407B3180`.
- Parser contract: Int32 count, then each row as Start string, End string, RoomKinds string (each UInt16 byte length + payload), then Int32 rowId. Parsed row stride 0x68; fields at +0x00/+0x20/+0x40/+0x60.
- Client string helper `0x1406BC330` uses a UInt16 length; `PacketWriter.WriteAnsiFixed_intSize` already writes that width and TRAnsi payload. Pre-change server defect was order only: Int32 Id was sent before the three strings.
- Committed fix: R188607-only serializer layout Start/End/RoomKinds/Id. Legacy constructor/layout retained as default. Six known send points in `CompetitionEventHandle.cs` route through profile-aware helper checking `Client.Profile.ProfileId`.
- Added `tools/tests/r188607_season_channel_schedule_wire_layout_acceptance.js`; readback source assertions passed 16/16 in-memory. No local Node test process, C# Release build, DB write, service restart, packet capture, or live Client test yet.
- Atelier `2025_atelier_lobby.gui` has `ScheduleInfo` default `00:00 ~ 00:00`; parser dispatches the row vector to the event-listener callback. This strongly links schedule ACK data to the visible ScheduleInfo candidate, but the last callback-to-control setter edge remains unproven.
- Detailed report: `reports/R188607/G01_SeasonChannelSchedule_R188607_WireLayout_Correction_2026-12-31.md`.
- Next proof: build, restart, capture raw2117 and verify row decoding; check ScheduleInfo against expected 04:00–04:59. If unchanged despite correct ACK decoding, finish the callback-to-control trace. Separately confirm current DB `competitionEventUsingRoomKind` includes 392–400/402; this serializer change does not alter that setting.


## G01 next proof boundary — native Atelier ScheduleInfo data source

- Identified native renderer `0x140170140`: it looks up `ScheduleInfo` (key `0x141CD9C98`), can display `--:--` (literal at `0x141CD9C90`), or formats `{0:02}:{1:02} ~ {2:02}:{3:02}` (literal at `0x141CD9C70`) and sets the StaticText through vtable slot `+0x30`.
- Renderer reads two 64-bit values from singleton `0x14003B050` offsets `+0x9708` and `+0x9710`, then uses Client clock state to derive the formatted values.
- The setter is now confirmed, but where those state values are populated is still unresolved. The raw2117 parser row vector has not yet been proven to write those values.
- Next: trace writes/initialization for singleton offsets +0x9708/+0x9710 and follow raw2117's callback wrapper VA `0x141636910`. Do not guess a Schedule ACK field mapping or modify raw350.


## CURRENT G01 FRONTIER — 2026-12-31 (NextGameInfo is the direct ScheduleInfo bounds source)

- R188607 raw381 / logical546 Client parser 0x14079D9D0 reads result first; result=0 enters success parser 0x140762200. Nonzero result bypasses timestamp writes.
- Success parser writes Int64 timestamps to singleton +0x9708/+0x9710. These are the exact values consumed by Atelier ScheduleInfo renderer 0x140170140. Thus raw381, not raw317 SmartChannelSchedule and not raw2117 SeasonChannelSchedule row list, is the direct source of the time bounds.
- Server had an existing `CompetitionEvent_NextGameInfo` packet class but no R188607 LoginProcess send. Its old constructor begins with result=1 and is not a valid success payload for this parser.
- Added a second constructor that emits parser-aligned success body with empty ancillary lists and supplied timestamps; old constructor left unchanged. LoginProcess pushes it only under R188607 profile guard after SendAlreadyJoinedAtLogin.
- Time window now encoded as 04:00:00.000–04:59:59.999 local; after today's end it rolls forward one day. `Utility.ConvertToTimestamp` produces local-epoch milliseconds and normalizes the Gregorian year.
- New source guard: `tools/tests/r188607_next_gameinfo_schedule_ack_acceptance.js`. GitHub readback assertions passed 25/25; actual Node execution/build/live Client test remain pending.
- Detailed report: `reports/R188607/G01_NextGameInfo_R188607_ScheduleBounds_2026-12-31.md`.
- **Still pending:** Release build; live raw381 body and GUI validation; the separate close-state `04:59 - 05:00` behavior has not been implemented or proven.



## CURRENT G01 FRONTIER — 2026-12-31 (ScheduleInfo daily + closing windows)

- Client native updater 0x140170140 sets `--:--`, then shows formatted times only when current Client time is within [manager +0x9708, manager +0x9710] inclusive. Before start: state1/place-holder; inside interval: state2/formatted; after end: state0/place-holder.
- Server now sends Daily bounds 04:00:00.000–04:59:59.999. During the 04:59 minute it selects Closing bounds 04:59:00.000–05:00:00.000.
- Login sends via shared `SendR188607ScheduleInfo` after Party/Event setup.
- A dedicated `R188607ScheduleInfoActor` was added in existing `LoginTrafficActor.cs`, and starts with a unique one-second Quartz job even when optional `useLoginTrafficManager=false`. During 04:59 it broadcasts the Closing window once per local date to logged-in R188607 accounts.
- Source readback assertions passed **31/31**. The Node script itself has not been executed; no C# Release build, service restart, clock simulation, packet capture or live Client test.
- Detailed report: `reports/R188607/G01_NextGameInfo_R188607_ScheduleBounds_2026-12-31.md`.
- Next: Release build and live boundary tests at 03:59, 04:00–04:58, 04:59, and after 05:00. Verify raw381 body and visible UI at each boundary. 04:59 close broadcast is currently time-driven and not gated on a separately proven event activation setting.


### Source-structure follow-up
- Corrected the appended `R188607ScheduleInfoActor` placement by declaring a second `AgentServer.Holders` namespace block in the existing `LoginTrafficActor.cs`.
- Existing csproj compile include verified in GitHub source. Post-fix readback assertions: 31/31. Still no Release build.
- Current actor/test commits: `a2ac35fee57ea7c3a75ac09f6650bb9ec198bc44` / `41297d37c5f0f6d83a10f68d0c095c539c7e7587`.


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


## G01 raw2117 receiver cross-callback map — 2026-12-31
- New verified report section: `reports/R188607/R188607_EventChannelListInfo_Native_Parser_Trace.md` §14 (commit `34ef7800f07c0b10decae83801f67d782a6dc7ea`).
- Same EventChannel receiver subobject at parser/list object `0x142B40AD0 + 0x30` has distinct virtual callback slots: `+0xC0` raw2117 Schedule row vector; `+0x160` TeamPointAck; `+0x168` PointGathering RankAck; `+0xD8` keyed-tree update (business meaning unknown).
- This cross-reference narrows receiver role but does not identify its concrete vtable, non-null attachment writer, `+0xC0` implementation, or TypeID47/UI update. Do not change Server/DB from this evidence.
- Next target: identify the receiver vtable and pointer writer for parser/list `+0x30`; maintain boundary between raw2117 network parser and EventChannelListInfo resource parser.


## CURRENT G01 FRONTIER — 2026-12-31 (Live raw2117 ID-first payload now confirmed)

- Supersedes the earlier continuity note saying the post-correction raw2117 payload hex had not yet been captured. The user's 16:25:54 rebuilt-AgentServer log contains `logicalPayloadHex`.
- Exact runtime payload: `4D-08-01-00-00-00-01-00-00-00-13-00...`; decoded logical2125, rowCount=1, rowId=1 FIRST, Start length19 = `2026-01-01 00:00:00`, End length19 = `2099-12-31 23:59:59`, RoomKinds length39 = `392,393,394,395,396,397,398,399,400,402`. Total logical payloadBytes=93; outer raw=2117; map=true.
- Same session connection `a354054c-000001`: RX raw957/logical65 PartyUserInfo; Server queues Type47 gate writer status0, partyType148, subPartyType0. Then RX raw1280/logical598 PartyInfo and raw1682/logical301 TodayGame. Server schedule row is EventType34, id1, start/end above and ten Atelier RoomKinds.
- The supplied excerpt contains no RX raw207. Therefore QuickJoin has not been demonstrated in this capture. Keep the missing RoomKindInfo/PlayerCount/MapInfo findings conditional; no guessed DB seed.
- **Closed:** do not repeat or alter raw2117 ID-first serialization based on the old order concern. Runtime payload construction now matches the SHA-verified Client parser.
- **Still open:** Client receipt/rendering of raw2117 and the Atelier SelectMode Join control path. Only after raw207 arrives should the Server room-creation branch be diagnosed with the exact RoomKind/MapNum.
- Detailed report updated: `reports/R188607/G01_Atelier_QuickJoin_and_RoomKind_Server_Blocker_2026-12-31.md`.
- No C# source, DB row, Client binary/resource, schedule setting or room metadata was changed by this test. TX payload submission is proven; Client receive/render remains unproven.


# CURRENT G01 FRONTIER — 2026-12-31 (16:25 runtime: exact raw2117 payload verified; TypeID47 setting trace still missing)

- User supplied a 16:25:54 runtime line from connection `a354054c-000001`: logical2125/raw2117/map=true, payloadBytes93/frameBytes103, exact logical payload hex begins `4D-08-01-00-00-00-01-00-00-00-13-00`. This definitively confirms rowCount=1, rowId=1, then Start string, End string, RoomKinds string. The serializer is correct in the running AgentServer. Do not rework raw2117 field order or its row/date values.
- Decoded row: Start `2026-01-01 00:00:00`; End `2099-12-31 23:59:59`; RoomKinds `392,393,394,395,396,397,398,399,400,402`. TX submitted means Server queued/wrote the logical packet through TX mapping; it does not prove Client receive/render.
- The supplied excerpt contains no `TraceR188607Type47ServerSetting` line. The diagnostic is emitted during login before cached logical1200/raw193 GameServerSetting packet submission, not when opening EventChannel. This excerpt starts at 16:25:49 and shows an already logged-in session; absence here does not prove the trace never occurred. Need one full login-start excerpt from the same fresh login.
- New strongest unverified prerequisite for hidden TypeID47/Atelier child: Client predicate at `0x141058C50` requires `atoi(useCompetitionEvent)==34` from Client settings tree +0x93C8 before factory `0x141059330`. Server source fallback adds Client-visible 34 only if no explicit DB key exists. Explicit ServerOnly or wrong-valued DB row suppresses fallback.
- Existing 16:25 logs confirm PartyUserInfo and raw2117 schedule path; raw1280 PartyInfo and raw1682 TodayGame are subsequent separate requests. No raw207 QuickJoin appears, consistent with there being no Join button to click.
- Next: capture fresh login from process start through `TraceR188607Type47ServerSetting` and raw193 TX mapping, then EventChannel open. If trace is ServerOnly or value not 34, inspect the read-only SQL diagnostic and correct only after exact DB row is known. If ClientVisible value 34, trace raw193 delivery/map-complete and TypeID47 descriptor root/GUI route. Do not touch RoomKind rows, PlayerCount, PartyType, raw2117, row id or dates.
- Detailed report: `reports/R188607/G01_Atelier_Runtime_1625_Raw2117_Confirmed_Type47_Setting_Still_Unverified_2026-12-31.md`.


## 2026-12-31 — raw193 ServerSetting TX trace added

The 20:21 user log excerpt shows only ordinary Lobby initialization. It does not include the login-time Type47 setting marker, raw193, raw2117 or raw207; because it may start after login, do not treat these absent lines as proof of non-transmission.

A new R188607-only trace in `ClientConnection.SendAsync(byte[])` logs logical1200 → resolved raw opcode, mapping flag, packet sizes and exact logical payload hex after TCP write submission. Expected wire mapping is raw193. Use the hex to confirm `useCompetitionEvent=34` is in the Client-visible settings body.

Next: rebuild/restart AgentServer, then capture the complete fresh-login lines:
- `TraceR188607Type47ServerSetting ...`
- `R188607 ServerSetting TX submitted ... logical=1200 raw=193 map=true ... logicalPayloadHex=...`

Only after raw193 payload visibility is proven should the next pass follow Client receive/parse and the TypeID47 pre-factory gate at `0x1410620D0`. Do not alter RoomKinds, PartyType, row ID, dates or raw2117 based on the current excerpt.

Report: `reports/R188607/G01_raw193_ServerSetting_TX_trace_2026-12-31.md`.

Latest diagnostic improvement (2026-12-31): AgentServer now has R188607DiagnosticLog writing selected protocol TX evidence to log/R188607/diagnostics-yyyyMMdd.log. Captures logical2125 Schedule ACK, logical694 PlayerCount ACK, logical1200 ServerSetting ACK. Both NetPacket and byte[] ServerSetting paths are instrumented. Inspect file after AgentServer rebuild/restart. TX_SUBMITTED proves Akka TCP write submission only, not Client receive/parse. Source/build/runtime not validated locally.


## G01 CURRENT FRONTIER — distinguish Lobby Event chooser from Atelier Lobby root (2027-01-01)

The user's clarification that “the Lobby Event page is Atelier” is correct: the TypeID47 path has its own `2025_Atelier_Lobby` root. Do not conflate it with the preceding generic Event Channel chooser.

**Proven Client hierarchy** (Client SHA-256 `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`; Research main revision `b3d8e191e06aadc5932c1b74cd3066180571bceb)):
1. Normal Lobby `SubLobbyFrame/EventChannelBtn` → native `CTRLobbyUI::onButtonClick` shows `LobbyChannelDlgEvent.gui` (mode 2).
2. Generic chooser has active `2025Atelier` ImageButton descriptors (two serialized records) and catalogue row `2025Atelier,45,47`; Type 47 is the Event Channel type, not an opcode or PartyType.
3. TypeID47 maps to `CTRWinterChannel2025Dlg`. Its initializer `0x14016BEB0` sets the `gui3/2025_Atelier/Lobby/2025_Atelier` root prefix and loads `Atelier_roominfo.txt`; EXE path literal for `2025_Atelier_Lobby.gui` is at `0x141CD99E0`.
4. Inside Research parent resource `gui3/2025_atelier/lobby/2025_atelier_lobby.gui` (blob `5282d6ebec169a4de6b76452642d3c81837b2216)), child routes are wrong: SelectMode → 2024 Nightmare SelectMode; Sylinder → 2024 Nightmare Sylinder. Dedicated Atelier child files exist. This issue affects subdialogs inside the Atelier root, not the generic chooser itself.

**Do not treat EventChannelRenewal as the same system.** Its `script/eventchannelrenewal/main/eventchannelrenewalui.data` and `eventchannelrenewallobby.data` contain older 2022/2023 channel GUI entries, not the TypeID47 Atelier root.

**Runtime evidence unchanged:** 2027-01-01 diagnostics show `useCompetitionEvent=34` ClientVisible, PartyType148/EventType34, Schedule RoomKinds392–400/402, and PlayerCount ACK includes the ten RoomKinds at (1,8). No raw207 QuickJoin exists in the 64-event capture. Seven Atelier tblMapInfo rows remain absent; do not start/Ready/GoalIn.

**Proof boundary:** the Research resource blobs and static Client paths are verified, but installed-package identity, root GUI load success, duplicate-button hit-test selection, selector-row click handoff, and Type47+0x78 writer are not proven. The child-route mismatch does not establish that the Atelier root itself is blank.

**Next exact work:** follow TypeID47 root GUI load via initializer `0x14016BEB0` / helper `0x140D47BD0` and the relevant generic route loader; preserve the open TypeID47+0x78 writer gate. Do not patch/repack until the installed resources are identified. Once correct SelectMode is visible, capture Join_1 raw207 before investigating QuickJoin. Detailed synthesis: `reports/R188607/G01_Atelier_Lobby_Event_Layered_Route_Clarification_2027-01-01.md` (report commit `d54c055125a00854f3ecada66cc9031fbf7b5ce3`).


## G01 update — TypeID47 root readiness and MyAtelier event route (2027-01-01)

The user confirms the Client and GUI/resource set are complete official-server files. Do not continue to frame the issue as missing resources and do not ask for the package again.

Corrected native dispatch detail:
- TypeID47 constructor `0x14016BB50` overwrites the initial base vtable with final primary vtable `0x141CDA0D0` at `0x14016BCAB`.
- Final primary vtable `+0x08` points to TypeID47 callback `0x14016CCC0`; that callback calls base root loader `0x140D3F510`, then checks final-vtable `+0x18` at `0x140D3FFF0`.
- `0x140D3FFF0` returns false for a null root pointer at owner `+0x30`; otherwise it returns bit 1 of DWORD `rootUI+0x18` (test `(value & 0x2) != 0`). Thus even a non-null GUI load can fail the TypeID47 readiness gate.
- Base root loader only accepts manager word `+0x9788` values 148 or 149, calls GUI loader `0x1413E1CA0` on the direct Atelier root path, then binds `SelectMode` and `Sylinder`.
- Final TypeID47 vtable `+0x48` is `0x14016F630`; its secondary interface dispatches to `0x14016F6C0`. That function compares the event name with `MyAtelierBtn` and constructs its dialog/controller through `0x140169A20`. Type47 construction also references its Atelier collection-main data block.
- Raw957/raw1280 can also originate from `IEventChannelRenewalDialog`; TodayGame raw1682 has other callsites. Do not use those packets alone to claim TypeID47 root success. Server TX_SUBMITTED does not prove Client parser execution.
- Server logs show a matching Atelier-like packet cluster including My Atelier collection raw2169/logical2177 inner2, group23/mapped type187; this is supporting correlation, not a unique native callsite attribution.

Exact report: `reports/R188607/G01_Atelier_TypeID47_Callback_Gating_and_Runtime_Packet_Attribution_2027-01-01.md`.

Next proof target is Client state immediately before/after TypeID47 root loading: PartyType `manager+0x9788`, GUI loader return / owner `+0x30`, readiness bit `(rootUI+0x18) & 0x2`, and continuation from `0x14016CCC0`. No Server/DB/resource change, build, repack, Actions run, or live Client test was performed in this report.


## G01 CURRENT FRONTIER — PartyUserInfo Server path readback (2027-01-01)

- Current R188607 source re-read confirms `Handle_PartyUserInfo` re-resolves active EventType membership, sets PartyType/SubPartyType, queues PartyUserInfo ACK first, and only then queues PlayerCount/Schedule when PartyType > 0.
- ACK header writes status=0, PartyType Int16, SubPartyType Int16, row count; Client raw327 parser stores PartyType/SubPartyType before nested row parsing. Nested-row failure cannot undo the header stores if the parser has been entered.
- LOGIN_OK PartyType field remains intentionally zero. Do not reuse HackAlarm bytes.
- Server-side queued PartyType148 is not Client receipt evidence. Next decisive test: same-session raw957 → raw327; break at Client parser `0x14079CC00`, verify status and PartyType store at `0x14079CC5D`, then compare manager+0x9788 at TypeID47 gate `0x140D3F574`. If correct, inspect root load return/owner+0x30 and readiness `0x140D3FFF0`.
- Report: `reports/R188607/G01_Atelier_TypeID47_PartyUserInfo_Server_Path_and_Client_Gate_2027-01-01.md`.
- No implementation/DB/resource edits, build, Actions, or live Client test in this readback pass.


## 2027-01-01 — Active priority correction: GUI child routes before PartyType rework

The prior PartyType runtime discriminator is not the immediate next task. Source and existing Jan 1 capture confirm logical358 -> raw327, PartyType148/SubParty0 in the ACK body, PlayerCount cache45 with Atelier RoomKinds392–400/402 Min1/Max8, Schedule includes all ten Atelier kinds, and no raw207 QuickJoin in the 64-entry capture. Do not rework these ACKs/opcodes.

The highest-priority upstream defect in the Client Research snapshot is the Atelier parent GUI routing to two older-event children: SelectMode SubDlgRouteJ points to 2024 Nightmare SelectMode although the Atelier SelectMode child exists; Sylinder SubDlgRouteN points to 2024 Nightmare Sylinder although the Atelier Sylinder child exists. Full resource hashes and evidence are in `reports/R188607/G01_Atelier_Client_GUI_Route_Check_2027-01-01.md` and the reconciliation report `reports/R188607/G01_Atelier_GUI_Route_vs_PartyType_Gate_Priority_2027-01-01.md`.

Next: verify installed Client GUI resource bytes/hashes. If matching, make a reversible copy with both routes corrected to Atelier children, repack/reload, and confirm SelectMode Join_1..Join_10 visibly opens. Then click Join_1 and capture raw207. Only after raw207 proceed to Server QuickJoin and RoomKind/MapInfo DB. No Client binary/runtime or repack proof is currently available.


## 2027-01-01 — exact Client binary static verification

Library `trgame_unpacked(1).exe` SHA-256 is `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4` (50,590,720 bytes, PE32+ x64, ImageBase 0x140000000). Static disassembly confirms raw327 PartyUserInfo parser at `0x14079CC00` checks status then reads PartyType WORD to manager+0x9788 at `0x14079CC5D` and SubPartyType WORD to +0x978A before nested rows. TypeID47 gate `0x140D3F574` reads +0x9788 and compares against dialog bounds; GUI loader call `0x140D3F5AC` stores root at owner+0x30; readiness helper `0x140D3FFF0` returns bit1 of root+0x18 if non-null. Direct references to +0x9788 include init-zero, login parser read, PartyUserInfo parser read, PartyJoin parser read, plus read-only uses. Full report: `reports/R188607/G01_Client_Binary_PartyType_Parser_and_Atelier_GUI_Assets_2027-01-01.md`.

Binary strings also contain the dedicated Atelier Lobby, SelectModeDlg, SylinderDlg paths and `MyAtelierBtn`. This proves the asset names are present in the exact binary, not that the installed parent GUI bytes match the Research resource snapshot. Active next step remains verify installed parent GUI bytes/hash, make reversible two-route correction/repack if matching, visually verify SelectMode, then click Join_1 and capture raw207. No server/DB/resource edits or live runtime proof.


## G01 — Kind19 UserInfo runtime acceptance (2027-01-01)

The controlled Kind19 test has now reached the Server's live R188607 UserInfo serializer.

- User-supplied DB row is visible: Kind19 / CompetitionEventType34 / UsePeriod1 / dates 2025-01-01 through 2037-12-31; the remaining nullable config columns are NULL (deliberate pending Client evidence).
- Latest log `diagnostics-20270101(2).log`: fresh R188607 session reports useCompetitionEvent=34 ClientVisible; logical1805 request comes in as raw1199; structured row diagnostic returns 4 entries (12,13,14,19), each Group1; logical1723 ACK is submitted as raw1330 with payloadBytes130/frameBytes140. This repeats around 16:24:03. The earlier connection in the same file still shows the baseline 3-row / 100-byte ACK.
- At 16:24:07.572 the remote endpoint forcibly closes TCP. The server-side log does not establish the cause and contains no Client parser/UI diagnostic. Do not claim the Client accepted or rendered the fourth row.
- Server-side query inclusion + Group normalization + ACK serialization/submission are now confirmed for Kind19. Client parse and UI consumption remain open. No server code/opcode/serializer changes were made and no Release build was run in this pass.
- The Apply script result counters (inserted_rows and rollback_ledger_rows) were not included with the DB row; verify those before rollback. Retain rollback ledger until Client acceptance test concludes.

**Next:** inspect the exact R188607 Client receive parser for ACK raw1330/logical1723. Prove count and per-row field reads; find any post-parse filters on Kind/date/ticket/reward config and the callback/control which binds Kind19 to the Atelier SeasonPass UI. If parsing succeeds but the panel remains absent, proceed to the separate parent/child GUI route/readiness investigation. Do not populate speculative nullable DB columns or alter the ACK serializer without a Client-side contradiction.

Report: `reports/R188607/G01_Atelier_Kind19_UserInfo_Runtime_Acceptance_2027-01-01.md`.

## 2027-01-01 — G01 active frontier correction: Event Tab / TypeID47 root readiness

The current blocker is Lobby Event → 2025 Atelier root page not opening / remaining blank. The Kind19 UserInfo experiment is a nested SeasonPass data test and must not displace root-page investigation.

**Existing confirmed chain**
- Normal Lobby EventChannelBtn → generic Event Channel chooser → 2025Atelier,45,47 → TypeID47 factory.
- TypeID47 pre-factory setting predicate accepts useCompetitionEvent=34; supplied runtime already reports this ClientVisible value.
- TypeID47 callback 0x14016CCC0 → root loader 0x140D3F510.
- Root loader checks Client manager +0x9788 for PartyType 148/149, loads gui3/2025_Atelier/Lobby/2025_Atelier_Lobby.gui through 0x1413E1CA0, and stores pointer at owner +0x30.
- Readiness helper 0x140D3FFF0 requires non-null root and (rootUI+0x18) & 0x2 != 0. This is an independent post-load gate.
- If root is ready, TypeID47 binds SelectMode and Sylinder; direct child loader callsites are 0x140D4DEFA and 0x1400C4730.
- Server PartyType/PlayerCount/Schedule evidence is already present. No raw207 Join request has appeared; do not start QuickJoin diagnosis yet.
- User confirms Client and GUI/resource set are complete official-server files. Do not ask for package again or treat missing files as leading cause.

**Next decisive evidence**
A fresh Client run must capture, in order: (1) PartyType word at manager+0x9788 before root load; (2) root load RAX and owner+0x30; (3) readiness helper return and DWORD rootUI+0x18; (4) continuation versus cleanup from 0x14016CCC0; and, only if root passes, (5) SelectMode and Sylinder child load return pointers. Interpret each failure independently. Do not modify Server/DB/opcodes/ACKs or patch SubDlgRouteJ/N before this runtime discriminator.

The Kind19 test remains separate: it proves Server submits a 4-row SeasonPass UserInfo ACK, not that Event root opens. Keep reversible DB test row/ledger until that sub-UI test is concluded.
## 2027-01-01 — RootReady gate is strongly corroborated; inspect child GUI success

Do not continue treating PartyType/RootReady as the primary blocker unless a newer contradictory Client trace appears. The Type47 callback `0x14016CCC0` checks root readiness through `0x140D3FFF0`. Its success-only continuation sends 2169/inner2/group23 (`0x14016D05F → 0x1407592B0`) followed by 2170/command4 (`0x14016D074 → 0x140759B70`). The same user runtime connection shows the corresponding raw2169→raw2170 sequence at 16:24:03.048–.062, strongly corroborating RootReady success. This is not proof of screen rendering.

Child UI remains unverified and is the next discriminator:
- SelectMode controller stored at owner+0x60; parent control lookup feeds `0x140D4DE80`; direct child loader call `0x140D4DEFA`; returned pointer stored at controller+0x10.
- Sylinder parent control is resolved inside Type47 callback; direct loader `0x1400C46F0` / `0x1400C4730`; returned pointer stored at owner+0x248. Both missing-control and null-child branches continue to the post-Sylinder code and do not stop the later raw2170 request.
- If both children are non-null, then inspect control activation/visibility and Event Channel selection/display handoff.

Current data cross-checks: roominfo has Join_1–Join_10 mapped to RoomKinds392–400/402 (matches Server PlayerCount/Schedule); SeasonPass Kind19/Group1 is present in Client config and Server ACK; MyAtelier Collection Group23/Type187 schedule ends 2027-09-13 06:00 and is active on 2027-01-01. Leaflet page dates end at 2023-07-04 but have no explicit expiry field; don't call them expired without proving the Client selection rule. raw865/logical1464 is generic COMMUNITY_SERVER_PROTOCOL, not Atelier.

Detailed reports: `reports/R188607/G01_Atelier_Type47_RootReady_Packet_Correlation_and_Child_GUI_Failure_Boundary_2027-01-01.md` and `reports/R188607/G01_Atelier_Client_Resource_Schedule_and_Leaflet_Config_2027-01-01.md`.

No Server, DB, opcode, Client binary or GUI resource was changed. No Release build or live Client debugger session was performed.

## 2027-01-01 — Direct child GUI static contract checked; runtime pointers are next

- Client SHA-256: 9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4.
- Parent GUI blob 5282d6ebec169a4de6b76452642d3c81837b2216 has actual Frame controls SelectMode (offset1587) and Sylinder (offset1265).
- Exact native paths resolve to existing Research GUI blobs: SelectMode c6bdd72e24dea33d10919ac6c2435a5c26891358, Sylinder 11a812345b23471a2e1f31dc38959a283b0ac932. Both are TRGUIDescFile v6 with Dialog roots. SelectMode has Join/DisJoin/JoinMapTitle families for ten modes; Sylinder has MyAtelierBtn/TierImg/TierName.
- SelectMode constructor is 0x140D4DA10, Type47 owner+0x60; Parent root loader invokes vtable+0xB8 at 0x140D3FB32; method 0x140D4DE80 calls generic loader 0x1413E1CA0 at 0x140D4DEFA, result stored controller+0x10.
- Sylinder root-control lookup at 0x14016CF34; missing control skips to 0x14016D074. Child path wrapper 0x1400C46F0 invokes generic loader at 0x1400C4730, result stored owner+0x248; null also skips to 0x14016D074. If non-null, MyAtelierBtn lookup is at 0x14016D02B.
- Parser 0x1416EBE70 rejects GUI version >6 only; all three current resources are version6. Static contract is consistent, but actual resource opening, parse outcome, child pointer, attachment and visibility are not established.
- Next runtime checks: SelectMode return at 0x140D4DEFF / controller+0x10; Sylinder lookup return 0x14016CF39, loader return 0x14016CF82 / owner+0x248, MyAtelierBtn lookup return 0x14016D030. If both child pointers and bindings succeed, move to root/display activation/visibility instead of editing Server/DB.
- Do not patch old Parent SubDlgRouteJ/N solely from static strings; Type47 supplies direct 2025 Atelier child paths. Detailed report: reports/R188607/G01_Atelier_Direct_Child_GUI_Resource_Contract_and_Loader_Gate_Audit_2027-01-01.md.
- No Client/GUI/Server/DB/opcode changes, build, or live Client debugger performed.


---

# G01 STATIC CLIENT UPDATE — SelectMode local RoomInfo gates separated from Server room state (2027-01-01)

Report: `reports/R188607/G01_Atelier_SelectMode_Local_Resource_Gates_and_Server_Separation_2027-01-01.md`.

- Re-read the current `.ai/AI_PROJECT_CONTEXT.md`, `.ai/AI_WORKLOG.md`, `.ai/AI_CONTINUITY.md`, and `.ai/NEXT_TASKS.md` before this documentation checkpoint. Active branch remains `work/r187237-room-inner-opcode-compat`; target remains R188607 G01.
- Client SHA-256: `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`.
- Type47 passes SelectMode GUI, `Atelier_roominfo.txt`, and `Atelier_mapDropList.data` to `0x140D4DA10`; RoomInfo path is stored at controller+0x98.
- SelectMode initializer `0x140D4DE80` requires non-null child GUI result from `0x1413E1CA0` (`0x140D4DEFA)); null jumps to cleanup. If non-null, it calls vtable+0x130 (`0x140D4A440`) to load the local RoomInfo resource. That method uses ResourceManager/file helper `0x14020A920` and returns a Boolean.
- Only if RoomInfo load returns true does it call vtable+0x158 (`0x140D4A600`) to walk Client ResourceManager data and populate local row/list containers. This is a local-resource pipeline, not a Server packet or DB query.
- Outer controller +0xBC is enabled by its constructor at `0x140D4DB4D`. Separate nested object outer+0xD0 initializes its own +0xBC to zero at `0x140D4DD29`; distinguish object bases when reading fields.
- `0x140D4EA20` calls `0x140D4EC00`, checks outer controller +0xBC and child GUI pointer +0x10, and uses Client room manager +0x9778 to overlay live room state onto existing local controls/rows. It is not the source of base Join_1..Join_10 controls.
- Research resources have matching parent/child control names and version6 descriptors; RoomInfo lists all ten Join rows. Join_2 distance condition belongs to `Atelier_roomentryinfo.txt` and is not a page-wide gate.
- Existing Server evidence still stands: PartyType148, useCompetitionEvent34 ClientVisible, Schedule and PlayerCount checked; latest session has no raw207 QuickJoin request. DB RoomKind/MapInfo entries, if required, affect a later join/create action, not local static Join control creation.
- No speculative ACK, DB, opcode, or Server code change is justified by this evidence.
- **Correction to workflow:** no debugger/runtime pointer capture is assigned to the user. Continue static executable analysis ourselves, next tracing Parent/Type47 root visibility and SelectMode child attachment/visibility. Runtime behavior remains unproven and is explicitly a proof boundary, not a user task.
- No Server source, DB, opcode map, Client binary, or GUI resource was changed; no build or live Client test was performed.


## 2027-01-02 — Corrected Parent route hypothesis; native Type47 child loaders remain primary

- Parent Research GUI contains stale SubDlgRouteJ/N strings for 2024 Nightmare, but Type47 native code passes explicit Atelier SelectMode and Sylinder GUI paths to dedicated child loaders.
- SelectMode direct path: constructor 0x140D4DA10; initializer 0x140D4DE80; generic GUI loader call 0x140D4DEFA; result stored at controller+0x10.
- Sylinder direct path: Parent control lookup around 0x14016CF34; generic GUI loader call 0x1400C4730; result stored at owner+0x248; MyAtelierBtn lookup around 0x14016D02B.
- Therefore the stale SubDlgRouteJ/N values are a confirmed static inconsistency but are not proven to be consumed by the Type47 native load path. Do not patch/repack those routes as the first experiment.
- Also, root-container hit-test/list traversal is not proof of GPU render order. Do not claim Parent-over-Child Z-order as root cause until actual render traversal and draw submission order are traced.
- Next: trace successful child loader continuations, parent/child registration and visibility flags, then inspect GUI Manager render traversal. Continue ResourceManager path semantics only where they can explain a specific loader failure.
- Detailed correction: `reports/R188607/G01_Atelier_ParentRoute_vs_NativeChildLoad_Correction_2027-01-02.md`.
- No Client/GUI/Server/DB/opcode changes, build, repack, or live Client test were performed.


## 2027-01-02 — Atelier native child and render traversal findings

- Exact Client binary `trgame_unpacked(1).exe` was re-materialized from Library and SHA-256 verified as `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`.
- SelectMode initializer 0x140D4DE80 calls loadGUI at 0x140D4DEFA and stores result at controller+0x10. Null is a hard child-load failure. Non-null proceeds to vtable+0x130 RoomInfo load; only Boolean true proceeds to vtable+0x158 row materialization. Geometry applied at 0x140D4E062; child+0x208 receives parent/controller ID.
- Sylinder path: Parent control lookup 0x14016CF34; loader wrapper 0x1400C46F0 calls loadGUI at 0x1400C4730; result stored owner+0x248. Null at 0x14016CFDC skips optional MyAtelierBtn binding, not the whole Parent callback.
- Container render vtable 0x141F62FE8 slot+0xF8 points to 0x1416D9580. It traverses child controls, requires flags+0x18 mask 0x6, and invokes each eligible child's virtual+0xF8.
- Registration at 0x141703A10 inserts new controls at the list head; render traversal starts at tail and follows previous links, so older Parent controls render before later registered children within the same container. This contradicts Parent-over-Child as the simple blank-page explanation at that container level.
- Base control constructor 0x1416D6820 initializes flags+0x18 to 2; visible setter 0x140E6B520 toggles bit0x2 and clears bit0x4 on a visibility transition when bit0x100 is not set. Renderer requires both bits 0x2 and 0x4. Exact bit0x4 semantics/setter remain unknown and are the next concrete gate.
- Next: trace bit0x4 writes, registration virtual slot+0x40 at 0x141703B30, generic loader parent argument, and nested control render traversal. Keep server/DB/opcode paths unchanged.
- Detailed report: `reports/R188607/G01_Atelier_Child_Render_Traversal_and_Eligibility_2027-01-02.md`.
- No Client/GUI/Server/DB/opcode changes, build, repack, or live Client test.


- Follow-up static confirmation: generic materializer 0x1416DC600 calls Dialog factory 0x140194C60. If the ControlID lookup finds no existing Dialog, factory registers the new Dialog through 0x141703A10 with a null optional parent, selecting Manager+0x90 root container. Type47 SelectMode/Sylinder loader's RDX is a resource path string object, not a parent pointer. Runtime reuse of an existing ControlID remains unverified. See `reports/R188607/G01_Atelier_Child_Render_Traversal_and_Eligibility_2027-01-02.md`.


## 2027-01-02 — Authoritative correction: Type47 Parent/Child Dialog relationship

- SelectMode/Sylinder native Type47 loaders pass the Atelier Parent root ControlID. Generic Dialog materializer resolves it to the Parent object; factory 0x140194C60 creates a new Dialog and Manager registration 0x141703A10 attaches it beneath Parent+0x88, storing Parent at child+0x80.
- The previous “independent root Dialog” conclusion was incorrect. Parent/root list order does not determine nested Dialog draw order.
- Dialog vtable 0x141F613F0 slot+0xF8 uses recursive renderer 0x1416D9580. Each control must satisfy (flags+0x18 & 0x6)==0x6.
- Base constructor flags start zero. Dialog factory sets 0x40/0x20; materializer's visible setter establishes bit0x2 and clears bit0x4 on visibility transition. 0x1416D9470 recursively restores bit0x4; it skips controls protected by lock bit0x100.
- New Dialog materializer calls Manager update 0x1417038F0 after creating controls. Factory sets Dialog+0x48/+0x4C=2; this allows state-sync tail when reached. However Manager update can early-return if display dimensions match cache. A resize path 0x14170441D and guarded transition path 0x1418FC966 can apply recursive state sync from Manager root.
- Current leading suspect: a newly materialized child Dialog may have visible bit0x2 but lack bit0x4 if the immediate Manager update short-circuits and no subsequent Manager-wide sync runs on Type47 navigation. This is a candidate, not proven; trace Manager+0x354 ownership/transition and correlate the Type47 route before implementation.
- Detailed report: reports/R188607/G01_Atelier_ParentChild_Dialog_Nesting_and_Render_Path_2027-01-02.md.
- Do not alter stale Parent SubDlgRouteJ/N, Server, DB, opcode map or GUI resources without further proof. No runtime debugger task for the user.


## 2027-01-02 — Manager-wide state-sync gates are initialized enabled

- Followed the Manager constructor 0x141702060 to its final field initialization. It writes WORD 0x0101 to absolute address 0x142B645F4, which is Manager+0x354. Therefore Manager byte +0x354=1 and byte +0x355=1 from initialization; this is not an uninitialized false flag.
- The state-context getter 0x140B77B50 lazily initializes global context at 0x142AEBEA0. Its initializer writes WORD 0x0101 at context+0x80 (absolute 0x142AEBF20), so context byte +0x80 is also initialized to 1.
- Update caller 0x14191C3C0 calls 0x140B77B50, passes the returned context to 0x1418FBA60, then branches on that update's Boolean return.
- In 0x1418FBA60, a later gate at 0x1418FC93A checks context+0x80. If nonzero, it retrieves the GUI Manager; Manager+0x354 is then checked at 0x1418FC94D. Since the Manager constructor initializes that byte to 1, this path can call 0x1416D9470 on Manager root container at 0x1418FC966.
- 0x1416D9470 recursively synchronizes bit0x4 through nested controls. Therefore the global root-subtree refresh path is enabled by default at the Manager/context initialization level.
- Important proof boundary: 0x1418FBA60 has earlier conditional exits before 0x1418FC93A; no static proof yet shows every Type47 navigation reaches that late branch. Also the actual timing/call frequency of the update caller must be correlated with Type47 channel navigation.
- Updated interpretation: bit0x4 remains a conditional render-eligibility hypothesis, but the Manager-wide sync is not disabled by default. If Type47 route reaches 0x1418FC966 after child Dialog creation, it should refresh the nested SelectMode/Sylinder subtree and this hypothesis becomes weak.
- Next: trace the Type47 event-channel transition into 0x14191C3C0 / 0x1418FBA60 and prove whether the update reaches 0x1418FC966. If it does, stop prioritizing bit0x4 and return to the SelectMode RoomInfo Boolean/resource-resolution gate.


## 2027-01-02 — Atelier new Dialog state-refresh short-circuit (supersedes screenshot-path assumption)

- Client SHA-256: `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`.
- Type47 SelectMode path: `0x140D4DEFA -> 0x1413E1CA0 -> 0x1416DC600`; generic materializer creates new Dialog through `0x140194C60` and at `0x1416DD16F` invokes `0x1417038F0(Manager, newDialog)`.
- Manager update is enabled by Manager+`0x355=1`, but returns immediately at `0x141703924` when the live/cached dimension values match. Only the change path reaches the recursive bit-state sync; for Dialog+0x48==2 the tail-call is at `0x1417039FF` to `0x1416D9470`.
- Recursive sync `0x1416D9470` sets flags+0x18 bit0x4 across child Dialog controls except those locked by bit0x100. Renderer `0x1416D9580` requires mask0x6; base flags start 0 and visibility setter gives bit0x2 but clears bit0x4 on transition. Leading hypothesis: Type47 nested Dialogs can be left non-render-eligible if Manager update short-circuits on unchanged dimensions and no other sync path runs. Runtime child flags remain unobserved; do not call this proven root cause yet.
- Correction: `0x14191C3C0 -> 0x1418FBA60 -> 0x14191C920` is tied to screenshot/capture listeners, not normal Type47 page navigation. The other root sync at `0x14170441D` belongs to display-dimension update. Do not use either as proof of a Type47 navigation refresh.
- Independent RoomInfo gate: `0x140D4A440 -> 0x14020A920 -> 0x141A093C0/0x141A09570 -> 0x1419C90E0`; Boolean depends on locating/opening the local mounted `script/EventChannel/Winter2025/Atelier_roominfo.txt`. EXE contains the path string; package-level presence/open result is still not observed.
- Detailed report: `reports/R188607/G01_Atelier_NewDialog_StateRefresh_ShortCircuit_2027-01-02.md`.
- No code/DB/opcode/GUI resource change, build, or live Client test.


## 2027-01-02 — GUI control bit-writer scan refined the Atelier child render hypothesis

- Base Control constructor `0x1416D6820` writes flags+0x18=0 then normally sets it to `0x2` at `0x1416D6949`; bit0x4 is absent.
- Descriptor applicator `0x1416DCD73` sends descriptor visibility byte+0xD9 through virtual slot+0x8 and applies byte+0xD8 to bit0x1. It does not set bit0x4.
- Visibility setters `0x140E6B520` / `0x1416FCD12` update bit0x2 and clear bit0x4 on transitions, absent lock bit0x100.
- Within GUI core code `0x1416D6000–0x141700000`, the only bit0x4 set on control flags was found in `0x1416D9503` inside `0x1416D9470`. This makes the Manager-update early return more suspicious, but it is not runtime proof; external/indirect virtual routes and actual child flags remain unobserved.
- No direct Type47 navigation call into recursive sync found. Remaining candidates for ordinary sync are the dimension-change path and Manager-update changed-size path; screenshot sync is not navigation evidence.
- Refined report: `reports/R188607/G01_Atelier_NewDialog_StateRefresh_ShortCircuit_2027-01-02.md`.
- No app source, DB, opcode, resource, or Client binary changed; static analysis only.


## 2027-01-02 — Default viewport pair and SelectMode SetRect path checked

- GUI viewport context constructor `0x1419FFC90` initializes baseline width/height at context+0x0C/+0x10 to 1280×960 and copies the same packed pair to current +0x24/+0x28 (and snapshots +0x14/+0x1C/+0x2C).
- Manager update `0x1417038F0` compares current +0x24/+0x28 to baseline +0x0C/+0x10 and returns at `0x141703924` when equal. Thus unchanged default 1280×960 causes the new-dialog update to short-circuit before bit0x4 recursive sync; runtime dimensions in the user's session are unknown.
- SelectMode geometry setter `0x1416D82D0` is called at `0x140D4E062`; its Dialog virtual +0x110 resolves to no-op `0x140029BC0` in Dialog vtable `0x141F613F0`. It does not call viewport updater or recursive sync.
- Refined detailed report: `reports/R188607/G01_Atelier_NewDialog_StateRefresh_ShortCircuit_2027-01-02.md`.
- No code/DB/opcode/resource change; static analysis only.


## 2027-01-02 — GUI Manager viewport refresh virtual method identified

- GUI Manager constructor `0x141702060` installs primary vtable `0x141F62C88` on global object `0x142B642A0`; root Dialog is at global+`0x90` with vtable `0x141F62FE8`.
- Primary vtable slot+`0x30` resolves to `0x141704200`, the viewport/dimension-change method. On a changed old/current dimension pair it updates context scale ratios (+0x98..+0xA4), calls the render backend on root Dialog, and invokes recursive bit0x4 sync `0x1416D9470` at `0x14170441D`.
- This is a root-wide refresh triggered by viewport change, not a Type47-specific event. The platform/window message that dispatches the virtual method remains untraced; no Type47 callsite found.
- Updated report: `reports/R188607/G01_Atelier_NewDialog_StateRefresh_ShortCircuit_2027-01-02.md`.
- No application/Server/DB/GUI resource changes or build/live test.


## 2027-01-02 — G01 Atelier scope correction: eligibility predicates only

User clarified the Client EXE and game resources are complete/correct. Read Client code for business predicates and parser contracts only, to compare required inputs against Server ACK and DB/config values. Do not continue GUI render flags, viewport refresh, Dialog visibility, or resource-mount hypotheses. Prior report `G01_Atelier_NewDialog_StateRefresh_ShortCircuit_2027-01-02.md` is historical/off-scope and unverified, not an active root cause.

Active next action: trace the Client's Type47 PartyInfo / TodayGame and Atelier activity/card consumers, record exact comparisons and offsets, then map the source fields to existing Server responses and DB/configuration. Identify the first false condition for each unavailable card. No Client changes or repacking. Scope note: `reports/R188607/G01_Atelier_Eligibility_Condition_Only_Direction_2027-01-02.md`.


## 2027-01-02 — G01 condition-only update: TodayGame ACK parser mismatch

- Client raw receive dispatcher `0x1406C7380` jump table `0x1406E5B88`: raw1453 -> parser `0x140795280`; raw1409 -> parser `0x14079D640`.
- PartyInfo parser reads Int32 count + 16-byte records; current serializer's Int32 PartyType + Int64 point + Int32 userDiffPercent matches the record stride.
- TodayGame parser reads a third row DWORD as nestedCount and, if nonzero, consumes 11 bytes per nested record (2 DWORD + 3 BYTE), then timestamp/string/flag and child collection fields. Server currently puts 56 in that nestedCount but total packet is 61 bytes incl opcode; 56 nested records alone need 616 bytes. PacketReader `0x1402DF230` flags underflow at reader+0x10; outer parser still dispatches partial record via receiver vtable+0x2178.
- Exact business meanings and whether +0x2178 gates Atelier cards remain unknown. Don't guess nestedCount correction; trace receiver and match to official Client data.
- Detailed report: `reports/R188607/G01_Atelier_TodayGame_ACK_Client_Condition_Contract_2027-01-02.md`.
- No Client/GUI/resources/DB/Server/opcode changed; no build/live test.


## 2027-01-02 — G01 R188607 RoomList request/ACK contract checked

- Confirmed raw1015/logical1513 dispatches to \`GameRoomHandle.Handle_GetRoomList\`, which reads \`Int32 roomKind, Int32 reserved, Int32 page, BYTE getCount\` and filters only the current in-memory \`Rooms.RoomList\` by exact RoomKind (with the existing RoomKind79 guild-only filter).
- Client raw991/logical436 type-0 room-row parser \`0x140762BA0\` reads the same type-0 field widths/order emitted by \`GameRoom_GetRoomList\`: Int32 ID, two length-prefixed strings, password/open flag, PlayerCount byte, SlotCount byte, playing/step/item flags, MapNum, ItemType, team/GM/reserved metadata, BuffType and ItemNum. Header is three Int32s plus BYTE count. No RoomList serializer rewrite is justified.
- ROOM_LIST is a room-browser response. It is separate from Atelier QuickJoin raw207 and is not proven as a condition for showing the ten SelectMode entries. The Jan 2 raw1015 request trace has no body, so its requested RoomKind remains unknown.
- Added R188607-only \`ROOM_LIST_REQUEST\` diagnostic to GameRoomHandle (request fields, candidate count and compact candidate metadata; no room names) and \`ROOM_LIST_ACK_TX\` payload-hex trace to ClientConnection after Tcp.Write submission.
- Added report \`reports/R188607/G01_Atelier_RoomList_REQ_ACK_Client_Contract_2027-01-02.md\`; active \`.ai/NEXT_TASKS.md\` now keeps ROOM_LIST, raw207 QuickJoin, raw2117 SeasonChannelSchedule, raw1453 TodayGame and raw1409 PartyInfo as separate protocol paths unless a direct data dependency is proven.
- GitHub commits: GameRoomHandle `4bfe36376427c5a82737d458494d4d78f8092d25`; ClientConnection trace `ae99e7d5f66a25ae4650da1632652e2a67ff0f26`; report `3d40f1c0d05087d6ac711f79e7343253282eb7af`; NEXT_TASKS `39d089d1f4b08706a0bb4ac53a05191630e2c30c`.
- Current GitHub readback: the RoomList TX log is after `_connection.Tell(Tcp.Write...)`; all 12 focused source checks passed. These are source/readback assertions only, not a C# compile or live packet test. No C# Release build, server restart, live raw1015 request-body capture or Client test claimed.
- Next runtime discriminator: same-connection \`ROOM_LIST_REQUEST roomKind=...\` and \`ROOM_LIST_ACK_TX logical=436 raw=991 payloadHex=...\`. Only proceed with this path for Atelier if request RoomKind is actually 392–400/402.


## 2027-01-02 — R188607 Client ROOM_LIST request serializer mismatch identified

- Re-opened exact SHA-verified Client EXE; opcode manifest confirms raw1015 ↔ logical1513 eServer_ROOM_LIST_REQ.
- Client writer 0x140720AB0 constructs the logical1513 packet as: BYTE from caller object +0x28; UInt16-length string; DWORD from caller object +0x60; final BYTE from caller object +0x2C. String helper 0x1406BC430 confirms a two-byte length followed by exact string bytes.
- The only direct callsite found is 0x1413160EC. The caller control route 0x1413155E0 matches control name SearchBt and calls sender wrapper 0x141315E90; wrapper obtains a string through [this+0x20] vtable slot +0x28. Nearby resource strings include INPUT_NICKNAME_IN_SEARCHEDIT and nickname%d, indicating a nickname-search UI context, but exact business names of the numeric fields and server filtering rules are not yet assigned.
- Current Server GameRoomHandle.Handle_GetRoomList still parses Int32 + Int32 + Int32 + BYTE. This does not match the Client sender's variable-length body. The earlier report asserting that the Client request used the Server fixed layout is superseded specifically for the R188607 request grammar; its raw991 ACK row-layout comparison remains valid.
- Added R188607-only ROOM_LIST_REQUEST_WIRE diagnostic to GameRoomHandle.cs: parses the client-proven body widths into neutral field labels, records only search text byte length (never logs text contents), records whether the DWORD equals any current RoomKindID as a comparison only, and restores PacketReader.Offset before existing handler processing. This is instrumentation only; response semantics remain unchanged and the R188607 handler is not yet fixed.
- Source readback checks on the committed GameRoomHandle diagnostic: 7/7 passed (profile guard, byte/length order, bounds, no query-text logging, DWORD/final byte, offset restoration, legacy parse retained). No C# build, deployed AgentServer restart or live packet test.
- Commits: diagnostic source 33dafc767881f241dc0b4c45f183c502477f2a01; request contract report cbec2542c61cba055ac2d67af9dbf5c0c28f4e42; NEXT_TASKS c2b5b9ed77ec289f6b40de6f2356d1b3637e4e84.
- Detailed report: reports/R188607/G01_R188607_ROOM_LIST_Client_Request_Wire_Contract_2027-01-02.md.
- Next: after a controlled AgentServer rebuild/restart and one EventChannel/room-search interaction, inspect ROOM_LIST_REQUEST_WIRE values on that connection. Then trace Client model writers for object fields +0x28, +0x2C, +0x60; do not guess their meanings. Keep raw991 response and raw207 QuickJoin separate. No database mutation or request-parser behavior change is justified yet.

## 2027-01-02 — G01 Atelier RoomList route reclassified; RoomInfo entry predicates recovered

- Followed the raw1015/logical1513 sender callsite from `SearchBt` and resolved RTTI for the owning classes: `CTRRankPageDialogBase` and derived `CTRRankSportsDialogPage`. This is the ranking/search page, not the Atelier SelectMode card list.
- The raw1015 sender callsite `0x1413160EC` passes caller object `+0x60` as the DWORD; the ranking period/category setter `0x141315E30` initializes `+0x60=14`, so the DWORD is the page size, not a RoomKind. The final BYTE is the period/category stored at `+0x2C`; `SearchBt` obtains nickname/search text from child `+0x20`. The fixed-width R188607 Server parser in `Handle_GetRoomList` is consequently an unrelated ranking/search protocol bug, not G01 Atelier eligibility. Park it; do not use its diagnostics to alter RoomKinds392–402.
- Client RoomInfo entry selection was traced at `0x140D4F630`; the Client-only per-button rule evaluator is `0x140D51ED0`. Research `atelier_roomentryinfo.txt` defines only `Join_2,1,0,0`: running distance >=0. Other nine buttons have no explicit per-button restriction in this file. The special Client level-200 rule in the same QuickJoin method applies only RoomKinds5204/5163 and therefore not Atelier392–402.
- QuickJoin for a selected Atelier entry obtains MaxUser through lookup `0x140D530A0` and still calls raw207 builder `0x140739F50` even when the lookup yields 0; the caller does not short-circuit on MaxUser=0. Thus missing PlayerCount is not proven to hide the stage list; it affects the post-selection capacity parameter.
- AgentServer `Handle_RandomEnterRoom` later rejects if RoomHolder.RoomKindInfos has no selected RoomKind. Existing empty RoomKindInfo/PlayerCount/MapInfo evidence therefore identifies a later room-entry/playability blocker, not the Client's local stage-list eligibility predicate. Do not seed guessed DB metadata.
- Added report `reports/R188607/G01_Atelier_RoomInfo_Entry_Eligibility_Conditions_2027-01-02.md` (commit `3c7eb27d77d7865df0c68dd38c7a25ba5ae8881e`). Updated `.ai/NEXT_TASKS.md` (commit `fb89291842b9de83b37c08e962757d20add8d984`) to resume the Server-backed Type47 stage-state predicates and park raw1015 ranking/search.
- No production Server behavior or DB data changed in this pass; no C# build, service restart or live Client test claimed.
- Next: continue from the raw2117 Schedule receiver and recover the exact Client-side business comparisons that set Atelier stage state, keeping TodayGame raw1453 on its distinct +0x48 callback path and RoomList raw1015 out of the Atelier task.
## 2027-01-02 — raw1463/raw350 reclassified as Royal Rumble, not Atelier

- Traced raw1463/logical1811 sender `0x1407296B0` to its only direct caller `0x140D0890F` in `CTRCompetitionChannelRoomModeUI`.
- RTTI confirms class `CTRCompetitionChannelRoomModeUI`. Its openUI routine uses Royal Rumble resources: `gui/lobby/RoyalRumble/Lobby_RoyalRumble_Main.gui`, MapListDlg, MapButtonDlg and RoyalRumbleGuideDlg. It resolves controls `RumbleTime`, `CompetitionChannelMapListDlg`, `QuickJoinButton`, `MapTitle`, `NextRoomList`, and `PrevRoomList`.
- Client request grammar is Int32 count followed by count Int32 IDs from the event/competition ID tree at `CNetClientManager+0x97E8`; it is not a Type47 RoomKind list.
- raw350 ACK parser `0x14079DEC0` reads status Int32; status0 success reads exactly two Int64 time fields into manager +0x96D0/+0x96D8 and calls event receiver vslot +0x2008; nonzero uses failure vslot +0x2018 without consuming time values.
- Current AgentServer `Handle_GetOfficialCompetitionOpenTime` reads only one DWORD and ignores the ID array. `GetOfficialCompetitionOpenTime_ACK` sends status1 and three zero DWORDs, so Client takes failure callback. Both are confirmed mismatches for the Royal Rumble Official Competition path.
- No direct dependency to TypeID47 Atelier is established. Do not use raw350/1463 to explain blank Atelier stage cards or alter its timestamps/DB. Park this as separate compatibility work.
- Added `reports/R188607/R188607_RoyalRumble_ChannelInfo_Request_ACK_Contract_2027-01-02.md` (commit `80dbb60b4baaa9c89b4df4f227c3d36b766fc2eb`) and appended parked-issue note to `.ai/NEXT_TASKS.md` (commit `c3b0d14a0b47bdc763bb5ce088784049eceeab03`).
- No Server source, DB row, Client binary/resource or opcode mapping changed. No build/deployment/live Client test performed.
- G01 remains: recover the Client-derived TypeID47 stage availability predicates and the specific Server/DB fields they consume. Keep raw2117 Schedule, raw1453 TodayGame, raw1409 PartyInfo, raw694 PlayerCount and raw207 QuickJoin separate unless direct caller/consumer evidence links them. No DB mutation is justified from this Royal Rumble trace.
## 2027-01-02 — PartyUserInfo first collection confirmed as TypeID47 EventType point input

- Reconfirmed the R188607 raw327/logical358 Client parser and the current Server `CompetitionEvent_PartyUserInfo` serializer against the active branch. The first collection is keyed by EventType and its first two DWORDs become the `(point, accPoint)` pair in Client manager `+0x96F0`.
- TypeID47 method `0x14016E940` reads the selected EventType at owner `+0x1E8`, looks up that key in `+0x96F0`, and consumes the first DWORD for the Type47 point display. With `useCompetitionEvent=34`, a first-collection row with `eventType=34` is the directly proven Atelier point input.
- The header PartyType/SubPartyType is stored at manager `+0x9788/+0x978A` before row parsing; the observed PartyType148 passes the TypeID47 strict interval gate 147<PartyType<150.
- The separate success wrapper `0x141625C40` conditionally calls the optional CTRLobbyUI listener via `CTRLobbyUI+0x2D00+0x30` slot `+0x40`, merges the second parsed collection/footer into Client global state, and sends MissionMsgDispatcher type-1 pairs `(48,1),(27,1),(28,1),(93,1)`. These are mission/condition/global-state side effects, not RoomKind IDs. No direct edge proves they gate Join_1…Join_10.
- Current Server source reads scalar result columns `partyType,eventType,SubPartyType,point,accPoint,rewardLevel,ReceivedSeasonPassRewardLevel`. Its populated serializer writes the first three row fields aligned, then writes rewardLevel as the DWORD the Client treats as nestedCount; it lacks nested BYTE pairs, a trailing BYTE per row, and the second collection. The empty branch's three zero DWORDs align with two footer DWORDs plus second-list count zero only. Do not patch with guessed values.
- Added §27 to `reports/R188607/G01_R188607_PartyUserInfo_Client_Parser_vs_Server_Serializer.md` (commit `f258ce5b3cf895557154dc708f4310a769b7cd10`) and updated `.ai/NEXT_TASKS.md` (commit `62c0d482802b1bfce80e7368eef8d95e6edbaa38`).
- No Server source, DB row, opcode map, Client binary/resource or runtime setting changed. No C# build, DB query/mutation, AgentServer restart or live Client test was performed.
- G01 remains focused on the TypeID47 stage availability inputs; resume with the raw2117 Schedule receiver/callback and correlate its row id/start/end/RoomKinds with local Atelier RoomInfo eligibility. Keep PartyUserInfo nested mission/global state separate unless a direct Client condition connects it to stage availability.
## 2027-01-02 — G01 R188607 raw2117 / raw381 Join-state predicate and Server alignment

- SHA-verified Client `trgame_unpacked(1).exe`: `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`.
- Client raw2117 parser `0x1407B3180` stores each Schedule row as Int32 rowId, then three length-prefixed strings; rowId is retained at row+0x60. SelectMode status updater `0x140D4EA20` compares `CNetClientManager+0x9700` (written by raw381's first DWORD) to row+0x60 and calls `0x140D50DD0` only on exact match.
- Client `0x140D50DD0` splits Schedule string #2 on comma. It formats the selected local RoomKind value (`[rbx+0x40]`) as a plain numeric string and searches for that string in the split vector through `0x1401D3F20`. A missing numeric RoomKind token branches to cleanup and skips the corresponding status-update path. The per-room activity window is `now >= +0x9708 && now < +0x9710`.
- MapImg distinction correction: `MapImg{}` control suffix is based on the local Join index parsed from the local control/name, not RoomKindID; the complete SelectMode resource has MapImg1…MapImg10. The tentative `MapImg{RoomKindID}` interpretation was wrong and has been removed from Server code and reports. Keep the plain numeric RoomKind CSV for the proven Schedule membership check.
- Before the patch, current Server raw381 first field was 0 while raw2117 Schedule first row ID was 1; additionally raw2117 emitted string order Start/End/Kinds, so Client's consumed string #2 was EndDate rather than the numeric RoomKind CSV. Both mismatches are documented in `reports/R188607/G01_Atelier_SeasonSchedule_Client_JoinState_Contract_2027-01-02.md`.
- Server now exposes `SEASON_CHANNEL_SCHEDULE_ACK.GetR188607PrimaryRowId()` which reads the first valid override row ID or the same default ID1; R188607 raw381 sender passes/logs that ID. R188607 raw2117 row order is now rowId/Start/numeric RoomKind CSV/End; other profiles retain rowId/Start/End/Kinds. No MapImg prefix conversion is used.
- Commits: primary row ID helper `a593fdee8c600bbe3182997496cc22ae84b69f18`; raw381 overload `e528de961626abae35efba6278d4bbba29053dd5`; sender alignment `a8776aa7e2427d683fde49ffc5b8de6efec3b19f`; corrected R188607 raw2117 field layout `6249ef6cef02866712dbafecfed1adfcadf76156`; acceptance syntax fix `d6729e7671770cb8b4dba3987c4c79e652ab5728`; acceptance check update `2ccd6dfb7fccf8775102abf38350e827d7d6d05d`; report `92953001ce56061723c594a2a53e99ba9d56f252`; NEXT_TASKS `fbb31a493d9b8eb40b8768ac476a804e55fee213`.
- Current GitHub readback assertions: 14/14 passed for row-ID source/propagation, raw381 first Int32, R188607 Schedule string order, preservation of legacy order, numeric RoomKind CSV, test-source correction, and absence of invalid MapImg{RoomKindID} transform. These are source assertions only.
- No C# Release build, JavaScript acceptance test execution, AgentServer restart, live raw2117/raw381 packet capture, Client retest, DB mutation, or MapInfo/RoomKind change has been performed. Do not claim runtime fix yet.
- Next: after an AgentServer Release build/restart, verify same-session `R188607_NEXT_GAMEINFO scheduleRowId=...` matches `SeasonChannelSchedule row id=...`, and inspect raw2117 string #2 decoded as numeric RoomKind CSV. If status still does not update, continue inside `0x140D50DD0` predicates. Keep PlayerCount test rows unchanged and do not begin gameplay/GoalIn while the seven MapInfo rows are absent.
## 2027-01-02 — Runtime screenshot/log: Schedule payload correct; QuickJoin map pair not yet captured

- User supplied screenshot `20270102153257.webp` and `diagnostics-20270102(1).log`. The user explicitly states the stage click and subsequent game/connection close were intentional test actions; do not diagnose this disconnect as an unrelated lobby regression.
- Latest session AgentServer start: 15:31:36.505, Profile R188607. `useCompetitionEvent=34` ClientVisible at 15:32:38.503.
- raw2117/logical2125 TX at 15:32:38.579 and repeated retries has exact 93-byte payload: count1, rowId1, Start `2026-01-01 00:00:00`, string #2 `392,393,394,395,396,397,398,399,400,402`, string #3 `2099-12-31 23:59:59`. This confirms the latest rebuilt server emits the corrected raw2117 row string order and complete RoomKind CSV.
- `PLAYERCOUNT_REQUEST_HANDLED` at 15:32:41.669 confirms all ten Atelier IDs have Min1/Max8.
- Client QuickJoin raw207/logical63 was received at 15:33:24.003 (18 payload bytes). Server then emitted room-inner/game-state responses and was inGame with a nonzero room ID before the Client closed at 15:33:24.995. The diagnostics file lacks the raw207 body and does not identify selected RoomKind/MapNum or selected room MapNum.
- No `NEXT_GAMEINFO_ACK_TX` / raw381 payload event is present in this diagnostics file. The screenshot's `15:00 ~ 15:59` label is consistent with the local time but is not proof of raw381's first DWORD. Added a dedicated raw381 TX event for the next build.
- Re-fetched official Research `script/eventchannel/winter2025/atelier_roominfo.txt` (SHA `e4de55a02815115cf80631a8c03d3fd855dd3290`) and compared all ten `Join -> RoomKind -> MapNum` tuples against Server `TryGetR188607AtelierMapNum`: 10/10 match exactly. Join7/8/9 intentionally all use MapNum5314, so repeated thumbnails for those entries may be expected; don't change this mapping from screenshot alone.
- Added R188607 Atelier-only diagnostic events in `GameRoomHandle.Handle_RandomEnterRoom`: `ATELIER_QUICKJOIN_REQUEST`, `ATELIER_QUICKJOIN_SELECTED_ROOM`, `ATELIER_QUICKJOIN_NO_MATCH`, `ATELIER_QUICKJOIN_CREATE_ROOM`. Request trace omits room names and captures request RoomKind/MapNum, three byte flags and tail DWORD, RoomKindInfo/PlayerCount values, room candidate counts and compact candidate map metadata. Create-room trace captures the actual crosswalk-resolved MapNum.
- Added `NEXT_GAMEINFO_ACK_TX` in `ClientConnection.SendAsync`, including the first logical payload DWORD and full payload hex after write submission.
- Diagnostic changes do not intentionally change QuickJoin filters, room selection, create logic, map crosswalk, DB, RoomKindInfo, PlayerCount, MapInfo, Client or resources. GitHub readback assertions passed 8/8; new JavaScript source acceptance script is `tools/tests/r188607_atelier_quickjoin_trace_acceptance.js` (commit `57f298b59acce62d4012b60193eae77c61c5b1b1`) but is not executed.
- Commits: QuickJoin request/selection instrumentation `4e968d03b566b4144d9a66036e6a384c4618eab7`; raw381 TX instrumentation `bb3e0fc5617e0bba17d771265e4db82aea19421e`; create-room diagnostic cleanup `9ec0236ebc5e0b5523e100df09228d9454ddb395`; report `5e80c373775bf509faa740b3c6c599b0a3d45c6a`; NEXT_TASKS `1ee4db31ec946b81c01f00f3c1c2f2139a76f516`.
- No Release build after these diagnostic-only changes, no AgentServer restart after them, no second Client capture, and no DB mutation. Next: Release build/restart, then one controlled click on the stage whose map appears wrong; correlate raw381 rowId, raw207 requested tuple and selected/created MapNum. No race/GoalIn test until MapInfo is independently verified.

## 2027-01-02 — Room forwarding prefix clarified

The `R187237 GuildMatch` strings were hard-coded labels on generic AgentServer RoomServer forwarding paths, triggered for any account with `GuildNum > 0`. They were not profile-specific and did not prove an R187237 GuildMatch handler was selected. The three messages now include the real `Profile.ProfileId` and guild number under neutral names. Source commit `7529ab6659010d247ad14fa03c661753de89eebd`; report `reports/R188607/G01_RoomServer_Forwarding_Log_Profile_Label_Clarification_2027-01-02.md`. Remaining proof boundary: RoomServer-side handling and Client response for the 15:46:32 Atelier trace are unverified; request RoomServer logs around 15:46:30–15:46:34, room `1906928209`, opcodes 1435/830/1480.


## 2027-01-02 — R188607 room entry parser requires shared 16-byte extension

The user's broader symptom is now the active issue: R188607 Client crashes/disconnects while creating rooms or entering Farm/Park, although R187237 Client entered Farm/Park on the server.

Client contract (SHA-verified trgame_unpacked(1).exe, SHA-256 9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4): raw888 ENTER_ROOM_ACK parser 0x1407942E0 reads 16 bytes after PosWeight at 0x140794578–0x14079458E, passes them to 0x14190B870 at 0x1407945D5, then for RoomKind75/76 invokes the Farm-specific parser 0x1406BAD20. Helper 0x14190B870 copies the block to 0x142A8BC90; optional path 0x14190B6F9 is active only when first WORD=2 and DWORD@+4 is nonzero. Four zero DWORDs are therefore a neutral disabled extension that still satisfies the unconditional parser read.

Server mismatch confirmed in two serializers:
- GameRoom_SendRoomInfo wrote only one byte after PosWeight; runtime for Atelier RoomKind398 showed raw888/logical91 ENTER_ROOM_ACK payloadBytes=65, 16 bytes short at this shared structure position.
- SendFarmInfo began its Farm-specific fields immediately after PosWeight. The R188607 Client consumes the shared 16-byte extension before invoking the Farm parser, so the Farm-specific parser was also shifted 16 bytes early.

Correction committed on the active branch, guarded by the recipient session ProtocolProfileId:
- Generic room ACK now writes four zero DWORDs after PosWeight only for R188607; create/join paths pass User/Client.ProtocolProfileId.
- Farm ACK now writes four zero DWORDs after PosWeight and before the Farm block only for R188607; R187237 keeps old byte layout.
- Source commits: 3432682d516bda1ab4f3d015782bc05f530008b6, 6348cf4eba3ccbe14b08d61f79ff89e20424cb25, 80519100308b402f9c127bfb477de642e68b33e3, 16a2c425c1532d8152f343690b6d5c3a029df8e9, ff07ac137e76551b04773b76ba56e6ce2c0faeb4.
- Acceptance test tools/tests/r188607_room_enter_ack_extension_acceptance.js added (commit 4c53dd69d1f0cdde31a108aee4f56ccf059f6917); test not executed.
- Detailed report reports/R188607/G01_R188607_EnterRoomACK_SharedExtension_16Byte_Contract_2027-01-02.md (commit f450d0fa2eae7650489b9c9a1cd5008a6d66fb7e).

Next: user must build/restart RoomServer from this branch, then test normal/Park room and Farm once. For the prior RoomKind398 case, expect raw888 ENTER_ROOM_ACK TX payloadBytes 65→81. Farm SendFarmInfo bytes should increase by 16. No Release build, Server restart, live Client verification, or R187237 regression test has been performed. If failure remains after this alignment, inspect NEW_ROOM_USER_ACK raw461 vs GameRoom_SendPlayerInfo serializer next.


## 2027-01-02 — GuildMatch Agent-only trace from diagnostics-20270102(5).log (side issue; G01 remains active)

- AgentServer R188607 connection `2c3f9c0a-000001` / session `632422862` ends at 19:56:11.095 with login=true, inGame=false, room=0. This capture has no RoomServer events, raw824 room envelope, PRF1 result, or ENTER_ROOM_ACK; it cannot validate previous RoomServer rebuild/marker/16-byte ACK changes.
- Important: raw561 and raw1378 showing `map=False` is not a failed-map dispatch. ClientConnection has explicit R188607 raw routes for both. raw561→GuildMatchR188607Handle.HandleProtocol; raw1378→Handle_GetGuildInfoRequest.
- raw561 capture has payloadBytes=11; frame rule gives 8-byte body. Current GuildMatchR188607Handle.TryHandle rejects any body<10 before checking its 6/0 header and subcommand. Likely body-length contract mismatch, but no runtime warning in this diagnostic file. Verify AgentServer Serilog and Client raw561 writer before patching.
- raw1378 capture is 3 bytes / empty body. No raw1447 TX appears. Shared core sends ACK only if account has guild, GuildMatchType is 4 or9, and GuildInfo is matching/nonempty. Need application log to identify exact gate.
- Farm raw1886 requests are translated and raw1105 responses are submitted; this is not proof of a room join. There is no raw824 in recent packets.
- Report: `reports/R188607/GuildMatch_R188607_AgentLog_Raw561_Length_and_Raw1378_ACK_Gates_2027-01-02.md` (commit fdb782ca047d6d94ad8fe695fdf3276d340c78a9); WORKLOG commit 5af14db73b27b9ef57b9d8b17480ea3a30cc1a30.
- Next evidence: AgentServer application log for 19:55:58.7–19:56:00 and RoomServer log for 19:55:45–19:56:15. Keep this separate from G01 Atelier; do not change DB or packet parser without Client writer evidence.


## 2027-01-02 — Client GuildMatch writer contract cross-check (no server restart required)

- Client exe `trgame_unpacked(1).exe` SHA `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`. raw1378 writer VA `0x140707E50` writes only 2-byte opcode then submits; empty body/3-byte frame is confirmed.
- raw561 Client tag-6 writers at VAs `0x140709940`, `0x140709B20`, `0x140709DC0` use an 8-byte value-6 header; command starts at packet offset 10. AgentServer parser currently reads command at offset8 and expects command0/1 body lengths 10/18, two bytes early/short. Apparent two-byte mismatch; do not patch only the min length.
- Distinct raw561 variants at VAs `0x1410FF61F` / `0x1411790C3` send 8-byte value4/value2 body; either matches observed 11-byte frame. Exact variant cannot be distinguished because the current diagnostic capture is metadata-only.
- No source/DB/Client/resource changes. User has shut servers down; no new runtime capture requested. Next static action: map raw561 qword2/qword4 callsites and all tag-6 subcommands, then define exact parser contracts. Raw1378 no-ACK condition still needs server app-log rejection detail on a future ordinary test, unless persisted logs are available.
- Detailed report updated: `reports/R188607/GuildMatch_R188607_AgentLog_Raw561_Length_and_Raw1378_ACK_Gates_2027-01-02.md` (commit 68127cad01d114c15a0beeb2df2f5143ef292e2a); WORKLOG commit a38be6e1767fb23ef777f2e83deae8e081fbc44e.

## 2027-01-02 — R188607 raw561 caller map completed (static only; GuildMatch side track)

- Verified current branch HEAD before this pass: `d2e8dceb5f11de62d80df77887263e2e217d3407`.
- Tag-6 raw561 is the Occupation Rank UI request family. Client `_bindBtnOpenOccupationRankUI` sends range query first (start=1,count=10), then my-guild rank. Exact body sizes are 20 and 12. Server adapter currently reads command at packet offset8 instead of10 and expects 18/10 body bytes; both confirmed command contracts are shifted by two bytes. Correct with full QWORD6/tag validation and bounded reads; do not just reduce minimum length.
- Tag-6 command2 writes a length-prefixed search string plus DWORD10; no direct caller found yet. Keep server search response withheld until caller and DB contract are proven.
- QWORD4 raw561 writer is in GuildMatch lobby `showDialog requestGuildMatchGetGuildInfo`, immediately after raw1378 empty-body request. This fits raw1378 3-byte frame followed 7ms later by raw561 11-byte frame in `diagnostics-20270102(5).log`. Likely explains that capture, but body value was not captured; QWORD4 semantics/ACK remain unproven. Do not call it GetLatestMatch; raw1521 + Int16 is separate.
- QWORD2-only raw561 writer is inside Party Channel room UI update code. Context is confirmed; request semantic is not. Nearby `onRecvGuildMatchSearchingPartyStartACK` callback string is insufficient to equate it with SearchingPartyStart. Separate QWORD2 + length-prefixed 8-byte writer at `0x1415149DF` is another shape.
- The 11-byte raw561 frame remains ambiguous between QWORD2 and QWORD4 from length alone; timing/context favors QWORD4 but does not prove body content.
- Detailed report updated with caller table and explicit proof boundary. No source/DB/Client/resource/opcode/config changes, no build, no tests executed, no live Client proof. User had stopped servers; no restart requested. G01 Atelier remains implementation priority.

## 2027-01-02 — R188607 raw561 tag-6 parser update (static source readback only)

- Client caller proof: `_bindBtnOpenOccupationRankUI` sends tag6 command1 start=1/count=10, then command0 my-guild rank. Server adapter corrected to full QWORD tag6 validation, command DWORD at packet offset10, command0 body12, command1 body20 (start/count offsets14/18).
- Tag6 command2 corrected for parser positions only (UInt16 length at offsets14/15, body=18+length, trailing count at16+length) but stays withheld because search DB contract is unknown.
- Source commit `57d33ac2d01f81f97d5dc74f659bf9d6099740e0`; static acceptance script added at `tools/tests/r188607_guildmatch_occupation_rank_raw561_contract_acceptance.js`, commit `0d1a5859a830d90881ae7b105c98c78acae384ba`.
- QWORD2 Party Channel and QWORD4 lobby-init variants remain fail-closed/unhandled; no semantics or ACKs invented. QWORD4 likely matches the 11-byte raw561 frame after raw1378, but frame body was not captured.
- GitHub readback confirms source/test text. JS test not run, no C# build or live test/deployment. No DB/Client/resource/opcode changes. G01 Atelier remains active priority; GuildMatch remains a separate side track.

## 2027-01-02 — R188607 raw561 QWORD4 mode / raw1378 deferred ACK frontier

- Corrected earlier shorthand for two raw561 WORD2 writers: `0x1411790C3` is WORD2 + QWORD2 (body10); `0x1415149DF` is WORD2 + 9-byte tail (body11). Both meanings/ACKs unresolved and remain withheld.
- Confirmed QWORD4 writer `0x1410FF61F` sends raw561 + LE64(4) (body8/frame11) inside `CTRGuildMatchLobbyUI::showDialog requestGuildMatchGetGuildInfo`. Same function sends raw1378 opcode-only first. Runtime log raw1378 frame3 followed 7ms later by raw561 frame11 matches this sequence/size, so the capture's raw561 is the QWORD4 writer.
- Existing raw1378 core gates: account/guild, mode 4 or9, matching non-empty GuildInfo (load/revalidate if cache absent), then successful SendAsyncRaw raw1447 submission. Before this patch R188607 mode remained 0 because QWORD4 was unhandled, and the raw1378 arrives before its selector. This explains the mode_missing early return for guild accounts; other independent gates remain.
- Implemented R188607 body8/LE64(4) selector cache, bounded pending GetGuildInfo request sequence queue (max4), then replay through ACK1447 core after mode cache. Queue cleared on LeaveRoomReset. No-guild gate remains before deferral.
- Race-safe: same GuildMatchWaitingRoomLock protects mode publication+queue drain and missing-mode recheck+enqueue. R187237 path is unchanged. WORD2 requests remain fail-closed.
- Modified C# source: Account.cs, GuildMatchR187237Handle.cs, GuildMatchR188607Handle.cs. Added mode-order static acceptance script and extended it for the race gate. GitHub source readback/structural checks pass; JS scripts not run, no C# build, no AgentServer deployment/live Client or ACK acceptance test.
- Next runtime test after AgentServer rebuild: for guild account, observe raw1378 → GET_GUILD_INFO_ACK_DEFERRED, then raw561 8-byte value4 → R188607_GUILDMATCH_MODE_CACHED, then raw1447 GET_GUILD_INFO_ACK_WRITE_SUBMITTED. If still no ACK, use exact rejection branch: account_has_no_guild, guild_data_missing_or_mismatched, queue_full, or send_rejected_or_exception. RoomServer is not part of this mode/ACK change.
- G01 Atelier remains active implementation priority; GuildMatch is a separate side task. Detailed report updated in reports/R188607/GuildMatch_R188607_AgentLog_Raw561_Length_and_Raw1378_ACK_Gates_2027-01-02.md.


## 2027-01-03 — G01 Atelier raw207 map crosswalk verified; raw888 post-patch validation is now next

- Read back `diagnostics-20270102(2).log` and its appended copies in (3)/(4). For same connection `5d9e1316-000001`, raw207/logical63 decoded as RoomKind398 / requestedMapNum5314. RoomKindInfo existed with Channel61, PlayerCount was 1–8, and no eligible existing room existed. AgentServer submitted an empty-room create with createdMapNum5314; connection then reached `inGame=True`, room ID `1906928209`.
- Research `script/eventchannel/winter2025/atelier_roominfo.txt` confirms RoomKind398 is Join_7 → MapNum5314. Requested and created values match. No AgentServer RoomKind→MapNum correction is justified for this test case.
- The same pre-patch runtime sample shows raw888 payloadBytes65. RoomServer four-DWORD / 16-byte R188607 extension commits were made later at 16:15 Bangkok (source commits `3432682d516bda1ab4f3d015782bc05f530008b6`, `6348cf4eba3ccbe14b08d61f79ff89e20424cb25`, etc.). Therefore 65 bytes is expected for the old build and does not test the patched serializer; generic RoomKind398 post-patch target is 81 bytes.
- Updated `reports/R188607/G01_Atelier_Runtime_Map_Assignment_and_QuickJoin_Trace_2027-01-02.md` (commit `54db7bbf03a9e1282e8fab09df605e5d7dca50ed`) and `.ai/NEXT_TASKS.md` (commit `34a9d8babe669f9290235a75c8cda6fbdf31d2fc`).
- Separately traced raw1453 TodayGame callback to `CTREventChannelRenewalManager` and the `CTRRewardItem_MultiViewDlg` model. Renewal Class20001 is labelled “Lobby” in `eventchannelcategory.data`, and its today-list points at 2023 Dimension TryOut data; Atelier is a separate normal EventChannel entry with TeamIndex1=148 and its own Winter2025 RoomInfo list. No direct dependency from raw1453 into the TypeID47 Atelier eligibility gate was found. Keep the malformed raw1453 serializer mismatch independent; do not use it as the current Atelier activation fix.
- Detailed exclusion: `reports/R188607/G01_Atelier_Raw1453_TodayGame_Renewal_Manager_Scope_Exclusion_2027-01-03.md`, commit `b2d082be79272997795c569fc4faffff51bcd501`.
- User has shut down Servers. Do not ask for a new test or restart now. Next coherent test, when user is ready: build/restart RoomServer from current branch; run one generic Atelier room entry; verify raw888 payloadBytes=81 (old sample=65) and correlate RoomServer room/inner logs. Then validate Farm Kind75/76 separately. AgentServer does not need rebuilding solely for this RoomServer serializer check.
- No source behavior or DB rows were changed in this static/log-analysis pass. No build, JS test, Server restart, or live Client test was performed.


## 2027-01-03 — Public Farm Agent→Room PRF1 envelope defect fixed

- Read the current Room/Farm source call graph and found one profile-envelope producer gap. New Public Farm creation uses AgentServer `FarmHandle.Handle_CreatePublicFarm` → `RM_CreatePublicFarmRoom_Player` → internal `RM_EnterPublicFarm_PlayerInfo_REQ` → RoomServer dispatch `FarmHandle.Handle_CreatePublicFarm` → shared `GameRoomHandle.EnterRoomGetUserInfo`.
- The shared parser requires UInt32 marker `0x31465250` (`PRF1`), UInt16 byte-length profile ID, supported profile, and equality with `RoomServer.Conf.ClientProfileId`. Before this fix the Public Farm producer wrote `FarmUniqueNum` immediately after AvatarLock. It therefore failed the shared parser before reading the Public Farm fields.
- The other three shared-parser producers were correct: normal Room create/QuickJoin `RM_SendPlayerInfo`, existing Room/Farm entry `RM_PlayerEnterRoom`, and Private/Guild Farm create `RM_CreateFarmRoom_PlayerInfo`.
- Added PRF1 + `User.Connection.Profile.ProfileId` immediately after AvatarLock and before FarmUniqueNum in `RM_CreatePublicFarmRoom_Player.cs`. Existing Public Farm payload fields/order after FarmUniqueNum remain unchanged.
- Verified RoomServer routes `RM_EnterPublicFarm_PlayerInfo_REQ` to `FarmHandle.Handle_CreatePublicFarm`; private-farm and public-farm handlers both call the same parser. All four producer sequences read back with marker/profile in the correct location.
- Added `tools/tests/r188607_agent_room_profile_context_acceptance.js`, source commit `9275909e8e4d9e5ce82e6c55e072954a595e056c`; production source commit `d45572c5e0dad572ae33c67417a92ac37d66d877`. In-memory GitHub readback assertions passed 10/10. Script not executed, no C# Release build or runtime test.
- Existing RoomServer `SendFarmInfo` path still writes the R188607 four-zero-DWORD 16-byte extension immediately after PosWeight and before the Farm-specific block; both create and existing Farm entry paths use it for RoomKind75/76.
- Detailed report: `reports/R188607/G01_R188607_PublicFarm_PRF1_ProfileEnvelope_Fix_2027-01-03.md`, commit `c7f8610391c91741f6508282d205ee11dc0540e4`.
- Updated `.ai/NEXT_TASKS.md` to a consolidated matrix: normal Atelier room (raw888 81 bytes), Private Farm75, Guild Farm76, new Public Farm create, then existing Public Farm join. Since AgentServer was changed for PRF1 and RoomServer owns the 16-byte ACK, the eventual test batch now requires both AgentServer and RoomServer to be built/restarted. The user has shut down Servers; do not ask for immediate testing/restart.
- No DB mutation, Client/resource edit, GUI investigation, or unrelated feature change. Keep race/GoalIn disabled pending all seven Atelier MapInfo rows.

## 2027-01-03 — Public Farm PRF1 test class-name correction and final readback

- The source filename is RM_CreatePublicFarmRoom_Player.cs; its actual declared type/constructor is RM_CreatePublicFarmRoom_PlayerInfo. The AgentServer callsite is new RM_CreatePublicFarmRoom_PlayerInfo(currentAccount, roomsetting, FarmUniqueNum, last). Corrected the new acceptance test assertion and report wording; no production code changed for this naming correction.
- Acceptance test correction commit: 4836e39324e3729b188ece64e86455c2b9ddea0a. Final report commit: 6fde2ae77c3cc792eefafddf862576919b1125ff. NEXT_TASKS updated with exact class/commit and final readback result.
- Repeated in-memory GitHub readback checks against all four producers, actual AgentServer public-farm callsite/opcode, RoomServer shared parser, public-farm dispatch, Farm handler, Farm ACK serializer, test file and report: 14/14 pass. This is not execution of the committed Node script.
- Node test, C# Release build, AgentServer/RoomServer restart, and live Room/Farm tests remain outstanding. User's Servers remain shut down; do not request restart yet.

## 2027-01-03 — raw461 NEW_ROOM_USER_ACK Client-consumer trace; no speculative serializer edit

- Reviewed current RoomServer call chains and `GameRoom_SendPlayerInfo.cs` (blob `c548a29b5d7c8a8cd5319fbfd93e0e02fe19e255`). Normal create: GoodsInfo → Begin ACK → generic Room ACK → player ACK → room master/other initialization. Existing Room/Farm join: Begin ACK → generic/Farm ACK → add player → player ACK(s). New Farm create: Begin ACK → Farm item positions → Farm ACK → player ACK → room master/optional craft item.
- Supplied Client SHA-256 `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`. `eServer_NEW_ROOM_USER_ACK` symbol string is at VA `0x141D72CC8`. Found `onRecvAddNewClient` format string at `0x141F56148` and downstream consumer at `0x141653CB0`; it consumes already-materialized player data and copies into the room-player model (per-player record stride `0x378`). Higher-level `CTRNetEventHandler::onRecvEnterRoom` is at `0x1415EFF30`. Neither was established as the raw461 packet decoder.
- Old diagnostics `(2)`, connection `5d9e1316-000001`, room `1906928209`: raw888 65 bytes at 15:46:32.767, raw461 2243 bytes at 15:46:32.771, additional room packets follow; connection closes at 15:46:33.455. This is pre-16-byte-ACK-patch evidence. Do not use 65 bytes as the patched raw888 target (expected 81 for same generic baseline), and do not treat 2243 as a universal raw461 length.
- No field-by-field Client raw461 parser was positively identified; the located Client method is downstream, not a socket-buffer decoder. No source mismatch was proved, so `GameRoom_SendPlayerInfo` was intentionally left unchanged. Report `reports/R188607/G01_R188607_NEW_ROOM_USER_ACK_raw461_ClientConsumer_Trace_2027-01-03.md`, commit `99780d0d77969e9a9d14e15900c7aa254741c13e`.
- NEXT_TASKS updated (commit `227e178e1877cd875cf37fdd7e4840e0827e1c55`) so raw461 acceptance is gated on the post-fix test: verify raw888=81 bytes first and Client remains connected through raw461/following init. Only if it still closes after successful 81-byte raw888 should parser/field-order tracing continue from fresh diagnostics. Do not use old 2243-byte sample or `onRecvAddNewClient` as serializer proof.
- No C# build, Node test, server restart or runtime test in this pass. User servers remain stopped; future consolidated matrix still needs both AgentServer and RoomServer. No DB/Client/resource/GUI modifications. GoalIn remains gated on all seven Atelier MapInfo rows.
