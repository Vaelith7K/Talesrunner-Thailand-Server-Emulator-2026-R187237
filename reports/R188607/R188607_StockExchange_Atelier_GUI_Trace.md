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
