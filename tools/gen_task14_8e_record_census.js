#!/usr/bin/env node
// Task 14.8-E — census the SaveCharSetting record block against the two halves it travels with.
//
// Why this instrument exists: Bug B is "a Costume item applied to an Avatar slot". Before deciding whether
// the server made that happen, the bytes the Owner's own client sent have to be read on their own terms. The
// shipped handler never parses the tail of that request — it walks a pair list whose count it reads from the
// wrong field, and since Task 14.8-D it refuses instead (see tools/task14_8e_gen_walk_ab.js). The tail is a
// record block:
//
//   int32 record count at 376, records at 380, 8-byte stride [b0][b1][character u16][slot u16][kind u16],
//   one trailing byte, so frame length = 380 + 8r + 1.
//
// That geometry is not assumed here: every frame that fails it is counted and reported, and the records that
// pass are then used as an independent witness for the halves, because a worn record's kind should appear in
// the half the client also sent.
//
// What the census answers, per half and per slot:
//   flagged_for_this_half  - the block lists this kind for this slot with the flag byte this half uses
//   flagged_for_other_half - the block lists this kind, but under the other half's flags   <-- Bug B signal
//   not_in_block           - the block does not list this kind at all
//   half_only              - nothing in the block mentions this kind anywhere
//
// Read-only over the retained captures, as TEXT. No database, no socket, no client, no server, nothing written
// outside the output file.
//   node tools/gen_task14_8e_record_census.js [outTsv]
'use strict';
const fs = require('fs');
const path = require('path');

const repo = path.resolve(__dirname, '..');
const OUT = process.argv[2] || path.join(repo, 'reports/Task14/evidence/Task14_8e_record_census_measured.tsv');
const DUMP_DIR = path.join(repo, 'bin/Logs/Agent');

const PAD = 130;                       // Conf.AvatarDyePadBytes, measured identical in both trees
const RS = 4;                          // the PacketReader starts after opcode u16 + inner u16
const HALF = 15 * 2 + 7 * 2 + 2 + PAD;
const MODE_AT = RS + 8 + 2 * HALF;     // 364
const RECORD_COUNT_AT = 376;
const RECORDS_AT = 380;
const STRIDE = 8;

function hexToBytes(s) {
  s = (s || '').trim().replace(/-/g, '');
  if (!/^[0-9A-Fa-f]*$/.test(s) || s.length % 2 || s.length === 0) return null;
  return Buffer.from(s, 'hex');
}

const files = fs
  .readdirSync(DUMP_DIR)
  .filter((n) => /^protocol_dump\.tsv(\.\d+)?$/.test(n))
  .sort((a, b) => (a === 'protocol_dump.tsv' ? -1 : b === 'protocol_dump.tsv' ? 1 : a.localeCompare(b)));

const rows = [];
let matched = 0;
let geometryFailed = 0;
let noHex = 0;
const clsCount = {};
const flagsCount = {};
const crossByConn = {};

for (const f of files) {
  const lines = fs.readFileSync(path.join(DUMP_DIR, f), 'utf8').split('\n');
  const hdr = (lines[0] || '').split('\t');
  const at = (r, name) => r[hdr.indexOf(name)];
  for (const raw of lines.slice(1)) {
    const c = raw.split('\t');
    if (c.length < hdr.length) continue;
    if (at(c, 'dir') !== 'C->S') continue;
    if (at(c, 'raw_opcode') !== '1299' || at(c, 'inner_raw_unresolved') !== '11') continue;
    matched++;
    const b = hexToBytes(at(c, 'hex'));
    if (!b) { noHex++; continue; }
    const r = b.length >= RECORD_COUNT_AT + 4 ? b.readInt32LE(RECORD_COUNT_AT) : -1;
    if (r < 0 || RECORDS_AT + STRIDE * r + 1 !== b.length) { geometryFailed++; continue; }
    const conn = at(c, 'connection_id') || '';
    const ts = at(c, 'timestamp_utc') || at(c, 'time') || '';
    const mode = b[MODE_AT];
    const real = [];
    const cos = [];
    for (let i = 0; i < 15; i++) real.push(b.readUInt16LE(RS + 8 + i * 2));
    for (let i = 0; i < 15; i++) cos.push(b.readUInt16LE(RS + 8 + HALF + i * 2));

    const records = [];
    for (let i = 0; i < r; i++) {
      const o = RECORDS_AT + i * STRIDE;
      records.push({
        b0: b[o],
        b1: b[o + 1],
        character: b.readUInt16LE(o + 2),
        slot: b.readUInt16LE(o + 4),
        kind: b.readUInt16LE(o + 6),
      });
      const fk = b[o] + ',' + b[o + 1];
      flagsCount[fk] = (flagsCount[fk] || 0) + 1;
    }

    // For each half, classify every kind the client actually put in a slot. The flag convention the census
    // measures (not assumes) is: b0 = the record names an item worn in the avatar half, b1 = costume half.
    for (const [half, wear] of [['real', real], ['cos', cos]]) {
      const wantFlag = half === 'real' ? 'b0' : 'b1';
      for (let slot = 0; slot < 15; slot++) {
        const kind = wear[slot];
        if (kind === 0 || kind === 65535) continue; // clear / keep: no item asserted
        const named = records.filter((x) => x.kind === kind);
        let cls;
        if (named.length === 0) cls = 'half_only';
        else if (named.some((x) => x[wantFlag] === 1 && x.slot === slot)) cls = 'flagged_for_this_half';
        else if (named.some((x) => x[wantFlag] === 1)) cls = 'flagged_for_this_half_other_slot';
        else if (named.some((x) => (half === 'real' ? x.b1 : x.b0) === 1)) cls = 'flagged_for_other_half';
        else cls = 'not_in_block';
        clsCount[half + '/' + cls] = (clsCount[half + '/' + cls] || 0) + 1;
        if (cls === 'flagged_for_other_half' || cls === 'flagged_for_this_half_other_slot') {
          crossByConn[conn] = (crossByConn[conn] || 0) + 1;
        }
        rows.push({
          dump: f, ts, conn, pkt_len: b.length, mode, half, slot, kind,
          records_in_frame: r,
          block_hits: named.length,
          block_flags: named.map((x) => x.b0 + '' + x.b1 + '@slot' + x.slot).join('|') || '-',
          cls,
        });
      }
    }
  }
}

const head = [
  '# Task 14.8-E record-block census. Generated by tools/gen_task14_8e_record_census.js.',
  '# geometry: int32 record count at ' + RECORD_COUNT_AT + ', records at ' + RECORDS_AT + ', stride ' + STRIDE + ' [b0][b1][character u16][slot u16][kind u16], 1 trailing byte.',
  '# savecharsetting_rows=' + matched + ' frames_with_valid_geometry=' + (matched - geometryFailed - noHex) + ' geometry_failed=' + geometryFailed + ' no_retained_hex=' + noHex,
  '# record_flag_pairs_observed: ' + Object.keys(flagsCount).sort().map((k) => k + '=' + flagsCount[k]).join(' '),
  '# slot_kind_classifications: ' + Object.keys(clsCount).sort().map((k) => k + '=' + clsCount[k]).join(' '),
  '# connections_with_a_kind_flagged_for_the_other_half_or_a_different_slot: ' + (Object.keys(crossByConn).length ? Object.keys(crossByConn).map((k) => k + '=' + crossByConn[k]).join(' ') : 'none'),
].join('\n') + '\n';

const cols = ['dump', 'timestamp_utc', 'connection_id', 'pkt_len', 'mode', 'half', 'slot', 'kind', 'records_in_frame', 'block_hits', 'block_flags', 'cls'];
const body = [cols.join('\t')];
for (const x of rows) body.push(cols.map((k) => x[k]).join('\t'));
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, head + body.join('\n') + '\n', 'utf8');

console.log('wrote ' + OUT);
console.log('8E-CENSUS savecharsetting_rows=' + matched + ' geometry_ok=' + (matched - geometryFailed - noHex) + ' geometry_failed=' + geometryFailed + ' no_hex=' + noHex + ' slot_kind_rows=' + rows.length);
console.log('8E-CENSUS flag_pairs=' + JSON.stringify(flagsCount));
console.log('8E-CENSUS classifications=' + JSON.stringify(clsCount));
console.log('8E-CENSUS cross_half_connections=' + JSON.stringify(crossByConn));
