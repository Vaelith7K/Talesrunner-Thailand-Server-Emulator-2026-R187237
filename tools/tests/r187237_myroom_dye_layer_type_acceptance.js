#!/usr/bin/env node
'use strict';

// Source-level acceptance for per-layer MyRoom dye lookup.
// This does not claim a Release build, live Client test, or DB acceptance.
const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '..', '..');
const account = fs.readFileSync(path.join(root, 'AgentServer/AgentServer.Structuring/Account.cs'), 'utf8');
const dyeHandle = fs.readFileSync(path.join(root, 'AgentServer/AgentServer.Packet/DyeingHandle.cs'), 'utf8');

function methodBody(text, signature) {
  const start = text.indexOf(signature);
  if (start < 0) return '';
  const open = text.indexOf('{', start);
  if (open < 0) return '';
  let depth = 0, state = 'code', escaped = false;
  for (let i = open; i < text.length; i++) {
    const c = text[i], n = text[i + 1];
    if (state === 'line') { if (c === '\n') state = 'code'; continue; }
    if (state === 'block') { if (c === '*' && n === '/') { state = 'code'; i++; } continue; }
    if (state === 'string' || state === 'char') {
      if (escaped) { escaped = false; continue; }
      if (c === '\\') { escaped = true; continue; }
      if ((state === 'string' && c === '"') || (state === 'char' && c === "'")) state = 'code';
      continue;
    }
    if (c === '/' && n === '/') { state = 'line'; i++; continue; }
    if (c === '/' && n === '*') { state = 'block'; i++; continue; }
    if (c === '"') { state = 'string'; continue; }
    if (c === "'") { state = 'char'; continue; }
    if (c === '{') depth++;
    if (c === '}' && --depth === 0) return text.slice(start, i + 1);
  }
  return '';
}

let checks = 0, failures = 0;
function check(name, condition, detail) {
  checks++;
  if (condition) process.stdout.write('PASS ' + name + ' ' + detail + '\n');
  else { failures++; process.stderr.write('FAIL ' + name + ' ' + detail + '\n'); }
}

const fill = methodBody(account, 'private void FillAvatarDyeingFromWear()');
const type = methodBody(account, 'private static byte GetAvatarDyeType(ushort character)');
const loader = methodBody(dyeHandle, 'public static void GetUserItemDyeingInfo(Account User)');
const dyeRequest = methodBody(dyeHandle, 'public static void Handle_ItemDyeing(');

check('dye-refresh-present', fill.length > 0, 'wear-to-dye refresh exists');
check('layer-specific-type-resolution', fill.includes('GetAvatarDyeType(advancedAvatarInfo.m_realAvatarInfo.m_character)')
  && fill.includes('GetAvatarDyeType(advancedAvatarInfo.m_costumeAvatarInfo.m_character)'),
  'Real and Costume character IDs resolve their own dye types');
check('real-layer-uses-real-type', fill.includes('TryGetValue(realDyeType, num, out var value)'),
  'Real dye slot lookup uses the Real character type');
check('costume-layer-uses-costume-type', fill.includes('TryGetValue(costumeDyeType, num, out var value2)'),
  'Costume dye slot lookup uses the Costume character type');
check('no-cross-layer-type-reuse', !fill.includes('TryGetValue(key, num,'),
  'the former shared Real-derived type key is no longer used');
check('type-domain-preserved', type.includes('isManCharacter(character)') && type.includes('return 1;')
  && type.includes('isWomanCharacter(character)') && type.includes('return 2;')
  && type.includes('return 0;'),
  'dye type remains 0=unknown, 1=male, 2=female');
check('db-loader-key-contract', loader.includes('byte b = Convert.ToByte(mySqlDataReader["fdType"]);')
  && loader.includes('User.DyedItemList[b][key] = value;'),
  'database dye records are indexed by fdType and item description number');
check('client-request-key-contract', dyeRequest.includes('byte b2 = reader.ReadByte();')
  && dyeRequest.includes('TryGetValue(b2, num, out value)'),
  'Client dye operations use the same type-keyed dictionary contract');

process.stdout.write('RESULT ' + (failures ? 'FAIL' : 'PASS') + ' ' + checks + ' checks; ' + failures + ' failures\n');
process.exitCode = failures ? 1 : 0;
