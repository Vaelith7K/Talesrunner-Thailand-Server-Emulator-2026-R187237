// Task 12 Increment 7 — Part A: full audit of the Room-authored client-facing opcode surface.
// Supersedes the Increment 6 census, which only looked at RoomServer/RoomServer.Packet.Send and
// only at bare `WriteOP(eXxx)` tokens. This walks every RoomServer source file, classifies each
// opcode reference by the namespace it belongs to (client-facing copy vs Room-internal enums),
// traces each emitting serializer to its real destination, and writes an evidence matrix.
// Read-only. Usage: node tools/room_opcode_alignment_audit.js
const fs = require('fs');
const path = require('path');

const ROOT = process.cwd();
const ROOM_OPCODES = 'RoomServer/RoomServer.Structuring.Opcode/Opcodes.cs';
const AGENT_OPCODES = 'AgentServer/AgentServer.Structuring.Opcode/Opcodes.cs';
const ROOM_INTERNAL = 'RoomServer/RoomServer.Structuring.Opcode/RoomOpcodes.cs';
const AGENT_INTERNAL = 'AgentServer/AgentServer.Structuring.Opcode/RoomOpcodes.cs';
const WRAP_NS = 'RoomServer/TRCommon.Protocol/eRoomAgentProtocol.cs';
const WRAP_NS_AGENT = 'AgentServer/TRCommon.Protocol/eRoomAgentProtocol.cs';
const MANIFEST = 'AgentServer/AgentServer.Structuring.Opcode/R187237OpcodeTable.cs';
const CSV = 'csv/archive/R187237/trgame_unpacked_opcode.csv';
const OUT = 'reports/Task12/RoomOpcodeAlignmentMatrix.tsv';

function read(p) { return fs.readFileSync(path.join(ROOT, p), 'utf8'); }

// ---- enum parsing ---------------------------------------------------------------------------
// Members may be declared as `Name = 123,` on their own line. Negative/inline values are kept.
function parseEnum(text) {
  const members = [];
  const re = /^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(-?\d+)\s*,?\s*(\/\/.*)?$/gm;
  let m;
  while ((m = re.exec(text))) members.push({ name: m[1], value: parseInt(m[2], 10), line: text.slice(0, m.index).split('\n').length });
  const byName = new Map();
  const byValue = new Map();
  for (const e of members) {
    if (!byName.has(e.name)) byName.set(e.name, e);
    if (!byValue.has(e.value)) byValue.set(e.value, []);
    byValue.get(e.value).push(e.name);
  }
  return { members, byName, byValue };
}

const room = parseEnum(read(ROOM_OPCODES));
const agent = parseEnum(read(AGENT_OPCODES));
const roomInternal = parseEnum(read(ROOM_INTERNAL));
const wrap = parseEnum(read(WRAP_NS));

// ---- manifest (R187237 raw->logical, generated from the AGENT enum) --------------------------
const manifest = new Map();
{
  const re = /Entry\("([^"]+)",\s*(\d+),\s*(\d+)/g;
  let m;
  while ((m = re.exec(read(MANIFEST)))) manifest.set(m[1], { raw: parseInt(m[2], 10), logical: parseInt(m[3], 10) });
}
const manifestLogicalKeys = new Set();
for (const v of manifest.values()) manifestLogicalKeys.add(v.logical);

// ---- CSV: column 0 is the WIRE opcode, column 1 the name, column 2 a partial payload signature
const csv = new Map();
{
  const lines = read(CSV).split(/\r?\n/).slice(1);
  for (let i = 0; i < lines.length; i++) {
    const p = lines[i].split(',');
    if (p.length >= 2 && /^\d+$/.test(p[0].trim())) csv.set(parseInt(p[0].trim(), 10), { name: p[1].trim(), line: i + 2, signature: (p[2] || '').trim() });
  }
}

// ---- file walk ------------------------------------------------------------------------------
function walk(dir, out) {
  for (const entry of fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true })) {
    const rel = dir + '/' + entry.name;
    if (entry.isDirectory()) { if (!/bin|obj|packages/.test(rel)) walk(rel, out); }
    else if (entry.name.endsWith('.cs')) out.push(rel);
  }
  return out;
}
const roomFiles = walk('RoomServer', []);
const agentFiles = walk('AgentServer', []);

// ---- reference census -----------------------------------------------------------------------
// Every `<Qualifier>?(Opcodes|RoomOpcodes|eRoomAgentProtocol).<Name>` occurrence, tagged with the
// enclosing method/class so the matrix can state *where* a value is used.
function enclosing(text, index) {
  const before = text.slice(0, index).split('\n');
  let cls = '', meth = '';
  for (let i = before.length - 2; i >= 0; i--) {
    const l = before[i];
    if (!meth) {
      const mm = l.match(/^\s*(?:public|private|internal|protected)[\w\s]*?\s(?:\w+\s*\(|void\s+(\w+)\()/) || l.match(/^\s*(?:private|public|internal|protected)[^\n]*\b(\w+)\s*\([^)]*\)\s*$/);
      if (mm && mm[1]) meth = mm[1].replace(/\(.*$/, '');
    }
    if (!cls) {
      const cm = l.match(/(?:class|struct|enum)\s+(\w+)/);
      if (cm) cls = cm[1];
    }
    if (cls && meth) break;
  }
  return { cls, meth };
}

const refs = [];
for (const rel of roomFiles) {
  const text = read(rel);
  const re = /\b(?:(RoomServer\.)?Structuring\.Opcode\.)?(Opcodes|RoomOpcodes|eRoomAgentProtocol|eRoomProtocol)\.([A-Za-z_][A-Za-z0-9_]*)/g;
  let m;
  while ((m = re.exec(text))) {
    const line = text.slice(0, m.index).split('\n').length;
    const raw = text.split('\n')[line - 1].trim();
    refs.push({
      file: rel, line, qual: m[2], name: m[3], raw,
      kind: /WriteOP\(/.test(raw) ? 'EMIT' : (/^\s*case\b/.test(raw) ? 'READ_CASE' : (/==|!=/.test(raw) ? 'READ_CMP' : 'READ_OTHER')),
      ctx: enclosing(text, m.index)
    });
  }
  // bare numeric / unqualified WriteOP sites still matter for the census count
  const re2 = /WriteOP\(\s*([^)]*)\)/g;
  while ((m = re2.exec(text))) {
    if (/Opcodes\.|eRoom/.test(m[1])) continue;
    const line = text.slice(0, m.index).split('\n').length;
    refs.push({ file: rel, line, qual: '(numeric/other)', name: m[1].trim(), raw: text.split('\n')[line - 1].trim(), kind: 'EMIT_NUMERIC', ctx: enclosing(text, m.index) });
  }
}

const clientRefs = refs.filter(r => r.qual === 'Opcodes');
const emitSites = clientRefs.filter(r => r.kind === 'EMIT');
const readSites = clientRefs.filter(r => r.kind !== 'EMIT' && r.kind !== 'EMIT_NUMERIC');

// ---- producer → destination tracing ---------------------------------------------------------
// For each emitting serializer class, find `new <Class>(` constructions and the send call that
// carries the packet. Destination vocabulary is taken from RoomServer's own send primitives.
const SEND_PATTERNS = [
  ['CLIENT_VIA_ACCOUNT', /\b(\w+)(Account|acc|user|User|currentAccount)?\.SendAsync\s*\(/],
  ['CLIENT_VIA_BROADCAST', /\.BroadcastToAll(?:_Me|_Me)?\s*\(/],
  ['CLIENT_VIA_BROADCASTTOALL', /\.BroadcastToAll\s*\(/],
  ['AGENT_CONNECT_TELL', /AgentConnect\.Tell\s*\(/],
  ['INTERNAL_ROOM_FANOUT', /room\.BroadcastToAll\s*\(/],
  ['AGENT_INTERNAL', /BroadcastToAgent|ServerStatus\.To|ToRoomServer|AgentServer\.Tell/],
];

function destinationOf(emitClass, emitFile) {
  const constructions = [];
  for (const rel of roomFiles) {
    const text = read(rel);
    const lines = text.split('\n');
    const re = new RegExp('new\\s+' + emitClass + '\\s*\\(', 'g');
    let m;
    while ((m = re.exec(text))) {
      const line = text.slice(0, m.index).split('\n').length;
      const window = lines.slice(Math.max(0, line - 4), Math.min(lines.length, line + 4)).join('\n');
      constructions.push({ file: rel, line, window });
    }
  }
  // also: serializers invoked through RoomServer.Packet handle methods that call SendAsync directly
  const dests = new Set();
  for (const c of constructions) {
    if (/BroadcastToAll|BroadcastToAll_Me|BroadcastToAllMe/.test(c.window)) dests.add('ROOM_BROADCAST(client)');
    if (/\.SendAsync\s*\(/.test(c.window)) dests.add('ACCOUNT_SENDASYNC(client)');
    if (/AgentConnect\.Tell/.test(c.window)) dests.add('AGENT_TELL(client-bytes)');
    if (/BroadcastToAgent|ToRoomServer|ServerStatus\.To|\.Tell\s*\(/.test(c.window)) dests.add('INTERNAL_ACTOR');
    if (/RM_Packet|AG_TO_RM/.test(c.window)) dests.add('AGENT_ROOM_ENVELOPE');
  }
  if (constructions.length === 0) dests.add('NO_PRODUCER_FOUND(declared only)');
  return { dests: [...dests], constructions };
}

// ---- which primitive actually reaches the client? --------------------------------------------
// Account.SendAsync overloads in RoomServer are the client egress (they Tell the Agent connection
// actor with raw client bytes); Record them so the matrix does not have to guess.
function accountSendOverloads() {
  const p = 'RoomServer/RoomServer.Structuring/Account.cs';
  const text = read(p);
  const out = [];
  const lines = text.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(/public\s+void\s+(SendAsync|Send)\s*\(([^)]*)\)/);
    if (m) {
      const body = lines.slice(i, i + 14).join('\n');
      out.push({ line: i + 1, sig: m[2].trim(), reachesAgent: /AgentConnect\.Tell/.test(body) });
    }
  }
  return out;
}

// ---- matrix ---------------------------------------------------------------------------------
const names = new Set();
for (const r of emitSites) names.add(r.name);
for (const r of readSites) names.add(r.name);

const rows = [];
for (const name of [...names].sort()) {
  const r = room.byName.get(name);
  const a = agent.byName.get(name);
  const es = emitSites.filter(x => x.name === name);
  const rs = readSites.filter(x => x.name === name);
  const emitClasses = [...new Set(es.map(x => x.ctx.cls).filter(Boolean))];
  const destInfo = emitClasses.length ? destinationOf(emitClasses[0], es[0].file) : { dests: [], constructions: [] };
  const allDest = new Set(destInfo.dests);
  for (const cls of emitClasses.slice(1)) for (const d of destinationOf(cls).dests) allDest.add(d);

  const roomDup = r ? (room.byValue.get(r.value) || []).filter(n => n !== name) : [];
  const agentDup = a ? (agent.byValue.get(a.value) || []).filter(n => n !== name) : [];
  // an alignment is value-collision-prone if the Agent value is already taken by another Room name
  const targetTakenBy = a ? (room.byValue.get(a.value) || []).filter(n => n !== name) : [];

  const mf = manifest.get(name);
  let verdict;
  if (!r) verdict = 'NOT-IN-ROOM-ENUM';
  else if (!a) verdict = 'NOT-IN-AGENT-ENUM(room-only symbol)';
  else if (r.value === a.value) verdict = 'MATCH';
  else if (targetTakenBy.length) verdict = 'CONFLICT_VALUE_COLLISION_ON_ALIGN';
  else if (rs.length) verdict = 'CONFLICT_ALSO_USED_ON_READ_SIDE';
  else verdict = 'ALIGN_CANDIDATE';

  rows.push({
    Symbol: name,
    RoomValue: r ? r.value : '',
    AgentValue: a ? a.value : '',
    Equal: r && a ? (r.value === a.value ? 'yes' : 'NO') : '',
    RoomEnumLine: r ? r.line : '',
    AgentEnumLine: a ? a.line : '',
    RoomDupValues: roomDup.join('|'),
    TargetTakenBy: targetTakenBy.join('|'),
    EmitSites: es.map(x => x.file + ':' + x.line).join('|'),
    EmitClasses: emitClasses.join('|'),
    ReadSites: rs.map(x => x.file + ':' + x.line).join('|'),
    Destination: [...allDest].join('|'),
    ClientFacing: allDest.size && [...allDest].every(d => /client/i.test(d)) ? 'yes'
      : (rs.length ? 'both(read)' : (allDest.size ? 'mixed' : (es.length ? 'unknown' : 'read-only'))),
    ManifestRaw: mf ? mf.raw : '',
    ManifestLogical: mf ? mf.logical : '',
    CsvNameAtRoom: r && csv.get(r.value) ? csv.get(r.value).name + '@csv:' + csv.get(r.value).line : (r ? '<no CSV row>' : ''),
    CsvNameAtAgent: a && csv.get(a.value) ? csv.get(a.value).name + '@csv:' + csv.get(a.value).line : (a ? '<no CSV row>' : ''),
    Verdict: verdict,
    EvidenceClass: verdict === 'MATCH' ? 'SOURCE_VERIFIED'
      : (verdict === 'ALIGN_CANDIDATE' ? 'SOURCE_VERIFIED(divergence)' : 'CONFLICT')
  });
}

// ---- declared divergence census (all shared names, used or not) ------------------------------
// The emitted set above only covers symbols RoomServer actually references. Room keeps a *stale
// copy* of the client enum, so members nobody emits can still mislead a future change; report them.
const declared = [];
for (const name of [...room.byName.keys()].sort()) {
  if (!agent.byName.has(name)) continue;
  const r = room.byName.get(name), a = agent.byName.get(name);
  if (r.value === a.value) continue;
  const touched = rows.find(x => x.Symbol === name);
  const targetTakenBy = (room.byValue.get(a.value) || []).filter(n => n !== name);
  declared.push({
    Symbol: name, RoomValue: r.value, AgentValue: a.value,
    RoomEnumLine: r.line, AgentEnumLine: a.line,
    LiveProducer: touched ? (touched.EmitSites || 'none') : 'none',
    ReadUse: touched ? (touched.ReadSites || 'none') : 'none',
    TargetTakenBy: targetTakenBy.join('|'),
    Manifest: manifest.has(name) ? manifest.get(name).raw + '->' + manifest.get(name).logical : 'ABSENT',
    CsvAtRoom: csv.has(r.value) ? csv.get(r.value).name + '@csv:' + csv.get(r.value).line : '<no CSV row>',
    CsvAtAgent: csv.has(a.value) ? csv.get(a.value).name + '@csv:' + csv.get(a.value).line : '<no CSV row>',
    Verdict: touched ? 'CONFLICT_LIVE_EMITTER' : (targetTakenBy.length ? 'CONFLICT_VALUE_COLLISION_ON_ALIGN' : 'ALIGN_CANDIDATE_DECLARED_ONLY')
  });
}

const dupRoom = [...room.byValue.entries()].filter(([, ns]) => ns.length > 1);
const dupAgent = [...agent.byValue.entries()].filter(([, ns]) => ns.length > 1);

// ---- internal namespace snapshot (must not change) ------------------------------------------
// These four files are the internal protocol surface. They are snapshotted (member count, value
// multiset, sha1 of the file) so Increment 7 can prove nothing internal moved.
const crypto = require('crypto');
function snap(p) {
  const t = read(p);
  const e = parseEnum(t);
  return {
    file: p,
    sha1: crypto.createHash('sha1').update(t).digest('hex'),
    members: e.members.length,
    max: e.members.length ? Math.max(...e.members.map(x => x.value)) : null,
    values: e.members.map(x => x.name + '=' + x.value).sort().join(',')
  };
}
const internalSnapshot = {
  roomOpcodesRoom: snap(ROOM_INTERNAL),
  roomOpcodesAgent: snap(AGENT_INTERNAL),
  wrapRoom: snap(WRAP_NS),
  wrapAgent: snap(WRAP_NS_AGENT),
  RMProtocolNote: 'compiled-only (NetMsg.dll): byte underlying, AG_TO_RM_TO_User=22, AG_TO_RM_TO_User_OnlyMe=38, max=39'
};
if (!fs.existsSync(path.join(ROOT, 'reports/Task12/RoomInternalNamespaceSnapshot.json'))) {
  fs.writeFileSync(path.join(ROOT, 'reports/Task12/RoomInternalNamespaceSnapshot.json'), JSON.stringify(internalSnapshot, null, 2) + '\n', 'utf8');
} else {
  const prev = JSON.parse(read('reports/Task12/RoomInternalNamespaceSnapshot.json'));
  for (const k of Object.keys(internalSnapshot)) {
    if (prev[k] && internalSnapshot[k].sha1 !== prev[k].sha1) console.log('INTERNAL NAMESPACE CHANGED: ' + k);
  }
}

// ---- output ---------------------------------------------------------------------------------
fs.mkdirSync(path.dirname(path.join(ROOT, OUT)), { recursive: true });
const cols = Object.keys(rows[0]);
fs.writeFileSync(path.join(ROOT, OUT), cols.join('\t') + '\n' + rows.map(r => cols.map(c => String(r[c]).replace(/[\t\n]/g, ' ')).join('\t')).join('\n') + '\n', 'utf8');

const summary = {
  roomEnumMembers: room.members.length,
  agentEnumMembers: agent.members.length,
  roomNamesNotInAgent: [...room.byName.keys()].filter(n => !agent.byName.has(n)).length,
  agentNamesNotInRoom: [...agent.byName.keys()].filter(n => !room.byName.has(n)).length,
  allClientOpcodesRefsInRoomServer: clientRefs.length,
  emitSitesClientOpcodes: emitSites.length,
  readSitesClientOpcodes: readSites.length,
  numericWriteOpSites: refs.filter(r => r.kind === 'EMIT_NUMERIC').length,
  internalEnumWriteOpSites: refs.filter(r => r.qual === 'RoomOpcodes').length,
  distinctClientSymbolsTouched: names.size,
  verdicts: rows.reduce((a, r) => (a[r.Verdict] = (a[r.Verdict] || 0) + 1, a), {}),
  accountSendOverloads: accountSendOverloads(),
  internalSnapshot
};
console.log(JSON.stringify(summary, null, 2));

console.log('\nNON-MATCH ROWS:');
for (const r of rows.filter(x => x.Equal === 'NO')) {
  console.log('  ' + r.Symbol + ': Room=' + r.RoomValue + ' Agent=' + r.AgentValue
    + ' | emit=' + (r.EmitSites || 'none') + ' | read=' + (r.ReadSites || 'none')
    + ' | dest=' + (r.Destination || 'none') + ' | targetTakenBy=' + (r.TargetTakenBy || '-')
    + ' | manifest=' + (r.ManifestRaw ? r.ManifestRaw + '->' + r.ManifestLogical : 'ABSENT')
    + ' | csvRoom=' + r.CsvNameAtRoom + ' | csvAgent=' + r.CsvNameAtAgent + ' | ' + r.Verdict);
}
console.log('\nSYMBOLS WITH READ-SIDE USE (never auto-align):');
for (const r of rows.filter(x => x.ReadSites)) console.log('  ' + r.Symbol + ' -> ' + r.ReadSites);
console.log('\nSYMBOLS ABSENT FROM THE R187237 MANIFEST ENTIRELY:');
for (const r of rows.filter(x => !x.ManifestRaw && x.AgentValue !== '')) console.log('  ' + r.Symbol + ' Agent=' + r.AgentValue);
console.log('\nDECLARED DIVERGENCES ACROSS THE SHARED CLIENT NAMESPACE (used or not): ' + declared.length);
for (const d of declared) {
  console.log('  ' + d.Symbol + ': Room=' + d.RoomValue + ' (Opcodes.cs:' + d.RoomEnumLine + ') Agent=' + d.AgentValue
    + ' (Opcodes.cs:' + d.AgentEnumLine + ')'
    + ' | live emit=' + d.LiveProducer + ' | read=' + d.ReadUse
    + ' | targetTakenBy=' + (d.TargetTakenBy || '-') + ' | manifest=' + d.Manifest
    + ' | csvRoom=' + d.CsvAtRoom + ' | csvAgent=' + d.CsvAtAgent + ' | ' + d.Verdict);
}
console.log('\nDuplicate VALUES inside Room client copy: ' + dupRoom.length
  + ' | inside Agent canonical copy: ' + dupAgent.length);
for (const [v, ns] of dupRoom.slice(0, 12)) console.log('  Room value ' + v + ' = ' + ns.join(', '));
console.log('\nRoom-only symbols (invented in the Room copy): '
  + [...room.byName.keys()].filter(n => !agent.byName.has(n)).length
  + ' | Agent canonical members missing from the Room copy: '
  + [...agent.byName.keys()].filter(n => !room.byName.has(n)).length);
console.log('\nMatrix written to ' + OUT + ' (' + rows.length + ' rows)');
fs.writeFileSync(path.join(ROOT, 'reports/Task12/RoomDeclaredDivergenceCensus.tsv'),
  Object.keys(declared[0] || { Symbol: '' }).join('\t') + '\n'
  + declared.map(d => Object.values(d).join('\t')).join('\n') + '\n', 'utf8');
