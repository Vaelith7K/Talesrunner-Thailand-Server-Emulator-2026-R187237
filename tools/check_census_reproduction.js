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
     2. every measured count may only grow, for a kind whose corpus only grows (see 2b);
     3. a subject the artifact measured as ZERO rows must still be zero. This is the displacement and refusal
        evidence: "the rival never used this number" is what authorizes taking it, and if it has started firing,
        the demand needs re-arguing rather than re-wording.

   2b. One premise in rule 2 was wrong, and Task 14.8 found it by being run: bin/Logs/Agent/opcodes_seen.tsv is
   append-only, but bin/Logs/Agent/protocol_dump.tsv is ROTATED by the capture writer (.tsv -> .1 -> .2 -> .3 ->
   .4, oldest dropped) and bin/Logs/Agent/Error is one file per boot that gets pruned. So a dump-derived subject
   can lose frames or vanish with nobody editing anything — measured on 2026-11-17T22:20:31Z, where the retained
   corpus went 20,514 -> 50,327 frames while the D-buy subject set went 36 -> 20 distinct keys, because the
   session that produced the older keys rotated out of the retained files (DW-013 / CAPTURE-1 carries that gap).
   The generator now classifies every kind it emits as append-only, rotating or static and publishes the list, and
   this comparator treats a vanished or shrunken ROTATING kind as evidence loss rather than a broken claim — but
   only when the # corpus_identity header (per-dump-file line count + sha256, plus every Error log's sha256)
   actually differs between the artifact and the fresh render. Same corpus and a smaller number is still a hard
   failure, append-only kinds are never tolerated whatever the corpus does, and an artifact rendered before the
   classification existed gets no relaxation at all. Forging the identity line buys an editor nothing that is
   checked here: the demand-authorising subjects (the A- and B- kinds) are register-derived and stay strict
   unconditionally.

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

// parse() keeps the '#' header lines in a Map, so reading them has to go through .get(). It did not: the
// provenance loop below indexed art.meta as a plain object, Object.keys() on a Map returns [], and both
// 'HEADER NOTE DRIFT' and 'CORPUS SHRANK' have therefore been unable to fire since this file was written — a
// check that silently never runs is worse than no check, because the runner prints as if it had. Every meta read
// here now goes through metaOf, and the loop iterates the Map's keys.
const metaOf = (parsed, key) => parsed.meta.get(key);

// 2b. the rotation allowance, decided before any comparison. All three conditions have to hold, and every one of
//     them is a fact about the files rather than about this script's mood: both renders must publish the
//     classification, the kind must be in the rotating list of BOTH (a kind that only the fresh generator calls
//     rotating was pinned as strict when the artifact was written), and the corpus must have measurably changed.
const artRotating = new Set((metaOf(art, 'rotating_kinds') || '').split(',').filter(Boolean));
const freshRotating = new Set((metaOf(fresh, 'rotating_kinds') || '').split(',').filter(Boolean));
const isRotatingKind = (kind) => !!metaOf(art, 'rotating_kinds') && !!metaOf(fresh, 'rotating_kinds')
	&& artRotating.has(kind) && freshRotating.has(kind);
const artCorpus = metaOf(art, 'corpus_identity'), freshCorpus = metaOf(fresh, 'corpus_identity');
const corpusRotated = !!(artCorpus && freshCorpus && artCorpus !== freshCorpus);
const loss = [];
const mayTolerateLoss = (kind) => corpusRotated && isRotatingKind(kind);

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
// The claim key starts with the kind column, which is what the rotation classification is keyed by.
const kindOf = (k) => k.split(' | ')[0];
const droppedHard = [], droppedRotated = [];
for (const k of dropped) (mayTolerateLoss(kindOf(k)) ? droppedRotated : droppedHard).push(k);
const addedHard = [], addedRotated = [];
for (const k of added) (mayTolerateLoss(kindOf(k)) ? addedRotated : addedHard).push(k);
droppedRotated.forEach((k) => loss.push('subject gone with its frames: ' + k));
addedRotated.forEach((k) => loss.push('subject new with new frames: ' + k));
if (droppedHard.length) {
  failures.push('CLAIMS THE FRESH RENDER NO LONGER MAKES (' + droppedHard.length + '): the artifact asserts subjects the '
    + 'shipped generator does not produce.\n  ' + droppedHard.slice(0, 10).join('\n  '));
}
if (addedHard.length) {
  const line = 'CLAIMS THE ARTIFACT IS MISSING (' + addedHard.length + '): the shipped walk now covers subjects the '
    + 'frozen census never measured (a demand was added or a rival reappeared after this artifact was rendered).\n  '
    + addedHard.slice(0, 12).join('\n  ')
    + '\n  re-render it: node <generator> bin/Logs/Agent/opcodes_seen.tsv <artifact>';
  if (SUBSET) notes.push('SUBSET COVERAGE: the fresh render adds ' + addedHard.length + ' subject(s) this artifact predates'
    + ' (a later increment demanded them). Accepted under --subset, listed for the record:\n  '
    + addedHard.slice(0, 12).join('\n  '));
  else failures.push(line);
}
{
  // Order is the generator's enumeration. In subset mode it is compared over the subjects both files share.
  // Dump-derived subjects are ranked by their own counts (the C-body and D-buy enumerations sort by frames), so a
  // rotated corpus re-ranks them without anyone touching the generator. That re-ranking is part of the same
  // evidence loss recorded in `loss`; the strict kinds stay pinned in order whatever the corpus does.
  const shared = [...aIdx.keys()].filter((k) => fIdx.has(k) && !mayTolerateLoss(kindOf(k)));
  const fOrderShared = [...fIdx.keys()].filter((k) => aIdx.has(k) && !mayTolerateLoss(kindOf(k)));
  if (shared.join('\u0001') !== fOrderShared.join('\u0001')) {
    failures.push('ORDER DRIFT: the same ' + shared.length + ' shared claims appear in a different order, so the '
      + 'generator\'s enumeration changed and the artifact was not rebuilt from it.');
  }
}

// 2. counts monotone and 3. zero claims stay zero, for the subjects both files agree on. Every volatile column
//    that is a plain integer participates, which is what lets one comparator serve the shop census (rows /
//    connections) and the lobby census (rows_at_raw / rows_at_logical) without either naming its columns to it.
//    A shrunken count on a rotating kind with a changed corpus is evidence loss and lands in `loss`; the zero
//    claim stays strict for every kind, because a subject that measured nothing and now measures something is a
//    NEW OBSERVATION — rotation can only take data away, so growth never needs excusing.
const numOf = (v) => { const x = Number(v); return Number.isFinite(x) ? x : null; };
const countCols = art.header.filter((h) => VOLATILE.has(h) && art.rows.some((r) => numOf(r[h]) !== null));
let regress = 0, revived = 0, compared = 0, rotatedCounts = 0;
for (const [k, a] of aIdx) {
  const f = fIdx.get(k);
  if (!f) continue;
  compared++;
  const tolerated = mayTolerateLoss(kindOf(k));
  for (const col of countCols) {
    const av = numOf(a[col]), fv = numOf(f[col]);
    if (av === null || fv === null) continue;
    if (fv < av) {
      if (tolerated) { rotatedCounts++; continue; }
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
if (rotatedCounts) loss.push(rotatedCounts + ' count(s) on rotating kinds went down with the rotated frames');

// provenance: only the volatile and classification headers may move, and the register-size header only upward.
//
// One header is a restatement rather than a claim: the shop and lobby census generators both close with
// "# measured 74 subjects: {\"traffic\":54,\"zero\":20}", whose KEY carries the subject count. That number moves
// with the register for the same reason the exempt input_rows header does, and pinning it equal would report a
// live client session as an edited claim — measured on 2026-11-18, where this check, dead until the Map-access
// bug was fixed, failed the frozen pre-14.8 shop census on that one note alone. It is not exempted blind: the
// note is instead required to be TRUE of the file it sits in, in both renders, so a hand-edited summary still
// fails and a growing corpus does not.
const SUMMARY_NOTE = /^measured (\d+) subjects$/;
function verifySummaryNote(parsed, label) {
  for (const [key, value] of parsed.meta) {
    const m = SUMMARY_NOTE.exec(key);
    if (!m) continue;
    const claimed = Number(m[1]);
    let cats;
    try { cats = JSON.parse(value); } catch (e) { cats = null; }
    if (!cats || typeof cats !== 'object') {
      failures.push('SUMMARY NOTE UNREADABLE in the ' + label + ': "' + key + '" carries ' + value
        + ', which is not the category tally the generator writes.');
      continue;
    }
    const sum = Object.keys(cats).reduce((a, k) => a + Number(cats[k]), 0);
    if (sum !== claimed || parsed.rows.length !== claimed) {
      failures.push('SUMMARY NOTE FALSE in the ' + label + ': "' + key + '" tallies ' + JSON.stringify(cats)
        + ' = ' + sum + ' while the file itself holds ' + parsed.rows.length + ' subject rows.');
    }
  }
}
verifySummaryNote(art, 'artifact');
verifySummaryNote(fresh, 'fresh render');

for (const [key, artNote] of art.meta) {
  if (['input_sha256', 'input_rows', 'input_connections', 'input_span', 'generated', 'Generated', 'Input',
    'rotating_kinds', 'append_only_kinds', 'static_kinds', 'corpus_identity'].includes(key)) continue;
  if (SUMMARY_NOTE.test(key)) continue;
  const freshNote = metaOf(fresh, key);
  if (!fresh.meta.has(key)) { failures.push('HEADER NOTE LOST: ' + key + ' is in the artifact, not in the fresh render.'); continue; }
  if (freshNote !== artNote) {
    failures.push('HEADER NOTE DRIFT for "' + key + '":\n  artifact: ' + artNote + '\n  fresh:    ' + freshNote);
  }
}
const artRows = numOf(metaOf(art, 'input_rows')), freshRows = numOf(metaOf(fresh, 'input_rows'));
if (artRows !== null && freshRows !== null && freshRows < artRows) {
  failures.push('CORPUS SHRANK: the artifact pinned input_rows=' + artRows + ', a fresh render sees ' + freshRows + '.');
}

console.log('census reproduction check: ' + artifactPath + ' vs a fresh render' + (SUBSET ? ' [--subset]' : ''));
console.log('  claim columns compared as equal: ' + claimCols.join(', '));
notes.forEach((n) => console.log('  note: ' + n));
console.log('  volatile columns compared as monotone: ' + [...VOLATILE].join(', '));
console.log('  rotation allowance: kind lists ' + (metaOf(art, 'rotating_kinds') && metaOf(fresh, 'rotating_kinds') ? 'published by both renders' : 'ABSENT (strict)')
  + ', corpus_identity ' + (!artCorpus || !freshCorpus ? 'ABSENT (strict)' : corpusRotated ? 'CHANGED (dump/Error files differ)' : 'identical (strict)'));
if (loss.length) {
  console.log('  EVIDENCE LOSS DISCLOSED — ' + loss.length + ' rotating-kind change(s) that the rotated capture corpus,');
  console.log('  not this increment, is responsible for (DW-013 / CAPTURE-1):');
  loss.slice(0, 25).forEach((l) => console.log('    - ' + l));
  if (loss.length > 25) console.log('    - ... and ' + (loss.length - 25) + ' more.');
}
console.log('  rows: artifact ' + art.rows.length + ', fresh ' + fresh.rows.length
  + '; input_rows ' + (artRows === null ? '?' : artRows) + ' -> ' + (freshRows === null ? '?' : freshRows)
  + '; ' + compared + ' subjects compared pairwise');
if (failures.length) {
  failures.forEach((f) => console.log('FAIL ' + f));
  console.log('CENSUS DOES NOT REPRODUCE: ' + failures.length + ' problem(s).');
  process.exit(1);
}
console.log('PASS the artifact reproduces' + (loss.length
  ? ' with ' + loss.length + ' EVIDENCE-LOSS CHANGE(S) DISCLOSED ABOVE, all of them rotating kinds with a proven corpus change'
  : '') + ': every claim the strict kinds make is exactly what the shipped generator and walk produce now, no'
  + ' append-only count went backwards, and every 0-row claim is still 0.');
