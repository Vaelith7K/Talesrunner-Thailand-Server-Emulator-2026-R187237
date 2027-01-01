'use strict';

// Static source-contract and byte-layout checks for R187237 Occupation Rank.
// This does not execute C# or claim live database/client acceptance.
const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '../..');
const read = p => fs.readFileSync(path.join(root, p), 'utf8').replace(/\r\n/g, '\n');

function assert(ok, message) {
  if (!ok) {
    console.error('FAIL: ' + message);
    process.exitCode = 1;
  }
}

const protocol = read('AgentServer/AgentServer.Packet/GuildMatchR187237Handle.cs');
const guild = read('AgentServer/AgentServer.Packet/GuildMatchHandle.cs');
const connection = read('AgentServer/AgentServer.Network.Connection/ClientConnection.cs');
const rankKinds = read('AgentServer/AgentServer/eRequestRankKind.cs');
const table = read('AgentServer/AgentServer.Structuring.Opcode/R187237OpcodeTable.cs');
const opcodes = read('AgentServer/AgentServer.Structuring.Opcode/Opcodes.cs');
const latestAck = read('AgentServer/AgentServer.Packet.Send/GuildMatch_GetLatestMatchAck.cs');
const csv = read('csv/trgame_unpacked_opcode.csv');
const project = read('AgentServer/AgentServer.csproj');

const methodStart = protocol.indexOf('public static void Handle_Protocol(');
const methodEnd = protocol.indexOf('private static int GetUserNum(', methodStart);
const method = protocol.slice(methodStart, methodEnd);

assert(method.includes('bodyBytes == 12 || bodyBytes == 20'),
  'protocol handler accepts only the two Client-observed Occupation Rank body sizes');

assert(protocol.includes('(value == 4 || value == 9)') &&
       protocol.includes('mode_ignored_previous_preserved'),
  'unclassified protocol values such as the observed value 2 are not cached as a GuildMatch mode');
assert(method.includes('ulong requestValue = ReadUInt64LE(packet, 2)') &&
       method.includes('requestValue == 6'),
  'Occupation Rank selector is the actual LE64 payload value 6');
assert(method.includes('int subCommand = ReadInt32LE(packet, 10)'),
  'subcommand is read immediately after the LE64 selector');
assert(method.includes('bodyBytes == 12 && subCommand == 0'),
  'my-guild subrequest requires exactly 12 body bytes and subcommand 0');
assert(!method.includes('bodyBytes == 12 && subCommand == 0 && ReadInt32LE(packet, 14)'),
  'my-guild subrequest does not read a nonexistent trailing DWORD');
assert(method.includes('bodyBytes == 20 && subCommand == 1') &&
       method.includes('int startRank = ReadInt32LE(packet, 14)') &&
       method.includes('int count = ReadInt32LE(packet, 18)'),
  'range subrequest reads start rank and count at Client-confirmed offsets');

assert(method.includes('ReadInt32LE(packet, 10) == 2') &&
       method.includes('int searchNameBytes = packet[14] | (packet[15] << 8)') &&
       method.includes('bodyBytes == 18 + searchNameBytes') &&
       method.includes('int searchCount = ReadInt32LE(packet, 16 + searchNameBytes)') &&
       method.includes('dispatch=withheld_no_guildmatch_search_db'),
  'occupation search subcommand 2 is parsed by its length-prefixed string shape and fails closed without a DB contract');
assert(method.includes('count <= 10') && method.includes('startRank >= 1'),
  'range request is bounded to positive start and at most ten rows');
assert(method.includes('Handle_OccupationRankMyGuild(client, last)') &&
       method.includes('Handle_OccupationRankRange(client, startRank, count, last)'),
  'both Occupation Rank subrequests reach their dedicated handlers');

assert(rankKinds.includes('eRequestRankKind_GUILDMATCH_OCCUPATION'),
  'server enum identifies rankKind 10 as GuildMatch Occupation');
assert(guild.includes('const byte rankKind = 10;') &&
       guild.includes('guildMatchGetRankMyGuild(account.GuildNum, rankKind') &&
       guild.includes('guildMatchGetRankRange(startRank, endRank, rankKind'),
  'both occupation responses reuse the existing GuildMatch rank database helpers');
assert(guild.includes('new GuildMatch_GetRankMyGuild(rankKind, rank, last)') &&
       guild.includes('new GuildMatch_GetRankRange(rankKind, rankList, last)'),
  'responses use the existing GuildMatch rank serializers');

assert(guild.includes('private static bool guildMatchGetLatestMatch') &&
       guild.includes('private static bool guildMatchGetRankRange') &&
       guild.includes('private static bool guildMatchGetRankMyGuild') &&
       (guild.match(/return false;/g) || []).length >= 3,
  'database exceptions are distinguished from valid empty results and do not emit success-shaped ACKs');

assert(connection.includes('GuildMatchR187237Handle.Handle_Protocol(this, packetReader.Buffer, b)'),
  'the outer packet sequence byte is passed to the protocol handler');

assert(guild.includes('reader.Remaining != 10') &&
       guild.includes('reader.Remaining != 2') &&
       guild.includes('reader.Remaining != 3'),
  'direct rank and latest-match readers include the trailing sequence byte in PacketReader.Remaining');
const rawDispatch = connection.indexOf('if (wire == 1306 && CurrentAccount.isLogin)');
const logicalSwitch = connection.indexOf('switch ((Opcodes)num)');
assert(rawDispatch >= 0 && logicalSwitch > rawDispatch,
  'raw 1306 is intercepted before the legacy opcode switch');

assert(opcodes.includes('eServer_GUILDMATCH_RANK_MY_GUILD_REQ = 1537') &&
       opcodes.includes('eServer_GUILDMATCH_RANK_BY_NUM_REQ = 1856'),
  'direct rank request logical enums remain available');

assert(connection.includes('case Opcodes.eServer_GUILDMATCH_RANK_MY_GUILD_REQ:') &&
       connection.includes('GuildMatchHandle.Handle_GuildMatch_GetRankMyGuild(this, packetReader, b);') &&
       connection.includes('case Opcodes.eServer_GUILDMATCH_RANK_BY_NUM_REQ:') &&
       connection.includes('GuildMatchHandle.Handle_GuildMatch_GetRankRange(this, packetReader, b);'),
  'both direct Client rank request opcodes reach their matching handlers');
assert(csv.split(/\r?\n/).includes('1797,eServer_GUILDMATCH_GET_LATEST_MATCH_ACK,b2 b4') &&
       csv.split(/\r?\n/).includes('632,eServer_GUILDMATCH_RANK_MY_GUILD_ACK,b1'),
  'Client CSV confirms latest-match and my-guild-rank ACK wire descriptors');
assert(table.includes('new KeyValuePair<ushort, ushort>(632, 1668)') &&
       table.includes('new KeyValuePair<ushort, ushort>(1597, 1002)'),
  'the two Client-confirmed rank ACK TX pairs remain approved');

assert(connection.includes('GuildMatchHandle.Handle_GuildMatch_GetLatestMatch(this, packetReader, b)') &&
       latestAck.includes('ClientWireOpcode = 1797'),
  'the separate latest-match dispatch and raw ACK path remain intact');

assert(latestAck.includes('ns.Write(match.datetime)') &&
       latestAck.includes('if (matchType == 3)') &&
       latestAck.includes('ns.Write(0);') && latestAck.includes('ns.Write(-1);'),
  'conditional latest-match fields preserve the Client parser defaults where DB fields are unavailable');

assert(project.includes('AgentServer.Packet.Send\\GuildMatch_GetLatestMatchAck.cs'),
  'the new raw latest-match ACK serializer is included in the legacy AgentServer project');

if (process.exitCode) process.exit(process.exitCode);
console.log('PASS: R187237 Occupation Rank protocol source-contract checks');
