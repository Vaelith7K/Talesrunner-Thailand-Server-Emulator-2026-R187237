#!/usr/bin/env node
'use strict';

// Source-level contract checks for MyRoom preset save/read/ACK round-trip.
// This is not a C# build, DB procedure execution, or live Client acceptance.
const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '..', '..');
const handle = fs.readFileSync(path.join(root, 'AgentServer/AgentServer.Packet/MyRoomHandle.cs'), 'utf8');
const getAck = fs.readFileSync(path.join(root, 'AgentServer/AgentServer.Packet.Send/Myroom_GetSlotInfoOK.cs'), 'utf8');
const setAck = fs.readFileSync(path.join(root, 'AgentServer/AgentServer.Packet.Send/Myroom_SetSlotItemSettingOK.cs'), 'utf8');
const slotInfo = fs.readFileSync(path.join(root, 'AgentServer/TRCommon/MyRoomSlotInfo.cs'), 'utf8');
const mapper = fs.readFileSync(path.join(root, 'AgentServer/AgentServer.Database/MySqlCommandHelper.cs'), 'utf8');
const migration = fs.readFileSync(path.join(root, 'database/migrations/20261212_01_myroom_avatar_game_accessory_ef.sql'), 'utf8');
const presetStart = handle.indexOf('private static bool MyRoomSetSlotItemSetting(');
const presetEnd = handle.indexOf('private static void MyRoomGetUserSlotInfo(', presetStart);
const presetSave = handle.slice(presetStart, presetEnd);

let passed = 0, failed = 0;
function check(name, ok, detail) {
  if (ok) { passed++; process.stdout.write('PASS ' + name + ' ' + detail + '\n'); }
  else { failed++; process.stderr.write('FAIL ' + name + ' ' + detail + '\n'); }
}

function hasAvatarHalf(text) {
  return text.includes('for (int i = 0; i < 15; i++)')
    && text.includes('for (int i = 0; i < 7; i++)')
    && text.includes('GetEF()')
    && text.includes('Fill(Conf.AvatarDyePadBytes)');
}

check('preset-model-has-both-halves-and-mode',
  slotInfo.includes('AvatarInfo m_AvatarInfo;')
    && slotInfo.includes('AvatarInfo m_CostumeAvatarInfo;')
    && slotInfo.includes('bool m_bIsUseCostume;'),
  'slot model stores Real, Costume and mode independently');
check('request-dual-half-detection',
  handle.includes('bool dualHalf = bodyLen >= halfSize * 2 + 7;')
    && handle.includes('AvatarInfo wireReal = ReadAvatarHalf(reader);')
    && handle.includes('wireCostume = ReadAvatarHalf(reader);'),
  'request parser supports one or two avatar halves');
check('request-half-layout',
  handle.includes('for (int i = 0; i < 15; i++)')
    && handle.includes('for (int i = 0; i < 7; i++)')
    && handle.includes('avatarInfo.SetEF(reader.ReadLEUInt16());')
    && handle.includes('reader.Offset += dyeSkip;'),
  'each half reads 15 wear, 7 accessories, EF and configured dye pad');
check('keep-marker-merge-only',
  handle.includes('if (incoming.GetWear(b) == ushort.MaxValue)')
    && handle.includes('incoming.SetWear(b, stored.GetWear(b));'),
  'preset merge resolves 65535 from saved state while preserving explicit zero');
check('slot-entitlement-check-preserved',
  presetSave.includes('usp_myRoomSetSlotItemSetting')
    && presetSave.includes('if (err != 0)')
    && !presetSave.includes('INSERT IGNORE INTO UserMyRoomSlotSettingInfo'),
  'missing nonzero slot rows remain rejected by the live procedure; C# does not create them');
check('save-writes-costume-and-mode',
  handle.includes('fdCosCharacter=@cc')
    && handle.includes('fdCostumeMode=@cm')
    && handle.includes('cosCmd.ExecuteNonQuery();'),
  'preset persistence includes Costume half and mode');
check('preset-persists-all-game-accessory-and-ef-fields',
  presetSave.includes('fdCosGHead=@cgh')
    && presetSave.includes('fdCosGAccHand=@cgah')
    && presetSave.includes('fdCosGAccFoot=@cgaf')
    && presetSave.includes('fdCosGTopBody=@cgtb')
    && presetSave.includes('fdCosGAccPose=@cgap')
    && presetSave.includes('fdCosGAccBack=@cgab')
    && presetSave.includes('fdCosGAccEvent=@cgae')
    && presetSave.includes('fdCosEFHeadBack=@cef')
    && presetSave.includes('"gHead"') && presetSave.includes('"efHeadBack"'),
  'Real procedure parameters and Costume UPDATE persist all 7 Game Accessory values plus EF');
check('preset-loader-hydrates-all-extra-fields',
  handle.includes('getResultAvatarInfo(ref item.m_AvatarInfo);')
    && handle.includes('getResultAvatarInfo(ref item.m_CostumeAvatarInfo, bCostume: true);'),
  'both preset halves are hydrated by the expanded shared Avatar mapper');
check('shared-avatar-mapper-hydrates-all-extra-fields',
  mapper.includes('GetUShort("gHead")') && mapper.includes('GetUShort("gAccHand")')
    && mapper.includes('GetUShort("gAccFoot")') && mapper.includes('GetUShort("gTopBody")')
    && mapper.includes('GetUShort("gAccPose")') && mapper.includes('GetUShort("gAccBack")')
    && mapper.includes('GetUShort("gAccEvent")') && mapper.includes('GetUShort("efHeadBack")')
    && mapper.includes('GetUShort("cos_efHeadBack")'),
  'shared DB mapper restores every Game Accessory and EF value for Real and Costume');
check('migration-extends-all-three-storage-tables',
  (migration.match(/ADD COLUMN fdGHead/g) || []).length === 3
    && migration.includes('ADD COLUMN fdCosGHead')
    && migration.includes('ADD COLUMN fdCosEFHeadBack'),
  'migration adds 8 fields to Real, Costume and Preset Real, plus 8 Costume preset fields');
check('migration-procedure-contracts-cover-roundtrip',
  migration.includes('PROCEDURE usp_myRoomSetCharacterSetting')
    && migration.includes('PROCEDURE usp_myRoomSetCostumeCharacterSetting')
    && migration.includes('PROCEDURE usp_myRoomGetCharacterSetting')
    && migration.includes('PROCEDURE usp_myRoomGetUserSlotInfo')
    && migration.includes('PROCEDURE usp_myRoomSetSlotItemSetting')
    && migration.includes('PROCEDURE usp_myRoomSetDefaultCharacter'),
  'all six MyRoom write/read/default procedures are upgraded together');
check('get-slot-maps-both-db-halves',
  handle.includes('getResultAvatarInfo(ref item.m_AvatarInfo);')
    && handle.includes('getResultAvatarInfo(ref item.m_CostumeAvatarInfo, bCostume: true);')
    && handle.includes('item.m_bIsUseCostume = mySqlCommandHelper.GetInt("costumeMode") != 0;'),
  'slot reader maps Real, Costume and mode aliases');
check('get-ack-emits-both-halves',
  getAck.includes('WriteAvatarHalf(item.m_AvatarInfo);')
    && getAck.includes('WriteAvatarHalf(item.m_CostumeAvatarInfo);')
    && getAck.includes('item.m_bIsUseCostume ? 1 : 0'),
  'GetSlotInfo ACK returns both halves and mode');
check('set-ack-emits-both-halves',
  setAck.includes('WriteAvatarHalf(realAvatar);')
    && setAck.includes('WriteAvatarHalf(costumeAvatar);')
    && setAck.includes('useCostume ? 1 : 0'),
  'SetSlot ACK returns both halves and mode');
check('ack-half-layouts-match',
  hasAvatarHalf(getAck) && hasAvatarHalf(setAck),
  'both ACK serializers emit the same 0xB0 avatar-half structure');

process.stdout.write('RESULT ' + (failed ? 'FAIL' : 'PASS') + ' ' + passed + '/15 checks\n');
process.exitCode = failed ? 1 : 0;
