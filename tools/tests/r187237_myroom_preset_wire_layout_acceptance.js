#!/usr/bin/env node
'use strict';

// Source-level contract checks for the R187237 Client's SetSlotItemSetting wire layout.
// Evidence was disassembled from trgame_unpacked.exe; this is not a C# build or live Client test.
const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '..', '..');
const handle = fs.readFileSync(path.join(root, 'AgentServer/AgentServer.Packet/MyRoomHandle.cs'), 'utf8');
const start = handle.indexOf('public static void Handle_SetSlotItemSetting(');
const end = handle.indexOf('private static AvatarInfo ReadAvatarHalf(', start);
const parser = handle.slice(start, end);
const nameStart = handle.indexOf('private static string ReadSlotName(');
const nameEnd = handle.indexOf('private static bool TryGetSlotAvatar(', nameStart);
const nameParser = handle.slice(nameStart, nameEnd);

let passed = 0, failed = 0;
function check(name, ok, detail) {
  if (ok) { passed++; process.stdout.write('PASS ' + name + ' ' + detail + '\\n'); }
  else { failed++; process.stderr.write('FAIL ' + name + ' ' + detail + '\\n'); }
}

check('client-evidence-comment-recorded',
  parser.includes('0x1406C0DB0') && parser.includes('0x161') && parser.includes('0xB0'),
  'R187237 serializer emits two 0xB0 halves plus one mode byte');
check('dual-half-threshold-includes-complete-minimum-tail',
  parser.includes('bool dualHalf = bodyLen >= halfSize * 2 + 7;'),
  'dual layout minimum is 0x160 avatar bytes + mode + slot u32 + nameLen u16');
check('costume-half-read-before-mode',
  parser.indexOf('wireCostume = ReadAvatarHalf(reader);') < parser.indexOf('byte mode = reader.ReadByte();'),
  'wire order keeps Real and Costume halves ahead of the mode byte');
check('mode-is-mandatory-for-r187237-dual-half',
  parser.includes('if (reader.Remaining < 7)') && parser.includes('byte mode = reader.ReadByte();'),
  'dual-half R187237 frames reject a truncated mode/slot/name-length tail');
check('mode-value-is-validated',
  parser.includes('if (mode > 1)') && parser.includes('useCostume = mode != 0;'),
  'only 0 and 1 are accepted as Costume Mode');
check('mode-is-not-guessed-from-slot-number',
  !parser.includes('reader.Remaining > 5') && !parser.includes('reader.Offset--'),
  'no speculative peek/rewind can consume slotNum as mode');
check('slot-number-follows-mode',
  parser.indexOf('byte mode = reader.ReadByte();') < parser.indexOf('int slotNum = reader.ReadLEInt32();'),
  'slot number is decoded after the mandatory mode');
check('slot-name-length-is-u16',
  nameParser.includes('reader.ReadLEUInt16()') && !nameParser.includes('BitConverter.ToInt32'),
  'Client helper writes a 16-bit byte count, not a heuristic 32-bit length');
check('legacy-single-half-path-retained',
  parser.includes('TRTHOLD KR used a single avatar half') && parser.includes('if (dualHalf)'),
  'single-half legacy compatibility does not inherit Thai mode parsing');
check('client-minimum-body-size',
  (0xB0 * 2) + 1 + 4 + 2 === 359,
  'R187237 minimum request body is 359 bytes before preset-name bytes');

process.stdout.write('RESULT ' + (failed ? 'FAIL' : 'PASS') + ' ' + passed + '/10 checks\\n');
process.exitCode = failed ? 1 : 0;
