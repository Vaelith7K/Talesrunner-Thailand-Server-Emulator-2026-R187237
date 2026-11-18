#!/usr/bin/env node
// Task 14.8-D — prove the Deferred Work Register's own table is well-formed before trusting its tally.
//
// Why this exists: this increment edited the register in the working tree and, in doing so, wrote one row across
// three physical lines and quoted a C# `if (a || b)` inside another row. In a Markdown table a newline ends the row
// and a literal pipe splits a cell, so the first row silently lost its Status and the second shifted every column
// after Reason. Nothing in the campaign measured that: the prose summary said 29 rows while the table held 33, and
// the two malformed rows were invisible in a rendered view. A register whose counts are wrong cannot be the record
// of what is blocked, which is the only thing it is for.
//
// So the checks are structural, not cosmetic:
//   R1  every `| DW-nnn |` row has exactly the header's cell count, on one physical line
//   R2  every row carries exactly one status token from the five the register defines
//   R3  every row has a non-empty ID and the IDs are unique and zero-padded to three digits
//   R4  the §2 summary counts each status, and its Total, equal what §1 actually holds
//   R5  IDs skipped between rows are explained in the prose, so a gap is a decision and never an accident
//
// Read-only. Nothing here edits the register: it reports the shape and stops the runner when the shape lies.
//   node tools/check_deferred_register_shape.js [path/to/Deferred_Work_Register.md]
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const REL = 'reports/Development_Priority/Deferred_Work_Register.md';
const file = path.resolve(process.argv[2] || path.join(ROOT, REL));

const STATUSES = ['DEFERRED', 'SKIPPED', 'PERMANENTLY EXCLUDED', 'BLOCKED', 'COMPLETED'];
const results = [];
const check = (id, pass, msg) => {
  results.push([id, pass, msg]);
  if (!pass) failures++;
};
let failures = 0;

if (!fs.existsSync(file)) {
  console.log(`FAIL R0 -- ${REL} is not on disk (looked in ${file})`);
  console.log('\nDEFERRED REGISTER SHAPE: 1 FAILED');
  process.exit(1);
}
const text = fs.readFileSync(file, 'utf8');
const lines = text.split(/\r?\n/);

// The header row defines the cell count; a row that matches it structurally has the same columns as the table.
// A backslash-escaped pipe is a literal character inside a GFM table cell, not a column delimiter, so it is
// masked out before counting. Counting it would refuse a row for writing a regex out exactly.
const delimiters = (s) => (s.replace(/\\\|/g, '\u0000').match(/\|/g) || []).length - 1;
const headerAt = lines.findIndex((l) => /^\| ID \| System \|/.test(l));
if (headerAt < 0) {
  console.log('FAIL R0 -- the register\'s table header ("| ID | System |") is not in the file');
  process.exit(1);
}
const want = delimiters(lines[headerAt]);

// Rows are found by the ID cell, and a row is one physical line. A continuation line is the exact damage R1 is for.
const rows = [];
const orphans = [];
lines.forEach((l, i) => {
  const m = l.match(/^\|\s*(DW-\d+)\s*\|/);
  if (!m) return;
  rows.push({ id: m[1], line: i + 1, text: l, cells: delimiters(l) });
});
// Anything between two rows that is not blank, a table row or a heading is a spilled continuation.
rows.forEach((r) => {
  const next = lines[r.line]; // 0-based index of the line AFTER this row
  if (next === undefined) return;
  if (next.trim() === '' || /^\|/.test(next) || /^#/.test(next) || /^---/.test(next)) return;
  orphans.push(`line ${r.line + 1}: "${next.slice(0, 60)}..." follows the ${r.id} row, i.e. that row is written across more than one line`);
});

check('R1', rows.every((r) => r.cells === want) && orphans.length === 0,
  orphans.length
    ? `${orphans.length} spilled line(s): ${orphans.join(' | ')}`
    : `${rows.length} DW rows, each exactly ${want} cells on one line (header says ${want})`);

const statusOf = (r) => {
  const hits = [];
  for (const s of STATUSES) if (r.text.includes('`' + s + '`')) hits.push(s);
  return hits;
};
const noStatus = rows.filter((r) => statusOf(r).length === 0);
const multiStatus = rows.filter((r) => statusOf(r).length > 1);
check('R2', noStatus.length === 0 && multiStatus.length === 0,
  noStatus.length || multiStatus.length
    ? `status tokens must be exactly one per row: missing on ${noStatus.map((r) => r.id).join(', ') || '-'}, ambiguous on ` +
      `${multiStatus.map((r) => r.id + '[' + statusOf(r).join(' / ') + ']').join(', ') || '-'}`
    : `every one of the ${rows.length} rows carries exactly one of ${STATUSES.join(' / ')}`);

const dupIds = rows.map((r) => r.id).filter((id, i, a) => a.indexOf(id) !== i);
const badPad = rows.filter((r) => !/^DW-\d{3}$/.test(r.id)).map((r) => r.id);
const emptyFields = rows.filter((r) => r.cells === want &&
  r.text.replace(/\\\|/g, '\u0000').split('|').slice(1, -1).some((c) => c.trim() === ''));
check('R3', dupIds.length === 0 && badPad.length === 0 && emptyFields.length === 0,
  `IDs are unique (${dupIds.length ? 'DUPLICATES: ' + dupIds.join(', ') : 'no duplicates'}), ` +
  `zero-padded (${badPad.length ? 'BAD: ' + badPad.join(', ') : 'all DW-nnn'}), and no cell is empty ` +
  `(${emptyFields.length ? 'EMPTY IN: ' + emptyFields.map((r) => r.id).join(', ') : 'none'})`);

// R4: the §2 summary must be the table, not a remembered number.
const counts = {};
for (const s of STATUSES) counts[s] = rows.filter((r) => statusOf(r)[0] === s).length;
const summaryAt = lines.findIndex((l) => /^## 2\. Status summary/.test(l));
const summary = summaryAt < 0 ? '' : lines.slice(summaryAt, summaryAt + 40).join('\n');
const stated = {};
let statedTotal = null;
for (const s of STATUSES) {
  const m = summary.match(new RegExp('^\\| `' + s + '` \\| (\\d+) \\|', 'm'));
  if (m) stated[s] = Number(m[1]);
}
const tm = summary.match(/\*\*Total rows\*\* \| \*\*(\d+)\*\*/);
if (tm) statedTotal = Number(tm[1]);
const mismatches = [];
for (const s of STATUSES) {
  if (stated[s] === undefined) mismatches.push(`${s} is not stated in §2`);
  else if (stated[s] !== counts[s]) mismatches.push(`${s} summary says ${stated[s]}, the table holds ${counts[s]}`);
}
// The ID list beside each count is part of the claim: a right number with wrong IDs still misleads.
for (const s of STATUSES) {
  const m = summary.match(new RegExp('^\\| `' + s + '` \\| (\\d+) \\| ([^|]*)\\|', 'm'));
  if (!m || m[1] === undefined) continue;
  const listed = (m[2].match(/DW-\d{3}/g) || []);
  const actual = rows.filter((r) => statusOf(r)[0] === s).map((r) => r.id);
  if (listed.join(',') !== actual.join(','))
    mismatches.push(`${s} §2 lists ${listed.join(', ') || '(none)'} but the table groups ${actual.join(', ') || '(none)'}`);
}
if (statedTotal === null) mismatches.push('§2 states no Total rows');
else if (statedTotal !== rows.length) mismatches.push(`§2 Total says ${statedTotal}, the table has ${rows.length} rows`);
check('R4', mismatches.length === 0,
  mismatches.length ? mismatches.join('; ')
    : `§2 restates the table exactly: ${STATUSES.map((s) => s + '=' + counts[s]).join(', ')}, total ${rows.length}`);

// R5: a gap in the ID sequence is allowed only when the prose says why.
const nums = rows.map((r) => Number(r.id.slice(3))).sort((a, b) => a - b);
const missing = [];
for (let n = nums[0]; n <= nums[nums.length - 1]; n++) if (!nums.includes(n)) missing.push('DW-' + String(n).padStart(3, '0'));
const unexplained = missing.filter((id) => !text.includes(id));
check('R5', unexplained.length === 0,
  missing.length
    ? (unexplained.length
      ? `missing ${missing.join(', ')} and ${unexplained.join(', ')} has no explanation anywhere in the file`
      : `${missing.length} gap(s) (${missing.join(', ')}), each named in the prose -- a gap is a decision here, not a lost row`)
    : `IDs run DW-${String(nums[0]).padStart(3, '0')}..DW-${String(nums[nums.length - 1]).padStart(3, '0')} with no gap`);

for (const [id, pass, msg] of results) console.log(`${pass ? 'PASS' : 'FAIL'} ${id} -- ${msg}`);
console.log(`\n${failures === 0 ? 'DEFERRED REGISTER SHAPE: OK' : `DEFERRED REGISTER SHAPE: ${failures} FAILED`} (${file === path.join(ROOT, REL) ? REL : file}, ${rows.length} rows)`);
process.exit(failures === 0 ? 0 : 1);
