'use strict';

// Static regression checks for independent GuildMatch waiting-room creation.
const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '../..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const normalRoom = read('RoomServer/RoomServer.Structuring/NormalRoom.cs');
const rooms = read('RoomServer/RoomServer.Structuring/Rooms.cs');
const create = read('AgentServer/AgentServer.Packet/GameRoomHandle.cs');
const table = read('AgentServer/AgentServer.Structuring.Opcode/R187237OpcodeTable.cs');
const connection = read('AgentServer/AgentServer.Network.Connection/ClientConnection.cs');
const guildMatchHandler = read('AgentServer/AgentServer.Packet/GuildMatchR187237Handle.cs');

function assert(condition, message) {
  if (!condition) {
    console.error('FAIL: ' + message);
    process.exitCode = 1;
  }
}

const kindStart = normalRoom.indexOf('else if (RoomKindID == 79)');
const kindEnd = normalRoom.indexOf('User.AgentConnect.Tell(new UserEnterRoomOK', kindStart);
const kind79 = normalRoom.slice(kindStart, kindEnd);
const approvedStart = table.indexOf('ApprovedRxEntries');
const approvedEnd = table.indexOf('ApprovedTxEntries', approvedStart);
const approvedRx = table.slice(approvedStart, approvedEnd);

assert(approvedRx.includes('new KeyValuePair<ushort, ushort>(448, 775)'),
  'R187237 MAKE_ROOM wire 448 is approved to legacy logical MAKE_ROOM 775');
assert(connection.includes('case Opcodes.eServer_MAKE_ROOM_REQ:') &&
  connection.includes('GameRoomHandle.Handle_CreateGameRoom(this, packetReader, b);'),
  'MAKE_ROOM dispatch reaches the room-creation handler');
assert(create.includes('num3 == 79 && (currentAccount.GuildNum <= 0 || currentAccount.GuildInfo == null)'),
  'GuildMatch room creation requires guild membership and guild data');
assert(!/Attribute|RoomMaster|GuildMaster|IsGuildMaster/.test(create.slice(
  create.indexOf('public static void Handle_CreateGameRoom'),
  create.indexOf('internal static RoomSettings ReadCreateRoomRequest'))),
  'GuildMatch room creation does not require guild leader/master status');
assert(kind79.includes('Interlocked.Increment(ref Rooms.GuildMatchRoomID) - 1'),
  'each GuildMatch waiting room receives an atomically allocated unique room ID');
assert(kind79.includes('User.CurrentGuildMatchRoomId = GuildMatchRoomID'),
  'the creator is bound to the newly allocated waiting-room ID');
assert(!kind79.includes('Rooms.GetRoomForGuild(User.CurrentGuildMatchRoomId)') ||
  kind79.indexOf('User.CurrentGuildMatchRoomId = GuildMatchRoomID') <
    kind79.indexOf('Rooms.GetRoomForGuild(User.CurrentGuildMatchRoomId)'),
  'party-info lookup happens only after the creator is bound to their own new room');
assert(rooms.includes('public static int GuildMatchRoomID = 1;'),
  'GuildMatch room ID sequence retains its existing initial value');

assert(create.includes('lock (currentAccount.GuildMatchWaitingRoomLock)') &&
  create.includes('currentAccount.GuildMatchWaitingRoomCreatePending = true;') &&
  create.includes('reason=create_already_pending'),
  'RoomKind79 pending guard is set only on Client MAKE_ROOM_REQ and suppresses duplicate in-flight creation');
assert(connection.includes('Opcodes.eServer_MAKE_ROOM_FAILED_ACK') &&
  connection.includes('448_GUILDMATCH_CREATE_FAILED_ACK') &&
  connection.includes('packet[0] | (packet[1] << 8)') &&
  connection.includes('CurrentAccount.GuildMatchWaitingRoomCreatePending = false;') &&
  connection.includes('UserEnterRoomOK') && connection.includes('UserLeaveRoomOK'),
  'RoomKind79 pending state is cleared on failure, successful entry, and leave');
assert(!guildMatchHandler.includes('TryCreateWaitingRoom') &&
  guildMatchHandler.includes('1642_INFO_ACK_ONLY'),
  'GET_GUILD_INFO does not create a room before the Client sends MAKE_ROOM_REQ');
if (process.exitCode) process.exit(process.exitCode);
console.log('PASS: independent GuildMatch waiting-room creation checks');
