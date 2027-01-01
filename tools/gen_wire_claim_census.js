'use strict';
/*
 * Task 13 Increment 12 — wire-claim census generator.
 *
 * Read-only over the repository. It scans every shipped AgentServer .cs file for numeric "wire <N>"
 * claims, ties each claim to the opcode(s) the surrounding code actually stamps into a packet header,
 * resolves N through three shipped authorities, and writes one TSV row per claim. Nothing about the
 * verdicts is hand-typed, so the register is reproducible after any repair.
 *
 * Authorities (never scanned as claim sources):
 *   enum      AgentServer/AgentServer.Structuring.Opcode/Opcodes.cs   -> logical values (R186632 basis)
 *   manifest  AgentServer/AgentServer.Structuring.Opcode/R187237OpcodeTable.cs -> raw <-> logical
 *   client csv csv/archive/R187237/trgame_unpacked_opcode.csv   column 1 "Opcode"     -> R187237 native wire
 *
 * It never runs the server or the client, never sends a packet, never modifies a source file, and
 * writes only the TSV it is asked for.
 *
 * Usage: node tools/gen_wire_claim_census.js [outputTsv]
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const OUT = process.argv[2]
  ? path.resolve(process.argv[2])
  : path.join(ROOT, 'reports', 'Task12', 'Task13', 'Task13_Increment12_WireClaimCensus.tsv');

function read(rel) { return fs.readFileSync(path.join(ROOT, rel), 'utf8').replace(/\r\n/g, '\n'); }

const TYPE = /^[ \t]*(?:(?:public|private|internal|protected|static|sealed|partial|abstract|readonly)\s+)*(?:class|struct|enum|interface)\s+([A-Za-z0-9_]+)/;
const METHOD = /^\t\t(?:(?:public|private|internal|protected|static|sealed|override|virtual|async|unsafe|readonly|partial|extern)\s+)*[A-Za-z_][A-Za-z0-9_<>\[\]\.,\s]*?\s+([A-Za-z_][A-Za-z0-9_]*)\s*\(/;
const METHOD_SKIP = new Set(['if', 'for', 'while', 'switch', 'return', 'lock', 'using', 'new', 'catch', 'foreach', 'do', 'else', 'get', 'set', 'value', 'await', 'fixed', 'stackalloc', 'operator', 'implicit', 'explicit']);
const EMIT = /WriteOP\(\s*(?:[^,)]*\b)?Opcodes\.([A-Za-z0-9_]+)/g;
const CTOR = /new\s+([A-Za-z0-9_]+)\s*[({]/g;
const CLAIM = /\b(?:wire|Wire|WIRE)\s+(\d{2,5})\b/g;
const OPCODE_NAME = /\b(e(?:Server|Room)[A-Za-z0-9_]*)\b/g;

/* ---------- authority 1: the shipped logical enum ---------- */
const enumSrc = read('AgentServer/AgentServer.Structuring.Opcode/Opcodes.cs');
const enumValueOfName = new Map();
const enumNamesOfValue = new Map();
for (const m of enumSrc.matchAll(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(\d+)\s*,?\s*$/gm)) {
  const name = m[1], value = +m[2];
  if (!enumValueOfName.has(name)) enumValueOfName.set(name, value);
  if (!enumNamesOfValue.has(value)) enumNamesOfValue.set(value, []);
  if (!enumNamesOfValue.get(value).includes(name)) enumNamesOfValue.get(value).push(name);
}

/* ---------- authority 2: the name-keyed R187237 manifest ---------- */
const manifest = [];
for (const m of read('AgentServer/AgentServer.Structuring.Opcode/R187237OpcodeTable.cs')
  .matchAll(/new Entry\("([^"]+)",\s*(\d+),\s*(\d+)\)/g)) {
  manifest.push({ name: m[1], raw: +m[2], logical: +m[3] });
}
const manifestRowByName = new Map(manifest.map(e => [e.name, e]));
const manifestNamesByRaw = new Map();
for (const e of manifest) {
  if (!manifestNamesByRaw.has(e.raw)) manifestNamesByRaw.set(e.raw, []);
  if (!manifestNamesByRaw.get(e.raw).includes(e.name)) manifestNamesByRaw.get(e.raw).push(e.name);
}

/* ---------- authority 3: the client CSV (superset of the manifest) ---------- */
const csvWireOfName = new Map();
const csvNamesOfWire = new Map();
{
  const lines = read('csv/archive/R187237/trgame_unpacked_opcode.csv').split('\n');
  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i].split(',');
    if (cols.length < 2) continue;
    const wire = +cols[0], name = cols[1].trim();
    if (!Number.isFinite(wire) || !name) continue;
    if (!csvWireOfName.has(name)) csvWireOfName.set(name, wire);
    if (!csvNamesOfWire.has(wire)) csvNamesOfWire.set(wire, []);
    if (!csvNamesOfWire.get(wire).includes(name)) csvNamesOfWire.get(wire).push(name);
  }
}

/* ---------- claim sources ---------- */
const files = [];
(function walk(dir, depth) {
  if (depth > 8) return;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (['obj', 'bin', '.git', '.vs', 'node_modules'].includes(e.name)) continue;
    if (e.isDirectory() && e.name.endsWith('Structuring.Opcode')) continue; // the authorities
    const f = path.join(dir, e.name);
    if (e.isDirectory()) walk(f, depth + 1);
    else if (e.name.endsWith('.cs')) files.push(path.relative(ROOT, f).replace(/\\/g, '/'));
  }
})(path.join(ROOT, 'AgentServer'), 0);
files.sort();

// Per-file type map, and a global class -> stamped-opcode-names index.
const parsed = new Map();
const classEmits = new Map();
for (const rel of files) {
  const lines = read(rel).split('\n');
  const typeDecls = [];
  lines.forEach((L, i) => { const m = L.match(TYPE); if (m) typeDecls.push({ line: i, name: m[1] }); });
  const methodDecls = [];
  lines.forEach((L, i) => { const m = L.match(METHOD); if (m && !METHOD_SKIP.has(m[1])) methodDecls.push({ line: i, name: m[1] }); });
  const types = typeDecls.map((t, k) => {
    const end = k + 1 < typeDecls.length ? typeDecls[k + 1].line : lines.length;
    const body = lines.slice(t.line, end).join('\n');
    const emits = [];
    for (const m of body.matchAll(EMIT)) if (!emits.includes(m[1])) emits.push(m[1]);
    const methods = methodDecls.filter(md => md.line >= t.line && md.line < end)
      .map((md, j, arr) => ({ ...md, end: j + 1 < arr.length ? arr[j + 1].line : end }));
    return { ...t, end, emits, methods };
  });
  for (const t of types) if (!classEmits.has(t.name)) classEmits.set(t.name, t.emits);
  parsed.set(rel, { lines, types });
}

function candidatesFrom(lines, from, to, out) {
  const body = lines.slice(from, to).join('\n');
  for (const m of body.matchAll(EMIT)) if (!out.has(m[1])) out.set(m[1], 'scope-emitter');
  for (const m of body.matchAll(CTOR)) {
    const emits = classEmits.get(m[1]);
    if (!emits) continue;
    for (const n of emits) if (!out.has(n)) out.set(n, 'scope-constructs-' + m[1]);
  }
  // A handler also dispatches on the opcode it answers: its case labels are in scope.
  for (const m of body.matchAll(/case\s+(?:global::(?:AgentServer\.)?Structuring\.Opcode\.)?Opcodes\.([A-Za-z0-9_]+)/g)) {
    if (!out.has(m[1])) out.set(m[1], 'scope-case-label');
  }
  return out;
}

function attribute(rel, idx) {
  const { lines, types } = parsed.get(rel);
  let own = -1;
  for (let k = 0; k < types.length; k++) if (types[k].line <= idx) own = k; else break;
  if (own < 0 && types.length) own = 0; // a doc comment above every declaration documents the next type
  const t = own >= 0 ? types[own] : null;
  const typeName = t ? t.name : '-';
  const candidates = new Map(); // opcode name -> how it was tied to this claim
  let scope = 'none';
  if (t) {
    let method = -1;
    for (let k = 0; k < t.methods.length; k++) if (t.methods[k].line <= idx) method = k; else break;
    if (method >= 0) {
      candidatesFrom(lines, t.methods[method].line, t.methods[method].end, candidates);
      scope = 'method:' + t.methods[method].name;
    } else {
      candidatesFrom(lines, t.line, t.end, candidates);
      scope = 'type';
    }
  }
  const named = [];
  for (const m of lines[idx].matchAll(OPCODE_NAME)) if (!named.includes(m[1])) named.push(m[1]);
  for (const n of named) if (!candidates.has(n)) candidates.set(n, 'sentence');
  return { typeName, candidates, scope, candidateCount: candidates.size, named };
}

const rows = [];
for (const rel of files) {
  const { lines } = parsed.get(rel);
  lines.forEach((line, idx) => {
    let m;
    CLAIM.lastIndex = 0;
    while ((m = CLAIM.exec(line))) {
      const num = +m[1];
      const att = attribute(rel, idx);
      const enumNames = enumNamesOfValue.get(num) || [];
      const manifestRawNames = manifestNamesByRaw.get(num) || [];
      const csvNames = csvNamesOfWire.get(num) || [];
      const rawWording = /(?:client|target|native|reshuffled|R187\d{3})\s+(?:native\s+)?wire/i.test(line) || /\braw\b/i.test(line);

      const hits = [];
      for (const [n, src] of att.candidates) {
        if (enumValueOfName.get(n) === num) hits.push({ n, src, via: 'logical' });
        if (csvWireOfName.get(n) === num) hits.push({ n, src, via: 'raw' });
      }
      const subject = hits.length ? hits[0].n : (att.candidates.size ? att.candidates.keys().next().value : '-');
      const subjectSource = hits.length ? hits[0].src : (att.candidates.size ? 'unmatched-candidate' : 'none');

      let verdict;
      const namedUnknown = att.named.length && att.named.every(n => !enumValueOfName.has(n));
      if (!enumNames.length && !csvNames.length && !att.candidates.size) verdict = 'UNRESOLVED_AND_UNATTRIBUTED';
      else if (!enumNames.length && !csvNames.length) verdict = 'UNRESOLVED';
      else if (!hits.length && namedUnknown) verdict = 'NAMED_SUBJECT_NOT_IN_ENUM';
      else if (!att.candidates.size) verdict = 'UNATTRIBUTED';
      else if (!hits.length) verdict = att.candidateCount > 3 ? 'AMBIGUOUS_SUBJECT' : 'MISMATCH';
      else if (hits.some(h => h.via === 'logical')) verdict = rawWording ? 'OK_RAW_WORDING_ON_LOGICAL_VALUE' : 'OK_LOGICAL';
      else verdict = rawWording ? 'OK_RAW' : 'RAW_VALUE_CALLED_WIRE';

      const subjRow = subject !== '-' ? manifestRowByName.get(subject) : undefined;
      rows.push({
        file: rel, line: idx + 1, num, type: att.typeName, scope: att.scope, candidateCount: att.candidateCount,
        subject, subjectSource,
        candidates: [...att.candidates.keys()].join('/') || '-',
        enumNames: enumNames.join('/') || '-',
        manifestRawNames: manifestRawNames.join('/') || '-',
        csvNames: csvNames.join('/') || '-',
        subjectEnum: enumValueOfName.get(subject) === undefined ? '-' : enumValueOfName.get(subject),
        subjectRaw: subjRow ? subjRow.raw : '-',
        subjectLogical: subjRow ? subjRow.logical : '-',
        verdict, text: line.trim().replace(/\t+/g, ' ').slice(0, 130)
      });
    }
  });
}

const tally = {};
for (const r of rows) tally[r.verdict] = (tally[r.verdict] || 0) + 1;

const header = ['file', 'line', 'claimedNumber', 'enclosingType', 'attributionScope', 'candidateCount', 'claimSubject',
  'subjectSource', 'candidateOpcodes', 'enumNamesHoldingNumber', 'manifestRawRowNamedByNumber', 'csvRowNamedByNumber',
  'subjectEnumValue', 'subjectManifestRaw', 'subjectManifestLogical', 'verdict', 'claimText'].join('\t');
const body = rows.map(r => [r.file, r.line, r.num, r.type, r.scope, r.candidateCount, r.subject, r.subjectSource,
  r.candidates, r.enumNames, r.manifestRawNames, r.csvNames, r.subjectEnum, r.subjectRaw, r.subjectLogical,
  r.verdict, r.text].join('\t'));

const out = [
  '# Task 13 Increment 12 — wire-claim census. Generated by tools/gen_wire_claim_census.js; do not hand-edit.',
  '# Authorities: Opcodes.cs (logical / R186632 basis), R187237OpcodeTable.cs (raw <-> logical),',
  '#   csv/archive/R187237/trgame_unpacked_opcode.csv column "Opcode" (R187237 native wire).',
  '# Scanned: every AgentServer .cs outside *Structuring.Opcode. Each claim is tied to the opcodes stamped or constructed',
  '#   inside the method that encloses it (the enclosing type, when the claim sits outside any method), plus names written',
  '#   in the sentence itself. attributionScope and candidateCount say how firm that tie is.',
  '# Verdicts: OK_LOGICAL = the number is a candidate\'s enum value;',
  '#   OK_RAW = a candidate\'s R187237 native wire AND the sentence states a raw/client/target basis;',
  '#   RAW_VALUE_CALLED_WIRE = a candidate\'s raw wire but the sentence says only "wire";',
  '#   OK_RAW_WORDING_ON_LOGICAL_VALUE = raw-basis wording over a number that is in fact the logical value;',
  '#   MISMATCH = the number belongs to no candidate opcode; UNRESOLVED = no authority holds the number at all;',
  '#   NAMED_SUBJECT_NOT_IN_ENUM = the sentence names an opcode this server enum does not define;',
  '#   UNATTRIBUTED / AMBIGUOUS_SUBJECT = the sentence cannot be tied to one or few enough opcodes.',
  '# claimText is the source line trimmed, with runs of tabs collapsed to single spaces and cut at 130 characters,',
  '#   so every row is exactly 17 tab-separated fields and an embedded tab cannot mislead a reader.',
  '# counts: claims=' + rows.length + ' enumMembers=' + enumValueOfName.size + ' manifestRows=' + manifest.length + ' csvRows=' + csvWireOfName.size,
  '# verdicts: ' + JSON.stringify(tally),
  header
].concat(body).join('\n') + '\n';

fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, out, 'utf8');
console.log('wrote ' + OUT);
console.log('claims=' + rows.length + '  enumMembers=' + enumValueOfName.size + '  manifestRows=' + manifest.length + '  csvRows=' + csvWireOfName.size);
console.log('verdicts=' + JSON.stringify(tally));
for (const r of rows) {
  if (r.verdict !== 'OK_LOGICAL') {
    console.log('  ' + r.verdict.padEnd(26) + ' ' + r.file + ':' + r.line + '  wire ' + String(r.num).padEnd(5) + ' subject=' + r.subject + ' enum=' + r.subjectEnum + ' raw=' + r.subjectRaw);
  }
}
