'use strict';

// Source contract for the R188607 shared ENTER_ROOM_ACK 16-byte extension.
// This checks profile isolation and serializer ordering; it is not a C# build
// or a live-client acceptance test.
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

const roomInfo = read('RoomServer/RoomServer.Packet.Send/GameRoom_SendRoomInfo.cs');
const farmInfo = read('RoomServer/RoomServer.Packet.Send/SendFarmInfo.cs');
const createPath = read('RoomServer/RoomServer.Packet/GameRoomHandle.cs');
const joinPath = read('RoomServer/RoomServer.Structuring/NormalRoom.cs');

const roomProfileGuard = roomInfo.indexOf('if (profileId == "R188607")');
const roomPosWeight = roomInfo.indexOf('ns.Write(room.PosWeight);');
const roomTail = roomInfo.indexOf('ns.Write((byte)0);', roomPosWeight);
const roomExtension = roomInfo.slice(roomPosWeight, roomTail);
check('generic-room-ack-writes-four-zero-dwords-only-for-r188607',
  roomProfileGuard > roomPosWeight &&
  roomExtension.includes('ns.Write(0);\n\t\t\t\tns.Write(0);\n\t\t\t\tns.Write(0);\n\t\t\t\tns.Write(0);'));

const farmPosWeight = farmInfo.indexOf('ns.Write(room.PosWeight);');
const farmGuard = farmInfo.indexOf('if (User.ProtocolProfileId == "R188607")', farmPosWeight);
const farmBody = farmInfo.indexOf('// Farm block,', farmGuard);
const farmExtension = farmInfo.slice(farmPosWeight, farmBody);
check('farm-room-ack-writes-extension-before-farm-parser-block',
  farmGuard > farmPosWeight &&
  farmExtension.includes('ns.Write(0);\n\t\t\t\tns.Write(0);\n\t\t\t\tns.Write(0);\n\t\t\t\tns.Write(0);'));

check('room-create-path-passes-owning-session-profile',
  createPath.includes('new GameRoom_SendRoomInfo(normalRoom, User.ProtocolProfileId, last, User.RoomPos)'));
check('room-join-path-passes-recipient-session-profile',
  joinPath.includes('new GameRoom_SendRoomInfo(this, Client.ProtocolProfileId, last, Client.RoomPos)'));
check('farm-path-uses-recipient-session-profile',
  farmInfo.includes('if (User.ProtocolProfileId == "R188607")'));

check('old-profile-generic-layout-remains-conditional',
  roomInfo.includes('// R187237 keeps its original one-byte tail') &&
  roomInfo.includes('if (profileId == "R188607")'));
check('old-profile-farm-layout-remains-conditional',
  farmInfo.includes('// R187237 retains its') &&
  farmInfo.includes('if (User.ProtocolProfileId == "R188607")'));

process.stdout.write('RESULT ' + checks + ' checks, ' + failures + ' failures\n');
process.exitCode = failures ? 1 : 0;
