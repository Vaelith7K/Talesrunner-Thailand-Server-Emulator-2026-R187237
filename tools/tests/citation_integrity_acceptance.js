'use strict';
/*
 * Task 12 Increment 9G — citation integrity acceptance suite.
 *
 * Reads only: AgentServer/AgentServer.Structuring.Opcode/LoginPathRegister.cs, the repository files its
 * EvidenceRef strings cite, the local capture logs under bin/Logs/Agent/, and the shipped activation state
 * (Conf.cs, R187237OpcodeTable.cs) as read through tools/approved_activation_set.js. It never runs the Client
 * or Server, never logs in, never sends a packet, never generates a capture, never touches the database and
 * never writes into the repository.
 *
 * Sections A-H map onto increment 9G section 6:
 *   A all 28 descriptors still exist           B every citation names an existing repository file
 *   C every cited line range is in bounds      D the six repaired citations land on real dispatch cases
 *   E the 1004->429 explanation is accurate    F every "no S->C capture" row stays uncapture-claimed
 *   G no basename-only ref can resolve to another project
 *   H the shipped state equals the owner's authorization, at the cited line coordinates
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '../..');
const REG_REL = 'AgentServer/AgentServer.Structuring.Opcode/LoginPathRegister.cs';
// CITATION_REGISTER lets the suite be aimed at a copy of the register for a negative control; the cited
// files are always resolved from the real repository root.
const REG = process.env.CITATION_REGISTER ? path.resolve(process.env.CITATION_REGISTER) : path.join(ROOT, REG_REL);
const text = fs.readFileSync(REG, 'utf8');

let pass = 0; const fails = [];
function check(id, ok, detail) {
  if (ok) { pass++; console.log('  PASS ' + id + (detail ? '  ' + detail : '')); }
  else { fails.push(id + ': ' + detail); console.log('  FAIL ' + id + '  ' + detail); }
}
function section(t) { console.log('\n=== ' + t); }
function read(rel) { return fs.readFileSync(path.join(ROOT, rel), 'latin1').split(/\r?\n/); }

// ---- register parsing -------------------------------------------------------
const DESCT = /\t(Rx|Tx)\(\s*(\d+)\s*,\s*(\d+)\s*,\s*"([^"]*)"\s*,\s*"((?:[^"\\]|\\.)*)"\s*,\s*EvidenceClass\.(\w+)\s*,\s*BodyStatus\.(\w+)\s*,\s*CollisionStatus\.(\w+)/g;
const rows = [];
let m;
while ((m = DESCT.exec(text))) {
  rows.push({ hook: m[1], raw: +m[2], logical: +m[3], name: m[4], ref: m[5], ev: m[6], body: m[7], coll: m[8] });
}
// Every ref token that names a .cs source, with its optional :line / :a-b range.
const CSTOK = /([A-Za-z0-9_.\-]+(?:\/[A-Za-z0-9_.\-]+)*\.cs)(?::(\d+)(?:-(\d+))?)?/g;
function csTokens(ref) {
  const out = []; let t; CSTOK.lastIndex = 0;
  while ((t = CSTOK.exec(ref))) out.push({ path: t[1], lo: t[2] ? +t[2] : 0, hi: t[3] ? +t[3] : (t[2] ? +t[2] : 0) });
  return out;
}

// ---- repo file index (for basename-collision analysis) ----------------------
const repoCs = [];
(function walk(dir, depth) {
  if (depth > 9) return;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (['obj', '.git', '.vs', 'bin', 'node_modules'].includes(e.name)) continue;
    const f = path.join(dir, e.name);
    if (e.isDirectory()) walk(f, depth + 1);
    else if (e.name.endsWith('.cs')) repoCs.push(path.relative(ROOT, f).replace(/\\/g, '/'));
  }
})(ROOT, 0);
const byBase = new Map();
for (const f of repoCs) {
  const b = f.split('/').pop();
  if (!byBase.has(b)) byBase.set(b, []);
  byBase.get(b).push(f);
}

// ===================== A. descriptor population ==============================
// 28 rows through Increment 24; Increment 25 registered the one request the first live session captured
// (Rx 1456->345) and the reply its handler emits (Tx 1544->1071), so the population is 30. The count is
// asserted because every other section walks this list: a row silently lost would shrink it.
section('A. all 30 register descriptors still exist');
const RX = rows.filter(r => r.hook === 'Rx'), TX = rows.filter(r => r.hook === 'Tx');
check('A1', rows.length === 30, 'descriptors = ' + rows.length + ' (expect 30)');
check('A2', RX.length === 22 && TX.length === 8, 'Rx=' + RX.length + ' Tx=' + TX.length + ' (expect 22/8)');
const keys = rows.map(r => r.hook + '|' + r.raw);
check('A3', new Set(keys).size === keys.length, 'descriptor keys (hook,raw) unique: ' + keys.length);
for (const [raw, logical, name] of [[1800, 1203, 'eServer_GET_AVATAR_REQ'], [858, 653, 'eServer_GAME_OPTION_GET_REQ=>eServer_GetGameOption'],
  [1761, 1129, 'eServer_LIVE_MSG'], [217, 716, 'eServer_GET_SERVER_TIME_REQ'], [1004, 429, 'eServer_GAME_OPTION_SET_REQ'],
  [780, 1764, 'eServer_LOG_OUT_REQ'], [2306, 2306, 'eServer_UDP_STATISTICS_NOTIFY'],
  [1456, 345, 'eServer_SELECT_START_CHARACTER_REQ']]) {
  const r = rows.find(x => x.raw === raw && x.logical === logical && x.name === name);
  check('A4 ' + raw + '->' + logical, !!r, r ? 'present' : 'missing descriptor');
}
for (const [raw, logical, name] of [[71, 1555, 'eServer_GET_AVATAR_ACK'], [914, 71, 'eServer_Divination_CHECK_FREE_ASK'],
  [377, 815, 'eServer_GAME_OPTION_GET_ACK'], [1544, 1071, 'eServer_SELECT_START_CHARACTER_ACK']]) {
  const r = TX.find(x => x.raw === raw && x.logical === logical && x.name === name);
  check('A5 Tx ' + raw + '->' + logical, !!r, r ? 'present' : 'missing descriptor');
}

// ===================== B. citations name real files ==========================
section('B. every citation resolves to the intended project and file');
const allTokens = [];
for (const r of rows) for (const t of csTokens(r.ref)) allTokens.push({ r, t });
check('B1', allTokens.length >= 40, 'repository .cs citations parsed = ' + allTokens.length);
const missing = allTokens.filter(x => !fs.existsSync(path.join(ROOT, x.t.path)));
check('B2', missing.length === 0, missing.length ? 'unresolved: ' + [...new Set(missing.map(x => x.t.path))].join(', ')
  : 'all ' + allTokens.length + ' .cs citations exist on disk');
const notAgent = allTokens.filter(x => !x.t.path.startsWith('AgentServer/'));
check('B3', notAgent.length === 0, notAgent.length ? 'non-AgentServer path cited: ' + [...new Set(notAgent.map(x => x.t.path))].join(', ')
  : 'all .cs citations live under AgentServer/');
check('B4', /public const string Process = "AgentServer";/.test(text), 'register declares Process = "AgentServer"');

// ===================== C. line ranges in bounds ==============================
section('C. every cited line range is inside the target file');
const lineCache = new Map();
function linesOf(p) { if (!lineCache.has(p)) lineCache.set(p, read(p)); return lineCache.get(p); }
const oob = [];
for (const { r, t } of allTokens) {
  if (!fs.existsSync(path.join(ROOT, t.path))) continue;
  const n = linesOf(t.path).length;
  if (t.hi > n || (t.lo && t.lo < 1) || (t.lo && t.hi < t.lo)) oob.push(r.name + ' ' + t.path + ':' + t.lo + '-' + t.hi + ' (file has ' + n + ')');
}
check('C1', oob.length === 0, oob.length ? oob.join('; ') : 'all .cs ranges in bounds');
// capture logs (untracked local artifacts, documented in the register legend)
const LOGS = { 'opcodes_seen.tsv': 'bin/Logs/Agent/opcodes_seen.tsv', 'protocol_dump.tsv': 'bin/Logs/Agent/protocol_dump.tsv' };
const logBad = [];
for (const r of rows) {
  for (const mm of r.ref.matchAll(/(opcodes_seen|protocol_dump)\.tsv:(\d+)(?:-(\d+))?/g)) {
    const rel = LOGS[mm[1] + '.tsv'];
    if (!fs.existsSync(path.join(ROOT, rel))) { logBad.push(rel + ' missing'); continue; }
    const hi = +(mm[3] || mm[2]);
    if (hi > linesOf(rel).length) logBad.push(r.name + ' ' + mm[0] + ' > ' + linesOf(rel).length);
  }
}
check('C2', logBad.length === 0, logBad.length ? logBad.join('; ') : 'capture-log line refs in bounds (bin/Logs/Agent, gitignored)');
const CSV = 'csv/trgame_unpacked_opcode.csv';
const csvBad = [];
for (const r of rows) for (const mm of r.ref.matchAll(/csv:(\d+)/g)) {
  if (+mm[1] > linesOf(CSV).length) csvBad.push(r.name + ' csv:' + mm[1]);
}
check('C3', csvBad.length === 0, csvBad.length ? csvBad.join('; ') : 'csv: line refs in bounds of ' + CSV + ' (' + linesOf(CSV).length + ' lines)');

// ===================== D. the six repaired citations =========================
section('D. the six corrected ClientConnection citations land on real dispatch cases and handler calls');
const CC = 'AgentServer/AgentServer.Network.Connection/ClientConnection.cs';
const REPAIRS = [
  // Coordinates are the post-Increment-9I positions: the RX/TX call-site edits add twelve lines above
  // case 506 in ClientConnection.cs, so every cited range in that file moved by exactly +12. Each one
  // is re-anchored on the content these checks demand (dispatch case + handler call), so the
  // assertion keeps the same strength at the coordinates that are now true.
  // Task 14.7 moved two of them again, twice: first the Shu dispatch case at
  // ClientConnection.cs:1004-1010 gained one line, then the same switch gained the three-line
  // default arm that logs an unarmed inner protocol. Everything cited below it — the LOG_OUT_REQ
  // range and the RX_1912 case the UDP_STATISTICS row cites — therefore sits four lines further
  // down than Increment 9I left it, while the five above stay where 9I put them.
  ['Rx 1800->1203', 585, 586, /case Opcodes\.eServer_GET_AVATAR_REQ:/, /ItemHandle\.Handle_GetCurrentAvatarInfo\(this, packetReader, b\);/],
  ['Rx 858->653', 518, 519, /case Opcodes\.eServer_GetGameOption:/, /LobbyHandle\.Handle_GetGameOption\(this, b\);/],
  ['Rx 1761->1129', 668, 673, /case Opcodes\.eServer_LIVE_MSG:/, /LastPingTime = Utility\.CurrentTimeMilliseconds\(\);/],
  ['Rx 217->716', 665, 666, /case Opcodes\.eServer_GET_SERVER_TIME_REQ:/, /LobbyHandle\.HandlePingTime\(this, 1, b\);/],
  ['Rx 1004->429', 521, 523, /case Opcodes\.eServer_GAME_OPTION_SET_REQ:/, /LobbyHandle\.Handle_SetGameOption\(this, packetReader, b\);/],
  ['Rx 780->1764', 1845, 1848, /case Opcodes\.eServer_LOG_OUT_REQ:/, /PackedLogout\(b, "LOG_OUT_REQ"\);/],
];
for (const [label, lo, hi, caseRe, callRe] of REPAIRS) {
  const raw = +label.match(/\d+/)[0];
  const row = rows.find(r => r.raw === raw);
  const toks = csTokens(row.ref);
  const cited = toks.find(t => t.path === CC) || toks.find(t => t.path.split('/').pop() === 'ClientConnection.cs');
  if (!cited) { check('D1 ' + label, false, 'row cites no ClientConnection.cs range at all'); continue; }
  const at = cited.path.includes('/') ? cited.path : CC;
  const src = linesOf(at);
  const range = src.slice(cited.lo - 1, cited.hi).join(' ');
  check('D1 ' + label, cited.path === CC && cited.lo === lo && cited.hi === hi,
    'cited ' + cited.path + ':' + cited.lo + '-' + cited.hi + ' (expect ' + CC + ':' + lo + '-' + hi + ')');
  check('D2 ' + label, caseRe.test(range), 'the CITED range contains the dispatch case');
  check('D3 ' + label, callRe.test(range), 'the CITED range contains the handler call / body effect');
}
check('D4', !/(ClientConnection\.cs:568-569|501-502|651-655|648-649|1824-1826)|ClientConnection\.cs:504;/.test(text),
  'none of the six stale ranges survives anywhere in the register');
// The coordinates that were correct until Increment 9I moved ClientConnection.cs are stale now.
check('D4b', !/ClientConnection\.cs:(573-574|506-507|656-661|653-654|509-511|509\/511|1829-1831|1828-1833)\b/.test(text),
  'none of the pre-9I coordinates survives anywhere in the register');
check('D4c', !/ClientConnection\.cs:(1841-1843|1840-1845|1842-1845|1846-1852)\b/.test(text),
  'none of the pre-Task-14.7 coordinates survives anywhere in the register');
// UDP_STATISTICS row must still cite a range that contains the RX_1912 case and must NOT claim a 2306 case exists
const udp = rows.find(r => r.raw === 2306);
const udpCc = csTokens(udp.ref).find(t => t.path === CC);
check('D5 Rx 2306->2306', !!udpCc && udpCc.path === CC && /case Opcodes\.eServer_RX_1912:/.test(
  udpCc ? linesOf(CC).slice(udpCc.lo - 1, udpCc.hi).join(' ') : ''),
  udpCc ? 'cited ' + udpCc.lo + '-' + udpCc.hi + ' contains the RX_1912 dispatch case' : 'row cites no full-path ClientConnection range');
check('D6', linesOf(CC).filter(l => /case Opcodes\.eServer_UDP_STATISTICS_NOTIFY:/.test(l)).length === 0,
  'no dispatch case for 2306 exists, so the Conflict classification stays correct');

// ===================== E. the 1004->429 explanation ==========================
section('E. the 1004->429 description is accurate');
const setRow = rows.find(r => r.raw === 1004);
check('E1', setRow.ev === 'CaptureConfirmed' && setRow.body === 'Unknown' && setRow.coll === 'WireCrossing',
  'classifications unchanged: ' + setRow.ev + '/' + setRow.body + '/' + setRow.coll);
check('E2', setRow.logical === 429 && setRow.name === 'eServer_GAME_OPTION_SET_REQ', 'mapping still 1004->429, not edited');
check('E3', !/handler never invoked/i.test(text), 'the false "handler never invoked" claim is gone');
const textLines = text.split(/\r?\n/);
const setRowIdx = textLines.findIndex(l => /^\t\t\tRx\(1004, 429,/.test(l));
const commentBlock = (() => {
  const o = [];
  for (let i = setRowIdx - 1; i >= 0 && /^\t*\/\//.test(textLines[i]); i--) o.unshift(textLines[i]);
  return o.join(' ');
})();
check('E4', /Handle_SetGameOption/.test(commentBlock) && /(521|523)/.test(commentBlock),
  'comment states the case at 521 invokes Handle_SetGameOption at 523');
check('E5', /EnableRxTranslation=false/.test(commentBlock) && /not translated/.test(commentBlock),
  'comment attributes the miss to RX translation being disabled, not to a missing handler');
check('E6', /body stays UNKNOWN/i.test(commentBlock) || /UNKNOWN until a full-body capture/i.test(commentBlock),
  'comment keeps the 734-byte body UNKNOWN pending a full-body capture');
check('E7', /Opcodes\.cs:662/.test(setRow.ref) && /eServer_GAME_OPTION_SET_REQ = 429,/.test(linesOf('AgentServer/AgentServer.Structuring.Opcode/Opcodes.cs')[661]),
  'Opcodes.cs:662 still declares logical 429 for that name');

// ===================== F. narrative refs preserved ===========================
// A row whose citation says "no S->C capture" is claiming that nothing was ever observed on the wire.
// Such a row may be SourceVerified (the emitter, the enum and the manifest all agree, which is what the
// Increment-25 SELECT_START_CHARACTER_ACK row has) but it may never carry a capture-derived class or a
// verified body, because there is no capture to verify it against. Both halves are asserted: the two
// rows this section was written for keep the exact classification they had, and the rule below is what
// stops a future row from sliding the claim.
section('F. the narrative "no S->C capture" references are intact');
const narr = rows.filter(r => /no S->C capture/.test(r.ref));
check('F1', narr.length === 3, 'rows carrying the narrative fragment = ' + narr.length + ' (expect 3)');
check('F2', narr.every(r => r.ev !== 'CaptureConfirmed' && r.body !== 'BodyVerified'),
  narr.map(r => r.raw + '->' + r.logical + '(' + r.ev + '/' + r.body + ')').join(', ')
  + ' — none claims a capture or a verified body');
const pinned = [['71|1555', 'NameMatched|Unknown'], ['377|815', 'NameMatched|Unknown']];
for (const [k, v] of pinned) {
  const r = narr.find(x => x.raw + '|' + x.logical === k);
  check('F2b ' + k, !!r && r.ev + '|' + r.body === v, r ? r.ev + '/' + r.body + ' (expect NameMatched/Unknown)' : 'row lost');
}
check('F3', narr.every(r => r.ref.split('no S->C capture')[1].match(/\.cs|\.tsv|csv:\d/) === null),
  'the narrative clause ends the ref and cites no file, so it was not turned into a fabricated citation');

// ===================== G. no cross-project basename resolution ===============
section('G. no citation can silently resolve to a different project');
const bare = allTokens.filter(x => x.t.path.includes('/') === false);
check('G1', bare.length === 0, bare.length ? 'basename-only .cs citations remain: ' + bare.map(x => x.t.path + ':' + x.t.lo).slice(0, 12).join(', ')
  : 'every .cs citation is a repository-relative path');
const ambiguousNow = allTokens.filter(x => (byBase.get(x.t.path.split('/').pop()) || []).length > 1 && !x.t.path.includes('/'));
check('G2', ambiguousNow.length === 0, ambiguousNow.length ? ambiguousNow.map(x => x.t.path).join(', ') : 'no cited basename resolves ambiguously');
const dupBases = [...byBase.entries()].filter(([, v]) => v.length > 1);
const citedDups = dupBases.filter(([b]) => allTokens.some(x => x.t.path.split('/').pop() === b));
console.log('  INFO colliding .cs basenames in repo = ' + dupBases.length + ', of which cited by the register = ' +
  citedDups.map(([b, v]) => b + ' x' + v.length).join(', '));
for (const b of ['Opcodes.cs', 'ClientConnection.cs', 'ItemHandle.cs', 'LobbyHandle.cs', 'LoginCheck.cs', 'LoginUserInfo.cs']) {
  const cited = allTokens.filter(x => x.t.path.split('/').pop() === b);
  check('G3 ' + b, cited.length > 0 && cited.every(x => x.t.path.startsWith('AgentServer/')),
    (cited.length ? new Set(cited.map(x => x.t.path)).size : 0) + ' distinct path(s) cited: ' + [...new Set(cited.map(x => x.t.path))].join(', '));
}
// prefixed labels that were never valid repository paths must be gone
const fakePrefix = /(?:^|[;(\s])(?:Send|Holders|Packet)\/[A-Za-z0-9_.\-]+\.cs/.test(text);
check('G4', !fakePrefix, 'no bare Send/ , Holders/ or Packet/ module-label prefix survives');

// ===================== H. the shipped state against the authorization ========
section('H. the shipped activation state is the authorized state, at the cited coordinates');
// Increment 9G wrote this section while the build was dormant, so emptiness was the proof. Since Increment 24
// the same guard has to be read against the owner's decision, and the decision lives in exactly one file:
// comparing the tree with a `true` typed in here would be a tautology, so the expected state is imported from
// tools/approved_activation_set.js. The line coordinates stay pinned because the reports cite them.
const authorization = require('../approved_activation_set.js');
const shipped = authorization.readStateIn(ROOT);
const conf = read('AgentServer/AgentServer/Conf.cs');
const confRx = conf.findIndex(l => /public static bool EnableRxTranslation = (true|false);/.test(l));
const confTx = conf.findIndex(l => /public static bool EnableTxTranslation = (true|false);/.test(l));
check('H1', confRx === 211 && shipped.rxGate === authorization.GATES.rx,
  'Conf.cs:' + (confRx + 1) + ' ' + (conf[confRx] || '').trim() + ' vs authorized rx gate ' + authorization.GATES.rx);
check('H2', confTx === 222 && shipped.txGate === authorization.GATES.tx,
  'Conf.cs:' + (confTx + 1) + ' ' + (conf[confTx] || '').trim() + ' vs authorized tx gate ' + authorization.GATES.tx);
const tbl = read('AgentServer/AgentServer.Structuring.Opcode/R187237OpcodeTable.cs');
const appRx = tbl.findIndex(l => /ApprovedRxEntries/.test(l));
const appTx = tbl.findIndex(l => /ApprovedTxEntries/.test(l));
check('H3', appRx === 769 && authorization.sameSet(shipped.rxPairs, authorization.APPROVED_RX),
  'ApprovedRxEntries at line ' + (appRx + 1) + ' is exactly the authorized RX set ['
  + shipped.rxPairs.map(p => p.key + '->' + p.value).join(', ') + ']');
check('H4', appTx === 776 && authorization.sameSet(shipped.txPairs, authorization.APPROVED_TX),
  'ApprovedTxEntries at line ' + (appTx + 1) + ' is exactly the authorized TX set ['
  + shipped.txPairs.map(p => p.key + '->' + p.value).join(', ') + ']');
const entryCount = tbl.filter(l => /new Entry\(/.test(l)).length;
check('H5', entryCount === 735, 'R187237OpcodeTable entries = ' + entryCount + ' (expect 735)');
check('H6', (text.match(/activationPermission: IsOwnerApproved\(ProtocolDirection\.Rx/g) || []).length === 1
    && (text.match(/activationPermission: IsOwnerApproved\(ProtocolDirection\.Tx/g) || []).length === 1
    && !/activationPermission:\s*(?:true|false)/.test(text),
  'both helpers derive permission from IsOwnerApproved and no descriptor states it by literal');
const granted = authorization.descriptorRows(text)
  .filter(r => (r.direction === 'Rx' ? shipped.permitted.rx : shipped.permitted.tx)
    .some(p => p.raw === r.raw && p.logical === r.logical))
  .map(d => d.direction + ':' + d.raw + ':' + d.logical).sort();
const wantGranted = authorization.PERMITTED_DESCRIPTORS
  .map(d => d.direction + ':' + d.raw + ':' + d.logical).sort();
check('H7', shipped.permitted.present && granted.length === wantGranted.length
    && granted.every((v, i) => v === wantGranted[i]),
  'the descriptors holding activation permission are the authorized pairs: got [' + granted.join(', ')
  + '] authorized [' + wantGranted.join(', ') + ']');
const factoryUsers = repoCs.filter(f => /ActivationFactory/.test(fs.readFileSync(path.join(ROOT, f), 'latin1')));
const productionCallSites = factoryUsers.filter(f =>
  !f.startsWith('tools/') && !f.startsWith('AgentServer/AgentServer.Structuring.Opcode/'));
check('H8', productionCallSites.length === 0,
  'ActivationFactory references: ' + factoryUsers.join(', ') + ' | production call sites = ' + productionCallSites.length);

// ===================== report ================================================
console.log('\n--------------------------------------------------');
console.log('Citation integrity: ' + pass + ' passed, ' + fails.length + ' failed');
if (fails.length) { console.log('\nFAILURES:\n  ' + fails.join('\n  ')); process.exit(1); }
console.log('OK - all section A-H checks passed. No runtime behavior, mapping, activation policy or production configuration was touched.');
