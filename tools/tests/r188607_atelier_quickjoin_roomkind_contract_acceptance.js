'use strict';
const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '../..');
function read(p) { return fs.readFileSync(path.join(root, p), 'utf8'); }

const checks = [];
function ok(value, message) {
  if (!value) throw new Error('FAIL: ' + message);
  checks.push(message);
}

const gameRoom = read('AgentServer/AgentServer.Packet/GameRoomHandle.cs');
const roomHolder = read('AgentServer/AgentServer.Holders/RoomHolder.cs');
const opcodes = read('AgentServer/AgentServer.Structuring.Opcode/R188607OpcodeTable.cs');
const eventHandle = read('AgentServer/AgentServer.Packet/CompetitionEventHandle.cs');
const nextGame = read('AgentServer/AgentServer.Holders/LoginTrafficManager.cs');

const quickJoinStart = gameRoom.indexOf('public static void Handle_RandomEnterRoom(');
const quickJoinEnd = gameRoom.indexOf('private const int ParkRoomKindId', quickJoinStart);
const quickJoin = gameRoom.slice(quickJoinStart, quickJoinEnd);
ok(quickJoinStart >= 0 && quickJoinEnd > quickJoinStart,
   'QuickJoin raw207 handler has a bounded method body');
const quickJoinFields = [
  'int roomkindid = reader.ReadLEInt32();',
  'reader.ReadByte();',
  'reader.ReadByte();',
  'reader.ReadByte();',
  'int mapnum = reader.ReadLEInt32();',
  'reader.ReadLEInt32();'
];
let cursor = -1;
for (const field of quickJoinFields) {
  const at = quickJoin.indexOf(field, cursor + 1);
  ok(at > cursor, 'QuickJoin body order: ' + field);
  cursor = at;
}
ok(quickJoin.includes('TryCreateRoomForQuickJoin(Client, roomkindid, last)'),
   'when no matching room exists, QuickJoin delegates to the empty-room creator');

const createStart = gameRoom.indexOf('private static bool TryCreateRoomForQuickJoin(');
const createEnd = gameRoom.indexOf('private static int ResolveEventMapNum', createStart);
const create = gameRoom.slice(createStart, createEnd);
ok(createStart >= 0 && createEnd > createStart,
   'QuickJoin empty-room creator has a bounded method body');
ok(create.includes('if (!RoomHolder.RoomKindInfos.TryGetValue(roomkindid, out var value))') &&
   create.includes('Log.Error("Invalid RoomKind ID:{0} userNum: {1}", roomkindid, currentAccount.UserNum);') &&
   create.includes('return false;'),
   'empty-room creation fails closed and logs Invalid RoomKind ID when RoomKindInfo is missing');
ok(create.includes('value.Channel == EventChannelId') &&
   create.includes('RoomHolder.RoomKindPlayerNum.ContainsKey(roomkindid)'),
   'after RoomKindInfo loads, event-room eligibility checks Channel 61 or an enabled PlayerCount entry');

ok(roomHolder.includes('mySqlCommand.CommandText = "usp_getRoomKindID";') &&
   roomHolder.includes('RoomKindInfos.TryAdd(Convert.ToInt32(mySqlDataReader["RoomKindID"]), value);'),
   'RoomKindInfo cache is populated from usp_getRoomKindID');
ok(roomHolder.includes('EssenCompetitionEvent_PlayerCount where fdUse = 1;') &&
   roomHolder.includes('RoomKindPlayerNum.TryAdd(int2, value2);'),
   'PlayerCount cache contains only enabled database rows');

ok(opcodes.includes('new Entry("eServer_QUICK_JOIN_REQ", 207, 63)'),
   'R188607 raw207 maps to logical QuickJoin request');
ok(opcodes.includes('new Entry("eServer_COMPETITION_EVENT_NEXT_GAMEINFO_ACK", 381, 546)'),
   'R188607 raw381 is a distinct NextGameInfo ACK mapping');
ok(opcodes.includes('new Entry("eServer_COMPETITION_EVENT_PARTY_JOIN_REQ"') ||
   opcodes.includes('eServer_COMPETITION_EVENT_PARTY_JOIN_REQ'),
   'Competition PartyJoin remains a separate logical opcode from QuickJoin');

ok(eventHandle.includes('Client.SendAsync(new CompetitionEvent_TodayGameInfo(last));'),
   'TodayGame request has its own handler/ACK send path');
ok(nextGame.includes('Client.SendAsync(new CompetitionEvent_NextGameInfo(last, scheduleStart, scheduleEnd));') &&
   nextGame.includes('ack=raw381'),
   'hourly ScheduleInfo sender emits the separate raw381 NextGameInfo path');

console.log('PASS: ' + checks.length + ' R188607 Atelier QuickJoin/RoomKind contract checks.');
for (const check of checks) console.log(' - ' + check);
console.log('INFO: source-level assertions only; Client runtime, DB, Release build and CI checks remain separate.');
