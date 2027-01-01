# R188607 2025 Atelier Type47 — Feature Request Matrix

- Date: 2026-12-21
- Client Profile: R188607
- Client SHA-256: `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`
- Server branch: `work/r187237-room-inner-opcode-compat`
- Primary route report: `R188607_Lobby_Event_Control_Separation_Type47.md`

## Ground rules

The native `CTRLobbyUI::onButtonClick` exact-name branch for `EventChannelBtn` statically activates/shows `gui\\lobby\\LobbyChannelDlgEvent.gui`. The latest Research revision now contains that selector descriptor, including active `2025Atelier` ImageButton records, and `eventchannellistinfo.txt` contains `2025Atelier,45,47` (EVENT_CHANNEL_TYPE 47). The earlier missing-resource note was based on an older Research snapshot and is superseded by [the descriptor cross-check](R188607_Lobby_Channel_Selector_Descriptor_Crosscheck.md). The visible ImageButton callback registration, active duplicate/region, and selected-row callback to the TypeID47 factory remain unproven. The Client factory supports TypeID47 → `CTRWinterChannel2025Dlg`; these static facts do not establish an end-to-end visible click path.

Once Type47 activation method `0x14016CCC0` is reached, its own Client-side gate is the strict PartyType comparison `147 < CNetClientManager+0x9788 < 150` (values 148 and 149 pass), followed by the loaded-root pointer/state predicates. Only after those local predicates pass does the method send the two-request initialization burst below. This PartyType gate is not a `TeamIndex` check. The separate resource field `TeamIndex1=148` in `script/eventchannel/eventchannelgameroomui.data` configures the 2025 Atelier room UI entry and is not the operand of the Type47 PartyType comparator. Full value/source/impact provenance is in [Type47 Gate Configurable Parameters](R188607_Type47_Gate_Configurable_Parameters.md).

These two sends belong to the Type47 activation method itself; they are separate from subsequent click actions on AuctionBtn, AuctionResultBtn, ArtDrawingBtn or other controls. Every row is treated as a separate action path.

Keep `GoToPark_169`, `AuctionBtn`, `AuctionAdmitBtn`, `AuctionResultBtn`, `ArtDrawingBtn`, `SeasonPassBtn`, `ExchangeBtn`, `CollectionBtn`, `MyAtelierBtn`, `MissionBtn`, `LotteryBtn` and `PawnShopBtn` distinct.

## Feature matrix

| Control / action | Proven Client path | Wire contract proven | Server status |
|---|---|---|---|
| Type47 dialog activation (`CTRWinterChannel2025Dlg` vtable slot +8, method `0x14016CCC0`) | After the PartyType comparison and loaded-root pointer/state predicates pass, method activation calls request builders `0x1407592B0` then `0x140759B70` | First raw 2169 / ItemCollection inner2 / theme23 / flag0; second raw 2170 / TR Auction nested command4 (GetAuctionInfo), no args. The optional preceding child lookup can be null and still branches to the ItemCollection builder; both requests are on the activation path | Raw 2169 uses existing ItemCollection handler/serializer; raw 2170 is captured by `TRAuctionR188607Handle` without ACK until Auction response/data semantics are grounded |
| `MissionBtn` | Active root GUI control; child dispatcher `0x14016F6C0` matches at `0x14016F841`, creates the page at controller +0x248 with ctor `0x14020FD30`, then initializer `0x14020FF90` | Initializer calls builder `0x140756F00` at `0x14021085D`: outer raw2184 / PointGathering nested command0 / Int32 argument0=0 | R188607 capture-only route `PointGatheringR188607Handle`; command0→ACK1 parser layout is documented, but row field meanings/data source remain open |
| `Mission RewardBtn` (Reward dialog child) | Mission page secondary interface vtable `0x141CE54D8` slot +0x28 → dispatcher `0x140211CD0`; compares child name `RewardBtn`, reads `rewardPoint` property, and calls builder `0x140757410` at `0x14021204A` | Raw2184 / nested command5 / Int32 arg0=Mission-configured PGNum from page object +0x1A0 / Int32 arg1=integer property `rewardPoint`; incoming selector5 parser exists but is not yet proven to be this request's ACK | Capture-only handler now records both args; expected response remains unknown; rewardPoint semantics, result callback pairing, Server catalogue/transaction remain unresolved |
| `Mission row GetBtn / AllGetBtn` | Row callback `0x14020FC10` reads row key at +0x08; AllGetBtn dispatcher `0x14021205C` loops ten row subobjects and helper `0x14020FAB0` sends only when keyed Client state is 2 | Outer raw370 (`0x0172`), body Int32 9 + Int32 row key; generic sender `0x1407015D0` writes the opcode at `0x140701898` | Candidate R188607 map raw370→logical733 reaches existing Mission reward handler only through broad mapping today; explicit RX/TX approval remains absent; kind9 hydration / failed ACK / stored-procedure transaction are unresolved |
| `LotteryBtn` | Client child dispatcher has a branch at `0x14016F8BB` and calls lottery page initializer `0x1402248C0` from controller +0x250; its separate initializer callsite `0x14022523E` invokes the cmd0 builder | Sender at `0x14022523E` emits raw2184 / nested command0 / Int32 argument0=0. However the current packed root GUI contains the string `//LotteryBtn`, so active reachability from this root resource is not proven | Same capture-only handler; don't assume this button is visible/enabled in the shipped root GUI; no invented Lottery ACK |
| `AuctionResultBtn` | Dispatcher branch at `0x14016FFAA` builds command and submits at `0x1406E8F90` | Outer raw 2170 TR Auction; nested command 6 (AttendanceResult); no arguments; expected nested ACK 7 | R188607 raw-2170 capture-only route `TRAuctionR188607Handle`; ACK semantics/data source pending |
| `ArtDrawingBtn` | Creates `CTRWinter2025CombinationShop`; `0x140166860` loads `atelier_combinationshop.data` and gates on `+0x260==1`. Resource confirms `COLLECTION_TYPE=1`. Callsite `0x140166968` invokes `0x1407592B0` with arg23/flag0 | Client writes outer opcode 2169 directly to packet buffer; R188607 receives raw2169 → logical2177 `ItemCollection_PROTOCOL`; nested inner2 / theme23 / flag0 | Existing `LobbyHandle.Handle_ItemCollectionProtocol` reads inner2/theme23, leaves the trailing one-byte flag unused, and serves the theme-value ACK through `CountOwnedCollectionTheme(userNum,23)`. No extra handler needed |
| `AuctionBtn` | Actual command string at VA `0x141EC2D98`; dispatcher `0x140FC41DC` compares it inside `0x140FC3BF0..0x140FC5EDD`. It checks `AuctionIsUse` (default `false`) through `0x140C8A500`, then creates/reuses the local Auction controller via `0x140C89460` | Local UI/controller open only; no direct TR Auction request builder in this branch. Type47 activation already sends GetAuctionInfo (raw2170/cmd4). Later Bidding/Ready/Confirm sub-actions remain open | No new Server behavior; preserve activation-time TR Auction capture for cmd4 |
| `AuctionAdmitBtn` → popup `buyBtn` | `AuctionAdmitBtn` opens Atelier AuctionReadyPopup and registers callback `0x140170D20` under child name `buyBtn` via `0x140181800` | Clicking popup `buyBtn` sends raw2170 / TR Auction nested command10 (AuctionRegist) / no arguments; expected nested ACK11 | Captured by `TRAuctionR188607Handle`; response/DB contract still pending |
| `BiddingBtn` → Bidding subdialog `buyBtn` | BiddingBtn handler `0x140185E70` registers a separate `buyBtn` callback `0x140189D10` under owner +0x2B0 at `0x1401863B9` | Clicking this `buyBtn` calls `request_AuctionJoin` builder `0x140759C90`: raw2170 / nested command12 / two Int32 args from context +0xE0 and +0xEC; expected nested ACK13 | Captured by `TRAuctionR188607Handle`; argument semantics and DB/response contract pending |
| `SeasonPassBtn` | Root dispatcher branch at `0x14016F8FD` invokes the V2 page method `0x1401E4A40`; page initialization calls sender `0x14075A410` at `0x1401E55CE` | Sends raw1199 with empty application body. Existing parser/Server route: raw1199→logical1805 UserInfo request; logical1723→raw1330 UserInfo ACK | Existing `CompetitionEventHandle.Handle_NewSeasonPassUserInfo` route and serializer cover the zero-subCount base layout; DB flag bytes and non-empty subrecords remain data-validation risks |
| `ExchangeBtn` | Child dispatcher match at `0x1401700A4` looks up generic UI-manager key `0x4E2A` and invokes that object's vtable +8 with global context value at `0x142A92BD8` | No direct network packet builder/send at this dispatch edge. Research resource `2025_atelier_exchange.gui` has SellBtn, SalesTableBtn, SearchBtn and RefreshBtn, but the root-to-resource/controller binding is not proven | Keep separate from raw2168 Stock Exchange and raw2170 TR Auction; controller target, child callbacks and persistence remain open |
| `CollectionBtn` | Root branch at `0x14016F991` resolves the distinct controller at owner +0x268 and calls opener `0x140202880` with global context `0x142A92BD8`; its GUI resource is `2025_atelier_collection_base.gui` (BundleBtn/CategoryBtn) | The opener-to-ItemCollection vtable call edge is not proven; do not reuse the My Atelier request timing as proof for CollectionBtn | Existing Group21/23 ItemCollection theme-value response is available for a confirmed inner2 request; CollectionBtn's emitted group/action remains open |
| `MyAtelierBtn` → main My Atelier page | Opens main controller `0x14016A160`; config `atelier_myateliercollectiondata.data` loads `CollectionGroup=23`, `CollectionType=187`, `GetRewardIndividual=true`. Vtable +0xB0 method `0x1401FEA30` calls the ItemCollection builder with the group from +0x26D4 | ItemCollection raw2169 inner2 / theme23 / flag0 when that vtable method is invoked. Exact open-time call edge still needs timing confirmation | Existing theme-value ACK path handles Group23 read. No additional query handler needed |

- **AuctionBtn click is now traced:** it is not a packet request; it gates controller creation on Client setting `AuctionIsUse` (default false) and initializes a local Auction UI controller. The prior `0x14016DF18` reference is `AuctionBtnDis`, the disabled-state name, not the command string. The automatic Type47 activation-time raw2170/cmd4 GetAuctionInfo remains the data request.

## Server protocol split already committed

### ItemCollection — raw 2169

- R188607 opcode manifest mapping remains raw 2169 → logical 2177, ItemCollection_PROTOCOL; the shared opcode table is unchanged.
- For R188607, ClientConnection intercepts the exact raw2169 / inner2 / Group23 / flag0 frame in MyAtelierGroup23R188607Handle before the Group21 adapter, the separate inner6 claim capture, and the generic logical switch. The packet is 12 bytes including the two-byte outer opcode and trailing sequence byte.
- The Client resource crosswalk is CollectionGroup=23 → CollectionType=187. The dedicated handler counts COUNT(DISTINCT i.fdID) among owned active rows in essenitem_collectionrenewal_itemlist, then reuses PackedItemCollectionValueAck (inner5 / status0 / value). Invalid user identity or a database query failure withholds the ACK; a successful empty result returns zero.
- Both Type47 activation and the ArtDrawing controller call the same builder 0x1407592B0 with Group23 / flag0. Because the wire body is identical, the Server cannot distinguish these two origins from this packet alone; both receive the same Group23 → CollectionType187 read behavior.
- Group21 is a separate R188607 adapter mapping CollectionGroup21 → CollectionType175. My Atelier individual reward is a different inner6 request and remains capture-only pending its row/reward/transaction contract.
- The generic LobbyHandle.Handle_ItemCollectionProtocol theme-value path remains for unmatched themes/groups and other profiles; this exact Group23 frame no longer uses that generic query. Detailed provenance and ACK parser proof: R188607_PointGathering_Configurable_Parameters.md §§10,12,14 and R188607_Lobby_Event_Control_Separation_Type47.md §§2026-12-22–23.
### TR Auction — raw 2170
- **AuctionJoin source is proven:** BiddingBtn handler registers its own subdialog `buyBtn` callback `0x140189D10`; the callback conditionally sends `request_AuctionJoin` raw2170/cmd12 with two Int32 args from +0xE0/+0xEC (expected ACK13). This is distinct from ReadyPopup buyBtn AuctionRegist cmd10/no args.
- **AuctionRegist source is proven:** AuctionAdmitBtn opens ReadyPopup and registers child `buyBtn` with callback `0x140170D20`; the callback writes outer2170/nested10, sends no args, and submits to the network manager. Expected nested ACK is11. This is separate from activation-time cmd4 and AuctionResultBtn cmd6.

- Client uses raw outer 2170 for nested TR Auction.
- R188607 Server legacy mapping uses raw 2162 → logical 2170 for Thank Offering. Do not change this map or capture raw2162.
- `TRAuctionR188607Handle` intercepts only raw 2170 under ProfileId R188607, before the shared logical switch. It logs nested command, expected ACK command, argument-byte count and packet bytes; it deliberately sends no ACK until response and DB semantics are proven.
- Confirmed nested pairs: 4→5 GetAuctionInfo; 6→7 AttendanceResult; 8→9 GetRewarded; 10→11 Register; 12→13 Join (two Int32 arguments); 14→15 Unregister.

### PointGathering — raw 2184

- MissionBtn and LotteryBtn send outer raw 2184, nested command 0 and Int32 argument 0.
- The Client receive dispatcher routes response command 1 to a nested parser that reads list/count structures and builds 0x58-byte records. Field meanings and authoritative Server data source remain unresolved.
- Other named Client request builders have been observed for nested commands 2, 5, 7 and 9 with different argument widths, but their business semantics are not yet assigned.
- `PointGatheringR188607Handle` intercepts raw 2184 only for R188607, logs body shape and sends no ACK. Do not substitute the separate PointGathering MyInfo raw 1425/1684 or Competition Event team-point raw 1826/1632.

## Client resource caveat — PGNum 87

R188607 PPv2 selects `PGNum=87`. Client `essenpointgathering.txt` row 87 is “Atelier Event Lottery Board”, but `fdUsing=false` and the resource period ended 2026-02-11 06:00:00. Step rewards for PGNum 87 use thresholds 50–600 and reward groups 12345–12355. This is static Client data only; it does not prove live Server DB rows or justify forcing the expired event on.

## Immediate next work

1. Root AuctionBtn is a local AuctionIsUse-gated controller open. Bidding subdialog buyBtn → AuctionJoin cmd12 is source-traced; resolve opaque +0xE0/+0xEC argument semantics and register/join DB transaction/status mapping. Continue CloseBtn/popup children, then SeasonPassBtn and ExchangeBtn virtual/controller targets, CollectionBtn click-to-vtable timing, and ArtDrawing Category/Bundle/Action subcontrols. MyAtelier individual reward inner6 is now capture-only pending DB/ACK contract.
2. Trace the SeasonPass controller virtual callbacks and the Exchange generic-controller target.
3. Resolve the CollectionBtn click-to-vtable edge; MyAtelier GetBtn raw2169/inner6 is already intercepted, so focus there on reward data/transaction/ACK7 rather than another outbound route. Then trace ArtDrawing Category/Bundle/Action beyond the Group23 query.
4. Resolve raw2184 ACK row semantics, Server DB owner and expiry rules before implementing response rows/rewards.
5. Resolve raw2170 TR Auction ACK payloads and current R188607 persistence/data source before enabling Auction feature responses.

## Verification boundary

- Static Client binary/resource and Server source inspection only.
- Type47 activation-time raw2169 inner2/theme23 and raw2170 command4 requests are confirmed at callsites `0x14016D06F` and `0x14016D07C` inside activation method `0x14016CCC0`; these callsites prove the method's post-gate request burst, not the unresolved visible EventChannelBtn → selector-row → TypeID47 invocation edge.
- The activation gate reads Client manager +0x9788 and accepts PartyType 148 or 149 (strict bounds 147/150), then checks the loaded GUI root pointer/state. `TeamIndex1=148` in the separate room UI resource is not the gate operand. See `R188607_Type47_Gate_Configurable_Parameters.md` §§1–4.

- The TR Auction and PointGathering capture handlers are profile-guarded and added to `AgentServer.csproj`.
- Static acceptance scripts exist for raw2170/raw2184 and ItemCollection route compatibility; they were not executed.
- No Release build, database runtime test or live Client test has been performed.

### ArtDrawing → ItemCollection raw2169 / logical2177

- R188607 resource `script/eventchannel/winter2025/atelier_combinationshop.data` confirms `COLLECTION_TYPE=1` for ArtDrawing. The controller gate `+0x260==1` therefore passes for this resource configuration.
- Native callsite `0x140166968` and Type47 activation callsite `0x14016D06F` both call builder `0x1407592B0` with `edx=23`, `r8d=0`. Builder `0x1406BB240` writes UInt16 opcode2169 directly to the outgoing packet buffer; `0x1406E8F90` and queue helper `0x1407DD820` preserve the packet bytes in the observed enqueue path. No transform to raw2161 was found.
- R188607 opcode mapping: raw2169 → logical2177 `ItemCollection_PROTOCOL`. Keep raw2161 → logical2169 `TalesMarble_PROTOCOL` as a separate route; it is not the wire opcode used by this builder.
- Request body after the outer opcode: Int32 inner=2, Int32 theme=23, byte flag=0. `ClientConnection` resolves raw2169 to logical2177 and dispatches to `LobbyHandle.Handle_ItemCollectionProtocol`. The handler reads inner/theme, leaves the trailing byte unused, and for theme23 reaches the existing `CountOwnedCollectionTheme` → `PackedItemCollectionValueAck` path.
- This confirms that the pre-existing ItemCollection handler supports the ArtDrawing request shape; do not add a separate TalesMarble or DiceBoard handler for this action. The legacy `DiceBoardHandle.Handle_DiceBoard_FillGauge` path applies to logical TalesMarble and is not reached by raw2169.

### My Atelier individual reward action — raw ItemCollection 2169 / request 6, ACK 7

- Client resource `script/eventchannel/winter2025/atelier_myateliercollectiondata.data` sets `CollectionGroup=23`, `GetRewardIndividual=true`, `DefaultTab=1`, and TabData entry 1 with `CollectionType=187`. It loads `2025_Atelier_MyAtelier.gui`, `..._ItemDlg.gui`, and `..._RewardDlg.gui`.
- Main My Atelier controller is created by `MyAtelierBtn` through factory `0x140169A20` and initialized by `0x14016A160`. Main vtable `0x141CD9F70` includes request wrapper +0xB0 → `0x1401FEA30`; it reads the group identifier stored at object +0x26D4 and calls the shared ItemCollection builder `0x1407592B0` with flag 0. The resource loader populates +0x26D4 from `CollectionGroup=23`. This is the Group23 read/query path; exact timing relative to the top-level main-page open remains a separate call-edge check.
- The My Atelier `GetBtn` command is handled by dispatcher `0x1401FEA60`. It accepts the action only when byte `[object+0x2718] == 0`; the selected row's opaque DWORD is stored in +0x2748 by writer `0x1401FF56E` from `[row+0x80]`. The GetBtn branch calls builder `0x140759480` with `edx=[object+0x2748]`, second Int32 arg 0 and byte flag 1.
- Builder `0x140759480` writes outer raw opcode 2169 directly to the outgoing packet and nested ItemCollection command 6, followed by two Int32 arguments and one byte flag. The selected-row argument remains opaque; it is not yet proven to be ItemNum, ItemDescNum or reward ID. The observed packet shape is command(4)+arg0(4)+arg1(4)+flag(1) = 13 body bytes (excluding 2-byte outer opcode and trailing sequence byte).
- The R188607 Client ItemCollection receive dispatcher recognizes nested response command 7 and routes it to parser `0x1407BCAE0`. The parser reads status Int32; on success it reads count Int32 followed by `count` pairs of Int32 values. It calls handler slot +0x3310 for one pair and +0x3318 for a multi-pair result. This is the `EVENT_REWARD_ACK` parser for the My Atelier individual-reward action. Do not label it `EAT_MAP_ITEM_ACK`; that is a separate similarly named protocol string.
- Existing Server `LobbyHandle.Handle_ItemCollectionProtocol` has branches for month reward inner4, aggregate/theme reads, and generic nonzero-theme value responses. It has no correct inner6→inner7 claim implementation: letting inner6 fall through would answer with generic ACK5 and is incompatible with the Client's ACK7 parser.
- **Server guard committed:** `ItemCollectionR188607Handle` intercepts only R188607 raw2169 / nested command6 before the common ItemCollection switch, records both opaque args, flag and body shape, then consumes without ACK. It prevents the wrong generic ACK5 from being returned. The adapter is included in `AgentServer.csproj`; `tools/tests/r188607_myatelier_itemcollection_reward_capture_acceptance.js` adds source-acceptance checks.
- **Unresolved before enabling reward claims:** authoritative R188607 source/table/procedure for CollectionType187 individual rewards; meaning of selected-row +0x80 DWORD and second arg0; status/result semantics and source of ACK7 count/pairs; atomic reward grant / duplicate-claim protection. No DB transaction, item grant or ACK body has been invented.

### Atelier ItemCollection refresh callback — Group 21

- `CTRWinterChannel2025Dlg` callback `OnRecvContentsMileageReceiveReward` and `onRecvMissionGiveRewardOK` both call `0x1407592B0` with theme21/flag0. This is a post-notification refresh request: ItemCollection raw2169 / inner2 / theme21 / flag0.
- Resource metadata assigns Group21 to Atelier Collection Category/CollectionType175. The current Server theme-value handler already routes nonzero theme21 through `CountOwnedCollectionTheme(userNum,21)` and the existing value ACK; it is separate from My Atelier's configured Group23 and from the inner6 individual reward action.


### 2026-12-22 PointGathering resource-ID distinction
- The Client main catalogue contains PGNum82 (2025 Tales Atelier lottery board 1), enabled through 2026-12-22 07:00, and PGNum87 (Atelier Event Lottery Board), disabled/expired at 2026-02-11 06:00. They are separate resource records and their reward tables must not be mixed.
- The PPv2 path already traced for this Type47 UI selects PGNum87. The enabled PGNum82 row does not change that proven selection and must not be substituted into MissionBtn/LotteryBtn command0 or used to justify forcing PGNum87 on.
- See `R188607_PointGathering_Client_Resource_Crosscheck.md` §6. Static Client resource evidence only; actual runtime resource selection/server schedule remains unverified.


## 2026-12-22 root-control follow-through and Event Mission wire-map correction

### Root GUI and click-dispatch evidence
- R188607 packed root resource `gui3/2025_atelier/lobby/2025_atelier_lobby.gui` (Research blob `5282d6ebec169a4de6b76452642d3c81837b2216`) contains active control names for MissionBtn, CollectionBtn, PawnShopBtn, SeasonPassBtn, ExchangeBtn, AuctionAdmitBtn, AuctionResultBtn and ArtDrawingBtn. The Lottery name appears as `//LotteryBtn`; the matching Client dispatcher branch exists, but this resource text does not prove that the control is active/visible.
- MissionBtn opens the Mission UI from controller +0x248 (ctor `0x14020FD30`, initializer `0x14020FF90`). The page resource `2025_atelier_mission.gui` (blob `7ae1a6ec928541ccb3e2970a11303f87e5b3e4ea`) contains CategoryDlg, MissionDlg01–10, RewardDlg1–4, GetBtn and AllGetBtn. The initializer sends raw2184 / nested command0 / Int32 0 at callsite `0x14021085D`. The row GetBtn/AllGetBtn now have a separately traced outer raw370 request path, and RewardBtn uses raw2184/cmd5; their Server data/claim contracts remain distinct and incomplete.
- CollectionBtn is a separate controller path: the root branch at `0x14016F991` calls opener `0x140202880` using global context `0x142A92BD8`; its resource `2025_atelier_collection_base.gui` (blob `033a67b337a422898b6b5660f9d2943fb239576a`) contains BundleBtn and CategoryBtn. This does not prove the existing My Atelier Group23 vtable query is invoked by CollectionBtn.
- ExchangeBtn is distinct from PawnShopBtn and Auction. Its root branch `0x1401700A4` resolves generic UI-manager key `0x4E2A` and invokes vtable +8 with the shared context at `0x142A92BD8`; no direct packet builder is called at this edge. The resource `2025_atelier_exchange.gui` (blob `4e9658bca31d5e18e0d1dfab5f1d4842e6bf78cf`) contains SellBtn, SalesTableBtn, SearchBtn and RefreshBtn, but the root branch's object-to-GUI binding and child request contracts remain unproven.
- PawnShopBtn uses a different generic controller key (22) and passes mode argument 2 through its virtual route. Do not alias it to ExchangeBtn/key `0x4E2A`.
- AuctionResultBtn's root branch builds raw2170 / nested command6 (AttendanceResult) with no args. AuctionAdmitBtn opens the Ready popup; only its child buyBtn emits command10. These remain separate from the Bidding subdialog buyBtn command12.

### Event Mission Status logical/raw mapping correction
- The R188607 Client opcode inventory and Server profile table establish: raw1123 → logical205 `ONEDAY_MISSION_GET_EVENT_MISSION_STATUS_REQ`; logical1395 → raw756 `...STATUS_ACK`; logical1400 → raw1625 `...STATUS_FAILED_ACK`.
- The current Server dispatch maps logical request205 to `UnknownHandle.Handle_FF5602`. That handler reads one Int32 group and calls `OnedayMission_EventStatusAck`; normal profile TX translation therefore emits raw756 for the ACK, not raw1985. Raw1985 is the separate Shop Display Date List ACK mapping (logical1969).
- The existing status ACK constructor still emits Int32 group + 23 zero bytes (27 application-body bytes). Only the outer wire opcode is now confirmed; the Client parser, meaning/widths of the 23-byte tail, success/error semantics and live data source remain unresolved. No ACK fields have been invented or changed in this pass.
- Keep this OneDayMission Event Status route distinct from Type47 MissionBtn raw2184 command0 and from Lobby Quest raw1185/notification raw1412/Quest UserInfo raw1565. No source evidence yet proves they are the same panel or data model.
- New static guard: `tools/tests/r188607_event_mission_status_wire_mapping_acceptance.js` checks only the opcode map, request dispatch/group read and current placeholder boundary; it does not claim the ACK body is correct.


### Separate Type47 parent and Mission-page PointGathering configs
- Parent Type47 constructor callsite `0x14016C2ED` calls PPVer2 loader `0x1402289A0` for `EventChannelPPVer2Data.data` (ActiveIndex3 → PGNum87/PuzzleKind37/HarvestType386).
- Mission page constructor `0x14020FD30` calls the separate `0x140213AD0` loader at `0x14020FE8B` for `EventChannelDailyMission.data` (ActiveIndex6 → PGNum82/MissionType67/PuzzleKind33/HarvestType386).
- Mission page initializer `0x14020FF90` sends raw2184 command0 with Int32 0. Do not treat that zero as PGNum or reuse parent PPVer2 PGNum87 as the Mission page's configured PGNum. Server lookup/record semantics remain unproven.
- Detailed loader/resource crosswalk: `R188607_Type47_Mission_vs_PPVer2_PointGathering_Config_Lineage.md`.


### Mission RewardBtn follow-through
- The Mission page's linked Reward dialog contains a distinct child `RewardBtn`. Its dispatcher reads the configured `PGNum` from the Mission page object and the integer GUI property named `rewardPoint`, then emits raw2184 / nested command5 / two Int32 arguments in that order.
- Do not assume the incoming command5 parser is the ACK for this request merely because the selector numbers match. Incoming selector5 reads status/key/value, updates the keyed Client record, and calls callback slot +0x30B0; exact action-to-response callback pairing and the meaning of `rewardPoint` remain open.
- Server capture adapter logs both Int32 arguments for 8-byte requests while keeping expectedResponseCommand=-1 for command5. Full disassembly and wire offsets are in `R188607_PointGathering_Raw2184_Client_Protocol_Deep_Dive.md` §11.


### Mission row GetBtn / AllGetBtn — raw370 distinct route
- The Type47 Mission row GetBtn callback reads the row object's +0x08 key and sends outer raw370 with body `[9,rowKey]`. The setup descriptor binds callback `0x14020FC10` under child control name `GetBtn`.
- AllGetBtn loops ten row entries at page offsets +0x40 through +0xD0 (stride +0x10); helper `0x14020FAB0` looks up each row key in the Client manager tree and emits one independent raw370 request only when its state is 2.
- Keep this outer raw370 row-claim request separate from Mission bootstrap raw2184/cmd0 and Reward dialog raw2184/cmd5. It is also separate from raw1651 MissionGiveRewardStep.
- Candidate profile raw370→logical733 and logical840→raw629 are not explicitly approved RX/TX pairs. The broad test resolver does include the full R188607 table; do not mistake that for explicit approval.
- The existing logical733 handler reads kind9/row key, calls `usp_mission_GiveRewardEx`, then indexes `User.Mission.MissionInfo` for non-daily missions. Ordinary mission hydration excludes MissionKind9. Whether a separate kind9 add/load path is invoked by this page is unknown; no production mapping/handler change is made.
- Detailed evidence and gaps: `R188607_Type47_Mission_GetBtn_Raw370_Contract_Gap.md`.


## 2026-12-22 — Atelier GUI resource dependency closure audit

The Research repository tree at revision 9be91d63932e102f3f6e887f44d81dd665279d94 was compared against printable resource-path strings extracted from the packed GUI files. Relative paths were normalized against each GUI's directory; embedded Windows working-copy paths were normalized to their repository-relative gui2/gui3 paths. This is a tracked-repository dependency check, not a check of the user's installed Client resource directory.

| GUI surface | GUI blob SHA | Extracted resource references | Present in Research tree | References not present in Research tree |
|---|---|---:|---:|---|
| Atelier root lobby | 5282d6ebec169a4de6b76452642d3c81837b2216 | 9 | 8 | common gui/Total/1024_BaseFrame02.png |
| Atelier Mission | 7ae1a6ec928541ccb3e2970a11303f87e5b3e4ea | 9 | 6 | common BaseFrame02, Frame_Bottom_CharacterInfoDlg, Total_Img02 |
| Atelier Auction main | d9ca496c3f9a4bc808e9bb8894331e972749371f | 10 | 5 | three common GUI assets and two gui2/2022_Dimension button images |
| Atelier Auction Bidding popup | e06af5ac3f5c9ad5ed3fca3f626f71b9cd544e6b | 4 | 1 | common BaseFrame02, common total button, gui2/2022_Dimension base image |
| Atelier Auction Ready popup | b5bd3c112b72549b30c01a4d3d67524173041da8 | 5 | 1 | common BaseFrame02, common FrameBase image, common total button, gui2/2022_Dimension base image |
| My Atelier | 50e093b413b4dd8640ba1df88e17254c6893cebb | 10 | 7 | three common GUI assets |
| Atelier Season Pass | da8f4d01f9261d1643f6ca00df94fbb6e8f821ef | 12 | 7 | three common GUI assets, one gui3/2020underworld image, one gui2/2021_emotionisland item dialog |
| Atelier Collection | 033a67b337a422898b6b5660f9d2943fb239576a | 9 | 6 | three common GUI assets |
| Atelier Exchange | 4e9658bca31d5e18e0d1dfab5f1d4842e6bf78cf | 10 | 5 | three common GUI assets, one gui2/2022_jscompany item dialog, one legacy general-store button image |

### Interpretation

- The Atelier root GUI's 2025-specific local images and both referenced 2024 Nightmare GUI dependencies are present in the Research tree. Its only unresolved reference in this comparison is the generic BaseFrame02 asset.
- The Mission GUI's 2025-specific local image references and its two 2024 Nightmare child-dialog dependencies are present. Its other unresolved references are common GUI assets, not missing 2025 Atelier Mission files.
- Auction and Season Pass GUI files intentionally retain some older gui2 image/item-dialog references. Their absence from this Research snapshot does not prove the user's installed Client lacks them.
- The Research repository is not a complete installed Client resource pack: common gui/Total and gui/FrameBase assets are not tracked at the referenced paths. These results must not be reported as confirmed missing files on the user's machine.
- No evidence from this pass shows that the root Atelier GUI's 2025-specific dependency is missing. The audit therefore does not establish a resource-load failure as the reason the Event page is blank.

### G01 implication

Keep the resource dependency check separate from the Type47 gate diagnosis. First correlate the same login/session's queued PartyType with the raw2170 command4 activation capture. If command4 is observed, the Type47 gate passed and the next inspection target is the actual installed Client resource resolution/log for the root GUI's common BaseFrame02 dependency. Do not copy legacy GUI assets into the Server repository or rewrite GUI paths based only on the incomplete Research snapshot.

No Client resource, Server production code, opcode mapping, database object or runtime setting was changed by this audit.

## 2026-12-22 — Unified same-session diagnostics across G01 capture routes

EventChannelRenewal, My Atelier inner6, Season Pass GetBtn raw1000 and Stock Exchange raw2168 now record `ConnectionId` and `Session`, matching the existing PointGathering raw2184 and TR Auction raw2170 diagnostics and the new raw370 kind-9 Mission row guard. This is metadata-only and enables a single Client connection's request sequence to be correlated across features.

Keep the older EventChannelRenewal protocol/class family distinct from the 2025 Atelier GUI until a Client call edge proves the association. The raw370 kind-9 safety guard still sends no ACK and performs no DB/reward mutation; this diagnostic change does not enable any feature response.

## 2026-12-22 — Group23/CollectionType187 read mapping

Client evidence establishes `CollectionGroup=23` → `CollectionType=187` for the My Atelier main page. The 2025 Atelier group catalog maps `fdGroup=23` to `fdType=187`; the matching itemlist has 80 ArtDrawing rows with item numbers 132926–133084 and `fdType=187`. `fdType=23` belongs to an older Inferno group and has three unrelated rows. See the [configurable-parameter crosswalk](R188607_PointGathering_Configurable_Parameters.md) §10.

The Server now routes only raw2169/inner2/group23/flag0 through `MyAtelierGroup23R188607Handle`, querying `fdType=187` and reusing the existing ItemCollection value ACK serializer (inner5). This does not alter the generic ItemCollection handler, opcode map, other group IDs, or the separate inner6 individual claim path. The live DB row count and Client's inner5 rendering remain unverified.

## 2026-12-22 — TR Auction data-source audit

The selected Atelier config (`SelectIndex="2"`) exposes GUI paths and raw timer integers only: JoinWaitTime 5, BiddingTime 10, BreakTime 5. The unit is not present in the file; the legacy Dimension entry has a distinct BiddingTime 30. The result config contains only GUI paths. Neither resource encodes current Auction `state/time`, a time epoch, attendance rows or settlement data. The Client ACK5 and ACK7 parser layouts are documented in `R188607_EventChannelRenewal_Bootstrap_Trace.md` §29; authoritative dynamic data and semantics remain open. See configurable-parameter report §11. Keep the R188607 raw2170 handler capture-only until those sources are established.

## 2026-12-23 — Group23 ACK5 parser cross-check and collection-count safety

The R188607 binary's ItemCollection nested ACK5 parser (`0x1407BC551`) reads `status:Int32` then `value:Int32`. Status zero invokes vtable slot `+0x3308` (resolved target `0x14163CC80`), which forwards the value to `0x1401209F0`; the final visual control semantic remains unnamed. Existing Server `PackedItemCollectionValueAck` sends outer logical2177 / inner5 / status0 / value in that same order.

The R188607 Group23 read now counts `DISTINCT fdID` CollectionNum entries rather than raw joined inventory copies. This follows the Server's existing `GetOwnedRenewalCollectionIds` behavior, which selects distinct `fdID` and documents it as the MapAddItemNotify CollectionNum. The 80 Client Type187 rows have 80 unique fdID values. The handler also withholds ACK5 if the user number is invalid or the database query fails; only a successful empty result returns status0/value0. It remains isolated to R188607 raw2169/inner2/group23 and does not change generic ItemCollection or other profiles.

## 2026-12-23 — TR Auction state and synchronized deadline domain

Client state values and labels are now traced: 1=`AuctionStart`, 2=countdown, 3=`BattleState7`, 4=`AuctionResultWait`, 5=`AuctionResultEnd` (unknown values use the `BattleState7` fallback). State2 subtracts the ACK5 Int64 from the Client's synchronized time and formats the remaining interval as MM:SS.

The active R188607 Server Time path responds to raw762 with ACK raw1926 containing `DateTimeOffset.UtcNow.ToUnixTimeMilliseconds()`. Client `onRecvServerTime` passes this value to its Clock sync routine; ACK5 state2 `time` and the conditional optional Int64 are consumed in that same Clock domain as absolute deadline-like values. The optional Int64's business meaning and the authoritative Auction phase/schedule/deadline source remain unproven. See [Bootstrap Trace §31](R188607_EventChannelRenewal_Bootstrap_Trace.md) and [Configurable Parameters §13](R188607_PointGathering_Configurable_Parameters.md). Keep raw2170 capture-only.

## 2026-12-23 — Atelier Collection Category Group21 refresh route

Category Resource has `CollectionGroup=21`, tab `CollectionType=175`, and schedule `2025-12-09 00:00:00` through `2027-06-11 05:00:00` (timezone unknown). Group catalog maps `fdGroup=21` to `fdType=175`; the itemlist contains 33 active records with 33 unique `fdID` CollectionNum values. `fdType=21` is a separate legacy three-row subset. See configurable-parameter report §14 for the complete 33-row mapping, rank IDs/point values, provenance and date-time caveats.

The two Client callbacks `OnRecvContentsMileageReceiveReward` and `onRecvMissionGiveRewardOK` issue the Group21 refresh via raw2169/inner2/theme21/flag0. Server now uses `AtelierCategoryGroup21R188607Handle` to map Group21→CollectionType175 and query distinct owned `fdID` values, then reuse inner5/status0/value ACK. DB errors and invalid users withhold ACK. My Atelier Group23→187 remains its own adapter; Group21 is not routed through it. No live DB or Client display is claimed.


## 2026-12-24 — Type47 local initializer / Trading Post TabInfo boundary

The Type47 activation method `0x14016CCC0` runs local Trading Post count setup `0x1401708B0` before issuing raw2169 Group23 and raw2170 command4, then runs local Mission counter setup `0x140170690` in the same activation method. This is not an ACK-triggered page-open sequence.

The Trading Post source `script/eventchannel/winter2025/atelier_tradingpostdata.data` (Research main `9be91d63932e102f3f6e887f44d81dd665279d94`, blob `97ddbc43cd8d4e17364da50ae22e2b26a53d8f38`) provides three TabInfo rows:
- Type 101 / ConsumeItem 132291 / ConsumeCondition 100;
- Type 102 / ConsumeItem 0 / ConsumeCondition 1700;
- Type 103 / ConsumeItem 132307 / ConsumeCondition 100.

The native helper maps ConsumeCondition 100 to Client inventory count and ConsumeCondition 1700 to Client NetClientManager `+0x96F0` key 2. It does not establish Server-side costs, rewards or transaction behavior. The JSON Type values 101/102/103 remain unassigned. See [Trading Post Configurable Parameters](R188607_Atelier_TradingPost_Configurable_Parameters.md).

The initializer tries to update `Count1`–`Count3` on the Type47 root; the checked Research root/Sylinder/Trading Post GUI blobs do not expose those names, but the native code skips absent controls. Record this as a resource/code mismatch requiring installed-resource/runtime confirmation, not a proven reason the Event Page is blank. The local Mission counter `MissonCount` is a different path and is present in the root GUI.

No Server ACK/handler change is justified: raw2169 Group23 ACK5 serves the separate CollectionType187 read; raw2170 command4 remains capture-only pending authoritative Auction data and can leave Auction state unavailable, but its absence is not proven to block root page activation.

## 2026-12-25 — Type47 root activation vs feature-data bootstrap ACKs

The Client Type47 activation method 0x14016CCC0 is reached only after the local PartyType / loaded-root gates described in R188607_Type47_Gate_Configurable_Parameters.md §§11–14. Inside that activation method, the Client performs its local Trading Post count initializer 0x1401708B0, then submits the raw2169 Group23 request and raw2170 nested command4 (GetAuctionInfo); the local Mission counter initializer 0x140170690 is also called in the same method. These are Client-side initialization steps in the already-entered Type47 object, not an ACK callback that constructs or opens the parent page.

The corresponding Server response scopes are narrower:
- raw2169 / inner2 / Group23 → ACK inner5 is the My Atelier/ArtDrawing CollectionType187 scalar read; it is not a root descriptor, page-content bundle, or Trading Post TabInfo count.
- raw2170 / TR Auction command4 → ACK command5 is the Auction state/time snapshot. Its conditional Int64 and state/deadline fields are parsed by the Auction manager; the current phase/deadline source remains unknown and the Server adapter deliberately withholds the ACK.
- raw2184 / PointGathering command0 is emitted by the child Mission/Lottery page path, not by the parent Type47 activation bootstrap.

No inspected Type47 activation callsite waits for one of these ACKs before performing its local root initialization. Therefore none of these three responses is currently evidenced as the response that makes the parent Event page appear. A missing raw2170 ACK may leave Auction subfeature state unavailable; that does not prove it blanks or prevents the parent page. The unresolved parent-entry blockers remain the actual installed LobbyChannelDlgEvent child resource/resolver result, descriptor contents, visible control binding and row-selection handoff. This conclusion is static Client/source evidence, not a live Client test.

Cross-reference: R188607_Lobby_Event_Control_Separation_Type47.md, R188607_Type47_Gate_Configurable_Parameters.md, R188607_PointGathering_Configurable_Parameters.md §§12–16, and R188607_EventChannelRenewal_Bootstrap_Trace.md §29.

## 2026-12-26 — Selector descriptor evidence correction

The selector descriptor now exists in the latest Research `main` revision `b3d8e191e06aadc5932c1b74cd3066180571bceb`: `gui/lobby/lobbychanneldlgevent.gui`. It has an active `2025Atelier` ImageButton in two serialized regions; the matching catalogue row is `2025Atelier,45,47` (control name, order, EVENT_CHANNEL_TYPE). Thus actual selector descriptor presence and a TypeID47 catalogue row are now proven statically. This corrects the older Ground Rules note above, which was based on Research revision `9be91d63932e102f3f6e887f44d81dd665279d94`.

The remaining unknowns are the visible EventChannelBtn ImageButton callback registration, which duplicate selector descriptor is active/hit-tested, and the selected-row callback to the TypeID47 factory/slot +0x90. Do not promote the independent descriptor/factory evidence into a proven end-to-end click path. Full byte-level evidence: [R188607_Lobby_Channel_Selector_Descriptor_Crosscheck.md](R188607_Lobby_Channel_Selector_Descriptor_Crosscheck.md).


## 2026-12-26 — EventChannelListInfo parser field-boundary correction

The parser no longer supports the earlier inference that CSV capture 3 (`EVENT_CHANNEL_TYPE=47`) is converted to a numeric tree key. The native code processes a downstream 0x18-byte record vector after helper transformations: result record 3 (`+0x48`) is string-handled; result records 4 (`+0x60`) and 5 (`+0x78`) conditionally feed two different numeric tree keys, with their producers and source-column mapping still unknown. The first `atoi` call is at instruction `0x141058248`; the second is at `0x14105858C`. Do not map these values to catalogue order 45 or TypeID47 without a direct data-flow link.

The selector GUI descriptor and its two active `2025Atelier` records are confirmed in Research; the visible callback registration, active duplicate choice, descriptor-to-TypeID47 binding and selected-row callback remain unresolved. See [EventChannelListInfo Native Parser Trace](R188607_EventChannelListInfo_Native_Parser_Trace.md) and [Selector Descriptor Cross-Check](R188607_Lobby_Channel_Selector_Descriptor_Crosscheck.md).


## 2026-12-26 — Selector catalogue native-key mapping resolved

The Client parser's match-result accessor proves the source-field mapping. Logical regex result0 is the full input line at absolute vector slot2; slots3/4/5 are capture groups1/2/3. For `2025Atelier,45,47`, capture1 is the control-name string `2025Atelier`; capture2 becomes first native-tree key `45`; capture3 becomes second native-tree key `47`. The Research header labels capture3 `EVENT_CHANNEL_TYPE`. Thus 47 is a Client resource-tree key, not a wire opcode, PartyType or TeamIndex value.

The earlier statement in this report that the parser could not map 47 to a numeric tree key is superseded. Continue with both tree lookup consumers, name-to-duplicate-GUI-descriptor binding, and selected-row callback to TypeID47 factory/slot `+0x90`. Visible Lobby EventChannelBtn callback registration and installed path/overlay remain separate unresolved edges. No Server opcode/ACK/DB change follows from this parser mapping alone.


## 2026-12-26 — EventChannelListInfo consumer and selected-name activation

The parser-to-builder consumer is now statically traced. The parser creates a temporary order tree (keyed by capture2/order 45) and flattens it to 0x28-byte records {TypeID, control-name}; its persistent TypeID tree is separately rooted at catalogue outer +0x58. EventChannelBtn calls 0x1410620D0 at 0x141243039 with child context [CTRLobbyUI+0x2C80] and EDX=1. The builder iterates vector +0x40/+0x48, resolves each name through 0x1416D6E10, applies 0x141058C50, calls TypeID factory 0x141059330, then stores name→TypeID/control associations in child context +0x20 via 0x141063960.

With EDX=1, the builder's second phase compares the current selected-name state childContext+0x40 against those map keys. A match is copied through 0x141062ED0, sent to TypeID dispatcher 0x141059540, and when AL=1 activates the GUI control with 0x1416D4610(true), saving selected TypeID/control at context +0x30/+0x38. This is a native selected-name activation path, not a mouse callback proof.

**Open:** identify the writer/source of childContext+0x40; connect it to the concrete selector row event/command and hit-tested 2025Atelier descriptor. Duplicate descriptor selection, visible EventChannelBtn input callback, installed path/overlay and live Client click remain unproven. Do not treat map insertion, TypeID dispatcher or control setter as event registration. No Server protocol/ACK/DB change follows from this static GUI evidence.


## 2026-12-29 — Type47-specific constructor proves PartyType bounds; Renewal parser is separate

The earlier accepted interval is now traced to the actual 2025 Atelier Type47 instance.

- Factory `0x14105AD25–0x14105AD49` allocates a `0x308` instance and calls constructor `0x14016BB50`.
- Its .rdata strings identify 2025 Atelier lobby and team-join GUI paths, plus `script/EventChannel/Winter2025/Atelier_Leaflet.txt`.
- Constructor writes `this+0x1E8=34` at `0x14016BDC0`, `this+0x1EC=0x00960093` at `0x14016BDB6` (WORD Min=147 / Max=150), and `this+0x1F4=386` at `0x14016BDAC`.
- Type47 activation `0x14016CCC0` calls `0x140D3F510` at `0x14016CCDF`; Gate helper reads manager WORD at `+0x9788`, rejects values `<=147` and `>=150`, and therefore accepts only PartyType 148/149.
- A separate Type47 method `0x14016E940` reads the +0x1E8 constant at `0x14016E98A` and inserts it as a key into Client manager state +0x96F0 through `0x14015FB90`. The value 34 matches Server `useCompetitionEvent=34`, but this is not proof of DB rows or stored procedure success.
- The different global EventChannelRenewal parser `0x1401E9A0D–0x1401E9AE6` reads generic `PartyTypeMin/Max` from `eventchannelrenewal/eventchanneldata.data` (legacy ranges 90–105); it is not the Type47 Gate's data source.
- The Atelier Scenario resource's 127/128 values cannot be used as the current Type47 PartyType pair; they fail its exact Gate. Treat them as copied legacy config unless an active consumer is proven.
- TeamIndex1=148 / room-list base+1=149 remains separate corroboration; a direct assignment into manager+0x9788 has not been traced. Keep PartyJoin DB and PartyUserInfo nested serializer changes on hold pending authoritative row/SP contract.


## 2026-12-29 — TeamJoin RandomJoin packet separated from Competition PartyJoin

- Type47 TeamJoin GUI compares action name `RandomJoin` at `0x140D4FCEA`; its callback reaches `0x140D50740` and packet builder `0x140739F50`.
- Packet builder writes opcode WORD `0x00CF` (207) at `0x14073A165` and passes the assembled frame to `0x1406E8F90`. Opcode TSV maps 207 to `eServer_QUICK_JOIN_REQ`.
- Competition Event PartyJoin is a separate opcode 220, `eServer_COMPETITION_EVENT_PARTY_JOIN_REQ`. The RandomJoin payload is not evidence for its body or PartyType.
- **Correction (2026-12-30):** `0x140D51AA2` loads the RDATA literal `RandomJoin_{}`, not `SelectJoin`. A bounded ASCII/UTF-16 scan of the hash-verified R188607 EXE found no literal `SelectJoin`. The numbered `Join_` action is a separate branch at `0x140D4F76F` and directly calls the raw207 QuickJoin builder. See `G01_Atelier_Client_Join_Action_QuickJoin207_Trace_2026-12-30.md` for exact field and address evidence.
- The Server `competitionEvent_partyJoin` handler currently does not parse PacketReader fields and instead relies on the stored-procedure result and configured `useCompetitionEvent`. This suggests server-side assignment but does not prove the Client's 220 request is empty.
- Next: find opcode-220 Client builder or runtime receive body; trace SelectJoin's registered action consumer; resolve PartyType provenance for the same login session. Do not copy QuickJoin packet schema into PartyJoin or seed DB on guesswork.



## 2026-12-30 — Personal Atelier score contract; room QuickJoin is separate from Competition PartyJoin

**User correction:** EventType 34 Atelier points are individual player points. There are no competing score teams/factions; do not implement team-point aggregation for this event.

The similarly named Client TeamJoin surface has two different protocol concepts that must not be merged:

- Its RandomJoin action is statically traced to raw207 eServer_QUICK_JOIN_REQ (builder 0x140739F50). Server ClientConnection dispatches that opcode to GameRoomHandle.Handle_RandomEnterRoom, which reads the RoomKindID and room/map selectors and attempts to enter a matching room.
- Competition Event PartyJoin is raw220 eServer_COMPETITION_EVENT_PARTY_JOIN_REQ and is dispatched separately to CompetitionEventHandle.Handle_PartyJoin. The existing handler calls usp_competitionEvent_partyJoin using the active useCompetitionEvent setting. The raw207 RandomJoin payload is not evidence for the raw220 payload or membership assignment.

The current generic Server Handle_RandomEnterRoom has a conditional room-side balancing branch: when the resolved RoomKindInfo.Channel is 46 or 47, it uses Account.PartyType & 1 to filter Red/Blue room capacity (via EssenCompetitionEvent_PlayerCount.MaxUser / 2). This is room placement/matchmaking behavior; it does not update or aggregate Atelier scores. Whether the condition applies to Atelier room kinds 392–402 is not proven from the current SQL output: RoomHolder.LoadRoomKindInfo loads Channel values from usp_getRoomKindID, while PlayerCount limits come from rows with EssenCompetitionEvent_PlayerCount.fdUse=1. Query those exact values before describing a live Atelier room-side assignment.

Latest DB result: EventType 34 / PartyTypes 148/149 have no Essen definitions or GameData candidate rows, no SubParty mappings and no owner membership. Only PartyType 148 appears in the ItemPoint resource. Do not seed both 148 and 149 as two PartyJoin candidates because the legacy procedure balances assignments between candidate rows. Do not call PartyType 148/149 competing score teams. The next safe comparison is the existing single-candidate EventType 32 / PartyType 140 definition and its corresponding GameData/SubParty/reward rows, plus the Server room-channel routine contract. No DB writes, build or live Client test are claimed.


## 2026-12-30 — Corrected Atelier numbered Join / RandomJoin / TeamJoin / GroupJoin routing

The exact hash-verified Client analysis is now consolidated in `G01_Atelier_Client_Join_Action_QuickJoin207_Trace_2026-12-30.md`.

- `Join_` (prefix compare at `0x140D4F76F`) resolves Join_1..Join_10 from the Atelier room resource and directly calls `0x140739F50`, which emits raw207 QUICK_JOIN_REQ. The request includes RoomKindID and MapNum from the selected resource row, separated by a three-byte segment, then a trailing opaque DWORD from `0x140D530A0`.
- `RandomJoin_` (prefix compare at `0x140D4FCEA`) calls `0x140D50740`, which reuses the same raw207 packet builder.
- `TeamJoin_` (prefix compare at `0x140D4FB59`) and `GroupJoin_` (prefix compare at `0x140D4FEBB`) are separate callback/state paths. No direct raw207 builder call is visible inside those branches. The registered virtual callback may have later consumers not yet traced.
- The previous `SelectJoin` attribution to VA `0x140D51AA2` is withdrawn: that address loads `RandomJoin_{}`. No printable literal `SelectJoin` was found in this exact EXE. Do not state the raw220 caller is identified.
- Server `Handle_RandomEnterRoom` read order matches the Client raw207 body: int32 RoomKindID, three bytes, int32 MapNum, int32 trailing field. The three bytes and trailing field are not all semantically named yet.
- Generic type mapper `0x1405CE050` has a kind=12→0xDC/220 mapping, but its direct callers are not linked to the Atelier UI. Candidate only.
- Uploaded protocol dumps cover login/prelogin only and contain no raw207/raw220; loopback pcap was ACK-only. No capture-based absence inference is allowed.

This correction supersedes the 2026-12-29 line claiming `SelectJoin` at `0x140D51AA2`. No production C# or DB change, build or live test was performed.


## Correction — internal 0xDC mapping is not raw220 (2026-12-30)

Additional callsite tracing shows `0x1405CE050` is a kind-to-code lookup, not the top-level raw opcode emitter. Its two callers pass the returned 0xDC value as a field/code to packet builders whose outer opcode words are 0x0409, 0x0536, 0x00E7 and 0x01AB. Do not treat kind 12→0xDC as discovery of the Competition PartyJoin raw220 sender. The actual raw220 request callsite/body remains open. See `G01_Atelier_Client_Join_Action_QuickJoin207_Trace_2026-12-30.md` §6.


## 2026-12-30 — Raw220 outer sender now confirmed; Atelier UI link remains open

A separate, hash-verified disassembly trace is saved at `G01_Atelier_Raw220_PartyJoin_Sender_Caller_Classification_2026-12-30.md`.

- Concrete sender: `0x14070D860` initializes outer raw opcode `0x00DC` (220) and serializes exactly one WORD argument. This is not the internal kind-code mapper `0x1405CE050`.
- Caller `0x1401F28E0` checks current PartyType at ClientManager+0x9788 against a record range and sends WORD `[record+0x0C]+1`, but is `EventChannelRenewalUI`. Research resources select 2023 Dimension TryOut (not 2025 Atelier), so this caller is excluded from Atelier attribution.
- Caller `0x1412E15E0` handles the exact GUI action name `JoinBtn`, calls PartyType gate `0x140D437A0`, and sends WORD `[object+0x28]` on one branch. It is a generic event-party JoinBtn callback; its owning resource is not yet identified.
- Atelier's binary TeamJoinBase uses control name `JoinTeam`, not `JoinBtn`; its TeamJoinStart descriptor shows PrevBtn/NextBtn. Therefore no direct proof yet connects the generic JoinBtn handler to Atelier TeamJoin.
- Other raw220 callers send WORD0 or read another object/record field; their owner is not established. Do not infer caller semantics from the raw opcode alone.
- The raw220 sender/body is no longer unknown in general; the Atelier-specific sender/callback mapping remains unproven. Current Server handler still has not been validated against the two-byte raw request body and ACK.
- Next: resolve the Atelier JoinTeam control callback to a Client action/function; only then map the WORD value to PartyType148 or EventType34 membership. Continue requiring live DB PersonalPoint/PartyInfo/reset mapping before selecting persistence.


## 2026-12-30 — JoinBtn vtable owner cross-check

The generic JoinBtn callback function 0x1412E15E0 is first entry in vtable 0x141F068E0, constructed by function 0x1412E7440. The two direct constructor callers found are in UI loading paths referencing legacy park/event GUI resources (PierootParty Popup_Preview_Main, Park_AssaultRaid Event_GoLobby_AssaultRaid, and WinterFestival2016 Popup_WinterFestival). The 2025 Atelier TeamJoinBase descriptor has a JoinTeam ImageButton, not JoinBtn, and does not embed an action callback string in the inspected descriptor bytes. Therefore this generic JoinBtn callback is not yet linked to Atelier. See raw220 caller report §9.


## Ninth follow-up — exact Atelier raw220 trigger resolved (2026-12-30)

The dedicated report G01_Atelier_TeamJoinStart_Close_Raw220_Trigger_2026-12-30.md resolves the exact trigger. Scenario class CCTREventChannelScenarioWinter2025::_endText creates a one-shot lambda (0x140171260) and stores it in the TeamJoinStart controller's callable wrapper at +0x58 (erased target pointer +0x90). The controller GUI handler 0x14030E5D0 matches the Close control, invokes the callable via target vtable+0x10, then calls cleanup. The lambda emits raw220 with WORD 0 through 0x14070D860. Prev/Next only paginate.

Correction: the earlier statement that +0x90 was a different Close callback was wrong. +0x90 is the type-erased lambda target for the callable wrapper at +0x58; Close is precisely what invokes the _endText lambda. Thus Atelier's TeamJoinStart Close control is now a proven Atelier raw220 sender path. WORD 0 semantics remain unknown; do not treat it as PartyType148, Angel128 or Devil127. The separate TypeSelectDlg/TeamSelectDlg path must still be traced.
