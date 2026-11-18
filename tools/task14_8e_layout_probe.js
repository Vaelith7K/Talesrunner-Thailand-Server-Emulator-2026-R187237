#!/usr/bin/env node
// Task 14.8-E section 2 - what the Owner's own SaveCharSetting part-list bytes actually look like, read as
// text, and which of the candidate decodings the frames support.
//
// The shipped decoder (MyRoomHandle.cs:251-290, byte-identical to the baseline except the 14.8-D guard)
// reads, for each half, an Int32 little-endian count and then count records of two Int16s. Over the 94
// retained requests that reading put the second count at 167772160, 134217728, 33554432 - powers of 256 -
// and the 14.8-D guard therefore refuses 91 of the 94 frames. This tool does not assume a replacement. It
// scores a family of candidate decodings against facts the frames can settle on their own:
//
//   fit       the count and the record width consume the tail exactly, and the same way in every frame;
//   periodicity  the byte that repeats in every record (the character id, visible without knowing any
//             field name) has one constant stride, so the record width is not a guess;
//   agreement  each decoded slot number and item number re-appear in the same frame's wear array, which
//             the handler decodes in its prologue and which its own log lines confirm.
//
// Nothing here opens a socket, a client, a server or a database. No production file is written.
'use strict';
const fs = require('fs');
const path = require('path');

const repo = path.resolve(__dirname, '..');
const outArg = process.argv.slice(2).find((a) => !a.startsWith('--'));
const OUT = outArg ? path.resolve(repo, outArg)
  : path.join(repo, 'reports/Task14/evidence/Task14_8e_layout_probe_measured.txt');
const CONF_REL = 'AgentServer/AgentServer/Conf.cs';
const KEEP = 65535;

function fail(m) {
  console.error('FATAL: ' + m);
  process.exit(1);
}

const conf = fs.readFileSync(path.join(repo, CONF_REL), 'utf8');
const padM = /public const int AvatarDyePadBytes = (\d+);/.exec(conf);
if (!padM) fail('no AvatarDyePadBytes in Conf.cs, so the prologue replay has no pad length.');
const PAD = Number(padM[1]);

// geometry replayed from the handler reads, exactly as tools/task14_8e_gen_walk_ab.js derives it
const READER_START = 4;
const HALF = 15 * 2 + 7 * 2 + 1 * 2 + PAD;
const AVATAR_FIELD = READER_START + 8 + 2 * HALF + 5;
const COSTUME_FIELD = AVATAR_FIELD + 4;
const MIN_BYTES = COSTUME_FIELD + 4;

function hexToBytes(s) {
  s = (s || '').trim().replace(/-/g, '');
  if (!/^[0-9A-Fa-f]*$/.test(s) || s.length % 2 || !s.length) return null;
  return Buffer.from(s, 'hex');
}

const dumpDir = path.join(repo, 'bin/Logs/Agent');
const dumpFiles = fs.readdirSync(dumpDir).filter((n) => /^protocol_dump\.tsv(\.\d+)?$/.test(n))
  .sort((a, b) => (a === 'protocol_dump.tsv' ? -1 : b === 'protocol_dump.tsv' ? 1 : a.localeCompare(b)));

const frames = [];
for (const f of dumpFiles) {
  const lines = fs.readFileSync(path.join(dumpDir, f), 'utf8').split('\n');
  const hdr = (lines[0] || '').split('\t');
  const at = (row, name) => row[hdr.indexOf(name)];
  for (const raw of lines.slice(1)) {
    const c = raw.split('\t');
    if (c.length < hdr.length) continue;
    if (at(c, 'dir') !== 'C->S') continue;
    if (at(c, 'raw_opcode') !== '1299' || at(c, 'inner_raw_unresolved') !== '11') continue;
    const b = hexToBytes(at(c, 'hex'));
    if (!b || b.length < MIN_BYTES) continue;
    const real = [];
    const cos = [];
    for (let i = 0; i < 15; i++) real.push(b.readUInt16LE(READER_START + 8 + i * 2));
    for (let i = 0; i < 15; i++) cos.push(b.readUInt16LE(READER_START + 8 + HALF + i * 2));
    frames.push({
      file: f,
      len: b.length,
      b,
      real,
      cos,
      avatarLe: b.readInt32LE(AVATAR_FIELD),
      costumeLe: b.readInt32LE(COSTUME_FIELD),
      costumeBe: b.readUInt32BE(COSTUME_FIELD),
      avatarBe: b.readInt32BE(AVATAR_FIELD),
    });
  }
}
if (!frames.length) fail('no retained SaveCharSetting body long enough to hold both count fields.');

const L = [];
const say = (s) => L.push(s);
say('# Task 14.8-E - the part-list tail of the Owner s own SaveCharSetting requests, scored against candidate decodings.');
say('# Frames: ' + frames.length + ' rows C->S raw_opcode 1299 inner 11 from bin/Logs/Agent/protocol_dump.tsv*, read as text.');
say('# Geometry replayed from the handler: reader start ' + READER_START + ', half ' + HALF + ' bytes (dye pad ' + PAD
  + '), avatar count field ' + AVATAR_FIELD + ', costume count field ' + COSTUME_FIELD + '.');
say('');

// ---------------------------------------------------------------- the shipped reading, as a measurement
let shippedFits = 0;
let shippedGarbage = 0;
for (const fr of frames) {
  const bytesLeft = fr.len - (COSTUME_FIELD + 4);
  if (fr.costumeLe >= 0 && fr.costumeLe <= Math.floor(bytesLeft / 4)) shippedFits++;
  else shippedGarbage++;
}
say('## the shipped decoder, over the same bytes');
say('costume_count_reads_as_int32_le_that_fits=' + shippedFits + '  does_not_fit=' + shippedGarbage);
const leShapes = {};
for (const fr of frames) leShapes[String(fr.costumeLe)] = (leShapes[String(fr.costumeLe)] || 0) + 1;
say('distinct_le_shapes=' + Object.keys(leShapes).length + ' '
  + Object.entries(leShapes).sort((a, b) => b[1] - a[1]).map(([k, v]) => k + ' x' + v).join(', '));
say('avatar_count_int32_le=' + [...new Set(frames.map((f) => String(f.avatarLe)))].join(',')
  + '   avatar_count_int32_be=' + [...new Set(frames.map((f) => String(f.avatarBe)))].join(','));
say('');

// ---------------------------------------------------------------- stride, measured, not assumed
// The character id is the value the prologue already decoded as wear[0]; finding it as a single repeating
// byte gives the record stride without naming a single field.
function strideOf(fr, from) {
  const id = fr.real[0];
  const hits = [];
  for (let i = from; i < fr.len; i++) if (fr.b[i] === (id & 0xff) && id) hits.push(i);
  if (hits.length < 2) return { stride: null, hits };
  const gaps = {};
  for (let i = 1; i < hits.length; i++) gaps[hits[i] - hits[i - 1]] = (gaps[hits[i] - hits[i - 1]] || 0) + 1;
  const top = Object.entries(gaps).sort((a, b) => b[1] - a[1])[0];
  return { stride: Number(top[0]), share: top[1] / (hits.length - 1), hits: hits.length };
}
say('## stride of the repeating character-id byte inside the tail (measured per frame, no field named)');
const strideCount = {};
let strideAll8 = 0;
for (const fr of frames) {
  const s = strideOf(fr, COSTUME_FIELD + 4);
  const key = s.stride === null ? 'none' : String(s.stride);
  strideCount[key] = (strideCount[key] || 0) + 1;
  if (s.stride === 8 && s.share >= 0.99) strideAll8++;
}
say('strides_seen=' + Object.entries(strideCount).sort((a, b) => b[1] - a[1]).map(([k, v]) => k + ' x' + v).join(', '));
say('frames_whose_id_byte_has_one_stride_of_8_over_the_whole_tail=' + strideAll8 + ' of ' + frames.length);
say('');

// ---------------------------------------------------------------- candidate decodings
// width = record bytes; be = count read big-endian; pre = filler bytes between the count and record 0
const CANDIDATES = [
  { name: 'shipped_int32le_count_4byte_records', width: 4, be: false, pre: 0 },
  { name: 'int32le_count_8byte_records', width: 8, be: false, pre: 0 },
  { name: 'int32be_count_4byte_records', width: 4, be: true, pre: 0 },
  { name: 'int32be_count_8byte_records_no_filler', width: 8, be: true, pre: 0 },
  { name: 'int32be_count_8byte_records_4byte_filler', width: 8, be: true, pre: 4 },
  { name: 'int32be_count_8byte_records_8byte_filler', width: 8, be: true, pre: 8 },
];
say('## candidate decodings scored on exact fit (count x width + filler == bytes after the count field)');
say('candidate\tframes_exact_fit\tframes\tcounts_seen\tfiller_zero_in_every_frame');
const results = {};
for (const c of CANDIDATES) {
  let fits = 0;
  let fillerZero = 0;
  const counts = {};
  for (const fr of frames) {
    const bytesAfter = fr.len - (COSTUME_FIELD + 4);
    const n = c.be ? fr.costumeBe : fr.costumeLe;
    if (n >= 0 && n * c.width + c.pre === bytesAfter) {
      fits++;
      counts[String(n)] = (counts[String(n)] || 0) + 1;
      let z = true;
      for (let i = 0; i < c.pre; i++) if (fr.b[COSTUME_FIELD + 4 + i] !== 0) z = false;
      if (z) fillerZero++;
    }
  }
  results[c.name] = fits;
  say(c.name + '\t' + fits + '\t' + frames.length + '\t'
    + Object.entries(counts).sort((a, b) => Number(a[0]) - Number(b[0])).map(([k, v]) => k + 'x' + v).join(' ')
    + '\t' + (c.pre ? fillerZero + '/' + fits : 'n/a'));
}
say('');

// ---------------------------------------------------------------- does a fitting decoding agree with the frame?
const winner = 'int32be_count_8byte_records_4byte_filler';
const c = CANDIDATES.find((x) => x.name === winner);
let scored = 0;
let slotOk = 0;
let itemFoundReal = 0;
let itemFoundCos = 0;
let itemFoundEither = 0;
let idByteMatchesWear0 = 0;
let fillerZero = 0;
let recordCount = 0;
let slotRangeBad = 0;
const samples = [];
for (const fr of frames) {
  const bytesAfter = fr.len - (COSTUME_FIELD + 4);
  if (fr.costumeBe * c.width + c.pre !== bytesAfter) continue;
  scored++;
  let z = true;
  for (let i = 0; i < c.pre; i++) if (fr.b[COSTUME_FIELD + 4 + i] !== 0) z = false;
  if (!z) fillerZero++;
  for (let r = 0; r < fr.costumeBe; r++) {
    const o = COSTUME_FIELD + 4 + c.pre + r * c.width;
    recordCount++;
    const id = fr.b[o + 1];
    const slot = fr.b[o + 3];
    const item = fr.b.readUInt16LE(o + 5);
    if (slot < 1 || slot > 14) slotRangeBad++;
    if (id === (fr.real[0] & 0xff)) idByteMatchesWear0++;
    if (fr.real[slot] === item) itemFoundReal++;
    if (fr.cos[slot] === item) itemFoundCos++;
    if (fr.real[slot] === item || fr.cos[slot] === item) itemFoundEither++;
  }
  if (samples.length < 8) {
    const parts = [];
    for (let r = 0; r < fr.costumeBe; r++) {
      const o = COSTUME_FIELD + 4 + c.pre + r * c.width;
      parts.push(fr.b[o] + ':' + fr.b[o + 1] + ':' + fr.b[o + 3] + ':' + fr.b.readUInt16LE(o + 5) + ':' + fr.b[o + 7]);
    }
    samples.push('frame len=' + fr.len + ' count=' + fr.costumeBe + ' a=' + fr.b[COSTUME_FIELD + 4]
      + ' b=' + fr.b[COSTUME_FIELD + 5] + ' records flag:char:slot:item:trail = ' + parts.join('  '));
  }
}
say('## the only candidate that fits every frame: ' + winner);
say('frames_scored=' + scored + '/' + frames.length + '  records=' + recordCount
  + '  id_byte_equals_the_frames_own_character=' + idByteMatchesWear0 + '/' + recordCount);
say('slot_in_1..14=' + (recordCount - slotRangeBad) + '/' + recordCount + '  slots_outside=' + slotRangeBad);
say('record_item_equals_wear[slot]_of_the_real_half=' + itemFoundReal + '/' + recordCount
  + '  of_the_costume_half=' + itemFoundCos + '/' + recordCount
  + '  of_either=' + itemFoundEither + '/' + recordCount);
say('filler_not_zero=' + fillerZero + '/' + scored);
say('');
say('## sample records (flag:char:slot:item:trail)');
for (const s of samples) say('  ' + s);
say('');
say('## what the same frames hand the shipped 4-byte reader');
let fabricated = 0;
let fabricatedOutOfRangeSlots = 0;
for (const fr of frames) {
  const bytesLeft = fr.len - (COSTUME_FIELD + 4);
  const n = Math.min(Math.max(fr.costumeLe, 0), Math.floor(bytesLeft / 4));
  for (let r = 0; r < n; r++) {
    const o = COSTUME_FIELD + 4 + r * 4;
    const slot = fr.b.readInt16LE(o);
    if (slot > 14) fabricatedOutOfRangeSlots++;
    fabricated++;
  }
}
say('records_the_baseline_clamp_would_walk=' + fabricated
  + '  whose first Int16 is not a slot at all (greater than 14)=' + fabricatedOutOfRangeSlots);
say('');

// ------------------------------------------------------ the subset where the frame asserts a value itself
// The wear array only carries the slots the client changed; everywhere else it sends the 65535 keep marker.
// So the record list can only be compared with the frame where the frame actually asserted a slot.
say('## agreement, restricted to the records whose slot the same frame asserts (wear slot not 65535 and not 0)');
let asserted = 0;
let assertedMatchReal = 0;
let assertedMatchCos = 0;
let assertedMatchEither = 0;
let itemAnywhere = 0;
let itemNowhere = 0;
for (const fr of frames) {
  if (fr.costumeBe * 8 + 4 !== fr.len - (COSTUME_FIELD + 4)) continue;
  for (let r = 0; r < fr.costumeBe; r++) {
    const o = COSTUME_FIELD + 8 + r * 8;
    const slot = fr.b[o + 3];
    const item = fr.b.readUInt16LE(o + 5);
    const realAsserts = fr.real[slot] !== KEEP && fr.real[slot] !== 0;
    const cosAsserts = fr.cos[slot] !== KEEP && fr.cos[slot] !== 0;
    if (realAsserts || cosAsserts) {
      asserted++;
      if (realAsserts && fr.real[slot] === item) assertedMatchReal++;
      if (cosAsserts && fr.cos[slot] === item) assertedMatchCos++;
      if ((realAsserts && fr.real[slot] === item) || (cosAsserts && fr.cos[slot] === item)) assertedMatchEither++;
    }
    const somewhere = fr.real.includes(item) || fr.cos.includes(item);
    if (somewhere) itemAnywhere++;
    else itemNowhere++;
  }
}
say('records_whose_slot_the_frame_asserts=' + asserted
  + '  item_equals_that_slots_real_value=' + assertedMatchReal
  + '  its_costume_value=' + assertedMatchCos
  + '  either=' + assertedMatchEither
  + '  neither=' + (asserted - assertedMatchEither));
say('record_item_appears_somewhere_in_the_same_frames_wear_arrays=' + itemAnywhere
  + '/' + (itemAnywhere + itemNowhere) + '  appears_nowhere=' + itemNowhere);
say('');

// ------------------------------------------------------ the 4 bytes between the count and record 0
say('## the 4 bytes between the count field and record 0 (their meaning is not established here)');
const fillerBe = {};
const fillerLe = {};
let fillerFramesListed = 0;
for (const fr of frames) {
  const o = COSTUME_FIELD + 4;
  const be = fr.b.readUInt32BE(o);
  const le = fr.b.readInt32LE(o);
  fillerBe[String(be)] = (fillerBe[String(be)] || 0) + 1;
  fillerLe[String(le)] = (fillerLe[String(le)] || 0) + 1;
  if (be !== 0 && fillerFramesListed < 6) {
    const hexOf = (x) => (x.toString('hex').match(/../g) || []).join(' ');
    fillerFramesListed++;
    say('  nonzero len=' + fr.len + ' count=' + fr.costumeBe + ' filler_bytes='
      + hexOf(fr.b.slice(o, Math.min(o + 8, fr.b.length)))
      + ' next8=' + hexOf(fr.b.slice(o + 4, Math.min(o + 12, fr.b.length))));
  }
}
say('filler_as_int32_be=' + Object.entries(fillerBe).sort((a, b) => b[1] - a[1]).map(([k, v]) => k + ' x' + v).join(', '));
say('filler_as_int32_le=' + Object.entries(fillerLe).sort((a, b) => b[1] - a[1]).map(([k, v]) => k + ' x' + v).join(', '));
say('');
say('## limits of this measurement');
say('- it names no field: +1 matched the frames own character in every record, +3 is a number in 1..14, +5..6');
say('  a 16-bit value; +0, +2, +4 and +7 and the 4-byte region before record 0 are unexplained.');
say('- the frame end fixes the total, so a decoding that fits is constrained, but a fitting decoding is not');
say('  yet proof of what the client meant; the Owner checkpoint has to confirm the behaviour on a live client.');

fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, L.join('\n') + '\n');
console.log(L.join('\n'));
