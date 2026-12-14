# R188607 Mission / Collection Renewal Configuration Boundary — Addendum

Date: 2026-12-15  
Client: `trgame_unpacked(1).exe`  
SHA-256: `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`  
Server branch: `work/r187237-room-inner-opcode-compat`  
Research repository: `Vaelith7K/TalesRunner-R188607-Server-Research` (`main`)

## Question

Determine whether the Mission Descriptor / Collection Helper CategoryInfo chain selects or references Collection Renewal ObjectInfo as a source of Mission Reward Step rewards.

## Result

**No such relationship is established. The inspected Client code and configuration show two separate feature pipelines. Collection Renewal ObjectInfo must not be used as the Collection Helper Mission Reward catalogue.**

This is stronger than a filename-based distinction: the binary references the resources from separate loader functions and separate call paths, and the external configuration files have different key domains and schemas.

## Client binary evidence

The exact R188607 executable was rechecked by SHA-256. Relevant embedded resource strings resolve to these VAs:

| Resource | String VA | Loader callsite | Containing function |
|---|---:|---:|---:|
| `script/CollectionRenewal/EssenMap_CollectionRenewal_ObjectInfo.txt` | `0x141CC4730` | `0x14007FC1A` | `0x14007FB50` |
| `script/mission/LevelMission/EssenCollectionHelperMissionInfo.txt` | `0x141CD1980` | `0x1400F51C8` | `0x1400F5160` |
| `script/mission/LevelMission/EssenMissionStepInfo.txt` | `0x141CD1A50` | `0x1400F45E4` | `0x1400F4580` |

The Helper setup path at `0x1400F2E38` calls the StepInfo loader (`0x1400F4580`), then at `0x1400F2E3E` calls the CategoryInfo loader (`0x1400F5160`). The Collection Renewal ObjectInfo loader is a separate function (`0x14007FB50`), called from `0x141462401`.

The Mission Reward Step builder at `0x1400F8830` constructs its request using MissionKind, MissionID and NextProgressIndex. Its descriptor lookup helper `0x141726D80` searches the mission descriptor structure by MissionID; the inspected Reward Step callsite reads descriptor DWORD `+0x0C` as MissionKind. No inspected call/dataflow connects that descriptor result or the Helper CategoryInfo/StepInfo loader structures to the Collection Renewal ObjectInfo loader/tree.

This is a bounded static-analysis result: it establishes separate observed loader paths and no demonstrated bridge in the inspected callsites. It does not prove that no indirect/shared subsystem exists elsewhere in the binary.

## External configuration evidence

The files were fetched from the research repository's `main` branch. Their blob SHAs are recorded below.

### Collection Helper

- `essencollectionhelpermissioninfo.txt` header: `fdCategory,fdMissionNum`.
- Parsed rows: 103; category counts: Category 1: 58, Category 2: 13, Category 3: 22, Category 4: 10.
- `essenmissionstepinfo.txt` header: `fdMissionNum,fdMissionStep,fdAchievedPoint`.
- Parsed StepInfo rows: 320; each row keys by MissionID and StepIndex and stores AchievedPoint.
- Example: Mission 23693 has step thresholds 100, 200, 500, 1000, 2000, 3500, 5000, 7000, 10000, 15000.

Therefore the Helper config defines Category → MissionID and MissionID → StepIndex → AchievedPoint. AchievedPoint is a progression threshold, not a reward type, item descriptor, reward group, or object ID.

### Collection Renewal

- `essenmap_collectionrenewal_objectinfo.txt` header: `fdObejctNum,fdObjectType,fdObjectName,fdObjectModelName,fdSoundGroupPrefix`; parsed rows: 1. The visible record is ObjectNum 1 / ObjectType 1 with a map-object display/model/sound identity.
- `essenmap_collectionrenewal_settinginfo.txt` header: `fdCollectionNum,fdMapNum,fdObjectNum,fdCollectionType,fdPoint,fdStartTime,fdEndTime,fdIsDuplication`; parsed rows: 60. It associates collection/map/object/type/point/time/duplication data.
- `essenitem_collectionrenewal_rankreward.txt` header: `fdRank,fdRewardItemNum`; parsed rows: 10. It maps Collection Renewal rank to a reward item number.

These are map-object collection and rank-reward records. Their ObjectNum / CollectionNum / MapNum / Rank keys are not the Helper MissionID / StepIndex keys. The fact that Collection Renewal has a RankReward file does not make it a reward table for Collection Helper Mission Reward Step.

## Relationship matrix

| Component | Proven key/value shape | Role established by evidence |
|---|---|---|
| Mission Descriptor | keyed by MissionID; descriptor DWORD +0x0C is sent as MissionKind | Supplies Mission identity/kind for Helper request construction |
| CategoryInfo | Category, MissionID | Groups MissionIDs into Helper categories |
| StepInfo | MissionID, StepIndex, AchievedPoint | Defines valid step indices and achieved-point thresholds |
| Collection Renewal ObjectInfo | ObjectNum, ObjectType, names/model/sound | Defines map object metadata for the separate Collection Renewal feature |
| Collection Renewal SettingInfo | CollectionNum, MapNum, ObjectNum, CollectionType, Point, time, duplication | Places/configures collection objects in maps |
| Collection Renewal RankReward | Rank, RewardItemNum | Maps Collection Renewal rank to item reward |

No key bridge from MissionID/StepIndex/Category to ObjectNum/CollectionNum/Rank was found in the inspected data or call paths.

## Server implementation consequences

1. Keep Collection Helper Mission and Collection Renewal as separate server domains and configuration loaders.
2. Use CategoryInfo and StepInfo only for Helper mission membership, valid step index, and achieved-point threshold checks.
3. Do not resolve Helper rewards from Collection Renewal ObjectInfo, SettingInfo, or RankReward.
4. Do not reuse legacy `EssenMissionRewardInfo.txt` unless a separate Client dataflow proves the Helper manager consumes it; current evidence identifies that legacy file under a separate Mission dispatcher loader.
5. Keep Reward Step grant handling blocked until an authoritative Helper reward source, success ACK header encoding, record metadata, and durable/idempotent grant transaction are established.
6. Continue the separate unresolved investigation into the Mission descriptor/validator context owner. The previous context-pointer addendum proves the validator's two lookup helpers share one derived context pointer, but has not yet proven that this is the same runtime object used by the Group/GroupList loaders.

## Source identities

Research repository blobs:
- CategoryInfo: `5f115adf89abef74c815b5898b1a74f920f99857`
- StepInfo: `fabc22506918cc9015439e2a7cd5a8342c28642d`
- Collection Renewal ObjectInfo: `632bc786d1025dde9ddad12f09ce084216806d1e`
- Collection Renewal SettingInfo: `d738c352ff9d608e8c78319366bf7e80ff3cfb53`
- Collection Renewal RankReward: `88bccb281ddcbbf224099e1ccdd440b76cbf7f92`

Server repository reports used:
- `reports/R188607/R188607_Mission_Condition_Parser_Crosswalk.md`
- `reports/R188607/R188607_Mission_Validator_Context_Pointer_Addendum.md`
- `reports/R188607/R188607_Collection_Helper_Server_Dispatch_Gap_Audit.md`

## Verification boundary

- Client executable identity: SHA-256 verified.
- Resource string xrefs and loader callsites: static disassembly.
- External configuration schemas/rows: fetched from the research repository and parsed.
- Server source changes: none.
- SQL/DB changes: none.
- Build: not run.
- Runtime / live Client test: not run.


## 2026-12-15 correction — MissionRewardInfo is not a separate-context resource

The earlier Server implementation consequence that advised not to use `EssenMissionRewardInfo.txt` because it was loaded by a separate Mission dispatcher context is superseded.

New disassembly proves:
- The common loader `0x141722EB0` loads ConditionGroup, GroupList, MissionRewardInfo and MissionInfo through the same singleton and shared `[manager+0x08]` context.
- MissionRewardInfo parser `0x14171F790` inserts into shared context `+0x40`; MissionInfo descriptor parser `0x141720480` inserts into `+0x50`.
- All 103 Collection Helper MissionIDs are present in MissionInfo and have 640 matching MissionRewardInfo rows.

Accordingly, `EssenMissionRewardInfo.txt` is now a strong reward-source candidate for Collection Helper, not a proven Reward Step grant source. The Reward Step builder `0x1400F8830` does not directly access context `+0x40` in the inspected path. Trace its consumer/ACK path before implementing reward mapping. This correction does not change the finding that Collection Renewal ObjectInfo/SettingInfo/RankReward are separate and are not the Helper reward source.
