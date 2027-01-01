'use strict';

// Static regression checks for null/stale-state safety in GuildMatch room packet construction.
const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '../..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const handle = read('RoomServer/RoomServer.Packet/GuildMatchHandle.cs');
const room = read('RoomServer/RoomServer.Structuring/NormalRoom.cs');
const createRoom = read('RoomServer/RoomServer.Packet/GameRoomHandle.cs');
const info = read('RoomServer/RoomServer.Packet.Send/GameRoom_GuildMatchRoomInfo.cs');
const partyId = read('AgentServer/AgentServer.Packet.Send/GameRoom_JoinGuildMatch.cs');
const update = read('RoomServer/RoomServer.Packet.Send/GameRoom_UpdateGuildMatchRoomI.cs');
const rival = read('RoomServer/RoomServer.Packet.Send/GetRivalGuildInfo.cs');
const invite = read('RoomServer/RoomServer.Packet.Send/InvitingForGuildMatch.cs');

function assert(condition, message) {
  if (!condition) {
    console.error('FAIL: ' + message);
    process.exitCode = 1;
  }
}

const chooseStart = handle.indexOf('public static void Handle_ChooseGuildForMatch');
const chooseEnd = handle.indexOf('private static bool CanSerializeGuildMatchRoom', chooseStart);
const choose = handle.slice(chooseStart, chooseEnd);
const validation = choose.indexOf('CanSerializeGuildMatchRoom(room)');
const stateMutation = choose.indexOf('item.IsGuildMatching = true');
assert(validation >= 0 && stateMutation > validation,
  'both GuildMatch rooms are validated before any IsGuildMatching mutation');
assert(choose.includes('ReferenceEquals(callerGuildRoom, room)'),
  'caller CurrentGuildMatchRoomId must resolve to the actual current room');
assert(choose.includes('CanSerializeGuildMatchRoom(roomForGuild)'),
  'rival room metadata is validated before serializers are constructed');
assert(choose.includes('room.RoomKindID != 79') && choose.includes('roomForGuild.RoomKindID != 79'),
  'pairing accepts only two GuildMatch waiting rooms before changing either room');
assert(choose.includes('ReferenceEquals(room, roomForGuild)'),
  'a room cannot be selected as its own GuildMatch rival');
assert(choose.includes('room.GuildInfo.guildNum == roomForGuild.GuildInfo.guildNum'),
  'two different rooms belonging to the same guild cannot be matched against each other');
assert(choose.includes('GuildMatchPartyInfoSnapshot callerPartyInfo = GuildMatchPartyInfoSnapshot.FromRoom(room);') &&
  choose.includes('roomForGuild.RivalGuildPartyInfo = callerPartyInfo;'),
  'paired room captures the rival party before its source waiting room can disappear');

const guardStart = handle.indexOf('private static bool CanSerializeGuildMatchRoom');
const guardEnd = handle.indexOf('private static void guildMatchGetLatestMatch', guardStart);
const guard = handle.slice(guardStart, guardEnd);
assert(info.includes('WriteRoomOpcode((ushort)RoomOpcodes.eRoom_GUILDMATCH_MY_PARTYINFO_ACK);') &&
  info.includes('ns.Write(success);') &&
  info.includes('R187237GuildMatchPartyInfoBodySerializer.WriteBody(ns, partyInfo);') &&
  update.includes('ns.WriteOP(Opcodes.eServer_GUILDMATCH_MY_PARTYINFO_ACK);') &&
  update.includes('ns.Write(success);') &&
  update.includes('R187237GuildMatchPartyInfoBodySerializer.WriteBody(ns, partyInfo);'),
  'inner wire 669 and outer logical 952 use separate opcodes but the same snapshot-backed conditional party-info body');
assert(update.includes('writer.Write(2);') &&
  update.includes('writer.WriteAnsiFixed_intSize(partyInfo.MasterNickName);') &&
  update.includes('writer.Write(partyInfo.GuildMatchRoomID);') &&
  update.includes('writer.WriteAnsiFixed_intSize(partyInfo.RoomName);') &&
  update.includes('writer.Write(partyInfo.GuildNum);') &&
  update.includes('writer.WriteAnsiFixed_intSize(partyInfo.GuildName);') &&
  update.includes('writer.Write((short)partyInfo.GuildLevel);') &&
  !info.includes('ns.Write(last);'),
  'shared party-info body contains the conditional client fields and uses snapshot-backed 2-byte length-prefixed strings');
assert(partyId.includes('ns.Write(last);') && !partyId.includes('_ = last;'),
  'GuildMatch party-ID ACK preserves the trailing sequence byte');

assert(guard.includes('room.GuildInfo == null') &&
  guard.includes('room.GuildInfo.guildName') &&
  guard.includes('room.PlayerList().Find') &&
  guard.includes('master != null') &&
  guard.includes('master.NickName'),
  'room serializer guard covers GuildInfo, guild name, room master, and master nickname');

const kind79 = room.indexOf('else if (RoomKindID == 79)');
const kind79End = room.indexOf('User.AgentConnect.Tell(new UserEnterRoomOK', kind79);
const createGuildRoom = room.slice(kind79, kind79End);
assert(createGuildRoom.includes('GuildInfo = User.GuildInfo;') &&
  createGuildRoom.includes('GuildMatchRoomID = Interlocked.Increment') &&
  createGuildRoom.includes('User.CurrentGuildMatchRoomId = GuildMatchRoomID'),
  'NormalRoom initializes GuildMatch identity before notifying AgentServer of room entry');
assert(!createGuildRoom.includes('GameRoom_GuildMatchRoomInfo'),
  'NormalRoom constructor does not send party-info before the standard room-entry sequence');
assert(createRoom.includes('Account roomMaster = normalRoom.PlayerList().Find') &&
  createRoom.includes('normalRoom.GuildInfo != null') &&
  createRoom.includes('!string.IsNullOrEmpty(normalRoom.GuildInfo.guildName)') &&
  createRoom.includes('roomMaster != null') &&
  createRoom.includes('!string.IsNullOrEmpty(roomMaster.NickName)') &&
  createRoom.includes('Rooms.GetRoomForGuild(User.CurrentGuildMatchRoomId) == normalRoom') &&
  createRoom.includes('Log.Warning'),
  'initial party-info sender validates GuildInfo, room master, nickname, and current GuildMatch room');
const standardEntryEndIndex = createRoom.indexOf('User.SendAsync(new GameRoom_ChangeMap_FF0906(normalRoom.MapNum, last));');
const partyInfoAfterEntryIndex = createRoom.indexOf('User.SendAsync(new GameRoom_GuildMatchRoomInfo(normalRoom, last));');
assert(standardEntryEndIndex >= 0 && partyInfoAfterEntryIndex > standardEntryEndIndex,
  'initial party-info ACK is sent after the standard room-entry response chain');

assert(update.includes('partyInfo.GuildName') &&
  update.includes('partyInfo.MasterNickName') &&
  update.includes('partyInfo.GuildMatchRoomID'),
  'updated party-info serializer consumes the validated snapshot rather than a mutable room');

for (const [name, source] of [['rival guild info', rival], ['invite guild info', invite]]) {
  assert(source.includes('GuildInfo.guildName') && source.includes('RoomMasterIndex'),
    name + ' serializer assumptions are covered by the shared caller validation');
}

if (process.exitCode) process.exit(process.exitCode);
console.log('PASS: GuildMatch room packet safety checks');
