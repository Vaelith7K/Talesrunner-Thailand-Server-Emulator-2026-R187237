// Task 12 Increment 6 — offline audit of the Room-authored client-facing opcode surface.
// Why: RoomServer's serializers write client packets, but the Agent's TX hook translates them
// using an Agent-logical-keyed map, and RoomServer keeps its own copy of the Opcodes enum.
// This script reports, per name: the Room enum value, the Agent enum value, and whether the
// R187237 manifest (generated from the Agent enum) can reach it at all.
// Read-only. Usage: node tools/room_authored_opcode_audit.js
const fs = require('fs');
const path = require('path');

function enumValues(p) {
  const text = fs.readFileSync(p, 'utf8');
  const out = {};
  const re = /([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(-?\d+)\s*(,|$)/gm;
  let m;
  while ((m = re.exec(text))) if (!(m[1] in out)) out[m[1]] = parseInt(m[2], 10);
  return out;
}

const agent = enumValues('AgentServer/AgentServer.Structuring.Opcode/Opcodes.cs');
const room = enumValues('RoomServer/RoomServer.Structuring.Opcode/Opcodes.cs');
const manifestText = fs.readFileSync('AgentServer/AgentServer.Structuring.Opcode/R187237OpcodeTable.cs', 'utf8');
const manifestLogical = new Set();
const manifestNames = new Map();
{
  const re = /Entry\("([^"]+)",\s*(\d+),\s*(\d+)/g;
  let m;
  while ((m = re.exec(manifestText))) { manifestLogical.add(parseInt(m[3], 10)); manifestNames.set(m[1], { raw: parseInt(m[2], 10), logical: parseInt(m[3], 10) }); }
}
const csv = new Map();
{
  const lines = fs.readFileSync('csv/archive/R187237/trgame_unpacked_opcode.csv', 'utf8').split(/\r?\n/).slice(1);
  for (const line of lines) { const p = line.split(','); if (p.length >= 2 && /^\d+$/.test(p[0].trim())) csv.set(parseInt(p[0], 10), p[1].trim()); }
}

const dir = 'RoomServer/RoomServer.Packet.Send';
const uses = new Map();
let sites = 0;
for (const f of fs.readdirSync(dir)) {
  if (!f.endsWith('.cs')) continue;
  const text = fs.readFileSync(path.join(dir, f), 'utf8');
  const re = /WriteOP\(\s*(?:Opcodes\.)?(e[A-Za-z0-9_]+)\s*\)/g;
  let m;
  while ((m = re.exec(text))) {
    sites++;
    if (!uses.has(m[1])) uses.set(m[1], []);
    uses.get(m[1]).push(f);
  }
}

console.log('Room-authored client-facing opcode names:', uses.size, '| WriteOP sites:', sites);
const divergent = [], unreachable = [];
for (const [name, files] of uses) {
  const r = room[name], a = agent[name];
  if (r === undefined) { console.log('NOT-IN-ROOM-ENUM', name, files.join(',')); continue; }
  if (a === undefined || a !== r) divergent.push({ name, r, a });
  if (a !== undefined && !manifestLogical.has(a)) unreachable.push({ name, r, a });
}
console.log('\nDIVERGENT (Room value != Agent value):', divergent.length);
const manifestKeys = new Set();
for (const [name, v] of manifestNames) manifestKeys.add(v.logical);
for (const d of divergent) {
  console.log('  ' + d.name + ': Room=' + d.r + (d.a === undefined ? ' Agent=<absent>' : ' Agent=' + d.a)
    + ' | Agent-logical reachable in manifest? ' + (d.a === undefined ? 'no (name has no Agent-side value)' : manifestLogical.has(d.a))
    + ' | Room value ' + d.r + ' is a TX key? ' + manifestKeys.has(d.r)
    + ' | R187237 name at ' + d.r + ': ' + (csv.get(d.r) || '<no CSV row>'));
}
console.log('\nUNREACHABLE-BY-MANIFEST (Agent has the name, but its logical value is not a manifest key):', unreachable.length);
for (const u of unreachable.slice(0, 20)) console.log('  ' + u.name + ' Agent logical ' + u.a);

// Declared-but-unused divergences inside Room's enum copy.
const declaredDivergent = Object.keys(room).filter(n => n in agent && room[n] !== agent[n]);
console.log('\nDivergent declarations in the Room enum copy (regardless of live producers):', declaredDivergent.length);
for (const n of declaredDivergent) console.log('  ' + n + ': Room=' + room[n] + ' Agent=' + agent[n]
  + ' | live Room producer in Packet.Send? ' + uses.has(n)
  + ' | Room value is a TX key? ' + manifestKeys.has(room[n])
  + ' | R187237 name at ' + room[n] + ': ' + (csv.get(room[n]) || '<no CSV row>'));
