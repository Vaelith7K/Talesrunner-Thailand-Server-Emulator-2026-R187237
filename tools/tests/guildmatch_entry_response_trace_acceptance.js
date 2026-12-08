'use strict';

// Verify observability for each GuildMatch zone click and the first room-create request.
// This test intentionally does not infer retries: each 217 row is an independent click request.
const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '../..');
// Normalize checkout line endings so source assertions behave identically on CRLF and LF worktrees.
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8').replace(/\r\n/g, '\n');
const connection = read('AgentServer/AgentServer.Network.Connection/ClientConnection.cs');
const lobby = read('AgentServer/AgentServer.Packet/LobbyHandle.cs');
const ping = read('AgentServer/AgentServer.Packet.Send/PingTime.cs');
const trace = read('AgentServer/AgentServer.Network/GuildMatchProtocolTrace.cs');
const room = read('AgentServer/AgentServer.Packet/GameRoomHandle.cs');
const normalRoom = read('RoomServer/RoomServer.Structuring/NormalRoom.cs');
const createRoom = read('RoomServer/RoomServer.Packet/GameRoomHandle.cs');
const csv = read('csv/trgame_unpacked_opcode.csv');
const wireTable = read('AgentServer/AgentServer.Structuring.Opcode/R187237OpcodeTable.cs');

function assert(condition, message) {
  if (!condition) {
    console.error('FAIL: ' + message);
    process.exitCode = 1;
  }
}

assert(connection.includes('(wire == 920 || wire == 1459 || wire == 1469)') &&
  read('AgentServer/AgentServer.Packet/GuildMatchR187237Handle.cs').includes('case 920: eventName = "920_MY_PARTYINFO_REQ_REACHED"; break;'),
  'raw GuildMatch MY_PARTYINFO request 920 is intercepted before legacy logical opcode 920 (Item Trading) dispatch');
assert(connection.includes('case Opcodes.eServer_GET_SERVER_TIME_REQ:\n\t\t\t\t\tGuildMatchProtocolTrace.Event(ConnectionId, "217_SERVER_TIME_HANDLER_REACHED"') &&
  connection.includes('LobbyHandle.HandlePingTime(this, 1, b);'),
  'each logical 716 server-time request reaches the existing PingTime handler');
assert(lobby.includes('Client.SendAsync(new PingTime(User.bLogin, time, last));'),
  'normal server-time handling emits one PingTime response for the request');
assert(ping.includes('ns.WriteOP(Opcodes.eServer_GET_SERVER_TIME_ACK);') &&
  ping.includes('ns.Write(time);'),
  'server-time response body is the 64-bit timestamp required by the client');
assert(csv.split(/\r?\n/).includes('217,eServer_GET_SERVER_TIME_REQ,') &&
  csv.split(/\r?\n/).includes('190,eServer_GET_SERVER_TIME_ACK,b8') &&
  wireTable.includes('new Entry("eServer_GET_SERVER_TIME_REQ", 217, 716)') &&
  wireTable.includes('new Entry("eServer_GET_SERVER_TIME_ACK", 190, 1287)'),
  'raw request 217 and raw ACK 190 are paired by the R187237 opcode manifest');
assert(wireTable.includes('new Entry("eServer_MAKE_ROOM_REQ", 448, 775)'),
  'raw MAKE_ROOM 448 reaches the existing logical room-creation handler');
assert(trace.includes('rawOpcode == 646 || rawOpcode == 1518 || rawOpcode == 190') &&
  trace.includes('rawOpcode != 190'),
  'S->C trace records ACK 190 as an 8-byte body without inventing a sequence byte');
assert(trace.includes('rawOpcode == 669 || rawOpcode == 785 || rawOpcode == 823 || rawOpcode == 395') &&
  trace.includes('connectionId, false, false') &&
  trace.includes('rawOpcode == 1567') &&
  trace.includes('rawOpcode == 1409 || rawOpcode == 605 || rawOpcode == 1272'),
  'S->C trace records room-inner frames without subtracting a nonexistent outer sequence byte and keeps bodies redacted');
assert(trace.includes('frame.Length < (hasSequenceByte ? 3 : 2)'),
  'trace accepts the opcode-only 1567 room-entry begin ACK');
assert(trace.includes('rawOpcode == 217 || rawOpcode == 448') &&
  trace.includes('rawOpcode != 295 && rawOpcode != 448'),
  'trace records each time request and room-create metadata while redacting room-create bytes');
assert(trace.includes('rawOpcode == 80 || rawOpcode == 1642') &&
  trace.includes('rawOpcode == 1991 || rawOpcode == 1694'),
  'trace captures the GuildMatch party-ID request and success/failure ACK wire opcodes');
assert(trace.includes('hasSequenceByte ? 3 : 2'),
  'trace computes the server-time ACK body boundary without a trailing sequence byte');
assert(trace.includes('guildmatch_r187237_burst.tsv') &&
  trace.includes('WriteBurst("C->S", rawOpcode, logicalOpcode, decryptedFrame, connectionId, rawOpcode == 1642)') &&
  trace.includes('WriteBurst("S->C", rawOpcode, logicalOpcode, plaintextFrame, connectionId, false)') &&
  trace.includes('state.Item2 >= 64') && trace.includes('TotalSeconds > 8') &&
  trace.includes('frame.Length.ToString(CultureInfo.InvariantCulture)'),
  'metadata-only burst trace captures all client/server opcodes for 8 seconds after guild-info request, bounded to 64 frames');
const entryStateIndex = normalRoom.indexOf('User.AgentConnect.Tell(new UserEnterRoomOK');
const partyInfoInConstructor = normalRoom.indexOf('User.SendAsync(new GameRoom_GuildMatchRoomInfo(User, last));');
const standardEntryEndIndex = createRoom.indexOf('User.SendAsync(new GameRoom_ChangeMap_FF0906(normalRoom.MapNum, last));');
const partyInfoAfterEntryIndex = createRoom.indexOf('User.SendAsync(new GameRoom_GuildMatchRoomInfo(User, last));');
assert(entryStateIndex >= 0 && partyInfoInConstructor < 0,
  'NormalRoom constructor updates AgentServer room state but does not send client Guild Match data early');
assert(standardEntryEndIndex >= 0 && partyInfoAfterEntryIndex > standardEntryEndIndex,
  'RoomKind79 party-info ACK is sent only after the complete standard room-entry response chain');
assert(createRoom.includes('normalRoom.RoomKindID == 79') &&
  createRoom.includes('normalRoom.GuildInfo != null') &&
  createRoom.includes('GameRoom_GuildMatchRoomInfo(User, last)'),
  'deferred party-info send remains guarded and specific to Guild Match RoomKind79');
assert(room.includes('448_GUILDMATCH_MAKE_ROOM_REACHED') &&
  room.includes('448_GUILDMATCH_CREATE_REJECTED') &&
  room.includes('448_GUILDMATCH_ROOMSERVER_FORWARD_CALL_RETURNED'),
  'GuildMatch MAKE_ROOM handler records entry, rejection, and RoomServer-forwarding milestones');

if (process.exitCode) process.exit(process.exitCode);
console.log('PASS: R187237 GuildMatch time/room response trace checks');
