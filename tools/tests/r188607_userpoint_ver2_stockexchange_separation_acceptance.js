// Static contract guard for the separate R188607 USERPOINT_VER2 path and StockExchange boundary.
'use strict';
const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '../..');
function read(p) { return fs.readFileSync(path.join(root, p), 'utf8'); }
function ok(v, m) { if (!v) throw new Error(m); }
const table = read('AgentServer/AgentServer.Structuring.Opcode/R188607OpcodeTable.cs');
const enums = read('AgentServer/AgentServer.Structuring.Opcode/Opcodes.cs');
const connection = read('AgentServer/AgentServer.Network.Connection/ClientConnection.cs');
const lobby = read('AgentServer/AgentServer.Packet/LobbyHandle.cs');
const ack = read('AgentServer/AgentServer.Packet.Send/GetUserPoint.cs');
const stock = read('AgentServer/AgentServer.Packet/StockExchangeR188607Handle.cs');
const report = read('reports/R188607/R188607_StockExchange_Atelier_GUI_Trace.md');
const tasks = read('.ai/NEXT_TASKS.md');
const workflow = read('.github/workflows/r187237-room-compat-build.yml');
ok(table.includes('new Entry("eServer_USERPOINT_VER2_REQ", 1127, 1924)') && table.includes('new Entry("eServer_USERPOINT_VER2_ACK", 364, 1010)'), 'profile raw/logical crosswalk');
ok(enums.includes('eServer_USERPOINT_VER2_REQ = 1924') && enums.includes('eServer_USERPOINT_VER2_ACK = 1010'), 'legacy enum identities');
ok(connection.includes('case Opcodes.eServer_USERPOINT_VER2_REQ:') && connection.includes('LobbyHandle.Handle_GetUserPoint(this, packetReader, b);'), 'request dispatch');
const start = lobby.indexOf('public static void Handle_GetUserPoint');
const end = lobby.indexOf('public static void Handle_eServer_GET_ITEM_COLLECTION_INFO_REQ', start);
const body = lobby.slice(start, end);
ok(start >= 0 && end > start && body.includes('reader.ReadLEInt32()') && body.includes('requestUserPoint(currentAccount.UserNum, num, out var totlapoint, out var currentpoint)') && body.includes('new GetUserPoint(num, totlapoint, currentpoint, last)'), 'existing server request handler behavior');
ok(lobby.includes('new MySqlCommandHelper("usp_requestUserPoint")') && lobby.includes('GetInt("pointAccumulated")') && lobby.includes('GetInt("pointCurrent")'), 'stored procedure result contract');
ok(ack.includes('ns.WriteOP(Opcodes.eServer_USERPOINT_VER2_ACK)') && ack.includes('ns.Write(type);') && ack.includes('ns.Write(totlapoint);') && ack.includes('ns.Write(currentpoint);'), 'ACK field ordering');
ok(stock.includes('OuterWireOpcode = 2168') && stock.includes('case 20:') && stock.includes('"UserPointReceive"'), 'StockExchange command20 remains separate');
ok(report.includes('request raw1127 → legacy logical1924') && report.includes('ACK raw364 → legacy logical1010'), 'correct raw/logical description');
ok(report.includes('0x140793F60') && report.includes('CGameUserPointManagement') && report.includes('vtable slot +0x21e8'), 'Client raw364 parser/update trace');
ok(report.includes('two trailing request values remain unresolved'), 'native request vs Server parser gap');
ok(report.includes('No StockExchange-originated USERPOINT_VER2 request for keys') && report.includes('must not be replaced by a generic raw364 USERPOINT_VER2 ACK'), 'StockExchange protocol boundary');
ok(tasks.includes('USERPOINT_VER2 / StockExchange separation') && tasks.includes('raw1127→logical1924 request and raw364→logical1010 ACK'), 'G01 task note');
ok(workflow.includes('r188607_userpoint_ver2_stockexchange_separation_acceptance.js'), 'manual workflow hook');
console.log('R188607 USERPOINT_VER2 crosswalk/parser/StockExchange separation: PASS');
console.log('INFO: static source guard only; request trailing fields, deployed usp_requestUserPoint and StockExchange-originated point refresh remain unverified.');
