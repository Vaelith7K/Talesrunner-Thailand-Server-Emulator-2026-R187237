// Static acceptance for R188607 OneDayMission Event Status opcode translation and current payload boundary.
'use strict';
const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '../..');
function read(p) { return fs.readFileSync(path.join(root, p), 'utf8'); }
function ok(value, message) { if (!value) throw new Error(message); }

const table = read('AgentServer/AgentServer.Structuring.Opcode/R188607OpcodeTable.cs');
const opcodes = read('AgentServer/AgentServer.Structuring.Opcode/Opcodes.cs');
const connection = read('AgentServer/AgentServer.Network.Connection/ClientConnection.cs');
const unknown = read('AgentServer/AgentServer.Packet/UnknownHandle.cs');
const ack = read('AgentServer/AgentServer.Packet.Send/OnedayMission_EventStatusAck.cs');

ok(table.includes('new Entry("eServer_ONEDAY_MISSION_GET_EVENT_MISSION_STATUS_REQ", 1123, 205)'),
   'R188607 raw1123 request maps to logical205');
ok(table.includes('new Entry("eServer_ONEDAY_MISSION_GET_EVENT_MISSION_STATUS_ACK", 756, 1395)'),
   'R188607 logical1395 Event Status ACK maps to raw756');
ok(table.includes('new Entry("eServer_ONEDAY_MISSION_GET_EVENT_MISSION_STATUS_FAILED_ACK", 1625, 1400)'),
   'R188607 logical1400 Event Status FAILED ACK maps to raw1625');
ok(opcodes.includes('eServer_ONEDAY_MISSION_GET_EVENT_MISSION_STATUS_REQ = 205') &&
   opcodes.includes('eServer_ONEDAY_MISSION_GET_EVENT_MISSION_STATUS_ACK = 1395') &&
   opcodes.includes('eServer_ONEDAY_MISSION_GET_EVENT_MISSION_STATUS_FAILED_ACK = 1400'),
   'logical enum values agree with the profile table');
ok(table.includes('new Entry("eServer_SHOP_DISPLAY_DATE_LIST_ACK", 1969, 1985)'),
   'raw1985 remains the unrelated Shop Display Date List ACK');

const route = connection.indexOf('case Opcodes.eServer_ONEDAY_MISSION_GET_EVENT_MISSION_STATUS_REQ:');
const routeCall = connection.indexOf('UnknownHandle.Handle_FF5602(this, packetReader, b)', route);
const nextCase = connection.indexOf('\n\t\t\t\tcase ', route + 1);
ok(route >= 0 && routeCall > route && (nextCase < 0 || routeCall < nextCase),
   'logical205 dispatches to the dedicated Event Status request handler');
ok(unknown.includes('reader.Remaining < 4') && unknown.includes('int group = reader.ReadLEInt32();'),
   'request handler requires and reads the Int32 group selector');
ok(unknown.includes('new OnedayMission_EventStatusAck(group, last)'),
   'request handler returns the Event Status ACK serializer');

ok(ack.includes('WriteOP(Opcodes.eServer_ONEDAY_MISSION_GET_EVENT_MISSION_STATUS_ACK)'),
   'serializer uses logical Event Status ACK and profile TX translation');
ok(ack.includes('ns.Write(group);') && ack.includes('ns.Fill(23);'),
   'existing placeholder body remains group plus 23 zero bytes');
ok(!ack.includes('Wire 1985') && ack.includes('raw wire opcode 756'),
   'stale raw1985 comment is removed and R188607 raw756 mapping is documented');
ok(ack.includes('payload below is still provisional') || ack.includes('parser/body contract has not'),
   'the unverified padded payload remains explicitly provisional');

console.log('R188607 Event Mission Status wire mapping acceptance: PASS');
console.log('INFO: raw1123 -> logical205 -> logical1395/raw756 ACK; 27-byte body remains provisional.');
