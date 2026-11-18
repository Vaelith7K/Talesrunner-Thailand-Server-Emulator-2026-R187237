#!/usr/bin/env node
// Task 14.8-D — read the shipped SaveCharSetting pair reader and demand that it fails closed.
//
// This increment's whole production change is six lines inside
// AgentServer/AgentServer.Packet/MyRoomHandle.cs:ReadCharSettingPartPairs. A change that consists of refusing
// to read is the easiest change in the world to undo by accident: the refusal looks like a regression to anyone
// who reads the file without the measurements, and the "obvious" repair is to clamp the count and carry on,
// which is exactly the behaviour that fabricated 1,706 (slot, kind) pairs out of the Owner's bytes. So the
// checks here are written to be tripped by that edit, and tools/run_task14_8d_equip_slot_acceptance.sh runs
// them against three mutated copies of the file.
//
// Read-only: this script never writes to the tree, never builds, never starts a server, and never opens a
// database, a socket or a client. Pass --tree=<dir> to point it at a copy (the mutation controls do).
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(process.argv.find((a) => a.startsWith('--tree=')) ? process.argv.find((a) => a.startsWith('--tree=')).slice(7) : path.resolve(__dirname, '..'));
const rel = 'AgentServer/AgentServer.Packet/MyRoomHandle.cs';
const text = fs.readFileSync(path.join(ROOT, rel), 'utf8');

let failures = 0;
const results = [];
function check(id, pass, msg) {
  results.push([id, pass, msg]);
  if (!pass) failures++;
}

// The method body, cut out so a comment elsewhere in a 3,000-line file cannot satisfy a check.
function methodBody(src, start, name) {
  const at = src.indexOf(start);
  if (at < 0) throw new Error(`anchor not found: ${name}`);
  let depth = 0;
  let seen = false;
  for (let i = at; i < src.length; i++) {
    if (src[i] === '{') {
      depth++;
      seen = true;
    } else if (src[i] === '}') {
      depth--;
      if (seen && depth === 0) return src.slice(at, i + 1);
    }
  }
  throw new Error(`unbalanced body: ${name}`);
}

const reader = methodBody(text, 'private static void ReadCharSettingPartPairs(', 'ReadCharSettingPartPairs');
const guardAt = reader.indexOf('if (count < 0 || count > maxPairs)');
const maxPairsLine = /int\s+maxPairs\s*=\s*reader\.Remaining\s*\/\s*4\s*;/.test(reader);

check('DG1', guardAt >= 0 && maxPairsLine,
  'the reader compares the declared count against a capacity computed from the bytes actually left (reader.Remaining / 4)');

// The branch the guard takes must end the method, not fall through into the loop.
let returnsInsideGuard = false;
if (guardAt >= 0) {
  const branch = methodBody(reader.slice(guardAt), 'if (count < 0', 'guard branch');
  returnsInsideGuard = /\breturn\s*;/.test(branch);
}
check('DG2', returnsInsideGuard,
  'the refusal branch returns; a warning that is logged and then walked past is not a refusal');

check('DG3', !/count\s*=\s*(maxPairs|reader\.Remaining)/.test(reader),
  'the declared count is never clamped to the capacity -- the clamp is the inherited behaviour that cut across record boundaries');

check('DG4', /layout not understood declared=\{0\} bytesLeft=\{1\} capacity=\{2\}/.test(reader),
  'the refusal names the declared count, the bytes actually left and the capacity derived from them, so a live boot is diagnosed from three numbers that already prove or disprove the layout claim');

check('DG5', /for\s*\(int i = 0; i < count; i\+\+\)[\s\S]{0,200}?if\s*\(reader\.Remaining < 4\)[\s\S]{0,60}?\bbreak\s*;/.test(reader),
  'the walk still bounds itself per iteration, so the guard is not the only thing standing between a short frame and an over-read');

// The separation the Owner asked for: two calls, two halves, two dictionaries, no crossing.
const callSites = [...text.matchAll(/ReadCharSettingPartPairs\(reader,\s*advancedAvatarInfo2\.(m_realAvatarInfo|m_costumeAvatarInfo),\s*(dictionary2?)\)/g)];
check('DG6', callSites.length === 2
  && callSites[0][1] === 'm_realAvatarInfo' && callSites[0][2] === 'dictionary'
  && callSites[1][1] === 'm_costumeAvatarInfo' && callSites[1][2] === 'dictionary2',
  `the Avatar half and the Costume half are still read by separate calls into separate stores and separate maps (${callSites.map((c) => c[1] + '->' + c[2]).join(', ') || 'none'})`);

// The refusal must be printable on a live boot. Increment 9J is a preserved Owner-approved gate: no log call in
// AgentServer may convert a client buffer to text unless it first asks CaptureRedactionPolicy, and the shipped
// handlers ask it nowhere -- the two gated network-layer sinks are the only byte-to-text sites in the tree. A
// guard that hex-dumped the tail would have gone red on that gate, which is exactly what happened when the
// first version of this refusal did. The bytes are still recoverable, from the capture instrument's own record.
check('DG7', /body=not-logged/.test(reader)
  && !/BitConverter\.ToString\(|ByteArrayToString\(/.test(text),
  `the refusal states the body was withheld, and the whole handler file carries ${
    (text.match(/BitConverter\.ToString\(|ByteArrayToString\(/g) || []).length
  } byte-to-text sink(s), so it cannot become the leak the 9J audit exists to prevent`);

for (const [id, pass, msg] of results) {
  console.log(`${pass ? 'PASS' : 'FAIL'} ${id} -- ${msg}`);
}
console.log(`\n${failures === 0 ? 'GUARD FAIL-CLOSED: OK' : `GUARD FAIL-CLOSED: ${failures} FAILED`} (${rel} as read from ${ROOT})`);
process.exit(failures === 0 ? 0 : 1);
