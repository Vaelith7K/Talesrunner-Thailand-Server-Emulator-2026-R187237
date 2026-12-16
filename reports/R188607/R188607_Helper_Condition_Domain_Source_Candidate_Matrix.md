# R188607 Helper Condition Domain Source Candidate Matrix

Date: 2026-12-15  
Client: R188607  
Server branch: `work/r187237-room-inner-opcode-compat`  
Research resources: `Vaelith7K/TalesRunner-R188607-Server-Research` main @ `3b0f4718fc57ba9b1a8ab00085fc4f95aa56654f`

## Purpose

This matrix records the Server-side domain owners/candidates identified for Helper condition types after the complete AgentServer Packet Handler sweep. It does not authorize progress updates or Reward Step grants. A candidate source must still be joined to the exact Client evaluator formula, validated against the right mission/condition row, and made idempotent before implementation.

## Evidence tiers

- **Existing authoritative state candidate**: a Server-owned or Server-recomputed value exists in the inspected source; exact Helper type semantics/formula may still need confirmation.
- **Server success-event candidate**: the Server has a success handler or DB operation for the domain, but its procedure internals or the exact Helper mapping is opaque.
- **Partial / needs trust review**: relevant state exists but contains Client-fed inputs, lacks a required dimension, or has no safe event bridge.
- **Unavailable in inspected scope**: no usable Server source/bridge was found in the inspected files. This is not a repository-wide proof of absence.

## Condition family matrix

| Type | Helper Mission(s) | Resource objective | Existing Server source/candidate | Assessment / blocker |
|---:|---|---|---|---|
| 2 | 23759–23762 | Anubis Hard/Hell and two S-rank survival clears | RoomServer Assault/Siege room state and end-result path | **Partial / needs trust review.** Assault HP/energy/object updates include Client-fed values; no independently verified clear predicate is established. |
| 16 | 23697 | Shock/electrocution count | No direct AgentServer mission-progress event found in the 64-file Packet sweep | **Unavailable in inspected scope.** Need the actual RoomServer-owned gameplay event, not Client UpdateMission values. |
| 17 | 23696 | Stun count | Same as Type16 | **Unavailable in inspected scope.** |
| 22 | 23787, 23794 | Occupation War reward / Angler's Rod ownership group | Legacy `ConditionDBCheck` includes Type22; goal values 60203 and 77667 respectively | **Existing DB-check candidate only.** Stored procedure body unavailable; this check is called from legacy CompleteMission, not Reward Step. |
| 26 | 23792 | Add configured number of friends | Legacy `ConditionDBCheck` includes Type26 | **Existing DB-check candidate only.** Procedure body and exact count semantics unavailable; no Reward Step claim-time check proven. |
| 34 | 23695 | Landing-dash success count | No direct AgentServer mission-progress event found | **Unavailable in inspected scope.** Requires trusted RoomServer action counter. |
| 39 | 23768 | Farm crop harvest count | AgentServer FarmHandle covers farm map/items/exchange, but no crop-harvest success handler was identified in the inspected AgentServer files. `UpdateMiscellaneous` exposes a harvestCount parameter but no inspected callsite passes a nonzero value. | **Unavailable in inspected AgentServer scope.** Continue RoomServer farm/action path and deployed Farm procedure audit. |
| 44 | 23699–23749 | Per-map stage-play count | Client emits Type44 at startLoading with PlayMapNum; Server candidate is final `NormalRoom.PlayingMapNum` after BonusStageSelect | **Partial.** StartLoading currently accepts a Client-selected map and may continue on MapInfo/RoomKind mismatch; needs fail-closed map validation, GameMode join, room-generation idempotency, and RoomServer→AgentServer bridge. |
| 51 | 23787, 23794 | Companion event/count row for the Type22 objective groups | Legacy `ConditionDBCheck` includes Type51 | **Existing DB-check candidate only.** SQL body unavailable; not a Reward Step claim-time validator. |
| 54 | 23692, 23763 | Character creation / running-level objective groups | Account level and character state exist in AgentServer | **Partial.** No Helper Type54 evaluator-to-Server-field mapping has been proven; do not infer from labels alone. |
| 60 | 23698 | Rage activation count | No direct AgentServer mission-progress event found | **Unavailable in inspected scope.** Requires trusted gameplay event/counter. |
| 63 | 23786 | Play with at least three guild members | RoomServer game-room participant list and game-end boundary exist | **Partial.** Need authoritative guild membership snapshot at room start/result and idempotent room completion event; no AgentServer bridge found. |
| 65 | 23750–23758 | Normal boss-stage clear count | Client BossCtrl producers; Server game-end and Assault/Corun HP state | **Partial / blocked.** GameEndType and relevant boss HP updates are Client-fed; no independent Server boss-clear predicate. |
| 71 | 23766 | Cumulative login time | Account session lifecycle exists | **Unavailable as a durable progress source in inspected scope.** No proven accumulated-login-time writer/query was identified. |
| 79 | 23694, 23786 | Any-map play count / guild-member play condition | RoomServer game-end boundary and room participants | **Partial.** No safe event bridge or deduplication identity to AgentServer; Type79's second row also needs guild membership validation. |
| 84 | 23767 | Daily mission clear count | Mission.Handle_CompleteMission updates DailyMission state for kind3 | **Partial.** Helper mission is kind15; no proven persisted daily-completion aggregate mapped to Type84. |
| 103 | 23764 | Farm level | FarmHandle reads/writes `tblUserFarmInfo.fdFarmExp` via EnsureFarmExp | **Partial.** Farm EXP is not itself proven to equal Farm level; level formula/config and claim-time query need confirmation. |
| 119 | 23793 | Fish acquisition count | FishingHandle.Handle_MiniGameFishing calls `usp_Fishing_Success` after validating its success branch | **Server success-event candidate.** SQL body and exact acquisition counter are opaque; no Helper progress bridge exists. |
| 128 | 23770 | Alchemy craft count | Successful AlchemistMix calls `UpdateMiscellaneous(... alchemistCount:1)` | **Server success-event candidate.** Existing miscellaneous counter is separate from Helper progress; procedure/record semantics need confirmation. |
| 129 | 23772 | Upgrade owned Alchemy item count | Successful AlchemistEnchantGrade calls `UpdateMiscellaneous(... alchemistCount:1)` and optionally sclassCount | **Server success-event candidate, semantics uncertain.** The Client objective says upgrade; map exact Client predicate to enchant/upgrade success before reuse. |
| 130 | 23771 | Alchemy disassembly count | AlchemistDisjoint has a success/ACK path via `usp_alchemist_disjoint_new` | **Server success-event candidate.** No UpdateMiscellaneous counter is visibly written by this handler; procedure body opaque. |
| 139 | 23790 | Play with couple count | CoupleInfo exists; RoomServer game-room participants exist | **Partial.** No verified room-result bridge combining couple identity with both participating accounts. |
| 146 | 23788 | Airship fishing count | FishingHandle has a server-checked mini-game success path and `usp_Fishing_Success` | **Partial.** Airship map/mode predicate and the Client Type146 event source are not joined to this handler. |
| 148 | 23765 | Collection points reached | LobbyHandle.RefreshCollectionProgress recomputes owned collection points from owned items/rank data and persists `UserItemCollection.fdPoint` | **Existing authoritative state candidate.** Revalidate exact Client Type148 read source and claim-time query; do not use monthly collection points or UserPoint2904 instead. |
| 150 | 23789 | Couple level reached | CoupleHandle.UpdateCoupleInfo reads CoupleLevel from `usp_coupleUpdateCoupleInfo` | **Existing state candidate.** Procedure body unavailable; re-read/refresh semantics and Client formula need confirmation. |
| 151 | 23791 | Couple points reached | Same procedure returns CouplePoint | **Existing state candidate.** Procedure body unavailable; exact point scale/ownership relation needs confirmation. |
| 152/153 | 23773–23785 | Character stat thresholds | Type152 is strongly supported as a stat selector; Type153 is the paired current-stat evaluator. Server Account charAbilityAttr plus StatSystem active bonuses are available | **Strong candidate, formula incomplete.** `Account.getAttr` excludes the separately-added StatSystem bonus path used by `encodeUserCharAttr`; missions23781–23784 explicitly exclude StatSystem. Must reproduce exact Client source/rounding and bonus inclusion. |
| 154 | 23693 | Run distance threshold | `usp_IndividualRecordGetGame.fdDistance / 100` | **Narrow source guard exists.** Persisted distance originates from Client-fed RaceDistance; direct achievedPoint forgery is blocked but distance is not independently measured. |
| 155 | 23769 | Acquire configured number of titles | Client Type155 enumerates EmblemInfo metadata and counts rows whose `fdHiddenRank` key resolves to a linked condition object passing recursive predicate `0x140CB7B10`; Helper group description is `칭호 %d개 획득` (“Acquire %d titles”). Server `AcquireEmblem_ACK` is only a serializer; legacy User Info List ACK is a fixed placeholder. | **Unavailable / semantic join open.** The Client evaluator is a filtered metadata-condition count, not proven owned-title inventory. Secondary `CClientItemList` tree is not proven per-user ownership; predicate account-state dependencies and SQL ownership read model remain unknown. |

## Specific Server source observations

### Collection points (Type148)

`LobbyHandle.RefreshCollectionProgress` derives collection points from:
- `tblavataruser` ownership,
- `essenitem_collectionrenewal_itemlist` with `fdUse=1`,
- `essenitem_collectionrenewal_itemrank.fdPoint`,
- per-item `fdBonusPoint`.

It writes the derived total to `UserItemCollection.fdPoint`. This is a much stronger source candidate for Type148 than the monthly collection points table. The source method is called from Collection UI/progress handling, so a Reward Step claim must explicitly refresh/recompute or safely read the same total rather than trust stale Client mission progress.

### Title / Emblem count (Type155)

- R188607 Helper resources contain exactly one Type155 condition: Mission23769 / Group13360 / Condition62333. Group description: `칭호 %d개 획득` (“Acquire %d titles”).
- Client Type155 walks EmblemInfo metadata, joins each record's `fdHiddenRank` field to the secondary `CClientItemList +0x20` tree, and counts rows whose linked condition object passes recursive predicate `0x140CB7B10`.
- The objective label is acquisition-oriented, but the proven Client formula is a filtered EmblemInfo metadata count. Quote-aware parsing shows EmblemInfo row1 has numeric `fdHiddenRank=7538` (not 1) and `fdItemNum=7526`. ItemEX loader `0x140CC3430` populates the secondary `CClientItemList +0x20` tree by `fdNum`; ItemEX row7538 exists and maps to VirtualItemDesc10877 / SupplyItemDesc10727 (`fdHasExpireTime=false`, `fdCount=1`). The referenced supply ItemDesc10727 has `fdType=3`, consistent with but not proof of the enumerator's type-3 condition branch. Base ItemDesc loading uses a separate `CClientItemList +0x60` tree. The predicate is now confirmed to consult ItemEX-keyed item/account-state structures: condition-type/key records feed `0x141288B00`, which checks a per-type record count (`+0x1A > 0`) or two keyed fallback trees (`+0xE78` / `+0xE88`). The condition-type enum, count semantics, fallback-tree meanings, and type-3 `+0xB0` attachment remain unmapped, so this is still not proof of owned-title state.
- The separate raw1778 acquisition-user-list ACK collection is not proven to feed Type155. Current/legacy `usp_emblem_AcquireEmblem` calls do not establish a queryable ownership count; actual SQL definitions and table schema are unavailable.
- Keep Type155 blocked from authoritative Server progress until the condition predicate's data owner and the durable user-owned title source are proven. Detailed trace: `R188607_Type155_Recursive_Condition_Predicate_Trace.md`.

### Couple level/points (Types150/151)

`CoupleHandle.UpdateCoupleInfo` calls `usp_coupleUpdateCoupleInfo` and populates `Account.CoupleInfo.CoupleLevel` and `CouplePoint` (among other fields). This proves the Server has a refreshable couple-state source, but not the SQL's calculation or whether the cached fields are fresh at Reward Step claim time. Use a claim-time DB read or a verified refresh path, not Client-supplied achievedPoint.

### Alchemy/fishing (Types119,128–130,146)

- AlchemistMix and AlchemistEnchantGrade have Server success paths and call `usp_IndividualRecordUpdateMiscellaneous` through `UpdateMiscellaneous`. That record is not automatically Helper progress and its SQL body is unavailable.
- AlchemistDisjoint has a Server success path through `usp_alchemist_disjoint_new`, but the inspected handler does not update the miscellaneous counter.
- Fishing mini-game success is checked against `User.RandomFish`, selected rod/bait state, and Server-side result selection before `usp_Fishing_Success`; procedure internals are unavailable. Type119 acquisition count and Type146 airship-specific filtering are not yet proven to share this exact event.

## Architecture consequence

The condition types should not all be routed through one generic Client UpdateMission packet. The next implementation design should use domain-owned Server events/read models:
- RoomServer game/session events for map play, room completion, guild/couple participants, and gameplay counters.
- AgentServer domain success events for Alchemy and fishing.
- Claim-time authoritative read/recompute for collection points, couple stats, character stats, and title ownership.
- A durable event idempotency key per domain event, followed by a separate atomic Helper Step claim key `(fdUserNum, fdMissionNum, fdMissionStep)`.

The current complete AgentServer Packet sweep found no existing direct `MissionHolder.UpdateByCondition` event bridge outside `Mission.Handle_UpdateMission`. Any future cross-process event bridge must be designed explicitly and must not create a direct RoomServer→AgentServer project dependency or reuse an unrelated client packet.

## Verification boundary

- GitHub source inspection and research-resource joins only.
- No SQL procedure bodies were available for the opaque procedures noted above.
- No production C#, opcode, SQL, migration, or configuration change.
- No database execution, Release build, runtime, packet capture, or Live Client verification.
