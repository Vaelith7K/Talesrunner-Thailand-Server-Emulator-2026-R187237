# R188607 Helper Condition Types 44 / 65 — Stage Event and Server Result Boundary Audit

Date: 2026-12-15
Target Client: R188607
Client EXE SHA-256: `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`
Research resource repo: `Vaelith7K/TalesRunner-R188607-Server-Research` (`main`)
Server branch: `work/r187237-room-inner-opcode-compat`

## Result

The Helper resource rows and Client event IDs for Condition Types 44 and 65 are now better understood:

- Type44: 51 Helper missions; descriptions are stage-play-count tasks (play a specified stage N times).
- Type65: 9 Helper missions; descriptions are Normal-difficulty boss-clear-count tasks.
- Client event Type44 is emitted with a 32-bit value from a game-event optional/payload and dispatched through `0x1417237B0`.
- Client event Type65 is emitted as value 1 from two game-event functions, `0x141474D74` and `0x1414765BE`.
- The Client evaluators use nested child-condition records and map/mode matching. The exact child record source and full numeric map crosswalk for Type44 remain unresolved.
- The Server has a suitable event boundary at `GameRoomEvent.Execute_GameEnd` and knows `PlayingMapNum`, `GameMode`, `RoomKindID`, and per-user result fields. However, its `GameEndType` is read directly from the Client packet and is not independently validated. Therefore Type65 success cannot yet be treated as server-authoritative.

No Type44/65 production code was changed in this audit.

## 1. Helper resource crosswalk

Source resources:
- `script/mission/essenmissioninfo.txt`
- `script/mission/essenmissionconditiongrouplist.txt`
- `script/mission/essenmissionconditiongroup.txt`
- Boss map lists under `script/map_list_boss*_unity.txt`

The 103 Helper MissionIDs are identified by MissionInfo kind15 and joined to their ConditionGroup through ConditionGroupList. The Helper set contains 263 condition rows total.

| Condition type | Helper mission count | MissionID range | Resource description |
|---|---:|---|---|
| 44 | 51 | 23699–23749 | Play a named stage N times |
| 65 | 9 | 23750–23758 | Clear a named boss stage on Normal N times |

Type65 exact resource descriptions and matching map-list entries:

| MissionID | Mission description | Map-list resource | Basic/Normal map code |
|---:|---|---|---|
| 23750 | Boss Training | `map_list_bosstraining_unity.txt` | `80-02` |
| 23751 | Hellfire | `map_list_bossflameofhell_unity.txt` | `81-02` |
| 23752 | Abandoned Amusement Park / Toy Valley | `map_list_bosstoyvalley_unity.txt` | `82-02` |
| 23753 | Forgotten Angel Temple | `map_list_bossangeltemple_unity.txt` | `83-01` |
| 23754 | Frozen Mountain | `map_list_bossfrozenmountain_unity.txt` | `84-01` |
| 23755 | Sweet Forest | `map_list_bosshanselgretel_unity.txt` | `85-01` |
| 23756 | Snow Queen / Wind Valley | `map_list_bosssnowqueen_unity.txt` | `86-01` |
| 23757 | Abyss Demon Temple / Haru | `map_list_boss_haru_chaos_unity.txt` | `801-01` |
| 23758 | Re: Boss Training (Henry) | `map_list_boss_henry_training_unity.txt` | `800-01` |

For the first seven boss lists, the selected entry is explicitly labelled as the basic map; easy and strong/hard variants have separate codes. Haru's list labels 801-01 as the basic map and 801-02 as strong boss. Henry's list has only 800-01. The resource code notation is preserved here; numeric conversion into Server `MapNum` should be confirmed against the actual deployed map database before hardcoding.

## 2. Client Type44 event and evaluator

### Event emission

- Event record type is `0x2C` (44).
- One verified producer is inside function `0x141655E80`; it calls `0x140175D00` on an optional-like payload and passes the returned 32-bit value with event type44 to `0x1417237B0`.
- The common helper `0x1417237B0` performs game-mode filtering using Client global state around `+0x174`, then dispatches to the mission event manager `0x1417224E0`.
- This is consistent with a map-specific play event, but the optional payload's semantic name and exact equivalence to Server `PlayingMapNum` are not yet proven.

### Evaluator structure

- Type44 case in `0x14172DC30` resolves the condition object by ConditionNum through `0x141721900`.
- It filters nested child records through `0x14171C9E0`; the root child type is 1, with nested type31/type80 branches.
- One branch reads the current map/mode selector through `0x141956550`; another compares a value returned by `0x141732690` with nested child data.
- The exact nested child payload origin and numeric map value for each of the 51 Type44 missions remain unresolved. Do not infer map IDs from translated display names alone.

## 3. Client Type65 event and evaluator

### Event emission

- Event record type is `0x41` (65), value 1.
- Two verified producer functions are `0x141474D74` and `0x1414765BE`.
- Both gate emission using Client global state around `+0x174` and dispatch through `0x1417224E0`.
- The resource descriptions explicitly say Normal-difficulty boss clear, and the map-list crosswalk above identifies the basic/Normal map codes. The exact Client GameEndType/clear enum condition is not yet mapped to the Server's values.

### Evaluator structure

- Type65 uses nested child type1 and subconditions type31/type80.
- It also queries nested child types `0x9C` (156) and `0x9D` (157) through `0x14171C9E0`, with values obtained through `0x141732690`.
- This is more complex than a simple count increment; the child records encode additional matching conditions. Their exact source and semantics are not yet fully resolved.

## 4. Server result boundary and trust limitation

Relevant Server sources:
- `RoomServer/RoomServer.Packet/GameRoomEvent.cs`
- `RoomServer/RoomServer.Packet/GameRoomHandle.cs`
- `RoomServer/RoomServer.Structuring/NormalRoom.cs`
- `RoomServer/RoomServer.Holders/MapHolder.cs`

Verified Server facts:
- `NormalRoom` owns integer `MapNum`, `PlayingMapNum`, `GameMode`, `RoomKindID`, `RuleType`, and `isPlaying`.
- `GameRoomEvent.Execute_GameEnd` is the server result boundary; it calculates ranks, sends GameRoom result packets, and sends Individual Game Record updates.
- `GameRoomHandle.Handle_GameEndInfo` reads Client-supplied `GameEndType` (Int16) and `RaceDistance` (float) and assigns them directly to the account. No independent boss-clear validation is visible in this handler.
- `GameRoomEvent.Execute_GameEnd` treats GameEndType 1/2/5 as ranked finish states and 3/4 as nonfinish/failure-like states for ordinary modes, but these values originate from the Client request. They are not, by themselves, a trusted proof of boss completion.
- `RoomHolder.LoadRoomKindInfo` loads GameMode/Channel/PlayMode from existing `usp_getRoomKindID`; `MapHolder.LoadMapInfo` and `LoadMapRoomKind` load numeric map IDs from Server DB sources.

Implementation implications:
- Type44 play-count progress can likely be sourced from a Server-owned room-start/participation event, keyed by verified `PlayingMapNum`; do not count solely from a client mission event.
- Type65 needs a Server-verifiable boss-clear result. Current GameEndType is client-supplied, so using only `GameEndType == 1/2/5` would permit forged clear claims. The existing Server emulator does not yet expose an independently verified boss-clear signal in the inspected code.
- Do not implement either type by trusting client achievedPoint in the generic kind15 update path.

## 5. Exact next work

1. Trace the Client optional payload passed to `0x141655E80` and establish whether Type44 event value is the map code/MapNum.
2. Identify the nested child records for Type44 ConditionNums and cross-check their values against the 51 mission resource descriptions and Server MapNum data.
3. Trace the Client Type65 game-clear predicates to the precise difficulty and success fields; compare with the Server's room/GameMode/RuleType and result logic.
4. If no server-authoritative boss-clear signal exists, design one from server-side room/boss progression rather than trusting GameEndType.
5. Only then add Type44/65 server-owned progress updates and persist them through an existing verified mission progress write path.

Verification: static Client EXE disassembly, resource cross-reference in the research repo, and Server C# source inspection. No build, runtime, database, packet capture, or live Client test. No Type44/65 production source, opcode, SQL, or config change.


## 2026-12-15 addendum — Corun boss-energy state is client-fed, not an independent clear proof

A focused RoomServer dispatch/source cross-check was performed against the active R188607 branch:

- `RoomServer/RoomServer/AgentServer.cs` dispatches `eRoom_CORUN_MODE_SET_BOSS_ENERGY_REQ`, `eRoom_CORUN_MODE_DECREASE_BOSS_ENERGY_REQ`, and the object-boss set/decrease/increase requests to `GameModeHandle` methods. The R188607 inner translator contains corresponding entries, including raw 1236 -> logical 1928 (Set Boss Energy), raw 240 -> logical 1908 (Decrease Boss Energy), raw 906 -> logical 1502 (Set Object Boss Energy), raw 196 -> logical 2065 (Decrease Object Boss Energy), and raw 63 -> logical 1634 (Increase Object Boss Energy).
- `CorunMode_SetBossEnergy` reads two Int32s from the Client packet and assigns `room.CorunBossHP = num / corunModeDecreaseEnergyRatio`.
- `CorunMode_DecreaseBossEnergy` reads the damage Int32 from the Client packet and subtracts it from the current `room.CorunBossHP`, clamping at zero.
- Object-boss variants similarly accept Client-supplied initial HP and delta values and mutate the Server's in-memory `ObjectBoss` collection.
- `NormalRoom` has a `GameMode == 5 && CorunBossHP > 0` gate that blocks its goal-in path, but that gate consumes the above client-fed value; it is not an independently measured boss-clear condition.

**Security/evidence conclusion:** do not treat `CorunBossHP == 0`, object-boss HP reaching zero, or the resulting client-driven game-end flow as server-authoritative Type65 evidence. These handlers are a Corun-specific telemetry/control path. No direct join from the nine Helper Type65 missions to Corun mode or these opcodes has been established, so this finding must not be generalized to every Type65 mission.

The normal room end path still uses `GameRoomHandle.Handle_GameEndInfo`'s Client-supplied `GameEndType` and `RaceDistance`; `GameRoomEvent.Execute_GameEnd` then ranks players and sends Individual Game Record and reward packets. This does not close the Type65 clear/difficulty predicate.

No production source, opcode mapping/approval, SQL, or configuration changed. Verification is static Server source + R188607 Room translator inspection only; no build, runtime, DB, packet capture, or live Client test.

### Next

1. Trace the Client Type65 producer functions `0x141474D74` and `0x1414765BE` far enough to identify their actual success/difficulty predicates and whether they correspond to a Server-observable room transition.
2. Establish whether any Type65 map-list code joins to a Server `MapNum` and `GameMode` pair using deployed MapInfo/resource evidence; do not assume the `80-02`-style code is the numeric Server map ID.
3. Keep Type65 progress unimplemented until the Server can independently verify boss clear and Normal difficulty.


## 2026-12-15 addendum — Type65 producers narrowed to BossCtrl state checks

The exact Library executable `trgame_unpacked(1).exe` was materialized for this pass and its SHA-256 rechecked as `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4` (matches the established R188607 binary identity).

### Producer `0x1414763E0`

- This helper writes event DWORDs `65` and `1` and dispatches them through the shared Mission event manager at `0x1417224E0`.
- A verified caller at `0x1404E0E6A` is in a path containing the Client string `BossCtrl`; the same caller path references `boss_gauge_only_` at `0x141D09DB0` and passes values sourced from a BossCtrl-associated object/record into the helper.
- Within `0x1414763E0`, the helper validates a keyed record, queries the `boss_gauge_only_` property through `0x141460740`, invokes object methods at vtable offsets `+0x20` and `+0x30`, requires the latter to return `6`, and checks an additional DWORD condition (`[rsp+0x90] <= 0`) before emitting event (65,1).
- The caller also passes a state value from object offset `+0x254`; the helper compares a returned value against that argument. These are observed dataflow/branch conditions only. The exact field names, method meanings, difficulty encoding, and complete success predicate remain unassigned.

### Producer `0x141474B40`

- This is a second distinct Type65 producer and also emits (65,1) through `0x1417224E0`.
- Its path checks a Client-side object list for an eligible node whose DWORD at `+0x30` is `0xA0`, obtains two values through virtual methods, resolves a keyed ConditionGroup record, and reaches the event emission only on a branch where the caller-supplied difference in EDX is non-positive and the record validation path passes.
- Several callsites exist (including `0x140999DE9`, `0x1409A8D4C`, `0x140A875A3`, `0x140B4F2B6`, and `0x140B59DDE`). The caller-specific field semantics are not yet established.

### Updated conclusion

Type65 is now narrowed from a generic game-end notification to a Client-side event produced by BossCtrl/state-evaluation paths with additional ConditionGroup and boss-gauge checks. It is not yet proven which Server state transition corresponds to those Client checks, and the numeric map/difficulty join is still open. Do not equate the Client BossCtrl object with Server `NormalRoom.CorunBossHP` or `ObjectBoss`; the earlier Corun trust-boundary finding shows those Server values are client-fed, and no identity/dataflow bridge between the two implementations has been proven.

No production source, opcode mapping/approval, SQL, or configuration changed. Evidence class: Static Analysis of the SHA-verified R188607 Client EXE plus Server source validation. No build, runtime, DB, packet-capture, or live Client test.

### Next

1. Trace the BossCtrl-associated object fields and the methods called at vtable offsets `+0x20`, `+0x30`, and the property query `0x141460740`; resolve what the return value 6 and non-positive DWORD mean without guessing labels.
2. Trace the full producer-A caller contexts to distinguish boss/object defeat from generic score/delta updates.
3. Join Type65 mission's basic map codes to actual numeric Client map IDs and deployed Server MapInfo/RoomKind data; keep the difficulty condition separate from map identity.
4. Only implement a Server progress update when an independently verifiable Server room/boss transition matching these Client predicates is identified.


## 2026-12-15 correction — `0x141655E80` is a generic event adapter, not a dedicated Type44 producer

A direct re-disassembly of the SHA-verified EXE established that the earlier wording in Section 2 was too strong:

- Function `0x141655E80` copies its third argument (`R8D`) into `R12D` at entry. In its event-emission path it writes `R12D` as the event type DWORD and a separately derived value as the second DWORD, then dispatches through `0x1417224E0`.
- It calls `0x140175D00` at several points to derive optional/payload values, but this helper is used by the generic adapter for more than one event type. The presence of this call does not, by itself, identify Type44.
- A full static callsite scan found callers passing immediate event values 1, 2, 3, 4, 5, 6, 7, and 8. One dynamic caller at `0x140F55B13` passes `[rbp+0x80]` as the event type; that field's runtime value and semantic source have not yet been established. Another dynamic route through `0x141184130` was traced to callers passing 3 and 4.
- Therefore the earlier statement that `0x141655E80` is a verified Type44 producer is withdrawn. It is a generic event bridge capable of dispatching a supplied event type; no callsite supplying 44 has yet been proven in this pass.
- The optional payload value returned by `0x140175D00` remains a candidate payload source only when a Type44-specific caller is identified. Do not equate it with Server `PlayingMapNum` yet.

**Updated Type44 status:** Resource meaning remains 51 stage-play-count missions, but the exact Type44 emission callsite/value and its relation to map identity are still unverified. The next precise task is to resolve the dynamic field at caller `0x140F55B13` and exhaustively identify any caller supplying event type 44; then trace the corresponding optional payload source.

No production code or protocol mapping changed. Evidence: static disassembly of the SHA-verified Client EXE only.


## 2026-12-15 correction to the correction — exact Type44 emission path confirmed

The prior correction correctly identified `0x141655E80` as a multi-event routine, but incorrectly withdrew the Type44 path. A full function-range search located the dedicated internal Type44 branch:

- At `0x141656BC5`, the Client global state DWORD at `[state+0x248]` is accepted only when it equals `3` or `4` (the code subtracts 3 and accepts 0 or 1).
- The routine's R13 argument is an optional-like object. `0x140175D00` unwraps it: it returns 0 when the optional is disengaged, otherwise returns its encoded Int32 value from the object fields at offsets `+0`, `+8`, and `+0x10`.
- If the optional is engaged and its value equals `0x1388` (5000), the Type44-producing branch is skipped. The unwrapped value is also compared with `0x9C40` (40000); equality skips the event block.
- At `0x141656D5A–0x141656D75`, the routine calls `0x140175D00` on R13, moves the returned Int32 to R8D, sets EDX to `0x2C` (44), and calls `0x1417237B0`.
- `0x1417237B0` allocates an 8-byte event record, writes the event code from EDX at offset 0 and the payload from R8D at offset 4, then dispatches through `0x1417224E0`.

**Corrected status:** Type44 is definitively emitted by this internal path in `0x141655E80`, with payload equal to the unwrapped optional Int32, subject to the observed GameMode and sentinel exclusions. The previous addendum claiming no Type44 callsite was proven is superseded and withdrawn.

**Still unproven:** what the optional Int32 represents. The source path from the caller into R13 has not yet established that it is MapNum, map-list code, stage ID, or another value. Do not map it to Server `PlayingMapNum` until the caller's optional source and the Client/Server map identity are validated. GameMode numeric values 3/4 are observed Client-side values; their Server RoomKind mapping is not established here.

No production code, opcode mapping, SQL, or configuration changed. Evidence class: static disassembly of the SHA-verified Client EXE.


## 2026-12-15 Type65 producer-B refinement — distinguish ObjectBossEnergy from boss_gauge_only branch

A follow-up disassembly of the exact caller and helper corrected the earlier property attribution:

- Caller `0x1404E0D80–0x1404E0E89` first queries the BossCtrl property `ObjectBossEnergy` (string at `0x141D09C90`). It then queries `DecreaseObjectUserAttack` (string at `0x141D0A7D0`).
- When `DecreaseObjectUserAttack` is absent, it passes fields from the BossCtrl-associated object (offsets `+0x24C`, `+0x254`, `+0x260`) and a value from the associated record into helper `0x1414763E0`, which emits Type65 (value 1) after its internal checks.
- When `DecreaseObjectUserAttack` is present, the caller instead enters a separate branch that queries `boss_gauge_only_` (`0x141D09DB0`). That is not the Type65 helper-B path.
- Inside `0x1414763E0`, the property query through `0x141460740` uses the string `UseHealImage` (`0x141D09CA8`), not `boss_gauge_only_`. It then invokes vtable +0x20, calls `0x14150D740` with argument 4, compares the returned value against a caller-supplied DWORD, calls vtable +0x90, and requires vtable +0x30 to return 6 plus the additional DWORD <=0 condition before emitting (65,1).

**Correction:** withdraw the previous statement that helper `0x1414763E0` itself queries `boss_gauge_only_`. The evidence now supports a BossCtrl/ObjectBossEnergy caller branch with a UseHealImage child-property check; the separate boss_gauge_only_ branch is an alternate caller path. The exact semantics of UseHealImage, the virtual method return values, and the compared counters remain unresolved. This still does not establish a Server-side authoritative counterpart or prove the nine Helper Type65 mission resources map to this specific BossCtrl route.


## 2026-12-15 Type65 producer-A caller refinement — threshold-crossing inputs

Five caller contexts for `0x141474B40` were checked: `0x140999DE9`, `0x1409A8D4C`, `0x140A875A3`, `0x140B4F2B6`, and `0x140B59DDE`.

- These callers generally obtain a value through an object's virtual method at `+0x280`, subtract a caller-held threshold/value (e.g. EDI/EBP/R15D), and pass the resulting signed difference in EDX to `0x141474B40`; R8D is set to `-1` in the observed paths.
- In the first caller examined, global GameMode value 2 takes an alternate path through `0x140726410`; other modes take the difference calculation and call Type65 producer A.
- Producer A checks a Client object-list node with DWORD `+0x30 == 0xA0`, resolves a keyed ConditionGroup record, and reaches Type65 emission only when the supplied difference is non-positive and the record/object checks pass.

**Updated interpretation:** producer A is consistent with a generic threshold-crossing/condition event. It is not independently proven to mean boss death. Combined with producer B's ObjectBossEnergy/UseHealImage path, the Client has at least two distinct routes that can emit Type65=1. The shared event type alone is insufficient to conclude all nine Type65 Helper resource rows are driven by the same BossCtrl field or one Server boss-HP value.

Next: resolve the ConditionGroup key/record and the `+0x280` virtual method targets for each producer-A caller; separately establish which Helper Type65 resource rows use producer A versus producer B and whether the Server has an independent equivalent.


## 2026-12-15 Type44 PlayMapNum semantics and Server start-loading alignment

### Client evidence

- The Type44 path is inside `CTRNetPlayManager::startLoading` (identified by the Client log source string at `0x141F56318` and format string `Loading.%s:RoomMapNum=%d PlayMapNum=%d RoomKind=%s` at `0x141F56340`). The log arguments distinguish the manager's RoomMapNum field from the optional value supplied to the function as PlayMapNum.
- The optional R13 object is unwrapped by `0x140175D00`; that Int32 is logged as PlayMapNum. The internal Type44 path at `0x141656D5A–0x141656D75` passes event code 44 and this PlayMapNum value to `0x1417237B0`, which builds an 8-byte [DWORD type=44, DWORD value] record and dispatches it via `0x1417224E0`.
- The Type44 branch requires Client global GameMode `[state+0x248]` to be 3 or 4. It skips the event when an engaged optional equals 5000 (`0x1388`) or the unwrapped value equals 40000 (`0x9C40`).
- The Type44 evaluator path at `0x14172F4C5` uses the event value as an Int32 key in an ordered map via `0x141721900` (tree comparison against DWORD key at node +0x20; returns node value at +0x28). It then resolves nested condition data and child condition types including 31/80. This confirms the event value is a map-key-like PlayMapNum, not an achieved-point count.

### Server alignment and trust boundary

- `RoomServer/RoomServer.Packet/RoomServerHandle.cs::Handle_StartLoading` reads the request body as Int32 map, byte loadingFlag, Int32 randseed. It sets `room.PlayingMapNum = num`, calls `room.BonusStageSelect(randseed)` (which may replace PlayingMapNum with a server-selected BonusStageMapInfo.MapNum), then broadcasts `new GameRoom_StartLoading(room.PlayingMapNum, randseed, loadingFlag)`.
- `RoomServer/RoomServer.Packet.Send/GameRoom_StartLoading.cs` serializes mapid first, then randseed, flag, and an empty list count. Therefore the final `room.PlayingMapNum` after BonusStageSelect is the map ID sent back to the Client's start-loading flow and is the strongest existing Server-side counterpart to Client PlayMapNum.
- `NormalRoom.PressStartGame` sets `room.MapNum` from the room master's start-count request. However, `Handle_StartLoading` accepts a separate client-supplied `num`; unknown MapNum falls back to a default MapInfo and continues, and a RoomKind/map mismatch only logs a warning and continues. There is no check that the requested num equals the room's selected MapNum or an explicitly allowed override. The handler also has no start-loading generation/deduplication guard before setting `isPlaying=true` and re-running the transition.
- Consequently, `PlayingMapNum` is the exact ACK value, but its pre-BonusStageSelect source is still client-controlled. Do not use it for authoritative mission progress until the request is validated against the server-selected room map or a proven allowed override, and the start transition is made idempotent.
- The Client event is raised in `CTRNetPlayManager::startLoading`, i.e. the loading transition, not the later GameEnd path. Candidate Server integration point is after final map selection in `Handle_StartLoading` and before the ACK broadcast, updating each participating user's Type44 progress once for that room-start generation. This is a design candidate, not implemented.

### Mission update integration constraint

- `AgentServer/AgentServer.Holders/MissionHolder.cs::UpdateByCondition` for mission kind 15 accepts server-provided condition values and persists them via `mission_ConditionUpdateAchievedPoints`; Type154 has a special authoritative override, but Type44 does not. A Type44 implementation must first resolve the matching mission/condition rows from the 51 Type44 resource entries, check PlayMapNum membership, and compute the new achieved point (the map ID itself must not be passed as achievedPoint).
- RoomServer and AgentServer are separate projects/processes. Current `Handle_StartLoading` does not call `MissionHolder.UpdateByCondition`; a safe implementation needs an internal RoomServer→AgentServer event/message for the participating users, plus room-generation idempotency. Do not add a direct project dependency or reuse an unrelated packet.

**Status:** Type44 event payload is now mapped to Client PlayMapNum and a concrete Server start-loading candidate. Still unresolved: numeric Client GameMode 3/4 ↔ Server RoomKind/GameMode mapping; all 51 resource map-list values ↔ deployed MapInfo/MapRoomKinds; exact duplicate/restart semantics; and a safe internal AgentServer update message. No production code changed.


## 2026-12-15 resource crosswalk — exact Type44 and Type65 MapNum values

Resource files were re-read from `Vaelith7K/TalesRunner-R188607-Server-Research` main at commit `3b0f4718fc57ba9b1a8ab00085fc4f95aa56654f`:

- `script/mission/essenmissionconditiongroup.txt` blob `153ac214aa96134edf33c6b3d32bf4758f303804` (EUC-KR/legacy text; fetched as base64 and decoded for this analysis)
- `script/mission/essenmissionconditiongrouplist.txt` blob `63760bde61c1836a1bbe0880357c5fddbc4286bb`
- `script/mission/levelmission/essenmissionstepinfo.txt` blob `fabc22506918cc9015439e2a7cd5a8342c28642d`
- `script/mission/levelmission/essencollectionhelpermissioninfo.txt` blob `5f115adf89abef74c815b5898b1a74f920f99857`

The 51 Type44 Helper missions (23699–23749) each resolve to a distinct condition group with a Type1 row whose `fdGoalPoint` is the numeric map key, a Type0 connector row, and a Type44 row with `fdOperatorType=2`, `fdGoalPoint=2100000000`, `fdAccumulative=true`. All 51 Type1 MapNum values were found in the fetched `map_list_*` resource files (18 common normal/easy/relay/crowd/olympic/ticket/single-challenge lists). The Client Type44 evaluator uses the emitted PlayMapNum as an Int32 key in its map lookup, so the resource Type1 goal and event value are the same map identity.

| MissionNum | Type1 GoalPoint (MapNum) |
|---:|---:|
| 23699 | 701 |
| 23700 | 5035 |
| 23701 | 1606 |
| 23702 | 1202 |
| 23703 | 1201 |
| 23704 | 801 |
| 23705 | 601 |
| 23706 | 502 |
| 23707 | 401 |
| 23708 | 302 |
| 23709 | 151 |
| 23710 | 1204 |
| 23711 | 101 |
| 23712 | 1401 |
| 23713 | 1601 |
| 23714 | 1605 |
| 23715 | 1610 |
| 23716 | 10045 |
| 23717 | 5182 |
| 23718 | 5148 |
| 23719 | 10002 |
| 23720 | 10001 |
| 23721 | 5025 |
| 23722 | 5018 |
| 23723 | 5016 |
| 23724 | 5014 |
| 23725 | 10020 |
| 23726 | 5159 |
| 23727 | 5132 |
| 23728 | 5160 |
| 23729 | 1611 |
| 23730 | 5181 |
| 23731 | 5189 |
| 23732 | 5200 |
| 23733 | 4121 |
| 23734 | 4111 |
| 23735 | 4113 |
| 23736 | 4115 |
| 23737 | 753 |
| 23738 | 917 |
| 23739 | 4125 |
| 23740 | 5191 |
| 23741 | 5187 |
| 23742 | 5128 |
| 23743 | 5131 |
| 23744 | 10033 |
| 23745 | 10032 |
| 23746 | 5150 |
| 23747 | 5194 |
| 23748 | 5145 |
| 23749 | 5149 |

The nine Type65 Helper missions (23750–23758) likewise have a Type1 row with the numeric MapNum and a Type65 row with `fdOperatorType=2`, `fdGoalPoint=2100000000`, `fdAccumulative=true`. Their map IDs exactly match the `# 기본맵` (base map) entries in the named boss map-list resources; the mission descriptions specify Normal difficulty. This establishes the exact map/difficulty selection by MapNum, not by trusting Client GameEndType.

| MissionNum | Type1 GoalPoint (MapNum) | Resource map-list file | Base-map evidence |
|---:|---:|---|---|
| 23750 | 8002 | `map_list_bosstraining_unity.txt` | `# 기본맵` |
| 23751 | 8102 | `map_list_bossflameofhell_unity.txt` | `# 기본맵` |
| 23752 | 8202 | `map_list_bosstoyvalley_unity.txt` | `# 기본맵` |
| 23753 | 8301 | `map_list_bossangeltemple_unity.txt` | `# 기본맵` |
| 23754 | 8401 | `map_list_bossfrozenmountain_unity.txt` | `# 기본맵` |
| 23755 | 8501 | `map_list_bosshanselgretel_unity.txt` | `# 기본맵` |
| 23756 | 8601 | `map_list_bosssnowqueen_unity.txt` | `# 기본맵` |
| 23757 | 80101 | `map_list_boss_haru_chaos_unity.txt` | `# 기본맵` |
| 23758 | 80001 | `map_list_boss_henry_training_unity.txt` | `# 기본맵` |

The step-info resource gives the per-mission thresholds for these Helper missions as 1, 5, and 10. Type44 is therefore a per-map accumulated play-count condition. Type65 is a per-map accumulated boss-condition count, but its authoritative Server-side boss-clear signal remains unresolved.

**Server join:** RoomServer uses `MapHolder.MapInfos` keyed by Int32 MapNum and `MapHolder.MapRoomKinds[room.RoomKindID]` to validate map membership. The resource MapNum values can therefore be joined directly to the Server's numeric MapInfo key, but the deployed DB rows are not present in this repository snapshot; do not claim every row exists in the live DB until checked.


## 2026-12-15 Map selection validation audit — current Server trusts requested MapNum

A direct review of `RoomServer/RoomServer.Holders/MapHolder.cs`, `RoomServer/RoomServer.Structuring.Room/RoomKindInfo.cs`, `NormalRoom.PressStartGame`, and `RoomServerHandle.Handle_StartLoading` found:

- `MapHolder.MapInfos` is keyed by Int32 `fdMapNum` loaded by `usp_getMapInfo`.
- `MapHolder.MapRoomKinds` is keyed by `fdRoomKindID` and loaded from `essenmapnumbyroomkind(fdRoomKindID, fdMapNum)`.
- `MapHolder.ResolveChangeMap(roomKindId, requested, current)` immediately returns `requested` when `requested > 0`; it does not verify that the requested map is in `MapRoomKinds[roomKindId]`.
- `Handle_StartLoading` uses the client-supplied `num`. If MapInfo is missing it falls back to a default MapInfo and continues. If the map is not in the RoomKind allowlist, it logs a warning and continues; it does not reject the transition.
- `RoomKindInfo.GameMode` is copied directly to `NormalRoom.GameMode`. Server mode 3 has an explicit Relay branch (20-player/RelayPosList); mode 4 falls through the default 8-player setup. No authoritative Client GameMode 3/4 ↔ Server RoomKind/GameMode mapping is available in this repo snapshot.

**Implication:** neither `room.MapNum` nor the current `room.PlayingMapNum` is fully server-authoritative under the current validation path. For mission progress, a minimum guard must require a real MapInfo row and explicit membership in `MapRoomKinds[room.RoomKindID]`; a stronger guard must also validate the actual PlayMapNum against the room-selected map or a server-computed allowed override. Do not change map-selection behavior broadly without runtime evidence, because Client explicitly distinguishes RoomMapNum from PlayMapNum and bonus selection can override the final PlayingMapNum.

The 51 Type44 / 9 Type65 resource crosswalk is still valid; this finding narrows the remaining blocker to Server map-selection validation and RoomKind/GameMode join.
