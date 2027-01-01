'use strict';

// Static acceptance checks for per-session Room profile propagation.
// The marker is part of the private Agent<->Room packet, never a client wire packet.
const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '../..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');

function assert(condition, message) {
  if (!condition) {
    console.error('FAIL: ' + message);
    process.exitCode = 1;
  }
}

const marker = '0x31465250';
const writers = [
  'AgentServer/AgentServer.Packet.RoomServer/RM_PlayerEnterRoom.cs',
  'AgentServer/AgentServer.Packet.RoomServer/RM_SendPlayerInfo.cs',
  'AgentServer/AgentServer.Packet.RoomServer/RM_CreateFarmRoom_PlayerInfo.cs'
];
for (const file of writers) {
  const source = read(file);
  const markerAt = source.indexOf('ns.Write(' + marker + ')');
  const profileAt = source.indexOf('ns.WriteAnsiFixed_intSize(User.Connection.Profile.ProfileId)');
  assert(markerAt >= 0 && profileAt > markerAt,
    file + ' writes the versioned profile context from the owning ClientConnection');
}

const account = read('RoomServer/RoomServer.Structuring/Account.cs');
const netPacket = read('RoomServer/LocalCommons.Network/NetPacket.cs');
const randomGameOverCheckpoint = read('RoomServer/RoomServer.Packet.Send/RandomGameOver.cs');
const randomGameOverNotify = read('RoomServer/RoomServer.Packet.Send/RandomGameOver_Die2.cs');
const parser = read('RoomServer/RoomServer.Packet/GameRoomHandle.cs');
const roomAgent = read('RoomServer/RoomServer/AgentServer.cs');
const translator = read('RoomServer/RoomServer.Structuring.Opcode/RoomOpcodeTranslator.cs');
const unmappedTxStart = account.indexOf('if (!global::RoomServer.Structuring.Opcode.RoomOpcodeTranslator.TryTranslateTx');
const unmappedTxEnd = account.indexOf('byte[] translated', unmappedTxStart);
const unmappedTxBranch = account.slice(unmappedTxStart, unmappedTxEnd);
const agentListener = read('AgentServer/AgentServer/AgentServer.cs');
const clientConnection = read('AgentServer/AgentServer.Network.Connection/ClientConnection.cs');
const agentRoomDispatch = read('AgentServer/AgentServer.Packet/GameRoomHandle.cs');
const r187Outer = read('AgentServer/AgentServer.Structuring.Opcode/R187237OpcodeTable.cs');
const r188Outer = read('AgentServer/AgentServer.Structuring.Opcode/R188607OpcodeTable.cs');
const loadBalanceHash = read('LoadBalanceServer/LoadBalanceServer.Packet/CommonHandle.cs');
const loginHandle = read('AgentServer/AgentServer.Packet/LoginHandle.cs');
const sessionGenerator = read('AgentServer/AgentServer.Function/Session.cs');
const guildMatchAdapter = read('AgentServer/AgentServer.Packet/GuildMatchR187237Handle.cs');
const guildMatchR188607 = read('AgentServer/AgentServer.Packet/GuildMatchR188607Handle.cs');
const guildMatchAckSerializer = read('AgentServer/AgentServer.Packet.Send/GuildMatchGetGuildInfoAck.cs');
assert(guildMatchAdapter.includes('new GuildMatchGetGuildInfoAck(ackWire, matchType, 0, last)') &&
  guildMatchAckSerializer.includes('GuildMatchGetGuildInfoAck(ushort ackOpcode, int matchType, int failedReason, byte last)') &&
  !guildMatchAckSerializer.includes('Conf.ClientProfileId'),
  'GuildMatch ACK serializer receives an explicit profile-selected wire opcode and never reads mutable global profile config');

assert(netPacket.includes('public string RoomOpcodeSymbol { get; private set; }') &&
  netPacket.includes('WriteRoomOpcode(ushort logicalOpcode, string logicalSymbol)') &&
  randomGameOverCheckpoint.includes('nameof(RoomOpcodes.eRoom_SURVIVAL_RANDOM_GAMEOVER_CHECK_POINT_ACK)') &&
  randomGameOverNotify.includes('nameof(RoomOpcodes.eRoom_SURVIVAL_RANDOM_GAMEOVER_NOTIFY)') &&
  account.includes('logicalOpcode == 1297') &&
  account.includes('"eRoom_SURVIVAL_RANDOM_GAMEOVER_CHECK_POINT_ACK"') &&
  account.includes('Ambiguous room TX opcode dropped') &&
  account.includes('TranslateRoomInnerTx(bytes, packet.RoomOpcodeSymbol)') &&
  account.includes('TranslateRoomInnerTx(msg)'),
  'aliased logical opcode 1297 requires semantic identity; checkpoint ACK is explicitly identified while notify and unlabelled raw bytes fail closed');

assert(account.includes('public string ProtocolProfileId { get; set; }'),
  'Room Account stores the protocol profile on the individual session');
assert(parser.includes('reader.ReadLEUInt32()') && parser.includes('profileContextMarker != ' + marker) &&
  parser.includes('User.ProtocolProfileId = profileId'),
  'Room enter parser validates the private profile marker and binds the profile to the session');
assert(parser.includes('global::RoomServer.Conf.ClientProfileId') &&
  parser.includes('Agent->Room ClientProfileId mismatch') &&
  parser.includes('StringComparison.OrdinalIgnoreCase'),
  'Room enter parser rejects Agent/RoomServer profile drift instead of admitting a foreign-profile session');
assert(roomAgent.indexOf('CurrentAccounts.TryGetValue(Session, out var value)') <
  roomAgent.indexOf('RoomOpcodeTranslator.TryTranslateRx(profileId, wireOpcode, out translatedOpcode)') &&
  roomAgent.includes('RoomOpcodeTranslator.IsSupportedProfile(profileId)'),
  'Room RX resolves the owning session before profile-specific opcode translation');
assert(account.includes('RoomOpcodeTranslator.TryTranslateTx(ProtocolProfileId, logicalOpcode, out ushort wireOpcode)') &&
  account.includes('RoomOpcodeTranslator.IsSupportedProfile(ProtocolProfileId)') &&
  unmappedTxBranch.includes('Unmapped room TX opcode dropped') &&
  unmappedTxBranch.includes('return null;') &&
  !unmappedTxBranch.includes('return packet;'),
  'Room TX uses the same session profile and drops both unsupported-profile and unmapped logical opcodes');
assert(translator.includes('TryTranslateRx(string profileId') &&
  translator.includes('TryTranslateTx(string profileId') &&
  !translator.includes('Conf.ClientProfileId'),
  'Room opcode translator requires an explicit profile and never reads process-global config');

assert(agentListener.includes('private readonly ProtocolProfile _profile;') &&
  agentListener.includes('ProtocolProfile.Create(profileId.Trim(), Conf.EnableRxTranslation, Conf.EnableTxTranslation, Conf.EnableBroadSystemMappings)') &&
  agentListener.includes('new ClientConnection(Sender, connected.RemoteAddress, _profile)'),
  'AgentServer builds one immutable profile snapshot before binding and passes it to every accepted connection');
assert(clientConnection.includes('ClientConnection(IActorRef client, EndPoint remote, ProtocolProfile profile)') &&
  clientConnection.includes('Profile = profile;') &&
  clientConnection.includes('ClientConnection(IActorRef client, EndPoint remote, string profileId)') &&
  clientConnection.includes('Profile.ProfileId'),
  'ClientConnection retains the exact listener-owned profile object; dispatch reads its profile identity');
assert(agentRoomDispatch.includes('Client.Profile.ProfileId') &&
  !agentRoomDispatch.includes('Conf.ClientProfileId'),
  'Agent packed-room special dispatch uses the owning connection profile');
assert(guildMatchAdapter.includes('GetProfileId(client)') &&
  guildMatchAdapter.includes('client.Profile.ProfileId') &&
  !guildMatchAdapter.includes('Conf.ClientProfileId'),
  'GuildMatch raw-wire adapter reads the immutable owning connection profile, not mutable global config');
assert(guildMatchAdapter.includes('private static bool IsR187237(ClientConnection client)') &&
  guildMatchAdapter.includes('if (!IsR187237(client)) return;') &&
  guildMatchR188607.includes('private static bool IsR188607(ClientConnection client)') &&
  guildMatchR188607.includes('if (!IsR188607(client)) return;'),
  'Both GuildMatch profile adapters reject calls from a connection owned by the other profile');

assert(!guildMatchAdapter.includes('TryHandleR188607Protocol') &&
  !guildMatchAdapter.includes('GuildMatchR188607Handle.TryHandle') &&
  !guildMatchAdapter.includes('R188607_OCCUPATION_RANK_UNHANDLED') &&
  guildMatchR188607.includes('public static bool TryHandle(') &&
  guildMatchR188607.includes('public static void HandleProtocol(') &&
  guildMatchR188607.includes('Handle_GetGuildInfoRequestCore') &&
  guildMatchR188607.includes('Handle_MyPartyInfoRequestCore') &&
  clientConnection.includes('GuildMatchR188607Handle.HandleProtocol') &&
  clientConnection.includes('GuildMatchR188607Handle.Handle_GetGuildInfoRequest') &&
  clientConnection.includes('GuildMatchR188607Handle.Handle_MyPartyInfoRequest'),
  'R188607 GuildMatch raw requests dispatch only through its dedicated adapter; shared business operations remain behind neutral core methods');

assert(r187Outer.includes('new Entry("eServer_LOGIN_AUTH_REQ", 15, 15)') &&
  r188Outer.includes('new Entry("eServer_LOGIN_AUTH_REQ", 15, 15)') &&
  r187Outer.includes('new Entry("eServer_LOGIN_REQ", 1, 1)') &&
  r188Outer.includes('new Entry("eServer_LOGIN_REQ", 1, 1)'),
  'the initial login/auth wire opcodes are identical across the two known profiles and cannot alone identify a profile');
assert(!loadBalanceHash.includes('ClientProfileId') && loadBalanceHash.includes('reader.ReadInt32()') &&
  loadBalanceHash.includes('reader.ReadBig5StringSafe(fixedLength)'),
  'LoadBalance hash-check handshake currently does not carry an explicit profile identifier');

assert(loginHandle.includes('if (ClientConnection.CurrentAccounts.TryAdd(Client.session, authenticatedAccount))') &&
  loginHandle.includes('flag = false;') &&
  loginHandle.includes('Client.CurrentAccount.isBlocked = true;') &&
  loginHandle.indexOf('Client.CurrentAccount = authenticatedAccount;') > loginHandle.indexOf('TryAdd(Client.session, authenticatedAccount)'),
  'Agent login auth fails closed when the process-wide session registry cannot reserve the connection session');

assert(sessionGenerator.includes('private static readonly Random RandomSource = new Random();') &&
  sessionGenerator.includes('private static readonly object RandomLock = new object();') &&
  sessionGenerator.includes('lock (RandomLock)') &&
  !sessionGenerator.includes('Random random = new Random();'),
  'Agent session generation reuses one synchronized RNG instead of reseeding Random for every connection');

if (process.exitCode) {
  console.error('Room per-session profile context acceptance FAILED');
} else {
  console.log('Room per-session profile context acceptance PASSED');
}


const gameResultSerializer = read('RoomServer/RoomServer.Packet.Send/GameRoom_GameResult2.cs');
const gameModeResult = read('RoomServer/RoomServer.Packet/GameModeHandle.cs');
const gameRoomEventResult = read('RoomServer/RoomServer.Packet/GameRoomEvent.cs');
assert(gameResultSerializer.includes('WriteRoomOpcode((ushort)RoomOpcodes.eRoom_GAME_RESULT_RANK') &&
  gameResultSerializer.includes('nameof(RoomOpcodes.eRoom_GAME_RESULT_RANK)') &&
  gameResultSerializer.includes('ns.Write(result, 2, result.Length - 2)') &&
  !gameResultSerializer.includes('ns.Write(result, 0, result.Length)') &&
  gameModeResult.includes('new GameRoom_GameResult2(item4, room.Result)') &&
  gameRoomEventResult.includes('new GameRoom_GameResult2(item18, room.Result)'),
  'Game Result rank payload is marked as Room-inner TX, translated per session profile, and preserves the generated body without duplicating its logical opcode');


const missionHandler = read('AgentServer/AgentServer.Packet/Mission.cs');
const missionManager = read('AgentServer/AgentServer.Holders/MissionManager.cs');
const dailyInitStart = missionHandler.indexOf('public static void EnsureUserDailyMissionLoaded');
const dailyInitEnd = missionHandler.indexOf('public static void Handle_GetDailyMissionFinishedInfo', dailyInitStart);
const dailyInit = missionHandler.slice(dailyInitStart, dailyInitEnd);
assert(missionHandler.includes('EnsureUserDailyMissionLoaded(currentAccount)') &&
  dailyInit.includes('lock (User.missionLock)') &&
  dailyInit.includes('User.DailyMission.MissionInfo.IsEmpty') &&
  dailyInit.includes('mission_AddUserOneDayMissionList(User, 3, GetLevelGroup(User.Level))') &&
  dailyInit.includes('ConditionInfo.TryGetValue') &&
  dailyInit.includes('ConditionInfo.TryAdd') &&
  missionManager.includes('Mission.EnsureUserDailyMissionLoaded(item, reload: true)') &&
  !missionManager.includes('Mission.mission_AddUserOneDayMissionList(item'),
  'daily mission request initializes an empty account snapshot using the existing DB-backed initializer, and midnight reload reuses the same locked condition hydrator');


const eventStatusHandler = read('AgentServer/AgentServer.Packet/UnknownHandle.cs');
const eventStatusAck = read('AgentServer/AgentServer.Packet.Send/OnedayMission_EventStatusAck.cs');
const packedAckMap = read('AgentServer/AgentServer.Packet/PackedAckMap.cs');
const eventStatusMethod = eventStatusHandler.slice(
  eventStatusHandler.indexOf('public static void Handle_FF5602'),
  eventStatusHandler.indexOf('public static void Handle_FF5902'));
assert(eventStatusMethod.includes('Client.CurrentAccount == null || reader.Remaining < 4') &&
  eventStatusMethod.includes('return;') &&
  eventStatusMethod.includes('int group = reader.ReadLEInt32()') &&
  eventStatusMethod.includes('new OnedayMission_EventStatusAck(group, last)') &&
  eventStatusAck.includes('Layout not measured yet') &&
  eventStatusAck.includes('ns.Fill(23)'),
  'event mission status rejects truncated requests and preserves explicit unmeasured-ACK warning rather than fabricating group zero');
assert(packedAckMap.includes('eServer_COLLECTION_HELPER_MISSION_GET_USER_MISSION_REQ') &&
  packedAckMap.includes('eServer_COLLECTION_HELPER_MISSION_GET_USER_MISSION_ACK, 1') &&
  packedAckMap.includes('new PackedEmptyAck(ack, last, ints)'),
  'Collection Helper remains explicitly classified as generic one-int ACK stub until its response schema is measured');


const missionHolder = read('AgentServer/AgentServer.Holders/MissionHolder.cs');
const lobbyQuestEventNotify = read('AgentServer/AgentServer.Packet.Send/GetLobbyQuestEventNotify.cs');
assert(missionHolder.includes('public static List<int> LobbyQuestEventTypes') &&
  missionHolder.includes('Mission_LoadLobbyQuestEventTypes();') &&
  missionHolder.includes('FROM essenlobbyquesttypeinfo') &&
  missionHolder.includes('fdActive=1 AND NOW() BETWEEN fdStartTime AND fdEndTime') &&
  missionHolder.includes('fdQuestType>=1 AND fdQuestType<4 ORDER BY fdQuestType') &&
  lobbyQuestEventNotify.includes('ns.Write(MissionHolder.LobbyQuestEventTypes.Count)') &&
  lobbyQuestEventNotify.includes('foreach (int type in MissionHolder.LobbyQuestEventTypes)') &&
  !lobbyQuestEventNotify.includes('010400000001000000020000000300000004000000'),
  'Lobby Quest Event Notify uses DB-active event types 1-3 and excludes the client enum sentinel 4 instead of a fixed four-type payload');
