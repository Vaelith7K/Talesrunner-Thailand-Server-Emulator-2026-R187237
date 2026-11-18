#!/usr/bin/env node
// Task 14.8-E — build the §5 executed scenario matrix for the equip lifecycle.
//
// §5 says "Do not count source inspection as an executed test". The in-memory state rule of the equip/save
// lifecycle is MyRoomHandle.MergeWireKeepMaxIntoAccount + OverlayUnlessMaxValue: the shipped functions whose
// whole job is "what does this request do to the worn slots of each store", and the only ones on that path
// executable without a database, a socket, a client or a server.
//
// This generator
//   1. extracts BOTH bodies verbatim from the working tree and from 1ee6667 and reports whether the two trees
//      hold the same rule text — a regression claim about the memory transition has to be measured,
//   2. measures the marker census (how often the Owner's own client puts 0 / 65535 / a kind into a half slot)
//      out of bin/Logs/Agent/protocol_dump.tsv* as TEXT, so the scenario inputs are the ones real traffic uses
//      rather than invented ones — the 15-value halves in A6/A7/X1/M1/N1/X5 are copied out of the server's own
//      "SaveCharSetting RAW" lines of the 2026-11-18 04:21 boot,
//   3. derives every expectation here in JS, from the rule as documented at MyRoomHandle.cs:207-209
//      ("65535 = keep previous"), independently of the shipped text it then runs, and
//   4. emits one C# file that runs each scenario through the EXTRACTED shipped bodies and prints
//      scenario / expected / actual / PASS-FAIL-BLOCKED / verification level.
//
// A disagreement therefore has exactly one meaning: the derivation is wrong, or the shipped rule is not what
// its own summary comment says. Both are findings; neither can produce a quiet green.
//
// Why every wire half spells out its KEEP markers: the shipped rule is 0 = clear, kind = wear, 65535 = keep, so
// a half left blank is a half that unequips everything. That behaviour is worth showing on its own (row Z1), but
// it is not what "this request does not touch that store" means.
//
// The only textual substitution is the parameter TYPE of MergeWireKeepMaxIntoAccount, Account -> AccountHolder:
// Account owns a database session and cannot be built offline. The body is pasted unchanged, and the emitted
// merge_body_chars line lets the runner re-derive it from the file.
'use strict';
const fs = require('fs');
const path = require('path');
const cp = require('child_process');

const repo = path.resolve(__dirname, '..');
const outDir = process.argv[2];
if (!outDir) {
  console.error('usage: node tools/task14_8e_gen_matrix.js <output-dir>');
  process.exit(2);
}
fs.mkdirSync(outDir, { recursive: true });

const REL = 'AgentServer/AgentServer.Packet/MyRoomHandle.cs';
const SIGS = {
  Merge: 'private static void MergeWireKeepMaxIntoAccount(Account user, AdvancedAvatarInfo wire)',
  Overlay: 'private static void OverlayUnlessMaxValue(ref AvatarInfo dest, AvatarInfo src)',
};

function method(text, sig) {
  const i = text.indexOf(sig);
  if (i < 0) throw new Error('signature not found in source: ' + sig.slice(0, 60));
  const lineStart = text.lastIndexOf('\n', i) + 1;
  let j = text.indexOf('{', i);
  let d = 0;
  let started = false;
  const from = j;
  for (; j < text.length; j++) {
    if (text[j] === '{') { d++; started = true; }
    else if (text[j] === '}') { d--; if (started && d === 0) { j++; break; } }
  }
  return { body: text.slice(from, j).replace(/\r\n/g, '\n'), lineNo: text.slice(0, lineStart).split('\n').length };
}

const current = fs.readFileSync(path.join(repo, REL), 'utf8').replace(/\r\n/g, '\n');
const baseline = cp.execSync('git show 1ee6667:' + REL, { cwd: repo, maxBuffer: 1 << 28 }).toString('utf8').replace(/\r\n/g, '\n');
const curMerge = method(current, SIGS.Merge);
const curOverlay = method(current, SIGS.Overlay);
const baseMerge = method(baseline, SIGS.Merge);
const baseOverlay = method(baseline, SIGS.Overlay);
const ruleSame = curMerge.body === baseMerge.body && curOverlay.body === baseOverlay.body;
if (!ruleSame) {
  console.error('NOTE: baseline and current merge/overlay text differ; the rows below run the CURRENT text and');
  console.error('      the harness prints identical_to_baseline=no. Do not call the table a rule comparison.');
}
// The extracted text must still be the shipped text when the harness compiles, so quote the source lines the
// runner can re-check with sed.
const srcMergeLine = 'AccountHolder user, AdvancedAvatarInfo wire)';
if (!curMerge.body.includes('OverlayUnlessMaxValue(ref real, wire.m_realAvatarInfo);')) {
  throw new Error('the extracted merge body no longer calls the overlay it is documented to call; re-read it');
}

// ---------------------------------------------------------------- the Owner's own marker census
const PAD = 130;
const RS = 4;
const HALF = 15 * 2 + 7 * 2 + 2 + PAD;
const MODE_AT = RS + 8 + 2 * HALF;
const RECORD_COUNT_AT = 376;
const RECORDS_AT = 380;

function hexToBytes(s) {
  s = (s || '').trim().replace(/-/g, '');
  if (!/^[0-9A-Fa-f]*$/.test(s) || s.length % 2 || s.length === 0) return null;
  return Buffer.from(s, 'hex');
}

const dumpFiles = fs
  .readdirSync(path.join(repo, 'bin/Logs/Agent'))
  .filter((n) => /^protocol_dump\.tsv(\.\d+)?$/.test(n))
  .sort((a, b) => (a === 'protocol_dump.tsv' ? -1 : b === 'protocol_dump.tsv' ? 1 : a.localeCompare(b)));

const marker = { real: { clear: 0, keep: 0, kind: 0 }, cos: { clear: 0, keep: 0, kind: 0 } };
const modeCount = {};
let frames = 0;
for (const f of dumpFiles) {
  const lines = fs.readFileSync(path.join(repo, 'bin/Logs/Agent', f), 'utf8').split('\n');
  const hdr = (lines[0] || '').split('\t');
  const at = (r, n) => r[hdr.indexOf(n)];
  for (const raw of lines.slice(1)) {
    const c = raw.split('\t');
    if (c.length < hdr.length) continue;
    if (at(c, 'dir') !== 'C->S') continue;
    if (at(c, 'raw_opcode') !== '1299' || at(c, 'inner_raw_unresolved') !== '11') continue;
    const b = hexToBytes(at(c, 'hex'));
    if (!b || b.length < RECORD_COUNT_AT + 4) continue;
    const r = b.readInt32LE(RECORD_COUNT_AT);
    if (r < 0 || RECORDS_AT + 8 * r + 1 !== b.length) continue;
    frames++;
    modeCount[b[MODE_AT]] = (modeCount[b[MODE_AT]] || 0) + 1;
    for (const [half, base] of [['real', RS + 8], ['cos', RS + 8 + HALF]]) {
      for (let i = 0; i < 15; i++) {
        const v = b.readUInt16LE(base + i * 2);
        marker[half][v === 0 ? 'clear' : v === 65535 ? 'keep' : 'kind']++;
      }
    }
  }
}
if (frames === 0) {
  console.error('FATAL: no retained SaveCharSetting frame passed the measured record-block geometry, so the');
  console.error('       marker census below is empty and every scenario input would be invented. Stop.');
  process.exit(1);
}

// ---------------------------------------------------------------- spec helpers (JS side)
const P15 = Array.from({ length: 15 }, (_, i) => 'p' + i);
const A7 = Array.from({ length: 7 }, (_, i) => 'a' + i);
const KEYS = P15.concat(A7, ['e']);
const KEEP_ALL = KEYS.map((k) => k + '=KEEP').join(',');
/** every slot keeps except the listed overrides, which come later in the string and therefore win */
function kw(overrides) {
  return overrides ? KEEP_ALL + ',' + overrides : KEEP_ALL;
}
/** the 15 part values exactly as the server's own RAW line printed them; 65535 becomes the keep marker */
function half15(csv) {
  return csv.split(',').map((v, i) => 'p' + i + '=' + (v === '65535' ? 'KEEP' : v)).join(',');
}
/** the worn view of such a half: the slots a store would actually hold after that request */
function worn(csv) {
  return csv.split(',').map((v, i) => [i, Number(v)]).filter((x) => x[1] !== 0 && x[1] !== 65535).map((x) => 'p' + x[0] + '=' + x[1]).join(',');
}
function parse(spec) {
  const m = {};
  for (const t of (spec || '').split(',').filter(Boolean)) {
    const i = t.indexOf('=');
    m[t.slice(0, i)] = t.slice(i + 1);
  }
  return m;
}
/** the rule as documented at MyRoomHandle.cs:207-209, applied to one half */
function applyHalf(wireSpec, memSpec) {
  const wire = parse(wireSpec);
  const mem = parse(memSpec);
  const out = {};
  for (const k of KEYS) {
    const memV = mem[k] === undefined || mem[k] === 'KEEP' ? 0 : Number(mem[k]);
    if (wire[k] === undefined) out[k] = 0;
    else if (wire[k] === 'KEEP') out[k] = memV;
    else out[k] = Number(wire[k]);
  }
  return out;
}
function render(m) {
  return KEYS.filter((k) => m[k]).map((k) => k + '=' + m[k]).join(',');
}
function memView(spec) {
  const m = parse(spec);
  const out = {};
  for (const k of KEYS) out[k] = m[k] === undefined || m[k] === 'KEEP' ? 0 : Number(m[k]);
  return out;
}
function moved(wireSpec, memSpec) {
  const before = memView(memSpec);
  const after = applyHalf(wireSpec, memSpec);
  return KEYS.some((k) => before[k] !== after[k]) ? 'yes' : 'no';
}

// Copied verbatim from bin/Logs/Agent/Warning/20261118_041952_Agent.log
const RAW1 = '17,65535,3702,0,3480,4061,2755,2874,3881,2396,18043,1153,2211,2212,65535';
const RAW1_COS = '17,65535,0,0,0,0,65535,65535,0,65535,0,0,0,65535,65535';
const RAW2 = '17,65535,2927,2202,2970,2050,0,2381,3411,0,0,0,0,0,65535';

// [id, area, scenario, wireReal, wireCos, wireMode, memReal, memCos, memMode, note]
const cases = [
  ['A1', 'Avatar equip', 'nothing worn; the request wears top-body (part 2) 3702 and keeps every other slot',
    kw('p2=3702'), KEEP_ALL, 0, '', '', 0, 'the rule under test is 0 = clear, kind = wear, 65535 = keep'],
  ['A2', 'Avatar replace', 'part 2 = 3702; the request wears 2927 there instead',
    kw('p2=2927'), KEEP_ALL, 0, 'p2=3702', '', 0, 'the replaced kind must be gone from the store'],
  ['A3', 'Avatar unequip', 'part 2 = 2927; the request sends the clear marker 0',
    kw('p2=0'), KEEP_ALL, 0, 'p2=2927', '', 0, 'this is the row a stuck unequip would fail'],
  ['A4', 'Avatar re-equip', 'after that clear, the request wears 2927 again',
    kw('p2=2927'), KEEP_ALL, 0, '', '', 0, 'the store accepts the kind again in the same slot'],
  ['A5', 'Avatar keep-marker', 'part 2 = 2927; the request sends 65535 there',
    kw('p2=KEEP'), KEEP_ALL, 0, 'p2=2927', '', 0,
    'the marker this client uses for a slot it is not asserting: measured ' + marker.real.keep + ' of ' + frames * 15 + ' avatar slots'],
  ['A6', 'Avatar whole outfit', "the exact 15 values the Owner's client sent at 2026-11-18 04:21:07.260, onto an empty store",
    half15(RAW1) + ',' + A7.map((k) => k + '=KEEP').join(',') + ',e=KEEP', KEEP_ALL, 0, '', '', 0,
    'that request logged realTop=3702; the harness must agree with the running server'],
  ['A7', 'Avatar whole outfit, later frame', "the same account's next save at 04:21:13.130, onto an empty store",
    half15(RAW2) + ',' + A7.map((k) => k + '=KEEP').join(',') + ',e=KEEP', KEEP_ALL, 0, '', '', 0,
    'that request logged realTop=2927'],
  ['A8', 'Avatar replace over the Owner outfit', 'the 04:21:07 outfit is worn; the 04:21:13 request is applied over it',
    half15(RAW2) + ',' + A7.map((k) => k + '=KEEP').join(',') + ',e=KEEP', KEEP_ALL, 0,
    worn(RAW1), '', 0,
    'two consecutive saves from the same session, the second replacing what the first wore'],
  ['C1', 'Costume equip', 'nothing worn in either store; the request wears costume part 2 = 2927',
    KEEP_ALL, kw('p0=17,p2=2927'), 1, '', '', 0, 'the store the request names is the store that changes'],
  ['C2', 'Costume replace', 'costume part 2 = 2927; the request wears 5054 there',
    KEEP_ALL, kw('p2=5054'), 1, '', 'p2=2927', 1, ''],
  ['C3', 'Costume unequip', 'costume part 2 = 5054; the request clears it',
    KEEP_ALL, kw('p2=0'), 1, '', 'p2=5054', 1, ''],
  ['C4', 'Costume re-equip', 'after that clear, the request wears 5054 again',
    KEEP_ALL, kw('p2=5054'), 1, '', '', 1, ''],
  ['X1', 'Costume must not overwrite Avatar', "both stores hold the Owner's own 04:21:07 halves; the request changes ONLY the costume top-body to 2927",
    KEEP_ALL, kw('p2=2927'), 1, worn(RAW1), worn(RAW1_COS), 1,
    'the Bug B assertion: the avatar half must come out unchanged in every accessor and in every named field LayoutKind.Explicit overlaps onto them'],
  ['X2', 'Avatar must not overwrite Costume', 'the request changes only the avatar top-body and keeps every costume slot',
    kw('p0=17,p2=3702'), KEEP_ALL, 0, worn(RAW1), worn(RAW1_COS), 0, ''],
  ['X3', 'One kind in both stores', 'avatar and costume both wear 2927; the request replaces the avatar one with 3702',
    kw('p2=3702'), KEEP_ALL, 0, 'p2=2927', 'p2=2927', 0, 'a shared kind value must not be treated as a shared slot'],
  ['X4', 'Both halves in one request', 'one request asserts both stores; the shipped merge overlays real first, then costume',
    kw('p2=3702,a3=4061'), kw('p2=2927,e=1234'), 1, 'p2=2927', 'p2=3702', 0,
    'each half takes its own values and neither leaks into the other'],
  ['X5', 'Costume edit over a full avatar outfit', "the ordering the Owner reports as the costume bug: assert only costume parts, keep every avatar slot",
    KEEP_ALL, kw('p2=5054,p8=3881'), 1, worn(RAW1), worn(RAW1_COS), 0,
    'the avatar half must come out identical to how it went in, in every accessor and every overlapped named field'],
  ['M1', 'Mode toggle moves nothing', 'the request only flips costume mode, both halves asserted with keep markers',
    KEEP_ALL, KEEP_ALL, 0, worn(RAW1), worn(RAW1_COS), 1,
    'the mode is a selection, not a transfer: the rule copies it and leaves both stores alone'],
  ['U1', 'Unrelated slots untouched', 'the request asserts only game accessory 3 and the effect item',
    kw('a3=4061,e=1234'), KEEP_ALL, 0, 'p2=3702,a0=500', '', 0, 'the part array, the accessory array and the effect slot are three arrays'],
  ['U2', 'Unrelated slots, clear one accessory', 'the request clears accessory 0 and keeps everything else',
    kw('a0=0'), KEEP_ALL, 0, 'a0=500,a6=2211', '', 0, ''],
  ['N1', 'No-op save', 'the request asserts nothing at all in either half (every slot 65535)',
    KEEP_ALL, KEEP_ALL, 0, worn(RAW1), worn(RAW1_COS), 0,
    'a save that asserts nothing cannot be what empties a store'],
  ['Z1', 'All-zero half clears the store', 'the request sends 0 in every slot of the avatar half, with no keep markers at all',
    '', KEEP_ALL, 0, worn(RAW1), worn(RAW1_COS), 0,
    'HAZARD ROW: under the shipped rule an all-zero half unequips the whole store. The Owner traffic uses 65535 instead, measured '
    + marker.real.keep + ' avatar and ' + marker.cos.keep + ' costume slots.'],
];

// rows the directive demands that this instrument cannot execute — reported, never dressed up as a pass
const blocked = [
  ['P1', 'Persistence', 'the request is written to the character-setting store and read back',
    'the stored row carries the (half, slot, kind) the memory holds after the merge',
    'The procedure itself is never executed by this task - the database is read-only here, so the write is unexecuted. '
    + 'What is measured instead is its rule as written in the retained schema text: tools/task14_8e_sp_persistence_model.js '
    + 'replays usp_myRoomSetCharacterSetting / usp_myRoomSetCostumeCharacterSetting against the stored rows the Owner\'s own '
    + 'server read back (70 avatar + 57 costume row reads) and agrees 127/127. Closing this row needs the procedure executed, '
    + 'which is an Owner-authorized action on a scratch database, not a read of the production one.'],
  ['P2', 'Persistence', 'a row written before this task is loaded by a later server',
    'the loader rebuilds the same two halves the writer stored',
    'The loader is the inline SELECT at AgentServer/AgentServer.Packet/ItemHandle.cs:281-298 (byte-identical to the baseline) '
    + 'and its output is the GET_AVATAR rows the Owner\'s boots logged - 94 of them, paired against the memory each boot had '
    + 'by tools/task14_8e_log_reconcile.js with 0 deviations over 273 checks. What stays uncheckable offline is a row last '
    + 'written by a binary older than every retained log, because nothing shows what its writer left there.'],
  ['R2', 'Reconnect reconstruction', 'relog with no save in between',
    'memory is reconstructed identical to the pre-disconnect state',
    'Reconstruction runs the same loader as P2, so the modelled half is covered by the same 273-check reconciliation; the '
    + 'relog itself is not in the retained traffic - no boot pair in bin/Logs brackets a disconnect/reconnect for one account '
    + 'with a save before and a GET_AVATAR after. Needs either that window in a future Owner session or the stored rows read '
    + 'directly, which this task must not do.'],
  ['R3', 'Reconnect reconstruction', 'relog after a costume-mode toggle only',
    'the mode survives and both halves survive untouched',
    'Same loader as P2, but the mode column has its own path: the request carries it as a single bool (measured 52 frames at '
    + '0 and 42 at 1 across the 94), and no retained GET_AVATAR window brackets a mode-only save with a relog, so whether the '
    + 'stored mode survives a relog is unexecuted here. Exact missing evidence: one save that changes only the mode, followed '
    + 'by a reconnect, in a boot the Owner captures.'],
  ['E1', 'Equip answer', 'what the client is told when the store refuses an equip',
    'an answer it can act on, or a silence it can time out on',
    'Level 6 only: the Owner runs the Client. The measurable half is already in reports/Task14 (14.8-C: 7 requests for 6 refusals once the swallow was removed)'],
  ['T1', 'Record block routing', "the client's own (b0,b1) flags name which store each record belongs to",
    'the server reads the flags and routes by them',
    'MEASURED rather than blocked on the wire: 94/94 frames put every kind in exactly one half and never flag the other (reports/Task14/evidence/Task14_8e_record_census_measured.tsv), and neither tree parses that tail as a list of pairs (tools/task14_8e_gen_walk_ab.js). The store is chosen by which half of the frame the value sits in, and on this traffic the two rules cannot disagree'],
];

// ---------------------------------------------------------------- emitted harness
const L = [];
const P = (s) => L.push(s);
const esc = (s) => String(s).replace(/\\/g, '\\\\').replace(/"/g, '\\"');
P('// GENERATED by tools/task14_8e_gen_matrix.js — do not edit. Task 14.8-E executed scenario matrix.');
P('//');
P('// Both bodies below are pasted verbatim from ' + REL + ':');
P('//   MergeWireKeepMaxIntoAccount  working tree line ' + curMerge.lineNo);
P('//   OverlayUnlessMaxValue        working tree line ' + curOverlay.lineNo);
P('// The shipped merge takes the production Account type; offline it is re-typed as AccountHolder, which holds');
P('// the one public field the body touches (' + srcMergeLine.replace(/"/g, '') + '). No other edit.');
P('// 1ee6667 holds ' + (ruleSame ? 'THE SAME rule text, so none of the rows below is a regression demonstration.' : 'a DIFFERENT rule text.') + ' The regression question about');
P('// this rule is answered by that line, not by the rows.');
P('//');
P('// Inputs use the markers the Owner\'s own client sends. Measured over ' + frames + ' retained frames, per half and');
P('// per slot of 15: avatar ' + JSON.stringify(marker.real) + ', costume ' + JSON.stringify(marker.cos) + ',');
P('// mode byte ' + JSON.stringify(modeCount) + '.');
P('//');
P('// The expected column is derived in the generator from the rule as documented at ' + REL + ':207-209, not from');
P('// the bodies pasted here, so a PASS means the shipped code does what its own summary says it does.');
P('using System;');
P('using System.Collections.Generic;');
P('using System.Globalization;');
P('using System.Runtime.InteropServices;');
P('using TRCommon;');
P('');
P('namespace Harness');
P('{');
P('\t/// <summary>Stands in for the production Account only as far as the extracted body needs: the one field');
P('\t/// the body reads and writes.</summary>');
P('\tinternal sealed class AccountHolder');
P('\t{');
P('\t\tpublic AdvancedAvatarInfo advancedAvatarInfo;');
P('\t}');
P('');
P('\tinternal static class Extracted');
P('\t{');
P('\t\t// ---- ' + REL + ':' + curMerge.lineNo + ' — verbatim except Account -> AccountHolder in the header ----');
P('\t\tpublic static void MergeWireKeepMaxIntoAccount(AccountHolder user, AdvancedAvatarInfo wire)' + ' ' + curMerge.body);
P('');
P('\t\t// ---- ' + REL + ':' + curOverlay.lineNo + ' — verbatim ----');
P('\t\tpublic static void OverlayUnlessMaxValue(ref AvatarInfo dest, AvatarInfo src)' + ' ' + curOverlay.body);
P('\t}');
P('');
P('\tinternal static class Program');
P('\t{');
P('\t\tprivate const ushort Keep = ushort.MaxValue;');
P('');
P('\t\tprivate static int pass;');
P('\t\tprivate static int fail;');
P('\t\tprivate static int blocked;');
P('');
P('\t\tprivate static void Main()');
P('\t\t{');
P('\t\t\tLine("RULE", "source", "' + REL + '");');
P('\t\t\tLine("RULE", "merge_line", ' + curMerge.lineNo + ');');
P('\t\t\tLine("RULE", "overlay_line", ' + curOverlay.lineNo + ');');
P('\t\t\tLine("RULE", "merge_body_chars", ' + curMerge.body.length + ');');
P('\t\t\tLine("RULE", "overlay_body_chars", ' + curOverlay.body.length + ');');
P('\t\t\tLine("RULE", "identical_to_baseline_1ee6667", "' + (ruleSame ? 'yes' : 'no') + '");');
P('\t\t\tLine("MARKERS", "frames", ' + frames + ');');
P('\t\t\tLine("MARKERS", "avatar_clear_0", ' + marker.real.clear + ');');
P('\t\t\tLine("MARKERS", "avatar_keep_65535", ' + marker.real.keep + ');');
P('\t\t\tLine("MARKERS", "avatar_kind", ' + marker.real.kind + ');');
P('\t\t\tLine("MARKERS", "costume_clear_0", ' + marker.cos.clear + ');');
P('\t\t\tLine("MARKERS", "costume_keep_65535", ' + marker.cos.keep + ');');
P('\t\t\tLine("MARKERS", "costume_kind", ' + marker.cos.kind + ');');
P('\t\t\tLine("MARKERS", "mode_bytes", "' + esc(JSON.stringify(modeCount)) + '");');
P('');
for (const c of cases) {
  const [id, area, scenario, wireReal, wireCos, wireMode, memReal, memCos, memMode, note] = c;
  const expReal = render(applyHalf(wireReal, memReal));
  const expCos = render(applyHalf(wireCos, memCos));
  const rm = moved(wireReal, memReal);
  const cm = moved(wireCos, memCos);
  P('\t\tRun("' + id + '", "' + esc(area) + '", "' + esc(scenario) + '", "' + esc(note) + '", "'
    + esc(wireReal) + '", "' + esc(wireCos) + '", ' + wireMode + ', "' + esc(memReal) + '", "' + esc(memCos) + '", '
    + memMode + ', "' + esc(expReal) + '", "' + esc(expCos) + '", ' + (wireMode ? 'true' : 'false') + ', "' + rm + '", "' + cm + '");');
}
P('\t\tRunNull("G1", "Guards", "the account has no outfit object yet, the account itself is null, the request is null", "no change and no throw in all three");');
P('');
for (const b of blocked) {
  P('\t\tBlocked("' + b[0] + '", "' + esc(b[1]) + '", "' + esc(b[2]) + '", "' + esc(b[3]) + '", "' + esc(b[4]) + '");');
}
P('');
P('\t\t\tLine("SUMMARY", "executed_pass", pass);');
P('\t\t\tLine("SUMMARY", "executed_fail", fail);');
P('\t\t\tLine("SUMMARY", "reported_blocked", blocked);');
P('\t\t\tLine("SUMMARY", "level", "3-offline-automated; no server booted, no socket opened, no database read, no client run");');
P('\t\t}');
P('');
P('\t\tprivate static void Run(string id, string area, string scenario, string note, string wireReal, string wireCos, int wireMode,');
P('\t\t\tstring memReal, string memCos, int memMode, string expectReal, string expectCos, bool expectMode, string expectRealMoved, string expectCosMoved)');
P('\t\t{');
P('\t\t\tAccountHolder user = new AccountHolder();');
P('\t\t\tuser.advancedAvatarInfo = Build(memReal, memCos, memMode);');
P('\t\t\tAdvancedAvatarInfo wire = Build(wireReal, wireCos, wireMode);');
P('\t\t\tstring beforeReal = Fingerprint(user.advancedAvatarInfo.m_realAvatarInfo);');
P('\t\t\tstring beforeCos = Fingerprint(user.advancedAvatarInfo.m_costumeAvatarInfo);');
P('\t\t\tExtracted.MergeWireKeepMaxIntoAccount(user, wire);');
P('\t\t\tAdvancedAvatarInfo after = user.advancedAvatarInfo;');
P('\t\t\tstring gotReal = Spec(after.m_realAvatarInfo);');
P('\t\t\tstring gotCos = Spec(after.m_costumeAvatarInfo);');
P('\t\t\tstring realMoved = beforeReal == Fingerprint(after.m_realAvatarInfo) ? "no" : "yes";');
P('\t\t\tstring cosMoved = beforeCos == Fingerprint(after.m_costumeAvatarInfo) ? "no" : "yes";');
P('\t\t\tbool ok = gotReal == expectReal && gotCos == expectCos && after.m_bIsUseCostume == expectMode');
P('\t\t\t\t&& realMoved == expectRealMoved && cosMoved == expectCosMoved;');
P('\t\t\tLine("CASE", id, area, scenario,');
P('\t\t\t\t"wire_real=[" + Norm(wireReal) + "]", "wire_costume=[" + Norm(wireCos) + "]", "wire_mode=" + wireMode,');
P('\t\t\t\t"memory_before=[" + Norm(memReal) + " | " + Norm(memCos) + "]",');
P('\t\t\t\t"expected=[" + expectReal + " | " + expectCos + " | mode=" + (expectMode ? 1 : 0) + " | real_moved=" + expectRealMoved + " | costume_moved=" + expectCosMoved + "]",');
P('\t\t\t\t"actual=[" + gotReal + " | " + gotCos + " | mode=" + (after.m_bIsUseCostume ? 1 : 0) + " | real_moved=" + realMoved + " | costume_moved=" + cosMoved + "]",');
P('\t\t\t\tnote, ok ? "PASS" : "FAIL", "level=3-offline-automated");');
P('\t\t\tif (ok) { pass++; } else { fail++; }');
P('\t\t}');
P('');
P('\t\tprivate static void RunNull(string id, string area, string scenario, string expectText)');
P('\t\t{');
P('\t\t\tbool ok = true;');
P('\t\t\tstring detail = "";');
P('\t\t\ttry');
P('\t\t\t{');
P('\t\t\t\tAccountHolder fresh = new AccountHolder();');
P('\t\t\t\tExtracted.MergeWireKeepMaxIntoAccount(fresh, Build(KeepAll(), KeepAll(), 0));');
P('\t\t\t\tok &= fresh.advancedAvatarInfo == null;');
P('\t\t\t\tAccountHolder none = null;');
P('\t\t\t\tExtracted.MergeWireKeepMaxIntoAccount(none, Build(KeepAll(), KeepAll(), 0));');
P('\t\t\t\tAccountHolder holder = new AccountHolder();');
P('\t\t\t\tholder.advancedAvatarInfo = Build("p2=3702", "p2=2927", 0);');
P('\t\t\t\tExtracted.MergeWireKeepMaxIntoAccount(holder, null);');
P('\t\t\t\tok &= Spec(holder.advancedAvatarInfo.m_realAvatarInfo) == "p2=3702" && Spec(holder.advancedAvatarInfo.m_costumeAvatarInfo) == "p2=2927";');
P('\t\t\t}');
P('\t\t\tcatch (Exception ex)');
P('\t\t\t{');
P('\t\t\t\tok = false;');
P('\t\t\t\tdetail = " threw " + ex.GetType().Name;');
P('\t\t\t}');
P('\t\t\tLine("CASE", id, area, scenario, "expected=[" + expectText + "]", "actual=" + (ok ? "no-change,no-throw" : "changed-or-threw") + detail, ok ? "PASS" : "FAIL", "level=3-offline-automated");');
P('\t\t\tif (ok) { pass++; } else { fail++; }');
P('\t\t}');
P('');
P('\t\tprivate static void Blocked(string id, string area, string scenario, string expected, string why)');
P('\t\t{');
P('\t\t\tblocked++;');
P('\t\t\tLine("CASE", id, area, scenario, "expected=[" + expected + "]", "actual=not-executable-offline", "reason=" + why, "BLOCKED", "level=1-source-inspection-only");');
P('\t\t}');
P('');
P('\t\tprivate static string KeepAll()');
P('\t\t{');
P('\t\t\tList<string> keys = new List<string>();');
P('\t\t\tfor (int i = 0; i < 15; i++) { keys.Add("p" + i + "=KEEP"); }');
P('\t\t\tfor (int i = 0; i < 7; i++) { keys.Add("a" + i + "=KEEP"); }');
P('\t\t\tkeys.Add("e=KEEP");');
P('\t\t\treturn string.Join(",", keys.ToArray());');
P('\t\t}');
P('');
P('\t\t/// <summary>Builds a shipped AdvancedAvatarInfo from a spec: p<i>=<v> part slot, a<i>=<v> game accessory,');
P('\t\t/// e=<v> effect item, KEEP=65535. A slot absent from a wire spec is 0, which the shipped rule reads as');
P('\t\t/// clear. The kind values themselves are the ones the Owner\'s client sent.</summary>');
P('\t\tprivate static AdvancedAvatarInfo Build(string realSpec, string cosSpec, int mode)');
P('\t\t{');
P('\t\t\tAdvancedAvatarInfo a = new AdvancedAvatarInfo();');
P('\t\t\tAvatarInfo real = new AvatarInfo(0);');
P('\t\t\tAvatarInfo cos = new AvatarInfo(0);');
P('\t\t\tApply(ref real, realSpec);');
P('\t\t\tApply(ref cos, cosSpec);');
P('\t\t\ta.m_realAvatarInfo = real;');
P('\t\t\ta.m_costumeAvatarInfo = cos;');
P('\t\t\ta.m_bIsUseCostume = mode != 0;');
P('\t\t\treturn a;');
P('\t\t}');
P('');
P('\t\tprivate static void Apply(ref AvatarInfo info, string spec)');
P('\t\t{');
P('\t\t\tforeach (string item in spec.Split(new string[] { "," }, StringSplitOptions.RemoveEmptyEntries))');
P('\t\t\t{');
P('\t\t\t\tint eq = item.IndexOf(\'=\');');
P('\t\t\t\tstring key = item.Substring(0, eq);');
P('\t\t\t\tstring raw = item.Substring(eq + 1);');
P('\t\t\t\tushort v = raw == "KEEP" ? Keep : ushort.Parse(raw, CultureInfo.InvariantCulture);');
P('\t\t\t\tif (key[0] == ' + "'p'" + ') { info.SetWear(int.Parse(key.Substring(1), CultureInfo.InvariantCulture), v); }');
P('\t\t\t\telse if (key[0] == ' + "'a'" + ') { info.SetAcc(int.Parse(key.Substring(1), CultureInfo.InvariantCulture), v); }');
P('\t\t\t\telse if (key[0] == ' + "'e'" + ') { info.SetEF(v); }');
P('\t\t\t\telse { throw new Exception("bad spec token: " + item); }');
P('\t\t\t}');
P('\t\t}');
P('');
P('\t\t/// <summary>Renders what the rule can move, through the shipped accessors, zeroes omitted.</summary>');
P('\t\tprivate static string Spec(AvatarInfo info)');
P('\t\t{');
P('\t\t\tList<string> parts = new List<string>();');
P('\t\t\tfor (int i = 0; i < 15; i++) { if (info.GetWear(i) != 0) { parts.Add("p" + i + "=" + info.GetWear(i)); } }');
P('\t\t\tfor (int i = 0; i < 7; i++) { if (info.GetAcc(i) != 0) { parts.Add("a" + i + "=" + info.GetAcc(i)); } }');
P('\t\t\tif (info.GetEF() != 0) { parts.Add("e=" + info.GetEF()); }');
P('\t\t\treturn string.Join(",", parts.ToArray());');
P('\t\t}');
P('');
P('\t\tprivate static string Norm(string spec)');
P('\t\t{');
P('\t\t\tAvatarInfo info = new AvatarInfo(0);');
P('\t\t\tApply(ref info, spec);');
P('\t\t\treturn Spec(info);');
P('\t\t}');
P('');
P('\t\t/// <summary>The half whole, seen twice: once through the shipped accessors and once through the named');
P('\t\t/// fields LayoutKind.Explicit overlaps onto the same 46 bytes (AvatarInfo.cs:5-87). Marshal.SizeOf refuses');
P('\t\t/// this struct (fixed buffers), so the two views are read directly — anything the merge moves shows in one');
P('\t\t/// of them even if it did not go through an accessor.</summary>');
P('\t\tprivate static string Fingerprint(AvatarInfo info)');
P('\t\t{');
P('\t\t\tList<string> viaAccessors = new List<string>();');
P('\t\t\tfor (int i = 0; i < 15; i++) { viaAccessors.Add(Convert.ToString(info.GetWear(i), CultureInfo.InvariantCulture)); }');
P('\t\t\tfor (int i = 0; i < 7; i++) { viaAccessors.Add(Convert.ToString(info.GetAcc(i), CultureInfo.InvariantCulture)); }');
P('\t\t\tviaAccessors.Add(Convert.ToString(info.GetEF(), CultureInfo.InvariantCulture));');
P('\t\t\tobject[] named =');
P('\t\t\t{');
P('\t\t\t\tinfo.m_character, info.m_head, info.m_topBody, info.m_downBody, info.m_foot, info.m_acHead, info.m_acFace,');
P('\t\t\t\tinfo.m_acHand, info.m_acBack, info.m_acNeck, info.m_pet, info.m_expansion, info.m_acWrist, info.m_acBooster,');
P('\t\t\t\tinfo.m_accTail, info.m_ghead, info.m_gaccHand, info.m_gaccFoot, info.m_gTopBody, info.m_gaccPose,');
P('\t\t\t\tinfo.m_gaccBack, info.m_gaccEvent, info.m_efHeadBack');
P('\t\t\t};');
P('\t\t\tList<string> namedText = new List<string>();');
P('\t\t\tforeach (object o in named) { namedText.Add(Convert.ToString(o, CultureInfo.InvariantCulture)); }');
P('\t\t\treturn string.Join(",", viaAccessors.ToArray()) + "#" + string.Join(",", namedText.ToArray());');
P('\t\t}');
P('');
P('\t\tprivate static void Line(params object[] fields)');
P('\t\t{');
P('\t\t\tList<string> parts = new List<string>();');
P('\t\t\tforeach (object f in fields) { parts.Add(Convert.ToString(f, CultureInfo.InvariantCulture)); }');
P('\t\t\tConsole.WriteLine("8E-MATRIX " + string.Join("\\t", parts.ToArray()));');
P('\t\t}');
P('\t}');
P('}');
fs.writeFileSync(path.join(outDir, 'HarnessMatrix.cs'), L.join('\n') + '\n', 'utf8');
fs.writeFileSync(path.join(outDir, 'matrix_scenarios.tsv'),
  '# Task 14.8-E — the scenario table, one line per row, with the expectation this file derived and the inputs it used.\n'
  + '# Derivation source: ' + REL + ':207-209 ("65535 = keep previous (matches SP + TRTHOLD)"), applied per half.\n'
  + 'id\tarea\tscenario\twire_real\twire_costume\twire_mode\tmem_real\tmem_cosume\tmem_mode\texpected_real\texpected_cosume\treal_moved\tcosume_moved\n'
  + cases.map((c) => {
    const [id, area, scenario, wireReal, wireCos, wireMode, memReal, memCos, memMode] = c;
    return [id, JSON.stringify(area), JSON.stringify(scenario), wireReal, wireCos, wireMode, memReal, memCos, memMode,
      render(applyHalf(wireReal, memReal)), render(applyHalf(wireCos, memCos)), moved(wireReal, memReal), moved(wireCos, memCos)].join('\t');
  }).join('\n') + '\n', 'utf8');

console.log('wrote ' + path.join(outDir, 'HarnessMatrix.cs'));
console.log('wrote ' + path.join(outDir, 'matrix_scenarios.tsv'));
console.log('8E-GEN-MATRIX dump_frames=' + frames + ' rule_identical_to_baseline=' + (ruleSame ? 'yes' : 'no')
  + ' merge_line=' + curMerge.lineNo + ' overlay_line=' + curOverlay.lineNo
  + ' executed_rows=' + (cases.length + 1) + ' blocked_rows=' + blocked.length);
console.log('8E-GEN-MATRIX markers_avatar=' + JSON.stringify(marker.real) + ' markers_costume=' + JSON.stringify(marker.cos) + ' modes=' + JSON.stringify(modeCount));
