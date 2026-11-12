'use strict';
/*
 * Task 13 Increment 13 - misdispatch hazard register generator (BLK-4); Increment 19 adds the depth-2
 * handler-frame columns.
 *
 * Read-only over the repository. For every reshuffled R187237 client wire it decides, from shipped
 * source alone, what the AgentServer dispatcher does with that number if it reaches the switch
 * unresolved, and - for the wires that collide with a cased enum value - which unrelated handler
 * therefore runs on a body laid out for a different packet. One TSV row per colliding wire, so an
 * activation decision can be made per number instead of globally. Since Increment 24 the shipped
 * resolver answers four of those numbers before the switch, so each row also says whether its own
 * hazard is still reachable in the build as shipped (shipped_rx_basis).
 *
 * Authorities (the only inputs that decide a category):
 *   enum       AgentServer/AgentServer.Structuring.Opcode/Opcodes.cs
 *                member name -> logical value (R186632 basis)
 *   manifest   AgentServer/AgentServer.Structuring.Opcode/R187237OpcodeTable.cs
 *                Entry(Name, RawWire, Logical) -> the R187237 client's own numbers
 *   dispatch   AgentServer/AgentServer.Network.Connection/ClientConnection.cs
 *                `switch ((Opcodes)num)` case labels = the handlers that can actually run,
 *                the pre-login admission guard = the numbers reachable before login,
 *                the case bodies = what a misdispatched frame really executes
 *   shims      AgentServer/AgentServer.Packet/PackedAckMap.cs, LobbyUnhandledHandle.cs
 *                what `default:` answers with, i.e. the fallback an activated row falls into
 *   register   AgentServer/AgentServer.Structuring.Opcode/LoginPathRegister.cs
 *                the evidence class / body status / collision / permission already on file per pair
 *   handlers   AgentServer/AgentServer.Packet/*Handle.cs
 *                the method body one call frame below the dispatcher: what a delegating case really runs
 *
 * It never runs the server or the client, never sends a packet, never reads a capture, never opens a
 * gate, never connects to a database, and never modifies a source file. It writes only the TSV it is
 * asked for. A database call it reports is a string read from a shipped source file, not an access.
 *
 * Usage: node tools/gen_misdispatch_hazard_register.js [outputTsv]
 */
const fs = require('fs');
const path = require('path');
// The owner's authorization, read from the one module that transcribes it. This generator must not
// keep its own copy of which pairs are approved: a second copy is a second thing that can drift.
const authorization = require('./approved_activation_set.js');
const { parsePermitted } = authorization;

const ROOT = path.resolve(__dirname, '..');
const OUT = process.argv[2]
  ? path.resolve(process.argv[2])
  : path.join(ROOT, 'reports', 'Task12', 'Task13', 'Task13_Increment13_MisdispatchHazardRegister.tsv');

const P_ENUM = 'AgentServer/AgentServer.Structuring.Opcode/Opcodes.cs';
const P_MANIFEST = 'AgentServer/AgentServer.Structuring.Opcode/R187237OpcodeTable.cs';
const P_DISPATCH = 'AgentServer/AgentServer.Network.Connection/ClientConnection.cs';
const P_ACKSHIM = 'AgentServer/AgentServer.Packet/PackedAckMap.cs';
const P_LOBBYSHIM = 'AgentServer/AgentServer.Packet/LobbyUnhandledHandle.cs';
const P_LOGINREG = 'AgentServer/AgentServer.Structuring.Opcode/LoginPathRegister.cs';
// Not scanned directly: the two inputs that decide shipped_rx_basis come from the same reader the
// activation validator uses, so this register cannot report a gate it read a different way.
const P_CONF = authorization.CONF_REL;

function readLines(rel) {
  return fs.readFileSync(path.join(ROOT, rel), 'utf8').replace(/\r\n/g, '\n').split('\n');
}
const indentOf = line => /^([ \t]*)/.exec(line)[1].length;

/* -- 1. the logical enum -------------------------------------------------- */

const enumByName = new Map();   // name -> { value, line }
const enumByValue = new Map();  // value -> [names...] (aliases share a value)
{
  const member = /^[ \t]*([A-Za-z_][A-Za-z0-9_]*)[ \t]*=[ \t]*(\d+)[ \t]*,?[ \t]*$/;
  readLines(P_ENUM).forEach((line, i) => {
    const m = member.exec(line);
    if (!m) return;
    const name = m[1], value = Number(m[2]);
    if (!enumByName.has(name)) enumByName.set(name, { value, line: i + 1 });
    if (!enumByValue.has(value)) enumByValue.set(value, []);
    if (!enumByValue.get(value).includes(name)) enumByValue.get(value).push(name);
  });
}
const valueOf = n => (enumByName.has(n) ? enumByName.get(n).value : undefined);
const declaredAt = n => (enumByName.has(n) ? `${P_ENUM}:${enumByName.get(n).line}` : '-');

/* -- 2. the R187237 manifest --------------------------------------------- */

const manifest = [];
{
  const entry = /new Entry\("([^"]+)",\s*(\d+),\s*(\d+)\)/;
  readLines(P_MANIFEST).forEach((line, i) => {
    const m = entry.exec(line);
    if (m) manifest.push({ name: m[1], raw: Number(m[2]), logical: Number(m[3]), line: i + 1 });
  });
}
const manifestRawByValue = new Map();
for (const e of manifest) {
  if (!manifestRawByValue.has(e.raw)) manifestRawByValue.set(e.raw, []);
  manifestRawByValue.get(e.raw).push(e.name);
}
const manifestByName = new Map(manifest.map(e => [e.name, e]));

/* -- 3. the dispatcher: switch regions, case labels, case bodies ---------- */

const dispatchLines = readLines(P_DISPATCH);
const dispatchSwitches = [];
{
  const open = /^[ \t]*switch[ \t]*\([ \t]*\(Opcodes\)[ \t]*num[ \t]*\)[ \t]*$/;
  for (let i = 0; i < dispatchLines.length; i++) {
    if (!open.test(dispatchLines[i])) continue;
    let depth = 0, opened = -1, closed = dispatchLines.length;
    for (let j = i; j < dispatchLines.length; j++) {
      for (const ch of dispatchLines[j]) {
        if (ch === '{') { if (depth === 0) opened = j; depth++; }
        else if (ch === '}') { depth--; if (depth === 0 && opened >= 0) { closed = j; break; } }
      }
      if (depth === 0 && opened >= 0) break;
    }
    dispatchSwitches.push({ headerLine: i + 1, firstBodyLine: opened + 2, lastBodyLine: closed, indent: indentOf(dispatchLines[i]) });
  }
}
const switchFor = line1 => dispatchSwitches.find(s => line1 >= s.firstBodyLine && line1 <= s.lastBodyLine);

const LABEL = /^[ \t]*case[ \t]+Opcodes\.([A-Za-z0-9_]+)[ \t]*:/;
const caseLabels = [];
for (let i = 0; i < dispatchLines.length; i++) {
  const m = LABEL.exec(dispatchLines[i]);
  if (!m) continue;
  const sw = switchFor(i + 1);
  if (!sw) continue;
  const labelIndent = indentOf(dispatchLines[i]);
  let end = i + 1;
  for (let j = i + 1; j < sw.lastBodyLine; j++) {
    const line = dispatchLines[j];
    const ind = indentOf(line);
    const siblingLabel = ind <= labelIndent + 1 && /^[ \t]*(case[ \t]|default\s*:)/.test(line);
    if (siblingLabel || (ind <= labelIndent && /^[ \t]*\}/.test(line))) { end = j; break; }
    if (ind === labelIndent + 1 && /^[ \t]*break[ \t]*;/.test(line)) { end = j + 1; break; }
    end = j + 1;
  }
  caseLabels.push({
    name: m[1], value: valueOf(m[1]), line: i + 1, switch: sw.headerLine,
    bodyEnd0: end, body: dispatchLines.slice(i + 1, end).join('\n'),
  });
}
/* A `case A: case B: body;` pair leaves A with an empty body: the frame still runs B's code.
   Resolve each label to the body it actually executes so the register never reports "(nothing)". */
for (let k = caseLabels.length - 1; k >= 0; k--) {
  const c = caseLabels[k];
  const isCode = c.body.replace(/\/\/[^\n]*/g, '').trim() !== '';
  const next = caseLabels[k + 1];
  if (isCode) { c.effective = c; }
  else if (next && next.switch === c.switch && next.line - 1 === c.bodyEnd0) { c.effective = next.effective; }
  else { c.effective = c; }
  c.fallsThrough = c.effective !== c;
}
const casedByValue = new Map();
for (const c of caseLabels) {
  if (c.value === undefined) continue;
  if (!casedByValue.has(c.value)) casedByValue.set(c.value, []);
  casedByValue.get(c.value).push(c);
}
const emptyBodyCases = caseLabels.filter(c => c.body.replace(/\/\/[^\n]*/g, '').trim() === '');

/* -- 4. the pre-login admission guard ------------------------------------- */

const guardLine = dispatchLines.findIndex(l => /!CurrentAccount\.isLogin[ \t]*&&/.test(l));
if (guardLine < 0) throw new Error('pre-login guard not found in ' + P_DISPATCH);
const preLoginNames = [...dispatchLines[guardLine].matchAll(/\(ushort\)Opcodes\.([A-Za-z0-9_]+)/g)].map(x => x[1]);
const preLoginWhitelist = new Set(preLoginNames.map(valueOf).filter(v => v !== undefined));

/* -- 5. the `default:` shims ---------------------------------------------- */

function collect(pattern, text) {
  const out = new Set();
  for (const m of text.matchAll(pattern)) {
    if (m[1]) { const v = valueOf(m[1]); if (v !== undefined) out.add(v); }
    else out.add(Number(m[2]));
  }
  return out;
}
function balancedBlock(lines, startIdx) {
  let depth = 0, opened = -1, closed = lines.length;
  for (let j = startIdx; j < lines.length; j++) {
    for (const ch of lines[j]) {
      if (ch === '{') { if (depth === 0) opened = j; depth++; }
      else if (ch === '}') { depth--; if (depth === 0 && opened >= 0) { closed = j; break; } }
    }
    if (depth === 0 && opened >= 0) break;
  }
  if (opened < 0) throw new Error('no block after line ' + (startIdx + 1));
  return lines.slice(opened + 1, closed).join('\n');
}
function blockFrom(lines, startRe) {
  const s = lines.findIndex(l => startRe.test(l));
  if (s < 0) throw new Error('block not found: ' + startRe);
  return balancedBlock(lines, s);
}
const ackShimLines = readLines(P_ACKSHIM);
const ackTableKeys = collect(
  /^[ \t]*\{[ \t]*(?:\(ushort\)Opcodes\.([A-Za-z0-9_]+)|(\d+))[ \t]*,/gm,
  blockFrom(ackShimLines, /Dictionary<ushort, ushort>\s+ReqOpcodeToAckOpcode/));
const ackSpecialCases = collect(
  /if[ \t]*\([ \t]*opcode[ \t]*==[ \t]*(?:\(ushort\)Opcodes\.([A-Za-z0-9_]+)|(\d+))/g,
  blockFrom(ackShimLines, /bool TrySendEmptyAck/));
const ackShimKeys = new Set([...ackTableKeys, ...ackSpecialCases]);
const lobbyShimCases = collect(
  /case[ \t]+(?:\(ushort\)Opcodes\.([A-Za-z0-9_]+)|(\d+))[ \t]*:/g,
  blockFrom(readLines(P_LOBBYSHIM), /switch[ \t]*\([ \t]*serverOp[ \t]*\)/));

/* -- 6. the login-path register (evidence already on file) ----------------- */

const rxDescriptors = new Map();
let rxPermission = null, txPermission = null;
let permittedRx = new Set(), permittedTx = new Set();
{
  const regLines = readLines(P_LOGINREG);
  const text = regLines.join('\n');
  const re = /^[ \t]*Rx\(\s*(\d+)\s*,\s*(\d+)\s*,\s*"([^"]+)"[^\n]*?EvidenceClass\.(\w+)[^\n]*?BodyStatus\.(\w+)[^\n]*?CollisionStatus\.(\w+)/gm;
  let m;
  while ((m = re.exec(text)) !== null) {
    rxDescriptors.set(m[1] + ':' + m[2], { name: m[3], evidence: m[4], body: m[5], collision: m[6] });
  }
  // Until Increment 24 the helpers hardcoded one literal permission for every row, so a single string
  // answered for all of them. They now ask IsOwnerApproved(direction, raw, logical), which is the
  // owner's authorization written as data, so the permission is per row and this register reads it from
  // the same parser the rest of the campaign uses (tools/approved_activation_set.js) rather than from a
  // second copy of the numbers.
  const permitted = parsePermitted(text);
  if (!permitted.present) throw new Error(`${P_LOGINREG} grants descriptor permission some other way than IsOwnerApproved; this register would be reporting a permission it cannot read`);
  permittedRx = new Set(permitted.rx.map(t => t.raw + ':' + t.logical));
  permittedTx = new Set(permitted.tx.map(t => t.raw + ':' + t.logical));
  rxPermission = permitted.rx.length;
  txPermission = permitted.tx.length;
}

/* -- 6b. what the shipped RX resolver actually holds ---------------------- */

// The categories below are a property of the number the client sends: they answer "if this raw value
// reaches `switch ((Opcodes)num)`, whose case body runs?". Since Increment 24 the shipped build can
// keep four of those numbers from ever arriving unresolved, so the register has to say which rows the
// armed resolver now removes from the dispatcher's view. Both facts come from shipped source, not from
// the authorization module's proposal: a decision recorded in a report is not what the server does.
let shippedRxGate = null;
const shippedRxByRaw = new Map();
{
  const state = authorization.readStateIn(ROOT);
  shippedRxGate = state.rxGate;
  for (const p of state.rxPairs) shippedRxByRaw.set(p.key, p.value);
}
function liveRxBasis(raw, logical) {
  if (!shippedRxGate) return 'RAW_TO_SWITCH';
  if (!shippedRxByRaw.has(raw)) return 'RAW_TO_SWITCH';
  const resolved = shippedRxByRaw.get(raw);
  if (resolved !== logical) {
    throw new Error(`ApprovedRxEntries resolves raw ${raw} to ${resolved}, but the manifest says that wire is logical ${logical}; the hazard register cannot label a row whose shipped resolution it does not understand`);
  }
  return 'RESOLVED_BEFORE_SWITCH';
}

/* -- 7. what a case body actually does ------------------------------------- */

const ASSIGN = /\bCurrentAccount\.[A-Za-z0-9_.()\[\] ]+[ \t]*(?:[+\-*/&|^]|<<|>>)?=[ \t]*[^=]/;
function analyse(c, catching) {
  const target = c || catching;
  const code = target.body.replace(/\/\/[^\n]*/g, '');
  // A body that is only a delegation call answers nothing and writes nothing *here*: the reply and the
  // account effect live inside the handler class, one call frame away. See section 7b.
  const call = /\b([A-Z][A-Za-z0-9_]*(?:Handle|Holder|Manager|Checker|Controller))\.([A-Za-z0-9_]+)\(/.exec(code);
  const sendNew = /SendAsync\(\s*(?:new\s+)?([A-Za-z0-9_]+)/.exec(code);
  const handler = call ? `${call[1]}.${call[2]}`
    : sendNew ? `SendAsync:${sendNew[1]}`
    : /return[ \t]*;/.test(code) ? '(inline return)'
    : /^[ \t]*break[ \t]*;[ \t]*$/.test(target.body) ? '(no action: break)'
    : target.body.replace(/\/\/[^\n]*/g, '').trim() === '' ? '(falls through)' : '(inline)';
  const parses = /\bpacketReader\.[ \t]*Read[A-Za-z]/.test(code)
    || /[,(][ \t]*packetReader[ \t]*[,)]/.test(code) ? 'PARSES' : null;
  const lengthOnly = !parses && /\bpacketReader\.[A-Za-z]/.test(code) ? 'LENGTH_ONLY' : null;
  return {
    handler,
    body: parses || lengthOnly || 'NO',
    replies: /\bSendAsync\(/.test(code) ? 'YES' : 'NO',
    account: ASSIGN.test(code) ? 'WRITES' : (/\bCurrentAccount\./.test(code) ? 'READS' : 'NONE'),
    nested: /\bswitch[ \t]*\(/.test(code) ? 'YES' : 'NO',
    site: `${P_DISPATCH}:${(catching || c).line}`,
    callArgs: call ? argsOfCall(code, call.index + call[0].length - 1) : '',
  };
}

/* -- 7b. one call frame deeper: the handler method a delegating case hands the frame to --
 *
 * Increment 13 could only say what the *case body* does, and 68 of its 82 rows do their work inside a
 * handler class. This section reads that second frame from the shipped source, so a row ends with either a
 * stated effect (what it parses, replies, writes, whether it reaches a database call) or a stated reason it
 * cannot have one. It is a text read of the same files the server ships: it runs nothing and opens no
 * database connection. */

const P_HANDLERS = 'AgentServer/AgentServer.Packet';
const DELEG_TARGET = /^([A-Z][A-Za-z0-9_]*)\.([A-Za-z0-9_]+)$/;
const DB_TOKEN = /\b(MySqlCommand|MySqlConnection|MySqlCommandHelper|ExecuteNonQuery|ExecuteReader)\b/;
// A method head is the identifier the modifier line names, not the last call written on it: a one-line
// method body would otherwise be keyed under a packet class constructed inside it, which hides a duplicate
// definition instead of failing closed. `[^\n;{]*?` is what makes the scan say that.
const METHOD_DEF = /^[ \t]*(?:public|private|internal|protected)\b[ \t][^\n;{]*?[ \t]([A-Za-z_][A-Za-z0-9_]*)[ \t]*\(/;
const handlerClasses = new Set(fs.readdirSync(path.join(ROOT, P_HANDLERS)).sort()
  .filter(f => f.endsWith('Handle.cs')).map(f => f.slice(0, -3)));

function argsOfCall(code, openParen) {
  let depth = 0;
  for (let j = openParen; j < code.length; j++) {
    if (code[j] === '(') depth++;
    else if (code[j] === ')') { depth--; if (depth === 0) return code.slice(openParen + 1, j); }
  }
  return code.slice(openParen + 1);
}

const handlerFileCache = new Map();
function handlerFile(cls) {
  if (handlerFileCache.has(cls)) return handlerFileCache.get(cls);
  const rel = `${P_HANDLERS}/${cls}.cs`;
  if (!fs.existsSync(path.join(ROOT, rel))) throw new Error(`delegation target class ${cls} has no source file at ${rel}`);
  const lines = readLines(rel);
  const defs = new Map();
  lines.forEach((line, i) => {
    const m = METHOD_DEF.exec(line);
    if (!m) return;
    let depth = 0, began = false, j = i;
    for (; j < lines.length; j++) {
      for (const ch of lines[j]) {
        if (ch === '{') { depth++; began = true; }
        else if (ch === '}') depth--;
      }
      if (began && depth <= 0) break;
    }
    if (!defs.has(m[1])) defs.set(m[1], []);
    defs.get(m[1]).push({ line: i + 1, name: m[1], sig: line, body: lines.slice(i, j + 1).join('\n').replace(/\/\/[^\n]*/g, '') });
  });
  const rec = { rel, defs };
  handlerFileCache.set(cls, rec);
  return rec;
}
// Ambiguity here is a blocker, not a guess: if a target has no body or two, the register cannot state one.
// The resolver serves depth 2 and depth 3 alike, so the refusal names the target rather than a depth; saying
// "depth-2 target" for a body reached one frame deeper would have been a wrong sentence inside a correct run.
function handlerMethod(cls, name) {
  const list = handlerFile(cls).defs.get(name) || [];
  if (list.length !== 1) {
    throw new Error(`handler target ${cls}.${name} resolves to ${list.length} definitions in ${P_HANDLERS}/${cls}.cs; the register states exactly one body per target`);
  }
  return list[0];
}
const bodyOfCall = fq => {
  const [cls, name] = fq.split('.');
  const list = handlerFile(cls).defs.get(name);
  return list && list.length === 1 ? list[0].body : '';
};

// The effect vocabulary of one method body, shared by every depth so a frame three calls away is judged
// by exactly the rule a frame one call away is judged by. The frame verdict reads the reader's DECLARED
// PARAMETER TYPE, never an identifier named reader: three of the 54 depth-3 bodies hold a local
// `MySqlDataReader reader`, and a name-keyed scan would report them as parsing the client frame when what
// they actually do is run a query.
function frameFacts(cls, d) {
  const body = d.body;
  const rn = /[ \t(]PacketReader[ \t]+([A-Za-z_][A-Za-z0-9_]*)/.exec(d.sig.slice(d.sig.indexOf('(')));
  const reads = !rn ? 'NO_READER_PARAM'
    : new RegExp(`\\b${rn[1]}[ \\t]*\\.[ \\t]*Read[A-Za-z]`).test(body) ? 'PARSES'
    : new RegExp(`\\b${rn[1]}\\.`).test(body) ? 'LENGTH_ONLY' : 'NO';
  const packets = [...new Set([...body.matchAll(/\bSend(?:Async)?\([ \t]*new[ \t]+([A-Za-z0-9_]+)/g)].map(x => x[1]))].sort();
  const aliases = [...new Set([...body.matchAll(/\b([A-Za-z_][A-Za-z0-9_]*)[ \t]*=[ \t]*[A-Za-z_][A-Za-z0-9_]*\.CurrentAccount\b/g)].map(x => x[1]))];
  const accNames = ['CurrentAccount', ...aliases];
  const account = accNames.some(a => new RegExp(`\\b${a}\\.[A-Za-z0-9_.()\\[\\] ]+[ \\t]*(?:[+\\-*/&|^]|<<|>>)?=[ \\t]*[^=]`).test(body)) ? 'WRITES'
    : accNames.some(a => new RegExp(`\\b${a}\\.`).test(body)) ? 'READS' : 'NONE';
  // Only calls whose body this instrument can actually read are claimed here: another *Handle class in the
  // same project, or a private helper of the same class. BCL and collection traffic is not an effect claim.
  const further = new Set();
  for (const x of body.matchAll(/\b([A-Z][A-Za-z0-9_]*)\.([A-Za-z0-9_]+)[ \t]*\(/g)) {
    if (handlerClasses.has(x[1]) && x[1] !== cls) further.add(`${x[1]}.${x[2]}`);
  }
  for (const x of body.matchAll(/\b([A-Za-z_][A-Za-z0-9_]{3,})[ \t]*\(/g)) {
    if (x[1] !== d.name && handlerFile(cls).defs.has(x[1])) further.add(`${cls}.${x[1]}`);
  }
  const deep = [...further].sort();
  return {
    reads,
    replies: /\bSend(?:Async)?\(/.test(body) ? 'YES' : 'NO',
    packets,
    account,
    db: DB_TOKEN.test(body) ? 'DIRECT'
      : deep.some(f => DB_TOKEN.test(bodyOfCall(f))) ? 'VIA_LOCAL_CALL' : 'NO',
    further: deep,
  };
}

function depth2(target, callArgs) {
  const m = DELEG_TARGET.exec(target);
  if (!m) return null;                       // the case acts inline: depth 1 already sees its whole effect
  const cls = m[1], name = m[2];
  const d = handlerMethod(cls, name);
  const f = frameFacts(cls, d);
  return {
    site: `${handlerFile(cls).rel}:${d.line}`,
    handedIn: /\bpacketReader\b/.test(callArgs) ? 'YES' : 'NO',
    reads: f.reads,
    replies: f.replies,
    packets: f.packets.length ? f.packets.join('|') : '-',
    account: f.account,
    db: f.db,
    further: f.further.length ? f.further.join('|') : '-',
  };
}

/* -- 7c. a third call frame: the methods depth 2 named, read instead of asserted --
 *
 * Increment 19 closed depth 2 with a sentence it could not avoid: 36 rows "call further methods whose
 * bodies this tool can read, so their effect continues past depth 2 and is named rather than asserted".
 * Naming is a promise that the next increment can keep, so this section reads those 58 bodies. Each is
 * resolved fail-closed through the same handlerMethod() that depth 2 uses: a target with no body or two
 * stops the generator rather than becoming a guess. A method already read in this row is never named
 * again, so the column cannot hide a cycle behind a fresh-looking cell. */

const RANK_READS = ['NO_READER_PARAM', 'NO', 'LENGTH_ONLY', 'PARSES'];
const RANK_ACCOUNT = ['NONE', 'READS', 'WRITES'];
const RANK_DB = ['NO', 'VIA_LOCAL_CALL', 'DIRECT'];
const rankMax = (rank, a, b) => rank[Math.max(rank.indexOf(a), rank.indexOf(b))];

function depth3(row) {
  if (row.d2Further === '-') return null;     // depth 2 named nothing to follow: the effect stopped there
  const names = row.d2Further.split('|');
  const already = new Set(names);
  const d2target = DELEG_TARGET.exec(row.handler);
  if (d2target) already.add(row.handler);
  const sites = [];
  let reads = 'NO_READER_PARAM', account = 'NONE', db = 'NO', replies = 'NO';
  const packets = new Set(), further = new Set(), candidates = new Set();
  for (const fq of names) {
    const [cls, name] = fq.split('.');
    const d = handlerMethod(cls, name);       // fail-closed: exactly one definition, at depth 3 too
    sites.push(`${handlerFile(cls).rel}:${d.line}`);
    const f = frameFacts(cls, d);
    reads = rankMax(RANK_READS, reads, f.reads);
    account = rankMax(RANK_ACCOUNT, account, f.account);
    db = rankMax(RANK_DB, db, f.db);
    if (f.replies === 'YES') replies = 'YES';
    for (const p of f.packets) packets.add(p);
    for (const x of f.further) { candidates.add(x); if (!already.has(x)) further.add(x); }
  }
  return {
    sites: sites.join('|'),
    count: names.length,
    reads, replies,
    packets: packets.size ? [...packets].sort().join('|') : '-',
    account, db,
    further: further.size ? [...further].sort().join('|') : '-',
    // Counted as names, not as mentions: two bodies of one row can reach the same method, and the row
    // still reads it once. The revisit figure has to be subtractable from the candidate figure, which is
    // what makes the accounting line a check rather than a pair of unrelated tallies.
    candidates: candidates.size,
    revisited: candidates.size - further.size,
    written: further.size,
    cycleOnly: candidates.size > 0 && further.size === 0,
    files: [...new Set(sites.map(s => s.split(':')[0]))].sort(),
  };
}

/* -- 8. classify every manifest wire --------------------------------------- */

const MIS = 'MISDISPATCH', NN = 'NAMED_NOT_CASED', NA = 'NOT_AN_ENUM_MEMBER', ID = 'IDENTITY';
const counts = { [ID]: 0, [MIS]: 0, [NN]: 0, [NA]: 0 };
// How many wires in each bucket the shipped RX resolver takes apart before the switch ever sees them.
// This is the pairing that matters for an activation decision: a wire resolved out of the MIS bucket
// had an unrelated handler removed, one resolved out of the NA/NN buckets only ever had a default: to
// leave, and a wire left in MIS is still hijacked.
const resolvedBy = { [ID]: 0, [MIS]: 0, [NN]: 0, [NA]: 0 };
const isResolved = e => shippedRxGate && shippedRxByRaw.get(e.raw) === e.logical;
const rows = [];
for (const e of manifest) {
  if (e.raw === e.logical) { counts[ID]++; if (isResolved(e)) resolvedBy[ID]++; continue; }
  if (casedByValue.has(e.raw)) {
    counts[MIS]++; if (isResolved(e)) resolvedBy[MIS]++;
    const hijacks = casedByValue.get(e.raw);
    if (hijacks.length !== 1) throw new Error(`raw ${e.raw} is cased by ${hijacks.length} labels; the register assumes one handler per value`);
    const info = hijacks.map(h => analyse(h.effective, h));
    const any = k => info.some(x => x[k] === 'YES') ? 'YES' : 'NO';
    const bodyClass = info.some(x => x.body === 'PARSES') ? 'PARSES'
      : info.some(x => x.body === 'LENGTH_ONLY') ? 'LENGTH_ONLY' : 'NO';
    const account = info.some(x => x.account === 'WRITES') ? 'WRITES'
      : info.some(x => x.account === 'READS') ? 'READS' : 'NONE';
    const logicalCased = casedByValue.has(e.logical);
    const reasons = [];
    if (!logicalCased) reasons.push('TRUE_LOGICAL_NOT_CASED');
    if (!preLoginWhitelist.has(e.raw) && preLoginWhitelist.has(e.logical)) reasons.push('PRELOGIN_GAINED_ON_ACTIVATION');
    if (preLoginWhitelist.has(e.raw) && !preLoginWhitelist.has(e.logical)) reasons.push('PRELOGIN_LOST_ON_ACTIVATION');
    if (manifestRawByValue.has(e.logical)) reasons.push('TRUE_LOGICAL_IS_ALSO_A_CLIENT_WIRE');
    if (!manifestByName.has(hijacks[0].name)) reasons.push('HIJACK_HANDLER_HAS_NO_MANIFEST_ROW');
    if (ackShimKeys.has(e.logical)) reasons.push('ACK_SHIM_COVERS_TRUE_LOGICAL');
    if (lobbyShimCases.has(e.logical)) reasons.push('LOBBY_SHIM_COVERS_TRUE_LOGICAL');
    if (any('nested') === 'YES') reasons.push('HANDLER_BRANCHES_AGAIN');
    if (hijacks.some(h => h.fallsThrough)) reasons.push('HANDLER_BODY_FROM_FALLTHROUGH');
    if (new Set(hijacks.map(h => h.switch)).size > 1) reasons.push('CASED_IN_BOTH_SWITCHES');
    if (bodyClass === 'NO') reasons.push('BODY_NOT_CONSUMED');
    if (info.some(x => /^[A-Z][A-Za-z0-9_]*\.[A-Za-z0-9_]+$/.test(x.handler))) reasons.push('BODY_DELEGATES_TO_HANDLER_CLASS');
    const d = rxDescriptors.get(e.raw + ':' + e.logical);
    const two = depth2(info[0].handler, info[0].callArgs);
    if (two) {
      if (two.reads === 'PARSES') reasons.push('DEPTH2_PARSES_FOREIGN_BODY');
      if (two.reads === 'NO_READER_PARAM') reasons.push('DEPTH2_READER_NOT_PASSED');
      if (two.account === 'WRITES') reasons.push('DEPTH2_ACCOUNT_WRITES');
      if (two.db !== 'NO') reasons.push('DEPTH2_DATABASE_TEXT');
      if (two.further !== '-') reasons.push('DEPTH2_EFFECT_DELEGATES_FURTHER');
    }
    const row = {
      raw: e.raw, clientName: e.name, manifestSite: `${P_MANIFEST}:${e.line}`, trueLogical: e.logical,
      hijackName: info.length ? [...new Set(hijacks.map(h => h.name))].join('|') : '-',
      hijackDeclared: [...new Set(hijacks.map(h => declaredAt(h.name)))].join('|'),
      caseSite: [...new Set(info.map(x => x.site))].join('|'),
      handler: [...new Set(info.map(x => x.handler))].join('|'),
      bodyClass, replies: any('replies'), account, nested: any('nested'),
      logicalCased: logicalCased ? 'YES' : 'NO',
      logicalCaseSite: logicalCased ? [...new Set(casedByValue.get(e.logical).map(c => `${P_DISPATCH}:${c.line}`))].join('|') : '-',
      hijackLegitRaw: manifestByName.has(hijacks[0].name) ? manifestByName.get(hijacks[0].name).raw : '-',
      preLoginOff: preLoginWhitelist.has(e.raw) ? 'YES' : 'NO',
      preLoginOn: preLoginWhitelist.has(e.logical) ? 'YES' : 'NO',
      ackShim: ackShimKeys.has(e.logical) ? 'YES' : 'NO',
      lobbyShim: lobbyShimCases.has(e.logical) ? 'YES' : 'NO',
      evidence: d ? d.evidence : '-', bodyStatus: d ? d.body : '-', collision: d ? d.collision : '-',
      permission: d ? (permittedRx.has(e.raw + ':' + e.logical) ? 'PERMITTED' : 'no') : '-',
      live: liveRxBasis(e.raw, e.logical),
      d2Site: two ? two.site : '-', d2Reader: two ? two.handedIn : '-', d2Reads: two ? two.reads : '-',
      d2Replies: two ? two.replies : '-', d2Packets: two ? two.packets : '-', d2Account: two ? two.account : '-',
      d2Db: two ? two.db : '-', d2Further: two ? two.further : '-',
    };
    const three = depth3(row);
    row.d3Sites = three ? three.sites : '-';
    row.d3Count = three ? three.count : '-';
    row.d3Reads = three ? three.reads : '-';
    row.d3Replies = three ? three.replies : '-';
    row.d3Packets = three ? three.packets : '-';
    row.d3Account = three ? three.account : '-';
    row.d3Db = three ? three.db : '-';
    row.d3Further = three ? three.further : '-';
    row.d3Revisited = three ? three.revisited : 0;
    row.d3Candidates = three ? three.candidates : 0;
    row.d3Written = three ? three.written : 0;
    row.d3CycleOnly = three ? three.cycleOnly : false;
    if (three) {
      if (three.reads === 'NO_READER_PARAM') reasons.push('DEPTH3_FRAME_UNREACHED');
      if (three.account !== 'NONE') reasons.push('DEPTH3_ACCOUNT_TRAFFIC');
      if (three.db !== 'NO') reasons.push('DEPTH3_DATABASE_TEXT');
      if (three.replies === 'YES') reasons.push('DEPTH3_REPLIES_TO_CLIENT');
      if (three.further !== '-') reasons.push('DEPTH3_EFFECT_DELEGATES_FURTHER');
    }
    row.reasons = reasons.length ? reasons.join('|') : 'NONE';
    rows.push(row);
  } else if (enumByValue.has(e.raw)) {
    counts[NN]++; if (isResolved(e)) resolvedBy[NN]++;
  } else {
    counts[NA]++; if (isResolved(e)) resolvedBy[NA]++;
  }
}
rows.sort((a, b) => a.raw - b.raw);

/* -- 9. emit --------------------------------------------------------------- */

const reasonTally = new Map();
for (const r of rows) {
  if (r.reasons === 'NONE') continue;
  for (const code of r.reasons.split('|')) reasonTally.set(code, (reasonTally.get(code) || 0) + 1);
}
const reshuffled = counts[MIS] + counts[NN] + counts[NA];
const tally = [...reasonTally.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
  .map(([k, v]) => `${k}=${v}`).join(' ');

// Population facts the header states, computed once so a number appears in the file only because the rows
// say it. d3visited is what the revisit filter is measured against: a method already read in this row is
// named once, never re-expanded.
const d2rows = rows.filter(r => r.d2Site !== '-');
const d3rows = rows.filter(r => r.d3Sites !== '-');
const d3names = rows.flatMap(r => r.d2Further === '-' ? [] : r.d2Further.split('|'));
const d3targets = [...new Set(d3names)];
const d3visited = new Set();
for (const r of rows) {
  if (r.d2Further !== '-') for (const n of r.d2Further.split('|')) d3visited.add(n);
  if (DELEG_TARGET.test(r.handler)) d3visited.add(r.handler);
}
const d4names = rows.flatMap(r => r.d3Further === '-' ? [] : r.d3Further.split('|'));
const d3revisited = rows.reduce((n, r) => n + (r.d3Revisited || 0), 0);
const d3candidates = rows.reduce((n, r) => n + (r.d3Candidates || 0), 0);
const d3written = rows.reduce((n, r) => n + (r.d3Written || 0), 0);
const d3cycleOnly = rows.filter(r => r.d3CycleOnly).length;
const d3maxBodies = d3rows.length ? Math.max(...d3rows.map(r => r.d3Count)) : 0;

const COLS = [
  ['raw_wire', 'the number the R187237 client puts on the wire (manifest RawWire)'],
  ['client_name', 'manifest Name: the packet that number really is'],
  ['manifest_site', 'the Entry() row that says so'],
  ['true_logical', 'the logical Opcodes value an enabled RX would produce'],
  ['hijack_enum', 'the cased Opcodes member whose value == raw_wire: the handler that runs instead'],
  ['hijack_declared_at', 'Opcodes.cs coordinate of that member'],
  ['case_site', 'ClientConnection.cs coordinate of the case label that catches the frame'],
  ['handler', 'the first call in that case body (class.Method, or what it does inline)'],
  ['body_at_case', 'PARSES = the body consumes packetReader, LENGTH_ONLY = only its size, NO = untouched'],
  ['handler_replies', 'does the case body itself SendAsync anything back; a handler class is not followed into its own body'],
  ['account_effect', 'NONE / READS / WRITES for CurrentAccount inside that case body, which for a delegation is only the argument list'],
  ['nested_switch', 'does that body branch again on another field'],
  ['true_logical_cased', 'if RX were enabled for THIS row alone, would the logical value reach a handler'],
  ['true_logical_case_site', 'that case label, when it exists'],
  ['hijack_legit_raw', 'the client wire that legitimately drives the hijack handler once RX is on'],
  ['prelogin_off', 'is raw_wire reachable before login with the gate closed (guard reads the unresolved value)'],
  ['prelogin_on', 'is true_logical reachable before login with RX enabled for this row'],
  ['ack_shim', 'does TrySendEmptyAck answer true_logical (its ReqOpcodeToAckOpcode key, or an explicit opcode == test)'],
  ['lobby_shim', "does LobbyUnhandledHandle's switch (serverOp) case true_logical"],
  ['evidence_class', 'LoginPathRegister Rx descriptor evidence, or - when no descriptor exists'],
  ['body_status', 'that descriptor BodyStatus, or -'],
  ['collision_status', 'that descriptor CollisionStatus, or -'],
  ['activation_permission', "PERMITTED when LoginPathRegister.IsOwnerApproved(Rx, raw, logical) names this exact pair, no when a descriptor exists but the owner did not approve it, - when no descriptor exists"],
  ['shipped_rx_basis', 'RESOLVED_BEFORE_SWITCH when the shipped ClientConnection resolves this raw into true_logical before the switch (Conf.EnableRxTranslation as compiled is true and R187237OpcodeTable.ApprovedRxEntries carries exactly this pair), so the hijack case below cannot be reached by this wire in the shipped build; RAW_TO_SWITCH when the case bodies described here do run on it'],
  ['depth2_target_site', 'the handler method one call frame deeper that the case body invokes, or - when the case acts inline'],
  ['depth2_reader_handed_in', 'does the delegation call pass the dispatcher packetReader into that method'],
  ['depth2_body_reads', 'what the handler method itself does with the frame: PARSES / LENGTH_ONLY / NO / NO_READER_PARAM (it cannot be reached)'],
  ['depth2_replies', 'does the handler method body send anything back to the client'],
  ['depth2_reply_packets', 'the packet classes its own SendAsync(new ...) calls construct, sorted; - when it sends nothing directly'],
  ['depth2_account_effect', 'NONE / READS / WRITES for the account inside the handler method body, following a local alias of CurrentAccount'],
  ['depth2_database_reached', 'DIRECT = a database call in that body, VIA_LOCAL_CALL = one in a method it calls that this tool can read, NO = neither; a text fact, no connection is opened'],
  ['depth2_further_effect_calls', 'calls that method makes whose body this tool can read (another *Handle class or a same-class helper); the effect may continue there, - when there is none'],
  ['depth3_target_sites', 'the file:line of each method named by depth2_further_effect_calls, now read instead of asserted; - when depth 2 named none'],
  ['depth3_targets_read', 'how many bodies that is, which equals the number of names depth 2 wrote: each resolves through the same fail-closed lookup depth 2 uses, so the generator refuses to write rather than guess one'],
  ['depth3_frame_reachable', 'the strongest frame verdict across those bodies, ranked PARSES > LENGTH_ONLY > NO > NO_READER_PARAM; NO_READER_PARAM means no method at this frame is declared to take a PacketReader, so the foreign body cannot be parsed here. Taken from the declared parameter type, never from an identifier named reader'],
  ['depth3_replies', 'does any of those bodies send anything back to the client'],
  ['depth3_reply_packets', 'the packet classes a Send call in those bodies constructs, sorted and deduplicated; - when none sends'],
  ['depth3_account_effect', 'WRITES when any of them assigns through CurrentAccount or a local alias of it, else READS when any reads it, else NONE'],
  ['depth3_database_reached', 'DIRECT = a database call in one of those bodies, VIA_LOCAL_CALL = one in a method it calls that this tool can read, NO = neither; a text fact, no connection is opened'],
  ['depth3_further_effect_calls', 'methods those bodies call whose bodies this tool can read and that this row has not already read at depth 2 or depth 3, so the effect continues past depth 3; - when it stops here. A method already read in this row is never named again, which is what keeps a call cycle from looking like new effect'],
  ['reason_codes', 'machine-derived facts a per-number decision must weigh; not a recommendation'],
];
const REASON_VOCAB = [
  'TRUE_LOGICAL_NOT_CASED', 'PRELOGIN_GAINED_ON_ACTIVATION', 'PRELOGIN_LOST_ON_ACTIVATION',
  'TRUE_LOGICAL_IS_ALSO_A_CLIENT_WIRE', 'HIJACK_HANDLER_HAS_NO_MANIFEST_ROW',
  'ACK_SHIM_COVERS_TRUE_LOGICAL', 'LOBBY_SHIM_COVERS_TRUE_LOGICAL',
  'HANDLER_BRANCHES_AGAIN', 'HANDLER_BODY_FROM_FALLTHROUGH', 'BODY_DELEGATES_TO_HANDLER_CLASS',
  'CASED_IN_BOTH_SWITCHES', 'BODY_NOT_CONSUMED',
  'DEPTH2_PARSES_FOREIGN_BODY', 'DEPTH2_READER_NOT_PASSED', 'DEPTH2_ACCOUNT_WRITES',
  'DEPTH2_DATABASE_TEXT', 'DEPTH2_EFFECT_DELEGATES_FURTHER',
  'DEPTH3_FRAME_UNREACHED', 'DEPTH3_ACCOUNT_TRAFFIC', 'DEPTH3_DATABASE_TEXT',
  'DEPTH3_REPLIES_TO_CLIENT', 'DEPTH3_EFFECT_DELEGATES_FURTHER',
];

const out = [];
out.push('# Task 13 Increment 13 - misdispatch hazard register (BLK-4), with Increment 19\'s depth-2 handler frame and Increment 20\'s depth-3 frame.');
out.push('# Generated by tools/gen_misdispatch_hazard_register.js; do not hand-edit. Regenerate: node tools/gen_misdispatch_hazard_register.js');
out.push(`# Inputs: ${P_ENUM} (${enumByName.size} named members, ${enumByValue.size} distinct values);`);
out.push(`#         ${P_MANIFEST} (${manifest.length} Entry rows: ${counts[ID]} identity + ${reshuffled} reshuffled);`);
out.push(`#         ${P_DISPATCH} (${dispatchSwitches.length} dispatch switches at lines ${dispatchSwitches.map(s => s.headerLine).join('/')}; ${caseLabels.length} case Opcodes.* labels between them, ${casedByValue.size} distinct cased values, ${emptyBodyCases.length} fall-through labels);`);
out.push(`#         pre-login guard ${P_DISPATCH}:${guardLine + 1} (${preLoginNames.length} names, ${preLoginWhitelist.size} distinct values);`);
out.push(`#         ${P_ACKSHIM} (${ackTableKeys.size} ReqOpcodeToAckOpcode keys + ${ackSpecialCases.size} opcode == tests = ${ackShimKeys.size} distinct), ${P_LOBBYSHIM} (${lobbyShimCases.size} distinct switch (serverOp) case values), ${P_LOGINREG} (${rxDescriptors.size} Rx descriptors).`);
out.push(`#         depth-2: the ${handlerClasses.size} *Handle classes under ${P_HANDLERS}/ (AgentServer/AgentServer.Packet/*.cs), read as text for the method bodies one call frame below the dispatcher.`);
out.push(`#         depth-3: the same classes again, for the ${d3targets.length} methods depth 2 named at depth2_further_effect_calls and did not expand; the lookup is the same fail-closed one, so a name that resolved to no body or to two would stop this file from being written at all.`);
out.push(`#         shipped armed state (decides shipped_rx_basis, not the categories): ${P_CONF} EnableRxTranslation=${shippedRxGate} and ${P_MANIFEST} ApprovedRxEntries holds ${shippedRxByRaw.size} pair(s) [${[...shippedRxByRaw.keys()].sort((a, b) => a - b).join(', ')}]. Both are read through tools/approved_activation_set.js, so no number on this line is typed a second time.`);
out.push(`#         descriptor permissions are not typed here either: they are read from ${P_LOGINREG} IsOwnerApproved, which names ${rxPermission} RX and ${txPermission} TX pair(s), so a row says PERMITTED only where that shipped predicate names this exact pair.`);
out.push('# Category of every reshuffled manifest wire = what the shipped dispatcher does with raw_wire when that number reaches the switch unresolved:');
out.push(`#   ${MIS} raw_wire equals a cased enum value, so an unrelated handler runs on it (${counts[MIS]}, the rows below);`);
out.push(`#   ${NN} raw_wire is some Opcodes value that no case label reaches, so default: answers it (${counts[NN]});`);
out.push(`#   ${NA} raw_wire is not an Opcodes value at all, so default: answers it (${counts[NA]}).`);
out.push(`# Arithmetic: ${manifest.length} = ${counts[ID]} identity + ${reshuffled} reshuffled; ${reshuffled} = ${counts[MIS]} + ${counts[NN]} + ${counts[NA]}.`);
out.push(`# What the shipped resolver takes apart before the switch ever sees the number: of the ${manifest.length} manifest wires, ${Object.values(resolvedBy).reduce((a, b) => a + b, 0)} are resolved by ApprovedRxEntries while EnableRxTranslation is ${shippedRxGate}, per bucket ${resolvedBy[MIS]} of ${counts[MIS]} ${MIS}, ${resolvedBy[NN]} of ${counts[NN]} ${NN}, ${resolvedBy[NA]} of ${counts[NA]} ${NA}, ${resolvedBy[ID]} of ${counts[ID]} ${ID}.`);
out.push(`# Shipped_rx_basis over the ${counts[MIS]} hazard rows: ${rows.filter(r => r.live === 'RESOLVED_BEFORE_SWITCH').length} of them resolve to their true logical before the switch in the shipped build (${rows.filter(r => r.live === 'RESOLVED_BEFORE_SWITCH').map(r => r.raw).join(', ') || 'none'}), so the hijack named in those rows cannot run while that list and that gate stay as they are; ${rows.filter(r => r.live === 'RAW_TO_SWITCH').length} remain RAW_TO_SWITCH and every hazard row describes what runs today. A row's category and hazard text stay a description of what unresolved arrival would suffer either way.`);
out.push(`# reason_codes vocabulary (${REASON_VOCAB.length}): ${REASON_VOCAB.join(', ')}.`);
out.push(`# Evidence coverage of the ${counts[MIS]} hazards: ${rows.filter(r => r.evidence !== '-').length} of them appear in ${P_LOGINREG} as an Rx descriptor; ${rows.length - rows.filter(r => r.evidence !== '-').length} have no descriptor, and therefore no body status, no collision class and no permission on file for this direction.`);
out.push(`# What the hijacked case body does with the foreign frame: ${rows.filter(r => r.bodyClass === 'PARSES').length} PARSES it (wrong offsets), ${rows.filter(r => r.bodyClass === 'LENGTH_ONLY').length} read only its length, ${rows.filter(r => r.bodyClass === 'NO').length} leave it untouched; ${rows.filter(r => r.handler === '(no action: break)').length} are an explicit swallow, ${rows.filter(r => /^[A-Z][A-Za-z0-9_]*\.[A-Za-z0-9_]+$/.test(r.handler)).length} delegate to a handler class and ${rows.filter(r => r.handler.startsWith('(inline')).length} act inline.`);
out.push(`# reason_codes tally over the ${rows.length} rows: ${tally || '(none)'}`);
for (const [name, doc] of COLS) out.push(`# column ${name}: ${doc}`);
out.push('# Rows: one per MISDISPATCH wire, sorted by raw_wire ascending. Every field is read from the coordinate it names; nothing is hand-typed.');
out.push('# An unrelated handler running is a hazard claim; the register states what the code that runs actually reads, replies and writes.');
out.push(`# Depth-2 coverage of the ${counts[MIS]} hazards: ${d2rows.length} hand the frame to a handler class and every one of those is followed one call frame into it (${[...new Set(d2rows.map(r => r.d2Site.split(':')[0]))].length} files in ${P_HANDLERS}); the other ${counts[MIS] - d2rows.length} act in the case body itself, whose whole effect depth 1 already sees.`);
out.push(`# Depth-2 tallies over those ${d2rows.length} rows: the frame is PARSED by ${d2rows.filter(r => r.d2Reads === 'PARSES').length}, read only for length by ${d2rows.filter(r => r.d2Reads === 'LENGTH_ONLY').length}, left unread by ${d2rows.filter(r => r.d2Reads === 'NO').length}, and unreachable in ${d2rows.filter(r => r.d2Reads === 'NO_READER_PARAM').length} (the case passes no reader);`);
// Each tally block continues over several lines, and the two depths ask the same four questions, so every
// continuation line names the depth it counts. An aligned column of blanks looks tidier and is worse: it
// makes "a database call is DIRECT in 0" and "… in 34" differ only by which line the reader landed on.
out.push(`#   depth 2: ${d2rows.filter(r => r.d2Replies === 'YES').length} reply to the client from that method (${[...new Set(d2rows.flatMap(r => r.d2Packets === '-' ? [] : r.d2Packets.split('|')))].length} distinct packet classes named),`
  + ` account effect WRITES in ${d2rows.filter(r => r.d2Account === 'WRITES').length}, READS in ${d2rows.filter(r => r.d2Account === 'READS').length}, NONE in ${d2rows.filter(r => r.d2Account === 'NONE').length};`);
out.push(`#   depth 2: a database call is DIRECT in ${d2rows.filter(r => r.d2Db === 'DIRECT').length}, reached through a method this tool can read in ${d2rows.filter(r => r.d2Db === 'VIA_LOCAL_CALL').length}, absent in ${d2rows.filter(r => r.d2Db === 'NO').length} (text only: no connection is opened, no query run);`);
out.push(`#   depth 2: ${d2rows.filter(r => r.d2Further !== '-').length} call further methods whose bodies this tool can read, so their effect continues past depth 2 and is named in depth2_further_effect_calls rather than asserted here.`);
out.push('# Scope limit of the depth-2 claim: it reads the handler method body and the calls it makes that resolve to a shipped *Handle class or a same-class helper. BCL, collection and reader traffic is not an effect claim, and nothing beyond one further named call is expanded.');
out.push(`# Depth-3 coverage: Increment 19 named ${d3names.length} further-effect calls across ${d3rows.length} rows and left them as names; every one of them is now a body that has been read (${d3targets.length} distinct methods in ${[...new Set(d3targets.map(t => t.split('.')[0] + '.cs'))].length} files), so the ${rows.length - d3rows.length} rows with a dash here are rows where depth 2 already reached the end of what this instrument can follow, not rows nobody looked at.`);
out.push(`# Depth-3 tallies over those ${d3rows.length} rows: the foreign frame is reachable in ${d3rows.filter(r => r.d3Reads !== 'NO_READER_PARAM').length} of them and unreachable in ${d3rows.filter(r => r.d3Reads === 'NO_READER_PARAM').length} (no method at this frame is declared to take a PacketReader, so it cannot parse a body here);`);
out.push(`#   depth 3: ${d3rows.filter(r => r.d3Replies === 'YES').length} reply to the client at this frame (${[...new Set(d3rows.flatMap(r => r.d3Packets === '-' ? [] : r.d3Packets.split('|')))].length} distinct packet classes named),`
  + ` account effect WRITES in ${d3rows.filter(r => r.d3Account === 'WRITES').length}, READS in ${d3rows.filter(r => r.d3Account === 'READS').length}, NONE in ${d3rows.filter(r => r.d3Account === 'NONE').length};`);
out.push(`#   depth 3: a database call is DIRECT in ${d3rows.filter(r => r.d3Db === 'DIRECT').length}, reached through a method this tool can read in ${d3rows.filter(r => r.d3Db === 'VIA_LOCAL_CALL').length}, absent in ${d3rows.filter(r => r.d3Db === 'NO').length} (text only: no connection is opened, no query run);`);
out.push(`#   depth 3: ${d3rows.filter(r => r.d3Further !== '-').length} rows still continue past depth 3, naming ${d4names.length} further calls (${[...new Set(d4names)].length} distinct methods) rather than asserting them, which is the whole of the remaining gap: ${rows.filter(r => r.d2Further !== '-').length} rows at depth 2, ${d3rows.filter(r => r.d3Further !== '-').length} at depth 3.`);
out.push(`# Depth-3 revisit accounting: the bodies depth 3 read produced ${d3candidates} further-effect names across these ${d3rows.length} rows; ${d3revisited} of them resolve back to a method this same row already read at depth 2 or depth 3, so ${d3written} are written into depth3_further_effect_calls and ${d3revisited} are not.`);
out.push(`#                      Counted as names, not mentions: two bodies of one row can reach the same method and the row still reads it once, which is why ${d3candidates} = ${d3written} + ${d3revisited} and neither half of that sum is a guess. The ${d3revisited} suppressed names were still read as bodies; only the names are not repeated, and ${d3cycleOnly} row${d3cycleOnly === 1 ? '' : 's'} named nothing but revisits, so without the filter the continuing population would read ${d3rows.filter(r => r.d3Further !== '-').length + d3cycleOnly} instead of ${d3rows.filter(r => r.d3Further !== '-').length}. That difference is a call cycle, not new work.`);
out.push('# Scope limit of the depth-3 claim: it reads only the methods depth 2 named, one frame, and never re-reads a method this row already read, so a call cycle cannot be mistaken for new effect. Values in these columns are aggregated over up to ' + d3maxBodies + ' bodies per row using the precedence each column documents.');
out.push('# Generating this file opens, closes or changes no gate, approval list, permission or descriptor; shipped_rx_basis only reports what those inputs already are in shipped source (DG-01..DG-04).');
out.push(COLS.map(c => c[0]).join('\t'));
for (const r of rows) {
  out.push([
    r.raw, r.clientName, r.manifestSite, r.trueLogical, r.hijackName, r.hijackDeclared, r.caseSite,
    r.handler, r.bodyClass, r.replies, r.account, r.nested, r.logicalCased, r.logicalCaseSite,
    r.hijackLegitRaw, r.preLoginOff, r.preLoginOn, r.ackShim, r.lobbyShim, r.evidence, r.bodyStatus,
    r.collision, r.permission, r.live, r.d2Site, r.d2Reader, r.d2Reads, r.d2Replies, r.d2Packets, r.d2Account,
    r.d2Db, r.d2Further, r.d3Sites, r.d3Count, r.d3Reads, r.d3Replies, r.d3Packets, r.d3Account,
    r.d3Db, r.d3Further, r.reasons,
  ].join('\t'));
}
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, out.join('\n') + '\n');

console.log(`register: ${rows.length} MISDISPATCH rows of ${reshuffled} reshuffled wires `
  + `(${counts[MIS]} misdispatch / ${counts[NN]} named-not-cased / ${counts[NA]} not-an-enum-member; ${counts[ID]} identity)`);
console.log(`reason tally: ${tally || '(none)'}`);
console.log(`cased labels ${caseLabels.length} / distinct cased values ${casedByValue.size} / fall-through ${emptyBodyCases.length}`);
console.log(`pre-login: ${preLoginNames.length} names -> ${preLoginWhitelist.size} values`);
console.log(`shims: ack ${ackShimKeys.size} lobby ${lobbyShimCases.size}; descriptors ${rxDescriptors.size}`);
console.log(`depth-2: ${d2rows.length} delegation targets followed, ${d2rows.filter(r => r.d2Reads === 'PARSES').length} parse the foreign frame, `
  + `${d2rows.filter(r => r.d2Account === 'WRITES').length} write account state, ${d2rows.filter(r => r.d2Db !== 'NO').length} reach a database call by text, `
  + `${d2rows.filter(r => r.d2Further !== '-').length} delegate the effect further`);
console.log(`depth-3: ${d3names.length} named calls read as ${d3targets.length} distinct method bodies over ${d3rows.length} rows, `
  + `${d3rows.filter(r => r.d3Reads !== 'NO_READER_PARAM').length} can reach the foreign frame, `
  + `${d3rows.filter(r => r.d3Replies === 'YES').length} reply, ${d3rows.filter(r => r.d3Db !== 'NO').length} reach a database call by text, `
  + `${d3rows.filter(r => r.d3Further !== '-').length} still continue (depth 4: ${[...new Set(d4names)].length} distinct)`);
console.log(`wrote ${path.relative(ROOT, OUT)}`);
