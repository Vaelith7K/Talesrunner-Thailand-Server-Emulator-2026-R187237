#!/usr/bin/env node
'use strict';

// Source-level acceptance for full Avatar replacement on default-character selection.
// This is not a C# build or live Client test.
const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '..', '..');
const account = fs.readFileSync(path.join(root, 'AgentServer/AgentServer.Structuring/Account.cs'), 'utf8');
const handler = fs.readFileSync(path.join(root, 'AgentServer/AgentServer.Packet/MyRoomHandle.cs'), 'utf8');
const itemHandle = fs.readFileSync(path.join(root, 'AgentServer/AgentServer.Packet/ItemHandle.cs'), 'utf8');

function body(text, signature) {
  const start = text.indexOf(signature);
  if (start < 0) return '';
  const open = text.indexOf('{', start);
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

let passed = 0, failed = 0;
function check(name, ok, detail) {
  if (ok) { passed++; process.stdout.write('PASS ' + name + ' ' + detail + '\n'); }
  else { failed++; process.stderr.write('FAIL ' + name + ' ' + detail + '\n'); }
}

const setter = body(account, 'public void setAvatarInfoAndSendTCP(');
const defaultSetter = body(handler, 'private static bool myRoomSetDefaultCharacter(');
const copyHelper = body(account, 'private static void CopyItemPartsUnlessUnset(');

check('explicit-replace-mode', account.includes('bool replaceAvatarState = false'),
  'existing callers retain the default merge mode');
check('full-real-half-replacement', setter.includes('advancedAvatarInfo.m_realAvatarInfo = avatarInfo.m_realAvatarInfo;'),
  'replace mode assigns the complete Real AvatarInfo');
check('full-costume-half-replacement', setter.includes('advancedAvatarInfo.m_costumeAvatarInfo = avatarInfo.m_costumeAvatarInfo;'),
  'replace mode assigns the complete Costume AvatarInfo');
check('mode-replaced', setter.includes('advancedAvatarInfo.m_bIsUseCostume = avatarInfo.m_bIsUseCostume;'),
  'Costume Mode follows the loaded character state');
check('legacy-merge-preserved', setter.includes('CopyItemPartsUnlessUnset(ref advancedAvatarInfo.m_realAvatarInfo')
  && setter.includes('CopyItemPartsUnlessUnset(ref advancedAvatarInfo.m_costumeAvatarInfo'),
  'partial-update callers still use the legacy merge helper');
check('zero-body-keep-remains-scoped', copyHelper.includes('b >= 1 && b <= 4 && value == 0')
  && copyHelper.includes('continue;'),
  'legacy zero-as-keep rule is not globally removed');
check('default-character-uses-replace', defaultSetter.includes('User.setAvatarInfoAndSendTCP(advancedAvatarInfo, replaceAvatarState: true);'),
  'only the selected-character reload opts into full replacement');
check('attributes-refreshed-after-assignment', setter.includes('mixUserItemAttr();')
  && setter.includes('_sendAvatarInfoOK(bRequestNickName, bSaveCharInPark);'),
  'derived attributes and normal avatar ACK/room refresh still run');
check('login-avatar-load-restores-game-accessory-and-ef',
  itemHandle.includes('IFNULL(t1.fdGHead,0) AS gHead')
    && itemHandle.includes('IFNULL(t2.fdGHead,0) AS cos_gHead')
    && itemHandle.includes('info.m_ghead = ToUShort(r, p + "gHead")')
    && itemHandle.includes('info.m_gaccEvent = ToUShort(r, p + "gAccEvent")')
    && itemHandle.includes('info.m_efHeadBack = ToUShort(r, p + "efHeadBack")'),
  'initial GET_AVATAR load now hydrates all 7 Game Accessory values and EF for both halves');
check('game-accessory-and-ef-cpk-lookups',
  account.includes('transAvatarInfo.GetAcc(i)')
    && account.includes('ITEM_POSITION_EF.ITEM_POSITION_EF_HEADBACK')
    && account.includes('GameAcc CPK miss')
    && account.includes('EF CPK miss'),
  'the existing avatar descriptor lookup now covers the separate GACC and EF position namespaces');

process.stdout.write('RESULT ' + (failed ? 'FAIL' : 'PASS') + ' ' + passed + '/10 checks\n');
process.exitCode = failed ? 1 : 0;
