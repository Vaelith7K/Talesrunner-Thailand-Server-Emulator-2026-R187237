# R188607 Inventory: Item Cube Store and Equip/Unequip Route Audit

Date: 2026-12-13  
Branch: `work/r187237-room-inner-opcode-compat`

## Scope carried forward

The prior Inventory checkpoint identified exactly two owner-reported bugs to keep in scope: Item Cube **Store** and Equip/Unequip. Cube Receive, Bag, Item Detail, Costume Bookmark, Experience/Level, and Avatar Appearance were owner-PASS paths and must not be changed without concrete regression evidence. Player-to-player Trade is not applicable to this product.

The previous bug round already contains code-side mitigations in this branch. This increment checks that they remain connected to the R188607 profile; it does not claim a new live fix.

## R188607 protocol routes

| Function | Wire -> logical | Dispatch |
|---|---:|---|
| Cube info | 525 -> 610 | `CubeHandle.Handle_CubeCheck` |
| Cube open | 1295 -> 1470 | `CubeHandle.Handle_CubeOpen` |
| Cube accept/store/receive | 265 -> 890 | `CubeHandle.Handle_CubeItemAccept` |
| Storage list request | 962 -> 988 | `MyRoomHandle.Handle_GetStorageItemList` |
| Storage list ACK | 732 -> 993 | `Myroom_GetStorageKeepingList` / gift-list serializer |
| Equip/Unequip | 51 -> 1956 | `MyRoomHandle.Handle_ItemOnOff` |
| Equip/Unequip ACK | 1381 -> 1408 | `ITEM_ONOFF_ACK` |

Important profile distinction: R188607's storage-list response uses wire **732** for logical 993. Do not carry over the R187237-only storage-list wire 2040 demand into this profile.

## Item Cube Store

The existing `CubeHandle.Handle_CubeItemAccept` validates state, cube process, item index, and storage eligibility. For Store (`num2 == 0`), it refuses `selected.count != 1` with `eCUBE_ACCEPT_RESULT_DB_ERROR` before calling `usp_itemcube_accept`. This protects the known stored-procedure failure shape in which the cube row could be deleted before the invalid-count signal.

The follow-up storage list is generated separately by `MyRoomHandle.Handle_GetStorageItemList`; the serializer stamps logical `eServer_STORAGE_ITEM_LIST_ACK`, which the R188607 TX profile maps to wire 732.

The prior R187237 live evidence showed the earlier reported disappearance was caused by the storage-list answer leaving on the wrong wire, not by the observed count-1 Store attempts. That historical R187237 evidence does not by itself prove the new R188607 profile works on the Client.

## Equip / Unequip

The R188607 request mapping reaches the same `Handle_ItemOnOff` / `ItemOnOff` path. On confirmed DB success, the server updates the account's in-memory equipment state and sends either `ITEM_ONOFF_ACK` in Lobby or `eRoom_UPDATE_ITEM_ONOFF_INFO` while in a Room.

On DB refusal, the current code returns without fabricating an equipped state or sending a success ACK. This preserves the latest code's fail-closed behavior; it does not resolve missing item ownership data (for example the previously investigated item 58018), unequip persistence scope, or the separate Room-side refusal-response question.

## Changes in this increment

- Extended `tools/tests/r188607_protocol_profile_acceptance.js` with static checks for all ten R188607 mapping rows above.
- Added checks that Cube info/open/accept route to CubeHandle, that stacked Store is rejected before the procedure call, that the storage-list serializer remains wired, and that equip/unequip publishes only the confirmed DB state.
- No production handler, serializer, stored procedure, or database object was changed.

## Verification boundary

- Source-level assertions were checked against the branch files after commit.
- The full Node acceptance runner has not been executed in a local checkout.
- No Release build or R188607 live Client test was performed.
- The current source-level route does not prove the new Client's Store UI, item persistence, or equip/unequip UI behavior.


## In-room Equip/Unequip route

The in-room success path is also connected in source:

1. AgentServer constructs `eRoom_UPDATE_ITEM_ONOFF_INFO` with the user's session, current room ID, item/type/position/state, both item records, and the sequence byte.
2. The R188607 Room translator maps wire 1364 -> logical 1878 on receive and logical 1878 -> wire 1364 on transmit.
3. RoomServer dispatches logical `eRoom_UPDATE_ITEM_ONOFF_INFO` to `MyRoomHandle.Handle_ItemOnOff`.
4. RoomServer applies the active-item change, sends `ITEM_ONOFF_ACK` to the owner, and broadcasts the update to the room.

This proves the successful in-room update route exists at source level. It does not establish how a failed DB-side equip attempt should be acknowledged inside a Room; the current Agent refusal path deliberately sends no success-shaped response, and no Client evidence was found authorizing a new room failure packet.


## Updated ownership evidence for item 58018 (2026-12-10)

The historical 2026-11-18 refusal logs predate the Owner's later row evidence and must not be generalized to the current database state. On 2026-12-10 the Owner supplied this `tblAvatarUser` row for user 1 / item 58018: `fdNum=4, fdUserNum=1, fdItemDescNum=58018, fdCharacter=0, fdExp=0, fdExpireDateTime=NULL, fdCount=1, fdUsing=1, fdGotDateTime=2026-11-23 01:33:40`.

That row proves the item is present in `tblAvatarUser`; it does **not** prove `usp_item_On`'s ownership helper accepts it. The remaining check is the live definition and read chain: `usp_item_On` -> `usp_hasUserItem` -> `EssenAvatarItemCPKRef` / item-position mapping, plus the C# item-resolution call sites. No DB row, procedure, or ownership state is to be modified on this evidence alone. The stale source comment that attributed the current failure to a missing `tblAvatarUser` row has been corrected without changing runtime behavior.
