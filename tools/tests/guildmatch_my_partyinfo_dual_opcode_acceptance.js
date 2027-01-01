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
const roomOpcodes = read('RoomServer/RoomServer.Structuring.Opcode/RoomOpcodes.cs');
const roomAgent = read('RoomServer/RoomServer/AgentServer.cs');
const roomModel = read('RoomServer/RoomServer.Structuring.Guild/GuildMatchPartyInfoSnapshot.cs');
const normalRoom = read('RoomServer/RoomServer.Structuring/NormalRoom.cs');
const roomServerHandle = read('RoomServer/RoomServer.Packet/RoomServerHandle.cs');
const otherAck = read('RoomServer/RoomServer.Packet.Send/GameRoom_GuildMatchOtherPartyInfoAck.cs');
const outerRequest = read('AgentServer/AgentServer.Packet/GuildMatchR187237Handle.cs');
const clientConnection = read('AgentServer/AgentServer.Network.Connection/ClientConnection.cs');
const bridgePacket = read('AgentServer/AgentServer.Packet.RoomServer/AG_To_RM_GuildMatchMyPartyInfoRequest.cs');
const roomAgentBridge = read('RoomServer/RoomServer/AgentServer.cs');
const agentProject = read('AgentServer/AgentServer.csproj');
const roomProject = read('RoomServer/RoomServer.csproj');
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
  inner.includes('ns.Write(success);') &&
  inner.includes('R187237GuildMatchPartyInfoBodySerializer.WriteBody(ns, partyInfo);'),
  'inner MY_PARTYINFO_ACK retains the room opcode namespace, success flag, and snapshot-backed body');
check(outer.includes('ns.WriteOP(Opcodes.eServer_GUILDMATCH_MY_PARTYINFO_ACK);') &&
  outer.includes('ns.Write(success);') &&
  outer.includes('R187237GuildMatchPartyInfoBodySerializer.WriteBody(ns, partyInfo);'),
  'outer response retains its separate eServer opcode and uses the same body serializer');

const bodyStart = outer.indexOf('internal static class R187237GuildMatchPartyInfoBodySerializer');
const body = outer.slice(bodyStart);
check(bodyStart >= 0 && ordered(body, [
  'writer.Write(2);',
  'writer.WriteAnsiFixed_intSize(partyInfo.MasterNickName);',
  'writer.Write(partyInfo.GuildMatchRoomID);',
  'writer.Write(1);',
  'writer.WriteAnsiFixed_intSize(partyInfo.RoomName);',
  'writer.Write(partyInfo.GuildNum);',
  'writer.WriteAnsiFixed_intSize(partyInfo.GuildName);',
  'writer.Write(0);',
  'writer.Write(partyInfo.RoomID);',
  'writer.Write(1);',
  'writer.Write(0);',
  'writer.Write((short)(-1));',
  'writer.Write((short)0);',
  'writer.Write((short)partyInfo.GuildLevel);',
  'writer.Write(0);',
  'writer.Write(-1);'
]), 'shared body field order matches the client conditional reader and the former outer serializer');

check(roomMap.includes('{ 669, 323 }, // eRoom_GUILDMATCH_MY_PARTYINFO_ACK'),
  'inner raw 669 still resolves to logical room opcode 323');
check(roomMap.includes('MatchedEntryCount = 259;') &&
  roomMap.includes('{ 74, 74 }, // eRoom_GUILDMATCH_OTHER_PARTYINFO_ACK'),
  'other-party ACK wire 74 is mapped in the room RX/TX manifest');
check(roomOpcodes.includes('eRoom_GUILDMATCH_OTHER_PARTYINFO_ACK = 74'),
  'logical room opcode 74 is named for OTHER_PARTYINFO_ACK');
check(otherAck.includes('WriteRoomOpcode((ushort)RoomOpcodes.eRoom_GUILDMATCH_OTHER_PARTYINFO_ACK);') &&
  otherAck.includes('ns.Write(success);') &&
  otherAck.includes('R187237GuildMatchPartyInfoBodySerializer.WriteBody(ns, partyInfo);'),
  'OTHER_PARTYINFO_ACK writes its own opcode namespace, success flag, and shared body');
check(roomAgent.includes('GuildMatchHandle.Handle_MyPartyInfoRequest(value, packetReader, last);') &&
  roomAgent.includes('GuildMatchHandle.Handle_OtherPartyInfoRequest(value, packetReader, last);') &&
  !roomAgent.includes('Handle_UnmappedPartyInfoRequest'),
  'both bodyless requests are dispatched to their matching handlers');
check(guildMatch.includes('reader.Remaining <= 1') &&
  guildMatch.includes('ResolveMyPartyInfo(user, room)') &&
  guildMatch.includes('ResolveOtherPartyInfo(user, room)'),
  'both party-info handlers enforce bodyless request framing and resolve the correct side');
check(roomModel.includes('GuildMatchRoomID') && roomModel.includes('MasterNickName') &&
  roomModel.includes('GuildName') && roomModel.includes('GuildLevel') &&
  roomModel.includes('room.PlayerList().Find'),
  'party-info snapshot captures the Client-required room, guild, and master fields');
check(clientConnection.includes('GuildMatchR187237Handle.Handle_MyPartyInfoRequest(this, packetReader.Buffer, b);') &&
  outerRequest.includes('bodyBytes != 0') &&
  outerRequest.includes('new AG_To_RM_GuildMatchMyPartyInfoRequest(account.Session, account.CurrentRoomId, last)'),
  'outer wire 920 is validated as bodyless and forwarded with the authenticated session/room');
check(bridgePacket.includes('ns.WriteOP(RMProtocol.AG_TO_RM_TO_User_OnlyMe);') &&
  bridgePacket.includes('ns.Write(-1);') && bridgePacket.includes('ns.Write(roomId);') &&
  roomAgentBridge.includes('if (key == -1)') &&
  roomAgentBridge.includes('GuildMatchHandle.Handle_AgentMyPartyInfoRequest(roomId, bridgePayload);'),
  'private AgentServer-to-RoomServer bridge carries outer party-info request to live room state');
check(agentProject.includes('AgentServer.Packet.RoomServer\\AG_To_RM_GuildMatchMyPartyInfoRequest.cs') &&
  roomProject.includes('RoomServer.Packet.Send\\GameRoom_GuildMatchOtherPartyInfoAck.cs') &&
  roomProject.includes('RoomServer.Structuring.Guild\\GuildMatchPartyInfoSnapshot.cs'),
  'new bridge packet, Other ACK serializer, and snapshot model are included in old-style project files');
check(normalRoom.includes('GuildMatchPartyInfoSnapshot RivalGuildPartyInfo;') &&
  guildMatch.includes('GuildMatchPartyInfoSnapshot callerPartyInfo = GuildMatchPartyInfoSnapshot.FromRoom(room);') &&
  guildMatch.includes('roomForGuild.RivalGuildPartyInfo = callerPartyInfo;'),
  'paired RoomKind81 retains the rival snapshot after the source room is removed');
check(normalRoom.includes('GuildMatchHandle.RefreshRivalPartyInfoSnapshot(this);') &&
  roomServerHandle.includes('GuildMatchHandle.RefreshRivalPartyInfoSnapshot(room);') &&
  guildMatch.includes('pairedRoom.RivalGuildPartyInfo = snapshot;'),
  'source room master/name changes refresh the paired room fallback snapshot');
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
