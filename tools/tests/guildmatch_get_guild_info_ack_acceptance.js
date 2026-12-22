'use strict';

// Static acceptance checks for the R187237 Guild Match guild-info handshake
// and the Client-originated RoomKind 79 MAKE_ROOM_REQ creation path.
const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '../..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8').replace(/\r\n/g, '\n');
const account = read('AgentServer/AgentServer.Structuring/Account.cs');
const connection = read('AgentServer/AgentServer.Network.Connection/ClientConnection.cs');
const handler = read('AgentServer/AgentServer.Packet/GuildMatchR187237Handle.cs');
const ack = read('AgentServer/AgentServer.Packet.Send/GuildMatchGetGuildInfoAck.cs');
const csv = read('csv/trgame_unpacked_opcode.csv');
const roomCreate = read('AgentServer/AgentServer.Packet/GameRoomHandle.cs');

function assert(condition, message) {
  if (!condition) {
    console.error('FAIL: ' + message);
    process.exitCode = 1;
  }
}

assert(account.includes('public int GuildMatchType { get; set; }'),
  'per-account Guild Match protocol value state exists');
assert(handler.includes('if ((value == 4 || value == 9) && value <= int.MaxValue)') &&
  handler.includes('account.GuildMatchType = (int)value;'),
  'only observed protocol values 4 and 9 are cached without legacy dispatch');
assert(connection.includes('Handle_GetGuildInfoRequest(this, packetReader.Buffer, b);'),
  'GET_GUILD_INFO request passes the packet sequence byte to its handler');
assert(handler.includes('GuildHandle.GetGuildInfo(account.NickName, out guildInfo)') &&
  handler.includes('account.GuildInfo = guildInfo;'),
  'guild data and guild name are loaded into the account before ACK');
assert(handler.includes('client.SendAsyncRaw(new GuildMatchGetGuildInfoAck(matchType, 0, last))') &&
  handler.includes('bool submitted ='),
  'success ACK sends the cached protocol value and zero failure reason and captures queue outcome');
assert(connection.includes('EncryptPacket(payload, false)'),
  'raw ACK bypasses the legacy TX opcode translation');
assert(connection.includes('if (!applyOuterOpcodeTranslation && packet != null && packet.Length >= 2)') &&
  connection.includes('GuildMatchProtocolTrace.Tx(rawWireOp, rawWireOp, packet, ConnectionId);'),
  'raw-wire TX packets are traced even when outer translation is bypassed');
assert(connection.includes('public bool SendAsyncRaw(NetPacket packet)') &&
  connection.includes('return true;') && connection.includes('return false;'),
  'raw send reports whether a write command was submitted to the connection actor');
assert(handler.includes('1642_ACK_WRITE_SUBMITTED') &&
  handler.includes('1642_ACK_WRITE_NOT_SUBMITTED') &&
  handler.includes('1642_ACK_REJECTED'),
  'Guild Match ACK diagnostics distinguish validation rejection and write queue outcome');
assert(ack.includes('ns.WriteOP((short)646);') &&
  ack.includes('ns.Write(matchType);') &&
  ack.includes('ns.Write(failedReason);') &&
  ack.includes('ns.Write(last);'),
  'ACK serializes raw opcode 646, two 4-byte fields, and sequence byte');
assert(csv.split(/\r?\n/).some(line => line === '646,eServer_GUILDMATCH_GET_GUILD_INFO_ACK,b4 b4'),
  'client opcode manifest confirms ACK body descriptor b4 b4');
assert(csv.split(/\r?\n/).some(line => line === '1518,eServer_GUILDMATCH_GET_GUILD_INFO_FAILED_ACK,b2 b2'),
  'client opcode manifest confirms a distinct failure ACK descriptor b2 b2');
assert(roomCreate.includes('name = currentAccount.GuildInfo.guildName;') &&
  roomCreate.includes('password = string.Empty;'),
  'Client-originated Guild Match waiting rooms use the guild name and no password');

// GET_GUILD_INFO is an information handshake. The Client's ACK1991 success
// continuation sends MAKE_ROOM_REQ (raw 448); the server must not pre-create a room on 1642.
assert(!handler.includes('TryCreateWaitingRoom') &&
  !handler.includes('ServerStatus.ToRoomServer(new RM_SendPlayerInfo'),
  'GET_GUILD_INFO no longer creates a room as a side effect of raw1642');
assert(handler.includes('1642_INFO_ACK_ONLY') &&
  handler.includes('roomCreation=deferred_to_client_make_room_req_after_ack1991'),
  'GET_GUILD_INFO ACK records that room creation is deferred to the Client MAKE_ROOM_REQ continuation');
assert(connection.includes('case Opcodes.eServer_MAKE_ROOM_REQ:') &&
  connection.includes('GameRoomHandle.Handle_CreateGameRoom(this, packetReader, b);'),
  'Client MAKE_ROOM_REQ is routed to the existing room creation handler');
assert(roomCreate.includes('if (num3 == 79)') &&
  roomCreate.includes('currentAccount.GuildMatchWaitingRoomCreatePending = true;') &&
  roomCreate.includes('new RM_SendPlayerInfo(currentAccount, roomsetting, 0, last)'),
  'RoomKind79 pending state and RoomServer forwarding occur on the actual MAKE_ROOM_REQ path');
assert(roomCreate.includes('GuildMatch MAKE_ROOM duplicate ignored while create is pending') &&
  roomCreate.includes('reason=create_already_pending'),
  'duplicate RoomKind79 MAKE_ROOM requests are suppressed while the first create is in flight');
assert(connection.includes('Opcodes.eServer_MAKE_ROOM_FAILED_ACK') &&
  connection.includes('448_GUILDMATCH_CREATE_FAILED_ACK') &&
  connection.includes('packet[0] | (packet[1] << 8)') &&
  connection.includes('CurrentAccount.GuildMatchWaitingRoomCreatePending = false;') &&
  connection.includes('UserEnterRoomOK') && connection.includes('UserLeaveRoomOK'),
  'pending room-create state is cleared on RoomServer failure, room entry, and room leave');

assert(roomCreate.includes('Current Client MAKE_ROOM_REQ writer 0x141866f10') &&
  roomCreate.includes('body helper 0x141867ad0'),
  'Server MakeRoom parser notes reference the verified Client raw448 serializer and body helper');
if (process.exitCode) process.exit(process.exitCode);
console.log('PASS: R187237 Guild Match guild-info handshake and Client-originated waiting-room checks');
