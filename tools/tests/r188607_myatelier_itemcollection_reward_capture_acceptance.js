// Static acceptance for the R188607 My Atelier ItemCollection command-6 capture gate.
'use strict';
const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '../..');
function read(p) { return fs.readFileSync(path.join(root, p), 'utf8'); }
function ok(value, message) { if (!value) throw new Error(message); }

const handler = read('AgentServer/AgentServer.Packet/ItemCollectionR188607Handle.cs');
const connection = read('AgentServer/AgentServer.Network.Connection/ClientConnection.cs');
const project = read('AgentServer/AgentServer.csproj');
const opcode = read('AgentServer/AgentServer.Structuring.Opcode/R188607OpcodeTable.cs');
const lobby = read('AgentServer/AgentServer.Packet/LobbyHandle.cs');

ok(handler.includes('RawOuterOpcode = 2169'), 'capture is limited to raw ItemCollection opcode 2169');
ok(handler.includes('ClaimRequestCommand = 6'), 'capture is limited to My Atelier reward request command 6');
ok(handler.includes('ExpectedBodyBytes = 13'), 'expected body is command + two Int32 args + byte flag');
ok(handler.includes('ReadInt32LE(packet, 6)'), 'selected-row argument is captured from the first Int32 request slot');
ok(handler.includes('ReadInt32LE(packet, 10)'), 'second Int32 request argument is captured separately');
ok(handler.includes('packet[14]'), 'one-byte claim flag is read after the two Int32 arguments');
ok(handler.includes('packet.Length - 3'), 'request body size excludes outer opcode and trailing sequence byte');
ok(handler.includes('expectedAckCommand=7'), 'diagnostic records expected EVENT_REWARD_ACK command 7');
ok(handler.includes('connectionId={ConnectionId} session={Session}') &&
   handler.includes('client.ConnectionId, client.session'),
   'My Atelier capture carries connection/session correlation');
ok(handler.includes('ackSent=false'), 'capture withholds an unverified reward ACK');
ok(!handler.includes('SendAsync(') && !handler.includes('SendAsyncRaw('), 'capture adapter sends no ACK');
ok(!/MySqlConnection|MySqlCommand|ExecuteNonQuery|ExecuteScalar/.test(handler), 'capture performs no DB transaction or mutation');

const route = connection.indexOf('ItemCollectionR188607Handle.Handles(wire, packetReader.Buffer)');
const logicalSwitch = connection.indexOf('switch ((Opcodes)num)');
ok(route >= 0 && logicalSwitch >= 0 && route < logicalSwitch,
   'raw2169 command6 is intercepted before generic logical ItemCollection dispatch');
ok(connection.includes('ItemCollectionR188607Handle.HandleProtocol(this, packetReader.Buffer)'),
   'ClientConnection invokes the R188607 capture adapter');
ok(project.split(/\r?\n/).some(line => line.includes('ItemCollectionR188607Handle.cs')),
   'capture adapter is explicitly compiled by AgentServer.csproj');

ok(opcode.includes('new Entry("eServer_ItemCollection_PROTOCOL", 2169, 2177)'),
   'raw2169 -> logical2177 ItemCollection mapping remains unchanged');
ok(opcode.includes('new Entry("eServer_TALES_MARBLE_PROTOCOL", 2161, 2169)'),
   'raw2161 -> logical2169 TalesMarble mapping remains separate');
ok(lobby.includes('inner == 4') && lobby.includes('theme <= 0 || inner == 3'),
   'existing month-reward and aggregate ItemCollection branches remain unchanged');
ok(lobby.includes('new PackedItemCollectionValueAck(bookValue, last)'),
   'existing theme-value path remains unchanged for inner2 Group21/23 requests');

console.log('R188607 My Atelier ItemCollection reward capture acceptance: PASS');
console.log('INFO: raw2169/inner6 is consumed without ACK until the reward DB transaction and body are proven.');
