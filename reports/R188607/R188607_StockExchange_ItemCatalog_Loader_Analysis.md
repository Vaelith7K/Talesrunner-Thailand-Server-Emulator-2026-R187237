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

## What this adds to the implementation decision

1. The Client expects a separate catalog resource at the exact path above. It is not the legacy `ExchangeHandle` catalog or the existing item-trading system by implication.
2. The loader appears line-oriented and recognizes a `//` comment marker. The complete row grammar and field semantics remain unresolved because the referenced text resource itself is not present in the inspected executable.
3. The Client exposes validation categories for fees, item eligibility, storage, price, listing-slot limits, expiry, reset/time, and database failure. These are useful targets for later parity checks, not permission to invent rules.
4. The resource file must be obtained from the matching R188607 Client data/resource pack. The executable's path string is not the resource contents.
5. The Server still needs authoritative database schema/procedure definitions and transaction semantics before implementing listing, purchase, cancellation, proceeds collection, or point receipt.

## Safe next step

Obtain the matching `EssenStockExchangeItemInfo.txt` resource and relevant live database definitions (`SHOW CREATE TABLE` / `SHOW CREATE PROCEDURE`, or a focused dump). Then map each catalog field to the Client UI and to the Server's item/ownership model before writing handlers.

## Explicit non-changes

- No production Server code, opcode table, SQL, or configuration was changed.
- No mapping was added from raw outer opcode `2168` to legacy `2170`.
- The existing raw `2162` → logical `2170` Thank Offering mapping remains untouched.
- No Release build or live Client test was performed.
