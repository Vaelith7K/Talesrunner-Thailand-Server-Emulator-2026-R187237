#!/usr/bin/env node
/* Task 14.8 — growth-tolerant census reproduction check.
   tools/run_task14_2_acceptance.sh and tools/run_task14_3_4_acceptance.sh pinned their register-derived census
   artifacts with a byte compare. That pin was right on the day it was written and impossible the next time the
   Owner opened a client: the register only grows, so rows, connections, counts and last_timestamp move under a
   frozen artifact, and a byte compare then reports a live session as if it were an edited claim.

   This comparator keeps the two things the byte compare was actually for and drops the one thing it could not
   separate from them:
     1. the artifact is this generator's output over this shipped walk, not a transcription — the subject/kind/
        direction/wire/client-name columns must match exactly, in order, so a hand-edited claim, a deleted row or
        a demand that left the table all fail;
     2. every measured count may only grow (the register is append-only; a smaller number means the register lost
        rows or the artifact was rewritten from a different corpus);
     3. a subject the artifact measured as ZERO rows must still be zero. This is the displacement and refusal
        evidence: "the rival never used this number" is what authorizes taking it, and if it has started firing,
        the demand needs re-arguing rather than re-wording.

   Volatile columns (rows, connections, distinct_mapping_applied, distinct_pkt_len, timestamps) and the four
   provenance headers (sha256/rows/connections/span) are compared as monotone, not as equal.
   Usage: node tools/check_census_reproduction.js <shippedArtifact> <freshRender> [column,column,...]
   Exit 0 = the artifact still reproduces; exit 1 = it does not, with the offending rows printed. */
'use strict';
const fs = require('fs');

const args = process.argv.slice(2);
const SUBSET = args.includes('--subset');
const positional = args.filter((a) => !a.startsWith('--'));
const [artifactPath, freshPath, volatileArg] = positional;
if (!artifactPath || !freshPath) {
  console.error('usage: node tools/check_census_reproduction.js <shippedArtifact> <freshRender> [volatileCols] [--subset]');
  console.error('  --subset  judge an artifact that predates a later increment: subjects the fresh render adds are');
  console.error('            reported, not failed; every claim the artifact does make is still checked.');
  process.exit(2);
}
// Default volatile columns: everything the register's growth moves. Everything left is a claim. Both census
// shapes are covered — the shop census counts rows/connections per wire, the lobby census splits the same
// measurement into rows_at_raw/rows_at_logical and adds a qualitative walk_state, which stays a claim.
const VOLATILE = new Set((volatileArg || 'rows,connections,rows_at_raw,rows_at_logical,'
  + 'distinct_mapping_applied,distinct_pkt_len_b,distinct_pkt_len,first_timestamp_utc,last_timestamp_utc').split(','));

function parse(file) {
  const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/);
  const meta = new Map();
  const rows = [];
  let header = null;
  for (const line of lines) {
    if (line === '') continue;
    if (line.startsWith('#')) {
      const m = /^#\s*([A-Za-z0-9_ ]+?):\s*(.*)$/.exec(line);
      if (m) meta.set(m[1].trim(), m[2].trim());
      continue;
    }
    const f = line.split('\t');
    if (!header) { header = f; continue; }
    const obj = {};
    header.forEach((h, i) => { obj[h] = f[i] === undefined ? '' : f[i]; });
    obj.__key = f.join('|');
    rows.push(obj);
  }
  return { meta, header, rows };
}

const art = parse(artifactPath);
const fresh = parse(freshPath);
const failures = [];
const notes = [];

// 1. the claim columns. Compared as a KEYED MAP, not by line number: a new demand legitimately inserts subject
//    rows, and pairing the two files by index would then compare a shop wire against an unrelated cube wire and
//    report the register as if it had lost and grown rows at the same time.
const claimCols = art.header.filter((h) => !VOLATILE.has(h));
const freshClaimCols = fresh.header.filter((h) => !VOLATILE.has(h));
if (freshClaimCols.join(',') !== claimCols.join(',')) {
  failures.push('HEADER DRIFT: the generator changed its columns.\n  artifact: ' + claimCols.join(',')
    + '\n  fresh:    ' + freshClaimCols.join(','));
}
const claimOf = (r) => claimCols.map((c) => r[c]).join(' | ');
const indexByClaim = (parsed) => {
  const m = new Map();
  for (const r of parsed.rows) {
    const k = claimOf(r);
    if (m.has(k)) failures.push('DUPLICATE CLAIM: ' + k + ' is rendered twice, so the census is not keyed by its own claims.');
    m.set(k, r);
  }
  return m;
};
const aIdx = indexByClaim(art);
const fIdx = indexByClaim(fresh);
const dropped = [], added = [];
for (const k of aIdx.keys()) if (!fIdx.has(k)) dropped.push(k);
for (const k of fIdx.keys()) if (!aIdx.has(k)) added.push(k);
if (dropped.length) {
  failures.push('CLAIMS THE FRESH RENDER NO LONGER MAKES (' + dropped.length + '): the artifact asserts subjects the '
    + 'shipped generator does not produce.\n  ' + dropped.slice(0, 10).join('\n  '));
}
if (added.length) {
  const line = 'CLAIMS THE ARTIFACT IS MISSING (' + added.length + '): the shipped walk now covers subjects the '
    + 'frozen census never measured (a demand was added or a rival reappeared after this artifact was rendered).\n  '
    + added.slice(0, 12).join('\n  ')
    + '\n  re-render it: node <generator> bin/Logs/Agent/opcodes_seen.tsv <artifact>';
  if (SUBSET) notes.push('SUBSET COVERAGE: the fresh render adds ' + added.length + ' subject(s) this artifact predates'
    + ' (a later increment demanded them). Accepted under --subset, listed for the record:\n  '
    + added.slice(0, 12).join('\n  '));
  else failures.push(line);
}
{
  // Order is the generator's enumeration. In subset mode it is compared over the subjects both files share.
  const shared = [...aIdx.keys()].filter((k) => fIdx.has(k));
  const fOrderShared = [...fIdx.keys()].filter((k) => aIdx.has(k));
  if (shared.join('\u0001') !== fOrderShared.join('\u0001')) {
    failures.push('ORDER DRIFT: the same ' + shared.length + ' shared claims appear in a different order, so the '
      + 'generator\'s enumeration changed and the artifact was not rebuilt from it.');
  }
}

// 2. counts monotone and 3. zero claims stay zero, for the subjects both files agree on. Every volatile column
//    that is a plain integer participates, which is what lets one comparator serve the shop census (rows /
//    connections) and the lobby census (rows_at_raw / rows_at_logical) without either naming its columns to it.
const numOf = (v) => { const x = Number(v); return Number.isFinite(x) ? x : null; };
const countCols = art.header.filter((h) => VOLATILE.has(h) && art.rows.some((r) => numOf(r[h]) !== null));
let regress = 0, revived = 0, compared = 0;
for (const [k, a] of aIdx) {
  const f = fIdx.get(k);
  if (!f) continue;
  compared++;
  for (const col of countCols) {
    const av = numOf(a[col]), fv = numOf(f[col]);
    if (av === null || fv === null) continue;
    if (fv < av) {
      regress++;
      if (regress <= 10) failures.push('COUNT SHRANK: ' + k + ' [' + col + '] was ' + av + ', now ' + fv
        + ' — the register lost rows, or this subject is counted through mapping_applied and the armed state moved.');
    }
    if (av === 0 && fv !== 0) {
      revived++;
      failures.push('ZERO CLAIM BROKEN: ' + k + ' [' + col + '] was measured as 0 and now measures ' + fv
        + ' — whatever took or refused that number cited its silence, and the silence has ended. Re-argue the demand.');
    }
  }
}
if (regress > 10) failures.push('... and ' + (regress - 10) + ' more shrunken counts.');
if (revived > 10) failures.push('... and ' + (revived - 10) + ' more broken zero claims.');

// provenance: only the four volatile headers may move, and only upward
for (const key of Object.keys(art.meta)) {
  if (['input_sha256', 'input_rows', 'input_connections', 'input_span', 'generated', 'Generated', 'Input'].includes(key)) continue;
  if (!(key in fresh.meta)) { failures.push('HEADER NOTE LOST: ' + key + ' is in the artifact, not in the fresh render.'); continue; }
  if (fresh.meta[key] !== art.meta[key]) {
    failures.push('HEADER NOTE DRIFT for "' + key + '":\n  artifact: ' + art.meta[key] + '\n  fresh:    ' + fresh.meta[key]);
  }
}
const artRows = numOf(art.meta.input_rows), freshRows = numOf(fresh.meta.input_rows);
if (artRows !== null && freshRows !== null && freshRows < artRows) {
  failures.push('CORPUS SHRANK: the artifact pinned input_rows=' + artRows + ', a fresh render sees ' + freshRows + '.');
}

console.log('census reproduction check: ' + artifactPath + ' vs a fresh render' + (SUBSET ? ' [--subset]' : ''));
console.log('  claim columns compared as equal: ' + claimCols.join(', '));
notes.forEach((n) => console.log('  note: ' + n));
console.log('  volatile columns compared as monotone: ' + [...VOLATILE].join(', '));
console.log('  rows: artifact ' + art.rows.length + ', fresh ' + fresh.rows.length
  + '; input_rows ' + (artRows === null ? '?' : artRows) + ' -> ' + (freshRows === null ? '?' : freshRows)
  + '; ' + compared + ' subjects compared pairwise');
if (failures.length) {
  failures.forEach((f) => console.log('FAIL ' + f));
  console.log('CENSUS DOES NOT REPRODUCE: ' + failures.length + ' problem(s).');
  process.exit(1);
}
console.log('PASS the artifact still reproduces: its ' + art.rows.length + ' claims are exactly what the shipped generator '
  + 'and walk produce now, no count went backwards, and every 0-row claim is still 0.');
