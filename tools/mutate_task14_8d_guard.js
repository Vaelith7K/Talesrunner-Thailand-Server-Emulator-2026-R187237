#!/usr/bin/env node
// Task 14.8-D — build a mutated copy of MyRoomHandle.cs so the guard checker can be shown to bite.
//
// Nothing here touches the real tree: the one file is copied into <out-dir> under the same relative path and
// only the copy is edited. tools/run_task14_8d_equip_slot_acceptance.sh feeds the copy back into
// tools/check_task14_8d_guard.js --tree=<out-dir> and demands a failure with the check that names it.
//
// G1 restores the inherited clamp: the branch keeps its warning and then sets count = maxPairs, which is what
//    the shipped code did and what made the reader walk 21 four-byte groups across bytes that hold 10 eight-byte
//    records. This is the edit a developer makes to "stop the refusal noise".
// G2 deletes the guard branch outright, leaving the reader trusting any int32 it lands on.
// G3 keeps the branch and the log but drops the return, i.e. "warn and carry on" -- the half-fix that looks
//    defensive in the log and behaves exactly like the shipped bug.
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const out = path.resolve(process.argv[2]);
const mode = process.argv[3];
const rel = 'AgentServer/AgentServer.Packet/MyRoomHandle.cs';
if (!mode || !['G1', 'G2', 'G3'].includes(mode)) {
  console.error('usage: node tools/mutate_task14_8d_guard.js <out-dir> <G1|G2|G3>');
  process.exit(2);
}
fs.mkdirSync(path.dirname(path.join(out, rel)), { recursive: true });
fs.copyFileSync(path.join(ROOT, rel), path.join(out, rel));

const file = path.join(out, rel);
const text = fs.readFileSync(file, 'utf8');
const GUARD = 'if (count < 0 || count > maxPairs)';
const at = text.indexOf(GUARD);
if (at < 0) throw new Error('guard anchor not found in the shipped file');

// The guard branch as a balanced { ... } slice, so the edits are anchored on real structure rather than on
// line numbers that move whenever a comment changes.
function branchSlice(src, start) {
  let depth = 0;
  let seen = false;
  for (let i = start; i < src.length; i++) {
    if (src[i] === '{') {
      depth++;
      seen = true;
    } else if (src[i] === '}') {
      depth--;
      if (seen && depth === 0) return { from: start, to: i + 1, body: src.slice(start, i + 1) };
    }
  }
  throw new Error('unbalanced guard branch');
}
const branch = branchSlice(text, at);

if (mode === 'G1') {
  const retIdx = branch.body.lastIndexOf('return;');
  if (retIdx < 0) throw new Error('G1: no return in the guard branch');
  const edited = branch.body.slice(0, retIdx) + 'count = maxPairs;' + branch.body.slice(retIdx + 'return;'.length);
  fs.writeFileSync(file, text.slice(0, at) + edited + text.slice(branch.to));
} else if (mode === 'G2') {
  fs.writeFileSync(file, text.slice(0, at) + text.slice(branch.to));
} else {
  const retIdx = branch.body.lastIndexOf('return;');
  if (retIdx < 0) throw new Error('G3: no return in the guard branch');
  const edited = branch.body.slice(0, retIdx) + branch.body.slice(retIdx + 'return;'.length);
  fs.writeFileSync(file, text.slice(0, at) + edited + text.slice(branch.to));
}
console.log(`built ${mode} in ${out}`);
