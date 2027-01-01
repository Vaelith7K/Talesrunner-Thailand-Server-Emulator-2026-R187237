// Static acceptance checks for the R188607 version-selected opcode profile.
'use strict';
const fs=require('fs');
function read(p){return fs.readFileSync(p,'utf8');}
function ok(v,m){if(!v)throw new Error(m);}
const csv=read('csv/trgame_unpacked_opcode.csv').trimEnd().split(/\r?\n/);
ok(csv[0]==='Opcode,Name,Wire','R188607 CSV header');
const rows=csv.slice(1).map(x=>x.split(','));
ok(rows.length===2457,'R188607 CSV row count: '+rows.length);
ok(new Set(rows.map(x=>x[0])).size===rows.length,'R188607 raw opcode uniqueness');
ok(new Set(rows.map(x=>x[1])).size===rows.length,'R188607 packet name uniqueness');
const table=read('AgentServer/AgentServer.Structuring.Opcode/R188607OpcodeTable.cs');
const agent=[...table.matchAll(/new Entry\("([^"]+)",\s*(\d+),\s*(\d+)\)/g)];
ok(agent.length===743,'Agent mapping count: '+agent.length);
ok(agent.filter(x=>x[2]!==x[3]).length===725,'Agent reshuffled count');
ok(new Set(agent.map(x=>x[2])).size===agent.length,'Agent raw uniqueness');
ok(new Set(agent.map(x=>x[3])).size===agent.length,'Agent logical uniqueness');
const farmCraft=agent.find(x=>x[2]==='2158'&&x[3]==='2166');
ok(!!farmCraft,'R188607 Farm Craft wire 2158 -> logical 2166');
ok(agent.some(x=>x[1]==='eServer_GAME_OPTION_GET_REQ (alias eServer_GetGameOption)'&&x[2]==='1652'&&x[3]==='653'),'R188607 reviewed Game Option alias remains generated');

const eventChannelRenewal = [
  ['eServer_EVENT_CHANNEL_USE_EVENT_PERIOD_POINT_REQ', 726, 3000],
  ['eServer_EVENT_CHANNEL_SCHEDULE_REWARD_GET_USER_INFO_REQ', 799, 3001],
  ['eServer_EVENT_CHANNEL_USE_DAY_PERIOD_POINT_REQ', 1070, 3002],
  ['eServer_EVENT_CHANNEL_GET_TEAM_LUCKYBAG_REQ', 1227, 3003],
  ['eServer_EVENT_CHANNEL_SCHEDULE_REWARD_RECEIVE_REWARD_REQ', 1579, 3004],
  ['eServer_EVENT_CHANNEL_GET_TEAM_LUCKYBAG_MATERIAL_REQ', 1797, 3005],
  ['eServer_EVENT_CHANNEL_GET_USER_POINT_REQ', 1811, 3006],
  ['eServer_EVENT_CHANNEL_USE_DAY_PERIOD_POINT_ACK', 450, 3007],
  ['eServer_EVENT_CHANNEL_GET_TEAM_LUCKYBAG_MATERIAL_ACK', 748, 3008],
  ['eServer_EVENT_CHANNEL_SCHEDULE_REWARD_RECEIVE_REWARD_ACK', 927, 3009],
  ['eServer_EVENT_CHANNEL_SCHEDULE_REWARD_GET_USER_INFO_ACK', 1007, 3010],
  ['eServer_EVENT_CHANNEL_GET_TEAM_LUCKYBAG_ACK', 1237, 3011],
  ['eServer_EVENT_CHANNEL_GET_USER_POINT_ACK', 1277, 3012],
  ['eServer_EVENT_CHANNEL_USE_EVENT_PERIOD_POINT_ACK', 2036, 3013]
];
const opcodeEnum = read('AgentServer/AgentServer.Structuring.Opcode/Opcodes.cs');
for (const [name, raw, logical] of eventChannelRenewal) {
  ok(table.includes('new Entry("'+name+'", '+raw+', '+logical+')'),
     'R188607 EventChannelRenewal mapping '+name+' '+raw+' -> '+logical);
  ok(new RegExp('\\b'+name+'\\s*=\\s*'+logical+'\\b').test(opcodeEnum),
     'EventChannelRenewal logical enum '+name);
}
ok(eventChannelRenewal.every(x => rows.some(r => r[1] === x[0] && Number(r[0]) === x[1])),
   'EventChannelRenewal raw wires match the R188607 client opcode CSV');

const broadEventMap = read('AgentServer/AgentServer.Structuring.Opcode/R188607BroadTestMappingSet.cs');
ok(broadEventMap.includes('foreach(var e in R188607OpcodeTable.All)') &&
   broadEventMap.includes('AddUnique(rx,e.RawWire,e.Logical,"RX")') &&
   broadEventMap.includes('AddUnique(tx,e.Logical,e.RawWire,"TX")'),
   'R188607 broad RX/TX maps derive from the complete profile table');


ok(table.includes('ApprovedRxEntries = new List<KeyValuePair<ushort,ushort>>{new KeyValuePair<ushort,ushort>(2158,2166)}')&&table.includes('ApprovedTxEntries = new List<KeyValuePair<ushort,ushort>>{new KeyValuePair<ushort,ushort>(2166,2158)}'),'R188607 Farm Craft RX/TX activation pairs');
const roomFarmCraft=read('RoomServer/RoomServer.Packet.Send/GetFarmCraftMapData.cs')+read('RoomServer/RoomServer.Packet.Send/FarmCraft_ModifyFarmMapOK.cs')+read('RoomServer/RoomServer.Packet.Send/GetCurrentMapFarmCraftItem.cs');
const agentFarmCraft=read('AgentServer/AgentServer.Packet.Send/GetCurrentMapFarmCraftItem_Sho.cs');
ok(roomFarmCraft.includes('ns.WriteOP(RoomOpcodes.eServer_FARM_CRAFT_PROTOCOL)')&&agentFarmCraft.includes('ns.WriteOP(RoomOpcodes.eServer_FARM_CRAFT_PROTOCOL)'),'Farm Craft serializers use the shared logical outer opcode');
ok(!roomFarmCraft.includes('WriteRoomOpcode')&&!agentFarmCraft.includes('WriteRoomOpcode'),'Farm Craft is not incorrectly marked as Room-inner RMI');
const roomAccount=read('RoomServer/RoomServer.Structuring/Account.cs');
const agentConn=read('AgentServer/AgentServer.Network.Connection/ClientConnection.cs');
ok(roomAccount.includes('if (packet.IsRoomOpcodePacket)')&&roomAccount.includes('AgentConnect.Tell(bytes)'),'unmarked RoomServer Farm Craft NetPackets use the non-RMI forwarding branch');
ok(agentConn.includes('if (isRoomInnerEnvelope)')&&agentConn.includes('clientConnection.SendAsync(packet)')&&agentConn.includes('EncryptPacket(packet, true)'),'non-RMI Farm Craft forwarding reaches the Profile-selected outer TX resolver');
const roomFarmDispatch=read('RoomServer/RoomServer/AgentServer.cs');
ok(roomFarmDispatch.includes('case RoomOpcodes.eServer_FARM_CRAFT_PROTOCOL:')&&roomFarmDispatch.includes('case eFarmCraftProtocol.ModifyFarmMapInfo_REQ:'),'RoomServer dispatches Farm Craft protocol subcommands after logical RX resolution');
const legacyTable=read('AgentServer/AgentServer.Structuring.Opcode/R187237OpcodeTable.cs');
ok(legacyTable.includes('new Entry("eServer_FARM_CRAFT_PROTOCOL", 2166, 2166)'),'R187237 Farm Craft remains identity-mapped at wire 2166');
const room=read('RoomServer/RoomServer.Structuring.Opcode/R188607RoomOpcodeTranslator.cs');
ok(/MatchedEntryCount\s*=\s*260/.test(room),'Room mapping count');
ok(room.includes('{ 2158, 2166 }, // eServer_FARM_CRAFT_PROTOCOL')&&room.includes('{ 2166, 2158 }, // eServer_FARM_CRAFT_PROTOCOL'),'R188607 packed Room Farm Craft RX/TX mapping');
const legacyRoom=read('RoomServer/RoomServer.Structuring.Opcode/R187237RoomOpcodeTranslator.cs');
ok(/MatchedEntryCount\s*=\s*260/.test(legacyRoom)&&legacyRoom.includes('{ 2166, 2166 }, // eServer_FARM_CRAFT_PROTOCOL'),'R187237 packed Room Farm Craft identity mapping');
ok(read('tools/gen_r188607_room_opcode_translator.js').includes('farmCraftWire !== 2158')&&read('tools/gen_r188607_room_opcode_translator.js').includes('raw:farmCraftWire,logical:2166'),'R188607 Room translator generator derives and validates Farm Craft wire');
const roomPairs=[...room.matchAll(/\{\s*(\d+),\s*(\d+)\s*\}/g)];
ok(roomPairs.length===520,'Room RX/TX entry count: '+roomPairs.length);
ok(read('AgentServer/AgentServer.Structuring.Opcode/ProtocolProfile.cs').includes('FromBroadTestManifest(rxTranslationEnabled, profileId)'),'Agent profile selection');
ok(read('RoomServer/RoomServer.Structuring.Opcode/RoomOpcodeTranslator.cs').includes('R188607RoomOpcodeTranslator.TryTranslateTx'),'Room TX profile selection');
ok(read('AgentServer/AgentServer.Network/ProtocolDump.cs').includes('trgame_client_opcodes_R188607.tsv'),'Profile-specific ProtocolDump names');
ok(read('AgentServer/AgentServer/Conf.cs').includes('ClientProfileId = "R188607"'),'Agent default profile');
ok(read('RoomServer/RoomServer/Conf.cs').includes('ClientProfileId = "R188607"'),'Room default profile');
const myRoom=read('AgentServer/AgentServer.Packet/MyRoomHandle.cs');
ok(myRoom.includes('if (first == 2)')&&myRoom.includes('clientNodeCount * 6')&&myRoom.includes('reader.ReadLEUInt16()'),'MyRoom Status Confirm tail consumption');
ok(read('tools/gen_r187237_opcode_table.js').includes('csv/archive/R187237/trgame_unpacked_opcode.csv'),'R187237 generator remains pinned');
ok(read('tools/room_opcode_alignment_audit.js').includes('csv/archive/R187237/trgame_unpacked_opcode.csv'),'R187237 Room audit remains pinned');
ok(read('tools/room_opcode_alignment_audit_R188607.js').includes('R188607OpcodeTable.cs'),'R188607 Room audit manifest');
ok(read('tools/gen_wire_claim_census_R188607.js').includes("read('csv/trgame_unpacked_opcode.csv')"),'R188607 wire census source CSV');
const connection=read('AgentServer/AgentServer.Network.Connection/ClientConnection.cs');
ok(connection.includes('wire == 824')&&connection.includes('GameRoomHandle.Handle_PackedRoomWrap(this, packetReader, b)'),'R188607 packed Room outer route');
ok(connection.includes('wire == 561')&&connection.includes('GuildMatchR187237Handle.Handle_Protocol(this, packetReader.Buffer, b)'),'R188607 GuildMatch protocol direct route');
ok(connection.includes('wire == 1378')&&connection.includes('Handle_GetGuildInfoRequest(this, packetReader.Buffer, b)'),'R188607 GuildMatch guild-info direct route');
ok(connection.includes('wire == 191')&&connection.includes('Handle_MyPartyInfoRequest(this, packetReader.Buffer, b)'),'R188607 GuildMatch MyPartyInfo direct route');
for(const raw of [1885,80,1642,1306,295,1469,920]) ok(connection.includes('isR187237Profile && wire == '+raw),'R187237-only raw intercept '+raw);
ok(!table.includes('eServer_GUILDMATCH_PROTOCOL'),'GuildMatch raw 561 kept out of colliding legacy logical enum');
const roomServer=read('RoomServer/RoomServer.Structuring.Opcode/R188607RoomOpcodeTranslator.cs');
ok(roomServer.includes('{ 1326, 996 }, // eRoom_GUILDMATCH_REGIST_MATCH_REQ'),'R188607 Room registration inner map');
ok(roomServer.includes('{ 1909, 109 }, // eRoom_GUILDMATCH_MATCH_ACTION_REQ'),'R188607 Room match-action inner map');
const gameRoom=read('AgentServer/AgentServer.Packet/GameRoomHandle.cs');
ok(gameRoom.includes('registrationWire = isR188607Profile ? (ushort)1326 : (ushort)1348'),'Profile-specific Room registration inner wire');
ok(gameRoom.includes('matchActionWire = isR188607Profile ? (ushort)1909 : (ushort)1266'),'Profile-specific Room action inner wire');
ok(gameRoom.includes('enterGuildMatchWire = string.Equals(Conf.ClientProfileId, "R188607"'),'R188607 GuildMatch enter-room wire');
const guild=read('AgentServer/AgentServer.Packet/GuildMatchR187237Handle.cs');
ok(guild.includes('TryHandleR188607Protocol')&&guild.includes('bodyBytes == 10')&&guild.includes('bodyBytes == 18'),'R188607 GuildMatch 6-byte-header parser');
ok(guild.includes('Handle_OccupationRankMyGuild')&&guild.includes('Handle_OccupationRankRange'),'R188607 GuildMatch rank command dispatch');
ok(guild.includes('OCCUPATION_RANK_SEARCH_WITHHELD'),'GuildMatch name-search remains fail-closed');
ok(read('AgentServer/AgentServer.Packet.Send/GuildMatchGetGuildInfoAck.cs').includes('? (ushort)1447 : (ushort)646'),'R188607 GuildMatch GetGuildInfo ACK wire');
ok(read('AgentServer/AgentServer.Packet.Send/GuildMatch_GetLatestMatchAck.cs').includes('? (ushort)420 : R187237ClientWireOpcode'),'R188607 GuildMatch latest-match ACK wire');
const trace=read('AgentServer/AgentServer.Network/GuildMatchProtocolTrace.cs');
ok(trace.includes('"r188607"')&&trace.includes('guildmatch_" + ProfileSuffix + "_trace.tsv'),'Separate profile GuildMatch trace files');
for(const raw of [824,561,1378,191,1326,1909,1253]) ok(trace.includes('rawOpcode != '+raw)||trace.includes('rawOpcode == '+raw),'R188607 trace allowlist '+raw);
ok(trace.includes('rawOpcode == 1447')&&trace.includes('rawOpcode == 420'),'R188607 GuildMatch ACK trace allowlist');
ok(guild.includes('ackLogical=1668;ackRaw=280')&&guild.includes('ackLogical=1002;ackRaw=1781'),'R188607 GuildMatch ACK logical/raw trace IDs');
const statHandler=read('AgentServer/AgentServer.Packet/StatSystemHandle.cs');
ok(statHandler.includes('count * 8 + 9')&&statHandler.includes('int repeatedPage = reader.ReadLEInt32()')&&statHandler.includes('repeatedPage != page')&&statHandler.includes('StatSystemSp.SavePage'),'R188607 StatSystem SavePage body, repeated-page validation, and persistence');
ok(statHandler.includes('StatSystemSavePageAck')&&statHandler.includes('snapshot.LastSlot'),'R188607 StatSystem SavePage ACK snapshot');
ok(statHandler.includes('StatSystemSp.SetActivePage')&&statHandler.includes('StatSystemSetPageNumAck'),'R188607 StatSystem active-page write and ACK');
ok(statHandler.includes('StatSystemSp.SaveTitle')&&statHandler.includes('StatSystemSaveTitleAck'),'R188607 StatSystem title write and ACK');
const statSp=read('AgentServer/AgentServer.Packet.Send/StatSystemMyInfoAck.cs');
ok(statSp.includes('public static void SaveTitle')&&statSp.includes('fdNodeType=-1'),'StatSystem title DB persistence');
const lobby=read('AgentServer/AgentServer.Packet/LobbyUnhandledHandle.cs');
ok(lobby.includes('StatSystemHandle.HandleSavePage')&&lobby.includes('StatSystemHandle.HandleSaveTitle')&&lobby.includes('StatSystemHandle.HandleSetPageNum'),'StatSystem request dispatch wired');
ok(!lobby.includes('new LobbyEmptyAck((ushort)Opcodes.eServer_STAT_SYSTEM_SAVE_PAGE_ACK, last, 0)'),'StatSystem SavePage no longer returns generic empty ACK');

// Room dispatch diagnostics: translated but unsupported requests must not disappear silently.
const roomDispatch = read('RoomServer/RoomServer/AgentServer.cs');
ok(roomDispatch.includes('Unhandled mapped room opcode profile={0}') &&
   roomDispatch.includes('Enum.GetName(typeof(RoomOpcodes), (RoomOpcodes)num)'),
   'RoomServer logs translated opcodes without a handler');
const roomTranslator = read('RoomServer/RoomServer.Structuring.Opcode/R188607RoomOpcodeTranslator.cs');
const pendingRoomRequests = [
  [1723, 591, 'eRoom_SELECT_RANDOM_INSTANCE_TEAM_REQ'],
  [513, 1171, 'eRoom_SIEGE_MODE_BASE_CHANGED_REQ'],
  [1628, 1657, 'eRoom_IN_GAME_PORTAL_ACTIVE_REQ'],
  [1322, 787, 'eRoom_IN_GAME_PORTAL_ENTER_REQ'],
  [2198, 2203, 'eRoom_Runlympic_RACE_END_REQ'],
  [2257, 2262, 'eRoom_ROUND_START_REQ'],
  [2260, 2265, 'eRoom_ROUND_ALIVE_REQ']
];
for (const [raw, logical, name] of pendingRoomRequests) {
  ok(roomTranslator.includes('{ '+raw+', '+logical+' }, // '+name),
     'R188607 room mapping '+name);
  ok(!roomDispatch.includes('case RoomOpcodes.'+name+':'),
     'pending room request remains explicitly unhandled: '+name);
}
const lobbyUnhandled = read('AgentServer/AgentServer.Packet/LobbyUnhandledHandle.cs');
const packedAck = read('AgentServer/AgentServer.Packet/PackedAckMap.cs');
ok(!/case\s+771\s*:/.test(lobbyUnhandled),
   'stale opcode 771 use-item stub removed (771 is NewAttendance request)');
ok(packedAck.includes('Opcodes.eServer_NEW_ATTENDANCE_RECV_REWARD_REQ') &&
   table.includes('new Entry("eServer_USE_ITEM_BY_BUTTON_REQ", 2064, 1121)'),
   'attendance opcode 771 and R188607 use-item opcode 2064 remain distinct');


const towerAgent = read('AgentServer/AgentServer.Packet/TowerEvent.cs');
ok(towerAgent.includes('public static void Handle_GetBox(') &&
   towerAgent.includes('public static void Handle_GetBox2(') &&
   towerAgent.includes('private static void ForwardToRoomServer('),
   'Tower GetBox/GetBox2 outer-to-room forwarding handlers');
ok(connection.includes('case Opcodes.eServer_TOWER_OF_ORDEAL_EVENT_GETITEM_REQ:') &&
   connection.includes('TowerEvent.Handle_GetBox(this, packetReader, b)') &&
   connection.includes('case Opcodes.eServer_TOWER_OF_ORDEAL_EVENT_GET_QUIZBOX_REQ:') &&
   connection.includes('TowerEvent.Handle_GetBox2(this, packetReader, b)'),
   'R188607 Tower GetItem and QuizBox requests reach RoomServer handlers');
const towerRoom = read('RoomServer/RoomServer/AgentServer.cs');
ok(towerRoom.includes('case RoomOpcodes.eRoom_GetBox:') &&
   towerRoom.includes('TowerEvent.Handle_GetBox(value, packetReader, last)') &&
   towerRoom.includes('case RoomOpcodes.eRoom_GetBox2:') &&
   towerRoom.includes('TowerEvent.Handle_GetBox2(value, packetReader, last)'),
   'RoomServer owns Tower box parsing and ACK generation');


// Core Shop / Inventory / Avatar route audit. These checks pin routing separately from gameplay success.
const coreRoutes = [
  ['eServer_GET_AVATAR_ITEMS_REQ', 94, 80],
  ['eServer_GET_AVATAR_ITEMS_ACK', 1843, 1435],
  ['eServer_GET_AVATAR_ITEM_LIST_REQ', 1081, 799],
  ['eServer_GET_AVATAR_ITEM_LIST_ACK', 1425, 530],
  ['eServer_AVATAR_LOCK_SAVE_REQ', 487, 592],
  ['eServer_AVATAR_LOCK_LOAD_REQ', 2000, 767],
  ['eServer_SHOP_CATEGORY_REQ', 1689, 1292],
  ['eServer_SHOP_CATEGORY_ACK', 914, 971],
  ['eServer_SHOP_BUY_PRODUCTS_TOGETHER_REQ', 1693, 142],
  ['eServer_SHOP_BUY_PRODUCTS_TOGETHER_ACK', 963, 656]
];
for (const [name, raw, logical] of coreRoutes) {
  ok(table.includes('new Entry("'+name+'", '+raw+', '+logical+')'),
     'R188607 core mapping '+name+' '+raw+' -> '+logical);
}
ok(connection.includes('case Opcodes.eServer_GET_AVATAR_ITEMS_REQ:') &&
   connection.includes('ItemHandle.Handle_GetAvatarItems(this, packetReader, b)') &&
   connection.includes('case Opcodes.eServer_GET_AVATAR_ITEM_LIST_REQ:') &&
   connection.includes('ItemHandle.Handle_GetAvatarItemList(this, packetReader, b)'),
   'Inventory bag and item-list requests reach ItemHandle');
ok(connection.includes('case Opcodes.eServer_AVATAR_LOCK_SAVE_REQ:') &&
   connection.includes('AvatarLock.Handle_AvatarLock_Save(this, packetReader, b)') &&
   connection.includes('case Opcodes.eServer_AVATAR_LOCK_LOAD_REQ:') &&
   connection.includes('AvatarLock.Handle_AvatarLock_Load(this, packetReader, b)'),
   'Avatar Lock save/load requests reach their DB-backed handler');
ok(connection.includes('case Opcodes.eServer_SHOP_BUY_PRODUCTS_TOGETHER_REQ:') &&
   connection.includes('ShopHandle.Handle_BuyItem(this, packetReader, b)') &&
   read('AgentServer/AgentServer.Packet/ShopHandle.cs').includes('usp_shopBuyProductItemDescNum_New'),
   'Shop purchase route reaches the purchase handler and its stored-procedure call');

// Wishlist is routed, but its response is an explicit zero-value placeholder, not a complete feature.
const unknown = read('AgentServer/AgentServer.Packet/UnknownHandle.cs');
const wishlistAck = read('AgentServer/AgentServer.Packet.Send/UnknownPacket3.cs');
ok(connection.includes('UnknownHandle.Handle_FFCF01(this, b)') &&
   unknown.includes('new UnknownPacket3(last)') &&
   wishlistAck.includes('Opcodes.eServer_SHOP_USER_WISH_LIST_ACK') &&
   wishlistAck.includes('ns.Write(0L)'),
   'Wishlist remains identified as placeholder ACK (zero long), not implemented inventory');

// The use-item request is mapped but deliberately remains fail-closed until its body contract is known.
ok(table.includes('new Entry("eServer_USE_ITEM_BY_BUTTON_REQ", 2064, 1121)') &&
   !connection.includes('case Opcodes.eServer_USE_ITEM_BY_BUTTON_REQ:') &&
   !/case\\s+1121\\s*:/.test(lobbyUnhandled),
   'UseItemByButton 2064 -> 1121 has no speculative handler');


// Inventory owner-bug regressions: Cube Store, storage refresh, and equip/unequip.
const inventoryRoutes = [
  ['eServer_ITEMCUBE_CUBEINFO_REQ', 525, 610],
  ['eServer_ITEMCUBE_CUBEINFO_ACK', 1726, 443],
  ['eServer_ITEMCUBE_CUBEOPEN_REQ', 1295, 1470],
  ['eServer_ITEMCUBE_CUBEOPEN_ACK', 1100, 676],
  ['eServer_ITEMCUBE_ACCEPT_REQ', 265, 890],
  ['eServer_ITEMCUBE_ACCEPT_ACK', 1270, 522],
  ['eServer_STORAGE_ITEM_LIST_REQ', 962, 988],
  ['eServer_STORAGE_ITEM_LIST_ACK', 732, 993],
  ['eServer_ITEM_ONOFF_REQ', 51, 1956],
  ['eServer_ITEM_ONOFF_ACK', 1381, 1408]
];
for (const [name, raw, logical] of inventoryRoutes) {
  ok(table.includes('new Entry("'+name+'", '+raw+', '+logical+')'),
     'R188607 inventory mapping '+name+' '+raw+' -> '+logical);
}
const cube = read('AgentServer/AgentServer.Packet/CubeHandle.cs');
const myRoomHandle = read('AgentServer/AgentServer.Packet/MyRoomHandle.cs');
ok(connection.includes('case Opcodes.eServer_ITEMCUBE_CUBEINFO_REQ:') &&
   connection.includes('CubeHandle.Handle_CubeCheck(this, packetReader, b)') &&
   connection.includes('case Opcodes.eServer_ITEMCUBE_CUBEOPEN_REQ:') &&
   connection.includes('CubeHandle.Handle_CubeOpen(this, packetReader, b)') &&
   connection.includes('case Opcodes.eServer_ITEMCUBE_ACCEPT_REQ:') &&
   connection.includes('CubeHandle.Handle_CubeItemAccept(this, packetReader, b)'),
   'Item Cube info/open/accept requests reach CubeHandle');
ok(cube.includes('if (num2 == 0 && selected.count != 1)') &&
   cube.includes('eCUBE_ACCEPT_RESULT_DB_ERROR') &&
   cube.indexOf('eCUBE_ACCEPT_RESULT_DB_ERROR', cube.indexOf('if (num2 == 0 && selected.count != 1)')) <
     cube.indexOf('itemcube_accept(currentAccount, num, itemindex, num2)'),
   'Cube Store refuses unsupported stacked counts before calling usp_itemcube_accept');
ok(connection.includes('case Opcodes.eServer_STORAGE_ITEM_LIST_REQ:') &&
   connection.includes('MyRoomHandle.Handle_GetStorageItemList(this, packetReader, b)') &&
   read('AgentServer/AgentServer.Packet.Send/Myroom_GetStorageKeepingList.cs').includes('Opcodes.eServer_STORAGE_ITEM_LIST_ACK'),
   'Cube Store follow-up storage list is emitted through the storage-list ACK serializer');
ok(connection.includes('case Opcodes.eServer_ITEM_ONOFF_REQ:') &&
   connection.includes('MyRoomHandle.Handle_ItemOnOff(this, packetReader, b)') &&
   myRoomHandle.includes('private static bool ItemOnOff(Account User, int itemnum, bool bOnOff, byte last)'),
   'Equip/Unequip request reaches the single ItemOnOff path');
const onOffStart = myRoomHandle.indexOf('private static bool ItemOnOff(Account User, int itemnum, bool bOnOff, byte last)');
const onOffEnd = myRoomHandle.indexOf('private static int CanOpenLevelLimitItem', onOffStart);
const onOffBody = myRoomHandle.slice(onOffStart, onOffEnd);
ok(onOffBody.includes('if (flag)') &&
   onOffBody.includes('new ITEM_ONOFF_ACK') &&
   onOffBody.includes('new eRoom_UPDATE_ITEM_ONOFF_INFO') &&
   onOffBody.includes('return flag;'),
   'Equip/Unequip only publishes the confirmed DB state (lobby ACK or room update); refusal does not fabricate success');


const roomTranslatorR188607 = read('RoomServer/RoomServer.Structuring.Opcode/R188607RoomOpcodeTranslator.cs');
const roomDispatchEquip = read('RoomServer/RoomServer/AgentServer.cs');
const roomItemHandle = read('RoomServer/RoomServer.Packet/MyRoomHandle.cs');
const agentRoomEnvelope = read('AgentServer/AgentServer.Packet.RoomServer/eRoom_UPDATE_ITEM_ONOFF_INFO.cs');
const roomEquipBroadcast = read('RoomServer/RoomServer.Packet.Send/eRoom_UPDATE_ITEM_ONOFF_INFO.cs');
ok(roomTranslatorR188607.includes('{ 1364, 1878 }, // eRoom_UPDATE_ITEM_ONOFF_INFO') &&
   roomTranslatorR188607.includes('{ 1878, 1364 }, // eRoom_UPDATE_ITEM_ONOFF_INFO'),
   'R188607 Room inner ItemOnOff RX/TX mapping 1364 <-> 1878');
ok(roomDispatchEquip.includes('case RoomOpcodes.eRoom_UPDATE_ITEM_ONOFF_INFO:') &&
   roomDispatchEquip.includes('MyRoomHandle.Handle_ItemOnOff(reader, last)'),
   'RoomServer dispatches translated ItemOnOff inner message');
ok(agentRoomEnvelope.includes('RoomOpcodes.eRoom_UPDATE_ITEM_ONOFF_INFO') &&
   agentRoomEnvelope.includes('ns.Write(User.Session)') &&
   agentRoomEnvelope.includes('ns.Write(User.CurrentRoomId)') &&
   agentRoomEnvelope.includes('ns.Write(last)'),
   'Agent wraps the room update with session, room and complete item records');
ok(roomItemHandle.includes('public static void Handle_ItemOnOff(PacketReader reader, byte last)') &&
   roomItemHandle.includes('value.SendAsync(new ITEM_ONOFF_ACK(num, num2, num3, flag, last))') &&
   roomItemHandle.includes('room.BroadcastToAll(new eRoom_UPDATE_ITEM_ONOFF_INFO(value, num, num2, num3, flag, netItemInfo, netItemInfo2, last))'),
   'RoomServer updates in-room avatar equipment, ACKs the owner and broadcasts the change');
ok(roomEquipBroadcast.includes('WriteRoomOpcode((ushort)RoomOpcodes.eRoom_UPDATE_ITEM_ONOFF_INFO)') &&
   roomEquipBroadcast.includes('ns.Write(itemnum)') &&
   roomEquipBroadcast.includes('ns.Write(bOnOff)'),
   'RoomServer emits the translated in-room equipment update');

console.log('R188607 profile static acceptance: PASS');
