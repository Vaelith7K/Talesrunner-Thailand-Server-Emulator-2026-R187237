'use strict';
/*
 * Task 13 Increment 13 - misdispatch hazard register generator (BLK-4).
 *
 * Read-only over the repository. For every reshuffled R187237 client wire it decides, from shipped
 * source alone, what the AgentServer dispatcher does with that number while the RX gate is closed,
 * and - for the wires that collide with a cased enum value - which unrelated handler therefore runs
 * on a body laid out for a different packet. One TSV row per colliding wire, so an activation
 * decision can be made per number instead of globally.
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
 *
 * It never runs the server or the client, never sends a packet, never reads a capture, never opens a
 * gate, and never modifies a source file. It writes only the TSV it is asked for.
 *
 * Usage: node tools/gen_misdispatch_hazard_register.js [outputTsv]
 */
const fs = require('fs');
const path = require('path');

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
{
  const regLines = readLines(P_LOGINREG);
  const text = regLines.join('\n');
  const re = /^[ \t]*Rx\(\s*(\d+)\s*,\s*(\d+)\s*,\s*"([^"]+)"[^\n]*?EvidenceClass\.(\w+)[^\n]*?BodyStatus\.(\w+)[^\n]*?CollisionStatus\.(\w+)/gm;
  let m;
  while ((m = re.exec(text)) !== null) {
    rxDescriptors.set(m[1] + ':' + m[2], { name: m[3], evidence: m[4], body: m[5], collision: m[6] });
  }
  // The descriptors do not pass a permission themselves: Rx() and Tx() helpers build every one of them and
  // hardcode it. Read the literal from the helper, so a shipped permission flip changes this register.
  const permOf = startRe => {
    const block = blockFrom(regLines, startRe);
    const p = /activationPermission:\s*(true|false)/.exec(block);
    if (!p) throw new Error('no activationPermission literal in ' + startRe);
    return p[1];
  };
  rxPermission = permOf(/ProtocolMappingDescriptor Rx\(/);
  txPermission = permOf(/ProtocolMappingDescriptor Tx\(/);
}

/* -- 7. what a case body actually does ------------------------------------- */

const ASSIGN = /\bCurrentAccount\.[A-Za-z0-9_.()\[\] ]+[ \t]*(?:[+\-*/&|^]|<<|>>)?=[ \t]*[^=]/;
function analyse(c, catching) {
  const target = c || catching;
  const code = target.body.replace(/\/\/[^\n]*/g, '');
  // A body that is only a delegation call answers nothing and writes nothing *here*: the reply and the
  // account effect live inside the handler class, one call frame away. See BODY_DELEGATES_TO_HANDLER_CLASS.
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
  };
}

/* -- 8. classify every manifest wire --------------------------------------- */

const MIS = 'MISDISPATCH', NN = 'NAMED_NOT_CASED', NA = 'NOT_AN_ENUM_MEMBER', ID = 'IDENTITY';
const counts = { [ID]: 0, [MIS]: 0, [NN]: 0, [NA]: 0 };
const rows = [];
for (const e of manifest) {
  if (e.raw === e.logical) { counts[ID]++; continue; }
  if (casedByValue.has(e.raw)) {
    counts[MIS]++;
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
    rows.push({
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
      permission: d ? rxPermission : '-',
      reasons: reasons.length ? reasons.join('|') : 'NONE',
    });
  } else if (enumByValue.has(e.raw)) {
    counts[NN]++;
  } else {
    counts[NA]++;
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
  ['activation_permission', 'the literal the shipped Rx() helper hardcodes into the descriptor for this pair, - when no descriptor exists'],
  ['reason_codes', 'machine-derived facts a per-number decision must weigh; not a recommendation'],
];
const REASON_VOCAB = [
  'TRUE_LOGICAL_NOT_CASED', 'PRELOGIN_GAINED_ON_ACTIVATION', 'PRELOGIN_LOST_ON_ACTIVATION',
  'TRUE_LOGICAL_IS_ALSO_A_CLIENT_WIRE', 'HIJACK_HANDLER_HAS_NO_MANIFEST_ROW',
  'ACK_SHIM_COVERS_TRUE_LOGICAL', 'LOBBY_SHIM_COVERS_TRUE_LOGICAL',
  'HANDLER_BRANCHES_AGAIN', 'HANDLER_BODY_FROM_FALLTHROUGH', 'BODY_DELEGATES_TO_HANDLER_CLASS',
  'CASED_IN_BOTH_SWITCHES', 'BODY_NOT_CONSUMED',
];

const out = [];
out.push('# Task 13 Increment 13 - misdispatch hazard register (BLK-4).');
out.push('# Generated by tools/gen_misdispatch_hazard_register.js; do not hand-edit. Regenerate: node tools/gen_misdispatch_hazard_register.js');
out.push(`# Inputs: ${P_ENUM} (${enumByName.size} named members, ${enumByValue.size} distinct values);`);
out.push(`#         ${P_MANIFEST} (${manifest.length} Entry rows: ${counts[ID]} identity + ${reshuffled} reshuffled);`);
out.push(`#         ${P_DISPATCH} (${dispatchSwitches.length} dispatch switches at lines ${dispatchSwitches.map(s => s.headerLine).join('/')}; ${caseLabels.length} case Opcodes.* labels between them, ${casedByValue.size} distinct cased values, ${emptyBodyCases.length} fall-through labels);`);
out.push(`#         pre-login guard ${P_DISPATCH}:${guardLine + 1} (${preLoginNames.length} names, ${preLoginWhitelist.size} distinct values);`);
out.push(`#         ${P_ACKSHIM} (${ackTableKeys.size} ReqOpcodeToAckOpcode keys + ${ackSpecialCases.size} opcode == tests = ${ackShimKeys.size} distinct), ${P_LOBBYSHIM} (${lobbyShimCases.size} distinct switch (serverOp) case values), ${P_LOGINREG} (${rxDescriptors.size} Rx descriptors).`);
out.push(`#         descriptor permissions are not typed here: the shipped Rx() helper hardcodes activationPermission:${rxPermission} into every Rx row (Tx() uses ${txPermission}), so no row of this register is approved.`);
out.push('# Category of every reshuffled manifest wire = what the shipped dispatcher does with it while EnableRxTranslation=false:');
out.push(`#   ${MIS} raw_wire equals a cased enum value, so an unrelated handler runs on it (${counts[MIS]}, the rows below);`);
out.push(`#   ${NN} raw_wire is some Opcodes value that no case label reaches, so default: answers it (${counts[NN]});`);
out.push(`#   ${NA} raw_wire is not an Opcodes value at all, so default: answers it (${counts[NA]}).`);
out.push(`# Arithmetic: ${manifest.length} = ${counts[ID]} identity + ${reshuffled} reshuffled; ${reshuffled} = ${counts[MIS]} + ${counts[NN]} + ${counts[NA]}.`);
out.push(`# reason_codes vocabulary (${REASON_VOCAB.length}): ${REASON_VOCAB.join(', ')}.`);
out.push(`# Evidence coverage of the ${counts[MIS]} hazards: ${rows.filter(r => r.evidence !== '-').length} of them appear in ${P_LOGINREG} as an Rx descriptor; ${rows.length - rows.filter(r => r.evidence !== '-').length} have no descriptor, and therefore no body status, no collision class and no permission on file for this direction.`);
out.push(`# What the hijacked case body does with the foreign frame: ${rows.filter(r => r.bodyClass === 'PARSES').length} PARSES it (wrong offsets), ${rows.filter(r => r.bodyClass === 'LENGTH_ONLY').length} read only its length, ${rows.filter(r => r.bodyClass === 'NO').length} leave it untouched; ${rows.filter(r => r.handler === '(no action: break)').length} are an explicit swallow, ${rows.filter(r => /^[A-Z][A-Za-z0-9_]*\.[A-Za-z0-9_]+$/.test(r.handler)).length} delegate to a handler class and ${rows.filter(r => r.handler.startsWith('(inline')).length} act inline.`);
out.push(`# reason_codes tally over the ${rows.length} rows: ${tally || '(none)'}`);
for (const [name, doc] of COLS) out.push(`# column ${name}: ${doc}`);
out.push('# Rows: one per MISDISPATCH wire, sorted by raw_wire ascending. Every field is read from the coordinate it names; nothing is hand-typed.');
out.push('# An unrelated handler running is a hazard claim; the register does not assert what the wrong handler does to game state, only what its body reads.');
out.push(`# Scope limit of that claim: ${rows.filter(r => /^[A-Z][A-Za-z0-9_]*\.[A-Za-z0-9_]+$/.test(r.handler)).length} of the ${counts[MIS]} hazards hand the frame to a handler class whose own body is one call frame deeper in files this generator does not read;`
  + ' those rows carry BODY_DELEGATES_TO_HANDLER_CLASS, which is a stated gap in the evidence, not a clean bill of health.');
out.push('# No gate, approval list, permission or descriptor was opened by generating this file; activation stays owner-gated (DG-01..DG-04).');
out.push(COLS.map(c => c[0]).join('\t'));
for (const r of rows) {
  out.push([
    r.raw, r.clientName, r.manifestSite, r.trueLogical, r.hijackName, r.hijackDeclared, r.caseSite,
    r.handler, r.bodyClass, r.replies, r.account, r.nested, r.logicalCased, r.logicalCaseSite,
    r.hijackLegitRaw, r.preLoginOff, r.preLoginOn, r.ackShim, r.lobbyShim, r.evidence, r.bodyStatus,
    r.collision, r.permission, r.reasons,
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
console.log(`wrote ${path.relative(ROOT, OUT)}`);
