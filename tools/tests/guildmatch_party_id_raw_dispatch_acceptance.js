'use strict';

// Static acceptance checks for the R187237 raw GET_PARTY_ID request/ACK route.
const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '../..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8').replace(/\r\n/g, '\n');
const connection = read('AgentServer/AgentServer.Network.Connection/ClientConnection.cs');
const handler = read('AgentServer/AgentServer.Packet/GuildMatchR187237Handle.cs');
const ack = read('AgentServer/AgentServer.Packet.Send/GuildMatchGetPartyIdAck.cs');
const project = read('AgentServer/AgentServer.csproj');
const rooms = read('AgentServer/AgentServer.Structuring/Rooms.cs');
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
  'GET_PARTY_ID request enforces the CSV empty-body contract');
assert(handler.includes('Rooms.GetRoom(account.CurrentRoomId)') &&
  handler.includes('room.RoomKindID != 79') &&
  handler.includes('room.GuildMatchRoomID <= 0'),
  'party ID is resolved only from the caller current RoomKind 79 room');
assert(handler.includes('new GuildMatchGetPartyIdAck(room.GuildMatchRoomID, 1, last)') &&
  handler.includes('client.SendAsyncRaw('),
  'ACK uses the current room ID and bypasses legacy TX translation');
assert(ack.includes('ns.WriteOP((short)1991);') &&
  ack.includes('ns.Write(guildMatchRoomId);') &&
  ack.includes('ns.Write(result);') &&
  ack.includes('ns.Write(last);'),
  'raw 1991 ACK serializes two int32 fields plus the sequence byte');
assert(csv.split(/\r?\n/).some(line => line === '80,eServer_GUILDMATCH_GET_PARTY_ID_REQ,'),
  'R187237 manifest confirms raw 80 request with empty body');
assert(csv.split(/\r?\n/).some(line => line === '1991,eServer_GUILDMATCH_GET_PARTY_ID_ACK,b8'),
  'R187237 manifest confirms raw 1991 ACK body descriptor b8');
assert(project.includes('AgentServer.Packet.Send\\GuildMatchGetPartyIdAck.cs'),
  'new raw ACK serializer is included in the legacy .NET Framework project');
assert(!handler.includes('Rooms.GuildMatchRoomID'),
  'GET_PARTY_ID handler does not use the global room-ID counter');

if (process.exitCode) process.exit(process.exitCode);
console.log('PASS: R187237 GuildMatch raw GET_PARTY_ID request/ACK checks');
