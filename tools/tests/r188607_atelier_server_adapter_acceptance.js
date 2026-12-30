// Static acceptance for the R188607 Atelier ItemPoint transaction and QuickJoin map adapter.
'use strict';

const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '../..');
function read(p) { return fs.readFileSync(path.join(root, p), 'utf8'); }
function ok(value, message) {
  if (!value) throw new Error(message);
  process.stdout.write('PASS ' + message + '\n');
}

const itemPoint = read('AgentServer/AgentServer.Packet/CompetitionEventItemPointR188607Handle.cs');
const itemPointAck = read('AgentServer/AgentServer.Packet.Send/CompetitionEventItemPointR188607Ack.cs');
const project = read('AgentServer/AgentServer.csproj');
const connection = read('AgentServer/AgentServer.Network.Connection/ClientConnection.cs');
const room = read('AgentServer/AgentServer.Packet/GameRoomHandle.cs');
const opcodeTable = read('AgentServer/AgentServer.Structuring.Opcode/R188607OpcodeTable.cs');
const serverOpcodes = read('AgentServer/AgentServer.Structuring.Opcode/Opcodes.cs');
const rxBroad = read('protocol-maps/R188607/agent_rx_broad.tsv');
const txBroad = read('protocol-maps/R188607/agent_tx_broad.tsv');
const dbReport = read('reports/R188607/G01_Atelier_Live_DB_Procedure_Contract_2026-12-30.md');
const itemPointReport = read('reports/R188607/G01_Atelier_EventType34_Personal_AddPoint_DB_Crosswalk_2026-12-30.md');
const roomReport = read('reports/R188607/G01_Atelier_RoomKind_Resource_Parameters_2026-12-30.md');
const atelierSeed = read('database/migrations/R188607_Atelier_EventType34_PersonalParty148_Seed.sql');
const partyJoinSeedDiagnostic = read('database/diagnostics/G01_Atelier_EventType34_PartyJoin_SeedContract_ReadOnly.sql');
const partyJoinPostflight = read('database/diagnostics/G01_Atelier_EventType34_PartyJoin_PostJoin_ReadOnly.sql');

ok(itemPoint.includes('Profile.ProfileId, "R188607"'),
   'ItemPoint handling is isolated to R188607');
ok(itemPoint.includes('int bodyBytes = packetBytes - 3;') &&
   itemPoint.includes('if (bodyBytes != 8)') &&
   itemPoint.includes('int itemNum = ReadInt32LE(decryptedPacket, 2)') &&
   itemPoint.includes('int requestCount = ReadInt32LE(decryptedPacket, 6)'),
   'raw1150 requires exactly ItemNum:Int32 + count:Int32');
ok(itemPoint.includes('case 132388: point = 100;') &&
   itemPoint.includes('case 132394: point = 1000;') &&
   itemPoint.includes('case 132400: point = 10000;') &&
   itemPoint.includes('case 132406: point = 50000;'),
   'four Atelier ItemPoint IDs use the resource point values');
ok(itemPoint.includes('ServerSettingHolder.ServerSettings.useCompetitionEvent != AtelierEventType') &&
   itemPoint.includes('ReadSettingForUpdate') &&
   itemPoint.includes('database-event-settings-not-active-for-event34'),
   'both cached and transaction-locked database settings must identify EventType34');
ok(itemPoint.includes('e.fdEventType = @eventType') &&
   itemPoint.includes('membershipCount != 1 || resolvedPartyType != AtelierItemPointPartyType') &&
   itemPoint.includes('AtelierItemPointPartyType = 148'),
   'transaction requires exactly one active EventType34 PartyType148 membership');
ok(itemPoint.includes('FOR UPDATE') &&
   itemPoint.includes('tblAvatarUser') &&
   itemPoint.includes('fdCount >= 1') &&
   itemPoint.includes('fdCount = fdCount - 1'),
   'inventory is row-locked and debited conditionally inside the transaction');
ok(itemPoint.includes('DELETE FROM tblAvatarUserAttr') &&
   itemPoint.includes('EssenItemCollectionDesc') &&
   itemPoint.includes('UserItemCollectionElements') &&
   itemPoint.includes('fdReleasedItemCount'),
   'legacy last-stack and Collection cleanup effects are carried into the same transaction');
ok(itemPoint.includes('new MySqlCommand(\n                                "usp_competitionEvent_addPoint", connection, transaction)') &&
   itemPoint.includes('addPoint.CommandType = CommandType.StoredProcedure'),
   'personal AddPoint procedure runs on the same caller-owned MySqlTransaction');
ok(itemPoint.includes('pointAfter != pointBefore + point || accPointAfter != accPointBefore + point') &&
   itemPoint.includes('transaction.Commit();'),
   'both personal counters are checked for the exact delta before commit');
const transactionMethodIndex = itemPoint.indexOf('private static bool TryAwardPersonalPoint(');
const commitIndex = itemPoint.indexOf('transaction.Commit();', transactionMethodIndex);
const awardCallIndex = itemPoint.indexOf('if (!TryAwardPersonalPoint(');
const ackIndex = itemPoint.indexOf('client.SendAsyncRaw(');
ok(transactionMethodIndex >= 0 && commitIndex > transactionMethodIndex &&
   awardCallIndex >= 0 && ackIndex > awardCallIndex,
   'raw1303 is queued only after the transaction helper committed and returned success');
const captureOnlyStart = itemPoint.indexOf('if (rawOpcode != PointAddUseItemRequest)');
const captureOnlyEnd = itemPoint.indexOf('// The decrypted outer frame', captureOnlyStart);
const captureOnlyBlock = itemPoint.slice(captureOnlyStart, captureOnlyEnd);
ok(captureOnlyStart >= 0 && captureOnlyEnd > captureOnlyStart &&
   captureOnlyBlock.includes('Log.Warning(') &&
   captureOnlyBlock.includes('ackSent=false persistenceChanged=false') &&
   captureOnlyBlock.includes('return true;'),
   'other ItemPoint-related raw requests remain non-mutating/capture-only');
ok(itemPointAck.includes('ns.Write((short)1303);') &&
   itemPointAck.includes('ns.Write(pointDelta);') &&
   itemPointAck.includes('ns.Write(accPointDelta);') &&
   itemPointAck.includes('ns.Write(itemNum);') &&
   itemPointAck.includes('ns.Write(status);'),
   'raw-wire 1303 serializer emits point, accumulated point, ItemNum, and status in order');
ok(itemPoint.includes('new CompetitionEventItemPointR188607Ack(point, point, itemNum, 4)'),
   'success response selects status4 for the active EventType personal point pair');
ok(project.includes('AgentServer.Packet.Send\\CompetitionEventItemPointR188607Ack.cs'),
   'new ACK serializer is included in the explicit AgentServer compile list');
ok(connection.includes('CompetitionEventItemPointR188607Handle.Handles(wire)') &&
   connection.indexOf('CompetitionEventItemPointR188607Handle.Handles(wire)') <
     connection.indexOf('switch ((Opcodes)num)'),
   'raw requests are intercepted before the shared logical opcode switch');
ok(!serverOpcodes.includes('eServer_COMPETITION_EVENT_POINT_ADD_USE_ITEM_ACK') &&
   !opcodeTable.includes('POINT_ADD_USE_ITEM_ACK'),
   'raw1303 is not introduced as a fake legacy logical opcode');
for (const raw of [1150, 1739, 1224]) {
  ok(!rxBroad.split(/\r?\n/).some(line => line.split('\t')[0] === String(raw)),
     'raw ' + raw + ' remains outside broad RX translation');
  ok(!opcodeTable.split(/\r?\n/).some(line => line.includes('new Entry(') &&
      new RegExp(',\\s*' + raw + ',').test(line)),
     'raw ' + raw + ' has no legacy logical-handler alias');
}
ok(dbReport.includes('EssenCompetitionEventInfo') &&
   dbReport.includes('no rows') &&
   dbReport.includes('fdEventType=34') &&
   dbReport.includes('raw1150'),
   'database report records the EventType34 membership/configuration blocker');
ok(itemPointReport.includes('personal fdPoint') &&
   itemPointReport.includes('personal fdAccPoint') &&
   itemPointReport.includes('must not be patched by adding 34 to a team aggregate list'),
   'AddPoint remains personal-only for EventType34');

ok(room.includes('IsR188607AtelierRoomKind(Client, roomkindid)') &&
   room.includes('hasRoomKindInfo || IsR188607AtelierRoomKind(Client, roomkindid)'),
   'Atelier existing-room map filter works without RoomKind metadata only for R188607');
ok(room.includes('TryGetR188607AtelierMapNum(Client, roomkindid, out int atelierMapNum)') &&
   room.includes('case 392: mapNum = 5314;') &&
   room.includes('case 393: mapNum = 5315;') &&
   room.includes('case 394: mapNum = 80301;') &&
   room.includes('case 395: mapNum = 80302;') &&
   room.includes('case 396: mapNum = 5316;') &&
   room.includes('case 397: mapNum = 5317;') &&
   room.includes('case 398: mapNum = 5314;') &&
   room.includes('case 399: mapNum = 5314;') &&
   room.includes('case 400: mapNum = 5314;') &&
   room.includes('case 402: mapNum = 5318;'),
   'all ten Client-backed Atelier RoomKind to MapNum pairs are explicit');
ok(roomReport.includes('392') && roomReport.includes('402') &&
   roomReport.includes('QuickJoinItemMode'),
   'RoomKind report records the resource-derived range and unresolved mode metadata');
ok(room.includes('if (!RoomHolder.RoomKindInfos.TryGetValue(roomkindid, out var value))') &&
   room.includes('return false;'),
   'empty-room creation still fails closed when DB RoomKind metadata is absent');
ok(!txBroad.split(/\r?\n/).some(line => line.includes('POINT_ADD_USE_ITEM_ACK')),
   'raw1303 success is not sent through the broad logical TX map');
ok(atelierSeed.includes('EssenCompetitionEvent_JoinRatioReward') &&
   atelierSeed.includes('fdCompetitionType = 34 AND fdPartyType IN (148,149)') &&
   atelierSeed.includes('FROM EssenCompetitionEventSubParty') &&
   atelierSeed.includes('FROM GameDataCompetitionEventSubParty') &&
   atelierSeed.includes('fdMainPartyType IN (148,149)') &&
   atelierSeed.includes('Expected: ZERO rows') &&
   atelierSeed.includes('no 148 SubParty row exists'),
   'operator seed preflights and postflights both PartyTypes and both SubParty tables');
ok(partyJoinSeedDiagnostic.includes('EssenCompetitionEvent_JoinRatioReward') &&
   partyJoinSeedDiagnostic.includes('fdCompetitionType = 34 AND fdPartyType IN (148,149)') &&
   partyJoinSeedDiagnostic.includes('expected output is ZERO rows'),
   'read-only PartyJoin diagnostic exposes the EventType34 JoinRatioReward stop condition');
ok(partyJoinPostflight.includes('e.fdEventType = 34') &&
   partyJoinPostflight.includes('u.fdPartyType = 148') &&
   partyJoinPostflight.includes('u.fdSubPartyType') &&
   partyJoinPostflight.includes('fdPoint') &&
   partyJoinPostflight.includes('fdAccPoint') &&
   partyJoinPostflight.includes('SET @userNum := 0'),
   'post-PartyJoin read-only diagnostic checks personal Party148 membership and point baseline');
ok(atelierSeed.includes('START TRANSACTION;') &&
   !atelierSeed.includes('\nCOMMIT;\n'),
   'EventType34 seed remains open for explicit operator review/commit');

ok(atelierSeed.includes('existingParty148MembershipRowsBeforeSeed') &&
   atelierSeed.includes('Expected before seed: ZERO rows'),
   'write-capable seed rejects pre-existing Party148 memberships before it creates the EventType34 definition');
ok(partyJoinSeedDiagnostic.includes('existingParty148MembershipRows') &&
   partyJoinSeedDiagnostic.includes('UserCompetitionEventPartyInfo has no fdEventType column'),
   'read-only diagnostic exposes historical Party148 membership rows before the seed can reclassify them');

process.stdout.write('All R188607 Atelier Server adapter assertions passed.\n');
