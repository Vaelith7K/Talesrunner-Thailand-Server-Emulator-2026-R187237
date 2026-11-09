# Task 12 — Increment 7 Report: Room Opcode Alignment & Evidence Capture Readiness

Date: 2026-11-09 (build at 22:01 local) · Workspace: `D:\TRTH_SERVER_20261028-main` · Strategy A (one server instance, one client version R187237)
Runtime state at delivery: **RX translation OFF, TX translation OFF, both approval lists empty, no login experiment, no service started.**
Instruments: `tools/room_opcode_alignment_audit.js` (Part A), `tools/gen_client_opcode_name_table.js` (B2), `tools/tests/Increment7RoomAlignmentAndCaptureReadiness.cs` + `tools/run_increment7_acceptance.sh` (Part C), `tools/post_build_gate_probe.ps1` (§9 reflection against the built exes).
Artifacts: `reports/Task12/RoomOpcodeAlignmentMatrix.tsv`, `reports/Task12/RoomDeclaredDivergenceCensus.tsv`, `reports/Task12/RoomInternalNamespaceSnapshot.json`, `tools/trgame_client_opcodes.tsv`, `tools/trgame_client_opcodes.provenance.json`.

## 1. B-13 complete audit matrix

Method — `node tools/room_opcode_alignment_audit.js` (read-only, deterministic, re-run after the final build): every `Opcodes.`-qualified reference in **all** RoomServer sources is classified by the namespace it resolves to, and the client-facing subset is emitted per symbol with its enum lines, duplicate-value census, emitting serializers traced to a real send primitive, the R187237 manifest row for that name, and the CSV name at each candidate number. Measured this run:

| Measurement | Value |
|---|---|
| Room client enum members declared | 588 |
| Agent canonical enum members declared | 757 |
| Room names absent from the Agent copy (invented in Room) | **0** |
| Agent canonical members absent from the Room copy | 169 — declared-only gap, deliberately not touched (§2) |
| **Declared value divergences across the shared client namespace (used or not)** | **0** (2 entering this increment) |
| Duplicate values inside the Room client copy | 0 |
| Duplicate values inside the Agent canonical copy | 3 — surfaced in dump rows as `AGENT_OPCODES_ENUM_DUP_VALUE`, not fixed: Agent `Opcodes.cs` is off-limits |
| Client-namespace `Opcodes.` references in RoomServer | 99 |
| …of which emitting (`WriteOP`) sites | 99 |
| …of which read-side sites (`case` / `==` / other comparison) | **0** |
| Distinct client-facing symbols on the used surface | **71** |
| Numeric / unqualified `WriteOP` sites | 27 — left alone |
| `WriteOP` sites on the **internal** enums (`RoomOpcodes.` / `eRoomAgentProtocol.` / `eRoomProtocol.`) | 262 — never eligible (§3) |
| Verdicts | MATCH 71 |
| Client-facing classification | yes 29, mixed 42 |

Two required fields carry a single value across all 71 rows, so they are stated once rather than repeated per row: **Evidence class = `SOURCE_VERIFIED`** (enum lines, reference census and manifest rows all read from this workspace — no row is `CAPTURE_CONFIRMED`), and **Internal impact = none**, because `ReadSites` is 0 for every symbol: no Room code branches on any of these numbers, so their values cannot affect internal Room protocol behaviour. Per-row **Proposed action** is `Align` only where the two copies disagreed; after this increment that is nowhere, so every row is `KEEP` and the two formerly divergent symbols are documented in §2.

Destination vocabulary: `ACCOUNT_SENDASYNC(client)` = Room `Account.SendAsync` (`RoomServer/RoomServer.Structuring/Account.cs:240`) → `AgentConnect.Tell(bytes)` (`:249`) → Agent `ClientConnection.cs:178` `Receive<byte[]>` → `:180` `SendAsync` → `EncryptPacket` (`:245` reads the logical value, `:246` is the TX hook). `ROOM_BROADCAST(client)` fans out through the same primitive. `INTERNAL_ACTOR` / `AGENT_ROOM_ENVELOPE` / `AGENT_TELL` mark a path that also crosses into the internal namespace. `NO_PRODUCER_FOUND(declared only)` means no `new <Serializer>(` construction site exists in RoomServer sources — reachability left UNKNOWN.

Machine-readable original: `reports/Task12/RoomOpcodeAlignmentMatrix.tsv` (19 columns). Rendered below with the required fields.

| # | Symbol | Room value | Agent value | Emit / read sites | Producer (first site) | Destination | Client-facing | Manifest raw→logical | CSV name at that number | Action |
|---:|---|---:|---:|---|---|---|---|---|---|---|
| 1 | `eServer_ANUBIS_EXPEDITION_GET_INFO_ACK` | 1188 | 1188 | 1 / 0 | `AnubisOpenTime.cs:12` | ACCOUNT_SENDASYNC(client) | yes | 984→1188 | `eServer_ITEM_MANUFACTURE_MAKE_ACK` @csv:1179 | KEEP |
| 2 | `eServer_ANUBIS_EXPEDITION_GET_USER_INFO_ACK` | 376 | 376 | 1 / 0 | `AnubisUserPoint.cs:10` | ACCOUNT_SENDASYNC(client) | yes | 1985→376 | `eServer_CONTENTS_MILEAGE_RECEIVE_REWARD_REQ` @csv:372 | KEEP |
| 3 | `eServer_ASSAULT_MODE_USE_ITEM_ACK` | 946 | 946 | 1 / 0 | `AssaultModeUseItem_Ack.cs:10` | ACCOUNT_SENDASYNC(client)\|AGENT_TELL(client-bytes)\|INTERNAL_ACTOR | mixed | 798→946 | `eServer_MESSAGE_READ_ACK` @csv:939 | KEEP |
| 4 | `eServer_Blocking_To_Me_ACK` | 468 | 468 | 1 / 0 | `ClientCheckAutoBanACK.cs:10` | ACCOUNT_SENDASYNC(client) | yes | 687→468 | `eServer_RESETTABLE_COMPETITION_EVENT_REWARD_REQ` @csv:463 | KEEP |
| 5 | `eServer_CONFIRM_NUMBER_FOR_PREVENT_ABUSING_ACK` | 1100 | 1100 | 1 / 0 | `GameRoom_PassVertification.cs:11` | ACCOUNT_SENDASYNC(client) | yes | 2038→1100 | `eServer_COMPETITION_EVENT_PARTY_USER_INFO_ACK` @csv:1091 | KEEP |
| 6 | `eServer_COUPLE_CHANGE_COUPLE_RING_ACK` | 1101 | 1101 | 1 / 0 | `ChangeCoupleRingACK.cs:11` | NO_PRODUCER_FOUND(declared only) | mixed | 1337→1101 | `eServer_SMART_CHANNEL_SCHEDULE_INFO` @csv:1092 | KEEP |
| 7 | `eServer_COUPLE_CHECK_PROPOSE_INFO_ACK` | 1685 | 1685 | 1 / 0 | `CheckProposeInfoACK.cs:10` | NO_PRODUCER_FOUND(declared only) | mixed | 1345→1685 | `eServer_ITEMCUBE_CUBEOPEN_ACK` @csv:1674 | KEEP |
| 8 | `eServer_COUPLE_CREATE_COUPLE_INFO_ACK` | 428 | 428 | 1 / 0 | `eServer_COUPLE_CREATE_COUPLE_I.cs:10` | NO_PRODUCER_FOUND(declared only) | mixed | 142→428 | `<no CSV row>` | KEEP |
| 9 | `eServer_COUPLE_GET_USER_COUPLE_INFO_ACK` | 354 | 354 | 1 / 0 | `CoupleInfoACK.cs:14` | NO_PRODUCER_FOUND(declared only) | mixed | 1684→354 | `eServer_RAINBOWLEAGUE_SEARCHING_FAILED` @csv:351 | KEEP |
| 10 | `eServer_COUPLE_INIT_RECV_PROPOSE_INFO_ACK` | 225 | 225 | 1 / 0 | `InitProposeInfoACK.cs:10` | NO_PRODUCER_FOUND(declared only) | mixed | 1565→225 | `eServer_PIERO_OLYMPIC_GET_INTERRUPT_GROWTHPOINT_REQ` @csv:224 | KEEP |
| 11 | `eServer_COUPLE_MODIFY_COUPLE_INFO_ACK` | 1132 | 1132 | 1 / 0 | `ModifyCoupleInfoACK.cs:10` | NO_PRODUCER_FOUND(declared only) | mixed | 971→1132 | `eServer_DUCTILITY_GET_USER_INFO_ACK` @csv:1123 | KEEP |
| 12 | `eServer_COUPLE_MODIFY_COUPLE_NAME_ACK` | 50 | 50 | 1 / 0 | `ModifyCoupleNameACK.cs:10` | NO_PRODUCER_FOUND(declared only) | mixed | 267→50 | `eServer_STRENGTHEN_GET_FREE_HAMMER_REQ` @csv:49 | KEEP |
| 13 | `eServer_COUPLE_NOTICE_UPDATE_USER_COUPLE_INFO_ACK` | 299 | 299 | 1 / 0 | `UpdateCoupleInfo2ACK.cs:11` | NO_PRODUCER_FOUND(declared only) | mixed | 346→299 | `eRoom_CORUN_MODE_TRIGGER_OBJECT_EVENT_REQ` @csv:297 | KEEP |
| 14 | `eServer_COUPLE_REMOVE_COUPLE_INFO_ACK` | 1503 | 1503 | 1 / 0 | `RemoveCoupleACK.cs:10` | NO_PRODUCER_FOUND(declared only) | mixed | 53→1503 | `eServer_ENCHANT_SYSTEM_REMOVE_SEAL_ACK` @csv:1493 | KEEP |
| 15 | `eServer_COUPLE_UPDATE_USER_COUPLE_INFO_ACK` | 737 | 737 | 1 / 0 | `UpdateCoupleInfoACK.cs:11` | NO_PRODUCER_FOUND(declared only) | mixed | 619→737 | `eServer_FASHION_COORDI_KING_BOOKMARK_ACK` @csv:732 | KEEP |
| 16 | `eServer_DATA_NOTIFIER_COMMAND` | 1272 | 1272 | 2 / 0 | `GameRoom_KickPlayer2.cs:10` | ACCOUNT_SENDASYNC(client)\|INTERNAL_ACTOR | mixed | 1440→1272 | `eRoom_IN_GAME_PORTAL_ACTIVE_ACK` @csv:1263 | KEEP |
| 17 | `eServer_DISCONNECT_FROM_SERVER_ACK` | 1746 | 1746 | 1 / 0 | `DisconnectPacket.cs:11` | ACCOUNT_SENDASYNC(client) | yes | 815→1746 | `eRoom_MULTI_TRAINRUN_MAKE_TEAM_REQ` @csv:1735 | KEEP |
| 18 | `eServer_DUNGEON_RAID_GET_MY_POINT_ACK` | 1867 | 1867 | 1 / 0 | `AssaultRaidPoint.cs:10` | ACCOUNT_SENDASYNC(client) | yes | 1777→1867 | `eServer_GET_ITEM_COLLECTION_INFO_ACK` @csv:1855 | KEEP |
| 19 | `eServer_DUNGEON_RAID_SCHEDULE_INFO_ACK` | 1105 | 1105 | 1 / 0 | `AssaultRaidOpenTime.cs:10` | ACCOUNT_SENDASYNC(client) | yes | 1147→1105 | `eServer_FISHING_REGIST_FARM_MASTER_REWARD_ACK` @csv:1096 | KEEP |
| 20 | `eServer_ENTER_ROOM_ACK` | 91 | 91 | 4 / 0 | `GameRoom_EnterRoomError.cs:10` | ACCOUNT_SENDASYNC(client)\|NO_PRODUCER_FOUND(declared only) | mixed | 1409→91 | `eRoom_CORUN_MODE_CLEAR_TIME_SECTION_REQ` @csv:90 | KEEP |
| 21 | `eServer_ENTER_ROOM_DATA_RECV_BEGIN_ACK` | 1968 | 1968 | 1 / 0 | `GameRoom_EnterRoomOK.cs:10` | ACCOUNT_SENDASYNC(client) | yes | 1567→1968 | `eServer_ONEDAY_BUFF_FINISH_NOTIFY` @csv:1954 | KEEP |
| 22 | `eServer_ENTER_ROOM_DATA_RECV_PROC_ACK` | 404 | 404 | 1 / 0 | `SendFarmItemPos.cs:12` | ACCOUNT_SENDASYNC(client) | yes | 1037→404 | `eServer_DUNGEON_RAID_GET_MY_POINT_REQ` @csv:400 | KEEP |
| 23 | `eServer_FAMILY_CHECK_PROPOSE_CONDITION_ACK` | 529 | 529 | 1 / 0 | `MakeFamilyCheckOKACK.cs:10` | NO_PRODUCER_FOUND(declared only) | mixed | 1451→529 | `eRoom_ROOM_OPTION_MODIFY_PASSWORD_ACK` @csv:524 | KEEP |
| 24 | `eServer_FAMILY_CHECK_PROPOSE_CONDITION_FAILED_ACK` | 747 | 747 | 1 / 0 | `MakeFamilyCheckFailACK.cs:10` | NO_PRODUCER_FOUND(declared only) | mixed | 1627→747 | `eServer_REPORT_BAD_USER_REQ` @csv:741 | KEEP |
| 25 | `eServer_FAMILY_DISSOLVE_FAMILY_ACK` | 452 | 452 | 1 / 0 | `DissolveFamilyOKACK.cs:13` | NO_PRODUCER_FOUND(declared only) | mixed | 465→452 | `eServer_RAINBOWLEAGUE_MINIGAME_POINT_REQ` @csv:447 | KEEP |
| 26 | `eServer_FAMILY_DISSOLVE_FAMILY_FOR_FRIEND_LIST_UPDATE_NOTIFY` | 212 | 212 | 1 / 0 | `DissolveFamilyOKACK2.cs:13` | NO_PRODUCER_FOUND(declared only) | mixed | 1781→212 | `eServer_FASHION_COORDI_KING_COORDI_HISTORY_REQ` @csv:211 | KEEP |
| 27 | `eServer_FAMILY_GET_FAMILY_INFO_ACK` | 1067 | 1067 | 1 / 0 | `FamilyInfoACK.cs:13` | NO_PRODUCER_FOUND(declared only) | mixed | 1302→1067 | `eServer_FISHING_MY_KEEP_NET_REQ` @csv:1058 | KEEP |
| 28 | `eServer_FAMILY_MAKE_FAMILY_ACK` | 697 | 697 | 1 / 0 | `MakeFamilyOKACK.cs:13` | NO_PRODUCER_FOUND(declared only) | mixed | 194→697 | `eRoom_MAKE_FOOT_BOARD_REQ` @csv:692 | KEEP |
| 29 | `eServer_FARM_ACK` | 1958 | 1958 | 16 / 0 | `ChangeFarmMapTypeByItem_Ack.cs:11` | ACCOUNT_SENDASYNC(client)\|ROOM_BROADCAST(client) | yes | 1211→1958 | `eRoom_GUILDFARM_CHANGE_MAP_TYPE_NOTIFY` @csv:1945 | KEEP |
| 30 | `eServer_FISHING_CATCH_FISH_NOTIFY` | 682 | 682 | 2 / 0 | `FishedItem.cs:10` | NO_PRODUCER_FOUND(declared only) | mixed | 236→682 | `eServer_FAMILY_DISSOLVE_FAMILY_REQ` @csv:677 | KEEP |
| 31 | `eServer_FISHING_MY_KEEP_NET_ACK` | 1246 | 1246 | 1 / 0 | `FishNetInfo.cs:12` | NO_PRODUCER_FOUND(declared only) | mixed | 131→1246 | `eServer_DISCONNECT_BY_ADMIN_ACK` @csv:1237 | KEEP |
| 32 | `eServer_FISHING_MY_PICTURE_BOOK_ACK` | 1110 | 1110 | 1 / 0 | `FishRecordInfo.cs:12` | NO_PRODUCER_FOUND(declared only) | mixed | 59→1110 | `eServer_PRODUCE_TR_AUDITION_LIST_REQ` @csv:1101 | KEEP |
| 33 | `eServer_FISHING_PROC_FISHING_ACK` | 635 | 635 | 2 / 0 | `FishingPacket.cs:10` | NO_PRODUCER_FOUND(declared only) | mixed | 1603→635 | `eRoom_MESH_LOADING_END_ACK` @csv:630 | KEEP |
| 34 | `eServer_FISHING_RECEIVE_FROM_KEEP_NET_ACK` | 152 | 152 | 3 / 0 | `CollectFishedItem.cs:13` | NO_PRODUCER_FOUND(declared only) | mixed | 849→152 | `eServer_PRODUCE_TR_AUDITION_REWARD_REQ` @csv:151 | KEEP |
| 35 | `eServer_GAME_RESULT_ACK` | 1126 | 1126 | 2 / 0 | `GameRoom_GameUpdateEXP.cs:11` | NO_PRODUCER_FOUND(declared only)\|ACCOUNT_SENDASYNC(client) | mixed | 1823→1126 | `eServer_RUNNING_MAN2_SHOP_BUY_ITEM_FAILED_ACK` @csv:1117 | KEEP |
| 36 | `eServer_GUILDMATCH_ACTION_NOTIFY` | 1511 | 1511 | 1 / 0 | `GetRivalGuildInfo.cs:11` | ROOM_BROADCAST(client) | yes | 1208→1511 | `eServer_PRODUCE_TR_AUDITION_SCREENING_ACK` @csv:1501 | KEEP |
| 37 | `eServer_GUILDMATCH_GET_PARTY_ID_ACK` | 706 | 706 | 1 / 0 | `GameRoom_JoinGuildMatch.cs:11` | NO_PRODUCER_FOUND(declared only) | mixed | 1991→706 | `eRoom_ASSAULT_MODE_GET_OBJECT_REWARD_ACK` @csv:701 | KEEP |
| 38 | `eServer_GUILDMATCH_MY_PARTYINFO_ACK` | 952 | 952 | 1 / 0 | `GameRoom_UpdateGuildMatchRoomI.cs:11` | ROOM_BROADCAST(client)\|ACCOUNT_SENDASYNC(client) | yes | 1233→952 | `eServer_FREE_PASS_USER_INFO_ACK` @csv:945 | KEEP |
| 39 | `eServer_GUILDMATCH_RANK_ACK` | 1002 | 1002 | 1 / 0 | `GuildMatch_GetRankRange.cs:12` | NO_PRODUCER_FOUND(declared only) | mixed | 1597→1002 | `eRoom_ASSAULT_MODE_CHARGE_CHARACTER_ENERGY_ACK` @csv:994 | KEEP |
| 40 | `eServer_GUILDMATCH_RANK_MY_GUILD_ACK` | 1668 | 1668 | 1 / 0 | `GuildMatch_GetRankMyGuild.cs:11` | NO_PRODUCER_FOUND(declared only) | mixed | 632→1668 | `eServer_COMPETITION_EVENT_POINT_ADD_USE_ITEM_FAILEDACK` @csv:1657 | KEEP |
| 41 | `eServer_GUILDMATCH_SEARCHING_PARTY_CANCEL_ACK` | 668 | 668 | 1 / 0 | `CancelLookingForGuildMatch.cs:10` | ROOM_BROADCAST(client) | yes | 258→668 | `eServer_FRONTIER_CHANNEL_TEAMPOINT_ACK` @csv:663 | KEEP |
| 42 | `eServer_GUILDMATCH_SEARCHING_PARTY_RETRY` | 411 | 411 | 1 / 0 | `CannotFindGuildForMatch.cs:10` | ACCOUNT_SENDASYNC(client) | yes | 1232→411 | `eServer_ITEM_MANUFACTURE_COOL_TIME_ACK` @csv:407 | KEEP |
| 43 | `eServer_GUILDMATCH_SEARCHING_PARTY_START_ACK` | 620 | 620 | 1 / 0 | `LookingForGuildMatch.cs:10` | ROOM_BROADCAST(client) | yes | 1150→620 | `eServer_MISSION_USER_MISSION_GROUP_ADD_REQ` @csv:615 | KEEP |
| 44 | `eServer_HERO_CLASS_SORTED_GAME_INDICES_NOTIFY` | 916 | 916 | 1 / 0 | `GameRoom_SortedHeroClassGameIn.cs:10` | ROOM_BROADCAST(client) | yes | 596→916 | `eServer_QUEST_INTERROGATION_QUESTION_REQ` @csv:909 | KEEP |
| 45 | `eServer_ITEM_ONOFF_ACK` | 1408 | 1408 | 1 / 0 | `ITEM_ONOFF_ACK.cs:10` | ROOM_BROADCAST(client)\|ACCOUNT_SENDASYNC(client) | yes | 716→1408 | `eServer_RAINBOWLEAGUE_DISPOSITION_REWARD_FAILED_ACK` @csv:1399 | KEEP |
| 46 | `eServer_KICK_PLAYER_REQ` | 363 | 363 | 1 / 0 | `GameRoom_KickPlayer.cs:10` | ROOM_BROADCAST(client)\|AGENT_TELL(client-bytes)\|INTERNAL_ACTOR\|ACCOUNT_SENDASYNC(client) | mixed | 2050→363 | `<no CSV row>` | KEEP |
| 47 | `eServer_LEAVE_ROOM_ACK` | 1870 | 1870 | 1 / 0 | `GameRoom_RemoveRoomUser.cs:10` | ROOM_BROADCAST(client)\|INTERNAL_ACTOR | mixed | 1553→1870 | `eServer_COMPETITION_EVENT_LAST_CHAOS_TURN_STATE_NOTIFY` @csv:1858 | KEEP |
| 48 | `eServer_LEAVE_ROOM_TO_ME_ACK` | 723 | 723 | 1 / 0 | `GameRoom_LeaveRoomUser_0XA9.cs:10` | ACCOUNT_SENDASYNC(client)\|AGENT_TELL(client-bytes)\|INTERNAL_ACTOR | mixed | 1715→723 | `eServer_Xigncode_CS_Step1` @csv:718 | KEEP |
| 49 | `eServer_LEVEL_UP_ACK` | 223 | 223 | 1 / 0 | `GameRoom_LevelUP.cs:10` | ACCOUNT_SENDASYNC(client) | yes | 463→223 | `eServer_FASHION_COORDI_KING_SCREENING_ACK` @csv:222 | KEEP |
| 50 | `eServer_LEVEL_UP_ME_ACK` | 498 | 498 | 1 / 0 | `UserLevelUPEXPInfo.cs:10` | ACCOUNT_SENDASYNC(client) | yes | 1478→498 | `eServer_COMPETITION_EVENT_GAME_STATE_ACK` @csv:493 | KEEP |
| 51 | `eServer_MAKE_ROOM_FAILED_ACK` | 732 | 732 | 1 / 0 | `GameRoom_CreateRoomError.cs:10` | ACCOUNT_SENDASYNC(client) | yes | 694→732 | `eServer_ROOM_LIST_ACK` @csv:727 | KEEP |
| 52 | `eServer_MISSION_RECEIVE_ROOM_RESULT_FOR_MISSION_CHECK_NOTIFY` | 1095 | 1095 | 1 / 0 | `GameRoom_Result.cs:10` | ACCOUNT_SENDASYNC(client) | yes | 557→1095 | `eServer_ANNIVERSARY_GET_RECEIVED_REWARD_GRADE_LIST_ACK` @csv:1086 | KEEP |
| 53 | `eServer_MISSION_USER_MISSION_UPDATE_ACK` | 1903 | 1903 | 1 / 0 | `GameRoom_FF3F02.cs:10` | NO_PRODUCER_FOUND(declared only) | mixed | 585→1903 | `eServer_MISSION_GIVE_REWARD_STEP_REQ` @csv:1890 | KEEP |
| 54 | `eServer_MYROOM_ACK` | 1525 | 1525 | 2 / 0 | `UseCoupleExpAddItemFail_ACK.cs:10` | NO_PRODUCER_FOUND(declared only) | mixed | 999→1525 | `eServer_GRADED_OPTIONAL_MISSION_GET_USER_INFO_ACK` @csv:1515 | KEEP |
| 55 | `eServer_NEW_ROOM_USER_ACK` | 1936 | 1936 | 1 / 0 | `GameRoom_SendPlayerInfo.cs:51` | ACCOUNT_SENDASYNC(client) | yes | 605→1936 | `eServer_JOURNEY_TO_THE_WEST_JOIN_PARTY_ACK` @csv:1923 | KEEP |
| 56 | `eServer_NOTICE_MSG_ACK` | 1035 | 1035 | 2 / 0 | `LevelUPNotice.cs:10` | NO_PRODUCER_FOUND(declared only) | mixed | 256→1035 | `eServer_CONTENTS_MILEAGE_USE_QUICK_PASS_REQ` @csv:1026 | KEEP |
| 57 | `eServer_NUMBER_FOR_PREVENT_ABUSING_ACK` | 1596 | 1596 | 1 / 0 | `GameRoom_GetVertificationInfo.cs:11` | ACCOUNT_SENDASYNC(client) | yes | 214→1596 | `eServer_REPORT_SYSTEM_REGISTER_REQ` @csv:1585 | KEEP |
| 58 | `eServer_ROOMKIND_ENTRY_CONDITION_ACK` | 1098 | 1098 | 1 / 0 | `AssaultModeAttackLimitInfo.cs:12` | ACCOUNT_SENDASYNC(client) | yes | 1393→1098 | `eServer_PRIVATE_PUZZLE_RESET_ACK` @csv:1089 | KEEP |
| 59 | `eServer_ROOM_LIST_ACK` | 436 | 436 | 1 / 0 | `GameRoom_GetRoomList.cs:22` | NO_PRODUCER_FOUND(declared only) | mixed | 732→436 | `eServer_EVENT_PICK_BOARD_USE_ACK` @csv:431 | KEEP |
| 60 | `eServer_STORAGE_ITEM_UPDATE` | 230 | 230 | 2 / 0 | `GameRoom_DeleteKeepItem.cs:11` | ACCOUNT_SENDASYNC(client)\|INTERNAL_ACTOR\|ROOM_BROADCAST(client) | mixed | 199→230 | `eServer_FARM_HARVEST_ITEM_EXCHANGE_REWARD_FAILED_ACK` @csv:229 | KEEP |
| 61 | `eServer_SUBJECTKING_QUESTION_ACK` | 2214 | 2214 | 1 / 0 | `SubjectKing_GetQuestionAck.cs:11` | ROOM_BROADCAST(client) | yes | 2214→2214 | `eServer_SUBJECTKING_QUESTION_ACK` @csv:2167 | KEEP |
| 62 | `eServer_TOWER_OF_ORDEAL_EVENT_ENTER_ACK` | 2105 | 2105 | 1 / 0 | `TowerEvent_Enter_ACK.cs:12` | ACCOUNT_SENDASYNC(client) | yes | 2105→2105 | `eServer_TOWER_OF_ORDEAL_EVENT_ENTER_ACK` @csv:2089 | KEEP |
| 63 | `eServer_TOWER_OF_ORDEAL_EVENT_GETITEM_ACK` | 2107 | 2107 | 1 / 0 | `TowerEvent_GetBox_ACK.cs:10` | ACCOUNT_SENDASYNC(client) | yes | 2107→2107 | `eServer_TOWER_OF_ORDEAL_EVENT_GETITEM_ACK` @csv:2091 | KEEP |
| 64 | `eServer_TOWER_OF_ORDEAL_EVENT_GIVEUP_ACK` | 2110 | 2110 | 1 / 0 | `TowerEvent_GiveUP_ACK.cs:10` | ACCOUNT_SENDASYNC(client)\|INTERNAL_ACTOR | mixed | 2110→2110 | `eServer_TOWER_OF_ORDEAL_EVENT_GIVEUP_ACK` @csv:2094 | KEEP |
| 65 | `eServer_TOWER_OF_ORDEAL_EVENT_GetBoxList_ACK` | 2112 | 2112 | 1 / 0 | `TowerEvent_UserGetItemInfo_ACK.cs:10` | ACCOUNT_SENDASYNC(client) | yes | 2112→2112 | `eServer_TOWER_OF_ORDEAL_EVENT_GetBoxList_ACK` @csv:2096 | KEEP |
| 66 | `eServer_TOWER_OF_ORDEAL_EVENT_OPENINFO_ACK` | 2100 | 2100 | 1 / 0 | `TowerEvent_TimeInfo_ACK.cs:12` | ACCOUNT_SENDASYNC(client)\|INTERNAL_ACTOR\|ROOM_BROADCAST(client) | mixed | 2100→2100 | `eServer_TOWER_OF_ORDEAL_EVENT_OPENINFO_ACK` @csv:2084 | KEEP |
| 67 | `eServer_TOWER_OF_OREDEAL_ITEMINDEX_NOTIFY` | 2113 | 2113 | 2 / 0 | `TowerEvent_RemainBox2_ACK.cs:13` | ACCOUNT_SENDASYNC(client)\|INTERNAL_ACTOR\|ROOM_BROADCAST(client)\|NO_PRODUCER_FOUND(declared only) | mixed | 2113→2113 | `eServer_TOWER_OF_OREDEAL_ITEMINDEX_NOTIFY` @csv:2097 | KEEP |
| 68 | `eServer_UPDATE_GUILD_INFO_ACK` | 1009 | 1009 | 1 / 0 | `GameRoomUpdateGuildACK3.cs:10` | ROOM_BROADCAST(client) | yes | 1981→1009 | `eServer_POINT_GATHERING_ADD_POINT_BY_POTION_REQ` @csv:1001 | KEEP |
| 69 | `eServer_WEDDING_DIVORCE_ACK` | 1652 | 1652 | 1 / 0 | `WeddingDivorceACK.cs:10` | NO_PRODUCER_FOUND(declared only) | mixed | 1118→1652 | `eServer_AnimalRacing_PET_TRAINING_FAILED_ACK` @csv:1641 | KEEP |
| 70 | `eServer_WEDDING_INIT_DIVORCE_REQUEST_INFO_ACK` | 1436 | 1436 | 1 / 0 | `WeddingDivorceRejectACK.cs:10` | NO_PRODUCER_FOUND(declared only) | mixed | 179→1436 | `eServer_PIERO_POSTBOX_RECEIVE_REWARD_REQ` @csv:1427 | KEEP |
| 71 | `eServer_WEDDING_SUIT_FOR_DIVORCE_ACK` | 1222 | 1222 | 1 / 0 | `WeddingSuitForDivorceACK.cs:10` | NO_PRODUCER_FOUND(declared only) | mixed | 1136→1222 | `eServer_PARK_ROOM_LIST_REQ` @csv:1213 | KEEP |

Reading notes that matter for the audit's conclusions:

* **`ClientFacing` is a derived label, not a judgement:** `yes` when **every** traced destination of the emitting serializer is a client path, `mixed` otherwise, `read-only` when the symbol only appears on the read side. That rule is what makes the 42 `mixed` rows heterogeneous, and the split matters for the honesty of this audit:

| `mixed` sub-category | rows | What it means |
|---|---:|---|
| destination set contains `NO_PRODUCER_FOUND(declared only)` | 34 (31 of them have that as their only destination) | the serializer that writes the opcode is never instantiated by `new <Class>(` anywhere in RoomServer sources, so **whether that packet ever reaches a client is UNKNOWN from source** — recorded as unknown, not asserted either way |
| destination set contains an internal/envelope path (`INTERNAL_ACTOR` / `AGENT_ROOM_ENVELOPE` / `AGENT_TELL`) | 9 | the same serializer is used both toward the client and inside the internal namespace — the rows where a value change could in principle have had internal reach |
| a client destination present alongside a non-client one | 11 | mixed by the rule above |

  Mixed destination was a stop condition for anything beyond a value comparison. None of these rows diverged from the Agent copy, so no action here depends on resolving the ambiguity, and neither aligned symbol sits in the no-producer bucket: `eServer_LEVEL_UP_ME_ACK` traces to `ACCOUNT_SENDASYNC(client)`.
* **`absent` in the manifest column would mean the name has no R187237 row**, i.e. translation could never reach it even with the gates ON. No row in this table reports `absent`, so the whole 71-symbol used surface is represented in the manifest.
* **`absent` in the manifest column would mean the name has no R187237 row**, i.e. translation could never reach it even with the gates ON. No row in this table reports `absent`, so the whole 71-symbol used surface is represented in the manifest.
* The `CSV name at that number` cell is the name the **client CSV** gives to the number the Room copy declares. It is shown for the conflict it documents, not as a target: several rows show a number whose client meaning is unrelated to the server-side name (the level-up row in §2 is the clearest case). No row was aligned to a CSV name, and none should be.
* The two aligned symbols are not both in this table: `eServer_GET_EXP_ACK` is declared in the Room copy but has **zero references anywhere in RoomServer**, so it falls outside the used surface the instrument builds rows from. It is still part of the declared-divergence census, which is what drove the §2 decision.
* `tools/room_opcode_alignment_audit.js` supersedes the Increment-6 census script, which scanned only `RoomServer/RoomServer.Packet.Send` and only bare `WriteOP(eXxx)` tokens. Widening the scan is what turned up the 262 internal-enum sites and the 27 numeric sites that the narrower instrument never saw.

## 2. Room enum changes, with source evidence

Exactly **two** shipped lines changed in `RoomServer/RoomServer.Structuring.Opcode/Opcodes.cs`, and no other file in either server process except the four diagnostic/config files listed in §4:

| Symbol | Line | Before | After | Evidence that this is the Agent canonical logical value |
|---|---|---|---|---|
| `eServer_LEVEL_UP_ME_ACK` | `RoomServer/RoomServer.Structuring.Opcode/Opcodes.cs:323` | `1375` | `498` | `AgentServer/AgentServer.Structuring.Opcode/Opcodes.cs:331` declares `eServer_LEVEL_UP_ME_ACK = 498`; manifest row `R187237OpcodeTable.cs:495` = `Entry("eServer_LEVEL_UP_ME_ACK", 1478, 498)` |
| `eServer_GET_EXP_ACK` | `RoomServer/RoomServer.Structuring.Opcode/Opcodes.cs:38` | `1920` | `140` | `AgentServer/.../Opcodes.cs:42` declares `eServer_GET_EXP_ACK = 140`; manifest row `R187237OpcodeTable.cs:449` = `Entry("eServer_GET_EXP_ACK", 1332, 140)` |

Safety conditions checked before each edit (all four had to hold; they were re-checked after the edit by §1's instrument and §7's tests):

1. **No read-side use.** `eServer_LEVEL_UP_ME_ACK` has exactly one reference in all of RoomServer — the serializer `RoomServer/RoomServer.Packet.Send/UserLevelUPEXPInfo.cs:10`. `eServer_GET_EXP_ACK` has **zero** references outside its own declaration line (`RoomServer.Structuring.Opcode/Opcodes.cs:38`). `grep -rn eServer_GET_EXP_ACK RoomServer --include=*.cs` and the same for `LEVEL_UP_ME_ACK` were the inputs to the `ReadSites` column. Therefore no `switch`/`case`/comparison in RoomServer could change behaviour.
2. **Target value unoccupied in the Room copy.** Post-edit `RoomDeclaredDivergenceCensus.tsv` is header-only and the duplicate-value census reports 0 duplicate values inside the Room client copy, so `498` and `140` are not claimed by another Room name (`TargetTakenBy` column empty for both).
3. **Producer equivalence across the two processes.** `AgentServer/AgentServer.Packet.Send/UserLevelUPEXPInfo.cs` and `RoomServer/RoomServer.Packet.Send/UserLevelUPEXPInfo.cs` are field-for-field identical in what they serialize — `ns.WriteOP(Opcodes.eServer_LEVEL_UP_ME_ACK); ns.Write(short type); ns.Write(int level); ns.Write(long expvalue);` — the files differ only in their `using`/`namespace` lines (so **not** byte-identical; the "byte-identical serializers" phrasing carried into Increment 6 was checked and corrected here). Both write the *name*, so with the enums aligned, both processes now put the same logical value on the wire.
4. **Same declared client baseline.** Both copies still open with `/// Wire opcode IDs for client R186632 (1.3.4.1).` — the alignment moves Room toward the shared canonical baseline, it does not retarget Room at R187237.

What the alignment *does* change, verified end-to-end on the built binaries:

* **TX-hook input for Room-authored packets.** `RoomServer/RoomServer.Structuring/Account.cs:240` `SendAsync(NetPacket)` → `AgentConnect.Tell(bytes)` (`:249`) → `AgentServer/AgentServer.Network.Connection/ClientConnection.cs:178` `Receive<byte[]>` → `:180` `clientConnection.SendAsync(packet)` → `:231` `EncryptPacket(packet)` → `:245` reads the logical value `packet[0]|packet[1]<<8` → `:246` `Profile.Tx.Resolve(logicalOp)`. Before this increment the value handed to that hook for a Room level-up was **1375**, which is not a key in the TX manifest at all (DG-02 coverage hole); it is now **498**, which the manifest does key (`1478 ← 498`). Same for 1920 → 140.
* **Removal of a live wrong-dispatch exposure.** With translation OFF, a Room `UserLevelUPEXPInfo` previously reached the client as raw **1375**, which R187237's own table calls `eServer_RAINBOWLEAGUE_SEARCHING_CANCEL_ACK` (`csv:1366`), and `1920` = `eRoom_AIR_SHIP_FISHING_REGION_UPDATE_NOTIFY` (`csv:1907`). Both are now emitted as 498 / 140.

What the alignment explicitly **does not** claim: it does not make the level-up packet correct for R187237. With translation still OFF the client receives logical **498** as raw **498**, and R187237 names raw 498 `eServer_COMPETITION_EVENT_GAME_STATE_ACK` (`csv:493`; proven live against the built exe in §4). Only TX activation on the approved pair `498 → 1478` could make it correct, and that is still gated on external capture evidence (E-1/E-9) plus a separate activation approval.

Categories required by the task, and what landed in them:

* **Align:** the two symbols above (declared divergence between the Room copy and the Agent canonical copy; usage evidence clean).
* **Keep:** the other 69 used symbols — Room value already equals Agent value, so any change would be gratuitous. 42 of them are labelled `mixed` in the client-facing column; that label is derived from their traced destinations and covers three different situations (9 genuinely straddle a client and an internal path, 34 have no construction site in RoomServer at all, 11 mix a client and a non-client destination) — see the breakdown under §1. None of their values were touched.
* **Blocked:** none required a blocked verdict. Two things are recorded instead of guessed: (a) the 169 Agent-only members (Room copy has no declaration at all) — adding them to Room is a *protocol authorship* decision, not an alignment, and was not done; (b) `DG-02` (Room-authored packets are producer-blind in the register/manifest) remains an open architecture decision, and per instruction **no `AuthorProcess`/`EmitProcess` machinery was introduced** to compensate.

## 3. Internal namespace preservation evidence

Nothing in the Room↔Agent internal protocol surface was touched. Measured after the final build, four ways:

| Namespace / file | Proof | Value |
|---|---|---|
| `RoomServer.Structuring.Opcode.RoomOpcodes` (`RoomServer/RoomServer.Structuring.Opcode/RoomOpcodes.cs`) | sha1 of file | `f28a298c8bca1dea3c1a9022d9bb83fda4f1a87f` — identical to the Increment-6 snapshot; mtime 2026-10-28 |
| `AgentServer.Structuring.Opcode.RoomOpcodes` (`AgentServer/AgentServer.Structuring.Opcode/RoomOpcodes.cs`) | sha1 of file | `1c7c3fbbe881fc20627587c05b983caee98ae644`, unchanged; file mtime 2026-10-28 |
| `eRoomAgentProtocol` both copies (`RoomServer/TRCommon.Protocol/eRoomAgentProtocol.cs`, `AgentServer/TRCommon.Protocol/eRoomAgentProtocol.cs`) | sha1 | both `da2d29c012e42a3d0d52a24fac0f091f012935ba` — still byte-identical to each other and to the snapshot |
| compiled enums, from `bin/RoomServer.exe` / `bin/AgentServer.exe` / `packages/NetMsg.dll` by reflection | member counts + spot values | `RoomOpcodes` 266 members, `eRoom_UPDATE_AVATAR_INFO = 2014`, max 2305 — identical in both processes; `eRoomAgentProtocol` 313 members, `eRoomAgentProtocol_WRAP_ROOM_REQ = 10017`, max 10311 — identical in both; `NetMsg.Room.RMProtocol` 39 members, underlying type `Byte`, max 39, `AG_TO_RM_TO_User = 22`, `AG_TO_RM_TO_User_OnlyMe = 38` |
| emitting sites | instrument counters | 262 `WriteOP` sites reference the **internal** enums (`RoomOpcodes.` / `eRoomAgentProtocol.` / `eRoomProtocol.`); none of them, nor any of the 27 numeric/unqualified `WriteOP` sites, were edited |
| `RM_Packet{Session,data}` envelope | grep of shipped sources | `ServerStatus.ToRoomServer(new RM_Packet …)` producers (`AgentServer.Packet/GameRoomHandle.cs:150,173`, `TowerEvent.cs:27,40,53`) untouched |

The full per-symbol value census for the internal enums is in `reports/Task12/RoomInternalNamespaceSnapshot.json` (regenerated by the audit instrument in this increment and byte-equal in its hash fields to the Increment-6 snapshot).

## 4. B-10 / B-14 diagnostic improvements (shipped code)

`AgentServer/AgentServer.Network/ProtocolDump.cs` was rewritten (521 lines, same public entry points: `Rx`, `Tx`, `Unhandled`, `Describe`). `Conf.cs`, `Form1.cs`, `bin/settings.ini` and one log line in `ClientConnection.cs` carry the configuration and the corrected log format. **No packet bytes are read or rewritten by any of it, and no protocol behaviour changed** — §7 case 12 and §9 prove the gates, lists and resolvers are untouched.

**B-14 — raw wire vs logical are now separate, individually named columns.** The TSV row schema is 18 columns (`ProtocolDump.cs:44`):
`time dir phase raw_opcode raw_name raw_name_evidence logical_opcode logical_name logical_name_evidence mapping_applied scope pkt_len cap_len truncated flag ip inner_raw_unresolved hex`
and `opcodes_seen.tsv` is 11 columns (`:45`) with the same basis separation. Consequences of the fix, all covered by tests:

* `mapping_applied` (`yes`/`no`) makes a translated row self-describing; `flag` carries `remap` when the two bases differ and `UNHANDLED` for unhandled RX.
* The legacy `1077 → "ALIAS_CLIENT_LOGIN_TIMEOUT_REPORT"` behaviour was a *name override*. It is now only a labelled flag (`:205`), appended as `+ALIAS_CLIENT_LOGIN_TIMEOUT_REPORT`, and the numeric name columns keep their own basis — a reader can no longer mistake an alias literal for a decoded name.
* The ~60 pps live-spam suppression sets were split by the basis they were actually compared against (`:64` `LiveRawWires = {322}` raw, `:65` `LiveLogicalOpcodes = {699, 648}` logical). With translation OFF the two bases coincide, so this is measurement-neutral today; it removes the ambiguity that would have made the filter wrong the moment a mapping is enabled.
* The `opcodes_seen` dedup key is now `dir + raw + logical`. The old raw-only key hid the S->C row of a wire number already seen as C->S.
* `inner_raw_unresolved` is the little-endian read of `body[2..3]`, explicitly labelled as an unresolved raw read, never a decoded opcode.
* The RX log line in `ClientConnection.cs:432` prints both bases and both provenances: `RX raw={wire} logical={num} map={yes|no} bytes=… scope=AgentServer/OuterGameProtocol raw_name=…[CSV_UNIQUE] logical_name=…[AGENT_OPCODES_ENUM] login:… ip:…`.

**B-10 — the name column is no longer `?`.** `LoadWireNames()` (`:454`) reads `tools/trgame_client_opcodes.tsv` from three candidate paths (`tools\…`, `..\tools\…`, `…` in CWD); `BuildLogicalNames()` (`:421`) reflects the Agent `Opcodes` enum. Every label carries its evidence string, and unknown values stay unknown: `UNKNOWN_NOT_IN_WIRE_NAME_TABLE` / `NAME_TABLE_ABSENT` for the raw basis, `NOT_IN_AGENT_OPCODES_ENUM` for the logical basis, `AGENT_OPCODES_ENUM_DUP_VALUE(a|b)` for the 3 duplicate values inside the Agent enum itself. Live proof against the **built** exe with CWD = `bin\`:

```
NameTablePath   = D:\TRTH_SERVER_20261028-main\tools\trgame_client_opcodes.tsv
NameTableRowCount = 2450        NameTableError = (empty)
Describe(1478, 498) = scope=AgentServer/OuterGameProtocol raw_name=eServer_LEVEL_UP_ME_ACK[CSV_UNIQUE] logical_name=eServer_LEVEL_UP_ME_ACK[AGENT_OPCODES_ENUM]
Describe(498, 498)  = scope=AgentServer/OuterGameProtocol raw_name=eServer_COMPETITION_EVENT_GAME_STATE_ACK[CSV_UNIQUE] logical_name=eServer_LEVEL_UP_ME_ACK[AGENT_OPCODES_ENUM]
```
The second line is the honest statement of where R187237 stands today: the number the server would send (498) is the client's *competition-event* opcode.

**B1 — body capture is opt-in, bounded, and no longer capped at 256 bytes by design.** Policy chain `ResolveCaptureBytes(live, fullBody, verboseMarker, configuredMaxBytes)` (`:138`), measured on the built exe: live-spam row → **16 B**; `ProtocolCaptureFullBody=false` → **256 B** (legacy window preserved, no extra bodies stored); `=true` → **65536 B**; `ClampCaptureBytes` (`:156`) floors at 256 and ceilings at 4 MiB regardless of configuration. Rows always carry `pkt_len / cap_len / truncated`, so a short row can never be read as a full body. Storage is bounded by `AddBounded` (`:293`) + `RotateIfNeeded` (`:344`): per-path byte budget ≈ `ProtocolDumpMaxFileBytes/8` between size checks, numbered rotations `.1 … .ProtocolDumpKeepRotations`, header rewritten on the new base file, and a pre-existing file whose first line does not match the current schema is rolled aside once to `.pre-current-schema` instead of being silently mixed with new-schema rows.

Configuration, all four keys optional — absent keys keep the compiled defaults (`Form1.cs:652-666`, read after `EnableTxTranslation`):

| Key | Compiled default (`Conf.cs`) | `bin/settings.ini` | Effect when off |
|---|---|---|---|
| `ProtocolCaptureFullBody` | `false` (`Conf.cs:227`) | `false` (`:36`) | legacy 256-byte hex window, no extra bodies |
| `ProtocolCaptureMaxBytes` | `65536` (`:234`) | `65536` (`:37`) | still clamps the legacy/verbose branches |
| `ProtocolDumpMaxFileBytes` | `8388608` (`:237`) | `8388608` (`:38`) | rotation still bounds every dump file |
| `ProtocolDumpKeepRotations` | `4` (`:240`) | `4` (`:39`) | bounded on-disk footprint |

`ProtocolDebug=true` is unchanged at `bin/settings.ini:29`; `ProtocolDump.Write` still returns first thing when it is false (`Conf.cs` default off), and test case 9 proves no dump file is created in that state. `Form1.cs:668-669` logs the resolved capture settings and the name-table path/rows at boot so the operator can see which instrument they are about to trust.

## 5. CSV-derived opcode name lookup: provenance and limitations

`tools/gen_client_opcode_name_table.js` (new) reads only `csv/trgame_unpacked_opcode.csv` and writes `tools/trgame_client_opcodes.tsv` + `tools/trgame_client_opcodes.provenance.json`. Determinism was proven by regenerating twice: the TSV sha1 is stable at `139712bf77bb8f69fd015d2eec2765947f69bc0c`.

| Field | Value |
|---|---|
| source | `csv/trgame_unpacked_opcode.csv`, sha1 `2cbc2431d66f74cea9b71d796a1d2a7ebf41f3c1` |
| header guard | first line must be exactly `Opcode,Name,Wire`, else the generator aborts |
| column semantics | col0 `Opcode` = the **only** column used as a wire opcode; col1 `Name`; col2 `Wire` = truncated payload signature, **never** an opcode — counted and ignored (`payloadSignatureCellsIgnored = 863`) |
| coverage | 2452 CSV lines → 2450 rows used, 2450 distinct wires, 0 non-numeric/empty/out-of-range skips |
| conflicts | `CSV_CONFLICT_NAMES = 0` for this CSV; a conflicting wire would be emitted as `name=AMBIGUOUS` with all candidates retained in column 5 |
| emitted row | `wire ⇥ name ⇥ source_opcode_column ⇥ name_evidence ⇥ candidate_names` — `ProtocolDump.LoadWireNames` consumes col0/col1/col3(/col5) |
| evidence ceiling | `CSV/name matching only. Not CAPTURE_CONFIRMED, not BodyVerified.` |

Limitations recorded in the provenance file and repeated here because they bind every downstream claim:

1. A name in this table proves that **this CSV** maps that number to that name. It does not prove the R187237 client dispatches that number under that name, and it is not evidence about the body.
2. The table therefore cannot promote any mapping. `ProtocolDump` labels every wire name `CSV_*` and every logical name `AGENT_OPCODES_ENUM`, so a dump row shows two provenances side by side and no column can be mistaken for a capture-confirmed fact.
3. The CSV covers client opcodes only. Room-internal namespaces (`RoomOpcodes`, `eRoomAgentProtocol`, `RMProtocol`) are absent from it by design; those numbers stay `UNKNOWN_NOT_IN_WIRE_NAME_TABLE` in this instrument, which is the correct answer rather than an invented name.
4. `generatedAtUtc` is deliberately `REDACTED` in the shipped provenance JSON so the artifact stays byte-stable across regenerations (a timestamp would have made the sha1 non-reproducible).
5. This resolves the *name half* of `E-4`. It does not produce the missing **capture** evidence (E-1/E-2/E-3/E-9) and does not change the NAME_MATCHED classification of any register entry.

## 6. Raw vs logical numeric-gate audit

Every numeric opcode comparison in the two files the task named, its basis, and whether Increment 7 changed it. Behavioural gates are documented, not "fixed" — flipping a gate's basis would change dispatch, which this increment forbids.

| Site | Expression | Basis | Behaviour touched? |
|---|---|---|---|
| `ClientConnection.cs:425` | `num = Profile.Rx.Resolve(wire)` | raw in → logical out (RX-01 boundary) | no — gate OFF, list empty ⇒ identity |
| `ClientConnection.cs:426` | `ProtocolDump.Rx(wire, num, …)` | both bases recorded | **improved** (basis-labelled columns) |
| `ClientConnection.cs:430` | `wire != 322 && wire != 1254` (log-suppression filter) | **raw/wire** basis — 322 and 1254 are client wire numbers (`tools/trgame_client_opcodes.tsv` rows 322/1254), and the filter sits on the wire variable | no behaviour change: the values are compared against the same variable as before; comment now states the basis and the log line itself now prints both bases |
| `ClientConnection.cs:436` | `wire == 1 \|\| num == 1` (LOGIN_REQ hex line) | both | no — kept on either side so the line survives a future RX activation |
| `ClientConnection.cs:440` | `if (wire >= 8192)` → `DDOS_Filter(IP,2)` + `Disconnect()` | **raw/wire** | **deliberately unchanged** — this is a protocol-behavioural gate; re-basing it would change which packets disconnect a client |
| `ClientConnection.cs:448` | pre-login whitelist, 11 `num != (ushort)Opcodes.eXxx` terms | **logical** | unchanged — correct basis (it compares the resolved value) |
| `ClientConnection.cs:1811` | `PackedAckMap.TrySendEmptyAck(this, wire, …)` | **raw/wire** | unchanged |
| `ClientConnection.cs:1815` | `LobbyUnhandledHandle.TryHandle(this, num, …)` | **logical** | unchanged |
| `ClientConnection.cs:1822` | `ProtocolDump.Unhandled(wire, num, …)` | both | improved (basis-labelled) |
| `ProtocolDump.cs:64` | `LiveRawWires = {322}` | **raw/wire** (legacy comparison was against the raw value) | basis now explicit, values unchanged |
| `ProtocolDump.cs:65` | `LiveLogicalOpcodes = {699, 648}` | **logical** (legacy compared these against the logical value) | basis now explicit, values unchanged |
| `ProtocolDump.cs:205` | `wire == 1077 \|\| logical == 1077` | either, but now only sets a *flag* | **diagnostic mistake corrected**: previously overwrote the name column, now appends `+ALIAS_CLIENT_LOGIN_TIMEOUT_REPORT` and leaves both name columns on their own bases |
| `ProtocolDump.cs:112` | `IsLiveSpam(rawWire, logical)` | per-basis lookup | signature makes the basis part of the call |
| `ProtocolDump.cs:246` (`mapping_applied`) | `wire != logical` | both | new column |
| `ProtocolDump.cs:181` (`flag == "remap"`) | `wire != logical` | both | unchanged semantics, now labelled |
| `ProtocolDump.cs:271` (`SeenKeys`) | `dir + raw + logical` | both, per direction | **diagnostic mistake corrected** (raw-only key hid rows) |
| `ProtocolDump.cs:369` (`Tx` parameter order) | `(logical, wire, …)` matching the single call site `ClientConnection.cs:258` | both | parameter names now say which is which; order unchanged |

Two diagnostic defects found and fixed here were real: the alias-name override and the seen-key dedup collapse. Everything else on this list was already comparing the right variable; what it lacked was a statement of *which* basis that variable is, which is now in the data itself rather than in the reader's head.

## 7. Regression test results

`bash tools/run_increment7_acceptance.sh` compiles the **real shipped** sources (`Conf.cs`, `ProtocolDump.cs`, both `Opcodes.cs` copies, both `RoomOpcodes.cs`, the resolvers/profile/manifest/descriptor/register/catalog files, `eRoomAgentProtocol.cs`, Room's `PacketWriter.cs`) together with `tools/tests/Increment7RoomAlignmentAndCaptureReadiness.cs` and runs it from the repo root.

| Suite | Result |
|---|---|
| `tools/run_rx_acceptance.sh` | EXIT 0 — 46 PASS / 0 FAIL |
| `tools/run_descriptor_acceptance.sh` | EXIT 0 — 30 PASS / 0 FAIL |
| `tools/run_tx_collision_proof.sh` | EXIT 0 — 32 PASS / 0 FAIL |
| `tools/run_protocol_surface_acceptance.sh` | EXIT 0 — 62 PASS / 0 FAIL |
| `tools/run_increment7_acceptance.sh` (new) | EXIT 0 — **80 PASS / 0 FAIL** |
| total | **250 PASS / 0 FAIL** |

The 13 required regression cases map onto the suite as follows (case → section of the new file):

| Required case | Where | What it asserts |
|---|---|---|
| 1 every changed Room member == Agent canonical logical | §1 + §12 of the suite | reflection over both enums: 588 shared names, **0** value divergences; the manifest now contains `Entry(1332,140)` and `Entry(1478,498)`; matrix 71/71 `MATCH` |
| 2 internal Room protocol values unchanged | §2 | file sha1s of both `RoomOpcodes.cs` and both `eRoomAgentProtocol.cs` copies vs the snapshot; 266/266 member counts; `RMProtocol` byte-underlying/max 39; Room client copy still `842b3429…` |
| 3 Room → Agent → Client TX path hands the correct logical opcode to the hook | §3 | the **real** Room `PacketWriter.WriteOP(eServer_LEVEL_UP_ME_ACK)` → header bytes `242-1` → decoded **498**; `Profile.Tx.Resolve(498) == 498` with gates OFF; and — stated as it is, not more — an *enabled* resolver built from the shipped approval list is still identity because `ApprovedTxEntries` is empty |
| 4 raw and logical diagnostics distinguishable | §4/§11 | a TX row with `raw=1478 logical=498` names as `eServer_LEVEL_UP_ME_ACK[CSV_*]` on the raw basis and `eServer_LEVEL_UP_ME_ACK[AGENT_OPCODES_ENUM]` on the logical; an RX row `raw=498` names `eServer_COMPETITION_EVENT_GAME_STATE_ACK[CSV_*]` vs logical `eServer_LEVEL_UP_ME_ACK[AGENT_OPCODES_ENUM]`; `map=yes` for 1800→1203; `UNHANDLED`; the 1077 alias is a flag, not a name |
| 5 RX/TX directions recorded correctly | §11 | `dir` = `C->S` / `S->C` on every row and in `opcodes_seen`, both directions of one wire number now visible |
| 6 full capture supports 734-byte packets | §6 | `pkt_len=734 cap_len=734 truncated=no`, hex round-trips back to the original body |
| 7 full capture supports 23,846-byte packets | §7 | same at 23,846 B, plus `inner_raw_unresolved` recomputed from the fixture body |
| 8 configured maximum and truncation behave | §8 | cap 4096 → `cap_len=4096 truncated=yes`; `ClampCaptureBytes` floors 256 / ceilings 4 MiB; live row capped at 16 |
| 9 capture defaults OFF | §9 | compiled defaults, `settings.ini` text, `ResolveCaptureBytes(…, fullBody:false, …) == 256`, and `ProtocolDebug=false` creates no files |
| 10 opcode lookup preserves evidence provenance | §10 | 2450 generator rows == 2450 loader rows == 2450 CSV col0 keys; names equal CSV col1; every wire label starts `CSV_`; 863 signature cells ignored |
| 11 unknown opcode names remain UNKNOWN | §11 | a wire and a logical value outside both tables stay `?` with `UNKNOWN_NOT_IN_WIRE_NAME_TABLE` / `NOT_IN_AGENT_OPCODES_ENUM` |
| 12 existing RX/TX resolver behaviour unchanged | §12 | gates false, both approval lists 0, 16 identity probes, register 28 descriptors / 0 permissions |
| 13 TX collision + chain-guard protections intact | §13 | ambiguous-pair and chain-pair constructions still throw; single-pair mapping resolves once |

Two honest notes about this suite:

* It found **one real bug in my own new code** during development: an `inner_raw_unresolved` expectation hard-coded to `"2"`. The shipped field is the little-endian read of `body[2..3]`, and a column-by-column inspection of a real dump row showed `24127` for that fixture. The assertion was corrected to compute the value from the fixture body rather than the reverse; the instrument was not trusted over the data.
* The pre-existing Increment-6 suite **regressed (2 FAIL) and was updated, not deleted**: `tools/tests/ProtocolSurfaceAcceptance.cs` pinned the *pre-alignment* Room values 1375/1920 as the divergence being reported. Those assertions now state the post-alignment invariant, keep the history in a comment, and retain the original 1375/1920 identity probe against `ProtocolProfile.Disabled` (`:242`) so the DG-02 coverage hole is still described as it stood before this increment. After the edit all five suites pass.

## 8. Full Release build results

`MSBuild.exe TR_SERVER.sln -t:Rebuild -p:Configuration=Release -v:m -nologo`

* **First attempt: FAILED — `BUILD_EXIT=1`, 2 errors.** `Form1.cs(669,63)` and `Form1.cs(669,111)`: `error CS0117: 'AgentServer' does not contain a definition for 'Network'`. Root cause: `AgentServer/AgentServer/AgentServer.cs:14` declares `public class AgentServer : ReceiveActor` **inside** `namespace AgentServer`, so inside that namespace the identifier `AgentServer` binds to the class and shadows the namespace — my `AgentServer.Network.ProtocolDump.NameTablePath` reference resolved against the class. This was introduced by this increment's own `Form1.cs` edit, is reported as a failure of this increment, and was fixed by qualifying the reference as `global::AgentServer.Network.ProtocolDump` (`Form1.cs:669`). The narrow Roslyn test compile never caught it because it does not include `Form1.cs`.
* **Rebuild after the fix: `BUILD_EXIT=0`, 0 errors, 123 warnings.**
* Warning breakdown, all pre-existing families: CS0169 ×55, CS0414 ×24, CS0649 ×21, CS0219 ×9, CS0618 ×6, CS0661 ×4, CS0660 ×4. **Zero warning lines point at `ProtocolDump.cs`.** 12 warning lines land in files this increment touched — all legacy unused-field/obsolete-API warnings in `ClientConnection.cs` / `Form1.cs` bodies that were not edited.
* Artifacts produced: `bin\AgentServer.exe` 1,623,040 B @ 22:01:18, `bin\RoomServer.exe` 764,928 B @ 22:01:21, `bin\TRServerSetup.exe` 31,744 B @ 22:01:21.
* Shipped source files modified by this increment (full inventory): `RoomServer/RoomServer.Structuring.Opcode/Opcodes.cs` (2 enum lines), `AgentServer/AgentServer.Network/ProtocolDump.cs` (diagnostics), `AgentServer/AgentServer/Conf.cs` (4 defaults), `AgentServer/AgentServer/Form1.cs` (4 optional ini reads + 2 log lines), `AgentServer/AgentServer.Network.Connection/ClientConnection.cs` (1 log line + comments), `bin/settings.ini` (4 keys + comments). Everything else added this increment lives in `tools/` or `reports/`.

## 9. Post-build gate verification

All eight checks were run **against the built binaries** with `tools/post_build_gate_probe.ps1` (reflection over `bin/AgentServer.exe`, `bin/RoomServer.exe`, `packages/NetMsg.dll`), not against the test harness's recompile of the same sources.

| # | Verification | Result |
|---|---|---|
| 1 | RX and TX translation gates still OFF | `EnableRxTranslation = False`, `EnableTxTranslation = False` (compiled defaults, and no translation key exists in `bin/settings.ini` to override them); `ProtocolCaptureFullBody = False` |
| 2 | Approved RX/TX lists still empty | `ApprovedRxEntries.Count = 0`, `ApprovedTxEntries.Count = 0`, manifest `All.Count = 735` rows unchanged |
| 3 | Profiles still carry zero pairs | `ProtocolProfile.Create("R187237", false, false).Rx.Count = 0 / Tx.Count = 0`; `ProtocolProfile.Disabled.Tx.Count = 0` |
| 4 | Resolver identity unchanged | every one of the 754 distinct Agent enum values probed through both resolvers: **0 Rx violations, 0 Tx violations** (identity), chain guard and ambiguity throw-paths regression-covered in suite §13 |
| 5 | Agent `Opcodes.cs` untouched by this increment | `AgentServer.Structuring.Opcode/Opcodes.cs` mtime 04:59:28 — hours before the first Increment-7 edit (21:32); sha1 `0dd42044516a0f8d5f007bdc99c7ac6bde1831a3`; 757 members; `eServer_LEVEL_UP_ME_ACK = 498`, `eServer_GET_EXP_ACK = 140` as read from the built exe; no Task-12 edit markers in the file. **Caveat stated honestly:** this workspace has no VCS and no pristine 2026-10-28 copy, so "untouched" is proven relative to this increment and to the earlier Task 12 reports' recorded state, not byte-for-byte against the original distribution |
| 6 | Anti-Cheat / XIGNCODE untouched | all 26 `*XignCode*`/`*AntiCheat*`/`*EAC*` `.cs` files carry mtime 2026-10-28; none appears in the today-modified inventory in §8 |
| 7 | Internal Room protocol values unchanged | sha1 + reflection numbers in §3 (266/266 `RoomOpcodes`, `eRoom_UPDATE_AVATAR_INFO = 2014`, 313/313 `eRoomAgentProtocol`, `WRAP_ROOM_REQ = 10017`, `RMProtocol` byte/max 39/22/38, both wrap copies identical) |
| 8 | No service started, no login experiment | `tasklist` finds no `AgentServer.exe`, no `RoomServer.exe`, no `TRServerSetup.exe` process; no listener was opened by this increment. The only `bin/Logs/Agent/*` files on disk predate Increment 7 (04:49, from an earlier increment's window) — no capture output was produced or consumed here |

Constraint compliance, item by item: RX/TX translation OFF ✔; approval lists empty ✔; no login experiments ✔; no services started for client testing ✔; Agent `Opcodes.cs` values not modified ✔ (see caveat); Anti-Cheat/XIGNCODE not modified ✔; TX resolver semantics and chain guard not changed ✔ (regression case 13); NAME_MATCHED mappings not activated ✔ (`Form1.cs:246`'s hook and `Describe` still report the NAME_MATCHED meaning, no promotion anywhere); no new serializers or packet contracts ✔; DG-01…DG-04 not implemented ✔; internal Room namespaces and internal protocol values not modified ✔; no `AuthorProcess`/`EmitProcess` introduced ✔; no invented external evidence ✔ (the name table is derived only from the CSV that ships in this workspace, with its ceiling written into the artifact).

## 10. Updated blocker status (B-05 … B-14)

| Blocker | Status entering Increment 7 | Status now | What changed / what is still needed |
|---|---|---|---|
| B-05 target body layouts unproven | OPEN | **OPEN (unchanged in fact, unblocked in instrument)** | CSV col2 stays a disqualified signature; the instrument can now capture 734 B and 23,846 B bodies with `truncated=no`, so E-1/E-2/E-3 are *collectable*. No body layout was promoted by this increment |
| B-06 LBS relay producer unknown | OPEN (residual) | OPEN (not in scope) | untouched; still needs the deployed `NetMsg.LBS` binary identity (E-6) |
| B-07 per-connection profile carrier | CLOSED (Inc 2/3) | CLOSED | `ProtocolProfile.Create` snapshot verified again in §9 items 3–4 |
| B-08 liveness chain depends on unreachable LIVE_MSG | OPEN | OPEN | needs a live capture (E-8) — a login run, not approved inside Task 12 |
| B-09 Community forwarded inner payload namespace | OPEN | OPEN | untouched; inner numbers are still raw literals (E-7) |
| B-10 numeric diagnostic gates + dump truncation | OPEN (audit done, fixes unapproved) | **CLOSED for diagnostics / FIXED-BY-DESIGN for behaviour** | name column populated from the CSV-derived table (2450 wires), truncation removed behind an opt-in, raw-vs-logical printed per row and per log line; the *protocol-behavioural* gates (`:440`, `:448`, `:1811`, `:1815`) were documented in §6 and deliberately left on their existing bases |
| B-11 TX collision 1555→71 vs 71→914 | CLOSED (Inc 5) | CLOSED | guard untouched; chain/ambiguity protections re-proven (case 13) |
| B-12 GET_AVATAR_ACK / GAME_OPTION_GET_ACK wire meaning | OPEN, NAME_MATCHED | **OPEN, still NAME_MATCHED** | nothing in this increment can promote it; the two candidate pairs remain `498→1478`-style *offline* rows until a capture arrives |
| B-13 Room-authored client-facing opcodes outside manifest authorship | OPEN (2 declared divergences, 1375 live wrong-dispatch) | **CLOSED for the value divergence; DG-02 authorship decision still OPEN** | 71/71 matrix `MATCH`, declared-divergence census empty, Room now emits canonical logical 498/140 into the TX hook; the structural question — Room-authored packets are producer-blind in the register/manifest — is an architecture decision and was *not* implemented here |
| B-14 dump truncation hid the bodies B-05 needs | OPEN | **CLOSED (instrument)** | full-body path + bounded rotation implemented, defaults OFF, and cases 6–9 prove 734 B / 23,846 B / cap / opt-in-off behaviour |

Also updated: **DG-02** (cross-process authorship coverage hole) is no longer a *coverage hole for these two symbols* — `1375` and `1920` are gone from the Room copy, and `498`/`140` are manifest keys — but the hole as a design property (any *future* Room-authored opcode is invisible to an Agent-keyed map) remains, and is the input to the next decision.

## 11. Remaining external evidence

Nothing in this section can be produced from this workspace, and none of it was simulated:

| ID | Evidence needed | Closes | Why source alone is not enough | How to collect now |
|---|---|---|---|---|
| E-1 | S→C capture of `GET_AVATAR_ACK` and `GAME_OPTION_GET_ACK` on R187237, full bytes | B-05, B-12, and the `71` vs `914` promotion | the emitted value is a client-layout question; the CSV `Wire` cell is a truncated signature | **newly possible**: set `ProtocolDebug=true` + `ProtocolCaptureFullBody=true` (cap 64 KiB ≥ both bodies), one client session, take `protocol_dump.tsv` rows with `truncated=no` |
| E-2 | Field-level body layout for wires 1456, 2050, 983, 653, 190, 815, 1004 | B-05 | offsets live only inside the client binary | client-side disassembly or a capture with body decoding (E-3 gives the bytes, not the fields) |
| E-3 | Full-length dump of the two large payloads (1004 = 734 B, 1200 = 23,846 B) | B-14 → B-05 | B-14 made this impossible before today | the instrument now supports both sizes; the capture itself still requires a real client run, which is not approved inside Task 12 |
| E-4 | Client opcode name table for R187237 | B-10 name column, B-13 target meaning | **partly self-supplied**: `tools/trgame_client_opcodes.tsv` (2450 wires, CSV-derived) is shipped and loaded. What remains external is confirmation that the CSV's names *are* the target client's names | an independent name table or one capture where name and behaviour agree |
| E-5 | Inner-namespace payload tables (`RMProtocol` body, Community/LBS inner enums) | B-04, B-09 | those numbers appear only as raw literals; no enum in source | owner-supplied inner protocol spec |
| E-6 | Deployed `NetMsg.dll` / `Akka.dll` hashes **from the Room and LBS hosts** | B-06 residual | this workspace can only prove its own copies are identical | host-side hash listing |
| E-7 | Target client's Community inner-payload table | B-09 | same as E-5 | client-side artifact |
| E-8 | Live post-translation liveness capture (1761/217 arrival + `LastPingTime` refresh) | B-08 | requires a login run — not approved inside Task 12 | gated run after activation approval |
| **E-9 (new)** | One R187237 capture that contains **both** bases for the two aligned symbols: TX rows `logical=498 raw=498` (today) and, after activation, `logical=498 → raw=1478` with `mapping_applied=yes` and `truncated=no` | promotes the level-up/exp TX pair from NAME_MATCHED, and is the only way to show the alignment did not regress a working path | the name-level agreement is already proven offline (`Describe(1478,498)` in §4); behaviour-level agreement is not | run with capture ON after the operator approves; no code change needed |

## 12. Recommended next increment

**Increment 8 — Capture Intake & Evidence-Promotion Pipeline (offline; no login run, no activation).**

Increment 7 made the instrument able to produce usable evidence but nothing in this workspace *consumes* it yet. The smallest increment that actually moves the remaining blockers is the read side of the same loop:

1. **Intake tool** — `tools/import_capture_dump.js`: accept an operator-supplied `protocol_dump.tsv` (+ `opcodes_seen.tsv`) from a real R187237 session, verify the 18-column schema, key rows by `dir / raw_opcode / logical_opcode / mapping_applied`, record file sha1, size and row count, and reject any row with `truncated=yes` for body purposes. Nothing may be inferred from a short row.
2. **Evidence ladder promotion, gated on data** — extend the descriptor/register admission path (`ProtocolEvidence`, `MappingAdmissionCatalog`, `LoginPathRegister`) so a row can raise an entry from `NAME_MATCHED` to `CAPTURE_CONFIRMED` **only** when a full-body, direction-correct row exists, and to `BodyVerified` only when field offsets are supplied (E-2). Entries without such rows must stay exactly where they are; the tool writes the census of what did and did not promote.
3. **Body-layout diffing for the login-critical wires** — 1478/498, 1332/140, 71/914, 377/815, 1004, 1200 — comparing the captured client body against what this server serializes, and reporting per-field mismatch as UNKNOWN where the layout is unproven.
4. **Tests** — intake schema rejection, no-promotion-without-full-row, provenance retention, direction separation, and the standing hard-constraint suite (gates OFF, lists empty, identity resolvers, chain guard).
5. **Operator run-book** (documentation only, no code) — how to turn capture ON and OFF, where the bounded dumps land, and what to send back so this workspace can close B-05/B-12 without ever running a client.

Explicitly **not** in the next increment: enabling RX/TX translation, editing `Opcodes.cs` values, DG-01…DG-04, an `AuthorProcess`/`EmitProcess` redesign, the 8192/pre-login gate re-basing, or any login experiment. Those all need either data that does not exist here or an approval that has not been given.
