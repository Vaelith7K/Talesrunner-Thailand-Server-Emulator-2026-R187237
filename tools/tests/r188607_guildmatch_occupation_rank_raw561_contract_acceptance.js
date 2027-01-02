'use strict';

// Static source-contract checks for the R188607 raw561 tag-6 Occupation Rank requests.
// The QWORD4 lobby mode selector is handled separately; unknown WORD2 variants remain fail-closed.
const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '../..');
const read = p => fs.readFileSync(path.join(root, p), 'utf8');
const adapter = read('AgentServer/AgentServer.Packet/GuildMatchR188607Handle.cs');
const start = adapter.indexOf('public static bool TryHandle(');
const end = adapter.indexOf('private static int GetUserNum', start);
const parser = start >= 0 && end > start ? adapter.slice(start, end) : '';

function check(ok, message) {
  if (!ok) {
    console.error('FAIL: ' + message);
    process.exitCode = 1;
  }
}

check(parser.length > 0, 'R188607 raw561 TryHandle method exists');
check(parser.includes('bodyBytes < 8') &&
      parser.includes('ReadUInt64LE(packet, 2) != 6UL'),
  'parser validates the complete eight-byte tag-6 header after the opcode');
check(parser.includes('ReadInt32LE(packet, 10)'),
  'subcommand DWORD starts at packet offset 10, after opcode + QWORD tag');
check(parser.includes('subCommand == 0 && bodyBytes == 12') &&
      parser.includes('Handle_OccupationRankMyGuild'),
  'command 0 requires the exact 12-byte body and dispatches my-guild Occupation Rank');
check(parser.includes('subCommand == 1 && bodyBytes == 20') &&
      parser.includes('ReadInt32LE(packet, 14)') &&
      parser.includes('ReadInt32LE(packet, 18)') &&
      parser.includes('Handle_OccupationRankRange'),
  'command 1 requires the exact 20-byte body and reads start/count at offsets 14/18');
check(parser.includes('subCommand == 2 && bodyBytes >= 18') &&
      parser.includes('packet[14] | (packet[15] << 8)') &&
      parser.includes('bodyBytes == 18 + searchNameBytes') &&
      parser.includes('ReadInt32LE(packet, 16 + searchNameBytes)'),
  'command 2 bounds the length-prefixed string and reads trailing count after it');
check(parser.includes('reason=no_guildmatch_search_db') &&
      parser.includes('dispatch=withheld_no_guildmatch_search_db'),
  'search subcommand remains withheld without a proven DB/response contract');

if (process.exitCode) process.exit(process.exitCode);
console.log('PASS: R188607 GuildMatch raw561 Occupation Rank source-contract checks');
