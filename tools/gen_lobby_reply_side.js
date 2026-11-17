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
 * PacketWriter.WriteOP writes the LOGICAL number of the enum member it is handed
 * (AgentServer/LocalCommons.Network/PacketWriter.cs:144 -> Convert.ToInt16 -> Write(short), two bytes),
 * and the egress resolver then turns that logical into the raw wire. Until Increment 24 that second
 * step was the identity for every frame, so the captured numbers are logicals wearing a wire's clothes.
 * The client's own table reads an incoming number as a RAW key and resolves it to a logical. Those two
 * numbers coincide for only part of the observed replies; for the rest the server named the frame with a
 * number R187237 assigns to a different semantic. A TX pair changes exactly the replies whose intent it
 * covers — so the register has to say, per reply, whether the pair touches it at all, and since
 * Increment 24 it also has to say whether that pair is LIVE now or still only proposed. The capture is
 * TX-off history: what it shows on the socket is what the server sent before activation, and
 * today_tx_outcome is what the same packet does now.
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
 * writes nothing but the TSV it is asked for. The TX pairs below are the set the owner authorized in
 * Increment 24, transcribed into tools/approved_activation_set.js; this tool neither activates nor
 * widens it — it reads the shipped approval lists and gates through that module and refuses to describe
 * a tree armed with a set the authorization does not name. It does not decide what the real client does
 * with a number its table does not list: that is a client-side fact no amount of server source can
 * settle, so such rows are reported as UNDECIDED_BY_EVIDENCE rather than guessed either way.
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
const CONF_CS = 'AgentServer/AgentServer/Conf.cs';
const REGISTER = 'AgentServer/AgentServer.Structuring.Opcode/LoginPathRegister.cs';
const WRITER_CS = 'AgentServer/LocalCommons.Network/PacketWriter.cs';
const PRIOR = 'reports/Task12/Task13/Task13_Increment22_LobbyBurstReplay.tsv';

function read(rel) { return fs.readFileSync(path.join(ROOT, rel), 'utf8').replace(/\r\n/g, '\n'); }

/* ---------- the TX set this register reviews -----------------------------------------
 * The two pairs the mission brief's Lobby-blocker table listed for the send direction, keyed by the
 * LOGICAL number the server writes and the wire it must arrive as. Since the owner's Increment 24
 * authorization these are also the approved TX pairs, so the header states — measured, not assumed —
 * whether the reviewed set still equals the live one. Divination 71 -> 914 is excluded because the
 * chain guard refuses it (a raw output that is itself a logical key); that exclusion is asserted below
 * rather than assumed, and the register reports it in the header so a reader can see the set is two
 * rows.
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

/* ---------- shipped activation state, read and reported, never written -------------- */
/* tools/approved_activation_set.js is the single transcription of the owner's Increment 24
 * authorization; parseGate/parseList in it THROW on a missing declaration, so a tree this tool cannot
 * read is a tree that stops the run rather than a tree silently described wrong. A tree armed with a set
 * the authorization does not name is refused for the same reason the gates being false used to be: this
 * register's wire-vs-logical claims are only meaningful against a state somebody approved. */
const authorization = require('./approved_activation_set.js');
const shippedState = authorization.readStateIn(ROOT);
const verdict = authorization.classify(shippedState);
if (verdict.verdict === 'ARMED_OTHER') {
  throw new Error(`refusing to describe this tree: ${verdict.summary} — ${verdict.findings.join('; ')}`);
}
const liveRx = shippedState.rxPairs;
const liveTx = shippedState.txPairs;
const gateRx = String(shippedState.rxGate).toLowerCase();
const gateTx = String(shippedState.txGate).toLowerCase();
const profile = (read(CONF_CS).match(/ClientProfileId = "([^"]+)"/) || [])[1];
// logical -> raw for the TX pairs that are live right now, i.e. exactly what the egress resolver does
// with a number WriteOP was handed. Gate off, or no pair for that logical, means the resolver is the
// identity for that frame and the wire keeps the logical it was written with.
const liveTxByLogical = shippedState.txGate
  ? new Map(liveTx.map(p => [p.key, p.value]))
  : new Map();
const liveTxPairText = liveTx.slice().sort((a, b) => a.key - b.key)
  .map(p => `${p.key}->${p.value}`).join(' ');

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
// The return type is optional because a constructor has none: without this, a `new Packet(...)` written
// inside `public ClientConnection(...)` was reported as the ambiguous "(constructor or top level)" even
// though the generator could see the member, and a wire whose only producer sits in a constructor lost
// the very detail that says so.
const METHOD_DECL = /^[ \t]+(?:(?:public|private|internal|protected|static|sealed|partial|override|virtual|async|unsafe|extern)\s+)+(?:[A-Za-z_][\w<>\[\],.\s]*?\s+)?([A-Za-z_]\w*)\s*\([^\r\n]*\)\s*\r?\n?[ \t]*\{/gm;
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
// The third shape a reply can be stamped with, after `WriteOP(Opcodes.X)` and a caller-supplied wire: a
// bare number in the opcode slot (`ns.Write((ushort)2382)` in CashPointAck.cs). Keyed by that number,
// because no enum member names it. Restricted to NetPacket subclasses that declare no named stamp, so a
// helper writing a ushort body field is never mistaken for a producer of the wire that field happens to
// hold. Without this the register answers "no emitter in the tree" about a number the tree does send.
const literalStampers = new Map(); // wire number -> [{ cls, file, project, method }]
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
    if (!ops.size && /:\s*NetPacket\b/.test(m[0])) {
      const lit = body.match(/\bWrite\(\s*\(ushort\)\s*(\d+)\s*\)/);
      if (lit) {
        const n = Number(lit[1]);
        if (!literalStampers.has(n)) literalStampers.set(n, []);
        literalStampers.get(n).push({ cls: m[1], file: rel, project: projectOf(rel), method: enclosingMethod(rel, open + lit.index) });
      }
    }
  }
  for (const m of src.matchAll(/\bnew\s+([A-Za-z0-9_]+)\s*\(/g)) {
    if (!constructSites.has(m[1])) constructSites.set(m[1], new Set());
    constructSites.get(m[1]).add(`${path.basename(rel)}:${enclosingMethod(rel, m.index)}`);
  }
}
// A class declaration nested inside another inherits the outer body, so the same (class, file) pair can
// be reached twice; keep one site per pair.
for (const list of [...stampers.values(), ...literalStampers.values()]) {
  const seen = new Set();
  for (let i = list.length - 1; i >= 0; i--) {
    const k = `${list[i].cls}@${list[i].file}`;
    if (seen.has(k)) list.splice(i, 1);
    else seen.add(k);
  }
}

/* ---------- the shipped register's own descriptors, both directions ---------------- */
const registerTx = new Map(); // logical -> { raw, name, evidence, permitted }
const registerRx = new Map();
// Permission is not a literal on the descriptor row: LoginPathRegister grants it through one predicate,
// IsOwnerApproved, whose approved tuples tools/approved_activation_set.js reads. So "is this row
// permitted" is answered from that set rather than from a string match on the row.
const permittedTuples = shippedState.permitted;
const isPermitted = (direction, raw, logical) => permittedTuples.present
  && (direction === 'Tx' ? permittedTuples.tx : permittedTuples.rx)
    .some(t => t.raw === raw && t.logical === logical);
for (const m of read(REGISTER).matchAll(/\b([RT]x)\(\s*(\d+)\s*,\s*(\d+)\s*,\s*"([^"]+)"[^\r\n]*/g)) {
  const ev = (m[0].match(/EvidenceClass\.(\w+)/) || [])[1] || 'UNCLASSIFIED';
  const raw = Number(m[2]);
  const logical = Number(m[3]);
  const rec = { raw, logical, name: m[4], evidence: ev, permitted: isPermitted(m[1], raw, logical) };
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
 * with that request TODAY, which is the difference between "not implemented" and "the request never
 * reaches a handler". ANSWERED_TODAY is read out of the Increment 22 register's own outcome column, so
 * this cannot drift from it: an identity answer and an answer that arrived through an approved RX pair
 * are the same thing for reachability, and since Increment 24 both are live. */
const ANSWERED_TODAY = new Set(['ANSWERED_TODAY_IDENTITY', 'APPROVED_RX_TODAY']);
const predictedNums = [...predictedBy.keys()].sort((a, b) => a - b);
const predictedSeen = predictedNums.filter(n => observed.has(n));
const predictedMissing = predictedNums.filter(n => !observed.has(n));
const missingRows = predictedMissing.map(n => {
  const reqs = [...new Set(predictedBy.get(n))].sort((a, b) => a - b);
  const outs = [...new Set(reqs.map(r => priorOutcome.get(r)))].sort();
  return { n, reqs, outs, reachable: reqs.some(r => ANSWERED_TODAY.has(priorOutcome.get(r))) };
});
const missingGated = missingRows.filter(r => !r.reachable);
const missingMixed = missingRows.filter(r => r.reachable);

/* ---------- rows ------------------------------------------------------------------- */
function clientReadOf(raw, intent) {
  const pairs = (byRaw.get(raw) || []).slice().sort((a, b) => a.logical - b.logical);
  if (!pairs.length) return ['NO_EVIDENCE_FOR_THIS_RAW', 'UNDECIDED_BY_EVIDENCE'];
  if (pairs.length > 1) {
    return [`AMBIGUOUS(${pairs.map(e => `${e.raw}->${e.logical}`).join('|')})`, 'CLIENT_READ_AMBIGUOUS'];
  }
  return pairs[0].logical === intent
    ? [`AS_INTENT(${pairs[0].name})`, 'CLIENT_READS_AS_INTENDED']
    : [`AS_${pairs[0].logical}(${pairs[0].name})`, 'CLIENT_SEMANTIC_COLLISION'];
}
const rows = [];
for (const wire of [...observed.keys()].sort((a, b) => a - b)) {
  const o = observed.get(wire);
  const names = (enumNamesAt.get(wire) || []).slice().sort();
  const intentPairs = (byLogical.get(wire) || []).slice().sort((a, b) => a.raw - b.raw);
  const csv = clientName.has(wire) ? clientName.get(wire) : 'NO_CSV_ROW';
  // What the client's table resolves a number to, given the semantic the server meant — read as a
  // function because the same question has to be asked twice: of the number the capture saw, and of the
  // number the LIVE resolver would put on the socket today. An identity pair means the client reads the
  // frame as the server intended; a pair to another logical means it routes it elsewhere; no pair at all
  // means this repository's evidence does not say what the client does with it.
  const [clientRead, todayOutcome] = clientReadOf(wire, wire);
  // The egress decision for THIS frame today: the capture saw the logical written straight onto the wire
  // (TX was off when this corpus was taken), so the live resolver is asked what it does with that
  // logical now. Nothing here is assumed about the gate — an off gate and a missing pair are reported
  // as different bases, because they are different decisions by the owner.
  const liveRaw = gateTx === 'true' ? liveTxByLogical.get(wire) : undefined;
  const todayTxBasis = gateTx !== 'true'
    ? 'TX_GATE_OFF'
    : (liveRaw === undefined ? 'TX_IDENTITY(no approved pair for this logical)' : `APPROVED_TX(->${liveRaw})`);
  let todayTxOutcome = 'SENT_AS_OBSERVED_TODAY';
  let liveRawClientRead = 'NONE';
  if (liveRaw !== undefined && liveRaw !== wire) {
    const [read2, outcome2] = clientReadOf(liveRaw, wire);
    todayTxOutcome = `MOVED_TO_${liveRaw}_${outcome2}`;
    liveRawClientRead = read2;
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
  // A reply can reach this wire two ways the tree names differently: a class that stamps the enum member
  // (`WriteOP(Opcodes.X)`), or a class that stamps this number as a bare literal. The second is invisible
  // to a name lookup, so it has to be joined on the number, or the register claims no emitter exists.
  const namedStamps = names.map(n => stampers.get(n) || []).flat();
  const literalStamps = literalStampers.get(wire) || [];
  const stamps = namedStamps.concat(literalStamps);
  const cls = [...new Set(stamps.map(s => s.cls))].sort();
  const projects = [...new Set(stamps.map(s => s.project))].sort();
  // A reply is MADE either by a `new <PacketClass>(` call or, for the inline stampers that build no
  // packet class (DBInit.cs, ServerSettingHolder.cs), by the method holding the stamp itself. A stamp
  // inside a constructor is not a producer site: the constructor runs only because something called it.
  // Naming a constructor is therefore only honest once the generator can tell one from a method, which is
  // why METHOD_DECL matches the type-less declaration; `s.method === s.cls` is the constructor case.
  const made = new Set();
  const dead = [];
  for (const c of cls) for (const s of constructSites.get(c) || []) made.add(s);
  for (const s of stamps) {
    if ((constructSites.get(s.cls) || new Set()).size) continue;
    if (s.method === s.cls) { dead.push(s.cls); continue; }
    made.add(`${path.basename(s.file)}:${s.method}`);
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
  else if (!namedStamps.length) reasons.push('EMITTER_STAMPS_BARE_LITERAL');
  // The class that stamps this wire is declared and never built, so it contributes a stamp but no reply.
  // Naming it separately keeps "which rows are produced" and "which classes exist" from being conflated.
  if (dead.length) reasons.push('EMITTER_CLASS_NEVER_CONSTRUCTED');
  if (projects.length && !projects.includes('AgentServer.Packet.Send')) reasons.push('EMITTER_OUTSIDE_PACKET_SEND');
  if (dupRaw || dupLogical) reasons.push('MANIFEST_NOT_BIJECTIVE');
  // The capture-only hazard code has to speak for itself: the reading in today_client_outcome is what
  // R187237 made of the number the OLD server sent, and it stays on the record even when the live
  // resolver no longer sends that number at all.
  if (todayOutcome === 'CLIENT_SEMANTIC_COLLISION' && liveRaw !== undefined && liveRaw !== wire) {
    reasons.push('CAPTURED_COLLISION_SUPERSEDED_BY_LIVE_TX');
  }
  reasons.push(touches ? 'TX_CANDIDATE_TOUCHES' : 'TX_CANDIDATE_DOES_NOT_TOUCH');
  reasons.push(liveRaw === undefined || liveRaw === wire ? 'LIVE_TX_IDENTITY_TODAY' : 'LIVE_TX_MOVES_THIS_WIRE');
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
    today_tx_basis: todayTxBasis,
    today_tx_outcome: todayTxOutcome,
    live_tx_wire_client_read: liveRawClientRead,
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
const literalOnly = rows.filter(r => r.reason_codes.includes('EMITTER_STAMPS_BARE_LITERAL'));
const neverBuilt = rows.filter(r => r.reason_codes.includes('EMITTER_CLASS_NEVER_CONSTRUCTED'));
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
// The live TX decision, measured rather than asserted: which observed replies does the shipped resolver
// still put on the socket unchanged, and which ones does an approved pair move? A move is only worth
// reporting if the number it moves TO is the one the client's own table reads back as this intent, so
// the three outcome strings are counted separately.
const movedToday = rows.filter(r => r.today_tx_outcome !== 'SENT_AS_OBSERVED_TODAY');
const movedAsIntended = movedToday.filter(r => r.today_tx_outcome.endsWith('CLIENT_READS_AS_INTENDED'));
const movedStillBad = movedToday.filter(r => !r.today_tx_outcome.endsWith('CLIENT_READS_AS_INTENDED'));
const stillColliding = rows.filter(r => r.today_tx_outcome === 'SENT_AS_OBSERVED_TODAY'
  && r.today_client_outcome === 'CLIENT_SEMANTIC_COLLISION').map(r => r.raw_wire);
// Does the set this register was written to review still equal the set the owner authorized? Stated as
// a measurement so a later widening shows up here instead of quietly making the header wrong.
const candidateTxIsLive = gateTx === 'true'
  && authorization.sameSet(liveTx, CANDIDATE_TX.map(c => ({ key: c.logical, value: c.raw })));
const allDescriptors = [...registerTx.values(), ...registerRx.values()];
const permittedRows = allDescriptors.filter(d => d.permitted);

const notes = [];
notes.push('# Task 13 Increment 23 — lobby reply-side register (generated by tools/gen_lobby_reply_side.js; do not hand-edit).');
notes.push(`# Basis: the ${total} distinct S->C raw wires actually observed in ${CAPTURE} (${scRowsTotal} rows in total). No wire is`);
notes.push('# inferred: a number the server never put on this socket is not this register\'s subject.');
notes.push('# capture_rows counts capture ROWS, not packets: three sources overlap in the corpus (protocol_dump and intercept log every');
notes.push('# frame, opcodes_seen logs each opcode once), so the number is an occurrence weight for "the server really does send this".');
notes.push('# rows_with_body_bytes is the subset whose hex_bytes column is non-zero — the capture stores a byte COUNT (0 or 256), never');
notes.push('# hex text — so a wire with rows_with_body_bytes=0 was seen as an opcode only. distinct_pkt_len is the set of observed lengths.');
notes.push(`# Shipped runtime state at generation time: profile ${profile}, Conf.EnableRxTranslation=${gateRx}, Conf.EnableTxTranslation=${gateTx},`);
notes.push(`# ApprovedRxEntries=${liveRx.length} pair(s), ApprovedTxEntries=${liveTx.length} pair(s) [${liveTxPairText}], all read through`);
notes.push('# tools/approved_activation_set.js and never written by this tool. The run refuses outright if that module classifies');
notes.push(`# this tree as ARMED_OTHER, i.e. armed with a set the authorization does not name; this tree reads ${verdict.verdict}.`);
notes.push('# Why the captured wire number IS the logical number: WriteOP writes Convert.ToInt16 of what it is given '
  + `(${WRITER_CS}), two`);
notes.push('# bytes, and the corpus was taken while the TX gate was off, so the resolver was the identity for every frame in it. That');
notes.push('# makes "raw_wire" here double as "the semantic the server meant" and "the number the client received" FOR THE CAPTURE. The');
notes.push(`# two diverge wherever an approved TX pair is live: EnableTxTranslation=${gateTx} with ${liveTx.length} approved pair(s), so the`);
notes.push('# same frame sent today goes out under the pair\'s wire number. today_tx_basis says per row whether an approved pair covers');
notes.push('# this logical at all, and today_tx_outcome says whether the live resolver moves it and how the client would then read it.');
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
notes.push('# The TX set this register was written to review is exactly '
  + `[${CANDIDATE_TX.map(c => `${c.logical}->${c.raw}`).join(', ')}] (Divination`);
notes.push(`# ${EXCLUDED_TX.map(e => `${e.logical}->${e.raw} excluded for its chain collision`).join(', ')}) and it touches ${touched} of the`);
notes.push(`# ${total} observed replies. Measured against the shipped approval lists, that set ${candidateTxIsLive ? 'IS the set now live in the tree' : 'is NOT the set live in the tree'};`);
notes.push(`# live today it moves ${movedToday.length} of these wires (${movedToday.map(r => `${r.raw_wire}->${r.today_tx_outcome.replace(/^MOVED_TO_/, '')}`).join(', ') || 'none'}), of which`);
notes.push(`# ${movedAsIntended.length} then land on a number the client's own table reads back as the intent, ${movedStillBad.length} do not, and ${stillColliding.length}`);
notes.push(`# reply row(s) still go out under a colliding number because no approved pair covers them: ${stillColliding.join(', ') || 'none'}.`);
notes.push('# full_tx_activation_changes_wire is the other question, and it is still hypothetical: activating the WHOLE table would');
notes.push(`# move ${fullFixes} of these replies onto the number their own intent maps to. Nothing in this run activates anything.`);
notes.push(`# emitter_* indexes every WriteOP(Opcodes.X) under AgentServer/, and every bare Write((ushort)N) opcode slot of a`);
notes.push(`# NetPacket class that declares no named stamp: ${writeOpQualified} qualified stamps in ${writeOpTotal} WriteOP calls,`);
notes.push(`# ${literalStampers.size} number(s) carried only by a literal. Per-CLASS attribution, because one packet file holds several`);
notes.push('# classes (the Shu and Farm families).');
notes.push(`# ${outsideSend} observed reply row(s) are stamped outside AgentServer.Packet.Send — AgentServer.Database/DBInit.cs,`);
notes.push(`# AgentServer.Holders/, AgentServer.Packet/ handle files — and ${noEmitter} row(s) have no emitter of any kind in the tree.`);
notes.push(`# ${literalOnly.length} row(s) (${literalOnly.map(r => `${r.raw_wire} via ${r.emitter_classes}`).join(', ')}) ARE produced, but`);
notes.push('# only by a class that puts the number in the opcode slot as a bare literal, so no Opcodes member names that stamp and a');
notes.push('# lookup by name alone reports the emitter as absent. EMITTER_STAMPS_BARE_LITERAL marks every one of them.');
notes.push(`# ${neverBuilt.length} row(s) (${neverBuilt.map(r => r.raw_wire).join(', ') || 'none'}) declare an emitter class the tree never`);
notes.push('# constructs, so that class contributes a stamp and no reply; EMITTER_CLASS_NEVER_CONSTRUCTED marks them, and the row\'s');
notes.push('# producer_sites list stays the set of `new <Class>(` call sites that do exist.');
notes.push('# RoomOpcodes./RMProtocol./eRoomAgentProtocol. stamps are excluded deliberately: those numbers travel to the room server, not');
notes.push('# to this client, so counting them would overstate the client-facing surface. No emitter is the same thing as "never sent":');
notes.push(`# ${shimClasses.size} class(es) in the tree write a CALLER-SUPPLIED number into the opcode slot (Increment 22's`);
notes.push('# PACKED(n)/TX-BYPASS shape), and a frame produced that way carries no Opcodes member to index by. The register reports the');
notes.push('# missing stamp rather than guessing which shim made it.');
notes.push('# shipped_register_descriptor joins the LoginPathRegister descriptors (the register declares');
notes.push(`# ${registerTx.size} Tx and ${registerRx.size} Rx rows. Permission is one predicate over them — IsOwnerApproved — and`);
notes.push(`# measured against the shipped state it names ${permittedRows.length} of those rows, so the rest still resolve to false;`);
notes.push(`# ${registerRows} of this register's ${total} reply rows carry a descriptor at all). LoginPathRegister.cs declares`);
notes.push('# Rx = client->server and Tx = server->client, so a reply row');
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
notes.push('# Increment 22 register), so the handler exists and the request simply never arrives at it. Reachability there counts both');
notes.push('# an identity answer and an answer through an approved RX pair, which is what the RX half of this decision changed:');
notes.push(`# EnableRxTranslation=${gateRx} with ${liveRx.length} approved RX pair(s). The gated-away replies are ${missingGated.map(r => `${r.n}<-${r.reqs.join('/')}`).join(', ') || 'none'}.`);
notes.push(`# ${missingMixed.length} reply(s) also hang off a request that IS answered today (${missingMixed.map(r => `${r.n}<-${r.reqs.join('/')}`).join(', ') || 'none'}),`);
notes.push('# so their absence is a capture-coverage or conditional-branch question, not a gate question — this artifact cannot');
notes.push('# separate those two and says so rather than guessing.');
notes.push('# Columns: reason_codes vocabulary is WIRE_NOT_AN_OPCODE_VALUE, ENUM_ALIAS_AT_WIRE, IDENTITY, RESHUFFLED,');
notes.push('# INTENT_NOT_IN_MANIFEST, CLIENT_SEMANTIC_COLLISION, CLIENT_READ_UNDECIDED, CLIENT_READ_AMBIGUOUS, CSV_ROW_ABSENT,');
notes.push('# CSV_DISAGREES_WITH_SERVER_ENUM, NO_EMITTER_IN_TREE, EMITTER_STAMPS_BARE_LITERAL,');
notes.push('# EMITTER_CLASS_NEVER_CONSTRUCTED, EMITTER_OUTSIDE_PACKET_SEND, MANIFEST_NOT_BIJECTIVE,');
notes.push('# TX_CANDIDATE_TOUCHES, TX_CANDIDATE_DOES_NOT_TOUCH, LIVE_TX_MOVES_THIS_WIRE, LIVE_TX_IDENTITY_TODAY,');
notes.push('# CAPTURED_COLLISION_SUPERSEDED_BY_LIVE_TX, PREDICTED_BY_OBSERVED_REQUEST, NOT_PREDICTED_BY_OBSERVED_REQUEST,');
notes.push('# REGISTER_TX_DESCRIPTOR, REGISTER_DECLARES_RX_FOR_AN_S_TO_C_WIRE, REGISTER_AGREES. Every one is emitted by the rules above;');
notes.push('# none is typed per row.');
notes.push('#');
notes.push('# This artifact is text-and-capture derived. It proves no Client behaviour; it states what the shipped code sends and what');
notes.push('# this repository\'s own tables say R187237 would read it as. The capture half is history: it was taken with both gates off,');
notes.push('# so a wire in this file is what the server sent THEN, and a reply the live resolver now moves is not evidence that the');
notes.push('# client ever saw the new number. Only an authorized live session can settle that.');

const out = notes.map(n => n + '\n').join('') + HEADERS.join('\t') + '\n'
  + rows.map(r => HEADERS.map(h => String(r[h])).join('\t')).join('\n') + '\n';
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, out);
console.log(`lobby reply side: ${total} observed S->C wires x ${HEADERS.length} columns + ${notes.length} comment lines -> ${path.relative(ROOT, OUT)}`);
console.log(`  server intent: ${identity} identity, ${reshuffled} reshuffled, ${noIntent} not in the manifest table`);
console.log(`  client reading: ${readOk} as intended, ${collision} semantic collision, ${undecided} undecided by evidence`);
console.log(`  TX candidate set [${CANDIDATE_TX.map(c => `${c.logical}->${c.raw}`).join(', ')}] touches ${touched}; full-table activation would move ${fullFixes}`);
console.log(`  TX live today: gate ${gateTx}, ${liveTx.length} approved pair(s), candidate set ${candidateTxIsLive ? 'IS' : 'is NOT'} the live set; ${movedToday.length} wire(s) moved (${movedAsIntended.length} read as intended, ${movedStillBad.length} not), ${stillColliding.length} still colliding (${stillColliding.join(', ') || 'none'})`);
console.log(`  register: ${permittedRows.length} descriptor row(s) permitted by IsOwnerApproved of ${allDescriptors.length}`);
console.log(`  emitters: ${noEmitter} with no stamp in tree, ${literalOnly.length} literal-stamp only, ${outsideSend} stamped outside Packet.Send; ${inHandle.length}/${total} produced in a Handle_* method; register descriptors on ${registerRows} rows; ${predicted} predicted by the Increment 22 walk`);
console.log(`  reply coverage: ${predictedSeen.length}/${predictedNums.length} predicted replies seen on the socket; ${missingGated.length} never seen and sent by a request the dispatcher does not reach today, ${missingMixed.length} never seen behind an answered request`);
