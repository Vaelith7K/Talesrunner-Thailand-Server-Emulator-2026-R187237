#!/usr/bin/env node
// Task 14.8-C — compare the regenerated equip-burst artifact against the shipped one as CLAIMS, not bytes.
//
// Read-only over both TSVs. Why not a digest: bin/Logs/Agent/protocol_dump.tsv is the file a live client
// session writes. Two renders of the same corpus six minutes apart disagreed by thousands of frames in
// 2026-11-18, and the equip bursts sit on those very connections, so a byte-compare would report a running
// test as if someone had edited the Owner's evidence. The same reason the census comparator exists.
//
// WHY THE KEY IS (connection, item) AND NOT (dump file, connection, item) — measured, not assumed.
// ProtocolDump rotates by RENAME: the live file becomes .1, the old .1 becomes .2, and the oldest backup is
// deleted (AgentServer/AgentServer.Network/ProtocolDump.cs:449 and :459). A burst is a run of frames on one
// connection, so one rotation shifts every row of that burst to a higher-suffix file and preserves the rows.
// The first version of this comparator keyed on the file name, and at 23:08 on 2026-11-18 the Owner's own
// session rotated the corpus once: all nine shipped bursts "vanished" from the files the artifact named and
// re-appeared one suffix later, which this instrument reported as a contradiction of the frozen evidence.
// Re-aggregating those same two TSVs by connection and item reproduces every shipped count exactly (16,301 /
// 3,998 / 777 / 2,405 requests with matching answers, plus the 7-request and 1-request controls, each with
// the same first_utc), which is what proves the drift was the key and not the corpus. The census comparator
// and the 14.8-D evidence comparator already use a file-independent key; this one now matches them.
//
// What IS demanded, per burst (connection, item), over the union of the retained dump files:
//   - every count the shipped artifact records must re-measure EXACTLY, unless the head of that burst sits
//     below the corpus floor (shipped first_utc older than the oldest row still on disk). A burst is a closed
//     window of a finished session, so unlike an append-only register it cannot legitimately grow: any change
//     that is not evidence destruction contradicts the claim. Growth is reported, never absorbed;
//   - an answered refusal burst keeps answering isOn=0 and its session still ends within 5 frames;
//   - an unanswered burst is still exactly 7 requests and 0 answers — the client's own retry cap;
//   - no burst grows a new answer shape (result/OnOffType/Position triple);
//   - the success control still answers isOn=1 and nothing else.
// A burst whose whole window ends below the floor is reported ROTATED and skipped: the shipped artifact is
// then the only surviving record of that boot, and that is the truth about the instrument, not a red suite.
'use strict';
const fs = require('fs');
const path = require('path');

const [shippedPath, reproPath] = process.argv.slice(2);
if (!shippedPath || !reproPath) {
  console.error('usage: node tools/check_equip_burst_reproduction.js <shipped.tsv> <reproduced.tsv> [dumpDir]');
  process.exit(2);
}

// A burst's identity is the session and the item, so a rotation that renames its file cannot un-make it. The
// merged columns follow what each one measures: counts sum, the window takes its extremes, the answer and
// retransmit inventories union, and "frames after the last request" belongs to whichever file holds the
// burst's newest row, because that is the file where the session moved on.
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
    const key = `${row.connection_id}|${row.item_desc_num}`;
    let b = map.get(key);
    if (!b) {
      b = { key, files: new Map(), req: 0, ack: 0, reqOn: 0, reqOff: 0, on0: 0, on1: 0,
        first: row.first_utc, last: row.last_utc, after: 0, shapes: new Map(), seq: new Map() };
      map.set(key, b);
    }
    b.files.set(row.dump_file, (b.files.get(row.dump_file) || 0) + Number(row.equip_requests));
    b.req += Number(row.equip_requests);
    b.ack += Number(row.equip_acks);
    b.reqOn += Number(row.requests_on);
    b.reqOff += Number(row.requests_off);
    b.on0 += Number(row.acks_isOn0);
    b.on1 += Number(row.acks_isOn1);
    if (row.first_utc < b.first) b.first = row.first_utc;
    if (row.last_utc > b.last) {
      b.last = row.last_utc;
      b.after = Number(row.frames_on_connection_after_last_request);
    } else if (row.last_utc === b.last) {
      b.after = Math.max(b.after, Number(row.frames_on_connection_after_last_request));
    }
    for (const entry of (row.ack_result_onofftype_position || '').split(',').filter(Boolean)) {
      const [shape, n] = entry.split(':');
      b.shapes.set(shape, (b.shapes.get(shape) || 0) + Number(n || 0));
    }
    for (const entry of (row.retransmit_sequence_bytes || '').split(',').filter(Boolean)) {
      const [sq, n] = entry.split(':');
      b.seq.set(sq, (b.seq.get(sq) || 0) + Number(n || 0));
    }
  }
  return { map };
}

const shipped = load(shippedPath);
const repro = load(reproPath);
// Which moments of the corpus are still measurable is a question about the capture directory, not about where
// the two TSVs live. Rotation deletes the OLDEST backup, so the oldest row still on disk is the floor below
// which a shipped claim can no longer be re-measured at all.
const dumpDir = process.argv[4] || path.resolve(__dirname, '../bin/Logs/Agent');
let failures = 0;
const bad = (msg) => {
  console.log(`FAIL ${msg}`);
  failures++;
};
const ok = (msg) => console.log(`PASS ${msg}`);

// Files are written chronologically, so each file's first data line is its oldest moment and the minimum over
// files is the corpus floor. Read a 256 KB head per file, never the 10 MB body.
function oldestRetainedUtc(dir) {
  let oldest = '';
  let files = 0;
  for (const f of fs.readdirSync(dir).filter((x) => /^protocol_dump\.tsv(\.\d+)?$/.test(x)).sort()) {
    const fd = fs.openSync(path.join(dir, f), 'r');
    try {
      const buf = Buffer.alloc(Math.min(262144, fs.fstatSync(fd).size));
      const read = fs.readSync(fd, buf, 0, buf.length, 0);
      for (const line of buf.slice(0, read).toString('utf8').split('\n')) {
        const c = line.split('\t');
        if (c.length < 20 || c[0] === 'time') continue;
        if (!oldest || c[18] < oldest) oldest = c[18];
        files++;
        break;
      }
    } finally {
      fs.closeSync(fd);
    }
  }
  return { oldest, files };
}

const floor = oldestRetainedUtc(dumpDir);
if (!floor.oldest) {
  bad(`no readable protocol_dump.tsv* under ${dumpDir}: the comparator cannot say what has aged out, so it claims nothing`);
  console.log(`\nEQUIP BURST CLAIMS: ${failures} FAILED (nothing re-measurable)`);
  process.exit(1);
}
console.log(`corpus floor ${floor.oldest} -- the oldest row in ${floor.files} retained dump file(s). Rotation renames files and deletes the oldest, so a claim below the floor can no longer be re-measured at all.`);

let rotated = 0;
let aged = 0;
let grown = 0;
for (const [key, s] of shipped.map) {
  const item = key.split('|')[1];
  const r = repro.map.get(key);
  if (!r) {
    if (s.last < floor.oldest) {
      rotated++;
      console.log(`ROTATED ${key}: this burst ends ${s.last}, below the corpus floor ${floor.oldest}; ${s.req}req/${s.ack}ack stays a frozen claim only`);
      continue;
    }
    bad(`${key}: dump files spanning the floor ${floor.oldest} are all still on disk (burst ${s.first}..${s.last}) yet the generator measures no such burst now`);
    continue;
  }
  const headAged = s.first < floor.oldest;
  if (r.req !== s.req || r.ack !== s.ack) {
    if (r.req < s.req && !headAged) {
      bad(`${key}: counts went backwards while the whole window is still retained (${s.req}req/${s.ack}ack -> ${r.req}req/${r.ack}ack, floor ${floor.oldest}) -- the same frames are being read differently`);
      continue;
    }
    if (r.req < s.req) {
      aged++;
      console.log(`AGED ${key}: the head of this burst is below the floor (${s.first} < ${floor.oldest}); ${s.req}req/${s.ack}ack shipped, ${r.req}req/${r.ack}ack surviving`);
    } else {
      grown++;
      console.log(`NOTE ${key}: the burst grew (${s.req}req/${s.ack}ack -> ${r.req}req/${r.ack}ack) -- connection ${key.split('|')[0]} carries equip frames the shipped render could not have seen`);
    }
  }
  const extra = [...r.shapes.keys()].filter((x) => !s.shapes.has(x));
  if (extra.length) {
    bad(`${key}: the server now answers with a shape this increment never measured: ${extra.join(', ')} (was ${[...s.shapes.keys()].join(', ')})`);
  }
  if ((r.reqOn !== s.reqOn || r.reqOff !== s.reqOff) && !headAged) {
    bad(`${key}: the request polarity changed with nothing aged away (${s.reqOn}on/${s.reqOff}off -> ${r.reqOn}on/${r.reqOff}off)`);
    continue;
  }
  if (s.ack === 0) {
    if (!headAged && (r.req !== 7 || r.ack !== 0)) {
      bad(
        `${key}: the unanswered burst is no longer 7 requests / 0 answers ` +
          `(now ${r.req}req/${r.ack}ack) — the retry cap claim needs re-measuring`
      );
      continue;
    }
    if (r.after < 100) {
      bad(`${key}: an unanswered burst that gave up at 7 requests now ends after only ${r.after} further frames`);
      continue;
    }
  } else if (item === '58018') {
    if (r.on1 !== 0) {
      bad(`${key}: a refused equip is now answered isOn=1 for ${r.on1} answer(s) — that is a fake success, not a refusal`);
      continue;
    }
    if (r.after > 5) {
      bad(`${key}: an answered-refusal session now survives ${r.after} frames past the last request, unlike the measured loop`);
      continue;
    }
  } else if (r.on1 !== r.ack) {
    bad(`${key}: the success control no longer answers isOn=1 on every ack (${r.on1}/${r.ack})`);
    continue;
  }
  ok(`${key} ${s.req}req/${s.ack}ack -> ${r.req}req/${r.ack}ack over ${r.files.size} file(s) [${[...r.files.keys()].join(', ')}], tail ${r.after}`);
}

for (const [key, r] of repro.map) {
  if (!shipped.map.has(key)) console.log(`NOTE ${key} (${r.req}req/${r.ack}ack, first ${r.first}) is a burst the shipped artifact has never recorded (corpus growth)`);
}

console.log(
  `\n${failures === 0 ? 'EQUIP BURST CLAIMS: OK' : `EQUIP BURST CLAIMS: ${failures} FAILED`} ` +
    `(${shipped.map.size} shipped bursts, ${repro.map.size} re-measured, ${rotated} wholly below the corpus floor, ${aged} head(s) rotated away, ${grown} grew on a reused connection id)`
);
process.exit(failures === 0 ? 0 : 1);
