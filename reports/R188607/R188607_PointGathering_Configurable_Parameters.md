# R188607 Configurable Event Parameters — PointGathering and Atelier

- Recorded: 2026-12-22
- Server repository: Vaelith7K/Talesrunner-Thailand-Server-Emulator-2026-R187237
- Server branch: work/r187237-room-inner-opcode-compat
- Client research repository: Vaelith7K/TalesRunner-R188607-Server-Research (main)
- Scope: checked-in Client configuration for PointGathering and directly related 2025 Atelier feature panels.
- Evidence: static resource/source inspection only. This report does not prove live runtime selection, Server DB contents, or current activity eligibility.

## 1. Purpose and reporting rule

Configuration values are part of the feature contract. Dates, enable flags, PGNum/CollectionType identifiers, thresholds, reward-group IDs, probabilities, limits, item costs, auction timings, and request/search caps can change behavior even when packet code is unchanged.

This file is deliberately separate from the general G01 status report. It records exact values and source ownership. Do not change a value solely because it appears here; first prove the intended Client behavior, Server compatibility, and deployment decision.

## 2. PointGathering master resource

Source: script/content/pointgathering/essenpointgathering.txt  
Client blob SHA: f62921377038b36405ef7127f72ade33885e6770

Header:
~~~
fdNum,fdName,fdType,fdSourceItemNum,fdCount,fdBeginDateTime,fdEndDateTime,fdUsing,fdBoundsOver,fdRewardReceiveLimitCount,fdRewardCheckItemNum,fdLimitAccPoint
~~~

### Field inventory

| Field | Meaning suggested by name | Evidence limit |
|---|---|---|
| fdNum | PGNum / PointGathering identifier | Exact identifier; Server DB key crosswalk not proven. |
| fdName | Display name | Exact resource text. |
| fdType | Numeric feature type | Numeric value proven; enum meanings unresolved. |
| fdSourceItemNum | Source/required item identifier | Number proven; zero sentinel meaning unresolved. |
| fdCount | Count associated with the row | Number proven; behavior depends on type/caller. |
| fdBeginDateTime | Configured start datetime | Exact text proven; timezone/inclusivity unknown. |
| fdEndDateTime | Configured end datetime | Exact text proven; timezone/inclusivity unknown. |
| fdUsing | Enable/use flag | Boolean proven; possible additional Client gates not ruled out. |
| fdBoundsOver | Bounds-related flag | Boolean proven; exact rule unresolved. Do not infer from the English-like name. |
| fdRewardReceiveLimitCount | Reward receive limit count | Number proven; zero sentinel meaning unresolved. |
| fdRewardCheckItemNum | Reward-check item number | Number proven; zero sentinel meaning unresolved. |
| fdLimitAccPoint | Accumulated-point limit | Number proven; -1 sentinel meaning unresolved. |

### Relevant raw rows

| PGNum | Client name | Type | Source item | Count | Begin | End | Using | Bounds flag | Receive limit | Check item | Accumulation limit |
|---:|---|---:|---:|---:|---|---|---|---|---:|---:|---:|
| 82 | 2025 Tales Atelier Lottery Board 1 | 1 | 0 | 1 | 2025-11-01 00:00:00 | 2026-12-22 07:00:00 | true | true | 0 | 0 | -1 |
| 83 | 2025 Tales Atelier Lottery Board 2 | 1 | 0 | 1 | 2024-11-01 00:00:00 | 2024-12-30 06:00:00 | false | true | 0 | 0 | -1 |
| 84 | 2025 Tales Atelier Lottery Board 3 | 1 | 0 | 1 | 2024-12-01 00:00:00 | 2025-01-14 06:00:00 | false | true | 0 | 0 | -1 |
| 85 | New Year Fireworks Event | 1 | 0 | 1 | 2025-12-01 00:00:00 | 2026-02-11 06:00:00 | false | true | 0 | 0 | -1 |
| 86 | 2025 Tales Atelier Lottery Board 4 | 1 | 0 | 1 | 2024-12-01 00:00:00 | 2025-01-28 06:00:00 | false | true | 0 | 0 | -1 |
| 87 | Atelier Event Lottery Board | 1 | 0 | 1 | 2025-12-01 00:00:00 | 2026-02-11 06:00:00 | false | true | 0 | 0 | -1 |
| 88 | 2025 Tales Atelier Lottery Board 5 | 1 | 0 | 1 | 2025-12-01 00:00:00 | 2026-02-11 06:00:00 | false | true | 0 | 0 | -1 |
| 89 | Mythology Event — Apocrypha: Sorrow | 7 | 135232 | 1 | 2026-01-01 00:00:00 | 2199-03-11 00:00:00 | false | false | 0 | 0 | 100 |
| 90 | Mythology Event — Apocrypha (combined) | 1 | 0 | 1 | 2026-01-01 00:00:00 | 2199-03-11 00:00:00 | false | true | 0 | 0 | -1 |

Guardrails:
- PGNum 82 and PGNum 87 are different boards. Their IDs, dates, enable flags, and reward groups must not be mixed.
- PGNum 82 is marked fdUsing=true; PGNum 87 is marked fdUsing=false.
- The resource does not establish that PGNum 82 replaces PGNum 87.
- fdType is kept numeric until its Client enum/dispatcher is traced.
- fdBoundsOver=true, receive limit 0, reward-check item 0, and accumulation limit -1 are raw values. Their exact runtime behavior is not proven.

## 3. Date discrepancy — 11 February versus 12 February 2026

The raw PGNum 87 row stores:
~~~
2025-12-01 00:00:00,2026-02-11 06:00:00,false,true,0,0,-1
~~~

Therefore the checked-in PointGathering resource says the end datetime is **2026-02-11 06:00:00**. In day-month-year notation that is **11-02-2026 06:00**, not 12-02-2026.

The exact same end datetime appears on PGNum 85 and PGNum 88. PGNum 82 instead ends at 2026-12-22 07:00:00.

There is no timezone column or timezone annotation in this resource. Thus:
- Do not label the timestamps UTC, Korea time, Thailand time, or local machine time without separate Client-code/runtime proof.
- Do not add one day based on an assumed inclusive-date display rule.
- Do not explain a 12-02-2026 display as timezone conversion: that explanation has not been established.
- The resource does not establish whether fdEndDateTime is inclusive, exclusive, or a maintenance cutoff.
- If a live Client screen, another resource, or a Server log shows 12-02-2026, retain that second source and trace its parser, formatter, and timezone conversion before reconciling the difference.

**Finding:** this inspected master file proves 11 February 2026 at 06:00 for PGNum 87. It does not prove 12 February 2026. The origin of a separate 12-02-2026 display remains unresolved until its exact screen/file/log is identified.

## 4. Point thresholds and reward-group mappings

Source: script/content/pointgathering/essenpointgathering_stepreward.txt  
Client blob SHA: 983e19c83c04045d595c5dd2d9f76e038ca545b7  
Header: fdPGNum,fdPoint,fdRewardGroupID

| PGNum | Point thresholds | Reward-group IDs |
|---:|---|---|
| 82 | 10,20,30,40,50,60,70,80,90,100,110,120,130 | 11948–11960 in matching order |
| 83 | 10–130, step 10 | 12068–12080 in matching order |
| 84 | 10–130, step 10 | 12110–12122 in matching order |
| 86 | 10–130, step 10 | 12312–12324 in matching order |
| 87 | 50,100,150,200,250,300,350,400,450,500,600 | 12345–12355 in matching order |
| 88 | 10–130, step 10 | 12358–12370 in matching order |

These values are reward-group identifiers, not proven item numbers. Resolve the contents of groups 11948–11960 and 12345–12355 before constructing ACK reward pairs or granting inventory.

Additional nearby examples:
- PGNum 85 uses 30-point steps from 30 through 750, then 800; reward-group IDs 12140–12165.
- PGNum 89 has thresholds 25, 50, 70, and 100 mapped to groups 12392–12395.
- PGNum 90 has a 100-point row mapped to group 12396, followed by rows with group ID 0. Do not assume group zero is grantable.

## 5. Other PointGathering resource tables and absences

| Resource | Blob SHA | Header / purpose | PGNum 82/87 evidence |
|---|---|---|---|
| essenpointgathering_defaultreward.txt | 214c9ec7a0f82ef7c6ff4895a3d87d2392563d77 | fdNum,fdDefaultRewardGroupNum | No 82/87 row. Existing mappings include 7→4002, 14→4468, 15→4469, 16→4470, 52→8403. |
| essenpointgathering_levelup.txt | a914554396054d8519d16aa5b6a42a4f608491d0 | fdPGNum,fdLevel,fdPoint | No 82/87 row; rows exist for PGNum 1,2,6,17,23,54. |
| essenpointgathering_levelupreward.txt | dc4fd94168dc0420b577f3d756b8c79a294f542d | fdPGNum,fdLevel,fdItemNum,fdRatio | No 82/87 row in checked-in file. |
| essenpointgathering_levelupsource.txt | e42362f42b388665c052ab3de7fbf648e490660a | fdPGNum,fdLevel,fdItemNum,fdCount | No 82/87 row in checked-in file. |
| essenpointgathering_logic_pointadd.txt | 238872fb2f4efedd14c5a1f26d79dc575dfb6ce7 | Point ranges, default group, success/super-success probabilities and reward-point ranges | No 82/87 row; separate examples include PGNum 7 and 89. |
| essenpointgathering_specialstepreward.txt | 2f862d81dd5fbb474f49685c3b52042be96bfd63 | fdPGNum,fdPoint,fdRewardGroupID | Only PGNum 67 appears; no 82/87 row. |
| essenpointgathering_specialsteprewardcharge.txt | d93060843f1c5e383027238b85c19b4fef54e5b7 | fdPGNum,fdMaxCount,fdConsumeItemNum,fdBonusChargeCountProbability,fdDailyChargeCount,fdStartDatetime | Only PGNum 67: max 5, item 128082, bonus probability 0.05, daily count 2, start 2025-07-23 05:00:00. Not applicable to 82/87 based on this file. |
| essenpointgathering_specialsteprewardchargelogic.txt | 943603ff31dbc8d61fbd4f9b5293fbbf961436c9 | fdPGNum,fdAccChargeCount,fdConsumeCount | Only PGNum 67: accumulated counts 0→cost 1; 1–5→10; 6–10→30; 11–15→50; 16 and 9999→70. Do not apply to 82/87. |
| scriptpointgathering.txt | 450714dd34ecb97c914f919ecef4b00aef5e6322 | fdPGNum,fdDesc; Client explanatory text | Descriptions exist for PGNum 2 (underground exploration), 6 (reroll up to 10 times), 54 (add Songpyeon ingredient up to 5 times), and 64 (carrot points), not 82/87. |

The checked-in resources show step-reward mappings for Atelier PGNum 82/87 but no corresponding level-up, default-reward, point-add-probability, special-step, or charge entries for those IDs in the inspected files. This is an absence in these files, not proof that no other Client resource or code path exists. Do not invent missing reward or probability rows.

## 6. Related Atelier panel configuration — separate IDs/schedules

These are related Client panels, but they are not the PointGathering PGNum 87 schedule.

### My Atelier collection
Source: script/eventchannel/winter2025/atelier_myateliercollectiondata.data  
Blob SHA: 38c3aac03da4566b097f218723e800dfdb4e3031

- CollectionGroup = 23
- GetRewardIndividual = true
- HARVEST_ITEM_TYPE = 386
- Tab 1 CollectionType = 187
- Tab schedule = 2023-06-01 00:00:00 through 2027-09-13 06:00:00
- DefaultTab = 1; grade levels 1–6.

This confirms Client-side configuration for individual My Atelier reward collection. It does not prove the Server reward source, selected-row argument semantics, atomic claim transaction, or inner7 ACK fields.

### Atelier Collection Category
Source: script/eventchannel/winter2025/atelier_collection_category.data  
Blob SHA: b4175e65528d38bb091671dc4defe2776e642a3e

- CollectionGroup = 21
- Tab 1 CollectionType = 175
- Schedule = 2025-12-09 00:00:00 through 2027-06-11 05:00:00
- Guide text gives point weights: Rare 1, Unique 3, Legendary 5, Prestige 10.

This is not CollectionType 187. Keep its identifier and schedule separate from My Atelier individual reward claims and PGNum 87.

### Atelier TR Auction timing
Source: script/eventchannelrenewal/auction/eventchannelauction.data  
Blob SHA: 9b83d371e68576dd5a3ae503de37c10928998119

- SelectIndex = 2 selects the Atelier auction GUI set.
- Entry 2: JoinWaitTime = 5, BiddingTime = 10, BreakTime = 5.
- The resource stores raw integer values `5`, `10`, `5`; the unit is **unverified**. Field names indicate timing controls but do not prove seconds, ticks or another unit. No absolute start/end schedule or timezone is present in this file.
- Entry 1 is the older 2022 Dimension configuration and has BiddingTime = 30. Do not borrow it for Atelier.

### Atelier Exchange panel
Source: script/eventchannelrenewal/exchange/eventchannelexchange.data  
Blob SHA: 23624a2a54c49513ee4fd5f19d281c63b51fc72c

- SelectIndex = 2 selects Atelier entry 2.
- Entry 2: FeeItemNum = 0, RequestSize = 50, SearchSize = 100.
- Entry 1 is the older 2022 JS Company market; entry 3 is a separate 2026 anniversary GUI. Keep all configuration sets distinct.
- Separate file script/eventchannelrenewal/exchange/eventchannelexchangedata.data has RewardType = 414; its role in Atelier exchange settlement still needs Client/Server crosswalk proof.

## 7. Server comparison and safe change boundary

Server source: AgentServer/AgentServer.Packet/PointGatheringR188607Handle.cs  
The R188607 adapter captures raw outer opcode 2184 before generic dispatch. It currently recognizes nested command argument widths: command 0→4 bytes, 2→8, 5→8, 7→4, 9→8. It consumes the request without ACK or DB mutation. Its frame length calculation now excludes the 2-byte outer opcode and 1-byte trailing sequence byte.

Older Server path: CompetitionEventHandle.Handle_PointGatheringMyInfo reads one Int32 PGNum and queries UserPointGathering(fdUserNum,fdPGNum,fdPoint,fdAccPoint), then sends PointGathering_MyInfoAck. That is a separate legacy logical opcode contract. Do not route raw2184 to it unless the R188607 Client parser and byte layout are proven equivalent.

Safe boundary:
- Do not replace PGNum 87 with 82 just because 82 is enabled.
- Do not force-enable Client resource rows without explicit proof/decision.
- Do not grant reward-group IDs as if they were item IDs.
- Do not infer zero/-1 sentinel semantics or timezone.
- Trace raw2184 ACK dispatchers and commands 0/2/5/7/9 field-by-field, then map to an authoritative R188607 schema and idempotent transaction.
- Preserve profile isolation and the shared opcode map.

## 8. Required follow-up

1. Identify the exact Client runtime resource/version used by the Atelier Mission/Lottery button and prove which PGNum it reads.
2. Trace Client datetime parsing, comparison, timezone, and display formatting for fdBeginDateTime/fdEndDateTime.
3. Trace raw2184 ACK dispatcher/parser for commands 0/2/5/7/9.
4. Resolve reward groups 11948–11960 and 12345–12355 to actual contents.
5. Determine whether PGNum 87 is intentionally expired/disabled, a stale PPv2 selection, or a resource/version mismatch.
6. Inspect R188607 Server DB structures before creating progress/reward persistence. The 2021 DB remains comparison-only.
7. When more configurable parameters are found in any system, add them to that system's separate detailed parameter report and cross-link it from the owning status report.

## 9. Evidence status

| Claim | Status |
|---|---|
| PGNum 87 raw end is 2026-02-11 06:00:00 | Confirmed in checked-in Client resource |
| PGNum 87 fdUsing=false | Confirmed |
| PGNum 82 is different and fdUsing=true | Confirmed |
| PGNum 87 should display 12-02-2026 | Not proven; that value is absent from the inspected master row |
| Resource timezone | Unknown |
| fdBoundsOver semantics and zero/-1 sentinels | Unknown |
| Raw2184 response/persistence | Unresolved |
| CollectionType 187 schedule equals PGNum87 schedule | No; separate resource and identifier |
| Auction timing values are seconds | Strong field/context indication; timer implementation unverified |
| Live Client selection/date display | Not tested |


### Atelier TR Auction — BiddingPrice input constraint

Source: `gui3/2025_atelier/lobby/2025_atelier_auctionpopup.gui`  
Client blob SHA: `d9ca496c3f9a4bc808e9bb8894331e972749371f`

The Client GUI resource contains an `Edit` control named `BiddingPrice`. Its property stream includes:

| Control | Property | Raw value | Interpretation / evidence |
|---|---|---:|---|
| `BiddingPrice` | `MaxNumChars` | `20` (`Int32`, bytes `14 00 00 00`) | Maximum input length configured by the Client GUI resource: 20 characters. |
| `BiddingPrice` | `PasswordMode` | `0` | Raw disabled/false-like value; exact Client property semantics should follow GUI control implementation. |
| `BiddingPrice` | `TextOptionOffset` | bytes `00 00 80 3F` | IEEE-754 bit pattern for `1.0`; the property meaning/units are not established here. |

Client use cross-check: the Bidding popup callback at `0x140189D10` obtains the numeric value from the `BiddingPrice` edit-control path, performs a comparison against a dialog field at object offset `+0xE4`, stores the parsed value at `+0xEC`, and passes that value as the **second Int32** to the raw2170 nested command-12 request builder `0x140759C90` (callsite `0x14018A24E`). The first Int32 is read from dialog object offset `+0xE0`; its business meaning is not yet proven. The code's comparison makes the local bound check visible, but the authoritative source/meaning of the bound at `+0xE4` remains unresolved.

This is a Client-side input constraint, not proof of Server-side validation. The Server must validate the value independently once the authoritative auction price/cost rules are established. Do not assume the 20-character text limit is itself a numeric price maximum or a DB column width.

## 10. 2026-12-22 — My Atelier CollectionGroup 23 → CollectionType 187 crosswalk

### Client configuration values

Source: `script/eventchannel/winter2025/atelier_myateliercollectiondata.data`  
Client repository: `Vaelith7K/TalesRunner-R188607-Server-Research`, revision `9be91d63932e102f3f6e887f44d81dd665279d94`  
Blob SHA: `38c3aac03da4566b097f218723e800dfdb4e3031`

| Field | Exact value | Format / unit | Confirmed role and limits |
|---|---:|---|---|
| `CollectionGroup` | `23` | Int32-like JSON integer | Group key used by the My Atelier page and raw ItemCollection inner2 request. It is not the `fdType` value in the collection item list. |
| `GetRewardIndividual` | `true` | Boolean | Client enables individual reward GetBtn behavior; this is separate from the group read. |
| `TabData[0].Index` | `1` | Integer | First tab index. |
| `TabData[0].CollectionType` | `187` | Integer | Collection item type used by the My Atelier tab. |
| `TabData[0].Schedule_Start` | `2023-06-01 00:00:00` | `yyyy-MM-dd HH:mm:ss` | Exact configured start string. Timezone and boundary inclusivity are not stated by the resource. |
| `TabData[0].Schedule_End` | `2027-09-13 06:00:00` | `yyyy-MM-dd HH:mm:ss` | Exact configured end string. Timezone and boundary inclusivity are not stated by the resource. |
| `HARVEST_ITEM_TYPE` | `386` | Integer | Item type identifier supplied by the resource; detailed Server meaning is not inferred here. |
| `DefaultTab` | `1` | Integer | Default selected tab. |
| `Grade.Level` | `1`–`6` | Integer list | Six UI grade-image rectangle entries; visual mapping only, not a Server reward threshold. |

GUI paths: `Gui_MainDlg=gui3/2025_Atelier/Lobby/2025_Atelier_MyAtelier.gui`; `Gui_ItemPiece=gui3/2025_Atelier/Lobby/2025_Atelier_MyAtelier_ItemDlg.gui`; `Gui_RewardPiece=gui3/2025_Atelier/Lobby/2025_Atelier_MyAtelier_RewardDlg.gui`.

### Group-to-type catalogue and item rows

Source: `script/collectionrenewal/essenitem_collectionrenewal_group.txt`  
Blob SHA: `8bd49d1edf57bb9ee4a3c433e519447b9c6646df`

Header is `fdGroup,fdType,fdName`. The exact row is `23,187,\"คอลเลกชั่นภาพวาดแชนแนลฤดูหนาว 2025\"`; therefore `fdGroup=23` maps to `fdType=187`. The separate old row `5,23,\"อินเฟอร์โน\"` shows that `fdType=23` belongs to a different Inferno group and must not be substituted for Group23.

Source: `script/collectionrenewal/essenitem_collectionrenewal_itemlist.txt`  
Blob SHA: `ce31438e0375740a427c916f8d2d0c301b42fcad`

Header is `fdItemNum,fdItemRank,fdBonusPoint,fdID,fdUse,fdType`. In the checked-in snapshot there are 80 rows with `fdType=187`, all `fdUse=true`, for ArtDrawing item numbers `132926` through `133084` in steps of 2. There are only three `fdType=23` rows (`113395`, `113397`, `113399`), consistent with the separate Inferno entry rather than the 2025 ArtDrawing collection.

### Protocol and Server effect

Client path: My Atelier group read sends raw outer `2169`, inner `2`, group/theme `23`, flag `0` (then the frame sequence byte). The Server's old generic `CountOwnedCollectionTheme(userNum, theme)` passed `theme=23` straight into `essenitem_collectionrenewal_itemlist.fdType`, which queried the wrong legacy Inferno subset. The ACK was already the ItemCollection theme-value serializer `PackedItemCollectionValueAck` (logical 2177 / inner 5); its live Client consumption is still awaiting a Client test.

Implementation on Server branch `work/r187237-room-inner-opcode-compat`: `MyAtelierGroup23R188607Handle` now intercepts only the exact R188607 raw2169/inner2/group23/flag0 frame (12-byte decrypted frame), maps group 23 to `CollectionType=187`, counts owned `fdType=187` rows joined to `tblavataruser`, and queues the existing inner5 value ACK. It does not change the generic handler or other profiles. Raw2169/inner6 individual reward claims remain a distinct capture-only route and are not granted by this read handler.

### Safety and remaining verification

- Do not treat `CollectionGroup=23` as `fdType=23`; keep group IDs, collection types and PGNum values in separate namespaces.
- Do not apply this `23 → 187` mapping to other raw2169 inner commands, Group21/CollectionType175, PointGathering PGNum87, or another profile.
- No timezone is declared for the schedule strings; do not assume local, UTC or server timezone.
- No active DB row-count query or live Client comparison has been run. The 80-row/three-row counts are from the Research resource snapshot, not a claim about the deployed database.
- ACK inner5 wire shape is reused from the existing Server serializer; its live R188607 Client display behavior remains to be verified.

See [G01 Type47 feature/status report](R188607_Lobby_Event_Control_Separation_Type47.md) and [feature request matrix](R188607_Atelier_Type47_Feature_Request_Matrix.md) for the implementation route and remaining runtime boundary.

## 11. 2026-12-22 — TR Auction UI configuration is not a runtime state/time source

### Static Client configuration

Client repository `Vaelith7K/TalesRunner-R188607-Server-Research`, revision `9be91d63932e102f3f6e887f44d81dd665279d94`.

Source `script/eventchannelrenewal/auction/eventchannelauction.data`, blob SHA `9b83d371e68576dd5a3ae503de37c10928998119`:

| Field | Entry 1 — legacy Dimension | Entry 2 — Atelier |
|---|---|---|
| Selected by `SelectIndex` | Not selected when current value is `2` | `SelectIndex` is string `"2"`; this is the selected entry |
| `ReadyGuiName` | `gui2/2022_Dimension/Lobby/2022_Dimension_TeamBattle_AuctionPopup_Ready.gui` | `gui3/2025_Atelier/Lobby/2025_Atelier_AuctionPopup_Ready.gui` |
| `MainGuiName` | `gui2/2022_Dimension/Lobby/2022_Dimension_TeamBattle_AuctionPopup.gui` | `gui3/2025_Atelier/Lobby/2025_Atelier_AuctionPopup.gui` |
| `BiddingGuiName` | `gui2/2022_Dimension/Lobby/2022_Dimension_TeamBattle_AuctionPopup_BiddingPopup.gui` | `gui3/2025_Atelier/Lobby/2025_Atelier_AuctionPopup_BiddingPopup.gui` |
| `EndGuiName` | `gui2/2022_Dimension/Lobby/2022_Dimension_TeamBattle_AuctionPopup_EndPopup.gui` | `gui3/2025_Atelier/Lobby/2025_Atelier_AuctionPopup_EndPopup.gui` |
| `ExitGuiName` | `gui2/2022_Dimension/Lobby/2022_Dimension_TeamBattle_AuctionPopup_ExitPopup.gui` | `gui3/2025_Atelier/Lobby/2025_Atelier_AuctionPopup_ExitPopup.gui` |
| `GuideName` | `gui2/2022_Dimension/Lobby/2022_Dimension_GuidePopup.gui` | `gui3/2025_Atelier/Lobby/2022_Dimension_GuidePopup.gui` |
| `GuideFirstIndex` | `6` | `6` |
| `JoinWaitTime` | `5` | `5` |
| `BiddingTime` | `30` | `10` |
| `BreakTime` | `5` | `5` |

`JoinWaitTime`, `BiddingTime` and `BreakTime` are raw integer settings. Their unit is not encoded in this resource; do not label them seconds or convert them into timestamps without a Client code-path proof. Entry 1 and Entry 2 are separate configurations; the legacy `BiddingTime=30` must not be used for the selected Atelier entry.

Source `script/eventchannelrenewal/auction/eventchannelauctionresult.data`, blob SHA `2ffae9a24164b94f9e777c7d245575acc72a5b7d`: `SelectIndex="2"`; Entry 2 contains only `GuiName=gui3/2025_Atelier/Lobby/2025_Atelier_AuctionResultPopup.gui`, `PieceName=gui3/2025_Atelier/Lobby/2025_Atelier_AuctionResultPopup_ItemDlg.gui`, and `RewardPopup=gui3/2025_Atelier/Lobby/2025_Atelier_AuctionResultPopup_ReturnPopup.gui`. It provides result UI paths, not result rows, state or timing.

### Dynamic protocol data still missing

Client parser evidence in `R188607_EventChannelRenewal_Bootstrap_Trace.md` §29 establishes request command 4 → ACK command 5 with `status:Int32`, conditional `optionalValue:Int64` only for status 1 or 6, then `state:Int32` and `time:Int64`. The Client passes the trailing state/time pair to `CTREventAuctionManager` and reads it from the same synchronized clock domain used by `onRecvServerTime`. The state-to-UI mapping and Unix-millisecond time basis are now traced in §13; the authoritative Auction phase/deadline source, optional-value business meaning and status-result semantics remain unknown.

Request command 6 → ACK command 7 is `status:Int32`, then on success `count:Int32` and `count` 25-byte records (`type:Int32`, `take:Byte`, `bid/item/bidCost/minCost/maxCost:Int32`). No authoritative attendance rows or validation source is present in the two Auction GUI JSON files. Commands 8/10/12/14 map to status-only ACK shapes; business status values and transaction rules remain unresolved.

The Research file set found here contains the Atelier GUI selection/timing configuration and result GUI paths, but no active server state/time row, schedule epoch, current attendance records or settlement ledger. The current Server `TRAuctionR188607Handle` therefore remains capture-only. Do not synthesize ACK5 state/time from the three static timer integers, wall-clock time, or the legacy Dimension entry. Do not emit ACK7 empty rows unless the authoritative data contract is identified.

### Remaining evidence

- Locate the authoritative R188607 Auction schedule/state and the exact meaning/unit/epoch of the ACK5 `time` field and optional Int64.
- Establish status enum semantics and which state transitions cause the Client callbacks/UI transitions.
- Locate attendance records, type/take state, bid/item/cost source and settlement/transaction rules for ACK7 and the status-only commands.
- Keep raw2170 separate from raw2162→logical2170 Thank Offering. No Auction ACK or DB mutation is implemented by this report update.

## 12. 2026-12-23 — My Atelier Group23 scalar ACK and CollectionNum count semantics

### R188607 Client executable evidence

Client file: `trgame_unpacked(1).exe`  
SHA-256: `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`  
Parser dispatch: `0x1407BC500`; nested ItemCollection ACK command 5 branch: `0x1407BC551`.

The nested receive dispatcher reads the response command as Int32 and uses a jump table. The inner5 branch reads `status:Int32` then `value:Int32`. When status is zero it invokes event-handler vtable slot `+0x3308` with `value`; when status is nonzero it routes through the ItemCollection error callback slot `+0x32E8`. RTTI/vftable cross-check resolves slot `+0x3308` to Client function `0x14163CC80`, which forwards the value into `0x1401209F0`. The callback's final visual control binding is not assigned a semantic name in this report.

Server serializer `AgentServer/AgentServer.Packet.Send/PackedEmptyAck.cs` class `PackedItemCollectionValueAck` writes outer logical 2177, inner command 5, status `0`, then the supplied Int32 value. This is byte-field-order compatible with the Client inner5 parser. The R188607-only Group23 adapter reuses that serializer; it does not create a new ACK layout.

### Count the collection identifier, not inventory quantity

Server source `AgentServer/AgentServer.Packet/LobbyHandle.cs`, method `GetOwnedRenewalCollectionIds`, blob SHA `6037d9535b17ce9926dd28dea64c204884181fdf`, selects `DISTINCT i.fdID`. Its adjacent source comment identifies `essenitem_collectionrenewal_itemlist.fdID` as the `CollectionNum` emitted in `MapAddItemNotify`. For CollectionType187 the checked-in Client itemlist contains 80 rows, each with a unique `fdID` (80 unique values across the 80 rows). Multiple owned inventory copies of the same item descriptor must therefore not inflate the number of distinct CollectionNum entries.

The dedicated Group23 query now uses `COUNT(DISTINCT i.fdID)` with the existing ownership join (`tblavataruser.fdItemDescNum = itemlist.fdItemNum`), user filter, `fdType=187` and `fdUse=1`. This change is isolated to raw2169/inner2/group23 for R188607; the generic ItemCollection query and other groups/profiles are unchanged.

### Database failure behavior

Previously a query exception returned integer zero and the handler still sent status-zero ACK5, making a database outage indistinguishable from a genuinely empty collection. `TryCountOwnedCollectionType` now reports failure separately. On failure or an invalid user number the R188607 handler records a correlated `ackSent=false` diagnostic and returns without queuing ACK5. A successful query that legitimately returns zero still sends status zero and value zero.

### Evidence boundary

- Client parser field order and callback handoff: statically verified against the SHA-identified executable.
- Serializer field order: verified by current Server source inspection.
- CollectionNum identity and distinct-ID precedent: verified in Server `GetOwnedRenewalCollectionIds` source; 80 unique Group23 resource IDs verified in the Research itemlist.
- Deployed DB row cardinality, inventory duplicate distribution, live callback/UI display, Windows build and live R188607 test remain unverified.

## 13. 2026-12-23 — TR Auction ACK5 state and Server-clock domain crosswalk

### Source identity

Client binary: Library file `trgame_unpacked(1).exe`, 50,590,720 bytes, SHA-256 `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`. Client Research repository revision `9be91d63932e102f3f6e887f44d81dd665279d94`.

Server repository: `Vaelith7K/Talesrunner-Thailand-Server-Emulator-2026-R187237`, branch `work/r187237-room-inner-opcode-compat`, inspected revision `bf67736dd6d1dc92ded6981812809914d1a1bf72`.

| Evidence source | Blob SHA | Exact path / symbol |
|---|---|---|
| Client opcode manifest | `32dad2c7b2b50c2722244571ded5dd295989d280` | `tools/trgame_client_opcodes_R188607.tsv` |
| Server opcode mapping | `72baf3793eeb60ab2081f0cf73f8970483d88a76` | `AgentServer/AgentServer.Structuring.Opcode/R188607OpcodeTable.cs` |
| Server request dispatch | `df50608c456765f7062d2f3012540ba0dc3db6ae` | `AgentServer/AgentServer.Network.Connection/ClientConnection.cs` |
| Server request handler | `6037d9535b17ce9926dd28dea64c204884181fdf` | `AgentServer/AgentServer.Packet/LobbyHandle.cs`, `HandlePingTime` |
| Server active time serializer | `d6f06fab23016b09090e0176159295ec8f1d79fb` | `AgentServer/AgentServer.Packet.Send/PingTime.cs` |
| Separate legacy serializer | `71ec687f51cd3511e05506b64cf9b5770056f530` | `AgentServer/AgentServer.Packet.Send/eServer_GET_SERVER_TIME_ACK.cs` |

### GET_SERVER_TIME request → Server-time ACK

The R188607 manifest names raw request `762` as `eServer_GET_SERVER_TIME_REQ` and raw ACK `1926` as `eServer_GET_SERVER_TIME_ACK`. The profile table maps `762 → logical716` and `logical1287 → raw1926`; the Server logical enum assigns `716` and `1287` to those same request/ACK names.

Server receive path: `ClientConnection` case `Opcodes.eServer_GET_SERVER_TIME_REQ` calls `LobbyHandle.HandlePingTime`. That handler obtains `DateTimeOffset.UtcNow.ToUnixTimeMilliseconds()` and calls `Client.SendAsync(new PingTime(User.bLogin, time, last))`. `PingTime` serializes logical ACK opcode `eServer_GET_SERVER_TIME_ACK` followed by that Int64. Thus the active request handler's value is Unix epoch milliseconds in UTC, not the GUI Auction timer integers.

There is a separate class `eServer_GET_SERVER_TIME_ACK` whose constructor writes `Utility.CurrentTimeMilliseconds()`, but the inspected `HandlePingTime` path calls `PingTime` and passes `DateTimeOffset.UtcNow.ToUnixTimeMilliseconds()` instead. Do not conflate the separate serializer with the active request response path.

### Client receive callback and Clock synchronization

Client callback: `CTRNetEventHandler::onRecvServerTime(const __int64 &, bool)` at `0x1415CE570`; its function pointer is at vtable slot `+0x2F0` (entry `0x141F521F8`, address point `0x141F51F08`). The method formats the received Int64 as seconds plus a three-digit millisecond remainder and passes its address into Clock synchronization routine `0x140ECD890` using the Clock manager returned by `0x140ECD820` (object at `0x1428F02A0`).

The synchronization routine compares the incoming Server timestamp against the Client's local high-resolution timer converted to milliseconds plus its current offset. It checks whether the absolute difference exceeds `100` milliseconds; when it does, it refreshes the local counter/base and Server-time offset. The exact Boolean parameter's meaning is not assigned here.

**Confirmed clock contract:** this Client clock is disciplined by the Server `GET_SERVER_TIME_ACK` value, and the active Server path supplies Unix epoch milliseconds. The clock is not simply the Client machine's local wall-clock. Server/Client timezone display settings are not part of this integer timestamp contract.

### ACK5 fields consumed by the Auction manager

ACK5 parser `0x1407BCF7D` reads `status:Int32`; if status is `1` or `6`, it reads `optionalValue:Int64`; then it reads `state:Int32` and `time:Int64`. The callback `OnRecvGetAuctionInfo` at `0x14163D520` stores `optionalValue` at the `CTREventAuctionManager` object `+0x18` and copies the trailing `{state,time}` 16-byte pair to `+0x20/+0x28`.

The UI update consumer `0x14015F140` branches on the state field and uses the following Client-visible labels/behavior:

| State Int32 | Client behavior | Evidence / limit |
|---:|---|---|
| `1` | `AuctionStart` text | Exact resource string and branch in the state consumer. |
| `2` | Countdown formatted `%02d:%02d` | Subtracts synchronized Client time from manager `+0x28`, converts milliseconds to seconds, then formats minutes/seconds. This treats `time` as an absolute deadline, not raw `BiddingTime=10`. |
| `3` | `BattleState7` text | Exact branch falls through to this named label. |
| `4` | `AuctionResultWait` text | Exact resource string and branch. |
| `5` | `AuctionResultEnd` text | Exact resource string and branch. |
| Other | `BattleState7` fallback | Default branch; do not treat it as an additional valid state without Server evidence. |

The optional Int64 stored at manager `+0x18` is also consumed by timer-update function `0x140184190`: it subtracts the same synchronized Client clock and converts the remaining milliseconds to seconds before updating a timer control through `0x1401874C0`. This establishes that the optional field is another deadline-like value in the same clock domain. Its business label is **not** established by this Client path.

### Implementation consequence and unresolved data

- ACK5 `time` and, when present, `optionalValue` must be values in the synchronized Unix-millisecond clock domain established by `GET_SERVER_TIME_ACK`; do not send a duration such as `JoinWaitTime`, `BiddingTime`, or `BreakTime` as if it were an absolute deadline.
- The UI state mapping is now known, but the authoritative current Auction phase, phase-transition schedule, deadline derivation, optional-field business meaning, and status values remain unknown.
- The selected Atelier GUI resource still contains raw integer `JoinWaitTime=5`, `BiddingTime=10`, `BreakTime=5` with an unspecified unit. Those values do not identify the current runtime phase or supply the Unix-millisecond deadline.
- No matching authoritative R188607 Auction state/attendance/settlement row source was identified. ACK7 records, bid/cost validation and transaction boundaries remain unresolved.
- Therefore `TRAuctionR188607Handle` remains capture-only. Do not synthesize ACK5/ACK7 or promote raw2170/ACK mappings from the newly established clock format alone.

## 14. 2026-12-23 — Atelier Collection Category Group21 → CollectionType 175 crosswalk

### Client configuration and schedule

Source: `script/eventchannel/winter2025/atelier_collection_category.data`  
Client repository: `Vaelith7K/TalesRunner-R188607-Server-Research`, revision `9be91d63932e102f3f6e887f44d81dd665279d94`  
Blob SHA: `b4175e65528d38bb091671dc4defe2776e642a3e`

| Field | Exact value | Format / unit | Confirmed role and evidence limit |
|---|---:|---|---|
| `Gui_MainDlg` | `gui3/2025_Atelier/Lobby/2025_Atelier_Collection_Category.gui` | Resource path | Main Atelier Collection Category panel. |
| `Gui_ItemPiece` | `gui3/2025_Atelier/Lobby/2025_Atelier_Collection_Category_ItemDlg.gui` | Resource path | Item detail piece. |
| `Gui_RewardPiece` | `gui3/2025_Atelier/Lobby/2025_Atelier_Collection_Category_RewardDlg.gui` | Resource path | Reward detail piece. |
| `HARVEST_ITEM_TYPE` | `386` | Integer | Exact Client value; the Server business meaning is not inferred by this read handler. |
| `DefaultTab` | `1` | Integer | Default tab index. |
| `CollectionGroup` | `21` | Integer | Group key sent in ItemCollection inner2 refresh requests. It is not the item-list `fdType`. |
| `GuideBtnDesc` | `Rare : 1 / Unique : 3 / Legendary : 5 / Prestige : 10` | UI text | Exact guide text. Its matching point weights are cross-checked against the rank resource below; do not treat the string alone as a transaction rule. |
| `RewardPointFormat` | `{}P` | UI format string | Client display format; not a Server amount or database format. |
| `TabData[0].Index` | `1` | Integer | First tab. |
| `TabData[0].TabBtnName` | `TabBtn1` | Control name | Selected category tab control. |
| `TabData[0].DisableImg` | `TabBtn1DisImg` | Control name | Disabled-state image control. |
| `TabData[0].CollectionType` | `175` | Integer | Item-list type used by this category. Keep distinct from CollectionGroup 21. |
| `TabData[0].Schedule_Start` | `2025-12-09 00:00:00` | `yyyy-MM-dd HH:mm:ss` | Exact configured date-time string. Timezone and boundary inclusivity are not specified. |
| `TabData[0].Schedule_End` | `2027-06-11 05:00:00` | `yyyy-MM-dd HH:mm:ss` | Exact configured date-time string. Timezone and boundary inclusivity are not specified. |
| `TabData[0].DisMent` | empty string | String | Exact empty configured value; do not infer a fallback or unlimited meaning. |

### Group/type catalog and item mapping

Source: `script/collectionrenewal/essenitem_collectionrenewal_group.txt`  
Blob SHA: `8bd49d1edf57bb9ee4a3c433e519447b9c6646df`

Header: `fdGroup,fdType,fdName`. The exact row is `21,175,\"คอลเลกชั่นแชนแนลฤดูหนาว 2025 ทั้งหมด\"`; this establishes `fdGroup=21` → `fdType=175`. This Group21/Type175 pair is not the My Atelier Group23/Type187 pair documented in §10.

Source: `script/collectionrenewal/essenitem_collectionrenewal_itemlist.txt`  
Blob SHA: `ce31438e0375740a427c916f8d2d0c301b42fcad`

Header: `fdItemNum,fdItemRank,fdBonusPoint,fdID,fdUse,fdType`. The Client snapshot has 33 rows with `fdType=175`; all 33 have `fdUse=true`, `fdBonusPoint=0`, and 33 distinct `fdID` CollectionNum values. The exact rows are:

| fdItemNum | fdItemRank | fdBonusPoint | fdID (CollectionNum) | fdUse | fdType |
|---:|---:|---:|---:|---|---:|
| 128859 | 136 | 0 | 1000 | true | 175 |
| 132442 | 136 | 0 | 1002 | true | 175 |
| 132444 | 135 | 0 | 501 | true | 175 |
| 132446 | 134 | 0 | 13 | true | 175 |
| 132448 | 134 | 0 | 12 | true | 175 |
| 132450 | 134 | 0 | 11 | true | 175 |
| 132452 | 134 | 0 | 10 | true | 175 |
| 132454 | 134 | 0 | 9 | true | 175 |
| 132456 | 135 | 0 | 500 | true | 175 |
| 132489 | 136 | 0 | 1004 | true | 175 |
| 132491 | 136 | 0 | 1003 | true | 175 |
| 132493 | 137 | 0 | 5003 | true | 175 |
| 132495 | 137 | 0 | 5002 | true | 175 |
| 132497 | 137 | 0 | 5001 | true | 175 |
| 132499 | 137 | 0 | 5000 | true | 175 |
| 132534 | 136 | 0 | 1011 | true | 175 |
| 132536 | 136 | 0 | 1010 | true | 175 |
| 132538 | 136 | 0 | 1009 | true | 175 |
| 132540 | 136 | 0 | 1008 | true | 175 |
| 132542 | 136 | 0 | 1007 | true | 175 |
| 132544 | 136 | 0 | 1006 | true | 175 |
| 132546 | 136 | 0 | 1014 | true | 175 |
| 132548 | 136 | 0 | 1013 | true | 175 |
| 132550 | 136 | 0 | 1012 | true | 175 |
| 132609 | 134 | 0 | 8 | true | 175 |
| 132611 | 134 | 0 | 7 | true | 175 |
| 132613 | 134 | 0 | 6 | true | 175 |
| 132615 | 134 | 0 | 5 | true | 175 |
| 132617 | 134 | 0 | 4 | true | 175 |
| 132619 | 134 | 0 | 3 | true | 175 |
| 132621 | 134 | 0 | 2 | true | 175 |
| 132623 | 134 | 0 | 1 | true | 175 |
| 133210 | 136 | 0 | 1001 | true | 175 |

Comparison: this snapshot contains only three unrelated `fdType=21` rows (`fdItemNum=113353/113355/113357`, `fdID=70/71/72`). Passing CollectionGroup 21 directly into `fdType` therefore selects the wrong legacy subset.

### Rank/point cross-check

Source: `script/collectionrenewal/essenitem_collectionrenewal_itemrank.txt`  
Blob SHA: `5b464de66c18dbb1c3272a54ce260f269797d47b`

| fdItemRank | fdName (resource text) | fdPoint | rows in the Type175 itemlist |
|---:|---|---:|---:|
| 134 | `2025 겨울 전체 컬렉션(레어)` | 1 | 13 |
| 135 | `2025 겨울 전체 컬렉션(유니크)` | 3 | 2 |
| 136 | `2025 겨울 전체 컬렉션(레전)` | 5 | 14 |
| 137 | `2025 겨울 전체 컬렉션(프레)` | 10 | 4 |

The rank resource's `fdPoint` values match the displayed `GuideBtnDesc` weights (Rare 1, Unique 3, Legendary 5, Prestige 10). This is a Client resource cross-check, not proof of an independent Server reward formula. The Group21 read adapter returns a count of distinct CollectionNum IDs only; it does not calculate these point values.

### Client request, Server mapping and ACK behavior

Client executable `trgame_unpacked(1).exe` (SHA-256 `9b7526b6b2bc49864e47cada8111c84923b9246c8d8d8ff4382358b241713057a4`) call-chain notes preserved in `.ai/AI_CONTINUITY.md`: `OnRecvContentsMileageReceiveReward` and `onRecvMissionGiveRewardOK` both call ItemCollection builder `0x1407592B0` with theme/CollectionGroup `21` and flag `0`. This is a post-notification refresh path, separate from My Atelier's initial Group23 read and from inner6 individual reward claim.

Wire request: outer raw `2169` → logical ItemCollection `2177`; body `inner=2:Int32`, `CollectionGroup=21:Int32`, `flag=0:Byte`, plus the trailing sequence byte in the decrypted frame. The existing generic Server query used the group value directly as `fdType`; the new R188607-only adapter intercepts the exact 12-byte frame and maps CollectionGroup 21 to CollectionType 175.

The adapter queries `COUNT(DISTINCT i.fdID)` over `essenitem_collectionrenewal_itemlist` joined to `tblavataruser` on `u.fdItemDescNum=i.fdItemNum`, filtered by user, `i.fdType=175` and `i.fdUse=1`. It queues the existing `PackedItemCollectionValueAck` inner5/status0/value response, whose status/value field order matches the Client inner5 parser documented in §12. Invalid user number or database failure is not treated as an empty collection: the adapter logs `ackSent=false` and withholds the ACK.

The handler is separate from `MyAtelierGroup23R188607Handle` (Group23→Type187), the Group23 handler remains unchanged, and Generic `LobbyHandle`/other theme IDs/other profiles remain unchanged. No reward is granted and no point total is calculated by this refresh path.

### Safety and unresolved meanings

- Keep `CollectionGroup=21` and `CollectionType=175` as separate identifiers. Do not reuse Group23→187 or infer `fdType=21` from the raw request.
- Do not extend the mapping to other `inner` values, flags, groups, PGNum values or client profiles.
- The schedule strings use `yyyy-MM-dd HH:mm:ss`; timezone and inclusive/exclusive boundaries are not specified. `HARVEST_ITEM_TYPE=386` is recorded as a raw identifier only.
- The 33-row/33-ID counts are from the checked-in Research Client resource snapshot, not the deployed Server DB. Live DB cardinality, user inventory duplicate distribution, callback/UI consumption, Windows build and live R188607 Client behavior remain unverified.
- Individual Collection Category reward/claim flows are not implemented by this group read adapter; this handler only answers the identified Group21 refresh read.

See [G01 Type47 status](R188607_Lobby_Event_Control_Separation_Type47.md) and [feature matrix](R188607_Atelier_Type47_Feature_Request_Matrix.md) for the Server route and acceptance boundary.

## 15. OneDayMission Event Status — separate parameter report

The OneDayMission Client catalogue is intentionally documented in its own report rather than combined with PointGathering, Atelier Group21/23 or Auction settings. See [R188607_OneDayMission_Event_Status_Configurable_Parameters.md](R188607_OneDayMission_Event_Status_Configurable_Parameters.md) for the exact source path, Research revision/blob SHA, six raw fields, row counts/distributions, unresolved enum/sentinel meanings and cross-link to the ACK parser contract.


## 16. Type47 Parent and Mission PointGathering resource selection

This section records the resource-selection parameters that choose the two separate PointGathering contexts used by the 2025 Atelier Type47 UI. They are configuration selectors, not proof of an active Server-side board or of a raw2184 request-to-PGNum mapping.

### Source provenance

- Research repository: `Vaelith7K/TalesRunner-R188607-Server-Research`
- Research revision: `9be91d63932e102f3f6e887f44d81dd665279d94` (main, inspected during this update)
- Parent resource: `script/eventchannel/eventchannelppver2data.data`, blob SHA `554b99e1cdf11ab114a4cb92739d4beb857b9578`
- Mission resource: `script/eventchannel/dailymission/eventchanneldailymission.data`, blob SHA `a888ce1f0d510fb910494b4290567e756b5f76c9`
- Master PointGathering rows: `script/content/pointgathering/essenpointgathering.txt`, blob SHA `f62921377038b36405ef7127f72ade33885e6770`

### Selected entries and raw values

| Client owner | Field | Raw value | Stored type / unit | Confirmed use and limits |
|---|---|---:|---|---|
| Type47 parent | `ActiveIndex` | `"3"` | JSON string; selector key | Selects entry 3 in the PPVer2 resource. |
| Type47 parent | `GuiPrefix` | `gui3/2025_Atelier/Lobby/2025_Atelier_` | String path prefix | Selects the Atelier GUI/resource family. |
| Type47 parent | `HarvestType` | `386` | Int32-like numeric identifier; unitless | Raw resource selector. Do not treat it as PGNum or an item number. |
| Type47 parent | `PuzzleKind` | `37` | Int32-like numeric identifier; unitless | Parent PPVer2 configuration value. Exact Server meaning is not established. |
| Type47 parent | `PGNum` | `87` | Int32 identifier | Selects the parent PPVer2 PointGathering context. |
| Mission child page | `ActiveIndex` | `"6"` | JSON string; selector key | Selects entry 6 in the DailyMission resource. |
| Mission child page | `GuiPrefix` | `gui3/2025_Atelier/Lobby/2025_Atelier_` | String path prefix | Selects the Atelier Mission GUI/resource family. |
| Mission child page | `MissionType` | `67` | Int32-like numeric identifier; unitless | Mission page selector; Client loader copies it to the page object. |
| Mission child page | `HarvestType` | `386` | Int32-like numeric identifier; unitless | Same raw identifier as the Parent entry; does not make the two contexts identical. |
| Mission child page | `PuzzleKind` | `33` | Int32-like numeric identifier; unitless | Mission child configuration value; distinct from Parent value 37. |
| Mission child page | `PGNum` | `82` | Int32 identifier | Selects the Mission child PointGathering context. |

### Client call-chain evidence

- Parent Type47 constructor `0x14016C2ED` calls loader `0x1402289A0`; that loader reads `EventChannelPPVer2Data` and the selected `ActiveIndex=3` entry.
- Mission page constructor `0x14020FD30` calls loader `0x140213AD0` at `0x14020FE8B`; the loader reads `GuiPrefix`, `MissionType`, `HarvestType`, `PGNum` and `PuzzleKind`. The observed writes include page offsets `+0x1B0` (GUI prefix), `+0x1D0` (MissionType), `+0x1D4` (HarvestType), `+0x1A0` (PGNum) and `+0x188` (PuzzleKind).
- Mission page initialization sends raw outer 2184 / nested command 0 with Int32 argument 0. That wire argument is not evidence that the Server should select PGNum 0, 82 or 87.
- Parent Type47 activation sends raw2169 ItemCollection inner2/group23/flag0 and raw2170 TR Auction command4. Those are separate feature requests and do not encode either PGNum in their observed bodies.

### Cross-check against the PointGathering master resource

The same Research revision's `essenpointgathering.txt` stores different rows for these IDs:

| PGNum | `fdUsing` | `fdBeginDateTime` | `fdEndDateTime` | Other raw values retained in §2 |
|---:|---|---|---|---|
| 82 | `true` | `2025-11-01 00:00:00` | `2026-12-22 07:00:00` | `fdType=1`, `fdCount=1`, `fdBoundsOver=true`, receive-limit 0, check-item 0, accumulation-limit -1 |
| 87 | `false` | `2025-12-01 00:00:00` | `2026-02-11 06:00:00` | `fdType=1`, `fdCount=1`, `fdBoundsOver=true`, receive-limit 0, check-item 0, accumulation-limit -1 |

The date strings use the source's `yyyy-MM-dd HH:mm:ss` format. Neither resource defines a timezone or whether the end boundary is inclusive. These values are static Client configuration only: do not convert them to a Server-local schedule, assume that a past textual date proves the installed Client's runtime state, or force-enable either row.

### Meaning, impact and safety boundary

- **Confirmed:** Parent and Mission child select different PGNum/PuzzleKind values through different loaders. The same GUI prefix and HarvestType 386 do not collapse them into one board.
- **Confirmed:** PGNum82's master row has `fdUsing=true`; PGNum87's row has `fdUsing=false`. These are raw resource flags, not a live Server availability check.
- **Confirmed:** PGNum82 step thresholds map to reward groups 11948–11960; PGNum87 thresholds map to reward groups 12345–12355 as recorded in §4. These are reward-group IDs, not proven ItemNums or raw2184 nested keys.
- **UI effect:** the selected entry provides page GUI prefix and numeric feature selectors; the Client constructors/loaders own this resource choice.
- **Protocol effect:** raw2184 command0 is sent by the Mission child page with argument 0. No proven request field carries PGNum82 or PGNum87. Do not hardcode either in `PointGatheringR188607Handle`.
- **Database effect:** no verified mapping from these resource selectors to an R188607 per-user table, progress-row schema or claim transaction has been established. The existing legacy `UserPointGathering` two-counter read is not the raw2184 command1 record contract.
- **Gameplay effect:** thresholds/reward groups define static UI/catalogue configuration; they do not prove user progress, completion, claim eligibility or an award transaction.
- **Unresolved:** Server-side resolution of raw2184 arg0=0 to a board; semantic identity of command1 row fields and nested keys; authoritative R188607 progress/claim persistence; Client date parser/timezone/boundary rules; whether the repository's Research snapshot is exactly the resource bundle installed for the live Client.

See [Type47 PointGathering resource lineage](R188607_Type47_Mission_vs_PPVer2_PointGathering_Config_Lineage.md) for the binary callsites and selection chain, and [G01 Type47 status](R188607_Lobby_Event_Control_Separation_Type47.md) for current Server behavior and the acceptance boundary.


## 17. 2026-12-27 — Native confirmation that PPVer2 PGNum selects fdPGNum rows

This increment closes the Client-side selection semantics for the Parent PPVer2 PGNum87 entry. It does not close the raw2184 request-to-board mapping or the Server reward transaction.

### Native selection path

- Owner: CTREventChannel_PPVer2MainDlg (RTTI TypeDescriptor string VA 0x142928C30).
- Constructor callsite 0x14016C2ED invokes loader 0x1402289A0, which reads script/EventChannel/EventChannelPPVer2Data.data and selects ActiveIndex string "3".
- Selected record stores PGNum 87 at object +0xE0 (store at 0x140228C32).
- Initialization method 0x140227E60 reads script/Content/pointgathering/EssenPointGathering_StepReward.txt. It parses the first column, converts it to an integer, compares it to object +0xE0 at 0x1402284AA, and branches to matching-row processing at 0x1402284FD only on equality.
- The Research StepReward header names the first column fdPGNum. This proves PGNum87 is a row filter/selector, not a count and not an argument inferred from raw2184 command0.

### Exact PGNum87 rows

Source: script/content/pointgathering/essenpointgathering_stepreward.txt, Research main revision b3d8e191e06aadc5932c1b74cd3066180571bceb, blob SHA 983e19c83c04045d595c5dd2d9f76e038ca545b7, 17,396 bytes.

| fdPGNum | fdPoint | fdRewardGroupID |
|---:|---:|---:|
| 87 | 50 | 12345 |
| 87 | 100 | 12346 |
| 87 | 150 | 12347 |
| 87 | 200 | 12348 |
| 87 | 250 | 12349 |
| 87 | 300 | 12350 |
| 87 | 350 | 12351 |
| 87 | 400 | 12352 |
| 87 | 450 | 12353 |
| 87 | 500 | 12354 |
| 87 | 600 | 12355 |

There are 11 selected thresholds. fdRewardGroupID is a reward-group identifier; this table alone does not resolve item rows, user progress, claim state, or the Server award transaction. Keep the PPVer2 parent PGNum87 distinct from Mission child PGNum82. The raw2184 command0 argument observed as zero does not encode either PGNum.

See R188607_EventChannelPPVer2_Configurable_Parameters.md for the full field offsets, ActiveIndex/GuiPrefix parser chain, LotteryBtn resource path and unresolved HarvestType/PuzzleKind meanings.
