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
//      reshuffled rows and none of the identity rows; the live-TX columns are re-derived from the
//      shipped approval list and gate parsed HERE, not from the authorization module the tool uses, so
//      a disagreement between the two ways of reading the same two lines is a failure, not a rounding;
//   D  the producer attribution is re-derived independently and agrees for every row, and the
//      constructor-stamp defect that this increment fixed stays fixed (a class the tree constructs must
//      never be attributed to its own constructor);
//   E  the reply-coverage numbers in the header are recomputed from the Increment 22 artifact and the
//      capture, and each missing reply is really explained by a request the dispatcher does not reach —
//      where "reach" now includes an answer that goes through an approved RX pair, because since the
//      owner's decision that is the half of the state that changed;
//   F  the shipped tree is armed with exactly the set the authorization names — nothing more, nothing
//      else — and the tool only ever writes the path it is handed;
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
// How R187237's own table reads a number, given the semantic the server meant. Asked twice per row: of
// the number the capture saw, and of the number the live resolver would put on the socket today. Stated
// once here so the two questions cannot drift apart inside this suite; still derived from the manifest
// rather than copied from the tool.
function readOf(raw, intent) {
	const pairs = (atRaw.get(raw) || []).slice().sort((a, b) => a.logical - b.logical);
	if (!pairs.length) return ['NO_EVIDENCE_FOR_THIS_RAW', 'UNDECIDED_BY_EVIDENCE'];
	if (pairs.length > 1) {
		return [`AMBIGUOUS(${pairs.map(e => `${e.raw}->${e.logical}`).join('|')})`, 'CLIENT_READ_AMBIGUOUS'];
	}
	return pairs[0].logical === intent
		? [`AS_INTENT(${pairs[0].name})`, 'CLIENT_READS_AS_INTENDED']
		: [`AS_${pairs[0].logical}(${pairs[0].name})`, 'CLIENT_SEMANTIC_COLLISION'];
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
// The second way a reply can be stamped: a bare number in the opcode slot of a NetPacket class that
// declares no named stamp. Derived here independently of the generator, because a register that indexes
// only WriteOP(Opcodes.X) answers "no emitter in the tree" about wires the tree really does send.
const stampedLiteral = new Map(); // wire number -> [{cls, file, method}]
const constructed = new Map(); // class name -> Set of "File.cs:Method"
const textOf = f => fs.readFileSync(f, 'utf8').replace(/\r\n/g, '\n');
for (const file of csFiles) {
	const src = textOf(file);
	const rel = path.relative(ROOT, file).replace(/\\/g, '/');
	const members = [];
	for (const m of src.matchAll(/(public|private|internal|protected)[\w\s<>\[\],.]*?([A-Za-z_]\w*)\s*\([^\r\n)]*\)\s*\{/g)) {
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
		if (!ops.size && /:\s*NetPacket\b/.test(m[0])) {
			const lit = body.match(/\bWrite\(\s*\(ushort\)\s*(\d+)\s*\)/);
			if (lit) {
				const n = Number(lit[1]);
				if (!stampedLiteral.has(n)) stampedLiteral.set(n, []);
				stampedLiteral.get(n).push({ cls: m[1], file: rel, method: memberAt(members, s.start + lit.index) });
			}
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
// The shipped approval lists, parsed HERE rather than imported. The generator reads the same two lines
// through tools/approved_activation_set.js; if this suite imported that module too, a bug in its parser
// would agree with itself and the artifact would pass while describing nothing. An RX entry is stored
// (raw, logical) and a TX entry (logical, raw) — OpcodeTxResolver treats pair.Key as the logical and
// pair.Value as the wire number — so the two lists are not read the same way round, and the shape the
// live TX resolver applies is logical -> raw.
const approved = (() => {
	const src = read(TABLE);
	const take = name => {
		const at = src.indexOf(`${name} = `);
		assert.ok(at >= 0, `R187237OpcodeTable.cs declares no ${name}`);
		const end = src.indexOf(';', at);
		assert.ok(end > at, `${name} initializer is never terminated`);
		return [...src.slice(at, end).matchAll(
			/KeyValuePair<\s*ushort,\s*ushort\s*>\s*\(\s*(\d+)\s*,\s*(\d+)\s*\)/g
		)].map(m => ({ key: Number(m[1]), value: Number(m[2]) }));
	};
	return {
		rxGate: gate('EnableRxTranslation'),
		txGate: gate('EnableTxTranslation'),
		rx: take('ApprovedRxEntries').map(p => ({ raw: p.key, logical: p.value })),
		tx: take('ApprovedTxEntries').map(p => ({ logical: p.key, raw: p.value })),
	};
})();
// What the shipped TX list itself says about a logical. undefined means the list does not name that
// logical at all, which is a different fact from "the gate is off" and the artifact keeps them apart.
const approvedTxRaw = logical => {
	const hits = approved.tx.filter(p => p.logical === logical).map(p => p.raw);
	assert.ok(hits.length <= 1, `the shipped TX list maps logical ${logical} to ${hits.join('/')}`);
	return hits.length ? hits[0] : undefined;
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

// The request-side walk's prediction, computed once so E1 and the console check in G5 read the same
// number instead of one of them typing what the other measured.
const predictedReplies = (() => {
	const byReply = new Map();
	for (const [req, p] of prior) {
		for (const m of p.packets.matchAll(/\/(\d+)->/g)) {
			if (!byReply.has(Number(m[1]))) byReply.set(Number(m[1]), []);
			byReply.get(Number(m[1])).push(req);
		}
		for (const m of p.packets.matchAll(/PACKED\((\d+)\)/g)) {
			if (!byReply.has(Number(m[1]))) byReply.set(Number(m[1]), []);
			byReply.get(Number(m[1])).push(req);
		}
	}
	return byReply;
})();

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
		const [read2, outcome] = readOf(w, w);
		if (!atRaw.get(w)) undecided++;
		else if (atRaw.get(w).length > 1) ambiguous++;
		else if (outcome === 'CLIENT_READS_AS_INTENDED') intended++;
		else collision++;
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

check('C1 the candidate TX set is the register\'s non-identity Tx claims minus the excluded Divination pair minus the pairs a later authorization admitted', () => {
	const claims = [...declaredTx.entries()].filter(([, d]) => d.raw !== d.logical).map(([l]) => l).sort((a, b) => a - b);
	assert.ok(claims.includes(71), 'the register must still carry the Divination Tx claim that the brief excludes');
	const note = /review is exactly \[([^\]]+)\]/.exec(F.notes.join('\n'));
	assert.ok(note, 'the header must state the claim set it evaluated');
	const reviewed = note[1].split(',').map(s => Number(s.split('->')[0])).sort((a, b) => a - b);
	// The register's Tx claims fall in exactly three groups: the pair this brief excludes, the pairs this
	// artifact reviewed, and the pairs a LATER authorization admitted — which have to be live in the shipped
	// list, because an admission that never reached the tree would be a claim about a register nobody
	// armed. A fourth group (a Tx claim neither excluded, reviewed nor admitted) would mean this register
	// publishes a statement about a descriptor set it no longer matches.
	const AUTH = require('../approved_activation_set.js');
	const admitted = AUTH.ADDITIONS_TX.map(p => p.key).filter(l => claims.includes(l));
	for (const l of admitted) {
		assert.ok(approved.tx.some(p => p.logical === l), `the register claims Tx ${l} as a later admission, but it is not live in the shipped list`);
		assert.ok(!reviewed.includes(l), `the reviewed set already contains ${l}, so it is not a later admission`);
	}
	assert.deepStrictEqual(reviewed, claims.filter(l => l !== 71 && !admitted.includes(l)),
		'header claim set differs from the register\'s own Tx descriptors');
	const touched = F.rows.filter(r => hasCode(r, 'TX_CANDIDATE_TOUCHES')).map(r => Number(r.raw_wire)).sort((a, b) => a - b);
	assert.deepStrictEqual(touched, reviewed.filter(w => sentByWire.has(w)), `touched ${touched} vs claim ${reviewed}`);
	measure(`C: candidate TX claim ${reviewed.join('/')} touches ${touched.length} of ${F.rows.length} observed replies (register also claims ${admitted.join('/') || 'no admitted pair'})`);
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
check('C3 today_tx_* re-derived from the shipped gate and TX list with this suite\'s own parser', () => {
	let moved = 0, identity = 0, covered = 0;
	for (const r of F.rows) {
		const w = Number(r.raw_wire);
		const liveRaw = approved.txGate === 'true' ? approvedTxRaw(w) : undefined;
		if (liveRaw !== undefined) covered++;
		const wantBasis = approved.txGate !== 'true'
			? 'TX_GATE_OFF'
			: (liveRaw === undefined ? 'TX_IDENTITY(no approved pair for this logical)' : `APPROVED_TX(->${liveRaw})`);
		let wantOutcome = 'SENT_AS_OBSERVED_TODAY', wantRead = 'NONE';
		if (liveRaw !== undefined && liveRaw !== w) {
			wantOutcome = `MOVED_TO_${liveRaw}_${readOf(liveRaw, w)[1]}`;
			wantRead = readOf(liveRaw, w)[0];
			moved++;
		} else identity++;
		assert.strictEqual(r.today_tx_basis, wantBasis, `today_tx_basis at ${w}`);
		assert.strictEqual(r.today_tx_outcome, wantOutcome, `today_tx_outcome at ${w}`);
		assert.strictEqual(r.live_tx_wire_client_read, wantRead, `live client read at ${w}`);
		const codes = r.reason_codes.split('|');
		assert.strictEqual(codes.includes('LIVE_TX_MOVES_THIS_WIRE'), liveRaw !== undefined && liveRaw !== w,
			`LIVE_TX_MOVES_THIS_WIRE at ${w}`);
		assert.strictEqual(codes.includes('LIVE_TX_IDENTITY_TODAY'), liveRaw === undefined || liveRaw === w,
			`LIVE_TX_IDENTITY_TODAY at ${w}`);
		assert.strictEqual(codes.includes('CAPTURED_COLLISION_SUPERSEDED_BY_LIVE_TX'),
			r.today_client_outcome === 'CLIENT_SEMANTIC_COLLISION' && liveRaw !== undefined && liveRaw !== w,
			`superseded code at ${w}`);
	}
	// A row the live resolver leaves alone keeps whatever hazard the capture recorded; a collision that
	// survives today is the finding the owner's TX decision has NOT closed, so it must be listed.
	const unresolved = F.rows.filter(r => r.today_tx_outcome === 'SENT_AS_OBSERVED_TODAY'
		&& r.today_client_outcome === 'CLIENT_SEMANTIC_COLLISION').map(r => Number(r.raw_wire)).sort((a, b) => a - b);
	measure(`C: live TX gate ${approved.txGate} with ${approved.tx.length} pair(s); ${covered} logical(s) covered, ${moved} wire(s) moved, ${identity} left as sent, ${unresolved.length} collision(s) no approved pair covers (${unresolved.join(',') || 'none'})`);
	const note = F.notes.join('\n');
	for (const n of [approved.tx.length, moved, unresolved.length]) {
		assert.ok(note.includes(String(n)), `header does not state live-TX count ${n}`);
	}
	for (const w of unresolved) assert.ok(note.includes(String(w)), `header does not name unresolved collision ${w}`);
});
check('C4 the candidate TX set this register reviews is the live set minus the pairs a later authorization admitted, and the excluded pair is not', () => {
	const candidate = new Map();
	const m = /written to review is exactly \[([^\]]+)\]/.exec(F.notes.join('\n'));
	assert.ok(m, 'the header states no claim set');
	for (const part of m[1].split(',')) {
		const mm = /^\s*(\d+)->(\d+)\s*$/.exec(part);
		assert.ok(mm, `claim part "${part}" is not a logical->raw pair`);
		candidate.set(Number(mm[1]), Number(mm[2]));
	}
	assert.ok(candidate.size, 'the header states no claim set');
	const live = new Map(approved.tx.map(p => [p.logical, p.raw]));
	// Increment 23 asserted set EQUALITY here: the claim set this register reviewed and the set the shipped
	// resolver applies were the same two pairs. A later authorization admitted a third TX pair, so equality
	// stopped being a property of the tree — and the replacement is deliberately not the weaker "candidate
	// ⊆ live", which an unapproved widening would satisfy. Every live pair beyond the reviewed set has to be
	// BOTH a Tx descriptor the register itself documents (parsed here out of LoginPathRegister.cs, the same
	// way C1 parses it) AND a pair the authorization names as an addition rather than one inherited from the
	// lobby-burst packet. Live pairs with no descriptor, or with one nobody admitted, fail this row.
	for (const [l, r] of candidate) assert.strictEqual(live.get(l), r, `the reviewed pair ${l}->${r} is no longer live`);
	const AUTH = require('../approved_activation_set.js');
	const extra = [...live.entries()].filter(([l]) => !candidate.has(l));
	for (const [l, r] of extra) {
		const d = declaredTx.get(l);
		assert.ok(d && d.raw === r, `live TX pair ${l}->${r} beyond the reviewed set is not a Tx descriptor the register documents`);
		assert.ok(AUTH.ADDITIONS_TX.some(p => p.key === l && p.value === r),
			`live TX pair ${l}->${r} is neither reviewed by this register nor named by an authorization as an addition`);
	}
	measure(`C4 reviewed ${candidate.size} pair(s), live ${live.size}, admitted beyond the review ${extra.map(([l, r]) => `${l}->${r}`).join(',') || 'none'}`);
	assert.ok(!live.has(71) || live.get(71) !== 914, 'the excluded Divination TX pair is in the shipped list');
	assert.strictEqual(approved.txGate, 'true',
		'the TX gate is off, so the header may not describe an approved pair as live');
});
check('C5 shipped_register_descriptor reports the register\'s own row, and the header counts the permitted rows from IsOwnerApproved', () => {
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
	// Permission is not a flag anyone can read off a name: LoginPathRegister.cs answers it with one
	// predicate over literal tuples, so the granted set is re-derived here by brace-matching that method
	// and split on the ProtocolDirection.Rx branch — the same shape the descriptor rows were built with.
	const perm = (() => {
		const at = registerText.indexOf('private static bool IsOwnerApproved(');
		assert.ok(at >= 0, 'the register has no IsOwnerApproved predicate, so permission is not readable as data');
		const bodyStart = registerText.indexOf('{', at);
		let depth = 0, end = -1;
		for (let i = bodyStart; i < registerText.length; i++) {
			if (registerText[i] === '{') depth++;
			else if (registerText[i] === '}') { depth--; if (depth === 0) { end = i; break; } }
		}
		assert.ok(end > 0, 'IsOwnerApproved is never closed');
		const body = registerText.slice(bodyStart, end);
		const rxTest = body.indexOf('ProtocolDirection.Rx');
		assert.ok(rxTest >= 0, 'IsOwnerApproved has no Rx branch, so the two directions are not separable');
		const rxOpen = body.indexOf('{', rxTest);
		let rxDepth = 0, rxEnd = -1;
		for (let i = rxOpen; i < body.length; i++) {
			if (body[i] === '{') rxDepth++;
			else if (body[i] === '}') { rxDepth--; if (rxDepth === 0) { rxEnd = i; break; } }
		}
		assert.ok(rxEnd > 0, 'the Rx branch of IsOwnerApproved is never closed');
		const tuples = t => [...t.matchAll(/raw\s*==\s*(\d+)\s*&&\s*logical\s*==\s*(\d+)/g)]
			.map(m => ({ raw: Number(m[1]), logical: Number(m[2]) }));
		return { rx: tuples(body.slice(rxOpen, rxEnd)), tx: tuples(body.slice(rxEnd + 1)) };
	})();
	// the tuples are in the register's (raw, logical) order, so the TX ones name a wire and a logical and
	// must match the shipped approval list read the other way round
	assert.deepStrictEqual(perm.rx.slice().sort((a, b) => a.raw - b.raw),
		approved.rx.slice().sort((a, b) => a.raw - b.raw),
		'IsOwnerApproved\'s RX tuples and the shipped RX approval list are different sets');
	assert.deepStrictEqual(perm.tx.slice().sort((a, b) => a.raw - b.raw),
		approved.tx.slice().sort((a, b) => a.raw - b.raw).map(p => ({ raw: p.raw, logical: p.logical })),
		'IsOwnerApproved\'s TX tuples and the shipped TX approval list are different sets');
	const permittedCount = [...declaredTx.values(), ...declaredRx.values()]
		.filter(d => perm.rx.some(p => p.raw === d.raw && p.logical === d.logical)
			|| perm.tx.some(p => p.raw === d.raw && p.logical === d.logical)).length;
	const allDesc = F.notes.join('\n').match(/it names (\d+) of those rows/);
	assert.ok(allDesc, 'the header must state how many register rows the permission predicate names');
	assert.strictEqual(Number(allDesc[1]), permittedCount,
		`header says ${allDesc[1]} descriptor rows are permitted, the predicate names ${permittedCount}`);
	const txClaims = [...declaredTx.values()].filter(d => d.raw !== d.logical);
	for (const d of txClaims) {
		if (d.raw === 914 && d.logical === 71) {
			assert.ok(!perm.tx.some(p => p.raw === d.raw && p.logical === d.logical),
				'the excluded Divination TX claim carries permission');
		}
	}
	measure(`C: permission names ${perm.rx.length}rx/${perm.tx.length}tx tuples = the shipped lists, ${permittedCount} of ${declaredTx.size + declaredRx.size} descriptor rows`);
});

// The emitter tree read per reply row, derived once so D1 and D2 cannot disagree with each other about
// what the register is supposed to say. `stampedLiteral` and `constructed` come from this walk's own
// scans of AgentServer/, so nothing here is borrowed from the tool under test.
const derived = new Map(); // raw_wire -> { stamps, sites, pathKind, files, classes }
for (const r of F.rows) {
	const w = Number(r.raw_wire);
	const names = r.server_intent_enum === 'NONE' ? [] : r.server_intent_enum.split('|');
	const stamps = names.map(n => stampHere.get(n) || []).flat().concat(stampedLiteral.get(w) || []);
	const sites = new Set();
	for (const s of stamps) {
		const made = constructed.get(s.cls);
		if (made && made.size) for (const m of made) sites.add(m);
		// A stamp in the constructor of a class the tree never builds is not a producer: nothing calls it.
		// A stamp in a real method (DBInit.cs, ServerSettingHolder.cs) is, and that is the only fallback left.
		else if (s.method !== s.cls) sites.add(`${path.basename(s.file)}:${s.method}`);
	}
	derived.set(w, {
		stamps,
		sites,
		pathKind: !sites.size ? 'NOT_PRODUCED_ANYWHERE_IN_TREE'
			: ([...sites].some(s => /^Handle/.test(s.split(':')[1]))
				? 'PRODUCED_IN_A_HANDLE_METHOD' : 'PRODUCED_OUTSIDE_HANDLE_METHODS'),
		files: [...new Set([...sites].map(s => s.split(':')[0]))].sort().join('+') || 'NONE',
		classes: [...new Set(stamps.map(s => s.cls))].sort().join('|') || 'NONE',
	});
}

check('D1 emission_path, emitter_classes and producer_files re-derived independently', () => {
	let inHandle = 0, outside = 0, absent = 0;
	for (const r of F.rows) {
		const d = derived.get(Number(r.raw_wire));
		assert.strictEqual(r.emitter_classes, d.classes, `emitter_classes at ${r.raw_wire}: derived ${d.classes}`);
		assert.strictEqual(r.emission_path, d.pathKind,
			`emission_path at ${r.raw_wire}: derived sites ${[...d.sites].join(',') || 'none'} stamps=${d.stamps.length}`);
		if (d.pathKind === 'PRODUCED_IN_A_HANDLE_METHOD') inHandle++;
		else if (d.pathKind === 'PRODUCED_OUTSIDE_HANDLE_METHODS') outside++;
		else absent++;
		assert.strictEqual(r.producer_files, d.files, `producer_files at ${r.raw_wire}`);
	}
	measure(`D: producers ${inHandle} inside a Handle_* method, ${outside} outside one, ${absent} with no producer in the tree`);
});
check('D2 the constructor-stamp defect stays fixed: every producer site is a call site the walk can see', () => {
	let agreed = 0, unattributed = 0;
	for (const r of F.rows) {
		if (r.producer_sites === 'NONE') continue;
		const cap = /\+\(\+(\d+)\)$/.exec(r.producer_sites);
		const listed = r.producer_sites.replace(/\+\(\+\d+\)$/, '').split('+');
		const classes = r.emitter_classes === 'NONE' ? [] : r.emitter_classes.split('|');
		for (const s of listed) {
			const member = s.split(':')[1];
			// The defect this check exists for: a reply credited to the constructor of the class that stamps
			// it. A constructor runs only because something called it, so it can never be the producer.
			assert.ok(!classes.includes(member), `${r.raw_wire}: producer site ${s} is the constructor of an emitter class`);
			if (/\(constructor or top level\)$/.test(member)) unattributed++;
		}
		// and the site the tool printed has to be the site this walk finds, member name and all — that is
		// what caught the register labelling a ClientConnection constructor as an unattributable region.
		const want = [...derived.get(Number(r.raw_wire)).sites].sort();
		assert.strictEqual(listed.length + (cap ? Number(cap[1]) : 0), want.length,
			`${r.raw_wire}: the register lists ${listed.length}+${cap ? cap[1] : 0} producer site(s), the walk finds ${want.length}`);
		assert.deepStrictEqual(listed, want.slice(0, listed.length), `${r.raw_wire}: producer_sites differs from the independent walk`);
		agreed += listed.length;
	}
	measure(`D2: ${agreed} producer site(s) agreed name-for-name between the tool and this walk; ${unattributed} the tool could not place inside a declared member`);
});
check('D3 no reply is called unproduced while a class in the tree stamps its number', () => {
	const none = F.rows.filter(r => r.emitter_classes === 'NONE');
	// Split by the one thing that makes an unproduced reply a finding: the server declares a semantic for
	// the wire, so a reply the client receives under it exists and nothing in the tree writes it. Before
	// this split the same list carried wires the Opcodes enum does not name at all, which is a different
	// question (what sent the frame is unknown, not missing).
	const named = none.filter(r => enumNamesAt.has(Number(r.raw_wire)));
	const unnamed = none.filter(r => !enumNamesAt.has(Number(r.raw_wire)));
	// Re-pinned by Task 14.7, which re-rendered this register over the capture the intake rebuilt from the
	// rotated live dumps: the burst is 147 C->S wires (139 at this file's first 14.7 re-pin), not the 61 the list
	// above was read from. The two wires the increment found by name, 14 and 377, are still the leading members.
	assert.deepStrictEqual(named.map(r => Number(r.raw_wire)).sort((a, b) => a - b),
		[14, 48, 52, 81, 221, 301, 377, 539, 716, 1115, 1146, 1211, 1486, 1701, 2174, 2344, 2346, 2358],
		`named-but-unproduced wires: ${named.map(r => r.raw_wire).join(',')}`);
	// 716 is the newest member and it is a decided one, not an absorbed one. The register indexes a reply by the
	// raw number on the socket, and no class in the tree stamps 716 — the two below write their logical 1408 and
	// the shipped egress pair re-addresses the frame onto 716, which is where the client's own table says the
	// wardrobe answer belongs. Proving that here is what keeps the row from being read as a reply nothing makes.
	const r716 = F.rows.find(r => Number(r.raw_wire) === 716);
	assert.ok(r716, 'wire 716 is gone from the register, so its attribution has nothing to prove any more');
	assert.ok(/KeyValuePair<ushort, ushort>\(1408, 716\)/.test(
		read('AgentServer/AgentServer.Structuring.Opcode/BroadTestMappingSet.cs')),
		'716 is filed as unproduced while the shipped table no longer demands TX 1408->716');
	assert.ok((stampHere.get('eServer_ITEM_ONOFF_ACK') || []).length >= 1,
		'nothing in the tree stamps logical 1408, so raw 716 really is unexplained rather than re-addressed');
	assert.strictEqual((read(ENUM_CS).match(/eServer_ITEM_ONOFF_ACK\s*=\s*(\d+)/) || [])[1], '1408',
		'eServer_ITEM_ONOFF_ACK no longer carries the logical the 1408->716 pair is keyed on');
	assert.deepStrictEqual(unnamed.map(r => Number(r.raw_wire)).sort((a, b) => a - b),
		none.filter(r => r.server_intent_enum === 'NONE').map(r => Number(r.raw_wire)).sort((a, b) => a - b),
		'a wire with no Opcodes member at its value is filed as if the enum named it');
	for (const r of none) {
		assert.ok(r.reason_codes.includes('NO_EMITTER_IN_TREE'), `${r.raw_wire}: NO_EMITTER_IN_TREE missing`);
		assert.strictEqual(r.emission_path, 'NOT_PRODUCED_ANYWHERE_IN_TREE', `${r.raw_wire}: no emitter but a producer path`);
	}
	// The two wires this check used to over-claim about, pinned from the other direction: the tree DOES
	// write these numbers, as a bare literal in the opcode slot, so they must not be filed as unproduced.
	for (const [w, cls] of [[2177, 'PackedItemCollection'], [2382, 'CashPointAck']]) {
		const r = F.rows.find(x => Number(x.raw_wire) === w);
		assert.ok(r, `wire ${w} is gone from the register`);
		assert.ok(!r.reason_codes.includes('NO_EMITTER_IN_TREE'), `wire ${w} is called unproduced again`);
		assert.ok(r.emitter_classes.includes(cls), `wire ${w} is not credited to ${cls}`);
		assert.ok(r.reason_codes.includes('EMITTER_STAMPS_BARE_LITERAL'), `wire ${w} does not say its stamp is a bare literal`);
	}
	// A declared emitter the tree never builds has to stay visible as such, not quietly become a producer.
	const dead = F.rows.filter(r => r.reason_codes.includes('EMITTER_CLASS_NEVER_CONSTRUCTED'));
	for (const r of dead) {
		for (const s of (r.producer_sites === 'NONE' ? [] : r.producer_sites.replace(/\+\(\+\d+\)$/, '').split('+'))) {
			assert.ok(!r.emitter_classes.split('|').includes(s.split(':')[1]), `${r.raw_wire}: ${s} is a never-built constructor`);
		}
	}
	const enumHit = new RegExp(`\\b${'eServer_USER_CONNECTION_POSSIBLE'}\\b`).test(enumText);
	assert.ok(enumHit, 'wire 14 must still be a declared semantic');
	assert.ok(declaredRx.has(14), 'the shipped register must still declare Rx(14,14) — the direction it leaves unsettled');
	// 377 arrived with the owner's live session rather than with a code change: the socket shows the frame,
	// no class in the tree stamps that number, and the client CSV reads it as a different semantic than the
	// server enum does at the same value. Naming it here is the point - a new member of the list above has
	// to be decided, not absorbed.
	const r377 = F.rows.find(r => Number(r.raw_wire) === 377);
	assert.ok(r377, 'wire 377 is gone from the register');
	assert.ok(r377.reason_codes.includes('NO_EMITTER_IN_TREE'), 'wire 377 is no longer flagged as unproduced');
	assert.ok(r377.reason_codes.includes('CLIENT_SEMANTIC_COLLISION'), 'wire 377 no longer collides on the client side');
	measure(`D3: ${named.length} named-but-unproduced (${named.map(r => r.raw_wire).join(',')}), ${unnamed.length} the enum does not name, `
		+ `${dead.length} row(s) with a declared but never-built emitter class (${dead.map(r => r.raw_wire).join(',')})`);
});

check('E1 reply coverage: predicted vs observed, recomputed from the Increment 22 artifact', () => {
	const predicted = predictedReplies;
	const seen = [...predicted.keys()].filter(n => sentByWire.has(n)).sort((a, b) => a - b);
	const missing = [...predicted.keys()].filter(n => !sentByWire.has(n)).sort((a, b) => a - b);
	// "Does the dispatcher reach this request today?" is the one question Increment 24 changed the
	// answer to, so the set is spelled out rather than pattern-matched: an identity answer and an answer
	// that goes through an approved RX pair both put the frame in front of a real handler, and anything
	// else in the vocabulary means the request never arrives. A new outcome class has to be decided here,
	// not absorbed by whichever regex happens to be nearest.
	const REACHED = new Set(['ANSWERED_TODAY_IDENTITY', 'APPROVED_RX_TODAY']);
	const unseen = new Set(['IGNORED_TODAY', 'MISDISPATCH_TODAY']);
	const vocabulary = new Set([...prior.values()].map(p => p.outcome));
	for (const o of vocabulary) {
		assert.ok(REACHED.has(o) || unseen.has(o),
			`the Increment 22 register now reports outcome ${o}, which this suite has no rule for`);
	}
	const gated = missing.filter(n => predicted.get(n).every(r => unseen.has(prior.get(r).outcome)));
	const answered = missing.filter(n => predicted.get(n).some(r => REACHED.has(prior.get(r).outcome)));
	measure(`E: ${predicted.size} predicted replies, ${seen.length} seen (${seen.join(',')}), ${missing.length} never seen; ${gated.length} unreachable today, ${answered.length} behind an answered request`);
	// The predicted set is the request-side walk's own claim, so it stays typed. It grew from 13 to 40
	// when Task 14.7 re-rendered the Increment 22 register over the capture the intake rebuilt from the
	// rotated live dumps (139 observed C->S wires, not 61), and the 13 wires the increment calibrated
	// against are pinned below as a floor so a later shrink cannot pass as a re-render.
	const INHERITED_PREDICTED = [3, 9, 16, 18, 318, 557, 815, 1287, 1377, 1555, 1746, 1816, 1960];
	assert.strictEqual(predicted.size, 40, 'the request-side walk predicts 40 distinct replies for the observed burst');
	assert.deepStrictEqual([...predicted.keys()].sort((a, b) => a - b),
		[3, 9, 16, 18, 119, 249, 256, 266, 318, 391, 406, 557, 567, 571, 681, 713, 800, 815, 1064, 1232,
			1244, 1253, 1287, 1376, 1377, 1525, 1555, 1641, 1746, 1780, 1790, 1816, 1958, 1960, 1985, 2055,
			2169, 2170, 2299, 2301]);
	for (const n of INHERITED_PREDICTED)
		assert.ok(predicted.has(n), `the walk no longer predicts reply ${n}, which Increment 23 calibrated against`);
	for (const n of [9, 16, 18, 557])
		assert.ok(seen.includes(n), `reply ${n} was on the socket at Increment 23 and is no longer seen`);
	assert.deepStrictEqual(seen.filter(n => !sentByWire.has(n)), [], 'a reply counted seen is not in the capture');
	assert.deepStrictEqual(missing.filter(n => sentByWire.has(n)), [], 'a reply counted missing is in the capture');
	assert.strictEqual(seen.length + missing.length, predicted.size, 'the seen/missing split must cover the prediction');
	assert.strictEqual(gated.length, 19, 'only these replies come solely from requests the shipped dispatcher does not reach');
	assert.strictEqual(answered.length, missing.length - gated.length,
		'a missing reply is neither gated behind an unreachable request nor predicted by an answered one');
	assert.deepStrictEqual(gated.slice().sort((a, b) => a - b),
		[119, 249, 391, 406, 567, 571, 681, 713, 800, 1064, 1232, 1244, 1376, 1377, 1525, 1641, 1780, 1790, 1985]);
	assert.deepStrictEqual(answered.slice().sort((a, b) => a - b), [3, 318, 815, 1555, 2055]);
	// the header must state these, not a stale copy of them
	const note = F.notes.join('\n');
	for (const n of [predicted.size, seen.length, missing.length, gated.length, answered.length]) {
		assert.ok(note.includes(String(n)), `header does not state ${n}`);
	}
	for (const n of gated) {
		const reqs = [...new Set(predicted.get(n))].sort((a, b) => a - b);
		for (const r of reqs) {
			assert.ok(note.includes(`${n}<-${r}`), `header does not name the gated reply ${n}<-${r}`);
		}
	}
	// and the reachability basis the header claims must be the state the tree is actually in
	assert.ok(/EnableRxTranslation=true/.test(note), 'header must report the RX gate it read');
	assert.ok(/([0-9]+) approved RX pair\(s\)/.exec(note), 'header must state how many RX pairs are live');
	assert.strictEqual(Number(/([0-9]+) approved RX pair\(s\)/.exec(note)[1]), approved.rx.length,
		'header RX pair count differs from the shipped approval list');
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

check('F1 the shipped tree is armed with exactly the authorized set, and this register is stale otherwise', () => {
	// This used to be a dormancy pin. The owner's Increment 24 decision changed the state the tool
	// describes, so the pin has to move with it — but not loosen: what makes a reply-side register
	// trustworthy is no longer "nothing is translated", it is "the translation that is on is the set the
	// authorization names, and nothing else has crept in". Anything else makes every wire-level claim in
	// this artifact a statement about a tree nobody approved.
	const AUTH = require('../approved_activation_set.js');
	// Both sides describe the same two shipped lists. The authorization module keeps each entry in its
	// resolver's own order (RX key = raw, TX key = logical) and this parser keeps the numbers under the
	// names the resolvers use, so the normaliser is per direction — a shared one would silently compare
	// TX 1555->71 against the excluded Divination 71->914 and call the collision agreement.
	const srx = p => `${p.raw ?? p.key}->${p.logical ?? p.value}`;
	const stx = p => `${p.logical ?? p.key}->${p.raw ?? p.value}`;
	assert.strictEqual(approved.rxGate, 'true', 'the RX gate must be on, or today_rx_basis is identity for every row');
	assert.strictEqual(approved.txGate, 'true', 'the TX gate must be on, or today_tx_basis is TX_GATE_OFF for every row');
	assert.deepStrictEqual(approved.rx.map(srx).sort(), AUTH.APPROVED_RX.map(srx).sort(),
		'shipped ApprovedRxEntries differs from the authorized RX set');
	assert.deepStrictEqual(approved.tx.map(stx).sort(), AUTH.APPROVED_TX.map(stx).sort(),
		'shipped ApprovedTxEntries differs from the authorized TX set');
	for (const p of AUTH.EXCLUDED_RX) {
		assert.ok(!approved.rx.some(q => srx(q) === srx(p)), `the excluded RX mapping ${srx(p)} is in a shipped approval list`);
	}
	for (const p of AUTH.EXCLUDED_TX) {
		assert.ok(!approved.tx.some(q => stx(q) === stx(p)), `the excluded TX mapping ${stx(p)} is in a shipped approval list`);
	}
	assert.ok(/ClientProfileId\s*=\s*"R187237"/.test(confText), 'profile must still be R187237');
	const verdict = AUTH.classify(AUTH.readStateIn(AUTH.ROOT));
	assert.strictEqual(verdict.verdict, 'ARMED_APPROVED',
		`the register describes a tree classified ${verdict.verdict}: ${verdict.findings.join('; ')}`);
	measure(`F: shipped state ${verdict.verdict} rx=${approved.rx.length} tx=${approved.tx.length} gates=${approved.rxGate}/${approved.txGate}`);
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

check('G1 the committed artifact is byte-identical to a fresh run except in header comments that quote the shipped state', () => {
	assert.ok(fs.existsSync(COMMITTED), 'the increment artifact must be committed, not only regenerable');
	const committedText = fs.readFileSync(COMMITTED, 'utf8');
	const freshText = fs.readFileSync(fresh, 'utf8');
	// Not a loosening. The 23 data rows and the column header are the FINDING, and they are still required
	// to reproduce byte for byte: what may differ is only a `#` comment that restates the shipped approval
	// lists or the register's descriptor counts, because this artifact was generated over a tree carrying
	// the Increment 24 set and that state has since moved. Regenerating the historical file to make an
	// equality assertion pass would destroy the evidence, so the assertion names the drift instead.
	const a = committedText.split('\n'), b = freshText.split('\n');
	const isComment = l => /^#(\s|$)/.test(l) || l === '';
	assert.strictEqual(a.length, b.length, `the fresh render has ${b.length} lines against the committed ${a.length}`);
	assert.deepStrictEqual(a.filter(l => !isComment(l)), b.filter(l => !isComment(l)),
		'a data row or the column header of the reply-side register drifted, so the tool no longer reproduces the finding it published');
	const drifted = a.map((l, i) => [l, b[i]]).filter(([x, y]) => x !== y);
	assert.ok(drifted.every(([x, y]) => isComment(x) && isComment(y)),
		`a non-comment line drifted: ${drifted.filter(([x]) => !isComment(x)).map(([x]) => x.slice(0, 80)).join(' | ')}`);
	// Every drifting comment has to be a statement about the shipped state, and the fresh half has to carry
	// the numbers this suite parsed out of the tree itself. A comment that moved for any other reason would
	// be the tool changing its opinion, which belongs in a new increment, not in a historical artifact.
	const explained = /ApprovedRxEntries=|ApprovedTxEntries=|approved pair\(s\)|approved RX pair\(s\)|Tx and \d+ Rx rows|names \d+ of those rows|that set IS the set|that set is NOT the set/;
	for (const [x, y] of drifted) {
		assert.ok(explained.test(x) && explained.test(y),
			`a header comment drifted for a reason the shipped state does not explain:\n  was: ${x.slice(0, 100)}\n  now: ${y.slice(0, 100)}`);
	}
	if (drifted.length) {
		// The stamp the file was published with stays, and the fresh render is required to say the live
		// counts rather than the remembered ones.
		assert.ok(/^# ApprovedRxEntries=4 pair\(s\), ApprovedTxEntries=2 pair\(s\) \[815->377 1555->71\]/m.test(committedText),
			'the committed register no longer carries the state stamp Increment 23 published it with');
		assert.ok(new RegExp(`^# ApprovedRxEntries=${approved.rx.length} pair\\(s\\), ApprovedTxEntries=${approved.tx.length} pair\\(s\\)`, 'm').test(freshText),
			'the fresh render does not describe the shipped lists this suite parsed');
	}
	measure(`G1 ${drifted.length} header comment(s) restated the shipped state; ${a.filter(l => !isComment(l)).length} data line(s) reproduced byte for byte`);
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
		// the live-egress question has exactly one answer per row, and it is not the candidate question
		assert.strictEqual(codes.includes('LIVE_TX_MOVES_THIS_WIRE') !== codes.includes('LIVE_TX_IDENTITY_TODAY'), true,
			`live TX codes are not exclusive at ${w}`);
		assert.strictEqual(codes.includes('LIVE_TX_MOVES_THIS_WIRE'), r.today_tx_outcome !== 'SENT_AS_OBSERVED_TODAY',
			`live TX code without a moved wire at ${w}`);
	}
	measure(`G: ${seen.size} distinct reason codes emitted, vocabulary ${allowed.size}`);
});
check('G3 the header states the armed state it read, not a constant', () => {
	const note = F.notes.join('\n');
	// A dormancy-era header would still print and still be false: the strings below are the ones that
	// could only have come from reading Conf.cs and the two approval lists in this tree.
	assert.ok(/profile R187237/.test(note), 'header must report the profile');
	assert.ok(/Conf\.EnableRxTranslation=true/.test(note), 'header must report the RX gate as read');
	assert.ok(/Conf\.EnableTxTranslation=true/.test(note), 'header must report the TX gate as read');
	const rxCount = /ApprovedRxEntries=(\d+) pair\(s\)/.exec(note);
	const txCount = /ApprovedTxEntries=(\d+) pair\(s\)/.exec(note);
	assert.ok(rxCount && txCount, 'header must report both approval lists as counts, not as empty');
	assert.strictEqual(Number(rxCount[1]), approved.rx.length, 'header RX count differs from the shipped list');
	assert.strictEqual(Number(txCount[1]), approved.tx.length, 'header TX count differs from the shipped list');
	const listed = [...note.matchAll(/KeyValuePair/g)].length;
	assert.strictEqual(listed, 0, 'header must quote the state, not the C# initializer it came from');
	assert.ok(/read through[\s\n#]*tools\/approved_activation_set\.js/.test(note),
		'header must name the single authority it read the state from');
	assert.ok(/ARMED_OTHER/.test(note) && /ARMED_APPROVED/.test(note),
		'header must state that the tool refuses a tree the authorization does not name');
	// This register reviews the TX half, so the TX pairs have to be named literally; the RX half is only
	// quoted as a count here, and the Increment 22 register is where the RX pairs are enumerated.
	for (const p of approved.tx) {
		assert.ok(note.includes(`${p.logical}->${p.raw}`), `header does not name the live TX pair ${p.logical}->${p.raw}`);
	}
});
check('G4 column set is the 29 declared and no cell is empty', () => {
	assert.strictEqual(F.head.length, 29, `expected 29 columns, got ${F.head.length}`);
	assert.deepStrictEqual(F.head.slice(12, 17),
		['client_read_of_this_raw', 'today_client_outcome', 'today_tx_basis', 'today_tx_outcome', 'live_tx_wire_client_read'],
		'the capture reading and the live egress reading must sit side by side, in that order');
	assert.deepStrictEqual(F.head, C.head, 'committed and fresh headers differ');
	for (const r of F.rows) for (const h of F.head) {
		assert.ok(r[h] !== undefined && r[h] !== '', `empty cell at ${r.raw_wire}/${h}`);
	}
});
check('G5 the generator runs without a stray stderr line and reports its own counts', () => {
	const lines = run.trim().split('\n');
	assert.ok(new RegExp(`^lobby reply side: ${sentByWire.size} observed S->C wires x 29 columns`).test(lines[0]), lines[0]);
	// The coverage fraction is the same join E1 makes, so the console is checked against this suite's own
	// recomputation instead of against a numerator remembered from one capture.
	const cov = /reply coverage: (\d+)\/(\d+) predicted replies seen/.exec(lines.join('\n'));
	assert.ok(cov, 'console must state coverage');
	const consoleSeen = [...predictedReplies.keys()].filter(n => sentByWire.has(n)).length;
	assert.strictEqual(Number(cov[1]), consoleSeen, `console says ${cov[1]} predicted replies were seen, the capture shows ${consoleSeen}`);
	assert.strictEqual(Number(cov[2]), predictedReplies.size, 'console prediction count differs from this suite\'s own walk');
	assert.ok(lines.some(l => /TX candidate set \[815->377, 1555->71\] touches 0/.test(l)), 'console must state the touch count');
	const live = /TX live today: gate (\w+), (\d+) approved pair\(s\), candidate set (IS|is NOT) the live set; (\d+) wire\(s\) moved/.exec(
		lines.join('\n'));
	assert.ok(live, 'console must state what the LIVE resolver does, not only what the candidate would');
	assert.strictEqual(live[1], approved.txGate, 'console TX gate differs from Conf.cs');
	assert.strictEqual(Number(live[2]), approved.tx.length, 'console approved-pair count differs from the shipped list');
	// Which word the console is allowed to print is decided here, from the two populations this suite parsed
	// for itself — not accepted from the line under test. Increment 23 could demand "IS", because the
	// reviewed claim set and the shipped list were the same two pairs; after a later admission they are not,
	// and a tool that kept printing "IS" would be the defect this row exists to catch.
	const reviewedPairs = new Set((/written to review is exactly \[([^\]]+)\]/.exec(F.notes.join('\n')) || [, ''])[1]
		.split(',').map(s => s.trim()).filter(Boolean));
	const sameSet = reviewedPairs.size === approved.tx.length
		&& approved.tx.every(p => reviewedPairs.has(`${p.logical}->${p.raw}`));
	assert.strictEqual(live[3], sameSet ? 'IS' : 'is NOT',
		`the console calls the reviewed set ${live[3]} the live set, which the shipped list (${approved.tx.length} pair(s)) and the header (${reviewedPairs.size}) contradict`);
	measure(`G: console ${live[1]} gate, ${live[2]} pair(s), ${live[4]} moved`);
	const perm = /register: (\d+) descriptor row\(s\) permitted by IsOwnerApproved of (\d+)/.exec(lines.join('\n'));
	assert.ok(perm, 'console must state how many register rows the permission predicate names');
	assert.strictEqual(Number(perm[2]), declaredTx.size + declaredRx.size,
		`console counts ${perm[2]} descriptor rows, the register declares ${declaredTx.size + declaredRx.size}`);
});

assert.strictEqual(sha(TABLE), tableHashBefore, 'R187237OpcodeTable.cs moved during the run');

const pass = checks.filter(c => c[0] === 'PASS').length;
const fail = checks.filter(c => c[0] === 'FAIL').length;
const meas = checks.filter(c => c[0] === 'MEAS');
for (const m of meas) console.log(`  MEAS ${m[1]}`);
console.log(`${pass}/${pass + fail} lobby_reply_side checks passed`);
fs.rmSync(tmp, { recursive: true, force: true });
if (FAILED) process.exitCode = 1;
