# R188607 Stock Exchange — Client Item Catalog Loader Analysis

Date: 2026-12-13  
Target: R188607 Client `trgame_unpacked(1).exe`  
Branch: `work/r187237-room-inner-opcode-compat`

## Scope

This note extends the Stock Exchange protocol audit. It focuses on the Client-side catalog dependency named `EssenStockExchangeItemInfo.txt`. It does not implement or infer Server persistence/business rules.

## Confirmed binary evidence

### Catalog path and loader

- The Client contains the literal path:
  `script/EventChannelRenewal/Exchange/EssenStockExchangeItemInfo.txt`
  - File offset: `0x1cdd200`
  - VA: `0x141cdde00`
- A direct RIP-relative reference to this path occurs at `0x1401c09e7`.
- The referencing routine begins at `0x1401c0990`. It passes the path to helper `0x141a09570`, tests the returned status, then enters a repeated line-processing path.
- The loop calls `0x141a097d0` to obtain the next line/entry. It compares a two-character marker initialized as `0x2f2f` (ASCII `//`) through helper `0x141920f10`, then continues through parsing/record construction.
- The routine allocates and initializes a `0xF0`-byte temporary record region before handing parsed data into the next processing stage. This is an internal staging size only; it does **not** establish the catalog's serialized row width or the semantic meaning of its fields.
- A related diagnostic string exists:
  `_LoadStockExchangeItemInfo - %s`
  - File offset: `0x1cdd308`
  - VA: `0x141cddf08`
  - Referenced by a small logging wrapper at `0x141bded40`–`0x141bded76`.

### Catalog-adjacent UI and result strings

The same string pool contains the following Stock Exchange UI/result keys:

- `RequestSize`, `SearchSize`
- `StockExchangeReceive`, `StockExchangeEndTime`, `StockExchangeStartTime`, `StockExchangeExpiration`, `StockExchangeCancel`
- `FailedStockExchangeBuyMyItem`, `FailedStockExchangeExpiredItem`
- `MessageFailedStockExchangeSystem_Result_Maginot_Line`
- `MessageFailedStockExchangeSystem_Result_Invalid_Fees`
- `MessageFailedStockExchangeSystem_Result_Invalid_Item`
- `MessageFailedStockExchangeSystem_Result_RESET`
- `MessageFailedStockExchangeSystem_Result_Invalid_Storage`
- `MessageFailedStockExchangeSystem_Result_DB_Error`
- `MessageFailedStockExchangeSystemTime`
- `MessageFailedStockExchangeSystem_Result_Invalid_Price`
- `MessageFailedStockExchangeSystem_Result_MaxSlot`

These strings establish Client-visible validation/error categories, but not their numeric protocol status values or authoritative Server-side validation order.


### CSV grammar and internal catalog record

A second pass through the loader's disassembly tightens the parser evidence:

- At `0x1401c0b18`, the routine initializes a parser with the literal regular-expression pattern `(.+?),(.+?)` (R188607 VA `0x141cd18f8`). The pattern has two comma-separated capture groups, matching the two columns in the uploaded file.
- The same routine reads successive lines through `0x141a097d0` and tests for the `//` marker before sending a line through the row-processing path. The actual file begins with `//fdItemNum,fdItemName`, consistent with this comment-line handling.
- Correction from the follow-up full-function disassembly: the 20-byte-record helpers are **directly called by this loader routine**, not unrelated helpers. In the loader's local processing path, `0x1401c1200` invokes `0x1401c1560` and the surrounding insertion/sort code advances records by `0x14` bytes. Comparisons use the first 32-bit field at record offset `+0` as the sort key. This establishes a 20-byte internal record stride and a 32-bit ordering key in the loader's own work.
- The remaining 16 bytes of each 20-byte record are copied as opaque data; their semantics are not established by this disassembly. The separate `0xF0`-byte temporary item-record construction path is also present, but its fields are not fully decoded here.
- Therefore, the loader is more than a simple text-file read: it parses the two-column rows and performs per-row record construction plus an internal ordered-record operation. The exact mapping between the CSV's two captures and every field of those internal structures remains to be proven.

This establishes the parser grammar and internal processing shape, but still does not establish market eligibility, pricing, fees, expiry rules, or Server-side transaction semantics.

### Loader-owned record operations and Exchange UI resources

A further pass verified the record-helper call relationship and identified the adjacent UI resource set:

- Within `0x1401c0990` itself, the loader calls `0x1401c1560` from `0x1401c1258` and `0x1401c1200` from `0x1401c12bd`. The latter routine's insertion/sort path advances by `0x14` bytes and compares the first 32-bit field. This confirms that the 20-byte ordered-record operations belong to the loader's own function, rather than being a coincidental helper elsewhere in the executable.
- Per-row processing also constructs a `0xF0`-byte temporary region, calls `0x14008f9b0` with the regex-match object and a zero flag, then calls `0x1400d7bb0` before continuing. These calls establish a nontrivial per-row processing stage, but the exact mapping from capture groups into the resulting record fields remains unresolved.
- The Exchange resource strings identify separate UI data paths: `EventChannelExchange.data`, `EventChannelExchangeBuy.data`, `EventChannelExchangeFinish.data`, `EventChannelExchangeSell.data`, `EventChannelExchangeSales.data`, and `EventChannelExchangeData.data`. This indicates the Client divides the Exchange UI/data into multiple views or resource modules; it is not a single Auction screen. The actual `.data` contents are not embedded as readable standalone files in the uploaded executable, so their widget definitions cannot be reconstructed from path strings alone.
- Nearby UI keys include `SellingPrice`, `StockExchangeFee`, `StockExchangeMaxPoint`, `StockExchangeMinPoint`, `StockExchangeSellCount`, `StockExchangeMaxDeliveryMinute`, `StockExchangeDeliveryTime1`, `StockExchangeDeliveryTime2`, `StockExchangeWaiting`, `StockExchangeTimeOver`, and search/sell/buy result keys. These are UI/configuration identifiers only; a string name does not establish the authoritative value or validation rule.

The useful boundary is now clearer: the Client has a multi-view Exchange UI, a dedicated catalog loader with a two-field row parser, and a separate nested protocol. The exact UI-to-catalog lookup call and the Server-side source of price/fee/eligibility values still require further tracing and database evidence.

## Actual catalog file received and parsed

The matching `EssenStockExchangeItemInfo.txt` was subsequently uploaded in this conversation and inspected in full.

- File size: 2,355,392 bytes.
- Encoding: UTF-16 little-endian (BOM `FF FE`).
- Header/comment line: `//fdItemNum,fdItemName`.
- Data rows: 57,937.
- Parsed columns: exactly two — `fdItemNum` and `fdItemName`.
- Every data row parsed successfully; no malformed rows were found.
- `fdItemNum` values are strictly ascending and unique in this file, ranging from 248 through 132288.
- There are 1,194 repeated-name groups. Names are therefore not safe identifiers; use `fdItemNum` as the catalog key.

### What the actual file proves

1. The parser's observed `//` handling is consistent with the actual file's comment/header line.
2. The catalog is an item-ID-to-display-name lookup, not a price/fee/market listing table.
3. It supplies no sale price, fee rate, expiration duration, listing-slot limit, storage rule, ownership state, or transaction status.
4. Duplicate display names exist under different item IDs, so Server-side matching must use item IDs, not localized names.
5. The catalog can support item-name resolution and UI display once the Server has independently validated item ownership/eligibility. It cannot alone define which items may be listed or how much they cost.

The actual file's full contents are conversation evidence; it is not a production Server data file and has not been copied into the repository or deployed.

## What this adds to the implementation decision

1. The Client expects a separate catalog resource at the exact path above. It is not the legacy `ExchangeHandle` catalog or the existing item-trading system by implication.
2. The row grammar is now confirmed as a comment/header followed by two CSV fields: integer item ID and quoted display name. The file is UTF-16LE.
3. The Client exposes validation/error categories for fees, item eligibility, storage, price, listing-slot limits, expiry, reset/time, and database failure. These are useful targets for later parity checks, not permission to invent rules.
4. The catalog can be used to validate item-name lookup, but the Server still needs authoritative database schema/procedure definitions and transaction semantics before implementing listing, purchase, cancellation, proceeds collection, or point receipt.

## Safe next step

Obtain authoritative live database definitions (`SHOW CREATE TABLE` / `SHOW CREATE PROCEDURE`, or a focused dump) and trace how the Client presents the item catalog and the fields returned by the Exchange list/detail responses. Then map catalog item IDs to the Server's item/ownership model before writing handlers.

## Explicit non-changes

- No production Server code, opcode table, SQL, or configuration was changed.
- The catalog file was analyzed but not deployed or copied into the repository.
- No mapping was added from raw outer opcode `2168` to legacy `2170`.
- The existing raw `2162` → logical `2170` Thank Offering mapping remains untouched.
- No Release build or live Client test was performed.
