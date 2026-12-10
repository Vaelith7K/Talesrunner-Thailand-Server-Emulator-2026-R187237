'use strict';

// Source-contract regression for the R187237 conditional GuildMatch party-info body.
// Client disassembly evidence is documented in reports/Task55.
const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '../..');
const read = p => fs.readFileSync(path.join(root, p), 'utf8').replace(/\r\n/g, '\n');
const inner = read('RoomServer/RoomServer.Packet.Send/GameRoom_GuildMatchRoomInfo.cs');
const outer = read('RoomServer/RoomServer.Packet.Send/GameRoom_UpdateGuildMatchRoomI.cs');
const roomCreate = read('RoomServer/RoomServer.Packet/GameRoomHandle.cs');
const guildMatch = read('RoomServer/RoomServer.Packet/GuildMatchHandle.cs');
const roomMap = read('RoomServer/RoomServer.Structuring.Opcode/R187237RoomOpcodeTranslator.cs');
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

check(inner.includes('WriteRoomOpcode((ushort)RoomOpcodes.eRoom_GUILDMATCH_MY_PARTYINFO_ACK);') &&
  inner.includes('ns.Write((byte)1);') &&
  inner.includes('R187237GuildMatchPartyInfoBodySerializer.WriteBody(ns, room);'),
  'inner response retains the room opcode namespace, success flag, and shared conditional body');
check(outer.includes('ns.WriteOP(Opcodes.eServer_GUILDMATCH_MY_PARTYINFO_ACK);') &&
  outer.includes('ns.Write((byte)1);') &&
  outer.includes('R187237GuildMatchPartyInfoBodySerializer.WriteBody(ns, room);'),
  'outer response retains its separate eServer opcode and uses the same body serializer');

const bodyStart = outer.indexOf('internal static class R187237GuildMatchPartyInfoBodySerializer');
const body = outer.slice(bodyStart);
check(bodyStart >= 0 && ordered(body, [
  'writer.Write(2);',
  'writer.WriteAnsiFixed_intSize(master.NickName);',
  'writer.Write(room.GuildMatchRoomID);',
  'writer.Write(1);',
  'writer.WriteAnsiFixed_intSize(room.Name);',
  'writer.Write(room.GuildInfo.guildNum);',
  'writer.WriteAnsiFixed_intSize(room.GuildInfo.guildName);',
  'writer.Write(0);',
  'writer.Write(room.ID);',
  'writer.Write(1);',
  'writer.Write(0);',
  'writer.Write((short)(-1));',
  'writer.Write((short)0);',
  'writer.Write((short)room.GuildInfo.level);',
  'writer.Write(0);',
  'writer.Write(-1);'
]), 'shared body field order matches the client conditional reader and the former outer serializer');

check(roomMap.includes('{ 669, 323 }, // eRoom_GUILDMATCH_MY_PARTYINFO_ACK'),
  'inner raw 669 still resolves to logical room opcode 323');
check(outerMap.includes('new Entry("eServer_GUILDMATCH_MY_PARTYINFO_ACK", 1233, 952)'),
  'outer raw 1233 remains present in the name-matched manifest');
check(!approvedTx.includes('new KeyValuePair<ushort, ushort>(952, 1233)'),
  'outer 952 -> 1233 remains outside the narrow owner-approved TX set');

check(roomCreate.includes('new GameRoom_GuildMatchRoomInfo(normalRoom, last)'),
  'initial room-entry party-info response serializes the newly created room');
check(guildMatch.includes('new GameRoom_GuildMatchRoomInfo(room, last)'),
  'accepted match party-info response serializes the caller room');

if (process.exitCode) process.exit(process.exitCode);
console.log('PASS: GuildMatch conditional party-info dual-opcode checks');
