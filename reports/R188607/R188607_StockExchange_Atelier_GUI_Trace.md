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

## 11. Adjacent outer-protocol routing comparison

A focused source comparison was made against the R188607-adjacent Item Collection protocol and the existing Capsule Machine V2 protocol. This identifies the Server's outer-protocol dispatch shape, but neither feature is a substitute implementation for Stock Exchange.

### Item Collection (client raw 2169)

- The R188607 opcode table maps client raw opcode `2169` named `eServer_ItemCollection_PROTOCOL` to Server logical opcode `2177`.
- `ClientConnection` dispatches logical `eServer_ItemCollection_PROTOCOL` to `LobbyHandle.Handle_ItemCollectionProtocol`.
- The handler reads a 32-bit `inner` discriminator, then an optional 32-bit `theme`, and branches on observed inner values. Inner 4 performs the month-reward claim path; inner 2/3 or theme 0 selects the user-info path; other themes return a collection-value response.
- This is direct evidence that a named outer protocol can carry multiple nested operations and that the profile raw-wire-to-logical mapping is distinct from the inner discriminator.
- It does not prove Stock Exchange uses the same field order, discriminator values, or ACK layout. The Item Collection `inner` and `theme` fields must not be copied into opcode 2168.

### Capsule Machine V2 (logical outer 2179)

- The Server dispatches `eServer_CapsuleMachineV2Protocol` (logical 2179) to `ParkHandle.Handle_CapsuleMachineV2Protocol`.
- Its dedicated ACK serializers write the outer protocol followed by nested command values (the inspected Info, PickUp, and GiveReward ACK classes use 5, 7, and 11 respectively), then command-specific bodies.
- Its holder loads capsule reward definitions through `usp_capsuleMachineGetMachineInfo` and constructs in-memory machine/reward records. This is a distinct feature-specific data path.
- These files demonstrate an established pattern for a dedicated nested protocol: one outer dispatch entry, a feature-specific handler, per-command serializers, and a feature-specific data holder. They do not establish Stock Exchange command IDs or payload formats.

### Stock Exchange routing result

- The current R188607 table has the Item Collection mapping `2169 → 2177`, but no mapping for raw 2168.
- The inspected `ClientConnection` named dispatch cases include Item Collection and Capsule Machine V2, but no Stock Exchange outer protocol case.
- `LobbyUnhandledHandle` also has no Stock Exchange case. Its generic ignored-opcode fallback is not a valid implementation path for market operations.
- `Opcodes.cs` names 2169 and 2170 as other logical protocol identifiers (`Tales Marble` and `Thank Offering`), while Item Collection's dedicated logical ID is 2177. Numeric adjacency or enum values cannot be used to infer Stock Exchange routing.

### Implementation consequence

The comparison supports a dedicated Stock Exchange architecture only at the high level: profile-aware outer mapping, explicit dispatch, nested command handling, feature-specific serializers, and an independently evidenced persistence layer. It does not justify borrowing Item Collection's two-int header or Capsule Machine's command numbers and packet bodies. Raw 2168 remains unrouted, and implementation remains gated on native Stock Exchange request/receive callsites and verified transaction semantics. No production code or SQL was changed in this increment; no build or live-client test was performed.

## 12. Mandatory ClientProfile isolation for implementation

Stock Exchange must be implemented as a profile-specific protocol, not as a universal handler that guesses packet layouts from the incoming bytes.

### Existing Server pattern verified

- `ClientConnection` owns a `ProtocolProfile` selected from `Conf.ClientProfileId` at connection construction.
- The receive path already contains explicit R188607-only raw-wire adapters for GuildMatch (`GuildMatchR188607Handle`) before the normal logical-opcode switch. The adapter checks `client.Profile.ProfileId` and refuses packets for other profiles.
- A separate `GuildMatchR187237Handle` exists and performs its own profile guard. Its shared-core delegation is explicit and passes profile-specific request/ACK wire IDs. This is the established precedent for keeping profile-specific packet entry points isolated while sharing only proven profile-neutral operations.
- `SendAsyncRaw` exists for already-resolved client wire opcodes, allowing a profile-specific serializer/adapter to avoid applying the legacy TX translation a second time.
- The regular `ProtocolProfile` RX/TX resolver and `R188607OpcodeTable` are selected by profile; a new protocol must not silently add a raw mapping that changes another profile's wire behavior.

### Stock Exchange profile contract

The implementation plan for outer raw 2168 is therefore:

1. Add a dedicated `StockExchangeR188607Handle` (or equivalently explicit R188607-only entry point) guarded by `client.Profile.ProfileId == "R188607"`.
2. Route raw 2168 only through the R188607-specific path after the outer field and nested discriminator are proven from the R188607 native client. Do not dispatch it to a shared/legacy Exchange handler.
3. Keep R187237 and every other client profile on their own mappings and handler paths. A future profile gets its own adapter and packet evidence; it does not inherit the R188607 parser by default.
4. Keep request parsing and ACK serialization profile-specific. Any shared business/service layer may be extracted only after the wire-independent semantics and persistence contract are demonstrated to match; packet structs, command numbers, and serializers remain profile-owned unless equivalence is proven.
5. Make outgoing Stock Exchange ACK opcode selection profile-aware and ensure raw sends bypass TX translation only when the serializer has already selected the correct native wire opcode.
6. Add tests that assert R188607 packets are accepted only by the R188607 adapter, other profiles do not enter it, profile-specific raw mappings do not collide, and malformed/unknown nested commands never fall through to legacy Exchange handling.

### Current status

This is an implementation constraint and architecture decision grounded in the existing profile-specific GuildMatch pattern. It is not a claim that Stock Exchange has been implemented. No Stock Exchange production handler, mapping, packet serializer, or SQL has been added; native 2168 command layouts remain unproven.


## 13. Receive-pipeline and fail-closed routing audit

A further source audit traced the actual receive boundary and the profile-specific adapter pattern more precisely.

### Receive boundary facts

- `ClientConnection` snapshots one immutable `ProtocolProfile` when the connection is constructed. `HandleReceived` reads the incoming 16-bit raw wire opcode, resolves it through `Profile.Rx.Resolve(wire, ...)`, records raw/logical provenance, and then performs profile-specific raw-wire interceptions before entering the ordinary logical-opcode switch.
- The R188607 GuildMatch adapters are called by explicit raw-wire checks in that pre-switch section. Each adapter also validates the connection's profile internally. This gives two barriers: the connection dispatch guard and the handler guard.
- R187237 has separate raw-wire checks and a separate adapter. Its raw values are not routed through the R188607 adapter. The source therefore provides a concrete two-profile pattern suitable for Stock Exchange.
- The existing `SendAsyncRaw` path writes a packet without applying the outer TX opcode resolver a second time. Its use is appropriate only after a profile-specific serializer has already placed the correct raw wire opcode in the packet. Normal `SendAsync` remains the logical-opcode path and applies `Profile.Tx.Resolve`.

### Why the generic fallback is not a safe Stock Exchange implementation

- The ordinary lobby unhandled path contains many explicit cases, including feature-specific handlers, empty ACK compatibility stubs, and ignored notifications. Its default branch logs the opcode and consumes the remaining body; it does not implement an unknown nested protocol.
- `PackedAckMap` is also not a suitable Stock Exchange route: it maps known logical request opcodes to ACK opcodes and emits generic packed responses. It has no native 2168 Stock Exchange request/ACK contract.
- Consequently, leaving raw 2168 to reach a generic fallback would at best consume it without the required market behavior. Adding it to a generic empty-ACK map would be unsafe because the Stock Exchange is a nested protocol with unverified command-specific bodies and state transitions.
- The safe future route is an explicit R188607 raw-2168 interception before the legacy logical switch, guarded by `Profile.ProfileId == "R188607"`. The handler must validate the complete outer header, command discriminator, body length, and command-specific fields before any state mutation. Unknown or malformed commands must be logged and rejected/consumed deliberately, never delegated to legacy `ExchangeHandle` or a generic ACK stub.

### Evidence boundary

This audit verifies the server-side routing mechanics and identifies the exact insertion boundary. It does not identify the Stock Exchange's inner command values, request layouts, ACK layouts, or transaction rules. Those remain gated on R188607 client-native callsite evidence. No production handler, opcode mapping, serializer, database object, or guessed packet structure was added in this increment.


## 14. Full Research-repository resource-tree correction and Atelier selector proof

A later direct recursive-tree query against the current main branch of TalesRunner-R188607-Server-Research returned 5,557 tracked entries (not the earlier 1,330-entry snapshot). This exposed a stale limitation statement in Section 8: the current tree does contain the Stock Exchange .data configuration files and catalog. Section 8's older tree count and “no .data files” statement must be read as a historical snapshot observation, not the current repository state. The executable/native callsite limitation remains separate.

### Exact Stock Exchange resource paths confirmed

All seven configuration resources are under script/eventchannelrenewal/exchange/:

| Resource | Git blob SHA |
|---|---|
| eventchannelexchange.data | 23624a2a54c49513ee4fd5f19d281c63b51fc72c |
| eventchannelexchangebuy.data | 3198f354015b44c25012d35711054c46d306b7cb |
| eventchannelexchangedata.data | 4032b7b60b7416de41ea853f1bf9fc7eed19f929 |
| eventchannelexchangefinish.data | 2b21df25745685762a800d09e6a34a91ed646f30 |
| eventchannelexchangesales.data | 6f87ad05e2010ec2a77ead38eb7589ec86f59404 |
| eventchannelexchangesell.data | 1eb499417e5dc57e4690adf5b4462f8d82ebd673 |
| eventchannelexchangeyesno.data | c3ffdf0e00313a2e2e50fd40f064b23aa283708f |

The catalog is script/eventchannelrenewal/exchange/essenstockexchangeiteminfo.txt, UTF-16LE, 2,355,392 bytes, blob SHA bfe32177752da946aeb14fc782790772ca8c2de2. The previously recorded 57,937-row / two-column catalog count remains the working inventory result; this pass independently reconfirmed the exact current path and blob.

### Selector and configuration values confirmed from the actual R188607 resources

The main eventchannelexchange.data explicitly contains:
- SelectIndex = "2";
- entry "1" points to the 2022 JSCompany Exchange GUI;
- entry "2" points to gui3/2025_Atelier/Lobby/2025_Atelier_Exchange.gui;
- entry "3" points to the 2026 21st Anniversary Exchange GUI;
- for entry "2": FeeItemNum = 0, RequestSize = 50, and SearchSize = 100.

The sibling buy, sales, finish/record, sell-result, and yes/no configuration resources also use SelectIndex = "2" and explicitly select the 2025 Atelier GUI path for their entry "2". This corroborates that the R188607 client selects the 2025 Atelier GUI set consistently across these Stock Exchange surfaces. It also proves the 2025 GUI selection is not inferred merely from the directory name.

eventchannelexchangedata.data separately contains RewardType = 414. This remains a client resource value; it is not evidence of a server DB column or a packet command.

### What this adds — and what it does not

This closes the resource-path/configuration gap and gives a reproducible mapping between selector index 2 and the 2025 Atelier Stock Exchange GUI family. It does not reveal nested command numbers, request field layouts, ACK bodies, server-side fee policy, listing lifecycle, or database transaction semantics. In particular, FeeItemNum = 0 in this selected client config supersedes any assumption that the old selector-1 fee item applies to R188607; it does not establish whether a server-side commission exists by another mechanism.

The catalog and seven config files are client resources. They must be used to understand the R188607 feature and item universe, not treated as a substitute for native packet callsites or a live R188607 server schema. Do not use the legacy 2021 database as implementation evidence.

### Verification

- Current Research main recursive tree: 5,557 entries; not truncated.
- Seven configuration files: fetched and inspected from current main.
- Main selector, sibling selector values, GUI paths, request/search sizes, fee item value, and reward type: read directly from the client resources.
- No Stock Exchange production handler, opcode mapping, SQL procedure, or database schema was changed.
- No native packet-callsite trace, build, or live-client test was performed.


## 15. Stock Exchange catalog format and row-count verification

The exact catalog file was fetched from the R188607 Research repository as base64 and decoded as UTF-16LE. Its byte size and Git blob match the current tree metadata:

- Path: script/eventchannelrenewal/exchange/essenstockexchangeiteminfo.txt
- Size: 2,355,392 bytes
- Blob SHA: bfe32177752da946aeb14fc782790772ca8c2de2
- Physical non-empty lines: 57,938, consisting of one header/comment line and 57,937 item records.
- Header: //fdItemNum,fdItemName
- Item records are comma-delimited with the item name quoted; names may contain non-ASCII Korean text and must be decoded with the file's UTF-16LE encoding.
- The first field is a numeric fdItemNum. All 57,937 item records have distinct first-field IDs (no duplicate item IDs found in this pass).

The prior shorthand “57,937 rows” is clarified here: it means 57,937 data records, plus the single header/comment line. A naive split on commas reports extra apparent columns when a quoted item name contains a comma; the file is a two-field CSV, not a variable-width table.

### Server-side implications

This catalog is a client-side item-number/name lookup for the Stock Exchange resource set. It does not contain listing IDs, seller/buyer identities, quantities, prices, listing states, timestamps, commission rules, or settlement records. It therefore cannot serve as the marketplace transaction database schema and must not be used to invent SQL tables or procedures.

For the future R188607 handler, treat fdItemNum as a client catalog key only after the packet callsite confirms the field's meaning and width. Validate incoming item IDs against the authoritative server item inventory/eligibility rules rather than trusting a client-provided catalog name. No item listing or transaction should be persisted solely from this text catalog.

### Verification status

- UTF-16LE decode: confirmed.
- Header and two-field CSV structure: confirmed.
- 57,937 data records and 57,937 unique first-field IDs: confirmed.
- No packet layouts, marketplace lifecycle, or server DB schema inferred from this catalog.
- No production code, SQL, or opcode mapping changed.


## 16. Binary GUI resource dependency and nested-dialog audit

The 2025 Atelier GUI assets were fetched as their original binary payloads (not text-converted previews) and their embedded ASCII resource strings were inspected. This pass adds a concrete dependency map for the selected GUI family and identifies legacy-named nested resources that remain embedded inside 2025 Atelier parents.

### Parent GUI identity and nested dialog references

| Selected 2025 Atelier file | Embedded dialog identity | Nested SubDlgRoute / child resource evidence |
|---|---|---|
| 2025_atelier_exchange.gui | 2025_Atelier_Exchange | ItemDlg01 routes to gui3/2025_atelier/lobby/2025_atelier_exchange_itemdlg.gui; ItemDlg02–10 include gui2/2022_jscompany/2022_jscompany_exchange_itemdlg.gui references |
| 2025_atelier_exchange_salestablepopup.gui | 2022_JSCompany_Exchange_SalesTablePopup | ItemDlg01 routes to gui3/2025_atelier/lobby/2025_atelier_exchange_salestablepopup_itemdlg.gui; ItemDlg02–08 include gui2/2022_jscompany/2022_jscompany_exchange_salestablepopup_itemdlg.gui references |
| 2025_atelier_exchange_salestablepopup_recordpopup.gui | 2022_JSCompany_Exchange_SalesTablePopup | ItemDlg01 routes to gui3/2025_atelier/lobby/2025_atelier_exchange_salestablepopup_recordpopup_itemdlg.gui; ItemDlg02–08 include the legacy gui2/2022_jscompany/2022_jscompany_exchange_salestablepopup_itemdlg.gui reference |
| 2025_atelier_exchange_sellok.gui | 2025_Atelier_Exchange_SellOk | ItemDlg01–20 include gui2/2022_jscompany/lobby/2022_jscompany_exchange_sellok_itemdlg.gui |
| 2025_atelier_exchange_buyok.gui | 2022_JSCompany_Exchange_BuyOk | No separate child-dialog route was found in the extracted resource strings |
| 2025_atelier_exchange_okpopup.gui | 2025_Atelier_Exchange_OKPopup | No separate child-dialog route was found in the extracted resource strings |

The GUI resource filenames and embedded dialog identities are not always aligned: the SalesTablePopup and BuyOk resources are stored under 2025 Atelier filenames but retain 2022 JSCompany embedded dialog identity strings. This is a resource-level naming/compatibility fact, not proof that the feature is routed to the 2022 server protocol.

### Action/control surface cross-check

The binary resources independently expose these control names:
- Main Exchange: PrevBtn, NextBtn, PageText, Name, RecentPrice, LowestPrice, ItemDlg01–10, ItemSearch, SearchBtn, RefreshBtn, SalesTableBtn, SellBtn, and MinMaxRefreshBtn.
- Sales table and record popup: ItemDlg01–08, Record, PrevBtn, NextBtn, and PageText.
- Sales-table item dialog: ItemName, ItemPrice, ItemPrice2, CancleBtn, GetBtn, and ExpirationBtn.
- Sell flow: SellingPrice, LowestPrice, Limit, Commission, RealTakePrice, SellBtn, and ItemDlg01–20.
- Buy confirmation: GoodsName, MyPoint, Price1, Price2, buyBtn, and Cancel.
- Result popup: buyBtn and CloseBtn.

These strings establish serialized GUI control identifiers and embedded child-resource references. They do not establish native callback function names, packet command IDs, or request/ACK layouts. In particular, the labels Commission and Limit are UI fields only and do not independently prove server-side fee or listing-limit policy.

### Interpretation and implementation guardrails

1. Keep the 2025 Atelier parent resources and their explicit child-resource references intact when reconstructing the client workflow. Do not assume all repeated item slots use the same child GUI: the first slot often references a gui3/2025_atelier child while subsequent slots reference a gui2/2022_jscompany child.
2. Do not rename or normalize embedded dialog identities based only on the outer filename. Runtime GUI compatibility may depend on those serialized identities and route keys.
3. Do not treat legacy GUI child assets as evidence to reuse the legacy Exchange server handler, opcodes, or 2021 database schema. UI asset reuse and wire-protocol reuse are separate questions.
4. The controls indicate available user actions and displayed values, but native client callsites are still required to map each action to a Stock Exchange subcommand and its packet body.

### Verification

- Six principal 2025 Atelier GUI binaries and four related child-dialog binaries were fetched from Research main and inspected in original binary form.
- Exact embedded identity strings, control names, and child-resource path strings were recorded above.
- No GUI binary was modified.
- No server code, SQL, opcode table, or production handler was changed.
- No native callback mapping, packet layout, build, or live-client test was claimed.


## 17. Full selector-2 configuration audit and resource-path casing

All seven Stock Exchange configuration resources were fetched again as UTF-8 text and parsed with trailing-comma tolerance where required. This pass compares selector entries 1, 2, and 3 instead of only reading the active selector.

### Selector matrix

| Resource | Active selector | Selector 2 GUI / piece | Selector-2 feature values |
|---|---:|---|---|
| eventchannelexchange.data | 2 | Main Exchange + ItemDlg | FeeItemNum=0; RequestSize=50; SearchSize=100; GuideName="null" |
| eventchannelexchangesales.data | 2 | SalesTablePopup + ItemDlg | GUI references only |
| eventchannelexchangesell.data | 2 | SellOk + ItemDlg | GUI references only |
| eventchannelexchangebuy.data | 2 | BuyOk | GUI reference only |
| eventchannelexchangefinish.data | 2 | SalesTablePopup_RecordPopup + ItemDlg | GUI references only |
| eventchannelexchangeyesno.data | 2 | OKPopup | GUI reference only |
| eventchannelexchangedata.data | N/A | No GUI selector object | RewardType=414 |

For the five selector-indexed GUI families that define entries 1, 2, and 3, selector 2 consistently selects the 2025 Atelier paths; the yes/no file defines selectors 2 and 3 and selects 2. All six GUI configuration files set SelectIndex to the string "2". The separate data file contains only RewardType=414.

### Legacy-versus-selected values

The main Exchange config provides a direct selector comparison:
- Selector 1 (2022 JSCompany): FeeItemNum=101099, RequestSize=50, SearchSize=100.
- Selector 2 (2025 Atelier): FeeItemNum=0, RequestSize=50, SearchSize=100.
- Selector 3 (2026 21st Anniversary): FeeItemNum=0, RequestSize=50, SearchSize=100.

Therefore the selected R188607 client configuration does not specify the old selector-1 fee item 101099. This is stronger than merely observing a zero in isolation, but it still only establishes the selected client resource value; it does not prove the server's complete commission/fee policy. The GUI labels Commission and Limit remain display/input controls, not authoritative business rules.

### Resource path case comparison

Every selector-2 GUI and piece path was compared with the tracked Research repository tree. The referenced paths resolve to tracked files when compared case-insensitively, but the stored path strings use mixed-case directory/file names (for example, gui3/2025_Atelier/Lobby/2025_Atelier_Exchange.gui) while the tracked tree stores lowercase names (gui3/2025_atelier/lobby/2025_atelier_exchange.gui). This casing difference applies to the selector-2 GUI family and its piece resources.

This is a repository/resource-path casing observation only. Do not rewrite client resources or infer a server-side path-resolution rule from it. Windows client filesystem lookup is commonly case-insensitive, whereas a case-sensitive environment would require deliberate normalization if these paths were ever resolved there. Any server loader behavior must be verified from its own code and runtime.

### Source-format note

eventchannelexchangeyesno.data contains trailing commas after object properties, so strict JSON.parse rejects the raw text. The values above were read using a trailing-comma-tolerant parse; the source file was not modified. Do not “fix” or reserialize this client resource as part of server implementation.

### Verification and boundaries

- All seven config resources were fetched from Research main and their current blob SHAs matched the previously recorded values.
- Six GUI selector files report SelectIndex="2".
- All selector-2 GUI/piece references matched tracked paths case-insensitively; none matched exact tracked path casing.
- Selector 1/2/3 main Exchange FeeItemNum and shared request/search sizes were compared directly.
- eventchannelexchangeyesno.data trailing-comma syntax was recorded; source untouched.
- No server code, SQL, opcode mapping, GUI resource, or production handler was changed.
- This resource audit still does not expose Stock Exchange packet subcommands, request/ACK layouts, callback addresses, or server transaction semantics.


## 18. R188607 native executable: outer protocol ID, request subcommands, and ACK dispatch

A previously referenced Library executable, trgame_unpacked(1).exe, was located and inspected directly. This is the first native-code evidence in this report; the conclusions below come from the executable's protocol-name table and x64 disassembly, not from legacy server/database code.

### Executable identity and reproducibility

- Input file: trgame_unpacked(1).exe
- Size: 50,590,720 bytes
- SHA-256: 9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4
- Format: PE32+ / x86-64, 7 sections
- PE timestamp: 2026-12-08 00:15:38 UTC
- Embedded CodeView PDB path: D:\\_TH\\res\\exec\\trGame.pdb (PDB itself was not present in the Library)
- The executable was inspected in place; it was not modified.

### Outer protocol ID confirmed by the executable's native name table

The executable contains a contiguous protocol-name table of 2,506 entries, beginning with index 0 eServer_DUMMY. Each entry is a pointer/length pair. The table entry at index 2168 is exactly eServer_StockExchangeSystem_PROTOCOL.

Adjacent native table entries:
- 2166: eServer_TRIPLE_BBOB_PROTOCOL
- 2167: eServer_DeliverySystem_PROTOCOL
- 2168: eServer_StockExchangeSystem_PROTOCOL
- 2169: eServer_ItemCollection_PROTOCOL
- 2170: eServer_TR_Auction_PROTOCOL

This independently matches the checked-in R188607 client opcode CSV row 2168,eServer_StockExchangeSystem_PROTOCOL,b4. The native name-table index, CSV opcode row, and protocol-name string agree: Stock Exchange outer protocol ID is 2168. The b4 CSV annotation remains metadata; the disassembly below independently shows the nested command selector is read as a 4-byte value.

### Nested request command IDs and serialized request bodies

The client request serializers build a buffer whose first field is a 32-bit command selector. The following values are written as 32-bit little-endian integers unless otherwise noted.

| Request operation | Inner command | Body written after command | Native serializer / caller evidence |
|---|---:|---|---|
| Search | 3 | Two zero-valued 32-bit fields, then a string encoded as a 16-bit byte-length followed by that many bytes | Serializer 0x140758670; Search caller 0x1401b4c30 |
| ListInfo / ListInfoRefresh | 4 | Two 32-bit fields | Serializer 0x1407584a0; callers 0x1401bcde2 and 0x1401b3f40 |
| DetailInfo | 6 | One 32-bit field | Caller/serializer 0x1401bce60 |
| UserBuyItem | 8 | Two 32-bit fields | Serializer 0x140758870; caller 0x1401b13d0 |
| UserSellItem | 10 | Three 32-bit fields | Serializer 0x140758a40; caller 0x1401abf40 |
| UserSellCount | 12 | No additional body field | Caller/serializer 0x1401bd010 |
| UserSellList | 14 | No additional body field | Caller/serializer 0x1401bd160 |
| UserFinishList | 16 | No additional body field | Caller/serializer 0x1401ac080 |
| UserSellCancel | 18 | One 32-bit field | Caller/serializer 0x1401bd2b0 |
| UserPointReceive | 20 | Two 32-bit fields | Serializer 0x140758c70; caller 0x1401ae620 |

For Search, the shared string writer at 0x1406bc430 explicitly writes a 16-bit length before copying the bytes. The character encoding of those bytes is not established by this pass. The two preceding zero-valued fields are confirmed serialized values; their business meanings are not established.

The ListInfo and ListInfoRefresh UI paths both call the same command-4 serializer. Their two transmitted values are preserved as opaque 32-bit fields here; their business meanings and range constraints require further consumer/server evidence.

### Nested ACK command dispatch confirmed

The native receive dispatcher at 0x1407bb5b0 reads the first four bytes of the Stock Exchange protocol body as a 32-bit selector. It subtracts 2 and dispatches through a bounded jump table covering selector values 2 through 21. Only the following ten values have handlers:

| ACK operation | Inner command | Native parser / dispatch evidence |
|---|---:|---|
| NOTIFY | 2 | Dispatcher branch 0x1407bb60c |
| LIST_ACK | 5 | Dispatcher calls parser 0x1407bb9c0 |
| CONTENT_ACK | 7 | Dispatcher branch 0x1407bb65c |
| USER_BUY_ACK | 9 | Dispatcher branch 0x1407bb6fa |
| USER_SELL_ACK | 11 | Dispatcher branch 0x1407bb76f |
| USER_SELL_COUNT_ACK | 13 | Dispatcher branch 0x1407bb7e4 |
| USER_FINISH_LIST_ACK | 15 | Dispatcher calls parser 0x1407bbb80 |
| USER_SELL_LIST_ACK | 17 | Dispatcher calls parser 0x1407bbd60 |
| USER_SELL_CANCEL_ACK | 19 | Dispatcher branch 0x1407bb863 |
| POINT_RECEIVE_ACK | 21 | Dispatcher branch 0x1407bb8c2 |

Other selector values in the checked range route to the dispatcher's default path; they are not evidence of additional supported commands. The native handler names are referenced by the dispatcher as CNetClientManager::StockExchangeSystem_Protocol_<operation>.

### ACK body structure confirmed by native parsers

All of these ACK parsers read a 32-bit result/status field immediately after the inner selector. A nonzero status takes the shared error callback path. On the zero-status path, the following fields are consumed:

| ACK operation | Successful body after status | Record stride |
|---|---|---:|
| NOTIFY | No additional field read by this parser | N/A |
| LIST_ACK | Two 32-bit metadata fields, a 32-bit record count, then four 32-bit fields per record | 16 bytes |
| CONTENT_ACK | Four 32-bit fields | N/A |
| USER_BUY_ACK | Two 32-bit fields | N/A |
| USER_SELL_ACK | Two 32-bit fields | N/A |
| USER_SELL_COUNT_ACK | One 32-bit field | N/A |
| USER_FINISH_LIST_ACK | 32-bit record count, then five 32-bit fields per record | 20 bytes |
| USER_SELL_LIST_ACK | 32-bit record count, then fields sized 4 + 4 + 8 + 4 + 4 bytes per record | 24 bytes |
| USER_SELL_CANCEL_ACK | One 32-bit field | N/A |
| POINT_RECEIVE_ACK | Three 32-bit fields | N/A |

The LIST_ACK parser is at 0x1407bb9c0; it reads the 16-byte entries and advances its output vector by 0x10. USER_FINISH_LIST_ACK at 0x1407bbb80 reads five 32-bit values and advances by 0x14. USER_SELL_LIST_ACK at 0x1407bbd60 reads a 4-byte, 4-byte, 8-byte, 4-byte, 4-byte sequence and advances by 0x18. These are native-confirmed record widths; field meanings, signedness for each individual field, and business semantics remain open.

### Confirmed versus unresolved

Confirmed from this executable:
- Outer protocol name-table index 2168 is eServer_StockExchangeSystem_PROTOCOL.
- Request inner selectors and serialized field widths listed above.
- Search's string prefix is a 16-bit length.
- Receive dispatcher reads a 32-bit inner selector and handles the ten ACK selector values listed above.
- LIST_ACK, USER_FINISH_LIST_ACK, and USER_SELL_LIST_ACK record strides are 16, 20, and 24 bytes respectively.
- Error handling is status-first and branches to a shared error callback when status is nonzero.

Still unresolved:
- Business meaning, signedness, valid ranges, and database identity of each opaque request/ACK field.
- Search string encoding and normalization rules.
- Which exact user-visible search/list interactions share the LIST_ACK response.
- Whether command 2 NOTIFY is unsolicited-only or also answers a request.
- Detailed semantics of each ACK record field and lifecycle transitions for listing, delivery, expiration, cancellation, and point settlement.
- Server-side persistence schema and transaction/locking rules.

### Implementation consequence

The previous blocker “no native packet-callsite evidence” is now partially closed. The R188607 wire adapter can be designed against confirmed command IDs and field widths, but production state mutation/SQL must still wait for field semantics, server-side validation rules, and lifecycle behavior. Implement only a StockExchangeR188607Handle entry guarded by client.Profile.ProfileId == "R188607"; keep packet parsers, serializers, ACK builders, and mappings profile-owned. Do not route raw 2168 through the legacy Exchange handler and do not reuse 2021 database definitions.

### Verification

- Native executable SHA-256 recorded above.
- Native protocol-name table index 2168 and adjacent entries read directly from the PE.
- Request serializers and callers inspected at the addresses listed above.
- Receive dispatcher and three variable-record ACK parsers inspected directly.
- No production C# code, SQL, opcode mapping, or GUI resource was changed in this increment.
- No build or live-client runtime test was performed.


## 19. R188607 Stock Exchange client rules, lifecycle labels, and localized result categories

The selected client string resource script/eventchannelrenewal/string/eventchannelstring.data was inspected directly and cross-checked against native executable references. This adds client-defined user-facing validation categories and several numeric parameters without treating localized text as a server database schema.

### Resource identity

- Path: script/eventchannelrenewal/string/eventchannelstring.data
- Git blob SHA: 0e67de1a669752e446e54d3e23c9e75d7bf2361d
- Contains 33 keys matching StockExchange / MessageFailedStockExchange / FailedStockExchange.
- The same key family is not present in the two older spring/winter string-resource variants inspected in this pass.

### Client-defined marketplace lifecycle and user messages

The resource defines these visible success/status labels:
- StockExchangeBuy: purchase completed.
- StockExchangeSell: sale listing registered.
- StockExchangeCancel: cancellation completed.
- StockExchangeExpiration: item reclaimed/returned.
- StockExchangeReceive: proceeds received.
- StockExchangeEtc: other.
- StockExchangeWaiting: waiting.
- StockExchangeTimeOver: time expired.
- StockExchangeBuyCancel: item has already been sold.

These labels establish client-visible transaction categories, not the server's exact database state enum or transition table.

### Client-visible validation/error categories

The resource contains these named result-message categories:
- MessageFailedStockExchangeSystem_Result_DB_Error
- MessageFailedStockExchangeSystem_Result_MaxSlot
- MessageFailedStockExchangeSystem_Result_Invalid_Price
- MessageFailedStockExchangeSystem_Result_Invalid_Item
- MessageFailedStockExchangeSystem_Result_Invalid_Fees
- MessageFailedStockExchangeSystem_Result_Invalid_Storage
- MessageFailedStockExchangeSystem_Result_EndTime
- MessageFailedStockExchangeSystem_Result_RESET
- MessageFailedStockExchangeSystem_Result_Maginot_Line

The Thai message values correspond to generic DB failure, insufficient delivery/storage slots, invalid price, ineligible item, invalid fee data, item missing from storage, expired time, processing/reset, and a pre-receive settlement step. These are localization keys and text values only. This pass did not identify the numeric result codes that select each key, nor prove which operations can return each category.

Other client-visible guards/messages:
- Market unavailable: MessageFailedStockExchangeSystemUse.
- Outside operating hours: MessageFailedStockExchangeSystemTime; its displayed hours are 08:00 through 04:00 the following day.
- Search requires more than four characters: FailedStockExchangeSearch.
- Empty search result: FailedStockExchangeSearchEmpty.
- Search result limit message: FailedStockExchangeSearchFull, which states that only the latest 100 items are displayed and asks for a more specific query.
- Buying one's own listing is disallowed: FailedStockExchangeBuyMyItem.
- Insufficient Maou: FailedStockExchangeBuyMoney.
- FailedStockExchangeExpiredItem is named as an expired-item error, but its actual Thai message says fees were updated and asks the user to wait and retry. Preserve the key/message distinction; do not infer a precise server result meaning from the key name.

The search-length and result-limit messages align with the main selector-2 config values RequestSize=50 and SearchSize=100 only in part: SearchSize=100 is consistent with the displayed 100-result limit. The four-character minimum is an additional client-side validation rule found in the string resource; it is not encoded by SearchSize.

### Numeric client resource values

The same resource contains:
- StockExchangeDeliveryTime1 = 100
- StockExchangeDeliveryTime2 = 1
- StockExchangeDeliveryMin = 10
- StockExchangeDeliveryMax = 14400

The numeric values are recorded exactly. Their time units and whether they are authoritative server constraints are not established from the resource alone.

The native function at 0x1401af130 reads the keys StockExchangeDeliveryTime1 and StockExchangeDeliveryTime2 and uses the resulting integers in a duration conversion of the form inputValue / DeliveryTime1 * DeliveryTime2 before applying another clamp. This proves these two values participate in a client-side duration calculation; it does not establish the units or server-side accepted range. The DeliveryMin/DeliveryMax keys were not mapped to a native consumer in this pass.

### Fee and sell-count configuration lookup

The native sell-dialog setup function at 0x1401ad750 looks up the named key StockExchangeFee and parses a numeric value from the generic resource/config lookup path. The value is used in the sell-dialog setup flow. The numeric value itself was not found in the seven Exchange .data resources or the inspected eventchannelstring.data, so its authoritative source remains unresolved.

The same function reads the current sell-count value from the client manager state at offset +0x88 and passes it into the sell-dialog UI flow. The GUI's Limit display defaults to 00 / 20, but neither the GUI default nor the current-count field proves that 20 is the authoritative server limit. The key StockExchangeSellCount exists in the executable, but its full lookup/consumer chain was not resolved in this pass.

The separate GUI field Commission and its displayed default must not be used as a substitute for the unresolved numeric StockExchangeFee source. Likewise, do not hardcode 10% from a GUI label.

### Operating-hours and client-side checks

The operating-hours message is explicitly 08:00 to 04:00 on the following day. The executable references MessageFailedStockExchangeSystemUse and MessageFailedStockExchangeSystemTime in the Stock Exchange UI flow, confirming these are active client-facing error paths. The server must independently validate operating hours using its own clock/time-zone policy; do not trust a client-provided open/closed flag.

### Server implementation implications

These client resources suggest the future server service needs explicit validation/result categories for item eligibility, inventory/storage presence, price bounds, fee consistency, available delivery slots, end-time/expiry, operating hours, own-listing purchase, and insufficient currency. They do not define the SQL schema, numeric error codes, fee formula, listing limit, or transaction isolation rules.

Do not implement these categories by copying legacy 2021 procedures. Use them as a checklist to continue tracing the R188607 client and then design profile-specific request validation and server-owned persistence. Keep all unknown numeric limits and field meanings unresolved until supported by R188607 evidence.

### Verification

- eventchannelstring.data fetched from Research main and blob SHA recorded above.
- All 33 matching StockExchange-related keys extracted from the parsed resource.
- Native references to StockExchangeFee, DeliveryTime1, DeliveryTime2, MinMaxGameMoney2, search guards, buy-money guard, and market-time/use messages mapped to their containing functions.
- No numeric error-code mapping or authoritative server fee/listing policy inferred.
- No server code, SQL, opcode table, or client resource changed.
- No build or live-client test was performed.


## 20. Sell-list record consumer: native status discriminator and SalesTable alarm

A follow-up trace connected the 24-byte USER_SELL_LIST_ACK records to the client UI consumer.

### Native consumer path

1. The receive parser at 0x1407bbd60 decodes each USER_SELL_LIST_ACK record as 4 + 4 + 8 + 4 + 4 bytes (24 bytes).
2. The callback at 0x14163c600 computes the vector count using a 24-byte stride and copies the records into client state.
3. It then invokes 0x1401b60a0 to refresh the SalesTable alarm indicator.
4. That consumer iterates the stored 24-byte records in 0x18-byte steps and tests the final 32-bit field at offset +0x14 against the literal value 3.
5. Each matching record increments a counter. The consumer resolves the SalesTable_Alarm GUI control and its AlarmNumber child, then updates the visible count/indicator based on that counter.

### What this proves

- The final 32-bit field of the 24-byte sell-list record is consumed by the UI as a status discriminator.
- Records whose final field equals 3 contribute to the SalesTable alarm count.
- The 24-byte record is not merely copied as opaque display data; at least its final field controls a visible UI count.

### What remains unknown

- The business meaning of status value 3 (for example, whether it means completed, claimable, pending receipt, or another state) is not established by this comparison alone.
- The meanings and signedness of the first five bytes/words/fields remain unresolved.
- The alarm count must not be reinterpreted as the user's total active listing count or server-side listing limit without further evidence.

### Verification

- USER_SELL_LIST_ACK parser, callback, vector-copy helper, and SalesTable_Alarm consumer inspected in the native executable.
- Record stride and final-field offset verified directly from the disassembly.
- No status enum name, SQL column, or server transaction state was invented.
- No production server code or SQL was changed; no build or live-client test was performed.


## 21. Listing-row identity cross-check through cancel and proceeds callbacks

A further native callback trace links the one-field cancel request and two-field proceeds request to the 24-byte sell-list records.

### Row-key use in successful callbacks

- USER_SELL_CANCEL_ACK command 19 supplies one 32-bit value to the client callback at 0x1401be840.
- That callback scans the client's stored sell-list vector in 0x18-byte steps and compares the ACK value with the first 32-bit field at record offset +0x00.
- On a match, the callback removes that 24-byte record from the local vector, refreshes the SalesTable UI, and requests DetailInfo again using the current selected-detail key.
- POINT_RECEIVE_ACK command 21 supplies three 32-bit values to the callback at 0x1401bec90. Its first value is likewise compared with the first 32-bit field of each 24-byte sell-list record; a match is removed from the local vector before the UI refresh.
- The USER_BUY_ACK success callback at 0x1401bdef0 receives two 32-bit values and issues a DetailInfo request using its first value. The second value's business meaning remains unresolved.

### Strongest safe interpretation

The first 32-bit field of the 24-byte USER_SELL_LIST_ACK record is a client-side row identity/key: it is used to locate and remove a specific row after cancellation or proceeds receipt. The one-field USER_SELL_CANCEL request (command 18) is consistent with this identity usage, but this pass does not prove the database column name or guarantee that the value is a globally unique listing ID rather than another server-defined row key.

For the 24-byte sell-list record, the currently established layout is therefore:
- offset +0x00: 32-bit row identity/key (client matching behavior confirmed)
- offset +0x04: 32-bit opaque field
- offset +0x08: 64-bit opaque field
- offset +0x10: 32-bit opaque field
- offset +0x14: 32-bit status discriminator (value 3 contributes to SalesTable_Alarm count)

The cancel/receive callbacks confirm the first field's matching role and the prior UI trace confirms the final field's status role. The three middle fields remain opaque.

### Request argument provenance

Native UI callsites also show:
- UserBuyItem command 8 serializes two 32-bit values sourced from the caller's object offsets +0x18 and +0x20, in that order.
- UserSellItem command 10 serializes three 32-bit values sourced from the caller's object offsets +0x2a0, +0x29c, and +0x298, in that order.
- UserPointReceive command 20 serializes two 32-bit values prepared by its UI selection path; their business meanings are not yet proven.
- UserSellCancel command 18 serializes one 32-bit value. Its success callback uses the corresponding one-field value to remove the matching sell-list row.

These are callsite provenance observations, not stable C# field names. Do not assign item number, listing ID, price, quantity, or currency semantics until a further native consumer or server contract confirms them.

### Verification

- USER_SELL_CANCEL_ACK callback and POINT_RECEIVE_ACK callback inspected through their sell-list vector matching/removal paths.
- USER_BUY_ACK callback inspected through its follow-up DetailInfo request.
- UserBuyItem and UserSellItem request callsites inspected for argument source offsets and serialization order.
- No server-side schema or field meaning was invented; no production server code or SQL was changed.


## 22. First R188607-only server adapter increment: exact request framing, fail-closed

The native request contract is now represented in a dedicated server adapter. This is deliberately a protocol-parsing increment, not a claim that Stock Exchange transactions are implemented.

### Files changed

- Added AgentServer/AgentServer.Packet/StockExchangeR188607Handle.cs.
- Added a raw-wire dispatch in AgentServer/AgentServer.Network.Connection/ClientConnection.cs.
- Added the new source file to AgentServer/AgentServer.csproj.
- Added tools/tests/r188607_stock_exchange_protocol_acceptance.js.

### Routing and profile isolation

- ClientConnection intercepts raw outer wire opcode 2168 only when the connection's immutable ProtocolProfile is R188607 and the account is logged in.
- The interception occurs before the shared logical Opcodes switch.
- The adapter independently checks ProfileId == R188607 and verifies the packet's raw outer opcode is 2168.
- Raw 2168 was intentionally not inserted into R188607OpcodeTable.cs or any shared logical opcode enum. This preserves the dedicated raw-protocol boundary and prevents accidental cross-profile dispatch.
- R187237 and all other profiles retain their existing routing.

### Request parser contract

The adapter validates the native-confirmed request command and exact body length:
- command 3 Search: minimum 14-byte fixed body, two 32-bit reserved values, 16-bit string byte length, exact remaining byte count, and the native writer's maximum length bound.
- command 4 ListInfo: 12-byte body.
- command 6 DetailInfo: 8-byte body.
- command 8 UserBuyItem: 12-byte body.
- command 10 UserSellItem: 16-byte body.
- command 12 UserSellCount: 4-byte body.
- command 14 UserSellList: 4-byte body.
- command 16 UserFinishList: 4-byte body.
- command 18 UserSellCancel: 8-byte body.
- command 20 UserPointReceive: 12-byte body.

Opaque request integers are logged as unsigned 32-bit values; the adapter does not assign unproven item/listing/price semantics. Search bytes are not decoded because the client string encoding is not yet proven.

### Deliberate fail-closed behavior

The adapter currently logs valid request shapes as withheld with reason no_stock_exchange_service. It does not:
- call legacy ExchangeHandle or legacy usp_exchangeSystem procedures;
- mutate inventory, storage, currency, listings, or delivery state;
- emit a generic/empty ACK or a fabricated success/error ACK;
- assume a database schema or map unknown request commands to another handler.

Malformed known requests and unknown selectors are consumed and logged by the R188607 adapter so they cannot fall through to the legacy logical switch or generic empty-ACK path. This is intentionally nonfunctional from the player's perspective until the service and persistence contract are completed.

### Static verification

A GitHub read-back of the handler, ClientConnection route, project include, opcode table, and acceptance script was used to run 19 source-level assertions in the current branch context:
- profile and outer-opcode guards;
- all ten native request command selectors;
- all nine fixed request-body lengths;
- Search's 16-bit length prefix and exact body accounting;
- raw 2168 interception before the logical switch;
- explicit project compile include;
- absence of a shared 2168 opcode mapping;
- absence of legacy Exchange calls and fabricated ACK sends.

All 19 source-level assertions passed. The committed JavaScript acceptance script is also present, but it was not executed by Node in this environment. No C# build, database integration test, packet replay, or live-client test was performed.

### Next implementation gate

Before enabling transactions or returning ACKs, continue native tracing of the opaque fields and numeric result-code mapping, then design an R188607-owned persistence/service layer from R188607 client evidence. The 2021 database must not be used as a substitute. Only after those rules are known should this adapter dispatch to a transaction service and emit profile-owned raw 2168 ACKs.


## 23. ACK status handling and sell-request argument provenance cross-check

A further pass over the native Stock Exchange ACK dispatcher and request serializer callsites narrows the response contract without inventing a server result enum.

### ACK status behavior

- The outer Stock Exchange ACK dispatcher reads the first 32-bit value for each response selector as its status/result field.
- For the simple NOTIFY branch, status zero selects the success callback; any nonzero value selects the generic client error callback.
- For structured response branches, the dispatcher routes to the response parser. Those parsers likewise inspect the leading status value before reading the success-only body.
- The observed failure path uses the client's generic error callback/message route. This native path does not establish a table of distinct numeric error values or a stable mapping from server values to localized error keys.
- Therefore the server contract should initially model only the proven wire behavior: a 32-bit status field, zero as the success branch, nonzero as the failure branch. Do not invent named result constants or return values until another client path proves them.

### Sell request field order

The command-10 serializer at 0x140758a40 writes:
1. command selector 10;
2. the first 32-bit argument;
3. the second 32-bit argument;
4. the third 32-bit argument.

Its UI callsite at 0x1401abf40 loads those arguments from the caller object and passes them in this order:
- argument 0 = 32-bit value at object offset +0x2A0;
- argument 1 = 32-bit value at object offset +0x29C;
- argument 2 = 32-bit value at object offset +0x298.

This confirms the order already recorded in Section 21. It does not establish which value is item identity, quantity, price, or another field. The server adapter must continue treating these values as opaque until their producers/consumers are traced.

### Implementation consequence

- A future R188607 ACK serializer can represent the leading status as a 32-bit field and must include the success body only on the success path required by that ACK selector.
- Nonzero status values can use the native failure branch, but the server must not claim specific meanings for individual nonzero values without further evidence.
- The command-10 request must preserve the exact three-value order above. No SQL column mapping is authorized by this trace.

### Verification

- Native dispatcher at 0x1407bb5b0 inspected across its command-selection and status branches.
- Command-10 serializer at 0x140758a40 inspected; its three 32-bit writes and selector value 10 were verified.
- Command-10 caller at 0x1401abf40 inspected; object offsets and argument order were verified.
- No result-code enum, item/quantity/price meaning, database schema, or transaction policy was inferred.
- No production server code or SQL was changed; no C# build, database test, packet replay, or live-client test was performed.


## 24. Command-10 selected-item producer path: inventory row provenance

The selected-item path feeding the Sell UI was traced one step earlier than the command-10 serializer callsite.

### Native selection behavior

- The selection routine at 0x1401aa7f0 receives a row index and bounds-checks it against a vector whose element stride is 0x18 bytes.
- It derives the selected row address as vector base + index * 0x18.
- The 32-bit value at selected-row offset +0x08 is passed to the item-description lookup path, which is then used to populate the Sell UI's ItemName control. This establishes that this selected-row field is used as the item lookup key in the client.
- The routine copies the selected row's first 32-bit value (offset +0x00) into the UI object's field at +0x29C.
- It copies the selected row's 64-bit value at offset +0x10 into the UI object's field at +0x2A0.
- The later command-10 callsite sends object +0x2A0 (low 32 bits), object +0x29C, and object +0x298 as arguments 0, 1, and 2 respectively (see Section 23).

### What this establishes and what it does not

- The Sell UI selection is backed by a 24-byte client-side row structure.
- The selected row's +0x08 field is used as the item-description lookup key.
- The row's +0x00 and +0x10 fields are copied into the object later used to prepare the sell request.
- The third command-10 argument comes from object +0x298; its producer was not identified in this trace.
- This does not yet prove the server meaning of any of the three command-10 arguments, nor whether the 24-byte selection row is identical to the separate 24-byte USER_SELL_LIST_ACK record described in Sections 20–21. Do not merge those two layouts based on equal stride alone.

### Verification

- Selection routine 0x1401aa7f0 inspected from row-index validation through item-description lookup and field copies.
- Command-10 callsite 0x1401abf40 and serializer 0x140758a40 cross-checked.
- No item/price/quantity/listing-ID labels or database mappings were inferred.
- No production server code or SQL was changed; no C# build, database test, packet replay, or live-client test was performed.


## 25. Search string writer and R188607 research-repository database inventory

### Search string serialization helper

- The command-3 serializer calls the native string writer at 0x1406bc430.
- That helper obtains the source std::string byte length, rejects lengths greater than or equal to 0xFF37, writes the length as a 16-bit value, and copies exactly that many bytes from the std::string data pointer into the request buffer.
- The helper does not perform a visible character-set conversion in this path; it copies the std::string bytes as-is.
- This confirms the wire representation is a 16-bit byte count followed by raw string bytes. It does not identify the encoding used when the UI search text becomes that std::string, so the server must not assume UTF-8, ANSI, or UTF-16 without tracing the producer.

### Research repository inventory

- The full recursive tree of Vaelith7K/TalesRunner-R188607-Server-Research was checked.
- It contains no files with a .sql extension.
- The Stock Exchange-specific resource in that repository remains the client item-name catalog at script/eventchannelrenewal/exchange/essenstockexchangeiteminfo.txt; it is not a marketplace transaction schema.
- Consequently, the research repository currently provides client resource evidence but no R188607-owned database DDL or stored-procedure contract. No 2021 SQL has been substituted for this missing evidence.

### Implementation consequence

- Keep Search parsing byte-oriented until the UI string producer proves the encoding.
- The R188607 marketplace database must be designed as a new schema from client-proven behavior and explicit server-side invariants; do not import 2021 table/procedure names or semantics.
- Before database-backed operations are enabled, finish tracing the sell-price input producer, buy/sell result callback arguments, and remaining listing-row fields.

### Verification

- Native helper 0x1406bc430 inspected; 16-bit length write, byte-count bound, and raw byte-copy call verified.
- R188607 Research repository recursive tree checked; no SQL files were present in the returned complete tree (truncated=false).
- No production server code or SQL was changed; no C# build, database test, packet replay, or live-client test was performed.


## 26. Server receive-buffer audit for raw 2168 frame offsets

The current raw interception was cross-checked against the actual AgentServer PacketReader implementation to ensure the handler's offset-zero parsing is consistent with the receive pipeline.

### Confirmed receive-buffer behavior

- ClientConnection constructs PacketReader directly over the decrypted frame byte array.
- PacketReader.Buffer returns its complete backing byte array (m_Data), not a slice beginning at the current read cursor.
- HandleReceived reads the outer 16-bit opcode, advancing PacketReader's cursor, but the byte array returned by Buffer still begins at offset zero.
- The receive pipeline obtains the final byte of that same buffer as the sequence value before raw dispatch.
- Therefore the raw Stock Exchange adapter correctly reads the outer opcode at offset 0 and treats the final byte as the sequence trailer; its current body accounting (packet.Length - 3) excludes the two-byte outer opcode and one-byte sequence trailer.

### Verification

- AgentServer/AgentServer.Network.Connection/ClientConnection.cs inspected around decrypt, outer opcode read, sequence validation, and raw 2168 interception.
- AgentServer/LocalCommons.Network/PacketReader.cs inspected; Buffer property and constructor/decrypt behavior verified.
- No code change was required by this audit.
- No C# build, packet replay, or live-client test was performed.


## 27. Separate Auction commission resource is not Stock Exchange fee evidence

A resource-name cross-check found a client file named `script/essenauctioncommission.txt` in the R188607 Research repository. It was inspected to avoid accidentally treating any commission table as the Stock Exchange fee source.

- The file header identifies `fdKind, fdNoTicket, fdBasicTicket, fdPremiumTicket, fdGiftSender, fdGiftMemo`.
- Its rows describe Auction registration, bidding outcomes, and Auction gift/commission messages. The commission columns vary by ticket tier and operation.
- Its GUI/resource context is the Auction feature, not the Stock Exchange marketplace protocol (outer raw opcode 2168).
- Therefore none of its percentage values may be used as `StockExchangeFee`, marketplace listing commission, sell payout, or Stock Exchange DB policy.
- The native Stock Exchange lookup key `StockExchangeFee` remains unresolved as to its numeric source. The separate Auction resource is explicitly excluded from the evidence set.

### Verification

- Research repository file `script/essenauctioncommission.txt` fetched and its header and operation rows inspected.
- No values from this file were copied into Stock Exchange logic or configuration.
- No production server code or SQL was changed; no C# build, database test, packet replay, or live-client test was performed.


## 28. USER_SELL_LIST_ACK record parser offset confirmation

The native parser at 0x1407bbd60 was re-read directly from the executable to confirm the exact record offsets, independently of the earlier size-level summary.

### Parser contract

After the leading 32-bit status field:
- On nonzero status, the parser follows the generic error callback and does not parse the success record array.
- On zero status, it reads a 32-bit record count.
- For each record it reads, in order:
  - offset +0: 32-bit value;
  - offset +4: 32-bit value;
  - offset +8: 64-bit value;
  - offset +16: 32-bit value;
  - offset +20: 32-bit value.
- The parser advances its destination vector by exactly 24 bytes per record.
- The parsed vector is delivered to the Stock Exchange UI callback through the client callback interface.

### Interpretation boundary

This proves the wire record layout and field widths, but not the business labels of the five fields. In particular, do not yet label the first field as a listing ID, the 64-bit field as a price, or the last field as a state enum. Existing client consumers prove the first field is used as a row matching key and the last field is compared with value 3 for one alarm-count path; they do not prove canonical server-side names or all possible values.

### Verification

- Native parser 0x1407bbd60 inspected from status read through count loop and callback delivery.
- Record read widths and 24-byte destination stride verified from native instructions.
- No schema, enum, or transaction semantics inferred; no server code or SQL changed.
- No C# build, database test, packet replay, or live-client test was performed.



## 29. USER_SELL_ITEM request arguments and the third UI field

The command-10 serializer at 0x140758a40 and its only discovered GUI callsite at 0x1401abf40 were traced together, including the object initialization and row-selection routine.

### Confirmed wire order

The serializer writes four consecutive 32-bit values:
- command = 10;
- argument 1 = caller's EDX value;
- argument 2 = caller's R8D value;
- argument 3 = caller's R9D value.

At the GUI callsite:
- argument 1 is copied from UI object offset +0x2A0 (low 32 bits);
- argument 2 is copied from UI object offset +0x29C;
- argument 3 is copied from UI object offset +0x298.

### What populates those UI fields

- The UI object constructor at 0x1401a9320 initializes +0x298 and +0x2A0 to zero.
- The row-selection routine at 0x1401aa7f0 writes the selected row's first 32-bit value to +0x29C and the selected row's 64-bit value at row offset +0x10 to +0x2A0.
- In the inspected code for this object class, no direct write to +0x298 was found after its constructor initialization. The command-10 callsite therefore reads the field that the observed initialization leaves at zero.
- This is a statement about the inspected native code path, not a proven global invariant: an indirect write through an untraced UI binding or another runtime path has not been ruled out.

### Interpretation boundary

The third command-10 argument must not be named price, quantity, fee, or item type based on current evidence. The current trace only establishes that it is read from +0x298, initialized to zero, and not directly populated by the selected-row routine. The first and second arguments also remain opaque protocol values; the +0x2A0 source is a 64-bit selected-row field whose low 32 bits are serialized.

### Related command-8 observation

The only discovered GUI callsite for command 8 (UserBuyItem) is 0x1401b1430. It passes two 32-bit values sourced from a separate UI object at offsets +0x18 and +0x20. The serializer at 0x140758870 writes command 8 followed by those two values. Their business meanings are not established by this callsite and remain opaque.

### Verification

- Native constructor 0x1401a9320, row-selection routine 0x1401aa7f0, command-10 callsite 0x1401abf40, and serializer 0x140758a40 inspected.
- Command-10 argument order verified from register spills and serializer stores.
- Command-8 callsite 0x1401b1430 and serializer 0x140758870 inspected for argument provenance.
- No SQL or production service behavior was inferred from these opaque fields. No C# build, DB test, packet replay, or live-client test was performed.



## 30. POINT_RECEIVE_ACK selector 21 parser correction

A fresh instruction-by-instruction pass over the native ACK dispatcher at 0x1407bb5b0 corrected the earlier summary of selector 21.

### Confirmed selector-21 read sequence

The dispatcher reads the 32-bit selector first. For selector 21:
- It reads a 32-bit status value.
- If status is nonzero, it invokes the generic error callback and returns from this branch without reading success fields.
- If status is zero, it reads three additional consecutive 32-bit values from the packet.
- It invokes the UI callback through vtable slot +0x32A8, passing those three values in order as the callback's three 32-bit arguments.

Therefore the success payload for POINT_RECEIVE_ACK is **three u32 values after the status**, not two. The prior summary in the ACK-layout overview that described only two success u32 values was incomplete and is superseded by this section.

### What remains unknown

The three values' business meanings are not established by the dispatcher alone. Prior UI observations that UserPointReceiveOK accepts two values must be rechecked against the actual callback implementation and its call chain; they must not be used to truncate or reinterpret the wire payload. The third value may be consumed by a wrapper or callback layer not yet traced.

### Verification

- Native dispatcher 0x1407bb5b0 branch for selector 21 inspected from status read through success callback.
- Confirmed one status read, three success-field reads, and callback vtable slot +0x32A8.
- This corrects the earlier two-field success-payload statement; no server implementation or SQL was changed.
- No C# build, DB test, packet replay, or live-client test was performed.


## 31. POINT_RECEIVE_ACK callback ABI and request/response asymmetry

The selector-21 branch was checked again at the machine-instruction level to record the exact callback argument order, not just the number of fields.

### Exact callback argument order

In dispatcher 0x1407bb5b0, the selector-21 success branch begins at 0x1407bb8f4:
1. The first post-status u32 is read into the local at RBP-0x28.
2. The second post-status u32 is read into the local at RBP-0x2C.
3. The third post-status u32 is read into the local at RBP-0x30.
4. Immediately before the virtual call, the dispatcher loads:
   - EDX from RBP-0x28 (first wire value);
   - R8D from RBP-0x2C (second wire value);
   - R9D from RBP-0x30 (third wire value).
5. It calls the callback object's vtable entry at byte offset +0x32A8.

Thus the callback receives the three success values in the same order in which they occur on the wire. The callback target is selected dynamically through the interface object at dispatcher_this + 0x6618; the concrete implementation has not yet been resolved.

### Request/response asymmetry

The outgoing UserPointReceive request (command 20) is serialized with two u32 arguments after the command. The incoming POINT_RECEIVE_ACK (selector 21) has one status u32 and, on success, three u32 callback values. These are separate directions and separate layouts. The two request arguments must not be reused as a template for the three-field ACK.

### Remaining trace boundary

The native dispatcher proves the callback ABI but does not identify the semantic names of the three values or the concrete virtual implementation. The earlier observation that a UI method named/identified as UserPointReceiveOK consumes two values is not sufficient to override the wire parser: it may refer to a different UI layer or a downstream method after a wrapper. Its exact call chain remains an open research item.

### Verification

- Re-read dispatcher instructions 0x1407bb8f4 through 0x1407bb93f.
- Confirmed local read order, Windows x64 callback register order (EDX/R8D/R9D), and virtual slot byte offset +0x32A8.
- Confirmed outgoing command-20 serializer at 0x140758c70 writes command 20 followed by two u32 arguments.
- No field semantics, SQL schema, or transaction behavior inferred. No code or DB changed; no C# build, DB test, packet replay, or live-client test was performed.



## 31. Native ACK jump-table audit and selector 15/17 correction

The dispatcher jump table at 0x1407bb964 was decoded from the executable's raw bytes and correlated with each target block. This resolves an ordering error in the earlier ACK selector summary.

### Confirmed valid selector-to-parser mapping

The dispatcher reads a 32-bit selector, subtracts 2, bounds-checks the result against 0x13, and indexes a 20-entry relative jump table. The valid entries observed are:

| Selector | Native dispatch target | Confirmed parser/callback path |
|---:|---:|---|
| 2 | 0x1407bb60c | NOTIFY; status only |
| 5 | 0x1407bb64c | LIST_ACK parser at 0x1407bb9c0 |
| 7 | 0x1407bb65c | CONTENT_ACK; status plus four u32 values |
| 9 | 0x1407bb6fa | USER_BUY_ACK; status plus two u32 values |
| 11 | 0x1407bb76f | USER_SELL_ACK; status plus two u32 values |
| 13 | 0x1407bb7e4 | USER_SELL_COUNT_ACK; status plus one u32 value |
| 15 | 0x1407bb853 | USER_SELL_LIST_ACK parser at 0x1407bbd60; 24-byte records |
| 17 | 0x1407bb843 | USER_FINISH_LIST_ACK parser at 0x1407bbb80; 20-byte records |
| 19 | 0x1407bb863 | USER_SELL_CANCEL_ACK; status plus one u32 value |
| 21 | 0x1407bb8c2 | POINT_RECEIVE_ACK; status plus three u32 values |

All other table entries in the 2..21 range dispatch to the default/ignore path. This section supersedes the earlier selector 15/17 assignment: **15 is SELL_LIST_ACK (24-byte rows), and 17 is FINISH_LIST_ACK (20-byte rows).** The parser function bodies themselves remain unchanged; the correction is the selector-to-parser association.

### Selector 21 and selector 19 are distinct

The raw table confirms selector 19 targets 0x1407bb863, a one-value success callback path, while selector 21 targets 0x1407bb8c2, a three-value success callback path. The two cases are not aliases. Selector 21 reads three success u32 values and calls vtable slot +0x32A8; selector 19 reads one success u32 and calls slot +0x32A0.

### Verification

- Raw 80-byte jump-table range at file offset corresponding to VA 0x1407bb964 decoded as 20 signed 32-bit relative entries.
- Each non-default target was correlated with the dispatcher assembly and the relevant helper parser.
- SELL_LIST_ACK target 0x1407bbd60 and FINISH_LIST_ACK target 0x1407bbb80 confirmed from their respective 24-byte and 20-byte record loops.
- No production handler or SQL was changed. No C# build, DB test, packet replay, or live-client test was performed.


## 32. USER_POINT_RECEIVE request fields and USER_SELL_CANCEL wrapper payload

Further native caller tracing resolved the two command-20 request field sources and clarified which command-18 wrapper arguments actually enter its packet buffer.

### USER_POINT_RECEIVE command 20

The GUI callsite at 0x1401ae7f2 calls the serializer at 0x140758c70 with two u32 values:
- First serialized argument: value obtained by looking up the UI field named `piece`.
- Second serialized argument: value obtained by looking up the UI field named `index`.

The field names are literal strings referenced by the caller. The callsite resolves each field through the same UI value-access path, converts the result to an integer, then passes the two integers in `piece`, `index` order. The request wire layout remains command u32 followed by those two u32 values.

This identifies the request field names, but does not yet prove the server-side meaning or the relationship between these two request values and the three success values returned by POINT_RECEIVE_ACK selector 21.

### USER_SELL_CANCEL command 18

The wrapper at 0x1401bd2b0 accepts three caller arguments, but the inspected packet-building path serializes only:
- command = 18;
- one u32 value from the first argument (EDX).

The second u32 argument and third boolean argument are stored in local UI state fields (+0x98 and +0x94 on the wrapper's state object); they are not written into the command-18 packet body in this path. Two caller paths were found, including 0x1401ae616 and 0x1401aeba3, which supply different local-state values while using the same one-u32 wire request.

This supersedes any interpretation that the command-18 wire body contains all three wrapper arguments. The exact business name of the serialized u32 remains unproven; it is only safe to describe it as the single cancel-request key/value pending further row-consumer tracing.

### Verification

- Command-20 GUI caller at 0x1401ae620..0x1401ae7f7 inspected; string references at 0x141cd22cc and 0x141cd0cac resolve to `piece` and `index`.
- Command-20 serializer at 0x140758c70 cross-checked against caller argument order.
- Command-18 wrapper at 0x1401bd2b0 inspected from argument capture through command and payload writes; only EDX is copied into the packet body.
- Command-18 callsites at 0x1401ae616 and 0x1401aeba3 inspected.
- No server-side semantics or SQL schema were inferred from these UI values. No C# build, DB test, packet replay, or live-client test was performed.



## 33. Existing R188607 raw request adapter cross-check against native request writers

The current server adapter's fixed-body sizes and field extraction were audited against the native request writers after the command-18 and command-20 caller traces.

### Fixed request sizes

The native command prefix and argument writers agree with the current adapter's expected body sizes:

| Request command | Native body layout | Body bytes | Current adapter |
|---:|---|---:|---|
| 4 ListInfo | command u32 + 2 × u32 | 12 | 12 |
| 6 DetailInfo | command u32 + 1 × u32 | 8 | 8 |
| 8 UserBuyItem | command u32 + 2 × u32 | 12 | 12 |
| 10 UserSellItem | command u32 + 3 × u32 | 16 | 16 |
| 12 UserSellCount | command u32 | 4 | 4 |
| 14 UserSellList | command u32 | 4 | 4 |
| 16 UserFinishList | command u32 | 4 | 4 |
| 18 UserSellCancel | command u32 + 1 × u32 | 8 | 8 |
| 20 UserPointReceive | command u32 + 2 × u32 | 12 | 12 |

Search command 3 remains variable length: command u32, two reserved u32 values, a u16 byte length, then exactly that many raw string bytes. The adapter's 14-byte fixed prefix and exact total-length check match this layout.

### Field extraction audit

- Command 18 extracts only the single serialized u32 request value. The other two values accepted by the native UI wrapper are local state and are not part of the wire body.
- Command 20 extracts two u32 values in the native `piece`, `index` order.
- Command 10 continues to parse three u32 values without assigning unsupported business names.
- Command 8 continues to parse two u32 values without assigning unsupported business names.

### Result

No server code change was required. The current R188607 adapter's fixed request lengths and extraction offsets match the native evidence for all nine fixed-size commands, and its Search framing matches the native variable-length writer. This is a source-level contract audit only; it does not establish transaction rules or authorize database mutation.

### Verification

- Current `StockExchangeR188607Handle.cs` and its static acceptance script fetched from the target branch and inspected.
- Fixed body lengths and byte offsets compared with native request serializers and GUI wrapper callsites.
- No code was changed in this audit. No C# build, DB integration test, packet replay, or live-client test was performed.



## 34. POINT_RECEIVE_ACK callback ABI and interface-resolution boundary

A focused re-read of the native dispatcher block for selector 21 confirms the exact register-level callback ABI. This narrows the remaining work from packet layout to resolving the concrete callback implementation and its downstream UI consumers.

### Three success values and call order

At selector-21 dispatch target 0x1407bb8c2:

1. The dispatcher reads the status u32. A nonzero status follows the generic error callback path.
2. On success, it reads three consecutive u32 values into locals at RBP-0x30, RBP-0x2c, and RBP-0x28.
3. Immediately before the virtual call, it loads:
   - EDX from RBP-0x30 (first success value);
   - R8D from RBP-0x2c (second success value);
   - R9D from RBP-0x28 (third success value).
4. RCX is the interface object loaded from dispatcher_this + 0x6618. The dispatcher calls that object's vtable entry at byte offset +0x32A8.

This is a direct three-u32 callback, in wire order. It is not a two-field callback at the packet-dispatch boundary.

### Setter/interface investigation

The field at dispatcher_this + 0x6618 is populated through a small setter at 0x1406c3ad0, whose only instruction is a pointer store to [RCX+0x6618]. The executable contains that function address in a function-pointer table, but no direct call instruction to the setter was found in the full disassembly. Numerous forwarding thunks in the 0x1406e9a60–0x1406ebxxx region dereference the same +0x6618 field and dispatch through other vtable offsets; those thunks establish that this is a shared interface/delegate object, but do not identify the concrete Stock Exchange callback class.

The callback implementation is therefore still unresolved. Do not name the three values or map them to the request's `piece` and `index` fields until the concrete implementation or its consumers are found.

### Reconciliation with earlier UI observations

The earlier observation of a UI-level UserPointReceiveOK method receiving two values is not the dispatcher contract. It may be a downstream wrapper or a different UI callback. The native receive boundary is unambiguous: selector 21 supplies three success u32 values to virtual slot +0x32A8. Any two-value UI observation must be traced through the interface implementation before being treated as equivalent.

### Verification and limits

- Re-read dispatcher instructions 0x1407bb8c2–0x1407bb93f in the supplied R188607 executable.
- Confirmed the three sequential u32 reads, their local offsets, and the EDX/R8D/R9D call argument order.
- Confirmed the callback receiver is loaded from [dispatcher_this+0x6618] and the virtual slot is +0x32A8.
- Inspected the sole setter body at 0x1406c3ad0 and searched the full disassembly for direct call/jump references to it; none were present.
- Inspected forwarding thunks that dereference +0x6618; they did not resolve the concrete callback class.
- No request/response field semantics, DB schema, or transaction behavior inferred. No code or DB changed. No C# build, DB integration test, packet replay, or live-client test was performed.



## 35. SELL_LIST_ACK and FINISH_LIST_ACK callback interface signatures

A focused comparison of the two native record parsers now establishes not only their record strides, but also the distinct virtual callback slots used to deliver their completed arrays to the Stock Exchange interface.

### FINISH_LIST_ACK (selector 17)

Parser: 0x1407bbb80.

On success, the parser reads a u32 record count, then repeats this 20-byte record layout:

| Record offset | Wire type | Parser destination |
|---:|---|---|
| +0 | u32 | local -0x38 |
| +4 | u32 | local -0x34 |
| +8 | u32 | local -0x30 |
| +12 | u32 | local -0x2c |
| +16 | u32 | local -0x28 |

After constructing the array, it calls the interface object's vtable slot at byte offset +0x3290, passing the array/container pointer. The parser does not expose semantic field names.

### SELL_LIST_ACK (selector 15)

Parser: 0x1407bbd60.

On success, the parser reads a u32 record count, then repeats this 24-byte record layout:

| Record offset | Wire type | Parser destination |
|---:|---|---|
| +0 | u32 | local -0x38 |
| +4 | u32 | local -0x34 |
| +8 | u64 | local -0x30 |
| +16 | u32 | local -0x28 |
| +20 | u32 | local -0x24 |

After constructing the array, it calls the interface object's vtable slot at byte offset +0x3298, passing the array/container pointer. The u64 at +8 is read as one 64-bit field; it must not be split into two independently named values without consumer evidence.

### Callback boundary and unresolved semantics

The native callback contracts are now distinct:

- FINISH_LIST_ACK: array of 20-byte records -> interface vtable slot +0x3290.
- SELL_LIST_ACK: array of 24-byte records -> interface vtable slot +0x3298.
- POINT_RECEIVE_ACK: three success u32 values -> interface vtable slot +0x32A8.

All three use the interface object stored at dispatcher_this + 0x6618. The concrete vtable implementation and semantic field names remain unresolved. In particular, the record keys/IDs, timestamps, prices, item identifiers, and status meanings must not be inferred from offsets alone.

### Verification

- Re-read parser bodies at 0x1407bbb80 and 0x1407bbd60.
- Confirmed the five-u32 20-byte loop and callback slot +0x3290 for selector 17.
- Confirmed the 4+4+8+4+4 24-byte loop and callback slot +0x3298 for selector 15.
- Confirmed both callbacks receive the constructed container after the parser loop.
- No server code or DB changed. No C# build, DB integration test, packet replay, or live-client test was performed.


## 36. Downstream Stock Exchange UI callback audit

A follow-up pass used the named R188607 UI event strings as xref anchors. This identifies the UI-facing callback methods and their argument/container shapes. These are downstream UI callbacks; they do not replace the native ACK parser contract in Sections 30–35.

### Scalar and list callbacks

| UI event string | Native xref / wrapper | UI-facing input proven |
|---|---:|---|
| `OnRecvStockExchangeSystem_List (%d)(%d)(%d)` | `0x1401bd870` | Two u32 values plus a container pointer; the method derives the record count from a 16-byte record array. |
| `OnRecvStockExchangeSystem_ContentInfo (%d)(%d)(%d)(%d)` | `0x1401bdd20` | Pointer to four consecutive u32 values; the method reads offsets +0, +4, +8, +12. |
| `OnRecvStockExchangeSystem_UserBuyOK (%d)(%d)` | wrapper `0x14163c3a0` -> UI method `0x1401bdef0` | Two u32 values. |
| `OnRecvStockExchangeSystem_UserSellOK (%d)(%d)` | wrapper `0x14163c3d0` -> UI method `0x1401be4f0` | Two u32 values. |
| `OnRecvStockExchangeSystem_UserSellCount (%d)` | `0x14163c400` | One u32 value; stored in the UI object's field at +0x88. |
| `OnRecvStockExchangeSystem_UserSellList (%d)` | `0x14163c600` | Container pointer; count is derived using a 24-byte row stride. |
| `OnRecvStockExchangeSystem_UserFinishList (%d)` | `0x14163c4c0` | Container pointer; count is derived using a 20-byte row stride. |

The list callback evidence is consistent with, but independently downstream from, the ACK parser record widths already established: List 16 bytes, SellList 24 bytes, and FinishList 20 bytes. It does not establish semantic names for individual record fields.

### Cancel and point-receive UI callbacks

- `OnRecvStockExchangeSystem_UserSellCancelOK (%d)` is referenced by UI method `0x1401be840`; wrapper `0x14163c710` forwards one u32 to it. The UI method searches its 24-byte-row collection by the row's first u32 and removes the matching row.
- `OnRecvStockExchangeSystem_UserPointReceiveOK (%d)(%d)` is referenced by UI method `0x1401bec90`; wrapper `0x14163c730` forwards two u32 values to it. The UI method also searches a 24-byte-row collection using the first u32 and removes the matching row. The second u32 is passed to the event logger; no additional business meaning is assigned here.
- These UI callbacks are registered in a separate native callback/function table. Their existence proves the UI-facing signatures, but does not by itself prove which concrete implementation occupies the Stock Exchange protocol interface's virtual slots.

### Reconciliation with POINT_RECEIVE_ACK selector 21

The native packet dispatcher still reads status plus three success u32 values and invokes interface vtable slot +0x32A8 with all three values in wire order. The UI event method named `OnRecvStockExchangeSystem_UserPointReceiveOK` accepts two u32 values. The intermediate bridge that converts the three-value interface callback into the two-value UI event remains unresolved.

Do not truncate selector 21 to two values, infer that the third is unused, or map the request's `piece`/`index` fields onto ACK values without finding that bridge. This section narrows the open item to the concrete callback implementation/adapter between vtable slot +0x32A8 and the two-argument UI event.

### Verification and limits

- Located each exact `OnRecvStockExchangeSystem_...` string in the R188607 executable and resolved its code xref.
- Inspected the UI methods/wrappers at `0x1401bd870`, `0x1401bdd20`, `0x1401bdef0`, `0x1401be4f0`, `0x14163c400`, `0x14163c4c0`, `0x14163c600`, `0x1401be840`, and `0x1401bec90`.
- Confirmed the cancel and point-receive UI row-removal key is the first u32 of the 24-byte row.
- No business meaning was assigned to opaque values. No server code, SQL, or database schema was changed. No C# build, DB integration test, packet replay, or live-client test was performed.


## 37. Concrete Stock Exchange callback vtable resolved

The callback interface investigation is now resolved for the four high-offset callbacks. A large native function-pointer table in the R188607 executable begins at file offset `0x1f51308` (VA `0x141f51f08`). Its entries at the exact byte offsets used by the ACK dispatcher match the Stock Exchange UI callback wrappers:

| ACK virtual slot | Table target | Resolved callback |
|---:|---:|---|
| +0x3290 | `0x14163c4c0` | `OnRecvStockExchangeSystem_UserFinishList`; 20-byte rows |
| +0x3298 | `0x14163c600` | `OnRecvStockExchangeSystem_UserSellList`; 24-byte rows |
| +0x32A0 | `0x14163c710` | `OnRecvStockExchangeSystem_UserSellCancelOK`; one u32 |
| +0x32A8 | `0x14163c730` | `OnRecvStockExchangeSystem_UserPointReceiveOK`; forwards two u32 values |

The table-slot matches independently validate the selector-to-callback associations recorded in Sections 31 and 35: selector 17 uses +0x3290 (FinishList), selector 15 uses +0x3298 (SellList), selector 19 uses +0x32A0 (SellCancel), and selector 21 uses +0x32A8 (PointReceive).

### POINT_RECEIVE_ACK three-to-two argument bridge

The concrete method at table slot +0x32A8 is `0x14163c730`. Its native instructions:
1. Preserve the incoming EDX and R8D values.
2. Call the current Stock Exchange UI-object accessor at `0x1401bcca0`.
3. Restore those two values into EDX and R8D.
4. Tail-call UI method `0x1401bec90`.
5. It does not read, save, forward, or otherwise use the incoming R9D value.

This resolves the apparent mismatch: the packet dispatcher correctly reads three success u32 values and calls +0x32A8 with all three, while the concrete callback implementation intentionally forwards only the first two to the two-argument `OnRecvStockExchangeSystem_UserPointReceiveOK` UI method. The third ACK value is ignored by this callback implementation. Do not remove it from the wire parser; it remains part of the native selector-21 ACK layout.

The downstream UI method `0x1401bec90` uses its first forwarded value to find/remove a row by the row's first u32. The second is included in the named event log; no further business meaning is established by this code path. The request fields `piece` and `index` are still not proven to be the same values as either ACK field.

### Verification

- Read the function-pointer table at file offset `0x1f51308` and confirmed exact targets at +0x3290, +0x3298, +0x32A0, and +0x32A8.
- Cross-checked each table target against its named UI event string and the corresponding function body.
- Re-read `0x14163c730`: it forwards EDX/R8D to `0x1401bec90` and does not use R9D.
- Reconciled the three-u32 selector-21 packet parser with the two-u32 UI event method without changing the packet layout.
- Corrected the SellList/FinishList wrapper address labels in Section 36; the parser/slot mapping in Sections 31 and 35 was already correct.
- No server code, SQL, or database schema was changed. No C# build, DB integration test, packet replay, or live-client test was performed.


## 38. Full native ACK selector-to-vtable callback map

With the concrete callback vtable table identified, the ACK dispatcher can now be cross-checked across the complete set of valid selectors. The vtable array begins at file offset `0x1f51308` (VA `0x141f51f08`). The slot targets below were read directly from that table and compared with the dispatcher branches and wrapper bodies.

| ACK selector | ACK type | Dispatcher vtable slot | Concrete table target | UI-facing callback |
|---:|---|---:|---:|---|
| 2 | NOTIFY | +0x3260 | `0x14163c320` | Notify wrapper; no payload args |
| 5 | LIST_ACK | +0x3268 | `0x14163c340` | `OnRecvStockExchangeSystem_List`; two u32 values plus 16-byte-row container |
| 7 | CONTENT_ACK | +0x3270 | `0x14163c380` | `OnRecvStockExchangeSystem_ContentInfo`; pointer to four u32 values |
| 9 | USER_BUY_ACK | +0x3278 | `0x14163c3a0` | `OnRecvStockExchangeSystem_UserBuyOK`; two u32 values |
| 11 | USER_SELL_ACK | +0x3280 | `0x14163c3d0` | `OnRecvStockExchangeSystem_UserSellOK`; two u32 values |
| 13 | USER_SELL_COUNT_ACK | +0x3288 | `0x14163c400` | `OnRecvStockExchangeSystem_UserSellCount`; one u32 value |
| 15 | USER_SELL_LIST_ACK | +0x3298 | `0x14163c600` | `OnRecvStockExchangeSystem_UserSellList`; 24-byte-row container |
| 17 | USER_FINISH_LIST_ACK | +0x3290 | `0x14163c4c0` | `OnRecvStockExchangeSystem_UserFinishList`; 20-byte-row container |
| 19 | USER_SELL_CANCEL_ACK | +0x32A0 | `0x14163c710` | `OnRecvStockExchangeSystem_UserSellCancelOK`; one u32 value |
| 21 | POINT_RECEIVE_ACK | +0x32A8 | `0x14163c730` | `OnRecvStockExchangeSystem_UserPointReceiveOK`; forwards two u32 values and ignores R9D |

The selector-to-slot mapping is consistent with the jump-table branches in Section 31. The table targets also match the named UI callback strings and the wrapper argument handling. This confirms the callback route for all ten valid selectors, including the previously unresolved selector-21 bridge.

### Important distinctions

- Selector 15 is SellList and uses +0x3298; selector 17 is FinishList and uses +0x3290. The two are not interchangeable.
- Selector 19 is Cancel and uses +0x32A0; selector 21 is PointReceive and uses +0x32A8. Their callback signatures and payloads differ.
- Selector 21 retains three u32 success values at the packet boundary. Only the concrete UI callback wrapper drops the third value before invoking the two-argument UI method.
- The table resolves callback routing and argument forwarding, not the business names of opaque scalar values or the server-side transaction rules.

### Verification

- Re-read dispatcher jump-table targets for selectors 2, 5, 7, 9, 11, 13, 15, 17, 19, and 21.
- Read the corresponding vtable entries at +0x3260 through +0x32A8 from the same table base.
- Inspected the wrapper methods at `0x14163c320`, `0x14163c340`, `0x14163c380`, `0x14163c3a0`, `0x14163c3d0`, `0x14163c400`, `0x14163c4c0`, `0x14163c600`, `0x14163c710`, and `0x14163c730`.
- Confirmed that all ten valid selector branches resolve to the matching concrete callback target; selector 21's third success value is not forwarded by its wrapper.
- No server code, SQL, or database schema was changed. No C# build, DB integration test, packet replay, or live-client test was performed.


## 39. USER_BUY_ACK and USER_SELL_ACK downstream argument use

After resolving the callback vtable, the two scalar success callbacks were followed into their UI methods.

### USER_BUY_ACK (selector 9, slot +0x3278)

- Concrete wrapper: `0x14163c3a0`; UI method: `0x1401bdef0`.
- The UI method receives two u32 values and logs both under `OnRecvStockExchangeSystem_UserBuyOK (%d)(%d)`.
- It then passes the first u32 unchanged to the native DetailInfo request serializer at `0x1401bce60` (command 6).
- The second u32 is not used by the observed follow-up DetailInfo request path; no business name is assigned to either value.
- This proves the first USER_BUY_ACK value is reused as the DetailInfo request argument. It does not by itself prove whether that value is a listing key, item number, or another identifier.

### USER_SELL_ACK (selector 11, slot +0x3280)

- Concrete wrapper: `0x14163c3d0`; UI method: `0x1401be4f0`.
- The UI method receives and logs two u32 values under `OnRecvStockExchangeSystem_UserSellOK (%d)(%d)`.
- The observed continuation clears the sell-success UI state and refreshes UI components; neither scalar is assigned a business meaning by this path.

### Interpretation boundary

These are client-side callback-consumer facts only. Do not use them to invent server-side listing IDs, item IDs, prices, or transaction result enums. The first buy-ACK value is only proven to be the value sent back in a subsequent DetailInfo request.

### Verification

- Inspected wrapper targets +0x3278 and +0x3280 in the resolved callback vtable.
- Inspected UI methods `0x1401bdef0` and `0x1401be4f0`.
- Cross-checked the first USER_BUY_ACK value against DetailInfo serializer `0x1401bce60`.
- No server code, SQL, or database schema was changed. No C# build, DB integration test, packet replay, or live-client test was performed.


## 40. USER_SELL_CANCEL caller field provenance

The command-18 wrapper's previously established one-u32 wire layout was cross-checked against the second GUI caller at `0x1401aeba3`.

- This caller resolves the UI field named `piece` and places its integer value in EDX, the wrapper's first argument.
- It separately resolves the UI field named `itemNum` and places that value in R8D, the wrapper's second argument.
- It passes a true boolean in R9B.
- The wrapper at `0x1401bd2b0` serializes only EDX after command 18. The `itemNum` value and boolean remain local UI state and are not written to the request packet.
- The other caller at `0x1401ae616` passes values from object offsets +0x438 and +0x43C with a false boolean; those two source fields remain unnamed.

The selector-19 ACK callback at vtable slot +0x32A0 receives one u32 and the UI method `0x1401be840` removes the 24-byte SellList row whose first u32 matches that value. This is consistent with the request's `piece` value being the cancel lookup key used by this GUI path, but the protocol field remains named `piece` in the evidence; do not rename it to listing ID without further proof.

### Verification

- Re-read GUI caller `0x1401aeb44` through `0x1401aeba3` and resolved the literal UI field strings `piece` and `itemNum`.
- Cross-checked caller register assignments against wrapper `0x1401bd2b0` and its single serialized u32.
- Cross-checked selector-19 callback slot +0x32A0 and row removal in `0x1401be840`.
- No business meaning beyond the literal UI field name and observed row-match behavior was inferred. No server code, SQL, or database schema was changed. No C# build, DB integration test, packet replay, or live-client test was performed.


## 41. USER_SELL_ITEM third argument full-image field audit

A full-disassembly cross-reference pass revisited the UI object's +0x298 field used as the third USER_SELL_ITEM argument.

- The constructor path at `0x1401a9320` clears ECX and stores that zero qword into `[rbx+0x298]` at `0x1401a93a0`; it also clears `[rbx+0x2a0]`.
- The sell-submit path at `0x1401abf40` reads:
  - ESI from `[rbx+0x298]`;
  - EBP from `[rbx+0x29c]`;
  - EBX from `[rbx+0x2a0]`.
- After the UI validation and state checks, it calls the command-10 serializer `0x140758a40` with:
  - arg0 = low u32 from +0x2A0;
  - arg1 = u32 from +0x29C;
  - arg2 = u32 from +0x298.
- In the full disassembly, the direct object-field reference to +0x298 in this UI class is the constructor initialization and this sell-submit read; no other direct write to that field was found.

Therefore, the traced GUI sell-submit path supplies zero as command-10 arg2 after normal construction, unless an indirect/runtime binding path changes the field. Keep the wire field in the parser, but do not name it or assume every possible client path must always send zero until indirect writes and alternate UI paths are ruled out.

### Verification

- Searched the full R188607 disassembly for direct references to `[base+0x298]` and inspected the constructor and sell-submit callsite.
- Confirmed the zero initialization at `0x1401a93a0` and serializer argument register order at `0x1401abf83`–`0x1401abfb5`.
- Reconfirmed no direct semantic label for the third command-10 field. No server code, SQL, or database schema was changed. No C# build, DB integration test, packet replay, or live-client test was performed.


## 42. LIST_ACK UI collection merge and state behavior

The UI consumer at `0x1401bd870` was re-read beyond its event log and record-count calculation. This establishes how the 16-byte LIST_ACK rows are applied to the client-side collection, without assigning business names to the fields.

### Confirmed behavior

- The callback receives two u32 scalar arguments in EDX and R8D plus a container pointer in R9.
- It computes incoming row count as `(end - begin) / 16`.
- It stores the first scalar (EDX) in UI object field +0x14 and the second scalar (R8D) in +0x10.
- If the second scalar equals 1, it replaces the current 16-byte-row collection with the incoming collection.
- Otherwise, it merges incoming rows into the existing collection by comparing the first u32 of each 16-byte row. A match replaces the existing 16-byte row; a non-match appends a new row.
- The UI then refreshes the related view/state. The code path also updates a count derived from the resulting collection size.

### Interpretation boundary

The equality check against 1 is a client-side collection update mode, not proof of a server-side category, page number, or transaction state. The two scalar fields remain unnamed. The first u32 in each row is only proven to be the UI merge key; it must not be labeled item number or listing ID without a separate consumer or resource mapping.

### Verification

- Inspected the full UI callback body `0x1401bd870` from argument capture through collection replacement/merge and refresh.
- Confirmed the 16-byte stride, scalar storage offsets, replacement condition, first-u32 matching, and append/replace behavior.
- No server code, SQL, or database schema was changed. No C# build, DB integration test, packet replay, or live-client test was performed.


## 43. CONTENT_ACK four-field UI state transition

The UI method at `0x1401bdd20`, which receives the four-u32 CONTENT_ACK payload through the resolved +0x3270 callback, was traced through its collection update logic.

### Confirmed field handling

- The method receives a pointer to four consecutive u32 values and reads offsets +0, +4, +8, and +12.
- All four values are included in the UI event log in their original order.
- The first value at +0 is used as the branch discriminator for collection handling:
  - If it is positive, the method searches the UI's 16-byte-row collection for a row whose first u32 matches this value and replaces that row with the first 16 bytes of the incoming four-u32 structure.
  - If it is not positive, the method searches using the current key stored in UI object field +0x18 and removes the matching 16-byte row, if found.
- After either branch, the method resets UI object field +0x18 to zero and copies all 16 bytes of the incoming structure to UI object offset +0x68.
- The method then refreshes the related view/state and clears its pending content state flag.

### Interpretation boundary

This is a client-side state transition, not a server-side definition of the four fields. The first value behaves as an update/remove discriminator in this UI method, but it is not proven to be a status code, listing ID, item ID, or result enum. The remaining three values are stored and logged as opaque u32 values. Do not derive database columns or transaction rules from these offsets alone.

### Verification

- Inspected the full method at `0x1401bdd20` from four-field reads through row search/replace/remove and UI refresh.
- Confirmed 16-byte collection stride, match-key comparisons, +0x18 reset, and 16-byte copy to +0x68.
- Cross-checked the callback route from selector 7 through vtable slot +0x3270 to the four-field UI consumer.
- No server code, SQL, or database schema was changed. No C# build, DB integration test, packet replay, or live-client test was performed.


## 44. FINISH_LIST_ACK and SELL_LIST_ACK UI collection materialization

The concrete callback wrappers at `0x14163c4c0` and `0x14163c600` were inspected beyond their event-log calls to establish how each ACK record array is installed into the client UI state.

### FINISH_LIST_ACK (selector 17)

- Wrapper: `0x14163c4c0`; receives the 20-byte-row container.
- Computes row count from `(end - begin) / 20`.
- Clears the UI object's pending FinishList flag at offset +0xA2.
- Copies the incoming records into the UI-owned collection beginning at object offset +0x38.
- Calls the associated UI refresh/materialization helper with the resulting collection and count.
- The record fields are not individually renamed by this wrapper.

### SELL_LIST_ACK (selector 15)

- Wrapper: `0x14163c600`; receives the 24-byte-row container.
- Computes row count from `(end - begin) / 24`.
- Clears the UI object's pending SellList flag at offset +0xA3.
- Copies the incoming records into the UI-owned collection beginning at object offset +0x50.
- Calls the associated UI refresh/materialization helper.
- The record fields are not individually renamed by this wrapper.

### Reconciliation

These wrapper bodies independently confirm the record strides from the packet parsers and show that FinishList and SellList are stored in separate UI collections. The later cancel and point-receive UI methods operate on the SellList collection at +0x50 using its first u32 as the row-match key. No corresponding field-level consumer mapping for the 20-byte FinishList rows is established here.

### Verification and limits

- Inspected wrappers `0x14163c4c0` and `0x14163c600` from container argument through row-count calculation, UI flag update, collection copy, and refresh call.
- Confirmed /20 and /24 row counts, separate UI collection offsets +0x38 and +0x50, and pending flags +0xA2 and +0xA3.
- Did not assign business names to record fields or infer transaction semantics from helper names.
- No server code, SQL, or database schema was changed. No C# build, DB integration test, packet replay, or live-client test was performed.


## 45. LIST_INFO request argument provenance and UI paging state

The command-4 GUI caller at `0x1401bcdc0` and serializer at `0x1407584a0` were compared to resolve the sources and order of its two u32 request arguments.

### Confirmed wire argument order

The serializer writes:
1. command = 4;
2. first argument from EDX;
3. second argument from R8D.

The GUI caller sources these values as follows:
- First argument = UI object field +0x10. In the normal non-reset path it sends the stored value plus one.
- Second argument = UI object field +0x08, sent unchanged.
- When the caller's reset boolean is true, it first sets field +0x10 to 1 and sends that value, while still sending field +0x08 unchanged.
- The same command-4 serializer is used by both the normal ListInfo path and the refresh path.

### Safe interpretation

Field +0x10 behaves as a one-based request position/counter in this UI path because the normal caller increments it before serialization and the reset path explicitly sets it to 1. Field +0x08 is a persistent selector/filter input passed unchanged. Neither field has a proven user-facing semantic label in the inspected code, so they remain `listArg0` and `listArg1` in the protocol contract rather than being named page, category, tab, or item type.

### Verification

- Inspected caller `0x1401bcdc0` including reset and non-reset branches.
- Inspected serializer `0x1407584a0`, confirming command 4 followed by EDX then R8D.
- Confirmed both caller branches use the same serializer and preserve the +0x08 value.
- No server-side meaning, DB key, or transaction rule was inferred. No server code, SQL, or database schema was changed. No C# build, DB integration test, packet replay, or live-client test was performed.


## 46. BUY_ACK → DetailInfo → CONTENT_ACK UI key continuity

The previously observed BUY_ACK follow-up was correlated with the DetailInfo request handler and the CONTENT_ACK UI consumer.

### Confirmed client flow

1. USER_BUY_ACK selector 9 reaches wrapper `0x14163c3a0` and UI method `0x1401bdef0`.
2. The UI method passes the first BUY_ACK u32 unchanged to DetailInfo request command 6.
3. DetailInfo method `0x1401bce60` stores that request value into both UI object fields +0x18 and +0x1C, marks its pending-detail flag at +0x9E, and serializes command 6 followed by that same u32.
4. CONTENT_ACK UI method `0x1401bdd20` later uses the value in +0x18 as its row-match key in the non-positive first-field branch, then resets +0x18 to zero. In its positive branch, the first incoming u32 is used as the match key instead.

### What this establishes

The first BUY_ACK value is not merely logged: it becomes the DetailInfo request value and is retained as the UI's pending content key. The CONTENT_ACK consumer uses that retained value to locate a row in the 16-byte list collection when processing its removal branch.

This proves a client-side key continuity across BUY_ACK, DetailInfo, and CONTENT_ACK. It does **not** prove the server-side entity type represented by the key. Keep it semantically opaque; do not name it listing ID, item ID, or transaction ID until another native producer or resource binding proves that identity.

### Verification

- Inspected BUY_ACK UI method `0x1401bdef0`, DetailInfo method `0x1401bce60`, and CONTENT_ACK UI method `0x1401bdd20`.
- Confirmed first BUY_ACK value is passed unchanged to command 6, stored at +0x18/+0x1C, and +0x18 is later used for the CONTENT_ACK row lookup.
- No server-side field semantics, SQL schema, or transaction rule was inferred. No server code, SQL, or database schema was changed in this research step. No C# build, DB integration test, packet replay, or live-client test was performed.


## 47. SELL_LIST row item-lookup consumer trace

The SellList row-materialization path was followed beyond the collection copy to identify one field's concrete downstream use.

### Confirmed consumer path

- The SellList UI callback at `0x1401bd870` builds/materializes the visible row through helper `0x1401b0050`, passing the row pointer.
- In `0x1401b0050`, the dword at row offset `+0x08` is loaded into `r13d`.
- That value is used as the key for a Client-side resource/item-description lookup. The resulting lookup object/string is then passed into the row-widget construction helper at `0x141920e30`.
- The same routine passes the resolved item-description data and row-derived values into the UI widget setup path. This is more specific than the earlier wrapper-only evidence: offset `+0x08` is not merely copied as opaque row data; it actively participates in resolving the displayed item's description/resource.
- The SellList collection's first dword remains independently used as the row-match/removal key by the cancel and point-receive consumers, as documented in Sections 36 and 44.

### Safe interpretation

Offset `+0x08` is an item-description lookup key in the native UI materialization path. This strongly associates it with the displayed item identity, but this pass does not yet prove the exact server-side column name or whether the wire value is identical to a canonical `ItemNum` in every transaction path. Keep the protocol field named `rowDword2` / `itemLookupKey` in research notes rather than promoting it to a database schema contract.

No business meanings are assigned to offsets `+0x04`, `+0x0C`, `+0x10`, or `+0x14` by this finding. In particular, do not label them price, quantity, status, timestamp, or owner without tracing their individual UI consumers.

### Verification and limits

- Inspected `0x1401bd870` and its call to row materializer `0x1401b0050`.
- Inspected the full materializer body from `0x1401b0050` through `0x1401b0621`.
- Confirmed the load from row offset `+0x08`, its use in the resource/item-description lookup path, and its forwarding into widget construction.
- This is native Client UI evidence only. No server code, SQL, or database schema was changed. No C# build, DB integration test, packet replay, or live-client test was performed.


## 48. SELL_LIST first-16-byte UI field consumption

A second pass followed the row widget's post-materialization update helper, `0x1401afa50`. The helper receives the widget object populated from the first 16 bytes of the 24-byte SellList row.

### Confirmed field-level operations

| SellList row offset | Widget field | Observed operation |
|---:|---:|---|
| `+0x00` | widget `+0x18` | Used as a key in an ordered-tree lookup before a related UI object/callback is invoked. Independently, this is the collection match/removal key established by the cancel and point-receive callbacks. |
| `+0x04` | widget `+0x1C` | Tested as a signed value for positive/non-positive branching; the positive branch selects one of two UI formatting/update paths. |
| `+0x08` | widget `+0x20` | Used as the item-description/resource lookup key in the row-materialization path (Section 47). |
| `+0x0C` | widget `+0x24` | Passed as a numeric argument to the UI string-formatting helper. |
| `+0x10`, `+0x14` | Not copied into this widget's first-16-byte payload | These trailing two dwords are not consumed by the specific 16-byte widget update path inspected here; they remain present in the 24-byte collection and may be used by other paths. |

### Interpretation boundary

The native code proves distinct uses for the first four dwords, but does not establish their business names. In particular:
- A positive-value branch does not prove that offset `+0x04` is quantity, price, or status.
- A numeric formatting argument does not prove that offset `+0x0C` is a price or timestamp.
- The ordered-tree lookup for offset `+0x00` does not establish a database identifier type.
- Offset `+0x08` is an item-description lookup key, but the server-side column name remains unproven.

Do not create SQL columns or transaction rules from these UI operations alone.

### Verification

- Inspected row widget materializer `0x1401b0050`, which copies the first 16 bytes to widget offset `+0x18`.
- Inspected post-materialization helper `0x1401afa50`, including reads of widget offsets `+0x18`, `+0x1C`, `+0x20`, and `+0x24`.
- Cross-checked the item lookup use at SellList row offset `+0x08` against Section 47.
- No server code, SQL, or database schema was changed. No C# build, DB integration test, packet replay, or live-client test was performed.


## 49. FINISH_LIST row ordering behavior

The FinishList callback's refresh helper was followed to determine whether the 20-byte records are transformed before the UI refresh.

### Confirmed behavior

- Selector 17's callback wrapper `0x14163c4c0` copies the incoming 20-byte records into the UI-owned collection at object offset `+0x38`.
- It then calls `0x1401c1200` with the collection bounds and count.
- The helper operates on a 20-byte stride and orders the records by comparing the first u32 at offset `+0x00`. Its insertion/heap-sort paths consistently compare that first dword and move the complete 20-byte record as a unit.
- The ordering is ascending by the first u32 under the observed signed comparisons. The remaining four dwords are preserved with each row and are not used as the sort key in this helper.

### Interpretation boundary

This proves a client-side ordering key for FinishList rows, not the semantic identity of that key. Do not call it a finish timestamp, item number, listing ID, or status without a separate producer/consumer proof. The other four fields remain opaque in this pass.

### Verification

- Inspected FinishList wrapper `0x14163c4c0` from record copy through its call to `0x1401c1200`.
- Inspected `0x1401c1200` and its 20-byte record sort paths, including first-dword comparisons and whole-record moves.
- No server code, SQL, or database schema was changed. No C# build, DB integration test, packet replay, or live-client test was performed.


## 50. SELL_LIST final-dword alarm-count consumer

The helper `0x1401b60a0`, which is called during SellList UI refresh and after SellList row-removal callbacks, was traced to determine how the final dword of each 24-byte row is used.

### Confirmed behavior

- The helper obtains the SellList collection from the UI object at offsets `+0x50` (begin) and `+0x58` (end).
- It iterates the collection with a 24-byte stride.
- For each row, it compares the dword at row offset `+0x14` with the literal value `3`.
- It increments a local count for each matching row.
- That count is passed to the native UI string-formatting helper and used to update a displayed UI element.
- The same helper is reached from the SellList callback refresh path and from the point-receive row-removal path, so the displayed count is recalculated from the current collection rather than trusted as a separate ACK scalar.

### Safe interpretation

The final SellList dword is a discriminator used to count rows whose value equals 3 for the UI's alarm-count display. This matches the previously observed `SalesTable_Alarm` / `AlarmNumber` UI surface, but it does not prove that the wire value itself is a Boolean, enum, or server status code. Keep it as `rowDword5` with the observed comparison rule; do not encode a server-side enum name or transaction rule from this UI behavior alone.

The qword at row offset `+0x10` remains semantically unresolved by this helper.

### Verification

- Inspected `0x1401b60a0` and its SellList collection iteration.
- Confirmed the 24-byte stride, comparison at `+0x14`, equality value 3, count accumulation, and formatting-helper call.
- Cross-checked callers at `0x1401b32d4`, `0x1401bede5`, and callback wrapper `0x14163c6e2`.
- No server code, SQL, or database schema was changed. No C# build, DB integration test, packet replay, or live-client test was performed.


## 51. SELL_LIST final-dword sort-priority checks

The SellList collection's native ordering helpers were inspected after identifying the final-dword alarm counter in Section 50.

### Confirmed behavior

- The 24-byte-row ordering path at `0x1401b75d0` compares the final dword at row offset `+0x14` for the current and neighboring records.
- The comparison has explicit branches for values `2`, `3`, and `4`; records carrying these values receive special handling during the ordering operation rather than being treated as undifferentiated values.
- The helper moves complete 24-byte records, preserving the qword at `+0x10` and the other dwords while changing row order.
- A related 24-byte ordering helper around `0x1401b9aa0` also contains explicit comparisons against `2`, `3`, and `4` at offset `+0x14`.

### Interpretation boundary

The final dword therefore participates in both UI alarm counting (value 3) and client-side row ordering (special handling for 2/3/4). This supports treating it as a state/category-like discriminator in research notes, but does not reveal the server enum names, lifecycle transitions, or exact user-facing labels for values 2, 3, and 4. No enum or DB constraint should be created from these comparisons alone.

The qword at row offset `+0x10` is preserved during row moves and compaction, but its business meaning remains unresolved.

### Verification

- Inspected the SellList 24-byte sorting path at `0x1401b75d0` and related helper `0x1401b9aa0`.
- Confirmed explicit comparisons of the final dword against 2, 3, and 4, and whole-record movement at 24-byte stride.
- Cross-checked value 3 against the independent alarm-count consumer in Section 50.
- No server code, SQL, or database schema was changed. No C# build, DB integration test, packet replay, or live-client test was performed.


## 52. SalesTable GetBtn → USER_POINT_RECEIVE command mapping

The SalesTable row click dispatcher at `0x1401ae620` was correlated with its native control-name string and the request serializer.

### Confirmed event path

- The dispatcher compares the clicked control name against the literal `GetBtn` (six characters; string VA `0x141cd0b44`).
- On a match, it extracts the row-associated values under the literal field names `piece` (VA `0x141cd22cc`) and `index` (VA `0x141cd0cac`).
- It stores the parsed values in the UI object at offsets `+0x430` and `+0x434`, respectively.
- It logs `request_StockExchangeSystem_UserPointReceive (%d)(%d)` and calls serializer `0x140758c70`.
- Serializer `0x140758c70` writes nested command 20 followed by the two u32 arguments in order: `piece`, then `index`.

### Confirmed mapping

`GetBtn` → command 20 `USER_POINT_RECEIVE` → wire body: command u32, piece u32, index u32.

This is direct Client callsite evidence for the two request fields. It does not yet establish how the server validates the pair or how the three-u32 POINT_RECEIVE_ACK values are derived.

### Verification

- Inspected dispatcher `0x1401ae620` and literal string `GetBtn`.
- Resolved the field-name literals `piece` and `index` and the request log string.
- Cross-checked serializer `0x140758c70` and its command/argument write order.
- No server code, SQL, or database schema was changed. No C# build, DB integration test, packet replay, or live-client test was performed.


## 53. SalesTable CancleBtn → confirmation dialog → USER_SELL_CANCEL

The `CancleBtn` branch in the same row click dispatcher was followed through its confirmation callback.

### Confirmed event path

- The dispatcher compares the clicked control name against the literal `CancleBtn` (nine characters; string VA `0x141cd8748`).
- On a match, it extracts `piece` and `itemNum` from the row-associated UI data and stores them in the dialog-owner object at offsets `+0x430` and `+0x434`.
- It constructs the confirmation dialog and registers callback `0x1401ae5f0`.
- The confirmation callback reads the saved values from object offsets `+0x438` and `+0x43C`, passes them as the first and second wrapper arguments, and passes Boolean false as the third local argument.
- The wrapper `0x1401bd2b0` writes nested command 18 and only the first u32 (`piece`) into the request body. The second u32 (`itemNum`) and Boolean are not serialized.

### Confirmed mapping

`CancleBtn` is a confirmation-gated route to command 18 `USER_SELL_CANCEL`. The packet body contains command 18 plus `piece` only. The dialog retains `itemNum` as local UI context; it is not a second wire field.

The UI spelling is literally `CancleBtn` in this Client build. Preserve that spelling in evidence notes rather than silently normalizing it.

### Verification

- Inspected dispatcher `0x1401ae620`, the `CancleBtn` string comparison, parsed fields, and confirmation-dialog construction.
- Inspected callback `0x1401ae5f0` and its loads from owner offsets `+0x438` and `+0x43C`.
- Cross-checked wrapper `0x1401bd2b0`, including command 18 and the single serialized u32.
- No server code, SQL, or database schema was changed. No C# build, DB integration test, packet replay, or live-client test was performed.


## 54. SalesTable ExpirationBtn → USER_SELL_CANCEL direct route

The `ExpirationBtn` branch was separately traced; it does not use the same confirmation-dialog callback as `CancleBtn`.

### Confirmed event path

- The dispatcher compares the clicked control name against the literal `ExpirationBtn` (13 characters; string VA `0x141cdd700`).
- On a match, it reads the row-associated `piece` and `itemNum` values using the corresponding literal field names.
- It calls wrapper `0x1401bd2b0` with `piece` as argument 1, `itemNum` as argument 2, and Boolean true as argument 3.
- The wrapper writes command 18 and argument 1 only. The `itemNum` and Boolean true remain local UI state and do not appear in the serialized request.

### Confirmed mapping

`ExpirationBtn` → command 18 `USER_SELL_CANCEL`, direct route with no `CancleBtn` confirmation callback. Its wire payload is still command 18 plus `piece` only.

This proves both visible controls reach the same nested request serializer through different UI paths. It does not establish whether the server treats the two user actions differently; the Boolean distinguishing them is not serialized by this wrapper.

### Verification

- Inspected dispatcher `0x1401ae620` and the `ExpirationBtn` string comparison.
- Confirmed the parsed `piece` / `itemNum` values and wrapper argument registers at callsite `0x1401aeba3`.
- Cross-checked wrapper `0x1401bd2b0` and the command-18 one-u32 serialization.
- No server code, SQL, or database schema was changed. No C# build, DB integration test, packet replay, or live-client test was performed.


## 55. SalesTable row-action dispatcher field-to-request matrix

Sections 52–54 establish the three native SalesTable button routes. This section consolidates the proven wire behavior and distinguishes local-only values.

| GUI control | Native branch | Parsed / retained values | Nested request | Serialized body after command |
|---|---|---|---:|---|
| `GetBtn` | `0x1401ae620` | `piece`, `index` | 20 | `piece` u32, `index` u32 |
| `CancleBtn` | `0x1401ae620`, then confirmation callback `0x1401ae5f0` | `piece`, `itemNum` | 18 | `piece` u32 only |
| `ExpirationBtn` | `0x1401ae620` | `piece`, `itemNum` | 18 | `piece` u32 only |

### Important protocol distinction

- The Get action carries two request values, both serialized.
- Both cancellation routes reach the same command-18 serializer and serialize only `piece`.
- The second value named `itemNum` is retained/passed by the UI wrapper but is not present in the command-18 request body.
- The Boolean passed by the two command-18 UI routes differs (false for the confirmation callback and true for the ExpirationBtn route), but the wrapper does not serialize it. The Server therefore cannot distinguish these two UI paths from the command-18 body alone.

This matrix is suitable for the Client-side wire contract. It is not a server-side business-rule specification.

### Verification

- Cross-checked Sections 52, 53, and 54 against the native dispatcher, wrapper, and serializer bodies.
- Confirmed exact UI control-name literals and the command-20 / command-18 wire payloads.
- No server code, SQL, or database schema was changed. No C# build, DB integration test, packet replay, or live-client test was performed.


## 56. USER_BUY_ITEM request caller field provenance

The command-8 serializer caller at `0x1401b13d0` was inspected to identify the exact source of its two u32 arguments.

### Confirmed caller behavior

- The caller obtains the Stock Exchange UI object and reads:
  - first request value from UI object offset `+0x18`;
  - second request value from UI object offset `+0x20`.
- It checks the UI object's readiness and pending-buy flag at offset `+0x9F`, sets the pending flag, and stores the first value into UI object offset `+0x1C`.
- It logs `request_StockExchangeSystem_UserBuyItem (%d)(%d)`.
- It invokes serializer `0x140758870` with the two values in order.
- The serializer writes nested command 8 followed by two u32 values.

### Interpretation boundary

The two wire values are now tied to stable UI object fields `+0x18` and `+0x20`. The first value is also the value retained in `+0x1C` for the pending buy flow. The earlier BUY_ACK → DetailInfo continuity remains valid for the first ACK value, but neither request argument is assigned a database column name or business identity here.

The Buy confirmation GUI contains the visible `buyBtn`, `MyPoint`, `Price1`, and `Price2` controls. This pass proves the command-8 request caller and its argument sources; it does not yet prove the exact binding from the literal `buyBtn` resource control to this caller.

### Verification

- Inspected caller `0x1401b13d0` through its call to `0x140758870`.
- Confirmed reads from UI offsets `+0x18` and `+0x20`, pending flag `+0x9F), and retained first value at `+0x1C`.
- Cross-checked serializer `0x140758870` and its command-8/two-u32 output.
- No server code, SQL, or database schema was changed. No C# build, DB integration test, packet replay, or live-client test was performed.


## 57. USER_SELL_LIST and USER_FINISH_LIST request trigger sites

The two list-fetch request callsites were rechecked against their native request log strings and pending flags.

### USER_SELL_LIST (command 14)

- The sales-table UI construction path at `0x1401ad1ac` finishes preparing its eight repeated item-dialog slots and calls `0x1401bd160`.
- The request method sets pending flag `+0xA3), logs `request_StockExchangeSystem_UserSellLIst`, and writes command 14 with no additional request fields.
- This is a parameterless list-fetch request from the Client's current SalesTable UI path.

### USER_FINISH_LIST (command 16)

- The separate UI construction path at `0x1401ac080` prepares its repeated item-dialog slots and then reaches the request method that sets pending flag `+0xA2).
- That request method logs `request_StockExchangeSystem_UserFinishLIst` and writes command 16 with no additional request fields.
- The corresponding ACK is selector 17 with 20-byte records, stored in the separate FinishList collection at UI offset `+0x38), as documented in Section 44.

### Interpretation boundary

Both commands are parameterless fetches in the observed R188607 client. Their pending flags and ACK collections are separate. The UI construction evidence supports distinct active-list and finish-list surfaces, but this pass does not assign server-side query filters, ownership rules, or pagination semantics to either request.

### Verification

- Inspected callsites `0x1401ad1ac` and `0x1401ac080`.
- Cross-checked request methods `0x1401bd160` and the command-16 request block at `0x1401ac28e` onward.
- Confirmed pending flags `+0xA3) / `+0xA2), request log strings, and command values 14 / 16 with no serialized arguments.
- No server code, SQL, or database schema was changed. No C# build, DB integration test, packet replay, or live-client test was performed.


## 58. BUY/SELL request callback registration versus SalesTable button dispatch

### BUY_ITEM request callback registration

- UI construction path `0x1401b0f75` builds a callback descriptor containing function pointer `0x1401b13d0` and context pointer `rdi`.
- The descriptor is registered through `0x1401a81f0` against the UI object at `rdi + 0x70`, using the constructed UI child descriptor whose lookup string is `Ment2` (`0x141cd0c30`).
- Callback `0x1401b13d0` reads request arguments from its context object at `+0x18` and `+0x20`, then emits command 8 with those two u32 values (Section 56).
- Separately, the SalesTable event dispatcher compares the literal `BuyBtn` at `0x141cd268c`. That branch parses the row's `index` field and calls `0x1401af130` to act on the selected 16-byte collection row. This is a distinct observed path; do not equate it with the command-8 transaction callback without further proof.

### SELL_ITEM request callback registration

- UI construction path around `0x1401a9cfc` builds a callback descriptor containing function pointer `0x1401abf40` and registers it through `0x1401a81f0` against the UI object at `rdi + 0x2A0`.
- The associated child lookup string is `Ment1` (`0x141cd0bcc`). Callback `0x1401abf40` reads three dwords from its context at offsets `+0x298`, `+0x29C`, and `+0x2A0`, then emits command 10 in that order (Section 56's request layout cross-check; the callback's actual serializer argument order is arg0=`+0x2A0`, arg1=`+0x29C`, arg2=`+0x298`).
- Separately, the SalesTable event dispatcher compares literal `SellBtn` at `0x141cd2698` and invokes the virtual callback at the object stored in `rbx + 0x790` (vtable slot `+0x10`). The concrete target behind that virtual callback is not resolved in this pass.
- Therefore, the callback-registration evidence confirms the existence and UI-node association of command-8 and command-10 callbacks, but it does **not** yet prove that `BuyBtn` dispatches to `0x1401b13d0` or `SellBtn` dispatches to `0x1401abf40`. Keep those associations unresolved until the virtual/event binding chain is traced end-to-end.

### Evidence and limits

- Inspected `0x1401b0f75`–`0x1401b0fa3`, `0x1401a9cfc`–`0x1401a9d4a`, `0x1401abf40`, `0x1401b13d0`, and SalesTable dispatcher `0x1401b40ee`–`0x1401b41f7`.
- Verified the literal strings `Ment1`, `Ment2`, `BuyBtn`, and `SellBtn` from the R188607 executable.
- No DB schema, stored procedure, server handler, or business rule was inferred from these UI callback registrations. No C# build, DB integration test, packet replay, or live-client test was performed.


## 59. SalesTable BuyBtn is a detail-selection action, not command-8 purchase

### BuyBtn event path

- The SalesTable dispatcher at `0x1401b4164` matches the six-character control name `BuyBtn`.
- It reads the row-associated `index` field (string reference `0x141cd0cac`; companion field lookup at `0x141cd0cb1`), converts it to a signed index, and bounds-checks it against the current 16-byte row collection at UI offsets `+0x268` / `+0x270`.
- On a valid index it computes the selected row pointer and calls `0x1401af130` with the detail-panel context at `rbx + 0x280` and that row pointer.
- `0x1401af130` copies the selected 16-byte row into its context, reads its first u32, and calls `0x1401bce60`. That method serializes command 6 (`DetailInfo`) with the first u32. The path therefore selects a row and requests its detail; it does not serialize command 8.

### Distinction from command-8 callback

- The separately registered callback `0x1401b13d0` is registered during the `Ment2` child setup path at `0x1401b0f75`–`0x1401b0fa3`; it reads two u32 values from its callback context at `+0x18` and `+0x20` and serializes command 8 (`UserBuyItem`).
- This confirms that command 8 has a distinct callback path from the SalesTable `BuyBtn` row-selection path. The observed registration is associated with `Ment2`; do not rename it to `BuyBtn` or assume a direct binding between the two without tracing the UI resource/event bridge.

### SellBtn event boundary

- The SalesTable dispatcher matches the seven-character literal `SellBtn` and invokes the virtual method at vtable offset `+0x10` on the subobject at `rbx + 0x790`.
- This pass did not resolve the runtime vtable target for that subobject. It is therefore not yet proven that this event invokes the separately registered command-10 callback `0x1401abf40` (the `Ment1` child callback). Keep the SellBtn-to-command-10 association open.

### Evidence and limits

- Inspected dispatcher `0x1401b4164`–`0x1401b41f7`, detail-selection handler `0x1401af130`, `DetailInfo` serializer path `0x1401bce60`, and command-8 callback registration/callback `0x1401b0f75`–`0x1401b0fa3` / `0x1401b13d0`.
- This is a client-side control-flow finding only. It does not define server-side purchase validation, transaction semantics, or database columns. No C# build, DB integration test, packet replay, or live-client test was performed.


## 60. Re-audit: distinguish SellBtn and SalesTableBtn virtual dispatch

- The prior Section 60 correction was mistaken because it attributed the +0x348 branch to SellBtn without first checking the branch's control-name comparison. This section supersedes that incorrect correction.
- At 0x1401b40ee, the dispatcher compares a 7-character control name against the literal SellBtn at 0x141cd2698. On a match, it forms the virtual-call receiver with lea rcx, [rbx + 0x790] at 0x1401b40fe, loads its vtable pointer, and calls slot +0x10 at 0x1401b4108. Thus SellBtn uses subobject offset +0x790.
- The separate branch at 0x1401b411e compares a 13-character control name against SalesTableBtn at 0x141cdd788. On a match, it forms the receiver with lea rcx, [rbx + 0x348] at 0x1401b4137 and calls vtable slot +0x10 at 0x1401b4141. Thus SalesTableBtn uses subobject offset +0x348.
- The branch ordering and literal-name lengths distinguish the two controls. The earlier report's original SellBtn +0x790 statement was correct; the previous Section 60 statement assigning +0x348 to SellBtn was incorrect.
- The concrete vtable targets for these two subobjects remain unresolved. In particular, this does not yet prove that SellBtn dispatches to the separately registered Ment1 / command-10 callback.
- Verification: re-read the complete dispatcher range 0x1401b4000–0x1401b4300 from the supplied R188607 executable, including both name comparisons and their respective virtual calls. No server code, SQL, or database schema was changed. No C# build, packet replay, DB integration, or live-client test was performed.


## 61. Virtual-call target resolution boundary for SalesTable buttons

- Re-disassembly of the complete dispatcher confirms the two indirect calls are structurally distinct: SellBtn reaches `call qword ptr [rax + 0x10]` at `0x1401b4108` with RCX = `rbx + 0x790`; SalesTableBtn reaches the same vtable slot at `0x1401b4141` with RCX = `rbx + 0x348`.
- At each callsite, RAX is loaded from the first qword of the selected receiver immediately before the indirect call. The callsite therefore proves the receiver subobject and virtual slot, but it does not encode a fixed direct-call target.
- Static disassembly of this dispatcher alone cannot establish the concrete runtime vtable pointer stored at either receiver. The +0x790 and +0x348 values are receiver offsets within the dispatcher-owned object; they must not be mistaken for command IDs, request fields, or proof that either receiver is the separately registered Ment1 callback object.
- The known command-10 callback remains the separately registered Ment1 path at 0x1401abf40. Its three serialized values remain ordered from context offsets +0x2A0, +0x29C, +0x298. No evidence in this pass joins either SalesTable virtual call to that callback.
- Next resolution requirement: trace the construction/assignment of the SalesTable dispatch object's +0x790 and +0x348 receiver pointers in the StockExchange-specific object lifecycle, then identify the runtime class/vtable initialization and slot +0x10 implementation. Do not bridge to command 10 until that chain reaches the callback or serializer.
- Verification: re-read the R188607 executable disassembly at 0x1401b40ee–0x1401b4146 and confirmed both indirect-call instruction sequences and receiver register setup. No server code, SQL, or DB schema was changed. No C# build, packet replay, DB integration, or live-client test was performed.


## 62. StockExchange button receiver lifecycle cross-reference audit

### Dispatcher ownership

- Re-read the function beginning at `0x1401b3b00`. It preserves the incoming object pointer in RBX, reads the object's resource/context pointer at `+0x20`, and resolves child UI objects through framework helpers such as `0x1416d6e10` and `0x1416d6c70`. The SellBtn and SalesTableBtn branches later form receivers relative to this same RBX-owned dispatcher object.
- The exact button branches remain:
  - SellBtn: `rbx + 0x790`, virtual slot `+0x10`, callsite `0x1401b4108`.
  - SalesTableBtn: `rbx + 0x348`, virtual slot `+0x10`, callsite `0x1401b4141`.

### Cross-reference result

- A full-disassembly cross-reference search for memory operands at `+0x790` found the SalesTable address formation at `0x1401b40fe`, several unrelated scalar-field uses, and pointer-field uses in other functions/classes. It did not reveal a StockExchange-specific store that assigns the runtime object pointer to this dispatcher's `rbx + 0x790` receiver.
- The `+0x348` offset is even more common across unrelated code. Its occurrences cannot be attributed to this SalesTable owner based on offset equality alone. No StockExchange-specific constructor/store chain for `rbx + 0x348` was established.
- Searching the executable for absolute qword references to the dispatcher function entry `0x1401b3b00` and helper entry `0x1401b3eb0` found no static pointer occurrences. This is consistent with the event dispatcher being reached through a virtual/framework callback path, but does not identify that path or the runtime class.
- The cross-reference audit therefore does not resolve either subobject's concrete vtable, nor the implementation at slot `+0x10`. In particular, there is still no evidence connecting SellBtn's `+0x790` receiver to the Ment1 callback at `0x1401abf40` or command-10 serializer.
  
### Consequence for server implementation

- Do not implement a SellBtn-to-command-10 mapping, infer sell arguments from the receiver offsets, or design Stock Exchange database columns from these UI offsets. The request serializer and packet body evidence already documented elsewhere remain the only safe protocol basis.
- The next native-analysis target is the runtime UI object creation/binding path: identify the event-dispatch virtual registration for the function at `0x1401b3b00`, then follow the concrete owner object's initialization of the `+0x790` and `+0x348` subobjects and their vtable pointers. If those values are populated indirectly by a generic resource loader, the resource binding and runtime object type must be recovered rather than guessed from field offsets.

### Verification and limits

- Re-read disassembly around `0x1401b3b00`–`0x1401b4141`; searched the full disassembly for `+0x790` and `+0x348` memory operands; scanned the executable for absolute qword references to `0x1401b3b00` and `0x1401b3eb0`.
- No StockExchange server handler, DB schema, stored procedure, or business rule was changed. No C# build, packet replay, DB integration test, or live-client test was performed.


## 63. Separate the collection-maintenance helper from the SalesTable event dispatcher

### Function identity correction

- Function `0x1401b3eb0` is not the virtual target of either SalesTable button. It is reached by direct calls from `0x1401bdcd7` and `0x1401bde60`.
- Its body checks the object field at `+0x28`; when populated, it accesses the collection at `+0x270`, derives a 16-byte element count, stores the derived count at `+0x38`, and calls follow-up object/collection maintenance routines (`0x1401b5d10` and `0x140281530`). This is collection-maintenance behavior, not a button event callback.
- Consequently, `0x1401b3eb0` must not be treated as the implementation behind SellBtn or SalesTableBtn. The previous section's unresolved virtual slot remains unresolved.

### Dispatcher and vtable evidence

- The name-based event dispatcher containing the SellBtn and SalesTableBtn branches begins at `0x1401b3f40`; the actual button branches are within `0x1401b40ee`–`0x1401b4141`.
- A static qword scan found the address of `0x1401b3f40` in a read-only function-pointer table at file offset `0x1cdc020` (VA `0x141cdc020`). Two constructor/initializer paths at `0x140152e81`–`0x140152ea8` and `0x14018ec2c`–`0x14018ec65` assign nearby table addresses `0x141cdc028` and `0x141cdc018` into objects.
- These are valid class/vtable-related cross-references for the dispatcher function's broader code neighborhood, but the inspected constructor objects are not yet proven to be the SalesTable dispatcher owner: their initialization paths do not establish the required owner identity or a store to the exact `rbx + 0x790` / `rbx + 0x348` receiver subobjects.
- The table hit therefore does not resolve the SellBtn/SalesTableBtn virtual slot target. It must not be used to claim that `0x1401b3f40` is itself the virtual callback stored at either receiver; it is the function containing the string-based event dispatch branches.

### Next trace boundary

- Continue from the construction and registration of the actual object passed as RCX to `0x1401b3f40`. The necessary proof is a same-object chain: constructor/allocation -> initialization of the two receiver subobjects -> vtable pointer at each receiver -> slot `+0x10` target -> callback or serializer.
- Do not infer a connection from adjacent vtable table entries, similar object offsets, or unrelated constructor references.

### Verification and limits

- Inspected `0x1401b3eb0`, direct callers at `0x1401bdcd7` and `0x1401bde60`, dispatcher entry `0x1401b3f40`, its SellBtn/SalesTableBtn branches, the qword reference to `0x1401b3f40`, and constructor/initializer references to `0x141cdc028` / `0x141cdc018`.
- No StockExchange server handler, DB schema, stored procedure, or business rule was changed. No C# build, packet replay, DB integration test, or live-client test was performed.

## 64. SellBtn string cross-references do not identify the SalesTable receiver object

### Additional cross-reference audit

- The exact string object used by the SalesTable branch for `SellBtn` is at `0x141cd2698`. Full-disassembly references also occur in functions around `0x14010854e`, `0x140108f0f`, `0x1401a9af2`, `0x1401aafd7`, `0x1401ab5ac`, and `0x1401aba98`, in addition to the comparison at `0x1401b40ee`.
- These other sites construct or look up UI-name strings and resolve child objects through the generic UI lookup helpers. The repeated use of the same literal means a string xref alone is not a unique registration edge from the SalesTable event dispatcher to a particular object.
- The `SalesTableBtn` string address `0x141cdd788` has only the observed comparison reference at `0x1401b4127` in the full disassembly search. This does not reveal where the receiver at `rbx + 0x348` is created or assigned.
- The nearby constructor at `0x140152e4b` allocates `0x3a0` bytes and initializes its own vptrs/subobjects. The constructor path at `0x14018eae0` calls `0x14018ec10`, which initializes fields through approximately `+0x368`. Neither path, as inspected, establishes an object large enough to be the complete `this` owner used by `0x1401b3f40`, whose handler accesses the receiver at `+0x790`. They therefore cannot be promoted to the SalesTable owner constructor without an additional parent/subobject identity chain.
- The earlier table observation also remains bounded: code stores the nearby address points `0x141cdc028` and `0x141cdc018`; the qword at `0x141cdc020` containing `0x1401b3f40` is adjacent, but there is no proof that either stored address point belongs to the event-dispatch owner or to either button receiver.

### Current conclusion

- The static evidence still proves the UI event names and the two receiver offsets, and it proves that each receiver invokes its own vtable slot `+0x10`.
- It does not prove the concrete target of either indirect call, the class/constructor of the owner, or any link from SellBtn to the command-10 serializer. The repeated `SellBtn` string references are generic UI-name lookups, not sufficient registration evidence.
- Keep command mapping and server-side sell behavior unimplemented until the same-object runtime construction/registration chain is recovered. Do not infer DB fields or business semantics from these GUI references.

### Verification and limits

- Searched the full native disassembly for exact references to `0x141cd2698` and `0x141cdd788`; inspected the corresponding UI-name lookup sequences and the constructor paths around `0x140152e4b` and `0x14018ec10`.
- No Stock Exchange handler, DB schema, stored procedure, or business rule was changed. No C# build, packet replay, DB integration test, or live-client test was performed.

## 65. Address-mapping correction for the function-pointer-table cross-reference

### Correction to Sections 63–64

- The earlier VA annotation for the qword at file offset `0x1cdc020` was incorrect. The executable's `.rdata` mapping is VMA `0x141c66000`, raw file offset `0x1c65400`; therefore file offset `0x1cdc020` maps to VA `0x141cdcc20`, not VA `0x141cdc020`.
- The qword at file offset `0x1cdc020` does contain `0x1401b3f40`, but its correct address is `0x141cdcc20`. The constructors previously cited store `0x141cdc028` and `0x141cdc018`; those map to different file offsets (`0x1cdb428` and `0x1cdb418`) and are not adjacent to, or evidence for, the table containing `0x1401b3f40`.
- Consequently, the claimed relationship between the function-pointer table at file offset `0x1cdc020` and those constructor vptr assignments is withdrawn. The qword's presence proves only that the function address occurs in static data at that file offset; it does not establish a vtable or a connection to the SalesTable button receivers.
- The exact VA `0x141cdcc20` has no direct code-reference hit in the full disassembly search. Nearby code references around `0x141cdccd8` / `0x141cd cce8` are separate addresses and do not bridge this gap.

### Updated evidence boundary

- Retain the proven facts from Sections 61–62: the SellBtn and SalesTableBtn branches form receiver addresses `this + 0x790` and `this + 0x348`, respectively, dereference each receiver's first qword, and invoke its vtable-like slot `+0x10`.
- Do not call the table at file offset `0x1cdc020` a confirmed vtable, and do not connect it to the constructors at `0x140152e81` or `0x14018ec2c`.
- Any future object-identity claim must be rebuilt from the corrected PE file-offset-to-VA mapping and a same-object chain. No handler or DB implementation decision may rely on the withdrawn adjacency inference.

### Verification and limits

- Recomputed the mapping using the executable's section headers (`.rdata`: VMA `0x141c66000`, size `0x00c79000`) and raw offset `0x1c65400`; inspected the qwords around file offset `0x1cdc020`; searched the full disassembly for the corrected VA `0x141cdcc20`.
- No Stock Exchange handler, DB schema, stored procedure, or business rule was changed. No C# build, packet replay, DB integration test, or live-client test was performed.

## 66. Recovered the SalesTable dispatcher owner and both button receiver targets

### Corrected same-object chain

- Factory path `0x140152fc4` allocates `0xb00` bytes and calls `0x1401b1450` with the allocated object as RCX.
- Constructor `0x1401b1450` installs a secondary-base vptr at outer-object offset `+0x08`: it writes `0x141cdcbf8` there at `0x1401b1486`–`0x1401b148d`.
- The vtable-like table beginning at `0x141cdcbf8` contains `0x1401b3f40` at slot offset `+0x28` (qword at `0x141cdcc20`). This is the event-dispatch method previously inspected. The adjusted `this` passed to it is the secondary-base address (outer object + `0x08`), consistent with the `this`-relative offsets used by the method.
- Therefore the two branch receivers translate to actual outer-object offsets:
  - SellBtn: dispatcher `this + 0x790` = outer object `+0x798`.
  - SalesTableBtn: dispatcher `this + 0x348` = outer object `+0x350`.

### SellBtn receiver: concrete slot target

- Constructor `0x1401b1450` initializes the in-place object at outer offset `+0x798` beginning at `0x1401b1628`. It writes vptr `0x141cdd028` at `0x1401b1641`–`0x1401b1648`.
- The qword at `0x141cdd038`, which is vptr slot `+0x10`, is `0x1401a8860`.
- Thus the SellBtn branch's indirect call at `0x1401b4108` resolves statically to `0x1401a8860` for this constructed object.
- The object is also torn down through the matching outer-object destructor path: `0x1401b1830` calls `0x1401a8780` on outer offset `+0x798`.

### SalesTableBtn receiver: concrete slot target

- Constructor `0x1401b1450` initializes the in-place object at outer offset `+0x350` by calling `0x1401acbf0` at `0x1401b161b`–0x1401b1622`.
- `0x1401acbf0` installs vptr `0x141cdcd50` at the receiver's start. Its slot `+0x10`, qword at `0x141cdcd60`, is `0x1401aced0`.
- Thus the SalesTableBtn branch's indirect call at `0x1401b4141` resolves statically to `0x1401aced0` for this constructed object.
- The corresponding destructor path calls `0x1401ace40` on outer offset `+0x350`.

### What this does and does not establish

- The previous unresolved boundary is materially narrowed: the SalesTable event-dispatcher's owner class, secondary-base adjustment, both receiver object offsets, and both virtual-call targets are now linked by constructor/vtable evidence rather than offset similarity.
- The target functions `0x1401a8860` (SellBtn) and `0x1401aced0` (SalesTableBtn) contain substantial UI child/resource initialization logic. Their exact user-action semantics and any relationship to command 10 / command 18 still require tracing; the fact that these are the branch targets does not by itself prove a network request.
- Do not yet map SellBtn to UserSellItem or SalesTableBtn to UserSellList. The next step is to trace the two target methods and their subsequent event/action paths to the already-established request serializers, if such a path exists.

### Verification and limits

- Rechecked the PE section mapping, constructor `0x1401b1450`, allocation factory `0x140152fc4`, vtable qwords at `0x141cdcbf8`, `0x141cdd028`, and `0x141cdcd50`, and destructor paths.
- No Stock Exchange handler, DB schema, stored procedure, or business rule was changed. No C# build, packet replay, DB integration test, or live-client test was performed.

## 67. Traced the nested SellBtn action to UserSellItem and SalesTableBtn to UserSellList

### Nested SellBtn -> Ment1 -> command 10

- The SellBtn component's secondary subobject at outer-object offset `+0x7a0` has vptr `0x141cdcf38`, installed by the parent constructor `0x1401b1450` at `0x1401b1661`. Its vtable slot `+0x28` is the qword at `0x141cdcf60`, which points to `0x1401a98d0`.
- `0x1401a98d0` is the nested UI-name event dispatcher for this SellBtn component. It adjusts RCX back by 8 bytes to the component at outer offset `+0x798`, and its branch at `0x1401a9af2` compares the seven-byte event name against the exact `SellBtn` string at `0x141cd2698`.
- On that branch, it resolves the child named `Ment1` (string at `0x141cd0bcc`, length 5) and builds a callback registration descriptor containing function pointer `0x1401abf40`. It passes the descriptor and the resolved child event object to registration helper `0x1401a81f0`.
- Callback `0x1401abf40` reads three values from its component state at offsets `+0x298`, `+0x29c`, and `+0x2a0`; checks the local readiness/pending guards; logs the exact diagnostic key `request_StockExchangeSystem_UserSellItem (%d)(%d)(%d)` (string at `0x141cddc78`); and calls native serializer `0x140758a40` with those three values.
- Serializer `0x140758a40` is the already-identified command-10 `UserSellItem` serializer. This establishes the concrete nested UI action path: SellBtn event -> resolve Ment1 -> register `0x1401abf40` -> command 10. It also explains why the root SellBtn receiver's `0x1401a8860` method is UI/form initialization rather than the packet sender itself.

### SalesTableBtn -> UserSellList request

- The root event dispatcher branch at `0x1401b4127` resolves `SalesTableBtn`, invokes the receiver at outer-object offset `+0x350`, and its constructed vptr resolves slot `+0x10` to `0x1401aced0`.
- After its UI child setup loop, `0x1401aced0` obtains the current client context through `0x1401bcca0` and directly calls `0x1401bd160` at `0x1401ad1a4`–`0x1401ad1ac`.
- `0x1401bd160` is the parameterless `UserSellList` request path (command 14) already documented in Section 57. Therefore SalesTableBtn triggers the user's sell-list fetch; it is not the UserSellCancel command.
- Keep the distinct `CancleBtn` path separate. Its confirmation/action route is handled by the other branch and must not be conflated with SalesTableBtn.

### SellBtn / command mapping now supported

| UI stage | Native path | Proven effect |
|---|---|---|
| Root SellBtn event | `0x1401b3f40` -> receiver `outer + 0x798` -> `0x1401a8860` | Initializes the sell form/component |
| Nested SellBtn event | `0x1401a98d0` -> resolves `Ment1` -> registers `0x1401abf40` | Connects the actual form action |
| Ment1 action | `0x1401abf40` -> `0x140758a40` | Sends UserSellItem, command 10 |
| SalesTableBtn event | `0x1401b3f40` -> receiver `outer + 0x350` -> `0x1401aced0` -> `0x1401bd160` | Requests UserSellList, command 14 |

### Implementation implications

- The earlier concern that SellBtn had no command-10 path is resolved: the path is nested, and the packet sender is attached to `Ment1`, not directly to the root SellBtn receiver.
- The exact command-10 three-value order remains the previously established order from the callback state and serializer: `+0x2a0` (arg0), `+0x29c` (arg1), `+0x298` (arg2). Do not rename these values as item/price/quantity until the UI data producers and serializer field meanings are proven.
- SalesTableBtn's command-14 fetch is distinct from the CancleBtn command-18 cancellation path and from the command-16 finish-list fetch.

### Verification and limits

- Rechecked constructor-installed vptr `0x141cdcf38`, its slot target `0x1401a98d0`, the SellBtn event comparison, Ment1 child lookup and callback registration, the command-10 callback/serializer callsite, and the SalesTableBtn command-14 callsite.
- No Stock Exchange handler, DB schema, stored procedure, or business rule was changed. No C# build, packet replay, DB integration test, or live-client test was performed.

## 68. Corrected button-name collision: SalesTableBtn is not ExpirationBtn

### Exact string identity

- The literal at VA `0x141cdd788` is `SalesTableBtn`, not `ExpirationBtn`. The earlier Sections 60–67 incorrectly labeled this one address as ExpirationBtn; those labels have been corrected to SalesTableBtn wherever they referred to the dispatcher at `0x1401b3f40`.
- The actual `ExpirationBtn` literal is a different string at VA `0x141cdd700`. The separate item-dialog dispatcher is `0x1401ae620`; its branch at `0x1401aeb02` compares the 13-character ExpirationBtn name and reaches the direct command-18 call at `0x1401aeba3`.
- The actual `SalesTableBtn` branch is in the main Exchange dispatcher `0x1401b3f40`, at `0x1401b411e`–`0x1401b4141`. It forms receiver `outer + 0x350`, resolves slot `+0x10` to `0x1401aced0`, and that target calls `0x1401bd160` (UserSellList, command 14).

### Correct separation of the UI routes

| Button / UI context | Native path | Protocol effect |
|---|---|---|
| SellBtn (main Exchange) | `0x1401b3f40` -> sell form component; nested SellBtn -> Ment1 -> `0x1401abf40` | UserSellItem, command 10 |
| SalesTableBtn (main Exchange) | `0x1401b3f40` -> `0x1401aced0` -> `0x1401bd160` | UserSellList, command 14 |
| ExpirationBtn (sales-table item dialog) | `0x1401ae620` -> `0x1401bd2b0` | UserSellCancel, command 18; wire body carries `piece` only |
| CancleBtn (sales-table item dialog) | Separate confirmation route documented in Section 53 | UserSellCancel, command 18; same wire shape, local Boolean differs |

- This resolves the apparent conflict between Sections 54 and 67: Section 54 was referring to the real ExpirationBtn literal and its command-18 route; the later Section 67 had mistakenly assigned the SalesTableBtn branch and command-14 fetch to that name.
- Keep the two command-18 UI routes separate in client analysis, but the server cannot distinguish them from the command-18 body alone because the wrapper serializes only `piece`.

### Verification and limits

- Re-read the actual null-terminated strings at `0x141cdd700` and `0x141cdd788`; inspected the corresponding comparison/call sites in `0x1401ae620` and `0x1401b3f40`; checked the command-18 call at `0x1401aeba3` and command-14 call at `0x1401ad1ac`.
- No Stock Exchange handler, DB schema, stored procedure, or business rule was changed. No C# build, packet replay, DB integration test, or live-client test was performed.

## 69. Confirmed the CancleBtn confirmation callback and its command-18 parity with ExpirationBtn

### CancleBtn -> yes/no dialog -> UserSellCancel

- In dispatcher `0x1401ae620`, the nine-character `CancleBtn` branch compares against the exact literal at `0x141cd8748` (the client spelling is `CancleBtn`, not `CancelBtn`).
- The branch resolves the row values named `piece` (`0x141cd22cc`) and `itemNum` (`0x141cdd6f8`), then stores them at owner offsets `+0x430` and `+0x434`.
- It constructs a confirmation dialog using resource `gui\yesno.gui` and the dialog key `ExchangeCancel`. The callback descriptor contains `0x1401ae5f0`; the callback context is passed as `r15 - 8` at `0x1401aea5d`–`0x1401aea6c`.
- Confirmation callback `0x1401ae5f0` reads the saved values at its context offsets `+0x438` and `+0x43c` (equivalent to the dispatcher's original `+0x430` and `+0x434` after the -8 adjustment), obtains the client context, and tail-jumps to `0x1401bd2b0` with `piece`, `itemNum`, and Boolean false.

### ExpirationBtn -> direct UserSellCancel

- The separate 13-character `ExpirationBtn` branch compares the literal at `0x141cdd700` and reads the same named values `piece` and `itemNum`.
- It calls `0x1401bd2b0` directly at `0x1401aeba3` with `piece`, `itemNum`, and Boolean true; it does not use the `ExchangeCancel` confirmation callback.

### Server-visible equivalence

- Both paths converge on the same wrapper `0x1401bd2b0` (command 18, UserSellCancel). The wrapper serializes only the first u32, `piece`; `itemNum` and the Boolean remain local UI arguments.
- Therefore the server receives identical command-18 body structure for CancleBtn-confirmed and ExpirationBtn-direct routes. It cannot infer which UI route initiated the request from the packet body alone.
- This further supports keeping the two UI flows distinct in client documentation while implementing one command-18 server contract.

### Verification and limits

- Inspected the `CancleBtn` branch, exact `piece` / `itemNum` resource names, yes/no dialog resource and key, callback descriptor/context adjustment, callback `0x1401ae5f0`, and direct ExpirationBtn callsite `0x1401aeba3`.
- No Stock Exchange handler, DB schema, stored procedure, or business rule was changed. No C# build, packet replay, DB integration test, or live-client test was performed.

## 70. Resolved the command-10 SellingPrice and item-selection fields

### Callback context adjustment

- Nested event dispatcher `0x1401a98d0` sets `rdi = RCX` and `r15 = RCX - 8` at `0x1401a9912`–`0x1401a9915`.
- When it registers the `Ment1` callback, it stores `r15` as the callback context at `0x1401a9d2a`. Therefore callback `0x1401abf40` receives the component base at `r15`, while the event-dispatcher's UI fields accessed through `rdi` are eight bytes later. This adjustment is essential to interpreting the request fields correctly.

### Third command-10 argument is SellingPrice

- The sell-form UI uses the exact control key `SellingPrice` at `0x141cdd268`.
- In the nested `SellBtn` branch, the handler reads/parses the price text, converts it to an integer through the numeric parser at `0x141c67320`, stores the result at `rdi + 0x290` (`0x1401a9bbf`), and checks it against the configured minimum/maximum fields at `rdi + 0x280` and `rdi + 0x284`.
- Because callback base `r15 = rdi - 8`, the stored price is exactly callback field `r15 + 0x298`. The callback reads that field as its third request argument. This resolves the third command-10 u32 as the entered SellingPrice, rather than an unknown reserved value.

### Second argument is itemNum

- The selected-item handler `0x1401aa7f0` receives the same callback base `r15`, selects a 24-byte row from the component's item vector, and copies the row's first dword to `r15 + 0x29c` at `0x1401aa879`–`0x1401aa87d`.
- It uses that same first dword for the item-description lookup and the DetailInfo request at `0x1401aaa82`–`0x1401aaa91`. This establishes the second command-10 argument (`r15 + 0x29c`) as the selected `itemNum`.

### First argument: inventory-entry qword, semantic name still open

- The selected-item handler copies the qword at row offset `+0x10` into `r15 + 0x2a0` at `0x1401aa884`–`0x1401aa889`. The command-10 callback sends the low u32 of this field as argument one.
- The 24-byte row is assembled by `0x1401a93d0`: it matches an inventory entry by its dword at the position used as `itemNum`, copies a 16-byte metadata record into the first 16 bytes, and copies the qword immediately preceding that inventory entry's `itemNum` dword into row offset `+0x10`.
- This makes the first request field an inventory-entry instance/key candidate. The native evidence examined so far does not prove its canonical server-side name or whether it is exactly the same identifier called `piece` in other UI paths; keep it as `uniqueNumLow32` in protocol notes until the identity join is proven.

### Command-10 body contract now established at the UI boundary

| Wire argument | Native source | Interpretation |
|---|---|---|
| arg0 (u32) | low 32 bits of `r15 + 0x2a0` | inventory-entry qword/key candidate |
| arg1 (u32) | `r15 + 0x29c` | selected itemNum |
| arg2 (u32) | `r15 + 0x298` = `rdi + 0x290` | parsed SellingPrice |

- The command-10 serializer remains `0x140758a40`; this section resolves the UI producers and field meanings without inventing a DB column mapping.
- No DB schema or stored procedure has been designed from the old 2021 database. The next evidence target is the exact identity/type of the inventory-entry qword and the corresponding R188607 server-side item model.

### Verification and limits

- Rechecked the adjusted `this` pointers, callback descriptor context, SellingPrice parser/store and min/max comparisons, selected-item row extraction, inventory-row construction, and command-10 callback register order.
- No Stock Exchange handler, DB schema, stored procedure, or business rule was changed. No C# build, packet replay, DB integration test, or live-client test was performed.

## 71. Inventory-key provenance for command-10 arg0

### Inventory cache record layout used by the sell form

- `0x14074cc30` obtains the player's cached inventory object from the player structure at offset `+0x97f8`. Its item-entry vector uses a `0x28`-byte record stride.
- `0x140e0c390` copies those `0x28`-byte records into the temporary vector consumed by the Stock Exchange sell-form builder.
- In `0x1401a93d0`, the loop advances by `0x28` bytes. It addresses each record's dword at offset `+0x08` as the item-number key for matching against the other item metadata collection, while retaining the qword at record offset `+0x00`.
- When a match is found, it creates the Stock Exchange row by copying the matched 16-byte metadata record into row offsets `+0x00..+0x0f`, then copying the inventory record's leading qword into row offset `+0x10`.
- The selected-item handler later copies that row qword to component state `+0x2a0`, and command-10 callback sends its low 32 bits as arg0.

### Safe conclusion

- Command-10 arg0 originates from the leading qword of a cached player-inventory record; it is not read from `tblAvatarItemDesc` and is not the selected itemNum.
- The native code establishes this as an inventory-entry key/instance candidate, but the inspected functions do not expose a canonical field name or prove equivalence with the `piece` value used by command 18/20. Keep the neutral protocol name `uniqueNumLow32` until a producer/consumer cross-reference proves the shared identity.
- This is enough to preserve the field losslessly in a new R188607 server model, but not enough to invent its SQL column name, uniqueness scope, or DB relationship.

### Verification and limits

- Rechecked the player cache accessor, `0x28`-stride copy helper, Stock Exchange inventory-row builder, selected-item extraction, and command-10 callback use.
- No Stock Exchange handler, DB schema, stored procedure, or business rule was changed. No C# build, packet replay, DB integration test, or live-client test was performed.

## 72. Traced the BuyBtn request values back to the selected 16-byte LIST row

### Ment2 callback and command 8

- The Buy callback is `0x1401b13d0`. It reads two u32 values from its callback context at offsets `+0x18` and `+0x20`, checks the pending guard at `+0x9f`, logs `request_StockExchangeSystem_UserBuyItem (%d)(%d)` (string at `0x141cddd78`), marks the request pending, and calls serializer `0x140758870` (command 8, UserBuyItem).
- Its callback descriptor is registered on the UI child named `Ment2` (string at `0x141cd0c30`) through `0x1401a81f0` at `0x1401b0f70`–`0x1401b0fa3`. The descriptor stores callback `0x1401b13d0` and the owner context pointer.

### Selected-row source

- The selected-row method `0x1401af130` receives a pointer to a 16-byte row in RDX and copies all 16 bytes into its component state at `+0x18` with `movups` at `0x1401af207`–`0x1401af20a`.
- It then reads the row's first u32 and calls `0x1401bce60` (DetailInfo, command 6) with that value at `0x1401af20e`–`0x1401af218`.
- This establishes the first two u32 values consumed by the Buy callback from the selected 16-byte row: row dword `+0x00` becomes component `+0x18`, and row dword `+0x08` becomes component `+0x20`. Row dword `+0x04` is stored at component `+0x1c` and is not read by the Buy callback. The first dword is independently confirmed as the DetailInfo lookup key.
- The 16-byte row's other fields remain as previously documented: row `+0x08` feeds the item-description lookup, and row `+0x0c` feeds numeric formatting. Do not assign a semantic name to row `+0x04`; it is not one of the two BuyBtn wire arguments.

### Buy request contract at the client boundary

| Wire argument | Current proven source | Safe label |
|---|---|---|
| arg0 (u32) | selected LIST row dword `+0x00`; also sent as DetailInfo key | `listRowKey` |
| arg1 (u32) | selected LIST row dword `+0x08`; used for item-description lookup | `itemNum` lookup key |

- The same-object join is confirmed by the adjusted-this and constructor/vtable chain documented in Section 75.
- The 16-byte row is the client-side ListAck row, not a 2021 database row. Its dwords at offsets `+0x00` and `+0x08` are the two values sent by command 8.

### Verification and limits

- Rechecked callback registration, callback register order, selected-row copy, DetailInfo call, and the existing 16-byte ListAck row consumer.
- No Stock Exchange handler, DB schema, stored procedure, or business rule was changed. No C# build, packet replay, DB integration test, or live-client test was performed.

## 73. BuyBtn field alignment correction: command 8 sends row dwords +0 and +8

- Re-aligning the 16-byte copy at `0x1401af20a` with the Buy callback reads at `0x1401b13e7` and `0x1401b13ed` shows the second argument is component offset `+0x20`, which corresponds to source row offset `+0x08`, not source row offset `+0x04`.
- The callback's exact reads are:
  - `+0x18` -> selected LIST row dword `+0x00` (also the DetailInfo key).
  - `+0x20` -> selected LIST row dword `+0x08` (the item-description lookup key / itemNum candidate).
- Source row dword `+0x04` lands at component offset `+0x1c` and is not read by this Buy callback. Source row dword `+0x0c` lands at component offset `+0x24`.
- Therefore the command-8 body is `command=8, listRowKey=row[0], itemNumLookupKey=row[2]`. Do not use row dword `+0x04` as Buy arg1.
- This correction supersedes the row+4 statement in the earlier draft of Section 72; Section 72's table and prose have been corrected accordingly. The same-object join is confirmed by the constructor/vtable chain in Section 75.

## 74. R188607 adapter logging updated to preserve the newly resolved request fields

### Source changes on the work branch

- `AgentServer/AgentServer.Packet/StockExchangeR188607Handle.cs` now logs command 8 using the evidence-backed labels `listRowKey` and `fdItemNum` (row dwords `+0x00` and `+0x08`).
- Command 10 now logs `uniqueNumLow32`, `fdItemNum`, and `sellingPrice` in wire order. The first field remains explicitly neutral because the native trace has not proven its canonical DB identity.
- `tools/tests/r188607_stock_exchange_protocol_acceptance.js` now asserts these named field logs in addition to the raw opcode, profile guard, frame accounting, request lengths, and no-fabricated-ACK conditions.
- The adapter remains deliberately fail-closed: it validates and logs the R188607 request contracts but does not mutate inventory, points, listings, or issue success/error ACKs. No 2021 Exchange handler or stored procedure is referenced.

### Source-level verification

- Fetched the latest handler, ClientConnection dispatch, AgentServer project file, and R188607 opcode table from the work branch and ran 12 in-memory source assertions against them: **12/12 passed**.
- This was a source-level check only. The repository's Node acceptance script was not executed, and no C# build, live client test, packet replay, or DB integration test was run.

### Current implementation boundary

- The request parser now has useful field-level observability for Buy and Sell, but a real service/DB transaction is still pending.
- Before adding persistence, the remaining protocol-critical gaps are the canonical identity of `uniqueNumLow32` and server-side business semantics for the remaining response fields. Keep those values lossless and do not fabricate a legacy DB mapping.

## 75. Proven same-object join between GetBtn row selection and the Ment2 Buy callback

### Parent and subobject identity

- The main event dispatcher `0x1401b3f40` is invoked on the secondary base at outer-object `+0x08`; its RBX therefore represents outer-object `+0x08`.
- On the GetBtn branch, the callsite at `0x1401b41f0` forms RCX as `rbx + 0x280`, which is outer-object `+0x288`, and calls `0x1401af130`.
- The parent constructor `0x1401b1450` initializes the subobject at outer-object `+0x288` with vptr `0x141cdcb70` at `0x1401b15b0`. Its vtable slot `+0x28` is `0x1401b08c0` (qword at `0x141cdcb98`).
- The `0x1401b08c0` virtual method calls `0x1401b0ad0` with the same subobject pointer. `0x1401b0ad0` registers the `Ment2` callback `0x1401b13d0` and stores that same pointer as callback context at `0x1401b0f88`. Thus the callback context is outer-object `+0x288`, not a separate guessed object.

### Row-to-wire field alignment

- `0x1401af130` receives the selected 16-byte LIST row and copies it to `this + 0x18`. Because its `this` is outer-object `+0x288`, the row is stored at outer-object `+0x2a0`.
- Buy callback `0x1401b13d0` reads callback-context offsets `+0x18` and `+0x20`. Since its context is the same outer-object `+0x288`, these are exactly the first and third dwords of the copied row:
  - callback `+0x18` = outer `+0x2a0` = row dword `+0x00`.
  - callback `+0x20` = outer `+0x2a8` = row dword `+0x08`.
- This closes the previous identity gap. Command 8 sends row dword `+0x00` (listRowKey / DetailInfo key) and row dword `+0x08` (itemNum lookup key). Row dword `+0x04` and row dword `+0x0c` are not the two Buy request arguments.

### Result

- The command-8 argument mapping in Sections 72–73 is now confirmed by a complete same-object chain: parent constructor -> secondary-base vptr -> GetBtn selection method -> copied LIST row -> Ment2 callback context -> UserBuyItem serializer.
- No further semantic alias is needed for the two wire values beyond `listRowKey` and `itemNumLookupKey`; preserve the exact u32 values.

### Verification and limits

- Rechecked the constructor's vptr assignment, vtable slot target, main dispatcher this-adjustment, GetBtn callsite, Ment2 callback registration context, selected-row copy, and Buy callback reads.
- No Stock Exchange handler, DB schema, stored procedure, or business rule was changed. No C# build, packet replay, DB integration test, or live-client test was performed.

## 76. MyPoint display is derived from two user-data keys, not directly from Account.TR

- The Stock Exchange UI control key `MyPoint` is referenced at VA `0x141cd90d0`. In the display-update path at `0x1401aff2b`, the client obtains the current user object, accesses its user-data store at offset `+0x98a8`, reads key `0x4b1`,  then reads key `0x4b2`,  adds the two returned values, converts the sum to text, and sets the MyPoint control.
- The `UserPointReceiveOK` callback at `0x1401bec90` also accesses keys `0x4b1` and `0x4b2` during its post-ACK refresh path before it removes the matching SellList row and refreshes the UI.
- This establishes the visible MyPoint value as the sum of two user-data entries, `userData[0x4b1] + userData[0x4b2]`. The client evidence examined so far does not name the individual key semantics or prove that either one is the normal `Account.TR` balance.
- For the R188607 implementation, preserve the two keys separately or integrate with the matching R188607 user-data store. Do not substitute `Account.TR` or invent a single wallet column without proving the key mapping.
- The actual persistence location and the server-side update path for these user-data keys remain unresolved; this is now a DB-integration dependency for command 20 (UserPointReceive), not a reason to reuse the 2021 Exchange schema.

### Verification and limits

- Rechecked the MyPoint UI lookup, both user-data key reads, integer addition, and the corresponding key reads in the UserPointReceiveOK callback.
- No Stock Exchange handler, DB schema, stored procedure, or business rule was changed. No C# build, packet replay, DB integration test, or live-client test was performed.

## 77. Confirmed the item-number wire field against the R188607 client resource table

- The R188607 Research repository contains `script/clientiteminfo/tblavataritemdesc.txt` (blob SHA `cf0cca0a8ff569c4d12c6db1e54141f198caa9d3`). The file is UTF-16LE; its header begins `fdItemNum,fdBillingItemID,fdType,...`.
- This confirms the client item-description lookup key used by the Exchange UI is the `fdItemNum` column, not `fdBillingItemID`.
- Consequently:
  - UserBuyItem arg1 is the selected LIST row's item-description key, `fdItemNum` (row dword `+0x08`).
  - UserSellItem arg1 is the selected inventory item's `fdItemNum` (the selected row's first dword).
- The Stock Exchange adapter log labels were updated accordingly: command 8 logs `listRowKey` + `fdItemNum`; command 10 logs `uniqueNumLow32` + `fdItemNum` + `sellingPrice`. The acceptance source checks were updated to assert these exact labels.
- This is R188607 client resource evidence from the Research repository. It is not a 2021 database schema or stored procedure, and it does not justify importing any legacy Exchange table design.

### Verification and limits

- Re-read the UTF-16LE client-resource header and fetched the updated handler and acceptance test from the work branch.
- The adapter remains parse/log-only. No Stock Exchange database schema or transaction logic was added; no C# build, Node acceptance-script execution, packet replay, DB integration test, or live-client test was performed.

## 78. Separate USERPOINT_VER2 protocol discovered as a possible MyPoint refresh dependency

- The R188607 profile crosswalk is **request raw1127 → legacy logical1924** and **ACK raw364 → legacy logical1010**. These directions are explicit in `R188607OpcodeTable.cs`; the legacy enum values are `eServer_USERPOINT_VER2_REQ=1924` and `eServer_USERPOINT_VER2_ACK=1010` in `Opcodes.cs`. The previous sentence that reversed these pairs is incorrect and is superseded here.
- Native request builder `0x14070ae80` writes internal opcode identifier `0x784` (decimal1924) into its packet object, followed by three u32 arguments. Its observed caller at `0x141404cbf` is gated by UI event value `0x193` and obtains the three values from that UI object's state. Do not call 1924 the R188607 raw wire ID: the Server profile RX crosswalk resolves raw1127 to logical1924. The client-side conversion from the internal builder identifier to raw1127 is not established by this callsite alone.
- Server routing maps inbound raw1127 to logical1924 and dispatches LobbyHandle.Handle_GetUserPoint. That handler consumes the first Int32 as the point type, calls usp_requestUserPoint(userNum,rewardGroup) for normal types, and reads pointAccumulated / pointCurrent; type2100 uses a separate UserShuInfo.fdMP path. The handler consumes only that first Int32 even though the inspected native builder appends three u32 values. The meanings or intended use of the other two request values remain open; do not silently add fields or alter this shared handler from this trace alone.
- GetUserPoint serializes logical ACK1010 as three Int32 values in order type, totlapoint, currentpoint; its last parameter is not written by this serializer. With the R188607 TX profile, logical1010 maps to raw364.
- This is separate from StockExchange outer opcode2168 / nested command20 (UserPointReceive). The observed event-0x193 request-builder caller is not identified as a StockExchange or Type47 caller and must not be relabeled as one.

### Verification and limits

- Confirmed the profile raw/logical entries, legacy enum values, native internal request-builder ID and three-u32 writes, observed caller gate/arguments, Server dispatch/handler, procedure/result-column names, and ACK serializer field order.
- The Client raw364 receive parser and point-manager update are traced in §§79 and 78A below; this does not establish a StockExchange command20 response.
- The deployed definition/existence of usp_requestUserPoint is not established by the tracked SQL payload. The isolated R188607_UserPointBalance migration/repository below is not connected to this procedure or to StockExchange command20.
- No Stock Exchange handler, DB schema, stored procedure, or business rule was changed. No C# build, packet replay, DB integration test, or live-client test was performed.

## 79. MyPoint backing object identified as CGameUserPointManagement

- The object reached from the current-user object at offset `+0x98a8` uses vtable `0x141f5a310`. Its MSVC RTTI Complete Object Locator at `0x14268a4e0` resolves to type descriptor `.?AVCGameUserPointManagement@USER@@`.
- The vtable getter at slot `+0x08` resolves a point-type key and returns the entry's two-u32 payload. The Stock Exchange MyPoint display path at `0x1401aff2b` calls this getter for keys `0x4b1` and `0x4b2`, reads the second dword from each payload, and adds them for the displayed total.
- The manager setter at vtable slot `+0x18` (`0x1416786c0`) accepts a point-type key plus two u32 values and delegates storage to `0x141678750`, which writes the two values into the entry payload. The map lookup helper `0x141678570` creates a 16-byte entry with an 8-byte payload (two u32 values).
- The existing server GetUserPoint.cs ACK field order is type, totlapoint, currentpoint. The Client raw364 receive handler 0x140793F60 reads three consecutive 4-byte values, uses the first as the key in the current-user CGameUserPointManagement map at current-user offset +0x98a8, and writes the following two u32 values as the entry's 8-byte payload. It then invokes the callback interface at manager +0x6618, vtable slot +0x21e8. This matches the Server serializer's key + two-value field order and establishes the Client map-update path.
- This does not prove that StockExchange opening requests keys 0x4b1 / 0x4b2, or that StockExchange command20 should trigger a USERPOINT_VER2 ACK. Keep outer2168 / inner20 / ACK21 separate.

### Verification and limits

- Re-read the raw364 main receive dispatch, all three 4-byte packet-reader calls, the key lookup and map payload write, callback dispatch, manager RTTI, and StockExchange MyPoint getter/key reads in the supplied Client executable.
- No Stock Exchange handler, DB schema, stored procedure, or business rule was changed. No C# build, packet replay, DB integration test, or live-client test was performed.

## 80. Added the first R188607-owned user-point persistence layer

- Added migration `database/migrations/20261220_01_r188607_user_point_balance.sql`, creating `R188607_UserPointBalance` with `fdUserNum`, `fdPointType`, `fdTotalPoint`, and `fdCurrentPoint`, plus timestamps and a composite primary key on user + point type.
- The column types are signed 32-bit integers to match the existing server `Account.UserNum` and `GetUserPoint` serializer's `int` fields. The client point manager stores the same 32-bit values.
- Added `AgentServer/AgentServer.Database/R188607UserPointRepository.cs` with parameterized text-SQL methods `TryGet`, `Upsert`, and `GetClientMyPointTotal`. The latter sums `fdCurrentPoint` for the two client MyPoint keys (`0x4B1` and `0x4B2`) using unchecked 32-bit arithmetic to match the client display.
- Added the repository to `AgentServer/AgentServer.csproj` and created `tools/tests/r188607_user_point_balance_acceptance.js`.
- This is an isolated R188607 table; it has no foreign key to an unverified account/inventory schema and does not call any 2021 Exchange procedure. It stores generic point types, not just the two currently displayed by Stock Exchange.

### Verification and limits

- Fetched the committed migration, repository, project file, ACK serializer, opcode table, and acceptance script from the work branch. Ran 15 in-memory source assertions: **15/15 passed**.
- The Node acceptance script itself has not been executed. The SQL migration has not been run against MariaDB, the C# project has not been built, and no live-client or packet replay test has been performed.
- The repository is not yet wired into StockExchange command 20 or USERPOINT_VER2_REQ. The raw364 ACK parser and point-manager update are now statically traced, but no StockExchange-originated USERPOINT_VER2 request for MyPoint keys 0x4b1 / 0x4b2 has been proven. The deployed usp_requestUserPoint contract and the two trailing request u32 values remain unresolved; do not connect this repository or trigger USERPOINT_VER2 from a Stock Exchange transaction from a Stock Exchange transaction.


## 81. Corrected address mapping for the SellBtn / ExpirationBtn dispatcher cross-reference

A re-check of the PE section mapping found an address-space mix-up in the earlier Section 63 notes. The raw file offset and VA had been treated as if they were numerically interchangeable. This section supersedes the table-address and constructor-association statements in Section 63:

- The qword containing the pointer to event-dispatch function `0x1401B3F40` is at **file offset `0x1CDC020`**, which maps through the `.rdata` section to **VA `0x141CDCC20`**. It is not at VA `0x141CDC020`.
- The adjacent entries in this function-pointer table include `0x1401B4AC0` at file offset `0x1CDC040`, `0x1401B4900` at `0x1CDC060`, `0x1401BCBD0` at `0x1CDC078`, `0x1401BCB88` at `0x1CDC080`, `0x1401B3AC0` at `0x1CDC088`, and `0x1401B32F0` at `0x1CDC090`. These are observed table entries only; their common class/interface ownership is not established by this scan.
- The constructor paths previously cited in Section 63 write pointers to **VA `0x141CDC028`** and **VA `0x141CDC018`**. Under the correct section mapping, those are different locations (file offsets `0x1CDB428` and `0x1CDB418` respectively), not the table containing `0x1401B3F40`.
- The `0x14018EC10` initializer is reached by `0x14018EAEF` after allocation of a `0x3A0` object. It initializes several subobject vptrs, including the separate `0x141CDC028` and `0x141CDC018` tables. This does **not** prove that the initialized object is the owner of the `+0x790` / `+0x348` receivers in the SellBtn / ExpirationBtn event dispatcher.
- A raw pointer scan finds `0x1401B3F40` at file offset `0x1CDC020` as a single occurrence. No direct code xref or stored pointer to the corrected table VA `0x141CDCC20` was found in the current static scan. The constructor-to-receiver same-object chain therefore remains open.

### Updated evidence boundary

- Confirmed: the exact function-pointer-table file offset, its correctly mapped VA, the listed qword targets, and the separate addresses written by the `0x14018EC10` initializer.
- Retracted: any implication that the `0x14018EC10` constructor or its `0x141CDC018/028` vptrs identify the owner of the `+0x790` and `+0x348` subobjects.
- Still unresolved: which concrete object receives `0x1401B3F40`, how its `+0x790` and `+0x348` members are initialized, and which concrete virtual targets those two vtable-slot-`+0x10` calls reach at runtime.
- No handler, database, migration, or acceptance source was changed. No C# build, DB migration execution, packet replay, or live-client test was performed as part of this trace correction.


## 82. Neighboring event-dispatch methods around the SellBtn name dispatcher

The corrected function-pointer region was inspected further to determine whether neighboring entries expose a concrete owner or constructor chain.

- The qword at file offset `0x1CDC020` points to `0x1401B3F40`, the name-based event dispatcher containing the `SellBtn` and `ExpirationBtn` string comparisons.
- Nearby entries include `0x1401B4AC0` at file offset `0x1CDC040` and `0x1401B4900` at `0x1CDC060`. The latter is a separate event-dispatch routine: it checks the same kind of object readiness field at `this+0x20`, adjusts RCX by `-8`, then dispatches on the numeric value in EDX through a local jump table. One branch invokes a virtual method at slot `+0x18` on the adjusted object. This is consistent with a neighboring event-method family, but it does not establish that the table is a vtable for the Stock Exchange owner.
- The table also contains small adjustor thunks such as `0x1401BCB88` (subtract 8 from RCX, then jump to `0x1401B3250`) and `0x1401BCBD0` (subtract 8 from RCX, then jump to `0x1401B32F0`). These show that the region includes methods adapting a subobject pointer to another implementation, but they do not identify the concrete allocation or prove that either thunk is the target of the SellBtn / ExpirationBtn calls.
- The `0x1401B3F40` pointer appears once as a raw qword in the executable. No RIP-relative code reference to the corrected table base `0x141CDCC00` or the entry address `0x141CDCC20` was found. No constructor store of either address was identified. The function-pointer region therefore cannot yet be tied to a runtime object from static references alone.
- Reinspection of `0x1401B3F40` confirms its first argument is retained as the event-owner object in RBX; it reads the owner's `+0x20` context pointer and later forms the two receiver addresses `owner+0x790` and `owner+0x348`. The indirect calls still load each receiver's first qword as a vtable pointer and invoke slot `+0x10`; the concrete slot targets remain unknown.

### Evidence boundary

- Confirmed: the neighboring numeric dispatcher, its local selector jump table, the RCX adjustment thunks, and the exact call mechanics in the two button branches.
- Not confirmed: common class identity, the runtime vptr installed on the `+0x790` / `+0x348` receivers, the concrete virtual targets, or the constructor / factory path for the owner passed to `0x1401B3F40`.
- No server handler, database schema, migration, or acceptance source was changed. No C# build, DB migration execution, packet replay, or live-client test was performed.

## 83. UserSellItem arg0 is the low 32 bits of the selected storage item's uniqueNum

- The Stock Exchange sell-inventory vector is held at UI object offsets `+0x270/+0x278`, with 24-byte destination rows. Builder `0x1401a9403` iterates 40-byte source records and materializes eligible items into those 24-byte rows. The source cache is reached through current-user cache getter `0x14074cc30`, which owns a vector with 40-byte elements at user offset `+0x97f8`.
- During row construction, the source record's first qword at offset `+0x00` is copied to destination row `+0x10`; the source dword at offset `+0x08` is copied to destination row `+0x00`. The row's remaining 12 bytes are derived item data whose full semantics are not yet assigned.
- Selection method `0x1401aa7f0` stores row dword `+0x00` into UI object `+0x29c`, and row qword `+0x10` into UI object `+0x2a0`. It resolves the item description from the first dword.
- Sell serializer `0x140758a40` reads a **dword** from UI offset `+0x2a0`, then sends it as command-10 arg0; it sends UI `+0x29c` as arg1 and UI `+0x298` as arg2. Thus command 10 is:
  - arg0: `uniqueNumLow32` (low 32 bits of the selected source qword)
  - arg1: `fdItemNum`
  - arg2: `sellingPrice`
- This source-record field order strongly matches the existing server model `UserStorageItemInfo` (`long uniqueNum`, then `int itemNum`). This model match supports the names but is not being used as a substitute for the R188607 client trace.
- The protocol truncates the 64-bit source key to 32 bits. The server must validate the submitted low32 value against the authenticated user's item records and the submitted `fdItemNum`; it must not treat the packet value as a complete 64-bit uniqueNum. Whether the client guarantees unique low32 values remains unresolved and must be checked before designing the final ownership/listing key.
- The handler log and acceptance assertion were renamed from the provisional `inventoryEntryKey` label to `uniqueNumLow32`.

### Verification and limits

- Rechecked the 40-byte source stride, 24-byte destination stride, source/destination offsets, selection stores, serializer argument order, and the server model's matching first fields. Fetched the updated handler and acceptance script from GitHub.
- The full upstream packet that populates the 40-byte source cache and the high-dword uniqueness guarantee remain unresolved. No Stock Exchange listing/ownership schema or transaction logic was added; no C# build, DB integration, packet replay, or live-client test was performed.

## 84. Stock Exchange Sell depends on the separate R188607 ItemStorage list

- The current-user object exposes an item-storage manager at offset `+0x97f8` through getter `0x14074cc30`. RTTI for its vtable resolves to `.?AVCTRItemStorageManager@ItemStorage@@`.
- That manager owns a first vector with 40-byte source records. The Stock Exchange sell-list builder `0x1401a9403` consumes those records and converts eligible entries into the 24-byte rows used by the Sell UI.
- R188607 protocol mappings are `STORAGE_ITEM_LIST_REQ` raw wire 962 → server logical 988 and `STORAGE_ITEM_LIST_ACK` raw wire 732 → server logical 993. This is a separate storage protocol dependency; it is not the StockExchange outer opcode 2168.
- The client source record's first qword and following dword align with the existing server `UserStorageItemInfo` model's `long uniqueNum` and `int itemNum`.  This is a field-order cross-check only; it does not authorize reusing a legacy database table.
- Existing server file `StorageUserCountAck.cs` is for `STORAGE_USER_COUNT_ACK`, not `STORAGE_ITEM_LIST_ACK`. It queries legacy `userstoragekeepingitem`, `userstorageitemattr`, and `usp_storage_getUserDesc`; none of those SQL dependencies are to be reused for R188607.
- Conclusion: a client-correct R188607 storage-item list source is a prerequisite for a fully working Sell flow. The server currently has a matching in-memory model, but the native R188607 storage-list ACK serializer/handler and its new database source still need implementation.

### Verification and limits

- Resolved the item-storage manager RTTI, user-object offset, 40-byte source vector, 24-byte Sell UI projection, and both storage protocol mappings from the R188607 client/profile sources.
- The exact receive parser and full wire record encoding for `STORAGE_ITEM_LIST_ACK` have not yet been traced. No legacy storage SQL was copied, and no R188607 storage DB schema was added in this step.


## 83. The event owner exposes a child-control registry, but the candidate function table is still unbound

Further disassembly around `0x1401B3F40` identified a neighboring method family that clarifies the owner layout without yet resolving its constructor:

- `0x1401B3AC0` accepts the owner in RCX and a child index in RDX. It requires the owner context pointer at `+0x20`, bounds the index to 0–9, loads a child pointer from `owner + 0x170 + index*8`, and if non-null invokes that child's vtable slot `+0x08` with EDX cleared. This is direct evidence that this method treats the owner as holding a ten-entry child-object registry beginning at `+0x170`.
- `0x1401B32F0` also checks `owner+0x20` and accesses child pointers through the same `+0x170 + index*8` layout. It resolves named UI resources through `0x1416D6E10`, then invokes methods on the resolved child objects. This is consistent with UI composition / child-control setup for the same layout family; it does not alone prove the exact runtime class identity.
- `0x1401B3B00` checks the same context pointer and uses owner fields `+0x28`, `+0x30`, and `+0x38` while resolving child UI elements and invoking their virtual methods. The repeated layout and shared resource resolver strengthen the conclusion that these routines operate on a common UI-owner structure.
- The SellBtn / ExpirationBtn name dispatcher `0x1401B3F40` uses that same owner context at `+0x20`, but its two action branches form receiver addresses `owner+0x790` and `owner+0x348` and call slot `+0x10` on those receiver objects.
- The candidate function-pointer sequence at file offset `0x1CDC020` contains `0x1401B3F40`, `0x1401B3AC0`, and `0x1401B32F0` as separate entries. However, a raw-byte scan found no stored pointer to the candidate table address `0x141CDCC20` (nor to nearby candidate bases `0x141CDCC18`, `0x141CDCC28`, or `0x141CDCC00`). No constructor store or direct code reference currently binds this sequence to the owner. It remains an unbound candidate function table, not proven to be the owner's vtable.

### Evidence boundary and next trace target

- Confirmed: a ten-entry child registry at owner offset `+0x170`, the index bounds in `0x1401B3AC0`, repeated use of the `+0x20` context pointer, and resource-based child resolution in the neighboring methods.
- Strong structural inference only: `0x1401B32F0`, `0x1401B3AC0`, `0x1401B3B00`, and `0x1401B3F40` belong to a related UI-owner method family. Exact class identity is not proven.
- Still unresolved: the allocation / constructor that creates this owner, the initialization of its `+0x790` and `+0x348` action receivers, the vptrs on those receivers, and their concrete slot-`+0x10` targets.
- Next static path: trace the named-resource resolution / child-registration chain feeding the ten-entry registry, then identify the larger owner allocation and the two action subobjects from their stores. Do not use the orphan function-pointer sequence as proof of a vtable.
- No server handler, database schema, migration, or acceptance source was changed. No C# build, DB migration execution, packet replay, or live-client test was performed.

## 85. Client-side Sell eligibility and the 24-byte row's derived attribute block

- In builder `0x1401a9403`, the source record's `fdItemNum` is looked up in the current client ItemDesc manager. The Sell projection is skipped unless the resolved ItemDesc object has dword `+0x20` equal to the literal value `3`. The code then reads a secondary pointer at object offset `+0xb0`.
- The semantic name of ItemDesc offset `+0x20` has not been proven. Do not label it `fdType`, `fdItemKind`, or any other DB column yet; the confirmed rule is only the literal numeric comparison to 3.
- For eligible items, the builder calls `0x141bcca0` and searches a separate vector of 16-byte records keyed by `fdItemNum`. If a matching record exists, its 16 bytes are copied into a temporary 16-byte buffer. The builder overwrites the first dword with `fdItemNum`, then appends the source uniqueNum qword as the destination row's final qword.
- The resulting 24-byte Sell row is therefore: `fdItemNum` (4 bytes), 12 derived bytes from the matching attribute record, and uniqueNum (8 bytes). The semantics of those 12 derived bytes remain unresolved.
- The 16-byte record width matches the R188607 client resource `script/clientiteminfo/tblavataritemdescattr.txt` (blob SHA `06b276cf6bef8458628488263779d80071c4079a`), whose columns are `fdNum`, `fdItemNum`, `fdAttr`, and `fdValue`. The in-memory lookup compares the record's first dword to `fdItemNum`, whereas the resource file places `fdItemNum` second; if this resource feeds the vector, the loader normalizes/reorders the fields. This is a candidate source for the derived block, not yet a proven mapping.
- The Sell request itself uses only row offset `+0x00` (`fdItemNum`) and row offset `+0x10` (uniqueNum low32); it does not serialize the derived 12-byte block. That block is client-side list/display/filter context, not a proven command-10 request field.

### Verification and limits

- Confirmed the literal ItemDesc offset `+0x20 == 3` gate, secondary pointer offset `+0xb0`, the 16-byte attribute-vector lookup keyed by item number, and the 24-byte row construction.
- The ItemDesc field name and the 16-byte record schema remain unknown. No server-side eligibility rule or storage-attribute DB table was added from these offsets alone.

## 86. Native ItemStorage request/ACK contract and R188607 server foundation

### Client wire contract

- Request serializer `0x14074a9d0` writes raw wire opcode `962` and exactly one uint32 argument. Call sites pass values `0` and `1`; their business meaning is not yet proven. The R188607 table maps raw `962` to server logical `988`.
- Client receive parser `0x1407a2840` handles `STORAGE_ITEM_LIST_ACK` raw wire `732`, mapped to server logical `993`. Its ACK body is:
  1. `messageCode` uint32
  2. `status` uint32
  3. `itemCount` uint32
  4. For each item: `uniqueNum` uint64, `itemNum` uint32, `dateTime` uint64, `attrCount` uint32
  5. For each attribute: `attrType` uint32, `attrValue` float32
- `messageCode=0` is the no-message path. Values 1–12 are mapped by the client to localized `ITEM_STORAGE_*` messages. `status=0` enters the normal item-list path; nonzero status takes a separate client branch.
- The client materializes each item as a 40-byte object: uniqueNum at `+0x00`, itemNum at `+0x08`, dateTime at `+0x10`, and an attribute map beginning at `+0x18`. Each attribute is keyed by uint32 type and stores a float32 value.

### Server-side changes committed

- Added migration `database/migrations/20261220_02_r188607_user_storage_items.sql` with isolated tables `R188607_UserStorageItem` and `R188607_UserStorageItemAttr`. The item table stores full 64-bit uniqueNum plus a unique per-user low32 key, itemNum, and dateTime. The attribute table stores uint32 attrType and float32 attrValue.
- The per-user unique low32 index is deliberate: command 10 sends only the low 32 bits of uniqueNum, so the server must not allow two owned items to resolve to the same submitted key.
- Added `R188607StorageItemRecord` DTOs, `R188607StorageItemRepository` (list read, low32+itemNum ownership lookup, upserts, delete), and `StorageItemListAck` serializer using the native field order and logical opcode `993`, which the profile TX map emits as raw `732`.
- Added profile-guarded raw request capture for `962` in `ClientConnection`. It validates a four-byte body, reads the mode at packet offset 2, logs observed mode 0/1, and deliberately sends no ACK until mode semantics and the storage service are ready.
- This work does not reuse the legacy `StorageUserCountAck` path or its `userstoragekeepingitem`, `userstorageitemattr`, and `usp_storage_getUserDesc` SQL dependencies.

### Verification and limits

- Fetched all new files and project/connection readbacks from the GitHub branch. Ran 23 in-memory source assertions: **23/23 passed**.
- The acceptance script was added but has not been executed. The SQL migration has not been run against MariaDB; C# has not been built; no live-client request or ACK replay has been performed.
- Request mode 0/1 semantics, status nonzero meanings, and the source of storage items/attributes in the database remain open. The ACK serializer and repository are committed foundations, not yet connected to the capture-only request handler.


## 84. Corrected button-name attribution: the +0x348 receiver belongs to SalesTableBtn, not ExpirationBtn

A direct decode of the exact string operands in `0x1401B3F40` exposes an important naming error in earlier notes. This section supersedes the attribution of the `owner+0x348` call as an ExpirationBtn action:

- At `0x1401B40EE`, the dispatcher compares the event name against the string at VA `0x141CD2698`, which decodes to **`SellBtn`**. On a match, it forms `owner+0x790` and invokes that receiver's vtable slot `+0x10` at `0x1401B4110`.
- At `0x1401B4127`, the dispatcher compares against VA `0x141CDD788`, which decodes to **`SalesTableBtn`**. On a match, it forms `owner+0x348` and invokes that receiver's vtable slot `+0x10` at `0x1401B4141`.
- The string **`ExpirationBtn`** is a different resource at VA `0x141CDD700`. It is referenced by a separate UI-control resolution path around `0x1401AE475` (13-byte resource lookup through `0x1416D6C70`) and a separate name comparison around `0x1401AEB20`. Those references do not occur in the `0x1401B3F40` SellBtn / SalesTableBtn branches.
- Therefore, the established button-to-receiver mapping is **SellBtn → owner+0x790** and **SalesTableBtn → owner+0x348**. Do not label the latter receiver as ExpirationBtn. The ExpirationBtn path is distinct and its eventual callback / request relationship still needs its own trace.
- The earlier Section 59/60/61/62/63/82/83 wording that associated the `+0x348` receiver with ExpirationBtn should be treated as superseded by this direct string-operand decode.

### Evidence boundary

- Confirmed from native string operands and branch-local address formation: the two names and their receiver offsets above.
- Not confirmed: the concrete virtual targets at either receiver's slot `+0x10`, whether SalesTableBtn triggers any Stock Exchange protocol command, or how the separate ExpirationBtn UI path connects to the Stock Exchange request wrappers.
- No server handler, database schema, migration, or acceptance source was changed. No C# build, DB migration execution, packet replay, or live-client test was performed.


## 85. Separate ExpirationBtn event path resolved to the command-18 cancel wrapper

The distinct `ExpirationBtn` branch was followed in the other UI event dispatcher, rather than inferred from the `0x1401B3F40` button branches:

- The event dispatcher begins at `0x1401AE620`. Its string comparison at `0x1401AEB20` uses VA `0x141CDD700`, the 13-byte string **`ExpirationBtn`**.
- On a match, the branch reaches `0x1401AEB9B`–`0x1401AEBA3`: it obtains the current user/context object, sets `R9B=1`, moves the two local values into `R8D` and `EDX`, then calls `0x1401BD2B0`.
- `0x1401BD2B0` is the previously traced `UserSellCancel` wrapper. Its wire serializer emits inner command **18** and only the first u32 argument (`EDX`, the local `piece` value); the second value and boolean remain local UI arguments and are not serialized.
- This closes the UI-event-to-request-wrapper path for ExpirationBtn: **ExpirationBtn → UserSellCancel wrapper `0x1401BD2B0` → inner command 18**, with the wire body carrying one u32. It does not change the earlier wire-layout finding.
- The separate `0x1401B3F40` event dispatcher has **SellBtn → owner+0x790** and **SalesTableBtn → owner+0x348**. Its `+0x348` receiver must not be conflated with ExpirationBtn. The ExpirationBtn path belongs to the distinct dispatcher at `0x1401AE620`.

### Evidence boundary

- Confirmed: the exact ExpirationBtn string comparison, branch, wrapper call target, wrapper argument registers, and command-18 serialization behavior already established for `0x1401BD2B0`.
- Not confirmed: the business meaning of the local `piece` / second argument beyond the existing client-side field use, the server-side cancel semantics, or any database key/column mapping.
- No server handler, database schema, migration, or acceptance source was changed. No C# build, DB migration execution, packet replay, or live-client test was performed.


## 86. SellBtn click registration is directly connected to UserSellItem / inner command 10

A separate native UI setup routine contains the exact `SellBtn` resource comparison and constructs the callback object used for that button. This closes the SellBtn-to-wire-request path independently of the unresolved virtual receiver in `0x1401B3F40`:

- Setup routine `0x1401A98D0` compares the resolved UI event/resource name with the exact `SellBtn` string at VA `0x141CD2698` (branch at `0x1401A9AF2`). The branch then enters the sell-button setup path.
- In that path, the routine constructs a callback descriptor containing the function pointer **`0x1401ABF40`** (stored at `0x1401A9CFC`). It passes the descriptor to registration helper **`0x1401A81F0`** with the UI owner's registration subobject at `owner+0x2A0` (call at `0x1401A9D4A`). The helper stores/creates the registration object and returns a handle retained by the setup object.
- Callback `0x1401ABF40` reads the three stored values at offsets `+0x298`, `+0x29C`, and `+0x2A0` from its callback owner, checks the pending/eligibility state, and calls native serializer **`0x140758A40`**.
- Serializer `0x140758A40` is the already traced Stock Exchange **UserSellItem** request serializer: inner command **10**, followed by three u32 arguments. The observed callback register setup supplies the stored values in the serializer's argument order.
- Therefore the native UI setup provides a direct chain: **SellBtn resource → callback descriptor targeting `0x1401ABF40` → registration helper `0x1401A81F0` → UserSellItem serializer `0x140758A40` → inner command 10**. This does not depend on guessing the virtual target of the separate SellBtn branch in `0x1401B3F40`.
- Keep the two observations distinct: `0x1401B3F40` also dispatches the name `SellBtn` to receiver `owner+0x790` via virtual slot `+0x10`; the callback-registration chain above proves the button's command-10 path, but it does not identify that receiver's virtual target or prove that both code paths are the same event layer.

### Evidence boundary

- Confirmed: SellBtn string comparison, callback descriptor target, registration helper call and owner subobject argument, callback's three stored values, and command-10 serializer target.
- Not confirmed: the semantic names of the three stored values beyond the existing positional client fields, the runtime target of the `owner+0x790` virtual call in `0x1401B3F40`, or whether that virtual call performs additional UI work before/after the registered callback.
- No server handler, database schema, migration, or acceptance source was changed. No C# build, DB migration execution, packet replay, or live-client test was performed.


## 87. SalesTableBtn remains a virtual-dispatch action; the SellBtn registration object is not its proven callback

The callback setup and constructor candidates were compared directly against the SalesTableBtn branch to avoid conflating separate UI paths:

- In `0x1401B3F40`, the SalesTableBtn name comparison is the exact 13-byte string at `0x141CDD788`. On match, the dispatcher forms `owner+0x348`, loads the qword at that address as a vptr, and calls slot `+0x10` (`0x1401B4137`–`0x1401B4141`). This is a virtual dispatch on the `owner+0x348` subobject; the target is runtime-vptr dependent.
- The SellBtn setup path in `0x1401A98D0` registers callback `0x1401ABF40` through helper `0x1401A81F0`, passing `owner+0x2A0` as the registration receiver. That is a different owner offset from SalesTableBtn's `owner+0x348` receiver. No static instruction in the examined setup path assigns the SellBtn callback descriptor to `owner+0x348`.
- The only direct code reference to the SalesTableBtn string found in the full disassembly is the comparison at `0x1401B4127`. No separate named-resource setup routine or callback descriptor targeting the SalesTableBtn receiver was identified by exact-string xref.
- Constructor candidate `0x14018EC10` is not accepted as the owner constructor: its sole direct callsite `0x14018EAEF` passes an allocated object into it; the constructor installs vptrs at offsets `0`, `+0x08`, `+0x18`, `+0x20`, and `+0x28`, and initializes sentinel fields at `+0x34C`, `+0x354`, `+0x35C`, and `+0x364`. The observed code does not establish that this object is the owner used by `0x1401B3F40`, nor that its `+0x348) address is a callback subobject. Its apparent proximity in layout is insufficient to bind the two.
- The exact button/request chain now proven for SellBtn (Section 86) cannot be transferred to SalesTableBtn. In particular, do not claim SalesTableBtn issues command 14 (UserSellList), command 16 (UserFinishList), or any other Stock Exchange command until the concrete slot-`+0x10` target is found.

### Evidence boundary and next target

- Confirmed: SalesTableBtn dispatches virtually through `owner+0x348`; SellBtn registration uses `owner+0x2A0`; the exact SalesTableBtn string has one direct code xref in the disassembly; and the examined `0x14018EC10` constructor is not linked to the event owner.
- Unresolved: the runtime vptr stored at `owner+0x348`, its slot-`+0x10` implementation, the code that initializes that subobject, and whether its action requests command 14, command 16, or another command.
- Next trace: locate the owner instance passed to `0x1401B3F40` from its event-registration callsite, then follow the write to `owner+0x348` and resolve that object's vtable slot `+0x10`. Do not infer the target from adjacent function-pointer tables.
- No server handler, database schema, migration, or acceptance source was changed. No C# build, DB migration execution, packet replay, or live-client test was performed.

## 88. Revalidated SalesTableBtn owner dispatch: no direct call edge or proven vptr initializer

A fresh full-image disassembly and raw PE cross-reference pass was performed against the stored R188607 executable `trgame_unpacked(1).exe` (50,590,720 bytes). This pass was used to test whether the SalesTableBtn virtual target can be recovered from static callsites or the previously noted adjacent function-pointer table.

- The dispatcher entry remains `0x1401B3F40`. It preserves the incoming `RCX` in `RBX`, then uses that same owner base for both named branches: `SellBtn` forms `owner+0x790` at `0x1401B40FE`; `SalesTableBtn` forms `owner+0x348` at `0x1401B4137`. Each branch loads the qword at the subobject address as a vptr and calls slot `+0x10`.
- A byte-level scan of the executable `.text` section for direct relative `CALL rel32` / `JMP rel32` instructions targeting `0x1401B3F40` found no direct call edge. The function is therefore not statically reached through an ordinary direct call in this image; its invocation is consistent with an indirect/event-dispatch path, but this scan alone does not identify the registration site.
- The qword at file offset `0x1CDC020` is the sole raw occurrence of function address `0x1401B3F40`. It is a function-pointer-table entry, not proof that the table itself is installed at `owner+0x348`.
- RIP-relative code references in `.text` to the neighboring table addresses resolve to `0x141CDC028` and `0x141CDC018` in two previously examined initialization paths (`0x140152E8B` / `0x140152E96`, and `0x14018EC39` / `0x14018EC44`). No corresponding code reference to `0x141CDC020` was found in that pass. These initializers therefore cannot be promoted to the SalesTableBtn owner constructor or its `+0x348` vptr writer.
- The function-pointer table also contains entries for `0x1401B4AC0` and `0x1401B4900` at file offsets `0x1CDC040` and `0x1CDC060`. Adjacency is not a valid basis for assigning either function to the SalesTableBtn receiver.

### Result and next trace boundary

- Reconfirmed: one dispatcher owner base is used to derive the two receiver addresses; SalesTableBtn is the `+0x348` virtual call; the target is read dynamically from that receiver's vptr.
- Negative result: no direct relative callsite to `0x1401B3F40`, and no static initializer reference establishing `0x141CDC020` as the owner or `owner+0x348` vptr.
- Still unresolved: the runtime owner instance passed to `0x1401B3F40`, the writer of its `+0x348` subobject/vptr, and the concrete slot-`+0x10` target. No Stock Exchange command (14, 16, or otherwise) is attributed to SalesTableBtn.
- No handler, database, migration, or acceptance code was changed. No C# build, database migration execution, packet replay, or live-client test was performed.

## 89. Corrected PE VA mapping for the SalesTableBtn function table; a vtable candidate is now identified

This section corrects the address conversion written in Section 88. The raw file offset and VA must not be treated as the same address.

- The qword containing function pointer `0x1401B3F40` is at **file offset `0x1CDC020`**, which maps through the PE `.rdata` section to **VA `0x141CDCC20`** (not VA `0x141CDC020`). Section 88's references to VA `0x141CDC020` are incorrect and are superseded here.
- The table entry at VA `0x141CDCC20` is `0x1401B3F40`. The neighboring entries include `0x14002F640` at VA `0x141CDCC28`, `0x141CDCC30`, and `0x141CDCC38`; `0x1401B4AC0` at `0x141CDCC40`; and `0x1401B4900` at `0x141CDCC60`.
- Two code paths install a pointer to VA `0x141CDC610` into an object subobject at offset `+0x28`: constructor-like routine `0x14019C0D0` at `0x14019C134` and routine `0x14019C2D0` at `0x14019C30A`. Since `0x141CDC610 + 0x10 = 0x141CDCC20`, the virtual slot at offset `+0x10` in that table resolves to **`0x1401B3F40`**.
- This is a concrete **candidate vtable target** for a slot-`+0x10` dispatch. It is materially stronger than inferring a target from neighboring table entries. However, the examined constructor `0x14019C0D0` is called by allocation path `0x1401527B6`–`0x1401527DB`, which allocates exactly `0x328` bytes. The `0x1401B3F40` dispatcher reads owner offsets `+0x348` and `+0x790`; therefore that particular 0x328-byte allocation cannot be asserted to be the large owner passed to `0x1401B3F40`. The shared vtable candidate does not prove shared object identity.
- The two RIP-relative references found by the earlier scan are to VA `0x141CDC620`, not `0x141CDC020`. They occur at `0x14019C129` and `0x14019C2FF`, assigning the pointer to object offset `+0x18`. They are separate from the `+0x28` pointer to `0x141CDC610` described above.

### Corrected result and remaining proof

- Confirmed: correct file-offset-to-VA mapping; the table at `0x141CDC610` has `0x1401B3F40` at slot `+0x10`; two initializer paths install that table at an object offset `+0x28`.
- Candidate only: `0x1401B3F40` is a possible slot-`+0x10` target for a class using this table.
- Not proven: that the object initialized by `0x14019C0D0` or `0x14019C2D0` is the SalesTableBtn receiver at `owner+0x348`, or that its vptr is the runtime vptr read at `0x1401B413E`.
- Next step: follow the larger owner allocation and the write to its `+0x348` subobject, then compare the runtime vptr value against `0x141CDC610`. Until that same-object link is established, do not claim the SalesTableBtn virtual target or map it to a Stock Exchange command.
- No handler, database, migration, or acceptance code was changed. No C# build, database migration execution, packet replay, or live-client test was performed.

## 90. Constructor-layout correlation and adjustor-thunk boundary for the SalesTableBtn receiver

A targeted re-read of the native disassembly around `0x140152770`, `0x14019C0D0`, `0x14019C2D0`, and the adjacent thunks establishes the following:

- Allocation path `0x1401527B6` requests exactly `0x328` bytes, zeroes that allocation, and calls constructor `0x14019C0D0` with the returned pointer as `this`.
- Constructor `0x14019C0D0` installs several interface/base vptrs at offsets `0`, `+0x08`, `+0x18`, and `+0x28`. In particular, it writes table VA `0x141CDC610` at object offset `+0x28`. That table's slot `+0x10` resolves to `0x1401B3F40`.
- The constructor then initializes embedded containers and fields through offsets at least `+0x320`; the requested allocation size is `0x328`. This is a self-contained 0x328-byte object. The `+0x28` vptr therefore cannot be directly equated with the dispatcher receiver at `owner+0x348` without a separate owner/subobject relationship.
- Constructor-like routine `0x14019C2D0` also installs the same vptr table at its own `this+0x28`, but is reached in the examined code through two adjustor thunks: `0x1401A384C` subtracts 8 from RCX; `0x1401A385C` subtracts 0x18 from RCX; both tail-jump to `0x14019C2D0`. This is evidence of multiple-inheritance/interface subobject adjustment for callers of those thunks, not proof that either adjusted object is the Stock Exchange owner.
- The direct allocation/constructor chain above creates an object whose own `+0x28) virtual slot can dispatch to `0x1401B3F40`. It does **not** prove that the SalesTableBtn receiver at `owner+0x348` points to that table; the required assignment or enclosing-object allocation has not been located.

### Result

- Confirmed: the `0x1401B3F40` table candidate is installed at `this+0x28` by two constructor paths; one path is backed by a concrete 0x328-byte allocation; two adjustor thunks alter RCX by 8 and 0x18 before entering the second constructor.
- Not proven: the allocated 0x328-byte object is embedded at `owner+0x320`, is the dispatcher owner itself, or supplies the runtime vptr loaded from `owner+0x348`.
- Next trace: identify the owner allocation/registration that receives this 0x328-byte object or stores its interface pointer, and trace the exact pointer passed as RCX to `0x1401B3F40`. The SalesTableBtn command mapping remains unresolved.
- No server handler, database schema, migration, or acceptance source was changed. No C# build, database migration execution, packet replay, or live-client test was performed.


## 91. R188607 — verify adjustor-thunk/vtable identity for the 0x328-byte object

### Evidence from native executable
- Rechecked the executable `trgame_unpacked(1).exe` and full disassembly generated from that exact file.
- The allocator dispatch at `0x140152770` selects the 0x328-byte allocation branch when its selector resolves to case value 5:
  - allocate `0x328` bytes at `0x1401527b6`;
  - zero the full `0x328` region at `0x1401527c3–0x1401527d8`;
  - call constructor `0x14019c0d0` with the allocation base as RCX at `0x1401527db`.
- Constructor `0x14019c0d0` installs its own vptrs at offsets 0, +8, +0x18 and +0x28. At `this+0x28` it writes vtable address `0x141cdc610`.
- Correct PE mapping for `0x141cdc610`: file offset `0x1cdba10`. The qword at vtable slot +0x10 is `0x1401a3858`.
- `0x1401a3858` is an adjustor thunk:
  - subtracts `0x18` from RCX;
  - tail-jumps to `0x14019c2d0`.
- The neighboring thunk `0x1401a384c` subtracts `0x8` from RCX and also tail-jumps to `0x14019c2d0`. Its pointer appears in a separate vtable region; it is not the +0x10 slot of `0x141cdc610`.
- Constructor-like routine `0x14019c2d0` installs vptrs at offsets 0, +8, +0x18 and +0x28 of its adjusted RCX. Therefore the thunk's `this-0x18` adjustment is part of a distinct interface/base-subobject layout.
- The separate table containing the `0x1401b3f40` pointer is at a different PE location (pointer qword file offset `0x1cdc020`, mapping to VA `0x141cdcc20`); it is not the `0x141cdc610` table installed by the 0x328-byte allocator branch.
- The SalesTableBtn event dispatcher still performs an indirect call through the object at `owner+0x348`, loading its vptr and invoking slot +0x10. No evidence in this trace establishes that this receiver is the 0x328-byte allocation or that its vptr is `0x141cdc610`.

### Conclusion / boundary
- The 0x328-byte object and its `0x141cdc610` interface table are now distinguished from the separate vtable region containing `0x1401b3f40`.
- The adjustor thunk proves an interface-subobject offset for the constructor-like `0x14019c2d0`; it does **not** prove a relationship to StockExchange's `owner+0x348` receiver.
- SalesTableBtn's concrete callback remains unresolved. Do not map it to Inner Command 14/16 or alter the server handler/DB until the actual receiver construction/registration or runtime callback target is proven.
- No handler, DB schema, migration, acceptance test, C# build, packet replay, or live-client test was changed/run in this section.


## 92. R188607 — distinguish generic UI factory type 0x2714 from StockExchange SalesTableBtn

### Factory dispatch evidence
- Generic UI-object lookup is `0x140151260`; it first checks the per-owner object registry and, when absent, calls allocator dispatcher `0x140152770` with the requested numeric type.
- Allocator dispatcher `0x140152770` subtracts base type `0x2710` and selects a dedicated constructor branch. Exact type `0x2714` reaches the `0x328-byte allocation branch at `0x1401527b6`, which calls `0x14019c0d0`.
- A concrete callsite for type `0x2714` exists in the separate UI event routine around `0x1401c8412–0x1401c8431`:
  - it compares the resource name `CurriculumBtn` (literal at `0x141cde6d8`);
  - requests type `0x2714` through `0x140151260`;
  - then calls `0x14019c540` on the returned object.
- This is a separate GUI path from the StockExchange event dispatcher `0x1401b3f40`. It demonstrates that the 0x328-byte/type-0x2714 object is used by at least one non-StockExchange UI control path; it does not establish that StockExchange owns or embeds it.
- In the StockExchange dispatcher, the `SalesTableBtn` branch remains the distinct indirect call at `0x1401b4141`: receiver address `owner+0x348`, vptr loaded from that address, slot `+0x10`. No observed type-0x2714 factory request is tied to this branch.
- The nearby StockExchange dispatcher branch at `0x1401b445a–0x1401b4487` requests type `0x2710`, then calls slot `+0x88` on the object at returned pointer minus `0x10`; that branch is reached through a different resource-name comparison and is not the `SalesTableBtn` branch.

### Corrected address note
- Section 91's qword mapping is consistent with Section 89: file offset `0x1cdc020` maps to VA `0x141cdcc20` under the PE `.rdata` section mapping.
- The qword at file offset `0x1cdc020` is a stored function pointer to `0x1401b3f40`; it is not, by itself, evidence of the vtable address installed at `owner+0x348`.

### Conclusion / next trace
- The type-0x2714 / 0x328-byte object is now positively associated with a separate `CurriculumBtn` construction path, not with `SalesTableBtn`.
- SalesTableBtn's receiver construction and concrete callback target remain unresolved. Continue tracing the StockExchange owner class construction/child registration and the source of its field at `+0x348`; do not infer a request opcode or change handler/DB.
- No handler, DB schema, migration, acceptance test, C# build, packet replay, or live-client test was changed/run in this section.


## 93. R188607 — SalesTableBtn callback and UserSellList request proven; Sections 89–90 corrected

This section supersedes the incorrect vtable association in Sections 89–90. The earlier analysis confused two separate .rdata tables. Re-reading the exact constructor stores and qword contents establishes the correct object chain.

### Correct vtable/object relationship
- The StockExchange owner-side interface table is 0x141cdcbf8. Constructor 0x1401b1830 writes this table pointer to this+0x08 at 0x1401b1855.
- The table qword at 0x141cdcc20 is at slot offset +0x28 from 0x141cdcbf8 and contains function pointer 0x1401b3f40. Thus 0x1401b3f40 is an owner-interface virtual method at slot +0x28, not slot +0x10 of the 0x328-byte object table.
- Inside 0x1401b3f40, RCX/owner is the secondary interface subobject at outer-object offset +0x08. The SalesTableBtn branch forms owner+0x348 at 0x1401b4137.
- The same constructor 0x1401b1830 forms this+0x350 at 0x1401b1889 and calls child constructor 0x1401ace40. Because owner is this+0x08, this is exactly the child address owner+0x348 used by the SalesTableBtn branch.
- Child constructor 0x1401ace40 installs vtable 0x141cdcd50 at the child base (0x1401ace4a–0x1401ace54). The qword at 0x141cdcd60 (vtable slot +0x10) is 0x1401aced0.
- Therefore the exact SalesTableBtn virtual call at 0x1401b4141 resolves to callback 0x1401aced0. Both the receiver construction and slot target are tied to the same owner constructor and child offset.

### Callback-to-request chain
- Callback 0x1401aced0 performs the SalesTable UI setup/materialization path. After processing the eight-entry UI collection, it sets the child state field at this+0x40 to 8, obtains the StockExchange manager through 0x1401bcca0, and calls 0x1401bd160 at 0x1401ad1a4–0x1401ad1ac.
- Request routine 0x1401bd160 checks the StockExchange manager state and pending flag +0xA3; initializes an outgoing message with outer opcode 0x878 (decimal 2168) at 0x1401bd1ce–0x1401bd1d8; writes inner selector 0x0E (decimal 14) at 0x1401bd1f8–0x1401bd205; and sends the constructed message through 0x1406e8f90 at 0x1401bd212–0x1401bd21a.
- This is the previously traced UserSellList request path. Its pending flag +0xA3 and inner selector 14 agree with the native StockExchange request map. The outgoing body for this operation is the 4-byte inner selector; no additional request fields are written by this routine.
- Proven native path: SalesTableBtn → owner vtable slot +0x28 → 0x1401b3f40 → child at owner+0x348 → child vtable slot +0x10 → 0x1401aced0 → 0x1401bd160 → outer opcode 2168 / inner command 14 (UserSellList).

### Explicit correction to earlier sections
- Sections 89–90 incorrectly stated that table 0x141cdc610 had 0x1401b3f40 at slot +0x10. This is false. The qword at 0x141cdc620 is 0x1401a3858, the adjustor thunk previously identified. The 0x328-byte/type-0x2714 object vtable and adjustor-thunk analysis are separate from the StockExchange owner and SalesTableBtn child.
- The actual owner-side table is 0x141cdcbf8, where 0x1401b3f40 is at slot +0x28. The SalesTableBtn child has its own table 0x141cdcd50, where 0x1401aced0 is at slot +0x10.
- The type-0x2714 / 0x328-byte object remains associated with the separate CurriculumBtn factory path documented in Section 92; it is not the SalesTableBtn child.

### Result / implementation boundary
- Confirmed: SalesTableBtn exact callback is 0x1401aced0; it initiates UserSellList (inner command 14) under outer raw opcode 2168.
- This closes the SalesTableBtn request mapping. It does not by itself implement or validate the server response, listing-row semantics, database operations, or GUI runtime behavior.
- No handler, DB schema, migration, or acceptance source was changed in this section. No C# build, DB migration execution, packet replay, or live-client test was performed.


## 94. R188607 — UserSellList ACK is routed into the same SalesTable child refresh method

### Receive/parser path
- ACK selector 15 is dispatched to the UserSellList ACK parser at 0x1407bbd60 (selector jump-table entry at 0x1407bb853).
- The parser reads status first. On success it reads a count and constructs a collection of 24-byte records; each record is read as four 4-byte fields, one 8-byte field, and one final 4-byte field (24-byte stride).
- After parsing, it obtains the StockExchange callback object from the receive context at +0x6618 and invokes vtable slot +0x3298 at 0x1407bbe8f–0x1407bbe9d. The target previously resolved for that slot is wrapper 0x14163c600.

### Callback-to-popup refresh path
- Wrapper 0x14163c600 calls the same StockExchange manager getter 0x1401bcca0, computes the incoming row count using a 24-byte stride, and clears manager pending flag +0xA3.
- It replaces the manager-owned SellList collection at manager+0x50 with the parsed records, then calls the child object at manager+0x350 through its vtable slot +0x20 (0x14163c6e7–0x14163c6f1).
- The SalesTable child constructor 0x1401ace40 installs vtable 0x141cdcd50. Its slot +0x20 is 0x1401ad350. This is the same child subobject constructed at outer-object+0x350 / owner+0x348 in Section 93.
- Refresh method 0x1401ad350 reads the manager SellList collection, calculates the row count from the 24-byte records, and performs the SalesTable UI materialization/update path. It references the child UI data source and iterates its item/control collection; it is not another packet serializer.
- Thus the response path rejoins the exact child that issued the request: outer opcode 2168 / command 14 request → selector 15 ACK parser → 24-byte SellList records → callback wrapper 0x14163c600 → SalesTable child vtable slot +0x20 → 0x1401ad350 refresh.

### Confirmed vs unresolved
- Confirmed: the SalesTableBtn action requests UserSellList; the corresponding selector-15 ACK supplies 24-byte rows; those rows are stored in the manager SellList collection and passed to the SalesTable child refresh method.
- Still unresolved: semantic names for the six row fields, the business meaning of each row state/value, and the full user-action rules for cancel/get/expiration. Do not label the fields as listing ID, price, quantity, expiry, or status without further native evidence.
- No handler, DB schema, migration, or acceptance source was changed. No C# build, DB migration execution, packet replay, or live-client test was performed.


## 95. R188607 — SalesTable GetBtn, CancleBtn, and ExpirationBtn request paths

### GetBtn → UserPointReceive (command 20)
- In item-action dispatcher 0x1401ae620, the resource-name comparison at 0x1401ae714–0x1401ae73a matches the six-byte literal GetBtn at 0x141cd0b44.
- The branch reads the row properties named piece (string at 0x141cd22cc) and index (string at 0x141cd0cac), converts both to u32 values, and logs request_StockExchangeSystem_UserPointReceive (%d)(%d) (literal at 0x141cdda10).
- It then calls serializer 0x140758c70 at 0x1401ae7e4–0x1401ae7f2 with edx=piece and r8d=index.
- Serializer 0x140758c70 initializes outer opcode 0x878 (2168), writes inner selector 0x14 (20), then writes piece and index as two u32 values before sending through 0x1406e8f90. The complete request body is 12 bytes: command u32 + piece u32 + index u32.
- This proves GetBtn is the UI action that issues UserPointReceive; the field names piece/index are native string/property names, not inferred labels.

### ExpirationBtn → UserSellCancel (command 18)
- In the same item-action dispatcher, the 13-byte resource name ExpirationBtn is matched at 0x1401aeb18–0x1401aeb2e.
- The branch reads piece and itemNum, then calls wrapper 0x1401bd2b0 at 0x1401aeb93–0x1401aeba3 with the two values and a true flag.
- Wrapper 0x1401bd2b0 sends outer opcode 2168 / inner command 18 and serializes only the first u32 (piece). The additional itemNum/flag values are retained as local UI state; they are not extra request-body fields.

### CancleBtn → confirmation dialog → UserSellCancel (command 18)
- The resource name at 0x141cd8748 is CancleBtn (the Client resource spelling), matched in the branch at 0x1401ae814–0x1401ae82a.
- That branch reads piece and itemNum and stores them at owner offsets +0x430 and +0x434 (0x1401ae863 and 0x1401ae89a), then builds a confirmation dialog rather than immediately sending a packet.
- The dialog callback record stores function pointer 0x1401ae5f0 at 0x1401ae9e7. The registration call at 0x1401aea5d–0x1401aea6c passes context owner-0x08. Callback 0x1401ae5f0 reads context offsets +0x438/+0x43c, which correspond to the stored owner fields +0x430/+0x434 after that -8 adjustment, and forwards them to wrapper 0x1401bd2b0.
- Therefore CancleBtn is a confirmation-gated UserSellCancel path, while ExpirationBtn invokes the same command-18 wrapper directly. Both serialize the piece value only. The semantic distinction between the two UI actions should be preserved even though they converge on the same wire command.

### ACK correlation
- Command 18 receives ACK selector 19; its callback wrapper 0x14163c710 forwards the first ACK u32 to UI method 0x1401be840, which removes the matching row from the SellList collection.
- Command 20 receives ACK selector 21; wrapper 0x14163c730 forwards the first two ACK u32 values to UI method 0x1401bec90. The UI method uses the first value to find/remove the matching SellList row; the second is included in the event log. The wrapper does not forward the third ACK u32 to that UI method.
- The precise business meaning of piece, index, and the ACK values beyond these observed data-flow roles remains unproven. Do not rename them to listing ID, payout amount, item number, or price without additional evidence.

### Implementation boundary
- Confirmed UI/request mapping: GetBtn → command 20 UserPointReceive (piece,index); ExpirationBtn → command 18 UserSellCancel (piece); CancleBtn → confirmation then command 18 UserSellCancel (piece).
- These mappings do not establish authoritative DB procedures, balance/settlement rules, ownership checks, or server-side transaction semantics. No handler, DB schema, migration, or acceptance source was changed. No C# build, DB migration execution, packet replay, or live-client test was performed.

## 96. R188607 — UserFinishList request and 20-byte FinishList ACK consumer traced

### Native request serializer path
- The FinishList UI-side object uses vtable address 0x141cdd118. Its slot +0x10 resolves to method 0x1401ac080. The constructor at 0x1401ac010 installs that vtable at its object base; a second instance/subobject is initialized with the same vtable at 0x1401accb2–0x1401accd1.
- Within method 0x1401ac080, after the eight-entry UI collection/materialization loop, the code obtains the StockExchange manager through 0x1401bcca0, checks pending flag manager+0xA2, and sets that flag before sending.
- The request builder initializes outer opcode 0x878 (decimal 2168) at 0x1401ac2c7–0x1401ac2d0, writes inner selector 0x10 (decimal 16) at 0x1401ac2f3–0x1401ac2ff, then sends through 0x1406e8f90 at 0x1401ac308–0x1401ac312.
- No request parameters are appended after the selector. The complete UserFinishList request body is exactly one u32: command 16. The native request log string at 0x141cddce0 is request_StockExchangeSystem_UserFinishLIst (Client spelling/case retained).
- This proves the native UserFinishList request method and wire format. The literal resource name RecordBtn exists in the executable string data, but this static trace did not find a direct xref from that literal to method 0x1401ac080. Do not yet state that a specific RecordBtn click is the direct caller until its event registration/callback chain is resolved.

### FinishList ACK parser and UI consumer
- ACK selector 17 dispatches to parser 0x1407bbb80. It reads a 4-byte status first; on success it reads a count and loops over records.
- Each record is parsed as five consecutive u32 values at parser addresses 0x1407bbc1c–0x1407bbc71. The parser writes the first four dwords as a 16-byte block and the fifth at record+0x10, then advances destination by 0x14 (20 bytes). This establishes the 20-byte wire-record stride and five-u32 layout.
- The parser calls receive callback slot +0x3290 at 0x1407bbcb2–0x1407bbcb9, corresponding to wrapper 0x14163c4c0.
- Wrapper 0x14163c4c0 computes count using the 20-byte stride, clears manager pending flag +0xA2, replaces manager FinishList collection at manager+0x38, and calls the UI refresh/materialization path. This agrees with FinishList collection consumer method 0x1401ac4a0: it obtains manager+0x38, calculates element count using the 20-byte stride (reciprocal multiply by 0x6666666666666667), stores the collection/count into the UI object, then refreshes the associated UI container.
- Confirmed round trip: UserFinishList request (outer 2168 / inner 16 / one u32) → FinishList ACK selector 17 → status + count + 20-byte records (five u32 each) → manager collection +0x38 → FinishList UI collection refresh.

### Field semantics / implementation boundary
- The five dwords are structurally confirmed, but their business meanings are not. The examined parser copies them without semantic transformation, and the collection refresh path consumes the collection/count rather than assigning names to individual fields. Do not label them as item number, quantity, price, timestamp, listing ID, or state yet.
- The RecordBtn literal has not yet been tied to the UserFinishList method by a proven event-dispatch chain. The next trace must resolve the control registration or runtime callback that invokes the FinishList object's vtable slot +0x10.
- No handler, DB schema, migration, or acceptance source was changed. No C# build, DB migration execution, packet replay, or live-client test was performed.

## 97. R188607 — disambiguate StockExchange "Record" label from unrelated Guild RecordBtn

- The string literal `Record` is present at file offset 0x1cdca74. Its neighboring strings/data identify the StockExchange resource cluster: `script/EventChannelRenewal/Exchange/EventChannelExchangeSell.data`, `ItemPrice`, `ItemPrice2`, `Record`, and `script/EventChannelRenewal/Exchange/EventChannelExchangeSales.data`. This supports that the word Record occurs in StockExchange ExchangeSell resource data, but it does not by itself identify a clickable control or its callback.
- The literal `RecordBtn` at file offset 0x1ee0548 is in a separate Guild UI resource cluster, adjacent to `TotalRankBtn1`, `TotalRankBtn2`, `RecordBtn2`, Guild rank labels, and Guild GUI paths. It is not safe to treat that string as a StockExchange button name.
- The `OnGoods_NewRecordBtn` literal at file offset 0x1ce7f00 is another separate goods/new-record event string and has no proven link to StockExchange UserFinishList.
- Therefore Section 96 remains valid for the UserFinishList request method (outer 2168 / inner 16) and its selector-17 ACK (20-byte records), but the exact StockExchange UI control/event that invokes the request remains unresolved. Do not call it RecordBtn based on the Guild resource literal.
- No handler, DB schema, migration, or acceptance source was changed. No C# build, DB migration execution, packet replay, or live-client test was performed.

## 98. R188607 — partial FinishList row-field data-flow from the native UI materializer

- FinishList UI row materialization is handled by method 0x1401ac500. Its third argument is used as a row index; the method multiplies it by 20 (index × 5 × 4) to address the corresponding 20-byte record in the collection at UI object +0x1e8.
- Record dword at +0x04 is loaded at 0x1401ac577 and passed to helper 0x140cc57c0. The returned object is then used while resolving the row's ItemName property (property-name literal assembled at 0x1401ac5fc–0x1401ac60a). This is strong evidence that +0x04 is an item-description lookup key and is likely the item number, but the field should remain provisionally named until the helper's exact contract is independently verified.
- Record dword at +0x08 is loaded at 0x1401ac6af, converted to text by 0x1400e7700, and assigned through the UI object's property setter at vtable slot +0x30. The property-name literal is "Item" (stack literal at 0x1401ac5a4–0x1401ac5ab). This confirms that +0x08 is displayed through the UI property named Item; it does not prove whether the value is quantity, price, or another numeric attribute.
- The difference between record dwords +0x08 and +0x0C is computed at 0x1401ac791–0x1401ac79b, converted to text, and passed to the same UI property setter. The destination property key is not conclusively resolved from this path, so retain the arithmetic as observed and do not name it as remaining quantity/price.
- In this materializer, no read of record dword +0x00 or +0x10 was observed. That does not mean those fields are unused globally; they may be used by selection, actions, or another UI path.
- Updated field-evidence table (zero-based offsets):
  - +0x00: no semantic consumer established in this materializer.
  - +0x04: item-description lookup key; likely item number, provisional.
  - +0x08: rendered as UI property "Item".
  - +0x0C: subtracted from +0x08; result rendered through another UI property whose key is unresolved.
  - +0x10: no semantic consumer established in this materializer.
- This narrows the five-u32 FinishList record without inventing business semantics. No server handler, DB schema, migration, acceptance source, build, DB test, packet replay, or live-client test was changed/run.


## 99. R188607 — FinishList ItemPrice/ItemPrice2 properties and integer-map lookup contract

### Corrected native row materializer property mapping
- Re-examining the complete row materializer 0x1401ac500 and the referenced read-only data strings resolves the two numeric display properties that Section 98 left unnamed.
- Record dword +0x08 is loaded at 0x1401ac6af, converted to text by 0x1400e7700, then assigned through the UI object's vtable slot +0x30. The property key is the native string ItemPrice, sourced from 0x141cdd658 (file offset 0x1cdca58). Therefore +0x08 is displayed as ItemPrice; this is a UI label/data-flow fact, not proof of the underlying business unit.
- The code loads +0x08 and subtracts +0x0C at 0x1401ac791–0x1401ac79b, converts the result to text, and assigns it through the same property setter. The property key is ItemPrice2, sourced from 0x141cdd668 (file offset 0x1cdca68). Therefore (+0x08 - +0x0C) is displayed as ItemPrice2.
- Correction to Section 98: its statement that +0x08 is rendered as property Item was inaccurate. Item is the child/control property used to obtain the row's nested item UI object; +0x08 is rendered as ItemPrice. The other property assignment is ItemName, not a generic Item value.

### Helper 0x140cc57c0 contract
- At 0x1401ac57f, the row's +0x04 dword is passed in EDX and a container/object is passed in RCX to helper 0x140cc57c0.
- The helper reads a tree/container sentinel from [RCX+0x20], follows node links, compares the requested EDX key against a node key at [node+0x20], and on a successful match returns the mapped pointer at [node+0x28]; on a miss it returns null. The traversal is an ordered integer-key map lookup, not a conversion or arithmetic operation.
- The returned pointer is then used to populate the nested Item UI control, while the row's +0x08 value is separately rendered as ItemPrice and the row's +0x08-minus-+0x0C result as ItemPrice2.
- This confirms +0x04 is an integer-map lookup key for the nested item UI data. The helper alone does not identify the map's domain or prove a business-level field name such as item number; retain item-map key as the safe label until the map population/owner is traced.

### Current FinishList record field map (20-byte row; five u32)
- +0x00: no semantic consumer established yet.
- +0x04: integer-key map lookup used to resolve the nested Item UI data; likely item identifier, but exact domain remains provisional.
- +0x08: displayed as ItemPrice.
- +0x0C: subtracted from +0x08; the difference is displayed as ItemPrice2.
- +0x10: no semantic consumer established yet.
- ItemPrice / ItemPrice2 are exact Client property names. They do not, by themselves, establish whether either value represents a sale price, fee, total, remainder, or another business quantity.
- The exact StockExchange GUI event/control that invokes UserFinishList remains unresolved; the unrelated Guild RecordBtn string is still excluded. No handler or DB schema change is justified by this UI-field trace alone.
- No C# build, DB migration execution, packet replay, or live-client test was performed.


## 100. R188607 — FinishList subobject/vtable layout and request-vs-refresh separation

- Re-read the native vtable at VA 0x141cdd118 directly from the executable image. Its relevant entries are +0x10 → 0x1401ac080, +0x18 → 0x1401ac430, and +0x20 → 0x1401ac4a0. This confirms these are three distinct virtual methods on the FinishList subobject, not interchangeable callbacks.
- +0x10 is the request method: it performs the pending check and sends outer 2168 / inner 16 (Section 96).
- +0x18 is a separate lifecycle/cleanup method. Its body at 0x1401ac430 performs UI/resource teardown and clears local child state; it does not serialize UserFinishList.
- +0x20 is the collection refresh method. It obtains manager+0x38, calculates the number of 20-byte rows, stores the collection/count in the UI object, then delegates to the UI container refresh path (Section 96).
- Parent constructor 0x1401acc00 initializes the FinishList subobject at parent+0x1f8 with vtable 0x141cdd118. It also initializes a separate sibling UI subobject at parent+0x3f0 with a different vtable (0x141cdca28). The +0x1f8 relationship is now structurally confirmed; it does not, by itself, identify the resource control or event that invokes virtual slot +0x10.
- The native FinishList row materializer 0x1401ac500 reads record offsets +0x04, +0x08, and +0x0C for item-map lookup / ItemPrice / ItemPrice2. No read of +0x00 or +0x10 occurs in this materializer. The refresh method at +0x20 consumes collection bounds/count, not individual record fields. This narrows where those two fields are not consumed, but does not prove they are unused elsewhere.
- A separate neighboring SalesTable row materializer (0x1401adb60 onward) uses a 24-byte stride and reads offsets +0x10 and +0x14 from its own record type. That is a distinct SellList data structure; its field accesses must not be transferred to the 20-byte FinishList record merely because both screens reuse the ItemPrice/ItemPrice2 UI property strings.
- The exact StockExchange resource event/control that invokes FinishList virtual slot +0x10 remains unresolved. No link to Guild RecordBtn is asserted. Continue by tracing the parent UI's resource binding and event-registration data rather than guessing from similarly named controls.
- No handler, DB schema, migration, or acceptance source was changed. No C# build, DB migration execution, packet replay, or live-client test was performed.


## 78A. 2026-12-23 — USERPOINT_VER2 raw/logical crosswalk and Client ACK parser correction

The earlier §78 reversed both R188607 raw/logical pairs and described the receive-side parser as untraced. The source-backed direction is:

| Client enum | R188607 raw wire | Server legacy logical | Server path |
|---|---:|---:|---|
| eServer_USERPOINT_VER2_REQ | 1127 | 1924 | ClientConnection → LobbyHandle.Handle_GetUserPoint |
| eServer_USERPOINT_VER2_ACK | 364 | 1010 | GetUserPoint serializer through TX profile → Client raw364 receive handler |

Crosswalk provenance: R188607OpcodeTable.cs stores RawWire and Logical separately; Opcodes.cs declares logical request1924 / ACK1010. Do not reverse those columns.

### Client request side

- Client internal request builder 0x14070AE80 writes internal identifier 0x784 (decimal1924) into its packet object, then appends three u32 arguments.
- The observed caller 0x141404CBF is gated by UI event value 0x193; its arguments are read from that object's fields. This is a concrete request-builder caller, but its UI owner is not identified as StockExchange or Type47.
- The Server profile RX crosswalk expects raw1127 to become logical1924. The internal builder identifier alone does not prove the precise Client send-side conversion to raw1127.
- Server Handle_GetUserPoint reads one Int32 (the point type) and uses usp_requestUserPoint to obtain pointAccumulated / pointCurrent; the inspected native builder appends three u32 values. The two trailing request values remain unresolved.

### ACK receive/update side

- The R188607 main receive dispatcher routes raw364 to handler 0x140793F60.
- That handler calls packet-reader 0x1402DF230 three times with r8d=4, reading three consecutive u32 values.
- The first value is used as the point-type key in the current-user CGameUserPointManagement object reached through current-user offset +0x98a8.
- On a matching entry, the following two u32 values are written together as the entry's 8-byte payload at entry +0x08.
- The handler invokes the callback interface at CNetClientManager+0x6618, vtable slot +0x21e8. RTTI identifies the backing type as CGameUserPointManagement (.?AVCGameUserPointManagement@USER@@).
- This confirms the Client raw364 parser's point-manager update path and matches the Server ACK serializer order type, totlapoint, currentpoint. Callback UI presentation and live Client behavior are not established by this static trace.

### StockExchange dependency boundary

- StockExchange MyPoint display at 0x1401AFF2B reads current values for point-type keys 0x4b1 and 0x4b2 from the same manager and sums the second dword of each payload.
- No StockExchange-originated USERPOINT_VER2 request for keys 0x4b1 / 0x4b2 is proven. The observed event-0x193 caller is not assigned to the StockExchange UI.
- StockExchange GetBtn → outer2168 / command20 (UserPointReceive) remains a distinct subprotocol. Its ACK selector21 and callback data-flow must not be replaced by a generic raw364 USERPOINT_VER2 ACK.
- Server LobbyHandle.requestUserPoint remains dependent on usp_requestUserPoint; the tracked repository does not provide an authoritative deployed procedure definition. The isolated R188607_UserPointBalance migration/repository is not wired into this handler or the StockExchange flow.

**Implementation decision:** no Server handler, serializer, DB repository, migration, opcode, or Client configuration changed. Keep USERPOINT_VER2 separate from StockExchange command20 until the exact StockExchange caller and data source are proven.
