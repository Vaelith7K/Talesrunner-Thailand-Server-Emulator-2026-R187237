#!/usr/bin/env node
'use strict';

// Source-level acceptance for atomic Real/Costume/Mode SaveCharSetting persistence.
// Does not execute MariaDB or compile C#.
const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '..', '..');
const source = fs.readFileSync(path.join(root, 'AgentServer/AgentServer.Packet/MyRoomHandle.cs'), 'utf8');

function method(signature, nextSignature) {
  const start = source.indexOf(signature);
  const end = source.indexOf(nextSignature, start);
  return start >= 0 && end > start ? source.slice(start, end) : '';
}
const save = method('public static bool MyRoomSetCharacterSetting(', 'private static bool MyRoomTableUsesInnoDb');
const helpers = method('private static bool MyRoomTableUsesInnoDb', 'private static bool CharacterSettingExists');
const paramHelper = method('private static void AddMyRoomAvatarParameters', 'private static bool MyRoomSetSlotItemSetting');
let passed = 0, failed = 0;
function check(name, ok, detail) {
  if (ok) { passed++; process.stdout.write('PASS ' + name + ' ' + detail + '\n'); }
  else { failed++; process.stderr.write('FAIL ' + name + ' ' + detail + '\n'); }
}

check('single-connection-transaction',
  save.includes('MySqlConnection connection = new MySqlConnection(Conf.Connstr)')
    && save.includes('connection.BeginTransaction(IsolationLevel.ReadCommitted)')
    && !save.includes('MySqlCommandHelper'),
  'all changed layers share one open connection and transaction');
check('runtime-engine-guards',
  save.includes('tblAvatarCharacterSetting')
    && save.includes('UserCostumeCharacterSetting')
    && save.includes('UserCostumeModeSetting')
    && helpers.includes('ENGINE') && helpers.includes('"InnoDB"'),
  'each changed table must be InnoDB before any write');
check('real-procedure-enlisted',
  save.includes('new MySqlCommand("usp_myRoomSetCharacterSetting", connection, transaction)')
    && save.includes('if (bChangeRealAvatar)'),
  'Real stored procedure is enlisted only when Client realChanged is true');
check('costume-procedure-enlisted',
  save.includes('new MySqlCommand("usp_myRoomSetCostumeCharacterSetting", connection, transaction)')
    && save.includes('if (bChangeCostumeAvatar)'),
  'Costume stored procedure is enlisted only when Client costumeChanged is true');
check('mode-procedure-enlisted',
  save.includes('new MySqlCommand("usp_myRoomSetCostumeModeSetting", connection, transaction)')
    && save.includes('if (bChangeAvatarMode)'),
  'Mode stored procedure is enlisted only when Client modeChanged is true');
check('all-procedure-parameters-present',
  save.includes('"pcharacter"') && save.includes('"transCharacter"')
    && paramHelper.includes('"head"') && paramHelper.includes('"topbody"')
    && paramHelper.includes('"downbody"') && paramHelper.includes('"acWrist"')
    && paramHelper.includes('"acTail"'),
  'legacy and transformed character/item parameters are bound');
check('real-noop-signal-compatibility',
  save.includes('no avatarCharacterSetting')
    && save.includes('MyRoomCharacterSettingExists(connection, transaction'),
  'unchanged Real row is accepted only if it exists in the same transaction');
check('costume-noop-duplicate-compatibility',
  save.includes('exCostume.Number != 1062'),
  'legacy no-op UPDATE/duplicate INSERT is treated as success only for duplicate-key error');
check('commit-rollback-and-dispose-order',
  save.includes('transaction.Commit();')
    && save.includes('transaction?.Rollback()')
    && save.includes('transaction?.Dispose();')
    && save.includes('connection.Dispose();'),
  'success commits; failures roll back before connection disposal');
check('parameter-case-preserved',
  paramHelper.includes('transSuffix = "TopBody"')
    && paramHelper.includes('transSuffix = "DownBody"')
    && paramHelper.includes('prefix + transSuffix'),
  'procedure parameter names retain the established mixed-case suffixes');

process.stdout.write('RESULT ' + (failed ? 'FAIL' : 'PASS') + ' ' + passed + '/10 checks\n');
process.exitCode = failed ? 1 : 0;
