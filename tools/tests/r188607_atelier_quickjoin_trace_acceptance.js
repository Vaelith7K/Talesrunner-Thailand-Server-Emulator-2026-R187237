'use strict';
const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '../..');
const game = fs.readFileSync(path.join(root, 'AgentServer/AgentServer.Packet/GameRoomHandle.cs'), 'utf8');
const connection = fs.readFileSync(path.join(root, 'AgentServer/AgentServer.Network.Connection/ClientConnection.cs'), 'utf8');
const checks = [];
function ok(value, message) { if (!value) throw new Error('FAIL: ' + message); checks.push(message); }

const start = game.indexOf('public static void Handle_RandomEnterRoom');
const end = game.indexOf('private const int ParkRoomKindId', start);
const handler = game.slice(start, end);
ok(start >= 0 && end > start, 'RandomEnterRoom handler region is present');
ok(/int roomkindid = reader\.ReadLEInt32\(\);\s*byte requestFlag0 = reader\.ReadByte\(\);\s*byte requestFlag1 = reader\.ReadByte\(\);\s*byte requestFlag2 = reader\.ReadByte\(\);\s*int mapnum = reader\.ReadLEInt32\(\);\s*int requestTail = reader\.ReadLEInt32\(\);/.test(handler),
  'raw207 request parser keeps RoomKind, three byte flags, MapNum and trailing DWORD field order');
ok(handler.includes('ATELIER_QUICKJOIN_REQUEST') && handler.includes('requestedMapNum={3}') &&
   handler.includes('allRoomKindCount, exactMapRoomCount, eligibleRoomCount'),
  'R188607 Atelier request trace records requested tuple and room/map candidate counts');
ok(handler.includes('ATELIER_QUICKJOIN_NO_MATCH') && handler.includes('createSubmitted'),
  'empty-room path records whether quick-create was submitted');
ok(handler.includes('ATELIER_QUICKJOIN_SELECTED_ROOM') && handler.includes('selectedMapNum={6}'),
  'existing-room path records the actual selected MapNum');
ok(handler.includes('ATELIER_QUICKJOIN_CREATE_ROOM') && handler.includes('createdMapNum={3}'),
  'quick-create path records the MapNum resolved for the Atelier RoomKind');

const expected = [[392,5314],[393,5315],[394,80301],[395,80302],[396,5316],[397,5317],[398,5314],[399,5314],[400,5314],[402,5318]];
for (const [kind, map] of expected) {
  ok(game.includes('case ' + kind + ': mapNum = ' + map + ';'), 'official RoomKind/MapNum crosswalk ' + kind + ' -> ' + map);
}
ok(/source = source\.Where\(\(NormalRoom w\) => w\.MapNum == mapnum\);/.test(handler),
  'Atelier existing-room search preserves the requested MapNum constraint');
ok(/source = source\.OrderBy|source\.OrderBy/.test(handler) && handler.includes('normalRoom.MapNum'),
  'selected existing room path retains the chosen room MapNum in its trace');

const raw381 = connection.indexOf('NEXT_GAMEINFO_ACK_TX');
ok(raw381 >= 0 && connection.slice(raw381, raw381 + 1000).includes('BitConverter.ToString(payload)') &&
   connection.slice(raw381, raw381 + 1000).includes('scheduleRowId={5}'),
  'raw381 TX trace records first DWORD Schedule row ID and full logical payload');

console.log('PASS: ' + checks.length + ' R188607 Atelier QuickJoin diagnostic assertions.');
for (const check of checks) console.log(' - ' + check);
console.log('INFO: source-level checks only; execute after Release build/restart and a single controlled Join click.');
