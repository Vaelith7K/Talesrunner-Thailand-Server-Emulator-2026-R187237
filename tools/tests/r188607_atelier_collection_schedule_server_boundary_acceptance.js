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

const dispatch = read('AgentServer/AgentServer.Network.Connection/ClientConnection.cs');
const group21 = read('AgentServer/AgentServer.Packet/AtelierCategoryGroup21R188607Handle.cs');
const group23 = read('AgentServer/AgentServer.Packet/MyAtelierGroup23R188607Handle.cs');
const claim = read('AgentServer/AgentServer.Packet/ItemCollectionR188607Handle.cs');

function handlerBody(source, methodName, nextMethodName) {
  const start = source.indexOf(methodName);
  const end = source.indexOf(nextMethodName, start);
  if (start < 0 || end <= start) throw new Error('Cannot isolate handler: ' + methodName);
  return source.slice(start, end);
}

ok(group21.includes('private const int CollectionGroup = 21;') &&
   group21.includes('private const int CollectionType = 175;'),
   'Group21 maps explicitly to fdType/CollectionType175');
ok(group23.includes('private const int CollectionGroup = 23;') &&
   group23.includes('private const int CollectionType = 187;'),
   'Group23 maps explicitly to fdType/CollectionType187');
ok(group21.includes('packet.Length == ExpectedPacketBytes') &&
   group21.includes('ReadInt32LE(packet, 2) == RequestInner') &&
   group21.includes('ReadInt32LE(packet, 6) == CollectionGroup') &&
   group21.includes('packet[10] == RequestFlag'),
   'Group21 route validates exact raw2169/inner2/group/flag packet shape');
ok(group23.includes('packet.Length == ExpectedPacketBytes') &&
   group23.includes('ReadInt32LE(packet, 2) == RequestInner') &&
   group23.includes('ReadInt32LE(packet, 6) == CollectionGroup') &&
   group23.includes('packet[10] == RequestFlag'),
   'Group23 route validates exact raw2169/inner2/group/flag packet shape');

const sql175 = group21.slice(group21.indexOf('SELECT COUNT(DISTINCT'), group21.indexOf('connection)', group21.indexOf('SELECT COUNT(DISTINCT')));
const sql187 = group23.slice(group23.indexOf('SELECT COUNT(DISTINCT'), group23.indexOf('connection)', group23.indexOf('SELECT COUNT(DISTINCT')));
ok(sql175.includes('i.fdType = @t') && sql175.includes('i.fdUse = 1') &&
   sql175.includes('u.fdUserNum = @u') && !/Schedule_Start|Schedule_End|ClientScheduleOpen_Test|DateTime|GameDate/i.test(sql175),
   'CollectionType175 count query is user-owned/fdUse filtered and has no Client resource date gate');
ok(sql187.includes('i.fdType = @t') && sql187.includes('i.fdUse = 1') &&
   sql187.includes('u.fdUserNum = @u') && !/Schedule_Start|Schedule_End|ClientScheduleOpen_Test|DateTime|GameDate/i.test(sql187),
   'CollectionType187 count query is user-owned/fdUse filtered and has no Client resource date gate');
ok(group21.includes('new PackedItemCollectionValueAck(collectionNumCount, last)') &&
   group23.includes('new PackedItemCollectionValueAck(itemCount, last)'),
   'Both collection read paths use the existing inner5 status/value ACK serializer');

const g23Dispatch = dispatch.indexOf('MyAtelierGroup23R188607Handle.Handles(wire, packetReader.Buffer)');
const g21Dispatch = dispatch.indexOf('AtelierCategoryGroup21R188607Handle.Handles(wire, packetReader.Buffer)');
const claimDispatch = dispatch.indexOf('ItemCollectionR188607Handle.Handles(wire, packetReader.Buffer)');
ok(g23Dispatch >= 0 && g21Dispatch > g23Dispatch && claimDispatch > g21Dispatch,
   'R188607 dispatch intercepts Group23, Group21, then individual reward capture before legacy fallback');
ok(dispatch.slice(g23Dispatch, dispatch.indexOf('return;', g23Dispatch)).includes('isR188607Profile') &&
   dispatch.slice(g21Dispatch, dispatch.indexOf('return;', g21Dispatch)).includes('isR188607Profile'),
   'Both collection read routes are guarded by the R188607 profile and login state');

const claimStart = claim.indexOf('public static bool HandleProtocol');
const claimBody = claim.slice(claimStart);
ok(claim.includes('private const int ClaimRequestCommand = 6;') &&
   claim.includes('expectedAckCommand=7') && claim.includes('EVENT_REWARD_ACK'),
   'My Atelier individual reward raw2169 inner6 expects separate inner7 EVENT_REWARD_ACK');
ok(claimBody.includes('ackSent=false') && claimBody.includes('return true;') &&
   !claimBody.includes('MySqlConnection') && !claimBody.includes('SendAsync('),
   'Individual reward handler remains capture-only with no DB mutation and no fabricated ACK');

console.log('PASS: ' + checks.length + ' R188607 Atelier Collection Server-boundary assertions.');
for (const check of checks) console.log(' - ' + check);
console.log('INFO: source-level guard only; it does not prove live Server authorization or DB behavior.');
