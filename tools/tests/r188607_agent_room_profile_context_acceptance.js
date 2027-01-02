'use strict';

// Verifies that every known Agent->Room create/entry envelope which shares
// GameRoomHandle.EnterRoomGetUserInfo carries the mandatory PRF1 profile context.
// This is a source-contract check, not a C# build or a live Farm test.
const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '../..');
const read = p => fs.readFileSync(path.join(root, p), 'utf8');

let checks = 0;
let failures = 0;
function check(name, ok) {
  checks++;
  if (ok) process.stdout.write('PASS ' + name + '\n');
  else {
    failures++;
    process.stderr.write('FAIL ' + name + '\n');
  }
}

const marker = 'ns.Write(0x31465250);';
const profile = 'ns.WriteAnsiFixed_intSize(User.Connection.Profile.ProfileId);';
const publicFarm = read('AgentServer/AgentServer.Packet.RoomServer/RM_CreatePublicFarmRoom_Player.cs');
const privateFarm = read('AgentServer/AgentServer.Packet.RoomServer/RM_CreateFarmRoom_PlayerInfo.cs');
const createRoom = read('AgentServer/AgentServer.Packet.RoomServer/RM_SendPlayerInfo.cs');
const joinRoom = read('AgentServer/AgentServer.Packet.RoomServer/RM_PlayerEnterRoom.cs');
const roomParser = read('RoomServer/RoomServer.Packet/GameRoomHandle.cs');
const farmHandler = read('RoomServer/RoomServer.Packet/FarmHandle.cs');
const roomAgent = read('RoomServer/RoomServer/AgentServer.cs');
const farmInfo = read('RoomServer/RoomServer.Packet.Send/SendFarmInfo.cs');
const agentFarmHandler = read('AgentServer/AgentServer.Packet/FarmHandle.cs');

function orderedProfileEnvelope(source, label, nextField) {
  const avatarLock = source.indexOf('User.avatarLock.encode(ns);');
  const markerAt = source.indexOf(marker, avatarLock);
  const profileAt = source.indexOf(profile, markerAt);
  const nextAt = source.indexOf(nextField, profileAt);
  return avatarLock >= 0 && markerAt > avatarLock && profileAt > markerAt && nextAt > profileAt;
}

check('public-farm-create-envelope-carries-prf1-before-farm-fields',
  orderedProfileEnvelope(publicFarm, 'publicFarm', 'ns.Write(FarmUniqueNum);'));
check('agent-public-farm-create-route-uses-public-farm-envelope-producer',
  agentFarmHandler.includes('new RM_CreatePublicFarmRoom_PlayerInfo(currentAccount, roomsetting, FarmUniqueNum, last)') &&
  publicFarm.includes('ns.WriteOP(RMProtocol.RM_EnterPublicFarm_PlayerInfo_REQ);'));
check('private-farm-create-envelope-carries-prf1-before-farm-fields',
  orderedProfileEnvelope(privateFarm, 'privateFarm', 'ns.Write(FarmUniqueNum);'));
check('normal-room-create-envelope-carries-prf1-before-room-fields',
  orderedProfileEnvelope(createRoom, 'createRoom', 'ns.Write(FarmUniqueNum);'));
check('existing-room-and-farm-join-envelope-carries-prf1-before-room-fields',
  orderedProfileEnvelope(joinRoom, 'joinRoom', 'ns.Write(roomid);'));

check('shared-room-parser-requires-prf1-and-validates-profile-length',
  roomParser.includes('reader.ReadLEUInt32()') &&
  roomParser.includes('profileContextMarker != 0x31465250') &&
  roomParser.includes('profileLength <= 0 || profileLength > 32'));
check('shared-room-parser-rejects-profile-config-drift-and-stores-profile',
  roomParser.includes('RoomOpcodeTranslator.IsSupportedProfile(profileId)') &&
  roomParser.includes('Conf.ClientProfileId, StringComparison.OrdinalIgnoreCase') &&
  roomParser.includes('User.ProtocolProfileId = profileId;'));

check('public-farm-request-routes-to-handler-using-shared-profile-parser',
  roomAgent.includes('case RMProtocol.RM_EnterPublicFarm_PlayerInfo_REQ:') &&
  roomAgent.includes('FarmHandle.Handle_CreatePublicFarm(Sender, packetReader, last);') &&
  farmHandler.includes('public static void Handle_CreatePublicFarm') &&
  farmHandler.includes('if (!GameRoomHandle.EnterRoomGetUserInfo(Sender, reader, out var User))'));

check('private-farm-and-public-farm-routes-both-use-shared-profile-parser',
  farmHandler.includes('public static void Handle_EnterFarm') &&
  farmHandler.includes('public static void Handle_CreatePublicFarm') &&
  (farmHandler.match(/GameRoomHandle\.EnterRoomGetUserInfo\(Sender, reader, out var User\)/g) || []).length >= 2);

check('farm-enter-ack-uses-profile-selected-r188607-extension',
  farmInfo.includes('if (User.ProtocolProfileId == "R188607")') &&
  farmInfo.includes('ns.Write(room.PosWeight);') &&
  farmInfo.includes('// Farm block,') &&
  farmInfo.indexOf('ns.Write(room.PosWeight);') < farmInfo.indexOf('ns.Write(0);', farmInfo.indexOf('ns.Write(room.PosWeight);')) &&
  farmInfo.indexOf('ns.Write(0);', farmInfo.indexOf('ns.Write(room.PosWeight);')) < farmInfo.indexOf('// Farm block,'));

process.stdout.write('RESULT ' + checks + ' checks, ' + failures + ' failures\n');
process.exitCode = failures ? 1 : 0;
