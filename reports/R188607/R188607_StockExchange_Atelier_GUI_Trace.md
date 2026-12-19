# R188607 Stock Exchange — 2025 Atelier GUI Trace

- Target: R188607 Client research repository `Vaelith7K/TalesRunner-R188607-Server-Research`, branch `main`
- Server branch receiving this research note: `work/r187237-room-inner-opcode-compat`
- Scope: inspect the already-present 2025 Atelier Stock Exchange GUI assets and reconcile the earlier research checkpoint.
- This is a client-resource audit only. No packet, handler, database, or production configuration is changed by this note.

## 1. Corrected resource location

The GUI files are present under `gui3/2025_atelier/lobby/` in the R188607 research repository. The earlier checkpoint statement that the GUI files were missing is stale and is superseded by this trace.

The following Stock Exchange GUI assets were confirmed in the repository tree:

| Client GUI asset | Bytes | SHA-1 blob |
|---|---:|---|
| `2025_atelier_exchange.gui` | 26,012 | `4e9658bca31d5e18e0d1dfab5f1d4842e6bf78cf` |
| `2025_atelier_exchange_buyok.gui` | 6,621 | `a1d75ad9eb1f224080584754fd14626dde1b5d7f` |
| `2025_atelier_exchange_itemdlg.gui` | 3,112 | `e105ea8c0990586b47bc7891e4baf323dccf7903` |
| `2025_atelier_exchange_okpopup.gui` | 3,840 | `89f4e61fba15ef2eb99d775dde605ff6c19208f7` |
| `2025_atelier_exchange_salestablepopup.gui` | 11,639 | `d6922433cda7a3b8ed036f7a37384277c9ad9496` |
| `2025_atelier_exchange_salestablepopup_itemdlg.gui` | 4,548 | `d8bc6c4aa640d97bfa0c85b1743eec0d84a44ae7` |
| `2025_atelier_exchange_salestablepopup_recordpopup.gui` | 9,584 | `ee6fd08afec5071f9c1ff57c462955c3c4607725` |
| `2025_atelier_exchange_salestablepopup_recordpopup_itemdlg.gui` | 3,109 | `47f53ca736df13eda936b52a2893e06dea55de0d` |
| `2025_atelier_exchange_sellok.gui` | 22,736 | `8ea74fdbc17981e222443273e3f8f319e3cadb87` |
| `2025_atelier_exchange_sellok_itemdlg.gui` | 1,376 | `1d321292ddfb43f96b50a1a6f488b6c865804f0e` |

## 2. Confirmed widget/control identifiers

String extraction from the binary GUI assets identifies these meaningful controls/labels:

### Main Exchange GUI
- Root/resource name: `2025_Atelier_Exchange`
- Item/detail controls include `ItemDlg01` through `ItemDlg10`, `ItemSearch`, `ItemSearchCopy`, `RecentPrice`, `LowestPrice`, `RecentPrice2`, `LowestPrice2`, `LowestPriceAmount`, `LowestPriceAmount2`, and `SellBtn`.
- Additional controls include `AlarmNumber`, `MaxNumChars`, and combo-box/drop-list controls.
- The GUI references the 2025 Atelier item-dialog resource for the first item dialog, while several repeated item-dialog slots reference the older 2022 JSCompany GUI resource path. This is a mixed-resource dependency and should be preserved when reconstructing the Client's selected UI tree; do not assume every nested widget is a 2025-named asset.

### Sales table popup
- Root/resource string: `2022_JSCompany_Exchange_SalesTablePopup` (legacy-named internal string retained in this GUI asset).
- Contains `ItemDlg01` through `ItemDlg08` and `Record`.
- The first item-dialog slot references the 2025 Atelier sales-table item dialog; repeated slots reference the 2022 JSCompany item dialog path.

### Sell confirmation/success GUI
- Root/resource name: `2025_Atelier_Exchange_SellOk`.
- Controls include `SellBtn`, `ItemName`, `ItemImageControl`, `ItemImg`, `LowestPrice`, `RealTakePrice`, `SellingPrice`, and `ItemDlg01` through `ItemDlg20`.
- The repeated item-dialog slots reference the older 2022 JSCompany sell-ok item-dialog resource.

### Buy confirmation/success GUI
- Root/resource string: `2022_JSCompany_Exchange_BuyOk`.
- Controls include `buyBtn`, `ItemImageControl`, `ItemImg`, `MyPoint`, `Price1`, and `Price2`.
- The legacy-named root string does not override the selected 2025 Atelier file path.

### Record popup
- Root/resource string: `2022_JSCompany_Exchange_SalesTablePopup`.
- Contains `ItemDlg01` through `ItemDlg08` and item/record presentation controls.
- First item-dialog slot references the 2025 Atelier record item-dialog asset; repeated slots reference the 2022 JSCompany sales-table item dialog.

### OK popup
- Root/resource name: `2025_Atelier_Exchange_OKPopup`.
- Contains `buyBtn` and `buyBtnCopy`.

These identifiers are GUI control/resource names, not packet command IDs. No network callback or serializer is inferred from a control name alone.

## 3. Protocol and server separation

The previously established Stock Exchange outer protocol remains raw opcode `2168`, distinct from TR Auction outer opcode `2170`, legacy Exchange, and Thank Offering. The previously audited Stock Exchange protocol has ten nested subcommand groups and the recorded ACK record sizes:
- List: 16 bytes
- SellList: 24 bytes
- FinishList: 20 bytes

The old server `AgentServer.Packet.ExchangeHandle` is a separate legacy exchange implementation. It invokes `usp_exchangeSystem_Exchange` / `usp_exchangeSystem_ExchangeEx` and sends legacy `eServer_EXCHANGE_SYSTEM_...` responses. Its implementation is not evidence for raw outer opcode 2168, the Atelier Stock Exchange database model, or the 2025 client payload format. Do not route the 2168 Stock Exchange through this legacy handler by name similarity.

## 4. Current implementation gate

The GUI audit clarifies the Client's screen/control inventory, but it does not provide:
- nested command values and direction for all ten groups;
- request/ACK payload layouts or field widths;
- authoritative R188607 listing, purchase, cancel, expiry, settlement, and proceeds rules;
- the live R188607 database schema/procedure definitions;
- the mapping between UI controls and exact packet-builder callsites.

Therefore no production handler, SQL procedure, or guessed empty ACK should be added from GUI evidence alone. Continue by proving the packet builders/parsers for outer 2168 and correlating each nested command with the above GUI workflows. Keep legacy Exchange and TR Auction routes untouched.

## 5. Verification status

- GUI file existence, paths, sizes, and blob identifiers: confirmed from the research repository tree.
- Relevant printable control/resource strings: extracted from the binary GUI assets returned by GitHub.
- Runtime GUI behavior: not tested.
- Network callbacks from GUI controls: not yet proven.
- Server code/SQL changes: none in this trace.
- Build/runtime validation: not performed.


## 6. Existing Server RX routing audit

The current Server branch was inspected after the GUI trace:

- `R188607OpcodeTable.cs` contains the legacy Exchange entries:
  - raw wire 65 → logical `eServer_EXCHANGE_SYSTEM_GET_USE_INFO_REQ` (logical 1422);
  - raw wire 1855 → logical `eServer_EXCHANGE_SYSTEM_EXCHANGE_REQ` (logical 351).
- The table has no raw-wire 2168 entry.
- `ClientConnection` dispatches the two legacy logical Exchange opcodes to `ExchangeHandle.Handle_GetExchangeSystemInfo` and `ExchangeHandle.Handle_ExchangeItem`.
- After named dispatch, unrecognized packets proceed to `PackedAckMap.TrySendEmptyAck`, then `LobbyUnhandledHandle.TryHandle`, and finally the unhandled-opcode logging/dump path.
- No dedicated Stock Exchange handler for raw 2168 was found in the inspected routing files.

This confirms a concrete server gap: raw 2168 is not currently routed as the R188607 Stock Exchange protocol by the opcode table or the inspected named dispatch cases. It must not be “fixed” by reusing the legacy Exchange handler: that handler implements a different request/response family and calls legacy exchange procedures.

This is a routing inventory only. Before adding a dedicated 2168 route, the ten nested command layouts and their matching response serializers must be tied to actual Client request/receive callsites. No 2168 mapping or dispatch code was added in this increment.


## 7. Detailed GUI workflow evidence

A second pass extracted the complete printable control-name/resource-string inventory from all ten exchange GUI files. The following workflow surfaces are now established from Client resources:

| Surface | Client controls / labels observed | What the GUI establishes |
|---|---|---|
| Main Exchange | `PrevBtn`, `NextBtn`, `PageText`, `Name`, `RecentPrice`, `LowestPrice`, `ItemDlg01..10`, `ItemSearch`, `SearchBtn`, `RefreshBtn`, `SalesTableBtn`, `SellBtn` | A paged item catalogue with name/search and price sorting/filter controls, refresh, entry to sales table, and sell flow. |
| Sales table | `ItemDlg01..08`, `Record`, `PrevBtn`, `NextBtn` | A separate paged sales-list surface with a record-history entry point. |
| Sales-table item dialog | `ItemName`, `ItemPrice`, `ItemPrice2`, `CancleBtn`, `GetBtn`, `ExpirationBtn` | Per-listing details and distinct cancel, get/claim, and expiration-related UI actions. The precise meaning/packet mapping of each action still needs code-callsite proof. |
| Record popup | `ItemDlg01..08`, `Record`, `PrevBtn`, `NextBtn` | A separate paged record/history surface. |
| Record item dialog | `ItemName`, `ItemPrice`, `ItemPrice2`, `CancleBtn`, `GetBtn`, `ExpirationBtn` | Reuses the same visible item-action vocabulary in the record detail surface. |
| Sell flow | `SellingPrice`, `LowestPrice`, `Limit` (default text `00 / 20`), `Commission` (default text `10%`), `RealTakePrice`, `SellBtn`, `ItemDlg01..20` | Sell submission has a price input, a 20-slot display/limit, a commission display, and a calculated take-home amount. The displayed 10% is a GUI default/label, not sufficient proof of server-side fee rules. |
| Buy confirmation | `GoodsName`, `MyPoint`, `Price1`, `Price2`, `Buy`, `Cancel` | A purchase confirmation surface compares the user's points with a price and exposes confirm/cancel actions. |
| Sell OK | `SellBtn`, `ItemName`, `LowestPrice`, `RealTakePrice`, `SellingPrice` | A post-sell/result surface shows the submitted price and take-home price. |
| OK popup | `buyBtn`, `buyBtnCopy` | Generic confirmation/continuation controls; exact command association not established. |

### Resource dependency correction

The 2025 Atelier parent GUI embeds legacy 2022 JSCompany item-dialog resources for repeated item slots. The 2025 Atelier resource tree also contains corresponding 2025 item-dialog variants, including:
- `2025_atelier_exchange_itemdlg.gui`
- `2025_atelier_exchange_salestablepopup_itemdlg.gui`
- `2025_atelier_exchange_salestablepopup_recordpopup_itemdlg.gui`

This means the parent GUI includes mixed-generation nested-resource references. Do not normalize all embedded references to 2025 paths in a client patch or server-side assumption; preserve the actual R188607 resource references.

### Protocol boundary

These controls prove the existence of distinct user-visible actions (browse/search, sort/filter, refresh, open sales table, sell, buy confirmation, record/history, cancel, get/claim, and expiration-related display/action). They do not prove that each action is a separate subcommand. One UI action may share a command with another action or carry an operation discriminator in the body. The ten known nested command groups must still be enumerated from the native Client packet construction and receive code, not inferred from GUI labels.


## 8. Evidence availability for native packet-callsite tracing

The R188607 research repository snapshot used for this pass contains 1,330 tracked tree entries, including 710 GUI resources, but no tracked executable, no `.data` files, and no opcode/packet/protocol CSV/TSV/TXT/MD/JSON artifact. The active conversation attachment list and accessible Library listing also did not expose `trgame_unpacked(1).exe`.

Consequently, the current evidence set is sufficient to map GUI workflow surfaces, but not to disassemble the R188607 client or prove the ten nested 2168 command layouts. This is an evidence-availability limitation, not proof that the client lacks those callsites. Do not substitute 2021 server schema or legacy Exchange code. Resume native tracing when the R188607 executable (or an equivalent extracted packet-builder/callsite report) is available in the active workspace.

## 9. Server-side legacy Exchange separation audit

A follow-up audit of the current Server branch confirms another important separation boundary:

- `ItemHolder.LoadExchangeSystemInfo()` loads only `iteminfo/essenexchangesystemnameinfo.txt` into `ExchangeSystemInfo`, keyed by an integer system number and a Boolean enable flag. It does not load `EssenStockExchangeItemInfo.txt`, nor any Stock Exchange listing/search/transaction catalog.
- The existing `ExchangeHandle.Handle_GetExchangeSystemInfo` reads one 32-bit system number and returns the legacy `eServer_EXCHANGE_SYSTEM_GET_USE_INFO_ACK` response.
- The existing `ExchangeHandle.Handle_ExchangeItem` reads three 32-bit values (system key, exchange ID, count), calls `usp_exchangeSystem_ExchangeEx`, and emits the legacy `eServer_EXCHANGE_SYSTEM_EXCHANGE_ACK` packet.
- The legacy `ExchangeItem` response serializes a reward-like list of `type/id/count` records, followed by the requested count and a trailing integer. It is not evidence of the 2168 Stock Exchange list, sell, buy, cancel, delivery, or settlement payloads.
- A repository-wide source-tree path audit found no dedicated Stock Exchange handler, Stock Exchange catalog loader, or Stock Exchange SQL/procedure implementation in the current branch. The only relevant production files are the legacy Exchange holder/handler/ACK path and unrelated exchange-named features.

### Consequence

Do not route raw 2168 to `ExchangeHandle`, reuse `usp_exchangeSystem_ExchangeEx`, or interpret `ExchangeSystemInfo` as the new market catalog. The new Stock Exchange needs its own profile-aware dispatch, request/ACK serializers, authoritative persistence model, and transaction layer after the native R188607 packet callsites and server-side DB definitions are established.

### Current implementation gate

The current evidence is enough to rule out the legacy handler as a compatible implementation. It is not enough to write a safe 2168 handler: the native command discriminator, per-command request fields, response layouts, and transaction/locking rules remain unproven. No production code or SQL was changed during this audit, and no build or live-client test was performed.

## 10. Native opcode-table signature check

The checked-in R188607 client opcode CSV provides one additional narrow fact:

- The exact row is `2168,eServer_StockExchangeSystem_PROTOCOL,b4`.
- The immediately adjacent outer protocol rows include `2166,eServer_TRIPLE_BBOB_PROTOCOL,b4`, `2167,eServer_DeliverySystem_PROTOCOL,`, `2169,eServer_ItemCollection_PROTOCOL,b4`, and `2170,eServer_TR_Auction_PROTOCOL,b4`.
- In this CSV, `b4` is the recorded 4-byte signature annotation for the outer protocol entry. It is consistent with a 32-bit outer-protocol selector/command field, but the CSV row alone does not name that field, establish signedness, or reveal the nested command values and payload layouts.
- The opcode name and annotation are present in `csv/trgame_unpacked_opcode.csv` and the generated `tools/trgame_client_opcodes_R188607.tsv`. This is client opcode metadata, not a server implementation or a decoded request schema.

### Safe protocol boundary

Treat raw 2168 as a dedicated outer Stock Exchange protocol with a 4-byte annotated field. Do not equate that field with a specific enum or one of the ten subcommand groups until its native read/dispatch callsite is traced. The ten-group count and the 16/24/20-byte ACK record sizes remain separate previously established evidence; they do not decode the outer field.

No command constants, packet structs, DB objects, handler routes, or guessed ACKs were added in this increment.
