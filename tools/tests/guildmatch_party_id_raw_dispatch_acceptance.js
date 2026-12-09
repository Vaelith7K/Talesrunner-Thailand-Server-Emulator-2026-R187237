'use strict';

// Fail-closed acceptance checks for the R187237 GuildMatch raw 80 boundary.
// The CSV b8 descriptor does not establish the semantic layout of ACK 1991.
const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '../..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8').replace(/\r\n/g, '\n');
const connection = read('AgentServer/AgentServer.Network.Connection/ClientConnection.cs');
const handler = read('AgentServer/AgentServer.Packet/GuildMatchR187237Handle.cs');
const project = read('AgentServer/AgentServer.csproj');
const csv = read('csv/trgame_unpacked_opcode.csv');

function assert(condition, message) {
  if (!condition) {
    console.error('FAIL: ' + message);
    process.exitCode = 1;
  }
}

assert(connection.includes('if (wire == 80 && CurrentAccount.isLogin)') &&
  connection.includes('Handle_GetPartyIdRequest(this, packetReader.Buffer, b);'),
  'raw 80 is intercepted before the legacy logical opcode switch');
assert(handler.includes('int bodyBytes = GetBodyLength(packet);') &&
  handler.includes('if (bodyBytes != 0)'),
  'GET_PARTY_ID request enforces the empty-body contract');
assert(handler.includes('NormalRoom room = roomId != 0 ? Rooms.GetRoom(roomId) : null;') &&
  handler.includes('only 0 means no room'),
  'GuildMatch room lookup accepts negative signed room IDs and treats only zero as no room');
assert(handler.includes('Rooms.GetRoom(roomId)') &&
  handler.includes('room.RoomKindID != 79') &&
  handler.includes('room.GuildMatchRoomID <= 0'),
  'request diagnostics validate the current RoomKind 79 room');
assert(handler.includes('80_PARTY_ID_ACK_WITHHELD') &&
  handler.includes('field_semantics=unverified') &&
  handler.includes('ack_1991_body_semantics_unverified'),
  'ACK 1991 remains withheld because b8 does not prove field semantics');
assert(!handler.includes('new GuildMatchGetPartyIdAck') &&
  !handler.includes('SendAsyncRaw(new GuildMatchGetPartyIdAck'),
  'no speculative ACK 1991 is emitted');
assert(csv.split(/\r?\n/).some(line => line.startsWith('80,eServer_GUILDMATCH_GET_PARTY_ID_REQ,')),
  'R187237 manifest confirms raw 80 request name');
assert(csv.split(/\r?\n/).some(line => line.startsWith('1991,eServer_GUILDMATCH_GET_PARTY_ID_ACK,b8')),
  'R187237 manifest confirms ACK 1991 width only');
assert(!project.includes('GuildMatchGetPartyIdAck.cs'),
  'unverified ACK serializer is not compiled into AgentServer');

if (process.exitCode) process.exit(process.exitCode);
console.log('PASS: R187237 GuildMatch raw 80 fail-closed checks');
