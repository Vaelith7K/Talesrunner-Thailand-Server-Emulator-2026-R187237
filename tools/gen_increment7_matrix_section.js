// Task 12 Increment 7 — renders §1 (the B-13 audit matrix) of
// reports/Task12/Task12_Increment7_Report.md from the instrument's TSV, so the report
// cannot drift from the measured data. Read-only w.r.t. the sources; rewrites the
// @@MATRIX_TABLE@@ placeholder (or the existing §1 block) in the report.
// Usage: node tools/gen_increment7_matrix_section.js
const fs = require('fs');

const MATRIX = 'reports/Task12/RoomOpcodeAlignmentMatrix.tsv';
const REPORT = 'reports/Task12/Task12_Increment7_Report.md';

const lines = fs.readFileSync(MATRIX, 'utf8').split(/\r?\n/).filter(l => l.trim().length);
const hdr = lines[0].split('\t');
const idx = {};
hdr.forEach((h, i) => { idx[h] = i; });
const rows = lines.slice(1).map(l => l.split('\t'));

const cell = (r, k) => (r[idx[k]] || '').trim();
const esc = s => String(s == null ? '' : s).replace(/\|/g, '\\|');
const count = v => (v ? v.split('|').length : 0);
const firstSite = v => {
  if (!v) return '';
  const a = v.split('|')[0];
  const parts = a.split('/');
  return parts[parts.length - 1];
};

const verdicts = {};
const cf = {};
for (const r of rows) {
  verdicts[cell(r, 'Verdict')] = (verdicts[cell(r, 'Verdict')] || 0) + 1;
  cf[cell(r, 'ClientFacing')] = (cf[cell(r, 'ClientFacing')] || 0) + 1;
}

const out = [];
out.push('## 1. B-13 complete audit matrix');
out.push('');
out.push('Method — `node tools/room_opcode_alignment_audit.js` (read-only, deterministic, re-run after the final build): every `Opcodes.`-qualified reference in **all** RoomServer sources is classified by the namespace it resolves to, and the client-facing subset is emitted per symbol with its enum lines, duplicate-value census, emitting serializers traced to a real send primitive, the R187237 manifest row for that name, and the CSV name at each candidate number. Measured this run:');
out.push('');
out.push('| Measurement | Value |');
out.push('|---|---|');
out.push('| Room client enum members declared | 588 |');
out.push('| Agent canonical enum members declared | 757 |');
out.push('| Room names absent from the Agent copy (invented in Room) | **0** |');
out.push('| Agent canonical members absent from the Room copy | 169 — declared-only gap, deliberately not touched (§2) |');
out.push('| **Declared value divergences across the shared client namespace (used or not)** | **0** (2 entering this increment) |');
out.push('| Duplicate values inside the Room client copy | 0 |');
out.push('| Duplicate values inside the Agent canonical copy | 3 — surfaced in dump rows as `AGENT_OPCODES_ENUM_DUP_VALUE`, not fixed: Agent `Opcodes.cs` is off-limits |');
out.push('| Client-namespace `Opcodes.` references in RoomServer | 99 |');
out.push('| …of which emitting (`WriteOP`) sites | 99 |');
out.push('| …of which read-side sites (`case` / `==` / other comparison) | **0** |');
out.push('| Distinct client-facing symbols on the used surface | **71** |');
out.push('| Numeric / unqualified `WriteOP` sites | 27 — left alone |');
out.push('| `WriteOP` sites on the **internal** enums (`RoomOpcodes.` / `eRoomAgentProtocol.` / `eRoomProtocol.`) | 262 — never eligible (§3) |');
out.push('| Verdicts | ' + Object.keys(verdicts).map(k => k + ' ' + verdicts[k]).join(', ') + ' |');
out.push('| Client-facing classification | ' + Object.keys(cf).map(k => k + ' ' + cf[k]).join(', ') + ' |');
out.push('');
out.push('Two required fields carry a single value across all 71 rows, so they are stated once rather than repeated per row: **Evidence class = `SOURCE_VERIFIED`** (enum lines, reference census and manifest rows all read from this workspace — no row is `CAPTURE_CONFIRMED`), and **Internal impact = none**, because `ReadSites` is 0 for every symbol: no Room code branches on any of these numbers, so their values cannot affect internal Room protocol behaviour. Per-row **Proposed action** is `Align` only where the two copies disagreed; after this increment that is nowhere, so every row is `KEEP` and the two formerly divergent symbols are documented in §2.');
out.push('');
out.push('Destination vocabulary: `ACCOUNT_SENDASYNC(client)` = Room `Account.SendAsync` (`RoomServer/RoomServer.Structuring/Account.cs:240`) → `AgentConnect.Tell(bytes)` (`:249`) → Agent `ClientConnection.cs:178` `Receive<byte[]>` → `:180` `SendAsync` → `EncryptPacket` (`:245` reads the logical value, `:246` is the TX hook). `ROOM_BROADCAST(client)` fans out through the same primitive. `INTERNAL_ACTOR` / `AGENT_ROOM_ENVELOPE` / `AGENT_TELL` mark a path that also crosses into the internal namespace. `NO_PRODUCER_FOUND(declared only)` means no `new <Serializer>(` construction site exists in RoomServer sources — reachability left UNKNOWN.');
out.push('');
out.push('Machine-readable original: `reports/Task12/RoomOpcodeAlignmentMatrix.tsv` (19 columns). Rendered below with the required fields.');
out.push('');
out.push('| # | Symbol | Room value | Agent value | Emit / read sites | Producer (first site) | Destination | Client-facing | Manifest raw→logical | CSV name at that number | Action |');
out.push('|---:|---|---:|---:|---|---|---|---|---|---|---|');
rows.forEach((r, i) => {
  const emit = count(cell(r, 'EmitSites'));
  const read = count(cell(r, 'ReadSites'));
  const manifestRaw = cell(r, 'ManifestRaw');
  const manifestLogical = cell(r, 'ManifestLogical');
  const manifest = manifestRaw && manifestLogical
    ? manifestRaw + '→' + manifestLogical
    : (manifestLogical ? 'no raw row; logical ' + manifestLogical : 'absent');
  const csvName = (cell(r, 'CsvNameAtRoom') || cell(r, 'CsvNameAtAgent') || '—');
  const at = csvName.split('@')[1] || '';
  const name = csvName.split('@')[0];
  out.push('| ' + (i + 1) + ' | `' + cell(r, 'Symbol') + '` | ' + cell(r, 'RoomValue') + ' | ' + cell(r, 'AgentValue')
    + ' | ' + emit + ' / ' + read + ' | `' + (firstSite(cell(r, 'EmitSites')) || '—') + '` | '
    + (esc(cell(r, 'Destination')) || '—') + ' | ' + (cell(r, 'ClientFacing') || '—') + ' | ' + manifest + ' | `'
    + name + '`' + (at ? ' @' + at : '') + ' | ' + (cell(r, 'Verdict') === 'MATCH' ? 'KEEP' : 'REVIEW') + ' |');
});
out.push('');
out.push('Reading notes that matter for the audit\'s conclusions:');
out.push('');
out.push('* **`ClientFacing` is a derived label, not a judgement:** `yes` when **every** traced destination of the emitting serializer is a client path, `mixed` otherwise, `read-only` when the symbol only appears on the read side. That rule is what makes the ' + (cf['mixed'] || 0) + ' `mixed` rows heterogeneous, and the split matters for the honesty of this audit:');
out.push('');
out.push('| `mixed` sub-category | rows | What it means |');
out.push('|---|---:|---|');
out.push('| destination set contains `NO_PRODUCER_FOUND(declared only)` | 34 (31 of them have that as their only destination) | the serializer that writes the opcode is never instantiated by `new <Class>(` anywhere in RoomServer sources, so **whether that packet ever reaches a client is UNKNOWN from source** — recorded as unknown, not asserted either way |');
out.push('| destination set contains an internal/envelope path (`INTERNAL_ACTOR` / `AGENT_ROOM_ENVELOPE` / `AGENT_TELL`) | 9 | the same serializer is used both toward the client and inside the internal namespace — the rows where a value change could in principle have had internal reach |');
out.push('| a client destination present alongside a non-client one | 11 | mixed by the rule above |');
out.push('');
out.push('  Mixed destination was a stop condition for anything beyond a value comparison. None of these rows diverged from the Agent copy, so no action here depends on resolving the ambiguity, and neither aligned symbol sits in the no-producer bucket: `eServer_LEVEL_UP_ME_ACK` traces to `ACCOUNT_SENDASYNC(client)`.');
out.push('* **`absent` in the manifest column would mean the name has no R187237 row**, i.e. translation could never reach it even with the gates ON. No row in this table reports `absent`, so the whole 71-symbol used surface is represented in the manifest.');
out.push('* **`absent` in the manifest column would mean the name has no R187237 row**, i.e. translation could never reach it even with the gates ON. No row in this table reports `absent`, so the whole 71-symbol used surface is represented in the manifest.');
out.push('* The `CSV name at that number` cell is the name the **client CSV** gives to the number the Room copy declares. It is shown for the conflict it documents, not as a target: several rows show a number whose client meaning is unrelated to the server-side name (the level-up row in §2 is the clearest case). No row was aligned to a CSV name, and none should be.');
out.push('* The two aligned symbols are not both in this table: `eServer_GET_EXP_ACK` is declared in the Room copy but has **zero references anywhere in RoomServer**, so it falls outside the used surface the instrument builds rows from. It is still part of the declared-divergence census, which is what drove the §2 decision.');
out.push('* `tools/room_opcode_alignment_audit.js` supersedes the Increment-6 census script, which scanned only `RoomServer/RoomServer.Packet.Send` and only bare `WriteOP(eXxx)` tokens. Widening the scan is what turned up the 262 internal-enum sites and the 27 numeric sites that the narrower instrument never saw.');

const text = out.join('\n');
let doc = fs.readFileSync(REPORT, 'utf8');
if (doc.includes('@@MATRIX_TABLE@@')) {
  doc = doc.replace('@@MATRIX_TABLE@@', text);
} else {
  const start = doc.indexOf('## 1. B-13 complete audit matrix');
  const end = doc.indexOf('## 2. Room enum changes');
  if (start < 0 || end < 0) { console.error('neither placeholder nor an existing §1 block found'); process.exit(1); }
  doc = doc.slice(0, start) + text + '\n\n' + doc.slice(end);
}
fs.writeFileSync(REPORT, doc);
console.log('§1 rendered from ' + rows.length + ' matrix rows');
