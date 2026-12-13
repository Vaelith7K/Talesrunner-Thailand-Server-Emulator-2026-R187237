# R188607 Core Shop / Inventory / Avatar Dispatch Audit

Date: 2026-12-13  
Branch: `work/r187237-room-inner-opcode-compat`

## Scope

Source-level audit of the R188607 opcode manifest and AgentServer receive dispatch for core Shop, Inventory, and Avatar operations. This report distinguishes protocol routing from end-to-end feature success.

## Confirmed routes

| Feature | Client wire -> Agent logical | Receive path | Finding |
|---|---:|---|---|
| Inventory bag | 94 -> 80 | `ClientConnection` -> `ItemHandle.Handle_GetAvatarItems` | Handler exists |
| Item list | 1081 -> 799 | `ClientConnection` -> `ItemHandle.Handle_GetAvatarItemList` | Handler exists |
| Avatar lock save | 487 -> 592 | `ClientConnection` -> `AvatarLock.Handle_AvatarLock_Save` | Handler and DB procedure call exist |
| Avatar lock load | 2000 -> 767 | `ClientConnection` -> `AvatarLock.Handle_AvatarLock_Load` | Handler and DB procedure call exist |
| Shop category | 1689 -> 1292 | `ClientConnection` -> `ShopHandle.Handle_GetShopCategoryList` | Handler exists |
| Shop purchase | 1693 -> 142 | `ClientConnection` -> `ShopHandle.Handle_BuyItem` | Handler and `usp_shopBuyProductItemDescNum_New` call exist |

The matching response rows are present in `R188607OpcodeTable.cs`: bag ACK 1843 -> 1435, item-list ACK 1425 -> 530, shop category ACK 914 -> 971, and purchase ACK 963 -> 656.

## Confirmed incomplete paths

### Wishlist

The request dispatches to `UnknownHandle.Handle_FFCF01`, which sends `UnknownPacket3`. That packet writes the Wishlist ACK opcode followed by a constant `0L`. This is a placeholder response, not evidence that the wishlist is loaded or persisted. Do not count Wishlist as a completed Shop feature.

### Use Item by Button

The R188607 manifest maps wire 2064 -> logical 1121 (`eServer_USE_ITEM_BY_BUTTON_REQ`). `Opcodes.cs` contains logical 1121 and the ACK enum 1280, but `ClientConnection` has no dedicated receive case and no validated handler has been found. The old R186937 comparison server also lacked this handler. The request body and expected result semantics must be established from Client-side serialization / packet captures before implementation. No guessed ACK or item mutation should be added.

## Verification boundary

- This is a source/manifest/dispatch audit only.
- The static acceptance runner was extended to pin the core mappings, receive routes, Wishlist placeholder status, and UseItemByButton gap.
- The acceptance runner has not been executed in a local checkout in this environment.
- No Release build, database purchase, inventory mutation, or live R188607 Client test has been performed.
- A correct route does not prove stored-procedure success, correct item grants, currency deduction, or client UI behavior.
