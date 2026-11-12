// Task 13 Increment 23 — acceptance suite for tools/gen_lobby_reply_side.js.
//
// WHY THIS SUITE EXISTS. The reply-side register is the instrument the owner's TX-scope decision is
// supposed to rest on: for each of the 23 raw wires the shipped server really put on the R187237 socket,
// it states what semantic the server meant, what number R187237's own table would resolve that to, and
// whether the TX claim under review touches it. An artifact nobody re-derives is a claim, not evidence —
// and this increment already found one way this instrument could lie (see D below: the first version
// classified 22 of 23 rows as "outside a handler" because packet classes stamp their opcode inside their
// own constructors, which is a tautology about the code layout, not a finding). So this suite re-derives
// every column from the same authorities the tool reads — capture, client CSV, manifest, Opcodes enum,
// emitter tree, LoginPathRegister, the Increment 22 replay — with its OWN parsers, and requires the
// artifact to agree row by row and cell by cell.
//
// WHAT IS ASSERTED, IN ORDER OF THE FAILURE IT CLOSES:
//   A  the row set IS the observed S->C side of the committed capture (no wire the server never sent can
//      appear, no sent wire can be missing; the occurrence weight, body-byte count, length set,
//      provenance groups, truncation states and time span are re-counted here);
//   B  the server intent and the client reading are recomputed — alias-aware enum lookup, manifest join
//      in both directions, and the four-way reading classification;
//   C  the TX claim set equals the shipped register's own Tx descriptors minus the excluded Divination
//      pair, the candidate touches 0 observed replies, and full-table activation moves exactly the
//      reshuffled rows and none of the identity rows;
//   D  the producer attribution is re-derived independently and agrees for every row, and the
//      constructor-stamp defect that this increment fixed stays fixed (a class the tree constructs must
//      never be attributed to its own constructor);
//   E  the reply-coverage numbers in the header are recomputed from the Increment 22 artifact and the
//      capture, and each missing reply is really explained by a request the dispatcher does not reach;
//   F  the shipped tree is still dormant and the tool only ever writes the path it is handed;
//   G  the artifact is reproducible byte-for-byte and every cell is derived (no reason code appears
//      without the rule that emits it, and none the rules require is missing).
//
// SAFETY. Runs write into os.tmpdir() only. The shipped opcode table is read and hashed before and after
// the whole suite; a moved byte fails the run. Nothing here activates a mapping, populates an approval
// list, enables a translation gate, grants an activation permission, starts a client or a server, opens a
// socket, sends a packet, reads a payload byte, touches a database or produces a capture.
//
// Mutation-control hook: I23_REPLY=<path> points the suite at a scratch copy of the generator, so
// tools/run_increment23_mutation_controls.sh can prove each check is load-bearing. The copy must sit at
// <mirror>/tools/ inside a mirror whose AgentServer/, csv/ and reports/ authorities are byte-copies of
// the real ones; with the variable unset the suite exercises the shipped tool.
//
// Usage: node tools/tests/lobby_reply_side_acceptance.js
'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const assert = require('assert');
const { execFileSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..', '..');
const REPLY = process.env.I23_REPLY
	? path.resolve(process.env.I23_REPLY)
	: path.join(ROOT, 'tools', 'gen_lobby_reply_side.js');
const COMMITTED = path.join(ROOT, 'reports', 'Task12', 'Task13', 'Task13_Increment23_LobbyReplySide.tsv');
const TABLE = path.join(ROOT, 'AgentServer', 'AgentServer.Structuring.Opcode', 'R187237OpcodeTable.cs');
const CONF = 'AgentServer/AgentServer/Conf.cs';
const CAPTURE = 'reports/Task12/evidence/capture_records.tsv';
const CLIENT_CSV = 'csv/trgame_unpacked_opcode.csv';
const ENUM_CS = 'AgentServer/AgentServer.Structuring.Opcode/Opcodes.cs';
const REGISTER = 'AgentServer/AgentServer.Structuring.Opcode/LoginPathRegister.cs';
const PRIOR = 'reports/Task12/Task13/Task13_Increment22_LobbyBurstReplay.tsv';

const read = rel => fs.readFileSync(path.isAbsolute(rel) ? rel : path.join(ROOT, rel), 'utf8').replace(/\r\n/g, '\n');
const sha = file => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const tableHashBefore = sha(TABLE);

let FAILED = 0;
const checks = [];
function check(name, fn) {
	let status = 'PASS';
	try {
		fn();
	} catch (err) {
		status = 'FAIL';
		FAILED++;
		console.log(`  -> ${name}: ${err && err.message ? err.message.split('\n')[0] : err}`);
	}
	checks.push([status, name]);
}
// substring trap: NOT_PREDICTED_BY_OBSERVED_REQUEST contains PREDICTED_BY_OBSERVED_REQUEST, so
// reason codes are matched as whole tokens, never with a substring test.
function hasCode(row, code) {
	return String(row.reason_codes).split('|').includes(code);
}
function measure(text) {
	checks.push(['MEAS', text]);
}

// ---------------------------------------------------------------- authorities, re-read
const capLines = read(CAPTURE).split('\n').filter(l => l && !l.startsWith('#'));
const capHead = capLines[0].split('\t');
const capCol = n => {
	const i = capHead.indexOf(n);
	assert.ok(i >= 0, `capture_records.tsv has no "${n}" column`);
	return i;
};
// Independent of the tool: what the SERVER sent, per wire, counted here.
const sentByWire = new Map();
for (const line of capLines.slice(1)) {
	const c = line.split('\t');
	if (c[capCol('direction')] !== 'S->C') continue;
	const w = Number(c[capCol('wire_raw')]);
	if (!Number.isInteger(w)) continue;
	if (!sentByWire.has(w)) {
		sentByWire.set(w, { rows: 0, bytes: 0, lens: new Set(), src: new Set(), trunc: new Set(), times: [] });
	}
	const e = sentByWire.get(w);
	e.rows++;
	if (Number(c[capCol('hex_bytes')]) > 0) e.bytes++;
	e.lens.add(c[capCol('pkt_len')]);
	e.src.add(`${c[capCol('source_kind')]}/${c[capCol('date')] || 'undated'}`);
	e.trunc.add(c[capCol('truncated')]);
	const t = c[capCol('time')];
	if (t && /^\d/.test(t)) e.times.push(t);
}
const clientNameAt = new Map();
for (const line of read(CLIENT_CSV).split('\n').slice(1)) {
	const p = line.split(',');
	if (p.length >= 2 && /^\d+$/.test(p[0])) clientNameAt.set(Number(p[0]), p[1]);
}
const entries = [];
for (const m of read(TABLE).matchAll(/new Entry\(\s*"([A-Za-z0-9_]+)"\s*,\s*(\d+)\s*,\s*(\d+)\s*\)/g)) {
	entries.push({ name: m[1], raw: Number(m[2]), logical: Number(m[3]) });
}
const atRaw = new Map();
const atLogical = new Map();
for (const e of entries) {
	if (!atRaw.has(e.raw)) atRaw.set(e.raw, []);
	atRaw.get(e.raw).push(e);
	if (!atLogical.has(e.logical)) atLogical.set(e.logical, []);
	atLogical.get(e.logical).push(e);
}
const enumText = read(ENUM_CS);
const enumOf = new Map();
for (const m of enumText.matchAll(/^\s*([A-Za-z0-9_]+)\s*=\s*(\d+)\s*,?\s*$/gm)) {
	if (!enumOf.has(m[1])) enumOf.set(m[1], Number(m[2]));
}
const enumNamesAt = new Map();
for (const [n, v] of enumOf) {
	if (!enumNamesAt.has(v)) enumNamesAt.set(v, []);
	enumNamesAt.get(v).push(n);
}

// emitter tree, walked here rather than trusted from the tool
const csFiles = [];
(function walk(dir) {
	for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
		if (entry.name === 'bin' || entry.name === 'obj' || entry.name === '.git' || entry.name === 'node_modules') continue;
		const full = path.join(dir, entry.name);
		if (entry.isDirectory()) walk(full);
		else if (entry.name.endsWith('.cs')) csFiles.push(full);
	}
})(path.join(ROOT, 'AgentServer'));
const spanOf = (src, openAt) => {
	let depth = 0;
	for (let i = openAt; i < src.length; i++) {
		if (src[i] === '{') depth++;
		else if (src[i] === '}') { depth--; if (depth === 0) return { start: openAt, end: i }; }
	}
	return { start: openAt, end: src.length - 1 };
};
// innermost declared member (method or constructor) holding a byte offset
function memberAt(spans, at) {
	let best = null;
	for (const s of spans) {
		if (s.start <= at && at <= s.end && (!best || s.start > best.start)) best = s;
	}
	return best ? best.name : '(constructor or top level)';
}
const stampHere = new Map();   // Opcodes member -> [{cls, file, method}]
const constructed = new Map(); // class name -> Set of "File.cs:Method"
const textOf = f => fs.readFileSync(f, 'utf8').replace(/\r\n/g, '\n');
for (const file of csFiles) {
	const src = textOf(file);
	const rel = path.relative(ROOT, file).replace(/\\/g, '/');
	const members = [];
	for (const m of src.matchAll(/(public|private|internal|protected)[\w\s]*?([A-Za-z_]\w*)\s*\([^\r\n)]*\)\s*\{/g)) {
		const open = m.index + m[0].length - 1;
		const s = spanOf(src, open);
		members.push({ name: m[2], start: s.start, end: s.end });
	}
	for (const m of src.matchAll(/\bclass\s+([A-Za-z0-9_]+)[^{};]*\{/g)) {
		const open = m.index + m[0].length - 1;
		const s = spanOf(src, open);
		const body = src.slice(s.start, s.end + 1);
		const ops = new Map();
		for (const o of body.matchAll(/\bWriteOP\(\s*Opcodes\.([A-Za-z0-9_]+)/g)) {
			const at = s.start + o.index;
			if (!ops.has(o[1])) ops.set(o[1], memberAt(members, at));
		}
		for (const [op, method] of ops) {
			if (!stampHere.has(op)) stampHere.set(op, []);
			stampHere.get(op).push({ cls: m[1], file: rel, method });
		}
	}
	for (const n of src.matchAll(/\bnew\s+([A-Za-z0-9_]+)\s*\(/g)) {
		if (!constructed.has(n[1])) constructed.set(n[1], new Set());
		constructed.get(n[1]).add(`${path.basename(rel)}:${memberAt(members, n.index)}`);
	}
}
// one site per (class, file): a nested class body is reachable through its parent
for (const list of stampHere.values()) {
	const seen = new Set();
	for (let i = list.length - 1; i >= 0; i--) {
		const k = `${list[i].cls}@${list[i].file}`;
		if (seen.has(k)) list.splice(i, 1);
		else seen.add(k);
	}
}

const registerText = read(REGISTER);
const declaredTx = new Map();
const declaredRx = new Map();
for (const m of registerText.matchAll(/\b([RT]x)\(\s*(\d+)\s*,\s*(\d+)\s*,\s*"([^"]+)"[^\r\n]*/g)) {
	const rec = { raw: Number(m[2]), logical: Number(m[3]), name: m[4] };
	(m[1] === 'Tx' ? declaredTx : declaredRx).set(rec.logical, rec);
}
const confText = read(CONF);
// match the DECLARATION, not the doc comment above it: Conf.cs:207 says "Set EnableRxTranslation=true in"
// and a loose search for `EnableRxTranslation=<bool>` would read that comment as the shipped state.
const gate = n => {
	const m = new RegExp(`public static bool ${n} = (true|false);`).exec(confText);
	assert.ok(m, `Conf.cs declares no assignable ${n}`);
	return m[1];
};
const priorLines = read(PRIOR).split('\n').filter(l => l && !l.startsWith('#'));
const priorHead = priorLines[0].split('\t');
const prior = new Map();
for (const line of priorLines.slice(1)) {
	const c = line.split('\t');
	prior.set(Number(c[priorHead.indexOf('raw_wire')]), {
		outcome: c[priorHead.indexOf('today_outcome')],
		packets: c[priorHead.indexOf('reply_packets')] || '',
	});
}

// ---------------------------------------------------------------- run the tool, read the artifact
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'i23-suite-'));
const fresh = path.join(tmp, 'reply_side_fresh.tsv');
execFileSync(process.execPath, [REPLY, fresh], { stdio: 'pipe' });
const run = execFileSync(process.execPath, [REPLY, path.join(tmp, 'reply_side_second.tsv')], { encoding: 'utf8' });

const load = file => {
	const lines = fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n').split('\n');
	const notes = lines.filter(l => l.startsWith('#'));
	const data = lines.filter(l => l && !l.startsWith('#'));
	const head = data[0].split('\t');
	return {
		notes,
		head,
		rows: data.slice(1).map(l => {
			const c = l.split('\t');
			const r = {};
			head.forEach((h, i) => { r[h] = c[i]; });
			return r;
		}),
	};
};
const F = load(fresh);
const C = load(COMMITTED);

check('A1 fresh run has one row per distinct S->C wire in the capture', () => {
	const want = [...sentByWire.keys()].sort((a, b) => a - b);
	const got = F.rows.map(r => Number(r.raw_wire)).sort((a, b) => a - b);
	assert.deepStrictEqual(got, want, `rows ${got.length} vs capture ${want.length}`);
});
check('A2 occurrence weight, body-byte count and length set re-counted per wire', () => {
	for (const r of F.rows) {
		const e = sentByWire.get(Number(r.raw_wire));
		assert.strictEqual(Number(r.capture_rows), e.rows, `capture_rows at ${r.raw_wire}`);
		assert.strictEqual(Number(r.rows_with_body_bytes), e.bytes, `rows_with_body_bytes at ${r.raw_wire}`);
		const want = [...e.lens].sort((a, b) => Number(a) - Number(b)).join('+') || 'unknown';
		assert.strictEqual(r.distinct_pkt_len, want, `distinct_pkt_len at ${r.raw_wire}`);
		assert.strictEqual(r.truncated_state, [...e.trunc].sort().join('|'), `truncated_state at ${r.raw_wire}`);
		assert.strictEqual(r.provenance_groups, [...e.src].sort().join('+'), `provenance at ${r.raw_wire}`);
	}
});
check('A3 time_span is the first-to-last observed time for that wire', () => {
	for (const r of F.rows) {
		const e = sentByWire.get(Number(r.raw_wire));
		const t = e.times.slice().sort();
		const want = t.length ? `${t[0]}->${t[t.length - 1]}` : 'none';
		assert.strictEqual(r.time_span, want, `time_span at ${r.raw_wire}`);
	}
});
check('A4 no C->S-only wire appears as a reply row', () => {
	const csOnly = new Set();
	for (const line of capLines.slice(1)) {
		const c = line.split('\t');
		if (c[capCol('direction')] === 'C->S') csOnly.add(Number(c[capCol('wire_raw')]));
	}
	for (const w of csOnly) if (!sentByWire.has(w)) {
		assert.ok(!F.rows.some(r => Number(r.raw_wire) === w), `wire ${w} never sent by the server but has a row`);
	}
});

check('B1 server_intent_enum is the alias-complete set of Opcodes members at that value', () => {
	for (const r of F.rows) {
		const w = Number(r.raw_wire);
		const want = (enumNamesAt.get(w) || []).slice().sort().join('|') || 'NONE';
		assert.strictEqual(r.server_intent_enum, want, `intent at ${w}`);
	}
});
check('B2 tx_basis / manifest_pair_for_intent join the table on the INTENT (logical) side', () => {
	for (const r of F.rows) {
		const w = Number(r.raw_wire);
		const pairs = (atLogical.get(w) || []).slice().sort((a, b) => a.raw - b.raw);
		const wantPair = pairs.length ? pairs.map(e => `${e.raw}->${e.logical} ${e.name}`).join('|') : 'ABSENT';
		assert.strictEqual(r.manifest_pair_for_intent, wantPair, `pair at ${w}`);
		const wantBasis = !pairs.length ? 'NO_PAIR_FOR_THIS_INTENT'
			: (pairs.every(e => e.raw === w) ? 'IDENTITY' : `RESHUFFLED->${pairs.map(e => e.raw).join('+')}`);
		assert.strictEqual(r.tx_basis, wantBasis, `basis at ${w}`);
	}
});
check('B3 client_read_of_this_raw applies the table in the RAW->logical direction', () => {
	let intended = 0, collision = 0, undecided = 0, ambiguous = 0;
	for (const r of F.rows) {
		const w = Number(r.raw_wire);
		const pairs = (atRaw.get(w) || []).slice().sort((a, b) => a.logical - b.logical);
		let read2, outcome;
		if (!pairs.length) { read2 = 'NO_EVIDENCE_FOR_THIS_RAW'; outcome = 'UNDECIDED_BY_EVIDENCE'; undecided++; }
		else if (pairs.length > 1) { read2 = `AMBIGUOUS(${pairs.map(e => `${e.raw}->${e.logical}`).join('|')})`; outcome = 'CLIENT_READ_AMBIGUOUS'; ambiguous++; }
		else if (pairs[0].logical === w) { read2 = `AS_INTENT(${pairs[0].name})`; outcome = 'CLIENT_READS_AS_INTENDED'; intended++; }
		else { read2 = `AS_${pairs[0].logical}(${pairs[0].name})`; outcome = 'CLIENT_SEMANTIC_COLLISION'; collision++; }
		assert.strictEqual(r.client_read_of_this_raw, read2, `client read at ${w}`);
		assert.strictEqual(r.today_client_outcome, outcome, `outcome at ${w}`);
	}
	measure(`B: client reading ${intended} as intended, ${collision} collision, ${undecided} undecided, ${ambiguous} ambiguous`);
	assert.strictEqual(ambiguous, 0, 'an ambiguous raw key would mean the manifest is not a function');
});
check('B4 csv name at raw and the disagreement reason code agree', () => {
	for (const r of F.rows) {
		const w = Number(r.raw_wire);
		const want = clientNameAt.has(w) ? clientNameAt.get(w) : 'NO_CSV_ROW';
		assert.strictEqual(r.client_csv_name_at_raw, want, `csv at ${w}`);
		const names = r.server_intent_enum === 'NONE' ? [] : r.server_intent_enum.split('|');
		const has = hasCode(r, 'CSV_ROW_ABSENT');
		assert.strictEqual(has, want === 'NO_CSV_ROW', `CSV_ROW_ABSENT at ${w}`);
		if (want !== 'NO_CSV_ROW') {
			assert.strictEqual(hasCode(r, 'CSV_DISAGREES_WITH_SERVER_ENUM'), !names.includes(want),
				`CSV_DISAGREES at ${w}`);
		}
	}
});

check('C1 the candidate TX set is the register\'s non-identity Tx claims minus the excluded Divination pair', () => {
	const claims = [...declaredTx.entries()].filter(([, d]) => d.raw !== d.logical).map(([l]) => l).sort((a, b) => a - b);
	assert.ok(claims.includes(71), 'the register must still carry the Divination Tx claim that the brief excludes');
	const want = claims.filter(l => l !== 71);
	const note = /claim under review is exactly \[([^\]]+)\]/.exec(F.notes.join('\n'));
	assert.ok(note, 'the header must state the claim set it evaluated');
	assert.deepStrictEqual(note[1].split(',').map(s => Number(s.split('->')[0])).sort((a, b) => a - b), want,
		'header claim set differs from the register\'s own Tx descriptors');
	const touched = F.rows.filter(r => hasCode(r, 'TX_CANDIDATE_TOUCHES')).map(r => Number(r.raw_wire)).sort((a, b) => a - b);
	assert.deepStrictEqual(touched, want.filter(w => sentByWire.has(w)), `touched ${touched} vs claim ${want}`);
	measure(`C: candidate TX claim ${want.join('/')} touches ${touched.length} of ${F.rows.length} observed replies`);
	assert.strictEqual(touched.length, 0, 'the two-pair claim must not touch the observed burst for this finding to hold');
});
check('C2 full-table activation moves the reshuffled rows and leaves the identity rows alone', () => {
	let moved = 0, already = 0, none = 0;
	for (const r of F.rows) {
		const w = Number(r.raw_wire);
		const pairs = atLogical.get(w) || [];
		const want = !pairs.length ? 'NO_TARGET_IN_TABLE'
			: (pairs.every(e => e.raw === w) ? 'ALREADY_CORRECT' : `MOVES_TO_${pairs.map(e => e.raw).join('+')}`);
		assert.strictEqual(r.full_tx_activation_changes_wire, want, `full tx at ${w}`);
		if (want.startsWith('MOVES_TO')) moved++;
		else if (want === 'ALREADY_CORRECT') already++;
		else none++;
	}
	measure(`C: full-table activation would move ${moved} replies, ${already} already correct, ${none} with no target`);
	assert.strictEqual(already, F.rows.filter(r => r.tx_basis === 'IDENTITY').length);
});
check('C3 shipped_register_descriptor reports the register\'s own row for that intent', () => {
	const withDesc = F.rows.filter(r => r.shipped_register_descriptor !== 'ABSENT');
	for (const r of withDesc) {
		const w = Number(r.raw_wire);
		assert.ok(declaredTx.has(w) !== declaredRx.has(w), `wire ${w} must have at most one descriptor`);
		const d = declaredTx.get(w) || declaredRx.get(w);
		assert.ok(r.shipped_register_descriptor.includes(d.name), `descriptor name at ${w}`);
	}
	const rxRows = withDesc.filter(r => hasCode(r, 'REGISTER_DECLARES_RX_FOR_AN_S_TO_C_WIRE'));
	measure(`C: ${withDesc.length} reply rows carry a shipped descriptor, ${rxRows.length} of them declared as Rx: ${rxRows.map(r => r.raw_wire).join(',') || 'none'}`);
	for (const r of rxRows) assert.ok(!declaredTx.has(Number(r.raw_wire)) && declaredRx.has(Number(r.raw_wire)), 'Rx code without an Rx-only descriptor');
});

check('D1 emission_path, producer_sites and producer_files re-derived independently', () => {
	let inHandle = 0, outside = 0, absent = 0;
	for (const r of F.rows) {
		const w = Number(r.raw_wire);
		const names = r.server_intent_enum === 'NONE' ? [] : r.server_intent_enum.split('|');
		const stamps = names.map(n => stampHere.get(n) || []).flat();
		const sites = new Set();
		for (const s of stamps) {
			const made = constructed.get(s.cls);
			if (made && made.size) for (const m of made) sites.add(m);
			else sites.add(`${path.basename(s.file)}:${s.method}`);
		}
		const wantPath = !sites.size ? 'NOT_PRODUCED_ANYWHERE_IN_TREE'
			: ([...sites].some(s => /^Handle/.test(s.split(':')[1]))
				? 'PRODUCED_IN_A_HANDLE_METHOD' : 'PRODUCED_OUTSIDE_HANDLE_METHODS');
		assert.strictEqual(r.emission_path, wantPath, `emission_path at ${w}: derived sites ${[...sites].join(',') || 'none'} stamps=${stamps.length}`);
		if (wantPath === 'PRODUCED_IN_A_HANDLE_METHOD') inHandle++;
		else if (wantPath === 'PRODUCED_OUTSIDE_HANDLE_METHODS') outside++;
		else absent++;
		const files = [...new Set([...sites].map(s => s.split(':')[0]))].sort().join('+') || 'NONE';
		assert.strictEqual(r.producer_files, files, `producer_files at ${w}`);
	}
	measure(`D: producers ${inHandle} inside a Handle_* method, ${outside} outside one, ${absent} with no producer in the tree`);
});
check('D2 the constructor-stamp defect stays fixed: a constructed class is never attributed to its own constructor', () => {
	for (const r of F.rows) {
		if (r.producer_sites === 'NONE') continue;
		const sites = r.producer_sites.replace(/\+\(\+\d+\)$/, '').split('+');
		const ctorOnly = sites.every(s => /\(constructor or top level\)$/.test(s));
		if (!ctorOnly) continue;
		// every site is a constructor, so the class must genuinely never be constructed
		const classes = r.emitter_classes === 'NONE' ? [] : r.emitter_classes.split('|');
		for (const cls of classes) {
			assert.ok(!constructed.has(cls) || !constructed.get(cls).size,
				`${r.raw_wire}: ${cls} is constructed at ${[...constructed.get(cls)].join(',')} yet attributed to a constructor`);
		}
	}
});
check('D3 wire 14 is the one reply with no Opcodes-qualified stamp anywhere in the tree', () => {
	const none = F.rows.filter(r => r.emitter_sites === '0' || r.emitter_classes === 'NONE');
	assert.deepStrictEqual(none.map(r => Number(r.raw_wire)), [14], `no-emitter rows: ${none.map(r => r.raw_wire)}`);
	const enumHit = new RegExp(`\\b${'eServer_USER_CONNECTION_POSSIBLE'}\\b`).test(enumText);
	assert.ok(enumHit, 'wire 14 must still be a declared semantic');
	assert.ok(declaredRx.has(14), 'the shipped register must still declare Rx(14,14) — the direction it leaves unsettled');
	measure(`D: no-emitter wire ${none.map(r => r.raw_wire).join(',')} matches LoginPathRegister.cs's own documented position`);
});

check('E1 reply coverage: predicted vs observed, recomputed from the Increment 22 artifact', () => {
	const predicted = new Map();
	for (const [req, p] of prior) {
		for (const m of p.packets.matchAll(/\/(\d+)->/g)) {
			if (!predicted.has(Number(m[1]))) predicted.set(Number(m[1]), []);
			predicted.get(Number(m[1])).push(req);
		}
		for (const m of p.packets.matchAll(/PACKED\((\d+)\)/g)) {
			if (!predicted.has(Number(m[1]))) predicted.set(Number(m[1]), []);
			predicted.get(Number(m[1])).push(req);
		}
	}
	const seen = [...predicted.keys()].filter(n => sentByWire.has(n)).sort((a, b) => a - b);
	const missing = [...predicted.keys()].filter(n => !sentByWire.has(n)).sort((a, b) => a - b);
	const gated = missing.filter(n => predicted.get(n).every(r => /IGNORED_TODAY|MISDISPATCH_TODAY/.test(prior.get(r).outcome)));
	const answered = missing.filter(n => predicted.get(n).some(r => /ANSWERED/.test(prior.get(r).outcome)));
	measure(`E: ${predicted.size} predicted replies, ${seen.length} seen (${seen.join(',')}), ${missing.length} never seen; ${gated.length} unreachable today, ${answered.length} behind an answered request`);
	assert.strictEqual(predicted.size, 13, 'the request-side walk predicts 13 distinct replies for the observed burst');
	assert.deepStrictEqual(seen, [9, 16, 18, 557]);
	assert.deepStrictEqual(missing, [3, 318, 815, 1287, 1377, 1555, 1746, 1816, 1960]);
	assert.strictEqual(gated.length, 8, '8 missing replies come only from requests the dispatcher does not reach today');
	assert.strictEqual(answered.length, 1);
	// the header must state these, not a stale copy of them
	const note = F.notes.join('\n');
	for (const n of [predicted.size, seen.length, missing.length, gated.length, answered.length]) {
		assert.ok(note.includes(String(n)), `header does not state ${n}`);
	}
});
check('E2 predicted_by_observed_request is the same join read from the reply side', () => {
	const byReply = new Map();
	for (const [req, p] of prior) {
		const nums = [...p.packets.matchAll(/\/(\d+)->/g), ...p.packets.matchAll(/PACKED\((\d+)\)/g)].map(m => Number(m[1]));
		for (const n of new Set(nums)) {
			if (!byReply.has(n)) byReply.set(n, []);
			byReply.get(n).push(req);
		}
	}
	for (const r of F.rows) {
		const w = Number(r.raw_wire);
		const want = [...new Set(byReply.get(w) || [])].sort((a, b) => a - b).join('+') || 'NONE';
		assert.strictEqual(r.predicted_by_observed_request, want, `predicted-by at ${w}`);
		assert.strictEqual(hasCode(r, 'PREDICTED_BY_OBSERVED_REQUEST'), want !== 'NONE', `predict code at ${w}`);
	}
});

check('F1 the shipped tree is still dormant', () => {
	assert.strictEqual(gate('EnableRxTranslation'), 'false', 'RX gate must be off for wire==logical to hold');
	assert.strictEqual(gate('EnableTxTranslation'), 'false', 'TX gate must be off');
	const lists = [...read(TABLE).matchAll(/Approved(Rx|Tx)Entries = (new List<KeyValuePair<ushort, ushort>>(?:[^;]*));/g)];
	assert.strictEqual(lists.length, 2, 'both approval list declarations must be present');
	for (const m of lists) {
		const pairs = [...m[2].matchAll(/KeyValuePair<\s*ushort,\s*ushort\s*>\s*\(\s*(\d+)\s*,\s*(\d+)\s*\)/g)];
		assert.strictEqual(pairs.length, 0, `Approved${m[1]}Entries is populated`);
	}
	assert.ok(/ClientProfileId\s*=\s*"R187237"/.test(confText), 'profile must still be R187237');
});
check('F2 the tool writes only the path it is handed', () => {
	const out = fs.readFileSync(REPLY, 'utf8').replace(/\r\n/g, '\n');
	const writes = [...out.matchAll(/fs\.(writeFileSync|appendFileSync|mkdirSync|rmSync|unlinkSync)\(([^;]*);/g)];
	assert.ok(writes.length >= 1, 'the tool must write its artifact');
	for (const w of writes) assert.ok(/OUT\b|path\.dirname\(OUT\)/.test(w[2]), `writes somewhere other than OUT: ${w[2].slice(0, 60)}`);
	const rel = out.match(/const OUT =[\s\S]*?\n\n/);
	assert.ok(rel && /process\.argv\[2\]/.test(rel[0]), 'OUT must honour an explicit argv path');
	assert.ok(!/\bprocess\.chdir\b|\bfs\.renameSync\b|\bexecSync\b|\bspawnSync\b/.test(out), 'the tool must not shell out or move files');
});
check('F3 the manifest is still a bijection, so "raw w -> logical w" is the only agreement', () => {
	assert.strictEqual(entries.length, new Set(entries.map(e => e.raw)).size, 'duplicate raw keys');
	assert.strictEqual(entries.length, new Set(entries.map(e => e.logical)).size, 'duplicate logicals');
	for (const r of F.rows) assert.ok(!hasCode(r, 'MANIFEST_NOT_BIJECTIVE'), 'bijection code on a clean table');
	measure(`F: manifest ${entries.length} entries, ${new Set(entries.map(e => e.raw)).size} distinct raw, ${new Set(entries.map(e => e.logical)).size} distinct logical`);
});

check('G1 the committed artifact is byte-identical to a fresh run', () => {
	assert.ok(fs.existsSync(COMMITTED), 'the increment artifact must be committed, not only regenerable');
	assert.strictEqual(fs.readFileSync(fresh).toString('utf8'), fs.readFileSync(COMMITTED).toString('utf8'),
		'committed artifact differs from a fresh run');
});
check('G2 every reason code is one the declared vocabulary produces, and each rule fires', () => {
	const note = F.notes.join('\n');
	const vocab = /reason_codes vocabulary is ([\s\S]*?)Every one is emitted/.exec(note);
	assert.ok(vocab, 'header must declare the reason_codes vocabulary');
	const allowed = new Set(vocab[1].replace(/\n#/g, ' ').split(',').map(s => s.trim().replace(/\.+$/, '')).filter(Boolean));
	const seen = new Set();
	for (const r of F.rows) for (const c of r.reason_codes.split('|')) {
		assert.ok(allowed.has(c), `undeclared reason code ${c} at ${r.raw_wire}`);
		seen.add(c);
	}
	for (const r of F.rows) {
		const w = Number(r.raw_wire);
		const codes = r.reason_codes.split('|');
		assert.strictEqual(codes.includes('IDENTITY'), r.tx_basis === 'IDENTITY', `IDENTITY at ${w}`);
		assert.strictEqual(codes.includes('RESHUFFLED'), r.tx_basis.startsWith('RESHUFFLED'), `RESHUFFLED at ${w}`);
		assert.strictEqual(codes.includes('INTENT_NOT_IN_MANIFEST'), r.tx_basis === 'NO_PAIR_FOR_THIS_INTENT', `no-intent at ${w}`);
		assert.strictEqual(codes.includes('CLIENT_SEMANTIC_COLLISION'), r.today_client_outcome === 'CLIENT_SEMANTIC_COLLISION', `collision at ${w}`);
		assert.strictEqual(codes.includes('CLIENT_READ_UNDECIDED'), r.today_client_outcome === 'UNDECIDED_BY_EVIDENCE', `undecided at ${w}`);
		assert.strictEqual(codes.includes('NO_EMITTER_IN_TREE'), r.emitter_classes === 'NONE', `no-emitter at ${w}`);
		assert.strictEqual(codes.includes('TX_CANDIDATE_TOUCHES'), r.tx_candidate_touches !== 'NO', `touch at ${w}`);
		assert.strictEqual(codes.includes('TX_CANDIDATE_DOES_NOT_TOUCH'), r.tx_candidate_touches === 'NO', `no-touch at ${w}`);
	}
	measure(`G: ${seen.size} distinct reason codes emitted, vocabulary ${allowed.size}`);
});
check('G3 the header states the dormancy it read, not a constant', () => {
	const note = F.notes.join('\n');
	assert.ok(note.includes('EnableRxTranslation=false'), 'header must report the RX gate as read');
	assert.ok(note.includes('EnableTxTranslation=false'), 'header must report the TX gate as read');
	assert.ok(/ApprovedTxEntries=0/.test(note), 'header must report the empty TX approval list');
	assert.ok(/profile R187237/.test(note), 'header must report the profile');
});
check('G4 column set is the 26 declared and no cell is empty', () => {
	assert.strictEqual(F.head.length, 26, `expected 26 columns, got ${F.head.length}`);
	assert.deepStrictEqual(F.head, C.head, 'committed and fresh headers differ');
	for (const r of F.rows) for (const h of F.head) {
		assert.ok(r[h] !== undefined && r[h] !== '', `empty cell at ${r.raw_wire}/${h}`);
	}
});
check('G5 the generator runs without a stray stderr line and reports its own counts', () => {
	const lines = run.trim().split('\n');
	assert.ok(/^lobby reply side: 23 observed S->C wires x 26 columns/.test(lines[0]), lines[0]);
	assert.ok(lines.some(l => /reply coverage: 4\/13 predicted replies seen/.test(l)), 'console must state coverage');
	assert.ok(lines.some(l => /TX candidate set \[815->377, 1555->71\] touches 0/.test(l)), 'console must state the touch count');
});

assert.strictEqual(sha(TABLE), tableHashBefore, 'R187237OpcodeTable.cs moved during the run');

const pass = checks.filter(c => c[0] === 'PASS').length;
const fail = checks.filter(c => c[0] === 'FAIL').length;
const meas = checks.filter(c => c[0] === 'MEAS');
for (const m of meas) console.log(`  MEAS ${m[1]}`);
console.log(`${pass}/${pass + fail} lobby_reply_side checks passed`);
fs.rmSync(tmp, { recursive: true, force: true });
if (FAILED) process.exitCode = 1;
