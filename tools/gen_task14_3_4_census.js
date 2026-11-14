'use strict';
/*
 * Task 14.3/14.4 — lobby-side systems census (item attributes, daily check-in, farm).
 *
 * The shop census (tools/gen_task14_2_shop_census.js) numbers the pairs the shop increment demanded. This
 * one numbers the three lobby-side systems Task 14 tested next, and it exists because two of them got
 * different answers: item attributes and daily check-in became demands, farm did not. A census that only
 * listed the pairs that were accepted would make the refused one look unexamined, so the refused farm
 * candidate is measured here with the same rows as the accepted demands — its key side, its output side
 * and the rivals it would have displaced — under kind=refused-*. The artifact is the evidence for the
 * refusal in reports/Task14/Task14_3_Farm_Recovery.md, not a to-do list.
 *
 * What is different from the shop generator, and why: there the rival list was read off the manifest by
 * number-sharing. Here the rival list is produced by replaying the shipped walk — the same build() that
 * tools/explain_broad_mapping_walk.js --displaced and --candidate use — so the census cannot disagree with
 * the code about who got displaced. A hand-copied rival list is exactly the thing that goes stale when a
 * later demand takes a number first, and demand 1967->1955 changed what the walk does to the row whose
 * output is 1967.
 *
 * Read-only. It reads the retained per-connection opcode register, the client's own opcode CSV, the
 * shipped manifest and the shipped demand lists, and writes one TSV. It never runs the server or the
 * client, never sends a packet, never opens a socket, never touches a database, never modifies a source
 * file, and never writes to the capture directory.
 *
 * Rows count REGISTER rows, not frames: bin/Logs/Agent/opcodes_seen.tsv dedups per
 * (direction, raw, logical, mapping_applied) per connection, so one row can stand for several packets.
 * The register only grows, so this file is a snapshot of the corpus named in its own header, and the
 * suite (tools/run_task14_3_4_acceptance.sh) re-renders it and demands byte-identity.
 *
 * Usage: node tools/gen_task14_3_4_census.js [inputTsv] [outputTsv]
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const walk = require('./explain_broad_mapping_walk.js');

const ROOT = path.resolve(__dirname, '..');
const INPUT = path.resolve(process.argv[2] || path.join('bin', 'Logs', 'Agent', 'opcodes_seen.tsv'));
const OUT = path.resolve(process.argv[3] || path.join('reports', 'Task14', 'evidence', 'Task14_3_4_lobby_systems_census.tsv'));

const CLIENT_CSV = path.join(ROOT, 'csv', 'trgame_unpacked_opcode.csv');
const MANIFEST = path.join(ROOT, 'AgentServer', 'AgentServer.Structuring.Opcode', 'R187237OpcodeTable.cs');

function read(p) { return fs.readFileSync(p, 'utf8').replace(/\r\n/g, '\n'); }

/* ---- the client's own naming of a wire, straight from its CSV ---- */
const csvName = new Map();
for (const line of read(CLIENT_CSV).split('\n')) {
  const f = line.split(',');
  if (/^\d+$/.test(f[0])) csvName.set(Number(f[0]), f[1]);
}

/* ---- manifest rows, for the walk tool's own name lookup ---- */
const manifestName = new Map();
{
  const re = /new Entry\("([^"]+)",\s*(\d+),\s*(\d+)\)/g;
  let m;
  while ((m = re.exec(read(MANIFEST)))) manifestName.set(m[1], { name: m[1], raw: Number(m[2]), logical: Number(m[3]) });
}
function manifestRow(name) {
  const r = manifestName.get(name);
  if (!r) throw new Error('name not in manifest: ' + name);
  return r;
}

/* ---- the retained register ---- */
if (!fs.existsSync(INPUT)) throw new Error('capture register not found: ' + INPUT);
const lines = read(INPUT).split('\n').filter(l => l.length);
const head = lines[0].replace(/^\uFEFF/, '').split('\t');
const col = k => { const i = head.indexOf(k); if (i < 0) throw new Error('column not in register: ' + k); return i; };
const C = { dir: col('dir'), raw: col('raw_opcode'), logical: col('logical_opcode'), map: col('mapping_applied'),
  len: col('pkt_len'), conn: col('connection_id'), ts: col('timestamp_utc') };
const seen = lines.slice(1).map(l => l.split('\t'));
const digest = crypto.createHash('sha256').update(fs.readFileSync(INPUT)).digest('hex');

function uniq(list, k) { return [...new Set(list.map(r => r[k]))].sort(); }
function stat(hits) {
  return {
    rows: hits.length,
    connections: new Set(hits.map(r => r[C.conn])).size,
    mapping: uniq(hits, C.map).join('|') || '-',
    lens: (uniq(hits, C.len).length > 8 ? uniq(hits, C.len).slice(0, 8).join('|') + '|…' : uniq(hits, C.len).join('|')) || '-',
    first: hits.length ? hits[0][C.ts] : '-',
    last: hits.length ? hits[hits.length - 1][C.ts] : '-'
  };
}

// A wire matches a register row when it is that row's raw_opcode OR its logical_opcode (same rule as the
// shop census), which is why rows_at_raw and rows_at_logical are reported separately: farm's 1192 is the
// case where the union hides something the split shows — raw 1192 arrives untranslated while raw 1614
// arrives translated INTO 1192, and those are two different packets sharing a number.
function measure(dir, wire) {
  const hits = seen.filter(r => r[C.dir] === dir && (r[C.raw] === String(wire) || r[C.logical] === String(wire)));
  const s = stat(hits);
  s.atRaw = hits.filter(r => r[C.raw] === String(wire)).length;
  s.atLogical = hits.filter(r => r[C.logical] === String(wire)).length;
  s.state = dir === 'C->S'
    ? (walk.rxKept.has(wire) ? 'RX kept->' + walk.rxKept.get(wire) : (walk.rxDrops.has(wire) ? 'RX dropped(' + walk.rxDrops.get(wire) + ')' : 'RX not-a-key'))
    : (walk.txKept.has(wire) ? 'TX kept->' + walk.txKept.get(wire) : (walk.txDrops.has(wire) ? 'TX dropped(' + walk.txDrops.get(wire) + ')' : 'TX not-a-key'));
  return s;
}

/* ---- rival derivation: replay the walk, diff the kept-state of the manifest rows it touches ---- */
const kv = (e, rx) => (rx ? [e.raw, e.logical] : [e.logical, e.raw]);

// Pairs whose fate is decided here. `accepted` rows are in the shipped demand lists (so the baseline for
// the diff is the walk WITHOUT any demands — what the rival's state would be if the demand had never been
// written); `refused` rows are not (so the baseline is the shipped walk and the diff is what accepting
// would cost). Using the wrong baseline is how a cost gets read as zero.
const FOCUS = [
  { label: 'RX demand', dir: 'C->S', accepted: true, pair: [1967, 1955], name: 'eServer_GET_USER_ITEM_ATTR_REQ' },
  { label: 'TX demand', dir: 'S->C', accepted: true, pair: [197, 1731], name: 'eServer_NEW_ATTENDANCE_GET_USER_INFO_ACK' },
  { label: 'RX refused', dir: 'C->S', accepted: false, pair: [1192, 1122], name: 'eServer_FARM_REQ' },
  { label: 'TX refused', dir: 'S->C', accepted: false, pair: [1122, 1192], name: 'eServer_FARM_REQ' }
];
for (const f of FOCUS) {
  const r = manifestRow(f.name);
  const got = f.dir === 'C->S' ? [r.raw, r.logical] : [r.logical, r.raw];
  if (got[0] !== f.pair[0] || got[1] !== f.pair[1]) {
    throw new Error(f.label + ' pair ' + f.pair.join('->') + ' is not manifest ' + f.name + ' in this orientation (' + got.join('->') + ')');
  }
}

function rivalsFor(f) {
  const rx = f.dir === 'C->S';
  const shippedExcluded = rx ? walk.rxExcluded : walk.txExcluded;
  const base = f.accepted
    ? walk.build(rx, false)
    : { kept: rx ? walk.rxKept : walk.txKept, drops: rx ? walk.rxDrops : walk.txDrops, excluded: shippedExcluded };
  const after = f.accepted ? walk.build(rx, true) : walk.build(rx, true, [f.pair]);
  const numbers = new Set(f.pair);
  const out = [];
  for (const e of after.nonIdentity) {
    const [k, v] = kv(e, rx);
    if (!(numbers.has(k) || numbers.has(v)) || (numbers.has(k) && numbers.has(v))) continue;
    if (base.kept.has(k) === after.kept.has(k)) continue;
    out.push({ name: e.name, key: k, value: v, lost: base.kept.has(k), reason: after.drops.get(k) || 'dropped' });
  }
  return { out, keptBefore: base.kept.size, keptAfter: after.kept.size,
    exclBefore: base.excluded, exclAfter: after.excluded };
}

const SUBJECTS = [];
const COST = [];
function add(subject, kind, dir, wire) { SUBJECTS.push({ subject, kind, dir, wire }); }

for (const f of FOCUS) {
  const tag = f.pair[0] + '->' + f.pair[1];
  const kind = f.accepted ? 'demand-side' : 'refused-candidate-side';
  add(f.label + ' ' + tag + ' input', kind, f.dir, f.pair[0]);
  add(f.label + ' ' + tag + ' output', kind, f.dir, f.pair[1]);
  const r = rivalsFor(f);
  COST.push({ f, r });
  for (const x of r.out) {
    add(f.label + ' ' + tag + ' rival ' + x.name + (x.lost ? ' (LOST:' + x.reason + ')' : ' (GAINED)') + ' input',
      f.accepted ? 'rival-side' : 'refused-rival-side', f.dir, x.key);
    if (!f.pair.includes(x.value)) {
      add(f.label + ' ' + tag + ' rival ' + x.name + ' output', f.accepted ? 'rival-side' : 'refused-rival-side', f.dir, x.value);
    }
  }
}

/* ---- context: the wires that make each verdict readable without re-running the walk ---- */
const CONTEXT = [
  // Item attributes: the reply side needed no demand because the walk already keeps TX 1697->1675; the
  // census has to show both sides empty, or the claim "this session could not have answered" is unfalsified.
  ['context item-attr reply request side (RX 1967 already demanded above)', 'C->S', 1967],
  ['context item-attr reply TX 1697 key side', 'S->C', 1697],
  ['context item-attr reply TX 1697 emitted wire', 'S->C', 1675],
  ['context item-attr number 1967 as a TX key (the displaced rival keeps its reply side)', 'S->C', 1967],
  // Daily check-in: the request already translated before this increment, the reply did not. Without the
  // request rows the reply rows prove nothing about which half of the exchange was broken.
  ['context attendance request RX 1615 key side', 'C->S', 1615],
  ['context attendance request RX 1615 emitted logical', 'C->S', 273],
  ['context attendance request TX mirror 273 key side', 'S->C', 273],
  ['context attendance request TX mirror 273 emitted wire', 'S->C', 1615],
  // The displaced check-in rival is one manifest row, eServer_GET_SERVERSETTING_INFO_CHANGED_ACK (197, 2021).
  // The demand took its TX side (logical 2021 -> wire 197). Its RX side, raw 197 -> 2021, is a different pair
  // and stays kept, so the number is not dead — it is dead only in the direction that would have answered this
  // client. These two rows are what stops A05's "untouched" from being an assertion with no measurement.
  ['context server-setting row inbound 197 (the kept RX side of the displaced rival)', 'C->S', 197],
  ['context inbound 2021 (not a key in this direction)', 'C->S', 2021],
  // Farm misdispatch: the frame on raw 1192 is read as logical 1192, which is the combination-shop item
  // detail request, and the answer below is the reply to THAT request.
  ['context combination-shop detail request raw side (1614 -> logical 1192)', 'C->S', 1614],
  ['context shop-detail answer the farm frame actually received (raw 595)', 'S->C', 595],
  ['context shop-detail answer logical side (1641)', 'S->C', 1641],
  ['context competition-event reply TX 455 key side', 'S->C', 455],
  ['context competition-event reply TX 455 emitted wire', 'S->C', 1122],
  // The farm REPLY half is not broken: R187237OpcodeTable.cs:418 pairs eServer_FARM_ACK (raw 1211, logical
  // 1958) and the walk keeps it in both directions, so farm traffic that the server starts reaches the client.
  // Refusing the candidate is about the request half only, and these two rows are what makes that readable.
  ['context farm ACK logical 1958 (eServer_FARM_ACK, R187237OpcodeTable.cs:418)', 'S->C', 1958],
  ['context farm ACK emitted wire 1211', 'S->C', 1211],
  ['context farm ACK inbound wire 1211 as an RX key', 'C->S', 1211],
  // Task 14 §2 P3 names TWO systems — "Farm / Public Park" — and the client has its own words for the park:
  // csv/trgame_unpacked_opcode.csv calls 1222 eServer_PARK_ROOM_LIST_REQ and 1455 eServer_MAKE_PARK_ROOM_REQ.
  // Both numbers are measured here because the honest answer about the park is not "the mapping is missing":
  // 1222 is already a live number on the server (its TX side is kept as the wedding-divorce ACK) and 1455 is
  // not a number the server defines at all. Seeing the traffic counts is what keeps that distinction a
  // measurement instead of a reading of the enum.
  ['context park list request as the client numbers it (server calls 1222 inbound nothing, outbound wedding-divorce)', 'C->S', 1222],
  ['context park list request outbound side (TX kept -> 1136, a different system entirely)', 'S->C', 1222],
  ['context make-park-room request as the client numbers it (1455 exists in no server enum or manifest row)', 'C->S', 1455],
  ['context make-park-room request outbound side', 'S->C', 1455],
  // Task 14 §2 P4 asks about the "claim reward flow" and "duplicate claim prevention", which is the second
  // attendance packet pair: eServer_NEW_ATTENDANCE_RECV_REWARD_REQ (561, 771) and _ACK (207, 579). Both are
  // already kept by the walk, so the claim needs no demand — and all four numbers are empty in the corpus,
  // which is what turns "no row was written for the claim" from an omission into a measurement: the client
  // never reached the claim because the panel never received the reply above.
  ['context check-in claim request wire 561 (RX kept -> logical 771)', 'C->S', 561],
  ['context check-in claim request logical 771 (the number PackedAckMap.cs:254 dispatches on)', 'C->S', 771],
  ['context check-in claim reply TX key side 579 (kept -> wire 207)', 'S->C', 579],
  ['context check-in claim reply emitted wire 207', 'S->C', 207]
];
for (const [subject, dir, wire] of CONTEXT) add(subject, 'context', dir, wire);

const out = [];
out.push('# Task 14.3/14.4 — lobby-side systems census (item attributes, daily check-in, farm).');
out.push('# Generated by tools/gen_task14_3_4_census.js; do not hand-edit.');
out.push('# Input: ' + path.relative(ROOT, INPUT).replace(/\\/g, '/'));
out.push('# input_sha256: ' + digest);
out.push('# input_rows: ' + seen.length);
out.push('# input_connections: ' + new Set(seen.map(r => r[C.conn])).size);
out.push('# input_span: ' + seen[0][C.ts] + '..' + seen[seen.length - 1][C.ts]);
out.push('# Register rows are deduplicated per (dir, raw, logical, mapping_applied) per connection, so "rows" is not a');
out.push('#   packet count; the packet counts live in the boot logs. "connections" counts distinct connection_id.');
out.push('# A wire matches a register row when it is that row\'s raw_opcode OR its logical_opcode, and rows_at_raw /');
out.push('#   rows_at_logical give the two halves separately: farm\'s 1192 is where the union hides that raw 1192 arrives');
out.push('#   untranslated while raw 1614 arrives translated INTO 1192 — two different packets sharing one number.');
out.push('#   rows_at_logical counts every register row whose logical_opcode equals the wire, which includes the');
out.push('#   untranslated ones (logical == raw), so rows_at_raw + rows_at_logical is not a total.');
out.push('# walk_state is this census\'s reading of the shipped broad table for that direction and number, taken from the');
out.push('#   same build() as tools/explain_broad_mapping_walk.js: kept->N (the resolver maps it), dropped(reason) (it');
out.push('#   passes through untranslated), not-a-key (no pair in this direction is keyed on it).');
out.push('# csv_name_at_wire is what the R187237 client calls that number (csv/trgame_unpacked_opcode.csv), i.e. how the');
out.push('#   client reads the packet — a farm request answered as a shop packet is the defect, and this names both sides.');
out.push('# subject kinds: demand-side / rival-side = an accepted row of BroadTestMappingSet and what its seeding cost');
out.push('#   (costs are derived by replaying the walk with the demand lists removed, never copied by hand);');
out.push('#   refused-candidate-side / refused-rival-side = eServer_FARM_REQ\'s pair, which is NOT in the shipped table,');
out.push('#   measured the same way so the refusal has the same evidence base as the acceptances.');
out.push('# Displacement cost per focus pair, from the same replay:');
for (const { f, r } of COST) {
  out.push('#   ' + f.label + ' ' + f.pair[0] + '->' + f.pair[1]
    + ': kept=' + r.keptBefore + '->' + r.keptAfter + ' excluded=' + r.exclBefore + '->' + r.exclAfter
    + '; rivals ' + (r.out.length ? r.out.map(x => x.name + '(' + x.key + '->' + x.value + (x.lost ? ' LOST:' + x.reason : ' GAINED') + ')').join(' | ') : 'none')
    + ' [reproduce: node tools/explain_broad_mapping_walk.js '
    + (f.accepted ? '--displaced' : '--candidate ' + (f.dir === 'C->S' ? 'RX' : 'TX') + ':' + f.pair.join(':')) + ']');
}
out.push('# No account identifier is read or written: the only columns touched are dir, raw_opcode, logical_opcode,');
out.push('#   mapping_applied, pkt_len, connection_id, timestamp_utc. connection_id is the capture instrument\'s own id.');
out.push(['subject', 'kind', 'direction', 'wire', 'csv_name_at_wire', 'rows', 'rows_at_raw', 'rows_at_logical',
  'connections', 'distinct_mapping_applied', 'distinct_pkt_len_b', 'walk_state',
  'first_timestamp_utc', 'last_timestamp_utc'].join('\t'));
const counts = {};
for (const s of SUBJECTS) {
  const m = measure(s.dir, s.wire);
  const bucket = m.rows === 0 ? 'zero' : 'traffic';
  counts[bucket] = (counts[bucket] || 0) + 1;
  out.push([s.subject, s.kind, s.dir, s.wire, csvName.get(s.wire) || '?', m.rows, m.atRaw, m.atLogical,
    m.connections, m.mapping, m.lens, m.state, m.first, m.last].join('\t'));
}
out.push('# measured ' + SUBJECTS.length + ' subjects: ' + JSON.stringify(counts));

fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, out.join('\n') + '\n');
process.stdout.write(OUT + ' (' + SUBJECTS.length + ' subjects)\n');
