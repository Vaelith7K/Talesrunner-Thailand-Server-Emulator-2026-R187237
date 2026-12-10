'use strict';

// Source-contract regression for the recovered R187237 outer GuildMatch request 1469.
// The client body is Int16 status + Int64 PartyID; dispatch is allowed only after
// the complete canonical PartyID resolves to one same-RoomServer GuildMatch room.
const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '../..');
const read = p => fs.readFileSync(path.join(root, p), 'utf8').replace(/\r\n/g, '\n');

const gate = read('AgentServer/AgentServer.Packet/GuildMatchR187237Handle.cs');
const legacy = read('AgentServer/AgentServer.Packet/GuildMatchHandle.cs');
const report = read('reports/Task57/Task57_R187237_GuildMatch_MatchAction_Request_1469_Body.md');
const clientConnection = read('AgentServer/AgentServer.Network.Connection/ClientConnection.cs');
const agentRoomServer = read('AgentServer/AgentServer/RoomServer.cs');
const roomForward = read('AgentServer/AgentServer.Packet.RoomServer/RM_ChooseGuildForMatch.cs');
const packedRoomHandler = read('AgentServer/AgentServer.Packet/GameRoomHandle.cs');
const trace = read('AgentServer/AgentServer.Network/GuildMatchProtocolTrace.cs');
const roomMatchHandler = read('RoomServer/RoomServer.Packet/GuildMatchHandle.cs');

function check(ok, message) {
  if (!ok) {
    console.error('FAIL: ' + message);
    process.exitCode = 1;
  }
}

check(report.includes('Int16 status') && report.includes('Int64 PartyID') &&
  report.includes('0x14068F606') && report.includes('0x14068F635') &&
  report.includes('0x14068F65F') && report.includes('CANCEL : PartyID[%ld]'),
  'Task57 records the sender, exact 2+8-byte body writes, and PartyID label');

check(gate.includes('public static void Handle_MatchActionRequest') &&
  gate.includes('if (bodyBytes != 10)') &&
  gate.includes('short status = unchecked((short)(packet[2] | (packet[3] << 8)));') &&
  gate.includes('ulong partyId = ReadUInt64LE(packet, 4);') &&
  gate.includes('partyIdHigh != 1') &&
  gate.includes('candidate.RoomServerID == account.RoomServerID') &&
  gate.includes('candidates.Count == 1') &&
  gate.includes('new RM_ChooseGuildForMatch(account, status, guildMatchRoomId, last)'),
  'raw 1469 validates the complete 2+8-byte PartyID and resolves exactly one rival room on the caller RoomServer');

check(legacy.includes('short status = reader.ReadLEInt16();') &&
  legacy.includes('int guildmatchroomid = reader.ReadLEInt32();'),
  'legacy ChooseGuildForMatch remains the incompatible 2+4-byte parser');

check(clientConnection.includes('wire == 1469') &&
  clientConnection.includes('Handle_MatchActionRequest(this, packetReader.Buffer, b)') &&
  roomForward.includes('ns.Write(status);') &&
  roomForward.includes('ns.Write(guildmatchroomid);'),
  'raw 1469 is intercepted and only the validated room key is forwarded using the legacy internal 2+4-byte contract');

check(packedRoomHandler.includes('if (innerWire == 1266)') &&
  packedRoomHandler.includes('if (bodyBytes != 10)') &&
  packedRoomHandler.includes('partyIdHigh != 1') &&
  packedRoomHandler.includes('currentGuildRoom.GuildNum != currentAccount.GuildNum') &&
  packedRoomHandler.includes('currentGuildRoom.GuildMatchRoomID != (int)partyIdLow') &&
  packedRoomHandler.includes('ROOM_INNER_MATCH_ACTION_VALIDATED'),
  'packed inner 1266 validates the complete canonical PartyID against the caller current GuildMatch room before forwarding');

check(packedRoomHandler.includes('AgentServer.RoomServer.RoomServerList.ContainsKey(currentAccount.RoomServerID)') &&
  gate.includes('AgentServer.RoomServer.RoomServerList.ContainsKey(account.RoomServerID)') &&
  gate.includes('bool roomServerAvailable = Rooms.CheckRoomServer();') &&
  gate.includes('!roomServerAvailable ? "roomserver_not_connected"'),
  'Raw1469, packed inner 1266, and Raw80 all fail closed when their required RoomServer route is unavailable');

check(roomMatchHandler.includes('private static readonly object GuildMatchPairingLock') &&
  roomMatchHandler.includes('lock (GuildMatchPairingLock)') &&
  roomMatchHandler.includes('roomForGuild.RoomKindID = 81'),
  'RoomServer serializes pair acceptance so simultaneous AgentServer actors cannot claim the same rival room twice');

check(agentRoomServer.includes('ConcurrentDictionary<int, IActorRef> RoomServerList') &&
  agentRoomServer.includes('Context.Watch(base.Sender);') &&
  agentRoomServer.includes('Receive<Terminated>') &&
  agentRoomServer.includes('RoomServerList.TryRemove(roomServerID, out var _)') &&
  agentRoomServer.includes('Rooms.RemoveRoomFromServer(roomServerID);') &&
  agentRoomServer.includes('ServerStatus.RoomServerConnected = RoomServerList.Count > 0;'),
  'RoomServer actor disconnects remove its stale AgentServer route and room mirrors, so GuildMatch cannot route to a dead server');

check(trace.includes('rawOpcode != 1306 && rawOpcode != 1266') &&
  trace.includes('ROOM_INNER_MATCH_ACTION_VALIDATED'),
  'inner 1266 validation milestones are enabled only in the metadata event allowlist');

if (process.exitCode) process.exit(process.exitCode);
console.log('PASS: GuildMatch Match Action request 1469 validated PartyID resolver');
