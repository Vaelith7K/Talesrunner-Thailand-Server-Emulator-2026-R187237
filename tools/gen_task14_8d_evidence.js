#!/usr/bin/env node
// LEGACY Task 14.8-D — render the historical SaveCharSetting evidence from the Owner's session.
// The frame-offset interpretation below predates the binary/raw-frame re-audit in Task14_8f.
// Do not use its [mode][skipped][3 bools] or tail offsets as the R187237 wire layout.
//
// Two tables, both derived by reading files as TEXT. Nothing here opens a database, a socket or a client, and
// nothing here starts or stops a server.
//
//   Task14_8d_savecharsetting_boots_measured.tsv
//     one row per Agent warning log that carries "SaveCharSetting RAW" lines: how many saves that boot logged,
//     how many handed the shipped pair walk at least one (slot, kind) from the Avatar half and from the Costume
//     half, and whether that boot's binary already carried this increment's guard (measured as the number of
//     "part-list layout not understood" lines it logged). The last column is what keeps a retest of the fixed
//     binary from being scored as if it were the buggy one.
//
//   Task14_8d_savecharsetting_frames_measured.tsv
//     one row per SaveCharSetting request frame still retained in bin/Logs/Agent/protocol_dump.tsv — the wire
//     the Owner actually sent — with the block the handler walks laid out: the count it lands on, the capacity
//     the guard demands, the eight-byte records the bytes actually hold, and whether the guarded walk refuses
//     the frame while the shipped walk walked it.
//
// The frames are located by their own geometry, not by a guess: the worn-item block is 16 + 8*records + 1 bytes
// where records is the int32 at tail offset 12, every record decodes as (character 10, slot 0..14, non-zero
// kind), the int32 at tail offset 5 (the Avatar-half count) is 0, and the int32 the shipped reader lands on at
// offset 9 exceeds the four-byte groups left after it. A row whose tail cannot be located that way is reported,
// not invented.
'use strict';
const fs = require('fs');
const path = require('path');

const repo = path.resolve(__dirname, '..');
const outDir = process.argv[2];
if (!outDir) {
  console.error('usage: node tools/gen_task14_8d_evidence.js <output-dir>');
  process.exit(2);
}
fs.mkdirSync(outDir, { recursive: true });

const warnDir = path.join(repo, 'bin/Logs/Agent/Warning');
const dumpDir = path.join(repo, 'bin/Logs/Agent');
const SAVE_RE = /SaveCharSetting RAW user=(\S+) real=([\d,]+) cos=([\d,]+) mode=(\w+) pairs=(\d+)\/(\d+)/g;
const SAVE_RE_LINE = /SaveCharSetting RAW user=(\S+) real=([\d,]+) cos=([\d,]+) mode=(\w+) pairs=(\d+)\/(\d+)/;
const GUARD_RE = /SaveCharSetting part-list layout not understood declared=(-?\d+) bytesLeft=(\d+)/g;
const TS_RE = /^(\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}\.\d{3})/;

function rows(table) {
  return [
    table.join('\t'),
  ];
}

// ---------------------------------------------------------------- 1. boots
const bootHdr = [
  'log_file',
  'first_save_local',
  'last_save_local',
  'users',
  'saves',
  'saves_with_avatar_half_pairs',
  'saves_with_costume_half_pairs',
  'max_costume_half_pairs',
  'max_avatar_half_pairs',
  'guard_refusal_lines',
  'binary_class',
  'saves_with_real_or_cos_hex_kept',
  'saves_with_mode_true',
];
const bootOut = rows(bootHdr);
let bootFiles = 0;
for (const f of fs.readdirSync(warnDir).filter((n) => n.endsWith('_Agent.log')).sort()) {
  const text = fs.readFileSync(path.join(warnDir, f), 'utf8');
  const saves = [...text.matchAll(SAVE_RE)];
  if (saves.length === 0) continue;
  bootFiles++;
  const refusals = [...text.matchAll(GUARD_RE)];
  const lines = text.split('\n');
  const stampOf = (line) => (TS_RE.exec(line) || [, ''])[1];
  let first = '';
  let last = '';
  let avatar = 0;
  let costume = 0;
  let maxCos = 0;
  let maxAva = 0;
  let hexKept = 0;
  let modeTrue = 0;
  const users = new Set();
  for (const line of lines) {
    const m = SAVE_RE_LINE.exec(line);
    if (!m) continue;
    const stamp = stampOf(line);
    if (!first) first = stamp;
    last = stamp;
    users.add(m[1]);
    const a = Number(m[5]);
    const c = Number(m[6]);
    if (a > 0) avatar++;
    if (c > 0) costume++;
    if (c > maxCos) maxCos = c;
    if (a > maxAva) maxAva = a;
    if (m[2].split(',').some((v) => v !== '0') || m[3].split(',').some((v) => v !== '0')) hexKept++;
    if (m[4] === 'true') modeTrue++;
  }
  bootOut.push(
    [
      f,
      first,
      last,
      [...users].join('|'),
      saves.length,
      avatar,
      costume,
      maxCos,
      maxAva,
      refusals.length,
      refusals.length > 0 ? 'guarded' : 'pre_guard',
      hexKept,
      modeTrue,
    ].join('\t')
  );
}

const bootsPath = path.join(outDir, 'Task14_8d_savecharsetting_boots_measured.tsv');
fs.writeFileSync(
  bootsPath,
  [
    '# Task 14.8-D — every SaveCharSetting save the shipped Agent server logged, per boot, read as text from',
    '# bin/Logs/Agent/Warning/*_Agent.log. pairs=<avatar-half>/<costume-half> is the size of the two (slot, kind)',
    '# maps the handler hands to checkInvalidItemDescNum, printed by the handler itself (MyRoomHandle.cs:125),',
    '# so this is the walk\'s own output and not a model of it. binary_class=guarded means that boot\'s binary',
    '# already logged "SaveCharSetting part-list layout not understood"; pre_guard means it never did.',
    '# Generated by tools/gen_task14_8d_evidence.js. Rotating logs: a boot whose log has been deleted is gone.',
    ...bootOut,
    '',
  ].join('\n')
);

// ---------------------------------------------------------------- 2. frames
function hexToBytes(h) {
  const p = h.trim().split('-').filter(Boolean);
  const b = Buffer.alloc(p.length);
  p.forEach((x, i) => (b[i] = parseInt(x, 16)));
  return b;
}
const u32 = (b, at) => (b[at] | (b[at + 1] << 8) | (b[at + 2] << 16) | (b[at + 3] << 24)) >>> 0;
const u16 = (b, at) => b[at] | (b[at + 1] << 8);

// Locate the worn-item block by its geometry alone: 16 + 8*records + 1 bytes to the end of the frame, records
// the int32 at tail offset 12, and every eight-byte record (b0, b1, character, slot, kind) with b0 and b1 in
// {0,1}, one non-zero character value shared by all records of the frame, a slot in 0..14 and a non-zero kind.
// The two counts before the block are reported as measured columns, not used as filters: a row that fails to
// locate is a row the evidence says could not be located, which is a finding rather than a silent exclusion.
function findTail(bytes) {
  for (let s = bytes.length - 17; s >= 0; s--) {
    if (s + 16 > bytes.length) continue;
    const records = u32(bytes, s + 12);
    if (records > 500 || records === 0) continue;
    if (16 + records * 8 + 1 !== bytes.length - s) continue;
    let sane = true;
    let ch = -1;
    for (let r = 0; r < records; r++) {
      const at = s + 16 + r * 8;
      if (at + 8 > bytes.length - 1) {
        sane = false;
        break;
      }
      if (bytes[at] > 1 || bytes[at + 1] > 1) {
        sane = false;
        break;
      }
      const c = u16(bytes, at + 2);
      const slot = u16(bytes, at + 4);
      const kind = u16(bytes, at + 6);
      if (ch === -1) ch = c;
      if (c !== ch || slot > 14 || kind === 0) {
        sane = false;
        break;
      }
    }
    if (sane) return { start: s, records, character: ch };
  }
  return null;
}

const frameHdr = [
  'frame',
  'dump_file',
  'timestamp_utc',
  'connection_id',
  'raw_opcode',
  'inner_raw',
  'pkt_len',
  'hex_bytes_in_row',
  'body_kept',
  'tail_len',
  'mode_byte',
  'skipped_byte',
  'bool1',
  'bool2',
  'bool3',
  'avatar_half_count_at_5',
  'count_landed_on_at_9',
  'four_byte_groups_left_after_13',
  'refused_by_guard',
  'records_at_12',
  'expected_len_16_plus_8r_plus_1',
  'geometry_ok',
  'records_decoded_sane',
  'pairs_pre_guard_walk_accepted',
  'record_character',
  'record_slot_list',
  'record_b0_list',
  'record_b1_list',
  'record_kind_list',
];
const frameOut = rows(frameHdr);
const dumpFiles = fs
  .readdirSync(dumpDir)
  .filter((n) => n.startsWith('protocol_dump.tsv'))
  .sort((a, b) => (a === 'protocol_dump.tsv' ? -1 : b === 'protocol_dump.tsv' ? 1 : a.localeCompare(b)));
let located = 0;
let notLocated = 0;
let idx = 0;
for (const f of dumpFiles) {
  const lines = fs.readFileSync(path.join(dumpDir, f), 'utf8').split('\n').filter((l) => l.trim());
  const hdr = lines[0].replace(/^\uFEFF/, '').split('\t');
  const c = (row, name) => row[hdr.indexOf(name)];
  for (const raw of lines.slice(1)) {
    const col = raw.split('\t');
    if (c(col, 'dir') !== 'C->S') continue;
    if (c(col, 'raw_opcode') !== '1299' || c(col, 'inner_raw_unresolved') !== '11') continue;
    idx++;
    const hx = c(col, 'hex') || '';
    const bytes = hexToBytes(hx);
    const t = findTail(bytes);
    const base = [
      idx,
      f,
      c(col, 'timestamp_utc') || c(col, 'time'),
      c(col, 'connection_id') || '',
      c(col, 'raw_opcode'),
      c(col, 'inner_raw_unresolved'),
      c(col, 'pkt_len'),
      bytes.length,
      t ? 'yes' : 'no',
    ];
    if (!t) {
      notLocated++;
      frameOut.push([...base, ...Array(frameHdr.length - base.length).fill('')].join('\t'));
      continue;
    }
    located++;
    const s = t.start;
    const tailLen = bytes.length - s;
    const landed = u32(bytes, s + 9);
    const groups = Math.floor((tailLen - 13) / 4);
    const recs = t.records;
    const slots = [];
    const b0s = [];
    const b1s = [];
    const kinds = [];
    for (let r = 0; r < recs; r++) {
      const at = s + 16 + r * 8;
      slots.push(u16(bytes, at + 4));
      b0s.push(bytes[at]);
      b1s.push(bytes[at + 1]);
      kinds.push('0x' + u16(bytes, at + 6).toString(16).padStart(4, '0'));
    }
    frameOut.push(
      [
        ...base,
        tailLen,
        bytes[s],
        bytes[s + 1],
        bytes[s + 2],
        bytes[s + 3],
        bytes[s + 4],
        u32(bytes, s + 5),
        landed,
        groups,
        landed > groups ? 1 : 0,
        recs,
        16 + recs * 8 + 1,
        16 + recs * 8 + 1 === tailLen ? 1 : 0,
        recs,
        Math.min(landed, groups),
        t.character,
        slots.join('|'),
        b0s.join('|'),
        b1s.join('|'),
        kinds.join('|'),
      ].join('\t')
    );
  }
}

const framesPath = path.join(outDir, 'Task14_8d_savecharsetting_frames_measured.tsv');
fs.writeFileSync(
  framesPath,
  [
    '# LEGACY OFFSET ANALYSIS — superseded by Task14_8f_R187237_SaveCharSetting_client_disassembly.md.',
    '# Historical values below were calculated using the former [mode][skipped][3 bools] interpretation.',
    '# Do not use the old tail offsets/flag labels as the R187237 wire layout; see Task14.8f/8g.',
    '# Task 14.8-D — the SaveCharSetting request frames still retained under bin/Logs/Agent (C->S raw 1299,',
    '# inner raw 11), read as text. tail_len is the worn-item block the handler walks: [mode][skipped][3 bools]',
    '# then the int32 at +5 (the Avatar-half count, 0 in every frame measured), the int32 at +9 the shipped',
    '# reader actually lands on, the int32 at +12 (records) and 8 bytes per record',
    '# (b0, b1, character=10, slot 0..14, kind). refused_by_guard=1 means this increment\'s guard in',
    '# MyRoomHandle.ReadCharSettingPartPairs abandons the list instead of clamping the count to',
    '# bytesLeft/4 and walking; pairs_pre_guard_walk_accepted is what the shipped walk took. b0 is the only',
    '# per-record byte that varies (0x00/0x01) and its meaning is NOT established by anything in this tree.',
    '# Generated by tools/gen_task14_8d_evidence.js. Frames whose hex rotated away are not here.',
    ...frameOut,
    '',
  ].join('\n')
);

console.log(`wrote ${bootsPath} (${bootOut.length - 1} data rows over ${bootFiles} boots)`);
console.log(`wrote ${framesPath} (${frameOut.length - 1} data rows: ${located} tails located, ${notLocated} not)`);
if (notLocated) {
  console.log('NOTE some rows carry body_kept=no: the captured hex does not contain a block matching the geometry');
}
