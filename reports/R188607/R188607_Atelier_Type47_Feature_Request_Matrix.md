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
| `ArtDrawingBtn` | Creates `CTRWinter2025CombinationShop`; `0x140166860` loads `script/eventchannel/winter2025/atelier_combinationshop.data` and gates on `+0x260==1`. Resource confirms `COLLECTION_TYPE=1`. Callsite `0x140166968` invokes `0x1407592B0` with arg23/flag0 | Outer logical opcode `0x0879` (=2169) → R188607 raw2161 / `TalesMarbleProtocol`; nested command2 (`FILL_GAUGE_REQ`), Int32 arg23, byte flag0 | **Incompatible legacy route:** current `DiceBoardHandle.Handle_DiceBoard_FillGauge` reads three Int32 after subcommand; Client sends one Int32 + byte. Legacy ACK sends three Int32 after status; Client parser `0x1407B14CE` reads four. No profile-specific correct handler/ACK yet |
| `AuctionBtn` | Actual command string at VA `0x141EC2D98`; dispatcher `0x140FC41DC` compares it inside `0x140FC3BF0..0x140FC5EDD`. It checks `AuctionIsUse` (default `false`) through `0x140C8A500`, then creates/reuses the local Auction controller via `0x140C89460` | Local UI/controller open only; no direct TR Auction request builder in this branch. Type47 activation already sends GetAuctionInfo (raw2170/cmd4). Later Bidding/Ready/Confirm sub-actions remain open | No new Server behavior; preserve activation-time TR Auction capture for cmd4 |
| `AuctionAdmitBtn` → popup `buyBtn` | `AuctionAdmitBtn` opens Atelier AuctionReadyPopup and registers callback `0x140170D20` under child name `buyBtn` via `0x140181800` | Clicking popup `buyBtn` sends raw2170 / TR Auction nested command10 (AuctionRegist) / no arguments; expected nested ACK11 | Captured by `TRAuctionR188607Handle`; response/DB contract still pending |
| `BiddingBtn` → Bidding subdialog `buyBtn` | BiddingBtn handler `0x140185E70` registers a separate `buyBtn` callback `0x140189D10` under owner +0x2B0 at `0x1401863B9` | Clicking this `buyBtn` calls `request_AuctionJoin` builder `0x140759C90`: raw2170 / nested command12 / two Int32 args from context +0xE0 and +0xEC; expected nested ACK13 | Captured by `TRAuctionR188607Handle`; argument semantics and DB/response contract pending |
| `SeasonPassBtn` | Dispatcher wires a child controller via virtual methods; controller vtable has ItemLottery-related methods | No direct R188607 request/send serializer from this click path established | Existing SeasonPass handlers must not be treated as proven reachable from this button yet |
| `ExchangeBtn` | Dispatcher resolves generic controller key `0x4E2A` then invokes an indirect method | No direct packet builder/send identified at this dispatch edge | Keep separate from raw 2168 Stock Exchange and raw 2170 TR Auction |
| `CollectionBtn` | Opens a distinct Collection controller; its local open handler contains UI/page setup calls | The exact edge from this control to a specific raw2169 nested command is not closed | Existing ItemCollection protocol may be reused only for the confirmed inner/theme body |
| `MyAtelierBtn` | Opens a separate My Atelier controller object | No direct send path proven at the click/open edge | Needs its own callback/request trace |

- **AuctionBtn click is now traced:** it is not a packet request; it gates controller creation on Client setting `AuctionIsUse` (default false) and initializes a local Auction UI controller. The prior `0x14016DF18` reference is `AuctionBtnDis`, the disabled-state name, not the command string. The automatic Type47 activation-time raw2170/cmd4 GetAuctionInfo remains the data request.

## Server protocol split already committed

### ItemCollection — raw 2169

- R188607 opcode manifest mapping: raw 2169 → logical 2177, `ItemCollection_PROTOCOL`.
- Existing receive route: `ClientConnection` → `LobbyHandle.Handle_ItemCollectionProtocol`.
- For the established `inner=2` and nonzero theme path, the corrected handler selects the existing theme-value ACK; `PackedItemCollectionValueAck` emits nested inner command 5.
- The Type47 activation method itself automatically sends `inner=2, theme=23, flag=0` on raw2169 after the gate passes. This activation-time ItemCollection request matches Atelier My Atelier Collection Group23. ArtDrawing is a separate controller path and does **not** use this ItemCollection packet: it sends logical 2169 (`0x0879`), which maps to raw2161 / TalesMarble, nested command2 with Int32 arg23 and byte flag0. Preserve the two wire paths as distinct.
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

1. Root AuctionBtn is a local AuctionIsUse-gated controller open. Bidding subdialog buyBtn → AuctionJoin cmd12 is source-traced; resolve opaque +0xE0/+0xEC argument semantics and register/join DB transaction/status mapping. Continue with CloseBtn and remaining popup children, then SeasonPassBtn, ExchangeBtn, CollectionBtn, MyAtelierBtn and ArtDrawing subcontrols.
2. Trace the SeasonPass controller virtual callbacks and the Exchange generic-controller target.
3. Close CollectionBtn and MyAtelierBtn outbound calls, then trace ArtDrawing Category/Bundle/Action buttons past its conditional Group23 request.
4. Resolve raw2184 ACK row semantics, Server DB owner and expiry rules before implementing response rows/rewards.
5. Resolve raw2170 TR Auction ACK payloads and current R188607 persistence/data source before enabling Auction feature responses.

## Verification boundary

- Static Client binary/resource and Server source inspection only.
- Type47 activation-time raw2169 inner2/theme23 and raw2170 command4 requests are confirmed at callsites `0x14016D06F` and `0x14016D07C` inside activation method `0x14016CCC0`.

- The TR Auction and PointGathering capture handlers are profile-guarded and added to `AgentServer.csproj`.
- Static acceptance scripts exist for raw2170/raw2184 and ItemCollection route compatibility; they were not executed.
- No Release build, database runtime test or live Client test has been performed.

### TalesMarble — raw 2161 / logical 2169

- R188607 `R188607OpcodeTable` maps raw2161 → logical `eServer_TALES_MARBLE_PROTOCOL` 2169. Do not confuse it with ItemCollection raw2169 → logical2177.
- `ArtDrawingBtn` loads `atelier_combinationshop.data`; `COLLECTION_TYPE=1` confirms the controller condition `+0x260==1`. If that gate passes, the `0x1407592B0` builder emits logical outer `0x0879`, nested subcommand2, one Int32 argument 23 and one byte flag 0.
- The existing `ClientConnection` switch dispatches logical2169 subcommand2 to `DiceBoardHandle.Handle_DiceBoard_FillGauge` (legacy enum name `FILL_GAUGE_REQ`). The legacy handler consumes an Int32 and then reads two more Int32 values; this does not match the ArtDrawing request body (one Int32 plus one byte). Do not assume the legacy enum label describes current Client business semantics.
- Existing `DiceBoard_FillGauge_ACK` serializes nested status 0 + 3 Int32 result fields (`DiceBoardNum`, `Gauge`, `ItemNum`). Client parser `0x1407B14CE` reads nested status + 4 Int32 and calls vtable slot `+0x2ED0` with those values. Callback `0x1416360B0` requires the first returned value (`edx`) to be zero and uses the third (`r9d`) as a key for helper `0x140CC5800`, which looks up the Client ItemDesc tree and returns a Type-3 descriptor's `+0xB0` link. The second and fourth fields were not seen used by this callback. Legacy Server puts DiceBoardNum (23) in the first result field, so it cannot pass the callback's zero test, and it omits the fourth result DWORD.
- No Server handler/ACK change was made. Next recover the meaning of argument23/flag0 and the fourth response field, then implement a ProfileId=R188607-specific request/response route without altering raw2169 ItemCollection or the legacy shared protocol behavior.
