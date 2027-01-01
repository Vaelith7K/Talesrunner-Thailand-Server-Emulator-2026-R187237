# R188607 MissionRewardInfo Shared-Context Candidate — Addendum

Date: 2026-12-15  
Client: `trgame_unpacked(1).exe`  
SHA-256: `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`  
Research data: `Vaelith7K/TalesRunner-R188607-Server-Research` (`main`)  
Server branch: `work/r187237-room-inner-opcode-compat`

## Purpose

Re-evaluate the earlier conclusion that `EssenMissionRewardInfo.txt` belongs only to a separate legacy Mission subsystem and has no shared data context with Collection Helper. The prior conclusion was too broad and is superseded by the loader/context evidence below.

## Shared singleton and shared context

- Singleton accessor: `0x141722140`; it returns the manager object at global address `0x142B648D0`.
- Manager initialization at `0x141722280` creates the shared context object through `0x14171D6A0` and stores its pointer at manager offset `+0x08` (`0x142B648D8`).
- The common loader at `0x141722EB0` receives this manager object and loads four mission resources through the same `[manager+0x08]` context:
  - `EssenMissionConditionGroup.txt` → parser `0x14171DA90`.
  - `EssenMissionConditionGroupList.txt` → parser `0x14171E8E0`.
  - `EssenMissionRewardInfo.txt` → parser `0x14171F790`.
  - `EssenMissionInfo.txt` → parser `0x141720480`.
- The RewardInfo and MissionInfo branches are visible at `0x1417230B5` and `0x1417231A5`; both pass the same context pointer held in the loader's `RBX` to their respective parser.

This proves that MissionRewardInfo is not loaded through an unrelated singleton/context. It is loaded into the same shared mission-manager context that contains Condition Group, GroupList and MissionInfo data.

## Context index layout established by parser/lookup dataflow

| Context offset | Observed use |
|---:|---|
| `+0x00` | Used by Validator's second lookup helper `0x1417218C0`; population/source still unresolved |
| `+0x10` | Condition Group parser secondary index |
| `+0x20` | Condition Group parser index; also used as the Validator's first lookup root |
| `+0x30` | Condition Group List index; MissionInfo parser resolves through this index while constructing descriptors |
| `+0x40` | MissionRewardInfo tree; parser `0x14171F790` inserts records here |
| `+0x50` | MissionInfo descriptor tree; parser `0x141720480` inserts descriptors here and lookup helper `0x141726D80` resolves by MissionID |

The MissionInfo parser's insertion path explicitly uses `context+0x50`; before inserting the descriptor it looks up the associated key through the GroupList index at `context+0x30`. This links MissionInfo descriptor records to the shared Condition Group List data structure.

The CategoryInfo loader at `0x1400F5160` calls the same singleton accessor, derives the same `[manager+0x08]` context, then searches the MissionInfo descriptor tree at `context+0x50` using the second parsed integer from CategoryInfo rows. The external header is `fdCategory,fdMissionNum`; this is consistent with CategoryInfo's MissionNum resolving to the MissionInfo descriptor. The loader also checks descriptor metadata at offsets `+0x80`, `+0x88`, and `+0x90`; their business meanings are not assigned here.

## MissionRewardInfo structure and overlap with Helper missions

External files were fetched from the research repository and parsed:

- CategoryInfo: `fdCategory,fdMissionNum` — 103 distinct Helper MissionIDs.
- MissionInfo: `fdNum,fdKind,fdName,fdLimitTime,fdCompleteType,fdDesc,fdShortInfo,fdMinLevel,fdMaxLevel,fdUsePeriod,fdStartDateTime,fdEndDateTime` — all 103 Helper MissionIDs are present.
- MissionRewardInfo: `fdMissionNum,fdClass,fdRewardID,fdAmount,fdMissionStep` — 640 rows match the 103 Helper MissionIDs; all 103 IDs have at least one row. The matching rows split into class values 100 (320 rows) and 2904 (320 rows).

Blob SHAs:
- CategoryInfo: `5f115adf89abef74c815b5898b1a74f920f99857`
- MissionInfo: `adcd2afaf3971d40261bd04ce7c2b0b61eef3851`
- MissionRewardInfo: `254e3c29f064cb6b3764d1a50cf101227a540690`

The MissionRewardInfo parser `0x14171F790` inserts under the shared context's `+0x40` tree. Its record-building path stores 20-byte vector entries under a MissionID-keyed outer node. The exact in-memory field mapping and the semantics of `fdClass` values are not assigned by this addendum.

A separate Client helper at `0x141727570` reads `[manager+0x08]`, accesses `context+0x40`, searches by the supplied DWORD key, and copies the found node's vector to an output object. This is a concrete accessor for the MissionRewardInfo tree. However, the direct call chain from the Collection Helper Reward Step claim flow to this accessor has not yet been established.

## Reward Step connection: what is and is not proven

The Reward Step builder at `0x1400F8830`:
- resolves the selected MissionID through descriptor lookup helper `0x141726D80`;
- reads descriptor DWORD `+0x0C` as MissionKind;
- obtains the selected MissionID and next progress index;
- builds the three request DWORDs as MissionKind, MissionID and NextProgressIndex.

The inspected builder does **not** directly read `context+0x40` or call `0x141727570`. Therefore:
- MissionRewardInfo is now a strong, data-backed reward-source candidate for the Helper MissionIDs, not a proven Collection Helper Reward Step grant source yet.
- Shared context and complete MissionID overlap disprove the earlier claim that the reward file is wholly disconnected from the shared mission manager.
- They do not, by themselves, prove that the Reward Step server grant must use this table or identify which rows/classes are returned in the 20-byte ACK records.
- Do not implement reward grants or assign class/selector semantics until the Reward Step consumer/lookup path and ACK record transformation are traced.

## Corrected conclusion

The previous audit statement that `EssenMissionRewardInfo.txt` was loaded by a separate manager context with no shared root is superseded. The current evidence proves it is parsed into `context+0x40` of the same manager context that holds MissionInfo descriptors at `+0x50`, Condition Group indexes at `+0x10/+0x20`, and GroupList at `+0x30`.

Collection Renewal ObjectInfo/SettingInfo/RankReward remain a separate feature and are not the Helper reward source.

## Next exact investigation

1. Trace the caller/virtual-dispatch path for the `0x141727570` MissionRewardInfo accessor.
2. Compare its input key and output 20-byte entries with the Reward Step request/ACK flow.
3. Determine whether the reward rows are transformed into the 20-byte ACK records or only used by mission UI/preview.
4. Only after this link is proven, map allowed reward classes and item selectors. Keep SQL and durable transaction design separate; no Client SQL is available.

## Verification boundary

- Executable identity: SHA-256 verified.
- Loader, parser, context and lookup dataflow: static disassembly.
- External config overlap: fetched and parsed from the research repository.
- Server source / SQL / handler: unchanged.
- Build / runtime / live Client: not run.
