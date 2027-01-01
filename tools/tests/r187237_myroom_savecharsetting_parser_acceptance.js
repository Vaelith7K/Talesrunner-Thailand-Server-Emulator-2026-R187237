#!/usr/bin/env node
'use strict';

// Source-level acceptance for the R187237 SaveCharSetting tail parser.
// This deliberately does not claim a Release build, a live Client run, or DB verification.
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..', '..');
const sourcePath = path.join(root, 'AgentServer/AgentServer.Packet/MyRoomHandle.cs');
const source = fs.readFileSync(sourcePath, 'utf8');
const dispatchPath = path.join(root, 'AgentServer/AgentServer.Network.Connection/ClientConnection.cs');
const dispatch = fs.readFileSync(dispatchPath, 'utf8');
const migrationPath = path.join(root, 'database/migrations/20261212_01_myroom_avatar_game_accessory_ef.sql');
const migration = fs.readFileSync(migrationPath, 'utf8');
const accountPath = path.join(root, 'AgentServer/AgentServer.Structuring/Account.cs');
const account = fs.readFileSync(accountPath, 'utf8');
const avatarAck = fs.readFileSync(path.join(root, 'AgentServer/AgentServer.Packet.Send/GET_AVATAR_ACK.cs'), 'utf8');
const characterSettingAck = fs.readFileSync(path.join(root, 'AgentServer/AgentServer.Packet.Send/MyRoom_GetCharacterSetting_ACK.cs'), 'utf8');
const slotInfoAck = fs.readFileSync(path.join(root, 'AgentServer/AgentServer.Packet.Send/Myroom_GetSlotInfoOK.cs'), 'utf8');
const slotSaveAck = fs.readFileSync(path.join(root, 'AgentServer/AgentServer.Packet.Send/Myroom_SetSlotItemSettingOK.cs'), 'utf8');
let checks = 0;
let failures = 0;

function check(name, condition, detail) {
  checks++;
  if (condition) {
    process.stdout.write('PASS ' + name + ' ' + detail + '\n');
  } else {
    failures++;
    process.stderr.write('FAIL ' + name + ' ' + detail + '\n');
  }
}

function methodBody(text, signature) {
  const start = text.indexOf(signature);
  if (start < 0) return '';
  const open = text.indexOf('{', start);
  if (open < 0) return '';
  let depth = 0;
  let state = 'code';
  let escaped = false;
  for (let i = open; i < text.length; i++) {
    const c = text[i], n = text[i + 1];
    if (state === 'line-comment') {
      if (c === '\n') state = 'code';
      continue;
    }
    if (state === 'block-comment') {
      if (c === '*' && n === '/') { state = 'code'; i++; }
      continue;
    }
    if (state === 'string' || state === 'char') {
      if (escaped) { escaped = false; continue; }
      if (c === '\\') { escaped = true; continue; }
      if ((state === 'string' && c === '"') || (state === 'char' && c === "'")) state = 'code';
      continue;
    }
    if (c === '/' && n === '/') { state = 'line-comment'; i++; continue; }
    if (c === '/' && n === '*') { state = 'block-comment'; i++; continue; }
    if (c === '"') { state = 'string'; continue; }
    if (c === "'") { state = 'char'; continue; }
    if (c === '{') depth++;
    if (c === '}' && --depth === 0) return text.slice(start, i + 1);
  }
  return '';
}

const handler = methodBody(source, 'public static void Handle_SaveCharSetting(');
const parser = methodBody(source, 'private static bool ReadCharSettingPartPairs(');
const transform = methodBody(source, 'private static bool TryReadTransformMap(');
const persistence = methodBody(source, 'public static bool MyRoomSetCharacterSetting(');
const costumeLoader = methodBody(source, 'private static bool TryLoadCostumeSetting(');
const memoryMerge = methodBody(source, 'private static void MergeWireKeepMaxIntoAccount(');
const realSaveStart = migration.indexOf('PROCEDURE usp_myRoomSetCharacterSetting(');
const realSaveEnd = migration.indexOf('END //', realSaveStart);
const costumeSaveStart = migration.indexOf('PROCEDURE usp_myRoomSetCostumeCharacterSetting(');
const costumeSaveEnd = migration.indexOf('END //', costumeSaveStart);
const realSaveProcedure = migration.slice(realSaveStart, realSaveEnd);
const costumeSaveProcedure = migration.slice(costumeSaveStart, costumeSaveEnd);


check('handler-present', handler.length > 0, 'SaveCharSetting handler exists');
check('mode-change-byte-alignment', handler.includes('byte costumeMode = reader.ReadByte();')
  && handler.includes('byte realChanged = reader.ReadByte();')
  && handler.includes('byte costumeChanged = reader.ReadByte();')
  && handler.includes('byte modeChanged = reader.ReadByte();')
  && !handler.includes('reader.Offset++'),
  'handler consumes mode plus exactly three change bytes without skipping the Real-change flag');
check('change-flags-drive-persistence', handler.includes('bool bChangeRealAvatar = realChanged != 0;')
  && handler.includes('bool bChangeCostumeAvatar = costumeChanged != 0;')
  && handler.includes('bool bChangeAvatarMode = modeChanged != 0;'),
  'Client Real, Costume and mode change flags control the matching persistence paths');
check('change-flags-validated', handler.includes('costumeMode > 1 || realChanged > 1 || costumeChanged > 1 || modeChanged > 1'),
  'mode and change bytes must be canonical 0/1 values');
check('change-flags-gate-stored-procedures', persistence.includes('if (bChangeRealAvatar)')
  && persistence.includes('if (bChangeCostumeAvatar)')
  && persistence.includes('if (bChangeAvatarMode)')
  && persistence.includes('new MySqlCommand("usp_myRoomSetCharacterSetting", connection, transaction)')
  && persistence.includes('new MySqlCommand("usp_myRoomSetCostumeCharacterSetting", connection, transaction)')
  && persistence.includes('new MySqlCommand("usp_myRoomSetCostumeModeSetting", connection, transaction)'),
  'Client change flags independently gate all three procedures inside one shared transaction');

check('memory-merge-uses-change-flags', handler.includes('MergeWireKeepMaxIntoAccount(currentAccount, advancedAvatarInfo2, bChangeRealAvatar, bChangeCostumeAvatar);')
  && memoryMerge.includes('bool applyReal, bool applyCostume'),
  'Account memory overlay receives the same Real and Costume change flags as DB persistence');
check('unchanged-real-half-not-overlaid', memoryMerge.includes('if (applyReal)')
  && memoryMerge.includes('OverlayUnlessMaxValue(ref real, wire.m_realAvatarInfo);'),
  'an unchanged Real wire half cannot overwrite the in-memory Real state');
check('unchanged-costume-half-not-overlaid', memoryMerge.includes('if (applyCostume)')
  && memoryMerge.includes('OverlayUnlessMaxValue(ref cos, wire.m_costumeAvatarInfo);'),
  'an unchanged Costume wire half cannot overwrite the in-memory Costume state');
check('costume-mode-effective-value-retained', memoryMerge.includes('mem.m_bIsUseCostume = wire.m_bIsUseCostume;')
  && handler.includes('bool persistAvatarMode = bChangeAvatarMode')
  && handler.includes('|| currentAccount.advancedAvatarInfo.m_bIsUseCostume != advancedAvatarInfo2.m_bIsUseCostume;'),
  'mode flag plus defensive memory mismatch are persisted together before the Account memory merge');

check('parser-present', parser.length > 0, 'tail parser exists');
check('transform-map-parser-present', transform.length > 0, 'bounded transform-map parser exists');

const call = 'ReadCharSettingPartPairs(reader, advancedAvatarInfo2.m_realAvatarInfo, advancedAvatarInfo2.m_costumeAvatarInfo, dictionary, dictionary2)';
check('both-halves-fed', handler.includes(call), 'handler supplies Real and Costume halves with separate maps');
check('malformed-tail-fails-closed', handler.includes('if (!ReadCharSettingPartPairs(')
  && handler.includes('Client.SendAsync(new MyroomSetCharSettingFail(last));'),
  'malformed or truncated tail is rejected before persistence');
check('stats-dispatch-preserved', dispatch.includes('case eMyRoomProtocol.eServer_MYROOM_CHARACTER_STAT_RESET_REQ:')
  && dispatch.includes('MyRoomHandle.Handle_CharacterStatReset')
  && dispatch.includes('case eMyRoomProtocol.eServer_MYROOM_CHARACTER_STAT_CONFIRM_REQ:')
  && dispatch.includes('MyRoomHandle.Handle_CharacterStatConfirm'),
  'ClientConnection still routes MyRoom Stats reset and confirm to their existing handlers');

const realMap = parser.indexOf('TryReadTransformMap(reader, realParts');
const costumeMap = parser.indexOf('TryReadTransformMap(reader, costumeParts');
const diffCount = parser.indexOf('int diffCount = reader.ReadLEInt32()');
const diffLoop = parser.indexOf('for (int i = 0; i < diffCount; i++)');
check('wire-order', realMap >= 0 && costumeMap > realMap && diffCount > costumeMap && diffLoop > diffCount,
  'parser consumes Real Transform Map -> Costume Transform Map -> 8-byte Diff Vector');

check('diff-record-width', parser.includes('const int diffRecordSize = 8'),
  'Diff Vector records use the client-confirmed 8-byte width');
check('diff-count-bounded', parser.includes('diffCount < 0 || diffCount > 56')
  && parser.includes('(long)diffCount * diffRecordSize + optionalTrailingBytes > reader.Remaining'),
  'Diff Vector count and one-byte trailing tolerance are bounds-checked');
check('diff-fields-read', parser.includes('ushort flags = reader.ReadLEUInt16()')
  && parser.includes('ushort character = reader.ReadLEUInt16()')
  && parser.includes('ushort slot = reader.ReadLEUInt16()')
  && parser.includes('_ = reader.ReadLEUInt16()'),
  'each diff record consumes flags, character, slot and item-kind words');
check('diff-flags-validated', parser.includes('flags != 0 && flags != 1 && flags != 0x0100 && flags != 0x0101'),
  'only client-observed flag combinations are accepted');
check('trailer-bounded', parser.includes('reader.Remaining > optionalTrailingBytes')
  && parser.includes('const int optionalTrailingBytes = 1'),
  'at most one unconfirmed trailing byte is tolerated');

check('transform-count-bounded', transform.includes('count < 0 || count > 14')
  && transform.includes('(long)count * 4 + requiredTailBytes > reader.Remaining'),
  'each transform map has a bounded count and byte-length check');
check('transform-entry-validated', transform.includes('slot < 1 || slot > 14')
  && transform.includes('transformKind < 20000 || transformKind > 29999')
  && transform.includes('parts.GetWear(slot) != transformKind'),
  'transform entries must match a valid slot and the corresponding worn transform kind');

check('stats-preserved', source.includes('Handle_CharacterStatReset(')
  && source.includes('Handle_CharacterStatConfirm('),
  'MyRoom Stats reset and confirm handlers remain present');

const avatarParams = methodBody(source, 'private static void AddMyRoomAvatarParameters(');
const avatarParam = methodBody(source, 'private static void AddMyRoomAvatarParameter(');
check('real-transform-parameter-binding',
  persistence.includes('AddMyRoomAvatarParameters(cmd, "trans", m_transAdvancedAvatarInfo.m_realAvatarInfo)')
  && avatarParams.includes('"expansion"') && avatarParams.includes('"acWrist"'),
  'Real Avatar transformed fields use the shared exact-name parameter binder');
check('costume-transform-parameter-binding',
  persistence.includes('AddMyRoomAvatarParameters(cmd, "trans", m_transAdvancedAvatarInfo.m_costumeAvatarInfo)')
  && avatarParams.includes('"expansion"') && avatarParams.includes('"acWrist"'),
  'Costume transformed fields use the same binder independently');
check('transactional-table-guards',
  persistence.includes('MyRoomTableUsesInnoDb(connection, "tblAvatarCharacterSetting")')
  && persistence.includes('MyRoomTableUsesInnoDb(connection, "UserCostumeCharacterSetting")')
  && persistence.includes('MyRoomTableUsesInnoDb(connection, "UserCostumeModeSetting")'),
  'every changed DB layer is checked for InnoDB before the transaction begins');

check('costume-mode-persistence-atomic',
  handler.includes('bool persistAvatarMode = bChangeAvatarMode')
    && handler.includes('MyRoomSetCharacterSetting(currentAccount.UserNum, advancedAvatarInfo, advancedAvatarInfo2,')
    && !handler.includes('bChangeAvatarMode: true'),
  'defensive mode mismatch is folded into the same SaveCharSetting transaction, not a second write');
check('costume-mode-upsert-call',
  persistence.includes('new MySqlCommand("usp_myRoomSetCostumeModeSetting", connection, transaction)')
    && persistence.includes('cmd.Parameters.Add("costumeMode", MySqlDbType.Byte)'),
  'the Owner-updated upsert procedure is called inside the shared transaction');
check('costume-reload-includes-tail',
  costumeLoader.includes('IFNULL(fdPart,0) AS fdPart')
  && costumeLoader.includes('cos.SetWear(14, (ushort)r.GetInt32(14))'),
  'Costume reload maps the stored fdPart field into Wear slot 14');
check('stored-procedure-argument-order-matches-csharp-binder',
  realSaveProcedure.indexOf('IN gHead INT') < realSaveProcedure.indexOf('IN transHead INT')
    && realSaveProcedure.indexOf('IN transHead INT') < realSaveProcedure.indexOf('IN transGHead INT')
    && costumeSaveProcedure.indexOf('IN gHead INT') < costumeSaveProcedure.indexOf('IN transHead INT')
    && costumeSaveProcedure.indexOf('IN transHead INT') < costumeSaveProcedure.indexOf('IN transGHead INT')
    && realSaveProcedure.includes('IN transEfHeadBack INT')
    && costumeSaveProcedure.includes('IN transEfHeadBack INT'),
  'both Real and Costume SQL signatures follow base-half then transformed-half parameter order');
check('stored-procedure-mode-and-sentinel-contract',
  migration.includes("SET sql_mode = 'STRICT_TRANS_TABLES,ERROR_FOR_DIVISION_BY_ZERO,NO_AUTO_CREATE_USER,NO_ENGINE_SUBSTITUTION'")
    && migration.includes('fdGHead = IF(transGHead <> 65535, transGHead, IF(gHead <> 65535, gHead, fdGHead))')
    && migration.includes('fdEFHeadBack=IF(transEfHeadBack<>65535,transEfHeadBack,IF(efHeadBack<>65535,efHeadBack,fdEFHeadBack))'),
  'migration preserves live SQL mode and 65535 KEEP / zero-clear semantics for the new fields');
check('gacc-and-ef-descriptor-lookups',
  account.includes('transAvatarInfo.GetAcc(i)')
    && account.includes('ITEM_POSITION_EF.ITEM_POSITION_EF_HEADBACK')
    && account.includes('GameAcc CPK miss') && account.includes('EF CPK miss'),
  'the legacy descriptor lookup also covers the separate Game Accessory and EF namespaces');
check('savecharsetting-binds-game-accessory-and-ef',
  avatarParams.includes('"gHead"') && avatarParams.includes('"gAccHand"')
    && avatarParams.includes('"gAccFoot"') && avatarParams.includes('"gTopBody"')
    && avatarParams.includes('"gAccPose"') && avatarParams.includes('"gAccBack"')
    && avatarParams.includes('"gAccEvent"') && avatarParams.includes('"efHeadBack"'),
  'Real and Costume stored-procedure calls bind all 7 Game Accessory values plus EF');
check('savecharsetting-transformed-extra-parameters',
  avatarParams.includes('prefix, "gHead"') && avatarParams.includes('prefix, "efHeadBack"')
    && avatarParam.includes('char.ToUpperInvariant(name[0])'),
  'the same binder emits transG* and transEfHeadBack parameter names for transformed halves');
check('get-avatar-ack-serializes-game-accessory-and-ef',
  avatarAck.includes('m_nGameAccArry[i]') && avatarAck.includes('m_nEFItemArry[0]')
    && avatarAck.includes('bodyNeed = 353'),
  'login GET_AVATAR_ACK keeps both 176-byte avatar halves and the mode byte');
check('myroom-character-setting-ack-serializes-all-avatar-arrays',
  characterSettingAck.includes('for (int i = 0; i < 15; i++)')
    && characterSettingAck.includes('for (int i = 0; i < 7; i++)')
    && characterSettingAck.includes('info.GetEF()'),
  'MyRoom character-setting ACK emits Wear, all seven Game Accessory slots, and EF');
check('myroom-preset-acks-serialize-all-avatar-arrays',
  slotInfoAck.includes('info.GetAcc(i)') && slotInfoAck.includes('info.GetEF()')
    && slotSaveAck.includes('info.GetAcc(i)') && slotSaveAck.includes('info.GetEF()'),
  'GetSlotInfo and SetSlotItemSetting ACKs preserve both avatar halves including GACC/EF');

process.stdout.write('RESULT ' + (failures === 0 ? 'PASS' : 'FAIL')
  + ' tools/tests/r187237_myroom_savecharsetting_parser_acceptance.js checks=' + checks
  + ' failures=' + failures + '\n');
process.exitCode = failures === 0 ? 0 : 1;
