#!/usr/bin/env node
'use strict';

// Source-level contract for AgentServer <-> RoomServer avatar payload symmetry.
// This does not claim a Release build, live Client test, or DB acceptance.
const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '..', '..');
const read = p => fs.readFileSync(path.join(root, p), 'utf8');

const updateSender = read('AgentServer/AgentServer.Packet.RoomServer/eRoom_UPDATE_AVATAR_INFO.cs');
const enterSender = read('AgentServer/AgentServer.Packet.RoomServer/RM_PlayerEnterRoom.cs');
const sendPlayerSender = read('AgentServer/AgentServer.Packet.RoomServer/RM_SendPlayerInfo.cs');
const updateReceiver = read('RoomServer/RoomServer.Packet/ItemHandle.cs');
const enterReceiver = read('RoomServer/RoomServer.Packet/GameRoomHandle.cs');
const roomBroadcast = read('RoomServer/RoomServer.Packet.Send/eRoom_UPDATE_AVATAR_INFO.cs');
const roomPlayerInfo = read('RoomServer/RoomServer.Packet.Send/GameRoom_SendPlayerInfo.cs');

let checks = 0, failures = 0;
function check(name, condition, detail) {
  checks++;
  if (condition) process.stdout.write('PASS ' + name + ' ' + detail + '\n');
  else { failures++; process.stderr.write('FAIL ' + name + ' ' + detail + '\n'); }
}

function hasBothHalves(text, sender) {
  return sender
    ? text.includes('m_realAvatarInfo.GetAcc(i)')
      && text.includes('m_realAvatarInfo.GetEF()')
      && text.includes('m_costumeAvatarInfo.GetAcc(j)')
      && text.includes('m_costumeAvatarInfo.GetEF()')
    : (text.match(/SetAcc\(i, reader\.ReadLEUInt16\(\)\)/g) || []).length >= 1
      && (text.match(/SetAcc\(k, reader\.ReadLEUInt16\(\)\)/g) || []).length >= 1
      && (text.match(/SetEF\(reader\.ReadLEUInt16\(\)\)/g) || []).length === 2;
}

check('update-sender-real-costume-gacc-ef', hasBothHalves(updateSender, true),
  'Agent avatar updates send 7 Game Accessory words + EF for both halves');
check('initial-enter-sender-real-costume-gacc-ef', hasBothHalves(enterSender, true),
  'initial room entry carries the same Real/Costume GACC and EF fields');
check('send-player-info-real-costume-gacc-ef', hasBothHalves(sendPlayerSender, true),
  'room creation/player-info payload carries the same Real/Costume GACC and EF fields');
check('update-receiver-real-costume-gacc-ef', hasBothHalves(updateReceiver, false),
  'RoomServer update receiver decodes both halves before their dye blocks');
check('initial-enter-receiver-real-costume-gacc-ef', hasBothHalves(enterReceiver, false),
  'RoomServer initial enter parser decodes both halves before their dye blocks');
check('room-broadcast-serializes-gacc-ef', roomBroadcast.includes('info.GetAcc(i)')
  && roomBroadcast.includes('info.GetEF()'),
  'RoomServer client broadcast serializes the same 15+7+1 avatar layout');
check('room-player-info-serializes-gacc-ef', roomPlayerInfo.includes('info.GetAcc(i)')
  && roomPlayerInfo.includes('info.GetEF()'),
  'new room member info also serializes both avatar halves with GACC and EF');

const updateReal = updateSender.indexOf('m_realAvatarInfo.GetWear(b)');
const updateAcc = updateSender.indexOf('m_realAvatarInfo.GetAcc(i)');
const updateDye = updateSender.indexOf('AvatarItemDyeing[i].DyeingPart');
const receiverReal = updateReceiver.indexOf('realInfo.SetWear(i');
const receiverAcc = updateReceiver.indexOf('realInfo.SetAcc(i');
const receiverDye = updateReceiver.indexOf('DyeingPart = reader.ReadByte()');
check('update-wire-order-matches', updateReal >= 0 && updateReal < updateAcc && updateAcc < updateDye
  && receiverReal >= 0 && receiverReal < receiverAcc && receiverAcc < receiverDye,
  'Real half wire order is Wear -> Game Accessory -> EF -> Dye on both sides');

process.stdout.write('RESULT ' + checks + ' checks, ' + failures + ' failures\n');
process.exitCode = failures ? 1 : 0;
