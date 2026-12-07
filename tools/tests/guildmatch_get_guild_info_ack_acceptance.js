'use strict';

// Static acceptance checks for the R187237 Guild Match guild-info handshake.
const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '../..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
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
assert(handler.includes('account.GuildMatchType = value == 4 || value == 9 ? (int)value : 0;'),
  'observed protocol values 4 and 9 are retained without dispatching to legacy handlers');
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
assert(csv.split(/\\r?\\n/).some(line => line === '646,eServer_GUILDMATCH_GET_GUILD_INFO_ACK,b4 b4'),
  'client opcode manifest confirms ACK body descriptor b4 b4');
assert(csv.split(/\\r?\\n/).some(line => line === '1518,eServer_GUILDMATCH_GET_GUILD_INFO_FAILED_ACK,b2 b2'),
  'client opcode manifest confirms a distinct failure ACK descriptor b2 b2');
assert(roomCreate.includes('name = currentAccount.GuildInfo.guildName;') &&
  roomCreate.includes('password = string.Empty;'),
  'Client-originated Guild Match waiting rooms use the guild name and no password');
assert(!handler.includes('TryCreateWaitingRoom(') &&
  !handler.includes('new RM_SendPlayerInfo('),
  'GET_GUILD_INFO ACK does not fabricate or automatically create a waiting room');
assert(!handler.includes('RoomKindID = 79') &&
  !handler.includes('MapNum = 1'),
  'waiting-room settings are not hardcoded in the guild-info handshake');

if (process.exitCode) process.exit(process.exitCode);
console.log('PASS: R187237 Guild Match guild-info handshake and client-originated room creation checks');
