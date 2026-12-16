// Task 12 Increment 7 B2 — reproducible generator for the Agent's client opcode-name table.
//
// Why: ProtocolDump.LoadNames() reads tools/trgame_client_opcodes.tsv; that file has never existed
// in this workspace, so every dumped name has been "?". The only in-workspace source of
// wire -> name for R187237 is csv/archive/R187237/trgame_unpacked_opcode.csv, whose header is
//   Opcode,Name,Wire
// Column 0 (Opcode) is the client wire opcode. Column 2 (Wire) is a TRUNCATED PAYLOAD SIGNATURE
// (e.g. "b4 b2 b4 b8") — it is NOT an opcode and must never be used as one. This script reads
// column 0 only, and records what the CSV can and cannot prove.
//
// Evidence semantics: names produced here are CSV/name matching (NameEvidence=CSV_*). They are NOT
// CAPTURE_CONFIRMED: seeing a name in this table does not prove the client sent or accepted it.
// Conflicting wires keep every candidate instead of silently picking one.
//
// Usage: node tools/gen_client_opcode_name_table.js [csvPath] [outPath]
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const csvPath = process.argv[2] || 'csv/archive/R187237/trgame_unpacked_opcode.csv';
const outPath = process.argv[3] || 'tools/trgame_client_opcodes.tsv';
const metaPath = outPath.replace(/\.tsv$/, '') + '.provenance.json';

const text = fs.readFileSync(csvPath, 'utf8').replace(/^\uFEFF/, '');
const lines = text.split(/\r?\n/);
if (!/^Opcode,Name,Wire\s*$/i.test(lines[0] || '')) {
  console.error('UNEXPECTED CSV HEADER: ' + JSON.stringify(lines[0]));
  console.error('Refusing to generate: column semantics (0=wire opcode, 2=payload signature) are unverified.');
  process.exit(2);
}

const byWire = new Map();
let skippedNonNumeric = 0, skippedEmptyName = 0, outOfRange = 0, signatureCellsIgnored = 0;
for (let i = 1; i < lines.length; i++) {
  const line = lines[i];
  if (!line.trim()) continue;
  const p = line.split(',');
  const opcode = (p[0] || '').trim();
  const name = (p[1] || '').trim();
  if (!/^\d+$/.test(opcode)) { skippedNonNumeric++; continue; }
  if (!name) { skippedEmptyName++; continue; }
  const wire = parseInt(opcode, 10);
  if (wire > 65535) { outOfRange++; continue; }
  if ((p[2] || '').trim()) signatureCellsIgnored++;
  if (!byWire.has(wire)) byWire.set(wire, []);
  const list = byWire.get(wire);
  if (!list.includes(name)) list.push(name);
}

let unique = 0, conflict = 0;
const rows = [];
for (const wire of [...byWire.keys()].sort((a, b) => a - b)) {
  const names = [...byWire.get(wire)].sort();
  let evidence;
  if (names.length === 1) { unique++; evidence = 'CSV_UNIQUE'; }
  else {
    // names[] is already deduped by name; >1 distinct name for one wire opcode is a conflict.
    conflict++; evidence = 'CSV_CONFLICT_NAMES';
  }
  rows.push({ wire, name: names[0], candidates: names, evidence });
}

// Loader contract (AgentServer.Network.ProtocolDump.LoadNames): tab-separated,
// parts[0] parsed as ushort, parts[1] = name; header lines and non-numeric keys are skipped.
const out = ['wire\tname\tsource_opcode_column\tname_evidence\tcandidate_names'];
for (const r of rows) {
  const name = r.evidence === 'CSV_CONFLICT_NAMES' ? 'AMBIGUOUS' : r.name;
  out.push(['' + r.wire, name, 'csv/trgame_unpacked_opcode.csv:col0', r.evidence, r.candidates.join('|')].join('\t'));
}
out.push('');
const body = out.join('\n');
fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, body, 'utf8');

const meta = {
  generatedFrom: csvPath,
  generatedFromSha1: crypto.createHash('sha1').update(fs.readFileSync(csvPath)).digest('hex'),
  generatedTo: outPath,
  generatedAtUtc: new Date().toISOString().replace(/\.\d+Z$/, 'Z'),
  csvHeader: lines[0],
  columnSemantics: {
    col0_Opcode: 'client wire opcode — the only column used as an opcode here',
    col1_Name: 'server-side enum member name',
    col2_Wire: 'TRUNCATED PAYLOAD SIGNATURE; never an opcode; never used by this generator',
  },
  csvLines: lines.length,
  rowsUsed: byWire.size,
  distinctWires: byWire.size,
  skippedNonNumericOpcode: skippedNonNumeric,
  skippedEmptyName: skippedEmptyName,
  outOfRangeOpcode: outOfRange,
  payloadSignatureCellsIgnored: signatureCellsIgnored,
  nameEvidenceCounts: { CSV_UNIQUE: unique, CSV_CONFLICT_NAMES: conflict },
  evidenceCeiling: 'CSV/name matching only. Not CAPTURE_CONFIRMED, not BodyVerified.',
  limitations: [
    'A name in this table proves that THIS CSV maps that number to that name; it does not prove the R187237 client used it.',
    'Conflicting wires are emitted as name=AMBIGUOUS with every candidate retained.',
    'The CSV covers wire opcodes only; inner namespaces (RoomOpcodes, RMProtocol, eRoomAgentProtocol, Community/LBS inner) are out of scope.',
  ],
};
fs.writeFileSync(metaPath, JSON.stringify(meta, null, 2) + '\n', 'utf8');

console.log(JSON.stringify({
  outPath, metaPath,
  distinctWires: meta.distinctWires,
  CSV_UNIQUE: unique,
  CSV_CONFLICT_NAMES: conflict,
  skippedNonNumericOpcode: skippedNonNumeric,
  skippedEmptyName: skippedEmptyName,
  outOfRangeOpcode: outOfRange,
  payloadSignatureCellsIgnored: signatureCellsIgnored,
}, null, 2));
if (conflict) {
  console.log('\nCONFLICTING WIRES (one wire opcode, >1 CSV name) — kept as AMBIGUOUS, not guessed:');
  for (const r of rows.filter(x => x.evidence === 'CSV_CONFLICT_NAMES')) {
    console.log('  wire ' + r.wire + ': ' + r.candidates.join(' | '));
  }
}
