#!/usr/bin/env node
// Task 14.8-D — compare a re-rendered SaveCharSetting evidence pair against the published one as CLAIMS, not bytes.
//
// Read-only over both directories. Why not a digest: the inputs are bin/Logs/Agent/Warning/*_Agent.log and
// bin/Logs/Agent/protocol_dump.tsv*, and protocol_dump.tsv is the file a live client session writes. Its rows
// also MOVE between files as it rotates (ProtocolDump.cs:459 renames it into .1 and :449 deletes the oldest
// backup), so a byte-compare would report the Owner's next test session as if someone had edited the evidence
// it already produced. The same reason the census and equip-burst comparators exist.
//
// What IS demanded, per boot (keyed by log_file) and per request frame (keyed by timestamp + connection + length):
//   - a boot whose log is still on disk must still be measurable, and a frame still inside the retained time
//     window must still be measurable;
//   - counts may only grow, never shrink: a log line already written cannot be unwritten, so a decrease means
//     the instrument or the Owner's evidence changed;
//   - a boot's binary_class may not change: one log file is one boot, and the binary that wrote it is fixed;
//   - every pre_guard boot keeps saves_with_avatar_half_pairs = 0, which is the claim the fix rests on -- the
//     shipped walk accepted pairs from the Costume half only, and what it accepted was fabricated;
//   - a located frame's measured columns are identical, because those bytes are history: the count the shipped
//     reader lands on, the records field, the tail length, the geometry check, the guard predicate and the
//     decoded slot/b0/b1/kind lists;
//   - the decisive relation keeps holding: count_landed_on_at_9 == records_at_12 * 2^24, i.e. the field the
//     reader uses is the records field read three bytes early.
// A frame older than the oldest timestamp still in the corpus is reported ROTATED-AWAY and skipped: the
// published artifact is then the only surviving record of it, and that is the truth about the instrument, not
// a red suite. A row that appears only in the re-render is a NOTE (corpus growth) and is never demanded of the
// published file.
'use strict';
const fs = require('fs');
const path = require('path');

const repo = path.resolve(__dirname, '..');
const [publishedDir, regenDir] = process.argv.slice(2);
if (!publishedDir || !regenDir) {
  console.error('usage: node tools/check_task14_8d_evidence.js <published-evidence-dir> <re-rendered-dir> [dump-dir]');
  process.exit(2);
}
const warnDir = path.join(repo, 'bin/Logs/Agent/Warning');
const dumpDir = process.argv[4] ? path.resolve(process.argv[4]) : path.join(repo, 'bin/Logs/Agent');

let failures = 0;
const bad = (msg) => {
  console.log(`FAIL ${msg}`);
  failures++;
};
const ok = (msg) => console.log(`PASS ${msg}`);
const note = (msg) => console.log(`NOTE ${msg}`);
const skip = (msg) => console.log(`ROTATED ${msg}`);
const N = (v) => Number(v || 0);

function load(dir, name) {
  const p = path.join(dir, name);
  if (!fs.existsSync(p)) {
    console.error(`missing artifact: ${p}`);
    process.exit(2);
  }
  const lines = fs
    .readFileSync(p, 'utf8')
    .split('\n')
    .filter((l) => l.trim() && !l.startsWith('#'));
  const hdr = lines[0].replace(/^\uFEFF/, '').split('\t');
  const rows = [];
  for (const l of lines.slice(1)) {
    const f = l.split('\t');
    const row = {};
    hdr.forEach((h, i) => (row[h] = f[i]));
    rows.push(row);
  }
  return { hdr, rows };
}

// ------------------------------------------------------------------ 1. boots
const pubBoots = load(publishedDir, 'Task14_8d_savecharsetting_boots_measured.tsv');
const repBoots = load(regenDir, 'Task14_8d_savecharsetting_boots_measured.tsv');
const repBootByKey = new Map(repBoots.rows.map((r) => [r.log_file, r]));
const bootCounts = [
  'saves',
  'saves_with_avatar_half_pairs',
  'saves_with_costume_half_pairs',
  'max_costume_half_pairs',
  'max_avatar_half_pairs',
  'guard_refusal_lines',
  'saves_with_real_or_cos_hex_kept',
  'saves_with_mode_true',
];
let bootsChecked = 0;
let bootsRotated = 0;
let avatarHalfSavesPreGuard = 0;
for (const s of pubBoots.rows) {
  if (!fs.existsSync(path.join(warnDir, s.log_file))) {
    bootsRotated++;
    skip(`${s.log_file} is no longer under bin/Logs/Agent/Warning; its ${s.saves} save(s) stay a frozen claim only`);
    continue;
  }
  const r = repBootByKey.get(s.log_file);
  if (!r) {
    bad(`${s.log_file}: the log is still on disk but the generator no longer measures this boot`);
    continue;
  }
  bootsChecked++;
  if (r.binary_class !== s.binary_class) {
    bad(`${s.log_file}: the boot's binary_class moved ${s.binary_class} -> ${r.binary_class}; one log file is one boot and that binary is fixed`);
    continue;
  }
  const shrank = bootCounts.filter((c) => N(r[c]) < N(s[c]));
  if (shrank.length) {
    bad(
      `${s.log_file}: ${shrank
        .map((c) => `${c} ${s[c]} -> ${r[c]}`)
        .join(', ')} -- a save line already written cannot be unwritten, so this is the instrument or the Owner's evidence moving`
    );
    continue;
  }
  const droppedUsers = String(s.users)
    .split('|')
    .filter((u) => u && !String(r.users).split('|').includes(u));
  if (droppedUsers.length) {
    bad(`${s.log_file}: the users it logged went from ${s.users} to ${r.users}`);
    continue;
  }
  if (s.binary_class === 'pre_guard' && N(r.saves_with_avatar_half_pairs) !== 0) {
    bad(
      `${s.log_file}: a pre-guard boot whose shipped walk now shows ${r.saves_with_avatar_half_pairs} save(s) taking a pair ` +
        `from the Avatar half (was ${s.saves_with_avatar_half_pairs}) -- C2's population claim needs re-measuring`
    );
    continue;
  }
  if (s.binary_class === 'pre_guard') {
    avatarHalfSavesPreGuard += N(r.saves_with_avatar_half_pairs);
  }
  ok(
    `${s.log_file} ${s.binary_class}: ${s.saves}saves/${s.saves_with_costume_half_pairs}cos/${s.saves_with_avatar_half_pairs}ava -> ` +
      `${r.saves}saves/${r.saves_with_costume_half_pairs}cos/${r.saves_with_avatar_half_pairs}ava, guard lines ${s.guard_refusal_lines}->${r.guard_refusal_lines}`
  );
}
for (const r of repBoots.rows) {
  if (!pubBoots.rows.some((s) => s.log_file === r.log_file)) {
    note(`${r.log_file} is a boot the published artifact never recorded (corpus growth, ${r.saves} saves, ${r.binary_class})`);
  }
}
if (failures === 0 && bootsChecked > 0) {
  ok(`boots: ${bootsChecked} still measurable, ${avatarHalfSavesPreGuard} Avatar-half pair saves across all pre-guard boots (the claim is 0)`);
}

// ---------------------------------------------------------------- 2. frames
const pubFrames = load(publishedDir, 'Task14_8d_savecharsetting_frames_measured.tsv');
const repFrames = load(regenDir, 'Task14_8d_savecharsetting_frames_measured.tsv');
const key = (f) => `${f.timestamp_utc}|${f.connection_id}|${f.pkt_len}`;
const repFrameByKey = new Map(repFrames.rows.map((r) => [key(r), r]));
const oldestRetained = repFrames.rows
  .map((r) => r.timestamp_utc)
  .filter(Boolean)
  .sort()[0];
const comparedColumns = [
  'raw_opcode',
  'inner_raw',
  'hex_bytes_in_row',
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
let framesChecked = 0;
let framesRotated = 0;
let framesMoved = 0;
let relationsHeld = 0;
let locatedNow = 0;
for (const r of repFrames.rows) {
  if (r.body_kept === 'yes') locatedNow++;
}
for (const s of pubFrames.rows) {
  const r = repFrameByKey.get(key(s));
  if (!r) {
    if (s.timestamp_utc && oldestRetained && s.timestamp_utc < oldestRetained) {
      framesRotated++;
      skip(`${key(s)} predates the oldest retained frame (${oldestRetained}); the published row is the only surviving record`);
      continue;
    }
    bad(`${key(s)}: the corpus still covers its time but the generator no longer measures this frame`);
    continue;
  }
  framesChecked++;
  if (r.dump_file !== s.dump_file) {
    framesMoved++;
    note(`${key(s)} now sits in ${r.dump_file} instead of ${s.dump_file} -- protocol_dump.tsv rotates by renaming, the frame is still measurable`);
  }
  if (s.body_kept === 'yes') {
    if (r.body_kept !== 'yes') {
      bad(
        `${key(s)}: the shipped walk's tail was locatable in the published render and is not now (hex_bytes_in_row ` +
          `${s.hex_bytes_in_row} -> ${r.hex_bytes_in_row}) -- those bytes are history`
      );
      continue;
    }
    const moved = comparedColumns.filter((c) => String(s[c]) !== String(r[c]));
    if (moved.length) {
      bad(`${key(s)}: ${moved.map((c) => `${c} ${s[c]} -> ${r[c]}`).join(', ')} -- a located frame's measured columns cannot change`);
      continue;
    }
    if (N(s.count_landed_on_at_9) !== N(s.records_at_12) * 16777216) {
      bad(`${key(s)}: the published row itself no longer satisfies count_landed_on_at_9 = records_at_12 * 2^24`);
      continue;
    }
    relationsHeld++;
    if (N(s.avatar_half_count_at_5) !== 0) {
      bad(`${key(s)}: the Avatar-half count at tail offset 5 is ${s.avatar_half_count_at_5}, not the 0 every measured frame carried`);
      continue;
    }
    if (s.refused_by_guard !== '1') {
      bad(`${key(s)}: this increment's guard no longer refuses a frame the published corpus shows it refusing`);
      continue;
    }
  } else if (r.body_kept === 'yes') {
    note(`${key(s)} could not be located when the artifact was published and locates now -- growth in the instrument, reported not demanded`);
  }
}
for (const r of repFrames.rows) {
  if (!pubFrames.rows.some((s) => key(s) === key(r))) {
    note(`${key(r)} is a frame the published artifact never recorded (corpus growth, ${r.dump_file}, body_kept=${r.body_kept})`);
  }
}
if (failures === 0 && framesChecked > 0) {
  ok(
    `frames: ${framesChecked} still measurable (${locatedNow} tails locate in the re-render), ${relationsHeld} keep ` +
      `the three-bytes-early relation, the guard refusal and the 0 Avatar-half count`
  );
}

console.log(
  `\n${failures === 0 ? 'TASK 14.8-D EVIDENCE CLAIMS: OK' : `TASK 14.8-D EVIDENCE CLAIMS: ${failures} FAILED`} ` +
    `(${pubBoots.rows.length} published boots / ${pubFrames.rows.length} published frames, ${repBoots.rows.length} / ${repFrames.rows.length} re-rendered, ` +
    `${bootsRotated + framesRotated} rotated away, ${framesMoved} moved between dump files)`
);
process.exit(failures === 0 ? 0 : 1);
