'use strict';
/*
 * Task 14.2 — shop-wire traffic census generator.
 *
 * Answers one question per number: how much of the owner's retained traffic does this wire actually
 * carry. That is the whole basis of the demand rule in BroadTestMappingSet — "where the client has been
 * observed sending one side and never sending the other, the observed side must win" — so the claim each
 * demand comment makes has to be re-measurable after the capture is gone, not re-argued from memory.
 *
 * Read-only. It reads the retained per-connection opcode register, the client's own opcode CSV and the
 * shipped manifest, and writes one TSV. It never runs the server or the client, never sends a packet,
 * never opens a socket, never touches a database, never modifies a source file, and never writes to the
 * capture directory.
 *
 * What it deliberately does NOT do: it does not replay the broad walk. Which rival the chain guard
 * actually displaced is the C# table's decision, reported by tools/explain_broad_mapping_walk.js
 * --displaced and pinned by tools/run_task14_2_acceptance.sh. This register only numbers every wire that
 * either side of each demanded pair and each number-sharing manifest row touches, so a demand can be
 * audited on traffic alone.
 *
 * Rows count REGISTER rows, not frames: bin/Logs/Agent/opcodes_seen.tsv dedups per
 * (direction, raw, logical, mapping_applied) per connection, so one row can stand for several packets.
 * The frame counts themselves live in the boot's Warning/Info logs and are cited next to each number.
 *
 * Usage: node tools/gen_task14_2_shop_census.js [inputTsv] [outputTsv]
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = path.resolve(__dirname, '..');
const INPUT = path.resolve(process.argv[2] || path.join('bin', 'Logs', 'Agent', 'opcodes_seen.tsv'));
const OUT = path.resolve(process.argv[3] || path.join('reports', 'Task14', 'evidence', 'Task14_2_shop_wire_census.tsv'));

const MANIFEST = path.join(ROOT, 'AgentServer', 'AgentServer.Structuring.Opcode', 'R187237OpcodeTable.cs');
const BROAD = path.join(ROOT, 'AgentServer', 'AgentServer.Structuring.Opcode', 'BroadTestMappingSet.cs');
const CLIENT_CSV = path.join(ROOT, 'csv', 'trgame_unpacked_opcode.csv');

function read(p) { return fs.readFileSync(p, 'utf8').replace(/\r\n/g, '\n'); }

/* ---- shipped authorities: manifest rows and the demand lists, read off their own source ---- */
const manifestSrc = read(MANIFEST);
const rows = [];
const reEntry = /new Entry\("([^"]+)",\s*(\d+),\s*(\d+)\)/g;
let mm;
while ((mm = reEntry.exec(manifestSrc))) rows.push({ name: mm[1], raw: Number(mm[2]), logical: Number(mm[3]) });
const byName = new Map(rows.map(r => [r.name, r]));

function declarationList(text, name) {
  const re = new RegExp('static\\s+readonly\\s+IReadOnlyList<KeyValuePair<ushort,\\s*ushort>>\\s+' + name
    + '\\s*=\\s*new\\s+List<KeyValuePair<ushort,\\s*ushort>>[\\s\\S]*?\\.AsReadOnly\\(\\);');
  const hit = re.exec(text);
  if (!hit) throw new Error('declaration not found: ' + name);
  const out = [];
  const re2 = /KeyValuePair<ushort, ushort>\((\d+),\s*(\d+)\)/g;
  let m2;
  while ((m2 = re2.exec(hit[0]))) out.push([Number(m2[1]), Number(m2[2])]);
  return out;
}
const broadSrc = read(BROAD);
const demands = {
  'C->S': declarationList(broadSrc, 'DemandedRxPairs'),
  'S->C': declarationList(broadSrc, 'DemandedTxPairs')
};

/* ---- the client's own naming of a wire, straight from its CSV ---- */
const csvName = new Map();
for (const line of read(CLIENT_CSV).split('\n')) {
  const f = line.split(',');
  if (/^\d+$/.test(f[0])) csvName.set(Number(f[0]), f[1]);
}

/* ---- the retained register ---- */
if (!fs.existsSync(INPUT)) throw new Error('capture register not found: ' + INPUT);
const text = read(INPUT);
const lines = text.split('\n').filter(l => l.length);
const head = lines[0].split('\t');
const col = k => { const i = head.indexOf(k); if (i < 0) throw new Error('column not in register: ' + k); return i; };
const C = { dir: col('dir'), raw: col('raw_opcode'), logical: col('logical_opcode'), map: col('mapping_applied'),
  len: col('pkt_len'), conn: col('connection_id'), ts: col('timestamp_utc') };
const seen = lines.slice(1).map(l => l.split('\t'));
const digest = crypto.createHash('sha256').update(fs.readFileSync(INPUT)).digest('hex');

function measure(dir, wire) {
  const hits = seen.filter(r => r[C.dir] === dir && (r[C.raw] === String(wire) || r[C.logical] === String(wire)));
  const uniq = k => [...new Set(hits.map(r => r[k]))].sort();
  return {
    rows: hits.length,
    connections: new Set(hits.map(r => r[C.conn])).size,
    mapping: uniq(C.map).join('|') || '-',
    lens: (uniq(C.len).length > 8 ? uniq(C.len).slice(0, 8).join('|') + '|…' : uniq(C.len).join('|')) || '-',
    first: hits.length ? hits[0][C.ts] : '-',
    last: hits.length ? hits[hits.length - 1][C.ts] : '-'
  };
}

/* ---- subjects: each demanded pair, and every manifest row sharing a number with it ---- */
const SUBJECTS = [];
const LABEL = { 'C->S': 'RX', 'S->C': 'TX' };
for (const dir of ['C->S', 'S->C']) {
  for (const [k, v] of demands[dir]) {
    SUBJECTS.push({ subject: LABEL[dir] + ' demand ' + k + '->' + v + ' input', dir, wire: k, kind: 'demand-side' });
    SUBJECTS.push({ subject: LABEL[dir] + ' demand ' + k + '->' + v + ' output', dir, wire: v, kind: 'demand-side' });
    for (const r of rows) {
      const key = dir === 'C->S' ? r.raw : r.logical;
      const val = dir === 'C->S' ? r.logical : r.raw;
      if (r.raw === r.logical) continue;
      if (key === k || key === v || val === k || val === v) {
        if (key === k && val === v) continue; // the demand pair's own manifest row, already listed above
        if (key !== k) SUBJECTS.push({ subject: 'rival ' + r.name + ' input', dir, wire: key, kind: 'rival-side' });
        if (val !== v) SUBJECTS.push({ subject: 'rival ' + r.name + ' output', dir, wire: val, kind: 'rival-side' });
      }
    }
  }
}
// The shop requests the broad table already translated before this increment: the census has to show the
// request side arriving, or the reply-side demands would be arguing about answers to questions nobody asked.
const REQ_NAMES = ['eServer_SHOP_USER_WISH_LIST_REQ', 'eServer_COMBINATION_SHOP_GET_USE_INFO_REQ',
  'eServer_SHOP_CATEGORY_REQ', 'eServer_SHOP_REQUEST_CHECK_CASH_REQ', 'eServer_ENTRY_SYSTEM_SHOP_SCHEDULE_REQ',
  'eServer_SHOP_DISPLAY_LIST_REQ', 'eServer_SHOP_BUY_PRODUCTS_TOGETHER_ACK', 'eServer_SHOP_CATEGORY_ACK',
  'eServer_SHOP_USER_WISH_LIST_ACK', 'eServer_COMBINATION_SHOP_GET_USE_INFO_ACK', 'eServer_SHOP_REQUEST_CHECK_CASH_ACK'];
for (const name of REQ_NAMES) {
  const r = byName.get(name);
  if (!r) throw new Error('name not in manifest: ' + name);
  const req = /_REQ$|_SCHEDULE_REQ$/.test(name) || name.endsWith('URL_REQ');
  SUBJECTS.push({ subject: 'context ' + name + ' raw', dir: req ? 'C->S' : 'S->C', wire: r.raw, kind: 'context-raw' });
  if (!req) SUBJECTS.push({ subject: 'context ' + name + ' logical', dir: 'S->C', wire: r.logical, kind: 'context-logical' });
}

const out = [];
out.push('# Task 14.2 — shop-wire traffic census. Generated by tools/gen_task14_2_shop_census.js; do not hand-edit.');
out.push('# Input: ' + path.relative(ROOT, INPUT).replace(/\\/g, '/'));
out.push('# input_sha256: ' + digest);
out.push('# input_rows: ' + seen.length);
out.push('# input_connections: ' + new Set(seen.map(r => r[C.conn])).size);
out.push('# input_span: ' + seen[0][C.ts] + '..' + seen[seen.length - 1][C.ts]);
out.push('# Register rows are deduplicated per (dir, raw, logical, mapping_applied) per connection, so "rows" is not a');
out.push('#   packet count; the packet counts live in the boot logs. "connections" counts distinct connection_id.');
out.push('# A wire matches a register row when it is that row\'s raw_opcode OR its logical_opcode, which is why an');
out.push('#   untranslated number shows up as both (mapping_applied=no) while a translated one shows only its raw side.');
out.push('# csv_name_at_wire is what the R187237 client calls that number (csv/trgame_unpacked_opcode.csv), i.e. how the');
out.push('#   client reads the packet — a shop ACK arriving on a wire it names as another system is the defect.');
out.push('# subject kinds: demand-side = one side of a row in BroadTestMappingSet.DemandedRxPairs/DemandedTxPairs;');
out.push('#   rival-side = a number shared with that demand by another non-identity manifest row; context-* = the shop');
out.push('#   packets this increment did not demand, measured so the demands can be read in proportion.');
out.push('# No account identifier is read or written: the only columns touched are dir, raw_opcode, logical_opcode,');
out.push('#   mapping_applied, pkt_len, connection_id, timestamp_utc. connection_id is the capture instrument\'s own id.');
out.push(['subject', 'kind', 'direction', 'wire', 'csv_name_at_wire', 'rows', 'connections',
  'distinct_mapping_applied', 'distinct_pkt_len_b', 'first_timestamp_utc', 'last_timestamp_utc'].join('\t'));
const counts = {};
for (const s of SUBJECTS) {
  const m = measure(s.dir, s.wire);
  counts[m.rows === 0 ? 'zero' : 'traffic'] = (counts[m.rows === 0 ? 'zero' : 'traffic'] || 0) + 1;
  out.push([s.subject, s.kind, s.dir, s.wire, csvName.get(s.wire) || '?', m.rows, m.connections,
    m.mapping, m.lens, m.first, m.last].join('\t'));
}
out.push('# measured ' + SUBJECTS.length + ' subjects: ' + JSON.stringify(counts));

fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, out.join('\n') + '\n');
process.stdout.write(OUT + ' (' + SUBJECTS.length + ' subjects)\n');
