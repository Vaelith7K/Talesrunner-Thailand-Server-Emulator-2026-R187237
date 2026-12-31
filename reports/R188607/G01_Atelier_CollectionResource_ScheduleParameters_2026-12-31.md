# G01 — Atelier Collection Resource Schedule Parameters

- Recorded: 2026-12-31
- Active Client target: R188607
- Research repository: `Vaelith7K/TalesRunner-R188607-Server-Research`
- Research branch: `main`
- Research HEAD at inspection: `b3d8e191e06aadc5932c1b74cd3066180571bceb`
- Scope: exact schedule date values embedded in two Atelier Collection resource files. These values are recorded independently from the raw381 daily/closing UI window.

## 1. Category Collection — CollectionType175

Source:
- Path: `script/eventchannel/winter2025/atelier_collection_category.data`
- Blob SHA: `b4175e65528d38bb091671dc4defe2776e642a3e`
- Resource row:
  ```json
  {"Index":1,"TabBtnName":"TabBtn1","DisableImg":"TabBtn1DisImg","CollectionType":175,"Schedule_Start":"2025-12-09 00:00:00","Schedule_End":"2027-06-11 05:00:00","DisMent":""}
  ```

Observed parameter values:
- Index: `1`
- Tab button: `TabBtn1`
- Disabled image: `TabBtn1DisImg`
- CollectionType: `175`
- Schedule_Start: `2025-12-09 00:00:00`
- Schedule_End: `2027-06-11 05:00:00`
- DisMent: empty string

## 2. My Atelier Collection — CollectionType187

Source:
- Path: `script/eventchannel/winter2025/atelier_myateliercollectiondata.data`
- Blob SHA: `38c3aac03da4566b097f218723e800dfdb4e3031`
- Resource row:
  ```json
  {"Index":1,"TabBtnName":"TabBtn1","DisableImg":"TabBtn1DisImg","CollectionType":187,"Schedule_Start":"2023-06-01 00:00:00","Schedule_End":"2027-09-13 06:00:00","DisMent":""}
  ```

Observed parameter values:
- Index: `1`
- Tab button: `TabBtn1`
- Disabled image: `TabBtn1DisImg`
- CollectionType: `187`
- Schedule_Start: `2023-06-01 00:00:00`
- Schedule_End: `2027-09-13 06:00:00`
- DisMent: empty string

## 3. Date/time format and semantic boundary — superseded by §9 native trace

The resource rows use `yyyy-MM-dd HH:mm:ss`. The Client parser, timezone conversion and strict comparison operators are now traced in §9:
- values become Client-local millisecond timestamps on the Client's UTC+07:00 offset domain in the supplied binary;
- tab access is enabled only when `now > Schedule_Start && now < Schedule_End`;
- equality at either endpoint is outside the allowed interval;
- `ClientScheduleOpen_Test` is a nonzero override that bypasses the date-bound restriction;
- the gate changes UI tab/disabled-control state and routes `DisMent` through the message helper; no Server-side date enforcement is proven by this path.

The old unknowns listed in this section are therefore resolved to the extent described in §9. What the Boolean setter at the object vtable slot +0x08 does visually (visibility, enabled state, or another control state) remains unproven; see §9.5.

## 4. Relationship to the Atelier ScheduleInfo raw381 window

These resource date windows are **not** the daily/closing values displayed by the separate Lobby `ScheduleInfo` control.

The native ScheduleInfo updater at VA 0x140170140 reads the two QWORD bounds from the Client singleton at offsets +0x9708/+0x9710. Those are supplied by the raw381 COMPETITION_EVENT_NEXT_GAMEINFO_ACK parser. The authoritative Server display schedule is recurring hourly: for each hour H, bounds are H:00:00.000–H:59:00.000 inclusive; immediately after that endpoint, next-hour bounds are supplied so the Client displays --:-- during the closed remainder until H+1:00. The former fixed 04:00 daily assumption was incorrect and has been superseded.

The CollectionType175 and CollectionType187 resource dates are separate per-panel date parameters. No evidence currently shows these resource strings are copied into singleton +0x9708/+0x9710 or control the Lobby ScheduleInfo text.

At the current inspection date 2026-12-31, both resource ranges include the current calendar date as written. This statement compares the literal displayed dates only; timezone conversion and Client boundary semantics remain unresolved.

## 5. Other candidates inspected / ruled out

- `script/eventchannel/winter2025/atelier_leaflet.txt` blob `3f4d61d154f53d85d0807b5a377ea65c35fe9998` has a CSV header (`fdDate,fdSequence,fdCTRLName,fdType,fdContent`) but no explicit 04:00/04:59/05:00 schedule literals or Schedule_Start/End values in the inspected content.
- `script/eventchannel/winter2025/atelier_scenariodata.data` blob `38f0f611fa3fccecdea4be8867599bba21f9a0cb` contains Party types/reward IDs and localized NPC text; no schedule time/date keys were found.
- `script/content/esseneventchannelschedulereward.txt` blob `1c3c9d96c016e39dbaae1b5407381deb262aed22` has only an EventType1, playcount5, rewardGroup8920 row; it is not evidence for Atelier Collection windows.
- `script/eventchannel/eventchannelschedulesteprewarddata.data` blob `db0c94d112a7999a5bec3f84faaff98f872da7ab` describes the 2025 Spring Channel Step Reward PGNum63/HarvestType362 and is not an Atelier 2025 resource.

## 6. Server/DB impact

- No Server or DB changes were made for these resource windows.
- No corresponding DB table/procedure was identified in this pass.
- These Client resource values must not be copied into `CompetitionEventPeriod_StartDateTime`, `CompetitionEventPeriod_EndDateTime`, `essensmartchannelschedule`, or the raw381 daily/closing sender without further evidence.
- No event activation flags or feature handlers were changed.

## 7. Native parser and date gate — now traced in §9

The CollectionType175 and CollectionType187 Client resource parser, date conversion, timezone input, strict start/end comparisons, ClientScheduleOpen_Test override, and selected/disabled/message consumers are now traced in §9. No resource values were changed.

Still pending after the native trace:
- exact visual meaning of the common GUI control flag bit 0x02 applied through the DisableImg control vtable slot +0x08;
- final presentation surface behind the DisMent notification helper;
- runtime ClientScheduleOpen_Test setting value on the deployed Client;
- any independent Server-side authoritative date/claim gate;
- live before/start/inside/end/after boundary tests for both CollectionTypes.

---

This is a Client-resource parameter report. The separate ScheduleInfo daily/closing parameter report is `reports/R188607/G01_Atelier_ScheduleInfo_Daily_Closing_Parameters_2026-12-31.md`.


## 8. Earlier metadata-string candidate — superseded by §9

The initial string-VA notes in this section used raw file offsets as though they were RVAs and therefore were low by `0xC00`. They are preserved here as history only and must not be used as live addresses.

The corrected actual VAs in the SHA-verified Client binary are:
- `ClientScheduleOpen_Test`: `0x141CE49C8`
- `CTREventChannelCollection`: `0x141CE4A28`
- `CTREventChannelCollection_MultiUI`: `0x141CE4A70`
- `DisMent`: `0x141CE4A98`
- `Schedule_End`: `0x141CE4AE8`
- `Schedule_Start`: `0x141CE4AF8`
- `DisableImg`: `0x141CE4B08`
- `TabBtnName`: `0x141CE4B18`

Section §9 supersedes the former candidate-only conclusion: the native row parser, date conversion helper, strict comparison and GUI-control consumers are now traced. The actual unresolved details are listed there.


## 9. Native Client resource loader and date-gate consumer — confirmed from binary

### 9.1 Correct executable and address basis

- Client: `trgame_unpacked(1).exe`, size 50,590,720 bytes, SHA-256 `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`, ImageBase `0x140000000`.
- The strings are in the mapped `.rdata` section. Correct VAs in §8 were recomputed using the section's VMA/raw-file mapping; do not use the old addresses that treated file offsets as RVAs.

### 9.2 Parser and row layout

Native row parser: VA `0x140201050`.

It deserializes a collection TabData row from the script/resource JSON-like node. The following property names are looked up and stored:
- `Index` → row field at object/node offset +`0x28` (integer).
- `TabBtnName` → string at +`0x30`.
- `DisableImg` → string at +`0x50`.
- `Schedule_Start` → parsed timestamp QWORD at +`0x70`.
- `Schedule_End` → parsed timestamp QWORD at +`0x78`.
- `CollectionType` → integer at +`0x80`.
- `DisMent` → string at +`0x88`.

Date property callsites:
- `Schedule_Start` property lookup at `0x140201560`; parse helper `0x14012BC20` called at `0x14020158B`; result stored at row +`0x70`.
- `Schedule_End` property lookup at `0x1402015D5`; parse helper `0x14012BC20` called at `0x140201600`; result stored at row +`0x78`.
- `DisableImg` property lookup around `0x1402014FD`.
- `TabBtnName` property lookup around `0x1402014C0`.
- `CollectionType` is stored at +`0x80`; `DisMent` at +`0x88`.

The native collection object's vtable is at VA `0x141CD9F70`; its +`0xF8` slot points to parser `0x140201050`. The alternate MultiUI parser slot +`0x100` points to `0x1402019A0`. The main collection construction path calls the parser through the type object's virtual slot; this is not just a set of unused adjacent metadata labels.

### 9.3 Date parser, units and Client clock domain

- Parse helper: VA `0x14012BC20`.
- It forwards the date string and the Client's global timezone offset at VA `0x1428E36B4` to conversion helper `0x141939F00`.
- `0x141939F00` validates and converts the date/time fields, calls `SystemTimeToFileTime`, subtracts the Windows FILETIME epoch base at global VA `0x1428E36D8`, converts 100-nanosecond ticks to milliseconds, then subtracts the supplied timezone offset.
- The Client binary's initial global timezone offset at VA `0x1428E36B4` is `25,200,000 ms` = 7 hours (UTC+07:00). A runtime override of this global has not been observed; treat UTC+7 as the binary's initial value, not proof of the deployed runtime after every configuration stage.
- Parsed values are stored as Unix-epoch millisecond QWORDs. The gate's current timestamp comes from Client clock helper `0x140ECD820`, which returns the adjusted Client clock value used in the comparisons.
- Therefore these two resource date windows are compared in the Client's UTC+07:00-adjusted millisecond domain in this binary. This is independent from raw381's ScheduleInfo interval fields, even though both happen to use timestamp QWORDs.

### 9.4 Strict tab-access gate and ClientScheduleOpen_Test override

Native gate method: VA `0x1401FF210` (collection vtable slot +`0xC0`).

It:
1. Receives the target tab Index and finds the matching TabData row in the collection's map at object +`0x2720`.
2. Gets the current Client adjusted time from `0x140ECD820`.
3. Reads the `ClientScheduleOpen_Test` setting through the Client setting helper at `0x14007F050`.
4. Compares current time with the selected row:
   - `now <= Start` takes the out-of-window branch.
   - Otherwise it checks `now < End`.
   - Thus the ordinary enabled condition is **`now > Start && now < End`**.
   - Exact equality at either endpoint is outside the allowed interval.
5. When within range, or when the override is nonzero, it invokes the collection object's vtable +`0xD8` refresh method (`0x1401FFB30`), updates current Index at object +`0x2740`, selection state at +`0x2744`, and current CollectionType at +`0x2748`.
6. If out of range and the override is zero, it routes the row's `DisMent` string through the message/notification helper path and returns without selecting the tab.

`ClientScheduleOpen_Test` is an actual setting key used by this native gate, not merely a type label. A nonzero value bypasses the date restriction. The setting getter is called with a zero fallback argument at the observed callsites; the effective runtime setting value is not known and must not be assumed to be enabled or disabled.

The blocked branch of this method contains no send/dispatch of an Event Channel packet. This proves the local tab-selection action is blocked and a message helper is called; it does **not** prove a universal Server-side authorization rule or that every other Client path suppresses the corresponding Server request.

### 9.5 TabBtnName, DisableImg and DisMent are separate consumers

**TabBtnName — selected-state control**
- The gate's successful selection path later traverses the TabData collection and resolves the control named by the row's string at +`0x30` via name resolver `0x1416D6C70`.
- It compares the row Index at +`0x28` with current Index at collection object +`0x2740` and passes the resulting Boolean to helper `0x1416D4610`.
- Helper `0x1416D4610` writes the selected Boolean to the resolved control's byte flag at +`0x1FF`; when the control is in its state-2 path it also walks related controls and invokes a virtual transition method at slot +`0x168`.
- This proves `TabBtnName` identifies the tab control whose selected-state flag is updated. It is not the disabled-state image or a schedule field.

**DisableImg — date-dependent disabled-state control**
- Refresh method: VA `0x1401FFB30` (collection vtable slot +`0xD8`).
- For each row it repeats the strict time check against +`0x70`/+ `0x78`, and checks `ClientScheduleOpen_Test`.
- It sets a Boolean to 1 when the row is outside its interval and the test override is zero; otherwise it sets the Boolean to 0.
- It resolves the control named by the row string at +`0x50` using `0x1416D6C70`, then invokes that returned object's virtual method at vtable offset +`0x08` with the Boolean.
- RTTI/vtable cross-check: the vtables for `CGUIControl` (VA `0x141F60B78`), `CGUIImageCtrl` (VA `0x141F62230`), `CGUIButton` (VA `0x141F60410`) and `CGUIImageButton` (VA `0x141F61F88`) all have the same slot +`0x08` target, VA `0x140E6B520`. This makes the slot a common base-control method, not a collection-specific method.
- Method `0x140E6B520` receives the Boolean in DL and toggles bit `0x02` in the GUI control flags DWORD at object +`0x18`. When the control flag bit `0x100` is set it returns without changing that bit; otherwise it sets or clears bit `0x02` according to the passed Boolean, writes the updated flags and also clears bit `0x04`.
- Visibility helper `0x1416D9170` follows the control parent pointer at +`0x80` recursively. If a parent returns visible it returns true; when no visible parent is found it returns the local byte at control +`0x5C`. This query does not read flags DWORD bit `0x02`, so bit0x02 is not proven to be the direct visibility value.
- Generic child traversal helper `0x1416D8720` separately checks flags DWORD at +`0x18`: bit `0x40` must be set, bit `0x02` must be set, and bit `0x01` must be clear before it invokes a child vtable method at +`0xD8`.
- The same Client binary contains a separate visibility query helper at VA `0x1416D9170`. It follows the control parent pointer at +`0x80` recursively; if a parent reports visible it returns true, otherwise it returns the current control's byte at +`0x5C`. The helper does not consult flags DWORD bit `0x02`.
- Generic child traversal/update helper `0x1416D8720` separately checks flags DWORD at +`0x18`: it requires bit `0x40`, requires bit `0x02`, and rejects bit `0x01` before invoking a child vtable method at +`0xD8`. This proves bit `0x02` participates in a child traversal/update eligibility path, but it does not name the flag's visual semantic.
- Therefore the date gate definitely updates a common GUI-control flag on the control resolved by `DisableImg`; it is **not proven to be the direct visibility flag**, because the observed visibility query uses byte +`0x5C`. Do not claim the date gate hides or disables the image until a renderer/input path identifies bit `0x02`'s meaning.

**DisMent — blocked-selection message parameter**
- Only the out-of-range path shown in `0x1401FF210` passes the row string at +`0x88` into helper `0x1400CA740`.
- That helper obtains the message/notification manager through `0x14136D640`, formats the row-provided value through `0x140029EA0`, and forwards the formatted content into `0x14136D6B0`.
- A nearby format string is `{:X}_{}`. The path is a message/notification dispatch helper. The final presentation surface (popup, toast, inline warning, etc.) has not been followed to its final UI control, so do not label it as a specific popup.
- In both supplied CollectionType175/187 resource rows, `DisMent` is empty.

### 9.6 Resource-window behavior at supplied values

At the supplied binary and resource revisions:

| CollectionType | Schedule_Start | Schedule_End | Access rule |
|---|---|---|---|
| 175 | 2025-12-09 00:00:00 | 2027-06-11 05:00:00 | now strictly greater than start and strictly less than end |
| 187 | 2023-06-01 00:00:00 | 2027-09-13 06:00:00 | now strictly greater than start and strictly less than end |

These windows are read from the Client resource and enforced by the Client UI tab-selection logic. No Server DB table/procedure or Server gate has been proved for these two fields in this pass. No Server/DB values were changed.

### 9.7 Relationship to raw381 ScheduleInfo and remaining work

These resource fields do not write raw381's singleton ScheduleInfo manager offsets +`0x9708/+0x9710`. Their parser writes each TabData row's own +`0x70/+0x78` fields, which are read by collection tab methods +`0xC0` and +`0xD8`. The independent raw381 ScheduleInfo window remains documented in:
- `reports/R188607/G01_NextGameInfo_R188607_ScheduleBounds_2026-12-31.md`
- `reports/R188607/G01_Atelier_ScheduleInfo_Daily_Closing_Parameters_2026-12-31.md`

Remaining proof:
1. Identify the visual/input semantics of GUI flags bit0x02 at control +`0x18`; the common setter and separate visibility query have been recovered, but bit0x02 is not the direct visibility byte.
2. Trace `DisMent` through the last message manager layer to the final user-visible UI element, if required.
3. Confirm the runtime `ClientScheduleOpen_Test` value in the user's deployed Client config; the binary proves the nonzero override but not the live setting.
4. Verify whether Server data/claims are separately guarded by a corresponding authoritative date check. The native UI gate alone does not prove Server authorization.
5. Test both CollectionType175 and 187 at immediately-before, exact-start, inside-window, exact-end and immediately-after boundaries with the real Client. No such live test was performed in this session.

### 9.8 Verification boundary

- Static Client disassembly and Research resource source inspection only.
- No source code, Server packet, DB, event activation flag or parameter value was modified for these CollectionType date windows.
- Committed Node acceptance guards exist and are included in the manual workflow; neither Node guard has been executed in this session. No Release build, Server restart or live R188607 Client verification was performed.


## 10. Server-side date-gate and request-path cross-check

The active R188607 Server paths were read back on the same working branch. This section distinguishes Client UI selection from Server-side request authorization; it does not change any handlers.

### 10.1 CollectionGroup21 / CollectionType175 read

- Dispatch: `AgentServer/AgentServer.Network.Connection/ClientConnection.cs` intercepts raw2169 / inner2 / Group21 / flag0 for logged-in R188607 accounts and calls `AtelierCategoryGroup21R188607Handle.HandleProtocol` before the legacy logical switch.
- Handler: `AgentServer/AgentServer.Packet/AtelierCategoryGroup21R188607Handle.cs` maps Group21 to CollectionType175.
- DB query counts `COUNT(DISTINCT i.fdID)` from `essenitem_collectionrenewal_itemlist` joined with `tblavataruser`, filtered by user number, `fdType=175`, and `fdUse=1`.
- It sends existing `PackedItemCollectionValueAck` (inner5, status0, count value) if the query succeeds. A DB failure withholds ACK.
- The handler has no read of Schedule_Start/End, ClientScheduleOpen_Test, event activation flags, or any date/time comparison.

### 10.2 My Atelier Group23 / CollectionType187 read

- Dispatch: `ClientConnection.cs` intercepts raw2169 / inner2 / Group23 / flag0 for logged-in R188607 accounts and calls `MyAtelierGroup23R188607Handle.HandleProtocol` before legacy fallback.
- Handler: `AgentServer/AgentServer.Packet/MyAtelierGroup23R188607Handle.cs` maps Group23 to CollectionType187 (not fdType23).
- DB query counts distinct `fdID` from the same item-list table, filtered by user number, `fdType=187`, `fdUse=1`.
- It returns inner5 status0/count on success; DB failure withholds ACK.
- No Schedule_Start/End or event activation/date gate exists in this handler.

### 10.3 My Atelier individual reward request

- Dispatch: `ClientConnection.cs` intercepts raw2169 / inner6 through `ItemCollectionR188607Handle` before the legacy fallback.
- `AgentServer/AgentServer.Packet/ItemCollectionR188607Handle.cs` is explicitly capture-only. It validates/logs the command shape, returns handled, but performs no DB write and sends no ACK because the expected Client response is the separate inner7 EVENT_REWARD_ACK contract and the active reward transaction/data source is not proven.
- Therefore no Server-side date enforcement or authorization conclusion can be drawn for individual reward claims; the Server path is not implemented yet.

### 10.4 Security / authority conclusion

- The proven strict Start/End gate is a Client-side tab-selection/UI gate. Its blocked path returns without selecting the tab and routes DisMent through the Client message manager.
- The currently implemented Group21/Group23 read handlers do not duplicate that date gate. A manually injected matching read request would still reach the count query for a valid logged-in R188607 connection; this only returns an owned-ID count and is not proof that item collection details or rewards are accessible.
- The individual reward claim path is capture-only and does not grant rewards. No implemented claim path was found in this audit to assess for server-side enforcement.
- Do not copy the Client resource dates directly into raw381 or a Server DB date setting. Before implementing authoritative Server gating, establish the intended source/ownership of schedule configuration and prove the Server behavior expected at exact start/end; the current Client resource file alone is not a Server-owned configuration contract.

### 10.5 Exact source evidence

- Main repo branch: `work/r187237-room-inner-opcode-compat` (re-fetch branch HEAD when resuming).
- `ClientConnection.cs` blob at inspection: `c8eeb900b4e4a663d8b8d68f35564376fa188f60`.
- `AtelierCategoryGroup21R188607Handle.cs`: `af425191ab522c1ac5748d5b38faff974915ecb6`.
- `MyAtelierGroup23R188607Handle.cs`: `282b2617bc79d95c17c0c84ad93e56c379be02ad`.
- `ItemCollectionR188607Handle.cs`: `ce76aa441880b0cc595cb191f2918334fe5384ee`.

No DB data, Server code, resource schedule value or Client config was changed in this parameter investigation.


## 11. ClientScheduleOpen_Test setting-source search

- Searched the complete Research repo main tree for Client-side script XML files (28 files under script/*.xml) at Research HEAD b3d8e191e06aadc5932c1b74cd3066180571bceb.
- Inspected all 28 files; no literal ClientScheduleOpen_Test entry was present. In particular, clientsettinggame.xml, clientsettingnetwork.xml, clientsettingui.xml, clientsettingchannel.xml, clientsettingfilegroup.xml and configuration.xml contain no matching line.
- This search establishes only that the key is not present in those committed Research XML assets. It does not establish the deployed Client runtime value, since the setting may be populated from another configuration source or default path. The getter callsite 0x14007F050 and the nonzero bypass remain proven; runtime value remains unknown.


## 12. Configuration search and automated source-boundary guard

### ClientScheduleOpen_Test search result

- Enumerated the complete Research repo main tree and inspected all 28 files under script/*.xml at HEAD b3d8e191e06aadc5932c1b74cd3066180571bceb.
- No literal ClientScheduleOpen_Test entry was found in those XMLs. This includes clientsettinggame.xml, clientsettingnetwork.xml, clientsettingui.xml, clientsettingchannel.xml, clientsettingfilegroup.xml, and configuration.xml.
- This rules out those committed XML files as the source of a literal override entry. It does not reveal the deployed runtime setting value; another config source/default path may populate it.

### Server-side boundary acceptance guard

Added `tools/tests/r188607_atelier_collection_schedule_server_boundary_acceptance.js` and included it in the manual consolidated workflow `.github/workflows/r187237-room-compat-build.yml`.

The guard checks:
- Group21 -> CollectionType175 and Group23 -> CollectionType187;
- exact raw2169/inner2/group/flag packet shape checks;
- the user-owned distinct-fdID count queries and fdUse=1 filters;
- absence of Client resource date/time fields from the two current read queries;
- both routes send the existing inner5 status/value ACK;
- ClientConnection intercept order and R188607/login isolation;
- My Atelier individual reward inner6 expects inner7 EVENT_REWARD_ACK and remains capture-only (no DB write, ACK or SendAsync).

The test was committed and added to the manual workflow. It has not yet been executed as a local Node process or by GitHub Actions. No Release build, DB test/write, service restart or live Client test was performed during this resource/date-gate investigation.


## 13. Visibility-query cross-check for DisableImg control state

- Client visibility helper VA `0x1416D9170` recursively follows parent pointer `+0x80`. It returns true when a parent returns visible; when no visible parent is found, it returns the local byte at control `+0x5C`.
- Common setter VA `0x140E6B520` invoked by the DisableImg control slot `+0x08` changes DWORD bit `0x02` at `+0x18`, not the visibility byte at `+0x5C`.
- Generic child traversal/update VA `0x1416D8720` tests flags `+0x18` bits `0x40`, `0x02`, and `0x01` before invoking child slot `+0xD8`. The base child method `0x1416D90F0` calculates a child layout rectangle and writes +0xF4, so bit0x02 is a prerequisite for this layout/update traversal; its direct visual/input meaning remains unknown.
- Current proof: `DisableImg` receives date-derived common control flags; the explicit recursive visibility query uses another field. The precise render/input effect of flags bit0x02 remains unresolved. Do not equate it with visibility/hide.


## 14. Separate GUI visibility query — direct disassembly follow-up

The SHA-verified R188607 Client was re-opened from `/mnt/data/files/trgame_unpacked(1)_2.exe` and the following functions were disassembled:

- `0x1416D9170`: recursive parent-visibility helper. It follows QWORD parent at object +`0x80`; if parent returns nonzero it returns true; otherwise it returns the object's local byte at +`0x5C`.
- `0x1416D8720`: generic child traversal/update method. It iterates the child list at +`0x88`..+`0x98`; for a child, it checks flags DWORD at +`0x18` for bit `0x40` set, bit `0x02` set, and bit `0x01` clear before invoking that child's virtual method +`0xD8`.
- `0x140E6B520`: DisableImg slot setter toggles bit `0x02` in the same flags DWORD +`0x18`, with bit `0x100` as a no-update guard, then clears bit `0x04` after a successful update.

This adds an important negative proof: the explicit recursive visibility query reads +`0x5C`; it is not the bit changed by the DisableImg setter. The current evidence supports describing bit0x02 as a prerequisite for child layout/update traversal through the +`0xD8` method. The exact visual/input effect on the DisableImg control remains unresolved.


## 15. Child +0xD8 method confirms layout/update traversal

- Caller `0x1416D8720` requires child flags DWORD +`0x18` bit0x40 set, bit0x02 set, and bit0x01 clear, then calls the child's vtable slot +`0xD8`.
- The base CGUIControl slot target is `0x1416D90F0`. It checks a child layout descriptor at object +`0xF0`; when present, it reads parent pointer +`0x80` and parent bounds +`0xD0..+0xDC`, calls geometry helper `0x1416E6D50`, and writes the resulting rectangle to child +`0xF4`.
- This confirms that bit0x02 participates in child layout/update traversal eligibility. It still does not establish whether the date gate makes the DisableImg control visible, hidden, interactive or disabled; the separate recursive visibility query continues to use byte +`0x5C`.


## 16. Full native xref audit for ClientScheduleOpen_Test

The SHA-verified R188607 executable has **five** direct code references to the string at VA `0x141CE49C8`. The key is read through the Client singleton's setting map at object offset `+0x93C8`; it is not stored inside an individual CollectionType row.

### 16.1 Collection-specific consumers

1. **Tab-selection gate — `0x1401FF210`**
   - Direct key reference: `0x1401FF334`.
   - Looks up the selected TabData row and compares current Client time with the row's `+0x70/+0x78` bounds.
   - With the test override absent/zero, the allowed condition is strictly `now > Start && now < End`.
   - A nonzero parsed integer bypasses the date restriction for selection.

2. **Collection refresh — `0x1401FFB30`**
   - Direct key reference: `0x1401FFC60`.
   - Re-evaluates the date state while refreshing row/DisableImg controls and applies the same override.
   - This is a second consumer in the same Collection class, not a separate resource field.

3. **Atelier panel button/date state updater — `0x140208660`**
   - Direct key reference: `0x1402088EE`.
   - Reads the current Client millisecond clock using `0x140ECD820` then `0x140ECDB50`.
   - Applies the same strict bounds (`now <= Start` or `now >= End` means out of range) unless the shared override is nonzero.
   - The resulting state is passed to controls resolved by names including `Date`, `GuideBtn`, `GradeTabBtn`, and `GetBtn`. The exact visual/input semantic of the common control flag remains as documented in §§13–15; do not call it a proven hide/disable flag.

### 16.2 Additional setting consumers outside the Collection row parser

4. **Time/setting helper — `0x14030E290`**
   - Direct key reference: `0x14030E340`.
   - Called from `0x14030D229` within the surrounding helper beginning at `0x14030D180`.
   - It obtains the Client clock state, builds the same setting key, looks in singleton +`0x93C8`, and parses a found value through `0x14007F050` with fallback `0`.
   - This helper participates in a separate date/data-selection path. Its downstream return-value contract and owning UI feature are not yet conclusively classified; do not label it as a CollectionType175/187 consumer.

5. **Generic custom-text UI loader — `0x14038AD00`**
   - Direct key reference: `0x14038AED6`.
   - The embedded diagnostic/function label at VA `0x141CFC428` is `CTRCustomTextUI::LoadGUITextData`.
   - It also reads resource properties `Check_Time` (VA `0x141CFC458`), `StartTime` (VA `0x141CE5760`) and `EndTime` (VA `0x141CFC450`).
   - The `Check_Time` value is parsed as a Boolean. When it is enabled and the shared test override is zero, the method parses the StartTime/EndTime strings with `0x14012BC20` and checks the Client millisecond clock:
     - `now < StartTime` takes the out-of-range path;
     - `now > EndTime` takes the out-of-range path;
     - equality at either endpoint remains within the interval.
   - Thus this generic loader uses an **inclusive** `StartTime <= now <= EndTime` rule, unlike the strict Collection TabData gate.
   - The generic loader has eight observed callsites: `0x1403418DF`, `0x14038C6CA`, `0x140390109`, `0x1403903D8`, `0x1405F6A16`, `0x140FC0160`, `0x14103BF02`, and `0x141243E9C`. The individual feature ownership of all eight callers has not been fully assigned here.

### 16.3 Global override risk and proof boundary

- All five code references use the same setting key and singleton map offset +`0x93C8`.
- A nonzero `ClientScheduleOpen_Test` therefore is **not a Collection-only override**. It bypasses the date gate in all consumers that check this key, including the Collection selection/refresh paths and the generic custom-text loader.
- If the key is absent, the observed getter `0x14007F050` is called with fallback `0`; this proves the missing-key default only. It does not prove the deployed runtime map currently lacks the key or that its effective value is zero.
- No literal entry was found in the 28 inspected Research `script/*.xml` settings files. The code path that populates the singleton setting map and the deployed Client's effective value are still unresolved.
- Do **not** turn this setting on as a speculative fix for CollectionType175/187. It can change schedule-gated UI behavior outside those two tabs. Validate it only in an isolated Client/config copy after identifying the map population source.

## 17. DisMent final message-control path

The previously identified blocked-selection route was followed one level further:

- Collection gate `0x1401FF210` calls message wrapper `0x1400CA740` with the row's `DisMent` string.
- The wrapper obtains the shared Message Manager singleton through `0x14136D640` and enters manager method `0x14136D6B0`.
- The manager creates/reuses a Dialog-like message object (object size `0x1E0`; vtable initialized to `0x141E7B860` when required).
- It resolves a child control named `Message` (string VA `0x141CB55B0`) and calls that control's text setter through virtual slot `+0x30` (callsite `0x14136D9DD`).
- Research resource `gui/message.gui`, blob `01a303939fe4142068de0b720ce84a470e3b8f37`, contains a `Dialog` with a `StaticText` control named `Message`, consistent with this native manager path.

This proves a generic message Dialog/StaticText route, not a specific toast or a particular popup animation. The resource rows for CollectionType175 and CollectionType187 both supply an empty `DisMent`, so these two rows currently provide no visible text for that blocked path. The exact resource-selection branch for the message manager's generic `gui\\message.gui` fallback is not claimed here.

## 18. Clock-helper clarification

- `0x140ECD820` returns the Client clock-manager state object.
- `0x140ECDB50` computes the current clamped millisecond timestamp from the active clock state, elapsed tick count, scale factor and stored base/offset, then clamps against the manager's lower/upper bounds.
- Collection refresh `0x140208660` calls these helpers and compares the returned millisecond timestamp directly with the parsed Start/End QWORDs.
- Do not classify `0x140ECDB50` as a day ordinal or divide its return by 86,400,000 for this gate. It is the millisecond clock value used for the schedule comparisons.

No Client resource values, Client setting values, Server source, DB data or activation flags were modified during this xref audit.


## 19. ServerSetting delivery path — raw193 is the source of the shared Client setting map

This section closes the previous uncertainty about where the Client singleton map at complete-object offset +`0x93C8` is populated. It documents the actual R188607 receive path and AgentServer sender. The current database row/value is still not known.

### 19.1 R188607 raw193 receive parser and map identity

Client executable: `trgame_unpacked(1).exe`, SHA-256 `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`.

- Opcode: `eServer_GET_SERVERSETTING_INFO_ACK`; R188607 raw wire `193`, AgentServer logical `1200`.
- Dispatcher case begins at VA `0x1406CBC90`, in the secondary `CNetClientManager` vtable method beginning at `0x1406C7380`.
- RTTI complete-object locator for that secondary vtable identifies `CNetClientManager` with base-subobject offset `+8`. Consequently the parser's `this+0x93C0` is the complete manager object's `+0x93C8` field — the exact map looked up by all five `ClientScheduleOpen_Test` consumers in §16. This resolves the former ambiguity between `+0x93C0` and `+0x93C8`; they are the same member through different `this` subobject bases.
- Parser first clears the tree with `0x140180FA0`, then reads an Int32 row count. For each row it reads two length-prefixed strings through `0x1406BC330`. Pair builder `0x1403D7E30` copies the first string into the key field and the second into the mapped-value field; `0x140180610` inserts the pair into the tree at secondary `this+0x93C0`.
- After all rows, it sets the byte at secondary `this+0x93D0` (complete manager +`0x93D8`) and invokes a callback on the object at `this+0x6610` through vtable slot +`0x2B0`. The flag is recorded as a post-load state byte; its wider consumer semantics are not required to identify the source map.

Therefore the Client's `ClientScheduleOpen_Test` lookup is served by a key/value row in this raw193 setting table. It is not a local-only hardcoded default in the Collection object.

### 19.2 Raw1201 live update contract

- Opcode: `eServer_GET_SERVERSETTING_INFO_CHANGED_ACK`; R188607 raw wire `1201`, AgentServer logical `2021`.
- Client handler starts at VA `0x1406CC02E` and uses the same secondary `this+0x93C0` / complete `CNetClientManager+0x93C8` map.
- It reads an Int32 update count; each row contains an Int32 type plus two length-prefixed strings (key and value).
- **Type 1 and type 2:** both take the same upsert path. `0x140518070` finds or creates a map node by key and returns the mapped-value string; `0x14002B0D0` assigns the second string into that value.
- **Type 3:** looks up the key via `0x140180F80`, compares the result with the map sentinel through `0x140072310`, and if present removes the node through `0x140787110`.
- The handler invokes a separate callback at the object stored at secondary `this+0x6610`, vtable slot +`0x2B8`, after processing rows.
- The Server serializer `AgentServer/AgentServer.Packet.Send/ServerSettingChange.cs` constructs a one-row type-1 key/value update. Its logical opcode is mapped by the R188607 table to raw1201. This confirms that the source has a matching packet format, but does not prove that the admin setting editor calls this serializer.

### 19.3 AgentServer source of raw193

Exact source files on `work/r187237-room-inner-opcode-compat` at the inspected revision:

- `AgentServer/AgentServer.Holders/ServerSettingHolder.cs`, blob `0e022b081786106fedf4dd20c94af9a8d372fd8b`.
- `AgentServer/AgentServer.Holders/LoginTrafficManager.cs`, blob `266f382c9a8dea768a9f42bde61407f6aa3828f9`.
- `AgentServer/AgentServer.Packet.Send/NP_Byte.cs`, blob `a60e5b3a706683588d91e139f464d7ba0f89405a`.
- `AgentServer/AgentServer.Network.Connection/ClientConnection.cs`, blob `c8eeb900b4e4a663d8b8d68f35564376fa188f60`.
- `AgentServer/AgentServer.Structuring.Opcode/R188607OpcodeTable.cs`, blob `72baf3793eeb60ab2081f0cf73f8970483d88a76`.
- `AgentServer/AgentServer.Packet.Send/ServerSettingChange.cs`, blob `918cfea2e29b5fd3f31d06d517d9791aef0863c7`.

Server behavior:
1. `ServerSettingHolder.LoadServerSettingInfo()` queries `SELECT fdKey, fdValue, fdOnlyServerSetting FROM tblserversettinginfo`.
2. It stores the key after removing spaces, the value as a string, and the Boolean `OnlyServerSetting`.
3. `BuildClientSettingPacket()` selects only rows where `OnlyServerSetting == false`, writes logical opcode 1200, the row count, then key/value string pairs, and caches the bytes in `DBInit.GameServerSetting`.
4. `LoginTrafficManager.LoginProcess` sends this cache on login using `Client.SendAsync(new NP_Byte(DBInit.GameServerSetting))`. `NP_Byte` copies the existing bytes into a NetPacket; ordinary `SendAsync` goes through `ClientConnection.EncryptPacket` and the active profile TX resolver, so logical1200 becomes R188607 raw193.
5. `ServerSettingHolder.LoadServerSettingInfo()` is called during AgentServer startup in `Form1.Init`; it rebuilds the in-memory list and raw193 cache before later logins use it.

**Client visibility rule:** a DB row for `ClientScheduleOpen_Test` must have `fdOnlyServerSetting=0` to be included in raw193. A row with `fdOnlyServerSetting=1` remains server-only and is omitted; an absent or omitted key is not inserted into the Client map, so the Client getter falls back to 0.

### 19.4 Defaults and live reload boundary

- The current holder adds a server-only default for `competitionEventOn=true` if that row is absent.
- For R188607 only, it may add a **memory-only, Client-visible** default `useCompetitionEvent=34` when no DB row exists. This is a separate Type47/PartyType gate key.
- It does **not** add any default for `ClientScheduleOpen_Test`. Do not confuse `useCompetitionEvent=34` with the schedule override.
- `ServerSettingManager.EditSetting` updates `tblserversettinginfo` directly; that method does not rebuild `ServerSettingHolder.ServerSettingList`, rebuild `DBInit.GameServerSetting`, or send `ServerSettingChange`.
- The main Form1 button named `Reload tblServerSettingInfo` sends `ReloadSetting(Code=8)` to the LoadBalance and RoomServer actors; its local click handler does not call `ServerSettingHolder.LoadServerSettingInfo()`.
- Therefore a Navicat edit to the row does not change this AgentServer's cached raw193 packet automatically on the inspected path. Restart/reinitialize the AgentServer to reload the setting table before testing a changed row. The source contains a raw1201 serializer for one-row type-1 updates, but no evidence from this audit proves the ServerSettingManager invokes it.

### 19.5 R188607 startup diagnostic and safe DB inspection

Added an R188607-only diagnostic in `ServerSettingHolder.BuildClientSettingPacket()`:
`R188607_CLIENT_SCHEDULE_OVERRIDE state={State} value={Value} fdOnlyServerSetting={OnlyServerSetting} includedInRaw193={Included}`.

It reports one of:
- `Missing`: no row in the loaded setting list; Client falls back to 0.
- `ServerOnly`: row exists but is omitted from raw193; Client falls back to 0.
- `ClientVisible`: row is included in raw193; its string value is what the Client parses.

The diagnostic does not add, change, or persist the setting value, and is guarded by `Conf.ClientProfileId == R188607`.

For Navicat Premium, the next safe read-only inspection is:

```sql
SELECT fdKey, fdValue, fdOnlyServerSetting, fdDesc
FROM tblserversettinginfo
WHERE LOWER(REPLACE(fdKey, ' ', '')) = 'clientscheduleopen_test';
```

No current DB row/result was accessible from this source inspection. Do not insert the key or set it nonzero as a test yet. A nonzero value bypasses the date restrictions across all five native consumers listed in §16, including non-Collection custom-text UI paths.

### 19.6 Verification boundary

- Client raw193/raw1201 receive parser behavior: statically disassembled from the SHA-verified R188607 executable.
- Server raw193 source, DB filter and login send: source inspected.
- Added R188607-only diagnostic: committed.
- Added `tools/tests/r188607_atelier_schedule_setting_raw193_delivery_acceptance.js` and added it to the manual Release workflow.
- No actual row/value from the user's MariaDB was queried in this session.
- No DB mutation, local Node execution, C# Release build, AgentServer restart, packet capture or live Client test was performed.

This section identifies the setting's delivery path; it does not establish what value is currently stored in the user's running database.


## 20. ServerSetting source readback and acceptance coverage

After the raw193/raw1201 native trace, the AgentServer source was traced end-to-end. Current working-branch source revisions:

- `AgentServer/AgentServer.Holders/ServerSettingHolder.cs` blob `0e022b081786106fedf4dd20c94af9a8d372fd8b` (includes the new R188607-only state diagnostic).
- `AgentServer/AgentServer.Holders/LoginTrafficManager.cs` blob `266f382c9a8dea768a9f42bde61407f6aa3828f9`.
- `AgentServer/AgentServer.Packet.Send/NP_Byte.cs` blob `a60e5b3a706683588d91e139f464d7ba0f89405a`.
- `AgentServer/AgentServer.Network.Connection/ClientConnection.cs` blob `c8eeb900b4e4a663d8b8d68f35564376fa188f60`.
- `AgentServer/AgentServer.Packet.Send/ServerSettingChange.cs` blob `918cfea2e29b5fd3f31d06d517d9791aef0863c7`.
- `AgentServer/AgentServer/ServerSettingManager.cs` blob `3a58519da1d566d2481b6004db88a71ba67862f9`.
- `AgentServer/AgentServer/Form1.cs` blob `04b23cb9b8fcb5551a0918814733556b2214a563`.
- `AgentServer/AgentServer.Structuring.Opcode/R188607OpcodeTable.cs` blob `72baf3793eeb60ab2081f0cf73f8970483d88a76`.

### R188607-only diagnostic added

Inside `ServerSettingHolder.BuildClientSettingPacket()`, the Server now logs the row state at startup:

`R188607_CLIENT_SCHEDULE_OVERRIDE state={State} value={Value} fdOnlyServerSetting={OnlyServerSetting} includedInRaw193={Included}`

The diagnostic is guarded by the active Client profile ID `R188607`. It only observes `ServerSettingList`; it does not insert, modify or persist `ClientScheduleOpen_Test`.

### Acceptance guard and workflow

- New file: `tools/tests/r188607_atelier_schedule_setting_raw193_delivery_acceptance.js`.
- The guard checks DB source/visibility filtering, raw193 field build order/cache, profile-only diagnostic, absence of a schedule-key default, login transmission, NP_Byte preservation, TX mapping, raw1201 mapping/serializer shape, and the AgentServer local-cache refresh boundary.
- Added to the existing manual-only workflow `.github/workflows/r187237-room-compat-build.yml`.

GitHub readback assertions over the fetched source/test/workflow/report files passed **22/22**. This is in-memory source verification. The Node acceptance file has not been launched as a local process and the GitHub Actions workflow has not been triggered.

### Operator read-only inspection

No live DB result is available to this source audit. In Navicat Premium, inspect the exact row without changing it:

```sql
SELECT fdKey, fdValue, fdOnlyServerSetting, fdDesc
FROM tblserversettinginfo
WHERE LOWER(REPLACE(fdKey, ' ', '')) = 'clientscheduleopen_test';
```

Interpret only what the query returns:
- **No row:** raw193 has no key; Client getter uses fallback 0.
- **Row with `fdOnlyServerSetting=1`:** it exists server-side but is omitted from raw193; Client still sees no key and uses fallback 0.
- **Row with `fdOnlyServerSetting=0`:** the string value is included in raw193 and parsed by the Client. A parsed nonzero value bypasses schedule date checks across all five consumers in §16; do not set it without a deliberate, isolated test because the override is shared beyond Collection.

The AgentServer caches `DBInit.GameServerSetting` once during `Form1.Init` through `ServerSettingHolder.LoadServerSettingInfo()`. Editing the DB row through Navicat or the ServerSettingManager grid does not rebuild this process-local list/cache in the inspected path. The main button named `Reload tblServerSettingInfo` sends Code8 reload messages to LoadBalance and RoomServer; it does not invoke the local AgentServer holder loader. After an intentional row change, restart/reinitialize AgentServer before expecting the next login's raw193 to reflect it.

No actual DB row/value was queried or modified in this session. No AgentServer Release build, process restart, raw193 capture or Client test was performed.


### 20.1 Current branch verification manifest

- Test blob: `tools/tests/r188607_atelier_schedule_setting_raw193_delivery_acceptance.js` — `3f4cfbd44af51a3b7fe6c730e12c973e536990e8`.
- Workflow blob: `.github/workflows/r187237-room-compat-build.yml` — `03a61909b18b648b1cfd3b6017d9667a4402a31f`.
- Diagnostic source blob: `AgentServer/AgentServer.Holders/ServerSettingHolder.cs` — `0e022b081786106fedf4dd20c94af9a8d372fd8b`.
- Current-branch GitHub readback assertions passed **22/22** for the Server setting delivery boundary; the acceptance JavaScript source also passed V8 compile-only syntax validation.
- The Node test itself was **not executed**; the manual GitHub Actions workflow was **not triggered**.


## 21. Historical Library SQL/text evidence check — no current settings row observed

To avoid repeating a query that may already exist in user-provided files, three relevant Library files were inspected:

1. `ผลsql.txt` (file id `file_000000002cf89211bac744869930e9fe`, 1,190,644 bytes, 34,391 lines):
   - Begins with stored-procedure definitions such as `usp_alchemist_checkCanMix`.
   - `tblServerSettingInfo` references are inside procedure bodies that read event/settings values.
   - Exact search for `ClientScheduleOpen_Test` returned zero matches.
   - It is a stored-procedure/source dump, not a `SELECT fdKey, fdValue, fdOnlyServerSetting` result for the settings table.

2. `ข้อความที่วาง (2).txt` (file id `file_000000004d809211a579b0bf139c630d`, 117,504 bytes, 3,377 lines):
   - Begins with stored-procedure definitions such as `usp_alchemist_getCardRateKindMapInfo` and `usp_AssaultModeGetRewardInfo`.
   - It contains multiple references to `tblServerSettingInfo` in stored-procedure code, but is not a row-result export.
   - Exact search for `ClientScheduleOpen_Test` returned zero matches.

3. `ข้อความที่วาง (1)(8).txt` (file id `file_000000004e109211be5d83c842e47782`, 15,384 bytes, 426 lines):
   - Contains selected stored-procedure definitions such as `usp_competitionEvent_addPoint` and `usp_competitionEvent_partyInfo`.
   - Exact search for `ClientScheduleOpen_Test` returned zero matches.
   - It is not a `tblserversettinginfo` row snapshot.

A further file `ข้อความที่วาง (1)(4).txt` (72,599 bytes, 566 lines) is a `findstr` output showing source-code references to database connection setup; it is not a database query result. A file `ข้อความที่วาง (1)(20261230-172344).txt` (10,316 bytes, 305 lines) contains competition-event stored-procedure definitions, not a settings-table row export.

**Conclusion:** none of these historical Library artifacts establishes whether `ClientScheduleOpen_Test` currently exists in the user's MariaDB, its `fdValue`, or its `fdOnlyServerSetting`. Do not infer the live row state from the procedures that happen to query `tblServerSettingInfo`. The read-only Navicat query in §20.5 remains the shortest authoritative check.


## 22. Read-only Navicat query artifact and safety guard

A reusable SQL file is committed for the next operator DB check:

- `database/diagnostics/G01_ClientScheduleOpen_Test_ReadOnly.sql`
- Blob SHA: `af4923c2c31905ee82aca79d97e8b37742a90142`
- Contains two `SELECT` statements only:
  1. Return matching `fdKey`, `fdValue`, `fdOnlyServerSetting`, `fdDesc`, and a derived wire-state label.
  2. Count duplicate rows after applying the same case-insensitive space-removal normalization used by AgentServer.
- No INSERT/UPDATE/DELETE/DDL statement is present. `REPLACE(fdKey, ' ', '')` is a read-only string expression.

The existing acceptance test now reads this SQL artifact and rejects write/DDL statements when they occur as SQL statements (not when a harmless function such as REPLACE appears in a WHERE expression).

Latest relevant artifact SHAs:
- SQL diagnostic: `af4923c2c31905ee82aca79d97e8b37742a90142`.
- Extended test: `61a66b0ace29cfa46544f4e4753f763258db38f1`.
- Workflow (still manual-only): `03a61909b18b648b1cfd3b6017d9667a4402a31f`.
- R188607 startup diagnostic source: `0e022b081786106fedf4dd20c94af9a8d372fd8b`.

Readback assertions for the SQL/test/workflow/source/report boundary passed **12/12**. V8 compile-only syntax check passed. This does not mean the Node acceptance script was executed; no GitHub Actions run, DB query, AgentServer restart, raw193 capture or live Client test occurred.


## 22.1 Attempted local execution boundary

- Node runtime is available in the analysis container, but the exact branch files are not mounted there.
- Attempted to retrieve the raw file from the public GitHub branch for a local Node run; the container download path rejected the URL because the browser tool could not open the GitHub raw/blob page. No substitute or hand-recreated source was used.
- Therefore the committed acceptance script remains **syntax-compiled and source-readback checked only**, not executed. The manual Actions workflow remains untriggered.
- The next reliable execution route is the repository's manual workflow_dispatch after operator authorization, or run the checked-in Node script in a checkout of this exact branch.


## 19. ServerSetting packet source and the R188607 raw193 parser — confirmed

### 19.1 Correct profile-specific wire/logical mapping

The R188607 opcode manifest defines:
- `Entry(string name, ushort raw, ushort logical)`
- `eServer_GET_SERVERSETTING_INFO_ACK`: `RawWire=193`, `Logical=1200`.

The shared Server enum `Opcodes.eServer_GET_SERVERSETTING_INFO_ACK` is logical 1200. The broad map constructs TX pairs as `logical → raw` and RX pairs as `raw → logical`. Therefore the correct R188607 direction is:
- Server serializer writes logical1200.
- `ClientConnection.SendAsync(NetPacket)` runs the connection's `Profile.Tx.Resolve(1200)`.
- With R188607 TX broad mapping active, wire/raw opcode becomes **193**.

The previous raw1200 discussion referred to a historical R187237/legacy capture, not the R188607 wire opcode. Do not label raw1200 as the R188607 settings ACK.

### 19.2 R188607 Client raw193 parser populates the shared settings map

Using the SHA-verified Client binary recorded in §9:
- Dispatcher table base: VA `0x1406E5B88`.
- Raw193 indexes table entry `193 - 2 = 191`.
- The four-byte table entry resolves to parser block VA `0x1406CBC90`.

The parser block:
1. Prepares the settings container at Client singleton +`0x93C0`.
2. Reads an Int32 entry count via `0x1406BC2C0`.
3. For each entry, reads key and value strings through `0x1406BC330` (two-byte length-prefixed strings).
4. Builds a key/value pair with `0x1403D7E30`.
5. Inserts it into the settings map at singleton +`0x93C0` through helper `0x140180610`.
6. Sets the loaded-state byte at singleton +`0x93D0` to 1 and invokes the registered listener callback at vtable slot +`0x2B0`.

The previously traced `ClientScheduleOpen_Test` gates then search the same shared settings container (the gate's lookup path addresses the map member at +`0x93C8`). This is the missing link from the ServerSetting packet to the Client-side setting map; the value is not a local hard-coded field in the Collection object.

### 19.3 Historical R187237 capture — exact value found, profile boundary retained

The user-supplied capture `1.txt`, line 9, records:
- `S->C`, login phase;
- UTC timestamp `2026-12-05T21:08:45.480Z`;
- connection `abdc90e0-000001`;
- wire/raw opcode 76 (`0x004C`), logical1200;
- packet/capture length 23,846 bytes;
- count 691.

The accompanying user-supplied audit note identifies this capture as **R187237**, not R188607. Parsing the entire hex body:
- count = 691;
- all 691 key/value pairs decode successfully;
- final offset = 23,846, with no trailing bytes;
- `ClientScheduleOpen_Test` is zero-based entry index 421 with value `"1"`.

This proves only that the historical R187237 login settings packet included the key/value as Client-visible payload. It does **not** prove the current R188607 DB row or current runtime value is 1. Do not reuse its legacy raw76 wire ID for R188607.

### 19.4 Current Server source — DB visibility controls whether the key is sent

At the current active branch source snapshot:
- `ServerSettingHolder.ReadSettingsFromDb` reads `fdKey`, `fdValue`, `fdOnlyServerSetting` from `tblserversettinginfo`.
- `BuildClientSettingPacket` includes only rows where `OnlyServerSetting=false`.
- For R188607, the holder already logs `R188607_CLIENT_SCHEDULE_OVERRIDE` with state Missing/ServerOnly/ClientVisible, actual loaded value, `fdOnlyServerSetting` and whether the row is included in the packet.
- The R188607-only load defaults present in this source are `competitionEventOn=true` and `useCompetitionEvent=34`; there is no default/forced value for `ClientScheduleOpen_Test`.
- `LoginTrafficManager.LoginProcess` sends the cached `DBInit.GameServerSetting` through `NP_Byte` and ordinary `SendAsync(NetPacket)`, which applies profile TX mapping.

Source defaults in `Conf.cs` are R188607, TX translation enabled, and broad mappings enabled. Runtime `settings.ini` was not inspected, so the deployed mapping gates remain unverified.

### 19.5 DB/admin edits and cache boundary

`ServerSettingManager.EditSetting` directly updates `tblserversettinginfo` and refreshes the WinForms grid. It does not reload `ServerSettingHolder.ServerSettingList` or rebuild `DBInit.GameServerSetting`. The current cached packet is built during `ServerSettingHolder.LoadServerSettingInfo` (called from startup). No current live `ServerSettingChange` sender callsite was confirmed in the inspected paths.

Thus a DB row edit alone is not proof that the running AgentServer will send the new value immediately. Confirm the startup diagnostic on a restarted/current R188607 AgentServer or inspect a current raw193 capture.

### 19.6 Decision

- No DB row, `ClientScheduleOpen_Test` value, `fdOnlyServerSetting`, Server config or setting default was changed.
- Do not set this shared key as a speculative Collection workaround. It bypasses multiple schedule gates outside CollectionType175/187.
- Current R188607 value remains unknown until the R188607 startup diagnostic or raw193 packet is observed.

Detailed Server/raw193 source report:
`reports/R188607/G01_ClientScheduleOpen_Test_ServerSettings_Raw193_2026-12-31.md`.
