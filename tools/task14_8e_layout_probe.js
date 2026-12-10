#!/usr/bin/env node
// Task 14.8-E corrected SaveCharSetting wire-layout probe.
//
// The earlier probe read the second count at offset 373. That is three bytes too early:
// the actual LE record count begins at 376. Reading the bytes at 373 as BE happened to
// produce the same integer for zero-prefixed counts, but its alleged 4-byte filler was
// actually the last three bytes of the count plus the final trailing byte. This version
// scores the offsets used by the live handler and by the retained packet bytes directly.
//
// Wire geometry, derived from the handler prologue and verified against complete frames:
//   reader start 4
//   two 176-byte halves
//   reserved LE int32 at 369 (zero in retained frames)
//   3-byte gap
//   record count LE int32 at 376
//   records at 380, stride 8: [realFlag][costumeFlag][character u16 LE][slot u16 LE][kind u16 LE]
//   one trailing byte
//
// Read-only: scans bin/Logs/Agent/protocol_dump.tsv* as text; no DB, socket, Client, or server.
'use strict';
const fs = require('fs');
const path = require('path');

const repo = path.resolve(__dirname, '..');
const outArg = process.argv.slice(2).find((a) => !a.startsWith('--'));
const OUT = outArg ? path.resolve(repo, outArg)
  : path.join(repo, 'reports/Task14/evidence/Task14_8e_layout_probe_corrected_measured.txt');
const PAD = 130;
const KEEP = 65535;
const READER_START = 4;
const HALF = 15 * 2 + 7 * 2 + 2 + PAD;
const RESERVED_COUNT_AT = READER_START + 8 + 2 * HALF + 5; // 369
const RECORD_COUNT_AT = RESERVED_COUNT_AT + 7;             // 376
const RECORDS_AT = RECORD_COUNT_AT + 4;                     // 380
const STRIDE = 8;
const TRAILING = 1;

function fail(message) {
  console.error('FATAL: ' + message);
  process.exit(1);
}
function hexToBytes(value) {
  const s = (value || '').trim().replace(/-/g, '');
  if (!/^[0-9A-Fa-f]+$/.test(s) || (s.length & 1)) return null;
  return Buffer.from(s, 'hex');
}
function readWear(b, start) {
  const result = [];
  for (let i = 0; i < 15; i++) result.push(b.readUInt16LE(start + i * 2));
  return result;
}

const dumpDir = path.join(repo, 'bin/Logs/Agent');
const dumpFiles = fs.readdirSync(dumpDir)
  .filter((name) => /^protocol_dump\.tsv(\.\d+)?$/.test(name))
  .sort((a, b) => (a === 'protocol_dump.tsv' ? -1 : b === 'protocol_dump.tsv' ? 1 : a.localeCompare(b)));

const frames = [];
let scanned = 0;
let noHex = 0;
for (const file of dumpFiles) {
  const lines = fs.readFileSync(path.join(dumpDir, file), 'utf8').split('\n');
  const header = (lines[0] || '').split('\t');
  const at = (row, name) => row[header.indexOf(name)];
  for (const line of lines.slice(1)) {
    const row = line.split('\t');
    if (row.length < header.length) continue;
    if (at(row, 'dir') !== 'C->S') continue;
    if (at(row, 'raw_opcode') !== '1299' || at(row, 'inner_raw_unresolved') !== '11') continue;
    scanned++;
    const b = hexToBytes(at(row, 'hex'));
    if (!b) { noHex++; continue; }
    if (b.length < RECORDS_AT + TRAILING) continue;
    frames.push({
      file,
      time: at(row, 'timestamp_utc') || at(row, 'time') || '',
      connection: at(row, 'connection_id') || '',
      b,
      real: readWear(b, READER_START + 8),
      costume: readWear(b, READER_START + 8 + HALF),
      reservedCount: b.readInt32LE(RESERVED_COUNT_AT),
      recordCount: b.readInt32LE(RECORD_COUNT_AT),
      misalignedLe: b.readInt32LE(RESERVED_COUNT_AT + 4),
      gap: b.slice(RESERVED_COUNT_AT + 4, RECORD_COUNT_AT),
    });
  }
}
if (!frames.length) fail('no complete SaveCharSetting inner-11 body was found in the retained dumps.');

const valid = frames.filter((f) =>
  f.reservedCount === 0 &&
  f.recordCount >= 0 &&
  RECORDS_AT + f.recordCount * STRIDE + TRAILING === f.b.length);
const invalid = frames.length - valid.length;
const flagPairs = {};
const classes = {};
let recordsTotal = 0;
let characterMatches = 0;
let slotErrors = 0;
let crossSignals = 0;
let gapNonzeroFrames = 0;
let trailingValues = {};
const samples = [];

function inc(map, key) { map[key] = (map[key] || 0) + 1; }

for (const frame of valid) {
  if (frame.gap.some((x) => x !== 0)) gapNonzeroFrames++;
  inc(trailingValues, String(frame.b[frame.b.length - 1]));
  const records = [];
  for (let i = 0; i < frame.recordCount; i++) {
    const o = RECORDS_AT + i * STRIDE;
    const record = {
      realFlag: frame.b[o],
      costumeFlag: frame.b[o + 1],
      character: frame.b.readUInt16LE(o + 2),
      slot: frame.b.readUInt16LE(o + 4),
      kind: frame.b.readUInt16LE(o + 6),
    };
    records.push(record);
    recordsTotal++;
    inc(flagPairs, record.realFlag + ',' + record.costumeFlag);
    if (record.character === frame.real[0]) characterMatches++;
    if (record.slot < 1 || record.slot > 14) slotErrors++;

    for (const [half, wear, thisFlag, otherFlag] of [
      ['real', frame.real, record.realFlag, record.costumeFlag],
      ['costume', frame.costume, record.costumeFlag, record.realFlag],
    ]) {
      const kind = wear[record.slot];
      if (kind === 0 || kind === KEEP) continue;
      let cls = 'half_only';
      if (record.kind === kind && thisFlag === 1) cls = 'flagged_for_this_half';
      else if (record.kind === kind && otherFlag === 1) cls = 'flagged_for_other_half';
      else if (record.kind === kind) cls = 'not_flagged';
      inc(classes, half + '/' + cls);
      if (cls === 'flagged_for_other_half') crossSignals++;
    }
  }
  if (samples.length < 8) {
    samples.push({
      len: frame.b.length,
      reservedCount: frame.reservedCount,
      count: frame.recordCount,
      records: records.slice(0, 8).map((x) =>
        [x.realFlag, x.costumeFlag, x.character, x.slot, x.kind].join(':')).join('  '),
      trailing: frame.b[frame.b.length - 1],
    });
  }
}

const misaligned = {};
for (const frame of frames) inc(misaligned, String(frame.misalignedLe));

const out = [];
const say = (s) => out.push(s);
say('# Task 14.8-E corrected SaveCharSetting layout probe');
say('# source frames: ' + scanned + ' C->S raw 1299 inner 11 rows; complete hex=' + frames.length + '; no hex=' + noHex);
say('# offsets: reservedCount=' + RESERVED_COUNT_AT + ', 3-byte gap=' + (RESERVED_COUNT_AT + 4) + '..' + (RECORD_COUNT_AT - 1)
  + ', recordCount=' + RECORD_COUNT_AT + ', records=' + RECORDS_AT + ', stride=' + STRIDE + ', trailing=' + TRAILING);
say('');
say('## exact frame fit');
say('valid=' + valid.length + '/' + frames.length + ' invalid=' + invalid);
say('reserved_count_values=' + [...new Set(frames.map((f) => String(f.reservedCount)))].join(','));
say('record_count_values=' + [...new Set(valid.map((f) => String(f.recordCount)))].join(','));
say('gap_nonzero_frames=' + gapNonzeroFrames + '/' + valid.length);
say('trailing_byte_values=' + Object.entries(trailingValues).map(([k, v]) => k + 'x' + v).join(' '));
say('');
say('## why the old second read was huge');
say('old_helper_second_count_at_373_LE=' + Object.entries(misaligned).sort((a, b) => b[1] - a[1]).map(([k, v]) => k + 'x' + v).join(' '));
say('The actual count is LE at 376; offset 373 is three bytes early. This is an offset error, not a BE count.');
say('');
say('## 8-byte record fields');
say('records=' + recordsTotal + ' character_matches_real_character=' + characterMatches + '/' + recordsTotal
  + ' slots_outside_1_to_14=' + slotErrors);
say('realFlag,costumeFlag=' + Object.entries(flagPairs).map(([k, v]) => k + '=' + v).join(' '));
say('half_classifications=' + Object.entries(classes).map(([k, v]) => k + '=' + v).join(' '));
say('flagged_for_other_half=' + crossSignals);
say('');
say('## sample records: realFlag:costumeFlag:character:slot:kind');
for (const sample of samples) {
  say('len=' + sample.len + ' reserved=' + sample.reservedCount + ' count=' + sample.count
    + ' records=' + sample.records + ' trailing=' + sample.trailing);
}
say('');
say('## interpretation limits');
say('- b0/b1 are measured as the real-half/costume-half routing flags by the record census; the parser validates each as 0 or 1.');
say('- the reserved count has been zero in the retained frames; non-zero values remain fail-closed until another layout is captured.');
say('- this is a wire-layout probe, not a live Client or database persistence test.');

fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, out.join('\n') + '\n', 'utf8');
console.log(out.join('\n'));
