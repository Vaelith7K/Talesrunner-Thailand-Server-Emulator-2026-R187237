'use strict';
/*
 * Task 13 Increment 22 — lobby-burst replay generator.
 *
 * WHAT THIS IS
 * ------------
 * The retained captures show what Client R187237 actually sent after login: one burst of distinct raw
 * wires. This tool takes exactly those wires — no others, none invented — and replays each one through
 * the shipped authorities twice: once as the server behaves TODAY (on the number its own gate and
 * approval list hand the dispatcher, which is the raw wire for everything the owner has not approved),
 * and once as it would behave if the candidate activation set were approved. Every column is re-derived
 * from source on each run, so the artifact cannot drift from the tree it describes.
 *
 * WHY THE OBSERVED WIRE SET IS THE KEY
 * ------------------------------------
 * The 735-entry manifest enumerates every name the two tables share, and the misdispatch register
 * enumerates every reshuffled row that reaches a case. Both are static-enumeration instruments: they
 * describe what *could* fire. The client told us what *does* fire, in order, with lengths. A decision
 * about activating a mapping is a decision about this burst, so it needs a register keyed to the burst.
 *
 * AUTHORITIES (read-only, never re-implemented here)
 * --------------------------------------------------
 *   capture    reports/Task12/evidence/capture_records.tsv      -> the observed C->S raw wires + lengths
 *   client csv  csv/trgame_unpacked_opcode.csv                  -> the client's own name for each wire
 *   manifest    AgentServer/AgentServer.Structuring.Opcode/R187237OpcodeTable.cs -> raw <-> logical
 *   enum        AgentServer/AgentServer.Structuring.Opcode/Opcodes.cs -> logical values (alias-aware)
 *   dispatch    AgentServer/AgentServer.Network.Connection/ClientConnection.cs -> case labels, bodies,
 *                                                               pre-login allowlist, >=8192 reject
 *   replies     AgentServer/AgentServer.Packet.Send/*.cs         -> the opcode each reply serializes
 *
 * WHAT IT DELIBERATELY DOES NOT DO
 * --------------------------------
 * It never runs the server or the client, opens no socket, sends no packet, reads no payload byte, and
 * writes nothing but the TSV it is asked for. It does not activate anything: the candidate set below is
 * a CLAIM UNDER REVIEW, and the tool's job is to test that claim against the authorities, including
 * reporting the pair the manifest cannot support. Production approval lists and both gates are only
 * read, never written, and are reported in the header and in today_rx_basis so the shipped state every
 * row is judged on is visible in the output.
 *
 * Usage: node tools/gen_lobby_burst_replay.js [outputTsv]
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const OUT = process.argv[2]
  ? path.resolve(process.argv[2])
  : path.join(ROOT, 'reports', 'Task12', 'Task13', 'Task13_Increment22_LobbyBurstReplay.tsv');

const CAPTURE = 'reports/Task12/evidence/capture_records.tsv';
const CLIENT_CSV = 'csv/trgame_unpacked_opcode.csv';
const MANIFEST = 'AgentServer/AgentServer.Structuring.Opcode/R187237OpcodeTable.cs';
const ENUM_CS = 'AgentServer/AgentServer.Structuring.Opcode/Opcodes.cs';
const DISPATCH = 'AgentServer/AgentServer.Network.Connection/ClientConnection.cs';
const REPLY_DIR = 'AgentServer/AgentServer.Packet.Send';

function read(rel) { return fs.readFileSync(path.join(ROOT, rel), 'utf8').replace(/\r\n/g, '\n'); }

/* ---------- the candidate activation set under review ------------------------------
 * Every pair here is a claim inherited from the Lobby-blocker table in the mission brief and repeated
 * in AgentServer.Structuring.Opcode/LoginPathRegister.cs's per-opcode comments. This tool does not
 * adopt any of them: it re-derives each one against the shipped manifest and prints the verdict. A row
 * whose pair the manifest cannot produce is the finding, not an error to suppress.
 * Divination 71 -> 914 is excluded on purpose: it makes 1555 -> 71 a two-hop chain. */
const CANDIDATE_RX = [
  { raw: 858, logical: 653, purpose: 'GAME_OPTION_GET_REQ' },
  { raw: 1800, logical: 1203, purpose: 'GET_AVATAR_REQ' },
  { raw: 1761, logical: 1129, purpose: 'LIVE_MSG' },
  { raw: 217, logical: 716, purpose: 'GET_SERVER_TIME_REQ' },
  { raw: 1004, logical: 429, purpose: 'GAME_OPTION_SET_REQ' },
  { raw: 780, logical: 1764, purpose: 'LOG_OUT_REQ' },
];
const CANDIDATE_TX = [
  { logical: 815, raw: 377, purpose: 'GAME_OPTION_GET_ACK' },
  { logical: 1555, raw: 71, purpose: 'GET_AVATAR_ACK' },
];
const candidateRx = new Map(CANDIDATE_RX.map(p => [p.raw, p]));
const candidateTx = new Map(CANDIDATE_TX.map(p => [p.logical, p]));

/* ---------- authority: the observed burst ---------------------------------------- */
const capLines = read(CAPTURE).split('\n').filter(l => l && !l.startsWith('#'));
const capHead = capLines[0].split('\t');
const col = name => {
  const i = capHead.indexOf(name);
  if (i < 0) throw new Error(`capture_records.tsv has no column "${name}" (header regenerated?)`);
  return i;
};
const observed = new Map();
for (const line of capLines.slice(1)) {
  const c = line.split('\t');
  if (c[col('direction')] !== 'C->S') continue;
  const wire = Number(c[col('wire_raw')]);
  if (!Number.isInteger(wire)) throw new Error(`capture row with non-numeric wire_raw: ${c[col('record_id')]}`);
  let row = observed.get(wire);
  if (!row) { row = { wire, frames: 0, lens: new Set(), sources: new Set(), phases: new Set(), times: new Set() }; observed.set(wire, row); }
  row.frames++;
  const len = Number(c[col('pkt_len')]);
  if (Number.isInteger(len)) row.lens.add(len);
  row.sources.add(c[col('source_file')]);
  if (c[col('phase')]) row.phases.add(c[col('phase')]);
  if (c[col('time')]) row.times.add(c[col('time')]);
}
if (observed.size === 0) throw new Error('no C->S rows in the committed capture; refusing to emit an empty register');

/* ---------- authority: the client's own names ------------------------------------- */
const clientNameAtWire = new Map();
for (const line of read(CLIENT_CSV).split('\n').slice(1)) {
  const p = line.split(',');
  if (p.length >= 2 && /^\d+$/.test(p[0])) clientNameAtWire.set(Number(p[0]), p[1]);
}

/* ---------- authority: the shipped manifest --------------------------------------- */
const manifestSrc = read(MANIFEST);
const manifest = [];
for (const m of manifestSrc.matchAll(/new Entry\(\s*"([A-Za-z0-9_]+)"\s*,\s*(\d+)\s*,\s*(\d+)\s*\)/g)) {
  manifest.push({ name: m[1], raw: Number(m[2]), logical: Number(m[3]) });
}
if (manifest.length !== 735) throw new Error(`manifest holds ${manifest.length} entries, expected the certified 735`);
const byRaw = new Map();
const byLogical = new Map();
for (const e of manifest) {
  if (!byRaw.has(e.raw)) byRaw.set(e.raw, []);
  byRaw.get(e.raw).push(e);
  if (!byLogical.has(e.logical)) byLogical.set(e.logical, []);
  byLogical.get(e.logical).push(e);
}
// The shipped runtime approval lists and both gates, read only, so the register states what the tree
// does today rather than what it did when this tool was written. The reads come from
// tools/approved_activation_set.js, which throws if a declaration it needs is missing: an absent list
// must never be quietly read as an empty one, and a pair may not be typed a second time here.
const authorization = require('./approved_activation_set.js');
const shippedState = authorization.readStateIn(ROOT);
const liveRx = shippedState.rxPairs;
const liveTx = shippedState.txPairs;
const shippedRxByRaw = new Map(liveRx.map(p => [p.key, p.value]));

/* ---------- authority: the logical enum, alias-aware -------------------------------- */
const enumSrc = read(ENUM_CS);
const enumValue = new Map();
for (const m of enumSrc.matchAll(/^\s*([A-Za-z0-9_]+)\s*=\s*(\d+)\s*,?\s*$/gm)) {
  const name = m[1], value = Number(m[2]);
  if (!enumValue.has(name)) enumValue.set(name, value);
}
const enumNamesAtValue = new Map();
for (const [name, value] of enumValue) {
  if (!enumNamesAtValue.has(value)) enumNamesAtValue.set(value, []);
  enumNamesAtValue.get(value).push(name);
}

/* ---------- authority: the dispatcher ---------------------------------------------- */
const dispatchSrc = read(DISPATCH);
const dispatchAt = dispatchSrc.indexOf('switch ((Opcodes)num)', dispatchSrc.indexOf('byte b = packetReader.Buffer'));
if (dispatchAt < 0) throw new Error('the dispatch switch is no longer the one that follows the sequence-number read');
const dispatchBody = dispatchSrc.slice(dispatchAt);
const labelSplit = [...dispatchBody.matchAll(/case\s+Opcodes\.([A-Za-z0-9_]+)\s*:/g)];
const HANDLER_CALL = /\b([A-Z][A-Za-z0-9_]*(?:Handle|HandleBase)|PackedAckMap|ClientConnection)\.([A-Za-z_][A-Za-z0-9_]*)\s*\(/;
// Shared by the case table and the reply walk: group 1 is the packet class, group 2 its argument list.
const REPLY_SEND = /SendAsync\(\s*(?:await\s+)?new\s+([A-Za-z0-9_]+)\s*\(([^)]*)\)/g;
const caseInfo = new Map();
// C# `case` falls through: a label with nothing but spacing (and comments) under it shares the body
// that follows the LAST label of the run. Slicing each label to the next — the first version of this
// tool — gives every label but the last an empty body, which is how eServer_LOG_OUT_REQ lost its
// PackedLogout call and reported a provable reply as REPLY_NOT_PROVEN_BY_WALK.
const onlySpacing = text => text.replace(/\/\/[^\r\n]*/g, '').trim().length === 0;
for (let i = 0; i < labelSplit.length; i++) {
  const name = labelSplit[i][1];
  if (caseInfo.has(name)) continue; // a repeated label keeps the body it was first given
  let last = i;
  while (last + 1 < labelSplit.length
    && onlySpacing(dispatchBody.slice(labelSplit[last].index + labelSplit[last][0].length, labelSplit[last + 1].index))) last++;
  const start = labelSplit[last].index + labelSplit[last][0].length;
  const end = last + 1 < labelSplit.length ? labelSplit[last + 1].index : dispatchBody.length;
  const body = dispatchBody.slice(start, end);
  const call = body.match(HANDLER_CALL);
  // The first constructor argument is kept because a packed-ack shim takes its wire opcode from the
  // caller, so the class alone cannot say what number reaches the client.
  const sends = new Map();
  for (const m of body.matchAll(REPLY_SEND)) sends.set(m[1], m[2]);
  const shared = {
    handler: call ? `${call[1]}.${call[2]}` : null,
    // The names a case body calls without a receiver are resolved into ClientConnection once the
    // method index exists (PackedLogout is one, and the reply is built inside it), so storing the
    // candidates here is what keeps the pass order honest rather than lucky.
    bareCalls: [...new Set([...body.matchAll(/\b([A-Za-z_]\w*)\s*\(/g)].map(m => m[1]))],
    // The walk starts here, so the tool must be able to say when a case body itself sends.
    inlineSends: [...sends].map(([name, args]) => ({ name, args })),
  };
  for (let k = i; k <= last; k++) {
    if (!caseInfo.has(labelSplit[k][1])) caseInfo.set(labelSplit[k][1], shared);
  }
  i = last;
}

// The pre-login allowlist is one long !=-chain on the RESOLVED number, so it must be judged twice:
// against the raw (today) and against the candidate logical (after RX).
const preloginLine = dispatchSrc.match(/if \(!CurrentAccount\.isLogin && num !=[^\r\n]*/);
if (!preloginLine) throw new Error('the pre-login allowlist line no longer matches its shape in ClientConnection.cs');
const preloginAllowed = new Set([...preloginLine[0].matchAll(/Opcodes\.([A-Za-z0-9_]+)/g)].map(m => m[1]));
const REJECT_GE = 8192;

/* ---------- the reply walk -----------------------------------------------------------
 * "Which packet does the client get back?" is the last stage of the trace, and it is the one a
 * static-enumeration register cannot answer: the case body rarely constructs the reply itself. This
 * is a bounded walk (depth 3, visited set, fail-open only into methods it can resolve unambiguously),
 * not a call graph: a name that resolves to more than one declaration is reported as ambiguous and
 * NOT followed, so the register can say "reply not proven" but can never invent a reply.
 */
const METHOD_DECL = /^[ \t]+(?:(?:public|private|internal|protected|static|sealed|partial|override|virtual|async|unsafe|extern)\s+)+[A-Za-z_][\w<>\[\],.\s]*?\s+([A-Za-z_]\w*)\s*\([^\r\n]*\)\s*\r?\n?[ \t]*\{/gm;
const CLASS_DECL = /\bclass\s+([A-Za-z0-9_]+)[^{};]*\{/g;
const QUALIFIED_CALL = /\b([A-Z][A-Za-z0-9_]*Handle|[A-Z][A-Za-z0-9_]*HandleBase)\.([A-Za-z_]\w*)\s*\(/g;
const BARE_CALL = /\b([a-z_]\w*)\s*\(/g;
const methodIndex = new Map(); // "Class.method" -> {file, body}
const methodsByName = new Map(); // "method" -> Set("Class.method")
function braceMatch(src, openAt) {
  let depth = 0;
  for (let i = openAt; i < src.length; i++) {
    if (src[i] === '{') depth++;
    else if (src[i] === '}') { depth--; if (depth === 0) return src.slice(openAt, i + 1); }
  }
  return src.slice(openAt);
}
function indexFile(rel) {
  const src = read(rel);
  const cls = src.match(/\bclass\s+([A-Za-z0-9_]+)/);
  if (!cls) return;
  for (const m of src.matchAll(METHOD_DECL)) {
    const key = `${cls[1]}.${m[1]}`;
    if (methodIndex.has(key)) continue;
    const openAt = m.index + m[0].length - 1;
    methodIndex.set(key, { file: rel, body: braceMatch(src, openAt) });
    if (!methodsByName.has(m[1])) methodsByName.set(m[1], new Set());
    methodsByName.get(m[1]).add(key);
  }
}
function walkSourceFiles(dir, out) {
  for (const e of fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true })) {
    if (e.name === 'bin' || e.name === 'obj' || e.name === '.git') continue;
    if (e.isDirectory()) walkSourceFiles(path.posix.join(dir, e.name), out);
    else if (e.name.endsWith('.cs')) out.push(path.posix.join(dir, e.name));
  }
  return out;
}
const MAX_WALK_DEPTH = 3;
function collectReplies(entryRef) {
  const replies = new Map(); // reply class -> every first constructor argument seen at a send site
  const addReply = (name, args) => {
    if (!replies.has(name)) replies.set(name, new Set());
    replies.get(name).add((args || '').trim());
  };
  const seen = new Set();
  const unresolved = new Set();
  let maxDepth = 0;
  const queue = [[entryRef, 0]];
  while (queue.length) {
    const [ref, depth] = queue.shift();
    if (depth > MAX_WALK_DEPTH || seen.has(ref)) continue;
    seen.add(ref);
    maxDepth = Math.max(maxDepth, depth);
    const hit = methodIndex.get(ref);
    if (!hit) { unresolved.add(ref); continue; }
    for (const m of hit.body.matchAll(REPLY_SEND)) addReply(m[1], m[2]);
    for (const m of hit.body.matchAll(QUALIFIED_CALL)) {
      const key = `${m[1]}.${m[2]}`;
      if (methodIndex.has(key)) { if (!seen.has(key)) queue.push([key, depth + 1]); continue; }
      const owners = methodsByName.get(m[2]);
      if (owners && owners.size === 1) { const only = [...owners][0]; if (!seen.has(only)) queue.push([only, depth + 1]); }
      else if (owners) unresolved.add(`${key}:AMBIGUOUS(${owners.size})`);
      else unresolved.add(key);
    }
    const ownerClass = ref.split('.')[0];
    for (const m of hit.body.matchAll(BARE_CALL)) {
      const sameClass = `${ownerClass}.${m[1]}`;
      if (methodIndex.has(sameClass)) { if (!seen.has(sameClass)) queue.push([sameClass, depth + 1]); continue; }
      const owners = methodsByName.get(m[1]);
      // A bare call is only followed when exactly one declaration in AgentServer carries that name;
      // two candidates means the receiver is unknown and guessing would fabricate a reply packet.
      if (owners && owners.size === 1) { const only = [...owners][0]; if (!seen.has(only)) queue.push([only, depth + 1]); }
    }
  }
  return { replies, seen, unresolved, maxDepth };
}

/* ---------- authority: what each reply packet stamps -------------------------------- */
// One file can hold several packet classes (DisconnectPacket.cs holds two, PackedEmptyAck.cs eight) and
// each stamps its own opcode. Reading the file's first class against the file's first WriteOP — the
// first version of this tool — attributed Packed1481Ack's opcode to PackedEmptyAck, which has no
// WriteOP at all: it writes the number its caller hands it. Index every class body separately.
const replyOpcode = new Map();
const allCs = walkSourceFiles('AgentServer', []);
for (const rel of allCs) {
  indexFile(rel);
  if (!rel.startsWith(REPLY_DIR)) continue;
  const src = read(rel);
  for (const m of src.matchAll(CLASS_DECL)) {
    const body = braceMatch(src, m.index + m[0].length - 1);
    const op = body.match(/WriteOP\(\s*Opcodes\.([A-Za-z0-9_]+)/);
    const wireParam = /Write\(\s*\(ushort\)\s*[A-Za-z_]/.test(body);
    if ((!op && !wireParam) || replyOpcode.has(m[1])) continue;
    replyOpcode.set(m[1], { name: op ? op[1] : null, wireParam, file: path.basename(rel) });
  }
}

// Pass 2 over the case table, now that declarations are known: a case whose body carries no
// receiver-qualified call is either a literal inline send or a call into ClientConnection's own
// private method, and only the second one has a walkable reply.
for (const info of caseInfo.values()) {
  if (info.handler) continue;
  const own = info.bareCalls.map(n => `ClientConnection.${n}`).find(k => methodIndex.has(k));
  info.handler = own || (info.inlineSends.length ? '(inline send)' : '(inline)');
}


/* ---------- the replay --------------------------------------------------------------- */
const walkCache = new Map();
const rows = [];
for (const wire of [...observed.keys()].sort((a, b) => a - b)) {
  const o = observed.get(wire);
  const mf = byRaw.get(wire) || [];
  const cand = candidateRx.get(wire);
  const rawNames = enumNamesAtValue.get(wire) || [];
  // Today: the switch runs on whatever the shipped profile hands it, which is the approved logical for a
  // number the owner has approved and the raw for everything else. `today_rx_basis` records which of the
  // two a row is judged on, so `today_cased` can never be re-derived from `today_enum_at_raw` by mistake.
  const approvedTarget = shippedState.rxGate ? shippedRxByRaw.get(wire) : undefined;
  const todayWire = approvedTarget === undefined ? wire : approvedTarget;
  const todayBasis = approvedTarget === undefined ? 'RAW' : `APPROVED_RX(->${approvedTarget})`;
  const todayNamesAtBasis = enumNamesAtValue.get(todayWire) || [];
  const todayCased = todayNamesAtBasis.filter(n => caseInfo.has(n));
  const clientName = clientNameAtWire.get(wire) || 'NO_CLIENT_ROW';
  const todayNames = rawNames.length ? rawNames.join('|') : 'NOT_AN_ENUM_VALUE';
  const todayHandler = todayCased.length ? todayCased.map(n => caseInfo.get(n).handler).join('|') : 'none';
  const todayOutcome = approvedTarget !== undefined
    ? (todayCased.length ? 'APPROVED_RX_TODAY' : 'APPROVED_RX_NOT_CASED_TODAY')
    : todayCased.length
      ? (mf.length && mf.every(e => e.raw === e.logical) ? 'ANSWERED_TODAY_IDENTITY' : 'MISDISPATCH_TODAY')
      : 'IGNORED_TODAY';
  // After the candidate set: only an approved pair changes anything.
  const logical = cand ? cand.logical : wire;
  const afterNames = enumNamesAtValue.get(logical) || [];
  const afterCased = afterNames.filter(n => caseInfo.has(n));
  const afterHandler = afterCased.length ? afterCased.map(n => caseInfo.get(n).handler).join('|') : 'none';
  const replySends = new Map();
  const mergeSend = (name, args) => {
    if (!replySends.has(name)) replySends.set(name, new Set());
    replySends.get(name).add((args || '').trim());
  };
  const walkSummaries = [];
  for (const n of afterCased) {
    const info = caseInfo.get(n);
    for (const s of info.inlineSends) mergeSend(s.name, s.args);
    const ref = info.handler;
    if (!ref.includes('.')) continue; // "(inline)" / "(inline send)" has no method to walk
    const w = walkCache.get(ref) || collectReplies(ref);
    walkCache.set(ref, w);
    for (const [c, argSet] of w.replies) for (const a of argSet) mergeSend(c, a);
    walkSummaries.push(`${ref}@d${w.maxDepth}${w.unresolved.size ? `:${w.unresolved.size}unresolved` : ''}`);
  }
  const replyOpcodes = [...replySends].map(([c, argSet]) => {
    const op = replyOpcode.get(c);
    if (!op) return `${c}:UNRESOLVED`;
    if (!op.name) {
      // A packed-ack shim writes the number its caller hands it straight into the opcode slot, so it
      // never consults the TX table at run time: activating a mapping cannot change this reply.
      const wires = [...new Set([...argSet].map(a => {
        const first = (a.split(',')[0] || '').trim();
        if (/^\d+$/.test(first)) return first;
        const m = first.match(/^Opcodes\.([A-Za-z0-9_]+)$/);
        return m && enumValue.has(m[1]) ? String(enumValue.get(m[1])) : null;
      }).filter(t => t !== null))].sort((x, y) => Number(x) - Number(y));
      return `${c}=PACKED(${wires.length ? wires.join('+') : 'DYNAMIC'})/TX-BYPASS`;
    }
    const l = enumValue.get(op.name);
    if (l === undefined) return `${c}=${op.name}/NOT_A_NUMERIC_ENUM_MEMBER`;
    const tx = candidateTx.get(l);
    return `${c}=${op.name}/${l}->${tx === undefined ? 'TX_NOT_APPROVED' : tx.raw}`;
  }).sort().join(' ');
  const afterOutcome = !cand
    ? (todayOutcome === 'MISDISPATCH_TODAY' ? 'UNCHANGED_MISDISPATCH_TODAY' : todayOutcome === 'IGNORED_TODAY' ? 'UNCHANGED_IGNORED' : 'UNCHANGED_ANSWERED')
    : (afterCased.length ? 'REACHES_CASED_HANDLER' : 'STILL_IGNORED_AFTER_RX');
  // The pre-login chain only bites while isLogin is false, but the capture shows it did bite: LIVE_MSG
  // arrived once before login completed and was dropped, because the chain is judged on the RESOLVED
  // number and today that number is 1761 only if the owner's approval says so. Alias-aware: any name
  // sharing the value passes.
  const preToday = todayNamesAtBasis.some(n => preloginAllowed.has(n)) ? 'YES' : 'NO';
  const preAfter = afterNames.some(n => preloginAllowed.has(n)) ? 'YES' : 'NO';
  const reasons = [];
  if (!cand) reasons.push('NOT_A_CANDIDATE');
  if (mf.length === 0) reasons.push('WIRE_NOT_IN_MANIFEST');
  if (mf.some(e => e.raw !== e.logical)) reasons.push('RESHUFFLED');
  else if (mf.length) reasons.push('IDENTITY');
  if (approvedTarget === undefined && todayCased.length && mf.some(e => e.raw !== e.logical)) reasons.push('MISDISPATCH_TODAY');
  if (approvedTarget !== undefined && todayCased.length) reasons.push('APPROVED_RX_TODAY');
  if (cand && mf.length === 0) reasons.push('CANDIDATE_NOT_MANIFEST_DERIVABLE');
  if (cand && mf.length && !mf.some(e => e.logical === cand.logical)) reasons.push('CANDIDATE_LOGICAL_CONTRADICTS_MANIFEST');
  if (cand && mf.some(e => e.logical === cand.logical)) reasons.push('CANDIDATE_CONFIRMED_BY_MANIFEST');
  // The header's reason-code vocabulary promises this one, and a code with no producer is a claim the
  // artifact cannot back up. No row on today's burst fires it — all six candidates reach a case — so
  // the vocabulary describes a rule, not the corpus.
  if (cand && !afterCased.length) reasons.push('STILL_IGNORED_AFTER_RX');
  if (wire >= REJECT_GE) reasons.push('REJECTED_BY_8192_GUARD');
  if (afterCased.length && afterNames.length > 1) reasons.push('LOGICAL_HAS_ENUM_ALIASES');
  if (afterCased.length && !replySends.size) reasons.push('REPLY_NOT_PROVEN_BY_WALK');
  if (replyOpcodes.includes('TX_NOT_APPROVED')) reasons.push('REPLY_TX_UNAPPROVED');
  if (replyOpcodes.includes('TX-BYPASS')) reasons.push('REPLY_WIRE_BYPASSES_TX');
  if (replyOpcodes.includes('UNRESOLVED')) reasons.push('REPLY_SERIALIZER_UNRESOLVED');
  rows.push({
    raw_wire: wire,
    capture_rows: o.frames,
    distinct_src_bytes: [...o.lens].sort((a, b) => a - b).join('+') || 'unknown',
    capture_sources: [...o.sources].map(s => path.basename(s)).join('+'),
    client_csv_name: clientName,
    manifest_pair: mf.length ? mf.map(e => `${e.raw}->${e.logical}`).join('|') : 'ABSENT',
    manifest_name: mf.length ? mf.map(e => e.name).join('|') : 'ABSENT',
    prelogin_allow_today: preToday,
    today_enum_at_raw: todayNames,
    today_rx_basis: todayBasis,
    today_cased: todayCased.length ? 'YES' : 'NO',
    today_handler: todayHandler,
    today_outcome: todayOutcome,
    candidate_rx: cand ? `${cand.raw}->${cand.logical}` : 'NONE',
    candidate_purpose: cand ? cand.purpose : '-',
    after_rx_logical: logical,
    after_rx_cased: afterCased.length ? 'YES' : 'NO',
    after_rx_handler: afterHandler,
    prelogin_allow_after_rx: preAfter,
    after_rx_outcome: afterOutcome,
    reply_walk: walkSummaries.join(' ') || 'none',
    reply_packets: replyOpcodes || 'none',
    reason_codes: (reasons.length ? [...new Set(reasons)] : ['CLEAN']).join('|'),
  });
}

const HEADERS = Object.keys(rows[0]);
const totalWires = rows.length;
const answeredToday = rows.filter(r => r.today_outcome === 'ANSWERED_TODAY_IDENTITY').length;
const misToday = rows.filter(r => r.today_outcome === 'MISDISPATCH_TODAY').length;
const ignoredToday = rows.filter(r => r.today_outcome === 'IGNORED_TODAY').length;
const approvedToday = rows.filter(r => r.today_outcome === 'APPROVED_RX_TODAY').length;
const reachAfter = rows.filter(r => r.after_rx_outcome === 'REACHES_CASED_HANDLER').length;
const stillIgnored = rows.filter(r => r.after_rx_outcome === 'STILL_IGNORED_AFTER_RX' || r.after_rx_outcome === 'UNCHANGED_IGNORED').length;
const stillMisdispatched = rows.filter(r => r.after_rx_outcome === 'UNCHANGED_MISDISPATCH_TODAY').length;
const maxManifestRaw = Math.max(...manifest.map(e => e.raw));
const unresolvedCandidates = rows.filter(r => r.reason_codes.includes('CANDIDATE_NOT_MANIFEST_DERIVABLE')).map(r => r.candidate_rx);

const notes = [];
notes.push('# Task 13 Increment 22 — lobby-burst replay register (generated by tools/gen_lobby_burst_replay.js; do not hand-edit).');
notes.push(`# Basis: the ${totalWires} distinct C->S raw wires actually observed in ${CAPTURE}. No wire is inferred; a wire the client`);
notes.push('# never sent is not this register\'s subject, and is covered by the misdispatch hazard register instead.');
notes.push('# capture_rows counts capture ROWS, not packets: the corpus holds three sources that overlap (protocol_dump.tsv and');
notes.push('# intercept.txt both log every frame, opcodes_seen.tsv logs each opcode once), so the number is an occurrence weight');
notes.push('# for "the client really does send this", never a frame count. distinct_src_bytes is the set of observed pkt_len values.');
notes.push(`# Shipped runtime state at generation time: ApprovedRxEntries=${liveRx.length} pair(s) [${liveRx.slice().sort((a, b) => a.key - b.key).map(p => `${p.key}->${p.value}`).join(' ')}],`);
notes.push(`# ApprovedTxEntries=${liveTx.length} pair(s), Conf.EnableRxTranslation=${String(shippedState.rxGate).toLowerCase()}, both read, never written, by this tool.`);
notes.push('# Today-gate: the switch runs on the number Profile.Rx.Resolve hands it, so a row is judged on its raw wire unless');
notes.push('# the shipped gate and list resolve that wire, which today_rx_basis says per row. A "MISDISPATCH_TODAY" row is');
notes.push('# a real handler executed for a packet the client did not ask for; an "APPROVED_RX_TODAY" row means the resolve');
notes.push('# put the frame on the handler its own descriptor names, which is the activation working rather than a hazard.');
notes.push('# Candidate-gate: after_rx_* columns assume ONLY the pairs in CANDIDATE_RX are approved. Anything else keeps its today-value.');
notes.push(`# Accounting: ${answeredToday} answered-today(identity) + ${approvedToday} answered-through-an-approved-pair + ${misToday} misdispatch + ${ignoredToday} ignored = ${totalWires} observed wires;`);
notes.push(`# the candidate set moves ${reachAfter} wire(s) onto a cased handler, leaves ${stillIgnored} still ignored, and leaves`);
notes.push(`# ${stillMisdispatched} misdispatching (${rows.filter(r => r.after_rx_outcome === 'UNCHANGED_MISDISPATCH_TODAY').map(r => r.raw_wire).join(', ')}).`);
notes.push(`# Unresolved candidate claim(s): ${unresolvedCandidates.length ? unresolvedCandidates.join(', ') : 'none'}. A claim the 735-entry manifest cannot`);
notes.push('# produce IS activatable at runtime (the resolvers read the approval lists, not the manifest) and the table generator carries');
notes.push('# it: Increment 22 dry-run scenario S1 seeds 858->653 among the six RX pairs, the regeneration exits 0 with all six intact');
notes.push('# and one NOTE line about manifest membership. That note is a warning, not a refusal - only a pair outside ushort, a key');
notes.push('# approved twice, or a chain is refused (S2/S5/S6). So keeping this claim costs a permanent warning at regeneration and');
notes.push('# the burden falls on the decision packet to justify it from the cross-name route evidence, not on the toolchain.');
notes.push(`# The >=${REJECT_GE} guard is evaluated per row from the observed wire, not asserted once; the largest raw wire anywhere in the`);
notes.push(`# manifest is ${maxManifestRaw}, so that reject is not a Lobby-path blocker and appears here only as a reason code when true.`);
notes.push('# reply_walk / reply_packets trace the case body into its handlers with a bounded walk (depth 3, visited set; a');
notes.push('# fall-through group of `case` labels shares the body under its last label, and only receiver-qualified calls,');
notes.push('# ClientConnection own-methods and globally-unique lowercase bare names are followed). A reply class is then');
notes.push('# resolved to the opcode stamped inside ITS OWN class body (packet files hold several classes) and TX-resolved');
notes.push('# against CANDIDATE_TX. reply_packets therefore always describes the CANDIDATE world, even on a');
notes.push('# row whose RX pair is not a candidate — on those rows it shows what today\'s misdispatch would start sending on a new wire.');
notes.push('# "TX_NOT_APPROVED" is the honest label for a reply whose wire number is still the logical number,');
notes.push('# "PACKED(N)/TX-BYPASS" for a packed-ack shim that writes a caller-supplied number straight into the');
notes.push('# opcode slot (the TX table is never consulted, so activating a mapping cannot change that reply), and');
notes.push('# "REPLY_NOT_PROVEN_BY_WALK" means the tool could not reach a SendAsync without guessing.');
notes.push('# prelogin_allow_today / prelogin_allow_after_rx judge the ClientConnection pre-login chain on the basis it uses: the');
notes.push('# RESOLVED number, alias-aware. A frame dropped there never reaches the dispatcher, which is why LIVE_MSG appears in the');
notes.push('# capture with no reply and a "Pre-login opcode 1761" warning beside it.');
notes.push('# Columns: reason_codes vocabulary is CANDIDATE_NOT_MANIFEST_DERIVABLE, CANDIDATE_CONFIRMED_BY_MANIFEST,');
notes.push('# CANDIDATE_LOGICAL_CONTRADICTS_MANIFEST, WIRE_NOT_IN_MANIFEST, RESHUFFLED, IDENTITY, MISDISPATCH_TODAY, APPROVED_RX_TODAY, NOT_A_CANDIDATE,');
notes.push('# REJECTED_BY_8192_GUARD, LOGICAL_HAS_ENUM_ALIASES, STILL_IGNORED_AFTER_RX, REPLY_NOT_PROVEN_BY_WALK, REPLY_TX_UNAPPROVED,');
notes.push('# REPLY_SERIALIZER_UNRESOLVED, CLEAN. Every one is emitted by the rules above, none is typed per row.');
notes.push('#');
notes.push('# This artifact is text-and-capture derived. It proves no Client behaviour; it states what the shipped code would decide.');

const out = notes.map(n => n + '\n').join('') + HEADERS.join('\t') + '\n'
  + rows.map(r => HEADERS.map(h => String(r[h])).join('\t')).join('\n') + '\n';
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, out);
console.log(`lobby-burst replay: ${totalWires} observed C->S wires x ${HEADERS.length} columns + ${notes.length} comment lines -> ${path.relative(ROOT, OUT)}`);
console.log(`  today: ${answeredToday} identity-answered, ${approvedToday} answered on an approved pair, ${misToday} misdispatch, ${ignoredToday} ignored`);
console.log(`  candidate set: ${reachAfter} reach a cased handler, ${stillIgnored} still ignored, ${stillMisdispatched} still misdispatching, unresolved claim(s): ${unresolvedCandidates.join(', ') || 'none'}`);
