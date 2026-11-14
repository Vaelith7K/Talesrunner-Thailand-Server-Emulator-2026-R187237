# Task 14.2 — Shop / item purchasing recovery

Target client: **R187237 only**. Date: 2026-11-15. Owner window: 21:00–07:00 (Thailand).
Implementation report for priority **14.2** of `Task 14 — Legacy System Recovery & R187237 Compatibility`.
Nothing in this file is a substitute for the live test in §12: what is proven here is *routing*, and routing
is not a completed purchase.

---

## 1. Original observed bug

> Players cannot purchase items from the shop. The cause may involve database compatibility or changes made
> during the R187237 adaptation.

The task ordered the whole flow investigated — shop init, catalog load, item/price definition, purchase
request RX, dispatch, handler, currency validation, ownership validation, database transaction, item
insertion, currency deduction, purchase response TX, client result — and stated explicitly: *"Do not assume
the purchase problem is caused by opcodes alone."* §4 of this report tests that instruction rather than
assuming it, and §13 keeps the causes that remain open after the routing repair.

## 2. Source files and execution flow actually traced

The owner's 13 steps, mapped onto what the shipped code really does, with the state each step is in.
Every line number below was re-read from source in this increment.

| # | step | where it actually happens | state after this increment |
| --- | --- | --- | --- |
| 1 | shop initialization | [ClientConnection.cs:594](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Network.Connection/ClientConnection.cs#L594) `case eServer_CLIENT_WEB_PAGE_URL_REQ → LobbyHandle.Handle_ShowPage`; guarded by `ServerStatus.CanShopOperation` at [ClientConnection.cs:485](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Network.Connection/ClientConnection.cs#L485) | **working** — that request's RX pair was already kept, and 21 of the 29 captured connections received shop packets afterwards (census §4) |
| 2 | catalog loading | [ClientConnection.cs:725](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Network.Connection/ClientConnection.cs#L725) → `ShopHandle.Handle_GetShopCategoryList` → [GetShopCategoryList.cs:14](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Packet.Send/GetShopCategoryList.cs#L14) | **working, and now leaves on the right wire** — the handler ran in the captured session (a 5,612-byte payload ×21 connections); only its wire was wrong |
| 3 | item definition / price loading | [ShopHolder.cs:740](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Holders/ShopHolder.cs#L740) `usp_renewalShop_getDisplayList`, [ShopHolder.cs:511](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Holders/ShopHolder.cs#L511) `SELECT * FROM essenshopcategory`, called at boot from [Form1.cs:518](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer/Form1.cs#L518) and [LBServer.cs:489](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer/LBServer.cs#L489) | **proven non-empty by inference** — an empty catalog cannot produce a 5,612-byte category list (see §4) |
| 4 | purchase request RX | [ClientConnection.cs:436](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Network.Connection/ClientConnection.cs#L436) `Profile.Rx.Resolve(wire, …)` | **was the defect** — wire 1789 passed through untranslated |
| 5 | dispatch | [ClientConnection.cs:1108](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Network.Connection/ClientConnection.cs#L1108) `case Opcodes.eServer_SHOP_BUY_PRODUCTS_TOGETHER_REQ:` | the case existed all along; it was unreachable (logical 142, and 142 was not the number arriving) |
| 6 | server-side purchase handler | [ShopHandle.cs:23](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Packet/ShopHandle.cs#L23) `Handle_BuyItem` | reached now; **partly classified** — see §13 for its body-layout question and the `case 4006` branch |
| 7 | currency validation | inside the procedure: `usp_shopCheckCanGetItemByUserNum`, price columns of `tblAvatarItemDesc`, `EssenShopItemSellList(_2).fdCostType` | **not exercised yet** — needs the live attempt |
| 8 | ownership / inventory validation | [ShopHandle.cs:473](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Packet/ShopHandle.cs#L473) `UserOwnsCharacterItem`, the `Duplicate entry` path at [ShopHandle.cs:466](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Packet/ShopHandle.cs#L466) | **not exercised yet** |
| 9 | database transaction | [ShopHandle.cs:425-436](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Packet/ShopHandle.cs#L425) — one `MySqlConnection` **per item**, no `MySqlTransaction` | **open finding** — §13, item 3 |
| 10 | item insertion | `usp_giveItemByDescNum`, `usp_Farm_GiveFarmItemByDescNumToGuild` (called from the procedure) | **not exercised yet** |
| 11 | currency deduction | `usp_subtractByType`, `usp_updateUserPoint`, `usp_renewalShop_useMileage`; the C# mirrors the result into the session at [ShopHandle.cs:442-445](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Packet/ShopHandle.cs#L442) | **not exercised yet** |
| 12 | purchase response TX | [ShopBuyItem_ACK.cs:12](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Packet.Send/ShopBuyItem_ACK.cs#L12) stamps logical 656 → TX keeps 656 → **wire 157** | **already correct, unchanged** — 157 is kept by the manifest walk, not by a demand added here |
| 13 | client-side purchase result | client | **owner's live test** (§12) |

Steps 4-6 were the head blocker; steps 7-11 and 13 are still unmeasured, and this report does not claim otherwise.

## 3. Database dependencies

Read-only evidence. **No database was contacted, no statement was executed, nothing in `database/` was
modified.** All procedure text comes from the owner's starter dump
`database/tr_game_db_starter_20261012/tr_game_db_starter_20261012.sql` (109,478,322 bytes, 62,480 lines,
sha256 `aec309aad702dd96b10ceaed490768ac0485d8ca8a4ef8a7d6136e0afde9213a`), read as text.

| object | role, as read from the dump |
| --- | --- |
| `usp_shopBuyProductItemDescNum_New(usernum, itemdescnum, SellItemNum, shopKind)` | [line 49535](file:///D:/TRTH_SERVER_20261028-main/database/tr_game_db_starter_20261012/tr_game_db_starter_20261012.sql#L49535), 424 lines. Steps 7-11 of the owner's flow all live inside this one procedure. |
| `tblAvatarItemDesc` | item description + the five price columns (`fdGameMoney`, `fdCash`, `fdFarmPoint`, `fdGuildPoint`, `fdContributionPoint`), `fdCanStack`, `fdCoupleItemType` — this is the *Item Description ID* side of the ID/desc-ID conversion |
| `EssenShopItemSellList`, `EssenShopItemSellList_2` | the sell-row price/cost-type table; `_2` overrides per event (`IFNULL(t2.fdCostType, t1.fdCostType)`) — the `SellItemNum` side |
| `EssenShopDisplayItem`, `essenshopcategorylimit`, `UserShopBuyDisplayList` | catalog rows and per-user display list |
| `EssenShopBuyLimitCount`, `GameDataShopPurchasingLimit` | purchase-limit bookkeeping (`usp_renewalShop_setBuyCount`, `…_resetUserBuyList`) |
| `UserInfo`, `UserInfoGame`, `GameDataGuild`, `UserGuild`, `tblCoupleInfo`, `tblCoupleUserInfo` | the currencies themselves (game money, cash, guild/contribution/mileage points) |
| `tblGift`, `tr_game_db_log.Log_BuyItem` | gift send rows; the audit INSERT at [line 49924](file:///D:/TRTH_SERVER_20261028-main/database/tr_game_db_starter_20261012/tr_game_db_starter_20261012.sql#L49924) |
| `usp_shopCheckCanGetItemByUserNum`, `usp_subtractByType`, `usp_giveItemByDescNum`, `usp_updateUserPoint`, `usp_renewalShop_useMileage`, `usp_renewalShop_getMileage2`, `usp_renewalShop_getUserVipLevel2`, `usp_renewalShop_getDisplayList`, `usp_renewalShop_setBuyCount`, `usp_renewalShop_resetUserBuyList`, `usp_Farm_GiveFarmItemByDescNumToGuild` | the ten procedures the purchase path calls |

The signature question the owner's checklist asks (*"database compatibility"*) is answered for the one object
the purchase handler calls: the shipped C# passes **exactly** `usernum`, `itemdescnum`, `SellItemNum`,
`shopKind` as four `Int32` parameters ([ShopHandle.cs:432-435](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Packet/ShopHandle.cs#L432))
and the dump defines `CREATE DEFINER=… PROCEDURE \`usp_shopBuyProductItemDescNum_New\`(IN \`usernum\` INT,
IN \`itemdescnum\` INT, IN \`SellItemNum\` INT, IN \`shopKind\` INT)` — same four, same order, same widths.
Check **F09/F10** of the acceptance suite pins both halves, so a future edit to either side turns a line red.
That is not proof the procedure *succeeds* for the owner's data; it is proof that a signature mismatch is
not the reason nothing happened.

## 4. Root cause, with the evidence

**Head cause: the purchase request never reached its dispatch case, because its wire number was never
translated — and no code in the Agent names that number at all.**

Four independent instruments agree, on the owner's own retained captures:

1. **The server's own reading of the frame.** `bin/Logs/Agent/Warning/20261113_155312_Agent.log` records six
   purchase attempts (16:14:05.452, 16:15:22.122, 19:28:12.007, 19:28:16.225, 19:36:24.357, 19:55:03.655 +07:00;
   lines 10864, 14253, 343965, 344229, 367239, 395505) as
   `RX raw=1789 logical=1789 map=no bytes=71 … raw_name=eServer_SHOP_BUY_PRODUCTS_TOGETHER_REQ[CSV_UNIQUE]
   logical_name=?[NOT_IN_AGENT_OPCODES_ENUM]`. `map=no` is the RX resolver's own answer;
   `NOT_IN_AGENT_OPCODES_ENUM` is the capture instrument stating that the number it must switch on is not a
   member of the Agent's `Opcodes`.
2. **The structure of the switch.** [ClientConnection.cs:436](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Network.Connection/ClientConnection.cs#L436)
   resolves, and [line 482](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Network.Connection/ClientConnection.cs#L482)
   switches on the *resolved* number. No enum member equals 1789, so no case could match — check **C01**
   proves that from the compiled enum, not from a remembered value. The case that *does* exist is for logical
   142 ([Opcodes.cs:187](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/Opcodes.cs#L187),
   cased at [ClientConnection.cs:1108](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Network.Connection/ClientConnection.cs#L1108)).
3. **Where the frame went instead.** Each of the six frames is matched to the millisecond by
   `Lobby opcode 1789 ignored remain=69 user:…` in `bin/Logs/Agent/Info/20261113_155312_Agent.log` (lines 186,
   195, 986, 987, 1000, 1075 — the account field is elided here and appears in no artifact this increment
   wrote) — [LobbyUnhandledHandle.cs:205](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Packet/LobbyUnhandledHandle.cs#L205),
   which advances the reader over the whole body and returns `true`, so the frame is consumed as if handled
   (**C06**). It is logged at Information level, which is why an earlier search of the Warning logs wrongly
   suggested nothing had complained.
4. **The client's side of the conversation.** The register census
   ([reports/Task14/evidence/Task14_2_shop_wire_census.tsv](file:///D:/TRTH_SERVER_20261028-main/reports/Task14/evidence/Task14_2_shop_wire_census.tsv))
   shows **0 rows on S->C wire 157** and **0 on S->C 656** across all 4,031 retained rows — the player got no
   answer at all, neither success nor failure (**E04/E05**). That is the observable "cannot purchase".

**Second cause, same shape, four instances.** The shop replies that *did* leave went out on wires the
R187237 client names as other systems' packets:

| reply the server meant | logical | wire it actually used | what the client calls that wire | connections |
| --- | --- | --- | --- | --- |
| `SHOP_CATEGORY_ACK` (5,612 B) | 971 | 971 | `COUPLE_MODIFY_COUPLE_INFO_ACK` | 21 of 29 |
| `SHOP_REQUEST_CHECK_CASH_ACK` (14 B) | 778 | 778 | `QUIZQUIZ_ANSWER_REQ` | 21 of 29 |
| `SHOP_USER_WISH_LIST_ACK` (10 B) | 171 | 171 | `eRoom_CHANGE_USER_ASSIST_ITEMS` | 21 of 29 |
| `COMBINATION_SHOP_GET_USE_INFO_ACK` (10 B) | 1335 | 1335 | `CLIENT_WEB_PAGE_URL_REQ` | 3 of 3 that asked |

Each of those four numbers is the manifest's *raw* wire for some other packet, so the reply was a
misread, not a missing answer. The client's own four request numbers for the same systems were already
translated — 342→1292 (`SHOP_CATEGORY_REQ`, 21/21 rows `map=yes`), 1219→1767 (`SHOP_USER_WISH_LIST_REQ`,
21/21), 1810→2008 (`COMBINATION_SHOP_GET_USE_INFO_REQ`, 3/3) and 111→720 (`SHOP_REQUEST_CHECK_CASH_REQ`,
21 of its 26 rows; the 5 `map=no` rows are the five earliest connections in the corpus, 04:51:09Z-08:05:03Z,
and every `111` row from 08:59:14Z onward is translated) — which is what makes the reply side the missing half (**E08**, **D1c-D4c**).

**What was NOT the cause, with the evidence, because the task forbade assuming opcodes alone:**

- *Catalog loading* is not the cause: 21 connections each received a 5,612-byte category payload, so
  `ShopHolder` was populated and `Handle_GetShopCategoryList` ran.
- *The purchase response path* is not the cause: TX 656→157 is kept by the manifest walk with no help from
  this increment (`isDemand: false`, verified against the offline replay), so once the handler runs the
  answer already has a correct wire.
- *A missing handler* is not the cause: `Handle_BuyItem`, `ShopBuyItem_ACK`, `ShopBuyItemFail_New` and the
  procedure call all exist and compile.
- *The signature of the purchase procedure* is not the cause, per §3.
- *Pre-login rejection* is not the cause: the gate at
  [ClientConnection.cs:460](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Network.Connection/ClientConnection.cs#L460)
  prints its own `Pre-login opcode` line (**C04**) and none of the six frames produced one; they were all
  `login:true`.

## 5. Files changed

Production (one file):

| file | change |
| --- | --- |
| [BroadTestMappingSet.cs](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/BroadTestMappingSet.cs) | five demand rows added (`1789→142` in `DemandedRxPairs`; `971→1913`, `778→1623`, `171→1937`, `1335→1727` in `DemandedTxPairs`), each with its capture citation; the 14.1 RX citation was corrected to name both rivals it displaced and to state the measured denominator (21 of the 29 captured connections) |

Nothing else in `AgentServer/` was touched. No gate, no descriptor, no handler body, no serializer, no
`Opcodes` member, no authorization list changed.

Tools and evidence:

| file | change |
| --- | --- |
| [tools/gen_task14_2_shop_census.js](file:///D:/TRTH_SERVER_20261028-main/tools/gen_task14_2_shop_census.js) | new — read-only census generator over the retained register, the client CSV and the manifest |
| [reports/Task14/evidence/Task14_2_shop_wire_census.tsv](file:///D:/TRTH_SERVER_20261028-main/reports/Task14/evidence/Task14_2_shop_wire_census.tsv) | new — its output, 46 subjects, regenerable byte-identically |
| [tools/tests/Task14ShopPurchaseAcceptance.cs](file:///D:/TRTH_SERVER_20261028-main/tools/tests/Task14ShopPurchaseAcceptance.cs) | new — 101 checks, sections A-F |
| [tools/run_task14_2_acceptance.sh](file:///D:/TRTH_SERVER_20261028-main/tools/run_task14_2_acceptance.sh) | new — step 0 reproducibility, step 1 compile + run with the owner's authorization supplied |
| [Task14_1_Wardrobe_Recovery.md](file:///D:/TRTH_SERVER_20261028-main/reports/Task14/Task14_1_Wardrobe_Recovery.md), [Task14InventoryRoutingAcceptance.cs](file:///D:/TRTH_SERVER_20261028-main/tools/tests/Task14InventoryRoutingAcceptance.cs) | corrected: "21 of 21 captured connections" → "21 of the 29 captured connections". The register covers 29 connections, and 8 of them never sent the bag request. |

## 6. Exact implementation details

A *demand* is a manifest pair the walk would otherwise drop, taken before the walk so it wins the number.
The rule that justifies it is the one already shipped in this file for 14.1: where the client has been
**observed** sending one side and the rival's **key side** — the number that decides whether that pair can
fire at all — has **never** appeared in the register, the observed side wins, because dropping it costs a
feature the owner reported broken while dropping the rival costs nothing measurable. The rival's *value*
side is stated separately in the table below rather than folded into the rule: four of the eight displaced
rivals do emit a number that carries traffic, and in every one of those four the traffic belongs to a
different pair, not to the rival.

`BroadTestMappingSet.Build()` seeds `ApprovedRxEntries`/`ApprovedTxEntries` (the owner's five/three), then the
demand lists, then walks the manifest in declaration order. `TryAdd` refuses a pair whose key is already a
key, whose key is already another kept pair's output, or whose value is already a key — the chain guard that
`OpcodeRxResolver`/`OpcodeTxResolver` would otherwise hit at connection construction.

Each of the five rows was checked against that rule with fresh measurements, and each displaced exactly one
rival (`cost=1` per row, measured by
[tools/explain_broad_mapping_walk.js](file:///D:/TRTH_SERVER_20261028-main/tools/explain_broad_mapping_walk.js)` --displaced`):

| demanded pair | name | manifest line of the displaced rival | rival **key-side** traffic (0 = the pair could never fire) | rival **value-side** traffic |
| --- | --- | --- | --- | --- |
| RX `1789→142` | `SHOP_BUY_PRODUCTS_TOGETHER_REQ` | [R187237OpcodeTable.cs:86](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/R187237OpcodeTable.cs#L86) `COUPLE_CREATE_COUPLE_INFO_ACK (142→428)` | 0 rows on C->S 142 | 21 rows / 21 connections on C->S **428**, unnamed in the client CSV — recorded as blocker `428-1`, not attributed to this pair |
| TX `971→1913` | `SHOP_CATEGORY_ACK` | [:350](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/R187237OpcodeTable.cs#L350) `COUPLE_MODIFY_COUPLE_INFO_ACK (1132→971)` | 0 rows on S->C 1132 | 21 rows on S->C **971** — but those frames are the shop category reply leaving *un-translated* (`map=no`, logical `SHOP_CATEGORY_ACK`), the defect this demand repairs |
| TX `778→1623` | `SHOP_REQUEST_CHECK_CASH_ACK` | [:527](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/R187237OpcodeTable.cs#L527) `STRENGTHEN_PURIFY_ITEM_FAILED_ACK (1623→1570)` | 0 rows on S->C 1623 | 0 rows on S->C 1570 |
| TX `171→1937` | `SHOP_USER_WISH_LIST_ACK` | [:280](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/R187237OpcodeTable.cs#L280) `DRAGON_ALCHEMIST_UNIT_BONUS_NOTIFY (1937→754)` | 0 rows on S->C 1937 | 0 rows on S->C 754 |
| TX `1335→1727` | `COMBINATION_SHOP_GET_USE_INFO_ACK` | [:450](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/R187237OpcodeTable.cs#L450) `CLIENT_WEB_PAGE_URL_REQ (1585→1335)` | 0 rows on S->C 1585 | 3 rows on S->C **1335**, again the combination-shop reply on its un-translated wire |

The RX `810→80` row and TX `1435→1438` row are 14.1's and were left untouched.

One thing the wire repair does *not* change is the emptiness of some of these answers, and the report says so
rather than implying four systems were fixed. Each demanded reply is stamped by a shipped send class (**D5**,
6/6), and two of them are shipped stubs by legacy design: the wish-list request at
[ClientConnection.cs:743](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Network.Connection/ClientConnection.cs#L743)
is cased to [UnknownHandle.cs:16-20](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Packet/UnknownHandle.cs#L16)
`Handle_FFCF01`, which sends `UnknownPacket3` — logical 171 plus one zero `long`, exactly the 10-byte payload the
register measured 21 times. Moving that answer onto the wire the client reads as `SHOP_USER_WISH_LIST_ACK` is
what the demand does; making the answer *contain a wish list* would be a feature implementation, is not what was
changed here, and would need its own evidence-backed work item.

**Deliberately not demanded.** The census is over every manifest row whose name contains `SHOP` —
`grep -c 'new Entry("[^"]*SHOP' AgentServer/AgentServer.Structuring.Opcode/R187237OpcodeTable.cs` → **66 rows**
(60 non-identity + 6 identity) — and each row was measured twice: against the 4,031-row register on all four of
its sides (`C->S raw`, `C->S logical`, `S->C logical`, `S->C raw`, the same wire-matching rule
`tools/gen_task14_2_shop_census.js` uses) and through the shipped walk with
`node tools/explain_broad_mapping_walk.js <the 66 names>`. The grouping that came out:

| group | rows | why this is not a demand |
| --- | --- | --- |
| taken as demands by this increment | **5** | §4/§5 — the buy request and the four wrong-wire replies |
| observed traffic **and** the walk keeps both sides | **22** | already translated; there is nothing left to demand |
| 0 rows on every side | **32** | no observation to demand on behalf of; Task 14 §1 forbids inventing a mapping |
| identity rows (`raw == logical`) | **6** | a mapping would change nothing — 4 carry traffic (`2436/2437/2440/2441`), 2 are silent (`2438/2439`) |
| the entry-system stub | **1** | **NOT IMPLEMENTED**, first bullet below |
| | **66** | |

Only the stub's reason is pinned in code (checks **C08-C10**); the other rows are a measurement, and the two
commands above reproduce it. The three cases worth reading individually:

- `ENTRY_SYSTEM_SHOP_SCHEDULE_REQ` (C->S 1117, 21 connections, `logical_name=?`). The manifest pair is
  `1117→1099` and the walk does not keep it, but activating it would only hand the frame to
  [PackedAckMap.cs:243-251](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Packet/PackedAckMap.cs#L243),
  whose serializer writes a literal `openFlag = 1` and an end stamp 50 years out
  ([PackedEmptyAck.cs:49-56](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Packet.Send/PackedEmptyAck.cs#L49)).
  There is no real handler for 1099 anywhere (`grep` finds none in the dispatch switch). Answering a schedule
  question with "open, never closes" is a mock, which Task 14 §1 forbids. Recorded as
  **NOT IMPLEMENTED (stub only)** — checks **C08-C10**.
- `SELECT_SHOP_TRADE_INFO_*` / `SELECT_SHOP_USER_INFO_*` (2436–2441, six rows): these are **identity**
  pairs (raw == logical), four of them observed working in both directions (21 connections each way, 6- and
  22-byte answers) and two silent, and a mapping would change nothing for any of them. Not a defect.
- C->S 428 — 21 connections send it, the client CSV names no packet at that number (`?`) and the manifest has
  no row with raw 428. It is the *logical* of the couple ACK displaced above. Recording it, not inventing a
  mapping (**E11**).

## 7. Opcode changes

| | before this increment | after |
| --- | --- | --- |
| broad RX table | 470 pairs, 165 manifest rows excluded | **470 / 165 — unchanged totals**, one walked pair replaced by one demanded pair |
| broad TX table | 470 pairs, 164 excluded | **470 / 164**, same |
| demands taken before the walk | 1 RX / 1 TX (14.1) | **2 RX / 5 TX** |
| owner's authorized set | RX 5 (`217→716`, `858→653`, `1456→345`, `1761→1129`, `1800→1203`) + TX 3 (`815→377`, `1071→1544`, `1555→71`) | **identical** — re-asserted by checks A16/A17, and by `tools/activation_validate.js` in the sweep |
| gates | `EnableRxTranslation=true`, `EnableTxTranslation=true`, `EnableBroadSystemMappings=true` in `bin/settings.ini` (lines 44, 45, 52) | **untouched**; the broad table is still selected by that ini key, so the repair is off whenever the owner turns the broad flag off — proved by **B11/B12** |
| opcode numbers invented | — | **none**. Every pair is a name-matched row of `R187237OpcodeTable.cs`, only taken earlier in the walk |

## 8. Database changes proposed

**None.** No schema change, no migration, no new or altered stored procedure, no manual INSERT/UPDATE/DELETE,
no table or column name invented. The purchase path's procedure and its ten callees are already present in
the owner's starter dump and their signatures agree with the shipped C# (§3). If the live test in §12 shows a
procedure-level failure, the failure will be identified from its `ret`/`SIGNAL` text first, and any proposed
SQL will come to the owner as a separate, reversible change with a rollback — not applied on the spot.

## 9. Build result

```
MSBuild.exe TR_SERVER.sln -t:Rebuild -p:Configuration=Release -v:m -nologo
exit 0 · 0 error lines · 123 warning lines (CS0169 55, CS0414 24, CS0649 21, CS0219 9, CS0618 6, CS0661 4,
CS0660 4 — all pre-existing; not one of them names a file this increment touched)
all six bin/*.exe rebuilt 2026-11-15 01:46
```

The 01:46 rebuild is the one that matches the tree as delivered. Counting warnings here is a re-measurement, not
a repeat: the earlier build's output had been piped through `tail`, so only its last few warning lines survived
and the "123" was inherited from an older transcript. This time the whole transcript was kept and counted line by
line, and the code histogram above is what it produced.

The last change to anything compiled into `bin/` was `BroadTestMappingSet.cs` at 01:26 — three comment blocks
corrected after the displaced-rival traffic claim was re-measured (§6), with no mapping row changed — so the
shipped `bin/AgentServer.exe` is the binary these claims describe. The two test sources under `tools/tests` and
`tools/explain_broad_mapping_walk.js` were edited at 01:27/01:28; they are exercised by §11's sweep rather than by
the build. The runtime the owner boots is therefore the one containing these five pairs. The gate/config
agreement is proved separately by `tools/activation_validate.js` and `tools/post_build_gate_probe.ps1`, both green
in §11.

## 10. Automated test results

`bash tools/run_task14_2_acceptance.sh` → **step 0 reproducible, step 1: TASK 14.2 SHOP PURCHASE ACCEPTANCE
PASSED (101 checks)**, exit 0.

| section | checks | what it decides |
| --- | --- | --- |
| step 0 | 1 | the census regenerates byte-identically from `bin/Logs/Agent/opcodes_seen.tsv` (sha256 `f866aaa7…1a1d57`, 4,031 rows, 29 connections) — a demand whose measurements moved fails here rather than ageing quietly. Reports SKIP if the register is absent. |
| A | 23 | the five pairs are kept **as demands**, each named rival is gone, no demand was inverted, populations stay 470/470 and 165/164, the owner's 5+3 are all still present |
| B | 16 | the **compiled** resolvers: `Rx.Resolve(1789)=142`, `Tx.Resolve(656)=157`, the four reply pairs emit on the client's wires, the rivals pass through (the documented cost), construction itself proves all 470+470 pairs are chain-free, and nothing leaks into gates-off or broad-off modes |
| C | 10 | dispatch facts: no `Opcodes` member equals 1789, the switch judges the resolved number, case 1108 calls `Handle_BuyItem` one line below, the pre-login gate is ahead of it, the catch-all consumes the body and returns true, and the entry-system stub is why that pair was not demanded |
| D | 14 | each demanded reply is really stamped by a shipped send class (6/6) and answers a request that is cased **and observed being asked** |
| E | 27 | the register facts the citations rest on: 1789 seen untranslated (3 rows / 3 connections / 71 B), 0 rows on 157 and 656, the four wrong-wire replies with their byte sizes and the names the client gives them, 0 rows on every target and rival wire, and that the census carries no account identifier |
| F | 11 | what `Handle_BuyItem` will do now: 56 bytes per item under the shipped parser, `case 4006` fails unconditionally, unknown kinds say so, the four implemented kinds, the procedure call and its signature, the unmasked-identifier line counted rather than smoothed |

The suite's own closing NOTE states what it does not prove: that a purchase succeeds, that currency is
deducted exactly once, or that the 69-byte body parses. It is **offline only** — no client, server, socket,
login, packet on a wire, database access, or real capture written — and the shipped authorization record is
not modified by anything it checks.

## 11. Regression results

`bash tools/run_task14_1_sweep.sh` (globs every `tools/run_*.sh`, 41 runners) → **36 PASS / 3 FAIL / 2 SKIPPED**,
exit 0 (the sweep treats the three by-design refusals as reportable, not as regressions):

- `tools/run_increment22_scratch_dryrun.sh` — its preflight expects the **dormant** tree (two empty approval
  lists) that Increment 22 described; the tree has been armed since Increment 24/25. It refuses instead of
  silently describing a state it cannot see.
- `tools/run_increment24_scratch_dryrun.sh` — refuses to re-render the Increment 24 record because that file
  describes `rx=4 tx=2 permitted=6` and the tree is now `rx=5 tx=3 permitted=8`. It names
  `run_increment25_scratch_dryrun.sh` as the runner for the current state. Evidence preservation, working.
- `tools/run_increment24_validation.sh` — refuses to overwrite the pre-activation validation record and
  points at the `INC24_VALIDATION_ARTIFACT=…` path for a post-activation capture.
- SKIPPED: `tools/run_increment22_mutation_controls.sh` (**not run, at the owner's standing instruction**) and
  the sweep itself (would recurse).

Everything that could be affected by this increment is green, including:

| instrument | verdict |
| --- | --- |
| `tools/run_task14_1_acceptance.sh` | PASS — 69 checks (its A05/A06 rival assertions and its 470/165/164 pins still hold with the 14.2 demands present) |
| `tools/tests/increment8_regression.js` | PASS — its pins on the offline replay's 470/470 kept and 165/164 excluded are the same numbers the compiled table now reports |
| `tools/activation_validate.js`, `tools/post_build_gate_probe.ps1` | PASS — armed RX 5 / TX 3, gates on/on, 8 descriptors permitted, ini agreement |
| `tools/run_task14_2_acceptance.sh` | PASS — 101 checks (joined the sweep this increment, which is why PASS went 35 → 36) |
| the Task 12/13 capture, redaction, dispatch-basis, hazard-register and lobby-burst suites | PASS — unchanged, none relaxed |

No assertion was weakened, no expected value re-fitted to a new result, and no failure was silenced to obtain
these verdicts. Three fixes in this increment went the other way: the F02 read-window (`StartsWith` missed the
assigned reads and under-counted the item at 44 bytes), the F10 procedure needle (`CREATE PROCEDURE` vs the
dump's `CREATE DEFINER=… PROCEDURE`), and the C08 claim, which said "canned entry in the map table" where the
shipped code has a dedicated branch ahead of that table.

## 12. Live test status

**Verification level reached: 4** (source proof, synthetic decision, regression, Release build).
**Level 5-7 not reached**: no authorized runtime observation of a purchase, no Client behaviour, no playable
session. This increment does **not** claim the shop works; it claims the purchase request now reaches the
handler that could make it work, and that the shop's answers now leave on wires the client reads as shop
packets.

The owner's procedure, when ready (the client and the account stay entirely the owner's; Qoder automates
nothing and handles no credentials):

1. **Do not start a second server if one is already running.** Use the freshly built `bin/AgentServer.exe`
   (§9) through its own GUI.
2. Before logging in, note the time — the byte-heavy dump covers only ~19 minutes (§13 item 1), so the
   purchase attempt should happen **early** in the session.
3. Log in, reach the Lobby, open the shop, pick one cheap item, attempt the purchase. Record exactly what
   the client shows (nothing / an error dialog / a specific message / success but no item / item but no
   currency change).
4. Close the client, then **immediately** copy `bin/Logs/Agent` (at minimum `Warning/`, `Info/`,
   `opcodes_seen.tsv`, and every `protocol_dump.tsv*` present) so the evidence survives rotation.
5. What Qoder will then read, in order:
   - `RX raw=1789 logical=142 map=yes` — routing repaired. `map=no` again means the ini's broad flag is off.
   - absence of `Lobby opcode 1789 ignored` — the frame is no longer swallowed.
   - `NotForSale OR ItemInfo Error ItemNum:… fdSellItemNum:…` ([ShopHandle.cs:66](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Packet/ShopHandle.cs#L66)) — the item is known to the client but not to the server catalog: next cause, DB/definition side, and the reason §13 keeps the body question open.
   - `Unknown ShopType:{0}` or a `case 4006` fail ([ShopHandle.cs:217](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Packet/ShopHandle.cs#L217)) — the shop kind, not the routing.
   - `shop buy ret={0} user=… item=… sell=… kind=…` ([ShopHandle.cs:448](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Packet/ShopHandle.cs#L448)) — the procedure *ran and refused*; its `ret` value names the check that refused.
   - whether the answer arrives on S->C 157 and whether the four replies now appear on 1913/1623/1937/1727.

## 13. Remaining blockers

1. **The purchase body layout is UNKNOWN, and the bytes that would settle it are gone.** The captured frame is
   71 bytes = 2 opcode + **69 body**; the shipped parser consumes 8 + 56n, and 69 is not 8 + 56n for n = 1 or 2
   (**F02/F03**). The client CSV row for wire 1789 carries an *empty* third column — `Wire`, the column that holds
   the body layout as `b4 b2 b4 b8`-style unit descriptors for the rows that have one
   (`csv/trgame_unpacked_opcode.csv:1778` reads `1789,eServer_SHOP_BUY_PRODUCTS_TOGETHER_REQ,`), and none of the
   five retained `protocol_dump.tsv` rotations covers
   the 16:14-19:55 frames: the five current-schema files hold **38,183,266 bytes / 132,864 data rows** spanning
   only **13:01:01.175Z → 13:20:17.968Z (19 min 17 s)**, and two opcodes take **99.6 % of the rows and 98.9 % of
   the bytes** (37.78 MB of 38.18 MB) — C->S 1615 (66,163 rows, 20.11 MB) and S->C 197 (66,164 rows,
   17.67 MB). Method, so the figures can be re-derived: every line counted with its CRLF terminator, the five
   header lines excluded from the data-row total, and the 46,842-byte
   `protocol_dump.tsv.pre-current-schema` excluded from both totals. Choosing a
   layout now would mean inventing a packet body, which Task 14 §1 forbids, so the handler is left exactly as
   shipped and the next session must capture it.
   **Follow-up (task #201, owner-visible):** make bodies survive a session. Raising
   `ProtocolDumpKeepRotations`/`MaxFileBytes` alone cannot — at the measured **1.96 MB/min from those two
   opcodes alone** (1.98 MB/min for the dump as a whole) it would take gigabytes. The instrument already has the
   right mechanism (a live-spam set that
   shrinks or drops designated high-rate packets; `ProtocolDump.IsLiveSpam`, currently 322 / 699 / 648,
   [ProtocolDump.cs:90-91](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Network/ProtocolDump.cs#L90));
   a per-(direction, opcode) row budget is the version that does not require predicting which opcode will be
   chatty next. Any such change keeps schema v4 and the fail-closed redaction, and needs its own acceptance
   suite — which is why it is its own increment, not folded into a shop routing fix.
2. **`case 4006` fails unconditionally** ([ShopHandle.cs:217-218](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Packet/ShopHandle.cs#L217)):
   it returns `ShopBuyItemFail_New(...UNKNOWN)` with no validation of any kind, and unknown kinds fail the
   same way one line later but log `Unknown ShopType`. Which client shop sends 4006 is a live-session
   question; changing it blind could mask the answer, so it is recorded, not edited.
3. **No atomicity across the items of one purchase request.** The handler loops the item list and calls
   `BuyItemCheck` per item, each with its own `MySqlConnection`
   ([ShopHandle.cs:93-95](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Packet/ShopHandle.cs#L93),
   [425-436](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Packet/ShopHandle.cs#L425)), so a
   multi-item request can half-succeed and a client retry can double-charge wherever the procedure's own
   limit/duplicate guards do not catch it. The guards that *do* exist are inside the procedure
   (`EssenShopBuyLimitCount`, `usp_renewalShop_setBuyCount`) plus the `Duplicate entry` reconciliation at
   [ShopHandle.cs:466-479](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Packet/ShopHandle.cs#L466).
   The owner's requirement *"no duplicate purchases or currency deductions"* therefore cannot be answered
   from source alone; it is a live observation, and a transaction wrapper would be a separate, reviewed
   change.
4. **Account identifiers are written to the log unmasked by the shared catch-all.** Measured with a stated
   method — `grep -rn 'Log\.' AgentServer --include=*.cs | grep UserID`: **51 lines in 18 files**, of which 7
   already route the value through `CaptureRedactionPolicy.RedactAccount` and **44 do not**. Three are in
   [LobbyUnhandledHandle.cs:205](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Packet/LobbyUnhandledHandle.cs#L205)
   (check **F11** counts them in the compiled source), including the
   `Lobby opcode {0} ignored remain={1} user:{…}` line every swallowed packet passes through — the line that
   recorded §4's six purchase attempts.
   This increment neither edits those lines nor reproduces any value from them; the account names in the owner's
   own `Info/` log are elided in this report, and the capture artifacts it writes contain no account field
   (**E12**). Routing the remaining 44 through the existing
   `CaptureRedactionPolicy.RedactAccount` is a redaction change to handlers every system uses, and that
   belongs in front of the owner, not inside a shop routing increment.
5. **C->S 428** is sent by 21 connections, is unnamed in the client CSV, has no manifest raw row, and is not
   a number this server can name. Recorded; unmapped.
6. **The entry-system shop schedule** (1117, 21 connections asking) has **no implementation** — only the
   synthetic "open, never closes" stub described in §6. Classified NOT IMPLEMENTED rather than activated.
7. **P2's own steps 7-11 and 13 remain unmeasured** pending §12. The repair removes the routing blocker in
   front of them; it does not demonstrate that they work.
8. **Discovered while measuring the rotation gap, for 14.4:** the two opcodes that consume 98.9 % of the
   capture bytes are the daily-check-in pair — C->S 1615 = `NEW_ATTENDANCE_GET_USER_INFO_REQ` (translated to
   logical 273, whose Agent-side name is `AMBIGUOUS`), 66,163 requests in the retained window, all of them from
   **one** connection (`89811caa-000001`) whose own span is 1,157 s, i.e. **57.2 requests/second averaged over
   that connection**, and S->C 197 = `NEW_ATTENDANCE_GET_USER_INFO_ACK` on a wire the client CSV names
   `GET_SERVERSETTING_INFO_CHANGED_ACK` with `map=no`. A client that asks 66,163 times in under twenty minutes is
   not satisfied by the answer it
   is getting, and that answer is leaving on a wire the client reads as another system's packet — the same
   defect shape as P1 and P2. Not acted on here (different priority, and Task 14 §6 orders the work);
   recorded so 14.4 starts from a measurement instead of a hypothesis.

---

## 14. Addendum — the owner's 02:15:20 session judged these demands, and they fired

Written in the 14.3/14.4 follow-on increment, not by editing the sections above: everything in §1–§13 stays as
it was delivered, because it was true of the 4,031-row / 29-connection corpus it cites. The retained register has
since grown to **4,226 rows / 31 connections** (`bin/Logs/Agent/opcodes_seen.tsv`, sha256 `8d55d572aca4…`, span
`2026-11-13T04:51:05.489Z … 2026-11-14T19:23:11.600Z`), and its last hour is a session the owner ran **with the
binaries this report §9 built** — that is, containing the seven demands, but before 14.3/14.4 wrote any. So the
corpus now answers the §12 question that §13 item 7 said was unmeasurable, and the answer is in
`reports/Task14/evidence/Task14_2_shop_wire_census_post_activation.tsv` (same generator, second output file, so
the frozen census above is untouched).

**What was observed, at the wire level.** `19:17:41.853Z → 19:17:57.545Z` (`2026-11-15` local **02:17:41 →
02:17:57**, Thailand is UTC+7), one connection:

| register row | frames | mapping_applied | body |
|---|---|---|---|
| C->S 810 (bag request) | 1 new row, `yes` | translated to logical 80 by the 14.1 demand | 9 B |
| S->C 1438 (bag reply) | 1 row, `yes` | emitted on the wire the CSV names `GET_AVATAR_ITEMS_ACK` | 1129 B |
| C->S 1789 (purchase request) | 1 new row, `yes` | translated to logical 142 by the 14.2 demand | 71 B |
| S->C 157 (purchase answer) | **1 row, `yes`, 87 B** | the reply the frozen corpus had **0** of | 87 B |
| S->C 1913 / 1623 / 1937 (shop replies) | 1 row each, `yes` | the three demanded reply wires | 5612 / 14 / 10 B |
| S->C 1727 (combination-shop use reply) | **0 rows** | this one demanded wire was never exercised in the session | — |

The displaced rivals are still empty in the newer corpus (`S->C 1132 / 1570 / 754 / 1585` and
`C->S 685 / 798 / 1793` all 0 rows), and `C->S 428` is still sent untranslated by 22 connections — blocker
`428-1` is unchanged by any of this. Every line above is pinned as **section G of
`tools/tests/Task14ShopPurchaseAcceptance.cs`** (G01–G09, 16 checks; the suite went 101 → **117**), so the
census cannot quietly age.

**The 87-byte frame says more than "a reply left", and the arithmetic is worth showing rather than asserting.**
Two shipped packet classes stamp logical 656: `ShopBuyItemFail_New` writes opcode + one `int` = **6 B** total,
and `ShopBuyItem_ACK` writes, for *n* items and `isFarmOrShuItem=false`,
`2 + 4 + 4 + 56n + 4 + 1 + 4 + 8n + 4` = **`23 + 64n`** bytes (every term is `PacketWriter`'s documented width —
`Write(int)` 4 B at [PacketWriter.cs:156](file:///D:/TRTH_SERVER_20261028-main/AgentServer/LocalCommons.Network/PacketWriter.cs#L156),
`Write(long)` 8 B at [:226](file:///D:/TRTH_SERVER_20261028-main/AgentServer/LocalCommons.Network/PacketWriter.cs#L226),
`Write(byte)` 1 B at [:102](file:///D:/TRTH_SERVER_20261028-main/AgentServer/LocalCommons.Network/PacketWriter.cs#L102),
`Fill(20)` 20 B at [:493](file:///D:/TRTH_SERVER_20261028-main/AgentServer/LocalCommons.Network/PacketWriter.cs#L493)).
87 is that series at **n = 1**; the `isFarmOrShuItem=true` branch is `27 + 72n` (n=1 → 99 B), and n=2 on either
branch is 151 / 171 B. So the observed frame is the success serializer with exactly one item in the OK list,
which is what [ShopHandle.cs:103-105](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Packet/ShopHandle.cs#L103)
emits only when `list.All(a => a.BuySuccess)` — and it left 60 ms after the mapped purchase request.

**What that does and does not license.** It is a **level-5 observation** (runtime capture of the shipped table
translating, the handler answering, and the answer arriving on the client's own wire): the routing repair this
report claims is now seen working on a real socket, which §12 could only predict. It is **not** level 6 or 7.
The body was not captured (`CAPTURE-1`), so the frame's item number, price and currency effect are unknown; the
success serializer is also reachable from `MyRoomHandle.cs:1598`, so the length alone does not name the call
site — the 60 ms adjacency to C->S 1789 does, and only weakly. **No statement is made here that the purchase
succeeded from the player's point of view, no currency figure and no item identity; whether the client showed
the item belongs to the owner's own observation of that session.** §13 item 7's "steps 7–11 and 13 unmeasured"
therefore stands in its substance (what the procedures did, and what the client rendered) even though its
"0 rows on S->C 157" premise has been overtaken by the capture.
