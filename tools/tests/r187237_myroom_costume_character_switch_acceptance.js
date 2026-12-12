#!/usr/bin/env node
'use strict';

// Source-level contract checks for the legacy one-row-per-user Costume setting.
// This documents the existing character-key semantics; it is not a live DB test.
const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '..', '..');
const migration = fs.readFileSync(path.join(root, 'database/migrations/20261212_01_myroom_avatar_game_accessory_ef.sql'), 'utf8');
const handler = fs.readFileSync(path.join(root, 'AgentServer/AgentServer.Packet/MyRoomHandle.cs'), 'utf8');

function procedure(name) {
  const start = migration.indexOf('PROCEDURE ' + name);
  if (start < 0) return '';
  const end = migration.indexOf('END //', start);
  return end < 0 ? '' : migration.slice(start, end + 6);
}
function method(signature, nextSignature) {
  const start = handler.indexOf(signature);
  if (start < 0) return '';
  const end = nextSignature ? handler.indexOf(nextSignature, start + signature.length) : -1;
  return end < 0 ? handler.slice(start) : handler.slice(start, end);
}
let passed = 0, failed = 0;
function check(name, ok, detail) {
  if (ok) { passed++; process.stdout.write('PASS ' + name + ' ' + detail + '\\n'); }
  else { failed++; process.stderr.write('FAIL ' + name + ' ' + detail + '\\n'); }
}

const costumeSet = procedure('usp_myRoomSetCostumeCharacterSetting');
const defaultSet = procedure('usp_myRoomSetDefaultCharacter');
const costumeLoader = method('private static bool TryLoadCostumeSetting(', 'private static bool IsRealBodyEmpty(');
const defaultHandler = method('private static bool myRoomSetDefaultCharacter(', 'private static void MergeKeepMaxValue(');
const saveHandler = method('public static bool MyRoomSetCharacterSetting(', 'private static bool MyRoomTableUsesInnoDb(');

check('costume-storage-is-user-scoped',
  costumeSet.includes('UPDATE UserCostumeCharacterSetting') &&
  costumeSet.includes('WHERE fdUserNum=usernum') &&
  costumeSet.includes('INSERT INTO UserCostumeCharacterSetting'),
  'the deployed legacy model remains one Costume row per user');
check('costume-row-character-follows-saved-half',
  costumeSet.includes('SET fdCharacter=transCharacter'),
  'the single row is keyed to the Costume half character currently being saved');
check('costume-read-requires-matching-character',
  costumeLoader.includes('FROM UserCostumeCharacterSetting WHERE fdUserNum=@u AND fdCharacter=@c'),
  'direct Costume loader does not apply another character’s saved outfit');
check('default-character-join-is-character-scoped',
  defaultSet.includes('ON t1.fdUserNum=t2.fdUserNum AND t1.fdCharacter=t2.fdCharacter'),
  'default-character reload returns Costume data only when its character matches Real');
check('default-character-reload-restores-both-halves',
  defaultHandler.includes('getResultAvatarInfo(ref advancedAvatarInfo.m_realAvatarInfo)') &&
  defaultHandler.includes('getResultAvatarInfo(ref advancedAvatarInfo.m_costumeAvatarInfo, bCostume: true)') &&
  defaultHandler.includes('replaceAvatarState: true'),
  'switching the selected character reloads and replaces both in-memory halves');
check('character-mode-does-not-force-costume-write',
  saveHandler.includes('if (!( !wireMode && !wireChgCos ))') &&
  saveHandler.includes('bChangeCostumeAvatar = true;'),
  'the existing Character-mode path can leave the single Costume row untouched');

process.stdout.write('RESULT ' + (failed ? 'FAIL' : 'PASS') + ' ' + passed + '/6 checks\\n');
process.exitCode = failed ? 1 : 0;
