'use strict';

// Source-contract regression for the two R187237 GuildMatch ActionNotify namespaces.
// Client parser evidence and the conditional trailing Int32 are documented in Task56.
const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '../..');
const read = p => fs.readFileSync(path.join(root, p), 'utf8').replace(/\r\n/g, '\n');

const outer = read('RoomServer/RoomServer.Packet.Send/GetRivalGuildInfo.cs');
const inner = read('RoomServer/RoomServer.Packet.Send/InvitingForGuildMatch.cs');
const handle = read('RoomServer/RoomServer.Packet/GuildMatchHandle.cs');
const report = read('reports/Task56/Task56_R187237_GuildMatch_ActionNotify_Conditional_Body.md');
const outerMap = read('AgentServer/AgentServer.Structuring.Opcode/R187237OpcodeTable.cs');
const approvedTx = outerMap.slice(outerMap.indexOf('ApprovedTxEntries'));

function check(ok, message) {
  if (!ok) {
    console.error('FAIL: ' + message);
    process.exitCode = 1;
  }
}
function ordered(source, tokens) {
  let cursor = -1;
  for (const token of tokens) {
    const next = source.indexOf(token, cursor + 1);
    if (next < 0) return false;
    cursor = next;
  }
  return true;
}

const partyFields = [
  'ns.Write(2);',
  'ns.WriteAnsiFixed_intSize(room.PlayerList().Find((Account f) => f.RoomPos == room.RoomMasterIndex).NickName);',
  'ns.Write(room.GuildMatchRoomID);',
  'ns.Write(1);',
  'ns.WriteAnsiFixed_intSize(room.Name);',
  'ns.Write(room.GuildInfo.guildNum);',
  'ns.WriteAnsiFixed_intSize(room.GuildInfo.guildName);',
  'ns.Write(0);',
  'ns.Write(room.ID);',
  'ns.Write(1);',
  'ns.Write(0);'
];

check(outer.includes('ns.WriteOP(Opcodes.eServer_GUILDMATCH_ACTION_NOTIFY);') &&
  ordered(outer, ['ns.Write(status);', ...partyFields,
    'ns.Write((short)(-1));', 'ns.Write((short)0);',
    'ns.Write((short)room.GuildInfo.level);', 'ns.Write(0);',
    'ns.Write(-1);', 'ns.Write(master);', 'ns.Write(81);']),
  'outer status==1 ActionNotify retains full party body, master byte, and trailing RoomKind Int32');

check(inner.includes('WriteRoomOpcode((ushort)RoomOpcodes.eRoom_GUILDMATCH_MATCH_ACTION_NOTIFY);') &&
  ordered(inner, ['ns.Write(status);', ...partyFields,
    'ns.Write((short)0);', 'ns.Write((short)1);',
    'ns.Write((short)room.GuildInfo.level);', 'ns.Write(0);',
    'ns.Write(-1);', 'ns.Write(master);']) &&
  !inner.includes('ns.Write(81);'),
  'inner non-1 ActionNotify retains full body and master byte without status==1 trailing Int32');

check(handle.includes('if (num == 1)') &&
  handle.includes('new GetRivalGuildInfo(roomForGuild, num, master: true, last)') &&
  handle.includes('new GetRivalGuildInfo(room, num, master: false, last)') &&
  handle.includes('new InvitingForGuildMatch(roomForGuild, num, master: true, last)') &&
  handle.includes('new InvitingForGuildMatch(room, num, master: false, last)'),
  'call sites keep status==1 acceptance and non-1 notification serializers on separate branches');

check(report.includes('0x140723DB0') &&
  report.includes('Raw wire | Namespace name') &&
  report.includes('1208') && report.includes('848') &&
  report.includes('only when status equals 1'),
  'Task56 records the shared client parser and conditional trailing Int32 contract');

check(outerMap.includes('new Entry("eServer_GUILDMATCH_ACTION_NOTIFY", 1208, 1511)') &&
  outerMap.includes('new Entry("eServer_GUILDMATCH_MY_PARTYINFO_ACK", 1233, 952)'),
  'outer ActionNotify and MyPartyInfo raw wires remain in the R187237 manifest');
check(!approvedTx.includes('new KeyValuePair<ushort, ushort>(1511, 1208)') &&
  !approvedTx.includes('new KeyValuePair<ushort, ushort>(952, 1233)'),
  'both outer GuildMatch notifications remain outside narrow TX approvals');

if (process.exitCode) process.exit(process.exitCode);
console.log('PASS: GuildMatch ActionNotify conditional-body checks');
