# R188607 New Season Pass — Client Data and Reward Protocol

- Recorded: 2026-12-22
- Target Client: R188607
- Client executable: `trgame_unpacked(1).exe`
- SHA-256: `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`
- Server repository: `Vaelith7K/Talesrunner-Thailand-Server-Emulator-2026-R187237`
- Server branch: `work/r187237-room-inner-opcode-compat`
- Research repository: `Vaelith7K/TalesRunner-R188607-Server-Research`
- Scope: New Season Pass (Atelier) GetBtn request raw 1000, Reward ACK raw 1743, Client reward resource configuration, and the R188607 Server raw dispatch boundary.
- Evidence: static Client disassembly, extracted Client resource inspection and checked-in Server source inspection. No DB runtime access or live Client test in this increment.

## 1. Season Pass UI resource and active feature identifiers

The 2025 Atelier Season Pass configuration is:

- Resource: `script/eventchannel/winter2025/atelier_seasonpassdata.data`
- Blob SHA: `db3930977a41add0f80788bf43e36a3d42616807`
- Main GUI: `gui3/2025_Atelier/Lobby/2025_Atelier_SeasonPass.gui`
- GUI blob SHA: `da8f4d01f9261d1643f6ca00df94fbb6e8f821ef`
- `NewSeasonPassKind=19`
- `NewSeasonPassGroup=1`
- `HARVEST_ITEM_TYPE=386`
- Configured RewardList: `132303,132490,132510,132634,132646,132652,127937`

The GUI has the Season Pass controls including `GetBtn`, `GetBtnDis`, level navigation, and `UpgradeBtn`. This is the 2025 Atelier Season Pass GUI resource, not the separate legacy EventChannelRenewal SeasonPass resource that selects a 2023-era category configuration.

### Ticket resource

Source: `script/eventchannelrenewal/seasonpass/essennewseasonpassticket.txt`  \
Blob SHA: `d40e9bf3160e636d8ff377fa999dd338167737ef`

Header:
```
fdKind,fdGroupNum,fdFreeTicketNum,fdPlusTicketNum,fdCompetitionEventType
```

Kind 19 / Group 1 row:
- Free ticket item: **132379**
- Plus ticket item: **132380**
- Competition Event Type: **34**

These are Client-side configuration values. They do not prove that the corresponding ticket items currently exist in a live Server database or that a user's pass is eligible for upgrade.

## 2. Fifty-level reward map — Kind 19 / Group 1

Source: `script/eventchannelrenewal/seasonpass/essennewseasonpassreward.txt`  \
Blob SHA: `3641735fff573ed07adf4023458e19273131f2c6`

Header:
```
fdSeasonPassKind,fdSeasonPassGroupNum,fdSeasonPassType,fdLevel,fdPoint,fdRewardGroupID
```

The Client resource contains exactly **100 rows** for Kind 19 / Group 1:

| Pass Type | Levels | Reward-map IDs |
|---|---:|---:|
| 1 (Client enum/type value) | 1–50 | 11962–12011 |
| 2 (Client enum/type value) | 1–50 | 12012–12061 |

The point thresholds are the same for both types:

```
200, 400, 600, 800, 1000, 1200, 1400, 1600, 1800, 2000,
2500, 3000, 3500, 4000, 4500, 5000, 5500, 6000, 6500, 7000,
9000, 11000, 13000, 15000, 17000, 19000, 21000, 23000, 25000, 27000,
30000, 33000, 36000, 39000, 42000, 45000, 48000, 51000, 54000, 57000,
61000, 65000, 69000, 73000, 77000, 81000, 85000, 90000, 95000, 100000
```

Examples from the Client reward map:
- Type 1, Level 1: 200 points → reward-map ID 11962.
- Type 1, Level 50: 100000 points → reward-map ID 12011.
- Type 2, Level 1: 200 points → reward-map ID 12012.
- Type 2, Level 50: 100000 points → reward-map ID 12061.

The raw `fdRewardGroupID` values 11962–12061 are **not** final item numbers. The next resource crosswalk is required before resolving their contents.

## 3. Reward-map ID → reward-detail crosswalk

Source: `script/quest/essenrewardgroupdetail.txt`  \
Blob SHA: `46b83e5597913658dde034ba14eee49dde379095`  \
Encoding: UTF-16LE with BOM.

Header:
```
fdNum,fdRewardGroupID,fdRewardType,fdRewardItem,fdRewardCount,fdGiveRate,fdRelationRewardType,fdLimitedRewardCount,fdCurrentGivedCount,fdCheckHaving,fdIsNotConsume
```

The Season Pass reward-map values 11962–12061 each match one row in this detail resource by its `fdNum` field. The matching detail row then gives a second `fdRewardGroupID` and reward fields. Keep these two IDs distinct:

1. `essennewseasonpassreward.fdRewardGroupID` = lookup value matching `essenrewardgroupdetail.fdNum`.
2. `essenrewardgroupdetail.fdRewardGroupID` = the reward-group identifier recorded in the resolved detail row.

### Aggregate results across all 100 map entries

| Cross-check | Result |
|---|---:|
| Season Pass reward-map entries | 100 |
| Matching reward-detail rows | 100 |
| Missing reward-detail rows | 0 |
| Distinct final `essenrewardgroupdetail.fdRewardGroupID` values | 71 |
| Detail rows with `fdRewardType=100` | 96 |
| Distinct item numbers among those rows | 70 |
| Item-number range | 27856–96432 |
| Item reward rows with count other than 1 | 0 |
| Detail rows with `fdRewardType=200` | 2 |
| Detail rows with `fdRewardType=500` | 2 |

The four non-100 reward-type rows have `fdRewardItem=0`, `fdRewardCount=1000`, and `fdGiveRate=100`. Their exact currency/point semantics are **not** inferred from the numeric type codes. Keep them as reward-type 200 and 500 until a Client consumer or authoritative Server rule gives the semantic names.

### Representative resolved rows

| Season Pass map ID (`fdNum`) | Resolved detail reward-group ID | Reward type | Item | Count | Give rate |
|---:|---:|---:|---:|---:|---:|
| 11962 | 3268 | 100 | 95954 | 1 | 100 |
| 11963 | 3269 | 100 | 95948 | 1 | 100 |
| 11964 | 3269 | 100 | 95817 | 1 | 100 |
| 11965 | 3269 | 100 | 95952 | 1 | 100 |
| 11967 | 3271 | 100 | 92710 | 1 | 10 |
| 11968 | 3271 | 100 | 93682 | 1 | 10 |
| 11969 | 3271 | 100 | 61048 | 1 | 30 |
| 11970 | 3271 | 100 | 61049 | 1 | 25 |
| 11971 | 3271 | 100 | 78661 | 1 | 25 |
| 11995 | 3285 | 200 | 0 | 1000 | 100 |
| 11996 | 3285 | 500 | 0 | 1000 | 100 |
| 11997 | 3285 | 100 | 96115 | 1 | 100 |
| 12010 | 3294 | 200 | 0 | 1000 | 100 |
| 12011 | 3294 | 500 | 0 | 1000 | 100 |

This resolves the Client resource chain for all 100 Kind-19/Group-1 level entries. It does **not** prove that the R188607 Server should immediately grant these rows, how it should choose among repeated reward-group entries, or what state must be persisted after a successful claim.

## 4. GetBtn request — raw outer opcode 1000

### UI action to Client serializer

- Season Pass UI child button: `GetBtn`.
- UI dispatcher function: `0x1401E7D50`.
- The dispatcher compares the child action name to `GetBtn` and reaches callsite `0x1401E810C`.
- Request builder: `0x14075A4A0`.
- Common Client network submit: `0x1406E8F90`.
- Builder initializes raw outer opcode **1000** (`0x03E8`).

### Exact request body

The decrypted frame consists of 2-byte outer opcode, a 7-byte body, then the 1-byte TCP sequence value.

| Body offset | Width | Field | Evidence |
|---:|---:|---|---|
| 0 | Int32 | `PassKind` | Caller passes object field `+0xA8C`; its property is loaded under Client key `PassKind` at `0x1401E8CC0–0x1401E8CD2`. |
| 4 | Byte | Constant `3` | Builder writes literal byte 3 at `0x14075A531`. |
| 5 | Byte | `GroupIndex` | Caller passes object field `+0xA44`; it is loaded under Client key `GroupIndex` at `0x1401E8C66–0x1401E8C86`. |
| 6 | Byte | Constant `0` | Builder writes literal byte 0 at `0x14075A587`. |

Thus:
- Body bytes after the outer opcode = **7**.
- Full decrypted packet length including opcode and trailing sequence byte = **10**.
- The Server's body-size calculation must exclude both the 2-byte opcode and trailing sequence byte.

The Client-side resource also declares `NewSeasonPassKind=19` and `NewSeasonPassGroup=1`. Although these values are closely related to the Season Pass feature, this static pass has not established a direct runtime crosswalk from those config fields to the generic UI properties `PassKind` and `GroupIndex`. The Server must log the actual received values; it must not hardcode 19/1 based on name similarity.

## 5. Reward response — raw outer opcode 1743

The main Client receive dispatcher routes raw outer **1743** to the New Season Pass reward parser at `0x1407BE020`. It is distinct from the Season Pass UserInfo ACK on raw outer 1330.

### Exact successful parser sequence

1. Read status as Int32.
2. If status is nonzero, invoke the failure callback at vtable slot `+0x33B8`.
3. If status is zero, read row count as Int32.
4. Read `rowCount` records, each exactly **20 bytes**.
5. After the row vector, invoke the shared metadata reader `0x1407C7F00` **once**. It reads:
   - Int32 at metadata offset 0;
   - Int32 at offset 4;
   - one byte at offset 8, normalized to a boolean;
   - one byte at offset 9, normalized to a boolean;
   - Int64 at offset 16;
   - Int64 at offset 24;
   - Int32 subrecord count;
   - `subrecordCount` repetitions of **3 bytes**.
6. The Client invokes the success callback through vtable slot `+0x33B0`, target `0x14163E680` (`OnRecvNewSeasonPassUserRewardAck`).

The helper's sequential wire reads total **30 bytes before its 3-byte subrecords**. The internal structure is 0x20 bytes and includes alignment/padding; do not serialize the in-memory padding as wire bytes.

The success callback computes the row count from the 20-byte vector (`(end-start)/20`). It then uses the **metadata record's** first Int32 as a key to find an existing local Season Pass state record and writes the metadata record's second Int32 into that existing record's value field. This key/value update does not read those two values from the first two fields of the 20-byte row entries. The 20-byte row vector is passed onward, together with the metadata block, through two separate manager callbacks (vtable slots `+0x468` and `+0x508`); the semantics of the 20-byte row fields remain unknown. The metadata's remaining linked/subrecord data is also processed by the callback. The manager/factory key `0x4E30` is a Client object identifier, not a wire opcode, PassKind or database key.

### Keep the two Season Pass ACK families separate

| Feature | Request | Response | Server state |
|---|---|---|---|
| Season Pass UserInfo | raw 1199 → logical 1805 | raw 1330 | Existing `Handle_NewSeasonPassUserInfo` and `NewSeasonPass_UserInfoAck` exist. |
| Season Pass reward GetBtn | raw 1000 | raw 1743 | No verified reward claim handler/serializer exists; this increment adds capture-only dispatch. |

The existing `NewSeasonPass_UserInfoAck` serializes the UserInfo response family and must not be reused as raw-1743 Reward ACK. Raw 1743 also collides with the Server's logical `eServer_STANDBY_PURCHASE_DICISION_GET_LIST_REQ` value: the shared Server TX mapping maps logical 1743 to raw **1653**. A future Season Pass Reward ACK must be sent as literal raw 1743 through the established raw-send transport seam, not normal mapped `SendAsync`, and must not alter the shared mapping used by the existing Standby Purchase feature.

## 6. R188607 Server change in this increment

Added:
- `AgentServer/AgentServer.Packet/SeasonPassR188607Handle.cs`
- R188607-only pre-switch raw-1000 interception in `AgentServer.Network.Connection/ClientConnection.cs`
- Explicit compile inclusion in `AgentServer.csproj`
- `tools/tests/r188607_season_pass_reward_capture_acceptance.js`
- Manual compatibility workflow step invoking the new static test.

The new capture handler records:
- `PassKind` Int32;
- fixed protocol byte 3;
- `GroupIndex` byte;
- trailing fixed byte 0;
- expected raw response 1743;
- decrypted frame/body lengths and trailing sequence byte.

The route is profile-guarded and executes before the generic logical opcode switch, so raw 1000 cannot fall through as the legacy logical `ARCHIVE_ARTIFACT_EXCHANGE_ACK`. No shared opcode table row was added or changed.

The handler deliberately:
- sends no ACK;
- performs no SQL read/write;
- grants no item or currency;
- does not assume PassKind=19 or GroupIndex=1.

## 7. Remaining implementation requirements

Before enabling the reward claim path, establish:

1. The runtime mapping from UI `PassKind` / `GroupIndex` to configured Kind 19 / Group 1.
2. The exact meaning of each 20-byte ACK row field, beyond the callback's first-key/second-state use.
3. The semantic names and source for the one metadata record and its 3-byte subrecords.
4. The authoritative R188607 DB source for per-user pass/claim state, plus a transaction that prevents duplicate or out-of-level claims.
5. Status/error values and the correct failure ACK behavior.
6. The inventory/currency effects and ordering for each reward type, including reward detail types 200 and 500.

The Client resource reward rows are now fully cross-referenced, but the presence of those data files does not prove the Server's authoritative database state or grant transaction. Do not use 2021 tables/procedures as the R188607 implementation contract.

## 8. Verification boundary

- **Confirmed:** Client GetBtn callback → raw-1000 serializer; PassKind and GroupIndex property sources; exact 7-byte body.
- **Confirmed:** raw-1743 parser status/count/20-byte row sequence and one separate metadata reader call.
- **Confirmed:** Kind19/Group1 100-entry level reward map; all 100 reward-map values resolve through the Client reward-detail resource.
- **Confirmed:** R188607 Server raw-1000 route is added before generic dispatch and is profile guarded.
- **Not proven:** live Server DB data, claim transaction, runtime PassKind/GroupIndex values, success/failure status enum or item/currency semantics.
- **Not performed:** local static acceptance execution, GitHub Actions run, Release build, DB runtime inspection, packet capture or live Client test.


## 9. UpgradeBtn — confirmed Shop bootstrap requests

The Season Pass button dispatcher `0x1401E7D50` has a separate `UpgradeBtn` branch. This is not the reward-claim `GetBtn` branch and does not send the raw-1000 / raw-1743 Reward protocol.

### Client call path

1. The dispatcher matches the exact child name `UpgradeBtn` at `0x1401E7FBF`.
2. It reads the selected offer's descriptor number from Season Pass controller field `+0xAF8`, resolves it through the Client ItemDesc tree (`0x140CC5800`), and constructs a one-or-more-item vector from the resolved descriptor.
3. It obtains the generic Shop service object through `0x140ED1530` and calls `0x140ED19C0` with that vector and `r8b=1`.
4. The generic Shop service emits these four zero-body Client requests when their local sent-state flags are not already set:

| Raw outer opcode | Exact R188607 Client symbol | Nested/body bytes after opcode | Purpose evidenced by symbol/call path |
|---:|---|---:|---|
| 1689 (`0x699`) | `eServer_SHOP_CATEGORY_REQ` | 0 | Request Shop category catalogue |
| 806 (`0x326`) | `eServer_SHOP_DISPLAY_LIST_REQ` | 0 | Request Shop display/catalogue data |
| 677 (`0x2A5`) | `eServer_SHOP_USER_BUY_COUNT_LIST_REQ` | 0 | Request user's Shop purchase-count list |
| 1389 (`0x56D`) | `eServer_SHOP_USER_WISH_LIST_REQ` | 0 | Request user's Shop wish list |

The serializers write only the two-byte outer opcode for each of these four packets before invoking the common network submission function. The 1-byte TCP sequence value is added by the Client framing layer; it is not an application argument.

### Existing R188607 Server routes

All four raw requests already have entries in `R188607OpcodeTable.cs` and existing dispatcher handling. No new raw mapping or generic opcode change was needed:

| Raw request | R188607 logical target | Existing Server route | Current behavior |
|---:|---:|---|---|
| 1689 | 1292 `SHOP_CATEGORY_REQ` | `ShopHandle.Handle_GetShopCategoryList` | Sends `GetShopCategoryList` |
| 806 | 1560 `SHOP_DISPLAY_LIST_REQ` | `ShopHandle.Handle_GetShopDisplayList` | Sends six existing catalogue/support ACKs: display items, sell list, display-date limits, buy-limit counts, benefits and sale prices |
| 677 | 75 `SHOP_USER_BUY_COUNT_LIST_REQ` | `ShopHandle.Handle_GetUserBuyList` | Reads the user's purchase-count data and sends `GetShopUserBuyList_ACK` |
| 1389 | 1767 `SHOP_USER_WISH_LIST_REQ` | `UnknownHandle.Handle_FFCF01` | Sends `UnknownPacket3`, whose serializer returns the wish-list ACK opcode with an Int64 zero; this is an empty/stub response, not evidence of a populated wishlist implementation |

The Shop category/display handlers use the existing Shop data infrastructure (`ShopHolder`, `ShopHandle`) and current server database-backed catalogue structures. This pass confirms the raw request-to-handler path in source; it does not inspect the user's live database rows or prove that every Shop catalogue response contains valid records at runtime.

### What this does and does not establish

- **CONFIRMED:** clicking the Season Pass `UpgradeBtn` enters the generic Shop service and triggers raw requests 1689, 806, 677 and 1389 as part of its Shop initialization path.
- **CONFIRMED:** all four requests are already mapped and dispatched by the R188607 Server profile; the first three have dedicated Shop handlers and the wishlist request has an empty placeholder ACK.
- **NOT PROVEN:** the exact Shop display number / ItemDesc mapping of the selected Plus-pass offer, the actual buy request generated after the catalogue/UI selection, whether `SHOP_BUY_PRODUCTS_TOGETHER_REQ` is the purchase action for this specific offer, and the user's current Server DB catalogue/price/currency rows.
- Do not treat the UpgradeBtn click itself as a purchase or grant. It triggers the Shop bootstrap and prepares the selected offer context. A subsequent user purchase action must be traced separately to its exact Client serializer and Server transaction path.
- Do not change existing Shop handlers or wishlist behavior based on this call path alone. The R188607 mapping and handlers are already present; the remaining task is to identify the item/display mapping and the actual purchase callback/contract.

No Shop production code or SQL was changed by this analysis. Static Client disassembly and Server source inspection only; no DB runtime, build, Actions execution or live Client test was performed.


## 10. Reward ACK callback data-flow correction

This section corrects the callback interpretation in §5 based on the complete disassembly of `OnRecvNewSeasonPassUserRewardAck` at `0x14163E680`.

- The callback receives the 20-byte row vector in `r8` and the parsed metadata object in `rdx`. It calculates the row count from the vector length divided by 20.
- The callback searches the local Season Pass state array using **metadata offset 0** as the key. On a match, it writes **metadata offset 4** into the existing local state record's value field.
- The 20-byte row vector is not proven to use its first two Int32s as that key/value pair. It is passed separately, alongside the metadata object, to downstream manager callbacks through vtable slots `+0x468` and `+0x508`.
- The metadata block also carries two boolean-normalized bytes, two Int64 values and a count-prefixed list of 3-byte subrecords; their semantic names remain unknown.

Therefore, the key/state lookup belongs to the first two Int32 fields of the metadata block, not to the first two fields of each 20-byte reward row. Keep the row vector fields opaque until their downstream manager callbacks and data-source crosswalks are decoded. This correction supersedes the previous ambiguous wording in §5; no Server response behavior was changed.

## 11. SeasonPassBtn → New Season Pass UserInfo bootstrap — raw 1199 / ACK 1330

A separate Client disassembly pass traced the **SeasonPassBtn** action through the V2 Season Pass dialog and into its actual network request. This closes the request side of the normal UserInfo bootstrap. It is distinct from the reward-claim GetBtn raw1000 / Reward ACK raw1743 protocol and from the UpgradeBtn Shop bootstrap in §9.

### Client button → controller → request sender

- Parent Type47 child-command dispatcher: `0x14016F630`.
- Exact `SeasonPassBtn` string comparison: `0x14016F8FD`.
- The branch obtains its dialog/controller interface from the Type47 object at `+0x78`, invokes the interface vtable slot `+0x8`, then continues local UI setup through the interface's `+0x30` thunk.
- The invoked `+0x8` implementation resolves to `0x1401E4A40`. This routine initializes the Season Pass V2 dialog/level view and reaches the network sender at callsite `0x1401E55CE`.
- The sender is `0x14075A410`. It writes the outer Client opcode `1199` (`0x04AF`) through `0x1406BB240`, then submits through the common Client network queue `0x1406E8F90`.

The sender writes **no application arguments** after the two-byte opcode. The trailing sequence value belongs to Client transport framing. Therefore the SeasonPassBtn UserInfo bootstrap is an empty-body raw1199 request, not raw1000 GetBtn and not a Shop request.

### Client response dispatch and parser

The main Client receive jump table routes raw outer **1330** to target `0x1406E5623`, which calls parser `0x1407BDEF0`. The parser reads a leading Int32 status/result value and then an Int32 row count; the inspected path continues into the row loop without a separate status-based branch in this function.

For each row, helper `0x1407C7F00` reads the following wire fields in order:

| Wire field | Width | Client handling |
|---|---:|---|
| Kind | Int32 | Copied into the Client row object |
| Group | Int32 | Copied into the Client row object |
| Free-track flag | Byte | Normalized to Boolean using `byte == 1` |
| Plus-track flag | Byte | Normalized to Boolean using `byte == 1` |
| StartMs | Int64 | Copied into the Client row object |
| EndMs | Int64 | Copied into the Client row object |
| subCount | Int32 | Number of following compact subrecords |
| subrecords | `subCount × 3 bytes` | Each record is parsed as three individual bytes into Client keyed state |

The wire row size is **30 bytes plus three bytes per subrecord**. The Client builds an internal row structure with a **0x30-byte (48-byte) memory stride**; that internal allocation/stride is not the wire row size and must not be serialized as 48 bytes.

The parser finishes by invoking the `CTRNetEventHandler` vtable slot `+0x33A8`, whose entry at the established vtable address point `0x141F51F08` resolves to `0x14163E470` (`OnRecvNewSeasonPassUserInfoAck`). That callback replaces the local Season Pass row state under Client manager offset `+0xA8`, notifies manager interfaces through vtable slots `+0x460` and `+0x500`, and looks up the internal factory key `0x4E30` before calling the returned object's `+0x40` method. The factory key is a Client object identifier, not a wire opcode, PassKind or database key.

### Existing R188607 Server path matches the outer request/ACK route

No new production handler or opcode mapping was necessary for this request:

| Direction | Client raw | R188607 logical | Existing Server path |
|---|---:|---:|---|
| UserInfo request | 1199 | 1805 | `ClientConnection` → `CompetitionEventHandle.Handle_NewSeasonPassUserInfo` |
| UserInfo ACK | 1330 | 1723 | `NewSeasonPass_UserInfoAck` through normal `Client.SendAsync` TX translation |

The existing handler ignores the empty request body, loads rows for the authenticated account with `LoadNewSeasonPassRows(userNum)`, and sends `NewSeasonPass_UserInfoAck`. The serializer writes:

1. logical ACK opcode 1723 (the R188607 TX mapping emits raw1330);
2. status Int32 = 0;
3. row count Int32;
4. per row: Kind Int32, Group Int32, FreeLvl byte, PlusLvl byte, StartMs Int64, EndMs Int64, subCount Int32 = 0.

This is a **30-byte wire row** with no subrecords, matching the Client parser's field order and widths for the zero-subCount case. `SendAsync` is important here: it applies the existing profile TX map from logical1723 to raw1330. Do not change the shared table or convert this UserInfo ACK to `SendAsyncRaw`. Raw1743 is the separate Reward ACK and has its own TX collision; its transport rule remains as documented in §5.

The prior C# XML summary incorrectly labelled this response “Wire 1323”. That comment has been corrected to R188607 raw1330 / logical1723. The new static acceptance test verifies the UserInfo request mapping, Server dispatch, row-field write order, zero subCount and normal mapped SendAsync. It is wired into the existing manual compatibility workflow; it has not yet been executed by GitHub Actions or locally.

### Remaining data-type and runtime checks

- The Client treats both per-row flag bytes as true **only when the wire byte equals 1**. The current Server query reads columns named `fdFreeSPRewardLvl` and `fdPlusSPRewardLvl` and serializes the resulting bytes directly as these two flags. The column names suggest level values, but no current R188607 schema/row export was available in this pass to prove whether the stored values are strictly 0/1. **Do not normalize or clamp these fields speculatively.** Inspect the live schema and representative rows before changing their source or wire values.
- The current Server serializer emits `subCount=0` for every UserInfo row. The Client parser can consume three-byte subrecords, but the meaning and authoritative source for these subrecords are not established from the current Server schema. Empty subrecord lists are structurally supported by the parser; whether the feature expects per-level state to be populated is still a runtime/data question.
- The current SQL also selects Point, UsePeriod and AccEnable, but this serializer does not put those three values into the UserInfo row body. Do not append them: they are not part of the traced Client row layout.
- The Client resource's Kind19/Group1 configuration does not, by itself, prove that the runtime UserInfo request's PassKind/Group values are 19/1. The empty-body UserInfo request asks for the server's current row catalogue; keep it separate from the raw1000 GetBtn request which carries its own PassKind and GroupIndex fields.

### Evidence and verification boundary

- **Confirmed by static Client disassembly:** SeasonPassBtn branch → V2 dialog method → raw1199 sender; raw1330 receive jump-table target → parser `0x1407BDEF0`; 30-byte base row plus 3-byte subrecords; callback `0x14163E470`.
- **Confirmed by Server source:** raw1199→logical1805 and raw1330↔logical1723 profile mappings; existing logical request handler; existing ACK serializer row-field order; normal `SendAsync` TX path.
- **Still unknown:** live DB types/values for the two flag bytes, business semantics/source for 3-byte subrecords, and whether the currently returned empty subCount is sufficient to populate all Season Pass view state.
- **Not performed:** live DB inspection, local Node test execution, GitHub Actions run, Release build, packet capture or live R188607 Client test.
