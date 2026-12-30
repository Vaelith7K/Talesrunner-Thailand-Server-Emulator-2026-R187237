# G01 Atelier — Historical EventChannel RoomKind / MapInfo Comparison

## Purpose

After the user returned all 19 result sets from G01_Atelier_Entry_Guards_And_Map_Support_ReadOnly.sql as empty, the auxiliary Atelier guard and map-support candidates were closed as data sources for the target IDs. This comparison moves one level earlier in the same G01 blocker: compare Atelier against historical R188607 Event Channel Client resources, then query the live Server DB for the exact Server-side records for those same historical RoomKinds and MapNums.

This is an evidence-gathering step only. No value is copied to Atelier and no DB mutation is proposed.

## Client resource comparison

Research repository: Vaelith7K/TalesRunner-R188607-Server-Research, branch main.

| Event resource | Blob SHA | Client RoomKind IDs | Client MapNums |
|---|---|---|---|
| script/eventchannel/winter2025/atelier_roominfo.txt | e4de55a02815115cf80631a8c03d3fd855dd3290 | 392–400, 402 | 5314, 5315, 80301, 80302, 5316, 5317, 5318 |
| script/eventchannel/summer2025/summer2025_roominfo.txt | a85cc7650c3b919fa222040544680dd09d0ddc05 | 381–386 | 5308, 5309, 80201, 80202, 5310, 5311 |
| script/eventchannel/spring2025/spring2025_roominfo.txt | ebd54c2aeb1f67cae572cff323366084b78b1079 | 369–374 | 98029, 98030, 98031, 5266, 80001, 98032 |
| script/eventchannel/conan2025/conan2025_roominfo.txt | 81366f6ada0c48b11bb0fd75cec217b6ec037862 | 388–390 | 5313, 5309, 5310 |
| script/eventchannel/winter2024/winter2024_roominfo.txt | ae1387fbab2f0fccf89c606fd2548b42c5dbf20f | 352–360 | 5245, 5246, 98027, 98028, 5247, 5248, 5249, 8801, 5250 |
| script/eventchannel/prewinter2024/prewinter2024_roominfo.txt | 5cc24e575dff8817ad0f60e579437c954a47eac7 | 350–351 | 98025, 98026 |
| script/eventchannel/autumn2023/autumn2023_roominfo.txt | 48edba972a7a9a1064d888b3cc3e415cb91fb9c9 | 323–327 | 5207, 5208, 5203, 5204 |
| script/eventchannel/winter2023/winter2023_roominfo.txt | 7f74f9fa5f6eb46d383836276ac896009278d84b | 328–336 | 5210, 5211, 5212, 5214, 5213, 5215, 5216, 98015, 98016 |
| script/eventchannel/summer2024/summer2024_roominfo.txt | 5dda67282b64abfb16f2b46c5501ce1dc3db9134 | 341–348 plus 185 | 5221, 5222, 5223, 98022, 5224, 5225, 98023, 5236, 98024 |
| script/eventchannelrenewal/roominfo/spring2023_roominfo.txt | 8cacf882374c4a936f3646efff541be2602c9e39 | 310–314 | 4128, 5184, 5188, 5189, 5190 |
| script/eventchannelrenewal/roominfo/summer2022_roominfo.txt | 438b767b06d4862713b26768ec478e5b2f9c2596 | 285–292 range (non-contiguous listed rows) | 5187, 5185, 5186, 5184, 5181, 5182, 5183, 98008 |
| script/eventchannelrenewal/roominfo/winter2022_roominfo.txt | 074d5442dd1aa824daa4ba0814e0f6267de80157 | 298–309 | 5001, 5188, 5189, 5190, 5191, 5192, 5193, 5194 |

The table records Client resource associations only. Client fdRoomMode, TeamMode, ItemMode and QuickJoinItemMode must not be substituted for Server GameMode, Channel, PlayMode or PlayerCount values.

## What is already proven on the live DB

The user's previous live DB results establish:
- Server RoomKind rows 381–386 exist with GameMode54 / Channel61 / PlayMode3.
- Server RoomKind row387 exists with GameMode9 / Channel59 / PlayMode2.
- PlayerCount rows for 381–387 were returned, with distinct Min/Max pairs and fdUse=1.
- EssenMapNumByRoomKind has Summer control mappings 381→5308, 382→5309, 383→80201, 384→80202, 385→5310, 386→5311.
- Atelier target RoomKinds392–400/402 have no rows in essenroomkindid or EssenCompetitionEvent_PlayerCount; target maps have no tblMapInfo rows.
- All 19 results in G01_Atelier_Entry_Guards_And_Map_Support_ReadOnly.sql were reported empty, including the Server-consumed EssenAssaultModeLimitInfo query. No target auxiliary guard/map-support rows were found.

This establishes a live Server-side data gap for Atelier rather than a failure to identify an alternate populated auxiliary table.

## Important hypothesis — not a value assignment

The Summer 2025 controls show that Client Event Channel room kinds 381–386 were provisioned as Server GameMode54 / Channel61 / PlayMode3. Since Atelier is another 2025 Event Channel resource using RoomKinds392–400/402, these Summer rows are useful controls for testing the shape of the DB configuration.

However, no direct source establishes that all Atelier room kinds should use the same tuple, and individual RoomKinds may differ in capacity, play mode, game rule and map configuration. The prior Summer controls also show that PlayerCount Min/Max varies by RoomKind, so one shared Min/Max cannot be inferred.

No Server values are approved for insertion by this report.

## New read-only DB comparison diagnostic

Committed file:
database/diagnostics/G01_EventChannel_Historical_RoomKind_Map_Comparison_ReadOnly.sql

It queries nine result sets:
1. Server essenroomkindid records for RoomKinds285–402.
2. EssenCompetitionEvent_PlayerCount for RoomKinds285–402.
3. EssenMapNumByRoomKind for RoomKinds285–402.
4. tblMapInfo for maps referenced by the historical event resources plus all seven Atelier maps.
5. EssenCompetitionEvent_MapOption for the same map set (MapOption fdNum remains a MapOption key).
6. EssenRoomKindAttr for RoomKinds285–402.
7. EssenMapEvent historical rows for RoomKinds285–402.
8. EssenMapBoardInfo historical rows for RoomKinds285–402.
9. EssenAssaultModeLimitInfo for RoomKinds285–402.

The output will show whether server provisioning patterns are consistent across adjacent Event Channel editions and which exact MapInfo tuples exist for map types used by the same event subsystem. It cannot prove that a historical value is the correct Atelier value; it narrows the source search and identifies exact analogues for review.

## Next steps

1. Run the new nine-result diagnostic in Navicat and return all result sets.
2. Compare historical Client RoomKind↔MapNum pairs with actual Server RoomKindInfo, PlayerCount, crosswalk and MapInfo rows.
3. For each Atelier row, classify whether it has a uniquely matching historical analogue (same event mode, map family and Client room settings) or remains unknown.
4. Only create guarded DML after a direct mapping or a sufficiently specific authoritative analog is established and the user has reviewed the exact proposed values.
5. Re-evaluate the NormalRoom goal-time null risk after exact MapInfo rows have been identified.

## Status

- All 19 auxiliary Atelier guard/map-support query results: user-reported empty.
- Historical Client Event Channel resource comparison: static Client evidence collected.
- Live Server comparison for RoomKinds285–402 and historical maps: pending new Navicat diagnostic.
- Production C# / DB migration: none.
- Build / startup / live R188607 test: not performed in this checkpoint.


## Server runtime consequences of the historical tuple (source-verified)

The comparison also needs to account for what each Server field controls; the field names are not interchangeable:

- AgentServer TryCreateRoomForQuickJoin first requires RoomKindInfo. It classifies a room as Event when Channel equals EventChannelId (61), OR when RoomKindID>=310 and an enabled PlayerCount entry exists. The R188607 Atelier map switch supplies MapNum for Atelier kinds once RoomKindInfo exists. This proves that a RoomKindInfo row with Channel61 would be sufficient for the Event classification even without PlayerCount, but it does not prove Atelier's Channel value.
- RoomServer NormalRoom.setGameMode copies GameMode/Channel/PlayMode from RoomKindInfo. In the GameMode switch, value54 falls through to the default capacity branch: 8 slots and is8Player=true. A matching enabled PlayerCount row overrides the maximum slot count with fdMax and disables is8Player.
- NormalRoom.CheckReadyPlayerNum separately enforces PlayerCount.fdMin when a PlayerCount row is loaded. Thus PlayerCount absence is not the same as zero capacity: the room uses the GameMode default maximum, but the extra event-specific minimum-player check is absent.
- PlayMode2 auto-readies an entrant; other PlayMode values do not take that code path. The Summer2025 controls use PlayMode3, but Atelier PlayMode remains unproven.
- NormalRoom.setMapNum stores the requested map and loads RuleType / RuleType_New only when MapInfo exists. The missing Atelier MapInfo does not prevent construction at this method, but the GoalIn path still dereferences MapInfo.GoalInLimitTime without checking the TryGetValue result, so it must be resolved before playable goal-in testing.

Sources:
- AgentServer/AgentServer.Packet/GameRoomHandle.cs blob 240fe586a3b9ed3185d6a7a6ccfcb8c1770ad5c54.
- RoomServer/RoomServer.Structuring/NormalRoom.cs blob a3e46e629477affc297413d4b7042ef5e3fdfeda.
- AgentServer/AgentServer.Holders/RoomHolder.cs blob e4bfd19c6875dfbee096a67801cfe3415982de3d.
