'use strict';

// Focused source-contract checks for the explicitly authorized R187237 GuildMatch pair.
// This test distinguishes the logical 1216 legacy route from the separate logical 620 ACK emitter.
const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '../..');
const read = p => fs.readFileSync(path.join(root, p), 'utf8');
const table = read('AgentServer/AgentServer.Structuring.Opcode/R187237OpcodeTable.cs');
const register = read('AgentServer/AgentServer.Structuring.Opcode/LoginPathRegister.cs');
const connection = read('AgentServer/AgentServer.Network.Connection/ClientConnection.cs');
const agentGuild = read('AgentServer/AgentServer.Packet/GuildMatchHandle.cs');
const roomGuild = read('RoomServer/RoomServer.Packet/GuildMatchHandle.cs');
const retryAck = read('RoomServer/RoomServer.Packet.Send/CannotFindGuildForMatch.cs');
const searchAck = read('RoomServer/RoomServer.Packet.Send/LookingForGuildMatch.cs');

function check(ok, message) {
  if (!ok) {
    console.error('FAIL: ' + message);
    process.exitCode = 1;
  }
}

check(table.includes('new KeyValuePair<ushort, ushort>(1459, 1216)'),
  'RX approval contains raw 1459 -> logical 1216');
check(table.includes('new KeyValuePair<ushort, ushort>(620, 1150)'),
  'TX approval contains logical 620 -> raw 1150');
check(register.includes('raw == 1459 && logical == 1216') &&
      register.includes('raw == 1150 && logical == 620'),
  'both exact pairs have owner activation permission in the direction-aware register');

const raw1459Gate = /if\s*\(\(wire\s*==\s*[^)]*1459[^)]*\)\s*&&\s*CurrentAccount\.isLogin\)/;
check(!raw1459Gate.test(connection),
  'raw 1459 is not swallowed by the unmapped-stage interceptor');
check(connection.includes('num = Profile.Rx.Resolve(wire, out rxMappingApplied)') &&
      connection.includes('case Opcodes.eServer_GUILDMATCH_SEARCHING_PARTY_START_REQ:') &&
      connection.includes('GuildMatchHandle.Handle_PickGuildForMatch(this, packetReader, b);'),
  'the RX resolver runs before logical 1216 reaches the existing PickGuildForMatch switch case');

check(agentGuild.includes('public static void Handle_PickGuildForMatch') &&
      agentGuild.includes('short mode = reader.ReadLEInt16();') &&
      agentGuild.includes('new RM_PickGuildForMatch(currentAccount, mode, last)'),
  'logical 1216 handler validates the two-byte Int16 mode contract and forwards to RoomServer');

check(roomGuild.includes('public static void Handle_PickGuildForMatch') &&
      roomGuild.includes('Interlocked.Increment(ref room.RandomSearchTime)') &&
      roomGuild.includes('new CannotFindGuildForMatch(last)') &&
      roomGuild.includes('room.RandomSearchTime >= 7'),
  'the existing logical 1216 path is the pick/retry path, not the LookingForGuildMatch ACK path');

check(retryAck.includes('eServer_GUILDMATCH_SEARCHING_PARTY_RETRY'),
  'PickGuildForMatch response uses the distinct SearchingPartyRetry logical opcode');
check(searchAck.includes('eServer_GUILDMATCH_SEARCHING_PARTY_START_ACK') &&
      searchAck.includes('ns.Write(mode)') &&
      searchAck.includes('ns.Write((byte)1)'),
  'logical 620 SearchingPartyStart ACK serializer carries Int16 mode + one-byte status');
check(table.includes('new Entry("eServer_GUILDMATCH_OBSERVER_ENTER_ROOM_RESERVATION_REQ", 97, 1733)') &&
      connection.includes('case Opcodes.eServer_GUILDMATCH_OBSERVER_ENTER_ROOM_RESERVATION_REQ:') &&
      connection.includes('GuildMatchHandle.Handle_LookingForGuildMatch(this, packetReader, b);'),
  'the separate logical 1733 LookingForGuildMatch request is the source path that emits logical 620');
check(!table.includes('new KeyValuePair<ushort, ushort>(97, 1733)'),
  'raw 97 -> logical 1733 is not added to the narrow approved RX set by this authorization');

check(connection.includes('Profile.Tx.Resolve(logicalOp, out txMappingApplied)') ||
      connection.includes('Profile.Tx.Resolve(logicalOp, out txMappingApplied)') ||
      connection.includes('Profile.Tx.Resolve(logicalOp'),
  'TX resolver is used by the normal egress serializer path');

if (process.exitCode) process.exit(process.exitCode);
console.log('PASS: GuildMatch SearchingPartyStart activation source-contract checks');
