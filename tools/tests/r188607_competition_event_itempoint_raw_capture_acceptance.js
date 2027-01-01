// Static acceptance for R188607 Competition Event ItemPoint raw request capture.
'use strict';
const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '../..');
function read(p) { return fs.readFileSync(path.join(root, p), 'utf8'); }
function ok(value, message) { if (!value) throw new Error(message); }

const handler = read('AgentServer/AgentServer.Packet/CompetitionEventItemPointR188607Handle.cs');
const connection = read('AgentServer/AgentServer.Network.Connection/ClientConnection.cs');
const project = read('AgentServer/AgentServer.csproj');
const rxBroad = read('protocol-maps/R188607/agent_rx_broad.tsv');
const txBroad = read('protocol-maps/R188607/agent_tx_broad.tsv');
const opcodeTable = read('AgentServer/AgentServer.Structuring.Opcode/R188607OpcodeTable.cs');
const partyUserAck = read('AgentServer/AgentServer.Packet.Send/CompetitionEvent_PartyUserInfo.cs');
const partyUserRow = read('AgentServer/AgentServer.Packet.Send/CompetitionPartyUserInfo.cs');
const itemHandle = read('AgentServer/AgentServer.Packet/ItemHandle.cs');
const serverOpcodes = read('AgentServer/AgentServer.Structuring.Opcode/Opcodes.cs');
const mySqlCommandHelper = read('AgentServer/AgentServer.Database/MySqlCommandHelper.cs');

const pairReport = read('reports/R188607/G01_Atelier_ItemPoint_Startup_Load_and_First_Runtime_Use_2026-12-30.md');
const inventoryDiagnostic = read('database/diagnostics/G01_Atelier_ItemPoint_InventoryConsume_ReadOnly.sql');
const personalAddPointReport = read('reports/R188607/G01_Atelier_EventType34_Personal_AddPoint_DB_Crosswalk_2026-12-30.md');
const rawRequests = [1150, 1739, 1224];
const serverAckNames = [
  'eServer_COMPETITION_EVENT_POINT_ADD_USE_ITEM_ACK',
  'eServer_COMPETITION_EVENT_POINT_ADD_USE_ITEM_FAILEDACK',
  'eServer_COMPETITION_EVENT_CONTRIBUTE_ITEM_LIST_ACK',
  'eServer_COMPETITION_EVENT_POINT_ADD_USE_ITEM_ACK'
];

ok(handler.includes('rawOpcode == PointAddUseItemRequest') && handler.includes('rawOpcode == ContributeItemListRequest') && handler.includes('rawOpcode == AccTeamPointRequest'),
   'adapter explicitly lists the three source-table raw request IDs');
ok(handler.includes('Profile.ProfileId, "R188607"'), 'adapter is isolated to R188607');
ok(handler.includes('server-ACK-and-persistence-contract-pending') && handler.includes('ackSent=false') && handler.includes('persistenceChanged=false'),
   'adapter is capture-only and advertises that ACK/persistence are withheld');
ok(handler.includes('int bodyBytes = Math.Max(0, packetBytes - 3);'),
   'body length excludes the two-byte opcode and trailing sequence byte');
ok(handler.includes('int itemNum = rawOpcode == PointAddUseItemRequest') && handler.includes('ReadInt32LE(decryptedPacket, 2)') && handler.includes('ReadInt32LE(decryptedPacket, 6)'),
   'raw 1150 capture decodes ItemNum and second Int32 at offsets 2 and 6');
ok(handler.includes('itemNum={ItemNum}') && handler.includes('bodyBytes == 8 && arg1 == 1') && handler.includes('requestShape={RequestShape}'),
   'raw 1150 capture checks the eight-byte body and second DWORD constant 1');
ok(handler.includes('BitConverter.ToString(decryptedPacket)'), 'capture retains the full decrypted frame for payload analysis');
ok(!/SendAsync(?:Raw)?\s*\(/.test(handler), 'adapter does not fabricate an ACK');
ok(!/MySqlConnection|MySqlCommand|usp_competitionEvent_addPoint|fdAccPoint/.test(handler),
   'adapter does not touch the database or personal/team score columns');
ok(handler.includes('unclassified_for_Atelier'),
   'ACC_TEAMPOINT name is not silently reinterpreted as Atelier team score');
ok(connection.includes('CompetitionEventItemPointR188607Handle.Handles(wire)'),
   'ClientConnection routes the raw Client opcode into the R188607 capture adapter');
ok(connection.includes('public bool SendAsyncRaw(NetPacket packet)') && connection.includes('EncryptPacket(payload, false)') && connection.includes('EncryptPacket(packet.ToArray())'),
   'Server has a raw-wire send path that bypasses the profile TX map while retaining common packet encryption/framing');
ok(!serverOpcodes.includes('eServer_COMPETITION_EVENT_POINT_ADD_USE_ITEM_ACK'),
   'raw1303 ItemPoint ACK is not added as a synthetic legacy Opcodes enum member');
ok(mySqlCommandHelper.includes('connection = new MySqlConnection(Conf.Connstr);') && mySqlCommandHelper.includes('connection.Open();') && !mySqlCommandHelper.includes('MySqlTransaction'),
   'shared MySqlCommandHelper owns a fresh connection and cannot join the caller-owned raw1150 transaction');


const route = connection.indexOf('CompetitionEventItemPointR188607Handle.Handles(wire)');
const logicalSwitch = connection.indexOf('switch ((Opcodes)num)');
ok(route >= 0 && logicalSwitch >= 0 && route < logicalSwitch,
   'raw request interception occurs before the shared legacy logical-opcode switch');
ok(project.includes('AgentServer.Packet\\CompetitionEventItemPointR188607Handle.cs'),
   'new adapter is included in the explicit .NET Framework project compile list');
for (const raw of rawRequests) {
  const rxRows = rxBroad.split(/\r?\n/).filter(line => line.split('\t')[0] === String(raw));
  const tableRows = opcodeTable.split(/\r?\n/).filter(line => line.includes('new Entry(') && new RegExp(',\\s*'+raw+',').test(line));
  ok(rxRows.length === 0, 'raw '+raw+' remains outside the broad RX translation map and is handled before logical dispatch');
  ok(tableRows.length === 0, 'raw '+raw+' has no entry in the legacy logical-handler translation table');
}
for (const name of serverAckNames) {
  ok(!opcodeTable.includes('"'+name+'"'), name+' has no legacy-handler alias in the R188607 table');
  ok(!txBroad.split(/\r?\n/).some(line => line.endsWith('\t'+name)), name+' has no outbound TX mapping yet');
}

ok(opcodeTable.includes('new Entry("eServer_COMPETITION_EVENT_PARTY_USER_INFO_ACK", 327, 358)'),
   'R188607 raw327 PartyUserInfo ACK maps to logical serializer 358');
ok(partyUserAck.includes('ns.Write(item.eventType);') && partyUserAck.includes('ns.Write(item.point);') && partyUserAck.includes('ns.Write(item.accPoint);'),
   'raw327 row serializer orders EventType, personal point and personal accumulated point');
ok(partyUserRow.includes('public byte eventType;') && partyUserRow.includes('public int point;') && partyUserRow.includes('public int accPoint;'),
   'server party-user row carries eventType, point and accPoint as separate fields');
ok(pairReport.includes('Raw327 PartyUserInfo ACK proves EventType-keyed personal point pair') && pairReport.includes('useCompetitionEvent') && pairReport.includes('fdAccPoint'),
   'report records raw327 EventType-keyed personal point pair proof');
ok(pairReport.includes('CActiveItems.useItem') && pairReport.includes('raw2064') && inventoryDiagnostic.includes('READ ONLY'),
   'inventory consumption gap and read-only DB diagnostic are documented');
ok(inventoryDiagnostic.includes('tblAvatarItemDesc') && inventoryDiagnostic.includes('tblAvatarUserCharacter') && inventoryDiagnostic.includes('usp_deleteUserItemList'),
   'diagnostic checks exact potion descriptors, both inventory stores and existing delete routine');
ok(personalAddPointReport.includes('EventType 34') && personalAddPointReport.includes('personal') && personalAddPointReport.includes('does not consume inventory') && personalAddPointReport.includes('must not be patched by adding 34 to a team aggregate list'),
   'EventType34 AddPoint crosswalk preserves the personal-only contract and blocks a non-atomic raw1150 shortcut');
const liveItemPointDbReport = read('reports/R188607/G01_Atelier_Live_DB_Procedure_Contract_2026-12-30.md');
const atelierPartyTypeReport = read('reports/R188607/G01_Atelier_2025_PartyType_TeamIndex_Crosswalk.md');
const type47Matrix = read('reports/R188607/R188607_Atelier_Type47_Feature_Request_Matrix.md');

const itemPointCleanupDiagnostic = read('database/diagnostics/G01_Atelier_ItemPoint_AtomicDebit_Cleanup_ReadOnly.sql');
const partyJoinSeedDiagnostic = read('database/diagnostics/G01_Atelier_EventType34_PartyJoin_SeedContract_ReadOnly.sql');
ok(itemPointCleanupDiagnostic.includes('information_schema.PARAMETERS') && itemPointCleanupDiagnostic.includes('usp_giveItemByUserNum'),
   'follow-up diagnostic retrieves the separate normal test-stock grant procedure signature without executing it');

ok(liveItemPointDbReport.includes('132388,0,178,69') && liveItemPointDbReport.includes('one existing row') && liveItemPointDbReport.includes('ItemNum `132400`') && liveItemPointDbReport.includes('fdCanStack=1'),
   'latest live diagnostic proves one stackable 132400 Potion already exists in ordinary inventory');
ok(liveItemPointDbReport.includes('usp_deleteUserItem') && liveItemPointDbReport.includes('START TRANSACTION') && liveItemPointDbReport.includes('COMMIT'),
   'legacy item deletion helper owns and commits its own transaction');
ok(liveItemPointDbReport.includes('usp_subtractByType') && liveItemPointDbReport.includes('suitable nested debit helper'),
   'subtractByType is blocked from use inside an outer atomic raw1150 transaction');
ok(liveItemPointDbReport.includes('usp_competitionEvent_addPoint') && liveItemPointDbReport.includes('transaction-neutral candidate') && liveItemPointDbReport.includes('silent no-op path'),
   'existing personal AddPoint can only be composed after membership prevalidation and delta verification');
ok(liveItemPointDbReport.includes('UserItemCollectionElements') && liveItemPointDbReport.includes('fdReleasedItemCount') && itemPointCleanupDiagnostic.includes('READ ONLY') && itemPointCleanupDiagnostic.includes('EssenItemCollectionDesc'),
   'atomic-debit design preserves the legacy Item Collection cleanup effects pending their read-only verification');
ok(itemPointCleanupDiagnostic.includes('UserItemCollectionElements') && itemPointCleanupDiagnostic.includes('information_schema.STATISTICS') && itemPointCleanupDiagnostic.includes("fdEventType = 34") && itemPointCleanupDiagnostic.includes("fdPartyType IN (148,149)"), 
   'follow-up diagnostic covers Collection engines/keys and active EventType34 membership prerequisites');
ok(pairReport.includes('SendAsyncRaw(NetPacket packet)') && pairReport.includes('EncryptPacket(payload, false)') && pairReport.includes('raw opcode 1303'),
   'raw1303 reply path is documented as a raw wire send without a legacy TX alias');


ok(opcodeTable.includes('new Entry("eServer_GET_AVATAR_ITEM_ONE_REQ", 542, 1324)'),
   'raw542 maps to the legacy inventory-refresh request handler');
ok(connection.includes('case Opcodes.eServer_GET_AVATAR_ITEM_ONE_REQ:') && connection.includes('ItemHandle.Handle_GetAvatarItemOne(this, packetReader, b);'),
   'logical raw542 dispatches to the one-item inventory refresh handler');
ok(itemHandle.includes('Handle_GetAvatarItemOne(ClientConnection Client, PacketReader reader, byte last)') &&
   itemHandle.includes('int num = reader.ReadLEInt32();') && itemHandle.includes('getAvatarItemOne(currentAccount, itemnums, out var aItemInfo)'),
   'raw542 body is read as one ItemNum Int32 for inventory refresh');
ok(pairReport.includes('Raw1303 DWORD2 is an inventory refresh ItemNum') && pairReport.includes('exact equality with the ItemNum from the triggering raw1150 request'),
   'report records the DWORD2 refresh identity and preserves the unproven request echo relation');
ok(pairReport.includes('0x140CBF290') && pairReport.includes('0x14070DA90') && pairReport.includes('0x047E') && pairReport.includes('[ItemNum:Int32, 1:Int32]'),
   'Client action pair-check is linked to the exact raw1150 serializer and 8-byte body');
ok(pairReport.includes('0x1412BFBEE') && pairReport.includes('0x14134909C') && pairReport.includes('three callers of helper `0x140CBF290`'),
   'multiple UI action handlers share the exact ItemNum/PartyType ItemPoint gate');
ok(pairReport.includes('Status 4 branch') && pairReport.includes('Status 0 branch') && pairReport.includes('0x021E') && pairReport.includes('0x0500'),
   'raw1303 status0/status4 personal counter updates and raw542/raw1280 refreshes are recorded');
ok(pairReport.includes('status4 is required for the raw1303 ACK path to update the Type47 EventType34 point pair') && pairReport.includes('status0 hardcodes key `0`') && pairReport.includes('does not update the Type47 point pair'),
   'status4 updates active EventType34 key while status0 updates fixed key zero');
ok(pairReport.includes('0x9F8') && pairReport.includes('MSG_ADD_COMPETITION_EVENT_POINT') && pairReport.includes('0xB01') && pairReport.includes('MSG_CONTRIBUTE_SUCCESS'),
   'raw1303 status4/status0 callback keys resolve to the correct string-table success messages');
ok(pairReport.includes('three numeric conversions') && pairReport.includes('12-byte map record') && pairReport.includes('fourth `fdAddSeasonPassPoint` boolean is not converted or stored by this parser path'),
   'Client ItemPoint map stores three numeric columns, not the fourth boolean');
ok(pairReport.includes('0x777') && pairReport.includes('HS_ERR_UNKNOWN') && pairReport.includes('0x3C7') && pairReport.includes('FAILED_CANNOT_CONTRIBUTE_MORE_TODAY') && pairReport.includes('0xB1D') && pairReport.includes('MSG_DRHELL_BATTLE_CANNOT_INPUT'),
   'raw1303 status1/status2/status3 callback keys resolve to the explicit Client error messages');
ok(pairReport.includes('0x14074BF4F') && pairReport.includes('0x140767300') && pairReport.includes('0x04EA') && pairReport.includes('0x0517') && pairReport.includes('two WORD response IDs'),
   'Client registration helper binds raw1150 to raw1303 success and raw1258 failure response IDs');
ok(pairReport.includes('0x1406E59D7') && pairReport.includes('Unknown. protocol=%s') && pairReport.includes('CCommunityClient::dispatchPacket') && pairReport.includes('no typed payload parser'),
   'raw1258 is documented as the generic unknown-protocol diagnostic slot, not a typed failure-ACK parser');
ok(pairReport.includes('0x140767240') && pairReport.includes('client+0x188') && pairReport.includes('clears its state byte at node+2 recursively') && pairReport.includes('does not inspect the packet payload'),
   'incoming registered raw1258 receives generic response-state bookkeeping before its unknown-protocol dispatch, without a typed payload parser');
ok(pairReport.includes('LANGUAGECODE') && pairReport.includes('language header') && pairReport.includes('strongest Client-side candidate'),
   'report documents the header-adjusted string-table ordinal and distinguishes the Client-required status4 key from the unverified Server response');

ok(partyJoinSeedDiagnostic.includes('READ ONLY') && partyJoinSeedDiagnostic.includes('EssenCompetitionEventInfo') && partyJoinSeedDiagnostic.includes('GameDataCompetitionEventInfo') && partyJoinSeedDiagnostic.includes('GameDataCompetitionEventSubParty') && partyJoinSeedDiagnostic.includes('information_schema.PARAMETERS'),
   'new follow-up is a read-only query of event-definition, GameData and PartyJoin routine contracts');
ok(liveItemPointDbReport.includes('no EventType-34 PartyType definition') && liveItemPointDbReport.includes('LEAVE main_proc') && liveItemPointDbReport.includes('usp_competitionEvent_partyJoin'),
   'report records the silent AddPoint no-op and legacy PartyJoin dependency on event/GameData rows');
ok(atelierPartyTypeReport.includes('Atelier EventType 34 points are personal points') && atelierPartyTypeReport.includes('do not establish two competing EventType34 scoring teams') && atelierPartyTypeReport.includes('only PartyType 148'),
   'Atelier PartyType crosswalk preserves the user-confirmed personal-score/no-competing-teams contract');
ok(type47Matrix.includes('RandomJoin') && type47Matrix.includes('raw207') && type47Matrix.includes('Handle_RandomEnterRoom') && type47Matrix.includes('raw220') && type47Matrix.includes('Handle_PartyJoin'),
   'Type47 RandomJoin room-entry route is guarded as separate from Competition Event membership PartyJoin');
console.log('R188607 Competition Event ItemPoint raw capture acceptance: PASS');
console.log('INFO: raw1150 sender body is statically [ItemNum:Int32, 1:Int32]; raw1303 status4 is required to update EventType34, but the Server response and persistent debit/transaction remain unverified.');
