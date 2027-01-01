# G01 — Atelier RoomKind DB gap and runtime contract

- Date: 2026-12-31 (Asia/Bangkok)
- Client: R188607
- Event: 2025 Atelier / EventType34 / PartyType148
- Active branch: work/r187237-room-inner-opcode-compat

## 1. User-returned MariaDB snapshot

The user supplied the following Navicat results:

- essenroomkindid columns: fdRoomKind, fdRoomKindName, fdRoomKindID (PK), fdGameMode, fdChannel, fdPlayMode.
- essencompetitionevent_playercount columns: fdRoomKindID (PK), fdMin, fdMax, fdUse.
- EssenMapNumByRoomKind columns: fdRoomKindID and fdMapNum.
- In range381–402, only IDs381–387 exist. Atelier RoomKinds392–400 and402 have no rows.
- Comparison rows381–386: GameMode54 / Channel61 / PlayMode3. RoomKind387: GameMode9 / Channel59 / PlayMode2.
- PlayerCount rows: 381=(4,8,1), 382=(8,8,1), 383=(8,8,1), 384=(8,8,1), 385=(12,12,1), 386=(8,8,1), 387=(4,8,1).
- EssenMapNumByRoomKind exists but has no rows for target RoomKinds392–400/402.
- Active settings remain competitionEventOn=true and useCompetitionEvent=34.
- Deployed usp_getRoomKindID is a direct projection of RoomKindID, GameMode, Channel, PlayMode from essenroomkindid.

These results prove the Atelier server-DB rows are missing. They do not provide values for insertion.

## 2. Client resource contract

Research main branch resources:

- script/eventchannel/winter2025/atelier_roominfo.txt (blob e4de55a02815115cf80631a8c03d3fd855dd3290): Join_1..Join_10 map to RoomKinds392–400 and402; MapNums are 5314, 5315, 80301, 80302, 5316, 5317, 5314, 5314, 5314, 5318; TeamMode0 means Single; ItemMode3; fdRoomMode equals the RoomKindID.
- eventchannelgameroomui.data entry8 (blob 59292289933525e04f2045dc4351014e89d68094): TeamIndex1=148; SingleTeamCountRoomKind is 392–400 and omits 402.

Important disproof: fdRoomMode is not the DB fdGameMode. Summer2025 Client roominfo uses fdRoomMode318–323, while the matching DB rows381–386 use GameMode54 / Channel61 / PlayMode3. No Server GameMode/Channel/PlayMode or PlayerCount values are established for Atelier by these Client resources.

## 3. Server code path

- AgentServer and RoomServer RoomHolder.LoadRoomKindInfo() call usp_getRoomKindID, mapping its columns to GameMode, Channel, PlayMode.
- Both loaders read EssenCompetitionEvent_PlayerCount with fdUse=1 and map fdMin/fdMax to MinUser/MaxUser.
- In RoomServer.Structuring.NormalRoom.setGameMode(), GameMode chooses a default slot count; a PlayerCount row overrides MaxUser; PlayerCount.MinUser is used by start validation; PlayMode==2 marks the entering user ready.
- AgentServer TryCreateRoomForQuickJoin() first requires a RoomKindInfo row. It considers a request an Event when Channel==61, or when RoomKindID>=310 and a PlayerCount row exists. Missing PlayerCount therefore cannot be used to infer Channel61.
- RoomServer MapHolder.LoadMapRoomKind() loads EssenMapNumByRoomKind. During MakeRoom, if the mapping check is enabled and a map/kind pair is absent, current source logs a warning but proceeds with room creation. This mapping table is not the primary blocker; AgentServer already has a resource-backed Atelier MapNum fallback.

## 4. Current safe conclusion

The current DB cannot create an Atelier empty QuickJoin room because the Server has no RoomKindInfo row for the requested ID. We must obtain authoritative values for GameMode, Channel, PlayMode and any enabled PlayerCount Min/Max before adding those rows. Do not copy values from 381–386, and do not use fdRoomMode392–402 as fdGameMode.

## 5. Next evidence request

Run database/diagnostics/G01_Atelier_RoomKind_MapInfo_Contract_ReadOnly.sql. It returns:

1. SHOW CREATE PROCEDURE usp_getMapInfo — exact source for RoomServer map metadata.
2. SHOW CREATE PROCEDURE usp_getRoomKindAttr — exact source for AgentServer room-kind attributes.
3. Map-related table/column metadata.
4. Existing target MapNum crosswalk rows.
5. Active useMapNumByRoomKindIDCheck and event settings.

No procedure is called, no DB row is changed, and no transaction is started. Review the procedure bodies first; only then write a direct SELECT diagnostic for the exact map tables/MapNums.


## MapInfo procedure and feature-switch follow-up — 2026-12-31

User returned the body of usp_getMapInfo: it selects the Server map contract directly from tblMapInfo (MapNum, CanTimeAttack, RuleType, RewardLengthRate, GoalInLimitLapTime, PlayMode, Overhead, LimitLapTime and MapRuleType). User also returned the body of usp_getRoomKindAttr, which selects RoomKindID, AttrKey and AttrValue from EssenRoomKindAttr.

The active useMapNumByRoomKindIDCheck value is false. This confirms the absent EssenMapNumByRoomKind entries do not block room creation through the current RoomServer map/kind check. competitionEventOn remains true and useCompetitionEvent remains34.

Research main resource script/eventchannelrenewal/roominfo/essencompetitionevent_mapoption.txt has two rows matching the Atelier MapNums: MapNum5314 (fdNum394, fdGameMode1, fdSteppingMode1, fdItemMode0, min8/max8) and MapNum5315 (fdNum395, fdGameMode0, fdSteppingMode1, fdItemMode1, min12/max12). There are no matching resource rows for MapNums80301, 80302, 5316, 5317 or5318. These are map-option fields, not proven RoomKind GameMode or EssenCompetitionEvent_PlayerCount records. Do not copy them into RoomKind tables.

Research script/content/gamemode/gamemoderule.data associates MapNum80301 and80302 with RuleNum117, and MapNum5317 with RuleNum118. This remains Client rule metadata and is not Server DB fdGameMode evidence.

Next: query live tblMapInfo rows for all seven distinct Atelier MapNums, EssenCompetitionEvent_MapOption for those map numbers, EssenRoomKindAttr for RoomKinds381–402, and EssenMapEvent for the same IDs. A read-only diagnostic was added for this purpose. Do not insert RoomKind or PlayerCount rows yet.