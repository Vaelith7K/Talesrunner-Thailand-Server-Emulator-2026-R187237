# R188607 2025 Atelier Type47 — Feature Request Matrix

- Date: 2026-12-21
- Client Profile: R188607
- Client SHA-256: `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`
- Server branch: `work/r187237-room-inner-opcode-compat`
- Primary route report: `R188607_Lobby_Event_Control_Separation_Type47.md`

## Ground rules

The top-level `EventChannelBtn` → catalogue Type47 → `CTRWinterChannel2025Dlg` path includes a TeamIndex gate and, once it passes, an automatic two-request initialization burst. These two sends belong to the Type47 activation method itself; they are separate from subsequent click actions on AuctionBtn, AuctionResultBtn, ArtDrawingBtn or other controls. Every row is treated as a separate action path.

Keep `GoToPark_169`, `AuctionBtn`, `AuctionAdmitBtn`, `AuctionResultBtn`, `ArtDrawingBtn`, `SeasonPassBtn`, `ExchangeBtn`, `CollectionBtn`, `MyAtelierBtn`, `MissionBtn` and `LotteryBtn` distinct.

## Feature matrix

| Control / action | Proven Client path | Wire contract proven | Server status |
|---|---|---|---|
| Type47 dialog activation (`CTRWinterChannel2025Dlg` vtable slot +8, method `0x14016CCC0`) | After the TeamIndex gate passes, activation calls request builders `0x1407592B0` then `0x140759B70` | First raw 2169 / ItemCollection inner2 / theme23 / flag0; second raw 2170 / TR Auction nested command4 (GetAuctionInfo), no args. The optional preceding child lookup can be null and still branches to the ItemCollection builder; both requests are on the activation path | Raw 2169 uses existing ItemCollection handler/serializer; raw 2170 is captured by `TRAuctionR188607Handle` without ACK until Auction response/data semantics are grounded |
| `MissionBtn` | Type47 dispatcher `0x14016F630` → mission dialog at +0x248 → initializer `0x14020FF90` → builder `0x140756F00` → send `0x1406E8F90` | Outer raw 2184 PointGathering; nested command 0; one Int32 argument = 0 | R188607 capture-only route `PointGatheringR188607Handle`; ACK/data model not implemented |
| `LotteryBtn` | Same dispatcher; lottery dialog at +0x250; initializer callsite `0x14022523E` calls `0x140756F00` | Outer raw 2184; nested command 0; one Int32 argument = 0 | Same capture-only handler; no invented Lottery ACK |
| `AuctionResultBtn` | Dispatcher branch at `0x14016FFAA` builds command and submits at `0x1406E8F90` | Outer raw 2170 TR Auction; nested command 6 (AttendanceResult); no arguments; expected nested ACK 7 | R188607 raw-2170 capture-only route `TRAuctionR188607Handle`; ACK semantics/data source pending |
| `ArtDrawingBtn` | Creates `CTRWinter2025CombinationShop`; `0x140166860` loads `atelier_combinationshop.data` and gates on `+0x260==1`. Resource confirms `COLLECTION_TYPE=1`. Callsite `0x140166968` invokes `0x1407592B0` with arg23/flag0 | Client writes outer opcode 2169 directly to packet buffer; R188607 receives raw2169 → logical2177 `ItemCollection_PROTOCOL`; nested inner2 / theme23 / flag0 | Existing `LobbyHandle.Handle_ItemCollectionProtocol` reads inner2/theme23, leaves the trailing one-byte flag unused, and serves the theme-value ACK through `CountOwnedCollectionTheme(userNum,23)`. No extra handler needed |
| `AuctionBtn` | Actual command string at VA `0x141EC2D98`; dispatcher `0x140FC41DC` compares it inside `0x140FC3BF0..0x140FC5EDD`. It checks `AuctionIsUse` (default `false`) through `0x140C8A500`, then creates/reuses the local Auction controller via `0x140C89460` | Local UI/controller open only; no direct TR Auction request builder in this branch. Type47 activation already sends GetAuctionInfo (raw2170/cmd4). Later Bidding/Ready/Confirm sub-actions remain open | No new Server behavior; preserve activation-time TR Auction capture for cmd4 |
| `AuctionAdmitBtn` → popup `buyBtn` | `AuctionAdmitBtn` opens Atelier AuctionReadyPopup and registers callback `0x140170D20` under child name `buyBtn` via `0x140181800` | Clicking popup `buyBtn` sends raw2170 / TR Auction nested command10 (AuctionRegist) / no arguments; expected nested ACK11 | Captured by `TRAuctionR188607Handle`; response/DB contract still pending |
| `BiddingBtn` → Bidding subdialog `buyBtn` | BiddingBtn handler `0x140185E70` registers a separate `buyBtn` callback `0x140189D10` under owner +0x2B0 at `0x1401863B9` | Clicking this `buyBtn` calls `request_AuctionJoin` builder `0x140759C90`: raw2170 / nested command12 / two Int32 args from context +0xE0 and +0xEC; expected nested ACK13 | Captured by `TRAuctionR188607Handle`; argument semantics and DB/response contract pending |
| `SeasonPassBtn` | Type47 dispatcher forwards to the page manager via two virtual calls using state fields +0x20C/+0x210 and a second component at +0x50 | No packet builder or network-submit call is present in this dispatcher branch; indirect virtual targets are not yet resolved | Keep existing SeasonPass handlers marked unproven until vtable target/call chain is closed |
| `ExchangeBtn` | Dispatcher resolves generic controller key `0x4E2A` then invokes an indirect method | No direct packet builder/send identified at this dispatch edge | Keep separate from raw 2168 Stock Exchange and raw 2170 TR Auction |
| `CollectionBtn` | Opens a distinct Collection controller; local setup includes a My Atelier/Collection vtable request method `0x1401FEA30` that uses configured group +0x26D4 | The vtable method serializes ItemCollection raw2169 / inner2 / current Group23 / flag0; click-to-vtable invocation timing still needs runtime or caller confirmation | Existing theme-value ACK path answers the confirmed inner2/nonzero-theme shape |
| `MyAtelierBtn` → main My Atelier page | Opens main controller `0x14016A160`; config `atelier_myateliercollectiondata.data` loads `CollectionGroup=23`, `CollectionType=187`, `GetRewardIndividual=true`. Vtable +0xB0 method `0x1401FEA30` calls the ItemCollection builder with the group from +0x26D4 | ItemCollection raw2169 inner2 / theme23 / flag0 when that vtable method is invoked. Exact open-time call edge still needs timing confirmation | Existing theme-value ACK path handles Group23 read. No additional query handler needed |

- **AuctionBtn click is now traced:** it is not a packet request; it gates controller creation on Client setting `AuctionIsUse` (default false) and initializes a local Auction UI controller. The prior `0x14016DF18` reference is `AuctionBtnDis`, the disabled-state name, not the command string. The automatic Type47 activation-time raw2170/cmd4 GetAuctionInfo remains the data request.

## Server protocol split already committed

### ItemCollection — raw 2169

- R188607 opcode manifest mapping: raw 2169 → logical 2177, `ItemCollection_PROTOCOL`.
- Existing receive route: `ClientConnection` → `LobbyHandle.Handle_ItemCollectionProtocol`.
- For the established `inner=2` and nonzero theme path, the corrected handler selects the existing theme-value ACK; `PackedItemCollectionValueAck` emits nested inner command 5.
- The Type47 activation method and the conditional ArtDrawing controller both call the same builder `0x1407592B0` with theme23/flag0. The builder writes outer opcode2169 directly to the packet buffer and the inspected outbound queue preserves it; R188607 receives raw2169 → logical2177 ItemCollection. The activation-time send and later ArtDrawing click are distinct callsites but the same ItemCollection inner2/theme23 request contract.
- No duplicate ItemCollection handler was added.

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
- Type47 activation-time raw2169 inner2/theme23 and raw2170 command4 requests are confirmed at callsites `0x14016D06F` and `0x14016D07C` inside activation method `0x14016CCC0`.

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
