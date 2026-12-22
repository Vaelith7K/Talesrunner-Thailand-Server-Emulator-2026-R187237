// Static acceptance for the R188607 Atelier PointGathering capture route.
'use strict';
const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '../..');
function read(p) { return fs.readFileSync(path.join(root, p), 'utf8'); }
function ok(value, message) { if (!value) throw new Error(message); }

const handler = read('AgentServer/AgentServer.Packet/PointGatheringR188607Handle.cs');
const connection = read('AgentServer/AgentServer.Network.Connection/ClientConnection.cs');
const project = read('AgentServer/AgentServer.csproj');
const table = read('AgentServer/AgentServer.Structuring.Opcode/R188607OpcodeTable.cs');

ok(handler.includes('return rawOpcode == 2184'), 'PointGathering adapter is restricted to raw 2184');
ok(handler.includes('Profile.ProfileId, "R188607"'), 'adapter is guarded by R188607 profile');
ok(handler.includes('ackSent=false'), 'adapter explicitly withholds unverified ACKs');
ok(handler.includes('return requestCommand == 0 ? 1 : -1;'),
   'only the proven Mission/Lottery command-0 => Client receive command-1 pairing is recorded');
ok(handler.includes('expectedResponseCommand={ExpectedResponseCommand}'),
   'capture logs the source-grounded response selector without guessing other command pairs');
ok(handler.includes('secondArgument={SecondArgument}') &&
   handler.includes('int secondArgument = argumentBytes >= 8'),
   'capture records the second Int32 for confirmed two-argument nested request builders');
ok(handler.includes('decryptedPacket[10]') && handler.includes('decryptedPacket[11]') &&
   handler.includes('decryptedPacket[12]') && handler.includes('decryptedPacket[13]'),
   'second Int32 is decoded from packet offsets 10..13 after outer opcode, nested selector and arg0');
ok(handler.includes('return requestCommand == 0 ? 1 : -1;'),
   'command 5 is not assigned an ACK merely because its Client receive selector is also 5');
ok(!/pgNum\s*=\s*(82|87)\b/i.test(handler),
   'adapter does not hardcode either parent PPVer2 PGNum87 or Mission-page PGNum82');

for (const [command, bytes] of [[0,4],[2,8],[5,8],[7,4],[9,8]]) {
  ok(handler.includes('case '+command+': return '+bytes+';'),
     'known nested request builder shape '+command+' => '+bytes+' argument bytes');
}
const route = connection.indexOf('isR188607Profile && wire == 2184');
const logicalSwitch = connection.indexOf('switch ((Opcodes)num)');
ok(route >= 0 && logicalSwitch >= 0 && route < logicalSwitch,
   'raw 2184 is intercepted before generic logical dispatch');
ok(connection.includes('PointGatheringR188607Handle.HandleProtocol(this, packetReader.Buffer)'),
   'ClientConnection invokes the profile-specific capture adapter');
ok(project.includes('AgentServer.Packet\\PointGatheringR188607Handle.cs'),
   'PointGathering adapter is included in AgentServer.csproj');
ok(!/new Entry\("[^"]+",\s*2184,/.test(table),
   'raw 2184 is not added to the shared opcode map');
ok(handler.includes('int bodyBytes = Math.Max(0, packetBytes - 3);'),
   'PointGathering body length excludes both the 2-byte opcode and trailing sequence byte');
ok(handler.includes('int argumentBytes = Math.Max(0, bodyBytes - 4);'),
   'nested argument-size validation excludes the command and TCP sequence byte');
ok(handler.includes('command={Command}') && handler.includes('argumentBytes={ArgumentBytes}'),
   'capture records nested command and argument-size diagnostics');
ok(!handler.includes('SendAsync(') && !handler.includes('SendAsyncRaw('),
   'adapter does not fabricate PointGathering response rows');

console.log('R188607 PointGathering raw dispatch acceptance: PASS');
console.log('INFO: raw 2184 is intercepted for capture only; response rows and reward persistence remain unimplemented.');
