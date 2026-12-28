# R188607 Lobby Event Control Separation — 2025 Atelier Type 47

- Date: 2026-12-21
- Target: R188607 Client SHA-256 `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`
- Server repository/branch: `Vaelith7K/Talesrunner-Thailand-Server-Emulator-2026-R187237:work/r187237-room-inner-opcode-compat`

## Correction: GoToPark is not the Event Channel button

The previous report `R188607_Atelier_Type47_GoToPark_Server_Route_Audit.md` incorrectly treated `GoToPark_169` as the 2025 Atelier Event Channel entry. That attribution is withdrawn and the report has been removed from the active documentation.

`GoToPark_169` is a separate Lobby control. Its position/resource adjacency to 2025 Atelier artwork is not proof that it opens the Event Channel. The Park-specific raw opcodes 296 (`PARK_ROOM_LIST_REQ`) and 545 (`MAKE_PARK_ROOM_REQ`) belong to the Park control path and must not be used as the Type 47 Event Channel bootstrap or Join contract.

## Controls and paths that must remain separate

| Control / route | What is established | What is not established |
|---|---|---|
| `EventChannelBtn` | The native `CTRLobbyUI::onButtonClick` exact-name branch activates/shows the dedicated `LobbyChannelDlgEvent.gui` child; latest Research also contains two active `2025Atelier` ImageButton descriptors and catalogue row `2025Atelier,45,47`; Client factory support for TypeID47 → `CTRWinterChannel2025Dlg` is independently proven | The visible ImageButton → native callback registration, which duplicate descriptor is active/hit-tested, exact descriptor-to-TypeID47 binding, selector row population/selected-row callback, and row → TypeID47 context dispatch are not proven; no live click-to-page path is claimed |
| `GoToPark_169` | Separate Lobby control; has its own `GoToPark` command-prefix route | Not the Event Channel button; do not associate its Park packet path with Type 47 |
| `LobbyBtn` | Separate generic command can conditionally reach `CTRNetPlayManager::openEventChannel` | No proven edge from `EventChannelBtn` to this command |
| `Popup_PierootPartyBtn` | Legacy JSON-driven story/navigation popup route | Not evidence of the 2025 Atelier event entry |
| EventChannelRenewal seven requests | Raw request/ACK pairs exist in the R188607 opcode list and a capture-only Server route exists | Not proven to be Type 47 bootstrap or the EventChannelBtn click sequence |

## R188607 2025 Atelier facts retained

- `script/eventchannellistinfo.txt` contains `2025Atelier,45,47`: catalogue order/index 45 and Event Channel type 47.
- `script/eventchannel/eventchannelppver2data.data` has `ActiveIndex=3`; entry 3 selects the 2025 Atelier GUI prefix, `HarvestType=386`, `PuzzleKind=37`, `PGNum=87`.
- `script/eventchannel/dailymission/eventchanneldailymission.data` has the 2025 Atelier daily-mission GUI entry, `MissionType=67`, `HarvestType=386`, `PuzzleKind=33`, `PGNum=82`.
- `gui3/2025_atelier/lobby/2025_atelier_lobby.gui` contains local feature controls Mission, Collection, SeasonPass, Exchange, Auction, ArtDrawing and Lottery.
- The Lobby GUI contains separate `EventChannelBtn` and `GoToPark_169` controls. Do not collapse them into one action based on nearby serialized resource bytes.

## Native branch boundary

The native `CTRLobbyUI::onButtonClick` exact-name branch for `EventChannelBtn` (`0x141242FC8`) invokes the child manager at `CTRLobbyUI+0x2C70` with mode 2. The manager loads `gui\\lobby\\LobbyChannelDlgEvent.gui` through `0x141061BC0` and calls the loaded root's vtable slot `+0x8` with `true`. This proves the native handler branch activates/shows the dedicated Lobby Channel dialog; it does **not** prove that either visible Lobby ImageButton is registered to this callback.

Immediately after child activation, the branch calls custom-control loader `0x1410620D0` on child context `CTRLobbyUI+0x2C80`. The loader walks 0x28-byte descriptors, reads TypeID from each record's first DWORD, resolves its GUI control from the descriptor data beginning at `+0x08`, and sends the TypeID to factory `0x141059330`. The factory's embedded table maps TypeID47 to `0x14105ACA0` → `CTRWinterChannel2025Dlg` constructor `0x14016BB50`; RTTI confirms the class derives from `CTREventChannelDlg`.

The Type47 class also has a vtable `+0x90` method (`0x14016E8F0`) that reads the active Lobby Channel child context and dispatches TypeID47 through `0x141059540`. The TypeID47 branch `0x141059CD0` resolves its registered object/control, writes Lobby state `+0xF40=9`, and stores TypeID/object at context `+0x20/+0x28`. This establishes the descriptor-loader/factory/Type47-context architecture. It does **not** establish that the missing `LobbyChannelDlgEvent.gui` actually declares a TypeID47 descriptor, that a visible selector row is bound to it, or that a row click invokes vtable `+0x90`.

The Research `main` tree was re-read recursively and is complete (5,560 entries, not truncated); it contains `gui/lobby/lobby.gui` but no `gui/lobby/LobbyChannelDlgEvent.gui`. Its actual descriptor rows and control names therefore cannot be checked against this snapshot. The native EventChannelBtn dialog activation, TypeID47 factory capability, catalogue row `2025Atelier,45,47`, and the still-unproven visible click/row handoff must remain separate evidence edges. The generic `LobbyBtn` path and `GoToPark_169` remain distinct.

## Type 47 page activation gate and Server context field (2026-12-21)
- Activation-time network requests, confirmed from the exact activation body: `0x14016CCC0` → builder `0x1407592B0` at callsite `0x14016D06F` with `edx=0x17` (theme23), `r8d=0` → raw ItemCollection 2169 / nested command2 / theme23 / flag0; then builder `0x140759B70` at callsite `0x14016D07C` → raw TR Auction 2170 / nested command4 (GetAuctionInfo) / no arguments. If the optional preceding child lookup returns null, control branches directly to `0x14016D05F`, the ItemCollection builder callsite, and continues to the Auction builder. Thus both requests are emitted by Type47 activation once its gate passes; they are not inferred from AuctionBtn or ArtDrawingBtn clicks.

- `CTRWinterChannel2025Dlg` constructor loads `gui3/2025_Atelier/Lobby/2025_Atelier_Lobby.gui` and stores the gate bounds `147` and `150` at object `+0x1EC`. It also stores Atelier `HarvestType=386`.
- Its activation vtable slot +8 is Client VA `0x14016CCC0`. The actual PartyType comparator is `0x140D3F510`, which resolves `CNetClientManager`, reads `+0x9788`, and compares it against dialog bounds at `+0x1EC/+0x1EE`. Constructor `0x14016BDB6` stores packed DWORD `0x00960093`, yielding lower=147 and upper=150; only 148/149 pass. The caller then invokes a separate vtable `+0x18` check (`0x14016CCEA`) whose inspected target is `0x140D3FFF0`; that function checks a separate flag and is not the PartyType comparator.
- The R188607 resource `script/eventchannel/eventchannelgameroomui.data` entry 8 is the 2025 Atelier room UI and has `TeamIndex1=148`. This is a Client resource value inside the accepted gate range, not proof of a user's live PartyType.
- In Client LOGIN_OK parser `0x1407902C0`, a UInt16 is read into `CNetClientManager+0x9788` at `0x140790660`. Current Server `LoginUserInfo` supplies zero at this slot: after the variable-length CoupleInfo.MateName field, the read consumes the last byte of an Int32 zero and the following Byte zero. The next eight-byte guard remains two Int32 zeros. LOGIN_OK does not carry `Account.PartyType` here.
- PartyUserInfo parser `0x14079CC00` and PartyJoin ACK parser `0x14079D460` both write successful PartyType/SubPartyType values into `+0x9788/+0x978A`. `usp_login.partyType` initializes Account.PartyType; a positive latest persisted `fdPartyType` can override it. R188607-only diagnostics log the effective source and each confirmed PartyUserInfo/PartyJoin send path so the last queued writer can be correlated with raw2170 command4 in a live session.
- **Withdrawn Server patch:** a proposed edit placed `148` in a later LOGIN_OK reserve field, not the Client-read `+0x9788` field. That edit has been fully reverted from `LoginUserInfo`, `LoginTrafficManager` and `CompetitionEventHandle`; the original LOGIN_OK packet layout and PartyUserInfo login replay are restored. Do not rely on that reverted change as a fix.
- The `CTRWinterChannel2025Dlg` activation method at `0x14016CCC0` does local GUI setup and schedule gating, then submits two **activation-time data requests**. After the gate passes it calls `0x1407592B0` with `edx=0x17` and `r8d=0`, which serializes raw 2169 / ItemCollection inner 2 / theme 23 / flag 0; it then calls `0x140759B70`, which serializes raw 2170 / TR Auction nested command 4 (GetAuctionInfo), no arguments. These are emitted by the Type47 activation method itself, not inferred from a similarly named button.
- **Collection request path is already served by Server source:** R188607 raw 2169 → logical 2177 (`ItemCollection_PROTOCOL`) → `LobbyHandle.Handle_ItemCollectionProtocol`; `inner=2/theme=23` reaches the existing theme-value ACK path and `PackedItemCollectionValueAck` serializes nested inner 5. This is the Atelier My Atelier Collection group (Group 23) already present in the R188607 resource set. No duplicate handler was added.
- **Auction collision fixed with a guarded capture route:** Client raw 2170 is TR Auction, but the legacy Server logical opcode 2170 is Thank Offering and is reached legitimately via R188607 raw 2162 → logical 2170. Do not alter the shared map or steal raw 2162. New `TRAuctionR188607Handle` intercepts only raw 2170 for ProfileId R188607 before the common logical switch, logs nested command/arguments and emits no ACK while the Auction DB/response semantics remain incomplete. Its request/ACK command pairs are documented in `R188607_EventChannelRenewal_Bootstrap_Trace.md` §§11–14. The Type47 `AuctionResultBtn` branch independently proves nested request command 6 (`AttendanceResult`, expected ACK command 7, no args) is submitted with outer raw 2170. The server project explicitly includes the new file; a static acceptance test was added but not executed.
- **Mission and Lottery buttons share a proven Client request path:** `CTRWinterChannel2025Dlg` child-command dispatcher at `0x14016F630` recognizes `MissionBtn`, creates/reuses the dialog object at `+0x248` (`0x14020FD30`), then opens/initializes it through `0x14020FF90`. That initializer calls builder `0x140756F00`, which serializes raw outer opcode 2184 (`eServer_PointGathering_PROTOCOL`), nested command 0, one Int32 argument with observed value 0, and submits through `0x1406E8F90`. The same dispatcher recognizes `LotteryBtn`, creates/reuses its dialog object, and the Lottery initializer's callsite at `0x14022523E` invokes the same builder with command 0 and argument 0.
- The Client inbound dispatcher routes outer raw 2184 to nested parser `0x1407B5F30`; response command 1 reaches parser `0x1407B6290`. That parser consumes a 32-bit status, a 32-bit control/header field, a 32-bit row count, then each row as five Int32 values, one UInt16, one nested structured record, two bytes and a trailing Int32. It builds 0x58-byte records in an ordered map rooted at Client manager `+0x9980`, keyed by the first Int32, then calls a Client event callback at vtable slot `+0x3090`. The exact semantic names for those fields are not yet assigned; do not substitute the separate `POINT_GATHERING_MY_INFO` outer request/ACK (1425/1684) or competition-event team-point request (1826/1632).
- **PointGathering capture route added:** new `PointGatheringR188607Handle` intercepts raw 2184 only for R188607 before ordinary dispatch; it records the nested command, argument-byte count, first Int32 argument, and packet hex, and sends no ACK. Statically traced Client request builders also exist for nested commands 2 (two Int32 args), 5 (two), 7 (one), and 9 (two). Their business meanings/response contracts are not assigned by numeric coincidence. The file is included in `AgentServer.csproj`; a static acceptance test was added but not executed.
- R188607 PPv2 selection points to `PGNum=87`. `script/content/pointgathering/essenpointgathering.txt` row 87 is titled “아틀리에 이벤트 뽑기판” (Atelier Event Lottery Board), but its `fdUsing` value is false and its configured period ended `2026-02-11 06:00:00`. Step reward data for PGNum 87 contains points 50–600 linked to reward groups 12345–12355. This is Client resource data, not proof that the current R188607 DB contains matching rows or that the expired event should be force-enabled.
- The server does not yet have a source-grounded response/data model for raw 2184. The capture route prevents it from falling into a guessed/default response; no PointGathering progress, reward, or database mutation is implemented.

## Next bounded investigation

1. Obtain the installed-client/package copy of `gui/lobby/LobbyChannelDlgEvent.gui` (absent from the Research snapshot) and inspect its actual 0x28-byte descriptor rows, control names and whether TypeID47 is present. Trace the visible ImageButton's event-registration edge and the exact selector-row callback that invokes Type47 vtable `+0x90`; do not infer these from factory support alone.
2. Correlate, on one live connection/session, effective `Account.PartyType` provenance (`usp_login.partyType` baseline and any positive latest persisted `fdPartyType` override), successful PartyUserInfo/PartyJoin field writers, Client `loadGUI` diagnostics and raw2170 nested command4. Keep LOGIN_OK unchanged; the current Server flow does not source the effective 148/149 value from a LOGIN_OK reserve field.
3. Resolve the R188607 PointGathering raw-2184 response data source/schema and expiry behavior. Do not fabricate PGNum 87 rows/rewards or force-enable its expired Client resource.
3. Complete the TR Auction raw-2170 parser/ACK and authoritative data contract; preserve raw 2162 → logical 2170 Thank Offering.
4. Resolve My Atelier individual-reward DB source/transaction and construct exact inner7 EVENT_REWARD_ACK; do not let inner6 use the generic theme-value ACK5 fallback. Continue tracing SeasonPass indirect virtual callbacks, Exchange, CollectionBtn timing, and ArtDrawing Category/Bundle/Action.
5. Reuse existing Server handlers only where raw opcode, body layout, Client receive parser, response serializer and DB/state source are all matched.
6. Build and live-test Lobby → Event Channel → 2025 Atelier after the login gate and feature contracts are grounded.

## Verification boundary

- Type 47 catalogue registration and Atelier resource selectors: static Client resource evidence.
- Distinction between `GoToPark_169` and `EventChannelBtn`: corrected based on the Lobby control inventory and user's explicit correction.
- `EventChannelBtn` native name-match branch: static Client binary evidence.
- Native `CTRLobbyUI::onButtonClick` EventChannelBtn branch → mode-2 `LobbyChannelDlgEvent.gui` child activation/show: **confirmed by static Client code path** (not a visible-click test).
- TypeID47 factory → `CTRWinterChannel2025Dlg` construction and Type47 vtable/context-dispatch capability: **confirmed statically as an independent Client architecture path**.
- Selector GUI descriptor and two active `2025Atelier` ImageButton records in Research are now confirmed; catalogue row `2025Atelier,45,47` is confirmed. Visible ImageButton → native callback registration; which duplicate is active/hit-tested; descriptor-to-TypeID47 binding; row population/selected-row callback; and connected selected-row → Type47 activation remain **not proven**.
- Type47 activation gate: `147 < CNetClientManager+0x9788 < 150`; resource TeamIndex1=148; login parser writes the field at body 169–170.
- **No valid Server LOGIN_OK TeamIndex patch remains.** The attempted reserve-field write and warning were reverted after byte-offset review; no LOGIN_OK or PartyUserInfo behavior change remains.
- Type47 page activation automatic sends are source-traced: raw 2169 ItemCollection (inner 2, Group 23) and raw 2170 TR Auction (command 4).
- MissionBtn outbound request is source-traced: raw 2184 PointGathering protocol, command 0, argument 0. Client nested ACK command 1 parser/read shape is partially decoded; semantic row field names and Server DB source remain unresolved.
- R188607 raw 2170 TR Auction and raw 2184 PointGathering capture adapters are committed, profile-guarded, compile-included and intentionally send no ACK. Static acceptance scripts were added but not executed.
- **No Release build, DB runtime, or Live Client test is claimed.**

## Further Type47 child-control routes (2026-12-21)

| Atelier control | Client-side evidence | Request/Server status |
|---|---|---|
| `MissionBtn` | Opens mission dialog at object +0x248; initializer calls PointGathering request builder | Raw 2184, nested command 0, Int32 argument 0. Server has the R188607 capture-only route; no ACK/data model yet |
| `LotteryBtn` | Opens lottery dialog at object +0x250; initializer calls the same PointGathering builder | Same raw 2184 / command 0 / argument 0. It is a separate user-control path to the same query, not evidence that the lottery uses a different opcode |
| `ArtDrawingBtn` | Creates `CTRWinter2025CombinationShop`; resource `atelier_combinationshop.data` sets `COLLECTION_TYPE=1`, satisfying its +0x260 gate. Method `0x140166860` calls builder `0x1407592B0` with arg23/flag0 | The Client writes outer opcode 2169 directly into the packet buffer; send queue preserves it. R188607 receives raw2169 → logical2177 `ItemCollection_PROTOCOL`; nested inner2 / theme23 / flag0 | Existing `LobbyHandle.Handle_ItemCollectionProtocol` reads inner2 + theme23, leaves only the unused one-byte flag, then returns the existing theme-value ACK. This route is already handled; no ArtDrawing-specific handler is needed |
| `AuctionBtn` | Actual command string `AuctionBtn` is compared at `0x140FC41DC` inside dispatcher `0x140FC3BF0..0x140FC5EDD`; it checks `AuctionIsUse` (default `false`) via `0x140C8A500` and creates/reuses the local Auction controller via `0x140C89460` | This click branch contains local controller/UI setup, not a direct TR Auction request builder. Type47 activation already sent GetAuctionInfo (raw2170/cmd4). Later Bidding/Ready/Confirm sub-actions remain separate |
| `AuctionAdmitBtn` → popup `buyBtn` | Opens `2025_Atelier_AuctionReadyPopup.gui` and registers child `buyBtn` callback `0x140170D20` through UI helper `0x140181800` | Clicking popup `buyBtn` sends TR Auction raw2170 / nested command10 (`AuctionRegist`) / no arguments; expected nested ACK command11. `AuctionAdmitBtn` itself is the local popup-opening action |
| `BiddingBtn` → Bidding subdialog `buyBtn` | BiddingBtn handler `0x140185E70` opens its subdialog and registers child `buyBtn` to callback `0x140189D10` at `0x1401863B9` via `0x140181800` | Clicking this separate `buyBtn` calls `request_AuctionJoin` builder `0x140759C90`: raw2170 / nested command12 / two Int32 args from callback context +0xE0 and +0xEC. Expected nested ACK command13 | Captured by `TRAuctionR188607Handle`; argument semantics and DB/response contract pending |
| `AuctionResultBtn` | Its branch at `0x14016FFAA` writes outer 2170 and nested command 6 before the common send routine | TR Auction AttendanceResult request, no arguments; expected nested ACK command 7. Captured by `TRAuctionR188607Handle` with no speculative ACK |
| `SeasonPassBtn` | Dispatcher `0x14016F630` matches the child at `0x14016F8FD`, obtains the V2 dialog interface, and invokes its `+0x8` method (`0x1401E4A40`) | V2 dialog initialization reaches `0x1401E55CE` → sender `0x14075A410`, which submits empty-body raw1199 New Season Pass UserInfo. Existing Server maps 1199→1805 and serves `Handle_NewSeasonPassUserInfo`; logical ACK1723 maps to raw1330. See `R188607_NewSeasonPass_Client_DataAndProtocol.md` §11 |
| `ExchangeBtn` | Resolves generic controller key `0x4E2A` then invokes an indirect method | No packet builder identified at this callback; do not conflate with raw2168 Stock Exchange or raw2170 TR Auction |
| `CollectionBtn` | Opens a distinct Collection controller; local setup can invoke the Group23 collection query wrapper | Group23 query is ItemCollection raw2169 / inner2 / theme23 / flag0 and uses the existing theme-value ACK path; exact button-to-vtable timing remains to be closed |
| `MyAtelierBtn` | Constructs and initializes the My Atelier controller; resource loads CollectionGroup23, CollectionType187 and GetRewardIndividual=true | Vtable +0xB0 query wrapper uses Group23/inner2. Reward `GetBtn` is separately confirmed below as ItemCollection raw2169 / inner6 / two Int32 args / flag1; response expects inner7 EVENT_REWARD_ACK |

`AuctionResultBtn` is not `AuctionAdmitBtn`; the two child controls named `buyBtn` are also distinct: ReadyPopup `buyBtn` → AuctionRegist cmd10, while Bidding subdialog `buyBtn` → AuctionJoin cmd12 with two Int32 arguments (`+0xE0`, `+0xEC`, semantics unknown). Root `AuctionBtn` is a third, distinct control. Do not infer a shared action because these controls live in adjacent UI code or use related Auction GUI resources.


### AuctionReadyPopup buyBtn request path (2026-12-21)
- The Type47 child-command dispatcher function `0x14016F6C0` compares `AuctionAdmitBtn` at `0x14016FDDD`. It creates/opens the AuctionReadyPopup through local UI helpers and then creates a callback descriptor with function pointer `0x140170D20`, registering it under child name `buyBtn` by calling `0x140181800` on dialog owner +0x290.
- Callback `0x140170D20` calls the Client network manager, initializes outer opcode `0x087A` (= raw2170 TR Auction), writes nested command10 and submits through `0x1406E8F90`. It writes no arguments. Per the independently traced TR Auction nested request/ACK table, command10 is AuctionRegist and its expected nested ACK is11.
- Thus `AuctionAdmitBtn` itself opens the Ready popup; clicking its child `buyBtn` sends the AuctionRegist request. Do not say AuctionAdmitBtn directly emits the packet, and do not conflate it with AuctionBtn (local AuctionIsUse gate) or AuctionResultBtn (cmd6 AttendanceResult).
- The R188607 raw2170 capture adapter already captures command10 and records expected ACK command11; it still sends no ACK pending authoritative DB/response semantics. Static Client binary evidence only; no live test.

### Bidding subdialog buyBtn request path (2026-12-21)
- `BiddingBtn` handler `0x140185E70` registers a second child control named `buyBtn` on its subdialog owner +0x2B0 at callsite `0x1401863B9`; callback descriptor points to `0x140189D10`. The string is a separate `buyBtn` registration from the ReadyPopup callback `0x140170D20`.
- Callback `0x140189D10` conditionally updates its context fields and, when the local state/threshold checks pass, calls the verified `CNetClientManager::request_AuctionJoin` builder `0x140759C90` at callsite `0x14018A24E`. It passes `edx=[context+0xE0]` and `r8d=[context+0xEC]` as the builder's two Int32 arguments.
- The builder serializes outer raw2170 / nested command12 / two Int32 arguments (12 bytes total including the outer/nested header). The two argument semantics are not resolved; keep them as opaque values from +0xE0/+0xEC until further field tracing.
- Client expects nested ACK command13; parser branch `0x1407BD33C` reads one Int32 result/status, with nonzero→generic error callback +0x3338 and zero→Join success callback +0x33A0. Do not assign result-code names without evidence.
- This Bidding `buyBtn` path is separate from AuctionAdmitBtn ReadyPopup `buyBtn` (raw2170/cmd10 AuctionRegist), Type47 activation command4 GetAuctionInfo and AuctionResultBtn command6 AttendanceResult. Raw2170 capture adapter already captures command12 with expected ACK13; it sends no ACK pending authoritative DB/response semantics.


## Corrected verification boundary

- The Type47 top-level activation method `0x14016CCC0` sends an automatic two-request burst after its gate passes: raw2169 / ItemCollection inner2 theme23 flag0, then raw2170 / TR Auction command4 GetAuctionInfo. The null-child branch also reaches these builders, so these sends are not contingent on later clicking AuctionBtn or ArtDrawingBtn.
- Proven feature action requests so far are `MissionBtn`/`LotteryBtn` → PointGathering raw2184/cmd0/arg0; AuctionResultBtn → TR Auction raw2170/cmd6; ReadyPopup buyBtn → TR Auction cmd10/no args; Bidding subdialog buyBtn → TR Auction cmd12/two Int32 args; ArtDrawingBtn's controller conditionally issues ItemCollection raw2169/logical2177 inner2/theme23/flag0.
- The 2169/theme23 body is compatible with the existing Server ItemCollection route and nested inner5 response serializer. The exact root UI click/automatic callback provenance for every 2169 occurrence remains separate from that compatibility fact.
- Root `AuctionBtn` is locally gated; AuctionAdmitBtn → ReadyPopup buyBtn → TR Auction cmd10 and BiddingBtn subdialog buyBtn → TR Auction cmd12 are both proven. `CloseBtn`/other popup follow-ons, SeasonPassBtn virtual targets, ExchangeBtn controller target, CollectionBtn click-to-vtable timing and ArtDrawing Category/Bundle/Action remain under callback-level tracing. My Atelier GetBtn raw2169/inner6 is source-traced and capture-guarded; remaining work is reward data/transaction/ACK7.
- No Release build, DB/runtime test or Live Client test has been performed.

### AuctionBtn click-path follow-through (2026-12-21)
- Correct string identity: the native AuctionBtn command string is at VA `0x141EC2D98`; the previous alleged string at `0x141CD9D28` is `AuctionBtnDis`. The Lobby/Atelier setup site `0x14016DF18` copies `AuctionBtnDis`, so it must not be cited as the AuctionBtn command binding.
- Actual click dispatcher: function `0x140FC3BF0..0x140FC5EDD` compares command length 10 and then compares the input against `AuctionBtn` at `0x140FC41DC` using helper `0x141BD2FE8`.
- The branch calls `0x140C8A490` then `0x140C8A500`. The latter prepares a local setting lookup for key `AuctionIsUse` (12-byte key) with default string `false` (5 bytes); only its enabled path initializes/reuses a 0x288-byte Auction UI controller under the Client manager's registry and calls `0x140C89460` to initialize it. Disabled/default-false path returns without opening the controller.
- The traced AuctionBtn command branch is local UI/controller setup. It has no direct TR Auction builder/network submission call; Type47 activation already sent raw2170 command4 GetAuctionInfo at `0x14016D07C`. Do not add a duplicate GetAuctionInfo send to AuctionBtn.
- BiddingBtn parent handler now has a proven child `buyBtn` request: callback `0x140189D10` → AuctionJoin cmd12 with two opaque Int32 args. Other Bidding/ReadyPopup and CloseBtn follow-on actions remain separate and need tracing.


## ArtDrawing button → ItemCollection Group 23 request (2026-12-21 correction)

- R188607 resource `script/eventchannel/winter2025/atelier_combinationshop.data` selects `APPLY_GUI_TYPE=1`, GUI type 1 and `COLLECTION_TYPE=1`. Its comment identifies this as the Atelier_CombinationShop ArtDrawing type, satisfying the controller's `+0x260==1` gate.
- `ArtDrawingBtn` creates `CTRWinter2025CombinationShop` and calls `0x140166860`. When the resource gate passes, the call at `0x140166968` invokes `0x1407592B0` with `edx=23`, `r8d=0`.
- The builder calls `0x1406bb240` with opcode `2169`. That helper writes the passed UInt16 directly to packet-buffer data at `[buffer + offset + 8]`. The common send path `0x1406e8f90` then forwards the completed buffer into queue helper `0x1407dd820`; the inspected queue helper copies the packet bytes unchanged into its outbound queue. No rewrite from 2169 to 2161 was found in this path. This is the ArtDrawing wire raw opcode 2169, not logical 2169.
- The R188607 Server RX table maps raw2169 to logical2177 `eServer_ItemCollection_PROTOCOL`. Keep the separate mapping raw2161 → logical2169 `eServer_TALES_MARBLE_PROTOCOL` out of this ArtDrawing route; that numeric entry belongs to a different wire value.
- Packet body after the outer opcode is nested inner=2 (Int32), theme=23 (Int32), flag=0 (byte). Server `ClientConnection` maps raw2169 to logical2177 and reaches `LobbyHandle.Handle_ItemCollectionProtocol`. It reads inner=2 and theme=23; the single remaining byte is not consumed by this handler. Since `theme>0` and `inner!=3`, the handler calls `CountOwnedCollectionTheme(userNum,23)` and sends `PackedItemCollectionValueAck`.
- The same `0x1407592b0` builder is also called by Type47 activation at `0x14016d06f` with the same theme23/flag0 arguments. Thus the activation-time Group23 request and the later conditional ArtDrawing click request are separate call paths that both use ItemCollection raw2169 / theme23, not TalesMarble.
- The earlier interpretation of this builder as logical2169/TalesMarble raw2161 is withdrawn. The mismatch analysis against legacy `DiceBoardHandle.Handle_DiceBoard_FillGauge` and `DiceBoard_FillGauge_ACK` does not apply to the ArtDrawing packet and must not be used to add a separate TalesMarble handler.
- No new Server handler, ACK serializer, opcode mapping or DB change is needed for this confirmed ArtDrawing request. Its response is already routed through the existing ItemCollection theme-value path. Verify the existing ACK against the live Client when a build/live test is next performed.

### My Atelier individual reward request guard (2026-12-21)

- Main page config `atelier_myateliercollectiondata.data`: `CollectionGroup=23`, `CollectionType=187`, `GetRewardIndividual=true`; GUI has child reward dialog `GetBtn` controls.
- My Atelier main dispatcher `0x1401FEA60` handles `GetBtn` only when `[object+0x2718]==0`. It passes opaque row DWORD `[object+0x2748]` as argument0, arg1=0 and flag=1 to builder `0x140759480`. The row DWORD is written from selected record `[row+0x80]` into +0x2748 by `0x1401FF56E`; do not assume it is an ItemNum or reward ID without further proof.
- Builder `0x140759480` writes outer raw2169, nested ItemCollection command6, two Int32 args and one byte flag. Request body shape excluding outer opcode and trailing sequence is 13 bytes.
- Client response command7 parser `0x1407BCAE0` reads status Int32; on success it reads a count Int32 and repeated `(Int32,Int32)` pairs, forwarding one row via callback slot +0x3310 or multiple rows via +0x3318. The parser is identified as `EVENT_REWARD_ACK`; keep it distinct from the similarly named `EAT_MAP_ITEM_ACK` string elsewhere in the binary.
- Existing Server `LobbyHandle.Handle_ItemCollectionProtocol` would otherwise treat inner6 as a nonzero theme and emit generic ACK5. A ProfileId=R188607 capture guard now intercepts only raw2169/inner6 before the shared switch, records argument/flag/body shape and deliberately emits no ACK until the individual-reward DB transaction and ACK payload are proven. Added to `AgentServer.csproj` plus static acceptance script; the test script was not executed and no build/live test is claimed.
- Group read/query is a separate request: MyAtelier vtable wrapper `0x1401FEA30` calls shared ItemCollection builder with configured Group23 (inner2/theme23). The reward GetBtn inner6 claim must not be mixed with this theme-value read.

## 2026-12-22 follow-up — Server PartyUserInfo can overwrite the Type47 gate field

A source-level trace now connects the Server's persisted Competition Event party state to a second Client writer of the Type47 gate field:

1. LoginTrafficManager.LoginProcess calls CompetitionEventHandle.LoadPartyOntoAccount(currentAccount) before sending LoginUserInfo.
2. LoadPartyOntoAccount calls TryLoadExistingParty, which reads fdPartyType and fdSubPartyType from UserCompetitionEventPartyInfo for the account.
3. After LoginUserInfo, LoginTrafficManager calls SendAlreadyJoinedAtLogin.
4. SendAlreadyJoinedAtLogin sends CompetitionEvent_PartyUserInfo(account.PartyType, sub, ...); that serializer writes PartyType as the first Int16 after the status field.
5. The previously traced Client PartyUserInfo receive parser writes PartyType into CNetClientManager+0x9788, the same field checked by Type47 activation. PartyJoin also has a Client receive path that writes its PartyType there.

The login PartyType chain has two sources: `usp_login.partyType` initializes Account.PartyType, then a positive latest `UserCompetitionEventPartyInfo.fdPartyType` overrides it. The current LOGIN_OK field read into `+0x9788` is zero; a successful PartyUserInfo ACK can then write the effective Account.PartyType. A successful PartyJoin ACK can also write PartyType, followed by a separate PartyUserInfo ACK. Therefore the value at EventChannelBtn click depends on the last successful packet writer, not only on the persisted party row.

The R188607-only diagnostics record initial loginPartyType, persisted lookup status/row, persisted value/application, final effective PartyType, and the send source for each PartyUserInfo / successful PartyJoin ACK path. Use these records with the same-session raw2170 command4 capture. No PartyType is forced and no DB row or packet value is changed by the tracing. No build or live Client verification is claimed.

### My Atelier EVENT_REWARD_ACK inner7 — parser-to-callback follow-up (2026-12-22)

A direct disassembly of the R188607 Client parser at `0x1407BCAE0` extends the previously recorded inner6 → inner7 path. The exact parser read sequence is:

1. Read `status` as Int32. A nonzero status routes to shared error callback slot `+0x32E8` with the `EVENT_REWARD_ACK` error string at `0x141D80BF8`.
2. On status zero, read `count` as Int32.
3. Read `count` records, each exactly two Int32 values (8 bytes per record).
4. Materialize an internal 0x28-byte linked-list node for each pair; the Client copies the first value to node offset `+0x1C` and the second to `+0x20`.
5. If the resulting collection contains exactly one pair, dispatch callback slot `+0x3310` with status and the two values in registers. If the collection contains zero or multiple pairs, dispatch callback slot `+0x3318` with status and the collection pointer.

The vtable address point used for the corresponding `CTRNetEventHandler` callback interface is `0x141F51F08`; the entries at `+0x3310` and `+0x3318` resolve to forwarding routines `0x14163CCA0` and `0x14163CD00` respectively. Both paths ultimately iterate/forward the pair data into the Client's internal keyed manager helper at `0x140120790`. That helper updates local keyed state and invokes a further virtual callback on its associated object. The final UI object's business meaning is not established by this pass.

**What this now proves:** inner7 is not just a status/count header; on success it carries a list of `(Int32, Int32)` pairs, and the Client has a distinct callback path depending on whether the result contains exactly one pair or a collection. Zero-pair success is structurally allowed by the parser and follows the collection-pointer callback branch.

**What remains unknown:** semantic names/units of both pair values, which DB reward rows produce them, selected-row argument `+0x2748` meaning, error/result enum, whether one pair versus many changes UI/claim semantics, and the atomic persistence/duplicate-claim contract. The pairs must not yet be interpreted as `(itemNum, count)`, `(rewardID, quantity)`, or any other business tuple without a data-source crosswalk.

The server-side `ItemCollectionR188607Handle` remains capture-only for raw2169/inner6. It still sends no ACK and performs no DB mutation. A future Serializer can reproduce the proven `status:Int32 + count:Int32 + count×(Int32,Int32)` shape, but the Server must first establish which truthful rows to return and how the reward claim transaction is committed.


## 2026-12-22 — Type47 root-control expansion and OneDayMission ACK opcode correction

- Root GUI resource `gui3/2025_atelier/lobby/2025_atelier_lobby.gui` (Research blob `5282d6ebec169a4de6b76452642d3c81837b2216`) contains MissionBtn, CollectionBtn, PawnShopBtn, SeasonPassBtn, ExchangeBtn, AuctionAdmitBtn, AuctionResultBtn and ArtDrawingBtn. The Lottery label is `//LotteryBtn`; the Client command branch exists, but visible/active status in this root resource is not established.
- MissionBtn opens controller +0x248 via ctor `0x14020FD30` and initializer `0x14020FF90`; the initializer sends raw2184 / command0 / Int32 0 at `0x14021085D`. Resource `2025_atelier_mission.gui` has MissionDlg01–10, RewardDlg1–4, GetBtn and AllGetBtn. Their individual click callbacks remain to be traced, so the initialization request is not a complete Mission feature implementation.
- CollectionBtn's root branch at `0x14016F991` opens through `0x140202880` using global context `0x142A92BD8`; its Collection GUI has BundleBtn and CategoryBtn. Do not assume its invocation performs the My Atelier Group23 query until the vtable caller is proven.
- ExchangeBtn root branch at `0x1401700A4` resolves generic UI manager key `0x4E2A`, then invokes the returned object's vtable +8 with global context `0x142A92BD8`. It has no direct packet sender at this edge. The Exchange GUI resource contains SellBtn, SalesTableBtn, SearchBtn and RefreshBtn, but no exact root-to-GUI binding or packet contract has yet been established.
- PawnShopBtn uses generic controller key 22 and mode argument 2; it is not the ExchangeBtn/key `0x4E2A` route.
- **Opcode correction:** Server profile mapping is raw1123→logical205 for `ONEDAY_MISSION_GET_EVENT_MISSION_STATUS_REQ`, logical1395→raw756 for its ACK, and logical1400→raw1625 for its FAILED ACK. The existing `OnedayMission_EventStatusAck` therefore travels as raw756 under R188607 TX translation. The earlier source comment “Wire 1985” was wrong; raw1985 belongs to Shop Display Date List ACK (logical1969).
- Existing status ACK application body remains Int32 group + 23 zero bytes, totaling 27 bytes. The Client parser/body contract is not established; this correction changes documentation/guardrails only and does not reinterpret the padded tail.
- Keep this OneDayMission status exchange separate from Type47 MissionBtn raw2184 command0, and keep Lobby Quest user-info/event-notify routes separate (raw1185/1412/1565). No evidence yet ties those protocol families to one panel or shared source.


## Configurable gate parameter record

See [R188607_Type47_Gate_Configurable_Parameters.md](R188607_Type47_Gate_Configurable_Parameters.md) for the exact Client gate bounds, Atelier TeamIndex1, persisted PartyType query, login packet ordering, field provenance, and unresolved live values. No LOGIN_OK value or PartyType default is changed.


## 2026-12-22 — Gate-to-bootstrap diagnostic separation

The source trace now provides a practical separation between a gate/entry failure and a post-activation data failure:

| Evidence after a deliberate EventChannelBtn click | What it establishes | What it does not establish |
|---|---|---|
| No raw2170 command4 capture | The known Type47 activation request stage was not observed at AgentServer | Does not by itself distinguish failed gate, failed native click/selection, connection state, or packet delivery loss |
| Raw2170 command4 captured | Type47 activation passed its local gate and reached the GetAuctionInfo send stage | Does not prove the Auction ACK or other page data is correct |
| Raw2169 inner2/theme23 response path | Existing ItemCollection Group23 read was routed to its established theme-value ACK | Does not prove the TR Auction panel is initialized |
| Raw2184 command0 captured after clicking MissionBtn | Child Mission/Lottery PointGathering initialization was requested | Not evidence for parent Event Channel page bootstrap |

The positive-party login path submits LOGIN_OK then PartyUserInfo to the same TCP connection actor in that order; the Client-side PartyUserInfo parser writes PartyType to the Type47 gate field. This is stronger than call-order inspection, but still does not prove when the Client processes the packet relative to a later user click or whether PartyJoin overwrites the field. The exact source and enqueue-order analysis is in R188607_Type47_Gate_Configurable_Parameters.md §9.

This narrows the next test: correlate the PartyType diagnostic with the raw2170 command4 capture from the same login/session. Do not change PartyType, LOGIN_OK, or the seven generic EVENT_CHANNEL opcode routes based on static evidence alone.


## 2026-12-22 — PartyType source-precedence correction

The login-time PartyType value has two ordered sources, not one:

1. usp_login.partyType initializes Account.PartyType in RequestLogin.
2. A positive fdPartyType from the latest UserCompetitionEventPartyInfo row overrides that initial value in LoadPartyOntoAccount.
3. If no row is returned, the lookup errors, or the returned PartyType is non-positive, the original usp_login value remains unchanged.
4. SendAlreadyJoinedAtLogin sends PartyUserInfo when the resulting effective Account.PartyType is positive. It does not require proof that a persisted row was returned.

This supersedes the earlier simplified log-source interpretation in this report: a queued PartyUserInfo value cannot be attributed to UserCompetitionEventPartyInfo without the resolution record. The R188607 diagnostic now logs the initial value, lookup success, row-found state, persisted value/application, final effective value, and send decision. No PartyType value or packet behavior was changed.


## 2026-12-22 — Corrected gate comparator and complete Server writer trace

The PartyType comparator attribution is corrected: `0x140D3F510` reads and compares manager `+0x9788`; `0x140D3FFF0` is the separate virtual `+0x18` flag check called afterwards. The exact Client writer/parser addresses and packed 147/150 bounds are recorded in `R188607_Type47_Gate_Configurable_Parameters.md` §11.

Server now emits an R188607-only `TraceR188607Type47GateWrite` log immediately before all known Competition Event packets that can write the field: login PartyUserInfo, successful PartyJoin ACK, new-join follow-up PartyUserInfo, already-joined PartyUserInfo, and explicit PartyUserInfo response. The login PartyType source diagnostic records the `usp_login` initial value and positive persisted-row override separately. No packet bytes or selection behavior were changed.


## 2026-12-22 — Correct Event Channel type key and second activation guard

Atelier's row in script/eventchannellistinfo.txt is 2025Atelier,45,47: column two is catalogue order 45; column three is Event Channel type 47. Native selector population passes the record's type field to 0x141059540; its type-47 branch is 0x141059CD0 and sets Lobby state 9. Do not treat catalogue order 45 as the native type.

The Type47 activation method 0x14016CCC0 has **two** independent local guards before its raw2169/Group23 and raw2170/GetAuctionInfo requests:
- PartyType at CNetClientManager+0x9788 must be 148 or149 (0x140D3F510).
- The follow-on virtual +0x18 target 0x140D3FFF0 requires a non-null UI-root pointer [dialog+0x30] and bit1 set in its flags at [UIRoot+0x18]. Failure deactivates the dialog and exits before the request pair. Related UI traversal code sets bit1 on child nodes after geometry traversal, but exact pointer ownership is not fully cross-referenced.

Therefore same-connection raw2170 command4 is stronger evidence than “PartyType passed”: it means both local guards passed and Type47 activation reached its request stage. Absence is ambiguous and cannot identify which check failed.

R188607 PartyType writer logs and raw2170/raw2184 packet captures now include ConnectionId and Session so those events can be correlated within one connection. This is diagnostic-only; no values, packet bytes, DB data or ACK behavior changed. See R188607_Type47_Gate_Configurable_Parameters.md §12.


## 2026-12-22 — Root GUI load path and corrected false-guard behavior

The Type47 constructor 0x14016BB50 stores the full path gui3/2025_Atelier/Lobby/2025_Atelier_Lobby.gui in dialog +0x1C8. After the PartyType range passes, 0x140D3F510 calls 0x1413E1CA0 (CTRUserInterface::loadGUI diagnostic string at 0x141F1B0A8) and stores the returned UI-root pointer at [dialog+0x30]. A null return takes the early branch at 0x140D3FC5F; child setup does not occur.

A successful root load sets its rectangle through 0x1400E90F0 -> 0x1416D82D0 and proceeds with optional child lookups (TeamGauge, Sylinder, SelectMode, EventMatchTime, TeamName). The Type47 code guards these optional lookups; missing one is not by itself proven to abort the page. The Research root GUI blob and its two referenced 2024 Nightmare child GUI files exist, but the Research snapshot is not proof of the installed Client's resource state.

**Correction to the earlier false-guard description:** if 0x140D3FFF0 returns false, the activation caller checks a fallback object at [dialog+0x58], nested [fallback+0x10], and that object's bit1. Depending on this fallback state it either invokes virtual +0x10 to deactivate or exits through the epilogue. In both cases it fails to reach 0x14016CD22 and sends neither raw2169 Group23 nor raw2170 command4. The bit at [UIRoot+0x18] remains unnamed; similar bit stores in other UI traversal paths do not prove its exact meaning on this root.

Thus a same-connection raw2170 command4 is evidence that PartyType passed, root loadGUI returned a pointer, and the second root-state predicate passed. Absence remains ambiguous. Full trace and resource cross-check are in R188607_Type47_Gate_Configurable_Parameters.md §13.


## 2026-12-22 — Root-state bit mask cross-check

The Type47 second predicate reads mask 0x2 from [UIRoot+0x18]. Full R188607 .text scan found two direct OR-immediate set sites for the same mask and offset: 0x14081BB70 and 0x14081BE2F, inside functions that iterate UI nodes and compare rectangle coordinates. Their rdi/rbx objects have not been proven to be the root returned by loadGUI.

The rectangle helper 0x1416D82D0 tests mask 0x100, not 0x2, and does not directly set bit 0x2. Thus it is incorrect to infer that calling the root rectangle helper necessarily satisfies Type47's second predicate. The bit stays semantically unnamed; no Server setting or PartyType change is justified. Full evidence is in R188607_Type47_Gate_Configurable_Parameters.md §14.


## 2026-12-22 — UI update caller traced for the root-state bit setters

The two direct mask-0x2 setters are not isolated rectangle snippets. The first routine (0x14081B91A, setter 0x14081BB70) walks UI child nodes, invokes virtual +0x1A8, and compares rectangle edges before updating bit 0/bit 1 at +0x18. The second routine (0x14081BBD0, setter 0x14081BE2F) walks UI child collections and is called by broader UI-manager update routine 0x140ADE1A0 at 0x140ADE227.

This provides a concrete update-path caller for the second setter, but still does not identify the Type47 loaded root as a member of that manager collection. Type47's rectangle helper 0x1416D82D0 invokes root virtual +0x110 but checks mask 0x100 and does not set mask 0x2. The exact root virtual +0x110 target and root registration path remain open.

A timing dependency is now plausible: Type47's second guard may run before the UI-manager update has processed the root and set bit 0x2. This remains a hypothesis until the dynamic object identity and ordering are proven. Do not patch Server or label the flag as loaded based on this evidence.


## 2026-12-22 — Withdraw Type47 UI update-order theory; root Dialog constructor/reuse path closed

The tentative theory that the Atelier root waits for a UI Manager frame update to set bit 0x2 is withdrawn. The root resource record is a Dialog with parent index -1, d8=0 and d9=1. Its generic type-2 factory branch creates a new 0x2C0-byte Dialog and invokes base constructor 0x1416D6820. That constructor zeroes object +0x18 and writes 0x2 at 0x1416D6949 before registry insertion. Concrete Dialog vtable 0x141F613F0 has +0x110 -> 0x140029BC0 (ret 0); +0x8 is flag setter 0x140E6B520, and +0x40 initializes the associated subcontrol without changing the root bit. The factory passes d9=1 to the setter, which sees the bit already set and leaves it intact.

The root descriptor itself is zero-initialized, its parent index is -1, and neither its initializer nor serialized decoder writes descriptor +0x110. Generic factory checks +0x110 before creation and sees zero, so the root cannot use the reuse path. The factory only copies the newly created object's key back to descriptor +0x110 after construction. Consequently, a fresh Atelier root satisfies the second predicate's bit-0x2 requirement before registration; the two mask-0x2 setters in the earlier UI update analysis are unrelated node types. Full descriptor/factory trace is in Type47 Gate report §§16–17. The remaining first-gate concern is the effective Server PartyType and actual Client loadGUI diagnostics; do not modify Server values to force the gate.

## 2026-12-22 — G01 capture logs aligned on per-connection identity

Capture-only request diagnostics now include the same `ConnectionId` and connection `Session` fields across the R188607 G01 paths: EventChannelRenewal raw requests (726/799/1070/1227/1579/1797/1811), My Atelier ItemCollection inner6, Season Pass GetBtn raw1000, Stock Exchange raw2168, PointGathering raw2184, TR Auction raw2170, and the new Type47 Mission row raw370 kind9 guard. This allows operators to correlate requests from one socket/session without treating `userNum` as a unique live connection key.

The legacy EventChannelRenewal request family remains separate from the `2025_atelier` UI family: adding correlation identifiers does not prove those seven requests originate from an Atelier control. No request/ACK bytes, routing maps, stored procedures, item/currency state or feature eligibility changed. Capture-only guards continue to withhold unverified ACKs.

## 2026-12-22 — My Atelier Group23 read corrected to CollectionType187

The Research Client resources establish a direct group/type crosswalk: `atelier_myateliercollectiondata.data` sets `CollectionGroup=23` and its active tab `CollectionType=187`; `essenitem_collectionrenewal_group.txt` maps `fdGroup=23` to `fdType=187`; the item list contains 80 `fdType=187` ArtDrawing rows (IDs 132926–133084, step 2) and only three `fdType=23` legacy Inferno rows. The exact source paths, blob SHAs, configurable values and date/timezone boundary are in [the separate configurable-parameters report](R188607_PointGathering_Configurable_Parameters.md) §10.

The previous generic ItemCollection theme path used Group23 directly as `fdType=23`, so it counted the wrong catalogue subset. Added `MyAtelierGroup23R188607Handle` for only R188607 raw2169/inner2/group23/flag0. It resolves the group to CollectionType187, counts owned rows from the collection item list, and reuses the current `PackedItemCollectionValueAck` (inner5) serializer. It is called before the separate inner6 individual-reward capture and before generic logical dispatch. Generic `LobbyHandle`, other group/theme requests, ItemCollection inner6 and the opcode table remain unchanged.

The existing ACK serializer's Client consumption and actual deployed DB count still require live verification. The handler queues the existing response layout but does not establish that the My Atelier UI renders correctly on the user's current database/client. No build or live Client test is claimed.

## 2026-12-22 — TR Auction configuration and runtime state source boundary

Resource audit confirms `SelectIndex="2"` selects the 2025 Atelier GUI set. Entry 2 carries raw integer `JoinWaitTime=5`, `BiddingTime=10`, `BreakTime=5`; Entry 1 is the separate legacy Dimension configuration with `BiddingTime=30`. Their units are not encoded in the resource. `eventchannelauctionresult.data` supplies only the result popup GUI paths. See [configurable-parameters report](R188607_PointGathering_Configurable_Parameters.md) §11.

The Client ACK5 parser reads status, a conditional Int64 for status 1/6, then Auction `state:Int32` and `time:Int64`, forwarding the pair into `CTREventAuctionManager::setAuctionState`. The state/time roles are known but state enum, optional value meaning and time unit/epoch are not. Neither Auction UI JSON file supplies live state/time, attendance records or a schedule epoch. ACK7 row layout is known from the Client parser, but its authoritative records and business semantics remain unknown.

`TRAuctionR188607Handle` remains capture-only. Do not construct ACK5 from JoinWait/Bidding/Break settings, use local wall-clock time, or return empty ACK7 data. No raw2170 mapping or generic ACK path changed; a live Client test, active DB model and valid transaction contract remain open.

## 2026-12-23 — Group23 ACK5 Client parser and count/error handling correction

The uploaded R188607 Client executable (`SHA-256 9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`) was disassembled around ItemCollection receive dispatch `0x1407BC500`. Inner ACK5 branch `0x1407BC551` reads `status:Int32` then `value:Int32`; status zero invokes event-handler vtable slot `+0x3308`, resolved to `0x14163CC80`, which forwards the value to `0x1401209F0`. The downstream visual-control semantic remains unidentified.

Review of Server `GetOwnedRenewalCollectionIds` shows that `fdID` is the CollectionNum sent in `MapAddItemNotify` and is selected with `DISTINCT`. The Group23 adapter now uses `COUNT(DISTINCT i.fdID)` rather than `COUNT(*)`, so duplicate inventory copies of one descriptor do not increase the number of collected entries. Client CollectionType187 resource has 80 rows and 80 unique `fdID` values.

Database errors and invalid user numbers now withhold ACK5 instead of returning a false successful zero count. A successful query with no owned collection IDs still legitimately returns status0/value0. The change is limited to R188607 raw2169/inner2/group23; generic ItemCollection and other profiles/groups remain unchanged. See [configurable-parameter and parser evidence](R188607_PointGathering_Configurable_Parameters.md) §12.

## 2026-12-23 — TR Auction ACK5 state and clock-domain evidence

The R188607 Client binary now closes the ACK5 time basis. Client `onRecvServerTime` (`0x1415CE570`, vtable `+0x2F0`) passes the Server Int64 into Clock sync `0x140ECD890`. The active Server request path is raw762 → logical716 → `LobbyHandle.HandlePingTime`, which obtains `DateTimeOffset.UtcNow.ToUnixTimeMilliseconds()` and sends `PingTime`; TX logical1287 maps to raw1926. The Client clock is therefore synchronized to Unix epoch milliseconds.

ACK5 callback stores optional Int64 at Auction manager `+0x18` and `{state:Int32,time:Int64}` at `+0x20/+0x28`. The Client maps states 1/2/3/4/5 to AuctionStart/countdown/BattleState7/AuctionResultWait/AuctionResultEnd (unknown values fall back to BattleState7). State2 uses `time` as an absolute synchronized-clock deadline and displays the remaining interval as MM:SS. Optional Int64 is also used by a timer consumer against the same clock, but its business purpose is still unknown. See [Bootstrap Trace §31](R188607_EventChannelRenewal_Bootstrap_Trace.md) and [Configurable Parameters §13](R188607_PointGathering_Configurable_Parameters.md).

This establishes the Client's time domain and UI state interpretation, not the authoritative Server Auction state/deadline source. The GUI duration values 5/10/5 cannot be substituted for the deadline. `TRAuctionR188607Handle` remains capture-only; no ACK or DB mutation was introduced.

## 2026-12-23 — Atelier Collection Category Group21 refresh mapped to CollectionType175

Client Collection Category resource `atelier_collection_category.data` sets `CollectionGroup=21` and tab `CollectionType=175`. Catalog row `fdGroup=21,fdType=175` and the checked-in itemlist has 33 active `fdType=175` entries with 33 distinct `fdID` CollectionNum values; `fdType=21` has only three unrelated legacy entries. Full source provenance, all 33 item rows, rank/point values and the configured schedule are recorded in [the separate configurable-parameters report](R188607_PointGathering_Configurable_Parameters.md) §14.

Client callbacks `OnRecvContentsMileageReceiveReward` and `onRecvMissionGiveRewardOK` refresh Group21 with raw2169 / inner2 / theme21 / flag0. The previous generic Server query would pass 21 directly into `fdType`. Added `AtelierCategoryGroup21R188607Handle`, restricted to the exact R188607 frame, to map Group21→CollectionType175 and count `COUNT(DISTINCT fdID)` among owned active collection rows. It reuses the existing ItemCollection inner5/status0/value ACK. Invalid user identity or DB failure withholds the ACK rather than reporting false empty success.

This route is separate from the My Atelier initial Group23→CollectionType187 adapter and from inner6 individual reward claims. It does not alter Generic `LobbyHandle`, the Group23 handler, opcode maps or other profiles. The DB result and live UI refresh still require runtime verification.

## 2026-12-23 — OneDayMission Event Status Client parser closure and selector-6 guard

The R188607 executable now establishes the raw1123 request builder and the raw756/raw1625 receive paths. Raw1123 is built at 0x140703250, writes one Int32 selector 6 after the outer opcode, and sends through 0x1406E8F90. Raw756 enters parser branch 0x1406CFC4D, parses type:Int32, value:Int32, flag:Byte, valueA:Int64, valueB:Int64, stringLength:UInt16, stringBytes, then calls CTRNetEventHandler slot252. The callback accepts types 3 and 4–6; type6 has an additional UI-state-gated update path. Raw1625 reads signed Int16 before slot253; its error meaning remains unresolved. Full offsets and caveats are in R188607_OneDayMission_Event_Status_Client_Protocol.md.

The existing 27-byte placeholder was not a wrong-size packet: it is the parser fixed minimum for an empty string. However, for request selector6 it echoes 6 as response type, with value0/flagfalse/two Int64 zeros/empty string. Since type6 is accepted and can trigger a special UI branch, this is not a verified successful status. An R188607-only raw-wire guard now intercepts raw1123/selector6 before logical205 and withholds the placeholder ACK and speculative DB lookup. Other profiles/selectors retain their existing logical path.

The Client OneDayMission catalogue and its fdMissionNum/fdKind/fdRootNum/fdRareType/fdImageType/fdStateInfo distributions are recorded separately in R188607_OneDayMission_Event_Status_Configurable_Parameters.md. The resource is static Client metadata; it is not proof of per-user state or a Server DB contract. No ACK values, SQL, opcode mappings or generic handler behavior were changed. Node/Actions, Windows build, deployed DB and live Client remain unverified.

## 2026-12-23 — OneDayMission Event Status parser and data boundary

The OneDayMission Client parser is now traced: raw1123 sends Int32 selector6; raw756 body is type:Int32/value:Int32/flag:Byte/valueA:Int64/valueB:Int64/UInt16 string length/string bytes; callback slot252 accepts type3 or types4–6 and type6 has a gated UI update. Raw1625 reads signed Int16 before callback slot253, but its meaning remains unresolved. The old 27-byte response is the exact fixed prefix with an empty string, but its echoed selector6 and zero fields are not authoritative. The new R188607-only guard withholds it before logical205. See [protocol report](R188607_OneDayMission_Event_Status_Client_Protocol.md).

The static OneDayMission Client catalogue is documented separately in [its configurable-parameters report](R188607_OneDayMission_Event_Status_Configurable_Parameters.md); its fdKind values overlap response types numerically, but direct mapping and per-user Server data remain unproven. No successful Event Mission Status response is claimed.


## 2026-12-23 — Type47 Parent/Mission PointGathering selector parameters consolidated

The Parent Type47 controller selects PPVer2 `ActiveIndex=3` / `PGNum=87` / `HarvestType=386` / `PuzzleKind=37`; its Mission child selects DailyMission `ActiveIndex=6` / `PGNum=82` / `MissionType=67` / `HarvestType=386` / `PuzzleKind=33`. These are separate resource selections and separate Client loader call paths. The master resource independently records PGNum87 `fdUsing=false` and PGNum82 `fdUsing=true`; both dates/flags remain raw Client configuration with unknown timezone/boundary semantics. Full field/source inventory is in [PointGathering configurable parameters §16](R188607_PointGathering_Configurable_Parameters.md) and the binary call-chain is in [the lineage report](R188607_Type47_Mission_vs_PPVer2_PointGathering_Config_Lineage.md).

This does not establish live board availability or explain the blank parent Event page. Raw2184 command0 still carries arg0=0, with no proven PGNum mapping; the Server adapter remains capture-only pending the command1 data contract and authoritative per-user source.


## 2026-12-23 — visible EventChannelBtn edge and Channel Info collision correction

Client Research revision `9be91d63932e102f3f6e887f44d81dd665279d94` contains `gui/lobby/lobby.gui` blob `e953f3c82345410055149b2c73b13e2387805e8d` (97,865 bytes). The two `EventChannelBtn` occurrences at offsets 2363 and 51103 are serialized ImageButton controls with visual state properties; the third occurrence at 61477 is an image asset reference. `NewImg2025_Atelier` at 97754 is a visual Image control, not an action binding. The file exposes no readable `LobbyBtn`, click/action/callback/command property token. The native CTRLobbyUI name-match at `0x141242FC5` exists but only runs local Lobby state cleanup and then `0x14164B5B0` mode-label/type handling; it does not directly call `openEventChannel` or construct/send a packet. The pointer lookup for `SubLobbyFrame/EventChannelBtn` stored at CTRLobbyUI+`0xEC8` also does not establish a callback edge. The generic `LobbyBtn` callback remains a separate conditional route with no binding from either visible button. Thus visible ImageButton → native dispatcher/selector is unresolved; keep the already-proven catalogue Type47 factory/activation path separate and do not connect GoToPark.

A same-connection/session capture of raw2170 nested command4 is still the positive activation discriminator: it proves the effective PartyType gate, non-null Atelier root from `loadGUI`, second root predicate and request stage were reached. No such live correlation was available here. The fresh Dialog constructor establishes bit 0x2 before registration, so the prior UI update/frame timing hypothesis remains withdrawn.

Raw1463 is Channel Info Request → logical1811 → `LobbyHandle.Handle_GetOfficialCompetitionOpenTime`; its handler consumes one Int32 and currently serializes body `[1,0,0,0]` to raw350. The Client raw350 parser is not verified. Raw1811 is a distinct EventChannel UserPoint Request → logical3006 / ACK raw1277 and must remain intercepted by original raw wire before the shared logical switch. Keep these paths separate.

Source readback only. No production source, ACK layout, opcode map, DB or Client config changed. No Node tests, Actions, Windows Release build, deployed DB or live Client run. See [Control Separation](R188607_Lobby_Event_Control_Separation_Type47.md) and [Type47 Gate parameters](R188607_Type47_Gate_Configurable_Parameters.md).


## 2026-12-23 — Root GUI tree closure recheck

A recursive, non-truncated Research tree read at revision 9be91d63932e102f3f6e887f44d81dd665279d94 confirms gui/lobby/lobby.gui is the only tracked file under gui/lobby/; there is no companion callback/GUI sidecar in that directory. Its blob e953f3c82345410055149b2c73b13e2387805e8d still contains two EventChannelBtn ImageButton records (offsets 2363 and 51103), one visual resource-name occurrence (61477), and NewImg2025_Atelier as an Image record (97754). No readable action/callback token was found in the complete decoded blob. script/eventchannellistinfo.txt blob dc0c791fc8dc394cb2e49cf7dbb3dd3521e8e3c6 retains 2025Atelier,45,47.

This closes the checked-in gui/lobby/ directory inventory only. It does not establish the installed Client's native registration mechanism or the visible button's runtime callback. Do not infer a click edge or conflate the button with GoToPark.


## 2026-12-23 — Native EventChannelBtn → LobbyChannelDlgEvent activation follow-through

Client artifact SHA-256: `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`.

The native Event Channel control path is now traced one step farther than the previous name-match-only boundary:

- `CTRLobbyUI` initialization resolves `SubLobbyFrame/EventChannelBtn` at `0x14123CCB4` through `0x1416D72A0` and stores it at `CTRLobbyUI+0xEC8`.
- The RTTI-identified `CTRLobbyUI::onButtonClick` method contains the exact `EventChannelBtn` comparison at `0x141242FC8`; its matching branch calls the internal manager at `CTRLobbyUI+0x2C70` with mode 2 (`0x14124301A–0x141243026`).
- That child manager is initialized at `0x14122E690`; child `+0x10` is loaded through `0x141061BC0` from the embedded path `gui\\lobby\\LobbyChannelDlgEvent.gui` (path constant VA `0x141ED5480`).
- Manager mode 2 invokes the loaded root's vtable slot `+0x8` with Boolean true and skips the non-mode-2 child cleanup path. Therefore the native EventChannelBtn branch → dedicated Lobby Channel dialog activation is statically established.
- The visible ImageButton → native control/event-registration edge is still not proven. Nor is the dialog's row/control binding or selected-row callback. Keep that boundary open.

Additional source data now recorded in `reports/R188607/R188607_Lobby_Channel_Selector_Configurable_Parameters.md`:
- `script/content/lobbychanneldlg_init.data` blob `c4468e7333557ed5f56ec0f571aa36c2a8710f5b` defines `NpcMatchMode="0"`; Client reads it through `0x14124AAD0` and copies it into the caller object's `+0x28`. Meaning remains unknown.
- `script/eventchannellistinfo.txt` blob `dc0c791fc8dc394cb2e49cf7dbb3dd3521e8e3c6` retains `2025Atelier,45,47`. Client catalogue loader is constructed at `0x141058AB0`, invoked from `0x14123BB47`, and stored in global `0x142B40AD0`; later dynamic parser calls exist, but the mapping into visible dialog rows remains unresolved.

Important caller-context correction: `CTRNetPlayManager::openEventChannel` at `0x14164CF00` is reached from a chain whose caller `0x1412546A0` references `CTRLogoIntroUI::onEndIntro` at `0x141EFCC68`. This is not evidence for the selector's selected-row handoff. Do not use it to close that gap.

Full call addresses and verification boundary: `reports/R188607/R188607_EventChannelBtn_Native_NameDispatch_Trace.md`. No Server source, opcode, SQL or runtime config changed. No build, runtime DB test or live Client test was performed.


## 2026-12-23 — Child TypeID factory and Type47 transition callback follow-through

The prior addendum proved the EventChannelBtn branch activates `LobbyChannelDlgEvent.gui`. Continued Client disassembly now proves the child-dialog custom-control loader is called immediately after it is shown:

- EventChannelBtn branch callsite `0x141243039`: RCX = `[CTRLobbyUI+0x2C80]`, EDX=1, target `0x1410620D0`.
- Loader `0x1410620D0` processes descriptor records (stride 0x28), resolves a control name from record data starting +0x08, reads the first DWORD as TypeID and passes it to `0x141059330`.
- Factory translation table `0x14105950C` and relative jump table `0x1410594F8` map descriptor TypeID47 (selector 3) to `0x14105941E` → `0x14105ACA0` → concrete constructor `0x14016BB50`.
- RTTI confirms the resulting object is `CTRWinterChannel2025Dlg`, directly based on `CTREventChannelDlg`. Its vtable +0x08 handler `0x14016CCC0` calls the common PartyType-aware handler `0x140D3F510`; its strict bounds accept manager +0x9788 values 148/149.
- The Type47 class vtable +0x90 entry is `0x14016E8F0`. It clears its optional child via that child object's vtable +0xA0, then obtains the active Lobby Channel child custom context at `[CTRLobbyUI+0x2C80]+0x18` and dispatches TypeID47 through `0x141059540`.
- The TypeID47 branch in `0x141059540` is at `0x141059CD0`. It locates key 47 in the context registry, resolves associated object/control data, updates Lobby state field `+0xF40` to 9, and stores TypeID/object back at context +0x20/+0x28. The exact user-facing state label and constants used by its UI helper calls are not known.

A separate event-bearing function `0x140D483F0–0x140D48530` also retrieves the current child custom context and dispatches a runtime DWORD from its callback object +0x124 through `0x141059540`. The owner/control identity of that callback object remains unassigned; it is not yet tied to the Atelier row.

This establishes a substantial native architecture: EventChannelBtn → child dialog custom descriptors → TypeID factory → optional Type47 Atelier class → a Type47-owned virtual route back to the active child TypeID47 registry/dispatch. However, the Research snapshot does not contain `gui/lobby/LobbyChannelDlgEvent.gui`, so its actual descriptor rows and the control identifier linked to TypeID47 remain unavailable. The visible ImageButton event registration and the exact event invocation of Type47 vtable +0x90 also remain unproven. Do not report a verified visible row click yet.

Detailed record and parameter mapping: `R188607_EventChannelBtn_Native_NameDispatch_Trace.md` §§11–12 and `R188607_Lobby_Channel_Selector_Configurable_Parameters.md` §8. No Server source, opcode, SQL, or runtime config changed. No Release build, DB runtime check, Actions or live Client test was performed.


## 2026-12-23 — TypeID47 transition route and Farm UI lookalike exclusion

The current Client disassembly extends the previous child-dialog/factory trace:

- After the `EventChannelBtn` branch shows `LobbyChannelDlgEvent.gui`, it invokes child custom descriptor loader `0x1410620D0` on `CTRLobbyUI+0x2C80` with EDX=1.
- The loader uses 0x28-byte descriptor records; it resolves each GUI control from descriptor data at +0x08, reads TypeID at record +0x00, calls factory `0x141059330`, and stores TypeID/control association in the child context map.
- Factory TypeID47 maps to `CTRWinterChannel2025Dlg` by the table at `0x14105950C` / jump table `0x1410594F8`; concrete constructor `0x14016BB50`, direct base `CTREventChannelDlg`, primary vtable `0x141CDA0D0`.
- Type47 vtable +0x90 method `0x14016E8F0` calls any optional child vtable +0xA0, then retrieves the active child context at `[CTRLobbyUI+0x2C80]+0x18` and dispatches TypeID47 to `0x141059540`.
- Dispatcher case `0x141059CD0` requires the UI manager, locates key 47 in the secondary context tree, performs control/object resolution, sets `CTRLobbyUI+0xF40=9`, and stores ID47 and the resolved object at child context +0x20/+0x28. The label/meaning of state9 and the UI-helper constants 0x55/0x147 remain unnamed.
- A separate generic event callback `0x140D483F0–0x140D486A4` also dispatches runtime DWORD `[callbackObject+0x124]` through the active child context. The source object's class and control identity are not yet named. It is a candidate route only, not a proven selector-row callback.

**Important negative cross-check:** Client strings `EventBtn1`–`EventBtn5` belong to `CTRFarmUIEventDlg`. Their handler `0x1410E2F30` resides in that class's vtable (slot +0x28); the preceding CompleteObjectLocator `0x14266A0F8` resolves RTTI TypeDescriptor `0x142962398 = .?AVCTRFarmUIEventDlg@@`. These names are therefore not Event Channel selector control IDs and must not be used to infer rows in `LobbyChannelDlgEvent.gui`.

The Research snapshot still lacks `gui/lobby/LobbyChannelDlgEvent.gui`; its actual descriptor records, control names and TypeID47 presence cannot be read from the checked-in tree. The visible ImageButton → `CTRLobbyUI::onButtonClick` registration edge and the exact selector event that invokes Type47 vtable +0x90 remain unproven. Keep the native architecture proof separate from live-click proof.

Detailed call addresses, factory table, source provenance and caveats: `reports/R188607/R188607_EventChannelBtn_Native_NameDispatch_Trace.md` §§11–13 and `reports/R188607/R188607_Lobby_Channel_Selector_Configurable_Parameters.md` §8. No Server source/opcode/SQL/runtime config changed. No Node tests, Actions, Release build, DB runtime or live Client test was performed.


## 2026-12-23 — G01-001 summary corrected to match the selector handoff trace

The earlier top-level summary in this report overstated the native evidence by joining the EventChannelBtn branch, the TypeID47 factory path and the actual selector-row handoff into one confirmed path. This correction supersedes that wording. The static Client evidence proves the native EventChannelBtn handler opens/shows `LobbyChannelDlgEvent.gui` and then invokes its custom-control descriptor loader; the executable independently contains a TypeID47 factory branch, `CTRWinterChannel2025Dlg`, and a TypeID47 virtual route into the active child context. The Research snapshot does not contain the actual `LobbyChannelDlgEvent.gui`, so it cannot establish that TypeID47 appears in that descriptor list or which control/row invokes its virtual route. The visible ImageButton registration and selected-row callback remain unresolved. See [Native NameDispatch Trace](R188607_EventChannelBtn_Native_NameDispatch_Trace.md) §§3, 9–12 and [Selector Configurable Parameters](R188607_Lobby_Channel_Selector_Configurable_Parameters.md) §8.

The same-session Type47 gate discriminator remains raw2170 nested command4; no live correlation exists. The existing Server PartyType source path is `usp_login.partyType` plus a positive latest persisted override and the successful PartyUserInfo/PartyJoin writers. Do not patch LOGIN_OK reserve fields.


## 2026-12-23 — raw350 Channel Info ACK receive-dispatch/body-read boundary

The R188607 opcode table identifies raw **350** as `eServer_CHANNEL_INFO_ACK` → logical **2055**. In the Client main receive dispatcher at `0x1406C7380`, the raw-opcode table entry for 350 reaches branch `0x1406E4273`, which calls `0x140793E00` with the packet cursor in RDX. This is a receive-dispatch proof for the raw350 entry, not a payload-schema proof.

The inspected body of `0x140793E00`:

- does not pass the supplied RDX packet cursor to the Client packet-reader helper `0x1402DF230` and does not read fields from that packet buffer;
- operates on the manager's pending callback/container at `+0x97E8`, including removal/relinking operations through `0x140031E10` and `0x140150430`;
- invokes a callback interface stored at manager `+0x6618`, virtual slot `+0x21E0`.

As a control comparison, adjacent raw364 dispatch reaches `0x140793F60`, which explicitly passes its packet cursor to `0x1402DF230` for three 4-byte reads. The absence of such reader calls in the raw350 handler is therefore a concrete difference in the inspected direct receive routine. It does **not** prove that the outer ACK is semantically empty, nor does it identify the meaning of Server-written values.

Server source remains unchanged: `AgentServer/AgentServer.Packet.Send/GetOfficialCompetitionOpenTime.cs` (blob `6860a7c4d354285d8bf5a6262f44c0057103deca`) writes four Int32 values `[1,0,0,0]` after the mapped ACK opcode. That is the current Server serializer shape only; the Client raw350 receive routine does not establish those four fields' meanings or validate them. Do not change the serializer or invent a new ACK body from this finding.

Keep the inbound paths distinct:

- raw1463 `eServer_CHANNEL_INFO_REQ` → logical1811 → `LobbyHandle.Handle_GetOfficialCompetitionOpenTime`, which consumes one Int32 and queues the current raw350 ACK;
- raw1811 `eServer_EVENT_CHANNEL_GET_USER_POINT_REQ` → logical3006 is a different request and remains captured by raw wire before shared logical dispatch, with its Client ACK enum raw1277.

**Evidence boundary:** raw350's opcode identity, receive-table entry, direct handler target and callback/container behavior are statically established. Semantic ACK fields, validation of the four-Int32 Server body, and actual Client/UI effect remain unresolved. No Server handler, ACK serializer, opcode map, DB schema/data or runtime config changed. No Node test, Actions run, Windows Release build or live Client test was executed.

## 2026-12-23 — raw1463 sender attribution correction: RoyalRumble UI path

A full direct-callsite trace of the Client request builder at `0x1407296B0` changes the attribution boundary for raw1463. Its only direct callsite found in the inspected executable is `0x140D0890F`, inside caller `0x140D08260–0x140D08A32`. That caller is reached by three UI wrapper callsites at `0x140D07CE2`, `0x140D07E1F`, and `0x140D07F5F` from routines `0x140D07C39–0x140D07D13`, `0x140D07D79–0x140D07E50`, and `0x140D07EB9–0x140D07F90`.

The caller wrappers construct UI/resource descriptors containing the exact control string `CoopDlgBack` and the paths:

- `gui/lobby/RoyalRumble/Lobby_RoyalRumble_Main.gui`;
- `gui/lobby/RoyalRumble/Lobby_RoyalRumbleGuide.gui`;
- `gui/lobby/RoyalRumble/Lobby_RoyalRumbleGuideDlg.gui`.

The associated string cluster also includes `MSG_KEY_SETTING_VALUE_DUPLICATE`. These are concrete caller-context references to the RoyalRumble UI family. The known raw1463 send path therefore belongs to code that builds/updates RoyalRumble UI components; it is **not evidence** that opening `EventChannelBtn`, loading `LobbyChannelDlgEvent.gui`, or selecting TypeID47 sends raw1463. No connection from these RoyalRumble callsites to the EventChannelBtn/Type47 chain has been established.

### Confirmed request body from the identified caller

- Request builder `0x1407296B0` writes outer raw opcode 1463, then serializes a vector of 32-bit values: vector element count followed by each `u32` element.
- In the identified `0x140D08260` call path, the temporary vector is initialized and helper `0x14012AD70` appends the 32-bit value `0`; the resulting vector has one element.
- The body fields after the outer opcode in this caller are therefore `count:Int32 = 1`, then `value[0]:UInt32 = 0`. Do not assign a business meaning to that value from the numeric value alone.
- Server `LobbyHandle.Handle_GetOfficialCompetitionOpenTime` currently calls `reader.ReadLEInt32()` once, which consumes the count `1` but does not consume the following array element `0` before queueing raw350. That is a concrete parser/body-shape gap in this known request path; its runtime effect is not established.

### Implementation boundary

Keep the raw1463 / raw350 Channel Info path separate from the proven EventChannelBtn → mode-2 `LobbyChannelDlgEvent.gui` activation path and the still-unproven selector-row → TypeID47 handoff. Do not use the RoyalRumble request as proof of an Atelier Event page bootstrap, and do not change the Server request parser or raw350 ACK serializer until the callback consumer and intended array semantics are proven. The raw350 receive routine still dispatches through the pending callback/container and callback interface `+0x21E0` without directly reading packet fields; the concrete callback object/consumer remains unresolved.

**Verification boundary:** exact Client EXE SHA-256 remains `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`. This is static callsite/resource/disassembly evidence only. No production Server code, opcode mapping, ACK serializer, database, or runtime config changed. No Node test, GitHub Actions run, Release build, or live Client click test was performed.

## 2026-12-24 — EventChannelBtn ControlID is runtime-generated; command API kept separate

The packed Research resource gui/lobby/lobby.gui (blob e953f3c82345410055149b2c73b13e2387805e8d) stores ControlID=0 in the EventChannelBtn ImageButton descriptor. Client parser 0x1413E206E passes that first DWORD into the GUI resolver; ImageButton factory 0x140132B40 treats zero as an allocation request and obtains a runtime ID from the GUI manager generation/free-slot allocator before attaching the CGUIFrameButton. Its actual numeric ID therefore cannot be inferred from the static resource. The nearby 0x14440 value is geometry, not a ControlID.

The Client's setCommandID(controlId,name) is a separate GUI Script API: implementation 0x1418B66F0, registered by initGUIScript at 0x1418B85D3, and stores a resolved command ID at control +0x54. allocCommandID is separately registered from initGameScript. No EventChannelBtn call/binding was found in the checked Research snapshot. Even if a command were assigned, the normal command route targets CCommandTarget slot +0x08, not primary CTRLobbyUI::onButtonClick slot +0x28.

This leaves the actual runtime ControlID, callback vector +0x1E0, final command +0x54, and special owner +0x208 unresolved for this specific button. Resume from Frontier report §22; do not repeat static attempts to extract a numeric ID from the zero-valued descriptor.

Cross-reference: R188607_EventChannelBtn_Callback_Binding_Research_Frontier.md §22. This is static Client evidence only; Server/protocol/SQL/DB/config remain unchanged and no build/live Client test is claimed.


## 2026-12-24 — Type47 local Trading Post/Mission initializer and asynchronous ACK boundary

Type47 activation method `0x14016CCC0` calls local Trading Post initializer `0x1401708B0` after the PartyType/root-state gates and before its raw2169 Group23 and raw2170 command4 request builders. The same activation method later calls local Mission counter initializer `0x140170690`. Neither local initializer is an ACK callback or waits for a Server response.

The Trading Post initializer loads three Client TabInfo rows from `script/EventChannel/Winter2025/Atelier_TradingPostData.data` (Research blob `97ddbc43cd8d4e17364da50ae22e2b26a53d8f38`). It creates `Count1`–`Count3` lookup names. Rows with ConsumeCondition 100 read Client inventory quantities for item IDs 132291 and 132307. The row with ConsumeCondition 1700 ignores ConsumeItem=0 in that branch and reads Client manager `+0x96F0` at key 2; the business meaning and authoritative Server source remain unknown. See [Trading Post Configurable Parameters](R188607_Atelier_TradingPost_Configurable_Parameters.md) §3–§9.

The separate Mission initializer counts local Mission records with state field `+0x30` equal to 2 or 5 and writes `MissonCount`. The checked root GUI has `MissonCount`, `ItemCount1`, and `ItemCount2`, while the Trading Post and Sylinder resource checks did not find `Count1`–`Count3`. The native code skips a missing count control, so this is an unresolved resource/code mismatch, not evidence that the root cannot open.

This reinforces the existing boundary: raw2169 Group23 ACK5 supplies the My Atelier CollectionType187 group-read value, not the Trading Post TabInfo counts; raw2170 command4's missing ACK can leave Auction state unavailable, but no source proves it prevents the parent Event page from opening. Do not change ACKs or GUI paths on this evidence alone.


## 2026-12-24 — PC Room owner route and complete selector-resource boundary

A new Client disassembly pass classifies the CTRLobbyUI+0xDD0 special button owner as the CGUIButtonEventNotify PC Room handler. The root initializer stores that owner only for the resolved PcRoomOnBtn and PcRoomOffBtn controls at 0x14123DCE5 and 0x14123DD5C. Handler 0x141240210 checks those exact control names and performs PC Room state/guide work; it is not the EventChannelBtn primary callback. Do not copy this owner assignment to EventChannelBtn. Root construction identity is 0x14123B720; 0x14123BC10 is its destructor.

The Research recursive tree at main revision 9be91d63932e102f3f6e887f44d81dd665279d94 contains 5,560 entries but no gui/lobby/LobbyChannelDlgEvent.gui; gui/lobby/lobby.gui is the only tracked file in that directory. lobbychanneldlg_init.data contains only NpcMatchMode=0; eventchannellistinfo.txt confirms 2025Atelier,45,47 as catalogue metadata only. The separate eventchannelrenewal resources select the older 2023_DimensionTryOut family and cannot substitute for the Winter2025 Atelier selector GUI.

The unresolved boundary is unchanged: static native exact-name branch → dialog activation is proven, but visible ImageButton → primary root callback, actual selector descriptors/TypeID47 presence, and row-click → Type47 context dispatch remain unproven. The missing GUI file may still exist in the installed Client package. Full address/blob/tree evidence and next steps: [EventChannelBtn Callback Binding Research Frontier](R188607_EventChannelBtn_Callback_Binding_Research_Frontier.md) §§24–25.

No Server production source, opcode, ACK, SQL, DB or runtime configuration changed. No Node test, Actions run, Release build or live Client test was performed.


## 2026-12-24 — Conditional LobbyChannelDlgEvent root-load failure chain

The Client root loader `0x141061BC0` calls resolver `0x1413E1CA0` at `0x141061C67` and stores its result at child context `+0x10` (`0x141061C6C`). If that value is null, the loader enters the `ERR_INIT_USER_INTERFACE` branch (key VA `0x141CE4118`) and passes the constructed message text to generic message-UI routine `0x14136D6B0`. That generic routine separately tries to resolve `gui\\message.gui` and instantiate a `CGUIAnimatorScaleUpFadeIn`; it is not proven to be a guaranteed modal or visible error.

The child descriptor loader `0x1410620D0` checks `+0x10` at `0x141062115` and jumps to its cleanup/return at `0x141062987` if null, before descriptor iteration or factory `0x141059330`. The parent EventChannelBtn handler calls it at `0x141243039`, then resumes at `0x14124303E` without checking that root pointer or a success result. Therefore, **if** the installed Client resolver returns null, it attempts an initialization error, builds no selector descriptors/TypeID47 object from that context, and the parent continues other Lobby work. That Type47 route then cannot emit its own raw2169 Group23/raw2170 command4 bootstrap requests.

This is a strong conditional Client-side explanation for a missing selector/page, not proof that the installed Client resource is absent: the null can represent a broader resolver/load/registration/construction failure, and the Research tree absence is not installed-package evidence. Full address-level trace and the exact live discriminator are in [EventChannelBtn Callback Binding Research Frontier](R188607_EventChannelBtn_Callback_Binding_Research_Frontier.md) §26.

No Server source, opcode, ACK, SQL, DB, or runtime configuration changed. No build or live Client verification is claimed.


## 2026-12-24 — Selector asset provenance audit

The selector GUI could not be recovered from any currently accessible source:
- Exact GitHub path history for gui/lobby/LobbyChannelDlgEvent.gui is empty in both Research and active Emulator repositories.
- Research root gui/lobby/lobby.gui has one commit (9be91d63932e102f3f6e887f44d81dd665279d94), but no history entry exists for the child selector GUI.
- Global file search across the three accessible owner repositories (active Emulator, Research, and legacy TRTH_SERVER_2021) returns no LobbyChannelDlgEvent file; the legacy tree has 3,119 entries and no LobbyChannel/EventChannel path hit.
- Mounted /mnt/data/r188607 contains the unpacked Client EXE and GameLauncher.zip, not an installed Client resource package. The zip is a 78-entry Launcher source bundle with qqq.mp4; it contains no game GUI/archive resource or game Game.exe. Its manifest's Game.exe record is still placeholder hash REPLACE_WITH_REAL_MD5, size 0.

These are repository/workspace provenance results, not proof of the user's installed Client state. The next necessary discriminator remains the actual R188607 resource package or runtime resolver capture; do not reuse 2021 resources or invent a replacement selector descriptor. Full check details: EventChannelBtn Callback Binding Research Frontier §27.

No production Server code, mapping, ACK, SQL, DB or runtime configuration changed; no build/live Client check was run.


## 2026-12-24 — Lobby Channel child-root preload chronology correction

The selector child is initialized before EventChannelBtn is clicked:

- CTRLobbyUI constructor 0x14123C0A0 resolves the main Lobby root frame ChannelModeDlgBase through 0x1416D7810 at 0x14123CA1F. A null lookup skips child-manager setup; a non-null frame supplies geometry and leads to 0x14122E690 at 0x14123CA60 for manager CTRLobbyUI+0x2C70.
- The child manager creates its child context and calls root loader 0x141061BC0 at 0x14122E8C2; resolver 0x1413E1CA0 returns the LobbyChannelDlgEvent.gui root pointer, stored at child +0x10 by 0x141061C6C.
- The later EventChannelBtn mode-2 call to 0x14122EA70 only shows the cached root through vtable +0x8; it does not perform the initial root load. The descriptor loader 0x1410620D0 is invoked afterward and returns before factory iteration if cached child +0x10 is null.
- The checked Research lobby.gui blob e953f3c82345410055149b2c73b13e2387805e8d contains ChannelModeDlgBase (offset 0xACA) and a separate ChannelBonusBase (offset 0xB7A). ChannelBonusBase is a distinct layout/optional child anchor and must not be mistaken for the selector-manager preload gate.

Resolver null also does not equal "file missing": the inspected failure classes include provider/open-read failure, wrong TRGUIDescFile type, version greater than loader support (+0x15C > 6), missing internal descriptor pointer, and non-Dialog resolved object. Exact error strings and callsites are documented in Native NameDispatch Trace §14 and Callback Binding Frontier §28.

Resume point: observe Lobby initialization rather than waiting until a click: 0x14123CA1F / 0x14123CA60 → 0x14122E8C2 → resolver 0x1413E1CA0 → child +0x10 write. If root is non-null, continue to the later cached-root show, descriptor vector and TypeID factory. This corrects the observation timing in Frontier §26; it does not establish which branch fails in the user's installed Client.


## 2026-12-24 — Corrected ownership: CNetClientManager singleton, not TLS object

A fresh disassembly/RTTI pass corrected the ownership model used in the previous addendum. Accessor 0x14003B050 returns static storage at 0x142A9C6E0; RTTI confirms this object is CNetClientManager (vtable 0x141D78038; CompleteObjectLocator 0x1425D3D60; TypeDescriptor 0x14293CE20; name .?AVCNetClientManager@@). Its +0x93C8 member is the shared settings tree searched for useCompetitionEvent.

GS:0x58 and the thread's +0x2C epoch slot are only MSVC thread-safe function-local-static initialization bookkeeping around guard 0x142A9C6D0. They do not make the manager or settings tree per-thread. The same manager map is read by a second useCompetitionEvent consumer at 0x140160F43 and by ATTENDANCE_TEST_MODE reader 0x1400C35A0.

The TypeID47 predicate itself remains: read the useCompetitionEvent string from CNetClientManager+0x93C8, call imported CRT atoi through IAT 0x141C67320 at 0x1410591A5, then require the result to equal 34 decimal (0x22) at 0x141059287. The raw string and the source that populates the manager map remain unknown. Do not set TRUE/34/0x22 by guess. Full details: Selector Configurable Parameters §9; Frontier §29; Native Trace §§15–16.


## 2026-12-24 — ServerSetting ACK feeds the exact TypeID47 Client settings map

Client raw193 receiver 0x1406CBC90 resets CNetClientManager+0x93C0, reads a four-byte count, then reads key/value pairs with the two-byte-length helper 0x1406BC330 and inserts them using 0x140180610. It sets CNetClientManager+0x93D0=1. This is the exact map searched at +0x93C8 by TypeID47 useCompetitionEvent preflight.

Server raw193/logical1200 initial settings builder sends all tblserversettinginfo rows with fdOnlyServerSetting=false before LOGIN_OK/PartyUserInfo. Current code does not seed useCompetitionEvent; it separately seeds competitionEventOn as OnlyServerSetting=true. Missing or server-only useCompetitionEvent therefore means the Client will not receive the key and the preflight falls back to "0", rejecting the descriptor. The deployed row/value remains unverified.

Raw1201/logical2021 changed packet layout matches Client parser widths. WriteAnsiFixed_intSize is misleadingly named but currently writes a 16-bit encoded length, same as WriteBIG5Fixed_shortSize; no writer change is justified. See Selector Configurable Parameters §10, Native NameDispatch Trace §17, and Callback Frontier §30.


## 2026-12-25 — Runtime visibility of the TypeID47 setting snapshot

The initial raw193 settings payload is built once during AgentServer startup by Form1.Init → ServerSettingHolder.LoadServerSettingInfo → BuildClientSettingPacket → DBInit.GameServerSetting. Later logins send this cached packet. ServerSettingManager.EditSetting() changes the DB row and refreshes only its grid; it does not refresh the runtime holder/cache or send raw1201 from this edit path. Restart AgentServer after changing the row or its fdOnlyServerSetting flag.

A new R188607-only login log TraceR188607Type47ServerSetting now reports whether the loaded snapshot sees useCompetitionEvent as Missing, ServerOnly or ClientVisible, plus the exact loaded value, visible-setting count and cached packet bytes. This gives an actionable server-side discriminator without guessing the DB row. The log is not a live DB query or proof of Client receipt.

## 2026-12-25 — Type47 parent page vs feature ACK boundary

The Client Type47 activation method 0x14016CCC0 runs after its local PartyType and loaded-root checks. It performs local root-owned setup, including Trading Post count initialization at 0x1401708B0, submits raw2169 / inner2 / Group23 and raw2170 / TR Auction command4, then updates the local Mission counter through 0x140170690. This sequence is inside the already-entered Type47 object; the inspected callsites do not show an ACK-dependent wait before local setup or request submission.

These packets initialize separate feature data, not the parent page object:
- raw2169 Group23 uses the R188607-only MyAtelierGroup23R188607Handle to map Group23→CollectionType187 and return a distinct CollectionNum count through the established inner5/status0/value ACK. This same wire body is emitted by Type47 activation and ArtDrawing, so Server cannot infer which UI origin sent it.
- raw2170 command4 expects the TR Auction state/time ACK command5. The authoritative phase/deadline/attendance source is still missing, so the R188607 handler remains capture-only.
- raw2184 command0 belongs to the child Mission/Lottery panel and is not the parent Type47 activation request.

No response among these three has been identified as the ACK that causes the parent Event page to render. The source places these feature requests within the activation method after the local gates. This does not rule out a separate page-bootstrap request elsewhere, but it means a synthetic Group23/Auction/PointGathering ACK is not an evidence-based fix for the blank parent page. Continue from the installed LobbyChannelDlgEvent resource, resolver result, descriptor vector, visible control binding and selector row handoff. See Feature Request Matrix addendum 2026-12-25 and Type47 Gate Configurable Parameters §§11–14.

## 2026-12-25 — EventChannelBtn path-prefix / root-identity boundary

The Research Lobby root resource was re-read from the complete Research main snapshot `9be91d63932e102f3f6e887f44d81dd665279d94`: `gui/lobby/lobby.gui`, blob `e953f3c82345410055149b2c73b13e2387805e8d`, 97,865 bytes. The fully decoded blob has two `EventChannelBtn` ImageButton records (byte offsets 2363 and 51103), a filename occurrence `1024_EventChannelBtn02.png` at 61472, Frame records `ChannelModeDlgBase` and `ChannelBonusBase`, and separate `GoToPark_169` ImageButton records (49733 and 97217). `GoToPark_169` retains its own Park-button artwork path; it is not the Event Channel button. `NewImg2025_Atelier` is an Image record, not a callback binding.

A complete ASCII and UTF-16LE scan of this blob found no `SubLobbyFrame` or `SubLobby` literal, although the native Lobby initializer passes `SubLobbyFrame/EventChannelBtn` to `0x1416D72A0` and stores its result at `CTRLobbyUI+0xEC8`. Since `0x1416D72A0` is a child-tree/path resolver, the missing first component raises a new root-identity question. It does **not** establish a null result or missing installed asset: the resolver's RCX root pointer and runtime child hierarchy have not been captured. The separate child resource resolver `0x1413E1CA0` for `LobbyChannelDlgEvent.gui` is a different operation.

Next: identify the actual tree object passed in RCX at `0x14123CCB1`, inspect the `SubLobbyFrame` and `EventChannelBtn` child-walk results, and correlate the final pointer with the hit-tested button. Keep `GoToPark_169`, `EventChannelBtn`, `ChannelModeDlgBase`, and `ChannelBonusBase` as separate controls/anchors. Full byte-level record inventory and runtime discriminator: [Frontier §32](R188607_EventChannelBtn_Callback_Binding_Research_Frontier.md).

## 2026-12-26 — Root provenance correction: EventChannelBtn path walks Main_Frame.gui

The previous 2026-12-25 addendum left the SubLobbyFrame parent/root identity open. That question is now closed statically by the exact R188607 Client executable (SHA-256 9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4).

In CTRLobbyUI constructor 0x14123C0A0, literal VA 0x141CE4130 is gui\FrameBase\Main_Frame.gui; resolver 0x1413E1CA0 returns its root and the constructor stores it at [this+0x18] (0x14123C244). The constructor separately loads gui\lobby\lobby.gui at 0x14123C4F0 and stores that root at [this+0xF90] (0x14123C4F8). LobbyDlgBase and ChannelModeDlgBase lookups use the Lobby root. By contrast, SubLobbyFrame/EventChannelBtn is passed to 0x1416D72A0 with RCX=[this+0x18] (Main_Frame root) at 0x14123CCCF; result is stored at +0xEC8 at 0x14123CCD4. Nearby CooperationRoomBtn and GuildChannelBtn paths use the same Main_Frame root.

So the absence of SubLobbyFrame from Research gui/lobby/lobby.gui is expected and is not evidence of a missing/failed path. The true missing resource from our accessible evidence is gui/FrameBase/Main_Frame.gui itself: it is not present in the Research tree, has no GitHub path history in Research or Emulator, and is not among this session's uploaded Library/workspace files. GameLauncher.zip is only the 78-entry launcher project bundle, not the Client resource package. This does not prove the installed Client lacks it.

Next: obtain actual Main_Frame.gui from the installed R188607 resource package or capture the live Main_Frame tree and the SubLobbyFrame then EventChannelBtn child lookup results. Keep this distinct from Lobby GUI ChannelModeDlgBase child preload and from LobbyChannelDlgEvent.gui resource loading. Full native/data-flow evidence: [Frontier §33](R188607_EventChannelBtn_Callback_Binding_Research_Frontier.md).
## 2026-12-26 — Main_Frame child lookup and EventChannelBtn consumer boundary

The R188607 executable's tree/path resolver `0x1416D72A0` tokenizes the path with slash delimiter at RDATA VA `0x141D22C68` and resolves each component through existing child records. Plain-name lookup `0x1416D6C70` checks the parent `+0x18` bit `0x100`, then scans its child container `+0x88/+0x98` and compares the requested component to child name `+0x60` / length `+0x78`. Missing or blocked children return null; this function does not create a missing GUI node. Thus the Main_Frame path must actually contain `SubLobbyFrame`, then its child `EventChannelBtn`, for the constructor's `+0xEC8` pointer to be non-null. The installed Main_Frame tree is still unavailable, so the runtime result is unknown.

The same constructor resolves nine named SubLobbyFrame children against Main_Frame and stores their pointers in `CTRLobbyUI+0xEA8..+0xEE8`; full path names, callsites and member offsets are in [Frontier §34.3](R188607_EventChannelBtn_Callback_Binding_Research_Frontier.md). This further confirms that these controls are from Main_Frame, not the separate `lobby.gui` root.

Two uses of the EventChannelBtn pointer are static:
- Constructor uses `+0xEC8` to attach `CHANNEL_INFO_DESC_EVENT` text to control `+0x20` when non-null.
- The EventChannelBtn mode-2 branch later calls `0x1416D4610(control, true)`, whose code writes the Boolean at control `+0x1FF` and enters control-state notification logic.

Neither usage assigns a click callback or command ID. The visible ImageButton→native handler edge and selector-row→TypeID47 edge remain open.
## 2026-12-26 — EventChannelBtn handler state reset and selected-state update

Before showing the selector, the EventChannelBtn name branch calls shared reset helper `0x141244960` (`0x141243015`); this helper calls `0x1416D4610(false)` for the stored EventChannelBtn pointer at `CTRLobbyUI+0xEC8` (`0x1412449D2–0x1412449E0`). After the mode-2 child show and conditional custom descriptor load, the branch reloads `+0xEC8` (`0x14124307C`) and calls `0x1416D4610(true)` (`0x141243088`) when non-null. The setter writes its Boolean argument to control byte `+0x1FF` at `0x1416D4620` and follows its state-notification path.

This is static evidence of a false → true state update for the cached EventChannelBtn control when the native branch executes. It is not proof of the visible ImageButton's event registration or that a click can reach this branch. The separate Lobby-root controls `NpcMatchModeChannelBtn` and `RainbowLeagueBtn` occupy `+0xEF0/+0xEF8`; they are not additional `SubLobbyFrame` children. See [Frontier §35](R188607_EventChannelBtn_Callback_Binding_Research_Frontier.md).
## 2026-12-26 — Qualification: state-byte write vs parent notification

`0x1416D4610` writes the supplied Boolean to control byte `+0x1FF` unconditionally at `0x1416D4620`. Its additional parent/child notification path is conditional: it first requires DWORD `[control+0x1F8] == 2`, then checks related parent/child pointers, parent DWORD `+0x48 == 4`, parent DWORD `+0x1F8 == 2`, and the related state byte before calling vtable slot `+0x168` (`0x1416D46A4–0x1416D46AB`). Runtime type and relationship values are unknown. Thus the EventChannelBtn false → true sequence proves the byte writes, but not that every setter invocation triggers a virtual notification or that the setter is a mouse click callback.

## 2026-12-26 — Selector descriptor correction: active 2025 Atelier / TypeID47 evidence found

The previous resource-absence statements in this report refer to Research revision `9be91d63932e102f3f6e887f44d81dd665279d94`. Rechecking latest Research `main` revision `b3d8e191e06aadc5932c1b74cd3066180571bceb` found `gui/lobby/lobbychanneldlgevent.gui`: a 33,946-byte `LobbyChannelDlgEvent` Dialog descriptor with 92 ImageButton records and two active `2025Atelier` records. The matching `script/eventchannellistinfo.txt` row is `2025Atelier,45,47`. The descriptor therefore exists in the current Research revision, and the catalogue TypeID47 row is cross-checked against an actual button name.

This supersedes only the old missing-descriptor/unknown-TypeID47-row conclusion. It does **not** close the visible ImageButton → native `CTRLobbyUI::onButtonClick` callback registration, determine which duplicate `2025Atelier` record is active at runtime, or prove the row callback invokes the TypeID47 factory/vtable slot +0x90. The filename capitalization differs from the Client literal and still needs installed-resource/runtime verification.

Research also contains `gui/framebase/main_frame.gui`, but its 10,391 decoded bytes do not contain `SubLobbyFrame` or `EventChannelBtn`; the Client statically resolves those children against Main_Frame. Treat this as a resource-version/overlay/runtime-tree mismatch to be captured, not as proof of a failed lookup.

Detailed evidence and offsets: [R188607_Lobby_Channel_Selector_Descriptor_Crosscheck.md](R188607_Lobby_Channel_Selector_Descriptor_Crosscheck.md). Native Trace §24 and Frontier §37 are the current technical continuation points. `GoToPark_169` remains separate from EventChannelBtn. No Server implementation, ACK, opcode, PartyType, LOGIN_OK, DB or runtime configuration was changed.


## 2026-12-26 — Selector catalogue parser field-boundary correction

The parser report's earlier claim that regex capture group 3 (`EVENT_CHANNEL_TYPE=47`) was converted by `atoi` into a native tree key is withdrawn. The exact binary trace now distinguishes the input regex from a later 0x18-byte downstream vector: result record 3 (`+0x48`) is copied/appended as string data; record 4 (`+0x60`) and record 5 (`+0x78`) conditionally feed two separate numeric tree-key paths only when the downstream record count is greater than 4 or 5 respectively. The first `atoi` call instruction is `0x141058248` (IAT `0x141C67320`); the second is `0x14105858C`.

The producer/meaning of downstream records 3–5 is unresolved. Neither numeric value is mapped to source-column `45` or `47`; the third CSV capture text `47` follows the string-handling path in the inspected trace. The source header still labels the third column `EVENT_CHANNEL_TYPE`, and independent TypeID47 factory support remains valid. Do not claim that 47 is a numeric tree key.

This correction does not change the already-proven Research descriptor evidence: two active `2025Atelier` ImageButton descriptors are present, but duplicate selection, row binding, visible callback registration, the selected-row callback, and installed resource resolution remain open. See [EventChannelListInfo Native Parser Trace](R188607_EventChannelListInfo_Native_Parser_Trace.md) §§3–6 and [Selector Descriptor Cross-Check](R188607_Lobby_Channel_Selector_Descriptor_Crosscheck.md) §8.


## 2026-12-26 — G01 selector catalogue native-key mapping confirmed

Helper `0x14008EBB0` maps logical match result `n` to absolute vector slot `n+2`; matcher `0x1400D7BB0` checks logical result0 against the whole input line. Thus slots3/4/5 are captures1/2/3. For `2025Atelier,45,47`, capture1 is control name, capture2 `45` is inserted into the first native tree, capture3 `47` is inserted into the second; source header labels capture3 `EVENT_CHANNEL_TYPE`.

This supersedes the prior statement that neither numeric key mapped to CSV fields. It still does not prove which duplicate ImageButton is hit-tested, that the selected-row callback executes, or that EventChannelBtn has a registered native click callback. Client resource key47 remains distinct from wire opcode47 and PartyType. No Server wire/DB implementation change was made.


## 2026-12-26 — G01 vector consumer / selected-name writer frontier

The EventChannelListInfo mapping and builder consumer are confirmed:
- order 45 is used to sort a temporary stack RB tree, which is flattened into a 0x28-byte vector of {TypeID, control-name};
- persistent TypeID tree is a separate object at catalogue +0x58;
- EventChannelBtn calls 0x1410620D0 at 0x141243039; it iterates the vector, resolves GUI child names, applies 0x141058C50, calls factory 0x141059330, and inserts a name-keyed association map through 0x141063960;
- EDX=1 enters a second phase that reads selected name from childContext+0x40, matches a name-map entry, copies the TypeID/control/name tuple via 0x141062ED0, calls dispatcher 0x141059540, and if AL=1 sets the matched control with 0x1416D4610(true).

**Next active G01 task:** find all xrefs to childContext+0x40 and identify the writer/producer. Follow the writer to the actual selector GUI event/command and connect that event to the hit-tested 2025Atelier ImageButton. Keep these as distinct proof edges: name-map population, selected-name producer, TypeID dispatcher, parent EventChannelBtn click registration, duplicate descriptor choice, installed resource resolver. Do not repeat Parser Index or Main_Frame root work. No Server opcode/ACK/DB changes and no live click/build test.


## 2026-12-27 — Selector row name dispatch reached; GUI binding still open

New Client disassembly closes an additional G01 native edge. In `CTRLobbyUI::onButtonClick`, the exact EventChannelBtn branch remains the child-page entry route (builder `0x1410620D0`, EDX=1). A separate dynamic route constructs the prefix `Event_`, checks it against the incoming control name, strips six bytes, and calls `0x1410629C0` with the remaining suffix and child context `[CTRLobbyUI+0x2C80]`.

The shared helper searches the child context name-map at `+0x20`, obtains TypeID and GUI control, calls `0x141059540`, and on success activates the control through `0x1416D4610(true)`, storing selected TypeID/control at `+0x30/+0x38`. A second caller path is the RTTI-confirmed `CTREventModeChannelUI` virtual method at slot `+0x28` (`0x141062F10`), which obtains a GUI control name from resolved object `+0x60` and passes it to the same helper.

**Correction:** `0x1410629C0` clears child-context `+0x40`; it does not write the incoming selection name there. The old `+0x40` writer task remains open but is not the only selector-row route.

Still unproven: whether the descriptor named `2025Atelier` produces `Event_2025Atelier`, whether the virtual callback is registered on the active descriptor, which duplicate descriptor is hit-tested, and whether the visible EventChannelBtn itself reaches the root callback. See [Callback-Binding Frontier §44](R188607_EventChannelBtn_Callback_Binding_Research_Frontier.md).

No Server handler/opcode/ACK/DB/configuration change. No build or live Client test.


## 2026-12-27 — Static selector-name binary acceptance

Added `tools/tests/r188607_event_selector_name_dispatch_acceptance.js`. It validates the exact Client SHA, PE mapping, Event_ prefix/suffix route, name-map TypeID/control offsets, dispatcher/control-state calls and CTREventModeChannelUI RTTI/vtable callback edge.

The script was run against the Library binary and passed **29 static checks**. It does not replace a live Client click test, Server build, or deployed integration test. See [Callback-Binding Frontier §44.5](R188607_EventChannelBtn_Callback_Binding_Research_Frontier.md).


## 2026-12-27 — CTREventModeChannelUI object creation and Lobby GUI load path

Further disassembly identifies the parent creation edge: `0x14122E845` allocates/initializes the CTREventModeChannelUI child object, installs vtable `0x141ED54B0`, and stores it under the parent object at `+0x10`. Parent callsite `0x14122E8C2` calls load method `0x141061BC0`; that method uses the resource path `gui\\lobby\\LobbyChannelDlgEvent.gui` at VA `0x141ED5480`.

This proves the static object-creation and resource-load call chain, not successful installed-package resolution or live UI rendering. Static regression script expanded to 34 checks and passed against the exact Client binary. See Frontier §44.6.

## 2026-12-27 — Configurable-parameter report cross-reference

Updated [Lobby Channel Selector Configurable Parameters §11.3/§11.6](R188607_Lobby_Channel_Selector_Configurable_Parameters.md) to reflect the new native `Event_` dispatch and CTREventModeChannelUI loader findings. No configurable field was discovered or changed; the report explicitly preserves the duplicate-descriptor, generated callback-name, installed-resource and live-click proof boundaries.


## 2026-12-27 — Root and child GUI resource records cross-checked

Research main revision `b3d8e191e06aadc5932c1b74cd3066180571bceb` contains two root `ImageButton / EventChannelBtn` records in `gui/lobby/lobby.gui` (Blob `e953f3c82345410055149b2c73b13e2387805e8d`, offsets 2,363 and 51,103) and two child `ImageButton / 2025Atelier` records in `gui/lobby/lobbychanneldlgevent.gui` (Blob `c6f99c6b7d252cec8d447a76006545c7e796928c`, offsets 19,207 and 33,651). A third root occurrence is the sprite filename `1024_EventChannelBtn02.png`, not a control.

The Resource-side records are confirmed; active duplicate, installed package identity, native pointer correlation and callback registration are not. No schedule/date/threshold/probability/fee/reward/server setting was discovered or changed. Static test: `tools/tests/r188607_lobby_eventchannel_resource_acceptance.js`.


## 2026-12-27 — Root EventChannelBtn separated from Event_ and GoToPark

New root evidence: `CTRLobbyUI::onButtonClick` is the CTRLobbyUI vtable slot `+0x28` and contains a dedicated exact-name branch for `EventChannelBtn`. The root control lookup method at vtable slot `+0x80` resolves `SubLobbyFrame/EventChannelBtn` and stores its pointer at `+0xEC8`. The dedicated branch applies the unknown state gate `[this+0xF40] == 9`; otherwise it activates the selector wrapper (mode 2) and builds the child TypeID selector (mode 1).

Keep three routes distinct:
- `EventChannelBtn`: exact root control name, dedicated CTRLobbyUI branch, selector wrapper/build path.
- `Event_` prefix: separate six-byte prefix/suffix route to the child name-map helper.
- `GoToPark_169`: separate Park control; not part of this Event Channel entry path.

Both CTRLobbyUI and CTREventModeChannelUI callbacks occupy generic listener slot `+0x28`, but the per-control listener-vector insertion writer and live dispatch remain open. Do not merge TypeID 47 with PartyType 148/149 or raw opcode 47.


## 20. 2026-12-28 — Event Page root-cause path: raw193 setting gate

This milestone changes the investigation priority from general UI factory ownership to the first deterministic Type47 activation prerequisites.

### Evidence and finding

The R188607 Type47 activation path has two independent gates before it issues its activation-time requests:

1. The Client's ServerSetting map must expose `useCompetitionEvent` with parsed value 34. The Client static path reads the setting from the map rooted at `CNetClientManager+0x93C8`; the Type47 comparison calls `atoi(value_string)` and requires 34. The raw193 ServerSetting packet populates this map.
2. The independent PartyType gate reads `CNetClientManager+0x9788` and accepts only 148 or 149. The value is initialized through the LOGIN_OK parser (current Server deliberately leaves that slot zero) and can then be written by PartyUserInfo / successful PartyJoin ACK. Server login derives its effective value from `usp_login.partyType`, with a positive latest `UserCompetitionEventPartyInfo.fdPartyType` as an override.

The first gate exposed a concrete missing-default defect in Server source. Before the change, `ServerSettingHolder.LoadServerSettingInfo` seeded `competitionEventOn=true` as a separate Server-only boolean but had no fallback for the Client-visible `useCompetitionEvent` key. `BuildClientSettingPacket` excludes `OnlyServerSetting=true` rows; `LoadDBInfo` sets the Server-side integer only when the key is present. Thus a DB with no row cannot produce the Client's required event type 34 through raw193.

### Narrow implementation applied

`AgentServer/AgentServer.Holders/ServerSettingHolder.cs` now adds `useCompetitionEvent=34` to the in-memory settings list only when:
- the selected runtime profile is exactly R188607; and
- no case-insensitive `useCompetitionEvent` row was loaded from the database.

The synthetic entry is Client-visible (`OnlyServerSetting=false`) so it is included in raw193 and is subsequently parsed by `LoadDBInfo`. It is intentionally memory-only rather than inserted into the shared settings database; this avoids persisting an R188607-specific default that a later R187237 runtime could accidentally inherit. Any existing row—including its value and visibility setting—wins unchanged. `competitionEventOn` remains a separate Server-side default. No PartyType, LOGIN_OK field, DB row, shared opcode map, or generic ACK was changed.

### Acceptance and remaining proof

Updated `tools/tests/r188607_type47_gate_source_order_acceptance.js` to assert:
- profile is R188607 before applying the fallback;
- the default is missing-key-only and Client-visible;
- the fallback stays memory-only;
- it is added before the raw193 packet is built and before `LoadDBInfo`;
- `competitionEventOn` remains separate;
- the Client value 34/raw193 gate and PartyType gate remain independent; and
- login packet order and the current PartyType source resolution remain unchanged.

The exact test body was executed in the Functions V8 runtime using GitHub-read source and report contents from one branch snapshot. **PASS — source-level JavaScript assertions.** This is not Node CLI, GitHub Actions, C# compilation, a deployed DB query, Server startup, or a live Client test.

### Current proof boundary

The code defect is established for a missing `useCompetitionEvent` row. Whether it is the cause in the user's current running instance remains conditional until the actual diagnostic output is captured:
- `state=Missing` before the fallback indicates the previous process would not have serialized the key;
- an existing `state=ServerOnly` row is deliberately preserved and will still be omitted from raw193;
- an existing Client-visible value other than 34 is deliberately preserved and will fail the Type47 setting comparison;
- `state=ClientVisible value=34` is necessary but does not prove Client receipt/parser completion or the independent PartyType gate.

The next test must correlate `TraceR188607Type47ServerSetting`, PartyType resolution/send logs, raw193 receipt/Client map completion, and whether Type47 activation emits raw2169 inner2/theme23 plus raw2170 command4. If both gates are met but Event Page remains blank, move directly to those activation-time responses and their Client parsers; do not restart broad GUI factory research. See [R188607_Type47_Gate_Configurable_Parameters.md](R188607_Type47_Gate_Configurable_Parameters.md) §9.


## 21. 2026-12-28 — Type47 root GUI resource closure and first remaining gate

This pass checked the referenced Atelier Lobby GUI and every file reference encoded inside it against the complete latest Research repository tree. The purpose was to test the specific `CTRUserInterface::loadGUI` failure path, not to reopen generic factory research.

### Root GUI and nested GUI dependencies

Research repository `Vaelith7K/TalesRunner-R188607-Server-Research`, main revision `b3d8e191e06aadc5932c1b74cd3066180571bceb`; recursive tree is complete (14,745 entries, `truncated=false`).

| Resource | Blob SHA | Size | Result |
|---|---|---:|---|
| `gui3/2025_atelier/lobby/2025_atelier_lobby.gui` | `5282d6ebec169a4de6b76452642d3c81837b2216` | 16,238 bytes | Present; exact Type47 constructor root resource |
| `gui3/2024_nightmare/lobby/2024_nightmare_lobby_sylinderdlg.gui` | `78d0867e7c3b1492b8a81325bb0159a7675cb177` | 2,567 bytes | Present; referenced by root Sylinder SubDlgRoute |
| `gui3/2024_nightmare/lobby/2024_nightmare_selectmodedlg.gui` | `e753f98f9fe5a4f1c8c0e88cbe96a884b562ab99` | 27,648 bytes | Present; referenced by root SelectMode SubDlgRoute |
| `gui/total/1024_baseframe02.png` | `0b0e9062d0b720399f7f40721b947a4ddfefbd8a` | 1,398,228 bytes | Present; root GUI shared frame dependency |

The root GUI references six 2025 Atelier image assets, all present in the same Research revision:

| Image | Blob SHA | Size |
|---|---|---:|
| `2025_atelier_lobby_btn01.png` | `809ce9a22335231c65bc56c9df8d1c4054f2fef9` | 1,048,704 bytes |
| `2025_atelier_lobby_btn02.png` | `0eb788da12751ee2f489160535a30ea1a694bd10` | 1,048,704 bytes |
| `2025_atelier_lobby_base01.png` | `15e53fa4f9f08e071ea7763b49a99fe64a9bbd81` | 4,194,432 bytes |
| `2025_atelier_lobby_base02.png` | `cf3e794453c47e7ace886370f11801808bc65092` | 4,194,432 bytes |
| `2025_atelier_ef01.png` | `93ab8495671fa0ece444f9238e47674ccf8f7c57` | 4,194,432 bytes |
| `2025_atelier_ef02.png` | `510a02c3767c7b564393e57524ffaf43d1965c9e` | 4,194,432 bytes |

A byte-string scan of the 16,238-byte root identified 31 resource-reference occurrences. Every occurrence resolves case-insensitively to a tracked file in the complete Research tree. The GUI declares the expected Lobby controls including `MissionBtn`, `CollectionBtn`, `SeasonPassBtn`, `ExchangeBtn`, `AuctionAdmitBtn`, `AuctionResultBtn` and `LotteryBtn`.

**Correction to older resource note in §13:** that earlier Research snapshot was reported as missing `gui/Total/1024_BaseFrame02.png`. The latest complete Research main tree contains the file (listed above). The historical absence statement is superseded by this revision-verified result. This checks the Research repository only; it does not prove the user's installed Client package has the same CPK contents or that its loader returned a non-null root.

### Local Type47 gate implications

The current Client source evidence remains:
1. PartyType comparison at `0x140D3F510` reads `CNetClientManager+0x9788` and accepts only 148/149.
2. After that comparison, `loadGUI` is called for `gui3/2025_Atelier/Lobby/2025_Atelier_Lobby.gui`; an explicit null return takes the early exit before child setup.
3. If the root loads, the second predicate `0x140D3FFF0` checks the root pointer and bit 1 at root `+0x18`.
4. §§16–17 establish that the ordinary new-object Dialog factory path sets bit `0x2` in the base constructor before registry insertion; the Atelier root descriptor has no parent reuse key. No evidence in this pass justifies patching that bit or the generic factory.
5. The Client Type47 activation method submits raw2169 Group23 and raw2170 command4 only after its local gates pass.

Therefore, there is no new source-level reason to attribute the blank Event Page to a missing Atelier root GUI or missing referenced root assets in the current Research snapshot. The next discriminator remains the actual account/session PartyType and Client-side `loadGUI` result, not speculative Server ACKs.

### Additional Server diagnostic provenance

The ServerSetting raw193 log now distinguishes:
- `source=R188607RuntimeDefault` — no DB row existed and the memory-only fallback was added;
- `source=DatabaseRow` — a DB-loaded row existed and its configured value/visibility was preserved.

Details: [R188607_Type47_Gate_Configurable_Parameters.md](R188607_Type47_Gate_Configurable_Parameters.md) §§9–10. The static acceptance was extended to check this source provenance and passed at the current snapshot.

### Proof boundary and next step

Confirmed:
- The latest Research tree contains the Type47 root GUI, its two nested GUI dependencies, all seven referenced image assets including BaseFrame, and the expected event control names.
- The ordinary Dialog constructor sets the Type47 root's required bit before registration.
- The raw2169/raw2170 activation requests are feature-data requests, not a proven parent-page render ACK.
- Server setting diagnostics can now identify whether raw193's effective Type47 value came from the DB or the R188607 runtime fallback.

Still unknown:
- Actual `usp_login.partyType` value for the user's account.
- Whether the latest persisted `UserCompetitionEventPartyInfo.fdPartyType` row overrides it, and the effective result.
- Whether the Type47 selector click actually invokes Type47 activation in the installed Client.
- Whether the installed Client's `loadGUI` returns a valid root or logs `CTRUserInterface::loadGUI failed!`.
- Whether the Client's final `CNetClientManager+0x9788` value is 148 or 149 at activation time.

The next live test should use one connection/session and correlate:
`TraceR188607Type47ServerSetting` (including `source`), `R188607 Type47 PartyType resolution`, `R188607 Type47 gate context queued`, any Client `loadGUI` failure message, and whether raw2170 command4 is emitted. If command4 appears, the two Type47 activation guards passed; investigate subsequent feature data only if it is the reported blank component. If command4 does not appear, do not infer which gate failed without the PartyType and Client-load evidence.

No generic factory, shared opcode, generic ACK, LOGIN_OK byte, PartyType value, database row, or non-G01 implementation was changed in this resource audit. No Windows build, Actions run, deployed DB query or live Client test was performed.


## 22. 2026-12-28 — G01 regression matrix after root-cause refocus

The eight G01-focused acceptance scripts were executed against GitHub source/report files fetched from the same exact branch snapshot:

- Branch: `work/r187237-room-inner-opcode-compat`
- Snapshot HEAD: `e167cfa664cd24e219a1f41e9d4b5a6d82c269e1`

| Acceptance test | Blob SHA at test snapshot | Result |
|---|---|---|
| `tools/tests/r188607_type47_gate_source_order_acceptance.js` | `d4f80fa5e25b25a89001f0f4e805265c8af65ad7` | PASS |
| `tools/tests/r188607_itemcollection_group23_type187_acceptance.js` | `6625b3eacfc245696d0dfaf9c471fd001fba350a` | PASS |
| `tools/tests/r188607_tr_auction_raw_dispatch_acceptance.js` | `a3bcc3f5116f7b9dd42cee0ee1e7f35284478973` | PASS |
| `tools/tests/r188607_event_channel_capture_acceptance.js` | `83ad372e5a9b08ca09459b331e10514befaff886` | PASS |
| `tools/tests/r188607_eventchannelbtn_selector_evidence_acceptance.js` | `1134c442c7868eb47b5368c4a48dc7e775baca66` | PASS |
| `tools/tests/r188607_pointgathering_raw_dispatch_acceptance.js` | `56f5917caf0086975c9317d9ecffe872c8333dc9` | PASS |
| `tools/tests/r188607_myatelier_itemcollection_reward_capture_acceptance.js` | `4dec6f916c28d7ec967b7bc07083b00243161380` | PASS |
| `tools/tests/r188607_tr_auction_server_clock_domain_acceptance.js` | `190b5f06a5c2509263b4e9a701e097abdb1770fe` | PASS |

**Execution method:** each exact JavaScript test body was evaluated in the Functions V8 runtime. Test files and dependencies were fetched from the same GitHub branch HEAD and supplied through an in-memory `fs/path` shim. This is source-level assertion execution only.

**Not performed:** Node CLI, GitHub Actions, Windows/C# build, deployed Database query, AgentServer process startup, Client memory inspection, runtime packet capture, or live R188607 click test. The selector acceptance is a static report/source-boundary guard; PASS does not prove that the visible GUI click or Type47 activation works in the installed Client.

### What this matrix establishes

- The raw193 missing-key runtime fallback remains R188607-scoped, memory-only, Client-visible and missing-key-only.
- The setting-source diagnostic and PartyType/login source-order guards remain consistent.
- Existing Group23→CollectionType187 dispatch remains covered.
- TR Auction raw2170 remains isolated from legacy Thank Offering; no guessed Auction ACK is enabled.
- EventChannelRenewal raw capture, PointGathering capture, My Atelier reward capture and Server-time-domain source guards remain intact.
- The selector evidence guard now checks the latest Frontier/Continuity/Next Tasks wording and keeps unresolved input-registration and row-selection edges explicit.

### Root-cause status remains conditional

The source-level missing-key branch is addressed, but the user's deployed DB may have an existing ServerOnly or wrong-value row, and the actual effective PartyType is still unknown. The Atelier root GUI and its referenced resources are present in Research, but installed CPK parity and runtime `loadGUI` success remain unverified.

Continue with one correlated R188607 login/activation session: capture `TraceR188607Type47ServerSetting` including `source`, PartyType resolution and PartyUserInfo send logs, Client `CTRUserInterface::loadGUI failed!` output if any, and raw2170 command4. A same-session command4 capture proves that Type47 passed its local activation gates and reached the feature-request stage; absence alone is inconclusive.
