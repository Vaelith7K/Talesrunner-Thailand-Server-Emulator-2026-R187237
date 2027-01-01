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

const lobby = read('AgentServer/AgentServer.Packet/LobbyHandle.cs');
const opcodes = read('AgentServer/AgentServer.Structuring.Opcode/Opcodes.cs');
const table = read('AgentServer/AgentServer.Structuring.Opcode/R188607OpcodeTable.cs');
const connection = read('AgentServer/AgentServer.Network.Connection/ClientConnection.cs');
const packed = read('AgentServer/AgentServer.Packet.Send/PackedEmptyAck.cs');

const start = lobby.indexOf('public static void Handle_SetGameOption');
const end = lobby.indexOf('\n\t\tpublic static', start + 1);
ok(start >= 0 && end > start, 'GameOptionSet handler can be isolated for profile-specific contract checks');
const handler = lobby.slice(start, end);

ok(lobby.includes('using AgentServer.Structuring.Opcode;'),
   'LobbyHandle imports the logical opcode enum');
ok(handler.includes('Client.Profile.ProfileId, "R188607", StringComparison.OrdinalIgnoreCase'),
   'the native ACK override is limited to the R188607 profile');
ok(handler.includes('? (ushort)Opcodes.eServer_GAME_OPTION_SET_ACK'),
   'R188607 selects the GameOptionSet ACK enum instead of the legacy collision');
ok(handler.includes(': (ushort)803;'),
   'non-R188607 profiles retain their existing legacy wire opcode 803');
ok(handler.includes('new PackedEmptyAck(ackOpcode, last, 0, writeLast: false)'),
   'the selected ACK opcode is passed to the existing empty-ACK serializer');
ok(!handler.includes('new PackedEmptyAck(803,'),
   'the R188607 GameOptionSet branch no longer hardcodes opcode 803');

ok(/eServer_GAME_OPTION_SET_ACK\s*=\s*52/.test(opcodes),
   'the AgentServer logical GameOptionSet ACK is 52');
ok(table.includes('new Entry("eServer_GAME_OPTION_SET_ACK", 738, 52)'),
   'R188607 wire manifest maps GameOptionSet ACK raw 738 to logical 52');
ok(table.includes('new Entry("eServer_WEDDING_DIVORCE_REQ", 1549, 803)'),
   'R188607 wire manifest identifies raw 1549/logical 803 as Wedding Divorce Request');
ok(packed.includes('ns.Write((ushort)packedAckWire);'),
   'PackedEmptyAck serializes the supplied logical opcode as its leading UInt16');

const sendStart = connection.indexOf('public void SendAsync(NetPacket packet)');
const sendEnd = connection.indexOf('public bool SendAsyncRaw', sendStart);
const sendBody = connection.slice(sendStart, sendEnd);
ok(sendBody.includes('Profile.Tx.Resolve(logicalOpcode, out diagnosticMapApplied)'),
   'the existing SendAsync path applies the selected profile TX opcode resolver');
ok(sendBody.includes('TrackR188607Packet("TX_SUBMITTED"'),
   'the corrected opcode will be visible in durable TX_SUBMITTED diagnostics');

console.log('PASS: ' + checks.length + ' R188607 GameOptionSet ACK contract checks.');
for (const check of checks) console.log(' - ' + check);
