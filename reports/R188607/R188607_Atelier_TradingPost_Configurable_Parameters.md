# R188607 2025 Atelier Trading Post — Configurable Parameters and Client Count Sources

- Client Profile: **R188607**
- Target Client executable SHA-256: `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`
- Server repository/branch: `Vaelith7K/Talesrunner-Thailand-Server-Emulator-2026-R187237` / `work/r187237-room-inner-opcode-compat`
- Research repository/revision: `Vaelith7K/TalesRunner-R188607-Server-Research` / `9be91d63932e102f3f6e887f44d81dd665279d94`
- Primary resource: `script/eventchannel/winter2025/atelier_tradingpostdata.data`
- Resource blob SHA: `97ddbc43cd8d4e17364da50ae22e2b26a53d8f38`
- Related root GUI: `gui3/2025_atelier/lobby/2025_atelier_lobby.gui`, blob `5282d6ebec169a4de6b76452642d3c81837b2216`
- Related Trading Post GUI: `gui3/2025_atelier/lobby/2025_atelier_tradingpost.gui`, blob `7e58e632b5cc14783a77c48459552890fa797ebd`

Cross-references: [Atelier Type47 Feature Request Matrix](R188607_Atelier_Type47_Feature_Request_Matrix.md), [Lobby Event / Type47 control separation](R188607_Lobby_Event_Control_Separation_Type47.md), [Type47 gate parameters](R188607_Type47_Gate_Configurable_Parameters.md), [PointGathering configurable parameters](R188607_PointGathering_Configurable_Parameters.md).

## 1. Scope and evidence level

This report documents the Client-side Trading Post TabInfo values and the Client functions that turn those values into root-UI count text. These values belong to the R188607 2025 Atelier resource and must not be combined with older EventChannelRenewal / 2023 DimensionTryOut data.

Evidence levels:
- **Static Client resource:** exact JSON field names and raw values read from the Research blob above.
- **Static Client disassembly:** constructor/parser callsites, object fields, helper branches and GUI lookup/update behavior in the SHA-256-identified executable.
- **Not established:** live Client values, deployed Server DB ownership, live runtime inventory counts, business meaning of Type 101/102/103, and whether the checked-in Research resources exactly match every installed Client file.

This is a Client-owned display configuration. It is not a Server schedule, claim rule, fee contract, or authorization to grant/spend items.

## 2. Exact source data

The source file contains the following values (formatting normalized only; raw field names and values retained):

```json
{
  "GuiPath": "gui3/2025_Atelier/lobby/2025_Atelier_TradingPost",
  "HarvestType": 386,
  "HarvestFailType": 386,
  "EventPointImg": "guiEx\\itemimage\\etc\\ContributionPoint.png",
  "EventPointTooltip": "<color=ffcc00>[테일즈 아틀리에 이벤트]</color><br>테일즈 아틀리에 이벤트 기여포인트<BR><BR>[획득방법]<BR><color=33ccfe>테일즈 아틀리에 채널 맵 플레이 시<br>획득할 수 있습니다.</color>",
  "NpcMsgBalloon": "2025Summer_TradingPost",
  "TabInfo": [
    {"Name": "아틀리에 코인", "Type": 101, "ConsumeItem": 132291, "ConsumeCondition": 100},
    {"Name": "기여포인트", "Type": 102, "ConsumeItem": 0, "ConsumeCondition": 1700},
    {"Name": "아트워크 주화", "Type": 103, "ConsumeItem": 132307, "ConsumeCondition": 100}
  ]
}
```

The Korean labels translate approximately as Atelier Coin, Contribution Point and Artwork Coin. These translations describe display names only; they do not assign protocol or database semantics to the Type values.

## 3. Field inventory and provenance

| Source field | Exact value(s) | Unit / format | Proven meaning and confidence | Still unknown / safe handling |
|---|---|---|---|---|
| `GuiPath` | `gui3/2025_Atelier/lobby/2025_Atelier_TradingPost` | Client resource path string; no `.gui` suffix in this field | **Confirmed:** Type47 constructor loads this JSON and creates the Trading Post GUI family from this prefix | Do not rewrite the path or assume case/path-resolution failure from the Research snapshot alone |
| `HarvestType` | `386` | Int32 identifier | **Confirmed:** raw Client config value stored in the Trading Post resource | Business meaning beyond the identifier and Server mapping is not established |
| `HarvestFailType` | `386` | Int32 identifier | **Confirmed:** raw Client config value; equals HarvestType in this resource | Whether success/failure handlers use these fields differently is not established |
| `EventPointImg` | `guiEx\\itemimage\\etc\\ContributionPoint.png` | Relative resource path | **Confirmed:** image path declared for the contribution-point presentation | No Server-side image or item mapping follows from this field |
| `EventPointTooltip` | Exact markup in §2 | Localized rich-text string with embedded tags and line breaks | **Confirmed:** tooltip text says Atelier contribution points can be obtained by playing maps in the Tales Atelier Channel | No per-map award amount, probability, cap, schedule or persistence rule is encoded here |
| `NpcMsgBalloon` | `2025Summer_TradingPost` | String key | **Confirmed:** Client lookup key for an NPC message balloon | Resolved localized text and exact timing are not established here |
| `TabInfo[].Name` | Three Korean labels in §2 | String | **Confirmed:** three display names, preserved in source order | Labels are not database keys or opcode names |
| `TabInfo[].Type` | `101`, `102`, `103` | Int32 identifier per row | **Confirmed:** distinct Type values are stored in parsed records; the count routine inspected here does not read this field | **Unknown:** semantics, range, enum mapping and whether another callback consumes it. Do not map to protocol/DB IDs by numeric resemblance |
| `TabInfo[].ConsumeItem` | `132291`, `0`, `132307` | Int32 item/key candidate per row | For rows whose ConsumeCondition is 100, the value reaches the Client inventory-count lookup as the item key. **Strongly supported** by field offsets and the native helper call | Row 2 value `0` is not an unlimited/sentinel value: the 1700 branch replaces the argument with constant key 2 |
| `TabInfo[].ConsumeCondition` | `100`, `1700`, `100` | Int32 branch selector in the inspected native count helper | **Confirmed for this call path:** 100 selects Client inventory lookup; 1700 selects a Client manager keyed-value lookup. These are dispatch values, not proven numeric costs or thresholds | Do not implement as Server fees, item amounts, probabilities or caps |
| TabInfo row count/order | Three rows; Type values 101 / 102 / 103 | Array order | **Confirmed:** Client loops each record and formats one root count-control name per row | Actual display text is conditional on finding the generated control in the loaded root GUI |

No start/end date, schedule, timezone, probability, reward amount, transaction fee, claim limit or per-user persistence field appears in this source file. Do not import schedule values from `atelier_myateliercollectiondata.data`, `atelier_seasonpassdata.data`, or separate PointGathering resources into this Trading Post parameter set.

## 4. Native load and parsed record layout

Client constructor:
- `CTRWinterChannel2025Dlg` constructor: `0x14016BB50`.
- It passes `script/EventChannel/Winter2025/Atelier_TradingPostData.data` to JSON/data parser `0x14022A580).
- Returned parser/config object is stored at dialog object `this+0x268` (store observed at `0x14016C180`).
- The Research repository stores the matching file under lower-case path `script/eventchannel/winter2025/atelier_tradingpostdata.data`; source revision and blob are recorded above. Path casing differs between the native string and Git path. This alone is not evidence of a failed load on Windows.

The Client count initializer `0x1401708B0` is invoked from Type47 activation method `0x14016CCC0` at callsite `0x14016CDBD`. It reads the TabInfo vector from the parsed object:
- vector begin/end are held at parsed object offsets `+0x1D0` / `+0x1D8`;
- each TabInfo record is traversed with a `0x38-byte` stride;
- the loop reads record DWORDs at `+0x2C` and `+0x30`, then passes them into the Client count helper through a temporary argument record.

The native caller places record `+0x30` into the helper's first argument and record `+0x2C` into its second argument. Matching the JSON property order with the native parsed record is **strongly supported** as:
- record `+0x30` → `ConsumeCondition`;
- record `+0x2C` → `ConsumeItem`.

The helper behavior below independently cross-checks this assignment: 100 must be the first argument to reach the inventory-count branch, with 132291 or 132307 as its second/item argument; 1700 must be the first argument to reach the Manager lookup branch. Do not reverse these arguments.

## 5. Client count helper behavior

Count helper: `0x140CBF310`.

### 5.1 ConsumeCondition 100 — Client inventory item count

When first argument is `100`, the helper:
1. obtains the Client inventory manager through `0x140031CD0`;
2. calls inventory lookup path `0x140CC5800` with the second argument (for rows 1 and 3, values 132291 and 132307);
3. calls `0x1401535B0` to read the resulting quantity/count.

**Confirmed behavior:** rows 1 and 3 use Client-side inventory-owned-item count for item IDs 132291 and 132307. This is a presentation count read from Client inventory state. It is not a Server purchase validation, fee debit, item grant or claim transaction.

### 5.2 ConsumeCondition 1700 — Client manager key 2 lookup

When first argument is `1700`, the helper overwrites its local item/key argument with constant `2`, obtains the Client NetClientManager, accesses its field `+0x96F0`, and performs a keyed lookup through `0x14015FB90`. It reads an Int32 from the returned value.

**Confirmed behavior:** row 2 uses Client manager `+0x96F0` with lookup key `2`; JSON `ConsumeItem=0` does not remain the lookup key in this branch.

**Unknown:** the business label, unit, authoritative Server source, update lifecycle and semantic meaning of manager key 2. It may be displayed as the Contribution Point row due to its Name and tooltip, but the exact backing property semantics are not established by this callsite alone. Do not synthesize this value from an unrelated UserPoint, ItemCollection theme, Auction state or PointGathering value.

### 5.3 Unknown branch values

The inspected helper has explicit paths for 100 and 1700. No other branch behavior is assigned by this report. Do not invent fallback behavior for new ConsumeCondition values.

## 6. GUI count-control update and timing

The same initializer `0x1401708B0` formats one lookup name per TabInfo row:
- row index is incremented before formatting;
- generated control names are `Count1`, `Count2`, `Count3`;
- it searches the loaded Type47 root GUI object at `this+0x30`;
- if a matching control exists, it writes the computed count/value to that control;
- if the control lookup returns null, the loop skips that display update rather than failing the whole initializer.

The Client calls this initializer before the Type47 activation request builders:
1. Type47 PartyType and loaded-root state gates pass;
2. local Trading Post count initializer `0x1401708B0`;
3. raw2169 ItemCollection inner2 / Group23 request;
4. raw2170 TR Auction nested command4 request;
5. local Mission counter initializer `0x140170690` is called later in the same activation method.

This proves these display values are locally assembled from Client config and Client state. It does not prove the root GUI visibly renders every generated count, nor that any Server ACK is required to execute this local initializer. The Client does not block this local control setup waiting for the corresponding network responses.

### 6.1 Resource cross-check and unresolved control mismatch

At the same Research revision:
- root GUI `gui3/2025_atelier/lobby/2025_atelier_lobby.gui` (blob `5282d6ebec169a4de6b76452642d3c81837b2216`) has `MissonCount`, `ItemCount1), and `ItemCount2`; no printable `Count1`, `Count2), or `Count3` names were found in the decoded root resource;
- referenced Sylinder GUI `gui3/2024_nightmare/lobby/2024_nightmare_lobby_sylinderdlg.gui` (blob `78d0867e7c3b1492b8a81325bb0159a7675cb177`) has `Point` and `SeasonPassBtn`, but no Count1–Count3 names;
- Trading Post GUI `gui3/2025_atelier/lobby/2025_atelier_tradingpost.gui` (blob `7e58e632b5cc14783a77c48459552890fa797ebd`) has `ItemCount`, `Tab1`, `Tab2), and `Tab3`, but no Count1–Count3 names.

This is a concrete **resource/code name mismatch in the checked Research snapshot**. Because the native code skips an absent control, it is not by itself proof that Type47 root creation or page opening fails. Possible explanations such as a partial resource snapshot, runtime-generated child tree, or different installed asset are not proven. The installed Client resource resolution must be checked before modifying GUI paths or inventing controls.

## 7. Mission counter is a different local data path

The later initializer `0x140170690` is not the Trading Post TabInfo counter:
- it checks the loaded root and Mission controller at Type47 object `+0x258`;
- reads Mission records through `0x140211B70` / `0x140212710`;
- counts rows whose Client record field `+0x30` equals `2` or `5`;
- updates the root GUI control named exactly `MissonCount` (the spelling in the Client resource is also `MissonCount`).

The status values 2 and 5 are confirmed as the two counted categories in this method; their business labels and whether the total means completed/available/claimed are **unknown**. This local counter does not identify a Server ACK field and does not prove the Server must send a Mission count response.

## 8. Relationship to Type47 requests and existing Server handlers

| Path | Data being served | Current Server behavior | Relationship to this report |
|---|---|---|---|
| Type47 local Trading Post TabInfo | Two Client inventory counts and one Client manager key-2 value | No request is sent by this helper; no Trading Post count response is defined here | Local Client presentation, not a new Server handler contract |
| raw2169 / ItemCollection inner2 / Group23 / flag0 | My Atelier collection-group read; resource maps Group23 → CollectionType187 | Existing R188607-specific adapter returns inner5/status0/value after successful DB count | Separate feature path; it does not supply TabInfo values 132291/132307 or manager key2 |
| raw2170 / TR Auction nested command4 | Auction phase/state/deadline bootstrap | R188607 handler captures and withholds ACK pending authoritative Auction state/data rules | Missing ACK can leave Auction panel state unavailable; no evidence proves that the absent Auction ACK is the cause of the entire Event page being blank |
| raw2184 / PointGathering command0 | Mission/Lottery child page bootstrap | R188607 capture-only until its data/response contract is verified | Separate child page; not Trading Post TabInfo or Type47 root activation |

The native order in Type47 activation also matters: the local Trading Post initializer executes before raw2169/raw2170 request construction, and the later Mission counter initializer is invoked in the same method after those send callsites. The Client does not block this local control setup waiting for the corresponding network responses.

## 9. Server/database ownership and implementation boundary

- Rows with `ConsumeCondition=100` read Client inventory quantities. The authoritative Server must still validate a future purchase/consumption action from its own inventory/transaction state; this report does not supply such a purchase request or transaction contract.
- Row with `ConsumeCondition=1700` reads a value from the Client manager's `+0x96F0` map under key 2. Its authoritative Server data source is unresolved. Do not reuse an unrelated existing Server handler just because a label says Contribution Point.
- No live database schema, stored procedure, user row, deployed inventory, or Server-side Trading Post model was established from this data file.
- There is no justified production ACK change in this milestone. Do not change raw2170 response payloads, raw2169 generic ACKs, opcode mappings, LOGIN_OK fields, or other profiles to fill these UI-only values.

## 10. Change risks and remaining checks

1. Do not interpret `ConsumeCondition=100` or `1700` as amounts to charge. They select two different Client read branches.
2. Do not interpret `ConsumeItem=0` as unlimited, free, disabled or a sentinel. The native 1700 branch replaces it with constant key 2.
3. Do not assign business meaning to `Type=101/102/103` until another direct Client consumer is traced.
4. Do not assume 132291/132307 are automatically server-authorized purchase IDs; they are passed to the Client inventory lookup here.
5. Do not combine this data with CollectionType187/175, PGNum82/87, EventChannelRenewal 2023 DimensionTryOut resources, or Season Pass Kind19/Group1.
6. Do not add Count1–Count3 controls or alter GUI paths solely from their absence in the Research snapshot. The native caller tolerates a missing control.
7. Obtain installed-client GUI-resolution evidence or a live Client observation to confirm whether the TabInfo count labels are present in the deployed root GUI.
8. Obtain a runtime observation of the Client manager `+0x96F0` key-2 value and correlate its source/update lifecycle before proposing a Server data adapter.

## 11. Verification boundary

- Source data, native callsites, helper branches and checked GUI name tables: **static Client evidence**.
- Current Server code paths were inspected to confirm Group23→CollectionType187 and raw2170 capture behavior; no Server code was changed.
- New configurable-parameter report and linked status/continuity records are documentation changes only.
- No Node acceptance script execution, GitHub Actions run, Windows Release build, deployed DB test or live R188607 Client test is claimed.

## 12. Cross-linked system report

See [Atelier Type47 Feature Request Matrix](R188607_Atelier_Type47_Feature_Request_Matrix.md), [Lobby Event / Type47 Control Separation](R188607_Lobby_Event_Control_Separation_Type47.md), and [EventChannelBtn Callback Binding Frontier](R188607_EventChannelBtn_Callback_Binding_Research_Frontier.md).
