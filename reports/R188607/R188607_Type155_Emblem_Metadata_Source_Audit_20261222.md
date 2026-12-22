# R188607 Type155 — Emblem metadata source and Server loading gap

**Date:** 2026-12-22  
**Target:** R188607  
**Branch:** `work/r187237-room-inner-opcode-compat`

## 1. Authoritative R188607 metadata source already identified

Prior owner-provided inspection of the active R188607 database established that `usp_emblem_GetEmblemInfo()` returns the Emblem catalog from `tblEmblemInfo` with a LEFT JOIN to `GameDataEmblemIssue`.

The procedure's output aliases are:

`num, name, hidden, levelType, type, Concept, itemNum, farmItemNum, inActiveImageIndex, relatedNum, modelName, leftEmblemCount, issuedEmblemCount, acquisitionNoticeLimitRank`.

The active schema evidence includes `tblEmblemInfo.fdNum`, `fdItemNum`, `fdFarmItemNum`, and `fdHiddenRank`. These are distinct fields. In particular, do not mistake `fdHiddenRank` for `fdItemNum`.

The owner-provided active DB row for Emblem 155 was:

- Emblem `fdNum = 155`
- `fdHiddenRank = 1`
- `fdItemNum = 41013`
- Matching `tblAvatarItemDescEx` row: `fdNum = 41013`, `fdVirtualItemDescNum = 76183`, `fdSupplyItemDescNum = 76177`, `fdHasExpireTime = 0`, `fdExpireMinute = 0`, `fdCount = 100`

This establishes that Emblem 155's candidate ItemDesc key is 41013. The virtual and supply numbers remain separate fields; neither should be silently substituted for the other. The Base ItemDesc type for 41013 must determine which Client graph branch applies.

## 2. Client-to-Server meaning

The R188607 Client's Type155 evaluator enumerates EmblemInfo records and reads the Emblem record's `fdItemNum` field (record offset `+0x3C`) as the initial Base ItemDesc lookup key.

Therefore, the Server needs an Emblem metadata catalog that supplies the same candidate `itemNum` values before it can reproduce Type155. It is not sufficient to iterate inventory rows alone, and `fdHiddenRank` is not the candidate item key.

## 3. Current branch loading gap

Current source inspection shows:

- `MissionHolder.LoadMissionDataInfo()` loads schedule, mission condition groups, mission conditions, collection missions, daily missions, quest missions, quest event data and lobby quest event types. It does not load EmblemInfo metadata.
- `ItemHolder.LoadItemInfo()` loads Base ItemDesc through `usp_getItemDescNum`, retains raw ItemDescEx relation rows, and loads Farm item data. It does not load the EmblemInfo catalog and does not build the complete Client Type-3 / Type-4 descriptor graph.
- `AcquireEmblem_ACK` is a packet serializer; it is not an Emblem metadata repository or loader.
- No dedicated EmblemInfo holder/repository was found in the inspected AgentServer source tree.

This means the Server currently lacks the initial candidate catalog required by the Type155 evaluator, even though the active R188607 DB already exposes the correct catalog procedure.

## 4. Safe next implementation boundary

The first isolated production component should be an R188607-profile-gated Emblem metadata loader that calls the existing `usp_emblem_GetEmblemInfo()` procedure and stores at least:

- `num` (Emblem ID)
- `itemNum` (Base ItemDesc candidate key)
- `farmItemNum` (kept separate for Farm-related semantics)

The loader must preserve all rows, including Emblems whose `itemNum` is zero or has no matching Base ItemDesc; those conditions must be handled by the Client-equivalent evaluator rather than silently rewriting the catalog.

The profile gate matters: this procedure and its active schema are established for R188607. Do not make a shared R187237 path depend on it. The existing runtime selects one protocol profile per AgentServer instance, so load this catalog only for an R188607 runtime and fail closed if the procedure or required output columns are missing.

After that loader is in place, the next step is to implement the descriptor graph from Base ItemDesc + ItemDescEx using the exact Client parser semantics. Do not reduce ItemDescEx to a simple `fdNum -> fdSupplyItemDescNum` map. Preserve Type-3 linked descriptor behavior, Type-4 child records, reverse-parent data, and all relation metadata. The full Type-4 child record interpretation still requires exact parser-to-record-field proof before production code is written.

## 5. Exclusions and verification boundary

- No 2021 database schema or procedure is used as evidence here.
- No starter-dump schema is substituted for the active R188607 procedure.
- No PC Room or Membership table is inferred from the Emblem tables.
- No production C#, SQL, or opcode mapping was changed in this pass.
- No live DB call, build, CI run, or client runtime test was performed.

This report records the newly established metadata source and the next bounded implementation step; it does not claim Type155 is implemented.


## 6. ItemDescEx Type-3 key-flow clarification (2026-12-22)

A direct re-read of the Client parser and the Research repository's full ItemDescEx header narrows the meaning of the three Emblem-155 relation numbers. The header order is:

`fdNum, fdVirtualItemDescNum, fdSupplyItemDescNum, fdHasExpireTime, fdExpireMinute, fdCount`.

In the Client parser:

1. The first numeric key is converted into `ebx` and used to resolve the parent Base ItemDesc record (`rsi`). For Emblem 155's row, this is `fdNum=41013`.
2. The second numeric key is converted into `edi` and used to resolve the related Base ItemDesc record (`rbx`). For this row, this is `fdVirtualItemDescNum=76183`.
3. When the parent is not Type-4, the parser sets parent `+0xB0` to that resolved related descriptor if the link is empty, then appends the parent descriptor pointer to the related descriptor's reverse-parent vector at `+0xB8`.
4. The parser then copies the related descriptor's first three WORDs into the parent descriptor. It does not overwrite the parent descriptor's DWORD at `+0x1C` in this sequence.
5. The Type155 non-Type-4 predicate iterates those reverse-parent candidates and passes candidate DWORD `+0x1C` to the normal per-character Avatar cache leaf `0x141288B00`.

**Derived, conditional result:** if Base ItemDesc 41013 is Type-3, the Client follows its +0xB0 link to descriptor 76183, but the reverse-parent candidate retains the original ItemNum 41013 at +0x1C. The normal Avatar-cache leaf therefore tests candidate ItemNum 41013. The third ItemDescEx field, `fdSupplyItemDescNum=76177`, is not the key passed by this Type-3 reverse-parent path to the Avatar-cache leaf.

This corrects the earlier assistant-side hypothesis that 76177 was necessarily the Client's Type155 inventory lookup key. That hypothesis is not supported by the direct Type-3 parser sequence above. Keep 76177 as a distinct supply field; do not replace 41013 with it in the Type-3 candidate path.

**Still required:** the active R188607 Base ItemDesc type/flag rows for 41013, 76183 and 76177 were not present in the retrieved owner-provided query output. Until the type of parent 41013 is confirmed, the Type-3 conditional result must not be presented as the confirmed Emblem-155 runtime branch. If 41013 is Type-4, the Type-4 child-vector path applies instead and requires its own complete mapping.

Evidence: R188607 Client SHA-256 recorded above; parser first/second key conversion and lookup at `0x140CC09E5–0x140CC0A7B` and `0x140CC0C87–0x140CC0D37`; Type-3 link/reverse-parent construction at `0x140CC0EF7–0x140CC0F39`; normal cache leaf `0x141288B00`; Type155 reverse-parent route `0x140CB7D72–0x140CB7E41`; Research repository `script/clientiteminfo/tblavataritemdescex.txt` header and Emblem 155 row.
