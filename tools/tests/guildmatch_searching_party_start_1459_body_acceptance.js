'use strict';

// R187237 raw 1459 sender body and existing RX path contract.
// The Client CSV omits a body descriptor, but disassembly proves a 16-bit body field.
const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '../..');
const read = p => fs.readFileSync(path.join(root, p), 'utf8').replace(/\r\n/g, '\n');
const report = read('reports/Task60/Task60_R187237_SearchingPartyStart_Request_1459_Int16_Body.md');
const table = read('AgentServer/AgentServer.Structuring.Opcode/R187237OpcodeTable.cs');
const connection = read('AgentServer/AgentServer.Network.Connection/ClientConnection.cs');
const agent = read('AgentServer/AgentServer.Packet/GuildMatchHandle.cs');
const forward = read('AgentServer/AgentServer.Packet.RoomServer/RM_PickGuildForMatch.cs');
const room = read('RoomServer/RoomServer.Packet/GuildMatchHandle.cs');

function check(ok, message) {
  if (!ok) {
    console.error('FAIL: ' + message);
    process.exitCode = 1;
  }
}
check(report.includes('0x141523580') && report.includes('0x1415235AB') &&
  report.includes('Int16') && report.includes('onRecvGuildMatchRegistMatchOK'),
  'Task60 documents the exact sender writes and function context');
check(table.includes('new Entry("eServer_GUILDMATCH_SEARCHING_PARTY_START_REQ", 1459, 1216)'),
  'raw 1459 remains mapped to logical Searching Party Start');
check(connection.includes('wire == 1459') === false &&
  connection.includes('raw 1459 is now an approved R187237 RX mapping'),
  'raw 1459 is not swallowed by the unmapped-stage gate');
check(agent.includes('short mode = reader.ReadLEInt16();') &&
  agent.includes('new RM_PickGuildForMatch(currentAccount, mode, last)'),
  'AgentServer consumes and forwards the verified 16-bit field');
check(forward.includes('ns.Write(status);') &&
  room.includes('reader.ReadLEInt16();'),
  'RoomServer inter-server packet and handler preserve the 16-bit field width');
if (process.exitCode) process.exit(process.exitCode);
console.log('PASS: R187237 raw 1459 Int16 body route');
