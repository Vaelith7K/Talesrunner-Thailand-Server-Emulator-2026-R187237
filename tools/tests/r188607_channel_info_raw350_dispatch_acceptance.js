// Static evidence guard for the R188607 raw350 Channel Info ACK receive path.
// This asserts source/document boundaries; it does not emulate the Client callback.
'use strict';
const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '../..');
function read(p) { return fs.readFileSync(path.join(root, p), 'utf8'); }
function ok(value, message) { if (!value) throw new Error(message); }

const report = read('reports/R188607/R188607_Lobby_Event_Control_Separation_Type47.md');
const tasks = read('.ai/NEXT_TASKS.md');
const table = read('AgentServer/AgentServer.Structuring.Opcode/R188607OpcodeTable.cs');
const handler = read('AgentServer/AgentServer.Packet.Send/GetOfficialCompetitionOpenTime.cs');
const lobby = read('AgentServer/AgentServer.Packet/LobbyHandle.cs');
const workflow = read('.github/workflows/r187237-room-compat-build.yml');

ok(report.includes('raw350') && report.includes('0x1406E4273') && report.includes('0x140793E00'),
   'report must identify the Client raw350 receive-dispatch path');
ok(report.includes('does not pass the supplied RDX packet cursor') &&
   report.includes('0x1402DF230') && report.includes('+0x97E8') && report.includes('+0x21E0'),
   'report must preserve the direct handler no-payload-reader/callback-container boundary');
ok(report.includes('does **not** prove that the outer ACK is semantically empty') &&
   report.includes('fields\' meanings or validate them'),
   'report must not infer that raw350 has an empty or validated body');
ok(report.includes('raw1463 `eServer_CHANNEL_INFO_REQ`') &&
   report.includes('raw1811 `eServer_EVENT_CHANNEL_GET_USER_POINT_REQ`') &&
   report.includes('logical3006'),
   'report must keep raw1463 Channel Info separate from raw1811 User Point');
ok(report.includes('raw1463 sender attribution correction: RoyalRumble UI path') &&
   report.includes('Lobby_RoyalRumble_Main.gui') &&
   report.includes('Lobby_RoyalRumbleGuide.gui') &&
   report.includes('Lobby_RoyalRumbleGuideDlg.gui') &&
   report.includes('CoopDlgBack'),
   'known raw1463 direct sender path must remain attributed to the RoyalRumble UI family');
ok(report.includes('count:Int32 = 1') && report.includes('value[0]:UInt32 = 0') &&
   report.includes('does not consume the following array element'),
   'report must preserve the identified raw1463 count+array shape and Server parser gap');
ok(report.includes('not evidence') && report.includes('EventChannelBtn') && report.includes('TypeID47'),
   'raw1463 sender attribution must not be used as EventChannelBtn/Type47 bootstrap proof');

ok(tasks.includes('Channel Info raw350 receive/body boundary') &&
   tasks.includes('four body-field semantics/validation and the UI effect are not'),
   'active G01 queue must contain the corrected raw350 evidence boundary');
ok(table.includes('new Entry("eServer_CHANNEL_INFO_REQ", 1463, 1811)') &&
   table.includes('new Entry("eServer_CHANNEL_INFO_ACK", 350, 2055)') &&
   table.includes('new Entry("eServer_EVENT_CHANNEL_GET_USER_POINT_REQ", 1811, 3006)') &&
   table.includes('new Entry("eServer_EVENT_CHANNEL_GET_USER_POINT_ACK", 1277, 3007)'),
   'R188607 opcode crosswalks must retain exact distinct raw/logical identities');

const writes = handler.match(/ns\.Write\((?:1|0)\);/g) || [];
ok(writes.length === 4 && handler.includes('ns.WriteOP(Opcodes.eServer_CHANNEL_INFO_ACK)'),
   'existing Server raw350 serializer must remain four Int32 values after the ACK opcode');
ok(lobby.includes('Handle_GetOfficialCompetitionOpenTime') &&
   lobby.includes('reader.ReadLEInt32();'),
   'Server Channel Info request handler must remain the existing one-Int32 consumer');
ok(workflow.includes('r188607_channel_info_raw350_dispatch_acceptance.js'),
   'manual compatibility workflow must include this evidence-boundary guard');

console.log('R188607 Channel Info raw350 receive-boundary acceptance: PASS');
console.log('INFO: static source guard only; callback effect, payload semantics and live Client consumption remain unverified.');