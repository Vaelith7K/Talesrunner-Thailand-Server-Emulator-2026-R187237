#!/usr/bin/env node
// Task 14.8-C — compare the regenerated equip-burst artifact against the shipped one as CLAIMS, not bytes.
//
// Read-only over both TSVs. Why not a digest: bin/Logs/Agent/protocol_dump.tsv is the file a live client
// session writes. Two renders of the same corpus six minutes apart disagreed by thousands of frames in
// 2026-11-18, and the equip bursts sit on those very connections, so a byte-compare would report a running
// test as if someone had edited the Owner's evidence. The same reason the census comparator exists.
//
// What IS demanded, per burst key (dump file, connection, item):
//   - a burst measured in a dump file that still exists must still be measurable now;
//   - counts may only grow with the corpus, never shrink;
//   - an answered refusal burst keeps answering isOn=0 and its session still ends within 5 frames;
//   - an unanswered burst is still exactly 7 requests and 0 answers — the client's own retry cap;
//   - no burst grows a new answer shape (result/OnOffType/Position triple);
//   - the success control still answers isOn=1 and nothing else.
// A dump file that has rotated out of the tree is reported ROTATED and skipped: the shipped artifact is then
// the only surviving record of that boot, and that is the truth about the instrument, not a red suite.
'use strict';
const fs = require('fs');
const path = require('path');

const [shippedPath, reproPath] = process.argv.slice(2);
if (!shippedPath || !reproPath) {
  console.error('usage: node tools/check_equip_burst_reproduction.js <shipped.tsv> <reproduced.tsv>');
  process.exit(2);
}

function load(p) {
  const lines = fs
    .readFileSync(p, 'utf8')
    .split('\n')
    .filter((l) => l.trim() && !l.startsWith('#'));
  const hdr = lines[0].split('\t');
  const map = new Map();
  for (const l of lines.slice(1)) {
    const f = l.split('\t');
    const row = {};
    hdr.forEach((h, i) => (row[h] = f[i]));
    map.set(`${row.dump_file}|${row.connection_id}|${row.item_desc_num}`, row);
  }
  return { map };
}

const shipped = load(shippedPath);
const repro = load(reproPath);
// Which dump files are still measurable is a question about the capture directory, not about where the two
// TSVs live.
const dumpDir = process.argv[4] || path.resolve(__dirname, '../bin/Logs/Agent');
let failures = 0;
const bad = (msg) => {
  console.log(`FAIL ${msg}`);
  failures++;
};
const ok = (msg) => console.log(`PASS ${msg}`);
const N = (v) => Number(v || 0);

let rotated = 0;
for (const [key, s] of shipped.map) {
  const [file, conn, item] = key.split('|');
  if (!fs.existsSync(path.join(dumpDir, file))) {
    rotated++;
    console.log(`ROTATED ${file} is no longer under bin/Logs/Agent; burst ${conn}/${item} stays a frozen claim only`);
    continue;
  }
  const r = repro.map.get(key);
  if (!r) {
    bad(`${key}: ${file} is still on disk but the generator no longer measures this burst`);
    continue;
  }
  if (N(r.equip_requests) < N(s.equip_requests) || N(r.equip_acks) < N(s.equip_acks)) {
    bad(`${key}: counts went backwards (${s.equip_requests}req/${s.equip_acks}ack -> ${r.equip_requests}req/${r.equip_acks}ack)`);
    continue;
  }
  const sShapes = new Set((s.ack_result_onofftype_position || '').split(',').filter(Boolean).map((x) => x.split(':')[0]));
  const rShapes = new Set((r.ack_result_onofftype_position || '').split(',').filter(Boolean).map((x) => x.split(':')[0]));
  const extra = [...rShapes].filter((x) => !sShapes.has(x));
  if (extra.length) {
    bad(`${key}: the server now answers with a shape this increment never measured: ${extra.join(', ')} (was ${[...sShapes].join(', ')})`);
  }
  if (N(s.equip_acks) === 0) {
    if (N(r.equip_requests) !== 7 || N(r.equip_acks) !== 0) {
      bad(
        `${key}: the unanswered burst is no longer 7 requests / 0 answers ` +
          `(now ${r.equip_requests}req/${r.equip_acks}ack) — the retry cap claim needs re-measuring`
      );
      continue;
    }
    if (N(r.frames_on_connection_after_last_request) < 100) {
      bad(`${key}: an unanswered burst that gave up at 7 requests now ends after only ${r.frames_on_connection_after_last_request} further frames`);
      continue;
    }
  } else if (item === '58018') {
    if (N(r.acks_isOn1) !== 0) {
      bad(`${key}: a refused equip is now answered isOn=1 for ${r.acks_isOn1} answer(s) — that is a fake success, not a refusal`);
      continue;
    }
    if (N(r.frames_on_connection_after_last_request) > 5) {
      bad(`${key}: an answered-refusal session now survives ${r.frames_on_connection_after_last_request} frames past the last request, unlike the measured loop`);
      continue;
    }
  } else if (N(r.acks_isOn1) !== N(r.equip_acks)) {
    bad(`${key}: the success control no longer answers isOn=1 on every ack (${r.acks_isOn1}/${r.equip_acks})`);
    continue;
  }
  ok(`${key} ${s.equip_requests}req/${s.equip_acks}ack -> ${r.equip_requests}req/${r.equip_acks}ack, tail ${r.frames_on_connection_after_last_request}`);
}

for (const key of repro.map.keys()) {
  if (!shipped.map.has(key)) console.log(`NOTE ${key} is a burst the shipped artifact has never recorded (corpus growth)`);
}

console.log(
  `\n${failures === 0 ? 'EQUIP BURST CLAIMS: OK' : `EQUIP BURST CLAIMS: ${failures} FAILED`} ` +
    `(${shipped.map.size} shipped bursts, ${repro.map.size} re-measured, ${rotated} dump file(s) rotated away)`
);
process.exit(failures === 0 ? 0 : 1);
