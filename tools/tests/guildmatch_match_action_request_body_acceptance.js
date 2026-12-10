'use strict';

// Source-contract regression for the recovered R187237 outer GuildMatch request 1469.
// The client body is Int16 status + Int64 PartyID; server dispatch must remain withheld
// until PartyID is mapped to a verified server-side entity.
const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '../..');
const read = p => fs.readFileSync(path.join(root, p), 'utf8').replace(/\r\n/g, '\n');

const gate = read('AgentServer/AgentServer.Packet/GuildMatchR187237Handle.cs');
const legacy = read('AgentServer/AgentServer.Packet/GuildMatchHandle.cs');
const report = read('reports/Task57/Task57_R187237_GuildMatch_MatchAction_Request_1469_Body.md');
const clientConnection = read('AgentServer/AgentServer.Network.Connection/ClientConnection.cs');

function check(ok, message) {
  if (!ok) {
    console.error('FAIL: ' + message);
    process.exitCode = 1;
  }
}

check(report.includes('Int16 status') && report.includes('Int64 PartyID') &&
  report.includes('0x14068F606') && report.includes('0x14068F635') &&
  report.includes('0x14068F65F') && report.includes('CANCEL : PartyID[%ld]'),
  'Task57 records the sender, exact 2+8-byte body writes, and PartyID label');

check(gate.includes('case 1469: eventName = "1469_MATCH_ACTION_REQ_REACHED";') &&
  gate.includes('body=Int16_status+Int64_PartyID') &&
  gate.includes('PartyID_to_server_entity_mapping_unverified'),
  'raw 1469 remains fail-closed with the recovered body contract in diagnostics');

check(legacy.includes('short status = reader.ReadLEInt16();') &&
  legacy.includes('int guildmatchroomid = reader.ReadLEInt32();'),
  'legacy ChooseGuildForMatch remains the incompatible 2+4-byte parser');

check(clientConnection.includes('Handle_UnmappedStageRequest') &&
  clientConnection.includes('1469'),
  'raw 1469 remains intercepted at the raw-wire boundary');

if (process.exitCode) process.exit(process.exitCode);
console.log('PASS: GuildMatch Match Action request 1469 body gate');
