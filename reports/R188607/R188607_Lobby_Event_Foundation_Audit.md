# R188607 Lobby Core + Lobby Event Foundation Audit

- Repository: `Vaelith7K/Talesrunner-Thailand-Server-Emulator-2026-R187237`
- Branch: `work/r187237-room-inner-opcode-compat`
- Server project/profile: R187237 Server with `ClientProfileId = "R188607"`
- Target Client: `trgame_unpacked(1).exe`
- Client size: 50,590,720 bytes
- SHA-256: `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`
- Audit date: 2026-12-13
- Scope: Lobby Core / Lobby Event entry and the Auction feature path exposed by the R188607 Client.
- This is a static source + binary inspection. No production code, SQL, or runtime configuration was changed. No Release build or live Client test was performed.

## 1. Executive result

The existing Server already has a working base Lobby/login path and several older event-related handlers. However, those handlers must not be treated as implementation of the newer **EventChannelRenewal** Lobby UI.

The R188607 Client binary contains:
- `EventChannelRenewalUI` and `script/EventChannelRenewal/Main/EventChannelRenewalUI.data`.
- An Auction System UI under `gui/lobby/Auction/AuctionMain.gui`, plus calendar and auction dialog resources.
- `Auction_System::AuctionMain` and `Auction_System::CTRAuctionSystemManager` class/type names.
- A separate `CTREventChannelRenewalAuction` event-channel minigame family.

The current Server has no R188607 RX mapping or dedicated ClientConnection route for the `eServer_EVENT_CHANNEL_*` family or the direct `eServer_AUCTION_*` Auction System family. One additional collision is confirmed: raw 2170 is named `eServer_TR_Auction_PROTOCOL` by the Client, but the current Server leaves it untranslated and dispatches logical 2170 as `eServer_THANK_OFFERING_PROTOCOL`.

**Conclusion:** Lobby Event is a real foundation gap, not merely a missing menu label. The next safe implementation increment must first recover the exact EventChannelRenewal bootstrap/request/ACK contracts and then add R188607-specific routing. Do not add guessed opcode aliases or empty ACKs.

## 2. Client binary evidence

The exact R188607 binary hash above was recomputed from the Library executable before inspection.

ASCII/resource evidence found in the binary:
- `EventChannelRenewalUI`
- `script/EventChannelRenewal/Main/EventChannelRenewalUI.data`
- `CTREventChannelRenewalManager`
- `CTREventChannelRenewalUI`
- `gui/lobby/Auction/AuctionMain.gui`
- `gui/lobby/Auction/Auction_CalendarDlg.gui`
- `Auction_System::AuctionMain`
- `Auction_System::CTRAuctionSystemManager`
- `CTREventChannelRenewalAuction`

This establishes that the Client contains both a Lobby Event renewal UI and an Auction System UI. Resource/class presence alone does not establish that the Server can serve either feature.

### 2.1 Keep the two Auction protocol families separate

The binary exposes two different families:

1. **Auction System** — the Lobby Auction UI and `Auction_System::CTRAuctionSystemManager`, with direct `eServer_AUCTION_*` protocol names such as registration, list, tender, price, history, schedule and reward/list notifications.
2. **TR Auction / EventChannelRenewal Auction** — `eServer_TR_Auction_PROTOCOL` plus `CNetClientManager::request_Auction*` methods and `CTREventChannelRenewalAuction`.

A disassembly spot-check of `CNetClientManager::request_AuctionRegist` at VA `0x140170d20` shows it constructs outer opcode `0x087A` (decimal 2170) and writes nested subcommand 10. The related attendance-result request at VA `0x14016f6c0` also constructs outer 2170 with nested subcommand 6. These are evidence for the TR Auction protocol family, **not** proof of the direct Auction System request bodies.

Do not merge these two families or treat `eServer_NICK_NAME_AUCTION_PROTOCOL` as the Auction System. The latter is a separate name-auction protocol.

## 3. Current Server routing findings

### 3.1 RX resolution and the raw 2170 collision

- `Conf.cs:201,209,228` selects R188607 and enables RX translation and broad name-matched mappings.
- `ClientConnection.cs:587-590` resolves the raw wire value through the selected profile. The R188607 raw special-route list currently contains only 824, 561, 1378 and 191 (`ClientConnection.cs:587-588,641-659`).
- `OpcodeRxResolver.Resolve` returns the original raw value when no mapping exists (`OpcodeRxResolver.cs:78-92`).
- `R188607OpcodeTable.cs:697` maps raw 2162 `eServer_THANK_OFFERING_PROTOCOL` to logical 2170. There is no mapping row for Client raw 2170 `eServer_TR_Auction_PROTOCOL`.
- `ClientConnection.cs:1867-1884` dispatches logical 2170 to the Thank Offering parser, which reads an Int32 nested protocol and skips another four bytes before dispatching Thank Offering subcommands.

Therefore, an R188607 raw 2170 TR Auction packet is not intercepted or translated by the current code; it remains 2170 and reaches the Thank Offering branch. This is a concrete protocol collision. Do not fix it by changing the legacy Thank Offering enum or by adding an unverified generic alias. A profile-specific raw interception must wait for the complete nested request/response contract.

### 3.2 EventChannelRenewal protocol family

The R188607 Client opcode manifest includes these EventChannelRenewal request/response names:

| Client raw | Client opcode name |
|---:|---|
| 726 | `eServer_EVENT_CHANNEL_USE_EVENT_PERIOD_POINT_REQ` |
| 799 | `eServer_EVENT_CHANNEL_SCHEDULE_REWARD_GET_USER_INFO_REQ` |
| 1070 | `eServer_EVENT_CHANNEL_USE_DAY_PERIOD_POINT_REQ` |
| 1227 | `eServer_EVENT_CHANNEL_GET_TEAM_LUCKYBAG_REQ` |
| 1579 | `eServer_EVENT_CHANNEL_SCHEDULE_REWARD_RECEIVE_REWARD_REQ` |
| 1797 | `eServer_EVENT_CHANNEL_GET_TEAM_LUCKYBAG_MATERIAL_REQ` |
| 1811 | `eServer_EVENT_CHANNEL_GET_USER_POINT_REQ` |
| 450 | `eServer_EVENT_CHANNEL_USE_DAY_PERIOD_POINT_ACK` |
| 748 | `eServer_EVENT_CHANNEL_GET_TEAM_LUCKYBAG_MATERIAL_ACK` |
| 927 | `eServer_EVENT_CHANNEL_SCHEDULE_REWARD_RECEIVE_REWARD_ACK` |
| 1007 | `eServer_EVENT_CHANNEL_SCHEDULE_REWARD_GET_USER_INFO_ACK` |
| 1237 | `eServer_EVENT_CHANNEL_GET_TEAM_LUCKYBAG_ACK` |
| 1277 | `eServer_EVENT_CHANNEL_GET_USER_POINT_ACK` |
| 2036 | `eServer_EVENT_CHANNEL_USE_EVENT_PERIOD_POINT_ACK` |

None of these EventChannelRenewal names has an entry in `R188607OpcodeTable.cs`; none has a dedicated raw special route in `ClientConnection.cs`. Exact Client request serializers, response parsers and field layouts remain to be disassembled before adding handlers.

### 3.3 Direct Auction System protocol family

The R188607 Client manifest also contains direct Auction System request names including:

- `eServer_AUCTION_LIST` (392)
- `eServer_AUCTION_TENDER` (558)
- `eServer_AUCTION_TENDER_COUNT` (903)
- `eServer_AUCTION_MY_TENDER_LIST` (973)
- `eServer_AUCTION_REGISTER` (1365)
- `eServer_AUCTION_SCHEDULE` (1597)
- `eServer_AUCTION_TENDER_PRICE` (1632)
- `eServer_AUCTION_REGISTER_ITEM_CHECK` (1696)
- `eServer_AUCTION_HISTORY_INFO` (1748)
- `eServer_AUCTION_REGISTER_LIST` (2057)

Related ACK/notify names are also present in the Client manifest. No direct `eServer_AUCTION_*` entry appears in the current R188607 name-matched RX table, and no Auction System request case is present in the main `ClientConnection` dispatch. The only Auction-named table entry is `eServer_NICK_NAME_AUCTION_PROTOCOL` raw 2183 → logical 2191 (`R188607OpcodeTable.cs:700`), which is not the item Auction System.

The direct Auction request serializers and ACK body parsers still need to be recovered from the R188607 executable. Do not infer their body layout from opcode names or from the separate TR Auction nested protocol.

### 3.4 What already exists, but is not the new Lobby Event UI

- Lobby Quest routing is present for the `LOBBY_QUEST` / `QUEST_EVENT_INFO_NOTIFY` family (`R188607OpcodeTable.cs:57,88,183,185,394,465,615`). It is a separate quest feature.
- `GetLobbyQuestEventNotify.cs:10-11` emits a fixed payload with four hard-coded quest values.
- `GetLobbyQuestUserInfo.cs:10-11` emits a 9-byte fill.
- `QuestEventNotify_ACK.cs:10-16` serializes the `MissionHolder.QuestEventInfo` list; `MissionHolder.cs:550-571` loads that list from `EssenQuestEventInfo`. These are Quest Event data, not the EventChannelRenewal UI catalogue.
- `CompetitionEventHandle.cs` contains Competition Event party/point/reward and Season Pass routes. `ClientConnection.cs:1948-1955` dispatches Season Channel Schedule and related Competition Event routes. This is not a general EventChannelRenewal handler.
- Event Pick Board is another separate feature and must not be used as proof that EventChannelRenewal works.

## 4. Why the Event page can remain empty

The owner-reported runtime state is that the Client reaches the main Lobby but the Event page has no content. Static inspection supports a likely Server-side gap: the new EventChannelRenewal request family is not mapped or dispatched, while the older Quest Event and Competition Event handlers serve different protocols.

This is a **source-supported hypothesis**, not a confirmed runtime root cause. The exact first request sent when opening the Event UI and the Client's expected ACK/data body have not yet been captured or fully disassembled.

## 5. Next implementation sequence

1. **Client UI entry audit:** identify the exact Lobby button/UI callback that opens `EventChannelRenewalUI`, including any local-only prerequisites and the first Server request.
2. **Bootstrap serializer/receiver audit:** recover the initial EventChannelRenewal request(s), exact body fields, expected ACK(s), response parser and Client state updates.
3. **R188607-only route design:** add explicit profile-specific raw routes for only the proven packets. Preserve R187237 behavior and the existing Thank Offering protocol.
4. **Event page minimum vertical slice:** provide the minimum valid Event list/category/schedule data required for the R188607 UI to render. Do not fabricate entries or claim the page works from an ACK alone.
5. **Auction System path:** separately reverse-engineer direct Auction System request/ACK bodies and connect its Lobby Event UI entry. Only then implement listing, bid, buyout, history, schedule and settlement using Account, Inventory and Currency transaction foundations.
6. **Runtime acceptance:** Release build, startup mapping diagnostics, capture of the Event UI open flow, UI screenshot/state confirmation, and DB validation for any persistent action.

## 6. Guardrails

- Do not confuse EventChannelRenewal with Lobby Quest, Quest Event, Event Pick Board, Competition Event or Season Channel.
- Do not confuse direct Auction System with TR Auction nested protocol or Nickname Auction.
- Do not map raw 2170 to a guessed legacy enum; it currently collides with Thank Offering logical 2170.
- Do not add empty/success ACKs without a verified body contract and state effect.
- Do not modify MyRoom, generic item on/off, Talesbook, or items 58018/58019 as part of this foundation.
- Do not use R187237 wire numbers or packet layouts as R188607 evidence.

## 7. Verification status

| Check | Result |
|---|---|
| Exact Client artifact identity/hash | Verified |
| EventChannelRenewal UI/resource presence | Verified by binary strings |
| Auction System UI/class presence | Verified by binary strings |
| TR Auction raw 2170 + nested subcommand evidence | Partially disassembled; subcommands 10 and 6 observed |
| R188607 EventChannelRenewal mappings | Confirmed absent in current name-matched table |
| R188607 direct Auction System mappings | Confirmed absent in current name-matched table |
| Raw 2170 current dispatch collision | Confirmed by resolver + dispatch source |
| Full EventChannelRenewal request/ACK layouts | Not yet verified |
| Full direct Auction System request/ACK layouts | Not yet verified |
| DB contracts and live schedule data | Not yet audited |
| Release build / live Client test | Not performed |
| Production code / SQL changes in this audit | None |

## 8. R188607 Research resource corroboration — EventChannelRenewal selection and categories

The separate R188607 Research repository was inspected at commit `3b0f4718fc57ba9b1a8ab00085fc4f95aa56654f`. It contains 5,105 tracked files under `gui3/` and `script/`; the EventChannelRenewal resources below are present in that tree. This is resource evidence, not proof that the Server has implemented their network bootstrap.

### Active resource selection

| Resource | Confirmed value | Meaning boundary |
|---|---|---|
| `script/eventchannelrenewal/main/eventchannelrenewalui.data` | `SelectIndex = "3"` | Selects entry 3 in this UI configuration. |
| UI entry 3 | `GuiName=gui2/2023_DimensionTryOut/Lobby/2023_DimensionTryOut_Main.gui`; Tab1/Tab2 point to matching 2023 DimensionTryOut GUI paths; `CoinClass=2`; `SaveIndex=2`; `RequestItem=103528`; `CollectionVersion=2`; `CollectionRefreshType=6` | These are client resource settings. They do not define the Server packet body or prove the referenced GUI files exist in the Research repository. |
| `script/eventchannelrenewal/main/eventchannelrenewallobby.data` | `SelectIndex = "3"` | Selects Lobby entry 3. |
| Lobby entry 3 | `GuiName=gui2/2023_DimensionTryOut/Lobby/2023_DimensionTryOut_Lobby.gui`; `MapClass=2`; `Incentive=1` | Client-side Lobby resource selection. |
| `script/eventchannelrenewal/eventchanneldata.data` | `StartEventChannel=false`; `SelectIndex="3"` | Preserve the literal value. Its runtime effect is unresolved; do not interpret it as a Server feature toggle without tracing the Client reader. |
| `script/eventchannelrenewal/eventchannelcategory.data` | `SelectIndex="3"` | Category set 3 is selected. |

### Selected Category set 3

The selected set contains these entries, all with `Open=true`:

| Index1 | Index2 | Class | SubClass | Data | Resource label |
|---:|---:|---:|---:|---:|---|
| 1 | 1 | 20001 | 2 | 0 | Lobby |
| 1 | 2 | 20011 | 1 | 2 | Daily Mission |
| 3 | 1 | 20016 | 1 | 4 | Season Pass |
| 3 | 2 | 20016 | 1 | 5 | Season Pass |
| 4 | 1 | 20009 | 2 | 8 | Collection |

The category names above are translated from the Korean resource labels. The numeric Class/SubClass/Data tuple is preserved exactly; these values are not opcode IDs.

### Resource coverage and implementation boundary

- The Research tree contains the EventChannelRenewal Main, Lobby, Category, Event Data, String, Exchange, Auction and other feature resource files. This confirms the Client resource family is present in the research dataset.
- The Main and Lobby resources reference `gui2/2023_DimensionTryOut/...` paths, while the Research repository tree's top-level GUI directory is `gui3/`. The referenced `gui2` assets were not confirmed by this repository-tree inspection. Do not claim that those GUI files are included in this research snapshot.
- The selected category set provides a concrete minimum resource checklist for the R188607 UI entry: Lobby, Daily Mission, Season Pass entries 4 and 5, and Collection entry 8. It does not establish which of these categories require bootstrap ACKs, nor the network order.
- The resource value `StartEventChannel=false` must be traced to its Client read/use site before assigning semantics.
- This resource evidence does not supersede the Client binary protocol audit. Exact first-open request, request serializer, ACK parser, callback and state mutation still need to be tied together before adding Server routing or response payloads.

### Updated Foundation Win decision

Keep the implementation sequence at the Lobby Event foundation boundary:

1. Trace the Client reader and UI entry path for the selected EventChannelRenewal Main/Lobby resources.
2. Identify the first actual network request emitted on opening the Event UI and recover its exact request/response contract.
3. Recover the selected Category set 3 data source and the response shape needed to populate it.
4. Add only proven R188607-specific routing and a minimum valid data-backed Lobby Event vertical slice.
5. After the Event entry renders and its bootstrap state is confirmed, proceed to dependent feature entries such as Stock Exchange and Auction.

No production Server source, opcode table, SQL, or runtime configuration was changed by this resource corroboration. No Release build or live Client test was performed.

### Binary follow-up: Category resource is read locally by the Client

The exact R188607 executable `trgame_unpacked(1).exe` was materialized from the Library and its SHA-256 was recomputed as `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`, matching the audited Client artifact.

A corrected PE section mapping and focused disassembly provide the following refinement:

- The literal path `script/EventChannelRenewal/EventChannelCategory.data` is at VA `0x141ce34f8` (file offset `0x1ce28f8`). Client code at VA `0x1401ebbee` loads this path into a local resource-path structure.
- The same function reads field keys `Index1`, `Index2`, `Class`, `SubClass`, `Data`, and `Open`; the adjacent `_LoadCategory error (%d)(%d)` string is used by this local parsing path.
- The selected Category set 3 is therefore a Client-local configuration input. It is **not evidence of a Server Category-list ACK**, and the Server must not fabricate a category response merely to mirror this file.
- The Main UI resource path `script/EventChannelRenewal/Main/EventChannelRenewalUI.data` is referenced by Client loader code at VAs `0x1401f2f99`, `0x1401f60ac`, and `0x1401fabe6`. The loader at `0x1401fabe6` reads UI settings including `CoinClass`, `DeliveryCategoryIndex`, `SeasonPassCategoryIndex`, `CollectionCategoryIndex`, `Shop2MainCategoryIndex`, `Shop2SubCategoryIndex`, `DefaultCategoryIndex`, and `DimensionCategoryIndex`.
- The Lobby resource path `script/EventChannelRenewal/Main/EventChannelRenewalLobby.data` is referenced by Client code at VA `0x1401c8d32`, confirming a separate local Lobby-resource path.
- The EventChannelData path `script/EventChannelRenewal/EventChannelData.data` is referenced at VA `0x1401e9a0d`. The same initialization path reads the `StartEventChannel` key and stores the parsed byte at global VA `0x142b04629`. A direct-code reference scan found the initialization write but did not establish a later direct read; the runtime meaning of this flag remains unresolved and must not be guessed.

This narrows the next protocol task: trace the selected EventChannelRenewal Main/Lobby initialization and identify the first actual network requests and their receivers. The local Category resource is not a Server payload contract.

The disassembly confirms separate local Main, Lobby, Category and EventChannelData configuration readers. It does **not** yet identify the first network request, the Main/Lobby response schema, or the exact state required for the Lobby page to render.

## 9. Corrected PE address mapping and expanded local-resource loader trace

The previous binary follow-up used an incorrect `.rdata` VA conversion for the Category path and its code reference. Those two addresses are superseded by the corrected values above. The correction is recorded explicitly to prevent stale disassembly coordinates from being reused.

| Client resource / field | File offset | Correct VA / code reference | Confirmed observation |
|---|---:|---:|---|
| `EventChannelCategory.data` | `0x1ce28f8` | Path VA `0x141ce34f8`; loader reference `0x1401ebbee` | Local Category resource path and field-key parsing. |
| `EventChannelRenewalUI.data` | `0x1ce34d8` | Loader references `0x1401f2f99`, `0x1401f60ac`, `0x1401fabe6` | Main UI config is parsed locally; selected settings are copied into Client state. |
| `EventChannelRenewalLobby.data` | `0x1cdda70` | Loader reference `0x1401c8d32` | Separate local Lobby config path. |
| `EventChannelData.data` | `0x1ce2618` | Loader reference `0x1401e9a0d` | Reads `StartEventChannel`; stores parsed byte at global `0x142b04629`. |

### Network-flow boundary after this pass

- The resource-loader paths above are local file/config reads. They must not be misidentified as network requests.
- `CTRNetPlayManager::openEventChannel` is present as a Client function, but the inspected function body performs channel/UI state and object setup; this pass did not establish that it emits the EventChannelRenewal bootstrap request.
- The Client opcode manifest contains EventChannel-related requests, but opcode presence alone does not identify which request fires first when the Event UI opens. No request/ACK body is promoted to a Server contract from opcode names alone.
- The first-open request remains **unresolved**. Continue by tracing the Event UI entry callback into the relevant manager send path, then match the resulting packet ID to its exact receive parser and state mutation.

## 10. EventChannelRenewal UI initialization — first confirmed outbound requests

A follow-up call-chain trace from the Main UI resource loader reaches the EventChannelRenewal UI initialization routine at VA `0x1401f28e0`. After local UI/Main/Lobby/Category resource setup, this routine issues the following outbound requests through the Client packet builder/sender:

| Order within this UI initialization path | Client opcode | Body | Condition / evidence |
|---:|---|---|---|
| 1 | `542` — `eServer_GET_AVATAR_ITEM_ONE_REQ` | One Int32, copied from UI object field `+0xe68` | Sent only when the EventChannel manager state byte at `manager+0x78` is nonzero and the loaded `RequestItem` value is positive. Main config parser reads `RequestItem` into UI field `+0xe68`; selected Research resource entry 3 sets `RequestItem=103528`. |
| 2 | `1199` — `eServer_NEW_SEASON_PASS_USER_INFO_REQ` | Empty body | Sent by the same UI initialization routine after the conditional avatar-item request. Packet builder writes opcode `0x04af` and calls the Client send routine with no payload fields. |

### Matching Client response names and callback evidence

| Request | Client ACK / failure opcode | Client callback evidence | Current boundary |
|---|---|---|---|
| 542 `GET_AVATAR_ITEM_ONE_REQ` | 691 `eServer_GET_AVATAR_ITEM_ONE_ACK` (`Wire=b36`); 1839 `eServer_GET_AVATAR_ITEM_ONE_FAILED_ACK` | `onRecvGetAvatarItemInfo[%s][%d]` is referenced from a Client callback routine at VA `0x141602f8b` (function range `0x141602ec0–0x141603c6b`). | Callback/state handling is located. The full 36-byte ACK wire structure and field semantics are not yet fully decoded. |
| 1199 `NEW_SEASON_PASS_USER_INFO_REQ` | 1330 `eServer_NEW_SEASON_PASS_USER_INFO_ACK` (`Wire=b4 b4`) | `CTRNetEventHandler::OnRecvNewSeasonPassUserInfoAck` and `OnRecvNewSeasonPassUserInfoAck` strings are referenced in Client code. Callback routine at VA `0x14163e470` receives a vector of 12-byte records, copies the records into EventChannel manager state at `manager+0xa8`, and notifies dependent Client/UI managers. | Callback-level record size/state mutation is observed; this does not by itself prove the complete network wire serialization or the meaning of each 12-byte record. |

The Client also exposes `CTRNetEventHandler::OnRecvNewSeasonPassUserRewardAck` and a separate callback routine, but that reward callback is not part of the two initial requests established above and should be traced when the Season Pass reward action is implemented.

### Interpretation and implementation consequence

- The EventChannelRenewal UI does not rely only on local Category/Main/Lobby files: it requests the selected avatar item state and New Season Pass user information during UI initialization.
- The first request is conditional. The second request is emitted unconditionally along this observed initialization path.
- The selected `RequestItem=103528` is a Client resource setting; the Server must not hardcode it as a universal value. The request body is the value loaded from the selected Main resource entry.
- The callback routines provide useful parser targets, but ACK body fields must still be traced to the receive dispatcher/serializer before implementing Server responses.
- This is the first outbound request sequence confirmed inside the EventChannelRenewal UI initialization routine, not a claim that these are the first packets sent during the entire login/session lifecycle.

No production Server code, opcode table, database, or runtime configuration was changed by this trace. Release build and live Client testing remain outstanding.

## 11. Selected EventChannelData/Main/Lobby resource values — request gating distinction

The active R188607 Research resource files were re-read directly from Research branch `main` to corroborate the values used by the Client initialization trace.

### Selected Main UI entry 3

- `SelectIndex=3`
- `GuiName=gui2/2023_DimensionTryOut/Lobby/2023_DimensionTryOut_Main.gui`
- `CoinClass=2`
- `SeasonPassCategoryIndex=-1`
- `DeliveryCategoryIndex=-1`
- `CollectionCategoryIndex=3`
- `Shop2MainCategoryIndex=2`
- `Shop2SubCategoryIndex=2`
- `DimensionCategoryIndex=5`
- `DefaultCategoryIndex=1`
- `SaveIndex=2`
- `RequestItem=103528`
- `SeasonPassVersion=2`
- `CollectionVersion=2`
- `CollectionRefreshType=6`

The Client parser reads `RequestItem` into UI object offset `+0xe68` (key lookup at VA `0x1401fae86`, store at `0x1401fae9b`). The UI initialization routine later passes this field to the conditional opcode-542 request helper.

### Selected Lobby entry 3

- `SelectIndex=3`
- `GuiName=gui2/2023_DimensionTryOut/Lobby/2023_DimensionTryOut_Lobby.gui`
- `GuideName=gui2/2022_Dimension/Lobby/2022_Dimension_Lobby_BtGuide.gui`
- `MapClass=2`
- `Incentive=1`

These remain Client-side resource values; the Research snapshot does not contain the referenced `gui2/...` GUI files under its `gui3/` tree.

### Selected EventChannelData entry 3

- `StartEventChannel=false`
- `SelectIndex=3`
- `eventChannelName=2023_DimensionTryOut`
- `ChannelRoomMode=71`
- `RoomMode=250`
- `CompetitionType=24`
- `PartyTypeMin=102`
- `PartyTypeMax=105`
- `ExchangeType=433`
- `RewardType1=305`, `RewardType2=305`, `RewardType3=305`

Preserve these numeric values as resource configuration. They are not asserted to be packet opcodes or wire-level message IDs.

### Important distinction: StartEventChannel vs manager+0x78

The Client reads `StartEventChannel` from EventChannelData and stores it at global `0x142b04629` during EventChannelData local-resource initialization. The EventChannelRenewal UI initialization path separately checks the EventChannel manager byte at `manager+0x78`, conditionally sends opcode 542 if that byte is nonzero and RequestItem is positive, then clears that manager byte before sending opcode 1199. No evidence from this pass establishes that the manager byte is the same variable as `StartEventChannel`; they must remain separate until a data-flow trace proves otherwise.

### Request helper details

- Opcode 542 helper at VA `0x140721370` builds opcode `0x021e` and appends one 32-bit integer from its `edx` argument before calling the Client send routine at `0x1406e8f90`.
- Opcode 1199 helper at VA `0x14075a410` builds opcode `0x04af` and sends the packet without appending any body fields.
- In the UI initialization caller (`0x1401f28e0`), the conditional 542 helper is called before the unconditional 1199 helper.

These findings tighten the Client-side request contract. They still do not define the Server ACK serializers or business semantics for the EventChannel feature categories.

## 12. Existing Server route audit for the two confirmed UI initialization requests

The R188607 request-to-handler path was checked in the active Server branch. Both initial requests already have opcode-table entries and receive-switch routes; this pass does not justify adding duplicate handlers.

### Request 542 — GET_AVATAR_ITEM_ONE

| Layer | Confirmed Server implementation |
|---|---|
| R188607 RX map | `R188607OpcodeTable`: raw `542` → logical `1324` (`eServer_GET_AVATAR_ITEM_ONE_REQ`). |
| RX dispatch | `ClientConnection.cs`: after `Profile.Rx.Resolve`, logical `eServer_GET_AVATAR_ITEM_ONE_REQ` routes to `ItemHandle.Handle_GetAvatarItemOne`. |
| Request body | Handler reads one little-endian Int32 item descriptor number. This matches the Client UI passing `RequestItem` as one Int32. |
| Data lookup | `ItemHandle.getAvatarItemOne` calls stored procedure `usp_getAvatarItem` with `usernum` and `itemnums`, then fills the NetItemInfo fields. |
| TX map | R188607 raw `691` → logical `587` (`eServer_GET_AVATAR_ITEM_ONE_ACK`). |
| ACK body | `GET_AVATAR_ITEM_ONE_ACK.cs` writes character u16, position u16, kind u16, itemDescNum i32, expireTime i64, gotTime i64, count i32, exp i32, hasExpireTime u8, using u8 = **36 bytes**, matching the Client opcode manifest `Wire=b36`. |

**Assessment:** This request/ACK path is already structurally aligned with the R188607 manifest and the observed Client request body. No new handler or packet serializer is needed for this part of the EventChannel UI bootstrap. Runtime DB result correctness remains dependent on the existing stored procedure and item data.

### Request 1199 — NEW_SEASON_PASS_USER_INFO

| Layer | Confirmed Server implementation |
|---|---|
| R188607 RX map | `R188607OpcodeTable`: raw `1199` → logical `1805` (`eServer_NEW_SEASON_PASS_USER_INFO_REQ`). |
| RX dispatch | `ClientConnection.cs`: logical request routes to `CompetitionEventHandle.Handle_NewSeasonPassUserInfo`. |
| Request body | Handler ignores PacketReader; Client sender emits no body fields. |
| Data lookup | `LoadNewSeasonPassRows` reads `EssenNewSeasonPass`, `UserNewSeasonPassPoint`, and `UserNewSeasonPassReward`. |
| TX map | R188607 raw `1330` → logical `1723` (`eServer_NEW_SEASON_PASS_USER_INFO_ACK`). |
| ACK sender | `NewSeasonPass_UserInfoAck` writes logical opcode 1723, then an initial i32 zero, an i32 row count, and serialized rows. |

**Compatibility assessment updated by the later Client layout trace (Section 14):** The comment cites “Wire 1323 from debug_trgame”, while the R188607 manifest maps the ACK to raw wire **1330**. The fixed header is consistent (`Wire=b4 b4` and the Server writes two Int32 header fields). The Client callback uses a 48-byte in-memory record, whose observed fixed-member offsets match the Server's packed row fields; the nested container at offset `0x20` corresponds to the Server's `subCount` and 3-byte entries. The 30-byte minimum wire row with `subCount=0` is therefore structurally consistent with the Client's 48-byte in-memory object. Keep the serializer unchanged. Remaining validation is the exact receive-side read sequence and a live Client test, particularly for nonzero subCount rows.

### Foundation decision after Server audit

- Keep the existing GET_AVATAR_ITEM_ONE route and 36-byte ACK serializer; do not duplicate or rewrite them.
- Keep the existing NEW_SEASON_PASS route and serializer in place. The fixed header and fixed row members now have a strong structural match to the R188607 Client; only the exact parser read sequence and nonzero subCount behavior remain to be confirmed.
- The two request handlers are already present in the active Server branch. The remaining work is response-body verification and the other Lobby Event bootstrap requests/categories, not adding generic placeholder handlers.
- No production source changes were made by this route audit; only this research document was extended.

### 12.1. Runtime mapping gate clarification

The R188607 narrow approval lists are empty, but the source defaults and settings reader select the broad manifest in the normal configuration:

- `Conf.ClientProfileId = "R188607"` by default.
- `Conf.EnableRxTranslation = true` and `Conf.EnableTxTranslation = true` by default.
- `Conf.EnableBroadSystemMappings = true` by default.
- `Form1.ReadSettings` preserves these defaults when the respective keys are absent; explicit `EnableRxTranslation=false`, `EnableTxTranslation=false`, or `EnableBroadSystemMappings=false` can disable the corresponding path.
- `ClientConnection` snapshots all four values through `ProtocolProfile.Create(...)` at connection construction. RX and TX use the R188607 broad test set when broad mode is true.
- `R188607BroadTestMappingSet` builds its RX/TX pairs from every non-identity entry in `R188607OpcodeTable.All`, so the 542→1324, 1199→1805, 587→691 and 1723→1330 pairs are included in that broad set.

Therefore, **the source default is configured to translate these requests and ACKs** despite the empty narrow approval lists. The deployed `Settings.ini` is not committed in this repository snapshot, so the exact runtime values on the running server cannot be proven from source alone. Check the startup log fields `ClientProfileId`, `EnableRxTranslation`, `EnableTxTranslation`, and `EnableBroadSystemMappings` to confirm the live connection profile. Do not turn broad mode on merely for these requests; it is already the source default, and the deployed setting may explicitly differ.

## 13. Lobby Event category request coverage — R188607 manifest and Server dispatch

This pass extended the audit beyond the two requests sent directly by the EventChannelRenewal UI initialization routine. It compared the R188607 opcode manifest, the broad mapping table, ClientConnection.cs receive switch, and the existing Mission/Unknown response classes.

### Daily Mission

| Client raw opcode | R188607 logical opcode | Server route | Current assessment |
|---:|---:|---|---|
| 1186 ONEDAY_MISSION_GET_USER_ONEDAY_MISSION_REQ | 1848 | Mission.Handle_GetUserDailyMissionInfo | Routed |
| 1431 ONEDAY_MISSION_GET_USER_MISSION_FINISH_COUNT_REQ | 1484 | Mission.Handle_GetDailyMissionFinishedInfo | Routed |
| 52 ONEDAY_MISSION_GET_USER_ONEDAY_MISSION_ACK | 1427 | GetUserDailyMission_ACK | Existing response serializer |
| 1562 ONEDAY_MISSION_GET_USER_MISSION_FINISH_COUNT_ACK | 1967 | DailyMissionFinishedInfo_ACK | Existing response serializer |

The daily-mission request handler reads a count followed by that many Int32 values, then sends GetUserDailyMission_ACK. The serializer emits the mission count, each mission number/kind plus a fixed Int32 value, then the finished-mission count and (Int32, byte) entries. The separate finish-count request triggers the account's finished-info load and sends DailyMissionFinishedInfo_ACK. These are existing routes, not missing bootstrap handlers.

### Collection Mission

| Client raw opcode | R188607 logical opcode | Server route | Current assessment |
|---:|---:|---|---|
| 1647 COLLECTION_MISSION_GET_USER_MISSION_REQ | 1083 | Mission.Handle_CollectionMissionInfo | Routed |
| 127 COLLECTION_MISSION_GET_USER_MISSION_ACK | 365 | CollectionMissionInfo_ACK | Existing response serializer |

The request handler reads one Int32 collection type. The ACK returns that type, a count, and three Int32 values per configured collection entry (type, item, zero). Unknown collection types currently receive a zero-count ACK and a debug log. This path is present; the remaining validation is whether the selected R188607 UI's CollectionCategoryIndex=3 and CollectionVersion=2 data use the same server-side collection definitions and expected row contents.

### Daily Event Mission status — routed, but response remains provisional

| Client raw opcode | R188607 logical opcode | Server route | Current assessment |
|---:|---:|---|---|
| 1123 ONEDAY_MISSION_GET_EVENT_MISSION_STATUS_REQ | 205 | UnknownHandle.Handle_FF5602 | Route exists; placeholder-style response |
| 756 ONEDAY_MISSION_GET_EVENT_MISSION_STATUS_ACK | 1395 | OnedayMission_EventStatusAck | Payload not validated |

The handler reads an optional group Int32 and sends OnedayMission_EventStatusAck. That serializer echoes the group and pads 23 bytes. Its own source comment explicitly says the layout and field meanings are not measured yet; the padding was chosen from partial Overpop/RemainSize observations. Treat this as not Foundation-complete until the R188607 Client parser and a real response capture establish the full field layout and semantics. Do not replace it with another guessed payload.

### Collection Helper Mission

| Client raw opcode | R188607 logical opcode | Server route | Current assessment |
|---:|---:|---|---|
| 615 COLLECTION_HELPER_MISSION_GET_USER_MISSION_REQ | 1747 | No matching receive-switch case found | Not dispatched |
| 312 COLLECTION_HELPER_MISSION_GET_USER_MISSION_ACK | 1976 | No paired request handler found in the inspected receive switch | Unverified |

The broad R188607 table contains the request/ACK name mappings, but ClientConnection.cs has no direct switch case for logical request 1747. Therefore the existence of a table entry alone does not make this feature operational. The request currently falls through the normal dispatcher unless another outer/nested route is proven. This needs a dedicated handler and a Client-verified ACK schema before implementation.

### EventChannel schedule / points / Season Pass reward operations

The R188607 Client manifest contains these request families:

- EVENT_CHANNEL_SCHEDULE_REWARD_GET_USER_INFO_REQ raw 799 and ...RECEIVE_REWARD_REQ raw 1579.
- EVENT_CHANNEL_GET_USER_POINT_REQ raw 1811.
- EVENT_CHANNEL_USE_DAY_PERIOD_POINT_REQ raw 1070 and ...USE_EVENT_PERIOD_POINT_REQ raw 726.
- Team Lucky Bag requests raw 1227 and 1797.
- NEW_SEASON_PASS_REWARD_REQ raw 1000.
- SEASON_CHANNEL_UPGRADE_SEASON_PASS_REQ raw 2122.

No corresponding non-identity entries for these raw request IDs were found in R188607OpcodeTable.All, and no direct matching receive-switch cases were found in ClientConnection.cs. Since the broad mapping set is generated from R188607OpcodeTable.All, these are not made reachable by simply enabling the broad mapping setting. They are unmapped/unrouted candidates, not confirmed active Client requests from the initialization function. Their exact activation points must be traced from the relevant UI tab/button methods and resource categories before adding protocol support.

### Season Pass UserInfo callback representation correction

The Client function CTRNetEventHandler::OnRecvNewSeasonPassUserInfoAck at VA 0x14163e470 computes the input vector element count by dividing its byte span by 48. It then copies/assigns that vector into EventChannel manager storage at manager+0xa8. The 48-byte stride is therefore confirmed as the callback's in-memory element representation. It must not be mistaken for the serialized wire row size.

The current Server serializer emits, per row, i32 Kind + i32 Group + u8 FreeLvl + u8 PlusLvl + i64 StartMs + i64 EndMs + i32 subCount (30 bytes), after its initial two i32 header fields. This is plausibly transformed by the Client's packet parser into its 48-byte in-memory row/vector representation, but the actual R188607 receive parser has not yet been traced end-to-end. Keep the serializer unchanged pending that parser trace or a packet capture decoded against the R188607 Client.

### Foundation status from this pass

- Already routed: Avatar Item One, Season Pass UserInfo request, Daily Mission list, Daily Mission finish count, Collection Mission.
- Routed but not protocol-complete: Daily Event Mission status response.
- Mapping exists but request is not dispatched: Collection Helper Mission.
- No R188607 broad-table request mapping / no direct receive route found: EventChannel schedule reward, EventChannel point/period operations, Team Lucky Bag, Season Pass reward claim, Season Channel upgrade.
- No production Server source changes, no build, and no live Client test were performed. This section records static source/manifest/binary findings only.
### Season Pass row data-flow gap found in Server implementation

A second source-level issue was confirmed while reopening the full loader and serializer together:

- `NewSeasonPassRow` declares `Point`, `UsePeriod`, and `AccEnable` in addition to `Kind`, `Group`, `FreeLvl`, `PlusLvl`, `StartMs`, and `EndMs`.
- `LoadNewSeasonPassRows` populates `Point` from `UserNewSeasonPassPoint.fdPoint`, `UsePeriod` from `EssenNewSeasonPass.fdUsePeriod`, and `AccEnable` from `UserNewSeasonPassPoint.fdAccEnable`.
- `NewSeasonPass_UserInfoAck` currently serializes only `Kind`, `Group`, `FreeLvl`, `PlusLvl`, `StartMs`, `EndMs`, and a literal zero for the trailing Int32 subCount. It does not serialize the loaded `Point`, `UsePeriod`, or `AccEnable` fields, and it emits no subentries.

This proves those three DB values are currently discarded on this ACK path; it does not yet prove that all three belong in this particular packet. The Client callback's 48-byte in-memory vector stride still cannot be mapped to the 30-byte Server wire row without tracing the packet receive/parser path. Do not append the missing fields or alter the row layout based only on the C# struct definition.

**Next parser task:** trace the R188607 receive-side decoder for raw ACK 1330 through the point where it builds the callback vector passed to `CTRNetEventHandler::OnRecvNewSeasonPassUserInfoAck` (VA `0x14163e470`). Establish each wire read, any skipped/derived values, and the destination 48-byte record offsets. Then compare that decoded representation against the three loaded-but-unsent DB fields.

Static analysis only; no production source changes, build, or live Client test.
## 14. Additional R188607 Client callback structure findings

This pass continued static disassembly of the R188607 executable. These findings describe Client in-memory callback structures; they are not wire schemas unless explicitly stated.

### Season Pass UserInfo callback

- Callback: `CTRNetEventHandler::OnRecvNewSeasonPassUserInfoAck`, VA `0x14163e470`.
- The callback calculates the input vector element count using `(end - begin) / 48`, so the callback's vector element stride is exactly 48 bytes.
- It clears/replaces EventChannel manager storage beginning at `manager+0xa8` using the received vector.
- The callback does not read packet bytes or decode individual fields. It is downstream of the packet decoder.
- Therefore the 48-byte stride is confirmed only for the callback's in-memory record. It does not establish that the ACK wire row is 48 bytes or tell us which wire fields were discarded/derived.

The Server's current per-row output remains 30 bytes (i32 + i32 + u8 + u8 + i64 + i64 + i32). Whether the final i32 subCount is parsed and omitted from the 48-byte callback record, or whether another conversion occurs, remains unresolved. No serializer change is justified yet.

### Collection Helper Mission list callback

- Client manager callback path: `CTRNetEventHandler::onRecvUserCollectionHelperMissionListFailed` wrapper is located around VA `0x1415ecb20`; the success path wrapper reaches `CTRCollectionHelperMissionManager` list storage at VA `0x1400f3600`.
- The success manager method copies the received collection into manager storage at `this+0x28` via helper `0x1400e8bc0`.
- Reinspection of `0x1400e8bc0` and its helper `0x140031ed0` shows that the manager storage is a linked-list-style container, not a flat vector with 40-byte elements. The `0x28` (40-byte) value is the allocated list-node size. The node clone copies a byte at node offset `0x18` and an Int32 at offset `0x1c`; the full logical row and wire mapping are not established from this alone.
- The callback/manager code shown here stores the list but does not decode packet bytes or expose individual field offsets. Thus 40 bytes is not a confirmed wire row size and is not enough to author a response serializer.

### Implications for Collection Helper implementation

The earlier routing audit found raw request 615 → logical 1747 in the R188607 manifest, but no matching receive-switch case in Server `ClientConnection.cs`. The ACK manifest entry raw 312 → logical 1976 has `Wire=b4`, but that manifest annotation alone does not define the list payload. Client callback evidence now identifies the manager's linked-list container and some node payload members, but not the complete logical row. The request body is confirmed empty; the ACK wire-to-memory conversion still needs to be found in the Client receive parser before a Server handler is added.

### Static-analysis boundary

These findings are from the supplied R188607 executable disassembly and Server source. No packet capture for these exact requests was supplied in this pass; no live Client test, build, or production source modification was performed.
### Correction — Season Pass UserInfo callback element stride

A re-check of the arithmetic in the callback disassembly corrected the earlier 24-byte interpretation. At VA `0x14163e482–0x14163e4a7`, the callback multiplies the vector byte span by `0x2aaaaaaaaaaaaaab`, takes the signed high half, and shifts right by 3. For a non-negative byte span this computes `length / 48`, not `length / 24`. Therefore the confirmed in-memory element stride for `OnRecvNewSeasonPassUserInfoAck` is **48 bytes**.

The analogous callback `OnRecvNewSeasonPassUserRewardAck` at VA `0x14163e680` uses multiplier `0x6666666666666667` followed by a shift of 3, which computes `length / 20`; its input vector stride is therefore 20 bytes. This is a separate callback and must not be conflated with the UserInfo list.

All previous references in this report that described the UserInfo callback element as 24 bytes are superseded by this correction. The wire row schema is still unresolved: the current Server serializer emits 30 bytes per row, while the Client callback receives a 48-byte in-memory element, so the Client parser may expand/derive fields or the Server serializer may be incomplete. Only a receive-parser trace or packet capture can resolve that mapping.
### R188607 ACK manifest fixed header cross-check

The Client opcode manifest records `eServer_NEW_SEASON_PASS_USER_INFO_ACK` raw 1330 with `Wire=b4 b4`. The Server sender writes two leading Int32 values (`0`, then row count), so the fixed header matches the two four-byte fields declared by the R188607 manifest. This validates the fixed header only; the manifest annotation does not define the dynamic row payload.

The Client reward callback `OnRecvNewSeasonPassUserRewardAck` at VA `0x14163e680` uses a separate 20-byte callback-vector element stride. Its code then updates a manager-owned collection whose rows advance by `0x30` bytes. Do not reuse these reward-claim structures as the UserInfo row schema.
### Season Pass UserInfo 48-byte Client record layout — member offsets confirmed

The 48-byte stride is not just a length calculation. The Client's vector-copy helper at VA `0x1401f2440` copies the fixed members of each record at these offsets, then deep-copies the nested container beginning at offset `0x20`. The enclosing vector-copy routine at VA `0x1401f15c0` advances source and destination by `0x30` (48) bytes per record.

| Client in-memory offset | Size | Observed operation | Server row field correspondence |
|---:|---:|---|---|
| `0x00` | 4 | copy Int32 | `Kind` |
| `0x04` | 4 | copy Int32 | `Group` |
| `0x08` | 1 | copy byte | `FreeLvl` |
| `0x09` | 1 | copy byte | `PlusLvl` |
| `0x0A–0x0F` | 6 | alignment/padding; not copied as fields | none |
| `0x10` | 8 | copy Int64 | `StartMs` |
| `0x18` | 8 | copy Int64 | `EndMs` |
| `0x20` | 16 | deep-copy nested list/container | Server `subCount` plus its 3-byte entries populate this container |

This gives a strong structural match for the existing Server serializer: its packed wire sequence is `i32 Kind, i32 Group, u8 FreeLvl, u8 PlusLvl, i64 StartMs, i64 EndMs, i32 subCount, then subCount × (u8,u8,u8)`. The 6 bytes of padding exist only in the Client's in-memory object; they are not sent on the wire. The Client callback record is 48 bytes because it contains the fixed members plus its nested container, not because the wire row itself is 48 bytes.

**Updated assessment:** The earlier apparent 30-byte-wire versus 48-byte-memory mismatch is explained by the Client's in-memory layout. The current Server row field order and the Client record's copied fixed-member offsets align. The Server currently writes `subCount=0`, which creates an empty nested list; this is structurally valid for a row with no subentries. Do not add `Point`, `UsePeriod`, or `AccEnable` to this ACK solely because they are loaded into the Server-side helper struct: they are not present among the Client record's observed fixed members, and no evidence in this pass says they belong in this message.

The R188607 manifest's `Wire=b4 b4` also matches the sender's two leading Int32 header fields. Remaining validation is to trace the receive parser's exact read sequence and test a real Client response, especially if nonzero subCount rows are required. The current serializer should be preserved rather than rewritten based on the older comment's wire ID.
### Collection Helper Mission list request body — Client sender confirmed

The R188607 Client has a direct sender helper at VA `0x140703b30` that writes raw opcode `0x0267` (decimal 615) and sets the packet payload length to exactly two bytes, with no additional body fields. A caller around VA `0x1415eadf7–0x1415eadff` invokes this helper while entering the Collection Helper Mission UI path. Therefore the R188607 Collection Helper Mission list request is a zero-body request.

Combined with the previous findings:

- Client request: raw 615, zero body.
- Server manifest: raw 615 → logical 1747.
- Server dispatch: no matching logical 1747 receive-switch case was found.
- Client response manifest: raw 312 → logical 1976 (`Wire=b4`), plus failed ACK raw 2051.
- Client success path copies the received collection into a linked-list-style manager container. Its nodes are allocated as 0x28-byte blocks and the observed node clone copies a byte and an Int32 payload member; this is not yet a complete logical row or wire schema.

This narrows the missing Server work: a request handler does not need to parse request fields, but its ACK must still be decoded from the Client's receive-side parser and the linked-list node payload must be traced to the exact wire fields. Do not create a zero-count or placeholder response simply to make the UI stop waiting.
### Correction — Collection Helper 0x28 is list-node allocation size, not row stride

The initial interpretation of `0x28` as a 40-byte callback element stride was too strong. The helper `0x140031e10` recursively destroys list nodes and calls the allocator with size `0x28`; helper `0x140031ed0` allocates a `0x28` node, links it into the container, and copies payload members at offsets `+0x18` (byte) and `+0x1c` (Int32). The success manager method copies this linked-list-style collection into `this+0x28`.

Therefore the safe Client-side finding is: the Collection Helper success path stores a linked-list-style collection whose nodes are 40-byte allocations; at least one byte and one Int32 are copied as node payload. This does **not** prove that a logical row is 40 bytes, and it does not define the ACK wire payload. The previous 40-byte row/stride wording in this report is superseded.
### Collection Helper Mission request sender callsite — confirmed

Rechecked the R188607 Client callsite at VA `0x1415eadf7–0x1415eae04` and sender helper at VA `0x140703b30`. The UI path obtains the manager/network object and calls the helper; the helper writes raw opcode `0x0267` (decimal 615) into the packet header and sends it through the common send routine `0x1406e8f90`. The request builder does not append a body field after the opcode. This independently confirms the zero-body request conclusion.

The success callback string `CTRCollectionHelperMissionManager::onRecvUserCollectionHelperMissionListOK` is referenced from VA `0x1400f3610`. Its manager method receives a collection and copies it into `this+0x28` through `0x1400e8bc0`; that remains a post-decode manager operation, not the packet parser.

### Collection Helper receive-side parser status

The raw ACK 312 appears in the R188607 opcode manifest, and Client code has a named success callback and failure callback, but this pass has not yet identified the raw-312 receive dispatch branch that decodes the ACK body and constructs the collection passed to the manager. The named callback and its linked-list storage are downstream evidence only. The response schema remains **unresolved**; no Server ACK serializer or DB query should be added on the basis of the callback alone.
### Server-side guardrail — Collection Mission is not Collection Helper Mission

The existing `CollectionMissionInfo_ACK` serializer belongs to the separate `COLLECTION_MISSION_GET_USER_MISSION` route (R188607 raw ACK 127 → logical 365). It writes a collection type, count, and three Int32 values per configured item. It must not be reused for Collection Helper Mission raw ACK 312 → logical 1976: the opcodes, UI managers, and Client receive paths are distinct, and no evidence shows that the two payload schemas are interchangeable.

Likewise, `UnknownHandle.Handle_FF5602` is only the Server-side route for Daily Event Mission Status request raw 1123 → logical 205. Its paired ACK serializer `OnedayMission_EventStatusAck` still writes the echoed group plus 23 padding bytes. The Server source itself labels this as an unmeasured layout. Until the R188607 Client parser is decoded, this route must remain marked provisional and must not be used as evidence that the status payload is complete.

### Implementation gate after this review

- Do not wire Collection Helper request 1747 to `CollectionMissionInfo_ACK`; implement a separate handler only after raw 312 ACK schema and required DB/resource source are established.
- Do not call Daily Event Mission Status complete because the request is routed; the ACK remains a 27-byte experimental body (4-byte group + 23-byte fill) with unknown field semantics.
- Preserve the current Season Pass UserInfo serializer; its fixed header and fixed row members have a strong structural match to the Client's in-memory layout, with nonzero subCount/parser behavior as the remaining protocol validation.
- No production source changes or build were made in this review.
## 15. R188607 resource-data cross-check — EventChannel category and mission foundations

Additional cross-checks were made against the supplied `TalesRunner-R188607-Server-Research` resource repository (`main`). These are Client resource definitions, not proof that the Server has loaded or implemented them.

### EventChannel selected category set

`script/eventchannelrenewal/eventchannelcategory.data` has `SelectIndex=3`. Its index-3 category list contains:

- Lobby: `Class=20001`, `SubClass=2`, `Data=0`.
- Daily Mission: `Class=20011`, `SubClass=1`, `Data=2`.
- Season Pass: `Class=20016`, `SubClass=1`, `Data=4` and `Data=5`.
- Collection: `Class=20009`, `SubClass=2`, `Data=8`.

This provides a concrete selected-category dependency set for the 2023 DimensionTryOut configuration. It does not include Auction or Exchange entries in this selected category list.

`script/eventchannelrenewal/eventchanneldata.data` also has `SelectIndex=3`, with `eventChannelName=2023_DimensionTryOut`, `ChannelRoomMode=71`, `RoomMode=250`, `CompetitionType=24`, `PartyTypeMin=102`, `PartyTypeMax=105`, `ExchangeType=433`, and RewardType1/2/3 all 305. These values are resource configuration values, not packet opcodes.

### Daily Mission configuration is a separate selector

`script/eventchannel/dailymission/eventchanneldailymission.data` uses `ActiveIndex=6`, selecting the 2025 Atelier daily-mission GUI prefix and `MissionType=67`, `HarvestType=386`, `PuzzleKind=33`, `PGNum=82`. This selector is independent of the EventChannel Renewal category selector (`SelectIndex=3`). Do not substitute the daily-mission ActiveIndex or MissionType into the EventChannel Renewal category Data value without tracing the UI consumer.

`script/mission/essenonedaymissiongroupinfo.txt` defines daily mission rows with columns `fdMissionNum, fdKind, fdRootNum, fdRareType, fdImageType, fdStateInfo`. The file is a mission-definition resource, not an event-status key/value table.

### Collection Helper resource definition

`script/mission/levelmission/essencollectionhelpermissioninfo.txt` defines `fdCategory,fdMissionNum`. The R188607 resource contains category 1 mission IDs 23692–23749, category 2 IDs 23750–23762, category 3 IDs 23763–23767 and 23769–23785, and category 4 IDs 23768 and 23786–23794. The category-3 sequence is interleaved with category 4 at 23768. This gives the Server a real mission-definition source to inspect when implementing the missing raw-615 request, but does not define the ACK wire serialization or per-user progress/reward storage by itself.

### Auction and Exchange are not yet proven reachable from selected category index 3

`script/eventchannelrenewal/auction/eventchannelauction.data` has `SelectIndex=2`; its selected GUI paths are `gui3/2025_Atelier/...AuctionPopup...gui`, with `BiddingTime=10`, `JoinWaitTime=5`, and `BreakTime=5`. `script/eventchannelrenewal/exchange/eventchannelexchange.data` also has `SelectIndex=2`; its selected GUI is `gui3/2025_Atelier/...Exchange.gui`, `FeeItemNum=0`, `RequestSize=50`, and `SearchSize=100`.

These Auction/Exchange resource selections are not the same as EventChannel Renewal's selected category index 3 (2023 DimensionTryOut), whose category array has no Auction or Exchange entry. Therefore the presence of Auction/Exchange resource files and opcode names alone does not prove those panels are reachable through the currently selected EventChannel Renewal category configuration. Trace the 2025 Atelier GUI entrypoint/selector and its actual activation path before treating them as part of this selected index-3 foundation.

`script/eventchannel/eventchannelschedulesteprewarddata.data` is a separate schedule-step reward configuration (`ActiveIndex=1`, `PGNum=63`, `HarvestType=362`) with a 2025 Spring Channel GUI path. It must not be conflated with the EventChannel Renewal category list or its `eventChannelName` configuration.

### Implementation consequence

- Collection Helper has a concrete mission-definition source and a confirmed zero-body request, but still needs per-user mission state/reward semantics and raw-312 ACK parser evidence before implementation.
- Daily Mission's category activation and mission-definition resources are now identified; the Event Mission Status raw-756 ACK remains a separate unmeasured packet and must not be guessed from `essenonedaymissiongroupinfo`.
- Auction and Exchange should remain downstream Quick Wins until the 2025 Atelier UI entrypoint is proven reachable from the target R188607 lobby flow.
- No production Server source was changed and no build or live Client test was performed in this pass.
### Server MissionHolder audit — Collection Helper data is not loaded by the current mission subsystem

Inspected `AgentServer/AgentServer.Holders/MissionHolder.cs`, `MissionManager.cs`, `AgentServer.Structuring.Missio/CollectionMission.cs`, `DailyMissionInfo.cs`, and the relevant `Mission.cs` handlers.

Confirmed current Server behavior:

- `MissionHolder.LoadMissionDataInfo()` loads condition groups, condition definitions, the existing `EssenCollectionMissionInfo` collection definitions, ordinary daily mission definitions, quest definitions, and quest-event definitions.
- `Mission_LoadCollectionMissionInfo()` reads `EssenCollectionMissionInfo(fdCollectionNum, fdMissionNum, fdType)` into `CollectionMissionInfo`.
- `optional_collectionMission_Load()` iterates those existing collection types and calls `usp_collectionMission_GetUserMission` with `missionKind=11`; returned mission state is inserted into `User.Mission.MissionInfo`.
- `Mission.Handle_CollectionMissionInfo` reads one Int32 collection type and returns the existing `CollectionMissionInfo_ACK`.
- No `CollectionHelperMission` holder, loader, user-state collection, dedicated stored-procedure call, or receive handler for logical request 1747 was found in these inspected files.

Therefore the new Client resource `essencollectionhelpermissioninfo.txt` (categories 1–4, mission IDs 23692–23794) is not currently connected to the Server's existing `EssenCollectionMissionInfo` / missionKind-11 collection route. This is not just a missing switch case: it needs a separate definition loader and user-progress model or a proven compatible reuse path. Do not reuse the ordinary collection mission handler or stored procedure merely because both resource names contain 'collection'.

### Ordinary daily mission versus EventChannel daily mission

The current Server's ordinary daily mission initialization is explicitly `missionKind=3` with `defaultMissionCount=10` through `usp_oneDayMission_Init`; its daily user state is stored in `Account.DailyMission`. The R188607 EventChannel daily mission resource is a separate GUI configuration (`ActiveIndex=6`, `MissionType=67`, `HarvestType=386`, `PuzzleKind=33`, `PGNum=82`). These values do not establish that the EventChannel tab should reuse ordinary kind-3 daily mission state. The UI request path and the meaning of raw 1123/756 still need to be traced before routing EventChannel daily mission into the ordinary daily mission subsystem.

### Updated implementation consequence

Collection Helper now has three distinct missing foundations to solve in order: (1) load and validate its category/mission definitions from the R188607 resource or DB equivalent; (2) identify/persist per-user progress and completion/reward state; (3) implement raw-615 request → raw-312 ACK only after the Client receive parser defines the wire payload. The current Server code provides no evidence that these can safely be collapsed into the older Collection Mission route.

No production Server source was modified and no build or live Client test was run.

## 16. 2026-12-16 follow-up — Main UI loader classification and Season Pass receive-parser candidate

- Re-materialized the Library Client artifact `trgame_unpacked(1).exe` and recomputed SHA-256 `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`; it matches the binary identity used in the earlier audit.
- Rechecked VA `0x1401f5ff0`. It is a local EventChannelRenewal Main UI resource parser, not a packet opcode handler: its referenced resource path is `script/EventChannelRenewal/Main/EventChannelRenewalUI.data` (string at VA `0x141ce40d8`); it reads UI configuration keys including `Tab`, `GuiTab2`, and `SelectSubClass`. Direct callers include `0x1401f334c` and `0x1401f3435`, with a tail-jump caller at `0x1401f6a54`. Do not describe this VA as an Event network function.
- The selected Category resource's Class values are local UI/category identifiers, not packet opcodes. Client UI code performs object-tree lookups against values including `20001 (0x4e21)`, `20011 (0x4e2b)`, and `20016 (0x4e30)` in the EventChannel UI routing region (examples: `0x1401ea0d6`, `0x1401eb903`, `0x1401ea356`). This is evidence of local UI dispatch by category class; it does not define a Server packet ID. The previously mentioned numbers `20000` and `20002` remain unverified as wire opcodes and must not be routed as such.
- Reconfirmed the EventChannelRenewal UI initialization routine at `0x1401f28e0`: it sends conditional raw request `542 GET_AVATAR_ITEM_ONE_REQ` with one Int32 from selected Main UI `RequestItem`, then sends raw `1199 NEW_SEASON_PASS_USER_INFO_REQ` with an empty body. The active Server already maps/routes both requests and has corresponding ACK senders; do not add duplicate bootstrap handlers.
- The parser VA `0x1408648a0` checks opcode 260, but the correct R188607 opcode CSV identifies 260 as `PIERO_LEADER_ADVERTISE_ACK`; its parser purpose is unrelated to Season Pass and is not used as Event evidence.
- Existing foundation boundaries remain: Avatar Item One's 36-byte ACK matches manifest `Wire=b36`, but its full Client receive parse is not decoded; Season Pass UserInfo fixed header/row structure has a strong structural match but the candidate parser-to-callback field mapping is open; Daily Event Mission Status raw `1123 -> 756` still uses an explicitly provisional padded ACK; Collection Helper raw request `615 -> logical 1747` has no matching Server receive-switch case and raw ACK `312 -> logical 1976` schema remains unresolved; ordinary Collection Mission and Collection Helper remain separate. EventChannel schedule/point/period/Team Lucky Bag/reward/upgrade request activation and routing are still not proven.
- No production C#, opcode manifest, SQL, migration, runtime configuration, or database changes. No Release build, runtime test, packet capture, or live Client test was performed.
- Next: (1) trace `0x1408648a0` through all reads and identify its owning manager/type; prove or reject its relationship to the 48-byte Season Pass callback vector; (2) trace selected UI Class handlers `20011`, `20016`, and Collection Class `20009` to their actual senders and receive parsers; (3) validate the provisional Daily Event Status and missing Collection Helper ACK contracts before implementation.

## 17. Critical source-pairing correction — use the 2026-12-12 R188607 opcode CSV

A filename/version pairing error was found during follow-up binary analysis and is corrected here before any implementation:

- `trgame_unpacked_opcode(1).csv` is dated 2026-11-08 and is an older opcode snapshot. It is not the opcode CSV paired with the R188607 Client binary used in this audit.
- The correct pair is `trgame_unpacked(1).exe` (uploaded 2026-12-12 16:05:59 UTC) and `trgame_unpacked_opcode(2).csv` (uploaded 2026-12-12 16:05:56 UTC). Use this pair for all R188607 Client opcode names and wire-size annotations.
- In the correct CSV, opcode 260 is `PIERO_LEADER_ADVERTISE_ACK`, 742 is `RESETTABLE_COMPETITION_EVENT_PARTY_JOIN_REQ`, and 1485 is `ROOM_OPTION_MODIFY_ITEMMODE_REQ`. Therefore the earlier Section 16 association of parser VA `0x1408648a0` (which checks 260) with Season Pass UserInfo is withdrawn. Its parser purpose is not relevant to the Event foundation until separately identified.
- Likewise, sender helper VA `0x1406f0990` writes `0x338` and `0x5cd` (824 and 1485); under the correct CSV these are unrelated room commands. Withdraw the tentative association of that helper with Collection Helper Mission. Do not use it as evidence for raw request 615.
- The correct R188607 CSV confirms these Event-related raw opcode pairs and fixed wire annotations: Avatar Item One request 542 / ACK 691 (`b36`); Season Pass UserInfo request 1199 / ACK 1330 (`b4 b4`); Collection Helper Mission request 615 / ACK 312 (`b4`), failed ACK 2051; Daily Event Mission Status request 1123 / ACK 756, failed ACK 1625; Schedule Reward UserInfo request 799 / ACK 1007, receive reward request 1579 / ACK 927; User Point request 1811 / ACK 1277; Day Period Point request 1070 / ACK 450; Event Period Point request 726 / ACK 2036; Team Lucky Bag request 1227 / ACK 1237; Team Lucky Bag Material request 1797 / ACK 748; New Season Pass Reward request 1000 / ACK 1743. These names are manifest evidence only; payload layouts and activation conditions remain to be traced.
- Continue to treat Season Pass callback VA `0x14163e470` and its 48-byte in-memory stride as callback representation only. The receive parser that converts raw ACK 1330 into this callback remains unidentified. The receive parser and response contract for raw Collection Helper ACK 312 also remain unidentified.
- This correction supersedes the incorrect opcode associations in Section 16 and the corresponding statements in the Worklog/Project Context. No production code, SQL, opcode mapping, or runtime configuration was changed.
## 18. 2026-12-16 — Client outbound packet builders: Season Pass bootstrap and reward claim

Static disassembly was performed on the correct R188607 pair (`trgame_unpacked(1).exe` + `trgame_unpacked_opcode(2).csv`). This pass identifies two actual outbound packet-builder call paths, moving beyond manifest-only evidence.

### Season Pass UserInfo bootstrap — raw 1199

- VA `0x14075a410` is a concrete outbound request builder. It initializes a packet buffer, passes opcode `0x4AF` (1199) to `0x1406bb240`, then passes the resulting packet to the Client's packet-send path at `0x1406e8f90`.
- `0x1406bb240` initializes the packet object and delegates opcode serialization to `0x1402dd4e0`; `0x1402dd4e0` writes the opcode as a 16-bit word at the current packet offset and advances the offset by two bytes.
- In this call site, the payload buffer is zero-initialized and no application fields are appended before send. The resulting request is therefore confirmed as a two-byte opcode with zero application payload (excluding transport framing).
- A caller at `0x1401f3813` is inside the EventChannelRenewal initialization region previously identified at `0x1401f28e0`, consistent with the UI's empty raw1199 bootstrap request.

### New Season Pass Reward claim — raw 1000

- VA `0x14075a4a0` is a second concrete outbound request builder. It sets opcode `0x3E8` (1000), uses the same packet initializer/serializer and send path, and appends seven application bytes after the two-byte opcode.
- The seven-byte application body is serialized in this order: `Int32` from the caller's EDX argument; constant `UInt8=3`; `UInt8` from the caller's R9B argument; constant `UInt8=0`. The Int32 is written little-endian by the Client's x64 packet writer. The semantic meanings of these three fields are not yet established; do not rename them as reward type/level/paid flag without tracing the UI call sites and parser.
- Confirmed call sites include `0x1401e810c` (caller passes `[RBX+0xA8C]` as Int32 and `[RBX+0xA44]` as byte), `0x14021cd3f` (caller passes `[R15+0x2BC]` and `[R15+0x2C4]`), and `0x140cf4d60` (caller passes `[R14+0x18]` and constant byte 1). The first two are in the Event/Lobby UI code region; the third's UI context still needs classification.
- The manifest pairs raw request 1000 with ACK 1743 (`Wire=b4`), which is a four-byte fixed ACK annotation. This is manifest evidence only; the ACK parser and the meaning of its returned Int32 remain untraced.

### What this closes — and what it does not

- Confirmed Client outbound packet shape for Season Pass bootstrap raw1199: zero-byte application payload.
- Confirmed Client outbound packet shape for Season Pass reward claim raw1000: 7-byte application payload (`i32, u8(3), u8(arg), u8(0)`).
- Still open: the raw1330 receive parser and mapping to callback `0x14163e470`; semantic names/constraints for the raw1000 fields; ACK1743 parser/value semantics; whether and when the UI sends raw1000 for the currently selected `2023_DimensionTryOut` resource configuration; Server handler/DB/reward transaction compatibility.
- A supplied 20-second loopback pcapng was inspected. It contains 527 packets but the inspected application-bearing TCP segments carry only a single byte `0x01` on local ephemeral-port conversations; it contains no decodable TalesRunner Event request/ACK payload and cannot validate the Event wire contract.
- No production C#, opcode table, SQL, migration, runtime configuration, or DB changes. No Release build or Live Client test.

### Next trace targets

1. Trace the Event UI call sites `0x1401e810c` and `0x14021cd3f` backward to the button/row model to name the raw1000 fields and identify the exact reward selection sent.
2. Identify the receive dispatch/parser for raw ACK1330 and prove the wire-to-callback mapping for `0x14163e470`.
3. Trace raw ACK1743's receive parser and its success/failure state update.
4. Trace raw615 and raw312 independently; do not mistake the Client's internal event dispatcher references for network senders.


## 19. 2026-12-16 — Season Pass GetBtn callers and callback-registration correction

A second disassembly pass traced both known Event/Lobby call sites of the raw-1000 request builder and reclassified the previously cited 0x14163e470 routine.

### Raw 1000 caller UI evidence

- At VA 0x1401e7e85 onward, the UI event handler compares the control name against the exact string GetBtn. In that branch it obtains the request arguments from object offsets [RBX+0xA8C] (Int32) and [RBX+0xA44] (UInt8), then calls the established raw-1000 builder at 0x14075a4a0 via call site 0x1401e810c.
- The same handler also recognizes other local UI control names including GuideBtn, LevelUpBtn, PrevBtn1, NextBtn1, and UpgradeBtn. These are GUI event names, not network opcodes.
- At VA 0x14021ca44 onward, a second UI event handler also compares its control name against GetBtn. It obtains the Int32 and UInt8 from [R15+0x2BC] and [R15+0x2C4], then calls 0x14075a4a0 at 0x14021cd3f.
- This confirms raw1000 is emitted from GUI GetBtn handling in at least two UI code paths. It does not yet identify the semantic meaning of either field, the exact reward-key domain, or whether these two controls represent the same Season Pass page/model.

### Correction: VA 0x14163e470 is not the raw ACK parser

- The earlier working note described 0x14163e470 as the callback receiving a 48-byte-stride vector. Reinspection shows this VA is a UI callback-binding/registration routine, not the network receive parser.
- It references the named handler string CTRNetEventHandler::OnRecvNewSeasonPassUserInfoAck and performs UI object/tree work, including processing 48-byte records and updating the relevant UI collection.
- Adjacent routine 0x14163e680 references CTRNetEventHandler::OnRecvNewSeasonPassUserRewardAck and processes 0x20-byte records. These names are UI/script callback binding identifiers in this code path; they do not establish where raw ACK bytes are parsed.
- Therefore the raw1330 receive parser and the actual network-dispatch-to-UI-callback path remain unidentified. Likewise, the raw1743 receive parser and its returned Int32 semantics remain unidentified. Do not cite either registration routine as proof of a receive parser.

### Status and next work

- Strongly supported: raw1000 is triggered by local GUI GetBtn events in two code paths; the previously established seven-byte request serialization remains unchanged.
- Unknown: semantic names/constraints for the Int32 and trailing variable UInt8; mapping of the 48-byte UserInfo records and 0x20-byte Reward records to raw ACK wire fields; actual parser/dispatcher for raw1330 and raw1743.
- No Server source, opcode manifest, SQL, migration, runtime configuration, or database changes. No Release build or Live Client test.
- Next: locate the concrete CTRNetEventHandler method bodies/registration table and trace their raw receive dispatcher; then trace the two GetBtn model fields to the Season Pass resource/model data. Continue raw615/raw312 independently.


## 20. 2026-12-16 — Structural follow-up on the second GetBtn model

- Followed the second raw1000 caller into adjacent UI-model code at VA 0x14021dc40. It iterates a vector-like range stored at object offsets [R15-0x28] through [R15-0x20] in 0x30-byte steps and compares each record's leading Int32 with [R15+0x2BC]. This establishes that the Int32 passed into raw1000 is also used as a lookup key against 48-byte UI records in this path.
- When the record is absent, the handler follows a different branch; when present, it uses the matching record in subsequent UI processing. The same caller path passes [R15+0x2C4] through a helper before serializing it as the final variable UInt8 in raw1000.
- This strengthens the interpretation that the first raw1000 field is a selected/model lookup key, but it does not identify its domain (reward ID, row key, category, or another identifier). The UInt8 field at +0x2C4 remains semantically unknown. No field names are assigned pending resource/model cross-reference.
- The first GetBtn caller's [RBX+0xA8C] / [RBX+0xA44] pair has not yet been cross-mapped to the second model layout.
- No protocol or Server implementation change follows from this structural evidence. Raw1330/1743 receive parsing remains open.


## 21. 2026-12-16 — Season Pass GetBtn model-key cross-reference

A further static-disassembly pass used the SHA-verified R188607 Client binary (`9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`). This pass tightens the raw-1000 UI caller evidence but does not assign speculative protocol field names.

### First GetBtn path — VA 0x1401e7d60

- The handler compares the local GUI control name to `GetBtn` at VA 0x1401e80d3–0x1401e80f0.
- On match, it loads the request builder arguments from `[RBX+0xA8C]` as an Int32 and `[RBX+0xA44]` as a UInt8, then calls raw-1000 builder VA `0x14075a4a0` at `0x1401e810c`.
- The same handler separately recognizes local GUI controls `GuideBtn`, `LevelUpBtn`, `PrevBtn1`, `NextBtn1`, and `UpgradeBtn`; these are UI control names, not packet opcodes.

### Second GetBtn path — VA 0x14021c9e0 region

- The handler compares the control name to `GetBtn` in the six-character branch at VA `0x14021cc14–0x14021cc5f`.
- The GetBtn branch obtains the Int32 from `[R15+0x2BC]` and the UInt8 from `[R15+0x2C4]`, then calls the same raw-1000 builder at VA `0x14075a4a0` (`call` at `0x14021cd3f`).
- The handler also contains other named UI branches (including a ten-character control branch); do not conflate those with the GetBtn branch.

### Model-key cross-reference — VA 0x14021dc40

- The adjacent model routine scans a vector-like range at object offsets `-0x28` to `-0x20` in `0x30`-byte steps. It compares the leading Int32 of each record with `[R15+0x2BC]` (`0x14021dc9f–0x14021dcb6`).
- Thus, in this path, the Int32 serialized by raw1000 is demonstrably a lookup key used against 48-byte records. This is stronger than merely calling it a generic argument, but it still does not establish whether the key is a reward ID, row ID, category, or another model identifier.
- The UInt8 at `[R15+0x2C4]` is also passed through a helper before serialization. Its semantic meaning remains unknown.
- No crosswalk has yet connected the first caller's `[RBX+0xA8C]` / `[RBX+0xA44]` fields to the second caller's model layout.

### Implementation boundary

- Confirmed: both GUI GetBtn paths call the same raw-1000 packet builder; request body remains `Int32, UInt8(3), UInt8(argument), UInt8(0)` as established in Section 18.
- Strongly supported: the second path's Int32 is a selected/model lookup key into 48-byte records.
- Unknown: semantic names and valid ranges for the serialized fields; the exact resource table/model type represented by the 48-byte records; raw ACK1743 parser/value semantics; raw ACK1330 receive parser and dispatcher mapping.
- No production Server source, opcode table, SQL, migration, runtime configuration, or database was changed. No Release build, runtime, or Live Client test was performed.

### Next trace targets

1. Identify the resource/model type backing the 48-byte records and cross-reference its fields with the GetBtn values.
2. Trace the Client network receive dispatcher for raw ACK1330 and ACK1743; callback-binding routines are not packet parsers.
3. Continue raw615/raw312 Collection Helper tracing separately from ordinary Collection Mission and from Reward Step's post-claim refresh behavior.


## 22. 2026-12-16 — Correction: GetBtn UInt8 is loaded directly (supersedes Section 21 helper wording)

A line-by-line control-flow recheck of the second raw1000 caller corrected one statement in Section 21:

- The exact six-character `GetBtn` branch is at VA `0x14021cc14–0x14021cc5f`. It eventually loads `UInt8 [R15+0x2C4]` directly into `R9B` at `0x14021cd2d`, loads `Int32 [R15+0x2BC]` directly into `EDX` at `0x14021cd35`, and calls raw1000 builder `0x14075a4a0` at `0x14021cd3f`.
- Therefore neither GetBtn field is passed through the helper before raw1000 serialization in this branch. The previous Section 21 sentence saying the UInt8 is passed through a helper before serialization is withdrawn.
- The nearby helper calls to `0x140216a20` occur in separate earlier control-name branches (the ten-character and nine-character branches at `0x14021ca44` and `0x14021cb26`), not in the six-character GetBtn branch. They must not be conflated with reward claim serialization.
- The raw1000 GetBtn body remains `Int32, UInt8(3), UInt8(argument), UInt8(0)`; the two variable fields' semantic names/ranges remain unknown.

No Server source or protocol implementation changed. No build/runtime/Live Client test was performed.


## 23. 2026-12-16 — Third raw1000 GetBtn call path (context unresolved)

Disassembly of the additional call site at VA `0x140cf4d60` identifies a third GUI control path into the same New Season Pass Reward packet builder.

- The containing handler compares its local control name with the exact six-byte string `GetBtn` (comparison target VA `0x141cd0b44`).
- On match, it loads Int32 `[R14+0x18]` into EDX, sets R9B to constant `1`, and calls raw1000 builder VA `0x14075a4a0`.
- This is a third distinct GetBtn caller beyond the two previously traced Event/Lobby UI handlers. Its owning UI/resource context is not classified yet. It must not be assumed to represent the same Season Pass page/model.
- Confirmed raw1000 call-site argument pairs now include `([RBX+0xA8C], [RBX+0xA44])`, `([R15+0x2BC], [R15+0x2C4])`, and `([R14+0x18], constant 1)`. The shared builder serializes `Int32, UInt8(3), variable UInt8, UInt8(0)`. Semantic names/ranges remain unknown.

### Boundary

- Strongly supported: three separate local GetBtn event handlers call the same raw1000 request builder.
- Unknown: the third caller's parent UI/resource, whether it belongs to Season Pass, and semantic meaning of the variable request fields.
- Still open: raw1330 and raw1743 receive parsers; Collection Helper raw615 sender and raw312 ACK parser.
- No production source, opcode map, SQL, migration, config, or DB changes. No build, runtime, or Live Client test.

Next: classify the third caller's owning UI/resource, then continue raw1330/raw1743 receive dispatch and raw615/raw312 tracing.


## 2026-12-16 — Third raw1000 GetBtn caller RTTI classification

- Classified the previously-unresolved third caller at VA `0x140cf4c50` by its x64 MSVC RTTI/vftable data. The vftable's Complete Object Locator at VA `0x14264a588` points to type descriptor `.?AVCNSPRewardDlg@COMBINATION_SHOP@@` (type descriptor VA `0x142955db8`). The same nearby vftable region includes `CTRSystemDlg@COMBINATION_SHOP` RTTI entries.
- Therefore the raw1000 GetBtn branch at `0x140cf4d24–0x140cf4d60` belongs to the `COMBINATION_SHOP::CNSPRewardDlg` UI class, rather than being an unclassified generic EventChannel page. This is a class-level RTTI classification; it does not prove the business meaning of the serialized Int32 or UInt8.
- Reconfirmed branch behavior: exact control-name match `GetBtn`; Int32 `[R14+0x18]`; UInt8 constant `1`; call shared raw1000 builder `0x14075a4a0`. Builder layout remains Int32, UInt8(3), variable UInt8, UInt8(0).
- Related binary resources/strings include `script/shop/CombinationShop/EssenCombinationShopConsumeList.txt`, `EssenCombinationShopItemInfo.txt`, `EssenCombinationShopDefaultItem.txt`, `EssenCombinationShopNameInfo.txt`, `EssenCombinationShopEvent.txt`, and `EssenCombinationShopSchedule.txt`. Their presence does not yet map the third caller's `[R14+0x18]` to a specific table field.
- No raw ACK1330/1743 receive parser or raw615/312 Collection Helper path was established in this pass. No production source, opcode map, SQL, migration, configuration, or DB changes; no build, runtime, or Live Client test.
- Next: trace `CNSPRewardDlg` constructor/resource binding and its model field at `+0x18`; then continue receive-dispatch/parser work for raw1330/raw1743 and raw615/raw312.


## 2026-12-16 — Confirmed third GetBtn owner: Combination Shop NSP Reward dialog

- Revalidated the third raw1000 caller using the exact R188607 binary. The local handler at VA `0x140cf4c50` compares the control name with `GetBtn` and calls the shared raw1000 builder at `0x14075a4a0` with Int32 `[R14+0x18]` and UInt8 constant `1`.
- RTTI type descriptor at VA `0x142955db8` contains the exact MSVC decorated class name `.?AVCNSPRewardDlg@COMBINATION_SHOP@@`. This confirms the handler's UI owner is `COMBINATION_SHOP::CNSPRewardDlg` (class-level identification), not an unclassified page. The class name is consistent with the New Season Pass reward dialog, but field semantics still require resource/model tracing.
- The same binary contains Combination Shop resource paths `script/shop/CombinationShop/EssenCombinationShopConsumeList.txt`, `EssenCombinationShopItemInfo.txt`, `EssenCombinationShopDefaultItem.txt`, `EssenCombinationShopNameInfo.txt`, `EssenCombinationShopEvent.txt`, and `EssenCombinationShopSchedule.txt`. No evidence yet ties `[R14+0x18]` to a specific column in these resources.
- Distinguish this UI class from the separate wire event family `eServer_COMBINATION_SHOP_*` (manifest entries include request/ACK pairs such as raw1544/1817 schedule info, raw777/1586 item detail, raw915/162 get-use-info, raw340/891 limit-count info, and raw567/818 exchange). The raw1000 request remains named `eServer_NEW_SEASON_PASS_REWARD_REQ` in the manifest; the shared UI class name alone does not justify remapping it to a Combination Shop opcode.
- Still unknown: constructor/resource binding for this dialog; semantic identity/range of `[R14+0x18]`; raw1330/1743 receive parsers; raw615/312 Collection Helper path. No production source, opcode map, SQL, migration, config, or DB changes; no build/runtime/Live Client test.
- Next: trace the `CNSPRewardDlg` object creation/resource setup and data model; then resume receive dispatch and parser identification for raw1330/raw1743 and raw615/raw312.


## 2026-12-16 — CNSPRewardDlg field +0x18 traced through parent constructor

- RTTI identifies the parent object constructor path at VA 0x140cf6fb0 as COMBINATION_SHOP::CTRMainDlg (vftable 0x141e82558). This constructor initializes a child object at parent+0x808.
- The child receives vftable 0x141e82408, whose RTTI descriptor is .?AVCNSPRewardDlg@COMBINATION_SHOP@@. Its field [child+0x18] is initialized to DWORD 7 at VA 0x140cf711c.
- The same child vftable has the GetBtn handler 0x140cf4c50 at slot +0x28. That handler reads [this+0x18], sets the variable UInt8 to 1, and calls raw1000 builder 0x14075a4a0. Thus the verified CTRMainDlg construction path sends raw1000 arguments Int32 7 and UInt8 1.
- Confirmed only for this parent/child construction path. The business meaning of 7 and whether every dialog instance is initialized identically remain unknown. Keep the request name raw NEW_SEASON_PASS_REWARD_REQ 1000; the Combination Shop UI class does not authorize remapping it to the separate Combination Shop wire opcode family.
- Raw ACK1330/1743 receive parsing and Collection Helper raw615/raw312 remain open. No production code, protocol mapping, SQL, migration, config, or DB changes; no build/runtime/Live Client test.


## 2026-12-16 — Collection Helper manager success callback boundary

- Identified VA 0x1400F3600 as CTRCollectionHelperMissionManager::onRecvUserCollectionHelperMissionListOK by its method-name string reference. Adapter VA 0x1415ECB20 obtains the manager through VA 0x1400F2E00 and forwards its RDX data pointer to that manager method.
- The manager method updates manager-owned data and emits a UI/event update. This is a downstream application callback, not the raw Collection Helper ACK 312 parser. A failure-side adapter references the log string CTRNetEventHandler::onRecvUserCollectionHelperMissionListFailed at VA 0x1415ECB40, but this alone does not prove the failed ACK parser or wire opcode.
- Raw 615 sender and raw 312 parser remain unresolved. Keep ordinary Collection Mission separate. No production implementation, SQL, migration, config, DB, build, runtime, or Live Client test.


## 2026-12-16 — Season Pass OnRecv callbacks versus wire parsers

- In the exact R188607 binary, function 0x14163e470 references `CTRNetEventHandler::OnRecvNewSeasonPassUserInfoAck` and processes an in-memory vector with 0x18 (24-byte) element stride before invoking UI/model updates.
- Function 0x14163e680 references `CTRNetEventHandler::OnRecvNewSeasonPassRewardAck` and iterates in-memory entries at 0x30 (48-byte) stride while reconciling entries against another record and updating UI/model state.
- Function 0x14163e900 references `CTRNetEventHandler::OnRecvNewSeasonPassFailed` and forwards a numeric argument into common logging. These are downstream application callbacks, not confirmed raw packet parsers.
- Important boundary: 24/48 bytes describe callback-side in-memory record strides only. They must not be copied into raw ACK wire structs without locating the parser that constructs them. Raw1330/raw1743 parser and dispatch registration remain open; raw615/raw312 Collection Helper paths also remain open. No production changes or runtime tests.


## 2026-12-16 — Season Pass callback pointer-group evidence

- Exact R188607 binary file offset 0x1F54600 begins a contiguous function-pointer sequence in the 0x14163Dxxx–0x14163Fxxx range. Adjacent entries at 0x1F546B0, 0x1F546B8, and 0x1F546C0 point respectively to 0x14163E470 (`OnRecvNewSeasonPassUserInfoAck`), 0x14163E680 (`OnRecvNewSeasonPassRewardAck`), and 0x14163E900 (`OnRecvNewSeasonPassFailed`).
- This establishes a shared callback pointer group, but not its owner/type or whether it is a VTable, registration array, or Network Dispatcher. Keep the classification open until the table header/RTTI and actual invocation path are traced.
- Raw ACK1330/1743 parser and dispatch remain unresolved; 24-/48-byte values are callback-side memory strides, not wire-layout evidence. Collection Helper raw615/raw312 remain unresolved. No production implementation or runtime testing.


## 2026-12-16 — CTRNetEventHandler callback-group method-name cross-check

- Disassembly around the pointer sequence at file offset 0x1F54500–0x1F546C0 reveals a broad group of receive callbacks with explicit `CTRNetEventHandler::OnRecv...` method-name references: GetAuctionInfo, Regist, UnRegist, GameJoinNotify, GameReadyNotify, GameBidReadyNotify, GameBidStartNotify, GameEndNotify, GetAttendanceResult, GetRewarded, and the Season Pass UserInfoAck/RewardAck/Failed handlers.
- This establishes a shared CTRNetEventHandler receive-callback function group spanning several systems. The pointer group's exact type/role remains unresolved because constructor/vfptr assignment, RTTI association, and actual dispatcher invocation have not been proven. Do not classify it as a VTable or Network Dispatcher yet.
- Season Pass callbacks remain post-parse application logic; their 24-/48-byte in-memory strides are not wire layouts. Raw ACK1330/1743 parsers remain open. Collection Helper raw615/raw312 remain open. No production changes or runtime tests.


## 2026-12-16 — CTRNetEventHandler RTTI and genuine vftable separated from callback pointer group

- Revisited the exact R188607 PE section mapping before classifying the callback-pointer sequence. For the .rdata range, file offset maps to VA using 0x141c66000 + (file_offset - 0x1c65400).
- Found a valid MSVC x64 Complete Object Locator at file offset 0x1F51300 / VA 0x141F51F00. Its signature is 1, object offset and constructor-displacement offset are 0, TypeDescriptor RVA is 0x296F300, ClassHierarchyDescriptor RVA is 0x2689378, and self RVA is 0x2689728. The TypeDescriptor resolves to the decorated class name `.?AVCTRNetEventHandler@@`.
- The ClassHierarchyDescriptor has two base-class entries. Their BaseClassDescriptors resolve to `CTRNetEventHandler` and `IntNetListener`, establishing that CTRNetEventHandler derives from IntNetListener in this binary.
- The COL pointer is stored immediately before a genuine vftable beginning at file offset 0x1F51308 / VA 0x141F51F08. Its first slots point to functions such as 0x1415F2800, 0x1415F2840, and subsequent 0x1415F2xxx/0x1415F3xxx wrappers. This is the RTTI-backed CTRNetEventHandler vftable; the wrappers are distinct from the 0x14163Dxxx–0x14163Exxx callback implementations.
- This is a material correction to the earlier open classification: the separate pointer sequence at file offset 0x1F54500 / VA 0x141F55100 (including OnRecv... methods) is NOT the RTTI-backed primary vftable identified above. It remains a separate callback/function-pointer group whose owner and runtime use are not yet proven. Do not conflate the two structures or label that second group a dispatcher without tracing its consumers.
- The new RTTI/vftable result gives a concrete upstream trace target: follow the 0x1415F2xxx/0x1415F3xxx virtual wrappers and determine how they reach the 0x14163Dxxx–0x14163Exxx OnRecv callbacks and the packet parsers. Raw Season Pass ACK1330/1743 parsers and Collection Helper raw615/raw312 remain unresolved. No production Server source, opcode map, SQL, migration, config, or DB changed; no build/runtime/Live Client test.


## 2026-12-16 — CTRNetEventHandler vftable slot-to-guild callback trace

- Disassembled the RTTI-backed primary vftable's first non-destructor slots at VA 0x141F51F10 onward. Slot target VA 0x1415F2800 loads the diagnostic string at VA 0x141F42D20, whose exact text is `CTRNetEventHandler::onRecvGuildMakeGuildFailed eGuildMakeFailedReason:%d`.
- The wrapper then calls common accessor/helper VA 0x1412CCDA0, checks the state flag at returned object offset +0x2A0, and conditionally forwards the integer argument to downstream routines VA 0x1412CD5C0 or VA 0x14180B2C0. The latter is a post-parse application-side handler/logging path, not a byte-stream parser.
- This is direct evidence that the RTTI-backed CTRNetEventHandler vftable contains event callback wrappers (at least Guild failure notification) which receive already-typed arguments and forward them into subsystem logic. It reinforces the boundary: the vftable itself is not the raw opcode parser. Its other slots need systematic method-string cross-reference before assigning meanings.
- The separate pointer sequence at file offset 0x1F544C0–0x1F546C0 still contains functions from the 0x14163Bxxx–0x14163Exxx region, including Season Pass and Auction/Game/Attendance callback routines. No direct call/jump xrefs from .text to those callback addresses were found in this scan, consistent with indirect invocation but not identifying the owning table or caller. Do not classify that sequence as a dispatcher or vftable yet.
- Current trace conclusion: RTTI-backed vftable -> typed Guild callback wrapper -> subsystem-side routine is demonstrated for one slot; raw receive parser -> vftable invocation and the corresponding Season Pass 1330/1743 path remain unresolved. Collection Helper 615/312 remains unresolved.
- No Server source, opcode map, SQL, migration, runtime configuration, or database changed. No Release build, runtime, or Live Client test.

### Next trace targets

1. Cross-reference more RTTI-backed vftable slots against their method-name strings and downstream targets to map the typed callback surface.
2. Determine how the separate 0x14163Bxxx–0x14163Exxx callback group is registered/invoked, then trace raw ACK 1330 and 1743 into it.
3. Continue the raw615 sender/raw312 parser investigation independently.


## 2026-12-16 — Correction to vftable slot/string association

A precise instruction-boundary recheck corrects the immediately preceding vftable note:

- Vftable slot VA 0x141F51F10 points to wrapper VA 0x1415F2800; that wrapper does not load the GuildMakeGuildFailed diagnostic string. It forwards its integer argument through the common accessor path to VA 0x1412CD5C0 or VA 0x14180B2C0 depending on the +0x2A0 state flag.
- The diagnostic string at VA 0x141F42D20 (CTRNetEventHandler::onRecvGuildMakeGuildFailed eGuildMakeFailedReason:%d) is loaded by the next wrapper VA 0x1415F2860, which is reached through vftable slot VA 0x141F51F20 (slot index 2 after the initial destructor entry). This wrapper calls the common string/log registration helper VA 0x1419D0120, then routes through accessor VA 0x140089930 and tail-jumps to VA 0x14180B7E0.
- Therefore the verified association is slot 0x141F51F20 -> wrapper 0x1415F2860 -> GuildMakeGuildFailed callback/log path 0x14180B7E0. The previous association of this string with slot target 0x1415F2800 and the downstream target 0x14180B2C0 is withdrawn.
- The broader conclusion remains: these vftable slots are typed post-parse callback wrappers, not raw packet parsers. Exact raw opcode/parser registration remains open.

No production code, protocol mapping, SQL, migration, config, DB, build, runtime, or Live Client test changed/performed.


## 2026-12-16 — Callback-group structural recheck and Season Pass post-parse behavior

- Re-read the exact R188607 PE bytes and disassembled the callback implementations. The secondary contiguous function-pointer sequence begins at file offset 0x1F54500 / VA 0x141F55100 and contains at least 64 qword entries through file offset 0x1F54700, including several non-callback/destructor-like entries and the named OnRecv methods. This is a data sequence, not proven to be a C++ vftable or raw opcode dispatch table.
- A raw-byte search found only the three expected data references to Season Pass callback targets 0x14163E470, 0x14163E680, and 0x14163E900 at offsets 0x1F546B0, 0x1F546B8, and 0x1F546C0 respectively. No absolute qword reference to the sequence start (0x141F55100) or the interior address 0x141F55200 was found. A full llvm-objdump disassembly grep likewise did not expose a direct code reference to those addresses. This does not exclude indirect access, relocation-based construction, or references computed through another base; owner/consumer remains unresolved.
- Re-disassembly of 0x14163E470 confirms it accepts a vector-like range in RDX and derives element count by dividing byte length by 24 (0x18), then updates UI/model-side state and invokes downstream virtual methods. It is the named OnRecvNewSeasonPassUserInfoAck application callback, not evidence that the raw opcode 1330 parser emits 24-byte wire records.
- Re-disassembly of 0x14163E680 confirms it accepts two vector-like ranges, compares record keys, iterates one range with 48-byte (0x30) stride, reconciles model entries, then invokes downstream UI/model methods. It is the named OnRecvNewSeasonPassRewardAck application callback, not evidence that raw opcode 1743 wire records are 48 bytes.
- The RTTI-backed CTRNetEventHandler vftable is separately verified at VA 0x141F51F08. Slot VA 0x141F51F20 points to wrapper 0x1415F2860, which loads the exact GuildMakeGuildFailed diagnostic string and forwards to 0x14180B7E0. Slot VA 0x141F51F10 points to 0x1415F2800 and does not load that string. Keep this corrected association.
- Current boundary: typed application callbacks are better characterized, but the receive-side chain from network opcode -> raw ACK parser -> callback registration/invocation is still not demonstrated for Season Pass 1330/1743. Collection Helper 615/312 remains unresolved. Do not implement packet layouts from these vector strides.
- No production Server code, opcode mapping, SQL/schema/migration, runtime config, or DB changed. No Release build, runtime test, or Live Client test.

### Next investigation

1. Find the owner/consumer of the 0x141F55100 pointer sequence through constructors, relocation metadata, and indirect registration paths without assigning it a class prematurely.
2. Trace packet dispatch and parser registration for raw 1330 and 1743 independently of the application callbacks.
3. Continue raw615 request and raw312 ACK investigation as a separate protocol family.


## 2026-12-16 — Hot Time Event callbacks mapped to CTRNetEventHandler vftable slots

- Re-read the exact R188607 binary and the RTTI-backed primary `CTRNetEventHandler` vftable at VA `0x141F51F08` (file offset `0x1F51308`). This is the same vftable whose class descriptor resolves to `.?AVCTRNetEventHandler@@` and whose inheritance metadata identifies `IntNetListener` as its base.
- Mapped six Hot Time Event callback wrappers to concrete vftable slots by reading the qword targets and disassembling each target's method-name string reference:
  - slot index 165, slot VA `0x141F52430` -> wrapper `0x1415F66F0` -> `CTRNetEventHandler::onRecvHotTimeEventInfoAck`;
  - slot index 166, slot VA `0x141F52438` -> wrapper `0x1415F6730` -> `onRecvHotTimeEventSettingAck`;
  - slot index 167, slot VA `0x141F52440` -> wrapper `0x1415F67A0` -> `onRecvHotTimeEventSettingFaildAck` (binary spelling);
  - slot index 168, slot VA `0x141F52448` -> wrapper `0x1415F67F0` -> `onRecvHotTimeEventDeleteAck`;
  - slot index 169, slot VA `0x141F52450` -> wrapper `0x1415F6930` -> `onRecveHotTimeEventApplyAck` (binary spelling);
  - slot index 170, slot VA `0x141F52458` -> wrapper `0x1415F69C0` -> `onRecveHotTimeEventApplyFaildAck` (binary spelling).
- This is a confirmed mapping of typed post-parse Hot Time Event callback wrappers in the primary `CTRNetEventHandler` vftable. It strengthens the callback-interface map for Event-related functionality, but does not identify raw request/ACK parser functions, wire field layouts, or prove that the Lobby Event UI's Season Pass path uses these slots.
- The separate pointer sequence at VA `0x141F55100` remains structurally distinct: it contains the `0x14163Bxxx–0x14163Exxx` application callback implementations, including Season Pass callbacks, and is not the RTTI-backed primary vftable beginning at `0x141F51F08`. Its owner/consumer and role remain unresolved.
- Raw Season Pass ACK 1330/1743 parser and dispatch remain open; Collection Helper raw615 sender/raw312 parser remain open. No packet layout was inferred from callback-side memory strides.
- No Server production source, opcode mapping, SQL/schema/migration, runtime configuration, or DB changed. No Release build, runtime test, or Live Client test was performed.

### Next investigation

1. Trace the primary `CTRNetEventHandler` vftable's event-related wrappers into the listener/receive pipeline, keeping the typed callback layer separate from byte-stream parsing.
2. Locate raw ACK 1330 and 1743 parser registration/dispatch independently of the callback implementations.
3. Continue raw615 request and raw312 ACK tracing independently.


## 2026-12-16 — Primary event-handler vftable global installation cross-reference

- Full-binary disassembly of the exact R188607 executable found a direct code reference to the RTTI-backed `CTRNetEventHandler` vftable at VA `0x141F51F08`: instruction at VA `0x141646864` computes its address with RIP-relative `lea`.
- The same initializer sequence at VA `0x1416467E0` stores that vftable address into global pointer slot VA `0x142ADBA28` (store at `0x14164686B`). This independently confirms that the vftable is actively installed/referenced by the Client's initialization path, rather than being an orphaned RTTI/data artifact.
- The initializer also references a separate global object region beginning at VA `0x142ADBA10`; numerous functions load that global base. Do not infer the complete C++ object layout or the network parser from this global reference alone.
- Full `llvm-objdump` disassembly still shows no direct code references to the secondary callback pointer sequence base VA `0x141F55100`, its interior VA `0x141F55200`, or direct call/jump operands targeting Season Pass callback bodies `0x14163E470`, `0x14163E680`, and `0x14163E900`. The three callback addresses are present as data entries in the separate pointer sequence, but its consumer/registration mechanism remains unresolved.
- Therefore the primary vftable's Hot Time Event callback mapping is structurally anchored to a real initialized `CTRNetEventHandler` interface; the secondary Season Pass callback group must remain a separate, unresolved structure until an indirect consumer or registration path is demonstrated.
- No production Server source, opcode mapping, SQL/schema/migration, runtime configuration, or DB changed. No Release build, runtime test, or Live Client test was performed.


## 2026-12-16 — CTRNetEventHandler singleton accessor and initialization chain

- Followed the vftable reference one step upstream. Function VA `0x14010EF50` is a lazy singleton accessor: it returns global storage base VA `0x142ADBA10`; on first initialization it requests an allocation of `0x48B0` bytes, passes that storage to initializer VA `0x1416467E0`, then returns the global base.
- Initializer VA `0x1416467E0` installs the RTTI-backed `CTRNetEventHandler` vftable address `0x141F51F08` into global pointer slot VA `0x142ADBA28` (global base + `0x18`). This confirms an active singleton/embedded-object initialization path for the typed event-handler interface. The exact enclosing object/member layout is not inferred from this alone.
- The Hot Time Event vftable slots 165–170 mapped in the preceding note therefore belong to an initialized `CTRNetEventHandler` callback interface, not an unreferenced table.
- The secondary callback pointer sequence at VA `0x141F55100` remains unconnected to this singleton by any direct code reference found in the full disassembly. Do not merge that sequence into the primary vftable or claim its owner/consumer is known.
- This still does not locate raw ACK 1330/1743 parsers or their registration/dispatch. Collection Helper raw615/raw312 remains separate and unresolved. No production Server implementation or runtime test was performed.


## 2026-12-16 — Hot Time Event boundary and multi-interface singleton clarification

- Rechecked the six Hot Time Event entries in the RTTI-backed `CTRNetEventHandler` vftable against the exact Client strings and disassembly. Their wrapper bodies use the common diagnostic-registration helper `0x1419D0120`, then route into typed application-side routines (for example `0x1411C5BC0`, `0x1411C5EA0`, `0x1411B75E0`, and `0x1411C5120`). These are post-parse callback paths; they do not read a network packet opcode or establish a wire layout.
- Important subsystem boundary: the binary also contains distinct `HotTimeEventManager`, `CTRHotTimeEventAdminDlg`, and `CTRHotTimeEventUserDlg` symbols/resources. The six Hot Time callback names must not be presented as proof of the Lobby Event Channel Renewal / Season Pass packet path. No direct relationship between these Hot Time callbacks and the Season Pass UI resource `script/EventChannelRenewal/SeasonPass/EventChannelSeasonPass.data` has been established. Keep Hot Time Event and Season Pass investigations separate.
- Clarified the singleton initializer at `0x1416467E0`: the storage base `0x142ADBA10` is initialized with several interface/vtable pointers at offsets +0x00, +0x08, +0x10, and +0x18; the RTTI-backed `CTRNetEventHandler` vftable `0x141F51F08` is installed at +0x18. Thus +0x18 is one interface pointer within a larger initialized object, not evidence that the whole object consists solely of `CTRNetEventHandler`. The lazy accessor `0x14010EF50` reserves `0x48B0` bytes and calls this initializer.
- The Season Pass application callback `0x14163E470` remains downstream UI/model logic: it receives a vector-like range, uses the Season Pass manager/UI model, and updates UI state. Its 24-byte iteration stride is not a raw ACK 1330 wire record size. The corresponding reward callback `0x14163E680` likewise remains post-parse reconciliation logic; its 48-byte stride is not a raw ACK 1743 wire record size.
- Opcode-name strings `eServer_NEW_SEASON_PASS_USER_INFO_ACK`, `eServer_NEW_SEASON_PASS_REWARD_ACK`, `eServer_NEW_SEASON_PASS_USER_INFO_REQ`, and `eServer_NEW_SEASON_PASS_REWARD_REQ` are present in the Client's opcode-name string pool. They are not direct parser xrefs by themselves; no raw ACK reader or opcode-to-parser registration was proven by their presence. Keep the packet parser and dispatch chain open.
- No production Server source, opcode map, SQL/schema/migration, runtime configuration, or DB changed. No Release build, runtime test, or Live Client test was performed.

### Next investigation

1. Keep Season Pass 1330/1743 as the primary Lobby Event Channel Renewal trace: identify the raw packet receive dispatcher and parser registration, not the downstream UI callback group.
2. Treat Hot Time Event callbacks as a separate event subsystem unless a concrete cross-reference proves a shared packet route.
3. Continue Collection Helper 615/312 independently; do not infer it from ordinary Collection Mission handlers.


## 2026-12-16 — Recovered R188607 EventChannel opcode inventory from current Client CSV

- Located and materialized the exact Library file `trgame_unpacked_opcode(2).csv` (111,373 bytes, 2,458 rows including header; 2,457 opcode entries). This is the current December 12 snapshot, not the older `(1)` or unnumbered November snapshots. Its rows explicitly include Opcode, Name, and Wire columns.
- Confirmed the EventChannel Renewal protocol families and exact logical opcode/name pairs from this CSV:
  - Season Pass: request 1199 `eServer_NEW_SEASON_PASS_USER_INFO_REQ` -> ACK 1330 `eServer_NEW_SEASON_PASS_USER_INFO_ACK` (Wire annotation `b4 b4`); request 1000 `eServer_NEW_SEASON_PASS_REWARD_REQ` -> ACK 1743 `eServer_NEW_SEASON_PASS_REWARD_ACK` (Wire annotation `b4`).
  - Schedule Reward: request 799 `eServer_EVENT_CHANNEL_SCHEDULE_REWARD_GET_USER_INFO_REQ` -> ACK 1007 `...GET_USER_INFO_ACK`; request 1579 `...RECEIVE_REWARD_REQ` -> ACK 927 `...RECEIVE_REWARD_ACK`.
  - Event points: request 1811 `...GET_USER_POINT_REQ` -> ACK 1277 `...GET_USER_POINT_ACK`; request 1070 `...USE_DAY_PERIOD_POINT_REQ` -> ACK 450 `...USE_DAY_PERIOD_POINT_ACK`; request 726 `...USE_EVENT_PERIOD_POINT_REQ` -> ACK 2036 `...USE_EVENT_PERIOD_POINT_ACK`.
  - Team Lucky Bag: request 1227 `...GET_TEAM_LUCKYBAG_REQ` -> ACK 1237 `...GET_TEAM_LUCKYBAG_ACK`; request 1797 `...GET_TEAM_LUCKYBAG_MATERIAL_REQ` -> ACK 748 `...GET_TEAM_LUCKYBAG_MATERIAL_ACK`.
  - Daily Event Mission: request 1123 `eServer_ONEDAY_MISSION_GET_EVENT_MISSION_STATUS_REQ` -> ACK 756 `...STATUS_ACK`; failed ACK 1625 `...STATUS_FAILED_ACK`.
  - Collection Helper is a separate family: request 615 `eServer_COLLECTION_HELPER_MISSION_GET_USER_MISSION_REQ` -> ACK 312 `...GET_USER_MISSION_ACK`; failed ACK 2051 `...GET_USER_MISSION_FAILED_ACK`.
- This CSV inventory confirms names and opcode IDs only; it does not establish payload field order, ACK parser implementation, runtime dispatch registration, or database semantics. The Wire column annotations such as `b4 b4` are preserved as metadata and are not interpreted as application payload layouts.
- Separately, the Hot Time family has its own opcode names (for example Delete request 57 / ACK 599, Setting request 1564 / ACK 1841, Apply request 1764 / ACK 1872, Apply Failed ACK 1760). Keep these distinct from the EventChannel Renewal Season Pass, Schedule Reward, points, and Daily Event Mission families.
- No Server production source, opcode mapping, SQL/schema/migration, runtime configuration, or DB changed. No Release build, runtime test, or Live Client test was performed.

### Next investigation

1. Use this exact EventChannel opcode inventory to trace each request sender and ACK parser independently, starting with Season Pass 1330/1743 and Daily Event Mission 1123/756/1625.
2. Then trace Schedule Reward 799/1007 and 1579/927, point operations, and Team Lucky Bag.
3. Keep Collection Helper 615/312/2051 isolated from ordinary Collection Mission and from the EventChannel families above.


## 2026-12-16 — Daily Event Mission status request body recovered

- Re-opened the exact R188607 Client executable `trgame_unpacked(1).exe` from the current conversation upload and traced the code path that emits Client opcode `0x0463` (decimal 1123), whose current opcode CSV name is `eServer_ONEDAY_MISSION_GET_EVENT_MISSION_STATUS_REQ`.
- The enclosing function is VA `0x140703250`–`0x140703624`. In the packet-building path it initializes a packet buffer, writes the 16-bit opcode `0x0463` at the packet's opcode position, advances by two bytes, then writes one 32-bit integer with constant value `6`. It advances by four bytes and sends through `0x1406E8F90`.
- Therefore the observed application body for this request path is exactly one Int32 value `6` (four bytes), following the two-byte opcode. This is stronger than the CSV name alone and is a confirmed outbound request serializer observation.
- The semantic meaning of the value `6` is **unknown**. Do not label it as a mission category, event ID, season, or mode without further evidence. The enclosing function's higher-level owner/caller semantics are also not yet proven.
- This does not identify the receive-side parser or registration for ACK 756 (`0x02F4`) or failed ACK 1625 (`0x0659`). It does not prove the Server's expected response body or the runtime Event UI flow.
- No production Server source, opcode map, SQL/schema/migration, runtime configuration, or DB changed. No Release build, runtime test, or Live Client test was performed.

### Next investigation

1. Trace the request's higher-level caller/registration to identify why the Client sends value 6, without assigning semantics prematurely.
2. Trace raw ACK 756 and failed ACK 1625 receive-side parser/dispatch independently of the outbound request.
3. Continue Season Pass ACK 1330/1743 parser registration and keep Schedule Reward, Event Point, Team Lucky Bag, and Collection Helper as separate families.


## 2026-12-16 — Daily Event Mission request call-site and receive-side boundary

- A full-image disassembly pass over the exact R188607 executable found exactly one direct code call to the request serializer at VA `0x140703250`: call site VA `0x141513D6D`, with RCX receiving the caller's object/context pointer. This narrows the known direct caller to a single path in the inspected image; it does not identify a public method name or prove the higher-level UI owner.
- The caller routine begins at VA `0x1415134E0` and is itself called from VA `0x141514298`. Its surrounding setup references the resources `script/tblEventItemExchangeInfo.txt` and `script/tblEventItemExchangeRequiredItemInfo.txt`, and it issues other requests in the same routine. This is useful call-context evidence only: it is not sufficient to classify the status request's Int32 `6` as an item-exchange category or to equate this path with EventChannelRenewal bootstrap.
- The same binary contains opcode-name strings for `eServer_ONEDAY_MISSION_GET_EVENT_MISSION_STATUS_ACK` (raw 756) and `...STATUS_FAILED_ACK` (raw 1625), and a nearby diagnostic string `CTRNetEventHandler::onRecvOneDayMissionUserMissionDeleteNotify`. The latter is explicitly a delete-notify callback, not evidence of the status ACK parser. Another nearby string, `CTRNetEventHandler::onRecvMissionUserListOK`, is likewise not enough to identify raw 756 handling.
- A full disassembly search did not find a direct immediate comparison against raw 756 in the inspected code; occurrences of `0x659` (1625) found in generic container/hash-table bounds/error paths are not packet-dispatch proof and must not be misclassified as its ACK parser.
- **Receive-side status ACK 756 and failed ACK 1625 parsers remain unresolved.** Do not infer wire layouts from the callback names, string table, or request body.
- No production Server source, opcode map, SQL/schema/migration, runtime configuration, or DB changed. No Release build, runtime test, or Live Client test was performed.


## 2026-12-16 — OneDayMission delete-notify callback anchored to primary handler vftable

- Rechecked the RTTI-backed primary `CTRNetEventHandler` vftable at VA `0x141F51F08` against the exact R188607 executable. The vftable's function-pointer array begins at raw file offset `0x1F51308`.
- The entry at zero-based slot `254` (raw file offset `0x1F51AF8`) points to wrapper VA `0x1415EC6F0`. Its disassembly loads the method-name string `CTRNetEventHandler::onRecvOneDayMissionUserMissionDeleteNotify` at VA `0x141F429C8`, then passes the callback arguments through the common diagnostic helper before forwarding to downstream application logic.
- This structurally anchors the **delete-notify callback** to the active primary `CTRNetEventHandler` interface. It does not identify the parser for Daily Event Mission status ACK 756 or failed ACK 1625. Do not treat slot 254 as either status ACK handler.
- Nearby primary-vftable entries include the Collection Helper adapter at slot 262 (wrapper `0x1415ECB20`) and its failure adapter at slot 263 (wrapper `0x1415ECB40`), consistent with keeping Collection Helper's callback path separate. These adapters are also post-parse callback paths, not raw ACK readers.
- No direct parser/dispatcher registration for raw 756, 1625, 1330, or 1743 was established in this pass. The actual receive-side opcode-to-parser path remains unresolved.
- No production Server source, opcode mapping, SQL/schema/migration, runtime configuration, or DB changed. No Release build, runtime test, or Live Client test was performed.

### Next investigation

1. Trace the primary handler's receive/dispatch mechanism beyond the vftable callbacks and identify where the raw opcode selects a parser.
2. Keep Daily Event Mission status ACK 756/1625 distinct from the confirmed delete-notify callback at slot 254.
3. Trace Season Pass ACK 1330/1743 through the same receive/dispatch mechanism; do not infer wire layout from the post-parse Season Pass callbacks.


## 2026-12-16 — Event Receive dispatcher traced to raw parsers and callback slots

- Re-generated a full disassembly of the exact R188607 executable and followed the Client's CNetClientManager::dispatchPacket switch. The dispatcher reads the 16-bit packet opcode, range-checks opcode - 2, then indexes a relative-offset jump table based at VA 0x1406E5B88. This establishes a concrete raw-opcode-to-handler dispatch layer rather than relying on callback-name proximity.
- The verified jump-table entries for the current Event investigation are:
  - raw 756 -> case VA 0x1406CFC4D;
  - raw 1625 -> case VA 0x1406CFCA1;
  - raw 1330 -> case VA 0x1406E5623;
  - raw 1743 -> case VA 0x1406E563B.
- **Daily Event Mission status ACK 756:** the dispatcher case constructs a result object via 0x140786D70, calls parser 0x140761FA0, then invokes the event-listener virtual slot at byte offset 0x7E0 (slot 252). The parser reads, in order, 4 bytes, 4 bytes, 1 byte (normalized as a boolean), 8 bytes, 8 bytes, then calls 0x1406BC330 to read a length-prefixed string: a 16-bit byte length followed by that many bytes. The parser's fields' business meanings remain unknown. The slot-252 target in the primary handler vftable is wrapper 0x1415EC610; its higher-level semantic method name has not yet been proven.
- **Daily Event Mission failed ACK 1625:** the dispatcher case calls 0x1402DDEB0, which explicitly sets the generic reader length to 2 bytes and jumps to 0x1402DF230; the result is sign-extended from Int16 to Int32 and passed through event-listener virtual slot byte offset 0x7E8 (slot 253). The corresponding primary handler vftable target is wrapper 0x1415EC6E0, which tail-jumps to 0x141736FE0. Do not infer the failure field's semantic name from its width alone.
- The already-identified OneDayMission delete-notify wrapper remains slot 254 (0x1415EC6F0). This confirms that delete-notify is a separate callback from the status ACK success/failure slots 252 and 253.
- **Season Pass User Info ACK 1330:** dispatcher case 0x1406E5623 calls parser 0x1407BDEF0. It consumes two leading Int32 values; the first is read but overwritten before it is used, while the second controls the number of repeated entries. Each repeated entry is parsed by 0x1407C7F00. That helper reads fields of widths 4, 4, 1, 1, 8, 8, and 4 bytes, then a nested count followed by repeated 3-byte entries (1+1+1). It builds an in-memory structured collection; field meanings are still unknown. The parser then calls virtual slot byte offset 0x33A8 (slot 1653), whose vftable target is 0x14163E470, the named application callback CTRNetEventHandler::OnRecvNewSeasonPassUserInfoAck.
- **Season Pass Reward ACK 1743:** dispatcher case 0x1406E563B calls parser 0x1407BE020. It first reads an Int32 result value. If nonzero, it calls virtual slot byte offset 0x33B8 (slot 1655), whose target is 0x14163E900 / CTRNetEventHandler::OnRecvNewSeasonPassFailed. On the success path it reads an Int32 count, then consumes exactly 20 bytes per repeated record, followed by one additional structured collection parsed through 0x1407C7F00; it then calls virtual slot byte offset 0x33B0 (slot 1654), target 0x14163E680 / CTRNetEventHandler::OnRecvNewSeasonPassRewardAck. This resolves an important layer distinction: the parser's repeated wire records are 20 bytes, while the downstream application callback's 48-byte model iteration stride is not a wire-record size.
- **Correction to the earlier callback-table interpretation:** the Season Pass targets at raw file offsets 0x1F546B0, 0x1F546B8, and 0x1F546C0 are slots 1653–1655 of the same long RTTI-backed primary CTRNetEventHandler vftable beginning at VA 0x141F51F08. The earlier note treating the pointer region around VA 0x141F55100 as a separate, unconnected callback sequence was incorrect; that region is within the extended primary vftable array. The direct virtual calls at offsets 0x33A8, 0x33B0, and 0x33B8, together with the exact slot target pointers and callback method strings, establish the connection.
- Evidence boundary: the raw dispatch and parser paths above are confirmed by the Client's jump-table entries, direct call targets, byte-read widths, and matching vftable slots. The semantic names of Daily Event Mission success/failure fields, Season Pass record fields, and the meaning of the leading User Info Int32 remain unknown. Do not derive Server SQL semantics or write production handlers from unlabelled fields alone.
- No production Server source, opcode mapping, SQL/schema/migration, runtime configuration, or DB changed. No Release build, runtime test, or Live Client test was performed.

### Next investigation

1. Trace the outbound request and surrounding UI flow for Daily Event Mission raw 1123, then compare it against the now-confirmed raw 756/1625 receive parsers without assigning meaning to value 6 prematurely.
2. Continue the same dispatcher-to-parser method for Schedule Reward (799/1007 and 1579/927), Event Points (1811/1277, 1070/450, 726/2036), and Team Lucky Bag (1227/1237 and 1797/748).
3. Keep Collection Helper 615/312/2051 as a separate protocol family until its own request and receive parser paths are traced.


## 2026-12-16 — Event ACK coverage matrix and raw 1123 caller context

- Enumerated the exact relevant entries in the CNetClientManager::dispatchPacket relative jump table at VA 0x1406E5B88. The shared fallback target is VA 0x1406E59D7. Its code calls the diagnostic formatter with the literal format string "[%s]Unknown. protocol=%s" (string VA 0x141D47D38), so an entry resolving to this target is an unhandled-protocol fallback in this dispatcher, not a typed parser.
- Current receive-side coverage in this dispatcher:
  - Season Pass ACK 1330 and 1743: typed parser cases, traced in the preceding note.
  - Daily Event Mission ACK 756 and failed ACK 1625: typed parser cases, traced in the preceding note.
  - Schedule Reward ACK 1007 and 927: both resolve to the Unknown.protocol fallback.
  - Event Point ACK 1277, 450, and 2036: all resolve to the Unknown.protocol fallback.
  - Team Lucky Bag ACK 1237 and 748: both resolve to the Unknown.protocol fallback.
  - Collection Helper ACK 312 and failed ACK 2051 have separate typed cases (0x1406D01A5 and 0x1406D026F respectively); this remains a separate family, not ordinary Collection Mission or EventChannel Renewal.
- This matrix is scoped to the inspected CNetClientManager::dispatchPacket route. It proves those ACK IDs do not have typed cases in this dispatcher; it does not rule out an alternate channel/dispatcher until that possibility is checked. Do not implement these as if their parsers had been found.
- Revisited the unique direct caller of the raw 1123 request serializer at VA 0x140703250. Its call site is 0x141513D6D inside routine 0x1415136E0. Immediately beforehand, the same routine writes opcode 0x03B1 (945, eServer_MISSION_USER_MISSION_LIST_REQ) and sends it through 0x1406E8F90. The routine also references and loads script/tblEventItemExchangeInfo.txt and script/tblEventItemExchangeRequiredItemInfo.txt (string VAs 0x141F7B388 and 0x141F7B3B0). It is called from 0x141649B7F.
- This surrounding evidence strongly associates the raw1123 request path with an Event Item Exchange / mission-list context, rather than proving it is the EventChannel Renewal Daily Mission page. Keep this as Strongly Supported context, not a final UI ownership claim. The request body remains one Int32 value 6 and the meaning of 6 remains unknown.
- The fact that raw1123 is itself mapped to the Unknown.protocol fallback in the receive dispatcher is expected for an outbound request; its response route is raw756, whose parser is now confirmed.
- No production Server source, opcode map, SQL/schema/migration, runtime configuration, or DB changed. No Release build, runtime test, or Live Client test was performed.

### Next investigation

1. Check whether the Schedule Reward, Event Point, and Team Lucky Bag ACKs have an alternate active receive dispatcher/channel, or whether these CSV entries are simply unsupported by the R188607 Client's main AgentServer dispatcher.
2. Trace the EventChannelRenewal DailyMission script callbacks and their active C++ bindings independently of the Event Item Exchange raw1123 request path.
3. Continue the EventChannel Renewal UI coverage matrix from resources and confirmed request/ACK pairs; do not create Server handlers for fallback ACKs until an alternate parser or authoritative protocol contract is found.


## 2026-12-16 — Daily Mission resource and native class evidence

- Re-inspected the exact R188607 executable's embedded resource/string region for EventChannel Daily Mission. The resource entry EventChannelDailyMission.data is at file offset 0x1CDBB48; it contains UI keys including MissionType, ActionDisBtn, ActionDisBtn2, ActionBtn2, EndDate, DetailBtn, Item%02d, PointLine%d, and the script callback key IEventChannelRenewalDailyMission::onRecvAnniversaryReceiveRewards. It also references GUI resource gui2/2022_Dimension/Lobby/2022_Dimension_Mission_ItemList.gui.
- The binary's RTTI/type-name area independently contains .?AVIEventChannelRenewalDailyMission@@ and .?AVCTREventChannelRenewalDailyMissionPiece@@. It also contains native callable/binder signatures for CTREventChannelRenewalDailyMissionPiece::operator()(CGUIControl*) (including the std::bind-related signature records). This supports the existence of a native Daily Mission interface and a GUI-piece click/callback object in addition to the script resource.
- This is a resource/class linkage finding, not proof that script callback onRecvAnniversaryReceiveRewards is the receiver for raw ACK 756. The only confirmed raw 756 parser remains 0x140761FA0 and its virtual dispatch slot 252; the slot target wrapper's higher-level semantic method name is still unresolved. Keep the script callback and native network callback as separate layers until a concrete registration/call chain connects them.
- The Event Item Exchange association for the raw1123 request remains Strongly Supported by its unique caller's adjacent raw945 Mission User Mission List request and references to tblEventItemExchangeInfo.txt / tblEventItemExchangeRequiredItemInfo.txt. The Daily Mission resource finding does not override that caller context; it instead demonstrates that the Client contains a separate EventChannel Daily Mission UI component whose exact network binding still needs to be traced.
- No production Server source, opcode mapping, SQL/schema/migration, runtime configuration, or DB changed. No Release build, runtime test, or Live Client test was performed.

### Next investigation

1. Trace the native IEventChannelRenewalDailyMission / CTREventChannelRenewalDailyMissionPiece construction and vtable/callback binding to identify which network callback updates the Daily Mission UI.
2. Check whether the 1007/927, 1277/450/2036, and 1237/748 ACKs are intentionally absent from the main AgentServer dispatch or handled by another transport/interface.
3. Continue from the confirmed EventChannel Renewal bootstrap and Season Pass request path; avoid implementing unlabelled ACK families until a parser or authoritative protocol contract is found.


## 2026-12-16 — Daily Mission RTTI and native vtable anchor extended

- Re-materialized the exact Library copy of `trgame_unpacked(1).exe` (50,590,720 bytes; the same R188607 binary snapshot used by the preceding audit) and regenerated its disassembly for this pass.
- Resolved the RTTI TypeDescriptor name `.?AVIEventChannelRenewalDailyMission@@` at file offset `0x2926B10` (VA `0x142927710`). Its RTTI Complete Object Locator records point to the same TypeDescriptor at three subobject offsets: 0, 0x10, and 0x18. This is consistent with a multiple-inheritance/native-interface object layout; it does not by itself identify the semantic role of each base subobject.
- The primary vftable associated with the offset-0 COL is at VA `0x141CDC8D0` (file offset `0x1CDBCD0`). Constructor-like routine `0x1401A3870` writes this vftable pointer to the object; the routine `0x1401A3890` also initializes the same vftable and allocates/initializes an object region of 0x18 bytes when requested. The substantial routine beginning `0x1401A38D0` operates on the object and associated event/mission data. Additional RTTI COL/vftable locations are VA `0x141CDC928` (subobject offset 0x10) and VA `0x141CDC990` (subobject offset 0x18).
- This strengthens the native-class anchor for `IEventChannelRenewalDailyMission` beyond the earlier TypeDescriptor and binder-signature evidence. However, the class's exact C++ method names are not recovered from this vftable, and no direct call/registration chain from its methods to raw ACK 756 parser `0x140761FA0` or callback slot 252 has been demonstrated. Do not identify the script callback `onRecvAnniversaryReceiveRewards` as the ACK 756 handler yet.
- The current analysis does not establish that Schedule Reward ACKs 1007/927, Event Point ACKs 1277/450/2036, or Team Lucky Bag ACKs 1237/748 are handled by another dispatcher. Their main `CNetClientManager::dispatchPacket` entries still resolve to `Unknown.protocol`; alternate-channel coverage remains an open question.
- No Server production source, opcode mapping, SQL/schema/migration, runtime configuration, or DB changed. No build, runtime test, or Live Client test was performed.

### Next investigation

1. Follow callers/constructors of the `IEventChannelRenewalDailyMission` vtable and its subobject vtables to recover the native registration path and identify any network callback bridge.
2. Trace candidate alternate receive dispatchers/interfaces independently for Schedule Reward, Event Point, and Team Lucky Bag; do not treat main-dispatcher fallback as proof of global absence.
3. Keep the EventChannel Daily Mission resource callback, native class, and raw 756 parser as three separate evidence nodes until a concrete edge connects them.


## 2026-12-16 — Daily Mission native object constructor and ACK756 callback boundary

- Extended the native RTTI trace from the vftable to a concrete constructor-like routine at VA `0x1401A43E0`. It installs the three related vftable address points at object offsets `+0x00`, `+0x10`, and `+0x18` (VA address points `0x141CDC9A0`, `0x141CDC938`, and `0x141CDC8E0`) and initializes a larger object region (allocation size observed as `0x1F0`). This matches the three COL subobject offsets previously found for the `IEventChannelRenewalDailyMission` TypeDescriptor. This is strong native object-layout evidence, not yet proof of the exact script binding registration.
- Method VA `0x1401A3890` references the GUI resource string at VA `0x141CDC820`, which is exactly `gui2/2022_Dimension/Lobby/2022_Dimension_Mission_ItemList.gui`, and reads adjacent mission UI keys including `Item%02d` and `PointLine%d`. A second routine at `0x1403F47B8` also references the same GUI resource. This ties the native Daily Mission implementation area to the embedded Mission Item List GUI resource more directly than the previous RTTI-only evidence.
- Rechecked the raw 756 callback-slot wrapper at VA `0x1415EC610` (primary handler slot 252). It copies the parsed result structure into an application object and branches on the first Int32 values 3, 4, 5, and 6. For value 6 it performs several global event/UI-state checks and may call VA `0x1413CC990`; other values skip that branch. These are observed branch values only: their semantic names are unknown, and the wrapper's behavior does not yet prove a connection to the `IEventChannelRenewalDailyMission` object or the script callback `onRecvAnniversaryReceiveRewards`.
- Therefore the evidence graph now has a firmer native Daily Mission object/GUI edge and a separately inspected ACK756 slot-252 application edge, but the edge between those two remains **unproven**. Do not wire ACK756 directly to the Daily Mission handler based only on these adjacent findings.
- No Server production source, opcode mapping, SQL/schema/migration, runtime configuration, or DB changed. No build, runtime test, or Live Client test was performed.

### Next investigation

1. Identify the registration/factory table that constructs the object at `0x1401A43E0` and the script binding for `IEventChannelRenewalDailyMission`.
2. Trace the downstream behavior of `0x1413CC990` and determine whether any of its manager/UI objects are shared with the Daily Mission native object; do not assume that they are.
3. Continue checking alternate receive interfaces for the Schedule Reward, Event Point, and Team Lucky Bag families.


## 2026-12-16 — Refined ACK756 slot-252 branch and Daily Mission constructor boundary

- Re-opened the exact raw756 slot-252 wrapper at VA `0x1415EC610`. It copies the parsed result's first Int32 to an application object, then tests values 3, 4, 5, and 6. Values 3–6 pass through the common record-copy path; only value 6 enters an additional guarded branch.
- The value-6 branch calls a global state accessor at `0x1413AA930`, checks a state object at offset `+0x70`, checks a state integer at `+0x7C == 3`, then checks another object pointer at `+0x5120` and a flag at `+0x18`. If all checks pass, it tail-jumps to `0x1413CC990` with `this = globalObject + 0x5038` and an integer loaded from `globalObject + 0x512C`.
- Routine `0x1413CC990` is also called from a separate routine at `0x1413CDB5B`; its body operates on a manager-like object with fields at `+0xE8`, `+0xF4`, `+0xF8`, and `+0x100`, and iterates 12-byte entries. This supports describing it as a state/list update path, but its business-level identity remains unknown. The presence of this call from ACK756 slot252 is not proof that it updates the EventChannel Daily Mission object.
- Clarified the Daily Mission object construction path: constructor-like routine `0x1401A43E0` installs vtable address points at object offsets `+0x00`, `+0x10`, and `+0x18`, initializes subobjects, and is reached by a tail jump from `0x1401A7D90` (after adjusting RCX by `-0x10`). This is a constructor/helper relationship, not yet a discovered global factory or script registration table. The primary offset-0 vtable setup routines at `0x1401A3870` / `0x1401A3890` remain separate.
- Evidence boundary remains: ACK756 slot252 -> guarded value-6 state/list update is confirmed; Daily Mission native object -> its GUI/resource relationship is supported; the connection between those two nodes remains unproven. Do not label value 6 as a mission type or anniversary event ID without further evidence.
- No production Server source, opcode mapping, SQL/schema/migration, runtime configuration, or DB changed. No build or runtime test was performed.

### Next investigation

1. Identify the global state accessor and the owner/type of the object at `globalObject + 0x5038` used by ACK756's value-6 branch; compare its RTTI/vtable and 12-byte list element semantics before linking it to Daily Mission.
2. Trace the caller of the constructor helper at `0x1401A7D90` upward to find the owner/factory and any script binding registration for the Daily Mission class.
3. Continue alternate receive-path checks for Schedule Reward, Event Point, and Team Lucky Bag ACK families.


## 2026-12-16 — ACK756 value-6 target RTTI resolves to User Book Mission UI

- Re-opened the exact R188607 Client binary and followed the value-6 branch from raw ACK 756's primary handler slot-252 wrapper. The wrapper obtains the application singleton through accessor VA `0x1413AA930`, checks its state fields, then calls VA `0x1413CC990` with `this = singleton + 0x5038` and an integer loaded from singleton offset `+0x512C`.
- The owner of the `+0x5038` subobject is now identified from its actual constructor/vftable RTTI, not inferred from nearby EventChannel strings:
  - Singleton initializer VA `0x1413A9DE0` initializes the object rooted at VA `0x142B51FB0`; accessor `0x1413AA930` uses the thread-local initialization guard and returns that singleton address.
  - The singleton construction path at VA `0x1413AA800` passes `this + 0x5038` to constructor helper VA `0x1413CB520`.
  - `0x1413CB520` installs vftable address point VA `0x141F19FD8`; its preceding Complete Object Locator is VA `0x141F19FD0`.
  - That COL references TypeDescriptor VA `0x142969ED8`, whose exact decorated name is `.?AVCTRUserBookMissionBaseDlg@@`.
- Therefore the ACK756 slot-252 value-6 branch calls into a subobject whose runtime type is `CTRUserBookMissionBaseDlg`. This is a confirmed User Book Mission UI/state path. It is **not** evidence that ACK756's parser callback is the EventChannel Renewal Daily Mission callback.
- This resolves the earlier unknown owner/type of `singleton + 0x5038` and corrects any implication that the value-6 state/list update should be linked to `IEventChannelRenewalDailyMission`. Keep these evidence nodes separate:
  - raw ACK 756 parser -> primary handler slot 252 -> value-6 branch -> `CTRUserBookMissionBaseDlg`: confirmed.
  - `IEventChannelRenewalDailyMission` native class/resource -> Mission Item List GUI: independently supported.
  - raw ACK 756 -> EventChannel Renewal Daily Mission script callback `onRecvAnniversaryReceiveRewards`: still unproven.
- The method at VA `0x1413CC990` accesses the target object's `+0xE8` member and invokes UI/control-related helpers. Its full business semantics and any 12-byte collection element interpretation are not yet established; do not assign names to those fields.
- No production Server source, opcode mapping, SQL/schema/migration, runtime configuration, or DB changed. No build, runtime test, or Live Client test was performed.

### Next investigation

1. Trace the remaining methods/vtable entries of `CTRUserBookMissionBaseDlg` and determine what exact UI state the ACK756 value-6 branch updates; do not conflate User Book Mission with EventChannel Daily Mission.
2. Continue resolving the factory/registration path for `IEventChannelRenewalDailyMission` and its script callback binding.
3. Check alternate receive interfaces for Schedule Reward ACKs 1007/927, Event Point ACKs 1277/450/2036, and Team Lucky Bag ACKs 1237/748 before classifying them as globally unsupported.


## 2026-12-16 — Alternate Client dispatcher scope checked for Event ACK families

- Enumerated the other Client-side methods whose embedded names contain `dispatchPacket`, then inspected their actual function bodies rather than treating the names as proof of an alternate Event route.
- `CCommunityClient::dispatchPacket` is the function beginning at VA `0x1406B72E0` (its function range is present in the PE exception table). It reads a 16-bit opcode and uses two relative jump-table checks: the first accepts the range 1–18; the second compares against maximum `0x4E` (78). This dispatcher therefore cannot be the receive route for Event ACK IDs 450, 748, 927, 1007, 1237, 1277, or 2036.
- `CTCPClientManager::dispatchPacket` is the function beginning at VA `0x1407DE3E0`. Its body manages a queued/buffered TCP work item (state checks and queue bookkeeping around object offsets `+0x27C0` through `+0x27D8`); it does not read a 16-bit application opcode and index an Event ACK parser table. It is not an alternate application-level Event dispatcher.
- This narrows the alternate-route question: the known Community dispatcher is excluded by its opcode range, and the TCP manager method is a lower transport/queue layer. The previously inspected primary `CNetClientManager::dispatchPacket` remains the only identified application-level dispatcher relevant to the Event ACK IDs in this audit. Its typed cases remain Season Pass 1330/1743 and Daily/Event-Mission 756/1625; Schedule Reward, Event Point, and Team Lucky Bag ACKs still resolve to its Unknown.protocol fallback.
- Scope caveat: this does not prove global absence of every possible forwarded/custom route. The embedded symbol `FORWARDTO::PacketHandler::onDispatchPacket` is a separate lead and should be checked before closing the alternate-route investigation. Do not implement the fallback ACK families as unsupported solely from this pass.
- No production Server source, opcode mapping, SQL/schema/migration, runtime configuration, or DB changed. No build, runtime test, or Live Client test was performed.

### Next investigation

1. Inspect `FORWARDTO::PacketHandler::onDispatchPacket` and its callers to determine whether it is a client receive path, server-side forwarding path, or unrelated transport handler.
2. Continue the EventChannel Daily Mission native factory/script-binding trace independently of the User Book Mission callback branch.
3. Once alternate dispatch scope is closed, trace each remaining ACK family only if an active parser or direct sender/callback chain is found; otherwise record the client-side support boundary explicitly.


## 2026-12-16 — Correction: Daily Mission GUI resource VA and owning routine

- Corrected a prior address attribution after checking the exact binary's file-offset-to-VA mapping and the disassembly of the full native routine.
- The embedded strings are:
  - `Item%02d`: file offset `0x1CDBC20`, VA `0x141CDC820`.
  - `gui2/2022_Dimension/Lobby/2022_Dimension_Mission_ItemList.gui`: file offset `0x1CDBC30`, VA `0x141CDC830`.
  - `PointLine%d`: file offset `0x1CDBC70`, VA `0x141CDC870`.
- Therefore VA `0x141CDC820` is the `Item%02d` formatting key, **not** the GUI path. The GUI path is at VA `0x141CDC830`.
- The small routine at VA `0x1401A3890` only installs the primary vftable `0x141CDC8D0` and optionally allocates a 0x18-byte object; it does not itself load or reference the GUI path. The substantial routine beginning at VA `0x1401A38D0` uses the mission UI keys and, near its tail (VA `0x1401A42FC` onward), copies the GUI path string at `0x141CDC830` into a string/object that it initializes.
- This correction does not weaken the Daily Mission native/resource relationship; it makes the address and owning routine precise. Preserve the earlier evidence boundary: no direct raw ACK756-to-EventChannel Daily Mission callback connection has been proven.
- No production Server source, opcode mapping, SQL/schema/migration, runtime configuration, or DB changed. No build or runtime test was performed.


## 2026-12-16 — FORWARDTO alternate path classified as a separate protobuf transport

- Inspected the exact R188607 binary string/resource region and the associated code references for `FORWARDTO::PacketHandler`.
- The binary contains a distinct ForwardTo protocol implementation and generated protobuf metadata:
  - `ForwardToMessageData.proto` and `ForwardToTcpSession.cpp` source-path strings.
  - `FORWARDTO::TcpSession` methods for decrypting/encrypting, parsing, packet send, heartbeat, and key exchange.
  - `FORWARDTO::PacketHandler` methods `onDispatchPacket`, `unpacking`, `processPacket`, `packing`, `isEncrypt`, and `registerHandler`.
  - Distinct command namespace and validation strings `CMD::ECMD_IsValid`, `EDISPATCH`, `DISPATCH_DIRECT`, `DISPATCH_QUEUE`, plus protobuf message names `FORWARDTO.DATA.ECHO` and `FORWARDTO.DATA.ECHO_ACK`.
- This is a separate ForwardTo/TCP/protobuf message transport. The presence of `PacketHandler::onDispatchPacket` does not make it an alternate dispatcher for the game's 16-bit `eServer_*` opcodes. No evidence found in this pass that game ACK IDs 450, 748, 927, 1007, 1237, 1277, or 2036 are registered or decoded by ForwardTo.
- Keep the conclusion bounded: this excludes FORWARDTO as a demonstrated alternate parser for those game ACKs; it does not prove that no application-level bridge can ever relay game-related state through a protobuf message. Such a bridge would require a concrete send/receive call chain or message schema field evidence.
- Additional callback-binding caution: the Daily Mission resource string `IEventChannelRenewalDailyMission::onRecvAnniversaryReceiveRewards` has a code xref from VA `0x1401A5EA3`, but that call passes the string into generic diagnostic/error helper VA `0x1419D0120`. The helper checks global diagnostic state and emits an error/report path; this xref alone is **not** a script registration or callback-binding proof. Retain the UI resource/native class evidence, but do not promote the callback string to a confirmed runtime binding without finding its registration/dispatch site.
- No production Server source, opcode mapping, SQL/schema/migration, runtime configuration, or DB changed. No build or runtime test was performed.

### Next investigation

1. Trace the `FORWARDTO::PacketHandler::registerHandler` registration table and protobuf message handlers only to close whether any game-state bridge exists; do not treat its command IDs as game opcodes.
2. Search for the actual Daily Mission script/native binding registration independently of diagnostic string references; inspect vtable methods and the factory owner of constructor helper `0x1401A7D90`.
3. Continue alternate receive-path checks only where a concrete application-level dispatcher or bridge is identified.


## 2026-12-16 — Daily Mission native object construction chain narrowed

- Re-checked the exact R188607 .text disassembly and all direct code references to the Daily Mission native vftable address points and constructor helpers.
- VA 0x1401A7D90 is a five-byte tail-jump thunk to 0x1401A43E0; it is not an independently observed factory body.
- VA 0x1401A43E0 installs three Daily Mission-related vftable address points (0x141CDC9A0, 0x141CDC938, 0x141CDC8E0) at object offsets +0, +0x10, and +0x18, sets a pointer at +0x1B0, initializes nested members, and returns the supplied object. This is constructor evidence.
- VA 0x1401A38D0 is called directly at 0x1401A4EF4 from the larger routine 0x1401A4E80. The caller iterates a collection of integer values, passes each value as the second argument to 0x1401A38D0, then performs a virtual operation on the corresponding +0x30 child slot. The loop is bounded by 0xF0 bytes with 0x18-byte stride (16 entries). This is consistent with a parent object creating/initializing a fixed set of child controls/components; the integer is an input selector/ID, but its exact meaning is not established.
- The substantial routine 0x1401A38D0 resolves several script/UI resources and invokes generic script/control initialization helpers. Its resource references include Daily Mission keys and the GUI path 0x141CDC830. Together with the constructor/vftable evidence, this supports a native Daily Mission UI component and a child-control construction path.
- The observed direct code references still do not identify a global factory registration, prove the script callback string IEventChannelRenewalDailyMission::onRecvAnniversaryReceiveRewards is bound, or connect raw ACK756/1625 to this EventChannel component. The callback-string xref previously traced into diagnostic reporting remains non-binding evidence.
- Evidence classification: native component and constructor = Confirmed; parent child-control creation path = Strongly Supported; exact factory registry, callback registration, and ACK-to-component connection = Unknown.
- No production Server source, opcode mapping, SQL/schema/migration, runtime configuration, or DB changed. No build or runtime test was performed.

### Next investigation

1. Trace the owner/creator of the parent object used by 0x1401A4E80 and determine where its 16 child selector values originate.
2. Inspect the vftable methods for address points 0x141CDC9A0, 0x141CDC938, and 0x141CDC8E0 to identify lifecycle/event methods and any real callback binder.
3. Keep ACK756/1625 separate until a direct dispatcher-to-component callback chain is established.


## 2026-12-16 — Daily Mission vtable methods and child selector source traced

- Read the exact .rdata pointer arrays at the three constructor-installed address points from the R188607 PE image, rather than relying only on code xrefs.
- Address point 0x141CDC9A0 begins with constructor 0x1401A43E0 and includes method 0x1401A5A90; the rest of its slots are mostly shared/no-op or inherited implementations. Address point 0x141CDC938 includes 0x1401A4990, 0x1401A4AD0, 0x1401A4AF0, 0x1401A4E70, plus shared methods. Address point 0x141CDC8E0 contains the corresponding secondary-interface methods including 0x1401A5D60, 0x1401A5E60, 0x1401A5F10 and related inherited entries. The constructor installs these at object offsets +0, +0x10, and +0x18 respectively.
- The parent method 0x1401A4E80 obtains an integer vector by calling 0x1401ED7B0 with parent field +0x190 as input. It then iterates the returned vector while iterating child slots at parent +0x28 with 0x18-byte stride, invoking 0x1401A38D0 on each child slot with the corresponding vector integer as EDX. The loop is capped at 0xF0 bytes (16 slots) and also respects the returned vector length. Therefore the child selector values are data-derived from the parent +0x190 configuration/state through 0x1401ED7B0, not a fixed list of 16 hardcoded selector constants in this loop.
- The parent setup routine 0x1401A44F0 stores its R9D argument at object +0x148, initializes a related object via 0x1401A6120, and creates a child/collection object. This is consistent with the same component family but does not yet identify the global GUI factory or the upstream caller that supplies its arguments. Direct code calls to 0x1401A44F0 were not found; its address is present in the component vtable, so it is likely reached virtually.
- Method 0x1401A5E60 computes a count from a vector of 24-byte elements, then passes the callback-like string at 0x141CDC7C0 into generic helper 0x1419D0120. The method then branches into state/update work. This reinforces that the callback string is used in a diagnostic/report helper at this site; it is not proof of script callback registration.
- Method 0x1401A5A90 performs control/identifier validation against a global registry and handles named cases, but the examined body does not provide a script callback binder for onRecvAnniversaryReceiveRewards. Do not label this as a callback registration routine.
- Evidence classification: exact vtable layouts and child selector source = Confirmed; association of parent setup with the Daily Mission UI component = Strongly Supported; upstream factory registration, script callback binding, and raw ACK756/1625 delivery = Unknown.
- No production Server source, opcode mapping, SQL/schema/migration, runtime configuration, or DB changed. No build or runtime test was performed.

### Next investigation

1. Trace the virtual call path into parent setup 0x1401A44F0 and identify the upstream owner/factory that supplies the parent +0x190 selector source.
2. Inspect helper 0x1401ED7B0 and its backing data to decode what the returned selector integers represent; do not assume they are mission IDs until their data source is established.
3. Continue to keep ACK756/1625 separate until a direct network dispatcher-to-component callback chain is proven.


## 2026-12-16 — Selector helper implementation characterized

- Further disassembly of helper 0x1401ED7B0 shows it is not a simple hardcoded selector-array getter. It initializes an output collection, traverses a global ordered/tree-like registry, compares a registry node field at +0x1C against the 32-bit key passed in EDX, and builds/updates a result collection from matching registry entries. It also reads associated entry fields (including +0x20 and +0x30) while filtering/constructing the output.
- In the Daily Mission parent method 0x1401A4E80, EDX is loaded from parent +0x190 before calling 0x1401ED7B0; the output collection is then used to configure up to 16 child slots. This confirms the child selectors are dynamically derived from a registry query keyed by parent +0x190, but the semantic meaning of the key and registry entries remains unknown.
- The same helper 0x1401ED7B0 has additional callers at 0x1404032F8 and 0x1404047D1, showing it is shared infrastructure rather than a Daily Mission-specific parser or callback binder.
- Evidence classification: registry traversal/filtering behavior = Confirmed; interpretation as Daily Mission child-control configuration = Strongly Supported; business meaning of key/entries and relationship to network Event ACKs = Unknown.
- No production Server source, opcode mapping, SQL/schema/migration, runtime configuration, or DB changed. No build or runtime test was performed.

### Next investigation

1. Identify the global registry accessed by 0x1401ED7B0 and its node type/registration sites, then decode the selector key and entry fields from actual data.
2. Trace the upstream virtual lifecycle path into the Daily Mission parent setup, without conflating resource construction with network callback registration.
3. Keep ACK756/1625 separate until a direct network dispatcher-to-component callback chain is proven.


## 2026-12-16 — Daily Mission selector registry owner identified as CMissionMsgDispatcher

- Continued the R188607 Client reverse-engineering from the previously characterized helper VA `0x1401ED7B0`, following its global accessor and backing object rather than stopping at the generic tree traversal.
- The helper obtains its global object from accessor VA `0x141722140`. That accessor lazily initializes a singleton rooted at VA `0x142B648D0`; the singleton's vftable address point is VA `0x141F65028`.
- Parsed the Complete Object Locator immediately preceding that vftable (`0x141F65020`). Its TypeDescriptor resolves to the exact decorated RTTI name `.?AVCMissionMsgDispatcher@@`. Therefore the global object used by `0x1401ED7B0` is a `CMissionMsgDispatcher` instance, not an anonymous Daily Mission-only registry.
- The singleton constructor path includes VA `0x141721E00`, which installs the `CMissionMsgDispatcher` vftable and accesses the same singleton. A separate initializer at VA `0x141C56FD0` passes the singleton address to that constructor path. This supports the singleton ownership chain; it does not by itself establish which application feature registered every entry.
- Revisited the helper's actual lookup sequence:
  - It uses the caller's 32-bit selector as a filter against a field at offset `+0x1C` in a record returned through the dispatcher's nested ordered-map structure.
  - Before that comparison, it resolves a record using a key stored at offset `+0x20` in an outer tree node, then reads additional record state (including `+0x30`) to decide whether to add a selector to the output vector.
  - The Daily Mission parent at VA `0x1401A4E80` supplies its own field `+0x190` as this selector and uses the returned integers to configure child controls. Thus the parent queries a shared mission-message-dispatch registry; it does not read a fixed list of mission IDs from its own resource.
- Evidence classification:
  - `0x141722140` singleton -> `CMissionMsgDispatcher` RTTI/vftable: **Confirmed**.
  - `0x1401ED7B0` querying the dispatcher's nested ordered-map records and filtering on record `+0x1C`: **Confirmed**.
  - Daily Mission parent `+0x190` being the query selector used to derive child-control configuration: **Confirmed**.
  - Business meaning of the selector, outer map key, record fields, and whether the returned values are mission type IDs, message IDs, or UI registration keys: **Unknown**. Do not assign semantic names yet.
  - This still does not connect ACK756/1625 to the EventChannel Daily Mission script callback.
- No production Server source, opcode mapping, SQL/schema/migration, runtime configuration, or database changed. No build, runtime test, or Live Client test was performed.

### Next investigation

1. Trace the registration/insertion paths that populate the `CMissionMsgDispatcher` nested maps, including the meaning of record fields `+0x1C`, `+0x20`, and `+0x30`.
2. Trace where the Daily Mission parent field `+0x190` is initialized and identify the source of its selector key.
3. Use the resulting concrete registry evidence to decide whether this native UI component consumes mission message registrations or a more generic UI category; do not equate it with the Daily Event Mission network ACK family without a direct call chain.


## 2026-12-16 — Daily Mission parent selector resolved to script property MissionType

- Continued tracing the source of the selector passed by the EventChannel Renewal Daily Mission parent into `CMissionMsgDispatcher`.
- In the native Daily Mission component initialization routine around VA `0x1401A38D0`, the parent field `+0x190` is first initialized to `-1` at VA `0x1401A429F`.
- The same routine later reads a script/UI property using the exact key string `MissionType` at VA `0x141CDC778` (key reference at VA `0x141CDC778`; associated script key/value read helper calls at `0x1401A640B` and `0x1419503B0`). The resulting integer is stored directly into parent field `+0x190` at VA `0x1401A6418`.
- The parent method `0x1401A4E80` loads that exact field into EDX and passes it to `0x1401ED7B0`. The latter queries the `CMissionMsgDispatcher` registry and filters records on the mission-type field at record offset `+0x1C`.
- This closes the selector's source: the query key is the Daily Mission resource's configured **MissionType** value, not an arbitrary guessed ID and not a fixed list compiled into the parent. The returned integers are then used to initialize the corresponding child controls. Do not rename those returned integers as mission IDs or packet IDs until their record semantics are independently established.
- Evidence classification:
  - Parent `+0x190` is assigned from the script property `MissionType`: **Confirmed**.
  - The parent passes that value to the shared `CMissionMsgDispatcher` registry query: **Confirmed**.
  - Registry record `+0x1C` is the field compared against this MissionType value: **Confirmed**.
  - Meaning of registry record `+0x20`, `+0x30`, and the integers returned for child-control setup: **Unknown**.
  - Any link from this UI selector registry to raw ACK756/1625 or the Anniversary reward callback: **Unproven**.
- No production Server source, opcode mapping, SQL/schema/migration, runtime configuration, or database changed. No build or runtime test was performed.

### Next investigation

1. Trace the registration/insertion sites that populate `CMissionMsgDispatcher` records and decode the meaning of fields `+0x20` and `+0x30`.
2. Inspect the exact EventChannel Renewal Daily Mission resource data/configuration to determine the runtime MissionType value only if the serialized resource representation can be read without guessing.
3. Keep the native Daily Mission component and network ACK756/1625 routes separate until a direct dispatch/callback chain is found.


## 2026-12-16 — CMissionMsgDispatcher's native mission-data loading path separated from EventChannel networking

- Continued the R188607 Client analysis from the confirmed `CMissionMsgDispatcher` singleton and inspected its RTTI-backed virtual methods, constructor, and nearby loader/error strings.
- The binary embeds the following explicit native loader/resource identities in the same mission subsystem:
  - `CMissionMsgDispatcher::loadInfoFile`
  - `script/mission/EssenMissionInfo.txt`
  - `script/mission/EssenMissionConditionGroup.txt`
  - `script/mission/EssenMissionConditionGroupList.txt`
  - `script/mission/EssenMissionRewardInfo.txt`
  - `CMissionConditionInfoLoader::loadMissionInfo`
  - `CMissionConditionInfoLoader::loadConditionInfo`
- Code references to the `CMissionMsgDispatcher::loadInfoFile` diagnostic label occur in the singleton's loader/error handling region. This establishes that the dispatcher is part of the Client's general Essen mission metadata subsystem, with file-backed mission/condition/reward definitions. It is not a class that can be assumed to be exclusive to EventChannel Renewal Daily Mission.
- The RTTI-backed object at VA `0x142B648D0` is initialized by accessor `0x141722140`; constructor `0x141721E00` installs the vftable address point `0x141F65028`, initializes several collections/subobjects, and invokes its subordinate initialization path. The vtable includes mission-subsystem methods, while the resource/error strings identify the data-loading role.
- The virtual method at VA `0x141729ED0` accepts a tagged data block whose leading 32-bit tag must equal `0x0B`; it then parses a vector of 24-byte records and dispatches on a per-record tag/value through helper `0x14172A370`. The latter validates/dispatches a bounded code range (1–25) into a small number of branches, including a path that checks application singleton state and calls a virtual method on a nested object. This is evidence of typed mission-data/message registration processing, but the exact meaning of the record tags and nested callback is not yet established.
- The constructor and loader evidence clarifies the scope of the earlier selector discovery:
  - Daily Mission UI resource property `MissionType` is definitely the key passed into `CMissionMsgDispatcher`'s shared registry query.
  - The queried registry belongs to the general mission dispatcher, which also loads Essen mission/condition/reward metadata.
  - This makes a shared mission-metadata/message-dispatch role more plausible than an EventChannel-exclusive registry, but does **not** prove the Daily Mission Renewal UI and the Essen mission loader share the same business records in every runtime mode.
- Evidence classification:
  - `CMissionMsgDispatcher` owns the singleton and has explicit Essen mission metadata loaders/resources: **Confirmed**.
  - Its tagged type-11 virtual path parses fixed-stride records and performs typed dispatch: **Confirmed**.
  - Interpretation of those records as registrations for a particular Daily Mission UI callback or as network ACK dispatch entries: **Unknown**.
  - A direct connection from raw ACK756/1625 to `IEventChannelRenewalDailyMission::onRecvAnniversaryReceiveRewards`: **Still unproven**.
- No Production Server source, opcode mapping, SQL/schema/migration, runtime configuration, or database changed. No build or runtime test was performed.

### Next investigation

1. Trace the caller/loader that supplies tagged type-11 blocks to `CMissionMsgDispatcher` and identify their source files/data structures.
2. Identify the exact field semantics in the 24-byte records and the typed dispatch codes without assigning business names from numeric values alone.
3. Independently trace the EventChannel Renewal Daily Mission factory/script binding and ACK756/1625 route; do not infer the network callback from the shared mission subsystem's existence.
4. After closing that separation, continue the other Event ACK families only through concrete receive interfaces and parser/callback evidence.


## 2026-12-16 — CMissionMsgDispatcher type-11 virtual slot and typed-record dispatch narrowed

- Re-generated the R188607 .text disassembly from the supplied executable and rechecked the dispatcher's RTTI-backed vftable at VA 0x141F65028.
- The vftable entry at byte offset +0x68 is VA 0x141729ED0; the preceding entry at +0x60 is VA 0x141729EC0. The constructor at 0x141721E00 installs this vftable. This pins the previously observed tagged type-11 parser to a concrete virtual interface slot, rather than an unrelated free-standing helper.
- Method 0x141729ED0 rejects input unless the first DWORD is 0x0B, reads the next DWORD as a selector passed to 0x14172A370, and iterates a vector whose element stride is 24 bytes. For each record, it examines the leading DWORD and uses additional DWORDs from the record when constructing its output list. Visible branches explicitly distinguish leading values 0x64 (100), 0x2BC (700), and 0xC8 (200); this is a structural observation only, not a semantic naming of those values.
- Helper 0x14172A370 traverses an ordered tree rooted through the dispatcher object's subobject at +0x18, compares the requested selector against a node field at +0x1C, reads a value at +0x20, and dispatches that value through a bounded 1–25 jump table. One branch consults application singleton state and, after several guarded lookups, invokes a nested object's virtual slot +0x18. The exact business meaning of the code values and nested call remains unknown.
- The vftable's nearby .rdata also contains the exact script/mission/EssenMissionInfo.txt path and CMissionMsgDispatcher::loadInfoFile diagnostic label, consistent with the already-established general Essen mission metadata scope. This still does not identify the caller that supplies a type-11 block or prove that the nested callback is the EventChannel Renewal Daily Mission reward callback.
- Evidence classification:
  - Type-11 parser is a CMissionMsgDispatcher virtual method at vftable slot +0x68: **Confirmed**.
  - Type-11 input contains a 24-byte-stride record vector and performs typed dispatch based on record fields: **Confirmed**.
  - Semantic labels for record values 100/200/700, dispatch codes 1–25, and the nested virtual callback: **Unknown**.
  - Source/loader call site supplying type-11 blocks and any network ACK756/1625 connection: **Unknown / unproven**.
- No production Server source, opcode mapping, SQL/schema/migration, runtime configuration, or database changed. No build, runtime test, or Live Client test was performed.

### Next investigation

1. Trace the call sites that invoke vtable slot +0x68 on CMissionMsgDispatcher instances and identify the tagged block producer.
2. Decode the 24-byte record fields and the 1–25 dispatch table by following each branch to its concrete state/object effect; do not infer names from numeric constants.
3. Continue independent tracing of the EventChannel Daily Mission factory/script callback and ACK756/1625 receive route.

## 2026-12-16 — Correction: CMissionMsgDispatcher type-11 vtable offset and record stride

- Revalidated the vftable directly from the executable's .rdata bytes at address point VA 0x141F65028. The entry at address point +0x58 is VA 0x141729EC0 (a short tag-check/thunk), and the entry at address point +0x60 is VA 0x141729ED0 (the full vector-processing method). The previous note that identified +0x68 as the type-11 method was an address-point indexing error; +0x68 actually points to a generic stub at VA 0x140029BC0. Treat +0x60 as the confirmed slot for 0x141729ED0.
- Corrected the source-record stride. Method 0x141729ED0 computes the input element count using the end-minus-begin byte length and the multiply/shift sequence for division by 20, and advances the source pointer by 0x14 bytes per iteration. Therefore the input records are **20 bytes**, not 24 bytes as previously documented. The 24-byte claim is superseded and must not be used in any parser design.
- Per 20-byte record, the visible code reads the leading DWORD at +0x00, a repeat/count DWORD at +0x08, and a value DWORD at +0x0C. The DWORD at +0x04 and trailing DWORD at +0x10 are not yet assigned semantics. The parser builds an intermediate vector of 8-byte pairs. Visible leading tags are transformed as follows: 100 -> 100; 700 -> 700; 200 -> 300; 500 -> 400; 400 -> 200. The count/value fields are used to repeat/populate the intermediate pairs. These are structural transformations only; do not label the tags as mission IDs or reward types.
- After building the intermediate vector, the method applies the result of the CMissionMsgDispatcher tree lookup (bounded codes 1–25) through a second switch. Observed mappings are: code 1 -> 13; 2 -> fallback 17; 3 -> 28; 4–6 -> 33; 7–9 -> 73; 10–13 -> 76; 14–16 -> 95; 17–23 -> fallback 17; 24 -> 183; 25 -> 221. It then passes the intermediate vector and mapped value to helper 0x140D67B80. These numeric values remain unnamed because their business meaning is not established.
- The helper 0x14172A370 searches the dispatcher's tree rooted at object +0x18, compares the selector against node +0x1C, reads the node's code at +0x20, and uses that code in its own small switch. Only codes 1 and 3–6 take the branch that consults the application singleton and may call a nested object's virtual +0x18; code 2 and codes 7–25 return zero in the inspected implementation. The nested callback's business role remains unknown.
- Additional cross-check: method 0x141726C30 iterates another dispatcher-owned ordered collection at object +0x70, copies two DWORD fields from each node into a 8-byte local record, and calls 0x1417256E0; after the loop it reports through diagnostic helper 0x1419D0120 and string VA 0x141F658D8. This is a separate observed dispatcher path and is not proof that it supplies the type-11 payload.
- Evidence classification:
  - Full type-11 method address and vtable slot +0x60: **Confirmed**.
  - Input record stride of 20 bytes and visible field accesses at +0x00, +0x08, +0x0C: **Confirmed**.
  - Previous 24-byte stride and +0x68 slot: **Superseded / incorrect**.
  - Numeric tag transformations and dispatch-code mapping above: **Confirmed as code behavior; business semantics Unknown**.
  - Producer/caller of type-11 blocks and direct relation to EventChannel Renewal Daily Mission or ACK756/1625: **Still Unknown / unproven**.
- No production Server source, opcode mapping, SQL/schema/migration, runtime configuration, or database changed. No build, runtime test, or Live Client test was performed.

### Next investigation

1. Trace the actual caller of CMissionMsgDispatcher vtable slot +0x60 and the producer of the tagged type-11 block; avoid treating the separate 0x141726C30 diagnostic/collection path as that caller.
2. Trace the origin and semantics of the tree node fields +0x1C and +0x20, then follow the nested virtual call only as far as its concrete implementation permits.
3. Continue the independent EventChannel Renewal Daily Mission factory/script-binding and ACK756/1625 route investigation.

## 2026-12-16 — Clarification to the type-11 selector-code branch map

- A final branch-table cross-check clarifies the helper 0x14172A370 behavior recorded immediately above. Selector code 1 and codes 3–6 take the short branch at 0x14172A3EA (application accessor 0x140089930 followed by 0x141813360). Code 2 takes the zero-return branch at 0x14172A44F. Codes 7–25 take the guarded branch at 0x14172A3FF; that branch checks application state and nested pointers and may invoke the nested object's virtual slot +0x18. If its guards fail, it returns zero; if the call path succeeds, it returns the original selector code.
- This corrects the preceding sentence that had attributed the guarded nested-object branch to codes 1 and 3–6. The accurate distinction is: 1 and 3–6 -> short accessor/helper path; 2 -> zero; 7–25 -> guarded nested-object path. No business meaning is assigned to any code.

## 2026-12-16 — Type-11 record field-use correction from fresh R188607 disassembly

- Re-materialized the exact Library Client artifact `trgame_unpacked(1).exe` (50,590,720 bytes) and regenerated the complete `.text` disassembly with `llvm-objdump`. The binary SHA-256 matches the previously audited artifact: `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`.
- Re-read the full body of `CMissionMsgDispatcher` method VA `0x141729ED0`, including every branch over the 20-byte-stride source vector. The earlier summary that called source DWORD `+0x0C` the visible value field is not supported by this method's actual loads and is superseded below.
- Per iteration, the method loads a 16-byte window from the current record base and advances the record pointer by `0x14` (20) bytes. The visible code reads the tag at `+0x00`; it does **not** visibly load the DWORD at `+0x0C` or the trailing DWORD at `+0x10` in this parser path. Do not assign semantics to either field from this method.
- The value/count use is tag-dependent:
  - For leading tag `100`, DWORD `+0x08` is tested as a positive repeat count; DWORD `+0x04` is paired with the normalized tag `100`, and that pair is appended once per repeat.
  - For leading tag `700`, the pair uses normalized tag `700` and DWORD `+0x08` as its paired value.
  - For leading tags `200`, `500`, and `400`, the normalized tags are respectively `300`, `400`, and `200`; the paired value is read from DWORD `+0x08` for the first two, and from DWORD `+0x04` for tag `400`.
  - The intermediate vector therefore contains 8-byte pairs, but the second DWORD is not a single uniform source offset across all tag variants. Preserve this conditional distinction; do not flatten it into a generic `count/value` record model.
- The 20-byte stride remains confirmed. The source DWORDs at `+0x0C` and `+0x10` remain unassigned/unused in the inspected method. This does not prove that other consumers never use them.
- The selector lookup and downstream mapped values remain as previously documented; no business semantics are assigned to the numeric tags or outputs.
- Investigation boundary: this pass did not identify a proven external caller of vtable slot `+0x60`, nor the producer of its type-11 block. It also did not connect the type-11 path to EventChannel Renewal Daily Mission or ACK756/1625.
- No Production Server source, opcode mapping, SQL/schema/migration, runtime configuration, or DB changed. No build, runtime test, or Live Client test was performed.

### Next investigation

1. Continue tracing the producer/caller of the tagged type-11 block, keeping the distinct per-tag field use above intact.
2. Continue the independent EventChannel Renewal Daily Mission UI/factory and ACK756/1625 receiver investigation.
3. Only after a direct receive-to-component chain is established, proceed to the remaining EventChannel ACK families.


## 2026-12-16 — Type-11 virtual-dispatch caller candidate

- A focused scan of the fresh full .text disassembly found an indirect-call site at VA 0x141B98C4F: the caller loads the object vptr from [RBX], prepares two local 16-byte records as RDX and R8, then invokes virtual slot +0x60 via call [RAX+0x60].
- This call is inside helper VA 0x141B982A0, reached from multiple typed-value conversion helpers. The same helper contains adjacent dispatch paths for virtual slots +0x68 and +0x70, supporting the interpretation that it is a generic typed-record conversion/dispatch layer.
- The call-site argument shape is compatible with the already identified CMissionMsgDispatcher slot +0x60 method (RDX points to a 16-byte tag/selector descriptor; R8 points to a 16-byte record window). This is a Strongly Supported candidate call path, not yet a confirmed call to CMissionMsgDispatcher: the dynamic vtable value of RBX at this site has not been proven to be dispatcher vtable 0x141F65028, and the originating caller/context remains to be traced.
- The call site narrows the search to the generic typed-value conversion path. It does not yet identify the source file/loader instance producing the mission Type-11 vector, nor prove that the Type-11 payload originates from EssenMissionInfo.txt or is used by EventChannel Renewal Daily Mission.
- No change to the previously corrected 20-byte record stride or tag-dependent field use. No business semantics assigned.
- No Production Server source, opcode mapping, SQL/schema/migration, runtime configuration, or DB changed. No build, runtime test, or Live Client test was performed.

### Next investigation

1. Trace the object passed as RBX to helper 0x141B982A0 and establish whether its runtime vtable can be CMissionMsgDispatcher at the +0x60 call.
2. Trace the upstream caller/context and the producer of the tagged 20-byte vector.
3. Keep this generic metadata path separate from the EventChannel Renewal Daily Mission/ACK756 investigation until a direct chain is found.


## 2026-12-16 — Re-trace of the 0x141B98C4F virtual +0x60 candidate

- Regenerated the complete .text disassembly from the exact supplied Client binary (SHA-256 unchanged: 9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4).
- Re-opened the complete routine containing VA 0x141B98C4F. The indirect call is real: it loads a vptr from the object passed in R8/RBX and invokes slot +0x60; RDX and R8 at that call are pointers to two local 16-byte descriptors.
- The call is inside routine VA 0x141B989F0, which first reads a type discriminator at descriptor offset +0x08 and branches through a type-dispatch table. The +0x60 call is one branch of this generic typed-object conversion routine; adjacent branches invoke slots +0x68 and +0x70. This establishes a generic interface conversion/dispatch context, not a mission-specific call by itself.
- Traced the direct caller to VA 0x141B39D2B in routine VA 0x141B39CE0. That caller prepares a descriptor from fields of its own object, passes its subobject at +0x38 as the conversion destination, and passes the incoming source object through R8. The source object's dynamic vptr at the +0x60 call remains unresolved.
- The static CMissionMsgDispatcher vtable address point 0x141F65028 still has 0x141729ED0 at slot +0x60, but no evidence yet proves that the source object at 0x141B98C4F has this vtable or derives from that dispatcher. The call site therefore remains a candidate interface match only.
- Important boundary: this trace does not prove that the call processes the 20-byte Type-11 vector. It narrows the candidate to a generic typed-object conversion path and identifies the immediate caller, but does not establish the runtime type, the tagged-block producer, the EssenMissionInfo loader, or any EventChannel/network ACK relationship.
- Evidence classification: indirect slot +0x60 call and its generic typed-conversion context **Confirmed**; immediate caller 0x141B39D2B **Confirmed**; runtime source vtable == CMissionMsgDispatcher **Unknown**; Type-11 producer/20-byte block connection **Unknown**; EventChannel Renewal Daily Mission or ACK756/1625 connection **Unproven**.
- No Production Server source, opcode mapping, SQL/schema/migration, runtime configuration, or DB changed. No build, runtime test, or Live Client test was performed.

### Next investigation

1. Trace the incoming source object to routine 0x141B39CE0 and identify its concrete constructor/vtable lineage.
2. Determine which descriptor discriminator selects the +0x60 branch and whether that branch can receive the CMissionMsgDispatcher object type.
3. Continue independently tracing the EventChannel Renewal Daily Mission factory/script callback and ACK756/1625 receiver; do not merge the two paths without a direct chain.


## 2026-12-16 — RTTI classification of the +0x60 conversion candidate

- Continued the previous re-trace by mapping the RTTI Complete Object Locator pointers adjacent to the relevant function-pointer region in .rdata. The referenced TypeDescriptors decode to exact decorated names:
  - .?AVDataPiece@converter@util@protobuf@google@@
  - .?AVDefaultValueObjectWriter@converter@util@protobuf@google@@
  - .?AVNode@DefaultValueObjectWriter@converter@util@protobuf@google@@
- The immediate caller routine VA 0x141B39CE0 and neighboring methods lie in this Google Protobuf util::converter RTTI/vtable region. This is strong evidence that the observed +0x60 indirect call is part of a generic Protobuf object-writer/data conversion path, not a mission-specific registration call by itself.
- The prior candidate at 0x141B98C4F must therefore be downgraded as evidence for the Type-11 CMissionMsgDispatcher path. The call itself and the generic conversion context are Confirmed; the source object's exact dynamic vtable at runtime remains unobserved. There is no proven connection to CMissionMsgDispatcher, its 20-byte Type-11 vector, EssenMissionInfo.txt, EventChannel Renewal Daily Mission, or ACK756/1625.
- This does not disprove that Protobuf may be used somewhere in a mission metadata loading pipeline; it only means this call site is not sufficient to establish that relationship. Keep the Type-11 producer/caller search open and do not use this call site as its confirmed caller.
- Evidence classification: nearby RTTI identifies Google Protobuf converter types Confirmed; the +0x60 call belongs to a generic conversion/interface dispatch region Strongly Supported; this is the CMissionMsgDispatcher Type-11 caller Not established / likely unrelated; EventChannel networking relationship Unproven.
- No Production Server source, opcode mapping, SQL/schema/migration, runtime configuration, or DB changed. No build, runtime test, or Live Client test was performed.

### Next investigation

1. Resume the Type-11 producer search from the CMissionMsgDispatcher constructor/loader and typed metadata input, excluding the Google Protobuf converter call site unless a direct object/type chain later proves it relevant.
2. Independently trace the EventChannel Renewal Daily Mission factory/script binding and ACK756/1625 receive route.
3. Once a direct EventChannel component/receiver chain is established or the path is demonstrably exhausted, continue Schedule Reward, Event Point, and Team Lucky Bag receive-side audits.


## 2026-12-16 — Anniversary Receive Reward ACK771 receive path

- Correctly indexed the main CNetClientManager::dispatchPacket relative jump table: the switch subtracts 2 from the 16-bit opcode before indexing table base image RVA 0x6E5B88. Therefore ACK771 uses table index 769 and enters case label VA 0x1406DAFA1. This corrects the earlier exploratory table lookup that used the raw opcode as the index.
- ACK771 is a typed case in this main receive dispatcher. Its case calls parser VA 0x14078BB10 with the input packet reader and listener context; it does not go to the Unknown.protocol fallback.
- Parser 0x14078BB10 reads a leading byte. If it is zero, it additionally reads two 32-bit values, another byte, a 32-bit repeat count, and that many 32-bit values. For each repeated value it constructs a 20-byte record with observed fields: DWORD +0x00 = 100; DWORD +0x04 = repeated value; DWORD +0x08 = 1; QWORD +0x0C = 0x7FFFFFFF. It later reads another 32-bit value and conditionally copies a block of fields from the listener/context object before dispatch. If the leading byte is nonzero, the parser takes a shorter path. Do not assign business semantics to these fields yet.
- At the end of this parser, it invokes the listener object's virtual slot at byte offset 0x1118 (slot index 547), passing the leading byte as EDX and the resulting vector-like range as R8. In the RTTI-backed primary CTRNetEventHandler vftable at VA 0x141F51F08, slot 547 resolves to wrapper VA 0x1415DE500. Thus ACK771 -> parser 0x14078BB10 -> CTRNetEventHandler slot547/wrapper 0x1415DE500 is Confirmed.
- Wrapper 0x1415DE500 receives the same status/vector-shaped arguments and iterates the records at 20-byte stride while notifying several global observer/manager interfaces. The exact subscriber registration and the final component invoked from those observer lists remain unresolved.
- Separately, native Daily Mission interface IEventChannelRenewalDailyMission has an RTTI-backed secondary vtable address point at VA 0x141CDC8E0. Its slot +0x18 points to method VA 0x1401A5E60 (the method identified by callback string IEventChannelRenewalDailyMission::onRecvAnniversaryReceiveRewards). That method also receives a status value in EDX and a vector-like range in R8, calculates its element count using 20-byte stride, and calls a generic reporting/helper path. The method signature/stride is structurally compatible with the ACK771 wrapper arguments.
- Evidence boundary: ACK771 receive/parser/wrapper route **Confirmed**; Daily Mission callback's 20-byte vector/status signature **Confirmed**; ACK771 wrapper -> this exact IEventChannelRenewalDailyMission method **Strongly Supported by signature/stride and event naming, but direct subscriber call/registration is not yet proven**. Do not yet state that ACK771 definitively drives this UI callback.
- The opcode CSV lists ANNIVERSARY_RECEIVE_REWARD_REQ=1033 and ANNIVERSARY_RECEIVE_REWARD_ACK=771; 1033 is an outbound request and should not be expected as an incoming typed case. CSV Wire=b1 is not the complete parser schema; the disassembly shows additional reads on the zero-status path.
- The parser-generated 20-byte records resemble the 20-byte tag/value records previously observed in the Type-11 method (tag 100, value at +4, count at +8), but that structural resemblance alone does not connect ACK771 to CMissionMsgDispatcher or its Type-11 loader.
- No Production Server source, opcode mapping, SQL/schema/migration, runtime configuration, or DB changed. No build, runtime test, or Live Client test was performed.

### Next investigation

1. Trace the observer-list registrations used by wrapper 0x1415DE500 and prove or disprove whether an IEventChannelRenewalDailyMission subobject is registered as a subscriber.
2. Trace the outbound ANNIVERSARY_RECEIVE_REWARD_REQ=1033 sender and its caller/UI context, then compare the request fields with ACK771 parser behavior.
3. Keep Type-11 CMissionMsgDispatcher metadata and ACK771's structurally similar 20-byte records separate unless a direct caller/data path is demonstrated.


## 2026-12-16 — ACK771 fan-out wrapper and Daily Mission callback separation

- Re-inspected the full ACK771 wrapper VA 0x1415DE500. It walks the input vector using 20-byte records and fans each record/status pair into multiple independently stored observer/interface slots:
  - global interface pointer slot VA 0x142AE03C8, virtual slot +0x38;
  - global interface pointer slot VA 0x142AE03D0, virtual slot +0x10;
  - TLS-backed/singleton accessor VA 0x1403113F0, returned object's virtual slot +0x28;
  - after the record loop, another global manager obtained via VA 0x14018DF50, with a nested object at +0x08 and virtual slot +0x40, plus another nested object at +0x10 and virtual slot +0x18;
  - the wrapper also calls the +0x30 virtual slot on a global interface at VA 0x142AE03E0.
- The wrapper's final path performs a keyed lookup through manager VA 0x14018DF50 and helper VA 0x1405D21D0 using the ACK status and a thread-local value, then consults another global object from VA 0x14003B050. This is a generic observer/registry routing path; the exact runtime subscriber objects and their class identities are not statically established by this trace.
- The three global interface slots at 0x142AE03C8/0x142AE03D0/0x142AE03E0 are initialized/cleared by common manager setup and contain dynamically assigned pointers. Their initializers do not statically install the Daily Mission interface address point. No static relocation/reference to the Daily Mission callback method was found outside its own interface vtable entry at VA 0x141CDC8F8.
- Re-inspected Daily Mission callback VA 0x1401A5E60: it receives a status DWORD and vector range, computes the record count using 20-byte stride, calls generic helper 0x1419D0120 with strings at 0x141CDC6F8 and 0x141CDC7C0, and on status==0 executes additional state/UI update calls using its parent object fields +0x148, +0x14C and +0x17C. This confirms the callback is a real Daily Mission component method, but does not prove it is registered in the ACK771 wrapper's observer registry.
- The Daily Mission constructor VA 0x1401A43E0 installs the three interface vtable address points 0x141CDC9A0, 0x141CDC938 and 0x141CDC8E0 at object offsets +0, +0x10 and +0x18. Its only direct code xref remains the adjustment thunk at 0x1401A7D90 (which subtracts 0x10 from RCX then tail-jumps to the constructor); the upstream factory/registration that invokes this thunk is still unresolved.
- Evidence classification: ACK771 wrapper's 20-byte record fan-out into multiple observer interfaces **Confirmed**; Daily Mission callback implementation and 20-byte stride **Confirmed**; existence of a generic keyed observer/registry path **Confirmed**; identity of any ACK771 observer as IEventChannelRenewalDailyMission **Unknown**; direct ACK771 -> Daily Mission callback chain **Not yet proven**.
- Important caution: matching 20-byte stride and status argument are not sufficient to merge two interfaces. Do not implement a direct ACK771-to-DailyMission call or server behavior on this basis.
- No Production Server source, opcode mapping, SQL/schema/migration, runtime configuration, or DB changed. No build, runtime test, or Live Client test was performed.

### Next investigation

1. Identify concrete classes and registration sites that populate global observer slots 0x142AE03C8/0x142AE03D0/0x142AE03E0 and the keyed registry owned by 0x14018DF50; compare their vtables against the Daily Mission interface only after class identity is established.
2. Trace the Daily Mission constructor thunk 0x1401A7D90 into its runtime factory/registration path.
3. Trace outbound ANNIVERSARY_RECEIVE_REWARD_REQ=1033 sender/caller independently; do not infer it is the request corresponding to this Renewal UI callback solely from the shared Anniversary label.


## 2026-12-16 — Daily Mission GetBtn outbound request 1033 identified

- Re-traced the only serializer body that writes opcode 0x0409 (decimal 1033) in the R188607 Client. Builder VA 0x14070BB30 writes the 16-bit opcode 1033, then two 32-bit caller-supplied values (EDX and R9D), then one caller-supplied byte (R8B), and submits the packet through the normal send path at 0x1406E8F90. This is a confirmed application-body layout for this builder; the business meaning of the three values remains unknown.
- Found a direct call to this builder inside the native EventChannel Renewal Daily Mission code region: VA 0x1401A5C09, within routine VA 0x1401A5A90. The caller first compares the UI action string against the exact resource string "GetBtn" (VA 0x141CD0B44), and only on that matching action invokes builder 0x14070BB30. It supplies EDX from the component object's +0x160 field, R9D from +0x164, and R8B=0xFF. The action key is also present in the Renewal Daily Mission UI resource. This establishes that the Renewal Daily Mission GetBtn UI action sends ANNIVERSARY_RECEIVE_REWARD_REQ opcode 1033; it is no longer merely an inference from the shared Anniversary name.
- The request builder is shared by other callers in unrelated code regions, so the opcode alone does not identify a single UI. The callsite at 0x1401A5C09 is the concrete Daily Mission ownership evidence. The two integer fields and byte flag are still semantically unnamed; do not label them as mission ID, reward ID, or selection without additional evidence.
- Revisited the ACK771 wrapper/registry question. Daily Mission constructor 0x1401A43E0 calls TLS-backed manager accessor 0x14018DF50 at 0x1401A4631, then stores the address this+0x08 into the returned manager's +0x10 field. ACK771 wrapper 0x1415DE500 later obtains the same manager through 0x14018DF50 and invokes virtual slot +0x18 on the object stored at manager+0x10. This is a concrete constructor-to-registry-slot correspondence and strengthens the hypothesis that the Daily Mission object participates in this ACK771 fan-out path. However, the exact dynamic vptr/interface represented by this+0x08 at runtime has not been established, so the final virtual target is not yet proven to be Daily Mission callback 0x1401A5E60. Keep the direct ACK771 -> Daily Mission callback classification **Strongly Supported, not Confirmed** until that interface identity is resolved.
- This does not connect the unrelated CMissionMsgDispatcher Type-11 metadata parser to ACK771. Keep those investigations separate.
- Evidence classification: 1033 builder opcode/body widths and send path **Confirmed**; Daily Mission GetBtn -> request 1033 callsite **Confirmed**; meanings of the two Int32 fields and trailing byte **Unknown**; Daily Mission constructor registration into manager+0x10 **Confirmed**; ACK771 wrapper virtual dispatch through that same manager+0x10 slot **Confirmed**; runtime identity of the stored this+0x08 interface and exact call to 0x1401A5E60 **Strongly Supported / not yet proven**.
- No Production Server source, opcode mapping, SQL/schema/migration, runtime configuration, or DB changed. No build, runtime test, or Live Client test was performed.

### Next investigation

1. Resolve the interface/vptr at Daily Mission object offset +0x08 and determine whether manager+0x10's ACK771 virtual slot +0x18 lands on the Daily Mission reward callback or another subobject method.
2. Trace request 1033's two integer fields and byte flag back to their UI/model initialization without assigning semantics prematurely.
3. Continue the remaining Event ACK receive families (Schedule Reward, Event Points, Team Lucky Bag) after closing or bounding this direct Renewal Daily Mission ACK path.


## 2026-12-16 — Request 1033 payload values tied to Daily Mission UI properties

- Followed the Daily Mission component's property initialization routine VA 0x1401A6380. It reads the exact UI/script properties "ObjectNum" (key VA 0x141CDBDD8) and "ActionNum" (key VA 0x141CDBDE8), then stores the returned Int32 values into component fields +0x160 and +0x164 respectively (stores at 0x1401A643D and 0x1401A6462).
- The GetBtn request call at 0x1401A5C09 reads those same component fields into EDX and R9D, and passes byte 0xFF in R8B to builder 0x14070BB30. Therefore the confirmed request 1033 application body is: Int32 ObjectNum, Int32 ActionNum, UInt8 0xFF for this Daily Mission GetBtn path. The first two field semantics are grounded in the actual resource property names; the trailing byte remains an unnamed constant/flag.
- Nearby property initialization also loads "ActionItem" into a separate component field +0x168, but the observed GetBtn request call does not pass that field. Do not substitute ActionItem for either request integer.
- Evidence classification: ObjectNum -> field +0x160 and ActionNum -> field +0x164 **Confirmed**; GetBtn sends those fields in request 1033 **Confirmed**; meaning of trailing 0xFF **Unknown**; ActionItem field +0x168 is separate from the observed request args **Confirmed**.


## 2026-12-16 — Correction: ACK771 manager slot stores address of Daily Mission +0x08 field, not a proven interface subobject

- Re-examined the Daily Mission constructor chain and ACK771 wrapper at instruction level. Constructor VA 0x1401A41B0 calls common base initializer VA 0x1419D1C50 with RCX=this. That initializer writes a base vptr at object+0x00 and explicitly zeroes the DWORD at object+0x08. The derived initialization then installs additional vptr address points at object+0x10 and object+0x18.
- Constructor VA 0x1401A43E0 later calls manager accessor 0x14018DF50 and stores the ADDRESS this+0x08 into manager+0x10. It does not store the object's +0x18 interface pointer. Therefore the earlier shorthand that this registration was itself a proven Daily Mission interface-subobject registration was too strong.
- ACK771 wrapper VA 0x1415DE500 obtains manager+0x10, treats the stored address as an object/interface pointer, loads a qword from that address as a vptr, and dispatches virtual slot +0x18. Since the base initializer sets object+0x08 to zero, this field must be populated/overlaid by another initialization or runtime step before this wrapper path is safely invoked. That population path has not yet been identified.
- Updated evidence boundary: same manager accessor and same manager field are **Confirmed**; Daily Mission constructor stores address of its +0x08 field there **Confirmed**; ACK771 wrapper dereferences that stored address and calls virtual +0x18 **Confirmed**; field's runtime contents/vptr and final method identity **Unknown**; ACK771 -> Daily Mission method 0x1401A5E60 **Not proven**. The prior Strongly Supported label should be withdrawn until the field population and runtime vptr are traced.
- This correction does not affect the independently confirmed Daily Mission GetBtn -> request 1033 path and its ObjectNum/ActionNum/0xFF application body.
- No Production Server source, opcode mapping, SQL/schema/migration, runtime configuration, or DB changed. No build, runtime test, or Live Client test was performed.

### Next investigation

1. Find all writes/initializers that populate the qword at Daily Mission object+0x08 after the base constructor zeroes it; determine whether this is a callback interface pointer or another registration token.
2. Trace the actual dynamic vptr reached by ACK771 manager+0x10 slot +0x18; only then classify the callback recipient.
3. Continue independent receive-side investigation of Schedule Reward, Event Point and Team Lucky Bag ACK families.


## 2026-12-16 — Further correction: base initializer writes a 32-bit registry key at object+0x08

- A direct re-read of initializer 0x1419D1C50 shows the earlier wording "explicitly zeroes the DWORD at object+0x08" described only its first initialization instruction, not its final state. The initializer first writes zero at +0x08, then obtains a 32-bit value from a thread/global registry path and stores that value back to +0x08 at 0x1419D1CD0. Therefore object+0x08 is not left zero after this initializer; it holds a 32-bit value.
- The initializer then calls 0x1419D2370 with the global manager/registry, the address of the 32-bit value, and the object pointer. That helper uses the value (masked to 15 bits) as an index and stores the object pointer into a registry array. This establishes object+0x08 as a registry/index key in this base-initializer path, not a proven interface vptr.
- Separately, constructor path 0x1401A43E0 calls manager accessor 0x14018DF50 and stores address this+0x08 into manager+0x10. ACK771 wrapper 0x1415DE500 later loads the pointer from manager+0x10, reads a qword at that address as though it were a vptr, and calls slot +0x18. The static traces now show a mismatch between the base initializer's 32-bit key interpretation and the ACK771 wrapper's apparent interface-pointer use. Do not resolve this mismatch by assuming the field is zero or assuming it is a valid vptr.
- Important unresolved possibilities include distinct construction/initialization paths, an overlay/subobject interpretation, or a later overwrite of the key field. No writer that transforms this field into a valid interface pointer has yet been proven. The runtime identity of the ACK771 recipient remains **Unknown / not proven**.
- This correction supersedes the previous note's claim that the base initializer leaves +0x08 zero. The direct ACK771 -> Daily Mission callback chain remains unproven.
- No production source, opcode mapping, SQL/schema/migration, runtime configuration, or DB changed. No build/runtime test performed.

## Additional pass — constructor path separation and point-family audit (2026-12-16)

### ACK771 / Daily Mission recipient

The +0x08 field evidence must be separated by constructor path:

- 0x1419D1C50 common initializer is called from constructor path 0x1401A41B0 (direct caller 0x14015302E). It writes a 32-bit registry/index value at object+0x08 and registers the object through 0x1419D2370.
- The manager registration store is in separate constructor-like routine 0x1401A43E0: it stores address this+0x08 in manager 0x14018DF50 field +0x10. That routine installs the same three vtable address points but does not directly call 0x1419D1C50; its known code reference is adjustment thunk 0x1401A7D90 (RCX-=0x10; tail jump).
- It is therefore not established that the +0x08 key written in the first constructor path is the same live object field used by the manager registration in the second path. The previous apparent key-vs-vptr contradiction was based on merging these constructor paths. Do not assert either that the manager pointer necessarily references the registry key or that it is a valid Daily Mission interface.
- ACK771 wrapper 0x1415DE500 still dereferences the manager target as interface-like and calls slot +0x18. Dynamic target value and final class/method remain Unknown / not proven. Direct ACK771 -> Daily Mission method 0x1401A5E60 is not established.

### Point-related callback family separation

- Routine 0x141639D40 contains a diagnostic call using OnRecv_POINT_GATHERING_ADD_POINT_BY_POTION_ACK(%d) at VA 0x141CE3530.
- This establishes a distinct Point Gathering/potion-related callback path in the client. It must not be conflated with EventChannel Renewal GET_USER_POINT ACK1277, USE_DAY_PERIOD_POINT ACK450, or USE_EVENT_PERIOD_POINT ACK2036.
- No direct opcode-1277/450/2036 connection was found in this routine. Its callback class/registration and exact ACK source remain unassigned.

### Event receive coverage retained

| Family | ACKs | Main CNetClientManager dispatcher |
|---|---:|---|
| New Season Pass | 1330, 1743 | Typed cases |
| Daily Event Mission | 756, 1625 | Typed cases |
| Anniversary Receive Reward | 771 | Typed case; recipient unresolved |
| Schedule Reward | 1007, 927 | Unknown.protocol fallback |
| EventChannel User Point | 1277, 450, 2036 | Unknown.protocol fallback |
| Team Lucky Bag | 1237, 748 | Unknown.protocol fallback |

Scope: fallback result applies only to the inspected main dispatcher. It does not prove the opcodes are globally unsupported or exclude a separate transport/bridge path.

No Production Server handler, mapping, SQL/schema/migration, runtime configuration, DB change, build, or live-client test was performed.

### Follow-up correction — Daily Mission vtable evidence

Raw vtable data refines the constructor-path analysis:

- `0x141CDC9A0[0] = 0x1401A43E0`: 0x1401A43E0 is a primary-interface virtual slot-0 method, not a proven constructor.
- `0x141CDC938[0] = 0x1401A7D8C`: adjustment thunk subtracts 0x10 from RCX then jumps to 0x1401A43E0.
- `0x141CDC8E0[3] = 0x1401A5E60`: Daily Mission interface method at slot +0x18.
- Slot-0 method 0x1401A43E0 installs/reinstalls vptrs and stores address this+0x08 in manager 0x14018DF50 +0x10. It does not call common initializer 0x1419D1C50.
- Constructor 0x1401A41B0 calls 0x1419D1C50, which writes a 32-bit registry/index key at object+0x08. The precise object lifecycle, any later overwrite, and runtime qword at +0x08 are unresolved.
- ACK771 wrapper dispatches slot +0x18 on the dereferenced manager target. The matching slot offset and presence of 0x1401A5E60 in the Daily Mission vtable do not prove the runtime target uses that vtable. ACK771 -> Daily Mission callback remains Unknown / not proven.

## Wider request-side/native ownership scan — 2026-12-16

### Exact opcode inventory (CSV names/IDs only)

| Family | Request | ACK |
|---|---:|---:|
| Schedule Reward: Get User Info | 799 | 1007 |
| Schedule Reward: Receive Reward | 1579 | 927 |
| EventChannel: Get User Point | 1811 | 1277 |
| EventChannel: Use Day Period Point | 1070 | 450 |
| EventChannel: Use Event Period Point | 726 | 2036 |
| Team Lucky Bag: Get Team Lucky Bag | 1227 | 1237 |
| Team Lucky Bag: Get Team Lucky Bag Material | 1797 | 748 |

The CSV provides opcode names/IDs, not payload definitions.

### Native ownership/resource scan

- Native EventChannel Renewal resources and RTTI confirm Daily Mission and Season Pass components already traced. This scan did not find a dedicated EventChannel Schedule Reward class/resource/callback, EventChannel Team Lucky Bag class/resource/callback, or EventChannel User Point class/resource/callback symbol.
- Generic CTRLuckyBagDialog, CTRLuckyBagCountInputDlg, CTRLuckyBagResultPiece and CTRLuckyBagCombineResultDlg RTTI are present, but there is no proven connection to EventChannel Team Lucky Bag opcodes 1227/1797/1237/748. Do not reuse these handlers based on name similarity.
- Generic EventPointImg / EventPointTooltip resource keys are present, but their exact owning UI component and connection to EventChannel User Point opcode family are not proven. Point Gathering and potion-related callbacks are distinct and must not be treated as EventChannel User Point receivers.
- No direct serializer/send path was established for requests 799, 1579, 1811, 1227 or 1797. Literal uses of 1227/1797/726 in .text include generic map/hash-key handling; helper 0x1419D3A10 is an unordered-map lookup routine, not a network serializer. Literal use of 1070/726 in internal event/protocol comparisons is insufficient to prove an outbound request builder.
- No alternate typed receive parser or registration for ACK1007/927, 1277/450/2036 or 1237/748 was found in this pass. Their classification remains Unknown.protocol fallback in the inspected main CNetClientManager dispatcher.

### Current engineering decision

No proven native ownership path exists yet for these three families in the inspected R188607 binary. Do not implement server handlers by borrowing generic Lucky Bag, Point Gathering, Stock Exchange, or Daily Mission logic. Payload layouts, callback targets, DB semantics and server behavior remain Unknown. Stronger evidence required: captured live packets with full bodies and a traced alternate dispatch/registration chain, or an authoritative protocol declaration/source path.

Scope limitation: this is a static binary/resource scan, not a proof that no dynamic bridge or alternate transport exists. No production source, opcode mapping, SQL/schema/migration, runtime configuration, or DB changed. No build or live-client test.


## 2026-12-16 — Alternate transport audit: FORWARDTO

### Confirmed schema and ownership evidence

- Embedded schema source labels identify ForwardToMessageData.proto (file offset 0x1CB2BD2) and ForwardToMessageCmd.proto (0x1CB3502).
- The FORWARDTO command enum is separate from eServer application opcodes. Its named values are: NONE; EXCHANGE_KEY_1/2/3; HEARTBEAT_1/2/3; ECHO; ECHO_ACK; REGIST; REGIST_ACK; BROADCAST; BROADCAST_NOTIFY; BROADCAST_OTHER; BROADCAST_CHAT; BROADCAST_CHAT_NOTIFY; BROADCAST_CHAT_OTHER.
- REGIST message fields: servernum, roomkind, roomhandle, gameindex, userhandle.
- Broadcast message variants expose generic data bytes; chat variants also expose gameindex/teamchat information.
- Native symbols include ClientForwardToManager::Start(..., eRoomKind, ..., gameindex, ...) and FORWARDTO::ClientTcpSession. Native registration methods are FORWARDTO::TcpSession::onRegisterHandlers and ClientTcpSession::onRegisterHandlers_SocketThread / onRegisterHandlers_MainThread. PacketHandler registration uses FORWARDTO::CMD::ECMD plus EDISPATCH rather than the main eServer opcode dispatcher.
- This supports classifying FORWARDTO as a separate room/session-forwarding channel, not a typed alternate EventChannel dispatcher. None of its named commands or schema fields identify Schedule Reward, EventChannel User Point or Team Lucky Bag operations.

### Evidence boundary

- Confirmed: separate FORWARDTO command namespace and protobuf schema; room/session registration fields; separate native registration path.
- Confirmed: no typed EventChannel opcode/command mapping appears in the embedded FORWARDTO schema or the inspected registration path.
- Unknown: whether any arbitrary EventChannel-related bytes could ever be tunneled inside the generic BROADCAST data field. Its payload is opaque, so this static pass cannot exclude every possible use of that field.
- Therefore the previous Unknown.protocol findings remain valid only for the inspected main CNetClientManager::dispatchPacket; do not broaden them into a claim of global unsupported status.

No production handler, opcode mapping, SQL/schema/migration, runtime configuration, DB change, build, runtime test or live-client test was performed.


## 2026-12-16 — Daily Mission GetBtn request 1033 collides with legacy Anniversary Server handler

### Confirmed Client contract

- R188607 Daily Mission GetBtn caller VA 0x1401A5C09 invokes request builder 0x14070BB30.
- UI properties ObjectNum and ActionNum populate component fields +0x160 and +0x164; the call passes those two Int32 values and UInt8 0xFF. The observed application body is 9 bytes. ActionItem at +0x168 is not part of this call.

### Confirmed current Server route

- R188607 RX table maps raw1033 to logical1462 (eServer_ANNIVERSARY_RECEIVE_REWARD_REQ).
- ClientConnection dispatches logical1462 to Anniversary.Handle_ReceiveReward.
- The existing handler reads Int32 + UInt8 only and calls usp_anniversaryReceiveReward. Given the proven Client body, it consumes ObjectNum and the low byte of ActionNum as grade, leaving three more ActionNum bytes plus 0xFF unconsumed. This is a confirmed parser mismatch.
- Existing success serializer writes logical1027 (eServer_ANNIVERSARY_GET_REWARD_GRADE_LIST_ACK), mapped to raw399. The Client manifest names raw771 as eServer_ANNIVERSARY_RECEIVE_REWARD_ACK. No corresponding RECEIVE_REWARD_ACK enum/serializer exists in the inspected AgentServer Opcodes.cs/source path.

### ACK771 boundary

- Client ACK771 has a typed main dispatcher case, parser 0x14078BB10, a zero branch with repeated 20-byte records, and generic observer wrapper 0x1415DE500.
- Daily Mission callback 0x1401A5E60 consumes 20-byte records and references IEventChannelRenewalDailyMission::onRecvAnniversaryReceiveRewards. However, the dynamic observer target reached by wrapper 0x1415DE500 remains unresolved. Do not claim a direct ACK771 -> Daily Mission callback chain.

### Keep neighboring protocols separate

- Generic USERPOINT_VER2 request raw1127 -> logical1924 / ACK logical1010 -> raw364 is a separate read path, not EventChannel UserPoint raw1811/ACK1277.
- Stock Exchange UserPointReceive is outer2168 nested20/21, not EventChannel UserPoint.
- SEASON_CHANNEL_SCHEDULE raw2116 -> logical2124 / ACK logical2125 is CompetitionEvent schedule, not Schedule Reward raw799/1579.
- Raw799 and raw1811 also collide with legacy GET_AVATAR_ITEM_LIST_REQ and CHANNEL_INFO_REQ respectively under identity fallback; raw1227 collides with TALESKNIGHT_ADVENTURE_RESULT_ACK. Keep all these as raw-specific collision guards when a supported request contract is established.

### Engineering decision

Do not route this R188607 GetBtn request through the existing legacy Anniversary parser or simply swap the response opcode. First prove ACK771's dynamic recipient and complete field schema, then establish the correct ObjectNum/ActionNum reward-state and DB transaction/idempotency contract. No production code, opcode mapping, SQL/schema/migration, runtime config, DB, build, or live-client test changed.

See reports/R188607/R188607_AnniversaryReceiveReward_1033_Server_Collision_Audit.md for the focused evidence record.


## 2026-12-16 — ACK771 dynamic observer slot follow-up

The wrapper target was narrowed to a shared runtime interface pointer:

- Wrapper 0x1415DE500 calls accessor 0x14018DF50, loads manager+0x10, then calls virtual slot +0x18.
- Daily Mission construction path stores this+0x08 into manager+0x10 at 0x1401A4631; cleanup 0x1401A49A7 clears the slot. Daily Mission address point 0x141CDC8E0 has slot+0x18 -> callback 0x1401A5E60.
- A separate CProcessBottomInterface-backed path around 0x14018F038 stores rdi+0x20 into the same manager+0x10 slot. Its RTTI-backed vtable address point 0x141CDBF10 (file offset 0x1CDB310) has slot+0x18 -> 0x14018F4F0.
- Consequently, the ACK771 wrapper dispatches through a dynamically registered interface; the existence of the Daily Mission registration path is not sufficient to prove it is the active target at ACK time.

Evidence classification: wrapper slot behavior and both registration paths are **Confirmed**; runtime ordering/lifetime and the actual ACK771 target are **Unknown**. The ACK771 -> Daily Mission callback claim remains **Not Proven**. A runtime trace or stronger object-lifetime proof is required before implementation.

## 2026-12-16 — Legacy Anniversary Server source cross-check

- The checked-in Server has two separate legacy Anniversary operations. ObjectAction reads three Int32 values and invokes usp_anniversaryAction using the EssenAnniversaryEvent / EssenAnniversaryAction metadata; it may send AddObjectValue, IntegratedRewardGiveReward and ObjectAction ACKs.
- ReceiveReward is a separate Int32 + UInt8 parser invoking usp_anniversaryReceiveReward. The active ClientConnection switch routes logical1462 (the R188607 raw1033 mapping) to this ReceiveReward parser, not ObjectAction.
- The existing ReceiveReward ACK serializer writes logical1027 (GET_REWARD_GRADE_LIST_ACK), while the Client manifest names raw771 as RECEIVE_REWARD_ACK. This reinforces the request/response contract collision.
- The branch contains no SQL/schema source defining the Anniversary procedures or metadata tables; transaction and duplicate-claim semantics remain unknown.
- Do not redirect raw1033 to ObjectAction or borrow its stored procedure: its 12-byte body and multi-ACK side effects are not the observed R188607 9-byte GetBtn contract.
- No production source, opcode map, SQL, DB or runtime configuration changed; no build/live test.


## 2026-12-16 — Season Pass UserInfo route is structurally aligned; reward-claim route is missing

### UserInfo request / ACK route

- R188607 profile entry maps Client raw request 1199 to logical 1805 (eServer_NEW_SEASON_PASS_USER_INFO_REQ). ClientConnection.HandleReceived dispatches logical 1805 to CompetitionEventHandle.Handle_NewSeasonPassUserInfo.
- The handler loads rows through LoadNewSeasonPassRows and sends NewSeasonPass_UserInfoAck.
- The serializer writes logical ACK 1723 (eServer_NEW_SEASON_PASS_USER_INFO_ACK); the R188607 profile maps logical 1723 to Client raw ACK 1330.
- Client raw ACK1330 parser at 0x1407BDEF0 reads a leading DWORD, a DWORD row count, then invokes helper 0x1407C7F00 once per row. That helper reads: DWORD, DWORD, UInt8, UInt8, QWORD, QWORD, DWORD nested-count, then nested entries of three UInt8 values each.
- The Server serializer emits exactly that width/order per row: Kind DWORD, Group DWORD, FreeLvl byte, PlusLvl byte, StartMs QWORD, EndMs QWORD, and nested-count DWORD zero. It also emits the leading zero DWORD and row count expected by the parser. Therefore the observed UserInfo ACK body is structurally aligned by field width and order with the R188607 Client parser, including the zero nested-count case.
- Client helper 0x1407C7F00 normalizes each of the two byte fields to boolean (byte == 1). Whether the current DB columns fdFreeSPRewardLvl and fdPlusSPRewardLvl always contain only 0/1 is not established from C# source. The serializer's comment still says Wire 1323, but the active R188607 profile translation is logical1723 -> raw1330.
- This is static structural compatibility only. It does not prove row selection, reward eligibility, correct time windows, DB data values, or live UI acceptance. No build or live-client test was performed.

### Season Pass reward claim request / ACK gap

- The R188607 Client reward builder at 0x14075A4A0 writes raw request opcode 1000 and a 7-byte application body: Int32, UInt8 constant 3, caller-supplied UInt8, UInt8 constant 0. Its observed GetBtn callers are documented in the Season Pass trace.
- The current R188607OpcodeTable has no NEW_SEASON_PASS_REWARD_REQ entry for raw1000, and Opcodes.cs has no matching eServer_NEW_SEASON_PASS_REWARD_REQ enum/handler. With no raw1000 translation entry, the RX resolver leaves the wire value unchanged as logical1000.
- Logical1000 in the legacy Server enum is eServer_ARCHIVE_ARTIFACT_EXCHANGE_ACK, not a Season Pass request. ClientConnection.HandleReceived has a request case for eServer_ARCHIVE_ARTIFACT_EXCHANGE_REQ, but no case for the ACK enum at logical1000 and no Season Pass reward-claim case. Thus raw1000 does not reach a compatible reward-claim handler in the current Server route.
- Client raw ACK1743 has a typed receive parser at 0x1407BE020: it reads a leading DWORD result; nonzero branches to the failure callback slot +0x33B8. On zero, it reads a DWORD count, then count repeated 20-byte records, then parses an additional structured block through helper 0x1407C7F00 before calling success callback slot +0x33B0. The current Server has no eServer_NEW_SEASON_PASS_REWARD_ACK enum/serializer or R188607 TX mapping for this response.
- Do not redirect raw1000 to CompetitionEventHandle.Handle_PointReward: that is a separate Competition Event request, R188607 raw1898 -> logical1804, with its own reward-level/bool parser and ACK logical1253 -> raw377. It is not the EventChannel Renewal Season Pass reward builder.

### Evidence boundary / next gate

- Confirmed: UserInfo request1199 -> logical1805 -> existing handler; ACK logical1723 -> raw1330; serializer row shape matches Client parser read widths/order.
- Confirmed: reward request raw1000 has a 7-byte Client body and no matching Server enum/dispatch route; it currently falls through as logical1000, which is a legacy Archive Artifact Exchange ACK ID.
- Confirmed: Client ACK1743 parser structure; no matching Server ACK enum/serializer/TX route exists in the inspected branch.
- Unknown: semantic meaning/validation of the reward request's Int32 and UInt8 values; ACK1743 record-field semantics; reward catalog and duplicate-claim/idempotency DB behavior; DB value domain for the two UserInfo byte fields.
- No production code, opcode mapping, SQL/schema/migration, runtime configuration or DB changed. No build or live-client test.

## 2026-12-16 — Daily Event Mission Status 1123 route and ACK756 body cross-check

- R188607 profile maps raw request1123 to logical205 (eServer_ONEDAY_MISSION_GET_EVENT_MISSION_STATUS_REQ). ClientConnection dispatches logical205 to UnknownHandle.Handle_FF5602.
- The Client request builder 0x140703250 writes one Int32 constant 6 in the application body. Handle_FF5602 reads one Int32 as group (defaulting to zero only if fewer than four bytes remain), then sends OnedayMission_EventStatusAck.
- The Server serializer writes logical ACK1395 (eServer_ONEDAY_MISSION_GET_EVENT_MISSION_STATUS_ACK), which the R188607 profile maps to raw ACK756. Its body is the echoed group DWORD followed by 23 zero bytes (27 bytes total).
- Client raw ACK756 parser 0x140761FA0 reads DWORD +0, DWORD +4, UInt8 +8 (normalized to bool), QWORD +0x10, QWORD +0x18, then a length-prefixed string at +0x20. The 27-byte Server body is width-compatible with these reads when the string length is zero: group, zero, zero, zero, zero, empty string.
- The ACK756 wrapper 0x1415EC610 checks the first DWORD; value 6 enters a guarded path to the RTTI-backed CTRUserBookMissionBaseDlg object and helper 0x1413CC990. This identifies the observed Client callback as a User Book Mission path, not the EventChannel Renewal Daily Mission callback 0x1401A5E60.
- Therefore raw1123/ACK756 is a distinct Daily Event Mission / User Book Mission status route. Do not merge it with EventChannel Renewal Daily Mission GetBtn raw1033/ACK771, even though both are mission/event-related.
- The current response is structurally aligned but sends only zeroed/empty status fields; it does not prove that actual event mission status rows, completion state, or rewards are loaded. Client ACK1625 failure path remains separate: it reads a signed Int16 and calls listener slot +0x7E8; its business semantics and a matching Server failure serializer remain unverified.
- No production code, opcode mapping, SQL/schema/migration, runtime configuration or DB changed. No build or live-client test.


## 2026-12-16 — Historical SQL dump boundary for modern Season Pass

A read-only scan of TRTH_SERVER_2021/main/database/tr_game_db.sql (MySQL 10.4.24, dump dated 2022-03-07) found legacy Competition Event Season Pass support, but not the modern NewSeasonPass schema used by the active branch.

- The old dump contains fdReceivedSeasonPassRewardLevel in UserCompetitionEventPartyInfo and usp_competitionEvent_pointReward(userNum,eventType,rewardLevel,useSeasonPass). That procedure selects a reward group using EssenCompetitionPointReward.fdSeasonPass, enforces sequential reward levels, grants via usp_giveReward, and updates either fdReceivedSeasonPassRewardLevel or fdReceivedRewardLevel.
- This is the older Competition Event point-reward flow, corresponding to the separate current R188607 raw1898 -> logical1804 route. It is not the new EventChannel Renewal raw1000 Season Pass reward request or raw1199 UserInfo request.
- A scan of the legacy dump found no EssenNewSeasonPass, UserNewSeasonPassPoint, or UserNewSeasonPassReward definitions/procedures. The active branch's LoadNewSeasonPassRows query therefore cannot be validated against this historical dump.
- Current NewSeasonPass DB schema, data domains, and reward-claim procedure contract remain unknown until an export from the actual R188607 database is available. Do not create or adapt modern Season Pass SQL from the 2022 dump.

No SQL or C# was copied from the legacy repository; it remains read-only reference only.


## 17. 2026-12-17 — GET_AVATAR_ITEM_ONE response callback field-use refinement

A focused re-check of the exact R188607 Client binary refined the previously recorded raw-691 callback evidence. This is a Client callback/state-consumption trace; it must not be mistaken for a complete raw packet parser trace.

- The R188607 opcode CSV identifies raw 542 as `GET_AVATAR_ITEM_ONE_REQ`, raw 691 as `GET_AVATAR_ITEM_ONE_ACK` with a 36-byte record annotation, and raw 1839 as the separate failed-ACK name.
- The main Client packet-dispatch jump-table entry for raw 691 reaches a callback-forwarding block that loads a listener virtual slot at byte offset `0xB18` and passes a structured collection pointer. The forwarding block itself does not show the byte-by-byte construction of that collection.
- The callback routine at VA `0x141602EC0` consumes a structured item record. Confirmed field accesses include: a WORD at `+0x00`, a WORD at `+0x02`, a DWORD at `+0x06`, a DWORD at `+0x1A`, and a byte at `+0x22`. In particular, the DWORD at `+0x06` is used as a lookup key against the shared Client item-descriptor registry; a matching Type-3 descriptor may be unwrapped through its `+0xB0` payload. The callback also uses the `+0x02` WORD and `+0x22` byte in subsequent state/branch logic. Do not assign further business labels to fields solely from these accesses.
- The Server serializer `AgentServer/AgentServer.Packet.Send/GET_AVATAR_ITEM_ONE_ACK.cs` writes one 36-byte record in this order: character u16, position u16, kind u16, itemDescNum i32, expireTime i64, gotTime i64, count i32, exp i32, hasExpireTime u8, using u8. This matches the manifest's per-record width annotation and the Client callback's observed offsets for the fields it reads.
- **Remaining boundary:** the raw-691 callback-forwarding target and the nearby 36-byte collection-building code must not be conflated without a complete control/data-flow link. The exact receive-side raw-691 byte parser and whether a count/header is present before the record remain to be established. Therefore this pass strengthens the record/callback compatibility evidence but does not certify the complete ACK wire contract or runtime behavior.

No production Server source, opcode table, SQL/schema/migration, runtime configuration, or DB changed. No Release build or live Client test was performed.

### Next Lobby Event work
1. Close the raw-691 parser-to-callback data-flow link and verify whether the 36-byte serializer is the complete expected response body.
2. Continue the EventChannel Renewal selected-category paths in dependency order: Daily Mission, Season Pass, and Collection; keep provisional Daily Event Mission status and unhandled Collection Helper separate.
3. Keep Schedule Reward, Event Point, Team Lucky Bag, Auction and Exchange blocked until their actual R188607 entry/receive paths and payload contracts are proven.


## 2026-12-17 — Current-branch EventChannel dispatch revalidation

This pass re-fetched the active branch source and revalidated the three selected EventChannel Renewal subflows against the actual current dispatch order. It is a source-level revalidation, not a runtime test.

### Collection Helper user-list and Reward Step

- Current source blobs rechecked: `ClientConnection.cs` `2f3881b3d8c952a2b98d73d5d8a270fee59238f5`; `PackedAckMap.cs` `ab2016f5168ca9b2a7416e9661beee0efca02230`; `LobbyUnhandledHandle.cs` `68337f88752a079100fbbc74bf6ce28609b7e1e9`; `R188607OpcodeTable.cs` `6addd0d07a046d9fd8a578e39dd7d2519d7fef76`.
- The raw615 Helper user-list candidate resolves to logical1747. The default ClientConnection dispatch path calls `PackedAckMap.TrySendEmptyAck` before `LobbyUnhandledHandle.TryHandle`. PackedAckMap contains logical1747 -> logical1976 with one zero Int32; `PackedEmptyAck` writes that one zero DWORD and omits the TCP-last byte. For the Client raw312 parser, the DWORD is the map entry count, so the effective response is a valid **empty map (count=0)**, not a per-MissionID progress map. The later logical1747 ignored case in LobbyUnhandledHandle is shadowed by this earlier return.
- The Client Helper Reward Step request is raw1651 with a 12-byte body (MissionInfo descriptor payload +0x0C, MissionID, StepIndex). The R188607 table has no raw1651 request mapping. Its unrelated row raw505 -> logical1651 names `eServer_DOLIMPAN_RECEIVE_REWARD__ACK`; absent a raw1651 mapping, RX identity fallback therefore leaves logical1651. Current ClientConnection has a DOLIMPAN **REQ** case, but no Reward Step case and no matching ACK-enum request case. This is a concrete raw/logical namespace collision, not a valid route to Dolimpan or generic MissionGiveReward.
- The Helper user-list still lacks authoritative per-MissionID step-cursor persistence, and Reward Step still lacks a validated atomic grant path for item class100 plus UserPoint class2904. The existing kind-15 generic mission progress path is not sufficient authorization because it persists client-supplied achieved points and does not prove the Helper-specific step ledger.

### Daily Mission and Season Pass cross-check

- Raw1033 remains a confirmed 9-byte GetBtn body (ObjectNum Int32, ActionNum Int32, 0xFF) routed by the current R188607 map to legacy logical1462 / `Anniversary.Handle_ReceiveReward`, whose parser consumes only Int32 + UInt8. Its legacy success ACK remains logical1027 -> raw399, not Client raw771. Do not repurpose this legacy handler.
- Season Pass UserInfo remains structurally aligned at request raw1199 -> logical1805 and ACK logical1723 -> raw1330 by the previously traced parser/serializer field widths. The separate Reward request raw1000 (7-byte body) still has no R188607-specific handler or ACK serializer; it must not be redirected to Competition Event PointReward.
- ACK771's runtime observer target and full success/failure field semantics remain unproven. Static callback-name overlap is not sufficient to implement the request.

### Engineering decision

No production code, opcode approval/mapping, SQL/schema, runtime configuration, or database changed. No build, runtime, packet-capture, or live Client test was performed. Keep Rank 1 open; these three subflows are not yet end-to-end complete. Continue with Client receive/parser ownership and authoritative Server/DB progress and reward sources before implementation.


## 2026-12-17 — Collection and Daily Mission family separation revalidation

A further source pass checked the ordinary Collection Mission and ordinary OneDay Mission routes against the EventChannel Renewal paths to prevent accidental reuse of similarly named legacy systems.

- R188607 raw1647 `COLLECTION_MISSION_GET_USER_MISSION_REQ` maps to logical1083 and has a dedicated ClientConnection case calling `Mission.Handle_CollectionMissionInfo`. That handler reads exactly one Int32 collection type and sends `CollectionMissionInfo_ACK` whether the type is known or unknown (unknown types are logged). This is **not** the Collection Helper raw615 -> logical1747 path, whose current default dispatch returns an empty map via PackedAckMap. The two Collection families must remain separate.
- R188607 raw1186 `ONEDAY_MISSION_GET_USER_ONEDAY_MISSION_REQ` maps to logical1848 and calls `Mission.Handle_GetUserDailyMissionInfo`. The handler reads a count followed by that many Int32 values and sends the ordinary `GetUserDailyMission_ACK`. The finish-count request raw1431 -> logical1484 separately calls `Handle_GetDailyMissionFinishedInfo` and returns `DailyMissionFinishedInfo_ACK`.
- These ordinary Daily Mission routes are distinct from EventChannel Renewal GetBtn raw1033 -> logical1462 -> legacy Anniversary handler, and from Daily Event Mission status raw1123 -> logical205 -> `UnknownHandle.Handle_FF5602` (User Book Mission callback path). Names containing “Daily/Event/Mission” are not sufficient to merge the routes.
- Existing ordinary Collection Mission handler/serializer existence does not prove the EventChannel Renewal Collection Helper user-list or reward-step protocol. Do not route raw615 or raw1651 to these older handlers without Client payload equivalence and authoritative state/reward evidence.
- Source revalidation only; no production code, opcode table, SQL/schema, runtime configuration, or DB changed. No Release build, runtime, packet capture, or Live Client test was performed.


## 2026-12-17 — New Season Pass UserInfo Server data-path audit

Re-read the active branch implementations of `CompetitionEventHandle.Handle_NewSeasonPassUserInfo`, `LoadNewSeasonPassRows`, and `NewSeasonPass_UserInfoAck` as one data path.

### Confirmed data flow

- Request raw1199 -> logical1805 reaches `Handle_NewSeasonPassUserInfo`; the request body is ignored, then the handler loads rows for the authenticated `CurrentAccount.UserNum` and sends `NewSeasonPass_UserInfoAck`.
- The loader queries `EssenNewSeasonPass` joined to `UserNewSeasonPassPoint` and `UserNewSeasonPassReward`. The reward join is restricted to `fdGroupNum=1`; this matches the already-recorded selected Client resource `NewSeasonPassGroup=1`, but actual DB schema/data and whether group 1 is valid for every returned pass remain unverified.
- The SQL selects Kind, Group, Free/Plus reward levels, Point, UsePeriod, Start/End timestamps and AccEnable. The wire serializer intentionally emits only Kind DWORD, Group DWORD, FreeLvl byte, PlusLvl byte, StartMs QWORD, EndMs QWORD, then nested-count DWORD zero. It does not serialize Point, UsePeriod or AccEnable. The emitted fields therefore remain the same 48-byte-per-row parser contract already established for raw1330; do not mistake the wider DB projection or `NewSeasonPassRow` in-memory struct for the wire layout.
- The serializer emits a leading zero DWORD and row count, then the records. Its code comment says “Wire 1323”, but active R188607 profile pairing remains logical1723 -> raw1330. The comment is stale and must not be used as the active wire ID.

### Data-integrity and observability risks

- `LoadNewSeasonPassRows` catches every exception, logs it, returns the current list (normally empty), and the handler still sends a success-shaped UserInfo ACK with count zero. A missing table/column, DB outage, or SQL error is therefore indistinguishable to the Client from a legitimate empty result at this protocol boundary. This is a confirmed source behavior, not proof that the current DB is failing.
- The query returns passes when `fdUsePeriod=1`, when a user point row exists, or when Kind is 12/13/14. This is the current selection rule; no Client evidence yet proves that the hardcoded kinds 12/13/14 are the complete intended fallback set.
- Invalid/zero/reversed time windows are replaced with a broad 2025-01-01 through 2037-12-31 range. This is a deliberate current compatibility fallback but is not evidence of actual event schedule dates. Keep it separate from authoritative event-time validation.
- `FreeLvl` and `PlusLvl` are converted directly to UInt8. The actual DB column type/range and whether values are restricted to 0/1 are not available from the checked-in C# source. The Client parser later normalizes these bytes to booleans; DB value-domain validation remains open.
- No transactional reward-claim semantics are established by this UserInfo path. The separate raw1000 -> ACK1743 reward operation remains unimplemented and must not be inferred from this read-only loader.

### Engineering decision

The raw1199 -> raw1330 UserInfo route has a structurally aligned wire serializer and a concrete DB read path, but its real DB schema/data validity, error signaling, event eligibility and live UI acceptance remain unverified. Do not modify the query or fallback policy until the active R188607 DB schema/data and Client expected behavior are inspected. No production code, opcode mapping, SQL/schema/migration, runtime configuration or DB changed; no Release build or Live Client test was performed.


## 2026-12-17 — GET_AVATAR_ITEM_ONE R188607 TX/RX manifest activation cross-check

A source-level pass closed the Server-side translation question for the existing one-item avatar response without changing the protocol implementation.

- The R188607 name-intersection table contains raw request 542 -> logical 1324 (`GET_AVATAR_ITEM_ONE_REQ`) and raw ACK 691 -> logical 587 (`GET_AVATAR_ITEM_ONE_ACK`). These are candidate table rows, not entries in the conservative approved lists.
- `GET_AVATAR_ITEM_ONE_ACK` serializes logical opcode 587 followed by one 36-byte record: character u16, position u16, kind u16, itemDescNum i32, expireTime i64, gotTime i64, count i32, exp i32, hasExpireTime u8, using u8.
- `OpcodeTxResolver.Resolve` returns an unmapped logical value unchanged. `ProtocolProfile.Create(..., broadSystemMappings=true)` selects `R188607BroadTestMappingSet`; that set derives inverse TX pairs from all non-identity R188607 table rows. Therefore broad mode translates logical 587 -> raw 691 and raw 542 -> logical 1324, while conservative manifest mode does not translate either pair because `ApprovedRxEntries` and `ApprovedTxEntries` are empty.
- The checked-in connection send boundary applies `Profile.Tx.Resolve` once to outer packets before encryption/framing. The current configuration record available for this project has `EnableBroadSystemMappings=true`; under that setting, the existing request/ACK opcode pair is activated by the broad test mapping path. This is not an approval of the pair for the conservative manifest.
- This closes the Server opcode-translation dependency for the selected broad-mapping configuration. It does **not** close the Client raw-691 parser-to-callback data-flow: the exact ACK header/count framing and whether the 36-byte record is the complete response body remain unproven. The existing callback field-offset match is not sufficient to claim full wire-contract compatibility.

### Decision

Do not add or change production mappings or serializer fields in this pass. Keep raw691 parser framing as an open Client-binary investigation. No production C# source, opcode table, SQL/schema/migration, runtime configuration, or DB changed. No Release build, runtime capture, or live Client test was performed.


## 2026-12-17 — EventChannelRenewal main-dispatch viability gate revalidation

A cross-check of the existing R188607 Client bootstrap/dispatch audit against the current Server foundation audit confirms that the generic EventChannelRenewal opcode-name family must not be treated as a working request/response API merely because its names and UI resources exist.

### Client-side facts revalidated

- The Lobby UI loader for `script/EventChannelRenewal/Main/EventChannelRenewalUI.data` is present and has callers in the Lobby/UI state routine. This proves resource loading capability, not that its generic EventChannel packet actions are wired to the network.
- The Client's main `CNetClientManager::dispatchPacket` table routes the seven named generic EventChannelRenewal ACK candidates (raw 450, 748, 927, 1007, 1237, 1277, 2036) to the common Unknown fallback at `0x1406e59d7`. Positive controls raw2170 (TR Auction), raw1330 (Season Pass UserInfo), and raw1743 (Season Pass Reward) route to dedicated parsers.
- The earlier outbound immediate-operand and common-submit-path cross-check did not establish packet builders for the seven named generic request candidates (726, 799, 1070, 1227, 1579, 1797, 1811). This is a negative result for the inspected main path, not proof that no alternate/data-driven path exists.
- In contrast, outer raw2170 is a confirmed live nested TR Auction Client protocol with concrete request builders and receive parser. Stock Exchange outer2168 is also a distinct confirmed Client nested protocol, but it is not the generic EventChannel UserPoint request/ACK pair.

### Engineering gate and priority

- Do not add generic EventChannelRenewal handlers, ACK serializers, or opcode approvals from enum names alone. First prove a concrete UI action -> serialized request -> network submission and identify a Client receive parser that consumes the response.
- Keep Lobby Event work focused on the paths the Client actually implements: Lobby entry/navigation and the proven nested Auction path, plus the independently proven Season Pass UserInfo/Reward paths. Continue to separate the seven generic candidates from Auction (2170), Stock Exchange (2168), and ordinary legacy Mission/Collection systems.
- The EventChannelRenewal resource loader's date/period gate is Client-local; it does not prove server schedule availability or event eligibility.

### Verification boundary

This is a static source/binary audit revalidation based on the already-identified R188607 executable and active-branch documents. No new runtime capture was made. No production C# source, opcode table/approval, SQL/schema/migration, runtime configuration, or DB changed. No Release build or live Client test was performed. Rank 1 remains active; Rank 2 has not started.


## 2026-12-17 — EventChannelRenewal TR Auction protocol and Server collision gate

A focused Client/Server cross-check closes the nested TR Auction command pairing and identifies the exact Server dispatch collision. This is a static audit; no production handler or mapping was changed.

### Client protocol confirmed

- The R188607 `CTREventChannelRenewalAuction` initialization path reaches named request builders `request_AuctionUnRegist` and `request_GetAuctionInfo`; the UI also reaches `request_AuctionJoin`.
- All six named request builders submit outer raw opcode **2170 (0x087A)** through the common Client network submission routine.
- Request command / receive ACK command pairs are **4→5 (GetAuctionInfo), 6→7 (AttendanceResult), 8→9 (GetRewarded), 10→11 (Register), 12→13 (Join), 14→15 (Unregister)**.
- The nested receive parser at VA `0x1407bcf20` reads a 32-bit inner command and dispatches commands 5–24 through its jump table. ACKs 9, 11, 13 and 15 read a 32-bit result/status after the command; zero takes the success callback and nonzero takes the error callback. ACK 5 has a conditional 8-byte field for status 1 or 6 followed by 4+8 trailing bytes. ACK 7 reads a DWORD count, then 21 bytes per entry (five DWORDs and one byte), followed by 4+8 trailing bytes.
- The exact business meanings of the structured ACK fields, status enum values, Auction catalog, persistence and transaction semantics remain unknown. Do not replace ACK 5 or 7 with empty responses.

### Current Server route and collision

- Active branch source was re-fetched: `ClientConnection.cs` blob `2f3881b3d8c952a2b98d73d5d8a270fee59238f5`; `R188607OpcodeTable.cs` blob `6addd0d07a046d9fd8a578e39dd7d2519d7fef76`.
- The R188607 RX resolver currently has no dedicated raw-2170 Auction interception. With no approved raw-2170 mapping, it preserves raw 2170 as logical 2170.
- The legacy opcode enum uses logical 2170 for `eServer_THANK_OFFERING_PROTOCOL`; its current switch reads a 32-bit nested command and skips four more bytes before entering the Thank Offering command switch.
- The existing R188607 mapping raw **2162→logical 2170** must remain intact for the legacy Thank Offering path. A global remap of 2170 or alteration of 2162 would risk breaking that path.
- Therefore the safe future implementation boundary is a narrowly scoped **R188607 raw-2170 interception before legacy RX resolution/dispatch**, with its own nested TR Auction parser and response serializers. It must not route raw 2170 through Thank Offering, and it must not steal raw 2162.
- This is only a routing design gate. Full Auction ACK semantics, server-side data/persistence contracts, and Release/live Client acceptance are still missing; no production change is justified yet.

### Rank 1 impact

This materially improves the protocol evidence for the Lobby Event → Auction Quick Win, but does not close Lobby navigation, Event list/detail, EventChannel generic request/ACK, or runtime acceptance. Structural count remains **3/6**; Rank 1 remains open and Rank 2 has not started.

No production C# source, opcode mapping/approval, SQL/schema/migration, runtime configuration or DB changed. No Release build, runtime capture, or Live Client test was performed.


## 2026-12-17 — TR Auction raw-wire dispatch and TX bypass design proof

A further source-level check of the active R188607 profile resolves an important two-direction hazard in addition to the RX collision.

### RX proof

- `ClientConnection.HandleReceived` reads the raw outer opcode into `wire`, then immediately calls `Profile.Rx.Resolve(wire, ...)` before the ordinary logical-opcode switch.
- The R188607 table contains the explicit legacy entry `eServer_THANK_OFFERING_PROTOCOL`: raw **2162** → logical **2170**. It contains no dedicated outer-table entry for the nested TR Auction protocol on raw **2170**; absent a dedicated pre-resolver branch, raw 2170 identity-falls through to logical 2170 and reaches the Thank Offering switch.
- The Thank Offering switch reads a 32-bit nested command and then skips a further four bytes before its legacy subcommand switch. The existing Thank Offering handlers use their own SQL procedures and serializers. That parser is not a compatible substitute for the TR Auction parser.
- Therefore an R188607 raw-2170 Auction branch must be keyed on the original `wire` value and execute **before** `Profile.Rx.Resolve` and before the legacy switch. The raw-2162 → logical-2170 legacy path must continue through the existing resolver unchanged.

### TX proof — critical second half

- `ProtocolProfile.Create(..., broadSystemMappings: true)` selects `R188607BroadTestMappingSet` for both RX and TX.
- The broad set derives TX inverse pairs from every non-identity row in `R188607OpcodeTable`. Consequently the existing row raw2162 → logical2170 creates TX logical **2170 → raw2162**.
- `ClientConnection.SendAsync(NetPacket)` ultimately applies `Profile.Tx.Resolve` through `EncryptPacket(..., applyOuterOpcodeTranslation: true)`. Thus a future Auction ACK constructed with outer logical opcode 2170 and sent through ordinary `SendAsync` would be rewritten to raw **2162**, i.e. the Thank Offering wire opcode. That would be wrong even if RX had been correctly intercepted.
- The current `ClientConnection.SendAsyncRaw(NetPacket)` path explicitly calls `EncryptPacket(payload, false)`, bypassing outer TX opcode translation while retaining normal packet framing/encryption. It is the existing transport seam appropriate for a verified raw-2170 Auction ACK.
- This is not permission to emit ACKs yet: command 5 and 7 semantic field definitions, command result enums, Auction catalog/data, persistence and transaction behavior remain incomplete. It only establishes the correct direction-specific transport boundary.

### Safe architecture contract (not implemented)

1. On R188607 only, inspect original outer wire opcode 2170 before RX resolution.
2. Parse its nested 32-bit TR Auction command in a dedicated protocol handler; never pass that body to Thank Offering.
3. Keep raw2162 → logical2170 and all existing Thank Offering handlers/ACK serializers intact.
4. When the complete response schemas and business behavior are established, serialize Auction ACKs with raw outer 2170 and send through `SendAsyncRaw`, not ordinary mapped `SendAsync`.
5. Add automated tests for: raw2170 interception; raw2162 still reaches Thank Offering; broad TX mapping of logical2170 remains raw2162 for Thank Offering; raw Auction ACK bypass remains raw2170; other Client profiles retain current behavior.

No production source, opcode table, mapping approval, SQL/schema/migration, runtime configuration or DB changed. No Release build or Live Client test was performed. Rank 1 remains open; structural inventory remains **3/6**.


## 2026-12-17 — Lobby Event UI resource-reference re-audit (navigation still unproven)

The R188607 executable was rematerialized from the Library and revalidated against the recorded artifact identity (50,590,720 bytes; SHA-256 `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`). A fresh .text disassembly was generated for this pass.

- The exact Client resource path `script/EventChannelRenewal/Main/EventChannelRenewalUI.data` is present in the executable's read-only data at VA `0x141CE40D8`; the associated control/class string `EventChannelRenewalUI` is at `0x141CE40C0`.
- The resource-path literal is referenced from three distinct pdata-bounded code regions: `0x1401F28E0..0x1401F3933`, `0x1401F5FF0..0x1401F68D4`, and `0x1401FAB60..0x1401FB0EA`. Each region copies the same 0x3A-byte path into a local string/object before continuing through helper calls. This corroborates multiple compiled code paths associated with the EventChannelRenewal UI resource, beyond the mere presence of the file-name string.
- The Lobby visual-resource identifiers `EventMainImg` and `LobbyEvent` are also present; the latter is used as a control/name string alongside the asset path `gui\\lobby\\event.png`. The inspected references are not sufficient to prove that a user click on this Lobby control invokes the EventChannelRenewal UI, nor do they establish the complete state transition, gating conditions, or network bootstrap.
- Consequently this pass does **not** promote Lobby Navigation to a completed structural component. The required proof remains: Lobby control callback → EventChannelRenewal UI open/manager entry → concrete request or local bootstrap → server/client state path. Structural count stays **3/6**; Rank 1 remains open.

Static binary inspection only. No production source, opcode mapping/approval, SQL/schema/migration, runtime configuration or DB changed. No Release build or Live Client test was performed.


## 2026-12-17 — LobbyEvent control → EventChannelRenewal class cross-reference (corrected VA attribution)

This pass rematerialized the exact R188607 executable and followed the Lobby control construction path. It also corrects an address attribution in the immediately preceding UI-resource-reference note: the literal `script/EventChannelRenewal/Main/EventChannelRenewalUI.data` begins at VA **0x141CE34D8**, not 0x141CE40D8. VA 0x141CE40D8 is in a pointer/vtable-like read-only data region; the three previously cited 0x1401F28E0 / 0x1401F5FF0 / 0x1401FAB60 code ranges copy data from that region and are **not** xrefs to the resource-path literal. Do not use those three ranges as path-reference evidence.

### Confirmed Lobby control construction

- The actual Lobby asset/control strings are adjacent in .rdata: `gui\\lobby\\event.png` at VA **0x141ED5E60**, `EventMainImg` at **0x141ED5E78**, and `LobbyEvent` at **0x141ED5E88**.
- Pdata-bounded function **0x141069550..0x141069B84** contains a switch whose case values 26 and 27 converge on the block at **0x141069776**. That block copies `gui\\lobby\\event.png`, and the corresponding control-name reference at **0x14106975F** uses `LobbyEvent`; the adjacent `EventMainImg` resource identifier is also loaded in that block. This is executable code constructing a named Lobby Event UI control, not merely an orphaned string.
- A higher-level control dispatcher in **0x141626490..0x1416266E1** calls this constructor at **0x141626518**, passing the Lobby-owned object substructure at `[rdi+0x3EA8]`, the selected control index, and its associated object pointer. This establishes that the Lobby Event control participates in the parent Lobby control-construction path.

### Confirmed EventChannelRenewal UI class/resource references

- Class-registration code at **0x1401EB7A0..0x1401EBA9E** references the class string `CTREventChannelRenewalUI::community_onRecvJoinMe` at **0x141CE3398**, passes class ID **0xE1** to helper **0x1419D01C0**, and then checks/registers entries including IDs 0xFA2 and 0xFA3. Treat 0xE1 as the observed class-registration identifier, not an outer network opcode.
- The actual resource-path literal `script/EventChannelRenewal/Main/EventChannelRenewalUI.data` begins at **0x141CE34D8**. Its real code xref is **0x1401EBF00** inside pdata-bounded routine **0x1401EBB50..0x1401EC55C**. The same routine also constructs a resource-name string from `EventChannelRenewalUI.data` at **0x141CE34F8** and associated UI/error resource strings.
- These facts independently establish (a) a Lobby Event control-construction path and (b) a registered EventChannelRenewal UI class with a resource-loading path. They do **not yet** establish the click callback from `LobbyEvent` to class ID 0xE1 / EventChannelRenewalUI, nor prove that the callback opens the UI for this Client state. The missing edge is the actual LobbyEvent click/command binding and its target UI-manager call.

### Rank 1 decision

Lobby Navigation remains **not complete**. Do not promote the structural count based on control construction plus an independently registered UI class. Structural inventory remains **3/6**; Rank 1 remains open. Next trace target is the control binding/activation path for the `LobbyEvent` GUI control, then the UI manager transition to the registered EventChannelRenewal class.

Static binary analysis only. No production source, opcode mapping/approval, SQL/schema/migration, runtime configuration or DB changed. No Release build or Live Client test was performed.


## 2026-12-17 — EventChannelRenewal selected-config and Auction availability boundary

A separate pass inspected the extracted R188607 EventChannelRenewal resource manifests in the R188607 research repository. This is resource/configuration evidence, not executable click-path or runtime proof.

### Selected EventChannelRenewal configuration

- `script/eventchannelrenewal/eventchanneldata.data` declares `StartEventChannel=false` and `SelectIndex="3"`. The selected channel entry 3 is `2023_DimensionTryOut`, with ChannelRoomMode 71, RoomMode 250, CompetitionType 24, PartyTypeMin 102, PartyTypeMax 105, ExchangeType 433, and RewardType1/2/3 all 305.
- `script/eventchannelrenewal/main/eventchannelrenewalui.data` and `eventchannelrenewallobby.data` also select entry 3. The selected main GUI is `gui2/2023_DimensionTryOut/Lobby/2023_DimensionTryOut_Main.gui`; selected Lobby GUI is `gui2/2023_DimensionTryOut/Lobby/2023_DimensionTryOut_Lobby.gui`.
- `script/eventchannelrenewal/eventchannelcategory.data` selects category set 3. Its declared entries are Lobby (Class 20001/SubClass 2), Daily Mission (20011/SubClass 1/Data 2), Season Pass (20016/SubClass 1/Data 4 and 5), and Collection (20009/SubClass 2/Data 8). This selected category set does **not** declare an Auction entry.

### Auction resource is not proof of active Lobby navigation

- `script/eventchannelrenewal/auction/eventchannelauction.data` independently exists and selects Auction presentation config 2, which points to 2025 Atelier Auction GUI resources. The result manifest also selects config 2 and points to 2025 Atelier result GUI resources.
- Auction's presence in the extracted resource tree therefore proves packaged Auction UI/config assets, but the selected EventChannel category set 3 does not expose Auction as one of its declared entries. Do not infer that the current LobbyEvent → EventChannelRenewal route opens Auction from this resource presence alone.
- The mismatch between selected EventChannel channel 3 (2023 DimensionTryOut) and Auction presentation config 2 (2025 Atelier) is a configuration boundary to resolve from actual Client callsites / runtime state, not a value to normalize or patch by guess.

### Interpretation and implementation gate

- `StartEventChannel=false` is a manifest value. Its precise gating semantics and whether it suppresses auto-start, manual UI opening, or another behavior have not been established from the data file alone.
- This pass does not identify the LobbyEvent click callback or prove the transition to class ID 0xE1. It narrows the expected bootstrap state and prevents treating Auction resources as an active menu route without a caller trace.
- No production code, opcode mapping/approval, SQL/schema/migration, runtime configuration or DB changed. No Release build or Live Client test was performed. Lobby Navigation remains incomplete; structural inventory remains **3/6** and Rank 1 remains open.


## 2026-12-17 — PE section-mapping correction and LobbyEvent action-path re-audit

This section supersedes earlier VA attribution in this report wherever a raw file offset was treated directly as an image VA. The R188607 PE `.rdata` section has VirtualAddress `0x1C66000` and PointerToRawData `0x1C65400`; for bytes in this section, the runtime VA is `ImageBase + VirtualAddress + (file_offset - PointerToRawData)`. The difference is `0xC00`. Recomputed addresses below were checked against the executable's section headers and disassembly.

### Correct LobbyEvent control construction

The four relevant strings are at these actual runtime VAs:

- Raw file offset `0x1ED5E60` → VA `0x141ED6A60`: `gui\\lobby\\event.png`
- Raw file offset `0x1ED5E78` → VA `0x141ED6A78`: `EventMainImg`
- Raw file offset `0x1ED5E88` → VA `0x141ED6A88`: `LobbyEvent`
- Raw file offset `0x1ED5E98` → VA `0x141ED6A98`: `EventTextImg`

The actual constructor/helper is `0x1410761F0..0x141076455`. It references the above strings, creates the `gui\\lobby\\event.png` control, and resolves/registers the named image children. The `CTRLobbyUI` virtual method `0x14123C0A0..0x14123E3C4` calls this helper during Lobby UI setup. A second callsite exists at `0x1410A2B26`.

Important correction: the previously cited function `0x141069550..0x141069B84` is not the LobbyEvent constructor. Its referenced resource is the unrelated `gui2\\SnowQueen\\Park\\SnowQueen_Join.gui` path. Withdraw that function as LobbyEvent evidence.

### CTRLobbyUI command handling and the legacy Popup_ route

RTTI and constructor evidence identify the parent class as `CTRLobbyUI`. Its embedded member at offset `+0x2CA8` is a `CLobbyEventPopupDlg` command-target object. The popup class has a command handler at `0x14122EEF0..0x14122F1FE`; inspected branches handle popup-internal controls such as `GoParkBtn_` and close behavior. This proves the popup class is present in the Lobby UI object, but does not by itself prove that the LobbyEvent control opens it.

The `CTRLobbyUI` command handler `0x141242760..0x1412440AA` contains two distinct routes:

- `EventChannelBtn` is a separate named control handled at approximately `0x141242F3C`. This branch runs channel/UI-state helpers and resets event-page state. It is not the `LobbyEvent` control, and the inspected branch does not directly call the `CTREventChannelRenewalUI` constructor/factory.
- A generic command prefix `Popup_` is handled at approximately `0x141243251`. The prefix string is at VA `0x141CFC6C4`. The handler strips the six-character prefix and passes the suffix to `0x141246A20`.

`0x141246A20..0x141246C24` accepts the suffix `PierootPartyBtn` (string at VA `0x141EFA8F8`) and loads `script\\jsonEventPageInfo.txt` (string at VA `0x141ED5578`). The corresponding research-repository resource contains a GUI path `gui2\\PierootParty\\Lobby\\PierootParty_Lobby.gui`. This is evidence of a legacy, data-driven Lobby event-page route, not evidence that it opens EventChannelRenewal.

The likely command form for that data entry is `Popup_PierootPartyBtn`; however, the actual binding from the `LobbyEvent` control to this command is not yet proven. The `gui\\lobby\\lobby.gui` resource/action binding is not present in the R188607 research-repository tree, and the executable's `LobbyEvent` identifier is only directly referenced by its control construction/update path. Do not claim the missing click edge from this evidence alone.

### Corrected CTREventChannelRenewalUI identity and resource evidence

The actual RTTI TypeDescriptor string `.?AVCTREventChannelRenewalUI@@` is at raw file offset `0x2927940`, mapping to VA `0x142928530`. Its primary vtable address point is `0x141CE36A0`. The class has a real constructor at `0x1401F2550..0x1401F278E` and destructor at `0x1401F2790..0x1401F28BA`.

The resource path `script/EventChannelRenewal/Main/EventChannelRenewalUI.data` is at raw file offset `0x1CE34D8`, mapping to VA `0x141CE40D8`. It is referenced by code in `0x1401F28E0`, `0x1401F5FF0`, and `0x1401FAB60`; these are genuine resource-path references and must not be dismissed as unrelated pointer/vtable data.

The string `CTREventChannelRenewalUI::community_onRecvJoinMe` is at raw file offset `0x1CE3398`, mapping to VA `0x141CE3F98`. Its use in `0x1401F4AD0` is method/callback diagnostic evidence, not proof of the class-registration mechanism.

The constructor is called from factory/state paths at `0x141608610`, `0x14164CF00`, and `0x141652840`. These prove that the Client can instantiate this UI class through those paths, but no inspected call chain yet connects the `LobbyEvent` control or the `Popup_` route to those factories.

Withdraw the earlier attribution of class ID `0xE1` to `CTREventChannelRenewalUI`. The previous attribution relied on mis-mapped string VAs; the cited registration routine does not establish that this UI class is registered under `0xE1`. Treat that ID association as unverified until independently traced.

### Current conclusion and remaining evidence

- LobbyEvent control construction in `CTRLobbyUI` is confirmed.
- `CTRLobbyUI` has a separate `EventChannelBtn` route and a generic `Popup_` route that loads legacy event-page JSON.
- A `CLobbyEventPopupDlg` member exists in `CTRLobbyUI`, but the exact activation edge from `LobbyEvent` to that popup is not yet proven.
- `CTREventChannelRenewalUI` exists, loads its own resource, and is instantiated by separate factory/state paths; no proven edge from `LobbyEvent` to that class has been found.
- The decisive missing artifact is the R188607 `gui\\lobby\\lobby.gui` file or the extracted GUI resource bundle containing its control/action bindings. The current research repository does not contain that generic Lobby GUI resource.
- No production C# handler, opcode mapping, SQL/schema, migration, or database was changed. No Release build, runtime test, or live Client test is claimed.


## 2026-12-17 — LobbyEvent period-gate and action-binding boundary

A focused re-read of the R188607 executable's LobbyEvent helper establishes an additional control-visibility condition:

- The LobbyEvent control constructor `0x1410761F0..0x141076455` calls helper `0x1410765C0` with the control name `LobbyEvent` at VA `0x141ED6A88`.
- In `0x1410765C0..0x14107717F`, the exact `LobbyEvent` string branch compares the control name and constructs lower/upper date bounds from the literal tokens `20060929000000` and `20061014000000` (runtime VAs `0x141ED6B38` and `0x141ED6B68`). It then compares the current time value against those bounds and returns a Boolean used by the constructor before the control's follow-up visual update calls.
- This proves LobbyEvent has a compiled, name-specific period gate in addition to its image/control construction. The literal values are recorded as raw date tokens; do not infer calendar/timezone semantics or claim that the control is currently hidden without validating the date parser and runtime clock source.
- Other neighboring branches in the same helper contain distinct names and separate date tokens (including `TREvent`, `EXEvent`, `PROom4`, `LunarNewYear`, and `WhiteDay`); they are not interchangeable with LobbyEvent's gate.

### Click/command binding remains unresolved

- The executable command handler accepts a generic `Popup_` prefix and routes suffix `PierootPartyBtn` to `jsonEventPageInfo.txt`, but the research repository does not contain `gui\\lobby\\lobby.gui` or an equivalent generic Lobby GUI action-binding file.
- Global repository searches for `gui\\lobby\\lobby.gui`, `Popup_PierootPartyBtn`, and the `LobbyEvent`/image identifier combination found no matching source resource. This absence is a repository-coverage limitation, not proof the Client package lacks the resource.
- Therefore do not claim that clicking LobbyEvent dispatches `Popup_PierootPartyBtn`, opens `CLobbyEventPopupDlg`, or opens `CTREventChannelRenewalUI`. The name-specific period gate is not a click binding.
- No implementation is authorized by this evidence. The next useful input is the extracted generic Lobby GUI/action-binding resource (or its containing resource package), after which the button's command can be matched against the existing `CTRLobbyUI` command handler.

No production C#, opcode mapping, SQL/schema/migration, runtime configuration, or database changed. No Release build, runtime test, or Live Client test is claimed. Rank 1 remains open; structural inventory remains 3/6.


### 2026-12-17 — LobbyEvent date-token parser and runtime clock source

A further disassembly pass resolved the date-token format and the clock abstraction used by the LobbyEvent period gate:

- The name-specific LobbyEvent branch at 0x141076882..0x1410768B8 passes the two 14-character numeric tokens 20060929000000 and 20061014000000 to parser 0x141939F00.
- Parser 0x141939F00 explicitly checks all 14 characters are decimal digits, decodes year/month/day/hour/minute/second fields, validates month in 1–12 and hour/minute/second in 0–59, and converts the resulting date-time structure through an imported Windows time-conversion function. The token format is therefore YYYYMMDDHHMMSS; the previous uncertainty about whether the tokens were arbitrary identifiers is resolved. The parser's visible checks do not establish full month-specific day validation or timezone policy.
- The helper obtains the current time through 0x140ECD820, a lazy-initialized clock object. When its active flag is set, it computes a current value from the object's base/offset/rate/clamp fields. When inactive, the caller falls back to 0x1400374D0, which obtains a Windows system FILETIME through an indirect API call and converts it to the same internal time scale. This is a clock abstraction with a system-clock fallback; the disassembly does not establish which branch is active in a particular live session or the timezone used by the Windows conversion.
- At 0x141076C62..0x141076C7C, the helper returns false when the lower bound is greater than the current value or the upper bound is less than the current value; otherwise it proceeds through the true return path. The bounds are therefore inclusive in the internal comparison.
- The constructor 0x1410761F0 calls this helper and only calls its subsequent visual-update routines 0x141076510 and 0x141076560 when the returned Boolean is true. This establishes that the period gate controls whether those follow-up visual updates execute. It still does not prove the actual rendered visibility state or the LobbyEvent click/action binding.

**Evidence boundary:** the compiled gate and date-token format are now established, but the current live clock branch, timezone interpretation, actual UI visibility, and click binding remain unverified. No code or configuration should be changed on this basis.


### 2026-12-17 — Generic Lobby GUI resource-path load confirmed in executable

A direct byte-string scan of the uploaded R188607 executable found the exact ASCII path gui\\lobby\\lobby.gui at raw offset 0x1EF9618, mapped using the verified PE section delta to VA 0x141EFA218. Disassembly xref search found a code reference at 0x14123C4B3 inside the Lobby UI setup routine:

- The routine copies the path into a local string object and calls 0x1413E1CA0 at 0x14123C4F0, passing the Lobby-owned context and an output slot.
- The returned object is stored at [rsi+0xF90], establishing that the Lobby setup path actually requests/loads the generic gui\\lobby\\lobby.gui resource. This is stronger than merely finding an unreferenced path literal.
- The same Lobby UI class setup sequence separately calls the LobbyEvent control constructor at 0x14123D5B3 (and another callsite exists at 0x1410A2B26). This places generic Lobby GUI resource loading and LobbyEvent control construction within the same Lobby UI initialization flow.
- The executable contains the path string and its load call, but not the GUI resource's serialized action-binding contents as a standalone embedded file. The research repository also still lacks the extracted gui\\lobby\\lobby.gui file. Therefore this closes the question of whether the executable references/loads the generic Lobby GUI resource, but it does not reveal which action is bound to LobbyEvent.

**Correction to evidence wording:** the generic Lobby GUI path is present in the executable as a referenced resource path. The missing artifact is the extracted resource content/action-binding data, not the path reference itself. Continue to avoid asserting LobbyEvent -> Popup_PierootPartyBtn, CLobbyEventPopupDlg, or CTREventChannelRenewalUI until that binding is read or runtime-dispatched.


### 2026-12-17 — StartEventChannel automatic UI routing semantics resolved

A deeper trace of the EventChannelRenewal manager singleton resolves the meaning of the selected manifest's StartEventChannel=false flag:

- The manager singleton is lazily initialized by 0x1401E9840 at global object 0x142B045F0 with vtable 0x141CE3650. Its constructor loads the resource path script/EventChannelRenewal/EventChannelData.data and reads the boolean key StartEventChannel.
- The key and resource path are referenced at VAs 0x141CE3200 and 0x141CE3218. The parsed boolean is stored in the manager object's byte at offset +0x39 (global address 0x142B04629).
- The transition routine at 0x141653447 reads that exact manager byte. If true, it calls CTRNetPlayManager::openEventChannel at 0x14164CF00; if false, it calls CTRNetPlayManager::openLobby at 0x14164CE90.
- openEventChannel constructs CTREventChannelRenewalUI through constructor 0x1401F2550 and installs it as the current UI. openLobby takes the ordinary Lobby route.
- Therefore StartEventChannel is confirmed as an automatic initial UI-routing switch. For the currently selected R188607 EventChannelData manifest, StartEventChannel=false means this automatic transition chooses the normal Lobby rather than auto-opening CTREventChannelRenewalUI.

**Important boundary:** this does not prove that manual Lobby controls are blocked when StartEventChannel=false. It only proves the automatic startup/transition branch. The separate EventChannelBtn and LobbyEvent control paths still require their own action/command trace. Do not change the manifest flag to true as a workaround; that would change initial navigation rather than prove the intended LobbyEvent action.


### 2026-12-17 — Corrected CTRLobbyUI command-handler branch attribution

A re-read of the full command handler `0x141242760..0x1412440AA` corrects the nearby branch attribution:

- The string comparison at `0x141242F3C` is against `RunChannelBtn` (string VA `0x141EFA660`), not `EventChannelBtn`.
- The actual `EventChannelBtn` comparison occurs at `0x141242FC5` against string VA `0x141EFA650`.
- On a match, the handler enters `0x141242FD9` and performs Lobby/UI cleanup and state reset: calls helper `0x141061A80` with the Lobby subobject at `+0x2D10`, clears/resets state associated with `+0xF40`, updates controls/state objects at `+0x2C70` and `+0x2C80`, clears the popup/UI objects at `+0xF98`, and invokes additional state/UI routines including `0x141244ED0` and `0x1416D4610`. It then calls `0x14010EF50` and `0x14164B5B0`.
- The inspected branch does not directly call `CTRNetPlayManager::openEventChannel` (`0x14164CF00`) nor construct `CTREventChannelRenewalUI` (`0x1401F2550`). The final calls enter generic manager/state routines; their exact relationship to opening EventChannelRenewal is not established by this branch alone.
- The distinct generic `Popup_` prefix branch remains at `0x141243251`, strips six characters and calls `0x141246A20`. That helper recognizes suffix `PierootPartyBtn` and loads `script\\jsonEventPageInfo.txt`; this is a legacy data-driven page route, not proof of the LobbyEvent control's binding.

**Evidence correction:** withdraw any wording that placed the `EventChannelBtn` comparison at `0x141242F3C`. The exact comparison address is `0x141242FC5`; `0x141242F3C` belongs to `RunChannelBtn`. No LobbyEvent -> Popup_ binding or manual EventChannelRenewal opening is yet proven.


### 2026-12-17 — Separate manual EventChannel open callback exists; Lobby binding remains unproven

A full executable disassembly/xref pass found a distinct manual-open callback path, separate from the `StartEventChannel` automatic-start flag:

- Function `0x14102B520` obtains the EventChannel manager singleton (`0x1401E9D00`), sets byte offset `+0x38` to `1`, obtains the current NetPlay manager (`0x14010EF50`), and tail-jumps to `CTRNetPlayManager::openEventChannel` at `0x14164CF00`.
- Its adjacent counterpart `0x14102B500` sets the same manager byte `+0x38` to `0` and tail-jumps to `openLobby` at `0x14164CE90`.
- The manual-mode byte at `+0x38` is distinct from the manifest `StartEventChannel` byte at `+0x39` read by transition routine `0x141653447`. Do not conflate the manual callback's mode selection with the automatic-start configuration.
- Both `0x1416094FD` and `0x141652CE3` are additional constructor callsites for `CTREventChannelRenewalUI` (`0x1401F2550`); their surrounding code checks manager byte `+0x38` before constructing/installing that UI. This independently supports the `+0x38` manual/current-mode flag's role in UI installation.
- `0x14102B500` and `0x14102B520` appear as adjacent entries in 55 repeated vtable-like tables in `.rdata`, indicating shared callback methods are present in multiple UI/control classes. However, this alone does not identify which concrete control binds either callback.
- The `CTRLobbyUI` `EventChannelBtn` command branch at `0x141242FC5` still does not directly call `0x14102B520`, `openEventChannel`, or the EventChannel UI constructor. It performs its own Lobby/UI state cleanup and invokes generic state routines. No direct or data-driven binding from `EventChannelBtn` or `LobbyEvent` to `0x14102B520` has been established.

**Conclusion:** the Client contains a concrete manual EventChannel open callback (`0x14102B520`) and a corresponding Lobby callback (`0x14102B500`), but the control-to-callback binding is still the missing link. This narrows the next investigation to the class/vtable/resource binding that selects these callbacks; it does not yet prove Lobby button navigation works.


### 2026-12-17 — EventChannelBtn branch's exact Lobby state effect

A focused pass over the complete `CTRLobbyUI` command-handler function `0x141242760..0x1412440AA` established the state value written by the `EventChannelBtn` branch:

- The handler initializes nonvolatile register `r13d` to zero at `0x1412427A1`; no instruction in this function writes a different value to `r13d` before the `EventChannelBtn` branch.
- After matching `EventChannelBtn` at `0x141242FC5`, the branch first calls the Lobby subobject reset helper `0x141061A80` with `this+0x2D10`.
- It checks current Lobby state at `this+0xF40`; if the value is `9`, it exits the branch without the subsequent transition sequence. Otherwise it stores `r13d` (therefore exactly `0`) into `this+0xF40` at `0x141242FF8`.
- It then runs Lobby state/UI refresh and cleanup calls: optional cleanup on `this+0x2CF8`, `0x141244960`, updates the `+0x2C70` control state, updates `+0x2C80` if present, clears the popup holder at `+0xF98`, clears associated control objects, calls `0x141244ED0(this, true)`, conditionally updates `+0xEC8`, then calls generic state-dispatch routine `0x14164B5B0`.
- This is a concrete reset to Lobby UI state value 0, guarded by current state != 9. The inspected branch still does not set EventChannel manager byte `+0x38`, call `0x14102B520`, call `openEventChannel`, or construct `CTREventChannelRenewalUI` directly.

**Interpretation boundary:** the exact local UI state effect is established; the semantic label for state 0 and whether later indirect state processing can cause a channel transition remain unproven. Do not label this branch as a working EventChannel navigation action without a trace through the generic state dispatcher or a live Client observation.


### 2026-12-17 — CTRLobbyUI inherits the manual EventChannel callbacks

A focused RTTI/vtable pass resolves the class ownership of the previously found manual-open callback pair:

- MSVC RTTI for `CTRLobbyUI` identifies its primary base as `CTRCommonUIBase`; its hierarchy also includes `CGUIButtonEventNotify` and the other previously listed interface bases. The `CTRLobbyUI` primary vtable address point is VA `0x141EFB498`.
- The `CTRCommonUIBase` primary vtable address point is VA `0x141EC8D40`. Its slots 128 and 129 contain `0x14102B500` and `0x14102B520`, respectively.
- The `CTRLobbyUI` primary vtable at `0x141EFB498` contains the same pair at slots 128 and 129. Thus these callbacks are inherited virtual methods available through the actual Lobby UI class, not merely unrelated methods found in EventChannel or room classes.
- Constructor path `0x14123B720` calls `CTRCommonUIBase` constructor `0x141025540`; the Lobby constructor then installs its own primary vtable at `0x141EFB498`. This independently confirms the inheritance/vtable relationship.
- Callback bodies remain as previously traced: `0x14102B500` sets EventChannel manager byte `+0x38=0` and opens Lobby; `0x14102B520` sets `+0x38=1` and opens EventChannelRenewal.

**Evidence boundary:** this proves that CTRLobbyUI inherits both manual mode-switch callbacks. It does not prove that the `LobbyEvent` control, the separate `EventChannelBtn` command branch, or any particular `lobby.gui` control binding invokes slot 129. The inspected `EventChannelBtn` handler still performs its own state reset and does not directly call either callback. The extracted `gui\\lobby\\lobby.gui` action-binding content or a live Client callback trace remains necessary to close the control-to-callback edge.

No production code, opcode mapping, SQL/schema/migration, configuration, or database changed. No Release build, runtime test, or Live Client test is claimed. Rank 1 remains open; structural inventory remains 3/6.


### 2026-12-17 — EventChannelBtn control path and Lobby background dispatcher traced

A further trace links the named `EventChannelBtn` control to the Lobby object and clarifies the downstream helper called by its command branch:

- Lobby setup routine `0x14123C0A0..` constructs the exact resource/control path `SubLobbyFrame/EventChannelBtn` (string VA `0x141EFA3C0`) at `0x14123CCB1`. It passes the path through the Lobby GUI lookup helper `0x1416D72A0` and stores the returned control pointer at `CTRLobbyUI+0xEC8`. This proves that `EventChannelBtn` is a concrete SubLobbyFrame control loaded into the Lobby object; it is distinct from the separately constructed `LobbyEvent` banner/control.
- The `CTRLobbyUI` command handler compares the command name `EventChannelBtn` at `0x141242FC5`. Its branch performs the previously documented guarded state reset and cleanup, then calls `0x14164B5B0` at `0x141243094`.
- The called helper `0x14164B5B0` obtains a current mode/theme value, dispatches values `0x34..0x55`, and builds/loads themed Lobby background GUI resources. Confirmed examples include `gui2\\2019Frontier\\background\\BG_2019Frontier_Lobby.gui`, `gui2\\DeveloperFestival\\background\\BG_2019DeveloperFestivalLeague.gui`, `gui2\\2020_S1_Chaser\\background\\BG_Chaser.gui`, `gui2\\2020HCFestival\\background\\BG_2020HCFestival_Lobby.gui`, `gui2\\2020Underworld\\background\\BG_2020Underworld_Lobby.gui`, `gui2\\2021_TRDream\\background\\BG_2021_TRDream_Lobby.gui`, `gui2\\2021_EmotionIsland\\background\\BG_2021_EmotionIsland_Lobby.gui`, `gui2\\2021_Eclipse\\background\\BG_2021_Eclipse_Lobby.gui`, `gui2\\2023_BowNavi\\background\\BG_2023_BowNavi_Lobby.gui`, `gui2\\2023_Blossom\\background\\BG_2023_Blossom_Lobby.gui`, `gui2\\2023_DesertKingdom\\background\\BG_2023_DesertKingdom_Lobby.gui`, `gui3\\2024_Nightmare\\background\\BG_2024_Nightmare_Lobby.gui`, `gui3\\2024_LastChaos\\background\\BG_2024_LastChaos_Lobby.gui`, `gui3\\2025_AnimalVillage\\background\\BG_2025_AnimalVillage_Lobby.gui`, and `gui3\\2025_Atelier\\background\\BG_2025_Atelier_Lobby.gui`.
- The same helper is called during Lobby setup at `0x14123E051` and another Lobby path at `0x14123F1ED`, consistent with a Lobby background/theme refresh role rather than a one-off EventChannel navigation routine.
- The EventChannelBtn branch itself still does not call `0x14102B520`, `CTRNetPlayManager::openEventChannel`, or the `CTREventChannelRenewalUI` constructor. The manual callback remains inherited by CTRLobbyUI through CTRCommonUIBase (slots 128/129), but no evidence links this particular control command to slot 129.

**Conclusion boundary:** the SubLobbyFrame/EventChannelBtn resource control and its Lobby command branch are now linked. The branch's downstream helper is a themed Lobby-background dispatcher; this closes the earlier uncertainty about whether that helper itself opens EventChannelRenewal. It does not establish the separate `LobbyEvent` action binding or a working manual EventChannel entry. The extracted `gui\\lobby\\lobby.gui` action-binding data or a live Client callback trace is still needed.

No production code, opcode mapping, SQL/schema/migration, configuration, or database changed. No Release build, runtime test, or Live Client test is claimed. Rank 1 remains open; structural inventory remains 3/6.


### 2026-12-17 — CTRLobbyUI generic `LobbyBtn` command reaches EventChannel open callback

A deeper trace of the fallback command dispatcher found a concrete code-level route into EventChannelRenewal, separate from the explicit `EventChannelBtn` command branch:

- The `CTRLobbyUI` command handler `0x141242760..0x1412440AA` falls through to helper `0x1410269C0` at callsite `0x141243B62`, passing the current Lobby UI object (`r14`) and the command-name pair.
- Helper `0x1410269C0` has an exact 8-character command comparison against `LobbyBtn` (string VA `0x141EC8538`). If the current UI object's DWORD at offset `+0xD4` equals `1` (and the earlier guard conditions pass), it invokes the object's virtual slot at vtable offset `+0x408`.
- The verified `CTRLobbyUI` primary vtable at VA `0x141EFB498` has `0x14102B520` at that slot (index 129). This is the manual EventChannel callback already disassembled: it sets EventChannel manager byte `+0x38=1` and tail-calls `CTRNetPlayManager::openEventChannel` at `0x14164CF00`.
- Therefore the executable has a concrete conditional route: `CTRLobbyUI` command `LobbyBtn` -> generic command helper -> CTRLobbyUI virtual slot 129 -> manual EventChannelRenewal open. The route is conditional on the UI object's `+0xD4 == 1` state and the helper's preceding checks.
- The same helper separately recognizes `RenewalChannelBtn` (18-character command) and constructs a `yesno.gui` confirmation path; do not conflate that route with `LobbyBtn` or assume its confirmation callback is the same EventChannel callback.

**Critical boundary:** this proves a code-level command-to-callback route for the literal command `LobbyBtn`; it does not prove which Lobby GUI control emits that command. In particular, it does not yet prove `LobbyEvent` -> `LobbyBtn`, and `LobbyBtn` is distinct from both `LobbyEvent` and `SubLobbyFrame/EventChannelBtn`. A recursive tree check of the R188607 research repository (5,557 paths) found no root `gui/lobby/lobby.gui`; code searches also found no extracted binding resource containing `LobbyBtn` or `RenewalChannelBtn`. The generic Lobby GUI action-binding content or live Client command trace is still required to identify the originating control.

No production code, opcode mapping, SQL/schema/migration, configuration, or database changed. No Release build, runtime test, or Live Client test is claimed. Rank 1 remains open; structural inventory remains 3/6.



### 2026-12-20 — Owner runtime comparison: R187237 renders the Lobby Event shell; R188607 does not

The owner clarified an important control observation:

- With the R187237 client/profile, the Lobby Event page itself can load/render, but the activity UI functions do not work.
- With the current R188607 client/profile, the Lobby Event frame is visible but its central content area is blank (screenshot supplied 2026-12-20).
- The R188607 log supplied with that screenshot covers 22:16:52–22:17:22. It contains ordinary Lobby traffic and no RX entries for the seven EventChannelRenewal action requests listed in §3.2 (726, 799, 1070, 1227, 1579, 1797, 1811).

This comparison changes the investigation boundary:

1. **Do not treat the seven EventChannelRenewal action requests as the page bootstrap.** Their names describe operations such as using event-period points, retrieving schedule-reward user info, using day-period points, retrieving team lucky-bag data/materials, receiving schedule rewards, and retrieving user points. Their absence in this log only establishes that these actions were not sent during the captured interval. It does not establish that the Event page's initial load request is missing.
2. **Separate shell rendering from activity functionality.** R187237 rendering the page shell is evidence that local UI/resource loading can succeed independently of the activity action handlers. It does not prove the R187237 server implements the R188607 EventChannelRenewal feature, and it must not be used as an R188607 packet/DB contract.
3. **Revisit the first-open path.** The exact first-open network request and the data source that populates the central content remain unidentified. The already traced `LobbyBtn` → CTRLobbyUI virtual slot 129 → `CTRNetPlayManager::openEventChannel` path is conditional on the Lobby UI object's state and still lacks proof of which GUI action binding emits `LobbyBtn`. Continue from that point instead of assuming the seven action opcodes are bootstrap.
4. **Treat raw 2372 separately.** The supplied log contains `SHOWLESS_POPUP_WINDOW_SET_TIME_REQ` raw 2372 (11-byte packet) and the current server ignores it. No evidence currently connects this request to the Event page's blank central content; do not claim it is causal without tracing its Client receiver/callback.
5. The previous observation that raw 542 and raw 1199 were absent must not be used as proof of an Event bootstrap failure. They are not established as the first-open request for this Lobby Event path.

### Updated next investigation sequence

- Trace the concrete `LobbyEvent` control/action binding to the existing conditional `LobbyBtn` command route, including the `+0xD4 == 1` gate.
- Follow `CTRNetPlayManager::openEventChannel` through the actual manager/network state transition and identify any server-bound request using the packet submission path, not numeric-immediate guesses.
- Identify the Client receive-side data source/parser that fills the central Event Lobby content.
- Only then decide whether R188607 needs a new raw route, a valid response/data set, or a local UI-state prerequisite.
- Keep the seven known EventChannelRenewal action handlers as a separate follow-up implementation track; they are not a substitute for page bootstrap.

**Evidence classification:** the R187237-vs-R188607 behavior is owner-reported runtime evidence; the 22:16:52–22:17:22 packet observations are from the supplied log; the conditional `LobbyBtn` route is from the existing static disassembly trace. The exact Event first-open network request, response parser and central-content data source remain unknown. No production code, SQL, opcode mapping or runtime configuration was changed in this update.


## 2026-12-20 — Main UI initialization marker vs Lobby Event shell

This follow-up reconciles the R187237 owner comparison with the previously established R188607 Client request path. It does not assume that the visible Lobby Event shell and the EventChannelRenewal Main UI are the same UI object or navigation route.

### Confirmed Main UI request sequence

- The active Research resources select SelectIndex="3" for EventChannelRenewal Main and Lobby, with the selected channel 2023_DimensionTryOut.
- The selected Main UI entry points to gui2/2023_DimensionTryOut/Lobby/2023_DimensionTryOut_Main.gui and sets RequestItem=103528.
- Client routine 0x1401F28E0 is the EventChannelRenewal Main UI initialization path. After local resource/category setup, it conditionally sends raw 542 GET_AVATAR_ITEM_ONE_REQ with one Int32 from the loaded RequestItem, gated by manager byte +0x78 != 0 and a positive item value. It then sends raw 1199 NEW_SEASON_PASS_USER_INFO_REQ with no application payload; this second send is unconditional within the observed initialization routine.
- The active Server already has the raw 542 → logical 1324 route to ItemHandle.Handle_GetAvatarItemOne and raw 1199 → logical 1805 route to CompetitionEventHandle.Handle_NewSeasonPassUserInfo, with existing ACK serializers and TX mappings. No duplicate bootstrap Handler is justified.

### Reinterpretation of the supplied R188607 log

The supplied 22:16:52–22:17:22 log contains neither raw 542 nor raw 1199. The absence of raw 542 is not decisive because its Client send is conditional. The absence of raw 1199 is more informative: if this log covers the Main UI initialization moment and records the relevant RX traffic, the unconditional raw-1199 send block was not reached. Alternative explanations remain that the capture window missed the UI initialization moment or that the relevant RX row was filtered/not captured. This observation is a marker for whether the EventChannelRenewal Main UI initialization ran; it is not evidence that raw 1199 is the click-time request and does not explain why the LobbyEvent control failed to reach that initialization.

### Navigation boundary and next action

- The owner's R187237 result is specifically that the Lobby Event page shell renders while activity functions do not work. This is not proof that the R187237 shell route is the same as the R188607 EventChannelRenewal Main UI route.
- R188607 static evidence independently identifies the LobbyEvent control constructor, a generic legacy Popup_ route, and EventChannelRenewal UI factory/open paths. The decisive click/action-binding edge remains unavailable because the extracted gui\\lobby\\lobby.gui action-binding resource is not present in the Research tree.
- Continue by resolving the actual LobbyEvent command binding or observing its runtime callback, then distinguish whether it enters the legacy popup route or calls the EventChannelRenewal open callback. Use raw 1199 only as a marker that Main UI initialization has begun; do not add a fabricated ACK or change StartEventChannel as a workaround.

No production source, opcode mapping, SQL/schema, or runtime configuration changed. No Release build or live Client test is claimed.


## 2026-12-20 — Correction: LobbyBtn route, selected UI resources, and withdrawn raw-1199 inference

This section corrects the immediately preceding Main UI initialization-marker note. **Do not use the absence of raw 1199 in the supplied log as proof that the visible Lobby Event's first-open path was not reached.** Raw 542 and raw 1199 were established in a separate EventChannelRenewal Main UI initialization routine, but neither is established as the first-open request for the Lobby Event shell/central-content route observed by the owner. The prior statement that raw 1199 is an unconditional marker for this specific Lobby Event navigation is withdrawn. The log's absence of these opcodes is not causal evidence for the blank central panel.

### Strongest proven navigation route so far

The existing disassembly establishes a conditional code-level route for the literal command `LobbyBtn`:

`CTRLobbyUI command handler` → `0x1410269C0` → condition `CTRLobbyUI+0xD4 == 1` (plus earlier guards) → virtual slot `+0x408` / slot 129 → `0x14102B520` → EventChannel manager byte `+0x38=1` → `CTRNetPlayManager::openEventChannel` (`0x14164CF00`) → construction/install of `CTREventChannelRenewalUI`.

This proves what happens if the generic command `LobbyBtn` reaches the helper while its conditions pass. It does **not** prove that the named `LobbyEvent` banner emits `LobbyBtn`. Keep the following controls/routes distinct:

- `LobbyEvent`: named banner/control constructed in Lobby setup; its action binding remains unknown.
- `LobbyBtn`: generic command recognized by `0x1410269C0`, conditionally invoking virtual slot 129 and opening EventChannelRenewal.
- `SubLobbyFrame/EventChannelBtn`: separate concrete Lobby control whose command branch resets local Lobby state; no direct openEventChannel call was established there.
- `RunChannelBtn`: another distinct command.
- `Popup_PierootPartyBtn`: legacy JSON-driven page route loaded through `script/jsoneventpageinfo.txt`; its GUI lists Story/navigation controls and is not evidence of the EventChannelRenewal Main UI.

### Selected R188607 resources rechecked

- `script/eventchannelrenewal/eventchanneldata.data`: `SelectIndex=3`, `eventChannelName=2023_DimensionTryOut`, `StartEventChannel=false`.
- `script/eventchannelrenewal/main/eventchannelrenewallobby.data`: selected Lobby GUI is `gui2/2023_DimensionTryOut/Lobby/2023_DimensionTryOut_Lobby.gui`.
- `script/eventchannelrenewal/main/eventchannelrenewalui.data`: selected Main GUI is `gui2/2023_DimensionTryOut/Lobby/2023_DimensionTryOut_Main.gui`; tab/subtab GUI paths are also selected; `DefaultCategoryIndex=1`, `CollectionCategoryIndex=3`, `RequestItem=103528`.
- `script/eventchannelrenewal/eventchannelcategory.data` index 3 defines the available Lobby, Daily Mission, Season Pass, and Collection categories. These manifests define the selected Client UI assets and category set, but do not provide the LobbyEvent action binding or the central-content data source.
- `script/jsoneventpageinfo.txt` contains a legacy `PierootParty_Lobby.gui` entry with story/navigation buttons. It is a separate legacy Popup_ route.

### Missing artifact and next investigation

The Research repository currently contains the EventChannelRenewal data manifests and legacy event JSON, but no extracted root `gui\\lobby\\lobby.gui` serialized action-binding resource and no selected `2023_DimensionTryOut` GUI files. The executable confirms it loads the generic Lobby GUI resource; the missing evidence is its serialized action binding, not the executable's resource-path reference. The exact edge `LobbyEvent` → `LobbyBtn` (or another command) remains unknown. Next, obtain/inspect that resource bundle or a runtime Client command trace; then follow `openEventChannel` through its actual state/network receive path and identify the parser/data source that fills the selected Main UI's central content. Keep raw 2372 as a separate unproven lead; do not implement a guessed handler/ACK.

No production C#, opcode mapping, SQL/schema, or runtime configuration changed. No build or live Client test is claimed.


## 2026-12-20 — User correction: R188607 Event target is 2025_Atelier, not 2023_DimensionTryOut

The user had already explicitly established that the active R188607 Event content is **2025_atelier**. The previous audit incorrectly promoted the values in the older EventChannelRenewal manifests (SelectIndex=3 / 2023_DimensionTryOut) into the active target configuration. That inference is withdrawn. Do not use 2023_DimensionTryOut as the implementation target or as proof of the active R188607 Lobby Event content.

### Rechecked Research repository evidence

The Research repository tree at commit `3b0f4718fc57ba9b1a8ab00085fc4f95aa56654f` contains a substantial `gui3/2025_atelier/` resource family, including:
- `gui3/2025_atelier/lobby/2025_atelier_lobby.gui`
- `gui3/2025_atelier/lobby/2025_atelier_mission.gui`
- `gui3/2025_atelier/lobby/2025_atelier_seasonpass.gui`
- `gui3/2025_atelier/lobby/2025_atelier_collection_base.gui` and related collection resources
- `gui3/2025_atelier/lobby/2025_atelier_tradingpost.gui`
- `gui3/2025_atelier/lobby/2025_atelier_auctionpopup.gui` and related auction resources
- `gui3/2025_atelier/lobby/2025_atelier_myatelier.gui`
- `gui3/2025_atelier/background/bg_2025_atelier_lobby.gui`

Additional independent script references to 2025 Atelier were confirmed:
- `script/eventchannel/dailymission/eventchanneldailymission.data`: `ActiveIndex=6`, with `GuiPrefix=gui3/2025_Atelier/Lobby/2025_Atelier_`, `MissionType=67`, `HarvestType=386`, `PuzzleKind=33`, `PGNum=82`.
- `script/eventchannelrenewal/auction/eventchannelauction.data`: `SelectIndex=2`, whose main/ready/bidding/end/exit GUI paths point to `gui3/2025_Atelier/Lobby/2025_Atelier_...`.

### Correct evidence boundary

The files `script/eventchannelrenewal/eventchanneldata.data`, `main/eventchannelrenewallobby.data`, `main/eventchannelrenewalui.data`, and `eventchannelcategory.data` in the Research snapshot still literally contain index 3 / 2023_DimensionTryOut. They are evidence of a legacy/configuration branch present in the repository, but they are **not sufficient evidence that this is the active R188607 Event experience**. The prior section titled “Selected R188607 resources rechecked” incorrectly described those values as the selected active Event resources; its active-target conclusion is superseded by this correction.

The presence of the 2025_Atelier GUI family and the independently selected 2025_Atelier Daily Mission/Auction resources supports the user's stated target. It does not yet prove which top-level Lobby control opens which 2025_Atelier GUI, nor the exact server request/response contracts for each feature. Keep those questions open and investigate using 2025_Atelier resources and the R188607 Client binary. Do not switch back to 2023 because an unrelated/older manifest has SelectIndex=3.

### Required next investigation

1. Trace the R188607 Lobby Event entry against the 2025_Atelier Lobby GUI/resource family, not the 2023_DimensionTryOut Main GUI.
2. Identify the 2025_Atelier page's actual resource/script loaders and the local configuration files that select its feature pages.
3. Follow the 2025_Atelier Mission, Season Pass, Collection, Trading Post/Auction, and My Atelier pages to their Client request serializers and receive parsers.
4. Compare those exact R188607 Client contracts with existing Server routes before implementing handlers. No 2021 database schema/logic is to be used as a substitute.
5. Revisit prior conclusions that were derived solely from the 2023_DimensionTryOut manifest selection; retain only binary-level facts that are independent of the wrong resource target.

No production C#, SQL/schema, opcode mappings, or runtime configuration changed in this correction. No build or live Client test is claimed.


## 2025 Atelier R188607 selector and request-path findings (2026-12-20)

### Active Client selectors

- `script/eventchannel/eventchannelppver2data.data`: ActiveIndex=3; entry 3 selects `gui3/2025_Atelier/Lobby/2025_Atelier_`, HarvestType=386, PuzzleKind=37, PGNum=87.
- `script/eventchannel/eventchannelgameroomui.data`: entry 8 selects 2025 Atelier lobby background/game-room GUI, TeamIndex1=148, room kinds 392–400.
- Daily Mission: ActiveIndex=6, MissionType=67, HarvestType=386, PuzzleKind=33, PGNum=82. Atelier Collection Category: Group=21, CollectionType=175; Bundle group=22; My Atelier group=23, CollectionType=187; ArtDrawing CombinationShop COLLECTION_TYPE=1; TradingPost HarvestType=386.
- Client binary contains `CCTREventChannelScenarioWinter2025` and references to Atelier Collection, TradingPost, Leaflet, SeasonPass, roominfo and mapDropList resources. These establish a real R188607 2025 Atelier feature family; they do not make 2023_DimensionTryOut active.

### Observed requests and corrected ACK routing

The supplied Client capture contains ItemCollection_PROTOCOL requests with inner=2 and themes 13,21,22,23,24, plus 33 CollectionMission requests. The previous `LobbyHandle.Handle_ItemCollectionProtocol` condition (`theme <= 0 || inner == 2 || inner == 3`) routed every nonzero inner=2 theme to aggregate USER_INFO. The condition is now `theme <= 0 || inner == 3`; nonzero inner=2 themes reach the existing theme-value ACK path, and the handler logs inner/theme/value. This is a confirmed response-routing correction for the observed Atelier collection groups, not proof that the whole Event page is open.

The CollectionMission handler now logs request type/found/count; MissionHolder logs loaded rows/types and whether `EssenCollectionMissionInfo.fdType=175` exists. The active DB's actual type-175 row count remains unverified until the updated Server runs against the user's R188607 DB. No DB schema or rows were fabricated or changed.

### Top-level Lobby route remains unresolved

Research does not contain `gui/lobby/lobby.gui` or `script/EventChannelListInfo.txt`. Binary analysis confirms a generic `LobbyBtn` command can call `CTRNetPlayManager::openEventChannel`, but does not prove the visible `LobbyEvent` control emits `LobbyBtn`. Keep that edge unresolved until the R188607 root Lobby GUI asset or equivalent runtime command evidence is available. Do not use EventChannelRenewal/2023 as a substitute.

### Changes and verification

- `AgentServer/AgentServer.Packet/LobbyHandle.cs`: nonzero ItemCollection theme routing corrected; theme-value log added.
- `AgentServer/AgentServer.Packet/Mission.cs`: CollectionMission request logging added.
- `AgentServer/AgentServer.Holders/MissionHolder.cs`: startup type-175 availability logging added.
- Commits: `6910d7a9dcda0eb9504cf2109ce5c135d92ef2f9`, `39d49f20644a0a5c77a736aabfa8f6a6841820f1`, `2953d6cfcf460ce8873c536bf153372770ae5201`; readback verified at HEAD `2953d6cfcf460ce8873c536bf153372770ae5201`.
- Static source checks passed. No build or live Client test has been performed.

### Next

1. Run updated Server with R188607 and inspect theme-value logs and type-175 DB availability.
2. If type 175 is absent, derive its mission mapping from R188607 Client evidence, not a 2021 DB.
3. Inspect the missing root Lobby GUI action binding to close the Event entry route.


### 2026-12-21 — Corrected Research paths and confirmed 2025 Atelier Lobby catalogue entry

- Re-fetched Research branch `main` at commit `9be91d63932e102f3f6e887f44d81dd665279d94`. The exact path is lowercase `script/eventchannellistinfo.txt`, not `script/EventChannelListInfo.txt`; the prior 404 was a case-sensitive path mismatch, not a missing resource. File blob SHA: `dc0c791fc8dc394cb2e49cf7dbb3dd3521e8e3c6`.
- The file contains `2025Atelier,45,47`: Event Channel list order/index 45 and `EVENT_CHANNEL_TYPE` 47. This is direct Client resource evidence that 2025 Atelier is registered in the general Event Channel catalogue. It does not by itself define the click callback or any Server packet body.
- The user has uploaded `gui/lobby/lobby.gui` to Research. Readback SHA: `e953f3c82345410055149b2c73b13e2387805e8d`. Binary string extraction confirms two `EventChannelBtn` control names and a `NewImg2025_Atelier` image entry. The serialized GUI still does not expose a readable action/command binding from these strings; do not claim that the button emits `LobbyBtn` or opens a specific native route.
- The actual Atelier page resource is `gui3/2025_atelier/lobby/2025_atelier_lobby.gui` (blob SHA `5282d6ebec169a4de6b76452642d3c81837b2216`). Its binary control names include `MissionBtn`, `CollectionBtn`, `SeasonPassBtn`, `ExchangeBtn`, `AuctionBtn`, `ArtDrawingBtn`, and `LotteryBtn`. This confirms the 2025 Atelier page's local UI composition, not its network bootstrap contract.
- Confirmed path casing for 2025 resources in Research: `script/eventchannel/winter2025/atelier_leaflet.txt`, `atelier_seasonpassdata.data`, and `atelier_roominfo.txt`. The season-pass data itself contains several uppercase `EventChannel/Winter2025` and `2025_Atelier` resource references; keep the literal Client values when tracing its loader and do not silently rewrite resource strings.
- The 2025 Atelier list registration (type 47), the PPv2 active selector (ActiveIndex 3), and the Atelier page's local buttons are distinct layers. Do not conflate these with the legacy EventChannelRenewal seven-request capture handler (raw 726, 799, 1070, 1227, 1579, 1797, 1811); no evidence currently establishes those seven requests as the top-level Event Channel open/bootstrap for Atelier.
- Reaffirm the native route boundary: the generic `LobbyBtn` command route to `CTRNetPlayManager::openEventChannel` is conditional. The helper's `[object+0xD4] == 1` branch jumps away from the callback; the earlier claim that this condition could allow the route is withdrawn. More importantly, no evidence yet connects the visible `EventChannelBtn` or `NewImg2025_Atelier` controls to the literal `LobbyBtn` command.
- No Server source, opcode mapping, SQL/schema, or runtime configuration was changed in this investigation. No build or live Client test was run. The Event page remains unverified at runtime.

#### Next proof boundary
1. Resolve the serialized `EventChannelBtn` / `NewImg2025_Atelier` action binding or obtain a runtime command trace when the Event Channel entry is activated.
2. Tie the selected catalogue type 47 / order 45 to the Client's native open callback and identify the first request, if any, emitted by that exact path.
3. Trace the 2025 Atelier page's initialization and data loaders independently from the EventChannelRenewal legacy subsystem.
4. Only then add a profile-specific Server handler for a packet whose raw opcode, payload, ACK parser, and state effect are proven from R188607 Client evidence.


### 2026-12-21 — Native Lobby control dispatch: EventChannelBtn branch isolated

- Re-inspected the exact R188607 executable (SHA-256 remains `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`). Native code at VA `0x141242FC5` compares a runtime control/command string against the literal `EventChannelBtn` (string VA `0x141EFA650`, Client GUI resource occurrence). This is stronger than resource-string presence: the Client has a dedicated name-match branch for EventChannelBtn in its Lobby/UI command dispatch.
- On a match, that branch proceeds through the UI/state path around `0x141242FD9–0x141243099`: it invokes UI cleanup/transition helpers, checks the current state field at `[r14+0xF40]`, and calls `0x14164B5B0`. The branch does **not** directly call `CTRNetPlayManager::openEventChannel` at `0x14164CF00`.
- `0x14164B5B0` begins by reading a Client mode/type value, bounds-checking a 0x34–0x55 range, and dispatching through a jump table. Its exact semantic name and its relationship to the 2025 Atelier content are not yet established. Do not label it as the EventChannelRenewal opener or as a Server request without further tracing.
- The generic literal `LobbyBtn` route remains separate: helper `0x1410269C0` → callback `0x14102B520` → `CTRNetPlayManager::openEventChannel` `0x14164CF00`, subject to its own guards. No evidence yet connects the visible `EventChannelBtn` branch to that generic route.
- The executable contains two EventChannelBtn strings; the second occurrence is the one referenced by the name-match code above. The visible Lobby resource contains two controls with that name in its serialized resource. The mapping between the two GUI controls and this single native branch, including whether both use the same callback, is not yet proven.
- No production Server C#, opcode mapping, SQL/schema, or runtime configuration changed. No build or live Client test was performed. This finding narrows the Client-side route but does not yet explain the blank 2025 Atelier central panel.

#### Follow-up
1. Identify the caller and class/state semantics for the dispatcher containing `0x141242FC5`.
2. Reverse the `0x14164B5B0` jump-table cases relevant to EventChannel mode and identify whether it creates a Lobby subview, room selection, or network action.
3. Trace how Event Channel catalogue type 47 / index 45 is consumed, and connect it to the Atelier GUI loader and the first actual network operation.
4. Keep the `LobbyBtn` → `openEventChannel` route separate until an explicit call/data-flow edge proves otherwise.


### 2026-12-21 — Follow-through on EventChannelBtn callee: UI mode-label routine, not packet evidence

- Followed the EventChannelBtn branch call to `0x14164B5B0`. Its entry obtains a Client mode/type value, subtracts `0x34`, bounds-checks through `0x55`, and dispatches to local branches through a relative jump table at VA `0x14164C698`.
- The jump-table cases build localized string values and pass them to a UI text/control setter via the control object at `[rbx+0xA8]`. The inspected cases do not construct or send a network packet. This routine is therefore a Client-side UI label/update helper, not a Server protocol contract.
- The switch range is decimal 52–85; the Atelier catalogue's Event Channel Type is 47. Therefore this switch cannot be used as direct proof of the Atelier type-47 loader or its network bootstrap.
- Corrected interpretation: the EventChannelBtn name-match branch is real, but the call to `0x14164B5B0` is not the missing openEventChannel edge. The actual page transition and data-loader path remain to be identified.
- No Server source, opcode mapping, SQL/schema, or runtime config changed; no build/live test performed.


## EventChannelBtn dispatcher registration follow-through

- Re-disassembled the containing Client function from its entry at VA `0x141242760`. The function receives the Lobby/UI object in `rcx`, a secondary pointer in `rdx`, and a third argument in `r8`; the earlier EventChannelBtn string comparison is inside this same dispatcher body.
- A static 8-byte code pointer to `0x141242760` exists in the Client's read-only data at VA `0x141EFA8C0` (file offset `0x1EFA8C0`). The surrounding entries include other code pointers and common helper addresses. This establishes a static registration/reference to the dispatcher, but does not by itself identify the owning class, UI control binding, or the caller that activates the EventChannelBtn branch.
- The function's EventChannelBtn branch performs Lobby/UI state cleanup and transition calls, then invokes `0x14164B5B0` (already established as a UI mode-label helper). No packet construction or send call has been demonstrated in this branch.
- Do not infer that the two serialized `EventChannelBtn` controls in `gui/lobby/lobby.gui` both map to this branch, or that either maps to `LobbyBtn` / `CTRNetPlayManager::openEventChannel`. The serialized binding and subsequent Event Channel selection route remain unresolved.
- Next evidence target: identify the registration table's owner and the downstream catalogue selection path for `2025Atelier,45,47`; only then trace the Type 47 page loader and its first network operation. No production Server code, opcode map, SQL/schema, or runtime config changed; no build or live Client test performed.


## R188607 Client Event Channel protocol-symbol inventory

- A fresh ASCII-string inventory of the supplied R188607 Client binary confirms that the executable contains protocol symbol names for the non-Renewal Event Channel family, including `eServer_EVENT_CHANNEL_GET_USER_POINT_REQ/ACK`, `eServer_EVENT_CHANNEL_GET_TEAM_LUCKYBAG_REQ/ACK`, `eServer_EVENT_CHANNEL_USE_DAY_PERIOD_POINT_REQ/ACK`, `eServer_EVENT_CHANNEL_USE_EVENT_PERIOD_POINT_ACK`, and `eServer_EVENT_CHANNEL_SCHEDULE_REWARD_GET_USER_INFO_REQ/ACK` plus schedule-reward receive-reward request/ack symbols.
- These symbols are distinct from the separate `EventChannelRenewal` resource/protocol family. This reinforces that the seven legacy Renewal captures must not be treated as the complete or proven bootstrap contract for 2025 Atelier.
- The binary also embeds the Atelier-specific Winter2025 resource paths (CombinationShop, MyAtelierCollectionData, Collection_Main, TradingPostData, Leaflet, SeasonPassData, roominfo, mapDropList) and Atelier GUI paths. This confirms the Client ships Atelier resource and protocol vocabulary, but symbol presence alone does not prove which messages are sent when the top-level page opens, nor their payload layouts or opcode numbers.
- No direct code/data-flow edge from the EventChannelBtn dispatcher to these protocol symbols has been established. Do not add handlers or ACKs from this inventory alone. Next trace: locate call sites for the non-Renewal Event Channel request symbols and determine which Atelier GUI/data initialization path invokes them; verify payload and opcode against R188607 client evidence before implementation.
- No Server production source, opcode mapping, SQL/schema, or runtime config changed; no build/live test performed.


## Event Channel symbol-table field disambiguation (important correction)

- Located six non-Renewal Event Channel symbol strings in the Client's .rdata and their corresponding 16-byte metadata entries in the adjacent string registry. Each entry is an 8-byte pointer to the symbol string followed by a 32-bit integer and padding.
- The integer is the ASCII symbol-name length, not a network opcode: GET_USER_POINT_REQ has value 40 and its exact string length is 40; GET_TEAM_LUCKYBAG_REQ = 43; USE_DAY_PERIOD_POINT_REQ = 46; SCHEDULE_REWARD_GET_USER_INFO_REQ = 55; SCHEDULE_REWARD_RECEIVE_REWARD_REQ = 56; USE_EVENT_PERIOD_POINT_ACK = 48. Neighboring unrelated protocol entries follow the same exact length rule (e.g. eServer_DISCONNECT_USER_REQ = 27).
- Therefore these registry integers must not be reported or implemented as opcode values. The registry proves symbol registration/name metadata only. No packet ID, call site, or request payload has been recovered from this table.
- Next reverse-engineering step is to trace the generic protocol-name registry/dispatch mechanism and the relevant Event Channel request call sites, then resolve actual opcode and serialization from Client code. No production Server source/opcode map/SQL/config changed; no build/live test.


## Event Channel protocol-name table layout and limits

- Parsed the Client .rdata protocol-name registry as consecutive 16-byte records: 8-byte pointer to the ASCII symbol name, 32-bit exact string length, then 4 bytes padding. Records around file offsets 0x1D56D00–0x1D5CFF0 use this layout; each inspected entry resolves to a valid protocol symbol and its stored length matches the string length.
- Confirmed Event Channel entries are distributed among unrelated protocol entries, rather than grouped in a dedicated contiguous Event Channel block. Examples (file offset -> registry VA): GET_USER_POINT_REQ 0x1D5BAC0 -> 0x141D5C6C0; GET_TEAM_LUCKYBAG_REQ 0x1D59640 -> 0x141D5A240; USE_DAY_PERIOD_POINT_REQ 0x1D58C70 -> 0x141D59870; SCHEDULE_REWARD_GET_USER_INFO_REQ 0x1D57B80 -> 0x141D58780; SCHEDULE_REWARD_RECEIVE_REWARD_REQ 0x1D5AC40 -> 0x141D5B840; USE_EVENT_PERIOD_POINT_ACK 0x1D5C8D0 -> 0x141D5D4D0.
- A static scan of .text for direct RIP-relative references into these specific registry record addresses did not identify a direct consumer. This does not rule out base-plus-index, indirect, or generated lookup access. The record order must not be treated as a protocol ID/opcode, and the 32-bit field is only string length.
- The protocol-name registry alone therefore cannot resolve wire opcode or call site. Continue by locating the Client's actual protocol dispatch/serialization tables and cross-checking the corresponding handler/send call paths; keep Event Channel request names as symbol evidence only. No production Server source/opcode mapping/SQL/config changed; no build/live test.


## R188607 Event Channel opcode mapping recovered from profile-matched opcode CSV

- Recovered the previously uploaded Library artifact `trgame_unpacked_opcode(2).csv` and compared all three available opcode CSVs. The selected `(2)` file contains 2,457 rows and has SHA-256 `0e79f33d391291d48376bb6585e6e6ed52a30c317ec1ab5ccc363ba32cc0397b`. This row count matches the configured R188607 `wireNameTable` count (2,457) recorded earlier.
- The two other CSVs (`trgame_unpacked_opcode.csv` and `(1).csv`) are byte-identical 2,450-row tables (SHA-256 `bcc1fdfa3c40485a216cc2f54d398556bca64ffa90e3359b3df0b34a7e1198f0`) and contain different Event Channel opcode assignments. They are treated as a distinct/older mapping and are not used as the R188607 basis.
- The 2,457-row table maps these Event Channel symbols to opcodes:
  - 1811 GET_USER_POINT_REQ; 1277 GET_USER_POINT_ACK.
  - 1227 GET_TEAM_LUCKYBAG_REQ; 1237 GET_TEAM_LUCKYBAG_ACK.
  - 1070 USE_DAY_PERIOD_POINT_REQ; 450 USE_DAY_PERIOD_POINT_ACK.
  - 726 USE_EVENT_PERIOD_POINT_REQ; 2036 USE_EVENT_PERIOD_POINT_ACK.
  - 799 SCHEDULE_REWARD_GET_USER_INFO_REQ; 1007 SCHEDULE_REWARD_GET_USER_INFO_ACK.
  - 1579 SCHEDULE_REWARD_RECEIVE_REWARD_REQ; 927 SCHEDULE_REWARD_RECEIVE_REWARD_ACK.
  - 1797 GET_TEAM_LUCKYBAG_MATERIAL_REQ; 748 GET_TEAM_LUCKYBAG_MATERIAL_ACK.
- Important cross-check: the six request opcodes 726, 799, 1070, 1227, 1579, and 1811 match the raw opcode numbers previously observed as absent in the supplied Event-opening capture. This makes the 2,457-row mapping consistent with the R188607 runtime/profile evidence; it does **not** prove those requests are emitted during initial Atelier page opening.
- The 2,450-row table instead maps the same symbols to different values (e.g. GET_USER_POINT_REQ 322, GET_TEAM_LUCKYBAG_REQ 1106, USE_DAY_PERIOD_POINT_REQ 884, and SCHEDULE_REWARD_GET_USER_INFO_REQ 1404). Do not mix these values into R188607 handlers.
- The selected CSV's `Wire` column is empty for these entries. Opcode identity is now established by the profile-matched name table, but payload serialization, ACK body layouts, request timing, and database/state effects remain unresolved. Do not implement handlers or ACK payloads from the opcode list alone.
- The supplied R188607 executable was re-materialized and its SHA-256 verified as `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`, matching the previously recorded executable identity. No production C#, SQL/schema, or runtime configuration was changed; no build or live Client test was performed.

#### Next proof targets
1. Use the selected 2,457-row opcode map for all subsequent R188607 protocol cross-references; reject the 2,450-row mapping for implementation.
2. Locate native send/serialize call sites for the six request opcodes and recover payload fields/ordering from the Client code.
3. Locate ACK dispatch/deserialize call sites and recover exact ACK structures before adding Server handlers.
4. Determine whether any of these requests are part of the top-level Atelier bootstrap or only later feature interactions (points, lucky bag, period-point use, schedule rewards).
5. Continue tracing the separate page-open route for catalogue Type 47; do not equate these feature requests with the page bootstrap without a call/data-flow edge.


## Correction: native references to Event Channel numeric values are not yet packet send/serialize evidence

- Followed the previously noted native addresses in the verified R188607 EXE. The instruction at VA `0x141041FA2` loads immediate `0x2D6` (726) into EDX, then calls `0x1419D3A10`; this helper performs a hash-table lookup using the numeric key and returns a string value (or the supplied fallback). The caller then measures/copies the returned string into a local string object. This is a lookup/string-resolution path, not proof of packet construction or network transmission.
- At VA `0x141240F97`, `0x42E` (1070) is compared against the table's capacity/size field at `[rax+0x28]`, then used in hash-slot calculation. It is not loaded as a request opcode argument to a send routine. The surrounding code later passes a resolved string into another helper.
- At VA `0x14167C677`, `0x705` (1797) is likewise used in the same hash-table lookup/slot calculation pattern; the returned string is then passed indirectly to a virtual call. This establishes a lookup path only, not that the number is sent on the wire at this call site.
- At VA `0x1417281A6`, `0x4FD` (1277) is passed to the same `0x1419D3A10` helper, followed by measuring/copying the returned string. Again, this is numeric-key-to-string lookup behavior, not an identified packet sender.
- Helper `0x1419D3A10` implementation: it checks the supplied key against the table boundary, computes a masked slot from the table base and key, loads a slot pointer, checks slot occupancy, and returns the stored string (or fallback). The adjacent routine beginning `0x1419D3A50` is a separate routine and has not yet been fully semantically identified.
- Important correction to the immediately preceding investigation note: these native immediates must **not** be described as send/serialize call sites. They are evidence that numeric values are used as keys in a Client hash lookup which resolves strings. The profile-matched CSV still establishes the R188607 name-to-opcode mapping, but the native references above do not independently prove wire dispatch or payload format.
- No production Server code, opcode mapping, SQL/schema, or runtime config changed. No build or live Client test was performed.

#### Revised next proof targets
1. Identify the caller and data structure feeding the numeric-key-to-string helper, including whether it is a debug/protocol-name map or a distinct registry.
2. Find the actual network packet construction/send path by following known Client network manager send functions and their callers, not by treating hash lookup keys as send arguments.
3. Trace ACK opcode dispatch into the Client receive/deserialize path and recover exact payload layouts.
4. Preserve the R188607 2,457-row opcode CSV as the mapping source; keep all payload and page-bootstrap claims unproven until call/data-flow evidence is found.


## 10. Correction — dispatcher registration pointer address was misidentified

A fresh PE file-offset check of the exact R188607 executable disproves the prior statement that VA `0x141EFA8C0` contains a static code-pointer reference to dispatcher function `0x141242760`.

- `.rdata` starts at VA `0x141C66000`, file offset `0x1C65400`.
- VA `0x141EFA8C0` therefore corresponds to file offset `0x1EFA8C0`.
- The bytes at that location decode as the ASCII string `GoBuff` (followed by padding), not the 8-byte address of `0x141242760`.
- The earlier raw byte search reported file offset `0x1EFA8C0` as a hit for the numeric function address, but that was an offset/VA coordinate mix-up. It is not a pointer xref and cannot establish dispatcher registration ownership.

Withdraw the previous claim that a static registration reference at VA `0x141EFA8C0` was found. The dispatcher function at VA `0x141242760` and its `EventChannelBtn` name-match branch remain independently observed, but the registration owner/class and serialized control-action binding remain unknown. Continue by locating genuine code references using the corrected VA-to-file-offset conversion and inspecting candidate registration tables before asserting an owner.

No production Server source, opcode mapping, SQL/schema, or runtime configuration changed. No build or live Client test was performed.


## 2026-12-22 — Root Lobby GUI binary property re-audit for EventChannelBtn

### Exact artifact and method
- Research repository: `Vaelith7K/TalesRunner-R188607-Server-Research`; branch `main`, verified HEAD `9be91d63932e102f3f6e887f44d81dd665279d94`.
- Exact file: `gui/lobby/lobby.gui`; blob SHA `e953f3c82345410055149b2c73b13e2387805e8d`.
- Retrieved the binary through GitHub's base64 representation and inspected the decoded byte stream directly.
- `EventChannelBtn` occurs three times (byte offsets 2363, 51103, 61477). The first two occurrences are serialized `ImageButton` controls with visual-state properties `ImageDown`, `ImageNormal`, and `ImageOver`; the third is part of the `1024_EventChannelBtn02.png` image-resource reference.
- `NewImg2025_Atelier` occurs once (offset 97754), as an `Image` control using `1024_eventchannelbtn02.png`; it is not an action/command property.
- A full ASCII-token scan found no `OnClick`, `OnMouse`, `MouseClick`, `Click`, `Command`, `Action`, `Script`, `Callback`, `Function`, `Message`, or `Notify` property names in this serialized GUI file.

### Correct interpretation
- **Confirmed:** the visible EventChannelBtn entries are serialized ImageButton controls, and NewImg2025_Atelier is a visual Image child/resource reference.
- **Not proven:** which native Lobby callback is bound to either ImageButton, whether the control's event binding is stored in a separate resource/registry, or whether it emits the generic LobbyBtn command.
- Absence of readable action-property tokens in this file is not proof that the button is inert. Do not add a guessed click handler or connect it to GoToPark_169.
- The generic LobbyBtn → openEventChannel trace remains conditional and is not promoted to a confirmed EventChannelBtn edge.

### Engineering consequence
- No production handler, opcode mapping, database, or shared dispatch change is justified by this GUI artifact alone.
- G01-002 remains blocked at the visible Lobby control → native Event Channel entry edge. The next proof must come from the GUI format's event-binding registry/companion metadata, native control-registration code matching the exact control identity, or a runtime command trace captured when EventChannelBtn is clicked.
- Existing Type47 gate and downstream request traces remain independent; this finding does not change the 148/149 gate or the 2025 Atelier type-47 mapping.


## 2026-12-22 — R188607 Event Channel wire opcode crosswalk and resource-family separation

### Seven captured wire requests are named EVENT_CHANNEL, not EVENT_CHANNEL_RENEWAL
Re-read the exact active profile table `AgentServer/AgentServer.Structuring.Opcode/R188607OpcodeTable.cs` (blob `2c7f9b517a28e46d7102e0ef1e192976aa0afab6`) and matched the raw wire values against the existing capture handler. The exact table entries are:

| Request raw | Client opcode name | Logical | Paired ACK raw | ACK opcode name | ACK logical |
|---:|---|---:|---:|---|---:|
| 726 | `eServer_EVENT_CHANNEL_USE_EVENT_PERIOD_POINT_REQ` | 3000 | 2036 | `eServer_EVENT_CHANNEL_USE_EVENT_PERIOD_POINT_ACK` | 3013 |
| 799 | `eServer_EVENT_CHANNEL_SCHEDULE_REWARD_GET_USER_INFO_REQ` | 3001 | 1007 | `eServer_EVENT_CHANNEL_SCHEDULE_REWARD_GET_USER_INFO_ACK` | 3010 |
| 1070 | `eServer_EVENT_CHANNEL_USE_DAY_PERIOD_POINT_REQ` | 3002 | 450 | `eServer_EVENT_CHANNEL_USE_DAY_PERIOD_POINT_ACK` | 3007 |
| 1227 | `eServer_EVENT_CHANNEL_GET_TEAM_LUCKYBAG_REQ` | 3003 | 1237 | `eServer_EVENT_CHANNEL_GET_TEAM_LUCKYBAG_ACK` | 3011 |
| 1579 | `eServer_EVENT_CHANNEL_SCHEDULE_REWARD_RECEIVE_REWARD_REQ` | 3004 | 927 | `eServer_EVENT_CHANNEL_SCHEDULE_REWARD_RECEIVE_REWARD_ACK` | 3009 |
| 1797 | `eServer_EVENT_CHANNEL_GET_TEAM_LUCKYBAG_MATERIAL_REQ` | 3005 | 748 | `eServer_EVENT_CHANNEL_GET_TEAM_LUCKYBAG_MATERIAL_ACK` | 3008 |
| 1811 | `eServer_EVENT_CHANNEL_GET_USER_POINT_REQ` | 3006 | 1277 | `eServer_EVENT_CHANNEL_GET_USER_POINT_ACK` | 3012 |

**Correction:** the checked-in handler filename/class `EventChannelRenewalR188607Handle` is a local routing label. The profile opcode manifest classifies all seven operations as `eServer_EVENT_CHANNEL_*`; it does not name them `EVENT_CHANNEL_RENEWAL`. Do not use the handler's class name as evidence of the Client subsystem name.

### Important raw/logical collision is correctly intercepted before the shared logical switch
- Raw 1463 is `eServer_CHANNEL_INFO_REQ` → logical 1811.
- Raw 1811 is `eServer_EVENT_CHANNEL_GET_USER_POINT_REQ` → logical 3006.
- These are different wire requests. The profile-specific capture branch checks the original `wire` value before the shared logical switch, so raw 1811 is captured as the Event Channel user-point request and raw 1463 remains on `LobbyHandle.Handle_GetOfficialCompetitionOpenTime`.
- This is a real collision hazard if someone later routes by logical 1811 or moves the capture below the shared switch. Keep the pre-dispatch raw interception.

### Resource-family separation: 2025 Atelier versus EventChannelRenewal config
- The Research `script/eventchannelrenewal/eventchanneldata.data` (blob `004ac561da69279b16b1d4b0989e06493ca57cea`) and `main/eventchannelrenewallobby.data` (blob `4e65b7ea2bac75aee1c7282f1d67f18acf1cb149`) select index 3 and define only the older `2023_DimensionTryOut` entry as index 3. The matching `eventchannelrenewalui.data` (blob `edcf16351dee66a11a8b6f979d742a8abeb194ee`) likewise points index 3 at `gui2/2023_DimensionTryOut/Lobby/2023_DimensionTryOut_Main.gui`.
- Separately, the verified R188607 `script/eventchannel/winter2025/atelier_roominfo.txt` defines Atelier room kinds 392–400 and 402; `atelier_roomentryinfo.txt` defines the Join_2 entry condition; `script/eventchannelrenewal/roomgui/eventchannelgameroomui.data` entry key 8 points to `gui3/2025_Atelier/gameroom/gameroom_2025_Atelier.gui` with `TeamIndex1=148`. The root lobby's visual Atelier tile resolves to `NewImg2025_Atelier`; the destination event UI is under `gui3/2025_atelier/lobby/`.
- The `gui3/2025_atelier/lobby/2025_atelier_lobby.gui` blob `5282d6ebec169a4de6b76452642d3c81837b2216` contains distinct controls `ShopBtn`, `MissionBtn`, `CollectionBtn`, `PawnShopBtn`, `SeasonPassBtn`, `ExchangeBtn`, `AuctionAdmitBtn`, `AuctionResultBtn`, `LotteryBtn`, and `AuctionBtn`.
- **Interpretation boundary:** the legacy `eventchannelrenewal*.data` selection index 3 is not evidence that 2025 Atelier should load the 2023 DimensionTryOut GUI. The resource sets establish two different UI/config families. Do not change SelectIndex or copy the old renewal GUI paths to fix Atelier.

### Implementation consequence / next evidence
- Preserve the raw-wire pre-dispatch capture route for the seven EVENT_CHANNEL operations.
- The next implementation task is to source the request payload and ACK body contracts for these operations from the R188607 Client parser/disassembly or a real packet capture, then add profile-specific serializers and data sources. Do not send guessed ACKs.
- Separately, the root Lobby EventChannelBtn → native callback edge remains unresolved; the 2025 Atelier destination GUI control inventory does not prove the root click callback.
- No production handler, opcode table, SQL, or dispatch behavior changed in this audit.


## 2026-12-22 — Supplied Client executable and capture artifact cross-check

### Client executable
- Inspected the previously supplied Library artifact `trgame_unpacked(1).exe` directly (50,590,720 bytes; SHA-256 `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`).
- The executable contains all 14 exact opcode-name strings for the seven Event Channel request/ACK pairs in the preceding crosswalk. Examples: `eServer_EVENT_CHANNEL_GET_USER_POINT_REQ` at file offset `0x1d65c80`, ACK at `0x1d6b190`; `eServer_EVENT_CHANNEL_GET_TEAM_LUCKYBAG_MATERIAL_REQ` at `0x1d65ac0`, ACK at `0x1d707e8`. This independently cross-checks that the names are present in the supplied Client binary, not merely invented by the server manifest.
- The executable also contains:
  - `SubLobbyFrame/EventChannelBtn` and `EventChannelBtn` in the LobbyUI control-name string region (offsets `0x1ef97c0`, `0x1ef9a50`).
  - `CTRNetPlayManager::openEventChannel` at `0x1f55ae0`.
  - `CTREventChannelLoader::loadFile` at `0x1ecdd08`.
  - `gui3/2025_Atelier/Lobby/2025_Atelier_Lobby.gui` and the Winter2025 Atelier resource paths.
  - `CTREventChannelScenarioWinter2025` RTTI/class-name strings.
- These strings prove the relevant Client symbols/resources exist in this executable. They do **not**, by themselves, prove a direct call edge from EventChannelBtn to openEventChannel; no such edge is promoted without a valid disassembly/xref trace.

### Capture artifact suitability
- Inspected the supplied `trgame-loopback-20s.pcapng` (527 captured packets; 523 IPv4/TCP packets parsed).
- It contains 262 TCP segments with nonzero payload, but 237 carry exactly one byte and the remaining application payload total is only 443 bytes across the capture. The observed loopback flows use ports 49689/49690 and 49691/49692; no complete game-protocol frame or Event Channel request/ACK body can be established from this file.
- **Conclusion:** this capture is not suitable evidence for the seven Event Channel payload contracts or the EventChannelBtn click path. Do not use it to fabricate ACK layouts.

### Next technical action
- Use the Client binary's opcode strings as anchors to locate the actual packet serializer/parser call sites and their body reads/writes. Correlate those with the seven request/ACK definitions before implementing any serializer.
- Continue resolving the separate root Lobby EventChannelBtn → native callback edge from Client control-registration/callback evidence.


## 2026-12-22 — Client class-family boundary: do not attribute generic EVENT_CHANNEL packets to Atelier without runtime linkage

The executable string inventory exposes two distinct Client implementation families:
- Legacy renewal classes: `CTREventChannelRenewalManager`, `CTREventChannelRenewalUI`, `CTREventChannelRenewalAuction`, `CTREventChannelRenewalSeasonPassV2`, `CTREventChannelRenewalCollectionVer2ItemDlg`, and related RTTI/binder names.
- Winter2025 scenario class: `CCTREventChannelScenarioWinter2025`, plus its `_endText` lambda RTTI. Atelier resource paths and `gui3/2025_Atelier/Lobby/2025_Atelier_Lobby.gui` are also present.

The opcode-name strings for the seven captured `eServer_EVENT_CHANNEL_*` operations are present in the same executable, but this alone does not establish that any particular Atelier lobby control (MissionBtn, MyAtelierBtn, AuctionAdmitBtn, etc.) emits one of those requests. The current server handler captures raw opcodes globally for the R188607 profile after login; it has no UI-origin tag and cannot attribute a request to a specific control.

**Revised evidence boundary:** keep the seven-request raw/logical/ACK crosswalk as valid protocol identity evidence, but mark the association to 2025 Atelier page bootstrap or individual Atelier controls as unproven. The distinct renewal and Winter2025 class/resource families make that distinction important. The next capture must correlate an explicit UI action with the outbound raw opcode and body, or the Client parser/callback call chain must prove it. Do not use the opcode name or its presence in the binary as a substitute for this link.


## 2026-12-22 — R188607 opcode CSV provenance and complete table cross-check

### Resolve duplicate Library CSV names against the repository source
The uploaded Library contains several similarly named CSV artifacts that are **not interchangeable**:
- `trgame_unpacked_opcode.csv` and `trgame_unpacked_opcode(1).csv`: 2,450 rows; their Event Channel raw values differ from the active R188607 table.
- `trgame_unpacked_opcode(2).csv`: 2,457 rows; its Event Channel and Channel Info raw values match the active R188607 table.
- The authoritative tracked project artifact is `csv/trgame_unpacked_opcode.csv`, Git blob `2173d22a6af13dbc1022c03f434129183b844a8d`, 2,457 rows. Its Event Channel raw IDs match the current profile table exactly. The similarly named local Library base file is an older/different artifact; filename alone is insufficient provenance.

### Full active profile-table cross-check
- Active `R188607OpcodeTable.cs` blob before this documentation correction: `2c7f9b517a28e46d7102e0ef1e192976aa0afab6`.
- Parsed all 743 `Entry` rows and compared them against the tracked CSV by exact opcode name.
- **742 entries** have an exact name match and **zero raw-value mismatches**.
- The one non-exact name is the intentional alias `eServer_GAME_OPTION_GET_REQ (alias eServer_GetGameOption)`, raw 1652 → logical 653; this is already explicitly documented in the source comment and is not a CSV drift.
- Therefore the active raw-wire column is supported by the tracked 2,457-row R188607 CSV. The second column is the legacy AgentServer logical handler ID and must not be compared to the Client CSV opcode value as if it were another raw mapping.
- Event Channel/Channel Info rows revalidated: 15 request/ACK/Channel Info rows match the tracked CSV raw values exactly, including raw 1463 Channel Info Request and raw 1811 Get User Point Request. The logical column remains 1811 and 3006 respectively for the separate legacy dispatcher.

### Engineering action
- Corrected the source header comment in `R188607OpcodeTable.cs` to pin the exact tracked CSV blob, row count, 742 exact-name matches, one explicit alias, and the distinction between Client raw IDs and legacy logical handler IDs.
- No opcode values, routing, handler behavior, ACK serializer, or database code changed.


## 2026-12-22 — Correct the capture-route claim to match what the server can prove

Re-read the live `ClientConnection.cs` branch. The seven-opcode capture is entered only when the profile is R188607, the account exists and is logged in, and the original raw wire opcode matches the seven-value allowlist. It then calls `EventChannelRenewalR188607Handle.Handle(...)` and returns before the shared logical dispatcher. The handler logs the full decrypted frame and deliberately sends no ACK.

This proves that one of the seven raw requests reached the R188607 server connection and was consumed by this handler. It does **not** prove which GUI control or page caused it. There is no UI-origin field in the handler arguments or log. The previous inline comment saying this proves what “the Event UI actually emits” overstated the evidence and has been corrected.

### Runtime implication
If one of these requests is emitted during Event Page bootstrap, its no-ACK behavior is a plausible direct reason for a loading state to remain incomplete. That conditional is not upgraded to a confirmed root cause until a capture correlates the request with opening the page and the Client parser identifies the required ACK body. The route itself is confirmed; the request's UI origin and bootstrap ordering are not.

No dispatch condition, opcode, packet handling, or response behavior changed.


## 2026-12-23 — correction: visible EventChannelBtn click edge remains open

The root Lobby resource readback is Research `9be91d63932e102f3f6e887f44d81dd665279d94`, `gui/lobby/lobby.gui` blob `e953f3c82345410055149b2c73b13e2387805e8d` (97,865 bytes). Two `EventChannelBtn` records (offsets 2363, 51103) are ImageButtons; `NewImg2025_Atelier` (offset97754) is a visual Image. No serialized action/callback/command binding is exposed. Native CTRLobbyUI has a literal EventChannelBtn branch at `0x141242FC5`, but it only performs local state/mode-label work. The separate `LobbyBtn` → `openEventChannel` callback has no proven edge from either visible ImageButton. Therefore the click-to-selector edge is **not closed** even though the downstream `2025Atelier,45,47` → Type47 constructor/activation is proven.

Channel Info raw1463 → logical1811 remains separate from raw1811 EventChannel GetUserPoint → logical3006 / raw ACK1277. Server handler for raw1463 sends raw350 with body `[1,0,0,0]`, but the Client parser for raw350 has not been verified. This is a diagnostic/evidence correction only; no production handler or packet changed.

Positive runtime discriminator: correlate Client button action and `CTRUserInterface::loadGUI` diagnostics with same ConnectionId/Session Server PartyType resolution, PartyUserInfo writer/send and raw2170 command4 capture. A command4 capture establishes activation reached the request stage; its absence alone does not establish which gate failed.


## 2026-12-23 — Full Research tree recheck for the root EventChannelBtn resource boundary

Revalidated the exact Research repository tree at main revision 9be91d63932e102f3f6e887f44d81dd665279d94 (recursive tree response was not truncated; 5,560 entries). Under gui/lobby/ the only tracked file is gui/lobby/lobby.gui (blob e953f3c82345410055149b2c73b13e2387805e8d, 97,865 bytes). No second GUI, callback, script, or sidecar file exists in that directory at this revision. This narrows the checked-in root-GUI evidence set; it does not prove that the installed Client has no external/native binding source.

The same Research revision contains script/eventchannellistinfo.txt (blob dc0c791fc8dc394cb2e49cf7dbb3dd3521e8e3c6) with the exact row 2025Atelier,45,47. This independently preserves the distinction between catalogue order 45 and Event Channel type 47.

Decoded the complete lobby.gui blob again from its base64 GitHub contents response. The exact ASCII positions remain EventChannelBtn at byte offsets 2363 and 51103 as ImageButton records, with a third occurrence at 61477 in the image-resource name 1024_EventChannelBtn02.png. NewImg2025_Atelier at 97754 is an Image record using 1024_eventchannelbtn02.png. No serialized OnClick, Click, Command, Action, Callback, Script, Message, or Notify token exists anywhere in the decoded resource.

Engineering conclusion: this recheck does not close the visible-control → native callback edge and does not justify wiring the button to openEventChannel, LobbyBtn, or GoToPark_169. The next proof still requires the Client's native registration/callback path or a runtime click-correlated trace. Preserve the independent Type47 selector/factory evidence and the PartyType/loadGUI gates. No production code, opcode, packet, DB, or configuration was changed by this audit.


## 2026-12-23 — Native Lobby Event Channel root-dialog path expanded

This addendum supersedes the earlier statement that the EventChannelBtn native branch was only a Lobby-state cleanup/state-label path. Static Client disassembly now proves the branch also activates a dedicated child GUI:

1. `SubLobbyFrame/EventChannelBtn` is resolved through `0x1416D72A0` at `0x14123CCB4` and stored at `CTRLobbyUI+0xEC8`.
2. `CTRLobbyUI::onButtonClick` compares the exact name at `0x141242FC8`; the EventChannelBtn branch sends mode 2 to child manager `CTRLobbyUI+0x2C70` at `0x14124301A–0x141243026`.
3. The child manager constructor `0x14122E690` loads child `+0x10` using `0x141061BC0` from `gui\\lobby\\LobbyChannelDlgEvent.gui` (embedded Client path at `0x141ED5480`). Mode 2 calls the loaded root's virtual slot `+0x8` with true.

Thus **native handler branch → LobbyChannelDlgEvent GUI activation** is verified statically. The visible GUI resource's runtime registration to this handler, selector row materialization and row-click callback remain unresolved. This narrows the first gate substantially but does not yet prove the Event Channel type selection or Type47 manager handoff.

The Client reads `script/Content/LobbyChannelDlg_init.data` key `NpcMatchMode` during Lobby initialization and stores the result at the caller object's `+0x28`; Research main `9be91d63932e102f3f6e887f44d81dd665279d94` resource blob `c4468e7333557ed5f56ec0f571aa36c2a8710f5b` contains only `NpcMatchMode="0"`. No semantics are assigned. The separate catalogue resource `script/EventChannelListInfo.txt` is loaded into global parser object `0x142B40AD0`; its Research row `2025Atelier,45,47` is documented with provenance in `R188607_Lobby_Channel_Selector_Configurable_Parameters.md`.

Caller correction: the traced `CTRNetPlayManager::openEventChannel` caller chain leads through `CTRLogoIntroUI::onEndIntro`, not from a proven selector-row callback. Do not infer this method is called by selecting the 2025 Atelier row.

Detailed evidence: `R188607_EventChannelBtn_Native_NameDispatch_Trace.md`. No production implementation, packet, opcode map, SQL or configuration changed. No Release build, runtime DB test or live Client test was performed.


## 2026-12-23 — TypeID 47 factory and child-context callback cross-reference

The Lobby Event root path is now traced beyond child GUI activation:

- `CTRLobbyUI::onButtonClick` EventChannelBtn branch invokes `0x1410620D0` at `0x141243039` on child `CTRLobbyUI+0x2C80` with EDX=1.
- The loader processes 0x28-byte custom-control records, resolves their GUI control names, reads TypeID from the first DWORD and passes it to `0x141059330`.
- Factory map table `0x14105950C` maps TypeID47 to selector 3; the jump target `0x14105941E` constructs via `0x14105ACA0` and `0x14016BB50`. RTTI identifies the class as `CTRWinterChannel2025Dlg`, direct base `CTREventChannelDlg`.
- Type47 vtable +0x08 is `0x14016CCC0`; it calls common base callback `0x140D3F510`, which reads Client manager +0x9788 and accepts only strict 147 < PartyType < 150, then resolves the control ID against the GUI path at object +0x1C8.
- Type47 vtable +0x90 is `0x14016E8F0`; this method obtains the active `LobbyChannelDlgEvent` child custom context at `[CTRLobbyUI+0x2C80]+0x18` and calls `0x141059540` with TypeID47. The TypeID47 dispatcher branch `0x141059CD0` searches that context for ID47, resolves its associated object/control, sets Lobby state +0xF40 to 9 and stores the TypeID/object back into the context.
- A second callback route `0x140D483F0–0x140D48530` retrieves the same active child context and dispatches a runtime TypeID loaded from callback object +0x124. The source object/control is not yet named; do not assign it to the Atelier row.

**New evidence boundary:** EventChannelBtn → child GUI → descriptor processing → TypeID factory support → Type47 class and its own TypeID47 context-dispatch method is statically established as a connected native architecture. However, the actual `LobbyChannelDlgEvent.gui` descriptor file is absent from the Research tree; the presence of TypeID47 in its descriptor list is not yet confirmed. The visible control's runtime registration to `CTRLobbyUI::onButtonClick`, the selected-row click's invocation of Type47 vtable +0x90, and the final user-visible transition are also not yet proven. Catalogue row `2025Atelier,45,47` remains independent corroborating metadata, not a substitute for the missing descriptor.

Full addresses, descriptor record layout, TypeID values and exact source boundaries: `R188607_EventChannelBtn_Native_NameDispatch_Trace.md` §§11–12; configurable parameter record: `R188607_Lobby_Channel_Selector_Configurable_Parameters.md` §8. No Server implementation, opcode map, SQL or runtime config changed. No build, DB runtime or live Client validation was run.


## 2026-12-23 — TypeID47 transition route and Farm UI lookalike exclusion

The current Client disassembly extends the previous child-dialog/factory trace:

- After the `EventChannelBtn` branch shows `LobbyChannelDlgEvent.gui`, it invokes child custom descriptor loader `0x1410620D0` on `CTRLobbyUI+0x2C80` with EDX=1.
- The loader uses 0x28-byte descriptor records; it resolves each GUI control from descriptor data at +0x08, reads TypeID at record +0x00, calls factory `0x141059330`, and stores TypeID/control association in the child context map.
- Factory TypeID47 maps to `CTRWinterChannel2025Dlg` by the table at `0x14105950C` / jump table `0x1410594F8`; concrete constructor `0x14016BB50`, direct base `CTREventChannelDlg`, primary vtable `0x141CDA0D0`.
- Type47 vtable +0x90 method `0x14016E8F0` calls any optional child vtable +0xA0, then retrieves the active child context at `[CTRLobbyUI+0x2C80]+0x18` and dispatches TypeID47 to `0x141059540`.
- Dispatcher case `0x141059CD0` requires the UI manager, locates key 47 in the secondary context tree, performs control/object resolution, sets `CTRLobbyUI+0xF40=9`, and stores ID47 and the resolved object at child context +0x20/+0x28. The label/meaning of state9 and the UI-helper constants 0x55/0x147 remain unnamed.
- A separate generic event callback `0x140D483F0–0x140D486A4` also dispatches runtime DWORD `[callbackObject+0x124]` through the active child context. The source object's class and control identity are not yet named. It is a candidate route only, not a proven selector-row callback.

**Important negative cross-check:** Client strings `EventBtn1`–`EventBtn5` belong to `CTRFarmUIEventDlg`. Their handler `0x1410E2F30` resides in that class's vtable (slot +0x28); the preceding CompleteObjectLocator `0x14266A0F8` resolves RTTI TypeDescriptor `0x142962398 = .?AVCTRFarmUIEventDlg@@`. These names are therefore not Event Channel selector control IDs and must not be used to infer rows in `LobbyChannelDlgEvent.gui`.

The Research snapshot still lacks `gui/lobby/LobbyChannelDlgEvent.gui`; its actual descriptor records, control names and TypeID47 presence cannot be read from the checked-in tree. The visible ImageButton → `CTRLobbyUI::onButtonClick` registration edge and the exact selector event that invokes Type47 vtable +0x90 remain unproven. Keep the native architecture proof separate from live-click proof.

Detailed call addresses, factory table, source provenance and caveats: `reports/R188607/R188607_EventChannelBtn_Native_NameDispatch_Trace.md` §§11–13 and `reports/R188607/R188607_Lobby_Channel_Selector_Configurable_Parameters.md` §8. No Server source/opcode/SQL/runtime config changed. No Node tests, Actions, Release build, DB runtime or live Client test was performed.


## 2026-12-31 — Partial Event GUI support boundary

A separate Atelier map-selection finding is recorded in `G01_Atelier_PlayerCount_UI_Eligibility_Parameters_2026-12-31.md`: the map buttons appear disabled because the enabled PlayerCount list does not contain Atelier RoomKinds392–400/402. This is distinct from missing EventChannelRenewal ACK handlers.

The active `EventChannelRenewalR188607Handle` consumes raw requests726,799,1070,1227,1579,1797 and1811 without ACK while their payload contracts remain pending. Panels that issue these requests do not receive their expected ACK data. Which visible panels correspond to each request must be attributed from fresh Client/AgentServer logs; no individual screenshot widget is assigned to a raw opcode here.
