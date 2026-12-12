#!/usr/bin/env node
'use strict';

// Source-level contract checks for MyRoom Stats and avatar-setting read paths.
// This does not execute stored procedures, compile C#, or contact MariaDB.
const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '..', '..');
const handle = fs.readFileSync(path.join(root, 'AgentServer/AgentServer.Packet/MyRoomHandle.cs'), 'utf8');
const ack = fs.readFileSync(path.join(root, 'AgentServer/AgentServer.Packet.Send/MyRoom_GetCharacterSetting_ACK.cs'), 'utf8');
const migration = fs.readFileSync(path.join(root, 'database/migrations/20261212_01_myroom_avatar_game_accessory_ef.sql'), 'utf8');
const statusConfirmMigration = fs.readFileSync(path.join(root, 'database/migrations/20261212_02_myroom_status_confirm_consistency.sql'), 'utf8');

function method(startText, endText) {
  const start = handle.indexOf(startText);
  if (start < 0) return '';
  const end = endText ? handle.indexOf(endText, start + startText.length) : -1;
  return end < 0 ? handle.slice(start) : handle.slice(start, end);
}
const resetHandler = method('public static void Handle_CharacterStatReset(', 'public static void Handle_CharacterStatConfirm(');
const confirmHandler = method('public static void Handle_CharacterStatConfirm(', 'public static void Handle_UseExtraAbilityItem(');
const resetDb = method('private static bool UserCharacterStatReset(', 'private static bool UserCharacterStatConfirm(');
const confirmDb = method('private static bool UserCharacterStatConfirm(', 'private static bool myRoomGetCharacterSetting(');
const getSetting = method('private static bool myRoomGetCharacterSetting(', 'private static bool TryLoadCostumeSetting(');

let passed = 0, failed = 0;
function check(name, ok, detail) {
  if (ok) { passed++; process.stdout.write('PASS ' + name + ' ' + detail + '\n'); }
  else { failed++; process.stderr.write('FAIL ' + name + ' ' + detail + '\n'); }
}

check('stats-reset-request-layout',
  resetHandler.includes('reader.ReadLEInt16()') && resetHandler.includes('reader.ReadLEInt32()'),
  'reset request reads character plus 32-bit selector');
check('stats-reset-procedure-contract',
  resetDb.includes('usp_UserCharacterStatReset')
    && resetDb.includes('AddParamInt("pUserNum", User.UserNum)')
    && resetDb.includes('AddParamInt("pcharacter", character)')
    && resetDb.includes('AddParamInt("statType", statType)'),
  'reset still calls the existing user/character/statType procedure');
check('stats-reset-remains-preview',
  resetDb.includes('Reset ACK is preview only')
    && !resetDb.includes('User.userItemAttr.insertCharAttr')
    && resetDb.includes('Myroom_CharacterStatReset_ACK'),
  'reset preview does not replace active attributes before confirm');
check('stats-confirm-request-layout',
  confirmHandler.includes('reader.ReadLEInt16()')
    && confirmHandler.includes('reader.Remaining >= 4')
    && confirmHandler.includes('statNum = reader.ReadLEInt32()'),
  'confirm accepts Thai two-LE32 layout and legacy one-LE32 layout');
check('stats-confirm-procedure-contract',
  confirmDb.includes('usp_UserCharacterStatConfirm')
    && confirmDb.includes('AddParamInt("pUserNum", User.UserNum)')
    && confirmDb.includes('AddParamInt("pcharacter", character)')
    && confirmDb.includes('AddParamInt("statNum", statNum)'),
  'confirm still calls existing user/character/selected-stat procedure');
check('stats-confirm-applies-and-acks',
  confirmDb.includes('User.userItemAttr.insertCharAttr(userItemAttrInfo)')
    && confirmDb.includes('User.mixUserItemAttr()')
    && confirmDb.includes('Myroom_CharacterStatConfirm_ACK')
    && confirmDb.includes('eServer_GET_USER_CHARACTER_ATTR_ACK'),
  'confirm updates in-memory attributes and sends both established ACKs');
check('avatar-setting-read-stays-one-real-half',
  getSetting.includes('usp_myRoomGetCharacterSetting')
    && getSetting.includes('getResultAvatarInfo(ref m_realAvatarInfo)')
    && ack.includes('for (int i = 0; i < 15; i++)')
    && ack.includes('for (int i = 0; i < 7; i++)')
    && ack.includes('info.GetEF()'),
  'GetCharacterSetting continues to return one complete Real avatar half');
check('avatar-setting-read-includes-dye-pad',
  ack.includes('Fill(Conf.AvatarDyePadBytes)'),
  'Real avatar ACK retains configured dye padding');
check('migration-does-not-replace-stats-procedures',
  !/DROP PROCEDURE IF EXISTS usp_UserCharacterStat(?:Reset|Confirm)/i.test(migration)
    && !/PROCEDURE usp_UserCharacterStat(?:Reset|Confirm)/i.test(migration),
  'avatar persistence migration leaves both Stats stored procedures untouched');

check('status-reset-wire-matches-client-disassembly',
  resetHandler.includes('0x1406BEA30')
    && resetHandler.includes('reader.ReadLEInt16()')
    && resetHandler.includes('reader.ReadLEInt32()'),
  'Client serializer 0x1406BEA30 sends character u16 then resetType u32');
check('status-confirm-wire-matches-client-disassembly',
  confirmHandler.includes('0x1406BEC70')
    && confirmHandler.includes('firstValue(u32)')
    && confirmHandler.includes('selectedStatNum(u32)')
    && confirmHandler.includes('statNum = reader.ReadLEInt32()'),
  'Client serializer 0x1406BEC70 sends character, first value, selected stat number');
check('status-rx-diagnostics-capture-wire-values',
  resetHandler.includes('MyRoomStatus RX action=reset')
    && confirmHandler.includes('MyRoomStatus RX action=confirm')
    && resetHandler.includes('payloadBytes')
    && confirmHandler.includes('trailingBytes'),
  'ProtocolDebug logs both request layouts and any unconsumed Confirm tail');
check('status-db-diagnostics-capture-result-shape',
  resetDb.includes('int resultRows = 0;')
    && resetDb.includes('resultRows++')
    && resetDb.includes('MyRoomStatus DB action=reset')
    && confirmDb.includes('int resultRows = 0;')
    && confirmDb.includes('resultRows++')
    && confirmDb.includes('MyRoomStatus DB action=confirm'),
  'ProtocolDebug logs row count, itemDescNum, attrCount and reset outputs');
check('confirm-variable-tail-is-explicitly-documented',
  confirmHandler.includes('firstValue==2 appends a count and stat-node records'),
  'Client Confirm may append stat-node data when firstValue equals 2; parser behavior remains unchanged');

check('stats-reset-rejects-empty-procedure-result',
  resetDb.includes('flag = resultRows > 0')
    && resetDb.includes('userItemAttrInfo.m_iItemDescNum > 0')
    && resetDb.includes('userItemAttrInfo.m_ItemAttr.Count > 0')
    && resetDb.includes('MyRoomStatus DB returned no usable Reset preview'),
  'reset cannot ACK success without a returned item and stat preview');
check('stats-confirm-rejects-empty-procedure-result',
  confirmDb.includes('flag = resultRows > 0')
    && confirmDb.includes('userItemAttrInfo.m_iItemDescNum > 0')
    && confirmDb.includes('userItemAttrInfo.m_ItemAttr.Count > 0')
    && confirmDb.includes('MyRoomStatus DB returned no usable Confirm attributes'),
  'confirm cannot replace active attributes or ACK success with an empty result');

check('status-confirm-migration-preserves-three-parameter-contract',
  /PROCEDURE usp_UserCharacterStatConfirm\\s*\\(\\s*IN pUserNum INT,\\s*IN pcharacter INT,\\s*IN statNum INT/i.test(statusConfirmMigration),
  'replacement Confirm procedure preserves the exact three-IN-parameter C# contract');
check('status-confirm-validates-reset-candidate-rules',
  statusConfirmMigration.includes('vStatKind NOT IN (0, 1)')
    && statusConfirmMigration.includes('statType=0 selects any fdKind=0 row')
    && statusConfirmMigration.includes('(vStatCharacter <> pcharacter AND vStatCharacter <> 0) OR statNum >= 181')
    && statusConfirmMigration.includes('character stat already selected'),
  'Confirm validation matches Reset kind-0 and kind-1 candidate rules, including exclusions');
check('status-confirm-requires-stat-attributes-before-update',
  statusConfirmMigration.indexOf('character stat has no attributes') < statusConfirmMigration.indexOf('UPDATE tblAvatarUserCharacter')
    && statusConfirmMigration.includes('vStatAttrCount < 1'),
  'empty Stat attribute definitions are rejected before fdStatReset changes');
check('status-confirm-update-is-transaction-guarded',
  statusConfirmMigration.includes('DECLARE EXIT HANDLER FOR SQLEXCEPTION')
    && statusConfirmMigration.includes('ROLLBACK;')
    && statusConfirmMigration.includes('START TRANSACTION;')
    && statusConfirmMigration.includes('COMMIT;'),
  'Confirm DB mutation is protected by rollback on SQL exceptions');
check('status-confirm-result-contract-is-preserved',
  statusConfirmMigration.includes('AS itemDescNum')
    && statusConfirmMigration.includes('AS AttrType')
    && statusConfirmMigration.includes('AS AttrValue')
    && statusConfirmMigration.includes('UNION')
    && statusConfirmMigration.includes('fdAttr NOT IN (17,18,19,20)'),
  'Confirm still returns stat attributes plus non-Status character attributes');

process.stdout.write('RESULT ' + (failed ? 'FAIL' : 'PASS') + ' ' + passed + '/21 checks\n');
process.exitCode = failed ? 1 : 0;
