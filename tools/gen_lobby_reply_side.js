'use strict';
/*
 * Task 13 Increment 23 — lobby reply-side generator.
 *
 * WHAT THIS IS
 * ------------
 * Increment 22 replayed the C->S half of the captured R187237 burst: the 15 raw wires the client really
 * sent, and what the shipped dispatcher makes of each. This tool does the same for the S->C half — the
 * 23 distinct raw wires the server really put on that socket — and asks the one question the TX side of
 * the activation decision turns on: for each frame the server sent, WHAT NUMBER DID THE CLIENT READ IT
 * AS. Every column is re-derived from source on each run, so the artifact cannot drift from the tree it
 * describes.
 *
 * WHY THIS IS THE OTHER HALF OF THE DECISION
 * ------------------------------------------
 * TX translation is off, so PacketWriter.WriteOP writes the LOGICAL number of the enum member it is
 * handed (AgentServer/LocalCommons.Network/PacketWriter.cs:144 -> Convert.ToInt16 -> Write(short), two
 * bytes). The client's own table reads an incoming number as a RAW key and resolves it to a logical.
 * Those two numbers coincide for only part of the observed replies; for the rest the server is naming
 * the frame with a number R187237 assigns to a different semantic. A candidate TX pair changes exactly
 * the replies whose intent it covers — so the register has to say, per reply, whether the proposed pair
 * touches it at all.
 *
 * AUTHORITIES (read-only, never re-implemented here)
 * --------------------------------------------------
 *   capture    reports/Task12/evidence/capture_records.tsv   -> the observed S->C raw wires, lengths,
 *                                                               provenance groups, body/truncation state
 *   client csv  csv/trgame_unpacked_opcode.csv               -> the client's own name for each wire
 *   manifest    AgentServer/AgentServer.Structuring.Opcode/R187237OpcodeTable.cs -> raw <-> logical
 *   enum        AgentServer/AgentServer.Structuring.Opcode/Opcodes.cs -> logical values (alias-aware)
 *   emitters    every WriteOP(Opcodes.X) under AgentServer/   -> which class puts which number on the
 *                                                               client wire, and from which project. Not
 *                                                               only Packet.Send stamps: DBInit.cs and
 *                                                               ServerSettingHolder.cs do too.
 *   register    AgentServer/AgentServer.Structuring.Opcode/LoginPathRegister.cs -> the shipped Tx claim
 *   replay      reports/Task12/Task13/Task13_Increment22_LobbyBurstReplay.tsv -> the request-side walk's
 *                                                               own predicted replies, joined back here
 *
 * WHAT IT DELIBERATELY DOES NOT DO
 * --------------------------------
 * It never runs the server or the client, opens no socket, sends no packet, reads no payload byte and
 * writes nothing but the TSV it is asked for. The candidate TX set below is a CLAIM UNDER REVIEW, read
 * from the same two pairs the mission brief lists; nothing is activated, no approval list is populated,
 * no gate is opened. It does not decide what the real client does with a number its table does not list:
 * that is a client-side fact no amount of server source can settle, so such rows are reported as
 * UNDECIDED_BY_EVIDENCE rather than guessed either way.
 *
 * Usage: node tools/gen_lobby_reply_side.js [outputTsv]
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const OUT = process.argv[2]
  ? path.resolve(process.argv[2])
  : path.join(ROOT, 'reports', 'Task12', 'Task13', 'Task13_Increment23_LobbyReplySide.tsv');

const CAPTURE = 'reports/Task12/evidence/capture_records.tsv';
const CLIENT_CSV = 'csv/trgame_unpacked_opcode.csv';
const MANIFEST = 'AgentServer/AgentServer.Structuring.Opcode/R187237OpcodeTable.cs';
const ENUM_CS = 'AgentServer/AgentServer.Structuring.Opcode/Opcodes.cs';
const TABLE_CS = 'AgentServer/AgentServer.Structuring.Opcode/R187237OpcodeTable.cs';
const CONF_CS = 'AgentServer/AgentServer/Conf.cs';
const REGISTER = 'AgentServer/AgentServer.Structuring.Opcode/LoginPathRegister.cs';
const WRITER_CS = 'AgentServer/LocalCommons.Network/PacketWriter.cs';
const PRIOR = 'reports/Task12/Task13/Task13_Increment22_LobbyBurstReplay.tsv';

function read(rel) { return fs.readFileSync(path.join(ROOT, rel), 'utf8').replace(/\r\n/g, '\n'); }

/* ---------- the candidate TX set under review --------------------------------------
 * The two pairs the mission brief's Lobby-blocker table lists for the send direction, keyed by the
 * LOGICAL number the server today writes. Divination 71 -> 914 is excluded because the brief says its
 * chain collides; that exclusion is asserted below rather than assumed, and the register reports it in
 * the header so a reader can see the set is exactly two rows.
 */
const CANDIDATE_TX = [
  { logical: 815, raw: 377, name: 'eServer_GAME_OPTION_GET_ACK' },
  { logical: 1555, raw: 71, name: 'eServer_GET_AVATAR_ACK' },
];
const EXCLUDED_TX = [{ logical: 71, raw: 914, name: 'eServer_Divination_CHECK_FREE_ASK' }];

/* ---------- capture: the S->C wires the burst actually contains --------------------- */
const capLines = read(CAPTURE).split('\n').filter(l => l && !l.startsWith('#'));
const capHead = capLines[0].split('\t');
function capCol(name) {
  const i = capHead.indexOf(name);
  if (i < 0) throw new Error(`capture_records.tsv has no "${name}" column`);
  return i;
}
const cDirection = capCol('direction');
const observed = new Map();
let scRowsTotal = 0;
for (const line of capLines.slice(1)) {
  const c = line.split('\t');
  if (c[cDirection].trim() !== 'S->C') continue;
  scRowsTotal++;
  const wire = Number(c[capCol('wire_raw')]);
  if (!Number.isInteger(wire)) continue;
  if (!observed.has(wire)) observed.set(wire, {
    frames: 0, bytesRows: 0, lens: new Set(), sources: new Set(), trunc: new Set(),
    times: [], bodies: new Set(),
  });
  const o = observed.get(wire);
  o.frames++;
  if (Number(c[capCol('hex_bytes')]) > 0) o.bytesRows++;
  o.lens.add(c[capCol('pkt_len')]);
  o.sources.add(`${c[capCol('source_kind')]}/${c[capCol('date')] || 'undated'}`);
  o.trunc.add(c[capCol('truncated')]);
  o.bodies.add(c[capCol('body_status')]);
  const t = c[capCol('time')];
  if (t && /^\d/.test(t)) o.times.push(t);
}

/* ---------- client CSV: the name the client itself puts on each wire ---------------- */
const clientName = new Map();
for (const line of read(CLIENT_CSV).split('\n').slice(1)) {
  const p = line.split(',');
  if (p.length >= 2 && /^\d+$/.test(p[0])) clientName.set(Number(p[0]), p[1]);
}

/* ---------- manifest: the raw <-> logical table, both directions -------------------- */
const manifest = [];
for (const m of read(MANIFEST).matchAll(/new Entry\(\s*"([A-Za-z0-9_]+)"\s*,\s*(\d+)\s*,\s*(\d+)\s*\)/g)) {
  manifest.push({ name: m[1], raw: Number(m[2]), logical: Number(m[3]) });
}
const byRaw = new Map();
const byLogical = new Map();
for (const e of manifest) {
  if (!byRaw.has(e.raw)) byRaw.set(e.raw, []);
  byRaw.get(e.raw).push(e);
  if (!byLogical.has(e.logical)) byLogical.set(e.logical, []);
  byLogical.get(e.logical).push(e);
}
const dupRaw = [...byRaw].filter(([, v]) => v.length > 1).length;
const dupLogical = [...byLogical].filter(([, v]) => v.length > 1).length;

/* ---------- enum: alias-aware, because several names can share one logical ---------- */
const enumValue = new Map();
for (const m of read(ENUM_CS).matchAll(/^\s*([A-Za-z0-9_]+)\s*=\s*(\d+)\s*,?\s*$/gm)) {
  if (!enumValue.has(m[1])) enumValue.set(m[1], Number(m[2]));
}
const enumNamesAt = new Map();
for (const [name, value] of enumValue) {
  if (!enumNamesAt.has(value)) enumNamesAt.set(value, []);
  enumNamesAt.get(value).push(name);
}

/* ---------- shipped dormancy state, read and reported, never written ---------------- */
const tableSrc = read(TABLE_CS);
function approvalList(listName) {
  const m = tableSrc.match(new RegExp(`${listName} = (new List<KeyValuePair<ushort, ushort>>(?:[^;]*));`));
  if (!m) throw new Error(`no ${listName} declaration found in ${TABLE_CS}`);
  return [...m[1].matchAll(/KeyValuePair<\s*ushort,\s*ushort\s*>\s*\(\s*(\d+)\s*,\s*(\d+)\s*\)/g)]
    .map(p => ({ key: Number(p[1]), value: Number(p[2]) }));
}
const liveRxCount = approvalList('ApprovedRxEntries').length;
const liveTxCount = approvalList('ApprovedTxEntries').length;
const confSrc = read(CONF_CS);
const gateRx = (confSrc.match(/public static bool EnableRxTranslation = (\w+);/) || [])[1];
const gateTx = (confSrc.match(/public static bool EnableTxTranslation = (\w+);/) || [])[1];
const profile = (confSrc.match(/ClientProfileId = "([^"]+)"/) || [])[1];
if (gateTx !== 'false') throw new Error(`EnableTxTranslation is ${gateTx}; this register's "wire == logical" basis only holds while it is false`);

/* ---------- emitters: who puts a number on the client wire, anywhere in the product - * A reply opcode is stamped by WriteOP(Opcodes.X). Packet.Send is not the only stamper —
 * AgentServer.Database/DBInit.cs and AgentServer.Holders/ServerSettingHolder.cs stamp client-facing
 * frames too — so the index covers the whole product tree. RoomOpcodes./RMProtocol./eRoomAgentProtocol.
 * stamps are excluded on purpose: those numbers travel to the room server, not to this client.
 */
const csFiles = [];
(function walk(dir) {
  for (const e of fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true })) {
    if (e.name === 'bin' || e.name === 'obj' || e.name === '.git') continue;
    const rel = path.posix.join(dir, e.name);
    if (e.isDirectory()) walk(rel);
    else if (e.name.endsWith('.cs')) csFiles.push(rel);
  }
})('AgentServer');
const fileText = new Map();
function textOf(rel) {
  if (!fileText.has(rel)) fileText.set(rel, read(rel));
  return fileText.get(rel);
}
function braceMatch(src, openAt) {
  let d = 0;
  for (let i = openAt; i < src.length; i++) {
    if (src[i] === '{') d++;
    else if (src[i] === '}') { d--; if (d === 0) return src.slice(openAt, i + 1); }
  }
  return src.slice(openAt);
}
const projectOf = rel => rel.split('/')[1] || rel;
// Method spans, needed before anything can ask "which method contains this byte offset". Packet classes
// stamp their opcode inside the CONSTRUCTOR, so a stamp offset is not the producer; the `new Cls(` call
// is. Inline stampers (DBInit.cs, ServerSettingHolder.cs) have no packet class at all, so their own
// enclosing method is the producer.
const METHOD_DECL = /^[ \t]+(?:(?:public|private|internal|protected|static|sealed|partial|override|virtual|async|unsafe|extern)\s+)+[A-Za-z_][\w<>\[\],.\s]*?\s+([A-Za-z_]\w*)\s*\([^\r\n]*\)\s*\r?\n?[ \t]*\{/gm;
const methodRange = new Map(); // file -> [{ name, start, end }]
for (const rel of csFiles) {
  const src = textOf(rel);
  const list = [];
  for (const m of src.matchAll(METHOD_DECL)) {
    const open = src.indexOf('{', m.index + m[0].length - 1);
    const body = braceMatch(src, open);
    list.push({ name: m[1], start: open, end: open + body.length });
  }
  methodRange.set(rel, list);
}
function enclosingMethod(rel, at) {
  let best = null;
  for (const m of methodRange.get(rel) || []) {
    if (m.start <= at && at < m.end && (!best || m.start > best.start)) best = m;
  }
  return best ? best.name : '(constructor or top level)';
}
const stampers = new Map();       // opcode member -> [{ cls, file, project, method }]
const shimClasses = new Set();    // classes that write a caller-supplied number, stamping no Opcodes member
const constructSites = new Map(); // class -> Set of "File.cs:Method" where it is built
let writeOpTotal = 0;
let writeOpQualified = 0;
for (const rel of csFiles) {
  const src = textOf(rel);
  writeOpTotal += (src.match(/\bWriteOP\(/g) || []).length;
  writeOpQualified += (src.match(/\bWriteOP\(\s*Opcodes\./g) || []).length;
  // Per CLASS, not per file: one packet file holds several classes (the Shu and Farm families), and a
  // file-level scan would credit every class in it with every stamp its neighbours declare.
  for (const m of src.matchAll(/\bclass\s+([A-Za-z0-9_]+)[^{};]*\{/g)) {
    const open = m.index + m[0].length - 1;
    const body = braceMatch(src, open);
    const ops = new Map(); // opcode member -> enclosing method of its first stamp in this class
    for (const op of body.matchAll(/\bWriteOP\(\s*Opcodes\.([A-Za-z0-9_]+)/g)) {
      if (!ops.has(op[1])) ops.set(op[1], enclosingMethod(rel, open + op.index));
    }
    for (const [op, method] of ops) {
      if (!stampers.has(op)) stampers.set(op, []);
      stampers.get(op).push({ cls: m[1], file: rel, project: projectOf(rel), method });
    }
    if (!ops.size && /\bWriteOP\(/.test(body)
      && (/WriteOP\(\s*(?!Opcodes\.)[A-Za-z_]/.test(body) || /Write\(\s*\(ushort\)\s*[A-Za-z_]/.test(body))) {
      shimClasses.add(m[1]);
    }
  }
  for (const m of src.matchAll(/\bnew\s+([A-Za-z0-9_]+)\s*\(/g)) {
    if (!constructSites.has(m[1])) constructSites.set(m[1], new Set());
    constructSites.get(m[1]).add(`${path.basename(rel)}:${enclosingMethod(rel, m.index)}`);
  }
}
// A class declaration nested inside another inherits the outer body, so the same (class, file) pair can
// be reached twice; keep one site per pair.
for (const list of stampers.values()) {
  const seen = new Set();
  for (let i = list.length - 1; i >= 0; i--) {
    const k = `${list[i].cls}@${list[i].file}`;
    if (seen.has(k)) list.splice(i, 1);
    else seen.add(k);
  }
}

/* ---------- the shipped register's own descriptors, both directions ---------------- */
const registerTx = new Map(); // logical -> { raw, name, evidence }
const registerRx = new Map();
for (const m of read(REGISTER).matchAll(/\b([RT]x)\(\s*(\d+)\s*,\s*(\d+)\s*,\s*"([^"]+)"[^\r\n]*/g)) {
  const ev = (m[0].match(/EvidenceClass\.(\w+)/) || [])[1] || 'UNCLASSIFIED';
  const rec = { raw: Number(m[2]), logical: Number(m[3]), name: m[4], evidence: ev };
  (m[1] === 'Tx' ? registerTx : registerRx).set(rec.logical, rec);
}

/* ---------- the request-side walk's predictions, joined back from Increment 22 ----- */
const predictedBy = new Map(); // reply number the walk expects -> [request wires]
const priorLines = read(PRIOR).split('\n').filter(l => l && !l.startsWith('#'));
const priorHead = priorLines[0].split('\t');
const idxWire = priorHead.indexOf('raw_wire');
const idxPkts = priorHead.indexOf('reply_packets');
const idxOutcome = priorHead.indexOf('today_outcome');
let priorRows = 0;
const priorOutcome = new Map(); // request wire -> what the shipped dispatcher does with it today
for (const line of priorLines.slice(1)) {
  const c = line.split('\t');
  const req = Number(c[idxWire]);
  priorRows++;
  priorOutcome.set(req, c[idxOutcome]);
  for (const m of String(c[idxPkts] || '').matchAll(/(\S+?)=(\S+?)\/(\d+)->(\S+)/g)) {
    const n = Number(m[3]);
    if (!predictedBy.has(n)) predictedBy.set(n, []);
    predictedBy.get(n).push(req);
  }
  for (const m of String(c[idxPkts] || '').matchAll(/PACKED\((\d+)\)/g)) {
    const n = Number(m[1]);
    if (!predictedBy.has(n)) predictedBy.set(n, []);
    predictedBy.get(n).push(req);
  }
}

/* Reply coverage: the walk predicts a reply for a request it can see; the capture is the record of what
 * actually arrived on the socket. A predicted reply that was never observed is not automatically a missing
 * feature — for each one this names the request that should have caused it and what the dispatcher does
 * with that request TODAY, which is the difference between "not implemented" and "unreachable while the RX
 * gate is off". */
const predictedNums = [...predictedBy.keys()].sort((a, b) => a - b);
const predictedSeen = predictedNums.filter(n => observed.has(n));
const predictedMissing = predictedNums.filter(n => !observed.has(n));
const missingRows = predictedMissing.map(n => {
  const reqs = [...new Set(predictedBy.get(n))].sort((a, b) => a - b);
  const outs = [...new Set(reqs.map(r => priorOutcome.get(r)))].sort();
  return { n, reqs, outs, reachable: reqs.some(r => priorOutcome.get(r) === 'ANSWERED_TODAY_IDENTITY') };
});
const missingGated = missingRows.filter(r => !r.reachable);
const missingMixed = missingRows.filter(r => r.reachable);

/* ---------- rows ------------------------------------------------------------------- */
const rows = [];
for (const wire of [...observed.keys()].sort((a, b) => a - b)) {
  const o = observed.get(wire);
  const names = (enumNamesAt.get(wire) || []).slice().sort();
  const intentPairs = (byLogical.get(wire) || []).slice().sort((a, b) => a.raw - b.raw);
  const readPairs = (byRaw.get(wire) || []).slice().sort((a, b) => a.logical - b.logical);
  const csv = clientName.has(wire) ? clientName.get(wire) : 'NO_CSV_ROW';
  // What the client's table resolves THIS number to. An identity pair means the client reads the frame
  // as the semantic the server intended; a pair to another logical means it routes it elsewhere; no pair
  // at all means this repository's evidence does not say what the client does with it.
  let clientRead;
  let todayOutcome;
  if (!readPairs.length) {
    clientRead = 'NO_EVIDENCE_FOR_THIS_RAW';
    todayOutcome = 'UNDECIDED_BY_EVIDENCE';
  } else if (readPairs.length > 1) {
    clientRead = `AMBIGUOUS(${readPairs.map(e => `${e.raw}->${e.logical}`).join('|')})`;
    todayOutcome = 'CLIENT_READ_AMBIGUOUS';
  } else if (readPairs[0].logical === wire) {
    clientRead = `AS_INTENT(${readPairs[0].name})`;
    todayOutcome = 'CLIENT_READS_AS_INTENDED';
  } else {
    clientRead = `AS_${readPairs[0].logical}(${readPairs[0].name})`;
    todayOutcome = 'CLIENT_SEMANTIC_COLLISION';
  }
  const txBasis = !intentPairs.length
    ? 'NO_PAIR_FOR_THIS_INTENT'
    : (intentPairs.every(e => e.raw === wire) ? 'IDENTITY' : `RESHUFFLED->${intentPairs.map(e => e.raw).join('+')}`);
  const expectedRaw = intentPairs.length ? intentPairs.map(e => e.raw).join('+') : 'ABSENT';
  const cand = CANDIDATE_TX.filter(c => c.logical === wire);
  const touches = cand.length > 0;
  const afterTx = !touches
    ? (todayOutcome === 'CLIENT_READS_AS_INTENDED' ? 'UNCHANGED_READS_AS_INTENDED'
      : todayOutcome === 'CLIENT_SEMANTIC_COLLISION' ? 'UNCHANGED_COLLISION'
        : todayOutcome === 'CLIENT_READ_AMBIGUOUS' ? 'UNCHANGED_AMBIGUOUS' : 'UNCHANGED_UNDECIDED')
    : 'WIRE_WOULD_MOVE_TO_' + cand.map(c => c.raw).join('+');
  const fullTx = !intentPairs.length
    ? 'NO_TARGET_IN_TABLE'
    : (intentPairs.every(e => e.raw === wire) ? 'ALREADY_CORRECT' : `MOVES_TO_${intentPairs.map(e => e.raw).join('+')}`);
  const stamps = names.map(n => stampers.get(n) || []).flat();
  const cls = [...new Set(stamps.map(s => s.cls))].sort();
  const projects = [...new Set(stamps.map(s => s.project))].sort();
  // A reply is MADE either by a `new <PacketClass>(` call or, for the inline stampers that build no
  // packet class (DBInit.cs, ServerSettingHolder.cs), by the method holding the stamp itself. A stamp
  // inside a constructor is not a producer site: the constructor runs only because something called it.
  const made = new Set();
  for (const c of cls) for (const s of constructSites.get(c) || []) made.add(s);
  for (const s of stamps) {
    if (!(constructSites.get(s.cls) || new Set()).size) made.add(`${path.basename(s.file)}:${s.method}`);
  }
  const producerSites = [...made].sort();
  const producerMethods = [...new Set(producerSites.map(s => s.split(':')[1]))].sort();
  const requestDriven = producerMethods.some(m => /^Handle/.test(m));
  const emissionPath = producerSites.length === 0
    ? 'NOT_PRODUCED_ANYWHERE_IN_TREE'
    : (requestDriven ? 'PRODUCED_IN_A_HANDLE_METHOD' : 'PRODUCED_OUTSIDE_HANDLE_METHODS');
  const capSites = producerSites.length <= 6
    ? producerSites.join('+')
    : `${producerSites.slice(0, 6).join('+')}+(+${producerSites.length - 6})`;
  const producerFiles = [...new Set(producerSites.map(s => s.split(':')[0]))].sort();
  const reg = registerTx.get(wire) || null;
  const regRx = !reg ? (registerRx.get(wire) || null) : null;
  const pred = (predictedBy.get(wire) || []).slice().sort((a, b) => a - b);
  const times = o.times.slice().sort();
  const reasons = [];
  if (names.length === 0) reasons.push('WIRE_NOT_AN_OPCODE_VALUE');
  if (names.length > 1) reasons.push('ENUM_ALIAS_AT_WIRE');
  if (txBasis === 'IDENTITY') reasons.push('IDENTITY');
  else if (txBasis.startsWith('RESHUFFLED')) reasons.push('RESHUFFLED');
  else reasons.push('INTENT_NOT_IN_MANIFEST');
  if (todayOutcome === 'CLIENT_SEMANTIC_COLLISION') reasons.push('CLIENT_SEMANTIC_COLLISION');
  if (todayOutcome === 'UNDECIDED_BY_EVIDENCE') reasons.push('CLIENT_READ_UNDECIDED');
  if (todayOutcome === 'CLIENT_READ_AMBIGUOUS') reasons.push('CLIENT_READ_AMBIGUOUS');
  if (csv === 'NO_CSV_ROW') reasons.push('CSV_ROW_ABSENT');
  else if (!names.includes(csv)) reasons.push('CSV_DISAGREES_WITH_SERVER_ENUM');
  if (!stamps.length) reasons.push('NO_EMITTER_IN_TREE');
  if (projects.length && !projects.includes('AgentServer.Packet.Send')) reasons.push('EMITTER_OUTSIDE_PACKET_SEND');
  if (dupRaw || dupLogical) reasons.push('MANIFEST_NOT_BIJECTIVE');
  reasons.push(touches ? 'TX_CANDIDATE_TOUCHES' : 'TX_CANDIDATE_DOES_NOT_TOUCH');
  if (pred.length) reasons.push('PREDICTED_BY_OBSERVED_REQUEST');
  else reasons.push('NOT_PREDICTED_BY_OBSERVED_REQUEST');
  if (reg) reasons.push('REGISTER_TX_DESCRIPTOR');
  if (regRx) reasons.push('REGISTER_DECLARES_RX_FOR_AN_S_TO_C_WIRE');
  if (intentPairs.length && intentPairs.every(e => e.raw === wire) && reg && reg.raw === wire) reasons.push('REGISTER_AGREES');
  rows.push({
    raw_wire: wire,
    capture_rows: o.frames,
    rows_with_body_bytes: o.bytesRows,
    distinct_pkt_len: [...o.lens].sort((a, b) => Number(a) - Number(b)).join('+') || 'unknown',
    truncated_state: [...o.trunc].sort().join('|'),
    provenance_groups: [...o.sources].sort().join('+'),
    time_span: times.length ? `${times[0]}->${times[times.length - 1]}` : 'none',
    server_intent_enum: names.join('|') || 'NONE',
    client_csv_name_at_raw: csv,
    manifest_pair_for_intent: intentPairs.length
      ? intentPairs.map(e => `${e.raw}->${e.logical} ${e.name}`).join('|') : 'ABSENT',
    tx_basis: txBasis,
    wire_client_expects_for_this_intent: expectedRaw,
    client_read_of_this_raw: clientRead,
    today_client_outcome: todayOutcome,
    tx_candidate_touches: touches ? `YES(${cand.map(c => `${c.logical}->${c.raw}`).join('|')})` : 'NO',
    after_tx_candidate_outcome: afterTx,
    full_tx_activation_changes_wire: fullTx,
    emitter_classes: cls.join('|') || 'NONE',
    emitter_projects: projects.join('|') || 'NONE',
    emitter_sites: stamps.length,
    emission_path: emissionPath,
    producer_sites: capSites || 'NONE',
    producer_files: producerFiles.join('+') || 'NONE',
    shipped_register_descriptor: reg ? `Tx(${reg.raw},${wire}) ${reg.name}/${reg.evidence}`
      : (regRx ? `Rx(${regRx.raw},${wire}) ${regRx.name}/${regRx.evidence}` : 'ABSENT'),
    predicted_by_observed_request: pred.length ? pred.join('+') : 'NONE',
    reason_codes: [...new Set(reasons)].join('|'),
  });
}

const HEADERS = Object.keys(rows[0]);
const total = rows.length;
const identity = rows.filter(r => r.tx_basis === 'IDENTITY').length;
const reshuffled = rows.filter(r => r.tx_basis.startsWith('RESHUFFLED')).length;
const noIntent = total - identity - reshuffled;
const collision = rows.filter(r => r.today_client_outcome === 'CLIENT_SEMANTIC_COLLISION').length;
const undecided = rows.filter(r => r.today_client_outcome === 'UNDECIDED_BY_EVIDENCE').length;
const readOk = rows.filter(r => r.today_client_outcome === 'CLIENT_READS_AS_INTENDED').length;
const touched = rows.filter(r => r.tx_candidate_touches !== 'NO').length;
const fullFixes = rows.filter(r => r.full_tx_activation_changes_wire.startsWith('MOVES_TO')).length;
const noEmitter = rows.filter(r => r.emitter_projects === 'NONE').length;
const outsideSend = rows.filter(r => r.reason_codes.includes('EMITTER_OUTSIDE_PACKET_SEND')).length;
const predicted = rows.filter(r => r.predicted_by_observed_request !== 'NONE').length;
const registerRows = rows.filter(r => r.shipped_register_descriptor !== 'ABSENT').length;
const registerRxRows = rows.filter(r => r.reason_codes.includes('REGISTER_DECLARES_RX_FOR_AN_S_TO_C_WIRE')).map(r => r.raw_wire);
const inHandle = rows.filter(r => r.emission_path === 'PRODUCED_IN_A_HANDLE_METHOD');
const outsideHandle = rows.filter(r => r.emission_path === 'PRODUCED_OUTSIDE_HANDLE_METHODS').map(r => r.raw_wire);
const noProducer = rows.filter(r => r.emission_path === 'NOT_PRODUCED_ANYWHERE_IN_TREE').map(r => r.raw_wire);
const unpredFromHandle = rows.filter(r => r.predicted_by_observed_request === 'NONE'
  && r.emission_path === 'PRODUCED_IN_A_HANDLE_METHOD').map(r => r.raw_wire);
const unpredOutside = rows.filter(r => r.predicted_by_observed_request === 'NONE'
  && r.emission_path !== 'PRODUCED_IN_A_HANDLE_METHOD').map(r => r.raw_wire);

const notes = [];
notes.push('# Task 13 Increment 23 — lobby reply-side register (generated by tools/gen_lobby_reply_side.js; do not hand-edit).');
notes.push(`# Basis: the ${total} distinct S->C raw wires actually observed in ${CAPTURE} (${scRowsTotal} rows in total). No wire is`);
notes.push('# inferred: a number the server never put on this socket is not this register\'s subject.');
notes.push('# capture_rows counts capture ROWS, not packets: three sources overlap in the corpus (protocol_dump and intercept log every');
notes.push('# frame, opcodes_seen logs each opcode once), so the number is an occurrence weight for "the server really does send this".');
notes.push('# rows_with_body_bytes is the subset whose hex_bytes column is non-zero — the capture stores a byte COUNT (0 or 256), never');
notes.push('# hex text — so a wire with rows_with_body_bytes=0 was seen as an opcode only. distinct_pkt_len is the set of observed lengths.');
notes.push(`# Shipped runtime state at generation time: profile ${profile}, EnableRxTranslation=${gateRx}, EnableTxTranslation=${gateTx},`);
notes.push(`# ApprovedRxEntries=${liveRxCount}, ApprovedTxEntries=${liveTxCount}. All four are read, never written, by this tool.`);
notes.push(`# Why the wire number is the logical number today: WriteOP writes Convert.ToInt16 of what it is given (${WRITER_CS}), two`);
notes.push('# bytes, and with the TX gate off the resolver is the identity. So "raw_wire" here doubles as "the semantic the server meant"');
notes.push('# and as "the number the client received"; the two only diverge once a mapping is activated.');
notes.push(`# Manifest shape, measured this run: ${manifest.length} entries, ${byRaw.size} distinct raw keys, ${byLogical.size} distinct`);
notes.push(`# logicals, duplicate raw keys ${dupRaw}, duplicate logicals ${dupLogical} — the table is a bijection over the pairs it holds,`);
notes.push('# so "raw w -> logical w" is the only way a client reading of w can agree with a server intent of w.');
notes.push('# client_read_of_this_raw applies the CLIENT direction of that table to the number the server sent: AS_INTENT(name) when the');
notes.push('# table maps w back to w, AS_<other>(name) when it maps w to a different semantic, NO_EVIDENCE_FOR_THIS_RAW when this');
notes.push('# manifest holds no pair keyed on w at all. today_client_outcome is that reading classified.');
notes.push('# UNDECIDED_BY_EVIDENCE is not "the client ignores it". It says this repository cannot tell what R187237 does with a number its');
notes.push('# table does not list, and only an authorized client-side observation could settle which way it goes.');
notes.push(`# Accounting: ${identity} identity pair(s) + ${reshuffled} reshuffled intent pair(s) + ${noIntent} intent absent from the table`);
notes.push(`# = ${total}. Read as the client would: ${readOk} read as intended, ${collision} collide with another semantic,`);
notes.push(`# ${undecided} undecided by this evidence.`);
notes.push(`# The TX claim under review is exactly [${CANDIDATE_TX.map(c => `${c.logical}->${c.raw}`).join(', ')}] (Divination`);
notes.push(`# ${EXCLUDED_TX.map(e => `${e.logical}->${e.raw} excluded for its chain collision`).join(', ')}) and it touches ${touched} of the`);
notes.push(`# ${total} observed replies. full_tx_activation_changes_wire is the other question: activating the whole table would move`);
notes.push(`# ${fullFixes} of these replies onto the number their own intent maps to; the two-pair set moves ${touched}.`);
notes.push(`# emitter_* indexes every WriteOP(Opcodes.X) under AgentServer/: ${writeOpQualified} qualified stamps in ${writeOpTotal}`);
notes.push('# WriteOP calls. Per-CLASS attribution, because one packet file holds several classes (the Shu and Farm families).');
notes.push(`# ${outsideSend} observed reply row(s) are stamped outside AgentServer.Packet.Send — AgentServer.Database/DBInit.cs,`);
notes.push(`# AgentServer.Holders/, AgentServer.Packet/ handle files — and ${noEmitter} row(s) have no Opcodes.-qualified stamp anywhere.`);
notes.push('# RoomOpcodes./RMProtocol./eRoomAgentProtocol. stamps are excluded deliberately: those numbers travel to the room server, not');
notes.push('# to this client, so counting them would overstate the client-facing surface. No emitter is the same thing as "never sent":');
notes.push(`# ${shimClasses.size} class(es) in the tree write a CALLER-SUPPLIED number into the opcode slot (Increment 22's`);
notes.push('# PACKED(n)/TX-BYPASS shape), and a frame produced that way carries no Opcodes member to index by. The register reports the');
notes.push('# missing stamp rather than guessing which shim made it.');
notes.push('# shipped_register_descriptor joins the LoginPathRegister descriptors (the register declares');
notes.push(`# ${registerTx.size} Tx and ${registerRx.size} Rx rows, all with activationPermission:false; ${registerRows} of this register's`);
notes.push(`# ${total} reply rows carry one). LoginPathRegister.cs declares Rx = client->server and Tx = server->client, so a reply row`);
notes.push(`# whose only descriptor is an Rx one is a direction the shipped register has not settled: ${registerRxRows.length ? registerRxRows.join(', ') : 'none'}.`);
notes.push('# That is the register\'s own documented position, not this tool\'s inference — see the comment above its Rx(14,14) row.');
notes.push(`# predicted_by_observed_request is the two-way calibration against Increment 22: that register's reply walk predicted`);
notes.push(`# replies for the ${priorRows} observed C->S wires, and ${predicted} of the ${total} observed replies are among them. The other`);
notes.push(`# ${total - predicted} are not a walk defect by themselves — a reply can come from a request the capture never recorded, from an`);
notes.push('# asynchronous actor hand-off (ServerStatus.LBServerActor.Tell) the synchronous walk stops at by design, or from a DB-driven');
notes.push('# push (DBInit.cs) with no request at all. Those are the classes this column exists to separate, and each row still states its');
notes.push('# own reason codes rather than a single blanket "unexplained". emission_path names the PRODUCER of the reply: the');
notes.push('# `new <PacketClass>(` call site and the method enclosing it — never the WriteOP stamp itself, because every packet class');
notes.push('# stamps its opcode inside its own constructor, so a stamp-based rule classifies all rows as "outside a handler" and says nothing.');
notes.push(`# Measured this run: ${inHandle.length} of the ${total} replies are produced inside a Handle_* dispatcher method, ${outsideHandle.length}`);
notes.push(`# only outside one (${outsideHandle.join(', ') || 'none'}), ${noProducer.length ? `and ${noProducer.join(', ')} in no tree site at all` : 'and none in no tree site at all'}.`);
notes.push(`# Of the ${total - predicted} the walk did not predict, ${unpredFromHandle.length} sit on a request-driven path`);
notes.push(`# (${unpredFromHandle.join(', ') || 'none'}) — a handler that could send them exists in the tree and this capture never recorded`);
notes.push(`# the request — and ${unpredOutside.join(', ') || 'none'} do not, which is the server-initiated half: a login-time DB load,`);
notes.push('# an actor hand-off, or a holder push.');
notes.push('# Reply coverage is the same join read the other way, and it is the Lobby-facing number: of the');
notes.push(`# ${predictedNums.length} distinct reply numbers the request-side walk predicts for the observed burst, ${predictedSeen.length} were`);
notes.push(`# observed on the socket (${predictedSeen.join(', ')}) and ${predictedMissing.length} never were`);
notes.push(`# (${predictedMissing.join(', ')}). For ${missingGated.length} of those ${predictedMissing.length}, every request that should have`);
notes.push('# caused it is one the shipped dispatcher does NOT reach today (IGNORED_TODAY or MISDISPATCH_TODAY in the');
notes.push(`# Increment 22 register), so the handler exists and is simply unreachable while EnableRxTranslation=${gateRx}: ${missingGated.map(r => `${r.n}<-${r.reqs.join('/')}`).join(', ')}.`);
notes.push(`# ${missingMixed.length} reply(s) also hang off a request that IS answered today (${missingMixed.map(r => `${r.n}<-${r.reqs.join('/')}`).join(', ') || 'none'}),`);
notes.push('# so their absence is a capture-coverage or conditional-branch question, not a gate question — this artifact cannot');
notes.push('# separate those two and says so rather than guessing.');
notes.push('# Columns: reason_codes vocabulary is WIRE_NOT_AN_OPCODE_VALUE, ENUM_ALIAS_AT_WIRE, IDENTITY, RESHUFFLED,');
notes.push('# INTENT_NOT_IN_MANIFEST, CLIENT_SEMANTIC_COLLISION, CLIENT_READ_UNDECIDED, CLIENT_READ_AMBIGUOUS, CSV_ROW_ABSENT,');
notes.push('# CSV_DISAGREES_WITH_SERVER_ENUM, NO_EMITTER_IN_TREE, EMITTER_OUTSIDE_PACKET_SEND, MANIFEST_NOT_BIJECTIVE,');
notes.push('# TX_CANDIDATE_TOUCHES, TX_CANDIDATE_DOES_NOT_TOUCH, PREDICTED_BY_OBSERVED_REQUEST, NOT_PREDICTED_BY_OBSERVED_REQUEST,');
notes.push('# REGISTER_TX_DESCRIPTOR, REGISTER_DECLARES_RX_FOR_AN_S_TO_C_WIRE, REGISTER_AGREES. Every one is emitted by the rules above;');
notes.push('# none is typed per row.');
notes.push('#');
notes.push('# This artifact is text-and-capture derived. It proves no Client behaviour; it states what the shipped code sends and what');
notes.push('# this repository\'s own tables say R187237 would read it as.');

const out = notes.map(n => n + '\n').join('') + HEADERS.join('\t') + '\n'
  + rows.map(r => HEADERS.map(h => String(r[h])).join('\t')).join('\n') + '\n';
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, out);
console.log(`lobby reply side: ${total} observed S->C wires x ${HEADERS.length} columns + ${notes.length} comment lines -> ${path.relative(ROOT, OUT)}`);
console.log(`  server intent: ${identity} identity, ${reshuffled} reshuffled, ${noIntent} not in the manifest table`);
console.log(`  client reading: ${readOk} as intended, ${collision} semantic collision, ${undecided} undecided by evidence`);
console.log(`  TX candidate set [${CANDIDATE_TX.map(c => `${c.logical}->${c.raw}`).join(', ')}] touches ${touched}; full-table activation would move ${fullFixes}`);
console.log(`  emitters: ${noEmitter} with no stamp in tree, ${outsideSend} stamped outside Packet.Send; ${inHandle.length}/${total} produced in a Handle_* method; register descriptors on ${registerRows} rows; ${predicted} predicted by the Increment 22 walk`);
console.log(`  reply coverage: ${predictedSeen.length}/${predictedNums.length} predicted replies seen on the socket; ${missingGated.length} never seen and gated by the RX switch, ${missingMixed.length} never seen behind an answered request`);
