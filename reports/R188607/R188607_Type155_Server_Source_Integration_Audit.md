# R188607 Type155 — Server Source Integration Audit

Date: 2026-12-22  
Branch: `work/r187237-room-inner-opcode-compat`  
Target Client: R188607  
Client binary: `trgame_unpacked(1).exe`  
SHA-256: `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`

## Purpose

Revalidate the current GitHub branch's actual Server integration state against the existing Type155 Client reverse-engineering conclusions. This is a source audit, not a claim that Type155 is implemented or runtime-validated.

## 1. Current source state

### 1.1 ItemDescEx relation data is loaded, but the Client descriptor graph is not reconstructed here

Current file: `AgentServer/AgentServer.Holders/ItemHolder.cs`  
Blob at audit time: `b1cc9daa5abbe9496b97ea5e4947e3241163923c`

Observed:

- `ItemDescExRelationData` retains all six R188607 columns: `fdNum`, `fdVirtualItemDescNum`, `fdSupplyItemDescNum`, `fdHasExpireTime`, `fdExpireMinute`, and `fdCount`.
- `LoadItemInfo()` invokes `LoadItemDescExRelations()` after the existing `usp_getItemDescNum` read.
- `LoadItemDescExRelations()` reads the six columns from `tblAvatarItemDescEx`, groups every row by `fdNum`, and preserves multiple rows per parent key.
- The loader explicitly does not choose a first relation, construct a Type-3 `+0xB0` link, construct Type-4 child vectors, or evaluate ownership. It only retains the raw relation rows in `ItemDescExRelationsByItemDescNum`.
- Failure clears the partially loaded collection and leaves `ItemDescExRelationsLoaded=false`.

Conclusion: the existing relation-loader commits provide a safe raw data foundation, but they are not a Type155 evaluator or a completed Client ItemDesc graph implementation. Do not treat `ItemDescExRelationsLoaded=true` as proof that Type155 can be calculated.

### 1.2 Per-character Avatar Item repository exists as a read path

Current file: `AgentServer/AgentServer.Database/CharacterAvatarItemRepository.cs`  
Blob at audit time: `df21911cf4bbe9d859194c0933b28df33e8d0c92`

Observed:

- `LoadCharacterAvatarItems(userNum, character, position)` calls `usp_getCharacterAvatarItem` with the user, character and position arguments.
- It maps the result columns into `NetItemInfo`, including ItemDescNum, character, position, kind, count, expiry, and using state.
- Rows are grouped by character in the returned dictionary.

Conclusion: this is a reusable inventory read boundary consistent with the Client's character-scoped Avatar cache. The procedure body and its live R188607 result contract are not included in this source file, and this repository method alone does not implement the recursive Type155 candidate/reverse-parent logic or the PC Room/Membership fallback maps.

### 1.3 Mission kind-15 progress still trusts submitted values for Type155

Current file: `AgentServer/AgentServer.Holders/MissionHolder.cs`  
Blob at audit time: `88b0363819fb4b523697817df02d2f10dd767a29`

Observed in `UpdateByCondition`:

- Kinds 2, 3, 11 and 15 share a persistence path.
- For kind 15, the only special recomputation branch shown is for condition definitions whose type is 154.
- Type154 obtains Individual Game Record distance and fails closed if that authoritative read fails.
- For other kind-15 condition types, including Type155, the code takes the supplied `condition.Value` as `achievedPoint`, then passes the values to `mission_ConditionUpdateAchievedPoints`.
- The code first requires the mission to exist in the selected per-user mission collection and its `MissionKind` to match.

Conclusion: the existing kind-15 path is not authoritative for Type155. The current Client predicate must be reconstructed server-side before accepting a client-reported Type155 point as trusted progress. This audit does not establish whether the active database actually registers mission 23769 / condition 62333 as kind 15; that remains a live-data question.

## 2. Integration gap matrix

| Type155 requirement | Current source evidence | Status |
|---|---|---|
| Base ItemDesc metadata | Existing `usp_getItemDescNum` load into ItemDataFromDatabase | Existing general loader; complete Type155 field/graph parity not established |
| ItemDescEx six-column relation rows | Raw relation loader in ItemHolder | Loaded, not materialized into Client graph |
| Type-3 +0xB0 / reverse-parent +0xB8 semantics | Client disassembly reports | Client behavior known; Server graph builder not established |
| Type-4 +0xD0 child vector and +0x56 gate | Client disassembly reports | Server graph builder/evaluator not established |
| Character-scoped Avatar cache | CharacterAvatarItemRepository | Read helper exists; exact procedure contract needs active DB verification |
| PC Room fallback map (+0xE78) | Client ACK callback known, callback body unresolved | No grounded Server producer/serializer |
| Membership fallback map (+0xE88) | Client ACK callback known, callback body unresolved | No grounded Server producer/serializer |
| Auxiliary global map path | Client map branch associated with EndGameBonus loader; full semantic ownership incomplete | Not safe to implement from current evidence |
| Type155 kind-15 authoritative recomputation | MissionHolder only special-cases Type154 | Missing |

## 3. Why no production patch was made

The existing source proves the presence of raw ItemDescEx rows and a character-scoped Avatar inventory read helper, but it does not yet provide enough information to implement the complete Client predicate safely.

In particular, the unresolved Client callbacks for RawWire 6 PC Room and RawWire 430 Membership are not optional if those fallback branches can contribute to the predicate. Implementing only the inventory branch would silently undercount or miscount Type155. Guessing their payloads from `MachineKeepItem`, generic storage rows, or opcode names would cross an evidence boundary.

The Type-3 relation direction and reverse-parent candidate identity must also be preserved. `fdSupplyItemDescNum` must not be substituted for the candidate ItemDescNum passed to the Client's character-aware Avatar cache path.

## 4. Next research sequence

1. Resolve the concrete callback targets for the Client objects at `[client+0x6610]` and `[client+0x6618]`, including their construction/registration paths and lifecycle.
2. Trace the Client request senders corresponding to RawWire 6 and RawWire 430, not just their ACK parsers. Establish request body, request timing, and whether the server should proactively send the data.
3. Identify the exact Client structures populated by the callback methods and prove whether they are the predicate's `+0xE78` and `+0xE88` maps.
4. Verify the live R188607 database definitions and rows for the relevant source data and the stored procedure `usp_getCharacterAvatarItem`. Do not use historical 2021 schema as authority.
5. Reconstruct the Base ItemDesc / ItemDescEx graph with the proven Client relation rules, then implement the recursive predicate only after all required branches have authoritative inputs.
6. Integrate Type155 recomputation at the kind-15 update boundary with fail-closed behavior when required source data is unavailable. Preserve Type154 behavior and other mission types.
7. Build and run focused tests; runtime Client verification is still required before claiming parity.

## 5. Verification boundary

- GitHub source files were fetched from the target branch and their blob SHAs recorded above.
- The uploaded Client binary was re-hashed in the current analysis environment; SHA-256 matched the recorded R188607 binary.
- Static disassembly and source inspection only.
- No active database connection or stored-procedure body was available in this audit.
- No C# source was changed, no SQL was changed, no build was run, and no live Client/server test was performed.

This report is an integration-state audit, not an implementation-complete claim.


## 6. 2026-12-22 receiver crosswalk update (supersedes callback TODOs above)

The callback targets and raw-wire receiver bodies listed as unresolved in the earlier next-work sequence have now been traced in the R188607 Client executable. Do not continue from those TODOs as though the callback mapping were still unknown.

- Raw 6 `eServer_GET_PCROOMITEM_INFO`: parser `0x1406C7D47`; filtered DWORD keys are passed through `CTRNetEventHandler` vtable slot `+0x338` to `0x1415D04C0`, which replaces the Type155 context set at `+0xE78`.
- Raw 430 `eServer_GET_MEMBERSHIPITEM_INFO`: parser `0x1406C7EB9`; filtered DWORD keys are passed through vtable slot `+0x350` to `0x1415D0530`, which replaces the set at `+0xE88`.
- Raw 1601 `eServer_REMOVE_MEMBERSHIPITEM_INFO`: parser `0x1406C7F94`; filtered DWORD keys are passed through vtable slot `+0x358` to `0x1415D06D0`, which removes keys from `+0xE88`.
- The one-byte callback previously associated with Membership is raw 434, `eRoom_SURVIVAL_RANDOM_GAMEOVER_RACE_LENGTH_FAILED_ACK`, and uses a different object at `[client+0x6618]`. It is unrelated to Type155 fallback sets.

The receiver vtable at `0x141F51F08` is RTTI-confirmed as `CTRNetEventHandler`. Full packet layout, selectors, filters, and current Server zero-record placeholder parity are documented in [R188607_Type155_Fallback_Packet_Receiver_Crosswalk_20261222.md](R188607_Type155_Fallback_Packet_Receiver_Crosswalk_20261222.md).

**Remaining blocker:** authoritative active R188607 DB/source for the PC Room and Membership item keys, plus the server send lifecycle. The Client receiver contract is no longer the blocker. The production implementation remains intentionally untouched until these sources are proven.


## 7. Emblem candidate catalog and Type-3 key-flow update (2026-12-22)

The active R188607 database's owner-verified `usp_emblem_GetEmblemInfo()` is the Emblem candidate catalog source. It returns the catalog from `tblEmblemInfo` with `GameDataEmblemIssue` data. Emblem 155 has `fdItemNum=41013`; `fdHiddenRank=1` is a separate field and must not be used as the candidate key. The matching ItemDescEx row is `41013,76183,76177,0,0,100` (fdNum, virtual, supply, expiry flag, expiry minutes, count).

Direct Client parser tracing establishes the conditional Type-3 path: the first ItemDescEx key resolves the parent descriptor (fdNum 41013), the second resolves the related descriptor (fdVirtualItemDescNum 76183), and the non-Type-4 branch links parent +0xB0 to the related descriptor while adding the original parent to the related descriptor's reverse-parent vector. The reverse-parent candidate retains its original ItemNum at +0x1C, which is passed to the Avatar-cache leaf. Thus, **if Base ItemDesc 41013 is Type-3**, the normal Avatar inventory candidate key is 41013, not the separate supply value 76177. The active Base ItemDesc type row for 41013 has not yet been supplied, so this remains conditional rather than a confirmed Emblem-155 runtime branch.

The current Server still has no EmblemInfo catalog loader: `MissionHolder.LoadMissionDataInfo()` does not load it, and `ItemHolder.LoadItemInfo()` only loads Base ItemDesc, raw ItemDescEx relations, and Farm data. The bounded next implementation component is an R188607-profile-gated loader for `usp_emblem_GetEmblemInfo()`; the Type-3/Type-4 graph and fallback data must remain separate until their Client semantics are complete.

Detailed evidence and the implementation boundary are recorded in [R188607_Type155_Emblem_Metadata_Source_Audit_20261222.md](R188607_Type155_Emblem_Metadata_Source_Audit_20261222.md). The packet receiver correction remains in [R188607_Type155_Fallback_Packet_Receiver_Crosswalk_20261222.md](R188607_Type155_Fallback_Packet_Receiver_Crosswalk_20261222.md).
