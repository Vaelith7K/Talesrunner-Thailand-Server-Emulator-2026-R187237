'use strict';

// Static acceptance checks for the R187237 Guild Match guild-info handshake
// and the current automatic RoomKind 79 waiting-room creation path.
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

// The current branch creates a waiting room after a valid 1642 ACK submission.
// Keep the regression test aligned with that implementation and its duplicate guard.
assert(handler.includes('TryCreateWaitingRoom(client, account, matchType, last);') &&
  handler.includes('private static void TryCreateWaitingRoom('),
  'valid GET_GUILD_INFO handling invokes the automatic waiting-room creation path');
assert(handler.includes('RoomKindID = 79') &&
  handler.includes('Name = account.GuildInfo.guildName') &&
  handler.includes('Password = string.Empty;'),
  'automatic waiting-room settings use RoomKind 79, guild name, and an empty password');
assert(handler.includes('ServerStatus.ToRoomServer(new RM_SendPlayerInfo(account, settings, 0, last), 0)'),
  'automatic waiting-room creation reuses the existing RM_SendPlayerInfo pipeline');
assert(account.includes('GuildMatchWaitingRoomLock') &&
  account.includes('GuildMatchWaitingRoomCreatePending') &&
  handler.includes('account.GuildMatchWaitingRoomCreatePending = true;'),
  'per-account pending guard prevents duplicate automatic waiting-room creation');
assert(handler.includes('account.InGame || account.CurrentRoomId != 0') &&
  handler.includes('reason=already_pending_or_in_room'),
  'automatic creation is skipped for an account already in a room or with a pending request');

if (process.exitCode) process.exit(process.exitCode);
console.log('PASS: R187237 Guild Match guild-info handshake and automatic waiting-room checks');
