# G01 Atelier — additional Room Entry Guard and Map Support Source Review

## Scope and evidence level

This checkpoint extends the RoomKind/MapInfo search after the user's secondary DB source result sets returned no target rows. It is limited to R188607 Lobby Event / 2025 Atelier.

Evidence:
- Active branch source inspection in the emulator repository.
- R188607 Client resource inspection in Research main.
- The user's previously supplied schema/column catalog and the newly returned DB results from the secondary source query.
- A new SELECT-only diagnostic was committed for the still-unqueried candidate tables.

No DB write, production C# change, Server startup, Release build or live Client test was performed.

## Server runtime boundary

### Room creation and RoomKindInfo

The active AgentServer and RoomServer source paths remain unambiguous:

- AgentServer/AgentServer.Holders/RoomHolder.cs loads RoomKindInfos from usp_getRoomKindID, mapping RoomKindID, GameMode, Channel, PlayMode. It separately loads rows from EssenCompetitionEvent_PlayerCount WHERE fdUse=1 as MinUser/MaxUser. Blob: e4bfd19c6875dfbee096a67801cfe3415982de3d.
- RoomServer/RoomServer.Holders/RoomHolder.cs performs the same two loads. Blob: dd9a04d60dee0bff7a37df725f03dfcb16b8a8f6.
- AgentServer/AgentServer.Packet/GameRoomHandle.cs rejects ordinary MAKE_ROOM when RoomKindInfos.TryGetValue fails. Its R188607 Atelier map switch only lets RandomEnterRoom filter existing rooms by the Client's map number; TryCreateRoomForQuickJoin still requires RoomKindInfo before forwarding an empty-room create. Blob: 240fe586a3b9ed3185d6a7a6ccfcb8c1770ad5c54.
- RoomServer/RoomServer.Packet/GameRoomHandle.cs independently rejects creation if the RoomKindInfo is absent. Its MapNum cross-check is guarded by useMapNumByRoomKindIDCheck, which the user reported as false. Blob: 7fb69cb044f438190771235ff2f975aa328be2bb.

### Room entry checks

The complete relevant NormalRoom.EnterRoomCheck path was inspected in RoomServer/RoomServer.Structuring/NormalRoom.cs, blob a3e46e629477affc297413d4b7042ef5e3fdfeda.

It checks:
- user session/current-room state and password;
- GuildMatch guild identity and per-side capacity;
- whether the game is already running;
- competition side capacity;
- room capacity and kick cooldown;
- duplicate GM/admin room-master presence;
- existing Assault AttackPoint limit through the already loaded EssenAssaultModeLimitInfo dictionary;
- duplicate-account handling.

The inspected entry method does not read a running-distance value, EssenRoomKindEntryCondition, EssenRoomKindLevelLimit, or EssenRoomKindNotUseCharacter. Do not assume those tables participate in the active Server gate merely because their schema exists.

### Map loaders

- AgentServer and RoomServer MapHolder load MapInfo through usp_getMapInfo (the user supplied the procedure body, which selects from tblMapInfo).
- The RoomServer MapHolder separately loads EssenMapNumByRoomKind, EssenAssaultModeLimitInfo, and EssenRunlympicMap; no inspected MapHolder loader uses EssenMapEvent or EssenMapBoardInfo.
- The currently reported absence of Atelier tblMapInfo rows remains a separate goal-time risk: NormalRoom.GoalIn performs MapInfos.TryGetValue(PlayingMapNum, out value) and dereferences value.GoalInLimitTime without checking the lookup result.

## Additional Client resource cross-checks

Research repository: Vaelith7K/TalesRunner-R188607-Server-Research, branch main.

| Resource | Blob SHA | Exact observation | Boundary |
|---|---|---|---|
| script/content/maplimitchar/essenroomkindnotusecharacter.txt | 2e12df79b235790578baf39546b6aba2eeb3a181 | RoomKind rows include 99–368 in the supplied list; no 392–400/402. | No Client-side restriction row for Atelier IDs in this resource. |
| script/content/maplimitchar/essenmapnotusecharacter.txt | 72aeee6429ee2733da7eea7399d14091bf65d0b6 | Map rows include 9001/9101-series and 5202/5207/5208; none of the seven Atelier maps. | No Client-side character restriction row for Atelier maps here. |
| script/content/maplimitchar/essenmapstartitem.txt | 7ab7fdf660f847bb063961958d18e6511e794958 | Rows include 5218, 5219, 5223; commented examples 5303–5307/98033. No Atelier map. | No Client-side start-item definition for the Atelier maps here. |
| script/eventchannel/essenteamleagueroomkindreward.txt | 8a1fa12ee092ebc73b86aa5e2942aeeaa28624b4 | RoomKind rows 246–275 only. | Team League reward data is not the Atelier room contract. |
| script/content/guild/roomkind.data | 449e88cbe3a82442a2ee87d0c806604b2ddf4fc1 | Guild RoomKind values 136–142 and 268/296/297. | Guild room-kind allowlist is not an Atelier Server GameMode mapping. |
| script/essenassistitemroomkind.txt | 12180868f8526d35bcaafa7bb0bd4888a303f58b | The assist-item RoomKind list includes 392–400, 401 and 402; it also includes earlier event ranges. | This is only a Client assist-item eligibility list. It does not provide GameMode, Channel, PlayMode or PlayerCount values. RoomKind401 is present here but absent from Atelier roominfo; do not add 401 to Atelier. |
| script/collectionrenewal/essenmap_collectionrenewal_settinginfo.txt | d738c352ff9d608e8c78319366bf7e80ff3cfb53 | No Atelier MapNum among its rows. | No collection-renewal support row for Atelier maps in this resource. |

The resource script/eventchannel/winter2025/atelier_roomentryinfo.txt, blob d39c934612dd45ac2c8918f40706b5a4f50ffdfa, contains only Join_2,1,0,0. Its comments say condition kind 1 is a running-distance limit, comparison mode 0 accepts a value at or above the configured value, and the row is checked Client-side only. A separate parameter record was created: G01_Atelier_RoomEntryCondition_Parameters_2026-12-31.md. The exact value is zero; no unit or sentinel meaning is inferred.

The authoritative Atelier room tuples remain in script/eventchannel/winter2025/atelier_roominfo.txt, blob e4de55a02815115cf80631a8c03d3fd855dd3290. This resource maps RoomKinds392–400/402 to the seven MapNums. The separate assist-item whitelist is not a substitute for this event mapping.

## Live DB evidence already returned

The user returned:
- no target rows in EssenMapEvent, EssenMapBoardInfo, EssenMapNumByRoomKind, Point2 RoomKind/GameMode scoring, other Point2 logic, GameDataCompetitionEventRoomKindInfo, and the queried play-limit/guild-bonus candidates;
- EssenMapNumByRoomKind contains only Summer controls 381→5308, 382→5309, 383→80201, 384→80202, 385→5310, 386→5311;
- no live Atelier rows in essenroomkindid, EssenCompetitionEvent_PlayerCount, or tblMapInfo for the known target IDs/maps, per the user's earlier query results.

The schema/column catalog identifies additional candidates not covered by the previous eight-result diagnostic:
- RoomKind guards: EssenRoomKindEntryCondition, EssenRoomKindLevelLimit, EssenRoomKindNotUseCharacter, EssenPenaltyInfo.
- Map- or RoomKind-keyed auxiliary data: EssenAlchemistQuickJoinSearchList, EssenContentsMileage_Running, EssenTalesKnightStageBoostInfo, EssenMapGenerateItem, EssenMapNotUseCharacter, EssenMapCheckPointLapTimeInfo, EssenMapStartItem, EssenMapSpecificCompetitionPoint, EssenMap_CollectionRenewal_SettingInfo, EssenSmartChannelInfo, EssenRunlympicMap, GameDataItemRacingMapSetting, and EssenMapGroupMapList. EssenTeamLeagueRoomKindReward is included separately as scoring/reward-only evidence.

## New read-only DB diagnostic

Committed:
database/diagnostics/G01_Atelier_Entry_Guards_And_Map_Support_ReadOnly.sql

It contains 18 SELECT result sets. It checks the four RoomKind guard candidates, then exact RoomKind/MapNum keyed auxiliary settings for Atelier maps. It does not use CALL, INSERT, UPDATE, DELETE, ALTER or CREATE. A result row in an auxiliary table does not automatically establish a RoomKindInfo/MapInfo source; runtime consumption still needs a source callsite.

## Current proof boundary and next action

1. The RoomKindInfo gap remains the immediate empty-room QuickJoin and normal MAKE_ROOM blocker.
2. Enabled PlayerCount Min/Max/Use remains unproven for Atelier and affects actual capacity/start behavior; do not synthesize values.
3. Atelier MapInfo remains absent and creates a separate goal-time null risk; no safe RuleType, PlayMode, RewardType, limit or map-rule string has been derived.
4. Client Join_2 exposes one running-distance parameter, but the inspected Server entry gate does not enforce it and its units/sentinel semantics are unresolved.
5. Next operator action: run database/diagnostics/G01_Atelier_Entry_Guards_And_Map_Support_ReadOnly.sql in Navicat and return all 18 result sets. Keep all DB changes and empty-room create paths blocked until direct values/source paths are proven.

No production source change or DB mutation was made in this checkpoint.


## Diagnostic amendment — Server-consumed Assault limit included

After the first read-back, the SQL diagnostic was extended from 18 to 19 result sets.

Result 19 queries EssenAssaultModeLimitInfo for Atelier RoomKinds392–400/402. This table is a verified Server consumer: RoomServer/RoomServer.Holders/MapHolder.LoadAssaultModeLimitInfo loads fdRoomKindID/fdAttackLimit, and NormalRoom.EnterRoomCheck enforces the resulting AttackPoint threshold. This is distinct from the four general guard candidates. It can reveal an additional live entry restriction for Atelier IDs, but it does not provide RoomKindInfo GameMode/Channel/PlayMode or PlayerCount Min/Max/Use.

Updated diagnostic commit: 29610c12daf5ebe43046d3ef867a78e665fc2f5e. The operator should run the current 19-result file, not the earlier 18-result revision.
